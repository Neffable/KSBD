"""Trees drawn in a shape that fits their art: a sword, rings, a road, and the
twenty-two in hooks/tree_figures.py.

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
    "marks": [[node, x, y]], the road's lanterns, lit when the node is learned
    "min":   the smallest scale at which the wide layout can still be read

The sword, the rings and the road have their places written out by hand here. A new
or renamed node in one of those three needs a place in that tree's table below. In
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
    "sword": {"ac": "#e2434a", "ob": "#5c1418", "ot": "#ffffff", "pb": "#15171a", "pl": "#8d979f", "ft": "#f1eee6", "ln": "#c3cdd4"},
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
    return out + [(host.get(b["keystone"], b["keystone"]), "cap", False, True) for b in t["branches"]]


def _boxes(t, at, size, host):
    """Boxes centred on the places in at, as tall as their words, and their upgrade chips."""
    nodes, boxes, chips = _nodes(t), {}, {}
    for key, (x, y) in at.items():
        n = nodes[key]
        label = {"root": "Form", "cap": "Capstone"}.get(key) or ("Keystone" if n.get("keystone") else "")
        cross = any(a["t"] for g in n["needs"] for a in g)
        lines = _wrap(n["name"] + ("\u00a0★" if cross else ""), size["font"] + (1.5 if key in ("root", "cap") else 0), size["w"] - 9)
        mine = [(c, _wrap("+ %s\u00a0·\u00a0%s" % (c, ROMAN[nodes[c]["tier"]]), size["cfont"], size["w"] - 13)) for c in host if host[c] == key]
        name_h = size["name"] + (2 if key in ("root", "cap") else 0)
        head = size["pad"] + (size["label"] if label else 0) + name_h * len(lines)
        h = head + sum(size["chip"] * len(ls) + 5 for _, ls in mine) + size["pad"]
        b = {"name": n["name"], "label": label, "lines": lines, "tier": n["tier"], "need": " or ".join(n.get("weapon") or []),
             "x": x - size["w"] / 2, "y": y - h / 2, "w": size["w"], "h": h, "chips": [c for c, _ in mine]}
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


# ------------------------------------------------------------ The Art of Cutting: a sword

# [step along the blade, place across it]. Each branch keeps to its own part of the
# blade: Division the spine, Imperceptible Step the middle, Severance the edge.
SWORD_WIDE = {
    "Clean Line": (0, .1), "Blade at Rest": (0, 1.05), "Half-Step": (0, 2), "Unhurried Feet": (1, 2), "Cut the Thread": (0, 2.95), "Find the Seam": (0, 3.9),
    "Ryam's Lesson": (2, 0), "Through the Guard": (2, .95), "All or Nothing": (3, 0), "Return to the Scabbard": (3, 1),
    "Afterimage": (2.1, 2.2), "Sever the Distance": (3.12, 1.9), "Sever Reach": (2.1, 3.2), "Draw the Line": (2.1, 4),
    "Divide the Many": (4.1, 0), "Ahead of the Blade": (4.1, 1), "Cut Before the Bow": (5.2, .4), "Between Moments": (4.2, 2), "The Life Cut": (5.2, 2),
    "Cut the Word": (4.2, 3), "Cut the Tendon": (4.2, 4), "Cut Between Moments": (5.25, 3.05), "One Step, One Cut": (5.25, 4), "Cut the Spell": (6.16, 3.5),
    "Meti's Infinite Edge": (7.1, .75), "Imperceptible": (7.3, 1.95), "Sever Fate": (7.1, 3)}
SWORD_TALL = {
    "Clean Line": (0, 0), "Blade at Rest": (1, 0), "Half-Step": (0, 1), "Unhurried Feet": (1, 1), "Cut the Thread": (0, 2), "Find the Seam": (1, 2),
    "Through the Guard": (2, 0), "Ryam's Lesson": (3, 0), "All or Nothing": (4, 0), "Return to the Scabbard": (5, 0),
    "Sever the Distance": (2.5, 1), "Afterimage": (4.2, 1), "Draw the Line": (2.5, 2), "Sever Reach": (4, 2),
    "Divide the Many": (6, 0), "Ahead of the Blade": (7, 0), "Cut Before the Bow": (8, 0), "Between Moments": (6.4, 1), "The Life Cut": (7.7, 1),
    "Cut the Word": (6, 2), "Cut the Tendon": (7, 2), "Cut Between Moments": (8, 2), "One Step, One Cut": (9, 2), "Cut the Spell": (9.1, 1),
    "Meti's Infinite Edge": (10.3, 0), "Imperceptible": (11.1, 1), "Sever Fate": (10.3, 2)}


def _sword(t, tall, host):
    def bend(x):  # the blade curves up towards its point
        return 292 - 72 * (max(0, x - 250) / 1320) ** 2 + 10 * (max(0, 250 - x) / 250) ** 2

    if tall:
        w, h = 366, 1130
        at = {k: (62 + c * 121, 208 + s * 64) for k, (s, c) in SWORD_TALL.items()}
        at.update(root=(183, 120), cap=(183, 1062))
    else:
        w, h = 1660, 490
        at = {}
        for k, (s, c) in SWORD_WIDE.items():
            x = 338 + s * 146
            at[k] = (x, bend(x) + (c - 2) * 58)
        at.update(root=(150, bend(150)), cap=(1562, bend(1562) - 8))
    boxes, chips = _boxes(t, at, TALL if tall else WIDE, host)

    # the sword is worked out pointing right, and turned to point down when tall
    def pt(x, y):
        return _d(183 + y, x) if tall else _d(x, bend(x) + y)

    start, half, turn, tip = (168, 163, 850, 1122) if tall else (252, 138, 1210, 1650)
    steps = [i / 40 for i in range(41)]
    spine = [pt(start + (turn - start) * i, -half * (.86 + .04 * i) - 6 * math.sin(math.pi * i)) for i in steps]
    edge = [pt(start + (turn - start) * i, half * (.86 + .14 * i) + 12 * math.sin(math.pi * i)) for i in steps]
    far = tip - turn
    blade = ("M" + " L".join(spine)
             + " C" + " ".join([pt(turn + far * .35, -half * .86), pt(turn + far * .8, -half * .3), pt(tip, 0 if tall else -34)])
             + " C" + " ".join([pt(turn + far * .62, half * .55), pt(turn + far * .3, half * .95), pt(turn, half)])
             + " L" + " L".join(reversed(edge)) + " Z")
    u = "swt" if tall else "sww"  # ids: both pictures can be on one page
    along = 'x1="0" y1="0" x2="0" y2="1"' if tall else 'x1="0" y1="0" x2="1" y2="0"'
    across = 'x1="0" y1="0" x2="1" y2="0"' if tall else 'x1="0" y1="0" x2="0" y2="1"'
    steel = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in (
        (0, "#4d555e"), (.16, "#8b949c"), (.2, "#3a4148"), (.7, "#2b3137"), (.82, "#59626b"), (.97, "#c9d2d8"), (1, "#ffffff")))
    art = (f'<defs><linearGradient id="{u}a" {across}>{steel}</linearGradient>'
           f'<linearGradient id="{u}b" {along}><stop offset="0" stop-color="#fff"/><stop offset=".72" stop-color="#fff"/><stop offset=".97" stop-color="#000"/></linearGradient>'
           f'<mask id="{u}c" maskUnits="userSpaceOnUse" x="0" y="0" width="{w}" height="{h}"><rect width="{w}" height="{h}" fill="url(#{u}b)"/></mask>'
           f'<radialGradient id="{u}d"><stop offset="0" stop-color="#3a0f12"/><stop offset="1" stop-color="#0d0a0b"/></radialGradient></defs>')
    art += _rect(0, 0, w, h, f"url(#{u}d)")
    art += _path("M-20 1010 C120 900 330 420 380 150 C360 520 200 960 -20 1130 Z" if tall else "M-10 470 C420 470 1250 330 1670 10 C1300 390 520 540 -10 488 Z",
                 fill="#8d1a1d", more=' opacity=".45"')
    # the blade fades out towards the capstone: there is no such thing as a sword
    temper = "M" + " L".join(pt(start + (turn - start + 40) * i / 90, half * .7 + math.sin(i * 1.1) * 5 + math.sin(i * .47) * 4) for i in range(91))
    art += f'<g mask="url(#{u}c)">' + _path(blade, "#0a0a0c", 3, f"url(#{u}a)") + _path(temper, "#dfe7ec", 1.6, more=' opacity=".45"') + "</g>"
    art += _path(blade, "#c9d2d8", 1.4, more=' stroke-dasharray="7 6" opacity=".55"')

    def slab(x0, x1, half_w):
        return "M" + " L".join([pt(x0, -half_w), pt(x1, -half_w), pt(x1, half_w), pt(x0, half_w)]) + " Z"

    g0, g1 = (14, 150) if tall else (16, 236)
    art += _path(slab(g0, g1, 30), "#0a0a0c", 3, "#5a1417")
    for x in range(g0 + 2, g1 - 22, 21):
        art += _path(f"M{pt(x, -30)} L{pt(x + 21, 30)} M{pt(x, 30)} L{pt(x + 21, -30)}", "#c89b4c", 2.4, more=' opacity=".6"')
    q0, q1, q = (146, 166, 120) if tall else (232, 252, 112)
    art += _path(slab(q0, q1, q), "#0a0a0c", 3, "#b98a3c") + _path(slab(q0 + 5, q0 + 9, q - 10), fill="#f2cf83", more=' opacity=".8"')
    # where each Tier starts
    for s, roman in ((2, "II"), (6, "III"), (10.2, "IV")) if tall else ((1.52, "II"), (3.62, "III"), (6.62, "IV")):
        x = 174 + s * 64 if tall else 338 + s * 146
        art += _path(f"M{pt(x, -half * .9)} L{pt(x, half * .95)}", "#e6edf1", 1, more=' stroke-dasharray="2 5" opacity=".6"')
        art += _text(183, x + (-12 if s > 9 else 5), roman, 13, "#f0d9a8") if tall else _text(x, bend(x) - half * .9 - 26, roman, 17, "#f0d9a8")
    if tall:
        art += _text(10, 164, "I", 13, "#f0d9a8") + _text(12, 1010, "V", 13, "#f0d9a8")
        for x, y, name, theme in ((62, 26, ["Division"], "damage"), (304, 26, ["Severance"], "control"), (62, 70, ["Imperceptible", "Step"], "movement")):
            for ln in name:
                art += _text(x, y, ln, 11)
                y += 14
            art += _text(x, y, theme, 10, "#cbbfa6", serif=False, halo="", weight=400)
        art += _path("M108 78 H146 V146", "#e8d9b8", 1, more=' opacity=".5"')
    else:
        art += _text(262, 136, "I", 17, "#f0d9a8") + _text(1556, 140, "V", 17, "#f0d9a8")
        for x, y, name, theme in ((760, 92, "Division", "damage, along the spine"), (760, 456, "Severance", "control, along the cutting edge"),
                                  (1130, 84, "Imperceptible Step", "movement, down the middle")):
            art += _text(x, y, name, 20) + _text(x, y + 18, theme, 10, "#cbbfa6", serif=False, halo="", weight=400)

    def line(a, b):
        (x, y), (x2, y2) = at[a], at[b]
        if tall:
            m = (y + y2) / 2
            ways = [_Line(x, y).curve(x, m, x2, m, x2, y2)] + _down(at, boxes, a, b, w, 112, 3.5, 10)
        else:
            m = (x + x2) / 2
            ways = [_Line(x, y).curve(m, y, m, y2, x2, y2)]
            x0, x1 = x + 70, x2 - 70
            for i in range(55 if x1 > x0 + 18 else 0):  # along the blade, between two rows of boxes
                off = (i / 10 - 2.7) * 58
                ln = _Line(x, y).curve(x0, y, x0 - 4, bend(x0) + off, x0 + 9, bend(x0 + 9) + off)
                for j in range(1, 13):
                    mx = x0 + 9 + (x1 - x0 - 18) * j / 12
                    ln.to(mx, bend(mx) + off)
                ways.append(ln.curve(x1 + 4, bend(x1) + off, x1 + 2, y2, x2, y2))
        return _clearest(ways, a, b, boxes)

    return _result("sword", w, h, boxes, chips, _edges(_links(t, host), line), art)


# ------------------------------------------------------------ Pankrash: rings around a still centre

# The Tier's ring, and the angle on it (0 is right, 90 is down)
RINGS = {
    "Planted Feet": 165, "No Form at All": 214, "Round and Back": 68, "Come and Try": 112, "Pankration Hold": -34, "Drag Them In": 16,
    "Lam Tavern Stance": 232, "Dedicated to Foolishness": 205, "Vagrant in a Barrel": 178, "Heavier Than It Looks": 151, "False Opening": 117,
    "Into the Next One": 90, "Empty the Hand": 63, "Ringside Crowd": -7, "Bear Hug": -36, "Bigger They Are": -64,
    "Holy Fool": 242, "Behind the Stone": 213.5, "Two Masters": 185.5, "Deep Well": 158, "Take Root": 130, "Borrowed Strength": 102.5,
    "Meant for Them": 75, "Arrows Too": 47.5, "Over the Hip": 20, "Shield of Meat": -8, "Throw Out of the Ring": -35.5, "Grip and Point": -63,
    "Caught Mid-Swing": -90.5, "The Unmoved": 165, "Everything Comes Round": 75, "Nothing Is Too Big": -45}


def _rings(t, tall, host):
    w, h, cx, cy = (366, 404, 183, 210) if tall else (1050, 1090, 525, 530)
    r = (0, 150, 115, 78, 41, 0) if tall else (0, 442, 334, 221, 112, 0)
    rim = r[1] + (26 if tall else 62)
    nodes = _nodes(t)
    angle = dict(RINGS, root=-90, cap=0)
    ring = {k: r[1] if k == "root" else r[n["tier"]] for k, n in nodes.items()}

    def polar(radius, a):
        return cx + radius * math.cos(math.radians(a)), cy + radius * math.sin(math.radians(a))

    boxes = {}
    for k in angle:
        n = nodes[k]
        x, y = polar(ring[k], angle[k])
        big = k in ("root", "cap") or n.get("keystone")
        size = (40 if k == "cap" else 38 if big else 33) if tall else (108 if k == "cap" else 98 if big else 90)
        cross = any(a["t"] for g in n["needs"] for a in g)
        boxes[k] = {"name": n["name"], "label": {"root": "Form", "cap": "Capstone"}.get(k) or ("Keystone" if n.get("keystone") else ""),
                    "lines": textwrap.wrap(n["name"] + ("\u00a0★" if cross else ""), 14), "tier": n["tier"], "need": " or ".join(n.get("weapon") or []),
                    "x": x - size / 2, "y": y - size / 2, "w": size, "h": size, "chips": []}

    u = "rgt" if tall else "rgw"
    art = (f'<defs><radialGradient id="{u}a"><stop offset="0" stop-color="#4a3a22"/><stop offset=".55" stop-color="#33281a"/><stop offset="1" stop-color="#1a1410"/></radialGradient>'
           f'<radialGradient id="{u}b" cx=".38" cy=".3"><stop offset="0" stop-color="#8d8a82"/><stop offset="1" stop-color="#2c2a28"/></radialGradient></defs>')
    art += _rect(0, 0, w, h, "#120e0c") + _circle(cx, cy, rim, f"url(#{u}a)", f' stroke="#8a6a38" stroke-width="{2 if tall else 4}"')
    grooves = "".join(_circle(cx, cy, i) for i in range(22 if tall else 62, rim - 4, 4 if tall else 7))  # raked sand
    art += f'<g stroke="#d9b676" opacity="{.1 if tall else .13}">{grooves}</g>'
    art += f'<g stroke="#e2bd79" stroke-width="{1.4 if tall else 2.5}" opacity=".42">' + "".join(_circle(cx, cy, q) for q in r[1:5]) + "</g>"
    for a in (141, 33, -104):  # where one branch ends and the next begins
        art += _path(f"M{_d(*polar(r[4] + (16 if tall else 44), a))} L{_d(*polar(rim - 2, a))}", "#0d0906", 2 if tall else 5, more=' opacity=".55"')
    art += _circle(cx, cy, 22 if tall else 62, f"url(#{u}b)")
    if tall:
        art += _text(4, 16, "The Axis", 11, anchor="start") + _text(362, 16, "The Hold", 11, anchor="end") + _text(362, 396, "The Orbit", 11, anchor="end")
    else:
        for i, (name, a0, a1, out) in enumerate((("The Axis", 150, 250, 70), ("The Orbit", 132, 42, 82), ("The Hold", -80, 20, 70))):
            q = r[1] + out
            art += _path(f"M{_d(*polar(q, a0))} A{_d(q, q)} 0 0 {int(a1 > a0)} {_d(*polar(q, a1))}", more=f' id="{u}p{i}"')
            art += (f'<text fill="#f4e4c0" style="font:700 20px Cinzel, Georgia, serif"><textPath href="#{u}p{i}" startOffset="50%" '
                    f'text-anchor="middle">{name}</textPath></text>')
    over = ""
    if not tall:
        for q, a, roman in ((r[1], -104, "I"), (r[2], -104, "II"), (180, -106, "III"), (r[4], -104, "IV")):
            x, y = polar(q, a)
            over += _circle(x, y, 15, "#1a1410", ' stroke="#e2bd79" stroke-width="1.5"') + _text(x, y + 6, roman, 16, "#f0d9a8", halo="")

    def line(a, b):
        ln = _Line(*polar(ring[a], angle[a]))
        if b == "cap":
            return ln.to(cx, cy)
        turn = (angle[b] - angle[a] + 540) % 360 - 180  # the short way round
        for i in range(1, 25):
            f = i / 24
            # the Form is the outer ring itself; every other line spirals inward
            q = ring[a] if a == "root" else ring[a] + (ring[b] - ring[a]) * f * f * (3 - 2 * f)
            ln.to(*polar(q, angle[a] + turn * f))
        return ln

    return _result("rings", w, h, boxes, {}, _edges(_links(t, {}), line), art, over, disc=True, names=not tall)


# ------------------------------------------------------------ Pilgrim Fist: one long road

# [stretch of the road, place along it], one or more stretches to a Tier
ROAD_WIDE = {
    "Never Stay Long": (0, 0), "Heal on the Road": (0, 1), "Walking Staff": (0, 2), "Marching Song": (0, 3), "Road Songs": (0, 4), "Useful News": (0, 5.5), "Thank You for the Lesson": (0, 6.75),
    "Pilgrim's Feet": (1, 0), "Second Wind": (1, 1), "Steady Beat": (1, 3), "Shared Wager": (1, 4), "Know the Style": (1, 5.5), "Studied Many Masters": (1, 6.75),
    "Staff Sweep": (2, 1), "Bad Roads Make Hard Feet": (2, 2), "Warden's Song": (2, 3), "Dance at the Crossroads": (2, 4),
    "Road Doctor": (3, 0), "Walk It Off": (3, 1.5), "Off the Beat": (3, 3), "Song of Winning": (3, 4), "Caravan Guard": (3, 5.4), "Seen That Before": (3, 6.6),
    "Song for the Fallen": (4, 3.2), "Ringside Lessons": (4, 4.6), "Lesson of the Silent Monk": (4, 5.7), "Walk in Their Rhythm": (4, 6.75),
    "Get Back Up": (5, 1), "Chorus": (5, 3.4), "The Master Who Lost": (5, 6)}
ROAD_TALL = {
    "Never Stay Long": (0, 0), "Marching Song": (0, 1), "Useful News": (0, 2), "Heal on the Road": (1, 0), "Road Songs": (1, 1), "Thank You for the Lesson": (1, 2), "Walking Staff": (2, 0),
    "Pilgrim's Feet": (3, 0), "Steady Beat": (3, 1), "Know the Style": (3, 2), "Second Wind": (4, 0), "Shared Wager": (4, 1), "Studied Many Masters": (4, 2),
    "Bad Roads Make Hard Feet": (5, 0), "Dance at the Crossroads": (5, 1), "Staff Sweep": (6, 0), "Warden's Song": (6, 1),
    "Road Doctor": (7, 0), "Off the Beat": (7, 1), "Caravan Guard": (7, 2), "Walk It Off": (8, 0), "Song of Winning": (8, 1), "Seen That Before": (8, 2),
    "Song for the Fallen": (9, 1), "Lesson of the Silent Monk": (9, 2), "Ringside Lessons": (10, 1), "Walk in Their Rhythm": (10, 2),
    "Get Back Up": (11, 0), "Chorus": (11, 1), "The Master Who Lost": (11, 2)}


def _pine(x, y, s):
    return _path(f"M{_d(x, y - 26 * s)} l{_d(9 * s, 14 * s)} h{_n(-4. * s)} l{_d(8 * s, 12 * s)} h{_n(-10. * s)} v{_n(6. * s)} h{_n(-6. * s)} v{_n(-6. * s)} "
                 f"h{_n(-10. * s)} l{_d(8 * s, -12 * s)} h{_n(-4. * s)} Z", "#3d5a48", 1, "#14231d")


def _inn(x, y, s):
    return (f'<g transform="translate({_d(x, y)}) scale({s})">' + _path("M-22 -14 Q0 -20 22 -14 L14 -26 H-14 Z", "#120d0b", 1.5, "#7b2b22")
            + _rect(-16, -14, 32, 18, "#3b2a1c", ' stroke="#120d0b" stroke-width="1.5"') + _rect(-10, -9, 7, 8, "#ffcf73") + _rect(3, -9, 7, 13, "#ffcf73") + "</g>")


def _tent(x, y, s):
    return (f'<g transform="translate({_d(x, y)}) scale({s})">' + _path("M-18 4 L-14 -12 H14 L18 4 Z", "#10100e", 1.5, "#2c5a63")
            + _path("M-14 -12 l7 7 7 -7 7 7 7 -7 L0 -24 Z", "#10100e", 1.5, "#cfa94e") + "</g>")


def _road(t, tall, host):
    spots = ROAD_TALL if tall else ROAD_WIDE
    rows = 12 if tall else 6
    x0, sx, y0, sy, hang = (63, 120, 176, 88, 31) if tall else (104, 138, 226, 150, 38)
    w = 366 if tall else 1140
    h = y0 + (rows - 1) * sy + (210 if tall else 250)

    def road_y(x, i):
        return y0 + i * sy + (5 if tall else 11) * math.sin(x / (40 if tall else 95) + i * 1.7)

    stop = {k: (x0 + c * sx, road_y(x0 + c * sx, i)) for k, (i, c) in spots.items()}
    at = {k: (x, y + hang) for k, (x, y) in stop.items()}
    at.update(root=(183, 50) if tall else (330, 62), cap=(w / 2, h - (44 if tall else 52)))
    boxes, chips = _boxes(t, at, TALL if tall else WIDE, host)

    # back and forth, with a stretch for every row of stops
    left, turn = (10, 14) if tall else (40, 30)
    right = w - left
    d = "M" + (_d(120, 62) if tall else _d(260, 72)) + " C" + (_d(20, 84, left - 6, y0 - 50) if tall else _d(60, 100, left - 30, y0 - 60)) + " " + _d(left + turn, road_y(left, 0))
    for i in range(rows):
        a, b = (left + turn, right - turn) if i % 2 == 0 else (right - turn, left + turn)
        d += "".join(" L" + _d(a + (b - a) * j / 24, road_y(a + (b - a) * j / 24, i)) for j in range(1, 25))
        if i < rows - 1:
            o = b + (1 if i % 2 == 0 else -1) * (24 if tall else 58)
            d += " C" + _d(o, road_y(b, i) + sy * .08, o, road_y(b, i + 1) - sy * .08, b, road_y(b, i + 1))
        else:
            d += " C" + _d(b - (26 if tall else 60), road_y(b, i) + (40 if tall else 70), w / 2 - (120 if tall else 330), h - (70 if tall else 92), w / 2, h - (88 if tall else 112))

    u = "rdt" if tall else "rdw"
    art = (f'<defs><linearGradient id="{u}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2a2b"/><stop offset="1" stop-color="#1c2420"/></linearGradient>'
           f'<radialGradient id="{u}b"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>')
    art += _rect(0, 0, w, h, f"url(#{u}a)")
    for i in range(rows):  # hills
        ridge = "".join(" L" + _d(x, y0 + i * sy - sy * .38 + math.sin(x / (47 if tall else 130) + i * 2.1) * sy * .12 + math.sin(x / (19 if tall else 51) + i) * sy * .05)
                        for x in range(0, w + 24, 24))
        foot = h if i == rows - 1 else y0 + (i + 1) * sy
        art += _path(f"M0 {y0 + i * sy + 40}{ridge} L{w} {foot} L0 {foot} Z", INK, 2, "#26352c" if i % 2 else "#20302b", ' opacity=".8"')
    wide = (17, 13, 1.4, "4 7") if tall else (34, 27, 2, "9 13")
    ends = ' stroke-linejoin="round" stroke-linecap="round"'
    art += _path(d, INK, wide[0], more=ends) + _path(d, "#a88a5a", wide[1], more=ends) + _path(d, "#6d5735", wide[2], more=f' stroke-dasharray="{wide[3]}"')
    # pines by the pilgrims' stops, inns by the troubadours', tents by the merchants': always in
    # the same places, wherever there's room
    seed, taken, scale = 7, list(at.values()), .55 if tall else 1

    def roll():
        nonlocal seed
        seed = seed * 16807 % 2147483647
        return seed / 2147483647

    for i in range(90 if tall else 260):
        x, row, up = 14 + roll() * (w - 28), int(roll() * rows), roll()
        y = y0 + row * sy - sy * (.26 + .2 * up)
        if any(abs(p - x) <= (62 if tall else 80) and abs(q - y) <= (28 if tall else 44) for p, q in taken):
            continue
        taken += [(x + 36, y), (x - 36, y)]
        part = 0 if x < w * (.33 if tall else .4) else 1 if x < w * (.66 if tall else .68) else 2
        art += (_pine if part == 0 or part == 1 and not i % 2 else _inn if part == 1 or not i % 3 else _tent)(x, y + 8, scale)
    gx, gy = at["root"]  # the gate at the start, the inn at the end
    gw = 70 if tall else 96
    art += _path(f"M{gx - gw} {gy + 34} V{gy - 30} M{gx + gw} {gy + 34} V{gy - 30}", "#8e3a2b", 6 if tall else 9)
    art += _path(f"M{gx - gw - 14} {gy - 34} Q{gx} {gy - 24} {gx + gw + 14} {gy - 34} l4 -8 Q{gx} {gy - 34} {gx - gw - 18} {gy - 42} Z", INK, 2, "#b24a35")
    ex, ey = at["cap"]
    art += _circle(ex, ey, 90 if tall else 190, f"url(#{u}b)") + "".join(_inn(ex + o * (92 if tall else 170), ey + 6, 1 if tall else 1.7) for o in (-1, 1))

    over = ""
    for i, tier in ((0, 1), (3, 2), (7, 3), (11, 4)) if tall else ((0, 1), (1, 2), (3, 3), (5, 4)):  # a milestone where each Tier starts
        s = 10 if tall else 19
        x = (12 if tall else 28) if i % 2 == 0 else w - (12 if tall else 28)
        y = y0 + i * sy - (16 if tall else 30)
        over += _path(f"M{_d(x - s, y + s * .9)} V{_n(y - s * .6)} Q{_d(x, y - s * 2.1, x + s, y - s * .6)} V{_n(y + s * .9)} Z", INK, 2, "#8b8d86")
        over += _text(x, y + s * .35, ROMAN[tier], 9 if tall else 15, "#17150f", halo="", weight=800)
    signs = ((63, 104, ("The Long", "Road")), (183, 104, ("Troubadour’s", "Rhythm")), (303, 104, ("Merchant’s", "Network"))) if tall else (
        (242, 200, ("The Long Road",)), (587, 270, ("Troubadour’s Rhythm",)), (950, 260, ("Merchant’s Network",)))
    for x, sw, lines in signs:
        over += _rect(x - sw / 2, 102 if tall else 136, sw, 33 if tall else 32, "#4a3420", f' rx="4" stroke="{INK}" stroke-width="2"')
        over += "".join(_text(x, (116 + 13 * i) if tall else 159, ln, 11 if tall else 20, halo="") for i, ln in enumerate(lines))

    def line(a, b):
        (x, y), (x2, y2) = at[a], at[b]
        if b in stop and abs(y - y2) < 30:  # two stops on one stretch: loop under the road
            s = math.copysign(30, x2 - x)
            return _Line(x, y).curve(x + s, y + 46, x2 - s, y2 + 46, x2, y2)
        sx2, sy2 = stop.get(b, (x2, y2))
        m = (y + sy2) / 2
        ways = [_Line(x, y).curve(x, m + 10, sx2, m - 10, sx2, sy2).to(x2, y2)]
        return _clearest(ways + _down(at, boxes, a, b, w, 112 if tall else 126, 3.5 if tall else 7, 10 if tall else 18, 10 if tall else 14), a, b, boxes)

    return _result("road", w, h, boxes, chips, _edges(_links(t, host), line), art, over, marks=[[k, x, y] for k, (x, y) in stop.items()])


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
    "The Art of Cutting": (_sword, (SWORD_WIDE, SWORD_TALL), True),
    "Pankrash Circle Fighting": (_rings, (RINGS,), False),  # its upgrades have places of their own on the rings
    "Pilgrim Fist": (_road, (ROAD_WIDE, ROAD_TALL), True),
}


def layouts(t):
    """(wide, tall) for a tree with a shape, (the ordinary layout, None) for the rest."""
    plain = _plain.layout(t)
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
    host = _host(plain) if chips else {}
    names = {n["name"] for n in t["nodes"]} - set(host)
    for table in tables:
        if names != set(table):
            logging.getLogger("mkdocs.hooks.tree_shapes").warning(
                "%s: its picture has no place for %s, so the tree is drawn the ordinary way. Give each node a place in hooks/tree_shapes.py.",
                t["name"], ", ".join(sorted(names ^ set(table))))
            return plain, None
    return draw(t, False, host), draw(t, True, host)


def css_vars(look):
    return ";".join("--s-%s:%s" % kv for kv in look.items())


def compact(d):
    """Path data without its decimals."""
    return re.sub(r"(\d+)\.\d", lambda m: m.group(1), d)
