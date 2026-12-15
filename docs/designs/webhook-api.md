# Webhook publish API

Status: accepted

## Problem

`webhook.Dispatcher` signs and retries in memory. Callers must invoke `DeliverOnce`, and pending work disappears when the process exits. The public site needs a way to enqueue an event and have delivery continue after a restart.

## Behavior

- `POST /v1/endpoints` creates or replaces a subscriber: `id`, `url`, `secret`, and optional `types`. An empty `types` list receives every event.
- `POST /v1/events` stores one pending delivery per matching endpoint, attempts those deliveries before responding, and returns their ids plus the drain counts. The event `id` and `type` are required. `data` is JSON. Deliveries that fail this attempt stay pending for a later drain.
- A `lot.*` event must follow the payload contract in [lot-release.md](lot-release.md). Only `lot.released` and `lot.recalled` exist. A malformed lot event is rejected with 400 and nothing is queued. Before queueing a lot event, the HTTP handler reads `https://ghklabs.com/lots.json` without credentials or redirects. A missing, ambiguous or different public record returns 409. An unavailable or unreadable register returns 503. The handler rebuilds the event data from the matched public fields and sets the time on the server. Other event types do not trigger the ledger lookup.

The operator CLI also compares the generated quality ledger and original certificate bytes with the deployed versions before publishing. The CLI limits the register to 4 MiB, the quality page to 8 MiB and PDFs to 64 MiB. The API checks the register independently. Direct calls to the Go Service are internal and do not perform the public lookup.
- `POST /v1/drain` and `GET /v1/drain` attempt each delivery that is due. Success marks it delivered. Failure schedules the existing backoff. The attempt limit is still five, then the delivery is failed.
- `GET /v1/deliveries/{id}` returns status and attempts. It does not return the endpoint secret.
- `GET /healthz` and `GET /` are unauthenticated and return `{"status":"ok"}` from the Go handler. On Vercel, `/` is the product page, so the public health check there is `GET /healthz`.
- A Vercel instance retries database setup on the next request when the first attempt fails. A successful setup is kept for the life of that instance.
- Every `/v1` route requires `Authorization: Bearer <token>`. The token is `GHK_API_TOKEN`. Drain also accepts `CRON_SECRET`, which is what Vercel Cron sends.
- Deliveries and endpoints are stored in SQL. `DATABASE_URL` starting with `postgres://` or `postgresql://` selects Postgres. Any other `GHK_DB` value is a SQLite file, default `data/ghk.db`.
- A drain claims a row by pushing `next_at` forward 30 seconds before the HTTP call, so two drainers do not both send it.
- The long-running server drains on an interval (default 1s). On Vercel, Cron calls `GET /api` once a day, which runs the same drain. Hobby plans reject schedules that run more often than daily.

## Out of scope

Inbound webhook verification for payments, a subscriber UI, and automatic endpoint registration from the catalog.

## Lot delivery and recall operations

The SQL service stores one publication row per product and case-normalized lot code. It commits publication state and all matching deliveries together. An identical repeat of the current lot event returns the original delivery IDs, including an empty audience. Replaying a publish can attempt a due retry. It cannot reset backoff, revive failed deliveries or enroll new subscribers. Conflicting data for the same event and any release after recall return HTTP 409. Check the public register before resolving a conflict. Other event types and the in-memory Dispatcher have no durable publication deduplication.

1. Before rollout, stop old workers and reconcile pre-upgrade deliveries. The additive table does not backfill earlier events. Confirm that every endpoint uses its final URL and a nonblank secret. Subscribers needing recalls must include both event types or subscribe to all events.
2. Publish only after verifying the public record and original manufacturer PDF. Save the response IDs. A 202 acknowledges publication. Inspect each delivery for a 2xx response. Redirects do not count as delivery. Check failed endpoints separately. Do not rely on daily cron for urgent recalls.
3. For a recall, stop sales and partner fulfillment immediately and follow the recall runbook. Publishing the recall supersedes pending release deliveries, including release-only subscriptions. It works even when no release was queued. Previously completed deliveries remain in history. Reconcile a request already in flight directly with the subscriber.
4. Consumers verify the signature over the unmodified request body with a positive timestamp tolerance, deduplicate the signed event ID and treat a recall as terminal. Recheck the public ledger before acting. A timeout can occur after receipt, so delivery can repeat. An event never authorizes checkout or a mailing.
5. Each SQL attempt takes a fresh lease. Saving the result requires the same pending lease. A late worker cannot overwrite another claim or a superseded delivery. The SQLStore SaveDelivery method now requires the lease deadline as its third argument.

Run `go test -race ./...` and `go vet ./...` locally. The tests use SQLite and local HTTP servers. Before production rollout, rehearse concurrent publication, retry, supersession and rollback against an isolated Postgres database.
