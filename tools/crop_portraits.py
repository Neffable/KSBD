"""Crop the character portraits on the lore pages from the pictures in art/characters.

    python3 tools/crop_portraits.py

Run it from the repository root. The crops leave out nameplates, small panels and,
where possible, speech bubbles. PIL writes no EXIF unless asked, so they carry no metadata.
"""
import os

from PIL import Image

OUT = "docs/assets/art/characters"
MAX_WIDTH = 640
# page name: (source picture, (left, top, right, bottom) in source pixels)
CROPS = {
    "jagganoth": ("jagganoth-1.jpg", (1020, 10, 1870, 1143)),
    "mottom": ("mottom-1.jpg", (300, 20, 680, 527)),
    "incubus": ("incubus-1.jpg", (392, 473, 922, 1180)),
    "mammon": ("mammon-1.jpg", (485, 20, 960, 425)),
    "solomon-david": ("solomon-david-1.jpg", (180, 20, 765, 800)),
    "jadis": ("jadis-1.jpg", (350, 80, 800, 680)),
    "gog-agog": ("gog-agog-1.jpg", (598, 45, 980, 554)),
}

os.makedirs(OUT, exist_ok=True)
for name, (source, box) in CROPS.items():
    im = Image.open(f"art/characters/{source}").convert("RGB").crop(box)
    if im.width > MAX_WIDTH:
        im = im.resize((MAX_WIDTH, round(im.height * MAX_WIDTH / im.width)), Image.LANCZOS)
    im.save(f"{OUT}/{name}.jpg", quality=84, progressive=True)
