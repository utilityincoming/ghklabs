# Brand color: Copper Blue No. 02

Status: accepted. Supersedes the Color section of [marketing-site.md](marketing-site.md). [brand-system.md](brand-system.md) adds the copper and silver-ink primitives below and owns their use.

## Origin

The signature color is taken from Batch 02. Fresh GHK-Cu serum from that batch is a vivid cobalt blue in the bottle. Copper Blue No. 02 (`#102FC4`) is that look, set as the brand color. The molecule informs the brand.

The earlier palette attributed `#6c9ef9`, a computed transmission color of the 606 nm Cu(II)GHK band. That value stays correct as chemistry. It is no longer a brand token. The site had grown three competing blues (`#6c9ef9`, `#234c91`, `#1f4eae` in the docs) on a warm cream ground. They are now one family.

## Primitives

| Token | Name | Hex |
| --- | --- | --- |
| `--brand-signature` | Signature Blue | `#102FC4` |
| `--brand-interactive` | Interactive Blue | `#2446E8` |
| `--brand-deep` | Deep Copper | `#0B1E6B` |
| `--brand-midnight` | Midnight | `#071332` |
| `--brand-silver` | Laboratory Silver | `#C5CFDA` |
| `--brand-tint` | Blue Tint | `#E6EDFF` |
| `--brand-white` | Clinical White | `#FAFCFF` |
| `--brand-copper` | Copper | `#C9784A` |
| `--brand-copper-soft` | Copper on Midnight | `#E8A87C` |
| `--brand-silver-ink` | Silver Ink | `#7D8B9C` |

Primitives live only in the `:root` block of `site/styles.css`. Components never use them directly.

## Semantic tokens

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | Clinical White | Midnight | Page |
| `--surface` | `#FFFFFF` | `#0D1C45` | Header, cards, inputs, panels |
| `--text` | Midnight | Clinical White | Body copy |
| `--text-muted` | `#4A5670` | `#A3AFC2` | Unit price, pending data |
| `--accent` | Signature Blue | `#9DB1FF` | Links, kickers, emphasis, rules, icons |
| `--accent-hover` | Interactive Blue | `#C9D5FF` | Link hover |
| `--action` / `--on-action` | Signature / Clinical White | Interactive / Clinical White | Buttons |
| `--action-hover` | Interactive Blue | `#3A5BF0` | Button hover |
| `--focus` | Interactive Blue | `#9DB1FF` | Focus ring |
| `--wash` | Blue Tint | `#13245A` | Status, chips, lot line |
| `--line` | Laboratory Silver | `#2E4180` | Dividers |
| `--inverse-bg` | Midnight | `#040B20` | Footer |
| `--signal` | Interactive Blue | `#6F8BFF` | Non-text fills |
| `--warn` / `--fail` | `#B4560A` / `#C2412D` | `#F0A050` / `#FF8A75` | States |

Dark mode follows `prefers-color-scheme`. Signature Blue is too dark to read on Midnight (about 2:1), so dark mode lifts text accents to `#9DB1FF` and puts buttons on Interactive Blue.

## Contrast (WCAG 2.1)

| Pair | Ratio |
| --- | --- |
| Midnight on Clinical White | 17.8 |
| Signature Blue on Clinical White (links, kickers) | 9.2 |
| Signature Blue on Blue Tint | 8.1 |
| Clinical White on Signature Blue (button) | 9.2 |
| Clinical White on Interactive Blue (button hover) | 6.6 |
| Muted `#4A5670` on Blue Tint | 6.3 |
| Warn `#B4560A` on Clinical White | 4.8 |
| Dark: Clinical White on `#0D1C45` | 16.1 |
| Dark: `#9DB1FF` on `#13245A` | 7.1 |
| Dark: Clinical White on Interactive Blue | 6.6 |
| Dark: muted `#A3AFC2` on `#13245A` | 6.6 |

Laboratory Silver is a divider color only (1.5:1 on white). It never carries text or the only edge of a control; inputs keep an accent border.

## Restraint

One blue does the work. No gradients, glows or neon. Photography stays as shot. Blue marks what you can act on and what identifies the brand; the rest is white, midnight and silver.

Copper is not a second accent. It appears once per graphic, as that graphic's subject, under the rules in [brand-system.md](brand-system.md). The Liquid Lens favicon uses a pale wave between blue gradients on a transparent field.

## Icon and browser chrome

Icons, the mark, and the manifest are specified in [brand-system.md](brand-system.md). Each page sets `theme-color` to Clinical White in light mode and Midnight in dark mode.
