package webhook

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// Synthetic fixture values. Not product data.
const fixtureHash = "1eefc40316eb000000000000000000000000000000000000000000000000abcd"

func lotEvent(t *testing.T, typ string, mutate func(map[string]any)) Event {
	t.Helper()
	data := map[string]any{
		"lotCode":    "TEST-0001",
		"product":    "powder",
		"status":     "released",
		"releasedOn": "2026-12-01",
		"coa":        map[string]any{"url": "https://ghklabs.com/coa/powder-TEST-0001.pdf", "sha256": fixtureHash},
	}
	if typ == EventLotRecalled {
		data["status"] = "recalled"
		data["recall"] = map[string]any{"on": "2026-12-10", "note": "Fixture recall."}
	}
	if mutate != nil {
		mutate(data)
	}
	raw, err := json.Marshal(data)
	if err != nil {
		t.Fatal(err)
	}
	return Event{ID: LotEventID(typ, "powder", "TEST-0001"), Type: typ, Data: raw}
}

func TestValidateLotEvent(t *testing.T) {
	now := time.Date(2026, 12, 13, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		name    string
		ev      func(*testing.T) Event
		wantErr string
	}{
		{"released ok", func(t *testing.T) Event { return lotEvent(t, EventLotReleased, nil) }, ""},
		{"recalled ok", func(t *testing.T) Event { return lotEvent(t, EventLotRecalled, nil) }, ""},
		{"other types untouched", func(*testing.T) Event { return Event{ID: "e", Type: "invoice.paid", Data: json.RawMessage(`{"x":1}`)} }, ""},
		{"unknown lot type", func(t *testing.T) Event { ev := lotEvent(t, EventLotReleased, nil); ev.Type = "lot.updated"; return ev }, "unknown lot event type"},
		{"figures refused", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) { d["purity"] = "x" })
		}, "unknown field"},
		{"wrong id", func(t *testing.T) Event { ev := lotEvent(t, EventLotReleased, nil); ev.ID = "evt_1"; return ev }, "id must be"},
		{"bad product", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) { d["product"] = "vial" })
		}, "product must be"},
		{"future date", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) { d["releasedOn"] = "2027-01-01" })
		}, "in the future"},
		{"http url", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) {
				d["coa"] = map[string]any{"url": "http://ghklabs.com/coa/x.pdf", "sha256": fixtureHash}
			})
		}, "https URL"},
		{"short hash", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) {
				d["coa"] = map[string]any{"url": "https://ghklabs.com/coa/x.pdf", "sha256": "ABC"}
			})
		}, "sha256"},
		{"recall on release", func(t *testing.T) Event {
			return lotEvent(t, EventLotReleased, func(d map[string]any) { d["recall"] = map[string]any{"on": "2026-12-10", "note": "x"} })
		}, "only allowed on lot.recalled"},
		{"recall without note", func(t *testing.T) Event {
			return lotEvent(t, EventLotRecalled, func(d map[string]any) { d["recall"] = map[string]any{"on": "2026-12-10", "note": " "} })
		}, "recall.note"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := validateLotEvent(tc.ev(t), now)
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("unexpected error: %v", err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("error = %v, want %q", err, tc.wantErr)
			}
		})
	}
}

func TestPublishRejectsMalformedLotEventOverHTTP(t *testing.T) {
	svc := testService(t, http.DefaultClient)
	h := Handler{Service: svc, Tokens: []string{"tok"}}
	body := `{"id":"evt_1","type":"lot.released","data":{"lotCode":"TEST-0001"}}`
	req := httptest.NewRequest(http.MethodPost, "/v1/events", strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer tok")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body %s", rec.Code, rec.Body)
	}
	if ids, err := svc.store.DueIDs(context.Background(), time.Now().Add(time.Hour), 10); err != nil || len(ids) != 0 {
		t.Fatalf("queued %v (err %v); a malformed lot event must not be queued", ids, err)
	}
}
