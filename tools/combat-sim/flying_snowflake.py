"""Flying Snow as a snowflake, against the branches it had until 31 December 2026, for the same XP.

python3 tools/combat-sim/flying_snowflake.py N [t=12345] [only=Flight,mix]
python3 tools/combat-sim/flying_snowflake.py plans        what each fighter buys
python3 tools/combat-sim/flying_snowflake.py N try:FP,DE,HG   adds a fighter who buys in that order

The Form opens the six inner abilities (INNER). After that an ability opens what it's joined to (LINKS), both ways.
Not played: pushes, hiding, areas, real height, Wind's Ear, Leap the Field, Lead Them a Dance, Flight, what Storm Rider
adds, Avalanche's stun and the capstone.
"""
import statistics as st
import sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
NT = dict(OL=1, LS=1, MB=1, FP=1, HB=1, DE=1, DA=2, HS=2, HG=2, FT=2, WB=2, WE=2, NS=3, LD=3, TC=3, LF=3, IG=3, SS=3, YC=4, FL=4, AV=4, LA=4, LW=4, SR=4, BG=5)
LINKS = 'FP-HG HG-LF LF-FL OL-DA DA-TC TC-YC HB-WB WB-SS SS-LA DE-FT FT-IG IG-AV MB-HS HS-LD LD-LW LS-WE WE-NS NS-SR HG-DA HG-WB FT-HS FT-WE DA-HS WB-WE'.split()
TOUCH = {n: set() for n in NT}
for l in LINKS: a, c = l.split('-'); TOUCH[a].add(c); TOUCH[c].add(a)
INNER = {'FP','OL','HB','LS','MB','DE'}; GREAT = {'YC','FL','AV','LA','LW','SR'}
def ok(n, got):
    if n == 'BG': return len(got & GREAT) >= 2
    return n in INNER or bool(got & TOUCH[n])
OT = dict(OL=(1,''), LS=(1,''), MB=(1,''), DA=(2,'OL LS'), HS=(2,'OL MB'), NS=(3,'DA HS'), LD=(3,'MB'), TC=(3,'HS MB'), YC=(4,'NS LD TC'),
    FP=(1,''), WE=(1,''), HG=(2,'FP WE'), RG=(2,'FP'), LF=(3,'HG RG'), AF=(3,'HG'), TF=(3,'LF'), FL=(4,'LF'), SR=(4,'FL'),
    DE=(1,''), HB=(1,''), HA=(2,'DE'), FT=(2,'DE HB'), WB=(2,'HB'), IG=(3,'HA FT'), SS=(3,'FT'), LA=(3,'FT WB'), AV=(4,'IG SS LA'), BU=(4,'AV'), BG=(5,''))
def ook(n, got):
    if n == 'BG': return len(got & GREAT) >= 2
    return not OT[n][1] or bool(got & set(OT[n][1].split()))
def buy(order, new):
    tier = (lambda n: NT[n]) if new else (lambda n: OT[n][0]); o = ok if new else ook
    cost = lambda n: tier(n) + 2 + 2 * (n in GREAT)
    got, spent, out = [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and tier(n) <= T and o(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def make(got, T, new):
    h = lambda n, t=0: n in got and T >= t
    sn = dict(per=1 + (T >= 3 or h('FP') or h('MB')), cap=3, at=3, dmg=2, big=3, light=1 + h('OL'), open=1, hard=h('HS'), idle='gather', pen=2 * h('FT'), keep=h('SS'), again=(99 if new else 1) * h('LA'), mirth=h('LW'),
              burst=h('AV'), start=min(3, h('LS') + h('HB') + h('FP')), tired=int(h('TC')))
    if h('MB'): sn['mockp'] = True
    if h('DE'): sn['leap'] = 2
    if h('DE', 2) if new else h('HA'): sn['hail'] = 2
    if h('WB'): sn['weightless'] = 1
    if h('YC'): sn['nosell'] = 2
    if h('HG', 3) if new else h('AF'): sn['above'] = (T + 1) // 2
    m = {'def': 0, 'snow': sn}
    if h('DA'): m['ward'] = -2
    if h('HG'): m['high1'] = True
    return m
NEW = {'Flight': 'FP HB HG LF DE FT FL WB IG AV BG SS LA',
 "You Can't Hit": 'OL HB DA HG DE FT TC YC WB SS LA BG LF FL',
 'Light Again': 'HB DE WB FT HG SS LA OL IG AV BG DA TC YC',
 'Avalanche': 'DE HB FT HG IG AV WB SS LA BG OL DA TC YC',
 'Laughing': 'MB DE HS DA HG LD FT LW OL IG AV BG TC YC WB',
 'Storm Rider': 'LS HB WE WB HG NS FT SR DE IG AV BG SS LA',
 'mix': 'FP DE HG FT HB WB SS LA OL DA IG AV BG TC YC',
  'fastest capstone': 'FP DE HG FT WB LF IG SS AV FL LA BG HB'}
OLD = {'now, Leaf': 'MB OL HS TC DA YC LS LD DE FT SS AV BG LA HB',
 'now, Wind': 'FP HB HG AF LF FL TF DE FT LA AV BG SS WB',
 'now, Avalanche': 'HB DE FT LA AV SS HA MB HS TC YC BG BU OL DA',
 'now, best mix': 'FP DE HG FT OL LA HB AV DA HS TC YC BG AF MB'}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for a in sys.argv[1:]:  # try:FP,DE,...  adds an order to the new tree
    if a.startswith('try:'): PL[a[4:]] = (buy(a[4:].split(','), True), True)
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Flying Snow'
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items():
            for T in XP: print(f'{n:17s}', T, 'left', pl[T][1], *pl[T][0])
        sys.exit()
    ONLY = next((a[5:].split(',') for a in sys.argv if a.startswith('only=')), [])
    names = ['Bare engine', 'Sword Law', *(n for n in PL if not ONLY or any(x in n for x in ONLY))]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":18s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:17]:18s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
