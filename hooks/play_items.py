"""What play mode needs to hand out: one-use items, weapons and relics.

Taken from the creator's data (creator_data.py reads it from the rules pages).
Each relic also gets "gear": what it is in the hand, read from its italic line,

    {"slot": "weapon", "size": "Medium", "ranged": False, "tags": [...], "kinds": [...]}
    {"slot": "armour", "weight": "Heavy"}
    {"slot": "held"}                         (fills a hand: equipment.md#what-you-hold)
    {"slot": "shield"}                       (held, and a shield)
    {"slot": "worn"}                         (worn, with no gear numbers)

A weapon with "shield" comes with a shield for the other hand, and one with "pair" fills both hands.

Run: python3 hooks/play_items.py docs      (prints every relic and its gear)
"""
import re

SIZE = re.compile(r"\b(light|medium|heavy) (ranged )?(weapon|fist weapon|sword|spear|staff|axe|hammer|mace|knife|knive|scythe|claw|gauntlet|knuckle|bow|crossbow|gun|armour)s?\b", re.I)
# the one kind of attack a relic weapon makes (equipment.md#attack-tags): the first of these its line mentions
KINDS = (("Unarmed", re.compile(r"\b(fist weapon|claw|gauntlet|knuckle)s?\b", re.I)),
         ("Bow", re.compile(r"\b(cross)?bows?\b", re.I)),
         ("Bladed", re.compile(r"\b(sword|spear|jian|needle|chainsaw|axe|knive|scythe)s?\b|blade", re.I)))


def _gear(relic, tags):
    item = relic["item"]
    for size, ranged, thing in SIZE.findall(item):
        if thing == "armour":
            return {"slot": "armour", "weight": size.capitalize()}
        return {"slot": "weapon", "size": size.capitalize(), "ranged": bool(ranged),
                "tags": [t for t in tags if re.search(r"(?<![\w-])" + re.escape(t) + r"(?![\w-])", item)],
                "kinds": [k for k, rx in KINDS if rx.search(relic["name"] + " " + item)][:1],
                **({"shield": True} if "the shield fills the other hand" in item else {}), **({"pair": True} if "one in each hand" in item else {})}
    return {"slot": relic["held"] or "worn"}


def build(data):
    e, r = data["equipment"], data["relics"]
    tags = [t["name"] for t in e["tags"]]
    reds = {s["name"] for s in data["art"]["subjects"] if s["colour"] == "Red"}
    return {
        "use": [{"name": c["name"], "slot": c["slot"] or "", "text": re.sub(r"\.? Rare$", "", c["text"]), "out": c["slot"] == "Outside a fight", "rare": bool(c.get("rare"))} for c in e["consumables"]],
        "sizes": [{k: s[k] for k in ("name", "edge", "hit")} for s in e["sizes"]],
        "armour": [{"name": a["name"], "armor": a["armor"]} for a in e["armour"]],
        "tags": tags, "kinds": [t["name"] for t in e["attackTags"]],
        "weapons": [{"name": s["name"], "size": s["size"].split(" ")[0], "ranged": "ranged" in s["size"], "tags": s["tags"], "kinds": s["kinds"]} for s in e["samples"] if s["name"] != "Bare hands"],
        # what a paper talisman can hold: a Red spell cast on your own turn
        "spells": [{"name": s["name"], "text": s["text"]} for k, s in data["art"]["spells"].items() if k.split("|")[1] in reds and not k.startswith("Turn|")],
        "materials": {m["name"]: {"trait": m["trait"], "resonant": m["resonant"], "dissonant": m["dissonant"]} for m in r["materials"]},
        "legendCost": r["legendCost"],
        "wonders": [{k: w[k] for k in ("name", "text", "catch")} for w in data["wonders"]],
        "relics": [{"name": s["name"], "rating": s["rating"], "item": s["item"], "material": s["material"], "resonates": s["resonates"], "dissonant": s["dissonant"], "gear": _gear(s, tags),
                    "powers": [{"name": p["name"], "tier": p["tier"], "type": p["type"], "slot": p["slot"] or "", "cost": p["cost"] or 0, "text": p["text"], "bonus": p.get("bonus"),
                                "needs": [[a["n"] for a in g] for g in p["needs"]]} for p in s["powers"]]} for s in r["samples"]],
    }


if __name__ == "__main__":
    import os
    import sys

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import creator_data

    for relic in build(creator_data.build(sys.argv[1] if len(sys.argv) > 1 else "docs"))["relics"]:
        print(f"{relic['name']}: {relic['gear']}  [{relic['item']}]")
