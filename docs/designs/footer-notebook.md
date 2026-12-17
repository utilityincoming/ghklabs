# Footer: notebook close

Status: accepted. Gary chose this direction on 2026-12-17 (America/Chicago) from three footer studies, and accepted it by asking for the build. Builds on [art-direction.md](art-direction.md) and [brand-color.md](brand-color.md). Does not change the wordmark, the public name, or any page’s tagline.

## Idea

The footer is the last page of the laboratory notebook. A silver hairline opens it. A mono index names the seller. The wordmark and the page’s existing tagline stay in the first column. Shop and Policies are labeled groups, so the links stop wrapping into an unlabeled row. A second hairline closes the page with the year. The legal entity and address appear on that line only after Gate A has them.

The public spelling stays the provisional "GHK Labs" from [storefront-copy.md](storefront-copy.md). The wordmark stays `GHK` in Instrument Serif roman and `Labs` in Instrument Serif italic. No new mark, square, or copper rule.

## Structure

One `footer` landmark on every page that already has `data-site-footer`.

1. **Index.** `01 — Seller`. IBM Plex Mono, Laboratory Silver, the same label scale as other mono indexes. It is not a link.
2. **Identity.** The existing brand link home, with `aria-label="GHK Labs home"`. Under it, the tagline already on that page. Cosmetic pages keep "Copper Tripeptide-1 for the look and feel of skin." Formulator pages keep "Copper peptides for cosmetic formulators."
3. **Shop.** A nav labeled Shop. Links, in order: Serum (`/shop/serum`), Powder (`/shop/powder`), Quality (`/quality`). This replaces the single Shop link. Science stays in the header.
4. **Policies.** A nav labeled Policies. Links, in order, with their current URLs and full labels: Shipping, Returns, Cosmetic disclaimer, Privacy, Terms, Raw material notice.
5. **Close.** A hairline, then one row: `© {year} GHK Labs` and, when both exist, `{entity}` and `{address}` from Gate A. Until both exist, that half of the row is absent. No placeholder sentence is rendered.

The link for the current page keeps `aria-current="page"`.

Wide layout is three columns: identity, Shop, Policies. The close row spans all three. At the existing 720 px breakpoint the columns stack in that order, identity first, and the close row stacks the year above the entity line when the entity line is present.

## Color

The band stays `--inverse-bg` with `--inverse-text`. The opening rule is 1 px Laboratory Silver. The closing rule is 1 px `--line` as used on the dark footer. Group labels use the dark accent (`#9DB1FF` in the current dark scheme). Body links stay inverse text and underline on hover, as they do now. No second brand color in this band.

## Out of scope

- A new trade name, symbol, or tagline.
- Header, bag, or page content.
- Shortening policy labels so they fit one row.
- Printing the supply partner’s name. Fulfillment copy stays on the shipping page.

## Implementation

`site/layout.js` is the source for the footer string. Each HTML file under `site/` copies that string into `data-site-footer` for readers without JavaScript. The year in the close row is 2026 until the checked-in pages are updated. The brand link is the same element the header uses, including the mark.
