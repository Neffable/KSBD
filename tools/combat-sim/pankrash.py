"""Pankrash Circle Fighting, before and after the tidy-up of 29 December 2026 (playtest.md, "Pankrash, tidied up").

One fighter with three of the other styles, as in sword_law.py: how much more often the party wins than
with a fighter who has no style in the same seat. Anyone can Declare, so don't compare with the older tables.
A held foe fights on without breaking free half the time (HOLD_STAY).

Run: python3 pankrash.py [N] [tiers] [parts]     the branches by default, or one change at a time
Not played: throws, pushes, hazards, Halo from the crowd, allies' Strikes turned, Arrows Too, Empty the Hand, the capstone.
RANGED=1 in the environment makes every foe shoot from further than Close.
"""
import os
import statistics as st
import sys
from multiprocessing import Pool

import builds as b


def half(T):
    return (T + 1) // 2


OLD = dict(root=False, borrow=False, again=False, idle=0)
NEW = {'axis': dict(learn=2, half=3, bare=2), 'orbit': dict(lure=2, big=3), 'hold': dict(only=4, any=4)}


def circle(T, way, **new):
    """new: key of circle_turn -> the Tier it's learned at, or (Tier, value)."""
    dmg = half(T) * (1 + (T >= 5))  # Round and Back; at V everyone has two keystones, and Everything Comes Round is one
    if way == 'axis':  # Planted Feet, No Form at All; Heavier, Vagrant, Dedicated; Take Root, Deep Well, Holy Fool; The Unmoved
        c = dict(OLD, idle=1, cap=T + 3 + 2 * (T >= 2), dmg=dmg * (T >= 5), root=T >= 3, well=T >= 3, again=T >= 5)
        m = {'def': int(T >= 2), 'armor': int(T >= 4)}
    elif way == 'orbit':  # Round and Back, Come and Try; Into the Next One, False Opening; Borrowed Strength; Everything Comes Round; The Unmoved
        c = dict(OLD, idle=int(T >= 5), cap=T + 3 + 2 * (T >= 5), dmg=half(T) * (1 + (T >= 4)), next=T >= 2, again=T >= 4, root=T >= 5, borrow=T >= 3 and 'big' not in new)
        m = {'armor': int(T >= 5)}
    else:  # Pankration Hold, Drag Them In; Bear Hug; Caught Mid-Swing; Nothing Is Too Big; Everything Comes Round
        c = dict(OLD, idle=int(T >= 5), cap=T + 3 + 2 * (T >= 5), dmg=dmg * (T >= 5), hug=T >= 2, catch=T >= 3, again=T >= 5, held=0 if 'any' in new else T * (T >= 4))
        m = {}
    for k, tier in new.items():
        tier, v = tier if isinstance(tier, tuple) else (tier, 6 if k == 'big' else True)
        if T >= tier:
            c[k] = v
    return dict(m, circle_turn=c)


NAMES, PARTS = [], []


def add(name, f, to):
    b.BUILDS[name], b.HOME[name] = f, 'Pankrash Circle Fighting'
    to.append(name)


for _w in NEW:
    add(f'{_w}, before', lambda T, w=_w: circle(T, w), NAMES)
    add(f'{_w}, after', lambda T, w=_w: circle(T, w, **NEW[w]), NAMES)
for _n, _w, _k in [('axis, only learn', 'axis', dict(learn=2)), ('axis, only half', 'axis', dict(half=3)), ('axis, only bare', 'axis', dict(bare=2)), ('axis, after + Two Masters', 'axis', dict(NEW['axis'], exact=3)),
                   ('orbit, only lure', 'orbit', dict(lure=2)), ('orbit, only big', 'orbit', dict(big=3))]:
    add(_n, lambda T, w=_w, k=_k: circle(T, w, **k), PARTS)


def cell(job):
    b.DECLARE[0], b.HOLD_STAY[0], b.RANGED = True, 0.5, float(os.environ.get('RANGED', b.RANGED))
    return b.mixed_cell(job)


if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    names = PARTS if 'parts' in sys.argv[3:] else NAMES
    jobs = [(T, e, n, N, False) for T in tiers for n in ['Bare engine'] + names for e in b.MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    print(f"{'gain in points, ' + '/'.join(b.MIXED):40s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers))
    for n in names:
        print(f'{n:40s}' + ''.join(f"{100 * st.mean(won[T, e, n, N, False] - won[T, e, 'Bare engine', N, False] for e in b.MIXED):+7.1f}" for T in tiers))
