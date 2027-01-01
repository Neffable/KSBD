"""Every foe's stat block, read from the rules pages for play mode's fight builder.

Reads docs/rules/foes.md and docs/rules/compendium/*.md: Tier, type, role,
template, numbers, moves, Signature and phases. hooks/foe_said.py then says
what play mode does with each move, by the move's exact text, so a move whose
wording changes on the page drops back to "not run" until its line is updated.

Run: python3 hooks/foe_blocks.py docs        (coverage)
     python3 hooks/foe_blocks.py docs -v     (and every move play mode can't run)
"""
import importlib.util
import json
import os
import re

ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6}
SAMPLE = re.compile(r"\*\*(.+?)\*\* \*\((.+?)\)\*\. (.*)")
HEAD = re.compile(r"(?:Tier (I|II|III|IV|V)|.*counts as Tier (VI)\)) (mob|standard|elite|Legend)(?:, (\w+))?(?:; (.+?) template)?")
STATS = re.compile(r"Def (\d+), Guard (\d+), To hit \+(\d+), Damage \+(\d+), Armor (\d+), "
                   r"(?:HP \(?(\d+)( × player characters)?|threshold (\d+), (\d+) bodies)")
FLAME = re.compile(r"Flame (\d+)")
LEAST = re.compile(r"× player characters \([^)]*at least (\d+)")  # a Legend whose HP never falls below this
BOLD = re.compile(r"\*\*(.+?)\*\*:? ?(.*)")
PLACES = (("streets.md", "Streets of Throne"), ("devils.md", "Devils"), ("angels.md", "Angels"), ("orders.md", "Orders, cults and schools"),
          ("realms.md", "Realms beyond Throne"), ("legends.md", "Named characters"), ("foes.md", "Common foes"))


def plain(text):
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    return text.replace("*", "").strip()


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _moves(line):
    """The moves in one bullet: [name, slot, text]. A bullet with no name is a note."""
    b = BOLD.match(line)
    if b:
        name, text = b.group(1), plain(b.group(2)).lstrip(": ")
        m = re.match(r"Signature, (.+?):?$", name)
        if m:
            return [["sig", m.group(1), text]]
        m = re.match(r"Phase (\d), (.+?):?$", name)
        if m:
            return [["phase" + m.group(1), m.group(2), text]]
        raise ValueError(f"foe_blocks: can't read the line '{line}'")
    m = re.match(r"\*Signature, (.+?)\*: (.+)", line)
    if m:
        return [["sig", m.group(1), plain(m.group(2))]]
    out = []
    m = re.match(r"\*([^*]+)\*(?: · ([^:]+?))?: (.+)", line)
    if not m:
        return [["note", "", plain(line)]]
    rest = m.group(3)
    # a second named move in the same bullet ("... *Paid Up*: ...")
    more = re.search(r" (\*[A-Z][^*]+\*: .+)$", rest)
    if more:
        rest = rest[:more.start()]
    out.append([plain(m.group(2) or ""), m.group(1), plain(rest)])
    return out + (_moves(more.group(1)) if more else [])


def load(docs):
    """{foe name: block} in page order."""
    foes = {}
    for page, where in PLACES:
        path = os.path.join(docs, "rules", page if page == "foes.md" else os.path.join("compendium", page))
        heading, cur, live = None, None, False
        with open(path, encoding="utf-8") as fh:
            for line in fh.read().split("\n"):
                if line.startswith("#"):
                    heading, cur = line.lstrip("# ").strip(), None
                    continue
                sample = SAMPLE.match(line)
                head, rest, name = None, line, heading
                if sample:
                    name, head, rest = sample.groups()
                elif line.startswith("*") and not line.startswith("**") and STATS.search(line):
                    head, rest = line[1:].split(".*", 1)
                if head:
                    h, s = HEAD.match(head), STATS.search(rest)
                    if not h or not s:
                        raise ValueError(f"foe_blocks: can't read {name}'s numbers")
                    f = FLAME.search(rest)
                    T, kind = ROMAN[h.group(1) or h.group(2)], h.group(3)
                    cur = foes[name] = {
                        "id": slug(name), "T": T, "kind": kind, "role": h.group(4) or "", "tpl": h.group(5) or "", "where": where,
                        "at": "foes/#sample-foes" if page == "foes.md" else f"compendium/{page[:-3]}/#{slug(name)}",
                        "Def": int(s[1]), "guard": int(s[2]), "hit": int(s[3]), "edge": int(s[4]), "armor": int(s[5]),
                        # a block with no Flame printed starts with what its type gets (foes.md, Building a foe)
                        "F": int(f[1]) if f else {"standard": T - 1, "elite": T, "Legend": T + 1, "mob": 0}[kind], "moves": []}
                    if kind == "mob":
                        cur.update(thr=int(s[8]), bodies=int(s[9]))
                    else:
                        cur["HPper" if s[7] or kind == "Legend" else "HP"] = int(s[6])
                    least = LEAST.search(rest)
                    if least:
                        cur["HPleast"] = int(least[1])
                    continue
                if cur is not None and line.startswith("- "):
                    cur["moves"] += _moves(line[2:])
    return foes


def _said():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "foe_said.py")
    spec = importlib.util.spec_from_file_location("foe_said", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _merge(into, more):
    for k, v in more.items():
        if k == "reach":
            into[k] = max(v, into.get(k, 0))
        elif isinstance(v, list) and isinstance(into.get(k), list):
            into[k] = into[k] + v
        elif isinstance(v, dict) and isinstance(into.get(k), dict):
            _merge(into[k], v)
        else:
            into[k] = v


def kin(name, f):
    """What kind of being it is, for abilities that care (devils, angels, the dead)."""
    tpl = f["tpl"]
    if name in ("Guild attack angel", "Ferlinto Queziz") or f["where"] == "Devils" or tpl in ("Devil gang", "Void thing"):
        return "devil"
    if f["where"] == "Angels" or tpl in ("Root Knight", "Thorn Knight", "Petal Knight", "Concordant Knight"):
        return "angel"
    return ""


def compile_all(docs):
    """What play mode gets: the numbers, the merged effects, and each move as
    [slot, name, text, state, note, effects]. States: run, part, not, story, hand.
    The effects are the ones it adds: play mode reveals a hidden foe's move when
    one of them happens (used() in play.js), and a monster someone makes can
    borrow the move (play-monsters.js)."""
    said, out = _said(), {}
    for name, f in load(docs).items():
        hand = said.HAND.get(name)
        fx, moves = {}, []
        for slot, title, text in f["moves"]:
            if hand is not None:
                note = hand.get(title, "")
                state = "part" if note and title in ("Betrayal", "Invisible Blades") else "not" if note else "hand"
                moves.append([slot, title, text, state, note])
                continue
            v = said.TEXT.get(text, "Its wording is new to play mode.")
            if v is None:
                moves.append([slot, title, text, "story", ""])
                continue
            if isinstance(v, str):
                moves.append([slot, title, text, "not", v])
                continue
            v, note = v if isinstance(v, tuple) else (v, "")
            v = json.loads(json.dumps(v))
            for k in ("gam", "acts"):
                for rec in v.get(k, []):
                    rec.setdefault("n", title)
                    if slot == "phase1":
                        rec["p1"] = 1
            for ph in v.get("phase", {}).values():
                for rec in ph.get("gam", []):
                    rec.setdefault("n", title)
            if "sig" in v:
                v["sig"].update(name=title, text=text[0].upper() + text[1:])
            _merge(fx, json.loads(json.dumps(v)))
            moves.append([slot, title, text, "part" if note else "run", note, v])
        out[name] = dict(f, moves=moves, fx=fx, kin=kin(name, f))
    return out


if __name__ == "__main__":
    import sys

    foes = compile_all(sys.argv[1] if len(sys.argv) > 1 and sys.argv[1][0] != "-" else "docs")
    count = {}
    for foe in foes.values():
        for m in foe["moves"]:
            count[m[3]] = count.get(m[3], 0) + 1
    whole = sum(all(m[3] not in ("not", "part") for m in f["moves"]) for f in foes.values())
    print(f"{len(foes)} foes, {whole} with every move run. Moves: " + ", ".join(f"{k} {n}" for k, n in sorted(count.items())))
    if "-v" in sys.argv:
        for name, foe in foes.items():
            for m in foe["moves"]:
                if m[3] in ("not", "part"):
                    print(f"  {name}: {m[1]} ({'partly' if m[3] == 'part' else 'not run'}): {m[4]}")
