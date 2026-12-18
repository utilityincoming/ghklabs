# Brand system

Status: accepted. Authority for the graphic system. Builds on [brand-color.md](brand-color.md) and [art-direction.md](art-direction.md). Supersedes the icon paragraph in brand-color.md and the “live orbit stays” sentence in [hero-cutaway.md](hero-cutaway.md).

The editorial voice is unchanged: lab-notebook grid, figure captions, index numbering, Instrument Serif over Schibsted Grotesk over IBM Plex Mono, metric-matched fallbacks. This document adds the graphic system only.

## Primitive

Everything derives from two things: a 45° crease, and a copper node sitting on it.

| Token | Value | Role |
| --- | --- | --- |
| `--crease` | `45deg` | The only brand angle. CSS that draws the crease uses `var(--crease)`. |
| `--brand-copper` | `#C9784A` | Cu(II), bound copper, 606 nm band. Light `--copper`. |
| `--brand-copper-soft` | `#E8A87C` | The same copper on Midnight. Dark `--copper`. |

Copper appears exactly once per graphic, always as the subject of that graphic: the seam of the mark, the fill line of a bottle section, the peak of the absorption chart, the copper atom in a line drawing, or the crease rule on a share card. It is never a second accent, a wash, or a decoration.

A diagram with no copper subject uses no copper. The exploded bottle has no fill line, so it has no copper element.

The visible-spectrum scale (`--spec-1` … `--spec-8`) is data, the same eight hardcoded chart colors, not a brand accent. Signature Blue remains the only brand blue.

## One copper per graphic

Count copper on elements, not on CSS rules that recolor the same element for dark mode. One element may switch from `--brand-copper` to `--brand-copper-soft`. A second element in the same SVG, PNG, or JPG may not be copper.

The mobile legend tick (below) is a list marker in CSS, not an element inside the diagram SVG. The diagram still has one copper element: the fill line.

## Mark

Square canvas, no corner radius in the file.

- `site/brand/mark.svg` — 32×32. Silver facet `#C5CFDA`, Signature Blue facet, one copper seam (`#C9784A`, stroke 1.6) on the crease.
- `site/brand/mark-16.svg` — the same two facets, seam removed, for sizes below 16px and for any graphic that already spends its one copper elsewhere (the share card).
- `site/brand/mask-icon.svg` — both facets `currentColor`, seam as a gap of about 0.85 units. No stroke. One fill.

Clear space is 25% of the mark height on all sides. Minimum size is 16px. Below 16px, use `mark-16.svg`.

### Favicon

The favicon has no page around it. On a light tab, `#C5CFDA` is the same value as the chrome, so one facet disappears, and a 1.6 seam is under a pixel at 16px, so the copper subject disappears with it.

`site/brand/favicon.svg` is the optical size of the mark. `scripts/icons.mjs` copies it to `site/favicon.svg` and rasterizes `favicon-16.png` and `favicon-32.png` from it. The lockup and the large icons keep `mark.svg`.

- Both facets stay. The light facet is silver ink `#7D8B9C` (`--brand-silver-ink`), dark enough to hold an edge on white and still separate from Signature Blue.
- The seam is the one copper, drawn in `#E8A87C` at stroke 4 on the 32 canvas so it is a real stroke at 16px. The lighter copper is the same token the system already uses when copper has to read against a darker neighbor.
- No field, no radius, no second accent. The home-screen icons stay on the canonical mark; the maskable and apple icons sit on midnight, where the pale silver already holds its weight.

Lockup: the 32px mark drawn at 21px, an 8px gap, flush left of the serif logotype. The 8px gap is more than the 5.25px clear space. The 4px corner radius is applied in CSS on `.brand-mark` only. The SVG files stay square.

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

`scripts/icons.mjs` commits `favicon.svg`, `favicon-16.png`, and `favicon-32.png` from `site/brand/favicon.svg`, plus `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (mark at 60% on `#071332`, centered, inside an 80px safe margin), `apple-touch-icon.png` (70% on `#071332`, 180px), and `mask-icon.svg`.

`site/manifest.webmanifest`: name, short_name, `start_url` `/`, `display` `browser`, background `#FAFCFF`, theme `#102FC4`, and the three PNGs, the last with `purpose: "maskable"`.

Every HTML page under `site/` links the SVG icon, both PNGs, the apple touch icon, the mask icon, and the manifest once. The light/dark `theme-color` pair stays.

There is no `favicon.ico` and no touch PNG under `media/`. Icon URLs carry no query string.

Organization JSON-LD: `logo` is `/brand/mark.svg`. `image` is the default share card.

Share cards are 1200×630 JPG. Midnight field, one full-bleed 3px copper crease at 45°, the seam-free mark at 140px with a 96px inset, headline in Instrument Serif at 88px. One card per route, using that route’s headline: `/`, `/shop/serum`, `/shop/powder`, `/science`, `/quality`, `/materials`. `og:image` and `twitter:image` point at that route’s card. The mark on the card is `mark-16`, so the crease rule is the card’s one copper.

## Brand sheet

`/brand` is `noindex`. It shows the primitive, the mark at 16, 32, 64, and 128, clear space, the lockup, the icon set, a full plate, the six caption forms (product rendering, scientific illustration, schematic, diagram, index illustration, and the pending-photograph form), the six callouts (figure number, honesty tag, marker numeral, fill line, spectrum peak, mobile legend tick), and the do-not list. The styleguide links to it.

## Do not

- Do not add a second accent, a gradient, or a rounded corner in a file. The lockup radius stays in CSS.
- Do not add a drop shadow to the mark.
- Do not put the legend inside the SVG.
- Do not restyle the 04 molecular drawing into the schematic register.
- Do not add a build step. `scripts/icons.mjs` and the share-card script write committed files; pages stay static HTML.
- Do not change copy, the lot register, pricing, `config.js`, routes, the type stack, the grid, the caption convention, or the 606 nm chart’s data.
