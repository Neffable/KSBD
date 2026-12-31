"""Sword Souls as a rain of swords (rows of 4, 5, 6, then three great swords) against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/sword_rain.py N [t=12345] [plans]   levers: far=5 (the Tier Blades in Orbit reaches Short), knives=9, field=9

Not played: Drive Into the Sea, Immobile, Vulnerable, Sealed, pushes, flying, hazards, reach, Disarmed, the capstone's Strike (its lasting part is).
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
R = [['DP','HS','QW','SW'], ['SF','RR','DS','RB','RG'], ['WG','DT','BO','ME','WA','WS'], ['CM','CW','TE']]
KEY = set(R[3]); NT = {n: i + 1 for i, r in enumerate(R) for n in r} | {'CAP': 5}; NEED = {n: set() for n in NT}
for i in (0, 1):
    for k, n in enumerate(R[i]): NEED[R[i+1][k]].add(n); NEED[R[i+1][k+1]].add(n)
for k, n in enumerate(R[2]): NEED[R[3][k // 2]].add(n)
OT = dict(QW=(1,''), BS=(1,''), LH=(2,'QW BS'), RB=(2,'QW BS'), WA=(3,'LH'), BO=(3,'WA'), ME=(3,'WA'), DS=(3,'LH'), LD=(3,'RB'), CW=(4,'BO DS'), TH=(4,'BO'), BD=(4,'CW+BO'),
  SW=(1,''), BY=(1,''), RG=(2,'SW'), WK=(2,'SW'), TB=(2,'SW BY'), WS=(3,'RG WK'), S2=(3,'WK'), TE=(4,'WS S2'), IF=(4,'TE'),
  DP=(1,''), HS=(1,''), SF=(2,'DP'), BA=(2,'DP HS'), RR=(2,'DP HS'), WG=(3,'SF'), FR=(3,'SF'), PS=(3,'SF+RG'), CM=(4,'WG FR PS'), WH=(4,'CM'), CAP=(5,''))
def ok(n, got): return len(got & KEY) >= 2 if n == 'CAP' else not NEED[n] or bool(NEED[n] & got)
def ook(n, got):
    if n == 'CAP': return len(got & KEY) >= 2
    q = OT[n][1]; return not q or (set(q.split('+')) <= got if '+' in q else bool(set(q.split()) & got))
def buy(order, new):
    tier = NT.get if new else lambda n: OT[n][0]; o = ok if new else ook
    cost = lambda n: tier(n) + 2 + 2 * (n in KEY); got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and tier(n) <= T and o(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
def make(got, T, new):
    h = lambda n, t=0: n in got and T >= t; L = lambda n, d: int(OPT.get(n, d))  # levers
    f = (lambda a, t, o: h(a, t)) if new else (lambda a, t, o: h(o))
    o = dict(dmg=1 + h('ME'), blood=int(h('HS')), pierce=0, drink=int(h('CAP') if new else h('BD')), many=h('BO'), first=(T + 1) // 2 * h('QW'), far=int(f('BO', L('far', 4), 'TH')), reap=int(h('RR')))
    if new and h('DT'): o['thirst'] = T
    m = dict(orbit=o)
    if h('DP'): m['poem'] = T
    if h('SW'):
        m['ward'] = -2
        if f('SW', L('knives', 2), 'WK'): m['ward_back'] = True
    if h('S2'): m['ward2'] = True
    if h('RG'): m['red_god'] = True
    if f('RG', 2, 'BY'): m['def_far'] = 1
    if h('WS'): m['near_less'] = 2
    if h('TB'): m['heavy'] = True
    if h('BA'): m['drawn_first'] = 1
    if h('SF'): m['scatter'] = 'short' if f('SF', L('field', 3), 'FR') else 1
    if h('CM'): m['cleave'] = 1
    if h('TE'): m['reflect'] = True; m['reflect_cost'] = 3
    return m
NEW = {'red first': 'DP HS SF RR DT WG CM BO ME CW CAP QW SW RG WS TE',
 'gold first': 'QW HS RR BO DS ME CW DP DT SF CM CAP SW RG WS TE',
 'blue first': 'SW QW RG WS WA TE RB ME CW CAP HS BO DP DT RR',
 'orbit and ward': 'SW HS RR BO RG WS CW ME TE CAP DP DT QW SF CM',
 'blue, then gold': 'SW QW RG DS BO ME WS TE CW CAP HS RR DT',
 'red, then gold': 'HS DP SF BO DT DS CM ME CW CAP RR SW RG WS'}
OLD = {'now, Command': 'QW HS LH WA BO ME CW TH BD DP SF RR WG CM CAP SW',
 'now, Edges': 'SW BY RG WK WS TB S2 TE IF QW LH WA BO ME CW CAP HS',
 'now, Blood': 'DP HS SF BA RR FR WG CM WH QW LH WA BO ME CW CAP',
 'now, best mix': 'HS SW WK RR QW LH WS WA TE BO ME CW CAP DP SF RG',
 'now, mix two': 'HS QW LH WA BO SW ME WK WS TE TH CW CAP RR DP'}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Sword Souls'
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items():
            for T in XP: print(f'{n:22s}', T, 'left', pl[T][1], *pl[T][0])
        sys.exit()
    names = ['Bare engine', 'Sword Law', 'Cutting, every cut', *PL]
    if 'only' in OPT: names = [n for n in PL if any(w in n for w in OPT['only'].split(','))]
    F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":24s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:23]:24s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
