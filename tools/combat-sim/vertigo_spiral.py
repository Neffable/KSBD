"""Vertigo Bullet as three grooves that spiral out from the gun, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/vertigo_spiral.py N [t=12345] [plans] [only=fist,spin]   levers: a node's letters and the Tier its folded part starts at, as in say=2 or still=5
In the new tree each ability opens the next on its groove, and the one it ricochets to. The keystone bonuses removed
on 30 December (spend, back, first) are off for both trees, and Point of Contact stops interrupts for both.

Not played: pushes, bands, cover, Round the Corner's curve, Faster Than the Fist, the capstone.
"""
import os, statistics as st, sys, types
from multiprocessing import Pool
SIM = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, SIM)
src = open(SIM + '/builds.py').read()
A = "not (vt and vt.get('nobody') and getattr(t, 'vert', 0) >= 3) and clash(a, t, m)"
assert src.count(A) == 1; src = src.replace(A, "not (vt and vt.get('contact')) and " + A)
b = types.ModuleType('builds'); b.__file__ = SIM + '/builds.py'; sys.modules['builds'] = b; exec(compile(src, b.__file__, 'exec'), b.__dict__)
import pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
G = [['PW','PB','FF','JH','BB','PC'], ['TR','SP','SU','SS','WD','RS'], ['RC','CS','BM','PE','FL','WB']]
TI = [1, 1, 2, 2, 3, 4]; NT = {n: TI[k] for g in G for k, n in enumerate(g)} | {'CAP': 5}; KEY = {'PC', 'RS', 'WB'}
NEED = {n: ({g[k - 1]} if k else set()) for g in G for k, n in enumerate(g)}
for j in range(3):
    for k in (0, 1): NEED[G[(j + 1) % 3][k + 3]].add(G[j][k])  # the ricochets
def ok(n, got): return bool(got & KEY) if n == 'CAP' else not NEED[n] or bool(NEED[n] & got)
OT = dict(PW=(1,''), PB=(1,''), JH=(1,''), MR=(2,'PB'), EB=(2,'PW'), FF=(2,'PW JH'), BB=(3,'MR EB'), RB=(3,'JH+MR'), PC=(4,'BB RB'), S2=(4,'BB'),
    SP=(1,''), TR=(1,''), OW=(1,''), WG=(2,'SP OW'), SU=(2,'OW'), SS=(2,'TR SP'), LF=(2,'TR'), WD=(3,'SS LF'), WO=(3,'SU SS'), IC=(3,'SS'), RS=(4,'WD WO IC'), NL=(4,'RS'),
    CS=(1,''), RC=(1,''), OA=(1,''), SF=(2,'CS'), PE=(2,'RC CS'), BM=(2,'RC OA'), T1=(3,'RC'), FL=(3,'RC PE BM'), SA=(3,'SF+RC'), WB=(4,'T1 FL SA'), IK=(4,'WB'), CAP=(5,''))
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
    h = lambda n, t=0: n in got and T >= t
    L = lambda n, d: int(OPT.get(n, d))  # the Tier a folded part switches on at
    f = (lambda a, t, o: h(a, t)) if new else (lambda a, t, o: h(o))
    v, m = {}, {}
    if h('PW'): m['whip'] = 1
    v['elbow'] = f('PW', L('curse', 2), 'EB'); v['press'] = int(f('PW', L('whip', 2), 'EB'))
    if h('PB'): m['dmg'] = 1
    if f('PB', L('pen', 2), 'MR'): m['pen'] = 1
    v['steal'] = h('JH'); v['reload'] = f('JH', L('reload', 2), 'RB')
    v['double'] = h('BB') + f('BB', L('dbl', 4), 'S2')
    if h('PC'): v['contact'] = True
    if h('TR'): v['press'] = 1
    v['foot'] = f('TR', 2, 'LF')
    if f('SP', L('def', 1), 'OW'): m['def'] = 1
    v['sick'] = h('SS'); v['catch'] = f('SS', 3, 'IC')
    v['slide'] = h('SU'); v['wrong'] = f('SU', 3, 'WO')
    v['down'] = h('WD') and 'press'
    v['room'] = h('RS'); v['nobody'] = f('RS', 4, 'NL'); v['first'] = False
    if h('CS'): m['first_boon'] = 1
    if f('CS', L('say', 9), 'SF'): v['say'] = 1
    v['past'] = h('PE'); v['still'] = f('PE', L('still', 3), 'SA')
    if h('BM', L('meet', 2)): v['meet'] = 'any'
    if f('WB', 4, 'T1'): m['through'] = 1; v['bounce'] = not new or 'nobounce' not in OPT
    v['fire'] = h('FL')
    if f('WB', L('keep', 9), 'IK'): m['keep'] = 1
    return dict(m, vert={k: x for k, x in v.items() if x or k == 'first'})
NEW = {'fist first': 'PW PB FF JH BB PC TR SP SS WD SU RS CAP RC CS PE FL',
 'spin first': 'TR SP SU SS WD RS PW PB JH BB FF PC CAP RC CS PE',
 'will first': 'RC CS BM PE FL WB PW PB JH BB TR SP SS FF PC CAP',
 'ricochet, call-barrels': 'RC CS JH BM BB PC PW PB TR SP SS WD CAP PE FL RS',
 'ricochet, step-shot': 'TR SP PE SU FL WB SS WD RS CAP RC CS JH BB PW PB',
 'ricochet, burn-down': 'PW PB SS JH WD RS FF BB PC CAP RC CS TR SP',
 'a bit of each': 'PW TR SS PE PB RC JH WD BB SP CS FL RS PC CAP'}
OLD = {'now, fist': 'PB PW MR EB JH BB RB FF PC S2 RC CS T1 PE FL WB CAP',
 'now, spin': 'TR OW SS LF SU WD WO RS NL SP PB PW MR EB BB PC CAP JH',
 'now, will': 'CS RC SF PE BM T1 FL SA WB IK PB PW MR EB BB PC CAP',
 'now, best mix': 'PB CS RC MR SF JH T1 RB PE PW EB BB PC S2 BM FL WB SA IK CAP',
 'now, mix two': 'CS RC SF PE T1 PB MR JH RB PW EB BB PC S2 BM FL WB SA IK CAP'}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Vertigo Bullet'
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
