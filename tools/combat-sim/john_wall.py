"""Head of John as cracks in a wall, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/john_wall.py N [t=12345] [plans]   lever: nobreak=1 (Callused Scalp never breaks a weapon)

Not played: pushes, Prone, stuns, the immunities, Ring the Skull, a lost clash, Forehead Beam's reach, the capstone.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')  # levers
KEY = {'FBM', 'NB', 'FW'}
N_ = dict(HB=(1,''), IM=(1,''), TI=(1,''), RH=(1,''), KT=(1,''), SKC=(2,'HB'), ST=(2,'HB TI'), CS=(2,'TI IM'), MB=(2,'IM RH'), RS=(2,'RH KT'), BD=(2,'KT'),
  CB=(3,'SKC ST'), FL=(3,'ST CS'), BW=(3,'CS MB'), GT=(3,'MB RS'), TM=(3,'RS BD'), FBM=(4,'CB'), NB=(4,'FL BW'), FW=(4,'GT TM'), CAP=(5,''))
O_ = dict(HB=(1,''), HF=(1,''), BWL=(2,'HB'), SKC=(2,'HB'), IB=(2,'HB'), ST=(2,'HB'), CB=(3,'BWL'), SBL=(3,'IB ST'), TS=(3,'SKC'), FBM=(4,'CB SBL TS'), RO=(4,'FBM'),
  IM=(1,''), TI=(1,''), CS=(2,'TI'), SW=(2,'IM TI'), FL=(3,'TI'), BR=(3,'TI'), BW=(3,'TI'), BA=(3,'TI'), NB=(4,'FL BR BW'),
  RH=(1,''), OE=(1,''), KT=(1,''), MB=(2,'RH OE'), HM=(2,'RH'), BD=(2,'KT'), RS=(2,'OE KT'), TM=(3,'BD'), GT=(3,'BD MB'), NR=(3,'HM BD'), FW=(4,'TM GT NR'), CAP=(5,''))
def buy(order, G):
    ok = lambda n, g: len(g & KEY) >= 2 if n == 'CAP' else not G[n][1] or bool(g & set(G[n][1].split()))
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T, new):
    h = lambda n: n in got
    m, g = dict(edge=2), dict(brow=None, lone=3, lone_guard=1, lone_pen=False)
    if h('HB'): m['pen'] = 9
    if h('CB'): m['crack'] = 'T'
    if h('ST'): g['stone'] = True
    if h('TI'): g['brow'] = 2
    if h('CS'): g['scalp'] = 'hurt'
    if h('FL'): g['flat'] = True
    if (h('CS') and T >= (9 if 'nobreak' in OPT else 3)) if new else h('BR'): g['smash'] = True
    if h('BW'): g['wall'] = True
    if h('NB'): g['last'] = True
    if h('KT'): g['shout'] = 'boon'
    if h('BD'): g['teeth'] = True
    if h('TM'): g['throw'] = True
    if h('FW'): g['weeks'] = True
    return dict(m, head=g)
NEW = {'first stud: hit': 'HB TI ST SKC CB FL FBM CS NB CAP',
 'second stud: stop': 'HB TI CS ST FL CB BW NB FBM CAP',
 'second, no Headbutt': 'TI IM CS MB FL BW NB HB ST CB FBM CAP',
 'third stud: live on': 'HB KT BD RS TM GT FW TI ST CB FBM CAP FL'}
OLD = {'today, The Force': 'HB TI ST CS BWL FL CB FBM BR NB CAP',
 'today, The Skin': 'HB TI CS ST FL BR NB BWL CB FBM CAP',
 'today, Skin no HB': 'TI IM CS SW FL BR NB HB ST BWL CB FBM CAP',
 'today, The Life': 'HB KT BD ST TM GT FW TI BWL CB FBM CAP FL'}
PL = {n: (buy(o.split(), G), G is N_) for G, D in ((N_, NEW), (O_, OLD)) for n, o in D.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Head of John'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:18s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = ['Bare engine', 'Sword Law', *PL]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":19s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:18]:19s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
