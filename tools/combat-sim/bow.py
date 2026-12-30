"""Shivering Arrow as one bow drawn back string by string, against its old branches for the same XP.
python3 bow.py N [t=12345] [plans] [party|alone] [only=a,b]  knobs: over=1 (Over the Horizon once a fight), eye=1 (Peregrine's Eye without its +1 to hit)
Each plan is played letting go at once (go=1) and waiting for Hold 3 (go=3); the better one counts.
"""
import sys
_argv, sys.argv = sys.argv, ['arrow.py', '1', 'x']
import arrow as A, builds as b, statistics as st
from multiprocessing import Pool
sys.argv = _argv
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
A.NEAR[0] = OPT.get('near') == '1'  # no shots at Close
A.STAYS[0] = float(OPT.get('stays', .7))
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
# new: string, hand
N_ = dict(HD=(1,'L'), QS=(1,'L'), PE=(1,'R'), MF=(1,'R'), PI=(2,'L'), GP=(2,'L'), HC=(2,'L'), TS=(2,'R'), NA=(2,'R'), SA=(2,'R'),
  WR=(3,'L'), BA=(3,'L'), NH=(3,'L'), WB=(3,'R'), TB=(3,'R'), EY=(3,'R'), BD=(4,'L'), OH=(4,'L'), FM=(4,'R'), SF=(4,'R'), CAP=(5,''))
G4 = {'BD', 'OH', 'FM', 'SF'}
O_ = dict(HD=(1,''), PE=(1,''), BP=(1,''), TS=(2,'HD PE'), BL=(2,'HD'), AW=(2,'HD'), WB=(3,'TS'), BA=(3,'BL'), TM=(3,'TS'), FM=(4,'WB BA TM'), OH=(4,'FM'),
  MF=(1,''), SA=(1,''), NA=(2,'MF'), JT=(2,'MF SA'), NW=(2,'MF'), HC=(2,'MF SA'), TB=(3,'NA JT'), CH=(3,'JT'), NC=(3,'NA'), NH=(3,'TB'), SF=(4,'TB NC CH'), WJ=(4,'SF'),
  QS=(1,''), PB=(1,''), PI=(2,'QS PB'), GP=(2,'QS PB'), TA=(2,'QS'), EY=(2,'QS PB'), WR=(3,'PI GP'), BD=(4,'WR'), B2=(4,'BD'), CAP=(5,''))
OG = {'FM', 'SF', 'BD'}
def opens(n, got, new):
    if not new: return len(got & OG) >= 2 if n == 'CAP' else not O_[n][1] or bool(got & set(O_[n][1].split()))
    t = N_[n][0]
    return t == 1 or all(any(N_[g] == (t - 1, h) for g in got) for h in 'LR')
def buy(order, new):
    G, gold = (N_, G4) if new else (O_, OG)
    got, spent, out = [], 6, {}
    cost = lambda n: G[n][0] + 2 + 2 * (n in gold)
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and opens(n, set(got), new)), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T, new, go, stuck='step'):
    h = lambda n, t=0: n in got and T >= t
    f = lambda a, t, o: h(a, t) if new else h(o)  # folded into a from Tier t, or its own old node
    j = dict(A.BASE, top=min(4, T + 1), stone=4, go=go)
    if h('HD'): j['tough'] = 3
    if f('HD', 2, 'BL'): j['keep'] = True
    if h('PE'): j['deep'] = (T + 1) // 2
    if f('PE', 2, 'AW') and OPT.get('eye') != '1': j['aim'] = 2
    if not new and h('BP'): j['brew'] = True
    if h('TS'): j['stone'] = 2
    if h('WB'): j['line'] = True
    if h('OH'): j['horizon'] = True if not new or OPT.get('over') == '1' else 'always'
    if h('MF'): j['med'] = 'just'
    if h('NA'): j['named'] = True
    if f('SA', 2, 'JT'): j['twice'] = True
    if f('SA', 3, 'CH'): j['hear'] = 'exposed'
    if h('HC'): j['here'] = True
    if h('TB'): j['bane'] = T
    if f('TB', 3, 'WJ'): j['joy'] = 1
    if h('QS'): j.update(quick=True, quick_n=2 if f('QS', 2, 'TA') else 1, fast=False)
    if h('GP'): j.update(guard=True, mine=True)
    if h('PI'): j.update(pin='stop', pin_hold=new or h('HR'))
    if h('EY'): j['blind'] = 'once'
    if h('BD'): j.update(day=2 if f('BD', 5, 'B2') else 1, mine=True)
    if h('FM') and OPT.get('mile'): j['deep'] += int(OPT['mile'])
    if new and h('OH'): j['start'] = int(OPT.get('start', 1))
    if new and h('FM') and OPT.get('calm') != '0': j['calm3'] = True
    if new and h('SF') and OPT.get('turn') != '0': j['turn'] = 1
    if h('BA') and T >= 3: j['blown'] = 3
    if h('WR'): j['walk'] = True
    if new and OPT.get('back') and (OPT['back'] == '1' or h(OPT['back'])): j['back'] = True
    if new and OPT.get('steps') and h('HD'): j['steps'] = int(OPT['steps'])
    if new and OPT.get('slip') == '1' and h('QS'): j['slip'] = True
    if new and OPT.get('blown') and h('HD', int(OPT['blown'])): j['blown'] = 3
    return dict(judge=dict(j, stuck=stuck))
NEW = {'long draw': 'HD PE PI TS WB BA OH FM CAP TB MF GP WR', 'long draw, judge': 'HD PE PI SA TB BA OH SF CAP TS WB MF FM',
 'judge': 'HD MF HC SA TB BA SF OH CAP NA PE TS PI', 'judge, named': 'HD MF PI NA TB WR SF BD CAP PE SA TS',
 'road': 'QS PE GP NA WR TB BD SF CAP PI TS EY MF', 'road, pin': 'QS MF PI TS EY WR BD SF CAP GP PE TB', 'road, stone': 'QS PE GP TS TB WR BD FM CAP NA PI MF'}
OLD = {'before, draw': 'HD PE AW TS WB BL BA FM OH QS GP WR BD CAP BP MF', 'before, draw 2': 'PE HD TS AW WB FM MF NA TB SF CAP OH BP JT',
 'before, judge': 'MF SA JT NA TB CH SF WJ HD PE TS WB FM CAP', 'before, road': 'QS PB TA GP PI WR BD B2 MF NA TB SF CAP EY',
 'before, best mix': 'PE MF TS AW NA HD TB WB SF FM CAP JT QS TA', 'before, road mix': 'QS PE TA AW TS GP WR BD WB FM CAP B2 MF NA'}
PL = {}
for D, new in ((NEW, True), (OLD, False)):
    for n, o in D.items():
        p = buy(o.split(), new)
        for go in ((1, 3) if 'QS' not in o.split()[:2] else (1,)):
            for k in (('step', 'fists') if A.NEAR[0] else ('step',)): PL[f'{n}|{go}{k}'] = (p, new, go, k)
for n, (p, new, go, k) in PL.items():
    b.BUILDS[n] = lambda T, p=p, new=new, go=go, k=k: make(set(p[T][0]), T, new, go, k); b.HOME[n] = 'Shivering Arrow'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (p, _, go, k) in PL.items():
            if go == 1 and k == 'step': [print(f'{n:22s}', T, 'left', p[T][1], *p[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = ['Bare engine', 'Sword Law, Weight, after' if 'Sword Law, Weight, after' in b.BUILDS else 'Sword Law', *PL]
    if 'only' in OPT: names = [n for n in PL if any(w in n for w in OPT['only'].split(','))]
    F = {k: v for k, v in dict(party=list(b.MIXED), alone=list(A.SOLO)).items() if k in sys.argv or not {'party', 'alone'} & set(sys.argv)}
    jobs = [(T, e, n, N, m) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(A.cell, jobs, 2)))
    rate = lambda m, T, n: 100 * st.mean(won[T, e, n, N, m] for e in F[m])
    print(f'{"wins in 100":24s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for base in dict.fromkeys(n.split('|')[0] for n in names):
        ns = [n for n in names if n.split('|')[0] == base]
        print(f'{base[:23]:24s}' + ''.join(f'{max(rate(m, T, n) for n in ns):8.1f}' for m in F for T in tiers), flush=True)
