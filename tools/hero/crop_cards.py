"""Crop the banner on the rules index from the official map by Abbadon.

    python3 tools/hero/crop_cards.py docs/assets/art

PIL writes no EXIF unless asked, so the crop carries no metadata. The picture
cards on the home page are cut by tools/crop_art.py.
"""
import sys
from PIL import Image

out = sys.argv[1]

# Wide banner for the rules index: the lower panel of the Ashton map
im = Image.open('docs/assets/maps/ashton-and-the-shades.jpg').convert('RGB')
s = im.width / 1200
im.crop((0, int(480 * s), im.width, int((480 + 350) * s))).resize((1600, 467), Image.LANCZOS) \
    .save(f'{out}/banner-ashton.jpg', quality=80, progressive=True)
