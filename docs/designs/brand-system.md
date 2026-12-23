# Brand system

Status: accepted. Authority for the graphic system. Builds on [brand-color.md](brand-color.md) and [art-direction.md](art-direction.md). Supersedes the icon paragraph in brand-color.md and the “live orbit stays” sentence in [hero-cutaway.md](hero-cutaway.md).

The editorial voice is unchanged: lab-notebook grid, figure captions, index numbering, Instrument Serif over Schibsted Grotesk over IBM Plex Mono, metric-matched fallbacks. This document adds the graphic system only.

## Primitive

Technical illustrations use a 45° crease with a copper node. The Liquid Lens logo follows its own rules below.

| Token | Value | Role |
| --- | --- | --- |
| `--crease` | `45deg` | The only brand angle. CSS that draws the crease uses `var(--crease)`. |
| `--brand-copper` | `#C9784A` | Cu(II), bound copper, 606 nm band. Light `--copper`. |
| `--brand-copper-soft` | `#E8A87C` | The same copper on Midnight. Dark `--copper`. |

Copper appears once when it is the subject of an illustration, such as the fill line of a bottle section, the peak of the absorption chart, the copper atom in a line drawing, or the crease rule on a share card. It is never a second accent, a wash, or a decoration.

A diagram with no copper subject uses no copper. The exploded bottle has no fill line, so it has no copper element.

The visible-spectrum scale (`--spec-1` … `--spec-8`) is data, the same eight hardcoded chart colors, not a brand accent. The Liquid Lens gradients are reserved for the favicon, app icons and standalone mark.

## One copper per graphic

Count copper on elements, not on CSS rules that recolor the same element for dark mode. One element may switch from `--brand-copper` to `--brand-copper-soft`. A second element in the same SVG, PNG, or JPG may not be copper.

The mobile legend tick (below) is a list marker in CSS, not an element inside the diagram SVG. The diagram still has one copper element: the fill line.

## Wordmark and Liquid Lens (03C)

The outlined wordmarks in `site/brand/` pair a flat one-color drop with upright GHK and italic Labs, both in Instrument Serif. Use `logo-small.svg` in the header, `logo.svg` for larger light surfaces and `logo-light.svg` in the Midnight footer. The Liquid Lens gradients belong to the favicon, app icons and standalone mark. The font license is in `site/media/fonts/`. See [packaging-alignment.md](packaging-alignment.md).

Use `mark.svg` for the standalone glass drop and `mask-icon.svg` for a pinned tab. Keep a quarter of the standalone mark’s height clear on each side.

The header and footer wordmarks use display dimensions in both the SVG and HTML. Keep the full artwork coordinates in the SVG viewBox. The header falls back to 120 × 28 px and the footer to 171 × 40 px when responsive sizing is unavailable. Run `node scripts/layout.mjs --write` after changes to the shared layout or its stylesheets.

### Favicon

Use `site/brand/favicon.svg` for the Liquid Lens tab icon. Two blue gradients flank a pale wave so the split stays visible on dark tabs. The SVG and both PNG sizes have transparent corners. Keep `mark-16.svg` for the flat small mark.

## Plate

`.plate` is the only enclosure for a graphic.

- 1px `var(--line)` border, `var(--plate)` background, no radius.
- Photographs use aspect-ratio 3:2 and `object-fit: cover`.
- Diagrams, the spectrum, and index drawings use aspect-ratio 4:3. The SVG meets its viewBox so labels and the curve are not cropped. Photographs do not use this exception.
- Art has no drop shadow.

`.plate-cap` sits under the plate. IBM Plex Mono 400 at `--small`, color `--text-muted`, separated by a 1px `--line` top border. The figure number `<b>` keeps the existing caption color, `--accent`. Left cell: `<b>Fig. NN</b>` and the type. Right cell: the honesty tag.

Honesty tags, and only these:

- Not to scale
- Illustrative
- Pending photograph

A caption that already stated a longer limit keeps that sentence in the same cell, after the tag. Figure numbers stay as they are. A figure that was not numbered does not gain a number.

Every `<figure>` contains a `.plate` and a `.plate-cap`.

## Hero

The live home hero is the section cutaway (hero-lab D2). The circular orbit crop is retired. `/hero-lab/` compares D1, D2, and D3 in iframes with a light/dark toggle. No variant is a second product; D2 is the one on `/`.

- One inline SVG, `viewBox="0 0 400 300"`. Marker numbers are `<text>` inside it. The legend is an HTML `<ol>`. No absolutely positioned HTML labels in the art box. No leader lines at any width.
- The bottle rendering is a raster underlay. `object-position` drops the shoulder surface. The macro frame has no sample lot code.
- Copper marks the fill line only. Every other stroke is `currentColor`.
- Below 1040px: one column, art above copy, legend below, each item with a 2px `--copper` left tick.
- `<svg role="img">` with `<title>` and `<desc>` naming the fill volume, the dropper, the label, and “not to scale”.
- Hero grid: `minmax(0, 1fr) minmax(0, 1fr)`, gap `--s8`, one column at 1040px.
- The `h1` is `clamp(3.5rem, 5.2vw, 7rem)` with a fixed `<br>` before the em line.
- The third action is row 03 inside the same nav, same treatment as 01 and 02.

## Two registers

`media/04-ghk-cu-illustration-b02.webp` is the only molecular register: thin line art, no fills, no callouts. Both of its placements carry a comment so the registers do not converge.

The hero diagram is the other register: section lines, hatching, a dimension bracket, numbered markers.

The four material index SVGs are 400×300 line-art variations in the 04 register, each with a `<title>` and a real `alt`. Each has one copper node for the bound copper. They are illustrations, not measurements.

## Icons and share cards

Run `node scripts/icons.mjs` with Python 3 and CairoSVG installed to refresh the committed assets. The command renders the 16px and 32px favicons, the 180px Apple touch icon and the manifest icons. The larger icons use the full drop on porcelain with extra padding for maskable shortcuts. Root and `media/glass/` PNGs share the same artwork.

`site/manifest.webmanifest`: name, short_name, `start_url` `/`, `display` `browser`, background `#FAFCFF`, theme `#102FC4`, and the three PNGs, the last with `purpose: "maskable"`.

Every HTML page under `site/` links the SVG icon, both PNGs, the apple touch icon, the mask icon, and the manifest once. The light/dark `theme-color` pair stays.

There is no `favicon.ico`. Icon URLs carry no query string.

Organization JSON-LD uses the full mark at `https://ghklabs.com/brand/mark.svg`. Social previews use the 1200×630 JPEG files in `site/media/glass/`. Place the full wordmark on light photography and the light wordmark on the dark launch image. Keep the same image for Open Graph and Twitter.

## Brand sheet

`/brand` is `noindex`. It shows the primitive, the mark at 16, 32, 64, and 128, clear space, the lockup, the icon set, a full plate, the six caption forms (product rendering, scientific illustration, schematic, diagram, index illustration, and the pending-photograph form), the six callouts (figure number, honesty tag, marker numeral, fill line, spectrum peak, mobile legend tick), and the do-not list. The styleguide links to it.

## Do not

- Keep gradients out of technical diagrams.
- Do not add a drop shadow to the mark.
- Do not put the legend inside the SVG.
- Do not restyle the 04 molecular drawing into the schematic register.
- Do not add a build step. `scripts/icons.mjs` and the share-card script write committed files; pages stay static HTML.
- Do not change copy, the lot register, pricing, `config.js`, routes, the type stack, the grid, the caption convention, or the 606 nm chart’s data.
