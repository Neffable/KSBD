"""Draw one SVG diagram per tree (docs/rules/tree-diagrams/<slug>.svg).

Reads the trees the same way the character creator does (hooks/creator_data.py),
so a diagram always matches its rules page. Run from the repo root after
editing styles.md:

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
TEAL_DIM = "#2a5f58"
NEED = "#b82f7c"  # only for what an ability needs: --ksbd-need in docs/assets/extra.css

import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("tree_layout", os.path.join(ROOT, "hooks", "tree_layout.py"))
tree_layout = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tree_layout)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def fit_kind(kind, n=24):
    """The small label over a node name, cut to fit the box."""
    if len(kind) > n:
        kind = re.sub(r" · \d+ Flame", "", kind)
    if len(kind) > n:
        kind = kind.replace("Active · ", "")  # the turn slot says it's used
    if len(kind) > n:
        kind = kind[: n - 1].rstrip() + "…"
    return kind


def draw(t):
    """The tree as a top-down skill tree (see hooks/tree_layout.py)."""
    L = tree_layout.layout(t)
    W, H = L["w"], L["h"]
    o = []
    # Tier bands
    for i, r in enumerate(L["rows"]):
        if i % 2 == 0:
            o.append(f'<rect x="4" y="{r["y"] - 12}" width="{W - 8}" height="{r["h"] + 24}" rx="6" fill="#ffffff" fill-opacity="0.025"/>')
        o.append(f'<text x="12" y="{r["y"] + 16}" font-size="15" font-weight="700" fill="{RED}">{ROMAN[r["tier"]]}</text>')
    capb = L["boxes"]["cap"]
    o.append(f'<text x="12" y="{capb["y"] + 16}" font-size="15" font-weight="700" fill="{GOLD}">V</text>')
    # branch names (drawn over the lines from the Form)
    heads_bg, o_before = [], o
    o = []
    for hd in L["heads"]:
        tw = 7.2 * max(len(hd["name"]), len(hd["theme"]) * 0.75) + 16
        heads_bg.append(f'<rect x="{hd["x"] - tw / 2:.1f}" y="{hd["y"] - 2}" width="{tw:.1f}" height="{30 if hd["theme"] else 18}" rx="9" fill="{BG}" stroke="{TEAL_DIM}"/>')
        o.append(f'<text x="{hd["x"]:.1f}" y="{hd["y"] + 11}" text-anchor="middle" font-size="12.5" font-weight="700" fill="{TEAL}">{escape(hd["name"])}</text>')
        if hd["theme"]:
            o.append(f'<text x="{hd["x"]:.1f}" y="{hd["y"] + 24}" text-anchor="middle" font-size="9.5" fill="{MUTED}">{escape(hd["theme"])}</text>')
    heads_txt = o
    o = o_before
    # lines under the boxes
    for e in L["edges"]:
        col = GOLD if e["gold"] else EDGE
        dash = ' stroke-dasharray="4 3"' if e["dotted"] or e["gold"] else ""
        o.append(f'<path d="{e["d"]}" fill="none" stroke="{col}" stroke-width="1.6" stroke-opacity="0.85"{dash} marker-end="url(#{"g" if e["gold"] else "a"})"/>')
    for key, b in L["boxes"].items():
        cls = b["cls"]
        stroke = {"key": GOLD, "cap": GOLD, "root": TEAL, "stance": TEAL}.get(cls, LINE)
        sw = 2 if cls in ("key", "cap", "root", "stance") else 1
        dash = ' stroke-dasharray="4 3"' if cls == "upgrade" else ""
        o.append(f'<rect x="{b["x"]}" y="{b["y"]}" width="{b["w"]}" height="{b["h"]}" rx="7" fill="{PANEL}" stroke="{stroke}" stroke-width="{sw}"{dash}/>')
        kc = {"key": GOLD, "cap": GOLD, "root": TEAL, "stance": TEAL}.get(cls, MUTED)
        x0, y = b["x"] + 8, b["y"] + 9 + 9
        o.append(f'<text x="{x0}" y="{y}" font-size="8" letter-spacing="0.6" fill="{kc}">{escape(fit_kind(b["kind"]).upper())}</text>')
        for ln in b["lines"]:
            y += 14
            o.append(f'<text x="{x0}" y="{y}" font-size="12" font-weight="700" fill="{TEXT}">{escape(ln)}</text>')
        for ln in b["cross"]:
            y += 10
            o.append(f'<text x="{x0}" y="{y + 2}" font-size="8.5" fill="{GOLD}">{escape(ln)}</text>')
        if b.get("need"):  # the attack tag it needs, on the box's top right corner
            tw = 5.6 * len(b["need"]) + 10
            nx, ny = b["x"] + b["w"] - tw - 6, b["y"] - 7
            o.append(f'<rect x="{nx:.1f}" y="{ny}" width="{tw:.1f}" height="13" rx="3" fill="{NEED}"/>'
                     f'<text x="{nx + tw / 2:.1f}" y="{ny + 9.5}" text-anchor="middle" font-size="8" font-weight="700" letter-spacing="0.4" fill="#fff">{escape(b["need"].upper())}</text>')
    for name, c in L["chips"].items():
        o.append(f'<rect x="{c["x"]}" y="{c["y"]}" width="{c["w"]}" height="{c["h"]}" rx="4" fill="#ffffff" fill-opacity="0.04" stroke="{LINE}" stroke-dasharray="3 2"/>')
        yy = c["y"] + 1
        for ln in c["lines"]:
            yy += 11
            o.append(f'<text x="{c["x"] + 5}" y="{yy - 1}" font-size="9" fill="{MUTED}">{escape(ln)}</text>')
    o += heads_bg + heads_txt
    legend = (f'<text x="14" y="{H - 10}" font-size="9" fill="{MUTED}">Lines: what each node needs (dashed: either one will do). '
              f'"+" chips: upgrades of that technique, each with its own Tier.{" Pink boxes: the kind of attack it needs." if any(b.get("need") for b in L["boxes"].values()) else ""}{"" if t["kind"] == "companion" else " Gold: keystones, and nodes needed from another tree."}</text>')
    defs = (f'<defs><marker id="a" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">'
            f'<path d="M0,0 L6,3 L0,6 z" fill="{EDGE}"/></marker>'
            f'<marker id="g" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto">'
            f'<path d="M0,0 L6,3 L0,6 z" fill="{GOLD}"/></marker></defs>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
            f'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" role="img">'
            f'<title>{escape(t["name"])} tree</title><rect width="100%" height="100%" rx="8" fill="{BG}"/>{defs}{"".join(o)}{legend}</svg>\n')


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
