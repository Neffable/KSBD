"""Head of John, before and after the tidy-up of 29 December 2026 (playtest.md, "Head of John, tidied").

One fighter with three of the other styles, as in sword_law.py: how much more often the party wins than
with a fighter who has no style in the same seat. Each branch is played to its keystone before it spends
anything elsewhere. Anyone can Declare, so don't compare with the older tables.
`alone` plays the same fighters with nobody beside them: foes add their Tier to hit, as printed, and have
1.4 times the usual HP, so that it isn't too easy.

Run: python3 head_of_john.py [N] [tiers] [alone]
Not played: immunities, pushes, Prone, Head First, Forehead Beam's reach, Brow Takes the Answer, nodes shared
with other trees, the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

EASE = 1.4
ALONE = {'2 standard': [('std', 0)] * 2, 'elite': [('elite', 0)], 'std+mob': [('std', 0), ('mob', 0, '', 5)], 'std+lower': [('std', 0), ('std', -1)]}


def before(T, way):
    m, h = dict(edge=2 + (T >= (4 if way == 'force' else 5)), pen=9), dict(brow=None)
    if T >= (3 if way == 'force' else 5):
        m.update(strike_st='Dazed', st_first=True)
    if way == 'force':
        if T >= 5: h.update(brow=2, scalp=True, flat=True)
    elif way == 'skin':
        h.update(scalp=True, brow=None if T < 2 else 1 if T >= 4 else 2, flat=T >= 3, smash=T >= 3, last=T >= 4, wall=T >= 4)
    else:
        h.update(shout=True, teeth=T >= 2, throw=T >= 3, brow=2 if T >= 3 else None, weeks=T >= 4, flat=T >= 5)
    return dict(m, head=h)


def after(T, way, lone=True):
    m, h = dict(edge=2 + (T >= (4 if way == 'force' else 5)), pen=9), dict(brow=None)
    if lone:
        h.update(lone=3, lone_guard=1, lone_pen=False)
    if T >= (3 if way == 'force' else 5):
        m.update(crack='T')
    if way == 'force':  # Headbutt, Head First; Break the Wall, Stone Brow; Crack Bone, Skull Bell; Forehead Beam; then the Skin
        h.update(stone=T >= 2)
        if T >= 5: h.update(brow=2, scalp='hurt', flat=True)
    elif way == 'skin':  # Impervious, Take It; Callused Scalp; Flat, Broken; Brow Like a Wall, No Blade Cuts It; then the Force
        h.update(brow=2, scalp='hurt' if T >= 2 else None, flat=T >= 3, smash=T >= 3, free_int=T >= 4, last=T >= 4, wall=T >= 4, stone=T >= 5)
    else:  # Keep Talking; Bite Down; Throw Me!, Take It; Four Weeks; Flat Against the Studs, Forehead Beam
        h.update(shout='boon', teeth=T >= 2, throw=T >= 3, brow=2 if T >= 3 else None, weeks=T >= 4, flat=T >= 5)
    return dict(m, head=h)


NAMES = []
for _w in ('force', 'skin', 'life'):
    for _n, _f in ((f'{_w}, before', before), (f'{_w}, after', after), (f'{_w}, after, no lone head', lambda T, w: after(T, w, False))):
        b.BUILDS[_n], b.HOME[_n] = (lambda T, w=_w, f=_f: f(T, w)), 'Head of John'
        NAMES.append(_n)


def party(job):
    b.DECLARE[0] = True
    return b.mixed_cell(job + (False,))


def alone(job):
    T, enc, n, N = job
    b.DECLARE[0] = b.CLASH[0] = True
    random.seed(f'{T} {enc} {n}')
    draw, won = random.Random(f'{T} {enc}'), 0
    for _ in range(N):
        path = draw.choice(list(b.PATHS))
        c = b.pc(path, T, b.dressed(path, b.HOME.get(n)), b.BUILDS[n](T))
        c.HP = c.maxHP = c.maxHP + 6  # Lone Hero (combat.md)
        c.F, c.team = min(10, c.F + 4), [c]
        foes = [b.foe(e[0], max(1, T + e[1]), b.TUNED, *e[2:]) for e in ALONE[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st, f.strike_hit = {}, 0, True, 0, {}, f.T
            if f.name == 'elite':
                f.turns = 1
            if f.mob is None:
                f.HP = f.maxHP = max(1, round(f.HP * EASE))
            else:
                f.mob = max(1, round(round(f.mob * EASE) * .8))
        won += b.fight_b([c], foes, b.TUNED)[1] is True
    return won / N


if __name__ == '__main__':
    solo = 'alone' in sys.argv
    args = [a for a in sys.argv[1:] if a != 'alone']
    N = int(args[0]) if args else 4000
    tiers = [int(t) for t in (args[1] if len(args) > 1 else '12345')]
    fights = list(ALONE if solo else b.MIXED)
    names = ['Bare engine'] + [n for n in NAMES if solo or not n.endswith('after')]  # with friends beside you, the lone head never comes up
    jobs = [(T, e, n, N) for T in tiers for n in names for e in fights]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(alone if solo else party, jobs, 1)))
    win = lambda T, n: 100 * st.mean(won[T, e, n, N] for e in fights)
    print(f"{'wins in 100, ' + '/'.join(fights):52s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers))
    for n in names:
        print(f'{n:52s}' + ''.join(f'{win(T, n):7.1f}' for T in tiers))
    if not solo:
        print('gain in points')
        for n in names[1:]:
            print(f'{n:52s}' + ''.join(f'{win(T, n) - win(T, "Bare engine"):+7.1f}' for T in tiers))
