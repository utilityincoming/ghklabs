# Design index

Index of Elephant-Goldfish design artifacts for ghklabs. Add a row when a design is added or its status changes.

| Document | Status | Summary |
| --- | --- | --- |
| [webhook-api.md](webhook-api.md) | accepted | HTTP API to register endpoints, publish events, and drain a SQL-backed delivery queue. |
| [marketing-site.md](marketing-site.md) | accepted | Static product page for outbound delivery. Light page. The attributed blue is `#6c9ef9`, the transmitted color of the 606 nm copper band. |
| [brand-color.md](brand-color.md) | proposed | Copper Blue No. 02 (`#102FC4`), from the cobalt-blue look of fresh Batch 02 GHK-Cu serum. Brand primitives, semantic light/dark tokens, contrast table. Supersedes the marketing-site color section. |
| [art-direction.md](art-direction.md) | proposed | Batch 02 laboratory editorial: one ink, hairline structure, classified figures, route characters, and how the renderings were graded. |
| [storefront.md](storefront.md) | accepted | Next.js and Shopify reseller storefront (merchant of record, dropship) for cosmetic copper-peptide serums and formulator powder, including claim limits, page model, and fulfillment. |
| [brand-voice.md](brand-voice.md) | accepted | Voice for first storefront copy, plus serum copy in The Ordinary’s page shape and raw copy in Peptaura’s spec-table shape, inside the cosmetic claim class. |
| [storefront-copy.md](storefront-copy.md) | accepted | Publish-ready storefront copy in the brand voice, with the authority order written into each selling page: seller versus lab, representative lot, purity copied from the certificate, and claim-safe metadata. `{braces}` remain unpublished facts. |
| [fulfillment-model.md](fulfillment-model.md) | accepted | Dropship reseller / merchant-of-record model: COA provenance, inventory, shipping, and consumer disclosure deltas against the storefront spec. Supply partner kept unnamed. |
| [lot-release.md](lot-release.md) | proposed | Lot register (`site/lots.json`) as the single source for every lot surface, an append-only hash ledger on `/quality` with in-browser file checks, a live-mode buy interlock, the release order, and the `lot.released` / `lot.recalled` payload contract. |
| [pre-publish-checklist.md](pre-publish-checklist.md) | accepted | The signed gate before any page, SKU, or lot goes live: facts filled, claim discipline, reseller integrity, COA/lot, compliance, and mechanics. |
| [pricing-and-products.md](pricing-and-products.md) | accepted | Focused catalog (one serum, two powder pack-weights) with raw-material price landscape, two-cost-model margin analysis (dropship serum vs. resold powder), and a premium-but-fair retail ladder. Prices suggested, gated on confidential partner wholesale and confirmed COGS. |
| [ghk-cu-history.md](ghk-cu-history.md) | draft, off launch path | Journal article `/journal/ghk-cu-history`: GHK-Cu from the 1973 plasma fraction through the 1998–2001 cosmetic launches to the 2018 price drop, with evidence class kept on each room. Not a launch page. |
| [liposomal-copper-nad.md](liposomal-copper-nad.md) | draft, off launch path | Groundwork for a liposomal multi-copper peptide cosmetic in development, then a later nanoliposomal copper peptide plus nanoliposomal NAD+ experiment. Not a SKU, formula, or claim. Launch catalog unchanged. |
| [concentrate-sku.md](concentrate-sku.md) | draft | Fourth SKU capturing a physical prototype: a 5 mL, 10% Copper Tripeptide-1 dilute-before-use concentrate. Centers on the positioning tension (blend-your-own vs. the single-strength serum) and re-voices the label's "precision dosing" claims into the banned-word-safe booster frame. Price and display name unresolved. |
| [label-truth-up.md](label-truth-up.md) | draft | Reconciles the prototype label against the accepted storefront docs. Part 2 decided: the distributor on the prototype is the unnamed supply partner and is not published; the public name stays TBD. Generic unbranded product images carry the story until a name and pack shot exist. Part 3 still proposes a period-after-opening field, confirms pH provenance, and walls manufacturer label marketing off from our claim copy. |
