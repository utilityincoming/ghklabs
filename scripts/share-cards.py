#!/usr/bin/env python3
"""Write the committed 1200×630 share cards. Requires Pillow and fontTools."""
import sys
import tempfile
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
    from fontTools.ttLib import TTFont
except ImportError:
    sys.stderr.write("share cards need Pillow and fontTools\n")
    sys.exit(1)

root = Path(__file__).resolve().parents[1]
woff = root / "site/media/fonts/jizBRFtNs2ka5fXjeivQ4LroWlx-2zI.woff"
cards = [
    ("share-default.jpg", "Copper.\nTwo paths."),
    ("share-serum.jpg", "The blue\non your vanity."),
    ("share-powder.jpg", "GHK-Cu\npowder."),
    ("share-science.jpg", "What the studies\nmeasured."),
    ("share-quality.jpg", "Check your lot."),
    ("share-materials.jpg", "Copper peptide\nindex."),
]
MIDNIGHT = (7, 19, 50)
COPPER = (201, 120, 74)
WHITE = (250, 252, 255)
SILVER = (197, 207, 218)
BLUE = (16, 47, 196)

def font():
    tmp = Path(tempfile.mkdtemp()) / "serif.ttf"
    face = TTFont(woff)
    face.flavor = None
    face.save(tmp)
    return ImageFont.truetype(tmp, 88)

def crease(draw):
    # 45° through the card, 3px. dx == -dy.
    draw.line([(-80, 710), (1280, -650)], fill=COPPER, width=3)

def mark(image):
    scale = 140 / 32
    layer = Image.new("RGBA", (140, 140), (0, 0, 0, 0))
    pen = ImageDraw.Draw(layer)
    def pt(x, y):
        return (x * scale, y * scale)
    pen.polygon([pt(32, 0), pt(32, 32), pt(0, 32)], fill=SILVER)
    pen.polygon([pt(0, 0), pt(32, 0), pt(0, 32)], fill=BLUE)
    image.paste(layer, (96, 96), layer)

def render(headline, face):
    image = Image.new("RGB", (1200, 630), MIDNIGHT)
    draw = ImageDraw.Draw(image)
    crease(draw)
    mark(image)
    draw = ImageDraw.Draw(image)
    lines = headline.split("\n")
    line_h = int(88 * 0.95)
    block = line_h * len(lines)
    y = 630 - 64 - block
    for line in lines:
        draw.text((96, y), line, font=face, fill=WHITE)
        y += line_h
    return image

def main():
    face = font()
    for name, headline in cards:
        path = root / "site/media" / name
        render(headline, face).save(path, quality=90, subsampling=0)
        print(name)

if __name__ == "__main__":
    main()
