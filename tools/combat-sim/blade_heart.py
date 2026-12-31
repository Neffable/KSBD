"""Murderous Blade as a heart with the weapon through it, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/blade_heart.py N [t=12345] [plans]   levers: cheap=3 (the Tier Blood Price gets cheaper), nolong=1 (Taste, no second drink), nohoard=1 (Red Mouth, no vigor), nomeal=1 (Soul Draw heals once a fight and no more)

Not played: following a trail or walking past Withdraw, never being Dazed or Pacified, Wicked Reputation against lower Tiers, feeding it at rests.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')  # levers
KEY = {'FF', 'NS', 'TS'}
N_ = dict(BP=(1,''), SB=(1,''), TA=(1,'BP'), RM=(1,'BP SB'), SC=(1,'SB'), BR=(2,'TA RM'), FR=(2,'RM SC'), WR=(2,'SC'), SI=(2,'BR FR'), SD=(2,'FR WR'),
  FB=(3,'SI SD'), LL=(3,'SD'), DC=(3,'FB'), FN=(3,'FB LL'), HH=(3,'LL'), TS=(4,'DC FN'), NS=(4,'FN HH'), FF=(4,'TS NS'), CAP=(5,''))
O_ = dict(TA=(1,''), RM=(1,''), SD=(2,'TA'), LD=(2,'TA'), DF=(2,'TA'), SI=(2,'TA'), DC=(3,'SD'), SH=(3,'SD'), FF=(4,'DC SH'), EM=(4,'FF'),
  SC=(1,''), BH=(1,''), FR=(2,'SC'), SB=(2,'SC BH'), CH=(2,'SC BH'), FN=(3,'FR SB'), LL=(3,'SB'), RH=(3,'FR SB'), NS=(4,'FN LL RH'), AH=(4,'NS'),
  BP=(1,''), BR=(1,''), WR=(2,'BP BR'), CB=(2,'BP'), BB=(2,'BR'), FB=(3,'WR BB'), NW=(3,'WR'), HH=(3,'WR'), TS=(4,'FB NW HH'), CAP=(5,''))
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
    h = lambda n, t=0: n in got and T >= t; D = T + 1
    g, m = dict(tick=1, start=0, drink=D, floor=0, leash=0, meal=1, per=2), {}
    if h('BP'): g['price'] = 1
    if h('BP', int(OPT.get('cheap', 2))) if new else h('CB'): g['cheap'] = 1
    if h('BR'): g['bargain'] = 1
    if h('BB'): g['borrowed'] = 1
    if h('TA'): g['taste'] = D
    if h('TA', 9 if 'nolong' in OPT else 3) if new else h('LD'): g['long'] = 1
    if h('RM'): g['vig'] = D
    if h('RM', 9 if 'nohoard' in OPT else 3) if new else h('SH'): g['hoard'] = 1
    if h('SC'): m['bloodied_hit'] = 1
    if h('SD'): g['soul'] = 1
    if (h('SD') and 'nomeal' not in OPT) if new else h('DF'): g['meal'] = 2
    if h('SI'): g['sip'] = D
    if h('SB'): g['start'] = 2
    if h('FR'): g['per'] = 3
    if h('WR', 3) if new else h('NW'): g['whisper'] = 1
    if h('FB'): g['feed'] = 1
    if h('LL'): g['leash'] = 2
    if h('DC'): g.update(deep=D, deep_cost=2)
    if h('FN'): m['feed_now'] = True
    if h('HH'): g['hells'] = 1
    if h('HH') if new else h('CH'): g['bleed'] = 1
    if h('FF'): g['soul'] = 99
    if not new and h('EM'): g['ally'] = .5
    if h('NS'): g['sated'] = 'free'
    if h('NS', 5) if new else h('AH'): g['whole'] = 1
    if h('TS'): g.update(thirst_foe=1)
    if h('CAP'): g['feast'] = True
    return dict(m, hunger=g)
NEW = {'drink: heal': 'BP TA FR SI FB DC RM SB SD TS FF CAP FN NS',
 'drink: soul': 'SB RM FR SD FB DC BP TA TS FF CAP FN NS LL',
 'starve: hit hard': 'SB SC FR SD LL FN NS RM FF CAP BP TA HH FB DC',
 'starve, both': 'SB RM FR SI FB FN NS BP TA SD FF CAP DC LL',
 'name: fear': 'SB SC WR SD LL HH NS FR RM FN FF CAP BP TA'}
OLD = {'today, Drain': 'TA RM SD DF DC SH FF SI EM SC FR SB FN NS CAP LD BP',
 'today, Hunger': 'SC TA SB FR FN LL NS CH AH RM SD DC FF CAP DF',
 'today, Bargain': 'BP BR CB WR FB HH TS TA SD DC FF CAP RM DF',
 'today, best mix': 'TA SC SD FR DC SB FF FN RM NS CAP DF'}
PL = {n: (buy(o.split(), G), G is N_) for G, D in ((N_, NEW), (O_, OLD)) for n, o in D.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Murderous Blade'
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
