# Hero cutaway lab

Status: accepted for the lab. The live home hero is the section cutaway (D2), as specified in [brand-system.md](brand-system.md). The lab keeps all three readings and does not pick a second variant.

## Register

Fig. 04 on the home page stays thin line art: the GHK-Cu drawing, no fills, no callouts.

The hero diagram is a different register: one inline SVG at `viewBox="0 0 400 300"`, 1px strokes, dashed hatching, dimension brackets. Callout numbers are `<text>` inside that SVG. The legend is an HTML ordered list. There are no absolutely positioned HTML labels.

The bottle rendering is a raster underlay, `object-fit: cover`, positioned to leave the shoulder surface and the sample lot code outside the 4:3 frame. Diagram strokes sit above it.

Copper appears once per variant, and only as the fill line. Every other stroke and marker uses `currentColor`. The exploded variant has no fill line, so it uses no copper.

## Variants

| Page | What it adds |
| --- | --- |
| `/hero-lab/d1-keyed-legend` | Three markers. Legend beside the copy. |
| `/hero-lab/d2-section` | Wall rules 18 viewBox units apart, dashed inner boundary, copper fill line, 30 mL bracket. Four markers. |
| `/hero-lab/d3-exploded` | Cap, dropper, body, and label separated by 16-unit gaps on a 1-3 dashed axis. Volume is named in the figcaption, not drawn on the body. |
| `/hero-lab/` | Comparison. No winner. |

## Mobile

Below 1040px the art stacks full width above the copy, and the legend becomes a numbered list with a 2px copper tick. There are no leader lines.
