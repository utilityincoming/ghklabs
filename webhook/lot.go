package webhook

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"
)

// Lot event payload contract from docs/designs/lot-release.md. A lot event
// announces that the public register at /lots.json changed. It carries no
// certificate figures: subscribers read those from the register.
const (
	EventLotReleased = "lot.released"
	EventLotRecalled = "lot.recalled"
)

var (
	lotCodePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)
	sha256Pattern  = regexp.MustCompile(`^[0-9a-f]{64}$`)
)

// LotEventData is the data object of a lot.released or lot.recalled event.
type LotEventData struct {
	LotCode    string     `json:"lotCode"`
	Product    string     `json:"product"`
	Status     string     `json:"status"`
	ReleasedOn string     `json:"releasedOn"`
	COA        LotCOA     `json:"coa"`
	Recall     *LotRecall `json:"recall,omitempty"`
}

// LotCOA points at the hosted manufacturer certificate and its recorded hash.
type LotCOA struct {
	URL    string `json:"url"`
	SHA256 string `json:"sha256"`
}

// LotRecall is required on lot.recalled and refused on lot.released.
type LotRecall struct {
	On   string `json:"on"`
	Note string `json:"note"`
}

// LotEventID is the event id for a lot event, so a repeat publish is recognizable.
func LotEventID(eventType, product, lotCode string) string {
	return eventType + ":" + product + ":" + lotCode
}

// validateLotEvent rejects a lot.* event that breaks the payload contract.
// Events of other types pass through unchanged.
func validateLotEvent(ev Event, now time.Time) error {
	if !strings.HasPrefix(ev.Type, "lot.") {
		return nil
	}
	if ev.Type != EventLotReleased && ev.Type != EventLotRecalled {
		return fmt.Errorf("webhook: unknown lot event type %q", ev.Type)
	}
	var data LotEventData
	dec := json.NewDecoder(bytes.NewReader(ev.Data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&data); err != nil {
		return fmt.Errorf("webhook: %s data: %w", ev.Type, err)
	}
	if dec.More() {
		return fmt.Errorf("webhook: %s data: trailing content", ev.Type)
	}
	fail := func(msg string) error { return fmt.Errorf("webhook: %s data: %s", ev.Type, msg) }
	if !lotCodePattern.MatchString(data.LotCode) {
		return fail("lotCode must be letters, digits, dot, dash or underscore")
	}
	if data.Product != "serum" && data.Product != "powder" {
		return fail("product must be serum or powder")
	}
	if want := LotEventID(ev.Type, data.Product, data.LotCode); ev.ID != want {
		return fmt.Errorf("webhook: %s id must be %q", ev.Type, want)
	}
	today := now.UTC().Format(time.DateOnly)
	checkDate := func(name, value string) error {
		d, err := time.Parse(time.DateOnly, value)
		if err != nil || d.Format(time.DateOnly) != value {
			return fail(name + " must be a YYYY-MM-DD date")
		}
		if value > today {
			return fail(name + " is in the future")
		}
		return nil
	}
	if err := checkDate("releasedOn", data.ReleasedOn); err != nil {
		return err
	}
	u, err := url.Parse(data.COA.URL)
	if err != nil || u.Scheme != "https" || u.Host == "" || !strings.HasPrefix(u.Path, "/coa/") {
		return fail("coa.url must be an https URL under /coa/")
	}
	if !sha256Pattern.MatchString(data.COA.SHA256) {
		return fail("coa.sha256 must be 64 lowercase hex characters")
	}
	switch ev.Type {
	case EventLotReleased:
		if data.Status != "released" {
			return fail(`status must be "released"`)
		}
		if data.Recall != nil {
			return fail("recall is only allowed on lot.recalled")
		}
	case EventLotRecalled:
		if data.Status != "recalled" {
			return fail(`status must be "recalled"`)
		}
		if data.Recall == nil || strings.TrimSpace(data.Recall.Note) == "" {
			return fail("recall.on and recall.note are required")
		}
		if data.Recall.On < data.ReleasedOn {
			return fail("recall.on predates release")
		}
		if err := checkDate("recall.on", data.Recall.On); err != nil {
			return err
		}
	}
	return nil
}
