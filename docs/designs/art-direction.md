# Art direction: Batch 02 laboratory editorial

Status: proposed. Builds on [brand-color.md](brand-color.md).

## Idea

Let the molecule inform the brand. The page is a clean laboratory notebook set in an editorial type system. Clinical White paper, Midnight ink, and one color, Batch 02 Copper Blue, used where the copper is: the liquid, the links, the actions. Science shows up as structure (numbered sections, figure labels, specimen rows, hairline rules), not as decoration.

## Rules

- **One ink.** Blue marks the serum, the action and the current place. Everything else is Midnight, silver or white. No gradients, glows, orbs or glass panels. The only multicolor element is the visible-spectrum scale under the absorption schematic, because it carries data.
- **Hairlines, not cards.** Sections open with a 1 px rule and a mono index (`01 — On the label`). Corners are 2–4 px. No drop shadows on content.
- **Type does the hierarchy.** Instrument Serif for display, Schibsted Grotesk for reading, IBM Plex Mono for labels and data. Display sizes are large and tight; reading measure stays near 64ch.
- **Asymmetry.** A 12-column grid. Headlines sit on 5 columns, content on 6–7, with real gutters between. Each home section uses a different composition.
- **Every image is classified.** Each figure carries a mono caption: *Product rendering*, *Scientific illustration*, *Schematic* or *Diagram*. A figure that is not a photograph of the finished product never implies that it is.
- **Fonts load without a jump.** Instrument Serif and Schibsted Grotesk use `font-display: swap` over metric-matched fallbacks (`size-adjust` and ascent/descent overrides on Times- and Arial-metric system fonts, measured against the woff files). Both serif faces are preloaded on every page. IBM Plex Mono stays `optional`.
- **Motion is a whisper.** A 700 ms rise on the home hero, 160 ms color transitions, underline wipes in the nav. All of it switches off under `prefers-reduced-motion`.

## Route characters

| Route | Character | Signature component |
| --- | --- | --- |
| Home | Editorial, product-led | Split hero with a full-height rendering; full-bleed Midnight color band; lot register |
| Serum | Product detail | Three-figure gallery beside a sticky buy column with a prelaunch state |
| Powder | Technical data sheet | Line-art plate with crop marks; spec tables with explicit *Pending certificate* rows |
| Science | Research article | Contents rail; evidence-class tags (laboratory, human, this bottle) |
| Quality | Laboratory interface | Lot status bar; numbered certificate-anatomy diagram keyed to the checklist |
| Policies | Reference | Store-policy rail; each bold run-in becomes a mono clause label over a hairline |
| Thank-you, error, 404 | Status | One centered statement in display type, with a single way back |

## Imagery

No photograph of the finished commercial serum exists yet. Every bottle on the site is a **rendering**, with a sample lot code, captioned as illustrative.

`scripts/grade-media.py` derives the site images from the original renders:

- The warm cream studio ground is neutralized toward Clinical White so images sit on the page instead of in front of it.
- The pale periwinkle liquid moves toward Copper Blue (hue 223°), keeping the glass highlights. This follows the look of the fresh Batch 02 serum. It does not show a verified finished formulation, and the captions say so.
- The GHK-Cu structure drawing is redrawn as Midnight and cobalt line art on white, cropped to the molecule. The structure itself is unchanged: copper is held by the glycine amino N, the deprotonated Gly–His amide N, and the histidine imidazole N.
- The home hero uses a variant whose plain studio ground is extended upward from the existing ground, so the tall crop has headroom.

The absorption figure is an inline SVG generated from the model in [marketing-site.md](marketing-site.md): a Gaussian at 606 nm, 70 nm wide (Ufnalska et al., Inorg. Chem. 2021). It is labeled as a modeled band shape, not a measurement. The certificate anatomy on `/quality` contains placeholder bars only and is labeled "not a certificate".

The staged "Certificate of Analysis" still life and an unused stock bottle were removed. A prop certificate does not belong next to real lot documentation.

## Not yet done

- Photograph the finished serum and the powder once the first lot is packed. Replace the renderings, and keep the captions honest.
- A dedicated powder product image. The powder pages currently use the structure drawing on purpose, rather than a fabricated jar or pouch.
