"""Fierce Horse Soul, before and after the tidy-up of 29 December 2026 (playtest.md, "Fierce Horse Soul, tidied").

One hunter with three of the other styles, as in sword_law.py, or alone, in several main styles.
Each main style is played three ways: on its own, with the companion art given free on top, and with
the art bought out of the main style's XP (LAG: how many Tiers of nodes it goes without).

Run: python3 fierce_horse.py [N] [tiers] [party|alone|legend] [variants, split by ;]
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

_argv, sys.argv = sys.argv, sys.argv[:1]  # the other scripts read their own arguments when imported
import builds as b
import head_of_john, ki_rata, murderous_blade, pankrash, pattram, sword_law  # noqa: E401,F401  (their builds)
sys.argv = _argv

MAIN = {'No style': 'Bare engine', 'Sword Law': 'Sword Law, Weight, after', 'Pattram': 'Edge of the Hand, Might 3, after', 'Pankrash': 'axis, after',
        'Krayu Mat': 'Krayu Mat, twin soul', 'Murderous Blade': 'Murderous Blade, Drain, after', 'Head of John': 'skin, after', 'Rider': 'Rider, keeper'}
KI = 'Ki Rata, Points, after'
LAG = {1: 0, 2: 1, 3: 2, 4: 2, 5: 2}  # about the XP the art costs by then: 9, 20, 39, 45 and 52


def held(lag):
    class Held(int):
        """A Tier's numbers with only the nodes a style has some Tiers below."""
        def __ge__(self, o): return int(self) - lag >= int(o)
        def __gt__(self, o): return int(self) - lag > int(o)
        def __lt__(self, o): return int(self) - lag < int(o)
        def __le__(self, o): return int(self) - lag <= int(o)
    return Held


def before(T, **k):
    return dict(dict(hard=T >= 2, pin=True, harm='old' if T >= 2 else None, take=T >= 3, mend=T >= 3, fist=T >= 4), **k)


def after(T, **k):
    return dict(dict(near=True, hard=T >= 2, pin=True, harm='bloodied' if T >= 2 else None, chase=(True if T == 2 else 'take') if T >= 2 else None,
                     take=T >= 3, mend=T >= 3, fist=T >= 4, run=2), **k)


VARIANTS = {
    'before': before, 'before, no pin': lambda T: before(T, pin=False),
    'after': after, 'after, no pin': lambda T: after(T, pin=False), 'after, no chase': lambda T: after(T, chase=None),
    'after, curse only': lambda T: after(T, chase=T >= 2), 'after, old store': lambda T: after(T, near=False),
    'after, take 2': lambda T: after(T, limit=(2, 0)), 'after, no take': lambda T: after(T, take=False), 'after, no fist': lambda T: after(T, fist=False),
    'after, no run': lambda T: after(T, run=0), 'after, blast': lambda T: after(T, blast=T >= 5),
    'P1': lambda T: after(T, pin='press', pin_cost=1), 'P2': lambda T: after(T, pin='press', pin_cost=2),
    'P1 blast': lambda T: after(T, pin='press', blast=T >= 5), 'P1 chase+breath': lambda T: after(T, pin=False, take=False),
    'P1 arrest+breath': lambda T: after(T, pin='press', chase=None), 'P1 old fist': lambda T: after(T, pin='press', run=0),
    'P3': lambda T: after(T, pin='press'), 'P4': lambda T: after(T, pin='press', wise=True), 'P4 curse': lambda T: after(T, pin='press', wise=True, chase=T >= 2), 'P4 nochase': lambda T: after(T, pin='press', wise=True, chase=None),
    'T a': lambda T: after(T, pin='press', limit=(2, 0)), 'T b': lambda T: after(T, pin='press', times=1, run_times=1), 'T c': lambda T: after(T, pin='press', limit=(2, 0), times=1, run_times=1),
    'T d': lambda T: after(T, pin='press', limit=(1, 1)), 'T e': lambda T: after(T, pin='press', limit=(1, 1), times=1, run_times=1), 'T f': lambda T: after(T, pin='press', limit=(1, 1), cap=0),
    'B': lambda T: after(T, pin='press', times=1, run_times=1), 'C': lambda T: after(T, pin='press', times=1, run_times=1, cap=0),
    'C chase road': lambda T: after(T, pin=False, take=False, times=1, run_times=1, cap=0), 'C arrest road': lambda T: after(T, pin='press', chase=None, times=1, run_times=1, cap=0), 'C blast': lambda T: after(T, pin='press', times=1, run_times=1, cap=0, blast=T >= 5),
    'F1': lambda T: after(T, pin='press', pin_cost=2, times=1, run_times=1, run=3), 'F2': lambda T: after(T, pin='press', pin_cost=2, times=1, run_times=1, run=3, limit=(2, 0)),
    'F3': lambda T: after(T, pin='press', pin_cost=2, limit=(2, 0)),
    'chase + breath': lambda T: after(T, pin=False, take=False), 'arrest + breath': lambda T: after(T, chase=None),
}
SOLO = {'Hard': [[('std', 0)] * 2, [('mob', 0, '', 5), ('std', 0)], [('elite', 0)]],
        'Deadly': [[('std', 0)] * 3, [('elite', 0), ('std', 0)], [('mob', 0, '', 5), ('elite', 0)]]}


def make(style, var, how):
    f = b.BUILDS[MAIN[style]]
    lag = {'top': 0, 'swap': None}.get(how, 0)

    def go(T):
        n = LAG[T] if lag is None else 0
        m = dict(f(held(n)(T) if n else T))
        return dict(m, hunt=VARIANTS[var](T)) if var else m
    return go


def cell(job):
    T, enc, name, N, how = job
    b.DECLARE[0] = True
    style, var, way = name
    n = KI if style == 'Ki Rata' else str(name)
    if style != 'Ki Rata':
        b.BUILDS[n] = make(*name)
        b.HOME[n] = b.HOME.get(MAIN[style]) or next((s for s, ways in b.STYLES.items() if MAIN[style] in ways), None)
    if how == 'party':
        # the same seed for every variant of a style
        return b.mixed_cell((T, enc, n, N, False))
    random.seed(str((T, enc, style)))
    b.CLASH[0] = True
    won = 0
    for i in range(N):
        path = list(b.PATHS)[i % 4]
        p = b.pc(path, T, b.dressed(path, b.HOME.get(n)), b.BUILDS[n](T))
        p.HP, p.maxHP, p.F, p.team = p.HP + 6, p.maxHP + 6, min(10, p.F + 4), [p]
        group = [('legend', -1 if T > 1 else 0)] if how == 'legend' else SOLO[enc][i // 4 % 3]
        foes = [b.foe(e[0], T + e[1], b.TUNED, *e[2:]) for e in group]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
            f.turns = min(f.turns, 2 if how == 'legend' else 1)
        won += b.fight_b([p], foes, b.TUNED)[1] is True
    return won / N


if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    how = sys.argv[3] if len(sys.argv) > 3 else 'party'
    vs = sys.argv[4].split(';') if len(sys.argv) > 4 else ['before', 'after']
    encs = {'party': list(b.MIXED), 'alone': list(SOLO), 'legend': ['Legend']}[how]
    rows = [(None, 'main')] + [(v, w) for v in vs for w in (sys.argv[5].split(',') if len(sys.argv) > 5 else ('top', 'swap'))]
    jobs = [(T, e, (s, v, w), N, how) for T in tiers for s in MAIN for v, w in rows for e in encs] + [(T, e, ('Ki Rata', None, 'main'), N, how) for T in tiers for e in encs]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    rate = lambda T, n: 100 * st.mean(won[T, e, n, N, how] for e in encs)
    for T in tiers:
        print(f'== Tier {T}, {how}: ' + ', '.join(MAIN) + f" | mean | Ki Rata {rate(T, ('Ki Rata', None, 'main')):.0f}")
        for v, w in rows:
            r = [rate(T, (s, v, w)) for s in MAIN]
            print(f"{v or 'main style only':22s}{w:5s}" + ''.join(f'{x:6.0f}' for x in r) + f'  |{st.mean(r[1:]):6.1f}')
