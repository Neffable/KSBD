"""Skill-tree layout shared by the rules-page diagrams and the character creator.

Not a MkDocs hook: tools/tree-diagrams/make.py and hooks/creator_data.py load it.

The Form sits at the top and the capstone at the bottom. Nodes fall in rows by
Tier (a node that needs another node of its own Tier goes in a second row of
that Tier), each branch keeps to its own column, and every prerequisite is a
line from the bottom of one node to the top of the next. Upgrades that only
need the technique they improve ride inside that node as small chips, so the
tree shows techniques, not every add-on. A chip sits in its technique's row, so
it says its own Tier after its name: "+ Two Steps · II".

A companion art has no keystones: its shared branch stands in the middle, under
the others, and its capstone hangs from the nodes it names.

layout(tree) returns plain numbers (pixels) so the SVG and the creator draw
the same picture:

    {"w", "h",
     "boxes": {key: {x, y, w, h, kind, name, lines, cls, tier, branch, cross, chips, need}},
     "chips": {name: {x, y, w, h, host, lines}},
     "edges": [{"from", "to", "dotted", "gold", "d"}],   # d: SVG path data
     "rows": [{"tier", "y", "h"}], "heads": [{"name", "theme", "x", "y"}]}

Keys are node names, plus "root" and "cap".
"""
import textwrap

NODE_W = 128          # box width
NAME_CH = 16          # characters per line of a node name
ROMAN = ["", "I", "II", "III", "IV", "V"]
CHIP_CH = 21          # characters per line of an upgrade chip
X_GAP = 12            # between boxes in one branch
BRANCH_GAP = 30       # between branches
MAX_PER_ROW = 2       # boxes of one branch side by side; more wrap to a second row
ROW_GAP = 34          # between rows (room for the curves)
TIER_GAP = 22         # extra space where a new Tier starts
LEFT = 34             # room for the Tier numerals
PAD = 14
HEAD_H = 44           # branch name row, with room for a first node's corner box
DUMMY_W = 6           # a line passing through a row takes this much room


def _wrap(text, n):
    return textwrap.wrap(text, n) or [text]


def _chip_h(lines):
    return 6 + 11 * len(lines)


def layout(t):
    side = t.get("kind") == "companion"
    branches = [b for b in t["branches"] if not b.get("shared")]
    nb = len(branches)
    mid_branch = (nb - 1) / 2
    nodes = [dict(n, branch=nb // 2) if t["branches"][n["branch"]].get("shared") else n for n in t["nodes"]]
    by = {n["name"]: n for n in nodes}

    # --- upgrades that ride inside their technique ---------------------------
    def base_of(n):
        u = n.get("upgrades")
        return "root" if u == "root" else u

    host = {}

    def find_host(name):
        if name == "root":
            return "root"
        if name in host:
            return host[name]
        return name

    attached = []
    for n in nodes:
        if n["type"] != "Upgrade":
            continue
        needs = [a for g in n["needs"] for a in g]
        b = base_of(n)
        if len(n["needs"]) == 1 and len(needs) == 1 and not needs[0]["t"] and needs[0]["n"] == b:
            attached.append(n["name"])
    # resolve chains (an upgrade of an attached upgrade rides in the same box)
    for name in attached:
        b = base_of(by[name])
        seen = set()
        while b in attached and b not in seen:
            seen.add(b)
            b = base_of(by[b])
        host[name] = b
    chips_of = {}
    for name in attached:
        chips_of.setdefault(host[name], []).append(name)

    real = [n for n in nodes if n["name"] not in host]

    # --- rows: Tier, then depth inside the Tier ------------------------------
    sub = {}

    def in_tree_deps(n):
        out = []
        for g in n["needs"]:
            for a in g:
                if not a["t"]:
                    out.append(find_host(a["n"]))
        return out

    for n in real:
        sub[n["name"]] = 0
    order = {n["name"]: i for i, n in enumerate(real)}
    while True:
        changed = True
        while changed:
            changed = False
            for n in real:
                for d in in_tree_deps(n):
                    if d != "root" and d in by and by[d]["tier"] == n["tier"] and sub[n["name"]] <= sub[d]:
                        sub[n["name"]] = sub[d] + 1
                        changed = True
        # keep each branch's rows narrow: extra boxes wrap to the next row
        moved = False
        cells = {}
        for n in real:
            cells.setdefault((n["tier"], sub[n["name"]], n["branch"]), []).append(n["name"])
        for k in sorted(cells):
            names = cells[k]
            if len(names) > MAX_PER_ROW:
                # the ones with the most dependants stay; the rest drop a row
                deps_count = {m: sum(1 for x in real if m in in_tree_deps(x)) for m in names}
                keep = sorted(names, key=lambda m: (-deps_count[m], order[m]))[:MAX_PER_ROW]
                for m in names:
                    if m not in keep:
                        sub[m] += 1
                moved = True
                break
        if not moved:
            break
    keys = sorted({(n["tier"], sub[n["name"]]) for n in real})
    layer_of_key = {k: i + 1 for i, k in enumerate(keys)}
    nlayers = len(keys) + 2  # root row, the rows, the capstone row
    layer = {"root": 0, "cap": nlayers - 1}
    for n in real:
        layer[n["name"]] = layer_of_key[(n["tier"], sub[n["name"]])]
    layer_tier = [0] + [k[0] for k in keys] + [5]

    # --- boxes ----------------------------------------------------------------
    boxes = {}

    def make_box(key, name, kind, cls, tier, branch, cross=None):
        lines = _wrap(name, NAME_CH)
        cross = cross or []
        cross_lines = [ln for c in cross for ln in _wrap(c, 26)]
        chips = []
        for c in chips_of.get(key, []):
            # no-break spaces: the Tier never stands on a line of its own
            chips.append({"name": c, "lines": _wrap("+ %s\u00a0·\u00a0%s" % (c, ROMAN[by[c]["tier"]]), CHIP_CH)})
        h = 10 + 11 + 14 * len(lines) + (10 * len(cross_lines) + 3 if cross_lines else 0)
        h += sum(_chip_h(c["lines"]) + 4 for c in chips) + (2 if chips else 0) + 6
        boxes[key] = {"name": name, "kind": kind, "cls": cls, "tier": tier, "branch": branch,
                      "lines": lines, "cross": cross_lines, "chipList": chips, "w": NODE_W, "h": h}

    make_box("root", t["form"]["name"], "Practice · " + t["form"]["slot"] if side else "Form", "root", 0, mid_branch)
    for n in real:
        kind = n["type"]
        if n["type"] == "Upgrade" and n.get("upgrades"):
            kind = "Upgrade of " + (t["form"]["name"] if n["upgrades"] == "root" else n["upgrades"])
        if n["type"] == "Active" and n.get("slot"):
            kind += " · " + n["slot"]  # its turn slot (combat.md#turn-slots)
        if n.get("cost"):
            kind += " · %s%s Flame" % (n["cost"], "+" if n.get("costPlus") else "")
        cls = "key" if n.get("keystone") else "stance" if n["type"] == "Stance" else "upgrade" if n["type"] == "Upgrade" else ""
        if n.get("keystone"):
            kind = "Keystone · " + kind
        cross = ["needs %s (%s)" % ("Form" if a["n"] == "root" else a["n"], a["t"].split(":")[0]) for g in n["needs"] for a in g if a["t"]]
        make_box(n["name"], n["name"], kind, cls, n["tier"], n["branch"], cross)
        boxes[n["name"]]["need"] = " or ".join(n.get("weapon") or [])  # attack tag (equipment.md#attack-tags), in the corner
    named = side or t["capstone"].get("needs") and not t.get("wings")
    keysn = t["capstone"].get("keys", 2)
    make_box("cap", t["capstone"]["name"], "Capstone" if named else "Capstone · %d keystones" % keysn, "cap", 5, mid_branch)
    boxes["cap"]["need"] = " or ".join(t["capstone"].get("weapon") or [])

    # --- edges ----------------------------------------------------------------
    edge_set = {}
    for n in real:
        for g in n["needs"]:
            for a in g:
                if a["t"]:
                    continue
                s = find_host(a["n"])
                if s == n["name"]:
                    continue
                k = (s, n["name"])
                dotted = len(g) > 1
                edge_set[k] = edge_set.get(k, True) and dotted
    edges = [{"from": s, "to": d, "dotted": dot, "gold": False} for (s, d), dot in edge_set.items()]
    for last in [a["n"] for g in t["capstone"]["needs"] for a in g] if named else [n["name"] for n in nodes if n.get("keystone")]:
        edges.append({"from": find_host(last), "to": "cap", "dotted": False, "gold": True})

    # --- items per row, with a pass-through point for long lines --------------
    rows = [[] for _ in range(nlayers)]
    item_branch = {}
    order_hint = {}
    for i, key in enumerate(["root"] + [n["name"] for n in real] + ["cap"]):
        rows[layer[key]].append(key)
        item_branch[key] = boxes[key]["branch"]
        order_hint[key] = i
    chains = []
    for e in edges:
        a, b = layer[e["from"]], layer[e["to"]]
        chain = [e["from"]]
        for L in range(a + 1, b):
            dk = ("~", e["from"], e["to"], L)
            rows[L].append(dk)
            item_branch[dk] = boxes[e["to"]]["branch"] if e["to"] != "cap" else boxes[e["from"]]["branch"]
            order_hint[dk] = order_hint[e["from"]]
            chain.append(dk)
        chain.append(e["to"])
        chains.append(chain)
    up = {}
    down = {}
    for ch in chains:
        for p, q in zip(ch, ch[1:]):
            down.setdefault(p, []).append(q)
            up.setdefault(q, []).append(p)

    def width(k):
        return DUMMY_W if isinstance(k, tuple) else boxes[k]["w"]

    # order inside each row: branch first, then the average place of neighbours
    pos = {}
    for r in rows:
        r.sort(key=lambda k: (item_branch[k], order_hint[k]))
        for i, k in enumerate(r):
            pos[k] = i
    for _ in range(6):
        for L in list(range(1, nlayers)) + list(range(nlayers - 2, -1, -1)):
            r = rows[L]
            nb_of = up if _ % 2 == 0 else down

            def bary(k):
                ns = nb_of.get(k, [])
                return sum(pos[x] for x in ns) / len(ns) if ns else pos[k]
            r.sort(key=lambda k: (item_branch[k], bary(k), order_hint[k]))
            for i, k in enumerate(r):
                pos[k] = i

    # --- x: each branch gets a column as wide as its widest row ---------------
    def gap(a, b):
        if isinstance(a, tuple) or isinstance(b, tuple):
            return 6
        return X_GAP

    bw = [NODE_W] * nb
    for r in rows:
        for bi in range(nb):
            its = [k for k in r if item_branch[k] == bi]
            if its:
                w = sum(width(k) for k in its) + sum(gap(p, q) for p, q in zip(its, its[1:]))
                bw[bi] = max(bw[bi], w)
    left = [LEFT + PAD]
    for bi in range(1, nb):
        left.append(left[-1] + bw[bi - 1] + BRANCH_GAP)
    total_w = left[-1] + bw[-1] + PAD
    lo = {}
    hi = {}
    for k in item_branch:
        b = item_branch[k]
        if b == mid_branch and k in ("root", "cap"):
            lo[k], hi[k] = LEFT + PAD, total_w - PAD
        else:
            bi = int(b)
            lo[k], hi[k] = left[bi], left[bi] + bw[bi]
    cx = {}
    for r in rows:
        x = None
        prev_b = None
        for k in r:
            b = item_branch[k]
            if prev_b != b:
                its = [q for q in r if item_branch[q] == b]
                w = sum(width(q) for q in its) + sum(gap(p, q) for p, q in zip(its, its[1:]))
                x = (lo[k] + hi[k]) / 2 - w / 2
            elif x is None:
                x = lo[k]
            cx[k] = x + width(k) / 2
            x += width(k)
            nxt = r[r.index(k) + 1] if r.index(k) + 1 < len(r) else None
            if nxt is not None:
                x += gap(k, nxt)
            prev_b = b

    def place(r, want):
        # keep order and gaps, stay in the branch column, move as little as possible
        n = len(r)
        a = [0.0] * n
        for i, k in enumerate(r):
            lo_i = lo[k] + width(k) / 2
            a[i] = max(want[k], lo_i)
            if i:
                a[i] = max(a[i], a[i - 1] + width(r[i - 1]) / 2 + gap(r[i - 1], k) + width(k) / 2)
        for i in range(n - 1, -1, -1):
            k = r[i]
            hi_i = hi[k] - width(k) / 2
            a[i] = min(a[i], hi_i)
            if i < n - 1:
                a[i] = min(a[i], a[i + 1] - width(r[i + 1]) / 2 - gap(k, r[i + 1]) - width(k) / 2)
        for i, k in enumerate(r):
            cx[k] = a[i]

    for it in range(10):
        seq = list(range(1, nlayers)) if it % 2 == 0 else list(range(nlayers - 2, -1, -1))
        for L in seq:
            r = rows[L]
            want = {}
            for k in r:
                ns = (up if it % 2 == 0 else down).get(k, [])
                same = [x for x in ns if item_branch[x] == item_branch[k] or k in ("root", "cap") or x in ("root", "cap")]
                use = same or ns
                want[k] = sum(cx[x] for x in use) / len(use) if use else cx[k]
                if k in ("root", "cap"):
                    want[k] = (LEFT + PAD + total_w - PAD) / 2
            place(r, want)

    # --- y ----------------------------------------------------------------------
    y = PAD
    row_y, row_h = [], []
    tier_rows = []
    for L in range(nlayers):
        if L == 1:
            y += HEAD_H
        if L >= 1 and layer_tier[L] != layer_tier[L - 1] and L > 1:
            y += TIER_GAP
        h = max([boxes[k]["h"] for k in rows[L] if not isinstance(k, tuple)] or [0])
        row_y.append(y)
        row_h.append(h)
        y += h + ROW_GAP
    total_h = y - ROW_GAP + PAD + 22
    for L in range(nlayers):
        for k in rows[L]:
            if not isinstance(k, tuple):
                b = boxes[k]
                b["x"] = round(cx[k] - b["w"] / 2, 1)
                b["y"] = row_y[L]
    for T in range(1, 5):
        Ls = [L for L in range(nlayers) if layer_tier[L] == T]
        if Ls:
            tier_rows.append({"tier": T, "y": row_y[Ls[0]], "h": row_y[Ls[-1]] + row_h[Ls[-1]] - row_y[Ls[0]]})

    # chips inside their boxes
    chips = {}
    for key, b in boxes.items():
        cy = b["y"] + 10 + 11 + 14 * len(b["lines"]) + (10 * len(b["cross"]) + 3 if b["cross"] else 0) + 2
        for c in b.pop("chipList"):
            h = _chip_h(c["lines"])
            chips[c["name"]] = {"x": b["x"] + 6, "y": cy, "w": b["w"] - 12, "h": h, "host": key, "lines": c["lines"]}
            cy += h + 4
        b["chips"] = [c for c in chips_of.get(key, [])]

    # --- paths --------------------------------------------------------------------
    outs, ins = {}, {}
    for e in edges:
        outs.setdefault(e["from"], []).append(e)
        ins.setdefault(e["to"], []).append(e)

    def spread(lst, key_x, b):
        lst.sort(key=key_x)
        n = len(lst)
        span = min(b["w"] - 30, 14 * (n - 1))
        return {id(e): (b["x"] + b["w"] / 2 - span / 2 + (span / (n - 1) * i if n > 1 else 0)) for i, e in enumerate(lst)}

    sx, tx = {}, {}
    for k, lst in outs.items():
        sx.update(spread(lst, lambda e: cx[e["to"]], boxes[k]))
    for k, lst in ins.items():
        tx.update(spread(lst, lambda e: cx[e["from"]], boxes[k]))

    out_edges = []
    for e, ch in zip(edges, chains):
        s, d = boxes[e["from"]], boxes[e["to"]]
        pts = [(sx[id(e)], s["y"] + s["h"])]
        for dk in ch[1:-1]:
            L = dk[3]
            pts.append((cx[dk], row_y[L]))
            pts.append((cx[dk], row_y[L] + row_h[L]))
        pts.append((tx[id(e)], d["y"]))
        dstr = "M%.1f,%.1f" % pts[0]
        for i in range(1, len(pts)):
            (x1, y1), (x2, y2) = pts[i - 1], pts[i]
            if i % 2 == 1:  # gap between rows: a smooth S-bend
                ym = (y1 + y2) / 2
                dstr += " C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (x1, ym, x2, ym, x2, y2)
            else:           # passing straight down through a row
                dstr += " L%.1f,%.1f" % (x2, y2)
        out_edges.append({"from": e["from"], "to": e["to"], "dotted": e["dotted"], "gold": e["gold"], "d": dstr})

    heads = []
    for bi, br in enumerate(branches):
        heads.append({"name": br["name"], "theme": br.get("theme", ""), "x": left[bi] + bw[bi] / 2, "y": row_y[1] - HEAD_H + 4})

    return {"w": round(total_w), "h": round(total_h), "boxes": boxes, "chips": chips, "edges": out_edges,
            "rows": tier_rows, "heads": heads}
