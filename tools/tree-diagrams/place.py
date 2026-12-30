"""Work out where each node sits, and how the lines run, in the trees of hooks/tree_figures.py.

make.py runs this for any tree that has changed and keeps the answer in hooks/tree_places.json,
so there's nothing to run by hand. (To do them all again: python3 tools/tree-diagrams/place.py)

1. Each part of a tree (a branch at a Tier) has a line in its picture. Its nodes are spread
   along it, in the order that keeps the links short and uncrossed.
2. Boxes that touch are pushed apart.
3. Each link takes a plain curve if nothing is in the way, else the shortest clear way round.

The same tree always gives the same answer.
"""
import concurrent.futures
import heapq
import json
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def spread(zone, n):
    """n places along a zone."""
    if len(zone) == n:
        return [tuple(p) for p in zone]
    if n == 1:
        return [tuple(zone[len(zone) // 2])] if len(zone) != 2 else [((zone[0][0] + zone[1][0]) / 2, (zone[0][1] + zone[1][1]) / 2)]
    if len(zone) == 1:
        return [(zone[0][0], zone[0][1] + (i - (n - 1) / 2) * 50) for i in range(n)]
    runs = [math.dist(p, q) for p, q in zip(zone, zone[1:])]
    out = []
    for i in range(n):
        left = sum(runs) * i / (n - 1)
        for (p, q), run in zip(zip(zone, zone[1:]), runs):
            if left <= run + 1e-6:
                f = left / run if run else 0
                break
            left -= run
        out.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f))
    return out


def _cross(p, q, r, s):
    o = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    return o(p, q, r) * o(p, q, s) < 0 and o(r, s, p) * o(r, s, q) < 0


def order(at, zones, links, size, rng):
    """Swap nodes within their part of the tree while that makes the links shorter or clearer."""
    near = {}
    for i, (a, b) in enumerate(links):
        near.setdefault(a, []).append(i)
        near.setdefault(b, []).append(i)

    def cost(some):
        c = 0
        for i in some:
            a, b = links[i]
            p, q = at[a], at[b]
            c += math.dist(p, q) * (1 if a != "root" else .6)
            for j, (e, f) in enumerate(links):
                if j != i and not {a, b} & {e, f} and _cross(p, q, at[e], at[f]):
                    c += 60 * (.5 if j in some else 1)
            for k, m in at.items():
                if k not in (a, b):
                    t = ((m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1])) / (math.dist(p, q) ** 2 or 1)
                    if 0 < t < 1 and abs(p[0] + t * (q[0] - p[0]) - m[0]) < size[k][0] / 2 and abs(p[1] + t * (q[1] - p[1]) - m[1]) < size[k][1] / 2:
                        c += 50
        return c
    groups = [g for g in zones if len(g) > 1]
    if not groups:
        return
    best, held = dict(at), 0
    for step in range(3000):
        heat = 60 * (1 - step / 3000) ** 2
        g = rng.choice(groups)
        a, b = rng.sample(g, 2)
        some = set(near.get(a, []) + near.get(b, []))
        was = cost(some)
        at[a], at[b] = at[b], at[a]
        gain = cost(some) - was
        if gain <= 0 or (heat > .5 and rng.random() < math.exp(-gain / heat)):
            held += gain
            if held < 0:
                best, held = dict(at), 0
        else:
            at[a], at[b] = at[b], at[a]
    at.update(best)


def apart(at, size, fixed, w, h, gx, gy):
    """Push boxes off each other and off the branch names, holding each near its place."""
    home, keys = dict(at), list(at)
    for step in range(700):
        moved = 0
        for i, a in enumerate(keys):
            for b in keys[i + 1:]:
                dx, dy = at[b][0] - at[a][0], at[b][1] - at[a][1]
                ox = (size[a][0] + size[b][0]) / 2 + gx - abs(dx)
                oy = (size[a][1] + size[b][1]) / 2 + gy - abs(dy)
                if ox > 0 and oy > 0:
                    still = [k in ("root", "cap") for k in (a, b)]
                    fa, fb = (0, 1) if still[0] else (1, 0) if still[1] else (.5, .5)
                    if ox < oy * 1.2:
                        s = (ox if dx >= 0 else -ox) * .6
                        at[a], at[b] = (at[a][0] - s * fa, at[a][1]), (at[b][0] + s * fb, at[b][1])
                    else:
                        s = (oy if dy >= 0 else -oy) * .6
                        at[a], at[b] = (at[a][0], at[a][1] - s * fa), (at[b][0], at[b][1] + s * fb)
                    moved = max(moved, min(ox, oy))
        for k in keys:
            if k in ("root", "cap"):
                continue
            x, y = at[k]
            if step < 450:
                x, y = x + (home[k][0] - x) * .04, y + (home[k][1] - y) * .04
            for fx, fy, fw, fh in fixed:
                ox, oy = (size[k][0] + fw) / 2 + 4 - abs(x - fx), (size[k][1] + fh) / 2 + 4 - abs(y - fy)
                if ox > 0 and oy > 0:
                    if oy < ox:
                        y += oy if y >= fy else -oy
                    else:
                        x += ox if x >= fx else -ox
            mx, my = size[k][0] / 2 + (4 if w < 500 else 10), size[k][1] / 2 + 8
            at[k] = min(max(x, mx), w - mx), min(max(y, my), h - my)
        if step > 450 and moved < .2:
            break


class Router:
    def __init__(self, w, h, rects, pad):
        self.w, self.h, self.pad = w, h, pad
        self.cell = 3 if w < 500 else 8  # columns on a phone are only 7 apart
        self.rects = rects  # {key: (x0, y0, x1, y1)}
        self.nx, self.ny = int(w // self.cell) + 1, int(h // self.cell) + 1
        self.used = {}
        self.cells = {k: self._cells(r) for k, r in rects.items()}
        self.pad += 2 if w < 500 else 9  # and close to a box is dear
        self.close = {k: self._cells(r) for k, r in rects.items()}

    def _cells(self, r):
        x0, y0, x1, y1 = r
        p = self.pad
        return [(i, j) for i in range(max(0, math.ceil((x0 - p) / self.cell)), min(self.nx, int((x1 + p) // self.cell) + 1))
                for j in range(max(0, math.ceil((y0 - p) / self.cell)), min(self.ny, int((y1 + p) // self.cell) + 1))]

    def clear(self, pts, a, b, pad=2):
        return not any(x0 - pad < x < x1 + pad and y0 - pad < y < y1 + pad for k, (x0, y0, x1, y1) in self.rects.items() if k not in (a, b) for x, y in pts) \
            and all(1 < x < self.w - 1 and 1 < y < self.h - 1 for x, y in pts)

    def way(self, a, b, p, q):
        shut = {c for k, cs in self.cells.items() if k not in (a, b) for c in cs}
        s, e = (round(p[0] / self.cell), round(p[1] / self.cell)), (round(q[0] / self.cell), round(q[1] / self.cell))
        shut -= {s, e}
        mine = {c: .9 for k, cs in self.close.items() if k not in (a, b) for c in cs}
        for c, who in self.used.items():  # keep off other links, unless they start or end where this one does
            if any(a != x and b != y for x, y in who):
                mine[c] = mine.get(c, 0) + 1.6
        todo, cost, back = [(0, s, None)], {(s, None): 0}, {}
        steps = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)]
        while todo:
            _, c, way = heapq.heappop(todo)
            if c == e:
                out, key = [c], (c, way)
                while key in back:
                    key = back[key]
                    out.append(key[0])
                return [(x * self.cell, y * self.cell) for x, y in out[::-1]]
            g = cost[c, way]
            for v in steps:
                m = c[0] + v[0], c[1] + v[1]
                if not (0 < m[0] < self.nx - 1 and 0 < m[1] < self.ny - 1) or m in shut:
                    continue
                turn = 0 if way in (None, v) else .5 if way[0] * v[0] + way[1] * v[1] > 0 else 2.5
                c2 = g + math.hypot(*v) * (1 + mine.get(m, 0)) + turn
                if c2 < cost.get((m, v), 1e9):
                    cost[m, v] = c2
                    back[m, v] = (c, way)
                    heapq.heappush(todo, (c2 + math.hypot(e[0] - m[0], e[1] - m[1]), m, v))
        return None

    def taken(self, pts, a, b):
        for x, y in pts:
            i, j = round(x / self.cell), round(y / self.cell)
            for c in ((i, j), (i + 1, j), (i, j + 1)):
                self.used.setdefault(c, set()).add((a, b))


def _line(p, q):
    n = max(1, int(math.dist(p, q) / 4))
    return [(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n) for i in range(n + 1)]


def _bend(p, c1, c2, q):
    n = max(8, int(math.dist(p, q) / 5))
    return [tuple((1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t * t * c2[k] + t ** 3 * q[k] for k in (0, 1)) for t in [i / n for i in range(n + 1)]]


def _show(*p):
    return " ".join("%d" % round(v) for v in p)


def links(G, L, at, size):
    """{"from>to": path} for every link of a layout."""
    rects = {k: (x - size[k][0] / 2, y - size[k][1] / 2, x + size[k][0] / 2, y + size[k][1] / 2) for k, (x, y) in at.items()}
    R = Router(G["w"], G["h"], rects, 1.6 if G["w"] < 500 else 4)
    out = {}
    for a, b in sorted(L, key=lambda e: math.dist(at[e[0]], at[e[1]])):
        p, q = at[a], at[b]
        flow, d, pts = G["flow"], None, None
        tries = []
        if flow == "p":  # round the middle
            c = G["center"]
            sx = G["w"] / G["h"]
            pol = lambda u: (math.hypot(u[0] - c[0], (u[1] - c[1]) * sx), math.atan2((u[1] - c[1]) * sx, u[0] - c[0]))
            (r1, a1), (r2, a2) = pol(p), pol(q)
            if r1 < 5:
                a1 = a2
            if r2 < 5:
                a2 = a1
            turn = (a2 - a1 + 3 * math.pi) % (2 * math.pi) - math.pi
            if abs(turn) < 1.9:
                arc = []
                for i in range(41):
                    f = i / 40
                    g = f * f * (3 - 2 * f)
                    r, t = r1 + (r2 - r1) * f, a1 + turn * g
                    arc.append((c[0] + r * math.cos(t), c[1] + r * math.sin(t) / sx))
                spots = [arc[0]] + arc[10::10]  # a curve through five places on the way
                fine, d = [], "M" + _show(*arc[0])
                for i in range(4):
                    u, v = spots[i], spots[i + 1]
                    before, after = spots[max(i - 1, 0)], spots[min(i + 2, 4)]
                    c1 = u[0] + (v[0] - before[0]) / 6, u[1] + (v[1] - before[1]) / 6
                    c2 = v[0] - (after[0] - u[0]) / 6, v[1] - (after[1] - u[1]) / 6
                    fine += _bend(u, c1, c2, v)
                    d += " C" + _show(*c1, *c2, *v)
                tries.append((fine, d))
        if flow in "vh":
            k = 1 if flow == "v" else 0
            m = (p[k] + q[k]) / 2
            c1, c2 = ((p[0], m), (q[0], m)) if k else ((m, p[1]), (m, q[1]))
            if abs(p[k] - q[k]) > (size[a][k] + size[b][k]) / 2 + 6:
                tries.append((_bend(p, c1, c2, q), "M" + _show(*p) + " C" + _show(*c1, *c2, *q)))
        tries.append((_line(p, q), "M" + _show(*p) + " L" + _show(*q)))
        for pts, d in tries:
            if R.clear(pts, a, b, 1 if G["w"] < 500 else 2):
                break
        else:
            way = R.way(a, b, p, q)
            if way is None:
                pts, d = tries[-1]
            else:
                way = [p] + way[1:-1] + [q]
                keep = [way[0]]  # only the corners that matter
                i = 0
                while i < len(way) - 1:
                    j = len(way) - 1
                    while j > i + 1 and not R.clear(_line(way[i], way[j]), a, b, 1.5 if G["w"] < 500 else 3):
                        j -= 1
                    keep.append(way[j])
                    i = j
                d, pts, was = "M" + _show(*p), [], p
                for u, v, x in zip(keep, keep[1:], keep[2:]):
                    r = min(26 if G["w"] > 500 else 12, math.dist(u, v) / 2, math.dist(v, x) / 2)
                    while True:  # round the corner, as far as there's room
                        f, g = r / (math.dist(u, v) or 1), r / (math.dist(v, x) or 1)
                        s, e = (v[0] + (u[0] - v[0]) * f, v[1] + (u[1] - v[1]) * f), (v[0] + (x[0] - v[0]) * g, v[1] + (x[1] - v[1]) * g)
                        c1, c2 = (s[0] + (v[0] - s[0]) * .6, s[1] + (v[1] - s[1]) * .6), (e[0] + (v[0] - e[0]) * .6, e[1] + (v[1] - e[1]) * .6)
                        if r < 2 or R.clear(_bend(s, c1, c2, e), a, b, 1 if G["w"] < 500 else 2):
                            break
                        r *= .7
                    d += " L" + _show(*s) + " C" + _show(*c1, *c2, *e)
                    pts += _line(was, s) + _bend(s, c1, c2, e)
                    was = e
                d += " L" + _show(*q)
                pts += _line(was, q)
        R.taken(pts, a, b)
        out[a + ">" + b] = d
    return out


def place(G, zones, size, pairs):
    """{"at": {node: [x, y]}, "d": {"from>to": path}} for one picture."""
    rng = random.Random(7)
    small = G["w"] < 500
    at = {"root": tuple(G["root"]), "cap": tuple(G["cap"])}
    for key, names in zones.items():
        for k, p in zip(names, spread(G["zones"][key], len(names))):
            at[k] = p
    fs = 11 if small else 20
    fixed = [(x, y - fs * .35 + (fs * 1.2) * (len(ls) - 1) / 2 + (0 if small else 8), .74 * fs * max(map(len, ls)), fs * 1.2 * len(ls) + (0 if small else 20)) for x, y, ls, _ in G["labels"]]
    fixed += [(x, y - 6, 26, 24) for x, y, _ in G["tiers"]] if not small else []
    order(at, list(zones.values()), pairs, size, rng)
    if small:  # columns are already the right height: stack each part by its boxes' own heights
        for key, names in zones.items():
            if len(G["zones"][key]) > 1 and len(names) > 1:
                names = sorted(names, key=lambda k: at[k][1])
                x, mid = at[names[0]][0], sum(p[1] for p in (G["zones"][key][0], G["zones"][key][-1])) / 2
                gap = G.get("gap", 15)
                y = mid - (sum(size[k][1] for k in names) + gap * (len(names) - 1)) / 2
                for k in names:
                    at[k] = at[k][0], y + size[k][1] / 2
                    y += size[k][1] + gap
    apart(at, size, fixed, G["w"], G["h"], 4 if small else 14, 11 if small else 16)
    return {"at": {k: [round(x), round(y)] for k, (x, y) in at.items()}, "d": links(G, pairs, {k: (round(x), round(y)) for k, (x, y) in at.items()}, size)}


def refresh(trees, shapes, again=False):
    """Bring hooks/tree_places.json up to date. Returns the names of the trees it did."""
    saved = {} if again else dict(shapes.places())
    done, jobs = [], []
    for t in trees:
        if t["name"] not in shapes.figures.FIGURES:
            continue
        for mode in ("wide", "tall"):
            job = shapes.figure_job(t, mode == "tall")
            if saved.get(t["name"], {}).get(mode, {}).get("sig") != job["sig"]:
                jobs.append((t["name"], mode, job))
    # a few seconds each, so side by side when there are many
    with concurrent.futures.ProcessPoolExecutor(1 if len(jobs) < 3 else None) as pool:
        waits = [(name, mode, job, pool.submit(place, job["G"], job["zones"], job["size"], job["pairs"])) for name, mode, job in jobs]
        for name, mode, job, wait in waits:
            saved.setdefault(name, {})[mode] = dict(sig=job["sig"], **wait.result())
            done.append(name + ", " + mode)
    names = {t["name"] for t in trees}
    saved = {k: v for k, v in saved.items() if k in names}
    if done:
        with open(shapes.PLACES, "w", encoding="utf-8") as f:  # a line for each picture, to keep changes readable
            f.write("{\n" + ",\n".join(json.dumps(k, ensure_ascii=False) + ": {\n" + ",\n".join(f' "{m}": ' + json.dumps(v[m], ensure_ascii=False) for m in ("wide", "tall")) + "}" for k, v in sorted(saved.items())) + "\n}\n")
        shapes.places.cache_clear()
    return done


if __name__ == "__main__":
    sys.path.insert(0, HERE)
    import make
    print("\n".join(refresh(make.creator_data.build(os.path.join(ROOT, "docs"))["trees"], make.tree_shapes, "--changed" not in sys.argv)))
