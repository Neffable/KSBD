"""Draw the home-page hero: the Wheel of 777,777 universes turning around
Throne, the King's Road winding seven times out from the Tower, and the
burning rim shedding ash into the Void.

    python3 tools/hero/make_wheel.py > overrides/partials/hero-wheel.svg

Deterministic (fixed seed), so re-running gives the same file.
"""
import math
import random

R = random.Random(777777)
OUT = []
f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")


def pol(r, a):
    return r * math.cos(a), r * math.sin(a)


def add(s):
    OUT.append(s)


RIM = 540
add('<svg class="kx-wheel" viewBox="-600 -600 1200 1200" aria-hidden="true" focusable="false">')
add("<defs>"
    '<radialGradient id="kwCore" r=".5"><stop offset="0" stop-color="#ffe3a0"/>'
    '<stop offset=".25" stop-color="#e8a44a" stop-opacity=".9"/>'
    '<stop offset=".6" stop-color="#b8452c" stop-opacity=".35"/>'
    '<stop offset="1" stop-color="#6e2214" stop-opacity="0"/></radialGradient>'
    '<radialGradient id="kwBurn" r=".5"><stop offset=".86" stop-color="#e0644a" stop-opacity="0"/>'
    '<stop offset=".9" stop-color="#e0644a" stop-opacity=".28"/>'
    '<stop offset=".93" stop-color="#ffb46a" stop-opacity=".5"/>'
    '<stop offset=".97" stop-color="#9b3220" stop-opacity=".18"/>'
    '<stop offset="1" stop-color="#9b3220" stop-opacity="0"/></radialGradient>'
    "</defs>")

# Burning rim glow (does not turn)
add(f'<circle r="{RIM + 60}" fill="url(#kwBurn)"/>')

add('<g class="kx-wheel-turn">')
# Rim rings
add(f'<circle r="{RIM}" fill="none" stroke="#d4a84a" stroke-opacity=".55" stroke-width="3"/>')
add(f'<circle r="{RIM - 14}" fill="none" stroke="#d4a84a" stroke-opacity=".3" stroke-width="1"/>')
# Rim ticks: 7 groups
ticks = []
for i in range(7 * 24):
    a = i / (7 * 24) * math.tau
    long = i % 24 == 0
    r0 = RIM - (34 if long else 14)
    x0, y0 = pol(r0, a)
    x1, y1 = pol(RIM, a)
    ticks.append(f"M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}")
add(f'<path d="{"".join(ticks)}" stroke="#d4a84a" stroke-opacity=".45" stroke-width="1.2"/>')

# Spokes: 7 great spokes, each branching twice towards the rim
sp = []
for k in range(7):
    a = k / 7 * math.tau - math.pi / 2
    x0, y0 = pol(70, a)
    x1, y1 = pol(RIM - 14, a)
    sp.append(f"M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}")
    for side in (-1, 1):
        for r0, spread, r1 in ((220, 0.16, RIM - 14), (360, 0.07, RIM - 14)):
            bx, by = pol(r0, a)
            ex, ey = pol(r1, a + side * spread)
            sp.append(f"M{f(bx)} {f(by)}L{f(ex)} {f(ey)}")
add(f'<path d="{"".join(sp)}" stroke="#d4a84a" stroke-opacity=".42" stroke-width="1.5" fill="none"/>')
# Minor spokes
mn = []
for k in range(49):
    if k % 7 == 0:
        continue
    a = k / 49 * math.tau - math.pi / 2
    x0, y0 = pol(150, a)
    x1, y1 = pol(RIM - 14, a)
    mn.append(f"M{f(x0)} {f(y0)}L{f(x1)} {f(y1)}")
add(f'<path d="{"".join(mn)}" stroke="#ece4d4" stroke-opacity=".08" stroke-width="1" fill="none"/>')

# Orbits of universes
for r, op in ((190, .14), (280, .12), (380, .1), (470, .1)):
    add(f'<circle r="{r}" fill="none" stroke="#ece4d4" stroke-opacity="{op}" stroke-width="1" stroke-dasharray="2 7"/>')
dots = {}
for _ in range(520):
    r = R.uniform(160, RIM - 22)
    a = R.uniform(0, math.tau)
    x, y = pol(r, a)
    s = R.choice((0.9, 1.2, 1.6, 2.2)) if R.random() > .06 else 3.4
    col = R.choices(("#ece4d4", "#d4a84a", "#e0644a"), (6, 3, 1))[0]
    o = R.choice((".35", ".55", ".8"))
    dots.setdefault((col, o), []).append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{s}"/>')
for (col, o), cs in dots.items():
    add(f'<g fill="{col}" fill-opacity="{o}">{"".join(cs)}</g>')

# The King's Road: winds seven times out from the Tower to the rim
pts = []
turns, r0, r1 = 7, 46, RIM - 30
n = turns * 96
for i in range(n + 1):
    t = i / n
    a = t * turns * math.tau
    r = r0 + (r1 - r0) * t
    pts.append(pol(r, a))
d = "M" + " ".join(f"{f(x)} {f(y)}" for x, y in pts)
add(f'<path d="{d}" fill="none" stroke="#e8a44a" stroke-opacity=".38" stroke-width="1.8" stroke-dasharray="10 6"/>')
add("</g>")

# Throne at the hub: seven rings of the city round the Tower (counter-turning)
add('<g class="kx-wheel-hub">')
add('<circle r="150" fill="url(#kwCore)"/>')
for i in range(7):
    r = 118 - i * 13
    add(f'<circle r="{r}" fill="none" stroke="#e0644a" stroke-opacity="{f(.25 + i * .08)}" '
        f'stroke-width="{f(1 + i * .25)}"/>')
add('<circle r="22" fill="#ffe3a0" fill-opacity=".9"/>')
add('<circle r="10" fill="#fff6e0"/>')
add("</g>")
add("</svg>")
print("\n".join(OUT))
