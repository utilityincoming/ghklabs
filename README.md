# ghklabs

Outbound webhook delivery for ghklabs.

The long-running server is `cmd/ghklabs`. It stores endpoints and deliveries in SQLite (`GHK_DB`, default `data/ghk.db`) or Postgres (`DATABASE_URL`), and drains due work every second.

```sh
GHK_API_TOKEN=dev go run ./cmd/ghklabs
curl -s -H "Authorization: Bearer dev" -H "Content-Type: application/json" \
  -d '{"id":"lab","url":"http://127.0.0.1:9090/hooks","secret":"sek","types":["example.ping"]}' \
  http://localhost:8080/v1/endpoints
curl -s -H "Authorization: Bearer dev" -H "Content-Type: application/json" \
  -d '{"id":"local-check","type":"example.ping","data":{}}' \
  http://localhost:8080/v1/events
```

For real lot events use the [review and publication workflow](docs/lot-release-runbook.md#8-review-and-publish-one-event). The HTTP API verifies lot announcements against the public register even on a local server.

`/v1` routes require that bearer token. Drain also accepts `CRON_SECRET`. `POST /v1/events` attempts the new deliveries before it responds. Anything still pending is retried by the local one-second drain, or on Vercel by the daily `GET /api` cron. Set `DATABASE_URL` (Postgres) and both secrets on Vercel. A SQLite file does not persist across Vercel invocations.

`webhook.Dispatcher` is the in-memory library underneath the same signing and retry rules. Signature header: `X-GHK-Signature: t=<unix>,v1=<hex>`, HMAC-SHA256 of `<unix>.<body>`.

```go
d := webhook.NewDispatcher(webhook.Options{})
_ = d.Register(webhook.Endpoint{
    ID: "billing", URL: "http://127.0.0.1:9090/hooks", Secret: os.Getenv("HOOK_SECRET"),
    Types: []string{"invoice.paid"},
})
ids, _ := d.Publish(webhook.Event{ID: "evt_1", Type: "invoice.paid", Data: json.RawMessage(`{"id":"in_1"}`)})
_ = d.DeliverOnce(ctx, ids[0])
```

The accepted API design is `docs/designs/webhook-api.md`.

The storefront is checked-in HTML, CSS and JavaScript under `site/`. Vercel serves extensionless shop and policy routes. The product pages share a generated retail catalog and the same preview/live markup. The Go handler still owns `/v1/*` and `/healthz`. The daily cron calls `GET /api`.

## Operating the storefront

Set `mode` in `site/config.js` to `preview` or `live`. Preview is the checked-in default. Live enables a browser-local bag only for SKUs with a current release and confirmed pricing. Run `node scripts/lots.mjs` before publishing. See [release operations](docs/designs/release-operations.md) for evidence intake, regeneration, recalls and checkout gates. Payment and order submission are outside this release. A static server used for local QA must resolve extensionless paths to their HTML files and serve `/raw` from `shop/powder.html`.

The “Notify me” forms post to `/api/notify`. Set `RESEND_API_KEY` as a server-side Vercel environment variable with access to Contacts, then deploy. In the connected Resend team, define three **string** contact properties, without fallback values: `ghk_notify_p1_source`, `ghk_notify_r1_source`, and `ghk_notify_r2_source`. Each populated property records a request for that SKU and the most recent source for that SKU. The contact's email identifies the customer. Submitting for another pack preserves the first request.

Both fetch and native HTML submissions wait for Resend's contact receipt. A failed write shows the retry message. The handler only creates or updates contact records and leaves existing unsubscribe preferences intact. Email delivery is a separate future integration.

Lot facts live only in `site/lots.json`, with each manufacturer certificate unedited under `site/coa/`. The home, quality, serum and powder pages fill their lot slots from that register and stay pending while it is empty or invalid. In live mode a product without a released lot cannot be added to the bag. Run `node scripts/lot-check.mjs` before any release; the steps are in `docs/lot-release-runbook.md`. Run the storefront tests with `node --test tests/*.test.mjs`.

Edit planning prices and approved retail in `site/pricebook.json` and regenerate `site/retail.json` with `node scripts/lots.mjs --write`. The storefront uses only the generated file. Vercel excludes the planning file from uploads. The repository is public, so never enter confidential terms, actual partner costs or customer data in either file. The accepted pack ladder takes precedence over rounding a fresh model recommendation. `evaluatePrice` in `site/pricing.js` computes floor, target, rounding and the serum ceiling. Run it privately with verified costs, previous cost, previous check date and original retail when reviewing changes. Keep confidential wholesale out of public files. Record the new review date on sign-off. Unconfirmed prices stay off the storefront. Larger tiers and the conditional bundle are planning inputs only.

Shared navigation lives in `site/layout.js`. After editing the layout, `frame.css`, `notebook.css` or `pages.css`, run `node scripts/layout.mjs --write` to refresh the static navigation, stylesheet revisions and root error page. Run `node scripts/layout.mjs` to check for drift. The storefront uses the responsive images, fonts and shared styles under `site/media/glass/`. `/alerts` collects one-time launch alerts. The shared drawer at `/cart` also accepts legacy alert links in preview mode. The header bag stays hidden until live mode has at least one valid item. A direct visit requires the visitor to select an item. The internal component reference is at `/styleguide`.

### Storefront checks

- Run `node --test tests/*.test.mjs` and `node scripts/layout.mjs` to check the site and generated navigation.
- With Python Playwright and Chromium installed, run `python3 tests/drawers.py`. It serves local files in the browser, simulates inventory and notification responses, and never contacts the signup service. It checks repeat signups, keyboard focus, quantity changes, product notices and the empty bag.
- Run `python3 -B tests/wordmarks.py` with the same browser tools to check wordmark sizing with cached or missing navigation styles, blocked images and a visible or hidden bag.
- To regenerate the committed icons, run `node scripts/icons.mjs`. The favicon and full mark are separate SVGs in `site/brand/`. The site serves the committed files directly.

Greenfield project set up for [Elephant-Goldfish Model](https://github.com/google/elephant-goldfish-model) (EGM) design-driven development.

Design documents live in `docs/designs/`. Project context for an Elephant session lives in `_agents/skills/ghklabs_elephant/SKILL.md`.

## Install the plugin

Install the full plugin so skills can read reviewer prompts and document standards. Copying `skills/` alone is not enough.

Cursor support is experimental. From a clean checkout of `google/elephant-goldfish-model`:

```sh
git diff --exit-code HEAD
egm_candidate="$HOME/.cursor/plugins/local/egm"
mkdir -p "$(dirname "$egm_candidate")"
mkdir "$egm_candidate" && {
  cp -R .cursor-plugin skills agents resources docs LICENSE "$egm_candidate/" &&
  git rev-parse HEAD > "$egm_candidate/.egm-source-sha"
}
```

Reload Cursor and confirm the plugin in Customize. Supported hosts (Antigravity, Claude Code, Codex) are documented in that repository's harness guide.

## Workflow

1. Read `_agents/skills/ghklabs_elephant/SKILL.md` at the start of a design session.
2. `/egm-brainstorm` to stress-test an idea and write a concept brief.
3. `/egm-draft` to turn that brief into a design under `docs/designs/`.
4. `/egm-review` for a fresh Goldfish review.
5. Open a pull request for human review, then implement from the design.

Add each accepted design to `docs/designs/SITEMAP.md`.

### Science references

Edit `docs/studies.json`, then run `node scripts/evidence.mjs --write` and `node --test tests/*.test.mjs`. Keep the anchor stable. Each setting maps to an evidence class in `scripts/evidence.mjs`. Review the design, finding and limitation together against the original record. Keep product links internal and their approved labels in `tests/evidence.test.mjs`. Never copy study summaries into product pages or metadata.

The initial three notes were checked against the [Ufnalska full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC8653159/) and the PubMed abstracts for [Maquart](https://pubmed.ncbi.nlm.nih.gov/3169264/) and [Miller](https://pubmed.ncbi.nlm.nih.gov/16847171/). CI checks structure and drift. Scientific interpretation and claim review remain editorial responsibilities.

Run `node scripts/checkout.mjs` for the [offline Shopify readiness report](docs/designs/release-operations.md#offline-checkout-rehearsal). This command makes no network requests and cannot place an order.
