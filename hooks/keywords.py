"""What the game's words mean, for the notes that open over them.

docs/assets/keywords.js underlines words such as Sealed, Burst and Drift on the
rules pages and in the character creator, and says what each does when it's
pointed at. The meanings are read from the rules, so they're written once:

- statuses, areas, gambits, features and turn slots: their tables in docs/rules/combat.md
- weapon and attack tags: their tables in docs/rules/equipment.md
- the rest: the tables in docs/rules/quick-reference.md
- a martial style's own words: the rules under its Form in docs/rules/styles.md

A new status, tag or gambit needs nothing here. Another word from the quick
reference is added to WORDS, and a style's word to STYLES, each with the
spellings to look for. The build stops if the rule it's read from has gone.

gear() has the words on a weapon in the app's shop and bags: its size, tags, kind and
colour, from equipment.md. When the app's fights start or stop doing what a weapon tag
says, change IN_APP (and TAGS in play-items.js, for what the arena sells).
"""
import os
import re

# Pages under rules/ that explain these words themselves, or have none to explain.
SKIP_PAGES = {"rules/quick-reference.md", "rules/character-sheet.md", "rules/play.md", "rules/design-status.md", "rules/to-do.md"}
# the row in "What the words mean": the spellings that open it
WORDS = {
    "Armor": ["Armor"], "Bloodied": ["bloodied", "Bloodied"], "Boon, curse": ["boon", "boons", "curse", "curses"], "Clash": ["clash", "clashes"],
    "Crit": ["crit", "crits"], "Debt": ["Debt"], "Declared": ["Declared"], "Defense": ["Defense"], "Doom": ["Doom"], "Guard": ["Guard"], "Halo": ["Halo"],
    "Interrupt": ["interrupt", "interrupts"], "Mob, elite, Legend": ["mob", "mobs", "elite", "elites", "Legend", "Legends"], "Scale": ["Scale"], "Scar": ["Scar", "Scars"],
    "Capstone": ["capstone", "capstones"], "Core trait": ["Core trait", "core trait"], "Form": ["Form", "Forms"], "Gambit": ["gambit", "gambits"],
    "Keystone": ["keystone", "keystones"], "Loadout": ["loadout"], "Long rest": ["long rest", "Long rest"], "Mastery": ["Mastery", "mastery", "masteries"],
    "Push, pull": ["push", "pushes", "pushed", "pull", "pulls", "pulled"], "Resonant": ["Resonant", "resonant"], "Rung": ["Rung", "rung"], "Signature": ["Signature"],
    "Sorcery": ["sorcery", "Sorcery"], "Stance": ["stance", "Stance"], "Talent": ["talent", "talents", "Talents"], "Threshold": ["threshold"], "Ideal": ["Ideal", "Ideals"], "Burden": ["Burden", "Burdens"],
    "Vigor": ["Vigor", "vigor"], "Wager": ["wager", "wagers", "wagered"], "Will": ["your Will", "Your Will", "their Will", "second Will"], "Wound": ["Wound", "Wounds"],
}
# on nearly every line, so they're underlined once a page
BASICS = {"Flame": ["Flame"], "Tier": ["Tier", "Tiers"], "Band": ["band", "bands"]}
# rows that may leave the quick reference without stopping the build
MAY_GO = {"Keystone"}
# the badges on an ability: what kind it is
TYPES = {"Active": "Active", "Passive": "Passive", "Gambit": "Gambit", "Interrupt": "Interrupt", "Upgrade": "Upgrade", "Stance": "Stance", "Form": "Form", "Capstone": "Capstone", "Keystone": "Keystone", "Rung": "Rung"}
# the scene's features (combat.md): the spellings, longest first
FEATURES = {
    "Cover": ["light cover", "heavy cover", "full cover", "cover", "Cover"], "High ground": ["high ground"],
    "Difficult": ["Difficult ground", "difficult ground", "Difficult features", "difficult features", "Difficult", "difficult"],
    "Hazard": ["hazard", "hazards", "Hazard", "hazardous"], "Concealment": ["Concealment"],
}
# A style's own words, looked for only where that style is on show:
# style: [(name, spellings, the bold label its rule starts with, sentences to take)],
# or [(label, up to which sentence, sentences to skip)] when it takes more than one rule
STYLES = {
    "Pankrash Circle Fighting": [("Still", ["Still", "Stillness"], "Stillness", 2), ("The Turn", ["the Turn", "The Turn", "a Turn"], [("The Turn", 1, 0), ("Enough", 2, 0), ("Too little", 1, 0)], 0)],
    "Empty Palms": [("Palm of air", ["palm of air", "palms of air"], "Aligned Meridians", 4)],
    "Krayu Mat": [
        ("True form", ["true form", "stage", "stages"], "The true form", 3), ("Wings", ["Wings"], "1. Wings", 1), ("Eyes", ["your Eyes"], "2. Eyes", 1), ("Crown", ["your Crown"], "3. Crown", 1),
        ("Soul", ["your Soul"], "4. Soul", 2), ("Whole Form", ["Whole Form"], "5. Whole Form", 1)],
    "Pattram Sword Hand": [("Breath", ["breath", "breaths"], [("Sword Hand", 3, 1)], 0), ("Winded", ["winded"], "Winded", 1)],
    "Leisure Kicks": [("Contempt", ["Contempt"], "Contempt", 4), ("The killing blow", ["killing blow", "killing blows"], "The killing blow", 2)],
    "Head of John": [("Just a head", ["just a head"], "Just a head", 4), ("With your head", ["with your head"], "With your head", 1)],
    "Demon Flips the Cart": [
        ("The fire", ["the fire", "The fire", "fire"], "Light the fire", 2), ("Fuel", ["Fuel"], "Fuel", 4), ("Eat", ["Eat", "meal", "meals"], "Eat", 2)],
    "Flying Snow": [("Drift", ["Drift"], "Drift", 3), ("The crash", ["crash", "crashes"], "The crash", 2), ("Solid", ["solid"], "Solid", 1)],
    "Shivering Arrow": [("Judge", ["Judge", "judge", "judged"], "Judge", 2), ("Draw", ["Draw", "Draws"], "Draw", 2), ("Hold", ["Hold"], [("Draw", 2, 0)] + [(f"Hold {h}", 1, 0) for h in ("1, the string sings", "2, your foe knows", "3, the air shivers", "4, stone stops mattering")], 0), ("Letting go", ["let go", "lets go", "letting go"], "Letting go", 2)],
    "Twenty Five Purities Path": [
        ("Clarity", ["Clarity"], [("Clarity", 1, 0), ("What you see in them", 1, 0), ("What you see in yourself", 1, 0)], 0), ("The eye that can't close", ["the eye"], "What you see in yourself", 2), ("Clear moment", ["clear moment"], "A clear moment", 2), ("Unmarked", ["unmarked"], "Unmarked", 2)],
    "The Shadow Arts": [
        ("Trick", ["trick", "tricks"], "Tricks", 2), ("Fresh or known", ["fresh", "First time", "known"], "Fresh or known", 2), ("Obsession", ["obsession"], "Your obsession", 2)],
    "Sword Souls": [("Orbit damage", ["orbit damage"], "Orbit damage", 2)],
    "Diamond Soul": [("Gem Skin", ["Gem Skin", "gem skin"], "Gem Skin", 3)],
    "Pilgrim Fist": [("Mile", ["Mile", "Miles"], "Road Stance", 2), ("Lesson", ["Lesson", "Lessons"], [("Road Stance", 3, 2), ("Lessons", 2, 0)], 0), ("Song", ["song", "songs"], "Songs", 1)],
    "Murderous Blade": [("Hunger", ["Hunger"], "Drinking Edge", 3)],
    "Howl of the Cursed": [
        ("Hide", ["Hide"], [("Cursed Flesh", 3, 1)], 0), ("Savage", ["savage"], "Savage", 2), ("Beast", ["beast"], "Cursed Flesh", 2), ("Trigger", ["trigger"], "Changing", 2), ("Craving", ["craving"], "The craving", 2)],
    "Vertigo Bullet": [("Vertigo", ["Vertigo"], [("Counting it", 1, 0), ("Barrel to the Chest", 2, 1)], 0), ("Circle", ["circle", "circling"], "Circling", 2)],
    "Rider of the Endless Path": [("Speed", ["Speed"], "Two Bodies, One Road", 3), ("Mount", ["mount"], "The bond", 2)],
    "Invincible Heavy Crashing Wave": [("Depth", ["Depth"], [("Depth", 3, 0), ("The wave", 2, 1)], 0), ("Baggage", ["Baggage"], "Baggage", 1), ("Drink", ["Drink"], "Drink", 2), ("The wave", ["the wave", "The wave", "wave"], "The wave", 3)],
    "Five Elements Internal Technique": [(f"Seal: {e}", [e], e, 1) for e in ("Wood", "Fire", "Earth", "Metal", "Water")],
    "Fierce Horse Soul": [("Quarry", ["Quarry"], "Relentless Pursuit", 1)],
}
# Words whose rule is spread out or sits in a node, said here in one place: (name, spellings, where, meaning)
SAID = [
    ("Guilty", ["Guilty"], "", "A mark on a foe. A Wall of Throne gives it to foes that attack them or an ally at Close to them, and a few other abilities give it too. Some abilities do more against a Guilty foe."),
    ("Concealed", ["concealment"], "", "Being Concealed. Attacks against you from Short or further take a curse until you attack."),
    ("Free move", ["free move"], "", "The one band you can move each turn without spending an action. If a foe is at Close with you, moving away takes an action as well (Withdraw)."),
    ("Lackeys", ["lackey", "lackeys", "Lackeys"], "", "The mob that comes with a Boss and acts on their turn. It has 4 + the Boss's Tier bodies."),
    ("Student", ["your student"], "", "The ally a Master has chosen to teach. They get +1 to hit with Strikes against foes the Master has just attacked."),
    ("The Line", ["The Line", "the Line"], "The Art of Cutting", "Stacks against one foe, gained by Pressing it (Clean Line, Ahead of the Blade). You lose them if you Press a different one. Your next Bladed Strike against that foe deals 1 more damage for each stack, then you lose them all, hit or miss."),
    ("Limit", ["limit"], "Ki Rata", "The most Flame you can safely put into a Strike or a Ki Rata technique: 3 + your Resolve. You take 1 damage for each Flame past it, hit or miss, whatever your Armor."),
    ("Burning empty", ["burning empty"], "Demon Flips the Cart", "Your fire is lit and you have no Fuel. It eats you instead: at the end of each of your turns you lose HP equal to twice your Tier, and nothing can stop it."),
    ("Flurry", ["flurry"], "Empty Palms", "Once on each of your turns, when you Strike one foe, you throw 2 palms (Flurry of Palms). The first is your Strike. The other rolls its own d20 against any foe in reach, and deals 2 damage if it hits."),
    ("The oath", ["oath"], "Medicine Palm", "Any foe you drop in this Form is knocked out, not killed. Using a gambit or an active from the Forbidden Points branch breaks it until the end of your next long rest."),
    ("Forbidden Point", ["Forbidden Point", "Forbidden Points"], "Medicine Palm", "Any gambit or active in the Forbidden Points branch. Using one breaks your oath, whether it hits or misses."),
    ("Mercy", ["Mercy"], "Medicine Palm", "You get it when you drop a foe or put one to sleep while your oath is whole. The next time you heal with this style, you or one ally regains your Tier more. You hold one at a time."),
    ("Marked", ["Marked"], "The Shadow Arts", "The foe you've chosen with a Wasp trick or the Wasp's obsession. Some abilities work only on a Marked foe."),
    ("Stored breath", ["breath"], "Fierce Horse Soul", "You store it at the end of your turns while you can see your Quarry, up to your Tier. When your Strike hits your Quarry, you can let it all go for 1 more damage each."),
    ("Seal", ["seal", "seals"], "Five Elements Internal Technique", "You have one for each element. When a hit damages you, you can break the seal of its element to take 1 less damage. Each breaks once a fight, and they mend after it."),
]
# their row already says when they end
OWN_END = ("Bleeding", "Concealed", "Disarmed", "Exposed", "Overextended", "Poison of the Hilt", "Poisoned", "Total Concentration")
# weapon tags the app's fights don't run, or not as the rules have them
IDLE = "It does nothing in the app's fights yet."
IN_APP = {
    "Chopping": IDLE, "Concealable": IDLE, "Defensive": IDLE, "Worn": IDLE,
    "Gun": "In the app's fights nobody turns bullets aside this way.",
    "Hooked": "In the app's fights the Hook gambit still costs the full 3 Flame.",
    "Pulling": "In the app's fights a melee weapon with it still reaches only Close.",
}
LASTS = "Lasts until the end of the target's next turn, unless the ability says otherwise."


def _plain(text):
    text = re.sub(r"\s*\((?:see )?\[[^\]]+\]\([^)]*\)[^()]*\)", "", text)  # "(see [Bleeding](#bleeding))"
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text).replace("*", "")
    text = re.sub(r",? \((?:see )?below\)|\s*\{ #[^}]*\}", "", text).strip()
    return text if text.endswith((".", "!", "?")) else text + "."


def _read(docs, page):
    with open(os.path.join(docs, "rules", page), encoding="utf-8") as fh:
        return fh.read()


def _rows(docs, page, heading):
    """{first cell: the other cells} of the first table with this header row."""
    m = re.search(r"^" + re.escape(heading) + r".*\n\|[ \-|]+\n((?:\|.*\n?)+)", _read(docs, page), re.M)
    if not m:
        raise ValueError(f"keywords: rules/{page} has no table that starts {heading!r}")
    out = {}
    for line in m.group(1).splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split(" | ")]
        out[cells[0].replace("*", "")] = cells[1:]
    return out


def _rule(text, label, n, where, skip=0):
    """The sentences up to the nth of the rule that starts with this bold label: "- **Drift.** Each band..."."""
    m = re.search(r"^(?:- )?(?:\*\*(?:Form|Practice):\*\* )?\*\*" + re.escape(label) + r"\.?\*\*(.*)$", text, re.M)
    if not m:
        raise ValueError(f"keywords: {where} has no rule that starts with **{label}**")
    body = _plain(re.sub(r"^ (?:\([a-z]+\))?(?:· [A-Z][A-Za-z +]*)?[.:]? ?|^[:.] ", "", m.group(1)))
    body = " ".join(re.split(r"(?<=[.!?:]) (?=[A-Z])", body)[skip:n]).rstrip(":")
    if re.match(r"Hold \d", label):
        return f"{label[:6]}: {body[0].lower()}{body[1:]}"
    return f"{label} {body}" if body.startswith("is ") else body[0].upper() + body[1:]


def load(docs):
    """[{n: name, k: kind, t: meaning, w: spellings, l: a last line, in: the style or
    Discipline it belongs to, c: the badge it's looked for in, one: once a page}]"""
    out = []

    def add(name, kind, text, spellings, **more):
        out.append({"n": name, "k": kind, "t": _plain(text), "w": spellings, **{a: b for a, b in more.items() if b}})

    for name, c in _rows(docs, "combat.md", "| Status | Effect |").items():
        add(name, "status", c[0], [name], l="" if name in OWN_END else LASTS)
    for name, c in _rows(docs, "combat.md", "| Area | Who it hits |").items():
        add(name, "area", c[0], [name])
    for name, c in _rows(docs, "quick-reference.md", "| Band | Means |").items():
        add(name, "distance", c[0], [name])
    words = _rows(docs, "quick-reference.md", "| Word | Meaning |")
    for table, one in ((WORDS, 0), (BASICS, 1)):
        for name, spellings in table.items():
            if name in words:
                add(name, "word", words[name][0], spellings, one=one)
            elif name not in MAY_GO:
                raise ValueError(f"keywords: rules/quick-reference.md no longer explains {name!r}")
    for badge, name in TYPES.items():
        if name in words:
            add(name, "word", words[name][0], [badge], c="type")
    for name, c in _rows(docs, "quick-reference.md", "| Action | What you do |").items():
        if name != "Gambit":
            more = {"Press": ["Presses", "Pressed", "Pressing"], "Strike": ["Strikes"], "Rescue": ["Rescues", "Rescued"]}.get(name, [])
            add(name, "action", c[0], [name] + more, one=int(name in ("Press", "Strike")), l=f"Turn slot: {c[1]}.")
    combat = _read(docs, "combat.md")
    add("Withdraw", "action", _rule(combat, "Withdraw", 1, "rules/combat.md"), ["Withdraw"], l="Turn slot: Action + Move.")
    add("Teleport", "action", _rule(combat, "Teleport", 1, "rules/combat.md"), ["teleport", "teleports", "Teleporting", "teleporting"])
    for name, c in _rows(docs, "combat.md", "| Gambit | Flame |").items():
        # Sweep is an area too, and hooks and pulls have other uses
        spell = [name + " gambit"] + ([name] if name in ("Feint", "Shove", "Disarm", "Unhorse") else [])
        add(name, "action", c[1], spell, l=f"A gambit that costs {c[0]} Flame. Who has it: {c[2][0].lower() + c[2][1:]}.")
    for name, c in _rows(docs, "combat.md", "| Feature | Effect |").items():
        add(name, "word", c[0], FEATURES[name])
    for name, c in _rows(docs, "combat.md", "| Tag | What it spends |").items():
        add(f"Turn slot: {name}", "word", c[0], [name], c="slot")
    for name, c in _rows(docs, "equipment.md", "| Tag | Attacks that carry it |").items():
        add(name, "tag", c[0], [name], l="An attack tag: it says what an attack is made with.")
    kinds = {w for o in out for w in o["w"]}
    for name, c in _rows(docs, "equipment.md", "| Tag | Effect |").items():
        # Flame is Flame, and Shield is in many names
        if name not in kinds and name != "Shield":
            add(name, "tag", c[0], [name], l="A weapon tag.")
    styles = _read(docs, "styles.md")
    for style, rules in STYLES.items():
        m = re.search(r"^## " + re.escape(style) + r"\n(.*?)(?=^## |\Z)", styles, re.M | re.S)
        if not m:
            raise ValueError(f"keywords: rules/styles.md has no style called {style!r}")
        # a Form's labelled lines, back in one piece
        said = re.sub(r"^(\*\*(?:Form|Practice):\*\* .+)\n\n((?:- .+\n)+)", lambda f: " ".join([f.group(1)] + [re.sub(r"^- (?:\*\*[^*]+\.\*\* )?", "", x) for x in f.group(2).strip().split("\n")]) + "\n", m.group(1), flags=re.M)
        for name, spellings, label, n in rules:
            parts = label if isinstance(label, list) else [(label, n, 0)]
            add(name, "own", " ".join(_rule(said, a, n, style, skip) for a, n, skip in parts), spellings, **{"in": style})
    for name, spellings, where, text in SAID:
        add(name, "own" if where else "word", text, spellings, **{"in": where})
    return out


def gear(docs):
    """The words on a weapon or an item's label in the app, which mean something else
    in a sentence (Medium, Flame). a: what the app's fights do differently."""
    out = []

    def add(name, text, last, **more):
        out.append({"n": name, "k": "gear", "c": "gear", "t": _plain(text), "w": [name], "l": last, **more})

    reach = {"Light": "Medium", "Medium": "Long", "Heavy": "Long"}
    for name, c in _rows(docs, "equipment.md", "| Size | Examples |").items():
        add(name, f"{c[1]} to hit and {c[2]} damage. A ranged one reaches {reach[name]}.", "A weapon's size.")
    add("ranged", "It attacks from a distance, but can't Press or Strike a foe at Close unless it's Point-Blank, Flame or Scattershot.", "")
    tags = _rows(docs, "equipment.md", "| Tag | Effect |")
    for name in IN_APP:
        if name not in tags:
            raise ValueError(f"keywords: rules/equipment.md has no weapon tag called {name!r}")
    for name, c in tags.items():
        add(name, c[0], "A weapon tag.", **({"a": IN_APP[name]} if name in IN_APP else {}))
    kinds = _rows(docs, "equipment.md", "| Tag | Attacks that carry it |")
    for name in ("Bladed", "Unarmed", "Bow"):
        add(name, kinds[name][0], "The kind of attack it makes. Some abilities only work with one kind.")
    for name, c in _rows(docs, "equipment.md", "| Colour | What has it |").items():
        add(re.match(r"\w+", name).group(0), c[0], "How special an item is. It changes nothing about what the item does.")
    return out
