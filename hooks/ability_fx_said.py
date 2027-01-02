"""Rules sentences play mode reads whole: relic powers, Discipline abilities,
their talents and masteries, spells, and the style nodes with a rule of their own.

hooks/ability_fx.py reads most abilities with patterns. The ones here say
something only one ability says, so each sentence is written out exactly as the
rules table has it (with plain hyphens and quotes, and no full stop) next to
the records docs/assets/play.js applies. Change the sentence in the rules and
it stops matching: play mode stops running the ability until the new
wording is added here, so play mode never runs an old rule.

A value is a list of records, NOTE (nothing to do: play mode already behaves
that way) or STORY (nothing to do inside a fight). The records are the ones
described in ability_fx.py, and these:

  atk+    adds to the attack the ability makes ("res": only for a resonant bearer)
  buff    puts passive records on you or your allies for a while
  hex     puts passive records on a foe for a while; "@me" in a condition is
          whoever cast it, and an amount is worked out from the caster
"""
STORY, NOTE = "story", "note"


def P(x, **k):
    k["x"] = x
    return k


def A(**k):
    return dict(x="atk+", **k)


def iff(*c):
    return {"if": list(c)}


def trig(on, what, n=1, **k):
    return P("trig", on=on, what=what, n=n, **k)


def me(what, n=1, **k):
    return P("self", what=what, n=n, **k)


def give(what, n, who, r, **k):
    return P("give", what=what, n=n, who=who, r=r, **k)


def buff(who, r, till, *fx, **k):
    return P("buff", who=who, r=r, till=till, fx=list(fx), **k)


def hexed(who, r, till, *fx, **k):
    return P("hex", who=who, r=r, till=till, fx=list(fx), **k)


def tag(k, **o):
    return P("tag", k=k, **o)


def rider(to, **k):
    return P("rider", to=to, **k)


def irider(to, **k):
    return P("irider", to=to, **k)


def frider(to, on=None, **k):
    return P("frider", to=to, **({"on": on} if on else {}), **k)


def prider(to, **k):
    return P("prider", to=to, **k)


def cost(to, **k):
    return P("cost", to=to, **k)


def rush(**k):
    return A(kind="rush", **k)


def strike(**k):
    return A(kind="strike", **k)


RES = iff("resonant")

SAID = {
    # ------------------------------------------------------------ relic powers
    # A gatebreaker's fist: the charges are spent in strike() in play.js
    "When your Press hits, the hammer stores a charge, up to 3": [trig("pressHit", "charge")],
    "Your next Strike with it spends them all and deals +1 damage for each": [P("dmg", n="charge", on="strike")],
    "Your Shove costs 1 less Flame (to a minimum of 1)": [cost("Shove", less=1, min=1)],
    "The charges count against every foe it hits": NOTE,
    "When your Shove hits, the foe also takes damage equal to your Tier": [trig("shoveHit", "hurtSrc", "T")],
    "While the hammer holds 3 charges, a Strike with it that hits also knocks the target Prone": [P("onhit", on="strike", st=["Prone"], **iff("charged:3"))],
    "Resonant: and pushes it one band": [P("push", n=1, on="strike", **iff("charged:3", "resonant"))],
    "Once a round, when your Strike deals damage, another foe at Close to the target takes damage equal to your Tier":
        [trig("strikeDmg", "hurtNear", "T", once="round")],
    "Once a story, Strike every foe within Short, at full damage": [strike(area="sweep", areaR=1, reach=1, full=1)],
    "Each foe hit is pushed one band and is Prone": [A(push=1, st=["Prone"])],
    "Every door, wall and gate in sight comes down with them": STORY,
    # A butcher's great axe, A bellfounder's maul
    "Once a round, when your Strike drops a foe, another foe at Close to it takes damage equal to your Tier": [trig("drop", "hurtNear", "T", once="round")],
    "Every foe it hits is Bleeding": [A(st=["Bleeding"])],
    "Once a fight on each foe, when your Press hits, it takes a curse on its next attack": [trig("pressHit", "curseSrc", foeOnce=1)],
    "When your Shove hits, the foe also falls Prone": [trig("shoveHit", "stSrc", ["Prone"])],
    "Once a fight, every foe within Short takes a curse on its next attack and can't use interrupts until its next turn": [P("foes", r=1, curse=1, noInt=1)],
    "Resonant: and loses 1 Flame": [P("foes", r=1, drain=1, **RES)],
    # A goblin's pair of hatchets, A harpoon for something large
    "Your Strikes with them reach Medium, and they come back to your hands afterwards": [P("reach", n=2, on="strike")],
    "If it hits, the other hatchet Strikes another foe within Short of the first, for half damage": [A(bounce=1)],
    "Your Strikes with them ignore 2 Armor from Short or further": [P("pierce", n=2, on="strike", **iff("far"))],
    "Your Hook reaches Short, and when it hits, the foe is dragged to Close with you": [tag("hookFar"), trig("hookHit", "haul")],
    "It ignores Scale and 2 Armor": [A(ignScale=1, pierce=2)],
    "Resonant: it ignores all Armor": [A(res={"pierce": "all"})],
    # the bows
    "You can Aim without giving up your free move": [tag("aimFree")],
    "Once a fight, every foe in a Burst area within Medium takes damage equal to twice your Tier": [P("foes", at="t", r=0, rng=2, dmg="2T")],
    "Resonant: and is Blinded": [P("foes", at="t", r=0, rng=2, st=["Blinded"], **RES)],
    "Once a story, Strike a foe anywhere in the scene": [strike(reach=9)],
    "It can't miss, and it ignores Armor and Scale": [A(auto=1, pierce="all", ignScale=1)],
    "The hair snaps, and the angel it came from knows where you are": STORY,
    "It grows back by the next story": STORY,
    "Once a fight, when you Aim, also become Concealed": [trig("aim", "conceal", once="fight")],
    "Once a round, a Strike with it that hits also pushes the target one band": [P("push", n=1, on="strike", once="round")],
    "Resonant: each foe hit is pushed one band": [A(res={"push": 1})],
    "When your Strike hits a bloodied foe, it's also Poisoned": [trig("strikeHit", "stSrc", ["Poisoned"], **iff("hitBlood"))],
    "Once a fight, take 1 Debt to the devil: Strike, and it can't miss": [strike(auto=1, debt=1)],
    "Once a fight, take 1 Debt to the devil: it leaves the bow and fights beside you until the end of the next round, making one Press at your band on each of your turns":
        [me("debt"), P("summon", what="shade", n=1, **{"as": "bowstring devil"})],
    # fists and claws
    "Once a fight on each foe, when your Press hits, it loses 1 Flame": [trig("pressHit", "drain", foeOnce=1)],
    "Once a fight, a Burst area within Short becomes difficult and everyone in it is Prone":
        [P("terrain", r=1, op="add", types=["difficult"], name="Black ice", prone=1)],
    "Once a story, unfold the winter: every foe within Medium takes damage equal to twice your Tier and is Immobile until the end of its next turn":
        [P("foes", r=2, dmg="2T", st=["Immobile"])],
    "Every fire in the scene goes out": STORY,
    "When you Guard Up, your next Strike gets +1 boon": [trig("guardUp", "strikeUp")],
    "While Bloodied, +1 damage": [P("edge", n=1, on="strike", **iff("bloodied"))],
    "Resonant: and +1 Defense": [P("def", n=1, **iff("bloodied", "resonant"))],
    "When you Guard Up, also get +1 Defense until your next turn, and you can't be pushed": [trig("guardUp", "def"), P("immune", st=["push"], **iff("has:Guarded"))],
    "Once a fight, raise cover at a band within Short that blocks movement through it": [P("terrain", r=1, op="add", types=["cover", "difficult"], name="Wall")],
    "Once a fight, the ground jumps: every foe within Short takes damage equal to your Tier (resonant: twice your Tier) and is Prone":
        [P("foes", r=1, dmg="T", st=["Prone"], **iff("!resonant")), P("foes", r=1, dmg="2T", st=["Prone"], **RES)],
    "Once a fight on each foe, when your Press hits, it's Bleeding": [trig("pressHit", "stSrc", ["Bleeding"], foeOnce=1)],
    "Once a round, when your Strike hits a Bleeding foe, regain HP equal to your Tier": [trig("strikeHit", "hp", "T", once="round", **iff("tSt:Bleeding"))],
    "You can use items as if you had an empty hand": [tag("juggles")],
    "Once a fight, every foe within Short takes damage equal to your Tier and is pushed one band": [P("foes", r=1, dmg="T", push=1)],
    # armour and shields
    "When you Guard Up, also gain vigor equal to your Tier": [trig("guardUp", "vig", "T")],
    "Once a fight, regain vigor equal to twice your Tier": [me("vig", "2T")],
    "Once a fight, every foe within Short is Weakened until the end of its next turn": [P("foes", r=1, st=["Weakened"])],
    "Once a story, the god stirs in its sleep: nothing can damage you until the end of your next turn": [buff("self", 0, "endnext", tag("godSleep"))],
    "The first hit on you each round deals 1 less damage": [P("dr", n=1, once="round")],
    "When you Sprint, get +1 Defense until your next turn": [trig("sprint", "def")],
    "Resonant: +2 damage instead": [P("edge", n=1, on="strike", **iff("moved2", "resonant"))],
    "While Bloodied, the first attack against you each round takes a curse": [P("curseIn", n=1, once="round", **iff("bloodied"))],
    "When you're first bloodied, every foe at Close to you takes damage equal to your Tier": [trig("bloodied", "burnClose", "T", once="fight")],
    "Attacks from foes with Hatred of you deal 1 less damage": [P("dr", n=1, **iff("tHatesMe"))],
    "Once a fight, take 1 Debt to the coat: it gets up and fights beside you for the rest of the fight, making one Press at your band on each of your turns":
        [me("debt"), P("summon", what="shade", n=1, long=1, **{"as": "coat"})],
    "Once a story, the devil takes one sleeve and you take the other: take a full extra turn": [me("extraTurn")],
    "Once a round, when a foe at Close misses you, it takes a curse on its next attack": [trig("missed", "curseSrc", once="round", **iff("close"))],
    "You and allies at Close to you get +1 Defense against ranged attacks": [P("def", n=1, **iff("far")), P("aura", what="def", n=1, r=0, **iff("far"))],
    # someone inside
    "When a Strike of yours misses, she tells you why: your next Strike gets +1 boon": [trig("strikeMiss", "strikeUp")],
    "Once a fight, take 1 Debt to her: two of her dead servants fight beside you until the end of the next round, making one Press between them on each of your turns":
        [me("debt", owed=1), P("summon", what="shade", n=2, **{"as": "dead servants"})],
    "The servants stay for the rest of the fight": [frider("Borrow the Servants", on="summon", set={"long": 1})],
    "Resonant: and they cost no Debt": [frider("Borrow the Servants", on="self:debt", set={"n": 0}, **RES)],
    "Once a fight, take 1 Debt to her: Strike in a Wave out to Medium, at full damage": [strike(area="wave", reach=2, full=1, debt=1, owed=1)],
    "The first Strike against you each round takes a curse": [P("curseIn", n=1, once="round", **iff("isStrike"))],
    "Once a story, take 1 Debt to her and lend her your hands: for the rest of the fight, your Strikes deal +2 damage and your attacks get +1 boon":
        [me("debt", owed=1), buff("self", 0, "fight", P("edge", n=2, on="strike"), P("boon", n=1, on="attack"))],
    "Afterwards, she gives them back": STORY,
    "When you defeat a foe, it turns to stone and its hex gets light Cover": [trig("drop", "statue")],
    "Your next Strike after that gets +1 boon": [trig("drop", "strikeUp")],
    "But if you end your turn with a foe at Close and haven't attacked, it bites you: take damage equal to your Tier":
        [trig("turnEnd", "hurtMe", "T", **iff("crowd:1", "noAttackNow"))],
    "Once a fight, every foe within Short takes damage equal to your Tier and is Immobile until the end of its next turn": [P("foes", r=1, dmg="T", st=["Immobile"])],
    "If it defeats them, the statue stands there for a thousand years, and people will ask who made it": STORY,
    "Once a fight, summon one paper soldier (one hit); it acts on your turn and makes one Press, giving you the Flame": [P("summon", what="paper", n=1)],
    "Deploy summons two soldiers, who make one Press between them": [frider("Deploy", on="summon", set={"n": 2})],
    "Resonant: it summons three": [frider("Deploy", on="summon", set={"n": 3}, **RES)],
    "While your Guard is Up, the first Strike against you each round takes a curse": [P("curseIn", n=1, once="round", **iff("has:Guarded", "isStrike"))],
    "When you Gather, also gain vigor equal to your Tier": [trig("gather", "vig", "T")],
    "Once a fight, Sprint without spending an action": [P("freeSprint", n=1, once="fight")],
    "Once a fight, make two Presses against one foe": [A(kind="press", n=2)],
    "Once a fight on each foe, when your Press hits, she bites it too: it takes 2 damage": [trig("pressHit", "hurtSrc", 2, foeOnce=1)],
    "Once a fight, the hound fights beside you until the end of the next round, making one Press at your band on each of your turns":
        [P("summon", what="shade", n=1, **{"as": "hound"})],
    "The hound stays for the rest of the fight": [frider("Ring the Tag", on="summon", set={"long": 1})],
    # charms and oddments
    "On your first turn each fight, your free move covers two bands": [P("freeMove", n=2, **iff("openTurn"))],
    "The Strike gets +Tier damage": [A(edge="T")],
    "At the start of a fight, every foe takes a curse on its next attack": [trig("fightStart", "curseFoes")],
    "Once a fight, you and allies within Short gain 1 Flame": [give("flame", 1, "team", 1)],
    "When your Strike leaves a foe bloodied, every other foe at Close to it loses 1 Flame": [trig("strikeBloodied", "drainNear")],
    "Once a fight, every foe within Medium takes damage equal to your Tier and is pushed one band": [P("foes", r=2, dmg="T", push=1)],
    "Once a story, let the thunder finish: every foe you can see takes damage equal to three times your Tier and is Prone": [P("foes", r=9, dmg="3T", st=["Prone"])],
    "Your Feint costs 1 less Flame (to a minimum of 1)": [cost("Feint", less=1, min=1)],
    "Once a fight, when your Feint hits, also become Concealed": [trig("feintHit", "conceal", once="fight")],
    "Your Shove pushes the target one band further": [tag("shoveFar")],
    "When your Shove hits, get +1 Defense until your next turn": [trig("shoveHit", "def")],
    "Once a fight, fill a hex within Short with wings: it has Concealment until the end of the fight":
        [P("terrain", r=1, op="add", types=["conceal"], name="Moths", ev="smoke")],
    "Resonant: and you become Concealed": [me("conceal", **RES)],
    "Once a story, turn it back to how you were when the fight began: regain all your HP and end every status on yourself": [me("hp", "full"), me("clear", all=1)],
    # Two knives that hate each other
    "The first foe your Strike hits is your rival, and one of the knives stays in them until they fall": [trig("strikeHit", "rival")],
    "Then the next foe you hit is": NOTE,
    "Your Strikes deal +1 damage to your rival": [P("edge", n=1, on="strike", **iff("tRival"))],
    "Once a fight, call the knife home: your rival, if they're within Long, is dragged to Close with you and takes damage equal to twice your Tier": [P("foe", r=3, dmg="2T", haul=1, rival=1)],
    "Your rival takes a curse on attacks against anyone but you": [tag("onlyMe")],
    "You get +1 Defense against your rival": [P("def", n=1, **iff("tRival"))],
    "Resonant: +2 Defense instead": [P("def", n=1, **iff("tRival", "resonant"))],
    "Once a fight, Strike your rival": [strike(**iff("tRival"))],
    "It can't miss, and it ignores Armor": [A(auto=1, pierce="all")],
    "Your Strikes deal another +2 damage to your rival": [P("edge", n=2, on="strike", **iff("tRival"))],
    "Once a story, take damage equal to your Tier, then Strike your rival anywhere in the scene with +2 x Tier damage": [strike(bleed="T", reach=9, edge="2T", **iff("tRival"))],
    "It can't miss, and it ignores Armor and Guard": [A(auto=1, pierce="all", ignGuard=1)],
    "For once, the knives want the same thing": STORY,
    # A scythe with two seasons
    "The scythe starts each fight growing": NOTE,
    "While it grows, you get +1 Defense": [P("def", n=1, **iff("growing"))],
    "When an attack misses you, it's ready to cut: your Strikes deal +1 damage until one hits, and then it grows again":
        [trig("missed", "season", "cut"), P("edge", n=1, on="strike", **iff("cutting")), trig("strikeHit", "season", "grow")],
    "When you Guard Up, your next Strike deals +2 damage": [trig("guardUp", "nextStrikeDamage", 2)],
    "While the scythe grows, you can't be pushed": [P("immune", st=["push"], **iff("growing"))],
    "Each foe hit is Prone": [A(st=["Prone"])],
    "Once a fight, when a Strike hits while the scythe is ready to cut, regain HP equal to twice your Tier": [trig("strikeHit", "hp", "2T", once="fight", **iff("cutting", "!resonant"))],
    "Resonant: twice a fight": [trig("strikeHit", "hp", "2T", once="fight", times=2, **iff("cutting", "resonant"))],
    "While the scythe grows, you get +1 Armor": [P("armor", n=1, **iff("growing"))],
    "Once a story, every foe within Short takes damage equal to twice your Tier": [P("foes", r=1, dmg="2T")],
    "For the rest of the fight, the scythe grows and is ready to cut at the same time": [buff("self", 0, "fight", tag("bothSeasons"))],
    "Nothing planted within a mile knows what month it is": STORY,
    # A dead gardener's crook
    "At the end of your turn, a garden grows in your hex, in up to three hexes at once (the oldest withers)": [trig("turnEnd", "garden")],
    "A foe that ends its turn in the garden takes 1 damage": [P("gardenDmg", n=1)],
    "The garden is Difficult ground for foes": [tag("gardenSlow")],
    "At the start of your turn, the garden grows into one more hex, toward the nearest foe, in up to six hexes at once": [trig("turn", "gardenGrow")],
    "Resonant: and foes in it take 1 more damage": [P("gardenDmg", n=1, **RES)],
    "Once a fight, the garden grows into every hex next to you": [me("flower", "2T", r=1, st=["Prone"])],
    "Then every foe in the garden takes damage equal to twice your Tier and is Prone": NOTE,
    "A foe that ends its turn in the garden takes 2 more damage": [P("gardenDmg", n=2)],
    "Once a story, every hex within Medium is garden for the rest of the fight, and every foe in it takes damage equal to three times your Tier and is Immobile until the end of its next turn":
        [me("flower", "3T", r=2, st=["Immobile"])],
    "Some of it is still there years later, and it's nobody's to cut down": STORY,
    # A staff with a word in its mouth
    "When you Gather, Say the Word is ready to use again": [trig("gather", "reload", "Say the Word")],
    # A gun that changes people
    "Once a fight on each foe, when your Strike hits, the foe changes shape for the rest of the fight: antlers, or a fish's head, or hands like wet clay": [trig("strikeHit", "change")],
    "A changed foe's Strikes deal 2 less damage": NOTE,
    "Your Strikes deal +2 damage to changed foes": [P("edge", n=2, on="strike", **iff("tChanged"))],
    "When you defeat a changed foe, another foe at Close to it changes too": [trig("drop", "change", **iff("tChanged"))],
    "Resonant: and takes damage equal to your Tier": [tag("changeHurts", **RES)],
    "Once a fight, every foe in a Burst area within Medium takes damage equal to twice your Tier and changes": [P("foes", at="t", r=0, rng=2, dmg="2T", change=1)],
    "Your Strikes against changed foes ignore 2 Armor": [P("pierce", n=2, on="strike", **iff("tChanged"))],
    "Once a story, Strike a foe": [strike(goose=1)],
    "If it hits and the foe's Tier is no higher than yours, it's a goose, and out of the fight": NOTE,
    "A Legend or a foe of a higher Tier takes damage equal to three times your Tier instead, and changes": NOTE,
    "The goose remembers everything, and it holds you responsible": STORY,
    # A crossbow of day and night
    "When your Press hits, it marks the foe with day, and when your Strike hits, it marks the foe with night": [trig("pressHit", "dayNight", "T"), trig("strikeHit", "dayNight", "T")],
    "A foe with both marks loses them and takes damage equal to your Tier": NOTE,
    "When you Aim, your next Strike that hits leaves both marks": [trig("aim", "pickMark")],
    "When both marks go off, every other foe at Close to that foe takes the same damage": [tag("eclipse")],
    "Resonant: and the foe with the marks loses 1 Flame": [tag("eclipseDrain", **RES)],
    # A pair of splinter claws
    "When your Press or Strike hits, it leaves a splinter in the foe": [trig("pressHit", "splinter"), trig("strikeHit", "splinter")],
    "The third one sets them off: the foe takes damage equal to your Tier, and the splinters are gone": NOTE,
    "Once a round, when a foe with a splinter in it moves, it takes 2 damage": [tag("deeper", once="round")],
    "The target gets two splinters": [A(kind="gambit", splint=2)],
    "Once a fight, every splinter in every foe within Medium goes off: each foe takes damage equal to your Tier for each one in it": [me("splints", "T", r=2)],
    # A pair of maybe-gauntlets
    "Once a fight, when your Strike misses, it was aimed at somebody else all along: use the same roll against another foe in your reach": [tag("maybe", once="fight")],
    "Somebody Got Hit works once a round": [prider("Somebody Got Hit", set={"once": "round"})],
    "Resonant: it rolls twice and keeps the better": [A(res={"adv": 1})],
    # A sash of bad luck
    "While the sash is keeping damage, your Strikes get +1 boon": [P("boon", n=1, on="strike", **iff("luck"))],
    "Resonant: when a foe takes what the sash kept, it also takes a curse on its next attack": [tag("luckCurse", **RES)],
    # A judge's walking chair. With a mount of your own you're riding that one, and have its +1 Defense already
    "You ride the chair into the fight, but it's far too proud to gallop: use this, and not the rules for mounts": NOTE,
    "You get +1 Defense against attacks from foes at Close": [P("def", n=1, **iff("close", "!mounted"))],
    "Ignore Difficult ground": [P("nodiff")],
    "Once a round, when your Strike hits, you can move one band, ignoring Withdraw": [trig("strikeHit", "move", once="round")],
    "Once a story, the chair stands up to its full height: every foe within Short takes damage equal to three times your Tier and is Prone": [P("foes", r=1, dmg="3T", st=["Prone"])],
    "For the rest of the fight, you have the high ground": [buff("self", 0, "fight", P("high"))],
    "Anyone who was ever sentenced from that chair feels it": STORY,
    # the Duellist's Lunge
    "Sprint and Strike as one action": [strike(sprintIn=1)],
    # the Duellist's Next Challenger
    "When your challenged foe falls, Challenge another at once": [tag("duelNext")],
    # An iron feather nail
    "Once a fight, at the start of your turn, end being Dazed or Stunned":
        [trig("turn", "clearSt", st=["Dazed", "Stunned"], once="fight", **iff("has:Dazed|Stunned"))],
    "Resonant: the second time, also gain vigor equal to your Tier": [irider("Not Yet", do=[dict(e="vigor2", n="T")], **RES)],
    "Once a fight, Rush without becoming Overextended": [rush(noOver=1)],
    "If the Press hits, the target is Prone": [A(st=["Prone"])],
    # the materials' traits (relics.md)
    "Your first Press each round against a devil gives 1 more Flame": [P("pressFlame", n=1, on="press", once="round", **iff("devil"))],
    "Once a fight, when you become Bloodied, gain 2 Flame: the devil wants you alive": [P("trig", on="bloodied", what="flame", n=2, once="fight")],
    "When you clash while holding it, add 1 to your total": [P("clash", n=1)],
    "Until it has a Tier III power awake, the Art can't sense it and its old enemies don't recognise it": STORY,
    # A Universal War standard
    "Your first Press with it each fight against a foe of a higher Tier gives 1 more Flame": [P("pressFlame", n=1, on="press", once="fight", **iff("higher"))],
    "Once a fight, plant it": [me("plant")],
    "Until you pull it up (your free move), you can't move, and you and allies at Close to you can't be pushed and get +1 Defense":
        [buff("self", 0, "planted", P("def", n=1), P("aura", what="def", n=1, r=0), P("immune", st=["push"]), P("immune", st=["push"], aura=0))],
    "Once a fight, Rush two bands instead of one, without becoming Overextended": [rush(bands=2, noOver=1)],
    "The Press gives 2 more Flame": [A(plus=2)],
    "A foe of a higher Tier at Close to you takes +1 damage from your allies' Strikes": [P("auraVs", what="dmg", n=1, on="strike", **iff("higher", "close"))],
    "Resonant: +2": [P("auraVs", what="dmg", n=1, on="strike", **iff("higher", "close", "resonant"))],
    "Once a story, the dead host marches again: for the rest of the fight, you and every ally ignore Scale against foes of a higher Tier":
        [buff("team", 9, "fight", P("ignScale", n=1, **iff("higher")))],
    # The Wall's tower shield
    "While you aren't Overextended, you can't be pushed or knocked Prone": [P("immune", st=["push", "Prone"], **iff("!overext"))],
    "Once a fight, ignore difficult features on all your moves for one turn": [buff("self", 0, "turn", P("nodiff", n=1))],  # Unhurried Feet
    "Once a fight, until your next turn, a foe that moves to Close with you or an ally at Close to you stops there and takes a curse on its next attack":
        [me("gate", curse=1)],
    "You take half damage (round down) from a Strike you take with Take the Blow": [irider("Take the Blow", do=[dict(e="half")])],
    "Once a story, for the rest of the fight, foes can't attack your allies at Close to you: their attacks must target you, and Areas skip those allies":
        [buff("self", 0, "fight", P("wall", n=1))],
    # A boss's signet ring
    "Point and Order works twice a fight": [rider("Point and Order", uses=2)],
    "The second time, the ally may Strike instead of Press": [tag("collect")],
    # A broken heirloom blade
    "Resonant: that Strike also ignores 1 Armor": [P("pierce", n=1, on="strike", once="fight", **iff("declared", "resonant"))],
    "If it hits, the target chooses: take the damage again, or be Exposed until your next turn": [A(choice=1)],
    "When you clash while holding it, add your Tier to your total": [P("clash", n="T", **iff("clasher"))],
    "Once a story, declare a Strike before you roll": [strike(declared=1)],
    "If it hits, it ignores Guard, Armor and Scale": [A(ignGuard=1, ignScale=1, pierce="all")],
    "If it misses, it lands anyway at half damage": [A(missHalf=1)],
    # A plain jian with a long name
    "Once a fight, a Strike with it that misses costs you no Flame": [tag("noMissLoss", once="fight")],
    "Once a fight, a Strike of yours that misses costs you no Flame, even a Declared one": [tag("noMissLoss", once="fight")],
    "If Answer the Challenge hits, the foe is also Exposed": [irider("Answer the Challenge", onHit=[dict(e="stSrc", st=["Exposed"])])],
    "Once a fight, name a foe": [hexed("foe", 4, "endnext", P("dmgIn", n="T", **iff("@me")))],
    "Until the end of your next turn your Strikes with it deal +Tier damage to that foe, and it gets Hatred toward you": [P("foe", r=4, hatred=1)],
    # A puresilver pistol, A Shadeside needle
    "Drawing it costs nothing": NOTE,
    "No search finds it, however thorough": STORY,
    "Your first attack of a fight with it gets +1 boon if the target didn't know you were armed": [P("boon", n=1, on="attack", **iff("first", "tFresh"))],
    "A devil is also Sealed": [A(devilSt=["Sealed"])],
    "A devil is Stunned instead": [A(devilSt=["Stunned"])],
    "An Art user can't turn your shots aside with the Gun tag's clash": NOTE,  # no foe casts the Art in play mode
    "Devils in it take full damage": [A(halfAll=1, devilFull=1)],
    "Resonant: the Wave reaches Long": [A(res={"reach": 3})],
    "Once a fight, a Strike with it that hits also leaves the target Poisoned": [P("onhit", on="strike", st=["Poisoned"], once="fight")],
    "Take 1 Debt to the devil whose bone it is: the target is Poisoned and Vulnerable": [A(kind="gambit", st=["Poisoned", "Vulnerable"], debt=1)],
    "Resonant: no Debt": [A(res={"debt": 0})],
    # A halo-glass lantern
    "Darkness and Concealment don't hide foes within Short from you or from allies at Close to you": [tag("lampLight")],
    "A devil that ends its turn at Close to you takes 1 damage": [P("endHurt", n=1, **iff("devil", "close"))],
    "Kindled starts you at 3 Halo instead": [prider("Kindled", set={"n": 3})],
    "Resonant: and 1 Flame": [P("startF", n=1, **RES)],
    # A two-faced coin
    "Once a fight, reroll one of your d20 rolls and keep either result": [P("reroll", n=1, once="fight")],
    "Once a fight, when a Strike of yours misses, keep all the Flame you wagered": [trig("strikeMiss", "keepAll", once="fight", **iff("lost:2"))],
    "Once a fight, a foe within Medium is both Exposed and Concealed until the end of your next turn": [P("foe", r=2, st=["Exposed", "Concealed"], turns=2)],
    # An iron begging bowl
    "While you carry no other weapon and no consumables, +1 Defense": [P("def", n=1, **iff("tag:Unarmed", "noKit"))],
    "Gambits against you cost 1 more Flame, and you can't be Disarmed": [P("gambitCost", n=1), P("immune", st=["Disarmed"])],
    # A teacher's staff of notches
    "Once a fight, when an ally within Short misses an attack, they gain 1 Flame": [trig("allyMiss", "theirFlame", once="fight", **iff("near:1"))],
    "If it hits, an ally within Short gets +2 boons on their next attack against that foe": [A(allyBoon=2)],
    "When an ally within Short crits, gain 2 Flame": [trig("allyCrit", "flame", 2, **iff("near:1"))],
    "Once a story, choose an ally": [P("lend", n=1)],
    "Until the end of the fight, they may use one active or gambit from your loadout as their own, with their own Flame": NOTE,
    # A mirror of turning
    "When you clash against a spell, add 1 to your total": NOTE,
    "You see Concealed foes and things hidden by the Art in the mirror": [tag("seeHidden")],
    "Turn It Back also works on Strikes from Close": [irider("Turn It Back", set={"tag": ""})],
    "Resonant: and on spells that hit an area": NOTE,
    # A stick of white chalk, A fan of red paper
    "Once a fight, a White spell you cast costs 1 less Flame (to a minimum of 0)": [cost("White", less=1, once="fight")],
    "Your Red spells cost 1 less Flame (to a minimum of 1)": [cost("Red", less=1, min=1)],
    "The fan counts as a light blade, and your Strikes with it reach Short": [P("reach", n=1, on="strike"), tag("light")],
    "Once a story, fold the scene: move every foe within Medium to any band you choose": [P("scatter", r=2)],
    "Each is Immobile until the end of its next turn": [P("foes", r=2, st=["Immobile"], pre=1)],
    # A Peregrine bell
    "Your free move ignores Difficult ground": [P("nodiff", n=1)],
    "Once a round, when a foe at Close to you moves away, you can move with it and stay at Close": [tag("headlong")],
    "Withdrawing from a foe at Close costs your free move, not an action": [P("freeWithdraw", n=1)],
    # A shard of the listening skull
    "Name your geas, one task": [trig("fightStart", "ask", ask="geas")],
    "Your attacks against a foe that stands between you and it get +1 boon": [P("boon", n=1, on="attack", **iff("fact:geas"))],
    "Once a fight, Rush two bands instead of one, ignoring Difficult ground and Withdraw": [rush(bands=2, slip=1)],
    "While Bloodied, +1 Armor": [P("armor", n=1, **iff("bloodied"))],
    "Once a fight, until the end of your next turn, your Strikes against a foe that stands in the way of your geas need no Guard":
        [buff("self", 0, "endnext", P("ignGuard", n=1, on="strike", **iff("fact:geas")))],
    "Once a story, if this fight decides your geas, you can't be defeated until it ends: at 0 HP you keep fighting, and fall when the fight is over": [me("undying")],
    "Then take a Wound": NOTE,
    # A gourd that is never empty
    "Once a fight, drink (free): gain 1 Flame, and take a curse on your next attack": [me("flame"), me("cursed", **iff("!resonant"))],
    "Resonant: no curse": NOTE,
    "Once you've drunk this fight, the first Strike against you each round takes a curse": [P("curseIn", n=1, once="round", **iff("used:Never Empty", "isStrike"))],
    "While you have 0 Flame, +2 Defense": [P("def", n=2, **iff("lowFlame:0"))],
    "Once a fight, make a Declared Strike with all your Flame, even none": [strike(declared=1, allIn=1)],
    "It needs no Guard": [A(ignGuard=1)],
    # Thorn-plate
    "Strikes from devils deal 2 less damage to you": [P("dr", n=2, **iff("devil"))],
    "You can't be Blinded, and Concealment doesn't hide foes at Short or closer from you": [P("immune", st=["Blinded"]), tag("seeShort")],
    "Breath-Forged also works against spells, and your Strikes ignore a devil's Armor": [P("pierce", n="all", on="strike", **iff("devil"))],
    "Once a fight, your steed comes: move up to three bands, ignoring Withdraw and Difficult ground, then Rush without becoming Overextended":
        [rush(bands=4, slip=1, noOver=1)],
    "When a foe at Short or closer casts a spell, it takes a curse on that spell and is Sealed until the end of its next turn": NOTE,
    "Resonant: also at Medium": NOTE,
    "Once a fight, a Field: every foe in it is Sealed, and each devil in it takes damage equal to twice your Tier":
        [P("foes", r=1, st=["Sealed"]), P("foes", r=1, dmg="2T", **iff("devil"))],
    # A Root Knight's halo-ring, The comb of Prim
    "Foes take a curse on attacks against allies at Close to you who haven't attacked this fight": [P("aura", what="curseIn", n=1, r=0, **iff("notAttacked"))],
    "Once a fight, a Field: every foe in it is Pacified, and every ally in it gains 1 Flame": [P("foes", r=1, st=["Pacified"]), give("flame", 1, "allies", 1)],
    "You and allies at Close to you take no damage from hazards": [tag("nohaz"), P("aura", what="nohaz", n=1, r=0)],
    "When a Pacified foe attacks anyway, gain 2 Flame": [trig("pacAttack", "flame", 2)],
    # The Holy Ledger
    "Balance the Books deals +2 more against an Exposed foe": [P("dmg", n=2, on="strike", **iff("tSt:Exposed", "gnext"))],
    "Once a fight, Strike a foe that has hit you this fight": [strike(**iff("hitMe"))],
    "It deals +2 damage for each time that foe has hit you, up to twice your Tier": [A(dmgHits=2)],
    "Once a fight, when a hit would defeat you, the foe that dealt it takes the same damage": [P("retort", n=1, once="fight")],
    "Once a story, strike a name from the ledger: one foe of your Tier or lower loses all its Flame and is Weakened until the end of the fight":
        [P("foe", r=4, drain=99, st=["Weakened"], turns=99, **iff("below:0"))],
    # A Gun Witch's pair, A stoker's Everflame lamp
    "They never need loading, and you can use items as if you had an empty hand": [tag("noLoad"), tag("juggles")],
    "It never goes out": STORY,
    "Fire hazards deal you no damage, and out of a fight you never freeze": [tag("nofire")],
    "Once a fight, Gather gives you 2 Flame instead of 1": [P("gather", n=1, once="fight")],
    "Flame over 10 turns into Halo at 1 for 1, not 2 for 1": [tag("bankFire")],
    # A devil-bound chain
    "Once a fight, take 1 Debt to the devil: the chain lashes out on its own in a Sweep that reaches Short, wagering your Tier + 2 Flame (not yours)":
        [strike(area="sweep", areaR=1, reach=1, autoW="T+2", eachGuard=1, debt=1)],
    "When a foe within Short moves, Hook it at no Flame cost": [dict(x="int", on="foeMove", who="self", do=[dict(e="hook")], **iff("aWithin:1"))],
    "On a hit, the move is cancelled": NOTE,
    "Loosen a Needle works twice a fight, and since it's now a repeatable area, both Sweeps deal half damage": [rider("Loosen a Needle", uses=2, halfAll=1)],
    "The second time costs another Debt": NOTE,
    "Resonant: the second time is free": [rider("Loosen a Needle", debt2=1, **RES)],
    # A chain-blade of the Count
    "If the target is Vulnerable, the Strike counts as Declared without going all in": [A(declIf=["tSt:Vulnerable"])],
    # A crown of grave-iron
    "Once a fight, a shade fights beside you until the end of the next round, making one Press at your band on each of your turns": [P("summon", what="shade", n=1)],
    "An ally defeated within Short of you takes one more action before falling": [tag("lastAct")],
    "Command the Dead lasts the whole fight, and the shade may Strike instead, wagering Flame equal to your Tier": [tag("shadeLord")],
    "Once a story, call up the dead of this place: every foe in the scene takes damage equal to twice your Tier and is Immobile until the end of its next turn":
        [P("foes", r=9, dmg="2T", st=["Immobile"])],
    # A contract pen, The Holy Ledger, A devil-bound chain: Debt and contracts
    "Anyone who signs a contract written with it knows they'll be held to it": NOTE,
    "Breaking it costs them 1 Debt to you": [trig("fightStart", "ask", ask="owes")],
    "You always know the terms of any contract you can read, including ones hidden by the Art": [trig("fightStart", "ask", ask="terms")],
    "Only against a foe who owes you Debt: it is Pacified and loses 1 Flame": [A(kind="gambit", st=["Pacified"], drain=1, **iff("tOwes"))],
    "When a foe you've forced a breach on (see Debt and contracts) attacks you, the attack takes a curse":
        [dict(x="int", on="attacked", who="self", do=[dict(e="curse")], **iff("aBreached"))],
    "Once a fight, a foe who owes you Debt pays it in blood: it takes damage equal to twice your Tier, and the Debt is cleared":
        [P("foe", r=9, dmg="2T", clearDebt=1, **iff("tOwes"))],
    "You know how much Debt anyone you've met owes, and to whom": STORY,
    "Your Debt limit is 2 higher": [tag("credit")],
    "You can force a breach (see Debt and contracts) on any devil the chain has hit this fight, without knowing its terms": [tag("devilTerms")],
    # A veil of the Eye Revealed
    "Foes can't read your face: Feints against you cost 1 more Flame": NOTE,  # foes never Feint in play mode
    "Once a fight, a foe within Short is Stunned": [P("foe", r=1, st=["Stunned"])],
    "Resonant: also Sealed": [P("foe", r=1, st=["Sealed"], **RES)],

    # ------------------------------------------------------------ Disciplines
    "Take damage equal to your Tier, ignoring Armor": [strike(bleed="T")],
    "Then move up to one band toward a foe and Strike it for that much extra damage": [A(chargeIn=1, edge="T")],
    "Once a fight, end a status on yourself at the start of your turn": [trig("turn", "clear", once="fight", **iff("hasBad"))],
    "You get one extra interrupt every round": [P("extraInt", n=1)],
    "When your Strike hits a Guilty foe, you can spend 1 Flame to make it Immobile": [tag("arrest")],
    "You gain +2 Defense until your next turn": [give("def", 2, "self", 0)],
    "The foe is Weakened": [A(st=["Weakened"])],
    "Once a round, when a foe at Close to you moves away, you can Strike it without using your interrupt": [tag("gateStrike")],
    "This Strike ignores Guard and has no wager, so it deals your damage bonus": NOTE,  # gateStrike() in play.js
    "At the start of a fight, name a hex you can see with no foes at Close to it": [trig("fightStart", "ask", ask="post")],
    "While you're at Close to that hex, you can't be pushed or pulled, and any foe that moves to Close to it becomes Guilty": [P("immune", st=["push"], **iff("atPost")), tag("postGuilty")],
    "every foe within Short becomes Guilty": [P("foes", r=1, law=1)],
    "For the rest of the fight, your Strikes deal extra damage to Guilty foes, equal to half your Tier, rounded up": NOTE,  # lawDmg() in play.js
    "You ignore difficult features and break cover by moving through it": [P("nodiff", n=1), P("ram", n=1, types=["cover"], dmg="T")],
    "Foes at Close to a feature you break take your Tier in damage": NOTE,  # said with the line above
    # the Juggernaut
    "If you moved two or more bands on your turn, you have +2 Armor until your next turn": [P("armor", n=2, **iff("moved2"))],
    "Each foe hit is pushed one band": [A(push=1)],
    "Each foe hit takes only your damage bonus in damage, and is pushed one band": [A(push=1, bonusOnly=1, full=1)],  # Wrecking Ball
    "Make a Press, then push that foe one band and go with it": [A(kind="press", push=1, follow=1)],
    "If it hits a creature or hazard, both take damage equal to your damage bonus": [A(crash="E")],
    "When you Rush, you can push each foe you pass, and each other foe you end at Close to, one band": [P("trample", n=0, push=1)],
    "When you become bloodied, end one status on yourself and gain vigor equal to your Tier": [
        P("trig", on="bloodied", what="clear", n=1, again=1), trig("bloodied", "vig", "T", again=1)],
    "Choose a second student": [tag("student2")],
    "Your own Strikes against foes you've attacked since the start of your last turn get +1 damage": [P("edge", n=1, on="strike", **iff("tTaught"))],
    "Make a Press": [A(kind="press")],
    "You gain 1 more Flame from it": [A(hitFlame=1)],
    "You get +1 Defense until your next turn": [give("def", 1, "self", 0)],
    "you gain vigor equal to your Tier and a boon": [me("vig", "T"), give("nextBoon", 1, "self", 0)],
    "you gain vigor equal to your Tier and a boon, and your next Strike deals +1 damage": [me("vig", "T"), give("nextBoon", 1, "self", 0), me("nextDmg", 1)],
    "you gain vigor equal to twice your Tier": [me("vig", "2T")],
    "you gain vigor equal to twice your Tier, and allies within Short gain half your Tier, rounded up": [me("vig", "2T"), give("vig", "hT", "allies", 1)],
    "take one extra action this turn": [me("act")],
    "It can be a second Press or Strike": NOTE,
    "A target within Short gains Hatred of any other creature you choose, even another foe": [A(kind="gambit", reach=1, hatredAny=1)],
    "Hide yourself or an ally: Concealed until the hidden one attacks": [give("conceal", 1, "ally", 1, me=1)],
    "Once a turn, when your Strike hits a foe at Close, you can throw it two bands; into a hazard, double damage": [P("throwHit", n=2, on="strike", **iff("close"))],
    "When a foe Rushes you, pushes you or moves to Close with you, it's pushed back one band instead": [dict(x="int", on="pushed", who="self", do=[dict(e="pushSrc", n=1)])],
    "Your wager must meet each target's Guard": [A(eachGuard=1)],
    "A Strike against up to three foes at one band you choose, out to Short (Wave)": [strike(area="wave", reach=1, max=3)],
    "Roll once; on a hit, divide the damage evenly between the targets, and each subtracts its own Armor": [A(split=1)],
    "A lackey takes a Strike meant for you": [dict(x="int", on="attacked", k="strike", who="self", do=[dict(e="lackey")])],
    "One lackey is a Lieutenant, an elite, and you keep only one other": [tag("lieut")],
    "It has your Tier's stats - 1 with a third of the HP, no bonus to hit and Damage equal to your Tier": NOTE,  # in addLieuts, play.js
    "On your turn it moves and takes one action: a Press or a Strike": NOTE,  # lieutCan
    "Its Press gives you the Flame": NOTE,  # press()
    "Its Strike has no wager and ignores Guard, so it deals its damage bonus": NOTE,  # Lieutenant Strike
    "Once you know the damage of a hit on your crew or Lieutenant at Close, take it yourself instead, at half damage":
        [dict(x="int", on="crewHit", who="ally", r=0, do=[dict(e="takeHalf")])],  # crewSaved, play.js
    "When a foe drops one of your lackeys, your next Strike against it deals extra damage equal to your Tier": [tag("pay")],  # payOn
    "+1 Defense against edged weapons": [P("def", n=1, **iff("aTag:Bladed"))],
    "Your crits happen on 19+ while you're Concealed": [P("critOn", n=19, on="strike", **iff("concealed"))],
    "Once a round, when a Strike of yours deals damage to a target, you can make it Poisoned":
        [P("onhit", on="strike", st=["Poisoned"], once="round", hurt=1, **iff("!tSt:Poisoned"))],
    "Once a fight, a hex within Short gains Concealment until the end of the fight": [dict(x="terrain", r=1, op="add", types=["conceal"], name="Smoke", ev="smoke")],
    "Teleport up to two bands to a Concealment hex you can see": [me("move", 2, tp=1, dark=1)],
    "Press two foes within Short": [A(kind="press", many=2, reach=1)],
    # the beast itself, and Beast Strike, are in play.js (u.pet, petStrike)
    "Your own Strikes get +2 damage against foes at Close to your beast": [P("edge", n=2, on="strike", **iff("tPet", "!petStrike"))],
    "A foe your beast Presses takes a curse on its next attack": [tag("petCurse")],
    "Beast Strikes get +1 boon against Immobile foes": [P("boon", n=1, on="strike", **iff("petStrike", "tSt:Immobile"))],
    "Strike one foe": [A(kind="strike")],
    "If it hits, one other foe in the same band or in a line within range takes damage equal to your damage bonus, if the same roll also meets its Defense": [A(alsoMax=1)],
    "Armor doesn't reduce it": NOTE,
    "End one status or other ongoing effect on yourself": [me("clear")],
    "Your beast drags a foe at Close to it to the ground": [A(kind="gambit", reach=9, st=["Prone"], **iff("tPet"))],
    "It's knocked Prone": NOTE,  # Bring It Down: said with the drag above
    "Push a foe at Close to your beast one band, in any direction you choose": [A(kind="gambit", reach=9, push=1, anyDir=1, **iff("tPet"))],
    "The target is Dazed and can't use interrupts": [A(kind="gambit", st=["Dazed"], noInt=1, reach=1)],
    "The target can't use interrupts, and it acts last next round": [dict(x="atk+", loseInt=1, last=1, reach=1)],
    "The first time you do this to each foe in a fight, it's also Dazed": [A(stFirst=["Dazed"])],
    "The first time you do this to each foe in a fight, it's also Weakened": [A(stFirst=["Weakened"])],
    "The target also loses 2 Flame and its interrupt": [dict(x="atk+", drain=2, loseInt=1)],
    "Feint costs you 1 less": NOTE,  # in the creator's Feint cost already
    "Learn the challenged foe's Defense, Armor and one ability; gain 2 Flame": [P("foe", r=9, learn="stats"), me("flame", 2)],
    "When you Strike, keep your wager hidden (dice under your hand) until anyone who means to clash has bid; then reveal it": [tag("hiddenWager")],
    "Your Halo rises by 2 instead of 1 when you spend Flame": [P("haloUp", n=1)],
    "While you're bloodied, Inner Sun gives double": [tag("sunTwice", **iff("bloodied"))],
    "Once a fight, roll an attack twice and keep either": [P("reroll", n=1, once="fight")],
    "make your band holy ground until your next turn: foes there take a curse":
        [P("ward", r=0, curse=1, till="next")],
    "Outside combat, the poor of any city help you, at a price to someone powerful": STORY,
    "Foes of a higher Tier underestimate you: your first Strike against each counts as against an Exposed foe":
        [P("ignGuard", n=1, on="strike", **iff("higher", "tNew")), P("ignScale", n=1, on="strike", **iff("higher", "tNew"))],
    "Make three Presses against foes at Close, no more than two of them against the same foe": [A(kind="press", n=3, close=1, perFoe=2)],
    "You see through illusions, and through walls up to Short, and you see invisible and Concealed creatures": [tag("seeHidden")],
    "a Burst area at Short where time stops for foes: they're Stunned until your next turn (clash of wills to resist)":
        [P("foes", at="t", r=0, rng=1, st=["Stunned"], contest=1)],
    "They act on your turn, take one hit each, and between them make one Press (its Flame is yours)": NOTE,
    "Shape any metal into a weapon: +1 damage for you or an ally": [P("edge", n=1, on="strike")],
    "Your Words reach Long and ignore cover": [P("wordReach", n=3), P("ignCover", n=1, on="attack", **iff("word"))],
    "A Word that misses still deals your Tier in damage": [P("missWord", n="T")],
    "It also destroys a weapon, armour piece or feature": [dict(x="atk+", brk=1)],
    "A Strike against a Guilty foe that deals extra damage equal to half your Tier, rounded up": [strike(edge="hT", **iff("tGuilty"))],
    "It deals half your Tier more damage, rounded up": [dict(x="atk+", dmg="hT")],
    "Breaking armour lowers the target's Armor by 1 for the fight; breaking a weapon lowers its damage bonus by 1 for the fight, once for each foe": NOTE,  # brk above
    "Cancel a foe's Art power, Word or Signature with a clash of wills (you add your Will)":
        [dict(x="int", on="signature", who="any", r=9, do=[dict(e="shout")])],  # no foe casts the Art in play mode: Signatures only
    "A Word in a Burst area at Short: a Strike with one roll against every foe there": [A(kind="strike", area="burst", reach=1, split=0, full=1)],
    "Each foe it hits takes the full damage and is Poisoned (burning)": [A(st=["Poisoned"], stTurns=99)],
    "Add half your Tier, rounded up, to your total in clashes of wills": [P("clash", n="hT")],
    "It deals 2 more damage": [dict(x="atk+", dmg=2)],
    "You can cast even while Sealed or gagged": [tag("castSealed")],
    "The target also gains Hatred of a creature you choose, or is Pacified": [dict(x="atk+", bend=1)],
    "Once a fight for each foe, name one thing it must not do on its next turn, such as attack a certain ally":
        [P("foe", r=1, term="turn", out="Exposed", perFoe=1)],
    "If it does, it becomes Exposed and owes you Debt": NOTE,  # out, above
    "Roll once against the Defense of every foe there: those you beat are Prone": [P("terrainFx", roll=["Prone"])],
    "Spend your Will for two features": [P("terrainFx", more=1)],
    "A Red Hand changes two features, or three by spending their Will (their Will rider is counted in the three)": NOTE,  # play.js knows a Red Hand

    # ------------------------------------------------------------ spells
    "When a foe hits an ally within Short, move 1 of that ally's Debt onto the foe: it takes a curse on attacks until the end of the fight":
        [dict(x="int", on="hit", who="ally", r=1, do=[dict(e="debt")], **iff("tDebt"))],
    "Learn the terms of every contract and binding on the target; until the end of the fight your side can force a breach (see Debt and contracts) for 1 less Flame":
        [P("foe", r=1, learn="terms")],
    "You align your atum: until your next turn, +1 Defense, your free move is two bands and you ignore difficult features":
        [buff("self", 0, "next", P("def", n=1), P("freeMove", n=2), P("nodiff", n=1))],
    "Spend your Will to also gain vigor equal to it": [me("vig", "W", w=1)],
    "Teleport up to Medium, ignoring Withdraw": [me("move", 2, tp=1, wn=3, wally=1)],
    "Spend your Will to reach Long and take an ally at Close with you": NOTE,  # wn, wally above
    "Until the start of your next turn you can't be targeted or harmed": [me("vanish")],
    "Then appear at any band within Long; your next Strike this fight counts as Declared without going all in": NOTE,  # with vanish
    "Swap the places of two creatures within Medium (an unwilling foe resists with a clash of wills)": [P("swapTwo", r=2)],
    "You and every ally at Close to you teleport up to Medium": [me("move", 2, tp=1, wn=3, team=1)],
    "Spend your Will to reach Long": NOTE,
    "A Strike at any foe you can see within Long, ignoring cover and Concealment": [A(reach=3, ignCover=1, seeHidden=1)],
    "Learn one foe's Signature and every interrupt it holds; your side's next attack against it gets +1 boon":
        [P("foe", r=1, learn="moves"), hexed("foe", 1, "fight", P("boonIn", n=1, uses=1))],
    "A Strike that lands a moment before it's made: foes can't use interrupts or clash against it": [A(noInt=1, noClash=1)],
    "Spend your Will to make it count as Declared without going all in": [A(willDecl=1)],
    "An ally within Short takes one action now": [give("act", 1, "ally", 1, wn=2)],
    "Spend your Will to make it two allies": NOTE,
    "A nearby blade leaps at the target: a Strike that reaches Medium, with +1 boon if the target holds a metal weapon": [A(reach=2, boonIf=["aTag:Bladed|Gun"])],
    "Every wound the target ever had remembers it: a Strike with +1 boon if the target is bloodied": [A(boonIf=["tBloodied"])],
    "The target's metal binds it: it's Immobile, and if it wears armour its next attack takes a curse": [A(st=["Immobile"], curseNext=1, curseIf=["armored"])],
    "Shape any metal at hand into a weapon for you or an ally within Short: until the end of the fight it's a Medium weapon of their choice, or one they hold gains +1 damage":
        [buff("ally", 1, "fight", P("edge", n=1, on="strike"), me=1)],
    "The target's armour opens like a door: the next hit it takes this round ignores its Armor": [hexed("foe", 1, "round", P("pierceIn", n=99, uses=1))],
    "The target's weapons and armour crumble: its Armor is 0 and it's Weakened for the rest of the fight (it can take up another weapon with an action)":
        [P("foe", r=1, sunder=99, dust=1)],
    "A spinning wall of razor paper: Strike one foe at Close to you, and every other foe at Close to you takes your Tier in damage": [A(close=1, splash="sweep")],
    "Paper wraps the target's limbs: it's Immobile, and its next attack takes a curse": [A(st=["Immobile"], curseNext=1)],
    "Once a fight, one of your paper soldiers can take the whole hit instead and is destroyed":
        [dict(x="int", on="hit", who="any", r=1, k="strike", once="fight", need="paper", do=[dict(e="soldier")])],
    "Summon two paper soldiers (one hit each); they act on your turn and between them make one Press, giving you the Flame": [P("summon", what="paper", n=2)],
    "A great paper bird carries you or an ally at Close up to Medium, over drops and walls, ignoring Withdraw and difficult features": [me("move", 2, tp=1, carry=1)],
    "All your paper unfolds into blades at once: every foe at Short or closer takes your Tier plus your Will in damage, and each of your paper soldiers makes a Strike":
        [P("foes", r=1, dmg="TW"), P("soldiers", n=1)],
    "The air at a band within Short catches fire: Strike one foe there, and every other foe at that band takes your Tier in damage": [A(reach=1, splash="burst")],
    "The air won't carry the target's voice: its mouth moves, and nothing comes out": NOTE,
    "The space around the target knots: it's Immobile and can't teleport": [A(st=["Immobile"], knot=1)],
    "Fill a band within Medium with smoke: it becomes Concealment": [P("terrain", r=2, op="add", types=["conceal"], name="Smoke", wst=["Blinded"])],
    "Spend your Will to also Blind the foes in it until the end of their next turn": NOTE,
    "Smoke, gas and Concealment at a band within Medium blow away, foes there stop being Concealed, and allies there end Poisoned and Blinded":
        [P("terrain", r=2, op="remove", types=["conceal"], clear=["Poisoned", "Blinded"], show=1)],
    "The pointed Word: a blast of kinetic force, a Strike that pushes the target one band on a hit": [A(push=1)],
    "Learn a creature's HP, Armor and what would harm it most; your side's attacks against it ignore 1 Armor until your next turn":
        [P("foe", r=1, learn="body"), hexed("foe", 1, "next", P("pierceIn", n=1))],
    "A Strike against the mind that ignores cover": [A(ignCover=1)],
    "On a hit the target loses its interrupt until its next turn": [A(loseInt=1)],
    "An illusion (a wall, a beast, a crowd) at a band within Medium: foes there take a curse on attacks until one of them spends an action to see through it":
        [P("ward", r=2, curse=1, till="seen")],
    "Every ally within Short shares your sight and thoughts: each gains 1 Flame, and Pacified and Hatred end on them":
        [give("flame", 1, "allies", 1), give("clearSt", 1, "allies", 1, st=["Pacified", "Hatred"])],
    "Every foe at Short or closer attacks the nearest creature instead of its chosen target until your next turn, and loses 1 Flame":
        [P("foes", r=1, drain=1), hexed("foes", 1, "next", tag("mirror"))],
    "A Strike that fills the target with fear: on a hit it can't move closer to you until the end of its next turn": [A(fear=1)],
    "If it misses, it can't attack the same target on its next turn": [irider("Lovely and Terrible", miss=[dict(e="noAtk")])],
    "Learn what the target wants most: until the end of the fight, your side's Feints against it cost 1 less Flame": [hexed("foe", 1, "fight", P("feintLess", n=1))],
    "Every foe at Short or closer of your Tier or lower makes a clash of wills against you or stops fighting until it's attacked; the rest are Pacified":
        [P("foes", r=1, contest=1, cow=1, **iff("below:0")), P("foes", r=1, st=["Pacified"], **iff("higher"))],
    "A Strike at the soul: it ignores Armor, and on a hit the target loses Halo equal to your Will": [A(pierce="all", haloDrain="W")],
    "Name one thing the target must not do (attack a named ally, leave its band, use the Art)": [A(term="W")],
    "If it does before the end of its next turn, it takes damage equal to your Will + Tier": NOTE,
    "Every pact and binding on the target breaks: a bound devil or summoned thing is freed or dispelled; anything else is Stunned and loses all its Flame":
        [P("foe", r=1, unbind=1)],

    # ---- styles: The Art of Cutting, Sword Law
    "Once a round, when an attack misses you, move one band away": [dict(x="int", on="missed", who="self", once="round", free="always", do=[dict(e="move", n=1)])],  # Already Gone
    "This doesn't use your interrupt": NOTE,  # "free" above
    "Once a round, when an attack misses you, your shade Presses the attacker with your bonus": [tag("shade", once="round")],  # The Shade Cuts
    "This gives you no Flame but lowers its Guard by 2": NOTE,  # so does this
    "This is on top of the one from Clean Line, and works without it": NOTE,  # lineUp
    "For this Strike, treat its Guard as 2 lower and deal +2 damage": [A(guardMinus=2, dmg=2)],
    "You can use this once per fight on each foe": [A(eachFoe=1)],
    "Through the Guard treats the target's Guard as 3 lower instead of 2": [rider("Through the Guard", set={"guardMinus": 3})],
    "Cut the Thread makes the target lose 4 Flame instead of 2": [rider("Cut the Thread", set={"drain": 4})],
    "You gain 2 Flame, and your next Strike counts as your first of the fight again": [P("self", what="flame", n=2)],  # the sheathe does both
    "This also counts for any ability that triggers when you sheathe": NOTE,
    "While you're Bleeding, you have +1 Guard": [P("guard", n=1, **iff("bleeding"))],
    "Your first Strike of the fight gets +1 boon": [P("boon", n=1, on="strike", **iff("first"))],
    "When a fight starts, move up to two bands and make a Strike before the first round": [tag("cutFirst")],
    "That Strike ignores Guard": NOTE,  # so does this
    "Your first turn then has one action instead of two": NOTE,  # cutFirst does both
    "Once a fight, when a hit would defeat you, stay up at 1 HP until the end of your next turn": [tag("lifeCut", once="fight")],
    "At the start of that turn you gain 4 Flame, and your Strikes that turn can't miss": NOTE,  # lifeCut does it
    "Once a round, when you use an interrupt, a foe at Close loses 1 Flame": [tag("cutMoment", once="round")],
    "Once a fight, study a foe you can see, however far away: you and your allies learn its Tier, Defense and Armor": [P("foe", r=9, learn="seam")],
    "Your next Strike that hits it this fight ignores its Armor": [hexed("foe", 9, "fight", P("pierceIn", n=99, uses=1, **iff("@me")))],
    # a Strike at yourself can be clashed anyway, so that one keeps its own button
    "When an Art power, or a Strike from Short or further, targets you or an ally at Close, you can clash it":
        [dict(x="int", on="attacked", who="any", r=0, do=[dict(e="clashFor")], **iff("cutSpell"))],
    "An Art power's wager is the Flame it cost": NOTE,  # clashFor does it
    "When your Strike misses, it still deals damage equal to your damage bonus, minus the target's Armor": [tag("madeFor")],  # gMissHurt in play.js
    "An area Strike deals half of that": NOTE,
    # Break the Answer. Anyone may clash a Strike, so what it adds is that a win Disarms the attacker
    "Once a round, when a foe at Close Strikes you, clash it":
        [{"x": "int", "on": "attacked", "k": "strike", "if": ["aClose"], "who": "self", "do": [{"e": "clashWin"}], "win": [{"e": "stSrc", "st": ["Disarmed"]}], "once": "round"}],
    "If you win, it's also Disarmed": NOTE,  # the record above

    # ---- Pankrash Circle Fighting (its Form, stance and most of its nodes are written out in play.js)
    "Pull a foe within Short to Close with you": [A(kind="gambit", reach=1, pullIn=1)],

    # ---- Ki Rata, Empty Palms
    "The first time each session anyone outside your party sees you use Ki Rata, the GM gains 1 Doom": [trig("fightStart", "doom")],
    "A Press against one foe at Close: ten thousand blows in a moment": [A(kind="press", close=1)],
    "Its Guard drops by your Tier instead of 1": [A(guardDrop="T")],
    "A Strike at Close": [A(kind="strike")],
    "If it hits, you can spend another action to hit the same foe again for half as much damage": [A(twin=1)],
    "The target also backs away one band": [rider("Slow, Frightening Form", push=1)],
    "The first time you use Ten Thousand Blows on each foe in a fight, it's also Weakened": [rider("Ten Thousand Blows", stFirst=["Weakened"])],
    "You take half the damage Ki Rata does to you (rounded up)": [tag("halfTear")],
    "Slayer of Immortals still costs you in full": NOTE,
    "Your Strikes deal extra damage equal to half your Tier (rounded up) to a foe that hasn't acted yet this round":
        [P("edge", n="hT", on="strike", tag="Unarmed", **iff("notActed"))],
    "Once a fight, when the damage you do to yourself with Ki Rata would drop you, you're left at 1 HP instead, and Dazed until the end of your next turn":
        [tag("nineStrikes", once="fight")],
    "If Ten-Point Blow hits and the target lives, its heart stops at the end of its next turn: it takes damage equal to three times your Tier, ignoring Armor":
        [rider("Ten-Point Blow", heart="3T")],
    "When Ten-Point Blow drops its target, make the same blow again at another foe in reach, and keep going while each one drops": [tag("doubling")],
    "Extra blows cost no Flame and ignore Guard, but each deals you half your Tier in damage (rounded up), ignoring Armor": NOTE,
    "The first Strike that misses in Stop Time's extra turn costs no Flame and doesn't break Total Concentration": [tag("clock", once="fight", **iff("extraTurn"))],
    "Once a fight, run to every foe within Short and Strike each one for half damage, ending beside the last": [A(kind="strike", area="sweep", reach=1, areaR=1, halfAll=1, runs=1)],
    "Any mob it hits, and any foe two or more Tiers below you, is defeated outright":
        [P("slay", n=1, on="strike", **iff("act:Total Life Obliteration", "mob")), P("slay", n=1, on="strike", **iff("act:Total Life Obliteration", "!mob", "below:2"))],
    "You can shove objects from as far away as your attacks reach": STORY,
    "Your attacks ignore cover and Concealed": [P("ignCover", n=1), tag("readAir")],
    "When a fight starts, the GM tells you which foe is weakest": [trig("fightStart", "wise")],
    "Your first Strike on it gets +1 boon": [P("boon", n=1, on="strike", **iff("tWise", "tNew"))],
    "Your first Strike against the foe Wisdom named deals extra damage equal to your Tier": [P("dmg", n="T", on="strike", **iff("tWise", "tNew"))],
    "When it drops, the GM names the next weakest": [tag("wiseNext")],
    "Once a fight, ask forgiveness for the violence you're about to inflict: gain 2 Flame and remove Hatred from yourself":
        [dict(x="self", what="flame", n=2), dict(x="self", what="calm")],
    "While you have 2 Flame or less, you get +1 Defense": [P("def", n=1, **iff("lowFlame:2"))],  # lasts() in play.js
    "Gives Poison of the Hilt": NOTE,  # hilted() in play.js, whichever Form they're in and whatever is in the loadout
    "Let us see if he bleeds": NOTE,
    "They get in each other's way": NOTE,
    "Give up your Press this turn, and your Strike throws one more palm": NOTE,  # restrained() in play.js
    "Your Strikes can spare a foe's life, with +1 boon if it's bloodied": [tag("mercy")],  # boons() gives the boon
    "You can't be Dazed, Pacified or given Hatred": [P("immune", st=["Dazed", "Pacified", "Hatred"])],

    # ---- Krayu Mat
    "Once a turn, when you drop a foe, Rush another foe for free": [trig("drop", "freeRush", once="turn")],
    # Law in the Bones and Petal Shield are in play.js (nameBreaker and an action of
    # its own), by the name of the node. What an upgrade once did is part of its technique now, some of it from
    # a later Tier. play.js keeps what a technique in your loadout gives all the time (lasts() there)
    "Your Strikes also count as divine against the dead, anything raised or bound by the Art, and anything bigger than you or of a higher Tier": [tag("divineDead")],
    "Divine Strikes deal +Tier damage and ignore Scale": [tag("divineDeep"), P("ignScale", n=1, on="strike", **iff("higher"))],
    "Once a round, while your Wings show, when a foe at Short or closer hits you, fold a wing in front of you":
        [dict(x="int", on="hit", who="self", k="strike", once="round", do=[dict(e="cut", n="T+shown")], **{"if": ["shown:1", "aWithin:1"]})],
    "Take less damage, equal to your Tier plus the number of stages showing (three at most)": NOTE,
    "Once a round, when a foe hits you or an ally at Close, lower your maximum HP by your Tier to halve the damage":
        [dict(x="int", on="hit", who="any", r=0, k="strike", once="round", burn="T", do=[dict(e="half")])],
    "Once a fight, a Strike in a Wave out to Medium that deals full damage to every foe in it, and pushes each foe it hits one band for each stage showing (three at most)":
        [P("atk", atk={"kind": "strike", "area": "wave", "reach": 2, "full": 1, "push": "shown"})],
    "You know when someone in sight breaks a vow, and you can't be ambushed": NOTE,
    "At the start of each fight, name one foe as an oathbreaker: your first Strike against it each turn gets +1 boon": [tag("breaker")],
    "Push every foe at Close one band for each stage showing (three at most)": [P("foes", r=0, push="shown")],
    "Halve one hit's damage from a hazard or the Art": [tag("hazHalf")],

    # the true form and the burned soul themselves are in play.js (showForm, burnSoul)
    "Once a fight, you can show your Wings without spending an action, and move one band for free as you do, ignoring Withdraw": [tag("featherStep", once="fight")],
    "While your Wings show, your first Strike each turn after you move a band gets +1 to hit and +1 damage for each stage showing (three at most)":
        [P("hit", n=1, on="strike", **iff("shown:1", "movedNow", "firstTurn")), P("edge", n="shown", on="strike", **iff("shown:1", "movedNow", "firstTurn"))],
    "Once your Eyes show, foes can't be Concealed from you": [tag("seeHidden", **iff("shown:2"))],
    "In your Whole Form, they reach Medium": [P("reach", n=2, on="press", **iff("shown:5")), P("reach", n=2, on="strike", **iff("shown:5"))],
    "While your Wings show, your attacks ignore cover": [P("ignCover", n=1, on="attack", **iff("shown:1"))],
    "While your Wings show, your Presses and Strikes reach Short": [P("reach", n=1, on="press", **iff("shown:1")), P("reach", n=1, on="strike", **iff("shown:1"))],
    "While your Wings show, you can't be made Immobile": [P("immune", st=["Immobile"], **iff("shown:1"))],
    "Once your Crown shows, you can't be knocked Prone either": [P("immune", st=["Prone"], **iff("shown:3"))],
    "Each action you spend can show two stages of your true form instead of one": [tag("burstSeams")],
    "When your Soul hits a foe, that foe also loses 1 Guard, as if you'd hit it with a Press": [tag("bothSides")],
    "Once a turn, when your Strike hits, you can lower your maximum HP by your Tier + 1 to deal +3 damage per Tier": [tag("tinder")],
    "Lower your maximum HP by your Tier + 3: every foe within Short takes damage equal to your Tier x 2, ignoring Armor":
        [me("burn", "T+3"), P("foes", r=1, dmg="2T", pierce=1)],
    "Once a fight, when you or an ally at Close would be defeated, lower your maximum HP by three times your Tier":
        [dict(x="int", on="defeat", who="any", r=0, once="fight", burn="3T", do=[dict(e="stay1")])],
    "They're left at 1 HP instead": NOTE,
    "Once a fight, lower your maximum HP by three times your Tier": [me("burn", "3T")],
    # what the flower does while it's open is in play.js (inBloom, zoneEnter, holdBloom)
    "Until your next turn, holy fire fills everything within Short": NOTE,
    "You and allies inside take no damage": [give("zero", 1, "team", 1), me("bloom")],
    "Foes inside, or who enter, take twice your Tier, ignoring Armor": [P("foes", r=1, dmg="2T", pierce=1)],
    "To hold it another round, spend your whole turn and lower your maximum HP by your Tier": NOTE,

    # ---- Pattram Sword Hand, Leisure Kicks
    "Your Strikes ignore the Armor of objects and features": NOTE,
    "When your Strike hits a foe, it also destroys one feature next to it": [P("breakFeat", on="strike", types=["cover", "high", "difficult"])],
    "Your Strikes deal +2 damage to a foe whose Armor you've lowered this fight, or that has none": [P("edge", n=2, on="strike", **iff("tBare"))],
    "Your Strikes deal their damage straight past vigor": [P("pastVig", n=1, on="strike")],
    "Your first Strike against each new foe also deals extra damage equal to your Tier": [P("edge", n="T", on="strike", **iff("tNew", "!first"))],
    "If your Press and Strike both hit the same foe in one turn, the Strike deals +2 damage": [P("dmg", n=2, on="strike", **iff("tPressed"))],
    "Your first Strike each fight deals extra damage equal to your Tier": [P("edge", n="T", on="strike", **iff("first"))],
    "A Strike that costs 2 breaths, and you need both": [A(kind="strike", breaths=2)],
    "It deals extra damage equal to your Tier, and if it hits, the target has no Armor for the rest of the fight": [A(dmg="T", sunderAll=1)],
    "While you're winded, your Strikes still deal +2 damage": [P("edge", n=2, on="strike", **iff("winded"))],
    "While you're winded, your Strikes that are both Unarmed and Bladed deal +2 damage": [P("edge", n=2, on="strike", tag="Unarmed + Bladed", **iff("winded"))],
    "The second gives no Flame": [A(dry2=1)],
    "Press a foe at Close or Short": [A(kind="press", reach=1)],
    "If it's at Short, pull it to Close": [A(pullIn=1)],
    "Once a fight, stop for a drink: gain 2 Contempt": [me("contempt", 2)],
    "They'll want one back": STORY,
    "A foe you've knocked Prone needs an action, not its free move, to stand": [tag("heel")],

    # ---- Head of John
    # A crit on the head, what meeting a blow with it does, and the head's one act a round once its
    # body falls are in play.js: browStops, rang, headsAct. Its extra damage is 2.
    "Strikes with your head get +2 damage": [P("edge", n=2, on="strike", **iff("headMove"))],
    "In any stance, a crit from a Strike you can see coming lands on your brow and deals no damage": [tag("headCrit")],
    "When your body falls, your head doesn't (below)": NOTE,
    "A Strike at Close with your head": [A(kind="strike", close=1)],
    "Headbutt goes through whatever is in the way: it ignores cover, and can destroy one feature at Close, such as a door, a pillar or a temple wall":
        [rider("Headbutt", ignCover=1, breakFeat="cover")],
    "Headbutt pushes the target one band": [rider("Headbutt", push=1)],
    "A Rush doesn't leave you Overextended": [tag("steadyRush")],
    "Skull Charge also knocks Prone a second foe at Close to the target": [rider("Skull Charge", nearSt=["Prone"])],
    # the counter-Strike itself is in play.js: stoneBrow, counterDmg
    "When you win a clash with a foe at Close, your counter-Strike is a Headbutt": [tag("stoneBrow")],
    "A Strike with your head that reaches Long": [A(kind="strike", reach=3)],
    "It doesn't ignore Armor": NOTE,
    "The skin of your head and neck can't be cut, burned or choked: you can't be Dazed": [P("immune", st=["Dazed"])],
    "When your head stops all or part of a Strike from Close, the attacker takes half your Tier in damage (round up)": [tag("scalp")],
    # also in play.js, where the clash is settled
    "When a foe wins a clash against your Strike, its counter-Strike meets your head and deals no damage": [tag("browAnswer")],
    "Point at your head": NOTE,
    "A good blow aims for the head": NOTE,
    "If the Strike's total was 15 or more, you take no damage from it": [tag("flatStuds")],
    "When a Strike with a weapon meets your head and deals no damage, the weapon breaks: that foe's Strikes deal 2 less damage for the rest of the fight":
        [tag("browBreak")],
    "A foe has one weapon to break": NOTE,
    "They always take half": NOTE,
    "At the start of each scene, pick a creature you can see and learn what it wants most": STORY,
    "In a fight, that includes who it means to attack first": NOTE,
    "Blades slide off your open eyes: you can't be Blinded": [P("immune", st=["Blinded"])],
    "At the start of each session, a body you've been sewn onto tells you one thing its owner knew: a language, a trade, a face, the way through a house": STORY,
    "Your meridians are closed to everyone but you": NOTE,
    "You can't be Sealed, Stunned or Pacified": [P("immune", st=["Sealed", "Stunned", "Pacified"])],
    "While you're just a head, you can shout at the end of the round instead": [tag("headShout")],
    "Advice gives an ally within Short +1 boon on its next attack, and an insult gives a foe within Short a curse on its next one": NOTE,
    "While you're just a head, a foe your teeth hit is Immobile": [tag("headBite")],
    "While you're just a head and an ally is at Close, they can throw you: your teeth reach a foe at Short, and you bounce back": [tag("headThrow")],
    "While you're just a head, you can also Strike a foe your teeth can reach at the end of the round": [tag("headGnaw")],
    # the bounces are in play.js (at.bounce)
    "Once a fight, take off your own head and throw it: a Strike with your head at a foe within Medium": [A(kind="strike", reach=2)],
    "If it hits, it bounces to up to two more foes within Short of that one: roll for each, and a hit deals half the damage": [A(bounce=2)],
    "Then you catch it": NOTE,

    # ---- Demon Flips the Cart
    "Thrown objects reach Medium": [P("reach", n=2, on="strike")],
    "While the fire is lit, a foe at Close that misses you takes half your Tier in damage (rounded up)": [P("trig", on="missed", what="hurtSrc", n="hT", **iff("close", "lit"))],
    "While the fire is lit, you can't be Weakened or Poisoned": [P("immune", st=["Weakened", "Poisoned"], **iff("lit"))],
    "When the fire eats you, every foe at Close takes damage equal to your Tier": NOTE,  # burnFuel
    # The furnace: "fireEdge" is the fire's damage. Lighting it, Fuel, meals, what the fire takes, the strength it
    # carries into other Forms are in play.js: setFire, burnFuel, carriedFire.
    "you can light the fire in your flesh, and put it out (below)": [tag("furnace"), trig("fightStart", "ask", ask="fed")],
    "While it's lit, your Unarmed Strikes and thrown objects get +3 damage": [P("edge", n="fireEdge", on="strike", tag=["Unarmed", "Thrown"], **iff("lit"))],
    "While you're burning empty, your Unarmed Strikes and thrown objects deal +3 damage":
        [tag("emptyBelly"), P("dmg", n="emptyBelly", on="strike", tag=["Unarmed", "Thrown"], **iff("noFuel"))],
    "Empty Belly's extra damage is 5, not 3": NOTE,  # gv("emptyBelly") in play.js
    "While you're burning empty, the fire takes half as much HP from you": NOTE,  # fireBite
    "Once on each of your turns, while the fire is lit, burn 1 Fuel: your next Strike this turn deals your Tier in extra damage": [me("bellows", "T")],
    "Flip over whatever a foe at Short or closer is standing on, in or behind": [A(kind="gambit", reach=1)],
    "It's Prone, and its cover is destroyed": [A(st=["Prone"], breakFeat="cover")],
    "When a Strike from Short or further misses you, catch the arrow, bullet or whatever was thrown, and hurl it back":
        [dict(x="int", on="missed", who="self", k="strike", tag="ranged", do=[dict(e="hurlBack")], **iff("solid"))],
    "The attacker takes damage equal to your damage bonus, minus Armor": NOTE,  # "hurlBack" above
    "Once a round, when a foe hits you or an ally at Close, take the hit yourself": [dict(x="int", on="hit", who="any", r=0, once="round", do=[dict(e="redirect"), dict(e="throwSrc")])],
    "If that foe is at Close, you throw it one band": NOTE,  # "throwSrc" above
    "While the fire is lit, steam hides you: attacks against you from Short or further take a curse": [P("curseIn", n=1, **iff("lit", "!aClose"))],
    "While the fire is lit, whatever you throw at a foe beyond Close hits as a Burst": [tag("boulder", **iff("lit"))],
    "While the fire is lit, your Strikes ignore Scale": [P("ignScale", on="strike", **iff("lit"))],
    "When you drop a foe at Close, you prop it in the way until the end of your next turn: you have heavy cover, and other foes must spend an extra action to come to Close to you":
        [trig("drop", "heap", 1, **iff("close"))],
    "While the fire is lit, nothing can push you or knock you Prone": [P("immune", st=["push", "Prone"], **iff("lit"))],
    "If one does, you come back at half HP instead of a quarter": STORY,

    # ---- Flying Snow
    "Areas can't target you unless you're at their centre": [tag("noArea")],
    "You leave no tracks": NOTE,
    "Once a fight, vanish into a flurry of snow: you're Concealed, even with foes at Close, and gain 1 Drift": [me("conceal"), me("drift")],
    "A Press that also gives the target Hatred of you": [dict(x="atk", atk={"kind": "press", "hatred": 1, "hitMove": 1})],
    "Then you can move one band, ignoring Withdraw": NOTE,
    # Drift ("adrift": light, not solid; "crash": this Strike takes your weight back; "drift:3": 3 or
    # more Drift). Earning it, drifting off a miss and the crash itself are in play.js: addDrift, driftMiss, driftFall.
    "you weigh almost nothing": NOTE,
    "You have +1 Defense, but your Strikes deal half damage": [P("def", n=1, **iff("adrift")), P("halfOut", n=1, on="strike", **iff("adrift", "!crash"))],
    "You gather Drift when you move and when attacks miss you, and spend it all on one heavy Strike (below)":
        [tag("drift"), P("dmg", n="drift", on="strike", **iff("crash"))],
    "If you moved on your turn, +1 Defense while you're light, until the start of your next turn": [P("def", n=1, **iff("adrift", "movedNow"))],
    "Once a round, after a hit while you're light, move one band away, halve the damage and gain 1 Drift":
        [dict(x="int", on="hit", who="self", once="round", **iff("adrift"), do=[dict(e="move", n=1), dict(e="half"), dict(e="drift", n=1)])],
    "A Strike with 5 or more Flame behind it gives you 2 Drift when it misses you, not 1": [tag("harder")],
    "When a foe at Close misses you and the blow carries you, it can stumble after you into the band you land in": [tag("dance")],
    "If there's a hazard there, the foe is hurt as if you'd pushed it in": NOTE,
    "Your crash gets +1 boon against a foe that has missed you since your last turn": [P("boon", n=1, on="strike", **iff("crash", "tMissedMe"))],
    "Once a fight, on your turn while you're light, laugh at them all: every foe within Short gains Hatred of you, and you have full Drift": [P("foes", r=1, hatred=1), me("drift", 3)],
    "Your free move covers three bands": [P("freeMove", n=3)],
    "Every attack that misses you can carry you, not only the first each round": [tag("stormRider")],
    "You start each fight with 1 Drift, and on high ground if there is any in the scene": [trig("fightStart", "perch"), trig("fightStart", "drift")],
    "Your crash ignores 2 Armor": [P("pierce", n=2, on="strike", **iff("crash"))],
    "When a Strike you make while light hits, gain 1 Drift": [tag("lightHit")],
    "When a crash that spends 3 or more Drift hits, it also pushes the target one band": [tag("intoGround")],
    "If your crash misses, keep half your Drift, rounded down": [tag("settle")],
    "When your crash hits, you're light again at once": [tag("lightAgain")],
    "You hear anything that moves within Long, so Concealed foes there get no boon against you": [tag("windEar")],
    "On your first turn each fight it covers three, and can give you 3 Drift": [P("freeMove", n=3, **iff("openTurn")), tag("farStart")],
    "Once a fight, it costs no action": [frider("Leap the Field", freeOnce=1)],
    "Descend is made at the target's Guard - 2": [rider("Descend", guardMinus=2)],
    "When you crash on a foe who is really below you, because you're in the air or on high ground, the crash deals extra damage equal to half your Tier (rounded up)":
        [P("dmg", n="hT", on="strike", **iff("crash", "overhead"))],
    "Once a fight, leap at a foe within Short, ignoring Withdraw, gain 2 Drift, then crash on it from high ground":
        [dict(x="atk", atk={"kind": "strike", "weight": 1, "leapIn": 1, "if": ["adrift"]})],

    # ---- Shivering Arrow (Judge, Draw and each stage of Hold are in play.js, HOLD_EDGE)
    "your Bow Strikes reach Long, and you have Judge, Draw and Hold (below)": [P("reach", n=3, on="strike", tag="Bow")],
    "Once a fight, an arrow close enough to brush the lashes: a foe you've judged, at any range your bow reaches, is Blinded":
        [A(kind="gambit", st=["Blinded"], **iff("tJudged"))],
    "Only a hit that deals damage of three times your Tier or more costs you Hold": NOTE,  # play.js, jolted()
    "While you hold a draw, your free move ignores Withdraw, so you can step back from a foe at Close and keep your Hold": [P("freeWithdraw", n=1, **iff("holding"))],
    "From Hold 2, your drawn Strike ignores cover and Armor": NOTE,  # play.js, drawnGives()
    "From Hold 3, they can't be clashed, and no one can use an interrupt against them":
        [P("noInt", n=1, on="strike", **iff("drawn:3")), P("cantClash", n=1, on="strike", **iff("drawn:3"))],
    "Once a fight, when a drawn Strike at Hold 3 or more misses, the arrow turns in the air: roll it again": [P("reroll", n=1, once="fight", **iff("drawn:3"))],
    "Once a fight, when a foe you've judged falls to your arrow, you and every ally get +1 boon on your next attack": NOTE,  # play.js, bowLoosed()
    # whether they deserve it is the GM's to say: play mode takes the archer's word
    "If the foe you've judged deserves to die, your drawn Strikes against it get +1 boon": [P("boon", n=1, on="strike", **iff("drawn", "tJudged"))],
    "You can meditate on one person for a scene, and the GM tells you truly whether they do": STORY,
    "Nobody can make you attack someone you haven't judged": NOTE,
    "Once a fight, when a foe you've judged moves while you're at Hold 2 or more, let go at it: a Strike with your bow":
        [dict(x="int", on="foeMove", who="self", once="fight", do=[dict(e="strike")], **iff("tJudged"))],
    # play mode knows who is Guilty; "anyone else who abuses" is the GM's to say
    "+Tier damage against Guilty foes, and against anyone else who abuses those under their power": [P("dmg", n="T", on="strike", **iff("tGuilty"))],
    "In a rest, purify one arrow speaking a name; it can't miss that creature": [trig("fightStart", "ask", ask="arrow")],
    "When a fight starts, loose an arrow high over one band with no foe in it": [trig("fightStart", "ask", ask="loose")],
    "The first foe to enter that band takes a Strike from you as if you'd wagered its Guard (no Flame spent), with Tyrant's Bane if you know it": NOTE,
    "If no one enters, it falls harmlessly when the fight ends": NOTE,
    "Bands past Extreme don't make them harder to hit with": NOTE,
    "Your arrows bend around cover, even full cover": [P("ignCover", n=1, tag="Bow"), tag("arrowBend")],
    "A Press with the bow at Medium, then move one band": [A(kind="press", reach=2, hitMove=1)],
    "In Drawn Breath, your Strike this turn counts as Hold 2": NOTE,  # play.js, quickN()
    "It can still spend an action to Sprint": NOTE,
    "For when the knight must act now": NOTE,
    "At the start of a fight, no foe can begin Concealed within Medium of you or an ally": [trig("fightStart", "bell")],
    "When a foe attacks you or an ally within Medium of you, your next Bow Strike against it gets +2 damage, until the end of your next turn":
        [P("edge", n=2, on="strike", once="round", **iff("tAtkUs:2"))],
    "Once a fight, a Strike at a foe within Long that has attacked you or an ally since your last turn": [strike(reach=3, **iff("tAtkUs:9"))],
    "You need no judgment and no waiting: it counts as Hold 3, and can't be clashed": [A(asDrawn=3, noClash=1)],

    # ---- Twenty Five Purities Path (the eye itself is play.js, "the eye that can't close")
    "Once a round, when a foe's Strike hits you and takes no HP, you get a clear moment": [tag("gotIn")],
    "Fire, frost, floods and broken ground are only weather: hazards never hurt you, nothing on the ground slows you, and you can't be pushed":
        [tag("nohaz"), P("nodiff", n=1), P("immune", st=["push"])],
    "A wound that takes no more HP than half your Tier (rounded up) doesn't mark you": [tag("eyeCalm")],
    "The eye still hurts you for it": NOTE,
    "If you're unmarked, the first Strike you hit with on your turn counts your Clarity twice": [tag("eyeClean")],
    "While your Clarity is 2 or more, you can't be Weakened or Blinded": [P("immune", st=["Weakened", "Blinded"], **iff("clarity:2"))],
    "After you miss an attack and the eye has hurt you for it, you can raise your Clarity by 1 (max 3)": [tag("eyeHarder")],
    "Each point of Clarity makes your Strikes crit 1 lower: on 19+ at 1, 18+ at 2, 17+ at 3, and so on": [tag("eyeCrit")],
    "When the eye hurts you, the next Strike you hit with deals twice that much extra damage": [tag("eyeSore")],
    "Only the last hurt counts": NOTE,
    "Once a fight, learn a foe's Defense, Guard and Armor": [P("foe", r=9, learn="flaw")],
    "Your first attack against it gets +1 boon": [hexed("foe", 9, "fight", P("boonIn", n=1, uses=1, **iff("@me")))],
    "Only while your Clarity is 2 or more": [A(kind="gambit", **iff("clarity:2"))],
    "The target is Exposed to you alone, until the end of your next turn": [A(kind="gambit", openMine=1)],
    "When a foe's attack makes the eye hurt you, that foe loses the same HP": [tag("eyeGive")],
    "Armor doesn't count": NOTE,
    "When you miss a foe and the eye hurts you for it, that foe loses the same HP too": [tag("eyeMirror")],
    "You see through illusions, disguises and concealment": [tag("seeHidden")],
    "You can't be Pacified, and you're immune to Hatred": [P("immune", st=["Pacified", "Hatred"])],
    "A power that would change your body or mind for good (a curse, a transformation, a rewritten memory) only makes a small change that fits who you are": STORY,
    "You and the GM choose it": STORY,
    "It can't touch what you gave up yourself": STORY,
    "For the rest of the fight, your first attack each round against it gets +1 boon": [P("boon", n=1, on="attack", **iff("by:Strike the Imperfection", "tRound"))],
    "Once a round, when the eye would hurt you, put the pain off until the end of your next turn": [tag("eyeKnown", once="round")],
    "If you hit with a Strike before then, you lose only half as much (rounded down)": NOTE,
    "You can't put off another pain while one is waiting": NOTE,
    "Once a fight, ignore the effect of the Art on you": NOTE,
    "Once a fight, when the eye would hurt you, shut it: you lose no HP, and your Clarity is 0 until your next turn": [tag("eyeShut", once="fight")],
    "When you spend a turn without attacking, you get a clear moment": [trig("turnEnd", "eyeClear", 1, **iff("noAttackNow"))],

    # ---- The Shadow Arts ("fresh:X": nobody in this fight has seen trick X yet, or it's your own
    # clan's; "first" is what a fresh trick with a button of its own adds to it)
    "Walls and ceilings count as high ground and never slow you": [P("nodiff", n=1, **iff("walls")), P("high", n=1, **iff("walls"))],
    "First time: a Strike from a wall or ceiling deals +Tier damage": [P("dmg", n="T", on="strike", **iff("walls", "fresh:Spider Climb"))],
    "First time: even with a foe at Close": NOTE,  # the Hide action
    # a line that starts with a clan's name is for that clan only ("clan:X"); the ones on something with
    # a button (Bat Glide, Fox Whisper, Scorpion Wire) change what the clan does for free, in play.js
    "Spider: after you Strike, you can climb one band away, ignoring Withdraw": [tag("climbOff", **iff("clan:Spider"))],
    "Moth: once a round, when an attack misses you, you can drift one band, ignoring Withdraw": [tag("mothDrift", **iff("clan:Moth"))],
    "Move one band through darkness and become Concealed": [me("move", "leap"), me("conceal")],
    "Bat: the Strike after your free glide deals your whole Tier in extra damage, not half": NOTE,
    # (and what a trick with a button gives your own clan all the time is in clanSetup() there too)
    "Fox: your free voice does this too, so it costs no action": NOTE,
    "The first time each foe hears Fox Whisper in a fight, you can also move it one band towards the voice": NOTE,
    "Scorpion: the first time your clan's traps catch each foe, they deal your whole Tier, not half": NOTE,
    "Once a round, when an attack misses you, you become Concealed": [trig("missed", "conceal", once="round", **iff("!concealed"))],
    "First time: your next Strike this turn deals +Tier damage": [P("first", add=[me("nextHit", "T")])],
    "Once a fight, mimic a voice: a foe within Medium who hears it acts against its own ally (clash of wills to resist)": [P("foe", r=2, contest=1, turncoat=1)],
    "First time: it also loses 2 Flame": [trig("strikeHit", "drain", 2, **iff("tFlame", "fresh:Coated Edge"))],
    "Spit venom at a foe within Short: it's Poisoned": [P("foe", r=1, st=["Poisoned"])],
    "First time: it's also Blinded, but never the same foe twice in a fight": [P("first", on="foe", stFirst=["Blinded"])],
    "A Strike against a Poisoned foe that deals double damage and uses up the poison":
        [P("atk", atk={"kind": "strike", "if": ["tSt:Poisoned"], "mult": 2, "useUp": "Poisoned"})],
    "That Strike doesn't poison the foe again": NOTE,
    "A Poisoned target is Dazed": [P("atk", atk={"kind": "gambit", "st": ["Dazed"], "if": ["tSt:Poisoned"]})],
    "First time: it's Stunned instead, but never the same foe twice in a fight": [P("first", atk={"stOnce": "Stunned"})],
    "Hold weapons in teeth and toes; +1 damage with a light weapon": [P("edge", n=1, on="strike", **iff("light"))],
    "First time: nobody saw that knife, so your Strike can't be clashed": [P("cantClash", n=1, on="strike", **iff("fresh:Centipede Grip"))],
    "At the start of a fight, name an ally": [trig("fightStart", "ask", ask="partner")],
    "While you're both at Close to the same foe, you each get +1 Defense": [P("def", n=1, **iff("mateClose"))],
    "If you're alone, name a foe as your prey instead, and get this against it": [tag("prey")],
    "Once a round, when a Strike against you is over, hit or miss, move one band, ignoring Withdraw":
        [dict(x="int", on="attacked", who="self", k="strike", once="round", do=[dict(e="after", what="move")])],
    "First time: your attack on that foe gets +1 boon": [P("boon", n=1, on="attack", **iff("mateAt", "fresh:Wolf's Partner"))],
    "You make no sound, and foes don't notice you until you attack": [trig("fightStart", "conceal")],
    "First time: your Press from concealment doesn't end it": [P("stay", n=1, on="press", **iff("concealed", "fresh:Panther Silence"))],
    "You walk on water, take no damage from falls, and difficult features never slow you": [P("nodiff", n=1), tag("noFall")],
    "First time: a Strike on a turn you've moved gets +1 boon": [P("boon", n=1, on="strike", **iff("movedNow", "fresh:Moth Step"))],
    "First time: your attack against it gets +1 boon": [P("boon", n=1, on="attack", **iff("tMarked", "fresh:Wasp's Brand"))],
    "A foe within Medium hears a voice it knows: it takes a curse on its next attack": [P("foe", r=2, curse=1)],
    "First time: it also looks round, and is Exposed, but never the same foe twice in a fight": [P("first", on="foe", stFirst=["Exposed"])],
    "First time: it also takes damage equal to your damage bonus": [P("first", on="trapFx", set={"dmg": "E"})],
    "Once a fight on each foe, descending onto it from high ground or a wall makes your Strike ignore Guard":
        [P("ignGuard", n=1, on="strike", **iff("fromHigh", "foeNew:Moth Step"))],
    "Once a fight, see through your Marked foe's eyes until your next turn and move its body one band (clash of wills to resist)":
        [P("foe", r=4, contest=1, puppet=1, noHit=1, need=["Marked"])],
    "Until then its attacks can't hit you either": NOTE,  # noHit
    "You can have two foes Marked at once, and when one drops, Mark another":
        [tag("twoMarks"), trig("drop", "markFoe", **iff("tMarked"))],
    # the clans' secrets (the rest are written out in play.js: ability_fx.py, CODED)
    "Once a fight, a foe within Short weighs nothing until the end of its next turn: its Strikes deal half damage and it can't use its free move":
        [hexed("foe", 1, "next", P("halfOut", n=1, on="strike"), tag("noFree"))],
    "Once a fight, name a foe within Medium": [P("foe", r=2, dmg="2T", st=["Poisoned"])],
    "You poisoned it hours ago: it takes damage equal to your Tier x 2 and is Poisoned": NOTE,
    "Once a fight, choose a band within Medium": NOTE,
    "It was trapped all along: each foe there takes damage equal to your Tier x 2 and is Immobile until it spends an action":
        [P("foes", at="t", rng=2, r=0, dmg="2T", st=["Immobile"], hold=1)],
    "Once a fight, when a foe within Medium Strikes, shout stop in its master's voice": NOTE,
    "The Strike is lost, whoever it was aimed at":
        [dict(x="int", on="attacked", who="any", r=9, k="strike", once="fight", do=[dict(e="cancel", lose=1)], **iff("aWithin:2"))],
    "Once a fight, one Strike at every foe at Close": [strike(area="close", close=1, full=1)],
    "The whole wager counts against each of them": NOTE,
    "Once a fight, when a Strike hits you, it has hit an empty skin": NOTE,
    "You take no damage, move one band and are Concealed":
        [dict(x="int", on="hit", who="self", k="strike", once="fight", do=[dict(e="zero"), dict(e="move", n=1), dict(e="conceal")])],
    "Once a fight, when a melee Strike hits you, it does no damage, and the attacker is Disarmed":
        [dict(x="int", on="hit", who="self", k="strike", tag="melee", once="fight", do=[dict(e="zero"), dict(e="disarm")])],
    "Once a fight, when a foe comes to Close, you were on the ceiling all along: Strike it at once, as if from concealment":
        [dict(x="int", on="foeMove", who="self", tag="toward", once="fight", hid=1, do=[dict(e="strike")], **iff("aWithin:0"))],

    # ---- Sword Souls ("voice": your weapons still hear you, play.js gcond)
    "your Strikes and Presses reach Short, because your weapon flies out, cuts and returns to your hand":
        [P("reach", n=1, on="strike", **iff("voice")), P("reach", n=1, on="press", **iff("voice"))],
    "At the end of your turn, one foe at Short or closer takes 1 orbit damage":
        [trig("turnEnd", "orbit", 1, **iff("voice"))],
    "You command it out loud, with a word or a whistle, so this Form does nothing while you're Sealed": NOTE,
    "The first time you deal orbit damage each fight, one foe takes extra damage equal to half your Tier (rounded up)": [tag("orbitFirst", once="fight")],
    "Your weapon comes when you call: you can't be Disarmed": [P("immune", st=["Disarmed"])],
    "You need no word and no gesture: being Sealed never stops your weapons": [tag("willAlone")],
    "In Answering Blade, your Strikes and Presses reach Medium":
        [P("reach", n=2, on="strike", **iff("form:Answering Blade")), P("reach", n=2, on="press", **iff("form:Answering Blade"))],
    "A second Form: you stand on your weapon and fly": [P("flies", n=1, **iff("form:Ride the Blade", "voice"))],
    "Your free move covers two bands and ignores Withdraw, and difficult features never slow you":
        [P("freeMove", n=2, **iff("voice")), P("freeWithdraw", n=1, **iff("voice")), P("nodiff", n=1, **iff("voice"))],
    "While you're flying, +1 Defense": [P("def", n=1, **iff("voice"))],
    "Your weapon is under your feet, so you fight with what's in your hands: no extra reach and no orbit damage": NOTE,
    "You command it the same way, so being Sealed grounds you": NOTE,
    "You always count as having high ground": [P("high", n=1, **iff("form:Ride the Blade", "voice"))],
    "Many weapons circle you now, not one": NOTE,
    "Orbit damage hits every foe at Close, and one foe at Short": [tag("orbitMany")],
    "Your orbit damage is 2, not 1": [tag("orbitTwo")],
    "In Answering Blade, Strikes from foes at Close deal 2 less damage to you": [P("dr", n=2, **iff("form:Answering Blade", "voice", "close"))],
    "Once a turn, when you drop a foe, your blade flies on: another foe at Short or closer takes damage equal to your Tier, minus Armor":
        [trig("drop", "poem", "T", once="turn")],
    "When your orbit damage hurts a mob, it cuts down one more body": [tag("orbitReap")],
    "Jagganoth's own secret: it needs his oath or his blade": STORY,
    "Your weapon bats missiles out of the air: +1 Defense against attacks from Short or further": [P("def", n=1, **iff("far"))],
    "If the Strike you ward off came from Close, the attacker takes damage equal to your Tier":
        [irider("Spinning Ward", do=[dict(e="hurtSrc", n="T", close=1)])],
    "The attacker is also Disarmed": [irider("Turn All Edges", do=[dict(e="disarm")])],
    "It may push each foe it hits one band": [A(push=1)],  # Cleave the Mountain
    "Your orbit damage gets +1 against a bloodied foe": [tag("orbitBlood")],
    "When your orbit damage drops a foe, regain HP equal to your Tier": [tag("orbitDrink")],
    "A Strike that may push the target up to two bands; into a hazard it also takes damage equal to your damage bonus": [strike(push=2, crash="E", crashHaz=1)],
    "If the target blocks or clashes this Strike, it takes damage equal to your Tier anyway": [A(clashHurt="T")],

    # ---- Medicine Palm
    "You know every ally's HP and statuses at a glance, and once a fight a foe's too": NOTE,
    "If you know Flesh (Words of the Art), Re-align and your Knit spell also clear one status":
        [frider("Re-align", on="give:hp", also="clear", **iff("artWord:Flesh")), frider("Knit", on="give:hp", also="clear", **iff("artWord:Flesh"))],
    "Your gambits cost 1 less against a foe you hit with a Press this turn": [cost("gambits", less=1, min=1, **iff("tPressed"))],
    "You and allies recover one Wound each week of travel, and allies you treat between fights regain 2 extra HP each": STORY,
    # Healing Press, the oath and Mercy are play.js's own ("palm" there)
    "You can press your own points instead, and regain vigor equal to your Tier": NOTE,
    "Like any Press, it gives you 2 Flame": NOTE,
    "You or an ally at Close clears one status": [give("clear", 1, "ally", 0, me=1)],
    "On yourself, it gives half as much": [frider("Re-align", on="give:hp", set={"me": 1})],
    "An ally at Close regains HP equal to your Tier x 3": [give("hp", "3T", "ally", 0)],
    "Set the Bone clears every status": [frider("Set the Bone", on="give:clear", set={"all": 1})],
    "When you use Healing Press, your other hand Presses a foe at Close with the same action": [tag("twoHands")],
    "You gain the 2 Flame only once": NOTE,
    "You and every ally within Short regain vigor equal to your Tier": [give("vig", "T", "team", 1)],
    "Only one Last Press works in a fight, however many doctors are in it": NOTE,
    "The first time you use it on each foe, you can leave it Dazed instead": NOTE,  # play.js, palmKnee()
    "It also hits foes at Short to you, for half damage": [rider("Scatter the Field", areaR=1)],
    "A Press that gives no Flame and leaves the target Immobile": [A(kind="press", dry=1, knee=1, st=["Immobile"])],
    "A Press that gives no Flame": [A(kind="press", dry=1)],
    "Press and break an improvised weapon": [A(kind="press")],
    "The first time you do this to each foe in a fight, it's Dazed": [A(stFirst=["Dazed"])],
    "Statuses you give with this style last at least until the end of your next turn": [tag("longAche")],
    "A foe with three different statuses you gave it with this style falls asleep: it's out of the fight, unhurt": [tag("threePoints")],
    "A Legend, or a foe of a higher Tier than you, is Stunned instead, once a fight": NOTE,
    "Mobs don't fall asleep": NOTE,
    "A bloodied foe of your Tier or lower drops into a deathlike sleep: it's out of the fight, and wakes unharmed":
        [A(kind="gambit", sleep=1, **iff("tBloodied"))],
    "A bloodied Legend, or a bloodied foe of a higher Tier, is Stunned instead, once a fight": NOTE,
    "The target takes damage equal to your Tier + 2, ignoring Armor": [A(dmg="T+2")],
    "The target drops its weapon and can't use one for the rest of the fight: it's Disarmed, and no action gets the weapon back": [A(kind="gambit", cripple=1)],
    "A foe that fights without a weapon is Weakened until the end of its next turn instead": NOTE,
    "The target also can't regain HP or vigor for the rest of the fight": [rider("Blood Runs Backward", noHeal=1)],
    "Once you've used a Forbidden Point in a fight, your Strikes deal 3 more damage until it ends": [P("edge", n=3, on="strike", **iff("forbade"))],
    "Cripple the Arm also leaves the target Immobile until it spends an action to stand on the leg": [rider("Cripple the Arm", st=["Immobile"], actSt=["Immobile"])],
    "Once a fight against each foe: it takes damage equal to your Tier x 3, ignoring Armor, and is Stunned":
        [A(kind="gambit", dmg="3T", st=["Stunned"], eachFoe=1, stopHeart=1)],
    "A bloodied foe of your Tier or lower dies, unless it's a Legend": NOTE,

    # ---- Diamond Soul
    "Gem Skin gives you 1 more Armor": [P("armor", n=1, **iff("form:Gem Skin"))],  # Hardness and Adamant, and gemArmor() in play.js for a lent skin
    "In Gem Skin, a Press against one foe at Close": [A(kind="press", close=1, shoulder=1)],
    "The first time you use it on each foe in a fight, that foe also takes damage equal to your Armor, minus its own": NOTE,  # "shoulder"
    "In Gem Skin, your Armor can't be ignored or lowered": [tag("adamant", **iff("form:Gem Skin"))],
    "While in Gem Skin, you can't be Dazed or Pacified": [P("immune", st=["Dazed", "Pacified"], **iff("form:Gem Skin"))],
    "You have +1 HP per Tier": NOTE,  # in the creator's numbers
    "Once a session, learn one true thing from the Worldstone (GM's answer)": STORY,
    "While you're in Gem Skin, you and allies at Close can't be pushed or knocked Prone":
        [P("immune", st=["push", "Prone"], **iff("form:Gem Skin")), P("immune", st=["push", "Prone"], aura=0, **iff("form:Gem Skin"))],
    "Once a fight, when a foe clashes your Blunt Strike, you win the clash, and the Flame it bid is added to your damage": [tag("openPalm", once="fight")],  # clashOut() in play.js
    "If it hits, the target is then Vulnerable until the end of its next turn": [A(st=["Vulnerable"])],
    # letting go: slipSkin() in play.js
    "When you let the skin go, your next Strike this turn deals +1 damage for each round in a row you've had it on, up to +3": [tag("patience")],
    "On a turn you let the skin go, your free move ignores Withdraw": [P("freeWithdraw", n=1, **iff("letGo"))],
    "When you let the skin go, it flies off in splinters: every foe at Close takes damage equal to your Tier, minus its Armor": [tag("shed")],
    "Once a fight, in Gem Skin, hurl all your hardness at a foe within Short: it takes damage equal to twice your Armor, minus its own": [P("foe", r=1, dmg="2armor")],
    "This lets the skin go, and you can't turn it back on until your next turn": [me("letgo")],
    "In Gem Skin, a foe at Close to you must pay 2 Flame to Withdraw": [tag("toll", **iff("form:Gem Skin"))],
    "You and allies at Close get +1 Armor while you're in Gem Skin": [P("armor", n=1, **iff("form:Gem Skin")), P("aura", what="armor", n=1, r=0, **iff("form:Gem Skin"))],
    "Once a turn, in Gem Skin, clear one status from yourself or from a willing ally at Close": [me("steady")],
    "If it was an ally's, you have it instead, unless you can't be given it": NOTE,
    "You start a fight with it on": NOTE,
    "In Gem Skin, when a Strike hits you, your Armor counts twice against it":
        [P("int", on="hit", k="strike", who="self", do=[dict(e="skin")], **iff("form:Gem Skin"))],
    "You can also use Thrown Skin when a Strike hits an ally at Close": [irider("Thrown Skin", set={"who": "any", "r": 0})],
    "They use your Armor against it instead of theirs": NOTE,
    "In Gem Skin, when sorcery would touch you or an ally at Close, it breaks on your hardness and does nothing to that person":
        [P("int", on="hit", who="any", r=0, tierCost=1, do=[dict(e="miss")], **iff("form:Gem Skin", "sorcery"))],
    "It costs 1 more Flame for each Tier its maker is above you": NOTE,
    "In Gem Skin, sorcery aimed at you takes a curse": [P("curseIn", n=1, **iff("form:Gem Skin", "sorcery"))],
    "Turn the Word and Your Skin for Theirs reach allies within Short": [irider("Thrown Skin", set={"r": 1}), irider("Turn the Word", set={"r": 1})],
    "When sorcery covers an area, one Turn the Word protects you and every ally in its reach": [tag("wideWall")],
    "Once a fight, in Gem Skin, gain vigor equal to your Armor": [me("layer")],
    "In Gem Skin, a foe that hits you with a Strike from Close takes damage equal to your Armor, minus its own": [tag("splint", **iff("form:Gem Skin"))],
    "Once a fight, in Gem Skin, when a Strike made with a weapon hits you, the weapon chips and the foe is Disarmed":
        [P("int", on="hit", k="strike", who="self", once="fight", do=[dict(e="chip")], **iff("form:Gem Skin"))],
    "In Gem Skin, once a fight: until the start of your next turn, sorcery does nothing to you or to allies within Short": [me("ward")],
    "Once a turn, in Gem Skin, give a willing ally at Close a gem skin of their own": [give("skin", 1, "ally", 0)],
    "It lasts until the fight ends, you fall, or you lend it to someone else": NOTE,
    "Lend the Skin reaches allies within Short": [tag("lendFar")],
    "Whoever wears your skin can't be Dazed or Pacified": NOTE,  # gimmune() in play.js
    "In Gem Skin, once a fight: every willing ally within Short wears your skin until the start of your next turn": [me("onestone")],
    "Until then, whoever hits you or one of them with a Strike takes damage equal to your Tier": NOTE,

    # ---- Pilgrim Fist
    # a medium weapon: +1 damage, without a light one's +1 to hit
    "Without a shield, you also get +1 Defense, as if you held one": [P("def", n=1, **iff("form:Road Stance", "staff", "noShield"))],
    "Your staff or bare hands count as a medium weapon while you're in Road Stance":
        [P("edge", n=1, on="strike", **iff("form:Road Stance", "staff", "light")),
         P("hit", n=-1, on="attack", **iff("form:Road Stance", "staff", "light"))],
    "Travel never tires you": STORY,
    "Heal on the Road also heals each ally who fought beside you, for half as much": STORY,
    "At a long rest, you clear one more Wound": STORY,
    "In any town, a friend of the order gives you a bed and a meal": STORY,
    "Once a session, one gives you a rumour about a place or foe you'll face": STORY,
    "Once a story, one lends you a weapon, a guide or a hiding place": STORY,
    "You start each fight with 2 Miles": [trig("fightStart", "miles", 2)],
    "At the start of a fight, you and each ally at Close can move one band": [trig("fightStart", "steps")],
    "Once a round, when an ally at Close clashes or is clashed, add up to your Tier in Flame from your own pool to their total": [tag("shareWager", once="round")],
    "It doesn't use your interrupt": NOTE,
    "Allies who hear Marching Song get +1 to hit with ranged attacks until your next turn":
        [frider("Marching Song", add=[buff("allies", "same", "next", P("hit", n=1, on="attack", **iff("far")))])],
    # Miles and Lessons ("lesson": you know that foe's Lesson; "beat": you've earned a Mile since your
    # last turn began). Earning, softening and Get Back Up are in play.js: roadMile, roadSoften.
    "moving a band on your own turn earns you a Mile, and you can hold up to 5": [tag("miles")],
    "When a hit damages you, you can spend Miles to take 1 less damage for each": NOTE,
    "When a foe's Strike hits you, you learn its Lesson: you get +1 Defense against that foe": [tag("lessons"), P("def", n=1, **iff("lesson"))],
    "When your Strike hits, you can spend up to 2 Miles to deal +1 damage for each": [tag("roadBlow")],
    "Spend 2 Miles: regain vigor equal to your Tier x 2": [me("vig", "2T")],
    "At the start of your turn, you can spend 1 Mile to clear one status": [trig("turn", "clear", miles=1)],
    "You can put as many Miles as you like behind a blow, and each one deals +3 damage instead of +1": [tag("roadAll")],
    "If a hit would defeat you and you hold at least 4 Miles, you lose them all and stay up with HP equal to twice your Tier, Prone": [tag("getUp")],
    "Spend 1 Mile: allies within Short can each move one band, ignoring Withdraw, and get +2 Defense until your next turn":
        [give("step", 1, "allies", 1), give("def", 2, "allies", 1, till="next")],
    "You hear it too, for +1 Defense": [give("def", 1, "self", 0, till="next")],
    "The next hit on each ally who heard Marching Song deals less damage: half your Tier (rounded up) + 1":
        [frider("Marching Song", add=[give("hymn", "hT", "allies", "same", plus=1)])],
    "For you, it's half your Tier (rounded up)": [frider("Marching Song", add=[give("hymn", "hT", "self", 0)])],
    "Lasts until your next turn": NOTE,
    "On a turn when you earn a Mile, you keep the beat: allies at Close get +1 to hit until your next turn, and you get +1 to hit with your Press this turn":
        [tag("beat"), P("aura", what="hit", n=1, r=0, song="Steady Beat", **iff("beat")), P("hit", n=1, on="press", **iff("beatNow"))],
    "While you keep the beat and hold 2 or more Miles, you and allies at Close get +1 Defense":
        [P("def", n=1, **iff("beat:2")), P("aura", what="def", n=1, r=0, song="Drum in the Chest", **iff("beat:2"))],
    "Once a round, when you or an ally at Close drops a foe, you gain 1 Mile and whoever dropped it can move one band":
        [trig("drop", "win"), trig("allyDrop", "win", **iff("aClose"))],
    "Once a fight for the whole party, spend 5 Miles: a defeated ally within Short gets up as if Rescued, at no Flame cost": [give("rescue", 0, "ally", 1)],
    "Spend 2 Miles: an ally within Short takes an extra action now": [give("act", 1, "ally", 1)],
    "The first time each foe's Strike hits you in a fight, gain 2 Miles once the damage is done": [trig("taught", "miles", 2)],
    "At the start of a fight, name one foe: you already know its Lesson": [trig("fightStart", "nameFoe", 1)],
    "A Lesson covers every foe of the same kind": [tag("lessonKind")],
    "When a foe whose Lesson you know moves away from you, move one band with it":
        [dict(x="int", on="foeLeaves", who="self", do=[dict(e="with")], **iff("lesson"))],
    "When a foe whose Lesson you know would hit you with a Strike, spend 3 Miles: it misses, and you move one band, ignoring Withdraw":
        [dict(x="int", on="hit", who="self", k="strike", miles=3, do=[dict(e="miss"), dict(e="move", n=1)], **iff("lesson"))],
    "When you Strike a foe whose Lesson you know, you can spend 3 Miles to ignore its Armor": [tag("silentMonk")],
    "Once a fight against each foe that has hit you with a Strike, use its own move on it": [A(kind="strike", eachFoe=1, seen=1)],
    "If you hit, choose one: deal extra damage equal to your Tier x 2, or give it the status its last hit gave you": NOTE,  # roadSeen
    "When a foe's Strike hits an ally at Close to you, you learn its Lesson too": [tag("ringside")],
    "Allies at Close to you also get the Defense your Lessons give you": [P("aura", what="def", n=1, r=0, song="Caravan Guard", **iff("lesson"))],
    "Your attacks ignore Scale against a foe whose Lesson you know": [P("ignScale", n=1, on="attack", **iff("lesson"))],

    # ---- Rider of the Endless Path ("speed:2": 2 or more Speed, "rode2": ridden two bands this turn). Earning
    # and losing Speed, the mount's HP and being thrown are in play.js: rideBand, mountHurt, throwRider. Every record
    # of this tree needs the rider mounted (play.js, genSetup), except the ones whose text says "Works on foot".
    "each band you ride on your own turn after the first gives you 1 Speed, and you can hold up to 3": [tag("rides"), trig("fightStart", "ask", ask="mount")],
    "Your Strikes deal +1 damage for each Speed": [P("dmg", n="speed", on="strike")],
    "After you Strike, hit or miss, your Speed drops to 0": NOTE,
    "Works on foot": NOTE,
    "Your Strikes get +1 to hit for each Speed you have": [P("hit", n="speed", on="strike")],
    "A Rush doesn't leave you Overextended": [tag("steadyRush")],
    "Your mount hits the target: push it one band": [A(kind="gambit", ram=1)],  # play.js, ramInto
    "If a wall or another creature stops it, it crashes: it and one creature it hits each take damage equal to your Tier + your Speed, less Armor": NOTE,
    "Ram also pushes a second foe at Close to you, and that one can crash too": [rider("Ram", ramTwo=1)],
    # the kinds of mount: "ride:beast" and so on
    "When you Strike with 2 or more Speed, your mount joins in": NOTE,
    "Machine: if you hit, it ploughs into another foe at Close for 2 damage + your Speed, less Armor": [tag("plough", **iff("ride:machine"))],
    # what a clan's own trick, or a bought upgrade, does: play.js goes by its name
    "A push ends it until your next turn": NOTE,
    "Toad: the first foe to hit you from Close each round takes damage equal to your Tier, less its Armor": NOTE,
    "Viper: the first Strike each round by a foe you've Poisoned takes a curse": [tag("secondVenom", **iff("clan:Viper"))],
    "Fox: your free voice does all this too, so it costs no action": NOTE,
    "Your drawn Strike gets +1 to hit for each Hold after the first (max +2)": NOTE,
    "Beast: your Strike deals 1 more damage":
        [P("dmg", n=1, on="strike", **iff("ride:beast", "speed:2"))],
    "Shade: the target can't clash or use an interrupt against the Strike":
        [P("noInt", n=1, on="strike", **iff("ride:shade", "speed:2")), P("cantClash", n=1, on="strike", **iff("ride:shade", "speed:2"))],
    "Your mount answers the blow in its own way": [tag("temper")],  # play.js, gIntHit ("mount")
    "Machine: it takes 4 of the damage instead of 2": NOTE,
    "Beast: if the attacker is at Close, it takes damage equal to half your Tier (rounded up) + 1, less Armor": NOTE,
    "Shade: the blow goes through it, so your mount loses no HP": NOTE,
    "Once a fight, when a foe's attack wrecks your mount, that foe takes damage equal to your Tier x 2, less Armor": [tag("lastBlow", once="fight")],
    "Once a fight, your free Sprint in the saddle does more": [tag("ownRoad", once="fight")],  # play.js, ownRoad
    "Machine: it covers three bands": NOTE,
    "Beast: it ends in a leap, and one foe at Close where you land is Prone": NOTE,
    "Shade: you're Concealed when it ends": NOTE,
    "Your Speed drops to 0": NOTE,
    "When you spend an action to Sprint, gain 1 more Speed": [tag("fullTilt")],
    "When your Strike misses, you keep your Speed": [tag("noBrakes")],
    "Strike in a Sweep": [A(kind="strike", area="sweep")],
    "Each foe you hit takes half damage and is Prone": [A(st=["Prone"])],
    "After your Strike, you can ride one band, ignoring Withdraw": [tag("wheel")],
    "It gives you 1 Speed": NOTE,
    "Your Strikes ignore 1 Armor for each Speed you have": [P("pierce", n="speed", on="strike")],
    "When a Strike hits you, your mount takes 2 of the damage for you": [dict(x="int", on="hit", who="self", k="strike", do=[dict(e="mount", n=2)])],
    "Its Armor doesn't help": NOTE,
    "Your mount also has extra HP equal to your Tier": NOTE,  # play.js, mountKind()
    "If it was wrecked, it's back at half HP after the fight": NOTE,
    "Your mount comes to you from anywhere in the scene when you whistle, and getting on doesn't take your free move": [tag("whistle")],
    "Your mount regains HP equal to your Tier x 2": [me("mount", "2T")],
    "When you're thrown or your mount goes down, you take no damage and you aren't Prone": [tag("rollWreck")],
    "Once a fight, when a hit would defeat you and your mount has more than half its HP, you can spend all your Flame, at least 3": [tag("nothingKills", once="fight")],
    "Your mount is wrecked instead and you're Prone at 1 HP": NOTE,
    "When you ride on your turn, one ally at Close can come with you": [tag("roomForOne")],
    "Difficult ground doesn't slow you": [P("nodiff", n=1)],
    "You can ride over water, ice and rubble": NOTE,
    "Travel costs you and your companions nothing, and you arrive in half the time": STORY,
    "You can ride up walls and across ceilings": STORY,
    "Once a fight, one of your Strikes gets the boon for high ground": [P("boon", n=1, on="strike", once="fight")],
    "On a turn you've ridden two or more bands, you and allies on foot at Close to you get +1 Defense until your next turn":
        [tag("slipstream"), P("def", n=1, **iff("slip")), P("aura", what="def", n=1, r=0, **iff("slip", "!mounted"))],
    "Ride one band, ignoring Withdraw, and carry somebody at Close to you along": [me("snatch")],  # play.js, snatch
    "An ally also clears one status": NOTE,
    "A foe has to be hit first, with a roll against its Defense: it takes damage equal to your Tier, less Armor, and is dragged with you": NOTE,
    "On a miss, you ride on without it": NOTE,
    "Your +1 Defense in the saddle counts against every attack, not only foes on foot at Close": [tag("tooFast")],
    "Foes can't use interrupts against you on a turn you've ridden two or more bands": [P("noInt", n=1, on="attack", **iff("rode2"))],
    "Your free move can cover two bands": [P("freeMove", n=2)],

    # ---- Murderous Blade ("iron": the weapon can drink, "blade:2": Hunger 2 or more; play.js gcond)
    "your weapon has a Hunger from 0 to 3, starting each fight at 0, and your Strikes get +2 damage for each point of it":
        [tag("drinks", **iff("iron")), P("edge", n="blade", on="strike", **iff("iron"))],
    "At the end of your turn, Hunger rises by 1 if you didn't drop a foe this turn": NOTE,
    "Then, if Hunger is 3, the weapon takes a drink from you or from an ally at Close (you choose which)": NOTE,
    "When you drop a foe, Hunger falls to 0 and you regain HP equal to your Tier":
        [trig("drop", "sate", **iff("iron")), trig("drop", "hp", "T", **iff("iron"))],
    "Once a fight, when you drop a foe while bloodied, regain all your HP": [trig("drop", "hp", "full", once="fight", **iff("bloodied"))],
    "You start each fight at Hunger 2": [trig("fightStart", "starve", 2, **iff("iron"))],
    "A Strike that deals +2 damage for each point of Hunger, on top of what Drinking Edge gives": [A(kind="strike", dmg="2blade", unleash=1)],
    "Hit or miss, Hunger then falls to 0": NOTE,
    "The weapon drinks from you now, and you gain that much Flame": [me("feed")],
    "It doesn't drink again this turn": NOTE,
    "Once a fight, when the weapon would drink from you or an ally, it drinks from a foe at Close instead": [tag("drinkFoe", once="fight")],
    "A foe you've slain since your last long rest counts as feeding the weapon": STORY,
    "When the weapon drinks from an ally, you regain that much HP": [tag("friendFood")],
    "Once a fight, when your Strike hits, give the weapon up to three drinks of your own blood": [tag("gulp", once="fight")],  # openVeins
    "The Strike deals twice that much extra damage": NOTE,
    "You can't be Disarmed of your bonded weapon": [P("immune", st=["Disarmed"], **iff("iron"))],
    "When you drop a foe, Hunger falls to 1, not to 0": [tag("stillHungry")],
    "Hunger can rise to 5": [tag("letStarve")],
    "From 3 up, the weapon still takes only one drink a turn": NOTE,
    "While Hunger is 3 or more, when a foe comes to Close to you, the weapon cuts it: it takes damage equal to your damage bonus, minus Armor":
        [dict(x="int", on="foeMove", who="self", tag="toward", do=[dict(e="bladeCut")], **iff("aWithin:0", "blade:3"))],
    "You can follow the trail of anyone you've cut, across any distance, for a day": STORY,
    "Once a round, spend HP instead of Flame for a Strike or a gambit (2 HP per Flame)": [tag("bloodPrice")],  # "Pay in blood"
    "The first time your Strike hits each foe, regain HP equal to a drink": [trig("strikeHit", "hp", "T+1", taste=1)],
    "The blade drinks as it cuts: when your Strike deals damage, regain vigor equal to a drink": [trig("strikeDmg", "vig", "T+1", each=1)],
    # Drinking Edge heals the first Tier's worth
    "When you drop a foe, regain HP equal to twice your Tier, not your Tier": [trig("drop", "hp", "T", **iff("iron"))],
    "The blade drinks the target's fire: it loses Flame equal to a drink, and you gain what it lost": [A(kind="gambit", sip="T+1")],
    "A Strike that also takes a drink from the target: on a hit it loses that much HP, whatever its Armor or vigor, and you regain it":
        [A(kind="strike", deep="T+1")],
    "Healing from this tree above your max HP becomes vigor": [tag("hoard")],
    "Every time a foe's death feeds you while you're bloodied, regain all your HP": [trig("drop", "hp", "full", **iff("bloodied", "iron")), tag("soulAny")],
    "Your Strikes get +3 damage for each point of Hunger, not +2": [tag("frenzy")],
    "The Strike that first leaves a foe bloodied also leaves it Bleeding": [trig("strikeBloodied", "stSrc", ["Bleeding"], foeOnce=1)],
    "Once a turn, when your Strike drops a foe, Strike another foe in reach at once": [tag("neverSated")],
    "This second Strike ignores Guard, costs no Flame, and wagers half of what the first one did, rounded up": NOTE,
    "Hunger doesn't fall until the second Strike is over": NOTE,
    "Once a fight, when you become bloodied, Hunger rises to 3": [trig("bloodied", "bargain", once="fight", **iff("iron"))],
    "The next time the weapon would drink from you or an ally at the end of your turn, it doesn't": NOTE,
    "Blood Price costs 1 HP per Flame while you're above half HP": [tag("bloodCheap")],
    "You can pay for a clash with Blood Price too": [tag("bloodClash")],

    # ---- Howl of the Cursed. The change, the Hide and being savage are in play.js
    # (beastChange, savage, claws). compile_all adds the "beast" condition to this tree's
    # passives and actives ("hideUp": the Hide has HP left).
    "once a fight, you can spend your free move to change into your beast": [tag("cursed")],
    "The beast has a Hide with 3 HP per Tier, which takes damage before your own HP does, and its Strikes get +1 damage":
        [P("edge", n="beastEdge", on="strike", **iff("beast"))],
    "When you drop a foe as the beast, the Hide regains HP equal to your Tier": [trig("drop", "hide", "T", **iff("beast"))],
    # a medium weapon: +1 damage, without a light one's +1 to hit
    "Your bare hands are claws: they count as a medium weapon, and they're Bladed as well as Unarmed":
        [P("edge", n=1, on="strike", **iff("claws", "light")), P("hit", n=-1, on="attack", **iff("claws", "light"))],
    "The Hide has 1 more HP per Tier, plus 1": [tag("pelt")],
    "Once a round, when your Strike hits a bloodied foe, the Hide regains HP equal to your Tier":
        [trig("strikeHit", "hide", "T", once="round", **iff("beast", "hitBlood"))],
    "Your Rushes don't leave you Overextended": [tag("pounce")],
    "While you're savage, your Strikes get +2 damage": [P("edge", n=2, on="strike", **iff("savage"))],
    "While the Hide is at half its HP or less, your Strikes get +1 damage": [P("edge", n=1, on="strike", **iff("hideLow"))],
    "The two add up": NOTE,
    "Foes it hits are also thrown two bands away, through doors, railings and thin walls": [rider("Bigger Than the Door", push=2)],
    "When a savage attack misses, you can spend 1 Flame so that your claws catch nobody": [tag("biteTongue")],
    "As the beast, you can't be Dazed or Pacified": [P("immune", st=["Dazed", "Pacified"], **iff("beast"))],
    "Once a fight, hold still until you know yourself again: the Hide regains HP equal to your Tier": [me("hide", "T")],
    "While the Hide has any HP left, you get +1 to hit": [P("hit", n=1, on="attack", **iff("hideUp"))],
    "Once a fight, when the Hide breaks, your next Strike gets +2 damage": [tag("wakeUp")],
    "Healing can always mend the Hide before your own HP, if you like": [tag("hideFirst")],
    "Once a fight, when a hit would break the Hide, the Hide keeps 1 HP": [tag("holdHide")],
    "The rest of that hit still carries on into your own HP": NOTE,
    "Once a fight, the beast can change Form, into any Form you know but Ki Rata's": [tag("beastLearns")],
    "You're still the beast, with what's left of your Hide, and you can still be savage": NOTE,
    "When you change, you can make every foe at Close back away one band": [tag("theLook")],
    "Your teeth leave the curse behind: the first time your Strike hits a foe, it's Bitten until the end of the fight, and the Hide regains HP equal to your Tier":
        [trig("strikeHit", "bite", "T", **iff("!tBitten"))],
    # what an upgrade of these once did is part of them now. play.js keeps what a technique in
    # your loadout gives all the time (lasts() there)
    "If you know The Howl, it also tears out of you by itself": [tag("rehowl")],
    "It costs no action, it works even if you've already used The Howl, and it gives nobody a boon": NOTE,
    "Once a round, a foe that Strikes you from Close takes 1 damage": [P("trig", on="hit", what="hurtSrc", n=1, once="round", **{"if": ["close"]})],
    "Your Strikes against a foe you've Bitten deal +2 damage": [P("dmg", n=2, on="strike", **iff("tBitten"))],
    "Once a fight against each foe: a foe you've Bitten within Short forgets its friends and attacks the nearest of them at once":
        [P("foe", r=1, turncoat=1, perFoe=1, **iff("tBitten"))],
    "While you're savage, foes at Close take a curse on attacks against you": [P("curseIn", n=1, **iff("savage", "aClose"))],
    "Once a fight, a foe you've Bitten that has dropped gets up as a beast on your side": [P("summon", what="beast", n=1)],
    "Until the end of the fight on each of your turns it moves toward a foe and claws one at Close to it, who takes damage equal to half your Tier, rounded up": NOTE,

    # ---- Vertigo Bullet ("vert:2": the target has 2 or more Vertigo, "spun": you've moved or circled
    # two bands this turn). Giving Vertigo and the empty gun are in play.js: gunSpin, shotFired.
    # So are spending it (spinSpend), what a miss does (bulletMissed) and curving Strikes (bends).
    "your guns work at Close as precise melee weapons, and they never need loading":
        [tag("noLoad")],
    "Once a turn, when you attack a foe at Close after moving a band this turn, it gains 1 Vertigo, and your gun Strikes deal +1 damage to a foe with 2 Vertigo, or +2 to a foe with 3":
        [tag("vertigo")] + [P("dmg", n=1, on="strike", tag="Gun", **iff(f"vert:{k}")) for k in (2, 3)],
    "On a hit, the target's Guard drops by 1 more": [A(guardDrop=2)],
    "You can't be Disarmed": [P("immune", st=["Disarmed"])],
    "The first time each foe reaches 3 Vertigo in a fight, you have its weapon: it's Disarmed": [tag("vertSteal")],
    "Your Strikes against foes at Close deal +1 damage": [P("dmg", n=1, on="strike", **iff("close"))],
    # "From Tier..." on a technique changes it while it's in the loadout: lasts() in play.js
    "When Pistol-Whip hits, the target also gains 1 Vertigo and takes a curse on its next attack": [rider("Pistol-Whip", curseNext=1, vert=1)],
    "Once a fight, a Strike at Close against a foe with 2 or more Vertigo": [A(kind="strike", close=1, **iff("vert:2"))],
    "Its Vertigo falls to 0, and the Flame you wager counts twice for damage": [A(vertClear=1, wagerMult=2)],
    "Once a turn, when your gun Strike hits a foe at Close, it gains 1 Vertigo": [tag("onTheBeat")],
    "Your Strikes at Close can't be answered by an interrupt": [P("noInt", n=1, on="strike", **iff("close"))],
    "Once a turn, after a Press, move one band, ignoring Withdraw, or circle": [trig("press", "move", 1, once="turn"), tag("spinStep")],
    "It counts as moving a band for this style": NOTE,
    "A Press at Close that also gives the target 1 Vertigo": [A(kind="press", close=1, vert=1)],
    "You can push it one band and go with it": [A(turnRound=1)],
    "On a turn you've moved a band, you get +1 Defense until your next turn": [P("def", n=1, **iff("spun"))],
    "The attacker gains 1 Vertigo": [irider("Slide Under", do=[dict(e="vertSrc", n=1)])],
    # it has gained 1 by the time this is worked out, so "already had 2 or more" is 3 by now
    "A foe with 2 or more Vertigo also takes a curse on attacks against you": [P("curseIn", n=1, **iff("vert:2"))],
    "If it already had 2 or more, it's also Prone": [rider("Turn Them Round", st=["Prone"], **iff("vert:2"))],
    "Against a foe with 3 Vertigo: it's Stunned, and its Vertigo falls to 0": [A(kind="gambit", st=["Stunned"], vertClear=1, **iff("vert:3"))],
    "It takes the place of your Press, not your Strike": [A(pressSlot=1)],
    "Once a fight on each foe": [A(eachFoe=1)],
    "Your bullets curve": NOTE,
    "While a foe is at Close to you, your gun Strikes can hit any other foe within Short as if it were at Close, and they ignore cover":
        [tag("curve"), P("ignCover", n=1, on="strike", tag="Gun")],
    "If there's nobody there, the attacker takes it": NOTE,
    "When you drop a foe, its Vertigo passes to another foe within Short of it": [trig("drop", "passVertigo")],
    "When you give a foe Vertigo by moving and attacking, every other foe at Close to it gains 1 too": [tag("vertRoom")],
    "Foes with 3 Vertigo can't use interrupts against you": [P("noInt", n=1, **iff("vert:3"))],
    "Your first Strike each fight gets +1 boon": [P("boon", n=1, on="strike", **iff("first"))],
    "When your gun Strike misses a foe, it gains 1 Vertigo": [tag("pastEar")],
    "When a foe attacks you, from any distance, it takes a curse on that attack": [dict(x="int", on="attacked", who="self", do=[dict(e="curse")])],
    "If the attack misses, the attacker gains 1 Vertigo": [irider("Bullet Meets Bullet", miss=[dict(e="vertSrc", n=1)])],
    "Once a round, when your Strike hits, the bullet goes on: another foe at Close to the target takes damage equal to half your Tier (rounded up) and gains 1 Vertigo": [trig("strikeHit", "hurtNear", "hT", once="round")],
    "Once a fight, a Strike at Close against a foe with 3 Vertigo that ignores Guard and Armor and can't be clashed":
        [A(kind="strike", close=1, ignGuard=1, pierce="all", noClash=1, **iff("vert:3"))],
    "Its Vertigo falls to 0": [A(vertClear=1)],
    "Art users can't turn your bullets aside: they carry your will, as a sword would": NOTE,

    # ---- Five Elements Internal Technique, a companion art. The interrupt is here; what a held
    # element does when it's let go, the cycle and the capstone are in play.js (sealGo, sealAnswer)
    "when a hit damages you, break your seal of its element": [
        dict(x="int", on="hit", k="strike", who="self", do=[dict(e="seal", n=1)], **{"if": ["seal"]})],
    "You take 1 less damage and hold that element": NOTE,
    "Your next attack that hits, Press or Strike, lets it go, and lands that element's answer if you know it": NOTE,
    "When you let Wood go, gain vigor equal to your Tier": NOTE,
    "One ally at Close to you gains the same vigor": NOTE,
    "If no ally is at Close, you gain extra vigor instead, equal to half your Tier (rounded down)": NOTE,
    "When you let Fire go, the target takes 2 damage, ignoring Armor": NOTE,
    "Every other foe at Close to the target takes the same damage": NOTE,
    "When you let Earth go, you may push the target one band": NOTE,
    "The target is also Immobile until the end of its next turn": NOTE,
    "When you let Metal go, your attacks against the target ignore its Armor for the rest of the turn, starting with this one": NOTE,
    "The target's Guard also drops by 1, as if you'd hit it with one more Press": NOTE,
    "When you let Water go, you may move one band, ignoring Withdraw": NOTE,
    "Also end one status on yourself": NOTE,
    "After you break a seal, the next one in the cycle is fed, as long as you know both of their answers": NOTE,
    "You can break a fed seal against any hit that damages you, whatever its element": NOTE,
    "Once a round, when an answer lands, you may break the fed seal yourself for free, without being hit, and hold its element": NOTE,
    "when you've broken five seals in a row in the order of the cycle, starting anywhere, your next attack that hits lands all five answers at once, and all five seals mend": NOTE,

    # ---- Fierce Horse Soul, a companion art. Naming the Quarry, storing breath and letting it go
    # are in play.js (nameQuarry, breathIn, letGo)
    "at the start of a fight, name one foe you can see as your Quarry": NOTE,
    # hurtMate() in play.js offers it
    "Once a round, when another foe damages an ally you can see, you can make it your Quarry at once, for free, and keep your breath": NOTE,
    "While you can see it, your free move toward it ignores difficult features and Withdraw, and you can't be pushed or made Immobile":
        [P("pursuit", n=1, of="quarry"), P("immune", st=["push", "Immobile"], **iff("hunt"))],
    "If it's Guilty, you also can't be Dazed, Stunned or knocked Prone": [P("immune", st=["Dazed", "Stunned", "Prone"], **iff("huntGuilty"))],
    "Your free move toward your Quarry or an ally can cross two bands": [P("freeMove", n=2, of="quarry")],
    "Out of combat, you can run any distance and never tire": NOTE,
    "You can follow however it goes: up, over water, through a door or by teleport": [tag("everyStep")],
    # Run It Down has two moments: the Quarry moves away, or it attacks someone else
    "When your Quarry moves away from you or attacks someone else, and it's within Medium, move to Close to it":
        [dict(x="int", on="foeLeaves", who="self", prey=1, do=[dict(e="follow")], **iff("aWithin:2")),
         dict(x="int", on="attacked", who="ally", r=9, prey=1, do=[dict(e="follow"), dict(e="curse")], **iff("aWithin:2"))],
    "If it was attacking, that attack takes a curse": NOTE,
    # a second answer beside Run It Down's own, so taking the blow stays a choice
    "If it was attacking someone else, you can become the target instead, and a Strike you take this way does less damage, equal to your Tier":
        [dict(x="int", on="attacked", who="ally", r=9, prey=1, do=[dict(e="follow"), dict(e="curse"), dict(e="redirect"), dict(e="cut", n="T")], **iff("aWithin:2"))],
    "If it still damages you, you can use Blood Bridle Reversal against it without another interrupt": NOTE,  # u.gated, in bloodBridle
    "Press your Quarry": [A(kind="press", **iff("tQuarry"))],
    "It's also Immobile until the end of its next turn": [A(st=["Immobile"])],
    "If your Quarry is bloodied, it's also Pacified, and both last until it spends an action to break free": [rider("Close and Pin", st=["Pacified"], untilAct=1, **iff("tBloodied"))],
    "A blow of yours that would drop your Quarry can leave it alive and helpless instead": NOTE,
    "Your Quarry must be at Close, with HP no higher than twice your Tier, or three times your Tier if it's Guilty":
        [A(kind="gambit", close=1, **iff("tQuarry", "takeable"))],
    "You take it alive: it's out of the fight, and counts as beaten": [A(take=1)],
    "At the end of each of your turns, if you can see your Quarry, store 1 breath, or 2 if you moved closer to it this turn or it's Immobile": NOTE,
    "You can hold up to your Tier": NOTE,
    "When your Strike hits your Quarry, you can let all of it go for +1 damage each": NOTE,
    "Once a round, when an attack damages you or an ally at Close to you, store 1 breath": [trig("hurt", "store", 1, once="round")],  # for an ally: shareHurt()
    "When you let your breath go, you can regain that much HP instead of dealing the damage": NOTE,
    "When your Quarry, at Close to you, damages you or an ally at Close with a Strike, seize the limb that did it and throw your Quarry up to two bands":
        [dict(x="int", on="hurt", who="any", r=0, k="strike", prey=1, do=[dict(e="bridle", n=2)], **iff("aClose"))],  # bloodBridle, play.js
    "You can let your breath go into the throw: 1 damage for each, ignoring Armor": NOTE,
    # Shut the Gate: shutGate() and shareHurt() in play.js
    "Once a fight, until the start of your next turn, every foe within Short that attacks an ally of yours has to attack you instead: move to Close to it first, if you can": [me("shut")],
    "A foe you can't get to attacks as it meant to": NOTE,
    "Each time an attack damages you, you store 1 breath, even past your limit": NOTE,
    "Once a fight, run up to two bands toward your Quarry, then make a Strike against it at Close": [strike(close=1, halo6=1, fist=1, chargeIn=2, **iff("tQuarry"))],
    "Each band you run stores 1 breath, even past your limit, and all your breath goes into the blow": NOTE,  # chargeIn() in play.js
    "You don't need Store the Breath for this": NOTE,
    "The Strike can't be clashed": [A(noClash=1)],
    "If your Quarry is Guilty, it also ignores Armor": NOTE,
    "only the oldest masters": NOTE,
    "Once a story, a Strike at Close against your Quarry that deals damage equal to your max HP": [strike(close=1, halo6=1, flat="full", **iff("tQuarry"))],
    "On a hit the blast carries on: every other foe behind your Quarry, out to Medium, takes half as much": [A(blast=1)],

    # ---- Invincible Heavy Crashing Wave (the wave, Depth and Drink are written out in play.js)
    "Once a fight, a Strike whose wave doesn't stop at your Depth: it catches every foe within Medium of you, and every body of every mob there": [strike(halo6=1)],
    "At Depth 5 or more, it reaches Long": NOTE,
    "Once a fight, hold out your bowl": [me("beg")],
    "Until the start of your next turn, each foe's Strike that hits you adds 1 to your Depth, past its limit": NOTE,
    "It lasts until the end of that turn": NOTE,
    "Add half your Depth to your Guard": [P("guard", n="hD")],
    "Improvised weapons are Medium in your hands, with no curse: a bench, a door, a cartwheel, somebody's uncle": NOTE,
    "After the wave, you can push the last foe it caught one band": NOTE,
    "A foe you push into a drop or off Extreme is out of the fight (not Elites or Legends)": [tag("cliff")],
    "A foe you push into a wall or another foe stops there and takes damage equal to half your Tier (rounded up), and so does whoever it hits": [P("pushCrash", n="hT", stop=1)],
    "After the wave, you can push the foe you Struck and every foe it caught as many bands as half your Depth (Driving Force adds one, and it's never more than 3)": NOTE,
    "A drop takes Elites out of the fight too": [tag("cliff")],
    "A foe pushed into a wall or another foe takes half your Tier (rounded up) plus your damage bonus, and so does whoever it hits": [P("pushCrash", n="hTE", stop=1)],
}

# ------------------------------------------------------------ talents and masteries
# What a talent or mastery says depends on the ability it belongs to ("It
# reaches Long"), so these are kept by ability.
TALENTS = {
    "Bloody Charge": {
        "Move up to two bands instead": [rider("Bloody Charge", set={"chargeIn": 2})],
        "+1 boon on the Strike if you're bloodied": [P("boon", n=1, on="strike", only="Bloody Charge", **iff("bloodied"))],
        "The Strike also pushes the target one band": [P("push", n=1, on="strike", only="Bloody Charge")]},
    "Roar": {
        "Roar reaches foes within Short": [frider("Roar", on="foes", set={"r": 1})],
        "Foes affected also have -1 Guard": [frider("Roar", on="foes", set={"hateGuard": 1})]},
    "Grit Teeth": {
        "You also clear one status from yourself": [irider("Grit Teeth", do=[dict(e="clearSelf")])],
        "Halve the damage instead, if that takes off more": [irider("Grit Teeth", setDo={"cut": {"orHalf": 1}})]},
    "Blood for Blood": {
        "You also get +1 Defense while bloodied": [P("def", n=1, **iff("bloodied"))],
        "You can't be Prone while bloodied": [P("immune", st=["Prone"], **iff("bloodied"))],
        "Each bonus becomes +2": [prider("Blood for Blood", set={"n": 2})]},
    "Open Wound": {
        "You have +2 Guard instead": [P("guard", n=1, **iff("bleeding"))],
        "Your first Strike each turn gets +1 boon while you're Bleeding": [P("boon", n=1, on="strike", once="turn", **iff("bleeding"))],
        "Your Strikes inflict Bleeding": [tag("woundSpread")]},
    "Shrug It Off": {
        "The vigor is twice your Tier": [trig("bloodied", "vig", "T", again=1)],
        "That status can't be put on you again until the end of the next round": [prider("Shrug It Off", set={"hold": 1})],
        "You can't be Dazed or Stunned while bloodied": [P("immune", st=["Dazed", "Stunned"], **iff("bloodied"))]},
    "Headlong": {
        "Your next Strike against that foe gets +1 boon": [tag("headBoon")],
        "You can also follow a foe that teleports, up to two bands": [tag("headPort")],
        "When you catch up with a foe this way, Press it for free": [tag("headPress")]},
    "Knight's Fury": {
        "The second Press lowers Guard by 1 more": [rider("Knight's Fury", guard2=1)],
        "The two Presses can target different foes": [rider("Knight's Fury", spread=1)],
        "While you're bloodied, make three Presses instead": [rider("Knight's Fury", set={"n": 3}, **iff("bloodied"))]},
    "Plant the Staff": {
        "You can also take a Strike meant for an ally at Close to you": [irider("Plant the Staff", set={"who": "any", "r": 0})],
        "The foe is also knocked Prone": [irider("Plant the Staff", do=[dict(e="stSrc", st=["Prone"])])]},
    "Shield Wall": {
        "You also gain +1 Armor until your next turn": [frider("Shield Wall", add=[give("armor", 1, "self", 0)])],
        "Every other Guilty foe at Close to you is Weakened too": [frider("Shield Wall", add=[P("foes", r=0, st=["Weakened"], **iff("tGuilty"))])]},
    "Arrest": {
        "The first time you Arrest each foe in a fight, it's also Sealed": [tag("arrestSeal")],
        "An Arrested foe also gains Hatred of you": [tag("arrestHate")],
        "An Arrested foe is also Exposed to your next Strike": [tag("arrestOpen")]},
    "Vigilance": {
        "Concealment doesn't hide foes at Short or closer from you": [tag("seeShort")],
        "You can't be surprised": NOTE,
        "You get two extra interrupts every round instead of one": [P("extraInt", n=1)]},
    "Hold the Gate": {
        "It also works on foes within Short: move to Close with them first": [tag("gateStep")],
        "It also triggers when a foe at Close to you attacks someone else": [tag("gateAny")],
        "Foes can't move past you at Close": [P("gate", n=1)]},
    "Judgment": {
        "The Strike gets +1 boon": [P("boon", n=1, on="strike", only="Judgment")],
        "Allies get +1 boon against it until your next turn": [rider("Judgment", hexIn=[P("boonIn", n=1, **iff("!@me"))])],
        "The foe also loses all its Flame": [rider("Judgment", drain=99)]},
    "Sworn Ground": {
        "You also gain +1 Defense there": [P("def", n=1, **iff("atPost"))],
        "Once a fight, on your turn, you can name a new hex the same way": [tag("postAgain")],
        "Your interrupts cost no Flame there": [tag("postFree", **iff("atPost"))]},
    "Recite the Law": {
        "It affects foes within Medium": [frider("Recite the Law", on="foes", set={"r": 2})],
        "Those foes also take a curse on their next attack": [frider("Recite the Law", on="foes", set={"curse": 1})],
        "For the rest of the fight, your Strikes deal extra damage to Guilty foes, equal to half your Tier, rounded up": [frider("Recite the Law", on="foes", set={"law": 2})]},
    "Collide": {
        "Push the foe two bands": [rider("Collide", set={"push": 2})],
        "The Press lowers Guard by 1 more": [rider("Collide", guardDrop=2)],
        "The first time you Collide with each foe in a fight, it's also Dazed": [rider("Collide", stFirst=["Dazed"])]},
    "Battering Ram": {
        "Those foes are also pushed one band": [prider("Battering Ram", on="ram", set={"push": 1})],
        "Allies who move with you also ignore difficult features": NOTE,  # nobody moves with you in play mode
        "You can also break high ground by moving through it": [prider("Battering Ram", on="ram", set={"types": ["cover", "high"]})]},
    "Trample": {
        "Those foes are also knocked Prone": [prider("Trample", on="trample", set={"prone": 1})],
        "Your Rush doesn't make you Overextended": [tag("steadyRush")],
        "Those foes also take your Tier in damage": [prider("Trample", on="trample", set={"n": "T"})]},
    "Rolling Thunder": {
        "You also can't be pushed or pulled": [P("immune", st=["push"])],
        "Moving one band is enough to trigger it": [prider("Rolling Thunder", swap={"moved2": "bands:1"})],
        "The +2 Armor becomes +3": [prider("Rolling Thunder", set={"n": 3})]},
    "Grab and Throw": {
        "You can throw it into another foe: both take damage equal to your damage bonus": [prider("Grab and Throw", on="throwHit", set={"foe": 1})],
        "The foe also lands Prone": [prider("Grab and Throw", on="throwHit", set={"prone": 1})],
        "Throw it three bands": [prider("Grab and Throw", on="throwHit", set={"n": 3})]},
    "Momentum": {
        "The bonus is +3 damage instead, or your Tier if that's higher": [prider("Momentum", set={"n": "T|3"})],
        "Those Strikes also get +1 to hit": [P("hit", n=1, on="strike", **iff("moved2"))],
        "Moving one band is enough to trigger it": [prider("Momentum", swap={"moved2": "bands:1"})]},
    "Brace": {
        "The attacker also takes damage equal to your damage bonus": [irider("Brace", do=[dict(e="hurtSrc", n="E")])],
        "The attacker is also knocked Prone": [irider("Brace", do=[dict(e="stSrc", st=["Prone"])])]},
    "Wrecking Ball": {
        "They're pushed two bands instead": [rider("Wrecking Ball", set={"push": 2})],
        "Choose one foe hit: it takes extra damage equal to your Tier": [rider("Wrecking Ball", mainDmg="T")],
        "The area becomes a Burst around any foe at Close": NOTE},  # everyone at Close is at Close to each other
    "Make an Example": {
        "Spending a lackey gives 3 Flame instead of 2": [tag("example3")],
        "You can spend the lackey to Daze a foe at Close to you instead": [tag("exampleDaze")],
        "Once a fight it costs no lackey": [tag("exampleFree")]},
    "Meat Shield": {
        "A lackey can also take a Strike meant for an ally at Close to you": [irider("Meat Shield", set={"who": "any", "r": 0})],
        "The lackey survives on a d6 roll of 4-6": [irider("Meat Shield", set={"tough": 4})],
        "Once a round it doesn't use your interrupt": [irider("Meat Shield", set={"free": "round"})]},
    "Get Him!": {
        "The foe also loses 1 Flame": [tag("getHimDrain")],
        "The foe also loses its interrupt this round": [tag("getHimInt")],
        "Then make a Strike against the foe as part of the same action": [tag("getHimStrike")]},
    "Rally": {
        "Bring back three lost lackeys": [tag("rally3")],
        "They come back at Close to you": [tag("rallyClose")],
        "Rally also heals your Lieutenant fully; without a Lieutenant, it brings back every lost lackey instead": [tag("rallyLieut")]},
    "Lieutenant": {
        "It fights in a Form from a tree you know": [tag("lieutForm")],
        "It can use two of your abilities, and you pay their Flame": [tag("lieutAbil")],
        "It takes two actions instead of one": [tag("lieutTwice")]},
    "Hands Off My Crew": {
        "If the attacker is at Close to you, it takes your Tier in damage": [irider("Hands Off My Crew", do=[dict(e="hurtSrc", n="T", close=1)])]},
    "You'll Pay for That": {
        "That Strike gets +1 boon": [tag("payBoon")],
        "That Strike ignores Armor": [tag("payPierce")],
        "The extra damage is twice your Tier": [tag("payTwice")]},
    "Swarm": {
        "Those foes also can't Withdraw": [tag("swarmHold")],
        "Those foes also have -1 Guard": [tag("swarmGuard")],
        "They take two curses instead of one": [tag("swarm2")]},
    "Draw and Cut": {
        "Remove the cap on the wager": [tag("drawFree")],
        "The Strike gets +1 to hit": [P("hit", n=1, on="strike", only="Draw and Cut")],
        "Sheathing your blade is a free action": [tag("sheatheFree")]},
    "Read the Line": {
        "If you don't Strike this turn, keep the bonus against the target until the end of your next turn": [tag("readKeep")],
        "That Strike also gets +1 damage": [tag("readEdge")],
        "That Strike also crits on 18+": [tag("readCrit")]},
    "Parting Cut": {
        "Add up to your Tier to the wager without spending that Flame": [irider("Parting Cut", set={"freeW": "T"})],
        "On a hit, the foe's move is cancelled and it's Immobile": [irider("Parting Cut", set={"halt": 1}, onHit=[dict(e="stSrc", st=["Immobile"])])],
        "It doesn't use your interrupt": [irider("Parting Cut", set={"free": "always"})]},
    "Sever": {
        "That effect can't be put on you again until the end of the next round": [frider("Sever", on="self:clear", set={"hold": 1})],
        "It ends every ongoing effect on you that you choose": [frider("Sever", on="self:clear", set={"all": 1})]},
    "Still Mind": {
        "Use it twice a round": [tag("mindTwice")],
        "Add Stunned to Still Mind": [tag("mindStun")],
        "Gain immunity to one of these, chosen when you take this mastery": [tag("mindPick")]},
    "Cut the Arrow": {
        "It works on a roll of 3-6": [irider("Cut the Arrow", set={"chance": 3})],
        "It also works against Words of power and other Art attacks": [irider("Cut the Arrow", set={"sorc": 1})],  # onSorcery in play.js
        "Once a round it works without a roll": [irider("Cut the Arrow", set={"chance": 0})]},
    "Through Many": {
        "Hit one more foe": [rider("Through Many", alsoMax=1)],
        "The other foes take 1 more damage": [rider("Through Many", alsoPlus=1)],
        "The other foes take the same damage as the first": [rider("Through Many", alsoFull=1)]},
    "Edge Sense": {
        "+2 Defense against edged weapons instead": [prider("Edge Sense", set={"n": 2})],
        "Crits from edged weapons count as normal hits": [P("nocrit", n=1, **iff("aTag:Bladed"))],
        "Edged weapons can't touch you on a d6 roll of 6": [P("dodge", n=6, **iff("aTag:Bladed"))]},
    "Backstab": {
        "The foe can't use interrupts against it": [rider("Backstab", noInt=1)],
        "If it drops the foe, you stay Concealed": [rider("Backstab", stayDrop=1)],
        "Add twice your Tier to the damage instead": [rider("Backstab", set={"edge": "2T"})]},
    "Shade-Step": {
        "You're Concealed when you arrive": [frider("Shade-Step", add=[me("conceal")])],
        "Your next Strike this turn gets +1 boon": [frider("Shade-Step", add=[me("strikeBoon")])],
        "Once a turn, when you drop a foe, you can Shade-Step for free": [frider("Shade-Step", freeKill=1)]},
    "Smoke Bomb": {
        "If you're in the hex, you become Concealed at once": [frider("Smoke Bomb", on="terrain", set={"hideMe": 1})],
        "Foes in the hex when it lands are Blinded until the end of their next turn": [frider("Smoke Bomb", on="terrain", set={"fst": ["Blinded"]})],
        "Use it twice a fight": [rider("Smoke Bomb", uses=2)]},
    "Poisoned Knife": {
        "Your poison deals +Tier damage": [tag("venomPlus")],
        "A foe you poison takes a curse on its next attack": [tag("venomCurse")],
        "The poison lasts until the fight ends and can't be purged": NOTE},  # foes never purge in play mode
    "Distraction": {
        "It affects two targets": [rider("Distraction", also=1)]},
    "Slip Away": {
        "Your next Strike against the attacker gets +1 boon": [irider("Slip Away", do=[dict(e="boonVs", kind="strike")])],
        "Slip Away costs 1 Flame": [irider("Slip Away", set={"cost": 1})],
        "Once a fight, you can take no damage instead of half": [irider("Slip Away", set={"zeroOnce": "ask"})]},
    "Mark the Throat": {
        "You crit on 18+ instead": [prider("Mark the Throat", set={"n": 18})],
        "Those crits deal +2 damage": [P("dmg", n=2, on="strike", **iff("crit", "concealed"))],
        "Your first such crit on each foe in a fight also leaves it Dazed": [P("onhit", on="strike", st=["Dazed"], foeOnce=1, **iff("crit", "concealed"))]},
    "Many Knives": {
        "Press three foes": [rider("Many Knives", set={"many": 3})],
        "Each foe gives 1 more Flame": [rider("Many Knives", hitFlame=1)],
        "It doesn't end Concealed": [rider("Many Knives", stay=1)]},
    "Parry": {
        "Add 3 instead": [irider("Parry", swapDef=3)],
        "Parry costs 1 Flame": [irider("Parry", set={"cost": 1})],
        "Once a round it doesn't use your interrupt": [irider("Parry", set={"free": "round"})]},
    "Feint Master": {
        "Your Strikes against a foe you've Exposed get +1 boon": [P("boon", n=1, on="strike", **iff("tExposedByMe"))],
        "The first time you Feint each foe in a fight, it's also Dazed": [tag("feintDaze")],
        "A foe you Feint can't use interrupts until the Exposed condition clears": [tag("feintHush")]},
    "Bind the Blade": {
        "The target is also Disarmed": [rider("Bind the Blade", disarm=1)],
        "When it hits, make a Strike against that foe as part of the same action": [rider("Bind the Blade", then={"same": 1})],
        "You still pay its wager": NOTE},
    "Footwork": {
        "After you move, your next Strike this turn gets +1 to hit": [P("hit", n=1, on="strike", **iff("stepped"))],
        "After you move, you get +1 Defense until your next turn": [P("def", n=1, **iff("movedNow"))],
        "Once a round, when your challenged foe moves, you can move one band too": [tag("duelFollow")]},
    "Next Challenger": {
        "You can move one band toward the new foe at once": [tag("duelStep")],
        "Your first attack against the new foe gets +1 boon": [tag("duelBoon")],
        "You Challenge two foes at the start of a fight": [tag("duelTwo")]},
    "Lunge": {
        "The Strike gets +1 damage": [rider("Lunge", edge=1)],
        "If you began the action at Short or further from the foe, the Strike gets +1 boon": [rider("Lunge", farBoon=1)],
        "If the Strike drops the foe, you can Lunge again right away": [rider("Lunge", chain=99)],
        "You still pay its wager": []},
    "Overbear": {
        "Also add your Tier to the new total": [tag("overbearT")],
        "If Overbear wins the clash, the foe is also knocked Prone": [tag("overbearProne")],
        "Once a round it doesn't use your interrupt": [tag("overbearFree")]},
    "Hidden Reserve": {
        "If nobody clashes, the Strike gets +1 damage": [tag("hiddenDmg")],
        "A clasher who loses to your hidden wager also loses 1 Flame": [tag("hiddenDrain")],
        "When a foe clashes with your hidden wager and loses, your Strike is a crit": [tag("hiddenCrit")]},
    "Trap": {
        "Set two traps at once": [tag("trapTwo")],
        "The foe is also Exposed": [frider("Trap", on="trapFx", st=["Exposed"])],
        "The first time each foe is caught in a fight, it's also Dazed": [frider("Trap", on="trapFx", stFirst=["Dazed"])]},
    "Deadly Trap": {
        "It deals +1 damage": [frider("Deadly Trap", on="trapFx", set={"plus": 1})],
        "The foe is also knocked Prone": [frider("Deadly Trap", on="trapFx", st=["Prone"])],
        "It hits every foe within Short of the trap too": [frider("Deadly Trap", on="trapFx", set={"wide": 1})]},
    "Drive the Prey": {
        "Push it two bands": [rider("Drive the Prey", push=1)],
        "If the foe lands in one of your traps, the trap isn't used up": [tag("driveTrap")]},
    "Go for the Throat": {
        "Beast Strikes get +1 damage": [P("edge", n=1, on="strike", **iff("petStrike"))],
        "When a Beast Strike drops a foe, your beast can move again": [tag("petAgain")],
        "Once a round, when a foe at Close to your beast is caught in one of your traps, your beast can Strike it at once": [tag("trapBite")],
        "You still pay the wager": NOTE},
    "Pack Tactics": {
        "Those Strikes also get +1 to hit": [P("hit", n=1, on="strike", **iff("tPet", "!petStrike"))],
        "You get +1 Defense against those foes": [P("def", n=1, **iff("tPet"))],
        "+3 damage instead": [prider("Pack Tactics", set={"n": 3})]},
    "Snarl": {
        "Your beast's Press lowers Guard by 1 more": [tag("petGuard")],
        "The foe also can't use interrupts for the rest of the turn": [tag("petHush")],
        "Your beast can Press two foes at Close to it": [tag("petTwo")]},
    "Harry": {
        "The attack takes two curses instead of one": [irider("Harry", setDo={"curse": {"n": 2}})],
        "Once a round, it doesn't use your interrupt": [irider("Harry", set={"free": "round"})]},
    "Bring It Down": {
        "It's also Exposed": [rider("Bring It Down", st=["Exposed"])],
        "It's also Immobile until the end of its next turn": [rider("Bring It Down", st=["Immobile"])]},
    "Vigor Wash": {
        "Allies within Short gain half your Tier, rounded up": [frider("Vigor Wash", add=[give("vig", "hT", "allies", 1)])],
        "You also clear one status": [frider("Vigor Wash", add=[me("clear")])],
        "You gain three times your Tier instead": [frider("Vigor Wash", on="self:vig", set={"n": "3T"})]},
    "Burn Bright": {
        "Once a round for each ally within Short, they also gain 2 Halo instead of 1 when they spend Flame": [P("aura", what="haloUp", n=1, r=1, once="round")],
        "Start fights at Halo 1": [P("startHalo", n=1)],
        "Start fights with 3 more Halo, on top of any you already have": [P("startHalo", n=3)]},
    "Shelter in Light": {
        "Once a fight, cancel the damage completely": [irider("Shelter in Light", set={"zeroOnce": 1})]},
    "Flame Lance": {
        "An ally of your choice also gains vigor equal to your Halo": [rider("Flame Lance", allyVig="H")],
        "It hits as a Burst": [rider("Flame Lance", area="burst")]},
    "Rekindle": {
        "You also gain vigor equal to twice your Tier": [irider("Rekindle", do=[dict(e="vigor", n="2T")])],
        "You can use it on an ally within Medium instead": [irider("Rekindle", set={"who": "any", "r": 2})]},
    "Blaze of Glory": {
        "While bloodied you also get +1 Armor": [P("armor", n=1, **iff("bloodied"))],
        "When you become bloodied, gain 2 Halo": [trig("bloodied", "halo", 2)],
        "When you become bloodied, your Halo rises to 6": [trig("bloodied", "haloTo", 6)]},
    "Dazzle": {
        "It affects foes within Short": [rider("Dazzle", areaR=1, reach=1)],
        "The first time you Dazzle each foe in a fight, it's also Dazed": [rider("Dazzle", stFirst=["Dazed"])]},
    "Blessing": {
        "An ally within Short gains the same vigor": [frider("Blessing", add=[give("vig", "T", "ally", 1, pick=1)])],
        "You gain twice your Tier instead": [frider("Blessing", on="self:vig", set={"n": "2T"})],
        "It also clears every status on you": [frider("Blessing", on="give:nextBoon", also="clearAll")]},
    "Curse": {
        "The target is also Weakened": [rider("Curse", st=["Weakened"])]},
    "Hold Both": {
        "Use it twice a fight": [prider("Hold Both", set={"times": 2})],
        "Use it once a round instead of once a fight": [prider("Hold Both", set={"once": "round"})],
        "You can use it on an ally's attack within Short": [prider("Hold Both", set={"lend": 1})]},
    "Litany": {
        "You get +2 Defense instead": [frider("Litany", on="give:def", set={"n": 2})],
        "Allies within Short get +1 Defense too": [frider("Litany", add=[give("def", 1, "allies", 1)])],
        "The Defense lasts until the end of the following round": [frider("Litany", on="give:def", set={"long": 1}, added=1)]},
    "Contradiction": {
        "The foe also loses 1 Flame": [irider("Contradiction", do=[dict(e="drainSrc", n=1)])],
        "It works on any foe you can see": [irider("Contradiction", set={"who": "any", "r": 9})],
        "Once a round, it doesn't use your interrupt": [irider("Contradiction", set={"free": "round"})]},
    "Sanctuary": {
        "It lasts until the end of the following round": [frider("Sanctuary", on="ward", set={"till": "round2"})],
        "The band also counts as cover for allies": [frider("Sanctuary", on="ward", set={"cover": 1})],
        "Bless every band you choose within Short": [frider("Sanctuary", on="ward", set={"wide": 1})]},
    "Martyrdom": {
        "You can also take a hit meant for an ally within Short": [irider("Martyrdom", set={"who": "any", "r": 1})],
        "Your next Strike gets +1 boon": [irider("Martyrdom", do=[dict(e="nextStrike")])],
        "Once a fight, you take no damage at all": [irider("Martyrdom", set={"zeroOnce": 1})]},
    "Mockery": {
        "Every foe at Close gains Hatred of you, but only the target is Dazed": [rider("Mockery", area="close", stMain=1)]},
    "Drunken Stagger": {
        "Move two bands": [irider("Drunken Stagger", setDo={"move": {"n": 2}})],
        "Once a fight, the attack misses outright": [irider("Drunken Stagger", set={"missOnce": 1})]},
    "Bottle to the Head": {
        "A hit gives 1 more Flame": [rider("Bottle to the Head", hitFlame=1)],
        "You can throw it at a foe within Short": [rider("Bottle to the Head", reach=1)],
        "It's Stunned instead of Dazed": [rider("Bottle to the Head", set={"stFirst": ["Stunned"]})]},
    "Iron Body": {
        "+2 Armor instead": NOTE, "You also gain +2 HP per Tier": NOTE,  # in the creator's numbers
        "You also can't be Weakened": [P("immune", st=["Weakened"])]},
    "Hundred Fists": {
        "Make four Presses": [rider("Hundred Fists", set={"n": 4})],
        "Your next Strike this turn gets +1 to hit": [P("hit", n=1, on="strike", **iff("usedNow:Hundred Fists"))],
        "Then make a Strike as part of the same action": [rider("Hundred Fists", then={})]},
    "Humble": {
        "That first Strike also adds your Tier to damage": [P("dmg", n="T", on="strike", **iff("higher", "tNew"))],
        "The effect lasts until you've hit that foe with two Strikes": [prider("Humble", swap={"tNew": "tStruck<2"})],
        "It applies to every Strike until that foe is bloodied": [prider("Humble", swap={"tNew": "!tBloodied"})]},
    "Raining Wine": {
        "It deals twice your Tier": [frider("Raining Wine", on="foes", set={"dmg": "2T"})],
        "You can centre the Burst within Medium": [frider("Raining Wine", on="foes", set={"rng": 2, "at": "t", "r": 0})],
        "Allies in the area aren't hurt or Blinded": NOTE},
    "Second Student": {
        "Choose a third student too": [tag("student3")],
        "You get +1 Defense against those foes": [P("def", n=1, **iff("tTaught"))],
        "The damage becomes +2, and every ally counts as a student": [prider("Second Student", on="edge", set={"n": 2}), tag("studentAll")]},
    "Swat Flies": {
        "It works on foes of any Tier": [irider("Swat Flies", set={"if": []})],
        "Use it once a round instead of once a fight": [irider("Swat Flies", set={"once": "round"})]},
    "Lesson by Pain": {
        "Your next Strike this turn deals +2 damage": [rider("Lesson by Pain", turnDmg=2)],
        "It also lowers the foe's Guard by 2": [rider("Lesson by Pain", guardDrop=2)],
        "Then make a Strike as part of the same action": [rider("Lesson by Pain", then={})]},
    "Deep Root": {
        "+2 Armor instead": NOTE,
        "Allies at Close also ignore push and Prone": [P("immune", st=["push", "Prone"], aura=0)],
        "You also can't be made Immobile": [P("immune", st=["Immobile"])]},
    "Impatient": {
        "Start with +3 Flame instead": [P("startF", n=1)],
        "You also start at Halo 1": [P("startHalo", n=1)],
        "You take the first turn of the fight, with one extra action": [tag("headStart")]},
    "Dragon Swallows the Mountain": {
        "Then release it as your own Area against your foes": [irider("Dragon Swallows the Mountain", set={"spit": 1})],
        "It protects allies within Short": [irider("Dragon Swallows the Mountain", set={"r": 1})],
        "Once a fight, it doesn't use your interrupt": [irider("Dragon Swallows the Mountain", set={"free": "fight"})]},
    "Blink Strike": {
        "The Strike gets +1 boon": [rider("Blink Strike", boons=1)],
        "Afterwards, teleport back to where you started": [rider("Blink Strike", goBack=1)],
        "It never counts as Withdrawing, and foes can't use interrupts against it": [rider("Blink Strike", noInt=1, noClash=1)]},
    "Slow Time": {
        "It affects two targets": [rider("Slow Time", many=2)]},
    "Haste": {
        "An ally within Short can take one action too": [frider("Haste", add=[give("act", 1, "ally", 1, pick=1)])],
        "Use it twice a fight, once a turn": [rider("Haste", set={"uses": 2})]},
    "Fold Away": {
        "Teleport them two bands": [irider("Fold Away", setDo={"moveTgt": {"n": 2}})],
        "It works on allies within Long": [irider("Fold Away", set={"r": 3})],
        "It costs 1 Flame": [irider("Fold Away", set={"cost": 1})]},
    "Second Sight": {
        "You see through walls up to Medium": NOTE,
        "You see blows coming: the first attack against you each round takes a curse": [P("curseIn", n=1, once="round")],
        "You can't be surprised": NOTE},
    "Space Cut": {
        "It deals +2 damage": [rider("Space Cut", edge=2)],
        "It hits every foe at Close to you as a Sweep": [rider("Space Cut", area="sweep")]},
    "Pocket of Now": {
        "You can centre the Burst within Medium": [frider("Pocket of Now", on="foes", set={"rng": 2})],
        "Allies inside it each take one action right away": [frider("Pocket of Now", add=[P("actAt", n=1)])],
        "It covers a Field area": [frider("Pocket of Now", on="foes", set={"r": 1})]},
    "Paper Soldiers": {
        "Summon up to three": [frider("Paper Soldiers", on="summon", set={"n": 3})],
        "They can Strike, wagering your Flame": [tag("paperStrike")]},
    "Stone Fist": {
        "When it hits, you can spend 1 Flame to make the target Immobile": [rider("Stone Fist", stPay=["Immobile"])],
        "It also deals half damage to every foe at Close to the target": [rider("Stone Fist", area="burst", mainFull=1)]},
    "Melt Armour": {
        "The Armor stays at 0 for the fight": [rider("Melt Armour", sunderAll=1)],
        "The target is also Vulnerable": [rider("Melt Armour", st=["Vulnerable"])]},
    "Wall": {
        "Raise two walls": [frider("Wall", on="terrain", set={"count": 2})]},
    "Shape Weapon": {
        "+2 damage instead": [prider("Shape Weapon", set={"n": 0})],  # the creator's damage bonus already has the +2
        "It ignores 1 Armor, and returns to you when thrown": [P("pierce", n=1, on="strike"), tag("comesBack")],
        "Arm two allies at once": [P("aura", what="edge", n=1, r=1, on="strike")]},
    "Turn to Salt": {
        "The target is also Stunned, once a fight for each foe": [rider("Turn to Salt", stFirst=["Stunned"])]},
    "Quicksand": {
        "Affect two bands": [frider("Quicksand", on="terrain", set={"count": 2})],
        "The first time you beat each foe in a fight, it's also Immobile": [frider("Quicksand", on="terrainFx", set={"rollFirst": ["Immobile"]})],
        "It covers a Field area": [frider("Quicksand", on="terrain", set={"field": 1})]},
    "Ringing Voice": {
        "Your Words reach Extreme": [P("wordReach", n=4)],
        "They also ignore Concealment": [tag("wordSees")],
        "They also ignore 2 Armor": [P("pierce", n=2, on="strike", **iff("word"))]},
    "Echo": {
        "A miss deals twice your Tier": [prider("Echo", set={"n": "2T"})],
        "A miss also pushes the target one band": [prider("Echo", set={"push": 1})],
        "Once a fight, reroll a Word that misses": [P("reroll", n=1, once="fight", **iff("word"))]},
    "BREAK": {
        "Breaking armour lowers its Armor by 2 instead": [rider("BREAK", set={"brk": 2})],
        "BREAK reaches Long": [rider("BREAK", reach=3)],
        "Breaks a summon or construct outright": NOTE},  # foes have none in play mode
    "SILENCE": {
        "It hits as a Burst": [rider("SILENCE", area="around")],
        "The target stays Sealed for the fight, but a Legend shakes it off after one round": [rider("SILENCE", stTurns=99, shake=1)]},
    "Shout Down": {
        "Add 2 to your total in the clash": [irider("Shout Down", set={"add": 2})],
        "Against lower-Tier foes it works without a clash": [irider("Shout Down", set={"noClash": 1})]},
    "BURN": {
        "You can centre the Burst within Medium": [rider("BURN", reach=2)],
        "It hits as a Wave": [rider("BURN", area="wave")]},
    "Command Presence": {
        "When you win a clash of wills, gain 1 Halo": [P("trig", on="clashWin", what="halo", n=1)],
        "Out of combat, people obey simple commands": STORY, "Lesser beings must obey": STORY},
    "Hoarse": {
        "Your Words get +1 boon while you're bloodied": [P("boon", n=1, on="attack", **iff("word", "bloodied"))],
        "Start each fight with your Will at 3": [P("startWill", n=3)],
        "Once a fight, a Word that uses your Will doesn't lower it": [tag("wordWill", once="fight")]},
    "Double": {
        "A foe that attacks the double loses 2 Flame instead": [tag("doubleDrain")],
        "A foe that attacks a double is also Dazed": [tag("doubleDaze")]},
    "Bend the Mind": {
        "The target gains Hatred and is Pacified": [rider("Bend the Mind", bend=1)]},
    "Mirage": {
        "Hide two people": [frider("Mirage", on="give", set={"count": 2})],
        "Anyone you hide also gains +1 Defense": [frider("Mirage", on="give", also="def1")],
        "Hide the whole party": [frider("Mirage", on="give", set={"who": "team", "r": 9})],
        "Anyone you hide stays Concealed after their first attack": [frider("Mirage", on="give", set={"keep": 1})]},
    "Whisper Doubt": {
        "The target loses 3 Flame instead": [rider("Whisper Doubt", set={"drain": 3})],
        "Its Strikes can't be Declared for the rest of the fight": [rider("Whisper Doubt", hexIn=[tag("noDeclare")], hexTill="fight")]},
    "Contract": {
        "It's also Stunned on breaking it": [frider("Contract", on="foe", set={"out": "Exposed and Stunned"})],
        "Name two things": [frider("Contract", on="foe", set={"terms": 2})],
        "It lasts for the foe's next two turns": [frider("Contract", on="foe", set={"turns": 2})]},
    "Lovely Lie": {
        "The attacker is also Dazed": [irider("Lovely Lie", do=[dict(e="stSrc", st=["Dazed"])])],
        "It protects allies within Short": [irider("Lovely Lie", set={"r": 1})],
        "Once a fight, it doesn't use your interrupt": [irider("Lovely Lie", set={"free": "fight"})]},
}
