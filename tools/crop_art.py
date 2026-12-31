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
    "martial-arts/ki-rata-speed": ("martial-arts/ki-rata-4.png", (0, 205, 980, 1157)),
    "martial-arts/ki-rata-stance": ("martial-arts/ki-rata-3.png", (434, 0, 1212, 827)),
    "martial-arts/ki-rata-krayu-mat": ("martial-arts/ki-rata-krayu-mat-2.png", (0, 0, 990, 672)),
    "characters/solomon-david-hermit": ("martial-arts/ki-rata-2.jpg", (519, 310, 980, 654)),
    "characters/white-chain-ki-rata": ("martial-arts/ki-rata-1.jpg", (448, 786, 980, 1020)),
    "martial-arts/ki-rata": ("martial-arts/ki-rata-1.jpg", (0, 1030, 980, 1515)),
    "martial-arts/krayu-mat": ("martial-arts/krayu-mat-2.png", (36, 1070, 956, 1481)),
    "characters/vigilant-gaze": ("martial-arts/aguray-mat-3.png", (222, 510, 1000, 955)),
    "martial-arts/aguray-mat": ("martial-arts/aguray-mat-2.png", (195, 560, 1000, 965)),
    "martial-arts/pattram-sword-hand": ("martial-arts/pattram-sword-hand-1.png", (24, 30, 582, 354)),
    "martial-arts/krayu-mat-wing": ("martial-arts/krayu-mat-2.png", (172, 236, 672, 760)),
}

for name, (source, box) in CROPS.items():
    im = Image.open(f"art/{source}").convert("RGB").crop(box)
    limit = PORTRAIT_WIDTH if im.height > im.width and name.startswith("characters/") else MAX_WIDTH
    if im.width > limit:
        im = im.resize((limit, round(im.height * limit / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(f"{OUT}/{name}"), exist_ok=True)
    im.save(f"{OUT}/{name}.jpg", quality=84, progressive=True)

# The picture cards on the home page, on the Lore and Rules front pages and in the phone
# page lists (overrides/partials/phone-nav.html), cut from the site pictures above and
# small enough to load quickly. 16:9, no lettering.
MENU_SIZE = (440, 248)
MENU = {
    "cosmology": ("peoples/yisun", (17, 60, 297, 218)),
    "wheel": ("places/the-wheel", (110, 290, 790, 673)),
    "places": ("places/yellow-city", (440, 345, 850, 576)),
    "peoples": ("peoples/four-peoples", (60, 60, 790, 471)),
    "seven": ("characters/the-seven", (250, 30, 610, 233)),
    "characters": ("characters/gog-agog", (0, 20, 382, 235)),
    "martial-arts": ("characters/white-chain-ki-rata", (58, 0, 474, 234)),
    "creator": ("characters/maya-maybe-sword", (100, 60, 420, 240)),
    "styles": ("characters/solomon-david", (60, 60, 540, 330)),
    "compendium": ("characters/jagganoth", (60, 60, 600, 364)),
    "play": ("play-app", (0, 0, 1280, 720)),
    "history": ("characters/zoss-conquest", (60, 100, 620, 415)),
    "factions": ("characters/four-orders-of-knights", (0, 150, 255, 293)),
    "powers": ("martial-arts/krayu-mat-wing", (0, 80, 500, 361)),
    "scripture": ("peoples/yis-and-un", (80, 95, 400, 275)),
    "library": ("characters/meti-rat", (60, 195, 450, 414)),
    "combat": ("characters/demiurges-fighting", (190, 40, 690, 321)),
    "beyond-combat": ("characters/demiurges-golden-age", (0, 290, 400, 515)),
    "power-scale": ("characters/metatron", (100, 20, 750, 386)),
    "characters-rules": ("characters/zoss", (0, 40, 320, 220)),
    "origins": ("peoples/four-peoples", (60, 640, 790, 1050)),
    "disciplines": ("martial-arts/ki-rata-stance", (130, 130, 650, 422)),
    "trees": ("martial-arts/ki-rata", (100, 0, 848, 421)),
    "art": ("martial-arts/krayu-mat", (200, 0, 850, 366)),
    "equipment": ("characters/jagganoth", (20, 380, 500, 650)),
    "relics": ("characters/incubus", (180, 180, 500, 360)),
    "keys": ("characters/maya-middle-army", (285, 20, 575, 183)),
    "foes": ("characters/mammon", (20, 90, 475, 346)),
    "quick-reference": ("characters/meti", (0, 40, 328, 225)),
}

os.makedirs(f"{OUT}/menu", exist_ok=True)
for name, (source, box) in MENU.items():
    im = Image.open(f"{OUT}/{source}.jpg").convert("RGB").crop(box).resize(MENU_SIZE, Image.LANCZOS)
    im.save(f"{OUT}/menu/{name}.jpg", quality=80, progressive=True)
