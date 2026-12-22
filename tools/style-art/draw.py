"""Draw the inked martial style pictures.

    python3 tools/style-art/draw.py [out-dir] [slug ...]

They are original fan art in homage to Kill Six Billion Demons: nothing in
them is traced or copied from the comic. The default out-dir is where the site
reads them, docs/assets/art/styles.
"""
import math
import os
import sys

from ink import INK, Picture, curve

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(HERE, "..", "..", "docs", "assets", "art", "styles")


def finger(base, tip, w0, w1, bow=0.0):
    """Outline of a straight-ish finger, open at the base, and its joints.

    Returns (points from one side of the base round the tip to the other,
    a function giving the point at (share of the length, share of the half width)).
    """
    (x0, y0), (x1, y1) = base, tip
    d = math.dist(base, tip)
    ux, uy = (x1 - x0) / d, (y1 - y0) / d
    nx, ny = -uy, ux

    def at(t, v):
        half = (w0 + (w1 - w0) * t) / 2
        half *= 1 + .08 * math.exp(-((t - .42) / .07) ** 2) + .05 * math.exp(-((t - .73) / .06) ** 2) \
            - .05 * math.exp(-((t - .22) / .1) ** 2)
        b = bow * math.sin(math.pi * t * .9) * d
        return x0 + ux * d * t + nx * (half * v + b), y0 + uy * d * t + ny * (half * v + b)

    ts = (0, .22, .42, .58, .73, .86)
    pts = [at(t, -1) for t in ts] + [at(.96, -.66), at(1, 0), at(.96, .66)] + [at(t, 1) for t in reversed(ts)]
    return pts, at


def medicine_palm(p):
    p.wash(p.gradient([(0, "#20474b"), (.5, "#5d8a86"), (.85, "#c9c3a4"), (1, "#d8c7a0")]))
    p.dabs(26, "#16393e", (0, 0, 800, 200), op=.16)
    p.glow(420, 300, 330, "#e6e2c4", .75)
    p.dabs(30, "#f3efd8", (120, 150, 700, 460), op=.13)
    # a halo of stars behind the hand
    for rad, w in ((232, 5), (214, 1.6), (262, 1.6)):
        ring = [(425 + rad * math.cos(a * math.tau / 24), 285 + rad * math.sin(a * math.tau / 24)) for a in range(25)]
        p.line(ring, w, "#f3ead0", taper=(0, 0), weigh=False, wobble=1)
    for k in range(24):
        a = k * math.tau / 24 + .06
        z = 252 if k % 2 else 278
        p.line([(425 + 238 * math.cos(a), 285 + 238 * math.sin(a)), (425 + z * math.cos(a), 285 + z * math.sin(a))],
               5 if k % 2 else 8, "#f3ead0", taper=(.05, .9), weigh=False)
    for x, w, h, k in ((70, 58, 250, 0), (168, 36, 150, 1), (640, 40, 190, 1), (726, 66, 300, 0)):
        tower(p, x, 520, w, h, *(("#6f9490", "#587c7a") if k else ("#4d7371", "#3a5c5d")), 1.5 if k else 2)
    p.cloud(-30, 500, 400, 70, "#94aa9b", "#c4cdb3", "#1d3437", 1.5, 30)
    p.cloud(470, 505, 380, 70, "#94aa9b", "#c4cdb3", "#1d3437", 1.5, 30)
    p.cloud(-40, 590, 480, 60, "#4f716f", "#7d9b92", "#0f2225", 1.9, 40, low="#3c5b5b")
    p.cloud(430, 590, 420, 60, "#4f716f", "#7d9b92", "#0f2225", 1.9, 40, low="#3c5b5b")

    skin, dark, deep = "#a9765a", "#7d4f41", "#5b3733"
    # sleeve behind and round the wrist
    fingers = [((372, 262), (330, 92), 50, 36, .012), ((420, 246), (411, 52), 51, 37, 0),
               ((468, 252), (484, 74), 49, 35, -.008), ((510, 280), (556, 142), 43, 30, -.02)]
    joints = []
    for base, tip, w0, w1, bow in fingers:
        pts, at = finger(base, tip, w0, w1, bow)
        joints.append(at)
        p.fill([(*at(-.14, -.9), 1), *pts, (*at(-.14, .9), 1)], skin)
        p.clip(curve([(*pts[0], 1)] + pts[1:-1] + [(*pts[-1], 1)], True))
        p.fill([at(-.1, .25), at(.2, .42), at(.42, .2), at(.6, .45), at(.75, .22), at(.9, .5), at(1.02, .3), at(1.1, 2), at(-.1, 2)], dark)
        p.end()
        p.line(pts, 3.2, taper=(.04, .04))
        for t in (.42, .73):
            p.line([at(t, -.72), at(t - .012, 0), at(t, .8)], 2.2, taper=(.4, .3))
            p.line([at(t + .03, -.3), at(t + .022, .1), at(t + .03, .55)], 1.4, taper=(.5, .5))
        p.hatch(at(.05, .95), at(.38, .95), 11, math.degrees(math.atan2(tip[1] - base[1], tip[0] - base[0])) - 120, 6, 1.3)
        p.line([at(.88, -.35), at(.95, 0), at(.89, .35)], 1.1, taper=(.5, .5))
    # thumb
    thumb = [(372, 420), (322, 392), (276, 340), (240, 292), (222, 254), (224, 232), (242, 226), (262, 240),
             (288, 274), (318, 304), (346, 314), (380, 300)]
    p.fill(thumb, skin)
    p.clip(curve(thumb, True))
    p.fill([(224, 262), (252, 290), (290, 336), (340, 372), (400, 400), (380, 440), (300, 410), (220, 320)], dark)
    p.end()
    p.line(thumb[:], 3.3, taper=(.05, .05))
    p.line([(268, 296), (276, 282), (290, 274)], 2.2, taper=(.4, .4))
    p.line([(276, 302), (282, 292), (292, 286)], 1.3, taper=(.5, .5))
    # palm
    palm = [(347, 262, 1), (394, 250), (444, 248), (492, 260), (531, 284, 1), (540, 330), (532, 384), (506, 432),
            (494, 480), (496, 560, 1), (376, 560, 1), (374, 480), (358, 430), (338, 392), (334, 340)]
    p.fill(palm, skin)
    p.clip(curve(palm, True))
    p.fill([(535, 270), (508, 300), (506, 350), (492, 396), (462, 428), (446, 470), (448, 570), (560, 570), (570, 280)], dark)
    p.fill([(372, 470), (400, 452), (440, 452), (500, 440), (500, 600), (370, 600)], dark)
    p.fill([(352, 330), (384, 338), (402, 372), (396, 420), (380, 444), (410, 400), (412, 362), (392, 326)], dark)
    p.end()
    p.line([(531, 284), (540, 330), (532, 384), (506, 432), (494, 480), (496, 560)], 3.6, taper=(.05, 0))
    p.line([(338, 396), (358, 430), (374, 480), (376, 560)], 3.2, taper=(.2, 0))
    p.line([(347, 262), (337, 290), (335, 316)], 3.6, taper=(.05, .4))
    for a, m, b in (((394, 268), (396, 247), (397, 226)), ((444, 266), (444, 246), (445, 228)), ((489, 280), (489, 262), (492, 244))):
        p.line([a, m, b], 4, taper=(.5, .1), weigh=False)
    p.line([(352, 322), (386, 330), (408, 364), (404, 414), (388, 452)], 2.8, taper=(.2, .5))
    p.line([(350, 318), (400, 322), (452, 350), (498, 386)], 2.2, taper=(.2, .5))
    p.line([(400, 280), (440, 300), (490, 304), (528, 298)], 2.2, taper=(.5, .15))
    p.hatch((520, 330), (500, 420), 20, 150, 9, 1.5)
    p.hatch((362, 350), (384, 420), 13, 40, 7, 1.3)

    p.hatch((470, 446), (386, 452), 17, 70, 12, 1.3)
    p.hatch((250, 292), (330, 372), 15, -50, 12, 1.3)
    p.nicks(26, (350, 290, 520, 440), (3, 7), 1.1)
    p.nicks(12, (240, 250, 320, 340), (3, 6), 1)

    # wrappings at the wrist
    cloth, clothd = "#cfc3a2", "#9a8d73"
    for k, y in enumerate((468, 494, 520)):
        band = [(368, y, 1), (430, y + 11), (502, y - 5, 1), (505, y + 21, 1), (432, y + 39), (366, y + 27, 1)]
        p.shape(band, cloth, clothd, [[(448, y - 20), (462, y + 60), (560, y + 60), (560, y - 20)]], 3)
        p.hatch((380, y + 12), (490, y + 14), 14, 12, 5, 1.2)
    p.line([(376, 545), (352, 570), (350, 600)], 6, taper=(0, .2))
    rim = [(300, 620, 1), (316, 560), (352, 536, 1), (400, 556), (450, 560), (508, 532, 1), (560, 556), (596, 620, 1)]
    p.shape(rim, "#7c2f2a", "#4d1a1b", [[(450, 540), (470, 640), (620, 640), (590, 530)]], 4.4,
            detail=lambda: [p.line([(x, 545 + abs(x - 440) * .05), (x + (x - 440) * .12, 585), (x + (x - 440) * .3, 640)], 2.6, taper=(.3, 0))
                            for x in (340, 366, 398, 428, 470, 500, 532, 560)])
    p.line([(330, 566), (400, 580), (452, 583), (556, 566)], 2, "#d9a75a", taper=(.05, .05))

    # meridians: thin light running from the flower to every fingertip
    lit = "#7ff0e4"
    fc = (436, 338)
    ends = [at(.88, -.05) for at in joints] + [(243, 252)]
    vias = [[at(.05, 0), at(.42, 0)] for at in joints] + [[(352, 344), (300, 308)]]
    for e, v in zip(ends, vias):
        path = [fc, *v, e]
        p.line(path, 9, "#2fb9b4", taper=(.1, .1), weigh=False, op=.35)
        p.line(path, 3, lit, taper=(.1, .1), weigh=False)
    p.line([fc, (440, 420), (436, 466)], 9, "#2fb9b4", taper=(.1, .1), weigh=False, op=.35)
    p.line([fc, (440, 420), (436, 466)], 3, lit, taper=(.1, .1), weigh=False)
    for x, y in ends + [at(.42, 0) for at in joints] + [(300, 308), (440, 440)]:
        p.glow(x, y, 26, lit, .85)
        p.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="6.5" fill="{INK}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="4.4" fill="#f2fffb"/>')

    # the blood flower
    flower(p, *fc, 66)
    for x, y, s, a in ((214, 420, 24, 30), (640, 250, 26, 200), (690, 400, 20, 120), (128, 250, 20, 310), (606, 470, 24, 70),
                       (168, 130, 15, 20), (660, 110, 16, 250)):
        petal(p, x, y, s, a, "#c3242c", "#7d1220", 2.4)
    p.specks(90, "#f6f2e2", (.8, 4), op=.9)


def tower(p, x, y, w, h, color, dark, lw):
    """One of Throne's old stone towers, stacked in shrinking tiers."""
    r = p.r
    top, n = y - h, 5
    for i in range(n):
        a, b = y - h * i / n, y - h * (i + 1) / n
        z = w / 2 * (1 - i * .13) * r.uniform(.92, 1.06)
        body = [(x - z * .8, a, 1), (x - z * .74, b + 6, 1), (x + z * .74, b + 6, 1), (x + z * .8, a, 1)]
        p.shape(body, color, dark, [[(x + z * .15, a + 4, 1), (x + z * .1, b, 1), (x + z * 2, b, 1), (x + z * 2, a + 4, 1)]], lw)
        for k in (-.4, 0, .4):
            p.line([(x + z * k, a - 5), (x + z * k, a - (a - b) * .5), (x + z * k + 3, b + 14)], lw * 2.4, dark if k < 0 else INK, taper=(0, .2), weigh=False, op=.75)
        eave = [(x - z * 1.12, b + 3, 1), (x - z * .8, b - 5), (x, b - 8), (x + z * .8, b - 5), (x + z * 1.12, b + 3, 1), (x + z * .7, b + 11), (x, b + 9), (x - z * .7, b + 11)]
        p.shape(eave, color, dark, [[(x, b + 3), (x + z * 1.3, b), (x + z, b + 20), (x - z, b + 20), (x - z, b + 5)]], lw)
    p.line([(x, top), (x + 1, top - h * .16)], lw * 2.2, INK, taper=(0, .8), weigh=False)


def petal(p, x, y, size, angle, color, dark, w=3):
    """One ragged, cupped petal growing from (x, y)."""
    q = math.radians(angle)

    def at(u, v):
        return x + (u * math.cos(q) - v * math.sin(q)) * size, y + (u * math.sin(q) + v * math.cos(q)) * size
    j = [p.r.uniform(-.05, .05) for _ in range(6)]
    pts = [(*at(0, 0), 1), at(.25, -.2 + j[0]), at(.62, -.38 + j[1]), at(.9, -.24), (*at(1.06 + j[2], -.04), 1),
           at(.93, .2), at(.64, .36 + j[3]), at(.25, .2)]
    p.shape(pts, color, dark, [[at(0, 0), at(.4, .06 + j[4]), at(.72, .1), at(1.02, .02), at(1, .6), at(0, .6)]], w,
            detail=lambda: [p.line([at(.12, v * .3), at(.5, v), at(.8, v * .8)], w * .5, taper=(.1, .7), weigh=False)
                            for v in (-.17, -.02, .15)])


def flower(p, x, y, size):
    p.glow(x, y, size * 1.7, "#e33a34", .5)
    for k in range(8):
        petal(p, x, y, size * p.r.uniform(.93, 1.08), k * 45 + 22 + p.r.uniform(-6, 6), "#8e1523", "#570c18", 3.2)
    for k in range(7):
        petal(p, x, y, size * p.r.uniform(.68, .8), k * 51.4 + p.r.uniform(-6, 6), "#d42c31", "#8e1523", 3)
    for k in range(5):
        petal(p, x, y, size * .42, k * 72 + 15, "#ee5a45", "#b51f28", 2.4)
    for k in range(12):
        a = k * math.tau / 12 + p.r.uniform(-.1, .1)
        z = size * p.r.uniform(.3, .46)
        ex, ey = x + math.cos(a) * z, y + math.sin(a) * z
        p.line([(x, y), (ex, ey)], 2, INK, taper=(0, .2), weigh=False)
        p.add(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="3.4" fill="{INK}"/><circle cx="{ex:.1f}" cy="{ey:.1f}" r="2" fill="#f4c65a"/>')
    p.blob(x, y, size * .13, size * .13, "#f4c65a")


def murderous_blade(p):
    r = p.r
    p.wash(p.gradient([(0, "#4a0d0f"), (.35, "#a81a17"), (.7, "#ef3a22"), (1, "#ff8a4a")]))
    p.glow(430, 330, 300, "#ffb06a", .8)
    p.dabs(26, "#2c0608", (0, 0, 800, 170), op=.2)
    p.dabs(34, "#ffc58a", (180, 180, 680, 430), op=.13)
    for x, y, w, c, lit, ink in ((-50, 110, 330, "#3f0e11", "#641717", "#120405"), (540, 100, 330, "#3f0e11", "#641717", "#120405"),
                                 (-60, 215, 330, "#581314", "#861f1a", "#180607"), (560, 205, 330, "#581314", "#861f1a", "#180607"),
                                 (-60, 315, 330, "#74191a", "#b03022", "#1d0708"), (560, 310, 330, "#74191a", "#b03022", "#1d0708"),
                                 (-60, 415, 370, "#962420", "#dc4c2e", "#2a0909"), (545, 410, 370, "#962420", "#dc4c2e", "#2a0909")):
        p.cloud(x, y, w, 46, c, lit, ink, 1.6, 27, deep=130)
    # far hill of old weapons
    far = "#3c1012"
    p.fill([(-20, 470, 1), (120, 430), (300, 442), (470, 424), (640, 440), (830, 410, 1), (830, 640, 1), (-20, 640, 1)], far)
    for x, y, h, a in ((70, 440, 90, -12), (130, 436, 60, 14), (205, 440, 100, 6), (290, 446, 56, -20), (560, 436, 70, 16),
                       (625, 440, 104, -8), (690, 432, 66, 22), (752, 426, 92, 4)):
        q = math.radians(a)
        dx, dy = math.sin(q), -math.cos(q)
        p.line([(x, y + 10), (x + dx * h, y + dy * h)], 5.5, far, taper=(0, 0), weigh=False)
        gx, gy = x + dx * h * .72, y + dy * h * .72
        p.line([(gx + dy * 13, gy - dx * 13), (gx - dy * 13, gy + dx * 13)], 5, far, taper=(0, 0), weigh=False)

    # the mound
    mound = [(-20, 640, 1), (-20, 545, 1), (90, 520), (210, 500), (310, 470), (420, 455), (530, 474), (640, 508), (820, 540, 1), (820, 640, 1)]
    p.shape(mound, "#4b3a3a", "#2b2023", [[(430, 440), (470, 500), (560, 520), (650, 560), (660, 640), (900, 660), (900, 440)],
                                         [(-20, 580), (100, 560), (200, 590), (330, 570), (400, 610), (380, 680), (-20, 680)]], 4.6)
    for _ in range(26):
        x = r.uniform(10, 790)
        y = 470 + abs(x - 420) * .16 + r.uniform(14, 100)
        stone(p, x, y, r.uniform(7, 20), "#6a5450", "#3a2b2d")

    for x, y, a in ((150, 540, -50), (640, 548, -140), (690, 575, -120), (240, 580, -70)):
        p.crack(x, y, a + 180, 70, 3)
    p.hatch((20, 556), (300, 500), 26, 14, 16, 1.6)
    p.hatch((560, 505), (790, 552), 30, 18, 18, 1.8)
    p.nicks(60, (10, 510, 790, 595), (4, 12), 1.4, angle=5)
    old_sword(p, 118, 545, 190, -22)
    old_sword(p, 236, 520, 120, 13)
    old_sword(p, 700, 548, 205, 19)
    skull(p, 196, 552, 30)
    skull(p, 628, 562, 25, -1)

    # the sword, in its own frame: u runs down the blade, v across it
    q = math.radians(8)
    ox, oy, big = 462, 146, .86

    def at(u, v, c=None):
        u, v = u * big, v * big
        x, y = ox - u * math.sin(q) + v * math.cos(q), oy + u * math.cos(q) + v * math.sin(q)
        return (x, y, 1) if c else (x, y)

    # pool at its foot
    p.shape([(300, 512), (340, 490), (400, 480), (470, 484), (530, 500), (560, 516), (520, 532), (450, 540), (370, 538), (318, 528)],
            "#a3101a", "#6b0912", [[(300, 516), (400, 520), (560, 512), (560, 560), (300, 560)]], 3.6)
    p.line([(352, 506), (392, 497), (440, 497)], 3, "#ff6a55", taper=(.4, .4), weigh=False)

    blade = [at(0, -36, 1), at(120, -40), at(250, -44), at(330, -42), at(384, -26), at(410, 2, 1), at(396, 22), at(372, 36), at(330, 40),
             at(300, 38, 1), at(290, 29, 1), at(280, 38, 1), at(205, 36, 1), at(196, 24, 1), at(182, 36, 1), at(110, 34, 1), at(104, 27, 1),
             at(96, 34, 1), at(0, 32, 1)]
    p.fill(blade, "#7f8a8c")
    p.clip(curve(blade, True))
    p.fill([at(-10, 12, 1), at(420, 14, 1), at(420, 80, 1), at(-10, 80, 1)], "#c5cbc4")  # ground edge
    p.fill([at(-10, -60, 1), at(420, -60, 1), at(420, -30), at(200, -24), at(-10, -22, 1)], "#4a5559")
    p.fill([at(-10, -60, 1), at(60, -60, 1), at(46, 0), at(56, 40), at(-10, 50, 1)], "#3b4448")
    # blood climbing the fuller
    p.fill([at(16, -13, 1), at(200, -15), at(372, -11), at(388, 0, 1), at(372, 8), at(200, 6), at(16, 5, 1)], "#5e0a12")
    p.fill([at(40, -8), at(60, -11), at(200, -12), at(372, -9), at(388, 0), at(372, 6), at(200, 3), at(60, 2)], "#e0202a")
    # veins out of it
    for u in range(70, 380, 26):
        s = 1 if (u // 26) % 2 else -1
        a = r.uniform(16, 25)
        p.line([at(u, 2 * s), at(u - 10, a * s * .7), at(u - 24, a * s), at(u - 30, (a + 9) * s)], 4, "#c51a25", taper=(.05, .7), weigh=False)
    p.fill([at(338, -60), at(330, -22), at(346, -6), at(334, 14), at(350, 26), at(340, 60), at(430, 60), at(430, -60)], "#c51a25", .93)
    p.hatch(at(40, -34), at(330, -40), 16, 95, 26, 1.5)
    for _ in range(9):
        u, v = r.uniform(30, 320), r.uniform(-30, 30)
        p.line([at(u, v), at(u + r.uniform(-14, 14), v + r.uniform(5, 12))], 1.4, taper=(.4, .4), weigh=False)
    p.end()
    p.line([at(0, 13), at(200, 15), at(384, 12)], 1.8, taper=(.05, .4))
    p.outline([at(10, -14, 1), at(200, -16), at(374, -12), at(390, 0, 1), at(374, 9), at(200, 7), at(10, 6, 1)], 2)
    p.outline(blade, 4.6)

    # guard with an eye in it, then grip and pommel
    p.shape([at(-128, -13, 1), at(-128, 13, 1), at(-22, 15, 1), at(-22, -15, 1)], "#5b2620", "#331417", [[at(-140, 3), at(-10, 3), at(-10, 40), at(-140, 40)]], 4)
    for u in range(-120, -24, 14):
        p.line([at(u, -14), at(u + 9, 0), at(u + 4, 14)], 3, taper=(.1, .1))
        p.line([at(u + 6, -11), at(u + 13, 0)], 1.4, "#b56a4c", taper=(.3, .5), weigh=False)
    p.shape([at(-150, 0), at(-144, -19), at(-128, -21), at(-118, -13), at(-116, 0), at(-118, 13), at(-128, 21), at(-144, 19)], "#b98a45", "#6e4a2a",
            [[at(-160, 4), at(-110, 4), at(-110, 40), at(-160, 40)]], 3.6)
    guard = [at(-24, -78), at(-34, -96), at(-14, -104), at(4, -78), at(6, -44), at(24, -24), at(30, 0), at(24, 24), at(6, 42), at(4, 76),
             at(-14, 102), at(-34, 94), at(-24, 76), at(-30, 36), at(-36, 0), at(-30, -38)]
    p.shape(guard, "#b98a45", "#6e4a2a", [[at(-2, -110), at(4, -40), at(14, 0), at(4, 40), at(-4, 110), at(60, 110), at(60, -110)]], 4.4)
    p.line([at(-18, -88), at(-12, -56), at(-14, -36)], 2, taper=(.3, .4))
    p.line([at(-18, 86), at(-12, 56), at(-14, 36)], 2, taper=(.3, .4))
    lid = [at(-3, -31, 1), at(-19, -14), at(-22, 0), at(-19, 14), at(-3, 31, 1), at(12, 15), at(15, 0), at(12, -15)]
    p.shape(lid, "#f7e6cf", "#e0a08a", [[at(-30, -40), at(-14, -10), at(-14, 12), at(-30, 40)]], 4)
    ex, ey = at(-3, 0)
    p.glow(ex, ey, 60, "#ff2a1c", .55)
    p.add(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="14" fill="{INK}"/><circle cx="{ex:.1f}" cy="{ey:.1f}" r="11.5" fill="#e8231f"/>')
    p.fill([at(-15, 0, 1), at(-3, 4), at(9, 0, 1), at(-3, -4)], INK)
    p.add(f'<circle cx="{ex - 5:.1f}" cy="{ey - 5:.1f}" r="2.6" fill="#fff"/>')

    # blood running up out of the pool into the steel
    for s, reach, top, w in ((-1, 204, 60, 7), (1, 158, 104, 9), (-1, 138, 196, 11), (1, 108, 214, 8), (-1, 78, 284, 7), (1, 192, 34, 6)):
        x0, y1 = 430 + s * reach * .55, at(top, 0)[1]
        ex, ey = at(top, s * 36)
        pts = [(x0 - s * 20, 508), (x0 + s * reach * .3, 484), (430 + s * reach, 484 - (484 - y1) * .3), (430 + s * reach * .92, 484 - (484 - y1) * .62),
               (ex + s * reach * .22, y1 + (484 - y1) * .13), (ex, ey)]
        p.line(pts, w + 4.5, INK, taper=(.12, .6), weigh=False, wobble=.9)
        p.line(pts, w, "#d81c26", taper=(.12, .6), weigh=False, wobble=.9)
        p.line([(x - 1.5, y - 1) for x, y in pts], w * .24, "#ff8a74", taper=(.3, .6), weigh=False)
    p.splat(430, 430, 250, 60, "#8e0d17", size=(1, 7))
    p.splat(430, 470, 170, 26, "#e3222b", angle=-90, spread=80, size=(1.5, 6))
    p.specks(70, "#ffd9a0", (.8, 3), op=.85)
    p.letters("GLK", 92, 262, 46, -14, 6, grow=.1)
    p.letters("GLK", 636, 262, 38, 12, 5, grow=.1)


def old_sword(p, x, y, h, lean):
    """A rusted sword left standing in the ground."""
    q = math.radians(lean)

    def at(u, v):
        return x + u * math.sin(q) + v * math.cos(q), y - u * math.cos(q) + v * math.sin(q)
    w = h * .045
    blade = [(*at(0, -w), 1), (*at(h * .7, -w * 1.1), 1), (*at(h * .7, w * 1.1), 1), (*at(h * .3, w), 1), (*at(h * .27, w * .3), 1),
             (*at(h * .23, w), 1), (*at(0, w), 1)]
    p.shape(blade, "#6f6460", "#40363a", [[at(-5, 0), at(h * .8, 0), at(h * .8, w * 3), at(-5, w * 3)]], 2.6)
    p.nicks(7, (min(at(0, 0)[0], at(h * .6, 0)[0]) - 3, y - h * .6, max(at(0, 0)[0], at(h * .6, 0)[0]) + 3, y - 8), (3, 7), 1.2)
    p.line([at(h * .72, 0), at(h, 0)], w * 1.9, INK, taper=(0, 0), weigh=False)
    p.line([at(h * .74, 0), at(h * .98, 0)], w * .9, "#5b2a22", taper=(0, 0), weigh=False)
    p.line([at(h * .7, -w * 4), at(h * .72, 0), at(h * .7, w * 4)], w * 2, INK, taper=(.05, .05), weigh=False)
    p.line([at(h * .7, -w * 3.6), at(h * .72, 0), at(h * .7, w * 3.6)], w, "#7a5a3a", taper=(.05, .05), weigh=False)
    g = at(-h * .02, 0)
    p.line([(g[0] - w * 4, g[1] + 3), (g[0] - w, g[1] - 4), (g[0] + w * 2, g[1] - 2), (g[0] + w * 5, g[1] + 4)], 3, taper=(.3, .3))


def skull(p, x, y, s, face=1):
    """A half-buried skull, looking left (face 1) or right (face -1)."""
    def at(u, v):
        return x + u * s * face, y + v * s
    pts = [(*at(-.55, .55), 1), at(-.62, .2), (*at(-.86, .12), 1), at(-.8, -.2), at(-.72, -.6), at(-.2, -.98), at(.5, -.9), at(.95, -.4), at(.92, .15), (*at(.6, .5), 1)]
    p.shape(pts, "#d8c3a4", "#8d6f62", [[at(.1, -1), at(.35, -.4), at(.2, .1), at(-.2, .3), at(-.6, .3), at(-.6, .8), at(1.2, .8), at(1.2, -1)]], 2.8)
    p.fill([at(-.66, -.3), at(-.4, -.42), at(-.16, -.22), at(-.24, .04), at(-.52, .04)], INK)
    p.fill([at(-.76, .08), at(-.66, -.08), at(-.6, .12)], INK)
    for u in (-.45, -.3, -.15):
        p.line([at(u, .3), at(u + .02, .58)], 1.6, taper=(.1, .3), weigh=False)
    p.crack(*at(.3, -.85), 80 if face > 0 else 100, s * .7, 1.8)


def stone(p, x, y, s, color, dark):
    r = p.r
    k = [r.uniform(.8, 1.15) for _ in range(6)]
    pts = [(x - s * k[0], y + s * .3, 1), (x - s * .7, y - s * .4 * k[1]), (x - s * .1, y - s * .62 * k[2], 1), (x + s * .7, y - s * .35 * k[3]),
           (x + s * k[4], y + s * .3, 1), (x, y + s * .42)]
    p.shape(pts, color, dark, [[(x, y - s), (x + s * .1, y), (x - s, y + s * .3), (x, y + s), (x + 2 * s, y + s), (x + 2 * s, y - s)]], max(1.8, s * .13))


def ki_rata(p):
    r = p.r
    p.wash(p.gradient([(0, "#8fa3a8"), (.5, "#dfe7e6"), (1, "#c3d0d1")]))
    p.dabs(30, "#6f868c", (0, 0, 800, 130), op=.16)
    p.dabs(46, "#ffffff", (0, 60, 800, 420), op=.22)
    p.cloud(-40, 330, 260, 70, "#dfe8e7", "#fbfdfb", "#6d8086", 1.2, 26)
    p.cloud(180, 380, 330, 60, "#e4ecea", "#fcfefc", "#6d8086", 1.2, 24)
    for x, y, w, h, c, d, lw in ((186, 470, 70, 190, "#a5b7ba", "#879da2", 1.5), (330, 480, 88, 270, "#93a9ad", "#718a90", 1.8), (62, 480, 120, 380, "#7d959a", "#597076", 2.4)):
        pillar(p, x, y, w, h, c, d, lw)
    p.cloud(-40, 500, 520, 40, "#dbe5e4", "#fbfdfb", "#3c4b50", 1.4, 24)
    ground = [(-20, 640, 1), (-20, 520, 1), (140, 530), (330, 516), (520, 528), (820, 512, 1), (820, 640, 1)]
    p.shape(ground, "#c3d0d1", "#94a7ab", [[(-20, 570), (160, 552), (360, 578), (470, 560), (560, 590), (820, 574), (820, 660), (-20, 660)]], 2.4)
    p.dabs(16, "#ffffff", (0, 530, 800, 590), op=.5, tilt=0)
    p.nicks(70, (10, 532, 790, 592), (5, 16), 1.3, angle=0)
    for _ in range(16):
        stone(p, r.uniform(10, 790), r.uniform(535, 590), r.uniform(6, 20), "#7d9297", "#4c5f65")

    # the boulder, and its far side coming apart
    hit = (478, 285)
    for k in range(26):
        a = math.radians(-62 + k * 5)
        z = r.uniform(190, 250)
        p.line([(560 + math.cos(a) * z, 285 + math.sin(a) * z), (560 + math.cos(a) * 420, 285 + math.sin(a) * 420)],
               r.uniform(1, 4.5), "#20292d", taper=(.5, .1), weigh=False)
    p.glow(690, 285, 210, "#ffffff", .95)
    for x, y, w in ((640, 200, 130), (650, 330, 150), (640, 440, 140), (650, 120, 90)):
        p.cloud(x, y, w, 40, "#cfdcdc", "#ffffff", "#2f3b40", 1.6, 20, rows=2, deep=60)
    rock, rockd, rockl = "#5f7479", "#36454b", "#8ba0a3"
    face = [(500, 560, 1), (487, 500), (496, 430), (481, 372), (485, 320), (477, 285), (486, 230), (479, 178), (498, 120), (532, 76), (574, 56), (604, 58, 1),
            (618, 92, 1), (600, 108, 1), (638, 128, 1), (644, 168, 1), (616, 196, 1), (628, 214, 1), (672, 222, 1), (664, 262, 1), (626, 280, 1),
            (640, 318, 1), (630, 336, 1), (676, 352, 1), (682, 392, 1), (644, 418, 1), (652, 452, 1), (640, 470, 1), (688, 490, 1), (700, 536, 1), (686, 566, 1)]
    p.fill(face, rock)
    p.clip(curve(face, True))
    p.fill([(560, 30), (548, 120), (582, 200), (566, 290), (594, 380), (570, 470), (580, 580), (760, 580), (760, 30)], rockd)
    p.fill([(476, 160), (500, 120), (540, 74), (560, 60), (536, 120), (512, 190), (516, 250), (470, 280)], rockl)
    p.fill([(478, 330), (500, 340), (508, 420), (498, 500), (520, 560), (480, 580)], rockl)
    p.dabs(16, "#a9babb", (480, 80, 570, 560), (10, 34), .3, -70)
    p.dabs(14, "#1e282c", (590, 80, 690, 560), (14, 44), .35, -70)
    for y in (100, 142, 190, 226, 352, 398, 446, 492, 530):
        p.line([(478, y + 12), (516, y + r.uniform(-4, 10)), (566, y + 8), (620, y - 8), (670, y - 2)], r.uniform(1.1, 2), taper=(.2, .6))
    p.hatch((606, 80), (606, 560), 46, 158, 40, 1.8)
    p.hatch((640, 90), (650, 550), 40, 150, 30, 2.4)
    p.hatch((562, 330), (556, 550), 24, 160, 22, 1.4)
    p.nicks(60, (486, 80, 640, 550), (3, 9), 1.3, angle=70)
    p.glow(*hit, 170, "#b44cf0", .55)
    for a, z, w in ((-72, 190, 7), (-46, 230, 9), (-22, 210, 7), (-2, 230, 11), (20, 220, 8), (44, 240, 9), (70, 230, 7)):
        s = r.getstate()
        p.crack(*hit, a, z, w + 6)
        r.setstate(s)
        p.crack(*hit, a, z, w * .55, "#c77bff")
    p.end()
    p.outline(face, 3.6)
    for x, y, rx in ((500, 566, 34), (560, 572, 46), (630, 568, 40), (692, 572, 36)):
        p.blob(x, y, rx, 13, "#eaf1f0")
    p.line([(470, 566), (500, 554), (530, 562), (566, 556), (600, 565), (636, 556), (676, 564), (716, 560)], 1.8, "#3c4b50", taper=(.3, .3))
    # the pieces that were its far side
    for k in range(58):
        d = r.random() ** 1.3
        a = math.radians(r.uniform(-58, 58))
        z = 165 + d * 200
        x, y = 520 + math.cos(a) * z, 285 + math.sin(a) * z * 1.15
        s = r.choice((5, 7, 9, 12, 17, 25, 34)) * (1.05 - d * .45)
        q = r.uniform(0, 6)
        n = r.choice((4, 5, 6))
        pts = [(x + s * r.uniform(.6, 1.15) * math.cos(q + i * math.tau / n), y + s * r.uniform(.5, .95) * math.sin(q + i * math.tau / n), 1) for i in range(n)]
        p.shape(pts, rock, rockd, [[(x, y - s * 1.4), (x + s * .1, y), (x - s, y + s * 1.4), (x + 2 * s, y + s * 1.4), (x + 2 * s, y - s * 1.4)]], max(1.4, s * .09))
        if s > 14:
            p.line([(x - s * .5, y - s * .2), (x, y), (x + s * .1, y + s * .6)], 1.3, taper=(.1, .5))
            p.line([(x + s * 1.2, y + math.sin(a) * s), (x + s * 2.6, y + math.sin(a) * s * 2.2)], 1.8, taper=(.1, .8), weigh=False)

    pointing_hand(p)

    # the touch itself
    p.glow(*hit, 90, "#a12cf0", .8)
    p.glow(*hit, 34, "#ffffff", 1, .2)
    for k in range(11):
        a = math.radians(98 + k * 16.4)
        z0, z1 = 30 + r.uniform(0, 8), 52 + r.uniform(0, 26)
        p.line([(hit[0] + math.cos(a) * z0, hit[1] + math.sin(a) * z0), (hit[0] + math.cos(a) * z1, hit[1] + math.sin(a) * z1)],
               3, INK, taper=(.2, .7), weigh=False)
    p.letters("TOK", 366, 150, 34, -10, 4.4, grow=.06)
    p.specks(150, "#ffffff", (1, 5.5), streak=.25)


def pillar(p, x, y, w, h, color, dark, lw):
    """A weathered stone stack, pitted by practice blows."""
    r = p.r
    left, right = [], []
    n = 6
    for i in range(n + 1):
        t = i / n
        half = w / 2 * (1.15 - .5 * t) * (1.16 if i % 2 else .86) * r.uniform(.94, 1.06)
        left.append((x - half, y - h * t * .95))
        right.append((x + half * r.uniform(.9, 1.1), y - h * t * .95))
    pts = [(*left[0], 1), *left[1:], (x - w * .02, y - h), *right[:0:-1], (*right[0], 1)]
    p.shape(pts, color, dark, [[(x + w * .2, y - h * 1.1)] + [(x + w * (.02 + .16 * (i % 2)), y - h * i / 6) for i in range(5, 0, -1)]
                               + [(x + w * .05, y + 9), (x + w * 2, y + 9), (x + w * 2, y - h * 1.1)]], lw)
    for i in range(1, n):
        f = i / n * .95
        z = w * (.52 - .2 * f)
        p.line([(x - z, y - h * f - 4), (x - z * .3, y - h * f + w * .09), (x + z * .8, y - h * f)], lw * .8, taper=(.2, .5))
    for i in (1, 3, 4):
        cy, rx = y - h * (i + .5) / n * .95, w * r.uniform(.13, .19)
        cx = x + w * r.uniform(-.14, .06)
        ring = [(cx + rx * math.cos(k * math.tau / 10), cy + rx * 1.15 * math.sin(k * math.tau / 10)) for k in range(10)]
        p.shape(ring, dark, INK, [[(cx - rx * 1.2, cy - rx * 1.5), (cx + rx * .7, cy - rx * 1.5), (cx - rx * .3, cy), (cx - rx * .6, cy + rx * 1.4), (cx - rx * 1.4, cy + rx)]], lw * .9)
        p.line([(px + (px - cx) * .4, py + (py - cy) * .4) for px, py in ring[1:6]], lw * .6, taper=(.4, .4))


def pointing_hand(p):
    skin, dark = "#7b4c42", "#4f2e31"
    cloth, clothd = "#d9d3c2", "#9da09b"
    # forearm
    arm = [(-20, 352, 1), (70, 326), (150, 306), (226, 292, 1), (240, 372, 1), (170, 402), (80, 446), (-20, 486, 1)]
    p.shape(arm, skin, dark, [[(-20, 430), (90, 392), (180, 356), (250, 342), (250, 420), (60, 480), (-20, 500)]], 3.6)
    # the fist: three fingers folded under, bottom one first
    back = [(222, 292, 1), (262, 268), (308, 254), (346, 256), (372, 280), (372, 330), (356, 386), (318, 404), (270, 392), (236, 374, 1)]
    p.shape(back, skin, dark, [[(230, 340), (280, 336), (330, 350), (380, 330), (380, 430), (220, 420)]], 3.4)
    for x0, x1, y, h in ((286, 368, 384, 29), (290, 388, 356, 32), (296, 402, 325, 34)):
        g = [(x0, y - h * .34), (x0 + 34, y - h * .5), (x1 - 22, y - h * .52), (x1 - 3, y - h * .3), (x1, y + h * .1), (x1 - 13, y + h * .47),
             (x0 + 38, y + h * .5), (x0 + 6, y + h * .4), (x0 - 5, y)]
        p.shape(g, skin, dark, [[(x0 - 10, y + h * .08), (x0 + 40, y + h * .2), (x1 - 24, y + h * .12), (x1 - 12, y - h * .3), (x1 + 9, y - h * .3), (x1 + 9, y + h), (x0 - 10, y + h)]], 3)
        p.line([(x1 - 30, y - h * .42), (x1 - 25, y - h * .1), (x1 - 31, y + h * .15)], 1.7, taper=(.3, .5))
        p.hatch((x0 + 30, y + h * .42), (x1 - 26, y + h * .42), 9, -75, 7, 1.3)
    # index finger, straight as a nail
    index = [(300, 262, 1), (336, 252), (372, 258), (398, 263), (420, 262), (446, 270), (464, 276), (473, 285), (466, 296), (446, 300),
             (420, 301), (396, 306), (366, 308), (326, 312, 1)]
    p.shape(index, skin, dark, [[(310, 296), (366, 288), (396, 290), (420, 285), (450, 289), (476, 286), (476, 330), (310, 330)]], 3.4)
    p.fill([(446, 271), (463, 276), (472, 283), (458, 283)], "#c79a84")
    p.line([(446, 271), (455, 281), (472, 284)], 1.8, taper=(.2, .2))
    for x in (396, 432):
        p.line([(x - 3, 265), (x + 2, 271), (x, 279)], 1.8, taper=(.3, .5))
        p.line([(x + 5, 266), (x + 9, 272)], 1.3, taper=(.3, .5))
    p.hatch((330, 306), (440, 298), 10, -70, 9, 1.4)
    # thumb lying across the fold
    thumb = [(238, 324), (262, 300), (294, 296), (322, 306), (350, 311), (368, 320), (370, 332), (354, 340), (326, 338), (298, 336), (270, 352), (246, 356)]
    p.fill(thumb, skin)
    p.clip(curve(thumb, True))
    p.fill([(240, 346), (270, 334), (300, 324), (330, 328), (356, 330), (376, 322), (376, 360), (240, 370)], dark)
    p.end()
    p.line(thumb[1:11], 3.2, taper=(.25, .2))
    p.line([(348, 313), (354, 323), (368, 325)], 1.7, taper=(.2, .3))
    p.line([(312, 306), (318, 314), (316, 322)], 1.8, taper=(.3, .5))
    p.hatch((240, 372), (320, 398), 24, -72, 12, 1.5)
    p.nicks(22, (250, 270, 370, 390), (3, 7), 1.1)
    # wrappings
    for k in range(8):
        x = 232 - k * 27
        y0, y1 = 289 + k * 7.5, 376 + k * 12.5
        t = [(x - 6, y0 - 3, 1), (x + 24, y0 - 9, 1), (x + 34, (y0 + y1) / 2), (x + 18, y1 - 6, 1), (x - 16, y1 + 7, 1), (x + 6, (y0 + y1) / 2)]
        p.shape(t, cloth, clothd, [[(x - 20, y1 - 32), (x + 50, y1 - 48), (x + 40, y1 + 30), (x - 30, y1 + 30)]], 2.6)
        p.hatch((x + 14, y0 + 10), (x + 14, y1 - 20), 12, 25, 6, 1.2)
        p.hatch((x + 4, y1 - 6), (x + 22, y1 - 12), 24, -96, 6, 1.5)
    p.line([(40, 440), (30, 480), (52, 520), (34, 556)], 9, INK, taper=(.05, .2))
    p.line([(40, 440), (30, 480), (52, 520), (34, 556)], 5, cloth, taper=(.05, .2), weigh=False)
    # bruised light under the skin
    for pts in ([(250, 312), (296, 280), (350, 276), (410, 280), (466, 285)], [(300, 280), (326, 268), (356, 270)]):
        p.line(pts, 8, "#a12cf0", taper=(.5, .1), weigh=False, op=.4)
        p.line(pts, 2.4, "#e3b4ff", taper=(.5, .1), weigh=False)


PICTURES = {
    "medicine-palm": (medicine_palm, "An open hand with light running from a red flower in its palm to every fingertip", "#174b50", 11),
    "murderous-blade": (murderous_blade, "A notched sword with an eye in its guard, drinking blood up out of the ground", "#4e110b", 5),
    "ki-rata": (ki_rata, "A fingertip touches a boulder, and the far side of it bursts", "#2f2140", 9),
}


def main():
    args = sys.argv[1:]
    out = args.pop(0) if args and args[0] not in PICTURES else SITE
    for slug in args or PICTURES:
        fn, title, band, seed = PICTURES[slug]
        p = Picture(title, band, seed)
        fn(p)
        p.save(os.path.join(out, slug + ".svg"))


if __name__ == "__main__":
    main()
