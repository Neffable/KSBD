"""The printable character sheet and reference card.

    python tools/sheet/make.py OUT_DIR [--site]

Writes sheet.html (blank), sheet-filled.html (sample character) and
reference.html, then prints each as PDF in A4 and US Letter with pdf.js.
The filled sample uses Patrick Hand (Google Fonts) if it is saved here as hand.ttf.
With --site it also copies the PDFs and a picture of each page to
docs/assets/sheet/, which docs/rules/character-sheet.md shows. Run that after
any rules change that touches the sheet. pdf.js names anything that doesn't fit.
Page 1 is for play, page 2 is for levelling up. The rules summary is its own
page (reference.html). Everything is sized in mm and the pages stretch to fill
the paper, so the action cards get whatever height is left over.
"""
import html, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parents[1] / "docs/assets/fonts"
DATA = {}


def v(key):
    """The filled-in text for one blank, or nothing on the blank sheet."""
    t = DATA.get(key, "")
    return f'<span class="ink">{html.escape(str(t))}</span>' if t != "" else ""


def box(key="", label=""):
    x = " x" if DATA.get(key) else ""
    return f'<i class="box{x}"></i>{label}'


def dots(key, n=5):
    have = int(DATA.get(key, 0))
    return '<span class="dots">' + "".join(
        f'<i class="dot{" x" if i < have else ""}"></i>' for i in range(n)) + "</span>"


def field(label, key="", grow=1, cls=""):
    return (f'<div class="f {cls}" style="flex:{grow}"><span class="line">{v(key)}</span>'
            f'<span class="lbl">{label}</span></div>')


def lines(key, n):
    """n ruled lines; filled text flows over them."""
    return f'<div class="lines" style="--n:{n}">{"<hr>" * n}{v(key)}</div>'


def h(title, hint=""):
    return f'<h3>{title}{f"<small>{hint}</small>" if hint else ""}</h3>'


# ------------------------------------------------------------------ page 1

def stat(label, key, sub=""):
    return (f'<div class="stat"><span class="val">{v(key)}</span><b>{label}</b>'
            f'<small>{sub}</small></div>')


def track(kind, tags):
    cells = "".join(
        f'<div class="tc{" lit" if kind == "halo" and i >= 3 else ""}{" full" if kind == "halo" and i >= 6 else ""}">'
        f'<b>{i}</b><small>{tags.get(i, "")}</small></div>' for i in range(11))
    return f'<div class="track {kind}">{cells}</div>'


def card(i):
    k = f"card{i}"
    slots = "".join(f'<span>{box(f"{k}.{s}", s)}</span>'
                    for s in ("Press", "Strike", "Gambit", "Action", "Move", "Free"))
    return (f'<div class="card"><div class="card-top"><span class="n">{i}</span>'
            f'<span class="line">{v(k + ".name")}</span>'
            f'<span class="cost"><span>{v(k + ".cost")}</span><small>Flame</small></span></div>'
            f'<div class="slots">{slots}</div>'
            f'<div class="lines fill">{"<hr>" * 12}{v(k + ".text")}</div>'
            f'<div class="card-foot"><span>Range <span class="line">{v(k + ".range")}</span></span>'
            f'<span>{box(k + ".once", "Once a fight")}</span><span>{box("", "Used")}</span></div></div>')


STATUSES = ("Bleeding Blinded Concealed Dazed Disarmed Exposed Hatred Immobile Overextended "
            "Pacified Poisoned Prone Sealed Stunned Vulnerable Weakened").split()
ACTIONS = "Force Finesse Endure Sneak Travel Sense Study Sway Command Make".split()
ATTRS = "Might Grace Wits Presence Guile Resolve".split()


def rows(prefix, n):
    return "".join(f'<div class="nr"><span class="line nm">{v(f"{prefix}{i}")}</span>'
                   f'<span class="line">{v(f"{prefix}{i}.text")}</span></div>' for i in range(1, n + 1))


def page1():
    return f'''
<section class="page play">
<header><div class="name"><span class="line">{v("name")}</span><span class="lbl">Name</span></div>
{field("Path", "path", 1)}{field("Discipline", "disc", 1.5)}{field("Tier", "tier", .5)}
<div class="brand">Kill Six<br>Billion Demons</div></header>

<div class="top">
{stat("Defense", "def", "to hit you")}{stat("Guard", "guard", "Flame to Strike you")}{stat("Damage", "edge", "added to each hit")}{stat("Armor", "armor", "off each hit")}{stat("To hit", "hit", "added to the d20")}
<div class="hp"><div class="hp-now"><b>HP</b><small>now</small></div>
<div class="hp-side"><div><span class="line">{v("hp")}</span><small>max</small></div><div><span class="line">{v("bloodied")}</span><small>bloodied</small></div></div></div>
<div class="hp vig"><div class="hp-now"><b>Vigor</b><small>now</small></div>
<div class="hp-side"><div><span class="line">{v("vigor")}</span><small>max</small></div></div></div>
</div>

<div class="state">
<div class="ticks">
<div><b>Wounds</b><span>{box()*4}</span><small>each locks ¼ of your HP</small></div>
<div><b>Scar</b><span>{box()}</span><small>once a session, stay at 1 HP</small></div>
<div><b>Interrupt</b><span>{box()}</span><small>back when your turn starts</small></div>
</div>
<div class="convs">{h("Convictions", "+1 Flame, once a round")}
<div class="cv"><small>Major</small><span class="line">{v("conv1")}</span></div>
<div class="cv"><small>Minor</small><span class="line">{v("conv2")}</span></div>
<div class="cv"><small>Minor</small><span class="line">{v("conv3")}</span></div></div>
<div class="stats15">{h("Statuses")}<div class="chips">{"".join(f"<span>{box('', s)}</span>" for s in STATUSES)}</div></div>
</div>

<div class="burn">
<div class="tr-head"><h3>Flame</h3><small>Press +2 · each turn +1 (Tier III +2, Tier V +3) · 2 over ten = 1 Halo</small><span class="start">Start at <span class="line">{v("flame0")}</span></span></div>
{track("flame", {})}
<div class="tr-head"><h3>Halo</h3><small>+1 for each action you spend Flame on · after a fight −2, to 5 at most</small><span class="start">Start at <span class="line">{v("halo0")}</span></span></div>
{track("halo", {1: "Spark", 3: "Halo", 6: "Body-flame", 10: "Golden"})}
<div class="lit-row">
<div class="glow a"><b>Always on · Origin</b>{lines("lit1", 3)}</div>
<div class="glow b"><b>From 3 · Discipline</b>{lines("lit3", 3)}</div>
<div class="glow c"><b>From 6 · Signature</b><small class="r">then Halo drops to 0 (from 10: to 5)</small>{lines("lit6", 3)}</div>
</div></div>

<div class="traits">
<div class="panel">{h("Core trait")}{lines("core", 3)}</div>
<div class="panel">{h("Path mechanic", "once a round")}{lines("pathm", 2)}
<div class="will"><small>Will die (Art)</small>{"".join(f"<i>{i}</i>" for i in range(1, 7))}</div></div>
<div class="panel">{h("Stance", "changing takes an action")}{lines("stance", 2)}
<div class="cv"><small>Others</small><span class="line">{v("stances")}</span></div></div>
</div>

<div class="load">{h("Your six actions", "chosen between fights · abilities, techniques or spells")}
<div class="cards">{"".join(card(i) for i in range(1, 7))}</div></div>

<div class="always">
<div>{h("Interrupts", "one a round · no slot")}{rows("int", 4)}</div>
<div>{h("Passives", "always on")}{rows("pas", 4)}</div>
<div class="comp">{h("Companion", "crew, beast or mount")}
<div class="cv"><small>Name</small><span class="line">{v("comp")}</span></div>
<div class="cv"><small>Lackeys</small><span class="six">{box()*9}</span></div>
<div class="cv"><small>HP</small><span class="line"></span><small>Def</small><span class="line"></span><small>Dmg</small><span class="line"></span><small>Threshold</small><span class="line">{v("thr")}</span></div>
{lines("comp.text", 1)}</div>
</div>

<div class="skills">
<div class="acts">{h("Actions", "roll action + Attribute dice, read the highest: 6 success · 5 at a cost · 1–4 goes wrong · the line is for a specialty, +1 die")}
<div class="actg">{"".join(f'<div><b>{a}</b>{dots(a)}<span class="line">{v(a + ".spec")}</span></div>' for a in ACTIONS)}</div></div>
<div class="attrs">{h("Attributes")}{"".join(f'<div><b>{a}</b>{dots(a)}</div>' for a in ATTRS)}</div>
</div>
</section>'''


# ------------------------------------------------------------------ page 2

SUMS = [
    ("Defense", ["Path base", "shield +1", "other"]),
    ("Guard", ["2 + Tier", "Breath +1", "other"]),
    ("Damage", ["Tier", "weapon", "Edge +Tier"]),
    ("Armor", ["Path", "armour", "other"]),
    ("Max HP", ["Path base", "4 × Tier", "other"]),
    ("Vigor max", ["¼ max HP", "other"]),
    ("Start Flame", ["Tier − 1", "other"]),
    ("Debt limit", ["3 + Tier", "other"]),
]


# a short form of the table in characters.md
PERKS = [
    ("Might", "Damage dice: a 1 or 2 counts as 3.", "Each 6 adds a die."),
    ("Grace", "Roll your first missed Strike again.", "The first Strike to hit you deals half."),
    ("Wits", "An extra action on your first turn.", "And on your second."),
    ("Presence", "Start at Halo 1.", "Once it reaches 3, it can’t drop below 3 that fight."),
    ("Guile", "Your first gambit on each foe can’t miss.", "Nor your first Strike on each."),
    ("Resolve", "The first status from a foe doesn’t take.", "Once a fight, stay up unhurt to the end of your next turn, then fall."),
]


def sums():
    out = ""
    for name, parts in SUMS:
        cells = "<i>+</i>".join(f'<span><span class="line">{v(f"{name}.{i}")}</span><small>{p}</small></span>'
                                for i, p in enumerate(parts))
        out += f'<div class="sum"><b>{name}</b><span class="tot">{v(name)}</span><i>=</i>{cells}</div>'
    return out


def ability(i):
    k = f"ab{i}"
    return (f'<div class="ab"><span class="line">{v(k)}</span>'
            + "".join(f'<span class="tk">{box(f"{k}.{t}.x")}<span class="line">{v(f"{k}.{t}")}</span></span>'
                      for t in "ABM") + "</div>")


def tree(label, key):
    grid = '<div></div>' + "".join(
        f'<div class="th"><span class="line">{v(f"{key}.b{b}")}</span><small>Branch {b}</small></div>' for b in (1, 2, 3))
    for tier, n in (("I", 2), ("II", 3), ("III", 2), ("IV", 2)):
        for r in range(n):
            grid += f'<div class="tier{" first" if r == 0 else ""}">{tier if r == 0 else ""}</div>'
            for b in (1, 2, 3):
                k = f"{key}.{tier}{r}{b}"
                grid += f'<div class="node{" first" if r == 0 else ""}">{box(k)}<span class="line">{v(k)}</span></div>'
    return (f'<div class="tree"><div class="tree-head"><span class="line">{v(key)}</span><small>{label}</small></div>'
            f'<div class="node wide">{box(key + ".form")}<b>Form</b><span class="line">{v(key + ".form")}</span></div>'
            f'<div class="tg">{grid}</div>'
            f'<div class="node wide">{box(key + ".cap")}<b>Capstone (Tier V)</b><span class="line">{v(key + ".cap")}</span></div></div>')


def rung(tier, key, xp, items):
    return (f'<div class="rung"><div class="rt"><b>{tier}</b><small>{xp}</small></div>'
            + "".join(f"<div>{box(f'{key}.{i}')}<span>{t}</span></div>" for i, t in enumerate(items)) + "</div>")


def page2():
    ladder = (
        rung("I", "r1", "12 XP to start", ["Core trait", "Halo active, Signature", "2 abilities"])
        + rung("II", "r2", "about 25 XP", ["Core trait upgrade*", "1 ability"])
        + rung("III", "r3", "about 62 XP", ["Halo active upgrade*", "1 ability"])
        + rung("IV", "r4", "about 100 XP", ["1 mastery, free", "1 ability"])
        + rung("V", "r5", "about 150 XP", ["1 ability", "Masteries for XP"]))
    costs = [("Tree node", "Tier + 2"), ("Keystone", "Tier + 4"), ("Relic power", "Tier + 2"), ("Ability", "3"),
             ("Talent", "2"), ("Mastery (Tier V)", "6"), ("Word of the Art", "3"), ("Action dot", "3"),
             ("Specialty", "2"), ("Merit dot", "3"), ("Attribute dot", "6")]
    return f'''
<section class="page build">
<header><div class="ptitle">Build</div>{field("Origin", "origin", 1)}{field("Nature", "nature", 1)}{field("Creed", "creed", 1)}{field("Lineage (X ten Y)", "lineage", 1.3)}</header>

<div class="three">
<div class="panel">{h("Origin and Nature")}<div class="cv"><small>In fights</small></div>{lines("adv1", 2)}<div class="cv"><small>Outside fights</small></div>{lines("adv2", 2)}<div class="cv"><small>What sets off your Nature</small></div>{lines("nat", 2)}</div>
<div class="panel">{h("Gear")}{field("Weapon · size · tags", "weapon")}{field("Armour", "armour")}{field("Relic", "relic")}<div class="cv"><small>Relic powers and bag</small></div>{lines("bag", 3)}</div>
<div class="panel">{h("Your numbers")}<div class="sums">{sums()}</div></div>
</div>

<div class="perks">{h("Attribute perks in a fight", "the first at 3 dots · the second at 5, from Tier III")}<div class="pk">{"".join(f'<p><b>{a}</b> {p3} <i>{p5}</i></p>' for a, p3, p5 in PERKS)}</div></div>

<div>{h("Each Tier", "tick what you have · your GM says when you climb · Tiers II to V also give 1 action dot and 1 specialty")}
<div class="ladder">{ladder}</div>
<p class="foot">* Edge Disciplines don't have these. Some of their abilities do the same job, and the ones marked “from rung 2” open at Tier II.</p></div>

<div class="abil">{h("Discipline abilities")}
<div class="ab head"><small>Ability</small><small>Talent A · 2 XP</small><small>Talent B · 2 XP</small><small>Mastery · 6 XP, needs both talents</small></div>
{"".join(ability(i) for i in range(1, 9))}</div>

<div class="xp">{h("Experience")}
<div class="xprow">{field("Earned", "xp1")}{field("Spent", "xp2")}{field("Left", "xp3")}
<div class="costs">{"".join(f"<span>{n} <b>{c}</b></span>" for n, c in costs)}</div></div></div>

<div class="trees">{tree("Main style, or Words of the Art", "t1")}{tree("Second style or companion art", "t2")}</div>

<div class="three last">
<div class="panel">{h("Merits", "1 to 3 each")}{"".join(f'<div class="cv"><span class="line">{v(f"merit{i}")}</span>{dots(f"merit{i}.n", 3)}</div>' for i in range(1, 5))}</div>
<div class="panel">{h("Debt", "at your limit, every roll takes a curse")}<div class="debt">{box()*11}</div><div class="cv"><small>Owed to</small><span class="line">{v("owed")}</span></div>
{h("Key")}<div class="cv"><small>Name</small><span class="line">{v("key")}</span><small>Voices</small><span class="line short"></span><small>Domain</small><span class="line"></span></div></div>
<div class="panel">{h("Scars carried", "one clears each Tier")}{lines("scars", 2)}{h("Teachers and manuals")}{lines("teach", 1)}</div>
</div>
</section>'''


# --------------------------------------------------------------- reference

def table(rowset, cls=""):
    return f'<table class="{cls}">' + "".join(
        "<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rowset) + "</table>"


def reference():
    dice = ["1", "2", "1d6", "1d6+1", "1d6+2", "2d6", "2d6+1", "2d6+2", "3d6", "3d6+1"]
    return f'''
<section class="page ref">
<header><div class="ptitle">Reference card</div><div class="brand">Kill Six<br>Billion Demons</div></header>
<div class="cols">
<div>
<div class="panel">{h("Your turn")}
<ol><li><b>Gain Flame:</b> 1 (Tier III–IV: 2, Tier V: 3). Your interrupt comes back.</li>
<li><b>Move</b> one range band, free.</li>
<li><b>Take two actions</b>, never the same one twice. At most one Press and one Strike. A gambit is your Strike, but Feint is your Press.</li></ol></div>
<div class="panel">{h("Actions anyone can take")}{table([
        ("Press", "No roll. +2 Flame, and the foe has −1 Guard until a Strike lands on it"),
        ("Strike", "Wager Flame to hurt a foe (see below)"),
        ("Rush", "Press + Move. Charge one band and Press at Close for 1 more Flame. −2 Defense until your next turn"),
        ("Sprint", "Move one more band"),
        ("Withdraw", "Action + Move. Leave a foe at Close"),
        ("Guard Up", "+2 Defense until your next turn"),
        ("Ready", "Uses your Press. Press the foe you name when it comes into your reach, or attacks you from there"),
        ("Gather", "+1 Flame"),
        ("Hide", "In Concealment only. You become Concealed"),
        ("Aim", "Action + Move. +1 boon on your next ranged Strike this turn at Short or further"),
        ("Rescue", "3 Flame. An ally at Close is back at ¼ HP")])}</div>
<div class="panel">{h("Strike")}
<ol><li><b>Wager</b> Flame, at least the foe's Guard. Wagering all of it is <b>Declared</b>.</li>
<li><b>Roll</b> d20 + to hit against its Defense.</li>
<li><b>Hit:</b> roll the dice below + your damage bonus − its Armor. Total of 20 or more: + Tier. Declared: + Tier.</li>
<li><b>Miss:</b> lose 1 Flame, or all of it if Declared.</li></ol>
<table class="dice"><tr><th>Wager</th>{"".join(f"<th>{i}</th>" for i in range(1, 11))}</tr><tr><td>Roll</td>{"".join(f"<td>{d}</td>" for d in dice)}</tr></table>
<p><b>Boons and curses</b> cancel out. Roll a d6 for each one left and use the highest: add it for boons, take it off for curses.</p>
<p><b>Scale:</b> a boon for each Tier you are above your target, or a curse for each Tier below, up to three.</p></div>
<div class="panel">{h("Clash", "your interrupt, when a Strike targets you")}
<p>Before the roll, wager any Flame against theirs. The higher wager wins.</p>{table([
        ("You're higher", "The Strike stops, and you hit back if it's in reach: dice for the difference + damage bonus − Armor"),
        ("Equal", "The Strike stops"), ("They're higher", "The Strike hits, with no roll")])}</div>
<div class="panel">{h("At 0 HP")}
<p>You're down, and you take a <b>Wound</b>. Or, once a session, take a <b>Scar</b> and stay up at 1 HP. A fourth Wound takes you out of the story.</p></div>
</div>
<div>
<div class="panel">{h("Statuses", "until the end of your next turn, unless it says otherwise")}{table([
        ("Bleeding", "1 damage per action or interrupt. An action ends it"),
        ("Blinded", "Can't see past Close. A curse on attacks"),
        ("Concealed", "Attacks on you from Short or further take a curse. Ends when you attack"),
        ("Dazed", "Only one action. You can still move"),
        ("Disarmed", "Fight unarmed until you spend an action to get your weapon back"),
        ("Exposed", "One Strike ignores your Guard and Scale. Lasts a round"),
        ("Hatred", "A curse on attacks against anyone else"),
        ("Immobile", "Can't change band"),
        ("Overextended", "−2 Defense until your next turn"),
        ("Pacified", "A curse on Strikes and gambits. No Declared Strikes"),
        ("Poisoned", "1 damage a turn. An action ends it"),
        ("Prone", "+1 boon to attack you from Close. Standing up takes your move"),
        ("Sealed", "No interrupts and no Art"),
        ("Stunned", "No actions on your next turn, only your move. +1 boon to attack you"),
        ("Vulnerable", "+2 damage from every hit"),
        ("Weakened", "Your Strikes deal half damage")])}</div>
<div class="panel">{h("Gambits", "roll to hit · on a miss, lose 1 Flame")}{table([
        ("Feint 2", "Exposed. Uses your Press"),
        ("Shove 3", "Push one band. Smashing weapon: 2 Flame"),
        ("Unhorse 3", "A rider falls off, Prone. Reach or Hooked weapon: 2 Flame"),
        ("Disarm 3", "Hooked weapon. Disarmed"),
        ("Hook 3", "Flexible or Hooked weapon (Hooked: 2 Flame). Immobile"),
        ("Pull 2", "Pulling weapon. Drag one band closer"),
        ("Sweep 4", "Smashing weapon. Prone and Dazed")])}
<p>High Guile makes your gambits cheaper, to 1 at least. A push or pull into a hazard does 2 damage, or the hazard's own if that's worse.</p></div>
<div class="panel">{h("Range and cover")}{table([
        ("Close", "Arm's reach: swords and fists"), ("Short", "A few steps: reach, thrown, most spells"),
        ("Medium", "Shouting distance: bows, guns, some thrown weapons"), ("Long", "In sight: bows and guns"),
        ("Cover", "From Short or further: light +1 Defense, heavy +2, and no Presses. Full can't be attacked"),
        ("High ground", "+1 boon against foes below you")])}</div>
<div class="panel">{h("Halo", "+1 for each action you spend Flame on")}{table([
        ("1 to 2", "A spark: nothing yet"), ("3 to 5", "Your Discipline's Halo effect, or later if it says"),
        ("6 to 9", "Your Signature (Halo then drops to 0), capstones and Tier IV once-a-fight powers. The first attack each lower-Tier foe makes on you each round takes a curse. No stealth"),
        ("10", "A Signature drops you to 5, not 0")])}</div>
</div></div>
</section>'''


# ------------------------------------------------------------------- style

CSS = """
@font-face{font-family:Cinzel;src:url(FONTS/cinzel.woff2);font-weight:400 900}
@font-face{font-family:Inter;src:url(FONTS/inter.woff2);font-weight:100 900}
@font-face{font-family:Hand;src:url(HAND)}
:root{--paper:#f4eee2;--ink:#1a1416;--red:#8a2a18;--teal:#17685e;--rule:#8b7f76;--mute:#5d524c}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:7.6pt/1.25 Inter,sans-serif;color:var(--ink)}
.page{width:var(--w);height:var(--h);background:var(--paper);border:.6mm solid var(--red);border-radius:1.2mm;
 padding:2.6mm 3.2mm;display:flex;flex-direction:column;gap:1.7mm;overflow:hidden;break-after:page}
.page:last-child{break-after:auto}
small{font-size:6.2pt;color:var(--mute);font-weight:400}
h3{font:700 8.6pt/1.1 Cinzel,serif;color:var(--red);text-transform:uppercase;letter-spacing:.03em}
h3 small{font:400 6.4pt/1.1 Inter,sans-serif;text-transform:none;letter-spacing:0;margin-left:1.4mm}
.line{display:block;border-bottom:.2mm solid var(--rule);min-height:4.6mm;flex:1;min-width:0;position:relative;white-space:nowrap}
.lbl{font-size:5.9pt;font-weight:700;color:var(--teal);text-transform:uppercase;letter-spacing:.05em}
.f{display:flex;flex-direction:column;min-width:0}.f .line{flex:none}
.box{display:inline-block;width:2.9mm;height:2.9mm;border:.3mm solid var(--ink);border-radius:.5mm;background:#fff;vertical-align:-.5mm;margin-right:.9mm;flex:none}
.dot{display:inline-block;width:2.7mm;height:2.7mm;border:.3mm solid var(--ink);border-radius:50%;background:#fff;margin-right:.5mm}
.box.x,.dot.x{background:#1f3f8f}
.dots{white-space:nowrap;line-height:0}
.panel{background:#fff;border:.3mm solid var(--teal);border-radius:1mm;padding:1.1mm 1.6mm 1.3mm;min-width:0}
.lines{--lh:4.9mm;height:calc(var(--n)*var(--lh));position:relative}
.lines hr{border:0;border-bottom:.2mm solid var(--rule);height:var(--lh)}
.ink{font:9.6pt/1 Hand,cursive;color:#1f3f8f}
.line .ink{position:absolute;left:.5mm;bottom:.3mm;white-space:nowrap}
.lines .ink{position:absolute;inset:0 0 auto;font-size:9pt;line-height:var(--lh)}
.cv{display:flex;align-items:flex-end;gap:1mm;margin-top:.5mm}
.cv small{color:var(--teal);font-weight:700}

header{display:flex;gap:3mm;align-items:flex-end;border-bottom:.8mm solid var(--red);padding-bottom:1.2mm}
.name{flex:3}.name .line{min-height:7.4mm}.name .ink{font-size:16pt}.name .lbl{display:block}
.brand{font:800 8.4pt/1.15 Cinzel,serif;color:var(--red);text-transform:uppercase;text-align:right}
.ptitle{font:800 17pt/1 Cinzel,serif;color:var(--red);text-transform:uppercase;margin-right:2mm;flex:none}
.ref header{justify-content:space-between}

.top{display:grid;grid-template-columns:repeat(5,1fr) 2.3fr 1.55fr;gap:1.6mm}
.stat,.hp{background:#fff;border:.45mm solid var(--red);border-radius:1.2mm;height:16.5mm}
.stat{display:flex;flex-direction:column;align-items:center}
.stat .val{flex:1;display:flex;align-items:center}.stat .ink{font-size:20pt}
.stat b,.hp-now b{font:700 7.6pt/1.1 Cinzel,serif;color:var(--red);text-transform:uppercase}
.stat small{font-size:5.4pt;margin-bottom:.5mm;white-space:nowrap}
.hp{display:flex;border-width:.7mm}.hp-now{flex:1;padding:.6mm 1.2mm}.hp-now small{margin-left:.8mm}
.hp-side{width:10.5mm;border-left:.3mm solid var(--red);display:flex;flex-direction:column;text-align:center}
.hp-side div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;padding:0 .8mm}
.hp-side .line{flex:1;border:0;min-height:0}.hp-side small{font-size:5.4pt}
.hp-side div+div{border-top:.3mm solid var(--red)}.hp-side .ink{left:0;right:0;text-align:center;font-size:12pt}
.vig{border-color:var(--teal)}.vig .hp-side{border-color:var(--teal)}.vig b{color:var(--teal)!important}

.state{display:grid;grid-template-columns:52mm 1fr 73mm;gap:3.4mm}
.ticks{display:flex;flex-direction:column;justify-content:space-between}
.ticks div{display:grid;grid-template-columns:15mm 1fr;align-items:center}.ticks span{white-space:nowrap}
.ticks .box{width:4mm;height:4mm;margin-right:1.4mm}.ticks small{grid-column:1/-1;margin-top:-.2mm}
.chips{display:grid;grid-template-columns:repeat(3,auto);gap:.75mm 2mm;margin-top:.8mm;white-space:nowrap}

.tr-head{display:flex;align-items:baseline;gap:2mm;margin-bottom:.5mm}
.start{margin-left:auto;display:flex;align-items:flex-end;font-size:6.6pt;font-weight:700;color:var(--teal);gap:1mm}.start .line{width:9mm;flex:none;min-height:3.6mm}
.track{display:grid;grid-template-columns:repeat(11,1fr);gap:1mm;margin-bottom:1.2mm}
.tc{background:#fff;border:.45mm solid var(--red);border-radius:1mm;height:9mm;position:relative}
.tc b{position:absolute;left:1mm;top:.5mm;font:800 10pt/1 Cinzel,serif;color:var(--red)}
.tc small{position:absolute;right:.8mm;bottom:.4mm;font-size:5.2pt;font-weight:700;color:var(--teal);text-transform:uppercase}
.halo{margin-bottom:0}.halo .tc{border-color:var(--teal)}.halo .tc b{color:var(--teal)}
.halo .tc.lit{background:#e3efe9}.halo .tc.full{background:#f6dfa9;border-color:#a87614}.halo .full b,.halo .full small{color:#7b530a}
.lit-row{display:grid;grid-template-columns:repeat(11,1fr);gap:1mm}
.glow{background:#fff;border:.45mm solid var(--teal);border-top:0;border-radius:0 0 1mm 1mm;padding:1mm 1.4mm;margin-top:-.3mm}
.glow>b{font-size:6.8pt;color:var(--teal)}.glow .lines{margin-top:-.2mm}
.glow.a{grid-column:1/4}.glow.b{grid-column:4/7;background:#e3efe9}.glow.c{grid-column:7/12;background:#f6dfa9;border-color:#a87614}
.glow.c>b,.glow.c small{color:#7b530a}.r{float:right}

.traits{display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:1.6mm}
.will{display:flex;gap:.7mm;align-items:center;margin-top:1mm}.will small{margin-right:auto;color:var(--teal);font-weight:700}
.will i{width:4mm;height:3.7mm;border:.25mm solid var(--ink);border-radius:.6mm;text-align:center;font:600 6.4pt/3.3mm Inter}

.load{flex:1;display:flex;flex-direction:column;min-height:0}
.cards{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:1.6mm;margin-top:.8mm;min-height:0}
.card{background:#fff;border:.5mm solid var(--red);border-radius:1.4mm;display:flex;flex-direction:column;overflow:hidden;min-height:0}
.card-top{display:flex;align-items:stretch;background:#f7e6df;border-bottom:.3mm solid var(--red);height:6.6mm;flex:none}
.card-top .n{width:5.4mm;background:var(--red);color:#fff;font:800 10pt/6.4mm Cinzel,serif;text-align:center}
.card-top .line{border:0;height:100%}.card-top .ink{font-size:12pt;left:1.4mm;bottom:1mm}
.cost{width:9.5mm;border-left:.3mm solid var(--red);background:#fff;position:relative;text-align:center}
.cost small{position:absolute;left:0;right:0;bottom:0;font-size:4.8pt;font-weight:700;color:var(--red);text-transform:uppercase;line-height:1.1}
.slots{display:flex;justify-content:space-between;padding:.9mm 1.2mm .3mm;font-size:5.9pt;font-weight:600;flex:none}
.slots .box,.card-foot .box{width:2.2mm;height:2.2mm;margin-right:.45mm;vertical-align:-.35mm;border-width:.25mm}
.lines.fill{flex:1;height:auto;margin:0 1.4mm;min-height:0;overflow:hidden}
.card-foot{display:flex;gap:2mm;align-items:flex-end;padding:0 1.4mm .8mm;font-size:5.9pt;color:var(--mute);flex:none}
.card-foot>span:first-child{flex:1;display:flex;align-items:flex-end;gap:1mm}.card-foot .line{min-height:4mm}

.always{display:grid;grid-template-columns:1fr 1fr 48mm;gap:3.4mm}
.nr{display:flex;gap:1.2mm}.nr .nm{flex:0 0 19mm}.nr .line,.comp .line{min-height:4.7mm}.nr .ink{font-size:7.6pt}
.six .box{margin-right:.4mm;width:2.7mm;height:2.7mm}.comp .cv{margin-top:0}
.skills{display:grid;grid-template-columns:1fr 34mm;gap:3.4mm;border-top:.45mm solid var(--red);padding-top:1.2mm}
.actg{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(5,auto);grid-auto-flow:column;gap:0 4mm}
.actg div,.attrs div{display:flex;align-items:flex-end;gap:1mm}.actg b{width:14.5mm}.actg .line{min-height:4.4mm}
.actg .dots,.attrs .dots{padding-bottom:.5mm}.attrs b{flex:1}.attrs div{padding-top:.45mm;height:3.65mm}.attrs h3{margin-bottom:.4mm}

.pk{display:grid;grid-template-columns:repeat(3,1fr);gap:.4mm 3mm}.pk p{margin:0;font-size:6.6pt;line-height:1.25}.pk i{font-style:normal;color:var(--red)}
.three{display:grid;grid-template-columns:1fr 1fr 1.12fr;gap:1.6mm}
.sum{display:flex;align-items:flex-end;gap:.7mm;height:5.5mm}.sum>b{width:15.5mm;font-size:6.8pt;padding-bottom:1.7mm}
.sum i{font-style:normal;padding-bottom:1.6mm;color:var(--mute)}.sum>span{flex:1;min-width:0}
.sum .tot{flex:0 0 8mm;height:4.6mm;border:.35mm solid var(--red);border-radius:.6mm;margin-bottom:1mm;text-align:center}
.sum .line{min-height:3.6mm}.sum small{display:block;font-size:4.7pt;line-height:1.1;padding-top:.35mm;text-align:center;white-space:nowrap}
.sum .ink{font-size:8.6pt}.sum .line .ink{left:0;right:0;text-align:center;bottom:0}
.panel .f .line{min-height:4.4mm}
.ladder{display:grid;grid-template-columns:1.15fr repeat(4,1fr);gap:1.2mm;margin-top:.8mm}
.rung{background:#fff;border:.35mm solid var(--red);border-radius:1mm;padding:.8mm 1.2mm;font-size:6.8pt;line-height:1.5}
.rung>div{display:flex;align-items:center}.rung .rt{justify-content:space-between}.rt b{font:800 9.5pt/1.1 Cinzel,serif;color:var(--red)}
.foot{font-size:6.2pt;color:var(--mute);margin-top:.5mm}
.ab{display:grid;grid-template-columns:1.1fr 1fr 1fr 1fr;gap:2mm}.ab .line{min-height:4.7mm}
.ab.head small{color:var(--teal);font-weight:700;margin-bottom:-1mm}.tk{display:flex;align-items:flex-end}.ab .ink{font-size:8.6pt}
.xprow{display:flex;gap:2mm;align-items:flex-end}.xprow>.f{flex:0 0 13mm!important}
.costs{flex:1;display:flex;flex-wrap:wrap;gap:.7mm 3mm;font-size:6.8pt;color:var(--mute);margin-left:1mm}.costs b{color:var(--red)}
.trees{display:grid;grid-template-columns:1fr 1fr;gap:1.6mm;flex:1;min-height:0}
.tree{background:#fff;border:.35mm solid var(--teal);border-radius:1mm;padding:.8mm 1.4mm 1.3mm;display:flex;flex-direction:column}
.tree small{color:var(--teal);font-weight:700}
.node{display:flex;align-items:flex-end;min-width:0}.node.wide{gap:1mm;margin-top:.5mm}.node .box{width:2.5mm;height:2.5mm;margin-right:.7mm}
.tg{flex:1;display:grid;grid-template-columns:4.5mm 1fr 1fr 1fr;grid-template-rows:auto;grid-auto-rows:minmax(4.1mm,1fr);column-gap:1.8mm}
.tg .line{min-height:4.1mm}.tg .ink{font-size:7.8pt}.tier{font:800 7.6pt/1 Cinzel,serif;color:var(--red);align-self:end}
.th .line{font-weight:700}
.last .panel{border-color:var(--red)}.last h3+div{margin-top:.3mm}.debt{margin:1mm 0 .4mm;white-space:nowrap}.last .cv+h3{margin-top:1mm}.last .lines+h3{margin-top:1mm}
.short{flex:0 0 7mm!important}.cv .dots{padding-bottom:.4mm}

.ref{font-size:var(--rf);line-height:1.27}.cols{display:grid;grid-template-columns:1fr 1fr;gap:2.4mm;flex:1}
.cols>div{display:flex;flex-direction:column;gap:1.8mm;justify-content:space-between}
.ref .panel{padding:1.4mm 2mm}.ref h3{font-size:9.4pt;margin-bottom:.6mm}.ref ol{padding-left:4mm}.ref p{margin-top:.7mm}
.ref table{border-collapse:collapse;width:100%}.ref td{vertical-align:top;padding:.28mm 0;border-top:.15mm solid #d9cfc0}
.ref .cols>div:first-child td{padding-top:.55mm;padding-bottom:.55mm}.ref tr:first-child td{border-top:0}.ref td:first-child{font-weight:700;color:var(--red);white-space:nowrap;padding-right:2mm;width:1%}
.ref .dice{table-layout:fixed}.ref .dice td,.ref .dice th{border:.2mm solid var(--rule);text-align:center;font-size:6.7pt;padding:.4mm 0!important;width:auto;white-space:nowrap}
.ref .dice{margin:1mm 0}.ref .dice th:first-child,.ref .dice td:first-child{width:10mm!important}
"""

SAMPLE = {
    "name": "Mathra", "path": "Edge", "disc": "Cutter", "tier": "II", "def": 10, "guard": 4, "edge": "+5", "armor": 0,
    "hit": "+1", "hp": 18, "bloodied": 9, "vigor": 4, "flame0": 1, "halo0": 0,
    "conv1": "I will master the cut", "conv2": "Never strike a beggar", "conv3": "Maya was right",
    "lit1": "Try Again: when my Strike misses, I keep all the Flame I wagered.",
    "lit3": "Hair-Fine Edge: my Strikes ignore 1 Armor.",
    "lit6": "Final Slash (Strike): can't be clashed, always gets One Cut's bonus. If it hits, it's a crit.",
    "core": "One Cut: my first Strike each round gets +1 damage.",
    "pathm": "Opening: a foe I can see misses anyone, +1 Flame.",
    "stance": "First Cut: ignore 1 Armor. One Strike a turn.", "stances": "",
    "card1.name": "Draw and Cut", "card1.Press": 1, "card1.Strike": 1, "card1.range": "Close",
    "card1.text": "Press and Strike as one action. Wager 4 at most. +1 to hit. Then sheathe (action) before I use it again.",
    "card2.name": "Through Many", "card2.Strike": 1, "card2.cost": 1, "card2.range": "Close",
    "card2.text": "If it hits, one other foe in the band takes damage equal to my damage bonus, if the roll beats its Defense too. Ignores Armor.",
    "card3.name": "Sever", "card3.Free": 1, "card3.cost": 3, "card3.range": "Self",
    "card3.text": "End one status or other ongoing effect on me.",
    "card4.name": "Through the Guard", "card4.Strike": 1, "card4.range": "Close",
    "card4.text": "Once against each foe: Strike at its Guard −2, with +2 damage.",
    "int1": "Parting Cut", "int1.text": "Foe Withdraws from Close: Strike it",
    "pas1": "Clean Line", "pas1.text": "Press: a stack. Strike: +1 dmg each",
    "pas2": "Half-Step", "pas2.text": "After a Press, move one band free",
    "pas3": "Edge of Intent", "pas3.text": "Declared: ignore 1 more Armor",
    "pas4": "Royalty", "pas4.text": "Declared Strike hits: +2 Flame",
    "Force": 1, "Finesse": 3, "Finesse.spec": "sword tricks", "Sense": 1, "Study": 1, "Study.spec": "old styles", "Travel": 1,
    "Might": 1, "Grace": 3, "Wits": 2, "Presence": 2, "Guile": 1, "Resolve": 3,
}


def doc(body, w, hh):
    css = CSS.replace("FONTS", FONTS.as_uri()).replace("HAND", (HERE / "hand.ttf").as_uri())
    return (f'<!doctype html><html lang="en"><meta charset="utf-8"><title>Character sheet</title>'
            f'<style>@page{{size:{w + 14}mm {hh + 14}mm;margin:7mm}}:root{{--rf:{9 if hh > 280 else 8.45}pt;--w:{w}mm;--h:{hh - .2}mm}}{css}</style>{body}</html>')


def main(out, site=False):
    global DATA
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    for size, (w, hh) in {"a4": (210 - 14, 297 - 14), "letter": (215.9 - 14, 279.4 - 14)}.items():
        DATA = {}
        (out / f"character-sheet-{size}.html").write_text(doc(page1() + page2(), w, hh))
        (out / f"reference-card-{size}.html").write_text(doc(reference(), w, hh))
        DATA = SAMPLE
        (out / f"filled-example-{size}.html").write_text(doc(page1(), w, hh))
    subprocess.run(["node", str(HERE / "pdf.js"), str(out)], check=True)
    if site:
        dest = HERE.parents[1] / "docs/assets/sheet"
        dest.mkdir(parents=True, exist_ok=True)
        for size in ("a4", "letter"):
            for name in ("character-sheet", "reference-card"):
                shutil.copy(out / f"{name}-{size}.pdf", dest)
        for name in ("character-sheet-a4-1", "character-sheet-a4-2", "reference-card-a4-1"):
            shutil.copy(out / f"{name}.png", dest / (name.replace("-a4", "") + ".png"))


if __name__ == "__main__":
    main(sys.argv[1], "--site" in sys.argv)
