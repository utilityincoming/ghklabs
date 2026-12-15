package webhook

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func lotService(t *testing.T, handler http.HandlerFunc) (*Service, *fakeClock) {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	svc := testService(t, server.Client())
	clock := &fakeClock{now: time.Date(2026, 12, 13, 12, 0, 0, 0, time.UTC)}
	svc.clock = clock
	if err := svc.Register(context.Background(), Endpoint{ID: "receiver", URL: server.URL, Secret: "test"}); err != nil {
		t.Fatal(err)
	}
	return svc, clock
}

func publishOne(t *testing.T, svc *Service, typ string) string {
	t.Helper()
	ids, err := svc.Publish(context.Background(), lotEvent(t, typ, nil))
	if err != nil || len(ids) != 1 {
		t.Fatalf("publish %s: %v %v", typ, ids, err)
	}
	return ids[0]
}

func TestPublicationReplayAndRecall(t *testing.T) {
	ctx := context.Background()
	var attempts atomic.Int32
	svc, clock := lotService(t, func(w http.ResponseWriter, r *http.Request) {
		attempts.Add(1)
		if r.Header.Get(HeaderEventType) == EventLotReleased {
			w.WriteHeader(503)
			return
		}
		w.WriteHeader(204)
	})
	id := publishOne(t, svc, EventLotReleased)
	if res, err := svc.Drain(ctx, 10); err != nil || res.Pending != 1 {
		t.Fatal(res, err)
	}
	// Another Service process shares only the database.
	other := NewService(svc.store, Options{Clock: clock})
	if publishOne(t, other, EventLotReleased) != id {
		t.Fatal("changed replay ID")
	}
	if res, err := other.DeliverIDs(ctx, []string{id}); err != nil || res.Attempted != 0 {
		t.Fatal("bypassed backoff", res, err)
	}
	changed := lotEvent(t, EventLotReleased, func(data map[string]any) { data["releasedOn"] = "2026-12-02" })
	if _, err := svc.Publish(ctx, changed); !errors.Is(err, errPublicationConflict) {
		t.Fatal("accepted conflict", err)
	}
	recall := publishOne(t, svc, EventLotRecalled)
	if publishOne(t, other, EventLotRecalled) != recall {
		t.Fatal("duplicated recall")
	}
	if _, err := svc.Publish(ctx, lotEvent(t, EventLotReleased, nil)); !errors.Is(err, errPublicationConflict) {
		t.Fatal("accepted release after recall")
	}
	clock.Advance(2 * time.Hour)
	if res, err := svc.Drain(ctx, 10); err != nil || res.Delivered != 1 || attempts.Load() != 2 {
		t.Fatal(res, err, attempts.Load())
	}
	dlv, ok, err := svc.Get(ctx, id)
	if err != nil || !ok || dlv.Status != StatusSuperseded || len(dlv.Attempts) != 1 {
		t.Fatal(dlv, err)
	}
}

func TestConcurrentPublishHasSingleAudience(t *testing.T) {
	svc, _ := lotService(t, func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })
	ctx := context.Background()
	event := lotEvent(t, EventLotReleased, nil)
	replies := make(chan string, 12)
	for i := 0; i < cap(replies); i++ {
		go func() {
			ids, err := svc.Publish(ctx, event)
			if err != nil || len(ids) != 1 {
				t.Errorf("publish %v %v", ids, err)
				replies <- ""
				return
			}
			replies <- ids[0]
		}()
	}
	first := <-replies
	for i := 1; i < cap(replies); i++ {
		if id := <-replies; id != first {
			t.Fatal("different delivery IDs")
		}
	}
	if res, err := svc.Drain(ctx, 20); err != nil || res.Delivered != 1 {
		t.Fatal(res, err)
	}
}

func TestRecallDuringPostCannotReviveRelease(t *testing.T) {
	started, finish := make(chan struct{}), make(chan struct{})
	svc, _ := lotService(t, func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-finish
		w.WriteHeader(503)
	})
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	id := publishOne(t, svc, EventLotReleased)
	done := make(chan error, 1)
	go func() { _, err := svc.Drain(ctx, 1); done <- err }()
	select {
	case <-started:
	case <-ctx.Done():
		close(finish)
		t.Fatal(ctx.Err())
	}
	_, err := svc.Publish(ctx, lotEvent(t, EventLotRecalled, nil))
	close(finish)
	if err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	dlv, _, err := svc.Get(ctx, id)
	if err != nil || dlv.Status != StatusSuperseded {
		t.Fatal(dlv, err)
	}
}

func TestExpiredClaimCannotOverwriteNewWorker(t *testing.T) {
	svc, clock := lotService(t, func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })
	ctx := context.Background()
	id := publishOne(t, svc, EventLotReleased)
	lease := clock.Now().Add(claimLease)
	if won, err := svc.store.Claim(ctx, id, clock.Now(), lease); !won || err != nil {
		t.Fatal(err)
	}
	old, _, err := svc.Get(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	clock.Advance(claimLease)
	if res, err := svc.Drain(ctx, 1); err != nil || res.Delivered != 1 {
		t.Fatal(res, err)
	}
	if err := svc.store.SaveDelivery(ctx, old, lease); !errors.Is(err, errLeaseLost) {
		t.Fatal("stale write", err)
	}
}

func TestSignedDeliveryDoesNotFollowRedirect(t *testing.T) {
	var hits atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { hits.Add(1) }))
	defer target.Close()
	svc, clock := lotService(t, func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if err := Verify("test", r.Header.Get(HeaderSignature), body, time.Date(2026, 12, 13, 12, 0, 0, 0, time.UTC), time.Minute); err != nil {
			t.Error(err)
		}
		http.Redirect(w, r, target.URL, http.StatusTemporaryRedirect)
	})
	publishOne(t, svc, EventLotReleased)
	if res, err := svc.Drain(context.Background(), 1); err != nil || res.Pending != 1 || hits.Load() != 0 {
		t.Fatal(res, err, hits.Load())
	}
	body := []byte("test")
	header := Sign("test", clock.Now(), body)
	if Verify("test", header+" trailing", body, clock.Now(), time.Minute) == nil {
		t.Fatal("accepted trailing signature data")
	}
	if Verify("", Sign("", clock.Now(), body), body, clock.Now(), time.Minute) == nil {
		t.Fatal("accepted empty signing key")
	}
}

func TestLotHTTPConflictAndInvalidRecall(t *testing.T) {
	svc, _ := lotService(t, func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) })
	h := Handler{Service: svc, Tokens: []string{"test"}, ledgerTransport: fixtureLedger(t, EventLotReleased)}
	post := func(ev Event, suffix string) int {
		body, err := json.Marshal(ev)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/v1/events", strings.NewReader(string(body)+suffix))
		req.Header.Set("Authorization", "Bearer test")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	ev := lotEvent(t, EventLotReleased, nil)
	if post(ev, "{}") != 400 || post(ev, "") != 202 || post(ev, "") != 202 {
		t.Fatal("unexpected publish response")
	}
	changed := lotEvent(t, EventLotReleased, func(d map[string]any) { d["releasedOn"] = "2026-12-02" })
	if post(changed, "") != 409 {
		t.Fatal("conflicting publish must be explicit")
	}
	invalid := lotEvent(t, EventLotRecalled, func(d map[string]any) { d["releasedOn"] = "2026-12-11" })
	if post(invalid, "") != 400 {
		t.Fatal("recall before release accepted")
	}
}

func TestReleaseOnlyAudienceStopsOnRecall(t *testing.T) {
	svc, _ := lotService(t, func(w http.ResponseWriter, r *http.Request) { t.Error("unexpected send") })
	ctx := context.Background()
	if err := svc.Register(ctx, Endpoint{ID: "receiver", URL: "https://example.invalid", Secret: "test", Types: []string{EventLotReleased}}); err != nil {
		t.Fatal(err)
	}
	id := publishOne(t, svc, EventLotReleased)
	ids, err := svc.Publish(ctx, lotEvent(t, EventLotRecalled, nil))
	if err != nil || len(ids) != 0 {
		t.Fatal(ids, err)
	}
	dlv, _, err := svc.Get(ctx, id)
	if err != nil || dlv.Status != StatusSuperseded {
		t.Fatal(dlv, err)
	}
}

func TestEndpointSecretAndTransportRedaction(t *testing.T) {
	svc := testService(t, http.DefaultClient)
	ctx := context.Background()
	ep := Endpoint{ID: "missing", URL: "invalid://example.invalid?token=private-marker"}
	if svc.Register(ctx, ep) == nil {
		t.Fatal("blank secret accepted")
	}
	ep.Secret = "test"
	_, err := postEvent(ctx, svc.client, svc.clock, ep, Event{}, nil)
	if err == nil || strings.Contains(err.Error(), "private-marker") {
		t.Fatal("unsafe transport diagnostic")
	}
}
