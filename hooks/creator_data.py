"""Feed the character creator (rules/creator.md) with data read from the rules pages.

The creator is a script that runs in the browser. Everything it offers
(Origins, Paths, Disciplines, trees, Words of the Art, gear...) is parsed here from the
Markdown in docs/rules/ at build time, so editing a rules page also updates the
creator. The data is written into the creator page as a JSON script block.

If a rules page changes shape so that something can no longer be read, the
build fails with a message naming the page, instead of shipping a creator with
missing options.
"""
import hashlib
import json
import os
import posixpath
import re

CREATOR_PAGE = "rules/creator.md"
CREATOR_APP_PAGE = "app/creator.md"
CREATOR_PAGES = (CREATOR_PAGE, CREATOR_APP_PAGE)  # the second is the same creator inside the fight app
PLACEHOLDER = "<!-- ksbd-creator-data -->"
PLAY_PAGE = "rules/play.md"
APP_PAGE = "app/index.md"
PLAY_PLACEHOLDER = "<!-- ksbd-play -->"

_data = None


class RulesFormatError(Exception):
    pass


def _need(cond, where, what):
    if not cond:
        raise RulesFormatError(f"creator_data: could not read {what} from docs/rules/{where}")


def plain(text):
    """Markdown inline text to plain text."""
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = text.replace("**", "").replace("*", "")
    text = re.sub(r"\{[^}]*\}", "", text)
    return re.sub(r"\s+", " ", text).strip()


def sentence(text):
    """The rules write 'Name: once a fight, ...', but the creator and the app show what follows
    the name on a card of its own, so there it starts with a capital."""
    return text[:1].upper() + text[1:]


def _sentences(data):
    """Start every rule and description with a capital, wherever it was cut out of a sentence."""
    if isinstance(data, list):
        for x in data:
            _sentences(x)
    elif isinstance(data, dict):
        for k, v in data.items():
            if k in SENTENCES and isinstance(v, str):
                data[k] = sentence(v)
            elif k in SENTENCES and isinstance(v, list) and all(isinstance(x, str) for x in v):
                data[k] = [sentence(x) for x in v]
            else:
                _sentences(v)
    return data


# the fields shown on their own; a name, a need or "resonates with" goes on in the middle of a line
SENTENCES = ("text", "mechanicText", "upgrade", "talents", "mastery", "steps", "plays", "blurb", "death", "item", "examples", "theme", "flame", "faith")


# Turn slots (combat.md#turn-slots): the part of a turn an ability spends.
SLOTS = ("Strike", "Press", "Action", "Move", "Interrupt", "Free")
TYPE_CELL = re.compile(r"^(\w+)(?: · ([A-Za-z +·]+?))?(?: \((\d+)\+? Flame\))?(?: of (.+))?$")


# Attack tags (equipment.md#attack-tags): a style passive tagged with one
# ("Passive · Bladed") works only for attacks that carry the tag. Any other
# ability with one ("Gambit · Bladed", "Active · Action · Bladed") can only be
# used with a weapon that has it. "Unarmed + Bladed" asks for both. Blunt asks for
# nothing: it says the blow is Unarmed and never Bladed.
ATTACK_TAGS = ("Bladed", "Unarmed", "Bow", "Thrown", "Smashing", "Gun", "Blunt")


def attack_tags(cell):
    """'Unarmed or Thrown' -> ['Unarmed', 'Thrown'], 'Unarmed + Bladed' -> ['Unarmed + Bladed'],
    or None if any part is unknown."""
    parts = [p.strip() for p in cell.split(" or ")]
    return parts if all(t in ATTACK_TAGS for p in parts for t in p.split(" + ")) else None


# A node that names the attack in its own words ("your next Bladed Strike") shows
# the tag's box as well, but only to remind you: nothing is switched off by it.
NAMED_ATTACK = re.compile(r"\b(?:[Yy]our (?:next )?(Bladed|Unarmed|Bow) (?:Strikes?|attacks?)\b(?! can be)|(?:with the|your) (bow)\b)( and thrown objects)?")


def weapon_box(node, nodes):
    """The attack tags to show in a node's corner: its own, those of the ability
    it upgrades, or the ones its text names. None for no box."""
    seen = node
    while seen:
        if seen.get("tag"):
            return seen["tag"]
        m = NAMED_ATTACK.search(seen["text"])
        if m:
            return [(m.group(1) or m.group(2)).capitalize()] + (["Thrown"] if m.group(3) else [])
        seen = next((n for n in nodes if n["name"] == seen.get("upgrades")), None)
    return None


# Passives and interrupts work in every Form (styles.md#always-on), but some speak
# of something only their own Form has: Drift, Gem Skin, Miles. In another Form
# there's nothing for them to work on. The words that give one away, by tree; a node
# that says "In <its Form>, ..." is one of these too.
OWN_WORDS = {
    "Pankrash Circle Fighting": r"\bStill\b|\bturn(?:ed)? a blow\b|\bsend a blow back\b",
    "Demon Flips the Cart": r"\bthe fire (?:is lit|out)\b|\bFuel\b|\bburning empty\b|\byou Eat\b",
    "Ki Rata": r".",  # all of it needs Single Point's Total Concentration
    "Leisure Kicks": r"\bContempt\b|\bkilling blow\b",
    "Flying Snow": r"\blight\b|\bDrift\b|\bcrash\b",
    "Shivering Arrow": r"\b[Dd]raw\b|\b[Dd]rawn\b|\bHold \d|\bfoes? you(?:'ve)? judged?\b|\bjudged foes\b",
    "Sword Souls": r"\borbit damage\b|\bcommands? your weapons\b|\bstops your weapons\b",
    "Diamond Soul": r"\bGem Skin\b|\bthe skin\b",
    "Pilgrim Fist": r"\bMiles?\b|\bLessons?\b|\bRoad Stance\b",
    "Murderous Blade": r"\bHunger\b|\bweapon would drink\b",
    "Vertigo Bullet": r"\bVertigo\b",
    "Rider of the Endless Path": r"\bSpeed\b",
    "Invincible Heavy Crashing Wave": r"",  # the whole tree works only in Rising Tide
    "Twenty Five Purities Path": r"\bClarity\b|\bthe eye\b|\bclear moment\b|\bStill Water\b",
}
# ...and these, which name such a thing but do something without it too
OWN_NOT = {"The Font Within", "Kettle Body", "High Ground Always", "Fingertip Push", "Nowhere to Hide", "Pin", "Tyrant's Bane", "Seeking Flight", "Between You and the Blade", "Quick Whistle", "Spin Step", "Past Your Ear", "Will in the Bullet"}


def own_form(tree, form, node):
    """Does this passive or interrupt (or its upgrade) need its own Form to do anything?"""
    if node["name"] in OWN_NOT:
        return False
    if tree == "Howl of the Cursed":  # the beast's, all of it
        return node["name"] != "Claws Come Out"
    return node["text"].startswith("In " + form + ", ") or bool(re.search(OWN_WORDS.get(tree, r"(?!)"), node["text"]))


def slot_ok(slot):
    """'Press + Move' -> True when every part is a known slot."""
    return bool(slot) and all(p in SLOTS for p in slot.split(" + "))


def type_cell(cell):
    """'Active · Strike · Bladed (2 Flame)' -> (type, slot, cost, upgrades, attack
    tags). Gambits always spend your Strike and interrupts your interrupt, so
    their slot is implied."""
    m = TYPE_CELL.match(plain(cell))
    if not m:
        return None
    typ, slot, tag = m.group(1), m.group(2), None
    if slot:
        rest, _, last = slot.rpartition(" · ")
        tag = attack_tags(last)
        if tag:
            slot = rest
    if not slot:
        slot = {"Gambit": "Strike", "Interrupt": "Interrupt"}.get(typ)
    return typ, slot, int(m.group(3)) if m.group(3) else None, m.group(4), tag


def named_slot(cell):
    """'**Name** · Free' -> ('Name', 'Free'); no tag -> ('Name', None)."""
    name, _, slot = plain(cell).partition(" · ")
    return name, slot or None


def sections(text, level):
    """Split Markdown into (heading, body) pairs at the given heading level."""
    marks = "#" * level
    parts = re.split(rf"^{marks} (.+)$", text, flags=re.M)
    return [(parts[i].strip(), parts[i + 1]) for i in range(1, len(parts), 2)]


def table(body):
    """First Markdown table in body, as a list of rows of raw cells (header first)."""
    rows = []
    for line in body.splitlines():
        line = line.strip()
        if line.startswith("|"):
            cells = [c.strip() for c in line.strip("|").split("|")]
            if all(re.fullmatch(r":?-{3,}:?", c) for c in cells if c):
                continue
            rows.append(cells)
        elif rows:
            break
    return rows


def bullets(body):
    return [m.group(1) for m in re.finditer(r"^- (.+)$", body, flags=re.M)]


STAT = {"Defense": "def", "Armor": "armor", "Guard": "guard", "damage": "edge"}
CONDITIONAL = re.compile(
    r"\b(while|when|if|on any|against|after|for each|per |with|at |until|during|out of|in |once|unless|every)\b", re.I)


def stat_bonus(text):
    """Flat, always-on stat bonuses written into a technique's text.

    Only clauses that are nothing but a bonus count ("+1 Armor.", "+2 HP per
    Tier.", "+1 Defense and +1 interrupt"); anything with a condition (while
    bloodied, against Areas, per band...) is left for the player to apply.
    Returns e.g. {"armor": 1} or {"armor": 2, "replace": True}, or None.
    "+1 damage (+2 from Tier III)" gives {"edge": 1, "from3": {"edge": 1}}: what
    Tier III adds on top.
    """
    out = {}
    for clause in re.split(r"(?<=\.)\s+|;\s+", text.strip()):
        c = clause.strip().rstrip(".")
        c = re.sub(r"^(You also gain|You also get|You gain|You get|Also|The bonus becomes)\s+", "", c, flags=re.I)
        if re.fullmatch(r"\+(\d+) HP per Tier", c):
            out["hpPerTier"] = out.get("hpPerTier", 0) + int(c[1:].split()[0])
            continue
        m = re.fullmatch(r"your (Bladed) attacks deal \+(\d+)(?: more)? damage", c, flags=re.I)
        if m:  # counts while your weapon's attacks carry the tag
            out["edge"], out["tag"] = out.get("edge", 0) + int(m.group(2)), [m.group(1)]
            continue
        m = re.match(r"\+(\d+) (Defense|Armor|Guard|damage)\b(.*)$", c)
        if not m:
            continue
        rest = m.group(3)
        grown = re.fullmatch(r" \(\+(\d+) from Tier III\)", rest)
        if grown:
            key = STAT[m.group(2)]
            out[key] = out.get(key, 0) + int(m.group(1))
            out["from3"] = {key: int(grown.group(1)) - int(m.group(1))}
            continue
        cond = None
        if re.fullmatch(r" while unarmoured( instead)?", rest):
            cond, rest = "unarmoured", rest.replace(" while unarmoured", "")
        rest = re.sub(r"\s+against everything$", " instead", rest)
        replace = rest.endswith(" instead")
        rest = re.sub(r" instead$", "", rest)
        m2 = re.match(r"^ and \+(\d+) (Defense|Armor|Guard|damage|interrupts?)\b(.*)$", rest)
        extra = None
        if m2:
            extra, rest = (m2.group(1), m2.group(2)), m2.group(3)
        rest = re.sub(r"^ (more|from hardened skin)$", "", rest)
        rest = re.sub(r"^ and you [^.]*$", "", rest)
        if rest.strip() or CONDITIONAL.search(rest):
            continue
        key = STAT[m.group(2)]
        out[key] = out.get(key, 0) + int(m.group(1))
        if extra and extra[1] in STAT:
            out[STAT[extra[1]]] = out.get(STAT[extra[1]], 0) + int(extra[0])
        if replace:
            out["replace"] = True
        if cond:
            out["cond"] = cond
    return out or None


def roman(s):
    return {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5}[s]


def read(docs, name):
    with open(posixpath.join(docs, "rules", name), encoding="utf-8") as fh:
        return fh.read()


# ---------------------------------------------------------------- Paths

def parse_paths(docs):
    rows = table(read(docs, "characters.md"))
    _need(rows and rows[0][0] == "Path", "characters.md", "the Path table")
    paths = []
    for path, role, stats, mech in rows[1:]:
        m = re.match(r"(\d+) / (\d+)(?:, Armor \+?(\d+))?(?:, Damage \+(\d+|Tier))?(?:, Guard \+(\d+))?$", stats)
        _need(m, "characters.md", f"Defense/HP for {path}")
        mm = re.match(r"\*(.+?)\*:?\s*(.*)", mech)
        paths.append({
            "name": plain(path),
            "role": plain(role),
            "defense": int(m.group(1)),
            "hp": int(m.group(2)),
            "armor": int(m.group(3) or 0),
            "edge": "Tier" if m.group(4) == "Tier" else int(m.group(4) or 0),  # the creator adds the character's own Tier
            "guard": int(m.group(5) or 0),
            "mechanic": plain(mm.group(1)) if mm else "",
            "mechanicText": plain(mm.group(2)) if mm else plain(mech),
        })
    return paths


# ---------------------------------------------------------------- Origins

def _labelled(b):
    """'**Label, Name**: text' or '**Label, Name**. text' -> (label, name, text)."""
    m = re.match(r"\*\*(.+?)\*\*[:.]\s*(.*)", b)
    if not m:
        return None
    head, text = m.group(1), m.group(2)
    label, _, name = head.partition(", ")
    return plain(label), plain(name), plain(text)


def parse_origins(docs):
    text = read(docs, "origins.md")
    origins = []
    for head, body in sections(text, 2):
        m = re.match(r"(.+?) \((.+)\)$", head)
        if not m:
            continue
        name, flame = m.group(1), m.group(2)
        o = {"name": name.replace(" peoples", ""), "flame": flame, "extras": []}
        intro = body.strip().split("\n\n")[0]
        o["blurb"] = plain(intro) if not intro.startswith(("-", "|")) else ""
        for b in bullets(body):
            lab = _labelled(b)
            if not lab:
                continue
            label, _, tx = lab
            o["extras"].append({"name": label, "text": sentence(tx)})
        # Servants: the species
        tables = {rows[0][0]: rows[1:] for _, part in sections(body, 3) if (rows := table(part))}
        if "Species" in tables:
            o["species"] = [dict(zip(("name", "text"), map(plain, row))) for row in tables["Species"]]
        origins.append(o)
    _need(len(origins) >= 4, "origins.md", "the four Origins")
    _need(any(o.get("species") for o in origins), "origins.md", "the table of species")
    return origins


# ---------------------------------------------------------------- Disciplines

def _feature(b, label):
    """'**Label, *Name***: text. *Rung N:* upgrade' -> dict."""
    m = re.match(rf"\*\*{label}, \*(.+?)\*\*\*(?: · ([A-Za-z +]+))?:\s*(.*)", b)
    if not m:
        return None
    name, slot, rest = m.group(1), m.group(2), m.group(3)
    _need(slot is None or slot_ok(slot), "disciplines.md", f"the turn slot of {plain(name)}")
    up = re.search(r"\*Rung \d:\*?\s*(.*)$", rest)
    base = rest[: up.start()] if up else rest
    return {"name": plain(name), "text": plain(base), "upgrade": plain(up.group(1)) if up else "", "slot": slot}


def parse_disciplines(docs):
    text = read(docs, "disciplines.md")
    discs, colours, plays = [], {}, {}
    for path_name, body in sections(text, 2):
        if path_name not in ("Iron", "Edge", "Breath", "Art"):
            continue
        pm = re.search(r"^\*\*Plays like:\*\*\s*(.*)$", body, flags=re.M)
        plays[path_name] = plain(pm.group(1)) if pm else ""
        if path_name == "Art":
            for row in table(body)[1:]:
                colours[plain(row[0])] = plain(row[1])
        for name, dbody in sections(body, 3):
            d = {"name": name, "path": path_name, "extras": []}
            paras = [p.strip() for p in dbody.strip().split("\n\n")]
            fm = re.match(r"\*(.+?)\*\s*(.*)$", paras[0], flags=re.S)
            d["flavour"] = plain(fm.group(1)) if fm else ""
            d["plays"] = plain(fm.group(2)) if fm else plain(paras[0])
            for b in bullets(dbody):
                for key, label in (("core", "Core trait"), ("halo", "Halo active"), ("signature", "Signature")):
                    f = _feature(b, label)
                    if f:
                        d[key] = f
                        break
                else:
                    m = re.match(r"\*\*(.+?)\*\*:\s*(.*)", b)  # an Art Discipline's Will rider
                    if m:
                        d["rider"] = {"name": plain(m.group(1)), "text": plain(m.group(2))}
                        continue
                    m = re.match(r"\*(.+?)\*:\s*(.*)", b)
                    if m:
                        d["extras"].append({"name": plain(m.group(1)), "text": plain(m.group(2))})
            rows = table(dbody)
            _need(rows and rows[0][0] == "Ability", "disciplines.md", f"the ability table of {name}")
            rungs = {}  # abilities marked "(from rung 2)": not before that Tier
            for r in rows[1:]:
                rm = re.search(r"\s*\(from rung (\d)\)", r[1])
                if rm:
                    rungs[plain(r[0])] = int(rm.group(1))
                    r[1] = r[1].replace(rm.group(0), "")
                tc = type_cell(r[1])
                _need(tc and (tc[0] != "Active" or slot_ok(tc[1])) and not tc[4], "disciplines.md", f"the type and turn slot of {plain(r[0])}")
            d["abilities"] = [
                {"name": plain(r[0]), "rung": rungs.get(plain(r[0]), 1), "type": type_cell(r[1])[0], "slot": type_cell(r[1])[1], "cost": type_cell(r[1])[2], "text": plain(r[2]),
                 "talents": [plain(r[3]), plain(r[4])], "mastery": plain(r[5]),
                 "bonus": stat_bonus(plain(r[2])) if type_cell(r[1])[0] == "Passive" else None,
                 "talentBonus": [stat_bonus(plain(r[3])), stat_bonus(plain(r[4]))] if type_cell(r[1])[0] == "Passive" else [None, None],
                 "masteryBonus": stat_bonus(plain(r[5])) if type_cell(r[1])[0] == "Passive" else None}
                for r in rows[1:]
            ]
            for key in ("core", "halo", "signature"):
                _need(d.get(key), "disciplines.md", f"the {key} of {name}")
            discs.append(d)
    for d in discs:
        if d["path"] == "Art":
            _need(d["name"] in colours, "disciplines.md", f"the Art colour of {d['name']}")
            d["colour"] = colours[d["name"]].split(" (")[0]
    _need(len(discs) == 16, "disciplines.md", "all sixteen Disciplines")
    return discs, plays


# ---------------------------------------------------------------- Trees

TYPES = ("Passive", "Active", "Interrupt", "Gambit", "Upgrade", "Stance")
COUNTS = {"one": 1, "two": 2, "three": 3, "four": 4}
BRANCH = re.compile(r"^\*\*(?:Branch|Arm|Face): (.+?)\*\*(?: \((.+?)\))?\.(?: Keystones? \*\*(.+?)\*\*(?: and \*\*(.+?)\*\*)?\.)?$", re.M)  # Sword Law has a branch with no keystone, Ki Rata one with two
# The Shadow Arts is a web (styles.md#the-web): a ring of tricks with no keystone, then
# parts where every Tier IV ability is one. "Moth clan" in a Needs cell is the clan you're in.
WEB_BRANCH = re.compile(r"^\*\*Branch: (.+?)\*\*(?: \((.+?)\))?\.( Keystones at Tier IV\.)?$", re.M)


# A companion art (styles.md#companion-arts): a small tree with a practice in
# place of a Form, branches without keystones, one "Shared" part that hangs
# under all of them, and a capstone that names what it needs.
PRACTICE = re.compile(r"^\*\*Practice:\*\*\s+\*\*(.+?)\*\*(?: · ([A-Za-z +]+))?:\s*(.*)$", re.M)
# Shivering Arrow is a bow (styles.md#the-drawn-bow): two hands, and every Tier IV ability of either is a keystone.
HAND = re.compile(r"^\*\*Hand: (.+?)\*\*(?: \((.+?)\))?\. Keystones at Tier IV\.$", re.M)
SIDE_BRANCH = re.compile(r"^\*\*(Branch|Shared): (.+?)\*\*(?: \((.+?)\))?\.( Both come free\.)?$", re.M)
# Five Elements is a circle (styles.md#the-circle). Two kinds of need that aren't a node:
FIRST_ELEMENT, ELEMENTS = "Your first element", {"Any two elements": 2, "All five elements": 5}


# Pankrash Circle Fighting has rings in place of branches: a node opens once you know one that touches
# it, and the innermost ring is all keystones. A side trip hangs off the Form.
# Twenty Five Purities is an eye inside an eye (styles.md#eyes-within-eyes): any two nodes of one open the next.
RING = re.compile(r"^\*\*(Ring|Side trip|Eye): (.+?)\*\*(?: \((.+?)\))?\.( Every ability (?:on this ring|in this eye) is a keystone\.)?$", re.M)
# Crashing Wave has currents (styles.md#the-currents): they meet and split, and one of the four has no keystone.
# Pattram Sword Hand has the limbs of an oak (styles.md#the-oak), and three of its six have none.
# Empty Palms has the bones of a hand (styles.md#the-hand): a wrist, whose bones open each other, and five fingers, two of them without a keystone.
CURRENT = re.compile(r"^\*\*(?:Current|Limb|Bones): (.+?)\*\*(?: \((.+?)\))?\.(?: Keystone \*\*(.+?)\*\*\.)?$", re.M)
# Krayu Mat is a way out (styles.md#the-way-out): three stages one above the other, two wings beside each, and
# Aguray Mat, whose last node needs any three of the others. The first node of a wing opens it, and so does the flower.
PATH = re.compile(r"^\*\*Path: (.+?)\*\*(?: \((.+?)\))?\.(?: Keystone \*\*(.+?)\*\*\.|( Keystones at Tier IV\.))?$", re.M)
STAGES, WINGS, PETALS = 0, 1, 2
ANY_OF = re.compile(r"^Any (two|three) of ([^+]+?)(?: \+ (.+))?$")  # an upgrade also names what it improves
TOUCHING = re.compile(r"^A touching ability(?: \+ (.+))?$")  # Pankrash: what touches what is in the picture. An upgrade also names what it improves


OR = re.compile(r"(?<!\bAll) or ")  # between two names, but not inside "All or Nothing"


def _needs(cell):
    """'A or B + C (Other tree)' -> [[{"t": None, "n": "A"}, {"t": None, "n": "B"}], [{"t": "Other tree", "n": "C"}]].
    Groups joined by + are all required; names joined by 'or' are alternatives."""
    groups = []
    for grp in plain(cell).split(" + "):
        alts = []
        for a in OR.split(grp):
            m = re.match(r"^(.+?) \((.+)\)$", a.strip())
            alts.append({"t": m.group(2), "n": m.group(1)} if m else {"t": None, "n": a.strip()})
        groups.append(alts)
    return groups


def clans(body, where):
    """The clan table of the Shadow Arts: a clan, then what it does from Tier I, III and V."""
    rows = table(body[body.index("| Clan | Obsession |"):].split("\n\n")[0])
    _need(rows and rows[0] == ["Clan", "Obsession", "The Habit Deepens", "Nothing Else Left"], where, "the clan table")
    out = []
    for name, first, third, fifth in rows[1:]:
        m = re.match(r"\*(.+?)\.\*\s+(.+)$", first)
        _need(m, where, f"the name of the {plain(name)} clan's obsession")
        out.append({"name": plain(name), "title": plain(m.group(1)), "steps": [plain(m.group(2)), plain(third), plain(fifth)]})
    return out


def parse_trees(docs, fname, kind):
    """A tree: a Form, three or more branches of nodes each listed in a table
    (Tier | Node | Type | Needs | Effect) under a 'Branch:' line naming its
    keystone, and a Tier V capstone. Node names are the ids. A companion art
    has a practice and no keystones (see PRACTICE), and gets the kind "companion"."""
    text = read(docs, fname)
    trees = []
    for head, body in sections(text, 2):
        fm = re.search(r"^\*\*Form:\*\*\s+\*\*(.+?)\*\*(?: \(stance\))?:\s*(.*)$", body, flags=re.M)
        # a Form with more than one rule may give each a labelled bullet of its own, straight under it (Ki Rata)
        side = PRACTICE.search(body)
        more = re.match(r"\n\n((?:- .+\n)+)", body[(fm or side).end():]) if fm or side else None
        # "Label: the rule", on a line of its own; the cards show the lines (ruleLines in creator.js and play.js)
        more = "".join("\n" + re.sub(r"^\*\*([^*]+)\.\*\* ", r"\1: ", x[2:]) for x in more.group(1).strip().split("\n")) if more else ""
        form_text = lambda first: "\n".join(plain(x) for x in (first + more).split("\n"))
        if not fm and not side:
            continue
        where = f"{fname} ({head})"
        t = {"name": head, "kind": "companion" if side else kind}
        web = "| Clan | Obsession |" in body
        if web:
            t["clans"] = clans(body, where)
        first = body.strip().split("\n\n")[0]
        t["tagline"] = plain(first.split(" Lore:")[0])
        nm = re.search(r"^\*\*Needs:\*\*\s*(.*)$", body, flags=re.M)
        t["needs"] = plain(nm.group(1)) if nm else ""
        if not side:  # the heaviest armour its Form allows (styles.md#armour-in-a-form)
            am = re.search(r"^\*\*Armour:\*\* (None|Light)\.(?: (.+))?$", body, flags=re.M)
            _need(am or "**Armour:**" not in body, where, "the '**Armour:** None.' or 'Light.' line (a style with no limit has no line)")
            t["armour"], t["armourWhy"] = (am.group(1), plain(am.group(2) or "")) if am else ("Any", "")  # no line, no limit
        if side:
            _need(slot_ok(side.group(2)), where, "the practice's turn slot (Interrupt, say)")
            t["form"] = {"name": plain(side.group(1)), "text": form_text(side.group(3)), "slot": side.group(2)}
            heads = list(SIDE_BRANCH.finditer(body))
            _need(len(heads) >= 3 and [h.group(1) for h in heads].index("Shared") == len(heads) - 1, where,
                  "its 'Branch:' lines, then one 'Shared:' line")
        else:
            t["form"] = {"name": plain(fm.group(1)), "text": form_text(fm.group(2))}
            heads = list((WEB_BRANCH if web else BRANCH).finditer(body))
            if "\n**Arm: " in body or "\n**Face: " in body:
                # Flying Snow's snowflake (styles.md#the-snowflake), where a ring joins the arms, and Diamond Soul's shard
                # (#the-diamond), where a facet opens those beside it: their needs go round
                t["flake"] = True
            if not heads and CURRENT.search(body):
                heads = list(CURRENT.finditer(body))
                t["currents"] = True
                if "\n**Bones: " in body:
                    t["flake"] = True  # the wrist goes round
            if not heads and PATH.search(body):
                heads = list(PATH.finditer(body))
                t["wings"] = True
                _need(len(heads) == 3, where, "its three 'Path:' lines: the stages, the wings and the petals")
            if not heads and HAND.search(body):
                heads = list(HAND.finditer(body))
                t["hands"] = True
                _need(len(heads) == 2, where, "its two 'Hand:' lines")
            if not heads:
                heads = list(RING.finditer(body))
                t["rings"] = True
            _need(t.get("hands") or 3 <= len(heads) <= 6, where, "three to six 'Branch:' lines, or 'Ring:' lines")
        t["form"]["bonus"] = stat_bonus(t["form"]["text"])
        branches, nodes = [], []
        for bi, bm in enumerate(heads):
            stop = heads[bi + 1].start() if bi + 1 < len(heads) else len(body)
            rows = table(body[bm.end():stop])
            _need(rows and rows[0] == ["Tier", "Node", "Type", "Needs", "Effect"], where, f"the node table of {plain(bm.group(0))}")
            if side:
                br = {"name": plain(bm.group(2)), "theme": plain(bm.group(3) or ""), "keystone": None}
                if bm.group(1) == "Shared":
                    br["shared"] = True
            elif t.get("rings"):
                br = {"name": plain(bm.group(2)), "theme": plain(bm.group(3) or ""), "keystone": None}
                if bm.group(4):
                    br["allKeys"] = True
            elif web or t.get("hands"):
                br = {"name": plain(bm.group(1)), "theme": plain(bm.group(2) or ""), "keystone": None}
            else:
                br = {"name": plain(bm.group(1)), "theme": plain(bm.group(2) or ""), "keystone": plain(bm.group(3)) if bm.group(3) else None}
                if bm.re is BRANCH and bm.group(4):
                    br["keystone2"] = plain(bm.group(4))
            for tier, name, typ, needs, eff in rows[1:]:
                tc = type_cell(typ)
                _need(tc and tc[0] in TYPES, where, f"the type of node {plain(name)}")
                _need(tc[0] != "Active" or slot_ok(tc[1]), where, f"the turn slot of node {plain(name)} (Active · Strike, say)")
                _need(tc[0] == "Active" or tc[1] == {"Gambit": "Strike", "Interrupt": "Interrupt"}.get(tc[0]), where,
                      f"the attack tag of node {plain(name)} (Passive · Bladed, say)")
                n = {"name": plain(name), "tier": roman(tier.strip()), "branch": bi, "type": tc[0], "slot": tc[1],
                     "cost": tc[2], **({"costPlus": 1} if "+ Flame)" in typ else {}), "upgrades": tc[3],
                     "needs": _needs(needs), "text": plain(eff)}
                if tc[4]:
                    n["tag"] = tc[4]
                anyof = ANY_OF.match(plain(needs))
                if anyof:  # so many nodes of one ring, whichever they are
                    ring = next((i for i, b in enumerate(branches) if b["name"] == anyof.group(2)), None)
                    _need(t.get("rings") and ring is not None, where, f"the ring that {n['name']} needs, further up")
                    n["any"], n["needs"] = {"n": COUNTS[anyof.group(1)], "b": ring}, _needs(anyof.group(3) or "Form")
                touching = TOUCHING.match(plain(needs))
                if touching:
                    n["touch"] = t["flake"] = True
                    n["needs"] = [[{"t": None, "n": x} for x in _tree_shapes().ring_touch()[n["name"]]]] + (_needs(touching.group(1)) if touching.group(1) else [])
                if t.get("wings") and plain(needs) == "Any three petals":
                    n["any"], n["needs"] = {"n": 3, "b": bi, "what": "petals"}, _needs("Form")
                _need(n["type"] != "Upgrade" or n["upgrades"], where, f"the target of upgrade {n['name']}")
                if n["type"] in ("Passive", "Interrupt", "Upgrade") and not side and own_form(head, t["form"]["name"], n):
                    n["own"] = True
                if (web and bm.group(3) or t.get("wings") and bm.group(4) or t.get("hands")) and n["tier"] == 4:
                    n["keystone"] = True
                if side and bm.group(4):
                    n["free"] = True  # given, not bought, once its needs are met
                nodes.append(n)
            branches.append(br)
        kinds = {n["name"]: n["type"] for n in nodes}
        for n in nodes:  # an upgrade of a technique goes where the technique goes
            if n["type"] == "Upgrade" and kinds.get(n["upgrades"]) not in (None, "Passive", "Interrupt", "Upgrade"):
                n.pop("own", None)
        t["branches"], t["nodes"] = branches, nodes
        named = "**Capstone (Tier V, needs " in body  # it names the nodes that open it: the companion arts, Krayu Mat, Leisure Kicks
        wants = r"needs ([^)]+)" if named else r"(\w+) keystones?(?: and the tricks of (?:six) clans)?"
        cm = re.search(r"^\*\*Capstone \(Tier V, " + wants + r"\):\*\*\s+\*\*(.+?)\*\*(?: · ([A-Za-z +]+?)(?: · (" + "|".join(ATTACK_TAGS) + r"))?)?:\s*(.*)$", body, flags=re.M)
        _need(cm and (named or cm.group(1) in COUNTS), where, "the capstone")
        _need(cm.group(3) is None or slot_ok(cm.group(3)), where, "the capstone's turn slot")
        t["capstone"] = {"name": plain(cm.group(2)), "text": plain(cm.group(5)), "keys": 0 if named else COUNTS[cm.group(1)], "slot": cm.group(3)}
        if cm.group(4):
            t["capstone"]["tag"] = [cm.group(4)]
        if web:
            t["capstone"]["clans"] = 6
        if named and not t.get("wings"):
            t["capstone"]["needs"] = _needs(cm.group(1))
        if t.get("wings"):
            last = re.match(r"(.+) and any five wings$", cm.group(1))
            _need(last, where, "'needs <the last stage> and any five wings' on the capstone")
            t["capstone"]["needs"], t["capstone"]["wings"] = _needs(last.group(1)), 5
            stages = [n["name"] for n in nodes if n["branch"] == STAGES]
            for n in nodes:
                if n["branch"] == WINGS and n["needs"][0][0]["n"] in stages or n["name"] == branches[PETALS]["keystone"]:
                    n["wing"] = True
            _need(sum(1 for n in nodes if n.get("wing")) == 7, where, "six wings and the flower")
        of_form, ups = {t["form"]["name"]}, {n["name"]: n["upgrades"] for n in nodes}  # the Form, its upgrades, and theirs
        while more := {n for n, up in ups.items() if up in of_form} - of_form:
            of_form |= more
        for n in nodes + [t["capstone"]]:
            box = weapon_box(n, nodes)
            if not box and t["needs"].startswith("Unarmed") and (
                    n.get("own") or n is t["capstone"] or n["type"] == "Stance" or n.get("upgrades") in of_form or n["slot"] in ("Strike", "Press") and n["type"] == "Active"):
                box = ["Unarmed"]  # an unarmed style's own attacks, and what works only in its Form
                if " is Blunt" in t["form"]["text"] and (n is t["capstone"] or n.get("upgrades") in of_form):
                    box = ["Blunt"]  # a palm of air, and whatever improves one
            if box:
                n["weapon"] = box
        _need(t["capstone"]["keys"] <= (sum(1 for n in nodes if branches[n["branch"]].get("allKeys")) if t.get("rings") else len(branches)), where,
              "no more capstone keystones than the tree has")
        # A vow the style asks for, or a pool it keeps, with a bullet for each rule about it
        om = re.search(r"^\*\*(The oath: .+?|Miles and Lessons\.|Drift and weight\.|The curse\.|Vertigo\.|The mount\.|The five seals\.|The Quarry\.|Judgment and the held draw\.|The still centre\.|The true form\.|At your lowest\.|The furnace\.|The head that won't die\.|The eye that can't close\.|Pride\.|Clans, tricks and obsession\.)\*\*\s*(.+)\n(?:\{.*\}\n)?\n((?:- .+\n)+)", body, flags=re.M)
        if om:
            t["oath"] = {"name": plain(om.group(1)), "text": plain(om.group(2)), "rules": [plain(x[2:]) for x in om.group(3).strip().split("\n")]}
        # and what a second block costs (Twenty Five Purities)
        bm = re.search(r"^\*\*(What it costs\.|The circle\.)\*\*\s*(.+)\n(?:\{.*\}\n)?\n((?:- .+\n)+)", body, flags=re.M)
        if bm:
            t["price"] = {"name": plain(bm.group(1)), "text": plain(bm.group(2)), "rules": [plain(x[2:]) for x in bm.group(3).strip().split("\n")]}
        # The hidden clans: what each one does by Tier I, III and V, and whose trick a node is
        if web:
            for n in nodes:
                cl = re.match(r"([A-Z][\w ]*?) trick\. ", n["text"])
                if cl:
                    _need(cl.group(1) in [c["name"] for c in t["clans"]], where, f"the clan of the trick {n['name']}")
                    n["clan"] = cl.group(1)
        # Entry rules written into the Needs line.
        needs = t["needs"]
        rules = {}
        if re.search(r"Angels only", needs):
            rules["origins"] = ["Angel"]
        elif re.search(r"Humans and devils only", needs):
            rules["origins"] = ["Human", "Devil"]
        if re.search(r"GM approval required", needs):
            rules["gmApproval"] = True
        m = re.search(r"Form costs (\d+) XP", needs)
        if m:
            rules["rootCost"] = int(m.group(1))
        m = re.search(r"Form needs Tier (I+V?)", needs)
        if m:
            rules["rootTier"] = roman(m.group(1))
        # What the Form costs a soul whose flame is far from the style's: "the Form costs a Servant 1 XP more, a human 2 and a devil 4"
        m = re.search(r"the Form costs an? (\w+) (\d+) XP more((?:,? (?:and )?an? \w+ \d+)*)", needs)
        _need(bool(m) == ("XP more" in needs), where, "'the Form costs a human 2 XP more' in the Needs line")
        if m:
            rules["flameCost"] = {o.capitalize(): int(x) for o, x in [(m.group(1), m.group(2))] + re.findall(r"an? (\w+) (\d+)", m.group(3))}
        t["rules"] = rules
        trees.append(t)
    return trees


# ---------------------------------------------------------------- Words of the Art

ART_PAGE = "art.md"
WORDS_TREE = "Words of the Art"  # how a style node names a Word in its Needs: "Space (Words of the Art)"


def parse_art(docs):
    """The Art as Words: verbs and subjects (Tier, colour, Known and Deepened
    lines), a spell for every verb and subject, the Form of each colour, and
    workings by Circle. Spells are keyed "Verb|Subject"."""
    text = read(docs, ART_PAGE)
    top = dict(sections(text, 2))
    for need in ("How the Art works", "Verbs", "Subjects", "Spells", "Workings"):
        _need(need in top, ART_PAGE, f"the '{need}' section")
    m = re.search(r"opens the Art for \*\*(\d+) XP\*\*", top["How the Art works"])
    _need(m, ART_PAGE, "the cost of opening the Art")
    art = {"openCost": int(m.group(1))}
    m = re.search(r"Deepening a Word\*\* costs (\d+) XP more and needs a Tier (\w+) above", top["How the Art works"])
    _need(m, ART_PAGE, "the deepening rule")
    art["deepCost"], art["deepTiers"] = int(m.group(1)), {"one": 1, "two": 2, "three": 3}[m.group(2)]
    forms = table(dict(sections(top["How the Art works"], 3)).get("Forms of the Art", ""))
    _need(forms and forms[0] == ["Colour", "Form", "Effect"], ART_PAGE, "the Forms table")
    art["forms"] = []
    for colour, name, eff in forms[1:]:
        fname, fslot = named_slot(name)
        art["forms"].append({"colour": plain(colour).split(" (")[0], "name": fname, "slot": fslot, "text": plain(eff),
                             "bonus": stat_bonus(plain(eff))})
    parts = dict(sections(top["How the Art works"], 3))
    rows = table(parts.get("Implements", ""))
    _need(rows and rows[0] == ["Implement", "Its gift, outside fights"], ART_PAGE, "the table of implements")
    art["implements"] = [{"name": plain(n), "text": plain(t)} for n, t in rows[1:]]
    rows = table(parts.get("A new colour", ""))
    _need(rows and rows[0] == ["Road", "XP", "What it costs you"], ART_PAGE, "the roads to a new colour")
    art["roads"] = [{"name": plain(n), "xp": int(x), "text": plain(t)} for n, x, t in rows[1:]]
    m = re.search(r"\*\*Devils\*\* are already Black Flame: a devil character pays (\d+) XP", parts["A new colour"])
    _need(m, ART_PAGE, "what a devil pays for a new colour")
    art["devilRoad"] = int(m.group(1))
    rows = table(top["Verbs"])
    _need(rows and rows[0] == ["Verb", "Tier", "Type", "What it does", "Deepened"], ART_PAGE, "the Verbs table")
    art["verbs"] = []
    for name, tier, typ, eff, deep in rows[1:]:
        tc = type_cell(typ)
        _need(tc and tc[0] in ("Active", "Gambit", "Interrupt") and slot_ok(tc[1]), ART_PAGE, f"the type and turn slot of verb {plain(name)}")
        art["verbs"].append({"name": plain(name), "tier": roman(tier.strip()), "type": tc[0], "slot": tc[1],
                             "cost": tc[2], "text": plain(eff), "deep": plain(deep)})
    rows = table(top["Subjects"])
    _need(rows and rows[0] == ["Subject", "Colour", "Tier", "Known", "Deepened"], ART_PAGE, "the Subjects table")
    art["subjects"] = []
    colours = [f["colour"] for f in art["forms"]]
    for name, colour, tier, known, deep in rows[1:]:
        _need(plain(colour) in colours, ART_PAGE, f"a Form for the colour of {plain(name)}")
        art["subjects"].append({"name": plain(name), "colour": plain(colour), "tier": roman(tier.strip()),
                                "known": plain(known), "deep": plain(deep)})
    verbs = [v["name"] for v in art["verbs"]]
    art["spells"] = {}
    subs = dict(sections(top["Spells"], 3))
    for sub in art["subjects"]:
        body = subs.get(sub["name"])
        _need(body is not None, ART_PAGE, f"the spells of {sub['name']}")
        rows = table(body)
        _need(rows and rows[0] == ["Verb", "Spell", "Effect"], ART_PAGE, f"the spell table of {sub['name']}")
        _need(sorted(plain(r[0]) for r in rows[1:]) == sorted(verbs), ART_PAGE, f"one spell per verb for {sub['name']}")
        for verb, name, eff in rows[1:]:
            art["spells"][plain(verb) + "|" + sub["name"]] = {"name": plain(name), "text": plain(eff)}
    words = set(verbs) | {s["name"] for s in art["subjects"]}
    art["power"], art["powerUps"] = words_of_power(top, art)
    art["arts"], art["crossings"] = art_nodes(top, art), art_crossings(top, art, words)
    for s in art["subjects"]:  # a subject with an art of its own is never deepened as a Word
        s["art"] = s["name"] in art["arts"]
        if s["art"]:
            s["deep"] = ""
    names = [s["name"] for s in art["spells"].values()] + [n["name"] for ns in art["arts"].values() for n in ns] + [x["name"] for x in art["crossings"] + art["power"] + art["powerUps"]]
    _need(len(names) == len(set(names)), ART_PAGE, "unique spell names")
    art["workings"] = []
    circles = table(top["Workings"])
    _need(circles and circles[0] == ["Circle", "Tier", "Scale"], ART_PAGE, "the Circles table")
    tiers = {plain(c[0]): roman(c[1].strip()) for c in circles[1:]}
    for head, body in sections(top["Workings"], 3):
        if head not in tiers:
            continue
        rows = table(body)
        _need(rows and rows[0] == ["Working", "For", "Words", "Time", "Roll", "Effect", "Price"], ART_PAGE, f"the {head} table")
        for name, what, wds, time, roll, eff, price in rows[1:]:
            # "Unmake + Time + a Red subject, all deepened": Words by name, any subject of a colour, and whether they must be deepened
            asks = plain(wds)
            deep = asks.endswith(", all deepened")
            need, any_of = [], []
            for w in asks.removesuffix(", all deepened").split("+"):
                m = re.match(r"an? (\S+) subject$", w.strip())
                _need(not m or m.group(1) in colours, ART_PAGE, f"the colour working {plain(name)} asks for")
                (any_of if m else need).append(m.group(1) if m else w.strip())
            _need(all(w in words for w in need), ART_PAGE, f"the Words of working {plain(name)}")
            art["workings"].append({"name": plain(name), "circle": head, "for": plain(what), "tier": tiers[head], "words": need,
                                    "anyOf": any_of, "deep": deep, "asks": asks, "black": "word of the Black Art" in plain(eff),
                                    "time": plain(time), "roll": plain(roll), "text": plain(eff), "price": plain(price)})
    _need(art["workings"], ART_PAGE, "the workings")
    return art


def words_of_power(top, art):
    """Words of power (PERISH, FALL): one Word each, learned whole, and their upgrades. Each counts as a spell of
    one verb, which gives it its type, slot and cost, and has the colour the section names."""
    body = top.get("Words of power")
    _need(body, ART_PAGE, "the Words of power")
    m = re.search(r"you learn it whole, for \*\*3 XP\*\*\. It's (\S+), so", body, re.I)
    _need(m, ART_PAGE, "the cost and colour of a Word of power")
    tables = [table(t) for t in re.split(r"\n\n(?=\|)", body) if "|" in t][-2:]
    _need(len(tables) == 2 and tables[0][0] == ["Word", "Tier", "Counts as", "Effect"] and tables[1][0] == ["Tier", "Ability", "Type", "Effect"], ART_PAGE, "the two tables of Words of power")
    verbs, out, ups = {v["name"]: v for v in art["verbs"]}, [], []
    for name, tier, verb, eff in tables[0][1:]:
        v = verbs.get(plain(verb))
        _need(v, ART_PAGE, f"the verb {plain(name)} counts as")
        out.append({"name": plain(name), "tier": roman(tier), "verb": v["name"], "colour": m.group(1), "type": v["type"], "slot": v["slot"], "cost": v["cost"], "text": plain(eff)})
    for tier, name, typ, eff in tables[1][1:]:
        tc = type_cell(typ)
        _need(tc and tc[0] == "Upgrade" and tc[3] in [w["name"] for w in out], ART_PAGE, f"the type of {plain(name)}")
        ups.append({"name": plain(name), "tier": roman(tier), "xp": roman(tier) + 2, "word": tc[3], "type": "Upgrade", "slot": tc[1], "cost": tc[2], "of": tc[3], "needs": [], "text": plain(eff)})
    return out, ups


ART_HALVES = ("Keystone", "Last secret")  # besides an art's own two halves


def art_nodes(top, art):
    """The art of a subject that has one ("## The art of Space"): upgrades of its spells, spells of its own,
    a keystone and a last secret, each bought for its Tier + 2 XP (a keystone 2 more)."""
    out = {}
    for sub in art["subjects"]:
        body = top.get("The art of " + sub["name"])
        if body is None:
            continue
        rows = table(body)
        _need(rows and rows[0] == ["Tier", "Ability", "Half", "Type", "Needs", "Effect"], ART_PAGE, f"the abilities of the art of {sub['name']}")
        mine = {s["name"]: k.split("|")[0] for k, s in art["spells"].items() if k.endswith("|" + sub["name"])}
        nodes = []
        for tier, name, half, typ, needs, eff in rows[1:]:
            tc = type_cell(typ)
            _need(tc and (tc[0] == "Upgrade" and tc[3] in mine or tc[0] == "Active" and slot_ok(tc[1])), ART_PAGE, f"the type of {plain(name)}")
            n = {"name": plain(name), "tier": roman(tier), "half": plain(half), "type": tc[0], "slot": tc[1], "cost": tc[2],
                 "of": tc[3], "verb": mine.get(tc[3]), "needs": [] if needs in ("—", "") else _needs(needs), "text": plain(eff)}
            n["xp"] = n["tier"] + 2 + (2 if n["half"] == "Keystone" else 0)
            nodes.append(n)
        names = {n["name"] for n in nodes} | {u["name"] for u in art["powerUps"]}
        for n in nodes:
            _need(all(a["t"] is None and a["n"] in names for g in n["needs"] for a in g), ART_PAGE, f"what {n['name']} needs")
        out[sub["name"]] = nodes
    return out


def art_crossings(top, art, words):
    """Crossings: one verb and two subjects, bought. Forbidden when the subjects' colours differ."""
    body = top.get("Crossings")
    _need(body, ART_PAGE, "the crossings")
    rows = table(body)
    _need(rows and rows[0] == ["Tier", "Crossing", "Words", "Type", "Effect", "Mark"], ART_PAGE, "the crossings")
    colour = {s["name"]: s["colour"] for s in art["subjects"]}
    out = []
    for tier, name, wds, typ, eff, mark in rows[1:]:
        ws, tc = [w.strip() for w in plain(wds).split("+")], type_cell(typ)
        _need(len(ws) == 3 and all(w in words for w in ws) and ws[1] in colour and ws[2] in colour, ART_PAGE, f"the Words of {plain(name)}")
        _need(tc and tc[0] in ("Active", "Gambit", "Interrupt") and slot_ok(tc[1]), ART_PAGE, f"the type of {plain(name)}")
        cols = [colour[ws[1]], colour[ws[2]]]
        out.append({"name": plain(name), "tier": roman(tier), "xp": roman(tier) + 2, "words": ws, "verb": ws[0], "type": tc[0], "slot": tc[1], "cost": tc[2],
                    "colours": cols, "forbidden": cols[0] != cols[1], "text": plain(eff), "mark": "" if mark == "—" else plain(mark)})
    return out


def art_discipline_rules(discs, art):
    """What an Art Discipline's core trait gives free: verbs ("You learn the verbs Cut and Bind free"), Words of
    power ("You start with both Words of power, PERISH and FALL"), and the verb that comes with Tier II."""
    out = {}
    verbs, power = {v["name"] for v in art["verbs"]}, {w["name"] for w in art["power"]}
    for d in discs:
        t = d["core"]["text"]
        m = re.search(r"You learn the verbs? (\w+)(?: and (\w+))? free|You start with both Words of power, (\w+) and (\w+)", t)
        if not m:
            continue
        free = [w for w in m.groups() if w]
        _need(all(w in verbs | power for w in free), "disciplines.md", f"the free Words of {d['name']}")
        out[d["name"]] = {"verbs": free, "rung2": 1 if re.search(r"From Tier II, you (?:also )?know one (?:more )?verb", t) else 0}
    return out


def _ancestors(t, n):
    """In-tree nodes that n needs, directly or through its prerequisites (every alternative)."""
    nodes = {x["name"]: x for x in t["nodes"]}
    seen, todo = set(), [n]
    while todo:
        for g in todo.pop()["needs"]:
            for a in g:
                if not a["t"] and a["n"] in nodes and a["n"] not in seen:
                    seen.add(a["n"]); todo.append(nodes[a["n"]])
    return seen


def _circle_need(a):
    """Marks a need of Five Elements that isn't a node: the first element, or how many you know."""
    n = a["n"][:1].upper() + a["n"][1:]
    if a["t"] or n != FIRST_ELEMENT and n not in ELEMENTS:
        return False
    a.update({"first": True} if n == FIRST_ELEMENT else {"elements": ELEMENTS[n]})
    return True


def link_trees(trees, fname_of, words=()):
    """Resolve every prerequisite to ids ("root" for a Form) and check the
    trees make sense: names unique, prerequisites exist and come no later
    than the node, upgrades need their target, keystones are Tier IV nodes
    of their own branch, and nothing is unreachable."""
    by = {t["name"]: t for t in trees}
    for t in trees:
        where = f"{fname_of(t)} ({t['name']})"
        names = [n["name"] for n in t["nodes"]]
        _need(len(names) == len(set(names)), where, "unique node names")
        _need(t["form"]["name"] not in names, where, "node names different from the Form")
        tiers = {n["name"]: n["tier"] for n in t["nodes"]}
        for n in t["nodes"]:
            ids = set()
            for grp in n["needs"]:
                for a in grp:
                    if t["kind"] == "companion" and _circle_need(a):
                        if a.get("first"):
                            n["circle"] = t["circle"] = True
                        continue
                    if t.get("clans") and a["n"].endswith(" clan") and not a["t"]:
                        a["clan"] = a["n"][:-5]
                        _need(a["clan"] in [c["name"] for c in t["clans"]], where, f"the clan that {n['name']} needs")
                        if n.get("clan") == a["clan"] and n["tier"] == 1:
                            n["ring"] = True  # that clan's place in the web
                        continue
                    if a["t"] == WORDS_TREE:
                        _need(a["n"] in words, where, f"the Word '{a['n']}' that {n['name']} needs")
                        continue
                    other = by.get(a["t"]) if a["t"] else t
                    _need(other is not None, where, f"the tree '{a['t']}' that {n['name']} needs")
                    if a["n"] in ("Practice" if other["kind"] == "companion" else "Form", other["form"]["name"]):
                        a["n"] = "root"
                    else:
                        _need(a["n"] in [x["name"] for x in other["nodes"]], where,
                              f"the node '{a['n']}' that {n['name']} needs")
                        if other is t:
                            _need(t.get("flake") or tiers[a["n"]] <= n["tier"], where, f"a prerequisite of {n['name']} at or below its Tier")
                    a["t"] = None if other is t else other["name"]
                    if not a["t"]:
                        ids.add(a["n"])
            if n["upgrades"]:
                target = "root" if n["upgrades"] == t["form"]["name"] else n["upgrades"]
                _need(target == "root" or target in names, where, f"the technique {n['name']} upgrades")
                _need(target == "root" or target in _ancestors(t, n), where, f"{n['name']} needing the technique it upgrades")
                n["upgrades"] = target
                kind = "Passive" if target == "root" else next(x["type"] for x in t["nodes"] if x["name"] == target)
                n["bonus"] = stat_bonus(n["text"]) if kind in ("Passive", "Stance") else None
                if kind == "Stance":
                    n["stanceOf"] = target  # counts only while you stand in that stance
            else:
                n["bonus"] = stat_bonus(n["text"]) if n["type"] in ("Passive", "Stance") else None
        for g in t["capstone"].get("needs", []):
            _need(all(_circle_need(a) or not a["t"] and a["n"] in names for a in g), where, "the nodes the capstone needs")
        for bi, br in enumerate(t["branches"]):
            if t["kind"] == "companion" or t.get("clans"):
                continue
            if t.get("rings"):
                for n in t["nodes"]:
                    if n["branch"] == bi and br.get("allKeys"):
                        _need(n["tier"] == 4, where, f"Tier IV for the keystone {n['name']}")
                        n["keystone"] = True
                    if n["branch"] == bi and n.get("any"):
                        _need(sum(x["branch"] == n["any"]["b"] and x["tier"] <= n["tier"] for x in t["nodes"]) >= n["any"]["n"], where, f"enough nodes on the ring before {n['name']}")
                continue
            if (t.get("currents") or t.get("wings") or t.get("hands") or t["name"] == "Sword Law") and not br["keystone"]:
                continue
            for key in filter(None, (br.get("keystone2"), br["keystone"])):
                k = next((x for x in t["nodes"] if x["name"] == key), None)
                _need(k and k["branch"] == bi and k["tier"] == 4, where, f"the keystone of branch {br['name']}")
                k["keystone"] = True
            if k.get("any"):
                _need(sum(x["branch"] == bi and x is not k for x in t["nodes"]) >= k["any"]["n"], where, f"enough petals before {k['name']}")
        # Reachable: repeat until every node has some way in.
        got, changed = {"root"}, True
        while changed:
            changed = False
            for n in t["nodes"]:
                if n["name"] not in got and all(any(a["t"] or a.get("clan") or a.get("first") or a.get("elements") or a["n"] in got for a in g) for g in n["needs"]):
                    got.add(n["name"]); changed = True
        _need(len(got) == len(names) + 1, where, "a way to reach every node")
        if t.get("circle"):  # each element opens one other, and they go all the way round
            opens = {a["n"]: n["name"] for n in t["nodes"] if n.get("circle") for a in n["needs"][0] if not a.get("first")}
            at, seen = next(iter(opens)), []
            while at in opens and at not in seen:
                seen.append(at)
                at = opens[at]
            _need(len(seen) == 5 and at == seen[0], where, "five elements in a circle")
        if t.get("clans"):  # the web: a trick for each clan, and two neighbours that agree about it
            ring = {n["name"]: {a["n"] for a in n["needs"][0] if not a.get("clan")} for n in t["nodes"] if n.get("ring")}
            _need(len(ring) == len(t["clans"]), where, "one trick in the ring for each clan")
            _need(all(len(v) == 2 and all(k in ring[x] for x in v) for k, v in ring.items()), where, "two neighbours for every clan in the ring")


# ---------------------------------------------------------------- Relics

RELIC_PAGE = "relics.md"
CATALOGUE_PAGE = "relic-catalogue.md"
RELIC_TYPES = ("Passive", "Active", "Interrupt", "Gambit", "Upgrade", "Legend")


def parse_relics(docs):
    """Sample relics: '### Name', an italic line '*Relic: ... Resonates with X.*'
    (or 'Great relic'), then a power table (Tier | Power | Type | Needs | Effect).
    Needs name powers of the same relic; a dash means none."""
    text = read(docs, RELIC_PAGE)
    top = dict(sections(text, 2))
    _need("Awakening powers" in top, RELIC_PAGE, "the 'Awakening powers' section")
    lm = re.search(r"The legend power \(great relics only\) \| \*\*(\d+)\*\* XP", top["Awakening powers"])
    _need(lm, RELIC_PAGE, "the cost of a legend power")
    _need("Materials" in top, RELIC_PAGE, "the 'Materials' section")
    rows = table(top["Materials"])
    _need(rows and rows[0] == ["Material", "What it is", "Trait", "Powers lean toward", "Resonant", "Dissonant"], RELIC_PAGE, "the Materials table")
    materials = [{"name": plain(m), "what": plain(w), "trait": plain(t), "themes": plain(th),
                  "resonant": plain(r), "dissonant": "" if plain(d) in ("—", "-") else plain(d)} for m, w, t, th, r, d in rows[1:]]
    relics = []
    held = lambda item: "shield" if "(held in a hand, as a shield)" in item else "held" if "(held)" in item else ""
    catalogue = [(g, h, b) for g, gb in sections(read(docs, CATALOGUE_PAGE), 2) for h, b in sections(gb, 3)]
    _need(catalogue, CATALOGUE_PAGE, "the relics ('## Group' then '### Relic')")
    for group, head, body in catalogue:
        where = f"{CATALOGUE_PAGE} ({head})"
        hm = re.search(r"^\*(Great relic|Relic): (.+)\*$", body, flags=re.M)
        _need(hm, where, "the italic 'Relic:' or 'Great relic:' line")
        line = hm.group(2)
        rm = re.search(r"Resonates with (.+?)\.", line)
        dm = re.search(r"Dissonant with (.+?)(?::|\.)", line)
        r = {"name": plain(head), "group": plain(group), "rating": 3 if hm.group(1) == "Great relic" else 2,
             "item": plain(line.split(". ")[0].rstrip(".")), "resonates": plain(rm.group(1)) if rm else "",
             "dissonant": plain(dm.group(1)) if dm else ""}
        r["held"] = held(r["item"])
        mm = re.search(r"Made of (.+?)\.", line)
        mat = mm and next((m["name"] for m in materials if plain(mm.group(1)).lower().startswith(m["name"].lower())), None)
        _need(mat, where, "a material from the Materials table ('Made of ...')")
        r["material"] = mat
        rows = table(body)
        _need(rows and rows[0] == ["Tier", "Power", "Type", "Needs", "Effect"], where, "the power table")
        powers = []
        for tier, name, typ, needs, eff in rows[1:]:
            tc = type_cell(typ)
            _need(tc and tc[0] in RELIC_TYPES, where, f"the type of power {plain(name)}")
            _need(tc[0] not in ("Active", "Legend") or slot_ok(tc[1]), where, f"the turn slot of power {plain(name)}")
            n = {"name": plain(name), "tier": roman(tier.strip()), "type": tc[0], "slot": tc[1],
                 "cost": tc[2], **({"costPlus": 1} if "+ Flame)" in typ else {}), "upgrades": tc[3],
                 "needs": [] if plain(needs) in ("—", "-", "") else _needs(needs), "text": plain(eff)}
            if n["type"] == "Passive":
                n["bonus"] = stat_bonus(n["text"])
            powers.append(n)
        names = [n["name"] for n in powers]
        _need(len(names) == len(set(names)), where, "unique power names")
        _need(any(n["tier"] == 1 and not n["needs"] for n in powers), where, "a Tier I power with no Needs (the waking gift)")
        for n in powers:
            _need(n["tier"] <= (5 if r["rating"] == 3 else 3), where, f"a Tier the rating allows for {n['name']}")
            _need(n["type"] != "Legend" or r["rating"] == 3, where, f"a great relic for the legend power {n['name']}")
            _need(n["type"] != "Upgrade" or n["upgrades"] in names, where, f"the power {n['name']} upgrades")
            for g in n["needs"]:
                for a in g:
                    _need(a["t"] is None and a["n"] in names, where, f"the power '{a['n']}' that {n['name']} needs")
        r["powers"] = powers
        relics.append(r)
    _need(len({r["name"] for r in relics}) == len(relics), CATALOGUE_PAGE, "unique relic names")
    return {"legendCost": int(lm.group(1)), "materials": materials, "samples": relics}


def parse_wonders(docs):
    """wonders.md: every table with the columns Wonder | What it does | The catch, by its heading."""
    out = []
    for group, body in sections(read(docs, "wonders.md"), 2):
        rows = table(body)
        if rows and rows[0] == ["Wonder", "What it does", "The catch"]:
            out += [{"name": plain(n), "group": plain(group), "text": plain(t), "catch": plain(c)} for n, t, c in rows[1:]]
    _need(out and len({w["name"] for w in out}) == len(out), "wonders.md", "the tables of wonders, with unique names")
    return out


# ---------------------------------------------------------------- Gear and the rest

def parse_equipment(docs):
    text = read(docs, "equipment.md")
    secs = dict(sections(text, 2))
    sizes = []
    for size, ex, hit, edge in table(secs["Weapons"])[1:]:
        sizes.append({"name": plain(size), "examples": plain(ex), "edge": int(edge.replace("+", "")),
                      "hit": int(hit.replace("+", ""))})
    tags = [{"name": plain(t), "text": plain(e)} for t, e in table(secs["Weapon tags"])[1:]]
    _need("Attack tags" in secs, "equipment.md", "the Attack tags section")
    atags = [{"name": plain(t), "text": plain(e)} for t, e in table(secs["Attack tags"])[1:]]
    _need([a["name"] for a in atags] == list(ATTACK_TAGS), "equipment.md", "the attack tags " + ", ".join(ATTACK_TAGS))
    samples = []
    for row in table(secs["Example weapons"])[1:]:
        kinds = [plain(x) for x in row[3].split(",") if plain(x) not in ("", "—")]
        _need(all(k in ATTACK_TAGS for k in kinds), "equipment.md", f"the Kind of example weapon {plain(row[0])}")
        samples.append({"name": plain(row[0]), "size": plain(row[1]), "tags": [plain(x) for x in row[2].split(",")],
                        "kinds": kinds})
    armour = []
    for w, g, c in table(secs["Armour"])[1:]:
        wm = re.match(r"\*\*(\w+)\*\*\s*\((.+)\)", w)
        armour.append({"name": wm.group(1), "examples": wm.group(2), "armor": int(g.replace("+", "")),
                       "cost": plain(c) if c.strip() != "—" else ""})
    armour_tags = [{"name": plain(t), "text": plain(e)}
                   for t, e in table(secs["Armour"].split("one **tag**", 1)[1])[1:]]
    consumables = [dict(zip(("name", "slot"), named_slot(i)), text=plain(e), rare=e.rstrip().endswith("*Rare*")) for i, e in table(secs["Consumables"])[1:]]
    # devil liquor and medicine: the same, with what they need in Resources; "rare" ones are never simply bought
    _need("### Devil liquor" in secs["Consumables"] and "### Rare medicine" in secs["Consumables"], "equipment.md", "the liquor and medicine tables")
    subs = dict(sections(secs["Consumables"], 3))
    liquor = [dict(zip(("name", "slot"), named_slot(i)), text=plain(e), liquor=True, rare=plain(r) not in "123") for i, r, e in table(subs["Devil liquor"])[1:]]
    medicine = [dict(zip(("name", "slot"), named_slot(i)), text=plain(e), rare=True) for i, e in table(subs["Rare medicine"])[1:]]
    _need(liquor and medicine, "equipment.md", "the liquor and medicine tables")
    consumables += liquor + medicine
    _need(len(sizes) == 3 and tags and samples and armour and armour_tags and consumables, "equipment.md", "the gear tables")
    return {"sizes": sizes, "tags": tags, "attackTags": atags, "samples": samples, "armour": armour, "armourTags": armour_tags,
            "consumables": consumables}


def parse_beyond(docs):
    text = read(docs, "beyond-combat.md")
    secs = dict(sections(text, 2))
    rows = table(secs["Actions"])
    _need(rows and rows[0][:3] == ["Action", "Covers", "Usual Attribute"], "beyond-combat.md", "the action table")
    actions = [{"name": plain(a), "text": plain(c), "attribute": plain(u)} for a, c, u in rows[1:]]
    mm = re.search(r"outside resources: \*\*(.+?)\*\*, and \*\*(.+?)\*\* \((.+?)\)", secs["Merits"])
    _need(mm, "beyond-combat.md", "the Merit list")
    merits = [plain(x) for x in mm.group(1).split(",")] + [plain(mm.group(2))]
    _need(len(actions) == 10, "beyond-combat.md", "the ten actions")
    names = [a["name"] for a in parse_attributes(docs)]
    for a in actions:
        _need(a["attribute"] in names, "beyond-combat.md", f"a known usual Attribute for {a['name']}")
    return actions, merits


def parse_scars(docs):
    body = dict(sections(read(docs, "combat.md"), 3)).get("Scars", "")
    rows = table(body)
    _need(rows and rows[0] == ["Scar", "What it costs you", "How it clears"] and len(rows) == 10, "combat.md", "the table of Scars")
    return [{"name": plain(n), "cost": plain(c), "clear": plain(w)} for n, c, w in rows[1:]]


def parse_attributes(docs):
    body = dict(sections(read(docs, "characters.md"), 2)).get("Attributes", "")
    rows = table(body)
    _need(rows and rows[0][:5] == ["Attribute", "Group", "Covers", "At 3 dots", "At 5 dots, from Tier III"],
          "characters.md", "the Attribute table")

    def perk(cell, dots, tier):
        m = re.match(r"\*\*(.+?)\.\*\* (.+)$", cell.strip())
        _need(m, "characters.md", "an Attribute perk as **Name.** Text")
        return {"name": plain(m.group(1)), "text": plain(m.group(2)), "dots": dots, "tier": tier}

    attrs = [{"name": plain(a), "group": plain(g), "text": plain(c), "perks": [perk(p3, 3, 1), perk(p5, 5, 3)]}
             for a, g, c, p3, p5 in rows[1:]]
    _need(len(attrs) == 6 and {a["group"] for a in attrs} == {"Body", "Spirit"}, "characters.md", "six Attributes in Body and Spirit")
    return attrs


def parse_xp(docs):
    text = read(docs, "trees.md")
    m = re.search(r"\*\*(\d+)\*\* for Tier II, \*\*(\d+)\*\* for III, \*\*(\d+)\*\* for IV, \*\*(\d+)\*\* for V", text)
    _need(m, "trees.md", "the Tier XP thresholds")
    c = re.search(r"\*\*At creation\*\*: (\d+) XP", text)
    _need(c, "trees.md", "the creation XP")
    return {"creation": int(c.group(1)), "thresholds": [0] + [int(x) for x in m.groups()]}


MEET_PAGE = "where-styles-meet.md"
MEET = "Where Styles Meet"
ANY_TRICK = "any Tier I trick"  # of the Shadow Arts: whichever one they know


def parse_meet(docs, trees):
    """Where Styles Meet: abilities that need one named ability from each of two styles and
    belong to neither. Shaped like a tree with no Form, no capstone and no picture, and kept
    out of "trees"; the creator saves what is known under the page's name."""
    by, nodes = {t["name"]: t for t in trees}, []
    taken = {n["name"] for t in trees for n in t["nodes"]}
    for bi, (head, body) in enumerate(x for x in sections(read(docs, MEET_PAGE), 2) if x[0].startswith("Tier ")):
        rows = table(body)
        _need(rows and rows[0] == ["Tier", "Ability", "Type", "Needs", "Effect"], MEET_PAGE, f"the table of {head}")
        for tier, name, typ, needs, eff in rows[1:]:
            name, tc, groups = plain(name), type_cell(typ), _needs(needs)
            _need("Tier " + tier.strip() == head, MEET_PAGE, f"{name} under its own Tier")
            _need(tc and tc[0] in TYPES and name not in taken, MEET_PAGE, f"the type and a name of its own for {name}")
            _need(len(groups) == 2, MEET_PAGE, f"one ability from each of two styles for {name}")
            n = {"name": name, "tier": roman(tier.strip()), "branch": bi, "type": tc[0], "slot": tc[1], "cost": tc[2], "upgrades": tc[3], "text": plain(eff)}
            styles = []
            for g in groups:  # "A or B (Style)": the style of the last one is every one's
                t = by.get(g[-1]["t"])
                _need(t and t["kind"] == "style" and t["name"] not in styles, MEET_PAGE, f"two different styles for {name}")
                styles.append(t["name"])
                for a in g:
                    a["t"] = t["name"]
                    if a["n"] == ANY_TRICK and t.get("clans"):
                        a["trick"] = 1
                        continue
                    k = next((x for x in t["nodes"] if x["name"] == a["n"]), None)
                    _need(k and k["tier"] <= n["tier"], MEET_PAGE, f"'{a['n']}' in {t['name']}, no later than {name}")
            n["needs"], n["styles"] = groups, styles
            # the style whose Form it works in, if only one: the one it upgrades, or whose Drift, Lessons or beast it speaks of
            for t in styles:
                f = by[t]["form"]["name"]
                if n["upgrades"] == f or n["type"] != "Upgrade" and own_form(t, f, n):
                    n["form"] = t
            _need(n["type"] != "Upgrade" or n.get("form"), MEET_PAGE, f"the Form that {name} upgrades")
            if tc[4]:
                n["tag"] = tc[4]
            box = weapon_box(n, [])
            if not box and n["type"] == "Upgrade" and by[n["form"]]["needs"].startswith("Unarmed") and " gun " not in n["text"]:
                box = ["Blunt" if " is Blunt" in by[n["form"]]["form"]["text"] else "Unarmed"]  # as in that style's own tree
            if box:
                n["weapon"] = box
            nodes.append(n)
    _need(nodes, MEET_PAGE, "the abilities")
    return {"name": MEET, "kind": "meet", "tagline": "Abilities that need one from each of two styles.", "needs": "",
            "branches": [{"name": "Tier " + r, "theme": "", "keystone": None} for r in ("II", "III")], "nodes": nodes}


def looks(docs):
    """The models a character can wear, [[key, name]], from the list in play.js (ALL in LOOKS)."""
    with open(os.path.join(docs, "assets", "play.js"), encoding="utf-8") as fh:
        m = re.search(r"^  var LOOKS = .*\n    var ALL = (\[\[.*\]\]);$", fh.read(), re.M)
    if not m:
        raise RulesFormatError("creator_data: could not read the list of models (ALL in LOOKS, on one line) from docs/assets/play.js")
    return json.loads(m.group(1))


def build(docs):
    discs, plays = parse_disciplines(docs)
    paths = parse_paths(docs)
    for p in paths:
        p["plays"] = plays.get(p["name"], "")
    actions, merits = parse_beyond(docs)
    styles = parse_trees(docs, "styles.md", "style")
    art = parse_art(docs)
    art["freeWords"] = art_discipline_rules(discs, art)
    words = {v["name"] for v in art["verbs"]} | {s["name"] for s in art["subjects"]}
    link_trees(styles, lambda t: "styles.md", words)
    _need(len(styles) >= 20, "styles.md", "the martial style trees")
    shapes = _tree_shapes()
    for t in styles:
        wide, tall = shapes.layouts(t)
        t["layout"] = _compact_layout(wide, shapes, t["name"])
        if tall:
            t["tall"] = _compact_layout(tall, shapes, t["name"] + " tall")
    return {
        "paths": paths,
        "origins": parse_origins(docs),
        "disciplines": discs,
        "trees": styles,
        "meet": parse_meet(docs, styles),
        "art": art,
        "equipment": parse_equipment(docs),
        "relics": parse_relics(docs),
        "wonders": parse_wonders(docs),
        "attributes": parse_attributes(docs),
        "scars": parse_scars(docs),
        "actions": actions,
        "merits": merits,
        "xp": parse_xp(docs),
        "legacyNodes": _legacy(),
        "models": looks(docs),
    }


_tree_art = {}  # the big pictures behind the trees, {path in the site: svg}


def _compact_layout(L, shapes, name=""):
    """Only what the creator draws: box and chip rectangles, lines, Tier rows and
    branch names (the text comes from the node data)."""
    r = lambda v: int(round(v))
    out = {
        "w": L["w"], "h": L["h"],
        "boxes": {k: [r(b["x"]), r(b["y"]), r(b["w"]), r(b["h"])] for k, b in L["boxes"].items()},
        "chips": {k: [r(c["x"]), r(c["y"]), r(c["w"]), r(c["h"]), c["host"]] + ([c["lines"], c["pill"]] if c.get("pill") else []) for k, c in L["chips"].items()},
        "edges": [[e["from"], e["to"], 1 if e["dotted"] else 0, 1 if e["gold"] else 0,
                   shapes.compact(e["d"])] for e in L["edges"]],
        "rows": [[x["tier"], r(x["y"]), r(x["h"])] for x in L["rows"]],
        "heads": [[h["name"], r(h["x"]), r(h["y"])] for h in L["heads"]],
    }
    if L.get("shape"):  # a tree with a picture of its own
        out.update(shape=L["shape"], look=shapes.css_vars(L["look"]), disc=L["disc"], names=L["names"], min=L["min"],
                   wedges=L.get("wedges"), art=_art_link(L, name) if L["shape"] in ("figure", "flake", "slash", "gate", "bow", "eight", "oak", "rain", "swings") else L["art"], over=L["over"], marks=[[k, r(x), r(y)] for k, x, y in L["marks"]])
        if L.get("inside"):
            out["inside"] = L["inside"]
    return out


def _art_link(L, name):
    """The picture behind a tree, as a file of its own: together they'd double the size of the
    builder's page. on_post_build writes them."""
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {L["w"]} {L["h"]}" width="{L["w"]}" height="{L["h"]}">{L["art"]}</svg>')
    path = "assets/tree-art/" + re.sub(r"[^a-z0-9]+", "-", name.lower()) + ".svg"
    _tree_art[path] = svg
    return f'<image href="../../{path}?v={hashlib.md5(svg.encode()).hexdigest()[:8]}" width="{L["w"]}" height="{L["h"]}" decoding="sync"/>'


def _tree_shapes():
    """hooks/tree_shapes.py (shared with tools/tree-diagrams/make.py)."""
    import importlib.util

    path = posixpath.join(posixpath.dirname(posixpath.abspath(__file__)), "tree_shapes.py")
    spec = importlib.util.spec_from_file_location("tree_shapes", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _legacy():
    """Old node ids ("branch-row" in the 14-node trees) to node names, so
    characters saved before the redesign still load. Also maps renamed
    node names (old name -> new name)."""
    with open(posixpath.join(posixpath.dirname(posixpath.abspath(__file__)), "legacy_node_ids.json"), encoding="utf-8") as fh:
        return json.load(fh)


_versions = {}


def _hash(docs, rel):
    import hashlib

    with open(posixpath.join(docs, rel), "rb") as fh:
        return hashlib.sha1(fh.read()).hexdigest()[:10]


def _sibling(name):
    """Another module in hooks/: ability_fx (what play mode reads from each
    ability's rules text), foe_attacks (what each foe attacks with)
    or foe_blocks (every foe's stat block)."""
    import importlib.util

    path = posixpath.join(posixpath.dirname(posixpath.abspath(__file__)), name + ".py")
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_fx_blob = ""
_says_blob = ""
_foes_blob = ""
_blocks_blob = ""
_items_blob = ""
_clans_blob = ""
_notes_blob = ""
_words_blob = "[]"
_app_words_blob = "[]"  # with the words on a weapon in the shop and the bags
_word_pages_skipped = set()


def _fx_script(up):
    rel = "assets/keywords.js"  # the notes over the tutorials' rules words
    return (f'<script type="application/json" id="ksbd-keywords">{_app_words_blob}</script><script src="{up}{rel}?v={_versions[rel]}"></script>'
            f'<script type="application/json" id="ksbd-play-fx">{_fx_blob}</script>'
            f'<script type="application/json" id="ksbd-play-foes">{_foes_blob}</script>'
            f'<script type="application/json" id="ksbd-play-blocks">{_blocks_blob}</script>'
            f'<script type="application/json" id="ksbd-play-items">{_items_blob}</script>'
            f'<script type="application/json" id="ksbd-play-clans">{_clans_blob}</script>'
            f'<script type="application/json" id="ksbd-play-says">{_says_blob}</script>')


def on_config(config, **kwargs):
    global _data, _fx_blob, _foes_blob, _blocks_blob, _items_blob, _clans_blob, _notes_blob, _words_blob, _app_words_blob, _word_pages_skipped, _says_blob
    _data = build(config["docs_dir"])
    # how each Discipline plays, in a line, for the party screen
    _says_blob = json.dumps({d["name"]: d["plays"] for d in _data["disciplines"]}, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # the drawn icon of each Discipline ability, for the app's builder (creator-look.js)
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ability_icons.json"), encoding="utf-8") as fh:
        icons = json.load(fh)
    _data["icons"] = {"url": "../../assets/ability-icons.svg?v=" + _hash(config["docs_dir"], "assets/ability-icons.svg"), "types": icons["types"], "abilities": icons["abilities"]}
    fx, _ = _sibling("ability_fx").compile_all(_data)
    _sentences(_data)  # only now: ability_fx reads the rules' own wording
    # play mode runs the full and part ones and marks the unread ones on the
    # stat card; one with nothing to do in a fight is only named
    fx = {k: v if v["s"] != "story" else {"s": "story", "t": v["t"]} for k, v in fx.items()}
    _fx_blob = json.dumps(fx, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    foes = _sibling("foe_attacks").load(config["docs_dir"], ATTACK_TAGS)
    _foes_blob = json.dumps(foes, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # the hidden clans of the Shadow Arts, for the hero panel
    clans = [c for t in _data["trees"] for c in t.get("clans", [])]
    _clans_blob = json.dumps(clans, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # every stat block and what play mode does with each move, for the fight builder
    blocks = _sibling("foe_blocks").compile_all(config["docs_dir"])
    _blocks_blob = json.dumps(blocks, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # the app's patch notes, from patch-notes/ beside docs/
    notes = _sibling("patch_notes").load(os.path.join(os.path.dirname(config["config_file_path"]), "patch-notes"))
    _notes_blob = json.dumps(notes, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # what Sealed, Burst and the like mean, for the notes over them
    words = _sibling("keywords")
    said = words.load(config["docs_dir"])
    _words_blob = json.dumps(said, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    _app_words_blob = json.dumps(said + words.gear(config["docs_dir"]), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    _word_pages_skipped = words.SKIP_PAGES
    # the one-use items, weapons and relics a game master can hand out
    _items_blob = json.dumps(_sibling("play_items").build(_data), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    for rel in ("assets/extra.css", "assets/look.css", "assets/site-nav.js", "assets/keywords.js", "assets/creator.css", "assets/creator.js", "assets/creator-look.css", "assets/creator-look.js", "assets/creator-tutorial.css", "assets/creator-tutorial.js", "assets/play.css", "assets/play-maps.js", "assets/play-moves.js", "assets/play-monsters.js", "assets/play-fights.js", "assets/play-items.js", "assets/play-arena.js", "assets/play-pics.js", "assets/play-gm.js", "assets/play-story-map.js", "assets/play-crew-story.js", "assets/play-stories.js", "assets/play-campaign.js", "assets/play-together.js", "assets/play.js", "assets/play-app.css", "assets/play-gm.css",
                "assets/play-tutorial.css", "assets/play-tutorial.js", "assets/play-scene.css", "assets/play-scene.js", "assets/play-figures.css", "assets/play-figures.js", "assets/play-sound.js", "assets/play-music.js", "assets/play-game.css", "assets/play-speech.css", "assets/play-speech.js", "assets/play-intro.css", "assets/play-intro.js", "assets/play-notes.css", "assets/play-notes.js", "assets/play-feedback.css", "assets/play-feedback.js", "assets/play-icons.js", "assets/play-wheel-fire.js", "assets/play-wheel.js", "assets/play-title.js", "assets/play-game.js", "assets/play-setup.css", "assets/play-setup.js", "assets/play-dice.js", "assets/play-map3d.js", "assets/hero-icon.js"):
        _versions[rel] = _hash(config["docs_dir"], rel)
    _check_diagrams(config)


def _check_diagrams(config):
    """Warn when a tree diagram no longer matches its rules page."""
    import importlib.util
    import logging
    import os

    script = os.path.join(os.path.dirname(config["config_file_path"]), "tools", "tree-diagrams", "make.py")
    spec = importlib.util.spec_from_file_location("tree_diagrams", script)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    stale = []
    for rel, svg in mod.render(config["docs_dir"]).items():
        path = os.path.join(config["docs_dir"], rel)
        if not os.path.exists(path) or open(path, encoding="utf-8").read() != svg:
            stale.append(rel)
    if stale:
        logging.getLogger("mkdocs.hooks.creator_data").warning(
            "Tree diagrams out of date (%s): run python3 tools/tree-diagrams/make.py", ", ".join(stale))


def _build_version(config):
    """The day and commit the site is built from, for feedback from the app."""
    import subprocess

    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs %h"], cwd=os.path.dirname(config["config_file_path"]), capture_output=True, text=True, timeout=10)
        return out.stdout.strip() if out.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def on_post_page(output, page, config, **kwargs):
    """Add a content hash to our own CSS and JS links, so browsers that cached
    an older copy (GitHub Pages sends max-age=600) fetch the new one."""
    for rel in ("assets/extra.css", "assets/look.css", "assets/site-nav.js"):
        output = output.replace(rel + '"', rel + "?v=" + _versions[rel] + '"')
    src = page.file.src_uri
    if src == CREATOR_APP_PAGE or src.startswith("rules/") and src not in _word_pages_skipped:
        rel = "assets/keywords.js"
        output = output.replace("</body>", f'<script type="application/json" id="ksbd-keywords">{_words_blob}</script><script src="{"../" * page.url.count("/")}{rel}?v={_versions[rel]}"></script></body>', 1)
    if page.file.src_uri in CREATOR_PAGES:
        sheets = ("assets/creator.css", "assets/creator-look.css", "assets/creator-tutorial.css") if page.file.src_uri == CREATOR_APP_PAGE else ("assets/creator.css",)
        link = "".join(f'<link rel="stylesheet" href="../../{rel}?v={_versions[rel]}">' for rel in sheets)
        output = output.replace("</head>", link + "</head>", 1)
    if page.file.src_uri == APP_PAGE:
        for rel in ("assets/play.css", "assets/play-figures.css", "assets/play-figures.js", "assets/play-app.css", "assets/play-gm.css", "assets/play-tutorial.css", "assets/play-scene.css", "assets/play-game.css", "assets/play-speech.css", "assets/play-speech.js", "assets/play-intro.css", "assets/play-intro.js", "assets/play-notes.css", "assets/play-notes.js", "assets/play-feedback.css", "assets/play-feedback.js", "assets/play-icons.js", "assets/play-wheel-fire.js", "assets/play-wheel.js", "assets/play-title.js", "assets/play-game.js", "assets/play-setup.css", "assets/play-setup.js", "assets/play-scene.js", "assets/play-sound.js", "assets/play-music.js", "assets/play-maps.js", "assets/play-moves.js", "assets/play-monsters.js", "assets/play-fights.js", "assets/play-items.js", "assets/play-arena.js", "assets/play-pics.js", "assets/play-gm.js", "assets/play-story-map.js", "assets/play-crew-story.js", "assets/play-stories.js", "assets/play-campaign.js", "assets/play-together.js", "assets/play.js", "assets/play-tutorial.js", "assets/play-dice.js", "assets/play-map3d.js", "assets/hero-icon.js"):
            output = output.replace(rel + '"', rel + "?v=" + _versions[rel] + '"')
        i = output.find('assets/play.js?v=')
        j = output.rfind("<script", 0, i)
        if i < 0 or j < 0:
            raise RulesFormatError(f"creator_data: {APP_PAGE} lost its play.js script tag")
        output = output[:j] + _fx_script("../") + output[j:]
        output = output.replace('<div id="ksbd-play" ', f'<div id="ksbd-play" data-version="{_build_version(config)}" ', 1)
        # before the scripts: play-notes.js reads it as the app starts
        output = output.replace("<noscript>", f'<script type="application/json" id="ksbd-play-notes">{_notes_blob}</script><noscript>', 1)
    if page.file.src_uri == PLAY_PAGE:
        link = "".join(f'<link rel="stylesheet" href="../../{rel}?v={_versions[rel]}">' for rel in ("assets/play.css", "assets/play-gm.css", "assets/play-tutorial.css", "assets/play-scene.css"))
        link += f'<link rel="ksbd-dice" id="ksbd-dice" href="../../assets/play-dice.js?v={_versions["assets/play-dice.js"]}">'
        output = output.replace("</head>", link + "</head>", 1)
    return output


def on_post_build(config, **kwargs):
    for rel, svg in _tree_art.items():
        path = os.path.join(config["site_dir"], *rel.split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(svg)


def on_page_content(html, page, **kwargs):
    if page.file.src_uri == PLAY_PAGE:
        if PLAY_PLACEHOLDER not in html:
            raise RulesFormatError(f"creator_data: {PLAY_PAGE} lost its script placeholder")
        return html.replace(PLAY_PLACEHOLDER, _fx_script("../../") + "".join(
            f'<script src="../../{rel}?v={_versions[rel]}"></script>' for rel in ("assets/hero-icon.js", "assets/play-scene.js", "assets/play-sound.js", "assets/play-music.js", "assets/play-maps.js", "assets/play-moves.js", "assets/play-monsters.js", "assets/play-fights.js", "assets/play-items.js", "assets/play-arena.js", "assets/play-pics.js", "assets/play-gm.js", "assets/play-story-map.js", "assets/play-crew-story.js", "assets/play-stories.js", "assets/play-campaign.js", "assets/play-together.js", "assets/play.js", "assets/play-tutorial.js")))
    if page.file.src_uri not in CREATOR_PAGES:
        return html
    if PLACEHOLDER not in html:
        raise RulesFormatError(f"creator_data: {page.file.src_uri} lost its data placeholder")
    blob = json.dumps(_data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # its look, its settings and the guided lesson belong to the fight app's copy
    scripts = ("assets/play-icons.js", "assets/creator-look.js", "assets/hero-icon.js", "assets/creator.js", "assets/creator-tutorial.js") if page.file.src_uri == CREATOR_APP_PAGE else ("assets/hero-icon.js", "assets/creator.js")
    script = "".join(f'<script src="../../{rel}?v={_versions[rel]}"></script>' for rel in scripts)
    return html.replace(PLACEHOLDER, f'<script type="application/json" id="ksbd-creator-data">{blob}</script>{script}')


if __name__ == "__main__":
    import sys

    print(json.dumps(build(sys.argv[1] if len(sys.argv) > 1 else "docs"), indent=1, ensure_ascii=False))
