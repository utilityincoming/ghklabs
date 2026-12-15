package webhook

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type ledgerStub func(*http.Request) (*http.Response, error)

func (f ledgerStub) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func ledgerResponse(t *testing.T, status int, body string) ledgerStub {
	t.Helper()
	return func(r *http.Request) (*http.Response, error) {
		if r.Method != "GET" || r.URL.String() != publicOrigin+"/lots.json" || r.Header.Get("Authorization") != "" || r.Header.Get("Cache-Control") != "no-cache" {
			t.Fatal("unexpected public request")
		}
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
	}
}

func fixtureLedger(t *testing.T, typ string) ledgerStub {
	t.Helper()
	var row map[string]any
	if err := json.Unmarshal(lotEvent(t, typ, nil).Data, &row); err != nil {
		t.Fatal(err)
	}
	row["coa"] = map[string]string{"path": "/coa/powder-TEST-0001.pdf", "sha256": fixtureHash}
	row["source"] = "supplier"
	row["figures"] = map[string]string{"storage": "private-test-marker"}
	body, err := json.Marshal(map[string]any{"schema": 1, "lots": []any{row}})
	if err != nil {
		t.Fatal(err)
	}
	return ledgerResponse(t, 200, string(body))
}

func TestPublicLedgerRequiredBeforeEnqueue(t *testing.T) {
	svc, _ := lotService(t, func(w http.ResponseWriter, r *http.Request) { t.Error("unexpected delivery") })
	ev := lotEvent(t, EventLotReleased, nil)
	body, _ := json.Marshal(ev)
	for _, tc := range []struct {
		transport ledgerStub
		want      int
	}{
		{ledgerResponse(t, 200, `{"schema":1,"lots":[]}`), 409},
		{fixtureLedger(t, EventLotRecalled), 409},
		{ledgerResponse(t, 503, ""), 503},
		{ledgerResponse(t, 200, "invalid"), 503},
		{ledgerResponse(t, 302, ""), 503},
	} {
		req := httptest.NewRequest("POST", "/v1/events", strings.NewReader(string(body)))
		req.Header.Set("Authorization", "Bearer test")
		rec := httptest.NewRecorder()
		Handler{Service: svc, Tokens: []string{"test"}, ledgerTransport: tc.transport}.ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Fatalf("got %d want %d", rec.Code, tc.want)
		}
	}
	var count int
	if err := svc.store.db.QueryRow("SELECT count(*) FROM deliveries").Scan(&count); err != nil || count != 0 {
		t.Fatal(count, err)
	}
}

func TestRecallMatchesOnlyPublishedRecord(t *testing.T) {
	h := Handler{ledgerTransport: fixtureLedger(t, EventLotRecalled)}
	ev := lotEvent(t, EventLotRecalled, nil)
	got, err := h.publicEvent(httptest.NewRequest("GET", "/", nil).Context(), ev)
	if err != nil || strings.Contains(string(got.Data), "private-test-marker") {
		t.Fatal(err)
	}
}
