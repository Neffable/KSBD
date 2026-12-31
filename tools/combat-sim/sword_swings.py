"""Sword Law as six swings of small abilities (rows of 5, 5, 5, 5, 5, then three keystones) against the branches it had until 31 December 2026, for the same XP, in table.py's fights.

python3 tools/combat-sim/sword_swings.py N [t=12345] [hard] [plans] [routes] [only=a,b]   levers: fd=1 (Fill Him with Death is still a keystone), ni=2 (Naked Instrument at +2), two=0 (No Hesitation gives +2 to hit, not a second Strike; two=1: it needs Guard), tk=0 (Take Its Skull is only a step; tk=1: its Strike needs Guard), twice=N (damage left past Armor for a second Strike instead of a Press), six=0 (four swings, one idea in each ability), six=0 small=0 (the four swings as they were for a day; then also was, form, hp, split2, drops, grass, side4, made, pen), ni, ns, nh, sd, hb, gr, mv (what Naked Instrument, Never Step Back, No Hesitation, Soaked with Death, Hungry for Blood, Grass Before the Scythe and The Law Does Not Move give), sb=1.5 (Splitting Blow), sm=0 (without Split the Mountain), zig=0 (each step straight ahead, as it was for a few hours), weave=0 (without the four weaves), ends=0 (the Form gives +3 damage, not +1, and the four abilities that add to it aren't there)

Not played: pushes, movement, cover, Prone, the leash, the archers' curse, Break the Answer's Disarm, Cleaving Line's reach, the capstone.
"""
import statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=')
L = lambda n, d: int(OPT.get(n, d))
R = [['TS','NS','NI','ST','WA'], ['KM','WB','CG','CW','BG'], ['NH','SD','SB','BF','CL'], ['FD','HS','GS']]
if L('six', 1):  # six swings: Tiers II and III are a cut and the cut back
    R = [R[0], R[1], ['LS','MV','HB','SF','WH'], R[2], ['BR','BA','SM','TK','GR'], R[3]]
if not L('fd', 0): R[-1] = ['HS', 'GS']  # the last swing has had two keystones since Fill Him with Death went
ROW = [1, 2, 2, 3, 3, 4] if L('six', 1) else [1, 2, 3, 4]
KEY = {'FD', 'HS', 'GS'}; NT = {n: ROW[i] for i, r in enumerate(R) for n in r} | {'CAP': 5}; NEED = {n: set() for n in NT}
for i in range(len(R) - 2):
    for j, a in enumerate(R[i]): NEED[R[i+1][min(max(j + (-1 if i % 2 else 1), 0), 4) if L('zig', 1) else j]].add(a)
for i in range(1, len(R) - 1):  # right to left, then left to right, and so on
    for a, c in zip(R[i][1:], R[i]) if i % 2 else zip(R[i], R[i][1:]): NEED[c].add(a)
for a, c in zip(R[-2], ('HS', 'HS', 'HS', 'GS', 'GS') if not L('fd', 0) else ('FD', 'HS', 'HS', 'GS', 'GS') if L('zig', 1) else ('FD', 'FD', 'HS', 'HS', 'GS')): NEED[c].add(a)
if L('side4', 1):
    NEED['HS'].add('GS')
    if L('fd', 0): NEED['FD'].add('HS')
OT = dict(NI=(1,''), ST=(1,''), HB=(2,'NI'), IW=(2,'NI'), WB=(2,'NI'), CG=(2,'NI'), SB=(3,'HB IW'), BF=(3,'IW'), BA=(3,'IW'), HS=(4,'SB BF'), SM=(4,'SB'),
  WA=(1,''), WS=(1,''), BG=(2,'WA'), WH=(2,'WA'), CW=(2,'WA WS'), CL=(3,'BG WH'), SW=(3,'BG+HB'), GR=(3,'WH'), GS=(4,'CL SW'),
  TS=(1,''), NS=(1,''), KM=(2,'TS'), FT=(2,'TS'), LM=(2,'NS'), NH=(3,'KM FT'), HL=(3,'KM'), SD=(3,'NS NH'), FD=(4,'NH HL'), DA=(4,'FD'), CAP=(5,''))
if L('six', 1) and L('ends', 1):  # The Hand Kills, Strength Is My God, Man and Sword and I Will Kill Him Too: +1 damage in the Form, where a cut ends
    NT |= {'HK': 2, 'SG': 2, 'SU': 3, 'KH': 3}; NEED |= {'HK': {'KM'}, 'SG': {'WH'}, 'SU': {'NH'}, 'KH': {'GR'}}
def ok(n, got): return len(got & KEY) >= 2 if n == 'CAP' else not NEED[n] or bool(NEED[n] & got)
def ook(n, got):
    if n == 'CAP': return len(got & KEY) >= 2
    q = OT[n][1]; return not q or (set(q.split('+')) <= got if '+' in q else bool(set(q.split()) & got))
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
def small(got, T):
    """One idea in each ability, and nothing that comes with a later Tier."""
    h = lambda n: n in got
    m = dict(edge=L('form', 1 if L('ends', 1) else 3) + L('ni', 1) * h('NI') + sum(map(h, ('HK', 'SG', 'SU', 'KH'))), hp_t=L('ns', 2) * h('NS'), hesitate=True, pen=0)
    if h('TS'): m['no_guard'] = 'drops' if L('drop1', 1) else True
    if h('KM'): m['hate'] = True
    if h('NH') and L('two', 2): m['twice'] = 'free' if L('two', 2) == 2 else True
    elif h('NH'): m['momentum'] = L('nh', 2)
    if h('TK') and L('tk', 2): m['skull'] = 'free' if L('tk', 2) == 2 else True
    if h('WB'): m['heavy'] = True
    if h('SD'): m['bloodied_dmg'] = L('sd', 2)
    if h('CG'): m['bleeds'] = OPT.get('cg', 'first')
    if h('SB'): m['split'] = float(OPT.get('sb', 2))
    if h('BF'): m['fearless'] = 'all'
    if h('HS'): m['miss_dmg'] = 'bonus'
    if h('WA'): m['arc'] = 'full' if h('GS') else 'half'
    if h('FD'): m.update(strike_st='Dazed', st_first=True, st_cost=0, deathly=bool(L('dry', 0)))
    if h('CW') and L('cw', 1): m['many'] = 2
    if h('HB'): m['hungry_edge'] = L('hb', 2)
    if h('GR'): m['area_dmg'] = L('gr', 2)
    if h('MV'): m['armor'] = L('mv', 1)
    if h('SM') and L('sm', 1): m['mountain'] = True
    if h('BR'): m['steady'] = 'half'
    return m
def make(got, T, new):
    if new and L('small', 1): return small(got, T)
    h = lambda n: n in got; f = lambda new_n, t, old_n: (h(new_n) and T >= t) if new else h(old_n)
    m = dict(edge=2 + (T >= 3) + h('NI'), hp_t=1, momentum=1, hesitate=True, pen=int(h('CG') and L('pen', 0) if new else h('IW')))
    if new and not L('was', 0):  # the Form is only +3 damage and the lost Flame; the rest of what it gave is in the tree
        m.update(edge=L('form', 3) + h('NI'), hp_t=sum(map(h, OPT.get('hp', 'NS CW').split())), momentum=int(h('NH')))
    if h('NS'): m['def'] = 1
    if h('WB'): m['heavy'] = True
    if h('BF'): m['fearless'] = 'all'
    if h('SB'): m['split'] = 2 if f('SB', L('split2', 4), 'SM') else 1.5
    if h('WA'): m['arc'] = 'full' if h('GS') else 'half'
    if h('WA') and f('WA', L('grass', 3), 'GR'): m['grass'] = 1
    if h('TS'): m['first_boon'] = 1; m['no_guard'] = 'drops' if f('TS', L('drops', 2), 'FT') else True
    if h('KM'): m['hate'] = True
    if new and h('HS') and OPT.get('made', 'bonus') != '0': m['miss_dmg'] = OPT.get('made', 'bonus')
    if h('NH'): m['steady'] = 'half'
    if h('SD'): m['soaked'] = 2
    if h('FD'): m.update(strike_st='Dazed', st_first=True, st_cost=0, deathly=True)
    return m
NEW = {'left: they can’t leave': 'TS NS KM WB NH SD FD NI CG SB HS CAP BF WA',
 'middle: how hard': 'NI TS CG WB SB BF HS NS KM NH FD CAP SD WA',
 'right: how many': 'WA NI BG CW CL CG SB GS HS CAP BF NS WB',
 'straight, then wide': 'NI NS CG SB HS FD CAP BF WB KM TS NH SD',
 'the whole path': 'WA NI BG CW CG WB KM NH SD SB BF CL GS HS FD CAP',
 'wall and nerve': 'NI NS CG SB WB HS ST CW BF FD CAP TS KM NH SD',
 'mix': 'NI TS CG KM SB NH BF FD HS CAP NS WB SD WA CW'}
OLD = {'now, Weight': 'NI NS IW WB SB BF SM HS TS KM NH FD CAP FT',
 'now, Shape': 'WA NI WH IW GR CL BF GS SB SM HS CAP NS',
 'now, Command': 'TS NS KM FT NH SD FD NI IW BF SB HS CAP SM',
 'now, best mix': 'NI TS IW KM BF NH SB FD SM HS CAP FT NS SD WB'}
if L('six', 1): NEW = {
 'left': 'TS NI NS KM LS NH BR FD CG HB SD HS CAP WB SB MV',
 'middle': 'NI NS CG HB SB SM HS SD FD CAP TS KM NH WB MV BF',
 'right': 'WA NI BG WH CL GR GS HS CG HB SB CAP BF NS',
 'stand': 'NS NI WB MV SD BA FD CG HB SB HS CAP TS KM NH',
 'wade': 'NI NS ST CW SF BF TK HS CG HB SB SD FD CAP WB',
 'mix': 'NI NS CG HB SB SD NH FD HS CAP KM TS WB CW BF BA'}
if L('weave', 1): NEW |= {
 'weave 1+2': 'TS NI NS WB CG LS SD KM NH BR FD MV HB SB BA HS CAP',
 'weave 2+3': 'NS NI CG MV HB SB SD BA HS FD CAP BR NH WB KM TS',
 'weave 3+4': 'NI NS CW CG HB BF MV SB SM HS SD BR FD CAP TK',
 'weave 4+5': 'WA NI BG CW SF CL HB NS BF TK GR GS HS CAP SM CG SB',
 'weave mix': 'NI NS CG MV HB SB SD NH BR FD HS CAP BF KM'}
if L('six', 1) and L('ends', 1) and L('take', 1):  # each fighter takes what makes the Form stronger as soon as it opens
    NEW = {n: o.replace('KM', 'KM HK').replace('WH', 'WH SG').replace('NH', 'NH SU').replace('GR', 'GR KH') for n, o in NEW.items()}
    NEW |= {'weave mix, left ends': 'NI NS CG WB KM HK MV HB SB SD NH SU BR FD HS CAP SF WH SG', 'weave 4+5, one more': 'WA NI BG CW SF WH SG CL HB NS BF TK GR KH GS HS CAP SM CG SB'}
if not L('fd', 0): NEW = {n: o.replace(' FD', ' HS' if ' HS' not in o else '') .replace(' CAP', ' TK GR GS CAP') if ' GS' not in o else o.replace(' FD', '') for n, o in NEW.items()}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = 'Sword Law'
def quickest(new):
    """Cheapest XP to the capstone, Form counted, and how many different cheapest ways."""
    import heapq
    ns = [n for n in (NT if new else OT) if n != 'CAP']; o = ok if new else ook; t = NT.get if new else lambda n: OT[n][0]
    q = [(3, ())]; seen = set(); best = None; ways = 0
    while q:
        c, g = heapq.heappop(q)
        if best and c > best: break
        if g in seen: continue
        seen.add(g); s = set(g)
        if len(s & KEY) >= 2: best = c; ways += 1; continue
        for n in ns:
            if n not in s and o(n, s): heapq.heappush(q, (c + t(n) + 2 + 2 * (n in KEY), tuple(sorted(s | {n}))))
    return best + 7, ways
if __name__ == '__main__':
    b.TWICE[0] = L('twice', 10)
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'routes' in sys.argv: print('quickest now', quickest(False), 'new', quickest(True)); sys.exit()
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items():
            for T in XP: print(f'{n:22s}', T, 'left', pl[T][1], *pl[T][0])
        sys.exit()
    names = ['Bare engine', 'Cutting, before', 'Cutting, every cut', *PL]
    if 'only' in OPT: names = [n for n in names if any(w in n for w in OPT['only'].split(','))]
    F = dict(party=b.MIXED, alone=ds.SOLO)
    if 'hard' in sys.argv:  # fights nobody wins every time, to tell the styles apart at Tiers IV and V
        b.MIXED = F['party'] = {'Four elites': [('elite', 0)] * 4 + [('std', 0)] * 3, 'A Legend and two elites': [('legend', 0), ('elite', 0), ('elite', 0), ('std', 0)]}
        ds.SOLO = F['alone'] = {'Elite and one more': [('elite', 0), ('std', 0)], 'Two elites': [('elite', 0)] * 2}
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":24s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:23]:24s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
