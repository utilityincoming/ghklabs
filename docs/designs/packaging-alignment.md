# Packaging alignment: the notebook, opened

Status: draft

The serum ships in a clear airless pump bottle. The site keeps the laboratory notebook (square plates, hairlines, figure captions) on every storefront page.

## Decided

- **Format.** One **30 mL clear airless pump bottle**, with net contents pending label confirmation. The owner confirmed the airless pump on 2026-12-25. It replaces the 3 × 7 mL set with an applicator.
- **Lot code.** The storefront does not say that packages carry a lot code for now. Checkout still requires a released lot in `site/lots.json`.
- **Name.** The public name stays GHK Labs. The supply-partner rule in [label-truth-up.md](label-truth-up.md) §2.2 covers images and alt text as well as copy.
- **Scope.** Every storefront page, including launch, alerts, the bag, policies and error pages. Prices and signup behavior are unchanged.
- **Closer to the original.** The manufacturer preferred the first white notebook. The square mark, four-link header (Serum, Powder, Science, Quality) and the serum headline “The blue on your vanity.” are back. Home, shop and powder show each product once and end without a promotional image. Shop, Materials, About, Launch and Support are in the footer.

## The idea

Product images share one cool white ground, clear glass and light blue serum, so drawings and measurements can sit directly on them. Warm stone sets and studio props are out.

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#FBFCFF`, or `#F7F7EF` on the serum page | Page, header, dialogs |
| `--stone` | `#EAF0F8` | Plate ground |
| `--cobalt` | `#102FC4` | Links, actions, figure numbers. Same value as Signature Blue |
| `--midnight` | `#071332` | Text, the color section, footer |
| `--copper` | `#C9784A` | The single copper subject in a diagram |

Type is Instrument Serif, Schibsted Grotesk and IBM Plex Mono, as in [brand-system.md](brand-system.md).

## Files

- `site/media/glass/frame.css` holds the tokens, fonts, header and footer for every storefront page.
- `site/media/glass/notebook.css` holds the shared notebook components, plus home and serum. Those two pages load only these two sheets.
- `site/media/glass/pages.css` holds everything the other pages add: full-width openings, galleries, reading guides, policies, alerts and the bag. The earlier glass stylesheets are gone.
- `site/media/pump-diagram.svg` is the bottle diagram. Its fill line is its one copper element.
- `site/media/glass/pump-*.webp` are generated renderings of the airless bottle.
- `site/media/glass/lab-*.webp` are generated renderings, except `lab-waterline`, which is cropped from the earlier serum band. They are captioned as illustrative and are not photographs of the finished product.
- Measurements over a rendering are inline SVG (`.overlay` in `notebook.css`), so they stay sharp and follow the one-copper-element rule.
- The wordmark is the cobalt square with a copper crease, then GHK upright and Labs italic in Instrument Serif. The favicon and app icons use the same mark.

## Open before release

1. **Label.** Confirm net contents, ingredients, concentration and directions. The directions do not state a number of pumps.
2. **Price.** The planning price was set for 30 mL. Confirm it against the real cost of the airless bottle in [pricing-and-products.md](pricing-and-products.md) §6.
3. **Bottle.** Match the pump, collar, cap and base in the renderings and diagram to the real unit.
4. **Lot code.** Decide where it goes before release.
5. **Photography.** Replace the renderings once a labeled unit exists.
6. **Powder jar.** The rendering uses the retired serum cap and collar. Confirm the real jar before release.
