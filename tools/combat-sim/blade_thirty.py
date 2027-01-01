"""Murderous Blade with 31 abilities, against the 18 it had, for the same XP, in blade_heart.py's fights.

python3 tools/combat-sim/blade_thirty.py N [t=12345] [plans] [@word] [key=value]    python3 ... cheapest

Settings to try: gulp=3 (the most drinks Thirsting Steel takes), twice=2 (it deals double), max=5 (how hungry Past Hungry gets), two=2 (the drinks it takes past 3)
Not played: It Moves by Itself, Blood Answers Blood, It Won't Let Go, It Pulls You On, Follow the Trail, Fresh Kill.
"""
import heapq, random, statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds, blade_heart as h
XP, FORM, KEY = h.XP, 3, h.KEY
OPT = {k: int(v) for k, v in (a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')}
O_ = h.N_
N_ = dict(FK=(1,''), BP=(1,''), SB=(1,''), WL=(1,''), PU=(1,''), TA=(1,'FK BP'), RM=(1,'BP SB'), SC=(1,'SB WL'), TR=(1,'WL PU'),
  CB=(2,'BP'), BB=(2,'BP'), FR=(2,'TA RM'), BR=(2,'RM SC'), FZ=(2,'SC'), NE=(2,'SC TR'), SI=(2,'FR BR'), DY=(2,'BR'), SD=(2,'BR FZ'), WC=(2,'FZ NE'),
  FB=(3,'SI DY'), IN=(3,'DY SD'), PH=(3,'SD'), LL=(3,'SD WC'), MV=(3,'WC'), DC=(3,'FB IN'), FN=(3,'IN PH LL'), HH=(3,'LL MV'), DP=(3,'RM'),
  TS=(4,'DC FN'), NS=(4,'FN HH'), FF=(4,'TS NS'), CAP=(5,''))
cost = lambda G, n: G[n][0] + 2 + 2 * (n in KEY)
ok = lambda G, n, g: len(g & KEY) >= 2 if n == 'CAP' else not G[n][1] or bool(g & set(G[n][1].split()))
def buy(order, G):
    order, got, spent, out = order.split(), [], FORM, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(G, n, set(got))), None)
            if n is None or spent + cost(G, n) > XP[T]: break
            got.append(n); spent += cost(G, n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T):
    D = T + 1; g, m = dict(tick=1, start=0, drink=D, floor=0, leash=0, meal=1, per=2, price=1, new=1), {}
    for k, v in dict(BP=dict(bp=1), CB=dict(cheap=1), FR=dict(food=1), FB=dict(feed=1), IN=dict(thirst_foe=1), TS=dict(gulp=OPT.get('gulp', 3)), SB=dict(start=2), BR=dict(bargain=1),
      FZ=dict(per=3), PH=dict(most=OPT.get('max', 5)), NE=dict(floor=1), LL=dict(leash=2), NS=dict(sated='free', keep_h=1), TA=dict(taste=D), RM=dict(vig=D), SI=dict(sip=D), DY=dict(meal=2), SD=dict(soul=1),
      WC=dict(bleed=1), DC=dict(deep=D, deep_cost=2), HH=dict(hells=1), DP=dict(hoard=1), FF=dict(soul=99), CAP=dict(feast=True)).items():
        if k in got: g.update(v)
    if 'SC' in got: m['bloodied_hit'] = 1
    if 'FN' in got: m['feed_now'] = True
    return dict(m, hunger=g)
price, hunger, foe = b.blood_price, b.hunger, b.from_a_foe
def blood_price(a, t, g, need, armor_t, m):
    if not g.get('new'): return price(a, t, g, need, armor_t, m)
    if getattr(a, 'bet', 0) and not getattr(a, 'owed', 0): a.used.add('gulp')  # the last one hit, and was paid for
    a.thirst = a.owed = a.bet = 0
    n = price(a, t, g, need, armor_t, m) if g.get('bp') else 0
    if t.mob is not None: return n
    blow = 1.17 * (a.F + n) + a.Edge + a.hungry * g['per'] - max(0, armor_t - m.get('pen', 0))
    if g.get('gulp') and 'gulp' not in a.used and t.HP > blow and b.ROUND[0] >= b.HALO_ROUND:  # a once-a-fight Tier IV active needs Halo 6
        most = min(g['gulp'], int((a.HP - .35 * a.maxHP) // g['drink'])); need = -int(-(t.HP - blow) // (g['drink'] * OPT.get('twice', 2)))
        k = need if 0 < need <= most else most if t.turns > 1 and most == g['gulp'] else 0
        if k > 0:
            a.bet = a.owed = k * g['drink']; a.thirst = a.owed * OPT.get('twice', 2)
    return n
def from_a_foe(a, foes, g):
    hp, d = a.HP, a.drops; out = foe(a, foes, g)
    if out and g.get('new') and not getattr(a, 'feast', False) and a.drops == d: a.HP = hp
    return out
def hungry(a, allies, foes=()):
    g = (getattr(a, 'm', None) or {}).get('hunger')
    if not g or not g.get('new') or not a.alive(): return hunger(a, allies, foes)
    feast = getattr(a, 'feast', False); fed = a.drops > getattr(a, 'drops_ate', 0); a.drops_ate = a.drops; quiet, a.quiet, a.fed = getattr(a, 'quiet', False), False, False
    if fed and not feast: a.hungry = min(a.hungry, g['floor']); return
    if not feast:
        if a.hungry < 3: a.hungry += 1
        elif g.get('most', 3) > 3 and a.HP > .5 * a.maxHP: a.hungry = min(g['most'], a.hungry + 1)
    if a.hungry < 3 or quiet: return
    if feast and from_a_foe(a, foes, g): return
    if g.get('thirst_foe') and 'thirst1' not in a.used and from_a_foe(a, foes, g): a.used.add('thirst1'); return
    if getattr(a, 'sober', False): a.sober = False; return
    near = [q for q in allies if q.alive() and q is not a and random.random() < .6]; best = max(near, key=lambda q: q.HP / q.maxHP, default=None)
    who = best if best and (g.get('food') and best.HP > .5 * best.maxHP or a.HP <= a.maxHP // 2 and best.HP / best.maxHP > a.HP / a.maxHP) else a
    for _ in range(OPT.get('two', 1) if a.hungry > 3 else 1): b.bitten(a, who, g); who is not a and g.get('food') and b.drinks_in(a, g['drink'], g)
b.blood_price, b.hunger, b.from_a_foe = blood_price, hungry, from_a_foe
NEW = {'drink first': 'BP TA RM BR SD DY IN DC TS FF CAP SB FN NS DP FR SI',
 'drink, souls': 'SB RM SC BR SD DY IN FB DC TS FF CAP BP TA FN NS DP FZ',
 'drink, steady': 'SB RM BP TA SC BR SD DY IN DC TS FF CAP FB FN NS DP FZ',
 'pay first': 'BP RM CB FR TA SI FB DC TS FF CAP SB BR SD IN FN NS',
 'starve first': 'SB SC RM FZ SD LL FN NS FF CAP BR BP TA TS HH PH',
 'starve, never full': 'SB SC RM FZ NE SD IN FN NS FF CAP BP TA TS HH DC',
 'starve, deep': 'SB RM SC FZ SD PH FN NS FF CAP BP TA TS NE HH',
 'starve, patient': 'SB SC RM FZ SD LL FN NS TS CAP BR BP TA FF HH DY',
 'starve, drink': 'SB RM SC FZ SD DY IN FN DC TS NS FF CAP BP TA LL',
 'fear first': 'SB SC RM FZ WC SD LL HH NS FF CAP FN BP TA PH DY'}
PL = {n: (buy(o, O_), 0) for n, o in h.NEW.items()} | {'new, ' + n: (buy(o, N_), 1) for n, o in NEW.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T) if new else h.make(set(pl[T][0]), T, True); b.HOME[n] = 'Murderous Blade'
if __name__ == '__main__':
    if 'cheapest' in sys.argv:
        for G in (O_, N_):
            heap, seen = [(FORM, ())], set()
            while heap:
                c, g = heapq.heappop(heap)
                if g in seen: continue
                seen.add(g)
                if 'CAP' in g: print(c, *g, '| whole tree', FORM + sum(cost(G, n) for n in G), '| nodes', len(G) - 1); break
                for n in G:
                    if n not in g and ok(G, n, set(g)): heapq.heappush(heap, (c + cost(G, n), tuple(sorted(g + (n,)))))
        sys.exit()
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:20s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    only = next((a[1:] for a in sys.argv if a[0] == '@'), ''); names = ['Bare engine', 'Sword Law'] * (not only) + [n for n in PL if only in n]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":22s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:21]:22s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
