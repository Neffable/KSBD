"""Turn a ray-marched scene into pen lines and layered marker tones."""
import math

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd


class Scene:
    def __init__(self, path, w, h, seed):
        a = np.fromfile(path, np.float32).reshape(3, h, w, 4)[:, ::-1]
        self.w, self.h, self.k = w, h, h / 1200
        self.n, self.t = a[0, ..., :3], a[0, ..., 3]
        self.id = np.rint(a[1, ..., 0]).astype(np.uint8)
        self.light, self.ao, self.ndl = a[1, ..., 1], a[1, ..., 2], a[1, ..., 3]
        self.p = a[2, ..., :3]
        self.r = np.random.default_rng(seed)

    # -- noise -------------------------------------------------------------
    def noise(self, sx, sy=None, angle=0.0):
        """Smooth noise in about -1..1; different sx and sy give brush-like streaks."""
        sx, sy = sx * self.k, (sy or sx) * self.k
        big = int(math.hypot(self.w, self.h) / 2) * 2 if angle else 0
        w, h = (big, big) if big else (self.w, self.h)
        g = self.r.standard_normal((int(h / sy) + 4, int(w / sx) + 4)).astype(np.float32)
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        if angle:
            a = math.radians(angle)
            x, y = x - w / 2, y - h / 2
            x, y = x * math.cos(a) + y * math.sin(a) + w / 2, -x * math.sin(a) + y * math.cos(a) + h / 2
        out = nd.map_coordinates(g, [y / sy + 1, x / sx + 1], order=2, mode="reflect") * 1.3
        if big:
            oy, ox = (h - self.h) // 2, (w - self.w) // 2
            out = out[oy:oy + self.h, ox:ox + self.w]
        return out

    def warp(self, img, amount, size):
        y, x = np.mgrid[0:self.h, 0:self.w].astype(np.float32)
        a = amount * self.k
        return nd.map_coordinates(img, [y + a * self.noise(size), x + a * self.noise(size)], order=1, mode="nearest")

    # -- tone --------------------------------------------------------------
    def tones(self, cuts=(.12, .38, .72), rough=.06, soft=.03, ambient=.35, brush=(70, 16, -25)):
        """Light in hard steps with a ragged brush edge: 0 (dark) up to len(cuts)."""
        v = self.light * (1 - ambient) + ambient * self.ao * (self.ndl * .5 + .5)
        v = v * (.35 + .65 * self.ao)
        out = np.zeros_like(v)
        for c in cuts:
            e = v + rough * (.65 * self.noise(*brush) + .5 * self.noise(26))
            out += np.clip((e - c) / soft + .5, 0, 1)
        self.value = v
        return out

    # -- pen ---------------------------------------------------------------
    def lines(self, weight=1.0, crease=.32, gap=.35, skip=()):
        """Contours and creases as ink coverage 0..1: thin, uneven, sometimes missing."""
        k = self.k
        t = np.minimum(self.t, 60)

        def g(a, d, s):  # the picture shifted a little, with its edge repeated
            y, x = np.clip(np.arange(self.h) - d[0] * s, 0, self.h - 1), np.clip(np.arange(self.w) - d[1] * s, 0, self.w - 1)
            return a[y][:, x]
        s = max(1, round(1.4 * k))
        depth = np.zeros_like(t)
        bend = np.zeros_like(t)
        ident = np.zeros_like(t)
        slope = 1 / np.maximum(self.n[..., 2], .12)
        for d in ((0, 1), (1, 0), (1, 1), (1, -1)):
            a, b = g(t, d, s), g(t, (-d[0], -d[1]), s)
            depth = np.maximum(depth, np.abs(a + b - 2 * t) / t / (1 + .3 * slope))
            na, nb = g(self.n, d, s), g(self.n, (-d[0], -d[1]), s)
            c = 1 - (na * nb).sum(-1)
            valley = ((na - nb) * np.array([d[1], -d[0], 0], np.float32)).sum(-1) > 0
            bend = np.maximum(bend, c * np.where(valley, 1.0, .55))
            ident = np.maximum(ident, g(self.id, d, s) != self.id)
        outer = np.clip((depth - .008) / .012, 0, 1)
        inner = np.clip((bend - crease) / .25, 0, 1)
        inner *= np.clip((self.noise(60) + .9 - gap) * 3, 0, 1)
        outer = np.maximum(outer, ident * .9)
        for i in skip:
            outer = np.where(self.id == i, outer * .0, outer)
            inner = np.where(self.id == i, 0, inner)
        # a line swells on the shadow side and thins towards the light
        press = np.clip(.62 + .30 * self.noise(90) - .55 * (nd.gaussian_filter(self.light, 5 * k) - .35), .25, 1.25)
        press = press * np.clip((self.noise(45) + 1.7) * 2.2, 0, 1)
        out = 0
        for e, w in ((outer, 1.9), (inner, 1.25)):
            f = nd.gaussian_filter(e.astype(np.float32), w * k * weight)
            f /= max(1e-6, np.percentile(f[f > .02], 90)) if (f > .02).any() else 1
            out = np.maximum(out, np.clip((f - (1 - .8 * np.clip(press, 0, 1.2))) * 4, 0, 1))
        return self.warp(out, 1.5, 26)

    def restate(self, ink, amount=2.6, keep=.25):
        """A second, fainter pass of the pen that doesn't quite follow the first."""
        return self.warp(ink, amount * 1.6, 120) * np.clip((self.noise(130) - 1 + keep * 2) * 4, 0, 1) * .75

    def blacks(self, limit=.10, rough=.035):
        """Solid ink pooled in the deepest shade."""
        v = self.value + rough * (self.noise(40, 10, 30) + .6 * self.noise(14))
        return np.clip((limit - v) / .02 + .5, 0, 1)

    def ticks(self, mask, n, length=16, width=2.2, along=False, bow=.0):
        """Short pen strokes that follow the form, scattered where mask is high."""
        s = 2
        img = Image.new("L", (self.w * s, self.h * s))
        d = ImageDraw.Draw(img)
        nx, ny = nd.gaussian_filter(self.n[..., 0], 2 * self.k), -nd.gaussian_filter(self.n[..., 1], 2 * self.k)
        ys, xs = self.r.integers(0, self.h, n * 6), self.r.integers(0, self.w, n * 6)
        ok = self.r.random(n * 6) < mask[ys, xs]
        for x, y in list(zip(xs[ok], ys[ok]))[:n]:
            m, ln = self.id[y, x], length * self.k * self.r.uniform(.45, 1.6)
            sign, px, py, pts = self.r.choice((-1, 1)), float(x), float(y), []
            for _ in range(10):
                i, j = int(py), int(px)
                if not (0 <= i < self.h and 0 <= j < self.w) or self.id[i, j] != m:
                    break
                vx, vy = nx[i, j], ny[i, j]
                if not along:
                    vx, vy = -vy, vx
                q = math.hypot(vx, vy)
                if q < .02:
                    break
                pts.append((px, py))
                px, py = px + sign * vx / q * ln / 9, py + sign * vy / q * ln / 9
            if len(pts) < 4:
                continue
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                w = width * self.k * s * (1 - i / len(pts)) ** .7 * self.r.uniform(.8, 1.1)
                d.line([a[0] * s, a[1] * s, b[0] * s, b[1] * s], fill=255, width=max(1, round(w)))
        return np.asarray(img.resize((self.w, self.h), Image.LANCZOS), np.float32) / 255


def strokes(shape, paths, soft=1.0):
    """Coverage of tapered pen strokes. A path is ([(x, y), ...], width) in picture pixels."""
    h, w = shape
    s = 2
    img = Image.new("L", (w * s, h * s))
    d = ImageDraw.Draw(img)
    for pts, width, *flat in paths:
        n = len(pts) - 1
        for i in range(n):
            t = (i + .5) / n
            q = width * s * (1 if flat else max(.12, min(1, t * 6, (1 - t) * 2.2)))
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            d.line([x0 * s, y0 * s, x1 * s, y1 * s], fill=255, width=max(1, round(q)))
            if q > 3:
                d.ellipse([x1 * s - q / 2, y1 * s - q / 2, x1 * s + q / 2, y1 * s + q / 2], fill=255)
    a = np.asarray(img.resize((w, h), Image.LANCZOS), np.float32) / 255
    return nd.gaussian_filter(a, soft) if soft else a


def smooth(pts, step=5):
    """A curve through pts, as many short pieces."""
    p = np.array([2 * np.array(pts[0]) - pts[1], *pts, 2 * np.array(pts[-1]) - pts[-2]], float)
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        n = max(2, int(np.linalg.norm(c - b) / step))
        for t in np.arange(n) / n:
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(p[-2])]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def ramp(tone, colours):
    """Colour for each tone step; between two steps the colours mix."""
    c = np.stack([rgb(x) for x in colours])
    i = np.clip(tone, 0, len(c) - 1.001)
    f = (i % 1)[..., None]
    i = i.astype(int)
    return c[i] * (1 - f) + c[np.minimum(i + 1, len(c) - 1)] * f


def over(img, colour, a):
    a = np.clip(a, 0, 1)[..., None]
    return img * (1 - a) + (rgb(colour) if isinstance(colour, str) else colour) * a


def save(img, path):
    Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(path)
