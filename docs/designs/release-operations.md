# Release operations

This implements the manual MVP in [fulfillment-model.md](fulfillment-model.md) and the lot model in [storefront.md](storefront.md). The checked-in register starts empty. A certificate describes a batch. It cannot establish inventory, price approval, permission to email, or the batch a buyer will receive.

## Prepare a release

1. Confirm redistribution rights and public disclosure with the manufacturer. Keep confidential files and partner terms outside this repository. If the original PDF cannot be published unchanged, hold the release. This implementation uses local public copies. Remote files need a separate verification path.
2. Follow the [lot release runbook](../lot-release-runbook.md) to enter the original in `site/coa/` and its facts in `site/lots.json`. This is the only register. Check the recorded SHA-256 against the approved original.
3. For bag eligibility require an identity method plus the serum label's `percent`, `netContents` and `inci`, or for powder the COA's `figures.suppliedForm`, purity and purity method. Document each covered pack under `packs`. Never infer coverage of the other pack. Confirm both active weights have the same supplied form.
4. Run `node scripts/lots.mjs --write`, then `node scripts/lots.mjs` and `node --test tests/*.test.mjs`. Review the generated diff and links with JavaScript off. Check each value against the source, including decimal precision, pack, release date and method. Keep signed [Gates A–F](pre-publish-checklist.md) outside the public tree. Require the register check against the previous approved branch before merging. Never deploy a partial build.

## Verify before opening orders

The generator owns marked HTML blocks, material pages, `site/current-lots.js` and `site/retail.json`. Check mode fails on drift, an unregistered file or a hash mismatch. CI compares lot and file history against the base register. To check locally after adoption, run `LOT_BASE=origin/main node scripts/lots.mjs`. Protect the branch and require the check in repository settings. Git history plus independent review is the trust anchor. The site does not sign documents.

- Check the deployed PDF download and recompute SHA-256. Check the representative wording, pack coverage, and quality link from each page. Review home and serum as `cosmetic_appearance` and powder as `identity_only`. The language scan cannot evaluate meaning or validate a claim.
- Keep preview on until the brand name, seller and address, responsible person and adverse-event route, support inbox, shipping and RMA terms, retail approvals, inventory and payment underwriting are confirmed. Keep commercial terms private.
- Live mode is for local bag QA only. A confirmed price and current binding allow a bag line. An older binding drops out on reload. Checkout stays disabled. Before launch, Shopify must revalidate SKU, price, acknowledgments, current lot and partner availability server-side. Test payment, cancellation, fulfillment handoff, order receipt and refund in sandbox. Revisit offer metadata only once ordering works.
- Only after a successful purchase rehearsal and live availability check, select the corresponding Resend property (`ghk_notify_p1_source`, `ghk_notify_r1_source` or `ghk_notify_r2_source`). Exclude unsubscribed and suppressed contacts. Deduplicate per signup and record send receipts privately before retries. Link to the correct product and pack. Capture exists today. Campaign delivery and payment integration remain separate work.
- An outbound `lot.released` event should identify the public record and digest after publication. Never treat an outbound delivery or retry as authorization to sell or email.

## Recall

Stop sales and pending fulfillment with the commerce and supply partners first. Pause messages. Set the lot status to `recalled` and supply the documented date and public note per the runbook. Regenerate, review and publish promptly. Verify that the original PDF and recall remain public. A recall removes affected bindings without falling back to an older batch. Follow the runbook for certificate replacement and outbound events.

## Offline checkout rehearsal

Run `node scripts/lots.mjs` and then `node scripts/checkout.mjs` from the repository root. The second command reports per-SKU blockers and the notice versions derived from each policy article. With no snapshot this is a diagnostic, so expected preview blockers leave CI green. It does not contact Shopify or Resend.

To validate a particular bag, pass a private JSON file outside the checkout to `node scripts/checkout.mjs /absolute/path/to/snapshot.json`. Keep credentials, customer information and actual commercial terms out of the file. A supplied request that fails validation exits nonzero.

- `variants` is keyed by SKU. Each entry has `sku`, Shopify ProductVariant GID `id`, exact `size`, `documentSha256`, `currency` (USD), integer `priceCents`, boolean `processorApproved` and `availableForSale`, integer available units `available`, and UTC epoch milliseconds `asOfMs` and `expiresMs` from the inventory review. Source these independently of browser input.
- `request` contains `country` (US), `lines` with `sku`, `qty`, saved `size`, `unitPriceCents` and certificate `hash`, and `accepted` keyed by `cosmetic` or `raw` with the version the shopper acknowledged. Mixed bags require both. Saved values only detect changes. If a price, size or certificate changes, review the item and add it again. Shopify receives the verified variant and quantity without any price override. See the synthetic fixtures in `tests/checkout.test.mjs`.
- The script compares data supplied by the operator. It cannot authenticate a snapshot or establish approval. Success only constructs a Shopify cart input in memory. Never use a customer-supplied snapshot as authority.

Before enabling any checkout route, obtain the approved Shopify store and variant map, processor approval per SKU, and a partner stock source with a freshness policy. Recheck all values server-side, repeat the powder notice at hosted checkout and enforce US shipping there. Test order totals, shipping, taxes, rejected payments, fulfillment and refunds in a test store. An offline pass does not open checkout or authorize a notification.

### Formulator pages and ordering alerts

- Edit the four identities in `site/material-catalog.js` and the matching inquiry rows in `site/materials.html`. Run `node scripts/lots.mjs --write` to refresh the four static detail pages. Commit the generated pages. CI rejects drift.
- Treat a draft click as navigation only. Until capture is enabled, record a request only when the support inbox receives an explicit request for one ordering alert. Do not enroll general inquiries, interpret a weight as a material, or transfer consent between lists.
- To activate web capture for a material, create its Resend string property using `interestProperty(id)` from the catalog module. For example, the acetate property is `ghk_notify_ghk_cu_acetate_source`. Verify that a partial update preserves all other properties and suppression settings using an authorized test contact. Set only that entry’s `capture` flag to true, regenerate and test both native and JavaScript submissions on preview. Restore false and regenerate to disable.
- Before publishing a certificate, review the exact supplied name and product mapping against the manufacturer PDF. Add the material ID and corresponding register digest to `approvedHashes` in `scripts/render-materials.mjs` only after review. The generator accepts one matching current powder record and removes the document from active display on recall. Retain history in the quality index. If the manufacturer uses a different name, review the discrepancy before changing any mapping.
- R1 and R2 still represent packs of a single GHK-Cu form. Never enter another product under those codes. Additional identities need independent commercial SKUs and register support before release. No catalog ID can be used for checkout.
- For a launch, confirm the exact material is orderable and the corresponding certificate is current. Select only matching requests (the named property equals `material` or explicit inbox consent), honor suppression, deduplicate, send once and record fulfillment. Never broadcast based on a draft click. This feature sends no automatic email.

### Offline pricing review

Build a blank calculator from the repository root with `node scripts/private-pricing/build.mjs > "$HOME/GHK-Pricing.private.html"`. Open the downloaded file locally in a browser. Keep private data outside the repository and deployment. The generated file has no external resources, storage or submission endpoint. Inputs remain in memory while switching models. Reload to discard all edits. Rebuild after price book changes. The serum model also carries the draft trade row from [catalog-focus-and-trade.md](catalog-focus-and-trade.md): 40% off list, 6 bottles per order, with the fixed processing and platform charges shared across the order. Enter the confirmed wholesale per bottle to test it.

1. Choose one material. Start from a verified batch invoice, inbound expenses and usable yield after losses. Include testing once. For finished serum, enter wholesale and inbound expense per bottle instead. Do not infer material costs from retail offers.
2. Replace the draft order assumptions with actual fee terms and seller-funded fulfillment. Use zero only for confirmed exclusions. Enter packaging and labor per pack. Model one pack per order and rerun for each shipping or promotion scenario. Fixed order charges apply once.
3. Enter the observed net comparison price for the identical material, pack and delivery basis. Keep its source, observation date and offer conditions privately. Apply the discount only to our list. The comparison gap is our net minus the observed price. A bulk quote is a separate scenario.
4. Compare the packed unit cost with the cost cap. Gross margin follows the existing book calculation before fulfillment, with conservative cent rounding. Contribution also subtracts fulfillment. The editable contribution floor starts at the corresponding gross floor as a conservative planning choice. Check the gross warning separately. The generic ladder confers no SKU or sale eligibility.
5. Recheck costs, prior discounts, review dates and contractual limits under the existing price review process. No calculation updates the public price book, approves a price or opens checkout.

### Paid order and fulfillment rehearsal

Run `node --test tests/checkout.test.mjs` for the offline order scenarios. The functions in `scripts/order-review.mjs` return proposed actions only. They have no payment, messaging or fulfillment credentials. No customer data belongs in the fixtures.

1. Run `reviewCheckout` against the verified catalog and the final server quote. Preserve the result privately against a unique checkout ID before capture. This rehearsal covers US full-price USD orders only. Unexpected discounts or edited lines require another review.
2. Before production use, authenticate the commerce event and independently fetch the current order, capture, reservation and fulfillment state. Bind one checkout to one order. Reject stale or mismatched records. A redirect, signup confirmation or browser bag cannot establish payment.
3. Run `reviewOrder` against that record, current lot bindings and previously completed action keys. Reconcile mismatches with the commerce provider before retrying. Recheck cancellations and recalls immediately before dispatch. Stop pending work with the partner if a hold arises after transmission.
4. A receipt records payment only. Use a single confirmation sender and retain separate receipt and fulfillment keys. Production needs durable unique keys, atomic claims and reconciliation with provider receipts after uncertain delivery. The in-memory test set only simulates completed work.
5. Hold the whole shipment for a changed certificate, missing reservation or partial fulfillment. Check the actual pack and lot with the partner. The reviewed document hash does not identify the shipped unit. Provide tracking only after shipment confirmation.
6. Test real cancellations, refunds, notification delivery and partner acknowledgment in a sandbox before enabling checkout. Verify the inbox, seller details, return terms and responsible person’s reporting route. The support page directs customers to the label for reaction reporting. The general inbox helps locate that contact.

#### Partner acknowledgment and tracking

Use `reviewDispatch(review, order, partner, current, completed, now)` after handoff. These inputs are normalized test records. Validate the mapping against the Shopify and fulfillment partner sandboxes before connecting either system.

- Supply a fresh paid order and `project(register.lots).current` from the verified register. Record the completed handoff as `fulfillment/<orderId>` and the verified partner response as `ack/<orderId>/<acknowledgmentId>`.
- Match the partner’s `orderId`, `handoffKey` and `acknowledgmentId`. Use epoch milliseconds for `asOfMs`, `expiresMs` and the review clock. Require one line per SKU with the reviewed merchandise ID, quantity, size and physical lot code.
- At `reserved`, confirm every line is reserved. A printed label still means awaiting shipment. At `shipped`, require full fulfillment, a carrier acceptance scan (`carrierAcceptedMs`), carrier code and tracking number. Record `tracking/<orderId>` after confirmed delivery of the notice to suppress repeats.
- On hold, suspend notices and stop any pending shipment with the partner. If the carrier already has the parcel, escalate to operations for reconciliation and any necessary recall response. Review split shipments manually.

### Storefront pricing and document review

The price book contains planning estimates. This is a public repository.
Keep actual wholesale quotes and cost reviews outside Git. The Vercel upload
excludes `site/pricebook.json`. Both `/retail.json` and the legacy
`/pricebook.json` resolve to the generated retail catalog. Run the lot
generator after any change to mode, price review or lot coverage.

- Preview carries names, SKUs and powder weights only. In live bag mode,
  a SKU also needs a current lot binding and dated, confirmed retail to
  include a price. The product page checks eligibility again. The catalog
  does not establish sale availability or enable payment.
- Inspect both catalog URLs on the preview. Confirm the direct source path
  `/site/pricebook.json` cannot return planning data. Test both powder weights
  and the serum page. Recheck after production deployment.
- In **Documents to collect**, use the row for the intended SKU to request
  only missing facts. Check the physical pump, target fill, product imagery
  and directions against the final serum label and package. Verify powder
  pack coverage separately. Record only approved public facts in the lot
  register. If the SKU is recalled, prioritize the fulfillment stop.
- The report lists evidence to collect. A cleared list cannot substitute
  for seller and policy approval, the full pre-publish checklist or the
  payment and fulfillment rehearsal.

### Private launch dashboard

Run from the repository root after fetching the intended base branch.

```sh
LOT_BASE=origin/main node scripts/readiness/report.mjs > "$HOME/GHK-Readiness.private.html"
```

Open the output locally. To include an inventory and processor snapshot, pass the same private JSON file used by `scripts/checkout.mjs` after the script name. Only the `variants` map is used. Keep snapshots outside the repository. Use `--json` before the optional path for a machine-readable summary.

- The report is a point-in-time check. Rebuild after a release, recall, configuration change or stock expiry. No service is queried. Unknown stock means no snapshot was supplied for that SKU.
- Eligibility checks one unit at the generation time and uses the existing checkout rules. Failed repository checks block the count. Catalog interests are listed separately. A passing stock or processor field only reflects the supplied snapshot.
- Policy flags identify unresolved text. Verify all terms and manual sign-offs independently, even when no markers remain. Record approvals privately. A clean dashboard does not authorize sales.
- A nonzero exit indicates a failed check or unavailable report. Rerun the indicated checks before relying on the output. A zero exit only means the checks ran successfully. Business blockers are expected during preview.

## Public seller identity

Keep both fields in `config/seller.json` null until the registered seller name
and public business address are verified and approved for publication. Never
put private registration documents, supplier information or an internal
returns address here. The brand and support email do not establish legal identity.

Set both fields together, run `node scripts/seller.mjs --write`, and inspect
the four policy diffs. Run `node scripts/seller.mjs` to check consistency.
The register workflow and private dashboard run this check. A passing check
can include the pending state. Confirm the identity separately and retain
each policy hold until its remaining commercial terms are approved.

## Prelaunch alerts

During preview, the home hero links directly to the one-time alert form for the
featured format. Serum opens with P1 selected. Powder suggests 1 g (R1) with
5 g (R2) alongside it. The choice stays editable. Direct visits have no default.
The product link and comparison remain available. The alert never reserves
stock, takes payment or grants priority.

Measure the enhanced form with Vercel events. Use the request path, source
and selected SKU to separate hero, product and generic signups. Count
`notify_start` on first interaction, `notify_submit` per attempt,
`notify_failure` by category and `notify_success` after a save receipt.
`notify_abandon` is a best-effort page exit before submission. A failed or
in-flight submission is not an abandonment. Changing the selection can
change the SKU between start and submit. Native submissions, blocked
analytics and exits without pagehide are outside this funnel. A repeat save
is not another subscriber. Reconcile with distinct Resend contacts per SKU
before reporting demand. Never send email addresses or response text to analytics.

### One-time availability email

After the purchase rehearsal and the approval checks above, preview the
matching message internally. Use the exact orderable variant.

| Interest | Product | Order link |
| --- | --- | --- |
| P1 | Copper Peptide Serum | https://ghklabs.com/shop/serum |
| R1 | GHK-Cu Powder · 1 g | https://ghklabs.com/shop/powder?pack=R1 |
| R2 | GHK-Cu Powder · 5 g | https://ghklabs.com/shop/powder?pack=R2 |

**Subject** — [Product] is available at GHK Labs

> You asked for a one-time alert when [Product] became available.
> You can now [view the product and order](order-link).
>
> This completes your request for this item. For help, contact support@ghklabs.com.

For either powder pack, include “For cosmetic formulation only.” before the
link. Replace the placeholders, include the approved sender footer and
unsubscribe link, and verify the destination and selected weight before
sending. No campaign is triggered by a signup, deploy or lot event.
