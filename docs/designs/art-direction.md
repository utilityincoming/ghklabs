# Art direction: Batch 02 laboratory editorial

Status: accepted. Builds on [brand-color.md](brand-color.md). [brand-system.md](brand-system.md) is the authority for the graphic system and supersedes this document where they differ: copper as the one subject of a graphic, square plates with honesty tags, the section-cutaway hero in place of the orbit, and line-art material drawings with one copper node. Notes marked *Superseded* below point to it.

## Idea

Let the molecule inform the brand. The page is a clean laboratory notebook set in an editorial type system. Clinical White paper, Midnight ink, and one color, Batch 02 Copper Blue, used where the copper is: the liquid, the links, the actions. Science shows up as structure (numbered sections, figure labels, specimen rows, hairline rules), not as decoration.

## Rules

- **One ink.** Blue marks the serum, the action and the current place. Everything else is Midnight, silver or white. No gradients, glows, orbs or glass panels. The only multicolor element is the visible-spectrum scale under the absorption schematic, because it carries data.
- **Hairlines, not cards.** Sections open with a 1 px rule and a mono index (`01 — On the label`). Controls keep 2–4 px corners; plates and art files are square (*Superseded* for graphics by brand-system.md). No drop shadows on content.
- **Type does the hierarchy.** Instrument Serif for display, Schibsted Grotesk for reading, IBM Plex Mono for labels and data. Display sizes are large and tight; reading measure stays near 64ch.
- **Asymmetry.** A 12-column grid. Headlines sit on 5 columns, content on 6–7, with real gutters between. Each home section uses a different composition.
- **Every image is classified.** Each figure carries a mono caption: *Product rendering*, *Scientific illustration*, *Schematic* or *Diagram*. A figure that is not a photograph of the finished product never implies that it is. Each figure also sits in a plate with an honesty tag (see brand-system.md).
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

## Iteration 03 — storefront preview

*Superseded for the hero:* the orbit crop is retired; the live hero is the section cutaway in brand-system.md.

The home page uses the cobalt field and orbital crop from Orbit. The orbit is decorative. The separate absorption figure retains its modeled-data caption. Collection groups the serum, liquid concept and powder on /shop. Vanity puts the serum signup beside the illustrated bottle on wide screens and first on small screens.

The solution is an exploratory format, with no SKU, commercial terms, signup, analytics offer or concentration. Confirm a dedicated design and source documents before offering it. The supplier email is a retail comparison only. Keep the pricing simulator outside the deployed tree. Suggested prices are suppressed in the normal UI and product metadata. The existing public price book is still downloadable and must never contain private costs.

Review the home-to-serum attribution and the 5 g link to /shop/powder?pack=R2 using a mock signup endpoint. Native forms require the visitor to confirm the pack in the selector if scripting is off. Check both color schemes, the concept disclosure, the empty register and the two signup states before publishing.

## Iteration 05 — two buyer paths

*Superseded for the hero:* the orbit is retired (brand-system.md); the two buyer paths stay.

The orbit now gives equal prominence to the finished serum and the powder. Each has a distinct signup. The solution remains an explanatory note under the shop comparison until it has a documented identity and its own approved SKU. Use the existing wordmark, cobalt field, serif display type and original artwork. Do not imply an affiliation or reuse third-party assets.

For powder, keep the weight, supplied form and certificate distinct. Weight identifies a pack. The manufacturer's certificate identifies the supplied material. The powder page withholds a generic CAS number pending review of the exact form. The release register requires the supplied form for powder and rejects conflicting current forms under a single product.

The larger-volume link prepares an email draft to the current support address. It does not reserve inventory or subscribe the visitor. Confirm the inbox before publishing. Track `pack_record_click` by SKU and `bulk_draft_click` separately from `notify_success`. A draft click is intent only. Count actual inquiries from the inbox.

### Four-material index · preview

The second home path opens `/materials`. Keep the four catalog names linkable by fragment and the email drafts specific to each name. GHK2-Cu and Bis-GHK-Cu share one entry. Confirm naming against manufacturer documents before assigning a lot. The circles are decorative and convey no structural information. (*Superseded:* the index drawings are now line art with one copper node for the bound copper, per brand-system.md. They are still illustrations, not measurements.)

The index stays identity_only. It has no variant IDs, pack reservations, price or signup. R1 and R2 remain general GHK-Cu powder pack interests. Never infer a requested salt from a pack selection or migrate those contacts to a specific material list without consent. Before offering another form, give it a separate product mapping, manufacturer documentation and release review.

### Iteration 06 — Material illustrations and photography

Use four original line illustrations across the shop, index and material sheets. Numbers 01 through 04 indicate reading order only. The patterns are decorative. They convey no chemical structure, color specification, analytical measurement or lot identity. Pair each with its name in text and keep illustrations out of the certificate area.

On phones, keep name, document inquiry and ordering alert together. The illustration and name share a detail link on the index. The separate email link opens an inquiry draft. Weight selection remains on the general GHK-Cu powder page. The larger quantity path stays separate from both pack lists.

**First photography session**

1. Match the packed unit to the approved label and manufacturer record. Record the material ID, pack, lot, capture date, rights and reviewer privately alongside the source files.
2. Shoot a straight-on label view, a three-quarter view showing the closure and a detail of the actual printed identity. Use diffuse side light, a neutral field, fixed white balance and a reference frame with a color target. Preserve the true material color. Keep supplier paperwork and unrelated samples out of frame.
3. For the pack comparison, photograph both released weights of the same confirmed form at one scale. Read the exact material name first, then net contents, then the lot reference. Keep bulk inquiries text-only until a corresponding pack exists.
4. Export a square index crop and a wider collection crop. Check the name at phone width, provide literal alt text and mark real images as product photography. Keep each photo scoped to its verified product. Retire it from current display when the depicted pack or lot changes. Preserve the public certificate history.
