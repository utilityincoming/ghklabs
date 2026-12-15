# Releasing a lot

The operator checklist for [designs/lot-release.md](designs/lot-release.md). Run it once for each lot. It does not replace the [pre-publish checklist](designs/pre-publish-checklist.md); step 5 is that checklist.

The rule underneath every step: **the manufacturer's certificate is the only source for a figure.** If a number is not on the file, it does not go in the register.

## You need

- [ ] The manufacturer's certificate (COA) PDF for the lot, as received from the supply partner.
- [ ] The lot code printed on the unit.
- [ ] For the serum: the finished-product label or formula sheet, for percent, net contents and pH.
- [ ] For the powder: the net weight printed on each pack label (1 g, 5 g).
- [ ] A second person to compare figures against the PDF (step 6).

## Optional private preflight for a new release

Use this shortcut in preview for a new, fully documented serum or GHK-Cu powder lot. Keep the original PDF, draft and patch in a private directory outside the checkout. The patch contains the entire certificate. Do not upload it to a ticket or commit the draft. For corrections, recalls, historical records or incomplete evidence, use the register procedure below. Never fill a missing fact just to pass preflight.

1. Choose one blank template. Use a new filename so you do not overwrite a previous draft.

   ```sh
   node scripts/lot-intake.mjs --template powder > "$HOME/powder-draft.json"
   node scripts/lot-intake.mjs --template serum > "$HOME/serum-draft.json"
   ```

2. Copy the document fields described in step 3 below. For powder, add only the documented keys to `packs`. R1 covers the 1 g label and R2 covers the 5 g label. Leave out any uncovered pack. The shortcut recognizes the catalog names GHK-Cu Acetate and GHK-Cu Hydrochloride verbatim. If the certificate uses different wording, preserve it and review the mapping manually. Other materials need independent SKU approval.
3. Run the check from the repository root. The first command also works without the PDF to list missing fields. The tool checks the PDF header and end marker, computes SHA-256, derives the public filename and UTC recording date, checks the register and regenerates a temporary copy of the storefront. It cannot authenticate the issuer, read the figures or establish publication rights.

   ```sh
   node scripts/lot-intake.mjs --check "$HOME/powder-draft.json" "$HOME/original.pdf"
   node scripts/lot-check.mjs --hash "$HOME/original.pdf"
   ```

4. Compare both digests with the privately retained original. Have a second person check the exact figures, label, lot identity, pack coverage and permission to publish the complete file. Set `REVIEWED_SHA256` to that reviewed digest. Only the PDF is pinned by this hash. Review the generated text diff separately.

   ```sh
   node scripts/lot-intake.mjs --patch "$HOME/powder-draft.json" "$HOME/original.pdf" "$REVIEWED_SHA256" > "$HOME/release.patch"
   git apply --stat "$HOME/release.patch"
   git apply --check "$HOME/release.patch"
   ```

5. Inspect the private patch before any application. After approval, apply it on a release branch using `git apply "$HOME/release.patch"` and continue at step 4 below. Review the new PDF as well as the tracked changes. Material-specific document links require the independent mapping review in the release operations guide. No command above enables payment, publishes a release or contacts the notify list.

## 1. Keep the file as received

- [ ] Do not open and re-save, print to PDF, compress, rename inside a viewer, or annotate the certificate. Any change creates a different file and a different hash.
- [ ] If the certificate names the supply partner, that is the manufacturer's document and it is published as received. Do not name the partner anywhere else: copy, alt text, the register, or commit messages.

## 2. Add the file

- [ ] Save it as `site/coa/{product}-{lotCode}.pdf`, for example `site/coa/powder-{lotCode}.pdf`.
- [ ] Print its hash:

```bash
node scripts/lot-check.mjs --hash site/coa/FILE.pdf
```

## 3. Add the lot to `site/lots.json`

Add one object to `lots`. Copy each figure **character for character**: same digits, symbols, spacing and units. Every value is a string in quotes.

```json
{
  "lotCode": "",
  "product": "powder",
  "status": "released",
  "releasedOn": "",
  "representative": true,
  "source": "supplier",
  "coa": { "path": "/coa/powder-LOT.pdf", "sha256": "", "recordedOn": "" },
  "figures": {
    "suppliedForm": "",
    "identity": { "method": "" },
    "purity": { "value": "", "method": "" },
    "storage": ""
  },
  "packs": { "R1": "", "R2": "" }
}
```

- [ ] `releasedOn` is the release date on the certificate. `recordedOn` is today.
- [ ] **Delete any key the certificate does not report.** Do not leave it empty. Do not fill it from an earlier lot or a supplier spec sheet. The page shows "Not on this certificate."
- [ ] `purity` needs both `value` and `method`. If the certificate gives purity without a method, stop and ask the supply partner.
- [ ] Serum lots use `label` (`percent`, `netContents`, `inci`, `pH`) from the label or formula sheet, and no `packs`. Powder lots use `packs` and no `label`.
- [ ] Keep `representative: true` unless a partner feed guarantees which lot ships in each order.

## 4. Check

```bash
node scripts/lot-check.mjs
node scripts/lots.mjs --write
node scripts/lots.mjs
```

```bash
node --test tests/*.test.mjs
```

- [ ] The checker prints `✓`. It confirms the schema, that every file in `site/coa/` matches its recorded hash, and that nothing already in the ledger on `origin/main` was removed or changed in place.

## 5. Gates

- [ ] Run Gates A–D of [pre-publish-checklist.md](designs/pre-publish-checklist.md) for this lot. Keep the signed block with the release.
- [ ] Gate B: the new lot adds no copy. If you were tempted to write a sentence about the lot, it belongs in a design change, not the register.

## 6. Review and deploy

- [ ] Open a pull request with the PDF and the register change only.
- [ ] A second person opens the PDF and compares every figure in the diff against it.
- [ ] Merge and deploy.

## 7. Verify on the live site

- [ ] `/quality`: the lot appears, and **Check this file** says "Matches the recorded hash."
- [ ] Run `shasum -a 256` on the downloaded file and compare it with the full hash on the page.
- [ ] `/shop/serum` or `/shop/powder`: the lot section shows the lot code, the representative line, and the certificate link.
- [ ] Home: the lot register row appears.

## 8. Publish the event

```bash
curl -s -H "Authorization: Bearer $GHK_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"id":"lot.released:PRODUCT:LOT","type":"lot.released","data":{"lotCode":"LOT","product":"PRODUCT","status":"released","releasedOn":"YYYY-MM-DD","coa":{"url":"https://ghklabs.com/coa/FILE.pdf","sha256":"HASH"}}}' \
  https://ghklabs.com/v1/events
```

- [ ] A 400 means the payload breaks the contract. Fix it and resend. Nothing was queued.
- [ ] The event carries no figures. Subscribers read them from `/lots.json`.

## 9. Send the one email (after checkout opens)

Every signup was promised "One email when this lot ships, no list." Spend that email only when the product can be bought.

- [ ] Step 7 passed, `mode` is `live`, and on the live product page **Add to bag** is enabled for this product.
- [ ] `{entity}` and `{address}` exist for the footer. If not, stop: this is Gate E.
- [ ] In Resend, build the segment: serum, `ghk_notify_p1_source` is set; powder, `ghk_notify_r1_source` **or** `ghk_notify_r2_source` is set.
- [ ] Use the message for that product in [lot-release.md](designs/lot-release.md) (The one email). Fill each brace from `https://ghklabs.com/lots.json`, copying, not retyping. Leave out a line whose figure the register leaves out.
- [ ] Send a test to yourself and check every link, including the `/quality#lot-…` anchor, which goes to the lot's entry.
- [ ] Send once. Export the segment and keep it with the release record. Do not email these contacts about this product again.

## Replacing a certificate

When the manufacturer issues a corrected certificate for the same lot:

- [ ] Save it under a **new** path, such as `site/coa/powder-LOT-r2.pdf`. Never overwrite the old file.
- [ ] Move the old `{path, sha256, recordedOn}` into `coa.history` and add `replacedOn` (today) and a one-line `reason`.
- [ ] Update the figures from the new file, then run steps 4–7.

## Recalling a lot

- [ ] Set `status` to `recalled` and add `"recall": { "on": "YYYY-MM-DD", "note": "…" }`. Keep the lot, its file and its hash.
- [ ] Regenerate with `node scripts/lots.mjs --write`. Verify recalls first on `/quality` and check the affected product bindings. The lot is never shown as current and cannot be bought.
- [ ] Publish `lot.recalled` with the same shape plus `recall`, and `id` `lot.recalled:PRODUCT:LOT`.
