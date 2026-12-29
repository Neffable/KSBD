"""Pattram Sword Hand, before and after the rework of 29 December 2026 (playtest.md, "Pattram Sword
Hand, by the breath").

One fighter with three of the other styles, as in `builds.py styles`: how much more often the party
wins than with a fighter who has no style in the same seat. Each branch is played to its keystone
before it spends anything elsewhere. Anyone can Declare here, as in sword_law.py, so don't compare
with the older tables.

Run: python3 pattram.py [N] [might] [tiers]     (might: 2 to 5, or a list such as 24)
     (2000 fights a cell and one Might take about a minute on 4 cores)
Not played: features, cover, Disarming Chop, Killer's Stare, Iron Skull Drills, Last Strength, Spine Break.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ADD = ('def', 'hp_t', 'hp', 'pen', 'flame0', 'armor', 'both_hit', 'first', 'bloodied_dmg')


def mk(m, *ds):
    m = dict(m)
    for d in ds:
        for k, v in d.items():
            m[k] = m.get(k, 0) + v if k in ADD else dict(m.get(k, {}), **v) if k == 'breath' else v
    return m


def body(mi):  # what the dots in Might cost: 2,2,2  3,2,1  4,1,1  5,1,1 (the fifth bought)
    return {1: {}, 2: {}, 3: dict(hp=1, flame0=-1), 4: {'hp': 2, 'def': -1, 'flame0': -1}, 5: {'hp': 3, 'def': -1, 'flame0': -1}}[mi]


def old(T, br, mi):
    w = lambda **k: dict(edge=6 if T >= 3 else 4, spent=True, killer=False, **{'from': 4}, **k)
    p, wind = [body(mi)], w()
    if br == 'edge':   # Part Flesh, Practice; Sunder, Bare-Skin; Cleave, Strip; Sever Rock (keystone)
        p += [dict(pen=1)]
        if T >= 1: p += [dict(flame0=1)]
        if T >= 2: p += [dict(pen=1)]
        if T >= 3: p += [dict(strike_st='Weakened', st_cost=2, opening=1)]
        if T >= 4: p += [dict(pen=9)]
        if T >= 5: p += [dict(first=1, both_hit=2, drop_flame=2)]; wind['from'] = 5
    if br == 'kill':   # First Blood, Opening; Few Serious, Two Blows; Kill to Rest, Three Blows, Serious; Terrible Sight
        p += [dict(flame0=1, opening=1)]
        if T >= 2: p += [dict(first=1, both_hit=1)]
        if T >= 3: p += [dict(drop_flame=2, both_hit=1, pen=1)]
        if T >= 4: wind['from'] = 5; p += [dict(flame0=1)]
        if T >= 5: p += [dict(pen=2, strike_st='Weakened', st_cost=2)]
    if br == 'oak':    # Train, Fists; Ruined, Vomit; Predator, Exhausted (with First Blood, A Few); Three Monks
        p += [dict(hp_t=1)]
        if T >= 2: p += [dict(armor_bloodied=1, flame0=1)]
        if T >= 3: p += [dict(bloodied_aim=1, bloodied_dmg=2, first=1)]; wind['killer'] = True
        if T >= 4: p += [dict(armor=1)]; wind['from'] = 99
        if T >= 5: p += [dict(opening=1, both_hit=2, drop_flame=2)]
    return mk(dict(wind=wind), *p)


def new(T, br, mi):
    # breath: n breaths, dmg while you have one, aim (+hit), sunder, bare, each (+Tier on the first Strike), pierce,
    # sever (Sever Rock), thirty, low (Guard), sight (more Strikes after a kill), pain (HP x Tier) or debt for a
    # breath, worn (damage while winded), calm (no curse)
    B = lambda **k: dict(breath=k)
    p = [body(mi), B(n=mi, dmg=6 if T >= 3 else 4, kill='last')]
    if br == 'edge':
        p += [dict(pen=1), dict(flame0=1)]
        if T >= 2: p += [B(sunder=1, bare=2)]
        if T >= 3: p += [dict(strike_st='Weakened', st_cost=2), B(aim=1)]
        if T >= 4: p += [B(pierce=True, sever=T, thirty=1)]
        if T >= 5: p += [B(low=2, each='one', sight=1), dict(both_hit=2, drop_flame=2)]
    if br == 'kill':
        p += [dict(flame0=1), B(aim=1)]
        if T >= 2: p += [dict(both_hit=1), B(each='one')]
        if T >= 3: p += [dict(drop_flame=2, both_hit=1, pen=1), B(each='all')]
        if T >= 4: p += [dict(flame0=1), B(low=2, sight=1)]
        if T >= 5: p += [B(sight=5, sunder=1, bare=2, pierce=True), dict(strike_st='Weakened', st_cost=2)]
    if br == 'oak':
        p += [B(pain=2, worn=2)]
        if T >= 2: p += [B(pain=1), dict(flame0=1)]
        if T >= 3: p += [dict(bloodied_aim=1), B(each='one', calm=True, worn=4)]
        if T >= 4: p += [B(debt=1, dmg=8, worn=6)]   # two Debts owed: +1 damage each
        if T >= 5: p += [B(aim=1), dict(both_hit=2, drop_flame=2)]
    return mk({}, *p)


NAMES = []
for _b, _full in (('edge', 'Edge of the Hand'), ('kill', 'Killing School'), ('oak', 'Low Oak Training')):
    for _m in sorted(set(sys.argv[2]) & set('2345') if len(sys.argv) > 2 else '3'):
        for _era, _f in (('before', old), ('after', new)):
            NAMES.append(f'{_full}, Might {_m}, {_era}')
            b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, f=_f, br=_b, mi=int(_m): f(T, br, mi)), 'Pattram Sword Hand'


def cell(job):
    b.DECLARE[0] = True
    b.STAT.clear()
    return b.mixed_cell(job), dict(b.STAT)


if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
    tiers = [int(t) for t in (sys.argv[3] if len(sys.argv) > 3 else '12345')]
    jobs = [(T, e, n, N, False) for T in tiers for n in ['Bare engine'] + NAMES for e in b.MIXED]
    with Pool() as pool:
        out = dict(zip(jobs, pool.map(cell, jobs, 1)))
    print(f"{'gain in points, ' + '/'.join(b.MIXED):44s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   ends the fight winded')
    for n in NAMES:
        row = ''.join(f"{100 * st.mean(out[T, e, n, N, False][0] - out[T, e, 'Bare engine', N, False][0] for e in b.MIXED):+7.1f}" for T in tiers)
        ever = ' '.join(f"{100 * st.mean(out[T, e, n, N, False][1].get('ever', 0) / N for e in b.MIXED):3.0f}%" for T in tiers)
        print(f'{n:44s}' + row + ('   ' + ever if n.endswith('after') else ''))
