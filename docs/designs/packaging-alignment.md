# Packaging alignment: the notebook, opened

Status: draft

The serum is moving to an ivory and cobalt carton. This change brings back the laboratory notebook (square plates, hairlines, figure captions) on the home page, the serum page and the shared header and footer, warmed to match it.

## Decided

- **Format.** The serum target is **3 × 7 mL with an applicator**, pending label confirmation. It replaces the 30 mL target in page copy and in the price book. Two older pages still show the earlier bottle (see below). Any older "30 mL" in an accepted design now reads "3 × 7 mL target, pending partner fill".
- **Name.** The public name stays GHK Labs. The supply-partner rule in [label-truth-up.md](label-truth-up.md) §2.2 covers images and alt text as well as copy.
- **Scope.** Home, serum, header, menus and footer. The other pages keep their layout under the new shell.

## The idea

The carton is ivory outside and cobalt inside. The page works the same way: an ivory notebook that opens once, at the color section, onto a full-width cobalt field.

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#F7F7EF` | Page, header, menus, dialogs |
| `--stone` | `#ECE8DC` | Plate ground while an image loads |
| `--lining` | `#14307C` | The one cobalt field on the home page |
| `--cobalt` | `#102FC4` | Links, actions, figure numbers. Same value as Signature Blue |
| `--midnight` | `#071332` | Text, footer |
| `--copper` | `#C9784A` | The single copper subject in a diagram |

Type is Instrument Serif, Schibsted Grotesk and IBM Plex Mono, as in [brand-system.md](brand-system.md).

## Files

- `site/media/glass/frame.css` holds the tokens, fonts, header, menus and footer for every storefront page.
- `site/media/glass/notebook.css` holds home and serum. Those two pages load only these two sheets.
- `site/media/set-diagram.svg` is the open-carton diagram. Its fill line is its one copper element.
- `site/media/glass/set-*.webp` are generated renderings with a GHK Labs label. They are captioned as illustrative and are not photographs of the finished product.
- The wordmark is flat: the drop in one blue, GHK upright and Labs italic in Instrument Serif. The favicon and app icons are unchanged.

## Open before release

1. **Label.** Confirm net contents, applicator, closure and directions. The directions on the page assume the applicator places drops on skin.
2. **Price.** The planning price was set for 30 mL. The new target is 21 mL in total, so review [pricing-and-products.md](pricing-and-products.md) §6 before confirming it.
3. **Closure.** Confirm the cap and collar, then match the renderings and diagram to them.
4. **Lot code.** Confirm whether the code is on the carton, on each bottle or both.
5. **Photography.** Replace the renderings once a labeled unit exists.
6. **Remaining pages.** Launch and the alerts page still show the earlier serum bottle.
