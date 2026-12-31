"""The other shapes trees are drawn in (hooks/tree_shapes.py has the cut page, the rings and the road).

Not a MkDocs hook. Each function here is one tree's picture: figure(tall, H), where H gives the
heights of the boxes in each part, {(branch, Tier): [height, ...], "root": the Form's, "cap": the capstone's}. It returns

    "w", "h":  the size of the picture
    "root", "cap":  where the Form and the capstone go
    "zones":   {(branch, Tier): [[x, y], ...]}, the line that part's nodes are spread along
    "flow":    how lines leave a box: "v" down or up, "h" sideways, "s" straight,
               "p" round the "center"
    "labels":  [x, y, [lines], branch] for each branch's name
    "tiers":   [x, y, Tier] for each Tier's numeral
    "art":     the picture itself

tools/tree-diagrams/place.py works out where each node sits on its zone and how the lines run,
and keeps the answer in hooks/tree_places.json. So a node added to one of these trees needs
nothing here: run tools/tree-diagrams/make.py, as after any other change to a tree.
"""
import importlib.util
import math
import os

_spec = importlib.util.spec_from_file_location("tree_ink", os.path.join(os.path.dirname(os.path.abspath(__file__)), "tree_ink.py"))
_ink = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_ink)
d, rect, circle, path, polygon, moved, gradient, rolls, INK = (
    _ink.d, _ink.rect, _ink.circle, _ink.path, _ink.polygon, _ink.moved, _ink.gradient, _ink.rolls, _ink.INK)

W, S = 1140, 366  # how wide the wide and the tall pictures are
sin, cos, pi = math.sin, math.cos, math.pi


def look(ac, ob, pb, pl, ln, ft="#f1ebe0", ot="#ffffff", **more):
    return dict({"ac": ac, "ob": ob, "ot": ot, "pb": pb, "pl": pl, "ft": ft, "ln": ln}, **more)


# ------------------------------------------------------------ places

def _columns(H, names, up=False, across=None, gap=15):
    """The tall pictures: a column for each branch, and a band for each Tier."""
    form, cap = H["root"], H["cap"]
    top = 82 + form
    nb = len(names)
    xs = [S * (2 * b + 1) / (2 * nb) for b in range(nb)]
    if nb == 3:
        xs = [62, 183, 304]
    zones, tiers, y = {}, [], top
    for T in range(1, 5):
        high = max([sum(h + gap for h in H.get((b, T), [])) for b in range(nb)] + [0])
        if not high:
            continue
        tiers.append([9, y - 7, T])
        for b in range(nb):
            hs = H.get((b, T), [])
            if hs:
                mine = sum(h + gap for h in hs)
                a, z = y + (high - mine) / 2 + hs[0] / 2, y + (high + mine) / 2 - gap - hs[-1] / 2
                zones[b, T] = [[xs[b], a], [xs[b], z]] if len(hs) > 1 else [[xs[b], a]]
        y += high + 14
    h = y + cap + 34
    G = {"w": S, "h": round(h), "root": [S / 2, 16 + form / 2], "cap": [S / 2, h - 18 - cap / 2], "zones": zones, "flow": "v", "tiers": tiers,
         "labels": [[xs[b], form + 40 - 6 * (len(names[b]) - 1), names[b], b] for b in range(nb)]}
    if up:
        turn = lambda p: [p[0], G["h"] - p[1]]
        G["zones"] = {k: [turn(p) for p in z] for k, z in zones.items()}
        G.update(root=turn(G["root"]), cap=turn(G["cap"]), tiers=[[x, G["h"] - y + 8, T] for x, y, T in tiers],
                 labels=[[x, G["h"] - form - 30 - 6 * (len(n) - 1), n, b] for x, _, n, b in G["labels"]])
    if across:
        G["zones"] = {k: [[p[0] + across(p[1]), p[1]] for p in z] for k, z in G["zones"].items()}
    return G


def _wide(h, root, cap, zones, flow="v", **more):
    return dict({"w": W, "h": h, "root": root, "cap": cap, "zones": zones, "flow": flow, "labels": [], "tiers": []}, **more)


def _arc(cx, cy, rx, ry, a, b, steps=16):
    return [[cx + rx * cos(math.radians(a + (b - a) * i / steps)), cy + ry * sin(math.radians(a + (b - a) * i / steps))] for i in range(steps + 1)]


def _wave(f, a, b, steps=40):
    return [f(a + (b - a) * i / steps) for i in range(steps + 1)]


def _spray(seed, count, w, h, draw):
    r = rolls(seed)
    return "".join(draw(next(r) * w, next(r) * h, next(r)) for _ in range(count))


# every tree has moved to hooks/tree_shapes.py; a new one can start here and be placed by tools/tree-diagrams/place.py
FIGURES = {}
