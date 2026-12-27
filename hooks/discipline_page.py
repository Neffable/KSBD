"""Lay out the top of every Path and Discipline on rules/disciplines.md.

disciplines.md keeps its plain shape, because the character creator, play mode
and the simulator read it (hooks/creator_data.py). At build time this hook
turns, on that page only:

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

SOURCE = "rules/disciplines.md"
ALWAYS, START = "Always on", "From the start"
# Traits with no turn slot after their name that you still have, choose or use,
# so "Always on" would be wrong. A trait with a slot gets START by itself.
FROM_START = {"The Crew", "Challenge", "Your Beast", "Kindle", "Anything Is a Weapon", "Student", "Lineage"}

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

_paths = {}
_icons = {}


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
        _icons["url"] = f"../../{SPRITE}?v={hashlib.md5(fh.read()).hexdigest()[:8]}"
    return config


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
    return f'<svg viewBox="0 0 512 512" aria-hidden="true"><use href="{_icons["url"]}#{name}"></use></svg>'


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


def _discipline(section, seen):
    title = section.split("\n", 1)[0]
    m = BULLETS.search(section)
    _need(m and all(f"**{k}, " in m.group(0) for k in ("Core trait", "Halo active", "Signature")), f"the traits of {title}")
    rows = "\n\n".join(_row(line, seen) for line in m.group(0).split("\n"))
    after, n = TABLE.subn(_cards, section[m.end():])
    _need(n == 1, f"the ability table of {title}")
    return section[:m.start()] + f'<div class="kx-parts" markdown>\n\n{rows}\n\n</div>' + after


def on_page_markdown(markdown, page, **kwargs):
    if page.file.src_uri != SOURCE:
        return markdown
    parts, seen, done = re.split(r"^(?=## )", markdown, flags=re.M), set(), set()
    for i, part in enumerate(parts):
        path = _paths.get(part[3:].split("\n", 1)[0].strip())
        if not path:
            continue
        top, *discs = re.split(r"^(?=### )", part, flags=re.M)
        top, n = PLAYS.subn(_path_top(path), top)
        _need(n == 1, f"the 'Plays like' line and the mechanic of {path['name']}")
        parts[i] = top + "".join(_discipline(d, seen) for d in discs)
        done.add(path["name"])
    _need(done == set(_paths), "a section for every Path")
    _need(FROM_START <= seen, f"{', '.join(sorted(FROM_START - seen))} (named in FROM_START)")
    credit = "\n\nAbility icons: game-icons.net (Lorc, Delapouite and others), CC BY 3.0.\n{ .kx-credit }\n"
    return "".join(parts) + credit
