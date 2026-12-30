"""Howl of the Cursed as one moon that fills, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/howl_moon.py N [t=12345] [plans]   levers: bit=1 (The Bite's extra damage), back=2 (Come Back, times your Tier), wake=0 (no +2 from Hackles Up)
A name with * is the same fighter with the capstone's other choice.

Not played: where people stand, Claws Come Out, Pounce, Turn on Them, The Beast Learns, mending the Hide first, throws and Prone.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')  # levers
KEY = {'DOOR', 'NAME', 'PACK'}
N_ = dict(CL=(1,''), TP=(1,''), BT=(1,''), HO=(1,''), BB=(1,''), FE=(2,'CL'), PO=(2,'CL TP'), CB=(2,'TP BT'), EY=(2,'BT HO'), BI=(2,'HO BB'),
  MA=(3,'FE PO'), NH=(3,'PO'), HU=(3,'CB EY'), OF=(3,'EY BI'), TT=(3,'BI'), DOOR=(4,'MA NH'), NAME=(4,'HU'), BL=(4,'HU OF'), PACK=(4,'OF TT'), CAP=(5,''))
O_ = dict(CL=(1,''), TP=(1,''), BT=(1,''), AN=(1,''), HO=(1,''), BB=(1,''), LK=(1,''), FE=(2,'CL'), PO=(2,'CL TP'), CB=(2,'BT AN'), EY=(2,'AN'), BI=(2,'HO BB'), AH=(2,'HO'), HU=(2,'HO LK'),
  MA=(3,'FE PO'), NH=(3,'FE'), CO=(3,'PO'), WU=(3,'CB EY'), BC=(3,'BI'), TT=(3,'BI'), OF=(3,'AH HU'), DOOR=(4,'MA NH CO'), NAME=(4,'WU'), PACK=(4,'BC TT OF'), LI=(4,'PACK'), CAP=(5,''))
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
def make(got, T, new, cap):
    h = lambda n: n in got
    m = dict(hide=3, edge=1)
    if h('TP'): m['pelt'] = T + 1
    if h('BT'): m['hold'] = 1
    if h('AN'): m['call_name'] = 2
    if h('HO'):
        ans = T >= 2 if new else h('AH')
        m.update(call=2 if ans else 1, answer=int(ans))
        if ans: m['self_howl'] = 'one'
        if h('HU'): m['rehowl'] = 1
    if h('BB'): m['thorns'] = 'late'
    if h('FE'): m['feed'] = 1
    if h('CB'): m['back'] = float(OPT.get('back', 1)) if new else 2
    if h('EY'): m['eyes'] = 1
    if h('BI'):
        m.update(bite=1, bite_mend=1, bitten=0)
        if (T >= 3 if new else h('BC')): m['bitten'] = int(OPT.get('bit', 2)) if new else 2
    if h('MA'): m['maul'] = 2
    if h('NH'): m['raw'] = 2
    if h('NH') if new else h('CO'): m['cornered'] = 1
    if h('HU') if new else h('WU'): m['wake'] = 2
    if new and OPT.get('wake') == '0': m.pop('wake', 0)
    if h('OF'): m['old_fear'] = 1
    if h('DOOR'): m['door'] = 1
    if h('NAME'): m['named'] = 1; m['foe_first'] = False
    if h('PACK'): m.update(pack=1, pack_dmg=.5)
    if h('CAP'): m.update(dict(tame=1, edge=3) if cap == 'win' else dict(double=1.5, lost=1, named=0))
    return dict(howl=m)
NEW = {'high: beast': 'CL TP FE PO MA NH DOOR CB BT HU NAME CAP BI HO BB OF EY',
 'middle: you': 'BT TP CB HU NAME EY HO OF PACK CAP BI BB CL FE NH',
 'low: curse': 'BB HO BI OF PACK EY HU NAME CAP TP CB CL FE TT',
 'beast and curse': 'TP CL FE MA HO BI DOOR OF PACK CAP PO NH BB'}
OLD = {'before, Curse+Leash': 'BB HO BT CB BI AH BC TP OF WU HU PACK NAME CAP CL FE',
 'before, Curse+Leash2': 'TP BB BT CB BI WU HO BC AH HU OF PACK NAME CAP CL FE',
 'before, Beast': 'TP CL FE PO MA NH CO DOOR AN CB WU NAME CAP BT EY HO BI',
 'before, Leash': 'AN BT CB EY WU NAME TP CL FE MA DOOR CAP NH HO BI',
 'before, Curse': 'BB HO BI AH HU BC OF PACK TP CL FE MA DOOR CAP',
 'before, best mix': 'TP HO BI AH BC CL FE MA PACK DOOR CAP NH BB'}
PL = {}
for c in ('win', 'beast'):
    for G, D in ((N_, NEW), (O_, OLD)):
        for n, o in D.items(): PL[n + ('' if c == 'win' else ' *')] = (buy(o.split(), G), G is N_, c)
for n, (pl, new, c) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new, c=c: make(set(pl[T][0]), T, new, c); b.HOME[n] = 'Howl of the Cursed'
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (pl, _, c) in PL.items():
            if c == 'win': [print(f'{n:18s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    names = ['Bare engine', 'Sword Law', *PL]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m] if T == 5 or '*' not in n]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":19s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:18]:19s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' if T == 5 or '*' not in n else '       -' for m in F for T in tiers), flush=True)
