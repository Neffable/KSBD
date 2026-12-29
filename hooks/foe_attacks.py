"""What each foe attacks with, read from the stat blocks for play mode.

Every block in docs/rules/foes.md and docs/rules/compendium/ has a line like

    **Attacks.** Hatchets, swung or thrown (Bladed, Thrown).
    **Attacks.** Fire and molten gold (no tag); at Close, claws (Bladed, Unarmed).

The brackets hold attack tags from docs/rules/equipment.md. A foe
that never attacks has "None". The build fails on a block without the line or
with a tag the rules don't have. play.js gets one list of tags per foe, all its
ways of attacking together.

Run: python3 hooks/foe_attacks.py docs      (prints every foe and its tags)
"""
import os
import re

STATS = re.compile(r"Def \d+, Guard \d+, To hit \+\d+, Damage \+\d+")
SAMPLE = re.compile(r"\*\*(.+?)\*\* \*\((.+?)\)\*\. ")
LINE = re.compile(r"\*\*Attacks\.\*\* (.+)\.$")
WAY = re.compile(r"[^()]+ \(([^()]+)\)$")


def _tags(name, text, known):
    if text == "None":
        return []
    out = []
    for way in text.split("; "):
        m = WAY.match(way)
        if not m:
            raise ValueError(f"foe_attacks: {name}: can't read the attack '{way}'")
        for tag in m.group(1).split(", "):
            if tag == "no tag":
                continue
            if tag not in known:
                raise ValueError(f"foe_attacks: {name}: '{tag}' is not an attack tag")
            if tag not in out:
                out.append(tag)
    return out


def load(docs, attack_tags):
    """{foe name: {"text": what it attacks with, "tags": [...]}} for every stat block."""
    known = tuple(attack_tags)
    rules = os.path.join(docs, "rules")
    folder = os.path.join(rules, "compendium")
    pages = [os.path.join(rules, "foes.md")]
    pages += sorted(os.path.join(folder, p) for p in os.listdir(folder) if p.endswith(".md"))
    foes, waiting = {}, None
    for path in pages:
        heading = None
        with open(path, encoding="utf-8") as fh:
            lines = fh.read().split("\n")
        for line in lines + ["### "]:
            sample, attacks = SAMPLE.match(line), LINE.match(line)
            if attacks and waiting:
                foes[waiting] = {"text": attacks.group(1), "tags": _tags(waiting, attacks.group(1), known)}
                waiting = None
                continue
            block = sample.group(1) if sample else heading if line.startswith("*") and STATS.search(line) else None
            if waiting and (block or line.startswith("#")):
                raise ValueError(f"foe_attacks: {waiting} has no **Attacks.** line")
            if line.startswith("### "):
                heading = line[4:].strip()
            if block:
                waiting = block
    return foes


if __name__ == "__main__":
    import sys

    for foe, a in load(sys.argv[1] if len(sys.argv) > 1 else "docs", ("Bladed", "Unarmed", "Bow", "Thrown", "Smashing", "Gun", "Blunt")).items():
        print(f"{foe}: {', '.join(a['tags']) or '-'}  [{a['text']}]")
