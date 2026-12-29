"""Diamond Soul, before and after the rework of 29 December 2026 (playtest.md, "The stone on your own").

For each branch, how many more fights in 100 are won than by a fighter who has no style:
  party   with three fighters of other styles, as in `builds.py styles`
  yours   the same party, counting only what the style does for the fighter
  allies  the same party, counting only what it does for the others
  alone   nobody else, with the Lone Hero rule, against a pair, an elite, or a foe with a mob
Each branch is played to its keystone before it spends anything elsewhere. Anyone can Declare, which
builds.py leaves out, so don't compare with the older tables.

Run: python3 diamond_soul.py [N] [tiers] [modes]     e.g. 500 35 alone,party
Not played: distance, pushes, statuses on heroes (Steady Hand, Cut From One Stone, Rooted Together,
Weight of the World), Shatter the Blade, Wide Wall and the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

SOLO = {'Pair': [('std', 0)] * 2, 'Elite': [('elite', 0)], 'Mixed': [('std', 0), ('mob', 0, '', 4)]}
EASE = {1: 1.4, 2: 1.35, 3: 1.2, 4: 1.15, 5: 1.05}  # foes' HP, so that no style wins 50 to 65 in 100
MASK = {'party': '', 'yours': ', yours', 'allies': ', allies'}
OTHERS = ['Sword Law', 'Pankrash', 'Head of John', 'Empty Palms']


def before(T, branch):
    if branch == 'Body':
        g, m = dict(throw=2 if T >= 2 else 99, turn=2 if T >= 3 else None, far=T >= 5, guard=T >= 5, through=T >= 4), (2, 4, 4, 1)
    elif branch == 'Thrown':
        g, m = dict(throw=2, turn=2 - (T >= 4), far=T >= 4, guard=T >= 2, back=T >= 5, through=T >= 5), (3, 5, 5, 3)
    else:
        g, m = dict(calm=True, throw=2 if T >= 2 else 99, turn=2 if T >= 3 else None, far=False, guard=T >= 3,
                    lend=int(T < 4) if T >= 3 else None, two=T >= 5, all=T >= 4, through=T >= 5), (3, 5, 5, 5)
    return dict(gem=g, hp_t=int(T >= m[0]), cancel=int(T >= m[1]), armor=int(T >= m[2]), facets=T >= m[3])


def after(T, branch):
    m = before(T, branch)
    g = m['gem']
    m['armor'] = 0  # the keystone's Armor is only there in Gem Skin
    g.update(twice=True, more=m['cancel'] + g['guard'] + (branch == 'Body' and T >= 3))
    if branch == 'Thrown' and T >= 4:
        g['throw'] = 1
    if branch == 'Vessel':
        g.update(boon='once', whole=T >= 4, spare=T >= 5)
        if T >= 3:
            g['layer'] = g['give'] = (T + 1) // 2 / T
            g['lend'] = 2 - (T >= 4)
    return m


def only(m, who):
    """The same build with only the parts that help the fighter, or only the parts that help the others."""
    if who == 'yours':
        m['gem']['selfish'] = True
    if who == 'allies':
        m.update(hp_t=0, cancel=0, armor=0, facets=False)
        m['gem'].update(more=0, twice=False, boon=False, layer=0, whole=False, spare=False, calm=False, altruist=True)
    return m


NAMES = []
for _br in ('Body', 'Thrown', 'Vessel'):
    for _tree in (before, after):
        NAMES.append(f'Diamond Soul, {_br}, {_tree.__name__}')
        for _mode, _tail in MASK.items():
            b.BUILDS[NAMES[-1] + _tail] = lambda T, f=_tree, br=_br, who=_mode: only(f(T, br), who)
            b.HOME[NAMES[-1] + _tail] = 'Diamond Soul'


def alone(T, e, name, N):
    b.CLASH[0], won = True, 0
    style = b.HOME.get(name) or next((s for s, w in b.STYLES.items() if name in w), None)
    for i in range(N):
        p = list(b.PATHS)[i % 4]
        c = b.pc(p, T, b.dressed(p, style), b.BUILDS[name](T))
        c.team = [c]
        c.HP = c.maxHP = c.maxHP + 6  # Lone Hero
        c.F = min(10, c.F + 4)
        foes = [b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in SOLO[e]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
            if f.name == 'elite':
                f.turns = 1
            if f.mob is None:
                f.HP = f.maxHP = max(1, round(f.HP * EASE[T]))
        won += b.fight_b([c], foes, b.TUNED, 30)[1] is True
    return won / N


def cell(job):
    b.DECLARE[0] = True
    mode, *rest = job
    if mode == 'party':
        return b.mixed_cell((*rest, False))
    random.seed(str(job))
    return alone(*rest)


if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    modes = (sys.argv[3] if len(sys.argv) > 3 else 'alone,party,yours,allies').split(',')
    rows = [(m, n) for m in modes for n in NAMES + (OTHERS if m in ('alone', 'party') else [])]

    def jobs(m, T, n):
        return [('alone', T, e, n, N) for e in SOLO] if m == 'alone' else [('party', T, e, n + MASK[m] if n in NAMES else n, N) for e in b.MIXED]

    todo = sorted({j for m, n in rows + [(m, 'Bare engine') for m in modes] for T in tiers for j in jobs(m, T, n)})
    with Pool() as pool:
        won = dict(zip(todo, pool.map(cell, todo, 1)))
    for m in modes:
        print(f"{m + ': gain in points':34s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   mean')
        for n in [n for k, n in rows if k == m]:
            g = [100 * (st.mean(won[j] for j in jobs(m, T, n)) - st.mean(won[j] for j in jobs(m, T, 'Bare engine'))) for T in tiers]
            print(f'{n:34s}' + ''.join(f'{x:+7.1f}' for x in g) + f'{st.mean(g):+7.1f}')
