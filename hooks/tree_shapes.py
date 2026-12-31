"""Trees drawn in a shape that fits their art: a page cut in two, rings, a road, a web, a circle, currents, a point, a moon, a
snowflake, an angel, a fire, a wall, a heart, three chains, a bow, a road like an 8, an oak, a spiral, six swings of a sword, a rain of swords, a staircase, open hands, a shard, a plant and an eye within an eye.

Not a MkDocs hook: hooks/creator_data.py, hooks/style_pages.py and
tools/tree-diagrams/make.py load it, so the character builder and the rules
pages draw the same picture. Only the drawing is special. Nodes, needs and
Tiers all come from docs/rules/styles.md, as for every other tree.

layouts(tree) returns (wide, tall): two layouts of the same tree, one for a wide
space and one for a phone, a laptop or a narrow column. Trees without a shape
get (tree_layout.layout(tree), None). A shaped layout has the same parts as
tree_layout's (w, h, boxes, chips, edges; rows and heads are empty), and

    "look":  the colours of its boxes and lines (LOOKS)
    "disc":  True when the nodes are circles; "names" is False if they're too
             small to hold a name, and show their Tier instead
    "art":   SVG drawn under the lines, "over": SVG drawn over them
    "marks": [[node, x, y]], lights that are lit when the node is learned
    "wedges": {node: [SVG path, size of its name, its lines, colour]} when the nodes are pieces of
             the picture and not boxes; its boxes then only say where the words go.
             Two more items are SVG drawn under that piece, such as a cartridge (or "" for a plain piece), and SVG drawn
             over it. One more is how far its name leans, in degrees (Sword Law)
    "inside": the nodes drawn dark, inside the cut (the Art of Cutting only)
    "min":   the smallest scale at which the wide layout can still be read

The cut page, the rings, the road, the web, the circle, the currents, the point, the moon,
the snowflake, the angel, the fire, the wall, the heart, the chains, the bow, the 8, the spiral, the swings, the rain, the oak, the staircase, the hands, the shard, the plant and the eyes have their places written out by hand here. A new or renamed node in one of those needs a place in that tree's table below. In
the others, places come from hooks/tree_places.json, which
tools/tree-diagrams/make.py brings up to date by itself. Either way, a tree with a
node that has no place gets a warning (which stops the strict build) and falls back
to the ordinary layout.
"""
import functools
import hashlib
import importlib.util
import json
import logging
import math
import os
import re
import textwrap

# ac: what's learned. ob, ot: a learned box and its text. pb, pl, ft: any other
# box, its border and its text. ln: lines.
LOOKS = {
    # ib, it: a box inside the cut
    "slash": {"ac": "#ffc94d", "ob": "#ffc94d", "ot": "#2a0608", "pb": "#fff6e2", "pl": "#2a0608", "ft": "#2a0608", "ln": "#ffe2b0", "ib": "#1a0506", "it": "#ffffff"},
    "rings": {"ac": "#f0a83a", "ob": "#7d4a12", "ot": "#fff7e6", "pb": "#241b14", "pl": "#8a7350", "ft": "#f3e6cf", "ln": "#b99a66"},
    "road": {"ac": "#ffcf73", "ob": "#5a4014", "ot": "#fff3d6", "pb": "#171b18", "pl": "#6f8073", "ft": "#f0e8d8", "ln": "#c9c4a4"},
}

# A box's width, the size of its name and chips, and their line heights (as in creator.css)
WIDE = {"w": 126, "font": 12, "name": 14, "label": 11, "cfont": 9.4, "chip": 12, "pad": 6}
TALL = {"w": 112, "font": 10.4, "name": 12.5, "label": 10, "cfont": 8.6, "chip": 11, "pad": 5}
# How wide the app's font is in bold, for each letter at size 1, to break names where the browser will
_WIDTHS = {c: w for w, cs in {
    .24: " \u00a0", .28: "ijlI", .34: "',·’", .37: "t", .4: "fr", .44: "1", .46: "-", .56: "sL", .58: "ackxzFJ7", .6: "evyE", .62: "hnou25",
    .64: "bdgpqP369", .66: "BRSTZ8", .68: "04+", .72: "DK", .74: "ACHUVXY", .76: "GN", .78: "OQ★", .86: "w", .92: "m", .94: "M", 1.04: "W"}.items() for c in cs}



def _sibling(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(os.path.dirname(os.path.abspath(__file__)), name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_plain, _ink, figures = _sibling("tree_layout"), _sibling("tree_ink"), _sibling("tree_figures")
PLACES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tree_places.json")
ROMAN, GOLD, INK = _ink.ROMAN, _ink.GOLD, _ink.INK
_n, _d, _text, _rect, _circle, _path = _ink.n, _ink.d, _ink.text, _ink.rect, _ink.circle, _ink.path


def _wrap(s, size, room):
    """Break s into lines no wider than room."""
    out = []
    for word in re.findall(r" ?[^ -]+-?| ?-", s):  # a browser may also break after a hyphen
        line, word = out[-1] + word if out else word, word.strip(" ")
        if out and sum(_WIDTHS.get(c, .9) for c in line) * size <= room:
            out[-1] = line
        else:
            out.append(word)
    return out


class _Line:
    """A path, kept both as SVG and as points close together, to see what it runs behind."""

    def __init__(self, x, y):
        self.pts, self.d = [(x, y)], "M" + _d(x, y)

    def to(self, x, y):
        a, b = self.pts[-1]
        n = max(1, int(math.hypot(x - a, y - b) / 6))
        self.pts += [(a + (x - a) * i / n, b + (y - b) * i / n) for i in range(1, n + 1)]
        self.d += " L" + _d(x, y)
        return self

    def curve(self, x1, y1, x2, y2, x, y):
        a, b = self.pts[-1]
        n = max(6, int(math.hypot(x - a, y - b) / 6))
        for i in range(1, n + 1):
            t = i / n
            u = 1 - t
            self.pts.append((u * u * u * a + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
                             u * u * u * b + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y))
        self.d += " C" + _d(x1, y1, x2, y2, x, y)
        return self

    def length(self):
        return sum(math.dist(p, q) for p, q in zip(self.pts, self.pts[1:]))


def _clearest(lines, a, b, boxes):
    """The first line, or else the shortest, that doesn't run behind another node: a line
    going in at one side of a box and out at the other would look like a link to it."""
    others = [(q["x"], q["y"], q["x"] + q["w"], q["y"] + q["h"]) for k, q in boxes.items() if k not in (a, b)]
    best, fewest = None, 99
    for ln in lines[:1] + sorted(lines[1:], key=_Line.length):
        hit = sum(any(x0 < x < x1 and y0 < y < y1 for x, y in ln.pts) for x0, y0, x1, y1 in others)
        if hit < fewest:
            best, fewest = ln, hit
        if not hit:
            break
    return best


# ------------------------------------------------------------ what every shape shares

def _nodes(t):
    """Every node by its key, with the Form as "root" and the capstone as "cap"."""
    out = {"root": {"name": t["form"]["name"], "tier": 0, "needs": []}}
    out.update((n["name"], n) for n in t["nodes"])
    out["cap"] = dict(t["capstone"], tier=5, needs=[])
    return out


def _links(t, host):
    """[from, to, either-or, gold], as tree_layout draws them."""
    seen = {}
    for n in t["nodes"]:
        if n["name"] in host:
            continue
        for group in n["needs"]:
            for a in group:
                src = host.get(a["n"], a["n"])
                if not a["t"] and src != n["name"]:
                    k = (src, n["name"])
                    seen[k] = seen.get(k, True) and len(group) > 1
    out = [(a, b, dot, False) for (a, b), dot in seen.items()]
    return out + [(host.get(b["keystone"], b["keystone"]), "cap", False, True) for b in t["branches"] if b["keystone"]]


def _boxes(t, at, size, host):
    """Boxes centred on the places in at, as tall as their words, and their upgrade chips."""
    nodes, boxes, chips = _nodes(t), {}, {}
    for key, (x, y) in at.items():
        n = nodes[key]
        label = {"root": "Form", "cap": "Capstone"}.get(key) or ("Keystone" if n.get("keystone") else n["clan"] if n.get("ring") else "")
        cross = any(a["t"] for g in n["needs"] for a in g)
        w = size.get("widths", {}).get(key, size["w"])
        lines = _wrap(n["name"] + ("\u00a0★" if cross else ""), size["font"] + (1.5 if key in ("root", "cap") else 0), w - 9)
        mine = [(c, _wrap("+ %s\u00a0·\u00a0%s" % (c, ROMAN[nodes[c]["tier"]]), size["cfont"], w - 13)) for c in host if host[c] == key]
        name_h = size["name"] + (2 if key in ("root", "cap") else 0)
        head = size["pad"] + (size["label"] if label else 0) + name_h * len(lines)
        h = head + sum(size["chip"] * len(ls) + 5 for _, ls in mine) + size["pad"]
        b = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": " or ".join(n.get("weapon") or []),
             "x": x - w / 2, "y": y - h / 2, "w": w, "h": h, "chips": [c for c, _ in mine]}
        boxes[key] = b
        cy = b["y"] + head + 2
        for c, ls in mine:
            chips[c] = {"x": b["x"] + 5, "y": cy, "w": b["w"] - 10, "h": size["chip"] * len(ls) + 3, "host": key, "lines": ls}
            cy += size["chip"] * len(ls) + 5
    return boxes, chips


def _result(name, w, h, boxes, chips, edges, art, over="", look=None, **more):
    return dict({"w": w, "h": h, "boxes": boxes, "chips": chips, "edges": edges, "rows": [], "heads": [], "shape": name,
                 "look": look or LOOKS[name], "disc": False, "names": True, "marks": [], "min": 0.7, "art": art, "over": over}, **more)


def _edges(links, line):
    return [{"from": a, "to": b, "dotted": dot, "gold": gold, "d": line(a, b).d} for a, b, dot, gold in links]


def _down(at, boxes, a, b, w, side, gap, drop, foot=0):
    """Ways to get from the bottom of a to the top of b: straight on, or down a gap between columns."""
    (x, y), (u, v) = at[a], at[b]
    top, end = y + boxes[a]["h"] / 2, v - boxes[b]["h"] / 2
    out = []
    for g in sorted({round(p[0] + s * (side / 2 + gap)) for p in at.values() for s in (-1, 1)}):
        if 2 < g < w - 2:
            s1, s2 = top + drop, end - drop - foot
            if s2 - drop > s1 + drop:
                out.append(_Line(x, top).curve(x, s1, g, s1 - 4, g, s1 + drop).to(g, s2 - drop).curve(g, s2 + 4, u, s2, u, end))
    return out


# ------------------------------------------------------------ The Art of Cutting: the page, cut in two

# Everything stands on a grid that leans as the cut does. Each place is [column, y]: how far across from the
# middle of the cut, so a column, the sides of its boxes and the lines beside it all run along the cut.
# Division is on the left, Severance on the right (the mirror image), and Imperceptible Step inside the cut.
def _cut_columns(cols, rows, spots):
    return {k: (cols[c] if isinstance(c, str) else c, rows[r]) for k, (c, r) in spots.items()}


CUT_WIDE = _cut_columns({"L3": -458, "L2": -312, "L1": -166, "M": 0, "R1": 166, "R2": 312, "R3": 458},
                        {"1": 190, "1b": 274, "2": 384, "2b": 494, "3": 614, "3b": 712, "4": 836}, {
    "Clean Line": ("L2", "1"), "Blade at Rest": ("L1", "1"), "Ryam's Lesson": ("L3", "2"), "All or Nothing": ("L2", "2"), "Return to the Scabbard": ("L1", "2"), "Through the Guard": ("L2", "2b"),
    "Ahead of the Blade": ("L3", "3"), "Divide the Many": ("L2", "3"), "Cut Before the Bow": ("L1", "3"), "Meti's Infinite Edge": ("L2", "4"),
    "Half-Step": ("M", "1"), "Unhurried Feet": ("M", "1b"), "Afterimage": ("M", "2"), "Sever the Distance": ("M", "2b"), "The Life Cut": ("M", "3"), "Between Moments": ("M", "3b"), "Imperceptible": ("M", "4"),
    "Find the Seam": ("R1", "1"), "Cut the Thread": ("R2", "1"), "Draw the Line": (239, "2"), "Sever Reach": ("R2", "2b"), "Cut Between Moments": ("R1", "3"), "Cut the Tendon": ("R2", "3"), "Cut the Word": ("R3", "3"),
    "One Step, One Cut": ("R1", "3b"), "Cut the Spell": ("R3", "3b"), "Sever Fate": ("R2", "4")})
CUT_TALL = _cut_columns({"L2": -137, "L1": -72, "M": 0, "R1": 72, "R2": 137},
                        {"1": 146, "1b": 216, "2": 304, "2b": 392, "3": 486, "3b": 564, "3c": 634, "4": 722}, {
    "Clean Line": ("L2", "1"), "Blade at Rest": ("L1", "1"), "Ryam's Lesson": ("L2", "2"), "Return to the Scabbard": ("L1", "2"), "All or Nothing": ("L2", "2b"), "Through the Guard": ("L1", "2b"),
    "Divide the Many": ("L2", "3"), "Ahead of the Blade": ("L1", "3"), "Cut Before the Bow": ("L1", "3b"), "Meti's Infinite Edge": (-104, "4"),
    "Half-Step": ("M", "1"), "Unhurried Feet": ("M", "1b"), "Afterimage": ("M", "2"), "Sever the Distance": ("M", "2b"), "The Life Cut": ("M", "3"), "Between Moments": ("M", "3b"), "Imperceptible": ("M", "4"),
    "Find the Seam": ("R1", "1"), "Cut the Thread": ("R2", "1"), "Draw the Line": ("R1", "2"), "Sever Reach": ("R1", "2b"), "Cut Between Moments": ("R1", "3"), "Cut the Word": ("R2", "3"),
    "Cut the Tendon": ("R1", "3b"), "Cut the Spell": ("R2", "3b"), "One Step, One Cut": ("R1", "3c"), "Sever Fate": (104, "4")})
# Lines are straight. One that has to pass a box goes down the lane beside it: (lane, from y, to y).
# No two lines cross: a new link should keep it so.
CUT_LANES_WIDE = {
    ("Clean Line", "Through the Guard"): (-385, 336, 430), ("Clean Line", "Divide the Many"): (-239, 336, 560), ("Blade at Rest", "Cut Before the Bow"): (-93, 280, 560),
    ("Through the Guard", "Meti's Infinite Edge"): (-385, 566, 740),
    ("root", "Unhurried Feet"): (62, 150, 228), ("Half-Step", "Afterimage"): (-57, 252, 312), ("Half-Step", "Sever the Distance"): (-68, 240, 440), ("Sever the Distance", "Between Moments"): (-62, 550, 664),
    ("Between Moments", "Imperceptible"): (-68, 750, 776), ("Afterimage", "The Life Cut"): (57, 460, 564), ("Afterimage", "Between Moments"): (68, 452, 664), ("Afterimage", "Imperceptible"): (68, 452, 776), ("Afterimage", "Cut Between Moments"): (93, 444, 546),
    ("Find the Seam", "Sever Reach"): (166, 210, 430), ("Cut the Thread", "Cut the Word"): (458, 300, 570),
    ("Sever Reach", "One Step, One Cut"): (239, 560, 660), ("Cut the Word", "Sever Fate"): (385, 664, 770)}
CUT_LANES_TALL = {
    ("Clean Line", "All or Nothing"): (-104.5, 268, 342), ("Clean Line", "Through the Guard"): (-104.5, 268, 342), ("Clean Line", "Divide the Many"): (-104.5, 268, 436),
    ("Blade at Rest", "Cut Before the Bow"): (-40, 186, 530), ("Through the Guard", "Meti's Infinite Edge"): (-104.5, 452, 670),
    ("root", "Unhurried Feet"): (33, 104, 182), ("Half-Step", "Afterimage"): (-32, 190, 254), ("Half-Step", "Sever the Distance"): (-36, 182, 356), ("Sever the Distance", "Between Moments"): (-34, 430, 526),
    ("Between Moments", "Imperceptible"): (-36, 594, 676), ("Afterimage", "The Life Cut"): (32, 362, 446), ("Afterimage", "Between Moments"): (36, 358, 526), ("Afterimage", "Imperceptible"): (36, 358, 676), ("Afterimage", "Cut Between Moments"): (41, 354, 440),
    ("Find the Seam", "Sever Reach"): (40, 180, 350), ("Cut the Thread", "Sever Reach"): (104.5, 262, 350),
    ("Sever Reach", "Cut the Tendon"): (104.5, 452, 526), ("Sever Reach", "One Step, One Cut"): (104.5, 452, 600), ("Cut the Tendon", "Sever Fate"): (40, 598, 662), ("Cut the Word", "Sever Fate"): (169, 520, 640)}


def _slash(t, tall, host):
    inside = [n["name"] for n in t["nodes"] if n["branch"] == 1 or n["branch"] == "Imperceptible Step"]
    if tall:
        w, h, x0, y0, lean, half = 366, 896, 199, 52, .055, 42
        size = dict(TALL, w=57, font=9.2, cfont=7.6, chip=10, widths={"root": 78, "cap": 92, "Meti's Infinite Edge": 71, "Imperceptible": 74, "Sever Fate": 62, "Afterimage": 58})
        places, lanes = dict(CUT_TALL, root=(0, 52), cap=(0, 832)), CUT_LANES_TALL
    else:
        w, h, x0, y0, lean, half = 1120, 1050, 642, 74, math.tan(math.radians(9)), 84  # the boxes lean 9 degrees too
        size = dict(WIDE, widths=dict({k: 102 for k in inside}, **{"root": 146, "cap": 178, "Imperceptible": 122, "Draw the Line": 102}))
        places, lanes = dict(CUT_WIDE, root=(0, 74), cap=(0, 966)), CUT_LANES_WIDE

    def mid(y):  # the middle of the cut
        return x0 - lean * (y - y0)

    def gape(y):  # and half its width
        return half * math.sin(math.pi * max(0, min(1, (y + h * .035) / (h * 1.035)))) ** .5

    at = {k: (mid(y) + x, y) for k, (x, y) in places.items()}
    boxes, chips = _boxes(t, at, size, host)

    ys = [-40 + (h + 80) * (1 - math.cos(math.pi * i / 90)) / 2 for i in range(91)]
    left, right = [(mid(y) - gape(y), y) for y in ys], [(mid(y) + gape(y), y) for y in ys]

    def run(pts):
        return "L".join(_d(*p) for p in pts)
    u = "cut" if tall else "cuw"  # ids: both pictures can be on one page
    halves = {"l": f"M-20 -40L{run(left)}L-20 {h + 40}Z", "r": f"M{w + 20} -40L{run(right)}L{w + 20} {h + 40}Z"}
    art = (f'<defs><linearGradient id="{u}a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b3221d"/><stop offset=".5" stop-color="#9c1a18"/><stop offset="1" stop-color="#6d0f12"/></linearGradient>'
           + "".join(f'<clipPath id="{u}{s}"><path d="{d}"/></clipPath>' for s, d in halves.items()) + "</defs>") + _rect(0, 0, w, h, "#fffdf4")
    # a black sun printed on the page: its two halves no longer meet
    cx, cy, r, slip = (183, 420, 160, 33) if tall else (570, 520, 385, 62)
    rays = ""
    for i in range(64):
        a, q = i * math.tau / 64, r * (1.38 if i % 2 else 1.2)
        rays += "M" + run([(cx + r * 1.05 * math.cos(a - .02), cy + r * 1.05 * math.sin(a - .02)), (cx + q * math.cos(a), cy + q * math.sin(a)), (cx + r * 1.05 * math.cos(a + .02), cy + r * 1.05 * math.sin(a + .02))]) + "Z"
    roll = _ink.rolls(12)
    for s, dy in (("l", slip), ("r", -slip)):
        grain = "".join(f"M{_d(w * next(roll), h * next(roll))}v{_n(h * (.05 + .2 * next(roll)))}" for _ in range(70))
        art += (f'<g clip-path="url(#{u}{s})">' + _rect(0, 0, w, h, f"url(#{u}a)") + _path(grain, "#3d0608", .7 if tall else 1.4, more=' opacity=".3"')
                + f'<g transform="translate({lean * -dy:.0f} {dy})">' + _circle(cx, cy, r, "#2a0608", ' opacity=".6"') + _path(rays, fill="#2a0608", more=' opacity=".45"') + "</g></g>")
    # light from the cut, over its edges
    for side in (left, right):
        d = "M" + run(side)
        for k, o in ((30, .07), (20, .09), (11, .13)):
            art += _path(d, "#fff3c8", k * (.45 if tall else 1.3), more=f' opacity="{o}"')
        art += _path(d, "#2a0608", 2 if tall else 4)
    over = ""
    for y, roman in zip((104, 254, 440, 674, 780) if tall else (142, 326, 556, 776, 904), ROMAN[1:]):
        art += _path(f"M{24 if tall else 36} {y}H{_n(mid(y) - gape(y) - 3)}M{_n(mid(y) + gape(y) + 3)} {y}H{w}", "#ffd9a0", .9 if tall else 1.6, more=' stroke-dasharray="2 5" opacity=".55"')
        over += _text(12 if tall else 18, y + (4 if tall else 7), roman, 12 if tall else 21, "#ffd9a0", halo="")

    def line(a, b):
        (x, _), (u, _) = places[a], places[b]
        top, end = at[a][1] + boxes[a]["h"] / 2, at[b][1] - boxes[b]["h"] / 2
        lane = lanes.get((a, b))
        to, frm = (lane[0],) * 2 if lane else (u, x)
        room = 70 if tall else 100

        def port(k, x, to):  # a line leaves and arrives a little to the side it comes from
            return x + max(-1, min(1, (to - x) / room)) * boxes[k]["w"] * .42
        pts = [(port(a, x, to), top)] + ([(lane[0], lane[1]), (lane[0], lane[2])] if lane else []) + [(port(b, u, frm), end)]
        ln = _Line(mid(pts[0][1]) + pts[0][0], pts[0][1])
        for p, q in pts[1:]:
            ln.to(mid(q) + p, q)
        return ln

    # Ahead of the Blade needs Clean Line too, but Through the Guard, which it also needs, says so already
    edges = _edges([e for e in _links(t, host) if e[:2] != ("Clean Line", "Ahead of the Blade")], line)
    art += _path(compact(" ".join(e["d"] for e in edges)), "#3d0608", 3.4 if tall else 5.4)  # so that lines show on the page and in the cut
    cream, soft = "#ffe9c4", "#ffd1b0"

    def say(x, y, name, theme, big, small, c=cream, c2=soft, halo=""):
        out = ""
        for ln in name:
            out += _text(x, y, ln, big, c, halo=halo)
            y += big * 1.08
        return out + _text(x, y - big * 1.08 + small * 1.4, theme, small, c2, serif=False, halo=halo, weight=600)

    def key(x, y, long, size):  # what a dashed line means, under the title
        d = f"M{x} {y}h{long}"
        return (_path(d, "#3d0608", 3.4 if tall else 5.4) + _path(d, LOOKS["slash"]["ln"], 1.3 if tall else 1.8, more=' stroke-dasharray="5 4"')
                + f'<text x="{x + long + size * .6:.0f}" y="{y + size * .35:.1f}" font-size="{size}" font-weight="600" fill="{cream}">Dashed: any one is enough</text>')
    if tall:
        over += say(66, 60, ["Division"], "hurts them", 13, 9.4) + say(318, 60, ["Severance"], "stops them", 13, 9.4)
        over += say(mid(634), 626, ["Imperceptible", "Step"], "avoids them", 8.2, 8.2, "#1a0506", "#7a1414", "#fffdf4")
        over += _text(119, 25, "Start", 11, cream, halo="") + _path("M137 21.5h12m-4 -3.5l4 3.5l-4 3.5", cream, 1.6)
        over += _text(48, 838, "The Art", 17, cream, halo="") + _text(268, 838, "of Cutting", 17, cream, halo="") + key(212, 872, 22, 8.8)
    else:
        over += say(mid(94) - 372, 90, ["Division"], "hurts them", 30, 14) + say(mid(94) + 372, 90, ["Severance"], "stops them", 30, 14)
        over += say(mid(772), 760, ["Imperceptible", "Step"], "avoids them", 14, 11.5, "#1a0506", "#7a1414", "#fffdf4")
        over += _text(488, 62, "Start", 21, cream, halo="") + _path("M522 55h26m-9 -7l9 7l-9 7", cream, 3)
        over += _text(mid(985) - 292, 985, "The Art", 50, cream, halo="") + _text(mid(985) + 292, 985, "of Cutting", 50, cream, halo="") + key(690, 1020, 44, 14)
    look = dict(LOOKS["slash"], **({"fs": "9.6px"} if tall else {}))
    return _result("slash", w, h, boxes, chips, edges, art, over, look, inside=inside)


# ------------------------------------------------------------ Pankrash: rings around a still centre

# Every ring's nodes, clockwise from the angle its first one is centred on (0 is right, 90 is
# down), and how each name is broken. There are no lines: any two nodes of a ring open the next.
RINGS = [
    (-90, {"Planted Feet": "Planted|Feet", "Round and Back": "Round|and Back", "Drag Them In": "Drag|Them In", "Pankration Hold": "Pankration|Hold",
           "Come and Try": "Come|and Try", "No Form at All": "No Form|at All"}),
    (-90, {"Dedicated to Foolishness": "Dedicated to|Foolishness", "Into the Next One": "Into the|Next One", "Empty the Hand": "Empty|the Hand",
           "False Opening": "False|Opening", "Heavier Than It Looks": "Heavier|Than|It Looks"}),
    (-45, {"Borrowed Strength": "Borrowed|Strength", "Caught Mid-Swing": "Caught|Mid-Swing", "Meant for Them": "Meant|for Them", "Take Root": "Take|Root"}),
    (-90, {"The Unmoved": "The|Unmoved", "Everything Comes Round": "Everything|Comes|Round", "Nothing Is Too Big": "Nothing Is|Too Big"})]
OUTSIDE = ("Lam Tavern Stance", "Arrows Too")
RING_NODES = [k for _, ns in RINGS for k in ns] + list(OUTSIDE)


def _roomiest(lines, size, r1, r0, m, step):
    """The spot in a wedge (radius, angle), near its middle, where the name keeps furthest from the edges."""
    best = None
    for i in range(-12, 13):
        for j in range(-4, 5):
            a, r = m + step * i / 40, (r1 + r0) / 2 + (r1 - r0) * j / 24
            x, y, room = r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 99
            for k, ln in enumerate(lines):
                half, mid = sum(_WIDTHS.get(c, .9) for c in ln) * size / 2, y + (k - (len(lines) - 1) / 2) * size * 1.16
                for px in (x - half, x, x + half):
                    for py in (mid - size * .4, mid + size * .4):
                        d = math.hypot(px, py)
                        side = abs((math.degrees(math.atan2(py, px)) - m + 180) % 360 - 180)
                        room = min(room, r1 - d, d - r0, d * math.radians(step / 2 - side))
            score = min(room, size * .45) - abs(i) * size * .004 - abs(j) * size * .004
            if best is None or score > best[0]:
                best = (score, r, a, room)
    return best[1], best[2]


def _rings(t, tall, host):
    w, h, cx, cy = (366, 520, 183, 236) if tall else (860, 1016, 430, 480)
    # each ring's outer and inner edge, the size of its names and its colour
    bands = ([(178, 137, 9.6), (134.5, 97.5, 8.2), (95, 61.5, 8), (59, 26.5, 6.5)] if tall else
             [(400, 305, 19.5), (299, 217, 16), (211, 138, 15), (132, 57, 12.2)])
    fills, core, gap = ("#2f2419", "#3b2c1b", "#49361e", "#5d4420"), (24, 6) if tall else (52, 12.6), 1.2 if tall else 3
    nodes, boxes, wedges, over = _nodes(t), {}, {}, ""

    def polar(r, a):
        return cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))

    def put(key, x, y, lines, size, d, fill, label=""):
        n = nodes[key]
        bw, bh = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size + 4, size * 1.16 * len(lines) + 2
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - bw / 2, "y": y - bh / 2, "w": bw, "h": bh, "chips": []}
        wedges[key] = [d, size, lines, fill]

    def pill(x, y, pw, ph):
        r = ph / 2
        return (f"M{x - pw / 2 + r:.1f} {y - r:.1f}H{x + pw / 2 - r:.1f}A{r:.1f} {r:.1f} 0 0 1 {x + pw / 2 - r:.1f} {y + r:.1f}H{x - pw / 2 + r:.1f}"
                f"A{r:.1f} {r:.1f} 0 0 1 {x - pw / 2 + r:.1f} {y - r:.1f}Z")

    big, small = (12, 8.5) if tall else (19, 13)
    fy = 24 if tall else 36
    put("root", cx, fy, [nodes["root"]["name"]], big, pill(cx, fy, 118 if tall else 210, 26 if tall else 42), "#2f2419", "Form")
    for (first, names), (r1, r0, size), fill, roman in zip(RINGS, bands, fills, ROMAN[1:]):
        step = 360 / len(names)
        for i, (key, broken) in enumerate(names.items()):
            m = first + i * step
            g1, g0 = math.degrees(gap / r1), math.degrees(gap / r0)
            pts = [polar(r1, m - step / 2 + g1), polar(r1, m + step / 2 - g1), polar(r0, m + step / 2 - g0), polar(r0, m - step / 2 + g0)]
            d = "M%.1f %.1fA%g %g 0 0 1 %.1f %.1fL%.1f %.1fA%g %g 0 0 0 %.1f %.1fZ" % (*pts[0], r1, r1, *pts[1], *pts[2], r0, r0, *pts[3])
            put(key, *polar(*_roomiest(broken.split("|"), size, r1, r0, m, step)), broken.split("|"), size, d, fill, "Keystone" if nodes[key].get("keystone") else "")
        x, y = polar((r1 + r0) / 2, 180 if len(names) == 4 else first - step / 2)  # the Tier, on a seam up on the left
        over += _circle(x, y, 7.5 if tall else 14, "#0f0b08", f' stroke="#e9bd5c" stroke-width="{1 if tall else 1.8}"') + _text(x, y + (2.8 if tall else 5), roman, 7.5 if tall else 14, "#f0d9a8", halo="")
    q = core[0]
    put("cap", cx, cy, ["The Beetle", "and the", "Lion"] if tall else ["The Beetle", "and the Lion"], core[1],
        f"M{cx - q} {cy}A{q} {q} 0 1 1 {cx + q} {cy}A{q} {q} 0 1 1 {cx - q} {cy}Z", "#6d675c", "Capstone")
    oy, ox, pw, ph = (482, 91, 158, 34) if tall else (960, 215, 290, 58)
    for key, x in zip(OUTSIDE, (ox, w - ox)):
        put(key, x, oy + (5 if tall else 8), [key], 11 if tall else 17, pill(x, oy, pw, ph), "#14262d")
        over += _text(x, oy - (5 if tall else 9), "SECOND FORM · TIER II" if key == OUTSIDE[0] else "ONCE A FIGHT · TIER III", 7 if tall else 10.5, "#7fc4dd", halo="")
    over += _text(cx, oy - ph / 2 - (8 if tall else 14), "Outside the ring", 11.5 if tall else 17, "#7fc4dd", halo="")

    art = _rect(0, 0, w, h, "#120e0c") + _circle(cx, cy, bands[0][0] + (3 if tall else 7), "#0c0907", f' stroke="#8a6a38" stroke-width="{1.5 if tall else 3}"')
    art += _path(f"M{ox + pw / 2} {oy}H{w - ox - pw / 2}", "#7fb4c9", 2 if tall else 3.5)
    return _result("rings", w, h, boxes, {}, [], art, over, wedges=wedges, min=0.62)


# ------------------------------------------------------------ Pilgrim Fist: many roads, one destination

# Where each stop stands. "root" is at the bottom and "cap" on the mountain. The first of the two maps
# is for a wide space, the other for a phone.
ROAD_WIDE = {
    "Thank You for the Lesson": (524, 920), "Studied Many Masters": (448, 783), "Ringside Lessons": (598, 716), "Lesson of the Silent Monk": (532, 623), "The Master Who Lost": (464, 478),
    "Walking Staff": (322, 976), "Heal on the Road": (132, 990), "Pilgrim's Feet": (190, 740), "Second Wind": (91, 602), "Bad Roads Make Hard Feet": (137, 438), "Walk It Off": (220, 262), "Get Back Up": (395, 104),
    "Bread and Salt": (78, 1092), "Road Doctor": (252, 1092), "Road Behind the Blow": (304, 836), "Staff Sweep": (330, 696), "Every Mile Behind It": (300, 542),
    "Marching Song": (686, 968), "Road Songs": (822, 880), "Steady Beat": (720, 762), "Song of Winning": (672, 612), "Chorus": (668, 470),
    "Verse and Refrain": (842, 982), "Warden's Song": (642, 870), "Drum in the Chest": (590, 816), "Shared Wager": (862, 786),
    "Hymn for the Road": (820, 648), "Caravan Guard": (816, 502), "Song for the Fallen": (812, 336),
    "Useful News": (668, 1088), "Never Stay Long": (874, 1094), "Know the Style": (1046, 980), "Dance at the Crossroads": (1010, 792), "Walk in Their Rhythm": (1072, 590), "Seen That Before": (988, 104),
    "Off the Beat": (942, 614), "Gone by Morning": (942, 410)}
ROAD_TALL = {
    "Thank You for the Lesson": (74, 1496), "Studied Many Masters": (183, 1496), "Ringside Lessons": (292, 1496), "Lesson of the Silent Monk": (183, 1420), "The Master Who Lost": (292, 1420),
    "Warden's Song": (74, 1308), "Drum in the Chest": (183, 1308), "Shared Wager": (292, 1308), "Marching Song": (74, 1232), "Road Songs": (183, 1232), "Steady Beat": (292, 1232),
    "Verse and Refrain": (74, 1156), "Hymn for the Road": (183, 1156), "Song of Winning": (292, 1156), "Caravan Guard": (183, 1080), "Chorus": (292, 1080), "Song for the Fallen": (183, 1004),
    "Useful News": (74, 902), "Never Stay Long": (183, 902), "Know the Style": (292, 902), "Dance at the Crossroads": (183, 826), "Walk in Their Rhythm": (292, 826),
    "Off the Beat": (183, 750), "Seen That Before": (292, 750), "Gone by Morning": (183, 674),
    "Every Mile Behind It": (292, 572), "Walking Staff": (74, 496), "Road Behind the Blow": (183, 496), "Staff Sweep": (292, 496), "Heal on the Road": (74, 420), "Bread and Salt": (183, 420), "Road Doctor": (183, 344),
    "Pilgrim's Feet": (74, 344), "Second Wind": (74, 254), "Bad Roads Make Hard Feet": (183, 254), "Walk It Off": (292, 254), "Get Back Up": (292, 172)}
# Bends in the road between two stops (wide), and the roads up the two sides of the phone's map
ROAD_BENDS = {("Heal on the Road", "Pilgrim's Feet"): [(70, 858)], ("Get Back Up", "cap"): [(540, 158)], ("Seen That Before", "cap"): [(760, 152)],
              ("Gone by Morning", "cap"): [(930, 256), (740, 232)], ("Walk in Their Rhythm", "Seen That Before"): [(1092, 370)]}
ROAD_SIGNS = (  # each road's name: its two places
    ("The Steep Path", (390, 638), (74, 1420)), ("The Festival Road", (706, 684), (124, 1354)), ("The Funeral Road", (838, 566), (74, 1042)),
    ("The Lonely Road", (1040, 890), (124, 948)), ("The Back Road", (942, 462), (74, 716)), ("The Long Way Round", (108, 524), (124, 542)))
STOP = dict(TALL, w=100, name=12)  # three columns on a phone, with a road up either side


def _pine(x, y, s):
    return _path(f"M{_d(x, y - 26 * s)} l{_d(9 * s, 14 * s)} h{_n(-4. * s)} l{_d(8 * s, 12 * s)} h{_n(-10. * s)} v{_n(6. * s)} h{_n(-6. * s)} v{_n(-6. * s)} "
                 f"h{_n(-10. * s)} l{_d(8 * s, -12 * s)} h{_n(-4. * s)} Z", "#446a53", 1, "#16281f")


def _inn(x, y, s):
    return (f'<g transform="translate({_d(x, y)}) scale({s})">' + _path("M-22 -14 Q0 -20 22 -14 L14 -26 H-14 Z", "#120d0b", 1.5, "#7b2b22")
            + _rect(-16, -14, 32, 18, "#3b2a1c", ' stroke="#120d0b" stroke-width="1.5"') + _rect(-10, -9, 7, 8, "#ffcf73") + _rect(3, -9, 7, 13, "#ffcf73") + "</g>")


def _peak(x, y, s):
    return (_path(f"M{_d(x - 95 * s, y)} L{_d(x - 25 * s, y - 120 * s, x, y - 150 * s, x + 30 * s, y - 105 * s, x + 100 * s, y)} Z", "#121815", 2, "#33403c")
            + _path(f"M{_d(x - 25 * s, y - 120 * s)} L{_d(x, y - 150 * s, x + 30 * s, y - 105 * s, x + 8 * s, y - 112 * s, x - 6 * s, y - 96 * s)} Z", "none", 0, "#a9b3aa"))


def _bend(pts, out=None):
    """A smooth road through every point of pts, as one _Line for each stretch between them."""
    p, out = [pts[0]] + pts + [pts[-1]], []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        out.append(_Line(*b).curve(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, *c))
    return out


def _road(t, tall, host):
    w, h = (366, 1650) if tall else (1140, 1166)
    at = dict(ROAD_TALL if tall else ROAD_WIDE, root=(183, 1592) if tall else (494, 1068), cap=(183, 52) if tall else (578, 326))
    boxes, chips = _boxes(t, at, STOP if tall else WIDE, host)
    keys = {b["keystone"] for b in t["branches"]}
    links = [lk[:2] for lk in _links(t, host)]
    side = {"Ringside Lessons", "Verse and Refrain", "Warden's Song", "Drum in the Chest", "Shared Wager", "Bread and Salt", "Road Doctor", "Road Behind the Blow", "Staff Sweep", "Every Mile Behind It"}
    lines = {}
    if tall:  # up the left side to where each road starts, and up the right side to the inn
        for a, b in links:
            (x, y), (x2, y2) = at[a], at[b]
            ln = _Line(x, y)
            if a == "root":
                ln.to(26, y).curve(14, y, 12, y, 12, y - 14).to(12, y2 + 14).curve(12, y2, 14, y2, 26, y2).to(x2, y2)
            elif b == "cap":
                ln.to(340, y).curve(352, y, 354, y, 354, y - 14).to(354, y2 + 14).curve(354, y2, 352, y2, 340, y2).to(x2, y2)
            elif x == x2 or y == y2:
                ln.to(x2, y2)
            elif a == "Heal on the Road":  # between the two trails and the road beside them
                ln.to(x + 54, y - 38).to(x2, y2)
            else:
                ln.to(x2, y2)
            lines[a, b] = ln
    else:  # each road drawn in one go, so it bends the same way through every stop
        after = {}
        for a, b in links:
            after.setdefault(a, []).append(b)

        def walk(a, b):
            stops, pts, prev = [a], [at[a]], a
            while b:
                pts += ROAD_BENDS.get((prev, b), []) + [at[b]]
                stops.append(b)
                on = [c for c in after.get(b, []) if (c in side) == (b in side)]
                prev, b = b, (on[0] if on else None)  # a second road from here is drawn by itself
            legs, i = _bend(pts), 0
            for p, q in zip(stops, stops[1:]):
                n = 1 + len(ROAD_BENDS.get((p, q), []))
                lines[p, q] = functools.reduce(_join, legs[i:i + n])
                i += n
        for a, b in links:
            if (a, b) not in lines and (a == "root" or a in after and (b in side) != (a in side) or b != after[a][0]):
                walk(a, b)
        for a, b in links:
            if (a, b) not in lines:
                walk(a, b)

    main, trail = " ".join(ln.d for (a, b), ln in lines.items() if b not in side), " ".join(ln.d for (a, b), ln in lines.items() if b in side)
    u = "rdt" if tall else "rdw"
    art = (f'<defs><radialGradient id="{u}b"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>'
           + _rect(0, 0, w, h, "#22302a"))
    for i, y in enumerate((h * .38, h * .68)):  # hills
        ridge = "".join(" L" + _d(x, y + math.sin(x / (47 if tall else 150) + i * 2.1) * (12 if tall else 34) + math.sin(x / (19 if tall else 61) + i) * (4 if tall else 10)) for x in range(0, w + 24, 24))
        art += f'<path d="M0 {_n(y)}{ridge} L{w} {h} L0 {h} Z" fill="{("#253529", "#283a2f")[i]}"/>'
    clear = [p for ln in lines.values() for p in ln.pts]
    signs = [(name, *(b if tall else a)) for name, a, b in ROAD_SIGNS]
    taken = [(b["x"] + b["w"] / 2, b["y"] + b["h"] / 2, b["w"] / 2, b["h"] / 2) for b in boxes.values()] + [(x, y, 70, 16) for _, x, y in signs]
    if not tall:
        for x, y, s in ((470, 330, .75), (706, 330, .8), (588, 318, 1.05), (440, 435, .62), (588, 450, .75), (560, 580, .5)):
            art += _peak(x, y, s)
        art += "".join(_path(d, "#2f5a66", 18, more=' opacity=".8"') for d in ("M-20 285 C90 315 175 255 182 422 S205 559 46 544 S-30 695 -20 710", "M1160 748 C1086 726 1125 817 1079 825 S1079 954 1160 954"))
    seed = 7

    def roll():
        nonlocal seed
        seed = seed * 16807 % 2147483647
        return seed / 2147483647

    scale, gap = (.5, 15) if tall else (.85, 34)
    for _ in range(700 if tall else 900):
        x, y, up = 14 + roll() * (w - 28), 24 + roll() * (h - 40), roll()
        if any(abs(x - a) < c + gap * .6 and abs(y - 8 * scale - b) < d + gap * .7 for a, b, c, d in taken) or any(math.dist((x, y - 8 * scale), p) < gap for p in clear[::2]):
            continue
        if not tall and 380 < x < 790 and 170 < y < 610:  # the mountains
            continue
        taken.append((x, y, gap * .3, gap * .3))
        art += (_inn if (.35 if tall else .55) * w < x < (.9 if tall else .8) * w and up < .3 else _pine)(x, y, scale * (.85 + .4 * up))
    ends = ' stroke-linejoin="round" stroke-linecap="round"'
    a, b, c = (10, 7, 5) if tall else (19, 14, 8)
    art += _path(trail, INK, c + 3, more=ends) + _path(trail, "#81724f", c, more=f' stroke-dasharray="{"5 4" if tall else "8 7"}"')
    art += _path(main, INK, a, more=ends) + _path(main, "#a88a5a", b, more=ends)
    ex, ey = at["cap"]
    art += _circle(ex, ey, 90 if tall else 150, f"url(#{u}b)") + _inn(ex - (84 if tall else 96), ey + 8, .9 if tall else 1.4)

    over = ""
    for k, b in boxes.items():  # a milestone on every stop, with its Tier
        if k not in ("root", "cap"):
            tier = ROMAN[b["tier"]]
            x, y, mw = b["x"] + 6, b["y"], (13 if tall else 16) + 3 * len(tier)
            mh = 9 if tall else 12
            over += _path(f"M{_d(x, y)} v{_n(-mh + 3.)} q0 -3 3 -3 h{_n(mw - 6.)} q3 0 3 3 v{_n(mh - 3.)} Z", INK, 1, "#8b8d86" if k not in keys else "#d8a94e")
            over += _text(x + mw / 2, y - (1.6 if tall else 2), tier, 7.6 if tall else 10, "#17150f", halo="", weight=800)
    for name, x, y in signs:
        sw, fs = (len(name) * 6.7 + 12, 10.4) if tall else (len(name) * 9.5 + 18, 15)
        over += _rect(x - sw / 2, y - fs, sw, fs * 1.75, "#5a3b20", f' rx="4" stroke="{INK}" stroke-width="2"') + _text(x, y + fs * .22, name, fs, "#f8e6bd", halo="")

    return _result("road", w, h, boxes, chips, _edges(_links(t, host), lambda a, b: lines[a, b]), art, over)


def _join(a, b):
    a.pts += b.pts[1:]
    a.d += " C" + b.d.split(" C", 1)[1]
    return a


# ------------------------------------------------------------ The Shadow Arts: a web, thirteen clans in a ring

# Each clan's trick stands in the ring with its secret in the same box, a treasure and
# the step before it hang outside, and the capstone is the middle.
_RING = ["Moth Step", "Bat Glide", "Wasp's Brand", "Panther Silence", "Toad Glands", "Coated Edge", "Scorpion Wire", "Wolf's Partner", "Fox Whisper",
         "Centipede Grip", "Lizard Skin", "Beetle's Back", "Spider Climb"]
WEB_WIDE = {n: (560 + 356 * math.sin(i * math.tau / 13), 452 - 356 * math.cos(i * math.tau / 13)) for i, n in enumerate(_RING)}
WEB_WIDE.update({"Flicker Away": (104, 196), "Stone Beetle Skin": (104, 84), "Silver Blades of Ovis": (1016, 196), "Wasp's Eye": (1016, 84),
                 "Borrowed Face": (104, 752), "Fox Voice": (104, 864), "Paralysing Dose": (1016, 752), "Black Lotus": (1016, 864)})
WEB_TALL = {"Moth Step": (183, 62), "Bat Glide": (229, 168), "Wasp's Brand": (319, 262), "Panther Silence": (319, 366), "Toad Glands": (319, 470), "Coated Edge": (319, 574),
            "Scorpion Wire": (229, 672), "Wolf's Partner": (137, 672), "Fox Whisper": (47, 574), "Centipede Grip": (47, 470), "Lizard Skin": (47, 366), "Beetle's Back": (47, 262),
            "Spider Climb": (137, 168), "Flicker Away": (47, 148), "Stone Beetle Skin": (47, 58), "Silver Blades of Ovis": (319, 148), "Wasp's Eye": (319, 58),
            "Borrowed Face": (47, 690), "Fox Voice": (47, 784), "Paralysing Dose": (319, 690), "Black Lotus": (319, 784)}
WEB_COLOURS = {"Moth": "#d9d3f2", "Bat": "#7f9be8", "Wasp": "#f0d24f", "Panther": "#a99cf0", "Toad": "#b9c95a", "Viper": "#7ad67a", "Scorpion": "#e2ad55", "Wolf": "#a9bccb",
               "Fox": "#ee8a4c", "Centipede": "#e8906a", "Lizard": "#8fd18a", "Stone Beetle": "#5fc4c0", "Spider": "#c58ae0"}


def web_host(t):
    """A clan's secret rides in the box of its trick."""
    trick = {n["clan"]: n["name"] for n in t["nodes"] if n.get("ring")}
    return {n["name"]: trick[a["clan"]] for n in t["nodes"] if not n.get("ring") for g in n["needs"] for a in g if a.get("clan")}


def _web(t, tall, host):
    w, h = (366, 850) if tall else (1120, 960)
    size = dict(TALL, w=86, font=9.4, name=11.5, cfont=8.4, chip=10.5) if tall else WIDE
    at = dict(WEB_TALL if tall else WEB_WIDE)
    at.update(root=(183, 800), cap=(183, 418)) if tall else at.update(root=(560, 906), cap=(560, 452))
    boxes, chips = _boxes(t, at, size, host)
    cx, cy = at["cap"]
    k = "wbt" if tall else "wbw"
    art = (f'<defs><radialGradient id="{k}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{520 if tall else 640}"><stop offset="0" stop-color="#4b3f70"/>'
           '<stop offset=".6" stop-color="#211b33"/><stop offset="1" stop-color="#0b0912"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{k})")
    ring = [at[n] for n in _RING]
    for x, y in ring:  # the threads to the middle
        art += _path(f"M{_d(cx, cy)} L{_d(x, y)}", "#cfc6ea", 1 if tall else 1.6, more=' opacity=".4"')
    for q in (.3, .45, .6, .74, .87):  # and the ones that sag between them
        p = [(cx + (x - cx) * q, cy + (y - cy) * q) for x, y in ring]
        art += _path(" ".join(f"M{_d(*a)} Q{_d(cx + ((a[0] + b[0]) / 2 - cx) * .9, cy + ((a[1] + b[1]) / 2 - cy) * .9)} {_d(*b)}" for a, b in zip(p, p[1:] + p[:1])),
                     "#cfc6ea", .8 if tall else 1.3, more=' opacity=".28"')
    for n in t["nodes"]:  # each clan in its own colour
        if n.get("ring"):
            b, e = boxes[n["name"]], 2.5 if tall else 4
            art += _rect(b["x"] - e, b["y"] - e, b["w"] + 2 * e, b["h"] + 2 * e, WEB_COLOURS[n["clan"]], f' rx="{7 if tall else 9}" opacity=".9"')
    pairs = {(a["n"], n["name"]) for n in t["nodes"] if n["name"] not in host for g in n["needs"] for a in g if not a.get("clan")}
    links = sorted({p for p in pairs if (p[1], p[0]) not in pairs or p < (p[1], p[0])})
    edges = [{"from": a, "to": b, "dotted": False, "gold": b not in _RING, "d": _Line(*at[a]).to(*at[b]).d} for a, b in links]
    art += _path(" ".join(e["d"] for e in edges), INK, 5 if tall else 9, more=' opacity=".55"')
    over = _text(cx, cy + boxes["cap"]["h"] / 2 + (16 if tall else 24), "The tricks of six clans, and", 9.6 if tall else 14, "#f0d9a8")
    over += _text(cx, cy + boxes["cap"]["h"] / 2 + (29 if tall else 42), "your secret or a treasure", 9.6 if tall else 14, "#f0d9a8")
    over += _text(at["root"][0], at["root"][1] + boxes["root"]["h"] / 2 + (13 if tall else 20), "It comes with your own clan's trick", 8.8 if tall else 13, "#f0d9a8")
    look = dict(ac="#d58cff", ob="#4d2a78", ot="#ffffff", pb="#120e1d", pl="#72658f", ft="#f3eeff", ln="#efeaff", **({"fs": "9.4px"} if tall else {}))
    return _result("figure", w, h, boxes, chips, edges, art, over, look)


# ------------------------------------------------------------ Five Elements: a circle, and one step outside it for each

# Each element: its place on the circle in degrees (-90 is the top), its step outside, its colour
ELEMENTS = {"Answer in Wood": (-90, "Shelter of the Branches", "#5f9f4c"), "Answer in Fire": (-18, "Fire Finds Fuel", "#e0592a"), "Answer in Earth": (54, "The Mountain Leans", "#c99a3e"),
            "Answer in Metal": (126, "Filed to an Edge", "#b9c4cc"), "Answer in Water": (198, "Water Takes Any Shape", "#3a8fd0")}
CIRCLE_NODES = dict.fromkeys([n for k, v in ELEMENTS.items() for n in (k, v[1])] + ["One Feeds the Other", "Each Feeds the Next"])


def _elements(t, tall, host):
    if tall:
        w, h, cx, cy, R = 366, 548, 183, 260, 131
        size = {"in": 80, "out": 70, "free": 60, "cap": 70, "root": 84}
        out = [(0, -84), (12, -89), (56, 70), (-56, 70), (-12, -89)]
    else:
        w, h, cx, cy, R = 1000, 950, 500, 474, 262
        size = {"in": 122, "out": 108, "free": 94, "cap": 116, "root": 118}
        out = [(142 * math.cos(math.radians(a)), 142 * math.sin(math.radians(a))) for a, _, _ in ELEMENTS.values()]
    at, big = {"cap": (cx, cy), "root": (cx, h - (60 if tall else 88))}, {"cap": size["cap"], "root": size["root"]}
    for (name, (a, up, _)), (dx, dy) in zip(ELEMENTS.items(), out):
        x, y = cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))
        at[name], big[name], at[up], big[up] = (x, y), size["in"], (x + dx, y + dy), size["out"]
    gap = (size["cap"] + size["free"]) / 2 + (2 if tall else 5)
    if tall:  # beside the centre, where there's room on a phone
        at["One Feeds the Other"], at["Each Feeds the Next"] = (cx - gap, cy + 14), (cx + gap, cy + 14)
    else:
        at["One Feeds the Other"], at["Each Feeds the Next"] = (cx, cy - gap), (cx, cy + gap)
    big.update({"One Feeds the Other": size["free"], "Each Feeds the Next": size["free"]})
    nodes, boxes = _nodes(t), {}
    for k, (x, y) in at.items():
        n, s = nodes[k], big[k]
        boxes[k] = {"name": n["name"], "label": "Practice" if k == "root" else "Capstone" if k == "cap" else "Free" if n.get("free") else "", "lines": _wrap(n["name"], 9.4 if tall else 11.4, s - (12 if tall else 22)),
                    "tier": n["tier"], "need": "", "x": x - s / 2, "y": y - s / 2, "w": s, "h": s, "chips": []}
    u = "fet" if tall else "few"
    art = (f'<defs><radialGradient id="{u}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{360 if tall else 620}"><stop offset="0" stop-color="#4b6238"/>'
           '<stop offset=".6" stop-color="#202b17"/><stop offset="1" stop-color="#0c1009"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u})")
    art += _circle(cx, cy, R, more=f' stroke="{INK}" stroke-width="{16 if tall else 30}" opacity=".5"')
    names, edges = list(ELEMENTS), []
    for i, name in enumerate(names):
        a, up, colour = ELEMENTS[name]
        off = math.degrees(2 * math.asin(size["in"] / 4 / R))
        def spot(d): return cx + R * math.cos(math.radians(d)), cy + R * math.sin(math.radians(d))
        p, q, tip = spot(a + off), spot(a + 72 - off - (7 if tall else 6)), spot(a + 72 - off - 1)
        art += _path(f"M{_d(*p)} A{R} {R} 0 0 1 {_d(*q)}", colour, 7 if tall else 15)
        turn, s = math.radians(a + 72 - off - 4 + 90), 9 if tall else 19
        art += _path(f"M{_d(*tip)} L" + " L".join(_d(q[0] + s * math.cos(turn + e), q[1] + s * math.sin(turn + e)) for e in (math.pi / 2, -math.pi / 2)) + " Z", INK, 1, "#fff3d6")
        art += _path(f"M{_d(*at[name])} L{_d(*at[up])}", colour, 4 if tall else 7)
        art += _circle(*at[name], size["in"] / 2 + (4 if tall else 7), colour) + _circle(*at[up], size["out"] / 2 + (2 if tall else 3), colour)
        edges.append({"from": name, "to": names[(i + 1) % 5], "dotted": False, "gold": False, "d": f"M{_d(*spot(a))} A{R} {R} 0 0 1 {_d(*spot(a + 72))}"})
        edges.append({"from": name, "to": up, "dotted": False, "gold": False, "d": _Line(*at[name]).to(*at[up]).d})
    x, y = at["root"]
    fs, side = (9.6, 118) if tall else (15, 200)
    y += 20 if tall else 36
    over = ""
    for sx, lines in ((x - side, ("Start at any", "element. Each", "opens the next.")), (x + side, ("Close the circle", "to open", "the centre."))):
        for i, ln in enumerate(lines):
            over += _text(sx, y + (i - .6) * fs * 1.35, ln, fs, "#f0e6bd")
    look = dict(ac="#ffe08a", ob="#4f6b2c", ot="#ffffff", pb="#12180d", pl="#8ba06f", ft="#f2f6dc", ln="#fff3d6", **({"fs": "9.4px"} if tall else {}))
    return _result("figure", w, h, boxes, {}, edges, art, over, look, disc=True)


# ------------------------------------------------------------ Crashing Wave: currents that meet and split on the way down

# One row of six, six, five and three to a depth, every other one a little lower
SEA_WIDE = {
    "High Tide": (150, 296), "Undertow": (314, 330), "Driving Force": (478, 296), "Whatever's to Hand": (642, 330), "Mendicant's Vow": (806, 296), "Mendicant's Body": (970, 330),
    "Breaking Wave": (150, 502), "Cliff Edge": (314, 536), "By the Ankle": (478, 502), "Old Friend, the Jug": (642, 536), "Nothing to Cling To": (806, 502), "Many Against One": (970, 536),
    "Second Wave": (170, 708), "Heavy Crash": (375, 742), "One Hundred Thirty": (580, 708), "Begging Bowl": (785, 742), "Nowhere Left to Fall": (980, 708),
    "Tsunami": (250, 916), "Wave Off the Mountain": (515, 940), "The First Step to Royalty": (780, 916)}
SEA_TALL = {
    "High Tide": (68, 148), "Undertow": (119, 214), "Driving Force": (170, 148), "Whatever's to Hand": (221, 214), "Mendicant's Vow": (272, 148), "Mendicant's Body": (323, 214),
    "Breaking Wave": (68, 330), "Cliff Edge": (119, 396), "By the Ankle": (170, 330), "Old Friend, the Jug": (221, 396), "Nothing to Cling To": (272, 330), "Many Against One": (323, 396),
    "Second Wave": (68, 512), "Heavy Crash": (128, 578), "One Hundred Thirty": (188, 512), "Begging Bowl": (254, 578), "Nowhere Left to Fall": (322, 512),
    "Tsunami": (86, 700), "Wave Off the Mountain": (194, 700), "The First Step to Royalty": (302, 700)}
SEA_COLOURS = {"The Flood": "#7fe3f2", "The Rip": "#8be08f", "The Jug": "#ffc35c", "Blood": "#ff8f86"}
SEA_NAMES = [("The Flood", (232, 238), (94, 98)), ("The Rip", (478, 238), (170, 98)), ("The Jug", (642, 238), (221, 98)), ("Blood", (888, 238), (300, 98))]


def _sea(t, tall, host):
    w, h = (366, 890) if tall else (1120, 1190)
    size = dict(TALL, w=78, font=9.2, name=11.5) if tall else dict(WIDE, w=136)
    at = dict(SEA_TALL if tall else SEA_WIDE)
    at.update(root=(183, 44), cap=(194, 828)) if tall else at.update(root=(560, 112), cap=(515, 1106))
    boxes, chips = _boxes(t, at, size, host)
    colour = {n["name"]: SEA_COLOURS[t["branches"][n["branch"]]["name"]] for n in t["nodes"]}
    colour.update(root="#f0e6cf", cap="#f0e6cf")
    level = {k: b["tier"] for k, b in boxes.items()}
    top = {T: min(b["y"] for k, b in boxes.items() if level[k] == T) for T in range(1, 6)}
    foot = {T: max(b["y"] + b["h"] for k, b in boxes.items() if level[k] == T) for T in range(0, 6)}
    k = "sat" if tall else "saw"

    def swell(y):  # the top of a level
        a, n = (3, 5) if tall else (7, 6)
        return f"M0 {_n(y)}" + "".join(f" q{_n(w / n / 4)} {-a} {_n(w / n / 2)} 0 t{_n(w / n / 2)} 0" for _ in range(n))

    art, over = _rect(0, 0, w, h, "#17110d"), ""
    gap = 8 if tall else 14  # a level's water starts just under the boxes above it
    for T, c in zip(range(1, 6), ("#23737c", "#1a5a69", "#124356", "#0b2d41", "#061a2b")):
        y = foot[T - 1] + gap
        art += _path(swell(y) + f" V{h} H0 Z", "none", 0, c) + _path(swell(y), "#bfeef0", 2 if tall else 4, more=f' opacity="{.75 if T == 1 else .22}"')
        x, y = (14, (top[T] + foot[T]) / 2 + 7) if tall else (44, (top[T] + foot[T]) / 2 + 8)
        over += _text(x, y, str(T), 20 if tall else 40, "#ffd98a", halo="") + _text(x, y + (10 if tall else 18), "DEPTH", 6.6 if tall else 11, "#d9c6a0", halo="", serif=False)
    links = _links(t, host)
    defs = wide = heads = ""
    edges = []
    for i, (a, b, _, gold) in enumerate(links):
        (x, y), (u, v) = at[a], at[b]
        y, v = y + boxes[a]["h"] / 2, v - boxes[b]["h"] / 2
        # leave together straight down, cross between the levels, and arrive together
        s, e = foot[level[a]] + (2 if tall else 6), top[level[b]] - (6 if tall else 16)
        ln = _Line(x, y).to(x, s).curve(x, (s + e) / 2 + 4, u, (s + e) / 2 - 4, u, e).to(u, v)
        # lines have one colour, so "dotted" (either is enough) would only be noise: here either always is
        edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d})
        defs += (f'<linearGradient id="{k}{i}" gradientUnits="userSpaceOnUse" x1="0" y1="{_n(s)}" x2="0" y2="{_n(e)}"><stop stop-color="{colour[a]}"/>'
                 f'<stop offset="1" stop-color="{colour[b]}"/></linearGradient>')
        wide += _path(ln.d, f"url(#{k}{i})", 9 if tall else 24, more=' opacity=".38"')
        q = 3.4 if tall else 8
        heads += _path(f"M{_d(u - q, v - q * 1.7)} L{_d(u, v - 1)} L{_d(u + q, v - q * 1.7)}", colour[b], 2 if tall else 4)
    art += f"<defs>{defs}</defs>{wide}{heads}"
    for n, b in boxes.items():  # each ability in the colour of its current
        e = 1.6 if tall else 3
        art += _rect(b["x"] - e, b["y"] - e, b["w"] + 2 * e, b["h"] + 2 * e, colour[n], f' rx="{7 if tall else 9}"')
    for name, a, b in SEA_NAMES:
        x, y = b if tall else a
        over += _text(x, y, name, 10.5 if tall else 21, SEA_COLOURS[name])
    x = at["root"][0]
    says = ["Follow the currents: each ability opens where it flows.", "In a fight, a level works once your Depth is that low."]
    if tall:
        over += _text(x, 15, "Each ability opens where it flows", 10.5, "#f3dcae")
    else:
        over += "".join(_text(x, 40 + 24 * i, s, 17, "#f3dcae") for i, s in enumerate(says))
    look = dict(ac="#ffe2a0", ob="#8a5210", ot="#ffffff", pb="#0b1a22", pl="#0b1a22", ft="#f2fbfd", ln="#d9f3f5", **({"fs": "9.2px"} if tall else {}))
    return _result("figure", w, h, boxes, chips, edges, art, over, look)


# ------------------------------------------------------------ Ki Rata: a funnel that narrows to a point

# Each row, left to right, with its names broken into lines. An ability stands under the two that open it
POINT = [{"Count the Points": "Count|the Points", "One-Point Blow": "One-Point|Blow", "Breathing Method": "Breathing|Method", "Coil Away": "Coil|Away",
          "Monk's Silence": "Monk's|Silence", "Slow, Frightening Form": "Slow,|Frightening|Form"},
         {"Pin-Prick": "Pin-Prick", "Two-Point Blow": "Two-Point|Blow", "Stolen Moment": "Stolen|Moment", "One Slow Breath": "One Slow|Breath", "Conservation of Life": "Conservation|of Life"},
         {"Eight Points": "Eight|Points", "Ten Thousand Blows": "Ten|Thousand|Blows", "Outside the Moment": "Outside|the|Moment", "The 46th Strike": "The 46th|Strike"},
         {"Ten-Point Blow": "Ten-Point|Blow", "Stop Time": "Stop|Time", "Silent Voice": "Silent|Voice"}]
POINT_NODES = dict.fromkeys([n for row in POINT for n in row] + ["Wings on the Breath"])


def _point(t, tall, host):
    if tall:
        w, h, pitch, bw, bh, tip, top, rows, sizes, ty = 366, 566, 60.4, 57, 46, 9, 58, (128, 208, 288, 368), (9, 9.4, 9.8, 10.4), 442
        wing, wide, cap, big = (43, 372), 78, (183, 494, 214, 42), (13, 14.5)
    else:
        w, h, pitch, bw, bh, tip, top, rows, sizes, ty = 1000, 946, 156, 146, 84, 18, 116, (234, 368, 502, 636), (16, 17, 18, 19), 756
        wing, wide, cap, big = (136, 650), 190, (500, 838, 430, 70), (22, 27)
    cx, fills, u = w / 2, ("#26384d", "#4a3627", "#74400f", "#7a5206"), "ptt" if tall else "ptw"
    nodes, boxes, wedges, over, at = _nodes(t), {}, {}, "", {}

    def put(key, x, y, lines, size, d, fill, label="", dy=0):
        n = nodes[key]
        lw, lh = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size + 4, size * 1.16 * len(lines) + 2
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw / 2, "y": y - dy - lh / 2, "w": lw, "h": lh, "chips": []}
        wedges[key] = [d, size, lines, fill]

    def plate(x, y, pw, ph, r):
        a, b = x - pw / 2, y - ph / 2
        return f"M{_d(a + r, b)}H{_n(a + pw - r)}Q{_d(a + pw, b, a + pw, b + r)}V{_n(b + ph - r)}Q{_d(a + pw, b + ph, a + pw - r, b + ph)}H{_n(a + r)}Q{_d(a, b + ph, a, b + ph - r)}V{_n(b + r)}Q{_d(a, b, a + r, b)}Z"

    put("root", cx, top, [nodes["root"]["name"]], big[0], plate(cx, top, 132 if tall else 250, 28 if tall else 48, 8 if tall else 14), "#2d4a66", "Form")
    r = 5 if tall else 10
    for row, y, size, fill, roman in zip(POINT, rows, sizes, fills, ROMAN[1:]):
        for i, (key, broken) in enumerate(row.items()):
            x = cx + (i - (len(row) - 1) / 2) * pitch
            a, b, c, e = x - bw / 2, x + bw / 2, y - bh / 2, y + bh / 2
            lines = broken.split("|")
            fit = min(size, (bw - 7) / max(sum(_WIDTHS.get(q, .9) for q in ln) for ln in lines))
            put(key, x, y, lines, round(fit, 1), f"M{_d(a + r, c)}H{_n(b - r)}Q{_d(b, c, b, c + r)}V{_n(e - tip / 2)}L{_d(x, e + tip / 2)}L{_d(a, e - tip / 2)}V{_n(c + r)}Q{_d(a, c, a + r, c)}Z",
                fill, "Keystone" if nodes[key].get("keystone") else "", 1 if tall else 2)
            at[key] = (x, y)
        x, y = cx - (len(row) - 1) / 2 * pitch - bw / 2 + (5 if tall else 6), y - bh / 2 - (1 if tall else 2)
        over += _circle(x, y, 7 if tall else 14, "#0f0b08", f' stroke="#e9bd5c" stroke-width="{1 if tall else 1.8}"') + _text(x, y + (2.6 if tall else 5), roman, 7.4 if tall else 14, "#f0d9a8", halo="")
    (x, y), hh = wing, 34 if tall else 64
    put("Wings on the Breath", x, y, ["Wings on", "the Breath\u00a0★"], 9.8 if tall else 18, plate(x, y, wide, hh, 9 if tall else 18), "#2a2660")
    put("cap", cap[0], cap[1], ["Slayer of Immortals"], big[1], plate(*cap, 11 if tall else 22), "#8a5a08", "Capstone")

    # every line in the picture runs to the point, and the ground breaks under it
    roll = _ink.rolls(46)
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0c131c"/><stop offset=".45" stop-color="#17120f"/><stop offset=".72" stop-color="#2a1708"/>'
           f'<stop offset="1" stop-color="#0d0a08"/></linearGradient><radialGradient id="{u}g"><stop stop-color="#fff"/><stop offset=".08" stop-color="#ffe9b0" stop-opacity=".95"/>'
           f'<stop offset=".35" stop-color="#ff9a2e" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a00" stop-opacity="0"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u})")
    k = .4 if tall else 1
    for i in range(34):
        x = w * (i - .5) / 32
        art += _path(f"M{_d(x, rows[0] - bh * (.2 + next(roll)))} L{_d(cx, ty)}", "#ffc27a", 1 if tall else 1.6, more=f' opacity="{.06 + .14 * next(roll):.2f}"')
    for i in range(22):
        a, q = math.pi * (i + .6 * next(roll) - .3) / 21, 0
        d = f"M{_d(cx, ty)}"
        while q < (190 + 120 * next(roll)) * k:
            q += (45 + 40 * next(roll)) * k
            v = a + .18 * next(roll) - .09
            d += f" L{_d(cx + q * math.cos(v), ty + q * math.sin(v) * .8)}"
        art += _path(d, "#ff9a3c", round((2 + 2 * next(roll)) * (.5 if tall else 1), 1), more=' opacity=".36"')
    for q in (120, 215, 330):
        art += f'<ellipse cx="{_n(cx)}" cy="{ty}" rx="{_n(q * k)}" ry="{_n(q * k * .17)}" fill="none" stroke="#ffcf70" stroke-width="{1.6 if tall else 4}" opacity=".5"/>'
    for i in range(6):  # feathers behind the wings
        s, v = (1 if i < 3 else -1), 14 + 24 * (i % 3)
        m = .42 if tall else 1
        art += _path(f"M{_d(wing[0] + s * 24 * m, wing[1])} Q{_d(wing[0] + s * (v + 40) * m, wing[1] - 60 * m, wing[0] + s * (v + 22) * m, wing[1] - (118 - 14 * (i % 3)) * m)} Q{_d(wing[0] + s * v * m, wing[1] - 50 * m, wing[0] + s * 4 * m, wing[1])} Z", "none", 0,
                     "#6f7dff" if i % 2 else "#9a6bff", ' opacity=".5"')
    art += _circle(cx, ty, 120 * (.5 if tall else 1), f"url(#{u}g)")

    # two side by side run into the one between them, and every keystone into the point
    edges, off = [], bw * .2
    for i, key in enumerate(POINT[0]):
        x, y = at[key]
        edges.append(("root", key, False, False, _Line(cx + (i - 2.5) * (18 if tall else 34), top + 12).to(x, y - bh / 2)))
    for up, row in zip(POINT, POINT[1:]):
        for i, key in enumerate(row):
            for j, a in enumerate(list(up)[i:i + 2]):
                edges.append((a, key, False, False, _Line(at[a][0], at[a][1] + bh / 2).to(at[key][0] + (off if j else -off), at[key][1] - bh / 2)))
    # any Tier III ability will do for the wings: the nearest shows the way
    edges.append(("Eight Points", "Wings on the Breath", True, False, _Line(at["Eight Points"][0] - bw * .3, rows[2] + bh * .3).to(wing[0] + wide * .2, wing[1] - hh / 2)))
    for key in POINT[3]:
        edges.append((key, "cap", False, True, _Line(at[key][0], rows[3] + bh / 2).to(cx, ty).to(cx, cap[1] - cap[3] / 2)))
    # the picture is its own list of needs, so it must say what the rules say
    drawn = {}
    for a, b, *_ in edges:
        drawn.setdefault(b, set()).add(a)
    for row in POINT:
        for key in row:
            if {g[0]["n"] for g in nodes[key]["needs"]} != drawn[key] or any(len(g) > 1 for g in nodes[key]["needs"]):
                raise ValueError(f"Ki Rata: {key} must need the two abilities above it in POINT (hooks/tree_shapes.py)")
    art += _path(" ".join(e[4].d for e in edges if not e[2]), "#ffb35c", 4 if tall else 8, more=' opacity=".3" stroke-linecap="round"')
    edges = [{"from": a, "to": b, "dotted": dot, "gold": gold, "d": ln.d} for a, b, dot, gold, ln in edges]

    def say(x, y, lines, size, fill="#f0e2cb", serif=False):
        return "".join(_text(x, y + i * size * 1.3, ln, size, fill, serif=serif, halo="", weight=600) for i, ln in enumerate(lines))
    over += say(cx, 17 if tall else 38, ["Start anywhere on the top row. Two side by side", "open the one between them."] if tall else ["Start anywhere on the top row.", "Two side by side open the one between them."], 11 if tall else 20)
    over += say(wing[0], wing[1] + (28 if tall else 54), ["Any Tier III, and", "Krayu Mat's", "First Feather"] if tall else ["Any Tier III ability here, and", "First Feather from Krayu Mat"], 8.6 if tall else 14, "#cdd3ff")
    over += say(323 if tall else 862, rows[3] - (12 if tall else 20), ["Fewer choices", "as you go", "down, and each", "hits harder."], 8.8 if tall else 16, "#ffe3bd")
    over += say(cx, cap[1] + (35 if tall else 58), ["Any one keystone opens it."], 10 if tall else 16, "#ffe3bd")
    over += say(cx, h - 12 if tall else h - 18, ["Left hits hardest. The middle is fastest. Right is gentle."], 10 if tall else 17)
    look = dict(ac="#ffe2a0", ob="#ffc94d", ot="#241400", pb="#26384d", pl="#c99a5a", ft="#ffffff", ln="#ffe0ae")
    return _result("point", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.8)


# ------------------------------------------------------------ Krayu Mat: an angel coming out of its armour

# The way up, and the wings beside each stage: [name of the wing, its abilities from the first one up]. Names are broken into lines
CLIMB = [("First Feather", "Wings", ["The falling wing", "Descend Like|Judgment", "One Down,|Next"], ["The striking wing", "Long|Feathers", "Wind Off|the Wings"]),
         ("Twin Soul Form", "Burning Crown", ["The folded wing", "The Wing|Closes", "Nothing|to Hold"], ["The watching wing", "Eyes in|the Wings", "Holy Fire|Burns Deep"]),
         ("Burst the Seams", "Whole Form", ["The great wing", "Six|Wings"], ["The thousand fists", "Ten Thousand|Places"])]
SHELL = ("Primal|Movement", "Law in|the Bones")
PETAL_AT = {"Soul for|Tinder": -126, "Petal|Shield": -54, "Light Before|the Dark": 18, "Stiff|Sadness": 90, "Pyre": 162}  # and which way each petal points
FLOWER = "The Holy|Plum|Blossom"
_name = lambda s: s.replace("|", " ")
ANGEL_NODES = dict.fromkeys([c[0] for c in CLIMB] + [_name(n) for c in CLIMB for side in c[2:] for n in side[1:]] + [_name(n) for n in (*SHELL, *PETAL_AT, FLOWER)])


def _angel(t, tall, host):
    # drawn on a sheet 1200 wide and 2450 high, then fitted: kx across, ky down, k for what mustn't be stretched
    if tall:
        w, h, kx, ky, k, top, bw, bh, up, mid, big = 366, 968, .305, .405, .42, -32, 113, 34, 41, 112, 46
        fs, small, tier, form, cap = 10.6, 8.6, 8.4, (138, 42), (212, 58)
    else:
        w, h, kx, ky, k, top, bw, bh, up, mid, big = 1000, 1980, .8333, .8333, .8333, -50, 280, 58, 80, 256, 90
        fs, small, tier, form, cap = 21, 17, 18, (320, 92), (450, 118)
    u, cx = "agt" if tall else "agw", w / 2
    X, Y = (lambda x: x * kx), (lambda y: y * ky + top)
    nodes, boxes, wedges, over, edges = _nodes(t), {}, {}, "", []
    STEM, WING, GREAT, STONE, PETAL = "#8a5a08", "#7a2a12", "#1d3f8f", "#565c67", "#8f1f60"

    def plate(x, y, pw, ph, r):
        a, b = x - pw / 2, y - ph / 2
        return f"M{_d(a + r, b)}H{_n(a + pw - r)}Q{_d(a + pw, b, a + pw, b + r)}V{_n(b + ph - r)}Q{_d(a + pw, b + ph, a + pw - r, b + ph)}H{_n(a + r)}Q{_d(a, b + ph, a, b + ph - r)}V{_n(b + r)}Q{_d(a, b, a + r, b)}Z"

    def put(key, x, y, lines, size, d, fill, label="", room=None):
        size = round(min(size, (room or 999) / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)), 1)
        lw, lh = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size + 4, size * 1.16 * len(lines) + 2
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - lw / 2, "y": y - lh / 2, "w": lw, "h": lh, "chips": []}
        wedges[key] = [d, size, lines, fill]

    def say(x, y, lines, size, fill="#e8e4f5", anchor="middle", serif=False, weight=600, halo=INK):  # dark round the edge: what's learned turns gold under it
        return "".join(_text(x, y + i * size * 1.3, ln, size, fill, anchor=anchor, serif=serif, halo=halo, weight=weight) for i, ln in enumerate(lines))

    def bar(name, x, y, pw, ph, fill, head=""):
        """A box with its Tier on the left, and over its name what stage or wing it is."""
        nonlocal over
        key, lines = _name(name), name.split("|") if tall else [_name(name)]
        ti = 17 if tall else 46
        ny = y + (5.5 if tall and len(lines) == 1 else 6 if tall else 15) * bool(head)
        put(key, x + ti / 2 - 1, ny, lines, fs, plate(x, y, pw, ph, 6 if tall else 13), fill, "Keystone" if nodes[key].get("keystone") else "", pw - ti - (6 if tall else 14))
        over += say(x - pw / 2 + (10 if tall else 26), ny + tier * .36, [ROMAN[nodes[key]["tier"]]], tier, "#ffe9b0", weight=800)
        if head:
            over += say(x, y - ph / 2 + (12 if tall else 31), [head], small, "#ffe9b0", serif=True, weight=700)

    # ---- what stands where
    fy = Y(1600)
    put("root", cx, fy + (6 if tall else 13), [nodes["root"]["name"]], 14 if tall else 27, plate(cx, fy, *form, 7 if tall else 14), "#0d0a16", "Form")
    over += say(cx, fy - (7 if tall else 16), ["START HERE: THE FORM"], 8.2 if tall else 16, "#8fe3ff", weight=800)
    sw = 100 if tall else 250
    for side, name in zip((-1, 1), SHELL):
        x = cx + side * (cx - sw / 2 - (4 if tall else 16))
        bar(name, x, fy, sw, bh, STONE)
        edges.append(("root", _name(name), False, False, _Line(cx + side * form[0] / 2, fy).to(x - side * sw / 2, fy)))
    below = "root"
    for (stage, says, *sides), y in zip(CLIMB, (Y(1290), Y(990), Y(690))):
        bar(stage, cx, y, mid, big, STEM, says)
        edges.append((below, stage, False, False, _Line(cx, fy - form[1] / 2 if below == "root" else last - big / 2).to(cx, y + big / 2)))
        below, last = stage, y
        for side, (title, *names) in zip((-1, 1), sides):
            x = cx + side * (cx - bw / 2 - (4 if tall else 16))
            if len(names) == 1:
                bar(names[0], x, y, bw, big, GREAT, title)
                edges.append((stage, _name(names[0]), False, False, _Line(cx + side * mid / 2, y).to(x - side * bw / 2, y)))
                continue
            for i, name in enumerate(names):
                bar(name, x, y - i * up, bw, bh, WING)
            edges.append((stage, _name(names[0]), False, False, _Line(cx + side * mid / 2, y).to(x - side * bw / 2, y)))
            edges.append((_name(names[0]), _name(names[1]), False, False, _Line(x, y - bh / 2).to(x, y - up + bh / 2)))
            ty = y - up - bh / 2 - (9 if tall else 20)
            over += _rect(x - (54 if tall else 122), ty - (8 if tall else 17), 108 if tall else 244, 15 if tall else 34, "#0d0a16", f' rx="{7.5 if tall else 17}" opacity=".88"') + say(x, ty + small * .34, [title], small, "#fff0cf", serif=True, weight=700)
    y = Y(517)
    put("cap", cx, y - (6 if tall else 14), [nodes["cap"]["name"]], 17 if tall else 34, plate(cx, y, *cap, 10 if tall else 20), "#9a5f0a", "Capstone")
    over += say(cx, y + (11 if tall else 20), ["Whole Form, and any five wings"], 9.4 if tall else 19, "#fff3cf") + say(cx, y + (23 if tall else 44), ["TIER V"], 7.6 if tall else 15, "#ffe08a", weight=800)
    edges.append((below, "cap", False, True, _Line(cx, last - big / 2).to(cx, y + cap[1] / 2)))
    # the flower: petals that need only the Form, round the one that needs any three of them
    gx, gy = cx, Y(2040) + (14 if tall else 0)
    for name, a in PETAL_AT.items():
        r = math.radians(a + 90)
        P = lambda px, py: (gx + k * (px * math.cos(r) - py * math.sin(r)), gy + k * (px * math.sin(r) + py * math.cos(r)))
        q = lambda *p: " ".join(_d(*P(*xy)) for xy in p)
        d = f"M{q((0, -100))}C{q((-150, -140), (-150, -300), (-46, -322))}Q{q((-14, -326), (0, -300))}Q{q((14, -326), (46, -322))}C{q((150, -300), (150, -140), (0, -100))}Z"
        px, py = P(0, -222)
        put(_name(name), px, py + (5 if tall else 12), name.split("|"), 10.4 if tall else 21, d, PETAL, "", (82 if tall else 168))
        over += say(px, py - (4 if tall else 12) - (6 if tall else 12) * (name.count("|")), [ROMAN[nodes[_name(name)]["tier"]]], tier, "#ffd6ea", weight=800)
    R = 98 * k
    put(_name(FLOWER), gx, gy - (3 if tall else 8), FLOWER.split("|"), 10.4 if tall else 20, f"M{_d(gx - R, gy)}A{_n(R)} {_n(R)} 0 1 1 {_d(gx + R, gy)}A{_n(R)} {_n(R)} 0 1 1 {_d(gx - R, gy)}Z", "#b8327c", "Keystone")
    over += say(gx, gy + R * .78, ["IV"], tier, "#ffe9b0", weight=800)

    # the picture is its own list of needs, so it must say what the rules say
    for a, b, *_ in edges:
        if b != "cap" and nodes[b]["needs"] != [[{"t": None, "n": a}]]:
            raise ValueError(f"Krayu Mat: {b} must need {a} and nothing else, as it's drawn (hooks/tree_shapes.py)")
    for name in PETAL_AT:
        if nodes[_name(name)]["needs"] != [[{"t": None, "n": "root"}]]:
            raise ValueError(f"Krayu Mat: the petal {_name(name)} must need only the Form (hooks/tree_shapes.py)")

    # ---- the picture behind
    roll = _ink.rolls(5)

    def eye(x, y, r, a=0):
        return _ink.moved(_path(f"M{-r} 0Q0 {_n(-r * .95)} {r} 0Q0 {_n(r * .95)} {-r} 0Z", INK, 2.5, "#fff4dc") + _circle(0, 0, r * .42, "#c3202a") + _circle(0, 0, r * .17, INK), x, y, a)

    def wing(side, y, a0, a1, long, n):
        out = eyes = ""
        for i in range(n):
            f = i / (n - 1)
            a, ln, wd = math.radians(a0 + (a1 - a0) * f), long * (1 - .28 * f ** 1.5), 38
            ca, sa = math.cos(a), math.sin(a)
            P = lambda v, s: (600 + side * 40 + side * (ln * v * ca - s * sa), y + ln * v * sa + s * ca)
            q = lambda v, s: _d(*P(v, s))
            out += _path(f"M{q(0, -10)}C{q(.4, -wd)} {q(.9, -wd)} {q(1, 0)}C{q(.9, wd)} {q(.4, wd)} {q(0, 10)}Z", INK, 3, f"url(#{u}F)") + _path(f"M{q(.1, 0)}L{q(.93, 0)}", INK, 1.5, more=' opacity=".5"')
            if i % 2 == 0:
                eyes += eye(*P(.9, 0), 17, math.degrees(math.atan2(sa, side * ca)))
        return out + eyes

    def flame(y1, half, n, fill):
        left, right = [], []
        for i in range(n):
            f = i / (n - 1)
            yy, ww, j = 1560 + (y1 - 1560) * f - 40 * (i % 2), half * (1 - .45 * f), 34 * (i % 2) * (1 - .3 * f)
            left.append((600 - ww - j, yy))
            right.append((600 + ww + j, yy))
        return _ink.polygon(left + right[::-1], INK, 4, fill)

    def grad(key, stops, more):
        return f'<{more.split()[0]}Gradient id="{u}{key}" {more.split(" ", 1)[1]}>' + "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + f"</{more.split()[0]}Gradient>"

    down = 'linear x1="0" y1="1" x2="0" y2="0"'
    art = "<defs>" + grad("F", [(0, "#4aa8e0"), (.38, "#2f4fa8"), (.62, "#b52a2a"), (.85, "#ee7a26"), (1, "#ffc64a")], 'radial gradientUnits="userSpaceOnUse" cx="600" cy="900" r="640"')
    art += grad("S", [(0, "#1f6fc4"), (.55, "#5a3aa8"), (1, "#c2263a")], down) + grad("T", [(0, "#c9f4ff"), (.5, "#5fb4f0"), (1, "#e2495a")], down)
    art += grad("H", [(0, "#ff8a7a"), (.6, "#d1303f"), (1, "#7a1838")], "radial ") + grad("R", [(0, "#8b909b"), (1, "#3d414b")], 'linear x1="0" y1="0" x2="0" y2="1"')
    art += grad("G", [(0, "#3b2a86"), (.6, "#2a1550"), (1, "#0d0a16")], "radial ") + grad("P", [(0, "#6b1846"), (1, "#0d0a16")], "radial ") + "</defs>"
    art += _rect(0, 0, w, h, "#0d0a16") + f'<ellipse cx="{_n(cx)}" cy="{_n(Y(780))}" rx="{_n(X(560))}" ry="{_n(740 * ky)}" fill="url(#{u}G)"/>'
    body = "".join(wing(side, *q) for q in ((1330, 14, -26, 600, 7), (1030, 2, -38, 610, 7), (740, -14, -62, 620, 7)) for side in (-1, 1))
    body += flame(430, 190, 15, f"url(#{u}S)") + flame(520, 120, 13, f"url(#{u}T)")
    art += f'<g opacity=".88"><g transform="translate(0 {top}) scale({kx} {ky})">{body}</g>'
    # the second face, over the crown
    head = _path("M600 150C566 200 520 180 500 235C470 215 450 250 462 300C440 320 446 390 480 430C500 500 555 540 600 545C645 540 700 500 720 430C754 390 760 320 738 300C750 250 730 215 700 235C680 180 634 200 600 150Z", INK, 5, f"url(#{u}H)")
    head += "".join(eye(*q) for q in ((520, 262, 14), (680, 262, 14), (480, 290, 11), (720, 290, 11), (560, 205, 11), (640, 205, 11)))
    head += _path("M512 338Q552 318 584 350Q548 366 512 338ZM688 338Q648 318 616 350Q652 366 688 338Z", INK, 4, "#fff") + _path("M508 312L586 334M692 312L614 334M596 352L588 396L608 400M556 424Q600 412 644 424", INK, 6, more=' stroke-linecap="round"')
    for x, y1, r in ((600, 232, 30), (556, 252, 17), (644, 252, 17)):
        s = r * .22
        head += _path(f"M{x} {y1 - r}L{_d(x + s, y1 - s)}L{x + r} {y1}L{_d(x + s, y1 + s)}L{x} {y1 + r}L{_d(x - s, y1 + s)}L{x - r} {y1}L{_d(x - s, y1 - s)}Z", fill="#fff")
    f = .4 if tall else k
    art += f'<g transform="translate({_n(cx - 600 * f)} {_n(Y(517) - cap[1] / 2 - 436 * f)}) scale({f})">{head}</g></g>'
    # the stone it was, split open round the Form
    stone = _path("M150 1500L380 1470L470 1440L560 1500L590 1465L612 1520L650 1450L740 1440L830 1470L1050 1500L1120 1580L1090 1690L820 1720L640 1690L610 1740L585 1690L380 1720L110 1690L80 1580Z", INK, 6, f"url(#{u}R)", ' stroke-linejoin="round"')
    art += f'<g transform="translate(0 {top}) scale({kx} {ky})">{stone}</g>'
    art += f'<ellipse cx="{_n(gx)}" cy="{_n(gy)}" rx="{_n(430 * k)}" ry="{_n(350 * k)}" fill="url(#{u}P)"/>'
    # the ways, dark round the edge so that they show on feathers
    art += _path(" ".join(e[4].d for e in edges), INK, 8 if tall else 17) + _path(" ".join(e[4].d for e in edges[2:]), "#8a5a08", 3.4 if tall else 8)
    way = f"M{_d(cx, fy + form[1] / 2)}L{_d(gx, gy - R)}"
    art += _path(way, INK, 8 if tall else 17) + _path(way, "#ff9ccc", 4 if tall else 9)
    edges = [{"from": a, "to": b, "dotted": dot, "gold": gold, "d": ln.d} for a, b, dot, gold, ln in edges]
    edges += [{"from": "root", "to": _name(n), "dotted": False, "gold": False, "d": way} for n in list(PETAL_AT)[:1]]

    # ---- how to read it
    side = 8 if tall else 30
    over += say(cx, 17 if tall else 40, ["Climb the middle. Each stage opens", "the two wings beside it."] if tall else ["Climb the middle. Each stage opens the two wings beside it."], 11 if tall else 21)
    ty = fy + (52 if tall else 160)
    over += say(side, ty, ["Aguray Mat"], 13.5 if tall else 32, "#ffb9da", "start", True, 700) + say(side, ty + (13 if tall else 34), ["Turn inward,", "and burn your", "own soul"] if tall else ["Turn inward, and", "burn your own soul"], 9 if tall else 20, "#ffe3f0", "start")
    over += say(w - side, ty + (0 if tall else 4), ["Any three", "petals open", "the flower. It", "counts as", "a wing."] if tall else ["Any three petals", "open the flower.", "It counts as a wing."], 9 if tall else 20, "#ffe3f0", "end")
    look = dict(ac="#ffe08a", ob="#ffd362", ot="#2a1604", pb="#1a1228", pl="#e9c6a0", ft="#ffffff", ln="#ffe9b0")
    return _result("angel", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.75)


# ------------------------------------------------------------ Howl of the Cursed: one moon that fills

# Four slivers, one for each Tier. [the ability, how far below the middle of a moon 440 across to its edge, its name in lines]
MOON = [{"Claws Come Out": (-262, "Claws|Come Out"), "Thick Pelt": (-132, "Thick|Pelt"), "Bite Your Tongue": (0, "Bite Your|Tongue"), "The Howl": (132, "The|Howl"), "Bad Blood": (262, "Bad|Blood")},
        {"Feed": (-296, "Feed"), "Pounce": (-150, "Pounce"), "Come Back": (0, "Come|Back"), "Eyes Stay Yours": (150, "Eyes Stay|Yours"), "The Bite": (296, "The Bite")},
        {"Maul": (-296, "Maul"), "Nothing Holding It Back": (-150, "Nothing|Holding|It Back"), "Hackles Up": (0, "Hackles|Up"), "Old Fear": (150, "Old Fear"), "Turn on Them": (296, "Turn on|Them")},
        {"Bigger Than the Door": (-216, "Bigger|Than the|Door"), "It Knows My Name": (-52, "It Knows|My Name"), "The Beast Learns": (84, "The Beast|Learns"), "The Pack": (224, "The|Pack")}]
MOON_NODES = dict.fromkeys(n for sliver in MOON for n in sliver)
WOLF = ("M178 8L150 22C140 26 132 32 126 40L110 30L114 54C98 72 88 92 78 118C58 146 42 180 42 212C41 228 46 240 52 246C30 250 14 240 4 218C-2 246 22 266 54 264L118 264C120 255 112 251 102 251"
        "C110 238 116 226 122 212L128 264L154 264C154 256 148 251 142 250C147 220 147 190 142 164C151 140 151 116 146 92C150 78 156 66 163 56L178 40L156 45L187 19Z")


def _moon(t, tall, host):
    if tall:
        w, h, cy, r, bw, bh, size, form, cap, big = 366, 588, 272, 178, (60, 61, 61, 62), (24, 32, 42), 9.6, (183, 538, 236, 40), (183, 34, 236, 40), (14, 14.5)
    else:
        w, h, cy, r, bw, bh, size, form, cap, big = 1040, 1426, 720, 480, (148, 156, 156, 152), (62, 78, 98), 21, (520, 1346, 600, 92), (520, 86, 560, 92), (30, 31)
    cx, k, u = w / 2, r / 440, "mot" if tall else "mow"
    nodes, boxes, wedges, at, over = _nodes(t), {}, {}, {}, ""

    def edge(a, y):  # a: -1 the left rim, 1 the right one; y from the middle
        return cx + a * math.sqrt(max(0, r * r - y * y))

    def put(key, x, y, bx, by, lines, size, fill, label="", rad=12):
        n, lw = nodes[key], max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)
        size = round(min(size, (bx - (6 if tall else 14)) / lw), 1)
        a, b, q = x - bx / 2, y - by / 2, rad * (.45 if tall else 1)
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw * size / 2 - 2, "y": y - size * .58 * len(lines) - 1, "w": lw * size + 4, "h": size * 1.16 * len(lines) + 2, "chips": []}
        wedges[key] = [f"M{_d(a + q, b)}H{_n(a + bx - q)}Q{_d(a + bx, b, a + bx, b + q)}V{_n(b + by - q)}Q{_d(a + bx, b + by, a + bx - q, b + by)}H{_n(a + q)}Q{_d(a, b + by, a, b + by - q)}V{_n(b + q)}Q{_d(a, b, a + q, b)}Z", size, lines, fill]
        at[key] = (x, y)

    put("root", *form, ["Cursed Flesh"], big[0], "#27567a", "Form", 20)
    for c, sliver in enumerate(MOON):
        for key, (y, broken) in sliver.items():
            lines, y = broken.split("|"), y * k
            x = (edge(-1 + c / 2, y) + edge(-.5 + c / 2, y)) / 2
            put(key, x, cy + y, bw[c], bh[len(lines) - 1], lines, size, ("#16203c", "#26345f", "#54291a", "#7a1616")[c if key != "The Beast Learns" else 2], "Keystone" if nodes[key].get("keystone") else "")
    put("cap", *cap, ["The Last Moon"], big[1], "#5a0d0d", "Capstone", 30)

    # the sky, and the moon in it: a sliver brighter for every Tier
    roll = _ink.rolls(29)
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#070b18"/><stop offset=".6" stop-color="#131a33"/><stop offset="1" stop-color="#0a0a12"/></linearGradient>'
           f'<radialGradient id="{u}g" gradientUnits="userSpaceOnUse" cx="{_n(cx)}" cy="{cy}" r="{_n(r * 1.4)}"><stop offset=".66" stop-color="#ffe7b0" stop-opacity=".42"/><stop offset="1" stop-color="#ffe7b0" stop-opacity="0"/></radialGradient></defs>')
    art += _rect(0, 0, w, h, f"url(#{u})")
    for _ in range(50 if tall else 90):
        art += _circle(next(roll) * w, next(roll) * h * .85, (.5 + next(roll)) * (.8 if tall else 1.8), "#ffffff", f' opacity="{.2 + .4 * next(roll):.2f}"')
    art += _circle(cx, cy, r * 1.4, f"url(#{u}g)") + _circle(cx, cy, r, "#ffe9a8")

    def terminator(a, more=""):  # from the top of the moon to its foot, a of the way across
        return f"M{_d(cx, cy - r)}A{_n(max(.1, abs(a) * r))} {_n(r)} 0 0 {1 if a > 0 else 0} {_d(cx, cy + r)}" + more
    for a, colour in ((.5, "#d3c9a8"), (0, "#8f98ae"), (-.5, "#59668a")):
        art += _path(terminator(a, f"A{_n(r)} {_n(r)} 0 0 1 {_d(cx, cy - r)}Z"), "#ffffff", 1.2 if tall else 3, colour, ' stroke-opacity=".55"')
    for _ in range(22):
        a, q = next(roll) * math.tau, (r * .9) * math.sqrt(next(roll))
        size_ = r * (.03 + .07 * next(roll))
        art += _circle(cx + q * math.cos(a), cy + q * math.sin(a), size_, "#000000", ' opacity=".07"')
    art += _circle(cx, cy, r, "none", f' stroke="#fff6d8" stroke-width="{2 if tall else 5}"')
    # the hill, and the beast on it: its howl runs up the rim
    top, foot = form[1] - form[3] / 2, r * .8
    mouth = (edge(-1, foot), cy + foot)
    s = (top - mouth[1]) / 252
    art += _path(f"M0 {_n(top + 16 * s)}Q{_d(w * .25, top - 24 * s, w * .5, top - 10 * s)}Q{_d(w * .8, top + 4 * s, w, top - 40 * s)}V{h}H0Z", "none", 0, "#05060b")
    art += f'<path transform="translate({_n(mouth[0] - 180 * s)} {_n(top - 264 * s)}) scale({s:.3f})" d="{WOLF}" fill="#05060b" stroke="#ffe7b0" stroke-width="3" stroke-linejoin="round"/>'

    def rim(side, y0, y1, ln):  # along the rim, in short steps
        n = 26
        for i in range(1, n + 1):
            y = y0 + (y1 - y0) * (1 - math.cos(math.pi * i / n)) / 2
            ln.to(edge(side, y), cy + y)
        return ln
    edges = []
    for key in MOON[0]:
        x, y = at[key]
        edges.append(("root", key, False, rim(-1, foot, y - cy, _Line(*mouth)).to(x - bw[0] / 2, y)))
    for c, sliver in enumerate(MOON[1:], 1):
        for key in sliver:
            if len(nodes[key]["needs"]) != 1 or any(a["n"] not in MOON[c - 1] for a in nodes[key]["needs"][0]):
                raise ValueError(f"Howl of the Cursed: {key} must need one of the abilities a sliver to its left in MOON (hooks/tree_shapes.py)")
            for a in nodes[key]["needs"][0]:
                (x, y), (x1, y1) = at[a["n"]], at[key]
                edges.append((a["n"], key, False, _Line(x + bw[c - 1] / 2, y).to(x1 - bw[c] / 2, y1)))
    for key in (b["keystone"] for b in t["branches"]):
        x, y = at[key]
        edges.append((key, "cap", True, rim(1, y - cy, -r, _Line(x + bw[3] / 2, y).to(edge(1, y - cy), y)).to(cx, cap[1] + cap[3] / 2)))
    for colour, some, wide in (("#0a0f20", [e for e in edges if e[0] != "root" and not e[2]], 4.6 if tall else 12), ("#5f9fca", [e for e in edges if e[0] != "root" and not e[2]], 2.4 if tall else 6), ("#2f7fb0", [e for e in edges if e[0] == "root"], 5 if tall else 13), ("#a8700f", [e for e in edges if e[2]], 5 if tall else 13)):
        art += _path(" ".join(e[3].d for e in some), colour, wide, more=' stroke-linecap="round" stroke-linejoin="round"')
    edges = [{"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d} for a, b, gold, ln in edges]

    def say(x, y, lines, size, fill="#f0e6d2"):
        return "".join(_text(x, y + i * size * 1.35, ln, size, fill, serif=False, halo="", weight=600) for i, ln in enumerate(lines))
    q, y = (8, 73) if tall else (20, 184)
    for x, a, tier, name in zip((44, 122, 236, 314) if tall else (130, 330, 690, 890), (-.5, 0, .5, 1), ROMAN[1:], ("Crescent", "Half", "Nearly full", "Full")):
        mx = x - (24 if tall else 58)
        over += _circle(mx, y, q, "#232c4a", f' stroke="#fff6d8" stroke-width="{1 if tall else 2.4}"')
        over += _path(f"M{_d(mx, y - q)}A{q} {q} 0 0 0 {_d(mx, y + q)}A{_n(max(.1, abs(a) * q))} {q} 0 0 {0 if a > 0 else 1} {_d(mx, y - q)}Z", "none", 0, "#ffefc0")
        over += say(x + (6 if tall else 14), y - (2 if tall else 4), ["Tier " + tier], 9.4 if tall else 19, "#fff6e2") + say(x + (6 if tall else 14), y + (8 if tall else 16), [name], 8.4 if tall else 16, "#c9d8ff")
    x, y = (222, 472) if tall else (cx + 90, cy + r + 32)
    over += say(x, y, ["High: how strong the beast is.", "Middle: how much of you is left.", "Low: what the curse does to the rest."], 9.4 if tall else 18.5)
    over += say(cx, form[1] + form[3] / 2 + (14 if tall else 28), ["Start anywhere in the crescent. Nothing ever closes."], 10 if tall else 18, "#ffd98a")
    over += say(cx, cap[1] - cap[3] / 2 - (4 if tall else 12), ["Any two of the three gold ones open it."], 9.4 if tall else 18, "#ffd98a")
    look = dict(ac="#ffe2a0", ob="#ffc94d", ot="#241400", pb="#16203c", pl="#a9c3ff", ft="#ffffff", ln="#8fdcff")
    return _result("moon", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.7)


# ------------------------------------------------------------ Sword Law: six swings of one sword, each further forward

# The abilities on each swing, left to right: [the ability, its name in lines, what it does in lines, its colour]. The Form
# opens the whole first swing. After that a step forward carries on the way the swing was going and opens the ability one column over
# (SWING_AHEAD: [its place on its own swing, the place on the next]; the end of a row goes straight ahead), and each opens the next one along its swing, the way SWING_FLOW points: 1 is to the right, -1 to the left
# The four swings in the middle have a sixth ability where the cut ends, in gold. It makes the Form itself stronger and leads nowhere else
SWINGS = [[("Thought Is Slower", "Thought|Is Slower", "no Guard on|your first Strike", "blue"),
           ("Never Step Back", "Never|Step Back", "tougher, and|can’t be moved", "purple"),
           ("Naked Instrument", "Naked|Instrument", "+2 damage", "red"),
           ("Cut Through", "Cut|Through", "a Rush cuts|everyone there", "orange"),
           ("Wide Arc", "Wide|Arc", "hit everyone|at Close", "green")],
          [("The Hand Kills", "The Hand|Kills", "+1 damage", "gold"),
           ("Kill Your Master", "Kill Your|Master", "a hit makes|them hate you", "blue"),
           ("Weight of the Blade", "Weight of|the Blade", "clashing you|hurts them", "purple"),
           ("Let Us Cut God", "Let Us|Cut God", "your first hit|makes them bleed", "red"),
           ("Crowd Is a Wall", "Crowd|Is a Wall", "more foes,|harder to hit", "orange"),
           ("Break the Ground", "Break the|Ground", "smash cover|flat", "green")],
          [("Hatred Is a Leash", "Hatred|Is a Leash", "who hates you|can’t leave", "blue"),
           ("The Law Does Not Move", "The Law Does|Not Move", "+1 Armor", "purple"),
           ("Hungry for Blood", "Hungry|for Blood", "hit the bleeding|harder", "red"),
           ("They Shoot Their Friends", "They Shoot|Their Friends", "a crowd stops|arrows", "orange"),
           ("Wheel of Steel", "Wheel|of Steel", "areas throw|them back", "green"),
           ("Strength Is My God", "Strength|Is My God", "+1 damage", "gold")],
          [("Man and Sword", "Man and|Sword", "+1 damage", "gold"),
           ("No Hesitation", "No|Hesitation", "Strike each turn,|hit more often", "blue"),
           ("Soaked with Death", "Soaked|with Death", "hit harder|when hurt", "purple"),
           ("Splitting Blow", "Splitting|Blow", "one heavy|swing", "red"),
           ("Blade Without Fear", "Blade|Without Fear", "more foes,|more damage", "orange"),
           ("Cleaving Line", "Cleaving|Line", "a swing that|reaches Short", "green")],
          [("Half a Breath", "Half|a Breath", "a miss costs|half your Flame", "blue"),
           ("Break the Answer", "Break the|Answer", "clash them,|take their weapon", "purple"),
           ("Split the Mountain", "Split the|Mountain", "a clash can’t|stop it all", "red"),
           ("Take Its Skull", "Take|Its Skull", "a kill moves|you onward", "orange"),
           ("Grass Before the Scythe", "Grass Before|the Scythe", "areas deal|+2 damage", "green"),
           ("I Will Kill Him Too", "I Will Kill|Him Too", "+1 damage", "gold")],
          [("Fill Him with Death", "Fill Him|with Death", "your first hit|leaves each foe Dazed", "blue"),
           ("It Does What It Was Made For", "It Does What|It Was Made For", "even a miss|does damage", "purple red"),
           ("God of Shapes", "God of|Shapes", "areas deal|full damage", "orange green")]]
SWING_NODES = dict.fromkeys(s[0] for row in SWINGS for s in row)
SWING_FLOW = (0, -1, 1, -1, 1, -1)
SWING_TIER = (1, 2, 2, 3, 3, 4)  # Tiers II and III are a cut and the cut back
SWING_PATHS = ("BE FIRST", "STAND FIRM", "HIT HARD", "WADE IN", "HIT EVERYONE")  # what each column makes you better at
SWING_AHEAD = [[(i, min(max(i + way, 0), 4)) for i in range(5)] for way in (1, -1, 1, -1, 1)]  # a step carries on the way its swing was going, one column over
SWING_SPAN = [[(i, i + 1) for i in range(5)] for _ in range(5)] + [[(0, 2), (2, 4), (4, 5)]]  # how much of its swing each takes, in columns
for _i in (1, 3):
    SWING_SPAN[_i].insert(0, (-.95, 0))
    SWING_SPAN[_i + 1].append((5, 5.95))
SWING_LEAN, SWING_WIDE = (1.45, .95, .95, .95, .95, .45), 6.9  # where each swing's first column starts, so that a step leans the way it goes, and how wide the tree is, in columns
SWING_COLOURS = {"blue": "#7fb0dc", "purple": "#b79be0", "red": "#dd6457", "orange": "#dc9a4e", "green": "#8dbb74"}  # one for each column, in order
SWING_FORM = "#dcb04c"  # and for what makes the Form stronger


def _swings(t, tall, host):
    # one picture 1000 across. A phone gets the same one smaller, with only the names on the steel
    W, H, k, u, dark, bone, gold = 1150, 2488, .366 if tall else 1, "wt" if tall else "ww", "#0b0606", "#cbb78f", "#dcb04c"
    nodes, boxes, wedges, edges, needs = _nodes(t), {}, {}, [], {}
    R, tops, deep, form, cap = 1380, (1826, 1534, 1242, 950, 658, 312), (176, 176, 176, 176, 176, 214), 2054, (W / 2 - 410, 100, 820, 150)
    A = math.asin((W / 2 - 22) / R)
    main = [[s for s in row if s[3] != "gold"] for row in SWINGS]  # the five columns
    ang = lambda c, i: -A + (c + SWING_LEAN[i]) * 2 * A / SWING_WIDE
    at = lambda i, a, d: (W / 2 + (R - d) * math.sin(a), tops[i] + R - (R - d) * math.cos(a))  # d: how far in from the cutting edge
    line = lambda pts: "M" + "L".join(_d(*p) for p in pts)
    roll = _ink.rolls(5)

    def piece(i, c0, c1, d0, d1, z=1.0):
        """A slice of a swing. Its ends are arrowheads that point the way the swing goes."""
        h, a0, a1 = deep[i], ang(c0, i) + .0032, ang(c1, i) - .0032
        side = lambda a, ds: [_d(*(v * z for v in at(i, a + SWING_FLOW[i] * .013 * (1 - abs(2 * d / h - 1)), d))) for d in ds]
        ds = sorted({d0, d1} | ({h / 2} if d0 < h / 2 < d1 else set()))
        arc = lambda d, way, end: f"A{_n((R - d) * z)} {_n((R - d) * z)} 0 0 {way} {end}"
        right, left = side(a1, ds), side(a0, ds[::-1])
        return f"M{left[-1]}{arc(d0, 1, right[0])}L" + "L".join(right[1:]) + arc(d1, 0, left[0]) + "L" + "L".join(left[1:]) + "Z"

    def put(key, x, y, turn, lines, size, d, fill, label="", over=""):  # x, y: the middle of its name, in the picture's own numbers
        wide, size, a = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines), round(size * k, 1), abs(math.radians(turn))
        w, h = wide * size * (1.03 if tall else 1.08) + 2, size * 1.16 * len(lines) + 2
        lw, lh = w * math.cos(a) + h * math.sin(a) + 2, w * math.sin(a) + h * math.cos(a) + size * .2
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x * k - lw / 2, "y": y * k - lh / 2, "w": lw, "h": lh, "chips": []}
        wedges[key] = [d, size, lines, fill, "", over and f'<g transform="scale({k})">{over}</g>', round(turn, 1)]

    def arrow(p, q, fill):
        """A thin stroke that swells toward a narrow head."""
        (x0, y0), (x1, y1) = p, q
        l, a, z = math.hypot(x1 - x0, y1 - y0), math.degrees(math.atan2(x1 - x0, y0 - y1)), 1.5 if tall else 1
        return f'<path transform="translate({_d(x1, y1)}) rotate({a:.1f})" d="M0 0L{_n(8.5 * z)} {_n(27 * z)}L{_n(1.9 * z)} {_n(21 * z)}L{_n(.7 * z)} {_n(l)}H{_n(-.7 * z)}L{_n(-1.9 * z)} {_n(21 * z)}L{_n(-8.5 * z)} {_n(27 * z)}Z" fill="{fill}"/>'

    def way(a, b, p, q, gold=False):
        far = math.dist(p, q)
        q = tuple(v + (z - v) * (1 - 22 / far if far > 40 else 1) for v, z in zip(p, q))  # as far as the arrowhead
        edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": f"M{_d(*(v * k for v in p))}L{_d(*(v * k for v in q))}"})
        needs.setdefault(b, set()).add(a)

    say = lambda x, y, s, size, fill, weight=600, more="": f'<text x="{_n(x)}" y="{_n(y)}" text-anchor="middle" fill="{fill}" {more}style="font:{weight} {_n(size)}px Inter, system-ui, sans-serif">{s}</text>'

    # dark air, and what each swing leaves behind it: hairlines of torn air that thicken toward its end, and blood thrown off it
    art = (f'<g transform="scale({k})"><defs><linearGradient id="{u}bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2b0d0c"/><stop offset=".35" stop-color="#190a0a"/><stop offset="1" stop-color="#090607"/></linearGradient>'
           f'<linearGradient id="{u}st" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b9c0c9"/><stop offset=".3" stop-color="#6d7580"/><stop offset="1" stop-color="#24282f"/></linearGradient></defs>' + _rect(0, 0, W, H, f"url(#{u}bg)"))
    for i in range(6):
        f = SWING_FLOW[i] or 1
        q = lambda v: (-A - .12 + (2 * A + .24) * v) * f
        art += f'<path d="{line([at(i, q(j / 16), -2 - 58 * math.sin(math.pi * (j / 16) ** 2)) for j in range(17)] + [at(i, q(j / 16), 20) for j in range(16, -1, -1)])}Z" fill="#a8261c" opacity=".13"/>'
        for j in range(12 if tall else 26):
            far, v0 = 3 + 62 * next(roll) ** 1.6, next(roll) * .55
            v1 = min(1, v0 + .25 + .6 * next(roll))
            art += _path(line([at(i, q(v0 + (v1 - v0) * m / 8), -far * (.35 + .65 * m / 8)) for m in range(9)]), "#b23a2e" if j % 3 == 0 else "#cfc4b8", round((.5 + 1.1 * next(roll)) * (1.7 if tall else 1), 1), more=f' opacity="{.12 + .3 * next(roll):.2f}"')
        for j in range(30 if tall else 80):
            e, z, long = next(roll) ** .5, 1 + 3.6 * next(roll) ** 5, 1.2 + 2.6 * next(roll)
            a = f * (2 * A * e - A)
            x, y = at(i, a, -(4 + 66 * next(roll) ** 1.3) * (.35 + .65 * e))
            z *= 1.5 if tall else 1
            art += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{z * long:.1f}" ry="{z * .7:.1f}" transform="rotate({math.degrees(a) - f * 16:.0f} {x:.0f} {y:.0f})" fill="{"#a01d16" if j % 3 else "#6e120e"}"/>'
    # the Form: only a hilt, standing upright. The swings above it are its blade
    for c, (key, *_) in enumerate(SWINGS[0]):
        p, q = (W / 2 + (c - 2) * 74, form + 48), at(0, ang(c + .5, 0), deep[0] + 9)
        art += arrow(p, q, bone)
        way("root", key, p, q)
    bar, grip = form + 84, form + 204
    art += f'<g transform="translate({_n(W / 2 - 500)})">'
    guard = f"M250 {bar - 16}C330 {bar + 6} 420 {bar - 4} 500 {bar - 4}S670 {bar + 6} 750 {bar - 16}L762 {bar + 30}C680 {bar + 50} 600 {bar + 44} 500 {bar + 44}S320 {bar + 50} 238 {bar + 30}Z"
    art += f'<path d="M462 {grip - 30}H538L532 {H - 84}H468Z" fill="#1d100f" stroke="{dark}" stroke-width="3"/>'
    for way_ in (1, -1):  # the cord round the grip, crossed over itself
        art += _path("".join(f"M{500 - way_ * 34} {grip + j * 26}L{500 + way_ * 34} {grip + 26 + j * 26}" for j in range(int((H - 92 - grip) / 26))), "#6b3a2f", 5)
    art += f'<circle cx="500" cy="{H - 54}" r="33" fill="url(#{u}st)" stroke="{dark}" stroke-width="3"/><circle cx="500" cy="{H - 54}" r="17" fill="#150c0c" stroke="#8a929d" stroke-width="1.6"/>'
    art += f'<path d="{guard}" fill="url(#{u}st)" stroke="{dark}" stroke-width="3" stroke-linejoin="round"/><path d="M256 {bar - 10}C334 {bar + 11} 420 {bar + 1} 500 {bar + 1}S666 {bar + 11} 744 {bar - 10}" fill="none" stroke="#e6ebf0" stroke-width="1.6"/><path d="M470 {bar - 14}H530V{bar + 50}H470Z" fill="#2c3139" stroke="#8a929d" stroke-width="1.6"/></g>'
    # the steps forward
    for i, ahead in enumerate(SWING_AHEAD):
        for c, to in ahead:
            lean = 1 if at(i + 1, ang(to + .5, i + 1), 0)[0] > at(i, ang(c + .5, i), 0)[0] else -1
            near = 34 if 0 < i < 4 and to != c else -16  # these swings have their columns in line, so the step between them is a whole one
            p, q = at(i, ang(c + .5, i) + lean * near / R, -9), at(i + 1, ang(to + .5, i + 1) - lean * (near + 41 if near > 0 else 25) / R, deep[i + 1] + 9)
            art += arrow(p, q, gold if i == 4 else bone)
            way(main[i][c][0], main[i + 1][to // 2 if i == 4 else to][0], p, q, i == 4)
    for (key, *_), (c0, c1) in zip(SWINGS[5], SWING_SPAN[5]):  # any two of the last swing open the capstone
        p = at(5, (ang(c0, 5) + ang(c1, 5)) / 2, -9)
        q = (W / 2 + (p[0] - W / 2) * .62, cap[1] + cap[3] + 12)
        art += arrow(p, q, gold)
        way(key, "cap", p, q, True)
    art += "</g>"

    # the swings, and over them the way each one goes: an arrowhead on every join
    over = f'<g transform="scale({k})" pointer-events="none"><defs>' + "".join(f'<radialGradient id="{u}m{i}" gradientUnits="userSpaceOnUse" cx="{_n(W / 2)}" cy="{tops[i] + R}" r="{R}"><stop offset="{1 - deep[i] / R:.4f}" stop-color="#05070a" stop-opacity=".42"/><stop offset="{1 - 60 / R:.4f}" stop-color="#05070a" stop-opacity=".06"/><stop offset="{1 - 16 / R:.4f}" stop-color="#dfe7ef" stop-opacity=".1"/><stop offset="{1 - 5 / R:.4f}" stop-color="#dfe7ef" stop-opacity=".3"/><stop offset="{1 - 4 / R:.4f}" stop-color="#f2f6fa" stop-opacity=".85"/><stop offset="1" stop-color="#f2f6fa" stop-opacity=".85"/></radialGradient>' for i in range(6)) + "</defs>"
    for i, row in enumerate(SWINGS):
        h, last, f = deep[i], i == 5, SWING_FLOW[i]
        for (key, name, does, colour), (c0, c1) in zip(row, SWING_SPAN[i]):
            mid, lines, notes = (ang(c0, i) + ang(c1, i)) / 2, name.split("|"), [] if tall else does.split("|")
            wide = lambda ls: max(sum(_WIDTHS.get(c, .9) for c in s) for s in ls)
            words = name.replace("|", " ").split()
            if tall and not last and wide(lines) > (3 if colour == "gold" else 5.6) and len(words) > 2:  # a phone has room for a third line, and long names need it
                lines = min(([" ".join(words[:a]), " ".join(words[a:b]), " ".join(words[b:])] for a in range(1, len(words) - 1) for b in range(a + 1, len(words))), key=wide)
            room = (c1 - c0) * 980 / SWING_WIDE - 18 - (12 if last else 0) - (12 if tall and colour == "gold" else 0)
            size = min((46 if c1 - c0 > 1 else 38) if tall and last else 38 if last else 27 if tall and colour == "gold" else 32 if tall else 28, room / wide(lines) / (1.03 if tall else 1.08))
            note = min(23 if c1 - c0 > 1 else 19.5, room / wide(notes) / 1.02) if notes else 0
            high = len(lines) * size * 1.16 + len(notes) * note * 1.1
            tones = [SWING_COLOURS.get(c, SWING_FORM) for c in colour.split()]
            top, turn, lean = (h - 24 - high) / 2 + 2, math.degrees(mid), mid + f * .0085
            pic = f'<path d="{piece(i, c0, c1, 0, h)}" fill="url(#{u}m{i})"/>' + "".join(f'<path d="{piece(i, c0 + (c1 - c0) * j / len(tones), c0 + (c1 - c0) * (j + 1) / len(tones), h - (11 if tall else 7), h - 2)}" fill="{tone}"/>' for j, tone in enumerate(tones))
            if notes:
                x, y = at(i, lean, 0)
                if not last:
                    bx, by = at(i, mid + f * 6 / R, h - 13)
                    pic += f'<g transform="translate({_d(bx, by)}) rotate({turn:.1f})">' + say(0, 0, "THE FORM" if colour == "gold" else SWING_PATHS[c0], 12, tones[0], 700, 'letter-spacing="1.3" ') + "</g>"
                pic += f'<g transform="translate({_d(x, y)}) rotate({turn:.1f})">' + "".join(say(0, top + len(lines) * size * 1.16 + note * (1.1 * j + .9), s, note, "#b9bdc4", 500) for j, s in enumerate(notes)) + "</g>"
            put(key, *at(i, lean, top + len(lines) * size * .58), turn, lines, size, piece(i, c0, c1, 0, h, k), "#3a2f1b" if last else "#2b3038", "Keystone" if last else "", pic)
        for j in range(len(row) - 1) if f else ():
            a, (one, two) = ang(SWING_SPAN[i][j][1], i), (row[j][0], row[j + 1][0])[::f]
            x, y = at(i, a + f * .004, h - 20)
            over += f'<g transform="translate({_d(x, y)}) rotate({math.degrees(a):.1f}) scale({f * (1.7 if tall else 1)} {1.7 if tall else 1})"><path d="M-8 -10L11 0L-8 10L-3 0Z" fill="{gold}" stroke="{dark}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/></g>'
            way(one, two, at(i, a - f * .02, h - 20), at(i, a + f * .02, h - 20))
            edges[-1]["flat"] = True  # along the swing: the two touch, so there is no way to draw
        a = ang(2.1 if i == 5 else -.3 if i in (1, 3) else 5.3 if i in (2, 4) else (3.93 if tall else 3.97) if f < 0 else 1.05 if tall else 1, i)  # clear of the arrows
        x, y = at(i, a, -18)
        tier = f"TIER {ROMAN[SWING_TIER[i]]}"
        over += f'<g transform="translate({_d(x, y)}) rotate({math.degrees(a):.1f})">' + say(0, 0, tier + " \u27f6" if f > 0 else "\u27f5 " + tier if f < 0 else tier, 23 if tall else 18, "#d8c9ab", 600, f'letter-spacing="{1 if tall else 2}" stroke="{dark}" stroke-width="5" paint-order="stroke" stroke-linejoin="round" ') + "</g>"
    for key in SWING_NODES:  # the picture is its own list of needs, so it must say what the rules say
        if len(nodes[key]["needs"] or [1]) != 1 or ({a["n"] for a in nodes[key]["needs"][0]} if nodes[key]["needs"] else {"root"}) != needs[key]:
            raise ValueError(f"Sword Law: {key} must need one of the abilities that lead to it in SWINGS (hooks/tree_shapes.py): {', '.join(sorted(needs[key]))}")

    plate = lambda x, y, w, h: f"M{_d(x * k, y * k)}H{_n((x + w) * k)}V{_n((y + h) * k)}H{_n(x * k)}Z"
    a, b, w, h = W / 2 - 230, form + 128, 460, 88
    put("root", W / 2, b + h / 2, 0, ["Law of Shape"], 50 if tall else 44, plate(a, b, w, h), "#120a0a", "Form")
    a, b, w, h = cap
    put("cap", W / 2, b + 56, 0, ["The Nameless Technique"], 50 if tall else 45, plate(a, b, w, h), "#120a0a", "Capstone")
    if tall:
        over += say(W / 2, 40, "Step forward, or follow", 33, "#c9bca8", 500) + say(W / 2, 80, "the swing the way it points.", 33, "#c9bca8", 500) + say(W / 2, b + 118, "Tier V: any two from the last swing", 32, gold, 600)
    else:
        over += say(W / 2, 42, "Six swings, back and forth, each a step further.", 27, "#c9bca8", 500) + say(W / 2, 77, "Step forward, or follow the swing the way it points.", 27, "#c9bca8", 500)
        over += say(W / 2, b + 118, "Tier V. Any two from the last swing open it.", 23, gold, 600)
    look = dict(ac=gold, ob="#d3d9e0", ot=dark, pb="#2b3038", pl=dark, ft="#ece6da", ln="#f0dfb4")
    return _result("swings", W * k if k == 1 else round(W * k), round(H * k), boxes, {}, edges, art, over + "</g>", look, wedges=wedges, min=0.69)


# ------------------------------------------------------------ Sword Souls: one sword that comes down as thousands

# The swords in each row, left to right: [the ability, its name in lines, what it does in lines, its side]. Each one opens the
# two just below it, so its place says what it needs. In the last row each opens under two of the six above
RAIN = [[("Death Poetry", "Death|Poetry", "a kill cuts|one more foe", "red"), ("Hungry Steel", "Hungry|Steel", "cuts wounded|foes deeper", "red"),
         ("Quick Whistle", "Quick|Whistle", "first cut|bites deep", "gold"), ("Spinning Ward", "Spinning|Ward", "halve a hit,|cut them back", "blue")],
        [("Scatter the Field", "Scatter|the Field", "one swing,|many foes", "red"), ("Reaping Ring", "Reaping|Ring", "mow down|mobs", "red"),
         ("Drive Into the Sea", "Drive Into|the Sea", "knock them|flying", "gold"), ("Ride the Blade", "Ride the|Blade", "stand on it|and fly", "blue"), ("Red God", "Red|God", "arrows miss,|blades glance", "blue")],
        [("Wreck the Ground", "Wreck the|Ground", "ruin where|they stand", "red"), ("Devil-King's Thirst", "Devil-King's|Thirst", "kills|heal you", "red"),
         ("Blades in Orbit", "Blades|in Orbit", "cut everyone|around you", "gold"), ("Many Edges", "Many|Edges", "every cut|hits harder", "gold"),
         ("Will Alone", "Will|Alone", "silent, and|longer reach", "blue"), ("Woven Steel", "Woven|Steel", "close blows|hurt less", "blue")],
        [("Cleave the Mountain", "Cleave the|Mountain", "one swing to|the horizon", "red"), ("Crushing Weight", "Crushing|Weight", "pin a foe under|your blades", "gold"), ("Turn All Edges", "Turn All|Edges", "their blow|hits them", "blue")]]
RAIN_NODES = dict.fromkeys(s[0] for row in RAIN for s in row)
RAIN_SIDES = {"red": ("#ff6a4d", "#8e2113"), "gold": ("#ffc24a", "#7d4e08"), "blue": ("#6cb8ff", "#164a80")}


def _rain_blade(x, y, w, long, k=1.0):
    """The outline of a sword's blade, point down: (x, y) is the middle of its top. And its darker half."""
    h, sh = w / 2, y + long * .7
    e = h * .82  # the edges draw in slowly, then run to the point
    at = lambda *q: _d(q[0] * k, q[1] * k)
    right = f"C{at(x + h * .86, y + long * .25)} {at(x + e, y + long * .5)} {at(x + e, sh)}Q{at(x + e * .62, y + long * .86)} {at(x, y + long)}"
    left = f"Q{at(x - e * .62, y + long * .86)} {at(x - e, sh)}C{at(x - e, y + long * .5)} {at(x - h * .86, y + long * .25)} {at(x - h, y)}Z"
    return f"M{at(x - h, y)}L{at(x + h, y)}{right}{left}", f"M{at(x, y)}L{at(x + h, y)}{right}Z"


def _rain_sword(u, w, long, grip, side, great=False):
    """A whole sword, hanging from (0, 0): shining blade, brass guard, a wrapped grip and a gem in its side's colour."""
    lit, deep = RAIN_SIDES[side]
    h, k, dark, n = w / 2, w / 84, "#120608", "g" if great else "s"
    e, sh, gy, hw, r, g = h * .82, long * .7, -15 * k, 8.5 * k, 14 * k, 70 * k
    out, half = _rain_blade(0, 0, w, long)
    q = f'<path d="{out}" transform="translate({_d(6 * k, 9 * k)})" fill="#000" opacity=".5"/>' + _path(out, dark, round(5 * k, 1), f"url(#{u}{n}L)", ' stroke-linejoin="round"') + f'<path d="{half}" fill="url(#{u}{n}R)"/>'
    q += f'<path d="M{_d(-8 * k, 0)}V{_n(long * .62)}L{_d(0, long * .7)}L{_d(8 * k, long * .62)}V0Z" fill="#6f6a72" opacity=".55"/><path d="M{_d(8 * k, 0)}V{_n(long * .62)}" stroke="#fff" stroke-width="2" opacity=".7"/>'
    q += _path(f"M{_d(5 * k - h, 6)}C{_d(5 * k - h * .86, long * .25)} {_d(5 * k - e, long * .5)} {_d(5 * k - e, sh)}Q{_d(-e * .55, long * .86)} {_d(-3, long - 9)}", "#fff", round(3 * k, 1), more=' opacity=".9"')
    q += _rect(-hw, gy - grip, 2 * hw, grip + 4, deep, f' rx="4" stroke="{dark}" stroke-width="4"')
    q += _path("".join(f"M{_d(2 - hw, gy - grip + 5 + i * 8 * k)}l{_d(2 * hw - 4, 5 * k)}" for i in range(int((grip - 6) // (8 * k)))), lit, round(2.8 * k, 1))
    q += _circle(0, gy - grip - r + 4, r, f"url(#{u}brass)", f' stroke="{dark}" stroke-width="4"') + _circle(0, gy - grip - r + 4, r * .5, lit, f' stroke="{dark}" stroke-width="2"')
    # a guard whose arms curve down toward the point
    arm = lambda a: [(a * g, gy + 13 * k), (a * g * .62, gy - 9 * k), (a * 12 * k, gy - 6 * k), (a * g * .98, gy + 25 * k), (a * g * .86, gy + 22 * k), (a * g * .55, gy + 10 * k), (a * 14 * k, gy + 17 * k)]
    a, b = [[_d(*p) for p in arm(s)] for s in (-1, 1)]
    q += _path(f"M{a[0]}Q{a[1]} {a[2]}L{b[2]}Q{b[1]} {b[0]}Q{b[3]} {b[4]}Q{b[5]} {b[6]}L{_d(0, gy + 27 * k)}L{a[6]}Q{a[5]} {a[4]}Q{a[3]} {a[0]}Z", dark, 4, f"url(#{u}brass)", ' stroke-linejoin="round"')
    return q + _circle(0, gy + 6 * k, 6.5 * k, lit, f' stroke="{dark}" stroke-width="2.5"')


def _rain(t, tall, host):
    # one picture 1000 across. A phone gets the same one smaller, with only the names on the swords
    W, H, k, u = 1000, 2190, .366 if tall else 1, "rt" if tall else "rw"
    nodes, boxes, wedges = _nodes(t), {}, {}
    pitch, tops, ground = 163, (640, 975, 1310, 1670), 1978
    first, blade, great = (500, 268, 134, 262, 48), (84, 222, 36), (126, 330, 46)  # x, y; how wide, how long, its grip
    at = {}
    for i, row in enumerate(RAIN):
        for j, (key, *_) in enumerate(row):
            at[key] = (500 + (j - (len(row) - 1) / 2) * (2 * pitch if i == 3 else pitch), tops[i])

    def outlined(x, y, s, size, fill, weight=700):
        return (f'<text x="{_n(x)}" y="{_n(y)}" text-anchor="middle" fill="{fill}" stroke="#120608" stroke-width="{_n(size * .3)}" stroke-linejoin="round" paint-order="stroke" '
                f'style="font:{weight} {_n(size)}px Inter, system-ui, sans-serif">{s}</text>')

    def put(key, x, y, lines, size, d, fill, label="", pic=()):  # x, y: the middle of the top of its name, in the picture's own numbers
        wide, size = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines), round(size * k, 1)
        lw, lh = wide * size * (1.03 if tall else 1.1) + 4, size * 1.16 * len(lines) + 2 + size * .1  # and room for a font that runs taller
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x * k - lw / 2, "y": y * k - 1 - size * .05, "w": lw, "h": lh, "chips": []}
        wedges[key] = [d, size, lines, fill, *pic]

    # the dark overhead, burning lower down, and the mountain already split
    ramp = lambda name, x, y, stops: f'<linearGradient id="{u}{name}" x1="0" y1="0" x2="{x}" y2="{y}">' + "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + "</linearGradient>"
    little = "".join(f'<g id="{u}{i}"><path d="M-5 0H5V72L0 85L-5 72Z" fill="{c}"/><path d="M-13 -5H13V0H-13Z" fill="#c08a3e"/><path d="M-2.5 -20H2.5V-3H-2.5Z" fill="#3f86cc"/></g>' for i, c in enumerate(("#e9d9cc", "#f3e6d6", "#cbb6a5", "#a88f80")))
    art = (f'<g transform="scale({k})"><defs>' + ramp("sky", 0, 1, [(0, "#0c0a12"), (.35, "#2a0f16"), (.7, "#6e1c14"), (.9, "#c84a1c")])
           + f'<radialGradient id="{u}glow"><stop stop-color="#ffe9b8" stop-opacity=".75"/><stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/></radialGradient>{little}</defs>' + _rect(0, 0, W, H, f"url(#{u}sky)"))
    g = ground
    art += _path(f"M-10 {g + 30}L150 {g - 260}L290 {g - 410}L455 {g - 560}L484 {g - 330}L468 {g + 30}ZM1010 {g + 30}L870 {g - 240}L720 {g - 420}L560 {g - 545}L520 {g - 320}L540 {g + 30}Z", "#ff9a4a", 4, "#3a0f10", ' stroke-opacity=".45" opacity=".9"')
    # the rain: none at the top, thick at the bottom
    roll = _ink.rolls(7)
    drop = lambda i, x, y, long, turn, o: f'<use href="#{u}{i}" transform="translate({x:.0f} {y:.0f}) rotate({turn:.0f}) scale({long / 100:.2f})" opacity="{o:.2f}"/>'
    for _ in range(150 if tall else 330):
        f = next(roll) ** .5
        art += drop(0, 5 + 990 * next(roll), 420 + f * 1460, 30 + 34 * f, 14 * next(roll) - 7, .1 + .42 * f * f)
    art += f'<ellipse cx="500" cy="300" rx="330" ry="240" fill="url(#{u}glow)"/>'
    for _ in range(60 if tall else 110):
        art += drop(1 + int(3 * next(roll)), 1010 * next(roll) - 5, g - 40 - 52 * next(roll), 60 + 40 * next(roll), 32 * next(roll) - 16, .55 + .4 * next(roll))
    art += _path(f"M0 {g + 4}L90 {g - 12}L220 {g + 4}L360 {g - 10}L470 {g + 2}L500 {g + 22}L530 {g + 2}L650 {g - 12}L800 {g + 4}L910 {g - 10}L1000 {g + 2}V{H}H0Z", "none", 0, "#16080a")

    # the ways down: from near a sword's point to the pommel of the next
    edges, needs = [], {}
    def way(a, b, x0, y0, x1, y1, gold=False, back=True):
        nonlocal art
        my, mark = (y0 + y1) / 2, "#ffd24a" if gold else "#ffd98a"
        p = [(x0, y0), (x0, my + 8), (x1, my - 8), (x1, y1 - 13)]
        edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": "M{}C{} {} {}".format(*(_d(x * k, y * k) for x, y in p))})
        needs.setdefault(b, set()).add(a)
        if back:
            d = "M{}C{} {} {}".format(*(_d(*q) for q in p))
            art += _path(d, "#120608", 15, more=' stroke-linecap="round"') + _path(d, mark, 7, more=' stroke-linecap="round" opacity=".62"')
            art += f'<path d="M{_n(x1 - 13)} {_n(y1 - 20)}H{_n(x1 + 13)}L{_d(x1, y1)}Z" fill="{mark}" stroke="#120608" stroke-width="3" stroke-linejoin="round"/>'
    pommel = lambda y, s=1.0, grip=36: y - 15 * s - grip - 28 * s + 2
    for j, (key, *_) in enumerate(RAIN[0]):
        way("root", key, 500 + (j - 1.5) * 16, first[1] + first[3] - 26, at[key][0], pommel(tops[0]))
    for i in (0, 1):
        for j, (key, *_) in enumerate(RAIN[i]):
            for q in (0, 1):
                to = RAIN[i + 1][j + q][0]
                way(key, to, at[key][0] + (8 * q - 4), tops[i] + blade[1] - 12, at[to][0] + (12 - 24 * q), pommel(tops[i + 1]) + 3)
    for j, (key, *_) in enumerate(RAIN[2]):
        to = RAIN[3][j // 2][0]
        way(key, to, at[key][0], tops[2] + blade[1] - 12, at[to][0] + (26 * (j % 2) - 13), pommel(tops[3], 1.5, great[2]) + 4, True)
    for key, *_ in RAIN[3]:
        way(key, "cap", at[key][0], tops[3] + 200, at[key][0], ground + 25, True, False)
    art += "</g>"
    for key in RAIN_NODES:  # the picture is its own list of needs, so it must say what the rules say
        if len(nodes[key]["needs"] or [1]) != 1 or ({a["n"] for a in nodes[key]["needs"][0]} if nodes[key]["needs"] else {"root"}) != needs[key]:
            raise ValueError(f"Sword Souls: {key} must need one of the swords just above it in RAIN (hooks/tree_shapes.py): {', '.join(sorted(needs[key]))}")

    # the swords, and what's written on them
    made = {}

    def sword(key, x, y, w, long, grip, side, top, tier, tier_size, lines, size, does, does_size, label="", big=False):
        made.setdefault((side, big, w), _rain_sword(u, w, long, grip, side, big))
        size = min(size, (156 if tall else 150) * w / 84 / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines))
        tier_size, does = tier_size * (1.12 if tall else 1), [] if tall else does
        rows = [(tier, tier_size, RAIN_SIDES[side][0], 800)] + [(ln, size, None, 0) for ln in lines] + [(ln, does_size, "#ffe9c9", 700) for ln in does]
        wide, high = max(sum(_WIDTHS.get(c, .9) for c in s) * z for s, z, *_ in rows), sum(z * 1.12 for _, z, *_ in rows)
        if tall:
            top = max(top, long * .42 - high / 2)
        pic = f'<use href="#{u}{side}{int(w)}" x="{_n(x)}" y="{_n(y)}"/><rect x="{_n(x - wide / 2 - 26)}" y="{_n(y + top - 22)}" width="{_n(wide + 52)}" height="{_n(high + 44)}" fill="url(#{u}dim)"/>'
        over, now, name = "", y + top, 0
        for s, z, fill, weight in rows:
            if fill:
                over += outlined(x, now + z * .88, s, z, fill, weight)
            elif not name:
                name = now
            now += z * (1.12 if fill else 1.16)
        put(key, x, name, lines, size, _rain_blade(x, y, w, long, k)[0], "none", label, [f'<g transform="scale({k})">{pic}</g>', f'<g transform="scale({k})">{over}</g>'])

    sword("root", *first[:2], *first[2:], "blue", 34, "START HERE", 20, ["Answering", "Blade"], 32, ["the Form: one sword"], 20, "Form")
    for i, row in enumerate(RAIN):
        for key, name, does, side in row:
            big = i == 3
            sword(key, *at[key], *(great if big else blade), side, 46 if big else 24, ROMAN[i + 1], 21 if big else 18, name.split("|"), 36 if big else 26, does.split("|"), 23 if big else 19.5, "Keystone" if big else "", big)
    a, b, w, h, q = 90, ground + 12, 820, 150, 16
    P = lambda *z: _d(*(v * k for v in z))
    put("cap", 500, b + (28 if tall else 14), ["Blood Sated Sword Soul"], 42, f"M{P(a + q, b)}L{P(a + w - q, b)}Q{P(a + w, b)} {P(a + w, b + q)}L{P(a + w, b + h - q)}Q{P(a + w, b + h)} {P(a + w - q, b + h)}L{P(a + q, b + h)}Q{P(a, b + h)} {P(a, b + h - q)}L{P(a, b + q)}Q{P(a, b)} {P(a + q, b)}Z", "#7d150c", "Capstone")

    def say(x, y, s, size, fill, weight=600, anchor="middle"):
        return _text(x, y, s, size, fill, anchor, serif=False, halo="", weight=weight)
    over = f'<g transform="scale({k})" pointer-events="none"><defs>'
    for name, stops in (("sL", [(0, "#f7fbff"), (.5, "#b9c3d0")]), ("sR", [(0, "#8d98a8"), (1, "#5d6675")]), ("gL", [(0, "#fff6cf"), (.5, "#f3c04a")]), ("gR", [(0, "#c98a1c"), (1, "#8a5508")])):
        over += ramp(name, 1, 0, stops)
    over += ramp("brass", 0, 1, [(0, "#ffe9a6"), (.45, "#d79a35"), (1, "#7c4c10")]) + f'<radialGradient id="{u}dim"><stop stop-color="#120608" stop-opacity=".78"/><stop offset=".6" stop-color="#120608" stop-opacity=".62"/><stop offset="1" stop-color="#120608" stop-opacity="0"/></radialGradient>'
    over += "".join(f'<g id="{u}{side}{int(w)}">{svg}</g>' for (side, _, w), svg in made.items()) + "</defs>"
    if tall:
        over += say(500, 46, "One sword comes down as thousands.", 31, "#f3e2d2") + say(500, 90, "Each opens the two just below it.", 31, "#f3e2d2")
        over += say(500, b + 112, "Tier V. Any two of the three great swords open it.", 28, "#ffd24a", 700)
    else:
        over += say(500, 58, "You throw one sword, and it comes down as thousands.", 28, "#f3e2d2") + say(500, 96, "Each sword opens the two just below it.", 28, "#f3e2d2")
        over += say(500, b + 88, "every foe at once, with no space that isn't a sword", 25, "#ffe3c4") + say(500, b + 125, "Tier V. Any two of the three great swords open it.", 23, "#ffd24a", 700)
    for x, side, s in zip((185, 500, 815), RAIN_SIDES, ("Red destroys", "Gold commands", "Blue protects")):
        over += say(x, H - 12, s, 30 if tall else 26, RAIN_SIDES[side][0], 800)
    look = dict(ac="#fff3cf", ob="#b26f12", ot="#ffffff", pb="#1d0a0c", pl="#c9973f", ft="#ffffff", ln="#fff3cf")
    return _result("rain", round(W * k), round(H * k), boxes, {}, edges, art, over + "</g>", look, wedges=wedges, min=0.72)


# ------------------------------------------------------------ Vertigo Bullet: three grooves that spiral out from the gun

# The six stops on a groove, from the muzzle outward: how far from the middle, and how far round (of a picture 1000
# across). The other two grooves are the same, a third of a turn on. Every stop is a cartridge, spinning its own way.
SPIRAL_STOPS = [(196.7, 0), (249.5, .772), (295.9, 1.396), (334.5, 1.94), (366.5, 2.44), (400.1, 2.899)]
# each groove, and the ability at each stop: [the way its cartridge points, its name in lines, what it does]. The first two on
# a groove ricochet to the fourth and fifth on the one before it here
SPIRAL = [
    ("fist", "#e9a63a", {
        "Pistol-Whip": (0, "Pistol-|Whip", "bash and|dizzy them"), "Powder Burn": (300, "Powder|Burn", "hit harder|up close"),
        "Faster Than the Fist": (150, "Faster Than|the Fist", "you hit first"), "Juggler's Hands": (240, "Juggler's|Hands", "each hit spins,|then disarms"),
        "Both Barrels": (290, "Both|Barrels", "double your|wager"), "Point of Contact": (50, "Point of|Contact", "nobody can|answer it")}),
    ("will", "#ff6d5a", {
        "Round the Corner": (80, "Round the|Corner", "bullets curve"), "Call the Shot": (250, "Call the|Shot", "a sure|first Strike"),
        "Bullet Meets Bullet": (330, "Bullet Meets|Bullet", "spoil any|attack"), "Past Your Ear": (10, "Past|Your Ear", "a miss still|spins them"),
        "Fire Without Looking": (280, "Fire Without|Looking", "ignores Guard|and Armor"), "Will in the Bullet": (320, "Will in|the Bullet", "one shot,|two foes")}),
    ("spin", "#3fc7bd", {
        "Turn Them Round": (230, "Turn Them|Round", "a Press that|spins them"), "Spin Step": (190, "Spin|Step", "an extra step,|hard to hit"),
        "Slide Under": (40, "Slide|Under", "their miss|costs them"), "Sick to the Stomach": (140, "Sick to the|Stomach", "dizzy foes|miss you"),
        "Which Way Is Down": (60, "Which Way|Is Down", "stun a|dizzy foe"), "The Room Spins": (260, "The Room|Spins", "everyone near|gets dizzy")}),
]
SPIRAL_NODES = dict.fromkeys(k for *_, stops in SPIRAL for k in stops)
METALS = {"brass": "#4a2f0a #a87420 #ffe9a0 #d9a441 #8a5a14 #5a390c #a5772c", "copper": "#4a1e0c #a5532a #ffcfa6 #cf7a48 #8a4320 #54260f #9a5530",
          "nickel": "#3a4048 #8d97a3 #ffffff #c3ccd6 #7f8994 #474e57 #9aa4af", "fist": "#6b4300 #c98a10 #fff0b0 #ffc43a #b87a08 #7a4e00 #c99022",
          "will": "#5a0d08 #b52a1c #ffb5a6 #f0503c #a32417 #66110a #b8382a", "spin": "#043f3b #138a80 #c0fff6 #2fc2b6 #0f7a71 #064a45 #1c8f85"}


def _cartridge(u, tip, colour, case, side):
    """One cartridge lying along x with its nose to the right, 176 long, lit from above (side A) or from below (B)."""
    fill = lambda m: f'fill="url(#{u}{m}{side})"'
    nose, paint = "M30 -33C52 -32 74 -20 86 -5Q89 0 86 5C74 20 52 32 30 33Z", "M60 -26.5C71 -20 80 -12 86 -5Q89 0 86 5C80 12 71 20 60 26.5Q65 0 60 -26.5Z"
    body, rim = "M-72 -36H26Q31 -36 31 -32V32Q31 36 26 36H-72Z", "M-88 -33Q-88 -36 -85 -36H-81Q-79 -36 -79 -34V34Q-79 36 -81 36H-85Q-88 36 -88 33Z"
    dent, y = "M-79 -28H-75L-71 -35V35L-75 28H-79Z", -14 if side == "A" else 14
    whirl = "".join(f'<path d="M{_d(s * r * math.cos(a), s * r * math.sin(a))}A{r} {r} 0 0 0 {_d(s * r * math.cos(b), s * r * math.sin(b))}" fill="none" stroke="{colour}" stroke-width="{w}" stroke-linecap="round" opacity="{o}"/>'
                    for s in (1, -1) for r, a, b, w, o in ((84, -.22, -.62, 5, .55), (70, -.58, -.92, 4, .35)))
    return (f'<g id="{u}{tip}{case}{side}" stroke-linejoin="round">{whirl}<path d="{rim}{dent}{body}{nose}" fill="#0c0e12" stroke="#0c0e12" stroke-width="7"/>'
            f'<path d="{nose}" {fill("copper")}/><path d="{paint}" {fill(tip)}/><path d="{dent}" fill="#3a2a10"/><path d="{rim}{body}" {fill(case)}/>'
            '<path d="M-68 -36V36M22 -36V36" stroke="#000" stroke-width="1.6" opacity=".35"/><path d="M26 -36Q31 -36 31 -32V32Q31 36 26 36" fill="none" stroke="#000" stroke-width="2.4" opacity=".5"/>'
            f'<path d="M-64 {y}H16" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".6"/><path d="M38 {_n(y * .9)}Q60 {_n(y * .75)} 74 {_n(y * .4)}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/></g>')


def _spiral(t, tall, host):
    if tall:
        w, h, cy, k, small, plaque, py, foot = 366, 548, 249, .366, 9.8, (300, 50), 460, 509
    else:
        w, h, cy, k, small, plaque, py, foot = 1000, 1400, 664, 1, 23, (740, 116), 1232, 1330
    cx, rim, u, turn = w / 2, 487 * k, "vbt" if tall else "vbw", math.pi / 2 - SPIRAL_STOPS[-1][1]
    nodes, boxes, wedges, words = _nodes(t), {}, {}, []
    pol = lambda r, a: (cx + r * math.cos(a), cy + r * math.sin(a))
    start = lambda j: turn + j * math.tau / 3
    line = lambda pts: "M" + "L".join(_d(*q) for q in pts)

    def along(j, i, f):  # a point on groove j, f of the way from stop i to the next. Before the first stop is the muzzle
        if i < 0:
            return pol((75 + 121.7 * f) * k, start(j) - .5 * (1 - f) ** 1.4)
        got = []
        for q in (0, 1):
            p = [s[q] for s in SPIRAL_STOPS]
            p = [2 * p[0] - p[1]] + p + [2 * p[5] - p[4]]
            a, b, c, e = p[i:i + 4]
            got.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f * f + (3 * b - a - 3 * c + e) * f ** 3))
        return pol(got[0] * k, got[1] + start(j))

    def outlined(x, y, s, size, fill, weight=700):
        return (f'<text x="{_n(x)}" y="{_n(y)}" text-anchor="middle" fill="{fill}" stroke="#0c0e12" stroke-width="{_n(size * .3)}" stroke-linejoin="round" paint-order="stroke" '
                f'style="font:{weight} {size}px Inter, system-ui, sans-serif">{s}</text>')

    def put(key, x, y, lines, size, d, fill, label="", pic=()):
        lw, lh = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size + 4, size * 1.16 * len(lines) + 2
        lw, lh = lw + size * (1 if key == "cap" else .1), lh + size * (.1 if key == "cap" else 0)  # a little room, for a font that runs wider
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - lw / 2, "y": y - 1, "w": lw, "h": lh, "chips": []}
        wedges[key] = [d, size, lines, fill, *pic]

    # the dark, the city that stands round the rim, and the barrel with its rifling
    stops = (0, .12, .27, .42, .68, .9, 1)
    metal = "".join(f'<linearGradient id="{u}{m}{side}" x1="0" y1="0" x2="0" y2="1">' + "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in ramp) + "</linearGradient>"
                    for m, cs in METALS.items() for side, ramp in (("A", list(zip(stops, cs.split()))), ("B", [(round(1 - o, 2), c) for o, c in zip(stops, cs.split())][::-1])))
    art = (f'<defs><radialGradient id="{u}g" gradientUnits="userSpaceOnUse" cx="{_n(cx)}" cy="{cy}" r="{_n(940 * k)}"><stop stop-color="#2b3038"/><stop offset=".5" stop-color="#171a20"/><stop offset="1" stop-color="#0b0c10"/></radialGradient>'
           f'<radialGradient id="{u}b"><stop stop-color="#3a414c"/><stop offset=".75" stop-color="#23272f"/><stop offset="1" stop-color="#15181d"/></radialGradient>'
           f'<radialGradient id="{u}f"><stop stop-color="#fff3d0"/><stop offset=".45" stop-color="#ffc45a" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>'
           f'<radialGradient id="{u}s"><stop stop-color="#0c0e12" stop-opacity=".72"/><stop offset=".6" stop-color="#0c0e12" stop-opacity=".5"/><stop offset="1" stop-color="#0c0e12" stop-opacity="0"/></radialGradient>{metal}@</defs>')
    art += _rect(0, 0, w, h, f"url(#{u}g)")
    roll, city, lamps = _ink.rolls(12), "", ""
    for i in range(84):
        a, up, wide, top = i * 360 / 84, 18 + 56 * next(roll), 18 + 13 * next(roll), next(roll)
        roof = f"L0 {_n(-509 - up)}L{_n(wide / 2)} {_n(-487 - up)}" if top < .4 else f"Q0 {_n(-513 - up)} {_n(wide / 2)} {_n(-487 - up)}" if top < .55 else f"H{_n(wide / 2)}"
        city += f'<path transform="rotate({_n(a)})" d="M{_n(-wide / 2)} -485V{_n(-487 - up)}{roof}V-485Z"/>'
        lamps += f'<path transform="rotate({_n(a)})" d="' + "".join(f"M{_n((next(roll) - .5) * (wide - 10) - 2)} {_n(-493 - next(roll) * max(4, up - 14))}v-6h4v6z" for _ in (0, 1)) + '"/>'
    art += f'<g transform="translate({_n(cx)} {cy}) scale({k})"><g fill="#3a3448">{city}</g><g fill="#ffcf70" opacity=".8">{lamps}</g></g>'
    art += _circle(cx, cy, rim, f"url(#{u}b)", f' stroke="#ffe2a0" stroke-width="{_n(7 * k)}"')
    art += _path("".join(line([pol((90 + 393 * f / 14) * k, i * math.tau / 36 + 3.1 * (f / 14) ** .8) for f in range(15)]) for i in range(36)), "#ffffff", round(2 * k, 1), more=' opacity=".055"')
    art += _circle(cx, cy, 150 * k, f"url(#{u}f)", ' opacity=".5"')

    # the cartridges
    at, pics, made, sizes = {}, {}, {}, {"tier": 7 if tall else 15, "does": 17}
    for j, (tip, colour, stop) in enumerate(SPIRAL):
        for i, (key, (way, name, does)) in enumerate(stop.items()):
            last, a = i == 5, math.radians(way)
            x, y = at[key] = pol(SPIRAL_STOPS[i][0] * k, SPIRAL_STOPS[i][1] + start(j))
            z, case, side = k * (1.08 if last else 1), "nickel" if last else "brass", "A" if .85 * math.cos(a) - .5 * math.sin(a) > 0 else "B"
            made.setdefault((tip, case, side), _cartridge(u, tip, colour, case, side))
            lines, does = name.split("|"), [] if tall else does.split("|")
            size = round(min(small * (1.13 if last and not tall else 1), (66 if tall else 140) / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)), 1)
            tot = sizes["tier"] * 1.1 + size * 1.16 * len(lines) + sizes["does"] * 1.08 * len(does)
            top = y - tot / 2
            move = f'transform="translate({_d(x, y)}) rotate({way}) scale({round(z, 3)})"'
            pic = f'<path d="M-88 -36H30C52 -32 74 -20 88 0C74 20 52 32 30 36H-88Z" transform="translate({_d(x + 5 * k, y + 9 * k)}) rotate({way}) scale({round(z * 1.05, 3)})" fill="#000" opacity=".45"/>'
            pic += f'<use href="#{u}{tip}{case}{side}" {move}/>'
            wide = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size
            tx = x + {"Round the Corner": -4, "Juggler's Hands": 4}.get(key, 0) * tall  # two names side by side step apart on a phone
            pic += f'<ellipse cx="{_n(tx)}" cy="{_n(y)}" rx="{_n(wide * .72)}" ry="{_n(tot * .66)}" fill="url(#{u}s)"/>'
            does_it = outlined(tx, top + sizes["tier"] * .88, ROMAN[nodes[key]["tier"]], sizes["tier"], "#ffd98a", 800)
            low = top + sizes["tier"] * 1.1 + size * 1.16 * len(lines)
            for q, ln in enumerate(does):
                does_it += outlined(tx, low + sizes["does"] * (.9 + 1.08 * q), ln, sizes["does"], "#ffe9bf")
            turned = lambda p, q: _d(x + z * (p * math.cos(a) - q * math.sin(a)), y + z * (p * math.sin(a) + q * math.cos(a)))
            put(key, tx, top + sizes["tier"] * 1.1, lines, size, "M" + "L".join(turned(*q) for q in ((-90, -38), (30, -37), (54, -32), (76, -20), (90, 0), (76, 20), (54, 32), (30, 37), (-90, 38))) + "Z",
                "none", "Keystone" if last else "", [pic, does_it])
            words.append((tx - wide / 2, tx + wide / 2, top, top + tot))
    art = art.replace("@", "".join(made.values()))

    # the grooves, lit from muzzle to rim
    edges, over = [], ""
    keys = [list(stop) for *_, stop in SPIRAL]
    drawn = {}
    for j, (tip, colour, _) in enumerate(SPIRAL):
        pts = [[along(j, i, f / 14) for f in range(15)] for i in range(-1, 5)]
        run = line([q for part in pts for q in part])
        end = SPIRAL_STOPS[5][1] + start(j)
        art += _path(run, "#0c0e12", _n(36 * k)) + _path(run, colour, _n(24 * k)) + _path(line([pol(SPIRAL_STOPS[5][0] * k, end), pol(rim, end)]), "#ffe2a0", _n(22 * k))
        for i, part in enumerate(pts):
            ln = _Line(*part[0])
            for q in part[1:]:
                ln.to(*q)
            edges.append((keys[j][i - 1] if i else "root", keys[j][i], False, ln))
            for f in (.42, .58) if i else (.3,):
                (x, y), (x1, y1) = along(j, i - 1, f), along(j, i - 1, f + .02)
                art += f'<path d="M-10 -9.5L8 0L-10 9.5L-4.5 0Z" transform="translate({_d(x, y)}) rotate({_n(math.degrees(math.atan2(y1 - y, x1 - x)))}) scale({k})" fill="#0c0e12"/>'
        # out to the rim, and along it to the foot
        ln, a, n = _Line(*at[keys[j][5]]).to(*pol(rim, end)), end % math.tau, 26
        go = (math.pi / 2 - a + math.pi) % math.tau - math.pi
        if abs(go) > .01:
            for i in range(1, n + 1):
                ln.to(*pol(rim, a + go * i / n))
        edges.append((keys[j][5], "cap", True, ln.to(cx, py - plaque[1] / 2)))
        # the first two bounce out to the groove outside them. The arrow stands where it hides no words
        for i in (0, 1):
            to = keys[(j + 2) % 3][i + 3]
            (x, y), (x1, y1) = at[keys[j][i]], at[to]
            a = math.atan2(y1 - y, x1 - x)
            c, s, mx, my = math.cos(a), math.sin(a), (x + x1) / 2, (y + y1) / 2
            put_at = lambda p, q: (mx + k * (c * p - s * q), my + k * (s * p + c * q))

            def room(p, q):
                out = 0
                for f, g in ((-14, 0), (0, 0), (0, 16), (0, -16), (14, 0)):
                    X, Y = put_at(p + f, q + g)
                    out += min(0, min(math.hypot(max(0, l - X, X - r), max(0, u_ - Y, Y - b)) for l, r, u_, b in words) / k - 5)
                return out * 8 - abs(q) * .5 - abs(p)
            _, p, q = max((room(p, q), p, q) for p in range(-16, 17, 4) for q in range(-60, 61, 4))
            over += (f'<g transform="translate({_d(*put_at(p, q))}) rotate({_n(math.degrees(a))}) scale({k})" stroke-linejoin="round"><path d="M-19 0H-2" stroke="#0c0e12" stroke-width="19"/>'
                     '<path d="M-8 -20L20 0L-8 20Z" fill="#fff" stroke="#0c0e12" stroke-width="4"/><path d="M-17 0H0" stroke="#fff" stroke-width="11"/></g>')
            edges.append((keys[j][i], to, False, _Line(x, y).to(x1, y1)))
    for a, b, *_ in edges:
        drawn.setdefault(b, set()).add(a)
    for key in SPIRAL_NODES:  # the picture is its own list of needs, so it must say what the rules say
        if len(nodes[key]["needs"] or [1]) != 1 or {a["n"] for g in nodes[key]["needs"] for a in g} | (set() if nodes[key]["needs"] else {"root"}) != drawn[key]:
            raise ValueError(f"Vertigo Bullet: {key} must need the ability before it on its groove in SPIRAL, or the one that ricochets to it (hooks/tree_shapes.py)")

    # the muzzle, and the ring's own plaque
    r = 80 * k
    put("root", cx, cy - (8 if tall else 24), ["Barrel to", "the Chest"], 9.4 if tall else 25, f"M{_d(cx - r, cy)}A{_n(r)} {_n(r)} 0 1 1 {_d(cx + r, cy)}A{_n(r)} {_n(r)} 0 1 1 {_d(cx - r, cy)}Z", "#fff6df", "Form")
    a, b, q = cx - plaque[0] / 2, py - plaque[1] / 2, 12 if tall else 28
    art += _path(f"M{_n(cx)} {_n(cy + rim)}V{_n(b + 4)}", "#ffe2a0", _n(48 * k))
    put("cap", cx, b + (6 if tall else 16), ["The World Turns Round the Gun"], 15 if tall else 36,
        f"M{_d(a + q, b)}H{_n(a + plaque[0] - q)}q{_d(q, 0, q, q)}v{_n(plaque[1] - 2 * q)}q{_d(0, q, -q, q)}H{_n(a + q)}q{_d(-q, 0, -q, -q)}v{_n(2 * q - plaque[1])}q{_d(0, -q, q, -q)}Z", "#fffaf0", "Capstone")

    def say(x, y, s, size, fill="#f0e2cb", weight=600):
        return _text(x, y, s, size, fill, serif=False, halo="", weight=weight)
    over += say(cx, cy - (11 if tall else 38), "START HERE", 6.4 if tall else 15.5, "#a05a00", 800) + ("" if tall else say(cx, cy + 50, "the Form", 17, "#5a3a10"))
    over += say(cx, py + (17 if tall else 38), "The outer ring. Any one keystone opens it.", 10.4 if tall else 22, "#5a3a00")
    for i, s in enumerate(("Start at the gun and follow a groove outward.", "A white arrow is a ricochet: a shortcut to another groove.")):
        over += say(cx, (14 + 15 * i) if tall else 36 + 34 * i, s, 11.4 if tall else 25)
    for x, colour, name, what in zip((66, 183, 298) if tall else (185, 485, 805), ("#e9a63a", "#3fc7bd", "#ff6d5a"), ("Gold", "Teal", "Red"), ("the gun is a fist", "make them dizzy", "the bullet has a will")):
        over += say(x, foot, name, 12 if tall else 26, colour, 800) + say(x, foot + (15 if tall else 32), what, 10.4 if tall else 22)
    look = dict(ac="#fffbe9", ob="#ffc94d", ot="#ffffff", pb="#23272f", pl="#8a6a35", ft="#ffffff", ln="#ffffff")
    edges = [{"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d} for a, b, gold, ln in edges]
    return _result("spiral", w, h, boxes, {}, edges, art, f'<g pointer-events="none">{over}</g>', look, wedges=wedges, min=0.72)


# ------------------------------------------------------------ Flying Snow: a snowflake

# Six arms, Tiers I to IV from the centre out: how far right (or left) of it, and how far up (or down).
# Straight arms first, then slanted ones.
FLAKE_WIDE = ([(0, 134), (0, 236), (0, 338), (0, 446)], [(146, 84), (248, 146), (350, 208), (450, 274)])
FLAKE_TALL = ([(0, 80), (0, 146), (0, 212), (0, 284)], [(79, 96), (122, 156), (144, 216), (134, 286)])
FLAKE_ARMS = {  # right 1, left -1; up -1, down 1
    ("Fingertip Push", "High Ground Always", "Leap the Field", "Flight"): (0, -1),
    ("Highest Branch", "Weightless Blade", "Snow Settles", "Light Again"): (1, -1),
    ("Lost in the Snow", "Wind's Ear", "Nothing to Strike", "Storm Rider"): (1, 1),
    ("Descend", "Fall on Them", "Into the Ground", "Avalanche"): (0, 1),
    ("Mock and Bound", "The Harder They Swing", "Lead Them a Dance", "Laughing All the Way"): (-1, 1),
    ("On One Leaf", "Drift Aside", "Tired of Chasing", "You Can't Hit Snow"): (-1, -1)}
FLAKE_NODES = [n for arm in FLAKE_ARMS for n in arm]


def _flake(t, tall, host):
    w, h, cx, cy = (366, 768, 183, 364) if tall else (1120, 1220, 560, 560)
    size = dict(TALL, w=74, font=9.2, name=11.5) if tall else dict(WIDE, w=150)
    at = {"root": (cx, cy), "cap": (cx, h - (32 if tall else 60))}
    for arm, (dx, dy) in FLAKE_ARMS.items():
        for n, (x, y) in zip(arm, (FLAKE_TALL if tall else FLAKE_WIDE)[1 if dx else 0]):
            at[n] = (cx + dx * x, cy + dy * y)
    boxes, chips = _boxes(t, at, size, host)
    boxes["root"]["label"] = "Start here"
    for T in range(1, 5):  # every arm the same, however long its names are
        row = [b for b in boxes.values() if b["tier"] == T]
        for b in row:
            b["y"], b["h"] = b["y"] + b["h"] / 2, max(q["h"] for q in row)
            b["y"] -= b["h"] / 2
    u, s = ("flt", .42) if tall else ("flw", 1)
    art = (f'<defs><radialGradient id="{u}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{_n(h * .56)}"><stop offset="0" stop-color="#3b6d96"/>'
           '<stop offset=".5" stop-color="#1b3a58"/><stop offset="1" stop-color="#0a1624"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u})")
    rnd = _ink.rolls(11)
    for _ in range(14 if tall else 26):  # snow, the same in all four corners
        x, y, r, o = next(rnd) * w * .48, next(rnd) * cy * .97, (1 + 2 * next(rnd)) * (.6 if tall else 1), .12 + .24 * next(rnd)
        art += "".join(_circle(cx + p * x, cy + q * y, r, "#ffffff", f' opacity="{o:.2f}"') for p in (1, -1) for q in (1, -1))
    # the crystal: its arms, the spurs at the tips, and a fern of ice in each open side
    ice = "".join("M" + " L".join(_d(*at[n]) for n in ("root",) + arm) for arm in FLAKE_ARMS)
    spurs = ""

    def spur(x, y, angle, n):
        nonlocal spurs
        for q in (55, -55):
            a = math.radians(angle + q)
            spurs += f"M{_d(x, y)} L{_d(x + n * math.cos(a), y + n * math.sin(a))}"
    for arm, (dx, dy) in FLAKE_ARMS.items():
        (x0, y0), (x1, y1) = at[arm[2]], at[arm[3]]
        out = math.degrees(math.atan2(y1 - y0, x1 - x0)) if not (tall and dx) else dy * 90
        spur((x0 + x1) / 2, (y0 + y1) / 2, out, 46 if tall and not dx else 34 if tall else 118)
    for d in (1, -1):
        x0, reach, gaps = (cx + d * 50, 104, ((34, 26), (62, 22), (86, 14))) if tall else (cx + d * 90, 400, ((150, 62), (230, 74), (310, 52)))
        spurs += f"M{_d(x0, cy)} H{_n(x0 + d * reach)}"
        for g, n in gaps:
            spurs += "".join(f"M{_d(x0 + d * g, cy)} l{_d(d * n * .5, q * n * .87)}" for q in (1, -1))
    def stroke(p, colour, wide, o): return _path(p, colour, wide, more=f' opacity="{o}" stroke-linecap="round" stroke-linejoin="round"')
    art += stroke(spurs, "#d6ecff", 10 * s, .45) + stroke(ice, "#d6ecff", 30 * s, .28)
    art += stroke("M" + " L".join(_d(*at[arm[1]]) for arm in FLAKE_ARMS) + " Z", "#ffd98a", 13 * s, .3)
    art += _path(" ".join(f"{'L' if i else 'M'}{_d(cx + e * math.cos(math.radians(60 * i + 30)), cy + e * math.sin(math.radians(60 * i + 30)))}" for e in [52 if tall else 104] for i in range(6)) + " Z",
                 "#ffd98a", 7 * s, "#dcefff")
    gold = {arm[3] for arm in FLAKE_ARMS} | {"cap", "root"}
    for n, b in boxes.items():
        e = 1.8 if tall else 3.5
        art += _rect(b["x"] - e, b["y"] - e, b["w"] + 2 * e, b["h"] + 2 * e, "#ffd98a" if n in gold else "#8cc8f5", f' rx="{7 if tall else 9}"')
    # the ring is dotted: it's another way in. The six tips don't each get a line to the capstone, which says so in words
    ring = {arm[1] for arm in FLAKE_ARMS}
    edges = [{"from": a, "to": b, "dotted": a in ring and b in ring, "gold": a in ring and b in ring, "d": _Line(*at[a]).to(*at[b]).d} for a, b, _, _ in _links(t, host) if b != "cap"]
    over = ""
    says = ["Start in the middle and grow outward.", "Each ability opens the ones it\u2019s joined to."]
    for i, ln in enumerate(says):
        over += _text(cx, 17 + 14 * i if tall else 36 + 25 * i, ln, 10.5 if tall else 18, "#eaf5ff")
    over += _text(cx, boxes["cap"]["y"] - (9 if tall else 18), "Any two of the six gold tips open the last one", 10.5 if tall else 18, "#ffe2a8")
    look = dict(ac="#ffe2a0", ob="#a8620f", ot="#ffffff", pb="#0f2740", pl="#0f2740", ft="#f3f9ff", ln="#e6f4ff", **({"fs": "9.2px"} if tall else {}))
    return _result("flake", w, h, boxes, chips, edges, art, over, look)


# ------------------------------------------------------------ Demon Flips the Cart: a fire that climbs to the cart it throws

# [across and down on a picture 900 wide and 2010 high, its name in lines, what it is in a few words]
FIRE = {"One Finger": (98, 1520, "One|Finger", "lift anything"), "By the Belt": (274, 1572, "By the|Belt", "hit, then throw"), "Eat Like Three": (450, 1596, "Eat Like|Three", "more from food"),
        "Steaming Body": (626, 1572, "Steaming|Body", "hard to hit"), "Burning Sweat": (802, 1520, "Burning|Sweat", "scald them all"),
        "Hurl a Man": (120, 1210, "Hurl|a Man", "throw him far"), "Ox in the Arms": (304, 1262, "Ox in|the Arms", "swing him"), "Clog the Bridge": (484, 1276, "Clog the|Bridge", "nobody passes"),
        "Hot to Touch": (648, 1232, "Hot to|Touch", "burned on you"), "Empty Belly": (808, 1165, "Empty|Belly", "starve, hit hard"),
        "House-Sized Boulder": (96, 890, "House-Sized|Boulder", "hit a crowd"), "Man Into Men": (276, 950, "Man Into|Men", "both get hurt"), "Dead Men and Horses": (458, 966, "Dead Men|and Horses", "a wall of them"),
        "Steam Cloud": (632, 926, "Steam|Cloud", "blind them"), "Fire in the Belly": (806, 846, "Fire in|the Belly", "the fire spreads"),
        "Throw the Ship": (188, 622, "Throw|the Ship", "bury a crowd"), "Shoulder It": (516, 640, "Shoulder|It", "take their hit"), "Last Meal": (792, 520, "Last|Meal", "burn it all down")}
FIRE_CART = {"Throw the Ship": (235, 372), "Shoulder It": (470, 360), "Last Meal": (736, 346)}  # where each keystone catches the cart


def _fire(t, tall, host):
    w, h, kx, ky, k = (366, 908, .4067, .44, .42) if tall else (900, 2010, 1, 1, 1)
    u, cx, nodes, boxes, wedges, over, edges, dark = "flt" if tall else "flw", w / 2, _nodes(t), {}, {}, "", [], "#4a1003"
    A, B, body, core = 82 * k, 70 * k, ("", "#ffc957", "#ffa93f", "#ff8a3b", "#fb6f50"), ("", "#fff0b0", "#ffdc84", "#ffc27a", "#ffb08a")
    at = {n: (v[0] * kx, v[1] * ky) for n, v in FIRE.items()}

    def say(x, y, s, z, fill="#fff0d6", weight=700, serif=False, halo="#2a0c05"):
        return _text(x, y, s, z, fill, anchor="middle", serif=serif, halo=halo, weight=weight)

    def bulb(x, y, wag):  # one flame: round below, small licks at the shoulders. Its tips are the tongues it lights others with
        # it starts and ends at the shoulders, so that .fire .wg.open in creator.css can leave them out of the outline
        p = [(26, -72), (44, -64), (48, -66), (70 + wag, -82), (64, -40), (84, -22), (82, 6), (82, 52), (45, 74), (0, 74), (-45, 74), (-82, 52), (-82, 6),
             (-84, -22), (-66, -46), (-66 + wag, -98), (-50, -72), (-44, -64), (-26, -72)]
        q = [_d(x + a * k, y + b * k) for a, b in p]
        return f"M{q[0]}" + "".join("C" + " ".join(q[i:i + 3]) for i in range(1, 19, 3)) + "Z"

    def tongue(x0, y0, x1, y1, foot, lick):  # a lick of flame, from a wide foot to a point that touches the next one
        foot, lick, dy = foot * k, lick * k, y0 - y1
        (ax, ay), (bx, by) = (x0 + (x1 - x0) * .05 - lick, y0 - dy * .45), (x1 + lick, y1 + dy * .42)
        return (f"M{_d(x0 - foot, y0)}C{_d(ax - foot * .75, ay)} {_d(bx - foot * .32, by)} {_d(x1, y1)}"
                f"C{_d(bx + foot * .42, by + 8 * k)} {_d(ax + foot * .8, ay)} {_d(x0 + foot, y0)}Z")

    def leaf(x0, y0, x1, y1, foot, lick):  # the bright heart of a tongue, thin at both ends
        foot, lick, dy = foot * k, lick * k, y0 - y1
        return (f"M{_d(x0, y0)}C{_d(x0 - lick - foot, y0 - dy * .4)} {_d(x1 + lick - foot * .4, y1 + dy * .42)} {_d(x1, y1)}"
                f"C{_d(x1 + lick + foot * .5, y1 + dy * .45)} {_d(x0 - lick + foot, y0 - dy * .4)} {_d(x0, y0)}Z")

    def put(key, x, y, lines, z, d, fill, label="", room=999):
        long = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)
        z = round(min(z, room / long), 1)
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - long * z / 2 - 2, "y": y - z * .58 * len(lines) - 2, "w": long * z + 4, "h": z * 1.16 * len(lines) + 4, "chips": []}
        wedges[key] = [d, z, lines, fill]

    # ---- the night, and the light of the fire
    roll, ey = _ink.rolls(5), 1720 * ky
    art = (f'<defs><linearGradient id="{u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0c0a10"/><stop offset=".5" stop-color="#1c0d0c"/><stop offset="1" stop-color="#3a1206"/></linearGradient>'
           f'<radialGradient id="{u}" gradientUnits="userSpaceOnUse" cx="{_n(cx)}" cy="{_n(ey)}" r="{_n(1150 * ky)}"><stop stop-color="#ff7a1a" stop-opacity=".62"/><stop offset=".55" stop-color="#b52a08" stop-opacity=".28"/><stop offset="1" stop-color="#b52a08" stop-opacity="0"/></radialGradient></defs>'
           + _rect(0, 0, w, h, f"url(#{u}b)") + _rect(0, 0, w, h, f"url(#{u})"))
    for _ in range(60 if tall else 120):
        art += _circle(next(roll) * w, (330 + next(roll) * 1450) * ky, (1.4 + 2 * next(roll)) * (.5 if tall else 1), "#ffc062", f' opacity="{.25 + .5 * next(roll):.2f}"')

    # ---- the cart, upside down in the air. Its bed is the capstone
    def tilt(x, y):  # places on the cart, tipped a little
        a = math.radians(-3)
        x, y = x - 450, y - 270
        return (450 + x * math.cos(a) - y * math.sin(a)) * kx, (288 + x * math.sin(a) + y * math.cos(a)) * ky
    for wx in (196, 704):
        x, y = tilt(wx, 194)
        r = 50 * k
        art += _circle(x, y, r, "none", f' stroke="#1a0c06" stroke-width="{_n(22 * k)}"') + _circle(x, y, r, "none", f' stroke="#b87333" stroke-width="{_n(13 * k)}"')
        art += _path("".join(f"M{_d(x, y)}L{_d(x + r * math.cos(i * math.pi / 4 + .2), y + r * math.sin(i * math.pi / 4 + .2))}" for i in range(8)), "#b87333", 7 * k) + _circle(x, y, 13 * k, "#ffd25c", f' stroke="#1a0c06" stroke-width="{_n(4 * k)}"')
    art += _path(f"M{_d(*tilt(756, 262))}L{_d(*tilt(892, 218))}M{_d(*tilt(756, 292))}L{_d(*tilt(892, 250))}", "#8a5426", 13 * k, more=' stroke-linecap="round"')

    # ---- the tongues: up from the coals, from flame to flame, and on to the cart
    need, flames = {}, []
    for n in t["nodes"]:
        name = n["name"]
        need[name] = [x["n"] for g in n["needs"] for x in g]
        if len(n["needs"]) != 1 or any(x["t"] for x in n["needs"][0]) or (need[name] == ["root"]) != (n["tier"] == 1) or any(x != "root" and nodes[x]["tier"] != n["tier"] - 1 for x in need[name]):
            raise ValueError(f"Demon Flips the Cart: {name} must be lit by the coals at Tier I, or by a flame one Tier below it (hooks/tree_shapes.py)")
        for a in need[name]:
            (x, y), T = at[name], n["tier"]
            if a == "root":
                x0 = 450 * kx + (x - 450 * kx) * .86
                flames.append((a, name, False, 1, (x0, 1806 * ky, x, y + B, 46, 10 if x >= cx else -10)))
            else:
                (xa, ya), d = at[a], at[name][0] - at[a][0]
                flames.append((a, name, False, T - 1, (xa + max(-27 * k, min(27 * k, d * .3)), ya - 40 * k, x - max(-32 * k, min(32 * k, d * .22)), y + B, 44, 14 if d >= 0 else -14)))
    for name in (b["keystone"] for b in t["branches"]):
        (x, y), (x1, y1) = at[name], FIRE_CART[name]
        flames.append((name, "cap", True, 4, (x, y - 40 * k, x1 * kx, y1 * ky, 46, -10 if name == "Last Meal" else 12)))
    flames.sort(key=lambda f: f[4][1])  # lower flames in front
    # a flame and its tongues are one shape: all the outlines first, then all the insides
    burning = {n: bulb(*at[n], ((i * 7) % 3 - 1) * 6) for i, n in enumerate(sorted(FIRE, key=lambda n: FIRE[n][1]))}
    for name in ["root", *burning]:
        gold, ls = name != "root" and nodes[name].get("keystone"), [f for f in flames if f[0] == name]
        ds = [tongue(*f[4]) for f in ls] + ([burning[name]] if name != "root" else [])
        art += "".join(f'<path d="{d}" fill="none" stroke="{"#ffd25c" if gold else dark}" stroke-width="{_n(10 * k)}" stroke-linejoin="round"/>' for d in ds)
        art += "".join(f'<path d="{d}" fill="{body[ls[0][3]]}"/>' for d in ds)
        for a, b, gold, T, (x0, y0, x1, y1, foot, lick) in ls:
            over += f'<path d="{leaf(x0, y0 - 20 * k, x1, y1 + 26 * k, foot * .36, lick)}" fill="{core[T]}" opacity=".8"/>'
            edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": tongue(x0, y0, x1, y1, foot, lick)})  # all of it burns white once both ends are learned

    # ---- the flames
    size = 9.7 if tall else 22
    for name in burning:
        (x, y), T, gold, (broken, says) = at[name], nodes[name]["tier"], nodes[name].get("keystone"), FIRE[name][2:]
        lines = broken.split("|")
        put(name, x, y + (4 if tall else 0), lines, size, burning[name], body[T], "Keystone" if gold else "", 2 * A - (7 if tall else 20))
        over += say(x, y - (12.5 if tall else 36), ROMAN[T], 7 if tall else 15, "#5c1503", 800, halo="")
        if not tall:
            over += say(x, y + 44, says, min(16, 136 / (len(says) * .5)), "#4a1505", 650, halo="")
    d = "M" + "L".join(_d(*tilt(*p)) for p in ((108, 208), (792, 208), (764, 344), (136, 344))) + "Z"
    y = 268 * ky if not tall else 118
    put("cap", cx, y, [nodes["cap"]["name"]], 16.5 if tall else 37, d, "#dda257", "Capstone")
    over += say(cx, y + (17.5 if tall else 43), "strike with every action, throw them out", 8.8 if tall else 21, "#3d1a05", 700, halo="") + say(cx, y + (29 if tall else 71), "Tier V: any two of the three keystones", 8.8 if tall else 18, "#6b2204", 800, halo="")

    # ---- the bed of coals, and the Form in it
    for _ in range(40 if tall else 64):
        x, y, r = (20 + 860 * next(roll)) * kx, (1786 + 64 * next(roll)) * ky, (20 + 20 * next(roll)) * k
        art += '<polygon points="' + " ".join(f"{_n(x + r * (.75 + .35 * next(roll)) * math.cos(a * math.pi / 3))},{_n(y + r * .8 * (.75 + .35 * next(roll)) * math.sin(a * math.pi / 3))}" for a in range(6)) + f'" fill="{("#2a0f08", "#5c1a08", "#a8330b", "#e8661a", "#ffb340")[int(next(roll) * 5) % 5]}"/>'
    fw, fh, y, r = (270, 46, 826, 9) if tall else (640, 122, 1861, 24)
    a, b = cx - fw / 2, y - fh / 2
    put("root", cx, y + (7 if tall else 6), [nodes["root"]["name"]], 16 if tall else 32, f"M{_d(a + r, b)}H{_n(a + fw - r)}Q{_d(a + fw, b, a + fw, b + r)}V{_n(b + fh - r)}Q{_d(a + fw, b + fh, a + fw - r, b + fh)}H{_n(a + r)}Q{_d(a, b + fh, a, b + fh - r)}V{_n(b + r)}Q{_d(a, b, a + r, b)}Z", "#ffe7a8", "Form")
    over += say(cx, y - (9.5 if tall else 28), "START HERE: THE FORM", 8.2 if tall else 18, "#9a3005", 800, halo="")
    if not tall:
        over += say(cx, y + 43, "light the fire inside you", 19, "#5a2a05", 650, halo="")
        over += say(cx, 1966, "Left: what you throw. Middle: why nobody gets past. Right: how you burn.", 21)
    else:
        over += say(cx, 868, "Left: what you throw. Middle: why nobody", 10.4) + say(cx, 882, "gets past. Right: how you burn.", 10.4)
    for i, ln in enumerate(("Light the fire at the bottom. Each flame", "lights the ones its tips touch, up to the cart.") if tall else ("Light the fire at the bottom. Each flame lights the ones", "its tips touch, all the way up to the cart. Nothing ever closes.")):
        over += say(cx, (20 if tall else 62) + i * (14 if tall else 34), ln, 10.6 if tall else 24)
    look = dict(ac="#fff3b8", ob="#fff8d6", ot="#2a0d02", pb="#ffc957", pl="#4a1003", ft="#2a0d02", ln="#7a1c04")
    return _result("fire", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.81)


# ------------------------------------------------------------ Head of John: a temple wall, cracking from one hard head

# [across and down on a wall 900 wide and 2080 high, how far down on a phone, its name in lines, what it is in a few words]
WALL = {"Headbutt": (96, 1412, 640, "Headbutt", "through armour"), "Take It on the Brow": (278, 1330, 590, "Take It on|the Brow", "block with it"), "Impervious": (462, 1392, 636, "Impervious", "eyes like steel"),
        "Read the Heart": (632, 1322, 588, "Read the|Heart", "read their wants"), "Keep Talking": (806, 1400, 638, "Keep|Talking", "shout as a head"),
        "Skull Charge": (84, 1096, 508, "Skull|Charge", "knock them flat"), "Stone Brow": (232, 1016, 458, "Stone|Brow", "win clashes"), "Callused Scalp": (388, 1092, 506, "Callused|Scalp", "hitting you hurts"),
        "Meridian Block": (534, 1004, 454, "Meridian|Block", "never stunned"), "Ring the Skull": (680, 1096, 508, "Ring the|Skull", "shake them all"), "Bite Down": (822, 1010, 456, "Bite|Down", "teeth that hold"),
        "Crack Bone": (120, 756, 326, "Crack|Bone", "first hit hurts"), "Flat Against the Studs": (306, 806, 374, "Flat Against|the Studs", "big blows fail"), "Brow Like a Wall": (482, 722, 322, "Brow Like|a Wall", "cover a friend"),
        "Good Thread": (646, 800, 372, "Good|Thread", "sewn on fast"), "Throw Me!": (810, 724, 324, "Throw|Me!", "bite from the air"),
        "Forehead Beam": (150, 492, 216, "Forehead|Beam", "headbutt from afar"), "No Blade Cuts It": (440, 520, 236, "No Blade|Cuts It", "survive the last blow"), "Four Weeks": (746, 488, 216, "Four|Weeks", "fight as a head")}
STUDS = {"Headbutt": 0, "Take It on the Brow": 1, "Impervious": 1, "Read the Heart": 2, "Keep Talking": 2}  # which stud each crack starts at


def _wall(t, tall, host):
    if tall:
        w, h, kx, k, sizes, size, form, cap = 366, 904, .4067, .4, {1: (72, 39), 2: (68, 39), 3: (74, 39), 4: (98, 46)}, 9.8, (183, 874, 280, 44), (183, 106, 330, 84)
    else:
        w, h, kx, k, sizes, size, form, cap = 900, 2080, 1, 1, {1: (168, 112), 2: (160, 114), 3: (174, 114), 4: (216, 132)}, 21, (450, 2006, 640, 100), (450, 254, 790, 200)
    u, cx, nodes, boxes, wedges, over, edges = "wlt" if tall else "wlw", w / 2, _nodes(t), {}, {}, "", []
    side = {n: sizes[nodes[n]["tier"]][0] / 2 + 5 * k for n in WALL}  # every stone whole, edge to edge
    at = {n: (min(max(v[0] * kx, side[n]), w - side[n] - 5 * k), v[2] if tall else v[1]) for n, v in WALL.items()}
    # the head: drawn on the big wall, and smaller on a phone
    HX, HY = (lambda x: cx + (x - 450) * .36), (lambda y: 722 + (y - 1634) * .36)
    head = lambda x, y: (HX(x), HY(y)) if tall else (x, y)
    studs = [head(356, 1690), head(450, 1668), head(544, 1690)]

    def say(x, y, s, z, fill="#fff6e2", weight=700, anchor="middle", serif=False, halo="#1b1820"):
        return _text(x, y, s, z, fill, anchor=anchor, serif=serif, halo=halo, weight=weight)

    def slab(x, y, sw, sh, roll):  # a piece of the wall, broken loose along the crack
        j = 5.4 * k
        pts = [(-1, -.55), (-.62, -1), (.1, -.96), (.68, -1), (1, -.4), (.96, .5), (.6, 1), (-.15, .95), (-.7, 1), (-1, .45)]
        return "M" + "L".join(_d(x + a * sw / 2 + (2 * next(roll) - 1) * j, y + b * sh / 2 + (2 * next(roll) - 1) * j) for a, b in pts) + "Z"

    def crack(x0, y0, x1, y1, w0, w1, rough, roll):
        """One jagged crack, wide where the blow came from and thin where it ends: its outline, and the line down its middle."""
        long = math.hypot(x1 - x0, y1 - y0)
        n = max(3, int(long / (30 * (.5 if tall else 1))))
        nx, ny, pts, a, b = -(y1 - y0) / long, (x1 - x0) / long, [(x0, y0)], [], []
        for i in range(1, n):
            f = (i + .2 * next(roll) - .1) / n
            off = (.35 + .65 * next(roll)) * (1 if i % 2 else -1) * min(long, 90 * (.5 if tall else 1)) * rough
            pts.append((x0 + (x1 - x0) * f + nx * off, y0 + (y1 - y0) * f + ny * off))
        pts.append((x1, y1))
        for i, (x, y) in enumerate(pts):
            q = (w0 + (w1 - w0) * i / n) / 2 * (.8 + .45 * next(roll) if 0 < i < n else 1)
            a.append((x + nx * q, y + ny * q))
            b.append((x - nx * q, y - ny * q))
        ln = _Line(*pts[0])
        for p in pts[1:]:
            ln.to(*p)
        return "M" + "L".join(_d(*p) for p in a + b[::-1]) + "Z", ln, pts

    def put(key, x, y, lines, z, d, fill, label="", room=999):
        long = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)
        z = round(min(z, room / long), 1)
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - long * z / 2 - 2, "y": y - z * .58 * len(lines) - 1, "w": long * z + 4, "h": z * 1.16 * len(lines) + 2, "chips": []}
        wedges[key] = [d, z, lines, fill]

    # ---- the wall: courses of stone, and the light of the blow on it
    roll, y, art = _ink.rolls(12), 0, (
        f'<defs><radialGradient id="{u}" gradientUnits="userSpaceOnUse" cx="{_n(cx)}" cy="{_n(studs[1][1])}" r="{_n(560 * (.5 if tall else 1))}"><stop stop-color="#ffe9a8" stop-opacity=".7"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>'
        f'<radialGradient id="{u}s" cx=".5" cy=".35" r=".75"><stop stop-color="#f0c08c"/><stop offset="1" stop-color="#a5673a"/></radialGradient></defs>') + _rect(0, 0, w, h, "#3d3a44")
    e = .5 if tall else 1
    while y < h:
        ch, x = (84 + 20 * next(roll)) * e, -120 * e * next(roll)
        while x < w:
            cw = (130 + 100 * next(roll)) * e
            art += _rect(x + 3 * e, y + 3 * e, cw - 6 * e, ch - 6 * e, ("#5d5560", "#645a62", "#57505d", "#6a6064")[int(next(roll) * 4) % 4], f' rx="{_n(7 * e)}"')
            art += _path(f"M{_d(x + 9 * e, y + 9 * e)}H{_n(x + cw - 10 * e)}", "#9d9097", 3 * e, more=' opacity=".4"') + _path(f"M{_d(x + 9 * e, y + ch - 8 * e)}H{_n(x + cw - 9 * e)}", "#2b2832", 4 * e, more=' opacity=".5"')
            x += cw
        y += ch
    art += _circle(cx, studs[1][1], 560 * e, f"url(#{u})")

    # ---- the cracks: from a stud, on to the next stones, and up to the hole at the top
    need = {}
    for n in t["nodes"]:
        name = n["name"]
        need[name] = [x["n"] for g in n["needs"] for x in g]
        if len(n["needs"]) != 1 or any(x["t"] for x in n["needs"][0]) or (need[name] == ["root"]) != (name in STUDS) or any(x != "root" and nodes[x]["tier"] >= n["tier"] for x in need[name]):
            raise ValueError(f"Head of John: {name} must start at a stud (STUDS) or need one of the abilities a Tier below it (hooks/tree_shapes.py)")
    roll, all_, hair, dark = _ink.rolls(31), "", "", "#0c0a10"

    def run(a, b, gold, x0, y0, x1, y1, w0, w1, rough):
        nonlocal all_, hair
        d, ln, pts = crack(x0, y0, x1, y1, w0 * (.42 if tall else 1), w1 * (.42 if tall else 1), rough, roll)
        all_ += d
        edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d})
        for _ in range(1 if tall else 2):
            (x, y), q, long = pts[1 + int(next(roll) * (len(pts) - 2)) % (len(pts) - 2)], next(roll) * math.tau, (34 + 44 * next(roll)) * e
            hair += crack(x, y, x + long * math.cos(q), y + long * math.sin(q), 6 * e, 1, .2, roll)[0]
    for name, i in STUDS.items():
        x, y = at[name]
        run("root", name, False, studs[i][0], studs[i][1], x, y + sizes[1][1] * .4, 26, 15, .1)
    for name in WALL:
        for a in need[name]:
            if a != "root":
                (xa, ya), (xb, yb), T = at[a], at[name], nodes[a]["tier"]
                run(a, name, False, xa + (xb - xa) * .12, ya - sizes[T][1] * .3, xb - (xb - xa) * .12, yb + sizes[nodes[name]["tier"]][1] * .3, 18 - 2 * T, 14 - 2 * T, .11)
    for name in (b["keystone"] for b in t["branches"]):
        x, y = at[name]
        run(name, "cap", True, x, y - sizes[4][1] * .3, cx + (x - cx) * .53, cap[1] + cap[3] * .38, 13, 9, .12)
    art += _path(hair, "none", 0, dark) + _path(all_, dark, 9 * (.42 if tall else 1), dark, ' stroke-linejoin="round"') + _path(all_, "none", 0, "#e0bf72")

    # ---- the stones
    roll = _ink.rolls(77)
    for name, (_, _, _, broken, says) in WALL.items():
        (x, y), T, gold = at[name], nodes[name]["tier"], nodes[name].get("keystone")
        sw, sh = sizes[T]
        d, lines = slab(x, y, sw, sh, roll), broken.split("|")
        art += f'<path d="{d}" transform="translate({_d(5 * k, 8 * k)})" fill="{dark}" opacity=".7"/>'
        put(name, x, y + (3.6 if tall else -2 if len(lines) == 2 else 0), lines, size + (.6 if tall and gold else 2 if gold else 0), d, "#ffd878" if gold else ("", "#f1e6d0", "#d3c2a6", "#c79a72")[T], "Keystone" if gold else "", sw - (7 if tall else 22))
        top = y - sh / 2
        over += say(x, top + (8.6 if tall else 19), ROMAN[T], 6.8 if tall else 14, "#5b3208", 800, halo="")
        if not tall:
            over += say(x, y + sh / 2 - 18, says, min(15.5, (sw - 34) / (len(says) * .5)), "#3f2c1a", 650, halo="")
    # the hole at the top: somebody's body
    x, y, cw, ch = cap
    d = "M" + "L".join(_d(x + (cw / 2 - (10 + 30 * next(roll)) * k) * math.cos(a / 15 * math.pi), y + (ch / 2 + (6 - 16 * next(roll)) * k) * math.sin(a / 15 * math.pi)) for a in range(30)) + "Z"
    put("cap", x, y - (10 if tall else 27), [nodes["cap"]["name"]], 18 if tall else 40, d, "#ffe08a", "Capstone")
    boxes["cap"]["y"] -= 3 * k  # a little air: big letters stand taller than their line
    boxes["cap"]["h"] += 6 * k
    over += say(x, y + (11 if tall else 14), "your head takes the nearest dead body", 9.6 if tall else 22, "#4a2706", 700, halo="") + say(x, y + (24 if tall else 47), "Tier V: any two of the gold three", 9.4 if tall else 19, "#7a3f04", 800, halo="")

    # ---- the head that did it
    bald = f' transform="translate({_n(cx - 450 * .36)} {_n(722 - 1634 * .36)}) scale(.36)"' if tall else ""
    art += (f'<g{bald}><g stroke="{dark}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><path d="M250 2080C262 2010 330 1986 372 1974V1900H528V1974C570 1986 638 2010 650 2080Z" fill="#a5673a"/>'
            '<path d="M296 1782C268 1766 252 1790 262 1822C268 1846 286 1858 304 1850ZM604 1782C632 1766 648 1790 638 1822C632 1846 614 1858 596 1850Z" fill="#c88a58"/>'
            f'<path d="M450 1634C360 1634 296 1692 296 1784C296 1880 340 1962 450 1962C560 1962 604 1880 604 1784C604 1692 540 1634 450 1634Z" fill="url(#{u}s)"/></g>'
            f'<g fill="none" stroke="{dark}" stroke-width="7" stroke-linecap="round"><path d="M338 1776Q376 1758 418 1782M482 1782Q524 1758 562 1776" stroke-width="11"/><path d="M350 1806Q382 1820 414 1806M486 1806Q518 1820 550 1806M450 1800L436 1846Q450 1856 466 1846"/>'
            '<path d="M392 1744Q450 1730 508 1744M404 1728Q450 1716 496 1728" stroke-width="4" opacity=".55"/><path d="M386 1888Q450 1918 514 1888L506 1908Q450 1938 394 1908Z" fill="#fff"/><path d="M418 1897V1922M450 1903V1929M482 1897V1922" stroke-width="4"/></g></g>')
    for x, y in studs:
        over += _circle(x, y, 7.4 if tall else 19, "#c9ced8", f' stroke="{dark}" stroke-width="{2.4 if tall else 6}"') + _circle(x - 5 * k, y - 6 * k, 6 * k, "#ffffff")
    x, y, fw, fh = form
    r, a, b = 9 if tall else 22, x - fw / 2, y - fh / 2
    put("root", x, y + (6 if tall else 5), [nodes["root"]["name"]], 16 if tall else 31, f"M{_d(a + r, b)}H{_n(a + fw - r)}Q{_d(a + fw, b, a + fw, b + r)}V{_n(b + fh - r)}Q{_d(a + fw, b + fh, a + fw - r, b + fh)}H{_n(a + r)}Q{_d(a, b + fh, a, b + fh - r)}V{_n(b + r)}Q{_d(a, b, a + r, b)}Z", "#fff8e4", "Form")
    over += say(x, y - (10 if tall else 24), "START HERE: THE FORM", 8.2 if tall else 17, "#8a3407", 800, halo="")
    if not tall:
        over += say(x, y + 39, "your head is the one hard part of you", 18, "#3f2c1a", 650, halo="")
    z = 9.6 if tall else 21
    for x, y, anchor, lines in ((8, 762, "start", ["Left stud: hit", "them with it"]), (8, 800, "start", ["Middle stud: stop", "them with it"]), (358, 762, "end", ["Right stud: live", "on as just a head"])) if tall else (
            (24, 1770, "start", ["Left stud:", "hit them with it"]), (24, 1850, "start", ["Middle stud:", "stop them with it"]), (876, 1770, "end", ["Right stud:", "live on", "as just a head"])):
        over += "".join(say(x, y + i * z * 1.3, ln, z, anchor=anchor) for i, ln in enumerate(lines))
    for i, ln in enumerate(("Hit the wall with your head. Each ability", "opens the ones its cracks run on to.") if tall else ("Hit the wall with your head. Each ability opens the ones", "its cracks run on to. Nothing ever closes.")):
        over += say(cx, (17 if tall else 58) + i * (14 if tall else 34), ln, 10.6 if tall else 24)
    look = dict(ac="#ffc21f", ob="#f7951d", ot="#1f150c", pb="#f1e6d0", pl="#0c0a10", ft="#1f150c", ln="#6b4a18")
    return _result("wall", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.81)


# ------------------------------------------------------------ Murderous Blade: a heart with the weapon driven through it

# [side, how far down a heart 900 across and 2060 high, its name in lines, what it is in a few words]. Left of the blade
# you feed it or starve it, right of it it feeds you
HEART = {"Blood Price": ("L", 478, "Blood Price", "pay for power in blood"), "Starve the Blade": ("L", 592, "Starve|the Blade", "start the fight hungry"),
         "Taste": ("R", 586, "Taste", "the first cut heals"), "Red Mouth": ("R", 692, "Red Mouth", "every cut protects you"), "Scent of Blood": ("R", 798, "Scent|of Blood", "hunt the wounded"),
         "Bargain in Red": ("L", 796, "Bargain|in Red", "get hurt, and it wakes"), "Frenzy": ("L", 902, "Frenzy", "hungrier hits harder"), "Wicked Reputation": ("L", 1008, "Wicked|Reputation", "they fear your name"),
         "Sip the Flame": ("R", 1006, "Sip|the Flame", "drink their Flame"), "Soul Draw": ("R", 1120, "Soul Draw", "a death fills you"),
         "Feed the Blade": ("L", 1214, "Feed|the Blade", "your blood for Flame"), "Loose the Leash": ("L", 1328, "Loose|the Leash", "all its hunger at once"),
         "Deep Cut": ("R", 1322, "Deep Cut", "drink with the Strike"), "Feed Now": ("R", 1428, "Feed Now", "through a wounded Guard"), "Hundred Hells": ("R", 1534, "Hundred|Hells", "they shake and bleed"),
         "Thirsting Steel": ("L", 1546, "Thirsting|Steel", "it drinks them instead"), "Never Sated": ("L", 1668, "Never Sated", "kill, and strike again"), "Fading Flame": ("R", 1734, "Fading|Flame", "every death fills you")}
HEART_SHAPE = ("M450 470C420 372 300 318 176 338C40 360 -14 500 6 690C30 960 96 1180 196 1420C280 1620 380 1790 450 1880C520 1790 620 1620 704 1420C804 1180 870 960 894 690"
               "C914 500 860 360 724 338C600 318 480 372 450 470Z")


def _heart(t, tall, host):
    if tall:
        w, h, kx, ky, lx, rx, bw, bh, kw, size, gap = 366, 910, .4067, .47, 69, 297, 128, 38, 118, 11.4, 9
    else:
        w, h, kx, ky, lx, rx, bw, bh, kw, size, gap = 900, 2060, 1, 1, 158, 742, 256, 86, 236, 24, 23
    u, nodes, boxes, wedges, over = "hrt" if tall else "hrw", _nodes(t), {}, {}, ""
    VIOLET, RED, AMBER, cx = "#a98bff", "#ff5a4d", "#ffb62e", w / 2
    gold = {b["keystone"] for b in t["branches"]}
    top = {k: (66 if tall else 0) + (v[1] - (300 if tall else 0)) * ky for k, v in HEART.items()}
    wide = {k: kw if k in gold else bw for k in HEART}
    mid = {k: (lx + (30 * kx if k in gold else 0) if v[0] == "L" else rx - (30 * kx if k in gold else 0)) for k, v in HEART.items()}

    def say(x, y, s, z, fill, weight=600, serif=False, anchor="middle"):
        return _text(x, y, s, z, fill, anchor=anchor, serif=serif, halo=INK, weight=weight)

    def pill(x, y, pw, ph):
        r, a, b = ph / 2, x - pw / 2, y - ph / 2
        return f"M{_d(a + r, b)}H{_n(a + pw - r)}A{_n(r)} {_n(r)} 0 0 1 {_d(a + pw - r, b + ph)}H{_n(a + r)}A{_n(r)} {_n(r)} 0 0 1 {_d(a + r, b)}Z"

    def put(key, x, y, lines, z, d, fill, label="", room=999):
        long = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)
        z = round(min(z, room / long), 1)
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - long * z / 2 - 2, "y": y - z * .58 * len(lines) - 1, "w": long * z + 4, "h": z * 1.16 * len(lines) + 2, "chips": []}
        wedges[key] = [d, z, lines, fill]

    # ---- the hilt is the Form, the pool under the point is the capstone
    fw, fh, fy = (250, 44, 74) if tall else (600, 116, 264)
    put("root", cx, fy + (5 if tall else 9), [nodes["root"]["name"]], 16 if tall else 32, f"M{_d(cx - fw / 2 + fh / 4, fy - fh / 2)}H{_n(cx + fw / 2 - fh / 4)}Q{_d(cx + fw / 2, fy - fh / 2, cx + fw / 2, fy - fh / 4)}V{_n(fy + fh / 4)}Q{_d(cx + fw / 2, fy + fh / 2, cx + fw / 2 - fh / 4, fy + fh / 2)}H{_n(cx - fw / 2 + fh / 4)}Q{_d(cx - fw / 2, fy + fh / 2, cx - fw / 2, fy + fh / 4)}V{_n(fy - fh / 4)}Q{_d(cx - fw / 2, fy - fh / 2, cx - fw / 2 + fh / 4, fy - fh / 2)}Z", "#5a2a1c", "Form")
    over += say(cx, fy - (9 if tall else 28), "START HERE: THE FORM", 8.4 if tall else 18, "#ffd98a", 800)
    if not tall:
        over += say(cx, fy + 44, "the longer it goes unfed, the harder it hits", 18, "#ffe3c8")
    pw, ph, py = (330, 62, h - 46) if tall else (790, 156, 1946)
    a, b = pw / 2, ph / 2
    put("cap", cx, py - (8 if tall else 22), [nodes["cap"]["name"]], 18 if tall else 39,
        f"M{_d(cx - a, py)}C{_d(cx - a, py - b * .95, cx - a * .64, py - b, cx, py - b)}C{_d(cx + a * .64, py - b, cx + a, py - b * .95, cx + a, py)}C{_d(cx + a, py + b * .85, cx + a * .64, py + b, cx, py + b)}C{_d(cx - a * .64, py + b, cx - a, py + b * .85, cx - a, py)}Z", "#6b0a12", "Capstone")
    if tall:
        over += say(cx, py + 11, "it stays starving, and drinks from your foes", 9.4, "#ffe3c8") + say(cx, py + 23, "Tier V: any two of the gold three", 9.4, "#ffd98a", 700)
    else:
        over += say(cx, py + 17, "it stays starving, and drinks from your foes", 21, "#ffe3c8") + say(cx, py + 48, "Tier V: any two of the gold three", 19, "#ffd98a", 700)
    for key, (side, _, name, says) in HEART.items():
        x, y, tw = mid[key], top[key], wide[key]
        lines, ti = name.split("|") if tall else [key], 9 if tall else 13
        put(key, x + ti, y - (0 if tall else 13), lines, size, pill(x, y, tw, bh), "#2b1d52" if side == "L" else "#8a1119", "Keystone" if key in gold else "", tw - ti * 2 - (18 if tall else 64))
        light = "#d8ccff" if side == "L" else "#ffd0c8"
        over += say(x - tw / 2 + (15 if tall else 34), y + (3.4 if tall else -5), ROMAN[nodes[key]["tier"]], 10 if tall else 20, "#ffd98a", 800)
        if not tall:
            over += say(x, y + 24, says, 17.5, light)

    # ---- the heart, the two bloods in it, and the weapon
    roll, dy = _ink.rolls(3), 66 - 300 * ky if tall else 0
    place = f' transform="translate(0 {_n(dy)}) scale({kx} {ky})"'
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0e0709"/><stop offset="1" stop-color="#1a070a"/></linearGradient>'
           f'<linearGradient id="{u}s"><stop stop-color="#7d8596"/><stop offset=".49" stop-color="#dfe5ee"/><stop offset=".51" stop-color="#959eb0"/><stop offset="1" stop-color="#5c6474"/></linearGradient>'
           f'<clipPath id="{u}h"><path d="{HEART_SHAPE}"/></clipPath></defs>') + _rect(0, 0, w, h, f"url(#{u})")
    art += f'<g{place}><g clip-path="url(#{u}h)">' + _rect(0, 300, 450, 1600, "#322253") + _rect(450, 300, 450, 1600, "#660d15")

    def vein(x, y, a, wd, n):  # fine vessels in the flesh
        pts, more = [(x, y)], ""
        for _ in range(n):
            a += next(roll) - .5
            x, y = x + 34 * math.cos(a), y + 34 * math.sin(a)
            pts.append((x, y))
            if wd > 2 and next(roll) < .3:
                more += vein(x, y, a + (.9 if next(roll) < .5 else -.9), wd * .55, n // 2)
        return _path("M" + "L".join(_d(*p) for p in pts), "currentColor", round(wd, 1)) + more
    for side, colour, way in ((430, "#7d5cc0", math.pi - .2), (470, "#c3303a", .2)):
        art += f'<g style="color:{colour}" opacity=".4" stroke-linecap="round" stroke-linejoin="round">' + "".join(vein(side, 480 + i * (240 if tall else 130), way + next(roll) - .5, 7, 12) for i in range(6 if tall else 11)) + "</g>"
    art += "</g>" + _path(HEART_SHAPE, INK, 12) + _path(HEART_SHAPE, "#c9404a", 5)
    art += _path("M410 300V1760L450 1918L490 1760V300Z", INK, 6, f"url(#{u}s)", ' stroke-linejoin="round"') + _path("M450 300V1870", "#4a5060", 5) + "</g>"
    if tall:
        art += _rect(cx - 9, 34, 18, 20, "#3a2016", f' stroke="{INK}" stroke-width="2"') + _circle(cx, 33, 8, "#c9404a", ' stroke="#ffd25c" stroke-width="2.5"')
    else:
        art += _rect(cx - 26, 168, 52, 44, "#3a2016", f' stroke="{INK}" stroke-width="5"') + _circle(cx, 154, 19, "#c9404a", ' stroke="#ffd25c" stroke-width="6"')

    # ---- every vein crosses the blade: out of the lower half of one, into the upper half of the next
    need = {n["name"]: [x["n"] for g in n["needs"] for x in g] for n in t["nodes"]}
    links = [(a, b) for b in HEART for a in need[b] if a != "root"]
    for n in t["nodes"]:
        k = n["name"]
        if len(n["needs"]) != 1 or any(x["t"] for x in n["needs"][0]) or any(x != "root" and (HEART[x][0] == HEART[k][0] or HEART[x][1] > HEART[k][1]) for x in need[k]) or ("root" in need[k] and HEART[k][0] == "R"):
            raise ValueError(f"Murderous Blade: {k} must need the Form (left of the blade) or one of the abilities above it on the other side (hooks/tree_shapes.py)")
    edges, heads = [], {VIOLET: "", RED: ""}
    arrow, thick = (6, 3.4) if tall else (15, 9)
    for a, b in links:
        g = 1 if HEART[a][0] == "L" else -1
        out, come = sorted((y for x, y in links if x == a), key=lambda k: HEART[k][1]), sorted((x for x, y in links if y == b), key=lambda k: HEART[k][1])
        ya = top[a] + (8 if tall else 19) + (out.index(b) - (len(out) - 1) / 2) * gap
        yb = top[b] - (8 if tall else 19) + (come.index(a) - (len(come) - 1) / 2) * gap
        inset = lambda k, y: bh / 2 - math.sqrt(max(0, (bh / 2) ** 2 - (y - top[k]) ** 2))
        x0, x1 = mid[a] + g * (wide[a] / 2 - inset(a, ya)), mid[b] - g * (wide[b] / 2 - inset(b, yb))
        ln = _Line(x0, ya).curve(cx - g * 30 * kx, ya, cx, yb, x1 - g * arrow, yb)
        edges.append((a, b, False, ln, VIOLET if g > 0 else RED))
        heads[VIOLET if g > 0 else RED] += f"M{_d(x1 - g * arrow * 1.3, yb - arrow * .72)}L{_d(x1, yb)}L{_d(x1 - g * arrow * 1.3, yb + arrow * .72)}Z"
    # from the hilt down the left rim, and the gold into the pool
    rim = 4 if tall else 14
    for key in need:
        if need[key] == ["root"]:
            edges.append(("root", key, False, _Line(cx - fw / 2, fy).to(rim + (8 if tall else 20), fy).to(rim, fy + (8 if tall else 20)).to(rim, top[key]).to(mid[key] - wide[key] / 2, top[key]), VIOLET))
    for key in sorted(gold, key=lambda k: HEART[k][1]):
        x, y = mid[key], top[key]
        others = [k for k in gold if HEART[k][0] == HEART[key][0] and HEART[k][1] > HEART[key][1]]
        ln = _Line(x - wide[key] / 2, y).to(12 if tall else 34, y).to(12 if tall else 34, py - ph * .2).to(cx - pw / 2 + (3 if tall else 8), py - ph * .2) if others else _Line(x, y + bh / 2).to(x, py - ph * (.36 if tall else .4))
        edges.append((key, "cap", True, ln, AMBER))
    for colour in (VIOLET, RED, AMBER):
        some = " ".join(e[3].d for e in edges if e[4] == colour)
        art += _path(some, INK, thick * 2, more=' stroke-linecap="round" stroke-linejoin="round"') + _path(some, colour, thick, more=' stroke-linecap="round" stroke-linejoin="round"')
    over += "".join(_path(d, INK, 1 if tall else 3, colour) for colour, d in heads.items())
    y = top["Blood Price"] - bh / 2
    over += say(lx, y - (17 if tall else 36), "You feed it", 14 if tall else 30, "#d8ccff", 800, True) + say(lx, y - (6 if tall else 12), "or starve it", 9.4 if tall else 19, "#c3b0ff")
    over += say(rx, top["Taste"] - bh / 2 - (34 if tall else 80), "It feeds you", 14 if tall else 30, "#ffd0c8", 800, True)
    says = ("Each ability opens the ones its veins reach.", "Every step crosses the blade. Nothing ever closes.")
    over += "".join(say(cx, (12 if tall else 50) + i * (12 if tall else 32), ln, 9.8 if tall else 23, "#ffe3c8") for i, ln in enumerate(says))
    edges = [{"from": a, "to": b, "dotted": False, "gold": g, "d": ln.d} for a, b, g, ln, _ in edges]
    look = dict(ac="#ffe2a0", ob="#b45f0a", ot="#ffffff", pb="#2b1d52", pl="#c99a94", ft="#ffffff", ln="#e9d9ff")
    return _result("heart", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.81)


# ------------------------------------------------------------ Fierce Horse Soul, Shivering Arrow and Rider of the Endless Path

def _card(nodes, boxes, wedges, key, x, y, w, h, lines, size, fill, label="", rad=14, up=0):
    """A rounded piece of the picture with a node's name in the middle of it, `up` higher to leave room for a line below."""
    lw = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)
    size, n = round(min(size, (w - (8 if w < 160 and h < 60 else 16)) / lw), 1), nodes[key]
    a, b, q = x - w / 2, y - h / 2, min(rad, h / 2)
    boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw * size / 2 - 2, "y": y - up - size * .58 * len(lines) - 1, "w": lw * size + 4,
                  "h": size * (1.16 * len(lines) + .08) + 2, "chips": []}
    wedges[key] = [f"M{_d(a + q, b)}H{_n(a + w - q)}Q{_d(a + w, b, a + w, b + q)}V{_n(b + h - q)}Q{_d(a + w, b + h, a + w - q, b + h)}H{_n(a + q)}Q{_d(a, b + h, a, b + h - q)}V{_n(b + q)}Q{_d(a, b, a + q, b)}Z", size, lines, fill]


def _say(x, y, words, size, fill, weight=600):
    return _text(x, y, words, size, fill, serif=False, halo="", weight=weight)


def _as_needed(t, nodes, table, edges, where):
    """The picture is its own list of needs, so it must say what the rules say."""
    drawn = {}
    for e in edges:
        drawn.setdefault(e["to"], set()).add(e["from"])
    for key in list(table) + ["cap"]:
        if {a["n"] for g in nodes[key]["needs"] or t["capstone"]["needs"] for a in g} != drawn.get(key):
            raise ValueError(f"{t['name']}: the lines to {key} in {where} (hooks/tree_shapes.py) aren't what it needs")


def _line(a, b, ln, gold=False):
    return {"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d}


# ---- three chains on one quarry: which chain, which link, the name in lines, and a few words about it
CHAIN_NODES = {"Unlimited Chariot": (0, 0, "Unlimited|Chariot", "run them down"), "Run It Down": (0, 1, "Run It|Down", "move when they do"), "Every Step Followed": (0, 2, "Every Step|Followed", "they can’t get away"),
               "Close and Pin": (1, 0, "Close|and Pin", "hold them there"), "Without Harm": (1, 1, "Without|Harm", "they stop fighting"), "Taken Alive": (1, 2, "Taken|Alive", "the fight’s over"),
               "Store the Breath": (2, 0, "Store|the Breath", "hit harder later"), "Hardship": (2, 1, "Hardship", "pain fills you up"), "Breath Mends Body": (2, 2, "Breath|Mends Body", "or let it heal you"),
               "Evil-Quelling Fist": (1, 3, "Evil-Quelling Fist", "run in, and hit once")}
CHAINS = (("#7fc4f5", "#123a5c", "The Chase", "how you reach them", (158, 188, 222)), ("#f0c14d", "#5a3d08", "The Arrest", "how you stop them", (500, 500, 500)),
          ("#ff8f7a", "#6b1d18", "The Long Breath", "what you’ve saved up", (842, 812, 778)))


def _chains(t, tall, host):
    """Drawn 1000 across, with the practice at the bottom. A phone gets the same picture, smaller, with bigger words."""
    k, dark, u = .366 if tall else 1, "#0d0a14", "cht" if tall else "chw"
    w, h, rows = 1000 * k, 1540 * k, (1142, 938, 734)
    nodes, boxes, wedges, over, edges = _nodes(t), {}, {}, "", []

    def put(key, x, y, bw, bh, lines, size, fill, label="", rad=50, up=0):
        _card(nodes, boxes, wedges, key, x * k, y * k, bw * k, bh * k, lines, size, fill, label, rad * k, up)

    def say(x, y, words, wide, small, fill="#ffeedd", weight=600):
        return _say(x * k, y * k, words, small if tall else wide, fill, weight)

    def run(x0, y0, x1, y1, colour):  # plain links, every other one seen edge on
        d = math.hypot(x1 - x0, y1 - y0)
        n, a, out = max(2, round(d / 31)), math.degrees(math.atan2(y1 - y0, x1 - x0)), ""
        for edge_on in (0, 1):
            for i in range(edge_on, n, 2):
                q = (i + .5) / n
                bits = (_rect(-27, -7, 54, 14, colour, f' rx="7" stroke="{dark}" stroke-width="4"') if edge_on else
                        "".join(_rect(-25, -15, 50, 30, "none", f' rx="15" stroke="{c}" stroke-width="{s}"') for c, s in ((dark, 15), (f"url(#{u}i)", 9))))
                out += _ink.moved(bits, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, a)
        return out

    art = (f'<defs><linearGradient id="{u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3b0f1c"/><stop offset=".35" stop-color="#2a1230"/><stop offset="1" stop-color="#0e0d1d"/></linearGradient>'
           f'<radialGradient id="{u}g" gradientUnits="userSpaceOnUse" cx="500" cy="480" r="430"><stop stop-color="#ff5a3c" stop-opacity=".55"/><stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/></radialGradient>'
           f'<linearGradient id="{u}i" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f1f3f6"/><stop offset=".5" stop-color="#a9afbb"/><stop offset="1" stop-color="#6d7380"/></linearGradient></defs>'
           + _rect(0, 0, 1000, 1540, f"url(#{u}b)") + _rect(0, 0, 1000, 1540, f"url(#{u}g)"))
    # the quarry: a hooded figure, cornered
    art += _ink.moved(_path("M500 292C446 292 424 336 424 380C424 404 414 420 384 432C322 456 292 500 280 560L248 800H752L720 560C708 500 678 456 616 432C586 420 576 404 576 380C576 336 554 292 500 292Z", fill=dark)
                      + _path("M262 690L280 560C292 500 322 456 384 432C414 420 424 404 424 380C424 336 446 292 500 292C554 292 576 336 576 380C576 404 586 420 616 432C678 456 708 500 720 560L738 690", "#ff7a55", 4)
                      + _path("M500 318C466 318 450 346 450 380C450 410 474 430 500 430C526 430 550 410 550 380C550 346 534 318 500 318Z", fill="#241019")
                      + _path("M468 378L492 388L470 392ZM532 378L508 388L530 392Z", fill="#ff5436"), 0, -80)
    for i, (colour, _, _, _, xs) in enumerate(CHAINS):
        art += run(500 + (xs[0] - 500) * .34, 1372, xs[0] + (500 - xs[0]) * .06, rows[0] + 60, colour) + run(xs[2], rows[2] - 60, (350, 500, 650)[i], 560, colour)
    for colour, wide in ((dark, 46), ("#d9a62e", 34)):  # the shackle
        art += _rect(282, 398, 436, 164, "none", f' rx="82" stroke="{colour}" stroke-width="{wide}"')
    for colour, _, _, _, xs in CHAINS:
        for j in (0, 1):  # a link seen edge on between each two, with the way up on it
            x, y = (xs[j] + xs[j + 1]) / 2, (rows[j] + rows[j + 1]) / 2
            art += _rect(x - 17, y - 60, 34, 120, f"url(#{u}i)", f' rx="17" stroke="{dark}" stroke-width="5"')
            art += "".join(_path(f"M{x - 24:.0f} {y + 13:.0f}L{x:.0f} {y - 11:.0f}L{x + 24:.0f} {y + 13:.0f}", c, s) for c, s in ((dark, 17), (colour, 9)))
        for x, y in zip(xs, rows):
            art += "".join(_rect(x - 122, y - 66, 244, 132, "none", f' rx="60" stroke="{c}" stroke-width="{s}"') for c, s in ((dark, 34), (f"url(#{u}i)", 24)))
    art = f'<g transform="scale({k})">{art}</g>' if tall else art

    # the links, and what opens what: up each chain, and any whole chain to the shackle
    put("root", 500, 1435, 640, 122, ["Relentless Pursuit"], 13.5 if tall else 34, "#7a4a08", "Practice", 28, 0 if tall else 4)
    for key, (c, j, broken, words) in CHAIN_NODES.items():
        lines = broken.split("|")
        if j == 3:
            put(key, 500, 480, 402, 130, lines, 12.4 if tall else 32, "#4a0f12", "Keystone", 65, 0 if tall else 2)
            over += say(500, 452, "TIER IV", 18, 8, "#ffe2a0", 800) + ("" if tall else say(500, 512, words, 19, 0, "#ffe3c8")) + say(500, 535 if not tall else 520, "any whole chain opens it", 17, 8.4, "#ffd98a", 700)
            continue
        colour, fill, _, _, xs = CHAINS[c]
        x, y = xs[j], rows[j]
        put(key, x, y, 222, 110, lines, 9.8 if tall else 26, fill, "", 50, 0 if tall else 11)
        if not tall:
            over += _say(x, y + 9 + 14.5 * len(lines) + 4, words, 17.5, "#fff0dc")
        over += _circle((x - 112) * k, (y - 58) * k, 7.4 if tall else 21, dark, f' stroke="{colour}" stroke-width="{1.2 if tall else 3}"') + _say((x - 112) * k, (y - 58) * k + (2.8 if tall else 7), ROMAN[j + 1], 8 if tall else 20, "#fff", 800)
    put("cap", 500, 152, 800, 138, ["The Ten-Thousand-Year", "Evil-Quelling Fist"], 12.6 if tall else 32, "#4a0f12", "Capstone", 30, 0 if tall else 12)
    names = {(c, j): key for key, (c, j, _, _) in CHAIN_NODES.items()}
    fist = names[1, 3]
    for c, (_, _, _, _, xs) in enumerate(CHAINS):
        pts = [(500 + (xs[0] - 500) * .34, 1380)] + [(x, y) for x, y in zip(xs, rows)] + [((350, 500, 650)[c], 545)]
        run_ = ["root"] + [names[c, j] for j in range(3)] + [fist]
        for (x0, y0), (x1, y1), a, b in zip(pts, pts[1:], run_, run_[1:]):
            edges.append(_line(a, b, _Line(x0 * k, y0 * k).to(x1 * k, y1 * k)))
    edges.append(_line(fist, "cap", _Line(384 * k, 352 * k).curve(414 * k, 340 * k, 424 * k, 324 * k, 424 * k, 300 * k).curve(424 * k, 262 * k, 438 * k, 232 * k, 460 * k, 221 * k), True))
    _as_needed(t, nodes, CHAIN_NODES, edges, "_chains")

    over += say(500, 1400 if tall else 1398, "START HERE", 18, 8, "#ffe2a0", 800) + ("" if tall else say(500, 1472, "choose your quarry, and hunt it down", 20, 0, "#ffe9c2"))
    for i, (colour, _, name, words, _) in enumerate(CHAINS):
        x, y = (142, 500, 858)[i], 1292 if i == 1 else 1322
        if i == 1:
            over += _rect(x * k - (45 if tall else 112), (y - 28) * k - (2 if tall else 0), 90 if tall else 224, 27 if tall else 64, dark, f' rx="{6 if tall else 18}" stroke="{colour}" stroke-width="{1.2 if tall else 3}"')
        over += _text(x * k, y * k, name, 9.4 if tall else 25, colour, halo="", weight=800) + _say(x * k, y * k + (11 if tall else 27), words, 8.6 if tall else 19, "#fff0dc")
    over += "" if tall else say(500, 204, "Tier V · once a story, everything you ever saved", 20, 8.6, "#ffd98a", 700)
    for i, words in enumerate(("Pick a chain and climb it: each link opens the next.", "Finish one chain and the shackle closes: that’s the Fist.")):
        over += say(500, (34 if tall else 32) + (30 if not tall else 34) * i, words, 23, 10.4)
    look = dict(ac="#ffe2a0", ob="#b26f12", ot="#fff", pb="#1b1220", pl="#a9afbb", ft="#ffffff", ln="#fff0dc")
    return _result("chains", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=.76)


# ---- a bow drawn back string by string: which string, which place on it (left to right), the name in lines, a few words
BOW_NODES = {"Hold the Draw": (0, 0, "Hold|the Draw", "steady when hit"), "Quick Shot": (0, 1, "Quick|Shot", "no time to wait"), "Peregrine's Eye": (0, 2, "Peregrine's|Eye", "longer hits harder"), "Meditate First": (0, 3, "Meditate|First", "do they deserve it?"),
             "Pin": (1, 0, "Pin", "they stay put"), "Guard the Pilgrim": (1, 1, "Guard the|Pilgrim", "answer an attack"), "Here It Comes": (1, 2, "Here It|Comes", "shoot who runs"),
             "Say It Aloud": (1, 3, "Say It|Aloud", "tell two of them"), "Through Stone": (1, 4, "Through|Stone", "no wall, no Armor"), "Named Arrow": (1, 5, "Named|Arrow", "it can’t miss"),
             "Walk the Road": (2, 0, "Walk|the Road", "shoot and go"), "Nowhere to Hide": (2, 1, "Nowhere|to Hide", "an arrow in wait"), "Blown Aside": (2, 2, "Blown|Aside", "keeps them away"),
             "Whiskers Blown Off": (2, 3, "Whiskers|Blown Off", "the wind of it"), "Tyrant's Bane": (2, 4, "Tyrant's|Bane", "the guilty fall"), "Past the Eyes": (2, 5, "Past|the Eyes", "blind them"),
             "Breaking Day": (3, 0, "Breaking|Day", "full draw at once"), "Over the Horizon": (3, 1, "Over the|Horizon", "always one ready"), "Fifteen Miles": (3, 2, "Fifteen|Miles", "no one can answer"), "Seeking Flight": (3, 3, "Seeking|Flight", "it turns in the air")}
# each string: how far in and down its ends are, where it's pulled to, how the limb bends to it, its colour and its stage of Hold
BOW_STRINGS = ((52, 634, 736, (330, 385, 130, 400), "#cfe3ee", "the string sings"), (40, 838, 956, (320, 370, 50, 400), "#8fd3f5", "your foe knows"),
               (40, 1040, 1176, (300, 350, -10, 430), "#b9a2ff", "the air shivers"), (46, 1266, 1424, (280, 330, -62, 450), "#ffd25c", "stone stops mattering"))


def _bow(t, tall, host):
    dark, u = "#0b0d1c", "bot" if tall else "bow"
    w, h, cx = (366, 876, 183) if tall else (1000, 1668, 500)
    nodes, boxes, wedges, over, edges, foot = _nodes(t), {}, {}, "", [], {}
    strings = [[k for k, v in BOW_NODES.items() if v[0] == i] for i in range(4)]
    art = (f'<defs><linearGradient id="{u}s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f0a25a"/><stop offset=".08" stop-color="#a8566a"/><stop offset=".24" stop-color="#33305c"/><stop offset=".6" stop-color="#151a35"/><stop offset="1" stop-color="#0b0d1c"/></linearGradient>'
           f'<linearGradient id="{u}w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f4f7fa"/><stop offset="1" stop-color="#9fb0be"/></linearGradient></defs>' + _rect(0, 0, w, h, f"url(#{u}s)"))

    def stroke(d, colour, wide, more=""): return _path(d, colour, wide, more=' stroke-linecap="round" stroke-linejoin="round"' + more)

    def chevron(y, colour, s=1.0): return "".join(stroke(f"M{_d(cx - 20 * s, y - 9 * s)}L{_d(cx, y + 9 * s)}L{_d(cx + 20 * s, y - 9 * s)}", c, round(v * s, 1)) for c, v in ((dark, 15), (colour, 8)))

    def arrow(tip, end, s=1.0):
        out = stroke(f"M{cx} {tip + 74 * s}V{end}", dark, 22 * s) + stroke(f"M{cx} {tip + 74 * s}V{end}", "#e9d9b8", 13 * s)
        return out + _path(f"M{_d(cx, tip)}L{_d(cx + 36 * s, tip + 90 * s)}L{_d(cx, tip + 74 * s)}L{_d(cx - 36 * s, tip + 90 * s)}Z", dark, 5 * s, "#fff6e0", ' stroke-linejoin="round"')

    def fletching(y, s=1.0):
        return "".join(_path(f"M{cx} {_n(y + q * 20 * s)}l{_n(-52 * s)} {_n(34 * s)}v{_n(14 * s)}l{_n(52 * s)} {_n(-32 * s)}l{_n(52 * s)} {_n(32 * s)}v{_n(-14 * s)}Z", dark, 2 * s, ("#fff6e0", "#e8c58a")[q % 2]) for q in range(4))

    if tall:
        root_y, form_y, y, nock, marks = 128, 40, 196, [], []
        for i, row in enumerate(strings):
            n = len(row) // 2
            for j, key in enumerate(row):  # the left hand on the left, the first ability of each hand nearest the bow
                left, r = j < n, j if j < n else j - n
                foot[key] = (90 if left else 276, y + 38 * r)
            y += 38 * n
            nock.append(y - 8)
            marks.append(y + 12)
            y += 62
        ends = [nock[i] - 26 for i in range(4)]
        for m in (0, 1):
            f = (lambda x: w - x) if m else (lambda x: x)
            for i in range(4):
                d = f"M{f(130)} {root_y}C{f(60)} {root_y - 6} {f(8 if i else 20)} {root_y + 20} {f(7)} {_n(ends[i])}"
                o, last = (.3, .4, .55, 1)[i], i == 3
                art += stroke(d, dark, 11 if last else 5, f' opacity="{o}"') + stroke(d, f"url(#{u}w)", 7.5 if last else 3, f' opacity="{o}"')
        art += arrow(66, nock[3] + 42, .42) + fletching(nock[3] + 42, .42)
        for i, (_, _, _, _, colour, stage) in enumerate(BOW_STRINGS):
            d = f"M7 {ends[i]}L{cx} {nock[i]}L{w - 7} {ends[i]}"
            art += stroke(d, dark, 5) + stroke(d, colour, 3)
            top = 166 if i == 0 else marks[i - 1] + 26
            art += "".join(chevron(top + (nock[i] - 6 - top) * (q + .5) / 4, colour, .42) for q in range(4))
            words = f"TIER {ROMAN[i + 1]} · {stage}"
            over += _rect(cx - 88, marks[i] - 9, 176, 22, dark, f' rx="8" stroke="{colour}" stroke-width="1.4"') + _say(cx, marks[i] + 5.6, words, 9.8, "#fff", 700)
        for key, (i, j, broken, _) in BOW_NODES.items():
            x, yy = foot[key]
            _card(nodes, boxes, wedges, key, x, yy, 148, 30, [broken.replace("|", " ")], 11, "#0f4a56" if x < cx else "#7a2434", "Keystone" if i == 3 else "", 7)
        _card(nodes, boxes, wedges, "root", cx, root_y, 172, 40, ["Drawn Breath"], 13.5, "#7a4a08", "Form", 10, -4)
        _card(nodes, boxes, wedges, "cap", cx, form_y + 6, 250, 38, ["The Valley Rejoices"], 14.5, "#3a0f1c", "Capstone", 11)
        over += _say(cx, root_y - 8, "START HERE", 8, "#ffe2a0", 800)
        for x, words, colour in ((90, "Left hand: how you hold", "#8fe3ee"), (276, "Right hand: the arrow", "#ffb3a8")):
            over += _rect(x - 64, 157.5, 128, 18, dark, ' rx="6"') + _say(x, 170, words, 9.8, colour, 700)
        over += _say(cx, 16, "One ability from each hand pulls the string to the next Tier.", 10.2, "#fff3e2")
        over += _say(cx, h - 12, "One gold ability from each hand lets the arrow go.", 10.2, "#ffd98a")

        def way(a, b):
            ln = _Line(cx, root_y + 20) if a == "root" else _Line(foot[a][0] + (74 if foot[a][0] < cx else -74), foot[a][1]).to(cx, foot[a][1])
            if b == "cap":  # round by the last string and back up the arrow
                return ln.to(cx, form_y + 25)
            return ln.to(cx, foot[b][1]).to(foot[b][0] + (74 if foot[b][0] < cx else -74), foot[b][1])
    else:
        up = {}
        for m in (0, 1):
            f = (lambda x: w - x) if m else (lambda x: x)
            for i, (tx, ty, _, c, _, _) in enumerate(BOW_STRINGS):
                d, o, last = f"M{f(440)} 452C{f(c[0])} {c[1]} {f(c[2])} {c[3]} {f(tx)} {ty}", (.28, .4, .55, 1)[i], i == 3
                art += stroke(d, dark, 26 if last else 13, f' opacity="{o}"') + stroke(d, f"url(#{u}w)", 18 if last else 7, f' opacity="{o}"')
        art += arrow(238, 1448) + fletching(1468)

        def at(i, x):  # how low string i is at x
            tx, ty, ny = BOW_STRINGS[i][:3]
            return ty + (min(x, w - x) - tx) / (cx - tx) * (ny - ty)
        for i, (tx, ty, ny, _, colour, stage) in enumerate(BOW_STRINGS):
            d = f"M{tx} {ty}L{cx} {ny}L{w - tx} {ty}"
            art += stroke(d, dark, 13) + stroke(d, colour, 9 if i == 3 else 7) + "".join(_circle(x, ty, 10, colour, f' stroke="{dark}" stroke-width="3"') for x in (tx, w - tx))
            top, n = 520 if i == 0 else BOW_STRINGS[i - 1][2] + 98, 3 if i else 4
            art += "".join(chevron(top + (ny - 22 - top) * (q + .5) / n, colour) for q in range(n))
            wide = max(150, 34 + len(stage) * 11.2)
            over += (_rect(cx - wide / 2, ny + 28, wide, 58, dark, f' rx="16" stroke="{colour}" stroke-width="4"') + _say(cx, ny + 52, "TIER " + ROMAN[i + 1], 19, colour, 800) + _say(cx, ny + 75, stage, 18.5, "#fff"))
        for key, (i, j, broken, words) in BOW_NODES.items():
            n, lines = len(strings[i]) // 2, broken.split("|")
            left = [210, 384] if n == 2 else [112, 257, 402]
            x = (left + [w - q for q in left[::-1]])[j]
            bw, bh = 164 if n == 2 else 137, 100
            yy = at(i, x) - bh / 2 - 2  # it stands on the string
            foot[key] = (x, at(i, x))
            up[key] = i
            _card(nodes, boxes, wedges, key, x, yy, bw, bh, lines, 25 if n == 2 else 23, "#0f4a56" if x < cx else "#7a2434", "Keystone" if i == 3 else "", 14, 11)
            over += _say(x, yy + 14.5 * len(lines) + 12, words, round(min(17, (bw - 14) / (len(words) * .53)), 1), "#d5f3f7" if x < cx else "#ffdcd6")
        _card(nodes, boxes, wedges, "root", cx, 442, 400, 112, ["Drawn Breath"], 34, "#7a4a08", "Form", 24)
        _card(nodes, boxes, wedges, "cap", cx, 164, 660, 124, ["The Valley Rejoices"], 40, "#3a0f1c", "Capstone", 30, 14)
        over += _say(cx, 412, "START HERE", 19, "#ffe2a0", 800) + _say(cx, 482, "the Form: judge, draw, hold", 20, "#ffe9c2") + _say(cx, 206, "Tier V · draw the last string, then let go", 21, "#ffd98a", 700)
        for x, name, words, colour in ((262, "Left hand: the bow", "how you stand and hold", "#8fe3ee"), (738, "Right hand: the string", "what the arrow does", "#ffb3a8")):
            over += _say(x, 528, name, 22, colour, 800) + _say(x, 552, words, 18, "#fff3e2")
        over += _say(cx, 38, "Start at the bow and pull the string down, one Tier at a time.", 23, "#2a1016", 700) + _say(cx, 70, "To pull it further, learn one ability with each hand.", 23, "#fff3e2", 700)
        over += _say(cx, 1600, "Learn more than two on a string if you like. Nothing ever closes.", 23, "#fff3e2") + _say(cx, 1634, "One gold ability from each hand lets the arrow go.", 23, "#ffd98a")

        def way(a, b):
            ln = _Line(cx, 498)
            if a != "root":
                ln = _Line(*foot[a]).to(cx, BOW_STRINGS[up[a]][2])
            if b == "cap":
                return ln.to(cx, 226)
            return ln.to(cx, BOW_STRINGS[up[b]][2]).to(*foot[b])
    for a in strings[0]:
        edges.append(_line("root", a, way("root", a)))
    for one, two in zip(strings, strings[1:]):
        edges += [_line(a, b, way(a, b)) for b in two for a in one]
    if tall:  # the shaft runs behind the Form on its way up, so the last lines stop at the arrow's nock
        edges += [_line(a, "cap", _Line(foot[a][0] + (74 if foot[a][0] < cx else -74), foot[a][1]).to(cx, foot[a][1]).to(cx, nock[3] + 38), True) for a in strings[3]]
    else:
        edges += [_line(a, "cap", _Line(*foot[a]).to(cx, BOW_STRINGS[3][2]).to(cx, 1478), True) for a in strings[3]]
    _as_needed(t, nodes, BOW_NODES, edges, "_bow")
    look = dict(ac="#ffe2a0", ob="#b26f12", ot="#fff", pb="#141a34", pl="#8fa8bd", ft="#ffffff", ln="#fff3e2")
    return _result("bow", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=.76)


# ---- a road like an 8: the loop (-1 the rider's, above; 1 the mount's, below), the way round (-1 left, 1 right), how far
# from the crossing, the lane (0: only one, -1 the left, 1 the right), the name in lines, a few words
EIGHT_NODES = {"Couched Blow": (-1, -1, 0, 0, "Couched|Blow", "speed helps you hit"), "Full Tilt": (-1, -1, 1, -1, "Full|Tilt", "sprint for more"), "No Brakes": (-1, -1, 1, 1, "No|Brakes", "keep your Speed"),
               "Hooves, Wheels and Smoke": (-1, -1, 2, -1, "Hooves,|Wheels|and Smoke", "it hits too"), "Lance Through Plate": (-1, -1, 2, 1, "Lance|Through|Plate", "Speed cuts Armor"), "Run Them Down": (-1, 0, 3, -1, "Run Them|Down", "one long charge"),
               "Ride Through": (-1, 1, 0, 0, "Ride|Through", "never boxed in"), "Slipstream": (-1, 1, 1, -1, "Slipstream", "harder to hit"), "Snatch Them Up": (-1, 1, 1, 1, "Snatch|Them Up", "carry them off"),
               "Wheel Around": (-1, 1, 2, -1, "Wheel|Around", "strike and ride on"), "Too Fast to Hit": (-1, 1, 2, 1, "Too Fast|to Hit", "archers miss too"), "Off the Edge of the Map": (-1, 0, 3, 1, "Off the Edge|of the Map", "nobody can react"),
               "Between You and the Blade": (1, -1, 0, 0, "Between You|and the Blade", "it takes the blow"), "Patch It Up": (1, -1, 1, -1, "Patch|It Up", "heal your mount"), "Roll with the Wreck": (1, -1, 1, 1, "Roll with|the Wreck", "land on your feet"),
               "It Has a Temper": (1, -1, 2, -1, "It Has|a Temper", "it answers back"), "Not Without a Fight": (1, -1, 2, 1, "Not Without|a Fight", "wreck it and pay"), "Nothing Kills It": (1, 0, 3, -1, "Nothing|Kills It", "it dies, you live"),
               "Any Road Will Do": (1, 1, 0, 0, "Any Road|Will Do", "water, ice, rubble"), "Up the Wall": (1, 1, 1, -1, "Up|the Wall", "ride the ceiling"), "Ram": (1, 1, 1, 1, "Ram", "knock them flying"),
               "Ride Them Under": (1, 1, 2, -1, "Ride Them|Under", "trample a crowd"), "Its Own Kind of Road": (1, 1, 2, 1, "Its Own Kind|of Road", "each mount’s trick"), "No Horizon": (1, 0, 3, 1, "No|Horizon", "twice as fast")}


def _eight(t, tall, host):
    dark, gold, colours, fills = "#0a0818", "#ffce4f", {-1: "#ff9a6b", 1: "#63d8cf"}, {-1: "#7c2417", 1: "#0c5551"}
    if tall:
        w, h, cx, cy, rows, lane, half, near = 366, 668, 183, 366, (62, 118, 176, 232), 87, 41, 108
        sizes, sx, sy, s, gx = ((106, 36), (78, 42), (78, 42), (92, 40)), .3, .443, .42, 48
    else:
        w, h, cx, cy, rows, lane, half, near = 1044, 1510, 522, 835, (140, 268, 398, 522), 320, 76, 268
        sizes, sx, sy, s, gx = ((186, 100), (144, 100), (144, 104), (168, 100)), 1, 1, 1, 88
    nodes, boxes, wedges, over, edges, place, roll, u = _nodes(t), {}, {}, "", [], {}, _ink.rolls(8), "eit" if tall else "eiw"
    for key, (loop, side, far, ln, _, _) in EIGHT_NODES.items():
        place[key] = (cx + (near * side if far == 0 else gx * ln if far == 3 else lane * side + half * ln), cy + loop * rows[far])
    art = (f'<defs><radialGradient id="{u}" cx=".5" cy=".55" r=".75"><stop stop-color="#4b2a63"/><stop offset=".45" stop-color="#241743"/><stop offset="1" stop-color="#0a0818"/></radialGradient></defs>' + _rect(0, 0, w, h, f"url(#{u})"))
    for _ in range(90 if tall else 230):
        x, y, r, o = next(roll) * w, next(roll) * h, next(roll), next(roll)
        art += _circle(x, y, (1.2 + r * 1.2) * (.6 if tall else 1), "#fff", f' opacity="{.25 + .5 * o:.2f}"')
    block, gap = half * 2 + (12 if not tall else 6), 3 if tall else 6  # the two lanes side by side
    for loop, colour in colours.items():
        def y(d): return cy + loop * d * sy

        def x(d): return cx + d * sx
        curve = (f"M{_d(cx, cy)}C{_d(x(-90), y(70), x(-280), y(80), x(-312), y(190))}C{_d(x(-326), y(240), x(-326), y(350), x(-320), y(400))}C{_d(x(-314), y(490), x(-210), y(526), cx, y(522))}"
                 f"C{_d(x(210), y(526), x(314), y(490), x(320), y(400))}C{_d(x(326), y(350), x(326), y(240), x(312), y(190))}C{_d(x(280), y(80), x(90), y(70), cx, cy)}")
        top, tail = sorted((cy + loop * (rows[1] - 66 * s), cy + loop * (rows[2] + 66 * s)))
        wide = 328 if not tall else 170
        for q in (-1, 1):
            art += _rect(cx + q * lane - wide / 2, top, wide, tail - top, colour, f' rx="{_n(46 * s)}"')
        art += _path(curve, colour, _n(108 * s)) + _path(curve, "#1b1a27", _n(96 * s))
        for q in (-1, 1):
            m = cx + q * lane
            art += _rect(m - wide / 2 + gap, top + gap, wide - 2 * gap, tail - top - 2 * gap, "#1b1a27", f' rx="{_n(42 * s)}"') + _path(f"M{_d(m, top + 14 * s)}V{_n(tail - 14 * s)}", "#f4efe2", 1.4 if tall else 4, more=f' stroke-dasharray="{_d(14 * s, 12 * s)}"')

    def pic(bits, x, y, size): return _ink.moved(bits, x, y, 0, size)
    helm = (_path("M-46 58V-6C-46 -44 -22 -62 0 -62C22 -62 46 -44 46 -6V58L0 74Z", dark, 5, "#c9d0da") + _path("M-38 -4H38V10H8V56H-8V10H-38Z", fill=dark) + _path("M0 -62C-8 -96 30 -112 74 -92C44 -90 28 -78 22 -56Z", dark, 4, "#e0432f"))
    wheel = (_circle(0, 0, 38, more=f' stroke="{dark}" stroke-width="20"') + _circle(0, 0, 38, more=' stroke="#c9d0da" stroke-width="11"')
             + _path("".join(f"M0 0L{33 * math.cos(a * math.pi / 4):.0f} {33 * math.sin(a * math.pi / 4):.0f}" for a in range(8)), "#c9d0da", 4) + _circle(0, 0, 8, "#c9d0da"))
    shoe = "".join(_path("M-22 36C-46 -6 -30 -40 0 -40C30 -40 46 -6 22 36", c, v, more=' stroke-linecap="round"') for c, v in ((dark, 27), ("#d9a45f", 17))) + "".join(_circle(a, b, 3.4, dark) for a, b in ((-28, 12), (-28, -14), (28, 12), (28, -14), (0, -40)))
    shade = _path("M0 44C-34 44 -40 14 -26 -8C-18 -20 -20 -34 -10 -48C-8 -30 6 -30 8 -46C26 -28 40 -4 34 18C30 36 18 44 0 44Z", dark, 5, "#8a7bff") + _circle(-10, 10, 5.5, "#fff") + _circle(12, 10, 5.5, "#fff")

    def say(x, y, words, size, fill, weight=700): return _say(x, y, words, size, fill, weight)
    if tall:
        over += _text(cx, cy - 74, "The rider", 11.5, "#ffd9c4", halo="", weight=800) + say(cx, cy - 61, "left: hit harder", 8.6, "#ffe9dd") + say(cx, cy - 50, "right: ride smarter", 8.6, "#ffe9dd")
        over += _text(cx, cy + 57, "The mount", 11.5, "#c9fff8", halo="", weight=800) + say(cx, cy + 70, "left: keeps you alive", 8.4, "#e2fffb") + say(cx, cy + 81, "right: runs wild", 8.4, "#e2fffb")
    else:
        art += pic(helm, cx, cy - 352, 1) + "".join(pic(p, cx + q, cy + 322, .8) + say(cx + q, cy + 386, n, 18, "#e2fffb") for p, q, n in ((wheel, -86, "machine"), (shoe, 0, "beast"), (shade, 86, "shade")))
        over += _text(cx, cy - 228, "The rider", 30, "#ffd9c4", halo="", weight=800) + say(cx, cy - 192, "left: hit harder", 20, "#ffe9dd") + say(cx, cy - 164, "right: ride smarter", 20, "#ffe9dd")
        over += _text(cx, cy + 180, "The mount", 30, "#c9fff8", halo="", weight=800) + say(cx, cy + 214, "left: keeps you alive", 20, "#e2fffb") + say(cx, cy + 242, "right: runs wild", 20, "#e2fffb")
        for loop in (-1, 1):
            for far, x in ((0, 382), (1, 138), (2, 138), (3, 204)):
                for q in (-1, 1):
                    over += _circle(cx + q * x, cy + loop * rows[far], 19, dark, ' stroke="#f4efe2" stroke-width="2.5"') + _say(cx + q * x, cy + loop * rows[far] + 7, ROMAN[far + 1], 18, "#fff", 800)

    # the stops
    cap_y, cap_h = (cy - 298, 42) if tall else (cy - 668, 124)
    _card(nodes, boxes, wedges, "root", cx, cy, 200 if tall else 360, 42 if tall else 108, ["Two Bodies, One Road"], 13 if tall else 28, "#7a4a08", "Form", 10 if tall else 26, -4 if tall else 0)
    _card(nodes, boxes, wedges, "cap", cx, cap_y, 220 if tall else 640, cap_h, ["Into the Void"], 15 if tall else 41, "#15102e", "Capstone", 11 if tall else 30, 4 if tall else 14)
    over += _say(cx, cy - 8 if tall else cy - 29, "START HERE", 8 if tall else 18, "#ffe2a0", 800) + ("" if tall else _say(cx, cy + 38, "the Form: ride far, hit hard", 19, "#ffe9c2"))
    over += _say(cx, cap_y + (15 if tall else 42), "one gold from each loop" if tall else "Tier V · one gold from the rider, one from the mount", 8.8 if tall else 21, "#ffd98a", 700)
    for key, (loop, side, far, ln, broken, words) in EIGHT_NODES.items():
        (x, y), (bw, bh), lines = place[key], sizes[far], broken.split("|")
        fs = (10.4 if len(lines) < 3 else 9.8) if tall else (24 if len(lines) < 3 else 22)
        _card(nodes, boxes, wedges, key, x, y, bw, bh, lines, fs, fills[loop], "Keystone" if far == 3 else "", 6 if tall else 15, 0 if tall else 10)
        if not tall:
            over += _say(x, y + fs * .58 * len(lines) + 8, words, round(min(17, (bw - 12) / (len(words) * .53)), 1), "#ffe0d2" if loop < 0 else "#d3fbf6")

    # what opens what: each stop to both lanes, straight on or across, and along a rail to the gold from either side
    by = {(v[0], v[1], v[2], v[3]): k for k, v in EIGHT_NODES.items()}
    for loop in (-1, 1):
        def edge_of(key, out):  # the edge of a stop toward the far end of its loop, or back toward the crossing
            return place[key][1] + loop * out * sizes[EIGHT_NODES[key][2]][1] / 2
        golds = [by[loop, 0, 3, q] for q in (-1, 1)]
        for side in (-1, 1):
            one = by[loop, side, 0, 0]
            x1, y1 = place[one]
            edges.append(_line("root", one, _Line(cx, cy).curve(cx + side * 90 * sx, cy + loop * 70 * sy, x1 - side * near * .3, y1 - loop * 30 * sy, x1, y1)))
            twos, threes = [by[loop, side, 1, q] for q in (-1, 1)], [by[loop, side, 2, q] for q in (-1, 1)]
            for b in twos:
                edges.append(_line(one, b, _Line(x1 + (place[b][0] - x1) * .4, edge_of(one, 1)).to(place[b][0], edge_of(b, -1))))
                edges += [_line(b, c, _Line(place[b][0], edge_of(b, 1)).to(place[c][0], edge_of(c, -1))) for c in threes]
            rail = (edge_of(threes[0], 1) + edge_of(golds[0], -1)) / 2
            edges += [_line(c, g, _Line(place[c][0], edge_of(c, 1)).to(place[c][0], rail).to(place[g][0], rail).to(place[g][0], edge_of(g, -1))) for c in threes for g in golds]
    for q, key in ((-1, by[-1, 0, 3, -1]), (1, by[-1, 0, 3, 1])):
        x, y = place[key]
        edges.append(_line(key, "cap", _Line(x, y - sizes[3][1] / 2).to(x, cap_y + cap_h / 2), True))
    for q, key in ((-1, by[1, 0, 3, -1]), (1, by[1, 0, 3, 1])):  # the mount's gold goes all the way round the outside
        x, y = place[key]
        out, cw = 5 if tall else 14, (220 if tall else 640) / 2
        edges.append(_line(key, "cap", _Line(x + q * sizes[3][0] / 2, y).to(cx + q * (cx - out), y).to(cx + q * (cx - out), cap_y).to(cx + q * cw, cap_y), True))
    _as_needed(t, nodes, EIGHT_NODES, edges, "_eight")
    for colour, v in ((dark, 12), (gold, 7)):
        art += _path(" ".join(e["d"] for e in edges if e["gold"]), colour, _n(v * (.45 if tall else 1)), more=' stroke-linejoin="round"')
    says = ("Start where the roads cross and ride out any of the four ways.", "Each stop opens the next. Where there are two lanes, take either.") if not tall else ("Start where the roads cross and ride out any way.", "Each stop opens the next. Take either lane.")
    for i, words in enumerate(says):
        over += _say(cx, 17 + 14 * i if tall else 36 + 32 * i, words, 10.6 if tall else 23, "#f1e8ff")
    over += _say(cx, h - 26 if tall else h - 52, "Go round one loop, both, or a bit of each." if tall else "Go round one loop, both, or a bit of each. Nothing ever closes.", 10.2 if tall else 22, "#f1e8ff")
    over += _say(cx, h - 11 if tall else h - 20, "You can come at the gold from either side.", 10.2 if tall else 22, "#ffd98a")
    look = dict(ac="#ffe2a0", ob="#b26f12", ot="#fff", pb="#1b1a27", pl="#b7a6d8", ft="#ffffff", ln="#f4efe2")
    return _result("eight", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=.76)


# ------------------------------------------------------------ Diamond Soul: one shard of the Worldstone

# Rows from the base up. [the facet, its name in lines, what it does in a few words, its face]
SHARD = [[("Facets", "Facets", "no crits", 0), ("Clear Stone", "Clear|Stone", "clear mind", 0), ("Patience of Stone", "Patience|of Stone", "hit back truer", 1), ("Thrown Skin", "Thrown|Skin", "stop a blow", 2), ("Turn the Word", "Turn the|Word", "break sorcery", 2)],
         [("Hardness", "Hardness", "can’t be|moved", 0), ("Thirty Thousand Years", "Thirty|Thousand|Years", "outlast any will", 0), ("Steady Hand", "Steady|Hand", "take away|a status", 1), ("Weight of the World", "Weight|of the|World", "they can’t|leave", 2), ("Glittering Guard", "Glittering|Guard", "all harder", 2), ("Stone Doesn't Answer", "Stone|Doesn’t|Answer", "sorcery|slips", 2)],
         [("Adamant", "Adamant", "harder still", 0), ("Cut From One Stone", "Cut From|One Stone", "nothing|sticks", 1), ("Lend the Skin", "Lend|the Skin", "share it", 1), ("Shatter the Blade", "Shatter|the Blade", "break a|weapon", 2), ("Longer Throw", "Longer|Throw", "reach|further", 2)],
         [("Unbreakable", "Unbreakable", "no damage, once", 0), ("One Stone", "One|Stone", "everyone is hard", 1), ("Nothing Gets Past", "Nothing|Gets Past", "no sorcery at all", 2)]]
SHARD_NODES = [f[0] for row in SHARD for f in row]
# The seams between rows, from the base up: y, left, right, where the row below is cut, where the row above is. A facet
# touches those it shares a stretch of seam with, so these cuts are the tree's rule: they have to match its needs.
SEAMS = [(1590, 74, 822, [.2, .4, .6, .8], [.2, .4, .6, .8]), (1326, 18, 884, [.23, .41, .59, .77], [.162, .32, .5, .68, .838]),
         (1072, 36, 868, [.165, .33, .5, .67, .835], [.245, .415, .585, .755]), (820, 88, 812, [.2, .4, .6, .8], [.31, .69]), (574, 178, 716, [.33, .67], [])]


def shard_touching():
    """{facet: the facets it touches}, read off the seams."""
    out = {n: set() for n in SHARD_NODES}

    def join(a, b):
        out[a].add(b)
        out[b].add(a)
    for i, row in enumerate(SHARD):
        for a, b in zip(row, row[1:]):
            join(a[0], b[0])
        if i + 1 < len(SHARD):
            low, high = [0, *SEAMS[i + 1][3], 1], [0, *SEAMS[i + 1][4], 1]
            for a in range(len(row)):
                for b in range(len(SHARD[i + 1])):
                    if min(low[a + 1], high[b + 1]) - max(low[a], high[b]) > .01:
                        join(row[a][0], SHARD[i + 1][b][0])
    return out


def _shard(t, tall, host):
    k, q = (.4067, .4067) if tall else (1, .87)  # how much smaller than it was drawn, across and down
    w, h, top = 366 if tall else 900, round(1862 * q) - round(70 * q), 70
    nodes, touching = _nodes(t), shard_touching()
    for key, near in touching.items():
        if nodes[key]["tier"] > 1 and {a["n"] for a in nodes[key]["needs"][0]} != near:
            raise ValueError(f"Diamond Soul: {key} must need every facet it touches in SEAMS (hooks/tree_shapes.py): {', '.join(sorted(near))}")

    def pt(x, y):
        return x * k, (y - top) * q

    def seam(i):  # its corners, by how far along they are
        y, a, b, low, high = SEAMS[i]
        out = {}
        for f in sorted({0, 1, *low, *high}):
            lift = 0 if f in (0, 1) else -15 if f in high and f not in low else 13
            if i == 0:
                lift = [0, 14, -10, -10, 14, 0][round(f * 5)]
            out[f] = pt(a + (b - a) * f, y + lift + (0 if i in (0, 4) else 10 * math.sin(f * 5 + i)))
        return out
    lines = [seam(i) for i in range(5)]
    boxes, wedges, over, bevels = {}, {}, "", ""

    def centre(p):
        a = x = y = 0
        for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
            c = x0 * y1 - x1 * y0
            a, x, y = a + c, x + (x0 + x1) * c, y + (y0 + y1) * c
        return x / (3 * a), y / (3 * a)

    def poly(p):
        return "M" + "L".join(_d(x, y) for x, y in p) + "Z"

    def put(key, p, x, y, names, size, fill, label=""):
        nonlocal bevels
        lw = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in names)
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": names, "tier": nodes[key]["tier"], "need": "", "chips": [],
                      "x": x - lw * size / 2 - 2, "y": y - 1, "w": lw * size + 4, "h": size * 1.16 * len(names) + 2}
        wedges[key] = [poly(p), round(size, 1), names, fill]
        cx, cy = centre(p)
        for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):  # its cut edges, some in the light and some not
            v = math.cos(math.atan2((y0 + y1) / 2 - cy, (x0 + x1) / 2 - cx) + 2.3)
            inner = [(cx + (a - cx) * .8, cy + (b - cy) * .8) for a, b in ((x1, y1), (x0, y0))]
            bevels += _path(poly([(x0, y0), (x1, y1), *inner]), "none", 0, "#ffffff" if v > 0 else "#000000", f' opacity="{abs(v) * .3:.2f}"')

    def say(x, y, words, size, fill="#ffffff", anchor="middle", weight=600):
        return _text(x, y, words, round(size, 1), fill, serif=False, halo="", weight=weight, anchor=anchor)
    hues = ((22, 74, 132), (92, 44, 126), (10, 98, 98))
    for i in (0, 1, 2, 3):
        low, high = [0, *SEAMS[i][4], 1], [0, *SEAMS[i + 1][3], 1]
        for j, (key, broken, does, face) in enumerate(SHARD[i]):
            under = [p for f, p in lines[i].items() if low[j] <= f <= low[j + 1]]
            above = [p for f, p in lines[i + 1].items() if high[j] <= f <= high[j + 1]]
            p = under + above[::-1]
            x, y = centre(p)
            x = (x + (sum(a for a, _ in under) / len(under) + sum(a for a, _ in above) / len(above)) / 2) / 2 + (4 * k if key == "Hardness" else 0)
            room = ((under[-1][0] - under[0][0]) + (above[-1][0] - above[0][0])) / 2 - (9 if tall else 24)
            names, small = broken.split("|"), [] if tall else does.split("|")
            size = min(9.8 if tall else 23, room / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in names))
            tier, line, note = (8.6, 1.16 * size, 0) if tall else (17, 1.16 * size, 16.5)
            y0 = y - (tier * 1.25 + line * len(names) + note * 1.08 * len(small)) / 2
            shade = 1 + .09 * ((i * 2 + j * 3) % 5 - 2)
            put(key, p, x, y0 + tier * 1.25, names, size, "#" + "".join(f"{min(255, round(c * shade)):02x}" for c in hues[face]), "Keystone" if i == 3 else "")
            over += say(x, y0 + tier * .9, ROMAN[i + 1], tier, "#ffd98a", weight=800)
            for n, ln in enumerate(small):
                over += say(x, y0 + tier * 1.25 + line * len(names) + note * (1 + 1.08 * n), ln, min(note, room / (max(map(len, small)) * .52)), "#eaf4ff")
    cap = list(lines[4].values()) + [pt(*c) for c in ((660, 400), (505, 158), (420, 146), (258, 372))]
    form = list(lines[0].values()) + [pt(*c) for c in ((742, 1786), (470, 1812), (160, 1776))]
    big = 15 if tall else 34
    x, y = pt(446, 372)
    put("cap", cap, x, y, ["The", "Worldstone", "Whole"], big, "#41618a", "Capstone")
    over += say(x, y + big * 3.48 + (13 if tall else 28), "Tier V", 9.6 if tall else 19, "#ffe9b0", weight=800)
    over += say(x, y + big * 3.48 + (24 if tall else 52), "any two gold facets", 9.2 if tall else 19, "#ffe9b0", weight=700)
    x, y = pt(450, 1676)
    put("root", form, x, y, ["Gem Skin"], big * 1.1, "#2a6a9c", "Form")
    over += say(x, y - (4 if tall else 8), "START HERE", 9 if tall else 18, "#ffe9b0", weight=800)
    if not tall:
        over += say(x, y + big * 1.28 + 22, "the Form: hard to hurt, slow to hurt anyone", 18.5, "#eaf4ff")

    # the dark it hangs in, splinters of the same stone, and its light
    u = "sht" if tall else "shw"
    art = (f'<defs><radialGradient id="{u}" cx=".5" cy=".5" r=".75"><stop stop-color="#22345c"/><stop offset=".6" stop-color="#0d1224"/><stop offset="1" stop-color="#05060d"/></radialGradient>'
           f'<radialGradient id="{u}g"><stop offset=".5" stop-color="#7fc8ff" stop-opacity=".5"/><stop offset="1" stop-color="#7fc8ff" stop-opacity="0"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u})")
    roll = _ink.rolls(4)
    for _ in range(34):
        x, y, m, a = 900 * (.21 * next(roll) + (.79 if next(roll) > .5 else 0)), 480 + 420 * next(roll), 5 + 12 * next(roll), next(roll) * 360
        x, y = pt(x, y)
        m *= k
        art += f'<path transform="translate({_n(x)} {_n(y)}) rotate({a:.0f})" d="M0 {_n(-m)}L{_n(m * .45)} 0L0 {_n(m)}L{_n(-m * .35)} {_n(m * .1)}Z" fill="#a9dcff" opacity="{.12 + .33 * next(roll):.2f}"/>'
    x, y = pt(450, 1100)
    art += f'<ellipse cx="{_n(x)}" cy="{_n(y)}" rx="{_n(640 * k)}" ry="{_n(1000 * q)}" fill="url(#{u}g)" opacity=".6"/>'
    out = [ln[0] for ln in lines] + cap[-1:-5:-1] + [ln[1] for ln in lines[::-1]] + form[-3:]
    art += _path(poly(out), "#05060d", 7 if tall else 16, "#05060d", ' stroke-linejoin="round"')

    small = 9.4 if tall else 19
    over += say(w / 2, 15 if tall else 34, "A facet opens every facet it touches.", 11 if tall else 23, "#f2f8ff", weight=700)
    for x, y, anchor, colour, words in ((20, 225, "start", "#9fd4ff", ("LEFT", "how hard", "you are")), (20, 385, "start", "#e3b4ff", ("MIDDLE", "who shares", "it with you")), (880, 225, "end", "#8ff0dc", ("RIGHT", "what you", "stop with it"))):
        x, y = pt(x, y)
        for i, ln in enumerate(words):
            over += say(x, y + i * small * 1.3, ln, small, "#ffffff" if i else colour, anchor, 600 if i else 800)
    over += say(w / 2, h - (5 if tall else 12), "Sideways counts too. Nothing ever closes.", 10 if tall else 20, "#ffd98a", weight=700)
    order = [n for n in wedges if not boxes[n]["label"]] + [n for n in wedges if boxes[n]["label"]]  # gold edges on top
    look = dict(ac="#ffe2a0", ob="#c4660c", ot="#ffffff", pb="#164a84", pl="#a9d4f5", ft="#ffffff", ln="#a9d4f5")
    return _result("shard", w, h, {n: boxes[n] for n in order}, {}, [], art, f'<g pointer-events="none">{bevels}</g>' + over, look, wedges={n: wedges[n] for n in order}, min=0.62)


# ------------------------------------------------------------ Medicine Palm: one plant, flowers above and roots below

# Each ability: where it is in a picture 900 across, its name in lines, and what it does in a few words
PLANT = {"Walk On": (100, 1000, "Walk On", "the road heals"), "Set the Bone": (276, 1052, "Set the|Bone", "clear a status"), "Doctor's Eye": (440, 968, "Doctor’s|Eye", "read a body"),
         "Wrong Meridian": (630, 1052, "Wrong|Meridian", "numb an arm"), "Lock the Knee": (782, 1000, "Lock the|Knee", "stop them"),
         "Triage": (180, 838, "Triage", "shield all"), "Close the Channel": (533, 815, "Close the|Channel", "seal powers"), "Three Points": (736, 838, "Three|Points", "put to sleep"),
         "Re-align": (104, 672, "Re-align", "a big heal"), "Two Hands": (322, 668, "Two Hands", "heal and Press"), "Diagnosis": (556, 650, "Diagnosis", "cheaper points"), "Unclench the Fist": (772, 672, "Unclench|the Fist", "end their fury"),
         "Last Press": (195, 480, "Last|Press", "no one dies here"), "Still the Heart": (700, 480, "Still the|Heart", "sleep like death"),
         "Blood Runs Backward": (230, 1405, "Blood Runs|Backward", "burst them inside"), "Cripple the Arm": (670, 1405, "Cripple|the Arm", "no more weapon"),
         "Seal the Spring": (150, 1562, "Seal the|Spring", "they can’t heal"), "No Going Back": (520, 1562, "No Going|Back", "you hit harder"),
         "Bare the Nerve": (250, 1718, "Bare the|Nerve", "make them soft"), "Doctor's Knowledge": (700, 1718, "Doctor’s|Knowledge", "past armour"), "Stop the Heart": (475, 1862, "Stop the|Heart", "the forbidden point")}
# the stems from the ground, and the gold ones to the great flower
PLANT_STEMS = {"Walk On": (330, 1190, 240, 1160, 105, 1165, 100, 1040), "Set the Bone": (370, 1175, 370, 1140, 280, 1150, 276, 1090), "Doctor's Eye": (450, 1165, 450, 1100, 442, 1080, 440, 1010),
               "Wrong Meridian": (530, 1175, 530, 1140, 626, 1150, 630, 1090), "Lock the Knee": (570, 1190, 660, 1160, 778, 1165, 782, 1040),
               "Blood Runs Backward": (380, 1270, 380, 1330, 232, 1320, 230, 1370), "Cripple the Arm": (520, 1270, 520, 1330, 668, 1320, 670, 1370)}
# the short ones to the two flowers, each to the edge of its petals and never behind another leaf
PLANT_BUDS = {("Re-align", "Last Press"): (112, 606, 116, 594, 122, 586, 133, 574), ("Two Hands", "Last Press"): (304, 606, 300, 590, 290, 580, 270, 566),
              ("Two Hands", "Still the Heart"): (362, 612, 392, 548, 470, 512, 580, 502), ("Diagnosis", "Still the Heart"): (598, 598, 602, 586, 610, 578, 626, 568),
              ("Unclench the Fist", "Still the Heart"): (762, 612, 762, 600, 758, 594, 749, 584)}
PLANT_FILL = ("#2c5a26", "#1f5148", "#43215c")
PLANT_EDGE = ("#a9d67e", "#8fd6c4", "#b77be0")


def _plant(t, tall, host):
    k, top, ground = .4067 if tall else 1, 62, 1215
    w, h, u = 366 if tall else 900, round((2010 - top) * k), "plt" if tall else "plw"
    nodes, boxes, wedges, under, over, roll, ink = _nodes(t), {}, {}, "", "", _ink.rolls(5), "#20140c"

    def pt(x, y): return x * k, (y - top) * k

    def path(d, x=0, y=0, flip=1):  # "M1 2C3 4..." put at a place in the picture
        out, i = [], 0
        for q in re.findall(r"[MCLZ]|-?[\d.]+", d):
            if q in "MCLZ":
                out.append(q)
                i = 0
            else:
                out.append(_n((x + float(q) * flip) * k if i % 2 == 0 else (y + float(q) - top) * k) + " ")
                i += 1
        return "".join(out)

    def leaf(a, b): return f"M{-a * .5} {b * .06}C{-a * .5} {-b * .56} {-a * .1} {-b * .62} {a * .2} {-b * .46}C{a * .36} {-b * .36} {a * .42} {-b * .2} {a * .6} {-b * .2}C{a * .5} {-b * .02} {a * .48} {b * .2} {a * .36} {b * .36}C{a * .16} {b * .6} {-a * .5} {b * .62} {-a * .5} {b * .06}Z"

    def tuber(a, b): return f"M{-a / 2} {-b * .05}C{-a * .5} {-b * .6} {a * .44} {-b * .58} {a / 2} {-b * .02}C{a * .52} {b * .5} {a * .12} {b * .5} 0 {b * .5}C{-a * .2} {b * .5} {-a * .5} {b * .48} {-a / 2} {-b * .05}Z"

    def oval(a, b): return f"M{-a} 0C{-a} {-b * .552} {-a * .552} {-b} 0 {-b}C{a * .552} {-b} {a} {-b * .552} {a} 0C{a} {b * .552} {a * .552} {b} 0 {b}C{-a * .552} {b} {-a} {b * .552} {-a} 0Z"

    def flower(x, y, r, n, grad):
        x, y = pt(x, y)
        out = ""
        for ring, q in ((1, 1), (0, .8)):
            for i in range(n):
                out += f'<path transform="rotate({360 * (i + ring * .5) / n:.1f}) scale({q})" d="M0 0C{-r * .52:.0f} {-r * .42:.0f} {-r * .36:.0f} {-r * 1.02:.0f} 0 {-r}C{r * .36:.0f} {-r * 1.02:.0f} {r * .52:.0f} {-r * .42:.0f} 0 0Z" fill="url(#{u}{grad})" stroke="{ink}" stroke-width="4"/>'
        return f'<g transform="translate({_n(x)} {_n(y)}) scale({k})">{out}</g>'

    def say(x, y, words, size, fill="#ffffff", anchor="middle", weight=600):
        return _text(x, y, words, round(size, 1), fill, serif=False, halo="", weight=weight, anchor=anchor)

    def put(key, x, y, d, lines, size, fill, label=""):
        n, (a, b) = nodes[key], pt(x, y)  # y: the top of its name
        lw = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": a - lw / 2 - 2, "y": b - 1, "w": lw + 4, "h": size * 1.16 * len(lines) + 2, "chips": []}
        wedges[key] = [d, round(size, 1), lines, fill]

    order = {n["name"]: n["branch"] for n in t["nodes"]}
    for key, (x, y, broken, does) in PLANT.items():
        lines, side, key_, flip = broken.split("|"), order[key], bool(nodes[key].get("keystone")), -1 if x > 460 and order[key] < 2 else 1
        room = (142 if key_ else 146 if side == 2 else 134) * k
        size = min(10 if tall else 23, room / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines))
        tier, note = (7.6, 0) if tall else (18, 16)
        y0 = y - (tier * 1.2 / k + size * 1.16 / k * len(lines) + note * 1.1) / 2
        if key == "Stop the Heart":
            d, fill = "M0 -98C-60 -86 -150 -66 -150 4C-150 70 -60 74 0 96C60 74 150 70 150 4C150 -66 60 -86 0 -98Z", "#5c1030"
        elif key_:
            d, fill = oval(92, 66), "#6d0d18" if side == 0 else "#35336b"
        else:
            d, fill = (tuber(190, 128) if side == 2 else leaf(168, 140)), PLANT_FILL[side]
        under += (flower(x, y, 128, 9, "r" if side == 0 else "p") if key_ and side < 2 else "") + _path(path(d, x, y, flip), "#08050a" if side == 2 else ink, _n(11 * k))
        put(key, x, y0 + tier * 1.2 / k, path(d, x, y, flip), lines, size, fill, "Keystone" if key_ else "")
        a, b = pt(x, y0)
        over += say(a, b + tier * .92, ROMAN[nodes[key]["tier"]], tier, "#ffd98a", weight=800)
        if note:
            over += say(a, b + tier * 1.2 + size * 1.16 * len(lines) + note, does, min(note, 146 / (len(does) * .52)), ("#e0f3cf", "#d6f3ea", "#e7d4ff")[side])
        if side < 2 and not key_:  # its veins
            v = f"M{-80} 8C-30 12 30 12 {94} -25" + "".join(f"M{a} {b}C{a + c * .3} {b - 16} {a + c} {b - 26} {a + c + 18} {b - 34}M{a} {b}C{a + c * .5} {b + 10} {a + c + 10} {b + 18} {a + c + 26} {b + 24}" for a, b, c in ((-60, 10, 12), (-22, 12, 12), (16, 9, 12)))
            over = _path(path(v, x, y, flip), PLANT_EDGE[side], _n(2.5 * k), more=' opacity=".22"') + over
    put("cap", 450, 238, path(oval(150, 86), 450, 290), ["Blood Flower", "Bloom"], 12.2 if tall else 29, "#6d0d18", "Capstone")
    under += flower(450, 290, 168, 12, "r") + _path(path(oval(150, 86), 450, 290), ink, _n(11 * k))
    a, b = pt(450, 330)
    over += say(a, b, "Tier V", 8.6 if tall else 18, "#ffe3c8", weight=700) + say(a, b + (9 if tall else 21), "any two gold keystones", 7.6 if tall else 17, "#ffd98a", weight=700)
    d = "M239 1163L661 1163C674 1163 685 1174 685 1187L685 1253C685 1266 674 1277 661 1277L239 1277C226 1277 215 1266 215 1253L215 1187C215 1174 226 1163 239 1163Z"
    put("root", 450, 1194, path(d), ["Healing Press"], 14.6 if tall else 35, "#1e4a6e", "Form")
    under += _path(path(d), ink, _n(12 * k))
    a, b = pt(450, 1188)
    over += say(a, b, "START HERE", 7.8 if tall else 18, "#ffe9b0", weight=800) + say(a, b + (31 if tall else 72), "the Form: your touch heals", 8 if tall else 18.5, "#e8f3ff")

    # old paper above, and the soil below
    art = (f'<defs><linearGradient id="{u}a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f3e3bd"/><stop offset="1" stop-color="#e3c98f"/></linearGradient><linearGradient id="{u}s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3a2214"/><stop offset=".45" stop-color="#1d1218"/><stop offset="1" stop-color="#0e0a14"/></linearGradient>'
           f'<radialGradient id="{u}r"><stop stop-color="#7d0f1c"/><stop offset="1" stop-color="#d8303c"/></radialGradient><radialGradient id="{u}p"><stop stop-color="#6d6aa8"/><stop offset="1" stop-color="#dcd8f4"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u}a)")
    for _ in range(44):
        a, b = pt(900 * next(roll), top + (ground - top) * next(roll))
        art += _circle(a, b, (1 + 3 * next(roll)) * k, "#8a5a24", ' opacity=".13"')
    art += _path(path(f"M-10 {ground + 6}" + "".join(f"L{x} {ground + 7 * math.sin(x / 37) + 8 * next(roll) - 4:.0f}" for x in range(0, 921, 20)) + "L920 2020L-10 2020Z"), ink, _n(6 * k), f"url(#{u}s)")
    for _ in range(60):
        a, b = pt(900 * next(roll), ground + 40 + 740 * next(roll))
        art += f'<ellipse cx="{_n(a)}" cy="{_n(b)}" rx="{_n((3 + 8 * next(roll)) * k)}" ry="{_n((2 + 4 * next(roll)) * k)}" fill="#7a5a48" opacity=".22"/>'

    # what opens what
    edges = []

    def link(a, b, *ps, gold=False):
        ps = [c for x, y in zip(ps[::2], ps[1::2]) for c in pt(x, y)]
        ln = _Line(*ps[:2])
        for i in range(2, len(ps), 6):
            ln.curve(*ps[i:i + 6])
        edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d})
    vein, x = [475, 1930, 480, 1990, 560, 1978, 640, 1980, 720, 1982, 872, 1990, 872, 1910], 872
    for i in range(15):  # up the side of the picture, with a wobble
        y, x0, x = 1910 - 100 * i, x, 878 if i % 2 else 866
        vein += [x0, y - 40, x, y - 60, x, y - 100]
    link("Stop the Heart", "cap", *vein, 866, 340, 820, 296, 740, 304, 700, 302, 640, 300, 590, 300, gold=True)
    link("Last Press", "cap", 232, 368, 250, 330, 285, 316, 314, 308, gold=True)
    link("Still the Heart", "cap", 668, 368, 650, 330, 615, 316, 586, 308, gold=True)
    for key, ps in PLANT_STEMS.items():
        link("root", key, *ps)
    for n in t["nodes"]:
        for a in (a["n"] for g in n["needs"] for a in g if a["n"] != "root"):
            (x0, y0), (x1, y1) = PLANT[a][:2], PLANT[n["name"]][:2]
            if (a, n["name"]) in PLANT_BUDS:
                link(a, n["name"], *PLANT_BUDS[a, n["name"]])
                continue
            q, d = (1 if n["branch"] == 2 else -1), 34 * (1 if x1 > x0 else -1) * (abs(x1 - x0) > 60)
            m = (y0 + y1) / 2
            link(a, n["name"], x0 + d, y0 + q * 38, x0 + d, m, x1 - d * .9, m, x1 - d * .9, y1 - q * 40)
    # the picture is its own list of needs, so it must say what the rules say
    for n in t["nodes"]:
        if len(n["needs"]) != 1 or any(a["t"] for a in n["needs"][0]) or (n["tier"] == 1) != (n["name"] in PLANT_STEMS) or n.get("keystone") and n["branch"] < 2 and {a["n"] for a in n["needs"][0]} != {a for a, b in PLANT_BUDS if b == n["name"]}:
            raise ValueError(f"Medicine Palm: {n['name']} needs a stem of its own in _plant (hooks/tree_shapes.py)")
    for e in edges:
        low = order.get(e["to"]) == 2 or e["from"] == "Stop the Heart"
        thick = 7 if e["gold"] else 12 if e["from"] == "root" else 8
        art += _path(e["d"], "#08050a" if low else ink, _n((thick + 7) * k), more=' stroke-linecap="round"') + _path(e["d"], "#ffc53a" if e["gold"] else "#8d4fb8" if low else "#4f8f3a", _n(thick * k), more=' stroke-linecap="round"')

    art += under
    small = 8.6 if tall else 20
    a, b = pt(450, 94)
    over += say(a, b, "Start at the ground. Grow up to heal, or dig down to harm.", 11.6 if tall else 27, "#4a3018", weight=700)
    a, b = pt(14, ground - 18)
    over += say(a, b, "▲ keeps your oath", 8 if tall else 20, "#24521f", "start", 800) + say(a, b + (24 if tall else 62), "▼ using them", 8 if tall else 18, "#e3b8ff", "start", 800) + say(a, b + (33.5 if tall else 84), "breaks it", 8 if tall else 18, "#e3b8ff", "start", 800)
    a, b = pt(20, 1880)
    for i, (words, fill) in enumerate((("Each ability opens", "#ecdcff"), ("the ones it’s joined to.", "#ecdcff"), ("Nothing ever closes.", "#ffd98a"))):
        over += say(a, b + i * small * 1.3, words, small, fill, "start", 700)
    look = dict(ac="#ffe2a0", ob="#c4660c", ot="#ffffff", pb="#2c5a26", pl="#a9d67e", ft="#ffffff", ln="#fff4d8")
    return _result("plant", w, h, boxes, {}, edges, art, f'<g pointer-events="none">{over}</g>', look, wedges=wedges, min=0.62)


# ------------------------------------------------------------ Twenty Five Purities: an eye, with another in its pupil

# Each eye's purities, clockwise from the angle it starts at (0 is the top): which purity it is, its name in lines, what it does
EYES = [(0, [("Skin Turns Blades", "F", "Skin Turns|Blades", "cut you less"), ("Nothing Got In", "F", "Nothing|Got In", "see clearer"), ("See the Flaw", "S", "See the|Flaw", "know a foe"),
             ("Look Harder", "S", "Look|Harder", "miss, look more"), ("They See It Too", "M", "They See|It Too", "share the pain"), ("Unclouded", "M", "Unclouded", "never dazed"),
             ("Look Away", "W", "Look|Away", "shut it once"), ("Still Water", "W", "Still|Water", "wait, see clear")]),
        (0, [("Kettle Body", "F", "Kettle|Body", "halve a blow"), ("Through the Typhoon", "F", "Through the|Typhoon", "nothing slows you"), ("Strike the Imperfection", "S", "Strike the|Imperfection", "open them up"),
             ("Mind Like a Closed Gate", "M", "Mind Like a|Closed Gate", "no illusions"), ("Silent Rebuke", "M", "Silent|Rebuke", "shame them"), ("Three Nights of Typhoon", "W", "Three Nights|of Typhoon", "unmarked armour")]),
        (-36, [("Purity of Blood", "F", "Purity|of Blood", "never weak or blind"), ("Not a Mark on You", "F", "Not a Mark|on You", "unhurt, see twice"), ("Every Weakness", "S", "Every|Weakness", "crit more"),
               ("Self-Loathing Clarity", "M", "Self-Loathing|Clarity", "pain into blows"), ("I Already Knew", "W", "I Already|Knew", "put off the pain")]),
        (0, [("Pure Vessel", "F", "Pure|Vessel", "cancel a hit"), ("Twenty Five Cuts", "S", "Twenty|Five Cuts", "past all armour"), ("Refuse", "M", "Refuse", "ignore the Art"), ("The Font Within", "W", "The Font|Within", "heal, not bleed")])]
EYE_NODES = [n[0] for _, ns in EYES for n in ns]
EYE_FILL = {"F": "#8e2f27", "S": "#8a5a08", "M": "#54318c", "W": "#14607e"}
# each eye's middle, its iris, its pupil and half its width
EYES_WIDE = ((482, 280, 86, 446), (1062, 238, 72, 410), (1584, 224, 70, 390), (2100, 230, 84, 396))
EYES_TALL = ((226, 146, 40, 181), (558, 138, 39, 181), (880, 136, 39, 181), (1202, 136, 45, 181))


def _eyes(t, tall, host):
    w, h, places = (366, 1392, EYES_TALL) if tall else (900, 2430, EYES_WIDE)
    c, u, k = w / 2, "eyt" if tall else "eyw", .46 if tall else 1
    nodes, boxes, wedges, over, roll, gold, dark = _nodes(t), {}, {}, "", _ink.rolls(9), "#ffc53a", "#0a0508"
    # the picture is its own list of needs, so it must say what the rules say
    for i, (_, ns) in enumerate(EYES):
        for name, *_ in ns:
            want = {"n": 2, "b": i - 1} if i else None
            if nodes[name]["branch"] != i or nodes[name].get("any") != want:
                raise ValueError(f"Twenty Five Purities: {name} isn't in the eye _eyes puts it in (hooks/tree_shapes.py)")

    def pt(y, rad, a):
        return c + rad * math.sin(math.radians(a)), y - rad * math.cos(math.radians(a))

    def say(x, y, words, size, fill, weight=600, serif=False):
        return _text(x, y, words, size, fill, serif=serif, halo="", weight=weight)

    def put(key, x, y, d, lines, size, fill, label=""):  # y: the top of its name
        lw = max(sum(_WIDTHS.get(ch, .9) for ch in ln) for ln in lines) * size
        boxes[key] = {"name": nodes[key]["name"], "label": label, "lines": lines, "tier": nodes[key]["tier"], "need": "", "x": x - lw / 2 - 2, "y": y - 1, "w": lw + 4, "h": size * 1.16 * len(lines) + 2, "chips": []}
        wedges[key] = [d, round(size, 1), lines, fill]

    def almond(y, hw, r):
        q = r * 1.36
        return f"M{_n(c - hw)} {_n(y)}C{_n(c - hw * .55)} {_n(y - q)} {_n(c + hw * .55)} {_n(y - q)} {_n(c + hw)} {_n(y)}C{_n(c + hw * .55)} {_n(y + q)} {_n(c - hw * .55)} {_n(y + q)} {_n(c - hw)} {_n(y)}Z"

    def way(d):  # the line that goes deeper
        return _path(d, dark, _n(20 * k), more=' stroke-linecap="round"') + _path(d, gold, _n(10 * k), more=' stroke-linecap="round"')

    art = (f'<defs><linearGradient id="{u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1b1420"/><stop offset="1" stop-color="#050308"/></linearGradient>'
           f'<radialGradient id="{u}w"><stop offset=".45" stop-color="#fff8ec"/><stop offset="1" stop-color="#d9b9a8"/></radialGradient></defs>') + _rect(0, 0, w, h, f"url(#{u}b)")
    top, half, foot = (26, 118, 71) if tall else (62, 300, 174)  # the Form's box
    art += way(f"M{c} {foot}V{places[0][0] - places[0][1] - 4}")
    pills = ""
    for i, ((first, ns), (y, r, p, hw)) in enumerate(zip(EYES, places)):
        art += _path(almond(y, hw, r), dark, _n(16 * k), f"url(#{u}w)") + _path(almond(y, hw, r), "#c98a6b", _n(5 * k))
        for side in (-1, 1):  # its veins, more of them the deeper it is
            for _ in range(4 + 4 * i):
                n, slope = (.3 + .3 * next(roll)) * (hw - r * .8), 1.5 * next(roll) - .75
                art += _path(f"M{_n(c + side * hw)} {_n(y)}" + "".join(f"L{_n(c + side * (hw - n * j / 5))} {_n(y + slope * n * j / 5 + (next(roll) - .5) * 12 * k)}" for j in range(1, 6)), "#c0282a", _n(2 * k), more=' opacity=".4"')
        art += _circle(c, y, r + 7 * k, dark)
        step = 360 / len(ns)
        for j, (key, purity, broken, does) in enumerate(ns):
            m, r0, g1, g0 = first + (j + .5) * step, p + 8 * k, math.degrees(2.5 * k / r), math.degrees(2.5 * k / (p + 8 * k))
            pts = [pt(y, r, m - step / 2 + g1), pt(y, r, m + step / 2 - g1), pt(y, r0, m + step / 2 - g0), pt(y, r0, m - step / 2 + g0)]
            d = "M%.1f %.1fA%g %g 0 0 1 %.1f %.1fL%.1f %.1fA%g %g 0 0 0 %.1f %.1fZ" % (*pts[0], r, r, *pts[1], *pts[2], r0, r0, *pts[3])
            for _ in range(int(step / (8 if tall else 4))):  # the threads of the iris
                a = m + (next(roll) - .5) * (step - 5)
                over += _path("M%.1f %.1fL%.1f %.1f" % (*pt(y, p + 10 * k, a), *pt(y, p + (.3 + .65 * next(roll)) * (r - p), a)), "#ffffff", _n(2 * k), more=' opacity=".13"')
            lines, level = broken.split("|"), abs(math.sin(math.radians(m)))
            room = (r - p) * (.6 + .32 * level) if len(ns) > 4 and level > .1 else (r - p) * .84
            size = min(12 if tall else 23, room / max(sum(_WIDTHS.get(ch, .9) for ch in ln) for ln in lines))
            note = 0 if tall else min(15.5, room * 1.08 / (len(does) * .52))
            x, b = pt(y, (p + r) / 2 + (13 if len(ns) == 8 else 9) * (k if tall else 1), m)
            b -= (size * 1.16 * len(lines) + note * 1.2) / 2
            put(key, x, b, d, lines, size, EYE_FILL[purity], "Keystone" if i == 3 else "")
            if note:
                over += say(x, b + size * 1.16 * len(lines) + note, does, round(note, 1), "#fff1da")
        if i < 3:
            deep = places[i + 1][0] - places[i + 1][1] - 10 * k
            over += way(f"M{c} {y + p}V{_n(deep)}") + way(f"M{_n(c - 20 * k)} {_n(deep - 16 * k)}L{c} {_n(deep + 6 * k)}L{_n(c + 20 * k)} {_n(deep - 16 * k)}")
            over += _circle(c, y, p, "#060308", f' stroke="{gold}" stroke-width="{_n(6 * k)}"')
            z = (11.5, 8.4, 11) if tall else (21, 17, 22)
            over += say(c, y - z[2] * .7, "ANY TWO", z[0], "#ffd98a", 800) + say(c, y + z[2] * .42, "and you can", z[1], "#ffffff") + say(c, y + z[2] * 1.4, "look deeper", z[1], "#ffffff")
            gy, pw, ph, fs = (y + r + places[i + 1][0] - places[i + 1][1]) / 2, *((170, 21, 11) if tall else (340, 42, 20.5))
            pills += f'<rect x="{_n(c - pw / 2)}" y="{_n(gy - ph / 2)}" width="{pw}" height="{ph}" rx="{ph / 2}" fill="#5a0f12" stroke="{gold}" stroke-width="{_n(4 * k)}"/>' + say(c, gy + fs * .35, "Give up something human", fs, "#ffffff", 700)
        else:
            z = (12, 9.5, 11) if tall else (25, 18, 27)
            put("cap", c, y - (29 if tall else 51), f"M{c - p} {y}A{p} {p} 0 1 1 {c + p} {y}A{p} {p} 0 1 1 {c - p} {y}Z", ["The Last", "Purity"], z[0], "#0c060f", "Capstone")
            over += say(c, y + z[2] * 1.15, "Tier V", z[1], "#ffe3c8", 700) + say(c, y + z[2] * 1.95, "any three", z[1], "#ffd98a", 800)
        if tall:  # no room in the whites, so the Tier goes above, in the corner
            over += _text(8, y - r * .8, "Tier " + ROMAN[i + 1], 12.5, "#ffd98a", halo="", anchor="start") + _text(w - 8, y - r * .8, f"{len(ns)} purities", 9.5, "#eadfe6", serif=False, halo="", weight=600, anchor="end")
        else:
            x = c - (r + hw) / 2 - 1
            over += _text(x, y - 7, "Tier", 19, "#5a1512", halo="", weight=800) + _text(x, y + 26, ROMAN[i + 1], 32, "#5a1512", halo="", weight=800) + _text(w - x, y - 7, str(len(ns)), 30, "#5a1512", halo="", weight=800) + say(w - x, y + 16, "purities", 17, "#5a1512", 700)
    over += pills
    rad = 10 if tall else 24
    d = f"M{c - half + rad} {top}H{c + half - rad}Q{c + half} {top} {c + half} {top + rad}V{foot - rad}Q{c + half} {foot} {c + half - rad} {foot}H{c - half + rad}Q{c - half} {foot} {c - half} {foot - rad}V{top + rad}Q{c - half} {top} {c - half + rad} {top}Z"
    big = (9.5, 14, 8.6) if tall else (18, 32, 18.5)
    put("root", c, top + (13.5 if tall else 33), d, ["First Purity"], big[1], "#1e4a6e", "Form")
    over += say(c, top + (10.5 if tall else 26), "START HERE", big[0], "#ffe9b0", 800) + say(c, foot - (6 if tall else 15), "the Form: the eye that can’t close", big[2], "#e8f3ff")
    over += say(c, 17 if tall else 42, "Look into the eye. Inside it is another eye.", 12.5 if tall else 27, "#fff6e2", 700)
    key = (("F", "Flesh: can’t hurt you"), ("S", "Sight: what you see"), ("M", "Mind: can’t bend you"), ("W", "Water: living with it"))
    for i, (q, words) in enumerate(key):
        x, y = (30 + 166 * (i % 2), 1350 + 15 * (i // 2)) if tall else (24 + 222 * i, 2374)
        over += _circle(x, y, 4.5 if tall else 9, EYE_FILL[q], f' stroke="#ffe2c0" stroke-width="{1.2 if tall else 2.5}"') + _text(x + (8 if tall else 16), y + (3.5 if tall else 6), words, 10 if tall else 17.5, "#f3e9ee", serif=False, halo="", weight=600, anchor="start")
    over += say(c, h - (9 if tall else 14), "The last costs a piece of your body. Nothing ever closes.", 10.5 if tall else 21, "#ffd98a", 700)
    look = dict(ac="#ffe2a0", ob="#c4660c", ot="#ffffff", pb="#241b2c", pl="#e8c9a8", ft="#ffffff", ln="#ffc53a")
    return _result("eyes", w, h, boxes, {}, [], art, f'<g pointer-events="none">{over}</g>', look, wedges=wedges, min=0.62)


# ------------------------------------------------------------ Pattram Sword Hand: an oak that withers

# Each ability: where it is in a picture 1000 across, which side of the art it's on, and its name in lines (and in
# lines on a phone, when they differ). Three pairs of limbs, one pair for each breath
OAK = {"First Blood": (402, 1455, "kill", "First|Blood"), "A Few Serious Blows": (246, 1380, "kill", "A Few|Serious|Blows"), "Kill to Rest": (90, 1295, "kill", "Kill to|Rest"), "Terrible Sight": (98, 1092, "key", "Terrible|Sight"),
       "Part Flesh": (598, 1455, "cut", "Part|Flesh"), "Sunder Armour": (754, 1380, "cut", "Sunder|Armour"), "Cleave Bone": (910, 1295, "cut", "Cleave|Bone"), "Sever Rock": (902, 1092, "key", "Sever|Rock"),
       "Low Oak Opening": (402, 1148, "kill", "Low Oak|Opening"), "Killer's Stare": (258, 1028, "kill", "Killer's|Stare"), "Two Blows, One Breath": (150, 865, "kill", "Two Blows,|One Breath"),
       "Practice on Trees": (598, 1148, "cut", "Practice|on Trees"), "Disarming Chop": (742, 1028, "cut", "Disarming|Chop"), "Bare-Skin Killer": (850, 865, "cut", "Bare-Skin|Killer"),
       "Fists Like Wood": (402, 830, "worn", "Fists|Like Wood"), "Ruined Body": (290, 688, "worn", "Ruined|Body"), "Exhausted Killer": (372, 528, "worn", "Exhausted|Killer"),
       "Train Until You Vomit": (598, 830, "worn", "Train Until|You Vomit"), "Last Strength": (646, 580, "worn", "Last|Strength"), "Three Monks": (500, 380, "key", "Three Monks")}
OAK_FILL = {"kill": "#8f1f1c", "cut": "#33475a", "worn": "#6a5a45", "key": "#7a5206"}
OAK_TWIGS = {("A Few Serious Blows", "Two Blows, One Breath"): "206 1318 178 1260 178 1120 176 1020 174 980 164 956 156 930",
             ("Killer's Stare", "Exhausted Killer"): "290 964 288 880 250 840 214 770 184 700 200 600 294 548",
             ("Sunder Armour", "Bare-Skin Killer"): "794 1318 822 1260 822 1120 824 1020 826 980 836 956 844 930",
             ("Disarming Chop", "Last Strength"): "710 964 712 880 750 820 744 750 738 700 710 670 682 646"}
LEAF = "M0 22C-3 14-13 16-12 8C-20 6-18-4-11-5C-15-14-6-18-3-13C-4-22 4-22 3-13C6-18 15-14 11-5C18-4 20 6 12 8C13 16 3 14 0 22Z"


def _oak(t, tall, host):
    k = .366 if tall else 1
    w, h, u = 366 if tall else 1000, 668 if tall else 1810, "okt" if tall else "okw"
    nodes, boxes, wedges, over, roll = _nodes(t), {}, {}, "", _ink.rolls(11)

    def rnd(a, b): return a + (b - a) * next(roll)

    def put(key, x, y, bw, bh, lines, size, fill, label="", rad=16, dy=0):
        n, x, y, bw, bh, q = nodes[key], x * k, y * k, bw * k, bh * k, rad * k
        size = round(min(size, (bw - (5 if tall else 14)) / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)), 1)
        lw, a, b = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size, x - bw / 2, y - bh / 2
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw / 2 - 2, "y": y - dy - size * .58 * len(lines) - 1, "w": lw + 4, "h": size * (1.16 * len(lines) + .08) + 2, "chips": []}
        wedges[key] = [f"M{_d(a + q, b)}H{_n(a + bw - q)}Q{_d(a + bw, b, a + bw, b + q)}V{_n(b + bh - q)}Q{_d(a + bw, b + bh, a + bw - q, b + bh)}H{_n(a + q)}Q{_d(a, b + bh, a, b + bh - q)}V{_n(b + q)}Q{_d(a, b, a + q, b)}Z", size, lines, fill]

    put("root", 500, 1661, 380, 86, ["Sword Hand"], 13 if tall else 32, "#1e4a6e", "Form", 20)
    for key, (x, y, side, broken) in OAK.items():
        bw, bh = (270, 98) if key == "Three Monks" else (150 if tall else 142, 118)
        put(key, x, y, bw, bh, broken.split("|"), (11.5 if key == "Three Monks" else 9.4) if tall else (28 if key == "Three Monks" else 23), OAK_FILL[side], "Keystone" if side == "key" else "")
        a, b = (x - bw / 2 + (12 if x - bw / 2 > 25 else 20)) * k, (y - bh / 2 + 2) * k
        over += _circle(a, b, 6.4 if tall else 15, "#0f0b08", f' stroke="#e9bd5c" stroke-width="{1 if tall else 1.8}"') + _text(a, b + (2.4 if tall else 5), ROMAN[nodes[key]["tier"]], 6.8 if tall else 14, "#f0d9a8", halo="")
    put("cap", 500, 203, 620, 150, ["Evil School"], 16 if tall else 42, "#5a0d0d", "Capstone", 30, 4 if tall else 12)

    # evening behind a low oak: its bark, its limbs, and leaves thick low down and none at the top
    bark, rim = "#2a1b16", "#120a08"
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8d8a86"/><stop offset=".35" stop-color="#c9bda6"/><stop offset=".8" stop-color="#e3b878"/><stop offset="1" stop-color="#8a5a30"/></linearGradient>'
           f'<radialGradient id="{u}s"><stop stop-color="#fff2cf" stop-opacity=".9"/><stop offset="1" stop-color="#ffd98f" stop-opacity="0"/></radialGradient><path id="{u}l" d="{LEAF}"/></defs>'
           f'<rect width="1000" height="1826" fill="url(#{u})"/><circle cx="500" cy="1230" r="640" fill="url(#{u}s)"/>'
           '<path d="M0 1600Q250 1552 500 1570T1000 1592V1826H0Z" fill="#2b1a12"/><path d="M0 1638Q300 1598 620 1622T1000 1630V1826H0Z" fill="#1c100b"/>')

    def limb(pts, w0, w1):  # a tapering branch through points
        p, q = [pts[0]] + pts + [pts[-1]], []
        for i in range(1, len(p) - 2):
            for j in range(8):
                v, (a, b, c, e) = j / 8, p[i - 1:i + 3]
                q.append(tuple(.5 * (2 * b[m] + (c[m] - a[m]) * v + (2 * a[m] - 5 * b[m] + 4 * c[m] - e[m]) * v * v + (3 * b[m] - a[m] - 3 * c[m] + e[m]) * v ** 3) for m in (0, 1)))
        q.append(pts[-1])
        left, right = [], []
        for i, (x, y) in enumerate(q):
            (x2, y2), (x1, y1) = q[min(i + 1, len(q) - 1)], q[max(i - 1, 0)]
            n, wide = math.hypot(x2 - x1, y2 - y1) or 1, (w0 + (w1 - w0) * i / (len(q) - 1)) / 2 * rnd(.93, 1.07)
            left.append((x - (y2 - y1) / n * wide, y + (x2 - x1) / n * wide))
            right.append((x + (y2 - y1) / n * wide, y - (x2 - x1) / n * wide))
        return _path("M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in left + right[::-1]) + "Z", rim, 3, bark, ' stroke-linejoin="round"')

    def leaves(pts, n, spread, colours):
        out = ""
        for _ in range(n):
            i, v = int(next(roll) * (len(pts) - 1)), next(roll)
            a, r = next(roll) * math.tau, spread * math.sqrt(next(roll))
            x, y = (pts[i][m] + (pts[i + 1][m] - pts[i][m]) * v for m in (0, 1))
            out += f'<use href="#{u}l" transform="translate({x + r * math.cos(a):.0f} {y + r * .8 * math.sin(a):.0f}) rotate({rnd(0, 360):.0f}) scale({rnd(1, 1.9):.1f})" fill="{colours[int(next(roll) * len(colours))]}"/>'
        return out

    def flip(pts): return [(1000 - x, y) for x, y in pts]

    def places_(*names): return [OAK[n][:2] for n in names]
    low = [(480, 1490)] + places_("First Blood", "A Few Serious Blows", "Kill to Rest") + [(70, 1190), (98, 1070)]
    mid = [(480, 1180)] + places_("Low Oak Opening", "Killer's Stare") + [(185, 965), (150, 845)]
    red, brown = ("#6e1713", "#8a2418", "#a63a1c", "#571210", "#7a1d2a"), ("#a8551f", "#8a3a1a", "#b8752e")
    art += '<g opacity=".93">' + "".join(leaves(f(low[1:]), 220, 118, red) + leaves(f(mid[2:]), 44, 92, brown) for f in (list, flip)) + "</g>"
    for q in ([(360, 580), (262, 570), (205, 510)], [(296, 680), (215, 655), (160, 670)], [(376, 520), (330, 450), (270, 420)], [(655, 680), (745, 620), (800, 560)], [(646, 570), (710, 500), (770, 480)],
              [(745, 620), (800, 640), (850, 620)], [(500, 400), (420, 320), (330, 300)], [(500, 400), (590, 320), (680, 310)]):
        art += limb(q, 15, 3)
    art += limb([(500, 440), (376, 540)], 24, 18) + limb([(500, 440), (646, 580)], 24, 18)
    for f in (list, flip):
        art += limb(f(low), 66, 24) + limb(f(mid), 46, 16)
    art += limb([(490, 865)] + places_("Fists Like Wood", "Ruined Body") + [(310, 615), (376, 520)], 28, 14) + limb([(510, 865), OAK["Train Until You Vomit"][:2], (655, 715), (646, 580)], 28, 14)
    art += _path("M330 1622Q408 1580 412 1470Q420 1320 428 1170Q440 960 452 820Q470 620 484 420H516Q530 620 548 820Q560 960 572 1170Q580 1320 588 1470Q592 1580 670 1622Q590 1610 560 1636Q500 1612 440 1636Q410 1610 330 1622Z", rim, 4, bark)
    for _ in range(34):
        y = rnd(520, 1540)
        x = 500 + rnd(-1, 1) * (16 + (y - 420) * .062)
        art += _path(f"M{x:.0f} {y:.0f}q{rnd(-6, 6):.0f} 30 {rnd(-4, 4):.0f} {rnd(40, 80):.0f}", "#4a342a", 3)

    # what opens what
    edges = []

    def link(a, b, ln, gold=False): edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d, "ln": ln})

    def curve(ps, names, gold=False):
        ps = [float(p) * k for p in ps.split()]
        ln = _Line(*ps[:2])
        for i in range(2, len(ps), 6):
            ln.curve(*ps[i:i + 6])
        link(*names, ln, gold)
    for key in ("First Blood", "Part Flesh", "Low Oak Opening", "Practice on Trees", "Fists Like Wood", "Train Until You Vomit"):
        x, y = OAK[key][:2]
        link("root", key, _Line(500 * k, 1618 * k).to(500 * k, (y + 44) * k).curve(500 * k, (y + 14) * k, (500 + (x - 500) * .4) * k, y * k, x * k, y * k))
    for run in (("First Blood", "A Few Serious Blows", "Kill to Rest", "Terrible Sight"), ("Part Flesh", "Sunder Armour", "Cleave Bone", "Sever Rock"), ("Low Oak Opening", "Killer's Stare", "Two Blows, One Breath"),
                ("Practice on Trees", "Disarming Chop", "Bare-Skin Killer"), ("Fists Like Wood", "Ruined Body", "Exhausted Killer", "Three Monks"), ("Train Until You Vomit", "Last Strength", "Three Monks")):
        for a, b in zip(run, run[1:]):
            link(a, b, _Line(OAK[a][0] * k, OAK[a][1] * k).to(OAK[b][0] * k, OAK[b][1] * k))
    for pair, ps in OAK_TWIGS.items():
        curve(ps, pair)
    curve("48 1034 10 680 40 310 196 210", ("Terrible Sight", "cap"), True)
    curve("952 1034 990 680 960 310 804 210", ("Sever Rock", "cap"), True)
    link("Three Monks", "cap", _Line(500 * k, 335 * k).to(500 * k, 275 * k), True)
    # the picture is its own list of needs, so it must say what the rules say
    drawn = {}
    for e in edges:
        drawn.setdefault(e["to"], set()).add(e["from"])
    for key in OAK:
        if len(nodes[key]["needs"]) != 1 or {a["n"] for a in nodes[key]["needs"][0]} != drawn[key]:
            raise ValueError(f"Pattram Sword Hand: the lines to {key} in _oak (hooks/tree_shapes.py) aren't what it needs")
    art = f'<g transform="scale({k})">{art}</g>' if tall else art
    for colour, wide in (("#120a08", 15), ("#f3dfb8", 7)):
        art += _path(" ".join(e["d"] for e in edges if not e["gold"]), colour, _n(wide * k * (1.25 if tall else 1)), more=' stroke-linecap="round" stroke-linejoin="round"')
    for colour, wide in (("#6b4100", 14), ("#ffd766", 6)):
        art += _path(" ".join(e["d"] for e in edges if e["gold"]), colour, _n(wide * k * (1.25 if tall else 1)), more=' stroke-linecap="round"')
    for e in edges:
        del e["ln"]

    def say(x, y, lines, size, fill="#1c100b", step=1.35):
        return "".join(_text(x * k, y * k + i * size * step, ln, size, fill, serif=False, halo="", weight=700) for i, ln in enumerate(lines))
    for y, name in ((1330, "First"), (1028, "Second"), (718, "Last")):
        bw, bh = (118, 72) if not tall else (134, 78)
        over += _rect((500 - bw / 2) * k, (y - bh / 2) * k, bw * k, bh * k, "#120a08", f' rx="{_n(12 * k)}" stroke="#c9a15a" stroke-width="{1.2 if tall else 3}"') + say(500, y - (9 if tall else 7), [name, "breath"], 9.4 if tall else 23, "#ffe9c2", 1.12)
    over += say(500, 34 if not tall else 36, ["Start on any limb and go out along it.", "Twigs reach the limb above."], 10.4 if tall else 23)
    over += say(500, 252 if not tall else 254, ["Any two of the three gold ones open it."], 8.4 if tall else 19, "#ffd98a")
    over += say(500, 1738 if not tall else 1744, ["Red: how fast you kill. Blue: what you cut through.", "Brown: how you fight on when you're winded."], 9.6 if tall else 21, "#f3e0c4")
    look = dict(ac="#ffe2a0", ob="#ffc94d", ot="#241400", pb="#241713", pl="#d9c7a4", ft="#ffffff", ln="#fff1cf")
    return _result("oak", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.76)


# ------------------------------------------------------------ Leisure Kicks: a staircase you can take two steps at a time

# The steps from the bottom up, with their colour. Each needs one of the two below it, and the abbess's door is step 19
STAIRS = {"Flicker Kick": ("foot", "Flicker|Kick"), "Is That All?": ("tongue", "Is That|All?"), "Long Legs": ("foot", "Long|Legs"), "Fine Silk": ("tongue", "Fine|Silk"), "The Sleeve Falls Back": ("hand", "The Sleeve|Falls Back"),
          "Two Kicks": ("foot", "Two|Kicks"), "Mock the Fallen": ("tongue", "Mock the|Fallen"), "Sweep": ("foot", "Sweep"), "Pour Another": ("tongue", "Pour|Another"), "They All Saw That": ("hand", "They All|Saw That"),
          "Kick the Head Off": ("foot", "Kick the|Head Off"), "Den of Sin": ("tongue", "Den of|Sin"), "Heel on the Neck": ("foot", "Heel on|the Neck"), "Don't Touch the Silk": ("tongue", "Don't Touch|the Silk"), "Nobody Gets Up": ("hand", "Nobody|Gets Up"),
          "Rain of Heels": ("foot", "Rain of|Heels"), "Shame": ("tongue", "Shame"), "Both Hands": ("hand", "Both|Hands")}
STAIR_FILL = {"foot": ("#8e2f3f", "#ff9aa6"), "tongue": ("#5d3692", "#cda6ff"), "hand": ("#8a5f0c", "#ffd766")}


def _stairs(t, tall, host):
    k = .366 if tall else 1
    w, h, u = 366 if tall else 1000, 746 if tall else 2036, "stt" if tall else "stw"
    nodes, boxes, wedges, over = _nodes(t), {}, {}, ""
    sw, sh, rise, wide = 176, 118, 42, 182
    steps, at = list(STAIRS), {}
    for i, key in enumerate(steps):  # five to a flight, and each flight goes back the other way
        f, j = divmod(i, 5)
        d = -1 if f % 2 else 1
        at[key] = (500 + d * (j - 2) * wide, 1740 - f * 394 - j * rise)

    def put(key, x, y, bw, bh, lines, size, fill, label="", rad=5, dy=0):
        n, x, y, bw, bh, q = nodes[key], x * k, y * k, bw * k, bh * k, rad * k
        size = round(min(size, (bw - (4 if tall else 14)) / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)), 1)
        lw, a, b = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size, x - bw / 2, y - bh / 2
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw / 2 - 2, "y": y - dy - size * .58 * len(lines) - 1, "w": lw + 4, "h": size * (1.16 * len(lines) + .08) + 2, "chips": []}
        wedges[key] = [f"M{_d(a + q, b)}H{_n(a + bw - q)}Q{_d(a + bw, b, a + bw, b + q)}V{_n(b + bh - q)}Q{_d(a + bw, b + bh, a + bw - q, b + bh)}H{_n(a + q)}Q{_d(a, b + bh, a, b + bh - q)}V{_n(b + q)}Q{_d(a, b, a + q, b)}Z", size, lines, fill]

    put("root", 228, 1900, 380, 82, ["Beneath My Feet"], 12 if tall else 32, "#1e4a6e", "Form", 20)
    for key, (side, broken) in STAIRS.items():
        x, y = at[key]
        fill, edge = STAIR_FILL[side]
        put(key, x, y, sw, sh, broken.split("|"), 10 if tall else 25, fill, "Keystone" if nodes[key].get("keystone") else "", dy=-6 if not tall else -2)
        over += _rect((x - sw / 2 - 4) * k, (y - sh / 2 - 9) * k, (sw + 8) * k, 13 * k, edge, f' rx="{_n(4 * k)}"')
        over += _text(x * k, (y - sh / 2 + 24) * k + (1.4 if tall else 0), ROMAN[nodes[key]["tier"]], 6.8 if tall else 16, "#fff1d6", halo="")
    put("cap", 500, 214, 660, 116, ["The Head Leaves the Body"], 15 if tall else 40, "#5a0d0d", "Capstone", 4, 4 if tall else 12)

    # dusk over a mountain, the stone under each flight, lanterns, and the abbess's house at the top
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5a1f2c"/><stop offset=".3" stop-color="#2c1428"/><stop offset="1" stop-color="#0f0b18"/></linearGradient>'
           f'<radialGradient id="{u}m"><stop stop-color="#ffdf9a" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient><radialGradient id="{u}l"><stop stop-color="#ffcf6a" stop-opacity=".8"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient></defs>'
           f'<rect width="1000" height="2040" fill="url(#{u})"/><circle cx="250" cy="230" r="330" fill="url(#{u}m)"/>'
           '<path d="M0 2040V1560L60 1400L30 1240L130 1010L110 840L210 640L240 460L330 310H1000V2040Z" fill="#1a1222"/><path d="M1000 2040V380L930 430L960 630L900 790L960 990L1000 1080Z" fill="#241730"/>')
    for f in range(4):
        row = sorted(at[q] for q in steps[f * 5:f * 5 + 5])
        low = max(y for _, y in row) + sh / 2 + 22
        d = f"M{row[0][0] - sw / 2 - 3} {low}" + "".join(f"L{x - sw / 2 - 3} {y - sh / 2}L{x + sw / 2 + 3} {y - sh / 2}" for x, y in row)
        art += _path(d + f"L{row[-1][0] + sw / 2 + 3} {low}Z", "#57415d", 3, "#3a2a40")
    for x, y in ((74, 1370), (926, 976), (74, 560), (200, 452)):
        art += (f'<circle cx="{x}" cy="{y + 22}" r="62" fill="url(#{u}l)"/>' + _path(f"M{x} {y - 16}V{y}M{x} {y + 42}v16", "#ffcf6a", 3)
                + f'<rect x="{x - 17}" y="{y}" width="34" height="42" rx="13" fill="#d8352a" stroke="#ffcf6a" stroke-width="3"/>')
    art += _path("M110 138Q200 130 240 92H760Q800 130 890 138L868 160H132Z", "#ffcf6a", 5, "#b3261e") + _path("M300 92L330 62H670L700 92Z", "#ffcf6a", 4, "#7d1712")

    # what opens what: the next step, and the one after it
    edges = []

    def link(a, b, ln, gold=False): edges.append({"from": a, "to": b, "dotted": False, "gold": gold, "d": ln.d})

    def tip(ln, x, y, ang, r):  # an arrowhead: two short strokes
        for side in (2.55, -2.55):
            ln.d += f" M{_d((x + r * math.cos(ang + side)) * k, (y + r * math.sin(ang + side)) * k)} L{_d(x * k, y * k)}"
        return ln

    def arc(a, b, x0, y0, x1, y1, x2, y2, x3, y3):
        link(a, b, tip(_Line(x0 * k, y0 * k).curve(*(v * k for v in (x1, y1, x2, y2, x3, y3))), x3, y3, math.atan2(y3 - y2, x3 - x2), 20))
    top = sh / 2 + 11
    for i, key in enumerate(steps):
        x, y = at[key]
        if i < 2:
            foot = y + sh / 2 + 6
            link("root", key, tip(_Line(x * k, 1880 * k).to(x * k, foot * k), x, foot, -math.pi / 2, 20))
        if i + 1 < len(steps):
            nx, ny = at[steps[i + 1]]
            if i % 5 == 4:  # round the corner, straight up to the next flight
                foot = ny + sh / 2 + 6
                link(key, steps[i + 1], tip(_Line(x * k, (y - top) * k).to(nx * k, foot * k), nx, foot, -math.pi / 2, 20))
            elif i:  # they touch
                link(key, steps[i + 1], _Line(x * k, y * k).to(nx * k, ny * k))
        if i + 2 < len(steps):
            nx, ny = at[steps[i + 2]]
            d = 1 if nx > x else -1
            if i % 5 < 3:  # over a step
                arc(key, steps[i + 2], x + d * 26, y - top, x + d * 80, y - top - 104, nx - d * 100, ny - top - 88, nx - d * 26, ny - top - 4)
            else:
                foot = ny + sh / 2 + 6
                arc(key, steps[i + 2], x + d * 40, y - top, x + d * 40, y - top - 60, nx - d * 40, foot + 70, nx - d * 40, foot)
    for key in ("Shame", "Both Hands"):
        x, y = at[key]
        link(key, "cap", tip(_Line(x * k, (y - top) * k).to(x * k, 280 * k), x, 280, -math.pi / 2, 20), True)
    # the picture is its own list of needs, so it must say what the rules say
    drawn = {}
    for e in edges:
        drawn.setdefault(e["to"], set()).add(e["from"])
    for key in steps + ["cap"]:
        needs = t["capstone"]["needs"] if key == "cap" else nodes[key]["needs"]
        if len(needs) != 1 or {"root" if a["n"] == "Form" else a["n"] for a in needs[0]} != drawn[key]:
            raise ValueError(f"Leisure Kicks: the lines to {key} in _stairs (hooks/tree_shapes.py) aren't what it needs")
    art = f'<g transform="scale({k})">{art}</g>' if tall else art
    for gold, colour, wide in ((False, "#0c0813", 10), (True, "#4a2c00", 13), (False, "#cbb8d6", 4), (True, "#ffd766", 6)):
        art += _path(" ".join(e["d"] for e in edges if e["gold"] == gold), colour, _n(wide * k * (1.15 if tall else 1)), more=' stroke-linecap="round" stroke-linejoin="round"')

    def say(x, y, lines, size, fill="#f2dfe2", step=1.35):
        return "".join(_text(x * k, y * k + i * size * step, ln, size, fill, serif=False, halo="", weight=700) for i, ln in enumerate(lines))
    over += say(500, 40, ["Every step opens the next two, so you can always skip one."], 9.8 if tall else 25)
    over += say(500, 262 if not tall else 262, ["Shame or Both Hands opens it."], 8.4 if tall else 19, "#ffd98a")
    for i, (side, words) in enumerate((("foot", "Red: how you kick"), ("tongue", "Violet: how you taunt"), ("hand", "Gold: the killing blow"))):
        over += _rect(530 * k, (1866 + i * 34) * k, 24 * k, 24 * k, STAIR_FILL[side][0], f' rx="{_n(4 * k)}" stroke="{STAIR_FILL[side][1]}" stroke-width="{1.2 if tall else 3}"')
        over += say((726 if not tall else 736), 1885 + i * 34, [words], 9.4 if tall else 22)
    over += say(500, 2008, ["Skipped steps never close."], 9.6 if tall else 22)
    look = dict(ac="#ffe2a0", ob="#ffe9ae", ot="#241400", pb="#241713", pl="#cbb8d6", ft="#ffffff", ln="#fff4ea")
    return _result("stairs", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.76)


# ------------------------------------------------------------ Empty Palms: one palm becomes many, many become one

# Each ability: its place in a picture 1000 across, how wide it is, which side it's on, and its name in lines. Those on
# the left and right are open hands, and the Mantra between them is written on plates
PALMS = {"No Wasted Palm": (120, 1750, 150, "many", "No|Wasted|Palm"), "Knees and Jabs": (75, 1430, 150, "many", "Knees|and Jabs"), "Every Palm Lands": (160, 1220, 150, "many", "Every|Palm|Lands"),
         "A Palm for Everyone": (70, 740, 150, "many", "A Palm for|Everyone"), "Too Many to Count": (155, 970, 150, "many", "Too Many|to Count"), "Burning Finger": (262, 740, 150, "many", "Burning|Finger"),
         "Empty Palm Vanquishes the Wicked": (160, 460, 270, "key", "Empty Palm|Vanquishes|the Wicked"),
         "Made for Monsters": (700, 1800, 150, "one", "Made for|Monsters"), "Bell Across the Yard": (815, 1605, 150, "one", "Bell|Across|the Yard"), "Push of Air": (925, 1800, 150, "one", "Push|of Air"),
         "The Great Palm": (700, 1340, 200, "one", "The Great|Palm"), "Ovis' Palm": (905, 1340, 170, "one", "Ovis'|Palm"), "Handprint in the Street": (800, 980, 250, "one", "Handprint|in the Street"),
         "YISUN's Open Palm": (775, 470, 290, "key", "YISUN's|Open Palm"),
         "Wisdom": (345, 1750, 150, "calm", "Wisdom"), "Little-Finger Parry": (510, 1750, 150, "calm", "Little-Finger|Parry"), "Restraint": (325, 1390, 146, "calm", "Restraint"),
         "Prayer of Forgiveness": (482, 1390, 146, "calm", "Prayer of|Forgiveness"), "Emptiness": (420, 1000, 190, "calm", "Emptiness"), "Turn the Point": (430, 500, 160, "keyplate", "Turn|the Point")}
PALM_FILL = {"many": "#1b626b", "one": "#434799", "key": "#8a5f0c", "calm": "#4d4a5e", "keyplate": "#8a5f0c"}


def _hand(x, y, w, k):
    """The outline of an open hand, fingers up, round (x, y), the middle of its palm. Thumbs point at the middle of the picture."""
    p, h, m, fw = w * .44, w * (.4 if w < 180 else .37), 1 if x < 500 else -1, w * .88 / 4
    q = f"M{_d((x - m * p * .5) * k, (y + h) * k)}"

    def at(dx, dy): return _d((x + m * dx) * k, (y + dy) * k)
    q += f"Q{at(-p, h)} {at(-p, h * .25)}L{at(-p, -h)}"
    for i, long in enumerate((.26, .38, .42, .35)):  # from the little finger to the thumb's side
        a, b, lean, top = -p + i * fw + fw * .04, -p + (i + 1) * fw - fw * .04, (i - 1.5) * w * .022, -h - w * long
        q += f"L{at(a, -h)}L{at(a + lean, top + fw / 2)}C{at(a + lean, top - fw * .12)} {at(b + lean, top - fw * .12)} {at(b + lean, top + fw / 2)}L{at(b, -h)}"
    q += f"L{at(p, -h * .2)}L{at(p + w * .09, -h * .62)}C{at(p + w * .14, -h * .98)} {at(p + w * .27, -h * .72)} {at(p + w * .2, -h * .36)}L{at(p + w * .02, h * .5)}Q{at(p * .9, h)} {at(p * .5, h)}Z"
    return q


def _palms(t, tall, host):
    k = .366 if tall else 1
    w, h, u = 366 if tall else 1000, 768 if tall else 2098, "ept" if tall else "epw"
    nodes, boxes, wedges, over = _nodes(t), {}, {}, ""

    def put(key, x, y, room, shape, lines, size, fill, label="", dy=0):
        n, x, y = nodes[key], x * k, y * k
        size = round(min(size, room * k / max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines)), 1)
        lw = max(sum(_WIDTHS.get(c, .9) for c in ln) for ln in lines) * size
        boxes[key] = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": "", "x": x - lw / 2 - 2, "y": y - dy * k - size * .58 * len(lines) - 1, "w": lw + 4, "h": size * (1.16 * len(lines) + .08) + 2, "chips": []}
        wedges[key] = [shape, size, lines, fill]

    def plate(x, y, bw, bh, r):
        a, b, bw, bh, q = (x - bw / 2) * k, (y - bh / 2) * k, bw * k, bh * k, r * k
        return f"M{_d(a + q, b)}H{_n(a + bw - q)}Q{_d(a + bw, b, a + bw, b + q)}V{_n(b + bh - q)}Q{_d(a + bw, b + bh, a + bw - q, b + bh)}H{_n(a + q)}Q{_d(a, b + bh, a, b + bh - q)}V{_n(b + q)}Q{_d(a, b, a + q, b)}Z"

    put("root", 500, 1954, 400, plate(500, 1954, 420, 84, 22), ["Aligned Meridians"], 12.4 if tall else 32, "#1e4a6e", "Form")
    for key, (x, y, bw, side, broken) in PALMS.items():
        flat = side in ("calm", "keyplate")
        lines = broken.split("|")
        size = 9.2 if tall else 24
        if bw > 180 and not flat:
            size = (10.4 if bw < 220 else 11.2 if bw < 280 else 13.6) if tall else (27 if bw < 220 else 29 if bw < 280 else 36)
        elif key == "Emptiness":
            size = 11 if tall else 29
        put(key, x, y, bw - 8 if flat else bw * .86, plate(x, y, bw, 108, 12) if flat else _hand(x, y, bw, k), lines, size, PALM_FILL[side], "Keystone" if side in ("key", "keyplate") else "", -12 if flat else -14 if len(lines) == 3 and bw < 180 else -8 if bw < 180 else -4)
        top = y - 32 if flat else y - bw * .37 + (16 if len(lines) < 3 or bw > 180 else 13)
        over += _text(x * k, top * k + (1.4 if tall else 0), ROMAN[nodes[key]["tier"]], 6.4 if tall else 15, "#fff1d6", halo="")
    put("cap", 500, 152, 560, plate(500, 152, 600, 112, 28), ["The First Palm"], 16 if tall else 42, "#5a0d0d", "Capstone", 12)

    # night air, rings going out from two still hands, and a palm as big as the sky
    art = (f'<defs><linearGradient id="{u}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2a2340"/><stop offset=".4" stop-color="#141a30"/><stop offset="1" stop-color="#0a0d18"/></linearGradient></defs><rect width="1000" height="2100" fill="url(#{u})"/>')
    for r in range(150, 1950, 95):
        art += _circle(500, 1954, r, "none", f' stroke="#9fd8ff" stroke-width="2" opacity="{max(.05, .18 - r / 12000):.2f}"')
    art += _path(_hand(499.9, 420, 700, 1), "#8f84c8", 4, "#3b3468", ' opacity=".42" stroke-linejoin="round"')

    # what opens what: teal splits, blue gathers, and pale is the Mantra
    edges, colours = [], {"many": "#66d5dd", "one": "#a9adff", "calm": "#fff4d6", "root": "#cfe9ff", "cap": "#ffd766"}

    def link(a, b, c, pts):
        q = [float(v) * k for v in pts.split()]
        ln = _Line(*q[:2])
        for i in range(2, len(q), 6):
            ln.curve(*q[i:i + 6])
        edges.append({"from": a, "to": b, "dotted": False, "gold": c == "cap", "d": ln.d, "c": c})
    N, KJ, EP, FE, TM, BF, EV = ("No Wasted Palm", "Knees and Jabs", "Every Palm Lands", "A Palm for Everyone", "Too Many to Count", "Burning Finger", "Empty Palm Vanquishes the Wicked")
    MM, BY, PA, GP, OV, HS, YO = ("Made for Monsters", "Bell Across the Yard", "Push of Air", "The Great Palm", "Ovis' Palm", "Handprint in the Street", "YISUN's Open Palm")
    WI, LF, RE, PR, EM, TP = ("Wisdom", "Little-Finger Parry", "Restraint", "Prayer of Forgiveness", "Emptiness", "Turn the Point")
    for b, pts in ((N, "380 1912 340 1860 130 1900 124 1812"), (WI, "430 1912 420 1870 345 1880 345 1806"), (LF, "490 1912 490 1880 510 1870 510 1806"),
                   (MM, "560 1912 570 1880 690 1920 698 1862"), (BY, "610 1912 640 1880 798 1920 798 1850 798 1790 812 1760 814 1667"), (PA, "660 1912 700 1890 910 1930 922 1862")):
        link("root", b, "root", pts)
    for a, b, pts in ((N, KJ, "104 1640 104 1570 76 1570 76 1492"), (N, EP, "150 1650 160 1560 196 1540 196 1450 196 1380 180 1360 178 1282"),
                      (KJ, FE, "50 1330 34 1200 34 1050 40 960 44 900 58 880 60 802"), (KJ, TM, "76 1320 66 1200 70 1110 90 1080 104 1060 126 1060 130 1032"), (EP, TM, "160 1110 160 1090 160 1070 160 1032"),
                      (EP, BF, "196 1116 206 1070 272 1080 276 980 278 900 262 860 258 802"), (FE, EV, "76 632 80 610 94 600 96 566"), (TM, EV, "180 860 182 780 180 640 180 566"), (BF, EV, "254 632 252 610 236 600 232 566")):
        link(a, b, "many", pts)
    for a, b, pts in ((MM, GP, "690 1690 682 1600 668 1540 668 1420"), (BY, GP, "800 1492 790 1450 740 1460 734 1420"), (BY, OV, "836 1492 846 1450 876 1460 880 1408"), (PA, OV, "938 1690 944 1600 938 1540 934 1408"),
                      (GP, HS, "700 1180 704 1120 744 1130 746 1078"), (OV, HS, "900 1206 896 1140 856 1140 850 1078"), (HS, YO, "800 782 800 720 790 660 786 584")):
        link(a, b, "one", pts)
    for a, b, pts in ((WI, EP, "296 1696 280 1620 232 1600 232 1480 232 1390 206 1360 202 1282"), (WI, RE, "332 1696 326 1600 322 1540 322 1444"), (WI, PR, "366 1696 380 1580 462 1580 466 1444"),
                      (LF, RE, "478 1696 466 1580 350 1580 348 1444"), (LF, PR, "512 1696 512 1600 494 1540 492 1444"), (RE, BF, "286 1336 286 1220 312 1130 310 1000 308 900 296 880 288 800"),
                      (RE, EM, "336 1336 340 1220 386 1190 388 1054"), (PR, EM, "480 1336 478 1220 450 1190 448 1054"), (EM, EV, "366 946 372 860 384 780 384 700 384 610 290 620 262 556"),
                      (EM, TP, "424 946 424 820 430 700 430 554"), (EM, YO, "470 946 476 800 650 760 688 580")):
        link(a, b, "calm", pts)
    for a, pts in ((EV, "176 258 186 214 230 240 270 210"), (TP, "430 446 430 380 430 280 430 208"), (YO, "768 246 764 224 740 230 726 208")):
        link(a, "cap", "cap", pts)
    # the picture is its own list of needs, so it must say what the rules say
    drawn = {}
    for e in edges:
        drawn.setdefault(e["to"], set()).add(e["from"])
    for key in PALMS:
        needs = [{"root" if a["n"] == "Form" else a["n"] for a in g} for g in nodes[key]["needs"]]
        if set().union(*needs) != drawn[key] or any(len(g) > 1 for g in needs) and len(needs) > 1:
            raise ValueError(f"Empty Palms: the lines to {key} in _palms (hooks/tree_shapes.py) aren't what it needs")
    art = f'<g transform="scale({k})">{art}</g>' if tall else art
    art += _path(" ".join(e["d"] for e in edges), "#080b16", _n(13 * k), more=' stroke-linecap="round"')
    for c, colour in colours.items():
        art += _path(" ".join(e["d"] for e in edges if e["c"] == c), colour, _n(6 * k * (1.1 if tall else 1)), more=' stroke-linecap="round"')
    for e in edges:
        del e["c"]

    def say(x, y, lines, size, fill="#e6e4f2", step=1.35):
        return "".join(_text(x * k, y * k + i * size * step, ln, size, fill, serif=False, halo="", weight=700) for i, ln in enumerate(lines))
    over += say(500, 34, ["Left: any line opens the next palm.", "Right: you need both palms beneath."], 9.4 if tall else 23)
    over += say(500, 192, ["Any two of the three gold ones open it."], 8.4 if tall else 19, "#ffd98a")
    over += say(120, 1930, ["One palm", "becomes many"], 9.4 if tall else 23, colours["many"]) + say(872, 1930, ["Many palms", "become one"], 9.4 if tall else 23, colours["one"])
    over += say(500, 2036, ["The calm middle is the short way up.", "Nothing ever closes."], 9.4 if tall else 22)
    look = dict(ac="#ffe2a0", ob="#ffe9ae", ot="#241400", pb="#14192c", pl="#cfe0f5", ft="#ffffff", ln="#ffffff")
    return _result("palms", w, h, boxes, {}, edges, art, over, look, wedges=wedges, min=0.76)


# ------------------------------------------------------------ the shapes in hooks/tree_figures.py

NARROW = dict(TALL, w=84, font=9.4, name=12.5)  # four columns on a phone


def _host(plain):
    return {c: v["host"] for c, v in plain["chips"].items()}


@functools.lru_cache(maxsize=None)
def places():
    if not os.path.exists(PLACES):
        return {}
    with open(PLACES, encoding="utf-8") as f:
        return json.load(f)


def figure_job(t, tall, plain=None):
    """What tools/tree-diagrams/place.py needs to know to place a tree's nodes, and a
    signature that changes when any of it does."""
    plain = plain or _plain.layout(t)
    host = _host(plain)
    size = (NARROW if "fs" in figures.FIGURES[t["name"]][1] else TALL) if tall else WIDE
    branch = {b["name"]: i for i, b in enumerate(t["branches"])}
    zones = {}
    for n in t["nodes"]:
        if n["name"] not in host:
            b = n["branch"]
            zones.setdefault((b if isinstance(b, int) else branch[b], n["tier"]), []).append(n["name"])
    boxes, chips = _boxes(t, {k: (0, 0) for k in ["root", "cap"] + [n for z in zones.values() for n in z]}, size, host)
    G = figures.FIGURES[t["name"]][0](tall, dict({k: [boxes[n]["h"] for n in z] for k, z in zones.items()}, root=boxes["root"]["h"], cap=boxes["cap"]["h"]))
    sizes = {k: (b["w"], b["h"]) for k, b in boxes.items()}
    pairs = [(e["from"], e["to"]) for e in plain["edges"]]
    if not tall:
        G["labels"] = [[x, y, [" ".join(ls)], b] for x, y, ls, b in G["labels"]]
    parts = [G[k] for k in ("w", "h", "root", "cap", "flow", "labels", "tiers")] + [sorted((str(k), z) for k, z in G["zones"].items()),
             sorted((str(k), z) for k, z in zones.items()), sorted(sizes.items()), pairs]
    sig = hashlib.md5(json.dumps(parts, default=str).encode()).hexdigest()[:12]
    return {"G": G, "zones": zones, "size": sizes, "pairs": pairs, "sig": sig, "host": host, "box": size}


def _figure(t, tall, plain):
    job = figure_job(t, tall, plain)
    got = places().get(t["name"], {}).get("tall" if tall else "wide", {})
    if got.get("sig") != job["sig"]:
        return None
    G = job["G"]
    boxes, chips = _boxes(t, {k: tuple(p) for k, p in got["at"].items()}, job["box"], job["host"])
    over = ""
    for x, y, T in G["tiers"]:
        over += _text(x, y, ROMAN[T], 11 if tall else 17, "#f0d9a8")
    for x, y, lines, b in G["labels"]:
        for i, ln in enumerate(lines):
            over += _text(x, y + 13 * i if tall else y + 22 * i, ln, 11 if tall and len(lines) + len(G["labels"]) < 6 else 10 if tall else 20)
        if not tall and t["branches"][b].get("theme"):
            for i, ln in enumerate(textwrap.wrap(t["branches"][b]["theme"], 47 if len(t["branches"][b]["theme"]) < 48 else 34)):
                over += _text(x, y + 17 + 13 * i, ln, 10.5, "#e4dac6", serif=False, weight=500)
    edges = [{"from": e["from"], "to": e["to"], "dotted": e["dotted"], "gold": e["gold"], "d": got["d"][e["from"] + ">" + e["to"]]} for e in plain["edges"]]
    look = dict(figures.FIGURES[t["name"]][1])
    # an edge round every line, to see it on light and dark alike
    casing = _path(" ".join(e["d"] for e in edges), look.pop("halo", INK), 3.4 if tall else 5, more=' opacity=".5"')
    return _result("figure", G["w"], G["h"], boxes, chips, edges, G["art"] + casing, over, look)


SHAPES = {
    "The Art of Cutting": (_slash, (CUT_WIDE, CUT_TALL), True),
    "Pankrash Circle Fighting": (_rings, (RING_NODES,), False),  # its upgrades have places of their own on the rings
    "Pilgrim Fist": (_road, (ROAD_WIDE, ROAD_TALL), False),  # each stop has a place of its own
    "The Shadow Arts": (_web, (WEB_WIDE, WEB_TALL), True),
    "Five Elements Internal Technique": (_elements, (CIRCLE_NODES,), False),
    "Ki Rata": (_point, (POINT_NODES,), False),
    "Krayu Mat and Aguray Mat": (_angel, (ANGEL_NODES,), False),
    "Howl of the Cursed": (_moon, (MOON_NODES,), False),
    "Sword Law": (_swings, (SWING_NODES,), False),
    "Sword Souls": (_rain, (RAIN_NODES,), False),
    "Vertigo Bullet": (_spiral, (SPIRAL_NODES,), False),
    "Invincible Heavy Crashing Wave": (_sea, (SEA_WIDE, SEA_TALL), False),
    "Flying Snow": (_flake, (FLAKE_NODES,), False),
    "Demon Flips the Cart": (_fire, (FIRE,), False),
    "Head of John": (_wall, (WALL,), False),
    "Murderous Blade": (_heart, (HEART,), False),
    "Fierce Horse Soul": (_chains, (CHAIN_NODES,), False),
    "Shivering Arrow": (_bow, (BOW_NODES,), False),
    "Rider of the Endless Path": (_eight, (EIGHT_NODES,), False),
    "Diamond Soul": (_shard, (SHARD_NODES,), False),
    "Medicine Palm": (_plant, (list(PLANT),), False),
    "Twenty Five Purities Path": (_eyes, (EYE_NODES,), False),
    "Pattram Sword Hand": (_oak, (OAK,), False),
    "Leisure Kicks": (_stairs, (STAIRS,), False),
    "Empty Palms": (_palms, (PALMS,), False),
}


def layouts(t):
    """(wide, tall) for a tree with a shape, (the ordinary layout, None) for the rest."""
    plain = None if t.get("clans") or t.get("circle") or t.get("flake") else _plain.layout(t)  # a ring has no rows to lay out
    if t["name"] in figures.FIGURES:
        wide, tall = _figure(t, False, plain), _figure(t, True, plain)
        if wide and tall:
            return wide, tall
        logging.getLogger("mkdocs.hooks.tree_shapes").warning(
            "%s has changed since its picture was laid out, so the tree is drawn the ordinary way. Run: python3 tools/tree-diagrams/make.py", t["name"])
        return plain, None
    if t["name"] not in SHAPES:
        return plain, None
    draw, tables, chips = SHAPES[t["name"]]
    host = web_host(t) if t.get("clans") else _host(plain) if chips else {}
    names = {n["name"] for n in t["nodes"]} - set(host)
    for table in tables:
        if names != set(table):
            logging.getLogger("mkdocs.hooks.tree_shapes").warning(
                "%s: its picture has no place for %s, so the tree is drawn the ordinary way. Give each node a place in hooks/tree_shapes.py.",
                t["name"], ", ".join(sorted(names ^ set(table))))
            if not plain:
                raise ValueError("%s has no ordinary layout to fall back on" % t["name"])
            return plain, None
    return draw(t, False, host), draw(t, True, host)


def css_vars(look):
    return ";".join("--s-%s:%s" % kv for kv in look.items())


def compact(d):
    """Path data without its decimals."""
    return re.sub(r"(\d+)\.\d", lambda m: m.group(1), d)
