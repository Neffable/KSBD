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


# ------------------------------------------------------------ Demon Flips the Cart: the cart's wheel, on fire, in the air

def _flame(x, y, s, fill):
    return moved(path("M0 0 C-22 -16 -20 -40 -4 -56 C-6 -40 6 -40 8 -78 C26 -54 28 -20 0 0 Z", fill=fill), x, y, 0, s)


def demon_flips(tall, H):
    k = "dft" if tall else "dfw"
    names = [["Lift", "the Cart"], ["Hold", "the Bridge"], ["Last Meal"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = S, G["h"]
        wheels = [(w / 2, h * .73, 176), (w * .3, h * .33, 130)]
    else:
        c = (570, 640)
        sect = {0: (-205, -118), 1: (-62, 25), 2: (47, 133)}
        rad = {1: (190, 150), 2: (340, 285), 3: (478, 420)}
        z = {(b, T): _arc(*c, *rad[T], *sect[b]) for b in range(3) for T in rad if (b, T) in H}
        z.update({(0, 4): [[300, 210]], (1, 4): [[840, 210]], (2, 4): [[570, 1128]]})
        G = _wide(1190, list(c), [570, 74], z, "p", center=list(c))
        w, h = W, 1190
        G["labels"] = [[130, 180, ["Lift the Cart"], 0], [1010, 180, ["Hold the Bridge"], 1], [900, 1130, ["Last Meal"], 2]]
        G["tiers"] = [[570, 476, 1], [570, 336, 2], [570, 202, 3], [444, 1132, 4]]
        wheels = [(*c, 545)]
    art = gradient(k + "A", [(0, "#1a0d0a"), (.6, "#4a1a0c"), (1, "#8a3312")]) + rect(0, 0, w, h, f"url(#{k}A)")
    r = rolls(3)
    for cx, cy, R in wheels:
        n = 34 if R > 300 else 20
        art += "".join(moved(path("M0 0 C-30 -20 -26 -54 -4 -78 C-6 -52 10 -56 12 -112 C40 -74 36 -24 0 0 Z", INK, 1.5, f), cx + R * .97 * cos(a), cy + R * .97 * sin(a), math.degrees(a) + 90 + 20, R / 560 * (.7 + next(r) * .8))
                       for i in range(n) for a in [i * 2 * pi / n] for f in ["#e2571e" if i % 2 else "#f59a2c"])
        b = R / 545
        art += circle(cx, cy, R - 24 * b, "none", f' stroke="{INK}" stroke-width="{52 * b}"') + circle(cx, cy, R - 24 * b, "none", f' stroke="#6b4124" stroke-width="{42 * b}"')
        art += circle(cx, cy, R - 6 * b, "none", f' stroke="#a9a29a" stroke-width="{7 * b}"')
        for i in range(12):
            a = i * pi / 6 + .26
            p = [cx + q * R * cos(a) for q in (.12, .92)] + [cy + q * R * sin(a) for q in (.12, .92)]
            art += path(f"M{d(p[0], p[2])} L{d(p[1], p[3])}", INK, 30 * b) + path(f"M{d(p[0], p[2])} L{d(p[1], p[3])}", "#5a371f", 22 * b)
        art += circle(cx, cy, 104 * b, "#6b4124", f' stroke="{INK}" stroke-width="{5 * b}"') + circle(cx, cy, 82 * b, "#3a1f10", f' stroke="#a9a29a" stroke-width="{5 * b}"')
    G["art"] = art + _spray(9, 30 if tall else 60, w, h, lambda x, y, q: circle(x, y, 1 + 2.5 * q, "#ffc861", ' opacity=".7"'))
    return G


def n0(v):
    return str(round(v, 1))


FIGURES = {
    "Demon Flips the Cart": (demon_flips, look("#ffb52e", "#8a3310", "#1c100b", "#a5714c", "#ffdcb0")),
}
