"""Discipline win rates: the test the 75% target is measured with (docs/rules/playtest.md, "The Discipline win-rate test").

Every party has one Discipline of each Path, which makes 256 parties. Each Discipline of a Path plays with
all 64 mixes of the other three Paths' Disciplines, through the same Hard and Deadly fights at every Tier,
with several builds and with both table parties' characters (tree, attributes, gear) in every seat. The four
Disciplines of a Path meet the same teammates, foes and dice in the same order, so they can be compared.

The teammates are frozen: they come from teammates.json, a saved copy of their builds and of the settings
in table.TUNE, so reworking one Path doesn't move another Path's numbers. Save a new copy only when a whole
Path is finished. What the copy can't hold is the code that plays them: a change to it, or to the foes,
moves everyone. Each run replays a few set fights between the saved teammates to say if that has happened.

Run: python3 tools/combat-sim/winrates.py [Path or Discipline ...] [--fights N]   (win rates; default all, 25,600 fights each)
     python3 tools/combat-sim/winrates.py builds [Discipline ...]      (what each build holds)
     python3 tools/combat-sim/winrates.py gaps [Discipline ...]        (abilities, talents and masteries the fights leave out)
     python3 tools/combat-sim/winrates.py uses [Discipline ...]        (how often each ability comes up in a fight)
     python3 tools/combat-sim/winrates.py repeat K [Discipline ...]    (K separate runs, to check the stated error)
     python3 tools/combat-sim/winrates.py save "why"                   (freeze the teammates as they are now)

--no-trees takes the martial trees and spells off everyone, teammates too, to compare the Disciplines by
themselves. Everyone wins less that way, so the foes are eased by the same share for all sixteen (--ease, the
share of their HP and mob bodies they keep). These numbers are for ranking, not for the 75% target.

To try a rule change, set it as usual: TUNE=one_cut=round python3 tools/combat-sim/winrates.py Edge

When a rework changes a setting in table.TUNE (or adds one), list it in SINCE_SAVED below with its Path and
the value before, so that the frozen teammates keep the old one. When it adds or changes an ability, update
PLAYS. After `save`, empty SINCE_SAVED in the same commit.
"""
import argparse
import itertools
import json
import math
import os
import random
import re
import statistics as st
from collections import Counter, defaultdict
from multiprocessing import Pool

import disciplines
import table
from disciplines import DISCIPLINES, PATHS

HERE = os.path.dirname(os.path.abspath(__file__))
COPY = os.path.join(HERE, 'teammates.json')
TARGET, GIVE = 75, 2  # Ethan, December 2026
FIGHTS = 25600
PATH_OF = {d: p for p in PATHS for d in DISCIPLINES[p]}
ENV = {kv.split('=')[0] for kv in os.environ.get('TUNE', '').split(',') if '=' in kv}
# the table kits carry Parting Cut, which the fights never use, unless this is set
if 'through_many' not in ENV:
    table.TUNE['through_many'] = 'line'
LIVE = dict(table.TUNE)

# {setting: (its Path, or 'all' for a rule everyone shares; its value before)}, for changes since the copy was saved
SINCE_SAVED = {'hands': ('all', ''), 'cant_parry': ('Art', False), 'foe_mages': ('all', ''), 'area_mobs': ('Art', 'half'), 'race': ('all', ''), 'perks': ('all', False), 'edge_dmg': ('Edge', 1), 'law_gain': ('Iron', 'base'), 'arrest_cost': ('Iron', 0), 'staff_on': ('Iron', 'ally'), 'staff_hurt': ('Iron', 'T'), 'law_shield': ('Iron', 'armor'), 'law_from': ('Iron', 'first'), 'wound_boon': ('Iron', 1), 'wound_guard': ('Iron', 0), 'wound_guard_a': ('Iron', 0), 'shrug_one': ('Iron', False), 'wound_open': ('Iron', 0.5), 'wound_bind': ('Iron', 4), 'grit_cost': ('Iron', 1), 'knight_sig': ('Iron', 'heaven'), 'paid_cap': ('Iron', 3), 'paid_base': ('Iron', 0), 'paid_when': ('Iron', 'T'), 'paid_bleed': ('Iron', True), 'wall_press': ('Iron', 'defense'), 'recite': ('Iron', 'choice'), 'trance': ('Iron', 'damage'), 'trance_halo': ('Iron', 3), 'lone_wall': ('Iron', False),
               'challenge_dmg': ('Edge', 0), 'counter_guard': ('Edge', False), 'riposte': ('Edge', 'free'),
               'unst_vigor': ('Iron', 0), 'way_vigor': ('Iron', 0), 'trample': ('Iron', 'rush'), 'wreck_cost': ('Iron', 2), 'wreck_dmg': ('Iron', 'half'), 'fed_armor': ('Iron', True), 'fed_dmg': ('Iron', 1), 'tenets_cut': ('Iron', 'half'), 'judgment': ('Iron', 'tier'), 'jugg_shake_strike': ('Iron', True), 'hide': ('Iron', 'armor'), 'wreck_push': ('Iron', False), 'quake_dmg': ('Iron', 'tier'), 'quake_lone': ('Iron', False), 'law_halo': ('Iron', 3),
               'swat_cost': ('Breath', 2),
               'corona_ally': ('Breath', True), 'corona_dmg': ('Breath', 0), 'wash_ally': ('Breath', 'base'), 'martyr_ally': ('Breath', 'base'),
               'prayer_dmg': ('Breath', 0), 'bless_dmg': ('Breath', 0), 'bless_share': ('Breath', 'all'), 'stool_ally': ('Breath', True), 'stool_dmg': ('Breath', 0),
               'lesson_a': ('Breath', 'student'), 'master_dmg': ('Breath', 0),
               'collide_daze': ('Iron', 'always'), 'edge_daze': ('Edge', 'always'), 'bottle_daze': ('Breath', 'always'),
               'tree_statuses': ('all', 'always'),
               'rescue': ('all', 'breath'), 'art_will': ('Art', ''), 'white_def': ('Art', 0), 'white_shades': ('Art', 1),
               'cut_tier': ('Art', ''), 'cut_talents': ('Art', False), 'writhe': ('Art', 'always'), 'slow_daze': ('Art', 'always'), 'salt_weak': ('Art', 'always'),
               'paper_cost': ('Art', 3), 'burn_cost': ('Art', 2), 'lovely_allies': ('Art', True), 'body_hp': ('Breath', 0), 'beast_move': ('Edge', 1), 'pack_dmg': ('Edge', 1),
               'crew_size': ('Iron', 5), 'example_flame': ('Iron', 3), 'him_loyal': ('Iron', True), 'lieut_turns': ('Iron', 2), 'lieut_hp': ('Iron', 'two'), 'lieut_fee': ('Iron', 0), 'lieut_left': ('Iron', 99), 'hands_cost': ('Iron', 2), 'lieut_acts': ('Iron', 0), 'hands_cut': ('Iron', 'half'), 'crew_thr': ('Iron', 'tier'),
               'words': ('Art', 'half'), 'words_reset': ('Art', 'max'), 'silk_dmg': ('Art', 0), 'double_a': ('Art', 'two'), 'lie_mastery': ('Art', 'both'), 'dragon_cost': ('Breath', 0),
               'rally_cost': ('Iron', 0), 'rally_limit': ('Iron', 'fight'), 'fist_dmg': ('Art', 'half'), 'fist_burst': ('Art', 3), 'fist_mastery': ('Art', 'half'), 'command': ('Art', 'boon'),
               'ground': ('Iron', False), 'ground_spot': ('Iron', 'near'), 'ground_wait': ('Iron', 'first')}

# What the fights play of each Discipline: {ability: talents and mastery (M) that do something}. Everything
# else on the Discipline's list is a gap. An ability marked '-' is played but comes up in fewer than one
# in ten of the fights it is held in (`uses`): builds only take it once they've run out of others.
PLAYS = {
    'Belligerent Knight': {'Bloody Charge': 'ABM', 'Grit Teeth': 'ABM', 'Open Wound': 'ABM', 'Blood for Blood': 'ABM',
                           "Knight's Fury": 'ABM', 'Shrug It Off': 'ABM', 'Roar': 'ABM', 'Headlong': '-AM'},
    'Wall of Throne': {'Plant the Staff': 'ABM', 'Shield Wall': 'ABM', 'Judgment': 'ABM', 'Arrest': 'ABM', 'Sworn Ground': 'ABM',
                       'Recite the Law': 'ABM', 'Vigilance': '-M', 'Hold the Gate': 'ABM'},
    'Juggernaut': {'Momentum': 'AM', 'Collide': 'ABM', 'Rolling Thunder': 'BM', 'Wrecking Ball': 'AB', 'Brace': '-AB', 'Grab and Throw': 'ABM', 'Trample': 'ABM'},
    'The Boss': {'Get Him!': 'A', 'Meat Shield': 'A', 'Make an Example': 'AM', 'Swarm': '', 'Rally': 'AM', 'Hands Off My Crew': 'ABM', "You'll Pay for That": 'ABM', 'Lieutenant': 'M'},
    'Cutter': {'Draw and Cut': 'M', 'Read the Line': 'A', 'Through Many': 'B', 'Edge Sense': '', 'Still Mind': '-AB', 'Cut the Arrow': '-'},
    'The Hunter': {'Trap': 'ABM', 'Deadly Trap': 'ABM', 'Drive the Prey': '-ABM', 'Pack Tactics': 'ABM', 'Snarl': 'ABM',
                   'Bring It Down': '-ABM', 'Harry': 'AB'},
    'Shadeside Knife': {'Backstab': 'AM', 'Poisoned Knife': 'A', 'Slip Away': 'AB', 'Mark the Throat': 'M', 'Many Knives': 'M', 'Smoke Bomb': '-'},
    'Duellist': {'Parry': 'ABM', 'Next Challenger': 'A', 'Lunge': 'ABM', 'Bind the Blade': 'ABM', 'Feint Master': 'ABM'},
    'Iron Monk': {'Bottle to the Head': '', 'Iron Body': 'A', 'Mockery': '', 'Drunken Stagger': 'A', 'Humble': '', 'Hundred Fists': '', 'Raining Wine': 'ABM'},
    'Halo-Bearer': {'Burn Bright': 'AM', 'Shelter in Light': 'A', 'Vigor Wash': 'ABM', 'Flame Lance': '', 'Rekindle': 'ABM', 'Blaze of Glory': 'ABM'},
    'Atru Mystic': {'Curse': '-B', 'Contradiction': 'AM', 'Litany': 'AB', 'Martyrdom': 'ABM', 'Hold Both': '', 'Blessing': 'ABM', 'Sanctuary': 'A'},
    'The Master': {'Swat Flies': 'BM', 'Lesson by Pain': 'AB', 'Impatient': 'B', 'Second Student': 'ABM', 'Deep Root': 'A', 'Dragon Swallows the Mountain': '-'},
    'White Hand': {'Blink Strike': 'A', 'Haste': 'BM', 'Fold Away': 'BM', 'Slow Time': 'B', 'Space Cut': 'B', 'Pocket of Now': '-'},
    'Word-Smith': {'BURN': 'B', 'Command Presence': 'A', 'BREAK': 'A', 'Echo': '-AM', 'Shout Down': '-', 'Hoarse': '-ABM', 'Ringing Voice': '-M'},
    'Red Hand': {'Stone Fist': 'AM', 'Shape Weapon': '', 'Paper Soldiers': 'A', 'Melt Armour': '-B', 'Turn to Salt': 'A'},
    'The Refined': {'Lovely Lie': 'AM', 'Whisper Doubt': 'A', 'Bend the Mind': 'A', 'Double': 'A', 'Pact': 'B', 'Contract': 'B'},
}

# abilities the fights count under another name, and always-on ones they don't count
COUNTED_AS = {'Next Challenger': 'Challenge (new)', 'Feint Master': 'Feint', 'Double': 'Double (summon)',
              'Trap': 'Trap (sprung)', 'Deadly Trap': 'Deadly Trap (hits)'}
UNCOUNTED = {'Edge Sense', 'Poisoned Knife', 'Mark the Throat', 'Rolling Thunder', 'Sworn Ground', 'Lieutenant', 'Swarm', 'Iron Body', 'Burn Bright',
             'Blaze of Glory', 'Second Student', 'Impatient', 'Deep Root', 'Shape Weapon', 'Command Presence', 'Humble'}


def listed():
    """{Discipline: its abilities in order} from disciplines.md, and those that can't be taken before Tier II."""
    txt = open(os.path.join(table.ROOT, 'disciplines.md')).read()
    out, late, active = {}, set(), set()
    for sec in re.split(r'^### ', txt, flags=re.M)[1:]:
        name = sec.split('\n')[0].strip()
        rows = re.findall(r'^\| \*\*([^*]+)\*\* \| ([^|]*)\|', sec, re.M)
        out[name] = [a for a, _ in rows]
        late |= {a for a, kind in rows if 'from rung 2' in kind}
        active |= {a for a, kind in rows if kind.startswith(('Active', 'Gambit'))}
    return out, late, active


LISTED, LATE, ACTIVE = listed()


# ------------------------------------------------------------ builds

def builds(disc):
    """The Discipline's builds: each ability leads two of them, so all are held equally often at every Tier,
    and each played talent takes turns. A build is (abilities in the order taken, {ability: talent}, mastery order)."""
    plays = PLAYS[disc]
    main = [a for a in plays if '-' not in plays[a]]
    rare = [a for a in plays if '-' in plays[a]]
    out = []
    for turn in (0, 1):
        for i in range(len(main)):
            order = main[i:] + main[:i] + rare
            pick = {}
            for j, a in enumerate(plays):
                ts = [t for t in plays[a] if t in 'AB']
                if ts:
                    pick[a] = ts[(i + j + turn) % len(ts)] if len(ts) > 1 else ts[0]
            out.append((order, pick, i + turn))
    return out


def held(disc, build, T):
    """[(ability, talent or '', mastered)] at Tier T: Tier + 1 abilities, talents from Tier II, one mastery from Tier IV."""
    order, pick, turn = build
    take = [a for a in order if T > 1 or a not in LATE][:T + 1]
    can = [a for a in take if 'M' in PLAYS[disc][a]]
    can = [a for a in can if '-' not in PLAYS[disc][a]] or can
    best = can[turn % len(can)] if can and T >= 4 else None
    return [(a, pick.get(a, '') if T > 1 else '', a == best) for a in take]


def hero(body, disc, T, build):
    """The character body makes with Discipline disc and this build of it: the tree, attributes and gear stay."""
    u = disciplines.seat(body, disc)(T)
    has = lambda f: f in u.feats
    # numbers the table kits write into the character
    if has('Iron Body'):
        u.Armor -= 2
    if has('Iron Hide'):
        u.Armor -= 1
    if has('Deep Root'):
        u.Armor -= 2
    if has('Burn Bright mastery'):
        u.halo = 1 if u.attrs[3] >= 3 else 0
    if has('Stone Fist'):
        u.reach = 1
    names = set(LISTED[disc]) | {'Parting Cut', 'Iron Hide', 'Belligerent Oath', 'Oath of Service'}
    for f in [f for f in u.feats if re.sub(r' (mastery|A|B)$', '', f) in names]:
        del u.feats[f]
    acts = []
    for a, talent, best in held(disc, build, T):
        table.give(u, a, *([f'{a} {talent}'] if talent else []), *([f'{a} mastery'] if best else []))
        if a in ACTIVE:
            acts.append(a)
        if a == 'Iron Body':
            u.Armor += 2 if talent else 1
        if a == 'Rolling Thunder' and table.TUNE['hide'] == 'armor':  # Iron Hide
            u.Armor += 2 if best else 1
        if a == 'Deep Root':
            u.Armor += 2 if talent else 1
        if a == 'Burn Bright' and best:
            u.halo += 3
        if a == 'Stone Fist':
            u.reach = 3 if talent else 2
    if T == 1:  # a new hero's XP went on the tree, so there are no talents anywhere yet
        for f in [f for f in u.feats if re.search(r' [AB]$', f)]:
            del u.feats[f]
        table.give(u, 'no talents')
    if has('Ringing Voice'):  # its Words reach Long
        u.reach = 3
    if has('Hoarse B'):
        u.will = 3
    if not TREES:
        no_trees(u)
        u.feats.pop('Bottle mastery', None)  # the kit's, not one this build holds
    if has('Iron Body'):
        u.maxHP += int(table.TUNE['body_hp']) * T
        u.HP = u.maxHP
    u.loadout = (acts + [x for x in u.loadout if x not in names])[:6]
    return u


# ------------------------------------------------------------ without trees

TREES = True    # --no-trees sets it to False
EASE = 1.0      # the share of their HP and bodies the foes keep
NO_TREE_EASE = 0.83  # what --no-trees uses when --ease isn't given: it put the sixteen at 76% on average (December 2026)

# What stays without a tree or bought Words: Origins, weapon tags, and what the Art Path and the Word-Smith's
# core trait give for free (one subject, its colour's Form, and for the Word-Smith Cut and Bind).
KEEPS = {'no talents', 'Piercing', 'Balanced'}
FREE_ART = {'White Hand': {'Divided Self'}, 'Red Hand': {'Command Matter'}, 'The Refined': {'Voice of Command', 'Exquisite'},
            'Word-Smith': {'Voice of Command', 'PERISH', 'FALL'}}


def no_trees(u):
    """Take a character's martial tree or spells off, with the numbers they wrote into it. The Discipline, attributes and gear stay."""
    keep = KEEPS | FREE_ART.get(u.disc, set())
    if u.disc == 'Iron Monk':
        keep = keep | {'Bottle mastery'}  # table.py's name for the mastery of Bottle to the Head
    for f in [f for f in u.feats if f not in keep and not disciplines.own(f, u.disc)]:
        del u.feats[f]
    u.loadout = [x for x in u.loadout if x in keep or disciplines.own(x, u.disc)]
    plain = table.base_pc(u.name, u.path, u.T, u.attrs, u.weapon, u.armour, u.origin)
    for k in ('Edge', 'F', 'HP', 'maxHP', 'vig', 'vigmax'):  # no Discipline changes these before the fight
        setattr(u, k, getattr(plain, k))
    if u.disc == 'The Refined':
        u.Edge += table.TUNE['silk_dmg']  # Platinum Silk
    u.perks = plain.perks
    if not u.has('Burn Bright mastery'):
        u.halo = plain.halo
    if u.disc == 'White Hand' or u.disc == 'Red Hand' and not u.has('Stone Fist'):
        u.reach = 0  # their spells reached Short
    u.no_tree = True
    return u


# ------------------------------------------------------------ the frozen teammates

def bodies(path):
    return [table.PARTIES[p][PATHS.index(path)] for p in ('templates', 'custom')]


def pack(u):
    """A character as plain data: everything that differs from a blank one."""
    blank = table.U('', '', 0, 0, 0, 0, 0, 0, 0).__dict__
    return {k: list(v) if isinstance(v, tuple) else v for k, v in u.__dict__.items() if k not in blank or blank[k] != v}


def unpack(d):
    u = table.U('', '', 0, 0, 0, 0, 0, 0, 0)
    for k, v in d.items():
        setattr(u, k, tuple(v) if k in ('attrs', 'line') else dict(v) if isinstance(v, dict) else list(v) if isinstance(v, list) else v)
    return u if TREES else no_trees(u)


def load_copy():
    with open(COPY) as f:
        return json.load(f)


def save_copy(why):
    units = {}
    for path in PATHS:
        for b, body in enumerate(bodies(path)):
            for d in DISCIPLINES[path]:
                for T in range(1, 6):
                    units[f'{d}|{b}|{T}'] = pack(disciplines.seat(body, d)(T))
    copy = {'saved': why, 'tune': LIVE, 'units': units}
    copy['check'] = check_fights(copy)
    with open(COPY, 'w') as f:
        json.dump(copy, f, indent=0, sort_keys=True)
        f.write('\n')
    print(f'Saved the 16 Disciplines as teammates: {why}. They win {copy["check"]["won"]} of {copy["check"]["fights"]} check fights.')


def settings(copy, path):
    """table.TUNE for testing one Path: the saved settings, with what has changed for this Path or for everyone."""
    out = dict(LIVE)
    for k in sorted(set(LIVE) | set(copy['tune'])):
        if k in ENV or k not in LIVE or k in copy['tune'] and copy['tune'][k] == LIVE[k]:
            continue
        if k not in SINCE_SAVED:
            raise SystemExit(f"The setting {k!r} has changed since the teammates were saved. Add it to SINCE_SAVED in winrates.py: its Path and the value before.")
        whose, before = SINCE_SAVED[k]
        if whose not in (path, 'all'):
            out[k] = before
    return out


def use_settings(tune):
    table.TUNE.clear()
    table.TUNE.update(tune)


def fight(pcs, enc, foes_db, seed, halo):
    """One fight. halo: {character: Halo at the end of the last fight}, for the half of fights that follow another."""
    table.HALO_END.clear()
    table.HALO_END.update({p.name: halo[p.name, p.disc] for p in pcs if (p.name, p.disc) in halo})
    f = table.Fight(pcs, table.build_foes(enc[3], foes_db), random.Random(seed), {**table.RULES, 'foe_hp': table.RULES['foe_hp'] * EASE})
    random.seed(seed)
    won = f.run()[1] is True
    for p in pcs:
        table.drop_halo(p)
        halo[p.name, p.disc] = p.halo
    return won


def check_fights(copy):
    """A few set fights between the saved teammates, to notice when the code or the foes have changed."""
    use_settings({**LIVE, **{k: before for k, (_, before) in SINCE_SAVED.items()}, **copy['tune']})
    foes_db, halo, won, left = table.load_foes(), {}, 0, 0
    n = 0
    for e, enc in enumerate(disciplines.encounters()):
        for i in range(64):
            pcs = [unpack(copy['units'][f'{DISCIPLINES[p][(i // 4 ** (k % 3) + k * e) % 4]}|{(i + e + k) % 2}|{enc[1]}']) for k, p in enumerate(PATHS)]
            won += fight(pcs, enc, foes_db, i, halo)
            left += sum(max(0, p.HP) for p in pcs)
            n += 1
    use_settings(LIVE)
    return {'fights': n, 'won': won, 'HP left': left}


# ------------------------------------------------------------ the test

def plan(path, e, per_enc, run):
    """The fights of one encounter, the same for the Path's four Disciplines: (teammates, bodies, build slot, seed).
    Every mix of teammates comes up equally often, and so does every mix of bodies and every build slot."""
    rng = random.Random(f'{path} {e} {run}')
    others = [DISCIPLINES[p] for p in PATHS if p != path]
    trios = list(itertools.product(*others))
    out = []
    for r in range(math.ceil(per_enc / len(trios))):
        rng.shuffle(trios)
        out += trios
    seats = [i % 16 for i in range(len(out))]
    slots = list(range(len(out)))
    rng.shuffle(seats)
    rng.shuffle(slots)
    return [(t, s, b, f'{path} {e} {run} {i}') for i, (t, s, b) in enumerate(zip(out, seats, slots))]


def _job(args):
    disc, e, per_enc, run, build = args
    path = PATH_OF[disc]
    copy = _job.copy = getattr(_job, 'copy', None) or load_copy()
    _job.foes = getattr(_job, 'foes', None) or table.load_foes()
    use_settings(settings(copy, path))
    enc = disciplines.encounters()[e]
    T, k = enc[1], PATHS.index(path)
    bs, bod = builds(disc) if build is None else [build], bodies(path)
    halo, out = {}, []
    uses = {a: [0, 0] for a in PLAYS[disc]}  # fights it was held in, and those it came up in
    for trio, seat, slot, seed in plan(path, e, per_enc, run):
        n = slot % len(bs)
        pcs = [unpack(copy['units'][f'{d}|{seat >> (j + 1) & 1}|{T}']) for j, d in enumerate(trio)]
        pcs.insert(k, hero(bod[seat & 1], disc, T, bs[n]))
        table.STATS.clear()
        out.append((fight(pcs, enc, _job.foes, seed, halo), n, trio, seat & 1))
        done = table.STATS[pcs[k].name]
        for a, *_ in held(disc, bs[n], T):
            uses[a][0] += 1
            uses[a][1] += done[COUNTED_AS.get(a, a)] > 0
    return out, uses


def run_all(discs, fights, run=0, build=None):
    """{Discipline: [for each encounter, its fights]}, and how often each ability was used."""
    encs = disciplines.encounters()
    copy = load_copy()
    for d in discs:
        settings(copy, PATH_OF[d])  # stops here, not in a worker, if a changed setting isn't in SINCE_SAVED
    jobs = [(d, e, fights // len(encs), run, build) for d in discs for e in range(len(encs))]
    with Pool() as pool:
        res = pool.map(_job, jobs, chunksize=1)
    out, uses = defaultdict(list), defaultdict(Counter)
    for (d, *_), (rows, u) in zip(jobs, res):
        out[d].append(rows)
        for a, (had, came) in u.items():
            uses[d][a, 'held'] += had
            uses[d][a, 'came up'] += came
    return out, uses


def rate(rows):
    return 100 * st.mean(r[0] for r in rows)


def overall(encs):
    return st.mean(rate(rows) for rows in encs)


def error(encs):
    """95% error of the overall win rate from the dice: how far another run of the same test could land."""
    return 1.96 * math.sqrt(sum(st.variance([100 * r[0] for r in rows]) / len(rows) for rows in encs)) / len(encs)


def gap_error(a, b):
    """The same for the gap between two Disciplines of a Path, which play matched fights."""
    return 1.96 * math.sqrt(sum(st.variance([100 * (x[0] - y[0]) for x, y in zip(r, s)]) / len(r) for r, s in zip(a, b))) / len(a)


def by(encs, key):
    """{key(row): win rate}, each encounter counting the same."""
    cells = defaultdict(lambda: defaultdict(list))
    for e, rows in enumerate(encs):
        for r in rows:
            cells[key(r)][e].append(100 * r[0])
    return {k: st.mean(st.mean(v) for v in c.values()) for k, c in cells.items()}


def report(discs, fights):
    copy = load_copy()
    print(f"Teammates saved: {copy['saved']}")
    if not TREES:
        print('No martial trees or spells on anyone. Compare these with each other, not with the 75% target.')
    if EASE != 1:
        print(f'The foes have {EASE:.0%} of their HP and mob bodies.')
    now = check_fights(copy) if TREES and EASE == 1 else copy['check']
    if now != copy['check']:
        print(f"NOTE: the fight code or the foes have changed since then. The saved teammates now win {now['won']} of "
              f"{now['fights']} check fights, not {copy['check']['won']}, so older results may not compare.")
    res, _ = run_all(discs, fights)
    encs = disciplines.encounters()
    if not TREES and len(discs) == len(PATH_OF):
        print(f'Average of all sixteen: {st.mean(overall(res[d]) for d in discs):.1f}%. If that is far from 75, change --ease.')
    for path in PATHS:
        mine = [d for d in discs if PATH_OF[d] == path]
        if not mine:
            continue
        wins = {d: overall(res[d]) for d in mine}
        mine.sort(key=lambda d: -wins[d])
        print(f'\n{path}  ({sum(len(r) for r in res[mine[0]]):,} fights each; target {TARGET} give or take {GIVE})')
        print(f'  {"Discipline":20s} {"wins":>5s} {"error":>6s}  {"target":7s} {"Hard":>5s} {"Deadly":>6s}   {"Tier I":>6s} {"II":>4s} {"III":>4s} {"IV":>4s} {"V":>4s}   {"builds":>9s}  teammates')
        for d in mine:
            at = lambda want: st.mean(rate(r) for r, e in zip(res[d], encs) if want(e))
            off = wins[d] - TARGET
            mark = 'on' if abs(off) + error(res[d]) <= GIVE else ('above' if off > 0 else 'below') if abs(off) - error(res[d]) > GIVE else 'close'
            b, t = by(res[d], lambda r: r[1]), [by(res[d], lambda r: r[2][j]) for j in range(3)]
            t = [v for x in t for v in x.values()]
            print(f'  {d:20s} {wins[d]:5.1f} {error(res[d]):6.1f}  {mark:7s} {at(lambda e: e[2] == "Hard"):5.0f} {at(lambda e: e[2] == "Deadly"):6.0f}   '
                  + f'{at(lambda e: e[1] == 1):6.0f} ' + ' '.join(f'{at(lambda e, T=T: e[1] == T):4.0f}' for T in range(2, 6))
                  + f'   {min(b.values()):4.0f}-{max(b.values()):.0f}  {min(t):4.0f}-{max(t):.0f}')
        if len(mine) > 1:
            a, b = mine[0], mine[-1]
            print(f'  Best to worst: {wins[a] - wins[b]:.1f} points, give or take {gap_error(res[a], res[b]):.1f}.')
            # leave out one encounter at a time: how much the gaps lean on which fights were picked
            for d in mine:
                rest = st.mean(wins[x] for x in mine if x != d)
                gaps = [rate(res[d][e]) - st.mean(rate(res[x][e]) for x in mine if x != d) for e in range(len(encs))]
                print(f'    {d:20s} {wins[d] - rest:+5.1f} against the others; with ten other fights of this kind, give or take {2.26 * st.stdev(gaps) / math.sqrt(len(gaps)):.1f}')


def show_builds(discs):
    for d in discs:
        print(f'\n{d}')
        for i, b in enumerate(builds(d)):
            print(f'  {i + 1:2d}. ' + ', '.join(f'{a}{" " + t if t else ""}{" (mastered)" if m else ""}' for a, t, m in held(d, b, 5)))


def show_gaps(discs):
    for d in discs:
        print(f'\n{d}')
        for a in LISTED[d]:
            if a not in PLAYS[d]:
                print(f'  {a}: not played')
                continue
            miss = [n for n, c in (('Talent A', 'A'), ('Talent B', 'B'), ('mastery', 'M')) if c not in PLAYS[d][a]]
            if miss or '-' in PLAYS[d][a]:
                print(f'  {a}: ' + '; '.join((['rarely comes up'] if '-' in PLAYS[d][a] else []) + (['no ' + ', '.join(miss)] if miss else [])))


def show_uses(discs, fights):
    _, uses = run_all(discs, fights)
    for d in discs:
        print(f'\n{d}: how many fights each ability comes up in, out of those it is held in')
        for a in PLAYS[d]:
            had, came = uses[d][a, 'held'], uses[d][a, 'came up']
            print(f'  {a:28s} ' + ('always on (not counted)' if a in UNCOUNTED else f'{100 * came / max(1, had):.0f}%'))


def repeat(k, discs, fights):
    """Whole runs with new dice: do they land as close together as the stated error says?"""
    got, err = defaultdict(list), {}
    for run in range(k):
        res, _ = run_all(discs, fights, run)
        for d in discs:
            got[d].append(overall(res[d]))
            err[d] = error(res[d])
    for d in discs:
        print(f'{d:20s} ' + ' '.join(f'{x:.1f}' for x in got[d]) + f'   spread gives an error of {1.96 * st.stdev(got[d]):.1f}, stated {err[d]:.1f}')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('words', nargs='*')
    p.add_argument('--fights', type=int, default=FIGHTS)
    p.add_argument('--no-trees', action='store_true')
    p.add_argument('--ease', type=float, help='the share of their HP and mob bodies the foes keep')
    a = p.parse_args()
    global TREES, EASE
    TREES = not a.no_trees
    EASE = a.ease or (1.0 if TREES else NO_TREE_EASE)
    words = list(a.words)
    mode = words.pop(0) if words and words[0] in ('builds', 'gaps', 'uses', 'repeat', 'save') else ''
    if mode == 'save':
        if not TREES or EASE != 1:
            raise SystemExit('Save the teammates with their trees and full-strength foes.')
        if not words:
            raise SystemExit('Say why: which Path was finished.')
        return save_copy(' '.join(words))
    k = int(words.pop(0)) if mode == 'repeat' else 0
    bad = [w for w in words if w not in PATHS and w not in PATH_OF]
    if bad:
        raise SystemExit(f'Not a Path or Discipline: {", ".join(bad)}')
    discs = [d for path in PATHS for d in DISCIPLINES[path] if not words or path in words or d in words]
    if mode == 'builds':
        show_builds(discs)
    elif mode == 'gaps':
        show_gaps(discs)
    elif mode == 'uses':
        show_uses(discs, a.fights)
    elif mode == 'repeat':
        repeat(k, discs, a.fights)
    else:
        report(discs, a.fights)


if __name__ == '__main__':
    main()
