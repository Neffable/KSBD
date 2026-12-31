"""Pankrash Circle Fighting as rings against the tree it had until 30 December 2026, for the same XP.
python3 tools/combat-sim/pankrash_rings.py [fights] [t=12345] [plans]   (RANGED=1 in front: nothing but archers)"""
import importlib.util, os, statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
XP = {1: 9, 2: 17, 3: 34, 4: 52, 5: 72}
half = lambda T: (T + 1) // 2
RING = {1: ['Planted', 'NoForm', 'Round', 'Come', 'Hold', 'Drag'], 2: ['Heavier', 'Foolish', 'Next', 'Empty', 'False', 'Barrel', 'Hug'], 3: ['Root', 'Borrowed', 'Mid', 'Meant', 'Fool3', 'Throw'], 4: ['Unmoved', 'Everything', 'Nothing']}
RT = {n: t for t, r in RING.items() for n in r} | {'Beetle': 5, 'Lam': 2, 'Arrows': 3}
# What touches what is in the picture (hooks/tree_shapes.py): a node opens once you know one that shares a side with it
SHORT = dict(zip(RT, ['Planted Feet', 'No Form at All', 'Round and Back', 'Come and Try', 'Pankration Hold', 'Drag Them In', 'Heavier Than It Looks', 'Dedicated to Foolishness', 'Into the Next One',
     'Empty the Hand', 'False Opening', 'Vagrant in a Barrel', 'Bear Hug', 'Take Root', 'Borrowed Strength', 'Caught Mid-Swing', 'Meant for Them', 'Holy Fool', 'Throw Out of the Ring',
     'The Unmoved', 'Everything Comes Round', 'Nothing Is Too Big']))
spec = importlib.util.spec_from_file_location('tree_shapes', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'hooks', 'tree_shapes.py'))
shapes = importlib.util.module_from_spec(spec); spec.loader.exec_module(shapes)
back = {v: k for k, v in SHORT.items()}
TOUCH = {back[n]: {back[x] for x in ns if x in back} for n, ns in shapes.ring_touch().items() if n in back}  # Not One Step isn't played
BASE = {'Hug': 'Hold', 'Throw': 'Drag'}  # an upgrade also needs what it improves
def rcost(n): return 8 if RT[n] == 4 else RT[n] + 2
def rok(n, got):
    t = RT[n]
    if n == 'Lam': return True
    if n == 'Arrows': return 'Lam' in got
    if t == 5: return sum(x in got for x in RING[4]) >= 2
    return t == 1 or bool(TOUCH[n] & got) and BASE.get(n, n) in got | {n}
O = {'Planted': (1, ''), 'NoForm': (1, ''), 'Heavier': (2, 'Planted'), 'Barrel': (2, 'Planted|NoForm'), 'Foolish': (2, 'NoForm'), 'Root': (3, 'Heavier'), 'Well': (3, 'Heavier|Barrel'), 'Fool3': (3, 'Foolish'), 'Unmoved': (4, 'Root|Well'),
     'Round': (1, ''), 'Come': (1, ''), 'Next': (2, 'Round'), 'Empty': (2, 'Round'), 'False': (2, 'Come'), 'Borrowed': (3, 'Round|False'), 'Meant': (3, 'Next'), 'Arrows': (3, 'Empty'), 'Everything': (4, 'Borrowed|Arrows'),
     'Hold': (1, ''), 'Drag': (1, ''), 'Hug': (2, 'Hold'), 'Mid': (3, 'Hug'), 'Meat': (3, 'Crowd'), 'Crowd': (2, 'Hold'), 'Nothing': (4, 'Mid'), 'Beetle': (5, '')}
def ocost(n): return 8 if O[n][0] == 4 else O[n][0] + 2
def ook(n, got):
    if n == 'Beetle': return len(got & {'Unmoved', 'Everything', 'Nothing'}) >= 2
    return not O[n][1] or any(x in got for x in O[n][1].split('|'))
def buy(order, new):
    """The first thing on the list it can have and pay for, Tier by Tier; it saves up for what comes first on the list."""
    tier, cost, ok = (RT.get, rcost, rok) if new else (lambda n: O[n][0], ocost, ook)
    got, spent, out = set(), 3, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and tier(n) <= T and ok(n, got)), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.add(n); spent += cost(n)
        for n in order:  # change left over
            if n not in got and tier(n) <= T and ok(n, got) and spent + cost(n) <= XP[T] and T == 5: got.add(n); spent += cost(n)
        out[T] = (set(got), XP[T] - spent)
    return out
G = dict(steady=4)
def make(got, T, new):
    h = lambda n, t=0: n in got and T >= t
    dfn = h('Barrel')
    grip = 'Hold' in got
    c = dict(cap=T + 3 + 2 * h('Heavier'), dmg=half(T) * h('Round'), root=h('Root'), borrow=False, again=h('Everything'), next=h('Next'), idle=int(h('Planted')),
             well=h('Unmoved') if new else h('Well'), catch=h('Mid'), hug=h('Hug'), held=0, bare=dfn, learn=h('Foolish'), half=h('Fool3'), lure=h('False'))
    if h('Borrowed'): c['big'] = 6
    if grip and not got & {'Mid', 'Everything'}: c['grab'] = 9  # grabbing sooner starves the Turn of Flame
    if h('Drag'): c['drag'] = True
    if h('Nothing'): c['only'] = c['any'] = True
    if (h('Nothing') if new else h('Meat')): c['meat'] = True
    return {'circle_turn': c, 'def': int(dfn)}
# What each fighter wants, best first
NEW = {'patient': 'Planted NoForm Heavier Barrel Root Borrowed Unmoved Everything Beetle Round Foolish Fool3 Next Hold Mid False Meant',
 'send back': 'Planted Round Heavier Next Borrowed Root Everything Unmoved Beetle NoForm False Foolish Hold Meant',
 'baiter': 'Round Come False Next Borrowed Meant Everything Unmoved Beetle Planted NoForm Heavier Root',
 'wrestler': 'Hold Drag Hug Heavier Mid Root Nothing Unmoved Beetle NoForm Planted Foolish Borrowed',
 'grab and send': 'Hold Drag Hug Next Round Mid Nothing Everything Beetle Meant Borrowed Heavier Planted Root',
 'worst rim': 'Come Drag Empty False Meant Root Nothing Unmoved Beetle Planted NoForm Heavier',
 'tavern': 'Planted NoForm Lam Barrel Arrows Root Fool3 Unmoved Everything Beetle Borrowed Heavier Foolish Round Next',
 'fastest centre': 'Come Heavier Root Unmoved Everything Beetle Borrowed Planted Round Next False Foolish'}
OLD = {'before, Axis': 'Planted NoForm Heavier Barrel Foolish Root Well Fool3 Unmoved Round Borrowed Everything Beetle Next',
 'before, Orbit': 'Round Come Next False Borrowed Meant Everything Planted Heavier Root Unmoved Beetle NoForm Barrel',
 'before, Hold': 'Hold Drag Hug Crowd Mid Meat Nothing Planted Heavier Root Unmoved Beetle NoForm',
 'before, best': 'Planted Round Heavier Next Root Borrowed Barrel Well Everything Unmoved Beetle NoForm Foolish Fool3'}
PL = {n: (buy(o.split(), True), True) for n, o in NEW.items()} | {n: (buy(o.split(), False), False) for n, o in OLD.items()}
for n, (pl, new) in PL.items():
    b.BUILDS[n] = lambda T, pl=pl, new=new: make(pl[T][0], T, new); b.HOME[n] = 'Pankrash Circle Fighting'
def cell(j):
    b.HOLD_STAY[0], b.RANGED = .5, float(os.environ.get('RANGED', .2)); return p.cell(j)
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items():
            old = set()
            for T in XP: print(n, T, 'left', pl[T][1], sorted(pl[T][0] - old)); old = pl[T][0]
        sys.exit()
    names = ['Bare engine', 'Sword Law', *PL]
    F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(cell, jobs, 2)))
    print(f'{"wins in 100":18s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n:18s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
