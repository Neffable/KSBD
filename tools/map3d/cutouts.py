"""Inks the pictures cutouts.js takes of the models, and cuts them out of cream paper.
usage: python3 cutouts.py <folder of PNGs> <folder for the WebPs>"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

SIZE = 300          # the longer side of a figure; its paper edge comes on top
INK = np.array([.05, .03, .035])
PAPER = np.array([.95, .90, .79])
RIM = np.array([.20, .14, .11])


def grow(a, r):
    """The shape, r pixels bigger all round."""
    return np.clip(r + .5 - nd.distance_transform_edt(a < .5), 0, 1)


def over(under, ua, top, ta):
    a = ta + ua * (1 - ta)
    return (top * ta[..., None] + under * (ua * (1 - ta))[..., None]) / np.maximum(a, 1e-4)[..., None], a


def cut(src: Path, to: Path) -> int:
    im = Image.open(src).convert("RGBA")
    k = SIZE / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    pad = 17
    big = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad))
    big.paste(im, (pad, pad))
    px = np.asarray(big).astype(float) / 255
    rgb, al = px[..., :3], px[..., 3]
    lum = rgb @ [.3, .59, .11]
    # ink where it's darker than what's round it, and the colours a little flatter
    line = (np.clip((nd.gaussian_filter(lum, 3.2) - lum - .035) * 9, 0, 1) * .75)[..., None]
    light = np.clip(lum, .02, 1)[..., None]
    q = np.clip(np.clip(rgb * 1.08 + .02, 0, 1) * ((np.round(light * 6) / 6 * .6 + light * .4) / light), 0, 1)
    grey = q.mean(2, keepdims=True)
    q = np.clip(grey + (q - grey) * 1.15, 0, 1) * (1 - line) + INK * line
    c, a = over(np.broadcast_to(INK, q.shape), grow(al, 3.4), q, al)
    c, a = over(np.broadcast_to(PAPER, q.shape), grow(al, 12), c, a)
    c, a = over(np.broadcast_to(RIM, q.shape), grow(al, 14.5), c, a)
    Image.fromarray((np.dstack([np.clip(c, 0, 1), a]) * 255).astype("uint8")).save(to, quality=84, method=6)
    return to.stat().st_size


if __name__ == "__main__":
    total = 0
    pics = sorted(Path(sys.argv[1]).glob("*.png"))
    for f in pics:
        total += cut(f, Path(sys.argv[2]) / (f.stem + ".webp"))
    print(f"{len(pics)} figures, {total // 1024} KB")
