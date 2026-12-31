"""Ki Rata with 30 abilities, against the point it was on 31 December 2026 (ki_rata_point.py), for the same XP.
In the tree two abilities side by side open the one between them; an upgrade needs only the ability it hangs from.

python3 tools/combat-sim/ki_rata_thirty.py N [t=12345] [resolve=3] [form=damage|old] [spend=gather|guard] [plans] [worth]
break: a foe spends 3 Flame and its Strike to Daze you, and everybody clashes. worth: what the abilities the first table can't
tell apart add, each to the same fighter.

Not played: Pin-Prick, The 46th Strike, Silent Voice, Monk's Silence's +1, Two-Point Blow's reach, Conservation of Life, Your Own Life Too, being hunted.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
import ki_rata_point as now
XP = now.XP
ROWS = [['CP','OP','BM','CA','BA','MS','SF'], ['PP','TP','SM','OS','HT','CL'], ['EP','TT','OM','NS','FS'], ['TEN','ST','TLO','SV']]
NT = {n: i + 1 for i, r in enumerate(ROWS) for n in r} | {'CAP': 5}
NEED = {n: {*ROWS[i][j:j + 2]} for i, r in enumerate(ROWS[1:]) for j, n in enumerate(r)}
HANG = dict(FT=(2,'SM'), BACK=(2,'SF'), YOLT=(3,'CL'), ACR=(3,'TP'), BONE=(3,'TT'), PC=(4,'TEN'), DB=(4,'TEN'), CF=(4,'ST'))
for n, (t, a) in HANG.items(): NT[n] = t; NEED[n] = {a}
KEY = {*ROWS[3]}
def buy(order):
    got, spent, out = [], 6, {}
    cost = lambda n: NT[n] + 2 + 2 * (n in KEY)
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and NT[n] <= T and (set(got) & KEY if n == 'CAP' else NEED.get(n, set()) <= set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
OPT = dict(a.split('=') for a in sys.argv[1:] if a.startswith(('form=', 'resolve=', 'spend=', 'keep=', 'least=', 'extra=')))
KEEP = OPT.get('keep', '').split(',')  # keep=bm,ca: the old Breathing Method, the old Coil Away; least=1: Coil Away adds your Tier, or this if it's more; extra=2: Tier + 1 damage as well as the extra action (1: Tier)
FORM, RESOLVE = OPT.get('form', 'new'), int(OPT.get('resolve', 3))  # new: an extra action (spend=gather or guard: always that); damage: Tier + 1 on every Strike; old: Tier + 2 to a foe you've Pressed, and a limit of Tier + 2 or 6
def make(got, T):
    h = lambda n: n in got
    m = dict(third=OPT.get('spend', True), always=True, safe=3 + RESOLVE, focus=True, dmg_press=int(OPT.get('extra', 0)) and T + int(OPT['extra']) - 1) if FORM == 'new' else dict(dmg_press=T + 1, always=True, safe=3 + RESOLVE, focus=True) if FORM == 'damage' else dict(dmg_press=T + 2, safe=max(6, T + 2), focus=True)
    if h('OP'): m['pen'] = 9
    if h('CP'): m['count'] = 1
    if h('EP'): m['eight'] = 8
    if h('TEN'): m.update(ten1=3 * T, ten_n=1)
    if h('PC'): m['heart'] = 3 * T
    if h('DB'): m.update(dbl=.5, dbl_ng=1, dbl_n=9, dbl_ten=True)
    if h('HT'): m['hold_focus'] = True
    if h('OS'): m['slow'] = 3
    if h('BM'):
        if 'bm' in KEEP: m.update(flame0=2, press_flame=2)
        else: m['gather'] = 1
    if h('CA'):
        if 'ca' in KEEP: m.update(outside='coil', coil_round=True)
        else: m['coil'] = max(T, int(OPT['least'])) if 'least' in OPT else 'flame'
    if h('OM'): m['outside' if 'ca' in KEEP else 'step'] = 'step'
    if h('SM'): m['stolen'] = 'set'
    if h('FT'): m['first_touch'] = (T + 1) // 2
    if h('TT'): m['blows'] = True
    if h('NS'): m.update(selfhalf=True, halftear=True)
    if h('BA'): m['breathe'] = 'wise'
    if h('BONE'): m['bones'] = True
    if h('TLO'): m['tlo'] = True
    if h('CF'): m['clock'] = True
    if h('SF'): m['slow_form'] = 'back' if h('BACK') else True
    if h('ST'): m.update(stop_time=True, hold=3)
    if h('CAP'): m['slayer'] = True
    return m
P = {'left': 'BM CA OP SM CP TP PP FT TT EP TEN CAP DB PC OM BA OS ST',
     'middle': 'BM CA OP SM TP FT TT BA OS OM ST CAP CP PP EP TEN CF',
     'right': 'BM CA SM BA OS FT MS HT NS OM SF CL FS SV CAP OP TP TT ST',
     'left, upgrades first': 'BM CA OP SM CP TP PP FT TT EP TEN DB PC CAP BA OS OM',
     'crossing': 'BM CA SM BA OS OM MS HT NS TLO CAP OP TP TT ST FT'}
PL = {n: buy(o.split()) for n, o in P.items()}
for n, pl in PL.items(): b.BUILDS['big ' + n] = lambda T, pl=pl: make(set(pl[T][0]), T); b.HOME['big ' + n] = 'Ki Rata'
# the same fighter with and without: what each new ability is worth, and the fight it's for
WORTH = [('Hold the Thought', 'break', 'BM CA OP BA MS', 'HT'), ('Breathe Again', 'break', 'BM CA OP', 'BA'), ('One Slow Breath', 'party', 'BM CA OP BA', 'OS'),
         ('Three Steps Back', 'party', 'BM CA SF OP', 'BACK'), ('Bones of Both Arms', 'party', 'BM CA OP SM TP TT', 'BONE'), ('Nine Strikes', 'party', 'BM CA BA MS OS HT SM OP', 'NS'),
         ('Total Life Obliteration', 'party', 'BM CA BA MS SM OS HT OM NS', 'TLO'), ('The Clock Forgets', 'party', 'BM CA OP SM TP TT BA OS OM ST', 'CF'),
         ('Stop Time', 'party', 'BM CA OP SM TP TT BA OS OM', 'ST'), ('Ten-Point Blow', 'party', 'BM CA OP CP SM PP TP EP TT', 'TEN')]
for n, _, have, new in WORTH:
    for tag, got in ((' -', have.split()), (' +', have.split() + [new])):
        b.BUILDS[n + tag] = lambda T, got=got: make(set(got), T); b.HOME[n + tag] = 'Ki Rata'
def cell(job):
    b.BREAKERS[0], b.CLASH[0] = ('gambit', True) if job[0] == 'break' else (None, False)
    return p.cell(('party' if job[0] == 'break' else job[0], *job[1:]))
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 400); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a[:2] == 't='), '12345')]
    if 'plans' in sys.argv:
        for n, pl in PL.items(): print(n, {T: ' '.join(v[0][len(pl[T - 1][0]) if T > 1 else 0:]) for T, v in pl.items()})
        sys.exit()
    if 'worth' in sys.argv:
        jobs = [(m, T, e, n + tag, N) for n, m, _, new in WORTH for T in tiers if T >= NT[new] for e in b.MIXED for tag in (' -', ' +')]
        with Pool() as pool: won = dict(zip(jobs, pool.map(cell, jobs, 2)))
        for n, m, _, new in WORTH:
            print(f'{n:26s}{m:6s}', *(f'T{T}: {100 * st.mean(won[m, T, e, n + " -", N] for e in b.MIXED):.1f} > {100 * st.mean(won[m, T, e, n + " +", N] for e in b.MIXED):.1f}  ' for T in tiers if T >= NT[new]))
        sys.exit()
    names = ['Sword Law', *list(now.NEW)[:3]] + ['big ' + n for n in PL]; F = dict(party=b.MIXED, alone=ds.SOLO, **{'break': b.MIXED})
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(cell, jobs, 2)))
    print(f'{"":22s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:22]:22s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
