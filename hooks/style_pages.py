"""Give every martial style its own rules page, built from docs/rules/styles.md.

styles.md stays the only place the trees are written: the character creator,
play mode, the simulator and the tree diagrams all read it. At build time this
hook cuts it up instead of copying it by hand:

* each "## Style" section that has a "**Form:**" line (or a companion
  art's "**Practice:**") becomes the page
  rules/styles/<slug>.md, shown with overrides/style.html: a coloured band
  with the style's picture, then its Form, its diagram and a card per node;
* on the styles page itself the style table becomes a grid of picture cards,
  and the sections are left out. Each card keeps the old "#<slug>" anchor;
* links written as styles.md#<slug>, on any page, go to the style's own page;
* the pages are added to the navigation under "Martial style trees";
* where-styles-meet.md, the abilities that need two styles, gets the same cards,
  and each style's page lists the ones it's part of;
* every box in a page's tree diagram gets a link laid over it, to that node's
  card. docs/assets/style-tree.js opens the card's text beside the box
  instead; without scripts the link jumps down to the card.

A picture is docs/assets/art/styles/<slug>.svg, and the data-band attribute on
its <svg> is the colour of the page's band. A style without one gets a build
warning (an error with --strict).
"""
import html
import importlib.util
import json
import logging
import os
import re

from markdown.extensions.toc import slugify
from mkdocs.structure.files import File

log = logging.getLogger("mkdocs.hooks.style_pages")

SOURCE = "rules/styles.md"
MEET = "rules/where-styles-meet.md"
FOLDER = "rules/styles/"
ART = "assets/art/styles/"
DEFAULT_BAND = "#5c1a12"
FORM = re.compile(r"^\*\*(?:Form|Practice):\*\*", re.M)
PRACTICE = re.compile(r"^\*\*Practice:\*\*", re.M)
# a companion art's branches have no keystone, and its last one is "Shared:". Pankrash has rings, and one side trip. Twenty Five Purities has eyes.
# Crashing Wave has currents, and one of them has no keystone. Krayu Mat has paths: up, out and down.
# Flying Snow has the arms of a snowflake, Shivering Arrow the two hands of an archer, Diamond Soul the faces of a diamond, and Pattram Sword Hand the limbs of an oak, three of them without a keystone. Empty Palms has the bones of a hand, half of its parts without one
BRANCH = re.compile(r"^\*\*(?:Branch|Shared|Ring|Side trip|Current|Path|Arm|Hand|Limb|Bones|Face|Eye): (.+?)\*\*(?: \((.+?)\))?\.(?:\s*Keystones? \*\*(.+?)\*\*\.| (Keystones at Tier IV|Every ability on this ring is a keystone|Every ability in this eye is a keystone)\.| Both come free\.)?$", re.M)
NODE_HEAD = "| Tier | Node | Type | Needs | Effect |"
MEET_HEAD = "| Tier | Ability | Type | Needs | Effect |"
STYLE_HEAD = "| Style | Kind | Needs | [Armour](#armour-in-a-form) |"
TABLE = re.compile(r"^\|.*(?:\n\|.*)*", re.M)
LINK = re.compile(r"\]\(([^)\s]+)\)")
HERE = re.compile(r"\]\(((?:\.\./|[\w-]+/)*)styles\.md#([\w-]+)\)")

TREE_IMG = re.compile(r'<img alt="[^"]*" class="ktree"[^>]*>')
# Pages that keep the tree beside the text (docs/assets/style-tree.js), and what they call its rows
LONG = 0.3  # width by height: under this a tree is too long to read when all of it fits the window
SWING_NAMES = ("First", "Second", "Third", "Fourth", "Fifth", "Last")
_needed = {}  # style name -> {target id: [the ids of what it needs]}
_layouts = {}  # style name -> {w, h, hotspots: [(target id, label, x, y, w, h)]}
_weapons = {}  # (style name, node name) -> the attack tags in its corner box
_meet = []  # the crossings, from creator_data: {name, tier, text, styles, needs...}
_styles = {}  # slug -> {name, body, kind, lore, lead, band, picture}


def _rows(table):
    return [[c.strip() for c in line.strip().strip("|").split("|")] for line in table.split("\n")[2:]]


def _plain(text):
    return re.sub(r"[*`]", "", re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)).strip()


def _need(ok, name, what):
    if not ok:
        raise ValueError(f"style_pages: {SOURCE} ({name}): can't read {what}")


def _load(docs_dir):
    _styles.clear()
    with open(os.path.join(docs_dir, SOURCE), encoding="utf-8") as fh:
        text = fh.read()
    for part in re.split(r"^## ", text, flags=re.M)[1:]:
        name, _, body = part.partition("\n")
        name, body = name.strip(), body.strip()
        if not FORM.search(body):
            continue
        slug = slugify(name, "-")
        first, lead, rest = body.split("\n\n", 2)
        m = re.match(r"\*(.+?)\.?\* Lore: \[(.+?)\]\((.+?)\)\.$", first)
        _need(m, name, "the '*Kind.* Lore: [...](...)' line")
        _need(not lead.startswith(("**", "!!!", "|", "-")), name, "the opening paragraph")
        style = {"name": name, "kind": m.group(1), "lore": m.group(3), "lead": _plain(lead), "body": rest,
                 "band": DEFAULT_BAND, "picture": None}
        svg = os.path.join(docs_dir, ART, slug + ".svg")
        if os.path.exists(svg):
            style["picture"] = ART + slug + ".svg"
            with open(svg, encoding="utf-8") as fh:
                band = re.search(r'data-band="(#[0-9a-fA-F]{6})"', fh.read())
            if band:
                style["band"] = band.group(1)
        else:
            log.warning("%s has no picture: add docs/%s%s.svg", name, ART, slug)
        _styles[slug] = style


def _sibling(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(os.path.dirname(os.path.abspath(__file__)), name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _load_layouts(docs_dir):
    """Where every box sits in each diagram, from the layout that draws it."""
    _layouts.clear()
    _needed.clear()
    _weapons.clear()
    layouts = _sibling("tree_shapes").layouts
    data = _sibling("creator_data").build(docs_dir)
    _meet[:] = data["meet"]["nodes"]
    for n in _meet:
        if n.get("weapon"):
            _weapons[data["meet"]["name"], n["name"]] = " or ".join(n["weapon"])
    for tree in data["trees"]:
        for n in tree["nodes"] + [tree["capstone"]]:
            if n.get("weapon"):
                _weapons[tree["name"], n["name"]] = " or ".join(n["weapon"])
        _layouts[tree["name"]] = [_spots(lay) for lay in layouts(tree) if lay]
        _needed[tree["name"]] = _paths(tree)


def _paths(tree):
    """Which boxes each box needs, by their ids: the full-screen tree marks them."""
    ids = {n["name"]: _node_id(n["name"]) for n in tree["nodes"]} | {"root": "form-text"}
    cap = tree["capstone"]
    out = {ids[n["name"]]: [ids[o["n"]] for group in n["needs"] for o in group if o["n"] in ids] for n in tree["nodes"]}
    out["capstone-text"] = [ids[o["n"]] for group in cap.get("needs") or [] for o in group if o["n"] in ids] or [ids[n["name"]] for n in tree["nodes"] if cap["keys"] and n.get("keystone")]
    return out


def _spots(lay):
    spots = []
    for key, b in lay["boxes"].items():
        target = {"root": "form-text", "cap": "capstone-text"}.get(key) or _node_id(key)
        x, y, w, h = b["x"], b["y"], b["w"], b["h"]
        if lay.get("shape") == "swings" and key not in ("root", "cap"):  # most of the steel, not only the name on it
            w1, h1 = (max(w, 46), max(h, 46)) if lay["w"] < 500 else (max(w, 126), max(h, 126))
            x, y, w, h = x - (w1 - w) / 2, y - (h1 - h) / 2, w1, h1
        spots.append((target, b["name"], x, y, w, h))
    # upgrades are chips inside their technique's box, so they go on top
    spots += [(_node_id(name), name, c["x"], c["y"], c["w"], c["h"]) for name, c in lay["chips"].items()]
    glow = ""
    if lay.get("shape") == "swings":  # the ways and the pieces themselves, for style-tree.js to light up
        at = lambda key: {"root": "form-text", "cap": "capstone-text"}.get(key) or _node_id(key)
        glow = "".join(f'<path data-from="{at(e["from"])}" data-to="{at(e["to"])}" d="{"" if e.get("flat") else e["d"]}"/>' for e in lay["edges"])
        glow += "".join(f'<path data-for="{at(key)}" d="{wedge[0]}"/>' for key, wedge in lay["wedges"].items())
    return {"w": lay["w"], "h": lay["h"], "min": lay.get("min"), "spots": spots, "glow": glow}


def _node_id(name):
    return "node-" + slugify(name, "-")


def on_config(config, **kwargs):
    _load(config["docs_dir"])
    _load_layouts(config["docs_dir"])
    pages = [{s["name"]: f"{FOLDER}{slug}.md"} for slug, s in _styles.items()]

    def walk(items):
        for i, item in enumerate(items):
            if not isinstance(item, dict):
                continue
            for title, value in item.items():
                if value == SOURCE:
                    items[i] = {title: [{"All styles": SOURCE}, {"Where Styles Meet": MEET}] + pages}
                    return True
                if isinstance(value, list) and walk(value):
                    return True
        return False

    _need(walk(config["nav"]), "mkdocs.yml", "the nav entry for the styles page")
    return config


# ---------------------------------------------------------------- One style's page

def _relink(text, body):
    """Links written for styles.md, rewritten for a page one folder deeper."""
    own = set(re.findall(r"\{[^}\n]*#([\w-]+)[^}\n]*\}", body))

    def sub(m):
        url = m.group(1)
        if url.startswith("#"):
            anchor = url[1:]
            if anchor in _styles:
                return f"]({anchor}.md)"
            return m.group(0) if anchor in own else f"](../styles.md{url})"
        return m.group(0) if re.match(r"[a-z]+:", url) else f"](../{url})"

    return LINK.sub(sub, text)


def _box(style, node):
    """The attack tag an ability needs, for the corner of its card ("" for none)."""
    tag = _weapons.get((style, node))
    if tag == "Blunt":  # it asks for nothing
        return '<span class="kx-need" title="An Unarmed blow with no edge: never Bladed">Blunt</span>'
    return f'<span class="kx-need" title="Needs this kind of attack"><span class="kx-sr">Needs: </span>{tag}</span>' if tag else ""


def _needs_links(needs, names):
    """What an ability needs, each name a link to its card."""
    link = lambda name: f'<a class="kx-node__to" href="#{"form-text" if name == "Form" else _node_id(name)}">{name}</a>'
    own = lambda text: "".join(link(n) if n == "Form" or n in names else n for n in re.split(r"((?<!\bAll) or | \+ )", text))
    return "".join(part if i % 2 else own(part.replace("*", "")) for i, part in enumerate(re.split(r"(\(\[[^\]]*\]\([^)]*\)\))", needs)))  # a link to another style stays


def _cards(table, keystone, style, columns=None, names=()):
    """columns: ability -> [(the column's name, its colour)], for a tree that has them
    names: the abilities to link to where a card says what it needs"""
    out = ['<div class="kx-nodes" markdown>']
    for tier, name, kind, needs, effect in _rows(table) if isinstance(table, str) else table:
        key = f"**{_plain(name)}**" in f"**{keystone}**" or keystone == "IV" and tier == "IV"
        box = _box(style, _plain(name))
        kind = re.sub(r" · (?:Bladed|Unarmed|Bow|Thrown|Smashing|Gun|Blunt)\b(?: (?:or|\+) \w+)*", "", kind)  # it's in the box
        cols = (columns or {}).get(_plain(name), [])
        tones = [tone for _, tone in cols]
        needs = _needs_links(needs, names) if names else needs
        band = f' style="--col:{tones[0]};--col2:{tones[-1]}"' if cols else ""
        col = "".join(f'<span class="kx-node__col" style="--col:{tone}">{word}</span> · ' for word, tone in cols)
        out.append(f'<div class="kx-node{" kx-node--col" if cols else ""}{" kx-node--key" if key else ""}{" kx-node--need" if box else ""}"{band} markdown>\n\n'
                   f'{box + chr(10) + "{ .kx-node__need }" + chr(10) * 2 if box else ""}'
                   f"### {_plain(name)} {{ #{_node_id(_plain(name))} }}\n\n"
                   f'<span class="kx-node__tier"><span class="kx-sr">Tier </span>{tier}</span>'
                   f'{col}{"**Keystone.** " if key else ""}{kind}. Needs {needs}.\n{{ .kx-node__kind }}\n\n'
                   f"{effect}\n\n</div>")
    out.append("</div>")
    return "\n\n".join(out)


def _page(style):
    name, body = style["name"], style["body"]
    diagram = re.search(r'^\?\?\?\+ info "Tree diagram"\n(?:\n| {4}.*\n)+', body, re.M)
    _need(diagram, name, "the tree diagram box")
    heads = list(BRANCH.finditer(body))
    cap = re.search(r"^\*\*Capstone \(", body, re.M)
    _need(heads and cap, name, "the branches and the capstone")
    side = bool(PRACTICE.search(body))
    web = any(h.group(4) for h in heads)  # The Shadow Arts: and Pankrash's rings: every Tier IV ability in a branch that says so is a keystone
    currents = "\n**Current: " in body or "\n**Limb: " in body or "\n**Bones: " in body
    _need(all(bool(h.group(3)) != side for h in heads) or web or currents or name == "Sword Law", name, "a keystone in every branch (or in none, for a companion art)")
    _need(not body[diagram.end():heads[0].start()].strip(), name, "text between the diagram and the first branch")
    picture = re.fullmatch(r'\?\?\?\+ info "Tree diagram"\s+(!\[.*\]\(.*\)\{.*\})\s*', diagram.group(0))
    _need(picture, name, "a tree diagram box that holds only the picture")
    tall = _layouts[name][-1]
    ratio = tall["w"] / tall["h"]
    # the tree stays in view beside the text, whole. The longest ones couldn't be read that small: they slide along with the text
    out = [f'<div class="ktree-side{" ktree-side--long" if ratio < LONG else ""}" style="--ratio:{ratio:.4f}" markdown>', '<div class="kx-hop"></div>',
           '<div class="ktree-side__form" markdown>', "## The practice" if side else "## The Form", body[: diagram.start()].strip(), "</div>",
           '<div class="ktree-side__map" markdown>', "## The tree { .ktree-side__title }", picture.group(1), 'Pick an ability to read it.\n{ .ktree-side__hint }', "</div>",
           '<div class="ktree-side__text" markdown>']
    if name == "Sword Law":
        out += _swings(name, body, heads, cap)
    else:
        names = {_plain(row[1]) for table in TABLE.findall(body[heads[0].start():cap.start()]) if table.startswith(NODE_HEAD) for row in _rows(table)}
        for i, head in enumerate(heads):
            stop = heads[i + 1].start() if i + 1 < len(heads) else cap.start()
            branch, theme, keystone, fours = head.groups()
            text = body[head.end():stop].strip()
            _need(text.count(NODE_HEAD) == 1, name, f"the node table of branch {branch}")
            text = TABLE.sub(lambda m: _cards(m.group(0), "IV" if fours else keystone, name, names=names) if m.group(0).startswith(NODE_HEAD) else m.group(0), text)
            lead = f"*{theme[0].upper()}{theme[1:]}.* " if theme else ""
            out += [f"## {branch}", f"{lead}Keystone{'s' if '** and **' in keystone else ''} **{keystone}**." if keystone else (lead + (f"{fours}." if fours and "ring" in fours else "Both come free." if head.group(0).endswith("Both come free.") else "")).strip(), text]
    out += ["## Capstone", body[cap.start():].strip()] + _crossings(name) + ["</div>", "</div>"]
    return _finish(style, "\n\n".join(out))


def _crossings(name):
    """What this style shares with others, each a link to its card on Where Styles Meet."""
    rows = []
    for n in _meet:
        if name in n["styles"]:
            other = next(s for s in n["styles"] if s != name)
            rows.append(f'- **[{n["name"]}](where-styles-meet.md#{_node_id(n["name"])})** · Tier {"I" * n["tier"]}, with [{other}](#{slugify(other, "-")}). Needs *{_half(n, name)}* here and *{_half(n, other)}* there.')
    return ["## Where this style meets others", "Each needs an ability from both styles, and belongs to neither tree.", "\n".join(rows)] if rows else []


def _half(n, style):
    return "* or *".join(a["n"] for group in n["needs"] for a in group if a["t"] == style)


def _meet_page(markdown):
    """The tables on Where Styles Meet as cards. Each ability it needs links to its card in its own tree."""
    halves = {(a["n"], a["t"]) for n in _meet for group in n["needs"] for a in group if not a.get("trick")}

    def link(m):
        slug = m.group(3)
        names = [f'[{part}](styles/{slug}.md#{_node_id(part)})' if (part, m.group(2)) in halves else part for part in m.group(1).split(" or ")]
        return f'{" or ".join(names)} ([{m.group(2)}](styles/{slug}.md))'

    def cards(m):
        if not m.group(0).startswith(MEET_HEAD):
            return m.group(0)
        rows = _rows(m.group(0))
        for row in rows:
            row[3] = " + ".join(re.sub(r"^(.+?) \(\[(.+?)\]\(styles\.md#([\w-]+)\)\)$", link, half) for half in row[3].split(" + "))
        return _cards(rows, None, "Where Styles Meet")
    return TABLE.sub(cards, markdown)


def _hop(name):
    """The bar over the text: the way to the other styles, and the site's menu where the page folds it away."""
    slugs = list(_styles)
    i = next(i for i, slug in enumerate(slugs) if _styles[slug]["name"] == name)
    title = lambda slug: html.escape(_styles[slug]["name"])
    step = lambda slug, word, d: f'<a class="kx-hop__step" href="../{slug}/" title="{word}: {title(slug)}" aria-label="{word} style: {title(slug)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"/></svg></a>'
    every = "".join(f'<a href="../{slug}/"{" aria-current=" + chr(34) + "page" + chr(34) if slug == slugs[i] else ""}>{title(slug)}</a>' for slug in slugs)
    menu = '<button type="button" class="kx-hop__menu" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu</button>'
    return ('<div class="kx-hop" data-search-exclude>' + menu  # or a search for one style would find every style's page
            + step(slugs[i - 1], "Previous", "M15 5l-7 7 7 7")
            + f'<details class="kx-hop__all"><summary><span class="kx-sr">Change style: </span>{title(slugs[i])}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><nav aria-label="All martial styles">{every}</nav></details>'
            + step(slugs[(i + 1) % len(slugs)], "Next", "M9 5l7 7-7 7") + "</div>")


def _swings(name, body, heads, cap):
    """Sword Law's cards come in the order you climb the tree: swing by swing."""
    shapes, rows, out = _sibling("tree_shapes"), {}, []
    for table in TABLE.findall(body[heads[0].start():cap.start()]):
        rows.update({_plain(row[1]): row for row in _rows(table)})
    tones = dict(zip(shapes.SWING_COLOURS, zip(shapes.SWING_PATHS, shapes.SWING_COLOURS.values())))
    tones["gold"] = ("The Form", shapes.SWING_FORM)
    _need(set(rows) == set(shapes.SWING_NODES), name, "the same abilities as in SWINGS (hooks/tree_shapes.py)")
    for i, swing in enumerate(shapes.SWINGS):
        way = "Start with any of these." if not i else "Both of these open the capstone." if i == 5 else "The swing goes " + ("right." if shapes.SWING_FLOW[i] > 0 else "left.")
        out += [f"## {SWING_NAMES[i]} swing", f"Tier {shapes.ROMAN[shapes.SWING_TIER[i]]}. {way}",
                _cards([rows[key] for key, *_ in swing], "IV", name, {key: [tones[c] for c in tone.split()] for key, _, tone in swing}, set(rows))]
    return out


def _finish(style, text):
    name, body = style["name"], style["body"]
    # ids the diagram's Form and capstone boxes open
    text = re.sub(r"^(\*\*(?:Form|Practice):\*\*.*)$", r"\1\n{ #form-text }", text, count=1, flags=re.M)
    text = re.sub(r"^(\*\*Capstone \(.*)$", r"\1\n{ #capstone-text }", text, count=1, flags=re.M)
    text = re.sub(r"^(\*\*Capstone \(.*?\*\* · [\w +]+) · (?:Bladed|Unarmed|Bow|Thrown|Smashing|Gun|Blunt):", r"\1:", text, count=1, flags=re.M)  # it's in the box
    cap_box = re.search(r"^\*\*Capstone \(.*?:\*\*\s+\*\*(.+?)\*\*", text, re.M)
    if cap_box and _box(name, cap_box.group(1)):
        text = text[:cap_box.start()] + _box(name, cap_box.group(1)) + text[cap_box.start():]
    meta = {"title": name, "template": "style.html", "hide": ["toc"], "description": style["lead"],
            "style": {k: style[k] for k in ("kind", "lead", "band", "picture")}}
    lore = re.sub(r"\.md$", "/", style["lore"].replace("../", "", 1))
    meta["style"]["lore"] = lore
    # JSON is valid YAML, so quotes and colons in the text need no care here
    front = "\n".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in meta.items())
    return f"---\n{front}\n---\n\n" + _relink(text, body) + "\n"


def on_files(files, config, **kwargs):
    for slug, style in _styles.items():
        files.append(File.generated(config, f"{FOLDER}{slug}.md", content=_page(style)))
    return files


# ---------------------------------------------------------------- The styles page, and links to it

def _grid(table):
    out = ['<div class="kx-tiles kx-styles">']
    seen = set()
    for link, kind, needs, armour in _rows(table):
        slug = re.search(r"\(#([\w-]+)\)", link).group(1)
        _need(slug in _styles, slug, "the style this row of the table names")
        seen.add(slug)
        s = _styles[slug]
        pic = (f'<img src="../../{s["picture"]}" alt="" loading="lazy" width="400" height="300">' if s["picture"] else "")
        out.append(f'<a class="kx-tile" id="{slug}" href="{slug}/" style="--band:{s["band"]}">{pic}'
                   f'<div><h3>{html.escape(s["name"])}</h3><p><strong>{html.escape(_plain(kind))}</strong></p>'
                   f"<p>{html.escape(_plain(needs))}</p>" + (f"<p>Armour: {html.escape(armour.lower())}</p>" if armour.isalpha() else "") + "</div></a>")
    _need(seen == set(_styles), ", ".join(set(_styles) - seen), "its row in the style table")
    return "\n".join(out + ["</div>"])


def on_page_markdown(markdown, page, config, files, **kwargs):
    src = page.file.src_uri
    if src == SOURCE:
        parts = re.split(r"^(?=## )", markdown, flags=re.M)
        markdown = "".join(p for p in parts if not FORM.search(p))
        _need(markdown.count(STYLE_HEAD) == 1, "the top of the page", "the style table")
        markdown = TABLE.sub(lambda m: _grid(m.group(0)) if m.group(0).startswith(STYLE_HEAD) else m.group(0), markdown)
        return LINK.sub(lambda m: f"](styles/{m.group(1)[1:]}.md)" if m.group(1)[1:] in _styles and m.group(1)[0] == "#" else m.group(0), markdown)
    if src.startswith(FOLDER):
        # "Edit this page" opens the file the page is cut from
        page.edit_url = files.get_file_from_path(SOURCE).page.edit_url
        return markdown
    if src == MEET:
        markdown = _meet_page(markdown)
    return HERE.sub(lambda m: f"]({m.group(1)}styles/{m.group(2)}.md)" if m.group(2) in _styles else m.group(0), markdown)


def on_page_content(content, page, **kwargs):
    if not page.file.src_uri.startswith(FOLDER):
        return content
    content = content.replace('<div class="kx-hop"></div>', _hop(page.title))  # only now, so glossary_links.py leaves the style's name alone
    lays = _layouts[page.title]
    content, n = TREE_IMG.subn(lambda m: _tree_map(m.group(0), lays, _needed[page.title]), content)
    _need(n == 1, page.title, "the diagram's picture on the built page")
    return content


def _tree_map(img, lays, needed):
    """The diagram with a link over every node. A tree with a shape has a wide and a
    tall picture: look.css shows the wide one where there's room to read it."""
    wide, tall = lays
    fits = "ktree-map--from%d" % (800 if wide["w"] * wide["min"] <= 800 else 1165)
    expand = '<button type="button" class="ktree-expand" title="Open the tree full screen" aria-label="Open the tree full screen" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg></button>'
    return ('<span class="ktree-fit">' + expand + _one_map(img, wide, f" ktree-map--wide {fits}", needed)
            + _one_map(img.replace(".svg", "-tall.svg"), tall, f" ktree-map--tall {fits}", needed) + "</span>")


def _one_map(img, lay, cls="", needed=None):
    w, h = lay["w"], lay["h"]
    needs = lambda target: f'data-needs="{" ".join(needed[target])}" ' if needed and needed.get(target) else ""
    links = "".join(
        f'<a class="ktree-node" href="#{target}" aria-label="{html.escape(label, quote=True)}" {needs(target)}'
        f'style="left:{x / w:.3%};top:{y / h:.3%};width:{bw / w:.3%};height:{bh / h:.3%}"></a>'
        for target, label, x, y, bw, bh in lay["spots"])
    glow = f'<svg class="ktree-glow" viewBox="0 0 {w} {h}" aria-hidden="true">{lay["glow"]}</svg>' if lay["glow"] else ""
    return f'<span class="ktree-map{cls}" style="--w:{w}px;--h:{h}px">{img}{links}{glow}</span>'
