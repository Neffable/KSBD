"""Sword Law, before and after the rework of 29 December 2026 (playtest.md, "Sword Law, reworked").

One fighter with three of the other styles, as in `builds.py styles`: how much more often the
party wins than with a fighter who has no style in the same seat. Each branch is played to its
keystone before it spends anything elsewhere. Here anyone can Declare (+Tier damage, all their
Flame on a miss), which builds.py leaves out, so don't compare with the older tables.

Run: python3 sword_law.py [N] [tiers]     (4000 fights a cell takes about 40 seconds a Tier on 4 cores)
Not played: pushes, movement, cover, Break the Answer, Grass Before the Scythe's step, the capstone.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ADD = ('edge', 'def', 'hp_t', 'armor', 'pen')
KEYSTONE = dict(edge=1, hp_t=1, armor=1)  # The Hand Becomes the Sword


def tree(T, *nodes):
    """nodes: (from Tier, what it gives). Later ones win, except the numbers in ADD, which add up."""
    m = dict(edge=2 + (T >= 3), hp_t=1, hesitate=True)
    for tier, gives in nodes:
        for k, v in gives.items() if T >= tier else ():
            m[k] = m.get(k, 0) + v if k in ADD else v
    return m


def weight(T, new):
    return tree(T, (1, dict(edge=1)), (2, dict(pen=1)), (3, dict(split=1.5, fearless='all' if new else True)), (4, KEYSTONE), (4, dict(split=2)),
                (5, dict(first_boon=1, steady='half')), *([(1, {'def': 1, 'momentum': 1}), (2, dict(heavy=True)), (5, dict(no_guard=True))] if new else [(1, {'def': 2})]))


def shape(T, new):
    return tree(T, (1, dict(arc='half', edge=1)), (2, dict(pen=1)), (3, dict(grass=1, fearless='all' if new else True)), (4, {'arc': 'full', 'def': 1}),
                (5, KEYSTONE), (5, dict(split=2)), (1, dict(momentum=1) if new else {'def': 1}))


def command(T, new):
    return tree(T, (1, dict(first_boon=1)), (2, dict(edge=1)), (3, dict(steady='half', soaked=2, pen=1)), (4, dict(split=1.5)), (5, KEYSTONE), (5, dict(split=2)),
                *([(1, {'def': 1, 'momentum': 1, 'no_guard': True}), (2, dict(no_guard='drops', hate=True)), (4, dict(strike_st='Dazed', st_first=True, deathly=True))]
                  if new else [(1, {'def': 2})]))


NAMES = []
for _n, _f in (('Command', command), ('Weight', weight), ('Shape', shape)):
    for _new in (False, True):
        NAMES.append(f"Sword Law, {_n}, {'after' if _new else 'before'}")
        b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, f=_f, new=_new: f(T, new)), 'Sword Law'
NAMES.append('Cutting, every cut')


def cell(job):
    b.DECLARE[0] = True
    return b.mixed_cell(job)


if __name__ == '__main__':
    b.MIXED.update({'Horde': b.ODDS['Horde']} if 'horde' in sys.argv else {})
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    jobs = [(T, e, n, N, False) for T in tiers for n in ['Bare engine'] + NAMES for e in b.MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    print(f"{'gain in points, ' + '/'.join(b.MIXED):40s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers))
    for n in NAMES:
        print(f'{n:40s}' + ''.join(f"{100 * st.mean(won[T, e, n, N, False] - won[T, e, 'Bare engine', N, False] for e in b.MIXED):+7.1f}" for T in tiers))
