"""Ki Rata as a point, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.
In the new tree two abilities side by side open the one between them.

python3 tools/combat-sim/ki_rata_point.py N [t=12345] [plans]   levers: eight=8 (Eight Points), dbl=all (Doubling on every Strike), drain=TT

Not played: Pin-Prick, The 46th Strike, Silent Voice, Two-Point Blow's reach, Wings on the Breath, Conservation of Life, getting
broken focus back, Pacified foes' interrupts and being hunted.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b
import pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
ROWS = [['CP','OP','BM','CA','MS','SF'], ['PP','TP','SM','OS','CL'], ['EP','TT','OM','FS'], ['TEN','ST','SV'], ['CAP']]
NT = {n: i + 1 for i, r in enumerate(ROWS) for n in r}
ABOVE = {n: ROWS[i][j:j + 2] for i, r in enumerate(ROWS[1:4]) for j, n in enumerate(r)}
KEY = {'TEN', 'ST', 'SV'}
def ok(n, got): return bool(got & KEY) if n == 'CAP' else NT[n] == 1 or set(ABOVE[n]) <= got
OT = dict(OP=(1,''), CP=(1,''), TP=(2,'OP'), PP=(2,'OP'), EP=(3,'TP PP'), FP=(3,'TP'), TEN=(4,'EP FP'), PC=(4,'TEN'), DB=(4,'TEN'),
    SF=(1,''), MS=(1,''), HC=(1,''), CL=(2,'SF'), OS=(2,'MS HC'), BA=(2,'MS'), FS=(3,'CL OS'), HB=(3,'OS'), NS=(3,'HC BA'), SV=(4,'FS HB'),
    BM=(1,''), CA=(1,''), SM=(2,'BM'), FT=(2,'BM'), EL=(2,'BM'), TT=(3,'SM EL'), OM=(3,'CA'), ST=(4,'TT'), CF=(4,'ST'), TL=(4,'ST'), CAP=(5,''))
def ook(n, got): return len(got & KEY) >= 2 if n == 'CAP' else not OT[n][1] or bool(got & set(OT[n][1].split()))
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
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')  # levers
def make(got, T, new):
    h = lambda n, t=0: n in got and T >= t
    m = dict(dmg_press=T + 2, safe=max(6, T + 2), focus=True)
    if h('OP'): m['pen'] = 9
    if h('CP'): m['count'] = 1
    if h('EP'): m['eight'] = int(OPT.get('eight', 8)) if new else 8
    if h('TEN'): m.update(ten1=3 * T, ten_n=1)
    if h('TEN') if new else h('PC'): m['heart'] = 3 * T
    if h('TEN') if new else h('DB'): m.update(dbl=.5, dbl_ng=1, dbl_n=9, dbl_ten=new and OPT.get('dbl') != 'all')
    if h('MS'): m['hold_focus'] = True
    if not new and h('HC'): m['channel'] = 'pay'
    if h('OS'): m['slow'] = 3
    if h('OS', 3) if new else h('HB'): m['held'] = 2
    if h('BM'): m.update(flame0=2, press_flame=2)
    if h({'TT': 'TT', 'BM': 'BM'}[OPT.get('drain', 'BM')], 2) if new else h('EL'): m['drain'] = 2
    if h('CA'): m.update(outside='coil', coil_round=True)
    if h('OM'): m['outside'] = 'step'
    if h('SM'): m['stolen'] = 'set'
    if h('SM') if new else h('FT'): m['first_touch'] = (T + 1) // 2
    if h('TT'): m['blows'] = True
    if h('ST'): m.update(stop_time=True, hold=3)
    if h('ST') if new else h('TL'): m['oblit'] = True
    if h('CAP'): m['slayer'] = True
    return m
NEW = {'left: Points': 'BM CA OP SM CP TP PP TT EP TEN CAP OM MS OS ST FS SF CL',
 'middle: Time Stop': 'BM CA OP SM TP TT MS OS OM ST CAP CP PP EP TEN SF CL FS',
 'right: Gentle': 'BM CA SM MS OS OM SF CL FS SV CAP OP TP TT ST CP PP EP',
 'left, blow first': 'OP CP PP BM TP EP CA SM TT TEN CAP MS OS OM ST',
 'right, oath first': 'SF MS CL CA OS BM SM OM FS SV CAP OP TP TT ST'}
OLD = {'now, Points': 'BM OP CP EL CA TP EP TEN DB PC OM TT ST CAP TL',
 'now, Gentle': 'MS BM CA OS EL HB SV OP TP EP TEN CAP DB CP PC',
 'now, Time Stop': 'BM CA OP EL FT OM TT ST TP EP TL TEN CAP CP DB',
 'now, best mix': 'BM CA OP EL CP OM TP EP TEN DB TT ST CAP PC FT'}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Ki Rata'
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items():
            for T in XP: print(f'{n:18s}', T, 'left', pl[T][1], *pl[T][0])
        sys.exit()
    names = ['Bare engine', 'Sword Law', 'Cutting, every cut', *PL]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":19s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:18]:19s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
