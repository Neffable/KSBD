"""Turn plain tables and stat blocks into cards that read well on a phone.

The Markdown keeps its plain shape: the character creator and play mode read
it, and it's easy to edit. At build time this hook turns:

* a relic's table of powers (RELIC_HEAD) into a card per power;
* a foe's stat block, on the compendium pages and in the samples on foes.md,
  into a box with its numbers in a row. foe_blocks.py reads the same lines for
  play mode. A line of numbers it can't read stops the build;
* a table of pages with a picture in its first column (TILE_HEAD, on the Lore
  and Rules front pages) into picture tiles. The pictures are cut by
  tools/crop_art.py;
* any other wide table of words, on every page but the test results and the
  developer resources: on a phone each row stands on its own, with the column's
  name beside each cell ([data-stack] in look.css). Tables of numbers still scroll.
"""
import re

from markdown.extensions.toc import slugify

RELIC_HEAD = "| Tier | Power | Type | Needs | Effect |"
TILE_HEAD = "| Picture | Page | What's in it |"
TABLE = re.compile(r"^\|.*(?:\n\|.*)*", re.M)
FOE_PAGE = "rules/foes.md"
COMPENDIUM = "rules/compendium/"
SAMPLE = re.compile(r"^\*\*(.+?)\*\* \*\((.+?)\)\*\. (Def .+)$", re.M)
BLOCK = re.compile(r"^\*(.+?)\.\* (Def .+)$", re.M)
KIND = re.compile(r"(.*?)\b(mob|standard|elite|Legend)(?:, (\w+))?(?:; (.+))?$")
STAT = re.compile(r"(Def|Guard|To hit|Damage|Armor|threshold|Flame|HP) \(?(\+?\d+)\)?$|(\d+) (bodies)$")
PER_HERO = re.compile(r"HP \(?(\d+) × player characters\)?(?: \((\d+) for four(; at least \d+)?\))?$")
NAMES = {"Def": "Defense", "threshold": "Threshold", "bodies": "Bodies"}
SCROLLS = ("rules/playtest.md", "rules/simulated-playtest.md", "rules/creator.md", "rules/play.md", "app/", "dev/")


def _rows(table):
    return [[c.strip() for c in line.strip().strip("|").split("|")] for line in table.split("\n")[2:]]


def _plain(text):
    return re.sub(r"[*`]", "", re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)).strip()


# ---------------------------------------------------------------- Relics

def _powers(table):
    out = ['<div class="kx-nodes" markdown>']
    for tier, name, kind, needs, effect in _rows(table):
        needs = "" if needs == "—" else f". Needs {needs}"
        out.append(f'<div class="kx-node" markdown>\n\n{name}\n{{ .kx-node__name }}\n\n'
                   f'<span class="kx-node__tier"><span class="kx-sr">Tier </span>{tier}</span>{kind}{needs}.\n{{ .kx-node__kind }}\n\n'
                   f"{effect}\n\n</div>")
    return "\n\n".join(out + ["</div>"])


# ---------------------------------------------------------------- Pages as picture tiles

def _tiles(table):
    out = ['<div class="kx-tiles kx-pages" markdown>']
    for picture, name, text in _rows(table):
        out.append(f'<div class="kx-tile" markdown>\n\n{picture}{{ loading=lazy width=440 height=248 }}\n\n'
                   f"<div markdown>\n\n**{name}**\n{{ .kx-tile__name }}\n\n{text}\n\n</div>\n\n</div>")
    return "\n\n".join(out + ["</div>"])


# ---------------------------------------------------------------- Foes

def _numbers(name, line):
    tiles = []
    for bit in line.rstrip(".").split(", "):
        m, per = STAT.match(bit), PER_HERO.match(bit)
        if per:
            label = "HP per hero" + (f" ({per.group(2)} for four{per.group(3) or ''})" if per.group(2) else "")
            tiles.append((per.group(1), label, " kx-foe__stat--wide"))
        elif m:
            label = m.group(1) or m.group(4)
            tiles.append((m.group(2) or m.group(3), NAMES.get(label, label), ""))
        else:
            raise ValueError(f"rule_cards: can't read '{bit}' in the numbers of {name}")
    return '<div class="kx-foe__stats">' + "".join(
        f'<div class="kx-foe__stat{wide}"><b>{n}</b><span>{label}</span></div>' for n, label, wide in tiles) + "</div>"


def _foe(name, title, head, numbers, body):
    m = KIND.match(head)
    if not m:
        raise ValueError(f"rule_cards: can't read '{head}', the Tier and type of {name}")
    tier, kind, role, template = m.groups()
    what = " · ".join(x for x in (tier.strip(" ,"), f"**{kind}**", role, template) if x)
    return (f'<div class="kx-foe kx-foe--{kind.lower()}" markdown>\n\n<div class="kx-foe__head" markdown>\n\n{title}\n\n{what}\n{{ .kx-foe__kind }}\n\n</div>\n\n'
            f"{_numbers(name, numbers)}\n\n{body.strip()}\n\n</div>\n\n")


def _compendium(markdown):
    parts = re.split(r"^(?=#{2,3} )", markdown, flags=re.M)
    for i, part in enumerate(parts):
        m = BLOCK.search(part) if part.startswith("### ") else None
        if m:
            title = part[: m.start()].strip()
            name = title[4:].split("\n", 1)[0].strip()
            if "\n" in title:
                raise ValueError(f"rule_cards: text between the name of {name} and its numbers")
            parts[i] = _foe(name, title, m.group(1), m.group(2), part[m.end():])
    return "".join(parts)


def _samples(markdown):
    found = list(SAMPLE.finditer(markdown))
    out, at = [], 0
    for i, m in enumerate(found):
        stop = re.compile(r"^#", re.M).search(markdown, m.end())
        end = min(found[i + 1].start() if i + 1 < len(found) else len(markdown), stop.start() if stop else len(markdown))
        title = f"**{m.group(1)}**\n{{ .kx-foe__name #{slugify(m.group(1), '-')} }}"
        out += [markdown[at:m.start()], _foe(m.group(1), title, m.group(2), m.group(3), markdown[m.end():end])]
        at = end
    return "".join(out) + markdown[at:]


def on_page_markdown(markdown, page, **kwargs):
    src = page.file.src_uri

    def table(m):
        text = m.group(0)
        return _powers(text) if text.startswith(RELIC_HEAD) else _tiles(text) if text.startswith(TILE_HEAD) else text

    if src == FOE_PAGE:
        markdown = _samples(markdown)
    elif src.startswith(COMPENDIUM):
        markdown = _compendium(markdown)
    return TABLE.sub(table, markdown) if RELIC_HEAD in markdown or TILE_HEAD in markdown else markdown


# ---------------------------------------------------------------- Wide tables on a phone

HTML_TABLE = re.compile(r"<table>\n<thead>.*?</table>", re.S)
CELL = re.compile(r"<td([^>]*)>(.*?)</td>", re.S)


def _text(cell):
    return re.sub(r"<[^>]+>", "", cell).strip()


def _stack(m):
    table = m.group(0)
    heads = [_text(h) for h in re.findall(r"<th[^>]*>(.*?)</th>", table, re.S)]
    cells = [_text(c) for _, c in CELL.findall(table)]
    n = len(heads)
    if n < 3 or not cells or len(cells) % n:
        return table
    texts = [c for i, c in enumerate(cells) if i % n]
    others = [len(c) for c in texts]
    if n == 3 and sum(others) / (len(others) / 2) < 90:
        return table  # three short columns fit as they are
    if sum(len(c) <= 8 and any(x.isdigit() for x in c) for c in texts) > len(texts) * 0.6:
        return table  # numbers: they're read across, so they scroll
    i = -1

    def cell(c):
        nonlocal i
        i += 1
        if i % n == 0:
            return c.group(0)
        text = _text(c.group(2))
        cls = " class=\"kx-none\"" if text in ("", "—") else " class=\"kx-long\"" if len(text) > 44 else ""
        return f'<td{c.group(1)}{cls} data-label="{heads[i % n]}">{c.group(2)}</td>'

    return CELL.sub(cell, table).replace("<table>", '<table data-stack>', 1)


def on_page_content(content, page, **kwargs):
    if page.file.src_uri.startswith(SCROLLS):
        return content
    return HTML_TABLE.sub(_stack, content)
