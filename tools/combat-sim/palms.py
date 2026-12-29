"""Empty Palms, before and after the tidy-up of 29 December 2026, by branch.

One fighter with three of the other styles, as in sword_law.py: how much more often the party wins
than with a fighter who has no style in the same seat. Compare only with itself.

Run: python3 palms.py [N] [tiers] [name part]
Not played: pushes, movement, cover, flyers, Push of Air, the capstone.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

FIGHTS = list(b.MIXED) + list(b.ODDS)


def tree(T, *nodes, **palm):
    """nodes: (from Tier, what it gives, what it gives the flurry)."""
    m, p = {}, dict(n=1 + (T >= 4), dmg=2, again=False, great=False, all=False, many=False, boom=False)
    for tier, gives, *flurry in nodes:
        if T >= tier:
            m.update(gives)
            for k, v in (flurry[0] if flurry else {}).items():
                p[k] = p[k] + v if k == 'n' else v
    return dict(m, palm=dict(p, **palm))


PARRY = dict(parry=4, parry_p=0.6, parry_cost=1)
BURN = dict(pen=0, st_pen=9, strike_st='Vulnerable', st_cost=1)


def many(T, new, **k):
    o = dict(all='chain', bodies=1, unseen='far', knee='new')
    o.update(k)
    return tree(T, (1, {}, dict(again=True)), *([(1, dict(unseen=o['unseen']))] if new else [(1, dict(big=2))]),
                (2, dict(knee=o['knee'] if new else 'old')),
                (2, {}, dict(chain=o['all'] == 'chain', bodies=o['bodies']) if new else dict(all=True, sap=True)),
                (3, BURN), (3, {}, dict(many=True)), (4, {}, dict(boom=True, n=1)), (4, PARRY),
                (5, dict(first_boon=1, prayer=2)), (5, {}, dict(great=True)))


def great(T, new, **k):
    o = dict(ox='tier', print='tier', sure=1, plus=2, big=2, use='print')
    o.update(k)
    return tree(T, *([(1, dict(big=o['big']))] if new else [(1, dict(unseen='first'))]), (2, {}, dict(great=o['use'], sure=o['sure'], plus=T if o['plus'] == 'T' else o['plus']) if new else dict(great=True)),
                (3, {}, dict(print=o['print'] if new else True, **(dict(great='always') if o['use'] == 'print' else {}))), *([(3, dict(big=max(2, T) if o['ox'] == 'tier' else 2))] if new else [(3, dict(higher_dmg=2))]),
                (4, dict(prayer=2)), (4, {}, dict(again=True)), *([(5, dict(unseen='far'))] if new else [(5, dict(big=2))]), (5, PARRY), (5, dict(first_boon=1)))


def mantra(T, new, **k):
    o = dict(restrain=1, n=1, mercy='bloodied', lecture=9)
    o.update(k)
    return tree(T, (1, dict(first_boon=1)), (1, dict(prayer=2)), (1, PARRY),
                (2, dict(restrain=o['restrain'], restrain_n=o['n'], lecture=o['lecture']) if new else dict(calm=2, lecture=2)), (2, dict(parry=3)),
                (3, dict(mercy=o['mercy'] if new else 'always')), (3, dict(knee='new' if new else 'old')), (4, dict(turn_point=1, turn_cost=3, parry_cost=0)),
                (5, dict(turn_point=2)), (5, {}, dict(again=True)))


NAMES = []


def add(name, f, *a, **k):
    NAMES.append(name)
    b.BUILDS[name], b.HOME[name] = (lambda T: f(T, *a, **k)), 'Empty Palms'


for _n, _f in (('Many Palms', many), ('The Great Palm', great), ('Trigram Mantra', mantra)):
    add(f'{_n}, before', _f, False)
    add(f'{_n}, after', _f, True)
add('x Great: ox 2', great, True, ox='')
add('x Great: print 2', great, True, print=True)
add('x Great: no boon', great, True, sure=0)
add('x Great: +Tier each', great, True, plus='T')
add('x Great: +4 each', great, True, plus=4)
add('x Great: never always', great, True, use=True)
add('x Mantra: restraint, 2 palms', mantra, True, n=2)
add('x Mantra: no restraint', mantra, True, restrain=0)


def cell(job):
    b.DECLARE[0] = True
    return b.mixed_cell(job)


if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    part = sys.argv[3] if len(sys.argv) > 3 else ''
    names = [n for n in NAMES if part in n and (part or not n.startswith('x'))] + ['Sword Law', 'Cutting, every cut', 'Ki Rata, dodging'] * (not part)
    jobs = [(T, e, n, N, False) for T in tiers for n in ['Bare engine'] + names for e in FIGHTS]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    g = lambda T, n, e: 100 * (won[T, e, n, N, False] - won[T, e, 'Bare engine', N, False])
    print(f"{'mean of ' + '/'.join(b.MIXED):32s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   | Lone' + '      ' * (len(tiers) - 1) + '   | Horde')
    for n in names:
        print(f'{n:32s}' + ''.join(f"{st.mean(g(T, n, e) for e in b.MIXED):+7.1f}" for T in tiers)
              + ''.join('   |' + ''.join(f'{g(T, n, e):+6.1f}' for T in tiers) for e in b.ODDS), flush=True)
