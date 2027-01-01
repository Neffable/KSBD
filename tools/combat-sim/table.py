"""Table-style mock fights for the KSBD draft rules (docs/rules/simulated-playtest.md).

The other scripts here test the bare engine (sim.py), flat tree numbers
(builds.py) and the compendium's stat blocks (compendium.py). This one plays a
fight the way a table would: real parties built with the creator's rules, their
Discipline abilities, tree nodes, Halo, Signatures, Declare, clashes of wills,
interrupts, statuses, Flame and range bands, against compendium foes with their
moves. It writes a readable battle log for one fight, or runs thousands for
win rates, and counts how many choices each turn offers.

Run: python3 tools/combat-sim/table.py log <encounter> [seed]   (one fight, logged)
     python3 tools/combat-sim/table.py scale [N]                 (every encounter, both parties)
     python3 tools/combat-sim/table.py targets [N]               (win rate and HP left against the targets in foes.md)
     python3 tools/combat-sim/table.py variants [N]              (rules readings compared)
     python3 tools/combat-sim/table.py list                      (encounters)

Simplifications (also listed on the playtest page):
- Range bands are one line: each creature has a band number, and two creatures
  are at Close when they share a band. A melee scrum puts most of a fight at
  one band, which is how most table fights end up anyway.
- RULES['foe_text'] gives foes their moves and RULES['foe_range'] their reach and
  movement. Results from 22 to 28 December 2026 had neither (playtest.md, "Foes
  that use their moves"); set both to False to compare with them.
- Foe moves come from the same reading of the stat blocks as play mode's
  (foe_moves.py, which lists what is left out) and are played by a
  simple GM: press, then strike once Flame covers Guard; targets are picked at
  random among the closest. Foes get the full-party changes from foes.md
  (a quarter more HP, +Tier to hit, +sim.FOE_BONUS x Tier damage); RULES has the knobs.
- A Scar is once a session; a session is taken to be about two fights, so a
  character has an unused Scar in half of their fights (RULES['scar_ready']).
- Out-of-combat effects, terrain tricks, illusions, traps and once-a-story
  powers are left out. Features of the field are off by default; RULES has
  knobs for cover (ranged characters) and Difficult ground (the foes' band).
- Clashes follow combat.md: declared before the roll, the clasher bids just
  enough to tie, which cancels the Strike with no counter (foes clash 85% of
  the time they can, as in play mode), or one more when it can afford it and a
  counter would hurt: a win's counter-Strike is the winning margin + Edge -
  Armor, only within reach.
  Rush, Guard Up, Gather, Aim and Ready are played by simple rules in
  pc_policy. Half of all fights are a session's second fight, where Halo
  starts at last fight's end - 2, capped at 5.
- All sixteen Disciplines have kits (disciplines.py seats each on the party's
  characters). Minions on the party's side (the Boss's crew of Tier I Guild
  thugs, paper soldiers) are mobs that act on their owner's turn and that foes
  can attack. Features a Red Hand makes (high ground, cover, a hazard) sit at a
  band; a push into a hazard deals 2. TUNE holds the rules changed in the second
  Discipline pass, so a run can set the old readings.
- Elites and Legends build Halo like the party (RULES['foe_halo']): their
  Signature is ready at Halo 6 or when bloodied, and Halo 6+ shakes
  lower-Tier characters. Standard foes and mobs don't.
"""
import os
import random
import re
import statistics as st
import sys
import foe_moves
import sim
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'rules')
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}

# Rules readings that the text leaves open. The defaults are the ones the
# playtest page argues for; `variants` runs the others.
RULES = dict(
    pc_interrupts='round',  # 'round': one interrupt a round (current rule); 'turn': one in every turn (old rule)
    clash=True,             # use clashes of wills at all
    clash_autohit=True,     # the winner's Strike lands without a roll
    mob_attacks=1,          # attacks a mob makes on its turn (foes.md says 1)
    signature_halo=6,       # Halo needed for a Signature (old rule: 10)
    scar=True,              # a character may take a Scar instead of falling
    scar_ready=0.5,         # chance the Scar is still unused this session (1.0 = old once-a-fight rule)
    gambits='feint',        # 'feint': Feint is the only shared gambit (current); 'all': the old list of seven
    declare='allin',        # 'allin': a Strike that wagers all your Flame is Declared (current); 'choice': old rule
    nuke_halo=6,            # Halo needed for capstones and Tier IV once-a-fight actives (0 = no gate)
    outliers='fixed',       # 'fixed': Fold Away 2 Flame, SHATTER splits, Grit Teeth mastery Tier+2,
                            #          extra Strikes skip riders; 'old': as in the first playtest
    foe_moves=True,         # foes use the moves in their stat blocks
    gm='random',            # 'random': foes hit a random nearby character; 'focus': the most hurt one in reach
    foe_hp=1.25,            # multiplier on foe HP and mob bodies (foes.md: a quarter more)
    foe_hit=0,              # flat bonus on foe attack rolls (budget tests)
    foe_hit_T=1,            # foes add Tier x this to attack rolls (foes.md: their Tier)
    foe_edge=0,             # flat bonus on foe Strike damage (budget tests)
    foe_edge_T=sim.FOE_BONUS,  # foes add Tier x this to Strike damage (foes.md prints it in the damage bonus; it was 3)
    foe_hit_big=0,          # extra attack bonus for elites and Legends only (budget tests)
    sheathe=True,           # The Art of Cutting's sheathe nodes (Blade at Rest, Return to the Scabbard, Cut Before the Bow)
    clash_rule='margin',    # 'margin': clash before the roll, clasher bids enough to tie (a block) or win, counter-Strike =
                            #   winning margin + Edge - Armor and only if the attacker is in the clasher's reach
                            #   (combat.md); 'old': clasher bids its whole pool, needs Flame >= Guard, counter =
                            #   all of it + Edge - Armor at any range
    clash_tier=False,       # True: both sides of a clash also add their Tier (the rule until 29 December 2026)
    rush=True,              # Rush: +1 boon on the Press, then Overextended (-2 Defense until your next turn)
    basic=True,             # Guard Up, Gather, Ready and Aim (combat.md "Holding back")
    cover_foes=0,           # cover for ranged foes against attacks from Short or further: 0 none, 1 light, 2 heavy
    cover_pcs=0,            # the same for the party's ranged characters
    difficult='',           # '' none; 'leave': the foes' band is Difficult and leaving it costs a Sprint
                            #   (current rule); 'enter': entering it costs a Sprint (old rule)
    halo_carry=True,        # half of all fights are a session's second fight: Halo starts at last fight's - 2, max 5
    shaken=True,            # Halo 6+: the first attack each round from each lower-Tier enemy takes a curse
    foe_halo=True,          # elites and Legends build Halo like heroes (foes.md); mobs and standard foes don't.
                            #   Their Signature comes ready at Halo 6+ or when bloodied, whichever is first,
                            #   and drops Halo to 0 (to 5 from 10). False: the old rule, no foe Halo
    halo_tier=False,        # proposal, not a rule: Halo 6+ counts as one Tier higher for Scale
    guard_floor=0,          # Presses can't take Guard below this ('tier': the target's Tier)
    legend_window=True,     # a status on a Legend can't be cleared before it has lasted one of the Legend's turns (foes.md)
    foe_text=True,          # foes use the statuses, gambits, phases and Signatures in their stat blocks (False: only their numbers,
                            #   as every test between 22 and 28 December 2026 played them by accident)
    foe_range=True,         # foes use the reach and movement in their stat blocks: archers and guns keep their distance,
                            #   skirmishers step back after attacking, and a hero pays for a Withdraw to leave Close
)
for _kv in os.environ.get('RULES', '').split(','):  # RULES=foe_range=True python3 ..., as with TUNE below
    if '=' in _kv:
        _k, _v = _kv.split('=')
        if _k not in RULES:
            raise SystemExit(f'RULES has no setting {_k!r}')
        RULES[_k] = {'True': True, 'False': False}.get(_v, _v)
FIELD = (-1, 4)  # with foe_range: the bands there are, the party starting at 0 and foes at 2 or 3

RACES = ['Try Again', 'Black Flame', 'Cracked Shell', 'Blood in the Air', 'Too Big to Break', 'Long Limbs', 'Shed Mass', 'Crystal Heart', 'Many in One', 'Pounce']

# Experiments for the second Discipline pass (disciplines.py); TUNE_ENV lets a run set them.
TUNE = dict(
    # An Origin's benefit in fights (all gone from the rules on 1 January 2027), on level.py's Hero only: 'Try Again', or names joined by '+' (see RACES). '' = nobody has
    # one, so the Disciplines are compared on their own.
    race='',
    # How a human with Try Again fights. 'now': a Declared miss loses half their Flame, and they Declare when anyone would. 'always': the
    # same rule, but they Declare whenever they can. 'old' (until 1 January 2027): no miss lost anything, so they always did.
    again='now',
    # You can't parry a lie (31 December 2026): a Strike made with the Art can't be clashed, except by an Art Path hero, and no
    # interrupt in STOPS_ONLY_STEEL works on it. False: as any other Strike. foe_mages: the role whose foes fight with sorcery
    # ('artillery'), to test the heroes' side of it. '' = none, as nearly every foe in the compendium.
    cant_parry=True, foe_mages='',
    # Attribute perks (29 December 2026). True: a perk at 3 dots and another at 5 from Tier III, and a hero's best Attribute is
    # at 5 dots by Tier III. False: the old numbers (a dot above 2 moved HP, Defense, starting Flame, Halo, gambits or Vigor).
    # 'none', or names joined by '+' ('Heavy Hands+Iron Will'): level.py's Hero has exactly those perks, everyone else their own.
    perks=True,
    # What fills both hands (equipment.md, Hands), on level.py's Hero: '' a hand left empty, 'two' a Two-handed weapon (+1 damage),
    # 'shield' (+1 Defense), 'pair' a second weapon with Piercing (Strikes ignore 1 Armor), and 'oldshield' (-1 damage as well).
    hands='',
    # the Breath Disciplines help allies less and themselves more (29 December 2026)
    corona_ally=False,         # Corona also gives an ally within Short half as much vigor (before: True)
    corona_dmg=1,              # Corona: damage it adds to the Halo-Bearer's Strikes ('half': half their Tier, rounded up, was tried; before: 0)
    wash_ally='A',             # Vigor Wash gives allies within Short vigor only with talent 'A' (before: 'base', always, and to Medium with A)
    martyr_ally='B',           # Martyrdom works for an ally within Short only with talent 'B' (before: 'base', always, and to Medium with B)
    prayer_dmg=0,              # tried: damage Paradox Prayer adds to the Strikes it blesses
    bless_dmg=1,               # Blessing: damage it adds to the Mystic's next Strike ('half': half their Tier, rounded up, was tried; before: 0)
    bless_share='vigor',       # what Blessing's talent A gives the ally: the 'vigor' alone (before: 'all', the boon as well)
    stool_ally=False,          # Anything Is a Weapon also cancels a Strike against an ally at Close (before: True)
    stool_dmg=1,               # and how many times the Monk's Tier an attacker at Close takes (before: 0)
    lesson_a=2,                # Lesson by Pain's talent A: the damage it adds to the Master's next Strike this turn (before: 'student', 1 Flame for the student)
    master_dmg=0,              # tried: damage the Master's Strikes add against a foe they've attacked
    # smoothing the Boss, the Red Hand and the Word-Smith from Tier to Tier (29 December 2026)
    rally_cost=3,              # Flame Rally costs (before: 0)
    fist_dmg=2,                # damage Stone Fist adds (before: 'half' the Tier, rounded up)
    area_mobs='full',          # an area Strike deals full damage to a mob, even one that says half (before: 'half', as to anyone else). Here only Stone Fist's mastery
    fist_mastery='main',       # Stone Fist's mastery: the target takes full damage and the others in the Burst half (before: 'half', all of them)
    command='half',            # Command Presence adds half the Word-Smith's Tier, rounded up, to clashes of wills (before: 'boon', which the fights play as 2), and talent A gives 1 Halo for winning one
    # evening out three Disciplines from Tier to Tier (29 December 2026)
    words='tier',              # Words of Power: a Word adds Will or the Word-Smith's Tier, whichever is higher, and it drops to 1 (before: 'half', Will, which drops only to half)
    words_reset='tier',        # the Word-Smith's Will rider: dropping a foe raises the die by their Tier (before: 'max', to 6)
    silk_dmg=2,                # Platinum Silk: damage it adds to Strikes (before: 0)
    double_a='drain',          # Double's talent A: a foe that attacks the double loses 2 Flame (before: 'two', two doubles)
    lie_mastery='interrupt',   # Lovely Lie's mastery: once a fight it doesn't use the interrupt (before: 'both', and costs no Flame)
    dragon_cost=2,             # Flame Dragon Swallows the Mountain costs (before: 0, and it gave Flame equal to the foe's Tier)
    # leveling all sixteen without trees (28 December 2026)
    rescue='any',              # policy: 'any' character with a fallen ally within Short brings them back (before: 'breath', only the Breath Path and the Wall of Throne did, from any distance)
    fist_burst=2,              # policy: Stone Fist's mastery hits a Burst with this many foes in it (before: 3, while the target took only half as well)
    art_will='strike',         # Will can add its damage to any Strike of an Art character (before: '', only where an ability says so)
    white_def=2,               # Imperceptible Speed: Defense it gives (before: 0)
    white_shades=2,            # Shade Left Behind: how many attacks a round it curses (before: 1)
    cut_tier='half',           # Blink Strike and Space Cut deal half the Tier more, rounded up ('full': the Tier; before: '')
    cut_talents=True,          # Blink Strike A: +1 boon; Space Cut B: 2 more damage (before: False, Will, which every Strike can have now)
    writhe='once',             # Writhing Shadow Dazes each foe once a fight (before: 'always')
    slow_daze='once',          # Slow Time the same
    salt_weak='once',          # and Turn to Salt's Weakened
    pack_dmg=2,                # Pack Tactics: damage it adds, 1 more with the mastery (before: 1)
    way_vigor=3,               # Unstoppable: once a turn, when the Juggernaut Rushes, or pushes or drops a foe, it gains this many times its Tier in vigor (before: 0, see unst_vigor)
    body_hp=1,                 # Iron Body: HP it gives for each Tier (before: 0)
    # statuses that work once a fight on each foe, or cost Flame (28 December 2026); before: 'always', every time and free
    collide_daze='once',       # Collide's mastery Dazes
    edge_daze='once',          # the masteries of Mark the Throat and Trap Daze
    bottle_daze='once',        # Bottle to the Head Dazes
    tree_statuses='once',      # Cleave Bone (2 Flame), Paralysing Dose's Stun, Point of Pain (Dazed in place of Immobile). Before: 'always', where Point of Pain needed a 15+ and so never came up; 'free' is 'always' with Point of Pain as its text had it, for comparing
    crew_thr='tier1',          # the Boss's crew's threshold: Tier + 1 (before: 'least3', the Tier but at least 3; before that 'fixed' at 3, then 'tier', Tier + 2; 'tier2', 2 x Tier + 1, and 'tier3', 3 x Tier, were tried)
    # each knob's default is the current rule; the other value is the text before the second Discipline pass
    jugg_heroics_rush=True,    # Juggernaut's Heroics, now Unstoppable's Flame, also trigger when it Rushes (before: only on a collision)
    jugg_shake_strike=False,   # Earthshaker also goes off when the Juggernaut's Strike hits (before: True; pushes only now)
    swat_uses='one',           # Swat Flies uses a fight: 'one' (before: 'tier'); 'half' and 'onetwo' were tried
    breath_rungs=False,        # the core traits' rung 2 and the Halo actives' rung 3 of the four Breath Disciplines (before: True)
    shared_flame='spend',      # Shared Flame: each time the Halo-Bearer spends Flame, an ally within Short gains vigor (before: 'kindle', 1 Halo, and vigor from rung 2, for whoever they Kindle)
    student='example',         # Student: +1 boon on Strikes against a foe the Master has attacked since their last turn (before: 'instruct', an action, free from rung 2)
    litany='press',            # Litany: a Press that gives allies +1 Defense (before: 'action', with 1 Flame each)
    blessing='free',           # Blessing: Free, for 1 Flame, vigor equal to your Tier (before: 'action', no Flame, Tier + 2)
    contra_cost=2,             # Flame Contradiction costs (before: 0)
    fists_bonus=0,             # to hit with Hundred Fists (before: 1, which the rules never gave)
    prayer='first',            # Paradox Prayer: each round, the first Strike within Short gets a boon if it's an ally's and a curse if it's a foe's ('turn': free once a turn, on one creature's rolls until the end of its next turn; before that: next 'roll')
    art_rungs=False,           # the core traits' rung 2 and the Halo actives' rung 3 of the four Art Disciplines (before: True)
    art_binds='pressed',       # policy: a sorcerer Presses before it uses a gambit (before: 'any', which often spent the Flame its Strike needed)
    art_press=True,            # Turn to Salt, Melt Armour, Slow Time, Bend the Mind, Whisper Doubt and BREAK come with a Press (before: gambits, and an action for BREAK)
    paper_cost=2,              # Flame Paper Soldiers costs, once a fight (before: 3, and 0 before that, as often as you like)
    fist_half=True,            # Stone Fist adds half the Red Hand's Tier to its damage (before: False)
    burn_cost=3,               # Flame BURN costs on top of its wager, 1 less with talent B (before: 2, and 0 before that)
    lies_free=True,            # Double (1 Flame) and Contract are free (before: actions)
    shade='curse',             # Shade Left Behind: the first attack against the White Hand each round takes a curse (before: 'swap', which the fights never played)
    paper='one',               # paper soldiers make 'one' Press between them (before: 'each' Presses)
    lovely_allies='close',     # Lovely Lie also covers allies at Close (before: True, within Short; False, only you)
    challenge2=False,          # Challenge's rung 2: a new Challenge when the first foe falls (before: True, +2 to each)
    challenge_hit=0,           # what Challenge adds to hit against the challenged foe, next to its +1 Defense (before: 1)
    concealed_from=1,          # Concealed curses attacks from this many bands away: 1, Short (before: 2, Medium)
    edge_halo3=False,          # the Shadeside Knife's Smokeless Dark gives +1 Defense while Concealed from Tier III (before: True)
    smokeless='foe',           # the Shadeside Knife's Smokeless Dark: for it, a band with a 'foe' in it has Concealment, and Hide is an action (tried: 'smoke', only its Smoke Bomb does; before: 'bomb', Hide is free once a turn; 'any', free and in any band; 'none', free with nowhere to hide; 'both', Concealed at the start and end of each turn)
    stab_first=True,           # policy: a Concealed Knife with the Flame for it uses Backstab before it Presses
    knife_hides=3,             # policy: it Hides in place of a Press, for a Backstab, from this Tier (6: never)
    smokeless_use='strike',    # policy, with 'any': Hide just before a 'strike', or save it for the 'end' of the turn
    knife_end=True,            # with 'both', Smokeless Dark also hides the Knife at the end of its turn (before: start only)
    fade_after=False,          # policy: Shadeside Knife Fades after a Press to set up next turn's Backstab
    jugg_momentum1=False,      # tried: Momentum after moving one band
    jugg_momentum_a=False,     # build: Momentum with its first talent (its damage bonus is +3, or the Tier if higher)
    jugg_push_always=False,    # tried: Unstoppable pushes whenever the Juggernaut can't Strike that foe
    edge_review=True,          # the December 2026 review of the four Edge Disciplines (before: False, the old text)
    knight='bloodied',         # the Belligerent Knight: +Tier damage on Strikes while 'bloodied', no rung 2 or 3 upgrade (before: 'flame', 2 Flame a hit, then 3 and 1 Halo)
    charge='blood',            # Bloody Charge: move a band and Strike, for the Tier in damage to the Knight and the foe (before: 'rush', a Rush, its Press and a capped Strike)
    iron_review=True,          # the same review of the four Iron Disciplines (before: False, the old text)
    breath_review=True,        # the same review of the four Breath Disciplines (before: False, the old text)
    palm=True,                 # Medicine Palm rebuilt around the doctor's oath, December 2026 (before: False, the old text)
    palm_quiet=True,           # policy: Ama picks a patient and works to put it to sleep, before Strikes and small heals
    art_review=True,           # the same review of the four Art Disciplines (before: False, the old text)
    burn_half=False,           # tried: BURN deals half damage to each foe, as most repeatable areas do
    lie_cost=1,                # Lovely Lie always makes the attack miss, for this much Flame (tried: 0, it adds Will to Defense)
    lie_out=0,                 # tried, with lie_cost=0: uses a fight in which Lovely Lie makes the attack miss outright
    monk_humble=False,         # build: the Iron Monk takes Humble from Tier I (for the bottle, then for Drunken Stagger)
    one_mechanic=True,         # Iron, Edge and Breath have one mechanic each, the same for their four Disciplines (before: False, a rider for each)
    edge_dmg='tier',           # damage the Edge Path adds: its 'tier' (before: 1)
    knife_drop=True,           # with it, the Knife alone keeps Finishing Blow, as a trait of its own (False: tried without)
    kindle_less=False,         # tried, with it: the Halo-Bearer's Kindle costs 1 less Flame, as their rider did
    master_kindle=False,       # tried, with it: the Master Kindles a student free once a round, as their rider did
    quake='turn',              # Earthshaker goes off once a turn (before: 'each', on every Strike that hits and every push, so a Wrecking Ball set it off once for each foe it hit)
    jugg_rungs=False,          # Unstoppable's rung 2 (Rush three bands, push two) and Earthshaker's rung 3 (Prone) (before: True)
    jugg_flame=True,           # with it, Unstoppable gives 1 Flame a round from a Rush or a collision (False: tried without)
    one_cut='round_one',       # the Cutter's One Cut: +1 damage on the first Strike each round (before: 'round', +Tier each round; before that: 'fight', +Tier on the first Strike each fight and, from Tier II, after each foe falls; tried: 'fight_only', that without the upgrade)
    knife='half',              # the Knife's Finishing Blow: +2 damage against a foe at 'half' HP or less, and Shade-Step is an ability to pick (before: 'drop', a foe that can't see the Knife drops at half HP, and Shade-Step is free)
    press_unhides=True,        # a hero's Press ends Concealed, as any attack does (before: False, the mock heroes stayed Concealed)
    throat=19,                 # Mark the Throat: crits on this or more while Concealed (before: 18)
    knife_poison='round',      # Poisoned Knife: one foe a 'round', when a Strike deals damage (before: 'hit', every Strike that hits)
    backstab='noint',          # Backstab's talent: A, the foe can't use interrupts against it, so it can't clash (tried: 'stay', talent B, Concealed if the foe drops; before: 'armor', it ignores Armor)
    knife_blind=False,         # Backstab and Mark the Throat also work on a Blinded foe (before: True)
    knife_sig='full',          # Knife in the Dark: one wager and one roll against every foe within Short, full damage to each, and the Knife stays Concealed (tried: 'others_half', half damage to all but one; before: 'split', the wager split between them, a roll each)
    knife_fade=False,          # the Knife has Fade, an action to become Concealed and move one band (before: True)
    challenge_curse=False,     # Challenge also curses the foe's attacks on anyone else (before: True)
    edge_picks=True,           # the Hunter's and Duellist's rung-2 upgrades are abilities to pick (before: False, free at rung 2)
    hair_fine='now',           # the Cutter's Hair-Fine Edge ignores 1 Armor (before: 'old', 2 from Tier III, and Strikes reach Short, or Medium from Tier III; 'armor', that without the reach)
    read_line='foe',           # Read the Line: +1 boon on the next Strike this turn against the foe Pressed (before: 'any', against anyone)
    read_hit=2,                # and what it gives: this much to hit (before: 0, a boon)
    draw_mastery='sheathe',    # Draw and Cut's mastery: sheathing is a free action (before: 'twice', no action for it twice a fight; '' without a mastery, as the fights before December 26 were run)
    ultimates=False,           # each Signature grows stronger at Tier V (before: True)
    final_slash='crit',        # the Cutter's Signature, Final Slash: a Strike in reach, and a hit is a crit (tried: 'plain', no crit; before: 'bladeless', Bladeless Cut, at any foe in sight, no crit, and every foe at Tier V)
    bladeless_armor=False,     # with 'bladeless': the Cutter's Signature, Bladeless Cut, ignores Armor (before: True)
    sig_halo='after',          # a Signature lowers Halo once it's finished (before: 'before', as it starts)
    duel='now',                # the Duellist's list: Next Challenger from Tier I, Parry without a free Riposte, no Second Intention (before: 'old'; one step at a time: 'parry', only the Parry change, and 'intent', only Second Intention gone)
    parry='2/3',               # Defense a Parry adds, without and with its Talent A (before: '3/5')
    parry_cost='2/1',          # Flame a Parry costs, without and with its Talent B (before: '0/0')
    parry_when='always',        # policy: Parry whenever there's Flame for it ('always'), with 3 or more left over ('spare'), or never ('')
    parry_roll='after',        # Parry once the attack is known to hit, only if that turns it into a miss (before: 'before', ahead of the roll)
    parry_pick='B',            # build: the Duellist's Parry talents ('A', 'B', 'AB')
    lunge='sprint',            # the Duellist's Lunge: Sprint and Strike as one action, used for every Strike it can be (before: 'reach', a Strike that reaches Short, then a move to Close)
    lunge_when='now',          # policy: Lunge for every plain Strike ('never': never at Close for a hero who has Through the Guard or Black Lotus from their tree, as before the December 2026 win-rate test)
    lunge_pick='',             # build: 'B' takes Lunge's second talent (from Short, +1 boon) in place of the first, 'mastery' its mastery from Tier IV in place of Parry's, 'none' neither
    bind_pick='',              # build, Duellist from Tier III: 'A' adds Bind the Blade's talent A (Disarmed as well), 'mastery' its mastery from Tier IV in place of Parry's (a hit goes on to a Strike), 'both'
    bind_when='pressed',       # policy: Bind the Blade only once they've Pressed and still can't Strike ('any': before the Press as well, which wastes the turn)
    counter_keep=0,            # Perfect Counter's wager is the player's choice: all of it (0), or keep this much Flame back
    counter_pull='',           # Perfect Counter doesn't draw anyone (before: 'must', the challenged foe has to attack the Duellist; 'avoid': every foe goes for someone else if it can)
    challenge_dmg=2,           # Challenge: damage the Duellist's Strikes add against the challenged foe (before: 1, and 0 before that)
    counter_guard=True,        # Perfect Counter's answers ignore Guard (before: False)
    riposte='strike',          # Riposte: once a round, when the challenged foe Strikes, hit or miss, it takes the Duellist's damage bonus, less its Armor and at least 1 (before: 'always', a Press or a gambit too; 'free', a Strike they pay for, only when it misses; 'old', an interrupt, any foe from Tier III; 'challenged': an interrupt, only the challenged foe)
    through_many_max=1,        # Through Many: how many other foes the cut goes on into (before, and with Talent A now: 2)
    through_many_dmg='bonus',  # and what each of them takes (tried: 'tier', 'half' the damage bonus, 'armor': the damage bonus less their Armor)
    through_many_cost=1,       # and the Flame it costs on top of the wager (before: 0)
    through_many_flame='',     # build: Through Many's Talent B, giving at most this much Flame a use ('1': the text now; '2': before; '': without the talent)
    through_many='',           # build: the Cutter takes Through Many in place of Parting Cut, with the text now ('line': also foes in a line within reach) or before ('edge', only the same band; 'auto', the others are hit without a check; 'split')
    slip_cost='2/1',           # Flame Slip Away costs, without and with its Talent B (before: '1/0')
    flame_costs=True,          # abilities that gave a little Flame through a talent cost 1 Flame instead, and the talent makes them free (False: the Flame gains before)
    still_mind='round',        # Still Mind stops one Dazed, Pacified or Hatred a round ('old': never Dazed, 1 Flame with no foe at Close)
    talents='bought',          # each talent costs 2 XP on its own, so the kits below have theirs from Tier II, once the XP reaches (before: 'free', one with every ability)
    feint='press',             # Feint takes the Press, not the Strike (before: 'strike')
    feint_when='finish',       # policy, with it: Feint when a Press wouldn't pay for a Strike and the Strike it opens would drop the foe ('gap': when a Strike is 3 or more Flame away; 'short': whenever a Press wouldn't pay for one; 'boss': also whenever the foe outranks you; 'ally': also to open a foe for an ally; 'always': whenever a Strike can follow; 'never')
    feint_daze='first',        # Feint Master's talent B Dazes the 'first' time for each foe (before: 'each' time)
    feint_seek='strike',       # policy, with talent B: Feint for the Daze when it leaves 3 Flame to Strike an elite or Legend with ('any': whenever it would Daze; '': never for the Daze)
    exposed='round',           # Exposed lasts until the next turn of whoever caused it, or to the end of it if they did it on someone else's turn (before: 'turn', to the end of the target's next turn)
    quarry='guard',            # the Hunter's core trait: their Quarry's Guard counts as 2 lower against their Strikes (before: '', a Shadow School instead)
    hunter_sig='nowhere',      # the Hunter's Signature: Nowhere Left, the Quarry is Immobile and can't interrupt (before: 'empty', The Empty One Watches)
    bring_down='open',         # policy: when the beast knocks a foe Prone ('open': Talent A, for allies short of its Guard; 'close': an attacker can use it from Close; 'any'; '': never)
    beast='map',               # the Hunter's beast has a place of its own, moves beast_move bands a turn and Strikes at Close to it, and their abilities work there; there is no Quarry (before: True, on the Quarry wherever it is; False, Pack instead)
    traps=True,                # the Hunter's trap abilities, and Go for the Throat, in place of Unseen Blade and Hunter's Patience (before: False)
    trap_dmg='none',           # a Hunter's trap only holds, and Talent A sets two at once (before: 'tier', twice their Tier, three times with Talent A; 'edge', their damage bonus)
    deadly=True,               # Deadly Trap, a trap that hurts, in place of Prepared Ground (before: False)
    beast_move=2,              # how many bands the beast moves a turn (before: 1, and 2 before that)
    beast_press='action',      # a Beast Press costs an action, once a turn, apart from the Hunter's own (tried: 'free'; '': never)
    beast_cap=2,               # the most a Beast Strike can wager: Tier + this
    beast_first=True,          # policy: with Snarl, the beast's Press in place of the Hunter's own
    beast_when='',             # policy: a Beast Strike never ('far': when the Hunter can't reach; 'whole': the same, or after Striking, if the cap wastes no Flame; 'rich': also with the Flame for both; 'first': whenever Guard allows)
    trap_cost='free',          # setting a trap is free, one a turn (before: 'action')
    snarl_hush='turn',         # Snarl's talent B stops interrupts for the rest of the Hunter's 'turn' (before: 'round', until their next turn)
    trap_when='turn',          # policy: set a trap with a 'spare' action ('far': also rather than walk to a foe out of reach; 'first': also with the first action of round 1; 'turn': with the first action of any turn; 'drive': that, and beside a foe to drive it into)
    trap_pick='deadly',        # policy, with both kinds: lay a Deadly Trap first ('hold': a Trap first; 'crowd': a Deadly Trap once mastered with two foes or more to catch, else a Trap)
    trap_hit=1.0,              # how often a foe that should walk into a trap does (a map has more than one way round; a band here has none)
    hunter_mastery='Snarl',    # build: the free mastery from Tier IV (tried: 'Deadly Trap', 'Trap', 'Go for the Throat', 'Drive the Prey', 'none', 'all': the trap ones together, for 12 XP and their talents)
    hunter_order='',           # build: a letter for each ability in the order they're taken (T Trap, P Deadly Trap or Prepared Ground, V Drive the Prey, G Go for the Throat, H Harry, B Bring It Down, D Pack Tactics or Deep Mark, N Snarl or Next Trail)
    hunter_talents='',         # build: talents other than the usual ones, as pairs (GBHA: Go for the Throat B, Harry A)
    who_hunts=True,            # the Hunter's Halo active: the Quarry's Strikes against them take a curse (before: False, +1 boon on Strikes against it and a teleport)
    knight_kit=True,           # the Belligerent Knight plays the abilities as reworked on 27 December 2026, Tier + 1 of them like the Edge kits (before: False, without Roar, Shrug It Off, Headlong or the masteries)
    knight_order='CGOBFS',     # build: a letter for each ability in the order they're taken (C Bloody Charge, G Grit Teeth, O Open Wound, B Blood for Blood, F Knight's Fury, S Shrug It Off, R Roar, H Headlong)
    knight_mastery='Grit Teeth',  # build: the free mastery from Tier IV
    fury_cost=1,               # Flame Knight's Fury costs (before: 0)
    blood_a='defense',         # Blood for Blood's talent A: +1 Defense while bloodied (before: 'guard', +1 Guard)
    knight_sig='paid',         # the Knight's Signature: 'paid', Paid in Blood (before: 'heaven', Heaven-Reaching Blow)
    paid_cap=2,                # Paid in Blood adds the HP lost, up to this many times their Tier (before: 3)...
    paid_base=5,               # ...plus this much (before: 0)
    paid_when='half',          # when the fights use it: 'half', once the Knight is truly at half HP (before: 'T', once they've lost their Tier in HP)
    paid_bleed=True,           # Paid in Blood leaves the foe Bleeding
    heaven='armor',            # Heaven-Reaching Blow ignores Armor only (before: 'both', Guard as well)
    fed_armor='foes',          # Fed by Wounds: Armor while bloodied as well: 1 for each of the 'foes' at Close, up to 4 (before: 'half', half the Tier, rounded up; before that: True, the Tier; before that: False)
    fed_dmg=2,                 # and how many times the Tier it adds to Strikes (before: 1)
    tenets_cut='tier',         # Tenets: how much less a Guilty foe deals to the Wall: the Wall's 'tier' (before: 'half' of it, rounded up)
    trance='bloodied',         # Battle Trance: the Knight counts as 'bloodied' while Halo is active, but only becomes bloodied (Shrug It Off) at half HP (before: 'damage', +2 on Strikes)
    trance_halo=4,             # the Halo Battle Trance starts at (before: 3)
    trance_taken=0,            # damage Battle Trance adds to every hit you take (before: 1)
    wound_guard=1,             # Open Wound: Guard while Bleeding
    wound_guard_a=1,           # and this much more with talent A
    wound_boon=1,              # talent B: boons on the first Strike each turn while Bleeding
    wound_open=0.5,            # policy: Open Wound while the Knight has more than this share of their HP, vigor included
    wound_bind=4,              # policy: bind the wound at this much HP and vigor or less, as foes do
    grit_cost=2,               # Flame Grit Teeth costs, 1 less with talent A (before: 1)
    knight_free=True,          # Roar and Belligerent Oath are Free (before: False, an action each)
    shrug_vigor=True,          # Shrug It Off: vigor equal to your Tier, twice that with talent A (before: False, talent A alone)
    shrug_one=True,            # Shrug It Off ends one status, the worst (before: False, every status)
    roar_when='full',          # policy: Roar while not bloodied with two foes at Close, or an elite or Legend ('two': bloodied as well; 'spare': only after Striking; '': never)
    wall_kit=True,             # the Wall of Throne plays its whole list, each talent only when it's held (before: False, no Recite the Law, Vigilance or Hold the Gate, Judgment always with its talent A, and few talents)
    tenets='ally',             # Tenets: a foe that attacks an ally at Close to the Wall is Guilty, and that's all (before: 'law', also one that breaks a tenet, and from Tier II the Guilty take a curse against allies)
    emblem3=False,             # Burning Emblem reaches Short and gives 1 vigor a turn from Tier III (before: True)
    wall_aura=True,            # Shield of the Law: the Wall and allies at Close get Armor of half the Wall's Tier, rounded up, and Burning Emblem adds 1 to it (before: False, Burning Emblem alone, 1 Armor for allies)
    gate='curse',              # Hold the Gate: foes at Close take a curse on attacks against anyone but its holder, talent B makes them pay an action to pass (before: 'pass', that was the main text)
    judgment='half',           # Judgment deals half the Tier more, rounded up, and talent A is +1 boon (before: 'tier', the whole Tier; before that: 'armor', it only ignores Armor and the damage is talent A)
    unstoppable='push',        # Unstoppable: the longer Rush and its push (before: 'flame', and 1 Flame a round from a Rush or a collision)
    collide='press',           # Collide: a Press that pushes, and the Juggernaut goes along (before: 'action', a push for 1 Flame)
    grab='hit',                # Grab and Throw: once a turn, a Strike that hits at Close can throw the foe (before: 'gambit', for 3 Flame)
    trample='push',            # Trample: a Rush can push the other foes it reaches one band, which isn't played, and the mastery hurts them (before: 'rush', half the Tier, rounded up, in damage to each; 'action', never played)
    hide='move',               # Rolling Thunder: 2 Armor until its next turn once the Juggernaut has moved two bands (before: 'armor', Iron Hide and a flat 1)
    wreck_dmg='bonus',         # Wrecking Ball: each foe hit takes only the Juggernaut's damage bonus, so it wagers no more than Guard asks (before: 'half', half a Strike's damage, as areas do)
    wreck_push=True,           # Wrecking Ball pushes every foe it hits one band, two with talent A (before: False, talent A pushed one and wasn't played)
    quake_lone=True,           # Earthshaker hits the pushed foe itself when no other foe is at Close to it (before: False)
    law_halo=3,                # the Halo Shield of the Law starts at
    quake_dmg='half',          # Earthshaker deals half the Tier, rounded up (before: 'tier')
    wreck_cost=4,              # Flame Wrecking Ball costs on top of its wager (before: 3, then 2 and 0 before that)
    unst_vigor=0,              # Unstoppable: when the Juggernaut drops a foe, it gains this many times its Tier in vigor, however often (before: 3)
    corona='all',              # Corona: Shared Flame reaches every ally within Short (before: 'flame', 1 Flame for each of them as their turn starts)
    wash='free',               # Vigor Wash: Free, for 2 Flame (before: 'action', no Flame)
    wine='free',               # Raining Wine: Free, once a fight, for 2 Flame (before: 'action', never played)
    sanctuary='free',          # Sanctuary: Free, once a fight, for 2 Flame, and gives no vigor (before: 'action', never played)
    crew_size='tier',          # the Boss's crew has 4 + Tier lackeys (before: a number: 5 at every Tier)
    crew_rungs=False,          # no upgrades to the crew (before: True: four, then at rung 2 six with +1 Defense, and Loyalty's rung 3, -1 Guard)
    meat_cost=1,               # Flame Meat Shield costs (before: 0)
    get_him='press',           # Get Him!: for 1 Flame, your Press brings every lackey's, which hit like any Press (before: 'action', instead of yours, each with a roll)
    lieut_acts=1,              # the Boss's Lieutenant: one action a round, two with the mastery, and no Flame of its own (before: 0, an elite's turns and Flame, and a second one with the mastery)
    lieut_turns=2,             # with lieut_acts=0: its turns a round, 1 when the Boss fights alone
    hands_cost=2,              # Flame Hands Off My Crew costs, 1 less with Talent A (tried: 1)
    hands_cut='half',          # the Boss takes 'half' the damage (tried: 'tier', their Tier less)
    lieut_hp='third',          # its HP: a 'third' of an elite's, less 1 (before: 'two', two thirds)
    lieut_fee=0,               # with lieut_acts=0: Flame each of its turns costs the Boss; unpaid, it does nothing (tried: 2)
    lieut_left=1,              # the other lackeys a Boss keeps beside it (tried: 2; before: 99, all but the bodies the Lieutenants replace)
    example_flame=2,           # Flame Make an Example gives, 1 more with talent A (before: 3)
    him_loyal=False,           # the lackeys' Presses from Get Him! give the Boss Loyalty's Flame (before: True)
    example='free',            # Make an Example: Free, once a turn (before: 'action')
    rally='free',              # Rally: Free, while a lackey stands (before: 'action', any turn)
    rally_limit='none',        # how often Rally can be used: 'none', as often as there's Flame for it (tried: 'turn', once a turn; before: 'fight', once a fight)
    vigilance='main',          # Vigilance: one extra interrupt every round; mastery: allies at Close get one too (before: 'talent', talent A in the first round, the mastery in every round)
    arrest='strike',           # Arrest: a Strike that hits a Guilty foe also makes it Immobile and Sealed; talent A Pacified, B Hatred (before: 'gambit', 3 Flame or 2 with talent A)
    oath='defense',            # Oath of Service: named allies get +1 Defense, or +2 with talent B (before: 'staff', +1 with talent B only)
    shield='press',            # Shield Wall comes with your Press (before: 'action', an action of its own)
    staff='half',              # Plant the Staff: you take half the damage, and talent A deals your Tier in damage to the foe (before: 'full', half damage was talent A)
    staff_when='all',          # policy: Plant the Staff for an ally below 80% HP while the Wall is above 40% ('hurt': below 50%; 'all': for anyone, while above 25%)
    law='fight',               # Recite the Law is free, once a fight (before: 'action', an action, as often as you like)
    law_when='spare',          # policy, only with law='action': Recite the Law with an action the Wall can't Strike with ('first': also in place of the first Press of the fight; 'press': in place of any Press it doesn't need, with two foes to judge)
    shield_when='spare',       # policy, only with shield='action': the same for Shield Wall ('press': in place of a Press it doesn't need, with two allies at Close)
    sun=4,                     # with halo='ally': Flame Sun Among Us gives every other ally (before: 0, everyone to 10 Flame, and 3 Halo for the others)
    wall='self',               # the Wall of Throne guards itself as well as allies (before: 'ally', every part that only works on allies)
    law_from='next',           # Tenets: the attack that makes a foe Guilty deals its full damage, and later ones less (before: 'first', that attack too)
    law_shield='bashmiss',     # Shield of the Law, from Halo 3: once a round, a Guilty foe at Close that attacks the Wall and misses is Pressed for free (before: 'bash', hit or miss, and 'armor', 1 Armor)
    staff_on='self',           # Plant the Staff: for a Strike at the Wall itself, and the foe always takes damage; talent A covers allies (before: 'ally', allies too, and the damage was talent A)
    staff_hurt=0,              # the damage the foe takes: none (before: 'half' the Wall's Tier, rounded up, and before that 'T', all of it)
    arrest_cost=1,             # Arrest: Flame it takes after the Strike, and talent A Seals each foe once a fight (before: 0, free, and Sealed each time)
    ground=True,               # Sworn Ground: the Wall names a band with no foes in it. While they're there they can't be pushed, and a foe that comes there is Guilty; talent A +1 Defense there, B a new band once a fight, mastery free interrupts there (before: False, Oath of Service: any band, +1 Defense there, talent A +2, B the Guilty)
    ground_spot='near',        # policy: the band it names, the free one nearest the foes ('here': where the Wall starts)
    ground_wait='first',       # policy: on that band with nobody in reach, the Wall lets melee foes come to it in round 1 ('always': in any round; '': it never waits)
    lone_wall=True,            # Tenets: a Guilty foe deals half the Wall's Tier less damage to it; 1 Armor at Halo 3 only; no part of it covers allies (before: False, 2 less Guard and Armor of half its Tier)
    staff_cost=2,              # Flame Plant the Staff costs, 1 less with talent B
    wall_press='weaken',       # Shield Wall: 2 Flame, and the foe is Weakened; talent A 1 Armor, mastery every other Guilty foe at Close too (before: 'halve', the next Strike that hits deals half damage, two with the mastery; before that 'defense', 1 Flame and +2 Defense)
    law_gain='A',              # Recite the Law: the extra damage is talent A, and the mastery reaches Medium (before: 'base', the damage is free, talent A reaches Medium, the mastery deals the full Tier)
    recite='edge',             # Recite the Law: foes within Short are Guilty, and the Wall's Strikes deal half its Tier more to the Guilty; talent B a curse, mastery the full Tier (before: 'choice', Guilty or a curse)
    shield_self=2,             # with wall_press='defense': Defense Shield Wall gives the Wall
    bless_cost=2,              # Flame Blessing costs the Mystic
    bless_boon=True,           # and whether it gives a boon as well as vigor
    wash_self=2,               # Vigor Wash gives the Halo-Bearer this many times their Tier, 1 more with the mastery
    wash_cost=3,               # and costs this much Flame
    sun_dmg=2,                 # Sun Among Us deals this many times the Tier
    shelter_cost=1,            # Flame Shelter in Light costs, 1 less with talent A
    halo='self',               # the Halo-Bearer feeds its own vigor and Flame, with no Kindle (before: 'ally')
    atru='self',               # the Atru Mystic's prayers and blessings are its own (before: 'ally')
    martyr_cost=2,             # with it: Flame Martyrdom costs
    martyr_halo='wager',       # and the Halo it gives: the attacker's 'wager', or a number
    master='self',             # the Master gets the boon, and the student +1 to hit (before: 'ally', the student alone gets it)
    white='self',              # Haste is an extra action of the White Hand's own, and Fold Away works on itself (before: 'ally')
    lesson_self=1,             # Flame Lesson by Pain gives the Master, over a Press
    swat_cost=3,               # Flame Swat Flies costs, 1 less with talent B (before: 2)
    haste_cost=1,              # with it: Flame Haste costs, 1 less with talent B
    harry='self',              # Harry also answers attacks on the Hunter, and gives a boon on their next Strike (before: 'ally')
    school='',                 # the Hunter's Shadow School, from the old text: Moth, Panther, Wasp, Scorpion, Toad or Wolf
)
for _kv in os.environ.get('TUNE', '').split(','):
    if '=' in _kv:
        _k, _v = _kv.split('=')
        TUNE[_k] = {'True': True, 'False': False}.get(_v, _v)
        if _k.startswith('wound_'):
            TUNE[_k] = float(_v) if '.' in _v else int(_v)

# Signatures that last past the turn: Halo drops as the next turn starts (The Hunter's, after its Strike)
SIG_LASTS = ('Wall of Throne', 'The Hunter', 'The Boss', 'Duellist', 'Atru Mystic', 'The Master', 'The Refined')


def ultimate(u):
    return u.T >= 5 and TUNE['ultimates']


def drop_halo(u):
    """A Signature is finished: Halo drops to 0, or to 5 if it was used at Halo 10."""
    if u.sig_low is not None:
        u.halo, u.sig_low = min(u.halo, u.sig_low), None
        if 'Never Goes Out' in u.perks:
            u.halo = max(u.halo, 3)


HALO_END = {}  # character name -> Halo at the end of their last fight (for halo_carry)


EXTRA_STRIKES = {"Meti's Infinite Edge", 'Terrible Sight (again)'}


def fpt(T):
    return 1 if T <= 2 else 2 if T <= 4 else 3


if TUNE['knight'] == 'flame':  # the rules before any of it changed
    TUNE.update(knight_kit=False, fury_cost=0, heaven='both', trance='damage', knight_sig='heaven')


class Log:
    def __init__(self, on=False):
        self.on = on
        self.lines = []

    def __call__(self, s):
        if self.on:
            self.lines.append(s)


LOG = Log()
STATS = defaultdict(Counter)  # per character: ability -> uses


EVENTS = Counter()


def use(u, what):
    STATS[u.name][what] += 1
    EVENTS[u.name] += 1


def verb(label, base='Strikes'):
    if label in ('Press', 'Strike'):
        return base
    return f'uses {label} on'


def roll(net, rng=random, nat=None):
    r = nat or rng.randint(1, 20)  # nat: one roll shared by every foe an attack reaches
    nat = r
    if net > 0:
        r += max(rng.randint(1, 6) for _ in range(min(net, 6)))
    elif net < 0:
        r -= max(rng.randint(1, 6) for _ in range(min(-net, 6)))
    return r, nat


# interrupts that make an attack miss, curse it, cancel it or roll it again, without being the Art or naming it
STOPS_ONLY_STEEL = {'Parry', 'Swat Flies', 'Contradiction', 'Drunken Stagger', 'Harry', 'Cut the Arrow', 'Anything Is a Weapon', 'Bad Time to Swing'}


class U:
    """A character or foe."""

    def __init__(self, name, side, T, Def, HP, Armor, guard, Edge, F, kind='pc', turns=1, reach=0):
        self.name, self.side, self.T = name, side, T
        self.Def, self.maxHP, self.HP, self.Armor, self.G, self.Edge = Def, HP, HP, Armor, guard, Edge
        self.F, self.kind, self.turns, self.reach = F, kind, turns, reach
        self.press = 0          # Press hits since the last Strike landed (Guard −1 each)
        self.palm_turns = 0     # Medicine Palm: turns this doctor has ended
        self.st = {}            # status -> turns left (ticks at the end of the bearer's turn)
        self.halo = 0
        self.perks = ()  # Attribute perks
        self.not_yet = 0  # Not Yet: beaten, but up until this many of their turns have ended
        self.struck_own = False  # made a Strike on their own turn
        self.lie_now = False  # a foe's sorcery is coming at the party: nothing that parries it counts
        self.read = {}  # Read the Line: {foe: kept from the turn before}
        self.dark_used = False  # this turn's Smokeless Dark
        self.sig_low = None  # what Halo drops to when the Signature under way is finished
        self.bled, self.on_turn = 0, False  # Bleeding: actions paid for this turn, and whether it's under way
        self.own_wound = False  # Open Wound: they're Bleeding by choice
        self.bleed_due = 0  # heroes: what interrupts owe, paid once the turn is over
        self.vig = 0
        self.vigmax = HP // 4
        self.pos = 0
        self.will = None        # Art Path Will
        self.feats = {}
        self.once = Counter()   # once-a-fight counters
        self.bodies = None
        self.thr = 0
        self.tags = set()
        self.int_mark = None    # turn id (or round) of the last interrupt used
        self.int_left = 0       # foes: interrupts left this round
        self.clash_round = -1
        self.scar = False
        self.down = False
        self.press_hits, self.press_target = 0, None  # this turn's Presses; it may Strike before its first turn
        self.first_strike_done = False
        self.after_drop = False
        self.attacked_me = set()
        self.noflame_first = False
        self.loadout = []
        self.phase = 1
        self.block, self.fx = name, {}  # foes: the stat block's name, and its moves (foe_moves.py)
        self.guilty = False
        self.walled = None      # Shield Wall: (whose, the round it was raised, Armor)
        self.judged = None      # Judgment, talent B: whose
        self.sworn = []         # Oath of Service: the named allies
        self.sworn_b = 0        # one of them: the Defense it gives
        self.wall_hits = 0       # Shield Wall: how many more Strikes it halves this round
        self.recited = False     # Recite the Law: more damage to the Guilty for the rest of the fight
        self.just_guilty = False  # Tenets: this attack made it Guilty
        self.staff_half = False  # took this Strike with Plant the Staff, at half damage
        self.quarry = None
        self.pet = None         # the band the Hunter's beast is in
        self.pet_now = False    # this attack is the beast's
        self.next_edge = 0      # Heroics: +1 damage on the next Strike
        self.def_until_turn = 0  # temporary Defense until own next turn
        self.armor_until_turn = 0
        self.half_until_turn = False
        self.pillar = False
        self.fold_left = 0
        self.press_hits = 0
        self.line = (None, 0)    # The Line (Clean Line): the foe and the stacks
        self.line_now = 0        # what this Strike spends
        self.shade_round = None  # Already Gone: the round it last worked in
        self.held_by = None
        self.open_by = None  # who made them Exposed, the round, and whether it was on someone else's turn
        self.exposed_to = None  # Bad Time to Swing: Exposed to one character's next Strike
        self.patience = 0
        self.hated = None
        self.school = ''        # the Hunter's Shadow School
        self.vanished = False
        self.corner = None      # Nowhere Left: (the Quarry, the round it began)
        self.cornered = False
        self.snarled = None     # Snarl, talent B: whose beast it was, until their next turn
        self.lackeys = None
        self.disc, self.path, self.origin, self.hit, self.guile = '', '', '', 0, 0
        self.pboon = self.pcurse = 0
        self.holy = None        # Sanctuary: (the band, the last round it lasts)
        self.taught = set()     # foes the Master has attacked since the start of their last turn (Student)
        self.lesson = set()     # and those attacked since the start of this one
        self.dmg_next = 0       # damage on the next Strike (Blessing)
        self.dmg_turn = (0, 0)  # and on the next one this turn: (turn, damage) (Lesson by Pain)
        self.boon_next = 0      # boons and curses on the next roll (Paradox Prayer, Instruct, Iron Fetters)
        self.curse_next = 0
        self.owner = None       # a minion (the Boss's crew, paper soldiers): the character it fights for
        self.moved_n = 0        # bands moved this turn (Momentum)
        self.go = {}            # how a foe reaches and moves (RULES['foe_range'])
        self.fleeing = 0        # bands it's about to get away (Red Smoke)
        self.kind_minion = None
        self.race = ()
        self.no_tree = False    # winrates.py --no-trees: no martial tree or spells, so plain weapon Strikes

    def has(self, f):
        if self.lie_now and f in STOPS_ONLY_STEEL:
            return False
        return f in self.feats

    def ft(self, f, default=None):
        return self.feats.get(f, default)

    @property
    def mob(self):
        return self.bodies is not None

    def alive(self):
        if self.mob:
            return self.bodies > 0 and not self.down
        return self.HP > 0 and not self.down

    def half_hp(self):
        return not self.mob and self.HP <= self.maxHP // 2

    def bloodied(self):
        """At half HP, or a Belligerent Knight in a Battle Trance, who counts as bloodied for their own abilities.
        What foes have against a bloodied target asks half_hp()."""
        return self.half_hp() or TUNE['trance'] == 'bloodied' and self.disc == 'Belligerent Knight' and self.halo >= TUNE['trance_halo']

    def S(self, s):
        return self.st.get(s, 0) > 0

    def defense(self, att=None):
        d = self.Def + self.def_until_turn
        if self.walled:
            d += 2 if TUNE['wall'] == 'ally' else TUNE['shield_self'] * (TUNE['wall_press'] == 'defense') if self.walled[0] is self else 1
        if self.oath_of() and TUNE['wall'] == 'self' and self.on_post():
            d += int(self.oath_of(' A')) + (not TUNE['ground'])
        d += self.sworn_b
        if self.has('Edge Sense'):
            d += 1
        if self.has('No Form at All') and att is not None and att.T > self.T:
            d += 1
        if self.has('Second Student B') and TUNE['master'] == 'self' and att in self.taught:
            d += 1
        if self.has('Pack Tactics B') and att is not None and prey(self, att):
            d += 1
        if self.has('Imperceptible'):
            d += 2
        if self.has('Read the Weave'):
            d += 1
        if self.has('Blood for Blood A') and self.bloodied() and TUNE['knight'] == 'flame':
            d += 1
        if self.has('Blood for Blood A') and self.bloodied() and TUNE['blood_a'] == 'defense' and TUNE['knight'] != 'flame':
            d += 2 if self.has('Blood for Blood mastery') else 1
        if self.quickened:
            d += 1
        if self.race and self.half_hp():
            d += 2 * ('Shed Mass' in self.race)
        if self.prepared and sim.NOW[0] <= 1:
            d += 1
        if att is not None and getattr(self, 'challenged', None) is att:
            d += 2 if (self.T >= 2 and TUNE['challenge2']) else 1  # Duellist's Challenge
        if att is not None and getattr(self, 'brand', None) is att:
            d += 1  # Wasp school
        if TUNE['edge_halo3'] and self.disc == 'Shadeside Knife' and self.halo >= 3 and self.T >= 3 and self.S('Concealed'):
            d += 1  # Smokeless Dark, rung 3
        if self.disc == 'White Hand':
            d += int(TUNE['white_def'])
        return d

    post = None  # Sworn Ground, before that Oath of Service: what the Wall guards, a band (or an ally)

    def oath_of(self, part=''):
        """Has it Sworn Ground (or that talent)? The saved teammates still call it Oath of Service."""
        return self.has('Sworn Ground' + part) or self.has('Oath of Service' + part)

    def on_post(self):
        return self.post is not None and (self.post.alive() and at_close(self, self.post) if isinstance(self.post, U) else self.post == self.pos)

    quickened = False
    prepared = False  # Prepared Ground, talent B before the traps that catch flying foes (trap_dmg='edge'): +1 Defense in the first round

    def armor(self):
        a = self.Armor + self.armor_until_turn + (TUNE['halo'] == 'self' and self.has('Blaze of Glory A') and self.bloodied()) + (self.walled[2] if self.walled and (TUNE['wall'] == 'ally' or self.walled[0] is self) else 0)
        if self.has('Vomit Again') and self.bloodied():
            a += 1
        if self.has('Rolling Thunder') and TUNE['hide'] == 'move' and self.moved_n >= (1 if self.has('Rolling Thunder B') else 2):
            a += 3 if self.has('Rolling Thunder mastery') else 2
        if getattr(self, 'melted', None) is not None:
            return 0  # Melt Armour
        return min(sim.ARMOR_CAP, a)


def band(a, b):
    return abs(a.pos - b.pos)


def at_close(a, b):
    return a.pos == b.pos


def prey(u, t):
    """Do the Hunter's beast abilities work on this foe? One at Close to the beast (before: the Quarry)."""
    return u.pet == t.pos if TUNE['beast'] == 'map' else u.quarry is t


# ---------------------------------------------------------------- the party

# Path base Defense, HP, Armor and (optional) Edge and Guard (characters.md). paths.py swaps these to test changes.
PERKS = [('Heavy Hands', 'Something Breaks'), ('Steady Hand', 'Roll with the Blow'), ('Quick Off the Mark', 'Two Moves Ahead'),
         ('Already Burning', 'Never Goes Out'), ('The Setup', 'Right Where You Want Them'), ('Iron Will', 'Not Yet')]


def grown(attrs, T):
    """A hero's Attributes: by Tier III the best one has been raised to 5."""
    best = max(attrs)
    return tuple(5 if T >= 3 and i == attrs.index(best) else a for i, a in enumerate(attrs))


def perks_of(attrs, T):
    return tuple(p for a, (three, five) in zip(attrs, PERKS) for p, need, tier in ((three, 3, 1), (five, 5, 3)) if a >= need and T >= tier)


def set_perks(u, perks):
    u.perks = tuple(perks)
    if 'Already Burning' in u.perks:
        u.halo += 1


ART_WILL = 1  # the Art Path's Will at the start of a fight
PATH_BASE = {'Iron': (6, 16, 1), 'Edge': (10, 10, 0, 'T'), 'Breath': (8, 12, 0, 0, 1), 'Art': (7, 12, 0)}


def base_pc(name, path, T, attrs, weapon='medium', armour='none', origin='Human'):
    """Numbers from Characters: Path base, Tier, Attributes and equipment."""
    d, hp, ar, *more = PATH_BASE[path]
    pe, pg = (more + [0, 0])[:2]  # Path damage bonus and Guard bonuses
    if pe == 'T':  # the Edge Path adds its Tier
        pe = T if TUNE['edge_dmg'] == 'tier' else int(TUNE['edge_dmg'])
    if not TUNE['one_mechanic']:
        pg = 0  # Breath's Guard came with the one mechanic
    if TUNE['perks']:
        attrs = grown(attrs, T)
        mi, gr, wi, pr, gu, re_ = (0,) * 6
    else:
        mi, gr, wi, pr, gu, re_ = (x - 2 for x in attrs)
    we, wh, wd = sim.WEAPONS[weapon]
    ag, aa = sim.ARMOUR[armour]
    u = U(name, 'pc', T, d + gr + wd, hp + 4 * T + mi, ar + aa, 2 + T + ag + pg, T + we + pe, T - 1 + wi)
    u.path, u.origin, u.hit = path, origin, wh
    u.quick = sim.LIGHT_FIRST if weapon == 'light' else 0  # its first Press each fight gives this much more Flame
    u.attrs, u.weapon, u.armour = attrs, weapon, armour
    u.vigmax = u.maxHP // 4 + 2 * re_
    u.guile = gu + 2  # dots: gambits cost 1 Flame less for each above 2 (old rule)
    if u.F < 0:
        u.F = 0
        u.noflame_first = True
    if pr >= 1:
        u.halo = 1
    if TUNE['perks']:
        set_perks(u, perks_of(attrs, T))
    if path == 'Art':
        u.will = ART_WILL
    return u


def give(u, *names, **valued):
    for n in names:
        u.feats[n] = True
    u.feats.update(valued)


def buy_talents(u):
    """Talents cost 2 XP each. A Tier I character's 12 XP went on their tree or Words, so they have none
    yet; from Tier II the usual XP covers the ones the kits list, on top of the nodes."""
    if TUNE['talents'] == 'free' or u.T > 1 or u.has('no talents'):
        return
    if u.has('Iron Body'):
        u.Armor -= 1  # +1, not +2
    if u.has('Stone Fist A'):
        u.reach = 2  # Medium, not Long
    for f in [f for f in u.feats if re.search(r' [AB]$', f)]:
        del u.feats[f]
    give(u, 'no talents')


def wall(T):
    """Angel of the Thorn (template): Wall of Throne, Krayu Mat.

    This is Krayu Mat as it was before its rebuild around the true form (December 2026), so that
    the fights written up in simulated-playtest.md still play out. builds.py has the new style."""
    u = base_pc('Ithiel', 'Iron', T, (3, 1, 2, 2, 1, 3), 'medium', 'heavy', 'Angel')
    u.disc = 'Wall of Throne'
    give(u, 'Resplendent Soul', 'Petal Shield', 'Old Shell', 'Plant the Staff', 'Judgment', 'Shield Wall',
         'Tenets', 'Piercing')
    u.loadout = ['Judgment', 'Shield Wall', 'Petal Shield']
    if T >= 3:
        give(u, 'Second Petal', 'Stiff Sadness', 'Blossoming Fire', 'Primal Movement', 'Arrest', 'Sworn Ground')
        u.loadout += ['Arrest', 'Blossoming Fire']
    if T >= 5:
        give(u, 'Older Than Gods', 'Twin Soul Form', 'Made Against Giants', 'Soul Leads', 'Holy Fire Burns Deep',
             'Ten Thousand Places', 'Aguray Mat', 'What They Would Wreak', 'Shell of Ages', 'Hold the Gate',
             'Plant the Staff mastery')
        u.loadout = ['Judgment', 'Twin Soul Form', 'Petal Shield', 'Blossoming Fire', 'Aguray Mat', 'Ten Thousand Places']
    u.vig = (T + 1) // 2  # Old Shell
    u.vigmax = u.maxHP // 4 + (0 if TUNE['perks'] else 2)
    if TUNE['wall_kit']:
        give(u, 'Plant the Staff A', 'Judgment A', 'Shield Wall B')
        if T >= 3:
            give(u, 'Arrest A', 'Sworn Ground A')
    return u


def new_trail(u):
    """A new Quarry for free when the old one falls."""
    return u.has('Quarry') and (u.has('Next Trail') if TUNE['edge_picks'] else u.T >= 2)


HUNTER = dict(T='Trap', P='Deadly Trap', V='Drive the Prey', G='Go for the Throat', H='Harry', B='Bring It Down', D='Pack Tactics', N='Snarl')


def trapper(u, T):
    """The Hunter's abilities since December 2026: Tier + 1 of the eight, a talent for each and one mastery from Tier IV."""
    best = TUNE['hunter_mastery']
    pet = TUNE['beast'] == 'map'
    HUNTER = globals()['HUNTER'] if pet else dict(globals()['HUNTER'], D='Deep Mark', N='Next Trail')
    if not TUNE['deadly']:
        HUNTER = dict(HUNTER, P='Prepared Ground')
    order = [HUNTER[c] for c in TUNE['hunter_order'] or 'PGNTDH']
    take = order[:T + 1]
    if best == 'all':  # the trap masteries together, whatever they cost
        take = ['Trap', 'Go for the Throat', HUNTER['P'], 'Drive the Prey', HUNTER['D'], 'Harry'][:T + 1]
    for n in ('Unseen Blade', "Hunter's Patience", 'Pack', 'Unseen mastery', 'Two Marks', *HUNTER.values()):
        for f in (n, n + ' A', n + ' B', n + ' mastery'):
            u.feats.pop(f, None)
    u.loadout = [x for x in u.loadout if x not in HUNTER.values() and x != 'Pack']
    talent = {'Trap': 'B', 'Prepared Ground': 'A', 'Deadly Trap': 'A', 'Drive the Prey': 'B', 'Go for the Throat': 'A', 'Harry': 'B', 'Bring It Down': 'A', 'Deep Mark': 'A', 'Pack Tactics': 'A', 'Snarl': 'B'}
    if pet:
        u.feats.pop('Quarry', None)
    for c, n in enumerate(TUNE['hunter_talents']):  # e.g. GB: Go for the Throat takes its Talent B
        if c % 2 == 0:
            talent[HUNTER[n]] = TUNE['hunter_talents'][c + 1]
    for n in take:
        give(u, n, *([f'{n} {talent[n]}'] if n in talent else []))
        if best == 'all' and T >= 4 and n in ('Trap', HUNTER['P'], 'Drive the Prey', 'Go for the Throat'):
            give(u, n + ' A', n + ' B', n + ' mastery')
    if T >= 4 and best in take:
        give(u, best + ' mastery')
    act = [n for n in take if n in ('Trap', 'Deadly Trap', 'Drive the Prey', 'Bring It Down') or n == 'Go for the Throat' and not pet]
    u.loadout = (act + u.loadout)[:6]
    return u


def edge_ladder(u, T):
    """Every Edge character has Tier + 1 Discipline abilities: the kits below hold two at Tier I, four at
    Tier III and six at Tier V, so Tiers II and IV get one more, and the rung-2 picks take a place each."""
    picks = TUNE['edge_picks']
    if u.disc == 'The Hunter':
        if TUNE['traps']:
            return trapper(u, T)
        order = ['Unseen Blade', 'Bring It Down', 'Deep Mark', 'Harry' if TUNE['beast'] else 'Pack', 'Next Trail', "Hunter's Patience"] if picks else \
            ['Unseen Blade', 'Bring It Down', "Hunter's Patience", 'Pack', 'Trap']
    elif u.disc == 'Duellist':
        order = ['Parry', 'Next Challenger', 'Lunge', 'Bind the Blade', 'Overbear', 'Feint Master'] if picks and TUNE['duel'] in ('now', 'intent') else \
            ['Parry', 'Second Intention', 'Next Challenger', 'Lunge', 'Bind the Blade', 'Overbear'] if picks else \
            ['Parry', 'Second Intention', 'Lunge', 'Bind the Blade', 'Overbear', 'Feint Master']
    elif u.disc == 'Shadeside Knife':
        order = ['Backstab', 'Fade', 'Slip Away', 'Poisoned Knife', 'Mark the Throat', 'Many Knives']
        if not TUNE['knife_fade']:
            order[1] = 'Smoke Bomb'
        if TUNE['smokeless'] not in ('bomb', 'foe', 'smoke'):
            order.pop(1)
    else:
        order = ['Draw and Cut', 'Through Many' if TUNE['through_many'] else 'Parting Cut', 'Read the Line', 'Cut the Arrow', 'Still Mind']
    actives = ('Through Many', 'Bring It Down', 'Pack', 'Trap', 'Lunge', 'Bind the Blade', 'Many Knives')
    for i, n in enumerate(order):
        if i <= T:
            if not u.has(n):
                give(u, n, *{'Slip Away': ['Slip Away A'], 'Bring It Down': ['Bring It Down A'], 'Lunge': ['Lunge B' if TUNE['lunge_pick'] == 'B' else 'Lunge A'], 'Bind the Blade': ['Bind the Blade B'],
                             'Overbear': ['Overbear A'], 'Through Many': ['Through Many B'] if TUNE['through_many_flame'] else []}.get(n, []))
                if n in actives and n not in u.loadout and len(u.loadout) < 6:
                    u.loadout.append(n)
        else:
            for f in [f for f in u.feats if re.sub(r' (mastery|A|B)$', '', f) == n]:
                del u.feats[f]
            u.loadout = [x for x in u.loadout if x != n]
    return u


def cutter(T):
    """Maya-style Cutter (template): The Art of Cutting."""
    u = base_pc('Mathra', 'Edge', T, (1, 3, 2, 2, 1, 3), 'medium', 'none')
    u.disc = 'Cutter'
    give(u, 'First Cut', 'Clean Line', 'Edge of Intent', 'Half-Step', 'Draw and Cut', 'Parting Cut', 'One Cut',
         'Balanced', 'Piercing', 'Blade at Rest')
    u.loadout = ['Draw and Cut']
    if T >= 3:
        give(u, 'Through the Guard', 'All or Nothing', 'Steady Grip', 'Ahead of the Blade', 'Read the Line',
             'Cut the Arrow')
        u.loadout += ['Through the Guard']
        give(u, 'Return to the Scabbard')
        u.loadout += ['Return to the Scabbard']
    if T >= 5:
        give(u, 'Cut Before the Bow', 'Never Fully Drawn', 'Guard Means Nothing')
        give(u, "Meti's Infinite Edge", 'Between Moments', 'Imperceptible', 'Still Mind', 'Edge Sense',
             'Draw and Cut mastery')
    return edge_ladder(u, T)


def monk(T):
    """Iron Monk brawler (template): Pankrash Circle Fighting, as it was before the December 2026
    rebuild ("the still centre"), like the boss below: builds.py plays the new tree."""
    u = base_pc('Gub', 'Breath', T, (3, 2, 1, 3, 1, 2), 'light', 'none')
    u.disc = 'Iron Monk'
    give(u, 'The Circle', "Lord Intra's Circle", 'One More Cup', 'Pankration Hold', 'Bottle to the Head',
         'Iron Body', 'Anything Is a Weapon')
    u.Armor += 2  # Iron Body, talent A
    u.loadout = ['Bottle to the Head', 'Pankration Hold']
    if T >= 3:
        give(u, 'Bottomless Cup', 'Stagger Aside', 'Artless Strike', 'Fall Down Laughing', 'Mockery', 'Drunken Stagger')
        u.loadout += ['Artless Strike', 'Mockery']
    if T >= 5:
        give(u, 'Again, Stupidly', 'Dedicated to Foolishness', 'Holy Fool', 'The Beetle Cuts the Lion', 'Loose Wrists',
             'Continuous Motion', 'Royalty Has No Steps', 'Bad Time to Swing', 'Humble', 'Hundred Fists',
             'Bottle mastery')
        u.loadout = ['Bottle to the Head', 'Artless Strike', 'Mockery', 'Hundred Fists', 'The Beetle Cuts the Lion',
                     'Royalty Has No Steps']
    if TUNE['monk_humble'] and T < 5:  # at Tier V it's on the list already, and nothing outranks them
        give(u, 'Humble')
        u.feats.pop('Bottle to the Head' if T < 3 else 'Drunken Stagger')
        u.loadout = [x for x in u.loadout if u.has(x)]
    return u


def whitehand(T, attrs=(1, 2, 3, 1, 3, 2), weapon='light', armour='none', name='Seo'):
    """White Hand sorcerer (template): Words of the Art, White."""
    u = base_pc(name, 'Art', T, attrs, weapon, armour)
    u.disc = 'White Hand'
    # Words: Space (free subject), Cut, Bind, Turn, Self. Spells as named on art.md.
    give(u, 'Divided Self', 'Distance Cut', 'Blade of the Self', 'Shared Stillness', 'Like Water',
         'Blink Strike', 'Fold Away', 'Haste', 'Haste A')
    u.loadout = ['Blink Strike', 'Haste', 'Distance Cut', 'Blade of the Self', 'Shared Stillness']
    u.reach = 1
    if T >= 3:
        # + Sight; Cut, Space and Self deepened; Discipline: Slow Time, Space Cut
        give(u, 'Seen and Struck', 'Foreseen', 'Cut deep', 'Space deep', 'Self deep', 'Slow Time', 'Space Cut')
        u.loadout = ['Blink Strike', 'Haste', 'Space Cut', 'Distance Cut', 'Slow Time', 'Blade of the Self']
        u.F += 1  # Self deepened: 1 more Flame at the start of a fight
    if T >= 5:
        # + Open, Time, Unmake, Bind deepened; Discipline: Pocket of Now, Fold Away mastery
        give(u, 'Held Instant', 'Annihilation', 'Bind deep', 'Pocket of Now', 'Fold Away mastery')
        u.loadout = ['Blink Strike', 'Haste', 'Space Cut', 'Distance Cut', 'Pocket of Now', 'Annihilation']
    return u


def knight(T):
    """Belligerent Knight (custom): Pattram Sword Hand."""
    u = base_pc('Grest', 'Iron', T, (3, 1, 2, 2, 1, 3), 'light', 'light', 'Devil')
    u.disc = 'Belligerent Knight'
    give(u, 'Sword Hand', 'Part Flesh', 'First Blood', 'Train Until You Vomit', 'Bloody Charge', 'Grit Teeth',
         'Fed by Wounds')
    u.Edge += 1
    u.F += 1
    u.HP = u.maxHP = u.maxHP + T
    u.loadout = ['Bloody Charge']
    if T >= 3:
        give(u, 'Sunder Armour', 'Two Blows, One Breath', 'A Few Serious Blows', 'Kill to Rest', 'Belligerent Oath',
             'Blood for Blood B')
        u.loadout += ['Belligerent Oath']
    if T >= 5:
        give(u, 'Cleave Bone', 'Three Blows', 'Ruined Body', 'Exhausted Killer', 'Sever Rock', 'Terrible Sight',
             'Serious Blow', 'Evil School', "Knight's Fury", 'Shrug It Off', 'Grit Teeth mastery')
        u.loadout = ['Bloody Charge', 'Belligerent Oath', 'Cleave Bone', 'Sever Rock', 'Terrible Sight', "Knight's Fury"]
    u.vigmax = u.maxHP // 4 + (0 if TUNE['perks'] else 2)
    return knight_ladder(u, T) if TUNE['knight_kit'] else u


KN = {'C': ('Bloody Charge', 'B'), 'G': ('Grit Teeth', 'A'), 'B': ('Blood for Blood', 'A'), 'O': ('Open Wound', 'A'),
      'F': ("Knight's Fury", 'B'), 'S': ('Shrug It Off', 'A'), 'R': ('Roar', 'A'), 'H': ('Headlong', 'A')}
KN_ACT = {'Bloody Charge', 'Open Wound', "Knight's Fury", 'Roar'}


def knight_ladder(u, T):
    """Tier + 1 of the reworked abilities, each with one talent, and one mastery from Tier IV, like the Edge kits."""
    names = {n for n, _ in KN.values()} | {'Belligerent Oath'}  # the oath is only in the saved teammates' kits now
    for f in [f for f in u.feats if re.sub(r' (mastery|A|B)$', '', f) in names]:
        del u.feats[f]
    u.loadout = [x for x in u.loadout if x not in names]
    acts = []
    for c in TUNE['knight_order'][:T + 1]:
        n, tal = KN[c]
        give(u, n, f'{n} {tal}')
        if n in KN_ACT:
            acts.append(n)
        if T >= 4 and n == TUNE['knight_mastery']:
            give(u, f'{n} mastery')
    u.loadout = (acts + u.loadout)[:6]
    return u


def hunter(T):
    """Goblin shadow hunter (template): The Shadow Arts."""
    u = base_pc('Nim', 'Edge', T, (1, 3, 2, 1, 3, 2), 'light', 'light', 'Goblin')
    u.disc = 'The Hunter'
    give(u, 'Clan Initiate', 'Lizard Skin', 'Coated Edge', 'Centipede Grip', 'Unseen Blade', 'Bring It Down', 'Quarry')
    u.Edge += 1
    u.reach = 2  # throwing knives
    u.loadout = ['Bring It Down']
    give(u, 'Bring It Down A')
    if T >= 3:
        give(u, 'Slow Rot', 'Two Venoms', 'Paralysing Dose', "Wasp's Brand", "Hunter's Patience", 'Pack')
        u.loadout += ['Paralysing Dose', 'Pack']
    if T >= 5:
        give(u, 'Screaming Dose', 'Black Lotus', 'Lizard Patience', 'Four Knives', 'Wolf Pair', 'Two Marks',
             'Silver Blades of Ovis', "Wasp's Eye", 'Trap', 'Unseen mastery')
        u.loadout = ['Bring It Down', 'Paralysing Dose', 'Black Lotus', 'Four Knives', 'Pack', "Wasp's Eye"]
    if TUNE['beast'] and u.has('Pack'):
        del u.feats['Pack']
        u.loadout = [x for x in u.loadout if x != 'Pack']
    return edge_ladder(u, T)


def halobearer(T):
    """Halo-Bearer (custom): Medicine Palm."""
    u = base_pc('Ama', 'Breath', T, (2, 2, 2, 3, 1, 2), 'medium', 'light')
    u.disc = 'Halo-Bearer'
    if not TUNE['palm']:
        give(u, 'Healing Press', 'Set the Bone', 'Wrong Meridian', 'Point of Pain', 'Burn Bright A', 'Shelter in Light',
             'Shared Flame')
        u.loadout = ['Wrong Meridian', 'Set the Bone']
        if T >= 3:
            give(u, 'Two Hands', 'Long Ache', 'Blood Runs Backward', 'Physician, Heal Yourself', 'Vigor Wash', 'Flame Lance')
            u.loadout += ['Vigor Wash', 'Flame Lance']
        if T >= 5:
            give(u, 'Close the Channel', "Doctor's Knowledge", 'Re-align', 'Set It Right', 'Last Press', 'Herb Lore',
                 'Stop the Heart', 'Diagnosis', 'Rekindle', 'Blaze of Glory', 'Burn Bright mastery')
            u.loadout = ['Wrong Meridian', 'Vigor Wash', 'Flame Lance', 'Stop the Heart', 'Re-align', 'Rekindle']
            u.halo = 4 if 'Already Burning' in u.perks else 3
        return u
    # Ama keeps the oath: healing and Quiet Hands, never a Forbidden Point
    give(u, 'Healing Press', 'Set the Bone', 'Wrong Meridian', 'Lock the Knee', 'Burn Bright A', 'Shelter in Light',
         'Shared Flame')
    u.loadout = ['Wrong Meridian', 'Set the Bone']
    if T >= 3:
        give(u, 'Two Hands', 'Long Ache', 'Three Points', 'Close the Channel', 'Point of Pain', 'Vigor Wash', 'Flame Lance')
        u.loadout += ['Vigor Wash', 'Flame Lance', 'Close the Channel']
    if T >= 5:
        give(u, "Doctor's Eye", 'Physician, Heal Yourself', 'Re-align', 'Herb Lore', 'Last Press',
             'Diagnosis', 'Still the Heart', 'Rekindle', 'Blaze of Glory', 'Burn Bright mastery')
        u.loadout = ['Wrong Meridian', 'Close the Channel', 'Still the Heart', 'Re-align', 'Vigor Wash', 'Flame Lance']
        u.halo = 4 if 'Already Burning' in u.perks else 3
    return u


def wordsmith(T, attrs=(1, 3, 2, 2, 2, 2), weapon='light', armour='none', name='Ves'):
    """Word-Smith (custom): Words of the Art, Red-White."""
    u = base_pc(name, 'Art', T, attrs, weapon, armour)
    u.disc = 'Word-Smith'
    # Words: Cut and Bind free (core trait), Flesh free (Art Path), + Mind, Turn, Shape; + Command Presence.
    give(u, 'Voice of Command', 'PERISH', 'FALL', 'Mind Spike', 'Knit', 'Echo A', 'BURN', 'Command Presence')
    u.reach = 1
    u.loadout = ['PERISH', 'BURN', 'FALL']
    if T >= 3:
        # by the old rung 2, Words reach one band further; + Heart, Cut and Flesh deepened; SILENCE
        give(u, 'Cut deep', 'Flesh deep', 'SILENCE')
        u.reach = 3 if TUNE['art_rungs'] else 1
        u.loadout += ['SILENCE']
    if T >= 5:
        # + Unmake, Soul, Bind deepened, Mind deepened; Shout Down, BREAK
        give(u, 'House of Mirrors', 'Unmake the Body', 'Bind deep', 'Shout Down', 'BREAK', 'BURN mastery')
        u.loadout = ['PERISH', 'BURN', 'FALL', 'Unmake the Body', 'House of Mirrors', 'BREAK']
    return u


# The other eight Disciplines (disciplines.md). Each kit puts a Discipline on a character: its core
# trait and Path rider come from u.disc, its abilities are feats. Rung 1 holds two abilities, Tier III
# two more and Tier V two more and a mastery, as the builds above do. disciplines.py puts each kit on
# the characters above in place of their own Discipline.

def kit_juggernaut(u, T):
    u.disc = 'Juggernaut'
    give(u, 'Momentum', 'Rolling Thunder' if TUNE['hide'] == 'move' else 'Iron Hide', *(['Momentum A'] if TUNE['jugg_momentum_a'] else []))
    u.Armor += TUNE['hide'] != 'move'  # Iron Hide
    if T >= 3:
        give(u, 'Collide', 'Collide B', 'Wrecking Ball', 'Wrecking Ball B')
        u.loadout += ['Collide', 'Wrecking Ball']
    if T >= 5:
        give(u, 'Brace', 'Brace A', 'Grab and Throw', 'Grab and Throw A', 'Momentum mastery')
        u.loadout += ['Grab and Throw']


def kit_boss(u, T):
    u.disc = 'The Boss'
    give(u, 'Get Him!', 'Get Him! A', 'Meat Shield', 'Meat Shield A')
    u.loadout += ['Get Him!']
    if T >= 3:
        give(u, 'Make an Example', 'Make an Example A', 'Swarm', 'Swarm B')
        u.loadout += ['Make an Example']
    if T >= 5:
        give(u, 'Rally', 'Rally A', "You'll Pay for That", 'Get Him! mastery')
        u.loadout += ['Rally']


def kit_shadeside(u, T):
    _kit_shadeside(u, T)
    edge_ladder(u, T)


def _kit_shadeside(u, T):
    u.disc = 'Shadeside Knife'
    give(u, 'Backstab', 'Backstab A')
    u.loadout.append('Backstab')
    if TUNE['knife_fade']:
        give(u, 'Fade', 'Fade B')
        u.loadout.append('Fade')
    if T >= 3:
        give(u, 'Poisoned Knife', 'Slip Away', 'Slip Away A')
    if T >= 5:
        give(u, 'Mark the Throat', 'Many Knives', 'Backstab mastery')
        u.loadout += ['Many Knives']


def kit_duellist(u, T):
    _kit_duellist(u, T)
    edge_ladder(u, T)


def _kit_duellist(u, T):
    u.disc = 'Duellist'
    give(u, 'Parry', *('Parry ' + x for x in TUNE['parry_pick']))
    if TUNE['duel'] in ('old', 'parry'):
        give(u, 'Second Intention', 'Second Intention A')
    if T >= 3:
        give(u, 'Bind the Blade', 'Bind the Blade B', 'Lunge', 'Lunge B' if TUNE['lunge_pick'] == 'B' else 'Lunge A')
        u.loadout += ['Bind the Blade', 'Lunge']
        if TUNE['bind_pick'] in ('A', 'both'):
            give(u, 'Bind the Blade A')
    if T >= 5:
        give(u, 'Overbear', 'Overbear A', 'Feint Master')
        if TUNE['lunge_pick'] == '' and TUNE['bind_pick'] not in ('mastery', 'both'):
            give(u, 'Parry mastery')
    if T >= 4 and TUNE['lunge_pick'] == 'mastery':
        give(u, 'Lunge', 'Lunge mastery')
    if T >= 4 and TUNE['bind_pick'] in ('mastery', 'both'):
        give(u, 'Bind the Blade mastery')


def kit_atru(u, T):
    u.disc = 'Atru Mystic'
    give(u, 'Curse', 'Curse B', 'Contradiction', 'Contradiction A')
    u.loadout += ['Curse']
    if T >= 3:
        give(u, 'Litany', 'Litany A', 'Martyrdom', 'Martyrdom A')
        u.loadout += ['Litany']
    if T >= 5:
        give(u, 'Hold Both', 'Blessing', 'Contradiction mastery')
        u.loadout += ['Blessing']


def kit_master(u, T):
    u.disc = 'The Master'
    give(u, 'Swat Flies', 'Swat Flies B', 'Lesson by Pain', 'Lesson by Pain B')
    u.loadout += ['Lesson by Pain']
    if T >= 3:
        give(u, 'Impatient', 'Impatient B', 'Second Student')
    if T >= 5:
        give(u, 'Deep Root', 'Deep Root A', 'Dragon Swallows the Mountain', 'Swat Flies mastery')
        u.Armor += 2  # Deep Root, talent A


def redhand(T, attrs=(1, 2, 3, 1, 3, 2), weapon='light', armour='none', name='Cio'):
    """Red Hand sorcerer: Words of the Art, Red."""
    u = base_pc(name, 'Art', T, attrs, weapon, armour)
    u.disc = 'Red Hand'
    # Words: Stone (free subject), Steel, Cut, Bind, Turn, Shape; Command Matter (Red)
    give(u, 'Command Matter', 'Rising Spike', 'Stone Grip', 'Rising Wall', 'Arm the Hand',
         'Stone Fist', 'Stone Fist A', 'Shape Weapon')
    u.reach = 3  # Stone Fist reaches Long (talent A)
    u.loadout = ['Stone Fist', 'Rising Spike', 'Stone Grip', 'Arm the Hand']
    if T >= 3:
        # + Paper; Stone and Cut deepened; Melt Armour, Paper Soldiers
        give(u, 'Stone deep', 'Cut deep', 'Melt Armour', 'Melt Armour B', 'Paper Soldiers', 'Paper Soldiers A')
        u.loadout = ['Stone Fist', 'Rising Spike', 'Melt Armour', 'Paper Soldiers', 'Stone Grip']
    if T >= 5:
        # + Unmake, Bind deepened; Turn to Salt, Quicksand; Stone Fist mastery
        give(u, 'Fall of Stone', 'Bind deep', 'Turn to Salt', 'Turn to Salt A', 'Quicksand', 'Quicksand B',
             'Stone Fist mastery')
        u.loadout = ['Stone Fist', 'Melt Armour', 'Paper Soldiers', 'Turn to Salt', 'Fall of Stone', 'Rising Spike']
    return u


def refined(T, attrs=(1, 3, 2, 2, 2, 2), weapon='light', armour='none', name='Lua'):
    """The Refined: Words of the Art, Red-White (mind)."""
    u = base_pc(name, 'Art', T, attrs, weapon, armour)
    u.disc = 'The Refined'
    # Words: Mind (free subject), Cut, Bind, Turn; Voice of Command (Red-White)
    give(u, 'Voice of Command', 'Platinum Silk', 'Exquisite', 'Mind Spike', 'Lull', 'Mirror Image',
         'Lovely Lie', 'Lovely Lie A', 'Whisper Doubt', 'Whisper Doubt A')
    u.Armor += 1   # Platinum Silk
    u.Edge += TUNE['silk_dmg']
    u.reach = 1
    u.loadout = ['Mind Spike', 'Lull', 'Whisper Doubt']
    if T >= 2 and TUNE['art_rungs']:
        u.Armor += 1
        u.reach = 2
    if T >= 3:
        # + Heart, Mind deepened; Bend the Mind, Double
        give(u, 'Hate', 'Mind deep', 'Bend the Mind', 'Bend the Mind A', 'Double')
        u.loadout = ['Mind Spike', 'Whisper Doubt', 'Bend the Mind', 'Double', 'Lull']
    if T >= 5:
        # + Unmake, Bind deepened; Pact, Contract; Lovely Lie mastery
        give(u, 'House of Mirrors', 'Bind deep', 'Pact', 'Pact B', 'Contract', 'Contract B', 'Lovely Lie mastery')
        u.loadout = ['Mind Spike', 'Whisper Doubt', 'Bend the Mind', 'Double', 'Contract', 'House of Mirrors']
    return u


KITS = {'Juggernaut': kit_juggernaut, 'The Boss': kit_boss, 'Shadeside Knife': kit_shadeside,
        'Duellist': kit_duellist, 'Atru Mystic': kit_atru, 'The Master': kit_master}


def command_presence(u):
    """What Command Presence adds to a character's total in a clash of wills."""
    if not u.has('Command Presence'):
        return 0
    return 2 if TUNE['command'] == 'boon' else (u.T + 1) // 2


def crew_threshold(T):
    """The Boss's crew's mob threshold at the Boss's Tier T (disciplines.md, The Crew)."""
    return {'fixed': 3, 'tier': T + 2, 'tier2': 2 * T + 1, 'tier3': 3 * T, 'tier1': T + 1, 'least3': max(3, T)}[TUNE['crew_thr']]


def crew_size(T):
    """How many lackeys the Boss brings at Tier T."""
    if TUNE['crew_rungs']:
        return 6 if T >= 2 else 4
    return 4 + T if TUNE['crew_size'] == 'tier' else TUNE['crew_size']


def make_minion(owner, kind, bodies, Def, T, guard, edge, thr):
    """A mob that fights for a character and acts on their turn: the Boss's crew, paper soldiers."""
    u = U(f"{owner.name}'s {kind}", 'pc', T, Def, 0, 0, guard, edge, 0, kind='mob')
    u.bodies = u.start_bodies = bodies
    u.thr = thr
    u.ftags = {'norout': True}
    u.role = ''
    u.owner, u.kind_minion = owner, kind
    u.bare = True
    u.pos = owner.pos
    u.oath = None
    u.first_curse = False
    u.circle_round = -1
    u.pressed_twice = False
    return u


def make_lieutenant(owner, no, alone):
    """The Boss's Lieutenant (disciplines.md; play.md): an elite of the Boss's Tier, every number 1 lower and a third of the HP."""
    T = owner.T
    u = U(f"{owner.name}'s Lieutenant{no or ''}", 'pc', T, 7, ((6, 8, 11, 13, 15) if TUNE['lieut_hp'] == 'third' else (13, 17, 22, 26, 31))[T - 1], 0, T + 2, T, T - 1, kind='elite', reach=owner.reach)
    u.vigmax = 0
    u.owner, u.kind_minion = owner, 'lieut'
    u.bare = True
    u.scar = True  # a Scar is for heroes
    u.pos = owner.pos
    u.oath = None
    u.first_curse = False
    u.circle_round = -1
    u.pressed_twice = False
    u.struck_this_turn = lambda: False
    u.role = ''
    if TUNE['lieut_acts']:
        u.F = 0
    u.turns = 1 if alone or no or TUNE['lieut_acts'] else int(TUNE['lieut_turns'])  # a second one takes one turn
    u.turned = 0  # the last round it acted beside the Boss
    return u


def bare(path):
    def mk(T):
        u = base_pc(path, path, T, (2, 2, 2, 2, 2, 2), 'medium', {'Iron': 'heavy', 'Breath': 'light'}.get(path, 'none'))
        u.disc = ''
        u.bare = True
        return u
    return mk


PARTIES = {
    'bare': [bare('Iron'), bare('Edge'), bare('Breath'), bare('Art')],
    'templates': [wall, cutter, monk, whitehand],
    'custom': [knight, hunter, halobearer, wordsmith],
}


# ---------------------------------------------------------------- foes

def load_foes():
    """{name: dict(stats..., text)} from the compendium and foes.md."""
    TYPE = re.compile(r'(?:Tier (I|II|III|IV|V)|counts as Tier (VI)\)?) (mob|standard|elite|Legend)(?:, ([a-z]+))?')
    STATS_RE = re.compile(r'Def (\d+), Guard (\d+), To hit \+\d+, Damage \+(\d+), Armor (\d+), '
                          r'(?:HP \(?(\d+)(?: × player characters)?|threshold (\d+), (\d+) bodies)')
    foes = {}  # without the extra HP, damage and bodies the blocks print: foe_hp, foe_edge_T and sim.FOE_HP put them back
    pages = [os.path.join(ROOT, 'foes.md')]
    cdir = os.path.join(ROOT, 'compendium')
    pages += sorted(os.path.join(cdir, p) for p in os.listdir(cdir) if p.endswith('.md'))
    for path in pages:
        name, cur, after = None, None, None
        for line in open(path, encoding='utf-8'):
            if line.startswith('### ') or line.startswith('## '):
                name = line.lstrip('#').strip() if line.startswith('### ') else None
                cur = after = None
                continue
            m = re.match(r'\*\*(.+?)\*\* \*\((.+?)\)\*\. (.*)', line)
            if m:
                name, head, rest = m.groups()
                line = head + ' ' + rest
                cur = None
            t, s = TYPE.search(line), STATS_RE.search(line)
            if name and t and s:
                T = ROMAN[t.group(1) or t.group(2)]
                cur = dict(name=name, T=T, kind=t.group(3), role=t.group(4) or '',
                           Def=int(s.group(1)), Guard=int(s.group(2)), Edge=int(s.group(3)) - sim.FOE_BONUS * T, Armor=int(s.group(4)),
                           HP=round(int(s.group(5) or 0) / 1.5), thr=int(s.group(6) or 0), bodies=round(int(s.group(7) or 0) / 1.25),
                           text=line, moves='', page=os.path.basename(path))
                foes[name] = cur
                continue
            if cur is not None and line.startswith('**Attacks.**'):
                after = cur  # the moves come after this line; RULES['foe_text'] says if they're used
                cur = None
            elif after is not None and line.startswith('- '):
                after['moves'] += '\n' + line.strip()
            elif after is not None and line.strip():
                after = None
            if cur is not None and line.startswith('- '):
                cur['text'] += '\n' + line.strip()
            elif cur is not None and line.strip() == '':
                pass
            elif cur is not None and not line.startswith('- '):
                cur = None
    for name, x in _blocks().items():
        if name in foes:
            foes[name]['move'] = x
    for name, x in foe_moves.moves().items():
        if name in foes:
            foes[name]['fx'] = x
    return foes


def _blocks(seen={}):
    """{foe: how it reaches and moves}, from the same reading of the stat blocks that play mode uses (hooks/foe_blocks.py).
    reach; slip: free bands a turn; leaves: no Withdraw to pay; keeps: it stays away from anyone who fights at Close;
    steps: it steps back after attacking; charge: Rush and Strike as one action; smoke: bands it gets away when bloodied."""
    if seen:
        return seen
    sys.path.insert(0, os.path.join(ROOT, '..', '..', 'hooks'))
    import foe_attacks
    import foe_blocks
    docs = os.path.join(ROOT, '..')
    arms = foe_attacks.load(docs, ('Bladed', 'Unarmed', 'Bow', 'Thrown', 'Smashing', 'Gun'))
    by_hand = {'Axe Gang': 1, 'Chain-blade priest': 1, 'Oscar (Dhuutholmel)': 2, 'Praman Nand': 1}  # play.js writes these foes out itself
    for name, b in foe_blocks.compile_all(docs).items():
        x, role = b['fx'], b['role']
        reach = max(x.get('reach', 0), by_hand.get(name, 0), 1 if 'Thrown' in arms.get(name, {}).get('tags', []) else 0)
        away = x.get('sig', {}).get('self', {}).get('move', 0) if x.get('sig', {}).get('when') == 'bloodied' else 0
        seen[name] = dict(reach=reach, slip=x.get('slip', 0), charge='charge' in x, smoke=x.get('smoke', 0) or away,
                          leaves=bool(role == 'skirmisher' or x.get('noWithdraw') or x.get('flies')),
                          keeps=reach >= 2 and role not in ('brute', 'defender'), steps=role == 'skirmisher')
    return seen


def armed(f, seen={}):
    """Does the foe's Attacks line name a weapon it holds? (combat.md, Disarmed)"""
    if not seen:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'hooks'))
        import foe_attacks
        for n, a in foe_attacks.load(os.path.join(ROOT, '..'), ('Bladed', 'Unarmed', 'Bow', 'Thrown', 'Smashing', 'Gun')).items():
            seen[n] = 'Unarmed' not in a['tags'] and bool(a['tags'] or re.search(r'staff|staves|cane|whip', a['text']))
    return seen.get(re.sub(r' (?:[A-Z]|\d+)$', '', f.name), False)


STATUS_WORDS = ['Poisoned', 'Immobile', 'Prone', 'Dazed', 'Stunned', 'Vulnerable', 'Weakened', 'Sealed', 'Blinded',
                'Pacified', 'Hatred', 'Exposed']


def foe_tags(f):
    t = f['text'] + (f.get('moves', '') if RULES['foe_text'] else '')
    lo = t.lower()
    tags = {}
    for line in t.split('\n'):
        l = line.lower()
        if 'signature' in l:
            sig = dict(area=any(w in l for w in ('wave', 'burst', 'field', 'sweep', 'every foe', 'everyone')),
                       st=[w for w in STATUS_WORDS if w.lower() in l and w != 'Exposed'],
                       noguard='ignor' in l and 'guard' in l, text=line)
            tags['signature'] = sig
            continue
        g = re.search(r'gambit(?:,| \() ?(\d) flame', l)
        if g and 'phase' not in l:
            sts = [w for w in STATUS_WORDS if w.lower() in l]
            if sts:
                tags.setdefault('gambits', []).append((int(g.group(1)), sts, line))
        if 'phase 2' in l:
            tags['phase2'] = l
        if 'phase 3' in l:
            tags['phase3'] = l
        if ('strike in a sweep' in l or 'strike in a wave' in l) and 'signature' not in l and 'once a fight' not in l:
            tags['area_strike'] = True
    lo = '\n'.join(l for l in lo.split('\n') if 'signature' not in l and 'once a fight' not in l)
    if re.search(r'reach(?:es)? long|out to long|attacks reach long', lo):
        tags['reach'] = 3
    elif re.search(r'reach(?:es)? medium|attacks reach medium|at medium', lo):
        tags['reach'] = 2
    elif re.search(r'reach(?:es)? short|reach short', lo):
        tags['reach'] = 1
    if re.search(r'strikes? (?:leave|leaves) the target poisoned|its strikes leave the target poisoned|sterilize', lo):
        tags['poison'] = True
    if 'immobile' in lo and 'strike' in lo and 'on a hit' in lo:
        tags['immobile_hit'] = True
    if 'vulnerable for the fight' in lo:
        tags['vuln_hit'] = True
    if 'rolls twice and keeps the better' in lo:
        tags['twin'] = True
    if 'turned back on the attacker' in lo:
        tags['mirror'] = True
    if 'pursuer template' in lo or 'bounty known' in lo or 'exposed to its first strike' in lo or 'exposed to her first strike' in lo:
        tags['bounty'] = True
    if 'starts the fight concealed' in lo or 'starts concealed' in lo:
        tags['concealed'] = True
    if 'leader' in f['role'] or 'never rout' in lo or 'mindless' in lo or 'never routs' in lo:
        tags['norout'] = True
    if 'loses 2 flame' in lo:
        tags['drain'] = True
    if 'devil' in lo or f['page'] == 'devils.md' or 'black flame' in lo:
        tags['devil'] = True
    if 'ignore armor' in lo and 'phase' not in lo:
        tags['pen'] = True
    return tags


def foe_book(name, seen={}):
    """A stat block by its name or its slug, for foes that turn up in the middle of a fight."""
    if not seen:
        seen.update({foe_moves.slug(n): f for n, f in load_foes().items()})
    return seen.get(foe_moves.slug(name))


def make_foe(f, players=4, tag=''):
    k = f['kind']
    tags = foe_tags(f)
    if k == 'mob':
        u = U(f['name'] + tag, 'foe', f['T'], f['Def'], 0, f['Armor'], f['Guard'], f['Edge'], 0, kind='mob')
        u.bodies = u.start_bodies = f['bodies']
        u.thr = f['thr']
    else:
        flame = {'standard': f['T'] - 1, 'elite': f['T'], 'Legend': f['T'] + 1}[k]
        hp = f['HP'] * (players if k == 'Legend' else 1)
        turns = {'standard': 1, 'elite': 2, 'Legend': players}[k]
        u = U(f['name'] + tag, 'foe', f['T'], f['Def'], hp, f['Armor'], f['Guard'], f['Edge'], flame, kind=k, turns=turns)
    if RULES['foe_text']:  # the moves come from fx, so the keywords only say what kind of foe it is
        foe_moves.arm(u, f)
        tags = {k: v for k, v in tags.items() if k == 'devil' or k == 'norout' and 'leader' in f['role']}
        tags.update({k: True for k, on in (('mirror', u.fx.get('mirror')), ('concealed', u.fx.get('hide')), ('signature', u.fx.get('sig'))) if on})
        if 'signature' in tags:
            tags['signature'] = {'area': bool(u.fx['sig'].get('area') and u.fx['sig'].get('dmg'))}
    u.ftags = tags
    u.reach = tags.get('reach', 0)
    if (RULES['foe_text'] or RULES['foe_range']) and 'move' in f:
        u.reach = f['move']['reach']
        if RULES['foe_range']:
            u.go = f['move']
    u.role = f['role']
    if tags.get('concealed'):
        u.st['Concealed'] = 99
    return u


# ---------------------------------------------------------------- encounters

# (label, Tier, budget, [(foe name, count)], start distance in bands)
ENCOUNTERS = [
    ('Toll on the Broken Bridge', 1, 'Standard', [('King of the Broken Bridge', 1), ('Axe Gang', 1), ('Canallan', 2)]),
    ('Night in the Hollows', 1, 'Hard', [("Butchers' Guild legion", 2), ('Gutternight pushers', 1), ('Gossip dog', 1)]),
    ("Praman Nand's daughters", 1, 'Hard', [('Sweetie Pie and Honey Bunch', 2), ('Devil gang bruiser', 1), ('Rog', 1)]),
    ("Devils' night out", 2, 'Standard', [('Red devil war-band', 1), ('Red war devil', 2), ('Blue imp', 1), ('Market cutpurses', 1)]),
    ("Oscar's betrayal", 2, 'Hard', [('Oscar (Dhuutholmel)', 1), ('Red devil war-band', 1), ('Red war devil', 1), ('Hunter School killer', 1)]),
    ('Raid on the Golden Pearl', 2, 'Deadly', [('Omun Vash', 1), ('KILL BOSS', 1), ('Pale cacodaemon gang', 1)]),
    ('The Prison of Air', 3, 'Standard', [('Prison of Air ambushers', 1), ('Chain-blade priest', 3)]),
    ('The Pursuers catch up', 3, 'Hard', [('Layla Brimstone', 1), ('Eris-Lo Kai', 1), ('Blue Bellied Meng and Red Tusked Saar', 2), ('Crimson Lamb mercenaries', 1)]),
    ('Fire over Hell 71', 3, 'Deadly', [('Praman Nand', 1), ('Sweetie Pie and Honey Bunch', 2), ('Guild thugs', 1)]),
    ("Thorn on the King's Road", 4, 'Standard', [('Thorn lance', 1), ('Void-drift devils', 1), ('Thorn Knight captain', 1)]),
    ("The satrap's court", 4, 'Hard', [('Imperial satrap', 1), ('Ring of Power champion', 2), ('Imperial legion', 1)]),
    ('The vault of Ynamon', 4, 'Deadly', [('000001', 1), ('Chain-blade priest', 1), ('Priests of the Count', 1)]),
    ('Audience with the Court', 5, 'Standard', [("Judge of the Heretic's Court", 2), ('Armour-bound devil', 1), ('Gilded devil broker', 1), ('Red devil war-band', 1)]),
    ("The Republic's last guard", 5, 'Hard', [("Star Emperor's emissary", 1), ('Imperial satrap', 2), ('Imperial legion', 1), ('Celestial Guard', 1)]),
    ('Tea with Juggernaut Star', 5, 'Deadly', [('6 Juggernaut Star', 1), ('Thorn lance', 1), ('Thorn outrider', 2)]),
]


# ---------------------------------------------------------------- the fight

BAD = ('Stunned', 'Dazed', 'Immobile', 'Sealed', 'Vulnerable', 'Weakened', 'Exposed', 'Poisoned', 'Prone', 'Pacified', 'Hatred', 'Blinded', 'Disarmed', 'Bleeding')


class Fight(foe_moves.Moves):
    BAD, FIELD, TUNE, make_foe, foe_book = BAD, FIELD, TUNE, staticmethod(lambda f: make_foe(f)), staticmethod(lambda n: foe_book(n))

    def __init__(self, pcs, foes, rng=random, rules=RULES):
        self.pcs, self.foes, self.rng, self.R = pcs, foes, rng, rules
        for p in pcs:  # a Scar is once a session: some fights start with it already spent
            p.scar = rng.random() >= rules.get('scar_ready', 1.0)
        self.foe_went_for, self.foe_landed, self.again = {}, {}, None  # foes: who attacked whom this round, who hit whom last
        self.round = 0
        self.now = None  # whose turn it is
        self.turn_id = 0
        self.metrics = dict(options=[], loadout_opts=[], targets=[], interrupt_prompts=0, pc_turns=0,
                            triggers=[], sig_used=Counter(), declares=0, clashes=0, clash_won_def=0,
                            scars=0, defeats=0, halo_peak={}, shaken=Counter(), foe_sig_halo=0)
        for p in pcs:
            buy_talents(p)
            p.pos = 0
            # Halo cools by 2 between fights and never carries above 5; a start value is a minimum
            if rules.get('halo_carry') and p.name in HALO_END and rng.random() < 0.5:
                p.halo = max(p.halo, min(5, HALO_END[p.name] - 2))
        self.striker = None  # whose Strike is under way
        self.fresh = {}  # Legend status window: (id, status) -> the Legend's turn count when it was put on
        if rules.get('foe_hp', 1) != 1:
            for f in foes:
                if f.mob:
                    f.bodies = f.start_bodies = min(12, round(f.bodies * rules['foe_hp']))
                else:
                    f.HP = f.maxHP = round(f.maxHP * rules['foe_hp'])
        for i, f in enumerate(foes):
            f.pos = 2 if f.reach < 2 else 3
        self.traps = []        # the Hunter's: (who set it, band, 'Trap' or 'Deadly Trap')
        self.minions = []      # the Boss's crew, paper soldiers: they fight on the party's side
        self.features = defaultdict(set)  # band -> features a Red Hand made ('high', 'cover', 'hazard')
        self.answer = None     # Atru's Answer: (the Mystic, last round it lasts)
        self.pile = None       # That's Our Boss!: (target, round)
        for p in pcs:
            if p.disc == 'The Boss':
                self.minions.append(make_minion(p, "crew", crew_size(p.T), Def=7 + (1 if p.T >= 2 and TUNE['crew_rungs'] else 0),
                                                T=1, guard=2, edge=1, thr=crew_threshold(p.T)))
                if p.has('Lieutenant'):  # each takes the place of a lackey
                    c, n = self.minions[-1], 2 if p.has('Lieutenant mastery') and not TUNE['lieut_acts'] else 1
                    c.bodies = c.start_bodies = min(c.bodies - n, TUNE['lieut_left'])
                    c.down = c.bodies <= 0
                    self.minions += [make_lieutenant(p, k, len(pcs) == 1) for k in range(n)]

    # --- helpers
    def L(self, s):
        LOG(s)

    def allies(self, u):
        return [x for x in (self.pcs if u.side == 'pc' else self.foes) if x.alive()]

    def enemies(self, u):
        if u.side == 'pc':
            return [x for x in self.foes if x.alive() and not x.vanished]
        return [x for x in self.pcs + self.minions if x.alive() and not x.vanished]

    def lieuts(self, u, fallen=False):
        return [m for m in self.minions if m.owner is u and m.kind_minion == 'lieut' and (fallen or m.alive())]

    def lackeys(self, u):
        """The Boss's crew and Lieutenants still standing."""
        c = self.crew(u)
        return ([c] if c is not None and c.alive() else []) + self.lieuts(u)

    def crew(self, u):
        return next((m for m in self.minions if m.owner is u and m.kind_minion == 'crew'), None)

    def heroics(self, u, why=''):
        """Iron's Path mechanic: once a round, when a foe's Strike hits you, 1 Flame.
        (The old text: when the Discipline's trigger happens, and +1 damage on the next Strike.)"""
        if u is None or u.side != 'pc' or u.path != 'Iron' or not u.alive() or u.once['heroics_r'] == self.round:
            return
        u.once['heroics_r'] = self.round
        self.add_flame(u, 1)
        use(u, 'Heroics')
        if TUNE['one_mechanic']:
            self.L(f'      Heroics ({why}): {u.name} gains 1 Flame.')
            return
        u.next_edge = 1
        self.L(f'      Heroics ({why}): {u.name} gains 1 Flame and +1 damage on the next Strike.')

    def old_heroics(self, u, why=''):
        """A Discipline's own Heroics trigger, from before the Paths had one mechanic each."""
        if not TUNE['one_mechanic']:
            self.heroics(u, why)

    def stampede(self, u, why):
        """Unstoppable: once a round, a Rush or a collision gives the Juggernaut 1 Flame (it was their Heroics)."""
        if not TUNE['one_mechanic']:
            self.heroics(u, why)
        elif TUNE['jugg_flame'] and TUNE['unstoppable'] == 'flame' and u.once['stampede_r'] != self.round:
            u.once['stampede_r'] = self.round
            self.add_flame(u, 1)
            use(u, 'Unstoppable (Flame)')

    def on_pc_attacked(self, a, t):
        """Any attack on a character: Wall of Throne's Heroics trigger."""
        for w in self.pcs:
            if w is not t and w.alive() and w.disc == 'Wall of Throne' and at_close(w, t):
                self.old_heroics(w, f'{t.name} attacked at Close')
                if (TUNE['iron_review'] or TUNE['tenets'] == 'ally') and w.has('Tenets') and not a.guilty:
                    a.breaks_law = True  # Guilty once this attack is rolled
            if TUNE['wall'] == 'self' and w.alive() and w.has('Tenets') and not a.guilty and (w is t or w.oath_of(' B') and w.post is t):
                a.breaks_law = True

    def pillar_over(self, t):
        """The Wall whose Pillar of Basalt covers a character standing with them, if there is one."""
        return next((w for w in self.pcs if w.alive() and getattr(w, 'pillar', '') and at_close(w, t)), None)

    def foe_step(self, f, t):
        """A foe moves one band toward t. False if a Pillar of Basalt keeps it out."""
        to = f.pos + (1 if t.pos > f.pos else -1 if t.pos < f.pos else 0)
        w = next((w for w in self.pcs if w.alive() and getattr(w, 'pillar', '') and w.pos == to != f.pos and TUNE['wall'] == 'ally'), None)
        if w is not None:
            if not (TUNE['iron_review'] and w.pillar == 'fight' and f.F >= 3):
                self.L(f'    The pillar of basalt keeps {f.name} out.')
                return False
            f.F -= 3
            use(w, 'Pillar of Basalt (3 Flame paid)')
            self.L(f'    {f.name} spends 3 Flame to force its way past the pillar.')
        frm = f.pos
        if to != frm:
            self.gate_strike(f, None)
            if not f.alive():
                return False
        if TUNE['wall_kit'] and to != frm:
            w = next((w for w in self.pcs if w.alive() and w.has('Hold the Gate') and w.pos != to and self.bars(w, f) and not w.S('Stunned')), None)
            if w is not None:
                use(w, 'Hold the Gate')
                f.move_tax = getattr(f, 'move_tax', 0) + 1
                if TUNE['gate'] == 'pass' and w.has('Hold the Gate B'):
                    self.damage(f, w.T, w)
                if w.has('Hold the Gate mastery'):
                    return False
                if not f.alive():
                    return False
        self.move_toward(f, t)
        self.headlong(f, frm)
        return True

    def brace(self, f, t):
        """Brace: a foe that comes to Close is pushed back. Returns True if it was."""
        if not (at_close(f, t) and t.has('Brace') and self.interrupt_free(t) and self.can_pay(t, 'Brace')):
            return False
        self.spend_interrupt(t)
        self.pay(t, 'Brace')
        use(t, 'Brace')
        self.L(f'    {t.name} braces: {f.name} is thrown back.')
        self.push(t, f, 1, label='Brace')
        if t.has('Brace A'):
            self.damage(f, t.Edge, t)
        return True

    def hazard_dmg(self, t, band_):
        """Damage for being pushed into this band: 2 for a hazard; a Red Hand's features are hazards for foes under Living Ground."""
        fs = self.features.get(band_, set())
        if not fs:
            return 0
        rh = next((p for p in self.pcs if p.disc == 'Red Hand'), None)
        lg = rh is not None and rh.halo >= 3 and t.side == 'foe'
        if 'hazard' not in fs and not lg:
            return 0
        if lg:
            return rh.T + 2 if rh.T >= 3 and TUNE['art_rungs'] else 2
        if rh is not None and rh.has('Stone deep'):
            return max(2, rh.T)
        return 2

    def burn_cost(self, u):
        """What BURN costs on top of its wager: 1 less with talent B, which gave Will before every Strike could have it."""
        return TUNE['burn_cost'] - (1 if TUNE['art_will'] and u.has('BURN B') else 0)

    def gather_way(self, a):
        """Unstoppable: once a turn, a Rush or a push gives the Juggernaut vigor."""
        if TUNE['way_vigor'] and a.once['way_t'] != self.turn_id:
            a.once['way_t'] = self.turn_id
            a.vig = max(a.vig, min(a.vigmax, a.vig + int(TUNE['way_vigor']) * a.T))
            use(a, 'Unstoppable (moving)')

    def earthshaker(self, a, t):
        """Juggernaut's Halo active: every other foe at Close to t takes half a's Tier in damage, once a turn, or t itself if there are none."""
        if TUNE['quake'] == 'turn':
            if a.once['quake_t'] == self.turn_id:
                return
            a.once['quake_t'] = self.turn_id
        near = [x for x in self.enemies(a) if x is not t and at_close(x, t)]
        if not near and TUNE['quake_lone'] and t.alive():
            near = [t]
        for o in near:
            self.damage(o, (a.T + 1) // 2 if TUNE['quake_dmg'] == 'half' else a.T if TUNE['quake_dmg'] == 'tier' else int(TUNE['quake_dmg']), a, area=o is not t)
            if a.T >= 3 and TUNE['jugg_rungs']:
                self.status(o, 'Prone')
        use(a, 'Earthshaker (Halo)')

    def push(self, a, t, n=1, label='push'):
        """Push t up to n bands away from a. Returns True if it hit a creature or a hazard."""
        if not t.alive() or t.has('Deep Root') or 'Too Big to Break' in t.race or (t.disc == 'The Master' and t.halo >= 3):
            return False
        d = 1 if t.pos >= a.pos else -1
        hit = False
        for _ in range(n):
            nxt = t.pos + d
            others = [x for x in self.pcs + self.foes + self.minions if x.alive() and x is not t and x is not a and x.pos == nxt]
            t.pos = nxt
            hz = self.hazard_dmg(t, nxt)
            if hz:
                self.L(f'      {t.name} is pushed into a hazard.')
                self.damage(t, hz, a)
                hit = True
            if others:
                self.L(f'      {t.name} is pushed into {others[0].name}.')
                hit = True
                if a.has('Collide') and label in ('Collide', 'Grab and Throw'):
                    o = others[0]
                    if label == 'Collide' or a.has('Grab and Throw A'):
                        self.damage(t, a.Edge, a)
                        if o.side != a.side:
                            self.damage(o, a.Edge, a)
                break
        self.L(f'      {t.name} is pushed to band {t.pos}.')
        if a.disc == 'Juggernaut':
            self.gather_way(a)
            if hit:
                self.stampede(a, 'collision')
            if a.halo >= 3:  # Earthshaker
                self.earthshaker(a, t)
        return hit

    def collision_behind(self, a, t, n=1):
        """Would pushing t n bands away from a run it into a creature or hazard?"""
        d = 1 if t.pos >= a.pos else -1
        for k in range(1, n + 1):
            b = t.pos + d * k
            if any(x.alive() and x is not t and x is not a and x.pos == b for x in self.pcs + self.foes + self.minions):
                return True
            if self.hazard_dmg(t, b):
                return True
        return False

    def humble(self, a, t):
        """Humble: a foe of a higher Tier the Iron Monk hasn't Struck yet (the old text: hasn't attacked yet)."""
        return a.has('Humble') and self.tier(t) > self.tier(a) and not a.once[('humble', id(t))]

    def scale(self, a, t, art=False):
        s = max(-3, min(3, self.tier(a) - self.tier(t)))
        if a.has('Made Against Giants') and s < 0:
            s = 0
        return s

    def tier(self, u):
        """Tier for Scale. The halo_tier proposal adds 1 at Halo 6+."""
        return u.T + (1 if self.R.get('halo_tier') and u.halo >= 6 else 0)

    def builds_halo(self, u):
        return u.side == 'pc' or (self.R.get('foe_halo') and u.kind in ('elite', 'Legend'))

    def guard_vs(self, a, t):
        g = t.G - t.press
        if t.press:
            fl = self.R.get('guard_floor', 0)
            g = max(g, min(t.G, t.T if fl == 'tier' else fl))
        if t.mob:
            g = t.G
        if t.has('Blood for Blood A') and t.bloodied() and TUNE['knight'] != 'flame':
            if TUNE['blood_a'] == 'guard':
                g += 2 if t.has('Blood for Blood mastery') else 1
        if t.S('Bleeding') and t.has('Open Wound'):
            g += TUNE['wound_guard'] + (TUNE['wound_guard_a'] if t.has('Open Wound A') else 0)
        if t.S('Hatred') and t.hated is not None and getattr(t, 'roared', None) is t.hated:
            g -= 1  # Roar mastery
        if a.has('Tenets') and t.guilty and not TUNE['lone_wall']:
            g -= 2
        if TUNE['quarry'] == 'guard' and TUNE['beast'] != 'map' and a.disc == 'The Hunter' and a.quarry is t:
            g -= 2  # Quarry
        if t.phase >= 2 and getattr(t, 'phase_guard', 0):
            g -= t.phase_guard
        return max(0, g)

    def lit(self, u):
        """Capstones and Tier IV once-a-fight actives need Halo (body-flame)."""
        return u.halo >= self.R['nuke_halo']

    def nukes_left(self, u):
        keys = [('What They Would Wreak', 'wtww'), ('Ten Thousand Places', 'ttp'), ('Royalty Has No Steps', 'rhns'),
                ('The Beetle Cuts the Lion', 'beetle'), ('Terrible Sight', 'ts'), ('Aguray Mat', 'am'),
                ('Annihilation', 'unmake'), ('Unmake the Body', 'unmake')]
        return self.R['nuke_halo'] > 0 and any(u.has(k) and not u.once[o] for k, o in keys)

    def gain_halo(self, u, n=1):
        if u.disc == 'Halo-Bearer' and TUNE['halo'] == 'self' and n == 1 and u.alive():  # Inner Sun, and Corona
            hot = u.has('Blaze of Glory') and u.bloodied()
            v = (u.T if u.halo >= 3 else (u.T + 1) // 2) * (2 if hot else 1)
            if u.vig < u.vigmax:
                u.vig = min(u.vigmax, u.vig + v)
                use(u, 'Inner Sun')
            near = [p for p in self.pcs if p is not u and p.alive() and band(p, u) <= 1 and p.vig < p.vigmax]
            if near and u.halo >= 3 and TUNE['corona_ally']:
                p = min(near, key=lambda p: (p.HP + p.vig) / p.maxHP)
                p.vig = min(p.vigmax, p.vig + (v + 1) // 2)
        elif u.disc == 'Halo-Bearer' and TUNE['shared_flame'] == 'spend' and n == 1 and u.side == 'pc' and u.alive():
            near = [p for p in self.pcs if p is not u and p.alive() and band(p, u) <= 1 and p.vig < p.vigmax]
            if near:  # Shared Flame: whoever is hurt worst
                if not (u.halo >= 3 and TUNE['corona'] == 'all'):
                    near = [min(near, key=lambda p: (p.HP + p.vig) / p.maxHP)]
                for p in near:
                    p.vig = min(p.vigmax, p.vig + (u.T + 1) // 2)
                use(u, 'Shared Flame')
        if not self.builds_halo(u):
            return
        if u.has('Burn Bright A') or u.has('Burn Bright mastery') or u.has('Burn Bright') and TUNE['halo'] == 'self':
            n += 1
        elif u.side == 'pc' and not (TUNE['breath_review'] and u.once['burn_r'] == self.round) \
                and any(a.has('Burn Bright A') and a.alive() and band(a, u) <= 1 for a in self.pcs if a is not u):
            u.once['burn_r'] = self.round  # once a round for each ally
            n += 1
        u.halo = min(10, u.halo + n)
        if TUNE['trance'] == 'bloodied' and u.has('Blood for Blood B') and u.bloodied():
            u.st.pop('Prone', None)
        self.metrics['halo_peak'][u.name] = max(self.metrics['halo_peak'].get(u.name, 0), u.halo)
        if u.side == 'foe' and u.halo >= 6 and u.ftags.get('signature') and not u.once['sig'] and u.fx.get('sig', {}).get('when') != 'bloodied':
            u.sig_ready = True  # a foe's Signature comes ready at body-flame (or when bloodied)

    def add_flame(self, u, n):
        u.F += n
        if u.F > 10:
            over = u.F - 10
            u.F = 10
            if over >= 2:
                self.gain_halo(u, over // 2)

    def daze_each(self, u, t, why, setting, dur=1):
        """A mastery that also Dazes: once a fight on each foe (before: every time)."""
        if TUNE[setting] == 'once' and u.once[(why, id(t))]:
            return
        u.once[(why, id(t))] = 1
        self.status(t, 'Dazed', dur, src=u)

    def status(self, t, s, dur=1, src=None):
        if not t.alive() or s in t.fx.get('immune', ()):
            return
        if 'Iron Will' in t.perks and s in BAD and src is not t and not t.once['iron will'] and not (s == 'Bleeding' and t.own_wound) and not self.kept_out(t, s):
            t.once['iron will'] = 1
            use(t, 'Iron Will')
            self.L(f'      {t.name}: Iron Will. {s} doesn\'t take hold.')
            return
        if t.race and (s in ('Poisoned', 'Bleeding', 'Blinded') and 'Crystal Heart' in t.race
                       or s in ('Dazed', 'Stunned') and 'Many in One' in t.race):
            use(t, 'race: status')
            return
        if t.has('Still Mind'):
            if TUNE['still_mind'] == 'old':
                if s == 'Dazed':
                    return
            elif (t.once['mind_r'] != self.round or TUNE['flame_costs'] and t.has('Still Mind A') and t.once['mind_2'] != self.round) and s in ('Dazed', 'Pacified', 'Hatred') + (('Stunned',) if t.has('Still Mind B') else ()):
                t.once['mind_2' if t.once['mind_r'] == self.round else 'mind_r'] = self.round
                use(t, 'Still Mind')
                if t.has('Still Mind A') and not TUNE['flame_costs']:
                    self.add_flame(t, 1)
                return
        if s in ('Immobile',) and t.has('Unbreakable Order'):
            return
        if s == 'Prone' and TUNE['knight'] == 'bloodied' and t.has('Blood for Blood B') and t.bloodied():
            return
        if TUNE['knight_kit'] and s in ('Dazed', 'Stunned') and t.has('Shrug It Off mastery') and t.bloodied():
            use(t, 'Shrug It Off (stopped)')
            return
        if getattr(t, 'barred', None) and s in t.barred[0] and self.round <= t.barred[1]:
            use(t, 'Shrug It Off (stopped)')
            return
        if t.mob and s == 'Exposed':
            return
        if t.kind == 'Legend' and s in ('Stunned',) and t.st.get('_stun_cleared'):
            pass
        if dur == 1 and self.now is t:
            dur = 2  # landed on its own turn: a status lasts to the end of its next one
        t.st[s] = max(t.st.get(s, 0), dur)
        if s == 'Exposed' and TUNE['exposed'] == 'round' and src is not None:
            t.open_by = (src, self.round, self.now is not src)
        if t.kind == 'Legend' and self.R.get('legend_window'):
            self.fresh[(id(t), s)] = getattr(t, 'turns_taken', 0)
        if s == 'Hatred' and src is not None:
            t.hated = src
        self.L(f'      {t.name} is {s}.')

    def kept_out(self, t, s):
        """Would one of t's own abilities stop this status anyway? Then Iron Will isn't used up."""
        return (s in ('Dazed', 'Pacified', 'Hatred') and TUNE['still_mind'] != 'old' and t.has('Still Mind') and t.once['mind_r'] != self.round
                or s == 'Immobile' and t.has('Unbreakable Order')
                or s in ('Dazed', 'Stunned') and TUNE['knight_kit'] and t.has('Shrug It Off mastery') and t.bloodied()
                or bool(getattr(t, 'barred', None)) and s in t.barred[0] and self.round <= t.barred[1])

    # --- damage
    def pay_due(self, t, src):
        """You'll Pay for That: this foe dropped one of the Boss's lackeys."""
        if t.owner is not None and t.kind_minion in ('crew', 'lieut') and src is not None and src.side == 'foe' and t.owner.has("You'll Pay for That"):
            src.pay = t.owner

    def hands_off(self, t, d, src, area):
        """Hands Off My Crew: once the damage of a hit on the crew is known, the Boss takes it instead, at half.
        Used when it saves two lackeys or a Lieutenant and leaves the Boss at least 35% of their HP."""
        b = t.owner
        cost = TUNE['hands_cost'] - b.has('Hands Off My Crew A')
        if not (b.has('Hands Off My Crew') and b.alive() and self.interrupt_free(b) and b.F >= cost and band(b, t) <= b.has('Hands Off My Crew B')):
            return False
        lost = min(t.bodies, max(1, d // t.thr) + bool(area)) if t.mob else 9 if d >= t.HP else 0
        mine = (d + 1) // 2 if TUNE['hands_cut'] == 'half' else max(0, d - b.T)
        if lost < min(2, t.bodies or 9) or b.HP + b.vig - mine < b.maxHP * 0.35:
            return False
        self.spend_interrupt(b)
        b.F -= cost
        if cost:
            self.gain_halo(b)
        use(b, 'Hands Off My Crew')
        self.L(f'      {b.name}: Hands Off My Crew. They take the blow themselves.')
        if TUNE['one_mechanic']:
            self.heroics(b, 'hit')
        self.damage(b, mine, src)
        if src.alive() and b.has('Hands Off My Crew mastery') and at_close(b, src):
            self.damage(src, b.T, b)
        return True

    def damage(self, t, d, src=None, area=False, pierce_vigor=False, what='hit'):
        if not t.alive() or d <= 0 or t.not_yet:
            return 0
        if getattr(t, 'aguray_by', None) is not None:
            self.L(f'      The flower of holy fire turns it aside.')
            return 0
        if t.owner is not None and t.kind_minion in ('crew', 'lieut') and src is not None and src.side == 'foe' and self.hands_off(t, d, src, area):
            return 0
        if t.mob:
            k = max(1, d // t.thr) + (1 if area and not t.fx.get('noAreaBody') else 0)
            if t.fx.get('bodyLess') and not area:
                k = max(1, k - t.fx['bodyLess'])
            k = min(k, t.bodies)
            t.bodies -= k
            self.pay_due(t, src)
            if t.owner is not None and t.kind_minion == 'crew':
                self.old_heroics(t.owner, 'a lackey lost')
            self.L(f'      {t.name} loses {k} bod{"y" if k == 1 else "ies"} ({t.bodies} left).')
            if t.bodies <= 0:
                self.defeat(t, src)
            elif not t.ftags.get('norout') and not self.foe_stays(t) and t.bodies <= t.start_bodies // 2 and not getattr(t, 'routed', False):
                leader = any(f.alive() and f is not t and 'leader' in f.role for f in self.foes)
                if not leader:
                    t.routed = True
                    t.down = True
                    self.L(f'      {t.name} routs at half strength.')
                    if src is not None:
                        self.on_drop(src, t)
            return k
        if TUNE['lone_wall'] and t.has('Tenets') and src is not None and src.side == 'foe' and src.guilty and not src.just_guilty:
            less = d - max(1, d - (t.T if TUNE['tenets_cut'] == 'tier' else (t.T + 1) // 2))
            d -= less
            self.L(f'      {src.name} is Guilty: {less} less damage.')
        if t.half_until_turn:
            d = (d + 1) // 2
        if 'Roll with the Blow' in t.perks and src is not None and src.side == 'foe' and src is self.striker and not t.once['roll with']:
            t.once['roll with'] = 1
            d = (d + 1) // 2
            use(t, 'Roll with the Blow')
            self.L(f'      {t.name} rolls with the blow: half damage.')
        if t.fx and src is not None and src.side == 'pc':
            d = max(1, d - t.fx.get('dr', 0))
            if t.fx.get('halve') and not t.once['halve'] and d >= min(8, t.HP):
                t.once['halve'] = 1
                d = (d + 1) // 2
            if t.fx.get('last') and not t.once['last'] and d >= t.HP:
                t.once['last'] = 1
                d = t.HP - 1
        if 'Too Big to Break' in t.race and src is not None and src.side == 'foe' and d > (t.maxHP + 1) // 2:
            d = (t.maxHP + 1) // 2
            use(t, 'race: bulk')
        if t.vig and not pierce_vigor:
            s = min(t.vig, d)
            t.vig -= s
            d -= s
            if s:
                self.L(f'      {s} soaked by vigor.')
        was_bloodied, was_half = t.bloodied(), t.half_hp()
        t.HP -= d
        if t.has('Blood for Blood B') and t.bloodied() and TUNE['knight'] == 'bloodied':
            t.st.pop('Prone', None)
        self.L(f'      {t.name} takes {d} ({max(0, t.HP)}/{t.maxHP} HP).')
        if t.HP <= 0 and t.side == 'pc' and TUNE['halo'] == 'self':
            for w in sorted(self.pcs, key=lambda w: w is not t):  # Rekindle
                cost = 0 if w.has('Rekindle mastery') else 2
                if w.has('Rekindle') and not w.once['rekindle'] and (w is t or w.has('Rekindle B') and w.alive() and band(w, t) <= 2) \
                        and w.F >= cost and (self.interrupt_free(w)):
                    w.once['rekindle'] = 1
                    self.spend_interrupt(w)
                    w.F -= cost
                    t.HP = 1
                    if cost:
                        self.gain_halo(w)
                    if w.has('Rekindle A'):
                        t.vig = min(t.vigmax, t.vig + 2 * w.T)
                    use(w, 'Rekindle')
                    self.L(f'      {w.name} rekindles: {t.name} stays at 1 HP.')
                    break
        if 'Cracked Shell' in t.race and not was_half and t.HP > 0 and t.half_hp():
            for e in self.foes + [p for p in self.pcs if p is not t]:
                if e.alive() and at_close(e, t):
                    use(t, 'race: shell')
                    self.damage(e, 2 * t.T, t, area=True)
        if t.HP <= 0:
            if 'Not Yet' in t.perks and not t.once['not yet'] and src is not None and src.side == 'foe':
                t.once['not yet'], t.not_yet, t.HP = 1, 2 if t.on_turn else 1, 1
                use(t, 'Not Yet')
                self.L(f'      {t.name}: Not Yet. Up until the end of their next turn.')
                return d
            if t.side == 'pc' and not t.scar and self.R['scar']:
                t.scar = True
                t.HP = 1
                self.metrics['scars'] += 1
                self.L(f'      {t.name} takes a Scar instead of falling: 1 HP.')
            else:
                self.defeat(t, src)
                return d
        if t.side == 'foe' and not was_bloodied and t.bloodied():
            self.on_bloodied(t)
        if TUNE['knight_kit'] and t.has('Shrug It Off') and not was_half and t.half_hp():
            bad = [k for k in BAD if t.S(k) and not (k == 'Bleeding' and t.own_wound)][:1 if TUNE['shrug_one'] else None]
            for k in bad:
                t.st.pop(k)
            use(t, 'Shrug It Off')
            for k in bad:
                use(t, 'Shrug It Off (status ended)')
            t.vig = min(t.vigmax, t.vig + t.T * (TUNE['shrug_vigor'] + t.has('Shrug It Off A')))
            if t.has('Shrug It Off B'):
                t.barred = (set(bad), self.round + 1)
        if t.side == 'pc' and not was_bloodied and t.bloodied() and t.has('Blaze of Glory') and TUNE['halo'] == 'self':
            if t.has('Blaze of Glory mastery'):
                t.halo = max(t.halo, 6)
            elif t.has('Blaze of Glory B'):
                self.gain_halo(t, 2)
        elif t.side == 'pc' and not was_bloodied and t.bloodied() and t.has('Blaze of Glory'):
            self.gain_halo(t, 2)
        return d

    def defeat(self, t, src):
        t.down = True
        if t.fx and self.foe_falls(t, src):
            return
        if t.side == 'pc' and any(f.fx.get('feast') or f.fx.get('drop') for f in self.foes):
            for f in self.foes:
                if f.alive() and f.fx.get('feast') and band(f, t) <= 1 and not f.mob:
                    f.HP = min(f.maxHP, f.HP + f.fx['feast'] * t.T)
            if src is not None and src.fx.get('drop'):
                self.add_flame(src, src.fx['drop'])
        if t.owner is not None:
            self.pay_due(t, src)
            self.L(f'      {t.name} is scattered.')
            return
        if t.side == 'foe':
            for b in self.pcs:
                if b.disc == 'The Boss':
                    self.old_heroics(b, 'a foe falls')
                if getattr(b, 'challenged', None) is t:
                    b.challenged = None
                    rest = [f for f in self.foes if f.alive() and f is not t]
                    if (b.has('Next Challenger') if TUNE['edge_picks'] else b.T >= 2) and not TUNE['challenge2'] and rest:
                        b.challenged = max(rest, key=lambda f: (not f.mob, f.kind == 'Legend', f.kind == 'elite', f.maxHP))
                        use(b, 'Challenge (new)')
                        if b.has('Next Challenger A') and TUNE['flame_costs']:
                            self.move_toward(b, b.challenged)
                        elif b.has('Next Challenger A'):
                            self.add_flame(b, 1)
        if t.side == 'pc':
            self.metrics['defeats'] += 1
            self.L(f'      ** {t.name} is defeated (a Wound). **')
            for a in self.pcs:
                if a.alive() and a.has('Stiff Sadness') and at_close(a, t):
                    self.add_flame(a, 3)
                    self.gain_halo(a, 2)
                    use(a, 'Stiff Sadness')
                    self.L(f'      Stiff Sadness: {a.name} gains 3 Flame and 2 Halo.')
        else:
            self.L(f'      ** {t.name} is defeated. **')
            if 'Sisters' in t.ftags.get('text', '') or 'Sweetie' in t.name:
                for f in self.foes:
                    if f.alive() and f is not t and 'Sweetie' in f.name:
                        f.F = min(10, f.F + 3)
                        if src is not None:
                            f.st['Hatred'] = 2
                            f.hated = src
                        self.L(f'      {f.name} gains 3 Flame and Hatred of {src.name if src else "the party"}.')
        if src is not None:
            self.on_drop(src, t)

    def on_drop(self, a, t):
        if a.side != 'pc':
            if 'Remove Its Skull' in a.ftags.get('text', ''):
                a.F = min(10, a.F + 3)
            return
        a.after_drop = True
        if TUNE['palm'] and a.has('Healing Press'):
            a.mercy_up = True
        if a.disc == 'Juggernaut' and TUNE['way_vigor'] and not TUNE['unst_vigor'] and (t.HP <= 0 if not t.mob else t.bodies <= 0):
            self.gather_way(a)
        if a.disc == 'Juggernaut' and TUNE['unst_vigor'] and (t.HP <= 0 if not t.mob else t.bodies <= 0):  # Unstoppable (a routed mob got away)
            a.vig = max(a.vig, min(a.vigmax, a.vig + int(TUNE['unst_vigor']) * a.T))
            use(a, 'Unstoppable (vigor)')
        if a.has('Kill to Rest'):
            self.add_flame(a, 1)
            use(a, 'Kill to Rest')
        if a.path == 'Art' and a.disc == 'Word-Smith':
            a.will_reset = True
            use(a, 'Will rider (reset)')
        if (a.has('Two Marks') or new_trail(a)) and a.quarry is t:
            a.quarry = None

    def on_bloodied(self, t):
        if t.go.get('smoke'):
            t.fleeing = t.go['smoke']
        if self.R['foe_text'] and t.side == 'foe':
            if t.kind == 'Legend':
                t.st = {k: v for k, v in t.st.items() if k == 'Concealed'}
                t.press = 0
                self.L(f'    {t.name} changes phase (bloodied): statuses cleared.')
                self.foe_phase(t, 2)
            self.foe_bloodied(t)
        elif t.kind == 'Legend' or t.ftags.get('phase2'):
            p2 = t.ftags.get('phase2', '')
            t.phase = 2
            t.st = {k: v for k, v in t.st.items() if k == 'Concealed'}
            t.press = 0
            self.L(f'    {t.name} changes phase (bloodied): statuses cleared.')
            if 'guard −2' in p2 or 'guard drops by 2' in p2 or 'guard -2' in p2:
                t.G -= 2
            if 'defense +2' in p2:
                t.Def += 2
            if '+2 damage' in p2:
                t.Edge += 2
            if 'ignore armor' in p2:
                t.ftags['pen'] = True
            if 'tier × 2 to everyone at close' in p2:
                for p in [x for x in self.pcs if x.alive() and at_close(x, t)]:
                    self.L(f'    Its armour explodes at {p.name}.')
                    self.damage(p, max(0, t.T * 2 - p.armor()), t, area=True)
            if 'gains 4 flame' in p2:
                t.F = min(10, t.F + 4)
        if t.ftags.get('signature') and (t.kind in ('elite', 'Legend') or self.R['foe_text']) and not t.once['sig']:
            t.sig_ready = True

    # --- attacks
    # what the Flame costs added on 27 December 2026 ask of a character: 1, or nothing with the talent that takes it off (Slip Away: slip_cost; Grit Teeth: grit_cost, or 1 less; Belligerent Oath: 2, or 1)
    FLAME_TALENT = {'Grit Teeth': 'A', 'Belligerent Oath': 'A', 'Plant the Staff': 'B', 'Shield Wall': 'B', 'Collide': 'B',
                    'Trample': 'B', 'Brace': 'B', 'Slip Away': 'B', 'Harry': 'A', 'Shelter in Light': 'A', 'Drunken Stagger': 'A', 'Swat Flies': 'B'}

    def new_cost(self, u, name):
        cheap = u.has(f'{name} {self.FLAME_TALENT[name]}') or name == 'Plant the Staff' and TUNE['wall'] == 'self' and u.oath_of(' mastery') and u.on_post()
        if name == 'Slip Away' and TUNE['flame_costs']:
            return int(TUNE['slip_cost'].split('/')[cheap])
        if name in ('Grit Teeth', 'Belligerent Oath') and TUNE['flame_costs'] and TUNE['knight'] != 'flame':
            return (TUNE['grit_cost'] if name == 'Grit Teeth' else 2) - cheap
        if name == 'Plant the Staff' and TUNE['wall'] == 'self':
            return TUNE['staff_cost'] - cheap
        if name == 'Swat Flies' and TUNE['flame_costs']:
            return TUNE['swat_cost'] - cheap
        if name == 'Shelter in Light' and TUNE['halo'] == 'self':
            return TUNE['shelter_cost'] - cheap
        if name == 'Shield Wall' and TUNE['wall_press'] != 'defense':
            return 2 - cheap
        return int(TUNE['flame_costs'] and not cheap)

    def can_pay(self, u, name):
        return u.F >= self.new_cost(u, name)

    def pay(self, u, name):
        cost = self.new_cost(u, name)
        if cost:
            u.F -= cost
            self.gain_halo(u)

    def interrupt_free(self, u):
        if getattr(u, 'hushed', False) and u.S('Exposed'):
            return False  # Feint Master's mastery
        if u.cornered:
            return False  # Nowhere Left
        if u.snarled is not None and u.snarled.alive() and (TUNE['snarl_hush'] == 'round' or self.now is u.snarled):
            return False  # Snarl, talent B
        if u.S('Sealed') or u.S('Stunned'):
            return False
        if u.side == 'pc' and u.kind_minion != 'lieut':  # a Lieutenant has an elite's one a round
            key = self.turn_id if self.R['pc_interrupts'] == 'turn' else self.round
            return u.int_mark != key or self.vigilant(u)
        return u.int_left > 0

    def vigilant(self, u):
        """Vigilance: one extra interrupt every round, and for allies at Close with the mastery."""
        if 'Many in One' in u.race and u.once[('vig', self.round)] < 1:
            return True
        if TUNE['wall'] == 'self' and TUNE['wall_kit']:
            return u.has('Vigilance') and u.once[('vig', self.round)] < (2 if u.has('Vigilance mastery') else 1)
        if not TUNE['wall_kit'] or u.once['vig_r'] == self.round:
            return False
        if TUNE['vigilance'] == 'main':
            return u.has('Vigilance') or any(q is not u and q.has('Vigilance mastery') and at_close(q, u) for q in self.allies(u))
        return u.has('Vigilance mastery') or u.has('Vigilance A') and self.round <= 1

    def spend_interrupt(self, u):
        if u.side == 'pc':
            if u.int_mark == (self.turn_id if self.R['pc_interrupts'] == 'turn' else self.round):
                u.once['vig_r'] = self.round
                u.once[('vig', self.round)] += 1
                use(u, 'Vigilance')
            u.int_mark = self.turn_id if self.R['pc_interrupts'] == 'turn' else self.round
            if u.S('Bleeding'):
                u.bleed_due += 1
        else:
            u.int_left -= 1
            self.bleed(u)

    def try_clash(self, a, t, wager):
        """Clash of wills: t answers a's Strike. Returns 'att', 'def' or None."""
        if not self.R['clash'] or t.mob or a.mob:
            return None
        if getattr(a, 'no_int_vs', False):  # Imperceptible stops every interrupt but this one
            return None
        if t.clash_round == self.round or not self.interrupt_free(t):
            return None
        if self.R.get('clash_rule', 'margin') == 'margin':
            return self.clash_margin(a, t, wager)
        need = self.guard_vs(t, a)
        if t.F < need or t.F < 1:
            return None
        bonus_t = command_presence(t)
        bonus_a = command_presence(a)
        if t.side == 'pc':
            self.metrics['interrupt_prompts'] += 1
        att_total = wager + self.ct(a) + bonus_a
        def_total = t.F + self.ct(t) + bonus_t
        if def_total < att_total:
            return None
        # only worth it if the hit would hurt
        self.spend_interrupt(t)
        t.clash_round = self.round
        self.metrics['clashes'] += 1
        self.L(f'    {t.name} clashes: {def_total} with {t.F} Flame against {att_total}. {t.name} wins.')
        if t.side == 'pc':
            use(t, 'Clash of wills')
        self.gain_halo(t)
        self.metrics['clash_won_def'] += 1
        w = t.F
        t.F = 0
        d = sim.flame(w, self.rng, t.perks) + t.Edge - max(0, a.armor())
        self.damage(a, max(1, d), t)
        return 'def'

    def ct(self, u):
        """What Tier adds to a total in a clash of wills: nothing now."""
        return u.T if self.R.get('clash_tier') else 0

    def clash_bid(self, a, t, wager):
        """The least Flame t must wager to block a's Strike (a tie cancels it, with no counter)."""
        bonus_t = command_presence(t)
        bonus_a = command_presence(a)
        return max(1, wager + self.ct(a) + bonus_a - self.ct(t) - bonus_t)

    def clash_margin(self, a, t, wager):
        """Clash as combat.md has it now: declared before the roll, the clasher wagers
        just enough to win, and the counter-Strike deals the winning margin + Edge -
        Armor, only if the attacker is within the clasher's reach. A tie cancels the
        Strike with no counter, so the clasher bids one more when it can afford it
        and the counter would land and hurt."""
        bid = self.clash_bid(a, t, wager)
        if bid > t.F:
            return None
        if bid + 1 <= t.F and band(t, a) <= t.reach and 1 + t.Edge - max(0, a.armor()) > 0:
            bid += 1
        if t.side == 'foe' and self.rng.random() >= 0.85:
            return None  # the same GM habit as play mode
        if t.side == 'pc':
            self.metrics['interrupt_prompts'] += 1
        self.spend_interrupt(t)
        t.clash_round = self.round
        self.metrics['clashes'] += 1
        bonus_t = command_presence(t)
        bonus_a = command_presence(a)
        margin = bid + self.ct(t) + bonus_t - (wager + self.ct(a) + bonus_a)
        t.F -= bid
        if t.side == 'pc':
            use(t, 'Clash of wills')
        self.gain_halo(t)
        if margin == 0:
            self.L(f'    {t.name} clashes with {bid} Flame: {bid + self.ct(t) + bonus_t} against {wager + self.ct(a) + bonus_a}. '
                   f'A tie: the Strike is cancelled, with no counter-Strike.')
            return 'def'
        self.metrics['clash_won_def'] += 1
        if t.has('Command Presence A') and TUNE['command'] == 'half':
            self.gain_halo(t)
        self.L(f'    {t.name} clashes with {bid} Flame: {bid + self.ct(t) + bonus_t} against {wager + self.ct(a) + bonus_a}. {t.name} wins.')
        if band(t, a) <= t.reach:
            d = sim.flame(margin, self.rng, t.perks) + t.Edge - max(0, a.armor())
            if d > 0:
                self.damage(a, d, t)
        else:
            self.L(f'      {a.name} is out of reach: no counter-Strike.')
        return 'def'

    def int_ready(self, p, t, a):
        """Does character p hold an interrupt that applies to a Strike from a on t?"""
        if not p.alive() or not self.interrupt_free(p):
            return False
        if p is t:
            own = ('Cut the Arrow', 'Anything Is a Weapon', 'Bad Time to Swing', 'Drunken Stagger', 'Foreseen', 'Grit Teeth',
                   'Stagger Aside', 'Afterimage', 'Stone, Fire and Darkness', 'Flicker Away', 'Like Water')
            if self.R.get('clash_rule', 'margin') == 'margin':
                return any(p.has(k) for k in own) or (self.R['clash'] and p.F >= 1)
            return any(p.has(k) for k in own) or (self.R['clash'] and p.F >= self.guard_vs(p, a) and p.F >= 1)
        if p.has('Anything Is a Weapon') and at_close(p, t):
            return True
        ally = ('Fold Away', 'Plant the Staff', 'Shelter in Light', 'Martyrdom', 'Meat Shield', 'Light Before the Dark')
        return any(p.has(k) for k in ally)

    def pc_defend(self, t, a, kind, ranged=False):
        """Interrupts a character uses when an attack comes at them before the roll.
        Returns (curse, auto_miss, redirect_to)."""
        curse, miss, redirect = 0, False, None
        if t.side != 'pc' or t.mob:
            return 0, False, None
        # allies protecting t
        if kind == 'strike':
            for w in self.pcs:
                if w is t and not (w.has('Harry') and TUNE['harry'] == 'self' or w.has('Fold Away') and TUNE['white'] == 'self') or not w.alive():
                    continue
                if w.has('Harry') and prey(w, a) and self.interrupt_free(w) and self.can_pay(w, 'Harry'):
                    self.pay(w, 'Harry')
                    self.spend_interrupt(w)
                    self.metrics['interrupt_prompts'] += 1
                    use(w, 'Harry')
                    if TUNE['harry'] == 'self':
                        w.harried = a
                    self.L(f"    {w.name}'s beast harries {a.name}: the attack on {t.name} takes a curse.")
                    return 2 if TUNE['beast'] == 'map' and w.has('Harry B') else 1, False, None
                # Fold Away: the attack misses
                if w.has('Fold Away') and band(w, t) <= (3 if w.has('Fold Away B') else 2) and self.interrupt_free(w) and t.HP <= t.maxHP * 0.75:
                    cost = (1 if w.has('Fold Away mastery') else 2) if self.R['outliers'] == 'fixed' else 0
                    out = band(a, t) + 1 > a.reach  # one band further is out of the attack's reach
                    if TUNE['art_review'] and not out and t.HP > t.maxHP * 0.5:
                        continue  # only a curse: save it for someone in real trouble
                    if (self.R['pc_interrupts'] == 'turn' or w.fold_left > 0) and w.F >= cost:
                        w.fold_left -= 1
                        w.F -= cost
                        if cost:
                            self.gain_halo(w)
                        self.spend_interrupt(w)
                        self.metrics['interrupt_prompts'] += 1
                        use(w, 'Fold Away')
                        if TUNE['art_review']:
                            t.pos += 1 if t.pos > a.pos else -1
                            self.L(f'    {w.name} uses Fold Away: {t.name} blinks a band away'
                                   + (', out of reach: the attack misses.' if out else ', still in reach: the attack takes a curse.'))
                            if out:
                                return 0, True, None
                            return 1, False, None
                        self.L(f'    {w.name} uses Fold Away: {t.name} blinks a band away and the attack misses.')
                        return 0, True, None
            if TUNE['wall'] == 'self' and t.has('Plant the Staff') and not t.wall_hits and self.staff(t, t):
                return 0, False, t
            for w in self.pcs:
                if w is t or not w.alive():
                    continue
                # Iron Monk's Anything Is a Weapon also covers an ally at Close
                if w.has('Anything Is a Weapon') and TUNE['stool_ally'] and at_close(w, t) and w.once['aiw'] < (2 if w.T >= 2 and TUNE['breath_rungs'] else 1) \
                        and self.interrupt_free(w) and t.HP < t.maxHP * 0.6:
                    w.once['aiw'] += 1
                    self.spend_interrupt(w)
                    use(w, 'Anything Is a Weapon')
                    self.L(f'    {w.name} breaks a stool across the blow meant for {t.name}: the Strike is cancelled.')
                    return 0, True, None
                if TUNE['wall_kit'] and self.staff(w, t):
                    return 0, False, w
                if not TUNE['wall_kit'] and w.has('Plant the Staff') and (at_close(w, t) or w.has('Oath of Service') or (w.has('Plant the Staff mastery') and band(w, t) <= 1)) \
                        and self.interrupt_free(w) and self.can_pay(w, 'Plant the Staff') and w.HP > w.maxHP * 0.4 and t.HP < t.maxHP * 0.8:
                    self.pay(w, 'Plant the Staff')
                    self.spend_interrupt(w)
                    self.metrics['interrupt_prompts'] += 1
                    use(w, 'Plant the Staff')
                    self.L(f'    {w.name} plants the staff and takes the Strike meant for {t.name}.')
                    w.pos = t.pos
                    return 0, False, w
        if kind == 'strike':
            big = a.kind in ('elite', 'Legend')
            for b in self.pcs:
                c = self.crew(b)
                if (b.alive() and b.has('Meat Shield') and c is not None and c.alive() and at_close(c, t)
                        and (b is t or (b.has('Meat Shield A') and at_close(b, t))) and self.interrupt_free(b) and b.F >= TUNE['meat_cost']
                        and (big or t.HP < t.maxHP * 0.7)):
                    self.spend_interrupt(b)
                    b.F -= TUNE['meat_cost']
                    use(b, 'Meat Shield')
                    self.L(f'    {b.name}: Meat Shield. A lackey throws itself in front of {t.name}.')
                    c.bodies -= 1
                    self.pay_due(c, a)
                    self.old_heroics(b, 'a lackey lost')
                    if c.bodies <= 0:
                        self.defeat(c, a)
                    return 0, True, None
            for w in sorted(self.pcs, key=lambda w: w is not t) if TUNE['atru'] == 'self' else []:
                if (w.alive() and w.has('Martyrdom') and (w is t or (TUNE['martyr_ally'] == 'base' or w.has('Martyrdom B')) and band(w, t) <= (2 if w.has('Martyrdom B') and TUNE['martyr_ally'] == 'base' else 1)) and self.interrupt_free(w) and w.F >= TUNE['martyr_cost']
                        and (w is t or t.HP < t.maxHP * 0.5 and w.HP > w.maxHP * 0.5)):
                    self.spend_interrupt(w)
                    use(w, 'Martyrdom')
                    self.L(f'    {w.name}: Martyrdom. The blow falls on {w.name}, at half.')
                    w.half_once = True
                    w.martyr = 1
                    w.F -= TUNE['martyr_cost']
                    if TUNE['martyr_cost']:
                        self.gain_halo(w)
                    if w.has('Martyrdom A'):
                        w.pboon = getattr(w, 'pboon', 0) + 1
                    return 0, False, w
            for w in self.pcs if TUNE['atru'] == 'ally' else []:
                if (w is not t and w.alive() and w.has('Martyrdom') and band(w, t) <= 1 and self.interrupt_free(w)
                        and t.HP < t.maxHP * 0.5 and w.HP > w.maxHP * 0.5):
                    self.spend_interrupt(w)
                    use(w, 'Martyrdom')
                    self.L(f'    {w.name}: Martyrdom. The blow meant for {t.name} falls on {w.name}, at half.')
                    w.half_once = True
                    if w.has('Martyrdom A'):
                        self.gain_halo(w, 2)
                    return 0, False, w
            for w in self.pcs:
                if not w.alive() or not w.has('Lovely Lie') or not (w is t or (TUNE['lovely_allies'] and band(w, t) <= (0 if TUNE['lovely_allies'] == 'close' else 1))):
                    continue
                if (self.interrupt_free(w) or (w.has('Lovely Lie mastery') and w.once['ll_r'] != self.round)) \
                        and (big or t.HP < t.maxHP * 0.8):
                    if TUNE['art_review']:
                        free = w.has('Lovely Lie mastery') and not w.once['ll_free'] and (w.will or 1) >= 4
                        cost = int(TUNE['lie_cost'])
                        if cost:  # the old mastery: once a fight it costs no Flame and doesn't use the interrupt
                            free = w.has('Lovely Lie mastery') and not w.once['ll_free'] \
                                and (w.F < cost or not self.interrupt_free(w)) and TUNE['lie_mastery'] == 'both'
                        extra = cost and TUNE['lie_mastery'] == 'interrupt' and w.has('Lovely Lie mastery') and not w.once['ll_free'] \
                            and w.F >= cost and not self.interrupt_free(w)  # mastery: once a fight it doesn't use the interrupt
                        if not (cost and free) and not extra and (not self.interrupt_free(w) or (w.F < cost if cost else (w.will or 1) < 2)):
                            continue
                        if cost and free:
                            w.once['ll_free'] = 1
                            cost = 0
                        elif extra:
                            w.once['ll_free'] = 1
                        else:
                            self.spend_interrupt(w)
                        use(w, 'Lovely Lie')
                        if TUNE['lie_cost'] or w.once['ll_out'] < int(TUNE['lie_out']) and (big or t.HP < t.maxHP * 0.5):
                            w.F -= cost
                            w.once['ll_out'] += 1
                            if w.has('Lovely Lie A'):
                                self.status(a, 'Dazed', src=w)
                            self.writhing(w, a)
                            return 0, True, None
                        t.foreseen = w.will or 1
                        t.mirror_by, t.lie = w, True
                        self.L(f'    {w.name}: Lovely Lie. +{w.will} Defense for {t.name}.')
                        if free:
                            w.once['ll_free'] = 1
                        else:
                            w.will = 1
                        return 0, False, None
                    if self.interrupt_free(w):
                        self.spend_interrupt(w)
                    else:
                        w.once['ll_r'] = self.round
                    use(w, 'Lovely Lie')
                    self.L(f'    {w.name}: Lovely Lie. {a.name} strikes an illusion of {t.name}.')
                    if w.has('Lovely Lie A'):
                        self.status(a, 'Dazed', src=w)
                    self.writhing(w, a)
                    return 0, True, None
            if TUNE['parry_roll'] == 'before' and (big or t.HP < t.maxHP * 0.8) and self.can_parry(t):
                self.pay_parry(t)
                t.parrying = True
                n = int(TUNE['parry'].split('/')[t.has('Parry A')])
                t.foreseen = getattr(t, 'foreseen', 0) + n
                self.L(f'    {t.name} parries: +{n} Defense.')
            sp = next((m for m in self.pcs if m.alive() and getattr(m, 'sublime', False) and ultimate(m)
                       and (m is t or t in getattr(m, 'students', []))), None)
            if sp is not None and self.rng.randint(1, 6) >= 3:
                self.L(f'    Sublime Parry: the blow slides off {t.name}.')
                return 0, True, None
            for w in self.pcs:
                if not w.alive() or (w.will or 0) < 3 or not self.interrupt_free(w) or band(w, t) > 1 or w.S('Sealed'):
                    continue
                if w.has('Mirror Image') or (w.has('Rising Wall') and at_close(a, t)):
                    self.spend_interrupt(w)
                    nm = 'Mirror Image' if w.has('Mirror Image') else 'Rising Wall'
                    use(w, nm)
                    t.foreseen = getattr(t, 'foreseen', 0) + w.will
                    self.L(f'    {w.name} ({nm}): +{w.will} Defense for {t.name}.')
                    w.will = 1
                    if nm == 'Mirror Image':
                        t.mirror_by = w
                    break
        if t.has('Cut the Arrow') and ranged and self.interrupt_free(t):
            self.spend_interrupt(t)
            use(t, 'Cut the Arrow')
            if self.rng.randint(1, 6) >= 3:
                self.L(f'    {t.name} cuts the arrow out of the air.')
                return 0, True, None
        if t.has('Anything Is a Weapon') and kind == 'strike' and t.once['aiw'] < (2 if t.T >= 2 and TUNE['breath_rungs'] else 1) \
                and self.interrupt_free(t) and t.HP < t.maxHP * 0.6:
            t.once['aiw'] += 1
            self.spend_interrupt(t)
            use(t, 'Anything Is a Weapon')
            self.L(f'    {t.name} breaks a stool across the blow: the Strike is cancelled.')
            if TUNE['stool_dmg'] and at_close(a, t):
                self.damage(a, max(1, TUNE['stool_dmg'] * t.T - a.armor()), t)
            return 0, True, None
        if t.has('Bad Time to Swing') and self.interrupt_free(t) and t.once['btts_r'] != self.round:
            t.once['btts_r'] = self.round
            self.spend_interrupt(t)
            use(t, 'Bad Time to Swing')
            t_ex = a
            a.exposed_to = t
            self.L(f'    {t.name}: Bad Time to Swing. The attack takes a curse and {a.name} is Exposed to {t.name}\'s next Strike.')
            return 1, False, None
        if t.has('Drunken Stagger') and kind == 'strike' and self.interrupt_free(t) and self.can_pay(t, 'Drunken Stagger'):
            self.pay(t, 'Drunken Stagger')
            self.spend_interrupt(t)
            use(t, 'Drunken Stagger')
            if not TUNE['flame_costs']:
                self.add_flame(t, 1)
            self.L(f'    {t.name} staggers away (Drunken Stagger): a curse.')
            return 1, False, None
        if (t.has('Foreseen') or t.has('Like Water')) and self.interrupt_free(t) and t.once['fs_r'] != self.round and (t.has('Foreseen') or (t.will or 0) >= 4):
            t.once['fs_r'] = self.round
            self.spend_interrupt(t)
            nm = 'Foreseen' if t.has('Foreseen') else 'Like Water'
            use(t, nm)
            t.foreseen = t.will or 1
            t.will = 1  # Turn spells spend Will
            self.L(f'    {t.name} ({nm}): +{t.foreseen} Defense.')
        return curse, miss, redirect

    def staff(self, w, t):
        """Plant the Staff: w takes the Strike meant for t. Oath of Service carries it to the named allies, at any range."""
        sworn = t in w.sworn
        near = at_close(w, t) or not TUNE['lone_wall'] and w.has('Plant the Staff mastery') and band(w, t) <= 1
        if not (sworn or w.has('Plant the Staff') and near) or TUNE['staff_on'] == 'self' and w is not t and not w.has('Plant the Staff A'):
            return False
        own, hurt = {'most': (0.4, 0.8), 'hurt': (0.4, 0.5), 'all': (0.25, 9)}[TUNE['staff_when']] if w is not t else (0, 9)
        free = sworn and w.has('Oath of Service mastery') and w.once['oath_r'] != self.round and TUNE['wall'] == 'ally'
        if w.HP <= w.maxHP * own or t.HP >= t.maxHP * hurt or not self.can_pay(w, 'Plant the Staff') or w.S('Sealed') or w.S('Stunned') \
                or not (free or self.interrupt_free(w)):
            return False
        self.pay(w, 'Plant the Staff')
        if free:
            w.once['oath_r'] = self.round
        else:
            self.spend_interrupt(w)
        self.metrics['interrupt_prompts'] += 1
        use(w, 'Plant the Staff' if w.has('Plant the Staff') and (near or not sworn) else 'Oath of Service')
        self.L(f'    {w.name} plants the staff and takes the Strike meant for {t.name}.')
        if not sworn:
            w.pos = t.pos  # the mastery: move to Close with them first
        w.staff_half = TUNE['staff'] == 'half' or w.has('Plant the Staff A')
        return True

    def gate_strike(self, f, t):
        """Hold the Gate: once a round, the Wall Strikes a foe at Close that moves away (t None) or, with talent B, has attacked someone else."""
        for w in self.pcs if TUNE['wall'] == 'self' and f.side == 'foe' and f.alive() and (t is not None or not f.S('Immobile')) else []:
            if w is t or not w.alive() or not w.has('Hold the Gate') or w.once['gate_r'] == self.round or w.S('Stunned') \
                    or band(w, f) > int(w.has('Hold the Gate A')) or TUNE['lone_wall'] and t is not None and not w.has('Hold the Gate B'):
                continue
            w.once['gate_r'] = self.round
            w.pos = f.pos
            use(w, 'Hold the Gate')
            self.L(f'    {w.name} holds the gate:')
            self.strike(w, f, wager=0, label='Hold the Gate', ignore_guard=True, declare=False)  # no wager: it deals the damage bonus

    def bars(self, w, f):
        """Hold the Gate: does w bar the way to f?"""
        if TUNE['gate'] == 'pass':
            return band(w, f) <= int(w.has('Hold the Gate A'))
        return at_close(w, f) and (w.has('Hold the Gate B') and not TUNE['lone_wall'] or w.has('Hold the Gate mastery'))

    def staff_back(self, w, a, t=None):
        """Plant the Staff, talent A: with a staff_hurt setting, the foe takes damage once its Strike is over, hit or miss. Mastery: it's Prone too."""
        p = self.pillar_over(t) if t is not None and t.side == 'pc' and TUNE['wall'] == 'self' else None
        if p is not None and a.alive():
            self.L(f'    The pillar of basalt breaks over {a.name}.')
            self.damage(a, p.T, p)
        if w is not None and w.staff_half and TUNE['staff'] == 'half' and (w.has('Plant the Staff A') or TUNE['staff_on'] == 'self') and a.alive():
            self.damage(a, {'T': w.T, 'half': (w.T + 1) // 2}.get(TUNE['staff_hurt'], 0), w)
        if TUNE['lone_wall'] and w is not None and w.staff_half and w.has('Plant the Staff mastery') and a.alive():
            self.status(a, 'Prone', src=w)

    def can_parry(self, t):
        if not t.has('Parry') or not TUNE['parry_when'] or not (self.interrupt_free(t) or t.has('Parry mastery') and t.once['parry_r'] != self.round):
            return False
        return t.F >= int(TUNE['parry_cost'].split('/')[t.has('Parry B')]) + (3 if TUNE['parry_when'] == 'spare' else 0)

    def pay_parry(self, t):
        if t.has('Parry mastery') and t.once['parry_r'] != self.round:
            t.once['parry_r'] = self.round
        else:
            self.spend_interrupt(t)
        cost = int(TUNE['parry_cost'].split('/')[t.has('Parry B')])
        if cost:
            t.F -= cost
            self.gain_halo(t)
        use(t, 'Parry')

    def after_roll_defence(self, a, t, r, defend, boons, bonus_hit, art):
        """Interrupts used once a Strike on a character is known to hit: Swat Flies, Contradiction (and Parry, with parry_roll)."""
        n = int(TUNE['parry'].split('/')[t.has('Parry A')])
        if TUNE['parry_roll'] == 'after' and r < defend + n and self.can_parry(t):
            self.pay_parry(t)
            self.L(f'    {t.name} parries: +{n} Defense, and it misses.')
            return -99
        if t.has('Swat Flies') and a.T <= t.T and self.interrupt_free(t) and self.can_pay(t, 'Swat Flies'):
            free = t.has('Swat Flies mastery') and t.once['swat_r'] != self.round
            cap = {'tier': t.T, 'half': (t.T + 1) // 2, 'one': 1, 'onetwo': 1 if t.T < 3 else 2}[TUNE['swat_uses']]
            if free or t.once['swat'] < cap:
                if free:
                    t.once['swat_r'] = self.round
                else:
                    t.once['swat'] += 1
                self.spend_interrupt(t)
                self.pay(t, 'Swat Flies')
                use(t, 'Swat Flies')
                if t.has('Swat Flies B') and not TUNE['flame_costs']:
                    self.add_flame(t, 1)
                self.L(f'    {t.name} swats the blow aside (Swat Flies).')
                return -99
        for p in self.pcs:
            if not p.alive() or not p.has('Contradiction') or (band(p, t) > 1 and band(p, a) > 1 and not p.has('Contradiction A')):
                continue
            extra = p.has('Contradiction mastery') and p.once['contra_r'] != self.round
            if not (self.interrupt_free(p) or extra) or p.F < TUNE['contra_cost']:
                continue
            if TUNE['contra_cost']:
                p.F -= TUNE['contra_cost']
                self.gain_halo(p)
            if self.interrupt_free(p):
                self.spend_interrupt(p)
            else:
                p.once['contra_r'] = self.round
            r2, _ = self.attack_roll(a, t, boons, art)
            r2 += bonus_hit
            use(p, 'Contradiction')
            self.L(f'    {p.name}: Contradiction. {a.name} rolls again and keeps the lower ({r} / {r2}).')
            r = min(r, r2)
            break
        return r

    def cover(self, a, t):
        """Cover (combat.md, from Exalted): light +1, heavy +2 Defense against attacks from
        Short or further; nothing at Close. Ranged characters are the ones who take it."""
        if band(a, t) >= 1 and t.side == 'pc' and 'cover' in self.features.get(t.pos, ()):
            return max(1, self.R.get('cover_pcs', 0))
        if band(a, t) < 1 or t.reach < 2 or t.mob:
            return 0
        return self.R.get('cover_foes' if t.side == 'foe' else 'cover_pcs', 0)

    def attack_roll(self, a, t, extra_boons=0, art=False):
        net = self.scale(a, t, art) + extra_boons
        ins = getattr(a, 'instructed', None)
        if ins is not None and ins[0] is t and ins[1] == ('strike' if getattr(self, 'striking', False) else 'press'):
            a.instructed = None
            net += 1
            self.add_flame(a, 1)
            use(a, 'Instruct (followed)')
        if a.boon_next or a.curse_next:  # Paradox Prayer, Instruct, Blessing: the next roll
            net += a.boon_next - a.curse_next
            a.boon_next = a.curse_next = 0
        if getattr(self, 'striking', False) and (getattr(a, 'pboon', 0) or getattr(a, 'pcurse', 0)):
            net += a.pboon - a.pcurse  # Paradox Prayer read as 'the next Strike'
            a.pboon = a.pcurse = 0
        if a.S('_prayed'):
            net += a.pray_amt
        if a.side == 'foe' and any(m.alive() and m.holy and m.holy[0] == a.pos for m in self.pcs):
            net -= 1  # Sanctuary
        if getattr(self, 'striking', False):
            if TUNE['prayer'] == 'first' and TUNE['atru'] == 'self':
                for m, sign in ((a, 1), (t, -1)):
                    if m.disc == 'Atru Mystic' and m.once[('prayer', self.round, sign)] < (2 if m.halo >= 3 else 1):
                        m.once[('prayer', self.round, sign)] += 1
                        net += sign
                        use(m, 'Paradox Prayer')
            elif TUNE['prayer'] == 'first':
                for m in self.pcs:
                    if m.disc == 'Atru Mystic' and m is not a and m.alive() and band(m, a) <= 1:
                        k = ('prayer', self.round)
                        if m.once[k] < (2 if m.halo >= 3 else 1):  # Two Truths: the first two
                            m.once[k] += 1
                            net += 1 if a.side == 'pc' else -1
                            use(m, 'Paradox Prayer')
            if a.side == 'pc' and TUNE['master'] == 'ally' and TUNE['student'] == 'example' and any(
                    m.disc == 'The Master' and m.alive() and a in getattr(m, 'students', []) and t in m.taught for m in self.pcs):
                net += 1  # Student
            if a.disc == 'The Master' and TUNE['master'] == 'self' and t in a.taught:
                net += 1
                use(a, 'Student (boon)')
        if t.S('Concealed') and band(a, t) >= int(TUNE['concealed_from']):
            net -= 1  # Concealed: attacks from Short or further take a curse
        if a.mob and a.side == 'pc' and a.bodies >= 6:
            net += 1
        if a.side == 'foe':
            for b in self.pcs:
                if b.has('Swarm') and sum(c.bodies if c.mob else 1 for c in self.lackeys(b) if at_close(c, a)) >= 2:
                    net -= 1  # Swarm
                    break
            if TUNE['challenge_curse'] and any(d.alive() and getattr(d, 'challenged', None) is a and d is not t for d in self.pcs):
                net -= 1  # Challenge: a curse attacking anyone but the Duellist
        if a.side == 'pc' and a.has('Turf') and a.once['turf_r'] != self.round \
                and (abs(a.pos - a.turf_at) <= 1 if TUNE['iron_review'] else getattr(a, 'turf', False)):
            a.once['turf_r'] = self.round
            net += 1
        if TUNE['shade'] == 'curse' and t.disc == 'White Hand' and t.halo >= 3 and a.side == 'foe' and t.once['shade_r', self.round] < int(TUNE['white_shades']):
            t.once['shade_r', self.round] += 1
            use(t, 'Shade Left Behind (Halo)')
            net -= 1
        if 'high' in self.features.get(a.pos, ()) and a.pos != t.pos and a.side == 'pc':
            net += 1  # high ground a Red Hand raised
        if t.S('Stunned'):
            net += 1
        if t.S('Prone') and at_close(a, t):
            net += 1
        if a.S('Blinded'):
            net -= 1
        if a.side == 'foe' and TUNE['wall_kit'] and TUNE['gate'] == 'curse' and TUNE['wall'] == 'ally':
            w = next((w for w in self.pcs if w.alive() and w is not t and w.has('Hold the Gate') and band(w, a) <= int(w.has('Hold the Gate A'))), None)
            if w is not None:
                net -= 1
                use(w, 'Hold the Gate')
        if a.S('Hatred') and a.hated is not None and a.hated is not t and a.hated.alive():
            net -= 1
        if a.side == 'pc' and t.judged is not None and t.judged is not a:
            net += 1
        if a.side == 'foe' and t.side == 'pc':
            if TUNE['tenets'] == 'law' and a.guilty and any(w.has('Tenets') and w.T >= 2 for w in self.pcs if w.alive()):
                net -= 1
            if a.mob and a.bodies >= 6:
                net += 1
        if a.mob and a.side == 'pc':
            pass
        if a.race and ('Blood in the Air' in a.race and (t.bodies < t.start_bodies if t.mob else t.HP < t.maxHP) or 'Pounce' in a.race and a.on_turn and a.moved_n >= 1):
            net += 1
            use(a, 'race: boon')
        if (self.R.get('shaken') and t.halo >= 6 and a.T < t.T and a.side != t.side
                and a.once[('shaken', id(t))] != self.round):
            a.once[('shaken', id(t))] = self.round  # body-flame shakes lower-Tier enemies: first attack each round
            self.metrics['shaken'][a.side] += 1
            net -= 1
        if getattr(a, 'aim', False) and band(a, t) >= 1:
            a.aim = False  # Aim: +1 boon on the next Strike or Press at Short or further
            net += 1
        self.last_net = net
        r, nat = roll(net, self.rng, getattr(self, 'one_roll', None))
        if getattr(self, 'teach', None) is not None and self.teach[0] is a:
            a.taught.add(self.teach[1])
            a.lesson.add(self.teach[1])  # attacked now, so the lesson counts from the next Strike on
            self.teach = None
        if self.answer is not None and self.round <= self.answer[1] and self.answer[0].alive() and (TUNE['atru'] == 'ally' or a.side == 'foe' or a is self.answer[0]):
            r2, nat2 = roll(net, self.rng)  # Atru's Answer: allies keep the better roll, foes the worse
            if (r2 > r) == (a.side == 'pc'):
                r, nat = r2, nat2
        if TUNE['knight_kit'] and a.has('Blood for Blood') and a.bloodied():
            r += 2 if a.has('Blood for Blood mastery') else 1
            use(a, 'Blood for Blood')
        if getattr(a, 'challenged', None) is t:
            r += 2 if (a.T >= 2 and TUNE['challenge2']) else int(TUNE['challenge_hit'])  # Challenge
        if a.side == 'foe':
            r += self.R['foe_hit'] + round(self.R['foe_hit_T'] * a.T) + (self.R['foe_hit_big'] if a.kind in ('elite', 'Legend') else 0)
        if a.has('Dedicated to Foolishness') and 1 <= nat <= 5:
            g = 3 if (nat == 1 and a.has('Holy Fool')) else 1
            self.add_flame(a, g)
            use(a, 'Dedicated to Foolishness')
        if getattr(a, 'breaks_law', False):
            a.breaks_law = False
            a.just_guilty = TUNE['law_from'] == 'next'  # until its next attack
            a.guilty = True  # Tenets: it attacked someone at Close to the Wall
            self.L(f'    {a.name} attacks someone under the Wall\'s protection: Guilty.')
        return r, nat

    def steady(self, t):
        """Steady Breath, Breath's Path mechanic: once a round, when a foe Presses you, 1 Flame."""
        if TUNE['one_mechanic'] and t.path == 'Breath' and t.alive() and t.once['steady_r'] != self.round:
            t.once['steady_r'] = self.round
            self.add_flame(t, 1)
            use(t, 'Steady Breath')
            self.L(f'      Steady Breath: {t.name} gains 1 Flame.')

    def press(self, a, t, bonus=0, boons=0, label='Press'):
        """A Press. Returns True on a hit."""
        if a.side == 'pc' and TUNE['press_unhides'] and not (label == 'Many Knives' and a.has('Many Knives mastery')):
            a.st.pop('Concealed', None)  # a Press is an attack: it ends Concealed
        self.bleed_action(a)
        if not a.alive():
            return False
        if a.first_curse:
            boons -= 1
            a.first_curse = False
        a.just_guilty = False
        if a.has('The Circle') and a.circle_round != self.round and (t in a.attacked_me or a.has("Lord Intra's Circle") and getattr(t, 'hit_ally_round', -1) == self.round):
            boons += 1
            a.circle_round = self.round
        if a.has("Wasp's Brand") and a.quarry is t and a.once['mq_r'] != self.round:
            bonus += 1
            a.once['mq_r'] = self.round
        if a.quarry is t:
            a.at_quarry = True
        wolf = 0
        if a.school == 'Wolf' and a.quarry is t and a.once['wolf_r'] != self.round:
            wolf = 1  # the pack-mate harries the Quarry
            a.once['wolf_r'] = self.round
        if a.has('Wolf Pair') and any(x.alive() and x is not a and at_close(x, t) for x in self.allies(a)):
            boons += 1
        if not TUNE['breath_review'] and self.humble(a, t):  # the old text spent it on the first attack
            boons -= self.scale(a, t)
            a.once[('humble', id(t))] = 1
        if t.side == 'pc':
            self.on_pc_attacked(a, t)
            if getattr(t, 'perfect_counter', False):
                self.counter(t, a, 'Press')
                return False
            if self.illusion(a, t):
                return False
        if a.disc == 'The Master':
            a.taught.add(t)
            a.lesson.add(t)
        defend = t.defense(a) + getattr(t, 'foreseen', 0) + self.cover(a, t)
        r, nat = self.attack_roll(a, t, boons)
        r += a.hit + bonus if a.side == 'pc' else bonus
        if sim.AUTO:
            r = 14
        hit = sim.AUTO or r >= defend
        a.pressed = True
        if a.has('Read the Line') and getattr(a, 'cur_turn', False):
            a.read[t] = False
        if hit:
            self.school_hit(a, t)
            if a.side == 'foe':
                self.steady(t)
            g = sim.pressed_for(self.last_net, a.side == 'pc' and a.path == 'Edge' and not TUNE['one_mechanic'], not t.mob and t.HP <= t.maxHP / 2, self.scale(a, t)) if sim.AUTO else 2
            g += wolf
            if sim.AUTO and sim.RUSH == 'flame' and boons > 0 and at_close(a, t):
                g += 1  # a Rush
            if TUNE['palm'] and a.has('Healing Press'):
                a.touched = (self.turn_id, id(t))
            lock = []
            if TUNE['palm'] and a.has('Lock the Knee') and not t.mob and t.kind != 'Legend' and a.F >= 2 \
                    and (a.F + 3 < self.guard_vs(a, t) or self.quiet(a, t)) and a.once['lock'] != self.turn_id:
                # Lock the Knee, Point of Pain: no Flame, a status instead, when a Strike is out of reach anyway
                if TUNE['tree_statuses'] == 'once':
                    lock = ['Dazed'] if a.has('Point of Pain') and not a.once[('pain', id(t))] else ['Immobile']
                    a.once[('pain', id(t))] = 1
                elif TUNE['tree_statuses'] == 'free':
                    lock = ['Immobile', 'Dazed'] if a.has('Point of Pain') and not a.once[('pain', id(t))] else ['Immobile']
                    a.once[('pain', id(t))] = 1
                else:
                    lock = ['Immobile', 'Dazed'] if a.has('Point of Pain') and r >= 15 else ['Immobile']
                a.once['lock'] = self.turn_id
            if r >= 15:
                g += 1
                t.F = max(0, t.F - 1)
                if a.side == 'pc' and a.path == 'Edge':
                    g += 1
                if t.mob:
                    t.bodies -= 1
                    self.L(f'      The exceed drops one of {t.name}.')
                    if t.bodies <= 0:
                        self.defeat(t, a)
            if sim.AUTO and t.mob and sim.bodies(t):
                t.bodies -= 1
                self.pay_due(t, a)
                self.L(f'      The Press drops one of {t.name}.')
                if t.bodies <= 0:
                    self.defeat(t, a)
            if getattr(a, 'quick', 0):
                g += a.quick
                a.quick = 0
            if a.has('Bottle to the Head') and label == 'Bottle to the Head':
                g += 1
            if self.pile is not None and self.pile[0] is t and self.pile[1] == self.round:
                g *= 2  # That's Our Boss!
            if a.owner is not None and a.kind_minion == 'paper':
                self.add_flame(a.owner, g)  # paper soldiers' hits give the Red Hand the Flame
            elif lock:
                use(a, 'Lock the Knee')
                for s_ in lock:
                    self.palm_status(a, t, s_)
            else:
                self.add_flame(a, g)
            if a.owner is not None and a.kind_minion in ('crew', 'lieut') and a.owner.halo >= 3 and a.owner.alive():
                self.add_flame(a.owner, 1)  # Loyalty
                if a.owner.T >= 3 and TUNE['crew_rungs'] and not t.mob:
                    t.press += 1
            if label == 'Lesson by Pain' and TUNE['master'] == 'self':
                self.add_flame(a, TUNE['lesson_self'])
                for s_ in [x for x in getattr(a, 'students', []) if x.alive()][:1] if a.has('Lesson by Pain A') and TUNE['lesson_a'] == 'student' else []:
                    self.add_flame(s_, 1)
                if a.has('Lesson by Pain A') and TUNE['lesson_a'] != 'student':
                    a.dmg_turn = (self.turn_id, int(TUNE['lesson_a']))
            elif label == 'Lesson by Pain':
                for s_ in getattr(a, 'students', []):
                    if s_.alive():
                        self.add_flame(s_, 2)
                        break
            if label == 'Lesson by Pain':
                if a.has('Lesson by Pain B') and not t.mob:
                    t.press += 1
            if not t.mob:
                t.press += 1
            a.press_hits += 1
            if a.has('Clean Line') and a.side != t.side:  # The Line: a stack for each Press on one foe
                if a.line[0] is not t:
                    a.line = (t, 0)
                a.line = (t, a.line[1] + (2 if a.has('Ahead of the Blade') and a.F > t.F else 1))
            self.L(f'    {a.name} {verb(label, "Presses")} {t.name}: {r} vs {defend}, hit. Flame {a.F}' + (f'; Guard now {self.guard_vs(a, t)}' if not t.mob else '') + '.')
            if a.side == 'foe' and t.side == 'pc':
                self.on_foe_hit(a, t)
                self.riposte(t, a, kind='press')
        else:
            self.add_flame(a, 1)
            self.L(f'    {a.name} {verb(label, "Presses")} {t.name}: {r} vs {defend}, miss. Flame {a.F}.')
            if t.side == 'pc':
                self.on_missed(t, a, 'press')
            if a.side == 'pc' and a.has('Loose Wrists'):
                self.damage(t, (a.T + 1) // 2, a)
                use(a, 'Loose Wrists')
        if t.side == 'pc':
            t.attacked_me.add(a)
            a.hit_ally_round = self.round
        t.foreseen = 0
        t.parrying = False
        if a.side == 'foe' and t.side == 'pc':
            self.gate_strike(a, t)
        a.just_guilty = False
        return hit

    def school_hit(self, a, t):
        """Shadow Schools that work on the Hunter's first hit: Wasp's brand and Toad's venom."""
        if a.school == 'Wasp' and a.quarry is t:
            a.brand = t
        if a.school == 'Toad' and not a.once['toad']:
            a.once['toad'] = 1
            use(a, 'Toad school')
            self.status(t, 'Poisoned', src=a)

    def counter(self, t, a, kind):
        """Perfect Counter: the attack misses and the Duellist answers with a Strike at full Flame."""
        self.L(f'    {a.name}\'s {kind} against {t.name} misses: Perfect Counter.')
        self.opening(t, a, 'counter')
        use(t, 'Perfect Counter')
        ult = ultimate(t)
        if TUNE['edge_review']:  # one wager, paid once, for every counter
            w = t.counter_wager
            free = ult or TUNE['counter_guard']
            if a.alive() and band(t, a) <= t.reach and w >= 1 and (free or w >= self.guard_vs(t, a) or a.mob):
                self.strike(t, a, wager=w, single=False, no_clash=True, ignore_guard=free, ignore_armor=ult,
                            label='Perfect Counter', declare=False)
            return
        if a.alive() and band(t, a) <= t.reach and t.F >= 1 and (ult or t.F >= self.guard_vs(t, a) or a.mob):
            self.strike(t, a, wager=t.F, single=False, no_clash=True, ignore_guard=ult, ignore_armor=ult,
                        label='Perfect Counter', declare=False)

    def writhing(self, owner, a):
        """Writhing Shadow: whoever strikes one of the Refined's illusions is Dazed (and Pacified from rung 3)."""
        if owner.disc == 'The Refined' and owner.halo >= 3 and a.alive():
            if TUNE['writhe'] == 'once':
                if owner.once[('writhe', id(a))]:
                    return
                owner.once[('writhe', id(a))] = 1
            self.status(a, 'Dazed', src=owner)
            if owner.T >= 3 and TUNE['art_rungs']:
                self.status(a, 'Pacified', src=owner)
            use(owner, 'Writhing Shadow (Halo)')

    def illusion(self, a, t):
        """A Refined's Double takes the attack half the time: it misses and the attacker loses 1 Flame."""
        if getattr(t, 'doubles', 0) > 0 and self.rng.random() < 0.5:
            t.doubles -= 1
            lost = 2 if t.has('Double A') and TUNE['double_a'] == 'drain' else 1
            a.F = max(0, a.F - lost)
            use(t, 'Double')
            self.L(f'    {a.name} attacks {t.name}\'s double: it bursts like smoke, and {a.name} loses {lost} Flame.')
            self.writhing(t, a)
            self.opening(t, a, 'double')
            return True
        return False

    def opening(self, t, a, kind='strike'):
        """Opening, Edge's Path mechanic: once a round, a foe you can see misses an attack against anyone.
        EDGE_MISS=own is Untouched, the mechanic before it: a foe's Strike misses you."""
        if not TUNE['one_mechanic'] or a.side != 'foe':
            return
        for p in self.pcs if sim.EDGE_MISS == 'any' else [t] if kind == 'strike' else []:
            if p.path == 'Edge' and p.alive() and p.once['opening_r'] != self.round and (not p.S('Blinded') or at_close(p, a)):
                p.once['opening_r'] = self.round
                self.add_flame(p, 1)
                use(p, 'Opening')
                self.L(f'      Opening: {p.name} gains 1 Flame.')

    def law_bash(self, t, a):
        """Shield of the Law, once a round: a foe that was Guilty already has attacked the Wall from Close, hit or miss, and is Pressed for it."""
        if not TUNE['law_shield'].startswith('bash') or t.disc != 'Wall of Throne' or t.halo < TUNE['law_halo'] or a.side != 'foe' or not a.guilty or a.just_guilty \
                or not a.alive() or not t.alive() or t.S('Stunned') or not at_close(t, a) or t.once['bash_r'] == self.round:
            return
        t.once['bash_r'] = self.round
        use(t, 'Shield of the Law (Halo)')
        had = t.F
        self.press(t, a, label='Shield of the Law')
        if TUNE['law_shield'] not in ('bash', 'bashmiss'):
            t.F = min(t.F, had + int(TUNE['law_shield'][4:]))

    def riposte(self, t, a, missed=False, kind='strike'):
        """Riposte, once a round: the challenged foe has Struck at the Duellist, hit or miss, and is cut for it."""
        if missed or TUNE['law_shield'] != 'bashmiss':
            self.law_bash(t, a)
        if TUNE['riposte'] not in ('strike', 'always') or TUNE['riposte'] == 'strike' and kind != 'strike' or t.disc != 'Duellist' or t.halo < 3 or a is not getattr(t, 'challenged', None) \
                or not a.alive() or not t.alive() or band(t, a) > t.reach or t.once['riposte_r'] == self.round:
            return
        t.once['riposte_r'] = self.round
        use(t, 'Riposte (Halo)')
        self.L(f'    {t.name} ripostes:')
        self.damage(a, max(1, t.Edge - a.armor()), t)

    def on_missed(self, t, a, kind='strike'):
        self.opening(t, a, kind)
        parried = TUNE['edge_review'] and TUNE['duel'] in ('old', 'intent') and getattr(t, 'parrying', False)  # Parry and Riposte were one interrupt
        t.parrying = False
        self.riposte(t, a, missed=True, kind=kind)
        if TUNE['riposte'] not in ('strike', 'always') and t.disc == 'Duellist' and t.halo >= 3 and (a is getattr(t, 'challenged', None) or TUNE['riposte'] == 'old' and t.T >= 3) \
                and (parried or TUNE['riposte'] == 'free' or self.interrupt_free(t)) and t.once['riposte_r'] != self.round and a.alive() and band(t, a) <= t.reach \
                and (t.F >= self.guard_vs(t, a) or a.mob) and t.F >= 1:
            t.once['riposte_r'] = self.round  # Riposte
            if not parried and TUNE['riposte'] != 'free':
                self.spend_interrupt(t)
            use(t, 'Riposte (Halo)')
            self.L(f'    {t.name} ripostes:')
            self.strike(t, a, label='Riposte', no_clash=False)
        if t.halo >= 3 and t.disc == 'Iron Monk':
            t.def_until_turn += 1
            use(t, 'Drunken Flow')
            if t.T >= 3 and TUNE['flame_costs'] and TUNE['breath_rungs']:
                a.curse_next = getattr(a, 'curse_next', 0) + 1
            elif t.T >= 3 and TUNE['breath_rungs']:
                self.add_flame(t, 1)
        gone = t.has('Already Gone')  # Afterimage once a round, without the interrupt
        if t.has('The Shade Cuts') and (t.shade_round != self.round if gone else self.interrupt_free(t)):
            if gone:
                t.shade_round = self.round
            else:
                self.spend_interrupt(t)
            use(t, 'Afterimage + The Shade Cuts')
            self.L(f'    {t.name}\'s shade cuts back:')
            self.press(t, a, label='shade Press')

    def on_foe_hit(self, a, t):
        pass

    def blow(self, a, w, label, single):
        """The damage a wager deals. An area rolls it once for everyone it hits."""
        if single:
            return sim.flame(w, self.rng, a.perks)
        key = (id(a), self.turn_id, label, w)
        if getattr(self, 'area_blow', (None,))[0] != key:
            self.area_blow = (key, sim.flame(w, self.rng, a.perks))
        return self.area_blow[1]

    def strike(self, a, *how, **more):
        """A Strike, noting who is behind it: Roll with the Blow asks."""
        before, self.striker = self.striker, a
        try:
            return self.one_strike(a, *how, **more)
        finally:
            self.striker = before

    def lies(self, a, t):
        """Does foe a's Strike count as sorcery against hero t?"""
        return TUNE['cant_parry'] and bool(TUNE['foe_mages']) and a.side == 'foe' and t.side == 'pc' and a.role.split(',')[0].split(' ')[0] == TUNE['foe_mages']

    def one_strike(self, a, t, wager=None, label='Strike', art=False, no_clash=False, **k):
        """steel_strike(), with the rule that nobody parries a lie."""
        lie = self.lies(a, t)
        if (lie or art and TUNE['cant_parry']) and getattr(t, 'path', None) != 'Art':
            no_clash = True
        if not lie:
            return self.steel_strike(a, t, wager, label, art=art, no_clash=no_clash, **k)
        for p in self.pcs:
            p.lie_now = True
        try:
            return self.steel_strike(a, t, wager, label, art=art, no_clash=no_clash, **k)
        finally:
            for p in self.pcs:
                p.lie_now = False

    def steel_strike(self, a, t, wager=None, label='Strike', exposed=False, boons=0, bonus_hit=0, edge=0, pen=0,
               declare=None, ignore_guard=False, twin=False, area=False, no_clash=False, art=False, double=False,
               ignore_armor=False, single=True, split=1, hold=None, again=0):
        """A Strike (or a technique that is one). Returns damage dealt or None on a miss.
        again: Flame that counts as wagered but isn't paid."""
        if wager is None:
            wager = a.F
        if not area:
            a.just_guilty = False
        g = self.guard_vs(a, t)
        a.line_now = 0
        if a.line[0] is t:  # spent on this Strike, hit or miss
            a.line_now, a.line = a.line[1], (None, 0)
        if a.disc == 'The Master' and TUNE['master'] == 'ally':
            a.taught.add(t)
        elif a.has('Second Student') and TUNE['master'] == 'self' and t in a.taught:
            edge += 2 if a.has('Second Student mastery') else 1
            use(a, 'Second Student')
        if a.disc == 'The Master' and t in a.taught:
            edge += TUNE['master_dmg']
        if a.disc == 'Halo-Bearer' and a.halo >= 3:
            edge += (a.T + 1) // 2 if TUNE['corona_dmg'] == 'half' else TUNE['corona_dmg']
        if a.disc == 'Atru Mystic' and a.once[('prayer', self.round, 1)] < (2 if a.halo >= 3 else 1):
            edge += TUNE['prayer_dmg']
        if a.dmg_next:
            edge, a.dmg_next = edge + a.dmg_next, 0
        if a.dmg_turn[1]:
            edge, a.dmg_turn = edge + a.dmg_turn[1] * (a.dmg_turn[0] == self.turn_id), (0, 0)
        ex = exposed or t.S('Exposed') or (t.exposed_to is a)
        if self.humble(a, t):
            ex = True
            a.once[('humble', id(t))] = 1
            use(a, 'Humble')
        if a.side == 'pc' and a.has('Unseen Blade') and not a.first_strike_done and (not getattr(t, 'noticed', False) or a.S('Concealed')):
            ex = True
            a.unseen_now = True
            use(a, 'Unseen Blade')
        if a.side == 'pc' and self.R['sheathe'] and a.has('Blade at Rest') and not a.once['bar'] and label not in EXTRA_STRIKES:
            a.once['bar'] = 1
            boons += 1
            use(a, 'Blade at Rest')
        if getattr(a, 'challenged', None) is t:
            edge += int(TUNE['challenge_dmg'])
        a.first_cut_now = a.once['onecut_r'] != self.round and label not in EXTRA_STRIKES  # One Cut: hit or miss
        if label not in EXTRA_STRIKES:
            a.once['onecut_r'] = self.round
        if a.quarry is t:
            a.at_quarry = True
            if a.side == 'pc' and label == 'Strike' and 'Go for the Throat' in a.loadout and a.has('Go for the Throat'):
                label = 'Go for the Throat'
                use(a, label)
            if label == 'Go for the Throat':
                edge += 1 if a.has('Go for the Throat A') else 0
                boons += 1 if a.has('Go for the Throat B') and t.S('Immobile') else 0
        if a.pet_now:
            if a.has('Go for the Throat') and t.S('Immobile'):
                boons += 1
                use(a, 'Go for the Throat')
            edge += 1 if a.has('Go for the Throat A') else 0
        elif a.has('Pack Tactics') and prey(a, t):
            use(a, 'Pack Tactics')
            edge += int(TUNE['pack_dmg']) + a.has('Pack Tactics mastery')
            bonus_hit += 1 if a.has('Pack Tactics A') else 0
        if getattr(a, 'slip_from', None) is t:
            boons += 1  # Slip Away, talent A
            a.slip_from = None
        if label in ('Final Slash', 'Bladeless Cut') and TUNE['edge_review']:
            no_clash = True
        if TUNE['who_hunts'] and t.disc == 'The Hunter' and t.halo >= 3 and prey(t, a):
            boons -= 1
            use(t, 'Who Hunts Who?')
        if not TUNE['who_hunts'] and a.side == 'pc' and a.disc == 'The Hunter' and a.halo >= 3 and a.quarry is t:
            boons += 1  # Shadow-Step: in at Close from an angle it didn't expect
            use(a, 'Shadow-Step (Halo)')
        if a.has('Clan Initiate') and a.S('Concealed') and not a.once['ci']:
            ignore_guard = True
            a.once['ci'] = 1
            use(a, 'Clan Initiate')
        if a.side == 'foe' and a.ftags.get('bounty') and not a.once['bounty'] and t is getattr(a, 'bounty_target', None):
            ex = True
            a.once['bounty'] = 1
        if not (ex or ignore_guard) and wager < g:
            return 'illegal'
        self.bleed_action(a)
        if not a.alive():
            return None
        # all in: wagering all your Flame on a Strike Declares it
        if a.side == 'pc' and self.R['declare'] == 'allin' and single and label not in EXTRA_STRIKES:
            if declare:
                pass  # techniques that count as Declared
            else:
                if hold is None:
                    hold = getattr(a, 'hold_pref', None)
                if hold is None:
                    hold = not self.should_declare(a, t)
                if hold and a.F - 1 >= 1 and (ex or ignore_guard or a.F - 1 >= g) and wager >= a.F:
                    wager = a.F - 1   # hold one back so a miss costs only 1
                declare = wager >= a.F and wager > 0 and not a.S('Pacified') and not getattr(a, 'no_declare', False)
        if a.first_curse:
            boons -= 1
            a.first_curse = False
        a.was_concealed = a.S('Concealed')
        a.unseen = a.was_concealed or (TUNE['knife_blind'] and t.S('Blinded'))  # for Backstab and Mark the Throat
        if a.S('Concealed'):
            a.st.pop('Concealed')  # attacking ends concealment
        if ex:
            boons = max(boons, boons - min(0, self.scale(a, t)))  # Exposed ignores Scale
        # declare
        if declare is None:
            declare = False
        if declare:
            self.metrics['declares'] += 1
        if single:  # an area's caller spends the wager once for every target
            a.F -= wager
        if wager > 0 or label != 'Strike':
            self.gain_halo(a)
        # clash
        if not no_clash and single and not t.mob and self.R['clash'] and t.F >= 1:
            if self.clash_risk(a, t, wager, check_only=True):
                self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}).')
            c = self.try_clash(a, t, wager)
            if c == 'def':
                t.press = 0
                if ex:
                    t.st.pop('Exposed', None)
                    if t.exposed_to is a:
                        t.exposed_to = None
                a.first_strike_done = True
                self.riposte(t, a)
                return None
        if t.side == 'pc':
            self.on_pc_attacked(a, t)
            if getattr(t, 'perfect_counter', False):
                a.first_strike_done = True
                if single and not declare:
                    a.F += max(0, wager - 1)
                self.counter(t, a, 'Strike')
                return None
            if self.illusion(a, t):
                a.first_strike_done = True
                return None
        if t.side == 'pc' and single:
            self.metrics.setdefault('int_ready', []).append(sum(1 for p in self.pcs if self.int_ready(p, t, a)))
        # defender interrupts
        redirect = None
        miss_auto = False
        if t.side == 'pc' and single:
            c, miss_auto, redirect = self.pc_defend(t, a, 'strike', ranged=band(a, t) >= 2)
            boons -= c
        elif t.side == 'foe' and single and not t.mob:
            pass
        for p in self.pcs:
            p.staff_half = p.staff_half and p is redirect
        if redirect is not None:
            t = redirect
        if a.has('The Circle') and a.circle_round != self.round and (t in a.attacked_me or a.has("Lord Intra's Circle") and getattr(t, 'hit_ally_round', -1) == self.round):
            boons += 1
            a.circle_round = self.round
        if getattr(a, 'harried', None) is t:
            boons += 1
            a.harried = None
        if getattr(a, 'hl_boon', None) is t:
            boons += 1
            a.hl_boon = None
        if getattr(t, 'pay', None) is a and a.has("You'll Pay for That A"):
            boons += 1
        opened = a.has('Open Wound B') and a.S('Bleeding') and a.on_turn and a.once['wound_t'] != self.turn_id
        if opened:
            a.once['wound_t'] = self.turn_id
            boons += TUNE['wound_boon']
            use(a, 'Open Wound (boon)')
        a.struck_own = getattr(a, 'cur_turn', False)
        self.teach = (a, t) if a.disc == 'The Master' and TUNE['master'] == 'self' else None
        if a.has('Read the Line') and (a.pressed if TUNE['read_line'] == 'any' else a.read.pop(t, None) is not None):
            use(a, 'Read the Line')
            if TUNE['read_hit']:
                bonus_hit += int(TUNE['read_hit'])
            else:
                boons += 1
        if a.has('Hoarse A') and art and a.bloodied():
            boons += 1
            use(a, 'Hoarse (boon)')
        if a.has('Feint Master A') and t.S('Exposed') and t.open_by is not None and t.open_by[0] is a:
            boons += 1
        if a.has("Wasp's Brand") and a.quarry is t and a.once['mq_r'] != self.round:
            bonus_hit += 1
            a.once['mq_r'] = self.round
        if a.side == 'pc' and a.has('Pacified') and a.S('Pacified'):
            boons -= 1
        if a.S('Pacified'):
            boons -= 1
        defend = t.defense(a) + getattr(t, 'foreseen', 0) + self.cover(a, t)
        self.striking = True
        if a.side == 'pc' and a.has('Hold Both') and declare and not a.once['holdboth']:
            a.once['holdboth'] = 1
            twin = True
            use(a, 'Hold Both')
        r, nat = self.attack_roll(a, t, boons, art)
        if a.perks and not miss_auto:
            need = defend - a.hit - bonus_hit - (a.will if a.will and art and a.has('Voice of Command') else 0)
            if 'Right Where You Want Them' in a.perks and not a.once[('sure strike', id(t))]:
                a.once[('sure strike', id(t))] = 1
                if r < need:
                    r = need
                    use(a, 'Right Where You Want Them')
            elif 'Steady Hand' in a.perks and r < need and not a.once['steady hand']:
                a.once['steady hand'] = 1
                use(a, 'Steady Hand')
                r, nat = self.attack_roll(a, t, boons, art)
        self.striking = False
        if twin:
            r2, _ = self.attack_roll(a, t, boons, art)
            both = r >= defend and r2 >= defend
            r = max(r, r2)
        else:
            both = False
        if TUNE['master'] == 'self' and a.side == 'pc' and any(m.disc == 'The Master' and m.alive() and a in getattr(m, 'students', []) and t in m.taught for m in self.pcs):
            r += 1  # Student
        r += (a.hit if a.side == 'pc' else 0) + bonus_hit
        if a.side == 'pc' and a.will is not None and art and a.has('Voice of Command'):
            r += a.will
        if t.has('Already Elsewhere') and getattr(t, 'foreseen', 0):
            r2, _ = self.attack_roll(a, t, boons, art)
            r = min(r, r2 + (a.hit if a.side == 'pc' else 0) + bonus_hit)
        t.foreseen = 0
        if t.side == 'pc' and r >= defend and not miss_auto:
            r = self.after_roll_defence(a, t, r, defend, boons, bonus_hit, art)
        if miss_auto:
            r = -99
        if r < defend and label == 'PERISH' and a.has('Echo mastery') and not a.once['echo'] and not miss_auto:
            a.once['echo'] = 1  # once a fight, reroll a Word that misses
            use(a, 'Echo (reroll)')
            r = self.attack_roll(a, t, boons, art)[0] + a.hit + bonus_hit + (a.will if a.has('Voice of Command') else 0)
        a.first_strike_done = True
        if t.side == 'pc':
            t.attacked_me.add(a)
            a.hit_ally_round = self.round
        self.waited = getattr(a, 'patience_edge', 0) if a.quarry is t else 0
        if a.quarry is t:
            a.patience_edge = 0  # Hunter's Patience: spent on this Strike, hit or miss
        a.cut_roll = r if label == 'Through Many' else None  # held against the other foes too
        if r < defend:
            # miss
            if a.side == 'pc' and a.has('Second Intention') and single:
                a.F += wager + (1 if a.has('Second Intention A') else 0)
                use(a, 'Second Intention')
                self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}): {r} vs {defend}, miss. Second Intention: Flame kept ({a.F}).')
            elif 'Try Again' in a.race and single:
                a.F += wager
                if declare and TUNE['again'] != 'old':
                    a.F //= 2  # a Declared miss loses half, rounded up
                use(a, 'race: miss')
                self.L(f'    {a.name} misses {t.name}{" (Declared)" if declare else ""}. Try Again: Flame {a.F}.')
            elif declare:
                lost = a.F
                a.F = 0
                self.L(f'    {a.name} {verb(label)} {t.name} (Declared, wager {wager}): {r} vs {defend}, miss. All Flame lost.')
            else:
                if a.has('Again, Stupidly') and label == 'Artless Strike':
                    a.F += wager
                elif single:
                    a.F += max(0, wager - 1)
                self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}): {r if r > -50 else "auto"} vs {defend}, miss. Flame {a.F}.')
            if getattr(t, 'pay', None) is a:
                t.pay = None  # You'll Pay for That: the next Strike, hit or miss
            if a.side == 'pc' and a.has('Echo A') and label in ('PERISH',):
                self.damage(t, 2 * a.T, a)
                use(a, 'Echo')
            elif a.has('Echo') and label == 'PERISH':
                self.damage(t, a.T, a)
                use(a, 'Echo')
            if a.side == 'pc' and a.has('Loose Wrists'):
                self.damage(t, (a.T + 1) // 2, a)
                use(a, 'Loose Wrists')
            if t.side == 'pc':
                self.on_missed(t, a)
                if getattr(t, 'mirror_by', None) is not None:
                    if getattr(t, 'lie', False):
                        use(t.mirror_by, 'Lovely Lie (miss)')
                        if t.mirror_by.has('Lovely Lie A'):
                            self.status(a, 'Dazed', src=t.mirror_by)
                    else:
                        a.F = max(0, a.F - 1)  # Mirror Image: the attacker loses 1 Flame
                    self.writhing(t.mirror_by, a)
                    t.mirror_by, t.lie = None, False
                sp = next((m for m in self.pcs if m.alive() and getattr(m, 'sublime', False) and (m is t or t in getattr(m, 'students', []))), None)
                if sp is not None and a.alive():
                    d = sim.flame(wager, self.rng) + a.Edge + (self.R['foe_edge'] + round(self.R['foe_edge_T'] * a.T) if a.side == 'foe' else 0)
                    self.L(f'    Sublime Parry turns the blow back on {a.name}:')
                    use(sp, 'Sublime Parry')
                    self.damage(a, max(1, d - a.armor()), sp)
            if t.side == 'foe' and t.ftags.get('mirror') and t.once['mirror_r'] != self.round:
                t.once['mirror_r'] = self.round
                d = (sim.flame(wager, self.rng) + a.Edge) // 2
                self.L(f'    {t.name}\'s Mirror Ward turns it back: ')
                self.damage(a, max(1, d - a.armor()), t)
            self.staff_back(redirect, a, t)
            return None
        # hit
        if t.side == 'pc':
            t.mirror_by, t.lie = None, False
        if t.side == 'pc':
            t.parrying = False
        crit_at = int(TUNE['throat']) if (a.has('Mark the Throat') and a.unseen) else 20
        crit = r >= crit_at or (label == 'Final Slash' and TUNE['final_slash'] == 'crit')
        self.school_hit(a, t)
        if a.disc == 'Duellist' and getattr(a, 'challenged', None) is t and t.bloodied() and not TUNE['one_mechanic']:
            crit = True  # Duellist's Finishing Blow
            use(a, 'Finishing Blow')
        d = self.blow(a, wager + again, label, single) + a.Edge + edge + a.next_edge
        a.next_edge = 0
        notes = []
        if crit and 'Crystal Heart' not in t.race:
            d += a.T
            notes.append('crit')
        if declare:
            d += a.T
            notes.append('Declared')
        armor_ignore = pen
        if a.side == 'pc' and a.mob:
            d += a.bodies // 3
        elif a.side == 'pc':
            d, armor_ignore, notes = self.pc_strike_mods(a, t, d, armor_ignore, notes, declare, wager, label, both, crit)
        else:
            d += self.R['foe_edge'] + round(self.R['foe_edge_T'] * a.T)
            if a.mob:
                d += a.bodies // 3
            if a.ftags.get('pen'):
                armor_ignore = 9
        if label == 'Wrecking Ball' and TUNE['wreck_dmg'] == 'bonus':
            split, d = 1, a.Edge + edge
        if split > 1:
            d = max(1, d // split)
        if t.S('Vulnerable'):
            d += 2
        if double:
            d *= 2
        tarm = t.armor()
        if ignore_armor or (crit and a.has('Mark the Throat mastery') and a.unseen and TUNE['throat'] == 18):
            armor_ignore = 9
        if t.side == 'pc' and t.has('Burning Emblem'):
            pass
        if t.side == 'pc':
            tarm = min(sim.ARMOR_CAP, tarm + self.emblem_armor(t))
        if t.disc == 'Belligerent Knight' and TUNE['fed_armor'] and t.bloodied():
            tarm += min(4, sum(at_close(f, t) for f in self.enemies(t))) if TUNE['fed_armor'] == 'foes' else (t.T + 1) // 2 if TUNE['fed_armor'] == 'half' else t.T  # Fed by Wounds
        d = max(1, d - max(0, tarm - armor_ignore))
        if a.S('Weakened'):
            d //= 2  # after Armor, as in the app
        if t.side == 'pc' and t.halo >= TUNE['trance_halo'] and t.disc == 'Belligerent Knight':
            d += TUNE['trance_taken']
        if t.side == 'pc' and t.has('Grit Teeth') and self.interrupt_free(t) and d >= 4 and self.can_pay(t, 'Grit Teeth'):
            self.pay(t, 'Grit Teeth')
            self.spend_interrupt(t)
            if TUNE['iron_review']:
                red = max(t.T + 2, d // 2 if t.has('Grit Teeth mastery') else 0)
            else:
                red = (t.T + 2 if self.R['outliers'] == 'fixed' else 2 * t.T) if t.has('Grit Teeth mastery') else t.T
            d = max(0, d - red)
            if not TUNE['flame_costs']:
                self.add_flame(t, 1)
            use(t, 'Grit Teeth')
            if TUNE['knight_kit'] and t.has('Grit Teeth B'):
                k = next((k for k in BAD if t.S(k) and not (k == 'Bleeding' and t.own_wound)), None)
                if k:
                    t.st.pop(k)
                    use(t, 'Grit Teeth (status ended)')
            notes.append(f'Grit Teeth −{red}')
        if t.side == 'pc' and t.has('Shelter in Light') is False:
            pass
        sh = [w for w in sorted(self.pcs, key=lambda w: w is not t) if w.alive() and (w is not t or TUNE['halo'] == 'self') and w.has('Shelter in Light') and band(w, t) <= 1 and self.interrupt_free(w) and self.can_pay(w, 'Shelter in Light')] if t.side == 'pc' else []
        if sh and d >= 5:
            w = sh[0]
            self.spend_interrupt(w)
            d = max(0, d - w.T) if TUNE['halo'] == 'self' else (d + 1) // 2
            self.pay(w, 'Shelter in Light')
            use(w, 'Shelter in Light')
            notes.append(f'{w.name} Shelter in Light halves it')
        if t.staff_half:
            d = (d + 1) // 2
            notes.append('Plant the Staff halves it')
        if t.side == 'pc' and getattr(t, 'half_once', False):
            t.half_once = False
            d = (d + 1) // 2
            notes.append('Martyrdom halves it')
            if TUNE['atru'] == 'self' and getattr(t, 'martyr', 0):
                t.martyr = 0
                if t.has('Martyrdom mastery') and not t.once['martyr'] and d >= t.maxHP // 6:
                    t.once['martyr'] = 1
                    d = 0
                self.gain_halo(t, min(9, wager) if TUNE['martyr_halo'] == 'wager' else int(TUNE['martyr_halo']))
        if t.side == 'pc' and t.has('Slip Away') and self.interrupt_free(t) and d >= 4 and t.alive() and self.can_pay(t, 'Slip Away'):
            self.pay(t, 'Slip Away')
            self.spend_interrupt(t)
            if TUNE['edge_review'] or t.has('Slip Away A'):
                d = (d + 1) // 2
            if TUNE['edge_review'] and t.has('Slip Away A'):
                t.slip_from = a
            t.st['Concealed'] = 99
            t.pos += 1 if t.pos >= a.pos and a.pos != t.pos else -1
            use(t, 'Slip Away')
            notes.append('Slip Away')
        w = self.pillar_over(t) if t.side == 'pc' else None
        if w is t is not None and TUNE['wall'] == 'self':
            d = (d + 1) // 2
            notes.append('Pillar of Basalt halves it')
        elif t.wall_hits and not t.staff_half and a.side == 'foe':
            t.wall_hits -= 1
            d = (d + 1) // 2
            notes.append('Shield Wall halves it')
        if a.recited and t.guilty:
            d += a.T if TUNE['law_gain'] == 'base' and a.has('Recite the Law mastery') else (a.T + 1) // 2
            notes.append('Recite the Law')
        if w is not None and w is not t and not TUNE['lone_wall']:
            self.L(f'    Pillar of Basalt: the blow lands on {w.name} instead, at half damage.')
            t = w
            d = (d + 1) // 2
        self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}{", " + ", ".join(notes) if notes else ""}): {r} vs {defend}, hit for {d}.')
        dealt = self.damage(t, d, a, area=area)
        if 'Black Flame' in t.race and a.side == 'foe' and a.alive() and at_close(a, t):
            use(t, 'race: burn')
            self.damage(a, (t.T + 1) // 2, t)
        if a.side == 'pc':
            STATS[a.name]['damage: ' + label] += d
        if not t.mob:
            t.press = 0
        if ex:
            t.st.pop('Exposed', None)
            if t.exposed_to is a:
                t.exposed_to = None
        if a.has('Open Wound mastery') and t.alive():
            self.status(t, 'Bleeding', 99, src=a)
        self.after_strike_hit(a, t, d, wager, crit, declare, label)
        self.staff_back(redirect, a, t)
        return d

    def burst(self, u, t):
        """A Burst: the target and everyone at Close to it. On one line of bands every
        foe in a scrum shares a band, so each other foe there is caught on a 50% roll."""
        return [t] + [e for e in self.enemies(u) if e is not t and at_close(e, t) and self.rng.random() < 0.5]

    def emblem_armor(self, t):
        if TUNE['lone_wall']:
            return int(TUNE['law_shield'] == 'armor' and t.disc == 'Wall of Throne' and t.halo >= 3)
        if TUNE['wall_aura'] and TUNE['wall'] == 'self':
            if t.disc == 'Wall of Throne':
                return (t.T + 1) // 2 + (t.halo >= 3)
            return int(any(w.alive() and w.disc == 'Wall of Throne' and w.halo >= 3 and at_close(w, t) for w in self.pcs))  # Burning Emblem
        if TUNE['wall_aura']:
            return max([(w.T + 1) // 2 + (w.halo >= 3) for w in self.pcs if w.alive() and w.disc == 'Wall of Throne' and at_close(w, t)], default=0)
        b = 0
        for w in self.pcs:
            if w.alive() and w.disc == 'Wall of Throne' and w.halo >= 3 and w is not t and band(w, t) <= (1 if w.T >= 3 and TUNE['emblem3'] else 0):
                b = 1
        return b

    def pc_strike_mods(self, a, t, d, pen, notes, declare, wager, label, both, crit):
        # Discipline cores and finishing blows
        extra = label in EXTRA_STRIKES and self.R['outliers'] == 'fixed'  # extra Strikes don't repeat riders
        always = label in ('Final Slash', 'Bladeless Cut') and TUNE['edge_review']
        if TUNE['one_cut'] in ('round', 'round_one'):
            cut = a.first_cut_now or always
        else:
            cut = not extra and (not a.once['onecut'] or (a.T >= 2 and a.after_drop and TUNE['one_cut'] == 'fight') or always)
        if a.has('One Cut') and cut:
            a.once['onecut'] = 1
            a.after_drop = False
            d += 1 if TUNE['one_cut'] == 'round_one' else a.T
            notes.append('One Cut')
            use(a, 'One Cut')
        if a.path == 'Edge' and t.bloodied() and not TUNE['one_mechanic']:
            if a.disc == 'Cutter':
                d += a.T
                pen += 1
                notes.append('Finishing Blow')
            elif a.disc == 'The Hunter' and a.quarry is t:
                d += a.halo
                notes.append(f'Finishing Blow +{a.halo}')
            use(a, 'Finishing Blow')
        if a.disc == 'Shadeside Knife' and TUNE['knife'] == 'half' and (t.bloodied() or (t.mob and t.bodies <= (t.start_bodies + 1) // 2)):
            d += 2
            notes.append('Finishing Blow')
            use(a, 'Finishing Blow')
        if a.disc == 'Shadeside Knife' and TUNE['knife'] == 'drop' and TUNE['knife_drop'] and a.unseen and TUNE['edge_review'] and t.kind in ('elite', 'Legend') and t.bloodied():
            d += 2 * a.T  # Finishing Blow against a foe too big to drop
            notes.append('Finishing Blow')
            use(a, 'Finishing Blow')
        if a.disc == 'Shadeside Knife' and TUNE['knife'] == 'drop' and TUNE['knife_drop'] and a.unseen and t.kind in (('standard', 'mob') if TUNE['edge_review'] else ('elite', 'mob')) \
                and (t.bloodied() or (t.mob and t.bodies <= (t.start_bodies + 1) // 2)):
            d = max(d, (t.bodies * t.thr if t.mob else t.HP + t.vig) + t.armor() + 1)  # Finishing Blow: drops it
            notes.append('Finishing Blow: dropped')
            use(a, 'Finishing Blow')
        if a.has('Momentum') and a.moved_n >= (1 if (a.has('Momentum mastery') or TUNE['jugg_momentum1']) else 2) and not extra:
            d += 2 if not a.has('Momentum A') else max(3, a.T) if TUNE['iron_review'] else a.T
            notes.append('Momentum')
            use(a, 'Momentum')
        if a.has('First Cut'):
            pen += 2
        if a.has('Piercing'):
            pen += 1
        if a.has('Edge of Intent') and declare:
            pen += 1
        if a.disc == 'Cutter' and a.halo >= 3:
            pen += 2 if a.T >= 3 and TUNE['hair_fine'] != 'now' else 1
            use(a, 'Hair-Fine Edge (Halo)')
        pen += a.has('second blade')
        if a.line_now:
            d += a.line_now
            notes.append(f'The Line +{a.line_now}')
            use(a, 'Clean Line')
            a.line_now = 0
        if a.has('All or Nothing') and declare and a.F == 0:
            d += (a.T + 1) // 2
            notes.append('All or Nothing')
            use(a, 'All or Nothing')
        # Wall
        if a.has('Resplendent Soul') and t.ftags.get('devil'):
            pen = 9
            notes.append('divine')
            if a.has('Holy Fire Burns Deep'):
                d += a.T
        if a.has('Primal Movement') and (t.T > a.T or (a.has('Older Than Gods') and t.kind == 'Legend')):
            d += 1
        if both and a.has('Soul Leads'):
            d += a.T
            notes.append('Soul Leads')
        # Knight
        if a.has('Part Flesh'):
            pen += 1
        if a.disc == 'Belligerent Knight' and a.halo >= TUNE['trance_halo']:
            if TUNE['trance'] == 'damage':
                d += 3 if a.T >= 3 and TUNE['knight'] == 'flame' else 2
            if TUNE['knight'] == 'flame' and TUNE['iron_review'] and a.T >= 3 and getattr(a, 'wounds', 0):
                d += 1
            notes.append('Battle Trance')
            use(a, 'Battle Trance (Halo)')
        if a.disc == 'Belligerent Knight' and a.bloodied() and TUNE['knight'] == 'bloodied':
            d += TUNE['fed_dmg'] * a.T
            notes.append('Fed by Wounds')
            use(a, 'Fed by Wounds')
        if getattr(t, 'pay', None) is a:
            d += a.T * (1 + a.has("You'll Pay for That mastery"))
            if a.has("You'll Pay for That B"):
                pen += 9
            t.pay = None
            use(a, "You'll Pay for That")
            notes.append("You'll Pay for That")
        if a.has('Two Blows, One Breath') and a.press_target is t and a.press_hits:
            d += 2 if a.has('Three Blows') else 1
        if a.has('A Few Serious Blows') and not extra and (not a.once['afsb'] or (a.has('Serious Blow') and t.name not in a.once)):
            a.once['afsb'] = 1
            a.once[t.name] = 1
            d += a.T if t.T > a.T else 1
            notes.append('Serious Blow')
        if a.has('Blood for Blood B') and a.bloodied() and TUNE['knight'] == 'flame':
            d += 1
        if a.has('Exhausted Killer') and a.bloodied():
            d += 2
        if a.oath is t:
            d += 4 if TUNE['knight_kit'] and a.has('Belligerent Oath mastery') else 2
            use(a, 'Oath hit')
        elif a.oath is not None and a.oath.alive() and TUNE['knight'] != 'flame':
            d -= 1
        # Hunter
        if a.has('Quarry') and a.quarry is t:
            d += (1 if a.has('Deep Mark') else 0) if TUNE['edge_picks'] else 2 if a.T >= 2 else 1
            notes.append('Quarry')
            d += self.waited  # Hunter's Patience
        if a.has('Unseen Blade') and label == 'Strike' and getattr(a, 'unseen_now', False):
            d += a.T
            a.unseen_now = False
        if a.has('Silver Blades of Ovis') and a.quarry is t and not getattr(t, 'acted', False):
            d += a.T
        # Word-Smith
        if (label in ('PERISH', 'SHATTER', 'Great Word') or label == 'BURN' and (a.has('BURN B') or TUNE['art_will'])) and a.will:
            word = max(a.will, a.T) if a.disc == 'Word-Smith' and TUNE['words'] == 'tier' else a.will
            d += word
            notes.append(f'Will {word}')
            if a.has('Ringing Voice mastery'):
                pen += 2
            if a.has('Sharp Voice'):
                pen += 1
        if label == 'Stone Fist' and TUNE['fist_half']:
            d += (a.T + 1) // 2 if TUNE['fist_dmg'] == 'half' else int(TUNE['fist_dmg'])
        if label in ('Blink Strike', 'Space Cut') and TUNE['cut_tier']:
            d += a.T if TUNE['cut_tier'] == 'full' else (a.T + 1) // 2
        if TUNE['cut_talents'] and label == 'Space Cut' and a.has('Space Cut B'):
            d += 2
        if TUNE['art_will'] == 'strike' and a.path == 'Art' and label == 'Strike' and a.will:
            d += a.will
            notes.append(f'Will {a.will}')
            a.will_used = True
        if label in ('Stone Fist', 'Rising Spike', 'Mind Spike') and a.will:
            d += a.will
            notes.append(f'Will {a.will}')
        if label == 'PERISH' and a.has('Flesh deep'):
            d += a.T
        if label in ('PERISH', 'Distance Cut', 'Blade of the Self', 'Seen and Struck', 'Rising Spike', 'Mind Spike') and a.has('Cut deep'):
            pen += 1
        if label in ('Blink Strike', 'Blade of the Self') and a.has('Space deep'):
            pen += 1
        # White Hand
        if label in ('Blink Strike', 'Space Cut', 'Distance Cut', 'Blade of the Self', 'Seen and Struck') and a.will:
            d += a.will
            notes.append(f'Will {a.will}')
        if a.has('From Nowhere'):
            pen += 1
        if label == 'Space Cut':
            pen = 9
        if a.has("Doctor's Knowledge"):
            pen += 2
        return d, pen, notes

    def after_strike_hit(self, a, t, d, wager, crit, declare, label):
        if a.side == 'foe':
            self.riposte(t, a)
            if getattr(a, 'contract', False) and t.side == 'pc' and a.alive():
                a.contract = False  # Contract: it broke the term, so it's Exposed
                self.status(a, 'Exposed', 2, src=getattr(a, 'term_by', None))
            if t.side == 'pc':
                if a.ftags.get('poison') and t.alive():
                    if not t.has('Antidote Habit'):
                        self.status(t, 'Poisoned', 99)
                if a.ftags.get('immobile_hit'):
                    self.status(t, 'Immobile', 1)
                if a.ftags.get('vuln_hit'):
                    self.status(t, 'Vulnerable', 99)
                if TUNE['one_mechanic']:
                    self.heroics(t, 'hit')
                if t.alive() and t.disc == 'Belligerent Knight' and TUNE['knight'] == 'flame':
                    g = 3 if t.T >= 2 else 2
                    self.add_flame(t, g)
                    use(t, 'Fed by Wounds')
                    if t.T >= 2:
                        self.gain_halo(t)
                    if not TUNE['one_mechanic'] and t.once['heroics_r'] != self.round and (d > 0 or not TUNE['iron_review']):
                        t.once['heroics_r'] = self.round
                        self.add_flame(t, 1)
                        t.next_edge = 1
                        use(t, 'Heroics')
            return
        if TUNE['jugg_shake_strike'] and a.disc == 'Juggernaut' and a.halo >= 3 and label not in ('Through the Wall',):
            self.earthshaker(a, t)
        if crit and a.has('Mark the Throat mastery') and a.unseen and TUNE['throat'] != 18 and t.alive():
            self.daze_each(a, t, 'throat', 'edge_daze')
        if TUNE['wall_kit'] and TUNE['arrest'] == 'strike' and a.has('Arrest') and t.guilty and t.alive() and a.F >= TUNE['arrest_cost'] and not (TUNE['arrest_cost'] and t.S('Immobile')):
            use(a, 'Arrest')
            a.F -= TUNE['arrest_cost']
            seal = a.has('Arrest A') and not (TUNE['arrest_cost'] and t.once[('sealed', id(a))])
            t.once[('sealed', id(a))] = 1
            for s in (['Immobile'] + ['Sealed'] * seal if TUNE['lone_wall'] else ['Immobile', 'Sealed'] + ['Pacified'] * a.has('Arrest A')) + ['Hatred'] * a.has('Arrest B') + ['Exposed'] * a.has('Arrest mastery'):
                self.status(t, s, src=a)
        if TUNE['grab'] == 'hit' and a.has('Grab and Throw') and a.once['grab_t'] != self.turn_id and at_close(a, t) and t.alive() and not t.mob \
                and label not in ('Through the Wall', 'Wrecking Ball') and self.collision_behind(a, t, 3 if a.has('Grab and Throw mastery') else 2):
            a.once['grab_t'] = self.turn_id
            use(a, 'Grab and Throw')
            self.push(a, t, 3 if a.has('Grab and Throw mastery') else 2, label='Grab and Throw')
            if t.alive() and a.has('Grab and Throw B'):
                self.status(t, 'Prone')
        if label == 'Judgment' and TUNE['wall_kit']:
            if a.has('Judgment B'):
                t.judged = a
            if a.has('Judgment mastery'):
                t.F = 0
        if a.has('Poisoned Knife') and t.alive() and not t.mob and not t.S('Poisoned') and (TUNE['knife_poison'] == 'hit' or d > 0 and a.once['poison_r'] != self.round):
            a.once['poison_r'] = self.round
            self.status(t, 'Poisoned', 99)
            t.poison_dmg = 1 + (a.T if a.has('Poisoned Knife A') else 0)
        if label == 'Rising Spike' and t.alive():
            self.status(t, 'Prone')
        if label == 'Mind Spike' and t.alive() and t.side == 'foe':
            t.int_left = 0  # it loses its interrupt until its next turn
        if a.disc == 'The Refined' and label == 'Mind Spike' and (a.will or 0) >= 2 and t.alive() and not t.mob:
            self.refined_hatred(a, t)
        if a.has('Coated Edge') and t.alive() and not t.mob:
            self.status(t, 'Poisoned', 99)
            t.poison_dmg = a.T if a.has('Black Lotus keystone') else 1
            t.purge_cost = 2 if a.has('Two Venoms') else 1
        if a.has('Sunder Armour') and not t.mob:
            t.Armor = max(0, t.Armor - (2 if crit and a.has('Strip to the Bone') else 1))
        if a.has('Continuous Motion'):
            a.F_after = 2
        if a.has('Divide the Many') and label == 'Strike':
            others = [f for f in self.enemies(a) if f is not t and at_close(f, t)]
            if others:
                o = others[0]
                self.L(f'      Divide the Many: {o.name} takes half.')
                self.damage(o, max(1, d // 2 - o.armor()), a)
                use(a, 'Divide the Many')
        if a.has("Meti's Infinite Edge") and (crit or (declare and a.has('Unbroken Stream'))) and not getattr(self, '_ttl', False):
            others = [f for f in self.enemies(a) if f is not t and band(a, f) <= max(a.reach, 1)]
            if others:
                self._ttl = True
                o = min(others, key=lambda f: f.HP if not f.mob else 0)
                use(a, "Meti's Infinite Edge")
                self.L(f"      Meti's Infinite Edge: a second cut at {o.name}.")
                self.strike(a, o, wager=0, label="Meti's Infinite Edge", exposed=True, again=wager, declare=False)
                self._ttl = False

    # --- turns
    def wall_starts(self, u):
        """What the Wall put up until their next turn comes down."""
        for p in self.pcs:
            if p.walled and p.walled[0] is u and not (TUNE['wall_press'] == 'defense' and u.has('Shield Wall mastery') and self.round <= p.walled[1] + 1):
                p.walled = None
                p.wall_hits = 0
        for f in self.foes:
            if f.judged is u:
                f.judged = None

    def refined_hatred(self, a, t):
        """The Refined's Will rider: a foe gains Hatred of another creature (the party's front-liner)."""
        tank = next((p for p in self.pcs if p.alive() and p is not a and p.path == 'Iron'), None) \
            or next((p for p in self.pcs if p.alive() and p is not a), None)
        if tank is not None:
            self.status(t, 'Hatred', 1, src=tank)
            use(a, 'Will rider (Hatred)')

    def close_openings(self, u, ends):
        """Exposed lasts a round: it goes as u's next turn starts, or ends if u caused it on someone else's turn."""
        for t in self.pcs + self.foes:
            if t.open_by is not None and (t.open_by[0] is u and t.open_by[2] == ends or self.round > t.open_by[1] + 1):
                t.st.pop('Exposed', None)
                t.open_by = None

    def start_turn(self, u):
        self.now = u
        if self.R.get('foe_range'):
            u.move_tax = 0
        u.lesson = set()
        if TUNE['master'] == 'ally':
            u.taught = set()
        if u.holy and self.round > u.holy[1]:
            u.holy = None
        self.close_openings(u, False)
        u.moved_n = 0
        if u.disc == 'Wall of Throne':
            self.wall_starts(u)
        if not u.vanished:  # The Empty One Watches keeps the Halo up for its Strike
            drop_halo(u)
        u.perfect_counter = False
        u.sublime = False
        for f in self.foes:
            if getattr(f, 'melted', None) is u:
                f.melted = None
            if getattr(f, 'mirrored', None) is u:
                f.mirrored = None
        u.dark_used = False
        if u.disc == 'Shadeside Knife' and u.halo >= 3 and TUNE['smokeless'] == 'both':
            u.st['Concealed'] = 99  # Smokeless Dark
        for p in self.pcs:
            if getattr(p, 'aguray_by', None) is u:
                p.aguray_by = None
        u.pressed = False
        u.press_hits = 0
        u.press_target = None
        u.first_curse = getattr(u, 'first_curse', False)
        u.def_until_turn = 0
        u.armor_until_turn = 0
        u.half_until_turn = False
        u.pillar_target = None
        u.quickened = False
        if getattr(u, 'pillar', '') == 'turn':
            u.pillar = ''
        if u.noflame_first:
            u.noflame_first = False
        else:
            self.add_flame(u, fpt(u.T))
        if getattr(u, 'F_after', 0):
            self.add_flame(u, u.F_after)
            u.F_after = 0
        if u.will is not None:
            u.will = min(6, u.will + 1)
            if getattr(u, 'will_reset', False):
                u.will, u.will_reset = 6 if TUNE['words_reset'] == 'max' else min(6, u.will + u.T), False
        # Corona and other Halo auras
        for h in self.pcs:
            if u.side == 'pc' and h is not u and h.alive() and h.disc == 'Halo-Bearer' and TUNE['corona'] == 'flame' and h.halo >= 3 and band(h, u) <= (2 if h.T >= 3 and TUNE['breath_rungs'] else 1):
                self.add_flame(u, 1)
                if h.T >= 3 and TUNE['breath_rungs']:
                    u.vig = min(u.vigmax, u.vig + 1)
                use(h, 'Corona (Halo)')
            if u.side == 'pc' and h.alive() and h.disc == 'Wall of Throne' and h.halo >= 3 and h.T >= 3 and TUNE['emblem3'] and band(h, u) <= 1 and h is not u:
                u.vig = min(u.vigmax, u.vig + 1)
        if u.has('Lizard Skin') and not any(at_close(u, e) for e in self.enemies(u)):
            u.st['Concealed'] = 99
        if TUNE['still_mind'] == 'old' and TUNE['edge_review'] and u.has('Still Mind') and not any(at_close(u, e) for e in self.enemies(u)):
            self.add_flame(u, 1)
            use(u, 'Still Mind')
        if u.kind == 'Legend' and u.once['clear_r'] != self.round:
            u.once['clear_r'] = self.round  # once a round (foes.md type table and Power scale)
            bad = [s for s in ('Stunned', 'Dazed', 'Immobile', 'Sealed', 'Vulnerable', 'Weakened', 'Exposed', 'Poisoned', 'Prone', 'Pacified', 'Hatred') if u.S(s)]
            if self.R.get('legend_window'):  # a status has to last one of the Legend's turns first
                bad = [s for s in bad if self.fresh.get((id(u), s), -1) < getattr(u, 'turns_taken', 0)]
            if bad:
                u.st.pop(bad[0])
                self.L(f'  {u.name} shrugs off {bad[0]}.')
        u.turns_taken = getattr(u, 'turns_taken', 0) + 1
        u.ready = None  # Ready lasts until your next turn
        acts = 2
        if u.S('Poisoned'):
            pd = getattr(u, 'poison_dmg', 1)
            self.L(f'  {u.name} is Poisoned: {pd} damage.')
            self.damage(u, pd, None, pierce_vigor=True)
            if not u.alive():
                return 0
            cost = getattr(u, 'purge_cost', 1)
            if pd >= 2 or u.HP <= 3 * pd + 2:
                acts -= min(cost, 2)
                u.st.pop('Poisoned', None)
                self.L(f'  {u.name} spends {cost} action{"s" if cost > 1 else ""} to purge the poison.')
        if u.S('Bleeding') and u.HP + (u.vig if u.side == 'pc' else 0) <= (TUNE['wound_bind'] if u.side == 'pc' else 4) and not u.S('Stunned'):  # it binds the wound, which costs no damage
            acts -= 1
            u.bled += 1
            u.st.pop('Bleeding')
            u.own_wound = False
        if u.S('Stunned'):
            acts = 0
        elif u.S('Dazed'):
            acts = min(acts, 1)
        if u.S('Prone'):
            u.st.pop('Prone')
            u.moved = True  # standing uses the free move
        else:
            u.moved = False
        if getattr(u, 'opener', False):  # Cut Before the Bow spent one of the first turn's actions
            u.opener = False
            acts -= 1
        if u.perks and not u.S('Stunned'):
            for perk, n in (('Quick Off the Mark', 1), ('Two Moves Ahead', 2)):
                if perk in u.perks and u.turns_taken == n:
                    acts += 1
                    use(u, perk)
        return acts

    def in_smoke(self, u):
        """Is the Knife in its own smoke? It drops the one Smoke Bomb the first time a free Hide would use it."""
        if u.has('Smoke Bomb') and not u.once['smokebomb']:
            u.once['smokebomb'] = 1
            self.features[u.pos].add('smoke')
            use(u, 'Smoke Bomb')
            self.L(f'    {u.name} drops a smoke bomb.')
        return 'smoke' in self.features.get(u.pos, ())

    def smokeless(self, u):
        """Smokeless Dark with 'any': a free Hide once a turn, before a Strike that wants it or as the turn ends."""
        if u.disc == 'Shadeside Knife' and u.halo >= 3 and u.alive() and not u.dark_used and not u.S('Concealed'):
            if TUNE['smokeless'] == 'bomb' and not self.in_smoke(u):
                return
            u.dark_used = True
            u.st['Concealed'] = 99
            use(u, 'Smokeless Dark (Halo)')

    def end_turn(self, u):
        if u.not_yet:
            u.not_yet -= 1
            if not u.not_yet and any(f.alive() for f in self.foes):
                self.L(f'      {u.name} falls at last.')
                self.damage(u, u.HP + u.vig, None)
        if TUNE['master'] == 'self':
            u.taught = set(u.lesson)
        self.close_openings(u, True)
        # Read the Line goes, or with talent A and no Strike this turn, waits one more turn
        u.read = {f: True for f, kept in u.read.items() if not kept and u.has('Read the Line A') and not u.struck_own}
        u.struck_own = False
        if TUNE['palm'] and u.has('Healing Press'):
            self.palm_end(u)
        if TUNE['smokeless'] in ('any', 'bomb'):
            self.smokeless(u)
        elif TUNE['smokeless'] == 'both' and TUNE['knife_end'] and u.disc == 'Shadeside Knife' and u.halo >= 3 and u.alive():
            u.st['Concealed'] = 99  # Smokeless Dark: back into the dark as the turn ends
        if u.has("Hunter's Patience") and u.quarry is not None and u.quarry.alive():
            if not getattr(u, 'at_quarry', False) and u.patience < u.T:
                u.patience += 1
                self.add_flame(u, 1)
                use(u, "Hunter's Patience")
            if TUNE['edge_review'] and not getattr(u, 'at_quarry', False):
                u.patience_edge = min(u.T, getattr(u, 'patience_edge', 0) + 1)
        u.at_quarry = False
        for h in self.pcs:
            if h.corner and (self.round > h.corner[1] if h is u else self.round > h.corner[1] + 1):
                h.corner[0].cornered = False
                h.corner[0].st.pop('Immobile', None)
                h.corner = None
        for k in list(u.st):
            if k in ('Poisoned', 'Bleeding', 'Concealed') or k == 'Exposed' and u.open_by is not None:
                continue
            u.st[k] -= 1
            if u.st[k] <= 0:
                del u.st[k]
        if u.held_by is not None and not u.held_by.alive():
            u.held_by = None

    def trespass(self, f):
        """Sworn Ground: a foe that moves to the Wall's ground while the Wall is there is Guilty (Oath of Service: talent B, and wherever the Wall is)."""
        for w in self.pcs if TUNE['lone_wall'] and f.side == 'foe' and not f.guilty else []:
            if w.alive() and w.post == f.pos and w.oath_of('' if TUNE['ground'] else ' B') and (w.on_post() or not TUNE['ground']):
                f.guilty = True
                use(w, 'Sworn Ground (Guilty)')
                self.L(f'    {f.name} comes to the ground {w.name} has sworn to hold: Guilty.')

    def swear(self, w, again=False):
        """Sworn Ground: name a band with no foes in it. again: talent B, once a fight, on the Wall's turn."""
        taken = {f.pos for f in self.foes if f.alive()}
        near = min(taken, key=lambda b: abs(b - w.pos), default=w.pos)
        if again:  # the band it stands on, once it's clear and there are melee foes still to come
            if self.round < 2 or w.pos in taken or w.on_post() or w.once['ground'] or not any(f.reach < 1 for f in self.foes if f.alive()):
                return
            w.once['ground'] = 1
            w.post = w.pos
        else:
            free = near + (1 if w.pos > near else -1 if w.pos < near else 0)
            w.post = free if TUNE['ground_spot'] == 'near' and free not in taken else w.pos if w.pos not in taken else None
        if w.post is not None:
            use(w, 'Sworn Ground')
            self.L(f'    {w.name} swears to hold band {w.post}.')

    def waits(self, u, t):
        """Does the Wall stay on its ground this turn and let the foes come? Only if one can get there and attack."""
        return TUNE['ground'] and TUNE['lone_wall'] and u.oath_of() and u.on_post() and band(u, t) > max(u.reach, 0) \
            and (TUNE['ground_wait'] == 'always' or TUNE['ground_wait'] == 'first' and self.round == 1) \
            and any(f.reach < 1 and band(f, u) <= 2 and not f.S('Immobile') for f in self.enemies(u))

    def move_toward(self, u, t, free=True):
        if u.S('Immobile') or u.held_by is not None:
            return False
        if u.pos == t.pos:
            return False
        frm = u.pos
        if not u.mob and self.held(u):
            u.move_tax = getattr(u, 'move_tax', 0) + 1  # a Withdraw
            use(u, 'Withdraw')
        elif self.R.get('foe_range') and u.side == 'pc' and u.has('Divided Self') and not u.once[('divided', self.turn_id)] and any(at_close(u, e) for e in self.enemies(u)):
            u.once[('divided', self.turn_id)] = 1  # it teleports: Will in place of the Withdraw
            u.will = 1
        u.pos += 1 if t.pos > u.pos else -1
        u.moved_n += 1
        self.trespass(u)
        if self.traps:
            self.spring(u)
        d = self.R.get('difficult')
        if (d == 'leave' and frm == 2) or (d == 'enter' and u.pos == 2):
            u.move_tax = getattr(u, 'move_tax', 0) + 1  # Difficult ground: the move takes a Sprint as well
        return True

    def trap_band(self, u, r):
        """Where a trap within r bands would catch someone: the next step of the Quarry, or of the nearest foe
        that has to walk. None if no foe has to."""
        walk = [f for f in self.foes if f.alive() and f.reach == 0 and not f.S('Immobile') and not any(at_close(f, p) for p in self.pcs if p.alive())]
        walk.sort(key=lambda f: (u.quarry is not None and f is not u.quarry, f.mob, band(u, f)))
        for f in walk:
            near = min((p for p in self.pcs if p.alive()), key=lambda p: band(f, p), default=None)
            if near is None:
                return None
            step = f.pos + (1 if near.pos > f.pos else -1)
            if abs(step - u.pos) <= r and not any(tr[0] is u and tr[1] == step for tr in self.traps):
                return step
        return None

    def lay_trap(self, u, r, why='Trap', at=None):
        z = self.trap_band(u, r) if at is None and why else at
        if z is None:
            return False
        mine = [tr for tr in self.traps if tr[0] is u]
        if len(mine) >= 3:
            self.traps.remove(mine[0])  # three at once: a fourth replaces the oldest
        self.traps.append((u, z, 'Deadly Trap' if why == 'Deadly Trap' else 'Trap'))
        use(u, why)
        self.L(f'    {u.name} sets a trap at band {z} ({why}).')
        return True

    def spring(self, t, twice=False):
        """A foe comes into a band: the first trap there closes on it."""
        for tr in [tr for tr in self.traps if tr[1] == t.pos and tr[0].alive()]:
            if t.side != 'foe' or not t.alive() or self.rng.random() >= float(TUNE['trap_hit']):
                continue
            u = tr[0]
            keep = twice and TUNE['deadly'] and u.has('Drive the Prey mastery')  # they drove it there: the trap stays set
            if not keep:
                self.traps.remove(tr)
            use(u, 'Trap (sprung)')
            self.L(f"      {t.name} springs {u.name}'s trap.")
            if tr[2] == 'Deadly Trap':
                hurt = (u.T * 2 + (1 if u.has('Deadly Trap A') else 0))
                wide = u.has('Deadly Trap mastery')
                near = [f for f in self.enemies(u) if f is not t and abs(f.pos - tr[1]) <= 1] if wide else []
                for f in [t] + near:
                    use(u, 'Deadly Trap (hits)')
                    self.damage(f, max(0, hurt - f.armor()), u, area=wide)
                if t.alive() and u.has('Deadly Trap B'):
                    self.status(t, 'Prone')
                if t.alive():
                    self.bite(u, t)
                if not t.alive():
                    return
                continue
            self.damage(t, max(0, (u.Edge if TUNE['trap_dmg'] == 'edge' else u.T * (3 if u.has('Trap A') else 2) if TUNE['trap_dmg'] == 'tier' else 0) * (2 if twice and not keep and u.has('Drive the Prey mastery') else 1) - t.armor()), u)
            if not t.alive():
                return
            dur = 2 if self.now is t else 1  # to the end of its next turn
            for s in ['Immobile'] + (['Exposed'] if u.has('Trap B') else []):
                self.status(t, s, dur, src=u)
            if u.has('Trap mastery'):
                self.daze_each(u, t, 'trap', 'edge_daze', dur)
            self.bite(u, t)
            if not t.alive():
                return

    def bite(self, u, t):
        """Go for the Throat, mastered: the beast Strikes a foe caught in a trap, once a round."""
        if u.has('Go for the Throat mastery') and prey(u, t) and u.once['bite_r'] != self.round and (u.pet is not None or band(u, t) <= 2) \
                and u.F >= 1 and (t.S('Exposed') or u.F >= self.guard_vs(u, t)):
            u.once['bite_r'] = self.round
            use(u, 'Go for the Throat (trap)')
            if u.pet is not None:
                self.beast_strike(u, t)
            else:
                self.strike(u, t, label='Go for the Throat')

    def set_trap(self, u, t=None):
        """An action spent on a trap (two of the kind that holds, with its Talent A)."""
        kind = self.trap_kind(u)
        if not TUNE['traps'] or kind is None:
            return False
        if not self.lay_trap(u, 1, kind):
            # nobody has to walk: beside the foe, to drive it in
            if TUNE['trap_when'] != 'drive' or t is None or 'Drive the Prey' not in u.loadout or t.mob or not prey(u, t) \
                    or u.F < (1 if u.has('Drive the Prey B') else 2) or any(tr[0] is u and abs(tr[1] - t.pos) == 1 for tr in self.traps):
                return False
            z = next((z for z in (t.pos - 1, t.pos + 1) if abs(z - u.pos) <= 1), None)
            if z is None:
                return False
            self.lay_trap(u, 1, kind, at=z)
        if u.has('Trap A') and TUNE['trap_dmg'] != 'tier' and self.traps[-1][2] == 'Trap':
            self.lay_trap(u, 1)
        return True

    def trap_kind(self, u):
        """Which trap a spare action sets."""
        have = [n for n in ('Deadly Trap', 'Trap') if n in u.loadout]
        if len(have) < 2:
            return have[0] if have else None
        if TUNE['trap_pick'] == 'crowd':
            return have[0] if u.has('Deadly Trap mastery') and len(self.enemies(u)) >= 2 else 'Trap'
        return 'Trap' if TUNE['trap_pick'] == 'hold' else 'Deadly Trap'

    def drive(self, u, t, struck):
        """Drive the Prey, into a trap of theirs next to the Quarry. Returns True if used."""
        cost = 1 if u.has('Drive the Prey B') else 2
        if 'Drive the Prey' not in u.loadout or struck or not prey(u, t) or t.mob or t.S('Immobile') or u.F < cost or u.pet is None and band(u, t) > max(u.reach, 0):
            return False
        n = 2 if u.has('Drive the Prey A') else 1
        z = [tr[1] for tr in self.traps if tr[0] is u and 0 < abs(tr[1] - t.pos) <= n]
        bite = u.has('Go for the Throat mastery') and u.once['bite_r'] != self.round and u.F - cost >= 2
        if not z or not bite and u.F >= self.guard_vs(u, t):
            return False  # a plain Strike is worth more, unless the beast gets one out of it
        u.F -= cost
        self.gain_halo(u)
        use(u, 'Drive the Prey')
        r, _ = self.attack_roll(u, t, 0)
        if r + u.hit < t.defense(u):
            u.F = max(0, u.F - 1)
            self.L(f'    {u.name} uses Drive the Prey on {t.name}: miss.')
            return True
        self.L(f'    {u.name} drives {t.name} to band {z[0]}.')
        t.pos = z[0]
        self.spring(t, twice=True)
        return True

    def pay_tax(self, u):
        t = getattr(u, 'move_tax', 0)
        u.move_tax = 0
        return t

    def check_ready(self, f):
        """Ready: a character who named f Presses it at once when it ends a move in their
        reach or attacks them from there. It doesn't use the interrupt."""
        for p in self.pcs:
            if getattr(p, 'ready', None) is f and p.alive() and f.alive() and band(p, f) <= p.reach:
                p.ready = None
                use(p, 'Ready')
                self.L(f'    {p.name} was Ready: Presses {f.name} as it comes in.')
                self.press(p, f)

    def reach_ok(self, u, t):
        return band(u, t) <= u.reach

    def instruct(self, u, s):
        """The Master names a foe and Press or Strike for the student (the old text: the student's next attack)."""
        if not TUNE['breath_review']:
            s.boon_next += 1
            self.add_flame(s, 1)
            return
        t = self.pick_target(s)
        if t is not None:
            # a Strike, if the student can make one after a Press; otherwise the Press
            s.instructed = (t, 'strike' if s.F + fpt(s.T) + 2 >= self.guard_vs(s, t) else 'press')

    def swallow(self, f, tg):
        """Dragon Swallows the Mountain: the Master takes in an Area aimed at them or an ally at Close."""
        for m in self.pcs:
            if m.alive() and m.has('Dragon Swallows the Mountain') and (self.interrupt_free(m) if TUNE['breath_review'] else getattr(m, 'dstm_ready', False)):
                safe = [x for x in tg if x is m or (at_close(m, x) and x.side == 'pc')]
                if safe and m.F >= TUNE['dragon_cost']:
                    m.dstm_ready = False
                    if TUNE['breath_review']:
                        self.spend_interrupt(m)
                    m.F -= TUNE['dragon_cost']
                    self.add_flame(m, 0 if TUNE['dragon_cost'] else f.T)
                    use(m, 'Dragon Swallows the Mountain')
                    self.L(f'    {m.name} swallows the blow (Dragon Swallows the Mountain).')
                    return [x for x in tg if x not in safe]
        return tg

    def free_openers(self, u, t, es):
        """Free things a Discipline does at the start of its turn."""
        R = self.round
        if u.disc == 'Atru Mystic' and TUNE['prayer'] not in ('off', 'first'):  # Paradox Prayer (Two Truths with Halo)
            n = (3 if u.T >= 3 else 2) if u.halo >= 3 else 1
            amt = 2 if (u.halo >= 3 and u.T >= 3) else 1
            friends = sorted([p for p in self.pcs if p.alive() and p is not u and band(p, u) <= 1], key=lambda p: -p.F)
            big = sorted([e for e in es if not e.mob], key=lambda e: (e.kind == 'Legend', e.kind == 'elite', e.F), reverse=True)
            curse = u.T >= 2 or (big and big[0].kind in ('elite', 'Legend')) or not friends
            boon = u.T >= 2 or not curse
            nb, nc = ('pboon', 'pcurse') if TUNE['prayer'] == 'strike' else ('boon_next', 'curse_next')
            if TUNE['prayer'] == 'turn':  # every roll until the end of its next turn
                for e in (big[:n] if curse else []):
                    e.st['_prayed'] = 1
                    e.pray_amt = -amt
                for p in (friends[:n] if boon else []):
                    p.st['_prayed'] = 1
                    p.pray_amt = amt
                curse = boon = False
            if curse:
                for e in big[:n]:
                    setattr(e, nc, getattr(e, nc, 0) + amt)
            if boon:
                for p in friends[:n]:
                    setattr(p, nb, getattr(p, nb, 0) + amt)
            use(u, 'Paradox Prayer')
        if u.disc == 'The Master':
            studs = [s_ for s_ in getattr(u, 'students', []) if s_.alive()]
            if TUNE['student'] == 'instruct' and u.T >= 2 and studs and u.once['instruct_r'] != R:
                u.once['instruct_r'] = R
                self.instruct(u, studs[0])
                use(u, 'Instruct (free)')
            for s_ in studs if not TUNE['one_mechanic'] or TUNE['master_kindle'] else []:  # Kindle on the student is free once a round
                if u.once['mkindle_r'] == R:
                    break
                tt = self.pick_target(s_)
                if tt is None:
                    continue
                short = self.guard_vs(s_, tt) - (s_.F + fpt(s_.T) + 2)
                if 0 < short <= u.F:
                    u.once['mkindle_r'] = R
                    u.F -= short
                    self.add_flame(s_, short)
                    self.gain_halo(u)
                    use(u, 'Kindle (student, free)')
                    self.L(f'    {u.name} kindles {s_.name}: +{short} Flame (free).')
        if u.has('Command Matter'):  # Command Matter and Transmute: features, free each turn
            n = 2 + (1 if u.T >= 2 else 0) if TUNE['art_rungs'] else 1
            front = max((e.pos for e in es), default=2)
            for band_, f in ((u.pos, 'high'), (u.pos, 'cover'), (front + 1, 'hazard')):
                if n and f not in self.features[band_]:
                    self.features[band_].add(f)
                    n -= 1
                    use(u, 'Transmute')
        if u.has('Pact') and not u.once['pact'] and (u.will or 1) <= 2 and R >= 2:
            u.once['pact'] = 1
            u.will = 6
            if u.has('Pact B') and not TUNE['flame_costs']:
                self.add_flame(u, 3)
            if es:
                self.rng.choice(es).F += 2  # the GM's Doom point
            use(u, 'Pact')
            self.L(f'    {u.name} calls on the pact: Will to 6.')

    def unstoppable(self, u, t):
        """Juggernaut's core: a foe it Rushes into can be pushed (before: two bands from rung 2)."""
        n = 2 if u.T >= 2 and TUNE['jugg_rungs'] else 1
        splash = u.halo >= 3 and any(at_close(o, t) for o in self.enemies(u) if o is not t)
        if t.alive() and not t.mob and (self.collision_behind(u, t, n) or splash or TUNE['jugg_push_always']) and u.F < self.guard_vs(u, t):
            use(u, 'Unstoppable')
            self.push(u, t, n, label='Unstoppable')

    def lieut_act(self, m, u, t, left):
        """One action, or two with the mastery: a Press, which gives the Boss the Flame, or a Strike with no wager that ignores Guard."""
        while left > 0 and band(m, t) > m.reach and m.alive():
            self.move_toward(m, t)
            left -= 1
        two, done = left > 1, set()
        while left > 0 and m.alive():
            left -= 1
            if not t.alive():
                if not self.enemies(m):
                    break
                t = self.pick_target(m)
            if band(m, t) > m.reach:
                break
            if 'strike' not in done and (u.F >= 7 or two and 'press' in done):  # policy: Press until the Boss has plenty
                done.add('strike')
                use(u, 'Lieutenant Strike')
                self.strike(m, t, wager=0, label='Strike', declare=False, ignore_guard=True)
            elif 'press' not in done:
                done.add('press')
                use(u, 'Lieutenant Press')
                self.press(m, t)
                self.add_flame(u, m.F)
            else:
                break
            m.F = 0

    def lieut_turn(self, m, u):
        """A Lieutenant's turn (before lieut_acts: an elite's two actions: get there, Press, Strike)."""
        self.turn_id += 1
        m.bled, m.on_turn = 0, True
        acts = left = self.start_turn(m)
        if m.S('Disarmed') and left > 0:
            self.rearm(m)
            left -= 1
        if left > 0 and TUNE['lieut_fee']:  # policy: pay whenever there's the Flame
            if u.F >= TUNE['lieut_fee'] and u.alive():
                u.F -= TUNE['lieut_fee']
                self.gain_halo(u)
            else:
                left = 0
        if m.alive() and self.enemies(m) and left > 0:
            self.L(f'  {m.name} (HP {m.HP}/{m.maxHP}, Flame {m.F})')
            t = self.pile[0] if self.pile and self.pile[0].alive() and self.pile[1] == self.round else self.pick_target(m)
            if band(m, t) > m.reach:
                self.move_toward(m, t)
            if TUNE['lieut_acts']:
                left = min(left, 1 + u.has('Lieutenant mastery'))
                m.F = 0
                self.lieut_act(m, u, t, left)
                left = 0
            while left > 0 and band(m, t) > m.reach and m.alive():
                self.move_toward(m, t)
                left -= 1
            pressed = struck = False
            while left > 0 and m.alive():
                if not t.alive():
                    if not self.enemies(m):
                        break
                    t = self.pick_target(m)
                if band(m, t) > m.reach:
                    break
                ready = m.F >= max(1, self.guard_vs(m, t))
                if not struck and ready and (pressed or left == 1):
                    self.strike(m, t, wager=m.F, label='Strike')
                    struck = True
                elif not pressed:
                    self.press(m, t)
                    pressed = True
                else:
                    break
                left -= 1
        m.on_turn = False
        if m.S('Bleeding') and m.alive() and m.bled < acts:
            self.bleed(m, acts - m.bled)
        self.settle_wounds()
        self.end_turn(m)

    def minion_turn(self, m, u):
        """A minion acts on its owner's turn: move toward the owner's target, then attack once (each paper soldier Presses)."""
        if not m.alive():
            return
        if m.kind_minion == 'lieut':
            m.turned = self.round
            return self.lieut_turn(m, u)
        acts = self.start_turn(m)
        es = self.enemies(m)
        if not es or acts <= 0:
            self.end_turn(m)
            return
        t = self.pile[0] if self.pile and self.pile[0].alive() else self.pick_target(u) if u.alive() else None
        if t is None or not t.alive():
            t = min(es, key=lambda e: band(m, e))
        if band(m, t) > m.reach:
            self.move_toward(m, t)
        if band(m, t) > m.reach:
            self.move_toward(m, t)
            acts -= 1
        if acts > 0 and band(m, t) <= m.reach:
            if m.kind_minion == 'paper':
                for _ in range(m.bodies if TUNE['paper'] == 'each' else 1):
                    if t.alive():
                        self.press(m, t, label='paper Press')
            elif m.F >= max(1, self.guard_vs(m, t)):
                self.strike(m, t, wager=m.F, label='Strike')
            else:
                self.press(m, t)
        self.end_turn(m)

    # ----------------------------------------------------------- PC turn
    def count_options(self, u, t_list, acts, struck, pressed):
        """Choices on the table at the start of the turn: core actions, universal
        gambits and loadout techniques that are legal right now."""
        core = 0
        reach_t = [t for t in t_list if band(u, t) <= max(u.reach, 1)]
        if not pressed:
            core += 1  # Press
        if not struck and any(u.F >= self.guard_vs(u, t) for t in reach_t):
            core += 1  # Strike
        if any(band(u, t) > u.reach for t in t_list):
            core += 2  # Rush, Sprint
        if u.path == 'Breath' and u.F >= 1 and (u.disc == 'Halo-Bearer' and TUNE['halo'] == 'ally' or not TUNE['one_mechanic']):
            core += 1  # Kindle
        if any(p.down for p in self.pcs) and u.F >= 3:
            core += 1  # Rescue
        gamb = 0
        if not struck:
            costs = {'Feint': 2 - (1 if u.has('Balanced') else 0) - max(0, u.guile - 2), 'Disarm': 3, 'Hook': 3, 'Shove': 3,
                     'Sweep': 4, 'Find the flaw': 3 - max(0, u.guile - 2), 'Silence': 4}
            if self.R['gambits'] == 'feint':
                gs = max(0, u.guile - 2)
                costs = {'Feint': costs['Feint']}
                if u.has('Hooked'):
                    costs.update(Disarm=3 - gs, Hook=2 - gs)
                if u.has('Smashing'):
                    costs.update(Shove=2 - gs, Sweep=4 - gs)
            gamb = sum(1 for c in costs.values() if u.F >= max(1, c))
        lo = 0
        for ab in u.loadout:
            c = LOADOUT_COST.get(ab, 0)
            if ab in ONCE and u.once[ab]:
                continue
            if u.F >= c:
                lo += 1
        return core, gamb, lo, len(reach_t)

    def pick_target(self, u):
        es = self.enemies(u)
        if not es:
            return None
        if u.S('Hatred') and u.hated is not None and u.hated.alive():
            return u.hated
        if u.oath is not None and u.oath.alive() and self.worth_chasing(u, u.oath):
            return u.oath
        if u.quarry is not None and u.quarry.alive() and self.worth_chasing(u, u.quarry):
            return u.quarry
        if getattr(u, 'challenged', None) is not None and u.challenged.alive() and self.worth_chasing(u, u.challenged):
            return u.challenged

        if self.quiet(u):
            taken = lambda e: any(w is not u and e.S(s) for s, (w, _) in getattr(e, 'palm', {}).items())
            pat = [e for e in es if not e.mob and e.kind != 'Legend' and e.T <= u.T and band(u, e) <= 1 and not taken(e)]
            if pat:  # finish the patient you've begun, else the toughest in reach
                return max(pat, key=lambda e: (sum(1 for s, (w, _) in getattr(e, 'palm', {}).items() if w is u and e.S(s)),
                                               e.kind == 'elite', e.HP))

        def key(e):
            g = self.guard_vs(u, e)
            k = 0
            if e.mob:
                k -= 3 if e.bodies <= 3 else 1
            if e.S('Exposed') or e.exposed_to is u:
                k -= 6
            if e.bloodied():
                k -= 2
            k += max(0, g - u.F) * 0.7
            k += band(u, e) * 1.5
            if e.kind == 'Legend':
                k -= 1
            if held and band(u, e) > max(u.reach, 0):
                k += 2.5  # it costs an action to get away first
            return k
        held = self.held(u)
        return min(es, key=key)

    # --- foe_range: distance that matters
    def held(self, u):
        """Would moving away be a Withdraw for u? (an enemy at Close, and nothing that ignores it)"""
        if not self.R.get('foe_range') or u.disc == 'White Hand' or u.go.get('leaves'):
            return False
        if u.has('Half-Step') and getattr(u, 'pressed', False) or u.has('Divided Self') and (u.will or 0) >= 1 and not u.once[('divided', self.turn_id)]:
            return False
        return any(e.alive() and at_close(u, e) for e in (self.foes if u.side == 'pc' else self.pcs + self.minions))

    def worth_chasing(self, u, t):
        """Go after the foe u has sworn, marked or challenged? Not while others are in reach and it would take most of the turn."""
        if not self.R.get('foe_range') or band(u, t) <= max(u.reach, 0) or band(u, t) <= 3 and 'Blink Strike' in u.loadout:
            return True
        return not any(e is not t and band(u, e) <= max(u.reach, 0) for e in self.enemies(u)) \
            or band(u, t) <= max(u.reach, 0) + 1 and not self.held(u)

    def back_off(self, f, n, reach=9):
        """f moves up to n bands away from the nearest hero, no further than its reach. Returns how many it moved."""
        done = 0
        for _ in range(n):
            near = [p for p in self.pcs + self.minions if p.alive()]
            if not near or not f.alive() or f.held_by is not None:
                break
            p = min(near, key=lambda p: band(f, p))
            if band(f, p) + 1 > max(reach, 1):
                break
            d = 1 if f.pos >= p.pos else -1
            if not FIELD[0] <= f.pos + d <= FIELD[1]:
                if not at_close(f, p):
                    break
                d = -d
            if f.S('Immobile'):
                use(p, 'Foe kept from leaving')
                break
            frm = f.pos
            self.gate_strike(f, None)
            if not f.alive():
                break
            f.pos += d
            done += 1
            STATS['foes']['bands moved away'] += 1
            self.L(f'    {f.name} moves away to band {f.pos}.')
            if self.traps:
                self.spring(f)
            self.headlong(f, frm)
        return done

    def run_off(self):
        """Red Smoke, Three Ways Out: a foe that was just bloodied gets away, Concealed."""
        for f in self.foes:
            if f.fleeing:
                n, f.fleeing = f.fleeing, 0
                if f.alive() and not f.S('Stunned'):
                    f.st['Concealed'] = 99
                    self.back_off(f, n)

    def pc_acts(self, u):
        self.turn_id += 1
        u.cur_turn = True
        acts = self.start_turn(u)
        self.metrics['pc_turns'] += 1
        self.L(f'  {u.name} ({u.disc}, HP {max(0, u.HP)}/{u.maxHP}{" +" + str(u.vig) + " vigor" if u.vig else ""}, Flame {u.F}, Halo {u.halo}'
               + (f', Will {u.will}' if u.will is not None else '') + (f', {", ".join(sorted(k for k in u.st if not k.startswith("_")))}' if u.st else '') + ')')
        if not u.alive():
            return
        if u.vanished:
            u.vanished = False
            t = u.quarry if u.quarry and u.quarry.alive() else self.pick_target(u)
            if t:
                u.pos = t.pos
                self.L(f'    The Empty One Watches: {u.name} appears beside {t.name}.')
                use(u, 'Signature: The Empty One Watches')
                self.strike(u, t, wager=u.F, label='Strike', again=u.F, ignore_guard=ultimate(u), no_clash=ultimate(u))
            drop_halo(u)
        es = self.enemies(u)
        if not es:
            return
        t = self.pick_target(u)
        core, gamb, lo, nt = self.count_options(u, es, acts, False, False)
        self.metrics['options'].append(core + gamb + lo)
        self.metrics.setdefault('core', []).append(core)
        self.metrics.setdefault('gambits', []).append(gamb)
        ev0 = EVENTS[u.name]
        self.metrics['loadout_opts'].append(lo)
        self.metrics['targets'].append(nt)
        self.pc_policy(u, t, acts)
        if self.R.get('foe_range'):
            self.run_off()
        for m in [m for m in self.minions if m.owner is u]:
            self.minion_turn(m, u)
        self.metrics['triggers'].append(EVENTS[u.name] - ev0)
        u.cur_turn = False
        self.end_turn(u)

    def signature(self, u):
        """Use the Signature (Halo 10). Returns True if used."""
        es = self.enemies(u)
        if not es:
            return False
        if u.disc == 'Belligerent Knight' and TUNE['knight_sig'] == 'paid':
            return False  # used at Close, in place of a Strike (_do_strike)
        if u.disc == 'Cutter' and TUNE['final_slash'] != 'bladeless':
            t = self.pick_target(u)
            if t is None or band(u, t) > u.reach:
                return False
        if u.disc == 'Shadeside Knife' and TUNE['knife_sig'] != 'split' and not any(band(u, x) <= 1 for x in es):
            return False
        low = 5 if u.halo >= 10 and self.R['signature_halo'] < 10 else 0
        if TUNE['sig_halo'] == 'before':
            u.halo = low
        else:
            u.sig_low = low
        self._signature(u, es)
        if u.disc not in SIG_LASTS:
            drop_halo(u)
        return True

    def _signature(self, u, es):
        self.metrics['sig_used'][u.disc] += 1
        use(u, 'Signature')
        ult = ultimate(u)
        t = self.pick_target(u)
        self.L(f'    ** {u.name} burns golden: Signature! **')
        d = u.disc
        if d == 'Cutter' and TUNE['final_slash'] != 'bladeless':
            self.strike(u, t, wager=u.F, label='Final Slash', exposed=False)
        elif d == 'Cutter':
            targets = es if ult else [t]
            w = u.F
            for x in targets:
                self.strike(u, x, wager=w if ult else u.F, label='Bladeless Cut', ignore_armor=TUNE['bladeless_armor'], exposed=False, single=not ult)
                if ult:
                    u.F = w
            u.F = 0
        elif d == 'Wall of Throne':
            u.pillar = 'fight' if ult else 'turn'
            self.L(f'    Pillar of Basalt: Strikes on allies at Close hit {u.name} instead, at half damage.')
        elif d == 'Iron Monk':
            self.strike(u, t, wager=u.F, label='Sparrow Pecks the Ox', ignore_guard=True, exposed=True, double=ult)
            if t.alive():
                self.status(t, 'Prone')
                self.status(t, 'Stunned')
        elif d == 'White Hand':
            for _ in range(2 if ult else 1):
                self.L(f'    Cut the Moment: {u.name} takes an extra turn.')
                self.pc_policy(u, self.pick_target(u), 2)
        elif d == 'Belligerent Knight':
            r = self.strike(u, t, wager=u.F, label="Heaven-Reaching Blow", ignore_guard=TUNE['heaven'] == 'both', ignore_armor=True)
            if (r and not t.alive() and TUNE['knight'] == 'flame') or ult:
                for f in self.enemies(u):
                    if f.T < u.T or (ult and f.T <= u.T):
                        self.status(f, 'Dazed')
            if ult:
                u.HP = min(u.maxHP, u.HP + u.maxHP // 2)
        elif d == 'The Hunter' and TUNE['hunter_sig'] == 'nowhere':
            t = u.quarry if u.quarry is not None and u.quarry.alive() else next((f for f in [t] + self.enemies(u) if prey(u, f)), t)
            u.corner = (t, self.round)
            t.cornered = True
            self.status(t, 'Immobile', 99, src=u)
            self.L(f'    Nowhere Left: {t.name} is Immobile and can\'t use interrupts.')
        elif d == 'The Hunter':
            u.vanished = True
            self.L(f'    The Empty One Watches: {u.name} vanishes from the fight.')
        elif d == 'Halo-Bearer':
            for p in self.pcs if TUNE['halo'] == 'ally' else []:
                if p.alive() and TUNE['sun']:
                    p.F = min(10, p.F + (TUNE['sun'] if p is not u else 0))
                elif p.alive():
                    p.F = 10
                    if p is not u:
                        self.gain_halo(p, 3)
            if TUNE['halo'] == 'self':
                self.L('    Sun Among Us: light burns every foe within Short.')
                for f in [f for f in es if band(u, f) <= 1]:
                    self.damage(f, max(1, TUNE['sun_dmg'] * u.T - f.armor()), u, area=True)
                    if f.alive():
                        self.status(f, 'Blinded', 1, src=u)
                return True
            self.L(f"    Sun Among Us: every other ally +{TUNE['sun']} Flame." if TUNE['sun'] else '    Sun Among Us: every ally to 10 Flame and +3 Halo.')
            if ult:
                for p in self.pcs:
                    if p.alive() and p is not u:
                        p.halo = 10
        elif d == 'Juggernaut':
            w = u.F
            line = [x for x in es if ult or band(u, x) <= 3]
            self.L('    Through the Wall: a charge down the line.')
            for x in line:
                self.strike(u, x, wager=w, label='Through the Wall', ignore_guard=True, single=False)
                if x.alive():
                    self.status(x, 'Prone')
            u.F = 0
            u.pos = t.pos
        elif d == 'The Boss':
            c = self.crew(u)
            if c is not None and ult:
                c.bodies = c.start_bodies
                c.down = False
            if self.lackeys(u):
                for m in self.lackeys(u):
                    m.pos = t.pos
                self.status(t, 'Immobile', src=u)
                self.status(t, 'Exposed', src=u)
                if ult:
                    self.status(t, 'Stunned', src=u)
                self.pile = (t, self.round)
                self.L(f"    That's Our Boss!: the crew piles on {t.name}.")
        elif d == 'Shadeside Knife' and TUNE['knife_sig'] != 'split':
            self.L('    Knife in the Dark: the Knife is gone, and everyone nearby is cut.')
            near = [x for x in es if band(u, x) <= 1]
            near.sort(key=lambda x: (x is not t, -x.HP))  # the one that takes full damage with 'others_half'
            w = u.F
            self.one_roll = self.rng.randint(1, 20)
            for i, x in enumerate(near):
                if x.alive() and u.alive():
                    u.st['Concealed'] = 99
                    self.strike(u, x, wager=w, label='Knife in the Dark', ignore_guard=True, single=False, area=True,
                                split=2 if i and TUNE['knife_sig'] == 'others_half' else 1)
            self.one_roll = None
            u.F = max(0, u.F - w)
            if u.alive():
                u.st['Concealed'] = 99
        elif d == 'Shadeside Knife':
            if not any(band(u, x) <= 1 for x in es):
                u.pos = t.pos
            near = [x for x in es if band(u, x) <= 1]
            w = u.F
            each = w if ult else max(1, w // max(1, len(near)))
            self.L('    Knife in the Dark: the Knife vanishes.')
            for x in near:
                u.st['Concealed'] = 99
                self.strike(u, x, wager=each, label='Knife in the Dark', ignore_guard=True, single=False)
            u.F = 0
        elif d == 'Duellist':
            u.perfect_counter = True
            if TUNE['edge_review']:
                keep = min(TUNE['counter_keep'], max(0, u.F - 1))
                u.counter_wager, u.F = u.F - keep, keep
            self.L('    Perfect Counter: every attack on the Duellist misses until their next turn.')
        elif d == 'Atru Mystic':
            self.answer = (u, 99 if ult else self.round + 1)
            self.L("    Atru's Answer: allies roll twice and keep the better, foes the worse.")
        elif d == 'The Master':
            u.sublime = True
            self.L('    Sublime Parry: attacks that miss the Master or the student turn back on the attacker.')
        elif d == 'Red Hand':
            if not any(band(u, x) <= 1 for x in es):
                self.move_toward(u, t)
            near = [x for x in es if band(u, x) <= 1 or ult]
            for x in near[:None if ult else 3]:
                self.status(x, 'Immobile', src=u)
            self.features[u.pos] |= {'high', 'cover'}
            self.L(f'    Remake the Field: {len(near[:None if ult else 3])} foes held fast.')
        elif d == 'The Refined':
            if not any(band(u, x) <= 1 for x in es):
                self.move_toward(u, t)
            for x in [x for x in es if band(u, x) <= 1]:
                self.status(x, 'Pacified', 2 if ult else 1, src=u)
            self.L('    House of Smoke: foes within Short are Pacified.')
        elif d == 'Word-Smith':
            w = u.F
            for x in es:
                if band(u, x) <= 3:
                    dd = self.strike(u, x, wager=w, label='Great Word', ignore_guard=True, single=False, art=True)
            u.F = 0
            u.will = 1

    def oath_ok(self, u, es, R):
        """Swear (or move) the oath now? In round 1, and later against a foe worth it."""
        if u.oath is not None and u.has('Belligerent Oath B') and not u.once['oathB']:
            return True
        if not self.can_pay(u, 'Belligerent Oath'):
            return False
        if R == 1 or not TUNE['knight_kit']:
            return R == 1
        top = max(es, key=lambda e: (not e.mob, e.kind == 'Legend', e.maxHP))
        return not top.mob and top.HP >= 4 * (u.Edge + 4)

    def roar(self, u, struck):
        """Roar, if roar_when says so. True if they did."""
        w = TUNE['roar_when']
        if not (TUNE['knight_kit'] and w and 'Roar' in u.loadout):
            return False
        cost = 1 if u.has('Roar A') else 2
        if u.F < cost or u.once[('roar', self.turn_id)]:
            return False
        fs = [f for f in self.enemies(u) if band(u, f) <= (1 if u.has('Roar B') else 0) and not f.S('Hatred')]
        big = sum(2 if f.kind in ('elite', 'Legend') else 1 for f in fs)
        if not fs or w == 'spare' and not struck or w in ('two', 'full') and big < 2 or w == 'full' and u.half_hp():
            return False
        u.once[('roar', self.turn_id)] = 1
        u.F -= cost
        self.gain_halo(u)
        use(u, 'Roar')
        self.L(f'    {u.name} roars.')
        for f in fs:
            self.status(f, 'Hatred', 1, src=u)
            f.roared = u if u.has('Roar mastery') else None
        return True

    def headlong(self, f, frm):
        """f moved from frm: a Knight with Headlong who was at Close goes along."""
        for k in self.pcs:
            if TUNE['knight_kit'] and k.alive() and k.has('Headlong') and k.pos == frm and f.pos != frm and k.once['headlong_r'] != self.round \
                    and not (k.S('Immobile') or k.held_by is not None or k.S('Prone') or k.S('Stunned')):
                k.once['headlong_r'] = self.round
                k.pos = f.pos
                use(k, 'Headlong')
                k.hl_boon = f if k.has('Headlong A') else None
                if k.has('Headlong mastery'):
                    self.press(k, f)

    def charge(self, u, t):
        """Bloody Charge, as reworked: the damage first, so being bloodied by it counts."""
        use(u, 'Bloody Charge')
        self.L(f'    {u.name} uses Bloody Charge.')
        self.damage(u, u.T, None)
        for _ in range(2 if u.has('Bloody Charge A') else 1):
            if band(u, t) >= 1:
                self.move_toward(u, t)
        r = self.strike(u, t, edge=u.T, label='Bloody Charge', boons=1 if u.has('Bloody Charge B') and u.bloodied() else 0, declare=self.should_declare(u, t))
        if r and u.has('Bloody Charge mastery') and t.alive():
            self.push(u, t, 1)

    def charge_ok(self, u):
        """Is there HP to spare for it?"""
        return u.HP + u.vig - u.T > max(u.T, u.maxHP / 4)

    def pc_policy(self, u, t, acts):
        """The player's choices, written as a short priority list. Each line is
        a real option on the character's sheet."""
        if t is None:
            return
        struck = False
        pressed = False
        u.held_back = False
        es = self.enemies(u)
        R = self.round
        if TUNE['hair_fine'] == 'old' and u.disc == 'Cutter' and u.halo >= 3:
            u.reach = max(u.reach, 2 if u.T >= 3 else 1)
        # free move toward the target (melee); ranged characters hold back
        u.moved_free = u.moved
        u.sprinted = False
        if TUNE['ground'] and u.oath_of(' B') and u.post is not None:
            self.swear(u, True)
        if not u.moved and band(u, t) > u.reach and not self.waits(u, t):
            self.move_toward(u, t)
            u.moved_free = True
            acts -= self.pay_tax(u)
        if acts > 0 and self.waits(u, t):
            use(u, 'Sworn Ground (waits)')
            come = [f for f in es if f.reach < 1 and band(f, u) <= 2]
            u.ready = max(come, key=lambda f: (-band(u, f), not f.mob, f.maxHP or 0))
            use(u, 'Ready (set)')
            self.L(f'    {u.name} waits on the ground they swore to hold, Ready for {u.ready.name}.')
            if acts > 1:
                u.def_until_turn = max(0, u.def_until_turn) + 2
                use(u, 'Guard Up')
                self.L(f'    {u.name}: Guard Up.')
            return
        # Aim: a ranged character with Flame to spare and a hard shot gives up the move for a boon
        if (self.R.get('basic') and not u.moved_free and u.reach >= 1 and 1 <= band(u, t) <= u.reach and acts >= 2
                and not t.mob and u.F >= self.guard_vs(u, t) + 2 and not self.should_declare(u, t)):
            u.aim = True
            u.moved_free = True
            use(u, 'Aim')
            self.L(f'    {u.name} Aims at {t.name}.')
            acts -= 1
        # Opening moves
        if u.has('Quarry') and (u.quarry is None or (not u.quarry.alive() and (u.has('Two Marks') or new_trail(u)))):
            u.quarry = max(es, key=lambda e: (e.kind == 'Legend', e.kind == 'elite', not e.mob, e.maxHP))
            if u.has("Wasp's Brand"):
                pass
            self.L(f'    {u.name} marks {u.quarry.name} as Quarry.')
            t = u.quarry
        if TUNE['edge_review'] and u.has('Quarry') and not new_trail(u) and u.quarry is not None and not u.quarry.alive() and acts >= 2 \
                and (band(u, t) > u.reach or (not t.mob and u.F + 3 < self.guard_vs(u, t))):
            u.quarry = max(es, key=lambda e: (e.kind == 'Legend', e.kind == 'elite', not e.mob, e.maxHP))
            use(u, 'Quarry (new)')
            self.L(f'    {u.name} spends an action to mark {u.quarry.name} as the new Quarry.')
            acts -= 1
            t = u.quarry
        self.open_wound(u)
        if u.has('Belligerent Oath') and (u.oath is None or TUNE['knight_kit'] and not u.oath.alive()) and 'Belligerent Oath' in u.loadout and acts > 0 \
                and self.oath_ok(u, es, R):
            free = TUNE['knight_kit'] and u.oath is not None and u.has('Belligerent Oath B') and not u.once['oathB']
            if free:
                u.once['oathB'] = 1
                acts += 1
                use(u, 'Belligerent Oath (moved)')
            else:
                self.pay(u, 'Belligerent Oath')
            u.oath = max(es, key=lambda e: (not e.mob, e.kind == 'Legend', e.maxHP))
            self.L(f'    {u.name} swears a Belligerent Oath against {u.oath.name}.')
            use(u, 'Belligerent Oath')
            acts -= 0 if TUNE['knight_free'] else 1
            t = u.oath
        if u.disc == 'The Hunter' and TUNE['beast'] == 'map':
            for f in self.foes:
                if f.snarled is u:
                    f.snarled = None
            self.send_beast(u, t)
            if TUNE['beast_press'] == 'free' and prey(u, t):
                self.beast_press(u, t)
                if not t.alive():
                    t = self.pick_target(u)
                    if t is None:
                        return
        self.free_openers(u, t, es)
        if u.has('Prepared Ground mastery'):  # a free trap once a round: in a foe's way, or beside the Quarry to drive it into
            if not self.lay_trap(u, 1, 'Prepared Ground (free)') and 'Drive the Prey' in u.loadout and prey(u, t) and band(u, t) <= 2 \
                    and not any(tr[0] is u and abs(tr[1] - t.pos) == 1 for tr in self.traps):
                z = next((z for z in (t.pos - 1, t.pos + 1) if abs(z - u.pos) <= 1), None)
                if z is not None:
                    self.lay_trap(u, 1, 'Prepared Ground (free)', at=z)
        # Return to the Scabbard: spend an action for 2 Flame and to make the next Strike a "first Strike" again
        if (self.R['sheathe'] and u.has('Return to the Scabbard') and 'Return to the Scabbard' in u.loadout and acts >= 2
                and t is not None and band(u, t) <= u.reach
                and u.once['rts'] < (2 if u.has('Never Fully Drawn') else 1) and t is not None and not t.mob
                and (u.once['onecut'] and TUNE['one_cut'].startswith('fight') or u.once['bar'] or u.once['afsb'] or u.once['draw'])
                and u.F + 2 >= self.guard_vs(u, t)
                and t.HP > u.F + u.Edge):
            u.once['rts'] += 1
            acts -= 1
            self.add_flame(u, 2)
            for k in ('onecut', 'bar', 'afsb', 'draw'):  # and Draw and Cut is ready again
                u.once[k] = 0
            u.first_strike_done = False
            self.L(f'    {u.name} sheathes the blade: Return to the Scabbard.')
            use(u, 'Return to the Scabbard')
        easy = t is not None and not t.mob and u.F >= self.guard_vs(u, t) and t.HP <= u.F + u.Edge - t.armor()
        crewless = TUNE['iron_review'] and u.disc == 'The Boss' and not ultimate(u) and not self.lackeys(u)
        if u.halo >= self.R['signature_halo'] and u.sig_low is None and acts > 0 and not crewless and not easy and not self.nukes_left(u):  # save it if a plain Strike finishes the job
            if self.signature(u):
                acts -= 1
                struck = u.disc != 'The Hunter' or TUNE['hunter_sig'] != 'nowhere'
                if u.vanished:
                    return  # gone until the start of the next turn
                es = self.enemies(u)
                if not es:
                    return
                t = self.pick_target(u)
        guard = lambda x: self.guard_vs(u, x)
        far = bool(self.R.get('foe_range'))
        while acts > 0 or self.haste(u):
            if far:
                if not u.alive():
                    return  # it fell to a clash or an interrupt
                self.run_off()
                due = self.pay_tax(u)  # a Withdraw made as part of an ability
                if due:
                    acts = max(0, acts - due)
                    continue
                if t.alive() and band(u, t) > max(u.reach, 0) and not (u.moved_free and u.sprinted):
                    t = self.pick_target(u) or t
            if acts <= 0:  # Haste: one more action, which can be a second Strike or, if that's too dear, a second Press
                acts = 1
                struck = pressed = False
                if self.enemies(u):
                    t = t if t.alive() else self.pick_target(u)
                    pressed = u.F >= self.guard_vs(u, t)
            es = self.enemies(u)
            if not es:
                return
            if not t.alive():
                t = self.pick_target(u)
            if u.disc == 'The Hunter' and TUNE['trap_when'] != 'spare' and not u.once[('trapped', self.turn_id)] \
                    and (band(u, t) > max(u.reach, 0) or TUNE['trap_when'] == 'first' and R == 1 or TUNE['trap_when'] in ('turn', 'drive')) and self.set_trap(u, t):
                u.once[('trapped', self.turn_id)] = 1
                acts -= 0 if TUNE['trap_cost'] == 'free' else 1
                continue
            if u.disc == 'The Boss':
                self.boss_free(u, t, struck)
            if TUNE['lies_free'] and 'Double' in u.loadout and getattr(u, 'doubles', 0) == 0 and u.once['double_t'] != self.turn_id \
                    and u.F >= 1 and (struck or u.F - 1 >= guard(t)):
                u.once['double_t'] = self.turn_id
                u.F -= 1
                self.gain_halo(u)
                u.doubles = 2 if u.has('Double A') and TUNE['double_a'] == 'two' else 1
                use(u, 'Double (summon)')
                self.L(f'    {u.name} summons an illusory double.')
            if TUNE['wash'] == 'free' and 'Vigor Wash' in u.loadout:
                self.vigor_wash(u)
            if TUNE['wine'] == 'free' and 'Raining Wine' in u.loadout:
                self.raining_wine(u)
            if TUNE['sanctuary'] == 'free' and 'Sanctuary' in u.loadout:
                self.sanctify(u)
            if TUNE['blessing'] == 'free' and 'Blessing' in u.loadout:
                self.bless(u)
            # movement
            if band(u, t) > max(u.reach, 0) and u.disc == 'Shadeside Knife' and TUNE['knife'] == 'drop' \
                    and u.once[('shadestep', self.turn_id)] == 0 and (u.T >= 2 and TUNE['knife'] == 'drop' or u.S('Concealed')):
                u.once[('shadestep', self.turn_id)] = 1  # Shade-Step: a free teleport
                for _ in range(2 if u.T >= 2 and TUNE['knife'] == 'drop' else 1):
                    if band(u, t) > max(u.reach, 0):
                        u.pos += 1 if t.pos > u.pos else -1
                        u.moved_n += 1
                use(u, 'Shade-Step')
                self.L(f'    {u.name} steps through the shadows (Shade-Step).')
                continue
            if self.beast_turn(u, t, acts, struck):
                acts -= 1
                if not u.alive():
                    return  # it lost a clash
                continue
            if TUNE['beast_press'] == 'action' and u.pet is not None and prey(u, t) and not u.once[('beastp', self.turn_id)] and (pressed or band(u, t) > max(u.reach, 0)) and (struck or acts > 1 or u.F < guard(t)):
                u.once[('beastp', self.turn_id)] = 1
                self.beast_press(u, t)
                acts -= 1
                continue
            if (band(u, t) == max(u.reach, 0) + 1 and 'Lunge' in u.loadout and not struck and not (far and acts < 2 and self.held(u))
                    and (u.F >= guard(t) or t.S('Exposed') or t.mob) and u.F >= 1):
                if TUNE['lunge'] == 'sprint':
                    if u.S('Immobile') or u.held_by is not None:
                        break
                    self.lunge(u, t)
                else:
                    use(u, 'Lunge')
                    self.L(f'    {u.name} lunges.')
                    self.strike(u, t, label='Lunge', edge=1 if u.has('Lunge A') else 0, declare=self.should_declare(u, t))
                    u.pos = t.pos
                struck = True
                acts -= 1
                continue
            if band(u, t) > max(u.reach, 0) and not u.S('Immobile'):
                cap = u.T + 2 if TUNE['iron_review'] and not u.bloodied() else 99  # the most Bloody Charge can wager
                if TUNE['knight_kit'] and 'Bloody Charge' in u.loadout and guard(t) <= u.F and u.F >= 1 and not struck and not (far and acts < 2 and self.held(u)) \
                        and band(u, t) <= (2 if u.has('Bloody Charge A') else 1) and self.charge_ok(u):
                    struck = True
                    acts -= 1
                    self.charge(u, t)
                    continue
                if not TUNE['knight_kit'] and TUNE['charge'] == 'blood' and 'Bloody Charge' in u.loadout and guard(t) <= u.F and u.F >= 1 \
                        and not struck and (band(u, t) == 1 or band(u, t) <= 0 and (pressed or acts < 2)) and u.HP + u.vig - u.T > max(u.T, u.maxHP / 4):
                    use(u, 'Bloody Charge')
                    self.L(f'    {u.name} uses Bloody Charge.')
                    self.damage(u, u.T, None)
                    if band(u, t) == 1:
                        self.move_toward(u, t)
                    struck = True
                    acts -= 1
                    self.strike(u, t, edge=u.T, label='Bloody Charge', boons=1 if u.bloodied() else 0, declare=self.should_declare(u, t))
                    continue
                if TUNE['charge'] == 'rush' and not pressed and u.has('Bloody Charge') and 'Bloody Charge' in u.loadout and guard(t) <= min(u.F, cap) \
                        and not struck and band(u, t) == 1 and (acts < 2 or u.F <= cap):
                    self.move_toward(u, t)
                    use(u, 'Bloody Charge')
                    self.L(f'    {u.name} uses Bloody Charge.')
                    self.press(u, t, boons=1)
                    u.def_until_turn -= 2  # Overextended
                    u.press_target = t
                    pressed = struck = True
                    if t.alive():
                        self.strike(u, t, wager=min(u.F, cap), edge=2 if u.bloodied() and TUNE['knight'] == 'flame' else 1, label='Bloody Charge',
                                    boons=1 if u.bloodied() and TUNE['knight'] == 'bloodied' else 0,
                                    declare=self.should_declare(u, t) and u.F <= cap)
                    acts -= 1 + self.pay_tax(u)
                    continue
                if u.has('Blink Strike') and not struck and (u.F >= guard(t) or t.S('Exposed')):
                    pass  # handled below, teleports
                elif u.disc == 'White Hand' and not u.no_tree or u.disc == 'Word-Smith':
                    pass
                else:
                    if (self.R.get('basic') and not pressed and u.moved_free and band(u, t) - max(u.reach, 0) >= 2
                            and not u.S('Immobile') and getattr(u, 'sprinted', False)):
                        u.ready = t  # still too far after a Sprint: Ready for it instead of running on
                        pressed = True
                        use(u, 'Ready (set)')
                        self.L(f'    {u.name} Readies against {t.name}.')
                        acts -= 1
                        continue
                    self.move_toward(u, t)
                    if u.disc == 'Juggernaut' and not pressed:  # Unstoppable: the Rush covers two bands (before: three from rung 2)
                        for _ in range(2 if u.T >= 2 and TUNE['jugg_rungs'] else 1):
                            if not at_close(u, t):
                                self.move_toward(u, t)
                    if at_close(u, t) and not pressed:
                        self.L(f'    {u.name} Rushes {t.name}.')
                        if self.R.get('rush'):
                            self.press(u, t, boons=1)
                            u.def_until_turn -= 2  # Overextended
                        else:
                            self.press(u, t)
                        u.press_target = t
                        pressed = True
                        if u.disc == 'Juggernaut':
                            self.gather_way(u)
                            if TUNE['jugg_heroics_rush']:
                                self.stampede(u, 'Rush')
                            if TUNE['trample'] in ('rush', 'push') and u.has('Trample'):
                                use(u, 'Trample')
                                if u.has('Trample B'):
                                    u.def_until_turn += 2
                                for o in [x for x in self.enemies(u) if at_close(x, u) and x is not t]:
                                    if TUNE['trample'] == 'push':
                                        self.damage(o, u.T if u.has('Trample mastery') else 0, u, area=True)
                                    else:
                                        self.damage(o, (u.T + 1) // 2 * (2 if u.has('Trample mastery') else 1), u, area=True)
                                    if u.has('Trample A'):
                                        self.status(o, 'Prone')
                            self.unstoppable(u, t)
                    else:
                        self.L(f'    {u.name} Sprints.')
                        u.sprinted = True
                    acts -= 1 + self.pay_tax(u)
                    continue
            # rescue
            downed = [p for p in self.pcs if p.down and p.HP <= 0 and not getattr(p, 'rescued', False)]
            if TUNE['rescue'] == 'any':
                downed = [p for p in downed if band(u, p) <= 1]
            if downed and u.F >= 3 and (TUNE['rescue'] == 'any' or u.path == 'Breath' or u.disc == 'Wall of Throne'):
                p = downed[0]
                p.down = False
                p.rescued = True
                p.HP = max(1, p.maxHP // 4)
                cost = 2 if u.has('Rekindle') and TUNE['halo'] == 'ally' else 3
                u.F -= cost
                p.pos = u.pos
                use(u, 'Rescue')
                self.L(f'    {u.name} spends {cost} Flame to bring {p.name} back ({p.HP} HP).')
                acts -= 1
                continue
            # support actives
            if self.support(u, t, acts, struck, pressed):
                acts -= 1
                if getattr(u, 'support_struck', False):
                    u.support_struck = False
                    struck = True
                continue
            g = guard(t)
            exposed = t.S('Exposed') or t.exposed_to is u or (u.has('Unseen Blade') and not u.first_strike_done) \
                or (u.has('Clan Initiate') and u.S('Concealed') and not u.once['ci'])
            if self.roar(u, struck):
                acts -= 0 if TUNE['knight_free'] else 1
                continue
            # one strike only
            can_strike = not struck and (u.F >= g or (exposed and u.F >= 1) or (pressed and u.F >= 2 and self.humble(u, t)))
            want_strike = can_strike and (pressed or exposed or u.F >= g + 2 or t.mob or acts == 1)
            if u.disc == 'The Hunter' and self.traps and self.drive(u, t, struck):
                struck = True
                acts -= 1
                continue
            if want_strike and self.quiet(u, t) and not t.S('Exposed') and self.quiet_ready(u, t):
                want_strike = False
                if self.gambit(u, t, 99, pressed) if pressed else False:
                    struck = True
                    acts -= 1
                    continue
            # a hidden Knife with the Flame for it stabs first and Presses after: a Press would end Concealed
            stab = can_strike and TUNE['stab_first'] and u.S('Concealed') and 'Backstab' in u.loadout and u.F >= g
            want_strike = want_strike or stab
            if want_strike and not (stab and u.has('Backstab A') and TUNE['backstab'] == 'noint') and self.clash_risk(u, t, u.F):
                want_strike = False if not pressed else want_strike
            if want_strike and pressed and self.draw_ready(u) and acts >= 1:
                want_strike = False  # Draw and Cut below: one more Press before the same Strike
            if want_strike:
                self.do_strike(u, t, acts)
                struck = True
                acts -= 1
                continue
            # techniques in place of a Strike when Flame falls short of Guard
            if not struck and self.gambit(u, t, g, pressed):
                struck = True
                acts -= 1
                continue
            if not pressed and TUNE['feint'] == 'press' and self.should_feint(u, t, struck, acts):
                self.feint(u, t)
                pressed = True
                acts -= 1
                continue
            if not pressed and TUNE['beast_first'] and u.has('Snarl') and prey(u, t) and not u.once[('beastp', self.turn_id)]:
                u.once[('beastp', self.turn_id)] = 1
                self.beast_press(u, t)
                acts -= 1
                continue
            if not pressed:
                self.do_press(u, t)
                if TUNE['art_press'] and u.path == 'Art':
                    self.art_press(u, t, struck)
                pressed = True
                u.press_target = t
                acts -= 1
                continue
            # Draw and Cut: a second Press and the Strike in one action, then the blade is out
            if not struck and self.draw_ready(u) and t.alive():
                u.once['draw'] = 1
                use(u, 'Draw and Cut')
                self.L(f'    {u.name}: Draw and Cut.')
                self.press(u, t)
                g = guard(t)
                if t.alive() and (u.F >= g or t.S('Exposed')):
                    self.do_strike(u, t, acts)
                struck = True
                if TUNE['draw_mastery'] == 'twice' and u.has('Draw and Cut mastery') and u.once['draw_free'] < 2:
                    u.once['draw_free'] += 1
                else:
                    acts -= 1
                continue
            # second action left after a press without enough Flame
            if u.path == 'Breath' and self.kindle(u):
                acts -= 1
                continue
            if not struck and (u.F >= g or exposed) and u.F >= 1:
                self.do_strike(u, t, acts)
                struck = True
                acts -= 1
                continue
            # a spare action puts the blade away, and Draw and Cut is ready again
            if u.once['draw'] and 'Draw and Cut' in u.loadout:
                u.once['draw'] = 0
                use(u, 'Sheathe')
                self.L(f'    {u.name} sheathes the blade.')
                acts -= 1
                continue
            # a spare action sets a trap in the way of a foe that has to walk
            if TUNE['trap_cost'] != 'free' and self.set_trap(u):
                acts -= 1
                continue
            # an action with nothing better to do: Guard Up if a foe can reach you, else Gather
            if self.R.get('basic') and not getattr(u, 'held_back', False):
                u.held_back = True
                nxt = u.F + fpt(u.T)
                near = any(band(e, u) <= max(e.reach, 0) + 1 for e in es)
                if near and not (not struck and nxt < g <= nxt + 1):
                    u.def_until_turn = max(0, u.def_until_turn) + 2
                    use(u, 'Guard Up')
                    self.L(f'    {u.name}: Guard Up.')
                else:
                    self.add_flame(u, 1)
                    use(u, 'Gather')
                    self.L(f'    {u.name} gathers Flame ({u.F}).')
                acts -= 1
                continue
            break

    def under(self, u):
        """How far below Guard Through the Guard strikes."""
        return 3 if u.has('Guard Means Nothing') else 2

    def draw_ready(self, u):
        """Draw and Cut works once, then again each time the blade is sheathed."""
        return u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and (not u.once['draw'] or TUNE['draw_mastery'] == 'sheathe' and u.has('Draw and Cut mastery'))

    def clash_risk(self, u, t, wager, check_only=False):
        """Would the target win a clash against this Strike?"""
        if self.lies(u, t) and getattr(t, 'path', None) != 'Art' or TUNE['cant_parry'] and self.strikes_with_art(u):
            return False
        if not self.R['clash'] or t.mob or not self.interrupt_free(t) or t.clash_round == self.round:
            return False
        if self.R.get('clash_rule', 'margin') == 'margin':
            return t.F >= self.clash_bid(u, t, wager)
        return t.F >= self.guard_vs(t, u) and t.F + self.ct(t) >= wager + self.ct(u)

    def strikes_with_art(self, u):
        """Is this hero's next Strike sorcery? (do_strike casts whenever it can)"""
        return u.side == 'pc' and getattr(u, 'path', None) == 'Art' and not u.S('Sealed') and (
            u.disc == 'Word-Smith' or u.disc == 'Red Hand' and (u.has('Stone Fist') or not u.no_tree)
            or any(c in u.loadout and u.has(c) for c in ('Rising Spike', 'Mind Spike', 'Space Cut', 'Distance Cut', 'Blink Strike', 'Blade of the Self')))

    def should_declare(self, u, t, boons=0, bonus=0):
        if t.mob or u.S('Pacified') or getattr(u, 'bare', False) or getattr(u, 'no_declare', False):
            return False
        if 'Try Again' in u.race and TUNE['again'] in ('old', 'always'):
            return True
        need = t.defense(u) - u.hit - bonus - (u.will if (u.will and u.has('Voice of Command')) else 0)
        p = max(0, min(1, (21 - need) / 20)) + 0.08 * (self.scale(u, t) + boons)
        return p >= 0.7

    def do_press(self, u, t):
        if band(u, t) > max(u.reach, 0) and u.reach == 0:
            self.move_toward(u, t)
        if u.has('Hundred Fists') and 'Hundred Fists' in u.loadout and at_close(u, t):
            use(u, 'Hundred Fists')
            self.L(f'    {u.name}: Hundred Fists.')
            if TUNE['breath_review']:  # no more than two on the same foe: the third goes to another at Close
                near = [e for e in self.enemies(u) if e is not t and at_close(u, e)]
                for x in [t, t] + near[:1]:
                    if x.alive():
                        self.press(u, x, bonus=TUNE['fists_bonus'])
                return
            for _ in range(3):
                if t.alive():
                    self.press(u, t, bonus=TUNE['fists_bonus'])
            return
        if u.has('Bottle to the Head') and 'Bottle to the Head' in u.loadout and not t.S('Dazed') and not t.mob \
                and not (TUNE['bottle_daze'] == 'once' and u.once[('bottle', id(t))]):
            use(u, 'Bottle to the Head')
            if self.press(u, t, label='Bottle to the Head'):
                stun = u.has('Bottle mastery') and not (TUNE['breath_review'] and u.once[('bottle', id(t))])
                u.once[('bottle', id(t))] = 1
                self.status(t, 'Stunned' if stun else 'Dazed')
            return
        far = 2 if u.has('Collide A') else 1
        if TUNE['collide'] == 'press' and 'Collide' in u.loadout and at_close(u, t) and not t.mob and self.collision_behind(u, t, far):
            use(u, 'Collide')
            if self.press(u, t, label='Collide') and u.has('Collide B'):
                t.press += 1
            if t.alive():
                self.push(u, t, far, label='Collide')
                if t.alive() and u.has('Collide mastery'):
                    self.daze_each(u, t, 'collide', 'collide_daze')
                if TUNE['hide'] == 'move':
                    u.moved_n += abs(t.pos - u.pos)  # it goes along, so it has moved
                u.pos = t.pos
            return
        if TUNE['get_him'] == 'press' and 'Get Him!' in u.loadout and u.F >= 1 and not t.mob and self.crew_reaches(u, t):
            u.F -= 1
            self.press(u, t)
            self.get_him(u, t)
            return
        if u.has("Knight's Fury") and "Knight's Fury" in u.loadout and u.F >= int(TUNE['fury_cost']):
            if int(TUNE['fury_cost']):
                u.F -= int(TUNE['fury_cost'])
                self.gain_halo(u)
            use(u, "Knight's Fury")
            if not TUNE['knight_kit']:
                self.press(u, t)
                if t.alive():
                    self.press(u, t, bonus=1)
                return
            n = 3 if u.has("Knight's Fury mastery") and u.bloodied() else 2
            for i in range(n):
                x = t
                if not x.alive():
                    if not u.has("Knight's Fury A"):
                        break
                    x = next((e for e in self.enemies(u) if at_close(u, e)), None)
                    if x is None:
                        break
                if self.press(u, x) and i == 1 and u.has("Knight's Fury B") and not x.mob:
                    x.press += 1
            return
        if TUNE['wall_kit'] and TUNE['shield'] == 'press' and 'Shield Wall' in u.loadout and self.can_pay(u, 'Shield Wall') and (TUNE['wall'] == 'self' or sum(at_close(p, u) for p in self.allies(u)) >= 2) and not self.wall_lasts(u):
            self.pay(u, 'Shield Wall')
            self.raise_wall(u, t)
        if u.has('Pack') and 'Pack' in u.loadout and u.quarry is t and (TUNE['school'] or any(p is not u and p.alive() and band(p, t) <= p.reach for p in self.allies(u))):
            use(u, 'Pack')
            self.L(f'    {u.name} and an ally close on {t.name}: Pack.')
            self.press(u, t)
            if t.alive():
                self.press(u, t, label='Pack')
            return
        if 'Many Knives' in u.loadout:
            other = [e for e in self.enemies(u) if e is not t and band(u, e) <= 1]
            use(u, 'Many Knives')
            self.press(u, t, label='Many Knives')
            if other:
                self.press(u, other[0], label='Many Knives')
            return
        if TUNE['litany'] == 'press' and 'Litany' in u.loadout:
            use(u, 'Litany')
            self.press(u, t, label='Litany')
            for p in self.pcs:
                if TUNE['atru'] == 'self':
                    if p is u or u.has('Litany B') and p.alive() and band(p, u) <= 1:
                        p.def_until_turn += 2 if u.has('Litany A') and p is u else 1
                elif p.alive() and p is not u and band(p, u) <= (2 if u.has('Litany B') else 1):
                    p.def_until_turn += 2 if u.has('Litany A') else 1
            return
        if 'Lesson by Pain' in u.loadout and (getattr(u, 'students', None) or TUNE['master'] == 'self'):
            use(u, 'Lesson by Pain')
            self.press(u, t, label='Lesson by Pain')
            return
        if u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and not u.struck_this_turn():
            pass
        self.press(u, t)

    def do_strike(self, u, t, acts):
        if self.R['declare'] == 'allin':
            # the only call is how much to wager: all in (Declared) when the hit looks likely,
            # otherwise hold one Flame back
            u.hold_pref = not self.should_declare(u, t)
        try:
            u.will_used = False
            out = self._do_strike(u, t, acts)
            if u.will_used:
                u.will, u.will_used = 1, False
            return out
        finally:
            u.hold_pref = None

    def send_beast(self, u, t):
        """The beast runs a band, toward the foe its Hunter is after."""
        u.pet = u.pos if u.pet is None else u.pet
        n = int(TUNE['beast_move'])
        u.pet += max(-n, min(n, t.pos - u.pet))

    def beast_press(self, u, t):
        """Beast Press: a Press from where the beast stands."""
        use(u, 'Beast Press')
        was, u.pos, u.pet_now = u.pos, u.pet, True
        fs = [t] + ([e for e in self.enemies(u) if e is not t and prey(u, e)][:1] if u.has('Snarl mastery') else [])
        try:
            for f in fs:
                if self.press(u, f, label='Beast Press') and u.has('Snarl') and f.alive():
                    use(u, 'Snarl')
                    f.first_curse = True
                    f.press += 1 if u.has('Snarl A') else 0
                    f.snarled = u if u.has('Snarl B') else None
        finally:
            u.pos, u.pet_now = was, False

    def beast_turn(self, u, t, acts, struck):
        """Whether the beast Strikes now, for an action, once a turn."""
        if u.pet is None or not prey(u, t) or u.once[('beast', self.turn_id)] or not TUNE['beast_when']:
            return False
        g = 1 if t.mob or t.S('Exposed') else max(1, self.guard_vs(u, t))
        cap = min(u.F, u.T + int(TUNE['beast_cap']))
        far = band(u, t) > max(u.reach, 0)
        far = far or TUNE['beast_when'] == 'whole' and struck
        if TUNE['beast_when'] == 'whole' and u.F > cap:
            return False
        if cap < g or not (far or TUNE['beast_when'] == 'first' or TUNE['beast_when'] == 'rich' and (struck or acts > 1 and u.F - cap >= g)):
            return False
        u.once[('beast', self.turn_id)] = 1
        self.beast_strike(u, t)
        return True

    def beast_strike(self, u, t):
        """Beast Strike: the Hunter's numbers and Flame, from where the beast stands."""
        use(u, 'Beast Strike')
        was, u.pos, u.pet_now = u.pos, u.pet, True
        try:
            r = self.strike(u, t, wager=min(u.F, u.T + int(TUNE['beast_cap'])), label='Beast Strike')
        finally:
            u.pos, u.pet_now = was, False
        if not t.alive() and u.has('Go for the Throat B') and self.enemies(u):
            self.send_beast(u, min(self.enemies(u), key=lambda e: abs(e.pos - u.pet)))
        return r

    def disarm(self, f):
        """Disarmed (combat.md): -2 damage and only Close until the foe spends an action, the first of its next turn."""
        if f.S('Disarmed') or not f.alive() or not armed(f):
            return
        f.st['Disarmed'] = 99
        f.arm_reach, f.reach = f.reach, 0
        f.Edge -= 2
        self.L(f'      {f.name} is Disarmed.')

    def rearm(self, f):
        if f.st.pop('Disarmed', None):
            f.reach = f.arm_reach
            f.Edge += 2

    def bind(self, u, t):
        """Bind the Blade, mastered: when the Flame left still beats Guard, bind first and Strike in the same action."""
        cost = 1 if u.has('Bind the Blade B') else 2
        if not (u.has('Bind the Blade mastery') and 'Bind the Blade' in u.loadout) or t.S('Weakened') or t.mob \
                or band(u, t) > max(u.reach, 0) or u.F - cost < max(1, self.guard_vs(u, t)) or t.HP <= u.F + u.Edge:
            return False
        u.F -= cost
        self.gain_halo(u)
        use(u, 'Bind the Blade (and Strike)')
        r, _ = self.attack_roll(u, t, 0, False)
        if r + u.hit < t.defense(u):
            u.F = max(0, u.F - 1)
            return True
        self.status(t, 'Weakened', 1, src=u)
        if u.has('Bind the Blade A'):
            self.disarm(t)
        self.strike(u, t, label='Bind the Blade')
        return True

    def lunge(self, u, t):
        """Lunge: Sprint and Strike as one action. With its mastery, again for as long as each Strike drops its foe."""
        n = 0
        while True:
            far = band(u, t) > 0
            if band(u, t) > max(u.reach, 0) and not self.move_toward(u, t):
                break
            if band(u, t) > max(u.reach, 0):
                break
            use(u, 'Lunge')
            self.L(f'    {u.name} lunges.')
            more = [e for e in self.enemies(u) if e is not t and band(t, e) <= max(u.reach, 0) + 1] if u.has('Lunge mastery') else []
            w = u.F
            if more and not t.mob:  # just enough to drop it, to have Flame for the next one
                need = t.HP + t.vig + t.armor() - u.Edge - (1 if u.has('Lunge A') else 0)
                for k in range(max(1, self.guard_vs(u, t)), u.F):
                    if 3.5 * (k // 3) + k % 3 >= need:
                        w = k
                        break
            self.strike(u, t, wager=w, label='Lunge', edge=1 if u.has('Lunge A') else 0,
                        boons=1 if u.has('Lunge B') and far else 0, declare=w == u.F and self.should_declare(u, t))
            n += 1
            if t.alive() or not more or not u.alive():
                break
            nxt = [e for e in self.enemies(u) if band(u, e) <= max(u.reach, 0) + 1 and u.F >= max(1, 0 if e.S('Exposed') else self.guard_vs(u, e))]
            if not nxt:
                break
            t = min(nxt, key=lambda e: (e.mob, e.HP))
            use(u, 'Lunge (again)')
        STATS[u.name][f'lunge chain {n}'] += 1

    def paid_in_blood(self, u, t, g):
        """The Knight's Signature, in place of a Strike: once they're at half HP, as it ends their Battle Trance, and
        not on a mob or a foe that a plain Strike drops. True if it was used."""
        lost = min(u.maxHP - u.HP, int(TUNE['paid_base']) + int(TUNE['paid_cap']) * u.T)
        hurt = u.half_hp() if TUNE['paid_when'] == 'half' else lost >= u.T
        plain = u.F + u.Edge + (u.T if u.bloodied() else 0) - t.armor()
        if u.disc != 'Belligerent Knight' or TUNE['knight_sig'] != 'paid' or not u.cur_turn or u.halo < self.R['signature_halo'] or u.sig_low is not None \
                or self.nukes_left(u) or t.mob or not hurt or t.HP <= plain or not at_close(u, t) or u.F < max(1, 0 if t.S('Exposed') else g):
            return False
        self.metrics['sig_used'][u.disc] += 1
        use(u, 'Signature')
        self.L(f'    ** {u.name} burns golden: Paid in Blood! **')
        u.sig_low = 5 if u.halo >= 10 else 0
        if self.strike(u, t, wager=u.F, label='Paid in Blood', edge=lost) and TUNE['paid_bleed'] and t.alive():
            self.status(t, 'Bleeding', 99, src=u)
        drop_halo(u)
        return True

    def _do_strike(self, u, t, acts):
        R = self.round
        g = self.guard_vs(u, t)
        if self.paid_in_blood(u, t, g):
            return
        if TUNE['knight_kit'] and 'Bloody Charge' in u.loadout and not t.mob and u.F >= max(1, g) and self.charge_ok(u) \
                and not (t.HP <= u.F + u.Edge - t.armor()) and not (u.has('Sever Rock') and 'Sever Rock' in u.loadout and t.armor() > u.T):
            return self.charge(u, t)
        ex = t.S('Exposed') or t.exposed_to is u
        dec = self.should_declare(u, t) and self.R['declare'] != 'allin'
        plain = not any(x in u.loadout for x in ('Judgment', 'Twin Soul Form', 'Flame Lance', 'Sever Rock', 'Cleave Bone', 'Black Lotus', 'Through the Guard'))
        if TUNE['lunge_when'] == 'now':  # only the tree's Strikes that are ready against this foe come before a Lunge
            guard_break = 'Through the Guard' in u.loadout and u.F >= max(1, g - self.under(u)) and not t.mob and not u.once['ttg', id(t)] and not ex
            lotus = 'Black Lotus' in u.loadout and t.S('Poisoned') and not t.mob
            plain = not guard_break and not lotus and not any(x in u.loadout for x in ('Judgment', 'Twin Soul Form', 'Flame Lance', 'Sever Rock', 'Cleave Bone'))
        if self.bind(u, t):
            return
        if TUNE['lunge'] == 'sprint' and 'Lunge' in u.loadout and plain:
            return self.lunge(u, t)
        # Flame Lance, once the Halo is worth more than their own damage bonus
        if u.has('Flame Lance') and 'Flame Lance' in u.loadout and u.halo > u.Edge:
            use(u, 'Flame Lance')
            self.strike(u, t, label='Flame Lance', edge=u.halo - u.Edge, declare=dec)
            return
        # Signature-strength techniques once a fight
        if u.has('What They Would Wreak') and self.lit(u) and not u.once['wtww'] and t.kind in ('Legend', 'elite') and u.F >= g:
            u.once['wtww'] = 1
            use(u, 'What They Would Wreak (capstone)')
            self.L(f'    {u.name} unleashes What They Would Wreak Upon Flesh.')
            r = self.strike(u, t, declare=dec, double=True)
            if r and t.alive():
                self.status(t, 'Stunned')
            return
        if u.has('Ten Thousand Places') and 'Ten Thousand Places' in u.loadout and self.lit(u) and not u.once['ttp'] and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2 and u.F >= g:
            u.once['ttp'] = 1
            use(u, 'Ten Thousand Places')
            r = self.strike(u, t, declare=dec, label='Ten Thousand Places')
            if r:
                for o in self.burst(u, t)[1:]:
                    self.damage(o, max(1, r // 2), u, area=True)
            return
        if u.has('Judgment') and t.guilty and 'Judgment' in u.loadout:
            use(u, 'Judgment')
            self.strike(u, t, label='Judgment', ignore_armor=not TUNE['lone_wall'], edge=(u.T + 1) // 2 if TUNE['judgment'] == 'half' else u.T if TUNE['judgment'] == 'tier' or u.has('Judgment A') or not TUNE['wall_kit'] else 0,
                        boons=int(TUNE['judgment'] in ('tier', 'half') and u.has('Judgment A')), declare=dec)
            return
        if u.has('Twin Soul Form') and 'Twin Soul Form' in u.loadout:
            use(u, 'Twin Soul Form')
            self.strike(u, t, label='Twin Soul Form', twin=True, declare=dec)
            return
        if u.has('Royalty Has No Steps') and self.lit(u) and not u.once['rhns'] and u.F >= 6:
            u.once['rhns'] = 1
            use(u, 'Royalty Has No Steps (capstone)')
            self.L(f'    {u.name}: Royalty Has No Steps. The cut keeps going.')
            w = u.F
            self.strike(u, t, wager=w, declare=False)
            u.F = max(u.F, w)
            u.extra_turn = True
            return
        if u.has('The Beetle Cuts the Lion') and self.lit(u) and not u.once['beetle'] and t.kind in ('Legend', 'elite') and u.F >= 3:
            u.once['beetle'] = 1
            use(u, 'The Beetle Cuts the Lion')
            self.strike(u, t, label='The Beetle Cuts the Lion', exposed=True, declare=dec)
            return
        if u.has('Through the Guard') and 'Through the Guard' in u.loadout and u.F >= max(1, g - self.under(u)) and not t.mob and not u.once['ttg', id(t)] and not ex:
            u.once['ttg', id(t)] += 1  # once against each foe
            use(u, 'Through the Guard')
            self.L(f'    {u.name}: Through the Guard.')
            self.strike(u, t, declare=dec, ignore_guard=True, edge=2)  # +2 damage
            return
        if u.has('Black Lotus') and 'Black Lotus' in u.loadout and t.S('Poisoned') and not t.mob:
            use(u, 'Black Lotus')
            self.strike(u, t, label='Black Lotus', double=True, declare=dec, ignore_guard=t.S('Stunned'))
            return
        if u.has('Sever Rock') and 'Sever Rock' in u.loadout and t.armor() >= 2:
            use(u, 'Sever Rock')
            self.strike(u, t, label='Sever Rock', ignore_armor=True, declare=dec)
            return
        if u.has('Cleave Bone') and 'Cleave Bone' in u.loadout and not t.S('Weakened') and not t.mob \
                and (TUNE['tree_statuses'] != 'once' or u.F - 2 >= self.guard_vs(u, t)):
            use(u, 'Cleave Bone')
            if TUNE['tree_statuses'] == 'once':
                u.F -= 2
            if self.strike(u, t, label='Cleave Bone', declare=dec):
                self.status(t, 'Weakened')
            return
        if u.has('Terrible Sight') and self.lit(u) and not u.once['ts'] and 'Terrible Sight' in u.loadout and (t.mob or t.HP <= u.F + u.Edge + 4):
            u.once['ts'] = 1
            use(u, 'Terrible Sight')
            r = self.strike(u, t, label='Terrible Sight', declare=dec)
            if r and not t.alive():
                nxt = [e for e in self.enemies(u) if band(u, e) <= max(u.reach, 1)]
                if nxt:
                    self.add_flame(u, 0)
                    self.strike(u, nxt[0], wager=u.F, label='Terrible Sight (again)')
            return
        wc = int(TUNE['wreck_cost'])
        if 'Wrecking Ball' in u.loadout and u.F >= wc + (self.guard_vs(u, t) if wc else 0):
            close = [e for e in self.enemies(u) if at_close(e, u) and (u.F >= self.guard_vs(u, e) or e.mob)]
            if len(close) >= 2 and t in close:
                use(u, 'Wrecking Ball')
                u.F -= wc
                w = u.F if TUNE['wreck_dmg'] == 'half' else min(u.F, max(1, *(self.guard_vs(u, e) for e in close)))
                hit = []
                for i, o in enumerate(close):
                    done = self.strike(u, o, wager=w, label='Wrecking Ball', single=False, area=True, split=2,
                                       edge=u.T if (i == 0 and u.has('Wrecking Ball B')) else 0)
                    if done is not None and done != 'illegal':  # 0 damage is still a hit
                        hit.append(o)
                for o in hit if TUNE['wreck_push'] else []:
                    if o.alive() and not o.S('Immobile'):
                        self.push(u, o, 2 if u.has('Wrecking Ball A') else 1, label='Wrecking Ball')
                u.F -= w
                return
        if TUNE['smokeless'] in ('any', 'bomb') and TUNE['smokeless_use'] == 'strike' and ('Backstab' in u.loadout or u.has('Mark the Throat')):
            self.smokeless(u)
        if 'Backstab' in u.loadout and (u.S('Concealed') or (TUNE['knife_blind'] and t.S('Blinded'))):
            use(u, 'Backstab')
            self.strike(u, t, label='Backstab', edge=u.T * (2 if u.has('Backstab mastery') else 1),
                        ignore_armor=u.has('Backstab A') and TUNE['backstab'] == 'armor', no_clash=u.has('Backstab A') and TUNE['backstab'] == 'noint',
                        declare=dec)
            if TUNE['backstab'] == 'stay' and not t.alive() and u.alive():
                u.st['Concealed'] = 99
            return
        if u.disc == 'Red Hand' and not u.S('Sealed') and (u.has('Stone Fist') or not u.no_tree):
            if u.has('Stone Fist mastery') and len([e for e in self.enemies(u) if at_close(e, t)]) >= int(TUNE['fist_burst']):
                use(u, 'Stone Fist (Burst)')
                w = u.F
                for o in self.burst(u, t):
                    if w >= self.guard_vs(u, o) or o.mob:
                        self.strike(u, o, wager=w, label='Stone Fist', art=True, single=False, area=True,
                                    split=1 if o is t and TUNE['fist_mastery'] == 'main' or o.mob and TUNE['area_mobs'] == 'full' else 2)
                u.F -= w
                u.will = 1
                return
            if 'Rising Spike' in u.loadout and not (TUNE['fist_half'] and u.has('Stone Fist')) and not t.S('Prone') and band(u, t) <= (3 if u.has('Cut deep') else 2):
                use(u, 'Rising Spike')
                self.strike(u, t, label='Rising Spike', art=True, declare=dec)
                u.will = 1
                return
            use(u, 'Stone Fist')
            self.strike(u, t, label='Stone Fist', art=True, declare=dec)
            u.will = 1
            return
        if u.disc == 'The Refined' and 'Mind Spike' in u.loadout and not u.S('Sealed'):
            use(u, 'Mind Spike')
            self.strike(u, t, label='Mind Spike', art=True, declare=dec)
            u.will = 1
            return
        if u.disc == 'White Hand':
            if u.has('Space Cut') and 'Space Cut' in u.loadout and band(u, t) <= 2 and not u.S('Sealed'):
                use(u, 'Space Cut')
                self.strike(u, t, label='Space Cut', art=True, declare=dec)
                u.will = 1
                return
            reach_cut = 3 if u.has('Cut deep') else 2
            if u.has('Distance Cut') and 'Distance Cut' in u.loadout and band(u, t) <= reach_cut and not u.S('Sealed') and band(u, t) >= 1 and 'Blink Strike' not in u.loadout:
                use(u, 'Distance Cut')
                self.strike(u, t, label='Distance Cut', art=True, declare=dec)
                u.will = 1
                return
            if u.has('Blink Strike') and 'Blink Strike' in u.loadout and not u.S('Sealed'):
                use(u, 'Blink Strike')
                u.pos = t.pos
                u.quickened = u.has('Quickened')
                if u.has('Short Hop'):
                    u.no_int_vs = True
                self.strike(u, t, label='Blink Strike', art=True, declare=dec, boons=int(bool(TUNE['cut_talents'] and u.has('Blink Strike A'))))
                u.no_int_vs = False
                u.will = 1
                if u.has('Cut and Gone'):
                    u.pos = 0
                return
            if u.has('Blade of the Self') and 'Blade of the Self' in u.loadout and not u.S('Sealed') and band(u, t) <= reach_cut - 1:
                use(u, 'Blade of the Self')
                u.pos = t.pos
                self.strike(u, t, label='Blade of the Self', art=True, declare=dec)
                u.will = 1
                return
        if u.disc == 'Word-Smith' and not u.S('Sealed'):
            if u.has('SHATTER') and 'SHATTER' in u.loadout and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2:
                use(u, 'SHATTER')
                w = u.F
                caught = [o for o in self.burst(u, t) if w >= self.guard_vs(u, o) or o.mob]
                n = len(caught) if self.R['outliers'] == 'fixed' else 1
                for o in caught:
                    self.strike(u, o, wager=w, label='SHATTER', art=True, single=False, area=True, split=n)
                u.F = 0
                u.will = 1
                return
            if u.has('BURN') and 'BURN' in u.loadout and u.F >= g + self.burn_cost(u) and band(u, t) <= 1 and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2:
                use(u, 'BURN')
                u.F -= self.burn_cost(u)
                w = u.F
                dice = self.rng.getstate()
                for o in self.burst(u, t):
                    if w >= self.guard_vs(u, o) or o.mob:
                        if TUNE['art_review']:
                            self.rng.setstate(dice)  # one roll, compared with each foe's Defense
                        r = self.strike(u, o, wager=w, label='BURN', art=True, single=False, area=True,
                                        split=2 if TUNE['burn_half'] else 1)
                        if r:
                            self.status(o, 'Poisoned', 99)
                u.F = 0
                if u.has('BURN B') or TUNE['art_will']:
                    u.will = 1
                return
            use(u, 'PERISH')
            self.strike(u, t, label='PERISH', art=True, declare=dec)
            if u.has('Hoarse mastery') and not u.once['hoarse'] and u.will >= 4:
                u.once['hoarse'] = 1  # once a fight, a Word doesn't lower the die
                use(u, 'Hoarse (die stays)')
                return
            u.will = (u.will + 1) // 2 if TUNE['words'] == 'half' else 1  # Words of Power
            return
        if u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and not u.pressed_twice and acts >= 1 and not u.pressed is False:
            pass
        if u.has('Artless Strike') and 'Artless Strike' in u.loadout and u.F < g and not t.mob:
            cost = 2 if u.has('The Beetle Cuts the Lion') else 3
            if u.F >= cost + 1:
                u.F -= cost
                use(u, 'Artless Strike')
                self.gain_halo(u)
                self.strike(u, t, label='Artless Strike', exposed=True, declare=dec)
                return
        if 'Through Many' in u.loadout and u.disc == 'Cutter':
            line = lambda e: TUNE['through_many'] == 'line' and e.pos != u.pos and band(u, e) <= u.reach and (t.pos - u.pos) * (e.pos - u.pos) >= 0
            near = sorted((e for e in self.enemies(u) if e is not t and (at_close(e, t) or line(e))), key=lambda e: e.HP if not e.mob else 0)
            if TUNE['through_many'] == 'split':
                near = [e for e in near if u.F >= self.guard_vs(u, e)][:2]
                if near and u.F >= g:
                    use(u, 'Through Many')
                    w = u.F
                    for o in [t] + near:
                        self.strike(u, o, wager=w, label='Through Many', single=False, area=True, split=len(near) + 1)
                    u.F -= w
                    return
            elif near and u.F - int(TUNE['through_many_cost']) >= (1 if ex else g):
                use(u, 'Through Many')
                u.F -= int(TUNE['through_many_cost'])
                u.cut_roll = None
                hit = self.strike(u, t, label='Through Many', declare=dec and (u.F >= g or ex))
                roll = u.cut_roll
                if isinstance(hit, int) and hit:
                    paid = 0
                    for o in near[:int(TUNE['through_many_max'])]:
                        if TUNE['through_many'] in ('edge', 'line') and roll is not None and roll < o.defense(u) + self.cover(u, o):
                            self.L(f'      Through Many: the same roll misses {o.name}.')
                            continue
                        kind = TUNE['through_many_dmg']
                        n = u.T if kind == 'tier' else (u.Edge + 1) // 2 if kind == 'half' else max(0, u.Edge - o.armor()) if kind == 'armor' else u.Edge
                        self.L(f'      Through Many: {o.name} takes {n}.')
                        self.damage(o, n + (TUNE['flame_costs'] and u.has('Through Many B')), u)
                        if u.has('Through Many B') and not TUNE['flame_costs'] and paid < int(TUNE['through_many_flame'] or 1):
                            paid += 1
                            self.add_flame(u, 1)
                return
        self.strike(u, t, declare=dec and (u.F >= g or ex))

    def art_press(self, u, t, struck):
        """The abilities a sorcerer adds to a Press: one of them, if the Flame isn't needed for a Strike this turn or the next."""
        if t.mob or not t.alive() or not u.alive() or u.S('Sealed'):
            return
        g = self.guard_vs(u, t)

        def pay(name, cost, worth):
            if name not in u.loadout or not worth or u.F < cost:
                return False
            if not (struck or u.F - cost >= g or u.F < g <= u.F - cost + fpt(u.T) + 2):
                return False
            u.F -= cost
            if cost:
                self.gain_halo(u)
            use(u, name)
            self.L(f'    {u.name} adds {name} to the Press ({cost} Flame).')
            return True
        if pay('Turn to Salt', 2 if u.has('Turn to Salt A') else 3, not t.S('Weakened') and not (TUNE['salt_weak'] == 'once' and u.once[('salt', id(t))])):
            self.status(t, 'Immobile', src=u)
            if TUNE['salt_weak'] == 'always' or not u.once[('salt', id(t))]:
                self.status(t, 'Weakened', src=u)
            u.once[('salt', id(t))] = 1
        elif pay('Melt Armour', 2 if u.has('Melt Armour B') else 3, t.armor() >= 2 and getattr(t, 'melted', None) is None):
            t.melted = u
        elif pay('Bend the Mind', 1 if u.has('Bend the Mind A') else 2, not t.S('Pacified')):
            self.status(t, 'Pacified', src=u)
        elif pay('Whisper Doubt', 1, t.F >= 2 or t.int_left > 0):
            t.F = max(0, t.F - (3 if u.has('Whisper Doubt A') else 2))
            t.int_left = 0
        elif pay('Slow Time', 2 if u.has('Slow Time B') else 3, not t.S('Dazed') and t.kind != 'Legend' and not (TUNE['slow_daze'] == 'once' and u.once[('slow', id(t))])):
            u.once[('slow', id(t))] = 1
            self.status(t, 'Dazed', src=u)
            t.int_left = 0
            t.last_in = self.round + 1  # it acts last next round
        elif pay('BREAK', 0, t.armor() > 0 or not u.once[('disarm', id(t))]):
            if t.armor() > 0:
                t.Armor = max(0, t.Armor - (2 if u.has('BREAK A') else 1))
            else:
                u.once[('disarm', id(t))] = 1
                t.Edge = max(0, t.Edge - 1)

    def gambit(self, u, t, g, pressed):
        """Spend Flame on an effect instead of a Strike. Returns True if used."""
        if t.mob or getattr(u, 'bare', False):
            return False
        F = u.F
        if F >= g:
            return False
        if u.path == 'Art' and TUNE['art_binds'] == 'pressed' and not pressed:
            return False
        allies_next = [p for p in self.pcs if p.alive() and p is not u and not getattr(p, 'acted_round', -1) == self.round]

        def go(cost, label, status, dur=1, art=False, also=None):
            u.F -= cost
            self.gain_halo(u)
            use(u, label)
            r, nat = self.attack_roll(u, t, 0, art)
            r = self.sure_gambit(u, t, r)
            r += u.hit + (u.will if art and u.will and u.has('Voice of Command') else 0)
            if r >= t.defense(u):
                self.L(f'    {u.name} uses {label} ({cost} Flame) on {t.name}: {r} vs {t.defense(u)}, hit.')
                for s in ([status] if isinstance(status, str) else status):
                    self.status(t, s, dur, src=u)
                if also:
                    also()
            else:
                u.F = max(0, u.F - 1)
                self.L(f'    {u.name} uses {label} ({cost} Flame) on {t.name}: {r} vs {t.defense(u)}, miss.')
            if art and u.will:
                u.will = 1
            return True
        # Artless Strike covers Flame below Guard for the monk
        if u.has('Artless Strike') and 'Artless Strike' in u.loadout and F >= (2 if u.has('The Beetle Cuts the Lion') else 3) + 1:
            return False
        if u.has('Paralysing Dose') and 'Paralysing Dose' in u.loadout and t.S('Poisoned') and F >= 2 and not t.S('Stunned') \
                and not (TUNE['tree_statuses'] == 'once' and u.once[('dose', id(t))] and t.S('Dazed')):
            stale = TUNE['tree_statuses'] == 'once' and u.once[('dose', id(t))]
            u.once[('dose', id(t))] = 1  # it counts as used even on a miss: a small error against the hero
            return go(2, 'Paralysing Dose', 'Dazed' if stale else 'Stunned', also=(lambda: self.damage(t, 2 * u.T, u)) if u.has('Screaming Dose') else None)
        if TUNE['palm'] and u.has('Healing Press'):  # Quiet Hands
            less = 1 if u.has('Diagnosis') and getattr(u, 'touched', None) == (self.turn_id, id(t)) else 0
            slept = u.once[('slept', id(t))]
            if u.has('Still the Heart') and 'Still the Heart' in u.loadout and F >= 4 - less and t.bloodied() and not slept:
                return go(4 - less, 'Still the Heart', [], also=lambda: self.sleep(u, t, 'Still the Heart'))
            for name, cost, s_ in (('Wrong Meridian', 2, 'Weakened'), ('Close the Channel', 3, 'Sealed')):
                if u.has(name) and name in u.loadout and F >= cost - less and not t.S(s_):
                    return go(cost - less, name, [], also=lambda s_=s_: self.palm_status(u, t, s_))
        if u.has('Stop the Heart') and 'Stop the Heart' in u.loadout and F >= 4 and not t.S('Stunned'):
            return go(4, 'Stop the Heart', 'Stunned', also=lambda: self.damage(t, 2 * u.T, u))
        bind = 2 if u.has('Bind deep') else 3
        if u.has('Held Instant') and 'Held Instant' in u.loadout and F >= bind and not t.S('Dazed') and not u.S('Sealed'):
            return go(bind, 'Held Instant', 'Dazed', art=True)
        if u.has('Shared Stillness') and 'Shared Stillness' in u.loadout and F >= bind and not t.S('Dazed') and not u.S('Sealed'):
            return go(bind, 'Shared Stillness', 'Dazed', art=True)
        if u.has('Slow Time') and not TUNE['art_press'] and 'Slow Time' in u.loadout and F >= (2 if u.has('Slow Time B') else 3) and not t.S('Dazed') and t.kind != 'Legend':
            def slow():
                t.int_left = 0
                if TUNE['art_review']:
                    t.last_in = self.round + 1  # it acts last next round
            return go(2 if u.has('Slow Time B') else 3, 'Slow Time', 'Dazed', art=True, also=slow)
        if u.has('Mockery') and 'Mockery' in u.loadout and F >= 1 and not t.S('Dazed') and t.kind in ('elite', 'Legend', 'standard'):
            return go(1, 'Mockery', ['Dazed', 'Hatred'])
        if not TUNE['palm'] and u.has('Wrong Meridian') and 'Wrong Meridian' in u.loadout and F >= 2 and not t.S('Weakened'):
            return go(2, 'Wrong Meridian', 'Weakened', dur=2 if u.has('Long Ache') else 1,
                      also=(lambda: self.damage(t, u.T, u)) if u.has('Blood Runs Backward') else None)
        if u.has('FALL') or (u.has('BIND/FALL') and 'FALL' in u.loadout):
            if F >= 3 and not t.S('Dazed') and not u.S('Sealed'):
                return go(2 if u.has('Bind deep') else 3, 'FALL', ['Prone', 'Dazed'], art=True)
        down = 1 if u.has('Bring It Down B') else 2
        if u.has('Bring It Down') and 'Bring It Down' in u.loadout and F >= down and TUNE['bring_down'] and prey(u, t) and not t.S('Prone') \
                and not t.S('Exposed') and (TUNE['bring_down'] == 'any' or TUNE['bring_down'] == 'open' and pressed and u.has('Bring It Down A')
                                            and any(p.F + fpt(p.T) < self.guard_vs(p, t) for p in allies_next) or TUNE['bring_down'] == 'close' and (t.reach == 0 or any(p.alive() and at_close(p, t) for p in self.pcs))):
            return go(down, 'Bring It Down', ['Prone'] + (['Exposed'] if u.has('Bring It Down A') else [])
                      + (['Immobile'] if u.has('Bring It Down mastery') else []))
        if TUNE['wall_kit'] and TUNE['arrest'] == 'gambit' and 'Arrest' in u.loadout and F >= (2 if t.guilty and u.has('Arrest A') else 3) \
                and not t.S('Immobile') and (t.guilty or band(u, t) <= max(u.reach, 0)):
            return go(2 if t.guilty and u.has('Arrest A') else 3, 'Arrest', ['Immobile'] + (['Sealed'] if t.guilty else []) + (['Exposed'] if u.has('Arrest mastery') else []))
        if not TUNE['wall_kit'] and u.has('Arrest') and 'Arrest' in u.loadout and F >= 3 and t.guilty and not t.S('Sealed'):
            return go(3, 'Arrest', ['Immobile', 'Sealed'])
        if u.has('Pankration Hold') and 'Pankration Hold' in u.loadout and F >= 3 and t.held_by is None and t.kind != 'Legend' and at_close(u, t):
            ok = go(3, 'Pankration Hold', 'Immobile', dur=1)
            if t.S('Immobile'):
                t.held_by = u
            return ok
        if TUNE['grab'] == 'gambit' and 'Grab and Throw' in u.loadout and F >= 3 and at_close(u, t) and self.collision_behind(u, t, 2):
            return go(3, 'Grab and Throw', [], also=lambda: self.push(u, t, 2, label='Grab and Throw'))
        if 'Cut the Thread' in u.loadout and F >= 2 and t.kind in ('elite', 'Legend') and t.F >= 2:
            def cut():
                t.F = max(0, t.F - (4 if u.has('Unravel') else 2))
            return go(2, 'Cut the Thread', [], also=cut)
        if 'Bind the Blade' in u.loadout and F >= 1 and (pressed or TUNE['bind_when'] != 'pressed') and not t.S('Weakened') and t.kind in ('elite', 'Legend', 'standard'):
            return go(1 if u.has('Bind the Blade B') else 2, 'Bind the Blade', 'Weakened', also=(lambda: self.disarm(t)) if u.has('Bind the Blade A') else None)
        if 'Curse' in u.loadout and F >= 1 and not t.S('Vulnerable') and t.kind in ('elite', 'Legend', 'standard') \
                and any(p.F + fpt(p.T) >= self.guard_vs(p, t) for p in allies_next):
            return go(1 if u.has('Curse B') else 2, 'Curse', 'Vulnerable')
        if not TUNE['art_press'] and 'Turn to Salt' in u.loadout and F >= 3 and not t.S('Weakened') and t.kind in ('elite', 'Legend'):
            return go(3, 'Turn to Salt', ['Immobile', 'Weakened'])
        if not TUNE['art_press'] and 'Melt Armour' in u.loadout and F >= 2 and t.armor() >= 2 and getattr(t, 'melted', None) is None:
            return go(2 if u.has('Melt Armour B') else 3, 'Melt Armour', [], also=lambda: setattr(t, 'melted', u))
        if 'Stone Grip' in u.loadout and F >= bind and t.reach == 0 and not t.S('Prone') and not u.S('Sealed') \
                and any(p.alive() and at_close(p, t) for p in self.pcs):
            return go(bind, 'Stone Grip', ['Immobile', 'Prone'], art=True)
        if u.disc == 'The Refined' and not u.S('Sealed'):
            hate = lambda: self.refined_hatred(u, t) if (u.will or 0) >= 2 else None
            if not TUNE['art_press'] and 'Whisper Doubt' in u.loadout and F >= 2 and t.kind in ('elite', 'Legend') and (t.F >= 2 or t.int_left > 0):
                def doubt():
                    t.F = max(0, t.F - (3 if u.has('Whisper Doubt A') else 2))
                    t.int_left = 0
                    hate()
                return go(2, 'Whisper Doubt', [], art=True, also=doubt)
            if not TUNE['art_press'] and 'Bend the Mind' in u.loadout and F >= 2 and not t.S('Pacified') and t.kind in ('elite', 'Legend', 'standard'):
                return go(2 if u.has('Bend the Mind A') else 3, 'Bend the Mind', 'Pacified', art=True, also=hate)
            if 'Lull' in u.loadout and F >= bind and not t.S('Pacified') and t.kind in ('elite', 'Legend', 'standard'):
                return go(bind, 'Lull', 'Pacified', art=True, also=hate)
        # universal gambits: Feint to set up an ally who can't reach Guard
        if getattr(u, 'no_universal', False):
            return False
        feint = self.feint_cost(u)
        if TUNE['feint'] == 'strike' and F >= feint and t.kind in ('elite', 'Legend', 'standard') and allies_next and any(p.F + fpt(p.T) + 2 < g + 2 for p in allies_next) and pressed:
            ok = go(feint, 'Feint', 'Exposed')
            return ok
        ftf = max(1, 3 - max(0, u.guile - 2))
        if self.R['gambits'] == 'all' and F >= ftf and t.kind in ('Legend', 'elite') and not t.S('Vulnerable') and pressed:
            return go(ftf, 'Find the flaw', 'Vulnerable', dur=2)
        return False

    def sure_gambit(self, u, t, r):
        """The Setup: the first gambit against each foe can't miss."""
        if 'The Setup' in u.perks and not u.once[('sure gambit', id(t))]:
            u.once[('sure gambit', id(t))] = 1
            use(u, 'The Setup')
            return max(r, t.defense(u) - u.hit)
        return r

    def feint_cost(self, u):
        return max(1, 2 - (1 if u.has('Balanced') else 0) - max(0, u.guile - 2)
                   - (1 if (u.has('Feint Master') or u.has('Exquisite')) else 0))

    def should_feint(self, u, t, struck, acts):
        """Feint in place of the Press? It's worth it when a Strike follows that the Press couldn't pay for."""
        when, cost = TUNE['feint_when'], self.feint_cost(u)
        if when == 'never' or t.mob or t.S('Exposed') or u.F < cost or getattr(u, 'bare', False) or getattr(u, 'no_universal', False) \
                or band(u, t) > max(u.reach, 0):
            return False
        if self.feint_dazes(u, t) and not t.S('Dazed') and (TUNE['feint_seek'] == 'any' or TUNE['feint_seek'] == 'strike'
                                                            and t.kind in ('elite', 'Legend') and not struck and acts >= 2 and u.F - cost >= 3):
            return True
        if not struck and acts >= 2 and u.F - cost >= 1:
            short = self.guard_vs(u, t) - 1 - (u.F + 2)  # Flame still missing after a Press
            if when == 'finish':
                return short > 0 and u.F - cost + u.Edge - t.armor() >= t.HP + t.vig
            if when == 'gap':
                return short >= 3
            if short > 0 or when == 'always' or when == 'boss' and t.T > u.T:
                return True
        return when == 'ally' and any(p.alive() and p is not u and getattr(p, 'acted_round', -1) != self.round
                                      and p.F + fpt(p.T) + 2 < self.guard_vs(p, t) - 1 for p in self.pcs)

    def feint_dazes(self, u, t):
        return u.has('Feint Master B') and (TUNE['feint_daze'] == 'each' or not u.once[('feinted', id(t))])

    def feint(self, u, t):
        cost = self.feint_cost(u)
        u.F -= cost
        self.gain_halo(u)
        use(u, 'Feint')
        r = self.sure_gambit(u, t, self.attack_roll(u, t, 0, False)[0]) + u.hit
        hit = r >= t.defense(u)
        self.L(f'    {u.name} uses Feint ({cost} Flame) on {t.name}: {r} vs {t.defense(u)}, {"hit" if hit else "miss"}.')
        if hit:
            self.status(t, 'Exposed', src=u)
            use(u, 'Feint (hit)')
            if self.feint_dazes(u, t):
                self.status(t, 'Dazed', src=u)
            u.once[('feinted', id(t))] = 1
            t.hushed = u.has('Feint Master mastery')
        else:
            u.F = max(0, u.F - 1)

    # --- Medicine Palm
    def quiet(self, u, t=None):
        """Is this doctor working to put foes to sleep (and is t one who can be)?"""
        return TUNE['palm'] and TUNE['palm_quiet'] and u.has('Three Points') and \
            (t is None or not t.mob and t.kind != 'Legend' and t.T <= u.T)

    def quiet_ready(self, u, t):
        """A Quiet Hands gambit is worth more than a Strike that won't drop the foe."""
        return u.F < 10 and u.F + u.Edge - t.armor() < t.HP and not (t.S('Weakened') and t.S('Sealed'))

    def palm_status(self, u, t, s):
        """A status given with the style: Long Ache keeps it to the end of your next turn, and three put the foe to sleep."""
        had = t.S(s)
        self.status(t, s, 99 if u.has('Long Ache') else 1, src=u)
        if not t.S(s) or had:
            return
        t.palm = getattr(t, 'palm', {})
        t.palm[s] = (u, u.palm_turns)
        if u.has('Three Points') and sum(1 for k, (w, _) in t.palm.items() if w is u and t.S(k)) >= 3:
            self.sleep(u, t, 'Three Points')

    def palm_end(self, u):
        """The end of a doctor's turn: statuses from the turn before run out."""
        for t in self.foes:
            for s, (w, n) in list(getattr(t, 'palm', {}).items()):
                if not t.S(s):
                    del t.palm[s]
                elif w is u and n < u.palm_turns and t.st[s] > 50:
                    del t.palm[s], t.st[s]
        u.palm_turns += 1

    def sleep(self, u, t, label):
        if not t.alive():
            return
        if t.kind == 'Legend' or t.T > u.T:
            if not u.once[('slept', id(t))]:
                u.once[('slept', id(t))] = 1
                use(u, label + ' (Stunned)')
                self.status(t, 'Stunned', src=u)
            return
        use(u, label)
        self.L(f'      {t.name} falls asleep ({label}).')
        self.defeat(t, u)

    def mercy(self, u):
        """The oath: the next heal after a foe goes down alive restores your Tier more."""
        n = u.T if getattr(u, 'mercy_up', False) else 0
        if n:
            u.mercy_up = False
            use(u, 'Mercy')
        return n

    def support(self, u, t, acts, struck, pressed):
        """Non-attack actives worth an action right now."""
        R = self.round
        hurt = [p for p in self.pcs if p.alive() and p.HP < p.maxHP * 0.6]
        if self.support_new(u, t, acts, struck, pressed, hurt):
            return True
        # Halo-Bearer and healers
        if u.has('Healing Press') and not getattr(u, 'hp_turn', -1) == self.turn_id:
            near = sorted([p for p in self.pcs if p.alive() and at_close(p, u) and p.vig < p.vigmax and p.HP < p.maxHP and (p is not u or u.has('Physician, Heal Yourself') and not u.once['phy'])], key=lambda p: p.HP / p.maxHP)
            if near and near[0].HP < near[0].maxHP * (0.5 if self.quiet(u, t) else 0.75) and not pressed:
                u.hp_turn = self.turn_id
                amt = u.T + 1
                tgts = near[:2] if u.has('Two Hands') else near[:1]
                for i, p in enumerate(tgts):
                    a = amt + self.mercy(u) if i == 0 else amt // 2
                    p.vig = min(p.vigmax, p.vig + a)
                    if p is u:
                        u.once['phy'] = 1
                use(u, 'Healing Press')
                self.L(f'    {u.name} uses Healing Press on {", ".join(p.name for p in tgts)} (vigor).')
                self.gain_halo(u) if False else None
                u.pressed_ally = True
                return True
        if u.has('Re-align') and 'Re-align' in u.loadout:
            low = [p for p in self.pcs if p.alive() and at_close(p, u) and p.HP < p.maxHP * 0.4]
            if low:
                p = low[0]
                p.HP = min(p.maxHP, p.HP + 2 * u.T + self.mercy(u))
                use(u, 'Re-align')
                self.L(f'    {u.name} re-aligns {p.name}: +{2 * u.T} HP.')
                return True
        if TUNE['wash'] == 'action' and u.has('Vigor Wash') and 'Vigor Wash' in u.loadout and len(hurt) >= 2 and not u.once[f'vw{R}']:
            u.once[f'vw{R}'] = 1
            for p in self.pcs:
                if p.alive() and band(p, u) <= 2:
                    p.vig = min(p.vigmax, p.vig + u.T)
            use(u, 'Vigor Wash')
            self.L(f'    {u.name}: Vigor Wash, +{u.T} vigor to allies within Medium.')
            return True
        # Wall of Throne
        if u.has('Blossoming Fire') and 'Blossoming Fire' in u.loadout and R >= 2 and not u.once[f'bf{R}'] and len(hurt) >= 2 and u.F >= 0 and not struck:
            u.once[f'bf{R}'] = 1
            for p in self.pcs:
                if p.alive() and at_close(p, u):
                    p.half_until_turn = True
            use(u, 'Blossoming Fire')
            self.L(f'    {u.name}: Blossoming Fire. Allies at Close take half damage until their next turn.')
            return True
        if u.has('Aguray Mat') and 'Aguray Mat' in u.loadout and self.lit(u) and not u.once['am'] and len([e for e in self.enemies(u) if band(e, u) <= 1]) >= 2:
            u.once['am'] = 1
            use(u, 'Aguray Mat')
            self.L(f'    {u.name}: Aguray Mat, a shield of holy fire.')
            for p in self.pcs:
                if p.alive() and band(p, u) <= 1:
                    p.aguray_by = u  # no damage until the start of u's next turn
            return True
        if u.has('Petal Shield') and 'Petal Shield' in u.loadout and not struck:
            near = [p for p in self.pcs if p.alive() and band(p, u) <= (1 if u.has('Second Petal') else 0) and p.vig < p.vigmax]
            need = sum(min(u.T, p.vigmax - p.vig) for p in near)
            if need >= 2 * u.T + 2 and (R == 1 or hurt) and not u.once[f'ps{R}'] and pressed:
                u.once[f'ps{R}'] = 1
                for p in near:
                    p.vig = min(p.vigmax, p.vig + u.T)
                use(u, 'Petal Shield')
                self.L(f'    {u.name}: Petal Shield, +{u.T} vigor to {len(near)} allies.')
                return True
        if TUNE['wall_kit'] and u.disc == 'Wall of Throne' and self.wall_spare(u, t, struck, pressed):
            return True
        if not TUNE['wall_kit'] and u.has('Shield Wall') and 'Shield Wall' in u.loadout and R == 1 and not u.once['sw'] and pressed and u.F < self.guard_vs(u, t) and self.can_pay(u, 'Shield Wall'):
            u.once['sw'] = 1
            self.pay(u, 'Shield Wall')
            for p in self.pcs:
                if p.alive() and at_close(p, u):
                    p.def_until_turn += 2 if TUNE['iron_review'] else 1
                    p.armor_until_turn += 1
            use(u, 'Shield Wall')
            self.L(f'    {u.name}: Shield Wall, allies at Close +{2 if TUNE["iron_review"] else 1} Defense and +1 Armor.')
            return True
        # Unmake spells (Words of the Art): 4 Flame, once a fight, Halo 6
        if self.lit(u) and not u.S('Sealed') and u.F >= 4 and not u.once.get('unmake'):
            foes = [e for e in self.enemies(u) if band(u, e) <= 1 and not e.mob]
            if foes and 'Annihilation' in u.loadout:
                e = max(foes, key=lambda x: x.HP)
                u.F -= 4
                u.once['unmake'] = 1
                use(u, 'Annihilation')
                dmg = 2 * u.T + (u.will or 1)
                u.will = 1
                self.L(f'    {u.name}: Annihilation on {e.name}, {dmg} damage ignoring Armor.')
                self.damage(e, dmg, u)
                return True
            if foes and 'Unmake the Body' in u.loadout:
                e = max(foes, key=lambda x: x.HP)
                u.F -= 4
                u.once['unmake'] = 1
                use(u, 'Unmake the Body')
                r, _ = self.attack_roll(u, e, 0, True)
                r += u.hit + (u.will if u.will else 0)
                if r >= e.defense(u):
                    self.status(e, 'Stunned')
                    self.status(e, 'Vulnerable')
                    dmg = u.T + (u.will or 1)
                    self.L(f'    {u.name}: Unmake the Body on {e.name}: Stunned, Vulnerable, {dmg} damage.')
                    self.damage(e, dmg, u)
                else:
                    self.L(f'    {u.name}: Unmake the Body on {e.name} misses.')
                return True
        # White Hand
        if u.has('Hasten') and 'Hasten' in u.loadout and self.lit(u) and u.once['hasten'] < (2 if u.has('Borrowed Hours') else 1):
            best = max([p for p in self.pcs if p.alive() and p is not u], key=lambda p: p.F, default=None)
            if best is not None and best.F >= 6:
                u.once['hasten'] += 1
                use(u, 'Hasten')
                self.L(f'    {u.name}: Hasten. {best.name} takes a full extra turn.')
                self.pc_turn(best)
                return True
        if u.has('Haste') and 'Haste' in u.loadout and not u.S('Sealed') and TUNE['white'] == 'ally':
            cands = [p for p in self.pcs if p.alive() and p is not u and band(p, u) <= (2 if u.has('Haste B') else 1)]
            ready = [p for p in cands if self.enemies(p) and p.F >= self.guard_vs(p, self.pick_target(p)) >= 0]
            if ready and (pressed or u.F < self.guard_vs(u, t)):
                use(u, 'Haste')
                k = 2 if u.has('Haste A') else 1
                self.L(f'    {u.name}: Haste. {", ".join(p.name for p in ready[:k])} act{"s" if len(ready[:k]) == 1 else ""} now.')
                for p in ready[:k]:
                    tt = self.pick_target(p)
                    if tt is None:
                        break
                    if band(p, tt) > max(p.reach, 0):
                        self.move_toward(p, tt)
                    if band(p, tt) <= max(p.reach, 0):
                        p.pressed = False
                        p.press_hits = 0
                        self.do_strike(p, tt, 1)
                return True
        if u.has('Pocket of Now') and 'Pocket of Now' in u.loadout and not u.once['pon'] and u.will and u.will >= 4 \
                and (u.F >= 4 or not TUNE['art_review']):
            grp = max(self.enemies(u), key=lambda e: len([x for x in self.enemies(u) if at_close(x, e)]))
            hit = [e for e in self.enemies(u) if at_close(e, grp) and not e.mob]
            if len(hit) >= 1 and grp.kind != 'mob':
                u.once['pon'] = 1
                if TUNE['art_review']:
                    u.F -= 4
                    self.gain_halo(u)
                use(u, 'Pocket of Now')
                self.L(f'    {u.name}: Pocket of Now. Time stops around {grp.name}.')
                for e in hit:
                    if e.F + self.ct(e) > u.will + self.ct(u):
                        self.L(f'      {e.name} resists with a clash of wills.')
                        continue
                    self.status(e, 'Stunned')
                u.will = 1
                return True
        # Halo-Bearer Kindle handled in kindle(), Flame Lance in _do_strike()
        return False

    def haste(self, u):
        """Haste: Free, once a fight, one more action this turn. Used when it pays for a second Strike."""
        if TUNE['white'] != 'self' or not u.has('Haste') or 'Haste' not in u.loadout or u.S('Sealed') or not u.alive() \
                or u.once['haste'] >= (2 if u.has('Haste mastery') else 1) or u.once[('haste', self.turn_id)]:
            return False
        cost = int(TUNE['haste_cost']) - u.has('Haste B')
        es = [e for e in self.enemies(u) if band(u, e) <= max(u.reach, 3 if u.has('Blink Strike') else 0)]
        if not es or u.F - cost < max(1, min(self.guard_vs(u, e) for e in es)):
            return False
        u.once['haste'] += 1
        u.once[('haste', self.turn_id)] = 1
        u.F -= cost
        if cost:
            self.gain_halo(u)
        use(u, 'Haste')
        self.L(f'    {u.name}: Haste, one more action.')
        return True

    def wall_lasts(self, u):
        """Shield Wall's mastery: the wall raised last round still stands."""
        return TUNE['wall_press'] == 'defense' and bool(u.walled) and u.has('Shield Wall mastery') and u.walled[1] == self.round - 1

    def raise_wall(self, u, t=None):
        for p in self.pcs:
            if p.alive() and at_close(p, u) and (p is u or not TUNE['lone_wall']):
                p.walled = (u, self.round, int(u.has('Shield Wall A')))
        use(u, 'Shield Wall')
        if TUNE['wall_press'] == 'halve':
            u.wall_hits = 1 + u.has('Shield Wall mastery')
        if TUNE['wall_press'] == 'weaken' and t is not None:
            for f in [t] + [f for f in self.enemies(u) if u.has('Shield Wall mastery') and f is not t and f.guilty and at_close(u, f)]:
                self.status(f, 'Weakened', 1, src=u)
        self.L(f'    {u.name}: Shield Wall, ' + ('+2 Defense at Close.' if TUNE['wall_press'] == 'defense' else 'half damage from the next Strike.' if TUNE['wall_press'] == 'halve' else 'Weakened.'))

    def wall_spare(self, u, t, struck, pressed):
        """Recite the Law, for free; by the old rules, it and Shield Wall for an action the Wall can't Strike with."""
        g = self.guard_vs(u, t)
        spare = pressed and (struck or u.F < g)
        rich = not pressed and not struck and u.F >= max(1, g) and not t.mob  # it can Strike without Pressing first
        if TUNE['law'] == 'fight' and 'Recite the Law' in u.loadout and not u.once['law']:
            fs = [f for f in self.enemies(u) if band(u, f) <= (2 if u.has('Recite the Law A' if TUNE['law_gain'] == 'base' else 'Recite the Law mastery') else 1)]
            if fs:
                u.once['law'] = 1
                self.recite(u, fs)
        if TUNE['law'] == 'action' and 'Recite the Law' in u.loadout and not struck and not t.S('Exposed'):
            fs = [f for f in self.enemies(u) if band(u, f) <= (2 if u.has('Recite the Law A') else 1) and (not f.guilty or u.has('Recite the Law mastery') and f.T < u.T)]
            opens = t in fs and u.F >= max(1, g - 2) and not t.mob  # it could be Struck at once if it's Guilty
            if fs and (spare and (len(fs) >= 2 or opens) or len(fs) >= 2 and not pressed and (TUNE['law_when'] == 'first' and self.round == 1 or TUNE['law_when'] == 'press' and rich)):
                self.recite(u, fs)
                return True
        if TUNE['shield'] == 'action' and 'Shield Wall' in u.loadout and (spare or rich and TUNE['shield_when'] == 'press' and sum(at_close(p, u) for p in self.allies(u)) >= 3 and u.F - self.new_cost(u, 'Shield Wall') >= g) and self.can_pay(u, 'Shield Wall') and not self.wall_lasts(u):
            near = [p for p in self.pcs if p.alive() and at_close(p, u)]
            if len(near) >= 2 and any(band(e, u) <= max(e.reach, 0) + 1 for e in self.enemies(u)) and (struck or u.F - self.new_cost(u, 'Shield Wall') + fpt(u.T) + 2 >= g or not self.new_cost(u, 'Shield Wall')):
                self.pay(u, 'Shield Wall')
                self.raise_wall(u)
                return True
        return False

    def recite(self, u, fs):
        """Recite the Law: each foe becomes Guilty, and the Wall's Strikes hurt the Guilty more.
        By the old rules each foe chooses, at random, to be Guilty or take a curse on its next attack."""
        use(u, 'Recite the Law')
        self.L(f'    {u.name} recites the Law.')
        if TUNE['recite'] == 'edge':
            u.recited = TUNE['law_gain'] == 'base' or u.has('Recite the Law A')
            for f in fs:
                f.guilty = True
                f.curse_next += u.has('Recite the Law B')
            return
        for f in fs:
            both = u.has('Recite the Law mastery') and f.T < u.T
            guilty = not f.guilty and self.rng.random() < 0.5
            if both or guilty:
                f.guilty = True
            if both or not guilty:
                f.curse_next += 1
                if u.has('Recite the Law B') and not f.mob:
                    self.status(f, 'Pacified', 1, src=u)

    def crew_reaches(self, u, t):
        return any(band(m, t) <= m.reach + 1 for m in self.lackeys(u))

    def get_him(self, u, t):
        """Get Him!: every lackey Presses the foe the Boss has just Pressed. The crew gains Flame as a mob does, once."""
        c = self.crew(u)
        who = [m for m in self.lackeys(u) if band(m, t) <= m.reach + 1]
        if not (t.alive() and who):
            return
        if c in who and band(c, t) > c.reach:
            c.pos = t.pos
        t.press += c.bodies if c in who else 0
        for m in who:
            if m is not c:
                m.pos = t.pos if band(m, t) > m.reach else m.pos
                t.press += 1
                self.add_flame(m, 2)
        if u.halo >= 3 and TUNE['him_loyal']:
            self.add_flame(u, sum(m.bodies if m.mob else 1 for m in who))  # Loyalty
        if c in who:
            self.add_flame(c, 2)
        if u.has('Get Him! A') and t.F > 0:
            t.F -= 1
        use(u, 'Get Him!')
        self.L(f'    {u.name}: "Get him!" {sum(m.bodies if m.mob else 1 for m in who)} lackeys Press {t.name}; Guard now {self.guard_vs(u, t)}.')

    def bless(self, u):
        """Blessing: Free, once a turn, for whoever within Short is hurt worst."""
        if u.F < (TUNE['bless_cost'] if TUNE['atru'] == 'self' else 1) or u.once[('bless', self.turn_id)]:
            return
        if TUNE['atru'] == 'self':
            if u.vigmax - u.vig < min(u.T, u.vigmax):
                return
            u.once[('bless', self.turn_id)] = 1
            u.F -= TUNE['bless_cost']
            self.gain_halo(u)
            near = [p for p in self.pcs if p is not u and p.alive() and band(p, u) <= 1]
            for p in [u] + ([min(near, key=lambda p: (p.HP + p.vig) / p.maxHP)] if near and u.has('Blessing A') else []):
                p.vig = min(p.vigmax, p.vig + u.T * (2 if u.has('Blessing B') and p is u else 1))
                p.boon_next += TUNE['bless_boon'] and (p is u or TUNE['bless_share'] == 'all')
            u.dmg_next = (u.T + 1) // 2 if TUNE['bless_dmg'] == 'half' else TUNE['bless_dmg']
            for k in [k for k in BAD if u.S(k)] if u.has('Blessing mastery') else []:
                u.st.pop(k)
            use(u, 'Blessing')
            return
        low = sorted([p for p in self.pcs if p.alive() and band(p, u) <= (2 if u.has('Blessing B') else 1) and p.HP < p.maxHP and p.vig < p.vigmax],
                     key=lambda p: (p.HP + p.vig) / p.maxHP)[:2 if u.has('Blessing A') else 1]
        if not low:
            return
        u.once[('bless', self.turn_id)] = 1
        u.F -= 1
        self.gain_halo(u)
        for p in low:
            p.vig = min(p.vigmax, p.vig + u.T)
            p.boon_next += 1
        use(u, 'Blessing')

    def vigor_wash(self, u):
        """Vigor Wash: Free, once a turn, when two allies in reach are hurt."""
        if TUNE['halo'] == 'self':
            if u.F < TUNE['wash_cost'] or u.once[('wash', self.turn_id)] or u.vigmax - u.vig < 2 * u.T and u.vigmax - u.vig < u.vigmax * 0.7 or u.HP > u.maxHP * 0.9:
                return
            u.once[('wash', self.turn_id)] = 1
            u.F -= TUNE['wash_cost']
            for p in self.pcs:
                if p.alive() and (p is u or (TUNE['wash_ally'] == 'base' or u.has('Vigor Wash A')) and band(p, u) <= (2 if u.has('Vigor Wash A') and TUNE['wash_ally'] == 'base' else 1)):
                    p.vig = min(p.vigmax, p.vig + (u.T * (TUNE['wash_self'] + u.has('Vigor Wash mastery')) if p is u else (u.T + 1) // 2))
            self.gain_halo(u)
            k = next((k for k in BAD if u.S(k)), None) if u.has('Vigor Wash B') else None
            if k:
                u.st.pop(k)
            use(u, 'Vigor Wash')
            return
        hurt = [p for p in self.pcs if p.alive() and p is not u and band(p, u) <= (2 if u.has('Vigor Wash A') else 1) and p.vig < p.vigmax and p.HP < p.maxHP]
        if u.F < 2 or len(hurt) < 2 or u.once[('wash', self.turn_id)]:
            return
        u.once[('wash', self.turn_id)] = 1
        u.F -= 2
        self.gain_halo(u)
        for p in hurt:
            p.vig = min(p.vigmax, p.vig + u.T * (2 if u.has('Vigor Wash mastery') else 1))
            k = next((k for k in BAD if p.S(k)), None) if u.has('Vigor Wash B') else None
            if k:
                p.st.pop(k)
        use(u, 'Vigor Wash')

    def raining_wine(self, u):
        """Raining Wine: Free, once a fight, on the band within Short (Medium with the mastery) with the most foes."""
        if u.F < 2 or u.once['wine']:
            return
        at = {}
        for f in self.enemies(u):
            if band(u, f) <= (2 if u.has('Raining Wine mastery') else 1):
                at.setdefault(f.pos, []).append(f)
        hit = max(at.values(), key=len, default=[])
        if len(hit) < 2 or any(p.alive() and p.pos == hit[0].pos for p in self.pcs) and not u.has('Raining Wine B'):
            return
        u.once['wine'] = 1
        u.F -= 2
        self.gain_halo(u)
        use(u, 'Raining Wine')
        self.L(f'    {u.name} spits burning wine.')
        for f in hit:
            self.damage(f, max(1, u.T * (2 if u.has('Raining Wine A') else 1) - f.armor()), u)
            if f.alive():
                self.status(f, 'Blinded', 1, src=u)

    def sanctify(self, u):
        """Sanctuary: Free, once a fight, with two foes on the Mystic's ground, or an elite or Legend."""
        here = [f for f in self.enemies(u) if f.pos == u.pos]
        if u.F < 2 or u.once['sanctuary'] or sum(2 if f.kind in ('elite', 'Legend') else 1 for f in here) < 2:
            return
        u.once['sanctuary'] = 1
        u.F -= 2
        self.gain_halo(u)
        u.holy = (u.pos, self.round + (1 if u.has('Sanctuary A') else 0))
        use(u, 'Sanctuary')

    def rally_call(self, u):
        """Rally: whether it's worth its Flame now, and what comes back. True if it was used."""
        c, cost, lim = self.crew(u), int(TUNE['rally_cost']), TUNE['rally_limit']
        if 'Rally' not in u.loadout or u.F < cost or not self.lackeys(u) or lim == 'fight' and u.once['rally'] or lim == 'turn' and u.once[('rally', self.turn_id)]:
            return False
        beside = self.lieuts(u, True)
        down = [m for m in beside if not m.alive()]
        hurt = beside and u.has('Rally mastery') and any(2 * m.HP <= m.maxHP for m in self.lieuts(u))
        gone = c.start_bodies - max(0, c.bodies) + len(down)
        if not (down or hurt or gone >= 2):  # policy
            return False
        u.once['rally'] = u.once[('rally', self.turn_id)] = 1
        u.F -= cost
        if cost:
            self.gain_halo(u)
        n = 99 if u.has('Rally mastery') and not beside else 3 if u.has('Rally A') else 2
        for m in down[:n]:  # a fallen Lieutenant is a lost lackey and the first back, at a quarter of its HP
            n -= 1
            m.down, m.st, m.press = False, {}, 0
            m.HP, m.pos = (m.maxHP + 3) // 4, u.pos
        if u.has('Rally mastery'):
            for m in self.lieuts(u):
                m.HP = m.maxHP
        n = min(n, c.start_bodies - max(0, c.bodies))
        if n > 0:
            if c.bodies <= 0:
                c.bodies, c.down, c.pos = 0, False, u.pos
            c.bodies += n
        use(u, 'Rally')
        self.L(f'    {u.name} rallies the crew: {c.bodies} lackeys and {len(self.lieuts(u))} Lieutenants.')
        return True

    def boss_free(self, u, t, struck):
        """The Boss's free abilities: Rally, and Make an Example when it pays for a Strike."""
        c = self.crew(u)
        if c is None or not self.lackeys(u):
            return
        while TUNE['rally'] == 'free' and self.rally_call(u):
            pass
        if TUNE['example'] == 'free' and c.alive() and 'Make an Example' in u.loadout and not struck and not t.mob and band(u, t) <= u.reach \
                and u.once[('mae', self.turn_id)] == 0:
            g, n = self.guard_vs(u, t), int(TUNE['example_flame']) + u.has('Make an Example A')
            spared = u.has('Make an Example mastery') and not u.once['spared']
            if u.F < g <= u.F + n and (c.bodies >= 2 or spared):
                u.once[('mae', self.turn_id)] = 1
                if spared:
                    u.once['spared'] = 1
                else:
                    c.bodies -= 1
                self.add_flame(u, n)
                use(u, 'Make an Example')
                self.L(f'    {u.name} makes an example of a lackey: +{n} Flame.')
                self.old_heroics(u, 'a lackey lost')

    def support_new(self, u, t, acts, struck, pressed, hurt):
        """Actions of the eight Disciplines added in the second Discipline pass."""
        R, tid = self.round, self.turn_id
        g = self.guard_vs(u, t)
        # The Boss
        c = self.crew(u)
        if TUNE['get_him'] == 'action' and 'Get Him!' in u.loadout and c is not None and c.alive() and not t.mob and not struck and u.once[('gh', tid)] == 0 \
                and band(c, t) <= c.reach + 1 and c.bodies >= 2:
            u.once[('gh', tid)] = 1
            if band(c, t) > c.reach:
                c.pos = t.pos
            n, got = c.bodies, 0
            for _ in range(n):
                if not t.alive():
                    break
                r, _ = self.attack_roll(c, t, 0)
                r += 1 if u.has('Get Him! A') else 0
                if r >= t.defense(c) + self.cover(c, t):
                    got += 1
                    t.press += 1
                    if u.halo >= 3:
                        self.add_flame(u, 1)  # Loyalty
                        if u.T >= 3:
                            t.press += 1
            if got:
                self.add_flame(c, 2)
            use(u, 'Get Him!')
            self.L(f'    {u.name}: "Get him!" The crew lands {got} of {n} Presses on {t.name}; Guard now {self.guard_vs(u, t)}.')
            if u.has('Get Him! mastery') and t.alive() and band(u, t) <= u.reach and (u.F >= self.guard_vs(u, t) or t.S('Exposed')):
                self.do_strike(u, t, acts)
                u.support_struck = True
            return True
        if TUNE['example'] == 'action' and 'Make an Example' in u.loadout and c is not None and c.alive() and c.bodies >= 3 and not struck and not t.mob \
                and u.F < g <= u.F + 4 and u.once[('mae', tid)] == 0 and band(u, t) <= u.reach:
            u.once[('mae', tid)] = 1
            c.bodies -= 1
            self.add_flame(u, 4 if u.has('Make an Example A') else 3)
            use(u, 'Make an Example')
            self.L(f'    {u.name} makes an example of a lackey: +4 Flame.')
            self.old_heroics(u, 'a lackey lost')
            return True
        if TUNE['rally'] == 'action' and 'Rally' in u.loadout and c is not None and c.bodies <= c.start_bodies - 2 and pressed and u.F < g:
            c.bodies = min(c.start_bodies, max(0, c.bodies) + (3 if u.has('Rally A') else 2))
            c.down = False
            c.pos = u.pos
            use(u, 'Rally')
            self.L(f'    {u.name} rallies the crew: {c.bodies} lackeys.')
            return True
        # Juggernaut
        if TUNE['collide'] == 'action' and 'Collide' in u.loadout and at_close(u, t) and not t.mob and pressed and not struck and u.F < g \
                and self.collision_behind(u, t, 1) and self.can_pay(u, 'Collide'):
            self.pay(u, 'Collide')
            use(u, 'Collide')
            self.L(f'    {u.name} collides with {t.name}.')
            if self.push(u, t, 1, label='Collide') and u.has('Collide B') and not TUNE['flame_costs']:
                self.add_flame(u, 2)
            return True
        # Shadeside Knife
        dark = TUNE['smokeless'] in ('any', 'bomb') and TUNE['smokeless_use'] == 'strike' and u.halo >= 3 and not u.dark_used
        if 'Fade' in u.loadout and not dark and not u.S('Concealed') and not struck and acts >= 2 and (u.F >= g or t.mob) and u.F >= 1:
            u.st['Concealed'] = 99
            if band(u, t) > max(u.reach, 0):
                self.move_toward(u, t)
            if u.has('Fade B'):
                self.add_flame(u, 1)
            use(u, 'Fade')
            self.L(f'    {u.name} fades into the dark.')
            return True
        if u.disc == 'Shadeside Knife' and TUNE['smokeless'] in ('foe', 'smoke') and u.T >= int(TUNE['knife_hides']) and 'Backstab' in u.loadout \
                and not u.S('Concealed') and not struck and acts >= 2 and u.F >= max(1, g) and band(u, t) <= max(u.reach, 0) \
                and (TUNE['smokeless'] == 'foe' and u.halo >= 3 and any(e.pos == u.pos for e in self.enemies(u)) or self.in_smoke(u)):
            u.st['Concealed'] = 99
            use(u, 'Hide')
            self.L(f'    {u.name} Hides.')
            return True
        if TUNE['fade_after'] and 'Fade' in u.loadout and not u.S('Concealed') and pressed and not struck and u.F < g:
            u.st['Concealed'] = 99
            if u.has('Fade B'):
                self.add_flame(u, 1)
            use(u, 'Fade')
            self.L(f'    {u.name} fades into the dark, ready for next turn.')
            return True
        # Atru Mystic
        near = [p for p in self.pcs if p.alive() and p is not u and band(p, u) <= 1]
        if TUNE['litany'] == 'action' and 'Litany' in u.loadout and u.once['litany_r'] != R and pressed and not struck and u.F < g and len(near) >= 2:
            u.once['litany_r'] = R
            for p in near + [u]:
                self.add_flame(p, 2 if u.has('Litany A') else 1)
                p.def_until_turn += 1
            use(u, 'Litany')
            self.L(f'    {u.name} leads a litany: allies within Short +Flame and +1 Defense.')
            return True
        if TUNE['blessing'] == 'action' and 'Blessing' in u.loadout and pressed and not struck and u.F < g:
            low = [p for p in near + [u] if p.HP < p.maxHP * 0.6 and p.vig < p.vigmax]
            if low:
                p = min(low, key=lambda x: x.HP / x.maxHP)
                p.vig = min(p.vigmax, p.vig + u.T + 2)
                p.boon_next += 1
                use(u, 'Blessing')
                self.L(f'    {u.name} blesses {p.name}: +{u.T + 2} vigor and a boon.')
                return True
        if not TUNE['breath_review'] and u.has('Dragon Swallows the Mountain') and not getattr(u, 'dstm_ready', False) and pressed and not struck and u.F < g \
                and any(e.ftags.get('area_strike') or (e.ftags.get('signature', {}).get('area') and not e.once['sig'])
                        for e in self.enemies(u) if not e.mob):
            u.dstm_ready = True  # ready until it swallows an Area
            use(u, 'Dragon Swallows the Mountain (ready)')
            self.L(f'    {u.name} settles, ready to swallow a blow.')
            return True
        # The Master at rung 1: Instruct takes an action
        if u.disc == 'The Master' and TUNE['student'] == 'instruct' and u.T < 2 and pressed and not struck and u.F < g and u.once['instruct_r'] != R:
            studs = [s_ for s_ in getattr(u, 'students', []) if s_.alive()]
            if studs:
                u.once['instruct_r'] = R
                self.instruct(u, studs[0])
                use(u, 'Instruct')
                self.L(f'    {u.name} instructs {studs[0].name}.')
                return True
        # Red Hand
        if 'Paper Soldiers' in u.loadout and not any(m.alive() for m in self.minions if m.owner is u and m.kind_minion == 'paper') \
                and not struck and not u.S('Sealed') and (not pressed or u.F < g) and u.F >= TUNE['paper_cost'] \
                and not (TUNE['paper_cost'] and u.once['paper']):
            u.F -= TUNE['paper_cost']
            u.once['paper'] = 1
            self.minions = [m for m in self.minions if not (m.owner is u and m.kind_minion == 'paper')]
            self.minions.append(make_minion(u, 'paper', 3 if u.has('Paper Soldiers A') else 2, Def=7, T=u.T, guard=2, edge=1, thr=999))
            use(u, 'Paper Soldiers')
            self.L(f'    {u.name} folds paper soldiers.')
            return True
        if 'Arm the Hand' in u.loadout and not u.once['arm'] and pressed and u.F < g:
            best = max([p for p in self.pcs if p.alive() and p is not u and band(p, u) <= 1 and p.reach == 0],
                       key=lambda p: p.F, default=None)
            if best is not None:
                u.once['arm'] = 1
                best.Edge += 1
                use(u, 'Arm the Hand')
                self.L(f'    {u.name} shapes a blade for {best.name}: +1 damage.')
                return True
        if 'Fall of Stone' in u.loadout and self.lit(u) and not u.once['unmake'] and u.F >= 4 and band(u, t) <= 2 and not u.S('Sealed'):
            u.F -= 4
            u.once['unmake'] = 1
            dmg = u.T + (u.will or 1)
            u.will = 1
            use(u, 'Fall of Stone')
            self.L(f'    {u.name}: Fall of Stone around {t.name}, {dmg} damage ignoring Armor.')
            for o in self.burst(u, t):
                self.damage(o, dmg, u, area=True)
                self.status(o, 'Prone')
                self.status(o, 'Immobile')
            return True
        # Word-Smith
        if not TUNE['art_press'] and 'BREAK' in u.loadout and TUNE['art_review'] and pressed and not struck and u.F < g and not t.mob and not u.S('Sealed') \
                and band(u, t) <= 2 and (t.armor() > 0 or not u.once[('disarm', id(t))]):
            use(u, 'BREAK')
            r, _ = self.attack_roll(u, t, 0, True)
            if r + u.hit + (u.will or 0) >= t.defense(u):
                if t.armor() > 0:
                    t.Armor = max(0, t.Armor - (2 if u.has('BREAK A') else 1))
                else:
                    u.once[('disarm', id(t))] = 1
                    t.Edge = max(0, t.Edge - 1)
                self.L(f'    {u.name}: BREAK. {t.name} has Armor {t.armor()} and Edge {t.Edge}.')
            return True
        # The Refined
        if not TUNE['lies_free'] and 'Double' in u.loadout and getattr(u, 'doubles', 0) == 0 and pressed and not struck and u.F < g:
            u.doubles = 2 if u.has('Double A') else 1
            use(u, 'Double (summon)')
            self.L(f'    {u.name} summons an illusory double.')
            return True
        if 'Contract' in u.loadout and TUNE['art_review'] and (u.once['contract_t'] != self.turn_id if TUNE['lies_free'] else pressed and u.F < g):
            big = [e for e in self.enemies(u) if not e.mob and not u.once[('contract', id(e))] and band(u, e) <= 2]
            if big:
                e = max(big, key=lambda x: (x.kind == 'Legend', x.kind == 'elite', x.maxHP))
                u.once[('contract', id(e))] = 1
                u.once['contract_t'] = self.turn_id
                front = next((p for p in self.pcs if p.alive() and p is not u and p.path == 'Iron'), None)
                named = min([p for p in self.pcs if p.alive() and p is not front] or [u], key=lambda p: p.HP + p.vig)
                e.term = (named, 2 if u.has('Contract B') else 1)
                e.term_by = u
                use(u, 'Contract')
                self.L(f'    {u.name} names a term to {e.name}: it must not attack {named.name}.')
                return not TUNE['lies_free']
        if 'Contract' in u.loadout and not TUNE['art_review'] and not u.once['contract']:
            big = [e for e in self.enemies(u) if not e.mob]
            if big:
                u.once['contract'] = 1
                e = max(big, key=lambda x: (x.kind == 'Legend', x.kind == 'elite', x.maxHP))
                if e.T < u.T or self.rng.random() < 0.5:
                    e.contract = True
                    e.term_by = u
                    self.L(f'    {u.name} names a term to {e.name}: it agrees.')
                else:
                    self.L(f'    {u.name} names a term to {e.name}: it refuses.')
                use(u, 'Contract')
                return True
        if 'House of Mirrors' in u.loadout and self.lit(u) and not u.once['unmake'] and u.F >= 4 and not u.S('Sealed'):
            close = [e for e in self.enemies(u) if band(e, u) <= 1]
            if len(close) >= 2:
                u.F -= 4
                u.once['unmake'] = 1
                for e in close:
                    e.F = max(0, e.F - 1)
                    e.mirrored = u
                u.will = 1
                use(u, 'House of Mirrors')
                self.L(f'    {u.name}: House of Mirrors. Foes within Short strike at the nearest creature.')
                return True
        return False

    def kindle(self, u):
        if u.path != 'Breath' or u.F < 2:
            return False
        if TUNE['one_mechanic'] and (u.disc != 'Halo-Bearer' or TUNE['halo'] == 'self'):
            return False  # Kindle is the Halo-Bearer's own now
        less = u.disc == 'Halo-Bearer' and (not TUNE['one_mechanic'] or TUNE['kindle_less'])  # 1 less Flame a Kindle
        if u.disc == 'Iron Monk':
            if TUNE['breath_review'] and u.vigmax - u.vig >= 2 and u.HP < u.maxHP * 0.7:
                n = min(u.F, (u.vigmax - u.vig + 1) // 2)
                u.F -= n
                got = min(u.vigmax - u.vig, 2 * n)
                u.vig += got
                self.gain_halo(u)
                use(u, 'Kindle (self)')
                self.L(f'    {u.name} kindles their own breath: +{got} vigor for {n} Flame.')
                return True
            if u.vig < u.vigmax and u.HP < u.maxHP * 0.7 and not TUNE['breath_review']:
                u.F -= 2
                u.vig = min(u.vigmax, u.vig + u.T)
                use(u, 'Kindle (self)')
                self.L(f'    {u.name} kindles their own breath: +{u.T} vigor.')
                return True
            return False
        best = None
        for p in self.pcs:
            if p is u or not p.alive() or band(p, u) > 2:
                continue
            tt = self.pick_target(p)
            if tt is None:
                continue
            short = self.guard_vs(p, tt) - (p.F + fpt(p.T) + 2)
            if 0 < short <= u.F + less:
                best = (p, short)
                break
        if best:
            p, n = best
            cost = max(1, n - 1) if less else n
            u.F -= cost
            self.add_flame(p, n)
            self.gain_halo(u)
            if u.has('Shared Flame') and TUNE['shared_flame'] == 'kindle':
                self.gain_halo(p)
                if u.T >= 2:
                    p.vig = min(p.vigmax, p.vig + u.T)
            use(u, 'Kindle')
            self.L(f'    {u.name} kindles {p.name}: +{n} Flame for {cost}.')
            return True
        return False

    # ----------------------------------------------------------- foe turn
    def shouted_down(self, f):
        """Shout Down: a clash of wills cancels f's Signature; a stand-off cancels it too."""
        w = f.F
        ws = next((p for p in self.enemies(f) if TUNE['art_review'] and p.has('Shout Down') and self.interrupt_free(p)
                   and p.F + self.ct(p) + (p.will or 0) >= w + self.ct(f)), None)
        if ws is None:
            return False
        self.spend_interrupt(ws)
        ws.F -= max(0, w + self.ct(f) - self.ct(ws) - (ws.will or 0))
        self.gain_halo(ws)
        use(ws, 'Shout Down')
        self.L(f'    {ws.name} shouts it down: the Signature is cancelled.')
        ws.will = 1
        return True

    def rooted(self, t):
        return any(m.alive() and m.disc == 'The Master' and m.halo >= 3 and (m is t or (m.T >= 3 and TUNE['breath_rungs'] and at_close(m, t)))
                   for m in self.pcs)

    def bleed(self, f, n=1):
        """Bleeding: 1 damage for each action spent or interrupt used. Armor doesn't reduce it."""
        if f.S('Bleeding') and f.alive():
            use(f, 'Bleeding')
            self.damage(f, n)

    def bleed_action(self, f):
        """A bleeding foe's Press or Strike on its own turn: at most the two actions it has. A hero pays for the action before."""
        if f.side == 'pc' and f.S('Bleeding') and f.on_turn and f.bled < 2:
            f.bled += 1
            if f.bled > 1:
                self.bleed(f)
        if f.side == 'foe' and f.S('Bleeding') and f.on_turn and f.bled < 2:
            f.bled += 1
            self.bleed(f)

    def settle_wounds(self):
        """What heroes' interrupts cost them while Bleeding, once the turn they answered is over."""
        for p in self.pcs:
            n, p.bleed_due = p.bleed_due, 0
            if n:
                self.bleed(p, n)

    def open_wound(self, u):
        """Open Wound: Free, so it comes first, while there's HP to spare."""
        if 'Open Wound' in u.loadout and not u.S('Bleeding') and u.HP + u.vig > max(TUNE['wound_bind'] + 2, u.maxHP * TUNE['wound_open']):
            self.status(u, 'Bleeding', 99, src=u)
            if u.S('Bleeding'):
                u.own_wound = True
                use(u, 'Open Wound')
                self.L(f'    {u.name} opens a wound.')

    def pc_turn(self, u):
        """A hero's turn, and the damage from Bleeding for the last action, or for actions that weren't a Press or a Strike."""
        u.bled, u.on_turn = 0, True
        acts = 0 if u.S('Stunned') else 1 if u.S('Dazed') else 2
        self.pc_acts(u)
        u.on_turn = False
        if u.S('Bleeding') and u.alive():
            spent = acts if self.enemies(u) else min(acts, u.bled)
            if spent > max(0, u.bled - 1):
                self.bleed(u, spent - max(0, u.bled - 1))
        self.settle_wounds()

    def foe_turn(self, f):
        """One turn, and the damage from Bleeding for actions that weren't a Press or a Strike."""
        f.bled, f.on_turn = 0, True
        acts = 0 if f.S('Stunned') else 1 if f.S('Dazed') else 2
        self.foe_acts(f)
        f.on_turn = False
        if f.S('Bleeding') and f.bled < acts:
            self.bleed(f, acts - f.bled)
        self.settle_wounds()

    def foe_acts(self, f):
        self.turn_id += 1
        acts = self.start_turn(f)
        f.acted = True
        if not f.alive():
            return
        if f.S('Disarmed') and acts > 0:
            self.rearm(f)
            acts -= 1
        self.L(f'  {f.name} (' + (f'{f.bodies} bodies' if f.mob else f'HP {max(0, f.HP)}/{f.maxHP}') + f', Flame {f.F}' +
               (f', {", ".join(sorted(k for k in f.st if not k.startswith("_")))}' if f.st else '') + ')')
        if self.R['foe_text']:
            if f.kind == 'Legend' and f.phase == 2 and f.HP <= f.maxHP // 4:
                self.foe_phase(f, 3)
            self.foe_start(f)
            if not f.alive():
                return
        pcs = self.enemies(f)
        if not pcs:
            return
        # pick a target: Hatred first, then the nearest, at random among them
        if f.S('Hatred') and f.hated is not None and f.hated.alive():
            t = f.hated
        elif TUNE['counter_pull'] == 'must' and TUNE['edge_review'] and any(getattr(p, 'perfect_counter', False) and getattr(p, 'challenged', None) is f for p in pcs):
            # Perfect Counter: the challenged foe must attack the Duellist if it can
            t = next(p for p in pcs if getattr(p, 'perfect_counter', False) and p.challenged is f)
        else:
            sane = [p for p in pcs if not getattr(p, 'perfect_counter', False)] if TUNE['counter_pull'] == 'avoid' else pcs
            sane = sane or pcs
            dmin = min(band(f, p) for p in sane)
            near = [p for p in sane if band(f, p) <= max(dmin, f.reach) + (1 if self.R['gm'] == 'focus' else 0)]
            if self.R['gm'] == 'focus':
                t = min(near, key=lambda p: (p.HP + p.vig, p.defense()))
            else:
                t = self.rng.choice(near)
        if getattr(f, 'term', None) is not None:
            named, left = f.term  # Contract: attack someone else, or break it and be Exposed
            f.term = (named, left - 1) if left > 1 else None
            if t is named:
                rest = [p for p in pcs if p is not named and band(f, p) <= max(f.reach, 1)]
                if rest:
                    t = min(rest, key=lambda p: band(f, p))
                    self.L(f'    {f.name} keeps to its contract and turns to {t.name}.')
                else:
                    self.L(f'    {f.name} breaks its contract.')
                    self.status(f, 'Exposed', 2, src=getattr(f, 'term_by', None))
                    f.term = None
        if getattr(f, 'mirrored', None) is not None:
            # House of Mirrors: it attacks the nearest creature instead, friend or foe
            near = [x for x in self.pcs + self.minions + self.foes if x.alive() and x is not f]
            if near:
                dm = min(band(f, x) for x in near)
                t = self.rng.choice([x for x in near if band(f, x) == dm])
                self.L(f'    House of Mirrors: {f.name} lashes out at {t.name}.')
        if f.ftags.get('bounty') and not hasattr(f, 'bounty_target'):
            f.bounty_target = t
        f.st.pop('Concealed', None) if band(f, t) <= f.reach + 1 else None
        if TUNE['tenets'] == 'law' and any(w.has('Tenets') for w in self.pcs if w.alive()) and not f.guilty:
            # the Wall's tenets: the GM rules the foe guilty once it attacks someone weaker or helpless
            if t.disc != 'Wall of Throne' and (t.half_hp() or t.S('Stunned') or t.S('Prone') or self.rng.random() < 0.3):
                f.guilty = True
                self.L(f'    {f.name} breaks one of Ithiel\'s tenets: Guilty.')
        # signature
        sig_strike = False
        if self.R['foe_text']:
            if self.again is f and not self.shouted_down(f):  # Praman Nand's last breath
                self.again = None
                self.foe_area(f, self.caught(f, f.fx['sig']), f.F, 'Signature')
                f.F = 0
            if getattr(f, 'sig_ready', False) and not f.once['sig'] and acts > 0 and self.sig_worth(f):
                self.foe_signature(f, t)
                drop_halo(f)
                acts -= 1
                sig_strike = bool(f.fx['sig'].get('dmg'))  # it was this turn's Strike
            if not f.alive():
                return
            if not t.alive():
                pcs = self.enemies(f)
                if not pcs:
                    return
                t = min(pcs, key=lambda p: band(f, p))
        elif getattr(f, 'sig_ready', False) and not f.once['sig'] and f.F >= 3 and acts > 0:
            f.once['sig'] = 1
            if self.builds_halo(f):
                self.metrics['foe_sig_halo'] += f.halo >= 6
                low = 5 if f.halo >= 10 else 0
                if TUNE['sig_halo'] == 'before':
                    f.halo = low
                else:
                    f.sig_low = low
            sig = f.ftags['signature']
            self.L(f'    ** {f.name} uses its Signature: {sig["text"].split(":")[0].strip("- *")} **')
            tg = [p for p in pcs if band(p, t) <= 1] if sig['area'] else [t]
            w = f.F
            if self.shouted_down(f):
                tg = []
            elif sig['area']:
                tg = self.swallow(f, tg)
            for p in tg:
                self.strike(f, p, wager=w, exposed=True, single=False, area=True, label='Signature')
                for s in sig['st']:
                    if p.alive():
                        self.status(p, s, 2 if 'Vulnerable' in s else 1)
            f.F = 0
            drop_halo(f)
            acts -= 1
        kept_out = False
        go = f.go
        text = self.R['foe_text']
        press, strike = (self.foe_press, self.foe_strike) if text else (self.press, self.strike)
        hang = text and self.hangs(f)
        free, slip = not f.moved, go.get('slip', 0) if f.once['slip_r'] != self.round else 0  # once a round
        f.once['slip_r'] = self.round
        if go.get('keeps') and acts >= 2 and free and not go['leaves'] and at_close(f, t) and any(o is not f and o.alive() and at_close(o, t) for o in self.foes) \
                and self.back_off(f, 1):  # someone else holds the hero there, so it's worth a Withdraw
            acts -= 1
            free = False
            f.moved = True
            if not f.alive() or acts <= 0:
                return
        if go and not f.moved and band(f, t) > f.reach:
            free = False
        if not f.moved and band(f, t) > f.reach and not hang:
            if not self.foe_step(f, t):
                # the pillar is in the way: go for someone it doesn't cover, if there is anyone
                kept_out = True
                rest = [p for p in pcs if self.pillar_over(p) is None]
                if rest:
                    t = min(rest, key=lambda p: band(f, p))
                    if band(f, t) > f.reach:
                        kept_out = not self.foe_step(f, t)
                    else:
                        kept_out = False
            acts -= self.pay_tax(f)
            self.check_ready(f)
            if TUNE['iron_review'] and f.alive():
                b = next((p for p in pcs if p.alive() and p.has('Brace') and at_close(p, f)), None)
                if b is not None:
                    self.brace(f, b)
        if kept_out:
            self.add_flame(f, 1)  # nothing to hit: it Gathers
            self.end_turn(f)
            return
        while slip and f.alive() and band(f, t) > f.reach and not f.S('Immobile') and self.foe_step(f, t):
            slip -= 1
        attacks = self.R['mob_attacks'] if f.mob else 9
        pressed, struck = False, sig_strike
        while acts > 0 and attacks > 0 and t.alive() and f.alive():
            if hang and not (self.foe_toll(f) or band(f, t) <= f.reach):
                break
            if hang and f.once['toll'] == self.turn_id and band(f, t) > f.reach:
                acts -= 1
                if f.once['tolled'] == self.turn_id:
                    break
                f.once['tolled'] = self.turn_id
                continue
            if band(f, t) > f.reach:
                if f.S('Immobile') or f.held_by is not None:
                    break
                run_up = go.get('charge') and band(f, t) == 1
                if not self.foe_step(f, t):
                    break
                self.check_ready(f)
                if not f.alive():
                    break
                if not pressed and f.reach == 0 and self.brace(f, t):
                    pressed = True
                    attacks -= 1
                    acts -= 1 + self.pay_tax(f)
                    continue
                if at_close(f, t) and not pressed and f.reach == 0:
                    self.L(f'    {f.name} Rushes {t.name}.')
                    if self.R.get('rush'):
                        press(f, t, boons=1)
                        f.def_until_turn -= 2  # Overextended
                    else:
                        press(f, t)
                    pressed = True
                    attacks -= 1
                    if run_up and f.alive() and t.alive() and f.F >= max(1, self.guard_vs(f, t)):  # its Rush and Strike are one action
                        strike(f, t)
                        self.gate_strike(f, t)
                        struck = True
                acts -= 1 + self.pay_tax(f)
                continue
            self.check_ready(f)  # it attacks a Ready character from within reach
            if not f.alive():
                break
            if f.held_by is not None and f.held_by.alive() and f.held_by is not t:
                t = f.held_by
            g = self.guard_vs(f, t)
            ex = t.S('Exposed') or text and self.opens(f, t)
            if text:
                did = self.foe_special(f, t, struck)
                if did:
                    struck = struck or did == 'strike'
                    attacks -= did == 'strike'
                    acts -= 1
                    continue
            gm = f.ftags.get('gambits')
            if not struck and gm and f.F < g:
                cost, sts, line = gm[0]
                if f.F >= cost and not t.S(sts[0]):
                    f.F -= cost
                    r, _ = self.attack_roll(f, t)
                    if self.rooted(t):
                        self.L(f'    {f.name}\'s gambit on {t.name} fails against Rooted Mountain.')
                    elif r >= t.defense(f):
                        self.L(f'    {f.name} uses a gambit ({line.split(":")[0].strip("- *")}) on {t.name}: {r}, hit.')
                        for s in sts:
                            if s in ('Hatred',):
                                continue
                            self.status(t, s, 1)
                    else:
                        self.L(f'    {f.name} uses a gambit on {t.name}: {r}, miss.')
                        self.opening(t, f, 'gambit')
                        f.F = max(0, f.F - 1)
                    struck = True
                    attacks -= 1
                    acts -= 1
                    continue
            if not struck and (f.F >= g or ex) and (pressed or f.F >= g + 2 or f.mob or acts == 1 or ex):
                if f.ftags.get('area_strike') or (f.kind == 'mob' and False):
                    tg = self.swallow(f, [p for p in pcs if p.alive() and at_close(p, t)])
                    w = f.F
                    for p in tg:
                        if w >= self.guard_vs(f, p):
                            self.strike(f, p, wager=w, single=False, area=True)
                    f.F = 0
                    self.gate_strike(f, t)
                else:
                    if self.clash_risk(f, t, f.F) and not ex and not pressed:
                        pass
                    else:
                        strike(f, t, **({} if text else {'twin': f.ftags.get('twin', False)}))
                        self.gate_strike(f, t)
                struck = True
                attacks -= 1
                acts -= 1
                continue
            if not pressed:
                press(f, t)
                pressed = True
                attacks -= 1
                acts -= 1
                continue
            break
        if go and f.alive():
            if go['steps'] and not f.S('Prone') and any(p.alive() and at_close(p, f) for p in self.pcs + self.minions):
                self.back_off(f, 1)
                free = False
            if go['keeps']:  # what's left of its movement, as far as it can still shoot
                self.back_off(f, (free and not (self.held(f))) + slip, f.reach)
            elif slip:
                self.back_off(f, slip)
        # phase 3 escape
        self.end_turn(f)

    # ----------------------------------------------------------- the round
    def order(self):
        pcs = [p for p in self.pcs if p.alive()]
        pcs += [m for m in self.minions if m.kind_minion == 'lieut']  # a turn of its own, later in the round
        fturns = []
        for f in self.foes:
            fturns += [f] * f.turns
        # spread repeated turns (elites and Legends) through the round
        spread = []
        groups = defaultdict(list)
        for f in fturns:
            groups[id(f)].append(f)
        while any(groups.values()):
            for k in list(groups):
                if groups[k]:
                    spread.append(groups[k].pop())
        seq = []
        i = j = 0
        while i < len(pcs) or j < len(spread):
            if i < len(pcs):
                seq.append(pcs[i]); i += 1
            if j < len(spread):
                seq.append(spread[j]); j += 1
        late = [f for f in seq if getattr(f, 'last_in', 0) == self.round]  # Slow Time
        return [f for f in seq if getattr(f, 'last_in', 0) != self.round] + late

    def fight_start(self, p):
        """Choices the eight newer Disciplines make as the fight starts."""
        big = [f for f in self.foes if not f.mob] or self.foes
        if p.disc == 'Duellist' and big:
            p.challenged = max(big, key=lambda f: (f.kind == 'Legend', f.kind == 'elite', f.maxHP))
        if p.disc == 'The Hunter' and TUNE['edge_review']:
            p.school = TUNE['school']
            if p.school == 'Panther':
                p.st['Concealed'] = 99
            if p.school == 'Scorpion' and self.foes:  # a trap where the first foe will step
                near = [f for f in self.foes if band(p, f) <= 2] or self.foes
                f = min(near, key=lambda x: band(p, x))
                use(p, 'Scorpion trap')
                self.L(f"    {f.name} walks into {p.name}'s trap.")
                self.damage(f, max(0, p.Edge - f.armor()), p)
                self.status(f, 'Immobile', src=p)
        if TUNE['wall_kit'] and p.oath_of() and TUNE['ground'] and TUNE['lone_wall']:
            self.swear(p)
        elif TUNE['wall_kit'] and p.oath_of() and TUNE['wall'] == 'self':
            # the ground the foes stand on, where the fight will be (before lone_wall: the ally who fights at Close, or alone the ground halfway)
            near = min((f.pos for f in self.foes), key=lambda b: abs(b - p.pos), default=p.pos)
            p.post = near if TUNE['lone_wall'] else next((q for q in sorted(self.pcs, key=lambda q: (q.reach, q.maxHP)) if q is not p), (p.pos + near) // 2)
        elif TUNE['wall_kit'] and p.has('Oath of Service'):
            p.sworn = sorted((q for q in self.pcs if q is not p), key=lambda q: (q.maxHP, q.Def))[:2 if p.has('Oath of Service A') else 1]
            for q in p.sworn:
                q.sworn_b = int(TUNE['oath'] == 'defense') + p.has('Oath of Service B')
        if p.has('Prepared Ground') and TUNE['traps']:
            for _ in range(2 if p.has('Prepared Ground A') else 1):
                self.lay_trap(p, 2, 'Prepared Ground')
            if p.has('Prepared Ground B') and TUNE['trap_dmg'] == 'edge':
                for q in self.pcs:
                    q.prepared = True
        if p.disc == 'The Master':
            others = [q for q in self.pcs if q is not p]
            rank = sorted(others, key=lambda q: ({'Edge': 0, 'Iron': 1}.get(q.path, 2), -q.Edge))
            p.students = rank[:9 if p.has('Second Student mastery') else 3 if p.has('Second Student A') and TUNE['master'] == 'self' else 2 if p.has('Second Student') else 1]
        if p.has('Impatient'):
            p.F += 2
            if p.has('Impatient B'):
                p.halo = max(p.halo, 1)
        if p.has('Turf'):  # only the frozen teammates still have it: You'll Pay for That took its place
            p.turf = self.rng.random() < 0.5  # a fight on ground the Boss has claimed (the old text)
            near = min((f.pos for f in self.foes), key=lambda b: abs(b - p.pos), default=p.pos)
            p.turf_at = (p.pos + near) // 2  # the claimed band: this one and the ones touching it
        if p.has('Shape Weapon'):
            mel = [q for q in self.pcs if q is not p and q.reach == 0] or [p]
            max(mel, key=lambda q: q.Edge).Edge += 1
        p.doubles = 0

    def run(self, maxr=12):
        for p in self.pcs:
            p.first_curse = False
            p.circle_round = -1
            p.oath = None
            p.pressed_twice = False
            p.struck_this_turn = lambda: False
            if p.has('One More Cup') and (p.has('Bottomless Cup') or self.rng.random() < 0.5):
                p.F += 1
                p.first_curse = True
                use(p, 'One More Cup')
            if p.has('Clan Initiate'):
                p.st['Concealed'] = 99
            self.fight_start(p)
        for f in self.foes:
            f.first_curse = False
            f.circle_round = -1
            f.oath = None
            f.acted = False
        self.L('Positions: the party at band 0; ' + ', '.join(f'{f.name} at {f.pos}' for f in self.foes) + '.')
        for p in self.pcs:  # Cut Before the Bow: move two bands and Strike, ignoring Guard, before the first round
            p.opener = False
            if self.R['sheathe'] and p.has('Cut Before the Bow') and p.alive():
                t = self.pick_target(p)
                for _ in range(2):
                    if t is not None and band(p, t) > p.reach:
                        self.move_toward(p, t)
                if t is not None and band(p, t) <= p.reach and p.F >= 1:
                    p.pressed, p.press_hits, p.press_target = False, 0, None
                    self.L(f'  {p.name}: Cut Before the Bow.')
                    use(p, 'Cut Before the Bow')
                    self.strike(p, t, ignore_guard=True)
                    p.opener = True
        for r in range(1, maxr + 1):
            self.round = sim.NOW[0] = r
            for f in self.foes:
                f.int_left = {'elite': 1, 'Legend': len(self.pcs)}.get(f.kind, 0)
            for p in self.pcs:
                p.fold_left = 2 if p.has('Fold Away mastery') and self.R['outliers'] == 'old' else 1
            self.L(f'\n**Round {r}**')
            for u in self.order():
                if not u.alive():
                    continue
                if u.kind_minion == 'lieut':
                    if u.turns > 1 or not TUNE['lieut_acts'] and not u.owner.alive() and u.turned != r:  # it acts on the Boss's turn
                        self.lieut_turn(u, u.owner)
                elif u.side == 'pc':
                    self.pc_turn(u)
                    if getattr(u, 'extra_turn', False) and u.alive():
                        u.extra_turn = False
                        self.L(f'  {u.name} takes the extra turn from Royalty Has No Steps.')
                        u.rhns_free = True
                        self.pc_turn(u)
                    u.acted_round = r
                else:
                    self.foe_turn(u)
                if not any(f.alive() for f in self.foes):
                    return r, True
                if not any(p.alive() for p in self.pcs):
                    return r, False
        return maxr, None


LOADOUT_COST = {'Judgment': 0, 'Shield Wall': 0, 'Petal Shield': 0, 'Arrest': 3, 'Blossoming Fire': 0,
                'Twin Soul Form': 0, 'Aguray Mat': 0, 'Ten Thousand Places': 0, 'Draw and Cut': 0,
                'Through the Guard': 0, 'Bottle to the Head': 0, 'Pankration Hold': 3, 'Artless Strike': 3,
                'Mockery': 1, 'Hundred Fists': 0, 'The Beetle Cuts the Lion': 0, 'Royalty Has No Steps': 0,
                'Blink Strike': 0, 'Haste': 0, 'Fold': 0, 'Slow Time': 3, 'Space Cut': 0, 'Pocket of Now': 0,
                'Hasten': 0, 'Bloody Charge': 0, 'Belligerent Oath': 0, 'Open Wound': 0, 'Cleave Bone': 0, 'Sever Rock': 0,
                'Terrible Sight': 0, "Knight's Fury": 0, 'Bring It Down': 2, 'Paralysing Dose': 2, 'Black Lotus': 0,
                'Four Knives': 0, 'Pack': 0, "Wasp's Eye": 0, 'Wrong Meridian': 2, 'Set the Bone': 0,
                'Vigor Wash': 0, 'Flame Lance': 0, 'Stop the Heart': 4, 'Close the Channel': 3, 'Still the Heart': 4, 'Re-align': 0, 'Rekindle': 2,
                'PERISH': 0, 'BURN': 0, 'FALL': 3, 'SILENCE': 2, 'SHATTER': 0, 'House of Mirrors': 4, 'BREAK': 0,
                'Distance Cut': 0, 'Blade of the Self': 0, 'Shared Stillness': 3, 'Held Instant': 3, 'Annihilation': 4,
                'Unmake the Body': 4}
ONCE = {'Ten Thousand Places', 'Aguray Mat', 'Through the Guard', 'The Beetle Cuts the Lion', 'Royalty Has No Steps',
        'Pocket of Now', 'Hasten', 'Terrible Sight', "Wasp's Eye", 'Annihilation', 'Unmake the Body', 'House of Mirrors'}


def build_party(name, T):
    return [mk(T) for mk in PARTIES[name]]


def build_foes(enc, foes, players=4):
    out = []
    for name, n in enc:
        for i in range(n):
            tag = f' {"ABCDEFGH"[i]}' if n > 1 else ''
            if 'Sweetie' in name:
                tag = [' (Sweetie Pie)', ' (Honey Bunch)'][i] if n == 2 else tag
            f = make_foe(foes[name], players, tag)
            f.G += sim.FOE_GUARD
            if not f.mob:
                f.HP = f.maxHP = round(f.maxHP * sim.FOE_HP)
            if 'Sweetie' in name:
                f.name = ['Sweetie Pie', 'Honey Bunch'][i] if n == 2 else f.name
            if name in ('Blue Bellied Meng and Red Tusked Saar',):
                f.name = ['Blue Bellied Meng', 'Red Tusked Saar'][i] if n == 2 else f.name
            if name == 'KILL BOSS':
                f.HP = f.maxHP = (f.HP + 1) // 2  # leaves the fight once bloodied
            out.append(f)
    return out


STRIP = set()  # ablation: features to take away from every character ('Declare', 'Feint' or a feat name)


def one_fight(party, label, foes_db, seed=None, rules=RULES, log=False, party_tier=None):
    rng = random.Random(seed)
    enc = next(e for e in ENCOUNTERS if e[0] == label)
    T = party_tier or enc[1]
    LOG.on = log
    LOG.lines = []
    pcs = build_party(party, T)
    for p in pcs:
        p.G += sim.PC_GUARD
        p.HP = p.maxHP = round(p.maxHP * sim.PC_HP)
        for k in STRIP:
            p.feats.pop(k, None)
            if k in p.loadout:
                p.loadout.remove(k)
        p.no_declare = 'Declare' in STRIP
        p.no_universal = 'Feint' in STRIP
    fs = build_foes(enc[3], foes_db)
    fight = Fight(pcs, fs, rng, rules)
    random.seed(seed)
    r, w = fight.run()
    for p in pcs:
        drop_halo(p)
        HALO_END[p.name] = p.halo
    return fight, r, w


def scale(N=400, rules=RULES, parties=('templates', 'custom'), quiet=False, encounters=None):
    foes_db = load_foes()
    rows = []
    for party in parties:
        for label, T, budget, enc in ENCOUNTERS:
            if encounters and label not in encounters:
                continue
            W, R, H, HW = 0, [], [], []
            HALO_END.clear()
            agg = defaultdict(list)
            cnt = Counter()
            for i in range(N):
                f, r, w = one_fight(party, label, foes_db, seed=i, rules=rules)
                W += w is True
                R.append(r)
                H.append(sum(max(0, p.HP) for p in f.pcs) / sum(p.maxHP for p in f.pcs))
                if w is True:
                    HW.append(H[-1])
                for k in ('options', 'core', 'gambits', 'loadout_opts', 'triggers', 'int_ready'):
                    agg[k] += f.metrics.get(k, [])
                cnt['sigs'] += sum(f.metrics['sig_used'].values())
                for k in ('declares', 'clashes', 'scars', 'defeats', 'pc_turns', 'interrupt_prompts'):
                    cnt[k] += f.metrics[k]
                cnt['rounds'] += r
            m = lambda k: st.mean(agg[k]) if agg[k] else 0
            row = dict(party=party, label=label, T=T, budget=budget, win=W / N, rounds=st.mean(R), hp=st.mean(H), hp_won=st.mean(HW) if HW else 0,
                       opts=m('options'), core=m('core'), gamb=m('gambits'), lo=m('loadout_opts'), trig=m('triggers'),
                       intr=m('int_ready'), **{k: cnt[k] / N for k in ('sigs', 'declares', 'clashes', 'scars', 'defeats')},
                       int_per_round=cnt['interrupt_prompts'] / max(1, cnt['rounds']),
                       declare_share=cnt['declares'] / max(1, cnt['pc_turns']))
            rows.append(row)
            if not quiet:
                print(f"{party:9s} {label:28s} T{T} {budget:8s} win {row['win']:4.0%} {row['rounds']:4.1f}r HP {row['hp']:4.0%}"
                      f" | opts {row['opts']:4.1f} = core {row['core']:.1f} + gambits {row['gamb']:.1f} + loadout {row['lo']:.1f}"
                      f" | events/turn {row['trig']:.1f} | interrupts ready per enemy Strike {row['intr']:.1f}"
                      f" | sig {row['sigs']:.2f} clash {row['clashes']:.1f} scar {row['scars']:.1f} down {row['defeats']:.1f}")
    return rows


# What each level of fight aims for (foes.md, "Building a fight"; agreed with Ethan, December 2026):
# the share of fights won, and the least and most of its HP the party has left, on average, when it wins.
TARGETS = {'Easy': (1.0, 0.75, 1.0), 'Standard': (0.95, 0.5, 0.75), 'Hard': (0.8, 0.25, 0.5), 'Deadly': (0.7, 0.0, 0.25)}


def targets(N=400):
    rows = scale(N, quiet=True)
    print('Won, and HP left in the fights won. Target in brackets.')
    for level, (win, lo, hi) in TARGETS.items():
        at = [r for r in rows if r['budget'].split()[0] == level]
        if not at:
            print(f'\n{level}: no sample fights')
            continue
        print(f"\n{level}: won {st.mean(r['win'] for r in at):.0%} ({win:.0%}), HP left {st.mean(r['hp_won'] for r in at):.0%} ({lo:.0%} to {hi:.0%})")
        for r in at:
            print(f"  T{r['T']} {r['label']:28s} {r['party']:9s} won {r['win']:4.0%}  HP left {r['hp_won']:4.0%}  {r['rounds']:.1f} rounds")


VARIANTS = {
    'current rules': {},
    'old: one interrupt every turn': dict(pc_interrupts='turn'),
    'old: Signature at Halo 10': dict(signature_halo=10),
    'old: seven shared gambits': dict(gambits='all'),
    'old: Declare is a choice': dict(declare='choice'),
    'old: outliers unfixed': dict(outliers='old'),
    'old: Scar every fight': dict(scar_ready=1.0),
    'no Halo gate on big powers': dict(nuke_halo=0),
    'old: stat-block foes': dict(foe_hp=1.0, foe_hit_T=0, foe_edge_T=0),
    'first playtest rules': dict(pc_interrupts='turn', signature_halo=10, gambits='all', declare='choice',
                                 outliers='old', scar_ready=1.0, nuke_halo=0, foe_hp=1.0, foe_hit_T=0, foe_edge_T=0),
    'no Scars': dict(scar=False),
    'GM focuses the most hurt': dict(gm='focus'),
    # December 2026 rules update (clash margin, Rush, basic actions, cover, Difficult, Halo cooling)
    'before the December update': dict(clash_rule='old', rush=False, basic=False, halo_carry=False, shaken=False, legend_window=False),
    'old: clashes add Tier': dict(clash_tier=True),
    'old: clash bids the whole pool': dict(clash_rule='old'),
    'no Rush trade-off': dict(rush=False),
    'no Guard Up, Gather, Ready or Aim': dict(basic=False),
    'no Halo carried between fights': dict(halo_carry=False),
    'no shaken foes': dict(shaken=False),
    'old: foes don\'t build Halo': dict(foe_halo=False),
    'ranged foes in light cover': dict(cover_foes=1),
    'ranged foes in heavy cover': dict(cover_foes=2),
    'ranged characters on both sides in light cover': dict(cover_foes=1, cover_pcs=1),
    'Difficult ground: Sprint to leave (current)': dict(difficult='leave'),
    'Difficult ground: Sprint to enter (old)': dict(difficult='enter'),
    # open proposals
    'Guard floor 1 against Presses': dict(guard_floor=1),
    'Guard floor = Tier against Presses': dict(guard_floor='tier'),
    'old: Legends clear fresh statuses': dict(legend_window=False),
    'Halo 6+ counts one Tier higher for Scale': dict(halo_tier=True),
}


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args[0] == 'list':
        for e in ENCOUNTERS:
            print(e[1], e[2], e[0])
    elif args[0] == 'log':
        party = args[3] if len(args) > 3 else 'templates'
        seed = int(args[2]) if len(args) > 2 else 1
        f, r, w = one_fight(party, args[1], load_foes(), seed=seed, log=True)
        print('\n'.join(LOG.lines))
        print(f'\nResult: {"party wins" if w else "party loses" if w is False else "unfinished"} in {r} rounds.')
        for k, v in STATS.items():
            print(k, dict(v))
    elif args[0] == 'scale':
        scale(int(args[1]) if len(args) > 1 else 400)
    elif args[0] == 'targets':
        targets(int(args[1]) if len(args) > 1 else 400)
    elif args[0] == 'variants':
        N = int(args[1]) if len(args) > 1 else 300
        pick = args[2:]
        for name, v in VARIANTS.items():
            if pick and not any(k.lower() in name.lower() for k in pick):
                continue
            HALO_END.clear()
            print('==', name)
            scale(N, rules=dict(RULES, **v))
    elif args[0] == 'usage':
        N = int(args[1]) if len(args) > 1 else 200
        STATS.clear()
        scale(N, quiet=True)
        for k, v in STATS.items():
            print(k, sorted(v.items(), key=lambda x: -x[1]))
