"""Medicine Palm as one plant, against the branches it has today, for the same XP. Same fights as howl_moon.py.
python3 tools/combat-sim/medicine_plant.py [N] [t=12345] [plans] [lever=value]   (tcost: Flame for Triage, pain: the Tier of Lock the Knee's Dazed)
Not played: distance, statuses on heroes and clearing them, Douse the Fire, Walk On, Doctor's Eye, the capstone."""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds, medicine_palm as mp
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
KEY = {'LAST', 'STILL', 'STOP'}
N_ = dict(WO=(1,''), SB=(1,''), DE=(1,''), WM=(1,''), LK=(1,''), TR=(2,'WO SB'), CC=(2,'DE WM'), TP=(2,'WM LK'), RE=(3,'TR'), TH=(3,'TR CC'), DI=(3,'CC'), UF=(3,'CC TP'),
  LAST=(4,'RE TH'), STILL=(4,'DI UF'), BB=(1,''), CA=(1,''), SS=(2,'BB'), NG=(2,'BB CA'), BN=(3,'SS NG'), DK=(3,'NG'), STOP=(4,'BN DK'), CAP=(5,''))
O_ = dict(SB=(1,''), DE=(1,''), WO=(1,''), PH=(2,'SB'), RE=(3,'SB PH'), TH=(3,'SB'), TR=(3,'DE WO'), LAST=(4,'RE TR'), WM=(1,''), LK=(1,''), CC=(2,'WM LK'), LA=(2,'WM LK'), PP=(2,'LK'), TP=(2,'WM+LK'),
  CF=(3,'TP'), UF=(3,'CC'), DI=(3,'CC+DE'), STILL=(4,'UF DI CF'), BB=(1,''), CA=(1,''), SS=(2,'BB'), NG=(2,'BB CA'), DK=(3,'NG'), BN=(3,'BB'), CL=(3,'CA'), STOP=(4,'DK BN CL'), CAP=(5,''))
def buy(order, G):
    def ok(n, g):
        if n == 'CAP': return len(g & KEY) >= 2
        return not G[n][1] or any(set(x.split('+')) <= g for x in G[n][1].split())
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T, new, low):
    h = lambda *n: any(x in got for x in n); k = dict(own='tier', self=True, flame=2); m = dict(doctor=k)
    if h('TR'): k.update(triage=True, triage_n=9, triage_me=True, triage_cost=int(OPT.get('tcost', 0)) if new else 0)
    if h('RE'): k.update(realign=3, realign_cost=2)
    if h('PH') or new and h('RE'): k['phys'] = 'half'
    if h('TH'): k['hands'] = True
    if h('LAST'): m['last_press'] = True; m['last_cost'] = 3
    if h('WM'): k['numb'] = True
    if h('LK'): k['lock'] = True
    if h('PP') or new and h('LK') and T >= int(OPT.get('pain', 2)): k['pain'] = True
    if h('LA') or new and h('TP'): k['ache'] = True
    if h('CC'): k['close'] = True
    if h('TP'): k['points'] = k.get('ache', False)  # without Long Ache the script stalls
    if h('CF') or new and h('TP') and T >= 3: k['catch'] = True
    if h('UF'): k['unclench'] = True
    if h('DI'): k['cheap'] = True
    if h('STILL'): k['still'] = True
    if low:
        k.update(fallen=True, forbid=True, patient=1)
        if h('BB'): k['blood'] = 'press'
        if h('CA'): k['cripple'] = 'drop'
        if h('NG'): k['rage'] = int(OPT.get('rage', 3)) if new else 3
        if h('DK'): m['pen'] = 2
        if h('BN'): k['bare'] = True
        if h('STOP'): k['stop'] = True
    return m
NEW = {'up left: healer': 'SB TR RE TH LAST WM CC DI STILL CAP LK TP UF',
 'up right: sworn': 'WM LK TP CC UF DI STILL SB TR TH LAST CAP RE',
 'both flowers': 'WM LK CC TP SB TR TH LAST STILL CAP DI RE',
 'down: fallen': 'BB NG DK SB TR TH BN CA STOP LAST CAP SS WM CC'}
OLD = {'today, healer': 'SB DE TH RE TR LAST PH WM CC DI STILL CAP LK LA TP',
 'today, sworn': 'WM LK PP LA TP CC UF CF STILL SB TH RE LAST CAP',
 'today, both': 'WM LK PP LA TP SB TH CC UF RE STILL LAST CAP DE DI',
 'today, fallen': 'BB NG CA BN DK SB TH STOP RE LAST CAP CL WM',
 'today, fallen 2': 'BB NG DK SB TH BN CA STOP RE LAST CAP CL WM'}
PL = {}
for G, D in ((N_, NEW), (O_, OLD)):
    for n, o in D.items(): PL[n] = (buy(o.split(), G), G is N_, 'BB' in o)
for n, (pl, new, low) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new, low=low: make(set(pl[T][0]), T, new, low); b.HOME[n] = 'Medicine Palm'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (pl, *_) in PL.items(): [print(f'{n:18s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = ['Bare engine', 'Sword Law', *PL]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":19s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:18]:19s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
