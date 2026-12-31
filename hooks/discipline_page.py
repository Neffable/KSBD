"""Give every Discipline its own page, cut from rules/disciplines.md, and lay it out.

disciplines.md keeps its plain shape, because the character creator, play mode
and the simulator read it (hooks/creator_data.py). At build time this hook makes
rules/disciplines/<slug>.md from each "### Discipline" section (shown with
overrides/discipline.html), adds the pages to the navigation by Path, and leaves
a tile for each on the Disciplines page. A tile keeps the old "#<slug>" anchor,
and links written as disciplines.md#<slug>, on any page, go to the page itself.
A tile's crest and colour are the app's (assets/play-icons.js).

It also turns:

* a Path's "**Plays like:**" line into its one-line description and a row of
  number tiles, with the numbers from the Path table in characters.md;
* its "**Name** (when): rule. *note*" line into a box;
* a Discipline's traits, Halo active and Signature into rows: a label that says
  when it works on the left, the name and the text on the right;
* its ability table into a card per ability, coloured by type, with an icon
  (ability_icons.json, drawn into assets/ability-icons.svg by
  tools/play-icons/abilities.js), its Flame cost in the corner, and its talents
  and mastery set apart below.

A line it can't read stops the build.
"""
import hashlib
import html
import importlib.util
import json
import os
import re

from markdown.extensions.toc import slugify
from mkdocs.structure.files import File

SOURCE = "rules/disciplines.md"
FOLDER = "rules/disciplines/"
CRESTS = "assets/play-icons.js"
# the colour behind a Path's tiles and page tops, dark enough for white text
BANDS = {"Iron": "#25324f", "Edge": "#4d1a26", "Breath": "#1d3b2a", "Art": "#36235a"}
ALWAYS, START = "Always on", "From the start"
# Traits with no turn slot after their name that you still have, choose or use,
# so "Always on" would be wrong. A trait with a slot gets START by itself.
FROM_START = {"The Crew", "Challenge", "Your Beast", "Anything Is a Weapon", "Student", "Lineage"}

PLAYS = re.compile(r"^\*\*Plays like:\*\* (.+)\n\n\*\*(.+?)\*\* \((.+?)\): (.+?)(?: \*([^*]+)\*)?$", re.M)
BULLETS = re.compile(r"^- .+(?:\n- .+)*", re.M)
FEATURE = re.compile(r"- \*\*(Core trait|Halo active|Signature), \*(.+?)\*\*\*(?: · ([A-Za-z +]+))?: (.+)$")
RIDER = re.compile(r"- \*\*(Will rider)\*\*: (.+)$")
EXTRA = re.compile(r"- \*(.+?)\*: (.+)$")
# an upgrade, or an action inside a trait, starts a line of its own
SPLIT = re.compile(r" (?=\*Rung \d:\*|\*[^*]+\*(?: \([^)]*\)| · [A-Za-z +]+): )")

ABILITY_HEAD = "| Ability | Type | Effect | Talent A | Talent B | Mastery (rung 4) |"
TABLE = re.compile(rf"^{re.escape(ABILITY_HEAD)}\n\|[-| ]+\|\n((?:\|.*(?:\n|$))+)", re.M)
KIND = re.compile(r"(Active|Passive|Interrupt|Gambit)(?: · ([^()]+?))?(?: \((\d+) Flame\))?(?: \((from rung \d)\))?$")
SPRITE = "assets/ability-icons.svg"

CREDIT = "\n\nAbility icons: game-icons.net (Lorc, Delapouite and others), CC BY 3.0.\n{ .kx-credit }\n"
LINK = re.compile(r"\]\(([^)\s]+)\)")
HERE = re.compile(r"\]\(((?:\.\./|[\w-]+/)*)disciplines\.md#([\w-]+)\)")

_paths = {}
_icons = {}
_tops = {}  # Path -> its line, tiles and mechanic, laid out
_discs = {}  # slug -> {name, path, lead, kind, crest, hue, text}


def _need(ok, what):
    if not ok:
        raise ValueError(f"discipline_page: {SOURCE}: can't read {what}")


def on_config(config, **kwargs):
    spec = importlib.util.spec_from_file_location("creator_data", os.path.join(os.path.dirname(os.path.abspath(__file__)), "creator_data.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    _paths.clear()
    _paths.update({p["name"]: p for p in mod.parse_paths(config["docs_dir"])})
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ability_icons.json"), encoding="utf-8") as fh:
        _icons.update(json.load(fh))
    with open(os.path.join(config["docs_dir"], SPRITE), "rb") as fh:
        _icons["version"] = hashlib.md5(fh.read()).hexdigest()[:8]
    _load(config["docs_dir"])
    groups = {}
    for slug, d in _discs.items():
        groups.setdefault(d["path"], []).append({d["name"]: f"{FOLDER}{slug}.md"})

    def walk(items):
        for i, item in enumerate(items):
            for title, value in item.items() if isinstance(item, dict) else ():
                if value == SOURCE:
                    items[i] = {title: [{"All Disciplines": SOURCE}] + [{k: v} for k, v in groups.items()]}
                    return True
                if isinstance(value, list) and walk(value):
                    return True
        return False

    _need(walk(config["nav"]), "the nav entry for the Disciplines page in mkdocs.yml")
    return config


def _load(docs_dir):
    """Cut the page up: each Path's top, and each Discipline laid out."""
    _discs.clear()
    _tops.clear()
    with open(os.path.join(docs_dir, SOURCE), encoding="utf-8") as fh:
        text = fh.read()
    with open(os.path.join(docs_dir, CRESTS), encoding="utf-8") as fh:
        js = fh.read()
    icons, seen = json.loads(js[js.index("= {") + 2:js.rindex("}") + 1]), set()
    for part in re.split(r"^(?=## )", text, flags=re.M):
        path = _paths.get(part[3:].split("\n", 1)[0].strip())
        if not path:
            continue
        top, *discs = re.split(r"^(?=### )", part, flags=re.M)
        m = PLAYS.search(top)
        _need(m, f"the 'Plays like' line and the mechanic of {path['name']}")
        _tops[path["name"]] = _path_top(path)(m)
        for section in discs:
            name, lead, body = re.match(r"### (.+)\n\n(.+)\n\n((?:.|\n)+)", section).groups()
            name = name.strip()
            _need(name in icons["disc"] and name in icons["hue"], f"the crest and colour of {name} in {CRESTS}")
            kind = re.match(r"\*(.+?)\.?\* ", lead)
            _discs[slugify(name, "-")] = {
                "name": name, "path": path["name"], "kind": kind.group(1) if kind else "", "lead": _plain(lead[kind.end():] if kind else lead),
                "hue": icons["hue"][name], "crest": f'<svg viewBox="0 0 512 512" aria-hidden="true">{icons["body"][icons["disc"][name]]}</svg>',
                "text": _discipline(name, body, seen)}
    _need(set(_tops) == set(_paths), "a section for every Path")
    _need(FROM_START <= seen, f"{', '.join(sorted(FROM_START - seen))} (named in FROM_START)")


def _plain(text):
    return re.sub(r"[*`]", "", re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)).strip()


def _page(d):
    path = d["path"]
    text = (f"## Core parts\n\n{d['text'][0]}\n\n"
            f"## The {path} Path\n\nThe numbers you start with, before Attributes, Tier and gear, and the **Path mechanic**. All four {path} Disciplines share them.\n\n{_tops[path]}\n\n"
            f"## Abilities\n\nChoose two at Tier I and more as you climb ([how a Discipline works](#how-a-discipline-works)).\n\n{d['text'][1]}")

    def sub(m):  # links written for disciplines.md, one folder up
        url = m.group(1)
        if url.startswith("#"):
            return f"]({url[1:]}.md)" if url[1:] in _discs else f"](../disciplines.md{url})"
        return m.group(0) if re.match(r"[a-z]+:", url) else f"](../{url})"

    meta = {"title": d["name"], "template": "discipline.html", "hide": ["toc"], "description": d["lead"],
            "disc": {"kind": f"{path} Path" + (f" · {d['kind']}" if d["kind"] else ""), "lead": d["lead"], "band": BANDS[path], "hue": d["hue"], "crest": d["crest"]}}
    # JSON is valid YAML, so quotes and colons in the text need no care here
    front = "\n".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in meta.items())
    return f"---\n{front}\n---\n\n" + LINK.sub(sub, text) + CREDIT


def on_files(files, config, **kwargs):
    for slug, d in _discs.items():
        files.append(File.generated(config, f"{FOLDER}{slug}.md", content=_page(d)))
    return files


def _grid(path):
    tiles = "\n".join(
        f'<a class="kx-tile kx-disc" id="{slug}" href="{slug}/" style="--band:{BANDS[path]};--hue:{d["hue"]}"><span class="kx-disc__crest">{d["crest"]}</span>'
        f'<div><strong class="kx-tile__name">{html.escape(d["name"])}</strong><p>{html.escape(d["lead"])}</p></div></a>'
        for slug, d in _discs.items() if d["path"] == path)
    return f'<div class="kx-tiles kx-discs">\n{tiles}\n</div>'


def _tile(number, label, rank=""):
    rank = f' <span class="kx-stat__rank">({rank})</span>' if rank else ""
    return f'<div class="kx-stat"><b>{number}</b><span>{label}{rank}</span></div>'


def _rank(path, key):
    """"highest" or "lowest" among the Paths, when no other Path shares the number."""
    values = [p[key] for p in _paths.values()]
    if values.count(path[key]) > 1:
        return ""
    return {max(values): "highest", min(values): "lowest"}.get(path[key], "")


def _tiles(path):
    out = [_tile(path["defense"], "Defense", _rank(path, "defense")), _tile(path["hp"], "HP", _rank(path, "hp"))]
    if path["armor"]:
        out.append(_tile(path["armor"], "Armor"))
    if path["edge"]:
        out.append(_tile(f'+{path["edge"]}', "Damage"))
    if path["guard"]:
        out.append(_tile(f'+{path["guard"]}', "Guard"))
    die = re.match(r"a (d\d+) die", path["mechanicText"])
    if die:
        out.append(_tile(die.group(1), "Will die"))
    return '<div class="kx-stats">' + "".join(out) + "</div>"


def _path_top(path):
    def sub(m):
        plays, name, when, rule, note = m.groups()
        note = f"\n\n{note}\n{{ .kx-mech__note }}" if note else ""
        return (f"{plays}\n{{ .kx-oneline }}\n\n{_tiles(path)}\n\n"
                f'<div class="kx-mech" markdown>\n\n**{name}** · {when}\n{{ .kx-mech__name }}\n\n{rule}{note}\n\n</div>')
    return sub


def _row(line, seen):
    m = FEATURE.match(line)
    if m:
        kind, name, slot, text = m.groups()
        if kind == "Core trait":
            label = START if slot or name in FROM_START else ALWAYS
        else:
            label = "While Halo is active" if kind == "Halo active" else kind
        label += f" · {slot}" if slot else ""
    elif RIDER.match(line):
        (label, text), name = RIDER.match(line).groups(), ""
    else:
        m = EXTRA.match(line)
        _need(m, f"the line '{line[:60]}'")
        name, text = m.groups()
        label = START if name in FROM_START else ALWAYS
    seen.add(name)
    text = SPLIT.sub("\n\n", text[0].upper() + text[1:])
    name = f"**{name}**\n{{ .kx-part__name }}\n\n" if name else ""
    return (f'<div class="kx-part" markdown>\n\n{label}\n{{ .kx-part__when }}\n\n'
            f'<div class="kx-part__what" markdown>\n\n{name}{text}\n\n</div>\n\n</div>')


def _icon(name):
    return f'<svg viewBox="0 0 512 512" aria-hidden="true"><use href="../../../{SPRITE}?v={_icons["version"]}#{name}"></use></svg>'


def _card(row):
    cells = [c.strip() for c in row.strip().strip("|").split("|")]
    _need(len(cells) == 6, f"the ability row '{row[:60]}'")
    name, kind, effect, *upgrades = cells
    name = name.strip("*")
    m = KIND.match(kind)
    _need(m, f"the type of {name}")
    typ, slot, cost, rung = m.groups()
    line = f"<b>{typ}</b>" + (f" <span>{html.escape(slot)}</span>" if slot else "") + (f' <i>{rung}</i>' if rung else "")
    price = f'<div class="kx-abil__cost" title="Costs {cost} Flame">{_icon("flame")}<b><span class="kx-sr">Costs </span>{cost}<span class="kx-sr"> Flame</span></b></div>' if cost else ""
    icon = _icons["abilities"].get(name) or _icons["types"][typ]
    ups = "\n\n".join(
        f'<div class="kx-up{" kx-up--mastery" if label == "Mastery" else ""}" markdown>\n\n{label}\n{{ .kx-up__name }}\n\n{text}\n\n</div>'
        for label, text in zip(("Talent A", "Talent B", "Mastery"), upgrades))
    return (f'<div class="kx-abil kx-abil--{typ.lower()}" id="ability-{slugify(name, "-")}" markdown>\n\n'
            f'<div class="kx-abil__head"><span class="kx-abil__icon">{_icon(icon)}</span>'
            f'<div><p class="kx-abil__name">{html.escape(name)}</p><p class="kx-abil__kind">{line}</p></div>{price}</div>\n\n'
            f'<div class="kx-abil__text" markdown>\n\n{effect}\n\n</div>\n\n'
            f'<div class="kx-abil__ups" markdown>\n\n{ups}\n\n</div>\n\n</div>')


def _cards(table):
    cards = "\n\n".join(_card(row) for row in table.group(1).strip().split("\n"))
    return f'<div class="kx-abils" markdown>\n\n{cards}\n\n</div>\n'


def _discipline(title, section, seen):
    """(its core parts, its ability cards)"""
    m = BULLETS.search(section)
    _need(m and all(f"**{k}, " in m.group(0) for k in ("Core trait", "Halo active", "Signature")), f"the traits of {title}")
    rows = "\n\n".join(_row(line, seen) for line in m.group(0).split("\n"))
    after, n = TABLE.subn(_cards, section[m.end():])
    _need(n == 1, f"the ability table of {title}")
    return section[:m.start()] + f'<div class="kx-parts" markdown>\n\n{rows}\n\n</div>', after.strip()


def on_page_markdown(markdown, page, files, **kwargs):
    src = page.file.src_uri
    if src.startswith(FOLDER):
        # "Edit this page" opens the file the page is cut from
        page.edit_url = files.get_file_from_path(SOURCE).page.edit_url
        return markdown
    if src != SOURCE:
        return HERE.sub(lambda m: f"]({m.group(1)}disciplines/{m.group(2)}.md)" if m.group(2) in _discs else m.group(0), markdown)
    parts = re.split(r"^(?=## )", markdown, flags=re.M)
    for i, part in enumerate(parts):
        name = part[3:].split("\n", 1)[0].strip()
        if name in _tops:
            top = re.split(r"^(?=### )", part, maxsplit=1, flags=re.M)[0]
            parts[i] = PLAYS.sub(lambda m: f"{_tops[name]}\n\n{_grid(name)}", top)
    return "".join(parts) + CREDIT.replace("Ability icons", "Crests")
