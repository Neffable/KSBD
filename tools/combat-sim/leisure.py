"""Leisure Kicks, before and after, by branch at every Tier.
Run: python3 leisure.py N 'name[;name]' [t=12345]   name = branch:old|new[&knob=value]"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ADD = ('edge', 'def', 'hp_t', 'pen', 'flame0', 'first_boon')


def tree(T, *nodes):
    """nodes: (from Tier, what it gives). `pride` entries go in the pride dict."""
    m, pride = dict(kick=0), dict(start=0, cap=(T + 1) // 2 + 2, tear=2, dmg=2, thrift=3, fine=False, miss=1, boon=0, kick=False, pen=False, saw=False, wipe=False, other=False)
    for tier, gives in nodes:
        for k, v in gives.items() if T >= tier else ():
            if k == 'P':
                pride.update(v)
            else:
                m[k] = m.get(k, 0) + v if k in ADD else v
    return dict(m, pride=pride)


P = lambda **k: dict(P=k)
def kicks(T, new):
    if new:
        return tree(T, (1, P(toes=1)), (2, dict(two_press='light')), (2, P(second=0)), (3, dict(press_daze=True)), (3, P(boon=1)), (4, P(kick=True)),
                    (5, P(saw=True, wipe=True, pen=True, other=True)))
    return tree(T, (1, dict(flame0=1)), (2, dict(two_press='light')), (3, dict(press_daze=True, both_drain=1)), (3, P(boon=1)), (4, P(kick=True)),
                (5, P(saw=True, wipe=True, pen=True, other=True)))


def sin(T, new):
    late = [(5, dict(two_press='light', press_daze=True)), (5, P(kick=True))]
    if new:
        return tree(T, (1, P(fine=True, taunt=True)), (2, dict(too_angry=True)), (2, P(look=True)), (3, P(laugh=True)), (3, P(deeper=2, den='contempt', mockboon=True)),
                    (4, P(miss=2, shame="goad")), (5, P(second=0)), *late)
    return tree(T, (1, P(fine=True)), (1, dict(gambit=(1, 'Angry', 1))), (2, dict(miss_drain=1)), (3, P(deeper=2, den='flame')),
                (4, P(miss=2)), (4, dict(miss_flame=1)), (5, dict(both_drain=1)), *late)


def fists(T, new):
    late = [(5, dict(two_press='light', press_daze=True)), (5, P(kick=True))]
    if new:
        return tree(T, (1, P(boon=1)), (2, P(saw=True)), (3, P(wipe=True, bet=2)), (4, P(pen=True, other=True)), (5, P(second=0)), *late)
    return tree(T, (1, P(boon=1)), (2, P(saw=True)), (3, P(wipe=True)), (4, P(pen=True, other=True)), (5, dict(both_drain=1)), *late)


WAYS = dict(kicks=kicks, sin=sin, fists=fists)


def make(name):
    base, *mods = name.split('&')
    way, era = base.split(':')

    def build(T):
        m = WAYS[way](T, era == 'new')
        for x in mods:
            k, v = x.split('=', 1)
            if '@' in k:
                k, lo = k.split('@')
                if T not in [int(c) for c in lo]:
                    continue
            v = eval(v, dict(T=T))
            if k[:2] == 'P.':
                m['pride'][k[2:]] = v
            else:
                m[k] = v
        return m
    return build


def cell(job):
    b.DECLARE[0] = True
    return b.mixed_cell(job)


N = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
NAMES = sys.argv[2].split(';') if len(sys.argv) > 2 else [f'{w}:{e}' for w in WAYS for e in ('old', 'new')]
for n in NAMES:
    if ':' in n:
        b.BUILDS[n], b.HOME[n] = make(n), 'Leisure Kicks'
if __name__ == '__main__':
    tiers = [int(t) for t in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    jobs = [(T, e, n, N, False) for T in tiers for n in ['Bare engine'] + NAMES for e in b.MIXED]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    print(f"{'gain in points, ' + '/'.join(b.MIXED):44s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers))
    for n in NAMES:
        print(f'{n:44s}' + ''.join(f"{100 * st.mean(won[T, e, n, N, False] - won[T, e, 'Bare engine', N, False] for e in b.MIXED):+7.1f}" for T in tiers)
              + ' | ' + ' '.join('/'.join(f"{100 * won[T, e, n, N, False]:.0f}" for e in b.MIXED) for T in tiers), flush=True)
