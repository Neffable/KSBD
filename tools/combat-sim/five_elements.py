"""Five Elements Internal Technique, before and after the tidy-up of 29 December 2026 (playtest.md, "Five
Elements, tidied up"), and as a circle since the day after ("Five Elements as a circle").

It's a companion art, so it's played beside eight main styles, against the same XP in the main style. At each
Tier the fighter has a shallow main style (DEPTH) and then either leaves the rest of the XP unspent, spends it
on more of the main style, or on the companion as it was (`old`) or became (`new`),
or as the circle it is now (`circle`, starting from any element).

  party  one of them in a mixed party of four
  alone  nobody else, with the Lone Hero rule, against a pair, an elite, or a foe with a mob
  four   a whole party, four different main styles, all spending the XP the same way
Anyone can Declare, so don't compare with the older tables.

Run: python3 five_elements.py [N] [tiers] [party|alone|four] [styles] [busy]   e.g. 700 123 party (about 80 seconds)
styles: each main style on its own line too. busy: half of the rounds' interrupts go to something else.
Not played: Earth's push, Water's step and what it ends. The Mountain Leans costs the foe a turn half the time (8 in 10 alone).
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ORIG = dict(b.BUILDS)
STYLES = ['Sword Law', 'Pankrash', 'Pattram Sword Hand', 'Head of John', 'Murderous Blade', 'Krayu Mat, twin soul', 'Empty Palms', 'Rider, keeper']
DEPTH = {2: 1, 3: 1, 4: 3, 5: 3}  # the main style's nodes go up to this Tier before the rest of the XP is spent
FORM = {  # and at Tier I it's a bare Form, for the styles whose Tier I nodes can be told apart
    'Sword Law': dict(edge=2),
    'Pankrash': dict(circle_turn=dict(cap=4, dmg=1, root=False, borrow=False, again=False, next=False, idle=0, well=False)),
    'Pattram Sword Hand': dict(breath=dict(n=3, dmg=4, kill='last', aim=0), flame0=0),
    'Murderous Blade': dict(frenzy=0, frenzy_max=0, bloodied_hit=0, drop_flame=0),
}
WAYS = {'': 'XP unspent', 'own': 'the main style', 'old': 'Five Elements, before', 'new': 'Five Elements, after', 'circle': 'Five Elements, the circle'}
SOLO = {'Pair': [('std', 0)] * 2, 'Elite': [('elite', 0)], 'Mixed': [('std', 0), ('mob', 0, '', 4)]}
EASE = {1: 1.4, 2: 1.35, 3: 1.2, 4: 1.15, 5: 1.05}  # as in diamond_soul.py


def home(style):
    return next(s for s, ways in b.STYLES.items() if style in ways)


def deep(n):
    """A number that is at least a Tier only up to n."""
    class Depth(int):
        def __ge__(self, other): return n >= other
        def __lt__(self, other): return n < other
    return Depth


def art(T, way, alone):
    """9, about 13, 31, 43 or 47, and 50 or 54 XP. The circle: 9, 13, 30, 38 and 45."""
    if way == 'circle':  # in the order of the cycle from anywhere; the first elements learned are made stronger first
        i = random.randrange(5)
        known = (b.CYCLE[i:] + b.CYCLE[:i])[:2 if T < 3 else 5]
        return dict(answers=known, ups=known[:{1: 0, 2: 1, 3: 3}.get(T, 5)], pair=True, cycle=T >= 3, cap='halo' if T >= 5 else False,
                    free=True, fire=2 + (T >= 4), own=T // 2 if alone else 0, hold=0.8 if alone else 0.5)
    if way == 'old':
        return dict(answers={1: ('wood', 'metal'), 2: ('wood', 'fire', 'metal')}.get(T, b.CYCLE), ups={1: (), 2: ('metal',), 3: ('fire', 'metal')}.get(T, b.CYCLE),
                    cycle=T >= 3, cap='halo' if T >= 5 else False)
    return dict(answers={1: ('wood', 'metal'), 2: ('wood', 'fire')}.get(T, b.CYCLE), ups={1: (), 2: (), 3: ('fire', 'metal')}.get(T, b.CYCLE), pair=T >= 2,
                cycle=T >= 3, cap='halo' if T >= 5 else False, free=True, fire=2 + (T >= 4), own=T // 2 if alone else 0, hold=0.8 if alone else 0.5)


def build(T, style, way, alone=False):
    if way == 'own':  # most scripts add Tier IV's nodes at Tier V, so Tier IV borrows them
        return dict(ORIG[style](deep(5)(4) if T == 4 else T))
    m = dict(ORIG[style](1), **FORM.get(style, {})) if T == 1 else dict(ORIG[style](deep(DEPTH[T])(T)))
    if way:
        m['seals'] = art(T, way, alone)
    return m


def ready(foes):
    for f in foes:
        f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
    return foes


def alone(T, e, style, way, N):
    won = 0
    for i in range(N):
        p = list(b.PATHS)[i % 4]
        c = b.pc(p, T, b.dressed(p, home(style)), build(T, style, way, True))
        c.team, c.HP, c.F = [c], c.maxHP + 6, min(10, c.F + 4)  # Lone Hero
        c.maxHP = c.HP
        foes = ready([b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in SOLO[e]])
        for f in foes:
            if f.name == 'elite':
                f.turns = 1
            if f.mob is None:
                f.HP = f.maxHP = max(1, round(f.HP * EASE[T]))
        won += b.fight_b([c], foes, b.TUNED, 30)[1] is True
    return won / N


def four(T, e, _, way, N):
    draw, won = random.Random(f'{T}{e}'), 0
    for _ in range(N):
        pcs = [b.pc(p, T, b.dressed(p, home(s)), build(T, s, way)) for p, s in zip(b.PATHS, draw.sample(STYLES, 4))]
        for p in pcs:
            p.team = pcs
        won += b.fight_b(pcs, ready([b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in b.MIXED[e]]), b.TUNED)[1] is True
    return won / N


def party(T, e, style, way, N):
    return b.mixed_cell((T, e, f'{style}: {way}', N, False))


for _s in STYLES:
    for _w in WAYS:
        b.BUILDS[f'{_s}: {_w}'], b.HOME[f'{_s}: {_w}'] = (lambda T, s=_s, w=_w: build(T, s, w)), home(_s)


def cell(job):
    mode, busy, *rest = job
    b.DECLARE[0] = b.CLASH[0] = True
    b.BUSY[0] = busy
    random.seed(str(job))
    return dict(party=party, alone=alone, four=four)[mode](*rest)


if __name__ == '__main__':
    args = sys.argv[1:]
    N = int(args[0]) if args else 700
    tiers = [int(t) for t in args[1]] if len(args) > 1 else [1, 2, 3, 4, 5]
    mode = next((m for m in ('alone', 'four') if m in args), 'party')
    busy = 0.5 if 'busy' in args else 0.0
    fights = list(SOLO if mode == 'alone' else b.MIXED)
    who = lambda T: ['any'] if mode == 'four' else list(FORM) if T == 1 else STYLES
    jobs = [(mode, busy, T, e, s, w, N) for T in tiers for s in who(T) for w in WAYS for e in fights]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    win = lambda T, s, w: 100 * st.mean(won[mode, busy, T, e, s, w, N] for e in fights)
    gain = lambda T, w, ss: st.mean(win(T, s, w) - win(T, s, '') for s in ss)
    print(f"{mode + (', half the interrupts spent' if busy else '') + ', gain in points':48s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers))
    print(f"{'(wins in 100 with the XP unspent)':48s}" + ''.join(f'{st.mean(win(T, s, "") for s in who(T)):7.1f}' for T in tiers))
    for w in list(WAYS)[1:]:
        print(f'{WAYS[w]:48s}' + ''.join(f'{gain(T, w, who(T)):+7.1f}' for T in tiers))
    for s in STYLES if 'styles' in args else []:
        for w in list(WAYS)[1:]:
            print(f'  {s + ": " + WAYS[w]:46s}' + ''.join(f'{gain(T, w, [s]):+7.1f}' if s in who(T) else f'{"":>7s}' for T in tiers))
