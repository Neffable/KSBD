"""Tree builds in the mock fights (docs/rules/playtest.md, "Tree builds").

The bare engine in sim.py leaves abilities out. This adds the flat, always-on
part of real tree nodes (Edge, Armor, Defense, HP, starting Flame, damage
riders, Flame riders) to a whole party built the same way, and compares each
build's odds with the bare party. A build far above the others points at
nodes that stack too well.

Run: python3 tools/combat-sim/builds.py             (tree builds)
     python3 tools/combat-sim/builds.py attributes  (Body spreads)
     python3 tools/combat-sim/builds.py combos      (cross-style combos, attack tags)
     python3 tools/combat-sim/builds.py crowds      (fights with many foes)
     python3 tools/combat-sim/builds.py doctors     (Medicine Palm's three ways)
     python3 tools/combat-sim/builds.py pilgrims    (Pilgrim Fist's three ways)
     python3 tools/combat-sim/builds.py cursed      (Howl of the Cursed's three ways, then with a healer, and the beast in another Form)
     python3 tools/combat-sim/builds.py gunfighters (Vertigo Bullet's three ways)
     python3 tools/combat-sim/builds.py riders      (Rider of the Endless Path's three ways)
     python3 tools/combat-sim/builds.py focus       (Ki Rata against foes that break its focus)
     python3 tools/combat-sim/builds.py companions  (each companion art beside each strong style)
     python3 tools/combat-sim/builds.py changers    (changing Form in the middle of a fight)
     python3 tools/combat-sim/builds.py angels      (Krayu Mat's stages kept in another Form)
     python3 tools/combat-sim/builds.py switch      (Head of John, then Sword Souls, in a mixed party)
     python3 tools/combat-sim/builds.py souls       (Krayu Mat, fresh and with half a soul burned)
     python3 tools/combat-sim/builds.py heads       (Head of John: the brow, the talking head, and a head that dies with its body)
     python3 tools/combat-sim/builds.py gems        (Diamond Soul, guarding and lending, and with more sorcery about)
     python3 tools/combat-sim/builds.py archers     (Shivering Arrow: letting go early, late, or when it matters)
     python3 tools/combat-sim/builds.py eyes        (Twenty Five Purities: how clearly to look)
     python3 tools/combat-sim/builds.py proud       (Leisure Kicks: rich or not, and with the hands left in the sleeves)
     python3 tools/combat-sim/builds.py palms       (Empty Palms: many palms, the great palm, or one plain one)
     python3 tools/combat-sim/builds.py beggars     (Crashing Wave: poor or rich, drunk or sober, few foes or many)
     python3 tools/combat-sim/builds.py shapes      (Tier by Tier, in usual and long fights)
     python3 tools/combat-sim/builds.py demons      (Demon Flips the Cart: fed, poor and starving, DEMON=old for the tree before its tidy-up;
                                                      add `carried` for its fire in other styles' Forms)
     python3 tools/combat-sim/builds.py styles      (one of every style in a mixed party; add
                                                     `before` for the texts before the pass)
"""
import collections
import os
import random
import re
import statistics as st
from multiprocessing import Pool

import sim
from sim import PATHS, TUNED, ENCOUNTERS, roll, foe, fight

STATUS = os.environ.get('STATUS', 'once')  # 'once': the statuses that used to be free work once a fight on each foe, or cost Flame (28 December 2026); 'always': before
KICK_DAZE = os.environ.get('KICK_DAZE', STATUS if sim.AUTO else '')  # with PRESS=flat: 'always', or 'once' for the first time on each foe

# Each build: the nodes it owns at Tier III (about 8 purchases) and Tier V
# (about 16), reduced to numbers. T is the character's Tier. Keys:
#   edge, armor, def, hp_t (HP per Tier), flame0 (starting Flame), vig0 (starting vigor, times half your Tier),
#   blood_vig (the same, when first bloodied), blood_less (damage off each hit while bloodied),
#   miss_hurt (a foe that misses you takes this per half Tier), drawn_first (the first foe whose
#   Strike hits you takes half your Tier), press_curse (foes' Presses against you), skin_off and skin_guard
#   (what `skin` takes off a hit, and the Guard its attacker loses)
#   pen (ignore Armor), dmg (flat Strike damage), line (stacks of The Line a
#   Press gives while you have more Flame than the foe, 1 otherwise), dmg_press (per Press hit
#   this turn; on every Strike with always), allin (damage when the Strike spends all Flame), first (damage
#   on the first Strike of the fight), bloodied_dmg, both_hit (damage when the
#   Press and the Strike hit the same foe this turn), drop_flame (Flame on a
#   drop), press_flame (Flame on a Press hit), drain (target loses Flame on a
#   Press hit), safe (Flame you can wager unhurt: 1 damage to you for each
#   over it), selfhalf (half that damage, rounded up),
#   channel (once a fight, it doesn't hurt), focus (Dazed breaks it: Exposed to the
#   next Strike until your next turn), hold (damage, x Tier, if focus breaks during
#   Stop Time's extra turn or before the next one; a miss breaks it), wings (Wings on the Breath: dmg and
#   price, x Tier), hold_focus (once a fight it doesn't break),
#   outside ('coil': Coil Away halves a hit once a fight; 'step': Outside the Moment
#   makes it miss instead, for 3 Flame and only with your focus whole),
#   doom (Doom the GM gets to spend),
#   halve (halve one hit a fight), vigor_drink (heal half damage)
def beggar(T, burden=0, cups=3):
    """Invincible Heavy Crashing Wave, for depth() and crash_on()."""
    return dict(
        low=dict(burden=burden, start=1 + (T >= 5), cap=99 if T >= 5 else (T + 1) // 2 + 2, cups=cups, free=1 + (T >= 2), dmg=1 + (T >= 5),
                 high=True, short=T >= 2, crash=T >= 3, cling=T >= 2, back=T >= 5, ankle=T >= 5, bottom=T >= 5, royal=T >= 5, tsunami=T >= 5),
        guard=int(not burden), blood_less=int(T >= 2), many=T >= 3)


# Flying Snow: Drift from moving on your turn (`per`, on average) and from attacks that miss
# you, up to `cap`. A Strike made light does half damage; one that takes your weight
# back spends all your Drift for `dmg` each, and leaves you solid until your next turn.
# `light` and `open`: Defense while light, and what being solid takes off.
# `big`: with less Drift than this a crash adds nothing. `at`: how much this fighter
# waits for. `snowfall`: You Can't Hit Snow, the roll that makes a hit miss once a round.
SNOW = lambda T: dict(
    snow=dict(per=2 if T >= 3 else 1, cap=5 if T >= 5 else 3, at=3, dmg=2, big=3, light=2, open=1,
              hard=T >= 3, pen=2 * (T >= 3), keep=T >= 5, again=T >= 5, burst=T >= 5),
    **{'def': 0}, **(dict(ward=-2 if T >= 5 else -3) if T >= 2 else {}), **(dict(high1=True) if T >= 3 else {}),
    **(dict(snowfall=6) if T >= 5 else {}))


COMES = [None]  # arrow.py: what happens when a foe goes for its target, with no shots at Close
ARROW = dict(edge=(0, 2, 4, 8, 12), flame=2, lure=0.35)  # Shivering Arrow: Edge at each stage of Hold, Flame for drawing, and how often a judged foe comes for the archer


# DEMON=old plays the tree as it was before its tidy-up (29 December 2026): +2 damage, and small bonuses for keystones.
DEMON_OLD = os.environ.get('DEMON') == 'old'
STRENGTH = [2 if DEMON_OLD else 3]  # the Form's damage


def furnace(T, fuel=4, meals=3):
    """Demon Flips the Cart on a full belly, for stoke() and burn_fuel()."""
    fire = dict(fuel=fuel, meals=meals, meal=4, quick=True, boulder=T >= 3, ship=T >= 5, plate=T >= 5 and DEMON_OLD)
    old = dict(blood_vig=1, dmg=1) if DEMON_OLD and T >= 3 else {}
    return dict(edge=STRENGTH[0] + (T >= 5 and DEMON_OLD), furnace=fire, **old, **(dict(haze='first') if T >= 3 else {}), **(dict(miss_hurt=1) if T >= 5 else {}))


def starving(T):
    """The same style on an empty one, from Tier II, when Empty Belly opens."""
    if T < 2:
        return furnace(T)
    late = dict(miss_hurt=1, haze='first') if T >= 5 else {}
    if DEMON_OLD:
        return dict(
            edge=STRENGTH[0], furnace=dict(fuel=0, meals=0, out=True, belly=T >= 3, thin=2 + (T >= 5)), burn=dict(scald=T >= 3, free=False),
            **(dict(blood_vig=1, bloodied_dmg=1) if T >= 3 else {}), **late, **(dict(bloodied_aim=1) if T >= 5 else {}))
    # Fire in the Belly makes Empty Belly's extra damage the Tier. Red Flush is +1 to hit with no Fuel, which is always
    return dict(edge=STRENGTH[0], furnace=dict(fuel=0, meals=0, out=True, thin=T if T >= 3 else 2, flush=T >= 3), burn=dict(scald=T >= 3, free=False), **late)


# Twenty Five Purities, by Flesh and Sight: see clarity() and gaze() for the keys.
EYE = lambda T: dict(dmg=2, floor=int(T >= 5), nomark=(T + 1) // 2 if T >= 2 else 0, unmarked='clear',
                     crit=T >= 3, clean=T >= 3, pen=T >= 5, perfect=T >= 5, loathe=2 * (T >= 5), shield=2 * (T >= 5))


LESS_FLAME = [True]  # upgrades give other bonuses, not Flame (December 2026); False: before
BELLY = [2]  # Fire in the Belly: damage while burning empty
PALM = dict(n=(1, 1, 1, 2, 2), dmg=2, great=2, all=1)  # Empty Palms: palms besides the Strike at Tiers I to V, what each deals, what the
# great palm adds to each on something bigger, and the Flame when all of them land


# The Shadow Arts, with no bands here: how often you and your partner are both at Close to the
# foe you hit (near), a Spider's foe is at Close (spider), no foe is at Close to a Panther at the
# end of its turn (alone), somebody walks into a trap (spring) and hadn't an action to spare for it (wire), and a foe
# that wants poison out of it (purge: at this much damage a turn, when it only takes one action).
CLAN = dict(near=0.6, spider=0.8, alone=0.6, wire=0.6, spring=0.7, purge=3)
CLANS = ('Lizard', 'Panther', 'Bat', 'Moth', 'Spider', 'Viper', 'Toad', 'Centipede', 'Wolf', 'Stone Beetle', 'Scorpion', 'Wasp', 'Fox')


def shadow(T, clan, tricks=True, obsession=True, era=None, **kn):
    """The Shadow Arts from inside one clan. Everyone here knows the same stolen tricks: Coated Edge
    and Two Venoms, from II Beetle's Back, from III Paralysing Dose, and at V Black Lotus (keystone:
    poison deals Tier), Screaming Dose, Lizard Patience, Spider Climb, Knives of Bone and Wasp's Brand.
    Each works once, unless it's the clan's own (`own`), which it has from the start. Not counted: the capstone, Nobody Saw, and
    everything that is only about where people stand."""
    viper = clan == 'Viper' and obsession
    b = dict(ambush=True, clan=dict(name=clan if obsession else '', half=(T + 1) // 2, step=1 + (T >= 3) + (T >= 5), own=clan if tricks else ''))
    if clan == 'Stone Beetle' and obsession:
        b['armor'] = 1
    if tricks or viper:
        b.update(poison=T if T >= 5 and tricks else (T + 1) // 2 if viper else 1, two_venoms=tricks and T >= 2 or viper and T >= 3)
    if tricks:
        b['clan'].update(coat=2, brand=T >= 5 or clan == 'Wasp', back=T >= 2, bone=T >= 5 or clan == 'Toad' and T >= 3 or clan == 'Spider' and T >= 2)
        if T >= 3:
            b.update(gambit=(2, 'Stunned', 1), gambit_need='Poisoned', gambit_stale=None if clan == 'Viper' else 'Dazed')
        if T >= 5:
            b.update(ambush_pen=9, gambit_dmg=2 * T)
    if era:  # 'old' or 'new': each clan's own tricks played by their words, before and after 29 December 2026 (shadow_arts.py)
        new = era == 'new'
        b['clan'].update(era=era, lotus=T >= 4 and ('spend' if new else 'keep'), coat=2, **(dict(
            glide=T >= 3, sick=T >= 2, wire=T >= 2, marks=1 + (T >= 2), voice=True, bounce=T >= 4, stab=T >= 3, spines=T >= 3) if new else {}))
        if T >= 4:
            b['poison'] = T
        b['clan'].update(kn)
    return b


def clan_of(c):
    return (getattr(c, 'm', None) or {}).get('clan') or {}


def paired(a):
    """Wolf: the fighter whose partner a is, or a itself (None: no wolf here)."""
    for w in getattr(a, 'team', ()):
        if clan_of(w).get('name') == 'Wolf' and w.alive():
            mate = next((p for p in w.team if p is not w and p.alive()), None)
            if mate is None and a is w and clan_of(w).get('era') == 'new':
                return w  # alone: the foe is the prey
            if a is w and mate or a is mate:
                return w
    return None


def clan_turn(a, tgts):
    """The start of a turn in Clan Initiate: what the obsession does before anyone is struck."""
    c, n = a.m['clan'], a.m['clan']['name']
    step, solid = c['step'], [e for e in tgts if e.mob is None]
    a.sly = not a.first_done or n == 'Lizard' or n == 'Bat' and step >= 2 or n == 'Panther' and getattr(a, 'gone', False)
    if n == 'Panther' and c.get('era') == 'old':
        a.sly = a.gone = True  # Panther Silence, always fresh: attacking never shows you
    a.stung_r = False
    if n == 'Toad' and step >= 3 and a.HP <= a.maxHP // 2:
        a.HP = min(a.maxHP, a.HP + c['half'])
    if n == 'Fox':
        a.heard = getattr(a, 'heard', set())
        for e in sorted(solid, key=lambda e: (bool(c.get('voice')) and a.first_done and id(e) in a.heard, e.guard))[:2 if step >= 2 else 1]:
            e.howled = True
            if c.get('voice') and a.first_done and id(e) not in a.heard:
                a.heard.add(id(e))
                e.st['Exposed'] = 1  # Fox Whisper: the first time each foe hears it
        if step >= 3 and 'dead' not in a.used and ROUND[0] >= 2:
            a.used.add('dead')  # The dead call, once someone is ready to be struck
            for e in solid:
                e.st['Dazed'] = 1
    if n == 'Bat' and step >= 3 and 'dark' not in a.used and ROUND[0] >= 2:
        a.used.add('dark')
        for e in solid:
            e.st['Blinded'] = 1
    if n == 'Scorpion' and solid and (step >= 2 or ROUND[0] == 1):
        for e in random.sample(solid, min(len(solid), 1 + (step >= 3 and random.random() < 0.5))):
            if random.random() > CLAN['spring']:
                continue
            e.wired = True
            first = c.get('wire') and (c['wire'] == 'always' or ('wire', id(e)) not in a.used)
            if first:
                a.used.add(('wire', id(e)))  # Scorpion Wire: a clan trap does its damage too, the first time it catches each foe
            take(e, c['half'] + ((max(0, a.Edge - getattr(e, 'Armor', 0)) if c['wire'] in ('always', 'bonus') else a.T - c['half']) if first else 0))
    if n == 'Wasp' or c.get('brand'):
        if getattr(a, 'mark', None) is None or not a.mark.alive() and n == 'Wasp':
            a.mark = min(solid, key=lambda e: e.guard) if solid else None
        if n == 'Wasp' and c.get('marks', 1) > 1 and (getattr(a, 'mark2', None) is None or not a.mark2.alive() or a.mark2 is a.mark):
            left = [e for e in solid if e is not a.mark]
            a.mark2 = min(left, key=lambda e: e.guard) if left else None
        if n == 'Wasp' and step >= 3:
            for e in (a.mark, getattr(a, 'mark2', None)):
                if e:
                    e.F = max(0, e.F - 2)


def marked(a, t):
    return t is not None and t in (getattr(a, 'mark', None), getattr(a, 'mark2', None))


def clan_edge(a, t):
    """The damage an obsession, and a trick, adds to a Strike that hits."""
    d, w = 0, paired(a)
    if w and (len(w.team) < 2 or random.random() < CLAN['near']):
        d += clan_of(w)['half'] + (w.T - clan_of(w)['half']) * (bool(clan_of(w).get('jaws')) and clan_of(w)['step'] >= 2)
    c = clan_of(a)
    if not c:
        return d
    n = c['name']
    on = {'Lizard': a.sly, 'Panther': a.sly, 'Bat': True, 'Moth': True, 'Toad': True, 'Fox': True, 'Viper': True,
          'Spider': random.random() < CLAN['spider'], 'Wasp': marked(a, t),
          'Scorpion': getattr(t, 'wired', False)}.get(n, False)
    if on:
        d += a.T if n == 'Bat' and c.get('glide') or n == 'Fox' and c.get('loud') and c['step'] >= 2 else c['half']
    if c.get('bone'):  # Knives of Bone and Spider Climb: each once, or every turn in its own clan
        for trick in ('Toad', 'Spider'):
            if trick == 'Toad' and c.get('era') == 'new':
                continue  # Knives of Bone ignores Guard now
            if trick not in a.used and (a.T >= 5 or trick == c['own']):
                d += a.T if trick == 'Spider' else c['half']
                if c['own'] != trick:
                    a.used.add(trick)
                break
    return d


def clan_foil(t, a):
    """Curses on a foe's Strike at someone in a clan, or None if it can't be made at all."""
    c = clan_of(t)
    n, step = c.get('name'), c.get('step', 0)
    if has(a, 'Poisoned') and getattr(a, 'sick_r', 0) != ROUND[0] and any(clan_of(p).get('sick') and clan_of(p)['name'] == 'Viper' for p in getattr(t, 'team', ())):
        a.sick_r = ROUND[0]  # Two Venoms, a Viper's
        return 1
    if n == 'Lizard' and step >= 2:
        return None if step >= 3 and shoots(a) else 1
    if n == 'Panther' and getattr(t, 'gone', False):
        return int(shoots(a))
    if n == 'Stone Beetle' and shoots(a) and step >= 2:
        if step >= 3 or getattr(t, 'plate', 0) != ROUND[0]:
            t.plate = ROUND[0]
            if c.get('bounce') and getattr(t, 'intr_round', 0) != ROUND[0]:
                t.intr_round = ROUND[0]  # Stone Beetle Skin: back where it came from
                take(a, max(0, t.Edge - getattr(a, 'Armor', 0)))
            return None
    if (n == 'Spider' and not shoots(a) or n == 'Wasp' and marked(t, a)) and step >= 2 and getattr(t, 'foiled', 0) != ROUND[0]:
        t.foiled = ROUND[0]
        return 1
    return 0


def clan_struck(a, t, enemies, hit):
    """After a Strike: the other blade, the partner's wolf, and whether anyone can still see you."""
    c, w = clan_of(a), paired(a)
    if w and (w is not a or len(w.team) < 2) and hit and clan_of(w)['step'] >= 3 and t.alive() and getattr(w, 'there', 0) != ROUND[0] and random.random() < CLAN['near']:
        w.there = ROUND[0]
        take(t, max(0, w.Edge - getattr(t, 'Armor', 0)))
    if not c:
        return
    if c['name'] == 'Centipede':
        near = at_close(enemies)
        for e in near[:2] if c['step'] >= 2 else near[:1]:
            take(e, max(0, (a.T if c['step'] >= 3 else c['half']) - getattr(e, 'Armor', 0)))
    a.gone = random.random() < CLAN['alone']


def palms(T, **how):
    return dict(
        palm={**dict(n=PALM['n'][T - 1] + (T >= 5), dmg=PALM['dmg'], again=True, great=T >= 2, sure=1, all=False, chain=T >= 5, many=T >= 5, boom=T >= 5), **how},
        big=2, prayer=2, first_boon=1, parry=3 if T >= 2 else 4, parry_p=0.6, parry_cost=int(T < 5),
        **(dict(restrain=1, pen=0 if STATUS == 'once' else 9, st_pen=9, strike_st='Vulnerable', st_cost=1) if T >= 3 else {}),
        **(dict(knee='new', turn_point=1, turn_cost=3) if T >= 5 else {}))


def abbess(T, start=0, **pride):
    """Leisure Kicks, for swell(), torn() and the killing blow in turn(). `start`: 1 with 2 or more dots of Resources.
    tear: Contempt a solid hit costs. dmg: the killing blow's damage for each point of it."""
    return dict(
        kick=0, two_press='light' if T >= 2 else False,
        pride={**dict(start=start, cap=(T + 1) // 2 + 2, tear=2, dmg=2, thrift=3, fine=True, miss=2 if T >= 5 else 1, boon=1, kick=T >= 5, pen=T >= 5, saw=T >= 2, wipe=T >= 3, other=T >= 5), **pride},
        **(dict(press_daze=True, both_drain=1, gambit=(1, 'Angry', 1)) if T >= 3 else {}),
        **(dict(miss_drain=1, miss_flame=1) if T >= 5 else {}))


BUILDS = {
    'Bare engine': lambda T: {},
    # The Art of Cutting as crossing cuts (31 December 2026; cutting_cuts.py plays it by route), down the left edge. I: First Cut (2 Armor),
    # Clean Line, Edge of Intent, Blade at Rest; II All or Nothing; III Through the Guard, Steady Grip (+4 to hit after a Press), Ahead of the Blade; IV The Life Cut, Meti's Infinite Edge.
    'Cutting': lambda T: dict(pen=2 + (T >= 4), line=2 if T >= 3 else 1),
    'Cutting, every cut': lambda T: dict(
        pen=2 + (T >= 4), line=2 if T >= 3 else 1, draw_cut=T >= 2, declared=(T + 1) // 2 if T >= 2 else 0,
        under=(T >= 3) * 2, press_aim=4 * (T >= 3), **(dict(cut_twice=True, life_cut=True) if T >= 4 else {})),
    # and as three branches, the day before
    'Cutting, branches': lambda T: dict(
        pen=1 + (T >= 4), line=2 if T >= 3 else 1, draw_cut=True, declared=(T + 1) // 2 + (T >= 5) if T >= 2 else 0,
        under=(T >= 2) * 2 + (T >= 5), press_aim=4 * (T >= 3), **(dict(cut_twice=True) if T >= 4 else {}), **(dict(life_cut=True) if T >= 5 else {})),
    'Cutting, before': lambda T: dict(BUILDS['Cutting, branches'](T), cut_twice=False, stream=T >= 4),
    # Sword Law since the rework of 29 December 2026 (sword_law.py plays it by branch, against the old tree).
    # III: Law of Shape, Naked Instrument, Iron Wrist, Weight of the Blade, Blade Without Fear, Never Step Back.
    # V adds The Hand Becomes the Sword (keystone: +1 damage, +1 Armor, 1 HP per Tier) and Thought Is Slower.
    'Sword Law': lambda T: dict(edge=3 + (T >= 3) + (T >= 5), pen=int(T >= 2), hp_t=1 + (T >= 5), armor=int(T >= 5), momentum=1, hesitate=True,
                                heavy=T >= 2, fearless='all' if T >= 3 else None, **(dict(no_guard=True, first_boon=1) if T >= 5 else {}), **{'def': 1}),
    # The same, using Splitting Blow (both actions, a bigger wager).
    'Sword Law, splitting': lambda T: dict(BUILDS['Sword Law'](T), split=2 if T >= 5 else 1.5 if T >= 3 else 0),
    # Pattram since the rework of 29 December 2026 (pattram.py plays it by branch, against the old tree).
    # Might 3, so three breaths. III: Sword Hand, First Blood, Low Oak Opening, A Few Serious Blows, Two
    # Blows One Breath, Serious Blow, Kill to Rest, Three Blows. IV adds Terrible Sight (keystone) and
    # Blood Before Breakfast, and V Sunder Armour, Bare-Skin Killer, Cleave Bone and Sever Rock (keystone).
    'Pattram Sword Hand': lambda T: dict(
        breath=dict(n=3, dmg=6 if T >= 3 else 4, kill='last', aim=1, **(dict(each='all' if T >= 3 else 'one') if T >= 2 else {}),
                    **(dict(low=2, sight=5 if T >= 5 else 1) if T >= 4 else {}), **(dict(sunder=1, bare=2, pierce=True) if T >= 5 else {})),
        hp=1, flame0=int(T >= 4), both_hit=(T >= 2) + (T >= 3), drop_flame=2 * (T >= 3), pen=int(T >= 3),
        **(dict(strike_st='Weakened', st_cost=2) if T >= 5 else {})),
    # III: Single Point, One-Point Blow, First Touch, Two-Point Blow,
    #      Breathing Method, Empty the Lungs, Eight Points.
    # V adds Pin-Prick, Four Points, Ten-Point Blow (keystone), Second
    #      Breath, Stolen Moment, Hidden Channel.
    # (December 2026, "the deadliest style": Single Point gives Tier in Edge on a foe
    #  you've Pressed, Eight Points 5 damage, Breathing Method 1 Flame on a Press that
    #  hits. The price: 1 damage to you for each Flame wagered over Tier + 2, or 6 if higher (half with
    #  the keystone, none once a fight with Hidden Channel), and 1 Doom each, all spent
    #  in this fight.)
    # (December 2026, "one of each style": Tier + 2 in Edge, Eight Points 8 damage, Breathing
    #  Method 2 Flame at the start and 2 on a Press that hits. Tier V also throws the Burst of
    #  Ten-Point Blow, once a fight.)
    # (29 December 2026, "Ki Rata, reworked": Count the Points gives a boon, Empty the Lungs takes 2 Flame. V: Ten-Point
    #  Blow at one foe, 2 damage for each Flame past the limit, The Points Close and Doubling. ki_rata.py has every branch.)
    'Ki Rata': lambda T: dict(dmg_press=T + 2, pen=9, count=1, eight=8 if T >= 3 else 0, drain=2 if T >= 2 else 0, flame0=2, press_flame=2,
                              safe=max(6, T + 2), doom=1, focus=True, **(dict(over_dmg=2, ten1=3 * T, ten_n=1, heart=3 * T, dbl=.5, dbl_ng=1, dbl_n=9) if T >= 5 else {})),
    # III: Drinking Edge, Taste, Scent of Blood, Frenzy, Drink the Fire,
    #      Starve the Blade, Choke on It, Feed Now.
    # V adds Soul Draw, Never Sated (keystone), Long Draught, Loose the Leash,
    #      Deep Cut, Red Mouth.
    # (December 2026, "the hungry blade": Hunger 0 to 3 gives that much Edge, rises on a
    #  turn without a Strike that hits, and at 3 drinks your Tier + 1 in HP from you or
    #  an ally. A drop empties it (to 1 with the keystone) and heals your Tier; Soul Draw
    #  heals fully once a fight; Frenzy stops at +2.)
    'Murderous Blade': lambda T: dict(hunger=dict(start=1, drink=T + 1, floor=int(T >= 5), leash=2 if T >= 5 else 0),
                                      vigor_drink=T >= 5, kill_heal=T, soul_draw=T >= 5,
                                      frenzy=2, frenzy_max=2, drop_flame=3, bloodied_hit=1, feed_now=T >= 3, choke=T >= 3),
    # The angels' arts since "true forms" (December 2026). Each turn a build spends one
    # action on one more stage of its true form (two stages with Burst the Seams, and First Feather
    # gives the Wings for free): Wings, the Burning Crown (Edge on giants, and
    # fire on every foe near), the Whole Form (the soul lands a blow of its own). Each stage after
    # Wings costs 1 Defense. This script has no bands, so flight, reach and free moves are left out.
    # III: First Feather, Descend Like Judgment, One Down, Next, Long Feathers, Nothing to Hold,
    #      Primal Movement, Old Shell, Fold Back In.
    # V adds Six Wings (keystone: a stage less to pay for), Nowhere Is Far, Twin Soul Form, Soul
    #      Leads, Made Against Giants, Burst the Seams, Ten Thousand Places (keystone).
    'Krayu Mat, wings': lambda T: dict(
        soul=dict(feather=1, cheap=int(T >= 5), dive=1, fold=T >= 2, fast=T >= 5), vig0=1, edge_legend=1,
        **(dict(twin=True, twin_dmg=True, noscale=True, whole_pen=9) if T >= 5 else {})),
    # III: Primal Movement, Older Than Gods, Twin Soul Form, Soul Leads, Made Against Giants,
    #      Burst the Seams, Old Shell, Fold Back In.
    # V adds Ten Thousand Places (keystone: divine in the Whole Form), From Both Sides, Holy Fire
    #      Hands, Holy Fire Burns Deep, Six Wings (keystone), Descend Like Judgment, Long Feathers, Nothing to Hold.
    'Krayu Mat, twin soul': lambda T: dict(
        soul=dict(feather=T >= 5, cheap=int(T >= 5), dive=int(T >= 5), fold=T >= 2, fast=T >= 3, sides=T >= 5, deep=T >= 5),
        vig0=1, edge_legend=1,
        twin=T >= 2, twin_dmg=T >= 3, noscale=T >= 3, whole_pen=9 if T >= 5 else 0),
    # Aguray Mat, which burns away max HP for fire (BURN, below). I: Soul for Tinder, Petal Shield.
    # III adds Pyre, What's Left Burns Hotter, Primal Movement, Older Than Gods, Old Shell, Fold
    #      Back In, Burn Brighter.  V adds The Holy Plum Blossom (keystone: the first burn each fight
    #      costs half), Twin Soul Form, Soul Leads, Made Against Giants, Burst the Seams, Ten
    #      Thousand Places (keystone).
    'Aguray Mat': lambda T: dict(
        soul=dict(spare=1, cheap=0, fold=T >= 2, fast=T >= 5, burns=True, pyre=T >= 2, hot=2 if T >= 3 else 0, half=T >= 5),
        vig0=1, edge_legend=1, blossom=T >= 5,
        **(dict(twin=True, twin_dmg=True, noscale=True, whole_pen=9) if T >= 5 else {})),
    # Rebuilt in December 2026, "the head that won't die": only the head is hard, and it goes on when the
    # body falls. See brow() and just_a_head() for the keys of `head`. The old tree is in BEFORE.
    # Tidied up on 29 December 2026 (head_of_john.py plays the branches before and after).
    # III: Headbutt, Impervious, Take It on the Brow, Callused Scalp, Break the Wall, Broken on the Brow, Flat Against
    #      the Studs, Crack Bone.
    # V adds Stone Brow, Forehead Beam (keystone: +1 damage), Brow Like a Wall, No Blade Cuts It (keystone: the brow
    #      doesn't use your interrupt), Keep Talking, The Skull Rings Out.
    'Head of John': lambda T: dict(
        edge=2 + (T >= 5), pen=9, **(dict(crack='T') if T >= 3 else {}),
        head=dict(brow=2, flat=T >= 3, smash=T >= 3, scalp='hurt' if T >= 2 else None, stone=T >= 5, free_int=T >= 5, last=T >= 5, wall=T >= 5, shout='boon' if T >= 5 else None)),
    # The one who lives on as a head. III: Headbutt, Keep Talking, Read the Heart, Bite Down, Take It on the
    #      Brow, Throw Me!, Crack Bone.
    # V adds Good Thread, Four Weeks (keystone), Forehead Beam (keystone), Meridian Block, Seen It Coming, Skull Charge.
    'Head of John, talking head': lambda T: dict(
        edge=2 + (T >= 5), pen=9, **(dict(crack='T') if T >= 3 else {}),
        head=dict(brow=None if T < 2 else 2, shout='boon', teeth=T >= 2, throw=T >= 3, weeks=T >= 5)),
    # The nine styles the script had never played (December 2026, "one of each style").
    # Rebuilt in December 2026: a Strike is a flurry of palms, or one great palm. See flurry().
    # III: No Wasted Palm, Made for Monsters, The Great Palm, Prayer of Forgiveness, Wisdom, Little-Finger
    #      Parry, Two Fingers, Restraint, Burning Finger.
    # V adds Knees and Jabs, Every Palm Lands, Too Many to Count, Answering Knee, Fast Hands, Empty Palm
    #      Vanquishes the Wicked (keystone: one more palm), Emptiness, Turn the Point (keystone: a free parry).
    'Empty Palms': lambda T: palms(T),
    'Empty Palms, many palms only': lambda T: palms(T, great=False),
    'Empty Palms, great palm only': lambda T: palms(T, great='always'),
    'Empty Palms, one palm': lambda T: palms(T, n=0),
    # (December 2026, "pride": Contempt from kicks that land and foes that miss, spent on nothing and
    #  lost to a solid hit. See swell() and torn() below. The old kick-then-punch is in BEFORE.)
    # III: Flicker Kick, Light Toes, Long Legs, Two Kicks, Both Feet, Kick the Head Off, Fine Silk, Is That
    #      All?, Too Angry to Aim, The Sleeve Falls Back, Wipe Your Hands.
    # V adds Rain of Heels (keystone: kicks hit harder), Shame (keystone: a miss is worth 2), Both Hands
    #      (keystone: the killing blow ignores Armor), Mock the Fallen, Laugh at Them.
    'Leisure Kicks': lambda T: abbess(T),
    'Leisure Kicks, rich': lambda T: abbess(T, start=1),
    'Leisure Kicks, hands never out': lambda T: abbess(T, never=True),
    # The furnace (December 2026): +3 damage (+2 before its tidy-up) while the fire is lit, for a Fuel a turn, which is food.
    # Everyone here lights it on their first turn. See stoke() and burn_fuel() below. The old tree, with its bonus for going hungry, is in BEFORE.
    # Fed, and lifting. I: One Finger, Eat Like Three. III adds Steaming Body, Heat Haze, Hurl a Man, House-Sized Boulder.
    # V adds Throw the Ship, Clog the Bridge, Burn the Miss, Shoulder It. This script has no bands, so
    #      throwing people about isn't counted, nor is most of what the tidy-up added (Ox in the Arms, the
    #      keystones, Dead Men and Horses, Share the Table). demon.py plays those.
    'Demon Flips the Cart': furnace,
    # Lives on what everybody else eats, and has nothing in the bag.
    'Demon Flips the Cart, no money for food': lambda T: furnace(T, fuel=1, meals=0),
    # The Last Meal branch: nothing eaten, on purpose. II: Burning Sweat, Empty Belly, Let It Out.
    #      III adds Red Flush, Scalding Sweat, Fire in the Belly.
    # V adds Breath Like a Forge, Steaming Body, Heat Haze, Clog the Bridge, Burn the Miss. Crimson Flush and Last Meal aren't played.
    'Demon Flips the Cart, starving': lambda T: starving(T),
    # III: On One Leaf, Drift Aside, The Harder They Swing, Fingertip Push, Ride the Gust, High
    #      Ground Always, Descend, Fall on Them.
    # V adds Drift Away, You Can't Hit Snow (keystone), Snow Settles, Light Again, Into the
    #      Ground, Avalanche (keystone, up to 5 Drift), Buried.
    'Flying Snow': SNOW,
    # Rebuilt in December 2026: judge one foe, then draw, and every turn you hold makes the arrow
    # worse to be in front of. archer_turn() plays it; see it for the keys of `judge`.
    # III: Hold the Draw, Aim Into the Wound, Through Stone, Whiskers Blown Off, Meditate First, Say It
    #      Aloud, Named Arrow, Quick Shot.
    # V adds Breath Held Long, Fifteen Miles (keystone: Hold 1 from the start), Over the Horizon, It Can
    #      Hear the String, Tyrant's Bane, Seeking Flight (keystone: +2 damage), Wild with Joy.
    'Shivering Arrow': lambda T: judging(T),
    # This is still the tree from before its tidy-up in December 2026; arrow.py plays the tidied one, and bow.py the four strings it became.
    # The same nodes, let go as soon as there's Flame for it, and never before the last stage.
    'Shivering Arrow, hasty': lambda T: judging(T, wait=1),
    'Shivering Arrow, patient': lambda T: judging(T, wait=9),
    # Rebuilt in December 2026, "the eye that can't close": Clarity, 0 to 3, chosen every turn. See
    # clarity() and gaze(). The old tree is in BEFORE. Tidied up on 29 December 2026: purities.py has every
    # branch, before and after.
    # III: Skin Turns Blades, Nothing Got In, See the Flaw, Look Harder (left out), Skin Turns Fists,
    #      Blood Stays In, Kettle Body, Every Weakness, Not a Mark on You.
    # V adds Unclouded, Through the Typhoon, Self-Loathing Clarity, Starve Untroubled, Pure Vessel (keystone,
    #      +2 Armor while unmarked), Twenty Five Cuts (keystone, its Form bonus), The Perfect Cut.
    'Twenty Five Purities': lambda T: dict(
        eye=EYE(T), armor=1, skin=0.9 if T >= 2 else 0.5, skin_off=1 + (T >= 2), skin_guard=1, first_boon=1,
        **(dict(kettle='one') if T >= 3 else {}), **(dict(cancel=1, cancel_cost=3) if T >= 5 else {})),
    # The one who lives with it, by Water. III: Still Water, Look Away, See the Flaw, Three
    #      Nights of Typhoon, Deeper Water, I Already Knew, Unmoved Monk.
    # V adds Skin Turns Blades, Breath Between Purities, Refuse (keystone), The Font Within (keystone), Ovis's Clear Spring.
    'Twenty Five Purities, calm': lambda T: dict(
        eye=dict(dmg=2, floor=0, away=True, later=T >= 3, clash=T >= 5, font=T >= 5, spring=T >= 5, shield=int(T >= 2)), armor=1, first_boon=1, still_water='clear',
        **(dict(font=1, regen=1, skin=0.5, skin_off=1, skin_guard=1) if T >= 5 else {})),
    # Harden your own body, throw that hardness at sorcery and at blows, and lend it. Half of it is for
    # you (reworked 29 December 2026). See thrown() below for the keys of `gem`. diamond_soul.py has every branch, before and after.
    # The Thrown Hardness branch. III: Thrown Skin, Glittering Guard, Turn the Word, Gem Weight, Hardness, Facets.
    #      IV: Nothing Gets Past (keystone: a throw costs 1 less), Longer Throw.
    # V adds Adamant, Unbreakable (keystone, +1 Armor while hard), Stone All Through, Send It Back.
    'Diamond Soul': lambda T: dict(
        gem=dict(throw=2 - (T >= 4), turn=2 - (T >= 4), far=T >= 4, guard=T >= 2, back=T >= 5, through=T >= 5, twice=True, more=int(T >= 2) + int(T >= 5)),
        facets=T >= 3, hp_t=int(T >= 3), cancel=int(T >= 5)),
    # The one who lends it. III: Facet of Calm, Patience of Stone, Lend the Skin, Thrown Skin, Turn the Word,
    #      Glittering Guard, Gem Weight.  IV: One Stone (keystone: lending costs 1 less).
    # V adds Two at Once, Facets, Hardness, Adamant, Stone All Through.
    'Diamond Soul, vessel': lambda T: dict(
        gem=dict(calm=True, boon='once', throw=2 if T >= 2 else 99, turn=2 if T >= 3 else None, far=False, guard=T >= 3, twice=True, more=int(T >= 3) + int(T >= 5),
                 lend=2 - (T >= 4) if T >= 3 else None, two=T >= 5, all=T >= 4, whole=T >= 4, spare=T >= 5, through=T >= 5,
                 **(dict(layer=(T + 1) // 2 / T, give=(T + 1) // 2 / T) if T >= 3 else {})),
        facets=T >= 5, hp_t=int(T >= 3), cancel=int(T >= 5)),
    # (December 2026, "at your lowest": Depth, from poverty, drink, wounds and long odds, is how many
    #  more bodies your Strike's wave catches. See depth() and crash_on() below. The old tree is in BEFORE.)
    # III: High Tide, Undertow, Breaking Wave, Heavy Crash, Mendicant's Vow, Mendicant's Body, Old
    #      Friend, the Jug, Nothing to Cling To, Many Against One.
    # V adds One Hundred Thirty (no limit on Depth), Second Wave, By the Ankle, Nowhere Left to Fall,
    #      Tsunami (keystone: the wave deals 1 more), The First Step to Royalty (keystone: Depth starts at 2).
    # Pushes, pulls, hazards and Swinging Wide are left out: the script has no bands.
    'Invincible Heavy Crashing Wave': lambda T: beggar(T),
    'Crashing Wave, sober': lambda T: beggar(T, cups=0),
    'Crashing Wave, a purse of 2': lambda T: beggar(T, burden=2),
    'Crashing Wave, a purse of 4': lambda T: beggar(T, burden=4),
    # Second round: builds whose value is in statuses, interrupts and support.
    # (December 2026, "the still centre": it stakes Flame against a foe's wager and sends the
    #  blow back. See turned() below, and the keys of `circle_turn` there. The old drunk is in BEFORE.)
    # III: The Circle, Planted Feet, Heavier Than It Looks, Round and Back, Take Root, Borrowed
    #      Strength, Into the Next One, Vagrant in a Barrel, No Form at All.
    # V adds Deep Well, The Unmoved (keystone, +1 Armor while Still), Everything Comes Round
    #      (keystone, half your Tier more on a turned blow).
    'Pankrash': lambda T: dict(
        circle_turn=dict(cap=T + 3 + 2 * (T >= 2), dmg=(T + 1) // 2 * (1 + (T >= 5)), root=T >= 3, borrow=T >= 3, again=T >= 5, next=T >= 2, idle=1, well=T >= 5),
        armor=int(T >= 5), **{'def': int(T >= 2)}),
    # III: The Circle, Planted Feet, Pankration Hold, Bear Hug, Drag Them In, Bigger They Are,
    #      Caught Mid-Swing, Vagrant in a Barrel.
    # V adds Heavier Than It Looks, Round and Back, Borrowed Strength, Nothing Is Too Big
    #      (keystone), Everything Comes Round (keystone).
    'Pankrash, wrestler': lambda T: dict(
        circle_turn=dict(cap=T + 3 + 2 * (T >= 5), dmg=(T + 1) // 2 * 2 * (T >= 5), root=False, borrow=T >= 5, again=T >= 5, idle=1,
                         catch=T >= 3, hug=T >= 2, held=T if T >= 5 else 0), **{'def': int(T >= 2)}),
    # The same, with Cleave Bone (a Strike that Weakens) from Tier III.
    'Pattram, cleaving': lambda T: dict(BUILDS['Pattram Sword Hand'](T), strike_st='Weakened' if T >= 3 else None, st_cost=2),
    # The three ways to practise Medicine Palm (played by doctor_turn below).
    # The healer. III: Healing Press, Set the Bone, Two Hands, Herb Lore,
    #      Physician, Heal Yourself, Wrong Meridian, Long Ache.  V adds Last Press
    #      (keystone: Healing Press gives 1 Flame), Re-align, Triage.
    'Medicine Palm, healer': lambda T: dict(doctor='sworn', ache=True, two=True, keep_flame=T >= 5, last_press=T >= 5),
    # The sworn doctor. III: Healing Press, Wrong Meridian, Lock the Knee, Long
    #      Ache, Point of Pain, Three Points, Close the Channel, Catch Them Falling.
    # V adds Unclench the Fist, Diagnosis, Still the Heart (keystone), Two
    #      Hands, Last Press (keystone).
    'Medicine Palm, sworn doctor': lambda T: dict(
        doctor='sworn', ache=True, points=True, catch=True, two=T >= 5, keep_flame=T >= 5, last_press=T >= 5,
        still=T >= 5, cheap=T >= 5, sure=T >= 5),
    # The fallen doctor (oath renounced: half healing). III: Healing Press, Blood
    #      Runs Backward, Cripple the Arm, No Going Back, Seal the Spring, Doctor's
    #      Knowledge, Bare the Nerve, Cripple the Leg.
    # V adds Wrong Meridian, Close the Channel, Diagnosis, Read the Body, Stop
    #      the Heart (keystone).
    'Medicine Palm, fallen doctor': lambda T: dict(
        doctor='fallen', pen=2, forbidden=True, stop=T >= 5, cheap=T >= 5, cheaper=T >= 5),
    # The three ways to walk with Pilgrim Fist (Miles and Lessons, below). One Mile a
    # turn, from the free move (road: per=2, sprint=True is a Sprint every turn). Every one has Road Stance and Never Stay Long.
    # The pilgrim. III: Road Behind the Blow, Heal on the Road, Second Wind, Bad
    #      Roads Make Hard Feet, Walk It Off, Useful News.  V adds Get Back Up
    #      (keystone: hold up to 7 Miles), Last One Standing, Know the Style,
    #      Studied Many Masters, Seen That Before, The Master Who Lost (keystone).
    'Pilgrim Fist, pilgrim': lambda T: dict(
        road=dict(per=1, cap=7 if T >= 5 else 5, blow=2, wind=2, shake=True, up=4 if T >= 5 else 0, up_flame=3 if T >= 5 else 0),
        lesson=dict(know=T >= 5, hit=int(T >= 5), seen=T >= 5, noscale=T >= 5, miss=T >= 5),
        armor_bloodied=1),
    # The troubadour. III: Marching Song, Steady Beat, Hymn for the Road, Drum in
    #      the Chest, Song of Winning.  V adds Verse and Refrain, Song for the
    #      Fallen, Chorus (keystone: Marching Song gives you 1 Flame), Useful News,
    #      Dance at the Crossroads, Heal on the Road, Second Wind, Walk It Off, Get
    #      Back Up (keystone).
    'Pilgrim Fist, troubadour': lambda T: dict(
        road=dict(per=1, cap=7 if T >= 5 else 5, up=4 if T >= 5 else 0),
        lesson={}, party_flame0=int(T >= 5),
        song=dict(hymn=int(T >= 2), beat=int(T >= 2), drum=int(T >= 3), win='once' if T >= 3 else '', fallen=5 if T >= 5 else 0, chorus=2 if T >= 5 else 0, own=int(T >= 5))),
    # The merchant. III: Useful News, Thank You for the Lesson, Know the Style,
    #      Studied Many Masters, Walk in Their Rhythm, Lesson of the Silent Monk.
    # V adds Seen That Before, Dance at the Crossroads, The Master Who Lost
    #      (keystone), Road Behind the Blow, Heal on the Road, Second Wind, Walk It
    #      Off, Get Back Up (keystone), Last One Standing.
    'Pilgrim Fist, merchant': lambda T: dict(
        road=dict(per=1, cap=7 if T >= 5 else 5, blow=2 if T >= 5 else 0, up=4 if T >= 5 else 0, up_flame=3 if T >= 5 else 0),
        lesson=dict(know=True, hit=1, deep=True, thanks=1, pen=3, seen=T >= 5, noscale=T >= 5, miss=T >= 5),
        party_flame0=int(T >= 5)),
    # Howl of the Cursed (`beast_turn` and `lash` below). hide: the Hide per Tier, pelt: a
    # flat bonus to it, edge: what the beast adds to a Strike.
    # The beast. III: Claws Come Out, Thick Pelt, Feed, Pounce, Maul, Flesh Knits,
    #      Cornered.  V adds Bigger Than the Door (keystone: 1 more HP a Tier),
    #      Door and All, Shrug Off the Spears.
    'Howl of the Cursed, beast': lambda T: dict(howl=dict(
        hide=3 + (T >= 5), edge=1, pelt=2, feed=T >= 3, knit=int(T >= 3), cornered=int(T >= 3))),
    # The leash. III: Bite Your Tongue, A Name to Answer To, Come Back, Eyes Stay
    #      Yours, Wake Up Swinging, Second Skin, Half-Changed.  V adds It Knows My
    #      Name (keystone: a miss catches another foe before a friend), On My Terms.
    'Howl of the Cursed, leash': lambda T: dict(howl=dict(
        hide=3, edge=1, hold=1, name=2, back=1 if T >= 2 else 0, eyes=int(T >= 2), wake=2 if T >= 3 else 0, named=T >= 5)),
    # The curse. III: The Howl, Bad Blood, The Look on Their Faces, The Bite,
    #      Answering Howl, Hackles Up, Blood Calls to Blood.  V adds Old Fear, Turn
    #      on Them, The Pack (keystone: a Bitten foe's drop mends the Hide), Litter.
    'Howl of the Cursed, curse': lambda T: dict(howl=dict(hide=3, edge=1, call=1 + (T >= 3), answer=1, bitten=2 if T >= 3 else 0, thorns=1, pack=T >= 5)),
    # This is still the tree from before it became a figure of eight; endless.py plays the new one.
    # Three riders (Rider of the Endless Path, `mounted` below). Every one has the
    # Form. The free move and the mount's free Sprint cross two bands a turn, and
    # each band after the first is 1 Speed.
    # The lancer, on a beast. III: Couched Blow, Ride Through, Full Tilt, No
    #      Brakes, Lance Through Plate, Kick Up Dust, Ram.
    # V adds Wheel Around, Trample, Run Them Down (keystone: hold up to 5 Speed),
    #      Between You and the Blade, Feed and Oil, Shared Pulse, Patch It Up.
    'Rider, lancer': lambda T: dict(ride=dict(
        nature='beast', cap=5 if T >= 5 else 3, hit=1, brakes=T >= 3, lance=1 if T >= 3 else 0,
        wheel=int(T >= 5), rush=T >= 5, guard=T >= 5, hp=T if T >= 5 else 0, pulse=int(T >= 5))),
    # The keeper, on a machine. III: Between You and the Blade, Feed and Oil,
    #      Shared Pulse, Patch It Up, Stubborn Thing, Couched Blow, Ride Through.
    # V adds Get Up, Old Friend, Nothing Kills It (keystone: +1 Armor), Carry Me
    #      Home, Full Tilt, No Brakes, Lance Through Plate, Ram.
    'Rider, keeper': lambda T: dict(ride=dict(
        nature='machine', cap=3, hit=int(T >= 3), guard=True, hp=T if T >= 3 else 0, pulse=int(T >= 3), patch=2 * T if T >= 3 else 0, stubborn=T >= 3,
        getup=T >= 5, nothing=T >= 5, armor=int(T >= 5), brakes=T >= 5, lance=1 if T >= 5 else 0)),
    # The courier, on a shade. III: Room for One More, Any Road Will Do, Up the
    #      Wall, Slipstream, Too Fast to Hit, Swing from the Saddle, Ride Through.
    # V adds Off the Edge of the Map (keystone: start each fight with 3 Speed), No
    #      Horizon, Couched Blow, Full Tilt, Between You and the Blade, Feed and
    #      Oil, Snatch Them Up.
    # Too Fast to Hit isn't counted: the script has no bands, so the +1 Defense
    # every rider has against foes on foot already counts against everyone.
    'Rider, courier': lambda T: dict(ride=dict(
        nature='shade', cap=3, start=3 if T >= 5 else 0, high=T >= 3, slip=T >= 3, swing=T >= 3,
        hit=int(T >= 5), guard=T >= 5, hp=T if T >= 5 else 0)),
    # the hidden clans: a poisoner and a blade (shadow() lists the nodes, `clans` runs all thirteen)
    'Shadow Arts': lambda T: shadow(T, 'Viper'),
    'Shadow Arts, many blades': lambda T: shadow(T, 'Centipede'),
    # III: Answering Blade, Quick Whistle, A Lifted Hand, Will Alone, Blades in
    #      Orbit, Many Edges, Hungry Steel, Blades Already Drawn.
    # V adds Crushing Weight (keystone: orbit damage ignores 1 Armor), Thousand
    #      Edges, Blood Draining Sword Soul, Death Poetry, Scatter the Field,
    #      Wreck the Ground, Cleave the Mountain (keystone).
    # sword_souls.py plays each branch, at every Tier.
    # Orbit damage never rolls. With no bands here, half the living foes (rounded
    # up) count as at Close.
    'Sword Souls': lambda T: dict(
        drawn_first=1,
        orbit=dict(dmg=1 + (T >= 3), blood=1, pierce=int(T >= 5), drink=int(T >= 5), many=T >= 3, first=(T + 1) // 2, far=int(T >= 5), swept=T >= 5),
        **(dict(poem=T, scatter=1, cleave=1) if T >= 5 else {})),
    # The same with Spinning Ward, which halves one Strike a round for 2 Flame.
    'Sword Souls, warded': lambda T: dict(BUILDS['Sword Souls'](T), ward=-2),
    # The three ways to fight with Vertigo Bullet. Every one circles each turn, so the
    # first attack gives 1 Vertigo (vert, below). Nobody else here pays for loading:
    # this script has no bands and no free move, so it leaves out Both Barrels (a push and
    # Prone) and the curse from Elbow, Barrel, Knee.
    # The gun as a fist. I: Pistol-Whip, Powder Burn.  III adds Muzzle to the Ribs,
    #      Elbow, Barrel, Knee, Both Barrels, Juggler's Hands, Reload on the Beat, Call
    #      the Shot.  V adds Point of Contact (keystone), Second Barrel, Long Barrel,
    #      Round the Corner, Through One, Into the Next, Will in the Bullet (keystone).
    'Vertigo Bullet, fist': lambda T: dict(
        vert={}, dmg=1, whip=1,
        **(dict(pen=1, hit_flame=1, first_boon=1) if T >= 3 else {}),
        **(dict(edge=1, declared=1, through=1) if T >= 5 else {})),
    # The one who makes your head spin. I: Turn Them Round, Off the Wall.  III adds Spin
    #      Step, Slide Under, Sick to the Stomach, Lost Their Footing, Which Way Is Down,
    #      Wrong One.  V adds The Room Spins (keystone), Powder Burn, Muzzle to the Ribs,
    #      Both Barrels, Point of Contact (keystone), Nobody Left Standing.
    'Vertigo Bullet, vertigo': lambda T: dict(
        vert=dict(sick=T >= 3, down=T >= 3, wrong=T >= 3, room=T >= 5), **{'def': 1},
        **(dict(edge=1, dmg=1, pen=1) if T >= 5 else {})),
    # The one whose bullets listen. I: Call the Shot, Long Barrel.  III adds Say It and
    #      Fire, Round the Corner, Through One, Into the Next, Fire Without Looking,
    #      Powder Burn, Old Argument.  V adds Will in the Bullet (keystone), It Knows Your
    #      Name, Muzzle to the Ribs, Both Barrels, Point of Contact (keystone).
    'Vertigo Bullet, will': lambda T: dict(
        vert={}, first_boon=1,
        **(dict(dmg=1, declared=2 if T >= 5 else 1, through=1) if T >= 3 else {}),
        **(dict(edge=1, pen=1, keep=1) if T >= 5 else {})),
}
# Down the Time Stop branch as well: Coil Away and Outside the Moment. At Tier III they
# take the place of First Touch and Empty the Lungs; at Tier V there's room for all, and for
# Ten Thousand Blows and Stop Time (keystone: +2 Defense; an extra turn once a fight).
BUILDS['Ki Rata, dodging'] = lambda T: dict(BUILDS['Ki Rata'](T), doom=0, outside='step' if T >= 3 else 'coil', coil_round=True, **({'def': 2, 'stop_time': True} if T >= 5 else dict(first_touch=0, drain=0)))
# Doom comes once a session: this is every fight after the first.
BUILDS['Ki Rata, later fights'] = lambda T: dict(BUILDS['Ki Rata'](T), doom=0)


# Until 30 December 2026 a keystone also added something to its Form. The numbers above still hold those
# bonuses at Tier IV and V, and this takes them out again. KEYS=old leaves them in.
KEYS_OLD = os.environ.get('KEYS') == 'old'
NO_KEYS = {  # build: Tier -> what changes (a dict inside changes only the keys it names)
    'Cutting': lambda T: {'pen': 1, 'def': 0},
    'Cutting, every cut': lambda T: {'pen': 1, 'def': 0},
    'Sword Law': lambda T: dict(edge=3 + (T >= 3), hp_t=1, armor=0),  # The Hand Becomes the Sword
    'Pattram Sword Hand': lambda T: dict(breath=dict(low=0, pierce=False)),  # Terrible Sight, Sever Rock
    'Ki Rata': lambda T: dict(over_dmg=0),  # Ten-Point Blow
    'Ki Rata, dodging': lambda T: {'def': 0},  # Stop Time
    'Murderous Blade': lambda T: dict(hunger=dict(floor=0)),
    'Krayu Mat, wings': lambda T: dict(soul=dict(cheap=0), whole_pen=0),  # Six Wings, Ten Thousand Places
    'Krayu Mat, twin soul': lambda T: dict(soul=dict(cheap=0), whole_pen=0),
    'Aguray Mat': lambda T: dict(soul=dict(half=False), whole_pen=0),
    'Head of John': lambda T: dict(edge=2, head=dict(free_int=False)),
    'Head of John, talking head': lambda T: dict(edge=2),
    **dict.fromkeys(('Empty Palms', 'Empty Palms, many palms only', 'Empty Palms, great palm only'), lambda T: dict(
        palm=dict(n=PALM['n'][T - 1]), parry_cost=1)),  # Empty Palm Vanquishes the Wicked, Turn the Point
    'Empty Palms, one palm': lambda T: dict(parry_cost=1),
    **dict.fromkeys(('Leisure Kicks', 'Leisure Kicks, rich', 'Leisure Kicks, hands never out'), lambda T: dict(pride=dict(miss=1, kick=False, pen=False))),
    'Flying Snow': lambda T: dict(snow=dict(cap=3)),
    **dict.fromkeys(('Shivering Arrow', 'Shivering Arrow, hasty', 'Shivering Arrow, patient'), lambda T: dict(judge=dict(start=0, seek=0))),
    'Twenty Five Purities': lambda T: dict(eye=dict(pen=False, shield=0)),
    'Twenty Five Purities, calm': lambda T: dict(eye=dict(clash=False, font=False, floor=int(T >= 5))),
    'Diamond Soul': lambda T: dict(gem=dict(throw=2, turn=2, more=int(T >= 2))),
    'Diamond Soul, vessel': lambda T: dict(gem=dict(lend=2 if T >= 3 else None)),
    **dict.fromkeys(('Invincible Heavy Crashing Wave', 'Crashing Wave, sober', 'Crashing Wave, a purse of 2', 'Crashing Wave, a purse of 4'),
                    lambda T: dict(low=dict(start=1, dmg=1))),
    'Pankrash': lambda T: dict(circle_turn=dict(dmg=(T + 1) // 2), armor=0),
    'Pankrash, wrestler': lambda T: dict(circle_turn=dict(dmg=(T + 1) // 2 * (T >= 5))),
    'Medicine Palm, healer': lambda T: dict(keep_flame=False),
    'Medicine Palm, sworn doctor': lambda T: dict(keep_flame=False),
    'Pilgrim Fist, pilgrim': lambda T: dict(road=dict(cap=5), lesson=dict(miss=False)),
    'Pilgrim Fist, troubadour': lambda T: dict(road=dict(cap=5), song=dict(own=0)),
    'Pilgrim Fist, merchant': lambda T: dict(road=dict(cap=5), lesson=dict(miss=False)),
    'Howl of the Cursed, beast': lambda T: dict(howl=dict(hide=3)),
    'Howl of the Cursed, leash': lambda T: dict(howl=dict(foe_first=False)),  # It Knows My Name's claws
    'Rider, lancer': lambda T: dict(ride=dict(cap=3)),
    'Rider, keeper': lambda T: dict(ride=dict(armor=0)),
    'Rider, courier': lambda T: dict(ride=dict(start=0)),
    'Shadow Arts': lambda T: dict(poison=(T + 1) // 2, ambush_pen=0),  # Black Lotus, Wasp's Eye
    'Shadow Arts, many blades': lambda T: dict(poison=1, ambush_pen=0),
    'Sword Souls': lambda T: dict(orbit=dict(pierce=0, swept=False)),
    'Vertigo Bullet, fist': lambda T: dict(edge=0),  # Point of Contact
    'Vertigo Bullet, vertigo': lambda T: dict(edge=0, vert=dict(first=False)),  # and The Room Spins
    'Vertigo Bullet, will': lambda T: dict(edge=0),
}


def no_keys(build, less):
    def made(T):
        m = dict(build(T))
        for k, v in less(T).items() if T >= 4 else ():
            m[k] = {**m.get(k, {}), **v} if isinstance(v, dict) else v
        return m
    return made


KEYED = {b: BUILDS[b] for b in NO_KEYS}  # with the bonuses still in
if not KEYS_OLD:
    for _b, _less in NO_KEYS.items():
        BUILDS[_b] = no_keys(BUILDS[_b], _less)


# Cross-style combos (styles.md#attack-tags): a Form's build plus tagged
# passives from a second style, which work in any Form. Each entry: the base
# build and the dip's numbers. Bonuses from two styles add up (styles.md#bonuses-
# add-up). "Best one" was the rule until 31 December 2026: only the bigger of the same kind counted.
# stacking.py charges the XP for the second style.
SAME_KIND = ('edge', 'pen', 'dmg', 'dmg_press', 'line', 'first', 'allin', 'bloodied_dmg')
COMBOS = {
    # Bladed fists: Naked Instrument (+1 damage) and Iron Wrist (ignore 1 Armor).
    'Pattram + Sword Law dip': ('Pattram Sword Hand', lambda T: dict(edge=1, pen=1)),
    # A Cutter with Naked Instrument and Iron Wrist.
    'Cutting + Sword Law dip': ('Cutting', lambda T: dict(edge=1, pen=1)),
    # A Sword Law fighter with Clean Line (The Line).
    'Sword Law + Clean Line': ('Sword Law', lambda T: dict(line=1)),
    # Sword Law with Many Edges as it was until 29 December 2026 (six weapons in the air; Thousand Edges at Tier V).
    'Sword Law + Many Edges': ('Sword Law', lambda T: dict(edge=min(T, 3 if T >= 5 else 2))),
    # Pankrash with No Sword Needed, Naked Instrument and Iron Wrist.
    'Pankrash + Sword Law dip': ('Pankrash', lambda T: dict(edge=1, pen=1)),
}


def judging(T, **how):
    return dict(judge=dict(dict(
        top=min(4, T + 1), wait=0, tough=3, keep=T >= 5, aim=2 if T >= 2 else 0, stone=2 if T >= 2 else 4,
        line=T >= 3, aloud=True, named=T >= 2, start=int(T >= 5), horizon=T >= 5, hear=T >= 5, bane=T if T >= 5 else 0,
        seek=2 if T >= 5 else 0, joy=2 if T >= 5 else 0), **how))


def combo(name, T, best):
    base, dip = COMBOS[name]
    m, d = dict(BUILDS[base](T)), dip(T)
    for k, v in d.items():
        if k == 'line' and best and m.get('edge'):
            continue  # all extra damage is one kind, and The Line's 1 or 2 doesn't beat a Form's bonus
        elif k in SAME_KIND and best:
            m[k] = max(m.get(k, 0), v)
        else:
            m[k] = m.get(k, 0) + v
    return m


def combos(N=1500):
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(pick))
        for name, (base, _) in COMBOS.items():
            BUILDS['_stack'] = lambda T_, n=name: combo(n, T_, False)
            BUILDS['_best'] = lambda T_, n=name: combo(n, T_, True)
            for label, b in ((base, base), (name + ', stacked', '_stack'), (name + ', best one', '_best')):
                cells = [run(T, ENCOUNTERS[e], b, N) for e in pick]
                print(f'{label:40s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
            print()
        BUILDS.pop('_stack'); BUILDS.pop('_best')


def pc(path, T, cfg, mods):
    c = sim.pc(path, T, cfg)
    m = dict(mods)
    c.m = m
    c.Edge += m.get('edge', 0)
    c.Armor = min(sim.ARMOR_CAP, c.Armor + m.get('armor', 0))
    c.Def += m.get('def', 0)
    c.HP = c.maxHP = c.maxHP + m.get('hp_t', 0) * T + m.get('hp', 0)
    c.F += m.get('flame0', 0) + m.get('party_flame0', 0)
    c.vig = m.get('vig0', 0) * ((T + 1) // 2)             # Old Shell
    c.first_done = False
    c.halves = m.get('halve', 0)
    c.breathed = 0
    c.G += m.get('guard', 0)
    c.saves = m.get('already_dead', 0)       # relic: a hit that would defeat you deals nothing
    c.not_yet = m.get('not_yet', 0)          # relic: a hit that would defeat you deals half
    c.ash = m.get('ash', 0)                  # relic: once, take your Tier less from a hit
    c.used = set()                           # once-a-fight relic powers spent
    c.sweeps = m.get('free_sweep', 0)
    c.hit_by = 0
    c.drops = 0
    c.hungry = m['hunger']['start'] if m.get('hunger') else 0
    c.hide = c.old_vig = 0                   # Howl of the Cursed: the beast's own HP, and the vigor from before the change
    c.beast = c.changed = False
    c.shown = c.def_cost = 0                 # Krayu Mat: stages of the true form showing, and the Defense they cost
    c.whole_hp, c.ashes = c.maxHP, 0         # Aguray Mat: max HP before any of it burned, and what has
    if m.get('soul', {}).get('burnt'):       # carried in from earlier fights
        burn_soul(c, c.maxHP // 2, True)
    c.prey, c.breath = None, 0               # Fierce Horse Soul: the Quarry, and the breath stored for it
    c.miles = (m.get('road') or {}).get('start', 0)  # Road Songs
    c.walked, c.kinds, c.hymn = False, set(), (0, 0)
    c.look = c.stung = c.sore = c.clear = c.later = c.lit = 0  # Twenty Five Purities: Clarity, the round a wound last stirred the eye, and what it owes
    c.contempt, c.silk = 0, 0                # Leisure Kicks: Contempt, and hits Fine Silk still takes
    if m.get('pride'):
        c.silk = int(m['pride']['fine'])
        swell(c, m['pride']['start'])
    c.cups = 0                               # Crashing Wave: what it has drunk this fight
    c.lessons = {}                           # Pilgrim Fist: foe -> Strikes of its that have hit you
    c.fuel, c.meals = 0, 0                   # Demon Flips the Cart
    if m.get('furnace'):
        c.fuel, c.meals = m['furnace']['fuel'], m['furnace']['meals']
    c.st = {}
    c.broken, c.held, c.last, c.run, c.whole = set(), None, None, 0, False  # Five Elements: its seals
    c.speed = 0
    c.drift, c.solid, c.falling = (m.get('snow') or {}).get('start', 0), False, False   # Flying Snow: Drift held, whether its weight is back
    c.Def += m['snow']['light'] if m.get('snow') else 0
    c.stored = c.kettled = c.nights = c.warded = 0
    c.hold, c.judged = (m.get('judge') or {}).get('start', 0), None  # Shivering Arrow
    c.lent, c.hard, c.unlent = None, False, c.Armor  # Diamond Soul: whose skin it has on loan
    c.turns_flung = 0
    c.stone = bool(m.get('stone') or m.get('gem'))  # Diamond Soul: in Gem Skin
    c.bare_armor = c.Armor
    if c.stone:
        c.Armor = min(sim.ARMOR_CAP, c.Armor + (m.get('gem') or {}).get('base', 3) + (m.get('gem') or {}).get('more', 0))
    c.cancels = m.get('cancel', 0)
    c.F_start = c.F
    if m.get('eye') and m['eye'].get('shield'):
        c.lit = m['eye']['shield']  # Armor while unmarked
        c.Armor += c.lit
    c.points = m.get('turn_point', 0)
    c.taught = set()  # A Short Lecture: the foes it has been used on
    c.shown_by = set()  # Pankrash: foes who have to show their wager first
    c.unders = set()  # Through the Guard: the foes you've used it on
    c.line = (None, 0)  # The Line (Clean Line): the foe and the stacks
    c.shielded = None                        # Krayu Mat: who holds the flower over you, and how well
    c.mount = None
    if m.get('ride'):
        rd = m['ride']
        c.speed = rd.get('start', 0)
        machine = rd['nature'] == 'machine'
        c.mount = c.mount_max = MOUNT_HP[0] + MOUNT_HP[1] * T + rd.get('hp', 0) + (T if machine else 0)
        c.mount_armor = (1 if machine else 0) + rd.get('armor', 0)
    return c


HATE = [0.6]      # how often a foe with Hatred goes for the one it hates, instead of taking the curse
DECLARE = [False]  # anyone may Declare: +Tier damage, all their Flame on a miss
STAT = collections.Counter()  # what pattram.py counts: Strikes, winded turns, breaths bought
PALM_NEAR = 0.3  # how often a foe has got to Close with someone who throws palms of air
CLASH = [False]  # clashes of wills, for both sides (the `styles` test plays them; the older tables don't)


def clash(a, t, m):
    """Clash of wills (combat.md): the target may spend its interrupt and enough Flame to match
    the Strike, or one more to win and hit back. True if the Strike is cancelled."""
    if getattr(t, 'mocked', (None, 0))[0] is a and t.mocked[1] >= ROUND[0] - 1:
        return False  # Laugh at Them: too busy being laughed at
    rd = a.m.get('ride') if a.side == 'pc' and riding(a) else None
    if rd and (rd.get('edge') or rd.get('hooves') and rd['nature'] == 'shade' and a.speed >= 2):
        return False  # Off the Edge of the Map; Hooves, Wheels and Smoke
    if t.mob is not None or a.mob is not None or m.get('unseen') and (random.random() > PALM_NEAR if m['unseen'] == 'far' else not a.first_done) or clan_of(a).get('own') == 'Centipede' or clan_of(a).get('name') == 'Panther' and clan_of(a)['step'] >= 3 and a.sly or getattr(t, 'intr_round', 0) == ROUND[0]:
        return False
    minds = lambda u: u.look if u.side == 'pc' and (u.m.get('eye') or {}).get('clash') else 0  # Refuse, the keystone
    bid = max(1, a.F + minds(a) - minds(t))
    if t.F < bid:
        return False
    d = a.F + a.Edge - getattr(t, 'Armor', 0)  # what it looks like it will do
    left = t.HP + getattr(t, 'vig', 0)
    if t.side == 'pc':
        if 'ward' in t.m and (d + 1) // 2 < left or d < left and d * 5 < t.maxHP * 2:
            return False  # not worth your Flame
    elif d < 5 or random.random() > 0.85:
        return False
    if a.side == 'pc' and m.get('open_palm') and 'open' not in a.used:
        a.used.add('open')  # YISUN's Open Palm: it loses, and its Flame goes into the Strike
        t.intr_round, a.their_bid = ROUND[0], bid
        t.F -= bid
        return False
    if a.side == 'pc' and (m.get('gem') or {}).get('calm') and 'calm' not in a.used:
        a.used.add('calm')  # Facet of Calm: it spends the Flame for nothing
        t.intr_round = ROUND[0]
        t.F -= bid
        return False
    t.intr_round = ROUND[0]
    for x, y in ((a, t), (t, a)):
        if ((getattr(x, 'm', None) or {}).get('vert') or {}).get('argue'):
            dizzy(x, y)  # The Argument
    if m.get('heavy') and random.random() > RANGED:
        take(t, max(0, a.T - getattr(t, 'Armor', 0)))  # Weight of the Blade: you can stop a sword, not its weight
    win = t.F > bid
    t.F -= bid + win
    if win and t.side == 'pc' and (t.m.get('eye') or {}).get('mirror'):
        take(a, 2 * t.look)  # Broken Mirror
    if win:
        if a.side == 'pc':
            break_focus(a, True)
        hd = (getattr(t, 'm', None) or {}).get('head') or {}
        back = 1 + t.Edge - getattr(a, 'Armor', 0)
        if hd.get('stone') and random.random() > RANGED:
            back = 1 + t.Edge + (0 if hd['stone'] == 'butt' else t.T)  # Stone Brow: a counter-Strike with the head
        if back > 0:
            take(a, back)
    return True


RANGED = 0.2  # how many foes shoot or throw from further than Close (about the compendium's share)
WARY = 0.5    # how often a foe holds some Flame back against a fighter who could turn its blow


def turned(a, t, m, foes=()):
    """Pankrash, the Turn: before the foe says its wager, the target stakes Flame against it.
    Returns (Flame the foe kept back, None | 'turned' | 'broken'). Keys of `circle_turn`: cap (the
    most you can stake), dmg (extra damage on a turned blow), root (Take Root: a failed Turn
    doesn't break Stillness), next (Into the Next One), borrow (Borrowed Strength), again (Everything Comes Round),
    catch (Caught Mid-Swing), hug (Bear Hug), held (Nothing Is Too Big), idle (Planted Feet),
    goad (draws attacks with Come and Try; it does worse with it, so no build uses it)."""
    c = t.m.get('circle_turn') if t.side == 'pc' else None
    if not c:
        return 0, None
    if c.get('bare'):  # Vagrant in a Barrel, as proposed: +1 Defense only while Still
        still = getattr(t, 'moved_by', 0) != ROUND[0]
        t.Def += still - getattr(t, 'bare_now', True)
        t.bare_now = still
    if c.get('meat'):
        on = getattr(a, 'grip', None) is not t and any(getattr(e, 'grip', None) is t and e.alive() for e in foes)
        t.Def += 3 * (on - getattr(t, 'meat_now', False))
        t.meat_now = on
    if getattr(a, 'far', None) is None:
        a.far = random.random() < RANGED
    if a.far:
        return 0, None
    if getattr(t, 'intr_round', 0) == ROUND[0] or getattr(t, 'moved_by', 0) == ROUND[0]:
        return 0, None
    low = min(a.F, max(1, t.guard))
    w = random.randint(low, a.F) if random.random() < WARY else a.F
    held = getattr(a, 'grip', None) is t
    if getattr(a, 'baited', None) is t and a.bait_r >= ROUND[0] - 1:  # False Opening, as proposed: everything it has, and you know it
        w, a.baited = a.F, None
        t.shown_by.add(id(a))
    if held and c.get('feel'):  # Nothing Is Too Big, as proposed: you feel the blow coming
        t.shown_by.add(id(a))
    kept, top = a.F - w, min(t.F, 10 if held and c.get('any') else c['cap'])
    hit = min(0.95, max(0.05, (21 - t.Def) / 20))
    best, stake = 0.0, 0
    for s in range(low, min(top, a.F) + 1):  # the foe's Flame is on the table; how much of it is in the blow isn't
        p = WARY * (s - low + 1) / (a.F - low + 1) + (1 - WARY) * (s >= a.F)
        mean = (low + s) / 2 if s < a.F else a.F
        hurt = mean + a.Edge - t.Armor
        back = max(0, mean + a.Edge + c['dmg'] - a.Armor)
        v = p * (hit * hurt + back - (s - mean) * STAKE) - (1 - p) * ((1 - hit) * (a.F + a.Edge - t.Armor) + s * STAKE)
        if v > best:
            best, stake = v, s
    if id(a) in t.shown_by:  # it shows its wager first: match it, or don't try
        stake = w if w <= top else 0
        if stake:
            t.shown_by.discard(id(a))
    if not stake:
        return kept, None
    t.intr_round = ROUND[0]
    TURNS[0] += 1
    t.F -= ((stake + 1) // 2 if c.get('half') else stake) if stake < w else stake - w  # what you stake over the wager is lost
    if stake < w:
        if c.get('learn'):  # Dedicated to Foolishness, as proposed: next time that foe shows its wager
            t.shown_by.add(id(a))
        if not c['root']:
            t.moved_by = ROUND[0]
        return kept, 'broken'
    TURNS[1] += 1
    if held and c.get('free'):  # Nothing Is Too Big, as proposed: a held foe's blow doesn't use up your interrupt
        t.intr_round = 0
    if c['again'] and getattr(t, 'again_round', 0) != ROUND[0]:
        t.again_round, t.intr_round = ROUND[0], 0
    if c['borrow']:
        t.borrowed = t.T if c['borrow'] is True else c['borrow']
    if c.get('well'):
        t.vig = min(t.maxHP // 4, getattr(t, 'vig', 0) + (t.T + 1) // 2)  # Deep Well
    extra = (t.T if c.get('big') and w >= c['big'] else 0) + (t.T if held and c.get('throw') else 0)
    take(a, max(0, sim.flame(w) + a.Edge + c['dmg'] + extra - (0 if c.get('exact') and stake == w else a.Armor)))
    near = [e for e in foes if e is not a and e.alive() and not getattr(e, 'far', None)]
    if c.get('next') and near:  # Into the Next One
        take(random.choice(near), t.T)
    if c.get('catch') and a.mob is None and a.alive():  # Caught Mid-Swing: held until it spends an action to break free
        a.st['Dazed'], a.grip = 2, t
    return kept, 'turned'


def waits(a, t, exposed, armor_t):
    """Pankrash: no Strike yet, because it would leave too little Flame to stake."""
    if t.mob is not None or exposed or a.F >= 10:
        return False
    return a.F - KEEP[0] < t.guard and t.HP + getattr(t, 'vig', 0) > a.F + a.Edge - armor_t


def a_hug(t, a):
    return max(0, t.T - a.Armor)


HOLD_STAY = [0]  # how often a held foe fights on held, instead of spending an action to break free
STAKE = 1.0      # what a point of Flame is worth to the fighter, in damage
TURNS = [0, 0]   # tried, worked
BAIT = [5]       # it only baits a foe who'll have at least this much Flame
KEEP = [7]       # Flame it keeps for the foes' turns instead of Striking with it


def swell(a, n):
    """Leisure Kicks: n more Contempt. Each point is +1 Defense (and +1 to hit with kicks, in turn())."""
    was, a.contempt = a.contempt, max(0, min(a.m['pride']['cap'], a.contempt + n))
    a.Def += a.contempt - was


def torn(t):
    """A foe's Strike cost it HP: the silk tears."""
    if t.contempt and t.silk:
        t.silk -= 1  # Fine Silk
    else:
        swell(t, -t.m['pride']['tear'])


def depth(a, foes):
    """Invincible Heavy Crashing Wave, how low the fighter has sunk: 1 (2 with The First Step to
    Royalty), less Burden, and 1 each for a cup, being bloodied, and two foes or a mob at Close."""
    w = a.m['low']
    near = at_close(foes)
    odds = len(near) > 1 or any(e.mob is not None for e in near)
    return max(0, min(w['cap'], w['start'] - w['burden'] + a.cups + (a.HP <= a.maxHP // 2) + odds))


def crash_on(a, t, foes, pressed):
    """The wave: a Strike that hit t throws it into the next foe, and so on, for Depth more bodies,
    with no roll. The nth takes n + 1 damage. A mob loses a body each time it's caught."""
    w = a.m['low']
    left = depth(a, foes) + (1 if w['high'] and pressed else 0)
    up = [e for e in foes if e.alive()]
    reach = up if w['short'] else at_close(foes)  # Breaking Wave: a body can fly as far as Short
    if w['tsunami'] and 'tsunami' not in a.used and ROUND[0] >= HALO_ROUND and len(up) > 2:
        a.used.add('tsunami')
        left, reach = 99, up
    # through the mobs first, so that it's at its biggest when it reaches the rest
    line = sorted([e for e in reach if e is not t or e.mob is not None], key=lambda e: e.mob is None)
    n, caught = 0, []
    for e in line:
        while left > 0 and e.alive():
            n += 1
            left -= 1
            if e.mob is not None:
                e.mob -= 1
                continue
            d = max(1, w['dmg'] + n - e.Armor)
            e.HP -= d
            caught.append((e, d))
            break
    if caught and w['crash']:
        caught[-1][0].HP -= (a.T + 1) // 2  # Heavy Crash
    if w['back'] and len(caught) > 1 and 'back' not in a.used:
        a.used.add('back')
        for e, d in caught[:-1]:
            e.HP -= d  # Second Wave
    down = sum(not e.alive() for e in line)
    a.drops += down
    if down and w['ankle']:
        a.borrowed = a.T  # By the Ankle


SESSION = 1 / 3  # how often a once-a-session power is still there: about three fights a session
HALO_ROUND = 3  # by this round a fighter has the Halo 6 that once-a-fight Tier IV powers need


def kind(f):
    """A number from 0 to 1 that says how a foe hits: blades from 0, then bodies, then the rest."""
    if not hasattr(f, 'kind01'):
        f.kind01 = random.random()
    return f.kind01


UNSEEN = 0.1  # Head of John: how many Strikes come from somewhere you aren't looking


def rang(t, src):
    """Head of John: a blow has met the head and done nothing."""
    h = t.m['head']
    if h.get('scalp') == 'hurt':
        STAT['scalp'] += 1
        if random.random() > RANGED and src.mob is None:
            take(src, (t.T + 1) // 2 if h.get('scalp_dmg') != 'T' else t.T)
    elif h.get('scalp'):
        t.F = min(10, t.F + 1)  # Callused Scalp
    if h.get('smash') and src.mob is None and kind(src) < 0.6 and not getattr(src, 'smashed', False):
        src.smashed = True  # Broken on the Brow
        src.Edge = max(0, src.Edge - 2)
    return 0


def brow(p, t, d, src):
    """Head of John: p's head gets in the way of a Strike that has hit t (p, or a friend at Close). Keys of
    `head`: brow (what Take It on the Brow costs), flat (Flat Against the Studs), smash (Broken on the Brow), scalp
    (Callused Scalp), last (No Blade Cuts It), wall (Brow Like a Wall), and those of just_a_head()."""
    h = p.m['head']
    if not d or random.random() < UNSEEN:
        return d
    STAT['met'] += 1
    if p is t and src.total >= 20 and h.get('hard', True):  # hard: Unbreakable Head, which was the Form's until 2027
        STAT['crit'] += 1
        return rang(p, src)  # a crit goes for the head
    if getattr(p, 'brow_round' if h.get('free_int') else 'intr_round', 0) == ROUND[0] or h['brow'] is None:
        return d
    left = t.HP + getattr(t, 'vig', 0)
    after = 0 if p is t and h.get('flat') and (src.total >= 15 if h['flat'] is True else getattr(src, 'die', 0) >= h['flat'] if h['flat'] > 0 else src.total >= p.Def - h['flat']) else (d + 1) // 2  # a friend's blow only half meets you
    if p is t and h.get('last') and 'last' not in p.used and after >= left:
        p.used.add('last')
        p.intr_round = ROUND[0]
        return rang(p, src)
    if p.F >= h['brow'] and d - after >= 2:
        setattr(p, 'brow_round' if h.get('free_int') else 'intr_round', ROUND[0])
        p.F -= h['brow']
        STAT['brow'] += 1
        STAT['stopped'] += not after
        if after and h.get('scalp') == 'hurt' and src.mob is None and random.random() > RANGED:
            take(src, (p.T + 1) // 2)  # Callused Scalp, on a blow half stopped
        return after or rang(p, src)
    return d


import collections
STAT = collections.Counter()


def bite_back(p, foes, cfg):
    """Head of John, with nobody left standing: once a fight, one Strike with the teeth. `lone`: the damage it must
    do for each Tier, and `lone_flat` on top. All the Flame it has goes in, so it's Declared. If it does, the body's back on, as if Rescued."""
    h = p.m['head']
    if not h.get('lone') or 'lone' in p.used or h.get('dead'):
        return False
    p.used.add('lone')
    p.F = min(10, p.F + cfg['fpt'](p.T))
    near = [f for f in foes if f.alive()]
    t = min(near, key=lambda f: (f.mob is not None, f.Def, getattr(f, 'Armor', 0)))
    STAT['fell'] += 1
    if h.get('lone_guard') and t.mob is None and p.F < t.guard:
        t = min(near, key=lambda f: (f.mob is None and p.F < f.guard, f.mob is not None, f.Def))
        if t.mob is None and p.F < t.guard:
            return False  # not enough Flame to get past its Guard
    r = roll(max(-3, min(3, p.T - t.T)) + sim.attack_bonus(p)) + getattr(p, 'strike_hit', 0)
    if r < t.Def:
        return False
    d = max(1, sim.flame(p.F) + p.Edge + (p.T if r >= 20 else 0) + p.T - (0 if h.get('lone_pen', True) else getattr(t, 'Armor', 0)))
    take(t, d)
    p.F = 0
    if d < h['lone'] * p.T + h.get('lone_flat', 0):
        return False
    STAT['rose'] += 1
    p.st = {}
    p.HP = p.maxHP // (2 if h.get('weeks') else 4)
    return True


def just_a_head(p, allies, foes, cfg):
    """Head of John, at the end of a round, with the body down: one thing. Bite (a Press), or Shout (Keep Talking).
    Keys of `head`: shout, teeth (Bite Down), throw (Throw Me!), weeks (Four Weeks: a Strike as well)."""
    h = p.m['head']
    p.F = min(10, p.F + cfg['fpt'](p.T))
    near = [f for f in foes if f.alive()]
    if not h.get('throw') and random.random() < 0.3:
        near = []  # they've moved on, and you can't follow
    if not near:
        up = [a for a in allies if a.alive()]
        if h.get('shout') and up:
            a = min(up, key=lambda a: a.F)
            if h['shout'] == 'boon':
                random.choice(up).lucky = 1
            else:
                a.F = min(10, a.F + 1)
        return
    t = min(near, key=lambda f: (f.mob is not None, f.guard))
    net = max(-3, min(3, p.T - t.T)) + sim.attack_bonus(p)
    r = 14 if sim.AUTO else roll(net)
    if sim.AUTO or r >= t.Def:
        p.F = min(10, p.F + (sim.pressed_for(net, p.path == 'Edge', sim.hurt_half(t), max(-3, min(3, p.T - t.T))) if sim.AUTO else 2) + (r >= 15))
        if t.mob is None:
            t.press += 1
        elif r >= 15 or sim.AUTO:
            t.mob -= sim.bodies(t) if sim.AUTO else 1
        if r >= 15:
            t.F = max(0, t.F - 1)
    else:
        p.F = min(10, p.F + 1)
    if (h.get('weeks') or h.get('gnaw')) and t.alive() and (p.F >= t.guard or t.mob is not None):
        r = roll(max(-3, min(3, p.T - t.T)) + sim.attack_bonus(p))
        if r >= t.Def:
            take(t, max(1, sim.flame(p.F) + p.Edge + (p.T if r >= 20 else 0)))
            p.F, t.press = 0, 0
        else:
            p.F = max(0, p.F - 1)


def wards(t, d, src):
    """What a style's own defences take off a foe's Strike that has hit."""
    m = t.m
    c = m.get('clan')
    if c and d:
        if c['name'] == 'Stone Beetle' and (c['step'] >= 3 and not shoots(src) or c['step'] == 1 and shoots(src)) and getattr(t, 'plate', 0) != ROUND[0]:
            t.plate = ROUND[0]  # the shell: a shot, and at Tier V a blow
            d = (d + 1) // 2
        elif c.get('back') and t.F >= 1 and d >= 3 and getattr(t, 'intr_round', 0) != ROUND[0]:
            t.F -= 1
            t.intr_round = ROUND[0]  # Beetle's Back
            d = max((d + 1) // 2 if c['own'] == 'Stone Beetle' or 'back' not in t.used else 0, 0) or max(0, d - t.T)
            t.used.add('back')
    if m.get('head'):
        d = brow(t, t, d, src)
    for p in t.team if getattr(t, 'team', None) and d >= 6 else ():
        if p is not t and p.alive() and (p.m.get('head') or {}).get('wall') and t in at_close([q for q in t.team if q is not p]):
            d = brow(p, t, d, src)  # Brow Like a Wall
    if t.shielded is not None:
        who, how = t.shielded
        if who.alive():
            d = 0 if how == 'none' else (d + 1) // 2  # The Holy Plum Blossom
    if m.get('drawn_first') and 'drawn' not in t.used:
        t.used.add('drawn')  # Blades Already Drawn
        take(src, (t.T + 1) // 2)
    if m.get('blood_less') and t.HP <= t.maxHP // 2:
        d = max(1, d - m['blood_less']) if d else d  # Mendicant's Body
    if m.get('skin') and kind(src) < m['skin']:
        d = max(1, d - m.get('skin_off', 2)) if d else d  # Impervious, Skin Turns Blades
        if m.get('skin_guard') and src.mob is None:
            src.press += m['skin_guard']
    if m.get('red_less') and d and bladed(src):
        d = max(1, d - 1)  # Red God's Mantle
    if m.get('near_less') and d and not shoots(src):
        d = max(1, d - m['near_less'])
    if t.kettled == ROUND[0]:
        return (d + 1) // 2
    left = t.HP + getattr(t, 'vig', 0)
    if getattr(t, 'intr_round', 0) == ROUND[0]:
        if m.get('ward2') and 'ward2' not in t.used and d >= min(6, left) and t.F + m['ward'] >= 0:
            t.used.add('ward2')  # Second Ward
            t.F += m['ward']
            return (d + 1) // 2
        return d
    if m.get('reflect') and 'reflect' not in t.used and (d >= 8 or d >= left) and t.F >= m.get('reflect_cost', 0):
        t.used.add('reflect')  # Turn All Edges
        t.F -= m.get('reflect_cost', 0)
        t.intr_round = ROUND[0]
        take(src, d)
        return 0
    if t.cancels and (d >= 8 or d >= left) and t.F >= m.get('cancel_cost', 0):
        t.F -= m.get('cancel_cost', 0)
        t.cancels -= 1  # Pure Vessel, Unbreakable
        if (m.get('gem') or {}).get('through'):
            take(src, t.T)  # Stone All Through
        t.intr_round = ROUND[0]
        return 0
    if m.get('kettle') and 'kettle' not in t.used and d >= 5:
        t.used.add('kettle')
        t.intr_round, t.kettled = ROUND[0], ROUND[0] if m['kettle'] != 'one' else 0
        return (d + 1) // 2
    if 'ward' in m and not t.solid and d >= min(4 + max(0, -m['ward']), left) and t.F + m['ward'] >= 0 and t.warded < m.get('ward_uses', 99):
        t.warded += 1
        t.intr_round = ROUND[0]  # Take It on the Brow, Drift Aside, Spinning Ward
        t.F = min(10, t.F + m['ward'])
        drifted(t)
        if m.get('ward_back') and not shoots(src):
            take(src, max(0, t.T - getattr(src, 'Armor', 0)))  # Ward of Knives
        return (d + 1) // 2
    return d


# Twenty Five Purities Path: the eye that can't close (styles.md). `eye` holds: floor (the lowest
# Clarity you can choose), nomark (the most HP a wound can take without marking you), loathe
# (Self-Loathing Clarity, times what it hurt), away (Look Away), later (I Already Knew), shared and both
# (They See It Too, Broken Mirror), clash (Refuse), shield (Armor while unmarked), spring (Ovis's Clear
# Spring), seek and need (which gambit, and the Clarity it needs), and from before the tidy-up numb, less and flame,
# clean (Not a Mark on You), dmg (what a point adds to a Strike), crit (Every Weakness), pen (the Twenty
# Five Cuts keystone), perfect (The Perfect Cut), font (The Font Within's Form bonus), unmarked (Nothing Got In: 'clear' is a clear moment).
EYEKN = dict(gap=1)
LOOK = [None]  # always this Clarity, or None to choose each turn


def clarity(a, tgts):
    """How clearly this fighter looks this turn."""
    e = a.m['eye']
    if LOOK[0] is not None:
        return max(e['floor'], LOOK[0])
    ready = a.F + 2 >= min(t.guard for t in tgts)
    top = e.get('cap', 3) + bool(e.get('spring') and 'font' in a.used)  # Ovis's Clear Spring
    if e.get('chicken'):  # with something else to spend Clarity on than Strikes
        return max(e['floor'], 0 if a.HP <= 3 else 1 if a.HP <= 6 else top)
    return max(e['floor'], 0 if not ready or a.HP <= 3 else 1 if a.HP <= 6 else top)


def gaze(a, src=None):
    """You miss, or a foe draws blood: you see your own failure just as clearly."""
    e = a.m['eye']
    n = max(0, a.look - e.get('less', 0))
    if not n:
        return
    if e.get('away') and 'away' not in a.used and a.HP <= n + a.maxHP // 4:
        a.used.add('away')
        a.look = 0
        return
    if e.get('flame') and 'knew' not in a.used:
        a.used.add('knew')
        if not LESS_FLAME[0]:  # I Already Knew
            a.F = min(10, a.F + n)
        return
    if src is not None and e.get('shared'):
        take(src, n)  # They See It Too
    if e.get('later') and getattr(a, 'put_off', 0) != ROUND[0] and not a.later:
        a.put_off, a.later = ROUND[0], n  # I Already Knew: it comes at the end of your next turn
        return
    a.HP -= n
    if e.get('loathe'):
        a.sore = n * int(e['loathe'])


def drifted(t, n=1):
    """Flying Snow: something has carried you along while you're light."""
    if t.m.get('snow') and not t.solid:
        t.drift = min(t.m['snow']['cap'], t.drift + n)


def weigh(c, solid):
    """Flying Snow: take your weight back, or let it go. Light is hard to hit and solid is easy."""
    if c.solid != solid:
        sn = c.m['snow']
        c.solid = solid
        c.Def += (-1 if solid else 1) * (sn['light'] + sn['open'])


def in_stone(c, on):
    """Diamond Soul: into Gem Skin or out of it. The old tree's `stone` and the `gem` it is now."""
    c.stone = on
    c.Armor = min(sim.ARMOR_CAP, c.bare_armor + ((c.m.get('gem') or {}).get('base', 3) + ((c.m.get('gem') or {}).get('more', 0)) + getattr(c, 'spare', 0) if on else 0))


SORCERY = [0.1]  # how many foes fight with sorcery (about the compendium's share)
TWICE = [10]  # No Hesitation: damage bonus left past Armor that makes a second Strike worth more than a Press
GEM = dict(keep=2, soft=True, bold=0.3)  # Flame kept for throwing; whether it ever lets the skin go; how hurt a borrower is before staying hard


def lend(q, giver):
    """Lend the Skin: Gem Skin for someone else, price and all (None: it's over)."""
    q.lent, q.hard = giver, bool(giver)
    q.Armor = min(sim.ARMOR_CAP, q.unlent + (giver.m['gem'].get('lent', 3) if q.hard else 0))


def drops_it(a, tgts):
    """Would a full Strike this turn drop a foe that a half-strength one wouldn't?"""
    t = min(tgts, key=lambda e: (e.mob is None, e.guard if e.mob is None else 0))
    hit = a.F + 2 + a.Edge - getattr(t, 'Armor', 0)
    left = t.HP + getattr(t, 'vig', 0) if t.mob is None else 0
    return t.mob is None and a.F + 2 >= t.guard and (hit + 1) // 2 < left <= hit + getattr(a, 'hard_for', 0)  # with what Patience of Stone has saved


def loan_turn(a, tgts):
    """Someone wearing a lent skin starts a turn: hard while hurt, or when there's no Strike to make."""
    if not a.lent.alive():
        return lend(a, None)
    a.hard = not (drops_it(a, tgts) or a.HP > a.maxHP * GEM['bold'] and a.F + 2 >= min(e.guard for e in tgts))
    a.Armor = min(sim.ARMOR_CAP, a.unlent + (a.lent.m['gem'].get('lent', 3) if a.hard else 0))


def gem_turn(a, allies, tgts):
    """The start of a Diamond Soul fighter's turn: whose skin is on, and who gets it.
    Hard unless letting go drops a foe that a half-strength Strike wouldn't."""
    g = a.m['gem']
    soft = GEM['soft'] and 'cap' not in a.used and drops_it(a, tgts)
    if 'cap' in g and 'cap' not in a.used and ROUND[0] >= HALO_ROUND:
        a.used.add('cap')
        in_stone(a, True)
        return 1
    a.thorny = -9
    a.spare = int(bool(g.get('spare')) and not any(p.lent is a and p.alive() for p in allies))  # Two at Once: wear the other one
    in_stone(a, not soft)
    if g.get('boon') and getattr(a, 'struck_hard', False) and not (g['boon'] == 'once' and 'patient' in a.used):
        a.used.add('patient')
        a.lucky = max(getattr(a, 'lucky', 0), 1)  # Patience of Stone: you were hit while hard
    a.struck_hard = False
    alone = not [p for p in allies if p is not a and p.alive()] or g.get('selfish')
    if g.get('layer') and not soft and getattr(a, 'layers', 0) < g.get('layers', 1) and a.F >= (g.get('lend') or 0) and a.HP <= a.maxHP * g.get('layer_at', 0.75) and (
            alone or a.HP <= a.maxHP // 2):
        a.layers = getattr(a, 'layers', 0) + 1  # Lend the Skin on yourself: a second layer
        a.F -= g.get('lend') or 0
        a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + round(g['layer'] * a.T))
        return
    if g.get('whole') and alone and 'all' not in a.used and not soft and ROUND[0] >= HALO_ROUND and a.F >= 3 and len(tgts) >= g.get('whole_at', 2):
        a.used.add('all')  # One Stone, on your own
        a.F -= 3
        a.thorny = ROUND[0]
        return 1
    if g.get('selfish'):
        return
    out = [p for p in allies if p.lent is a and p.alive()]
    for p in out if 'all' in a.used else []:
        if p.loan == 'round':
            lend(p, None)
            out = [q for q in out if q is not p]
    if len(out) >= (2 if g.get('two') else 1):
        hurt = [p for p in allies if p is not a and p.alive() and id(p) not in a.used and not p.lent and p.Armor < 2 and p.HP <= p.maxHP // 2]
        if not (g.get('give') and hurt and a.F >= (g.get('lend') or 0)) or soft or has(a, 'Dazed') or has(a, 'Stunned'):
            return
        lend(out[0], None)  # it moves on to someone who needs it more
        out = out[1:]
    if soft or g.get('lend') is None or has(a, 'Dazed') or has(a, 'Stunned'):
        return
    up = sorted([p for p in allies if p is not a and p.alive() and p.Armor < 2 and not p.lent], key=lambda p: p.HP / p.maxHP)
    if g.get('all') and 'all' not in a.used and ROUND[0] >= HALO_ROUND and a.F >= 3 and len(up) > 1:
        a.used.add('all')  # One Stone
        a.F -= 3
        a.thorny = ROUND[0] if g.get('whole') else -9
        for p in up:
            p.loan = 'round'
        g_cost = 1
    elif up and a.F >= g['lend'] and not (g.get('lone_layer') and a.HP <= a.maxHP // 2):
        a.F -= g['lend']
        up = up[:2 if g.get('two') else 1]
        g_cost = 0
        for p in up:
            p.loan = 'stays'
    else:
        return
    for p in up:
        p.unlent = p.Armor
        lend(p, a)
        if g.get('give') and id(p) not in a.used:
            a.used.add(id(p))  # a fresh skin: vigor, the first time each fight for each person
            p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + round(g['give'] * a.T))
    return g_cost


def thrown(t, d, src):
    """A foe's Strike has hit t. Diamond Soul fighters throw their hardness at it. Keys of `gem`:
    throw (Thrown Skin's cost), turn (Turn the Word's), far (Longer Throw), guard (Glittering Guard),
    back (Send It Back), lend, two, all (Lend the Skin, Two at Once, One Stone), twice (Thrown Skin on
    yourself), more (other Armor while hard), through (Stone All Through), calm (Facet of Calm), boon
    (Patience of Stone), layer and give (vigor, x Tier, the first time you or a friend get a fresh skin),
    spare (Two at Once, worn by you), whole (One Stone hurts whoever hits it), cap (the capstone)."""
    if not hasattr(src, 'sorcery'):
        src.sorcery = random.random() < SORCERY[0]
    giver = t if t.stone else t.lent if t.hard else None  # One Stone: whoever hits the skin is hurt by it, until your next turn
    if t.stone and 'cap' in t.used and d > 0:  # The Worldstone Whole
        take(src, t.m['gem']['cap'] * t.T)
        d = (d + 1) // 2
    if giver and getattr(giver, 'thorny', -9) >= 0 and d > 0:
        take(src, giver.T * giver.m["gem"].get("thorn", 1))
    for p in t.team:
        g = p.m.get('gem')
        if not g or not p.stone or not p.alive():
            continue
        near = p is t or t in at_close([q for q in t.team if q is not p])
        if g.get('selfish') and p is not t:
            continue  # what is it worth to you alone?
        if g.get('altruist') and p is t:
            continue
        if g['guard'] and near and p is not t and t.Armor < sim.ARMOR_CAP and d > 0:
            d -= 1
        if getattr(p, 'intr_round', 0) == ROUND[0] or not near and not g['far']:
            continue
        cost = g['turn'] + max(0, src.T - p.T) if g['turn'] is not None else 99
        if src.sorcery and p.F >= cost and d >= 4:
            p.intr_round = ROUND[0]
            p.F -= cost
            if g.get('back') and 'back' not in p.used:
                p.used.add('back')
                take(src, 2 * p.T)
            return 0
        cut = p.Armor - min(sim.ARMOR_CAP, t.Armor + (g['guard'] and near))
        if p is not t and cut >= 2 and p.F >= g['throw'] and d >= 3:
            p.intr_round = ROUND[0]
            p.F -= g['throw']
            d = max(0, d - cut)
        elif p is t and g.get('twice') and p.F >= g['throw'] and d >= g.get('worth', 3):
            p.intr_round = ROUND[0]
            p.F -= g['throw']
            d = max(1, d - p.Armor)  # Thrown Skin on yourself: your Armor counts twice
        if p is t and d > 0:
            p.struck_hard = True
    return d


def shoots(f):
    if getattr(f, 'far', None) is None:
        f.far = random.random() < RANGED
    return f.far


def shaken(t, d):
    """Shivering Arrow: a hard hit costs a held draw a stage."""
    j = t.m['judge']
    if t.hold and d >= j['tough'] * t.T:
        if j['keep'] and 'keep' not in t.used:
            t.used.add('keep')  # Breath Held Long
        else:
            t.hold -= 1


def loose(a, t, enemies, allies):
    """The arrow goes: a Strike with all the Flame and everything the draw has built."""
    j, n = a.m['judge'], a.hold
    a.hold = 0
    legend, jd = n >= 4, t is a.judged
    if not jd:
        n = min(n, 1)
    sure = legend and jd
    if jd and j['named'] and 'named' not in a.used:
        a.used.add('named')  # Named Arrow
        sure = True
    if not sure and CLASH[0] and clash(a, t, a.m):
        a.F = 0
        return
    r = roll(max(-3, min(3, a.T - t.T)) + jd) + a.strike_hit + min(j['aim'], max(0, n - 1))
    if r < t.Def and not sure:
        a.F = max(0, a.F - 1)
        return
    crit = r >= 20 or legend and jd
    d = sim.flame(a.F) + a.Edge + ARROW['edge'][n] + (a.T if crit else 0) + (j['seek'] + (j['bane'] if getattr(t, 'guilty', False) else 0) if jd else 0)
    pen = n >= j['stone']
    a.F = 0
    take(t, max(1, d - (0 if pen else getattr(t, 'Armor', 0))))
    t.press = 0
    if j['line'] and n >= 3:
        near = [e for e in at_close(enemies) if e is not t]
        if near:
            take(near[0], max(1, (d + 1) // 2 - (0 if pen else getattr(near[0], 'Armor', 0))))  # Whiskers Blown Off
    if not t.alive():
        a.drops += 1
        if j['horizon'] and legend and 'horizon' not in a.used:
            a.used.add('horizon')
            a.hold = 2  # Over the Horizon
        if jd and j['joy'] and 'joy' not in a.used:
            a.used.add('joy')
            for p in allies:
                if LESS_FLAME[0]:
                    p.lucky = 1
                else:
                    p.F = min(10, p.F + j['joy'])


def archer_turn(a, allies, enemies, cfg):
    """Shivering Arrow. judge=dict(top= the most Hold, wait= 0 lets go when it
    pays, 1 at once, 9 only at the top; the rest are nodes)."""
    j = a.m['judge']
    up = [e for e in enemies if e.alive() and e.mob is None]
    if not up:
        a.hold = min(a.hold, 1)
        return turn(a, allies, enemies, cfg, True)
    if a.judged is None or not a.judged.alive():
        a.judged = max(up, key=lambda e: (e.turns, e.HP))
        if j['aloud'] and 'aloud' not in a.used:
            a.used.add('aloud')
            a.judged.F = max(0, a.judged.F - 2)  # Say It Aloud
    t = a.judged
    if has(a, 'Stunned') or has(a, 'Prone'):
        a.hold = 0
    small = t.HP <= a.Edge + a.F + 2 and t.turns < 2
    if not a.hold and small:
        return turn(a, allies, enemies, cfg, True)  # not worth an arrow: Press and Strike
    a.F = min(10, a.F + cfg['fpt'](a.T))
    acts = 0 if has(a, 'Stunned') else 1 if has(a, 'Dazed') else 2
    if has(a, 'Poisoned'):
        a.HP -= a.st['Poisoned']
        acts -= a.st.get('purge', 1)
        a.st.pop('Poisoned'); a.st.pop('purge', None)
    if acts > 0 and a.alive():
        if a.hold < j['top']:
            a.hold += 1
        if acts:
            a.F = min(10, a.F + ARROW['flame'])  # drawing, or holding it at the top
            acts -= 1
        n = a.hold
        armor = 0 if n >= j['stone'] else getattr(t, 'Armor', 0)
        kills = a.F + a.Edge + ARROW['edge'][n] - armor >= t.HP + getattr(t, 'vig', 0)
        go = a.F >= t.guard and (kills or j['wait'] == 1 or n >= j['top'] and (j['wait'] == 9 or a.F >= 8) or not j['wait'] and a.F >= 10 and n >= 3)
        if acts > 0 and go:
            loose(a, t, enemies, allies)
            acts -= 1
        elif acts > 0:
            a.F = min(10, a.F + 1)  # Gather
    if a.hold >= 3 and j['hear'] and t.alive():
        t.F = max(0, t.F - 1)  # It Can Hear the String
    tick(a)


def bigger(a, t):
    return t.mob is None and (t.turns > 2 or t.T > a.T)


def great_palm(a, t):
    """Empty Palms: throw everything as one palm? For something bigger than you, or to finish it."""
    p = a.m.get('palm')
    return bool(p and p['n'] and p['great'] and t.mob is None and (p['great'] == 'always' or bigger(a, t)))


def palm_dmg(a, t, great=False):
    p = a.m['palm']
    return p['dmg'] + (p.get('plus', PALM['great']) if great and bigger(a, t) else 0)


def flurry(a, t, enemies, hit):
    """The rest of the palms. `hit`: the first one landed."""
    p, again, landed, swept = a.m['palm'], a.m['palm']['again'], [t] if hit else [], False
    left = p['n'] + getattr(a, 'restrained', 0)
    thrown_, chain = left, p.get('chain')
    while left:
        left -= 1
        up = [e for e in enemies if e.alive()]
        if not up:
            break
        e = next((e for e in up if e.mob is None and e.HP <= palm_dmg(a, e)), t if t.alive() else up[0])
        net = max(-3, min(3, a.T - e.T))
        if e.mob is not None and swept:
            continue
        r = roll(net)
        if r < e.Def and again:
            r, again = roll(net), False  # No Wasted Palm
        if r >= e.Def:
            landed.append(e)
            swept = swept or e.mob is not None and not p.get('bodies')  # the extra palms take one body between them, or one each (A Palm for Everyone)
            take(e, palm_dmg(a, e))
            a.drops += not e.alive()
        if not left and chain and len(landed) > thrown_:
            left, chain = 1, False  # Every Palm Lands: one more palm
    if p.get('sap') and len({id(e) for e in landed}) > 1:
        for e in {id(e): e for e in landed}.values():
            e.F = max(0, e.F - 1)  # A Palm for Everyone, as it was before 29 December 2026
    if p['all'] and len(landed) > p['n']:
        if LESS_FLAME[0]:  # Every Palm Lands, as it was: 1 more damage from the last one
            if landed[-1].alive() and landed[-1].mob is None:
                take(landed[-1], PALM['all'])
                a.drops += not landed[-1].alive()
        else:
            a.F = min(10, a.F + PALM['all'])
    for e in {id(e): e for e in landed}.values():
        if p['many'] and landed.count(e) > 1:
            e.howled = True  # Too Many to Count: a curse on its next attack
    if p['boom'] and len(landed) > 2 and 'boom' not in a.used and ROUND[0] >= HALO_ROUND:
        a.used.add('boom')  # Empty Palm Vanquishes the Wicked
        for e in at_close(enemies):
            take(e, max(1, a.T - getattr(e, 'Armor', 0)))
            if e.mob is None:
                e.st['Dazed'] = 1


def leftover(a, m, allies, enemies, acts):
    """No Strike this turn: what the spare action goes on. Returns the actions left."""
    if m.get('third'):  # Single Point's extra action, with nothing better to do: Guard Up if hurt or it's full of Flame, or Gather
        hurt = a.F >= 8 or a.HP <= a.maxHP // 2
        for way in (('guard', 'gather') if m['third'] == 'guard' or m['third'] is True and hurt else ('gather', 'guard'))[:acts]:
            if way == 'gather' and not a.gathered:
                a.F, a.gathered = min(10, a.F + 1 + m.get('gather', 0)), True
            elif way == 'guard' and not getattr(a, 'up', False):
                a.up = True
                a.Def += 2
        return 0
    if (m.get('snow') or {}).get('idle') == 'gather':
        a.F = min(10, a.F + 1)
        return acts - 1
    if (m.get('snow') or {}).get('idle') == 'guard' and not a.solid:
        a.up = True  # Guard Up while it floats
        a.Def += 2
        return acts - 1
    if (m.get('snow') or {}).get('mock') and a.F >= 1:
        near = [e for e in enemies if e.alive() and e.mob is None]
        if near:
            e = max(near, key=lambda e: (e.turns, e.F))
            a.F -= 1  # Mock and Bound
            if roll(max(-3, min(3, a.T - e.T)) + sim.attack_bonus(a)) >= e.Def:
                e.goaded = a
                STAT['mock'] = STAT.get('mock', 0) + 1
            else:
                a.F = max(0, a.F - 1)
            drifted(a, int(m['snow']['per'] < 2))
            return acts - 1
    if m.get('prayer') and 'prayer' not in a.used:
        a.used.add('prayer')  # Prayer of Forgiveness
        a.F = min(10, a.F + m['prayer'])
        return acts - 1
    if m.get('soul'):
        acts -= pyre(a, enemies)
        if acts and a.m['soul'].get('spare'):
            acts -= soul_turn(a, acts, True)
        if not acts:
            return 0
    if m.get('circle_turn'):
        c = m['circle_turn']
        if c.get('drag') and a.F >= 4:
            e = next((e for e in enemies if e.alive() and e.mob is None and getattr(e, 'far', None)), None)
            if e is not None:
                a.F -= 2
                if roll(a.T - e.T) >= e.Def:
                    e.far = False
                return acts - 1
        if c.get('grab') and a.F >= c['grab'] and not any(e.alive() and getattr(e, 'grip', None) is a for e in enemies):
            near = [e for e in enemies if e.alive() and e.mob is None and not getattr(e, 'far', None)]
            if near:
                e = max(near, key=lambda e: (e.turns, e.HP))
                a.F -= 3
                if roll(a.T - e.T) >= e.Def:
                    e.st['Dazed'], e.grip = 2, a
                return acts - 1
        if c.get('bait'):
            for e in sorted((e for e in enemies if e.alive() and e.mob is None and not getattr(e, 'far', None)), key=lambda e: -e.F):
                f = e.F + 3  # about what it will have when it Strikes
                if max(a.guard, BAIT[0]) <= f <= min(a.F - 1, c['cap']):
                    a.F -= 1
                    if roll(a.T - e.T) >= e.Def:
                        e.hates = e.baited = a
                        e.bait_r = ROUND[0]
                    else:
                        a.F = max(0, a.F - 1)
                    return acts - 1
        a.F = min(10, a.F + c['idle'])  # Planted Feet
        if c.get('goad'):
            near = [e for e in enemies if e.alive() and e.mob is None and not getattr(e, 'far', None)]
            if near:
                max(near, key=lambda e: (e.turns, e.F)).goaded = a  # Hatred of you, until the end of its next turn
                return acts - 1
        a.F = min(10, a.F + 1)  # Gather
        return acts - 1
    if m.get('burn') and not m['burn']['free']:
        sweat(a, m, enemies)
        return acts - 1
    return acts


def blossom(a, allies, enemies):
    """The Holy Plum Blossom: once a fight, nobody inside is hurt for a round, and
    foes inside when it opens burn."""
    if 'blossom' in a.used or ROUND[0] < HALO_ROUND or not burn_soul(a, BURN['blossom'][0](a.T)):
        return 0
    a.used.add('blossom')
    for p in allies:
        if p.alive():
            p.shielded = (a, 'none')
    for e in at_close(enemies):
        take(e, BURN['blossom'][1](a.T))
    return 1


def sweat(a, m, enemies):
    """Demon Flips the Cart: Burning Sweat."""
    for e in at_close(enemies):
        d = a.T - max(0, getattr(e, 'Armor', 0))
        if d > 0:
            take(e, d)
        if m['burn']['scald'] and e.mob is None:
            e.press += 1


MOUNT_HP = [4, 2]  # a mount's HP: this much, and this much more a Tier


def riding(c):
    return bool(getattr(c, 'mount', None))


def mount_hit(t, d, src=None):
    """The mount takes it. Wrecked at 0, and its rider is thrown."""
    rd = t.m['ride']
    t.mount = max(0, t.mount - max(0, d - t.mount_armor))
    if t.mount == 0 and rd.get('stubborn') and 'stub' not in t.used:
        t.used.add('stub')  # Stubborn Thing
        t.mount = 1
    if t.mount == 0:
        t.speed = 0
        if not rd.get('roll'):
            t.st['Prone'] = 9
            t.HP -= 2
        if rd.get('last') and 'last' not in t.used and src is not None:
            t.used.add('last')  # Not Without a Fight
            take(src, max(0, 2 * t.T - max(0, getattr(src, 'Armor', 0))))


def mounted(t, d, src):
    """Rider of the Endless Path: a foe's Strike has hit someone riding."""
    rd = t.m['ride']
    if rd.get('guard') and getattr(t, 'intr_round', 0) != ROUND[0] and d >= 3 and t.F >= 1:
        t.intr_round = ROUND[0]  # Between You and the Blade: the mount takes part of the blow
        t.F -= 1
        t.speed = min(rd['cap'], t.speed + rd.get('pulse', 0))  # Shared Pulse
        part = min(d, 4 if rd.get('temper') and rd['nature'] == 'machine' else 2, t.mount)
        d -= part
        tm = rd.get('temper')
        if tm and rd['nature'] == 'shade':
            part = 0  # Temper: the blow goes through it
        elif tm and random.random() > RANGED:
            if rd['nature'] == 'beast':
                take(src, max(0, (t.T + 1) // 2 + 1 - max(0, getattr(src, 'Armor', 0))))
        mount_hit(t, part + t.mount_armor if part else 0, src)  # its Armor doesn't help here
        if not t.mount:
            return d
    if rd.get('nothing') and t.mount * 2 > t.mount_max and t.F >= 3 and d >= t.HP + getattr(t, 'vig', 0) and 'nki' not in t.used:
        t.used.add('nki')  # Nothing Kills It
        t.mount, t.speed = 0, 0
        t.st['Prone'] = 9
        t.HP, t.F = 1, 0
        return 0
    return d


def ride_def(t):
    """+1 against foes on foot while mounted, and a rider's Slipstream for allies on foot at Close."""
    if not getattr(t, 'm', None) or t.side != 'pc':
        return 0
    if riding(t):
        return 1 + t.m['ride'].get('stream', 0) + (2 if getattr(t, 'veil', 0) == ROUND[0] else 0)
    return (1 if any(p is not t and p.alive() and riding(p) and p.m['ride'].get('slip') and t in at_close([q for q in p.team if q is not p]) for p in t.team) else 0)


def take(t, d, src=None):
    if t.mob is not None:
        k = max(1, d // t.thr)
        t.mob = max(0, t.mob - k)
        return
    m = getattr(t, 'm', None)
    if m is not None and m.get('outside') and src is not None and getattr(t, 'intr_round', 0) != ROUND[0]:
        if t.F >= m.get('coil_cost', 0) and ('coil' not in t.used or m.get('coil_round')) and (d >= ((4 + m.get('coil_cost', 0)) if m.get('coil_round') else 6) or d >= t.HP + getattr(t, 'vig', 0)):
            t.intr_round = ROUND[0]
            again = 'coil' in t.used and m.get('step_once', True)
            t.used.add('coil')
            if m['outside'] == 'step' and not again and t.F >= 3 and not getattr(t, 'unfocused', False):
                t.F -= 3  # Outside the Moment: the Strike misses
                return
            t.F -= m.get('coil_cost', 0)
            d //= 2  # Coil Away
    if m is not None and src is not None and getattr(t, 'team', None):
        d = thrown(t, d, src)
    if m is not None and src is not None:
        d = wards(t, d, src)
    if m is not None and (m.get('low') or {}).get('bottom') and src is not None and d >= t.HP and 'bottom' not in t.used and not m['low']['burden']:
        t.used.add('bottom')
        if random.random() < SESSION:  # Nowhere Left to Fall
            t.HP, d = 1, 0
    if m is not None and t.halves and d >= 6:
        t.halves -= 1
        d //= 2
        if m.get('halve') and m.get('seals'):
            t.intr_round = ROUND[0]  # Take It on the Brow is an interrupt, so no seal breaks this round
    if m is not None and getattr(t, 'ash', 0) and d >= 2 * t.T:
        t.ash -= 1
        d = max(0, d - t.T)
    if m is not None and m.get('judge') and src is not None:
        shaken(t, d)
    if getattr(t, 'beast', False):
        mended(t)
    v = getattr(t, 'vig', 0)
    if m is not None and src is not None and getattr(t, 'hymn', (0, 0))[0] and ROUND[0] <= t.hymn[1] + 1 and d > 1:
        d, t.hymn = max(1, d - t.hymn[0]), (0, 0)  # Hymn for the Road
    if m is not None and m.get('road') and src is not None:
        d = on_the_road(t, d, src)
        t.miles = min(t.m['road'].get('cap', 5), t.miles + getattr(t, 'owed', 0))
        t.owed = 0
    if m is not None and riding(t) and src is not None:
        d = mounted(t, d, src)
    if m is not None and m.get('seals') and src is not None:
        d = soften(t, d, src)
    if m is not None and src is not None and getattr(t, 'gated', None) is src:
        d = max(0, d - t.T)  # Stand in the Gate
    if m is not None and src is not None and d > 0:
        if t.HP <= t.maxHP // 2:
            src.guilty = True  # it hits someone who is bloodied
        if m.get('hunt') and m['hunt'].get('hard') and t.prey is not None and t.prey.alive() and getattr(t, 'pained', 0) != ROUND[0]:
            t.pained = ROUND[0]  # Hardship
            breathe(t, 1)
        if m.get('hunt') and m['hunt'].get('bridle') and t.prey is src and d < t.HP + v:
            bridle(t, src)
        if getattr(t, 'shut', 0) == ROUND[0]:
            t.breath += 1  # Shut the Gate: past the limit too
        for q in getattr(t, 'team', ()):  # what a hunter does about an ally's wounds
            h = q.m.get('hunt') if q is not t and q.alive() and q.m else None
            if h and h.get('guard') and src.side != q.side and random.random() < NEAR[0]:
                if h.get('hard') and q.prey is not None and q.prey.alive() and getattr(q, 'pained', 0) != ROUND[0]:
                    q.pained = ROUND[0]  # Hardship
                    breathe(q, 1)
                if h.get('bridle') and (q.prey is src or h.get('vow') and src.mob is None and getattr(q, 'vowed', 0) != ROUND[0]):
                    was = q.prey
                    q.prey = src
                    if bridle(q, src):
                        q.vowed = ROUND[0] if was is not src else getattr(q, 'vowed', 0)
                    else:
                        q.prey = was
    if m is not None and d >= t.HP + v + getattr(t, 'hide', 0):
        if getattr(t, 'saves', 0):
            t.saves -= 1
            d = 0
        elif getattr(t, 'not_yet', 0):
            t.not_yet -= 1
            d //= 2
        elif not any('last' in q.used for q in getattr(t, 'team', ())):  # Last Press: one a fight, whoever has it
            for q in getattr(t, 'team', ()):
                if q is not t and q.alive() and q.m.get('last_press') and q.F >= q.m.get('last_cost', 0):
                    q.used.add('last')
                    q.F -= q.m.get('last_cost', 0)
                    d = t.HP + v - 1 - (0 if q.m.get('last_bare') else q.T)
                    break
    if v:
        soak = min(v, d); t.vig = v - soak; d -= soak
    if getattr(t, 'beast', False):
        t.old_vig = min(t.old_vig, t.vig)
        soak = min(t.hide, d); t.hide -= soak; d -= soak
        if soak and not t.hide:
            hide_breaks(t)
    was_up = m is not None and t.HP > t.maxHP // 2
    t.HP -= d
    if was_up and t.HP <= t.maxHP // 2:
        bargain(t)
    if m is not None and m.get('eye') and src is not None:
        if d > 0:
            if d > m['eye'].get('nomark', 0):
                t.marked = True
                t.Armor -= t.lit
                t.lit = 0
            if t.HP > 0 and d > m['eye'].get('numb', 0) and t.stung != ROUND[0]:
                t.stung = ROUND[0]
                gaze(t, src)
        elif m['eye'].get('unmarked') and getattr(t, 'proud', 0) != ROUND[0]:
            t.proud = ROUND[0]
            if m['eye']['unmarked'] == 'clear':
                t.clear = 1
            else:
                t.F = min(10, t.F + 1)  # Nothing Got In
    if m is not None and m.get('pride') and src is not None and d > 0:
        torn(t)
    if m is not None and t.HP <= 0 and d > 0 and getattr(t, 'shown', 0) >= SOUL['whole']:
        t.shown = 0
        shell_bursts(t)
    if m is not None and m.get('life_cut') and t.HP <= 0 and (getattr(t, 'dying', False) or 'life' not in t.used):
        t.used.add('life')  # The Life Cut: on your feet until the end of your next turn
        t.HP, t.dying = 1, True
    if was_up and m.get('blood_vig') and 0 < t.HP <= t.maxHP // 2 and 'steam' not in t.used:
        t.used.add('steam')  # Steaming Body
        t.vig = min(t.maxHP // 4, getattr(t, 'vig', 0) + m['blood_vig'] * ((t.T + 1) // 2))
    if was_up and m.get('font') and 0 < t.HP <= t.maxHP // 2 and 'font' not in t.used and getattr(t, 'intr_round', 0) != ROUND[0]:
        t.used.add('font')  # The Font Within
        t.intr_round = ROUND[0]
        t.HP = min(t.maxHP, t.HP + m['font'] * t.T)
        if m.get('spring_flame'):
            t.F = max(t.F, t.F_start)
    if was_up and m.get('bloodied_flame') and 0 < t.HP <= t.maxHP // 2 and 'bf' not in t.used:
        t.used.add('bf')
        t.F = min(10, t.F + m['bloodied_flame'])  # Devil-bound: the devil wants you alive


# Five Elements Internal Technique, a companion art (styles.md#companion-arts):
# seals=dict(answers=..., ups=..., pair=..., cycle=..., cap=...), and since the tidy-up of 29 December 2026
# free (a fed seal costs and gives no Flame), fire (its damage), own (more vigor with no ally at Close) and
# hold (how often The Mountain Leans costs the foe a turn). five_elements.py plays it. A foe's element is drawn
# to match the compendium's Attacks lines: about half blades and guns, four in
# ten bodies, and the rest split between the other three.
CYCLE = ('wood', 'fire', 'earth', 'metal', 'water')
ELEMENTS = ('metal',) * 10 + ('wood',) * 8 + ('fire', 'earth', 'water')
BESIDE = 0.6  # how often an ally is at Close to you
SOFTEN = [1]   # what a seal takes off a hit
BUSY = [0.0]   # how often your interrupt is already spent on something else


def after(el):
    return CYCLE[(CYCLE.index(el) + 1) % 5]


def feeds(c):
    """The seal the last one fed, if it still holds. One Feeds the Other needs both answers."""
    s = c.m['seals']
    if c.last is None or not (s.get('cycle') or s.get('pair')):
        return None
    nxt = after(c.last)
    if nxt in c.broken or not s.get('cycle') and not {c.last, nxt} <= set(s['answers']):
        return None
    return nxt


def break_seal(c, el, self_made=False):
    s = c.m['seals']
    fed = c.last is not None and el == after(c.last)
    STAT['seal'] += 1
    c.run = c.run + 1 if fed else 1
    c.broken.add(el)
    c.held = c.last = el
    if fed and s.get('cycle') and not s.get('free'):  # Each Feeds the Next, before 29 December 2026
        c.F = min(10, c.F + FEED[self_made])
    if s.get('cap') and c.run == 5 and (s['cap'] != 'halo' or ROUND[0] >= HALO_ROUND):  # Five Breaths, One Body
        c.whole, c.run, c.broken = True, 0, set()
        STAT['whole'] += 1


def soften(t, d, src):
    """A foe's hit breaks a seal, for your interrupt."""
    s = t.m['seals']
    if d < 2 or getattr(t, 'intr_round', 0) == ROUND[0]:
        return d
    if BUSY[0] and random.random() < BUSY[0]:
        t.intr_round = ROUND[0]
        return d
    if not hasattr(src, 'element'):
        src.element = random.choice(ELEMENTS)
    can = [src.element] if src.element not in t.broken else []
    if feeds(t):
        can = [feeds(t)]  # fed: any hit will do
    if not can:
        return d
    t.intr_round = ROUND[0]
    break_seal(t, can[0])
    return max(0, d - s.get('soft', SOFTEN[0]))


def answer(a, t, enemies):
    """The next attack that hits lets the element go. Returns True if it ignores Armor this turn.
    Water's step and Earth's push aren't counted: there are no bands here."""
    s = getattr(a, 'm', {}).get('seals')
    if not s or not a.held:
        return False
    known = [e for e in (CYCLE if a.whole else (a.held,)) if e in s['answers']]
    ups = s.get('ups') or ()
    ups = CYCLE if ups is True else ups
    STAT['answers'] += len(known)
    first = a.held if a.held in s['answers'] else None
    a.held, a.whole = None, False
    if 'wood' in known:
        near = [p for p in getattr(a, 'team', ()) if p is not a and p.alive()] if 'wood' in ups else []
        if near and random.random() < BESIDE:  # Shelter of the Branches
            q = min(near, key=lambda p: p.HP + getattr(p, 'vig', 0))
            q.vig = max(getattr(q, 'vig', 0), min(q.maxHP // 4, getattr(q, 'vig', 0) + a.T))
        plus = s.get('own', 0) if 'wood' in ups else 0
        a.vig = max(getattr(a, 'vig', 0), min(a.maxHP // 4, getattr(a, 'vig', 0) + a.T + plus))
    if 'fire' in known:
        for e in [t] + ([e for e in at_close(enemies) if e is not t] if 'fire' in ups else []):
            if e.alive():
                take(e, s.get('fire', FIRE[0]))
    if 'earth' in known and 'earth' in ups and t.alive():
        if s.get('hold') and t.mob is None and random.random() < s['hold']:
            t.held_down = True  # The Mountain Leans
    if 'metal' in known and 'metal' in ups and t.mob is None:
        t.press += 1
    if s.get('free'):
        if first and a.breathed != ROUND[0] and feeds(a) and s.get('cycle'):
            a.breathed = ROUND[0]
            break_seal(a, feeds(a), True)
    elif s.get('cycle') and first and a.breathed != ROUND[0] and after(a.last) not in a.broken and a.F + FEED[1] >= 0:
        a.breathed = ROUND[0]
        break_seal(a, after(a.last), True)
    return 'metal' in known


# Fierce Horse Soul, the other companion art: hunt=dict(hard=..., take=..., mend=..., fist=...).
# The Quarry is whoever you're fighting. There are no bands here, so the chase and
# the pin aren't counted.
HUNT = dict(cap=1, take=2, guilty=1)  # breath held above your Tier; HP taken alive for each Tier, and what guilt adds


def breathe(a, n):
    a.breath = max(a.breath, min(a.T + a.m['hunt'].get('cap', HUNT['cap']), a.breath + n))


def let_go(a, t):
    """A Strike hits the Quarry: the breath goes into the blow, or mends you if you need it more."""
    h = a.m['hunt']
    if h.get('keep') and t.mob is None and 'fist' not in a.used and h.get('fist') and ROUND[0] < HALO_ROUND:
        return 0  # it's saving the breath for the Fist
    k, a.breath = a.breath, 0
    if h.get('fist') and 'fist' not in a.used and ROUND[0] >= HALO_ROUND and k >= h.get('from', 4):
        a.used.add('fist')  # Evil-Quelling Fist
        STAT['fist'] += 1
        run = h.get('run', 0) * (random.random() < .5)  # the run-up, when there's room for one
        if h.get('blast') and 'blast' not in a.used:
            a.used.add('blast')
            a.blast = a.maxHP
            return a.maxHP
        return h.get('times', 2) * k + run * h.get('run_times', 2) + (getattr(t, 'Armor', 0) if getattr(t, 'guilty', False) else 0)
    if h.get('mend') and a.HP <= a.maxHP // 2:
        a.HP = min(a.maxHP, a.HP + k)  # Breath Mends Body
        return 0
    return k


NEAR = [0.5]  # how often a hunter stands at Close to an ally who is hit
SHUT = [0.5]  # it's only shut by a hunter with more than this much HP left
GATE = [0.7]  # how often a foe that goes for an ally is within Short of a hunter who has shut the gate
THROWN = {'alone': 0.75, 'party': 0.35}  # how often a foe thrown two bands loses an action getting back to somebody


def bridle(a, src):
    """Blood Bridle Reversal: the Quarry has hurt you from Close, so you throw it, breath and all."""
    h = a.m['hunt']
    if getattr(a, 'intr_round', 0) == ROUND[0] and getattr(a, 'gated', None) is not src or a.F < h.get('bridle_cost', 1) or src.mob is not None or shoots(src) or getattr(src, 'pinned', None) or not src.alive():
        return
    if a.breath < min(2, a.T) and a.HP > a.maxHP // 2:
        return
    a.intr_round, a.gated = ROUND[0], None
    a.F -= h.get('bridle_cost', 1)
    k = 0 if h.get('keep') and h.get('fist') and 'fist' not in a.used and ROUND[0] < HALO_ROUND else a.breath
    a.breath -= k
    STAT['bridle'] += 1
    if random.random() < THROWN['party' if len([p for p in a.team if p.alive()]) > 1 else 'alone']:
        src.flung = True
    if k:
        take(src, k)
    return True


BLAST = [0.6]  # how many of the other foes stand behind the Quarry when the blast goes off
CHASE = [0.8]  # how often a hunter is near enough to follow a Quarry that goes for somebody else
BREAK_FREE = [0.6]  # how often a foe held and Pacified spends an action on it, instead of taking the curse
DRIFTS = [0.25]  # how often the Quarry has got away since your last turn, so that you close in again
FIRE = [2]    # damage from Answer in Fire, ignoring Armor
FEED = [1, -1]  # Flame for the next seal in the cycle: broken by a hit, and by yourself


def on_the_road(t, d, src):
    """Pilgrim Fist: a foe's Strike has hit you. Miles soften it, and may keep you up."""
    m, ls = t.m['road'], t.m.get('lesson')
    left = t.HP + getattr(t, 'vig', 0)
    cost = m.get('up') or 0
    if m.get('gone') and t.miles >= m['gone'] and ls is not None and knows(t, src) and getattr(t, 'intr_round', 0) != ROUND[0] and (d >= left or d >= 5):
        t.intr_round = ROUND[0]  # Gone by Morning: it hits the place you just left
        t.miles -= m['gone']
        return 0
    if ls is not None:
        if ls.get('seen') and id(src) in t.lessons and getattr(t, 'intr_round', 0) != ROUND[0] and t.miles >= 2 and d >= 6:
            t.intr_round = ROUND[0]  # Seen That Before
            t.miles -= 2
            d = max(0, d - t.T)
        if ls.get('thanks') and id(src) not in t.lessons:
            if ls['thanks'] == 'miles':
                t.owed = ls.get('owed', 2)  # Thank You for the Lesson: Miles, once this blow is over
            else:
                t.F = min(10, t.F + 1)
        t.lessons[id(src)] = t.lessons.get(id(src), 0) + 1
        if getattr(t, 'named', None) is src:
            t.named = None  # now it has hit you too
        t.kinds.add(src.name)
    if d >= left:  # it would drop you: soften it if that's enough, or else Get Back Up
        if d - t.miles < left:
            k = d - left + 1
            t.miles -= k
            return d - k
        if m.get('up') and t.miles >= cost:
            t.miles = 0
            t.vig, t.HP = 0, t.T * (2 if m.get('up_flame') and LESS_FLAME[0] else 1)  # Last One Standing
            t.st['Prone'] = 9  # until it stands up, which takes the free move
            t.F = min(10, t.F + (0 if LESS_FLAME[0] else m.get('up_flame', 0)))
            return 0
        return d
    keep = cost if m.get('up') else (ls or {}).get('pen') or (2 if m.get('wind') or t.m.get('song') else 0)
    k = max(0, min(t.miles - keep, d - 1))
    t.miles -= k
    return d - k


def hide_max(a):
    h = a.m['howl']
    return int((h['hide'] * a.T + h.get('pelt', 0)) * (2 if h.get('double') is True or h.get('double') == 1 else h.get('double') or 1) + .5)


def mend(a, n):
    """The Hide regains HP. A Name to Answer To, tidied: once a round it regains more, whatever mended it."""
    h, was = a.m['howl'], a.hide
    a.hide = min(hide_max(a), a.hide + n)
    if h.get('call_name') and n > 0 and getattr(a, 'named_r', 0) != ROUND[0]:
        a.named_r = ROUND[0]
        a.hide = min(hide_max(a), a.hide + h['call_name'])
    STAT['mend'] += a.hide - was


def is_savage(a):
    h = a.m['howl']
    return bool(a.beast and not h.get('tame') and (not a.hide or h.get('lost')))


def door(a, foes, scale, h):
    """Bigger Than the Door: once a fight, the Strike is a Sweep at full damage. Who else it can reach."""
    if not h.get('door') or 'door' in a.used or ROUND[0] < HALO_ROUND or not a.beast:
        return []
    return at_close(foes)


def hide_breaks(a):
    """Howl of the Cursed: the Hide is gone, and the beast is savage until some of it is back."""
    h = a.m['howl']
    if h.get('rehowl') and 'rehowl' not in a.used:
        a.used.add('rehowl')  # Hackles Up, tidied: The Howl tears out of you
        for f in a.foes_now:
            f.howled = True
    if h.get('named') and 'named' not in a.used:
        a.used.add('named')  # It Knows My Name: once a fight, the last of it holds
        a.hide = 1
    elif h.get('wake') and 'wake' not in a.used:
        a.used.add('wake')  # Wake Up Swinging
        if LESS_FLAME[0]:
            a.borrowed = getattr(a, 'borrowed', 0) + h['wake']  # on the next Strike
        else:
            a.F = min(10, a.F + h['wake'])


def mended(a):
    """What heals a beast: vigor it gains is healing, which mends its own HP and then the Hide."""
    n = getattr(a, 'vig', 0) - a.old_vig
    if n > 0:
        a.vig = a.old_vig
        own = min(n, a.maxHP - a.HP)
        a.HP += own
        if n > own:
            mend(a, n - own)


def lash(a, allies, foes, t):
    """A savage beast's attack hits nobody: its claws find a friend at Close, or itself."""
    h = a.m['howl']
    if not a.beast or a.hide and not h.get('lost') or h.get('tame'):
        return
    STAT['lash'] += 1
    near = [e for e in foes if e.alive() and e is not t]
    if h.get('free_miss'):
        return
    if h.get('named') and h.get('foe_first', True) and near and random.random() < MATE_CLOSE[0]:
        take(near[0], a.T)
        return
    if h.get('hold') and a.F >= h['hold']:
        a.F -= h['hold']  # Bite Your Tongue
        return
    mates = [p for p in allies if p is not a and p.alive()]
    if mates and random.random() < MATE_CLOSE[0]:
        take(max(mates, key=lambda p: p.HP), a.T)
    else:
        take(a, a.T)


def beast_turn(a, h, allies, foes):
    """The start of a cursed fighter's turn: the change (it takes the free move, so no
    action), and what the beast does by itself. Gives the actions it uses."""
    if not a.changed:
        a.beast = a.changed = True
        a.hide, a.old_vig = hide_max(a), getattr(a, 'vig', 0)
        a.foes_now = foes
        for f in at_close(foes) if h.get('look') else ():
            f.F = max(0, f.F - 1)  # The Look on Their Faces
    else:
        mended(a)
        if a.hide:
            if h.get('knit'):
                mend(a, h['knit'])  # Flesh Knits
        elif h.get('back') and 'back' not in a.used and ROUND[0] > 1:
            a.used.add('back')  # Come Back
            mend(a, h['back'] * a.T)
            return 1
    if a.beast and h.get('call') and 'howl' not in a.used and ROUND[0] > 1:
        answered = 0
        a.used.add('howl')  # The Howl, with Answering Howl and Hackles Up at 2
        for f in foes:
            f.howled = True
            f.F = max(0, f.F - (h['call'] > 1))
        for p in allies:
            if p is not a and p.alive() and h['call'] > 1 and answered < h['answer']:
                answered += 1
                if LESS_FLAME[0]:
                    p.lucky = 1
                else:
                    p.F = min(10, p.F + 1)
        if h.get('self_howl') == 'hide':
            mend(a, a.T)
        elif h.get('self_howl') and not (h['self_howl'] == 'one' and answered):
            a.lucky = 1  # Answering Howl, tidied: 'one' of you, you or an ally
        return 1
    return 0


def beast_edge(a, h):
    if not a.beast:
        return h.get('half', 0)  # Half-Changed
    return h['edge'] + (h.get('cornered', 0) if 2 * a.hide <= hide_max(a) else 0) + (h.get('raw', 0) if is_savage(a) else 0) + h.get('maul', 0)


# what each stage of the true form is worth
# crown, soul and whole: the stage each comes with. Since 1 January 2027 there are five: Wings, Eyes (+1 to hit), Crown, Soul (-2 Defense), Whole Form
# (three before, where the second gave +2 damage against what's bigger: git history has them)
SOUL = dict(edge=2, blow=lambda T: 2 * T, fire=lambda T: (T + 1) // 2, cost=2, eyes=2, crown=3, soul=4, whole=5,
            rush=1)  # the most actions a turn spent on showing it: both on turn one does worse


def soul_of(a):
    """An angel's own abilities, whatever Form they're in."""
    return a.m.get('soul') or getattr(a, 'soul', {})


def show(a, n):
    """Krayu Mat: show this many stages of the true form (0: folded into the shell)."""
    a.Def += a.def_cost
    a.shown = n
    a.def_cost = SOUL['cost'] * (n >= SOUL['soul'])
    a.Def -= a.def_cost


def soul_turn(a, acts, spare=False):
    """An angel's turn: stages of the true form shown for an action each, or all of it folded away when
    it's hurt. Returns the actions spent. `spare`: called with an action that has no better use, the
    only time an Aguray Mat build shows anything until its soul is burned."""
    so = a.m['soul']
    low = a.HP * 3 <= a.maxHP
    if low and so.get('fold') and 'fold' not in a.used and a.shown >= 2:
        a.used.add('fold')  # Fold Back In
        a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + 2 * a.T)
        show(a, 0)
        return 0
    if low and not a.shown:
        return 0
    if so.get('feather') and 'feather' not in a.used:
        a.used.add('feather')  # First Feather: the Wings are free, once a fight
        show(a, max(1, a.shown))
    if so.get('spare') and not spare and (a.whole_hp - a.ashes - BURN['tinder'][0](a.T)) * 2 >= a.whole_hp:
        return 0  # while there's soul left to burn, a Strike is worth more
    spent = 0
    while spent < min(acts, SOUL['rush']) and a.shown < SOUL['whole']:
        show(a, min(SOUL['whole'], a.shown + (2 if so.get('fast') else 1)))
        spent += 1
    return spent


# Aguray Mat: max HP burned, damage dealt
BURN = dict(tinder=(lambda T: T + 1, lambda T: 3 * T), pyre=(lambda T: T + 3, lambda T: 2 * T),
            blossom=(lambda T: 3 * T, lambda T: 2 * T))


def burn_soul(a, n, carried=False):
    """Aguray Mat: burn away that much max HP. False if it would leave you less than half."""
    half = not carried and a.m['soul'].get('half') and 'half' not in a.used
    n = (n + 1) // 2 if half else n
    if (a.whole_hp - a.ashes - n) * 2 < a.whole_hp or not carried and a.HP <= n:
        return False
    if half:
        a.used.add('half')
    a.ashes += n
    a.maxHP -= n
    a.HP = min(a.HP, a.maxHP)
    return True


def pyre(a, enemies):
    """Pyre: an action when there's no Strike to make, worth it on two foes or a big one."""
    up = [e for e in enemies if e.alive()]
    if not a.m['soul'].get('pyre') or sum(1 + (e.turns > 1) for e in up) < 2 or not burn_soul(a, BURN['pyre'][0](a.T)):
        return 0
    for e in up:
        take(e, BURN['pyre'][1](a.T))  # it ignores Armor
    return 1


def burn(who, n):
    d = n - max(0, getattr(who, 'Armor', 0))
    if d > 0:
        take(who, d)


def soul_end(a, allies, enemies, struck):
    """The soul's own blow, then the fire of the Crown on everyone at Close."""
    so = soul_of(a)
    if a.shown >= SOUL['soul'] and struck:
        up = [e for e in enemies if e.alive()]
        if up:
            e = min(up, key=lambda e: (e.mob is not None, e.HP))
            burn(e, SOUL['blow'](a.T))
            if so.get('sides') and e.mob is None:
                e.press += 1  # From Both Sides
    if a.shown >= SOUL['crown']:
        for e in at_close(enemies):
            burn(e, SOUL['fire'](a.T))


def shell_bursts(a):
    """Dropped in the Whole Form: friends and foes at Close burn."""
    for p in at_close([p for p in getattr(a, 'team', ()) if p is not a])[:1]:
        burn(p, 2 * a.T)


def knows(t, a):
    """Whether t knows a's Lesson, or with Studied Many Masters the Lesson of its kind."""
    return id(a) in t.lessons or bool(t.m['lesson'].get('kind')) and a.name in t.kinds


def lesson_def(t, a):
    """The Defense a Lesson gives t against a, its own or a pilgrim's at Close."""
    if a.side != 'foe':
        return 0
    n = 0
    ls = getattr(t, 'm', {}).get('lesson')
    if ls is not None and knows(t, a):
        n = 2 if ls.get('deep') and t.lessons.get(id(a), 0) >= 2 else 1
    team = [p for p in getattr(t, 'team', ()) if p.alive()]
    for p in team:
        pm = getattr(p, 'm', {})
        near = p is t or t in at_close([q for q in team if q is not p])
        if near and (pm.get('song') or {}).get('loud') and p.walked and p.miles >= pm['song']['loud']:
            n += 1  # Drum in the Chest: the beat is louder the more Miles you hold
            break
    for p in team:
        if p is not t and (getattr(p, 'm', {}).get('lesson') or {}).get('guard') and knows(p, a) and t in at_close([q for q in team if q is not p]):
            n += 1  # Caravan Guard
            break
    return n + getattr(t, 'song_def', 0) + ride_def(t)


def self_cost(a, m, w):
    """Single Point: 1 damage to you for each Flame wagered over your safe limit."""
    over = max(0, w - safe_now(a, m))
    if m.get('channel') and 'channel' not in a.used or getattr(a, 'slowing', False):
        return 0
    return (over + 1) // 2 if m.get('selfhalf') else over


def safe_now(a, m):
    """The Flame that can't hurt you: more with Held Breath, after a turn without a Strike."""
    return m['safe'] + (m.get('held', 0) if not getattr(a, 'swung', False) else 0)


COIL_MIN = int(os.environ.get('COIL_MIN', 0))  # Coil Away: how much more than the Flame a blow has to threaten
PUSH = [float(os.environ.get("PUSH", 1))]


def push(a, t, m, low, chance, armor, presses):
    """How much Flame a Ki Rata fighter puts in: the wager that's worth most, counting the HP it costs."""
    best, foe_hp = (None, a.F), t.HP + getattr(t, 'vig', 0)
    for w in range(max(1, low), a.F + 1):
        cost = self_cost(a, m, w)
        if cost >= a.HP:
            continue
        over = 0 if getattr(a, 'slowing', False) and not m.get('slow_over') else max(0, w - safe_now(a, m))
        d = w * 7 / 6 + a.Edge + m.get('dmg_press', 0) * (1 if m.get('always') else presses) + (m.get('eight', 0) if w >= 8 else 0) + m.get('over_dmg', 0) * over + (a.T if w == a.F else 0)
        d = d * (2 if getattr(a, 'open', False) else 1) - max(0, armor - m.get('pen', 0))
        worth = chance * (min(d, foe_hp) + 0.6 * (a.F - w)) - (1 - chance) * (0.6 * a.F if w == a.F else 0.6) - cost * PUSH[0] * (1.5 if a.HP <= a.maxHP // 2 else 1)
        if best[0] is None or worth > best[0]:
            best = worth, w
    return best[1]


def heart(t):
    """The Points Close: at the end of its next turn, the foe's heart stops for a beat."""
    if getattr(t, 'heart', 0) and t.alive():
        t.HP -= t.heart
        t.heart = 0


def stolen(a, foes):
    """Stolen Moment: once a fight, a Strike at the start of a foe's turn, when the last one missed."""
    m, up = a.m, [e for e in foes if e.alive() and (e.mob is not None or a.F >= e.guard)]
    if not m.get('stolen') or 'stolen' in a.used or a.F < 5 or not up or getattr(a, 'intr_round', 0) == ROUND[0]:
        return
    a.used.add('stolen')
    a.intr_round = ROUND[0]
    t = min(up, key=lambda e: (e.mob is None, e.HP))
    w = max(1 if t.mob is not None else t.guard, min(a.F, safe_now(a, m)))
    if roll(max(-3, min(3, a.T - t.T)) + sim.attack_bonus(a)) >= t.Def:
        take(t, max(1, sim.flame(w) + a.Edge + (m.get('dmg_press', 0) if m.get('always') or m['stolen'] == 'set' and t.mob is None and t.press else 0) - max(0, getattr(t, 'Armor', 0) - m.get('pen', 0))))
        t.press = 0
        a.F -= w
    else:
        a.F -= 1


ROUND = [1]
MATE_CLOSE = [0.5]  # Howl of the Cursed: how often a savage beast that misses has a friend at Close


def has(c, s):
    return getattr(c, 'st', {}).get(s, 0) > 0


def tick(c):
    """Statuses last until the end of the bearer's next turn."""
    for k in list(c.st):
        if k != 'Poisoned':
            c.st[k] -= 1
            if c.st[k] <= 0:
                del c.st[k]


# Foes that break concentration (builds.py focus): once a round each elite and
# Legend tries to leave a target Dazed. 'gambit' costs it 3 Flame and its Strike;
# 'free' is a rider on something it was doing anyway, the harshest case.
BREAKERS = [None]


def break_focus(t, mine=False):
    """Ki Rata's total concentration: Dazed, so Exposed to the next Strike until its next turn."""
    if not t.m.get('focus') or getattr(t, 'unfocused', False):
        return
    if t.m.get('hold_focus') and 'focus' not in t.used:
        t.used.add('focus')  # Total Concentration: once a fight, it holds
        return
    t.unfocused = True
    t.st['Exposed'] = 1
    cost = max(t.m['hold'] if getattr(t, 'holding', False) else 0, t.m['wings']['price'] if getattr(t, 'winged', 0) else 0)
    t.holding, t.winged = False, 0  # lost hold of Stop Time, or of the wings: the worse of the two
    t.HP -= (cost * t.T + 1) // 2 if t.m.get('halftear') else cost * t.T
    if t.m.get('breathe') and t.F >= t.m.get('breathe_f', 2) and getattr(t, 'intr_round', 0) != ROUND[0] and (mine or not (t.m.get('outside') or t.m.get('coil')) or t.m['breathe'] != 'wise'):
        t.F, t.unfocused = t.F - t.m.get('breathe_f', 2), False  # Breathe Again ('wise': keep your interrupt for Coil Away on a foe's turn, 'loose': it takes no interrupt)
        t.intr_round = getattr(t, 'intr_round', 0) if t.m['breathe'] == 'loose' else ROUND[0]
        t.st.pop('Exposed', None)


def daze(a, enemies):
    """A breaker's gambit. True if it was tried."""
    free = BREAKERS[0] == 'free'
    if a.turns < 2 or a.F < 3 and not free or getattr(a, 'dazed_on', 0) == ROUND[0]:
        return False
    up = [e for e in enemies if e.alive()]
    t = random.choice([e for e in up if e.m.get('focus')] or up)
    a.dazed_on = ROUND[0]
    a.F -= 0 if free else 3
    if roll(max(-3, min(3, a.T - t.T))) >= t.Def:
        t.st['Dazed'] = 1
        break_focus(t)
    elif not free:
        a.F = max(0, a.F - 1)
    return not free


STAY = [True]  # Krayu Mat's stages last in other Forms, one fewer after each turn there (1 January 2027; False: gone at once)
RESTART = [False]  # what if changing Form gave you its start-of-fight bonuses and spent uses again?


def change_form(a, to):
    """Swap the numbers of one Form for another's (styles.md#change-form). Nothing
    starts over: spent uses stay spent, and starting Flame came with the first Form."""
    old, new = a.m, a.forms[to]
    if a.shown and not STAY[0]:
        show(a, 0)  # the true form goes back in the shell
    if old.get('soul'):
        a.soul = old['soul']  # the stages and what they feed last in any Form
    a.Edge += new.get('edge', 0) - old.get('edge', 0)
    a.Armor = min(sim.ARMOR_CAP, a.raw_armor + new.get('armor', 0))
    a.Def += new.get('def', 0) - old.get('def', 0)
    a.maxHP += (new.get('hp_t', 0) - old.get('hp_t', 0)) * a.T
    a.HP = min(a.HP, a.maxHP)
    a.left[a.now] = a.halves
    a.halves = a.left.get(to, new.get('halve', 0))
    if new.get('hunger') and not a.left.get('hunger'):
        a.left['hunger'], a.hungry = True, 0  # the blade starts at 0: Starve the Blade is for a fight's start
    if RESTART[0]:
        a.halves = new.get('halve', 0)
        a.F = min(10, a.F + new.get('flame0', 0))
        a.used.clear()
        a.first_done = False
    a.m, a.now, a.changes = new, to, a.changes + 1
    if old.get('focus'):  # leaving Ki Rata breaks your focus
        a.unfocused = True
        a.st['Exposed'] = 1


def turn(a, allies, enemies, cfg, foes_acted):
    a.F = min(10, a.F + (0 if getattr(a, 'spent_breath', False) else cfg['fpt'](a.T)) + (4 if getattr(a, 'dying', False) else 0))  # The Life Cut: 4 Flame
    a.spent_breath = False  # Hidden Channel: no Flame at the start of the next turn
    if getattr(a, 'up', False):
        a.up = False
        a.Def -= 2
    if getattr(a, 'm', {}).get('wings'):  # Wings on the Breath: this turn and the next, once a fight
        a.wing_hit = False
        if 'wings' not in a.used:
            a.used.add('wings')
            a.winged = 2
        elif getattr(a, 'winged', 0):
            a.winged -= 1
    a.holding = getattr(a, 'stopped', False) and bool(getattr(a, 'm', {}).get('hold'))
    if a.side == 'pc' and getattr(a, 'unfocused', False):
        a.unfocused = False
        a.st.pop('Exposed', None)  # a split second: over by your next turn
    grip = getattr(a, 'grip', None)
    if grip is not None:
        if HOLD_STAY[0] and grip.alive() and random.random() < HOLD_STAY[0]:
            a.st.pop('Dazed', None)  # it doesn't bother to break free
        else:
            a.grip = None
        if grip.alive() and grip.m['circle_turn'].get('hug'):
            take(a, a_hug(grip, a))  # Bear Hug
            if not a.alive():
                return
    tgts = [e for e in enemies if e.alive()]
    if not tgts:
        return
    acts, dazed = 2 - getattr(a, 'owes', 0), False
    plan, after = getattr(a, 'plan', None), None
    if plan and not has(a, 'Stunned') and not has(a, 'Dazed'):
        to, when = plan(a, tgts)
        if to is not None:  # Change Form: an action, before you attack or after
            acts -= 1
            if when == 'first':
                change_form(a, to)
            else:
                after = to
    m = getattr(a, 'm', {})
    if a.side == 'pc':
        if m.get('pride') and m['pride'].get('den') and len(at_close(enemies)) >= 2:
            if m['pride']['den'] == 'flame':
                a.F = min(10, a.F + 1)
            else:
                swell(a, 1)
        if m.get('free_prayer') and 'prayer' not in a.used:
            a.used.add('prayer')  # Prayer of Forgiveness, free
            a.F = min(10, a.F + m['free_prayer'])
        for p in allies:
            if p.shielded is not None and p.shielded[0] is a:
                p.shielded = None  # the flower lasts until your next turn
        if m.get('furnace'):
            stoke(a, m['furnace'])
        if m.get('hungry'):  # the old Kindled Flesh, on an empty stomach
            belly = m.get('belly') and a.HP <= a.maxHP // 2
            a.F = min(10, a.F + (2 if belly else 1))
            if not belly and m['hungry'] != 'fed' and a.HP > 1:
                a.HP -= 1
        if m.get('regen'):
            a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + m['regen'])
        if m.get('clan'):
            clan_turn(a, tgts)
        if m.get('stone') and not a.stone:
            in_stone(a, True)
        if m.get('gem'):
            acts -= gem_turn(a, allies, tgts) or 0
        elif a.lent:
            loan_turn(a, tgts)
        if m.get('burn') and m['burn']['free'] and a.F >= m['burn'].get('cost', 0):
            a.F -= m['burn'].get('cost', 0)
            sweat(a, m, enemies)
            tgts = [e for e in enemies if e.alive()]
            if not tgts:
                return
    if has(a, 'Poisoned'):
        a.HP -= a.st['Poisoned']  # 1, or the poisoner's Tier with Black Lotus
        if not getattr(a, 'venom', False):
            acts -= a.st.get('purge', 1)  # an action to purge it (two with Two Venoms)
            a.st.pop('Poisoned'); a.st.pop('purge', None)
        elif a.venom == 1 and a.st['Poisoned'] >= CLAN['purge']:
            acts -= 1  # a clan's poison: worth an action, never two
            a.st.pop('Poisoned')
        if not a.alive():
            return
    if has(a, 'Stunned'):
        acts = 0
    elif has(a, 'Dazed'):
        acts = min(acts, 1)
    third = bool(m.get('third')) and acts > 0 and not has(a, 'Dazed')  # Single Point's extra action
    acts += third
    a.gathered, a.twin, a.ten_now = False, None, False
    if getattr(a, 'bleeding', False) and acts > 0:
        if a.turns > 1 or a.HP <= 2:
            acts -= 1  # binds the wound
            a.bleeding = False
        else:
            a.HP -= acts  # an action, a point (a little early)
            if not a.alive():
                return
    if a.side == 'pc' and m.get('soul'):
        acts -= soul_turn(a, acts)
    if m.get('heal'):
        # Healing Press: the Press action goes to an ally at Close (no roll).
        hurt = sorted([p for p in allies if p.alive() and getattr(p, 'vig', 0) < p.maxHP // 4 and p.HP < p.maxHP], key=lambda p: p.HP / p.maxHP)
        for k, p in enumerate(hurt[:2 if m.get('heal_two') else 1]):
            amt = m['heal'] if k == 0 else m['heal'] // 2  # Two Hands: the second ally gets half
            p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + amt)  # vigor, capped at a quarter of HP
        if hurt:
            a.pressed_ally = True
            if m.get('heal_flame'):
                a.F = min(10, a.F + 1)
    fu = m.get('furnace')
    if fu and fu.get('carried') and 'lit' not in a.used:
        a.used.add('lit')
        acts -= 1  # light it, then an action to Change Form
    if fu and a.meals and a.fuel < APPETITE[0] and acts:
        if fu.get('quick') and 'quick' not in a.used:
            a.used.add('quick')  # Eat Like Three: the first meal is free
            eat(a, fu)
        elif a.HP <= max(a.maxHP // 2, 2 * FIRE_EATS[0] * a.T) and a.F >= min(e.guard for e in tgts):
            eat(a, fu)  # it can Strike without a Press first
            a.pressed_ally = True
    lo = m.get('low')
    if lo:
        up = [e for e in enemies if e.alive()]
        if a.cups < (lo['cups'] if len(up) > 2 or any(e.mob is not None for e in up) else min(lo['cups'], lo['free'])):
            a.cups += 1  # one drink a turn, free
        if lo['royal'] and a.HP <= a.maxHP // 2:
            a.F = min(10, a.F + 1)  # The First Step to Royalty
    hw = m.get('howl') if a.side == 'pc' else None
    if hw and acts:
        acts = max(0, acts - beast_turn(a, hw, allies, enemies))
    sn = m.get('snow') if a.side == 'pc' else None
    if sn:
        weigh(a, False)  # your weight goes at the start of your turn
        if not has(a, 'Immobile'):
            drifted(a, sn['per'])
            if sn.get('mirth') and 'mirth' not in a.used and a.drift < 3 and ROUND[0] >= HALO_ROUND:
                a.used.add('mirth')  # Laughing All the Way
                a.drift = sn['cap']
                for e in enemies:
                    if e.alive() and e.mob is None:
                        e.hates = a
        a.falling = a.leapt = False
        a.moved = not has(a, 'Immobile')
    if m.get('road'):
        if has(a, 'Prone'):
            a.st.pop('Prone')  # the free move goes on standing up: no Mile
            a.walked = False
        else:
            a.miles = min(m['road'].get('cap', 5), a.miles + m['road']['per'])
            a.walked = True
        if m['road'].get('sprint') and acts:
            acts -= 1  # an action on a Sprint every turn, for the second Mile
        a.song_def = 0
        if m['road'].get('shake') and a.miles and (has(a, 'Stunned') or has(a, 'Dazed')):
            a.miles -= 1  # Walk It Off
            a.st.pop('Stunned' if has(a, 'Stunned') else 'Dazed')
            acts = 2
    rd = m.get('ride')
    if rd:
        ride_hp = sum(e.HP for e in enemies)
        if a.mount and has(a, 'Prone'):
            a.st.pop('Prone')
        elif a.mount:
            a.speed = min(rd['cap'], a.speed + 1 + rd.get('horizon', 0))
            if rd.get('road') and 'road' not in a.used and ROUND[0] >= (1 if rd['nature'] == 'shade' else 2):
                a.used.add('road')  # Its Own Kind of Road
                if rd['nature'] == 'machine':
                    a.speed = min(rd['cap'], a.speed + 2)
                elif rd['nature'] == 'shade':
                    a.veil = ROUND[0]
        elif rd.get('getup') and 'up' not in a.used and a.F >= 3 and acts:
            a.used.add('up')  # Get Up, Old Friend
            a.F -= 3
            acts -= 1
            a.st.pop('Prone', None)
            a.mount = a.mount_max // 2
        else:
            a.st.pop('Prone', None)
        rd = rd if a.mount else None
    sg = m.get('song')
    mates = [p for p in allies if p is not a and p.alive()] if sg else []
    if sg:
        down = [p for p in allies if not p.alive()]
        if sg.get('fallen') and down and a.miles >= sg['fallen'] and acts and not any('fallen' in q.used for q in a.team):  # one a fight, whoever sings it
            a.used.add('fallen')
            a.miles -= sg['fallen']  # Song for the Fallen: a Rescue with no Flame
            acts -= 1
            down[0].HP = down[0].maxHP // 4
            down[0].F = 0
        if sg['win'] is True and mates:
            q = min(at_close(mates), key=lambda p: (getattr(p, 'won', 0) == ROUND[0], p.F))
            if getattr(q, 'won', 0) != ROUND[0]:  # each song helps you once a round, whoever sings it
                q.won = ROUND[0]
                q.F = min(10, q.F + 1)
        for p in at_close(mates):
            p.song_def = sg['drum']
    if a.side == 'pc' and getattr(a, 'sweeps', 0):
        a.sweeps -= 1  # relic: a free Sweep that wagers Tier + 2 Flame that isn't yours
        w = a.T + m.get('sweep_wager', 2)
        half = m.get('sweep_half') == 'all' or (m.get('sweep_half') and a.sweeps == 0 and m.get('free_sweep', 0) > 1)
        blow = sim.flame(w)  # an area rolls its damage once
        for e in tgts:
            if e.alive() and (e.mob is not None or w >= e.guard):
                if roll(max(-3, min(3, a.T - e.T))) >= e.Def:
                    dd = max(1, blow + a.Edge - getattr(e, 'Armor', 0))
                    take(e, (dd + 1) // 2 if half else dd)
                    if e.mob is None:
                        e.press = 0
        tgts = [e for e in enemies if e.alive()]
        if not tgts:
            return
    if a.side == 'pc' and m.get('stun_once') and 'stun' not in a.used and acts:
        big = max(tgts, key=lambda e: (e.mob is None, e.turns, e.HP))
        if big.mob is None:
            a.used.add('stun')  # relic: once a fight, a foe within Short is Stunned (an action)
            big.st = getattr(big, 'st', {})
            big.st['Stunned'] = 1
            acts -= 1
    if a.side == 'pc':
        t = min(tgts, key=lambda e: (e.mob is None, e.guard if e.mob is None else 0))
        if (m.get('clan') or {}).get('lotus') and m['clan'].get('hunts', True):  # Black Lotus: go for whoever is Poisoned
            t = min([e for e in tgts if e.mob is None and has(e, 'Poisoned')] or [t], key=lambda e: e.guard)
    else:
        if BREAKERS[0] and acts and not any(has(e, 'Exposed') for e in tgts) and daze(a, tgts):
            acts -= 1
            dazed = True
        t, spite = random.choice([e for e in tgts if has(e, 'Exposed')] or tgts), False
        g = getattr(a, 'goaded', None)
        if g is not None:
            t, a.goaded = g if g.alive() else t, None
        h = a.mad = getattr(a, 'hates', None)
        if h is not None:  # Kill Your Master, Is That All?: it goes for you, or takes the curse
            a.hates = None
            if h.alive() and random.random() < HATE[0]:
                t = h
            elif h.alive() and t is not h:
                spite = True
        gr = getattr(a, 'grip', None)
        if gr is not None and gr.alive() and gr.m['circle_turn'].get('only'):
            t = gr  # a foe you hold can only attack you
        bow = next((e for e in tgts if e.m.get('judge') and e.hold >= 2 and e.judged is a), None)
        if bow is not None and random.random() < ARROW['lure']:
            t = bow  # it knows who the arrow is for
        if COMES[0]:
            t, acts = COMES[0](a, t, acts)  # arrow.py: getting to Close with an archer
    chased = 0
    if a.side == 'foe':
        for q in tgts:
            q.gated = None
        for q in tgts:  # Shut the Gate: once a fight, whoever goes for an ally has to go through you
            if (q.m.get('hunt') or {}).get('shut') and q.alive():
                if 'shut' not in q.used and ROUND[0] >= HALO_ROUND and q.HP > q.maxHP * SHUT[0] and len([p for p in tgts if p.alive()]) > 1 and len([f for f in allies if f.alive()]) > 1:
                    q.used.add('shut')
                    q.shut = ROUND[0]
                    STAT['shut'] += 1
                if getattr(q, 'shut', 0) == ROUND[0] and q is not t and random.random() < GATE[0]:
                    t = q
    if a.side == 'foe' and a.mob is None and acts:
        for q in tgts:  # Run It Down: your Quarry goes for somebody else
            if q is not t and q.prey is a and (q.m.get('hunt') or {}).get('chase') and getattr(q, 'intr_round', 0) != ROUND[0] and random.random() < CHASE[0]:
                q.intr_round = ROUND[0]
                STAT['chase'] += 1
                if q.m['hunt']['chase'] == 'take' and q.HP * t.maxHP > t.HP * q.maxHP:
                    t = q  # Stand in the Gate: it has to deal with you
                    if q.m['hunt'].get('guard'):
                        q.gated, chased = a, 1
                else:
                    chased = 1
                break
    prey = None
    if m.get('hunt') and a.side == 'pc' and t.mob is None:
        if a.prey is None or not a.prey.alive():
            a.prey, a.breath, a.closed = t, 0, True
        prey = t = a.prey
    scale = max(-3, min(3, a.T - t.T))
    if m.get('noscale') and scale < 0:
        scale = 0
    eye = m.get('eye') if a.side == 'pc' else None
    if eye:
        a.look = clarity(a, tgts)
        a.clean, a.marked = eye.get('clean') and not getattr(a, 'marked', True), False
        if eye.get('shield') and not a.lit:
            a.lit = eye['shield']
            a.Armor += a.lit
        if not a.look and eye.get('font'):
            a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + (a.T + 1) // 2)
    scale += m.get('boon', 0)  # Angel-stuff against devils
    if a.side == 'foe' and getattr(a, 'howled', False):
        a.howled = False  # The Howl: a curse on its next attack
        scale -= 1
    if a.side == 'foe' and has(t, 'Prone'):
        scale += 1
    if a.side == 'foe' and has(a, 'Pacified'):
        scale -= 1
    if a.side == 'foe' and getattr(t, 'beast', False) and t.m['howl'].get('old_fear') and is_savage(t) and not shoots(a):
        scale -= 1  # Old Fear
    if a.side == 'foe':
        scale -= spite + chased
        if getattr(a, 'pinned', None):
            if a.pinned == 'peace' and random.random() < BREAK_FREE[0]:
                acts -= 1  # Without Harm: an action to break free
            elif a.pinned == 'peace':
                scale -= 1  # or fight on Pacified
            elif len(tgts) > 1 and random.random() < CLAN['wire']:
                acts -= 1  # Close and Pin: Immobile, and the foe it wants is somewhere else
            a.pinned = None
        if a.mob is not None and (t.m.get('hunger') or {}).get('whisper'):
            scale -= 1  # Name Spoken in Whispers
        if bow is not None and t is not bow:
            scale -= 1  # Hatred of the archer
        if t.m.get('judge') and t.hold >= 3 and shoots(a):
            scale -= 1  # the air shivers
    if a.side == 'foe' and t.m.get('stone') and not t.stone and getattr(t, 'intr_round', 0) != ROUND[0]:
        t.intr_round = ROUND[0]  # Quick Crystal
        in_stone(t, True)
    if m.get('blossom') and acts:
        acts -= blossom(a, allies, enemies)
        if not t.alive():
            t = next((e for e in enemies if e.alive()), t)
    if a.side == 'foe' and getattr(a, 'vert', 0) >= 2 and (t.m.get('vert') or {}).get('sick'):
        scale -= 1  # Sick to the Stomach
    if a.side == 'foe':
        a.vprone = False  # its free move goes on standing up
        if getattr(a, 'late', 0):
            late, a.late = a.late, 0
            take(a, late)  # Still in the Air
            if not a.alive():
                return
        if getattr(a, 'flung', False):
            acts, a.flung = max(0, acts - 1), False  # Blood Bridle Reversal: an action to get back
        if getattr(a, 'robbed', False) and acts:
            acts, a.robbed = acts - 1, False  # an action to get its weapon back
    vt = m.get('vert')
    if vt is not None and acts:
        circled(a, t, enemies)
    ls = m.get('lesson') or {}
    if ls.get('know') and t.mob is None and not a.lessons:
        a.named = t if len(tgts) < 2 else max(tgts, key=lambda e: (e.turns, e.HP))
        a.lessons[id(a.named)] = 1  # Know the Style
        a.kinds.add(a.named.name)
    known = bool(ls) and knows(a, t)
    if known and ls.get('noscale') and scale < 0:
        scale = 0
    sung = 1 if a.side == 'pc' and any(p is not a and p.alive() and p.m.get('song', {}).get('beat') and (p.walked or p.m['song']['beat'] != 'walk') and a in at_close([q for q in allies if q is not p]) for p in allies) else 0
    aim = sung + (ls.get('hit', 0) if known else 0) + (a.side == 'pc' and a.shown >= SOUL['eyes'])
    if lo:
        aim -= max(0, a.cups - lo['free'])  # the jug spoils your aim
    if m.get('opening') and ROUND[0] <= 3:
        aim += m['opening']  # Low Oak Opening
    if (m.get('breath') or {}).get('aim') and getattr(a, 'air', m['breath']['n']) > 0:
        aim += m['breath']['aim']  # Low Oak Opening
    if m.get('momentum') and getattr(a, 'swung', False):
        aim += m['momentum']  # Law of Shape: you made a Strike last turn
    if (m.get('furnace') or {}).get('flush') and not a.fuel:
        aim += 1  # Red Flush
    if m.get('mob_aim') and t.mob is not None:
        aim += m['mob_aim']  # Reaping Ring, before the tidy-up
    if m.get('bloodied_aim') and a.HP <= a.maxHP // 2:
        aim += m['bloodied_aim']  # Crimson Flush
    if rd:
        if rd.get('high') and 'wall' not in a.used and any(a.F >= e.guard for e in enemies if e.alive()):
            a.used.add('wall')  # Up the Wall: high ground, once a fight
            scale += 1
    if (m.get('r4curse') and ROUND[0] >= 4 and not a.drops
            and not (m['r4curse'] == 'bloodied' and a.HP <= a.maxHP // 2)):
        scale -= 1  # Sword Hand: a curse from round 4 until you drop a foe (Exhausted Killer: not while bloodied)
    wn, winded = m.get('wind'), False
    # Pattram Sword Hand since 29 December 2026: n breaths, one for each Strike (see pattram.py)
    br = m.get('breath') if a.side == 'pc' else None
    if br:
        if not hasattr(a, 'air'):
            a.air = br['n']
        if a.air <= 0 and br.get('pain') and a.HP > 2 * br['pain'] * a.T and any(e.alive() for e in enemies) and a.F >= t.guard - 3:
            a.HP -= br['pain'] * a.T  # Train Until You Vomit: HP for a breath
            a.air += 1
            STAT['pain'] += 1
        elif a.air <= 0 and br.get('debt', 0) > getattr(a, 'owed', 0) and a.F >= t.guard - 3:
            a.owed = getattr(a, 'owed', 0) + 1  # Three Monks: 1 Debt for a breath
            a.air += 1
            STAT['debt'] += 1
        if getattr(a, 'spentall', 0) == 1:
            a.spentall, acts = 2, 0  # Evil School: Stunned
        n_ev = a.air
        if br.get('evil') and acts and 'evil' not in a.used and ROUND[0] >= HALO_ROUND and a.F >= 5 and n_ev >= 2:
            a.used.add('evil')
            a.spentall = 1
            w = a.F
            for k in range(n_ev):  # one Strike for each breath, the Flame split between them
                foes_up = [e for e in enemies if e.alive()]
                if not foes_up:
                    break
                e = t if t.alive() else max(foes_up, key=lambda q: (q.mob is None, -q.HP))
                f = w // n_ev + (k < w % n_ev)
                if f < 1 or roll(max(-3, min(3, a.T - e.T)) + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) + br.get('aim', 0) < e.Def:
                    continue
                take(e, max(1, sim.flame(f) + a.Edge + br['dmg'] - (0 if br.get('pierce') else max(0, getattr(e, 'Armor', 0) - m.get('pen', 0)))))
                e.press = 0
                if e.mob is None and e.alive() and e.HP <= e.maxHP // 2:
                    e.HP = 0
                a.drops += not e.alive()
            a.F, a.air = 0, 0
            STAT['evil'] += 1
            return
        gasping = a.air <= 0
        STAT['turn'] += 1
        STAT['winded'] += gasping
        if gasping:
            if not br.get('calm'):
                scale -= 1
            if acts:
                acts = 1
    if wn:  # Sword Hand as it is now: Edge while your breath lasts; then none, and a curse, unless you've just dropped a foe
        winded = ROUND[0] >= wn['from'] and a.drops <= getattr(a, 'drops_seen', 0)
        a.drops_seen = a.drops
        if winded and wn.get('spent') and acts:
            acts = 1  # you can barely walk
        if winded and not (wn.get('killer') and a.HP <= a.maxHP // 2):
            scale -= 1
    pressed = getattr(a, 'pressed_ally', False)
    a.pressed_ally = False
    if getattr(a, 'wired', False) and random.random() < CLAN['wire']:
        acts -= 1  # Immobile, and the foe it wants is somewhere else
    a.wired = False
    if getattr(a, 'held_down', False):  # The Mountain Leans: pushed away and Immobile, for a turn
        a.held_down, acts = False, 0
    if pressed:
        acts -= 1
    struck = dazed  # a gambit takes the Strike's place
    press_hits = 0
    metal = onward = loosed = feed_free = False
    armor_t = getattr(t, 'Armor', 0)
    if getattr(t, 'm', None) is not None and t.HP <= t.maxHP // 2:
        armor_t = min(3, armor_t + t.m.get('armor_bloodied', 0))
    burning = m.get('slayer') if isinstance(m.get('slayer'), dict) else None
    if burning and 'slayer' not in a.used and ROUND[0] >= HALO_ROUND and acts and a.F >= 4 and sum(e.HP if e.mob is None else 5 * e.mob for e in tgts) >= burning.get('min', 1.5) * a.T * 7:
        a.used.add('slayer')
        a.open = True  # Slayer of Immortals: every channel open until it burns you down
    if getattr(a, 'open', False):
        pressed, press_hits, a.again = True, 1, burning.get('strikes', 2) - 1
    twice, bank, second = m.get('twice'), 0, False  # No Hesitation: a second Strike for the other action, 2 worse to hit
    while acts > 0 and (t.alive() or (getattr(a, 'open', False) or twice and struck and not second) and any(e.alive() for e in enemies)):
        if not t.alive():
            t = min((e for e in enemies if e.alive()), key=lambda e: (e.mob is not None, e.HP))
            scale, armor_t = max(-3, min(3, a.T - t.T)), getattr(t, 'Armor', 0)
        if twice and struck and not second:
            a.F, bank = min(10, a.F + bank), 0
            if a.F >= (1 if twice == 'free' or t.mob is not None or has(t, 'Exposed') else t.guard):
                struck, second, aim = False, True, aim - 2
        if getattr(a, 'open', False) and struck and a.again > 0:
            a.again -= 1
            struck = False
        exposed = has(t, 'Exposed') or getattr(t, 'flaw', None) is a and a.flaw_r >= ROUND[0] - 1 or (m.get('ambush') and not a.first_done)
        if (prey is t and not struck and m['hunt'].get('pin') is True and not getattr(t, 'pinned', None) and a.F >= 2 and a.F < t.guard and not exposed
                and (pressed or press_hits or acts == 1) and t.HP + getattr(t, 'vig', 0) > a.F + a.Edge - armor_t):
            a.F -= 2  # Close and Pin, on a turn with too little Flame to Strike
            STAT['pin'] += 1
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                harm = m['hunt'].get('harm')
                t.pinned = 'peace' if harm == 'old' or harm and t.HP <= t.maxHP // 2 else 'held'
                a.held_it = True
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        tk = m['hunt'].get('limit', (HUNT['take'], HUNT['guilty'])) if prey is t else None
        if prey is t and not struck and a.F >= 3 and m['hunt'].get('take') and (a.F < t.guard or a.F + a.Edge - armor_t < t.HP) and t.HP + getattr(t, 'vig', 0) <= a.T * (tk[0] + (tk[1] if getattr(t, 'guilty', False) else 0)):
            STAT['taken'] += 1
            a.F -= 3  # Taken Alive
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                t.HP = 0
                a.drops += 1
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        feed = m.get('feed_now') and t.mob is None and t.HP <= t.maxHP // 2  # Feed Now: ignore Guard vs bloodied
        hs = m.get('hunger') if a.side == 'pc' else None
        if feed_free:
            feed, feed_free = True, False
        if hs and hs.get('feast') and ROUND[0] >= HALO_ROUND and 'feast' not in a.used:
            a.used.add('feast')  # Ten Thousand Fed
            a.hungry, a.feast = 3, hs['feast']
        if hs and hs.get('feed') and not pressed and a.hungry >= hs.get('feed_from', 2) and a.HP > a.maxHP // 2 and not getattr(a, 'quiet', False) and t.mob is None:
            bitten(a, a, hs)  # Feed the Blade
            a.F = min(10, a.F + hs['drink'] + hs.get('feed_plus', 0))
            a.quiet, pressed = 'now', True
            acts -= 1
            if not a.alive():
                break
            continue
        if hs and hs.get('sip') and not struck and pressed and t.mob is None and not exposed and not feed and 2 <= a.F < t.guard and t.F >= 3:
            a.F -= 2  # Sip the Flame
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                got = min(t.F, hs['sip'])
                t.F -= got
                a.F = min(10, a.F + got)
            struck = True
            acts -= 1
            continue
        if rd and acts == 2 and not pressed and not struck and t.mob is None and not exposed and a.F >= t.guard + rd.get('tiltf', 2) and (rd.get('tilt') or rd.get('snatch')) and a.speed < rd['cap']:
            if rd.get('snatch'):
                a.F -= rd.get('snatch_cost', 0)  # Snatch Them Up, and the road does the rest
                if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                    take(t, max(0, a.T - max(0, armor_t)))
                a.speed = min(rd['cap'], a.speed + 1)
            else:
                a.speed = min(rd['cap'], a.speed + 2)  # Sprint with Full Tilt
            pressed, a.tilted = True, ROUND[0]
            acts -= 1
            continue
        if rd and rd.get('ram') and not struck and pressed and t.mob is None and not exposed and 2 <= a.F < t.guard and a.speed >= 1:
            a.F -= 2  # Ram
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                hits = [t] + ([e for e in enemies if e.alive() and e is not t][:1])
                for e in hits if rd['ram'] == 'new' and random.random() < 0.7 else []:
                    take(e, max(0, a.T + a.speed - max(0, getattr(e, 'Armor', 0))))
                if rd['ram'] == 'old':
                    take(t, max(0, a.speed - max(0, armor_t)))
                a.speed = 0
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        pq = m.get('pride') if a.side == 'pc' else None
        if pq and pq.get('swat') and not struck and t.mob is not None and (pressed or acts == 1) and a.contempt and t.alive() and (a.contempt >= min(3, t.mob)):
            n = a.contempt * pq['swat']
            STAT['swat'] = STAT.get('swat', 0) + 1
            t.mob = max(0, t.mob - n)
            if t.mob: swell(a, -99)
            struck = True; acts -= 1
            continue
        if pq and pq.get('kneel') and not struck and not pressed and acts == 2 and t.mob is None and a.contempt and t.turns <= 2 and t.HP <= t.maxHP // 2 and ('kneel', id(t)) not in a.used and a.F >= 1 and (pq['kneel'] == 'each' or 'kneel' not in a.used):
            nd = t.HP + getattr(t, 'vig', 0) - a.Edge - (pq['dmg'] + pq.get('bet', 0)) * a.contempt + armor_t
            if nd <= a.F:
                a.used |= {'kneel', ('kneel', id(t))}; a.sure = id(t); pressed = True; acts -= 1
                STAT['kneel'] = STAT.get('kneel', 0) + 1
                continue
        g = m.get('gambit')
        if m.get('slow_form') and not struck and t.mob is None and not exposed and 2 <= a.F < t.guard and not has(t, 'Pacified') and (pressed or acts == 1):
            a.F -= 2  # Slow, Frightening Form, on a turn without the Flame for a Strike
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                t.st['Pacified'] = 1
                if m['slow_form'] == 'back' and random.random() > RANGED:
                    t.pressed_ally = random.random() < .5  # Three Steps Back: coming back costs an action, half the time
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        if eye and eye.get('seek') and not struck and t.mob is None and not exposed and a.look >= eye.get('need', 0) and 2 <= a.F < t.guard - EYEKN['gap'] and (pressed or acts == 1):
            a.F -= 2  # Strike the Imperfection, or Silent Rebuke with Make Them Look
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                if eye['seek'] == 'flaw':
                    t.flaw, a.flaw_r = a, ROUND[0]
                elif eye['seek'] == 'expose':
                    t.st['Exposed'] = 1
                else:
                    t.st['Pacified'] = 1
                    if eye['seek'] == 'look':
                        take(t, 2 * a.look)
                a.F = min(10, a.F)
            else:
                a.F = max(0, a.F - 1)
                gaze(a, t if eye.get('both') else None)
            struck = True
            acts -= 1
            continue
        if (vt and vt.get('down') == 'press' and not pressed and t.mob is None and ('down', id(t)) not in a.used and getattr(t, 'vert', 0) >= 3
                and a.F - 3 >= t.guard and not has(t, 'Stunned')):
            a.F -= 3  # Which Way Is Down, in place of a Press
            if roll(scale + sim.attack_bonus(a)) + aim >= t.Def:
                t.st['Stunned'] = 1
                a.used.add(('down', id(t)))
                t.vert, t.vprone = 0, True  # +1 boon on attacks against it
            else:
                a.F = max(0, a.F - 1)
            pressed = True
            acts -= 1
            continue
        if (vt and vt.get('down') not in (None, 0, 'press') and not struck and t.mob is None and (vt['down'] is True or t.turns > 1 and ('down', id(t)) not in a.used) and getattr(t, 'vert', 0) >= 3 and a.F >= 3 and a.F < t.guard
                and not exposed and not has(t, 'Stunned')):
            a.F -= 3  # Which Way Is Down
            if roll(scale + sim.attack_bonus(a)) + aim + 1 >= t.Def:
                t.st['Stunned'] = 1
                a.used.add(('down', id(t)))
                t.vert = 0
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        if (not struck and g and t.mob is None and not has(t, g[1]) and not (STATUS == 'once' and ('dose', id(t)) in a.used and has(t, 'Dazed')) and a.F >= g[0] and a.F < t.guard and not exposed
                and (not m.get('gambit_need') or has(t, m['gambit_need']))
                and getattr(a, 'gambits_used', 0) < m.get('gambit_max', 99)):
            a.gambits_used = getattr(a, 'gambits_used', 0) + 1
            r = roll(scale + sim.attack_bonus(a))
            a.F -= g[0]
            if r >= t.Def:
                stale = m.get('gambit_stale') and a.gambits_used > 1 or STATUS == 'once' and g[1] == 'Stunned' and ('dose', id(t)) in a.used
                a.used.add(('dose', id(t)))
                t.st[(m.get('gambit_stale') or 'Dazed') if stale else g[1]] = g[2]
                if m.get('deathly'):
                    t.deathly = ROUND[0]
                if m.get('gambit_dmg'):
                    take(t, m['gambit_dmg'])
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        if (not struck and m.get('artless') and t.mob is None and not exposed and pressed and
                a.F >= m['artless'] + 1 and a.F < t.guard):
            # Artless Strike: pay the cost and Strike as if the target were Exposed.
            a.F -= m['artless']
            exposed = True
        if (not struck and m.get('noguard_once') and 'ng' not in a.used and pressed and t.mob is None
                and 3 <= a.F < t.guard):
            a.used.add('ng')  # relic: once a fight, a Strike that needs no Guard
            feed = True
        cl = m.get('clan') or {}
        if cl.get('stab') and not struck and pressed and t.mob is None and 3 <= a.F < t.guard and (cl['name'] == 'Toad' or a.T >= 5 and 'Toad' not in a.used) and ('bone', id(t)) not in a.used:
            a.used |= {'Toad', ('bone', id(t))}  # Knives of Bone: ignores Guard, once on each foe
            feed = True
        if cl.get('era') == 'old' and cl['name'] == 'Fox' and not struck and not pressed and not exposed and t.mob is None and acts == 2 and a.F >= 3 and a.F + 2 < t.guard - 1:
            t.st['Exposed'] = 1  # Fox Whisper, always fresh: an action, every turn
            pressed = True
            acts -= 1
            continue
        if not struck and m.get('split') and acts == 2 and not pressed and a.F >= t.guard and a.F * (m['split'] - 1) >= 3 and t.mob is None:
            a.splitting = True  # Splitting Blow: both actions on one Strike
        if not struck and m.get('slayer') is True and 'slayer' not in a.used and (pressed or acts == 1) and ROUND[0] >= HALO_ROUND and a.F >= 5 and t.mob is None and a.HP > a.maxHP // 2 + 1:
            big = max((e for e in enemies if e.alive()), key=lambda e: (e.mob is None, e.HP))
            if big.HP >= 2 * a.F:
                a.used.add('slayer')
                a.opened = ROUND[0]  # Slayer of Immortals: every channel open for the round
        if (getattr(a, 'opened', 0) == ROUND[0] or getattr(a, 'open', False)) and a.F >= 1:
            feed = True
        a.slowing = False
        if third and pressed and not struck and acts == 2 and t.mob is None and t.guard - 1 - m.get('gather', 0) <= a.F < t.guard and not has(t, 'Exposed'):
            a.F, a.gathered, acts = a.F + 1 + m.get('gather', 0), True, 1  # a little short: Gather, then Strike
        if not struck and m.get('slow') and acts == 2 and (not pressed or third) and t.mob is None and a.F >= t.guard:
            f1 = a.F if pressed else min(10, a.F + 2 + m.get('press_flame', 0))
            hurt = self_cost(a, m, f1)
            if hurt >= m['slow'] and a.F >= 8 or hurt >= a.HP - 2:
                a.slowing, press_hits = True, press_hits if third else 0 if m.get('always') else 1  # One Slow Breath: Strike + Action, counts as if you'd Pressed
        a.under_now = False
        quick = not struck and m.get('no_guard') and t.mob is None and a.F >= 3 and (
            ROUND[0] == 1 or getattr(a, 'dropped_last', False) and m['no_guard'] == 'drops')
        if quick and (pressed or acts == 1):
            feed = True  # Thought Is Slower
        if br and br.get('low') and a.air > 0 and not struck and t.mob is None and t.guard - br['low'] <= a.F < t.guard and a.F >= 3:
            feed = True  # Terrible Sight, the keystone: 2 less than the Guard
        if not struck and m.get('under') and id(t) not in a.unders and pressed and t.mob is None and t.guard - m['under'] <= a.F < t.guard and a.F >= 3:
            a.unders.add(id(t))  # Through the Guard, 2 below Guard
            feed = a.under_now = True
        feed = feed or second and twice == 'free'
        if twice and not struck and not second and acts == 2 and not pressed:
            g1, g2 = 1 if exposed or quick or t.mob is not None else t.guard, 1 if twice == 'free' or t.mob is not None else t.guard
            edge = a.Edge - armor_t
            if a.F >= g1 + g2 and (t.mob is not None and t.mob > 1 or edge >= TWICE[0]) and not (getattr(a, 'splitting', False) and edge < a.F * (m['split'] - 1)):
                a.splitting, second_plan, bank = False, True, g2
                a.F -= g2
                feed = feed or quick
            else:
                second_plan = False
        else:
            second_plan = False
        blind = False
        if vt and vt.get('fire') and 'fire' not in a.used and not struck and pressed and t.mob is None and getattr(t, 'vert', 0) >= 3 and a.F >= 3 and not exposed and not feed and (a.F < t.guard or armor_t >= 3) and vt['fire'] != 'old':
            a.used.add('fire')
            feed = blind = True  # Fire Without Looking
        if m.get('pride') and not m['pride'].get('never') and a.contempt and not struck and t.mob is None and 1 <= a.F < t.guard and t.HP <= t.maxHP // 2 and (
                t.HP + getattr(t, 'vig', 0) <= a.F + a.Edge - (0 if m['pride']['pen'] else armor_t) + (m['pride']['dmg'] + m['pride'].get('bet', 0)) * a.contempt):
            feed = True  # the killing blow ignores Guard
        if not struck and (m.get('hunger') or {}).get('price') and t.mob is None and not feed and not exposed and pressed and a.side == 'pc' and 0 < t.guard - a.F <= 2 and getattr(a, 'paid', 0) != ROUND[0] and a.HP - 2 * (t.guard - a.F) > a.maxHP // 4:
            feed = bought = True
            a.HP -= (1 if m['hunger'].get('cheap') and a.HP > a.maxHP // 2 else 2) * (t.guard - a.F)
            a.F, a.paid = t.guard, ROUND[0]
        if sn and sn.get('leap') and 'leap' not in a.used and not struck and pressed and t.mob is None and a.drift < 3 <= a.drift + sn['leap'] and a.F >= t.guard - sn.get('hail', 0):
            a.used.add('leap')  # Descend: up, and down on them
            STAT['leap'] = STAT.get('leap', 0) + 1
            a.leapt, a.drift = True, min(sn['cap'], a.drift + sn['leap'])
            feed = True
        floating = sn and not getattr(a, 'leapt', False) and t.mob is None and a.drift < min(sn['at'], sn['cap']) and a.F <= sn.get('bank', 7) and not a.F // 2 + a.Edge >= t.HP
        waiting = m.get('circle_turn') and waits(a, t, exposed, armor_t)
        if waiting and pressed:
            break  # it waits for the foe to hit it: the action goes on leftover()
        if DECLARE[0] and m.get('safe') and not m.get('always') and not struck and not pressed and not a.slowing and acts > 1 and t.mob is None and a.F + a.Edge < t.HP + getattr(t, 'vig', 0):
            waiting = True  # Single Point wants a Press first
        if not struck and not waiting and not floating and (a.F >= t.guard or ((exposed or feed) and a.F >= 1)) and (getattr(a, 'splitting', False) or getattr(a, 'slowing', False) or second or second_plan or pressed or exposed or a.F >= t.guard + cfg['press_first_margin'] and not (m.get('pride') or {}).get('patient') or t.mob is not None):
            if exposed:
                scale = max(scale, 0)
                t.st.pop('Exposed', None)
                found, t.flaw = getattr(t, 'flaw', None) is a, None
            wide = area_strike(a, enemies, scale) if a.side == 'pc' else None
            if wide is not None:
                a.F = min(10, getattr(a, 'F_next', 0)) if wide else max(0, a.F - 1)
                a.F_next = 0
                struck = a.first_done = True
                acts -= 1
                continue
            bl = t.mob is None and t.HP <= t.maxHP // 2
            kept = 0
            if m.get('safe'):  # Single Point: no more Flame than you need or can survive
                # past 8, each Flame is 1 damage for 1 HP: a fair trade only once the keystone halves it
                w = min(a.F, max(8, m['safe'])) if m.get('eight') and not m.get('selfhalf') else a.F
                if DECLARE[0]:
                    w = push(a, t, m, 1 if exposed or feed or t.mob is not None else t.guard, min(0.95, max(0.05, (21 - t.Def + 3.5 * (scale + (m.get('count', 0) if id(t) not in a.unders else 0))) / 20)), armor_t, press_hits)
                elif self_cost(a, m, w) >= a.HP:
                    w = min(w, max(m['safe'], 0 if exposed or feed else t.guard))
                kept, a.F = a.F - w, w
            if m.get('circle_turn') and t.HP + getattr(t, 'vig', 0) > a.F + a.Edge - armor_t and t.mob is None:
                kept = min(a.F - (0 if exposed else t.guard), KEEP[0])  # Flame for the foes' turns
                kept = max(0, kept)
                a.F -= kept
            if m.get('gem') and a.stone and t.mob is None:
                kept = max(0, min(a.F - (0 if exposed else t.guard), GEM['keep']))  # Flame to throw with
                a.F -= kept
            pr, hands = m.get('pride') if a.side == 'pc' else None, False
            if pr and bl and a.contempt and not pr.get('never'):
                # the hands come out when only they will finish it, or when they save Flame for the next foe
                need = max(1, t.HP + getattr(t, 'vig', 0) - a.Edge - pr['dmg'] * a.contempt + (0 if pr['pen'] else armor_t))
                a.bet = pr.get('bet', 0) if need > a.F else 0
                need = max(1, need - a.bet * a.contempt)
                hands = need <= a.F and (a.F < t.guard or a.F + a.Edge - armor_t < t.HP + getattr(t, 'vig', 0) or a.F - need >= pr['thrift'])
                if hands:
                    kept = a.F - need
                    a.F -= kept
            st_paid = STATUS != 'once' or not m.get('st_cost')
            if not st_paid and m.get('strike_st') and t.mob is None and not has(t, m['strike_st']) and a.F - m['st_cost'] >= (max(3, t.guard) if m.get('deathly') else 1 if exposed or feed else t.guard):
                a.F -= m['st_cost']  # Burning Finger, Cleave Bone
                st_paid = True
            hg, loosed, deep = m.get('hunger') if a.side == 'pc' else None, False, False
            if hg and hg.get('tick'):
                if hg.get('leash') and a.hungry >= hg.get('leash_from', 3):
                    loosed = True
                elif hg.get('deep') and t.mob is None and a.F - hg.get('deep_cost', 0) >= (1 if exposed or feed else t.guard):
                    a.F -= hg.get('deep_cost', 0)
                    deep = True
            if hg and hg.get('price'):
                a.F += blood_price(a, t, hg, 0 if exposed or feed else t.guard, armor_t, m)
            f0 = a.F  # the Flame you Strike with
            wind_dmg = blow2 = 0
            if br:
                wind_dmg = br['dmg'] if a.air > 0 else br.get('worn', 0)
                STAT['strike'] += 1
                blow2 = bool(br.get('sever') and a.air >= 2 and t.mob is None and (getattr(t, 'Armor', 0) >= 1 or br['sever'] >= a.T) and t.HP > a.F * 1.17 + a.Edge + wind_dmg)
                fresh = a.air > 0
                a.air = max(0, a.air - 1 - blow2)
                if blow2:
                    wind_dmg += br['sever']
            line = 0
            if m.get('line') and a.line[0] is t:
                line, a.line = a.line[1], (None, 0)  # spent on this Strike, hit or miss
            if sn and (a.leapt or a.drift >= min(sn['at'], sn['cap'])):
                a.falling = True
                weigh(a, True)
            burst, spun = 0, getattr(t, 'vert', 0)
            STAT['v%d' % spun] += vt is not None and t.mob is None
            STAT['vmob'] += vt is not None and t.mob is not None
            if vt and vt.get('double') and getattr(a, 'barrels', 0) < vt['double'] and getattr(t, 'vert', 0) >= vt.get('double_at', 2) and t.mob is None and not blind and a.F >= vt.get('double_from', 4) and sim.flame(a.F) + a.Edge + a.T + m.get('dmg', 0) + 2 - max(0, armor_t - m.get('pen', 0)) < t.HP + getattr(t, 'vig', 0):
                a.barrels = getattr(a, 'barrels', 0) + 1
                burst, t.vert = sim.flame(a.F), 0  # Both Barrels: the wager counts twice
            elif vt and vt.get('spend') and t.mob is None and getattr(t, 'vert', 0) >= 1 and not blind:
                v = t.vert
                have = sim.flame(a.F) + a.Edge + a.T + m.get('dmg', 0) + max(0, v - 1) - max(0, armor_t - m.get('pen', 0))
                left = t.HP + getattr(t, 'vig', 0)
                if v >= vt.get('spend_at', 3) or have < left <= have + vt['spend'] * v - max(0, v - 1):
                    burst, t.vert = vt['spend'] * v, 0  # Point of Contact
            back, how = turned(a, t, m, allies) if a.side == 'foe' else (0, None)
            a.F -= back
            clashed = how == 'turned' or not how and CLASH[0] and not hands and not blind and not (vt and vt.get('nobody') and getattr(t, 'vert', 0) >= 3) and clash(a, t, m)
            sb = m.get('first_boon', 0) if not a.first_done else 0
            if m.get('count') and t.mob is None and id(t) not in a.unders:
                a.unders.add(id(t))  # Count the Points: the first Strike at each foe you've Pressed
                sb += m['count'] if press_hits else 0
            if exposed and eye and eye.get('remember') and found:
                sb += 1  # Flaw Remembered
            if eye and eye.get('flaws') and a.first_done and t.mob is None and ('flaw', id(t)) not in a.used:
                sb += 1  # Flaws in Everything
            if eye:
                a.used.add(('flaw', id(t)))
            sb += getattr(t, 'vprone', False) and a.side == 'pc' and (vt is not None or not shoots(a))
            sb += getattr(a, 'lucky', 0)  # a boon from an ally's upgrade
            if pr and pr.get('mockboon') and getattr(t, 'mocked', (None, 0))[0] is a and t.mocked[1] >= ROUND[0] - 1:
                sb += 1  # Laugh at Them
            a.lucky = 0
            saved, a.saved = getattr(a, 'saved', 0), 0  # Patience of Stone: one Strike, hit or miss
            if a.side == 'pc' and a.shown and soul_of(a).get('dive') and not pressed:
                sb += 1  # Descend Like Judgment, on the turn's first attack
            if m.get('clan'):
                sb += m['clan'].get('brand', False) and marked(a, t) and ('brand' not in a.used or m['clan']['own'] == 'Wasp')
                a.used.add('brand')
                sb += m['clan']['name'] == 'Panther' and m['clan']['step'] >= 2 and a.sly
                sb += m['clan']['own'] == 'Moth' and a.T >= 2
                sb += m['clan'].get('pack', 0) if m['clan'].get('pack') and random.random() < (CLAN['near'] if len([q for q in a.team if q.alive()]) > 1 else 1) else 0
            wolf = paired(a) if a.side == 'pc' else None
            if wolf and clan_of(wolf)['step'] >= 2 and getattr(wolf, 'paired_r', 0) != ROUND[0] and random.random() < CLAN['near']:
                wolf.paired_r = ROUND[0]
                sb += 1
            if m.get('draw_cut') and not a.first_done:
                sb += 1  # Blade at Rest: a boon on your first Strike
            if m.get('high1') and not pressed:
                sb += 1  # High Ground Always, on your first attack of the turn
            if sn and a.falling:
                sb += bool(a.leapt) + (sn.get('tired', 0) if getattr(t, 'miss_me', (None, 0))[0] is a and t.miss_me[1] >= ROUND[0] - 1 else 0)
            great = a.side == 'pc' and great_palm(a, t)
            if m.get('mercy') == 'always' or m.get('mercy') and bl:
                sb += 1  # Teacher's Bruise
            a.restrained = m.get('restrain_n', 1) if m.get('restrain') and not pressed and a.F >= t.guard + m['restrain'] - 1 else 0
            if great:
                scale = max(scale, 0)
                sb += m['palm'].get('sure', 0) if bigger(a, t) else 0  # hard to miss the side of a temple
            r = roll(scale + sb + sim.attack_bonus(a)) + ((a.speed if rd.get('hit') == 'per' else rd.get('hit', 0) if a.speed >= 2 else 0) if rd else 0) + getattr(a, 'strike_hit', 0) + (m.get('bloodied_hit', 0) if bl else 0) + aim + (sn.get('blown', 0) if sn and a.falling else 0) + (hw['eyes'] if hw and hw.get('eyes') and a.hide else 0)
            if pressed and m.get('press_aim'):
                r += m['press_aim']  # Steady Grip: against a foe you Pressed this turn
            if pr:
                r += (max(random.randint(1, 6) for _ in range(pr['boon'])) if pr['boon'] else 0) if hands else a.contempt
            says = 0
            if m.get('declared') or DECLARE[0] and a.side == 'pc':  # Declare it only when that's worth losing all your Flame on a miss
                p = 1 if getattr(a, 'dying', False) else min(0.95, max(0.05, (21 - t.Def + getattr(a, 'strike_hit', 0) + aim + 3.5 * (scale + sb)) / 20))
                worth = m.get('declared', 0) + (a.T if DECLARE[0] else 0) + (m.get('soaked', 0) if a.HP <= a.maxHP // 2 else 0)
                lost = {'half': a.F // 2 - 1, 'one': 0}.get(m.get('steady'), a.F - 2)  # what a miss costs over the usual 1 Flame
                says = 'name' not in a.used and m.get('keep') or p * worth > (1 - p) * max(0, lost)
                if m.get('safe') and kept:
                    says = False  # it isn't all your Flame
            tm = getattr(t, 'm', None) or {}
            if (tm.get('paradox') or tm.get('curse_first')) and getattr(t, 'rint', 0) != ROUND[0]:
                t.rint = ROUND[0]  # relic interrupts: once a round, a Strike at you rolls twice (keep lower) or takes a curse
                r2 = roll(scale - 1 + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) if tm.get('curse_first') else \
                    roll(scale + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0)
                r = min(r, r2) if tm.get('paradox') else r2
            tdef = t.Def + (2 if tm.get('zero_def') and t.F == 0 else 0) + lesson_def(t, a) + ((tm.get('def_far', 0) if shoots(a) else tm.get('def_near', 0)) if 'def_far' in tm or 'def_near' in tm else 0)
            if says and vt and vt.get('say') and getattr(t, 'vert', 0) >= vt['say']:
                r += random.randint(1, 6)  # Say It and Fire
            if vt and vt.get('back') and r < tdef and not clashed and getattr(t, 'vert', 0) >= vt['back']:
                t.vert = 0  # Will in the Bullet: it comes back
                r = roll(scale + sb + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) + aim
            if vt and r < tdef and not clashed:
                if vt.get('past'):
                    dizzy(a, t)  # Past Your Ear
                if vt.get('still'):
                    t.late = a.T  # Still in the Air
            if getattr(a, 'dying', False):
                r = max(r, tdef)  # The Life Cut: it can't miss
            if r < tdef and (tm.get('lesson') or {}).get('miss') and a.side == 'foe' and id(a) not in t.lessons:
                t.lessons[id(a)] = 1  # The Master Who Lost: a miss teaches you too
            if t.Def <= r < tdef:
                r = -1  # Nothing to Cling To: +2 Defense at 0 Flame
            if clashed:
                r = -1
            if getattr(a, 'their_bid', 0):
                r = max(r, tdef)  # a clash you win replaces the roll
            if pr and pr.get('knees') and getattr(t, 'vprone', False):
                r += 2
            if hands and getattr(a, 'sure', None) == id(t):
                r = max(r, tdef); a.sure = None
            perfect = eye and eye.get('perfect') and a.look == 3 and 'perfect' not in a.used and ROUND[0] >= HALO_ROUND and t.mob is None and a.F >= 5
            if perfect:  # The Perfect Cut: at Clarity 3 it can't miss, once a fight
                a.used.add('perfect')
                r = max(r, tdef)
            seen = a.look + a.clear if eye else 0
            a.clear = 0
            crit = r >= m.get('crit', 20) - (seen if eye and eye.get('crit') else 0)  # Every Weakness
            both = False
            if m.get('twin') and a.side == 'pc' and not clashed:  # Twin Soul Form: roll twice, keep the better
                r2 = roll(scale + sb + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) + aim
                both = min(r, r2) >= tdef
                r, crit = max(r, r2), max(r, r2) >= 20
            if a.side == 'foe' and not clashed:
                hazy = tm.get('haze') and (tm['haze'] != 'first' or getattr(t, 'hazed', 0) != ROUND[0])
                if hazy:
                    t.hazed = ROUND[0]
                if tm.get('calm_def') and t.F <= 2:
                    r -= 1  # Nothing in the Hand: +1 Defense
                foil = clan_foil(t, a)
                if foil is None:
                    r = -1
                cursed = (1 if hazy else 0) + (1 if has(a, 'Angry') else 0) + (1 if tm.get('too_angry') and getattr(a, 'mad', None) is t else 0) + (foil or 0) + (1 if has(a, 'Blinded') else 0)
                tv = tm.get('vert') or {}
                met = tv.get('meet') and getattr(t, 'intr_round', 0) != ROUND[0] and (tv['meet'] == 'any' or shoots(a)) and a.mob is None
                if met:
                    t.intr_round = ROUND[0]  # Bullet Meets Bullet
                    cursed += 1
                if cursed and r >= t.Def:
                    r -= max(random.randint(1, 6) for _ in range(cursed))
                if met and r < t.Def:
                    if tv['meet'] == 'any':
                        dizzy(t, a)
                    else:
                        a.F = max(0, a.F - 1)
                if tm.get('flicker') and r >= t.Def and t.F >= tm.get('flicker_cost', 0) and getattr(t, 'intr_round', 0) != ROUND[0]:
                    t.F -= tm.get('flicker_cost', 0)
                    t.intr_round = ROUND[0]  # Flicker Away: rolled twice, and the worse one counts
                    r = min(r, roll(scale + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0))
                if tm.get('many') and t.Def <= r < t.Def + min(int(tm['many']) if tm['many'] is not True else 2, len(at_close([e for e in allies if e.alive()])) - 1):
                    r = -1  # Many Against One
                if r >= t.Def and tm.get('snowfall') and getattr(t, 'snow_r', 0) != ROUND[0]:
                    t.snow_r = ROUND[0]
                    if random.randint(1, 6) >= tm['snowfall']:
                        r = -1
                if r >= t.Def and t.points and a.F >= 6 and t.F >= tm.get('turn_cost', 0) and getattr(t, 'intr_round', 0) != ROUND[0]:
                    t.points -= 1  # Turn the Point
                    t.F -= tm.get('turn_cost', 0)
                    t.intr_round = ROUND[0]
                    a.F, r = 0, -1
                if r >= t.Def and tm.get('parry') and t.F >= tm.get('parry_cost', 0) and kind(a) < tm['parry_p'] and getattr(t, 'intr_round', 0) != ROUND[0]:
                    t.intr_round = ROUND[0]  # Little-Finger Parry
                    t.F -= tm.get('parry_cost', 0)
                    if random.randint(1, 6) >= tm['parry']:
                        r = -1
                if r >= t.Def and tm.get('coil') and not getattr(t, 'unfocused', False) and getattr(t, 'intr_round', 0) != ROUND[0]:  # the new Coil Away: Tier to Defense after the roll
                    pay = max(2, r - t.Def + 1) if tm['coil'] == 'flame' else 0
                    stepped = pay > min(t.F, safe_now(t, tm) + 1) if pay else r >= t.Def + tm['coil']
                    if not stepped and (not pay or a.F * 1.17 + a.Edge - t.Armor >= min(pay + COIL_MIN, t.HP)) or stepped and tm.get('step') and 'step' not in t.used and t.F >= 3 and not getattr(t, 'unfocused', False) and (a.F * 1.17 + a.Edge - t.Armor >= 6 or a.F * 1.17 + a.Edge - t.Armor >= t.HP):
                        if stepped:
                            t.used.add('step')  # Outside the Moment
                            t.F -= 3
                        else:
                            t.F -= pay
                            t.HP -= max(0, pay - safe_now(t, tm)) if pay else 0
                        t.intr_round = ROUND[0]
                        STAT['coil'] = STAT.get('coil', 0) + 1
                        r = -1
                ns = (tm.get('snow') or {}).get('nosell')
                if r >= t.Def and ns and not t.solid and t.drift >= ns and getattr(t, 'intr_round', 0) != ROUND[0] and getattr(t, 'snow_r', 0) != ROUND[0]:
                    hurt = a.F * 1.17 + a.Edge - t.Armor
                    if hurt >= min(tm['snow'].get('fear', 6), t.HP):
                        t.drift -= ns  # You Can't Hit Snow: spend Drift and the blow misses
                        STAT['nosell'] = STAT.get('nosell', 0) + 1
                        t.snow_r = ROUND[0]
                        if tm['snow'].get('nosell_int'):
                            t.intr_round = ROUND[0]
                        r = -99
                if r < t.Def and tm.get('snow'):
                    if r != -99:
                        drifted(t, 2 if tm['snow']['hard'] and a.F >= 5 else 1)
                    a.miss_me = (t, ROUND[0])
                    if tm['snow'].get('tire') and getattr(t, 'tire_r', 0) != ROUND[0] and not t.solid:
                        t.tire_r = ROUND[0]
                        a.F = max(0, a.F - tm['snow']['tire'])
                if r < t.Def:
                    sim.opening(t, enemies)
                    if tm.get('miss_orbit') and not shoots(a):
                        cut(t, a)  # Turn All Edges' keystone, as tested
                    if tm.get('pride'):
                        swell(t, tm['pride']['miss'])
                        if tm['pride'].get('taunt'):
                            a.hates = t  # Is That All?
                        if tm['pride'].get('laugh'):
                            a.mocked = (t, ROUND[0])  # Laugh at Them
                        tp, free = tm['pride'], getattr(t, 'intr_round', 0) != ROUND[0]
                        si = tp.get('shame') and a.mob is None and ('shame', id(a)) not in t.used
                        if si and tp.get('shame_int'):
                            if free: t.intr_round = ROUND[0]; free = False
                            else: si = False
                        if tp.get('trip') and free and random.random() > RANGED and (a.mob is None or tp['trip'] == 'press'):
                            t.intr_round = ROUND[0]
                            STAT['trip'] = STAT.get('trip', 0) + 1
                            if tp['trip'] == 'prone': a.vprone = True
                            elif tp['trip'] == 'guard': a.press += 1
                            else:
                                t.F = min(10, t.F + 2); swell(t, 1)
                                if a.mob is None: a.press += 1
                        if si:
                            t.used.add(('shame', id(a)))  # Shame: the first miss of each foe
                            a.goaded = t
                            if tm['pride']['shame'] != 'goad':
                                a.st['Weakened'] = 2
                    if tm.get('miss_drain') and LESS_FLAME[0]:  # Laugh at Them, once a round
                        if tm.get('miss_flame') and getattr(t, 'laughed', 0) != ROUND[0]:
                            t.laughed, a.howled = ROUND[0], True
                    else:
                        t.F = min(10, t.F + tm.get('miss_flame', 0))
                    a.press += tm.get('miss_guard', 0)
                    if tm.get('knee') and random.random() < PALM_NEAR:  # Knees and Jabs, Answering Knee, before and after
                        if tm['knee'] == 'old':
                            t.F = min(10, t.F + 1)
                            a.press += t.T >= 3 and a.mob is None
                        elif t.T >= 3:
                            take(a, 2)
                    if tm.get('miss_hurt'):  # Burn the Miss
                        take(a, tm['miss_hurt'] * ((t.T + 1) // 2))
                    a.F = max(0, a.F - tm.get('miss_drain', 0))
            if r >= t.Def and (tm.get('books') or tm.get('foreclose')):
                t.hit_since = True
                t.hit_by += 1
            if r >= t.Def and tm.get('stagger') and getattr(t, 'intr_round', 0) != ROUND[0]:
                t.intr_round = ROUND[0]  # Stagger Aside: one interrupt a round
                if random.randint(1, 6) >= tm['stagger']:
                    r = -1
                    t.F = min(10, t.F + tm.get('stagger_flame', 0))
            if r < tdef and (tm.get('vert') or {}).get('slide') and a.mob is None and getattr(t, 'intr_round', 0) != ROUND[0] and getattr(a, 'vert', 0) < 2:
                t.intr_round = ROUND[0]
                dizzy(t, a)  # Slide Under
            if r < tdef and (tm.get('vert') or {}).get('wrong') and getattr(a, 'vert', 0) >= 2 and getattr(t, 'intr_round', 0) != ROUND[0]:
                t.intr_round = ROUND[0]  # Wrong One
                near = [e for e in allies if e is not a and e.alive()]
                take(random.choice(near) if near else a, t.T)
            if how == 'broken':
                r = max(t.Def, min(r, 19))  # the stake was too low: it lands with no roll
            if r >= t.Def:
                sim.path_flame(t, 'hit')
                metal = answer(a, t, enemies) or metal
                d = sim.flame(int(a.F * m['split']) if a.side == 'pc' and getattr(a, 'splitting', False) else a.F) + a.Edge + sim.dmg_bonus(a) + (a.T if (crit if a.side == 'pc' else r >= 20 and not tm.get('facets') and not (tm.get('red_god') and bladed(a))) else 0)
                if a.side == 'pc':
                    if a.under_now:
                        d += 2  # Through the Guard
                    if m.get('big') and (bigger(a, t) if m.get('palm') else t.turns > 2):
                        d += m['big']  # Made for Monsters
                    if m.get('twin_dmg') and both:
                        d += a.T  # Soul Leads
                    if m.get('stone'):
                        d += ((a.T + 1) // 2 if m['stone'].get('half') else a.T) + a.stored  # Shatter Out, Stored Force
                    if prey is t and (a.breath or m['hunt'].get('near') == 'never'):
                        d += let_go(a, t)
                        if getattr(a, 'blast', 0):  # Great Chariot Cannon: the blast carries on past the Quarry
                            for e in enemies:
                                if e is not t and e.alive() and random.random() < BLAST[0]:
                                    take(e, max(1, a.blast // 2 - getattr(e, 'Armor', 0)))
                            a.blast = 0
                if eye:
                    d += (seen + (eye['clean_add'] if a.clean else 0) if 'clean_add' in eye else seen * (2 if a.clean else 1)) * eye['dmg'] + a.sore
                    a.later = a.later // 2
                    a.sore, a.clean = 0, False
                if hands:
                    d += (pr['dmg'] + a.bet) * a.contempt
                elif pr and pr['kick']:
                    d += a.contempt // 2  # Rain of Heels
                if pr and not hands and pr.get('plus') and a.contempt >= 1:
                    d += pr['plus']
                if lo and lo['cling'] and not lo['burden']:
                    d += depth(a, enemies) >= 3  # Nothing to Cling To
                if fu:
                    d += fu.get('thin', 0) + (BELLY[0] if fu.get('belly') and LESS_FLAME[0] else 0) if not a.fuel else 0
                if pr and pr.get('deeper') and (getattr(t, 'hates', None) is a or has(t, 'Angry')):
                    d += pr['deeper']  # Deeper Into Trouble
                if getattr(a, 'winged', 0) and not a.wing_hit:
                    d += m['wings']['dmg'] * a.T
                    a.wing_hit = True
                d += m.get('dmg', 0) + m.get('dmg_press', 0) * (1 if m.get('always') else press_hits) + line + m.get('allin', 0)
                if m.get('frenzy'):  # +1 per foe dropped (and, from December 2026, per foe left bloodied)
                    d += min(m.get('frenzy_max', a.T), a.drops + len(getattr(a, 'blooded', ())))
                if hw:
                    d += beast_edge(a, hw)
                    if a.beast and getattr(t, 'bitten', None) is a:
                        d += hw.get('bitten', 0)  # Blood Calls to Blood
                    if a.beast and (hw.get('bitten') or hw.get('bite')) and getattr(t, 'bitten', None) is None:
                        t.bitten = a  # The Bite
                        if hw.get('bite_mend'):
                            mend(a, max(1, int(hw['bite_mend'] * a.T + .5)))
                        else:
                            t.F = max(0, t.F - 1)
                if m.get('hunger'):
                    d += a.hungry * m['hunger'].get('per', 1)
                    a.fed = True
                    hg, h_then = m['hunger'], a.hungry
                    d += (hg.get('frenzy', 0) if a.hungry == 3 else 0) + getattr(a, 'thirst', 0)
                    a.thirst = 0
                    if loosed or hg['leash'] and not hg.get('tick') and a.hungry == 3:  # Loose the Leash
                        d += hg['leash'] * a.hungry
                        a.hungry = 0 if not getattr(a, 'feast', False) else 3
                if m.get('soul'):
                    so = m['soul']
                    giant = t.mob is None and (t.turns > 2 or t.T > a.T)
                    d += (so.get('hot', 0) if a.ashes * 4 >= a.whole_hp else 0) + (SOUL['edge'] if t.mob is None and a.shown >= SOUL['whole'] else 0)
                    if so.get('deep') and a.shown >= SOUL['whole'] and m.get('whole_pen'):
                        d += a.T  # Holy Fire Burns Deep, once everything is fair game
                    if so.get('burns') and t.mob is None and d - 2 < t.HP and (t.turns > 1 or d + BURN['tinder'][1](a.T) >= t.HP) and burn_soul(a, BURN['tinder'][0](a.T)):
                        d += BURN['tinder'][1](a.T)  # Soul for Tinder
                elif a.side == 'pc' and a.shown >= SOUL['whole'] and t.mob is None:
                    d += SOUL['edge']  # the Whole Form, still out in another Form
                if vt is not None:
                    d += max(0, getattr(t, 'vert', 0) - 1) + burst  # +1 damage at 2 Vertigo, +2 at 3
                    if vt.get('fire') == 'old' and armor_t >= 2 and 'fire' not in a.used:
                        a.used.add('fire')
                        d += min(armor_t - m.get('pen', 0), armor_t)
                    if vt.get('both') and getattr(a, 'barrels', 0) < vt['both'] and t.vert <= 1 and t.mob is None:
                        a.barrels = getattr(a, 'barrels', 0) + 1
                        dizzy(a, t, 2)  # Both Barrels
                    if vt.get('reload'):
                        dizzy(a, t)  # Reload on the Beat
                d += worth if says else 0
                d += m.get('hungry_edge', 0) if getattr(t, 'bleeding', False) or t.HP <= t.maxHP // 2 else 0  # Hungry for Blood
                d += m.get('area_dmg', 0) if m.get('arc') == 'full' else 0  # God of Shapes: Wide Arc loses nothing against one foe
                d += min(a.T, len(at_close(enemies)) - (m['fearless'] != 'all')) if m.get('fearless') else 0  # Blade Without Fear
                if m.get('circle_turn') and getattr(t, 'grip', None) is a:
                    d += m['circle_turn'].get('held', 0)  # Nothing Is Too Big
                d += getattr(a, 'borrowed', 0)  # Borrowed Strength
                a.borrowed = 0
                if m.get('crack') and t.mob is None and ('crack', id(t)) not in a.used:
                    a.used.add(('crack', id(t)))
                    d += a.T if m['crack'] == 'T' else (a.T + 1) // 2
                if m.get('first') and not a.first_done:
                    d += m['first']
                if rd:
                    d += a.speed + (rd.get('hooves', 0) and rd['nature'] == 'beast' and a.speed >= 2) * (1 + (a.T >= 4))
                if known:
                    d += ls.get('edge', 0)
                if ls.get('mimic') and a.lessons.get(id(t), 0) >= 1 and t.mob is None and ('mimic', id(t)) not in a.used and t is not getattr(a, 'named', None):
                    a.used.add(('mimic', id(t)))
                    d += eval(ls['mimic'], dict(T=a.T))  # Seen That Before: its own move
                if m.get('road', {}).get('blow') and a.miles > (m['road'].get('up') or 0):
                    k = min(m['road']['blow'], a.miles)  # Road Behind the Blow
                    a.miles -= k
                    d += k * m['road'].get('per_mile', 1)  # Every Mile Behind It
                if a.side == 'pc':
                    d += clan_edge(a, t)
                d += wind_dmg
                if br and br.get('bare') and (getattr(t, 'stripped', False) or br.get('bare_any') and getattr(t, 'Armor', 0) <= 0):
                    d += br['bare']
                if br and br.get('each') and id(t) not in a.used and not (a.first_done and br['each'] == 'one'):
                    a.used.add(id(t))
                    d += a.T
                if m.get('both_hit') and press_hits:
                    d += m['both_hit']
                if m.get('bloodied_dmg') and a.HP <= a.maxHP // 2:
                    d += m['bloodied_dmg']
                if m.get('first_touch') and not foes_acted:
                    d += m['first_touch']
                if wn and not winded:
                    d += wn['edge']
                if m.get('eight') and a.F >= 8:
                    d += m['eight']
                if m.get('over_dmg'):
                    d += m['over_dmg'] * (max(0, a.F - safe_now(a, m)) if not a.slowing or m.get('slow_over') else 0)
                a.tenned = False
                if m.get('ten1') and t.mob is None and getattr(a, 'tens', 0) < m.get('ten_n', 1) and ROUND[0] >= HALO_ROUND and a.HP > a.T + 4 and (t.HP + getattr(t, 'vig', 0) > d):
                    a.tens = getattr(a, 'tens', 0) + 1  # Ten-Point Blow, at one foe
                    d += m['ten1']
                    a.tenned = a.ten_now = True
                    a.HP -= a.T
                    if m.get('heart'):
                        t.heart = m['heart']
                if m.get('edge_legend') and t.mob is None and t.T >= a.T and t.turns > 2:
                    d += m['edge_legend']
                if m.get('higher_dmg') and t.T > a.T:
                    d += m['higher_dmg']  # War-relic
                if m.get('books') and getattr(a, 'hit_since', False):
                    d += m['books']  # Balance the Books
                    a.hit_since = False
                if m.get('foreclose') and 'fc' not in a.used and a.hit_by >= 2:
                    a.used.add('fc')
                    d += min(2 * a.hit_by, 2 * a.T)
                lotus = (m.get('clan') or {}).get('lotus') if t.mob is None and has(t, 'Poisoned') else None
                if lotus:
                    d *= 2  # Black Lotus
                    if lotus == 'spend':
                        t.st.pop('Poisoned')
                if has(t, 'Vulnerable'):
                    d += 2
                if has(a, 'Weakened'):
                    d //= 2
                if sn and a.falling:
                    d += sn['dmg'] * a.drift + sn.get('above', 0) if a.drift >= sn['big'] else 0
                elif sn:
                    d = max(1, d // 2)  # a blow with no weight behind it
                    drifted(a, sn.get('weightless', 0))
                pen = max(m.get('pen', 0), m.get('st_pen', 0) if st_paid else 0) + (m.get('ambush_pen', 0) if m.get('ambush') and not a.first_done else 0)
                if known and ls.get('pen') and armor_t - pen >= 2 and a.miles >= ls['pen']:
                    a.miles -= ls['pen']  # Lesson of the Silent Monk
                    pen = 9
                if rd:
                    pen += a.speed if rd.get('lance') == 'per' else rd.get('lance', 0) if a.speed >= 2 else 0  # Lance Through Plate
                if sn and a.falling:
                    pen += sn['pen']
                if m.get('whole_pen') and a.shown >= SOUL['whole']:
                    pen = 9  # Ten Thousand Places: the Whole Form is divine against everything
                if vt and vt.get('ribs'):
                    pen = max(pen, spun)  # Muzzle to the Ribs
                if blind:
                    pen, t.vert = 9, 0
                if metal:
                    pen = 9  # Answer in Metal
                if clan_of(a).get('name') == 'Panther' and clan_of(a)['step'] >= 3 and a.sly:
                    pen = 9
                if eye and (eye.get('pen') or perfect):
                    pen += 9 if perfect else seen  # Twenty Five Cuts, the keystone and the Strike
                if hands and pr['pen']:
                    pen = 9  # Both Hands
                if br and br.get('pierce') and fresh:
                    pen = 9
                if getattr(a, 'opened', 0) == ROUND[0] or getattr(a, 'open', False):
                    d *= 2  # Slayer of Immortals
                d += saved
                gross = d
                d -= max(0, armor_t - pen)
                d = max(1, d)
                if a.side == 'pc' and (m.get('gem') and a.stone or a.lent and a.hard):
                    d = 0 if 'cap' in a.used else (d + 1) // 2  # Gem Skin, yours or on loan: Strikes deal half damage
                if great:
                    d += (m['palm']['n'] + a.restrained) * palm_dmg(a, t, True)
                    if m['palm'].get('print'):  # Handprint in the Street
                        for e in at_close(enemies):
                            if e is not t:
                                take(e, a.T if m['palm']['print'] == 'tier' else 2)
                                a.drops += not e.alive()
                named = m.get('lecture') and t.mob is None and id(t) not in a.taught and (len(a.taught) < m['lecture'] or m['lecture'] == 9 and not any(e.alive() and id(e) in a.taught for e in enemies))
                if named:
                    a.taught.add(id(t))
                    d += a.T  # A Short Lecture: the first Strike on the foe Wisdom named
                if getattr(a, 'their_bid', 0):
                    d += a.their_bid  # YISUN's Open Palm
                    a.their_bid = 0
                before = t.alive()
                was_bl = t.mob is None and t.HP <= t.maxHP // 2
                a.total = r
                a.die = sim.DIE[0]
                a.twin = (t, d)
                take(t, d, a if a.side == 'foe' else None)
                hd = m.get('head') if a.side == 'pc' else None
                if hd and hd.get('flung') and 'flung' not in a.used:  # Throw Your Own Head: it bounces on to two more
                    more = [e for e in enemies if e.alive() and e is not t]
                    if len(more) >= 2 or more and a.turns_flung >= 1:
                        a.used.add('flung')
                        for e in sorted(more, key=lambda e: (e.mob is not None, e.HP))[:2]:
                            if roll(max(-3, min(3, a.T - e.T)) + sim.attack_bonus(a)) >= e.Def:
                                take(e, max(1, gross // (1 if hd['flung'] == 'full' else 2)))
                                a.drops += not e.alive()
                    a.turns_flung += 1
                if m.get('hate') and t.mob is None:
                    t.hates = a  # Kill Your Master
                if m.get('bleeds') and t.mob is None and (m['bleeds'] == 'always' or ('bled', id(t)) not in a.used):
                    a.used.add(('bled', id(t)))
                    t.bleeding = True  # Let Us Cut God
                if m.get('strike_st') and t.alive() and t.mob is None and st_paid and not (STATUS == 'once' and m.get('st_first') and ('st', id(t)) in a.used):
                    a.used.add(('st', id(t)))  # Crack Bone: the first Headbutt on each foe
                    t.st[m['strike_st']] = 1
                    if m.get('deathly'):
                        t.deathly = ROUND[0]  # Fill Him with Death
                if m.get('dbl') is not None and not getattr(a, 'slowing', False) and (a.tenned or not m.get('dbl_ten')):  # Doubling: the same blow again, at another foe (dbl_ten: only a Ten-Point Blow)
                    cost, last, n = -int(-m['dbl'] * a.T // 1), t, 0
                    while n < m.get('dbl_n', 1) and (not last.alive() or m.get('dbl_any')) and a.HP > cost + m.get('dbl_keep', 0.15) * a.maxHP + self_cost(a, m, f0):
                        near = [e for e in at_close(enemies) if e is not last and e.alive() and (e.mob is not None or f0 >= e.guard or m.get('dbl_ng'))]
                        if not near:
                            break
                        n += 1
                        last = max(near, key=lambda q: (q.mob is None, -q.HP))
                        a.HP -= cost
                        if roll(max(-3, min(3, a.T - last.T)) + sim.attack_bonus(a)) < last.Def:
                            break
                        take(last, max(1, gross - max(0, getattr(last, 'Armor', 0) - pen)))
                        if m.get('dbl_mob') and last.mob is not None:
                            last.mob = 0
                        last.press = 0
                        a.drops += not last.alive()
                if m.get('oblit') and getattr(a, 'stopped', False) and t.mob is not None:
                    t.mob = 0  # Total Life Obliteration
                if hands:
                    if t.alive():
                        swell(a, -99)  # worthy after all
                        if a.bet and hasattr(a, 'st'):
                            a.st['Exposed'] = 2  # until your next turn is over
                    else:
                        if pr['wipe']:
                            a.F_next = max(getattr(a, 'F_next', 0), a.contempt if pr['wipe'] == 'all' else (a.contempt + 1) // 2)  # Wipe Your Hands
                        for e in at_close(enemies) if pr['saw'] else []:
                            e.press += e.mob is None  # They All Saw That
                        near = [e for e in at_close(enemies) if e is not t and e.mob is None and e.alive() and e.HP <= e.maxHP // 2]
                        if pr['other'] and near and near[0].HP <= (d + 1) // 2:
                            take(near[0], (d + 1) // 2)  # Both Hands, only for a sure thing
                            a.drops += 1
                elif pr:
                    swell(a, 1)
                if lo:
                    crash_on(a, t, enemies, press_hits)
                if sn and a.falling and sn['burst'] and (sn['burst'] == 'always' or 'aval' not in a.used and ROUND[0] >= HALO_ROUND) and a.drift >= 3:
                    a.used.add('aval')  # Avalanche, with Buried
                    if a.drift >= 5 and t.mob is None and t.alive():
                        t.st['Stunned'] = 1
                    for e in at_close(enemies):
                        if e is not t:
                            take(e, max(1, (gross + 1) // 2 - getattr(e, 'Armor', 0)))
                sp = m.get('splash') or (dict(n=9, plus=0, area=True) if fu and fu.get('boulder') else None)
                if sp:  # Breaking Wave with Second Wave
                    for e in [e for e in at_close(enemies) if e is not t][:sp['n']]:
                        if not sp.get('area') or r >= e.Def and (e.mob is not None or f0 >= e.guard):
                            part = a.T if sp.get('tier') else (gross - max(0, getattr(e, 'Armor', 0) - pen) + 1) // 2 + sp['plus']
                            take(e, max(1, part - (getattr(e, 'Armor', 0) if sp.get('tier') else 0)))
                            if not e.alive():
                                a.drops += 1
                if m.get('cut_twice') and (crit or says and m['cut_twice'] != 'crit') and t.alive():
                    take(t, d)  # Meti's Infinite Edge: the damage twice
                if m.get('stream') and (crit or says and not (m['stream'] == 'once' and 'stream' in a.used)):  # Meti's Infinite Edge as it was: a second Strike, at another foe
                    if not crit:
                        a.used.add('stream')
                    near = [e for e in enemies if e is not t and e.alive() and (e.mob is not None or f0 >= e.guard)]
                    if near:
                        e = near[0]
                        r2 = roll(max(-3, min(3, a.T - e.T))) + getattr(a, 'strike_hit', 0)
                        if r2 >= e.Def:
                            take(e, max(1, f0 + a.Edge + (a.T if r2 >= 20 else 0) - max(0, getattr(e, 'Armor', 0) - m['pen'])))
                            e.press = 0
                if a.side == 'foe' and getattr(t, 'beast', False) and tm['howl'].get('thorns') and getattr(t, 'bled', 0) != ROUND[0]:
                    t.bled = ROUND[0]
                    take(a, {'half': (t.T + 1) // 2, 'tier': t.T, 'late': 1 + (t.T >= 4)}.get(tm['howl']['thorns'], 1))  # Bad Blood, once a round
                    if tm['howl'].get('thorn_bite') and getattr(a, 'bitten', None) is None:
                        a.bitten = t
                if m.get('through') and getattr(a, 'through_r', 0) != ROUND[0]:
                    near = [e for e in at_close([e for e in enemies if e.alive()]) if e is not t]
                    if near:
                        a.through_r = ROUND[0]  # Through One, Into the Next
                        take(near[0], (a.T + 1) // 2)
                        if vt and vt.get('bounce'):
                            dizzy(a, near[0])
                if vt and vt.get('catch') and not t.alive():
                    left = [e for e in enemies if e.alive()]
                    if left:  # It's Catching
                        left[0].vert, left[0].vert_r = min(3, getattr(left[0], 'vert', 0) + getattr(t, 'vert', 0)), ROUND[0]
                if m.get('double_once') and 'dbl' not in a.used and t.alive():
                    a.used.add('dbl')  # the damage again
                    take(t, d)
                if m.get('maybe_cut') and 'mc' not in a.used and t.alive() and t.mob is None:
                    a.used.add('mc')  # Maybe Cut: the GM picks the lighter choice for the foe
                    if d >= t.HP + getattr(t, 'vig', 0):
                        t.st['Exposed'] = 1
                    elif m['maybe_cut'] == 'exposed' or d >= 6:
                        t.st['Exposed'] = 1
                    else:
                        take(t, d)
                if m.get('wave_once') and 'wave' not in a.used and any(e.alive() and e is not t for e in enemies):
                    a.used.add('wave')  # once a fight, a Wave at full damage
                    for e in enemies:
                        if e.alive() and e is not t and roll(scale) >= e.Def:
                            take(e, max(1, d + max(0, armor_t - pen) - getattr(e, 'Armor', 0)))
                if m.get('frenzy') == 2 and t.mob is None and not was_bl and t.alive() and t.HP <= t.maxHP // 2:
                    a.blooded = getattr(a, 'blooded', set()) | {id(t)}  # Frenzy also counts foes you've left bloodied
                hg = m.get('hunger') if a.side == 'pc' else None
                if hg:
                    if hg.get('vig'):  # Red Mouth
                        a.vig = max(getattr(a, 'vig', 0), min(a.maxHP // 4, getattr(a, 'vig', 0) + (d // 2 if hg['vig'] is True or hg['vig'] == 1 else hg['vig'])))
                    if hg.get('taste') and (('taste', id(t)) not in a.used or crit and hg.get('long')):
                        a.used.add(('taste', id(t)))
                        drinks_in(a, hg['taste'], hg)
                    if deep:
                        t.HP -= hg['deep']
                        drinks_in(a, hg['deep'], hg)
                    if getattr(a, 'owed', 0):  # Thirsting Steel: paid once the Strike has hit
                        up, a.HP, a.owed = a.HP > a.maxHP // 2, a.HP - a.owed, 0
                        if up and a.HP <= a.maxHP // 2:
                            bargain(a)
                    if getattr(a, 'feast', False) == 'old':
                        a.HP = min(a.maxHP, a.HP + d)
                    if t.mob is None and not was_bl and t.alive() and t.HP <= t.maxHP // 2:
                        if hg.get('bleed'):
                            t.bleeding = True  # Choke on It
                        if hg.get('hells'):
                            t.howled = True  # Hundred Hells
                        if hg.get('killer'):
                            a.quiet = 'still'  # Killer's Appetite
                if m.get('vigor_drink'):
                    a.HP = min(a.maxHP, a.HP + d // 4)  # vigor is capped at a quarter of HP
                if m.get('choke') and t.mob is None and not was_bl and t.alive() and t.HP <= t.maxHP // 2 and not (STATUS == 'once' and ('choke', id(t)) in a.used):
                    a.used.add(('choke', id(t)))
                    t.st['Dazed'] = 1  # Choke on It
                if hw and hw.get('feed') and a.beast and (was_bl or t.mob is not None):
                    mend(a, a.T)  # Feed
                if hw and hw.get('claw') and is_savage(a):  # the Beast keystone, tidied: savage claws catch another foe
                    near = [e for e in at_close(enemies) if e is not t]
                    if near:
                        STAT['claw'] += 1
                        take(near[0], a.T)
                        a.drops += not near[0].alive()
                for e in door(a, enemies, scale, hw) if hw else ():
                    if e is not t and roll(scale) >= e.Def:
                        take(e, max(1, gross - getattr(e, 'Armor', 0)))
                        a.drops += not e.alive()
                if hw and ROUND[0] >= HALO_ROUND:
                    a.used.add('door')
                if m.get('poison') and t.alive() and t.mob is None and lotus != 'spend':
                    t.st['Poisoned'] = m['poison']
                    t.st['purge'] = 2 if m.get('two_venoms') else 1
                    if m.get('clan'):
                        t.venom = t.st.pop('purge')
                        if clan_of(a)['name'] == 'Viper' and clan_of(a)['step'] >= 3:
                            t.venom = 2  # nobody can purge it
                        if clan_of(a).get('coat') and ('coat' not in a.used or clan_of(a)['own'] == 'Viper'):
                            a.used.add('coat')  # Coated Edge, the first time
                            t.F = max(0, t.F - 2)
                if a.side == 'foe' and clan_of(t).get('name') == 'Toad' and clan_of(t)['step'] >= 2 and a.mob is None and not shoots(a) and getattr(t, 'spat', 0) != ROUND[0]:
                    t.spat = ROUND[0]
                    if clan_of(t).get('spines'):  # Knives of Bone, a Toad's
                        take(a, max(0, t.T - getattr(a, 'Armor', 0)))
                    a.st['Poisoned'], a.venom = tm.get('poison', 1), 2 if tm.get('two_venoms') else 1
                if m.get('hit_flame'):
                    a.F_next = m['hit_flame']
                if before and not t.alive():
                    a.drops += 1
                    skull(a, t, enemies, f0)
                    for p in allies if a.side == 'pc' else ():
                        if (p.m.get('song') or {}).get('win') == 'mile' and p.alive() and getattr(p, 'won', 0) != ROUND[0] and (p is a or a in at_close([q for q in allies if q is not p])):
                            p.won = ROUND[0]  # Song of Winning, for a Mile
                            p.miles = min(p.m['road'].get('cap', 5), p.miles + 1)
                    if a.side == 'pc' and any(p.alive() and won_song(p) for p in allies):
                        for p in allies:  # Song of Winning
                            p.F = min(10, p.F + 1) if p.alive() and p is not a else p.F
                    a.F_next = m.get('drop_flame', 0) + (getattr(a, 'F_next', 0) if hands else 0)
                    if m.get('kill_heal'):  # Drinking Edge: the dying foe's soul flame
                        if m.get('soul_draw') and 'soul' not in a.used and a.HP <= a.maxHP // 2:
                            a.used.add('soul')  # Soul Draw: once a fight, all your HP
                            a.HP = a.maxHP
                        a.HP = min(a.maxHP, a.HP + m['kill_heal'])
                    if hw and a.beast and hw['edge']:
                        mend(a, a.T * hw.get('meal', 1))
                        a.F_next += hw.get('meal_flame', 0)
                    biter = getattr(t, 'bitten', None)
                    if biter and biter.alive() and biter.m['howl'].get('pack'):
                        biter.pack = min(2, getattr(biter, 'pack', 0) + 1)  # The Pack, Litter
                        if biter.beast:
                            mend(biter, biter.T)
                    if m.get('hunger') and m['hunger'].get('meal'):
                        well_fed(a, m['hunger'])
                    elif m.get('hunger'):
                        a.hungry = min(a.hungry, m['hunger']['floor'])
                    for q in allies if a.side == 'pc' else ():
                        hq = q.m.get('hunger') or {}
                        if q is not a and q.alive() and hq.get('ally') and random.random() < hq['ally']:
                            well_fed(q, hq)  # Fading Flame: an ally's kill feeds it too
                if br and t.mob is None:
                    k = getattr(t, 'Armor', 0) if blow2 else min(br.get('sunder', 0), getattr(t, 'Armor', 0))
                    if k:
                        t.Armor -= k
                        t.stripped = True
                if br and before and not t.alive():
                    if br.get('kill') != 'last' or a.air == 0:  # 'last': a kill helps only someone with none left
                        a.air = min(br['n'], a.air + 1)
                    if blow2 and br.get('thirty'):
                        a.air = min(br['n'], a.air + 1)
                if br and br.get('sight') and not t.alive() and 'sight' not in a.used and ROUND[0] >= HALO_ROUND:
                    left, u2 = br['sight'], t
                    pool = [e for e in at_close(enemies) if e.alive() and (e.mob is not None or f0 >= e.guard)]
                    if pool:
                        a.used.add('sight')
                    while pool and left and a.air > 0:
                        e = pool.pop(0)
                        left -= 1
                        a.air -= 1
                        if roll(max(-3, min(3, a.T - e.T)) + sim.attack_bonus(a)) + aim + getattr(a, 'strike_hit', 0) < e.Def:
                            break
                        take(e, max(1, sim.flame(f0) + a.Edge + sim.dmg_bonus(a) + br['dmg'] - (0 if br.get('pierce') else max(0, getattr(e, 'Armor', 0) - pen))))
                        e.press = 0
                        if e.alive():
                            break
                        a.drops += 1
                        a.air = min(br['n'], a.air + 1)
                t.press = 0
                a.F = 0 + getattr(a, 'F_next', 0)
                a.F_next = 0
                if hg and hg.get('keep_h') and hg.get('sated') and not t.alive() and getattr(a, 'sated', 0) != ROUND[0]:
                    a.hungry = max(a.hungry, h_then)
                if loosed and hg.get('bite') and t.alive():
                    bitten(a, a, hg)
                if hg and hg.get('sated') and not t.alive() and getattr(a, 'sated', 0) != ROUND[0] and any(e.alive() for e in enemies):
                    a.sated = ROUND[0]  # Never Sated: an extra action
                    acts += 1
                    onward = True
            else:
                if eye:
                    gaze(a, t if eye.get('both') else None)
                clock = m.get('clock') and getattr(a, 'stopped', False) and 'clock' not in a.used
                if clock:
                    a.used.add('clock')  # The Clock Forgets
                elif getattr(a, 'stopped', False) and m.get('hold') or getattr(a, 'winged', 0):
                    break_focus(a, True)  # Stop Time, Wings on the Breath: a miss breaks your focus
                if m.get('miss_dmg') and not clashed and t.alive():
                    wrist = a.Edge + sim.dmg_bonus(a) if m['miss_dmg'] == 'bonus' else (a.T + 1) // 2 if m['miss_dmg'] == 'half' else a.T
                    take(t, max(0, wrist - max(0, armor_t - m.get('pen', 0))))  # Loose Wrists
                if clashed and m.get('mountain') and t.alive():
                    take(t, max(0, a.Edge + sim.dmg_bonus(a) - max(0, armor_t - m.get('pen', 0))))  # Split the Mountain
                if clashed:
                    a.F = 0
                elif clock:
                    pass
                elif says and m.get('keep') and 'name' not in a.used:
                    a.used.add('name')  # It Knows Your Name: once a fight, a miss costs no Flame
                elif says and m.get('steady') == 'half':
                    a.F = (a.F + 1) // 2
                else:
                    a.F = 0 if m.get('allin') or says and m.get('steady') != 'one' else max(0, a.F - 1)
                if loosed:
                    a.hungry = 0
                    if m['hunger'].get('bite'):
                        bitten(a, a, m['hunger'])
                if hands:
                    swell(a, -99)
                    if a.bet and hasattr(a, 'st'):
                        a.st['Exposed'] = 2  # until your next turn is over
                if hw and not clashed:
                    lash(a, allies, enemies, t)
            if rd and rd.get('hooves') and rd['nature'] == 'machine' and a.speed >= 2 and r >= t.Def:
                for e in [e for e in at_close(enemies) if e is not t][:1]:
                    take(e, max(0, a.speed + rd.get('plough', 2) - max(0, getattr(e, 'Armor', 0))))  # it ploughs into the next one
            if rd and (r >= t.Def or not rd.get('brakes')):
                a.speed = rd.get('wheel', 0)  # spent, and Wheel Around rides on
            if sn and a.falling:
                hit = r >= t.Def
                a.drift = a.drift // 2 if sn['keep'] and not hit else 0
                a.falling = a.leapt = False
                if not hit and sn.get('weightless'):
                    pass
                if hit and sn['again'] and getattr(a, 'lit', 0) < sn['again']:  # Light Again: so many times a fight
                    a.lit = getattr(a, 'lit', 0) + 1
                    weigh(a, False)
            a.F = min(10, a.F + back)
            if m.get('palm') and m['palm']['n'] and not great:
                flurry(a, t, enemies, r >= t.Def)
            struck = True
            if getattr(a, 'restrained', 0):  # Restraint: no Press this turn, and the action goes on Guard Up
                a.restrained, pressed, a.up = 0, True, True
                a.Def += 2
                acts -= 1
            a.first_done = True
            if onward:
                onward = False
                t = min([e for e in enemies if e.alive()], key=lambda e: (e.mob is None, e.guard if e.mob is None else 0))
                scale, armor_t = max(-3, min(3, a.T - t.T)), getattr(t, 'Armor', 0)
                struck = not m['hunger'].get('again')
                if m['hunger']['sated'] == 'free':
                    struck = False
                    acts = max(acts, 1)
                    a.F = min(10, f0) if m['hunger'].get('whole') else (min(10, f0) + 1) // 2
                    feed_free = True
                    pressed = True
                if struck and pressed:
                    a.F = min(10, a.F + 1)  # Gather
            if a.side == 'pc':
                clan_struck(a, t, enemies, r >= tdef)
            if not a.alive():
                break
            if a.side == 'pc':
                if m.get('stone') and a.stone:
                    in_stone(a, False)
                    a.stored = 0
                if getattr(a, 'splitting', False):
                    a.splitting = False
                    acts -= 1
            if m.get('circle_turn') or m.get('gem') or hands:
                a.F = min(10, a.F + kept)
            if m.get('safe'):  # Single Point: hit or miss, ignoring Armor
                a.F = min(10, a.F + kept)
                hurt, slow_ = self_cost(a, m, f0), a.slowing
                acts -= slow_  # it took the other action too
                a.slowing = False
                if hurt:
                    a.HP -= hurt
                    if not a.alive():
                        break
                elif f0 > safe_now(a, m) and m.get('channel') and 'channel' not in a.used and not slow_:
                    a.spent_breath = m['channel'] == 'pay'
                    a.used.add('channel')  # Hidden Channel: once a fight, it doesn't hurt
        elif not pressed:
            ct = m.get('circle_turn') or {}
            if ct.get('lure') and t.mob is None and (ct['lure'] == 'always' or ('lure', id(t)) not in a.used):
                a.used.add(('lure', id(t)))  # False Opening, as proposed: the Press looks like an opening
                t.baited, t.bait_r = a, ROUND[0]
            # The Circle: a boon on your first attack each round (the Press) against a foe who attacked you.
            if m.get('two_press'):  # Two Kicks: the first of the pair (the second is the Press below)
                light = m['two_press'] == 'light'  # one of the pair gives 1 Flame at most
                r = roll(scale + sim.attack_bonus(a)) + getattr(a, 'press_hit', 0) + m['kick'] + a.contempt
                if sim.AUTO:
                    r = 14
                if sim.AUTO or r >= t.Def:
                    a.F += (m['pride'].get('second', 1) if light and m.get('pride') else 1 if light else 2 + (r >= 15)) + (1 if a.path == 'Edge' and r >= 15 and not light else 0)
                    press_hits += 1
                    if m.get('pride'):
                        swell(a, m['pride'].get('second_c', 1))
                    if r >= 15:
                        t.F = max(0, t.F - 1)
                        if m.get('press_daze') and t.mob is None:
                            t.st['Dazed'] = 1  # Kick the Head Off
                    if sim.AUTO and KICK_DAZE and m.get('press_daze') and t.mob is None and (KICK_DAZE == 'always' or id(t) not in a.used):
                        a.used.add(id(t))  # Kick the Head Off without a 15+: the pair Dazes, always or the first time on each foe
                        t.st['Dazed'] = 1
                    if t.mob is None:
                        t.press += 1
                    elif r >= 15 or sim.AUTO:
                        t.mob -= sim.bodies(t) if sim.AUTO else 1
                else:
                    a.F += not light
                if not t.alive():
                    acts -= 1
                    pressed = True
                    continue
            net = scale - (getattr(t, 'm', None) or {}).get('press_curse', 0) + sim.attack_bonus(a) + (1 if m.get('circle') else 0) + (1 if m.get('high1') else 0) + (1 if a.side == 'pc' and a.shown and soul_of(a).get('dive') else 0) + m.get('press_boon', 0)
            r = roll(net) + getattr(a, 'press_hit', 0) + aim + m.get('kick', 0) + getattr(a, 'contempt', 0) + m.get('press_aim', 0) + (1 if a.side == 'pc' and a.walked and not pressed and (m.get('song') or {}).get('beat') == 'walk' else 0) + (hw['eyes'] if hw and hw.get('eyes') and a.hide else 0)
            tm = getattr(t, 'm', None) or {}
            if sim.AUTO:
                r = 14
            if sim.AUTO or r >= t.Def + (2 if tm.get('zero_def') and t.F == 0 else 0) + lesson_def(t, a):
                if getattr(a, 'deathly', -9) < ROUND[0] - 1 or a.side == 'pc':  # Fill Him with Death: no Flame from Presses
                    a.F += (sim.pressed_for(net, a.path == 'Edge', sim.hurt_half(t), scale) if sim.AUTO else 2) + m.get('press_flame', 0)
                press_hits += 1
                if prey is t and m['hunt'].get('pin') == 'press' and not getattr(t, 'pinned', None):
                    cost, harm = m['hunt'].get('pin_cost', 1), m['hunt'].get('harm')
                    if a.F >= cost and (a.F - cost >= t.guard or a.F < t.guard and m['hunt'].get('eager')) and not (m['hunt'].get('wise') and t.HP > t.maxHP // 2) and (harm and t.HP <= t.maxHP // 2 or len([p for p in allies if p.alive()]) > 1):
                        a.F -= cost  # Close and Pin on a Press
                        t.pinned, a.held_it = 'peace' if harm == 'old' or harm and t.HP <= t.maxHP // 2 else 'held', True
                        STAT['pin'] += 1
                if m.get('line'):  # The Line: a stack for each Press on one foe
                    a.line = (t, (a.line[1] if a.line[0] is t else 0) + (m['line'] if a.F > t.F else 1))
                if sn and sn.get('mockp') and t.mob is None:
                    t.hates = a  # Mock and Bound, as a Press
                if m.get('pride'):
                    swell(a, 1 + (m['pride'].get('toes', 0) if 'toes' not in a.used else 0))  # Light Toes
                    a.used.add('toes')
                    if m['pride'].get('look') and t.mob is None:
                        t.hates = a  # Not Even Looking
                if r >= 15:
                    a.F += 1 + m.get('press15_flame', 0)
                    t.F = max(0, t.F - 1)
                if m.get('press_daze') and r >= 15 and t.mob is None:
                    t.st['Dazed'] = 1
                if m.get('both_drain') and press_hits > 1:
                    t.F = max(0, t.F - 1)  # Both Feet
                if m.get('drain'):
                    t.F = max(0, t.F - m['drain'])
                if a.path == 'Edge' and r >= 15:
                    a.F += 1
                if vt:
                    if vt.get('foot') and t.mob is None and getattr(t, 'vert', 0) >= 2:
                        t.vprone = True  # Lost Their Footing
                    dizzy(a, t, vt.get('press', 0))
                    if vt.get('elbow'):
                        t.howled = True  # Elbow, Barrel, Knee
                if t.mob is None:
                    t.press += (a.T if m.get('blows') else 1) + m.get('whip', 0)  # Ten Thousand Blows: your Tier
                    if m.get('bones') and ('bones', id(t)) not in a.used:
                        a.used.add(('bones', id(t)))
                        t.st['Weakened'] = 1  # Bones of Both Arms: once a fight for each foe
                elif r >= 15 or sim.AUTO:
                    t.mob -= sim.bodies(t) if sim.AUTO else 1
                sim.path_flame(t, 'press')
                metal = answer(a, t, enemies) or metal
            else:
                a.F += 1 + m.get('press_miss_flame', 0)
                if hw:
                    lash(a, allies, enemies, t)
                if eye:
                    gaze(a, t if eye.get('both') else None)
                if tm.get('pride'):
                    swell(t, tm['pride']['miss'])
                if tm.get('snow'):
                    drifted(t)
            a.F = min(10, a.F)
            pressed = True
            if a.side == 'pc' and a.stone and (m.get('gem') or {}).get('shoulder'):
                x = m['gem'].get('sd') or a.Armor - (getattr(t, 'Armor', 0) or 0)
                if m['gem'].get('sm') == 'half': x = (x + 1) // 2
                if m['gem'].get('sm') == 'first' and ('ss', id(t)) in a.used: x = 0
                if m['gem'].get('sm') == 'flame':
                    x = x if a.F >= t.guard + 1 or a.F < t.guard - 2 else 0
                    a.F -= x > 0 and a.F > 0
                a.used.add(('ss', id(t)))
                if x > 0:
                    take(t, x)
                    a.drops += not t.alive()
        else:
            break
        acts -= 1
    a.F = min(10, a.F + bank)
    if acts > 0 and m.get('road') and a.alive():  # no Strike this turn: sing, or rest
        if sg and sg['chorus'] and a.miles >= sg['chorus'] and mates and not getattr(a, 'given', False):
            q = max(mates, key=lambda p: p.F + p.Edge)
            f = [e for e in enemies if e.alive()]
            if f and q.F >= min(e.guard for e in f):
                a.miles -= sg['chorus']
                q.given = True
                bonus_strike(q, f)
                q.given = False
                acts -= 1
        fresh = [p for p in mates if getattr(p, 'sung', 0) != ROUND[0]]
        if acts > 0 and sg and a.miles >= sg.get('cost', 1) and (fresh or sg.get('own_def')) and not (m['road'].get('wind') and not fresh and a.miles >= 2 and a.HP <= a.maxHP * 3 // 4):
            a.miles -= sg.get('cost', 1)  # Marching Song, with Hymn for the Road
            for p in fresh:
                p.sung = ROUND[0]
                p.F = min(10, p.F + sg.get('flame', 1))
                p.hymn = (sg.get('soft', 0), ROUND[0])
                p.song_def = getattr(p, 'song_def', 0) + sg['hymn']
            a.F = min(10, a.F + sg['own'])
            a.song_def += sg.get('own_def', 0)
            a.hymn = (sg.get('own_soft', 0), ROUND[0])
        elif acts > 0 and m['road'].get('wind') and a.miles >= m['road']['wind'] and a.HP + getattr(a, 'vig', 0) <= a.maxHP * 3 // 4:
            a.miles -= m['road']['wind']  # Second Wind
            a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + 2 * a.T)
    if a.side == 'pc' and a.alive():
        if fu and acts > 0 and not struck and a.meals and a.fuel <= 3:
            eat(a, fu)
            acts -= 1
        if m.get('twin') and acts > 0 and struck and a.twin and a.twin[0].alive() and not a.ten_now:
            take(a.twin[0], (a.twin[1] + 1) // 2)  # Two-Point Blow: another action, and half of it again
            acts -= 1
        if acts > 0 and (not struck or third):
            acts = leftover(a, m, allies, enemies, acts)
        if m.get('calm') and not struck:
            a.F = min(10, a.F + m['calm'])  # Restraint
        if m.get('still_water') and not struck and press_hits == 0 and 'sw' not in a.used and not pressed:
            if m['still_water'] == 'clear':
                a.clear = 1
            else:
                a.used.add('sw')
                a.F = min(10, a.F + m['still_water'])
        if m.get('nights') and a.nights < m['nights']:
            a.nights += 1  # Three Nights of Typhoon
            a.Armor = min(sim.ARMOR_CAP, a.Armor + 1)
        if m.get('hunt') and prey is not None and prey.alive():
            if m['hunt'].get('near') == 'never':  # no Store the Breath (chains.py)
                pass
            elif m['hunt'].get('near'):  # 2 on a turn you closed in or held it
                breathe(a, 2 if getattr(a, 'closed', False) or getattr(a, 'held_it', False) or random.random() < DRIFTS[0] else 1)
            else:
                breathe(a, 1 if struck else 2)  # Store the Breath
        a.closed = a.held_it = False
        if m.get('stone'):
            if a.stone:
                a.stored = min((a.T + 1) // 2 if m['stone']['stored'] == 'half' else a.T, a.stored + 1) if m['stone']['stored'] else 0
            elif m['stone']['again']:
                in_stone(a, True)  # Shard Rain
        if getattr(a, 'dying', False):
            a.HP, a.dying = 0, False  # the Life Cut is over
            return
    if a.side == 'pc' and a.alive():
        a.swung = struck
        if a.later and getattr(a, 'put_off', 0) != ROUND[0]:
            a.HP -= a.later
            if m['eye'].get('loathe'):
                a.sore = a.later * int(m['eye']['loathe'])
            a.later = 0
        a.dropped_last = a.drops > getattr(a, 'drops_then', 0)
        a.drops_then = a.drops
        if m.get('hesitate') and not struck and at_close(enemies):
            a.F = max(0, a.F - 1)  # Law of Shape: hesitation is defeat
    if a.side == 'pc' and getattr(a, 'open', False) and a.alive() and any(e.alive() for e in enemies):
        burn_ = int(a.maxHP * burning.get('burn', 0.25))
        if a.HP > burn_:
            a.HP -= burn_
        else:  # Palm of the Almighty: everything that's left, at every foe within Short
            for e in at_close(enemies):
                take(e, a.F + burning.get('halo', 8))
            a.HP, a.F, a.open = 1, 0, False
    if a.side == 'pc' and a.alive() and (m.get('soul') or a.shown):
        soul_end(a, allies, enemies, struck)
        if not m.get('soul') and a.shown:
            show(a, a.shown - 1)
    for _ in range(getattr(a, 'pack', 0)):  # each beast the Pack raised makes a Press, and the Flame is yours
        if (a.m.get('howl') or {}).get('pack_dmg'):
            near = [e for e in enemies if e.alive()]
            if near:  # The Pack, tidied: it claws a foe
                e = min(near, key=lambda q: q.HP)
                take(e, max(1, a.T - getattr(e, 'Armor', 0)) if a.m['howl']['pack_dmg'] == 'armor' else int(a.T * a.m['howl']['pack_dmg'] + .5))
        elif tgts and t.alive() and (sim.AUTO or roll(0) >= t.Def):
            a.F = min(10, a.F + 2)
    if rd and a.alive():
        up = [p for p in allies if p is not a and p.alive()]
        f = [e for e in enemies if e.alive()]
        if acts > 0 and rd.get('swing') and a.F >= 2 and up and f and not struck:
            q = max(up, key=lambda p: p.F + p.Edge)  # Swing from the Saddle
            if q.F >= min(e.guard for e in f):
                a.F -= 2
                acts -= 1
                q.Edge += a.speed
                bonus_strike(q, f)
                q.Edge -= a.speed
                a.speed = 0
        if acts > 0 and rd.get('patch') and a.F >= 1 and a.mount <= a.mount_max - rd['patch']:
            a.F -= 1
            a.mount += rd['patch']
        bite = rd.get('bite', 'dry')  # dry: a turn with no damage; miss: a Strike that missed; strict: not even a Press
        if rd['nature'] == 'beast' and f and f[0].alive() and sum(e.HP for e in enemies) >= ride_hp and (bite == 'dry' or struck and (bite == 'miss' or getattr(a, 'tilted', 0) == ROUND[0])):
            big = t if t.alive() else f[0]
            take(big, max(0, (2 if a.T >= 4 else 1) - getattr(big, 'Armor', 0)))  # it bites when you hit nobody
    if hasattr(a, 'st'):
        tick(a)
    if after is not None and a.alive():
        change_form(a, after)


def dizzy(a, t, n=1):
    """Give a foe n Vertigo. Juggler's Hands: the first time it reaches 3, you have its weapon."""
    if getattr(t, 'vert_r', 0) < ROUND[0] - 1:
        t.vert = 0  # a whole round without a gunfighter on it
    t.vert, t.vert_r = min(3, getattr(t, 'vert', 0) + n), ROUND[0]
    if t.vert == 3 and a.m['vert'].get('steal') and t.mob is None and ('steal', id(t)) not in a.used:
        a.used.add(('steal', id(t)))
        t.robbed = random.random() < ARMED


ARMED = 0.5  # how many foes fight with a weapon you could take (56 of the compendium's 113)


def circled(a, t, enemies):
    """Vertigo Bullet: the free move goes on circling, so the turn's first attack gives 1 Vertigo."""
    v, first = a.m['vert'], id(t) not in getattr(a, 'spun', set())
    a.spun = getattr(a, 'spun', set()) | {id(t)}
    for e in [t] + ([e for e in at_close([e for e in enemies if e.alive()]) if e is not t] if v.get('room') else []):
        dizzy(a, e, 1 + (1 if e is t and v.get('room') and v.get('first', True) and first else 0) + (v.get('fall', 0) if e is t else 0))


def won_song(p):
    """Song of Winning: once a fight (win='drop' is the old text, every drop)."""
    win = p.m.get('song', {}).get('win')
    if win == 'once' and 'win' not in p.used:
        p.used.add('win')
        return True
    return win == 'drop'


def bonus_strike(q, foes):
    """Chorus: an ally spends the action it was given on a plain Strike."""
    t = min((e for e in foes if q.F >= e.guard), key=lambda e: (e.mob is None, e.HP))
    r = roll(max(-3, min(3, q.T - t.T))) + getattr(q, 'strike_hit', 0) + 1
    if r >= t.Def:
        take(t, max(1, sim.flame(q.F) + q.Edge + (q.T if r >= 20 else 0) - getattr(t, 'Armor', 0)))
        t.press = 0
        q.F = 0
    else:
        q.F = max(0, q.F - 1)


STYLE_ST = ('Weakened', 'Immobile', 'Dazed', 'Sealed', 'Pacified')


def doctor_turn(a, allies, enemies, cfg):
    """Medicine Palm: each turn the Press either mends allies or touches a foe, and
    the Strike slot is a gambit until a Strike would do more. A Legend can't be
    put to sleep, so doctors fight it like anyone else. Only this style's
    statuses count for Three Points, and each doctor counts their own."""
    m = a.m
    a.F = min(10, a.F + cfg['fpt'](a.T))
    acts = 2
    if has(a, 'Poisoned'):
        a.HP -= a.st.pop('Poisoned')
        acts -= 1
        if not a.alive():
            return
    acts = 0 if has(a, 'Stunned') else min(acts, 1) if has(a, 'Dazed') else acts
    half = m['doctor'] == 'fallen'

    def heal(p, n):
        n = max(1, n // 2) if half else n
        if getattr(a, 'mercy', False):  # Mercy: your Tier more, once
            a.mercy = False
            n += a.T
        p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + n)
        if getattr(p, 'beast', False):
            mended(p)
            if p.m['howl'].get('name'):  # A Name to Answer To
                p.hide = min(hide_max(p), p.hide + p.m['howl']['name'])
                if LESS_FLAME[0]:
                    a.lucky = 1
                else:
                    a.F = min(10, a.F + 1)

    def done():
        for t, s in old_holds:
            if (t, s) not in a.holds and t.st.get(s, 0) > 50 and t.by.get(s) is a:
                del t.st[s]
        tick(a)

    def mine(t):
        return [s for s in STYLE_ST if has(t, s) and getattr(t, 'by', {}).get(s) is a]

    old_holds, a.holds = getattr(a, 'holds', []), []

    def put(t, s, turns=1):
        if m.get('ache'):  # Long Ache: until the end of your next turn
            turns = 99
            a.holds.append((t, s))
        t.st[s] = max(t.st.get(s, 0), turns)
        t.by = getattr(t, 'by', {})
        t.by[s] = a

    def spared(t):
        a.drops += 1
        if not half:
            a.mercy = True

    def asleep(t):
        """Out of the fight; a Legend or a foe of a higher Tier is Stunned, once a fight."""
        if t.name == 'legend' or t.T > a.T:
            if not getattr(t, 'slept', False):
                t.slept = True
                t.st['Stunned'] = 1
            return
        t.HP = 0
        spared(t)
        if m.get('catch'):
            hurt = [p for p in allies if p.alive() and p is not a]
            if hurt:
                p = min(hurt, key=lambda q: q.HP / q.maxHP)
                p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + a.T)

    def points(t):
        if m.get('points') and t.mob is None and t.alive() and len(mine(t)) >= 3:
            asleep(t)

    foes = [e for e in enemies if e.alive()]
    if not foes or acts <= 0:
        done()
        return
    # stay on the foe you've begun to work on, else the usual pick
    if m.get('points'):  # and leave another doctor's patient alone
        others = lambda e: any(d is not a and has(e, s) for s, d in getattr(e, 'by', {}).items())
        t = min(foes, key=lambda e: (e.mob is not None, others(e), -len(mine(e)), e.name == 'legend', -e.HP))
    else:
        t = min(foes, key=lambda e: (e.mob is None, -len(mine(e)), e.guard if e.mob is None else 0))
    scale = max(-3, min(3, a.T - t.T)) + (1 if has(t, 'Stunned') else 0)
    touched = False

    # the Press: mend, or touch
    need = [p for p in allies if p.alive() and p is not a and p.HP + getattr(p, 'vig', 0) + getattr(p, 'hide', 0) <= p.maxHP * 3 // 4 and getattr(p, 'vig', 0) < p.maxHP // 4]
    need.sort(key=lambda p: p.HP / p.maxHP)
    if m.get('points') and mine(t):
        need = [p for p in need if p.HP <= p.maxHP // 2]  # finish what you began unless someone is badly hurt
    if need and not m.get('forbidden'):
        heal(need[0], a.T + 1)
        if m.get('two') and len(need) > 1:
            need[1].vig = min(need[1].maxHP // 4, getattr(need[1], 'vig', 0) + max(1, (a.T + 1) // 2))
        if m.get('keep_flame'):
            a.F = min(10, a.F + 1)
    else:
        r = 14 if sim.AUTO else roll(scale) + getattr(a, 'press_hit', 0)
        if sim.AUTO or r >= t.Def:
            touched = True
            if m.get('points') and t.mob is None and t.name != 'legend' and a.F >= 2:
                if STATUS == 'once':
                    put(t, 'Immobile' if ('pain', id(t)) in a.used else 'Dazed')  # Lock the Knee, no Flame; Point of Pain the first time
                    a.used.add(('pain', id(t)))
                else:
                    put(t, 'Immobile')
                    if ('pain', id(t)) not in a.used:
                        a.used.add(('pain', id(t)))
                        put(t, 'Dazed')
            else:
                a.F += (sim.pressed_for(scale, a.path == 'Edge', sim.hurt_half(t), scale) if sim.AUTO else 2) + (r >= 15)
            if r >= 15:
                t.F = max(0, t.F - 1)
            if t.mob is None:
                t.press += 1
            elif r >= 15 or sim.AUTO:
                t.mob -= sim.bodies(t) if sim.AUTO else 1
        else:
            a.F += 1
        a.F = min(10, a.F)
        points(t)
    acts -= 1

    # the Strike slot
    if acts > 0 and t.alive():
        less = 1 if m.get('cheap') and touched else 0
        bl = t.mob is None and t.HP <= t.maxHP // 2
        pick = None
        if t.mob is None:
            if m.get('forbidden'):
                free = 'free' not in a.used  # No Going Back
                price = lambda n: 0 if free else max(1, n - less - (1 if m.get('cheaper') else 0))
                if m.get('stop') and id(t) not in a.used and a.F >= price(4):
                    pick = ('stop', price(4))
                elif not has(t, 'Weakened') and a.F >= price(3) and t.turns > 1 and t.HP > t.maxHP // 3:
                    pick = ('cripple', price(3))
                elif a.F < t.guard and a.F >= price(2):
                    pick = ('blood', price(2))
            else:
                price = lambda n: max(1, n - less)
                if m.get('still') and bl and a.F >= price(4) and not (t.name == 'legend' and getattr(t, 'slept', False)):
                    pick = ('still', price(4))
                elif m.get('points') and t.name != 'legend' or a.F < t.guard:
                    for s, c in (('Weakened', 2), ('Sealed', 3), ('Pacified', 2)):
                        if (s == 'Weakened' or m.get('points') and (s != 'Pacified' or m.get('still'))) and not has(t, s) and a.F >= price(c):
                            pick = (s, price(c))
                            break
        if pick:
            r = roll(scale) + (1 if m.get('sure') else 0)
            a.F -= pick[1]
            if m.get('forbidden'):
                a.used.add('free')
            if r < t.Def:
                a.F = max(0, a.F - 1)
            elif pick[0] == 'stop':
                a.used.add(id(t))
                if bl and t.T <= a.T and t.name != 'legend':
                    t.HP = 0
                else:
                    take(t, 3 * a.T)
                    t.st['Stunned'] = 1
            elif pick[0] == 'cripple':
                put(t, 'Weakened', 99)
            elif pick[0] == 'blood':
                take(t, a.T + 2)
                t.st['Vulnerable'] = 1
            elif pick[0] == 'still':
                asleep(t)
            else:
                put(t, pick[0])
                points(t)
        elif a.F >= t.guard and a.F >= 1:
            r = roll(scale) + getattr(a, 'strike_hit', 0)
            if r >= t.Def:
                d = sim.flame(a.F) + a.Edge + (a.T if r >= 20 else 0) + (2 if has(t, 'Vulnerable') else 0)
                d = d // 2 if has(a, 'Weakened') else d
                take(t, max(1, d - max(0, getattr(t, 'Armor', 0) - m.get('pen', 0))))
                t.press = 0
                a.F = 0
                if not t.alive():
                    spared(t)
            else:
                a.F = max(0, a.F - 1)
    done()


def stoke(a, fu):
    """Demon Flips the Cart, the start of the turn."""
    if fu.get('plate') and (a.fuel > 0) != ('plate' in a.used):  # Shoulder It: Armor while there's Fuel
        a.used ^= {'plate'}
        a.Armor += 1 if a.fuel else -1
    if fu.get('belly') and not a.fuel and not LESS_FLAME[0]:
        a.F = min(10, a.F + 1)  # Fire in the Belly


def eat(a, fu):
    a.meals -= 1
    a.fuel = min(6, a.fuel + fu.get('meal', 3))


def burn_fuel(a, enemies):
    """The end of the turn: the fire takes its Fuel, or else it takes twice your Tier in HP."""
    fu = getattr(a, 'm', {}).get('furnace')
    if not fu or not a.alive():
        return
    if a.fuel >= APPETITE[0]:
        a.fuel -= APPETITE[0]
        return
    a.fuel = 0
    a.HP -= FIRE_EATS[0] * a.T - (2 if fu.get('thin') else 0)  # Empty Belly: 2 less
    if not a.alive() or fu.get('out'):
        for e in at_close(enemies):  # Let It Out, or it was the end of you
            take(e, max(1, a.T * (1 if a.alive() else 2) - getattr(e, 'Armor', 0)))


FIRE_EATS = [2]  # HP for each Tier
APPETITE = [1]   # Fuel a turn


def blood_price(a, t, h, need, armor_t, m):
    """Blood Price: Flame bought with HP, if it finishes the foe or is cheap."""
    if getattr(a, 'paid', 0) == ROUND[0] or t.mob is not None:
        return 0
    n, hp, cheap, lacks = 0, a.HP, 0, 0
    lacks = max(0, need - a.F)
    kill = max(0, round((t.HP + getattr(t, 'vig', 0) + max(0, armor_t - m.get('pen', 0)) - a.Edge - a.hungry - 1.17 * a.F) / 1.17) + 1)
    while a.F + n < 10:
        c = 1 if h.get('cheap') and hp > a.maxHP // 2 else 2
        want = n < lacks or (n < kill <= PRICE[0]) or (c == 1 and n < PRICE[1])
        if not want or hp - c <= a.maxHP // 4:
            break
        hp -= c
        n += 1
    if n < lacks:
        return 0
    if n:
        a.paid = ROUND[0]
        up = a.HP > a.maxHP // 2
        a.HP = hp
        if up and hp <= a.maxHP // 2:
            bargain(a)
    return n


PRICE = [4, 3]  # the most Flame bought to finish a foe, and when it's cheap


def bitten(a, who, h):
    """The weapon drinks from who: you, or an ally. Vigor and Armor don't stop it."""
    up = who.HP > who.maxHP // 2
    who.HP -= h['drink']
    DRUNK[0] += h['drink']
    if up and who.HP <= who.maxHP // 2:
        bargain(who)
    a.thirst = h.get('thirst', 0)  # Thirsting Steel: your next Strike
    if who is not a:
        who.lucky = getattr(who, 'lucky', 0) + int(bool(h.get('borrowed')))  # Borrowed Blood


DRUNK = [0]  # HP the weapon has drunk from its own side


def bargain(a):
    """Bargain in Red: the first time you're bloodied, Hunger is 3 and the weapon waits a turn."""
    h = (getattr(a, 'm', None) or {}).get('hunger')
    if h and h.get('bargain') and 'bargain' not in a.used and a.HP > 0:
        a.used.add('bargain')
        a.hungry, a.sober = 3, True  # the next time it would drink from its own side, it doesn't


def well_fed(a, h, foe=True):
    """A foe dropped: HP, Soul Draw, and Hunger falls."""
    more = h.get('meal', 1) * a.T
    if h.get('soul', 0) > sum(k[0] == 'soul' for k in a.used) and (a.HP <= a.maxHP // 2 or h.get('soul_any')) and a.HP < a.maxHP:
        a.used.add(('soul', len(a.used)))
        more = max(more, a.maxHP - a.HP)
    drinks_in(a, more, h)
    if not getattr(a, 'feast', False):
        a.hungry = min(a.hungry, h['floor'])


def drinks_in(a, n, h):
    over = max(0, a.HP + n - a.maxHP)
    a.HP = min(a.maxHP, a.HP + n)
    if h.get('hoard'):  # Soul Hoard
        a.vig = max(getattr(a, 'vig', 0), min(a.maxHP // 4, getattr(a, 'vig', 0) + over))


def from_a_foe(a, foes, h):
    near = [f for f in at_close(foes) if f.alive() and f.mob is None]
    if not near:
        return False
    f = min(near, key=lambda f: f.HP)
    f.HP -= h['drink']
    drinks_in(a, h['drink'], h)
    if not f.alive():
        a.drops += 1
        well_fed(a, h)
    return True


def hunger(a, allies, foes=()):
    """Murderous Blade: the end of the turn. No blood drawn (or, with 'tick', nobody dropped):
    hungrier. At 3 it drinks, from you while you're above half HP, or else from the healthiest one standing."""
    h = getattr(a, 'm', {}).get('hunger')
    if not h or not a.alive():
        return
    quiet, a.quiet = getattr(a, 'quiet', False), False
    if h.get('tick'):
        a.fed = a.drops > getattr(a, 'drops_ate', 0) or quiet == 'still'
        a.drops_ate = a.drops
    if not getattr(a, 'fed', False):
        a.hungry = min(3, a.hungry + 1)
    full, a.fed = a.fed if h.get('tick') else False, False
    if a.hungry == 3 and not quiet and not (full and h.get('tick') and not getattr(a, 'feast', False)):
        if getattr(a, 'feast', False) and from_a_foe(a, foes, h):
            return
        if h.get('thirst_foe', 0) > sum(k[0] == 'thirst' for k in a.used) and from_a_foe(a, foes, h):
            a.used.add(('thirst', len(a.used)))
            a.thirst = h.get('thirst', 0)
            return
        if getattr(a, 'sober', False):
            a.sober = False
            return
        near = [p for p in allies if p.alive() and (p is a or not h.get('tick') or random.random() < .6)]
        who = a if a.HP > a.maxHP // 2 else max(near, key=lambda p: p.HP / p.maxHP)
        bitten(a, who, h)


def at_close(foes):
    """The foes at Close, for a script with no bands: half the living, rounded up."""
    up = [f for f in foes if f.alive()]
    return up[:(len(up) + 1) // 2]


def bladed(f):
    """Whether this foe fights with a blade: about half the compendium does."""
    if getattr(f, 'blade', None) is None:
        f.blade = random.random() < 0.5
    return f.blade


def cut(a, e, plus=0):
    """Sword Souls: orbit damage to one foe. True if it hurt."""
    o = a.m['orbit']
    bl = e.mob is None and e.HP <= e.maxHP // 2
    d = max(0, o['dmg'] - max(0, getattr(e, 'Armor', 0) - o['pierce'])) + (o['blood'] if bl else 0) + plus
    if d <= 0:
        return False
    if bl and o['drink']:  # Blood Draining Sword Soul: vigor, capped at a quarter of HP
        a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + o['drink'])
    take(e, d)
    if e.mob and o.get('reap'):
        e.mob -= min(e.mob, o['reap'])  # Reaping Ring: more bodies
    if not e.alive():
        a.HP = min(a.maxHP, a.HP + o.get('thirst', 0))  # Devil-King's Thirst
        a.drops += 1
        a.F = min(10, a.F + a.m.get('drop_flame', 0))
    return True


def poem(a, enemies):
    """Death Poetry: once a turn, when you've dropped a foe, the blade flies on to another."""
    n, left = a.m.get('poem'), [e for e in enemies if e.alive()]
    if n and left and a.drops > getattr(a, 'sung_for', 0) and getattr(a, 'poem_r', 0) != ROUND[0]:
        a.poem_r = ROUND[0]
        e = min(left, key=lambda e: (e.mob is not None, e.HP))
        take(e, max(0, n - max(0, getattr(e, 'Armor', 0) - a.m['orbit']['pierce'])))
        a.drops += not e.alive()
    if not n or getattr(a, 'poem_r', 0) == ROUND[0]:
        a.sung_for = a.drops


def orbit(a, enemies):
    """Sword Souls: what the flying weapons do by themselves at the end of the turn."""
    o = getattr(a, 'm', {}).get('orbit')
    if not o or not a.alive():
        return
    poem(a, enemies)
    swept, a.swept = getattr(a, 'swept', []), []
    near = at_close(enemies)
    if not o.get('many', True):  # one weapon until Blades in Orbit: the foe it can finish, or else the most hurt
        near = sorted(near, key=lambda e: (e.mob is None and getattr(e, 'Armor', 0) >= o['dmg'] + o['pierce'], e.mob is None, e.HP))[:1]
    if o.get('far'):  # Thousand Edges: some foes at Short as well
        near = near + [e for e in enemies if e.alive() and e not in near][:o['far']]
    if o.get('swept'):  # Cleave the Mountain's keystone: every foe your area Strike hit, too
        near = near + [e for e in swept if e.alive() and e not in near]
    first = o.get('first', 0) if 'whistle' not in a.used else 0
    if first and near:  # Quick Whistle: on the one foe worth it
        a.used.add('whistle')
        big = max(near, key=lambda e: (e.mob is None, -e.HP))
    for e in near:
        cut(a, e, first if first and e is big else 0)
    poem(a, enemies)


# 'full': an area Strike deals full damage to a mob (30 December 2026). 'half': as to anyone else, as before.
MOBS = os.environ.get('MOBS', 'full')


def whole_on(m, e):
    """Does this fighter's repeatable area Strike deal its full damage to e? Grass Before the Scythe used to do that for mobs."""
    return m.get('arc') == 'full' or e.mob is not None and (MOBS == 'full' or bool(m.get('grass')))


def mown(m):
    """The bodies Grass Before the Scythe takes on top."""
    return int(m.get('grass', 0)) if MOBS == 'full' else 0


def area_strike(a, enemies, scale):
    """Cleave the Mountain or Ten-Point Blow (once a fight, full damage) or Scatter the Field (half)
    in place of a Strike at one foe, when enough foes are in reach. None if not."""
    m = getattr(a, 'm', {})
    ship = (m.get('furnace') or {}).get('ship')  # Throw the Ship
    if m.get('tlo') and 'tlo' not in a.used and not getattr(a, 'slowing', False):  # Total Life Obliteration, for a crowd or two it ends outright
        near, low = [e for e in enemies if e.alive()], lambda e: e.mob is not None or e.T <= a.T - 2
        if len(near) >= 3 or sum(map(low, near)) >= 2:
            a.used.add('tlo')
            blow, hit = sim.flame(a.F), False
            a.HP -= self_cost(a, m, a.F)
            for e in near:
                if e.mob is None and a.F < e.guard:
                    continue
                r = roll(scale + sim.attack_bonus(a))
                if r < e.Def:
                    continue
                hit = True
                take(e, max(1, blow + a.Edge + sim.dmg_bonus(a) + (m.get('dmg_press', 0) if m.get('always') or e.press else 0) + (a.T if r >= 20 else 0) - getattr(e, 'Armor', 0) + 1) // 2)
                if low(e):
                    e.mob, e.HP = (0 if e.mob is not None else None), 0
                e.press = 0
                a.drops += not e.alive()
            if not hit and getattr(a, 'stopped', False) and m.get('hold'):
                break_focus(a)
            return hit
    if not m.get('cleave') and not m.get('scatter') and not m.get('ten') and not ship and not m.get('arc'):
        return None
    near = [e for e in enemies if e.alive()] if m.get('scatter') == 'short' else at_close(enemies)  # Field of Red
    full = (m.get('cleave') or m.get('ten') or ship) and 'cleave' not in a.used and ROUND[0] >= HALO_ROUND and len(near) >= 2
    if full:
        a.used.add('cleave')
        if m.get('ten'):
            a.HP -= a.T  # Ten-Point Blow hurts whoever throws it
    else:
        if not m.get('arc') and not m.get('scatter'):
            return None
        # Wide Arc, Scatter the Field: when it adds up to more than a Strike at one foe. A mob also loses an extra body
        if sum((1 if whole_on(m, e) else 0.5) + (0.5 + mown(m) / 2 if e.mob is not None else 0) for e in near if e.mob is not None or a.F >= e.guard) < 1.5:
            return None
    w, any_hit = a.F, False
    blow = sim.flame(w)  # an area rolls its damage once
    for e in near:
        if e.mob is None and w < e.guard:
            continue
        r = roll(scale + sim.attack_bonus(a))
        if r < e.Def:
            continue
        any_hit = True
        if m.get('orbit'):
            a.swept = getattr(a, 'swept', []) + [e]
        d = max(1, blow + a.Edge + (m.get('dmg', 0) if ship else 0) + (a.T if r >= 20 else 0) - getattr(e, 'Armor', 0))
        take(e, (d if full or whole_on(m, e) else (d + 1) // 2) + m.get('area_dmg', 0))  # Grass Before the Scythe
        if e.mob is not None:
            e.mob = max(0, e.mob - 1 - mown(m))  # an area takes an extra body
        e.press = 0
        if not e.alive():
            a.drops += 1
            a.F_next = getattr(a, 'F_next', 0) + m.get('drop_flame', 0)
    if any(not e.alive() for e in near):
        skull(a, None, enemies, w)
    return any_hit


def skull(a, t, enemies, w):
    """Take Its Skull: once a turn, the Strike that drops a foe is followed by another at half the wager, a band away at most."""
    m = getattr(a, 'm', {})
    left = [e for e in enemies if e is not t and e.alive()]
    w = (w + 1) // 2
    if m.get('skull') != 'free':
        left = [e for e in left if e.mob is not None or w >= e.guard]
    if not m.get('skull') or a.side != 'pc' or not left or getattr(a, 'skull_r', 0) == ROUND[0]:
        return
    a.skull_r = ROUND[0]
    e = left[0]
    STAT['skull'] = STAT.get('skull', 0) + 1
    r = roll(max(-3, min(3, a.T - e.T)) + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0)
    if r >= e.Def:
        take(e, max(1, sim.flame(w) + a.Edge + (a.T if r >= 20 else 0) - getattr(e, 'Armor', 0)))
        e.press = 0
        a.drops += not e.alive()


def shrug(f):
    """Once a round, a Legend clears one status that has lasted into this round."""
    if f.name != 'legend':
        return
    old = [s for s in getattr(f, 'seen', ()) if has(f, s) and s != 'Poisoned']
    if old:
        del f.st[old[0]]
    f.seen = list(f.st)


def fight_b(pcs, foes, cfg, maxr=15):
    doom = sum(getattr(p, 'm', {}).get('doom', 0) for p in pcs)
    for r in range(1, maxr + 1):
        ROUND[0] = sim.NOW[0] = r
        if doom:  # the GM spends 1 Doom a round: 2 Flame to the biggest foe standing
            big = max((f for f in foes if f.alive()), key=lambda f: (f.mob is None, f.turns, f.HP))
            big.F = min(10, big.F + 2)
            doom -= 1
        for i, p in enumerate(pcs):
            # PCs and foes alternate; a foe has acted before the second PC goes.
            if p.alive():
                stop = p.m.get('stop_time') and 'stop' not in p.used and r >= HALO_ROUND
                p.owes = int(bool(stop))  # Stop Time costs an action of the turn you use it in
                if p.m.get('doctor'):
                    doctor_turn(p, pcs, foes, cfg)
                elif p.m.get('judge'):
                    archer_turn(p, pcs, foes, cfg)
                else:
                    turn(p, pcs, foes, cfg, foes_acted=i > 0)
                p.owes = 0
                if stop and p.alive():
                    p.used.add('stop')  # and gives a full extra turn
                    p.stopped = True
                    turn(p, pcs, foes, cfg, foes_acted=i > 0)
                    p.stopped = False
                orbit(p, foes)
                hunger(p, pcs, foes)
                burn_fuel(p, foes)
            if i < len(foes) and foes[i].alive():
                shrug(foes[i])
                for _ in range(foes[i].turns):
                    for p in pcs:
                        if p.m.get('stolen') and p.alive():
                            stolen(p, foes)
                    if not DECLARE[0] or foes[i].alive() and any(p.alive() for p in pcs):  # the older tables let a foe finish its turns even if it died between them
                        turn(foes[i], foes, pcs, cfg, True)
                    heart(foes[i])
        for f in foes[len(pcs):]:
            shrug(f)
            for _ in range(f.turns):
                if f.alive():
                    turn(f, foes, pcs, cfg, True)
                    heart(f)
        for p in pcs:
            if getattr(p, 'opened', 0) == r and p.alive():
                p.HP -= p.maxHP // 2
        if any(p.alive() for p in pcs):
            for p in pcs:
                if not p.alive() and p.m.get('head') and not p.m['head'].get('dead'):
                    just_a_head(p, pcs, foes, cfg)
        if not any(f.alive() for f in foes):
            return r, True
        if not any(p.alive() for p in pcs):
            back = [p for p in pcs if (p.m.get('head') or {}).get('lone') and bite_back(p, foes, cfg)]
            if not any(f.alive() for f in foes):
                return r, True
            if not back:
                return r, False
    return maxr, None


def run(T, enc, build, N, mixed=False):
    """mixed: one character with the build and three bare ones (support builds)."""
    W = 0
    R = []
    for _ in range(N):
        pcs = [pc(p, T, TUNED, BUILDS[build](T) if (i == 0 or not mixed) else {}) for i, p in enumerate(PATHS)]
        if mixed and BUILDS[build](T).get('party_flame0'):
            for p in pcs[1:]:
                p.F += 1  # Dance at the Crossroads reaches allies at Close
        for p in pcs:
            p.team = pcs
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in enc]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        r, w = fight_b(pcs, foes, TUNED)
        W += w is True
        R.append(r)
    return W / N, st.mean(R)


MIGHT_HP = 1  # Max HP per point of Might shift (was 2 until the attribute rerun)


def spread_pc(path, T, spread):
    """A bare character with a Body spread (Might, Grace, Wits)."""
    mi, gr, wi = (x - 2 for x in spread)
    c = pc(path, T, TUNED, {})
    c.HP = c.maxHP = c.maxHP + MIGHT_HP * mi
    c.Def += gr
    f = T - 1 + wi
    c.F = f if f >= 0 else -TUNED['fpt'](T)  # Low Wits: no Flame on the first turn
    return c


def run_spread(T, enc, spread, N):
    W = 0
    for _ in range(N):
        pcs = [spread_pc(p, T, spread) for p in PATHS]
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in enc]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        W += fight_b(pcs, foes, TUNED)[1] is True
    return W / N


def attributes():
    pick = ['Hard: 2 elites + 2 standard', 'Deadly: Legend + 1 standard']
    print('Body spread   ' + '  '.join(f'T{T} {e.split(":")[0]}' for T in (1, 3) for e in pick))
    for s in [(2, 2, 2), (3, 1, 2), (3, 2, 1), (2, 3, 1), (2, 1, 3), (1, 2, 3), (1, 3, 2),
              (3, 2, 2), (2, 3, 2), (2, 2, 3), (1, 2, 2), (2, 1, 2), (2, 2, 1)]:
        print(f'{str(s):13s} ' + '  '.join(f'{run_spread(T, ENCOUNTERS[e], s, 2000):7.0%}' for T in (1, 3) for e in pick))


# Fights with many foes, where styles that cut everything at once should lead.
CROWDS = {
    'Crowd: 4 mobs of 6 + 2 standard': [('mob', 0, '', 6)] * 4 + [('std', 0)] * 2,
    'Crowd: 7 standard': [('std', 0)] * 7,
    'Crowd: 2 elites + 3 mobs of 6': [('elite', 0)] * 2 + [('mob', 0, '', 6)] * 3,
}


def doctors(N=2000):
    """Medicine Palm three ways, whole parties and one in a bare party, against its rivals."""
    pick = ['Standard: 2 elites', 'Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    names = ['Bare engine'] + [b for b in BUILDS if b.startswith('Medicine Palm')] + ['Pattram Sword Hand', 'Pankrash', 'Pilgrim Fist, pilgrim', 'Ki Rata, later fights']
    for T in (3, 5):
        for mixed in (False, True):
            print(f'== Tier {T}, ' + ('one of the build + three bare' if mixed else 'four of the build') + '   ' + ' | '.join(pick))
            for b in names:
                cells = [run(T, ENCOUNTERS[e], b, N, mixed=mixed) for e in pick]
                print(f'{b:30s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))


def pilgrims(N=2000):
    """Pilgrim Fist three ways, whole parties and one in a bare party, against its rivals."""
    names = ['Bare engine'] + [b for b in BUILDS if b.startswith('Pilgrim Fist')] + ['Pankrash', 'Pattram Sword Hand', 'Medicine Palm, healer', 'Ki Rata, later fights']
    versus(names, N)


HOWLS = [b for b in BUILDS if b.startswith('Howl')]


def moon(way, **won):
    """The Last Moon at Tier V. tame: you won, so you're never savage. lost: the beast won, so you always are."""
    BUILDS[f'{way}, ' + ('you win' if won.get('tame') else 'the beast wins')] = lambda T: dict(
        howl=dict(BUILDS[way](T)['howl'], **won) if T >= 5 else BUILDS[way](T)['howl'])


for _b in HOWLS:
    moon(_b, tame=True, edge=2)
    moon(_b, lost=True, double=True, named=False)
MOONS = [b for b in BUILDS if b.startswith('Howl') and b not in HOWLS]


def healed_cell(job):
    """Three of the build and a Medicine Palm healer, or (bare healer) three of the build and nobody."""
    T, enc, build, doctor, N = job
    random.seed(str(job))
    won = 0
    for _ in range(N):
        pcs = [pc(p, T, TUNED, BUILDS[doctor if i == 3 else build](T)) for i, p in enumerate(PATHS)]
        for p in pcs:
            p.team = pcs
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in ENCOUNTERS[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        won += fight_b(pcs, foes, TUNED)[1] is True
    return won / N


def beast_forms_cell(job):
    """One fighter in a bare party who starts as the beast and takes it to another Form, with every node
    of both, against the same Form alone. What the beast keeps there is its Hide, and being savage."""
    T, enc, form, beast, N = job
    random.seed(str(job))
    new = BUILDS[form](T)
    old = BUILDS['Howl of the Cursed, leash'](T)
    won = 0
    for _ in range(N):
        pcs = [pc(p, T, TUNED, (old if beast else new) if i == 0 else {}) for i, p in enumerate(PATHS)]
        c = pcs[0]
        if beast:
            c.forms, c.plan, c.now, c.left, c.changes = [old, dict(new, howl=dict(hide=3, edge=0))], plan_beast, 0, {}, 0
            c.raw_armor = sim.pc(c.path, T, TUNED).Armor
        for p in pcs:
            p.team = pcs
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in ENCOUNTERS[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        won += fight_b(pcs, foes, TUNED)[1] is True
    return won / N


def beasts(N=3000):
    """Howl of the Cursed with a healer in the party, and taking the beast into another Form."""
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    with Pool() as pool:
        rows = [(T, b, d) for T in (1, 3, 5) for b in HOWLS + ['Murderous Blade', 'Pankrash'] for d in ('Bare engine', 'Medicine Palm, healer')]
        got = pool.imap(healed_cell, [(T, e, b, d, N) for T, b, d in rows for e in pick])
        print('== three of the build and one more   ' + ' | '.join(pick))
        for T, b, d in rows:
            print(f'Tier {T} {b:28s} + {d:22s} ' + '  '.join(f'{next(got):4.0%}' for _ in pick), flush=True)
        rows = [(b, mixed) for mixed in (False, True) for b in MOONS]
        got = pool.imap(cell, [(5, e, b, N, mixed) for b, mixed in rows for e in pick])
        print('== Tier V with The Last Moon   ' + ' | '.join(pick))
        for b, mixed in rows:
            print(f"{b:44s} {'one, three bare' if mixed else 'four':16s} " + '  '.join(f'{next(got)[0]:4.0%}' for _ in pick), flush=True)
        rows = [(f, way) for f in [c for c in CHANGERS if c not in ('Ki Rata', 'Gem Skin')] for way in (False, True)]
        got = pool.imap(beast_forms_cell, [(5, e, f, way, N) for f, way in rows for e in pick])
        print('== Tier V, one in a bare party   ' + ' | '.join(pick))
        for f, way in rows:
            print(f"{f:28s} {'the beast in it' if way else 'alone':18s} " + '  '.join(f'{next(got):4.0%}' for _ in pick), flush=True)


def cursed(N=2000):
    """Howl of the Cursed three ways, whole parties and one in a bare party, against its rivals."""
    versus(['Bare engine'] + HOWLS + ['Murderous Blade', 'Pankrash', 'Pattram Sword Hand', 'Ki Rata, later fights'], N)


def gunfighters(N=2000):
    """Vertigo Bullet three ways, whole parties and one in a bare party, against its rivals."""
    names = ['Bare engine'] + [b for b in BUILDS if b.startswith('Vertigo Bullet')] + ['Pankrash', 'Pattram Sword Hand', 'Murderous Blade', 'Sword Souls', 'Ki Rata, later fights']
    versus(names, N)


def riders(N=2000):
    """Rider of the Endless Path three ways, whole parties and one in a bare party, against its rivals."""
    versus(['Bare engine'] + [b for b in BUILDS if b.startswith('Rider')] + ['Pankrash', 'Pattram Sword Hand', 'Murderous Blade', 'Pilgrim Fist, pilgrim', 'Ki Rata, later fights'], N)


# What Five Elements holds at each Tier: two answers from the start, all five
# with their upgrades and the cycle at Tier III, everything at Tier V.
def seals(T):
    return dict(answers=CYCLE if T >= 3 else ('metal', 'wood'), ups=T >= 3, pair=T >= 3, cycle=T >= 3, cap='halo' if T >= 5 else False,
                free=True, fire=2 + (T >= 4), hold=0.5)


# And Fierce Horse Soul: the practice and Store the Breath from the start, everything
# but the Fist at Tier III, the Fist from Tier IV.
def hunt(T):
    return dict(hard=T >= 2, take=T >= 3, mend=T >= 3, fist=T >= 4)


SIDES = {'Five Elements': ('seals', seals), 'Fierce Horse Soul': ('hunt', hunt)}


def beside(style, art):
    key, nodes = SIDES[art]
    return lambda T: dict(BUILDS[style](T), **{key: nodes(T)})


STRONG = ['Bare engine', 'Sword Law', 'Pattram Sword Hand', 'Pankrash', 'Krayu Mat, twin soul', 'Murderous Blade', 'Head of John', 'Rider, keeper']


def companions(N=2000):
    """Each strong style alone and with each companion art, against Ki Rata, which shuts them out."""
    names = []
    for b in STRONG:
        names.append(b)
        for art in SIDES:
            BUILDS[f'{b} + {art}'] = beside(b, art)
            names.append(f'{b} + {art}')
    versus(names + ['Ki Rata, later fights'], N)


class Shallow(int):
    """Tier V numbers with only the nodes a style has at Tier III."""
    def __ge__(self, other): return 3 >= other
    def __lt__(self, other): return 3 < other


def worth_cell(job):
    how, style, mixed = job
    random.seed(str(job))
    BUSY[0] = 0.5 if how == 'Five Elements, half the interrupts spent' else 0.0
    if how == 'Ki Rata instead':
        cfg = BUILDS['Ki Rata, later fights']
    elif how == 'eight more of its own':
        cfg = BUILDS[style]
    elif how == 'nothing more':
        cfg = lambda T: BUILDS[style](Shallow(T))
    else:
        key, nodes = SIDES[how.split(',')[0]]
        cfg = lambda T: dict(BUILDS[style](Shallow(T)), **{key: nodes(T)})
    BUILDS['_'] = cfg
    return run(5, ENCOUNTERS['Deadly: Legend + 1 standard'], '_', 5000, mixed=mixed)[0]


def worth():
    """The same XP spent two ways at Tier V: a companion art, or eight more nodes of one's own style."""
    styles = ['Sword Law', 'Murderous Blade', 'Krayu Mat, twin soul', 'Head of John', 'Pattram Sword Hand', 'Rider, keeper']
    hows = ['nothing more', 'eight more of its own', 'Five Elements', 'Five Elements, half the interrupts spent', 'Fierce Horse Soul', 'Ki Rata instead']
    jobs = [(h, s, m) for m in (True, False) for h in hows for s in styles]
    with Pool() as pool:
        got = dict(zip(jobs, pool.map(worth_cell, jobs)))
    for m in (True, False):
        print(f"== Tier 5 Deadly, {'one of the build + three bare' if m else 'four of the build'}: " + ', '.join(styles))
        for h in hows:
            print(f'{h:38s}' + '  '.join(f'{got[h, s, m]:4.0%}' for s in styles))


# Changing Form (styles.md#change-form). Each plan is what a player would try: it
# looks at the character and the foes and says which Form to change to, and
# whether to do it before attacking or after. 0 and 1 are the two Forms.
def plan_opener(a, foes):
    """Fight in the first Form until its best is behind you, then settle in the second."""
    if a.now == 0 and (ROUND[0] >= 4 if a.m.get('r4curse') else a.first_done):
        return 1, 'first'
    return None, ''


def plan_beast(a, foes):
    """The Beast Learns: change shape in round 1, and take the beast to the other Form in round 2."""
    return (1, 'first') if a.now == 0 and a.beast and ROUND[0] >= 2 else (None, '')


def plan_hurt(a, foes):
    """Attack in the first Form, and go to the second when bloodied."""
    return (1, 'first') if a.now == 0 and a.HP <= a.maxHP // 2 else (None, '')


def plan_dance(a, foes):
    """Every turn: one attack in the first Form, and the foes' turns in the second whenever you can."""
    return (1, 'after') if a.now == 0 else (0, 'first')


def plan_cash(a, foes):
    """Build Flame in the second Form and change to the first for the big Strike."""
    ready = a.F >= min(e.guard for e in foes) + 2
    if a.now == 1 and ready:
        return 0, 'first'
    if a.now == 0 and not ready:
        return 1, 'first'
    return None, ''


def plan_shed(a, foes):
    """An angel opens up all the way, then fights on in the second Form while the stages last."""
    return (1, 'first') if a.now == 0 and a.shown >= SOUL['whole'] else (None, '')


def plan_shed_after(a, foes):
    """The same, changing once the turn's attack is made."""
    return (1, 'after') if a.now == 0 and a.shown >= SOUL['whole'] else (None, '')


def plan_molt(a, foes):
    """And back to Krayu Mat for more whenever the last stage has gone."""
    return (1, 'after') if a.now == 0 and a.shown >= SOUL['whole'] else (0, 'first') if a.now == 1 and not a.shown else (None, '')


PLANS = {'shed': plan_shed, 'shed after': plan_shed_after, 'molt': plan_molt, 'beast': plan_beast, 'opener': plan_opener, 'hurt': plan_hurt, 'dance': plan_dance, 'cash': plan_cash}
CHANGERS = ['Sword Law', 'Pattram Sword Hand', 'Murderous Blade', 'Krayu Mat, twin soul', 'Head of John', 'Pankrash',
            'Shadow Arts', 'Sword Souls', 'Cutting', 'Gem Skin', 'Ki Rata']
# Diamond Soul's Form with its skin on: III: Gem Skin, Gem Weight.  V adds Unbreakable.
SKIN = lambda T: dict(gem=dict(throw=9, turn=None, far=False, guard=False), hp_t=1)


def change_cell(job):
    """One pair of styles and one plan. deep: every node of both, whatever they cost, or
    'dip': every node of the second and a Tier III start on the first.
    Otherwise the pair has the nodes of two Tier III styles, about what one style costs at Tier V."""
    T, enc, a, b, plan, deep, mixed, again, N = job
    random.seed(str(job))
    BUILDS['Gem Skin'] = SKIN
    RESTART[0] = again
    lv = [T if deep is True or deep and i or not b else Shallow(T) for i in (0, 1)]
    forms = [dict(BUILDS['Ki Rata, later fights' if s == 'Ki Rata' else s](n)) for s, n in zip((a, b), lv) if s]
    won = 0
    for _ in range(N):
        pcs = []
        for i, p in enumerate(PATHS):
            c = pc(p, T, TUNED, forms[int(plan == 'cash')] if i == 0 or not mixed else {})
            if b and (i == 0 or not mixed):
                c.forms, c.plan, c.now, c.left, c.changes = forms, PLANS[plan], int(plan == 'cash'), {}, 0
                c.raw_armor = sim.pc(p, T, TUNED).Armor
                c.left['hunger'] = bool(c.m.get('hunger'))
            pcs.append(c)
        for c in pcs:
            c.team = pcs
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in ENCOUNTERS[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        won += fight_b(pcs, foes, TUNED)[1] is True
    return won / N


def changers(N=2000):  # about 20 minutes on 4 cores
    """Every pair of strong styles, every plan: does changing Form beat staying in the better one?"""
    enc = 'Deadly: Legend + 1 standard'
    names = CHANGERS
    pairs = [(a, b) for a in names for b in names if a != b]
    for T, deep, mixed in ((5, False, True), (5, False, False), (3, True, True), (5, True, True), (5, True, False)):
        alone = [(T, enc, a, '', '', True, mixed, False, N * 2) for a in names]
        jobs = [(T, enc, a, b, p, deep, mixed, again, N) for again in (False, True) for p in PLANS for a, b in pairs]
        with Pool() as pool:
            won = dict(zip(alone + jobs, pool.map(change_cell, alone + jobs, 4)))
        own = {j[2]: won[j] for j in alone}
        print(f"== Tier {T} Deadly, {'one changer + three bare' if mixed else 'four changers'}, "
              + ('every node of both styles' if deep else 'two styles to Tier III depth, for about the XP of one full style'))
        print('one style, never changing: ' + ', '.join(f'{k} {v:.0%}' for k, v in sorted(own.items(), key=lambda x: -x[1])))
        for again in (False, True):
            for p in PLANS:
                got = sorted(((won[T, enc, a, b, p, deep, mixed, again, N], a, b) for a, b in pairs), reverse=True)
                over = [g - max(own[a], own[b]) for g, a, b in got]
                rata = [x for x in got if 'Ki Rata' in x[1:]]
                rest = [x for x in got if 'Ki Rata' not in x[1:]]
                print(f"  {p:7s}{' (bonuses start over)' if again else '':23s} beats the better style by {max(over):+4.0%} at most, {st.mean(over):+4.0%} on average | "
                      + ', '.join(f'{a} > {b} {g:.0%}' for g, a, b in rest[:3]) + ' | ' + ', '.join(f'{a} > {b} {g:.0%}' for g, a, b in rata[:2]), flush=True)


def stay_cell(job):
    STAY[0] = job[0]
    return change_cell(job[1:])


def angels(N=2000):  # about 2 minutes on 4 cores
    """Krayu Mat's stages kept in another Form, against folding them away: every strong partner, every plan."""
    enc, angel = 'Deadly: Legend + 1 standard', 'Krayu Mat, twin soul'
    others = [x for x in CHANGERS if x != angel]
    plans = ['shed', 'shed after', 'molt', 'opener', 'hurt', 'dance']
    for T, deep in ((5, False), (3, True), (5, True)):
        alone = [(True, T, enc, x, '', '', True, True, False, N * 4) for x in [angel, *others]]
        jobs = [(stay, T, enc, angel, b, p, deep, True, False, N) for stay in (False, True) for p in plans for b in others]
        with Pool() as pool:
            won = dict(zip(alone + jobs, pool.map(stay_cell, alone + jobs, 2)))
        own = {j[3]: won[j] for j in alone}
        print(f"== Tier {T} Deadly, one angel + three bare, " + ('every node of both styles' if deep else 'two styles to Tier III depth, for about the XP of one full style'))
        print(f'  {"partner":20s} {"angel":>6s} {"alone":>6s}  ' + '  '.join(f'{p:>10s}' for p in plans) + '   (win % folding at once / fading; then the best against the better style alone)')
        for b in others:
            got = [[won[stay, T, enc, angel, b, p, deep, True, False, N] for p in plans] for stay in (False, True)]
            print(f'  {b:20s} {own[angel]:6.0%} {own[b]:6.0%}  ' + '  '.join(f'{100 * x:4.0f} / {100 * y:3.0f}' for x, y in zip(*got)) + f'   {100 * (max(got[1]) - max(own[angel], own[b])):+.0f}', flush=True)


def cell(job):
    """One win rate, in its own process and with its own dice."""
    T, enc, build, N, mixed = job
    random.seed(f'{T} {enc} {build} {mixed}')
    return run(T, ENCOUNTERS[enc], build, N, mixed=mixed)


def versus(names, N):
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    tables = [(T, mixed) for T in (1, 3, 5) for mixed in (False, True)]
    with Pool() as pool:  # one process a core: the cells don't depend on each other
        cells = pool.imap(cell, [(T, e, b, N, mixed) for T, mixed in tables for b in names for e in pick])
        for T, mixed in tables:
            print(f'== Tier {T}, ' + ('one of the build + three bare' if mixed else 'four of the build') + '   ' + ' | '.join(pick))
            for b in names:
                print(f'{b:30s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in (next(cells) for _ in pick)), flush=True)


# One of each style in a mixed party (playtest.md, "One of each style"). Every style, with
# the ways to play it; the partners are drawn from the other styles at random.
STYLES = {
    'Ki Rata': ['Ki Rata', 'Ki Rata, later fights', 'Ki Rata, dodging'],
    'The Art of Cutting': ['Cutting', 'Cutting, every cut', 'Cutting, branches'],
    'Sword Law': ['Sword Law', 'Sword Law, splitting'],
    'Pankrash Circle Fighting': ['Pankrash', 'Pankrash, wrestler'],
    'Empty Palms': ['Empty Palms'],
    'Krayu Mat': ['Krayu Mat, wings', 'Krayu Mat, twin soul', 'Aguray Mat'],
    'Pattram Sword Hand': ['Pattram Sword Hand', 'Pattram, cleaving'],
    'Leisure Kicks': ['Leisure Kicks'],
    'Head of John': ['Head of John', 'Head of John, talking head'],
    'Demon Flips the Cart': ['Demon Flips the Cart', 'Demon Flips the Cart, starving'],
    'Flying Snow': ['Flying Snow'],
    'Shivering Arrow': ['Shivering Arrow'],
    'Twenty Five Purities Path': ['Twenty Five Purities', 'Twenty Five Purities, calm'],
    'The Shadow Arts': ['Shadow Arts', 'Shadow Arts, many blades'],
    'Sword Souls': ['Sword Souls', 'Sword Souls, warded'],
    'Medicine Palm': ['Medicine Palm, healer', 'Medicine Palm, sworn doctor', 'Medicine Palm, fallen doctor'],
    'Diamond Soul': ['Diamond Soul', 'Diamond Soul, vessel'],
    'Pilgrim Fist': ['Pilgrim Fist, pilgrim', 'Pilgrim Fist, troubadour', 'Pilgrim Fist, merchant'],
    'Murderous Blade': ['Murderous Blade'],
    'Howl of the Cursed': ['Howl of the Cursed, beast', 'Howl of the Cursed, leash', 'Howl of the Cursed, curse'],
    'Vertigo Bullet': ['Vertigo Bullet, fist', 'Vertigo Bullet, vertigo', 'Vertigo Bullet, will'],
    'Rider of the Endless Path': ['Rider, lancer', 'Rider, keeper', 'Rider, courier'],
    'Invincible Heavy Crashing Wave': ['Invincible Heavy Crashing Wave'],
}
HIDDEN = [f'Shadow Arts, {c}' for c in CLANS]
BUILDS.update({f'Shadow Arts, {c}': (lambda T, c=c: shadow(T, c)) for c in CLANS})
BUILDS['Shadow Arts, no clan'] = lambda T: shadow(T, '', obsession=False)
BUILDS['Shadow Arts, no tricks'] = lambda T: shadow(T, 'Viper', tricks=False)
PALMS = ['Empty Palms', 'Empty Palms, many palms only', 'Empty Palms, great palm only', 'Empty Palms, one palm']
PROUD = ['Leisure Kicks', 'Leisure Kicks, rich', 'Leisure Kicks, hands never out']
BEGGARS = ['Invincible Heavy Crashing Wave', 'Crashing Wave, sober', 'Crashing Wave, a purse of 2', 'Crashing Wave, a purse of 4']
# What those builds were before the pass, for `styles before`.
OLD_KI = lambda T: dict(hp_t=0, dmg_press=T, eight=5 if T >= 3 else 0, flame0=1, press_flame=1, count=0, drain=1, first_touch=1, ten=T >= 5, selfhalf=T >= 5,
                        channel=T >= 5, bloodied_flame=0, over_dmg=0, ten1=0, heart=0, dbl=None)
OLD_DEMON = lambda T: dict(  # going hungry: a Flame a round for 1 HP
    furnace=None, edge=2 + (T >= 5), blood_vig=1, hungry=1 if T < 5 else 'fed', burn=dict(scald=T >= 3, free=False),
    **(dict(dmg=1, bloodied_dmg=1, haze='first', belly=True) if T >= 3 else {}),
    **(dict(kill_heal=T, miss_hurt=1, bloodied_aim=1) if T >= 5 else {}))
OLD_SOULS = lambda T: dict(edge=3 if T >= 5 else 2, flame0=2, orbit=dict(dmg=(T + 1) // 2, blood=1, pierce=int(T >= 5), drink=int(T >= 5)))
BEFORE = {
    **dict.fromkeys(('Ki Rata', 'Ki Rata, later fights'), lambda T: OLD_KI(T)),
    'Ki Rata, dodging': lambda T: dict(OLD_KI(T), coil_round=False, step_once=False, outside='step' if T >= 3 else 'coil' if T >= 2 else None, **{'def': int(T >= 5)}),
    'Sword Souls': lambda T: OLD_SOULS(T),
    'Sword Souls, warded': lambda T: dict(OLD_SOULS(T), ward=0),
    **dict.fromkeys(('Sword Law', 'Sword Law, splitting'), lambda T: dict(edge=1 + (T >= 3) + (T >= 5), hp_t=0, armor=0, **{'def': 1})),
    'Cutting, every cut': lambda T: dict(declared=2 + (T >= 5) if T >= 2 else 0),
    # the lucky drunk it was: The Circle, Artless Strike, Stagger Aside and the cups. The second build is the drunk at Lam.
    'Pankrash': lambda T: dict(circle_turn=None, armor=0, hp_t=0, circle=True, artless=2 if T >= 5 else 3, stagger=5, stagger_flame=2,
                               hit_flame=2 if T >= 5 else 0, **{'def': 0}),
    'Pankrash, wrestler': lambda T: dict(
        circle_turn=None, circle=True, artless=2 if T >= 5 else 3, flame0=2, first_boon=-1,
        **(dict(stagger=4 if T >= 5 else 5, stagger_flame=2, splash=dict(n=1, plus=0)) if T >= 2 else {}),
        **dict({'def': int(T >= 3)}, **(dict(miss_dmg=True) if T >= 3 else {})), **(dict(hit_flame=3, edge=1) if T >= 5 else {})),
    # a harder body: flat Armor, 2 off a blade, and half of one Strike a round
    **dict.fromkeys(('Head of John', 'Head of John, talking head'), lambda T: dict(
        head=None, pen=0, armor=1 + (T >= 5), skin=0.5, edge=2, crack=None, **(dict(strike_st='Dazed', st_first=True) if T >= 3 else {}), **(dict(ward=-1) if T >= 2 else {}), **({'def': 1} if T >= 5 else {}))),
    # Aligned Meridians as a reach and +1 on giants, with an extra Guard from the keystone
    'Empty Palms': lambda T: dict(palm=None, big=2, parry_cost=0, turn_cost=0, parry_p=1 if T >= 5 else 0.6, miss_guard=int(T >= 5), press_curse=int(T >= 5), turn_point=2 * (T >= 5), guard=int(T >= 5), first=T if T >= 3 else 0),
    'Demon Flips the Cart': lambda T: dict(OLD_DEMON(T), burn=dict(scald=T >= 3, free=T >= 5), **(dict(dmg=2, bloodied_dmg=2, haze=True) if T >= 3 else {})),
    'Demon Flips the Cart, starving': lambda T: OLD_DEMON(T),
    # the tree with no eye: flat immunities, a crit range and a still body
    'Twenty Five Purities': lambda T: dict(eye=None, cancel_cost=0, armor=1 + (T >= 5), **(dict(kettle=True, crit=18, nights=2, still_water=2) if T >= 3 else {}),
                                           **(dict(font=2, regen=1) if T >= 5 else {})),
    # one general-purpose assassin, and one with the Centipede's and Wolf's nodes
    'Shadow Arts': lambda T: dict(clan=None, armor=0, ambush=True, ambush_pen=9, poison=T if T >= 5 else 1, two_venoms=True,
                                  gambit=(2, 'Stunned', 1) if T >= 3 else None, gambit_need='Poisoned', gambit_stale=None, gambit_dmg=0),
    'Shadow Arts, many blades': lambda T: dict(
        clan=None, armor=0, ambush=True, ambush_pen=9 if T >= 5 else 0, press_aim=1, edge=1, poison=T if T >= 5 else 1, two_venoms=T >= 2,
        gambit_stale=None, gambit_dmg=2 * T if T >= 5 else 0,
        **(dict(boon=1, flicker=True, flicker_cost=0, gambit=(2, 'Stunned', 1), gambit_need='Poisoned') if T >= 3 else {})),
    **dict.fromkeys(('Pattram Sword Hand', 'Pattram, cleaving'), lambda T: dict(
        breath=None, hp=0, flame0=1 + (T >= 5), pen=1 + (T >= 5), first=int(T >= 2), both_hit=(T >= 2) + (T >= 5),
        hp_t=1, bloodied_dmg=2 if T >= 5 else 0, edge=1, drop_flame=int(T >= 3), r4curse=True if T < 5 else 'bloodied')),
    'Leisure Kicks': lambda T: dict(kick=2 if T >= 5 else 1, both_hit=T, two_press=T >= 2, pride=None),  # kick, then punch
    # the skin that burst: three Armor on the foes' turns, and a full Strike out of it every turn
    **dict.fromkeys(('Diamond Soul', 'Diamond Soul, vessel'), lambda T: dict(
        gem=None, facets=False, stone=dict(again=T >= 3, stored=T >= 3), pen=int(T >= 2))),
    'Invincible Heavy Crashing Wave': lambda T: dict(  # Breaking Wave as an area Strike, and High Tide
        low=None, both_hit=(T + 1) // 2, hp_t=1, guard=1, armor=int(T >= 5), edge=int(T >= 2), many=T >= 2,
        **(dict(splash=dict(n=9, plus=int(T >= 3), area=True)) if T >= 2 else {})),
    'Pilgrim Fist, troubadour': lambda T: dict(song=dict(BUILDS['Pilgrim Fist, troubadour'](T)['song'], win='drop' if T >= 3 else '')),
}


# The passives as they were before every style's worked in every Form, for `before`.
OLD_PASSIVES = {
    **dict.fromkeys(('Krayu Mat, wings', 'Krayu Mat, twin soul', 'Aguray Mat'), lambda T: dict(vig0=0, hp_t=1)),
    'Empty Palms': lambda T: dict(press_curse=0, **{'def': int(T >= 5)}),
    'Demon Flips the Cart': lambda T: dict(OLD_DEMON(T), blood_vig=0, hp_t=1, miss_hurt=0, miss_flame=int(T >= 5)),
    'Twenty Five Purities': lambda T: dict(skin_off=2, skin_guard=0, flame0=1, hp_t=int(T >= 5)),
    'Pankrash': lambda T: dict(hp_t=int(T >= 5), circle_turn=dict(BUILDS['Pankrash'](T)['circle_turn'], well=False)),
    **dict.fromkeys(('Sword Souls', 'Sword Souls, warded'), lambda T: dict(drawn_first=0, flame0=1)),
    'Invincible Heavy Crashing Wave': lambda T: dict(blood_less=0, hp_t=int(T >= 2)),
}


def before(*texts):
    """Put old texts back, the newest first."""
    for old in texts or (OLD_PASSIVES, BEFORE):
        now = dict(BUILDS)
        changed = {b: {T: dict(now[b](T), **old[b](T)) for T in range(1, 6)} for b in old}
        for b in old:
            BUILDS[b] = changed[b].__getitem__


# The fights the `beggars` test adds: one lone foe a Tier up, and nothing but bodies.
ODDS = {'Lone': [('legend', 1)], 'Horde': [('mob', 0, '', 8)] * 3 + [('std', 0)] * 2}
MIXED = {
    'Hard': [('elite', 0)] * 2 + [('std', 0)] * 3,
    'Deadly': [('legend', 0), ('std', 0), ('std', 0)],
    'Crowd': [('std', 0)] * 5 + [('mob', 0, '', 6)] * 2,
}


# Head of John for the opening, then Sword Souls for good (the pair to watch in `changers`).
SWITCH = {
    'Head of John, then Sword Souls': ('Head of John', 'Sword Souls, warded', False),
    'the same, every node of both': ('Head of John', 'Sword Souls, warded', True),
}
for _b, (_first, _then, _deep) in SWITCH.items():
    BUILDS[_b] = lambda T, a=_first, deep=_deep: BUILDS[a](T if deep else Shallow(T))


def switch(N=4000):
    """One switcher in a mixed party, against one who stays in either Form."""
    styles(N, tiers=(5,), only=['Head of John', 'Sword Souls, warded', 'Ki Rata, dodging'] + list(SWITCH))


def burnt(way):
    """An Aguray Mat build that starts the fight with half its maximum HP burned away already."""
    def build(T):
        b = way(T)
        return dict(b, soul=dict(b['soul'], burnt=True))
    return build


BUILDS['Aguray Mat, half burned'] = burnt(BUILDS['Aguray Mat'])


def souls(N=4000):
    styles(N, only=STYLES['Krayu Mat'] + ['Aguray Mat, half burned', 'Ki Rata, dodging', 'Cutting, every cut'])


ARCHERS = ['Shivering Arrow', 'Shivering Arrow, hasty', 'Shivering Arrow, patient']


def archers(N=3000):
    """Shivering Arrow at every Tier: let go when it pays, at once, or only at the top."""
    styles(N, tiers=(1, 2, 3, 4, 5), only=ARCHERS + ['Ki Rata, dodging'])


def clans(N=2500):
    """The Shadow Arts: all thirteen clans with the same stolen tricks, then no clan and no tricks.
    `clans long` puts five of them in fights where everyone has twice the HP."""
    styles(N, only=HIDDEN + STYLES['The Shadow Arts'] + ['Shadow Arts, no clan', 'Shadow Arts, no tricks', 'Ki Rata, dodging'])


HEADS = ['Head of John', 'Head of John, talking head', 'Head of John, once the body falls', 'the old Head of John']
BUILDS[HEADS[2]] = lambda T: dict(BUILDS['Head of John, talking head'](T), head=dict(BUILDS['Head of John, talking head'](T)['head'], dead=True))
BUILDS[HEADS[3]] = lambda T: dict(BEFORE['Head of John'](T), strike_st='Dazed' if T >= 3 else None, st_first=True)


def heads(N=3000):
    """Head of John at every Tier: both ways, the second with a head that dies when its body does, and the old tree."""
    styles(N, tiers=(1, 2, 3, 4, 5), only=HEADS)


def gems(N=4000):
    """Diamond Soul's two ways, against the usual share of foes with sorcery and against half of them."""
    for share in (0.1, 0.5):
        SORCERY[0] = share
        print(f'\nFoes with sorcery: {share:.0%}')
        styles(N, only=STYLES['Diamond Soul'])


def proud(N=2000):
    """Leisure Kicks: with and without silk and wine, and with the hands never out."""
    beggars(N, PROUD)


def flurries(N=2000):
    """Empty Palms: many palms or one great one, whichever fits, always one of them, or a single plain palm."""
    beggars(N, PALMS)


def beggars(N=2500, ways=()):
    """Invincible Heavy Crashing Wave, with and without drink and wealth, against few and many."""
    names = ['Bare engine'] + (list(ways) or BEGGARS + ['Ki Rata, dodging', 'Sword Souls, warded'])
    fights = list(MIXED) + list(ODDS)
    jobs = [(T, e, b, N, False) for T in range(1, 6) for b in names for e in fights]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    for T in range(1, 6):
        print(f"{f'== Tier {T}, gain':32s}" + ''.join(f'{e:>8s}' for e in fights) + '  mean of the first three')
        for b in names[1:]:
            g = [100 * (won[T, e, b, N, False] - won[T, e, 'Bare engine', N, False]) for e in fights]
            print(f'{b:32s}' + ''.join(f'{x:+8.1f}' for x in g) + f'{st.mean(g[:3]):+8.1f}', flush=True)


CARRIED = ['Pankrash', 'Empty Palms', 'Krayu Mat, twin soul', 'Pattram Sword Hand', 'Leisure Kicks', 'Invincible Heavy Crashing Wave',
           'Diamond Soul', 'Twenty Five Purities', 'Pilgrim Fist, pilgrim', 'Head of John']


def carrying(way):
    """Another fist style with Kindled Flesh as a second Form: light the fire, then an action to change
    to the first. +3 damage on top of the Form's own, the usual three meals, and none of the tree's other nodes."""
    def build(T):
        b = way(T)
        return dict(b, edge=b.get('edge', 0) + STRENGTH[0], furnace=dict(fuel=4, meals=3, carried=True))
    return build


for _b in CARRIED:
    BUILDS[_b + ', burning'] = carrying(BUILDS[_b])

DEMONS = ['Demon Flips the Cart', 'Demon Flips the Cart, no money for food', 'Demon Flips the Cart, starving', 'the old Demon Flips the Cart']
BUILDS[DEMONS[3]] = OLD_DEMON
HOME_DEMON = dict.fromkeys(DEMONS, 'Demon Flips the Cart')
HOME_DEMON.update({b + ', burning': next(s for s, ways in STYLES.items() if b in ways) for b in CARRIED})


def demons(N=2500):
    """Demon Flips the Cart: fed, poor and starving, at every Tier, in short fights and long ones."""
    names = ['Bare engine'] + DEMONS + ['Pattram Sword Hand', 'Ki Rata, dodging']
    jobs = [(T, e, b, N, False) + long for long in ((), ('long',)) for T in range(1, 6) for b in names for e in MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    for long in (), ('long',):
        print('== ' + ('long fights (twice the HP)' if long else 'usual fights') + ', gain at Tiers I to V' + ('' if long else f"; then Tiers III and V by fight ({', '.join(MIXED)})"))
        for b in names[1:]:
            g = {T: [100 * (won[(T, e, b, N, False) + long] - won[(T, e, 'Bare engine', N, False) + long]) for e in MIXED] for T in range(1, 6)}
            print(f'{b:42s}' + ''.join(f'{st.mean(g[T]):+7.1f}' for T in g) + ('' if long else '   |' + ''.join(f'{x:+6.0f}' for x in g[3]) + '   |' + ''.join(f'{x:+6.0f}' for x in g[5])), flush=True)


def carried(N=2500):
    """The fire lit in Kindled Flesh and carried into the other fist styles' Forms."""
    jobs = [(T, e, b, N, False) for T in (1, 3, 5) for b in ['Bare engine'] + [x + y for x in CARRIED for y in ('', ', burning')] for e in MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    print('== gain at Tiers I, III and V, then the same with the fire carried in')
    for b in CARRIED:
        print(f'{b:32s}' + '   |'.join(''.join(f"{st.mean(100 * (won[(T, e, x, N, False)] - won[(T, e, 'Bare engine', N, False)]) for e in MIXED):+7.1f}" for T in (1, 3, 5)) for x in (b, b + ', burning')), flush=True)


FELL = [0]  # how often the fighter being measured was down at the end, for `eyes`


# What each style lets you wear in its Form (styles.md#armour-in-a-form). ARMOUR_LIMIT=on, the default:
# everyone wears what suits their Path, or less if their style says so. off: as if there were no limits.
# most: everyone wears the heaviest armour their style allows, whatever their Path.
ARMOUR_LIMIT = os.environ.get('ARMOUR_LIMIT', 'on')
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../docs/rules/styles.md'), encoding='utf-8') as _f:
    LIMITS = {s.split('\n')[0].split(' {')[0].strip(): m.group(1) for s in _f.read().split('\n## ') if (m := re.search(r'^\*\*Armour:\*\* (None|Light|Any)\.', s, re.M))}
WEIGHTS = ['none', 'light', 'heavy']


def dressed(path, style):
    """The fight settings, with what a fighter of this Path and style wears."""
    top = {'None': 0, 'Light': 1}.get(LIMITS.get(style), 2)
    if ARMOUR_LIMIT == 'off' or (style is None and ARMOUR_LIMIT != 'most'):
        return TUNED
    wear = top if ARMOUR_LIMIT == 'most' else min(top, WEIGHTS.index(sim.DEFAULT_ARMOUR[path]))
    return dict(TUNED, armour=WEIGHTS[wear])


def mixed_cell(job):
    """How often a party with this build in it wins, whatever Path it's on and whoever the others are."""
    T, enc, build, N, bare, *long = job
    draw = random.Random(f'{T} {enc} {bare}')  # the same partners and seats for every build
    random.seed(str(job))
    CLASH[0] = True
    style = HOME.get(build) or HOME_DEMON.get(build) or next((s for s, ways in STYLES.items() if build in ways), 'Invincible Heavy Crashing Wave' if build in BEGGARS else 'Leisure Kicks' if build in PROUD else 'Empty Palms' if build in PALMS else 'The Shadow Arts' if build.startswith('Shadow Arts') else 'Shivering Arrow' if build in ARCHERS else 'Head of John' if build in HEADS else 'Sword Souls' if build in SWITCH else 'Krayu Mat' if build in BUILDS and 'soul' in BUILDS[build](5) else None)
    others, won = list(STYLES), 0
    for _ in range(N):
        seats = draw.sample(list(PATHS), 4)
        four = [draw.choice(STYLES[s]) for s in draw.sample(others, 4)]
        mates = [b for b in four if b not in STYLES.get(style, ())][:3]
        pcs = [pc(p, T, dressed(p, style if i == 0 else next((s for s, ways in STYLES.items() if b in ways), None)), BUILDS[b](T)) for i, (p, b) in enumerate(zip(seats, [build] + (['Bare engine'] * 3 if bare else mates)))]
        if build in SWITCH:  # opens in one Form and settles in the other
            c, (a, b, deep) = pcs[0], SWITCH[build]
            c.forms, c.plan, c.now, c.left, c.changes = [BUILDS[a](T if deep else Shallow(T)), BUILDS[b](T)], plan_opener, 0, {}, 0
            c.raw_armor = sim.pc(c.path, T, dressed(c.path, style)).Armor
        me = pcs[0]
        draw.shuffle(pcs)  # a hero always goes first, but not always the same one
        for i, p in enumerate(pcs):
            p.team = pcs
            if p.m.get('party_flame0'):
                for q in pcs[:i] + pcs[i + 1:]:
                    q.F += 1  # Dance at the Crossroads
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in (MIXED.get(enc) or ODDS[enc])]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        for u in pcs + foes if long else []:  # a long fight: everyone has twice the HP
            u.HP, u.maxHP = 2 * u.HP, 2 * u.maxHP
            if u.mob is not None:
                u.mob *= 2
        rr = fight_b(pcs, foes, TUNED)
        won += rr[1] is True
        STAT['rounds'] += rr[0]
        STAT['fights'] += 1
        STAT['ever'] += getattr(me, 'air', 9) <= 0
        FELL[0] += not me.alive()
    return won / N


# One way to play each style that the lore gives a shape, and the ways that rank just below Ki Rata.
SHAPED = ['Flying Snow', 'Ki Rata, dodging', 'Cutting, every cut', 'Sword Law, splitting', 'Pattram, cleaving', 'Sword Souls, warded',
          'Pankrash', 'Twenty Five Purities', 'Demon Flips the Cart', 'Empty Palms', 'Invincible Heavy Crashing Wave', 'Diamond Soul']


# The same XP spent deep or wide (styles.md#always-on). A dipper stops at its own style's Tier III
# nodes (Tier I to II ones at Tier III) and spends the rest on passives from other trees, each of
# which costs its Form too: the ones that never depend on a weapon, and that suit any fighter.
# Never Step Back, Vagrant in a Barrel, Old Shell, Steaming Body, Mendicant's Body, First Blood,
# Skin Turns Blades, Knees and Jabs, Death Poetry. (Train Until You Vomit was here until it stopped giving HP.)
WIDE = {
    "other styles' defences": lambda T: dict(vig0=1, blood_vig=1, blood_less=1, flame0=1, skin=0.5, skin_off=1, skin_guard=1,
                               **{'def': 2 if T >= 5 else 1}, **(dict(miss_flame=1, drop_flame=2) if T >= 5 else {})),
    # Clean Line, Naked Instrument, Death Poetry and Drink the Fire, Taste, Scent of Blood, Thought Is
    # Slower, First Blood, Old Shell, Part Flesh or Iron Wrist.
    "other styles' attacks": lambda T: dict(edge=1, line=1, bloodied_hit=1, first_boon=1, flame0=1, pen=1, vig0=1,
                              drop_flame=5 if T >= 5 else 2),
    # What the first list was with the old texts: seven times the same HP, four times the same Flame, and more Defense for crowds.
    'the same, old texts': lambda T: dict(hp_t=6 if T >= 5 else 4, flame0=3 if T >= 5 else 2, skin=0.5, skin_off=4, many=True,
                                    **{'def': 2 if T >= 5 else 1}, **(dict(miss_flame=3) if T >= 5 else {})),
}
BEST = ('skin', 'skin_off')


class Depth(int):
    """A Tier's numbers with only the nodes a style has two Tiers below."""
    def __ge__(self, other): return int(self) - 2 >= other
    def __lt__(self, other): return int(self) - 2 < other


def widened(base, dip):
    def build(T):
        m = dict(BUILDS[base](Depth(T)))
        for k, v in (WIDE[dip](T) if dip else {}).items():
            old = m.get(k, 0)
            m[k] = max(old, v) if k in BEST or isinstance(v, bool) else old + v
        return m
    return build


HOME = {}  # which style a build made on the fly belongs to
for _s, _ways in STYLES.items():
    for _b in _ways:
        for _d in [None] + list(WIDE):
            BUILDS[f'{_b} | {_d}'], HOME[f'{_b} | {_d}'] = widened(_b, _d), _s


def wide(N=2500):
    """One fighter in a mixed party who goes deep in a style, against one who spends the same XP on
    other styles' passives instead: how much more often the party wins than with no style in the seat."""
    names = ['Sword Law', 'Pankrash', 'Empty Palms', 'Krayu Mat, twin soul', 'Pattram Sword Hand', 'Head of John', 'Demon Flips the Cart',
             'Twenty Five Purities', 'Sword Souls, warded', 'Murderous Blade', 'Pilgrim Fist, pilgrim', 'Cutting, every cut', 'Ki Rata, dodging']
    ways = [None] + list(WIDE)
    jobs = [(T, e, b, N, False) for T in (3, 5) for e in MIXED
            for b in ['Bare engine'] + names + [f'{n} | {d}' for n in names if n != 'Ki Rata, dodging' for d in ways]]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    for T in (3, 5):
        gain = lambda b: 100 * st.mean(won[T, e, b, N, False] - won[T, e, 'Bare engine', N, False] for e in MIXED)
        print(f"{f'== Tier {T}, gain':28s}" + ''.join(f'{h:>26s}' for h in ['deep', 'nothing more'] + list(WIDE)))
        rows = [[gain(n)] + [gain(f'{n} | {d}') for d in ways] for n in names if n != 'Ki Rata, dodging']
        for n, r in zip(names, rows):
            print(f'{n:28s}' + ''.join(f'{x:+26.1f}' for x in r))
        print(f"{'mean':28s}" + ''.join(f'{st.mean(c):+26.1f}' for c in zip(*rows)))
        print(f"{'Ki Rata, dodging':28s}{gain('Ki Rata, dodging'):+26.1f}", flush=True)


def shapes(N=1500, ways=SHAPED, tiers=(1, 2, 3, 4, 5)):
    """The same gain at every Tier, in fights of the usual length and in long ones."""
    names = ['Bare engine'] + ways
    jobs = [(T, e, b, N, False) + long for long in ((), ('long',)) for T in tiers for b in names for e in MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    for long in (), ('long',):
        print('== ' + ('long fights (twice the HP)' if long else 'usual fights') + ', gain at Tiers ' + ', '.join(map(str, tiers)))
        for b in ways:
            print(f'{b:32s}' + ''.join(f"{100 * st.mean(won[(T, e, b, N, False) + long] - won[(T, e, 'Bare engine', N, False) + long] for e in MIXED):+7.1f}" for T in tiers), flush=True)


def styles(N=4000, tiers=(3, 5), only=None, bare=False):
    """Every style, one fighter of it with three of the others: how much more often the party
    wins than with a fighter who has no style at all in the same seat."""
    names = ['Bare engine'] + [b for ways in list(STYLES.values()) + [list(SWITCH) + HEADS[2:] + ARCHERS[1:] + HIDDEN + ['Shadow Arts, no clan', 'Shadow Arts, no tricks'] + ['Aguray Mat, half burned'] if only else []] for b in ways if not only or b in only]
    jobs = [(T, e, b, N, bare) for T in tiers for b in names for e in MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(mixed_cell, jobs, 1)))
    gain = {}
    for b in names:
        for T in tiers:
            gain[b, T] = st.mean(won[T, e, b, N, bare] - won[T, e, 'Bare engine', N, bare] for e in MIXED)
    print(f"{'one of the build + three ' + ('bare' if bare else 'other styles'):40s} mean gain | " + ' | '.join(f"T{T} gain, {'/'.join(MIXED)}" for T in tiers))
    for b in sorted(names, key=lambda b: -st.mean(gain[b, T] for T in tiers)):
        print(f'{b:40s} {100 * st.mean(gain[b, T] for T in tiers):+5.1f} | ' + ' | '.join(
            f'{100 * gain[b, T]:+5.1f}  ' + ' '.join(f'{won[T, e, b, N, bare]:4.0%}' for e in MIXED) for T in tiers), flush=True)
    return gain


def key_cell(job):
    """mixed_cell, for one fighter who still has their keystones' old bonuses, or doesn't; nobody else has them."""
    keyed, cell = job
    style = next(s for s, ways in STYLES.items() if cell[2] in ways)
    now = {b: BUILDS[b] for b in STYLES[style] if b in KEYED}
    if keyed:
        BUILDS.update({b: KEYED[b] for b in now})
    try:
        return mixed_cell(cell)
    finally:
        BUILDS.update(now)


def keystones(N=2000, tiers=(4, 5)):
    """What each style lost on 30 December 2026, when keystones stopped adding to the Form: one fighter in a
    mixed party, with the old bonuses and without."""
    names = [b for ways in STYLES.values() for b in ways]
    jobs = [(keyed, (T, e, b, N, False)) for T in tiers for b in names for e in MIXED for keyed in (True, False)]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(key_cell, jobs, 1)))
    bare = {T: st.mean(mixed_cell((T, e, 'Bare engine', N, False)) for e in MIXED) for T in tiers}
    mean = lambda keyed, T, b: st.mean(won[keyed, (T, e, b, N, False)] for e in MIXED)
    print(f"{'party wins, with one of the build':40s} | " + ' | '.join(f'T{T}: with, without, change; over no style' for T in tiers))
    for b in sorted(names, key=lambda b: mean(False, tiers[-1], b) - mean(True, tiers[-1], b)):
        print(f'{b:40s} | ' + ' | '.join(f'{100 * mean(True, T, b):5.1f} {100 * mean(False, T, b):5.1f} {100 * (mean(False, T, b) - mean(True, T, b)):+5.1f}  {100 * (mean(False, T, b) - bare[T]):+5.1f}' for T in tiers))


def eye_cell(job):
    LOOK[0], FELL[0] = job[0], 0
    return mixed_cell(job[1:]), FELL[0] / job[4]


def eyes(N=4000, tiers=(1, 3, 5)):
    """Twenty Five Purities in a mixed party: always looking as clearly as that, or choosing every
    turn. How much more often the party wins, and how often the fighter is down at the end."""
    ways = [('Bare engine', None)] + [(b, look) for b in STYLES['Twenty Five Purities Path'] for look in (0, 1, 2, 3, None)]
    jobs = [(look, T, e, b, N, False) for b, look in ways for T in tiers for e in MIXED]
    with Pool() as pool:
        got = dict(zip(jobs, pool.map(eye_cell, jobs, 1)))
    print(f"{'one in a mixed party: gain, down':40s} Clarity | " + ' | '.join(f'T{T}'.center(11) for T in tiers))
    for b, look in ways:
        print(f"{b:40s} {'chosen' if look is None else look:>7} | " + ' | '.join(
            f'{100 * st.mean(got[look, T, e, b, N, False][0] - got[None, T, e, "Bare engine", N, False][0] for e in MIXED):+5.1f}'
            f' {st.mean(got[look, T, e, b, N, False][1] for e in MIXED):5.0%}' for T in tiers))


def crowds(N=1500):
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(CROWDS))
        for b in BUILDS:
            cells = [run(T, e, b, N) for e in CROWDS.values()]
            print(f'{b:28s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))


FOCUS = {None: 'no Dazing', 'gambit': 'Daze instead of a Strike', 'free': 'Daze on top of a Strike'}


def focus_cell(job):
    T, b, how, mx, N = job
    BUILDS['Ki Rata, no concentration rule'] = lambda T: dict(BUILDS['Ki Rata, later fights'](T), focus=False)
    BUILDS["Ki Rata, with Monk's Silence"] = lambda T: dict(BUILDS['Ki Rata, later fights'](T), hold_focus=True)
    BUILDS['Ki Rata, dodging, no concentration rule'] = lambda T: dict(BUILDS['Ki Rata, dodging'](T), focus=False)
    BREAKERS[0] = how
    return run(T, ENCOUNTERS['Deadly: Legend + 1 standard'], b, N, mixed=mx)[0]


def focus(N=4000):
    """What Ki Rata's total concentration costs when foes can Daze: Deadly wins,
    with the rule and without it, for four of the build / one in a bare party."""
    from multiprocessing import Pool
    names = ['Pattram Sword Hand', 'Ki Rata, no concentration rule', 'Ki Rata, later fights', "Ki Rata, with Monk's Silence",
             'Ki Rata, dodging, no concentration rule', 'Ki Rata, dodging']
    jobs = [(T, b, how, mx, N) for T in (3, 5) for b in names for how in FOCUS for mx in (False, True)]
    with Pool() as p:
        won = dict(zip(jobs, p.map(focus_cell, jobs, 1)))
    for T in (3, 5):
        print(f'== Tier {T}, Deadly   ' + ' | '.join(FOCUS.values()))
        for b in names:
            print(f'{b:40s} ' + ' | '.join(' / '.join(f'{won[T, b, how, mx, N]:4.0%}' for mx in (False, True)) for how in FOCUS))


if __name__ == '__main__':
    import sys
    if 'oldflame' in sys.argv:  # upgrades that gave a little Flame
        LESS_FLAME[0] = False
        sys.argv.remove('oldflame')
    if sys.argv[1:] == ['crowds']:
        crowds()
        sys.exit()
    if sys.argv[1:] == ['keystones']:
        keystones()
        sys.exit()
    if sys.argv[1:2] == ['styles']:
        if 'before' in sys.argv:
            before()
        if 'passives' in sys.argv:  # before every passive was always on
            before(OLD_PASSIVES)
        styles(bare='bare' in sys.argv)
        sys.exit()
    if sys.argv[1:] == ['wide']:
        wide()
        sys.exit()
    if sys.argv[1:2] == ['shapes']:
        if 'before' in sys.argv:
            before()
        shapes()
        sys.exit()
    if sys.argv[1:2] == ['switch']:
        if 'before' in sys.argv:
            before()
        switch()
        sys.exit()
    if sys.argv[1:] == ['eyes']:
        eyes()
        sys.exit()
    if sys.argv[1:] == ['proud']:
        proud()
        sys.exit()
    if sys.argv[1:] == ['palms']:
        flurries()
        sys.exit()
    if sys.argv[1:] == ['beggars']:
        beggars()
        sys.exit()
    if sys.argv[1:] == ['demons', 'carried']:
        carried()
        sys.exit()
    if sys.argv[1:] == ['demons']:
        demons()
        sys.exit()
    if sys.argv[1:] == ['souls']:
        souls()
        sys.exit()
    if sys.argv[1:] == ['archers']:
        archers()
        sys.exit()
    if sys.argv[1:] == ['clans', 'long']:
        shapes(1200, [f'Shadow Arts, {c}' for c in ('Viper', 'Centipede', 'Toad', 'no clan', 'no tricks')], (1, 3, 5))
        sys.exit()
    if sys.argv[1:2] == ['clans']:
        if 'before' in sys.argv:  # only the two builds of STYLES change
            before()
        clans()
        sys.exit()
    if sys.argv[1:] == ['heads']:
        heads()
        sys.exit()
    if sys.argv[1:] == ['gems']:
        gems()
        sys.exit()
    if sys.argv[1:] == ['focus']:
        focus()
        sys.exit()
    if sys.argv[1:] == ['doctors']:
        doctors()
        sys.exit()
    if sys.argv[1:] == ['cursed']:
        cursed(3000)
        beasts()
        sys.exit()
    if sys.argv[1:] == ['riders']:
        riders()
        sys.exit()
    if sys.argv[1:2] == ['angels']:
        angels(*map(int, sys.argv[2:]))
        sys.exit()
    if sys.argv[1:] == ['changers']:
        changers()
        sys.exit()
    if sys.argv[1:] == ['companions']:
        worth()
        companions()
        sys.exit()
    if sys.argv[1:] == ['pilgrims']:
        pilgrims()
        sys.exit()
    if sys.argv[1:] == ['gunfighters']:
        gunfighters()
        sys.exit()
    if sys.argv[1:] == ['attributes']:
        attributes()
        sys.exit()
    if sys.argv[1:] == ['combos']:
        combos()
        sys.exit()
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(pick))
        for b in BUILDS:
            cells = [run(T, ENCOUNTERS[e], b, 1500) for e in pick]
            print(f'{b:28s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
        print('  one of the build + three bare characters:')
        for b in BUILDS:
            cells = [run(T, ENCOUNTERS[e], b, 1500, mixed=True) for e in pick]
            print(f'  {b:26s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
