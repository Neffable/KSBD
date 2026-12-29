"""Flying Snow by branch, before and after the tidy-up of 29 December 2026 (playtest.md, "Flying Snow, tidied up").

usage: python3 flying_snow.py N tiers party|alone ['build[&knob=value];...']
e.g.   python3 flying_snow.py 1800 12345 party
       python3 flying_snow.py 2500 24 alone 'leaf:new;leaf:new&start=0;Sword Law'

N is fights per kind of fight. A build is leaf, wind, aval or mix, then :old or :new. A knob is a key of the
snow settings in builds.py, or ward or high1; knob@24=value sets it at Tiers II and IV only.
Not played: pushes, hiding, areas, real height, Leap the Field, Lead Them a Dance, Laughing All the Way, the capstone.
"""
import random, statistics as st, sys
from multiprocessing import Pool
import builds as b

def tree(T, *nodes):
    sn = dict(per=1 + (T >= 3), cap=3, at=3, dmg=2, big=3, light=1, open=1, hard=False, idle="gather", pen=0, keep=False, again=False, burst=False)
    m = {'def': 0}
    for tier, g in nodes:
        if T >= tier:
            for k, v in g.items():
                if k in ('ward', 'high1', 'snowfall'): m[k] = v
                else: sn[k] = v
    return dict(m, snow=sn)

def leaf(T, new):
    if new:  # Mock and Bound, Lost in the Snow; On One Leaf, Drift Aside, Harder; Tired; Can't Hit Snow; V: Avalanche
        return tree(T, (1, dict(per=2, mockp=True, start=1)), (2, dict(light=2, ward=-2, hard=True)), (3, dict(tired=1)), (4, dict(nosell=2)),
                    (5, dict(pen=2, burst=True, cap=5, leap=2)))
    return tree(T, (1, dict(light=2)), (2, dict(ward=-3, hard=True)), (3, dict(ward=-2, tire=1)), (4, dict(snowfall=6)), (5, dict(start=1, pen=2, burst=True, cap=5)))
def wind(T, new):
    if new:  # Fingertip Push, Highest Branch; High Ground, Ride; Leap, Take Flight, Above; Flight; V: Avalanche
        return tree(T, (1, dict(per=2, start=1)), (2, dict(high1=True)), (4, dict(above=(T + 1) // 2)), (5, dict(pen=2, burst=True, cap=5, leap=2)))
    return tree(T, (1, dict(per=2)), (2, dict(high1=True)), (5, dict(start=1, pen=2, burst=True, cap=5)))
def aval(T, new):
    if new:  # Descend, Highest Branch; Hailstone, Fall on Them; Settles, Light Again; Avalanche, Buried; V: Can't Hit Snow
        return tree(T, (1, dict(leap=2, start=1)), (2, dict(hail=2, pen=2)), (3, dict(keep=True, again=True)), (4, dict(burst=True, cap=5)),
                    (5, dict(light=2, ward=-2, hard=True, tired=1, nosell=2)))
    return tree(T, (1, dict(start=1)), (2, dict(pen=2)), (3, dict(keep=True, again=True)), (4, dict(burst=True, cap=5)),
                (5, dict(light=2, ward=-2, hard=True, tire=1, snowfall=6)))
def mix(T, new):  # the best I can pick across branches with the same number of nodes
    return tree(T, (1, dict(per=2, start=1)), (2, dict(high1=True, leap=2)), (3, dict(pen=2, again=True, ward=-2, light=2)), (4, dict(burst=True, cap=5)), (5, dict(tired=1, nosell=2, keep=True, hard=True)))
WAYS = dict(leaf=leaf, wind=wind, aval=aval, mix=mix)

def make(name):
    base, *mods = name.split('&')
    way, era = base.split(':')
    def build(T):
        m = WAYS[way](T, era == 'new')
        for x in mods:
            k, v = x.split('=', 1)
            if '@' in k:
                k, lo = k.split('@')
                if str(T) not in lo: continue
            v = eval(v, dict(T=T))
            if k in ('ward', 'high1', 'snowfall'): m[k] = v
            else: m['snow'][k] = v
        return m
    return build
SOLO = {'2 standard': [('std', 0)] * 2, 'elite': [('elite', 0)], 'std+mob': [('std', 0), ('mob', 0, '', 5)], 'std+lower': [('std', 0), ('std', -1)]}
def cell(job):
    how, T, enc, n, N = job
    b.DECLARE[0] = b.CLASH[0] = True
    if how == 'party': return b.mixed_cell((T, enc, n, N, False))
    random.seed(f'{T} {enc} {n}'); draw, won = random.Random(f'{T} {enc}'), 0
    for _ in range(N):
        path = draw.choice(list(b.PATHS))
        style = b.HOME.get(n) or next((s for s, w in b.STYLES.items() if n in w), None)
        c = b.pc(path, T, b.dressed(path, style), b.BUILDS[n](T))
        c.HP = c.maxHP = c.maxHP + 6
        c.F, c.team = min(10, c.F + 4), [c]
        foes = [b.foe(e[0], max(1, T + e[1]), b.TUNED, *e[2:]) for e in SOLO[enc]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st, f.strike_hit = {}, 0, True, 0, {}, f.T
            if f.name == 'elite': f.turns = 1
            if f.mob is None: f.HP = f.maxHP = max(1, round(f.HP * 1.4))
            else: f.mob = max(1, round(round(f.mob * 1.4) * .8))
        won += b.fight_b([c], foes, b.TUNED)[1] is True
    return won / N
N, tiers, how = int(sys.argv[1]), [int(c) for c in sys.argv[2]], sys.argv[3]
NAMES = sys.argv[4].split(';') if len(sys.argv) > 4 else [f'{w}:{e}' for w in WAYS for e in ('old', 'new')] + ['Sword Law', 'Cutting, every cut', 'Empty Palms', 'Flying Snow']
for n in NAMES:
    if ':' in n: b.BUILDS[n], b.HOME[n] = make(n), 'Flying Snow'
if __name__ == '__main__':
    encs = list(SOLO if how == 'alone' else b.MIXED)
    names = ['Bare engine'] + NAMES
    jobs = [(how, T, e, n, N) for T in tiers for n in names for e in encs]
    with Pool() as p: won = dict(zip(jobs, p.map(cell, jobs, 1)))
    w = lambda T, n: 100 * st.mean(won[how, T, e, n, N] for e in encs)
    for n in names:
        print(f'{n:44s}' + ''.join(f"{w(T, n):6.0f} ({w(T, n) - w(T, names[0]):+5.1f})" for T in tiers), flush=True)
