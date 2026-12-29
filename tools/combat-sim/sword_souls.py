"""Sword Souls, before and after the tidy-up of 29 December 2026 (playtest.md, "Sword Souls, tidied up").

One fighter, played by branch: each branch goes to its keystone before it spends anything elsewhere. The gain is
how much more often the fight is won than by a fighter with no style in the same seat.
- party: with three fighters of other styles, in the three fights of `builds.py styles`.
- alone: on the Lone Hero rules (6 more HP, 4 more Flame, elites act once), against ALONE below, with half more HP
  and bodies than usual: otherwise anyone with a style wins nearly always, and nothing shows.
As in sword_law.py, anyone can Declare, so don't compare with the older tables.

Run: python3 sword_souls.py [N] ['name;name'] [t=12345] [party] [alone]
A name is old|new:command|edges|blood, then any settings to change (&orbit.dmg=2&poem=T&-Hungry Steel).
Not played: Immobile and Sealed, pushes, movement, hazards, reach, Disarmed, Poem of Steel, the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import sim
import sword_law  # noqa: F401  (its builds, to compare with)

ALONE = {'Elite': [('elite', 0)], 'Pair': [('std', 0)] * 2, 'Mob': [('mob', 0, '', 5), ('std', 0)]}
TOUGH = 1.5

# What each branch has learned by each Tier. A node that only one version has is skipped by the other.
PLANS = dict(
    command=['Quick Whistle,Hungry Steel', 'A Lifted Hand,Spinning Ward', 'Will Alone,Blades in Orbit,Many Edges,Blade at Your Shoulder',
             'Crushing Weight,Thousand Edges,Blood Draining Sword Soul', 'Death Poetry,Scatter the Field,Reaping Ring,Blades Already Drawn'],
    edges=['Spinning Ward,Blade at Your Shoulder', 'Red God,Ward of Knives', "Woven Steel,Red God's Mantle/Hungry Steel,Turn Back the Parry,Second Ward",
           'Turn All Edges,Iron Flower Opens,Quick Whistle', 'A Lifted Hand,Will Alone,Blades in Orbit,Many Edges'],
    blood=['Death Poetry,Hungry Steel', 'Scatter the Field,Blades Already Drawn', 'Reaping Ring,Field of Red,Wreck the Ground,Spinning Ward',
           'Cleave the Mountain,Wheel of Heads,Quick Whistle', 'A Lifted Hand,Will Alone,Blades in Orbit,Many Edges'])

SAME = {  # nodes that play the same before and after
    'Hungry Steel': lambda T: {'orbit.blood': 1}, 'Blades in Orbit': lambda T: {'orbit.many': True},
    'Crushing Weight': lambda T: {'orbit.pierce': 1}, 'Blood Draining Sword Soul': lambda T: {'orbit.drink': 1},
    'Spinning Ward': lambda T: dict(ward=-2), 'Blade at Your Shoulder': lambda T: dict(def_far=1), 'Red God': lambda T: dict(red_god=True),
    'Ward of Knives': lambda T: dict(ward_back=True), 'Turn Back the Parry': lambda T: dict(heavy=True), 'Second Ward': lambda T: dict(ward2=True),
    'Scatter the Field': lambda T: dict(scatter=1), 'Field of Red': lambda T: dict(scatter='short'), 'Blades Already Drawn': lambda T: dict(drawn_first=1)}
OLD = {**SAME, 'Quick Whistle': lambda T: dict(flame0=1), 'Many Edges': lambda T: dict(edge=1), 'Thousand Edges': lambda T: dict(edge=2),
       'Woven Steel': lambda T: dict(guard=2), "Red God's Mantle": lambda T: dict(red_less=True), 'Turn All Edges': lambda T: dict(reflect=True, armor=1),
       'Death Poetry': lambda T: dict(drop_flame=2), 'Reaping Ring': lambda T: dict(mob_aim=1), 'Cleave the Mountain': lambda T: dict(cleave=1)}
NEW = {**SAME, 'Quick Whistle': lambda T: {'orbit.first': (T + 1) // 2}, 'Many Edges': lambda T: {'orbit.dmg': 2}, 'Thousand Edges': lambda T: {'orbit.far': 1},
       'Woven Steel': lambda T: dict(near_less=2), 'Turn All Edges': lambda T: dict(reflect=True, reflect_cost=3, miss_orbit=True),
       'Death Poetry': lambda T: dict(poem=T), 'Reaping Ring': lambda T: {'orbit.reap': 1}, 'Cleave the Mountain': lambda T: {'cleave': 1, 'orbit.swept': True}}


def make(name):
    base, *changes = name.split('&')
    era, branch = base.split(':')
    nodes = OLD if era == 'old' else NEW

    def build(T):
        m = {'orbit': dict(dmg=1, blood=0, pierce=0, drink=0, many=False)}
        got = [n.split('/')[min(era == 'new', n.count('/'))] for part in PLANS[branch][:T] for n in part.split(',')]
        got = [n for n in got if '-' + n not in changes] + [c[1:] for c in changes if c[0] == '+']
        for gives in [nodes[n](T) for n in got if n in nodes] + [{k: eval(v, dict(T=T))} for k, v in (c.split('=', 1) for c in changes if '=' in c)]:
            for k, v in gives.items():
                if k.startswith('orbit.'):
                    m['orbit'][k[6:]] = v
                else:
                    m[k] = v
        return m
    return build


def alone(job):
    """How often this fighter wins alone, whatever Path it's on."""
    T, enc, build, N = job
    random.seed(str(job))
    b.CLASH[0], won = True, 0
    for i in range(N):
        path = list(sim.PATHS)[i % 4]
        me = b.pc(path, T, b.dressed(path, b.HOME.get(build)), b.BUILDS[build](T))
        me.HP, me.maxHP, me.F, me.team = me.HP + 6, me.maxHP + 6, min(10, me.F + 4), [me]
        foes = [sim.foe(e[0], T + e[1], b.TUNED, *e[2:]) for e in ALONE[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st, f.turns = {}, 0, True, 0, {}, 1
            f.HP = f.maxHP = round(f.HP * TOUGH)
            f.mob = f.mob and round(f.mob * TOUGH)
        won += b.fight_b([me], foes, b.TUNED)[1] is True
    return won / N


def cell(job):
    b.DECLARE[0] = True
    how, T, enc, build, N = job
    return alone((T, enc, build, N)) if how == 'alone' else b.mixed_cell((T, enc, build, N, False))


NAMES = [f'{era}:{branch}' for branch in PLANS for era in ('old', 'new')]
_n = next((a for a in sys.argv[1:] if ':' in a), None) if __name__ == '__main__' else None
for _b in dict.fromkeys(NAMES + ([n for n in _n.split(';') if ':' in n] if _n else [])):
    b.BUILDS[_b], b.HOME[_b] = make(_b), 'Sword Souls'

if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 4000)
    names = _n.split(';') if _n else NAMES
    tiers = [int(t) for t in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    for how in [h for h in ('party', 'alone') if h in sys.argv] or ['party', 'alone']:
        fights = b.MIXED if how == 'party' else ALONE
        jobs = [(how, T, e, n, N) for T in tiers for n in ['Bare engine'] + names for e in fights]
        with Pool() as pool:
            won = dict(zip(jobs, pool.map(cell, jobs, 1)))
        row = lambda T, n: [100 * won[how, T, e, n, N] for e in fights]
        print(f"{how + ', ' + '/'.join(fights):44s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   | wins in each fight')
        for n in ['Bare engine'] + names:
            print(f'{n:44s}' + ''.join(f"{st.mean(row(T, n)) - st.mean(row(T, 'Bare engine')):+7.1f}" if n != 'Bare engine' else f'{st.mean(row(T, n)):7.1f}' for T in tiers)
                  + '   | ' + '  '.join('/'.join(f'{x:.0f}' for x in row(T, n)) for T in tiers), flush=True)
