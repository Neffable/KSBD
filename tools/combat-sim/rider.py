"""Rider of the Endless Path, before and after (see playtest.md). Run: python3 rider.py [N] [tiers] [alone] [names;...]"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b
import head_of_john as hj

def base(T, nature, start=0): return dict(nature=nature, cap=3, bite='strict')

def before(T, way, nat):
    r = base(T, nat)
    if way == 'charge':
        r.update(hit=1)
        if T >= 2: r.update(brakes=True, tilt=True, ram='old' if T == 2 else None)
        if T >= 3: r.update(lance=1, wheel=1)
        if T >= 4: r.update(cap=5)
        if T >= 5: r.update(guard=True, pulse=1, hp=T)
    if way == 'bond':
        r.update(guard=True, hp=T)
        if T >= 2: r.update(patch=2 * T, pulse=1)
        if T >= 3: r.update(stubborn=True, getup=True)
        if T >= 4: r.update(nothing=True, armor=1)
        if T >= 5: r.update(hit=1, tilt=True, brakes=True, lance=1)
    if way == 'road':
        if T >= 2: r.update(high=True, slip=True)
        if T >= 3: r.update(swing=True)
        if T >= 4: r.update(start=3, edge=True)
        if T >= 5: r.update(horizon=1, hit=1, brakes=True, tilt=True, guard=True)
    return r

def after(T, way, nat):
    r = before(T, way, nat)
    r['bite'] = 'miss'
    if r.get('hit'): r['hit'] = 'per'
    if r.get('lance'): r['lance'] = 'per'
    if way == 'charge':
        if T >= 2: r['ram'] = 'new'
        if T >= 3: r['hooves'] = 1
    if way == 'bond':
        r.update(stubborn=False, getup=False)
        if T >= 3: r.update(temper=True, last=True)
    if way == 'road':
        if T >= 2: r.update(stream=1, snatch=True)
        if T >= 3: r.update(road=True)
    return r

NATS = {'charge': 'beast', 'bond': 'machine', 'road': 'shade'}

def make(name):
    """way:old|new[:nature][&k=v][&k@tiers=v]"""
    head, *mods = name.split('&')
    way, era, *nat = head.split(':')
    def f(T):
        r = (before if era == 'old' else after)(T, way, nat[0] if nat else NATS[way])
        for x in mods:
            k, v = x.split('=', 1)
            k, _, ts = k.partition('@')
            if not ts or str(T) in ts: r[k] = eval(v, dict(T=T))
        return dict(ride=r)
    return f

args = [a for a in sys.argv[1:] if a != 'alone']
NAMES = args[2].split(';') if len(args) > 2 else [f'{w}:{e}' for w in NATS for e in ('old', 'new')]
for n in NAMES:
    if ':' in n: b.BUILDS[n], b.HOME[n] = make(n), 'Rider of the Endless Path'

if __name__ == '__main__':
    solo = 'alone' in sys.argv
    N, tiers = int(args[0]) if args else 4000, [int(t) for t in (args[1] if len(args) > 1 else '12345')]
    fights = list(hj.ALONE if solo else b.MIXED)
    names = ['Bare engine'] + NAMES
    jobs = [(T, e, n, N) for T in tiers for n in names for e in fights]
    with Pool() as pool: won = dict(zip(jobs, pool.map(hj.alone if solo else hj.party, jobs, 1)))
    win = lambda T, n: 100 * st.mean(won[T, e, n, N] for e in fights)
    print('alone' if solo else 'party')
    for n in names:
        print(f'{n:46s}' + ''.join(f"{win(T, n):6.1f}({win(T, n) - win(T, 'Bare engine'):+5.1f})" for T in tiers), flush=True)
