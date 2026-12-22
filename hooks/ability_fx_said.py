"""Rules sentences play mode reads whole: relic powers, Discipline abilities,
their talents and masteries, and spells.

hooks/ability_fx.py reads most abilities with patterns. The ones here say
something only one ability says, so each sentence is written out exactly as the
rules table has it (with plain hyphens and quotes, and no full stop) next to
the records docs/assets/play.js applies. Change the sentence in the rules and
it stops matching: the ability goes back to the "By hand" menu until the new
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
    # An iron feather nail
    "Once a fight, at the start of your turn, end being Dazed or Stunned":
        [trig("turn", "clearSt", st=["Dazed", "Stunned"], once="fight", **iff("has:Dazed|Stunned"))],
    "Resonant: the second time, also gain vigor equal to your Tier": [irider("Not Yet", do=[dict(e="vigor2", n="T")], **RES)],
    "Once a fight, Rush without becoming Overextended": [rush(noOver=1)],
    "If the Press hits, the target is Prone": [A(st=["Prone"])],
    # A Universal War standard
    "Against a foe of a higher Tier, your Presses with it exceed on 14+": [P("exceedOn", n=14, on="press", **iff("higher"))],
    "Once a fight, plant it": [me("plant")],
    "Until you pull it up (your free move), you can't move, and you and allies at Close to you can't be pushed and get +1 Defense":
        [buff("self", 0, "planted", P("def", n=1), P("aura", what="def", n=1, r=0), P("immune", st=["push"]), P("immune", st=["push"], aura=0))],
    "Once a fight, Rush two bands instead of one, without becoming Overextended": [rush(bands=2, noOver=1)],
    "The Press gets +2 boons": [A(boons=2)],
    "A foe of a higher Tier at Close to you takes +1 damage from your allies' Strikes": [P("auraVs", what="dmg", n=1, on="strike", **iff("higher", "close"))],
    "Resonant: +2": [P("auraVs", what="dmg", n=1, on="strike", **iff("higher", "close", "resonant"))],
    "Once a story, the dead host marches again: for the rest of the fight, you and every ally ignore Scale against foes of a higher Tier":
        [buff("team", 9, "fight", P("ignScale", n=1, **iff("higher")))],
    # The Wall's tower shield
    "While you aren't Overextended, you can't be pushed or knocked Prone": [P("immune", st=["push", "Prone"], **iff("!overext"))],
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
    "When you clash while holding it, add your Tier twice": [P("clash", n="T", **iff("clasher"))],
    "Once a story, declare a Strike before you roll": [strike(declared=1)],
    "If it hits, it ignores Guard, Armor and Scale": [A(ignGuard=1, ignScale=1, pierce="all")],
    "If it misses, it lands anyway at half damage": [A(missHalf=1)],
    # A plain jian with a long name
    "A Press with it that misses gives 2 Flame instead of 1": [P("missFlame", n=1)],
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
    "Take 1 Debt: the target is Poisoned and Vulnerable": [A(kind="gambit", st=["Poisoned", "Vulnerable"], debt=1)],
    "Resonant: no Debt": [A(res={"debt": 0})],
    # A halo-glass lantern
    "Darkness and Concealment don't hide foes within Short from you or from allies at Close to you": NOTE,  # Concealment only counts from Medium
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
    "You can't be Blinded, and Concealment doesn't hide foes at Short or closer from you": [P("immune", st=["Blinded"])],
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
    "Changing weapons costs you nothing, and your Paired exceed gives 2 Flame instead of 1": [P("exceedFlame", n=1)],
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
    # A veil of the Eye Revealed
    "Foes can't read your face: Feints against you cost 1 more Flame": NOTE,  # foes never Feint in play mode
    "Once a fight, a foe within Short is Stunned": [P("foe", r=1, st=["Stunned"])],
    "Resonant: also Sealed": [P("foe", r=1, st=["Sealed"], **RES)],

    # ------------------------------------------------------------ Disciplines
    "Rush, then Strike the same foe with +1 Edge": [rush(then={"edge": 1})],
    "Once a fight, end a status on yourself at the start of your turn": [trig("turn", "clear", once="fight", **iff("hasBad"))],
    "You can't be surprised, and you act first in an ambush": NOTE,
    "Name an ally at the start of a fight: you can Plant the Staff for them at any range": [tag("oath")],
    "Every foe within Short who hears you must choose: become Guilty or take a curse on its next attack": [P("foes", r=1, law=1)],
    "You ignore difficult features and break cover by moving through it": [P("nodiff", n=1), P("ram", n=1, types=["cover"])],
    "Move through foes' bands; each foe you pass takes your Tier in damage": [P("foe", r=1, pull=-1), P("foes", r=0, dmg="T")],
    "When a foe Rushes or pushes you, it's pushed back instead": [dict(x="int", on="pushed", who="self", do=[dict(e="pushSrc", n=1)])],
    "Your wager must meet each target's Guard": [A(eachGuard=1)],
    "A Strike against up to three foes at one band you choose, out to Short (Wave)": [strike(area="wave", reach=1, max=3)],
    "Roll once; on a hit, divide the damage evenly between the targets, and each subtracts its own Armor": [A(split=1)],
    "A lackey takes a Strike meant for you": [dict(x="int", on="attacked", k="strike", who="self", do=[dict(e="lackey")])],
    "On ground you've claimed (your territory or a scene you started), +1 boon on your first attack each round":
        [trig("fightStart", "ask", ask="turf"), P("boon", n=1, on="attack", **iff("firstRound", "fact:turf"))],
    "+1 Defense against edged weapons": [P("def", n=1, **iff("aTag:Bladed"))],
    "Your crits happen on 18+ against foes that can't see you": [P("critOn", n=18, on="strike", **iff("concealed"))],
    "Press two foes within Short with thrown knives": [A(kind="press", many=2, reach=1)],
    "The Quarry is Immobile and Exposed": [A(kind="gambit", st=["Immobile", "Exposed"], **iff("tQuarry"))],
    "The target is Dazed and can't use interrupts": [A(kind="gambit", st=["Dazed"], noInt=1, reach=1)],
    "Feint costs you 1 less": NOTE,  # in the creator's Feint cost already
    "Learn the challenged foe's Defense, Guard and one ability; gain 2 Flame": [P("foe", r=9, learn="stats"), me("flame", 2)],
    "When you Strike, keep your wager hidden (dice under your hand) until anyone who means to clash has bid; then reveal it": [tag("hiddenWager")],
    "A foe that hasn't noticed you counts as Exposed to your first Strike": [P("ignGuard", n=1, on="strike", **iff("first", "concealed")), P("ignScale", n=1, on="strike", **iff("first", "concealed"))],
    "Choose the band where a fight starts, if you planned the ambush": [trig("fightStart", "ask", ask="ambush")],
    "Your Halo rises by 2 instead of 1 when you spend Flame": [P("haloUp", n=1)],
    "When you're bloodied, your Kindles give double": [tag("kindle2", **iff("bloodied"))],
    "Once a fight, roll an attack twice and keep either": [P("reroll", n=1, once="fight")],
    "Make your band holy ground: foes there take a curse, allies a boon, until your next turn": [P("ward", r=0, curse=1, boon=1, till="next")],
    "Outside combat, the poor of any city help you, at a price to someone powerful": STORY,
    "Foes of a higher Tier underestimate you: your first attack against each counts as against an Exposed foe":
        [P("ignGuard", n=1, on="strike", **iff("higher", "tNew")), P("ignScale", n=1, on="attack", **iff("higher", "tNew"))],
    "A Press against a foe; on a hit, your student gains 2 Flame": [A(kind="press", student=2)],
    "Until your next turn, absorb the first Area aimed at you or an ally at Close; gain Flame equal to its source's Tier": [buff("self", 0, "next", P("absorb", n=1, uses=1))],
    "You see through illusions and walls up to Short": NOTE,
    "A Burst area at Short where time stops for foes: they're Stunned until your next turn (clash of wills to resist)":
        [P("foes", at="t", r=0, rng=1, st=["Stunned"], contest=1)],
    "They act on your turn, take one hit each, and between them make one Press (its Flame is yours)": NOTE,
    "Shape any metal into a weapon: +1 Edge for you or an ally": [P("edge", n=1, on="strike")],
    "Your Words reach Long and ignore cover": [P("wordReach", n=3), P("ignCover", n=1, on="attack", **iff("word"))],
    "A Word that misses still deals your Tier in damage": [P("missWord", n="T")],
    "A Word that destroys a weapon, armour piece or feature": [P("foe", r=1, brk=1)],
    "Cancel a foe's Art power or Word with a clash of wills (you add your Will die)": NOTE,  # no foe casts the Art in play mode
    "A Word in a Burst area at Short; targets are also Poisoned (burning)": [P("foes", at="t", r=0, rng=1, dmg="T", st=["Poisoned"], turns=99)],
    "+1 boon on clashes of wills": [P("clashBoon", n=1)],
    "When you're Sealed, you can still speak one Word a fight": [P("sealedWord", n=1)],
    "The target gains Hatred of a creature you choose, or is Pacified": [A(kind="gambit", bend=1)],
    "Name a term to a foe; if it breaks it this fight, it becomes Exposed and owes you Debt": [P("foe", r=1, term="fight", out="Exposed")],

    # ------------------------------------------------------------ spells
    "You align your atum: until your next turn, +1 Defense, your free move is two bands and you ignore difficult features":
        [buff("self", 0, "next", P("def", n=1), P("freeMove", n=2), P("nodiff", n=1))],
    "Spend your Will die to also gain vigor equal to it": [me("vig", "W", w=1)],
    "Teleport up to Medium, ignoring Withdraw": [me("move", 2, tp=1, wn=3, wally=1)],
    "Spend your Will die to reach Long and take an ally at Close with you": NOTE,  # wn, wally above
    "Until the start of your next turn you can't be targeted or harmed": [me("vanish")],
    "Then appear at any band within Long; your next Strike this fight counts as Declared without going all in": NOTE,  # with vanish
    "Swap the places of two creatures within Medium (an unwilling foe resists with a clash of wills)": [P("swapTwo", r=2)],
    "You and every ally at Close to you teleport up to Medium": [me("move", 2, tp=1, wn=3, team=1)],
    "Spend your Will die to reach Long": NOTE,
    "A Strike at any foe you can see within Long, ignoring cover and Concealment": [A(reach=3, ignCover=1, seeHidden=1)],
    "Learn one foe's Signature and every interrupt it holds; your side's next attack against it gets +1 boon":
        [P("foe", r=1, learn="moves"), hexed("foe", 1, "fight", P("boonIn", n=1, uses=1))],
    "A Strike that lands a moment before it's made: foes can't use interrupts or clash against it": [A(noInt=1, noClash=1)],
    "Spend your Will die to make it count as Declared without going all in": [A(willDecl=1)],
    "An ally within Short takes one action now": [give("act", 1, "ally", 1, wn=2)],
    "Spend your Will die to make it two allies": NOTE,
    "A nearby blade leaps at the target: a Strike that reaches Medium, with +1 boon if the target holds a metal weapon": [A(reach=2, boonIf=["aTag:Bladed|Gun"])],
    "The target's metal binds it: it's Immobile, and if it wears armour its next attack takes a curse": [A(st=["Immobile"], curseNext=1, curseIf=["armored"])],
    "Shape any metal at hand into a weapon for you or an ally within Short: until the end of the fight it's a Medium weapon of their choice, or one they hold gains +1 Edge":
        [buff("ally", 1, "fight", P("edge", n=1, on="strike"), me=1)],
    "The target's armour opens like a door: the next hit it takes this round ignores its Armor": [hexed("foe", 1, "round", P("pierceIn", n=99, uses=1))],
    "The target's weapons and armour crumble: its Armor is 0 and it's Weakened for the rest of the fight (it can take up another weapon with an action)":
        [P("foe", r=1, sunder=99, disarm=1)],
    "A spinning wall of razor paper: Strike one foe at Close to you, and every other foe at Close to you takes your Tier in damage": [A(close=1, splash="sweep")],
    "Paper wraps the target's limbs: it's Immobile, and its next attack takes a curse": [A(st=["Immobile"], curseNext=1)],
    "Once a fight, one of your paper soldiers can take the whole hit instead and is destroyed":
        [dict(x="int", on="hit", who="any", r=1, k="strike", once="fight", need="paper", do=[dict(e="soldier")])],
    "Summon two paper soldiers (one hit each); they act on your turn and between them make one Press, giving you the Flame": [P("summon", what="paper", n=2)],
    "A great paper bird carries you or an ally at Close up to Medium, over drops and walls, ignoring Withdraw and difficult features": [me("move", 2, tp=1, carry=1)],
    "All your paper unfolds into blades at once: every foe at Short or closer takes your Tier plus your Will die in damage, and each of your paper soldiers makes a Strike":
        [P("foes", r=1, dmg="TW"), P("soldiers", n=1)],
    "The air at a band within Short catches fire: Strike one foe there, and every other foe at that band takes your Tier in damage": [A(reach=1, splash="burst")],
    "The compulsion called SILENCE: the target's own hands bind themselves over its mouth": NOTE,
    "The space around the target knots: it's Immobile and can't teleport": [A(st=["Immobile"], knot=1)],
    "Fill a band within Medium with smoke: it becomes Concealment": [P("terrain", r=2, op="add", types=["conceal"], name="Smoke", wst=["Blinded"])],
    "Spend your Will die to also Blind the foes in it until the end of their next turn": NOTE,
    "Smoke, gas and Concealment at a band within Medium blow away, and allies there end Poisoned and Blinded":
        [P("terrain", r=2, op="remove", types=["conceal"], clear=["Poisoned", "Blinded"])],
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
    "A Strike at the soul: it ignores Armor, and on a hit the target loses Halo equal to your Will die": [A(pierce="all", haloDrain="W")],
    "Name one thing the target must not do (attack a named ally, leave its band, use the Art)": [A(term="W")],
    "If it does before the end of its next turn, it takes damage equal to your Will die + Tier": NOTE,
    "Every pact and binding on the target breaks: a bound devil or summoned thing is freed or dispelled; anything else is Stunned and loses all its Flame":
        [P("foe", r=1, unbind=1)],
}

# ------------------------------------------------------------ talents and masteries
# What a talent or mastery says depends on the ability it belongs to ("It
# reaches Long"), so these are kept by ability.
TALENTS = {
    "Bloody Charge": {
        "The Rush moves one extra band": [rider("Bloody Charge", bands=2)],
        "+2 Edge if you're bloodied": [P("edge", n=1, on="strike", only="Bloody Charge", **iff("bloodied"))],
        "The Strike also pushes the target one band": [P("push", n=1, on="strike", only="Bloody Charge")]},
    "Roar": {
        "Also gain 1 Flame per foe affected (max 3)": [frider("Roar", on="foes", set={"flamePer": 1, "max": 3})],
        "Allies within Short gain 1 vigor each": [frider("Roar", add=[give("vig", 1, "allies", 1)])],
        "Foes of a lower Tier are also Dazed": [frider("Roar", add=[P("foes", r=1, st=["Dazed"], **iff("lower"))])]},
    "Grit Teeth": {
        "You also gain 1 Flame": [irider("Grit Teeth", do=[dict(e="flame", n=1)])],
        "You also clear one status from yourself": [irider("Grit Teeth", do=[dict(e="clearSelf")])],
        "Reduce the damage by your Tier + 2 instead": [irider("Grit Teeth", do=[dict(e="cut", n=2)])]},
    "Blood for Blood": {
        "You also get +1 Defense while bloodied": [P("def", n=1, **iff("bloodied"))],
        "You also get +1 Edge while bloodied": [P("edge", n=1, on="strike", **iff("bloodied"))],
        "Each bonus becomes +2": [prider("Blood for Blood", set={"n": 2})]},
    "Belligerent Oath": {
        "Once a fight, move the oath to a new foe at no cost": [frider("Belligerent Oath", freeOnce=1)],
        "Gain 2 Flame when the named foe falls": [trig("drop", "flame", 2, **iff("tNamed"))],
        "The named foe is also Vulnerable while the oath lasts": [frider("Belligerent Oath", on="mark", set={"st": ["Vulnerable"]})]},
    "Shrug It Off": {
        "Use it twice a fight": [prider("Shrug It Off", set={"times": 2})],
        "Gain 1 Flame each time you use it": [prider("Shrug It Off", set={"plus": 1})],
        "You also can't be Dazed": [P("immune", st=["Dazed"])]},
    "Headlong": {
        "Your free move covers two bands when it takes you toward a foe": [P("freeMove", n=2)],
        "Foes must spend 2 actions to Withdraw from you": [tag("sticky")],
        "You can't be made Immobile": [P("immune", st=["Immobile"])]},
    "Knight's Fury": {
        "The second Press gets +1 to hit": [rider("Knight's Fury", hit2=1)],
        "The two Presses can target different foes": [rider("Knight's Fury", spread=1)],
        "After the two Presses, make a Strike as part of the same action": [rider("Knight's Fury", then={})]},
    "Plant the Staff": {
        "You take only half its damage": [irider("Plant the Staff", do=[dict(e="half")])],
        "Gain 2 Flame when you use it": [irider("Plant the Staff", do=[dict(e="flame", n=2)])],
        "It also works for allies within Short: move to Close with them first": [irider("Plant the Staff", set={"r": 1, "goto": 1})]},
    "Shield Wall": {
        "They also gain +1 Armor": [frider("Shield Wall", add=[buff("team", 0, "next", P("armor", n=1))])],
        "Each of them also gains 1 Flame": [frider("Shield Wall", add=[give("flame", 1, "team", 0)])],
        "The bonus lasts until the end of the following round": [frider("Shield Wall", on="give", set={"long": 1})]},
    "Arrest": {
        "Arrest costs 2 Flame against Guilty foes": [cost("Arrest", set=2, **iff("tGuilty"))],
        "An Arrested foe is also Exposed to your allies' next Strike": [rider("Arrest", st=["Exposed"])]},
    "Vigilance": {
        "You get one extra interrupt in the first round": [P("extraInt", n=1, **iff("round:1"))],
        "Allies at Close can't be surprised either": NOTE,
        "You get one extra interrupt every round": [P("extraInt", n=1)]},
    "Hold the Gate": {
        "It also blocks foes at Short": [prider("Hold the Gate", set={"r": 1})],
        "Gain 1 Flame each time a foe tries to pass": [prider("Hold the Gate", set={"flame": 1})],
        "A foe that tries to pass stops at your band": NOTE},
    "Judgment": {
        "It also adds your Tier to the damage": [rider("Judgment", dmg="T")],
        "Allies get +1 boon against it until your next turn": [rider("Judgment", hexIn=[P("boonIn", n=1, **iff("!@me"))])],
        "The foe also loses all its Flame": [rider("Judgment", drain=99)]},
    "Oath of Service": {
        "Named allies also gain +1 Defense": [P("aura", what="def", n=1, r=9, **iff("oathOf"))],
        "Once a round, Plant the Staff for them doesn't use your interrupt": [irider("Plant the Staff", set={"free": "oath"})]},
    "Recite the Law": {
        "It affects foes within Medium": [frider("Recite the Law", on="foes", set={"r": 2})],
        "A foe that picks the curse is also Pacified": [frider("Recite the Law", on="foes", set={"lawPac": 1})],
        "Foes of a lower Tier have no choice: they become both": [frider("Recite the Law", on="foes", set={"lawBoth": 1})]},
    "Collide": {
        "Push the foe two bands": [frider("Collide", on="foe", set={"push": 2})],
        "Gain 2 Flame on a collision": [frider("Collide", on="foe", set={"hitFlame": 2})],
        "The foe is also Dazed": [frider("Collide", on="foe", st=["Dazed"])]},
    "Battering Ram": {
        "Gain 1 Flame for each feature you break": [prider("Battering Ram", on="ram", set={"flame": 1})],
        "Allies who move with you also ignore difficult features": NOTE,  # nobody moves with you in play mode
        "You can also break high ground by moving through it": [prider("Battering Ram", on="ram", set={"types": ["cover", "high"]})]},
    "Trample": {
        "Each foe you pass is also knocked Prone": [frider("Trample", on="foes", st=["Prone"])],
        "Gain 1 Flame for each foe you pass": [frider("Trample", on="foes", set={"flamePer": 1})],
        "Each foe takes twice your Tier instead": [frider("Trample", on="foes", set={"dmg": "2T"})]},
    "Iron Hide": {
        "You get +2 Armor against Areas instead": [P("areaArmor", n=1)],
        "You also can't be pushed or pulled": [P("immune", st=["push"])],
        "The bonus becomes +2 Armor against everything": NOTE},
    "Grab and Throw": {
        "You can throw it into another foe: both take your Edge as damage": [rider("Grab and Throw", crash="E", crashFoe=1)],
        "Throw it three bands": [rider("Grab and Throw", set={"push": 3})]},
    "Momentum": {
        "The bonus is your Tier in Edge instead of +2": [prider("Momentum", set={"n": "T"})],
        "Those Strikes also get +1 to hit": [P("hit", n=1, on="strike", **iff("moved2"))],
        "Moving one band is enough to trigger it": [prider("Momentum", swap={"moved2": "bands:1"})]},
    "Brace": {
        "The attacker also takes your Edge as damage": [irider("Brace", do=[dict(e="hurtSrc", n="E")])],
        "Gain 2 Flame when it happens": [irider("Brace", do=[dict(e="flame", n=2)])],
        "The attacker is also knocked Prone": [irider("Brace", do=[dict(e="stSrc", st=["Prone"])])]},
    "Wrecking Ball": {
        "Each foe hit is also pushed one band": [rider("Wrecking Ball", push=1)],
        "Choose one foe hit: it takes extra damage equal to your Tier": [rider("Wrecking Ball", mainDmg="T")],
        "The area becomes a Burst around any foe at Close": NOTE},  # everyone at Close is at Close to each other
    "Make an Example": {
        "Spending a lackey gives 4 Flame instead of 3": [tag("example4")],
        "You also Daze one foe at Close to you": [tag("exampleDaze")],
        "Once a fight it costs no lackey": [tag("exampleFree")]},
    "Meat Shield": {
        "A lackey can also take a Strike meant for an ally at Close to you": [irider("Meat Shield", set={"who": "any", "r": 0})],
        "The lackey survives on a d6 roll of 4-6": [irider("Meat Shield", set={"tough": 4})],
        "Once a round it doesn't use your interrupt": [irider("Meat Shield", set={"free": "round"})]},
    "Get Him!": {
        "Your lackeys get +1 to hit on these Presses": [tag("getHimHit")],
        "The named foe also loses its interrupt this round": [tag("getHimInt")],
        "Then make a Strike against the foe as part of the same action": [tag("getHimStrike")]},
    "Rally": {
        "Bring back three lost lackeys": [tag("rally3")],
        "They come back at Close to you": [tag("rallyClose")]},
    "Turf": {
        "You also get +1 Defense on your ground": [P("def", n=1, **iff("fact:turf"))],
        "The boon applies to every attack you make there": [prider("Turf", on="boon", swap={"firstRound": "always"})]},
    "Swarm": {
        "Those foes also can't Withdraw": [tag("swarmHold")],
        "Those foes also have -1 Guard": [tag("swarmGuard")],
        "They take two curses instead of one": [tag("swarm2")]},
    "Draw and Cut": {
        "Remove the cap on the wager": [tag("drawFree")],
        "Both attacks get +1 to hit": [P("hit", n=1, on="attack", only="Draw and Cut")],
        "Twice a fight, use it without spending an action": [tag("drawTwice")]},
    "Read the Line": {
        "It also works after a Press that hits": [tag("readHit")],
        "That Strike also gets +1 Edge": [tag("readEdge")],
        "The boon applies to all your Strikes this round": [tag("readAll")]},
    "Parting Cut": {
        "Add up to your Tier to the wager without spending that Flame": [irider("Parting Cut", set={"freeW": "T"})],
        "On a hit the foe is also Immobile": [irider("Parting Cut", onHit=[dict(e="stSrc", st=["Immobile"])])],
        "It doesn't use your interrupt": [irider("Parting Cut", set={"free": "always"})]},
    "Sever": {
        "A summoned creature it hits is destroyed outright": NOTE,
        "It ends every ongoing effect on the target": [rider("Sever", dispelAll=1)]},
    "Still Mind": {
        "You also can't be Pacified": [P("immune", st=["Pacified"])],
        "Gain 1 Flame whenever a foe tries to Daze you": [tag("dazeFlame")],
        "You also can't be given Hatred": [P("immune", st=["Hatred"])]},
    "Cut the Arrow": {
        "It works on a roll of 3-6": [irider("Cut the Arrow", set={"chance": 3})],
        "It also works against Words of power and other Art attacks": NOTE,
        "Once a round it works without a roll": [irider("Cut the Arrow", set={"chance": 0})]},
    "Through Many": {
        "Choose one of the targets: it takes the full damage, and the others still take their even share": [rider("Through Many", mainFull=1)],
        "The Wave reaches Medium": [rider("Through Many", reach=2)],
        "Every target takes the full damage": [rider("Through Many", split=-1)]},
    "Edge Sense": {
        "+2 Defense against edged weapons instead": [prider("Edge Sense", set={"n": 2})],
        "Crits from edged weapons count as normal hits": [P("nocrit", n=1, **iff("aTag:Bladed"))],
        "Edged weapons can't touch you on a d6 roll of 6": [P("dodge", n=6, **iff("aTag:Bladed"))]},
    "Backstab": {
        "It also ignores Armor": [rider("Backstab", pierce="all")],
        "You stay Concealed after the Strike": [rider("Backstab", stay=1)],
        "Add twice your Tier to Edge instead": [rider("Backstab", set={"edge": "2T"})]},
    "Fade": {
        "Move two bands": [frider("Fade", add=[me("move", 1)])],
        "You also gain 1 Flame": [frider("Fade", add=[me("flame", 1)])],
        "Once a round it costs no action": [frider("Fade", freeRound=1)]},
    "Poisoned Knife": {
        "Your poison deals damage equal to your Tier, not 1": [tag("venomTier")],
        "Poisoned foes also take a curse on attacks": [tag("venomCurse")],
        "The poison can't be purged until the fight ends": NOTE},  # foes never purge in play mode
    "Distraction": {
        "It affects two targets": [rider("Distraction", also=1)]},
    "Slip Away": {
        "You also take only half the damage": [irider("Slip Away", do=[dict(e="half")])],
        "You also gain 1 Flame": [irider("Slip Away", do=[dict(e="flame", n=1)])],
        "Use it before the damage: on a d6 roll of 4-6 the attack misses": [irider("Slip Away", set={"chance": 4}, do=[dict(e="miss")])]},
    "Mark the Throat": {
        "You crit on 17+ instead": [prider("Mark the Throat", set={"n": 17})],
        "Those crits deal +2 damage": [P("dmg", n=2, on="strike", **iff("crit", "concealed"))],
        "You crit on 16+ instead": [prider("Mark the Throat", set={"n": 16})]},
    "Many Knives": {
        "Press three foes": [rider("Many Knives", set={"many": 3})],
        "Each hit gives 1 more Flame": [rider("Many Knives", hitFlame=1)],
        "Then make a Strike against one of them as part of the same action": [rider("Many Knives", then={"reach": 1})]},
    "Parry": {
        "Add your Tier instead of 3": [irider("Parry", swapDef="T")],
        "Gain 1 Flame if the attack misses": [irider("Parry", miss=[dict(e="flame", n=1)])],
        "Once a round it doesn't use your interrupt": [irider("Parry", set={"free": "round"})]},
    "Feint Master": {
        "The Exposed you cause lasts until the end of the round": [tag("feintLong")],
        "Your Feints also Daze the target": [tag("feintDaze")],
        "Once a fight, a Feint costs no Flame": [cost("Feint", set=0, once="fight")]},
    "Measure": {
        "You also get +1 boon on your next attack against it": [frider("Measure", add=[hexed("foe", 9, "fight", P("boonIn", n=1, uses=1, **iff("@me")))])],
        "Once a fight it costs no action": [frider("Measure", freeOnce=1)],
        "Learn all its abilities": NOTE},
    "Bind the Blade": {
        "The target also drops its weapon": [rider("Bind the Blade", disarm=1)],
        "The target stays Weakened for the rest of the fight": [rider("Bind the Blade", stTurns=99)]},
    "Footwork": {
        "Your free move covers two bands": [P("freeMove", n=2)],
        "You get +1 Defense until your next turn after you move": [P("def", n=1, **iff("movedNow"))],
        "Your movement ignores scene features": [P("nodiff", n=1)]},
    "Lunge": {
        "The Strike gets +1 Edge": [rider("Lunge", edge=1)],
        "Moving afterwards never counts as Withdrawing": NOTE},
    "Overbear": {
        "Also add your Tier to the new total": [tag("overbearT")],
        "If you still lose, keep half your wager": [tag("overbearHalf")],
        "Once a round it doesn't use your interrupt": [tag("overbearFree")]},
    "Hidden Reserve": {
        "If nobody clashes, gain 1 Flame": [tag("hiddenFlame")],
        "A clasher who loses to your hidden wager also loses 1 Flame": [tag("hiddenDrain")],
        "Once a fight, add your Tier to your total after the reveal": [P("clash", n="T", once="fight", **iff("!clasher"))]},
    "Second Intention": {
        "You also gain 1 Flame": [trig("strikeMiss", "flame", 1)],
        "Your next attack gets +1 boon": [trig("strikeMiss", "nextBoon", 1)],
        "Once a fight, make another Strike right away after a miss": [P("again", n=1, miss=1, once="fight")]},
    "Unseen Blade": {
        "That Strike also adds your Tier to damage": [P("dmg", n="T", on="strike", **iff("first", "concealed"))],
        "You stay hidden after it": [P("stay", n=1, **iff("first"))],
        "Once a fight, treat any foe as unaware of you": [P("ignGuard", n=1, on="strike", once="fight", **iff("first", "!concealed"))]},
    "Trap": {
        "Set two traps": [P("traps", n=2)],
        "Foes can't see your traps": NOTE,  # foes never steer round a trap in play mode
        "Your traps also Stun the foe": [frider("Trap", on="trap", st=["Stunned"])]},
    "Hunter's Patience": {
        "The cap is twice your Tier": [tag("patience2")],
        "You also get +1 Defense in those rounds": [P("def", n=1, **iff("!hitQuarry"))]},
    "Hamstring": {
        "It lasts two rounds": [rider("Hamstring", stTurns=2)],
        "The Quarry is also knocked Prone": [rider("Hamstring", st=["Prone"])]},
    "Pack": {
        "The pack-mate's Press gets +1 to hit": [tag("packHit")],
        "You have two pack-mates": [tag("pack2")],
        "The pack-mate also makes a Strike using your Edge": [tag("packStrike")]},
    "Killing Ground": {
        "Foes start Prone": [tag("ambushProne")],
        "You act twice in the first round": [tag("ambushTwice")],
        "Foes start Stunned": [tag("ambushStun")]},
    "Vigor Wash": {
        "Each ally also clears one status": [frider("Vigor Wash", on="give", also="clear")],
        "The vigor equals twice your Tier": [frider("Vigor Wash", on="give", set={"n": "2T"})]},
    "Burn Bright": {
        "Allies within Short also gain 2 Halo instead of 1 when they spend Flame": [P("aura", what="haloUp", n=1, r=1)],
        "Start fights at Halo 1": [P("startHalo", n=1)],
        "Start at Halo 3": [P("startHalo", n=3)]},
    "Shelter in Light": {
        "The ally also gains 2 Flame": [irider("Shelter in Light", do=[dict(e="flameTgt", n=2)])],
        "Once a fight, cancel the damage completely": [irider("Shelter in Light", set={"zeroOnce": 1})]},
    "Flame Lance": {
        "An ally of your choice also gains Flame equal to your Halo": [rider("Flame Lance", allyFlame="H")],
        "It hits as a Burst": [rider("Flame Lance", area="burst")]},
    "Rekindle": {
        "The ally comes back at half HP": [frider("Rekindle", on="give", set={"half": 1})],
        "Once a fight it costs no action": [frider("Rekindle", freeOnce=1)]},
    "Blaze of Glory": {
        "While bloodied you also get +1 Armor": [P("armor", n=1, **iff("bloodied"))],
        "When you become bloodied, gain 2 Halo": [trig("bloodied", "halo", 2)],
        "Kindle costs no action while you're bloodied": [tag("kindleFree", **iff("bloodied"))]},
    "Dazzle": {
        "It affects foes within Short": [rider("Dazzle", areaR=1, reach=1)],
        "Those foes are also Dazed": [rider("Dazzle", st=["Dazed"])]},
    "Blessing": {
        "It affects two allies": [frider("Blessing", on="give", set={"count": 2})],
        "It also clears every status on them": [frider("Blessing", on="give", also="clearAll")]},
    "Curse": {
        "The target is also Weakened": [rider("Curse", st=["Weakened"])]},
    "Hold Both": {
        "Use it twice a fight": [prider("Hold Both", set={"times": 2})],
        "Use it once a round instead of once a fight": [prider("Hold Both", set={"once": "round"})],
        "You can use it on an ally's attack within Short": [prider("Hold Both", set={"lend": 1})]},
    "Litany": {
        "Allies gain 2 Flame instead": [frider("Litany", on="give:flame", set={"n": 2})],
        "The Defense lasts until the end of the following round": [frider("Litany", on="give:def", set={"long": 1})]},
    "Contradiction": {
        "The foe also loses 1 Flame": [irider("Contradiction", do=[dict(e="drainSrc", n=1)])],
        "It works on any foe you can see": [irider("Contradiction", set={"who": "any", "r": 9})],
        "Use it twice a round": [irider("Contradiction", set={"free": "round"})]},
    "Sanctuary": {
        "It lasts until the end of the following round": [frider("Sanctuary", on="ward", set={"till": "round2"})],
        "The band also counts as cover for allies": [frider("Sanctuary", on="ward", set={"cover": 1})],
        "Bless every band you choose within Short": [frider("Sanctuary", on="ward", set={"wide": 1})]},
    "Martyrdom": {
        "Gain Halo equal to the Flame the attacker wagered": [irider("Martyrdom", do=[dict(e="haloWager")])],
        "Once a fight, you take no damage at all": [irider("Martyrdom", set={"zeroOnce": 1})]},
    "Mockery": {
        "It affects every foe at Close": [rider("Mockery", area="close")]},
    "Drunken Stagger": {
        "You also gain 1 Flame": [irider("Drunken Stagger", do=[dict(e="flame", n=1)])],
        "Move two bands": [irider("Drunken Stagger", setDo={"move": {"n": 2}})],
        "Once a fight, the attack misses outright": [irider("Drunken Stagger", set={"missOnce": 1})]},
    "Bottle to the Head": {
        "A hit gives 1 more Flame": [rider("Bottle to the Head", hitFlame=1)],
        "You can throw it at a foe within Short": [rider("Bottle to the Head", reach=1)],
        "The target is Stunned instead of Dazed": [rider("Bottle to the Head", set={"st": ["Stunned"]})]},
    "Iron Body": {
        "+2 Armor instead": NOTE, "You also gain +2 HP per Tier": NOTE,  # in the creator's numbers
        "You also can't be Weakened": [P("immune", st=["Weakened"])]},
    "Hundred Fists": {
        "Make four Presses": [rider("Hundred Fists", set={"n": 4})],
        "Each Press gets +1 to hit": [rider("Hundred Fists", hit=1)],
        "Then make a Strike as part of the same action": [rider("Hundred Fists", then={})]},
    "Humble": {
        "That first attack also adds your Tier to damage": [P("dmg", n="T", on="strike", **iff("higher", "tNew"))],
        "The effect lasts until you've hit that foe twice": [prider("Humble", swap={"tNew": "tHit<2"})],
        "It applies to every attack until that foe is bloodied": [prider("Humble", swap={"tNew": "!tBloodied"})]},
    "Raining Wine": {
        "It deals twice your Tier": [frider("Raining Wine", on="foes", set={"dmg": "2T"})],
        "You can centre the Burst within Medium": [frider("Raining Wine", on="foes", set={"rng": 2, "at": "t", "r": 0})],
        "Allies in the area gain 1 Flame instead of being hurt": [frider("Raining Wine", add=[give("flame", 1, "allies", 1)])]},
    "Swat Flies": {
        "It works on foes of any Tier": [irider("Swat Flies", set={"if": []})],
        "Gain 1 Flame each time": [irider("Swat Flies", do=[dict(e="flame", n=1)])],
        "Use it once a round instead of once a fight": [irider("Swat Flies", set={"once": "round"})]},
    "Lesson by Pain": {
        "Your student gains 3 Flame instead": [rider("Lesson by Pain", set={"student": 3})],
        "A hit also lowers the foe's Guard by 2": [rider("Lesson by Pain", guardDrop=2)],
        "Then your student takes one action right away": [rider("Lesson by Pain", studentAct=1)]},
    "Deep Root": {
        "+2 Armor instead": NOTE,
        "Allies at Close also ignore push and Prone": [P("immune", st=["push", "Prone"], aura=0)],
        "You also can't be made Immobile": [P("immune", st=["Immobile"])]},
    "Impatient": {
        "Start with +3 Flame instead": [P("startF", n=1)],
        "You also start at Halo 1": [P("startHalo", n=1)],
        "Take a full turn before the first round": [tag("headStart")]},
    "Dragon Swallows the Mountain": {
        "Then release it as your own Area against your foes": [frider("Dragon Swallows the Mountain", on="buff", set={"spit": 1})],
        "It protects allies within Short": [frider("Dragon Swallows the Mountain", on="buff", set={"wide": 1})],
        "Once a fight it costs no action": [frider("Dragon Swallows the Mountain", freeOnce=1)]},
    "Blink Strike": {
        "The Strike adds your Will die to damage": [rider("Blink Strike", dmgWill=1)],
        "Afterwards, teleport back to where you started": [rider("Blink Strike", goBack=1)],
        "It never counts as Withdrawing, and foes can't use interrupts against it": [rider("Blink Strike", noInt=1, noClash=1)]},
    "Slow Time": {
        "It affects two targets": [rider("Slow Time", also=1)]},
    "Haste": {
        "It affects two allies": [frider("Haste", on="give", set={"count": 2})],
        "Once a fight, the ally takes a full turn instead": [frider("Haste", on="give", set={"fullOnce": 1})]},
    "Fold Away": {
        "Teleport them two bands": [irider("Fold Away", setDo={"moveTgt": {"n": 2}})],
        "It works on allies within Long": NOTE,  # it already reaches anyone in play mode
        "It costs 1 Flame": [irider("Fold Away", set={"cost": 1})]},
    "Second Sight": {
        "You see through walls up to Medium": NOTE,
        "You also see invisible and Concealed creatures": [tag("seeHidden")],
        "You can't be surprised": NOTE},
    "Space Cut": {
        "It adds your Will die to damage": [rider("Space Cut", dmgWill=1)],
        "It hits every foe at Close to you as a Sweep": [rider("Space Cut", area="sweep")]},
    "Pocket of Now": {
        "You can centre the Burst within Medium": [frider("Pocket of Now", on="foes", set={"rng": 2})],
        "Allies inside it each take one action right away": [frider("Pocket of Now", add=[P("actAt", n=1)])],
        "It covers a Field area": [frider("Pocket of Now", on="foes", set={"r": 1})]},
    "Paper Soldiers": {
        "Summon up to three": [frider("Paper Soldiers", on="summon", set={"n": 3})],
        "They can Strike, wagering your Flame": [tag("paperStrike")]},
    "Stone Fist": {
        "On a hit the target is also Immobile": [rider("Stone Fist", st=["Immobile"])],
        "It hits as a Burst": [rider("Stone Fist", area="burst")]},
    "Melt Armour": {
        "The Armor stays at 0 for the fight": [rider("Melt Armour", sunderAll=1)],
        "The target is also Vulnerable": [rider("Melt Armour", st=["Vulnerable"])]},
    "Wall": {
        "Raise two walls": [frider("Wall", on="terrain", set={"count": 2})]},
    "Shape Weapon": {
        "+2 Edge instead": [prider("Shape Weapon", set={"n": 0})],  # the creator's Edge already has the +2
        "It returns to you when thrown": NOTE,
        "Arm two allies at once": [P("aura", what="edge", n=1, r=1, on="strike")]},
    "Turn to Salt": {
        "The target is also Stunned": [rider("Turn to Salt", st=["Stunned"])]},
    "Quicksand": {
        "Affect two bands": [frider("Quicksand", on="terrain", set={"count": 2})],
        "Foes there are also Immobile": [frider("Quicksand", on="terrain", set={"fst": ["Immobile"]})],
        "It covers a Field area": [frider("Quicksand", on="terrain", set={"field": 1})]},
    "Ringing Voice": {
        "Your Words reach Extreme": [P("wordReach", n=4)],
        "They also ignore Concealment": [tag("wordSees")],
        "They also ignore Armor": [P("pierce", n="all", on="strike", **iff("word"))]},
    "Echo": {
        "A miss deals twice your Tier": [prider("Echo", set={"n": "2T"})],
        "A miss also pushes the target one band": [prider("Echo", set={"push": 1})]},
    "BREAK": {
        "Breaking armour also lowers the target's Armor by 1 for the fight": [frider("BREAK", on="foe", set={"brkArmor": 1})],
        "BREAK reaches Long": [frider("BREAK", on="foe", set={"r": 3})],
        "Breaks a summon or construct outright": NOTE},  # foes have none in play mode
    "SILENCE": {
        "It hits as a Burst": [rider("SILENCE", area="around")],
        "The target stays Sealed for the fight": [rider("SILENCE", stTurns=99)]},
    "Shout Down": {
        "If you win, gain the Flame the foe spent": NOTE, "If you win, turn the power back on its user": NOTE,
        "Against lower-Tier foes it works without a clash": NOTE},
    "BURN": {
        "You can centre the Burst within Medium": [frider("BURN", on="foes", set={"rng": 2})],
        "It adds your Will die to damage": [frider("BURN", on="foes", set={"dmg": "TW"})],
        "It hits as a Wave": [frider("BURN", on="foes", set={"wave": 1})]},
    "Command Presence": {
        "+2 boons instead": [prider("Command Presence", set={"n": 2})],
        "Out of combat, people obey simple commands": STORY, "Lesser beings must obey": STORY},
    "Hoarse": {
        "Two Words a fight": [prider("Hoarse", set={"n": 2})],
        "Words don't need a voice": [prider("Hoarse", set={"n": 9})],
        "Immune to Sealed": [P("immune", st=["Sealed"])]},
    "Double": {
        "Summon two doubles": [frider("Double", on="summon", set={"n": 2})]},
    "Bend the Mind": {
        "The target gains Hatred and is Pacified": [rider("Bend the Mind", bend=1)]},
    "Mirage": {
        "Hide two allies": [frider("Mirage", on="give", set={"count": 2})],
        "Hidden allies also gain +1 Defense": [frider("Mirage", on="give", also="def1")],
        "Hide the whole party": [frider("Mirage", on="give", set={"who": "team", "r": 9})]},
    "Whisper Doubt": {
        "The target loses 3 Flame instead": [rider("Whisper Doubt", set={"drain": 3})],
        "Its Strikes can't be Declared for the rest of the fight": [rider("Whisper Doubt", hexIn=[tag("noDeclare")], hexTill="fight")]},
    "Contract": {
        "It's also Stunned on breaking it": [frider("Contract", on="foe", set={"out": "Exposed and Stunned"})],
        "Name two terms": [frider("Contract", on="foe", set={"terms": 2})],
        "Lesser foes must agree": NOTE},
    "Lovely Lie": {
        "The attacker is also Dazed": [irider("Lovely Lie", do=[dict(e="stSrc", st=["Dazed"])])],
        "Gain 1 Flame when you use it": [irider("Lovely Lie", do=[dict(e="flame", n=1)])],
        "Use it twice a round": [irider("Lovely Lie", set={"free": "round"})]},
}
