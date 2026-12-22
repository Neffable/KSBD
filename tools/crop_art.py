"""Crop the lore page pictures from the originals in art/.

    python3 tools/crop_art.py

Run it from the repository root. Each crop keeps its section folder, so
art/characters/ goes to docs/assets/art/characters/. The crops leave out nameplates,
small panels and, where possible, speech bubbles. PIL writes no EXIF unless asked, so
they carry no metadata.
"""
import os

from PIL import Image

OUT = "docs/assets/art"
MAX_WIDTH = 850
PORTRAIT_WIDTH = 640
# site picture: (source picture, (left, top, right, bottom) in source pixels)
CROPS = {
    "characters/jagganoth": ("characters/jagganoth-1.jpg", (1020, 10, 1870, 1143)),
    "characters/mottom": ("characters/mottom-1.jpg", (300, 20, 680, 527)),
    "characters/incubus": ("characters/incubus-1.jpg", (392, 473, 922, 1180)),
    "characters/mammon": ("characters/mammon-1.jpg", (485, 20, 960, 425)),
    "characters/solomon-david": ("characters/solomon-david-1.jpg", (180, 20, 765, 800)),
    "characters/jadis": ("characters/jadis-1.jpg", (350, 80, 800, 680)),
    "characters/gog-agog": ("characters/gog-agog-1.jpg", (598, 45, 980, 554)),
    "characters/the-seven": ("characters/the-seven-1.jpg", (12, 484, 841, 894)),
    "peoples/four-peoples": ("peoples/four-peoples-1.jpg", (0, 0, 850, 1100)),
    "peoples/yis-and-un": ("peoples/yis-and-un-1.jpg", (10, 10, 470, 585)),
    "peoples/yisun": ("peoples/yisun-1.jpg", (313, 12, 627, 702)),
    "characters/maya": ("characters/maya-story-10.jpg", (702, 940, 992, 1238)),
    "characters/maya-middle-army": ("characters/maya-story-1.jpg", (0, 686, 1000, 1077)),
    "characters/maya-maybe-sword": ("characters/maya-story-5.jpg", (472, 1134, 1000, 1546)),
    "characters/meti": ("characters/meti-2.jpg", (618, 1130, 946, 1425)),
    "characters/meti-rat": ("characters/meti-2.jpg", (24, 22, 537, 555)),
    "characters/zoss": ("characters/zoss-2.jpg", (645, 718, 965, 1086)),
    "characters/zoss-conquest": ("characters/zoss-3.jpg", (9, 668, 842, 1086)),
    "characters/metatron": ("characters/metatron-1.png", (0, 782, 980, 1515)),
    "characters/demiurges-fighting": ("characters/meti-1.jpg", (0, 711, 980, 1264)),
    "characters/demiurges-golden-age": ("characters/demiurges-1.jpg", (12, 514, 571, 1082)),
    "characters/four-orders-of-knights": ("characters/demiurges-1.jpg", (583, 59, 838, 524)),
    "places/the-wheel": ("places/the-wheel-1.jpg", (0, 0, 900, 976)),
    "places/yellow-city": ("characters/maya-story-2.jpg", (0, 0, 1000, 911)),
    "characters/solomon-david-hermit": ("martial-arts/ki-rata-2.jpg", (519, 310, 980, 654)),
    "characters/white-chain-ki-rata": ("martial-arts/ki-rata-1.jpg", (448, 786, 980, 1020)),
    "martial-arts/ki-rata": ("martial-arts/ki-rata-1.jpg", (0, 1030, 980, 1515)),
}

for name, (source, box) in CROPS.items():
    im = Image.open(f"art/{source}").convert("RGB").crop(box)
    limit = PORTRAIT_WIDTH if im.height > im.width and name.startswith("characters/") else MAX_WIDTH
    if im.width > limit:
        im = im.resize((limit, round(im.height * limit / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(f"{OUT}/{name}"), exist_ok=True)
    im.save(f"{OUT}/{name}.jpg", quality=84, progressive=True)
