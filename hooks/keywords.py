"""What the game's words mean, for the notes that open over them.

docs/assets/keywords.js underlines words such as Sealed, Burst and Vigor on the
rules pages and in the character creator, and says what each does when it's
pointed at. The meanings are read from the rules, so they're written once:

- statuses and areas: their tables in docs/rules/combat.md
- the rest: "Distance" and "What the words mean" in docs/rules/quick-reference.md

A new status needs nothing here. Another word from the quick reference is added
to WORDS, with the spellings to look for.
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
    "Vigor": ["Vigor", "vigor"], "Wager": ["wager", "wagers", "wagered"], "Will die": ["Will die"], "Wound": ["Wound", "Wounds"],
}
# their row already says when they end
OWN_END = ("Bleeding", "Concealed", "Disarmed", "Exposed", "Overextended", "Poisoned")
LASTS = "Lasts until the end of the target's next turn, unless the ability says otherwise."


def _plain(text):
    text = re.sub(r"\s*\((?:see )?\[[^\]]+\]\([^)]*\)\)", "", text)  # "(see [Bleeding](#bleeding))"
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text).replace("*", "").strip()
    return text if text.endswith((".", "!", "?")) else text + "."


def _rows(docs, page, heading):
    """The first two cells of each row in the first table with this header row."""
    with open(os.path.join(docs, "rules", page), encoding="utf-8") as fh:
        text = fh.read()
    m = re.search(r"^" + re.escape(heading) + r".*\n\|[ \-|]+\n((?:\|.*\n?)+)", text, re.M)
    if not m:
        raise ValueError(f"keywords: rules/{page} has no table that starts {heading!r}")
    out = {}
    for line in m.group(1).splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        out[cells[0].replace("*", "")] = _plain(cells[1])
    return out


def load(docs):
    """[{n: name, k: kind, t: meaning, w: spellings, l: how long it lasts}]"""
    out = []
    for name, text in _rows(docs, "combat.md", "| Status | Effect |").items():
        out.append({"n": name, "k": "status", "t": text, "w": [name], **({} if name in OWN_END else {"l": LASTS})})
    for name, text in _rows(docs, "combat.md", "| Area | Who it hits |").items():
        out.append({"n": name, "k": "area", "t": text, "w": [name]})
    for name, text in _rows(docs, "quick-reference.md", "| Band | Means |").items():
        out.append({"n": name, "k": "distance", "t": text, "w": [name]})
    words = _rows(docs, "quick-reference.md", "| Word | Meaning |")
    for name, spellings in WORDS.items():
        if name not in words:
            raise ValueError(f"keywords: rules/quick-reference.md no longer explains {name!r}")
        out.append({"n": name, "k": "word", "t": words[name], "w": spellings})
    return out
