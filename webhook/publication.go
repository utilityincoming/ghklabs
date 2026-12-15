package webhook

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var errPublicationConflict = errors.New("webhook: lot event conflicts with a recorded publication")

// Serialize release and recall on the same product/lot row, even when no
// endpoint subscribes. The recorded audience stays fixed across retries.
func (s *SQLStore) publishLot(ctx context.Context, ev Event, endpoints []Endpoint, now time.Time) ([]string, error) {
	var data LotEventData
	if err := json.Unmarshal(ev.Data, &data); err != nil {
		return nil, err
	}
	canonical, err := json.Marshal(data)
	if err != nil {
		return nil, err
	}
	key := data.Product + ":" + strings.ToLower(data.LotCode)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	// The upsert takes the row lock on Postgres and the writer lock on SQLite.
	_, err = tx.ExecContext(ctx, s.q(`INSERT INTO lot_publications (lot_key) VALUES (?)
 ON CONFLICT (lot_key) DO UPDATE SET lot_key = excluded.lot_key`), key)
	if err != nil {
		return nil, err
	}
	var payload, storedIDs string
	var recalled bool
	err = tx.QueryRowContext(ctx, s.q(`SELECT payload, delivery_ids, recalled FROM lot_publications WHERE lot_key = ?`), key).Scan(&payload, &storedIDs, &recalled)
	if err != nil {
		return nil, err
	}
	var ids []string
	if err := json.Unmarshal([]byte(storedIDs), &ids); err != nil {
		return nil, err
	}
	recall := ev.Type == EventLotRecalled
	if payload != "" {
		if recalled == recall {
			if payload != string(canonical) {
				return nil, errPublicationConflict
			}
			return ids, tx.Commit()
		}
		if recalled {
			return nil, errPublicationConflict
		}
		// A recall must reach even subscribers who missed the release. Stop all
		// pending release attempts, including those for release-only subscribers.
		for _, id := range ids {
			_, err = tx.ExecContext(ctx, s.q(`UPDATE deliveries SET status = ? WHERE id = ? AND status = ?`), StatusSuperseded, id, StatusPending)
			if err != nil {
				return nil, err
			}
		}
	}
	ids = []string{}
	for _, ep := range endpoints {
		if !wants(ep, ev.Type) {
			continue
		}
		id := fmt.Sprintf("dlv_%x", sha256.Sum256([]byte(ev.ID+"\x00"+ep.ID)))
		dlv := Delivery{ID: id, Event: ev, EndpointID: ep.ID, Status: StatusPending, NextAt: now}
		if err := s.insertDelivery(ctx, tx, dlv); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	encoded, err := json.Marshal(ids)
	if err != nil {
		return nil, err
	}
	_, err = tx.ExecContext(ctx, s.q(`UPDATE lot_publications SET payload = ?, delivery_ids = ?, recalled = ? WHERE lot_key = ?`), string(canonical), string(encoded), recall, key)
	if err != nil {
		return nil, err
	}
	return ids, tx.Commit()
}
