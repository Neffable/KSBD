"""Draw one SVG diagram per tree (docs/rules/tree-diagrams/<slug>.svg).

Reads the trees the same way the character creator does (hooks/creator_data.py),
so a diagram always matches its rules page. Run from the repo root after
editing styles.md or art-trees.md:

    python3 tools/tree-diagrams/make.py

The build warns when a diagram is out of date. Static SVG only: no scripts,
no web fonts, nothing loaded from outside the site.
"""
import os
import re
import sys
import textwrap
from html import escape

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "hooks"))
import creator_data  # noqa: E402

OUT = os.path.join("rules", "tree-diagrams")
ROMAN = ["", "I", "II", "III", "IV", "V"]
BG, PANEL, LINE, TEXT, MUTED = "#141214", "#1f1b1d", "#5d5458", "#e8e0d0", "#a89f95"
TEAL, RED, GOLD, EDGE = "#3fb8a8", "#c4503a", "#d4a64a", "#8f8489"
W, GAP, GUT, PAD, ROWGAP, BOXGAP = 176, 30, 20, 12, 40, 10
CHARS = 27  # wrap width for a node name


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def short_tree(name):
    return name.split(":")[0] if ":" in name else name


class Box:
    def __init__(self, key, title, kind, extra=None, cls=""):
        self.key, self.kind, self.cls = key, kind, cls
        self.lines = textwrap.wrap(title, CHARS) or [title]
        self.extra = textwrap.wrap(extra, 34) if extra else []
        self.h = 16 + 13 * len(self.lines) + 11 * len(self.extra) + 6
        self.x = self.y = 0
        self.w = W

    def svg(self):
        stroke = {"key": GOLD, "stance": TEAL, "root": TEAL, "cap": GOLD}.get(self.cls, LINE)
        dash = ' stroke-dasharray="4 3"' if self.cls == "upgrade" else ""
        width = 2 if self.cls in ("key", "root", "cap", "stance") else 1
        o = [f'<rect x="{self.x}" y="{self.y}" width="{self.w}" height="{self.h}" rx="5" fill="{PANEL}" stroke="{stroke}" stroke-width="{width}"{dash}/>']
        kc = {"key": GOLD, "cap": GOLD, "stance": TEAL, "root": TEAL}.get(self.cls, MUTED)
        o.append(f'<text x="{self.x + 8}" y="{self.y + 13}" font-size="8.5" letter-spacing="0.8" fill="{kc}">{escape(self.kind.upper())}</text>')
        y = self.y + 13
        for ln in self.lines:
            y += 13
            o.append(f'<text x="{self.x + 8}" y="{y}" font-size="11.5" font-weight="700" fill="{TEXT}">{escape(ln)}</text>')
        for ln in self.extra:
            y += 11
            o.append(f'<text x="{self.x + 8}" y="{y}" font-size="9" fill="{GOLD}">{escape(ln)}</text>')
        return "".join(o)


def cell_order(nodes):
    """Nodes of one cell, each after the in-cell nodes it needs."""
    names = {n["name"] for n in nodes}
    done, out = set(), []
    while len(out) < len(nodes):
        for n in nodes:
            if n["name"] in done:
                continue
            deps = {a["n"] for g in n["needs"] for a in g if not a["t"] and a["n"] in names}
            if deps <= done:
                out.append(n); done.add(n["name"]); break
        else:  # a cycle can't happen (the hook checks), but never loop forever
            out += [n for n in nodes if n["name"] not in done]; break
    return out


def draw(t):
    """Boxes in a grid (branch columns, Tier rows). Lines run in the gaps between
    columns and the bands between Tiers, so they never pass behind a box."""
    nb = len(t["branches"])
    colx = [GUT + GAP + bi * (W + GAP) for bi in range(nb)]
    width = colx[-1] + W + GAP + PAD
    boxes, col, tier_of = {}, {}, {}
    parts, edges = [], []
    root = Box("root", t["form"]["name"], "Form (root)", cls="root")
    root.w = min(W * 2, width - GUT - PAD)
    root.x, root.y = (colx[0] + colx[-1] + W - root.w) / 2, PAD
    boxes["root"] = root
    bands = {0: root.y + root.h + 6}  # band k runs just above Tier k+1 (0 = under the Form)
    y = root.y + root.h + 30
    hh = 0
    for bi, br in enumerate(t["branches"]):
        lines = textwrap.wrap(br["name"], 28)
        for k, ln in enumerate(lines):
            parts.append(f'<text x="{colx[bi]}" y="{y + 10 + 13 * k}" font-size="11" font-weight="700" fill="{TEAL}">{escape(ln)}</text>')
        if br.get("theme"):
            parts.append(f'<text x="{colx[bi]}" y="{y + 9 + 13 * len(lines)}" font-size="9" fill="{MUTED}">{escape(br["theme"])}</text>')
        hh = max(hh, 13 * len(lines) + 12)
    y += hh + 6
    y += 12
    for tier in range(1, 5):
        top, tallest = y, 0
        for bi in range(nb):
            cy = top
            for n in cell_order([n for n in t["nodes"] if n["branch"] == bi and n["tier"] == tier]):
                cross = [f'{a["n"] if a["n"] != "root" else "Form"} ({short_tree(a["t"])})' for g in n["needs"] for a in g if a["t"]]
                kind = n["type"] + (f' · {n["cost"]} Flame' if n.get("cost") else "")
                if n.get("keystone"):
                    kind += " · keystone"
                cls = "key" if n.get("keystone") else "stance" if n["type"] == "Stance" else "upgrade" if n["type"] == "Upgrade" else ""
                bx = Box(n["name"], n["name"], kind, ("needs " + ", ".join(cross)) if cross else None, cls)
                bx.x, bx.y = colx[bi], cy
                boxes[n["name"]], col[n["name"]], tier_of[n["name"]] = bx, bi, tier
                cy += bx.h + BOXGAP
            tallest = max(tallest, cy - top)
        parts.append(f'<text x="4" y="{top + 14}" font-size="12" font-weight="700" fill="{RED}">{ROMAN[tier]}</text>')
        y = top + max(tallest, 20) - BOXGAP + ROWGAP
        bands[tier] = y - ROWGAP / 2 - 12
    for bi, br in enumerate(t["branches"]):
        for k, ln in enumerate(textwrap.wrap("Keystone adds: " + br["bonus"], 34)):
            parts.append(f'<text x="{colx[bi]}" y="{y - 6 + 11 * k}" font-size="9" fill="{GOLD}">{escape(ln)}</text>')
    y += 14 + 11 * max(len(textwrap.wrap("Keystone adds: " + br["bonus"], 34)) for br in t["branches"])
    bands[5] = y - 14
    y += 10
    keys = t["capstone"].get("keys", 2)
    cap = Box("cap", t["capstone"]["name"], f"Capstone · Tier V · {['', 'one', 'two', 'three', 'four'][keys]} keystones", cls="cap")
    cap.w, cap.x, cap.y = root.w, root.x, y
    boxes["cap"] = cap
    height = cap.y + cap.h + 30
    for k in range(1, 5):
        yy = bands[k - 1] + 12 - ROWGAP / 2 + 4 if k > 1 else None
        if yy:
            parts.append(f'<line x1="2" y1="{yy:.0f}" x2="{width - PAD}" y2="{yy:.0f}" stroke="{LINE}" stroke-opacity="0.3"/>')

    used, owner = {}, {}

    def lane(key, who, base, step, n):
        # One lane per source in each gap or band: a node's lines share a trunk.
        if (key, who) not in owner:
            k = used.get(key, 0); used[key] = k + 1
            owner[(key, who)] = base + step * (k % n)
        return owner[(key, who)]

    def chan(g, who):  # x of a lane in the gap left of column g (g = nb: right of the last)
        left = (colx[g - 1] + W) if g > 0 else GUT
        return lane(("c", g), who, left + 4, 3, max(1, int((GAP - 6) / 3)))

    def band(k, who):
        return lane(("b", k), who, bands[k], 3, 8)

    def path(pts, dotted, colour, arrow=True):
        d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        dash = ' stroke-dasharray="2 2.5"' if dotted else ""
        mk = ' marker-end="url(#a)"' if arrow else ""
        edges.append(f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="1.2" stroke-opacity="0.9"{dash}{mk}/>')

    def mid(b):
        return b.y + min(b.h / 2, 14)

    def route(src, dst, dotted, colour=EDGE):
        T = boxes[dst]
        if src == "root":
            r = boxes["root"]; ct = col[dst]
            sx = r.x + r.w / 2 + (ct - (nb - 1) / 2) * 12
            by = band(0, 'root')
            cx = chan(ct, 'root')
            path([(sx, r.y + r.h), (sx, by), (cx, by), (cx, mid(T)), (T.x, mid(T))], dotted, colour); return
        S = boxes[src]; cs = col[src]
        if dst == "cap":
            cx = chan(cs + 1, (src, dotted)); by = band(5, src); tx = cap.x + cap.w / 2 + (cs - (nb - 1) / 2) * 14
            path([(S.x + W, mid(S)), (cx, mid(S)), (cx, by), (tx, by), (tx, cap.y)], dotted, colour); return
        ct = col[dst]
        who = (src, dotted)
        if ct == cs:
            cx = chan(cs + 1, who)
            path([(S.x + W, mid(S)), (cx, mid(S)), (cx, mid(T)), (T.x + W, mid(T))], dotted, colour); return
        if abs(ct - cs) == 1:
            g = max(cs, ct); cx = chan(g, who)
            sx = S.x + W if ct > cs else S.x; tx = T.x if ct > cs else T.x + W
            path([(sx, mid(S)), (cx, mid(S)), (cx, mid(T)), (tx, mid(T))], dotted, colour); return
        gs = cs + 1 if ct > cs else cs; gt = ct if ct > cs else ct + 1
        k = tier_of[dst] - 1 if tier_of[dst] > tier_of[src] else tier_of[src]
        x1, x2, by = chan(gs, who), chan(gt, (who, 'in')), band(k, who)
        sx = S.x + W if ct > cs else S.x; tx = T.x if ct > cs else T.x + W
        path([(sx, mid(S)), (x1, mid(S)), (x1, by), (x2, by), (x2, mid(T)), (tx, mid(T))], dotted, colour)

    def cell_first(name):
        n = next(x for x in t["nodes"] if x["name"] == name)
        same = [x["name"] for x in t["nodes"] if x["branch"] == n["branch"] and x["tier"] == n["tier"]]
        return min(same, key=lambda m: boxes[m].y)

    for n in t["nodes"]:
        for g in n["needs"]:
            for a in g:
                if not a["t"]:
                    route(a["n"], n["name"], len(g) > 1)
    for br in t["branches"]:
        route(br["keystone"], "cap", True, GOLD)
    legend = (f'<text x="{GUT}" y="{height - 12}" font-size="9" fill="{MUTED}">Line: needs. Dotted line: either one will do. '
              f'Dashed box: upgrade (no slot). Gold: keystone. Gold text: a node from another tree.</text>')
    defs = (f'<defs><marker id="a" viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="5" markerHeight="5" orient="auto">'
            f'<path d="M0,0 L6,3 L0,6 z" fill="{EDGE}"/></marker></defs>')
    body = defs + "".join(edges) + "".join(b.svg() for b in boxes.values()) + "".join(parts) + legend
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.0f} {height:.0f}" width="{width:.0f}" height="{height:.0f}" '
            f'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" role="img">'
            f'<title>{escape(t["name"])} tree</title><rect width="100%" height="100%" rx="8" fill="{BG}"/>{body}</svg>\n')


def render(docs):
    """{relative path under docs: svg text} for every tree."""
    data = creator_data.build(docs)
    return {os.path.join(OUT, slug(t["name"]) + ".svg"): draw(t) for t in data["trees"]}


if __name__ == "__main__":
    docs = os.path.join(ROOT, "docs")
    os.makedirs(os.path.join(docs, OUT), exist_ok=True)
    for rel, svg in render(docs).items():
        with open(os.path.join(docs, rel), "w", encoding="utf-8") as f:
            f.write(svg)
        print(rel)
