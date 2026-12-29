"""The Shadow Arts, before and after the tidy-up of 29 December 2026: all thirteen clans at every Tier,
in parties (one fighter with three of the other styles, as in sword_law.py) and alone.

Run: python3 shadow_arts.py N [party|solo] [t=12345] [clans=Viper,Toad] [key=value ...]
A key=value overrides a setting of the `clan` record of `shadow()` in the "after" rows.
Not played: the capstone, Nobody Saw, Flicker Away, traps' places, and anything that is only movement.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ARG = dict(a.split('=', 1) for a in sys.argv[2:] if '=' in a)
MODE = 'solo' if 'solo' in sys.argv else 'party'
TIERS = [int(t) for t in ARG.pop('t', '12345')]
CLANS = ARG.pop('clans', ','.join(b.CLANS)).split(',')
# One hero on the Lone Hero rules (6 more HP and 4 more Flame), against what a lone hero meets. The HP the foes keep at
# each Tier brings a fighter with no style near 50%, so that there's room to see a gain.
SOLO = {'two standard': [('std', 0)] * 2, 'elite': [('elite', 0)], 'standard and mob': [('std', 0), ('mob', 0, '', 5)]}
EASE = [float(x) for x in ARG.pop('ease', '1,1,1,1,1').split(',')]
for era in ('old', 'new'):
    for c in b.CLANS:
        b.BUILDS[f'{c}, {era}'] = lambda T, c=c, era=era: b.shadow(T, c, era=era, **({k: eval(v, {'T': T}) for k, v in ARG.items()} if era == 'new' else {}))
        b.HOME[f'{c}, {era}'] = 'The Shadow Arts'


def alone(job):
    T, enc, name, N = job
    random.seed(f'{T} {enc} {name}')
    draw, won = random.Random(f'{T} {enc}'), 0
    for _ in range(N):
        path = draw.choice(list(b.PATHS))
        c = b.pc(path, T, b.dressed(path, b.HOME.get(name)), b.BUILDS[name](T))
        c.HP = c.maxHP = c.maxHP + 6
        c.F, c.team = min(10, c.F + 4), [c]
        foes = [b.foe(*e[:1], T + e[1], b.TUNED, *e[2:]) for e in SOLO[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
            if f.mob is None:
                f.HP = f.maxHP = max(1, round(f.HP * EASE[T - 1]))
            if f.name == 'elite':
                f.turns = 1
        won += b.fight_b([c], foes, b.TUNED)[1] is True
    return won / N


def cell(job):
    b.DECLARE[0] = b.CLASH[0] = True
    return alone(job) if MODE == 'solo' else b.mixed_cell(job + (False,))


if __name__ == '__main__':
    N = int(sys.argv[1])
    encs = list(SOLO) if MODE == 'solo' else list(b.MIXED)
    names = ['Bare engine'] + [f'{c}, {era}' for c in CLANS for era in ('old', 'new')]
    jobs = [(T, e, n, N) for T in TIERS for n in names for e in encs]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    W = lambda T, n: 100 * st.mean(won[T, e, n, N] for e in encs)
    print(f'{MODE}: % of fights won ({", ".join(encs)}; {N} each)\n{"":20s}' + ''.join(f'{"T" + str(T):>14s}' for T in TIERS) + '   mean change')
    print(f'{"no style":20s}' + ''.join(f'{W(T, "Bare engine"):14.0f}' for T in TIERS))
    tot = []
    for c in CLANS:
        o, n = ([W(T, f'{c}, {era}') for T in TIERS] for era in ('old', 'new'))
        tot.append((o, n))
        print(f'{c:20s}' + ''.join(f'{x:8.0f} ->{y:3.0f}' for x, y in zip(o, n)) + f'{st.mean(n) - st.mean(o):+10.1f}', flush=True)
    print(f'{"average":20s}' + ''.join(f'{st.mean(o[i] for o, _ in tot):8.0f} ->{st.mean(n[i] for _, n in tot):3.0f}' for i in range(len(TIERS))))
    print(f'{"best less worst":20s}' + ''.join(f'{max(o[i] for o, _ in tot) - min(o[i] for o, _ in tot):8.0f} ->{max(n[i] for _, n in tot) - min(n[i] for _, n in tot):3.0f}' for i in range(len(TIERS))))
