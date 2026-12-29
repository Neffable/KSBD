"""Ki Rata, before and after the rework of 29 December 2026 (playtest.md, "Ki Rata, reworked").

One fighter with three of the other styles, as in sword_law.py: how often the party wins, and how much more
often than with a fighter who has no style in the same seat. Each branch is played to its keystone before it
spends anything elsewhere. Anyone can Declare, so don't compare with the older tables.

Run: python3 ki_rata.py [N] [tiers] [party|crowd|alone|daze]     (1500 fights a cell: about 20 seconds a Tier)
crowd: every fight gets one more elite. alone: one hero, 6 more HP and 4 more Flame. daze: elites and Legends try to Daze.
Not played: Breathe Again, Nine Strikes, The 46th Strike, Unseen Fingers, Meridian Map, being hunted.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ADD = ('def', 'hp_t', 'flame0', 'drain')  # these add up; for the rest the last one wins
ONE, EIGHT, BREATH = dict(pen=9), dict(eight=8), dict(flame0=2, press_flame=2)
COIL, STEP = dict(outside='coil', coil_round=True), dict(outside='step', coil_round=True)
SOLO = {'Hard': [[('std', 0)] * 2, [('mob', 0, '', 5), ('std', 0)], [('elite', 0)]],
        'Deadly': [[('std', 0)] * 3, [('elite', 0), ('std', 0)], [('mob', 0, '', 5), ('elite', 0)]]}


def mk(*parts):
    m = {}
    for d in parts:
        for k, v in d.items():
            m[k] = m.get(k, 0) + v if k in ADD else v
    return m


def old(T, br):
    p = [dict(dmg_press=T + 2, safe=max(6, T + 2), focus=True), ONE]
    if br == 'points':
        p += [BREATH]
        if T >= 2: p += [dict(first_touch=1), COIL]
        if T >= 3: p += [EIGHT, dict(drain=1)]
        if T >= 4: p += [dict(selfhalf=True, ten=True), dict(channel=True), COIL]
        if T >= 5: p += [STEP, dict(slayer=True), {'def': 2, 'stop_time': True}]
    if br == 'gentle':
        p += [dict(hold_focus=True), BREATH]
        if T >= 2: p += [COIL]
        if T >= 3: p += [EIGHT]
        if T >= 4: p += [dict(channel=True), COIL]
        if T >= 5: p += [STEP, dict(selfhalf=True, ten=True, slayer=True)]
    if br == 'time':
        p += [BREATH, COIL]
        if T >= 2: p += [dict(drain=1, hp_t=1)]
        if T >= 3: p += [STEP, dict(channel=True)]
        if T >= 4: p += [{'def': 2, 'stop_time': True}, EIGHT]
        if T >= 5: p += [dict(first_touch=1, stolen=True, oblit=True, slayer=True), dict(selfhalf=True, ten=True)]
    return mk(*p)


def new(T, br):
    ft = (T + 1) // 2
    KEY = dict(over_dmg=2, ten1=3 * T, ten_n=1)
    DBL = dict(dbl=.5, dbl_ng=1, dbl_n=9)
    p = [dict(dmg_press=T + 2, safe=max(6, T + 2), focus=True), ONE]
    if br == 'points':
        p += [BREATH, dict(count=1)]
        if T >= 2: p += [dict(drain=2), COIL]
        if T >= 3: p += [EIGHT]
        if T >= 4: p += [KEY, dict(heart=3 * T), DBL]
        if T >= 5: p += [STEP, dict(slayer=True), {'def': 2, 'stop_time': True, 'hold': 3}]
    if br == 'gentle':
        p += [dict(hold_focus=True, channel='pay')]
        p += [BREATH]
        if T >= 2: p += [dict(slow=3), COIL]
        if T >= 3: p += [EIGHT, dict(held=2)]
        if T >= 4: p += [dict(selfhalf=True), COIL]
        if T >= 5: p += [KEY, DBL, dict(count=1, slayer=True)]
    if br == 'time':
        p += [BREATH, COIL]
        if T >= 2: p += [dict(drain=2), dict(first_touch=ft)]
        if T >= 3: p += [STEP]
        if T >= 4: p += [{'def': 2, 'stop_time': True, 'hold': 3}, EIGHT]
        if T >= 5: p += [dict(stolen='set', oblit=True, slayer=True, count=1), KEY, DBL]
    return mk(*p)


NAMES = []
for _n, _br in (('Points', 'points'), ('Gentle Forms', 'gentle'), ('Time Stop', 'time')):
    for _f, _when in ((old, 'before'), (new, 'after')):
        NAMES.append(f'Ki Rata, {_n}, {_when}')
        b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, f=_f, br=_br: f(T, br)), 'Ki Rata'
for _n, _br in (('Points', 'points'), ('Time Stop', 'time')):  # Stop Time as it was, with nothing to lose hold of
    NAMES.append(f'Ki Rata, {_n}, safe Stop Time')
    b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, br=_br: dict(new(T, br), hold=0)), 'Ki Rata'
WINGS = dict(wings=dict(dmg=3, price=2))
for _n, _m in (('wings', WINGS), ("wings, Monk's Silence", dict(WINGS, hold_focus=True))):  # from Tier III, down the Time Stop branch
    NAMES.append(f'Ki Rata, {_n}')
    b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, m=_m: dict(new(T, 'time'), **(m if T >= 3 else {}))), 'Ki Rata'
NAMES.append('Cutting, every cut')


def cell(job):
    T, enc, build, N, how = job
    b.DECLARE[0], b.BREAKERS[0] = True, 'gambit' if how == 'daze' else None
    if how != 'alone':
        if how == 'crowd':
            b.MIXED = {k: v + [('elite', 0)] for k, v in FIGHTS.items()}
        return b.mixed_cell((T, enc, build, N, False))
    random.seed(str((T, enc)))
    b.CLASH[0] = True
    won = 0
    for i in range(N):
        path = list(b.PATHS)[i % 4]
        p = b.pc(path, T, b.dressed(path, b.HOME.get(build)), b.BUILDS[build](T))
        p.HP, p.maxHP, p.F, p.team = p.HP + 6, p.maxHP + 6, min(10, p.F + 4), [p]
        foes = [b.foe(e[0], T, b.TUNED, *e[2:]) for e in SOLO[enc][i // 4 % 3]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st, f.turns = {}, 0, True, 0, {}, min(f.turns, 1)
        won += b.fight_b([p], foes, b.TUNED)[1] is True
    return won / N


FIGHTS = dict(b.MIXED)
if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    how = sys.argv[3] if len(sys.argv) > 3 else 'party'
    encs = list(SOLO if how == 'alone' else b.MIXED)
    jobs = [(T, e, n, N, how) for T in tiers for n in ['Bare engine'] + NAMES for e in encs]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    rate = {(T, n): 100 * st.mean(won[T, e, n, N, how] for e in encs) for T in tiers for n in ['Bare engine'] + NAMES}
    print(f"{how + ', ' + '/'.join(encs):32s}" + ''.join(f'{"T" + str(T):>14s}' for T in tiers))
    for n in ['Bare engine'] + NAMES:
        print(f'{n:32s}' + ''.join(f"{rate[T, n]:7.0f} ({rate[T, n] - rate[T, 'Bare engine']:+4.0f})" for T in tiers))
