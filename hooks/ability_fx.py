"""Read what each ability does from its rules text, for play mode.

Play mode (docs/assets/play.js) used to know abilities only by name: each one
was written into the script by hand. This module reads the Effect text of every
style node, Discipline ability, spell and relic power (as creator_data.py parses
them from docs/rules/) and turns the parts it understands into small effect
records that play.js applies with one generic engine: bonuses to damage,
boons and to-hit, Armor, Guard, Scale or cover ignored, reach, statuses and
pushes on a hit, Defense and Armor that depend on the moment, Flame, vigor and
HP gained, immunities, and the attack an active ability makes.

The text is read one sentence at a time. A sentence is either understood
completely or not at all, so every ability ends up as:

- full: every sentence that matters in a fight was understood;
- part: some were (play mode applies those and shows the rest as text);
- none: nothing in it could be read;
- story: it only matters outside a fight (rests, scenes, the GM).

Nothing here changes the rules: if a rules sentence is reworded so that it no
longer matches, that ability just drops from full to part. Run

    python3 hooks/ability_fx.py docs

to print the coverage and the sentences that are not read yet.
"""
import importlib.util
import os
import re

# the sentences read whole (importlib: MkDocs loads this file by path)
_spec = importlib.util.spec_from_file_location("ability_fx_said", os.path.join(os.path.dirname(os.path.abspath(__file__)), "ability_fx_said.py"))
_said = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_said)
SAID, TALENTS = _said.SAID, _said.TALENTS

NUM = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}
STATUS = ("Bleeding", "Blinded", "Dazed", "Exposed", "Immobile", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned",
          "Vulnerable", "Weakened", "Concealed", "Disarmed")
ST = r"(?:Bleeding|Blinded|Dazed|Exposed|Immobile|Pacified|Poisoned|Prone|Sealed|Stunned|Vulnerable|Weakened|Disarmed)"
STLIST = rf"({ST}(?:(?:, | and | or |, and ){ST})*)"
BAND = {"Close": 0, "Short": 1, "Medium": 2, "Long": 3, "Extreme": 4}
BANDS = r"(Close|Short|Medium|Long|Extreme)"
N = r"(a|an|one|two|three|four|\d+)"
# an amount: 2, your Tier, Tier x 2, twice your Tier, Tier + 1, your damage bonus, your Halo
VAL = (r"(\d+|twice your Tier plus your Will die|your Tier plus your Will die|your Will die \+ Tier|(?:your )?Tier(?: (?:×|x) 2| \+ \d)?|"
       r"twice your Tier|half your Tier(?: \(round(?:ed)? up\))?|your (?:damage bonus|Halo))")
RULE_WORDS = re.compile(
    r"\b(Strike|Press|Flame|Defense|Armor|Guard|damage|boon|curse|band|Close|Short|Medium|Long|HP|vigor|Halo|Tier|"
    r"interrupt|action|move|foe|ally|allies|attack|hit|miss|push|round|turn|Withdraw|Rush|clash|gambit|status|"
    + "|".join(STATUS) + r"|Hatred|Guilty|focus would)", re.I)
STORY = re.compile(
    r"\b(out of combat|out of a fight|once a session|once a scene|once a story|between fights|in a rest|at rest|after a scene|"
    r"the GM|ask the GM|GM's call|for the story|in the story|downtime|a day spent|long rest)\b", re.I)


def num(s):
    s = s.strip().lower()
    return NUM[s] if s in NUM else int(s)


def val(s):
    """An amount as play.js reads it: a number, or 'T', '2T', 'T+1', 'hT', 'E', 'H'."""
    s = s.strip()
    if re.fullmatch(r"\+?\d+", s):
        return int(s.lstrip("+"))
    s = re.sub(r"^your ", "", s)
    if re.fullmatch(r"Tier (?:×|x) 2|twice your Tier", s):
        return "2T"
    m = re.fullmatch(r"Tier \+ (\d)", s)
    if m:
        return "T+" + m.group(1)
    if s.startswith("half your Tier"):
        return "hT"
    if s in ("Tier plus your Will die", "Will die + Tier"):
        return "TW"
    if s == "twice your Tier plus your Will die":
        return "2TW"
    return {"Tier": "T", "damage bonus": "E", "Halo": "H"}[s]


def stlist(s):
    return re.findall(ST, s)


# ---------------------------------------------------------------- conditions
# A condition is a short code that play.js checks at the moment it matters.
COND = [
    (r"on your first attack each fight|your first attack each fight|on the first attack each fight", "first"),
    (r"on your first attack each round|your first attack each round", "firstRound"),
    (r"against (?:unbound )?devils(?: and (?:anything|things) of (?:black flame|the void))?|against devils and anything of black flame", "devil"),
    (r"(?:to|against) (?:foes|a foe) with Hatred of you", "tHatesMe"),
    (r"after moving two or more bands|on a turn you move two bands or more", "moved2"),
    (r"against attacks from (?:Medium|Short) or further|against foes at Medium or further|from Medium", "farDef"),
    (r"with a light weapon", "light"),
    (r"in rounds 1-3", "round<=3"),
    (r"(?:on|for) (?:your )?Declared Strikes?|Declared", "declared"),
    (r"while (?:you're|you are) bloodied|if you're bloodied|while [Bb]loodied", "bloodied"),
    (r"(?:against|to) (?:foes|a foe) (?:at Close to|next to) an ally|on attacks against foes at Close to an ally", "tAllyClose"),
    (r"(?:against|from) ranged attacks", "far"),
    (r"while an ally at Close to you is bloodied", "allyBloodied"),
    (r"while three or more foes are at Close to you", "crowd:3"),
    (r"while two or more foes are at Close to you|each round you're in reach of two or more foes", "crowd:2"),
    (r"(?:on any turn|each round) you (?:don't|didn't) (?:Strike|attack)(?: with your hands)?|on any turn you made only one attack", "noStrike"),
    (r"(?:while (?:you're |you are )?in|[Ii]n) (Gem Skin|Lam Tavern Stance|Ride the Blade|Answering Blade|Road Stance|Pursuit Stance|this Form)", "form"),
    (r"against angels", "angel"),
    (r"against living foes", "living"),
    (r"(?:against |to )?bloodied foes", "tBloodied"),
    (r"against an? (?:bloodied|wounded) (?:foe|target)|to a bloodied foe|against bloodied foes", "tBloodied"),
    (r"against (?:a |an )?foes? (?:of|with) a higher Tier|to foes of a higher Tier|against a foe of a higher Tier|against foes bigger than you or of a higher Tier", "higher"),
    (r"against (?:a |an )?foes? of a lower Tier", "lower"),
    (r"against mobs|to mobs", "mob"),
    (r"(?:to|against) foes with no Armor", "noArmor"),
    (r"while you haven't moved this turn|on a turn you haven't moved", "still"),
    (r"from Concealment|from concealment|(?:made )?while (?:you're|you are) Concealed", "concealed"),
    (r"while you wear no armour|while unarmoured", "unarmoured"),
    (r"while an ally is at Close to you", "allyClose"),
    (r"against (?:a |an )?foes? at Close(?: to you)?|at Close|to foes at Close", "close"),
    (r"(?:against foes |from )(?:at )?Short or further|at range", "far"),
    (r"after a Press hit this turn|after you hit with a Press this turn", "pressHit"),
    (r"while you have (\d) Flame(?: or less)?", "lowFlame"),
    (r"against (?:a |an )?(?:foe|target) (?:that|who) hasn't acted yet this round|to a foe that hasn't acted yet this round", "notActed"),
    (r"against (?:a |an |your )?Marked foe", "tMarked"),
    (r"(?:that|who) hasn't acted yet this fight|if the target hasn't acted yet this fight", "tFresh"),
    (r"against (?:a |an )?foe you(?:'re| are) holding|against a foe you hold", "tHeld"),
    (r"against (?:a |an )?Guilty (?:foe|target)", "tGuilty"),
]
TSTAT = rf"(?:(?:against|to) (?:a |an )?|^)({ST})(?: or ({ST}))? (?:foe|target|foes)s?"


def take_conds(s):
    """Pull the conditions out of a sentence; return (rest, [codes])."""
    conds = []
    m = re.search(TSTAT, s)
    if m:
        conds.append("tSt:" + "|".join(x for x in m.groups() if x))
        s = s[: m.start()] + s[m.end():]
    for rx, code in COND:
        m = re.search(r"(?<![\w-])(?:" + rx + r")(?![\w-])", s)
        if m:
            conds.append(code + (":" + m.group(1) if m.groups() and m.group(1) else ""))
            s = s[: m.start()] + s[m.end():]
    return s, conds


# ---------------------------------------------------------------- attack riders
# Phrases that change one attack (an active Strike, a Press, or a passive that
# changes all your Strikes). Each is removed from the sentence once read.
def riders(s, kind="strike"):
    """Read every rider phrase in s. Returns (rest, dict)."""
    o = {}

    def sub(rx, fn):
        nonlocal s
        m = re.search(rx, s)
        while m:
            fn(m)
            s = s[: m.start()] + " " + s[m.end():]
            m = re.search(rx, s)

    def add(k, v):
        if isinstance(v, int) and isinstance(o.get(k), int):
            o[k] += v
        else:
            o[k] = v

    sub(r"(?:that |and |it )?(?:ignores?|ignoring) (?:both )?Armor(?:,)? (?:and|or) (?:Guard|cover)(?: and (?:Guard|cover))?",
        lambda m: (add("pierce", "all"), o.__setitem__("ignGuard" if "Guard" in m.group(0) else "ignCover", 1),
                   o.__setitem__("ignCover", 1) if m.group(0).count("cover") else None))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) cover and Armor", lambda m: (add("pierce", "all"), o.__setitem__("ignCover", 1)))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) (?:all )?Armor", lambda m: add("pierce", "all"))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) (\d) (?:more )?Armor", lambda m: add("pierce", int(m.group(1))))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) (?:the target's )?Guard(?: and Scale)?|with no Guard requirement|needs? no Guard",
        lambda m: (o.__setitem__("ignGuard", 1), o.__setitem__("ignScale", 1) if "Scale" in m.group(0) else None))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) Scale(?: and size)?", lambda m: o.__setitem__("ignScale", 1))
    sub(r"(?:that |and |it )?(?:ignores?|ignoring) cover(?: and concealment)?", lambda m: o.__setitem__("ignCover", 1))
    sub(r"at (?:the target's )?Guard (?:−|-) (\d)", lambda m: o.__setitem__("guardMinus", int(m.group(1))))
    sub(r"(?:with |gets? |deals? )?\+(\d+|Tier|Will die) damage(?: per Press you hit this turn)?",
        lambda m: add("edge", "pressHits" if "per Press" in m.group(0) else "W" if m.group(1) == "Will die" else val(m.group(1))))
    sub(r"(?:gets? |with )?\+(\d+|a) boons?", lambda m: add("boons", num(m.group(1))))
    sub(r"(?:gets? |with )?\+(\d+) to hit", lambda m: add("hit", int(m.group(1))))
    sub(r"in a Sweep that reaches " + BANDS, lambda m: (o.__setitem__("area", "sweep"), o.__setitem__("reach", BAND[m.group(1)])))
    sub(r"(?:that |and |it )?(?:reach(?:es|ing)?) " + BANDS, lambda m: o.__setitem__("reach", BAND[m.group(1)]))
    sub(r"(?:that |and |it )?(?:also )?(?:may )?push(?:es)? (?:the target|it|a foe|the foe) (?:up to )?" + N + r" bands?",
        lambda m: o.__setitem__("push", num(m.group(1))))
    sub(r"(?:that |and )?deals? double damage", lambda m: o.__setitem__("mult", 2))
    sub(r"(?:at one foe )?that deals extra damage equal to three times your Tier", lambda m: o.__setitem__("dmg", "3T"))
    sub(r"with your wager counted one and a half times(?: \(round down\))?", lambda m: o.__setitem__("wagerMult", 1.5))
    sub(r"(?:that )?rolls twice and keeps the better", lambda m: o.__setitem__("adv", 1))
    sub(r"(?:that )?can't be clashed", lambda m: o.__setitem__("noClash", 1))
    sub(r"can't miss(?: \(treat any roll as a hit\))?", lambda m: o.__setitem__("auto", 1))
    sub(r"(?:that )?steals? Flame equal to your Tier", lambda m: o.__setitem__("steal", "T"))
    sub(r"(?:that )?(?:also )?(?:makes|leaves) (?:the target|it) " + STLIST + r"(?: until the end of its next turn)?",
        lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r";? ?the target is " + STLIST + r"(?: until the end of its next turn)?",
        lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r"(?:that )?(?:also )?knocks (?:the target|it) Prone(?: on a hit)?", lambda m: o.setdefault("st", []).append("Prone"))
    sub(r"(?:that )?(?:hits|against) every foe at Close to you(?: \(Sweep\))?|in a Sweep area|against every foe at Close(?: to you)?", lambda m: o.__setitem__("area", "sweep"))
    sub(r"(?:that )?hits (?:as )?a Burst", lambda m: o.__setitem__("area", "burst"))
    sub(r",? at full damage", lambda m: o.__setitem__("full", 1))
    sub(r"(?:at )?every foe you can see", lambda m: o.__setitem__("area", "all"))
    sub(r",? wagering the same Flame against each", lambda m: None)
    sub(r"[Ee]ach foe hit is pushed (one|two) bands?|(?:that )?pushes everything (one|two) bands?",
        lambda m: o.__setitem__("push", num(m.group(1) or m.group(2))))
    sub(r",? and all foes in it are " + STLIST, lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r"in a Wave(?: out to " + BANDS + r")?|against every foe at one band from you, up to " + BANDS + r" \(Wave\)",
        lambda m: (o.__setitem__("area", "wave"), o.__setitem__("reach", BAND[m.group(1) or m.group(2)]) if (m.group(1) or m.group(2)) else None))
    sub(r"(?:that )?deals your full damage to the target and half to every foe at Close to it|(?:that )?also deals half damage to every foe at Close to the target",
        lambda m: (o.__setitem__("area", "burst"), o.__setitem__("mainFull", 1)))
    sub(r",? each(?: foe)? for half damage", lambda m: o.__setitem__("half", 1))
    sub(r"(?:that )?(?:also )?hits everything in a line to the target \(Wave\) for half damage",
        lambda m: (o.__setitem__("area", "wave"), o.__setitem__("half", 1)))
    sub(r"Your wager must meet each target's Guard", lambda m: None)
    sub(r"(?:that )?lowers the target's Armor by (\d) for the rest of the fight", lambda m: o.__setitem__("sunder", int(m.group(1))))
    sub(r"(?:that )?steals? (\d) Flame(?: from the target)?", lambda m: o.__setitem__("steal", int(m.group(1))))
    sub(r"\bto each foe\b", lambda m: None)
    sub(r"using your (Guard|Halo) as your damage bonus( if it's higher than your own)?",
        lambda m: (o.__setitem__("edgeFrom", m.group(1)), o.__setitem__("edgeMax", 1) if m.group(2) else None))
    sub(r"counts? as Declared", lambda m: o.__setitem__("declared", 1))
    sub(r"(?:and )?removes one feature at the target's band", lambda m: o.__setitem__("breakFeat", 1))
    return s, o


FILLER = re.compile(
    r"\b(a|an|the|that|which|it|its|also|and|with|on a hit|made|then|this|in|as|is|are|to|of|you|your|one|single|"
    r"divides space|air pressure from a flicked finger|body and soul strike at once|a sonic boom|from the ground|"
    r"head down|ten thousand blows in a moment)\b|[,:;()—\-]", re.I)


def empty(s):
    return not re.sub(r"\s+", "", FILLER.sub(" ", s))


# ---------------------------------------------------------------- sentences

def split(text):
    text = text.replace("−", "-").replace("–", "-").replace("×", "x").replace("’", "'")
    text = re.sub(r"\s+", " ", text.strip())
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z\"(])", text)
    return [p.strip().rstrip(".").strip() for p in parts if p.strip()]


def once_of(s):
    m = re.search(r"(?:^|\(|, |\. )(?:[Oo]nce (?:a|per|each) (fight|round|turn|story))(?! for each foe)(?:\)|,)?", s)
    if not m:
        m = re.search(r"\(once a (fight|round|turn)\)", s)
    if not m:
        return s, None
    return (s[: m.start()] + " " + s[m.end():]).strip(" ,"), m.group(1)



# What play.js can apply (keep in step with the engine there). A sentence that
# reads as something outside these lists counts as not read.
FX_OK = {"edge", "dmg", "boon", "hit", "pierce", "ignGuard", "ignScale", "ignCover", "reach", "def", "armor", "guard", "immune",
         "clash", "startF", "startHalo", "trig", "onhit", "push", "mult", "curseIn", "rider", "stat", "high", "nodiff", "flies",
         "freeWithdraw", "noClashLower", "noIntVs", "give", "self", "foe", "foes", "noInt", "int", "nocrit", "steal", "sunder", "aura", "fullArea", "artResist", "divided", "command",
         "trap", "trapFx", "terrain", "terrainFx", "summon", "traps", "breakFeat", "breakHaz", "hazPush", "hazPushSet", "pushCrash",
         "holdDmg", "holdPush", "gate", "draw", "drawHit",
         "irider", "frider", "prider", "tag", "again", "pressLess", "missDmg", "recoil", "slay", "pursuit", "freeSprint", "freeMove",
         "rush", "curseSelf", "pastVig", "dr", "pullClose", "armorX", "areaArmor", "healPress", "halfOut", "pushMore",
         "buff", "hex", "cost", "critOn", "auraVs", "wall", "pressFlame", "pressContempt", "endHurt", "reroll", "gambitCost", "lend",
         "scatter", "retort", "gather", "ram", "haloUp", "ward", "wordReach", "missWord",
         "startWill", "boonIn", "dmgIn", "pierceIn", "feintLess", "swapTwo", "soldiers", "extraInt", "dodge", "stay", "actAt",
         "first", "cantClash", "trample", "throwHit"}  # the fresh part of a stolen trick; a Strike nobody can clash
TRIG_ON = {"drop", "missed", "hit", "hurt", "strikeHit", "pressHit", "clashWin", "allyDown", "bloodied", "turn",
           "turnEnd", "strikeMiss", "declMiss", "lowRoll", "allyDownAny", "allyDrop", "hookHit", "foeBloodied",
           "strikeBloodied", "fightStart", "press", "teleport", "pressed", "strikeDmg", "allyMiss", "allyCrit", "pacAttack",
           "struck", "allyStrike", "taught"}
TRIG_WHAT = {"heap", "contempt", "flame", "halo", "haloTo", "vig", "hp", "drain", "hurtSrc", "stSrc", "guardSrc", "clear", "allyFlame", "keep",
             "keepHalf", "keepAll", "burnClose", "nextStrikeDamage", "nextStrikeEdge", "move", "nextVs", "curseSrc",
             "curseFoes", "drainNear", "teamFlame", "hatredAll", "conceal", "markFoe", "nameFoe",
             "clearSt", "ask", "theirFlame", "nextBoon", "strikeUp", "pushSrc",
             "wise", "points", "readFoe", "sheathe", "doom", "def", "freeRush", "store", "perch", "bell", "orbit", "unhide", "sate", "starve", "calm", "bargain", "miles", "steps", "win", "drift", "hide", "bite", "hurtNear", "poem", "passVertigo", "eyeClear"}
GIVE = {"nextBoon", "vig", "def", "flame", "hp", "act", "clear", "rescue", "halo", "clearSt", "press", "strike", "swap", "conceal", "half", "armor", "zero", "fetch", "skin", "step", "hymn"}
SELF = {"act", "clear", "steady", "ward", "onestone", "flame", "vig", "hp", "conceal", "move", "extraTurn", "noop", "taunt", "gate", "sheathe", "stepCut", "bloom", "bowl",
        "plant", "beg", "calm", "contempt", "drift", "undying", "cursed", "vanish", "sink", "feed", "mount", "snatch", "hide", "burn", "nextHit", "nextDmg", "strikeBoon", "wound"}
ATK_OK = {"weight", "leapIn", "fist", "blast", "flat", "halo6", "take", "kind", "tp", "n", "close", "if", "art", "edge", "dmg", "boons", "hit", "pierce", "ignGuard", "ignScale", "ignCover",
          "reach", "push", "mult", "wagerMult", "adv", "noClash", "auto", "steal", "st", "edgeFrom", "declared", "guardDrop", "turnDmg",
          "after", "area", "half", "mainFull", "sunder", "hatred", "drain", "gain", "noInt", "move", "slay",
          "critSt", "uses", "guardMinus", "to", "x", "once", "noFlame", "guiltySt", "unconceal", "banish", "hatredAny", "hazx2",
          "strip", "full", "noLeave", "dmgFoes", "breakFeat", "dispel", "unbind",
          "set", "brk", "mobFull", "selfDmg", "bothDmg", "bothPush", "bothSt", "plus", "guard2", "pressDry", "curseVs", "untilAct", "stTurns", "crash", "crashFoe", "nearSt",
          "mainSt", "chain", "landPress", "noReturn", "areaR", "dry", "knee", "cripple",  # Medicine Palm's Presses, Cripple the Arm
         
          # rush: move, Press and perhaps a Strike in one action
          "bands", "noOver", "slip", "then", "perFoe", "stOnce", "stFirst", "dropStep", "stPay", "actSt", "stMain", "critOnce", "shake", "last", "edgeMax",
          "res", "choice", "missHalf", "devilSt", "devilFull", "halfAll", "debt", "debt2", "allyBoon", "allIn", "dmgHits", "autoW", "eachGuard",
          "declIf", "willDecl", "max", "split", "many", "bend", "seeHidden", "boonIf", "curseNext", "curseIf", "splash",
          "loseInt", "fear", "haloDrain", "term", "knot", "spread", "hexIn", "hexTill", "mainDmg", "alsoMax", "alsoFull", "alsoPlus", "stay", "stayDrop", "also",
          "hitFlame", "dry2", "openMine", "disarm", "allyVig", "dmgWill", "goBack", "sunderAll",
          # styles
          "asTier1", "asDrawn", "hitMove", "proneDmg", "knives", "crashHaz", "unleash", "like", "drink", "sip", "deep", "lit", "pullIn",
          "sleep", "eachFoe", "stopHeart", "noHeal", "vert", "vertClear", "turnRound", "pressSlot", "ram", "ramTwo",
          "sprintIn", "farBoon",  # Lunge
          "chargeIn", "bleed",  # Bloody Charge
          "anyDir",  # Drive the Prey
          "follow",  # Collide
          "heart",  # The Points Close
          "bonusOnly",  # Wrecking Ball
          "hide", "useUp",  # Black Powder, Black Lotus
          "breaths", "breathBack", "same",  # Sever Rock, Thirty Places, Terrible Sight
          "seen"}  # Seen That Before
FOE_OK = {"x", "r", "st", "push", "pull", "hatred", "hateGuard", "dmg", "need", "hazDmg", "noInt", "at", "rng", "pierce", "curse", "hazx2", "opt",
          "turns", "drain", "if", "pre", "law", "learn", "contest", "brk", "term", "out", "sunder", "dust", "cow", "unbind",
          "unhide", "turncoat", "puppet", "noHit", "clearDebt", "path", "perFoe"}
COND_OK = {"declared", "tMocked", "tMissedMe", "overhead", "bloodied", "tBloodied", "higher", "lower", "mob", "noArmor", "still", "moved2", "concealed",
           "unarmoured", "allyClose", "close", "far", "farDef", "pressHit", "lowFlame", "notActed", "tAllyClose", "tGuilty",
           "tSt", "first", "firstRound", "devil", "tHatesMe", "light", "round<=3", "tag", "area", "aHatred", "aPet",
           "aExposedByMe", "tExposedByMe", "aClose", "allyBloodied", "crowd", "noStrike", "form", "angel", "living", "near", "noStrikeNow",
           "swung", "forbade", "openTurn", "dropLast", "noRetreat",  # Sword Law
           "noLoan",  # Diamond Soul
           "poor",  # Crashing Wave
           "noAttackNow", "art", "tAlone", "tMarked", "tFresh", "tHeld", "drawn",
           "tNew", "firstTurn", "tRound", "tPressed", "crit", "wager", "by", "extraTurn", "headMove", "tUnbutted", "below", "bigger", "legend", "tHolds", "movedLast",
           "sorcery", "bands", "dropped", "aTag", "pressedNow", "onFeature", "usedInt", "fallen", "tier", "lesson", "own", "did",
           "resonant", "has", "hasBad", "overext", "clasher", "lost", "noKit", "fact", "used", "usedNow", "isStrike", "notAttacked", "gnext", "hitMe",
           "word", "stepped", "armored", "tQuarry", "tPet", "petStrike", "tOwes", "@me", "atPost", "tTaught", "round", "always", "movedNow", "tStruck<2", "bleeding",
           "mySt", "tWise", "tRead", "aFirst", "tAtkUs", "tJudged", "voice", "walls", "fromHigh", "noAtkLast", "hurt", "knows", "mateClose", "staff", "iron", "blade", "vert", "spun", "speed", "rode2", "ride", "slip", "mounted", "beat", "beatNow",
           "hunt", "huntGuilty", "takeable", "adrift", "crash", "drift", "beast", "claws", "winded", "hitBlood", "hideLow", "hideUp", "tBitten", "savage", "focused", "winged", "breath", "tSundered",
           "shown", "tUnder", "burnt", "isPress", "moreFlame", "depth", "lit", "fuel", "noFuel", "threw", "clarity", "eye", "stoodLast", "unmarked",
           "fresh", "mateAt", "tFlame", "clan", "foeNew", "packOn"}  # The Shadow Arts: a trick nobody here has seen, a foe your partner is on too


def conds_ok(cs):
    return all(c.split(":")[0].lstrip("!") in COND_OK for c in (cs or []))


def record_ok(x):
    k = x.get("x")
    if k not in FX_OK or k != "int" and not conds_ok(x.get("if")):  # an interrupt has conditions of its own
        return False
    if k == "trig":
        return x["on"] in TRIG_ON and x["what"] in TRIG_WHAT
    if k == "give":
        return x["what"] in GIVE
    if k == "self":
        return x["what"] in SELF
    if k in ("foe", "foes"):
        return set(x) <= FOE_OK
    if k == "rider":
        return set(x) <= ATK_OK and conds_ok(x.get("if"))
    if k == "aura":
        return x["what"] in ("def", "armor", "hit", "edge", "high", "curseIn", "nohaz", "haloUp", "extraInt")
    if k == "immune":
        return all(s in STATUS or s in ("push", "Hatred") for s in x["st"])
    if k in ("buff", "hex"):
        return all(record_ok(y) for y in x["fx"])
    if k == "int":
        return int_ok(x)
    return True


def atk_ok(a):
    return a is None or (set(a) <= ATK_OK and conds_ok(a.get("if")))


class Reader:
    def __init__(self, name, typ, slot, cost, text, upgrades=None, verb=None):
        self.name, self.typ, self.slot, self.cost = name, typ, slot or "", cost
        self.verb = verb
        self.text, self.upgrades = text, upgrades
        self.fx, self.left, self.read, self.story = [], [], 0, 0
        self.atk = None  # the attack an active ability makes
        self.once = None

    def add(self, x):
        self.fx.append(x)

    # one sentence of an active ability or a gambit; nothing is kept unless
    # the whole sentence was read
    def active(self, s):
        import copy
        keep = (copy.deepcopy(self.atk), self.once, len(self.fx))
        ok = self._active(s)
        if not ok:
            self.atk, self.once = keep[0], keep[1]
            del self.fx[keep[2]:]
        elif self.atk and self.atk.get("st"):
            self.atk["st"] = list(dict.fromkeys(self.atk["st"]))
        return ok

    def _active(self, s):
        s0 = s
        s, once = once_of(s)
        if once:
            self.once = once
        kind = None
        if self.typ == "Gambit" or (self.slot == "Strike" and self.typ == "Gambit"):
            kind = "gambit"
        # what the ability does, from its head
        heads = [
            (r"^Teleport to Close with a foe within " + BANDS + r"(?:,)? (?:and|then) Strike it", "strike", "tp"),
            (r"^(?:A |a )?Strike(?: at Close)?(?: against (?:a|an|one) (?:foe|target)\b)?", "strike", None),
            (r"^Strike(?: the target)?", "strike", None),
            (r"^(?:A )?Press(?: against (?:a|one) foe(?: at Close)?)?", "press", None),
            (r"^Make (two|three) Presses(?: against (?:one foe|foes at Close))?", "press", "n"),
            (r"^Make a Press", "press", None),
            (r"^Leave Gem Skin and Strike", "strike", None),
            (r"^A drawn Strike", "strike", "drawn"),
        ]
        if kind != "gambit" or self.atk is None:
            for rx, k, extra in heads:
                m = re.match(rx, s)
                if m and (kind is None or k == "strike" and "Strike" in m.group(0)):
                    if kind == "gambit" and k == "strike":
                        break
                    self.atk = self.atk or {"kind": k}
                    if extra == "tp":
                        self.atk["tp"] = BAND[m.group(1)]
                    if extra == "drawn":
                        self.atk.setdefault("if", []).append("drawn")
                    if extra == "n":
                        self.atk["n"] = num(m.group(1))
                    if " at Close" in m.group(0):
                        self.atk["close"] = 1
                    s = s[m.end():]
                    kind = k
                    break
        if kind == "gambit":
            self.atk = self.atk or {"kind": "gambit"}
            s, o = gambit_effects(s)
            s, conds = take_conds(s)
            if conds:
                self.atk.setdefault("if", []).extend(conds)
            if o:
                for k, v in o.items():
                    if k == "st":
                        self.atk.setdefault("st", []).extend(v)
                    else:
                        self.atk[k] = v
                if empty(s):
                    return True
            return empty(s) and bool(o)
        if kind in ("strike", "press"):
            m = re.match(r"^([^:]*): (.*)$", s)
            if m and not re.search(r"\b(\d|Strike|Press|Flame|Defense|Armor|damage|boon|curse|Guard|reach|Close|Short|Medium|Long)\b", m.group(1)):
                s = m.group(2)
            s, o = riders(s, kind)
            s, conds = take_conds(s)
            if conds:
                self.atk.setdefault("if", []).extend(c for c in conds if c not in ("close",))
                if "close" in conds:
                    self.atk["close"] = 1
            for k, v in o.items():
                if k == "st":
                    self.atk.setdefault("st", []).extend(v)
                else:
                    self.atk[k] = v
            s = re.sub(r"\bIts Guard drops by your Tier instead of 1\b",
                       lambda m: (self.atk.__setitem__("guardDrop", "T"), "")[1], s)
            s = re.sub(r"\beach hit gives Flame as normal\b", "", s)
            s = re.sub(r"\bthen move (?:one band|to Close)\b|\bon a hit move one band\b",
                       lambda m: (self.atk.__setitem__("after", "move"), "")[1], s)
            return empty(s)
        return self.action(s0)

    # one sentence of an action: something done to yourself, your allies or foes
    def action(self, s):
        s, once = once_of(s)
        if once:
            self.once = once
        for rx, fn in ACTIONS:
            m = re.fullmatch(rx, s.strip(" ,"))
            if m:
                r = fn(m)
                if r is None:
                    continue
                for x in (r if isinstance(r, list) else [r]):
                    self.add(x)
                return True
        return False

    def passive(self, s, conds=None):
        s, once = once_of(s)
        s = s.strip(" ,")
        if self.upgrades and self.upgrade(s, once):
            return True
        recs = passive_records(s)
        if recs is None:
            # a leading condition shared by the whole sentence ("While bloodied, ...")
            m = re.match(r"^(While (?:you're |you are )?bloodied|While (?:you're |you are )?Concealed|In rounds 1-3|On a turn you (?:haven't moved|don't move)|While an ally is at Close to you|When you're bloodied),? (.+)$", s)
            if m:
                c = {"While bloodied": "bloodied"}.get(m.group(1), None)
                c = c or ("bloodied" if "bloodied" in m.group(1) else "concealed" if "Concealed" in m.group(1) else
                          "round<=3" if "rounds" in m.group(1) else "still" if "move" in m.group(1) else "allyClose")
                recs = passive_records(m.group(2))
                if recs is not None:
                    for x in recs:
                        x.setdefault("if", []).append(c)
        if recs is None:
            # any other leading condition: "In Gem Skin, ...", "Against a Prone foe, ..."
            m = re.match(r"^([^,]{4,60}), (.+)$", s)
            c = cond_list(m.group(1)) if m else None
            if c:
                recs = passive_records(m.group(2))
                if recs is not None:
                    for x in recs:
                        x.setdefault("if", []).extend(c)
        if recs is None:
            # "A, and B" / "A; B": every part must be read
            parts = [p for p in re.split(r",? and (?=you |your |difficult |foes |it |Withdraw |a foe )|; |, (?=you |your )", s) if p.strip()]
            if len(parts) > 1:
                got = []
                for p in parts:
                    r = passive_records(p.strip(" ,"))
                    if r is None:
                        got = None
                        break
                    got.extend(r)
                recs = got
        if recs is None:
            return False
        for x in recs:
            if once:
                x["once"] = once
            if conds:
                x.setdefault("if", []).extend(conds)
            self.add(x)
        return True

    def upgrade(self, s, once):
        """'Wide Arc also pushes each foe it hits one band': a rider on the
        technique this upgrades."""
        t = self.upgrades
        m = re.fullmatch(r"An? " + re.escape(t) + r" that crits leaves the target " + STLIST, s)
        if m:
            self.add({"x": "rider", "to": t, "critSt": stlist(m.group(1))})
            return True
        m = re.fullmatch(r"A foe " + re.escape(t) + r" damages is also " + STLIST, s)
        if m:
            self.add({"x": "rider", "to": t, "st": stlist(m.group(1))})
            return True
        m = re.match(r"^(?:On a crit, )?(?:An? )?(?:" + re.escape(t) + r"(?:'s?)?|Its target|The target|It)\b(?: that hits)?(?: also)? ?(.*)$", s)
        if not m:
            return False
        rest = m.group(1)
        if re.fullmatch(r"(?:can be used|works) twice a fight(?:, and .*)?", rest) and "and" not in rest:
            self.add({"x": "rider", "to": t, "uses": 2})
            return True
        if s.startswith("On a crit"):
            r0, o0 = gambit_effects(rest.replace("leaves the target", "the target is"))
            if o0 and empty(r0):
                x = {"x": "rider", "to": t, "critSt": o0.get("st", [])}
                self.add(x)
                return True
        rest = re.sub(r"(?:each foe it hits|every foe it hits)", "the target", rest)
        r1, o = riders(rest)
        if o and empty(r1):
            x = {"x": "rider", "to": t}
            x.update(o)
            if once:
                x["once"] = once
            self.add(x)
            return True
        r2, o = gambit_effects(rest)
        if o and empty(r2):
            x = {"x": "rider", "to": t}
            x.update(o)
            self.add(x)
            return True
        return False

    def linked(self, s):
        """A sentence that changes another ability, or one play.js knows as a
        special case (the LINKS table)."""
        bare, once = once_of(s)
        for v in (s, bare):
            got = link(v)
            if got is None:
                continue
            recs, kind = got
            # "Its target also ..." only means the ability this one upgrades
            if self.upgrades and recs and all(x.get("to", self.upgrades) != self.upgrades for x in recs):
                continue
            for x in recs:
                if x["x"] == "atk+":
                    self.atk = self.atk or {}
                    for k, v in x.items():
                        if k == "st":
                            self.atk["st"] = list(dict.fromkeys(self.atk.get("st", []) + v))
                        elif k != "x":
                            self.atk[k] = v
                elif x["x"] == "atk":
                    self.atk = x["atk"]
                    self.once = once or self.once
                else:
                    self.add(x)
            if once and self.typ in ("Active", "Gambit", "Legend") and (s in SAID or self.typ == "Active"):
                self.once = once
            if kind == STORY_LINE:
                self.story += 1
            return kind or "read"
        return None

    def run(self):
        if self.typ == "Interrupt":
            rec, self.read, self.left = read_interrupt(self.text)
            if rec:
                self.once = rec.pop("once", None)
                self.fx = [rec]
            self.story = sum(1 for s in split(self.text) if STORY.search(s))
            for s in list(self.left):
                got = link(s)
                if got and all(record_ok(x) for x in got[0]):
                    self.fx.extend(got[0])
                    self.left.remove(s)
                    self.read += 1
            return self
        sents = split(self.text)
        if self.verb == "Cut":
            self.atk = {"kind": "strike", "art": 1}
        elif self.verb == "Bind":
            self.atk = {"kind": "gambit", "art": 1}
        for i, s in enumerate(sents):
            if s not in SAID and STORY.search(s) and not re.search(r"\b(once a fight|Strike|Press)\b", s):
                self.story += 1
                continue
            if i and s not in SAID and not RULE_WORDS.search(s):
                continue  # flavour
            ok = False
            import copy
            before = (len(self.fx), copy.deepcopy(self.atk), self.once)
            for v in variants(s):
                how = self.linked(v)
                if how:
                    ok = how
                elif self.typ in ("Active", "Gambit", "Legend"):
                    if self.typ == "Gambit" or i == 0 or self.atk:
                        ok = self.active(v)
                    if not ok and self.atk is None:
                        ok = self.action(v)
                    if not ok and self.atk is not None:
                        ok = self.passive_rider(v)
                    if not ok:
                        ok = self.passive(v)
                else:
                    ok = self.passive(v)
                if ok and not (all(record_ok(x) for x in self.fx[before[0]:]) and atk_ok(self.atk)):
                    ok = False
                if ok:
                    break
                del self.fx[before[0]:]
                self.atk, self.once = copy.deepcopy(before[1]), before[2]
            if ok:
                self.read += ok != STORY_LINE
            else:
                self.left.append(s)
        return self

    def passive_rider(self, s):
        """A later sentence of an active ability that adds to its attack."""
        if re.fullmatch(r"You take damage equal to your Tier(?:, on top of Single Point's)?", s):
            self.atk["selfDmg"] = "T"
            return True
        s2, o = riders(s)
        if o and empty(s2):
            for k, v in o.items():
                self.atk[k] = v
            return True
        s2, o = gambit_effects(re.sub(r"^The target (is )?also ", r"The target \1", s))  # what comes with a Press
        if o and empty(s2):
            for k, v in o.items():
                self.atk.setdefault(k, v) if k != "st" else self.atk.setdefault("st", []).extend(v)
            return True
        return self.action(s)

    def status(self):
        if self.left:
            return "part" if (self.read or self.atk) else ("story" if self.story and not self.read else "none")
        if self.read or self.atk:
            return "full"
        return "story" if self.story else "none"


def gambit_effects(s):
    """What a gambit (or a hit) does to its target."""
    o = {}

    def sub(rx, fn):
        nonlocal s
        m = re.search(rx, s)
        while m:
            fn(m)
            s = s[: m.start()] + " " + s[m.end():]
            m = re.search(rx, s)

    sub(r"^Every pact and binding on the target breaks: a bound devil or summoned thing is freed or dispelled; anything else is Stunned and loses all its Flame",
        lambda m: o.__setitem__("unbind", 1))
    s = re.sub(r"^A target within your reach (?=is )", "The target ", s)
    if s.startswith("A target within Short gains Hatred"):
        o["reach"] = 1
        s = s[len("A target within Short "):]
    s = re.sub(r"^[Tt]he target (?=can't|gains|takes|is pushed|is pinned)", "", s)
    sub(r"(?:is )?pinned down: " + STLIST, lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r"(?:is )?pushed (one|two) bands?(?: and (" + ST + r"))?",
        lambda m: (o.__setitem__("push", num(m.group(1))), o.setdefault("st", []).extend(stlist(m.group(2) or ""))))
    sub(r"^takes (\d) damage", lambda m: o.__setitem__("dmg", int(m.group(1))))
    sub(r"^gains Hatred of a creature you name", lambda m: o.__setitem__("hatred", 1))
    sub(r"(?:[Tt]he target|[Ii]t) loses (\d) Flame and its interrupt", lambda m: (o.__setitem__("drain", int(m.group(1))), o.__setitem__("noInt", 1)))
    sub(r"(?:[Tt]he target|[Ii]t) loses its interrupt(?: this round| until its next turn)?", lambda m: o.__setitem__("noInt", 1))
    sub(r"; if it's Guilty, also " + STLIST, lambda m: o.__setitem__("guiltySt", stlist(m.group(1))))
    sub(r",? and any Concealment or disguise it has ends", lambda m: o.__setitem__("unconceal", 1))
    sub(r"; a weakened devil or angel \(bloodied\) is banished from the scene", lambda m: o.__setitem__("banish", 1))
    sub(r"(?:Every|every) foe at Close (?:is|are) " + STLIST, lambda m: (o.__setitem__("area", "close"), o.setdefault("st", []).extend(stlist(m.group(1)))))
    sub(r"Everyone at Close is " + STLIST + r"(?: until your next turn)?(?: \(not you\))?",
        lambda m: (o.__setitem__("area", "close"), o.setdefault("st", []).extend(stlist(m.group(1)))))
    sub(r"(?:the |The )?target and every foe at Close to it are " + STLIST,
        lambda m: (o.__setitem__("area", "around"), o.setdefault("st", []).extend(stlist(m.group(1)))))
    sub(r"(?:[Tt]he target|[Ii]t|[Tt]he Quarry|it's|[Aa] Poisoned target)(?: is| are|'s)? " + STLIST +
        r"(?: until (?:the end of its next turn|your next turn|it spends an action(?: to recover its weapon)?))?(?: \((?:Weakened|[^)]*) until it spends an action[^)]*\))?",
        lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r"(?:it's|it is|is) " + STLIST, lambda m: o.setdefault("st", []).extend(stlist(m.group(1))))
    sub(r"(?:and )?(?:[Tt]he target|it )?gains Hatred of you", lambda m: o.__setitem__("hatred", 1))
    sub(r"(?:and )?(?:it )?can't move away from you on its next turn", lambda m: o.__setitem__("noLeave", 1))
    sub(r"(?:the target|it|The target) (?:loses|lose) (\d) Flame(?: and you gain (\d))?",
        lambda m: (o.__setitem__("drain", int(m.group(1))), o.__setitem__("gain", int(m.group(2))) if m.group(2) else None))
    sub(r"(?:and )?takes damage equal to your Tier(?: (?:x|×) 2)?",
        lambda m: o.__setitem__("dmg", "2T" if "2" in m.group(0) else "T"))
    sub(r"(?:and )?(?:it )?can't use interrupts(?: until (?:the end of (?:its|your) next turn|(?:its|your) next turn|the end of the round))?|loses its interrupt(?: this round)?",
        lambda m: o.__setitem__("noInt", 1))
    sub(r"(?:and )?can't gain Flame(?: from Presses)?(?: until (?:the end of )?(?:your|its) next turn)?", lambda m: o.__setitem__("noFlame", 1))
    sub(r"(?:and )?can't use the Art(?: until the end of its next turn)?", lambda m: o.setdefault("st", []).append("Sealed"))
    sub(r"(?:and )?you move one band", lambda m: o.__setitem__("move", 1))
    sub(r"Push (?:the target|it) (one|two|three) bands?", lambda m: o.__setitem__("push", num(m.group(1))))
    sub(r"Throw the target (one|two|three) bands?", lambda m: o.__setitem__("push", num(m.group(1))))
    sub(r"(?:; |, )?into a hazard, double damage", lambda m: o.__setitem__("hazx2", 1))
    sub(r"The target's Armor is 0 until your next turn", lambda m: o.__setitem__("strip", 1))
    sub(r"Against a foe at least two Tiers below you, defeat it outright", lambda m: o.__setitem__("slay", 2))
    s = re.sub(r"^(?:A chop to the wrist|Two fingers on the right nerve|Your walking staff takes the target's legs|"
               r"Your weapon circles the target faster than it can follow|One look of pure contempt for the impure|"
               r"An arrow close enough to brush the lashes|A thrown charge|Your stillness spreads to the target|"
               r"Open a wound to drink from|Flick shards of your skin at a foe within Short|Your stillness)\b", "", s)
    return s, o


# what an action does: (pattern, builder). Builders return effect records.
def _who(s):
    s = s.lower()
    if s.startswith("you and allies at close") or s.startswith("you and your allies at close"):
        return {"who": "team", "r": 0}
    if s.startswith("allies at close"):
        return {"who": "allies", "r": 0}
    m = re.match(r"(?:every ally|allies|up to three allies) within (short|medium)", s)
    if m:
        return {"who": "allies", "r": BAND[m.group(1).title()]}
    m = re.match(r"an ally (?:at|within) (close|short|medium)", s)
    if m:
        return {"who": "ally", "r": BAND[m.group(1).title()]}
    return None


WHO = (r"(?:Once a turn, )?([Yy]ou and (?:your )?allies at Close|[Aa]llies at Close|[Aa]llies within (?:Short|Medium)|[Ee]very ally within (?:Short|Medium)|"
       r"[Uu]p to three allies within (?:Short|Medium)|[Aa]n ally (?:at|within) (?:Close|Short|Medium))")

ACTIONS = [
    (WHO + r" (?:re)?gains? vigor equal to " + VAL + r"(?: and a boon)?",
     lambda m: dict(x="give", what="vig", n=val(m.group(2)), **_who(m.group(1)), boon=1 if "boon" in m.group(0) else 0)),
    (WHO + r" gains? \+(\d) Defense until your next turn", lambda m: dict(x="give", what="def", n=int(m.group(2)), **_who(m.group(1)))),
    (WHO + r" gains? (\d) Flame(?: and \+(\d) Defense until your next turn)?",
     lambda m: [dict(x="give", what="flame", n=int(m.group(2)), **_who(m.group(1)))] +
               ([dict(x="give", what="def", n=int(m.group(3)), **_who(m.group(1)))] if m.group(3) else [])),
    (WHO + r" regains? HP equal to " + VAL, lambda m: dict(x="give", what="hp", n=val(m.group(2)), **_who(m.group(1)))),
    (WHO + r" take half damage until your next turn", lambda m: dict(x="give", what="half", n=1, **_who(m.group(1)))),
    (r"Regain vigor equal to " + VAL + r"(?: \(once a fight\))?", lambda m: dict(x="self", what="vig", n=val(m.group(1)))),
    (r"(?:[Gg]ain|ask forgiveness for the violence you're about to inflict: gain) (\d) Flame", lambda m: dict(x="self", what="flame", n=int(m.group(1)))),
    (r"Drink your own blood: lose HP equal to your Tier, gain Flame equal to your Tier",
     lambda m: [dict(x="self", what="hp", n="-T"), dict(x="self", what="flame", n="T")]),
    (r"(?:vanish into drifting snow and wind: )?(?:[Yy]ou're|[Bb]ecome) Concealed(?: and move (one|two) bands?)?",
     lambda m: [dict(x="self", what="conceal", n=1)] + ([dict(x="self", what="move", n=num(m.group(1)))] if m.group(1) else [])),
    (r"Move (one|two) bands? through darkness and become Concealed",
     lambda m: [dict(x="self", what="move", n=num(m.group(1))), dict(x="self", what="conceal", n=1)]),
    (r"Move to any band you can see, ignoring Withdraw", lambda m: dict(x="self", what="move", n=4, tp=1)),
    (r"Every foe (?:at|within) (Close|Short|Medium) gains Hatred of you", lambda m: dict(x="foes", r=BAND[m.group(1)], hatred=1)),
    (r"Push every foe at Close one band", lambda m: dict(x="foes", r=0, push=1)),
    (r"Foes at Close take damage equal to " + VAL, lambda m: dict(x="foes", r=0, dmg=val(m.group(1)))),
    (r"(?:spray your drink in the face of )?a foe (?:at Close|within (Short|Medium))(?:(?: meets the stillness of the Worldstone)?: it's| is| it's) " + STLIST,
     lambda m: dict(x="foe", r=BAND[m.group(1)] if m.group(1) else 0, st=stlist(m.group(2)))),
    (r"spit it at a foe within (Short|Medium): it's " + STLIST, lambda m: dict(x="foe", r=BAND[m.group(1)], st=stlist(m.group(2)))),
    (r"You start Bleeding", lambda m: dict(x="self", what="wound", n=1)),
    (r"take a full extra turn(?:\. Foes can't use interrupts during it)?", lambda m: dict(x="self", what="extraTurn", n=1)),
    (r"Foes can't use interrupts during it", lambda m: dict(x="self", what="noop", n=0)),
    # Stop Time: play.js holds the rest (u.holdT, breakFocus and settleScars)
    (r"You can't use this while your focus is broken", lambda m: dict(x="self", what="noop", n=0)),
    (r"If your focus breaks before the start of your next turn after it, take damage equal to three times your Tier, ignoring Armor", lambda m: dict(x="self", what="noop", n=0)),
    (r"A Strike that misses during the extra turn breaks your focus", lambda m: dict(x="self", what="noop", n=0)),
    (r"An ally within Short takes (?:one|an extra) action now", lambda m: dict(x="give", what="act", n=1, who="ally", r=1)),
    (r"(?:clear|Clear) one status from yourself or an ally at Close, who also regains HP equal to your Tier",
     lambda m: [dict(x="give", what="clear", n=1, who="ally", r=0, me=1), dict(x="give", what="hp", n="T", who="ally", r=0, me=1)]),
    (r"An ally at Close clears one status(?: or a Wound penalty until the end of the fight)?",
     lambda m: dict(x="give", what="clear", n=1, who="ally", r=0)),
    (r"Until your next turn, foes at Close to you take a curse on attacks against anyone but you",
     lambda m: dict(x="self", what="taunt", n=1)),
    (r"(?:slap your studded skull like a bell: )?every foe at Short or closer takes a curse on its next attack",
     lambda m: dict(x="foes", r=1, curse=1)),
    (r"(?:Your weapons bear down on a foe within Short: )?it's Immobile and Vulnerable", lambda m: dict(x="foe", r=1, st=["Immobile", "Vulnerable"])),
    (r"Rescue an ally at any range within Medium, for 2 Flame", lambda m: dict(x="give", what="rescue", n=2, who="ally", r=2)),
    (r"spit burning wine: Burst at Short, your Tier in damage, all Blinded",
     lambda m: dict(x="foes", r=1, dmg="T", st=["Blinded"])),
    (r"Push a foe at Close one band; if it hits a creature or hazard, both take damage equal to your damage bonus",
     lambda m: dict(x="foe", r=0, push=1, hazDmg="E")),
    (r"Pull an Immobile or Pacified foe within Short to Close with you. It lands Prone",
     lambda m: dict(x="foe", r=1, pull=1, need=["Immobile", "Pacified"], st=["Prone"])),
    (r"Move up to two bands in a straight line and end at Close to a foe: it's Immobile until the end of its next turn",
     lambda m: dict(x="foe", r=2, pull=-1, st=["Immobile"])),
    (r"Nobody is hurt", lambda m: dict(x="self", what="noop", n=0)),
    (r"(?:An ally|[Gg]ive an ally) within (Short|Medium) (?:gains )?(?:(\d) Flame and )?(\d) Halo",
     lambda m: ([dict(x="give", what="flame", n=int(m.group(2)), who="ally", r=BAND[m.group(1)])] if m.group(2) else []) +
               [dict(x="give", what="halo", n=int(m.group(3)), who="ally", r=BAND[m.group(1)])]),
    (r"Every ally within (Short|Medium) gains (\d) Flame and ends " + STLIST,
     lambda m: [dict(x="give", what="flame", n=int(m.group(2)), who="allies", r=BAND[m.group(1)]),
                dict(x="give", what="clearSt", st=stlist(m.group(3)), n=1, who="allies", r=BAND[m.group(1)])]),
    (r"[Ee]very ally who can hear it ends being " + STLIST, lambda m: dict(x="give", what="clearSt", st=stlist(m.group(1)), n=1, who="team", r=9)),
    (r"Every foe (?:at Short or closer|within Short) is " + STLIST + r", and none of them can use interrupts until the end of the round",
     lambda m: dict(x="foes", r=1, st=stlist(m.group(1)), noInt=1)),
    (r"(?:[Ee]very foe at Close to you is|[Ee]very foe at Close is) " + STLIST, lambda m: dict(x="foes", r=0, st=stlist(m.group(1)))),
    (r"(?:[Ee]very foe at Short or closer|[Ee]very foe within Short) takes " + VAL + r" in damage",
     lambda m: dict(x="foes", r=1, dmg=val(m.group(1)))),
    (r"(?:[Bb]ecome|[Yy]ou're) Concealed and move (one|two) bands?, ignoring Withdraw",
     lambda m: [dict(x="self", what="conceal", n=1), dict(x="self", what="move", n=num(m.group(1)))]),
    (r"(?:It|it) takes " + VAL + r" in damage, ignoring Armor and Guard", lambda m: dict(x="foe", r=2, dmg=val(m.group(1)), pierce=1)),
    (r"The target is " + STLIST + r", and takes " + VAL + r" in damage", lambda m: dict(x="foe", r=2, st=stlist(m.group(1)), dmg=val(m.group(2)))),
    (r"(?:A|The air leaves a) Burst area within (Short|Medium)(?: collapses)?: everyone in it (?:is " + STLIST + r" and )?takes " + VAL +
     r" in damage(, ignoring Armor)?(?:, and is " + STLIST + r")?",
     lambda m: dict(x="foes", at="t", r=0, rng=BAND[m.group(1)], dmg=val(m.group(3)), st=stlist((m.group(2) or "") + " " + (m.group(5) or "")),
                    **({"pierce": 1} if m.group(4) else {}))),
    (r"[Aa]n ally within (Short|Medium) makes a (Press|Strike) at once(?: and gains (\d) more Flame|, (adding your Tier to its damage))?",
     lambda m: dict(x="give", what=m.group(2).lower(), n=int(m.group(3) or 0), who="ally", r=BAND[m.group(1)], **({"dmg": "T"} if m.group(4) else {}))),
    (r"[Ee]very ally within (Short|Medium) takes one action now", lambda m: dict(x="give", what="act", n=1, who="allies", r=BAND[m.group(1)])),
    (r"[Ss]wap places with an ally within (Short|Medium), and become Concealed",
     lambda m: [dict(x="give", what="swap", n=1, who="ally", r=BAND[m.group(1)]), dict(x="self", what="conceal", n=1)]),
    (r"(?:Hide an ally or yourself|[Yy]ou or an ally within (Short|Medium) is): Concealed until it attacks|"
     r"[Yy]ou or an ally within (Short|Medium) is Concealed until it attacks",
     lambda m: dict(x="give", what="conceal", n=1, who="ally", r=BAND[m.group(1) or m.group(2) or "Short"], me=1)),
    (r"Teleport up to (Medium|Long)(?:, ignoring Withdraw)?", lambda m: dict(x="self", what="move", n=BAND[m.group(1)], tp=1)),
    # traps and lines: something set on a band that springs when a foe comes
    (r"Set a trap at a band (?:up to|within) (Short|Medium)(?:: the first foe to enter is (Immobile) and takes damage equal to your damage bonus)?",
     lambda m: dict(x="trap", r=BAND[m.group(1)], **({"st": ["Immobile"], "dmg": "E"} if m.group(2) else {}))),
    (r"(?:Once a turn, )?(?:instead of a Trap, )?[Ss]et a hidden, (?:immobilising|deadly) trap in a hex within (Short|Medium)", lambda m: dict(x="trap", r=BAND[m.group(1)])),
    (r"The first foe to enter takes damage equal to twice your Tier", lambda m: dict(x="trapFx", dmg="2T")),
    (r"The first foe to enter is Immobile", lambda m: dict(x="trapFx", st=["Immobile"])),
    (r"The first foe to enter or leave that band is Immobile until it spends an action",
     lambda m: dict(x="trapFx", st=["Immobile"], leave=1, hold=1)),
    (r"Cut a line across one band within (Short|Medium)", lambda m: dict(x="trap", r=BAND[m.group(1)], line=1)),
    (r"Until your next turn, a foe that crosses it or attacks across it takes damage equal to your Tier and its move ends there",
     lambda m: dict(x="trapFx", dmg="T", stop=1, every=1, till=1, across=1)),
    (r"Until your next turn, any foe that moves to Close with you must stop there, and can't move past you to reach an ally",
     lambda m: dict(x="self", what="gate", n=1)),
    # the shape of the field: add or remove features
    (r"[Aa]dd or remove one feature(?: \(cover, high ground, difficult, hazard\))? at a band within (Short|Medium)",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="any", types=["cover", "high", "difficult", "hazard"])),
    (r"[Aa]dd or remove Cover, high ground or Difficult ground at any band within (Short|Medium)",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="any", types=["cover", "high", "difficult"])),
    (r"[Rr]emove one feature of the scene(?: \(Cover, high ground, a hazard\))? or end one spell you can see",
     lambda m: dict(x="terrain", r=9, op="remove", types=["cover", "high", "hazard", "difficult"])),
    (r"[Aa]dd a fire hazard at any band within (Short|Medium)",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="add", types=["hazard"], name="Fire", lingering=1)),
    (r"Raise cover at a band within (Short|Medium) that blocks movement through it",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="add", types=["cover", "difficult"], name="Wall")),
    (r"Make a band within (Short|Medium) difficult and a hazard",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="add", types=["difficult", "hazard"], name="Quicksand", roll=1)),
    (r"A Burst area within (Short|Medium) becomes difficult and everyone in it is Prone",
     lambda m: dict(x="terrain", r=BAND[m.group(1)], op="add", types=["difficult"], name="Broken ground", prone=1)),
    (r"[Dd]raw a circle at your band", lambda m: dict(x="terrain", r=0, op="add", types=["difficult"], name="Chalk circle", here=1)),
    (r"It's Difficult ground for foes, and foes in it can't teleport", lambda m: dict(x="terrainFx", foesOnly=1)),
    # summons
    (r"[Ss]ummon (?:up to )?two paper soldiers(?: \(one hit each\))?(?:; they act on your turn and can Press, giving you the Flame)?",
     lambda m: dict(x="summon", what="paper", n=2)),
    (r"They act on your turn, take one hit each, and can Press(?: \(their hits give you the Flame\))?", lambda m: dict(x="self", what="noop", n=0)),
    (r"[Ss]ummon an illusory double you can swap places with", lambda m: dict(x="summon", what="double", n=1)),
    (r"A foe that attacks the double loses 1 Flame", lambda m: dict(x="self", what="noop", n=0)),
    # holds
    (r"Push a held foe two bands; into a hazard, double damage", lambda m: dict(x="foe", r=0, push=2, need=["held"], hazx2=1)),
    # a sheathed blade
    (r"[Mm]ake an extra free move just before you Strike", lambda m: dict(x="self", what="stepCut", n=1)),
    (r"[Ss]heathe your blade mid-fight", lambda m: dict(x="self", what="sheathe", n=1)),
]


# ---------------------------------------------------------------- passives

def P(x, **k):
    k["x"] = x
    return k


def cond_list(s):
    rest, c = take_conds(s or "")
    return c if empty(rest) else None


PASSIVES = [
    # stat lines with conditions (flat ones are already in the creator's numbers)
    (r"\+(\d) (Defense|Armor)(?: (.+?))?", lambda m: (lambda c: None if c is None else P({"Defense": "def"}.get(m.group(2), "armor"), n=int(m.group(1)), **({"if": c} if c else {})))(cond_list(m.group(3)))),
    (r"\+(\d) (to hit|boons?|damage)(?: on (?:your )?(?:Strikes|attacks))?(?: (.+?))?",
     lambda m: (lambda c: None if c is None else P({"damage": "edge", "to hit": "hit"}.get(m.group(2), "boon"), n=int(m.group(1)), on="strike" if m.group(2) == "damage" else "attack", **({"if": c} if c else {})))(cond_list(m.group(3)))),
    (r"(?:You (?:also )?can't be|You're immune to|[Ii]mmune to|You ignore) " + STLIST + r"(?: by it)?", lambda m: P("immune", st=re.findall(ST, m.group(1)))),
    (r"You (?:also )?can't be given Hatred|[Yy]ou ignore Hatred", lambda m: P("immune", st=["Hatred"])),
    (r"Allies at Close(?: to you)? can't be (pushed|knocked Prone|" + STLIST + r")",
     lambda m: P("immune", st=["push"] if m.group(1) == "pushed" else ["Prone"] if "Prone" in m.group(1) else re.findall(ST, m.group(1)), aura=0)),
    (r"Crits against you (?:count as normal hits|deal normal damage(?: the first time each fight)?)",
     lambda m: P("nocrit", n=1, **({"once": "fight"} if "first time" in m.group(0) else {}))),
    (r"You start each fight with (\d) Halo", lambda m: P("startHalo", n=int(m.group(1)))),
    (r"(?:Gain \+1 Flame|\+1 Flame) each round you're in reach of two or more foes",
     lambda m: P("trig", on="turn", what="flame", n=1, **{"if": ["crowd:2"]})),
    (r"At the start of your turn, gain (\d) Flame for every two foes at Close to you",
     lambda m: P("trig", on="turn", what="flame", n="crowdHalf")),
    (r"({ST}|[Bb]loodied) foes take \+(\d) damage from your Strikes".replace("{ST}", ST),
     lambda m: P("dmg", n=int(m.group(2)), on="strike", **{"if": ["tBloodied" if m.group(1).lower() == "bloodied" else "tSt:" + m.group(1)]})),
    (r"Your Strikes against (devils|angels) (?:ignore their Armor|deal \+(\d) damage)",
     lambda m: P("dmg" if m.group(2) else "pierce", n=int(m.group(2)) if m.group(2) else "all", on="strike", **{"if": [m.group(1)[:-1]]})),
    (r"You can't be (pushed|knocked Prone)(?:, (?:pulled )?or made Immobile| or made Immobile)?",
     lambda m: P("immune", st=(["push"] if "push" in m.group(1) else ["Prone"]) + (["Immobile"] if "Immobile" in m.group(0) else []))),
    (r"You can't be pushed while you haven't moved this turn", lambda m: P("immune", st=["push"], **{"if": ["still"]})),
    (r"You can't be (\w+) or (\w+)", lambda m: P("immune", st=stlist(m.group(1) + " and " + m.group(2))) if stlist(m.group(1) + " and " + m.group(2)) and len(stlist(m.group(1) + " and " + m.group(2))) == 2 else None),
    (r"\+(\d) to clash(?:es)? of wills?", lambda m: P("clash", n=int(m.group(1)))),
    (r"(?:Start (?:each|every) fight with|start the fight with) \+(\d) Flame(?: and (\d) Halo)?",
     lambda m: [P("startF", n=int(m.group(1)))] + ([P("startHalo", n=int(m.group(2)))] if m.group(2) else [])),
    (r"\+(\d) starting Flame", lambda m: P("startF", n=int(m.group(1)))),
    (r"(?:When you drop a foe|Dropping a foe)(?:,)? (?:gives you|gain|restores) (?:(\d) Flame|HP equal to your Tier)(?: and (\d) Halo)?",
     lambda m: [P("trig", on="drop", what="flame" if m.group(1) else "hp", n=int(m.group(1)) if m.group(1) else "T")] +
               ([P("trig", on="drop", what="halo", n=int(m.group(2)))] if m.group(2) else [])),
    (r"When you drop a foe, gain (\d) Flame and (\d) Halo",
     lambda m: [P("trig", on="drop", what="flame", n=int(m.group(1))), P("trig", on="drop", what="halo", n=int(m.group(2)))]),
    (r"When a foe(?: at Close)? misses you, (?:gain (\d) Flame|it loses (\d) Flame)(?: \(once a round\))?",
     lambda m: P("trig", on="missed", what="flame" if m.group(1) else "drain", n=int(m.group(1) or m.group(2)), **({"if": ["close"]} if "at Close" in m.group(0) else {}))),
    (r"After a Strike that hits, gain (\d) Flame", lambda m: P("trig", on="strikeHit", what="flame", n=int(m.group(1)))),
    (r"When a Strike damages you, gain (\d) Flame", lambda m: P("trig", on="hurt", what="flame", n=int(m.group(1)))),
    (r"When an ally at Close is defeated, gain (\d) Flame and (\d) Halo",
     lambda m: [P("trig", on="allyDown", what="flame", n=int(m.group(1))), P("trig", on="allyDown", what="halo", n=int(m.group(2)))]),
    (r"When you win a clash of wills?, gain (\d) (Flame|Halo)", lambda m: P("trig", on="clashWin", what=m.group(2).lower(), n=int(m.group(1)))),
    (r"When you roll a 1-5 on an attack, gain 1 Flame", lambda m: P("trig", on="lowRoll", what="flame", n=1)),
    (r"At the start of your turn, one ally at Close gains (\d) Flame", lambda m: P("trig", on="turn", what="allyFlame", n=int(m.group(1)))),
    (r"When you become bloodied, end one status on yourself", lambda m: P("trig", on="bloodied", what="clear", n=1, again=1)),
    (r"(?:at the start of your turn, )?clear one status from yourself", lambda m: P("trig", on="turn", what="clear", n=1)),
    (r"(Bladed|Unarmed) attacks deal (\d) less damage to you", lambda m: P("dr", n=int(m.group(2)), tag=m.group(1))),
    (r"(?:Attacks against you|Foes with Hatred of you|Foes you've made Exposed this fight) take a curse(?: on (?:Strikes|attacks) against you)?",
     lambda m: P("curseIn", n=1, **({"if": ["aHatred"]} if "Hatred" in m.group(0) else {"if": ["aExposedByMe"]} if "Exposed" in m.group(0) else {}))),
    (r"Your (Presses|Strikes|Bow Strikes|Unarmed Strikes) reach " + BANDS,
     lambda m: P("reach", n=BAND[m.group(2)], on="press" if m.group(1) == "Presses" else "strike", **({"tag": m.group(1).split()[0]} if " " in m.group(1) else {}))),
    (r"Your Presses reach (Short|Medium), and a Press that hits from (?:Short|further) gives \+1 Flame",
     lambda m: [P("reach", n=BAND[m.group(1)], on="press"), P("trig", on="pressHit", what="flame", n=1, **{"if": ["far"]})]),
    (r"A Press that hits also makes the target lose (\d) Flame", lambda m: P("trig", on="pressHit", what="drain", n=int(m.group(1)))),
    (r"A Press that hits a foe you've made Immobile gives \+(\d) Flame", lambda m: P("trig", on="pressHit", what="flame", n=int(m.group(1)), **{"if": ["tSt:Immobile"]})),
    (r"If both kicks of Two Kicks are at the same foe, it's also Dazed, once a fight for each foe", lambda m: rider("Two Kicks", bothSt=["Dazed"])),
    (r"(?:Your )?(?:Strikes|Strikes that hit) (?:that hit )?make the target " + STLIST, lambda m: P("onhit", on="strike", st=stlist(m.group(1)))),
    (r"(?:Kick Them While Down: )?\+(\d) to hit Prone foes", lambda m: P("hit", n=int(m.group(1)), on="attack", **{"if": ["tSt:Prone"]})),
    (r"Your free move covers two bands", lambda m: P("freeMove", n=2)),
    (r"Sprint is free once per turn", lambda m: P("freeSprint", n=1)),
    (r"No interrupts can be used against you during your turn, except for a clash of wills", lambda m: P("noIntVs", n=1)),
    (r"Foes of a lower Tier can't clash your Strikes", lambda m: P("noClashLower", n=1)),
    (r"Your first attack each round counts as made from high ground, wherever you stand", lambda m: P("high", n=1, **iff("firstRound"))),
    (r"(?:Foes at Close|Foes at Close to you) take a curse on (?:Strikes|attacks) against you", lambda m: P("curseIn", n=1, **{"if": ["aClose"]})),
    (r"While two or more foes are at Close to you, attacks against you from Short or further take a curse", lambda m: P("curseIn", n=1, **iff("crowd:2", "far"))),
    (r"Foes at Close gain 1 less Flame from Presses against you", lambda m: P("pressLess", n=1, **iff("aClose"))),
    (r"Start each fight with vigor equal to half your Tier \(rounded up\)", lambda m: P("trig", on="fightStart", what="vig", n="hT")),
    (r"The first time you're bloodied each fight, gain vigor equal to half your Tier \(rounded up\)", lambda m: P("trig", on="bloodied", what="vig", n="hT", once="fight")),
    (r"When a foe at Close misses you, it takes damage equal to half your Tier \(rounded up\)", lambda m: P("trig", on="missed", what="hurtSrc", n="hT", **iff("close"))),
    (r"(?:Once a round, )?[Ww]hen a foe misses you, clear one status from yourself", lambda m: P("trig", on="missed", what="clear", n=1, once="round", **iff("hasBad"))),
    (r"The first foe whose Strike hits you each fight takes damage equal to half your Tier \(rounded up\)", lambda m: P("trig", on="hit", what="hurtSrc", n="hT", once="fight")),
    (r"While you're bloodied, attacks deal 1 less damage to you", lambda m: P("dr", n=1, **iff("bloodied"))),
    (r"While you're bloodied, attacks deal less damage to you, equal to half your Depth", lambda m: P("dr", n="hD", **iff("bloodied"))),
    (r"A clash of wills that would be a stand-off is a win for you", lambda m: tag("tieWins")),
    (r"\+(\d) to clashes of wills against anyone with more Flame than you", lambda m: P("clash", n=int(m.group(1)), **iff("moreFlame"))),
    (r"You ignore hazards and push effects", lambda m: [P("immune", st=["push"]), P("nohaz", n=1)]),
    (r"(?:Your free move ignores Withdraw|Withdraw never costs you an action|Free move doesn't trigger Withdraw)", lambda m: P("freeWithdraw", n=1)),
    (r"\+(\d) HP per Tier|\+(\d) Guard|\+(\d) Armor", lambda m: P("stat", n=0)),  # in the creator's numbers already
    (r"(?:[Dd]ifficult features(?: and hazards of the ground)? never slow you|in combat, you can't be slowed|Your free move ignores difficult features|Every move you make ignores difficult features: .+)",
     lambda m: P("nodiff", n=1)),
    (r"While bloodied, \+(\d) damage", lambda m: P("edge", n=int(m.group(1)), on="strike", **{"if": ["bloodied"]})),
    (r"Being winded doesn't curse your attacks", lambda m: P("tag", k="calm")),
    (r"While bloodied, your Strikes deal \+(\d) damage",
     lambda m: P("dmg", n=int(m.group(1)), on="strike", **{"if": ["bloodied"]})),
    (r"While your Depth is (\d) or more, \+1 Defense for each foe at Close beyond the first \(max \+(\d)\)",
     lambda m: P("def", n="crowd", max=int(m.group(2)), **iff("depth:" + m.group(1)))),
    (r"The first time a foe misses you each fight, gain 2 Halo", lambda m: P("trig", on="missed", what="halo", n=2, once="fight")),
    (r"\+1 Defense for each foe at Close(?: to you)? beyond the first(?: \(max \+(\d)\))?",
     lambda m: P("def", n="crowd", max=int(m.group(1)) if m.lastindex and m.group(1) else 9)),
    (r"\+1 damage for each foe at Close to you \(max Tier\)", lambda m: P("edge", n="foesClose", on="strike", max="T")),
    (r"Your area Strikes deal full damage instead of half", lambda m: P("fullArea", n=1)),
    # Art Forms (art.md)
    (r"Your spells aimed at a creature add your Will die to hit", lambda m: P("hit", n="W", on="attack", **{"if": ["art"]})),
    (r"A target of a higher Tier resists with a curse per Tier of difference", lambda m: P("artResist", n=1)),
    (r"[Ss]pend your Will die to teleport one band per point shown(?: \(Medium at most\))?, ignoring Withdraw and features",
     lambda m: P("divided", n=2)),
    (r"[Aa]dd or remove one feature(?: \(cover, high ground, difficult, hazard\))? at a band up to Medium", lambda m: P("command", n=2)),
    (r"Spending your Will die makes it two features", lambda m: P("stat", n=0)),
    (r"Your attacks with (?:it|them) reach " + BANDS, lambda m: [P("reach", n=BAND[m.group(1)], on="strike"), P("reach", n=BAND[m.group(1)], on="press")]),
    (r"Your first Strike each fight deals \+1 damage, or \+Tier against a foe of a higher Tier",
     lambda m: [P("dmg", n=1, on="strike", **{"if": ["first", "!higher"]}), P("dmg", n="T", on="strike", **{"if": ["first", "higher"]})]),
    (r"Allies at Close(?: to you)? get \+(\d) (Defense|Armor|to hit|damage)(?: (.+?))?",
     lambda m: (lambda c: None if c is None else P("aura", what={"Defense": "def", "Armor": "armor", "to hit": "hit", "damage": "edge"}[m.group(2)],
                                                   n=int(m.group(1)), r=0, **({"if": c} if c else {})))(cond_list(m.group(3)))),
    (r"[Aa] foe that Strikes you from Close takes (\d) damage", lambda m: P("trig", on="hit", what="hurtSrc", n=int(m.group(1)), **{"if": ["close"]})),
    # traps, the field, pushes into hazards
    (r"Your Strikes remove one feature(?: \(cover, high ground\))? at the target's band", lambda m: P("breakFeat", on="strike", types=["cover", "high"])),
    (r"A Strike that hits a foe in cover also removes that cover", lambda m: P("breakFeat", on="strike", types=["cover"], need="cover")),
    (r"Your Strikes ignore cover and destroy one feature at Close",
     lambda m: [P("ignCover", n=1, on="strike"), P("breakFeat", on="strike", types=["cover", "high", "difficult"], **{"if": ["close"]})]),
    (r"Features you remove with Break the Ground become hazards", lambda m: P("breakHaz", n=1)),
    (r"Your Areas destroy features and leave hazards", lambda m: [P("breakFeat", on="strike", types=["cover", "high"], **{"if": ["area"]}), P("breakHaz", n=1)]),
    (r"A Strike that pushes a foe into a hazard deals \+Tier damage", lambda m: P("hazPush", n="T")),
    (r"Pushing a foe into a hazard(?: or a wall)? deals your Tier \+ 2 damage(?: instead of 2)?", lambda m: P("hazPushSet", n="T+2")),
    (r"When you push a foe into a band that holds another foe, both take damage equal to your damage bonus", lambda m: P("pushCrash", n="E")),
    # marks
    (r"You always know where it is", lambda m: P("stat", n=0)),
    (r"[Yy]our first attack against it each round gets \+(\d) to hit", lambda m: P("hit", n=int(m.group(1)), on="attack", **{"if": ["tMarked", "firstRound"]})),
    # holds and the gate
    (r"A foe you hold takes damage equal to your Tier at the start of each of its turns", lambda m: P("holdDmg", n="T")),
    (r"A Strike against a foe you're holding pushes it (one|two) bands? when you let go", lambda m: P("holdPush", n=num(m.group(1)), on="strike")),
    (r"A Sweep against a foe you're holding also pushes it (one|two) bands? when you let go", lambda m: P("holdPush", n=num(m.group(1)), on="strike", **{"if": ["area"]})),
    (r"Foes can't move past you at Close (?:without spending an action|at all)", lambda m: P("gate", n=1)),
    # Shivering Arrow: what each stage of Hold does is written out in play.js (HOLD_EDGE)
    (r"A drawn Strike gets \+1 to hit for each Hold after the first \(max \+(\d)\)", lambda m: P("drawHit", n=1, max=int(m.group(1)))),
    (r"[Yy]our next drawn Strike gets \+1 boon", lambda m: P("boon", n=1, on="strike", **{"if": ["drawn"]})),
    (r"Drawn Strikes reach any distance in the scene and beyond, if you know where the target is", lambda m: P("stat", n=0)),
    (r"Using Pin doesn't spend or break your draw", lambda m: P("stat", n=0)),
]


# ---------------------------------------------------------------- abilities that change other abilities
# Upgrades (and a few passives) whose sentence names another ability, or leans
# on something only play.js can see. Each sentence is matched whole and gives
# records of these kinds besides the usual ones:
#
#   rider   changes the attack `to` makes ("set" replaces a value, "if" limits it)
#   irider  changes the interrupt `to`: "set" its limits, add to "do", "miss" or "works"
#           ("works": what follows when a hit it answers turns into a miss)
#   frider  changes what the action `to` does: "on" picks its records, "set" and "st"
#           change them, "add" appends more
#   prider  changes the passive records of `to`: "on" picks them, "set" or "swap"
#           (one condition for another) changes them
#   tag     a switch play.js looks up by name ("k")
#
# STORY marks a sentence with nothing to do inside a fight; NOTE one that play
# mode already behaves as.
STORY_LINE, NOTE = "story", "note"


def rider(to, **k):
    return dict(x="rider", to=to, **k)


def irider(to, **k):
    return dict(x="irider", to=to, **k)


def frider(to, on=None, **k):
    return dict(x="frider", to=to, **({"on": on} if on else {}), **k)


def prider(to, **k):
    return dict(x="prider", to=to, **k)


def tag(k, **o):
    return dict(x="tag", k=k, **o)


def iff(*c):
    return {"if": list(c)}


UNTIL = r"(?: until the end of its next turn)?"
LINKS = [
    # The Art of Cutting
    (r"If you have more Flame than a foe once you've Pressed it, that Press gives two stacks of The Line", tag("cleanLine2")),
    (r"On a crit, make a second Strike against another foe at no Flame cost, wagering what you just spent", P("again", n=1, **iff("crit"))),
    (r"Meti's Infinite Edge also triggers on any Declared Strike that hits", P("again", n=1, **iff("declared"))),
    (r"The shade Afterimage leaves behind makes a Press against the attacker with your bonus, which gives you no Flame but lowers its Guard by 2",
     irider("Afterimage", do=[dict(e="shadePress")])),
    # Sword Law
    (r"[Ww]hen your Strike hits, you may push the target one band", P("push", n=1, on="strike")),
    # both are in the creator's numbers (inStats), so play mode only adds them for the rest
    (r"\+2 damage \(\+3 from Tier III\)", [P("edge", n=2, on="strike"), P("edge", n=1, on="strike", **iff("tier:3"))]),
    (r"\+1 Defense; \+1 HP per Tier", P("def", n=1)),
    (r"\+2 damage \(\+3 from Tier III\); \+1 HP per Tier",
     [P("edge", n=2, on="strike"), P("edge", n=1, on="strike", **iff("tier:3"))]),
    (r"If you made a Strike on your last turn, your Strikes get \+1 to hit", P("hit", n=1, on="strike", **iff("swung"))),
    (r"You can stop a sword, but not its weight: a foe at Close that clashes your Strike takes damage equal to your Tier, minus Armor, whoever wins", tag("weight")),
    (r"Your Strikes take no curse for a foe's higher Tier", P("ignScale", n=1, on="strike", **iff("higher"))),
    (r"On your first turn of a fight, your first Strike ignores Guard and gets \+1 boon",
     [P("ignGuard", n=1, on="strike", **iff("openTurn", "first")), P("boon", n=1, on="strike", **iff("openTurn", "first"))]),
    (r"\+1 Defense against foes at Close while you haven't moved away from a foe this turn", P("def", n=1, **iff("noRetreat", "close"))),
    (r"A move that brings you closer to any foe doesn't count", NOTE),
    (r"A foe your Strike hits gains Hatred of you" + r" until the end of its next turn", P("onhit", on="strike", st=["Hatred"])),
    (r"The first time your Strike hits each foe in a fight, it's Dazed and gains no Flame from Presses until the end of its next turn",
     P("onhit", on="strike", st=["Dazed"], foeOnce=1, dry=1)),
    (r"Hesitation is defeat: if you end your turn with a foe at Close and you didn't make a Strike, lose 1 Flame", tag("hesitation")),
    (r"When a Strike pushes a foe, you may follow it one band for free", tag("follow")),
    (r"Splitting Blow counts your wager twice instead of one and a half times", rider("Splitting Blow", set={"wagerMult": 2})),
    (r"Wide Arc deals full damage to mobs", rider("Wide Arc", mobFull=1)),
    (r"If it drops a foe, you may move one band for free, ignoring Withdraw", rider("Wide Arc", dropStep=1)),
    (r"After you drop a foe, your first Strike on your next turn ignores Guard too", P("ignGuard", n=1, on="strike", **iff("dropLast", "firstTurn"))),
    (r"You can't be pushed, and foes gain 1 less Flame from Presses that hit you",
     [P("immune", st=["push"]), P("pressLess", n=1)]),
    (r"A foe with Hatred of you also can't Withdraw from you", tag("leash")),
    (r"Your next Strike against a foe you filled with death ignores Armor",
     P("pierce", n="all", on="strike", spend="Fill Him with Death", **iff("by:Fill Him with Death"))),
    (r"Death is already in your body: you can't be Pacified, and while you're bloodied your Declared Strikes deal \+2 damage",
     [P("immune", st=["Pacified"]), P("dmg", n=2, on="strike", **iff("bloodied", "declared"))]),
    (r"You can't be knocked Prone while you hold a sword", P("immune", st=["Prone"], tag="Bladed")),
    (r"\+1 to clashes of wills? against devils and anything of black flame", P("clash", n=1, **iff("devil"))),
    # Pankrash Circle Fighting (the Turn and Stillness are written out in play.js)
    (r"Your One-Point Blow against a foe you hold gets \+1 boon", rider("One-Point Blow", boons=1, **iff("tHeld"))),
    # Ki Rata
    (r"your Unarmed Strikes deal extra damage equal to your Tier \+ 2 to a foe you've hit with a Press this turn",
     P("edge", n="T+2", on="strike", tag="Unarmed", **iff("tPressed", "focused"))),
    (r"Your limit is Tier \+ 2 Flame \(or 6, if that's higher\)", NOTE),  # in the recoil below
    (r"If you put more than your limit into a Strike or a Ki Rata technique, take 1 damage for each Flame past it, hit or miss, ignoring Armor",
     P("recoil", over=2, floor=6)),
    (r"If you're Dazed, Stunned, knocked Prone or lose a clash of wills in this Form, your focus breaks: "
     r"until the start of your next turn, you lose Single Point's extra damage and you're Exposed to the next Strike against you", tag("focus")),
    (r"Once a fight, when your focus would break, it holds", tag("holdFocus", once="fight")),
    # a second way to spend a use of Coil Away ("with")
    (r"(?:Once a fight, )?[Ww]hen you use Coil Away, you can spend 3 Flame to be gone before the blow lands: the Strike misses instead, and you may move one band",
     dict(x="int", on="hit", k="strike", who="self", once="fight", cost=3, do=[dict(e="miss"), dict(e="move", n=1)], **{"with": "Coil Away", "if": ["focused"]})),
    (r"You can't do this while your focus is broken", NOTE),
    (r"While you're in this Form, passives and interrupts from your other styles don't work, and neither does a companion art", tag("alone")),
    (r"Once a fight, Single Point's self-damage doesn't hurt you, but you gain no Flame at the start of your next turn", tag("channel", once="fight")),
    # Wings on the Breath: a button of its own in play.js (u.airWings: turns left)
    (r"Once a fight, on your turn, you can show your Krayu Mat Wings in Single Point without spending an action", tag("breathWings", once="fight")),
    (r"They stay out through this turn and your next one, then fold safely", NOTE),
    (r"While these Wings are out, you can fly, your Strikes reach Short, and once a turn a Strike that hits deals extra damage equal to three times your Tier",
     [P("flies", n=1, **iff("winged")), P("reach", n=1, on="strike", **iff("winged")), P("dmg", n="3T", on="strike", once="turn", **iff("winged"))]),
    (r"A Strike that misses while they're out breaks your focus", NOTE),
    (r"If your focus breaks while they're out, they fold and you take damage equal to twice your Tier, ignoring Armor", NOTE),
    # One Slow Breath is a button of its own in play.js
    (r"You can put your other action into a Strike \(Strike \+ Action\)", tag("slowBreath")),
    (r"However much Flame you use, none of it is past your limit, and the foe counts as Pressed", NOTE),
    (r"If you made no Strike on your last turn, your limit is 2 Flame higher this turn", tag("heldBreath")),
    (r"This counts on your first turn of a fight", NOTE),
    (r"Once a fight, when the damage you do to yourself with Ki Rata would drop you, you're left at 1 HP instead, and Dazed until the end of your next turn", tag("nineStrikes", once="fight")),
    (r"The first time you Press each foe in a fight, learn its Defense and Armor, and your next Strike against it gets \+1 boon",
     [P("trig", on="pressHit", what="points"), P("boon", n=1, on="strike", spend="Count the Points", **iff("by:Count the Points"))]),
    (r"Your Presses and your One-Point Blow reach Short", [P("reach", n=1, on="press"), rider("One-Point Blow", reach=1)]),
    (r"When Ten-Point Blow hits, the target's heart stops for a beat at the end of its next turn: it takes damage equal to three times your Tier, ignoring Armor",
     rider("Ten-Point Blow", heart="3T")),
    (r"When your Strike drops its target, you can make the same blow again at another foe in reach, just as hard", tag("doubling")),
    (r"It costs no Flame and ignores Guard, but you take damage equal to half your Tier \(rounded up\), ignoring Armor|Keep going while each blow drops its target", NOTE),
    (r"When Breathing Method gives you 2 Flame, the target loses 2", P("trig", on="pressHit", what="drain", n=2, once="turn")),
    (r"Your Strikes deal extra damage equal to half your Tier \(rounded up\) to a foe that hasn't acted yet this round", P("edge", n="hT", on="strike", **iff("notActed"))),
    (r"When you wager 8\+ Flame on a Strike at one foe, it deals 8 extra damage",
     P("dmg", n=8, on="strike", **iff("wager:8", "!area"))),
    (r"A One-Point Blow against a Weakened foe also leaves it Sealed" + UNTIL + r", once a fight for each foe", rider("One-Point Blow", stFirst=["Sealed"], **iff("tSt:Weakened"))),
    (r"You can choose to leave any foe you drop alive and conscious, and they can't act until the end of the scene", NOTE),
    (r"During the extra turn from Stop Time, a missed Strike costs you no Flame", tag("noMissLoss", **iff("extraTurn"))),
    (r"During the extra turn from Stop Time, a Strike that hits a mob, or a foe two or more Tiers below you, defeats it outright",
     [P("slay", n=1, on="strike", **iff("extraTurn", "mob")), P("slay", n=1, on="strike", **iff("extraTurn", "!mob", "below:2"))]),
    # Empty Palms
    (r"Your Strikes deal \+2 damage to anything bigger than you: devils unbound, monsters, Legends and foes of a higher Tier",
     P("dmg", n=2, on="strike", **iff("bigger", "form:Aligned Meridians"))),
    (r"In Aligned Meridians, they reach one band further than your Strikes", NOTE),  # airReach in play.js
    (r"If Ovis' Palm pushes the target into a hazard or another foe, both take damage equal to your damage bonus", rider("Ovis' Palm", crash="E")),
    (r"After Ovis' Palm, you can move one band any way you like, for free, ignoring Withdraw", rider("Ovis' Palm", after="move")),
    (r"Little-Finger Parry works on a roll of 3-6", irider("Little-Finger Parry", set={"chance": 3})),
    (r"Little-Finger Parry can protect an ally at Close instead of you", irider("Little-Finger Parry", set={"who": "any", "r": 0})),
    (r"When a foe at Close misses you, push it one band away", P("trig", on="missed", what="pushSrc", n=1, **iff("close"))),
    (r"The foe Knees and Jabs pushes also takes 2 damage", P("trig", on="missed", what="hurtSrc", n=2, **iff("close"))),
    (r"Made for Monsters adds your Tier in damage instead of 2", P("dmg", n="T-2", on="strike", **iff("bigger", "form:Aligned Meridians"))),
    # Krayu Mat and Aguray Mat
    (r"Resplendent Soul also counts against the dead and anything raised or bound by the Art, and against anything bigger than you or of a higher Tier", tag("divineDead")),
    (r"Strikes that Resplendent Soul makes divine also deal \+Tier damage", tag("divineDeep")),
    (r"Primal Movement's bonus also counts against every Legend, whatever its size or Tier", P("edge", n=1, on="strike", **iff("legend", "!higher"))),
    (r"If both rolls of Twin Soul Form would hit, add your Tier to the damage", rider("Twin Soul Form", bothDmg="T")),
    (r"When the flower closes at the start of your next turn, every foe within Short burns again for your Tier, ignoring Armor", tag("bloomShuts")),
    (r"Six Wings also pushes every foe it hits one band for each stage showing", rider("Six Wings", push="shown")),
    (r"Pyre reaches foes at Medium", frider("Pyre", on="foes", set={"r": 2})),
    (r"After Stiff Sadness triggers, your next Strike this fight counts as Declared, and a miss loses only 1 Flame", tag("griefFire")),
    # Twenty Five Purities / Pattram and others
    # what a breath is, and what "winded" means: play.js, breathe() and winded()
    (r"your Unarmed attacks, with the edge of a hand, foot or finger, are also Bladed, unless they're Blunt", [tag("alsoBladed"), tag("wind")]),
    (r"Each Strike you make in this Form that's both Unarmed and Bladed costs one breath, hit or miss, and deals \+4 damage \(\+6 from Tier III\)",
     [P("edge", n=4, on="strike", tag="Unarmed + Bladed", **iff("breath")), P("edge", n=2, on="strike", tag="Unarmed + Bladed", **iff("breath", "tier:3"))]),
    (r"With no breath left you're winded(?: \(below\))?", NOTE),
    (r"While you have breath, your Strikes get \+1 to hit", P("hit", n=1, on="strike", tag="Unarmed + Bladed", **iff("breath"))),
    (r"Your Strikes deal their damage straight past vigor", P("pastVig", n=1, on="strike")),
    (r"Drawn Strikes also deal their damage straight past vigor", P("pastVig", n=1, on="strike", **iff("drawn"))),
    (r"Sunder Armour lowers the target's Armor by 2 instead of 1", prider("Sunder Armour", set={"n": 2})),
    (r"A foe Sever Rock drops is scattered to thirty places: it can't be Rescued, and a devil or angel can't return", rider("Sever Rock", noReturn=1, breathBack=1)),
    (r"First Blood gives \+2 starting Flame instead of \+1", P("startF", n=1)),
    (r"A Few Serious Blows also applies to your first Strike against each new foe", prider("A Few Serious Blows", swap={"first": "tNew"})),
    (r"If your Press and Strike both hit the same foe in one turn, the Strike deals \+1 damage", P("dmg", n=1, on="strike", **iff("tPressed"))),
    (r"Two Blows, One Breath adds \+2 damage instead of \+1", P("dmg", n=1, on="strike", **iff("tPressed"))),
    (r"Each foe Terrible Sight drops gives another Strike at a new foe in reach, up to your Tier Strikes in all", rider("Terrible Sight", set={"chain": "T"})),
    (r"A foe that hits you with an Unarmed attack takes 1 damage",
     [P("trig", on="hit", what="hurtSrc", n=1, **iff("aTag:Unarmed")), P("trig", on="pressed", what="hurtSrc", n=1, **iff("aTag:Unarmed"))]),
    (r"Strike, and if it drops the target, Strike another foe in reach, wagering the same Flame again at no cost", dict(x="atk", atk={"kind": "strike", "chain": 2, "same": 1})),
    (r"Each Strike costs its breath as usual", NOTE),
    (r"It gets Sword Hand's extra damage and costs no breath, even if you're winded", NOTE),  # play.js, strikeNow (o.last)
    # Two Kicks and the kicking trees
    (r"Your first Press each fight gives 1 more Contempt", P("pressContempt", n=1, on="press", once="fight")),
    (r"None of your Presses can be answered by an interrupt", P("noInt", n=1, on="press")),
    (r"If both kicks of Two Kicks are at the same foe, you may also push it one band", rider("Two Kicks", bothPush=1)),
    (r"After Rain of Heels moves you, make one Press against a foe at Close to where you land", rider("Rain of Heels", landPress=1)),
    # what a miss does is in play.js: prideMiss, scornHate, mocked, shameOn
    (r"A foe whose attack misses you gains Hatred of you until the end of its next turn", tag("scornMiss")),
    (r"A foe you Press gains the same Hatred", tag("scornPress")),
    (r"When a foe misses you, it can't clash with you or use an interrupt against you until the end of your next turn", tag("mock")),
    (r"Your Strikes against a foe you've mocked also get \+1 boon", P("boon", n=1, on="strike", **iff("tMocked"))),
    (r"The first time each foe misses you in a fight, it can't attack anyone but you until the end of its next turn", tag("shame")),
    (r"At the start of your turn, gain 1 Contempt if two or more foes are at Close", P("trig", on="turn", what="contempt", n=1, **iff("crowd:2"))),
    (r"After a Press hit this turn, your kicks also reach Short when you Strike", P("reach", n=1, on="strike", tag="Unarmed", **iff("pressHit"))),
    (r"A Press that hits from Short also pulls the target to Close", P("pullClose", n=1, on="press", **iff("far"))),
    (r"Sweep also knocks Prone a second foe at Close to the target", rider("Sweep", nearSt=["Prone"])),
    (r"[Ww]hile an ally is at Close to your target, your Press from Short gives 1 more Contempt", P("pressContempt", n=1, on="press", once="round", **iff("tAllyClose", "far"))),
    # Head of John
    (r"Your first Headbutt that hits each foe in a fight deals your Tier in extra damage", P("dmg", n="T", on="strike", **iff("tUnbutted"))),
    (r"Your first Headbutt that crits on each foe in a fight leaves it Stunned", rider("Headbutt", critSt=["Stunned"], critOnce=1)),
    (r"The first time you use it on each foe in a fight, it's also Stunned", P("atk+", stFirst=["Stunned"])),
    (r"Bladed attacks deal 1 less damage to you, and a foe whose Bladed attack hits you loses 1 Guard, as if you'd hit it with a Press",
     [P("dr", n=1, **iff("aTag:Bladed")), P("trig", on="hit", what="guardSrc", n=1, **iff("aTag:Bladed")), P("trig", on="pressed", what="guardSrc", n=1, **iff("aTag:Bladed"))]),
    (r"Skin Turns Blades also works against Unarmed attacks, and it takes 2 off the damage instead of 1",
     [P("dr", n=1, **iff("aTag:Bladed")), P("dr", n=2, **iff("aTag:Unarmed", "!aTag:Bladed")), P("trig", on="hit", what="guardSrc", n=1, **iff("aTag:Unarmed", "!aTag:Bladed")),
      P("trig", on="pressed", what="guardSrc", n=1, **iff("aTag:Unarmed", "!aTag:Bladed"))]),
    (r"Bladed attacks (?:can't crit you|can't crit against you)", P("nocrit", n=1, **iff("aTag:Bladed"))),
    (r"Skull Charge also knocks Prone a second foe at Close to the target", rider("Skull Charge", nearSt=["Prone"])),
    (r"Take It on the Brow can also block a Strike aimed at an ally at Close", irider("Take It on the Brow", set={"who": "any", "r": 0})),
    (r"When you use Take It on the Brow, the attacker takes a curse on its next attack", irider("Take It on the Brow", do=[dict(e="curseNext")])),
    # Demon Flips the Cart (the fire, Fuel and eating are written out in play.js: see CODED)
    (r"Lift or throw anything up to a cart; thrown objects deal Strike damage at Short", P("reach", n=1, on="strike")),
    (r"Thrown objects reach Medium", P("reach", n=2, on="strike")),
    (r"When you throw a foe into another foe, both take damage equal to your damage bonus", P("pushCrash", n="bonus", **iff("threw"))),
    (r"Foes Throw the Ship hits are buried: Immobile until they spend an action to dig themselves out", rider("Throw the Ship", st=["Immobile"], untilAct=1)),
    (r"while the fire is lit, hurl something huge: Wave area, Strike damage to all in it", dict(x="atk", atk={"lit": 1, "kind": "strike", "area": "wave", "reach": 2, "full": 1})),
    (r"While the fire is lit, a foe that Presses you from Close takes damage equal to half your Tier \(rounded up\), minus Armor",
     P("trig", on="pressed", what="hurtSrc", n="hT", arm=1, **iff("close", "lit"))),
    (r"Foes can't move past you at Close without your leave", P("gate", n=1)),
    (r"Each foe Burning Sweat hurts also loses 1 Guard, as if you'd hit it with a Press", frider("Burning Sweat", on="foes", set={"guard": 1})),
    (r"Each foe Burning Sweat hurts gives you 1 vigor", frider("Burning Sweat", on="foes", set={"vigPer": 1})),
    (r"Burning Sweat also hurts foes at Short", frider("Burning Sweat", on="foes", set={"r": 1})),
    (r"While you're burning empty, \+1 to hit", P("hit", n=1, on="attack", **iff("noFuel"))),
    (r"While you're burning empty, your Strikes can't be clashed", P("cantClash", n=1, on="strike", **iff("noFuel"))),
    # Flying Snow
    (r"[Dd]ifficult features never slow you, and you can stand on water, branches, banners or falling debris", P("nodiff", n=1)),
    (r"You can have three traps set at once, counting both kinds|A fourth replaces the oldest", NOTE),  # setTrap in play.js
    (r"Moving doesn't end your concealment, even across open ground", NOTE),
    (r"Your free move covers two bands", P("freeMove", n=2)),
    (r"Leap the Field costs no action", frider("Leap the Field", freeOnce=1)),
    (r"You fly freely", P("flies", n=1)),
    # halfAll: once a fight, but the others still take half
    (r"(?:Once a fight, )?crash with at least 3 Drift: the Strike also deals half damage to every foe at Close to the target",
     dict(x="atk", atk={"kind": "strike", "area": "burst", "mainFull": 1, "halfAll": 1, "weight": 1, "if": ["drift:3"]})),
    (r"If you spent 5 Drift, the main target of Avalanche is also Stunned", rider("Avalanche", mainSt=["Stunned"], **iff("drift:5"))),
    # bows
    (r"Your Bow Strikes deal \+1 damage, or \+Tier if you drew before the shot",
     [P("dmg", n=1, on="strike", tag="Bow", **iff("!drawn")), P("dmg", n="T", on="strike", tag="Bow", **iff("drawn"))]),
    # Twenty Five Purities, Lord Intra's manual
    (r"Once you've used Pure Vessel, once a round when you're hit, double your Armor against that hit",
     P("armorX", n=2, once="round", **iff("usedInt:Pure Vessel"))),
    (r"You can't be Dazed or charmed unless you choose", P("immune", st=["Dazed"])),
    (r"See the Flaw works once on each foe, not once a fight", rider("See the Flaw", eachFoe=1)),
    (r"\+1 Defense against foes you've used See the Flaw on", P("def", n=1, **iff("by:See the Flaw"))),
    (r"For the rest of the fight, your first attack each round against a foe you've Exposed this way gets \+1 boon",
     P("boon", n=1, on="attack", **iff("by:Strike the Imperfection", "tRound"))),
    (r"If you didn't move on your last turn, \+1 Armor while you're unmarked", P("armor", n=1, **iff("stoodLast", "unmarked"))),
    (r"Three Nights of Typhoon works even if you moved", tag("stillKeeps")),
    (r"A push still ends its Armor until your next turn", NOTE),
    (r"Once The Font Within has healed you, you can choose a Clarity of 4 for the rest of the fight", tag("eyeFour")),
    # The Shadow Arts and poison
    (r"Your first Strike from concealment each fight also ignores Armor", P("pierce", n="all", on="strike", once="fight", **iff("concealed"))),
    (r"You have your clan's obsession, and its tricks are always fresh(?: \(below\))?", NOTE),  # play.js: clanFx, fresh
    (r"Purging your poison takes two actions|Poisoned foes can't regain HP or vigor|The target also can't regain HP or vigor while Sealed", NOTE),
    (r"When a Poisoned foe is defeated, one foe at Close to it becomes Poisoned", tag("rot")),
    (r"Paralysing Dose also deals damage equal to your Tier x 2", rider("Paralysing Dose", dmg="2T")),
    (r"Black Lotus against a Stunned foe ignores Guard", rider("Black Lotus", ignGuard=1, **iff("tSt:Stunned"))),
    (r"You can't be Disarmed, and drawing or throwing a blade costs no action", P("immune", st=["Disarmed"])),
    (r"Stone Beetle Skin also turns away a melee Strike, once a fight",
     dict(x="int", on="attacked", who="self", k="strike", tag="melee", once="fight", do=[dict(e="miss")])),
    (r"Scorpion Wire also makes the foe Poisoned", frider("Scorpion Wire", on="trapFx", st=["Poisoned"])),
    (r"Against a Marked foe that hasn't acted yet this fight, or that can't see you because you're Concealed, Silver Blades of Ovis adds twice your Tier instead",
     [P("dmg", n="T", on="strike", **iff("tMarked", "tFresh")), P("dmg", n="2T", on="strike", **iff("tMarked", "!tFresh", "concealed"))]),
    # Sword Souls
    (r"Spinning Ward can protect an ally at Short or closer instead of you", irider("Spinning Ward", set={"who": "any", "r": 1})),
    (r"When Spinning Ward halves a Strike from Close, the attacker takes damage equal to your Tier",
     irider("Spinning Ward", do=[dict(e="hurtSrc", n="T", close=1)])),
    (r"Once a fight, you can use Spinning Ward a second time in the same round", tag("ward2")),
    (r"The attacker is also Disarmed", irider("Turn All Edges", do=[dict(e="disarm")])),
    (r"Scatter the Field also hits foes at Short to you, for half damage", rider("Scatter the Field", areaR=1)),
    # Medicine Palm and Ki channels
    (r"[Oo]nce a turn, an ally at Close you Press \(no roll\) regains vigor equal to your Tier \+ 1", P("healPress", n="T+1")),
    (r"an ally at Close you Press \(no roll\) regains vigor equal to your Tier \+ 1", P("healPress", n="T+1")),
    (r"The ally also regains HP equal to your Tier", irider("Last Press", do=[dict(e="healTgt", n="T")])),
    (r"Close the Channel also ends one stance or ongoing technique on the target", rider("Close the Channel", dispel=1)),
    # Diamond Soul
    (r"\+3 Armor while active, but your Strikes deal half damage", [P("armor", n=3, **iff("form:Gem Skin")), P("halfOut", n=1, on="strike", **iff("form:Gem Skin"))]),
    (r"Turning the skin off, or back on, is free, once on each of your turns, before you attack", tag("gemToggle")),
    (r"That isn't a change of Form: changing to Gem Skin from another Form, or away from it, still costs an action", "note"),
    (r"You can't be Dazed or Pacified while in Gem Skin", P("immune", st=["Dazed", "Pacified"], **iff("form:Gem Skin"))),
    (r"You also can't be given Hatred while in Gem Skin", P("immune", st=["Hatred"], **iff("form:Gem Skin"))),
    (r"You can't be pushed while in Gem Skin", P("immune", st=["push"], **iff("form:Gem Skin"))),
    (r"You and allies at Close can't be pushed or knocked Prone while you're in Gem Skin",
     [P("immune", st=["push", "Prone"], **iff("form:Gem Skin")), P("immune", st=["push", "Prone"], aura=0, **iff("form:Gem Skin"))]),
    (r"If you win a clash of wills while in Gem Skin, your wager costs 2 less Flame", P("trig", on="clashWin", what="keep", n=2, **iff("form:Gem Skin"))),
    # Pilgrim Fist and songs
    (r"Regain HP equal to your Tier at the end of each fight|Heal on the Road heals your Tier x 2", STORY_LINE),
    (r"Marching Song reaches allies within Medium", frider("Marching Song", on="give", set={"r": 2})),
    # Murderous Blade (the rest is in ability_fx_said.py)
    (r"Your free move toward a bloodied foe ignores Withdraw", P("pursuit", n=1, of="bloodied")),
    (r"Foes of a lower Tier take a curse to attack you", P("curseIn", n=1, **iff("lower"))),
    (r"Mobs of any Tier also take the curse to attack you", P("curseIn", n=1, **iff("mob", "!lower"))),
    # Invincible Heavy Crashing Wave (most of it is written out in play.js: see CODED)
    (r"Pushes move one extra band", P("pushMore", n=1)),
    (r"Your pushes ignore Scale", tag("pushScale")),
]

# Abilities play.js has written out by hand and looks up by name (u.has): full
# there, so no records are read for them, or they would count twice.
CODED = {
    "Clean Line",
    "No Form at All",
    "Two Steps", "Shell of Ages", "Divide the Many",
    "Dedicated to Foolishness", "All or Nothing", "Bear Hug", "Ringside Crowd", "Still Mind", "Antidote Habit",
    "Deep Well", "Read the Line", "Swarm", "Resplendent Soul", "The Circle", "First Cut", "Pankration Hold", "Lizard Skin", "Only Shadows", "Borrowed Face",
    "Make an Example", "Get Him!", "Rally", "Draw and Cut",
    # Pankrash Circle Fighting
    "Lam Tavern Stance", "Planted Feet", "Round and Back", "Heavier Than It Looks", "Take Root", "Behind the Stone", "The Unmoved", "Into the Next One",
    "Empty the Hand", "Borrowed Strength", "Arrows Too", "Meant for Them", "Everything Comes Round", "Bigger They Are", "Over the Hip", "Caught Mid-Swing",
    "Shield of Meat", "Nothing Is Too Big", "Vagrant in a Barrel", "Holy Fool", "Two Masters", "False Opening", "The Beetle and the Lion",
    # Diamond Soul
    "The Worldstone Whole",
    # Head of John
    "Good Thread", "The Elder's Neck",
    # Demon Flips the Cart
    "By the Belt", "Eat Like Three", "Shut the Damper", "Share the Table", "Let It Out", "Ox in the Arms", "Immovable Bulk",
    # Shivering Arrow
    "Hold the Draw", "Through Stone", "Breath Held Long", "Whiskers Blown Off", "Blown Aside", "Over the Horizon", "Say It Aloud", "Judge Twice", "Peregrine's Eye", "Thorned Arrow",
    "It Can Hear the String", "Wild with Joy",
    # Leisure Kicks
    "Beneath My Feet", "Fine Silk", "The Sleeve Falls Back", "They All Saw That", "Wipe Your Hands", "Not Worthy After All", "Both Hands",
    "Out of Nowhere", "Nobody Gets Up",
    # Invincible Heavy Crashing Wave
    "Rising Tide", "High Tide", "Undertow", "Breaking Wave", "Heavy Crash", "One Hundred Thirty", "Riptide", "Second Wave", "Ripples Spread", "Shout That Moves the Sea",
    "Old Friend, the Jug", "Crowd at the Gate", "Nothing to Cling To", "Swinging Wide", "Pass the Jug", "Nowhere Left to Fall", "The First Step to Royalty",
    "Driving Force", "By the Ankle", "Wave Off the Mountain",
    # Flying Snow
    "You Can't Hit Snow",
    # Pattram Sword Hand
    "Train Until You Vomit", "Vomit Again", "Three Monks",
    # Empty Palms
    "Aligned Meridians", "No Wasted Palm", "A Palm for Everyone", "Every Palm Lands", "Too Many to Count", "Empty Palm Vanquishes the Wicked",
    "It Looked Like Nothing", "No Sky for the Wicked", "Restraint", "The Great Palm", "Handprint in the Street", "The First Palm",
}


def link(s):
    """A sentence about another ability -> (records, "" | "story" | "note") or None."""
    import copy
    r = SAID.get(s)
    if r is not None:
        return ([], r) if isinstance(r, str) else (copy.deepcopy(r), "")
    for rx, r in LINKS:
        if re.fullmatch(rx, s):
            if isinstance(r, str):
                return [], r
            return copy.deepcopy(r if isinstance(r, list) else [r]), ""
    return None


def attack_passive(r, s, once):
    """A passive that changes your attacks: 'Your Declared Strikes deal +2
    damage', 'Your Strikes ignore 1 Armor against ...', 'A Strike that hits
    deals +1 damage for each Press you hit this turn'..."""
    m = re.match(r"^(?:your |Your )?(first )?((?:Unarmed |Bladed |Bow |Declared |area |drawn |Drawn )?)(Strikes?|Presses|Press|attacks?)(?: that hits?)?(?: each (fight|round|turn)| of the fight| each fight)?\b", s)
    if not m:
        m = re.match(r"^(A|a) (Declared )?(Strike|Press)(?: that hits)?(?: made in this Form)?\b", s)
        if not m:
            return False
        first, tag, what, per = None, (m.group(2) or ""), m.group(3), None
    else:
        first, tag, what, per = m.group(1), m.group(2), m.group(3), m.group(4)
    on = "press" if what.startswith("Press") else "strike" if what.startswith("Strike") else "attack"
    rest = s[m.end():]
    rest, conds = take_conds(rest)
    tag = tag.strip().lower()
    if tag == "declared":
        conds.append("declared")
    elif tag in ("unarmed", "bladed", "bow"):
        conds.append("tag:" + tag.title())
    elif tag in ("drawn",):
        conds.append("drawn")
    elif tag == "area":
        conds.append("area")
    if first:
        conds.append("first" + ("Round" if per == "round" else "Turn" if per == "turn" else ""))
    rest = re.sub(r"\bfor each Press you hit this turn\b", " PERPRESS ", rest)
    rest2, o = riders(rest, on)
    perpress = "PERPRESS" in rest2
    rest2 = rest2.replace("PERPRESS", "")
    rest2 = re.sub(r"\b(?:get|gets|gain|deal|deals|count as|counts as|can't be answered by an interrupt)\b", lambda x: x.group(0) if "interrupt" in x.group(0) else "", rest2)
    if "can't be answered by an interrupt" in rest2:
        o["noInt"] = 1
        rest2 = rest2.replace("can't be answered by an interrupt", "")
    if not o or not empty(rest2):
        return False
    for k, v in o.items():
        x = {"x": {"edge": "edge", "dmg": "dmg", "boons": "boon", "hit": "hit", "pierce": "pierce", "ignGuard": "ignGuard",
                   "ignScale": "ignScale", "ignCover": "ignCover", "reach": "reach", "push": "push", "st": "onhit", "mult": "mult",
                   "noInt": "noInt", "declared": "declared", "steal": "steal", "sunder": "sunder"}.get(k)}
        if not x["x"]:
            return False
        x["on"] = on
        if x["x"] == "onhit":
            x["st"] = v
        else:
            x["n"] = "pressHits" if perpress else v
        if conds:
            x["if"] = conds
        if once:
            x["once"] = once
        r.add(x)
    return True



def variants(s):
    """The sentence, then without reminder text in brackets, then without a
    lead-in before a colon ("Speak one plain truth: ...")."""
    out = [s]
    p = re.sub(r"\s*\((?!max|Sweep|Wave|Burst|once a)[^()]*\)", "", s).strip()
    if p != s:
        out.append(p)
    for x in list(out):
        m = re.match(r"^([^:]{3,80}): (.+)$", x)
        if m and not re.search(r"\b(\d|Strike|Press|Flame|Defense|Armor|damage|boon|curse)\b", m.group(1)):
            out.append(m.group(2)[0].upper() + m.group(2)[1:])
            out.append(m.group(2))
    return out


def passive_records(s):
    """One clause of a passive -> effect records, or None if not understood."""
    s = s.strip(" ,")
    if s[:1].islower():
        s = s[0].upper() + s[1:]
    for rx, fn in PASSIVES:
        m = re.fullmatch(rx, s)
        if m:
            r = fn(m)
            if r is None:
                continue
            return r if isinstance(r, list) else [r]
    t = trigger(s)
    if t is not None:
        return t
    tmp = Reader("", "Passive", None, None, "")
    if attack_passive(tmp, s, None):
        return tmp.fx
    return None


# when something happens (an event), something else follows (an effect)
EVENTS = [
    (r"[Ww]hen you defeat a foe of a higher Tier", "drop", ["higher"]),
    (r"[Ww]hen you defeat a foe|[Dd]ropped foes", "drop", None),
    (r"[Ww]hen your Marked foe drops", "drop", ["tMarked"]),
    (r"[Ww]hen an ally is defeated", "allyDownAny", None),
    (r"[Ww]hen an ally within Short defeats a foe", "allyDrop", ["near:1"]),
    (r"[Ww]hen a foe hits you", "hit", None),
    (r"[Ww]hen you'd be bloodied", "bloodied", None),
    (r"[Ww]hen a Strike of yours misses", "strikeMiss", None),
    (r"[Ww]hen you choose not to Strike on a turn", "turnEnd", ["noStrikeNow"]),
    (r"[Ww]hen you spend a turn without attacking", "turnEnd", ["noAttackNow"]),
    (r"[Ww]hen your Hook hits", "hookHit", None),
    (r"[Tt]he first time each fight you leave a foe bloodied", "foeBloodied", None),
    (r"[Aa] Strike that leaves a foe bloodied(?: also)?", "strikeBloodied", None),
    (r"[Aa] foe your Strike leaves bloodied", "strikeBloodied", None),
    (r"[Aa]t the start of (?:a|each|the) fight", "fightStart", None),
    (r"(?:[Ww]hen you drop a foe|[Dd]ropping a foe|[Ww]hen your Strike drops a foe|[Ee]ach foe you drop)", "drop", None),
    (r"(?:[Ww]hen|[Ww]henever) (?:a foe|an attack|an enemy) (?:at Close )?misses you|[Ww]hen a foe at Close misses you|[Ee]very attack that misses you|[Tt]he first attack that misses you each round", "missed", None),
    (r"[Ww]hen a foe at Close misses you", "missed", ["close"]),
    (r"(?:[Ww]hen (?:you're|you are) hit|[Ww]hen hit|[Aa]fter a Strike hits you|[Ww]hen a Strike hits you)", "hit", None),
    (r"(?:[Ww]hen a Strike damages you|[Ww]hen you take damage|[Ww]hen you're damaged)", "hurt", None),
    (r"(?:[Aa]fter a Strike that hits|[Ww]hen your Strike hits|[Ww]hen you hit with a Strike|[Ww]hen a Strike you make hits)", "strikeHit", None),
    (r"(?:[Ww]hen your Strike deals damage)", "strikeDmg", None),
    (r"(?:[Ww]hen your Press hits|[Aa]fter a Press hit|[Aa] Press that hits|[Ww]hen a Press hits|[Aa]fter a Press that hits)", "pressHit", None),
    (r"[Aa]fter a Press(?: that misses)?", "press", None),
    (r"[Ww]hen you win a clash(?: of wills?)?", "clashWin", None),
    (r"[Ww]hen an ally at Close (?:to you )?is defeated", "allyDown", None),
    (r"(?:[Tt]he first time you're bloodied each fight|[Ww]hen you're first bloodied|[Ww]hen you become bloodied)", "bloodied", None),
    (r"[Ww]hen a Declared Strike misses", "declMiss", None),
    (r"[Ww]hen a Strike misses|[Ww]hen your Strike misses", "strikeMiss", None),
    (r"[Aa]t the start of (?:each of )?your turns?", "turn", None),
    (r"[Aa]t the end of your turn", "turnEnd", None),
    (r"[Ee]ach round(?: of the fight)?", "turn", None),
    (r"[Ww]hen you roll a 1-5 on an attack", "lowRoll", None),
    (r"[Ww]hen a foe (?:at Close to you )?(?:Withdraws|moves away)(?: from you)?|[Aa] foe at Close to you that moves away", "foeLeaves", None),
    (r"[Ww]hen you teleport|[Aa]fter you teleport", "teleport", None),
    (r"[Ww]hen you become Concealed|[Bb]ecoming Concealed", "conceal", None),
    (r"[Ww]hen a foe (?:at Close )?Presses you(?: from Close)?|[Aa] foe that Presses you from Close", "pressed", None),
    (r"[Ww]hen you crit|[Oo]n a crit", "crit", None),
]
EFFECTS = [
    (r"(?:you )?(?:gain|gains|get|gives you|restores) (\d) Flame and (\d) Halo", lambda m: [("flame", int(m.group(1))), ("halo", int(m.group(2)))]),
    (r"(?:you )?(?:also )?(?:gain|gains|get|gives? you) (?:\+)?(\d) (Flame|Halo|vigor)(?: \(once a round\))?", lambda m: [(m.group(2).lower().replace("vigor", "vig"), int(m.group(1)))]),
    (r"(?:you )?(?:regain|restores?|regains) HP equal to " + VAL, lambda m: [("hp", val(m.group(1)))]),
    (r"(?:you )?regain vigor equal to " + VAL, lambda m: [("vig", val(m.group(1)))]),
    (r"(?:you )?(?:may )?move one band(?: away)?(?: for free)?(?:, ignoring Withdraw)?(?: for free)?", lambda m: [("move", 1)]),
    (r"(?:it|the attacker|the foe) loses (\d) Flame", lambda m: [("drain", int(m.group(1)))]),
    (r"(?:it|the attacker|the foe) (?:takes|take) (?:1|(\d)) damage|(?:it|the attacker) takes damage equal to your Tier", lambda m: [("hurtSrc", int(m.group(1)) if m.group(1) else 1 if "Tier" not in m.group(0) else "T")]),
    (r"(?:it|the attacker|the foe) becomes? " + STLIST, lambda m: [("stSrc", stlist(m.group(1)))]),
    (r"(?:it|the attacker) (?:also )?loses 1 Guard(?:, as if you'd hit it with a Press)?", lambda m: [("guardSrc", 1)]),
    (r"(?:clear|end) one status (?:on|from) yourself", lambda m: [("clear", 1)]),
    (r"keep (\d) of the Flame you wagered", lambda m: [("keep", int(m.group(1)))]),
    (r"you keep half your Flame", lambda m: [("keepHalf", 1)]),
    (r"keep all your Flame", lambda m: [("keepAll", 1)]),
    (r"(?:foes at Close|every foe at Close to you) take damage equal to your Tier", lambda m: [("burnClose", "T")]),
    (r"one ally at Close gains (\d) Flame", lambda m: [("allyFlame", int(m.group(1)))]),
    (r"your next Strike this turn (?:deals|gets) \+(Tier|\d) damage", lambda m: [("nextStrikeDamage", val(m.group(1)))]),
    (r"(?:also )?gain \+(\d) Flame", lambda m: [("flame", int(m.group(1)))]),
    (r"(?:they|you) gain (\d) Flame", lambda m: [("flame", int(m.group(1)))]),
    (r"your next Strike against it (?:deals|gets) \+(Tier|\d) damage", lambda m: [("nextVs", val(m.group(1)))]),
    (r"(?:also )?makes it " + STLIST, lambda m: [("stSrc", stlist(m.group(1)))]),
    (r"takes a curse on its next attack", lambda m: [("curseSrc", 1)]),
    (r"every other foe (?:that saw it|at Close to it) (?:takes a curse on its next attack|loses (\d) Flame)",
     lambda m: [("curseFoes", 1)] if "curse" in m.group(0) else [("drainNear", int(m.group(1)))]),
    (r"one ally within (Short|Medium) gains (\d) Flame", lambda m: [("allyFlame", int(m.group(2)), {"r": BAND[m.group(1)]})]),
    (r"you and each ally at Close gain (\d) Flame", lambda m: [("teamFlame", int(m.group(1)))]),
    (r"every foe that can see you gets Hatred toward you", lambda m: [("hatredAll", 1)]),
    (r"you may begin Concealed", lambda m: [("conceal", 1)]),
    (r"name one foe as Marked|Mark another foe at once", lambda m: [("markFoe", 1)]),
]


def trigger(s):
    for rx, ev, conds in EVENTS:
        m = re.match(r"^(?:" + rx + r")(?: \((?:once a (?:round|turn))\))?,? (.+)$", s)
        if not m:
            continue
        rest0 = m.groups()[-1]
        once = "fight" if re.search(r"first time (?:each fight|you're bloodied each fight)", m.group(0)) else None
        for rest, more in ((rest0, []), take_conds(rest0)):
            recs = _trig_effects(rest, ev, (conds or []) + more, once)
            if recs:
                return recs
        return None
    return None


def _trig_effects(rest, ev, c, once):
    """The effects after a trigger's event -> records, or None if any part isn't read."""
    recs = []
    for part in re.split(r",? and (?=you |gain|it |regain|move|clear|keep|the )|, (?=and )", rest):
        part = re.sub(r"^and ", "", part.strip(" ,"))
        for erx, fn in EFFECTS:
            em = re.fullmatch(erx, part)
            if em:
                for what, n, *extra in fn(em):
                    x = {"x": "trig", "on": ev, "what": what, "n": n}
                    if extra:
                        x.update(extra[0])
                    if c:
                        x["if"] = list(c)
                    if once:
                        x["once"] = once
                    recs.append(x)
                break
        else:
            return None
    return recs or None


# ---------------------------------------------------------------- interrupts
# An interrupt answers something another character does: an attack aimed at
# you or an ally, a hit, a miss, a blow that would drop someone, a foe on the
# move. Each one is read into a single record:
#
#   {"x": "int", "on": <moment>, "who": "self" | "ally" | "any", "r": <band>,
#    "k": "strike" (only Strikes), "tag": "melee" | "ranged" | "weapon" | "area" | "declared",
#    "if": [conditions on the attacker], "chance": <d6 needed>, "do": [effects],
#    "miss": [effects if the attack then misses], "uses": "T"}
#
# Moments: attacked (before the roll), hit (after the roll, before damage),
# missed, defeat (a hit would drop the one it lands on), bloodied (a hit would
# bloody you), area (an Area is about to be rolled), foeLeaves (a foe Withdraws or moves away from you), foeMove (a
# foe moves), clash (your Strike is clashed), crewHit (a hit on your lackeys, its damage known).
INT_ON = {"attacked", "hit", "missed", "defeat", "bloodied", "foeLeaves", "foeMove", "clash", "allyTurnEnd", "foeTurn", "pushed", "area", "signature", "crewHit", "focus"}
INT_DO = {"def", "curse", "worse", "miss", "cancel", "redirect", "half", "zero", "cut", "move", "conceal", "flame",
          "pushSrc", "stSrc", "noIntSrc", "drainSrc", "strike", "press", "follow", "reroll", "reflect", "stay1", "heal",
          "selfSt", "eyeClear", "kettle", "moveTgt", "overbear", "after", "hurtSrc", "clashWin", "stop", "halt", "turn", "act", "takeHalf",
          "shadePress", "hammer", "boonVs", "hold", "curseNext", "healTgt", "startFlame", "disarm", "skin", "debt",
          "vigor2", "hook", "lackey", "soldier", "clearSelf", "flameTgt", "haloWager", "vigor", "nextStrike", "noAtk", "reflectHalf", "clashFor", "absorb", "outMiss", "shout", "vertSrc", "vertHit", "mount", "speed", "seal", "drift", "focus", "brow", "with"}
INT_IF = {"sorcery", "cutSpell", "form", "lesson", "adrift", "aVert", "aClose", "aTierLE", "tLower", "aWithin", "aHatred", "aPet", "devil", "aBreached", "tDebt", "mounted", "seal", "focused", "seen", "tJudged"}

# (pattern, what it says about the moment)
INT_TRIG = [
    (r"[Ww]hen an attack misses you", dict(on="missed")),
    (r"[Ww]hen a melee attack misses you", dict(on="missed", tag="melee")),
    (r"[Ww]hen a foe at Close Strikes you and misses", dict(on="missed", k="strike", **{"if": ["aClose"]})),
    (r"[Ww]hen a foe at Close Strikes you", dict(on="attacked", k="strike", **{"if": ["aClose"]})),
    (r"[Ww]hen a foe at Close attacks you", dict(on="attacked", **{"if": ["aClose"]})),
    (r"[Ww]hen a foe attacks you|[Ww]hen (?:you're )?attacked|[Ww]hen you're attacked|[Bb]efore an attack on you is rolled", dict(on="attacked")),
    (r"[Ww]hen hit by a foe at Close", dict(on="hit", **{"if": ["aClose"]})),
    (r"[Ww]hen hit|[Aa]fter a hit|[Ww]hen a foe hits|[Ww]hen you'd take damage", dict(on="hit")),
    (r"(?:[Aa]fter|[Ww]hen) a Strike hits you", dict(on="hit", k="strike")),
    (r"[Ww]hen you or an ally within Short is attacked from Short or further", dict(on="attacked", who="any", r=1)),
    (r"[Ww]hen an attack from Short or further targets you or an ally at Close to you", dict(on="attacked", who="any", r=0, tag="ranged")),
    (r"[Ww]hen you or an ally within Short is attacked with a weapon", dict(on="attacked", who="any", r=1, tag="weapon")),
    (r"[Ww]hen you or an ally within Short is attacked", dict(on="attacked", who="any", r=1)),
    (r"[Ww]hen you or an ally within Short is hit|[Ww]hen a hit lands on you or an ally within Short", dict(on="hit", who="any", r=1)),
    (r"[Ww]hen a hit lands on you", dict(on="hit")),
    (r"[Ww]hen an Area is aimed at you or an ally at Close", dict(on="area", who="any", r=0)),
    (r"[Ww]hen a foe attacks you or an ally within Short", dict(on="attacked", who="any", r=1)),
    (r"[Ww]hen a foe attacks you or an ally at Close to you", dict(on="attacked", who="any", r=0)),
    (r"[Ww]hen a Strike hits an ally at Close to you", dict(on="hit", who="ally", r=0, k="strike")),
    (r"[Ww]hen a Strike you can see coming hits you", dict(on="hit", k="strike", **{"if": ["seen"]})),
    (r"[Ww]hen a Strike you can see coming would defeat you", dict(on="defeat", k="strike", **{"if": ["seen"]})),
    (r"[Ww]hen a melee Strike targets you", dict(on="attacked", k="strike", tag="melee")),
    (r"[Ww]hen a spell or a ranged Strike targets you alone", dict(on="attacked", k="strike", tag="ranged")),
    (r"[Ww]hen a Strike targets you", dict(on="attacked", k="strike")),
    (r"[Ww]hen a foe makes a Declared Strike against you", dict(on="attacked", k="strike", tag="declared")),
    (r"[Ww]hen a foe attacks an ally within Short whose Tier is lower than yours", dict(on="attacked", who="ally", r=1, **{"if": ["tLower"]})),
    (r"[Ww]hen a foe at Medium or closer Strikes an ally", dict(on="attacked", who="ally", r=9, k="strike", **{"if": ["aWithin:2"]})),
    (r"[Ww]hen a foe that hates you attacks an ally instead", dict(on="attacked", who="ally", r=9, **{"if": ["aHatred"]})),
    (r"[Ww]hen a foe at Close to your beast attacks you or an ally", dict(on="attacked", who="any", r=9, **{"if": ["aPet"]})),
    (r"[Aa]fter a foe declares an attack", dict(on="attacked", who="any", r=9)),
    (r"[Ww]hen a hit would defeat you|[Ww]hen you'd be defeated", dict(on="defeat")),
    (r"[Ww]hen an ally at Close would be defeated", dict(on="defeat", who="ally", r=0)),
    (r"[Ww]hen you'd be bloodied", dict(on="bloodied")),
    (r"[Ww]hen a foe Withdraws from Close", dict(on="foeLeaves", **{"if": ["aClose"]})),
    (r"[Ww]hen a foe moves", dict(on="foeMove")),
    (r"[Ww]hen a foe within Short moves", dict(on="foeMove", **{"if": ["aWithin:1"]})),
    (r"[Ww]hen a foe moves toward you", dict(on="foeMove", tag="toward")),
    (r"[Ww]hen your Strike is clashed and the clasher's total matches or beats yours", dict(on="clash")),
    (r"[Ww]hen a foe blocks or clashes your Strike", dict(on="clash")),
    (r"[Ww]hen a foe within Short starts an action", dict(on="foeTurn", **{"if": ["aWithin:1"]})),
    (r"[Aa]t the start of any foe's turn", dict(on="foeTurn")),
    (r"[Ww]hen your focus breaks", dict(on="focus")),  # breakFocus() in play.js
]

# (pattern, effects, what it says about the moment)
INT_FX = [
    (r"(?:leave a shade behind and )?move one band(?: away)?(?:, ignoring Withdraw)?", [dict(e="move", n=1)], None),
    (r"move one band away and halve the damage", [dict(e="move", n=1), dict(e="half")], None),
    (r"become Concealed", [dict(e="conceal")], None),
    (r"(?:your beast gets in the way and )?(?:that attack|it|the attack) takes a curse", [dict(e="curse")], None),
    (r"the foe is Exposed to your next Strike", [dict(e="stSrc", st=["Exposed"])], None),
    (r"roll a d6; on (\d)-6 it's a miss instead", lambda m: [dict(e="miss", chance=int(m.group(1)))], None),
    (r"turn a hit from a weapon into a miss on a d6 roll of (\d)-6",
     lambda m: [dict(e="miss", chance=int(m.group(1)))], dict(on="hit", tag="weapon")),
    (r"[Tt]urn a ranged attack or missile into a miss on a d6 roll of (\d)-6",
     lambda m: [dict(e="miss", chance=int(m.group(1)))], dict(on="hit", tag="ranged")),
    (r"turn a hit from a foe of your Tier or lower into a miss", [dict(e="miss")], {"on": "hit", "if": ["aTierLE"]}),
    (r"halve (?:its|the) damage|take half the damage", [dict(e="half")], dict(on="hit")),
    (r"halve a Strike's damage", [dict(e="half")], dict(on="hit", k="strike")),
    (r"halve damage from an Area", [dict(e="half")], dict(on="hit", tag="area")),
    (r"block it with your head: take half damage", [dict(e="brow")], None),
    (r"your head gets there first: take no damage from it", [dict(e="zero")], None),
    (r"add your Will die to their Defense, or twice your Will die against a bullet, bolt or arrow",
     [dict(e="def", n="W", far="2W")], None),
    (r"stone rises in the way: they have heavy cover against it", [dict(e="def", n=2, cov=1)], None),
    (r"the target counts as in Cover against it", [dict(e="def", n=1, cov=1)], None),
    (r"if it misses, (?:the attacker loses (\d) Flame)", lambda m: [dict(e="_miss", what=[dict(e="drainSrc", n=int(m.group(1)))])], None),
    (r"take half damage and gain (\d) Flame", lambda m: [dict(e="half"), dict(e="flame", n=int(m.group(1)))], None),
    (r"(?:take half its damage instead|it deals half)", [dict(e="half")], None),
    (r"take no damage from (?:a hit|it)", [dict(e="zero")], dict(on="hit")),
    (r"cancel all damage from one hit", [dict(e="zero")], dict(on="hit")),
    (r"reduce the damage by your Tier \+ (\d)", lambda m: [dict(e="cut", n="T+" + m.group(1))], None),
    (r"reduce the damage by your (Tier|Will die)", lambda m: [dict(e="cut", n="T" if m.group(1) == "Tier" else "W")], None),
    (r"take your Tier less", [dict(e="cut", n="T")], None),
    # after the roll: it's only offered when the extra Defense turns the hit into a miss
    (r"[Aa]fter an attack against you is rolled, add \+(\d) to your Defense against it", lambda m: [dict(e="def", n=int(m.group(1)))], dict(on="hit")),
    (r"add your Will die to (?:your|their) Defense", [dict(e="def", n="W")], None),
    (r"subtract your Will die from its roll", [dict(e="def", n="W")], None),
    (r"the attacker loses its interrupt until its next turn", [dict(e="noIntSrc")], None),
    (r"cancel a Strike entirely and the attacker loses its wagered Flame", [dict(e="cancel", lose=1)], dict(on="attacked", k="strike")),
    (r"(?:it attacks an illusion instead: )?the attack misses", [dict(e="miss")], None),
    (r"[Aa] ranged Strike against you misses", [dict(e="miss")], dict(on="attacked", k="strike", tag="ranged")),
    (r"turn a missile or bullet away \(it misses\)", [dict(e="miss")], dict(on="attacked", tag="ranged")),
    (r"teleport (?:them|that person) one band", [dict(e="moveTgt", n=1)], None),
    (r"once the attack is done, teleport them one band", [dict(e="after", what="moveTgt")], None),
    (r"once the attack is done, push the attacker one band", [dict(e="after", what="pushSrc")], None),
    (r"push it one band", [dict(e="pushSrc", n=1)], None),
    (r"Strike it|make a Strike first", [dict(e="strike")], None),
    (r"Press it(?: first| at once)?", [dict(e="press")], None),
    (r"follow it to Close", [dict(e="follow")], None),
    (r"[Hh]ook it at no Flame cost", [dict(e="hook")], None),
    (r"it stops one band short", [dict(e="stop")], None),
    (r"put an arrow at its feet: that move doesn't happen", [dict(e="halt")], None),
    (r"it must reroll and keep the lower", [dict(e="reroll")], None),
    (r"the attacker rolls twice and keeps the lower result", [dict(e="worse")], None),
    (r"a Strike against you rolls twice and keeps the worse", [dict(e="worse")], dict(on="attacked", k="strike")),
    (r"an attack against you hits its own maker instead", [dict(e="reflect")], dict(on="hit")),
    (r"take a hit meant for an ally at Close", [dict(e="redirect")], dict(on="hit", who="ally", r=0)),
    (r"take it (?:yourself )?at half damage, and gain Halo equal to the Flame wagered on it", [dict(e="redirect"), dict(e="half"), dict(e="haloWager")], None),
    (r"[Tt]ake a Strike meant for you at half damage", [dict(e="redirect"), dict(e="half")], dict(on="attacked", k="strike", who="self", r=0)),
    (r"it hits you instead", [dict(e="redirect")], None),
    (r"absorb it: it does nothing to any of you", [dict(e="absorb")], None),
    (r"(?:they )?stay at 1 HP", [dict(e="stay1")], None),
    (r"regain HP equal to your Tier instead", [dict(e="heal", n="T")], None),
    (r"(?:and )?become Weakened until the end of your next turn", [dict(e="selfSt", st=["Weakened"])], None),
    (r"halve its damage if it hits", [dict(e="kettle")], None),
    (r"(?:it|the attacker) takes damage equal to your Tier anyway", [dict(e="hurtSrc", n="T")], None),
    (r"add more Flame to your total", [dict(e="overbear")], None),
    (r"clash it", [dict(e="clashWin")], None),
    # turn order: act out of turn
    (r"act out of turn order right after an ally", [dict(e="turn")], dict(on="allyTurnEnd")),
    (r"take one action at the start of any foe's turn", [dict(e="act")], dict(on="foeTurn")),
    (r"take one action", [dict(e="act")], None),
    (r"you get it back at once", [dict(e="focus")], None),
    (r"you or an ally within Short takes one action first", [dict(e="act", who="any", r=1)], None),
]
# what a sentence after the first adds: (pattern, where the effects go)
INT_MORE = [
    (r"If it misses, its effects hit the attacker instead, at half damage", "reflect"),
    (r"On a hit, the move is cancelled", "skip"),
    (r"If it misses, (.+)", "miss"),
    (r"If that takes them out of its reach, the attack misses; if not, it takes a curse", "outMiss"),
    (r"If you win, (.+)", "win"),
    (r"On a hit, (.+)", "onHit"),
    (r"Your next Strike against that foe gets \+1 boon", "boonVs"),
    (r"Then the clash resolves", "skip"),
    (r"The foe takes your Tier in damage", "hurt"),
    (r"Only for yourself", "skip"),
    (r"A foe you Pressed on your last turn still counts as Pressed", "skip"),  # Stolen Moment, in play.js
    (r"First time: (halve) it instead", "fresh"),
    (r"First time: it goes back to whoever sent it, for damage equal to your damage bonus, less its Armor", "back"),
    (r"Against a Close attack, add your Will die to their Defense instead", "wall"),
]
INT_MISS = [
    (r"halve", [dict(e="half")]),
    (r"move one band", [dict(e="move", n=1)]),
    (r"the attacker loses (\d) Flame", lambda m: [dict(e="drainSrc", n=int(m.group(1)))]),
    (r"the attacker is Disarmed", [dict(e="stSrc", st=["Disarmed"])]),
    (r"it's also Disarmed", [dict(e="stSrc", st=["Disarmed"])]),
    (r"you get a clear moment", [dict(e="eyeClear")]),
    (r"its Strike takes a curse", [dict(e="curse")]),
]


def _int_effects(s, table=INT_FX):
    """Effects in one clause list -> (effects, moment hints) or None."""
    s = s.strip(" ,.")
    s = re.sub(r"^and ", "", s)
    for rx, fx, *hint in table:
        m = re.fullmatch(rx, s)
        if m:
            out = fx(m) if callable(fx) else [dict(x) for x in fx]
            return out, (hint[0] if hint and hint[0] else {})
    for sep in ("; ", ": ", ", and ", " and ", ", "):
        if sep in s:
            parts = s.split(sep)
            for i in range(1, len(parts)):
                a, b = sep.join(parts[:i]), sep.join(parts[i:])
                ra, rb = _int_effects(a, table), _int_effects(b, table)
                if ra and rb:
                    h = dict(ra[1])
                    h.update(rb[1])
                    return ra[0] + rb[0], h
                # a lead-in before a colon that only sets the scene
                if sep == ": " and rb and not RULE_WORDS.search(a):
                    return rb
    return None


def read_interrupt(text):
    """An interrupt's Effect text -> (record or None, sentences read, sentences left)."""
    sents = split(text.replace("–", "-"))
    rec, left, read = None, [], 0
    for i, s0 in enumerate(sents):
        ok = False
        for s in variants(s0):
            if i == 0:
                r = {"x": "int"}
                m = re.match(r"^(?:Once a (round|fight)|(Tier) uses per fight)[,:] ?", s)
                if m:
                    if m.group(1):
                        r["once"] = m.group(1)
                    else:
                        r["uses"] = "T"
                    s = s[m.end():]
                # the longest trigger that fits ("When a foe attacks you or an
                # ally within Short" before "When a foe attacks you")
                trig, best = {}, None
                for rx, t in INT_TRIG:
                    mm = re.match(r"^(?:" + rx + r"),? ", s)
                    if mm and (best is None or mm.end() > best.end()):
                        trig, best = t, mm
                if best:
                    s = s[best.end():]
                got = _int_effects(s[:1].lower() + s[1:]) or _int_effects(s)
                if not got:
                    continue
                fx, hint = got
                for src in (hint, trig):
                    for k, v in src.items():
                        if k == "if":
                            r.setdefault("if", []).extend(v)
                        else:
                            r[k] = v
                r.setdefault("on", "attacked" if not any(x["e"] in ("half", "zero", "cut", "reroll") for x in fx) else "hit")
                r.setdefault("who", "self")
                for x in [x for x in fx if x["e"] == "_miss"]:
                    fx.remove(x)
                    r.setdefault("miss", []).extend(x["what"])
                chance = [x.pop("chance") for x in fx if "chance" in x]
                if chance:
                    r["chance"] = chance[0]
                r["do"] = fx
                rec = r
                ok = True
                break
            if rec is None:
                break
            for rx, where in INT_MORE:
                mm = re.fullmatch(rx, s)
                if not mm:
                    continue
                if where == "skip":
                    ok = True
                elif where == "reflect":
                    rec["miss"] = rec.get("miss", []) + [dict(e="reflectHalf")]
                    ok = True
                elif where == "wall":
                    # Rising Wall: heavy cover from range, the Will die at Close
                    rec["do"] = [dict(e="def", n="W", far=2, cov=1)]
                    ok = True
                elif where == "boonVs":
                    rec["do"].append(dict(e="boonVs", kind="strike"))
                    ok = True
                elif where == "back":
                    # Stone Beetle Skin: while it's fresh, the shot also hurts whoever sent it
                    rec["fresh"] = rec["do"] + [dict(e="hurtSrc", n="E", armor=1, late=1)]
                    ok = True
                elif where == "hurt":
                    rec["do"].append(dict(e="hurtSrc", n="T", late=1))
                    ok = True
                elif where == "outMiss":
                    # Fold Away: a miss if they land out of its reach, else a curse
                    rec["do"].append(dict(e="outMiss"))
                    ok = True
                else:
                    got = _int_effects(mm.group(1), INT_MISS)
                    if got:
                        rec[where] = rec.get(where, []) + got[0]
                        ok = True
                break
            if ok:
                break
        if ok:
            read += 1
        elif i == 0 or RULE_WORDS.search(s0):
            left.append(s0)
    if rec is not None and not int_ok(rec):
        return None, 0, sents
    return rec, read, left


def int_ok(r):
    if r.get("on") not in INT_ON or r.get("who") not in ("self", "ally", "any"):
        return False
    if any(c.split(":")[0] not in INT_IF for c in r.get("if", [])):
        return False
    for k in ("do", "miss", "win", "onHit"):
        if any(x["e"] not in INT_DO for x in r.get(k, [])):
            return False
    return True


# ---------------------------------------------------------------- whole tables

def read_ability(name, typ, slot, cost, text, upgrades=None, tree=None, verb=None):
    # whose trick it is (the Shadow Arts): fresh the first time each fight, always for your own clan
    trick = re.match(r"(Lizard|Panther|Bat|Moth|Spider|Viper|Toad|Centipede|Wolf|Stone Beetle|Scorpion|Wasp|Fox) trick\. ", text) if tree == "The Shadow Arts" else None
    if trick:
        text = text[trick.end():]
    r = Reader(name, typ, slot, cost, text, upgrades, verb).run()
    spec = {"t": typ[0] if typ != "Stance" else "S", "s": r.status()}
    if trick:
        spec["clan"] = trick.group(1)
    if slot:
        spec["slot"] = slot
    if cost:
        spec["c"] = cost
    if r.once and not (r.atk or {}).get("seen"):  # Seen That Before is once against each foe, not once
        spec["once"] = r.once
    m = re.search(r"\b[Ss]pend (\d) Miles?: ", text) if typ == "Active" else None
    if m:
        spec["miles"] = int(m.group(1))  # Pilgrim Fist: what it costs besides the action
    if r.atk:
        spec["atk"] = r.atk
        if r.atk.get("eachFoe"):
            spec.pop("once", None)  # once on each foe, not once in all
        if r.atk.get("pressSlot"):
            spec["slot"] = "Press"  # a gambit that takes the Press (Which Way Is Down)
    if r.fx:
        spec["fx"] = r.fx
    if typ == "Passive" and any(x["x"] in ("self", "foe") for x in r.fx):
        # a passive with something to use (Never Empty's drink)
        spec.update(t="A", slot="Free", pas=1)
        lim = re.search(r"\bonce a (fight|round|turn)\b", text, re.I)
        if lim:
            spec["once"] = lim.group(1).lower()
    if typ == "Active" and r.fx and not r.atk and all(x["x"] == "trig" and x["on"] == "fightStart" for x in r.fx):
        spec["t"] = "P"  # done before the fight (Named Arrow): nothing to press during it
        spec.pop("slot", None)
    if name == "Shared Wager":
        spec["t"] = "P"  # free, and asked about in the clash itself: no button of its own
        spec.pop("slot", None)
    if re.search(r"\bWord\b", text) or (tree == "Word-Smith" and name.isupper()):
        spec["word"] = 1  # a Word of power, for the abilities about Words
    if upgrades:
        spec["up"] = upgrades
    if tree:
        spec["src"] = tree
    return spec, r


# Talents and masteries most abilities word the same way: a new cost, a longer
# reach, or something a passive would say about the ability's own attack.
def read_talent(name, spec, text):
    """A talent or mastery -> (status, records)."""
    import copy
    s = split(text)[0] if split(text) else ""
    r = TALENTS.get(name, {}).get(s)
    if isinstance(r, str):
        return ("full" if r == NOTE else "story"), []
    if r is not None:
        return "full", copy.deepcopy(r)
    if spec["s"] == "story":
        return "story", []
    me_ = r"(?:It|The (?:Strike|Wave)|" + re.escape(name) + ")"
    m = re.fullmatch(me_ + r" costs (\d|no) Flame", s)
    if m:
        n = 0 if m.group(1) == "no" else int(m.group(1))
        if any(x["x"] == "int" for x in spec.get("fx") or []):
            return "full", [dict(x="irider", to=name, set={"cost": n})]
        return "full", [dict(x="cost", to=name, set=n)]
    m = re.fullmatch(me_ + r" reaches (?:allies within )?" + BANDS, s)
    if m:
        n, fx = BAND[m.group(1)], spec.get("fx") or []
        if spec.get("atk"):
            return "full", [dict(x="rider", to=name, reach=n)]
        if any(x["x"] == "int" for x in fx):
            return "full", [dict(x="irider", to=name, set={"r": n})]
        if any(x["x"] == "give" for x in fx):
            return "full", [dict(x="frider", to=name, on="give", set={"r": n})]
    if out_of_fight(s):
        return "story", []
    return "none", []


def out_of_fight(s):
    return bool(STORY.search(s)) and not re.search(r"\b(once a fight|Strike|Press)\b", s)


def compile_all(data):
    """Every ability in the creator data -> {name: spec}, plus a coverage report."""
    out, report = {}, []

    def put(name, typ, slot, cost, text, group, upgrades=None, tree=None, bonus=None, verb=None, tag=None, own=None, box=None):
        if own:  # "In Single Point, once a round, ...": play mode drops it in any other Form
            text = re.sub(r"^In [^,]+, (o)(?=nce a round)", lambda m: m.group(1).upper(), text)
        spec, r = read_ability(name, typ, slot, cost, text, upgrades, tree, verb)
        spec["g"] = {"spell": "m"}.get(group, group[0])
        if name in CODED and group in ("style", "discipline", "spell"):
            spec["s"], r.left = "full", []
            spec.pop("fx", None)
            if name == "Get Him!":
                spec.pop("atk", None)  # or its Press would run from here, without the crew's
        if tag:
            spec["tag"] = tag
        if box:
            spec["box"] = box  # the attack tags shown in its corner (creator_data.weapon_box)
        if own:
            spec["own"] = 1  # speaks of something only its own Form has
        if spec["s"] == "part":
            spec["rest"] = " ".join(x + "." for x in r.left)
        if spec["s"] == "none":
            spec["text"] = text  # what play mode leaves out, in words
            once = once_of(text)[1]
            if once:
                spec["once"] = once
        if bonus:
            spec["inStats"] = 1  # a flat bonus the creator already counts
            if spec["s"] in ("none",):
                spec["s"] = "full"
                spec.pop("text", None)
        if name in out and out[name].get("src") != tree:
            out[(tree or "") + "::" + name] = spec
        else:
            out[name] = spec
        report.append((group, name, typ, spec["s"], r.left))
        return spec

    for t in data["trees"]:
        if t["kind"] == "companion":  # a practice and a capstone that work in any Form
            hold, last = t["form"]["slot"], t["capstone"].get("slot")
            put(t["form"]["name"], "Interrupt" if hold == "Interrupt" else "Passive", hold, None, t["form"]["text"], "style", tree=t["name"])
            put(t["capstone"]["name"], "Active" if last else "Passive", last, None, t["capstone"]["text"], "style", tree=t["name"])["side"] = 1
        else:
            root = put(t["form"]["name"], "Form", None, None, t["form"]["text"], "style", tree=t["name"], bonus=t["form"].get("bonus"))
        # the heaviest armour the Form and its stances allow: 0 none, 1 light, no entry any
        limit = {"None": 0, "Light": 1}.get(t.get("armour"))
        if limit is not None:
            root["arm"] = limit
        for n in t["nodes"]:
            up = n.get("upgrades")
            if up == "root":
                up = t["form"]["name"]
            spec = put(n["name"], n["type"], n.get("slot"), n.get("cost"), n["text"], "style", up, t["name"], n.get("bonus"), tag=n.get("tag"), own=n.get("own"), box=n.get("weapon"))
            if n.get("keystone"):
                spec["key"] = 1
            if limit is not None and n["type"] == "Stance":
                spec["arm"] = limit
            if t["kind"] == "companion":
                spec["side"] = 1  # never takes a loadout slot
            if t["name"] == "Howl of the Cursed" and up != t["form"]["name"] and "either shape" not in n["text"] and n["name"] != "Claws Come Out":
                spec["beast"] = 1  # works only while you're the beast
                if n["name"] == "Turn on Them":
                    spec.pop("once", None)  # once against each foe, not once
            if t["name"] == "Medicine Palm":
                spec["palm"] = n["branch"]  # heals, quiets or is forbidden: the oath asks which
                if n["type"] == "Gambit":
                    spec.pop("once", None)  # "once a fight" there is about a boss or a single foe
    for d in data["disciplines"]:
        for a in d["abilities"]:
            spec = put(a["name"], a["type"], a.get("slot"), a.get("cost"), a["text"], "discipline", tree=d["name"], bonus=a.get("bonus"))
            tal = []
            for i, tt in enumerate((a.get("talents") or []) + [a.get("mastery")]):
                if not tt:
                    continue
                st, fx = read_talent(a["name"], spec, tt)
                bad = [x for x in fx if not record_ok(x)]
                if bad:
                    raise ValueError(f"ability_fx: {a['name']}: play mode has no {bad[0]} ({tt})")
                if st == "none" and (a.get("masteryBonus") if i == 2 else (a.get("talentBonus") or [None, None])[i]):
                    st = "full"  # a flat bonus the creator already counts
                tal.append({"text": tt, "s": st, **({"fx": fx} if fx else {})})
                report.append(("talent", a["name"] + ": " + tt, "Talent", st, [tt] if st == "none" else []))
            if tal:
                spec["tal"] = tal
    art = data["art"]
    verbs = {v["name"]: v for v in art["verbs"]}
    colours = {v["name"]: v["colour"] for v in art["subjects"]}
    for key, sp in art["spells"].items():
        verb = verbs[key.split("|")[0]]
        spec = put(sp["name"], verb["type"], verb.get("slot"), verb.get("cost"), sp["text"], "spell", tree="Art:" + key, verb=verb["name"])
        spec["verb"] = verb["name"]
        spec["col"] = colours[key.split("|")[1]]
    for f in art["forms"]:
        put(f["name"], "Form", f.get("slot"), None, f["text"], "art form", tree="Art", bonus=f.get("bonus"))
    for m in data["relics"]["materials"]:  # the creator's turn plan calls it "Heartsblood trait"
        put(m["name"] + " trait", "Passive", None, None, m["trait"] + ".", "relic")
    for rel in data["relics"]["samples"]:
        for p in rel["powers"]:
            put(p["name"], p["type"], p.get("slot"), p.get("cost"), p["text"], "relic", p.get("upgrades"), rel["name"], p.get("bonus"))
    return out, report


def coverage(report):
    import collections

    by = collections.defaultdict(collections.Counter)
    for g, name, typ, st, left in report:
        by[g][st] += 1
    return {g: dict(c) for g, c in by.items()}


if __name__ == "__main__":
    import importlib.util
    import json
    import os
    import sys

    here = os.path.dirname(os.path.abspath(__file__))
    spec = importlib.util.spec_from_file_location("creator_data", os.path.join(here, "creator_data.py"))
    cd = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cd)
    data = cd.build(sys.argv[1] if len(sys.argv) > 1 else "docs")
    fx, rep = compile_all(data)
    cov = coverage(rep)
    if "-j" in sys.argv:
        print(json.dumps(fx, indent=1, ensure_ascii=False))
        sys.exit(0)
    for g, c in cov.items():
        tot = sum(c.values())
        print(f"{g:12} {tot:4}  " + "  ".join(f"{k} {v}" for k, v in sorted(c.items())))
    if "-v" in sys.argv:
        for g, name, typ, st, left in rep:
            if st in ("part", "none"):
                print(f"[{st}] {g}/{typ} {name}: " + " | ".join(left))
    if "-j" in sys.argv:
        print(json.dumps(fx, indent=1, ensure_ascii=False))
