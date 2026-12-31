"""Draw one SVG diagram per tree (docs/rules/tree-diagrams/<slug>.svg), and a tall one
for phones (<slug>-tall.svg), in the shape hooks/tree_shapes.py gives it.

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

_spec = importlib.util.spec_from_file_location("tree_shapes", os.path.join(ROOT, "hooks", "tree_shapes.py"))
tree_shapes = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tree_shapes)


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


def draw(t, L):
    """The tree as a top-down skill tree (see hooks/tree_layout.py)."""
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


def draw_shape(t, L):
    """A tree with a picture of its own (see hooks/tree_shapes.py), with nothing learned."""
    W, H, C = L["w"], L["h"], L["look"]
    small = W < 500
    pills = "".join(
        f'<rect x="{c["x"]:.1f}" y="{c["y"]:.1f}" width="{c["w"]:.1f}" height="{c["h"]:.1f}" rx="{c["pill"] * .6:.1f}" fill="#15100f" fill-opacity="0.94" stroke="#d8b36a" stroke-dasharray="3 2"/>'
        + "".join(f'<text class="pill" x="{c["x"] + c["w"] / 2:.1f}" y="{c["y"] + c["pill"] * (1.2 * i + 1.23):.1f}" text-anchor="middle" font-size="{c["pill"]}" font-weight="700" fill="#f3e6cf">{escape(ln)}</text>' for i, ln in enumerate(c["lines"]))
        for c in L["chips"].values() if c.get("pill"))  # upgrades that sit beside what they improve
    o = [L["art"]]
    for e in L["edges"]:
        col = "none" if L["shape"] == "fire" else GOLD if e["gold"] else C["ln"]  # the flames themselves show the way
        dash = ' stroke-dasharray="5 4"' if e["dotted"] else ""
        o.append(f'<path d="{tree_shapes.compact(e["d"])}" fill="none" stroke="{col}" stroke-width="{1.3 if small else 1.8}" stroke-opacity="{1 if L["shape"] == "slash" else 0.75 if e["gold"] else 0.55}"{dash}/>')
    for _, x, y in L["marks"]:
        o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{4.5 if small else 8}" fill="#2b2318" stroke="#0f1311" stroke-width="2"/>')
    o.append(L["over"])
    for key, (d, fs, lines, fill, *pic) in (L.get("wedges") or {}).items():
        b, halo = L["boxes"][key], ""
        turn = pic.pop() if len(pic) == 3 else 0  # how far its name leans
        if pic and pic[0]:  # the piece is a picture itself: its name is written over it
            o += pic
            halo = f' stroke="#0c0e12" stroke-width="{fs * 0.3:.1f}" stroke-linejoin="round" paint-order="stroke"'
        else:
            o.append(f'<path d="{d}" fill="{fill}" stroke="{"none" if L["shape"] == "fire" and key not in ("root", "cap") else GOLD if b["label"] else C["pl"]}" stroke-width="{(1.2 if small else 2) * (1.4 if b["label"] else 1)}"/>')
            o += pic
        lean = f' transform="rotate({turn} {b["x"] + b["w"] / 2:.1f} {b["y"] + b["h"] / 2:.1f})"' if turn else ""
        top = b["y"] + (b["h"] - fs * 1.16 * len(lines)) / 2 if turn else b["y"] + 1  # a leaning name's box is taller than its lines
        for i, ln in enumerate(lines):
            o.append(f'<text x="{b["x"] + b["w"] / 2:.1f}" y="{top + fs * (1.16 * i + .93):.1f}" text-anchor="middle"{lean} font-size="{fs}" font-weight="700"{halo} fill="{"#1c0f00" if fill.startswith("#fff") else "#fff" if key == "cap" and L["shape"] != "fire" and L["shape"] != "wall" else C["ft"]}">{escape(ln)}</text>')
    if L.get("wedges"):  # the Tiers and the labels go over the pieces
        o += [L["over"], pills]
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
                f'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" role="img">'
                f'<title>{escape(t["name"])} tree</title>{"".join(o)}</svg>\n')
    size = float(C.get("fs", "10.4px")[:-2]) if small else 12
    for key, b in L["boxes"].items():
        big = key in ("root", "cap")
        stroke, sw = (GOLD, 2.5) if b["label"] in ("Keystone", "Capstone") else (C["ac"], 2.5) if key == "root" else (C["pl"], 1.5)
        mid = b["x"] + b["w"] / 2
        dark = L["shape"] == "slash" and (key == "root" or key in L["inside"])  # inside the cut
        ink = C["it"] if dark else C["ft"]
        gold = "#96600a" if L["shape"] == "slash" and not dark else GOLD
        if L["disc"]:
            r = b["w"] / 2
            o.append(f'<circle cx="{mid:.1f}" cy="{b["y"] + r:.1f}" r="{r - 1}" fill="{C["pb"]}" stroke="{stroke}" stroke-width="{sw if L["names"] else 1.5}"/>')
            if not L["names"]:  # too small for a name: its Tier, and the name when it's tapped
                o.append(f'<text x="{mid:.1f}" y="{b["y"] + r + 4:.1f}" text-anchor="middle" font-size="{9.5 if key == "root" else 11}" font-weight="700" fill="{C["ft"]}">{ROMAN[b["tier"]] or "Form"}</text>')
                continue
            y = b["y"] + r - (5.25 if small else 6.5) * len(b["lines"]) + (5 if b["label"] else 0) - 2
        else:
            lean = f' transform="translate({mid:.1f} {b["y"] + b["h"] / 2:.1f}) skewX(-9) translate({-mid:.1f} {-b["y"] - b["h"] / 2:.1f})"' if L["shape"] == "slash" else ' rx="5"'
            o.append(f'<rect x="{b["x"]:.1f}" y="{b["y"]:.1f}" width="{b["w"]}" height="{b["h"]:.1f}"{lean} fill="{C["ib"] if dark else C["pb"]}" stroke="{stroke}" stroke-width="{sw}"/>')
            y = b["y"] + (5 if small else 6) + (10 if b["label"] else 0) - 2
            if L["shape"] in ("flake", "slash"):  # their boxes are as tall as each other, so the words go in the middle
                y = b["y"] + (b["h"] - (12.5 if small else 14) * len(b["lines"]) - (2 * len(b["lines"]) if big else 0)) / 2 + (5 if b["label"] else 0) - 2
        if b["label"]:
            o.append(f'<text x="{mid:.1f}" y="{y:.1f}" text-anchor="middle" font-size="{7.5 if small else 8}" font-weight="700" letter-spacing="0.6" fill="{gold}">{b["label"].upper()}</text>')
        for ln in b["lines"]:
            y += (10.5 if small and L["disc"] else 12.5 if small else 13 if L["disc"] else 14) + (2 if big and not L["disc"] else 0)
            words = escape(ln).replace("★", f'<tspan fill="{gold}">★</tspan>')
            o.append(f'<text x="{mid:.1f}" y="{y:.1f}" text-anchor="middle" font-size="{(size if small else 11.4) if L["disc"] else size + (1.5 if big else 0)}" font-weight="700" fill="{ink}">{words}</text>')
        if b["need"] and not L["disc"]:  # the attack tag it needs, on the box's top right corner
            tw = 5 * len(b["need"]) + 9
            nx, ny = b["x"] + b["w"] - tw - 4, b["y"] - 7
            o.append(f'<rect x="{nx:.1f}" y="{ny:.1f}" width="{tw:.1f}" height="12" rx="3" fill="{NEED}"/>'
                     f'<text x="{nx + tw / 2:.1f}" y="{ny + 8.8:.1f}" text-anchor="middle" font-size="7.2" font-weight="700" letter-spacing="0.3" fill="#fff">{escape(b["need"].upper())}</text>')
    for c in L["chips"].values():
        if c.get("pill"):
            continue
        ink = C["it"] if L.get("inside") and c["host"] in L["inside"] + ["root"] else C["ft"]
        o.append(f'<path d="M{c["x"]:.0f} {c["y"] - 1:.1f} h{c["w"]:.0f}" stroke="{ink}" stroke-opacity="0.3" stroke-dasharray="3 2"/>')
        yy = c["y"] - 1.5
        for ln in c["lines"]:
            yy += 10 if L["shape"] == "slash" and small else 11 if small else 12
            o.append(f'<text x="{c["x"] + c["w"] / 2:.1f}" y="{yy:.1f}" text-anchor="middle" font-size="{7.9 if L["shape"] == "slash" and small else 8.6 if small else 9.4}" fill="{ink}" fill-opacity="0.85">{escape(ln)}</text>')
    o.append(pills)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
            f'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" role="img">'
            f'<title>{escape(t["name"])} tree</title>{"".join(o)}</svg>\n')


def place(docs):
    """Find places for the nodes of any tree that has changed (place.py)."""
    sys.path.insert(0, HERE)
    import place as placing
    return placing.refresh(creator_data.build(docs)["trees"], tree_shapes)


def render(docs):
    """{relative path under docs: svg text} for every tree."""
    out = {}
    for t in creator_data.build(docs)["trees"]:
        wide, tall = tree_shapes.layouts(t)
        name = os.path.join(OUT, slug(t["name"]))
        out[name + ".svg"] = draw_shape(t, wide) if tall else draw(t, wide)
        if tall:
            out[name + "-tall.svg"] = draw_shape(t, tall)
    return out


if __name__ == "__main__":
    docs = os.path.join(ROOT, "docs")
    os.makedirs(os.path.join(docs, OUT), exist_ok=True)
    for name in place(docs):
        print("placed the nodes of", name)
    for rel, svg in render(docs).items():
        with open(os.path.join(docs, rel), "w", encoding="utf-8") as f:
            f.write(svg)
        print(rel)
