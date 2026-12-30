"""Small drawing helpers for the tree pictures (hooks/tree_shapes.py and hooks/tree_figures.py).

Not a MkDocs hook. Each helper returns a piece of SVG as text.
"""
import math

ROMAN = ["", "I", "II", "III", "IV", "V"]
GOLD, INK = "#e6bb58", "#0f1311"


def n(v):
    return ("%.1f" % v).rstrip("0").rstrip(".") if isinstance(v, float) else str(v)


def d(*a):
    return " ".join(n(float(v)) if not isinstance(v, str) else v for v in a)


def text(x, y, s, size, fill="#f4e4c0", anchor="middle", serif=True, halo=INK, weight=700, extra=""):
    font = "Cinzel, Georgia, serif" if serif else "Inter, system-ui, sans-serif"
    out = f' paint-order="stroke" stroke="{halo}" stroke-width="4" stroke-linejoin="round"' if halo else ""
    return (f'<text x="{n(float(x))}" y="{n(float(y))}" text-anchor="{anchor}" fill="{fill}"{out} '
            f'style="font:{weight} {size}px {font}"{extra}>{s}</text>')


def rect(x, y, w, h, fill, more=""):
    return f'<rect x="{n(float(x))}" y="{n(float(y))}" width="{n(float(w))}" height="{n(float(h))}" fill="{fill}"{more}/>'


def circle(x, y, r, fill="none", more=""):
    return f'<circle cx="{n(float(x))}" cy="{n(float(y))}" r="{n(float(r))}" fill="{fill}"{more}/>'


def path(d, stroke="none", width=1, fill="none", more=""):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"{more}/>'


def rolls(seed):
    """The same run of numbers from 0 to 1 every time, for scattering things."""
    while True:
        seed = seed * 16807 % 2147483647
        yield seed / 2147483647


def polygon(points, stroke="none", width=1, fill="none", more="", close=True):
    return path("M" + " L".join(d(x, y) for x, y in points) + (" Z" if close else ""), stroke, width, fill, more)


def moved(svg, x, y, turn=0, size=1):
    return f'<g transform="translate({d(x, y)}) rotate({n(float(turn))}) scale({round(size, 3)})">{svg}</g>'


def gradient(key, stops, radial=False, more=""):
    body = "".join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{a[0]}"' if a else "") + "/>" for o, c, *a in stops)
    kind = "radialGradient" if radial else "linearGradient"
    more = more or ("" if radial else 'x1="0" y1="0" x2="0" y2="1"')
    return f'<defs><{kind} id="{key}" {more}>{body}</{kind}></defs>'
