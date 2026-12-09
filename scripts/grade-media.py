"""Batch 02 grade for the product renderings in site/media.

Neutralizes the warm cream studio ground toward Clinical White and moves the
serum's pale periwinkle toward Batch 02 Copper Blue. The output is still a
rendering and every page captions it as one. Run from the repo root:

    python3 scripts/grade-media.py SRC_DIR

SRC_DIR holds the original 1536x1024 webp renders, which were removed from the
site after grading. Restore them from history, for example:

    mkdir -p /tmp/orig && for n in 01-product-hero 03-application-detail \
      04-ghk-cu-illustration 06-serum-macro; do
      git show f6a625a:site/media/$n.webp > /tmp/orig/$n.webp; done

Writes <name>-b02.webp at 1536 and 768 widths into site/media, plus a tall
hero variant with extended headroom. The molecule drawing is redrawn as
Midnight/cobalt line art on white and cropped to the structure.
Needs Pillow and NumPy (dev only; nothing ships to the browser).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def grade(im, liquid=True, strength=1.0):
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    v = mx
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    # Warm, low-saturation ground -> cool neutral with a trace of blue.
    warm = (smooth(h, 0, 15) * (1 - smooth(h, 55, 75))) * (1 - smooth(s, 0.25, 0.45))
    lum = np.minimum(lum * 1.025, 1)
    cool = np.stack([lum * 0.975, lum * 0.988, np.minimum(lum * 1.01 + 0.004, 1)], -1)
    out = a * (1 - warm[..., None]) + cool * warm[..., None]
    if liquid:
        blue = smooth(h, 175, 195) * (1 - smooth(h, 255, 270)) * smooth(s, 0.06, 0.16)
        nh = np.full_like(h, 223.0) / 360
        ns = np.clip(s * 1.75 + 0.08, 0, 0.78)
        nv = np.clip(v * 0.93, 0, 1)
        i = np.floor(nh * 6).astype(int) % 6
        f = nh * 6 - np.floor(nh * 6)
        p, q, t = nv * (1 - ns), nv * (1 - f * ns), nv * (1 - (1 - f) * ns)
        choices = [np.stack(c, -1) for c in [(nv, t, p), (q, nv, p), (p, nv, t), (p, q, nv), (t, p, nv), (nv, p, q)]]
        bl = np.choose(i[..., None], choices)
        # Spare specular highlights so the glass still reads as glass.
        w = (blue * strength * (1 - 0.6 * smooth(v, 0.9, 1.0) * (1 - smooth(s, 0.1, 0.3))))[..., None]
        out = out * (1 - w) + bl * w
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))

def lineart(im):
    """Redraw dark-on-cream line art as Midnight and cobalt on pure white."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    bg = np.percentile(lum, 60)
    ink = np.clip((bg - lum) / (bg * 0.75), 0, 1)[..., None]
    blueish = smooth(a[..., 2] - a[..., 0], 0.05, 0.15)[..., None]
    midnight = np.array([7, 19, 50], np.float32) / 255
    cobalt = np.array([16, 47, 196], np.float32) / 255
    col = midnight * (1 - blueish) + cobalt * blueish
    out = 1 * (1 - ink) + col * ink
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))

def headroom(im, extra=0.2):
    """Extend a plain studio ground upward so a tall crop keeps air above the cap."""
    from PIL import ImageFilter
    w, h = im.size
    add = int(h * extra)
    band = im.crop((0, 0, w, 40)).resize((w, add + 40), Image.BICUBIC).filter(ImageFilter.GaussianBlur(24))
    out = Image.new('RGB', (w, h + add))
    out.paste(band, (0, 0))
    mask = Image.linear_gradient('L').resize((w, 80))  # feather the seam
    out.paste(im, (0, add))
    out.paste(band.crop((0, add - 40, w, add + 40)), (0, add - 40), Image.eval(mask, lambda v: 255 - v))
    return out

def crop_to_ink(im, pad=0.12, ratio=1.5):
    """Trim empty margins around line art, keeping a ratio:1 frame."""
    a = np.asarray(im.convert('L'))
    ys, xs = np.where(a < 200)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cw, ch = (x1 - x0) * (1 + 2 * pad), (y1 - y0) * (1 + 2 * pad)
    if cw / ch < ratio: cw = ch * ratio
    else: ch = cw / ratio
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    box = tuple(int(v) for v in (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2))
    canvas = Image.new('RGB', (box[2] - box[0], box[3] - box[1]), 'white')
    canvas.paste(im, (-box[0], -box[1]))
    return canvas.resize((1536, 1024), Image.LANCZOS)

if __name__ == '__main__':
    src = Path(sys.argv[1])
    jobs = {'01-product-hero': True, '03-application-detail': True,
            '06-serum-macro': True, '04-ghk-cu-illustration': None}
    for name, liquid in jobs.items():
        im = Image.open(src / f'{name}.webp')
        g = crop_to_ink(lineart(im)) if liquid is None else grade(im, liquid)
        if name == '01-product-hero':
            tall = headroom(g)
            tall.save('site/media/01-product-hero-b02-tall.webp', quality=82, method=6)
            tall.resize((768, round(768 * tall.height / tall.width)), Image.LANCZOS).save('site/media/01-product-hero-b02-tall-768.webp', quality=80, method=6)
        g.save(f'site/media/{name}-b02.webp', quality=82, method=6)
        g.resize((768, 512), Image.LANCZOS).save(f'site/media/{name}-b02-768.webp', quality=80, method=6)
        print(name)
