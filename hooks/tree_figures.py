"""The other shapes trees are drawn in (hooks/tree_shapes.py has the sword, the rings and the road).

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


# ------------------------------------------------------------ Sword Law: great steps up to a throne. Never step back

def sword_law(tall, H):
    names = [["Weight"], ["Shape"], ["Command"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = G["w"], G["h"]
        art = gradient("sltA", [(0, "#6b1a12"), (1, "#160c0b")]) + rect(0, 0, w, h, "url(#sltA)")
        n = 9
        for i in range(n):  # each step a little further off
            y = h - (i + .3) * h * .94 / n
            m = i * 9
            art += polygon([(m, y), (w - m, y), (w - m + 5, y + 16), (m - 5, y + 16)], INK, 2, "#6d625b")
            art += polygon([(m - 5, y + 16), (w - m + 5, y + 16), (w - m, h), (m, h)], INK, 2, "#2f2826" if i % 2 else "#352d2a")
        art += polygon([(150, h), (216, h), (196, 66), (170, 66)], fill="#8e1d14", more=' opacity=".75"')
        G["art"] = art + _throne(w / 2, 64, .62)
        return G
    rise = 132
    xs = {1: [262], 2: [412, 548], 3: [702, 838], 4: [1010]}
    zones = {}
    for T, cols in xs.items():
        top = 556 - rise * (T - 1)
        for b in range(3):
            n = len(H.get((b, T), []))
            y = 262 + b * 186 if T == 4 else top + 34 + b * 118 + (30 if T == 1 else 0)
            zones[b, T] = [[cols[0], y], [cols[0], y + 62]] if len(cols) == 1 else [[cols[0], y], [cols[1], y], [cols[1], y + 58], [cols[0], y + 58]][:max(2, n)]
    G = _wide(940, [92, 800], [1010, 104], zones, "h")
    art = gradient("slwA", [(0, "#7a1d13"), (.6, "#2a100d"), (1, "#120b0a")]) + rect(0, 0, W, 940, "url(#slwA)")
    art += circle(1010, 90, 250, "#c4381f", ' opacity=".28"') + circle(1010, 90, 170, "#e8642f", ' opacity=".25"')
    edges = [(0, 172, 688), (172, 338, 556), (338, 626, 424), (626, 912, 292), (912, W + 6, 160)]
    for i, (a, b, y) in enumerate(edges):
        art += polygon([(a, y), (b, y), (b, 946), (a, 946)], INK, 3, ["#211b1a", "#28211f", "#2f2725", "#372d2a", "#40332f"][i])
        art += polygon([(a, y), (b, y), (b, y + 13), (a, y + 13)], INK, 2, "#83766d")
        for k in range(1, 7):  # courses of stone
            yy = y + 13 + k * 118
            if yy < 940:
                art += path(f"M{a} {yy} H{b}", "#0c0908", 2, more=' opacity=".6"')
    # what's been cut down on the way up
    art += "".join(path(f"M{x} {y} q{10 + 12 * k} 40 {4 * k} {70 + 26 * k} q-16 -30 -26 -50 q4 40 -10 80 q-14 -60 -8 -120 Z", fill="#a01c13", more=' opacity=".7"')
                   for x, y, k in ((300, 556, 1), (590, 424, 3), (690, 292, 1.5), (880, 292, 2.6), (950, 160, 2.2), (1110, 160, 3.4)))
    G["art"] = art + _throne(1010, 112, .78)
    G["tiers"] = [[190, 588, 1], [356, 456, 2], [644, 324, 3], [930, 192, 4]]
    G["labels"] = [[1010, 262 + b * 186 + 62, names[b], b] for b in range(3)]
    return G


def _throne(x, y, s):
    return moved(polygon([(-92, 60), (-92, -34), (-74, -52), (-60, -34), (-60, -84), (-40, -116), (-20, -88), (0, -132), (20, -88), (40, -116), (60, -84), (60, -34), (74, -52), (92, -34), (92, 60)],
                         INK, 3, "#1c1615") + polygon([(-50, 60), (-50, -70), (50, -70), (50, 60)], INK, 2, "#701910"), x, y, 0, s)


# ------------------------------------------------------------ Ki Rata: everything narrows to one point

def ki_rata(tall, H):
    if tall:
        G = _columns(H, [["Points"], ["Gentle", "Forms"], ["Time Stop"]])
        w, h = S, G["h"]
        tip = G["cap"]
        art = gradient("krtA", [(0, "#2a0c17"), (.8, "#14070d"), (1, "#2b0a18")]) + rect(0, 0, w, h, "url(#krtA)")
        art += "".join(path(f"M{x} -10 Q{x} {h * .62} {d(*tip)}", c, wd, more=f' opacity="{o}"') for x, c, wd, o in
                       [(x, "#ff5f8d", 6 if i % 2 else 11, .16) for i, x in enumerate(range(-240, 640, 40))])
    else:
        xs, spread = {1: 262, 2: 430, 3: 622, 4: 806}, {1: 640, 2: 660, 3: 560, 4: 330}
        zones = {}
        n = {T: [len(H.get((b, T), [])) for b in range(3)] for T in xs}
        for T, x in xs.items():
            k, tot = 0, sum(n[T])
            for b in range(3):
                pts = [[x + (18 if (k + i) % 2 else -18) * (T in (2, 3)), 400 + spread[T] * ((k + i + .5) / tot - .5)] for i in range(n[T][b])]
                zones[b, T] = pts
                k += n[T][b]
        G = _wide(800, [92, 400], [1000, 400], zones, "h")
        G["labels"] = [[840, 84, ["Points"], 0], [104, 500, ["Gentle Forms"], 1], [840, 716, ["Time Stop"], 2]]
        G["tiers"] = [[262, 60, 1], [430, 50, 2], [622, 100, 3], [806, 200, 4]]
        tip = (1128, 400)
        art = gradient("krwA", [(0, "#2c0c18"), (1, "#0f0609")], False, 'x1="0" y1="0" x2="1" y2="0"') + rect(0, 0, W, 800, "url(#krwA)")
        rays = [(y, "#ff5f8d", 12 if i % 2 else 26, .15) for i, y in enumerate(range(-700, 1501, 75))]
        art += "".join(path(f"M-10 {y} Q620 {y} {d(*tip)}", c, wd, more=f' opacity="{o}"') for y, c, wd, o in rays)
    k = "krt" if tall else "krw"
    art += gradient(k + "B", [(0, "#fff"), (.12, "#ffc2d4", .9), (1, "#ff2f6b", 0)], True)
    r = 120 if tall else 260
    G["art"] = art + circle(*tip, r, f"url(#{k}B)") + "".join(
        path(f"M{d(*tip)} L{d(tip[0] + r * 1.1 * cos(a), tip[1] + r * 1.1 * sin(a))}", "#fff", 1, more=' opacity=".5"') for a in [i * pi / 8 for i in range(16)])
    return G


# ------------------------------------------------------------ Empty Palms: an open hand

def _finger(x, y0, y1, half, lean=0):
    return (f"M{d(x - half, y0)} L{d(x - half * .93 + lean, y1 + half)} C{d(x - half * .9 + lean, y1 - half * .25, x + half * .9 + lean, y1 - half * .25, x + half * .93 + lean, y1 + half)} "
            f"L{d(x + half, y0)} Z")


def empty_palms(tall, H):
    skin, line, dark = "#2f6784", "#bfe9f7", "#1c4a62"
    if tall:
        G = _columns(H, [["Many", "Palms"], ["The Great", "Palm"], ["Trigram", "Mantra"]], up=True)
        w, h = S, G["h"]
        art = gradient("eptA", [(0, "#0d2838"), (1, "#173f55")]) + rect(0, 0, w, h, "url(#eptA)")
        for r in (60, 95, 135, 180):
            art += circle(*G["cap"], r, "none", f' stroke="{line}" stroke-width="2" opacity="{.5 - r / 450:.2f}"')
        art += path(f"M6 {h * .8} Q20 {h * .97} 110 {h + 10} H256 Q346 {h * .97} 360 {h * .8} V{h * .62} H6 Z", INK, 3, skin)
        art += "".join(path(_finger(x, h * .7, y, 58), INK, 3, skin) for x, y in ((62, h * .17), (183, h * .1), (304, h * .2)))
        art += path(f"M9 {h * .69} H357 V{h * .85} H9 Z", fill=skin)
        art += "".join(path(f"M{x - 44} {y} q44 12 88 0 M{x - 44} {y + 8} q44 12 88 0", dark, 2) for x in (62, 183, 304) for y in (h * .42, h * .6))
        art += path(f"M20 {h * .78} C120 {h * .74} 240 {h * .75} 350 {h * .82} M20 {h * .86} C140 {h * .8} 260 {h * .84} 330 {h * .93} M120 {h * .98} C60 {h * .92} 70 {h * .82} 150 {h * .75}", line, 2, more=' opacity=".45"')
        G["art"] = art
        return G
    z = {(0, 2): [[232, 640], [388, 616], [388, 536], [232, 556]], (0, 3): [[232, 470], [388, 440], [310, 400]], (0, 4): [[310, 300]],
         (1, 1): [[556, 790]], (1, 2): [[552, 640], [700, 640], [626, 570]], (1, 3): [[546, 440], [704, 440], [626, 370]], (1, 4): [[626, 262]],
         (2, 1): [[380, 750], [740, 760], [890, 800], [740, 850]], (2, 2): [[868, 700], [960, 630]], (2, 3): [[930, 545], [1030, 480]], (2, 4): [[1010, 385]]}
    G = _wide(1010, [556, 930], [460, 74], z)
    G["labels"] = [[150, 760, ["Many Palms"], 0], [800, 200, ["The Great Palm"], 1], [1000, 860, ["Trigram Mantra"], 2]]
    G["tiers"] = [[300, 812, 1], [140, 620, 2], [142, 470, 3], [160, 300, 4]]
    art = gradient("epwA", [(0, "#0c2433"), (1, "#184459")]) + rect(0, 0, W, 1010, "url(#epwA)")
    for i, r in enumerate((90, 160, 240, 330, 430, 540)):  # the blow that nobody sees
        art += circle(460, 74, r, "none", f' stroke="{line}" stroke-width="{5 - i * .7}" opacity="{.5 - i * .075:.2f}"')
    art += "".join(path(_finger(x, 720, y, 76, l), INK, 5, skin) for x, y, l in ((232, 300, -46), (388, 170, -20), (546, 140, 4), (704, 196, 30)))
    art += path("M800 900 C960 800 1010 700 1108 470 C1146 380 1070 320 1000 380 C930 460 880 560 772 640 Z", INK, 5, skin)
    art += path("M160 690 C150 850 300 940 372 1020 H760 C800 950 900 850 850 660 L772 640 C600 600 300 600 160 690 Z", INK, 5, skin)
    art += path("M156 640 L776 622 L858 662 L830 800 L170 760 Z", fill=skin) + path("M160 676 C150 850 300 940 372 1020 M772 640 C800 646 836 654 850 662", INK, 5)
    art += path("M190 700 C360 640 620 640 800 720 M200 800 C400 720 640 760 780 860 M470 1000 C360 900 420 740 610 660", line, 4, more=' opacity=".4"')
    art += "".join(path(f"M{x - 52} {y} q52 14 104 0 M{x - 52} {y + 12} q52 14 104 0", dark, 3) for x, y in ((205, 510), (375, 490), (548, 505), (716, 500), (200, 380), (366, 340), (548, 320), (726, 330)))
    G["art"] = art
    return G


# ------------------------------------------------------------ Krayu Mat: an angel out of its armour, six wings open

def _feather(x, y, turn, long, half, fill, edge=INK):
    return moved(path(f"M0 {-half * .5} C{long * .4} {-half} {long * .85} {-half * .9} {long} 0 C{long * .8} {half} {long * .35} {half * .9} 0 {half * .5} Z", edge, 2.5, fill)
                 + path(f"M8 0 H{long * .9}", edge, 1.2, more=' opacity=".5"'), x, y, turn)


def krayu_mat(tall, H):
    names = [["Wings"], ["Twin Soul"], ["Aguray", "Mat"]]
    k = "kmt" if tall else "kmw"
    if tall:
        G = _columns(H, names)
        w, h, s = S, G["h"], .62
    else:
        z = {(0, 1): [[440, 150], [360, 232], [410, 310]], (0, 2): [[270, 130], [226, 210], [206, 300]], (0, 3): [[92, 262], [96, 380], [204, 420]], (0, 4): [[190, 560]],
             (1, 1): [[500, 420], [640, 420]], (1, 2): [[500, 530], [640, 530]], (1, 3): [[430, 640], [570, 612], [710, 640], [570, 690]], (1, 4): [[570, 780]],
             (2, 1): [[700, 150], [780, 232], [730, 310]], (2, 2): [[870, 130], [914, 210], [934, 300]], (2, 3): [[1048, 262], [1044, 380], [936, 420]], (2, 4): [[950, 560]]}
        G = _wide(960, [570, 262], [570, 892], z)
        w, h, s = W, 960, 1.75
        G["labels"] = [[150, 60, names[0], 0], [570, 352, names[1], 1], [990, 60, ["Aguray Mat"], 2]]
        G["tiers"] = [[408, 92, 1], [296, 74, 2], [54, 196, 3], [100, 520, 4]]
    art = gradient(k + "A", [(0, "#6d4aa0"), (.5, "#2d1d49"), (1, "#120c1f")], True, 'cx=".5" cy=".3" r=".8"') + rect(0, 0, w, h, f"url(#{k}A)")
    art += gradient(k + "B", [(0, "#fff6cf"), (.35, "#ffb54a"), (1, "#a83b1c")]) + gradient(k + "C", [(0, "#cdbcf0"), (1, "#5d4491")], False, 'x1="0" y1="0" x2="1" y2="0"')
    cx = w / 2
    tiers = ((h * .2, (-58, -44, -30, -18)), (h * .42, (-12, 0, 12, 24)), (h * .62, (28, 40, 52, 63))) if tall else ((230, (-38, -27, -16, -6)), (330, (2, 12, 22, 32)), (430, (36, 46, 56, 66)))
    for side in (-1, 1):  # three wings a side: feathers, and flame on the right
        out = ""
        for y, turns in tiers:
            for i, a in enumerate(turns):
                out += _feather(18, 0, a, (260 if tall else 600) - i * 22, 20 if tall else 40, f"url(#{k}C)" if side < 0 else f"url(#{k}B)") .replace("translate(18 0)", f"translate(18 {n0(y)})")
        art += f'<g transform="translate({n0(cx)} 0) scale({side} 1)" opacity="{.62 if tall else .6}">{out}</g>'
    y0 = h * .14 if tall else 170
    art += path(f"M{cx} {y0 - 40 * s} C{cx + 34 * s} {y0} {cx + 74 * s} {y0 + 60 * s} {cx + 62 * s} {y0 + 150 * s} C{cx + 100 * s} {y0 + 190 * s} {cx + 60 * s} {h * .82} {cx} {h * .99} "
                f"C{cx - 60 * s} {h * .82} {cx - 100 * s} {y0 + 190 * s} {cx - 62 * s} {y0 + 150 * s} C{cx - 74 * s} {y0 + 60 * s} {cx - 34 * s} {y0} {cx} {y0 - 40 * s} Z", INK, 3, f"url(#{k}B)", ' opacity=".85"')
    art += path(f"M{cx - 88 * s} {y0 + 24 * s} L{cx - 40 * s} {y0} L{cx - 22 * s} {y0 + 40 * s} L{cx - 60 * s} {y0 + 110 * s} Z M{cx + 88 * s} {y0 + 24 * s} L{cx + 40 * s} {y0} L{cx + 22 * s} {y0 + 40 * s} L{cx + 60 * s} {y0 + 110 * s} Z", INK, 3, "#8f86a8")
    art += "".join(f'<ellipse cx="{n0(cx)}" cy="{n0(30 if tall else 96)}" rx="{n0(r * s)}" ry="{n0(r * s * .42)}" fill="none" stroke="#ffe7a0" stroke-width="{3 if r > 40 else 2}" opacity=".85"/>' for r in (48, 34))
    G["art"] = art
    return G


def n0(v):
    return str(round(v, 1))


# ------------------------------------------------------------ Pattram Sword Hand: the oak the students beat with their hands

def pattram(tall, H):
    k = "pat" if tall else "paw"
    names = [["Edge of", "the Hand"], ["Killing", "School"], ["Low Oak", "Training"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = S, G["h"]
    else:
        z = {(0, 1): [[300, 770], [430, 730]], (0, 2): [[96, 640], [240, 600], [380, 620], [250, 680]], (0, 3): [[230, 450]], (0, 4): [[270, 290]],
             (1, 1): [[570, 700]], (1, 2): [[494, 560], [640, 560], [570, 490]], (1, 3): [[570, 370]], (1, 4): [[570, 252]],
             (2, 1): [[710, 730], [850, 770]], (2, 2): [[800, 610], [980, 610]], (2, 3): [[760, 460], [900, 430], [1040, 470]], (2, 4): [[870, 290]]}
        G = _wide(1000, [570, 904], [570, 100], z)
        w, h = W, 1000
        G["labels"] = [[130, 820, ["Edge of the Hand"], 0], [700, 190, ["Killing School"], 1], [1010, 820, ["Low Oak Training"], 2]]
        G["tiers"] = [[214, 720, 1], [40, 588, 2], [130, 430, 3], [180, 270, 4]]
    art = gradient(k + "A", [(0, "#2a2f36"), (.55, "#7c3a22"), (1, "#1b1412")]) + rect(0, 0, w, h, f"url(#{k}A)")
    X, Y = w / W, h / 1000
    t = lambda *p: d(*[v * (X if i % 2 == 0 else Y) for i, v in enumerate(p)])
    # leaves behind, in clumps
    r = rolls(11)
    for i in range(26 if tall else 34):
        a, q = i * 2.4, ((i + .5) / (26 if tall else 34)) ** .5
        x, y, s = w / 2 + cos(a) * q * w * .5, h * .32 + sin(a) * q * h * .3, (.55 if tall else 1) * (.8 + next(r) * .5)
        lobes = [(x + 58 * s * cos(j), y + 40 * s * sin(j), (34 + 16 * next(r)) * s) for j in range(7)] + [(x, y, 52 * s)]
        art += "".join(circle(u, v, z + 2.5, INK) for u, v, z in lobes) + "".join(circle(u, v, z, ("#3a3a22", "#474324", "#5a4a22", "#6a4420")[i % 4]) for u, v, z in lobes)
    bark = "#4a3428"
    art += path("M" + t(410, 1010) + " C" + t(500, 960, 505, 860, 480, 760) + " C" + t(440, 660, 260, 680, 40, 560) + " C" + t(260, 640, 400, 560, 460, 610) + " C" + t(440, 500, 330, 420, 230, 230)
                + " C" + t(380, 400, 470, 440, 540, 560) + " C" + t(560, 430, 540, 300, 566, 130) + " C" + t(596, 300, 580, 430, 604, 560) + " C" + t(670, 440, 760, 400, 910, 230)
                + " C" + t(810, 420, 700, 500, 680, 610) + " C" + t(740, 560, 880, 640, 1100, 540) + " C" + t(880, 700, 700, 660, 660, 760) + " C" + t(635, 860, 640, 960, 740, 1010) + " Z", INK, 4, bark)
    # cut a little deeper every day
    for x, y, s in ((486, 800, 1), (652, 836, -1), (498, 862, 1)):
        art += polygon([(x * X, y * Y - 14), (x * X + 62 * s * X, y * Y), (x * X, y * Y + 14)], INK, 2, "#d9a86c")
    if not tall:  # the hand that does it
        art += moved(path("M0 0 C60 -30 150 -34 240 -14 C262 -8 262 8 240 12 C150 26 60 34 0 26 Z M60 -24 C70 -56 104 -70 120 -58 C112 -44 104 -36 104 -28 Z", INK, 4, "#a8937f")
                     + path("M8 26 C70 34 150 26 240 12", "#e9eef2", 5) + rect(-180, -16, 190, 52, "#40454d", f' stroke="{INK}" stroke-width="4"'), 170, 902, -4, 1.1)
    G["art"] = art
    return G


# ------------------------------------------------------------ Leisure Kicks: a silk fan, open

def leisure_kicks(tall, H):
    k = "lkt" if tall else "lkw"
    names = [["Faster Than", "the Eye"], ["Den of Sin"], ["Unworthy of", "My Fists"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = S, G["h"]
        cx, cy, R, inner, a0, a1, ribs = w / 2, h + 60, h * .97, h * .18, -112, -68, 9
    else:
        cx, cy = 570, 930
        R, inner, a0, a1, ribs = 850, 150, -168, -12, 15
        sect = {0: (-166, -122), 1: (-114, -66), 2: (-58, -14)}
        rad = {1: (250, 225), 2: (392, 372), 3: (520, 520), 4: (560, 690)}
        z = {(b, T): _arc(cx, cy, *rad[T], *([(sect[b][0] + sect[b][1]) / 2] * 2 if T == 4 else sect[b]), steps=16) for b in range(3) for T in rad if (b, T) in H}
        z[0, 4], z[2, 4] = [[300, 330]], [[840, 330]]
        G = _wide(1000, [cx, cy], [570, 78], z, "p", center=[cx, cy])
        w, h = W, 1000
        G["labels"] = [[130, 960, ["Faster Than the Eye"], 0], [720, 170, ["Den of Sin"], 1], [1000, 960, ["Unworthy of My Fists"], 2]]
        G["tiers"] = [[cx - 60, 716, 1], [cx - 70, 566, 2], [cx - 70, 440, 3], [cx - 90, 226, 4]]
    art = gradient(k + "A", [(0, "#2b0d1c"), (1, "#14070d")]) + rect(0, 0, w, h, f"url(#{k}A)")
    P = lambda q, a: (cx + q * cos(math.radians(a)), cy + q * sin(math.radians(a)))
    step = (a1 - a0) / ribs
    for i in range(ribs):  # pleats of silk
        a = a0 + i * step
        art += polygon([P(inner, a), P(R, a), P(R * .985, a + step / 2), P(inner, a + step / 2)], fill="#a8386c")
        art += polygon([P(inner, a + step / 2), P(R * .985, a + step / 2), P(R, a + step), P(inner, a + step)], fill="#7d234e")
    ring = lambda q, c, wd: polygon([P(q * (1 if i % 2 == 0 else .985), a0 + i * step / 2) for i in range(2 * ribs + 1)], c, wd, close=False)
    art += ring(R - 3, "#f0c25e", 9 if tall else 16) + ring(R * .955, "#f0c25e", 2)
    r = rolls(5)
    for i in range(16 if tall else 20):  # plum blossom on the silk
        q, a = R * (.3 + .6 * next(r)), a0 + (a1 - a0) * next(r)
        x, y = P(q, a)
        s = (.55 if tall else 1) * (.7 + .8 * next(r))
        art += moved("".join(circle(13 * cos(j * 1.2566), 13 * sin(j * 1.2566), 9.5, "#f7b8cf") for j in range(5)) + circle(0, 0, 5, "#f0c25e"), x, y, next(r) * 70, s)
    for i in range(ribs + 1):
        a = a0 + i * step
        art += path(f"M{d(*P(0, a))} L{d(*P(R * .99 if i in (0, ribs) else inner * 1.7, a))}", INK, (9 if tall else 17) if i in (0, ribs) else (4 if tall else 9)) + \
            path(f"M{d(*P(0, a))} L{d(*P(R * .99 if i in (0, ribs) else inner * 1.7, a))}", "#d8a24a", (6 if tall else 11) if i in (0, ribs) else (2 if tall else 5))
    # the kick itself, too quick to see
    if not tall:
        art += path(f"M{d(*P(610, -170))} A610 610 0 0 1 {d(*P(610, -20))} A700 560 0 0 0 {d(*P(610, -170))} Z", fill="#ffe6f0", more=' opacity=".16"')
    G["art"] = art
    return G


# ------------------------------------------------------------ Head of John: a head with three studs, and no body

def head_of_john(tall, H):
    k = "hjt" if tall else "hjw"
    names = [["First Stud:", "The Force"], ["Second Stud:", "The Skin"], ["Third Stud:", "The Life"]]
    if tall:
        G = _columns(H, names)
        w, h = S, G["h"]
    else:
        z = {(0, 1): [[270, 262], [410, 236]], (1, 1): [[505, 330], [635, 330]], (2, 1): [[730, 236], [870, 262], [800, 320]],
             (0, 2): [[150, 380], [290, 350], [270, 430]], (1, 2): [[430, 420], [710, 420], [570, 470]], (2, 2): [[850, 390], [990, 390], [900, 455]],
             (0, 3): [[190, 560], [330, 540]], (1, 3): [[430, 590], [710, 590], [570, 560]], (2, 3): [[830, 540], [960, 540], [960, 630], [830, 630]],
             (0, 4): [[330, 710]], (1, 4): [[570, 720]], (2, 4): [[810, 730]]}
        G = _wide(1010, [570, 92], [570, 920], z)
        w, h = W, 1010
        G["labels"] = [[160, 150, ["First Stud: The Force"], 0], [570, 216, ["Second Stud: The Skin"], 1], [980, 150, ["Third Stud: The Life"], 2]]
        G["tiers"] = [[180, 268, 1], [62, 380, 2], [96, 560, 3], [236, 716, 4]]
    X, Y = w / W, h / 1010
    t = lambda *p: d(*[v * (X if i % 2 == 0 else Y) for i, v in enumerate(p)])
    art = gradient(k + "A", [(0, "#4a3a2c"), (1, "#15100c")], True, 'cx=".5" cy=".4" r=".75"') + rect(0, 0, w, h, f"url(#{k}A)")
    art += gradient(k + "B", [(0, "#c49a74"), (.55, "#8f6748"), (1, "#53382a")])
    art += path("M" + t(570, 24) + " C" + t(860, 20, 1090, 150, 1096, 400) + " C" + t(1100, 520, 1056, 600, 1020, 660) + " C" + t(980, 780, 850, 850, 720, 860) + " L" + t(700, 968) + " L" + t(640, 940)
                + " L" + t(570, 984) + " L" + t(500, 940) + " L" + t(440, 968) + " L" + t(420, 860) + " C" + t(290, 850, 160, 780, 120, 660) + " C" + t(84, 600, 40, 520, 44, 400) + " C" + t(50, 150, 280, 20, 570, 24) + " Z",
                INK, 5, f"url(#{k}B)")
    art += path("M" + t(440, 968) + " L" + t(500, 940) + " L" + t(570, 984) + " L" + t(640, 940) + " L" + t(700, 968) + " L" + t(706, 930) + " L" + t(434, 930) + " Z", INK, 3, "#a3231a")
    for s in (-1, 1):  # brows, eyes and a beard
        e = lambda *p: t(*[570 + s * v if i % 2 == 0 else v for i, v in enumerate(p)])
        art += path("M" + e(110, 520) + " C" + e(200, 440, 380, 440, 440, 510) + " C" + e(380, 560, 200, 580, 110, 520) + " Z", INK, 4, "#efe3cd")
        art += circle((570 + s * 270) * X, 508 * Y, 40 * X, INK) + circle((570 + s * 270) * X, 508 * Y, 13 * X, "#ffd27a")
        art += path("M" + e(80, 480) + " C" + e(200, 390, 380, 380, 480, 470) + " C" + e(380, 420, 200, 430, 80, 480) + " Z", INK, 3, "#2a1a12")
        art += path("M" + e(0, 730) + " C" + e(120, 700, 260, 720, 330, 800) + " C" + e(220, 780, 120, 790, 0, 780) + " Z", INK, 3, "#2a1a12")
    art += path("M" + t(540, 500) + " C" + t(530, 600, 500, 640, 520, 670) + " Q" + t(570, 700, 620, 670) + " C" + t(640, 640, 610, 600, 600, 500), INK, 4, more=' opacity=".55"')
    if not tall:
        art += "".join(circle(x, y, 27, INK) + circle(x, y, 22, "#8d979f") + circle(x - 6, y - 7, 8, "#e9eef2") for x, y in ((420, 164), (570, 164), (720, 164)))
    else:
        art += "".join(circle(x, 74, 12, INK) + circle(x, 74, 9.5, "#8d979f") + circle(x - 3, 71, 3.5, "#e9eef2") for x in (62, 304))
    G["art"] = art
    return G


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


# ------------------------------------------------------------ Flying Snow: adrift on the wind, down a mountain

def flying_snow(tall, H):
    k = "fst" if tall else "fsw"
    names = [["Leaf"], ["Wind"], ["Avalanche"]]
    if tall:
        G = _columns(H, names, across=lambda y: 4 * sin(y / 60))
        w, h = S, G["h"]
    else:
        z = {}
        for T, y in ((1, 216), (2, 372), (3, 540), (4, 720)):
            for b in range(3):
                if (b, T) in H:
                    n = len(H[b, T])
                    x = 170 + b * 372 + 46 * sin(T * 1.9 + b) + T * 8
                    half = 92 if n > 1 else 0
                    y0 = y + (b - 1) * 34
                    z[b, T] = [[x - half, y0 - 46], [x + half, y0 - 4], [x - half + 26, y0 + 36], [x + half, y0 + 84]] if n > 3 else [[x - half, y0 - 34], [x + half, y0 + 30], [x - half + 10, y0 + 56]][:max(1, n)] if n > 1 else [[x, y0]]
        G = _wide(960, [330, 74], [700, 884], z)
        w, h = W, 960
        G["labels"] = [[92, 100, names[0], 0], [640, 110, names[1], 1], [1010, 130, names[2], 2]]
        G["tiers"] = [[36, 196, 1], [36, 340, 2], [36, 510, 3], [36, 690, 4]]
    art = gradient(k + "A", [(0, "#16393c"), (.6, "#4d8c88"), (1, "#a9cfc9")]) + rect(0, 0, w, h, f"url(#{k}A)")
    for i, (a, b, c) in enumerate(((.30, .52, "#3d7673"), (.46, .72, "#6ea6a0"), (.63, .93, "#cfe6e1"))):  # the slopes
        pts = [(x * w / 20, h * (a + (b - a) * x / 20) + h * .022 * sin(x * 1.7 + i * 2) + h * .014 * sin(x * 3.9 + i)) for x in range(21)]
        art += polygon([(0, h)] + [(-4, pts[0][1])] + pts + [(w + 4, pts[-1][1]), (w, h)], INK, 3, c)
    s = .42 if tall else 1
    for i in range(7):  # the wind
        y = h * (.1 + i * .125)
        art += path("M" + " L".join(d(x * w / 40, y + h * .05 * sin(x / 5.5 + i * 1.3) + x * h * .003) for x in range(41)), "#f2fffc", (9 if i % 2 else 3) * s, more=f' stroke-linecap="round" opacity="{.16 if i % 2 else .5}"')
        x = w * (.18 + .13 * i) % (w * .9)
        art += moved(path("M0 0 C60 -40 120 -10 96 24 C80 46 48 34 56 14", "#f2fffc", 4), x, y, 8, s)
    for i in range(9):  # the bamboo grove at the bottom
        x = w * (.5 + i * .06)
        art += path(f"M{d(x, h)} q{d(8 * s, -90 * s, 2 * s, -190 * s)}", INK, 13 * s) + path(f"M{d(x, h)} q{d(8 * s, -90 * s, 2 * s, -190 * s)}", "#3f7a4c", 9 * s)
        art += "".join(moved(path("M0 0 q26 -14 54 0 q-28 10 -54 0 Z", INK, 1, "#58a062"), x, h - q * s, 200 if q % 2 else -20, s) for q in (100, 130, 159, 190))
    G["art"] = art + _spray(21, 90 if tall else 230, w, h, lambda x, y, q: circle(x, y, (1 + 4 * q) * (.6 if tall else 1), "#ffffff", ' opacity=".85"'))
    return G


# ------------------------------------------------------------ Shivering Arrow: a great bow, drawn

def shivering_arrow(tall, H):
    k = "sat" if tall else "saw"
    names = [["Right and", "Proper"], ["The Long", "Draw"], ["Road", "Warden"]]
    order = {0: 1, 1: 0, 2: 2}  # the arrow, The Long Draw, runs down the middle
    if tall:
        G = _columns({(order[b], T): v for (b, T), v in (kv for kv in H.items() if not isinstance(kv[0], str))} | {k: H[k] for k in ("root", "cap")}, names)
        G["zones"] = {(order[b], T): v for (b, T), v in G["zones"].items()}  # 0 and 1 trade places
        for q in G["labels"]:
            q[3] = order[q[3]]
        w, h = S, G["h"]
        # worked out pointing right, along x, and turned to point down
        pt = lambda x, y: d(w / 2 + y * .42, x * h / W)
        s = .5
    else:
        z = {(0, 1): [[300, 400]], (0, 2): [[402, 352], [548, 352], [548, 448], [402, 448]], (0, 3): [[700, 352], [700, 448]], (0, 4): [[852, 400]],
             (1, 1): [[262, 262]], (1, 2): [[400, 232], [400, 148], [544, 232], [544, 148]], (1, 3): [[690, 250], [690, 160], [828, 250], [828, 160]], (1, 4): [[950, 268]],
             (2, 1): [[262, 520], [262, 590]], (2, 2): [[400, 560], [470, 650], [544, 560]], (2, 3): [[690, 560], [760, 640], [828, 560]], (2, 4): [[950, 532]]}
        G = _wide(800, [92, 400], [1030, 400], z, "h")
        w, h = W, 800
        G["labels"] = [[800, 56, ["Right and Proper"], 1], [600, 296, ["The Long Draw"], 0], [800, 752, ["Road Warden"], 2]]
        G["tiers"] = [[252, 206, 1], [472, 98, 2], [690, 110, 3], [950, 210, 4]]
        pt = lambda x, y: d(x, 400 + y)
        s = 1
    art = gradient(k + "A", [(0, "#0f1c28"), (1, "#36617c")], False, 'x1="0" y1="0" x2="0" y2="1"' if tall else 'x1="0" y1="0" x2="1" y2="0"') + rect(0, 0, w, h, f"url(#{k}A)")
    for i in range(12):  # the air shivers
        y = -390 + i * 71
        art += path("M" + " L".join(pt(x * 12, y + (4 + x * .16) * sin(x * .9 + i)) for x in range(96)), "#bfe3f5", 1.6 * s + .4, more=' opacity=".28"')
    limb = "M" + pt(300, -392) + " C" + pt(430, -372) + " " + pt(560, -350) + " " + pt(700, -280) + " C" + pt(880, -200) + " " + pt(930, -80) + " " + pt(930, 0) + \
        " C" + pt(930, 80) + " " + pt(880, 200) + " " + pt(700, 280) + " C" + pt(560, 350) + " " + pt(430, 372) + " " + pt(300, 392)
    ends = ' stroke-linecap="round"'
    art += path(limb, INK, 44 * s, more=ends) + path(limb, "#7a4b28", 34 * s, more=ends) + path(limb, "#c98d4e", 7 * s, more=ends)
    art += path(f"M{pt(908, -60)} L{pt(908, 60)}", INK, 60 * s) + path(f"M{pt(908, -58)} L{pt(908, 58)}", "#7c2320", 50 * s)
    art += path(f"M{pt(310, -388)} L{pt(40, 0)} L{pt(310, 388)}", "#f3ead2", 4 * s)
    art += path(f"M{pt(40, 0)} L{pt(1060, 0)}", INK, 24 * s) + path(f"M{pt(40, 0)} L{pt(1060, 0)}", "#d9c08a", 15 * s)
    art += path(f"M{pt(1138, 0)} L{pt(1010, -66)} L{pt(1040, 0)} L{pt(1010, 66)} Z", INK, 4, "#dfe7ec")
    for q in (-1, 1):
        art += path(f"M{pt(46, 0)} L{pt(8, 62 * q)} L{pt(150, 62 * q)} L{pt(196, 0)} Z", INK, 3 * s + 1, "#b23a30") + "".join(path(f"M{pt(60 + i * 26, 6 * q)} L{pt(30 + i * 26, 58 * q)}", INK, 1.6) for i in range(5))
    G["art"] = art
    return G


# ------------------------------------------------------------ Twenty Five Purities: the eye that can't close

def purities(tall, H):
    k = "tpt" if tall else "tpw"
    names = [["Flesh"], ["Sight"], ["Mind"], ["Water"]]
    if tall:
        G = _columns(H, names, gap=13)
        w, h = S, G["h"]
        eyes = [(w / 2, h * .5, w * .62, h * .44)]
    else:
        c = (570, 520)
        z = {(0, 1): _arc(*c, 480, 350, -172, -140), (1, 1): [[466, 176]], (2, 1): _arc(*c, 420, 340, -68, -24), (3, 1): _arc(*c, 500, 260, -14, 8),
             (0, 2): _arc(*c, 370, 262, 176, 226), (1, 2): [[466, 266]], (2, 2): _arc(*c, 300, 250, -72, -34), (3, 2): _arc(*c, 372, 250, -14, 34),
             (0, 3): _arc(*c, 430, 300, 158, 116), (1, 3): _arc(*c, 330, 392, 116, 72), (2, 3): [[812, 454], [780, 560]], (3, 3): _arc(*c, 430, 320, 58, 34),
             (0, 4): [[330, 580]], (1, 4): [[504, 700]], (2, 4): [[640, 352], [500, 352]], (3, 4): [[720, 660]]}
        G = _wide(1000, [570, 62], list(c), z, "p", center=list(c))
        w, h = W, 1000
        G["labels"] = [[128, 170, ["Purity of Flesh"], 0], [300, 958, ["Purity of Sight"], 1], [990, 150, ["Purity of Mind"], 2], [1000, 880, ["Purity of Water"], 3]]
        eyes = [(*c, 566, 440)]
    art = gradient(k + "A", [(0, "#4a52a0"), (1, "#14162f")], True) + rect(0, 0, w, h, f"url(#{k}A)")
    art += gradient(k + "B", [(0, "#0a0b1c"), (.26, "#0a0b1c"), (.3, "#ffe9a8"), (.5, "#58c4d8"), (.85, "#2b4fa0"), (1, "#141b45")], True)
    for cx, cy, rx, ry in eyes:
        if tall:  # stood on its end
            lid = f"M{d(cx, cy - ry * 1.1)} C{d(cx + rx, cy - ry * .55, cx + rx, cy + ry * .55, cx, cy + ry * 1.1)} C{d(cx - rx, cy + ry * .55, cx - rx, cy - ry * .55, cx, cy - ry * 1.1)} Z"
        else:
            lid = f"M{d(cx - rx, cy)} C{d(cx - rx * .55, cy - ry * 1.28, cx + rx * .55, cy - ry * 1.28, cx + rx, cy)} C{d(cx + rx * .55, cy + ry * 1.28, cx - rx * .55, cy + ry * 1.28, cx - rx, cy)} Z"
        art += "".join(path(f"M{d(cx + q * cos(a), cy + q * sin(a) * (1 if tall else .9))} L{d(cx + 3 * w * cos(a), cy + 3 * w * sin(a))}", "#ffe9a8", 1 if tall else 2, more=' opacity=".25"') for i in range(50) for a in [i * pi / 25] for q in [rx * .6])
        art += path(lid, INK, 12 if tall else 24, "#d8d3e6") + path(lid, "#e6bb58", 4 if tall else 8)
        R = w * .47 if tall else 330
        art += circle(cx, cy, R, f"url(#{k}B)", f' stroke="{INK}" stroke-width="5"')
        art += "".join(path(f"M{d(cx + R * .42 * cos(a), cy + R * .42 * sin(a))} L{d(cx + R * (.8 + .14 * (i % 3)) * cos(a), cy + R * (.8 + .14 * (i % 3)) * sin(a))}", "#dff6ff", 1.5, more=' opacity=".4"') for i in range(60) for a in [i * pi / 30])
    if not tall:
        G["tiers"] = [[622, 146, 1], [330, 330, 2], [176, 712, 3], [404, 382, 4]]
    G["art"] = art
    return G


# ------------------------------------------------------------ The Shadow Arts: a web, thirteen threads

def shadow_arts(tall, H):
    k = "sht" if tall else "shw"
    names = [["The Unseen"], ["Venom and Flesh"], ["The Many Blades"], ["The Hunt"]]
    if tall:
        G = _columns(H, [["The", "Unseen"], ["Venom,", "Flesh"], ["Many", "Blades"], ["The", "Hunt"]], gap=13)
        w, h = S, G["h"]
        cx, cy, squash, R = w / 2, G["root"][1], 1, h * 1.02
    else:
        cx, cy, squash, R = 570, 520, .92, 660
        sect = {0: (-188, -102), 1: (-78, 8), 2: (100, 172), 3: (8, 80)}
        rad = {1: (222, 132), 2: (350, 246), 3: (470, 356), 4: (490, 446)}
        z = {(b, T): _arc(cx, cy, *rad[T], *sect[b]) for b in range(4) for T in (1, 2, 3) if (b, T) in H}
        z.update({(0, 4): [[250, 92]], (1, 4): [[890, 92]], (2, 4): [[250, 960]], (3, 4): [[830, 940], [980, 890]]})
        G = _wide(1060, [cx, cy], [570, 1000], z, "p", center=[cx, cy])
        w, h = W, 1060
        G["labels"] = [[130, 150, names[0], 0], [1000, 150, names[1], 1], [150, 890, ["The Many Blades"], 2], [1010, 990, names[3], 3]]
        G["tiers"] = [[570, 364, 1], [570, 252, 2], [570, 138, 3], [390, 92, 4]]
    art = gradient(k + "A", [(0, "#4b3f70"), (.6, "#211b33"), (1, "#0b0912")], True, f'gradientUnits="userSpaceOnUse" cx="{n0(cx)}" cy="{n0(cy)}" r="{n0(R)}"') + rect(0, 0, w, h, f"url(#{k}A)")
    spokes = [i * 2 * pi / 13 + (pi / 2 if tall else -pi / 2) for i in range(13)] if not tall else [pi / 2 + (i - 6) * .19 for i in range(13)]
    P = lambda q, a: (cx + q * cos(a), cy + q * sin(a) * squash)
    art += "".join(path(f"M{d(cx, cy)} L{d(*P(R * 1.3, a))}", "#cfc6ea", 1 if tall else 2, more=' opacity=".45"') for a in spokes)
    pairs = list(zip(spokes, spokes[1:] + spokes[:1])) if not tall else list(zip(spokes, spokes[1:]))
    q = R * .07
    while q < R * 1.1:  # threads that sag between the spokes
        art += path(" ".join(f"M{d(*P(q, a))} Q{d(*P(q * (.9 if tall else .86), a + (((b - a) + pi) % (2 * pi) - pi) / 2))} {d(*P(q, b))}" for a, b in pairs), "#cfc6ea", 1 if tall else 1.6, more=' opacity=".34"')
        q *= 1.13 if tall else 1.17
    if not tall:  # who lives in it
        legs = "".join(path(f"M{12 * s} {y} q{40 * s} {-46 + 22 * i} {70 * s} {-10 + 30 * i} l{16 * s} {30 + 8 * i}", INK, 7) for s in (-1, 1) for i, y in enumerate((-10, -2, 6, 14)))
        art += moved(legs + '<ellipse cx="0" cy="26" rx="27" ry="34" fill="#0c0914"/>' + circle(0, -12, 17, "#0c0914") + path("M-8 22 L8 22 L-7 40 H7 Z", fill="#c23a5c"), 1040, 640, 24, 1.25)
        art += path("M1040 640 L1076 -10", "#cfc6ea", 1.5, more=' opacity=".6"')
    G["art"] = art
    return G


# ------------------------------------------------------------ Sword Souls: a storm of blades that fly by themselves

def _blade(long, wide, steel="#aeb9c0", grip="#7c2318"):
    return (path(f"M{-wide / 2} 0 V{long - wide} L0 {long} L{wide / 2} {long - wide} V0 Z", INK, 3, steel) + path(f"M0 4 V{long - wide * .7}", "#5d6970", wide * .12)
            + path(f"M{-wide * .42} 6 V{long - wide}", "#eef4f7", wide * .06) + rect(-wide * .75, -14, wide * 1.5, 16, "#c9973f", f' stroke="{INK}" stroke-width="3"')
            + rect(-wide * .13, -14 - wide * .7, wide * .26, wide * .7, grip, f' stroke="{INK}" stroke-width="3"') + circle(0, -18 - wide * .7, wide * .17, "#c9973f", f' stroke="{INK}" stroke-width="3"'))


def sword_souls(tall, H):
    k = "sst" if tall else "ssw"
    names = [["Command"], ["Edges Turn", "From Flesh"], ["Blood", "Sated"]]
    if tall:
        G = _columns(H, names)
        w, h = S, G["h"]
        blades = [(62, 116, h * .8, 100), (183, 116, h * .75, 100), (304, 116, h * .82, 100)]
    else:
        cols = {0: (86, 226, 366), 1: (506, 646), 2: (780, 916, 1054)}
        off = lambda x: -86 * abs((x - 570) / 500) ** 1.5
        rows = {1: 288, 2: 420, 3: 566, 4: 706}
        z = {}
        for b, xs in cols.items():
            for T, y in rows.items():
                n = len(H.get((b, T), []))
                if n:
                    use = xs if n > 1 else xs[len(xs) // 2:len(xs) // 2 + 1] if len(xs) > 2 else [sum(xs) / 2]
                    if n == 2 and len(xs) == 3:
                        use = xs[:2] if T % 2 else xs[1:]
                    row = [[x, y + off(x)] for x in use]
                    z[b, T] = row if n <= len(use) else row + [[x, y + off(x) + 58] for x in reversed(use)][:n - len(use)]
        G = _wide(980, [570, 72], [570, 904], z)
        w, h = W, 980
        G["labels"] = [[226, 74, names[0], 0], [570, 160, ["Edges Turn From Flesh"], 1], [916, 74, names[2], 2]]
        G["tiers"] = [[436, 262, 1], [436, 396, 2], [436, 540, 3], [570, 660, 4]]
        blades = [(x, 164 + off(x), 740 + (40 if i % 2 else 0) - abs(x - 570) * .1, 112) for i, x in enumerate((86, 226, 366, 506, 646, 780, 916, 1054))]
    art = gradient(k + "A", [(0, "#2a0f0a"), (.6, "#7a2415"), (1, "#e2702c")]) + rect(0, 0, w, h, f"url(#{k}A)")
    r = rolls(17)
    for i in range(12 if tall else 26):  # more of them, further away
        x, y, s = next(r) * w, next(r) * h * .9, (.1 + .12 * next(r)) * (1 if tall else 1.7)
        art += f'<g opacity=".5">{moved(_blade(330, 46, "#d98a5a", "#3a0f0a"), x, y, -26 + 52 * next(r), s)}</g>'
    for x, y, long, wide in blades:
        art += path(f"M{d(x - wide * .55, y)} V{n0(y - 260)} H{d(x + wide * .55)} V{n0(y)} Z", fill="#ffd0a0", more=' opacity=".1"') + moved(_blade(long, wide), x, y)
    G["art"] = art
    return G


# ------------------------------------------------------------ Medicine Palm: the blood flower

def _petal(long, half, fill):
    return path(f"M0 0 C{d(-half * 1.3, -long * .35, -half, -long * .95, 0, -long)} C{d(half, -long * .95, half * 1.3, -long * .35, 0, 0)} Z", INK, 2.5, fill)


def _bloom(x, y, s, dark="#8f1626", light="#cf3040"):
    out = "".join(moved(_petal(150, 44, dark), 0, 0, i * 45 + 22) for i in range(8)) + "".join(moved(_petal(112, 36, light), 0, 0, i * 45) for i in range(8))
    return moved(out + circle(0, 0, 40, "#f0c25e", f' stroke="{INK}" stroke-width="2.5"'), x, y, 0, s)


def medicine_palm(tall, H):
    k = "mpt" if tall else "mpw"
    names = [["Blood Flower", "Manual"], ["Quiet", "Hands"], ["Forbidden", "Points"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = S, G["h"]
        lines = [[(183, h - 30), (62, h * .84), (62, h * .5), (62, h * .22)], [(183, h - 30), (183, h * .8), (183, h * .5), (183, h * .1)], [(183, h - 30), (304, h * .84), (304, h * .5), (304, h * .24)]]
        s = .52
    else:
        z = {(0, 1): [[270, 800], [410, 800], [340, 740]], (0, 2): [[190, 650], [330, 640]], (0, 3): [[96, 500], [240, 530], [250, 460], [110, 430]], (0, 4): [[184, 312]],
             (1, 1): [[570, 760], [570, 690]], (1, 2): [[500, 590], [640, 590], [570, 530]], (1, 3): [[500, 430], [640, 430], [570, 370]], (1, 4): [[570, 292]],
             (2, 1): [[730, 800], [870, 800]], (2, 2): [[880, 660]], (2, 3): [[840, 500], [980, 520]], (2, 4): [[956, 330]]}
        G = _wide(1000, [570, 914], [570, 118], z)
        w, h = W, 1000
        G["labels"] = [[196, 178, ["Blood Flower Manual"], 0], [420, 672, ["Quiet Hands"], 1], [950, 190, ["Forbidden Points"], 2]]
        G["tiers"] = [[180, 790, 1], [92, 660, 2], [48, 540, 3], [92, 300, 4]]
        lines = [[(570, 930), (430, 760), (120, 640), (184, 312)], [(570, 930), (560, 700), (585, 500), (570, 130)], [(570, 930), (720, 760), (1030, 640), (956, 330)]]
        s = 1
    art = gradient(k + "A", [(0, "#0d2b2f"), (1, "#1c5a5c")]) + rect(0, 0, w, h, f"url(#{k}A)")
    # the points and channels of the body, as in the manual
    art += "".join(path("M" + " L".join(d(x * w / 30, h * (.08 + i * .11) + h * .03 * sin(x / 4 + i * 1.1)) for x in range(31)), "#8fd6c8", 1, more=' stroke-dasharray="2 7" opacity=".35"') for i in range(8))
    for i, L in enumerate(lines):
        stem = f"M{d(*L[0])} C{d(*L[1], *L[2], *L[3])}"
        art += path(stem, INK, 20 * s) + path(stem, ("#4f8a4a", "#6aa05a", "#5b5a2e")[i], 14 * s)
        B = lambda t: [(1 - t) ** 3 * L[0][q] + 3 * (1 - t) ** 2 * t * L[1][q] + 3 * (1 - t) * t * t * L[2][q] + t ** 3 * L[3][q] for q in (0, 1)]
        for j in range(5 if tall else 6):
            t = .2 + j * (.13 if tall else .115)
            x, y = B(t)
            for side in (-1, 1):
                art += moved(path("M0 0 C40 -44 130 -50 190 -8 C130 30 50 30 0 0 Z", INK, 3, ("#3f7a44", "#5a9450", "#4c4a24")[i]) + path("M6 0 C60 -14 120 -18 176 -8", INK, 1.5, more=' opacity=".5"'), x, y, -24 if side > 0 else 204, s * (1.05 - j * .07))
    art += _bloom(*lines[0][3], 1.05 * s, "#a35a6a", "#e8b7bd") + _bloom(*lines[2][3], 1.05 * s, "#2f1f3a", "#5c3b6e") + _bloom(G["cap"][0], G["cap"][1], 1.45 * s if not tall else .85)
    if not tall:
        art += _bloom(*lines[1][3][:1], 292, .8, "#5f8f8a", "#cfe9e2")
    G["art"] = art
    return G


# ------------------------------------------------------------ Diamond Soul: a cut gem

def diamond_soul(tall, H):
    k = "dst" if tall else "dsw"
    names = [["Worldstone", "Body"], ["Thrown", "Hardness"], ["The Vessel"]]
    if tall:
        G = _columns(H, names)
        w, h = S, G["h"]
    else:
        z = {(0, 1): [[226, 214], [366, 214]], (1, 1): [[502, 250], [638, 250]], (2, 1): [[774, 214], [914, 214]],
             (0, 2): [[110, 360], [250, 340], [250, 420]], (1, 2): [[440, 372], [700, 372], [570, 350]], (2, 2): [[1030, 360], [890, 340], [890, 420], [1030, 430]],
             (0, 3): [[190, 520], [330, 540], [300, 610]], (1, 3): [[440, 500], [440, 580], [700, 580], [700, 500]], (2, 3): [[900, 540]],
             (0, 4): [[390, 712]], (1, 4): [[500, 790], [640, 790]], (2, 4): [[820, 640], [760, 716]]}
        G = _wide(1010, [570, 80], [570, 912], z)
        w, h = W, 1010
        G["labels"] = [[112, 130, ["Worldstone Body"], 0], [570, 160, ["Thrown Hardness"], 1], [1010, 130, ["The Vessel"], 2]]
        G["tiers"] = [[132, 226, 1], [36, 332, 2], [104, 520, 3], [310, 712, 4]]
    X, Y = w / W, h / 1010
    t = lambda *ps: [(x * X, y * Y) for x, y in ps]
    art = gradient(k + "A", [(0, "#24507f"), (1, "#080f1c")], True, 'cx=".5" cy=".4" r=".8"') + rect(0, 0, w, h, f"url(#{k}A)")
    a, b, c, e = (270, 22), (870, 22), (1128, 300), (570, 1000)
    f = (12, 300)
    g = [(12, 300), (240, 300), (420, 300), (720, 300), (900, 300), (1128, 300)]
    top = [(270, 22), (450, 22), (690, 22), (870, 22)]
    shades = ["#7fb6e6", "#4d86c0", "#a9d3f4", "#5f9ad2", "#3a6ea8", "#8cc1ec", "#2f5f97", "#6aa5da", "#457fb8", "#9ccbf0"]
    facets = [(top[0], g[0], g[1]), (top[0], g[1], top[1]), (top[1], g[1], g[2]), (top[1], g[2], g[3], top[2]), (top[2], g[3], g[4]), (top[2], g[4], top[3]), (top[3], g[4], g[5]),
              (g[0], g[1], (330, 620)), (g[0], (330, 620), e), (g[1], g[2], (330, 620)), (g[2], (570, 560), (330, 620)), (g[2], g[3], (570, 560)), (g[3], (570, 560), (810, 620)), (g[3], g[4], (810, 620)), (g[4], g[5], (810, 620)), (g[5], (810, 620), e),
              ((330, 620), (570, 560), e), ((810, 620), (570, 560), e)]
    for i, p in enumerate(facets):
        art += polygon(t(*p), "#dff1ff", 1.5 if tall else 2.5, shades[i * 7 % 10], ' stroke-linejoin="round" fill-opacity=".62"')
    art += polygon(t(a, b, c, e, f), INK, 4 if tall else 8, more=' stroke-linejoin="round"') + polygon(t(a, b, c, e, f), "#ffffff", 1.5 if tall else 3, more=' stroke-linejoin="round"')
    for x, y, s in ((300, 56, .9), (1096, 268, 1), (92, 470, .7), (716, 930, .9), (780, 90, .6)):
        q = s * (.5 if tall else 1)
        art += moved(path("M0 -46 Q4 -4 46 0 Q4 4 0 46 Q-4 4 -46 0 Q-4 -4 0 -46 Z", fill="#fff"), x * X, y * Y, 0, q)
    G["art"] = art
    return G


# ------------------------------------------------------------ Murderous Blade: blood running off the edge

def murderous_blade(tall, H):
    k = "mbt" if tall else "mbw"
    names = [["Drain"], ["Hunger"], ["The Bargain"]]
    if tall:
        G = _columns(H, names)
        w, h = S, G["h"]
        drips = [(62, h * .86, 104), (183, h * .97, 104), (304, h * .8, 104), (8, h * .5, 14), (122, h * .6, 12), (243, h * .42, 12), (358, h * .64, 14)]
        edge = 82
    else:
        cols = {0: (92, 228, 364), 1: (500, 640, 776), 2: (912, 1048)}
        lag = {92: 40, 228: -8, 364: 26, 500: 0, 640: 44, 776: 8, 912: 36, 1048: -12}
        rows = {1: 276, 2: 408, 3: 566, 4: 712}
        z = {}
        for b, xs in cols.items():
            for T, y in rows.items():
                n = len(H.get((b, T), []))
                if n:
                    use = [xs[len(xs) // 2]] if n == 1 else (xs[:2] if T % 2 else xs[-2:]) if n == 2 else xs
                    row = [[x, y + lag[x]] for x in use]
                    z[b, T] = row if n <= len(use) else row + [[x, y + lag[x] + 62] for x in reversed(use)][:n - len(use)]
        G = _wide(980, [570, 84], [570, 890], z)
        w, h = W, 980
        G["labels"] = [[190, 214, names[0], 0], [640, 214, names[1], 1], [980, 214, names[2], 2]]
        G["tiers"] = [[24, 306, 1], [24, 440, 2], [24, 600, 3], [24, 750, 4]]
        drips = [(x, 720 + lag[x] * 2.4 + (60 if x in (228, 912) else 0), 118) for x in lag] + [(x, y, 20) for x, y in ((24, 420), (160, 330), (296, 470), (432, 360), (570, 520), (708, 350), (844, 480), (980, 380), (1116, 560))]
        edge = 164
    art = gradient(k + "A", [(0, "#2a0a08"), (1, "#0c0505")]) + rect(0, 0, w, h, f"url(#{k}A)")
    art += gradient(k + "B", [(0, "#c0201a"), (.7, "#8a120e"), (1, "#5c0a08")])
    pool = h - (74 if tall else 150)
    art += path(f"M-4 {n0(pool + 20)} " + " ".join(f"Q{d(w * (i + .5) / 6, pool + (30 if i % 2 else -14), w * (i + 1) / 6, pool + 12)}" for i in range(6)) + f" V{h + 4} H-4 Z", INK, 3, "#7a0f0c")
    art += "".join(f'<ellipse cx="{n0(w / 2)}" cy="{n0(G["cap"][1])}" rx="{n0(r * w)}" ry="{n0(r * (60 if tall else 130))}" fill="none" stroke="#e2453a" stroke-width="2" opacity=".5"/>' for r in (.24, .36, .48))
    for x, y, half in drips:
        q = half / 2
        art += path(f"M{d(x - q * 1.25, edge - 20)} C{d(x - q * .8, edge + 40, x - q * .8, y - q * 2.2, x - q, y - q)} A{d(q, q)} 0 0 0 {d(x + q, y - q)} C{d(x + q * .8, y - q * 2.2, x + q * .8, edge + 40, x + q * 1.25, edge - 20)} Z", INK, 3, f"url(#{k}B)")
        art += path(f"M{d(x - q * .62, edge + 30)} V{n0(y - q * 1.3)}", "#ff7a6a", max(1.5, q * .07), more=' opacity=".45" stroke-linecap="round"')
    teeth = 9 if tall else 19  # a blade with teeth, held flat across the top
    pts = [(-6, 10), (w + 6, 10), (w + 6, edge - 30)] + [(w - (i + (.5 if j else 0)) * w / teeth, edge + (8 if j else -22) * (.5 if tall else 1)) for i in range(teeth) for j in (0, 1)] + [(-6, edge - 24)]
    art += polygon(pts, INK, 4, "#7d8790") + path(f"M-6 {10 + (edge - 10) * .28:.1f} H{w + 6}", "#40484f", 5 if tall else 12) + path(f"M-6 {edge - (16 if tall else 40)} H{w + 6}", "#dfe6ea", 2 if tall else 4)
    G["art"] = art
    return G


# ------------------------------------------------------------ Howl of the Cursed: three claw marks up to the moon

def _slash(L, half):
    left, right = [], []
    for i, (x, y) in enumerate(L):
        x2, y2 = L[min(i + 1, len(L) - 1)]
        x1, y1 = L[max(i - 1, 0)]
        m = math.hypot(x2 - x1, y2 - y1) or 1
        q = half * sin(pi * i / (len(L) - 1)) ** .7 + (i % 3 - 1) * (half / 60)
        left.append((x - (y2 - y1) / m * q, y + (x2 - x1) / m * q))
        right.append((x + (y2 - y1) / m * q, y - (x2 - x1) / m * q))
    return left + right[::-1]


def howl(tall, H):
    k = "hct" if tall else "hcw"
    names = [["The Beast"], ["The Leash"], ["The Curse"]]
    if tall:
        G = _columns(H, names, up=True)
        w, h = S, G["h"]
        marks = [_wave(lambda t: (x + 10 * sin(t * 3), h * (.99 - .9 * t)), 0, 1) for x in (62, 183, 304)]
        half, moon = 62, 74
    else:
        z = {}
        cx = lambda b, y: 176 + b * 330 + (880 - y) * .25 + 50 * sin((880 - y) / 330)
        for T, y in ((1, 812), (2, 670), (3, 500), (4, 322)):
            for b in range(3):
                n = len(H.get((b, T), []))
                if n:
                    yy = y - b * 22
                    x = cx(b, yy)
                    z[b, T] = [[x, yy]] if n == 1 else [[x - 68, yy + 12], [x + 72, yy - 12]] if n == 2 else [[x - 68, yy + 40], [x + 60, yy + 16], [x + 82, yy - 52], [x - 50, yy - 30]][:n]
        G = _wide(1010, [420, 930], [900, 120], z)
        w, h = W, 1010
        G["labels"] = [[262, 190, names[0], 0], [600, 130, names[1], 1], [1010, 930, names[2], 2]]
        G["tiers"] = [[36, 830, 1], [84, 690, 2], [150, 480, 3], [230, 330, 4]]
        marks = [_wave(lambda t, b=b: (cx(b, 960 - 800 * t) + 20, 960 - b * 20 - 800 * t), 0, 1) for b in range(3)]
        half, moon = 156, 210
    art = gradient(k + "A", [(0, "#4b3573"), (1, "#0d0914")]) + rect(0, 0, w, h, f"url(#{k}A)")
    mx, my = G["cap"]
    art += "".join(circle(mx, my, moon * q, "#e9defb", f' opacity="{o}"') for q, o in ((1.9, .08), (1.5, .1), (1.2, .14))) + circle(mx, my, moon, "#f1e6c8", f' stroke="{INK}" stroke-width="4"')
    art += "".join(circle(mx + moon * a, my + moon * b, moon * q, "#cbbd98", ' opacity=".7"') for a, b, q in ((-.45, -.4, .2), (.5, .45, .24), (.1, -.68, .11), (-.55, .4, .13), (.6, -.3, .1)))
    # fur, torn open
    r = rolls(8)
    art += "".join(path(f"M{d(x, y)} q{d(4, 20 * s, -6 + 12 * q, 42 * s)}", "#7a63a8", 1.6, more=' opacity=".35"') for _ in range(160 if tall else 420) for x, y, q in [(next(r) * w, h * (.2 + .8 * next(r)), next(r))] for s in [.6 if tall else 1])
    for L in marks:
        art += polygon(_slash(L, half + (6 if tall else 12)), INK, 3, "#1a0f1c", ' stroke-linejoin="round"') + polygon(_slash(L, half), "#d8334a", 2, "#5e1226", ' stroke-linejoin="round"')
    if not tall:  # and what made them
        art += path("M170 1016 L262 930 L236 806 L334 872 L420 852 L506 872 L604 806 L578 930 L670 1016 Z", INK, 4, "#1d1530")
        art += path("M288 912 l56 18 -50 12 Z M552 912 l-56 18 50 12 Z", fill="#ffd23f")
    G["art"] = art
    return G


# ------------------------------------------------------------ Vertigo Bullet: one bullet, round and round

def vertigo_bullet(tall, H):
    k = "vbt" if tall else "vbw"
    names = [["The Gun Is", "a Fist"], ["Which Way", "Is Up"], ["A Bullet", "with a Will"]]
    if tall:
        G = _columns(H, names, across=lambda y: 4 * sin(y / 45))
        w, h = S, G["h"]
        c = (w / 2, h * .5)
        line = _wave(lambda t: (w / 2 + w * .47 * sin(t * 2 * pi * 5.5), 40 + (h - 80) * t), 0, 1, 220)
        wide = 15
    else:
        c = (570, 540)
        w, h = W, 1080

        def arm(b):  # each branch is one shot, turning as it leaves the gun
            return lambda t: [c[0] + (150 + 372 * t) * cos(math.radians(-168 + 120 * b + 212 * t)), c[1] + (104 + 356 * t) * sin(math.radians(-168 + 120 * b + 212 * t))]
        z, lines = {}, []
        for b in range(3):
            fine = _wave(arm(b), 0, 1, 400)
            lines.append(fine[::4])
            run = [0]
            for p, q in zip(fine, fine[1:]):  # evenly along the line: boxes need more room side by side
                run.append(run[-1] + abs(q[0] - p[0]) * .5 + abs(q[1] - p[1]))
            spot = lambda f: fine[min(range(401), key=lambda i: abs(run[i] - f * run[-1]))]
            n, i = sum(len(H.get((b, T), [])) for T in range(1, 5)), 0
            for T in range(1, 5):
                m = len(H.get((b, T), []))
                if m:
                    z[b, T] = [spot((i + j + .3) / (n - .4)) for j in range(m)]
                    i += m
        G = _wide(h, list(c), [170, 86], z, "p", center=list(c))
        G["labels"] = [[1030, 950, names[0], 0], [140, 900, names[1], 1], [900, 84, names[2], 2]]
        line, wide = None, 40
    art = gradient(k + "A", [(0, "#8a3a7c"), (1, "#1b0a19")], True) + rect(0, 0, w, h, f"url(#{k}A)")
    for i in range(18):  # the room spins
        a = i * pi / 9
        q = max(w, h)
        art += path(f"M{d(*c)} Q{d(c[0] + q * .5 * cos(a + .1), c[1] + q * .5 * sin(a + .1), c[0] + q * cos(a + .7), c[1] + q * sin(a + .7))} L{d(c[0] + q * cos(a + .87), c[1] + q * sin(a + .87))} Q{d(c[0] + q * .5 * cos(a + .27), c[1] + q * .5 * sin(a + .27), *c)} Z", fill="#c65fb0", more=' opacity=".16"')
    ends = ' stroke-linecap="round" stroke-linejoin="round"'
    for L in [line] if tall else lines:
        art += polygon(L, INK, wide, more=ends, close=False) + polygon(L, "#f3c04a", wide * .72, more=ends, close=False) + polygon(L, "#fff3c4", wide * .16, more=ends, close=False)
    if not tall:
        for L in lines:
            (x, y), (u, v) = L[-3], L[-1]
            art += moved(path("M-26 -24 H14 Q44 -20 54 0 Q44 20 14 24 H-26 Z", INK, 4, "#fff0c0") + path("M-12 -24 V24", INK, 3), u, v, math.degrees(math.atan2(v - y, u - x)))
        gun = path("M-20 -34 H188 V34 H92 L82 58 H40 L30 34 L2 130 H-62 L-34 30 Z", INK, 5, "#4b4350") + rect(60, -46, 128, 14, "#2c2631") + path("M40 40 Q62 64 84 40", INK, 5) + rect(168, -26, 24, 52, "#8a8292", f' stroke="{INK}" stroke-width="4"')
        art += moved(gun, 494, 530, -10, 1.05)
    else:
        art += "".join(moved(path("M-14 -5 H4 Q14 -5 18 0 Q14 5 4 5 H-14 Z", INK, 1.5, "#f0d488"), x, y, t, 1.3) for x, y, t in ((26, h * .2, 90), (340, h * .43, 90), (26, h * .66, 90), (340, h * .86, 90)))
    G["art"] = art
    return G


# ------------------------------------------------------------ Rider of the Endless Path: a horseshoe, ridden from heel to heel

def rider(tall, H):
    k = "ret" if tall else "rew"
    names = [["The Charge"], ["The Bond"], ["The Endless", "Road"]]
    if tall:
        G = _columns(H, names)
        w, h = S, G["h"]
        shoe = f"M{d(w * .24, h * .985)} C{d(w * .06, h * .7, w * .09, h * .06, w * .5, h * .06)} C{d(w * .91, h * .06, w * .94, h * .7, w * .76, h * .985)}"
        thick = w * .36
    else:
        c = (570, 500)
        lanes = {0: (490, 430), 1: (212, 176), 2: (352, 304)}
        ang = {1: (132, 176), 2: (190, 262), 3: (276, 352), 4: (384, 384)}
        z = {(b, T): _arc(*c, *lanes[b], *ang[T]) for b in range(3) for T in ang if (b, T) in H}
        z[0, 4], z[1, 4], z[2, 4] = [[1000, 740]], [[724, 640]], [[862, 690]]
        z[0, 1], z[2, 1], z[1, 1] = [[150, 800], [100, 720], [92, 640]], [[290, 770], [236, 690], [222, 610]], [[424, 700], [388, 620], [366, 550]]
        G = _wide(1010, [270, 920], [870, 900], z, "p", center=list(c))
        w, h = W, 1010
        G["labels"] = [[1040, 110, names[0], 0], [570, 470, ["The Bond"], 1], [114, 110, names[2], 2]]
        G["tiers"] = [[40, 830, 1], [30, 560, 2], [640, 38, 3], [1080, 640, 4]]
    art = gradient(k + "A", [(0, "#0c0b22"), (.5, "#3d3a78"), (1, "#c56a4a")]) + rect(0, 0, w, h, f"url(#{k}A)")
    art += _spray(31, 50 if tall else 120, w, h * .7, lambda x, y, q: circle(x, y, .6 + 1.6 * q, "#ffffff", ' opacity=".8"'))
    if tall:
        art += path(shoe, INK, thick + 8) + path(shoe, "#6f7480", thick) + path(shoe, "#aeb4c0", 5, more=' opacity=".5"') + path(shoe, "#33363f", 20)
    else:
        # the iron, its groove and its nails
        iron = "M176 1004 C50 880 6 680 14 480 C24 190 270 14 570 14 C870 14 1116 190 1126 480 C1134 680 1090 880 964 1004 H760 C700 960 660 900 650 800 C640 700 740 640 730 520 C722 440 650 402 570 402 C490 402 418 440 410 520 C400 640 500 700 490 800 C480 900 440 960 380 1004 Z"
        art += path(iron, INK, 8, "#737987") + path(iron, "#c3c9d6", 3)
        groove = "M170 900 C80 760 70 600 84 480 C110 250 300 92 570 92 C840 92 1030 250 1056 480 C1070 600 1060 760 970 900"
        art += path(groove, "#2c2f38", 46, more=' opacity=".55"')
        art += "".join(rect(x - 13, y - 9, 26, 18, "#1a1b22", f' stroke="#c3c9d6" stroke-width="2" transform="rotate({a} {x} {y})"') for x, y, a in ((118, 330, -62), (250, 186, -38), (890, 186, 38), (1022, 330, 62)))
    hoof = path("M-16 18 C-26 -22 26 -22 16 18 L7 18 C13 -8 -13 -8 -7 18 Z", fill="#1d1c3a")
    art += "".join(moved(hoof, x, y, a, .55 if tall else 1) for x, y, a in (((122, h * .3, 8), (246, h * .45, -6), (122, h * .62, 6), (246, h * .8, -8)) if tall else ((560, 560, 0), (590, 640, 6), (552, 720, -6), (584, 800, 5))))
    G["art"] = art
    return G


# ------------------------------------------------------------ Invincible Heavy Crashing Wave: down through the wave

def crashing_wave(tall, H):
    k = "cwt" if tall else "cww"
    names = [["The Wave"], ["Nothing to", "Cling To"], ["Off the", "Mountain"]]
    if tall:
        G = _columns(H, names, across=lambda y: 4 * sin(y / 50))
        w, h = S, G["h"]
    else:
        dip = lambda x: 44 * sin((x - 60) / 150)
        rows = {1: 300, 2: 416, 3: 606, 4: 782}
        cols = {0: (100, 252), 1: (412, 570, 728), 2: (888, 1040)}
        z = {}
        for (b, T), hs in ((k, v) for k, v in H.items() if not isinstance(k, str)):
            n, xs = len(hs), cols[b]
            use = [xs[len(xs) // 2]] if n == 1 else (xs[0], xs[-1]) if n == 2 else xs
            row = [[x, rows[T] + dip(x)] for x in use]
            z[b, T] = row if n <= len(use) else row + [[x, rows[T] + dip(x) + 66] for x in reversed(use)][:n - len(use)]
        G = _wide(1010, [570, 116], [570, 920], z)
        w, h = W, 1010
        G["labels"] = [[190, 300, ["The Wave"], 0], [570, 236, ["Nothing to Cling To"], 1], [964, 190, ["Off the Mountain"], 2]]
        G["tiers"] = [[24, 300, 1], [24, 440, 2], [24, 620, 3], [24, 770, 4]]
    art = gradient(k + "A", [(0, "#f0d9a8"), (.22, "#a9c4bd"), (.4, "#1c4a5e"), (1, "#050f18")]) + rect(0, 0, w, h, f"url(#{k}A)")
    s = .42 if tall else 1
    # the crest, curling over with its fingers of foam
    if not tall:
        art += path("M1144 60 C900 -30 560 -40 330 60 C150 140 40 260 -6 420 V1016 H1144 Z", INK, 5, "#2f7389")
        art += path("M-6 420 C60 220 220 90 420 44 C330 110 300 160 316 214 C240 200 180 250 176 312 C110 310 60 360 -6 480 Z", INK, 4, "#f3f7f2")
    r = rolls(13)
    n = 9 if tall else 7
    for i in range(n):  # one wave after another, darker as it goes down
        y = h * (.2 + i * .8 / n)
        amp, lon = (9, 21) if tall else (44, 150)
        f = lambda x: y + amp * sin((x - 60) / lon + (i * 1.3 if tall else 0))
        pts = [(x * w / 48, f(x * w / 48)) for x in range(-1, 50)]
        c = ("#2f7389", "#28667c", "#215a70", "#1a4d63", "#144056", "#0f3448", "#0b293b", "#081f2f", "#061826")[i + (0 if tall else 1)]
        art += polygon([(-9, h + 9)] + pts + [(w + 9, h + 9)], INK, 3, c)
        for x in range(0, w + 1, 26 if tall else 40):  # foam
            art += circle(x + next(r) * 14, f(x) + 3 * s, (5 + 9 * next(r)) * s, "#f3f7f2", f' opacity="{max(.12, .9 - i * .12):.2f}"')
        art += polygon([(x, q + 34 * s) for x, q in pts], "#bfe3ea", 3 * s, more=f' opacity="{max(.1, .5 - i * .06):.2f}"', close=False)
    G["art"] = art + _spray(4, 24 if tall else 60, w, h * .3, lambda x, y, q: circle(x, y, (2 + 6 * q) * s, "#f3f7f2"))
    return G


# ------------------------------------------------------------ Five Elements: the cycle

def five_elements(tall, H):
    k = "fet" if tall else "few"
    names = ["Wood", "Fire", "Earth", "Metal", "Water"]
    cols = ["#5f9a4a", "#e0592a", "#c99a3e", "#c3ccd3", "#3a86c4"]
    if tall:
        w, h, c = S, 640, (183, 330)
        at = [(183, 142), (304, 262), (262, 440), (104, 440), (62, 262)]
        z = {(b, 1): [list(at[b])] for b in range(5)}
        z.update({(5, 2): [[183, 262]], (5, 3): [[183, 346]]})
        G = {"w": w, "h": h, "root": [183, 40], "cap": [183, 578], "zones": z, "flow": "s", "tiers": [], "center": list(c)}
        G["labels"] = [[x, y - 40, [names[i]], i] for i, (x, y) in enumerate(at)]
        G["labels"][0][0] = 262
        G["labels"][0][1] = 140
        R, sz = 118, 50
    else:
        w, h, c = 900, 830, (450, 420)
        R, sz = 270, 104
        at = [(c[0] + R * 1.12 * sin(i * 2 * pi / 5), c[1] - R * cos(i * 2 * pi / 5)) for i in range(5)]
        z = {(b, 1): [list(at[b])] for b in range(5)}
        z.update({(5, 2): [[450, 330]], (5, 3): [[450, 450]]})
        G = {"w": w, "h": h, "root": [130, 70], "cap": [450, 742], "zones": z, "flow": "s", "tiers": [], "center": list(c)}
        G["labels"] = [[600, 110, ["Wood"], 0], [806, 200, ["Fire"], 1], [at[2][0], 778, ["Earth"], 2], [at[3][0], 778, ["Metal"], 3], [92, 200, ["Water"], 4]]
    art = gradient(k + "A", [(0, "#4b6238"), (1, "#12180d")], True) + rect(0, 0, w, h, f"url(#{k}A)")
    for i in range(5):  # each feeds the next
        (x, y), (u, v) = at[i], at[(i + 1) % 5]
        m = ((x + u) / 2 + ((x + u) / 2 - c[0]) * .42, (y + v) / 2 + ((y + v) / 2 - c[1]) * .42)
        art += path(f"M{d(x, y)} Q{d(*m, u, v)}", INK, 14 if tall else 34) + path(f"M{d(x, y)} Q{d(*m, u, v)}", cols[i], 9 if tall else 24)
        a = math.degrees(math.atan2(v - y, u - x))
        art += moved(path("M-12 -15 L16 0 L-12 15 Z", INK, 2, "#fff3d6"), (x + 2 * m[0] + u) / 4, (y + 2 * m[1] + v) / 4, a, .5 if tall else 1.1)
    s = sz / 100
    signs = [path("M0 72 V-20 M0 30 C-40 20 -60 -20 -50 -60 C-10 -60 4 -20 0 20 M0 10 C40 0 60 -40 48 -76 C10 -70 -4 -36 0 0", "#d7f0b8", 7, "#7dba5c"),
             path("M0 74 C-60 60 -66 0 -26 -40 C-26 -10 -6 -10 0 -84 C40 -50 74 10 0 74 Z", "#ffd98a", 6, "#ff8a3c"),
             path("M-76 56 L-30 -40 L0 6 L26 -62 L78 56 Z", "#f6dfa4", 6, "#8a6426"),
             path("M0 -84 L18 -20 L80 0 L18 20 L0 84 L-18 20 L-80 0 L-18 -20 Z", "#ffffff", 6, "#8b98a3"),
             path("M0 -84 C50 -20 62 10 50 40 C36 78 -36 78 -50 40 C-62 10 -50 -20 0 -84 Z", "#d5edff", 6, "#2f74b0")]
    for i, (x, y) in enumerate(at):
        art += circle(x, y, sz, INK) + circle(x, y, sz * .95, cols[i]) + circle(x, y, sz * .84, "#1a2014") + moved(signs[i], x, y, 0, s * .86)
    G["art"] = art
    return G


# ------------------------------------------------------------ Fierce Horse Soul: a chain that never lets go

def fierce_horse(tall, H):
    k = "fht" if tall else "fhw"
    names = [["The Chase"], ["The Arrest"], ["The Long Breath"]]
    if tall:
        w, h = S, 640
        z = {(0, 1): [[62, 176]], (0, 2): [[62, 296]], (1, 1): [[183, 176]], (1, 3): [[183, 296]], (2, 1): [[304, 176]], (2, 3): [[304, 296]], (3, 4): [[183, 436]]}
        G = {"w": w, "h": h, "root": [183, 44], "cap": [183, 568], "zones": z, "flow": "v", "tiers": [], "labels": [[62, 108, ["The Chase"], 0], [183, 108, ["The Arrest"], 1], [304, 104, ["The Long", "Breath"], 2]]}
        chains = [[(183, 44), (x, 120), (x, 380), (183, 440), (183, 560)] for x in (62, 304)] + [[(183, 44), (183, 560)]]
        fist, s = (183, 556), .62
    else:
        w, h = W, 620
        z = {(0, 1): [[320, 120]], (0, 2): [[520, 120]], (1, 1): [[320, 310]], (1, 3): [[520, 310]], (2, 1): [[320, 500]], (2, 3): [[520, 500]], (3, 4): [[744, 310]]}
        G = _wide(h, [100, 310], [990, 310], z, "h")
        G["labels"] = [[420, 56, names[0], 0], [420, 236, names[1], 1], [420, 580, names[2], 2]]
        G["tiers"] = []
        chains = [[(100, 310), (240, y), (600, y), (760, 310), (980, 310)] for y in (120, 500)] + [[(100, 310), (980, 310)]]
        fist, s = (990, 310), 1.35
    art = gradient(k + "A", [(0, "#10271d"), (1, "#3b7a5c")], False, 'x1="0" y1="0" x2="0" y2="1"' if tall else 'x1="0" y1="0" x2="1" y2="0"') + rect(0, 0, w, h, f"url(#{k}A)")
    r = rolls(6)
    for _ in range(40):  # at a gallop
        q = next(r)
        art += path(f"M{n0(next(r) * w)} {n0(next(r) * h)} " + (f"v{n0(40 + 90 * q)}" if tall else f"h{n0(90 + 240 * q)}"), "#d9f5e4", 1 + 2 * q, more=' opacity=".25" stroke-linecap="round"')
    fx, fy = fist
    art += "".join(polygon([(fx, fy), (fx + 1300 * cos(a), fy + 1300 * sin(a)), (fx + 1300 * cos(a + .1), fy + 1300 * sin(a + .1))], fill="#ffd77a", more=' opacity=".2"') for a in [i * pi / 10 for i in range(20)])
    for L in chains:  # links laid along each path, one flat and one on edge
        left, i = 0, 0
        gap = 15 if tall else 34
        for (x, y), (u, v) in zip(L, L[1:]):
            m = math.hypot(u - x, v - y)
            while left < m:
                a = math.degrees(math.atan2(v - y, u - x))
                b = s if tall else 1
                link = (f'<rect x="{n0(-25 * b)}" y="{n0(-13 * b)}" width="{n0(50 * b)}" height="{n0(26 * b)}" rx="{n0(13 * b)}" fill="none" stroke="{INK}" stroke-width="{n0(13 * b)}"/>'
                        f'<rect x="{n0(-25 * b)}" y="{n0(-13 * b)}" width="{n0(50 * b)}" height="{n0(26 * b)}" rx="{n0(13 * b)}" fill="none" stroke="#b9c4bd" stroke-width="{n0(7 * b)}"/>') if i % 2 == 0 else \
                       rect(-24 * b, -5 * b, 48 * b, 10 * b, "#8d9a92", f' stroke="{INK}" stroke-width="3"')
                art += moved(link, x + (u - x) * left / m, y + (v - y) * left / m, a)
                left += gap * (1.3 if tall else 1.05)
                i += 1
            left -= m
    hand = (path("M-96 -84 C-60 -104 60 -108 96 -80 C114 -40 114 40 96 84 C50 104 -50 104 -96 84 C-112 40 -112 -40 -96 -84 Z", INK, 5, "#e2b867")
            + "".join(path(f"M{x} -92 C{x - 6} -40 {x - 6} -20 {x} 0", INK, 5) for x in (-46, 2, 50)) + path("M-104 14 C-40 -8 40 -8 92 16 C70 50 -20 62 -98 54", INK, 5, "#cf9d4c"))
    G["art"] = art + moved(hand, fx, fy, 0, s)
    return G


FIGURES = {
    "Sword Law": (sword_law, look("#ff6a3d", "#7a1d10", "#1b1412", "#8a7468", "#d9c6b4")),
    "Ki Rata": (ki_rata, look("#ff5f8d", "#6d1433", "#1c0b13", "#9a5670", "#e7b3c5")),
    "Empty Palms": (empty_palms, look("#8fe6ff", "#14506b", "#0d1e29", "#6fa8bd", "#cdeefa")),
    "Krayu Mat and Aguray Mat": (krayu_mat, look("#ffd45e", "#6b3a9a", "#1a1228", "#8f7ab5", "#f2e4ff")),
    "Pattram Sword Hand": (pattram, look("#ff7a4a", "#7c2a14", "#1c1512", "#96765c", "#ecd2b4")),
    "Leisure Kicks": (leisure_kicks, look("#ffc94d", "#7a1f4b", "#210d18", "#b0708d", "#ffdbe8")),
    "Head of John": (head_of_john, look("#ffc861", "#6b4417", "#1b130d", "#94765a", "#fbe6cb")),
    "Demon Flips the Cart": (demon_flips, look("#ffb52e", "#8a3310", "#1c100b", "#a5714c", "#ffdcb0")),
    "Flying Snow": (flying_snow, look("#f4fffb", "#1f6e69", "#0f2426", "#7fb0aa", "#eafffb")),
    "Shivering Arrow": (shivering_arrow, look("#ffcf5e", "#2f5c7c", "#101c26", "#6f94ab", "#e3f1fa")),
    "Twenty Five Purities Path": (purities, look("#ffe07a", "#4a3f9c", "#12142c", "#7f86c4", "#fff0b8", fs="9.4px")),
    "The Shadow Arts": (shadow_arts, look("#d58cff", "#4d2a78", "#120e1d", "#72658f", "#d9cdf5", fs="9.4px")),
    "Sword Souls": (sword_souls, look("#ffb347", "#8a2412", "#1d0f0c", "#a0695a", "#ffd9bd")),
    "Medicine Palm": (medicine_palm, look("#ff6b7a", "#7a1a2a", "#0d1f20", "#6fa59c", "#e2f7ee")),
    "Diamond Soul": (diamond_soul, look("#ffffff", "#2f6fb0", "#0c1828", "#7ba6cf", "#0a1a30", halo="#dff1ff")),
    "Murderous Blade": (murderous_blade, look("#ff4a3a", "#7d100c", "#170b0a", "#94544c", "#f5c3b9")),
    "Howl of the Cursed": (howl, look("#ffd23f", "#6b2348", "#150e20", "#8a72ae", "#eadcff")),
    "Vertigo Bullet": (vertigo_bullet, look("#ffd04a", "#7c2a6c", "#1d0c1b", "#a5668f", "#ffd9f4")),
    "Rider of the Endless Path": (rider, look("#ff9d5c", "#4c469a", "#12112a", "#8582b8", "#f0ecff")),
    "Invincible Heavy Crashing Wave": (crashing_wave, look("#7fe3f2", "#17607a", "#081a24", "#6fa0b0", "#eafaff")),
    "Five Elements Internal Technique": (five_elements, look("#ffe08a", "#4f6b2c", "#12180d", "#8ba06f", "#f2f6dc")),
    "Fierce Horse Soul": (fierce_horse, look("#ffd77a", "#2c6a4c", "#0d1c15", "#7fae95", "#e4f7ec")),
}
