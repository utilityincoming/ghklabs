# Lot release and the public lot register

Status: accepted 2026-12-13 (merged in utilityincoming/ghklabs#48). Revision 1, proposed 2026-12-13: the notify email moves to switch 3, plus the field map and the release message copy.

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
| 2. Checkout | `mode: "live"` in `site/config.js`, with a payment path, and the product has a current released lot. | Principal, after Gate E (entity, responsible person, processor) |
| 3. The one email | People who asked for that product get the single email they were promised. | Operator, after switch 2 is live for that product |

Switch 1 does not need switch 2. A visitor can read and check a real certificate before anything is for sale.

**Revision 1: the email waits for checkout.** Every signup was promised "One email when this lot ships, no list" (`site/notify.js`, `/thank-you`). An email sent at switch 1 would spend that one email on a product nobody can buy, so it waits until the product is purchasable. The serum and the powder switch separately: powder checkout waits on processor acceptance ([storefront.md](storefront.md) Q3), and the powder email waits with it.

### Field map: pending to live

Every brace on a lot surface, its register key, and its source document. A blank row stays pending, so a missing figure never blocks the others.

| Fact | Register key | Source | Fills |
| --- | --- | --- | --- |
| Lot code | `lotCode` | The unit and the COA | Home register and specimen, `/quality`, serum lot section, powder spec table |
| Released date | `releasedOn` | COA | Same as lot code |
| Certificate file | `coa.path` (the file goes in `site/coa/`) | Supply partner, unedited | COA links on all four pages |
| File hash | `coa.sha256`, `coa.recordedOn` | `node scripts/lot-check.mjs --hash` | Home register, `/quality` ledger and in-browser check |
| Identity method (result if stated) | `figures.identity.method`, `.result` | COA | `/quality`, serum lot line, powder "Test method" |
| Purity and its method | `figures.purity.value`, `.method` | COA | `/quality`, serum lot line, powder "Purity" |
| Appearance | `figures.appearance` | COA, if reported | `/quality` |
| Storage | `figures.storage` | COA, if reported | `/quality`, powder "Storage" |
| Serum percent | `label.percent` | Finished-product label or formula sheet | Serum "Concentration and full INCI" |
| Serum net contents | `label.netContents` | Label | Serum "Target fill" (both places) |
| Serum pH | `label.pH` | Formula sheet | Register only. No surface renders it until a design places it. |
| Powder net weight per pack | `packs.R1`, `packs.R2` | Pack labels | Powder "Net weight" |
| Recall | `status`, `recall.on`, `recall.note` | Operator decision | First line on every surface for that lot |

Outside the register, and still blocking launch rather than switch 1: full INCI (printed on the package; the page points to it), `{price}` (`site/pricebook.json`), and `{entity}`, `{address}` and `{support_email}` (Gate A and Gate E).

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
9. After checkout opens for that product (switch 2), send the one email (switch 3).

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
- The event id is derived from product and lot, so a repeat publish of the same release is recognizable. The [SQL delivery service](webhook-api.md) retains the publication audience, rejects conflicting replays and supersedes pending releases on recall.
- Under the reseller model we ingest a partner's release and do not originate it ([fulfillment-model.md](fulfillment-model.md) §6). Here the event announces that the register changed. The payload carries no figures, so subscribers read them from `/lots.json`, the one source.

### The one email (switch 3)

The notify list stores one property per SKU: `ghk_notify_p1_source`, `ghk_notify_r1_source`, `ghk_notify_r2_source`. Email delivery is outside today's integration (README), so in the MVP this is a manual Resend broadcast:

- **Audience.** For the serum, contacts with `ghk_notify_p1_source`. For the powder, contacts with `ghk_notify_r1_source` or `ghk_notify_r2_source`, as one segment with one email even if both packs were requested. A contact who asked for both products gets one email per product. If both switch on the same day, send only the combined message.
- **Once.** Export the segment when you send and keep it with the release record. Later lots do not email these contacts again, because the promise was "no list". A later announcement list needs a new, separate opt-in, with its own design.
- **Unsubscribe.** Resend's broadcast unsubscribe link stays in the footer. Contacts who unsubscribed are excluded automatically.
- **Figures.** Copy them from `/lots.json` as deployed, not retyped from the PDF, so the email and the page cannot differ. Leave out a line whose figure the register leaves out.
- **Gate.** The footer needs `{entity}` and `{address}` (commercial email). Without them the email does not send: Gate E, not a copy question. Not legal advice; counsel confirms the footer.
- **Claim class.** The same banned-word list and claim class as the product page the email links to. No subject-line adjectives about skin. No discount, urgency, or countdown.

#### Serum (`cosmetic_appearance`)

Subject: Copper Tripeptide-1 serum, lot {lot}, is ready to order

> You asked for one email when this lot ships. This is it.
>
> Copper Tripeptide-1 serum, {netContents}, Copper Tripeptide-1 at {percent} on the label. The current lot is {lot}, released {releasedOn}. The manufacturer's certificate and the hash we recorded for it are on the quality page: https://ghklabs.com/quality#lot-serum-{lot}
>
> It is a cosmetic for the look of fine lines and skin that feels moisturized. Patch-test the inner forearm first.
>
> Shop the serum: https://ghklabs.com/shop/serum
>
> That was the one email. We will not add you to a list.
>
> GHK Labs · {entity} · {address}

#### Powder (`identity_only`)

Subject: GHK-Cu powder, lot {lot}, is ready to order

> You asked for one email when this lot ships. This is it.
>
> GHK-Cu, a cosmetic ingredient for formulators, in 1 g and 5 g packs. Lot {lot}, released {releasedOn}. Purity {purity} by {method}, the figure on the manufacturer's certificate: https://ghklabs.com/quality#lot-powder-{lot}
>
> Not a finished cosmetic. Not sold to swallow or inject. You confirm the formulator notice before checkout.
>
> Read the powder spec: https://ghklabs.com/shop/powder
>
> That was the one email. We will not add you to a list.
>
> GHK Labs · {entity} · {address}

#### Combined (both products on the same day)

Subject: Copper Tripeptide-1 serum and GHK-Cu powder are ready to order

> The serum paragraph, then the powder paragraph, each with its own lot line and link, then the closing two lines once.

## Out of scope

Shopify metafields, automatic ingestion from a partner feed, per-order lot binding, payment, and the notify email copy.

## Open questions

1. **First lot data.** Certificate PDFs, lot codes and label figures for the serum and the powder. Blocking for switch 1, not this design.
2. **Notify email copy.** Drafted in revision 1 (The one email). Default: not sent until the principal approves it and `{entity}` and `{address}` exist.
3. **Pre-render.** Bake the register into HTML at deploy so crawlers see lot facts? Default: no until there is a build step for another reason.
4. **Second reviewer.** Who compares the figures against the PDF in step 6? Default: the principal.

## Implementation

- `site/lots.json`: the register, empty (`"lots": []`) until a lot exists.
- `site/lots.js`: validation, current-lot selection, slot rendering, browser hash check, and the live-mode buy interlock signal.
- `scripts/lot-check.mjs`: schema, file hashes, and the append-only comparison against a git ref.
- `webhook/lot.go`: payload validation for `lot.released` and `lot.recalled`.
- `docs/lot-release-runbook.md`: the operator checklist.
- Tests use a synthetic fixture lot under `tests/fixtures/`. Fixture values are not product data and are never served.
