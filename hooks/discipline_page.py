"""Lay out the top of every Path and Discipline on rules/disciplines.md.

disciplines.md keeps its plain shape, because the character creator, play mode
and the simulator read it (hooks/creator_data.py). At build time this hook
turns, on that page only:

* a Path's "**Plays like:**" line into its one-line description and a row of
  number tiles, with the numbers from the Path table in characters.md;
* its "**Name** (when): rule. *note*" line into a box;
* a Discipline's traits, Halo active and Signature into rows: a label that says
  when it works on the left, the name and the text on the right.

A line it can't read stops the build.
"""
import importlib.util
import os
import re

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

_paths = {}


def _need(ok, what):
    if not ok:
        raise ValueError(f"discipline_page: {SOURCE}: can't read {what}")


def on_config(config, **kwargs):
    spec = importlib.util.spec_from_file_location("creator_data", os.path.join(os.path.dirname(os.path.abspath(__file__)), "creator_data.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    _paths.clear()
    _paths.update({p["name"]: p for p in mod.parse_paths(config["docs_dir"])})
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


def _discipline(section, seen):
    title = section.split("\n", 1)[0]
    m = BULLETS.search(section)
    _need(m and all(f"**{k}, " in m.group(0) for k in ("Core trait", "Halo active", "Signature")), f"the traits of {title}")
    rows = "\n\n".join(_row(line, seen) for line in m.group(0).split("\n"))
    return section[:m.start()] + f'<div class="kx-parts" markdown>\n\n{rows}\n\n</div>' + section[m.end():]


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
    return "".join(parts)
