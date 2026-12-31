"""Rider of the Endless Path as a figure of eight, against its old branches for the same XP.
python3 endless.py N [t=12345] [plans] [party|alone] [only=a,b]
Not played: distances, walls, Prone, Ride Them Under, Run Them Down's push, Up the Wall's roads, Roll with the Wreck's whistle, the capstone.
"""
import sys
import builds as b, head_of_john as hj, statistics as st
from multiprocessing import Pool
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
# new: (Tier, side, stop). a, b = the rider's loop; c, d = the mount's
N_ = dict(CB=(1,'a'), FT=(2,'a'), NB=(2,'a'), LP=(3,'a'), HO=(3,'a'), RT=(1,'b'), SL=(2,'b'), SN=(2,'b'), WA=(3,'b'), TF=(3,'b'),
  BY=(1,'c'), PU=(2,'c'), RW=(2,'c'), TE=(3,'c'), NF=(3,'c'), AR=(1,'d'), UW=(2,'d'), RA=(2,'d'), RU=(3,'d'), OR=(3,'d'),
  RD=(4,'ab'), OE=(4,'ab'), NK=(4,'cd'), NH=(4,'cd'), CAP=(5,''))
G4 = {'RD', 'OE', 'NK', 'NH'}
O_ = dict(CB=(1,''), RT=(1,''), KD=(1,''), RA=(2,'CB RT'), FT=(2,'CB'), NB=(2,'CB KD'), RU=(3,'RA'), IE=(3,'RA'), WA=(3,'FT NB'), LP=(3,'FT'), HO=(3,'FT NB'), RD=(4,'RU WA LP'),
  BY=(1,''), FO=(1,''), WH=(1,''), PU=(2,'FO'), SP=(2,'BY'), RW=(2,'BY WH'), NF=(3,'PU RW'), TE=(3,'BY'), NK=(4,'NF TE'), CM=(4,'NK'),
  RO=(1,''), AR=(1,''), NT=(1,''), UW=(2,'AR'), SL=(2,'RO'), SN=(2,'RO'), TF=(3,'UW SL'), SW=(3,'SL SN'), OR=(3,'AR'), OE=(4,'TF SW OR'), NH=(4,'OE'), CAP=(5,''))
OG = {'RD', 'NK', 'OE'}
def opens(n, got, new):
    if not new: return len(got & OG) >= 2 if n == 'CAP' else not O_[n][1] or bool(got & set(O_[n][1].split()))
    if n == 'CAP': return bool(got & {'RD', 'OE'}) and bool(got & {'NK', 'NH'})
    t, side = N_[n]
    return t == 1 or any(N_[g][0] == t - 1 and N_[g][1] in side for g in got)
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
def make(got, T, new, nat):
    h = lambda n, t=0: n in got and T >= t
    f = lambda a, t, o: h(a, t) if new else h(o)
    r = dict(nature=nat, cap=3, bite='miss')
    if h('CB'): r['hit'] = 'per'
    if h('FT'): r['tilt'] = True
    if h('NB'): r['brakes'] = True
    if h('LP'): r['lance'] = 'per'
    if h('WA'): r['wheel'] = 1
    if h('RA'): r['ram'] = 'new'
    if h('HO'): r['hooves'] = 1
    if h('SL'): r.update(slip=True, stream=1)
    if h('SN'): r['snatch'] = True
    if h('BY'): r['guard'] = True
    if f('BY', 2, 'SP'): r['pulse'] = 1
    if f('PU', 2, 'FO'): r['hp'] = T
    if h('PU'): r['patch'] = 2 * T
    if h('RW'): r['roll'] = True
    if h('TE'): r['temper'] = True
    if h('NF'): r['last'] = True
    if h('UW'): r['high'] = True
    if h('OR'): r['road'] = True
    if not new and h('SW'): r['swing'] = True
    if h('NK'): r['nothing'] = True
    if h('OE'): r['edge'] = True
    if h('NH'): r['horizon'] = 1
    m = dict(ride=r)
    for k, v in OPT.items():
        if k in ('cap4',) and new and h('NH'): r['cap'] = int(v)
    return m
NEW = {'rider, hard': ('CB RT FT NB HO WA BY LP RD PU TE NK CAP', 'beast'), 'rider, quick': ('RT CB SL FT WA HO TF OE BY PU TE NK CAP NB', 'shade'),
 'mount, tough': ('BY CB PU FT TE HO NK NF RW WA RD CAP AR', 'machine'), 'mount, wild': ('AR CB UW FT OR HO NH RA NB RD CAP BY PU WA', 'beast'),
 'both': ('CB BY FT PU TE HO RD NK CAP NB LP AR UW', 'beast'), 'both, wild': ('CB AR FT RA HO OR NH OE CAP RT SL NB BY WA', 'machine'), 'both, shade': ('CB BY NB PU HO TE NK RD CAP RT SL WA', 'shade')}
OLD = {'before, charge': ('CB RT FT NB HO WA LP RD BY SP TE NK CAP FO', 'beast'), 'before, bond': ('BY FO SP PU TE NF NK CB FT HO WA RD CAP', 'machine'),
 'before, road': ('RO AR SL SN UW TF OR OE NH CB FT WA RD CAP BY', 'shade'), 'before, mix': ('CB BY SP FT TE HO WA RD NK CAP NB LP', 'beast'), 'before, mix 2': ('CB RO SL FT HO WA RD OE CAP NH BY SP', 'machine')}
PL = {n: (buy(o.split(), n in NEW), n in NEW, k) for D in (NEW, OLD) for n, (o, k) in D.items()}
for n, (p, new, k) in PL.items():
    b.BUILDS[n] = lambda T, p=p, new=new, k=k: make(set(p[T][0]), T, new, k); b.HOME[n] = 'Rider of the Endless Path'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (p, *_) in PL.items(): [print(f'{n:18s}', T, 'left', p[T][1], *p[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = ['Bare engine', 'Sword Law', *PL]
    if 'only' in OPT: names = [n for n in PL if any(w in n for w in OPT['only'].split(','))]
    F = {k: v for k, v in dict(party=list(b.MIXED), alone=list(hj.ALONE)).items() if k in sys.argv or not {'party', 'alone'} & set(sys.argv)}
    with Pool() as pool:
        won = {}
        for m in F:
            jobs = [(T, e, n, N) for T in tiers for n in names for e in F[m]]
            won.update({(m, *j): w for j, w in zip(jobs, pool.map(hj.alone if m == 'alone' else hj.party, jobs, 2))})
    print(f'{"wins in 100":20s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:19]:20s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
