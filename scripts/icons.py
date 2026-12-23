"""Render the curves and glass gradients in the committed Liquid Lens icons."""
from pathlib import Path

try:
    from cairosvg import svg2png
except ImportError:
    raise SystemExit("Install CairoSVG to refresh the icon set.")

site = Path(__file__).resolve().parents[1] / "site"
brand = site / "brand"
glass = site / "media/glass"


def publish(name, data):
    # Older pages and saved shortcuts still use the root paths.
    for folder in (site, glass):
        (folder / name).write_bytes(data)


def tile(mark, inset):
    # Keep the wave transparent inside the mark so the porcelain field shows through.
    scale = (128 - 2 * inset) / 128
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <path fill="#F0F7FF" d="M0 0H128V128H0Z"/>
      <g transform="translate({inset} {inset}) scale({scale})">{mark}</g>
    </svg>'''.encode()


def main():
    mark = (brand / "mark.svg").read_bytes()
    favicon = (brand / "favicon.svg").read_bytes()
    (glass / "mark.svg").write_bytes(mark)
    (site / "favicon.svg").write_bytes(favicon)
    publish("mask-icon.svg", (brand / "mask-icon.svg").read_bytes())
    for size in (16, 32):
        publish(f"favicon-{size}.png", svg2png(bytestring=favicon, output_width=size))

    # The maskable version stays within the central 80% safe circle.
    artwork = mark.decode()
    for name, size, inset in [
        ("apple-touch-icon.png", 180, 12),
        ("icon-192.png", 192, 12),
        ("icon-512.png", 512, 12),
        ("icon-maskable-512.png", 512, 20),
    ]:
        publish(name, svg2png(bytestring=tile(artwork, inset), output_width=size))


if __name__ == "__main__":
    main()
