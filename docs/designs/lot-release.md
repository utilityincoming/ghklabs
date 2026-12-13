# Lot release and the public lot register

Status: proposed

This design moves the site from "awaiting the first lot" to published lots without redesigning the site. It describes one checked-in lot register. Every lot and quality surface reads that register. The register keeps a hash for each manufacturer certificate. A release follows a fixed order, ending with a `lot.released` event. Not legal advice. [pre-publish-checklist.md](pre-publish-checklist.md) still gates every lot.

It implements the Lot and COA model in [storefront.md](storefront.md), as amended by [fulfillment-model.md](fulfillment-model.md), for the storefront that exists: static HTML on Vercel, without Shopify. When Shopify arrives, its metafields mirror this register. It does not replace the register.

## Problem

There is no released lot today, and the pending state is written into four pages by hand:

| Surface | Pending text today |
| --- | --- |
| Home, specimen row and lot register table | "Awaiting release", "Posted at release", "Recorded at release" |
| `/quality`, lot status line | "Awaiting the first released lot" |
| `/shop/serum`, Lot and certificate | "will be posted when the first lot is released" |
| `/shop/powder`, Lot specifications | five "Pending certificate" rows |

If a release meant editing four HTML files, two pages could disagree, a hash could be skipped, or a figure could be retyped with a rounding. The accepted copy forbids all three ([storefront-copy.md](storefront-copy.md), Quality: "One figure, the same characters as the file").

## Decision

### One register: `site/lots.json`

The register is the only place a lot fact is written. It is served at `/lots.json`. Certificates are served unedited from `/coa/`. Nothing else in the repo states a lot code, a certificate figure, or a hash.

```json
{
  "schema": 1,
  "lots": [
    {
      "lotCode": "",
      "product": "serum",
      "status": "released",
      "releasedOn": "YYYY-MM-DD",
      "representative": true,
      "source": "supplier",
      "coa": {
        "path": "/coa/serum-LOT.pdf",
        "sha256": "64 lowercase hex characters",
        "recordedOn": "YYYY-MM-DD",
        "history": []
      },
      "figures": {
        "identity": { "method": "", "result": "" },
        "purity": { "value": "", "method": "" },
        "appearance": "",
        "storage": ""
      },
      "label": { "percent": "", "netContents": "", "pH": "" },
      "packs": { "R1": "", "R2": "" },
      "recall": { "on": "YYYY-MM-DD", "note": "" }
    }
  ]
}
```

Rules, each enforced by the checker (below):

1. **Strings, not numbers.** Every figure is a string, copied character for character from the certificate or label. JSON numbers are rejected, so `99.20%` can never become `99.2`.
2. **Absent means absent.** A figure the certificate does not report is left out. It is never set to an empty string or estimated. Surfaces render a missing figure as "Not on this certificate". They do not fill it from another lot.
3. **Method rides with purity.** `purity.value` without `purity.method` is invalid.
4. **`product`** is `serum` or `powder`. A powder lot covers both packs, because the 1 g and 5 g packs are repacked from one batch. `packs` holds the net weight printed on each pack's label. `label` is serum-only and comes from the finished-product label or formula sheet, per Gate A.
5. **`source` is always `supplier`.** The page never presents a figure as our own test ([fulfillment-model.md](fulfillment-model.md), Gate C).
6. **`representative`** stays `true` unless a partner feed guarantees the lot in each order. It renders the accepted microcopy "Certificate shown is the current released lot. The unit that ships carries its own code."
7. **`status`** is `released` or `recalled`. A recalled lot needs `recall.on` and `recall.note`, and it stays in the register.
8. **Dates** are ISO `YYYY-MM-DD` and are not in the future at check time.

### The ledger is append-only

The register is the public ledger. Git history is its audit trail.

- A lot, once merged, is never removed. Recall changes its status and keeps the row.
- **A certificate file is never replaced in place.** A corrected certificate gets a new path. The old `{path, sha256, recordedOn}` moves into `coa.history` with `replacedOn` and a one-line `reason`, and the old path is never reused ([storefront-copy.md](storefront-copy.md), Quality: "The old link is not quietly reused").
- The checker compares the register with a base git ref, by default `origin/main`. It fails if a lot disappeared, a recorded hash changed without moving to history, or a history entry was dropped.
- It hashes every file under `site/coa/` and fails if any file's SHA-256 differs from its record, or if a file has no lot.

Anyone can check the ledger: `/quality` shows each full hash, how to run `shasum -a 256` on the downloaded file, and a "Check this file" button. The button fetches the certificate and hashes it in the browser with Web Crypto. It reports either "Matches the recorded hash" or "Does not match the recorded hash. Treat this file as unverified."

### Surfaces read the register

`site/lots.js` loads `/lots.json`, validates it with the checker's rules, and fills marked slots (`data-lot="…"`) on the home, quality, serum and powder pages.

- **The checked-in HTML stays the pending state.** If the register is empty, missing, or invalid, the page stays exactly as it ships today. It fails closed.
- **Current lot** for a product: the released lot with the latest `releasedOn`, ignoring recalled lots.
- **Recall first.** A recalled lot renders the accepted banner "Recalled: lot {lot}. Do not use." in the first line of its row and is never the current lot.
- **Buy-path interlock.** When `mode` is `live`, the add-to-bag button stays disabled for a product without a current released lot, whatever the price book says (Gate D: "A product with no released COA is not `availableForSale`"). Preview mode, where people join the notify list, is unaffected.
- Lot facts never change the claim class or the copy around them. They only fill braces that are already accepted.

Rendering is client-side to keep the checked-in static architecture. Crawlers see the pending text until a later change pre-renders the register into HTML. That is a follow-up, not a launch blocker: structured data does not carry lot figures.

### Three switches, in order

| Switch | What changes | Who flips it |
| --- | --- | --- |
| 1. Lot published | A row in `lots.json` and the certificate in `site/coa/`. Lot surfaces go live. Notify capture continues. | Operator, after Gates A–D for the lot |
| 2. Notify conversion | People who asked for that product hear about the release. | Operator, after switch 1 is live and verified |
| 3. Checkout | `mode: "live"` in `site/config.js`, with a payment path. | Principal, after Gate E (entity, responsible person, processor) |

Switch 1 does not need switch 3. A visitor can read and check a real certificate before anything is for sale, which is the trust the notify list was promised.

### Release order (operator)

The operator checklist lives in [lot-release-runbook.md](../lot-release-runbook.md) (see Implementation). In short:

1. Receive the manufacturer's certificate. Do not edit, re-save, or print-to-PDF it.
2. Save it as `site/coa/{product}-{lotCode}.pdf`.
3. Add the lot to `site/lots.json`, copying each figure character for character. Leave out what the file does not report.
4. Run `node scripts/lot-check.mjs`. It hashes the file and checks the register against `origin/main`.
5. Run Gates A–D of the pre-publish checklist for the lot and record the sign-off with the release.
6. Open a pull request. A second person compares each figure with the PDF. Merge and deploy.
7. On the live site, open `/quality`, press "Check this file", and confirm it matches.
8. Publish `lot.released` (below).
9. Convert the notify list for that product (switch 2).

### `lot.released` and `lot.recalled`

Events still go through the accepted webhook API. This design adds a payload contract for two event types. `POST /v1/events` rejects a `lot.*` event that breaks it with a 400, so a malformed trust signal is never queued:

```json
{
  "id": "lot.released:{product}:{lotCode}",
  "type": "lot.released",
  "data": {
    "lotCode": "…",
    "product": "serum",
    "status": "released",
    "releasedOn": "YYYY-MM-DD",
    "coa": { "url": "https://ghklabs.com/coa/…", "sha256": "…" }
  }
}
```

- `lotCode`, `product`, `releasedOn` and `coa` are required. `coa.url` must be `https`, and `coa.sha256` must be 64 lowercase hex characters.
- `lot.recalled` adds `recall.on` and `recall.note`, with `status: "recalled"`.
- The event id is derived from product and lot, so a repeat publish of the same release is recognizable. Making publish idempotent on event id is a follow-up to [webhook-api.md](webhook-api.md).
- Under the reseller model we ingest a partner's release and do not originate it ([fulfillment-model.md](fulfillment-model.md) §6). Here the event announces that the register changed. The payload carries no figures, so subscribers read them from `/lots.json`, the one source.

### Notify conversion

The notify list stores one property per SKU (`ghk_notify_{sku}_source`). At switch 2 the operator sends one message to contacts with the property for that product. The message names the lot, links `/quality`, and says whether checkout is open. Sending email is outside today's integration (README: "Email delivery is a separate future integration"), so in the MVP this is a manual broadcast from the Resend dashboard, segmented by that property. The message copy is an open question: it needs its own copy block in the claim class before it is sent.

## Out of scope

Shopify metafields, automatic ingestion from a partner feed, per-order lot binding, payment, and the notify email copy.

## Open questions

1. **First lot data.** Certificate PDFs, lot codes and label figures for the serum and the powder. Blocking for switch 1, not this design.
2. **Notify email copy.** A copy block for the release message (switch 2). Default: not sent until it is written and reviewed.
3. **Pre-render.** Bake the register into HTML at deploy so crawlers see lot facts? Default: no until there is a build step for another reason.
4. **Second reviewer.** Who compares the figures against the PDF in step 6? Default: the principal.

## Implementation

- `site/lots.json`: the register, empty (`"lots": []`) until a lot exists.
- `site/lots.js`: validation, current-lot selection, slot rendering, browser hash check, and the live-mode buy interlock signal.
- `scripts/lot-check.mjs`: schema, file hashes, and the append-only comparison against a git ref.
- `webhook/lot.go`: payload validation for `lot.released` and `lot.recalled`.
- `docs/lot-release-runbook.md`: the operator checklist.
- Tests use a synthetic fixture lot under `tests/fixtures/`. Fixture values are not product data and are never served.
