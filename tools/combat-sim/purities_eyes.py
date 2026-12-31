"""Twenty Five Purities as four eyes, each inside the last, against the branches it has today, for the same XP. Same fights as howl_moon.py.
python3 tools/combat-sim/purities_eyes.py [N] [t=12345] [plans] [only=text] [lever=value]   (need=3: three purities to open a pupil)
Not played: what you give up, the capstone, most statuses, movement, Refuse outside a clash, Through the Typhoon, Unclouded, Mind Like a Closed Gate, Purity of Blood."""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds, purities as pu
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
KEY = {'Vessel', 'Cuts', 'Refuse', 'Font'}
EYES = {1: 'Skin Nothing See Harder Unclouded Shared Still Away', 2: 'Typhoon Kettle Strike Rebuke Gate Nights', 3: 'NotMark Weakness Loathe PBlood Knew3', 4: 'Vessel Cuts Refuse Font', 5: 'CAP'}
N_ = {n: (t, '') for t, r in EYES.items() for n in r.split()}
O_ = dict(Skin=(1,''), Nothing=(1,''), Typhoon=(2,'Skin Nothing'), Fists=(2,'Skin'), Blood=(2,'Nothing'), Kettle=(2,'Skin'), NotMark=(3,'Typhoon Blood'), Starve=(3,'Typhoon'), PBlood=(3,'Typhoon'), Vessel=(4,'NotMark Starve PBlood'), Crack=(4,'Vessel'),
  See=(1,''), Harder=(1,''), Strike=(2,'See'), Remember=(2,'Strike'), Weakness=(3,'Strike Harder'), Flaws=(3,'See'), Loathe=(3,'Harder+Unclouded'), Cuts=(4,'Weakness Flaws Loathe'), Perfect=(4,'Cuts'),
  Unclouded=(1,''), Shared=(1,''), Gate=(2,'Unclouded'), Rebuke=(2,'Unclouded'), Look=(3,'Rebuke'), Mirror=(3,'Shared'), Refuse=(4,'Look Mirror'),
  Still=(1,''), Away=(1,''), Nights=(2,'Still'), Deeper=(2,'Still'), Between=(3,'Nights Deeper'), Monk=(3,'Nights'), Knew3=(3,'Away'), Font=(4,'Between Monk Knew3'), Ovis=(4,'Font'), CAP=(5,''))
def buy(order, G):
    def ok(n, g):
        if n == 'CAP': return len(g & KEY) >= 3
        if G is N_: return G[n][0] == 1 or sum(G[x][0] == G[n][0] - 1 for x in g) >= int(OPT.get('need', 2))
        return not G[n][1] or any(set(x.split('+')) <= g for x in G[n][1].split())
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
FOLD = dict(Skin=[(5, 'Fists')], Nothing=[(2, 'Blood')], See=[(5, 'Flaws')], Strike=[(2, 'Remember')], Rebuke=[(3, 'Look')], Shared=[(3, 'Mirror')], Nights=[(3, 'Monk')], Still=[(2, 'Deeper')], Vessel=[(5, 'Crack')], Cuts=[(5, 'Perfect')], Font=[(5, 'Ovis')])
def make(got, T, new):
    got = list(got)
    if new: got += [m for n in list(got) for t, m in FOLD.get(n, ()) if T >= int(OPT.get(m, t))]
    m = dict(armor=1, eye=dict(dmg=2, floor=int(sum(n in KEY for n in got) >= (1 if new else 2))))
    if new and OPT.get('floor') == '0': m['eye']['floor'] = 0
    for n in sorted(got, key=lambda n: ('Skin Fists Rebuke Strike Look Nights Monk Vessel'.split() + [n]).index(n)):
        for k, v in pu.NEW.get(n, lambda T: {})(T).items(): (m['eye'] if k.startswith('eye.') else m)[k.removeprefix('eye.')] = v
    return m
NEW = {'flesh first': 'Skin Nothing Kettle Typhoon NotMark Weakness See Vessel Cuts Font CAP Shared PBlood',
 'sight first': 'See Shared Strike Kettle Weakness NotMark Cuts Vessel Font CAP Loathe Skin Nothing',
 'mind first': 'Shared Unclouded Rebuke Gate Weakness PBlood See Vessel Refuse Cuts CAP Skin Nights',
 'water first': 'Still Away Nights Kettle Knew3 NotMark Font Vessel Cuts CAP Shared Skin See',
 'a mix': 'Shared Skin Nights Kettle NotMark Weakness Vessel Font Cuts CAP See Nothing Knew3'}
OLD = {'today, flesh': 'Skin Nothing Fists Kettle Blood NotMark Vessel Crack See Weakness Harder Cuts Shared Strike',
 'today, sight': 'See Harder Strike Weakness Shared Skin Kettle Cuts Fists Nothing Blood NotMark Vessel Perfect',
 'today, mind': 'Unclouded Shared Rebuke Harder Weakness Mirror Skin Kettle Refuse Look Cuts See Nothing Blood NotMark',
 'today, water': 'Still Away Nights Harder Weakness Knew3 Shared Font Ovis Skin Kettle Cuts See',
 'today, a mix': 'Shared Skin Kettle Harder Weakness Nothing Blood NotMark Vessel Cuts See Fists Strike'}
PL = {}
for G, D in ((N_, NEW), (O_, OLD)):
    for n, o in D.items(): PL[n] = (buy(o.split(), G), G is N_)
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(pl[T][0], T, new); b.HOME[n] = 'Twenty Five Purities Path'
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
