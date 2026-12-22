"""An ink-and-wash drawing kit that writes SVG, for the martial style pictures.

It copies habits of brush inking, not any drawing: lines swell and thin out,
run heavier on the side away from the light, wobble a little and lift off at
the ends; colour is flat and muted, with one hard-edged shadow on top.

A line is a list of (x, y) points joined by a smooth curve. Add a third item,
(x, y, 1), where the curve should turn a sharp corner. Everything is
deterministic: the same seed draws the same picture.
"""
import math
import random

LIGHT = (-0.55, -0.83)  # where the light comes from
INK = "#14100f"


def _spline(pts, step):
    """Points about `step` apart on a Catmull-Rom curve through pts."""
    pts = [p[:2] for p in pts]
    out = [pts[0]]
    for i in range(len(pts) - 1):
        p1, p2 = pts[i], pts[i + 1]
        p0 = pts[i - 1] if i else (2 * p1[0] - p2[0], 2 * p1[1] - p2[1])
        p3 = pts[i + 2] if i + 2 < len(pts) else (2 * p2[0] - p1[0], 2 * p2[1] - p1[1])
        n = max(1, round(math.dist(p1, p2) / step))
        for k in range(1, n + 1):
            t = k / n
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                                    + (3 * b - a - 3 * c + d) * t ** 3)
                             for a, b, c, d in zip(p0[:2], p1[:2], p2[:2], p3[:2])))
    return out


def runs(pts, closed=False):
    """Split a line at its corners, so that each run can be one stroke."""
    pts = [tuple(p) for p in pts]
    if closed:
        first = next((i for i, p in enumerate(pts) if len(p) > 2), None)
        if first is None:
            return [pts + [pts[0]]]
        pts = pts[first:] + pts[:first + 1]
    out, cur = [], [pts[0]]
    for p in pts[1:]:
        cur.append(p)
        if len(p) > 2:
            out.append(cur)
            cur = [p]
    if len(cur) > 1:
        out.append(cur)
    return out


def curve(pts, closed=False, step=6):
    out = []
    for run in runs(pts, closed):
        if closed and len(pts) + 1 == len(run) and len(run[0]) == 2:  # no corners: wrap smoothly
            loop = _spline([run[-2]] + run + [run[1]], step)
            a = min(range(len(loop) // 2), key=lambda i: math.dist(loop[i], run[0]))
            b = max(range(len(loop) // 2, len(loop)), key=lambda i: -math.dist(loop[i], run[0]))
            return loop[a:b + 1]
        out += _spline(run, step)[1 if out else 0:]
    return out


def _n(v):
    return f"{v:.1f}".removesuffix(".0")


def poly(pts):
    """A closed path, written as short relative steps to keep the file small."""
    px, py = round(pts[0][0], 1), round(pts[0][1], 1)
    out = f"M{_n(px)} {_n(py)}l"
    steps = []
    for x, y in pts[1:]:
        x, y = round(x, 1), round(y, 1)
        steps.append(f"{_n(x - px)} {_n(y - py)}".replace("-0.", "-.").replace(" 0.", " ."))
        px, py = x, y
    return out + " ".join(steps).replace(" -", "-") + "z"


class Picture:
    def __init__(self, title, band, seed, w=800, h=600):
        self.w, self.h, self.title, self.band = w, h, title, band
        self.r = random.Random(seed)
        self.defs, self.body, self.ids = [], [], 0

    # -- plumbing ----------------------------------------------------------
    def add(self, s):
        self.body.append(s)

    def id(self):
        self.ids += 1
        return f"i{self.ids}"

    def clip(self, pts):
        """Everything added until the matching `end()` shows only inside pts."""
        i = self.id()
        self.defs.append(f'<clipPath id="{i}"><path d="{poly(pts)}"/></clipPath>')
        self.add(f'<g clip-path="url(#{i})">')

    def end(self):
        self.add("</g>")

    def gradient(self, stops, radial=None, x1=0, y1=0, x2=0, y2=1):
        i = self.id()
        body = "".join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{a}"' if a != 1 else "") + "/>"
                       for o, c, a in ((*s, 1)[:3] for s in stops))
        if radial:
            cx, cy, rad = radial
            self.defs.append(f'<radialGradient id="{i}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{rad}">{body}</radialGradient>')
        else:
            self.defs.append(f'<linearGradient id="{i}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{body}</linearGradient>')
        return f"url(#{i})"

    def save(self, path):
        m = 9
        jag = [(m, m), (self.w - m - 2, m + 1), (self.w - m, self.h - m - 1), (m + 1, self.h - m)]
        frame = f"M0 0H{self.w}V{self.h}H0Z" + poly(jag)
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" data-band="{self.band}">\n'
               f"<title>{self.title}</title>\n"
               f"<desc>Fan art made for this site in homage to Kill Six Billion Demons. Not by Abbadon.</desc>\n"
               f"<defs>{''.join(self.defs)}</defs>\n" + "\n".join(self.body) +
               f'\n<path d="{frame}" fill="#f3efe6" fill-rule="evenodd"/>\n</svg>\n')
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(svg)

    # -- colour ------------------------------------------------------------
    def fill(self, pts, color, op=1, closed=True):
        o = f' opacity="{op}"' if op != 1 else ""
        self.add(f'<path d="{poly(curve(pts, closed))}" fill="{color}"{o}/>')

    def wash(self, color, op=1):
        o = f' opacity="{op}"' if op != 1 else ""
        self.add(f'<path d="M0 0H{self.w}V{self.h}H0Z" fill="{color}"{o}/>')

    def glow(self, x, y, rad, color, op=0.8, core=0.0):
        g = self.gradient([(core, color, op), (0.45, color, op * 0.35), (1, color, 0)], radial=(x, y, rad))
        self.add(f'<circle cx="{_n(x)}" cy="{_n(y)}" r="{rad}" fill="{g}"/>')

    # -- ink ---------------------------------------------------------------
    def line(self, pts, w=3, color=INK, taper=(0.25, 0.25), weigh=True, wobble=0.5, op=1):
        """One brush stroke. taper is the share of the line spent swelling and lifting."""
        r = self.r
        c = curve(pts, step=6)
        if len(c) < 2:
            return
        n = len(c) - 1
        ph = [r.uniform(0, 7) for _ in range(4)]
        left, right = [], []
        for i, (x, y) in enumerate(c):
            a, b = c[max(0, i - 1)], c[min(n, i + 1)]
            d = math.dist(a, b) or 1
            nx, ny = (a[1] - b[1]) / d, (b[0] - a[0]) / d
            t = i / n
            p = 1.0
            if taper[0]:
                p = min(p, 0.18 + 0.82 * math.sin(min(1, t / taper[0]) * math.pi / 2))
            if taper[1]:
                p = min(p, 0.1 + 0.9 * math.sin(min(1, (1 - t) / taper[1]) * math.pi / 2))
            p *= 1 + 0.16 * math.sin(i * 0.31 + ph[0]) + 0.1 * math.sin(i * 0.83 + ph[1])
            if weigh:  # heavier where the edge faces away from the light
                p *= 1 + 0.5 * abs(nx * LIGHT[0] + ny * LIGHT[1]) * (1 if (nx * LIGHT[0] + ny * LIGHT[1]) > 0 else -0.45)
            j = wobble * (math.sin(i * 0.19 + ph[2]) + 0.6 * math.sin(i * 0.57 + ph[3]))
            hw = w * p / 2
            left.append((x + nx * (j + hw), y + ny * (j + hw)))
            right.append((x + nx * (j - hw), y + ny * (j - hw)))
        o = f' opacity="{op}"' if op != 1 else ""
        self.add(f'<path d="{poly(left + right[::-1])}" fill="{color}"{o}/>')

    def outline(self, pts, w=3.4, color=INK, closed=True, **k):
        """Ink round a shape. Draw shapes clockwise, so the heavy side is the shadow side."""
        for run in runs(pts, closed):
            k.setdefault("taper", (0.12, 0.12))
            self.line(run, w, color, **k)

    def shape(self, pts, color, shade=None, shadows=(), w=3.4, ink=True, detail=None):
        """Flat colour, hard shadows clipped to it, detail lines, then the outline."""
        self.fill(pts, color)
        if shadows or detail:
            self.clip(curve(pts, True))
            for s in shadows:
                self.fill(s, shade)
            if detail:
                detail()
            self.end()
        if ink:
            self.outline(pts, w)

    def hatch(self, a, b, length, angle, n, w=1.5, color=INK, jitter=0.35, bow=0.12):
        """n short strokes laid along the line from a to b."""
        r = self.r
        for i in range(n):
            t = (i + r.uniform(-jitter, jitter)) / max(1, n - 1)
            x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            q = math.radians(angle + r.uniform(-7, 7))
            z = length * r.uniform(0.5, 1.1)
            dx, dy = math.cos(q) * z, math.sin(q) * z
            self.line([(x, y), (x + dx / 2 - dy * bow, y + dy / 2 + dx * bow), (x + dx, y + dy)],
                      w * r.uniform(0.7, 1.2), color, taper=(0.1, 0.8), weigh=False, wobble=0.2)

    # -- weather -----------------------------------------------------------
    def specks(self, n, color, size=(0.8, 3), box=None, op=1, streak=0):
        r = self.r
        x0, y0, x1, y1 = box or (0, 0, self.w, self.h)
        d = []
        for _ in range(n):
            x, y = r.uniform(x0, x1), r.uniform(y0, y1)
            s = size[0] + (size[1] - size[0]) * r.random() ** 3
            q = r.uniform(0, 7)
            pts = [(x + s * r.uniform(0.75, 1.2) * math.cos(q + k * math.tau / 7) * (1 + streak),
                    y + s * r.uniform(0.75, 1.2) * math.sin(q + k * math.tau / 7)) for k in range(7)]
            d.append(poly(pts))
        self.add(f'<path d="{"".join(d)}" fill="{color}" opacity="{op}"/>')

    def splat(self, x, y, reach, n, color, angle=None, spread=180, size=(1, 7)):
        """Drops thrown from a point, stretched along their flight."""
        r = self.r
        d = []
        for _ in range(n):
            q = math.radians((angle or 0) + r.uniform(-spread, spread))
            far = reach * r.random() ** 0.8
            s = (size[0] + (size[1] - size[0]) * r.random() ** 3) * (1.15 - far / reach * 0.7)
            cx, cy = x + math.cos(q) * far, y + math.sin(q) * far
            long = s * r.uniform(1, 3.2)
            pts = []
            for k in range(10):
                a = k * math.tau / 10
                u, v = math.cos(a) * long, math.sin(a) * s * (0.55 if math.cos(a) < 0 else 1) * r.uniform(0.85, 1.1)
                pts.append((cx + u * math.cos(q) - v * math.sin(q), cy + u * math.sin(q) + v * math.cos(q)))
            d.append(poly(curve([tuple(p) for p in pts], True, 3)))
        self.add(f'<path d="{"".join(d)}" fill="{color}"/>')

    def cloud(self, x, y, w, h, color, lit, ink=INK, lw=1.6, size=34, rows=3, low=None, deep=260):
        """A billowing bank of smoke or cloud, puffs heaped from the back row to the front.

        `deep` is how far its flat underside reaches down; keep it short where the bottom shows."""
        r = self.r
        low = low or color
        for row in range(rows):
            k = row / max(1, rows - 1)
            cx = x + r.uniform(0, size * .5)
            while cx < x + w:
                t = (cx - x) / w
                s = size * r.choice((.55, .7, .9, 1.1, 1.45)) * (.75 + .5 * math.sin(math.pi * t))
                cy = y - h * math.sin(math.pi * t) ** .7 * (1 - k * .85) * r.uniform(.8, 1.1) + k * size * .7
                self.puff(cx, cy, s, low if row == rows - 1 else color, lit, ink, lw)
                cx += s * r.uniform(.75, 1.25)
        if deep < 200:
            self.fill([(x - size, y + size * .4), (x + w * .5, y + size * .5), (x + w + size * .5, y + size * .4), (x + w * .92, y + deep * .8),
                       (x + w * .5, y + deep), (x - size * .5, y + deep * .85)], low)
            return
        base = [(x - size, y + size * .55), (x + w * .25, y + size * .75), (x + w * .6, y + size * .6), (x + w + size, y + size * .7)]
        self.fill([(*base[0], 1), *base[1:-1], (*base[-1], 1), (x + w + size, y + deep, 1), (x - size, y + deep, 1)], low)

    def puff(self, x, y, s, color, lit, ink, lw):
        r = self.r
        self.add(f'<circle cx="{_n(x)}" cy="{_n(y)}" r="{_n(s)}" fill="{color}"/>'
                 f'<circle cx="{_n(x - s * .14)}" cy="{_n(y - s * .18)}" r="{_n(s * .8)}" fill="{lit}"/>'
                 f'<circle cx="{_n(x + s * .1)}" cy="{_n(y + s * .22)}" r="{_n(s * .82)}" fill="{color}"/>')
        a, end = r.uniform(165, 205), r.uniform(330, 385)
        while a < end:  # the rim, broken where the brush lifts
            b = min(end, a + r.uniform(50, 170))
            n = max(3, int((b - a) / 22))
            self.line([(x + s * r.uniform(.97, 1.04) * math.cos(math.radians(a + (b - a) * i / n)),
                        y + s * r.uniform(.97, 1.04) * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)],
                      lw * r.uniform(.8, 1.25), ink, taper=(.2, .35))
            a = b + r.uniform(4, 22)
        if s > 20 and r.random() < .6:
            z, q = s * r.uniform(.4, .62), r.uniform(150, 230)
            self.line([(x + z * math.cos(math.radians(q + i * 28)), y + s * .12 + z * math.sin(math.radians(q + i * 28))) for i in range(5)],
                      lw * .7, ink, taper=(.4, .6))

    def dabs(self, n, color, box, size=(20, 80), op=.12, tilt=-8, flat=.22):
        """Loose, flat brush marks, for skies and big plain areas."""
        r = self.r
        x0, y0, x1, y1 = box
        for _ in range(n):
            x, y = r.uniform(x0, x1), r.uniform(y0, y1)
            z, q = r.uniform(*size), math.radians(tilt + r.uniform(-14, 14))
            h = z * flat * r.uniform(.5, 1.3)
            pts = []
            for u, v in ((-1, -.2), (-.6, -.9), (0, -1), (.55, -.8), (1, -.5), (.82, -.1), (1.08, .3), (.5, .8), (-.1, 1), (-.7, .7), (-.86, .25)):
                u, v = u * z * r.uniform(.85, 1.12), v * h * r.uniform(.7, 1.2)
                pts.append((x + u * math.cos(q) - v * math.sin(q), y + u * math.sin(q) + v * math.cos(q)))
            self.add(f'<path d="{poly(curve(pts, True, 14))}" fill="{color}" opacity="{op * r.uniform(.6, 1.3):.2f}"/>')

    def nicks(self, n, box, size=(3, 9), w=1.2, color=INK, angle=20):
        """Short scattered pen marks: pores, grit, chips in stone."""
        r = self.r
        x0, y0, x1, y1 = box
        for _ in range(n):
            x, y, z = r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(*size)
            q = math.radians(angle + r.uniform(-35, 35))
            dx, dy = z * math.cos(q), z * math.sin(q)
            self.line([(x, y), (x + dx * .5 - dy * .2, y + dy * .5 + dx * .2), (x + dx, y + dy)], w * r.uniform(.6, 1.3), color,
                      taper=(.2, .7), weigh=False, wobble=.2)

    def blob(self, x, y, rx, ry, color, op=1):
        """A dab of flat paint with an uneven edge."""
        r = self.r
        self.fill([(x + rx * math.cos(k * math.tau / 9) * r.uniform(.8, 1.12),
                    y + ry * math.sin(k * math.tau / 9) * r.uniform(.8, 1.12)) for k in range(9)], color, op)

    def crack(self, x, y, angle, length, w=4, color=INK, fork=0.33, depth=0):
        """A jagged crack that thins as it runs and throws off branches."""
        r = self.r
        pts, q = [(x, y, 1)], math.radians(angle)
        left = length
        while left > 0:
            s = r.uniform(10, 30)
            a = q + r.uniform(-.55, .55)
            x, y = x + math.cos(a) * s, y + math.sin(a) * s
            pts.append((x, y, 1))
            left -= s
            if depth < 2 and left > 12 and r.random() < fork:
                self.crack(x, y, math.degrees(q) + r.choice((-1, 1)) * r.uniform(28, 60), left * .6, w * .55 * max(.3, left / length),
                           color, fork, depth + 1)
        pl = [p[:2] for p in pts]
        n = len(pl) - 1
        up, dn = [], []
        for i, (px, py) in enumerate(pl):
            a, b = pl[max(0, i - 1)], pl[min(n, i + 1)]
            d = math.dist(a, b) or 1
            hw = w / 2 * (1 - i / n) ** .8 * r.uniform(.7, 1.3)
            nx, ny = (a[1] - b[1]) / d, (b[0] - a[0]) / d
            up.append((px + nx * hw, py + ny * hw))
            dn.append((px - nx * hw, py - ny * hw))
        self.add(f'<path d="{poly(up + dn[::-1])}" fill="{color}"/>')
        return pl[-1]

    # -- lettering ---------------------------------------------------------
    GLYPHS = {
        "G": [[(.95, .16), (.5, 0), (.05, .5), (.45, 1), (.95, .8), (.93, .55, 1), (.5, .55)]],
        "L": [[(.1, 0), (.08, .98, 1), (.85, .95)]],
        "K": [[(.1, 0), (.12, 1)], [(.9, 0), (.15, .55, 1), (.95, 1)]],
        "T": [[(0, .06), (1, 0)], [(.5, .02), (.47, 1)]],
        "O": [[(.5, 0), (.02, .5), (.5, 1), (.98, .5), (.45, .01)]],
        "P": [[(.1, 1), (.1, .02, 1), (.8, .1), (.8, .5), (.12, .58)]],
        "A": [[(0, 1), (.5, 0, 1), (1, 1)], [(.2, .66), (.82, .62)]],
        "C": [[(.95, .15), (.5, 0), (.05, .5), (.45, 1), (.95, .85)]],
        "R": [[(.1, 1), (.1, .02, 1), (.8, .1), (.75, .48), (.14, .54, 1), (.95, 1)]],
    }

    def letters(self, text, x, y, size, tilt=0, w=5, color="#f3efe6", grow=0, edge=INK):
        """Hand-drawn capitals for a sound effect."""
        r = self.r
        strokes = []
        for ch in text:
            q = math.radians(tilt + r.uniform(-7, 7))
            for g in self.GLYPHS.get(ch, []):
                strokes.append([(x + (gx * .66 * math.cos(q) - gy * math.sin(q)) * size,
                                 y + (gx * .66 * math.sin(q) + gy * math.cos(q)) * size, *c) for gx, gy, *c in g])
            x += math.cos(math.radians(tilt)) * size * .92
            y += math.sin(math.radians(tilt)) * size * .92
            size *= 1 + grow
        for extra, col in ((w * 1.0, edge), (0, color)):
            for s in strokes:
                for run in runs(s):
                    self.line(run, w + extra, col, taper=(.03, .06), weigh=False, wobble=.3)
                    for q in (run[0], run[-1]):
                        if len(q) > 2:  # fill the outside of a sharp corner
                            self.add(f'<circle cx="{_n(q[0])}" cy="{_n(q[1])}" r="{_n((w + extra) * .48)}" fill="{col}"/>')
