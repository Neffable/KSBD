"""Vertigo Bullet, before and after the tidy-up of 29 December 2026 (playtest.md, "Vertigo Bullet, tidied").

One gunfighter with three of the other styles, as in sword_law.py: how often the party wins, and how much more
often than with a fighter who has no style in the same seat. Each branch is played to its keystone before it
spends anything elsewhere. Anyone can Declare, so don't compare with the older tables.
`alone` plays the same fighters with nobody beside them, as head_of_john.py does.

Run: python3 vertigo.py [N] [tiers] [alone] [only=name,name] [set=key:value,key:value]
Not played: pushes, distances, cover, Round the Corner's curve, No Such Thing as a Fair Draw, It's Catching, The Argument,
the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

EASE = 1.4
ALONE = {'2 standard': [('std', 0)] * 2, 'elite': [('elite', 0)], 'std+mob': [('std', 0), ('mob', 0, '', 5)], 'std+lower': [('std', 0), ('std', -1)]}


def before(T, way):
    v, m = {}, {}
    if way == 'fist':  # Pistol-Whip, Powder Burn; Muzzle, Elbow; Both Barrels, Reload; Point of Contact; then Will in the Bullet
        m = dict(dmg=1, whip=1)
        v.update(elbow=T >= 2)
        if T >= 2: m.update(pen=1)
        if T >= 3: m.update(hit_flame=1)
        if T >= 4: m.update(edge=1, imperceptible=True)
        if T >= 5: m.update(declared=1, through=1)
    elif way == 'vertigo':  # Off the Wall, Spin Step; Sick, Slide Under; Which Way Is Down, Wrong One; The Room Spins, Nobody; then Point of Contact
        m = {'def': 1}
        v.update(sick=T >= 2, slide=T >= 2, down=T >= 3, wrong=T >= 3, room=T >= 4, nobody=T >= 4)
        if T >= 5: m.update(dmg=1, pen=1, edge=1, imperceptible=True)
    else:  # Call the Shot, Long Barrel; Say It, Round the Corner; Through One, Fire Without Looking; Will, It Knows; then Point of Contact
        m = dict(first_boon=1)
        v.update(fire='old' if T >= 3 else None)
        if T >= 2: m.update(declared=1 + (T >= 4))
        if T >= 3: m.update(through=1)
        if T >= 4: m.update(keep=1)
        if T >= 5: m.update(dmg=1, pen=1, edge=1, imperceptible=True)
    return dict(m, vert=v)


def after(T, way):
    v, m = {}, {}
    if way == 'fist':  # Pistol-Whip, Powder Burn; Muzzle, Elbow, Juggler's Hands; Both Barrels, Reload; Point of Contact, Second Barrel; then Will
        m = dict(dmg=1, whip=1)
        v.update(elbow=T >= 2, press=int(T >= 2), steal=T >= 2, double=(T >= 3) + (T >= 4), reload=T >= 3, bounce=T >= 5, past=T >= 5)
        if T >= 2: m.update(pen=1)
        if T >= 4: m.update(imperceptible=True); v.update(spend=2)
        if T >= 5: m.update(through=1); v.update(back=2)
    elif way == 'vertigo':  # Turn Them Round, Off the Wall; Sick, Lost Their Footing; Which Way Is Down, Wrong One; The Room Spins, Nobody; then Point of Contact
        m = {'def': 1}
        v.update(press=1, sick=T >= 2, foot=T >= 2, down=T >= 3 and 'press', wrong=T >= 3, room=T >= 4, nobody=T >= 4)
        if T >= 5: m.update(dmg=1, pen=1, imperceptible=True); v.update(spend=2, double=1)
    else:  # Call the Shot, Round the Corner; Say It, Past Your Ear; Through One, Fire Without Looking; Will, It Knows; then Point of Contact
        m = dict(first_boon=1)
        v.update(say=int(T >= 2), past=T >= 2, bounce=T >= 3, fire=T >= 3)
        if T >= 3: m.update(through=1)
        if T >= 4: m.update(keep=1); v.update(back=2)
        if T >= 5: m.update(dmg=1, pen=1, imperceptible=True); v.update(spend=2, double=1)
    return dict(m, vert=v)


def tuned(f, way, how):
    def build(T):
        m = f(T, way)
        for x in how.split('&') if how else ():
            k, x = x.split('=')
            k, _, lo = k.partition('@')
            if lo and str(T) not in lo:
                continue
            (m['vert'] if k[:2] == 'v.' else m)[k.removeprefix('v.')] = eval(x, dict(T=T))
        return m
    return build


ONLY = next((a[5:].split(';') for a in sys.argv if a.startswith('only=')), [f'{w}, {e}' for w in ('fist', 'vertigo', 'will') for e in ('before', 'after')])
NAMES = []
for _n in ONLY:  # 'fist, after' or 'fist, after|v.spend=3&whip=0'
    _b, _, _how = _n.partition('|')
    if ',' in _b and _b.split(', ')[0] in ('fist', 'vertigo', 'will'):
        _w, _e = _b.split(', ')
        b.BUILDS[_n] = tuned(before if _e == 'before' else after, _w, _how)
        b.HOME[_n] = 'Vertigo Bullet'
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
    args = [a for a in sys.argv[1:] if a != 'alone' and '=' not in a]
    N = int(args[0]) if args else 4000
    tiers = [int(t) for t in (args[1] if len(args) > 1 else '12345')]
    fights = list(ALONE if solo else b.MIXED)
    names = ['Bare engine'] + NAMES
    jobs = [(T, e, n, N) for T in tiers for n in names for e in fights]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(alone if solo else party, jobs, 1)))
    win = lambda T, n: 100 * st.mean(won[T, e, n, N] for e in fights)
    print(f"{'wins in 100, ' + '/'.join(fights):52s}" + ''.join(f'{"T" + str(T):>14s}' for T in tiers))
    for n in names:
        print(f'{n:52s}' + ''.join(f"{win(T, n):7.1f} ({win(T, n) - win(T, 'Bare engine'):+4.0f})" for T in tiers), flush=True)
