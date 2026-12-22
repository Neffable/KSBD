"""Draw the inked martial style pictures.

    python3 tools/style-art/draw.py [slug ...] [--small] [--out DIR]

Each picture is a small 3D scene (distance functions in GLSL), so that hands,
stone and steel have real perspective and shadow. pen.py then draws over it:
thin broken pen lines, solid blacks and layered marker tones. They are original
fan art in homage to Kill Six Billion Demons; nothing is traced or copied.

Needs numpy, scipy, Pillow, and Node with Playwright's Chromium (gbuffer.js).
Writes docs/assets/art/styles/<slug>.webp.
"""
import argparse
import math
import os
import random
import re
import subprocess
import tempfile

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from hand import hand, m3, v3
from pen import Scene, over, ramp, rgb, smooth, strokes

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(HERE, "..", "..", "docs", "assets", "art", "styles")
unit = lambda v: np.array(v, float) / np.linalg.norm(v)


def frame(y, x):
    """Axes for an object whose own y points along `y` and whose x leans towards `x`."""
    y = unit(y)
    x = unit(np.array(x, float) - y * np.dot(x, y))
    return np.stack([x, y, np.cross(x, y)], 1)


class Camera:
    def __init__(self, ro, ta, fov, roll=0.0):
        self.ro, self.ta, self.fov, self.roll = np.array(ro, float), np.array(ta, float), fov, roll
        self.f = unit(self.ta - self.ro)
        self.r = unit(np.cross(self.f, (math.sin(roll), math.cos(roll), 0)))
        self.v = np.cross(self.r, self.f)

    def defines(self, sun, step=.7, far=60, ao=.06):
        return (f"#define RO {v3(self.ro)}\n#define TA {v3(self.ta)}\n#define ROLL {self.roll:.4f}\n#define FOV {self.fov:.3f}\n"
                f"#define SUN {v3(sun)}\n#define STEP {step}\n#define FAR {far:.1f}\n#define AO {ao}\n")

    def at(self, p, w, h):
        q = np.array(p, float) - self.ro
        z = q @ self.f
        return w / 2 + (q @ self.r) / z * self.fov * h / 2, h / 2 - (q @ self.v) / z * self.fov * h / 2


def march(code, cam, sun, w, h, seed, **k):
    # GLSL won't mix whole numbers with floats, so write every bare number as a float
    code = re.sub(r"(for\(int[^)]*\))|(?<![\w.])(\d+)(?![\w.])", lambda m: m.group(1) or m.group(2) + ".", code)
    read = lambda n: open(os.path.join(HERE, n), encoding="utf-8").read()
    with tempfile.TemporaryDirectory() as d:
        src, out = os.path.join(d, "s.glsl"), os.path.join(d, "g.bin")
        with open(src, "w", encoding="utf-8") as fh:
            fh.write(read("lib.glsl") + cam.defines(sun, **k) + code + read("main.glsl"))
        subprocess.run(["node", os.path.join(HERE, "gbuffer.js"), src, out, str(w), str(h)], check=True)
        return Scene(out, w, h, seed)


def puffs(r, n, box, size, heap=None):
    """A bank of cloud as GLSL: balls heaped under a ragged skyline, for billow() to break up."""
    out = []
    (x0, x1), (y0, y1), (z0, z1) = box
    heap = heap or (lambda t: .55 + .45 * math.sin(7 * t + 1) * math.sin(3.1 * t + .4))
    for i in range(n):
        t = (i + r.random()) / n
        top = y0 + (y1 - y0) * heap(t)
        c = (x0 + (x1 - x0) * t, y0 + (top - y0) * r.random() ** .6, r.uniform(z0, z1))
        out.append((c, size * r.uniform(.7, 1.15)))
        for k in range(1, int((c[1] - y0) / size) + 1):  # nothing floats: fill in below
            out.append(((c[0] + r.uniform(-.4, .4) * size, c[1] - k * size, c[2] - .2 * size), size * r.uniform(.9, 1.25)))
    return "".join(f" d=smin(d,length(p-{v3(c)})-{q:.3f},{size * .25:.3f});\n" for c, q in out)


def billow(size):
    """Rounded lumps with sharp folds between them, in three sizes."""
    f = 1 / size
    return (f" if(d<{size * 2:.2f}){{ vec3 w=p+{size * .25:.3f}*noise(p*{f * .8:.3f}); d-={size * .62:.3f}*abs(noise(w*{f * 1.0:.3f}))+{size * .30:.3f}*abs(noise(w*{f * 2.3:.3f}+4.))+{size * .10:.3f}*abs(noise(w*{f * 5.1:.3f}+9.)); d*=.6; }}"
            f" else d-={size * 1.05:.2f};")


def base(s, palettes, lit=(.12, .38, .72), **k):
    """Marker tones for each material, laid on in slightly see-through layers."""
    tone = s.tones(lit, **k)
    wash = np.clip(s.value * 3.2, 0, 3)  # a smooth pass underneath keeps the steps from looking printed
    tone = tone * .72 + wash * .28 + .05 * s.noise(110, 22, -20) + .05 * s.noise(18)
    img = np.zeros((s.h, s.w, 3), np.float32)
    for i, colours in palettes.items():
        m = s.id == i
        img[m] = ramp(tone[m], colours)
    return img


def dabs(s, img, colour, amount, mask, sizes=((420, 90, -9), (230, 46, -14), (120, 26, -6))):
    """Loose overlapping brush marks."""
    for q in sizes:
        a = np.clip((s.noise(*q) - .45) / .10, 0, 1) * amount * s.r.uniform(.7, 1.2)
        img = over(img, colour, a * mask)
    return img


def ink(img, s, a, fade=None, colour="#0e0c0f"):
    return over(img, colour, a * (1 if fade is None else fade) * .96)


def snow(s, n, big, colour="#ffffff", drift=.35):
    paths = []
    for _ in range(n):
        x, y = s.r.uniform(0, s.w), s.r.uniform(0, s.h)
        z = s.k * (1.2 + big * s.r.random() ** 5)
        paths.append(([(x, y), (x + z * drift, y + z * .3)], z, 1))
    return strokes((s.h, s.w), paths, .5)


GLYPHS = {
    "t": [[(.45, 0), (.42, .8), (.6, 1), (.85, .92)], [(.1, .3), (.8, .24)]],
    "o": [[(.5, .3), (.12, .62), (.42, 1), (.82, .7), (.5, .3)]],
    "k": [[(.15, -.05), (.18, 1)], [(.75, .3), (.2, .68), (.8, 1)]],
    "g": [[(.8, .35), (.35, .3), (.15, .65), (.5, .95), (.8, .6), (.8, .35), (.82, 1.2), (.4, 1.45), (.1, 1.25)]],
    "l": [[(.4, -.1), (.38, .8), (.6, 1)]],
    "u": [[(.12, .3), (.15, .8), (.45, 1), (.75, .75), (.76, .3), (.8, 1)]],
}


def scrawl(img, s, text, x, y, size, tilt=0, w=5.0, colour="#f6f2ec"):
    """A small hand-written sound."""
    paths, size, a = [], size * s.k, math.radians(tilt)
    x, y = x * s.w, y * s.h
    for ch in text:
        q = a + s.r.uniform(-.14, .14)
        for g in GLYPHS.get(ch, []):
            pts = [(x + (u * .7 * math.cos(q) - v * math.sin(q)) * size, y + (u * .7 * math.sin(q) + v * math.cos(q)) * size) for u, v in g]
            paths.append((smooth(pts, 3), w * s.k * s.r.uniform(.85, 1.15), 1))
        x, y = x + math.cos(a) * size * .82, y + math.sin(a) * size * .82
    c = strokes((s.h, s.w), paths, .6)
    img = over(img, "#0e0c0f", np.clip(nd.gaussian_filter(c, 4 * s.k) * 2.0, 0, .75))
    return over(img, colour, c)


def bolt(r, x, y, angle, length, w, depth=0):
    """A forked, jagged line, for cracks."""
    pts, out, left = [(x, y)], [], length
    while left > 0:
        z = r.uniform(.03, .13) * length + 2
        a = angle + r.uniform(-.6, .6)
        x, y = x + math.cos(a) * z, y + math.sin(a) * z
        pts.append((x, y))
        left -= z
        if depth < 2 and left > length * .1 and r.random() < .26:
            out += bolt(r, x, y, angle + r.choice((-1, 1)) * r.uniform(.4, 1.1), left * .7, w * .6, depth + 1)
    n = len(pts) - 1
    return out + [([pts[i], pts[i + 1]], max(.8, w * (1 - i / n)), 1) for i in range(n)]


# ------------------------------------------------------------------ Ki Rata

def ki_rata(w, h):
    r = random.Random(4)
    code, joints = hand("hand", {"index": (2, 5, 9, 4), "middle": (0, 70, 98, 52), "ring": (-2, 76, 98, 52), "pinky": (-5, 80, 95, 50)},
                        ((34, 66, 16), 30, 40))
    m = frame((.95, .10, -.22), (0, .80, .62))
    tip = np.array([.05, .02, 0])
    local = joints["index"][-1] + np.array([.03, .09, -.05])
    o = tip - m @ local
    world = lambda p: o + m @ np.array(p)
    rocks = []
    for _ in range(46):
        d = r.random() ** 1.4
        a = r.uniform(-1.05, 1.05)
        z = 2.4 + 3.6 * d
        c = (.9 + math.cos(a) * z, .5 + math.sin(a) * z, r.uniform(-3.2, -.3))
        s = r.choice((.05, .07, .10, .14, .2, .3, .42)) * (1.1 - .5 * d)
        rocks.append(f" put(h,box(rk(p-{v3(c)},{r.uniform(0, 6):.2f},{r.uniform(0, 6):.2f}),vec3({s:.3f},{s * r.uniform(.5, .9):.3f},{s * r.uniform(.6, 1):.3f}),{s * .12:.3f})+{s * .3:.3f}*abs(noise(p*{1.1 / s:.2f})),4.);")
    pillars = ""
    for x, z, ph, pr in ((-6.5, -13, 8.6, 1.35), (-2.2, -21, 7.6, 1.3), (-12.5, -26, 11, 2.0), (1.6, -30, 7, 1.3), (-7.5, -36, 8, 1.6)):
        pillars += (f" {{vec3 q=p-vec3({x},-3.,{z}); q.x+=.5*noise(q*vec3(.2,.45,.2)+{x}); float g=q.y/{ph:.1f};"
                    f" float c=max(length(q.xz)-{pr:.2f}*(1.25-.75*g+.28*sin(q.y*1.5+{x})),q.y-{ph:.1f}); c+=.16*noise(q*1.1);"
                    + "".join(f" c=smax(c,-(length(q-vec3({r.uniform(-.5, .5):.2f},{ph * f:.2f},{pr * (1.2 - .6 * f):.2f}))-{pr * r.uniform(.33, .5):.2f}),.12);" for f in (.2, .45, .68, .86))
                    + " put(h,c*.8,12.);}\n")
    code += f"""
vec3 rk(vec3 p,float a,float b){{ p.xy=rot(a)*p.xy; p.yz=rot(b)*p.yz; return p; }}
float land(vec2 x){{ float far=smoothstep(26.,52.,-x.y); float g=-3.3+.35*noise(vec3(x*.22,1.))+.10*noise(vec3(x*.9,4.))+.05*abs(noise(vec3(x*2.2,9.)));
  float ridge=1.-abs(noise(vec3(x*.055,3.))); return g+far*(ridge*ridge*9.+1.4*noise(vec3(x*.22,8.))-2.5); }}
vec2 map(vec3 p){{
  vec2 h=vec2(1e3,0.);
  put(h,(p.y-land(p.xz))*.7,5.);
  {{ vec3 q=(p-{v3(o)})*{m3(m)}; float b=length(p-{v3(o + m @ np.array([0, .1, 0]))})-2.6; if(b>.4) put(h,b,1.); else {{
     vec2 e=hand(q); float y=-q.y; float w=length(vec2(q.x*.80,q.z+.02)); float an=atan(q.z,q.x);
     float turn=(y+.055*an+.03*sin(an*2.+y*9.))/.15; float lap=fract(turn);
     float c=max(w-(.245+.055*smoothstep(.1,1.6,y))-.018*lap-.006*noise(q*14.),.02-y);
     put(e,c*.8,2.); put(h,e.x,e.y); }} }}
  {{ vec3 q=p-vec3(2.42,-.5,-1.25); float b=length(q)-4.6; if(b>.6) put(h,b,4.); else {{
     q.xy=rot(-.10)*q.xy; vec3 u=q; u.xy=rot(.22)*u.xy; float e=box(q,vec3(2.1-.28*q.y,2.75,1.7),.9)+.42*noise(q*.62+2.)+.24*abs(noise(q*1.15+5.))+.11*abs(noise(u*vec3(1.4,4.6,1.4)+3.3))+.07*abs(noise(q*3.7))+.025*abs(noise(q*9.));
     float cut=q.x-.55+.9*noise(vec3(q.yz*.75,2.))+.55*abs(noise(q*1.9+8.))+.18*abs(noise(q*5.));
     e=max(e,cut); put(h,e*.62,4.); }} }}
  if(p.x>1.) {{ {''.join(rocks)} }}
{pillars}
  {{ float d=1e3;
{puffs(r, 26, ((-16, 9), (-4.2, -.6), (-19, -15)), 1.1)}
{puffs(r, 18, ((2.6, 7.5), (-3.4, 2.9), (-4.9, -3.4)), .6, lambda t: .95 - .35 * t + .1 * math.sin(14 * t))}
    {billow(.6)} put(h,d,6.); }}
  return h; }}
"""
    cam = Camera((.30, .72, 5.0), (.86, .02, -.6), 1.80, .06)
    s = march(code, cam, (-.72, .70, .28), w, h, 7, step=.8, far=75, ao=.09)
    pal = {0: ["#dfe6e6"] * 4, 1: ["#38242a", "#66403f", "#8f5c55", "#b98474"], 2: ["#6a7274", "#959b98", "#c2c4bb", "#e6e4da"],
           3: ["#4a2e33", "#7c5453", "#a37b72", "#c7a294"], 4: ["#1d272b", "#3b4b51", "#5d7177", "#8ba0a3"],
           5: ["#7f9196", "#a3b3b6", "#c5d1d2", "#e8eeed"], 6: ["#b9c6c8", "#d3dddd", "#ebf0ef", "#fcfdfc"],
           12: ["#4f6268", "#6b7f85", "#8ea1a5", "#b2c1c3"]}
    img = base(s, pal)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yy, xx = yy / h, xx / w
    sky = s.id == 0
    img[sky] = (rgb("#93a4a8") * (1 - np.clip(yy * 1.9, 0, 1))[..., None] + rgb("#eef3f2") * np.clip(yy * 1.9, 0, 1)[..., None])[sky]
    img = dabs(s, img, "#ffffff", .14, sky)
    img = dabs(s, img, "#7c9095", .08, sky * np.clip(1 - yy * 2.2, 0, 1))
    img = dabs(s, img, "#22303a", .05, (s.id == 4) | (s.id == 5))
    img = dabs(s, img, "#dfe9ea", .10, (s.id == 4) | (s.id == 12))
    fog = np.where(sky, 0, 1 - np.exp(-np.maximum(s.t - 7, 0) * .024))
    img = over(img, "#e3eaea", fog * .9)
    fade = np.clip(1 - fog * .85, .1, 1)
    near = (s.id == 1) | (s.id == 2) | (s.id == 3)
    # snow lying on the stone
    up = np.clip((s.noise(26) * .25 + (s.n[..., 1]) - .98) * 9, 0, 1) * ((s.id == 4) | (s.id == 12))
    img = over(img, "#eef3f3", up * .85)

    hx, hy = cam.at(tip, w, h)
    k = s.k
    dist = np.hypot(xx * w - hx, yy * h - hy) / h
    lit = np.exp(-dist * 5.5) * np.where(sky, .35, .45 + .55 * s.tones((.2,), rough=.1))
    img = over(img, "#7a2bd0", np.clip(lit * .62, 0, .8) * np.where(near, .55, np.where(s.id == 4, 1, .5)))
    s.tones()
    lines = s.lines(.8, crease=.30, gap=.30)
    img = ink(img, s, s.blacks(.065) * ((s.id == 4) * .9 + near * .85), fade)
    shade = np.clip((.42 - s.value) * 2.4, 0, 1)
    img = ink(img, s, s.ticks(shade * (s.id == 4), 900, 30, 2.4), fade)
    img = ink(img, s, s.ticks(shade * near, 170, 20, 2.0), fade)
    img = ink(img, s, s.ticks(.05 * (s.id == 5) + .10 * (s.id == 12), 520, 34, 2.0, along=False), fade)
    img = ink(img, s, s.ticks(.35 * near, 60, 8, 2.0, along=True), fade)
    img = ink(img, s, np.maximum(lines, s.restate(lines)), fade)

    # the cracks, white at the heart and purple as they run
    rock = nd.gaussian_filter(((s.id == 4) & (s.t < 9)).astype(np.float32), 1)
    cr = []
    for a, z, wd in ((-1.45, .30, 7), (-1.0, .42, 9), (-.55, .40, 8), (-.12, .46, 11), (.3, .40, 8), (.75, .46, 9), (1.2, .36, 7), (1.6, .24, 5)):
        cr += bolt(r, hx, hy, a, z * h, wd * k)
    c = strokes((h, w), cr, .4) * rock
    img = over(img, "#0e0a14", np.clip(nd.gaussian_filter(c, 2.4 * k) * 3.0, 0, 1) * rock)
    img = np.clip(img + nd.gaussian_filter(c, 9 * k)[..., None] * rgb("#8a35ff") * 1.1, 0, 1)
    img = over(img, "#c58cff", c)
    img = over(img, "#ffffff", c * np.exp(-dist * 9))
    # light in the channels of the arm
    vein = []
    for f, off in (("index", 0), ("index", 1)):
        j = [world(q + np.array([.03, 0, .06])) for q in ([.12 - .1 * off, -1.2, .05], [.2, -.4, .12], [.22 - .06 * off, .3, .1], *joints[f][:4])]
        pts = smooth([cam.at(q, w, h) for q in j], 4)
        ph = r.uniform(0, 6)
        vein.append(([(x + 5 * k * math.sin(i * .16 + ph) + 3 * k * math.sin(i * .41), y + 6 * k * math.sin(i * .13 + ph)) for i, (x, y) in enumerate(pts)], 2.6 * k))
    v = strokes((h, w), vein, .4) * near
    img = np.clip(img + nd.gaussian_filter(v, 6 * k)[..., None] * rgb("#8a35ff") * .8, 0, 1)
    img = over(img, "#d9b0ff", v * .9)
    img = np.clip(img + (np.exp(-(dist * 48) ** 2) + .32 * np.exp(-(dist * 14) ** 2))[..., None] * np.array([.95, .8, 1.0]), 0, 1)
    # force running out of the far side
    sp = []
    for _ in range(46):
        a, z = r.uniform(-.75, .75), r.uniform(.50, .75)
        x, y = hx + math.cos(a) * z * h, hy + math.sin(a) * z * h
        ln = r.uniform(.05, .22) * h
        sp.append(([(x, y), (x + math.cos(a) * ln * .5, y + math.sin(a) * ln * .5), (x + math.cos(a) * ln, y + math.sin(a) * ln)], r.uniform(1.5, 4.5) * k))
    far = strokes((h, w), sp, .4) * ((s.id == 0) | (s.id == 6) | (s.id == 5)) * (xx > .6)
    img = over(img, "#ffffff", far * .85)
    img = over(img, "#5a6a70", np.clip(yy - .62, 0, 1) * .8)
    img = over(img, "#ffffff", snow(s, 520, 9))
    return scrawl(img, s, "tok", .325, .20, 66, -12, 4.6)


# ------------------------------------------------------------- Medicine Palm

def medicine_palm(w, h):
    r = random.Random(21)
    code, joints = hand("hand", {"index": (6, 8, 17, 10), "middle": (1, 15, 24, 14), "ring": (-6, 24, 32, 18), "pinky": (-15, 30, 36, 22)},
                        ((10, 60, 47), 12, 18))
    m = frame((.10, 1, .12), (-1, .05, -.42))
    o = np.array([.05, -.95, 0])
    world = lambda p: o + m @ np.array(p)
    # the flower sits in the hollow of the palm: rings of cupped petals
    fc = np.array([.03, .56, -.41])
    fm = frame(m @ np.array([.10, .12, -1.0]), m @ np.array([1.0, 0, 0]))  # its axis points out of the palm
    petals = ""
    for ring, (n, ln, wd, rise, lift) in enumerate(((7, .42, .165, .52, .06), (6, .33, .145, .86, .08), (5, .22, .11, 1.18, .09))):
        for i in range(n):
            a = i * math.tau / n + ring * .5 + r.uniform(-.13, .13)
            e, z = rise + r.uniform(-.13, .13), ln * r.uniform(.9, 1.1)
            petals += (f" {{vec3 e=q-vec3(0.,{lift},0.); e.xz=rot({a:.3f})*e.xz; e.xy=rot({-e:.3f})*e.xy; float u=e.x/{z:.3f};"
                       f" e.y+=-.10*u*u*{z:.3f}-{.9 / wd * .10:.3f}*e.z*e.z*4.+.012*noise(vec3(e.xz*14.,{a:.1f}));"
                       f" float wd={wd:.3f}*pow(clamp(u*1.0,.02,1.),.55)*sqrt(clamp(1.02-u*u*u*u,.0,1.))*(1.+.10*noise(vec3(u*9.,{a:.1f},2.)));"
                       f" float d=max(max(abs(e.y)-.010,abs(e.z)-wd),max(e.x-{z:.3f},-e.x)); put(h,d*.6,7.);}}\n")
    towers = ""
    for x, z, th, tr in ((-9.5, -24, 13, 1.1), (-5.4, -34, 11, 1.1), (10.5, -27, 15, 1.25), (6.6, -40, 12, 1.2), (14, -38, 12, 1.4), (-14.5, -36, 15, 1.5)):
        towers += (f" {{vec3 q=p-vec3({x},-6.,{z}); if(abs(q.x)<4.){{ float g=clamp(q.y/{th}.,0.,1.); float c=fract(q.y/{th / 7:.2f});"
                   f" float rr={tr}*(1.-.62*g)*(1.+.34*smoothstep(.74,.98,c)); q.xz=rot(({x})*.3)*q.xz; float d=max(max(abs(q.x),abs(q.z))*.7+length(q.xz)*.3-rr,q.y-{th}.);"
                   f" vec2 k=vec2(fract((atan(q.z,q.x)+3.1416)*1.2732)-.5,c-.38); d=max(d,-max(max(abs(k.x)-.17,abs(k.y)-.17)*.6,-d-.35)); d=min(d,length(q.xz)-.10*{tr}*+.10*{tr}*clamp((q.y-{th:.1f})/{th * .16:.2f},0.,1.)+max(q.y-{th * 1.16:.1f},0.)); put(h,d*.55,12.);}} }}\n")
    code += f"""
vec2 map(vec3 p){{
  vec2 h=vec2(1e3,0.);
  {{ float b=length(p-{v3(o + m @ np.array([0, .3, 0]))})-2.7; if(b>.4) put(h,b,1.); else {{ vec3 q=(p-{v3(o)})*{m3(m)};
     vec2 e=hand(q); float y=-q.y; float an=atan(q.z,q.x); float w=length(vec2(q.x*.80,q.z+.02));
     float turn=(y-.05*an+.03*sin(an*2.+y*8.))/.13; float c=max(max(w-(.262+.05*smoothstep(.1,1.6,y))-.018*fract(turn)-.006*noise(q*14.),.06-y),y-1.1);
     put(e,c*.8,2.);
     // the sleeve: a heavy cone of cloth, pulled into folds
     float f=.055*sin(an*5.+2.5*noise(vec3(y*1.3,an,1.))+y*2.)+.035*sin(an*11.+y*3.)+.05*noise(q*2.6);
     float s=abs(length(q.xz*vec2(.86,1.))-(.36+.62*max(y-.42,0.)+f*(.6+y)))-.018; s=max(s,.46+.05*sin(an*3.+1.)+.03*noise(q*7.)-y); put(e,s*.55,13.);
     put(h,e.x,e.y); }} }}
  {{ vec3 q=(p-{v3(o + m @ fc)})*{m3(fm)}; float b=length(q)-.55; if(b>.1) put(h,b,7.); else {{
{petals}
     float s=length(q-vec3(0.,.10,0.))-.055+.015*noise(q*60.); put(h,s*.7,8.); }} }}
{towers}
  {{ float d=1e3;
{puffs(r, 34, ((-17, 17), (-9.0, -3.0), (-22, -17)), 1.7)}
{puffs(r, 22, ((-9, 9), (-5.6, -2.5), (-11, -8)), .95)}
    {billow(1.2)} put(h,d,6.); }}
  return h; }}
"""
    cam = Camera((-.25, -.55, 4.6), (.02, .06, 0), 2.55, .03)
    s = march(code, cam, (-.7, .75, .55), w, h, 5, step=.8, far=75, ao=.07)
    pal = {0: ["#8a9a92"] * 4, 1: ["#2b211f", "#59423a", "#8a6a58", "#b8967c"], 2: ["#5f625a", "#8f8f80", "#bdb9a3", "#e2dcc6"],
           3: ["#4d3a33", "#806354", "#ab8b77", "#d2b7a0"], 6: ["#5d7570", "#7d958c", "#a5b7a8", "#d3d9c4"],
           7: ["#2c0509", "#6e0b14", "#b3151d", "#e23a30"], 8: ["#6a3a10", "#b67a22", "#e6b444", "#ffe28a"],
           12: ["#33494a", "#48605f", "#64807b", "#86a097"], 13: ["#171c1e", "#2a3335", "#424d4d", "#647069"]}
    img = base(s, pal)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yy, xx = yy / h, xx / w
    sky = s.id == 0
    f = np.clip(yy * 1.5, 0, 1)[..., None]
    img[sky] = (rgb("#4a605f") * (1 - f) + rgb("#dfe0cb") * f)[sky]
    img = dabs(s, img, "#2f4547", .22, sky * np.clip(1.1 - yy * 2.4, 0, 1))
    img = dabs(s, img, "#f0eed8", .20, sky)
    # a halo, drawn with one loose turn of the brush
    k, (cx, cy) = s.k, cam.at((.1, .52, -1), w, h)
    ring = []
    for rad, wd in ((.415, 7), (.436, 2.2), (.398, 1.8)):
        a0, ph = r.uniform(0, 6), r.uniform(0, 6)
        pts = [(cx + (rad + .004 * math.sin(3 * a + ph)) * h * math.cos(a + a0), cy + (rad + .004 * math.sin(2 * a + ph)) * h * math.sin(a + a0))
               for a in np.linspace(0, 6.12, 150)]
        ring.append((pts, wd * k))
    c = strokes((h, w), ring, .6)
    back = sky | (s.t > 14)
    img = np.clip(img + nd.gaussian_filter(c, 16 * k)[..., None] * rgb("#fff6d8") * .9 * back[..., None], 0, 1)
    img = over(img, "#fffbea", c * back)
    fog = np.where(sky, 0, 1 - np.exp(-np.maximum(s.t - 8, 0) * .035))
    img = over(img, "#c9d0bb", fog * .85)
    fade = np.clip(1 - fog * .85, .1, 1)
    near = (s.id == 1) | (s.id == 3)
    bloom = s.id == 7
    # red thrown back from the flower on to the skin
    fx, fy = cam.at(world(fc), w, h)
    dist = np.hypot(xx * w - fx, yy * h - fy) / h
    img = over(img, "#8e1a1c", np.exp(-(dist * 6) ** 2) * .5 * near)
    lines = s.lines(.8, crease=.26, gap=.25)
    img = ink(img, s, s.blacks(.055) * (near * .9 + bloom * .8 + (s.id == 13) * 1.0 + (s.id == 12) * .5), fade)
    shade = np.clip((.42 - s.value) * 2.4, 0, 1)
    img = ink(img, s, s.ticks(shade * near, 420, 18, 2.0), fade)
    img = ink(img, s, s.ticks(shade * (s.id == 13), 260, 44, 2.6, along=False), fade)
    img = ink(img, s, s.ticks(.25 * near, 90, 9, 2.0, along=True), fade)
    img = ink(img, s, s.ticks(.4 * bloom, 130, 16, 1.6, along=True), fade)
    img = ink(img, s, np.maximum(lines, s.restate(lines)), fade)
    # the channels of the Atum: thin, wandering light from the flower to each fingertip
    paths, dots = [], []
    for f in ("index", "middle", "ring", "pinky", "thumb"):
        j = joints[f]
        under = np.array([0, 0, -.09])
        q = [cam.at(world(p), w, h) for p in (fc, *[np.array(x) + under for x in j[(1 if f == "thumb" else 0):]])]
        q[-1] = tuple(np.array(q[-2]) * .25 + np.array(q[-1]) * .75)
        ph = r.uniform(0, 6)
        pts = [(x + 4 * k * math.sin(i * .21 + ph) + 2 * k * math.sin(i * .57), y + 3 * k * math.sin(i * .17 + ph)) for i, (x, y) in enumerate(smooth(q, 4))]
        paths.append((pts, 2.6 * k))
        dots += [([(x - .5, y), (x + .5, y)], z * k, 1) for (x, y), z in ((pts[-1], 9), (pts[int(len(pts) * .62)], 7))]
    on = nd.gaussian_filter(near.astype(np.float32), 1)
    c = np.maximum(strokes((h, w), paths, .4) * .9, strokes((h, w), dots, .5)) * on
    img = np.clip(img + nd.gaussian_filter(c, 8 * k)[..., None] * rgb("#2fd0c4") * 1.2, 0, 1)
    img = over(img, "#e4fff8", c)
    # loose petals on the wind
    leaf, dark = [], []
    for x, y, z, a in ((.17, .30, 17, .5), (.24, .62, 24, 2.2), (.80, .24, 15, -.6), (.86, .55, 27, .9), (.70, .74, 18, 2.6), (.09, .78, 21, .2), (.93, .83, 14, 1.4), (.31, .13, 12, 1.)):
        z *= k
        p = [(x * w + math.cos(a) * z * u - math.sin(a) * z * .35 * u * u, y * h + math.sin(a) * z * u + math.cos(a) * z * .35 * u * u) for u in np.linspace(-1, 1, 15)]
        leaf += [([p[i], p[i + 1]], z * 1.0 * math.sin((i + 1.2) / 15 * 3.0) ** .8, 1) for i in range(14)]
        dark.append((p[2:9], 1.5 * k))
    c = strokes((h, w), leaf, .5)
    img = ink(img, s, np.clip(nd.gaussian_filter(c, 1.6 * k) * 3.2, 0, 1))
    img = over(img, "#b3151d", c)
    img = ink(img, s, strokes((h, w), dark, .3))
    img = over(img, "#101a1c", np.clip(yy - .60, 0, 1) * 1.1)
    return over(img, "#f8f6e8", snow(s, 210, 7))


# ----------------------------------------------------------- Murderous Blade

def murderous_blade(w, h):
    r = random.Random(8)
    lean = frame((.13, 1, -.10), (1, 0, .45))
    top = np.array([.10, .02, 0])  # where the point goes into the ground
    swords = ""
    for x, z, sz, a, b in ((-2.1, .6, .62, .32, -.2), (-3.4, -1.5, .7, -.2, .1), (2.35, .9, .55, -.38, .15), (3.5, -1.2, .72, .22, -.1), (-1.5, -3.0, .66, .12, .1),
                           (1.9, -3.4, .7, -.14, .0), (-5.2, -4.5, .8, .3, 0), (5.4, -4.2, .8, -.3, 0), (.4, -6., .8, .2, 0), (-3.2, -7.5, .9, -.1, 0), (3.6, -8., .9, .16, 0),
                           (-7.6, -8., 1., .2, 0), (7.8, -8.5, 1., -.24, 0)):
        swords += f" sw(h,p-vec3({x},hill(vec2({x},{z})),{z}),{a},{b},{sz});\n"
    bodies = ""
    for x, z, sz, a in ((-1.25, 1.35, .27, .4), (1.45, 1.55, .25, -.5), (-3.0, .8, .32, 1.2), (3.1, 1.2, .3, 2.), (-.95, -1.5, .3, .2), (2.7, -2., .33, 2.7), (-4.4, -2.6, .36, .6), (4.8, -2.6, .36, 1.9)):
        bodies += (f" {{vec3 q=p-vec3({x},hill(vec2({x},{z}))+{sz * .35:.2f},{z}); q.xz=rot({a})*q.xz; q.xy=rot({a}*.5)*q.xy; float d=length(q*vec3(1.,.92,1.12))-{sz}; d=max(d,-(length(q-vec3(0,-.1,0))-{sz * .86:.3f}));"
                   f" d=max(d,-q.y-{sz * .5:.3f}); d=max(d,-box(q-vec3(0.,-.02,{sz}),vec3({sz * .62:.3f},{sz * .12:.3f},{sz}),.02)); d=max(d,-box(q-vec3(0.,-{sz * .4:.3f},{sz}),vec3({sz * .09:.3f},{sz * .4:.3f},{sz}),.02));"
                   f" d=min(d,max(abs(q.x)-{sz * .05:.3f},length(q)-{sz * 1.13:.3f})); d=max(d,-q.y-{sz * .5:.3f}); put(h,d*.7,9.);}}\n")
    notch = "".join(f" b=max(b,-(length(vec3(q.x-({side})*wd,q.y-{y},q.z*.5))-{z}));" for side, y, z in ((1, .82, .05), (1, 1.25, .035), (-1, 1.05, .045), (1, 1.7, .06), (-1, 1.95, .03), (1, 2.12, .03)))
    code = f"""
float hill(vec2 x){{ float d=length(x*vec2(1.,.8)); return -.075*d*d/(1.+.10*d)+.10*noise(vec3(x*.8,2.))*smoothstep(.3,1.5,d)+.05*noise(vec3(x*2.3,5.))+.025*abs(noise(vec3(x*5.,1.))); }}
void sw(inout vec2 h,vec3 p,float a,float b,float s){{ float o=length(p-vec3(0,s,0))-1.5*s; if(o>.3){{put(h,o,10.);return;}}
  p.xy=rot(a)*p.xy; p.yz=rot(b)*p.yz; p.xz=rot(a*4.)*p.xz; p/=s;
  float d=box(p-vec3(0,.5,0),vec3(.062+.012*noise(p*9.),.95,.014),.008); put(h,d*s*.7,8.);
  d=box(p-vec3(0,1.47,0),vec3(.27,.035,.04),.02); put(h,d*s*.8,10.); d=max(length(p.xz)-.036-.006*sin(p.y*70.),abs(p.y-1.66)-.19); d=min(d,length(p-vec3(0,1.88,0))-.06); put(h,d*s*.7,9.); }}
vec2 map(vec3 p){{
  vec2 h=vec2(1e3,0.);
  float g=(p.y-hill(p.xz))*.75; put(h,g,5.);
  {{ vec3 q=(p-{v3(top)})*{m3(lean)}; float o=length(q-vec3(0.,1.6,0.))-2.1; if(o>.3) put(h,o,14.); else {{
     float wd=.215+.03*sin(q.y*1.7+.6)+.05*smoothstep(1.2,.3,q.y)-.012*noise(vec3(q.y*7.,1.,2.)); float thick=.055*(1.-abs(q.x)/wd*.93);
     float b=max(max(abs(q.x)-wd,abs(q.z)-thick),max(q.y-2.42,-.5-q.y));
     b=max(b,-max(abs(q.x)-.048,.030-abs(q.z)))+.004*noise(q*13.);
{notch}
     put(h,b*.6,14.);
     float blood=max(max(abs(q.x)-.045,abs(q.z)-.037),max(q.y-2.36,-.2-q.y)); put(h,blood*.7,11.);
     vec3 e=q-vec3(0.,2.50,0.); e.y-=-.16*e.x*e.x*1.6+.03*sin(e.x*9.);
     float c=box(e,vec3(.66,.075-.03*abs(e.x),.095),.035)+.012*noise(q*12.); c=smin(c,ell(q-vec3(0.,2.50,0.),vec3(.25,.19,.15)),.06);
     c=max(c,-ell(q-vec3(0.,2.50,.15),vec3(.17,.10,.09))); put(h,c*.7,10.);
     put(h,length(q-vec3(0.,2.50,.04))-.105,15.);
     float gr=max(length(q.xz*vec2(1.,1.15))-.072-.012*fract((q.y*1.+.03*atan(q.z,q.x))/.075),abs(q.y-2.98)-.42); put(h,gr*.7,9.);
     float pm=smin(length(q-vec3(0.,3.45,0.))-.105,box(q-vec3(0,3.4,0),vec3(.09,.05,.09),.02),.05); put(h,pm*.8,10.);
     // threads of blood climbing from the ground into the steel
     for(int i=0;i<4;i++){{ float f=float(i); float y=q.y+.12*noise(vec3(q.y*2.,f,1.)); float R=.30+.95*pow(clamp(1.-y/(1.95-.22*f),0.,1.),1.7)+.05*sin(y*7.+f*2.);
        float a=atan(q.z,q.x)-(y*(1.7+.35*f)+f*1.75+.35*sin(y*4.+f)); a=mod(a+3.1416,6.2832)-3.1416;
        float len=length(q.xz); vec2 z=vec2(len-R,a*max(len,.1)); float t=.020+.030*pow(clamp(1.-y/1.6,0.,1.),2.)+.008*noise(vec3(y*11.,f,3.));
        float th=max(length(z)-t,max(y-(1.9-.22*f),-.4-y)); put(h,th*.42,11.); }} }} }}
  {{ float d=ell(p-vec3(.1,hill(p.xz)-.01,.05),vec3(1.05+.25*noise(vec3(p.xz*2.,1.)),.045,.72+.2*noise(vec3(p.xz*2.4,5.)))); put(h,d*.5,11.); }}
{swords}{bodies}
  {{ float d=1e3;
{puffs(r, 22, ((-24, -3), (-7, 7.5), (-27, -21)), 1.9, lambda t: .95 - .75 * t + .16 * math.sin(9 * t))}
{puffs(r, 22, ((5, 25), (-7, 7.0), (-27, -21)), 1.9, lambda t: .28 + .7 * t + .14 * math.sin(11 * t))}
{puffs(r, 16, ((-13, 13), (-5, -.4), (-19, -16)), 1.4)}
    {billow(1.7)} put(h,d,6.); }}
  return h; }}
"""
    cam = Camera((-.75, .62, 5.3), (.17, 1.70, 0), 2.75, .09)
    s = march(code, cam, (-.75, .62, .40), w, h, 11, step=.8, far=60, ao=.07)
    pal = {0: ["#0b090c"] * 4, 5: ["#150f13", "#2c2126", "#4c393b", "#7a5d56"], 6: ["#3d0f14", "#741a1c", "#ab2a26", "#d9503f"],
           8: ["#1b2023", "#3b4547", "#66726f", "#a3aca2"], 9: ["#120c0f", "#2b1b1d", "#4a302b", "#73503f"],
           10: ["#1e1512", "#443021", "#735636", "#ab8b57"], 11: ["#2e0308", "#6c0711", "#b80f1b", "#ea3a33"],
           14: ["#1c2629", "#435356", "#7f908e", "#d3dcd2"], 15: ["#b5a58a", "#d9ccb0", "#efe6d0", "#fffaf0"]}
    img = base(s, pal)
    k = s.k
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yy, xx = yy / h, xx / w
    sky = s.id == 0
    f = np.clip((yy - .15) * 1.7, 0, 1)[..., None]
    img[sky] = (rgb("#0b090c") * (1 - f) + rgb("#c23a2c") * f)[sky]
    img = dabs(s, img, "#5a1418", .5, sky * np.clip(yy * 2.4 - .15, 0, 1) * .7)
    img = dabs(s, img, "#e8694a", .20, sky * np.clip(yy * 2.4 - .7, 0, 1))
    cloud = s.id == 6
    img = over(img, "#0b090c", cloud * np.clip(.62 - yy * 1.55, 0, .85))
    img = over(img, "#ef6a4a", cloud * np.clip(yy * 1.6 - .55, 0, .55))
    fog = np.where(sky | cloud, 0, 1 - np.exp(-np.maximum(s.t - 6.5, 0) * .10))
    img = over(img, "#8a2622", fog * .8)
    fade = np.where(cloud, .75, np.clip(1 - fog * .7, .15, 1))
    img = dabs(s, img, "#a92a22", .16, (s.id == 5))
    # cold light along the edges that face away from the fire
    rim = np.clip((s.n[..., 0] - .35) * 1.6, 0, 1) * np.clip(1.15 - s.n[..., 2], 0, 1)
    img = over(img, "#5f8f92", rim * .55 * ((s.id == 8) | (s.id == 14) | (s.id == 9) | (s.id == 10)))
    # blood on the lower blade
    m = s.id == 14
    wet = np.clip((.95 + .45 * s.noise(22, 130) + .15 * s.noise(9, 40) - s.p[..., 1]) * 5, 0, 1) * m
    img = over(img, ramp(s.tones(rough=.03), ["#2a0308", "#5e0710", "#990d18", "#c8202a"]), wet * .9)
    spots = np.clip((s.noise(11) + .8 * s.noise(90) - 1.95) * 5, 0, 1) * ((s.id == 5) | m | (s.id == 8) | (s.id == 9))
    img = over(img, "#a00f19", spots * .8)

    lines = s.lines(.8, crease=.30, gap=.30)
    solid = ~(sky | cloud)
    img = ink(img, s, s.blacks(.10) * solid * np.where((s.id == 11) | m, .55, .95), fade)
    shade = np.clip((.42 - s.value) * 2.4, 0, 1)
    img = ink(img, s, s.ticks((shade * .7 + .12) * (s.id == 5), 1500, 22, 2.2), fade)
    img = ink(img, s, s.ticks(shade * ((s.id == 9) | (s.id == 10)), 300, 12, 1.8), fade)
    img = ink(img, s, s.ticks(.5 * m, 120, 16, 1.6, along=True), fade)
    img = ink(img, s, np.maximum(lines, s.restate(lines)), fade)
    # the eye in the guard
    ex, ey = cam.at(top + lean @ np.array([0, 2.50, .14]), w, h)
    d = np.hypot((xx * w - ex) / .95, yy * h - ey) / k
    eye = s.id == 15
    img = over(img, "#c1121c", np.clip(15.5 - d, 0, 1) * eye)
    img = ink(img, s, np.clip((np.abs(d - 15.5) < 1.6) * 1.0, 0, 1) * eye)
    img = ink(img, s, np.clip(4.2 - np.abs(xx * w - ex) / k + 0 * d, 0, 1) * (d < 14) * eye)
    img = np.clip(img + (np.exp(-(d / 60) ** 2) * .38)[..., None] * rgb("#ff2a1c"), 0, 1)
    wet = (s.id == 11) & (s.n[..., 1] > .45) & (s.noise(30) > .1)
    img = over(img, "#ff9a86", nd.gaussian_filter(wet.astype(np.float32), .8) * np.clip((s.light - .55) * 3, 0, 1) * .8)
    # drops torn upward, and ash
    drops = []
    for _ in range(80):
        a, z = r.uniform(-2.9, -.2), r.random() ** .7 * .34 * h
        x, y = .52 * w + math.cos(a) * z * 1.1, .80 * h + math.sin(a) * z
        ln = r.uniform(3, 17) * k
        drops.append(([(x, y), (x - ln * .12, y - ln * .5), (x - ln * .1, y - ln)], r.uniform(1.6, 6) * k))
    c = strokes((h, w), drops, .4)
    img = ink(img, s, np.clip(nd.gaussian_filter(c, 1.2 * k) * 1.6, 0, .8))
    img = over(img, "#c4141f", c)
    img = over(img, "#08070a", np.clip(yy - .70, 0, 1) * 1.6)
    img = over(img, "#f3b08a", snow(s, 170, 5) * .85)
    img = scrawl(img, s, "glug", .245, .44, 50, -14, 4.2)
    return scrawl(img, s, "glug", .70, .56, 38, 9, 3.6)


PICTURES = {"medicine-palm": medicine_palm, "murderous-blade": murderous_blade, "ki-rata": ki_rata}


def border(img):
    """An uneven white panel edge."""
    h, w = img.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    m = h * .013
    e = np.minimum(np.minimum(x - m * (1 + .25 * np.sin(y / h * 5)), w - m * (1 + .3 * np.sin(y / h * 4 + 2)) - x),
                   np.minimum(y - m * (1 + .25 * np.sin(x / w * 6 + 1)), h - m * (1.1 + .25 * np.sin(x / w * 5 + 3)) - y))
    img = over(img, "#0e0c0f", np.clip(1.5 + h * .0016 - e, 0, 1))
    return over(img, "#f7f5f1", np.clip(.5 - e, 0, 1))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("slugs", nargs="*")
    a.add_argument("--small", action="store_true", help="half size, for trying things out")
    a.add_argument("--out", default=SITE)
    a = a.parse_args()
    w, h = (800, 600) if a.small else (1600, 1200)
    for slug in a.slugs or PICTURES:
        img = border(PICTURES[slug](w, h))
        im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
        if not a.small:
            im = im.resize((1200, 900), Image.LANCZOS)
        im.save(os.path.join(a.out, slug + ".webp"), quality=86, method=6)


if __name__ == "__main__":
    main()
