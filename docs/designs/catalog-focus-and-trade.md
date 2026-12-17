# Catalog focus and trade channel

Status: draft

A review of the supply partner's full public catalog (17 products, read 2026-12-16), and what it means for the launch range in [pricing-and-products.md](pricing-and-products.md) and for a reseller (trade) channel. The partner stays unnamed, and no partner prices or terms are recorded here ([fulfillment-model.md](fulfillment-model.md), Confidentiality). The principals hold a private brief with the figures. This draft changes no SKU, price or page. It proposes changes for the principals to accept or reject.

## 1. What the partner sells

- **Copper peptide powders:** GHK-Cu HCl, GHK-Cu Acetate, Bis-GHK-Cu Acetate, AHK-Cu HCl and GHK-Cu Palmitamide. Packs run from 100 mg to 100 g. Batch analysis is published for these. They match the four materials already on `/materials`.
- **Solutions** of the first four powders at 1%, 5% and 10%, in 30 mL and 100 mL.
- **Six finished serums.** Each comes with no copper peptide or at 0.1%, 1% or 3%, and in 30 mL, 100 mL, 1 L and gallon sizes. Five are for the face and one is a scalp serum with AHK-Cu. No batch analysis is published for any of them.
- **Liposomal GHK-Cu** at 2%, in 30 mL and 100 mL.
- An empty 30 mL airless bottle.

## 2. Channel conflict (blocking for prices)

The partner sells the same goods direct to the public. For the nearest matching products, its public prices are **below** the suggested retail in [pricing-and-products.md](pricing-and-products.md): well below for the 1% serum, and slightly below for the 1 g powder. The 5 g powder and the [concentrate](concentrate-sku.md) band are both above the partner's per-gram and per-mL prices.

A buyer who compares INCI lists or searches the material name will find the partner. Disclosure justifies a premium, but not a multiple of the partner's price. Before any price is confirmed:

1. Record whether the agreement sets MAP or channel rules (fulfillment-model Q6).
2. Confirm whether any ghklabs formula is exclusive to ghklabs, or is the same product the partner sells.
3. Confirm that the partner issues a certificate for **every finished-goods lot**, not only for powders. That certificate is the honest basis for the premium, and the partner's public serum pages don't show one.

## 3. Proposed focus

| Stage | Product | Change from accepted plan |
| --- | --- | --- |
| Launch | P1 Copper Tripeptide-1 serum 1%, 30 mL | Same product. Reprice into a band set by the partner's price, about $32–38 instead of $48, unless Q2 above shows the formula is exclusive. |
| Launch | R1 GHK-Cu powder 1 g | Same product. Price at or just below the partner's 1 g price. |
| Launch | R2 GHK-Cu powder 5 g | Same product. Bring the price per gram below the partner's 10 g price per gram. The later 10 g step in `laterPowder` moves down to keep the falling per-gram ladder that `validateBook` enforces. |
| Phase 2 | Liposomal GHK-Cu 30 mL | New. The partner's product has one peptide. [liposomal-copper-nad.md](liposomal-copper-nad.md) describes L1 as multi-peptide, so L1 has to be redefined first or this product waits. Shopper checkout only. |
| Phase 2 | AHK-Cu scalp serum 30 mL | New. "Fuller-looking hair" is outside the launch appearance lines and needs counsel before any copy. |
| Decide | 10% concentrate, 5 mL | Still gated on [concentrate-sku.md](concentrate-sku.md) Q1. If shipped, its price band drops to sit near the partner's price per mL. |
| Not planned | Other powders, solutions and serums | They stay as `/materials` reference pages or are not listed. |

Margins follow the method in pricing-and-products.md §4a. With the cost unknown, the private brief solves for the highest wholesale cost that keeps a 50% shopper margin at each proposed price.

## 4. Trade channel

ghklabs is a reseller, so any trade tier stacks a second margin on a dropshipped good. That decides the shape:

- **Trade list, 1% serum only.** Approved estheticians, salons and small shops pay 40% off list, with a minimum of 6 units, on a price list separate from the shopper price. It isn't a discount: `maxDiscount` (0.15) and the dated-review rule in `site/pricing.js` keep governing shopper prices. At the planning costs in the brief, trade keeps about 35–50% gross margin on the serum. Liposomal and scalp drop to about 10–30%, so they stay shopper-only.
- **No distributor tier for finished goods.** At 50% off list the margin is thin or negative. Volume buyers go to the existing powder quote channel (pricing-and-products.md §6, 100 g and up), which never uses public checkout.
- **No ghklabs private label.** The partner already sells bulk sizes direct, so a ghklabs private-label layer leaves the downstream seller no margin.
- **Affiliates later.** Promoting ghklabs on commission fits the reseller posture. Each affiliate surface carries its own FTC 16 CFR 255 disclosure.

Trade orders are invoiced and handed to the partner by hand in the MVP, like shopper orders. A trade enquiry page and the price list are implementation work for after acceptance. They aren't part of this draft.

## 5. Open questions

1. What MAP or channel rules does the partner agreement set? Blocking for every price above.
2. Is any ghklabs formula exclusive to ghklabs?
3. Will the partner provide a certificate for each finished-goods lot?
4. Is the trade tier accepted as specified (1% serum, 40% off, minimum 6)?
5. Liposomal: should L1 be redefined to the single-peptide product, or wait?
6. Does counsel accept a hair appearance claim for the scalp serum?

## 6. Acceptance

Not accepted. On acceptance, update pricing-and-products.md §6 and `site/pricebook.json` in the same change, and add the trade price list as its own pricebook section.
