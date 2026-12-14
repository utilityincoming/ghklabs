# Release operations

This implements the manual MVP in [fulfillment-model.md](fulfillment-model.md) and the lot model in [storefront.md](storefront.md). The checked-in register starts empty. A certificate describes a batch. It cannot establish inventory, price approval, permission to email, or the batch a buyer will receive.

## Prepare a release

1. Confirm redistribution rights and public disclosure with the manufacturer. Keep confidential files and partner terms outside this repository. If the original PDF cannot be published unchanged, hold the release. This implementation uses local public copies. Remote files need a separate verification path.
2. Run `sha256sum ORIGINAL.pdf` against the approved original. Copy it unchanged to `site/coas/<lowercase digest>.pdf`. Compare the digest with the independently reviewed source. A hash detects a change in bytes. It cannot validate authorship, safety or transcription.
3. Append an object to `releases/events.json`. Use exact strings. Never use the prototype label, an illustration or a target value. All fields here are public.
   - Set `type` to `release`, `source` to `supplier`, and `product` to `serum` or `powder`. Match `lot` on the unit and certificate. Copy `releasedOn` (YYYY-MM-DD) and `identityMethod` from that COA. Pin `documentSha256` from step 2.
   - For serum, include a `label` object with `percent`, `size` and `inci` from the finished label. Omit pH. No formula sheet is assumed.
   - For powder, copy `suppliedForm` exactly from the manufacturer’s certificate. Check that both pack weights describe the same material. If forms differ, hold publication and review the catalog identity. Copy `purity` including its comparator and percent sign, `purityMethod`, and optional `storage` only from the COA. Include a `packs` object mapping each covered SKU to its documented net weight. R1 is 1 g and R2 is 5 g. Include both only if both are covered by that batch. Do not infer a second pack from the first.
4. Run `node scripts/lots.mjs --write`, then `node scripts/lots.mjs` and `node --test tests/*.test.mjs`. Review the generated diff and links with JavaScript off. Check each value against the source, including decimal precision, pack, release date and method. Keep signed [Gates A–F](pre-publish-checklist.md) outside the public tree. Require the register check against the previous approved branch before merging. Never deploy a partial build.

## Verify before opening orders

The generator owns only marked HTML blocks and `site/current-lots.js`. Check mode fails on drift, an unregistered file or a hash mismatch. CI compares the event prefix against the base commit when that commit contains the journal. To check locally after adoption, run `LOT_BASE=origin/main node scripts/lots.mjs`. Protect the branch and require the check in repository settings. Git history plus independent review is the trust anchor. The site does not sign documents.

- Check the deployed PDF download and recompute SHA-256. Check the representative wording, pack coverage, and quality link from each page. Review home and serum as `cosmetic_appearance` and powder as `identity_only`. The language scan cannot evaluate meaning or validate a claim.
- Keep preview on until the brand name, seller and address, responsible person and adverse-event route, support inbox, shipping and RMA terms, retail approvals, inventory and payment underwriting are confirmed. Keep commercial terms private.
- Live mode is for local bag QA only. A confirmed price and current binding allow a bag line. An older binding drops out on reload. Checkout stays disabled. Before launch, Shopify must revalidate SKU, price, acknowledgments, current lot and partner availability server-side. Test payment, cancellation, fulfillment handoff, order receipt and refund in sandbox. Revisit offer metadata only once ordering works.
- Only after a successful purchase rehearsal and live availability check, select the corresponding Resend property (`ghk_notify_p1_source`, `ghk_notify_r1_source` or `ghk_notify_r2_source`). Exclude unsubscribed and suppressed contacts. Deduplicate per signup and record send receipts privately before retries. Link to the correct product and pack. Capture exists today. Campaign delivery and payment integration remain separate work.
- A future outbound `lot.released` event should identify the public record and digest after publication. Never treat an outbound delivery or retry as authorization to sell or email.

## Recall

Stop sales and pending fulfillment with the commerce and supply partners first. Pause messages. Append `type` = `recall`, the exact `product` and `lot`, and the documented `recalledOn` date. Regenerate, review and publish promptly. Verify the notice, original PDF, and absence of each affected binding. Check other packs separately. Never roll back to an older site that hides a recall. Coordinate affected orders and required communications with the responsible person.

A batch may cover multiple packs. Releasing another batch changes only the listed packs. Recall removes all remaining bindings to the affected batch without falling back. A replacement document for an existing code needs a reviewed revision design before publication. Do not overwrite the original.
