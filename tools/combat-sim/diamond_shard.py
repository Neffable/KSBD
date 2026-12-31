"""Diamond Soul as one shard of touching facets, against the branches it has today, for the same XP. Same fights as howl_moon.py.
python3 tools/combat-sim/diamond_shard.py [N] [t=12345] [plans] [lever=value]   (sat = the Tier Unbreakable starts to hurt whoever hit you)
Not played: distance, pushes, statuses on heroes (Clear Stone, Steady Hand, Cut From One Stone, Weight of the World), Shatter the Blade, the capstone."""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
KEY = {'UN', 'OS', 'NG'}
R = [('FA CS PS TS TW', 1), ('HD TT SH WW GG SD', 2), ('AD CU LE SB LT', 3), ('UN OS NG', 4)]
TOUCH = 'FA-HD FA-TT CS-TT CS-SH PS-SH PS-WW TS-WW TS-GG TW-GG TW-SD HD-AD TT-AD TT-CU SH-CU SH-LE WW-LE WW-SB GG-SB GG-LT SD-LT AD-UN CU-UN CU-OS LE-OS SB-OS SB-NG LT-NG'.split()
TOUCH += [f'{x}-{y}' for r, _ in R for x, y in zip(r.split(), r.split()[1:])]
N_ = {n: (t, set()) for r, t in R for n in r.split()}
for x in TOUCH: a, c = x.split('-'); N_[a][1].add(c); N_[c][1].add(a)
N_['CAP'] = (5, set())
O_ = dict(FA=(1,''), CS=(1,''), HD=(2,'FA'), GW=(2,'FA CS'), AD=(3,'HD'), UN=(4,'AD'), SA=(4,'UN'), TS=(1,''), TW=(1,''), GG=(2,'TS'), SD=(2,'TW'), LT=(3,'GG SD'), SB=(3,'GG'), NG=(4,'LT'), BK=(4,'NG'),
  FC=(1,''), PS=(1,''), TT=(2,'FC'), SH=(2,'FC PS'), LE=(3,'SH'), LV=(3,'LE'), CU=(3,'LE'), OS=(4,'LV CU'), TO=(4,'OS'), CAP=(5,''))
def buy(order, G):
    def ok(n, g):
        if n == 'CAP': return len(g & KEY) >= 2
        if G is N_: return G[n][0] == 1 or bool(G[n][1] & g)
        return not G[n][1] or bool(set(G[n][1].split()) & g)
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T, new):
    h = lambda n: n in got; two = h('TO') or new and h('OS') and T >= 5
    g = dict(throw=2 if h('TS') else 99, turn=2 if h('TW') else None, twice=h('TS'), far=h('LT'), guard=h('GG'), more=h('GG') + h('AD'), back=h('BK') or new and h('NG') and T >= 5, through=h('SA') or new and h('UN') and T >= int(OPT.get('sat', 5)),
             calm=h('TT') if new else h('FC'), boon='once' if h('PS') else None, lend=2 if h('LE') else None, two=two, spare=two, whole=h('OS'), all=h('OS'))
    if h('LE'): g['layer'] = g['give'] = (T + 1) // 2 / T
    if not h('AD') or not new: pass
    return dict(gem=g, hp_t=int(h('HD') if new else h('GW')), cancel=int(h('UN')), armor=0, facets=h('FA'))
NEW = {'left: body': 'FA CS HD AD TS GG UN TT CU OS CAP SH LE',
 'middle: vessel': 'PS SH TS LE GG CU OS UN CAP FA AD HD',
 'right: thrown': 'TS TW GG SD LT NG FA HD AD UN CAP LE PS',
 'body and thrown': 'TS FA GG HD AD LE UN WW OS CAP TW PS'}
OLD = {'today, body': 'FA CS GW HD AD UN SA TS GG LT NG CAP PS',
 'today, vessel': 'PS FC SH TS LE GG CU OS TO FA GW HD AD UN CAP',
 'today, thrown': 'TS TW GG SD LT NG FA GW HD AD UN CAP',
 'today, a mix': 'TS FA GG GW HD AD UN PS SH LE CU OS CAP'}
PL = {}
for G, D in ((N_, NEW), (O_, OLD)):
    for n, o in D.items(): PL[n] = (buy(o.split(), G), G is N_)
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Diamond Soul'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:18s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = [n for n in ['Bare engine', 'Sword Law', *PL] if OPT.get('only', '') in n]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":19s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:18]:19s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
