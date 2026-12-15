package webhook

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"reflect"
	"regexp"
	"strings"
	"time"
)

const publicOrigin = "https://ghklabs.com"
const ledgerLimit = 4 << 20

var certificatePath = regexp.MustCompile(`^/coa/[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$`)
var errLedgerMismatch = errors.New("webhook: event does not match the public lot register")
var errLedgerUnavailable = errors.New("webhook: public lot register unavailable")

// Decode only the fields permitted in the event. Never forward the register,
// inbound authorization or a caller-supplied certificate host.
type publicRecord struct {
	Product    string `json:"product"`
	LotCode    string `json:"lotCode"`
	Status     string `json:"status"`
	ReleasedOn string `json:"releasedOn"`
	Source     string `json:"source"`
	COA        struct {
		Path   string `json:"path"`
		SHA256 string `json:"sha256"`
	} `json:"coa"`
	Recall *LotRecall `json:"recall"`
}

func (h Handler) publicEvent(ctx context.Context, ev Event) (Event, error) {
	var input LotEventData
	if err := json.Unmarshal(ev.Data, &input); err != nil {
		return Event{}, errLedgerMismatch
	}
	client := http.Client{Transport: h.ledgerTransport, Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, publicOrigin+"/lots.json", nil)
	if err != nil {
		return Event{}, errLedgerUnavailable
	}
	req.Header.Set("Cache-Control", "no-cache")
	resp, err := client.Do(req)
	if err != nil {
		return Event{}, errLedgerUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return Event{}, errLedgerUnavailable
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, ledgerLimit+1))
	var register struct {
		Schema int            `json:"schema"`
		Lots   []publicRecord `json:"lots"`
	}
	if err != nil || len(body) > ledgerLimit || json.Unmarshal(body, &register) != nil || register.Schema != 1 || register.Lots == nil {
		return Event{}, errLedgerUnavailable
	}
	var match *publicRecord
	for i := range register.Lots {
		row := &register.Lots[i]
		if row.Product == input.Product && strings.EqualFold(row.LotCode, input.LotCode) {
			if match != nil {
				return Event{}, errLedgerMismatch
			}
			match = row
		}
	}
	if match == nil || match.Source != "supplier" || !certificatePath.MatchString(match.COA.Path) {
		return Event{}, errLedgerMismatch
	}
	data := LotEventData{Product: match.Product, LotCode: match.LotCode, Status: match.Status, ReleasedOn: match.ReleasedOn,
		COA: LotCOA{URL: publicOrigin + match.COA.Path, SHA256: match.COA.SHA256}, Recall: match.Recall}
	if !reflect.DeepEqual(input, data) {
		return Event{}, errLedgerMismatch
	}
	ev.Data, err = json.Marshal(data)
	ev.CreatedAt = time.Time{}
	return ev, err
}
