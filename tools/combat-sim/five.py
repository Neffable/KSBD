"""python3 five.py N 'name;name' [t=12345] [mode=party|solo|four] [busy=0]
name = style@nodes-from-Tier[+old|+new][&knob=value]; 'x@own' = the full style"""
import random, statistics as st, sys
from multiprocessing import Pool
import builds as b
b.DECLARE[0] = True
arg = lambda k, d: next((a[len(k) + 1:] for a in sys.argv if a.startswith(k + '=')), d)
MODE = arg('mode', 'party'); BUSY = float(arg('busy', '0'))
C = b.CYCLE; ORIG = dict(b.BUILDS)
def deep(n):
    class D(int):
        def __ge__(s, o): return n >= o
        def __lt__(s, o): return n < o
    return D
def old(T):  # 9, 16 (three answers, an upgrade), 27 (all answers, cycle... ), 43, 50 XP
    a = {1: ('wood','metal'), 2: ('wood','fire','metal')}.get(T, C)
    u = {1: (), 2: ('metal',), 3: ('fire','metal')}.get(T, C)
    return dict(answers=a, ups=u, cycle=T >= 3, cap='halo' if T >= 5 else False)
def new(T):  # I practice + 2; II + One Feeds the Other; III five answers, the cycle, 2 upgrades; IV all but the capstone; V all
    a = {1: ('metal','wood'), 2: ('wood','fire')}.get(T, C)
    u = {1: (), 2: (), 3: ('fire','metal')}.get(T, C)
    return dict(answers=a, ups=u, pair=T >= 2, cycle=T >= 3, cap='halo' if T >= 5 else False, free=True, soft=1, fire=2 + (T >= 4),
                own=T//2 if MODE == 'solo' else 0, crash=0, hold=.8 if MODE == 'solo' else .5)
STYLES = ['Bare engine','Sword Law','Pankrash','Pattram Sword Hand','Head of John','Murderous Blade','Krayu Mat, twin soul','Empty Palms','Rider, keeper']
DEPTH = {2: 1, 3: 1, 4: 3, 5: 3}
FORM = {'Sword Law': dict(edge=2), 'Pankrash': dict(circle_turn=dict(cap=4,dmg=1,root=False,borrow=False,again=False,next=False,idle=0,well=False)),
        'Pattram Sword Hand': dict(breath=dict(n=3,dmg=4,kill='last',aim=0), flame0=0), 'Murderous Blade': dict(frenzy=0,frenzy_max=0,bloodied_hit=0,drop_flame=0)}
def make(name):
    base, *mods = name.strip().split('&'); base, _, side = base.partition('+'); style, _, how = base.partition('@')
    def f(T):
        if how == "own" or style == "Bare engine": m = dict(ORIG[style](deep(5)(4) if T == 4 else T))
        elif T == 1: m = dict(ORIG[style](1), **FORM.get(style, {}))
        else: m = dict(ORIG[style](deep(int(how) if how else DEPTH[T])(T)))
        if side: m['seals'] = (old if side == 'old' else new)(T)
        for x in mods:
            k, v = x.split('=', 1); lo = '12345'
            if '@' in k: k, lo = k.split('@')
            if str(T) in lo: m['seals'][k] = eval(v, dict(T=T, C=C, h=(T+1)//2, H=.8 if MODE == 'solo' else .5))
        return m
    return style, f
SOLO = {'Pair': [('std', 0)] * 2, 'Elite': [('elite', 0)], 'Mixed': [('std', 0), ('mob', 0, '', 4)]}
EASE = {1: 1.4, 2: 1.35, 3: 1.2, 4: 1.15, 5: 1.05}
def solo(T, e, name, N):
    b.CLASH[0] = True; random.seed(str((T, e, name))); won = 0; style = b.HOME.get(name)
    for i in range(N):
        p = list(b.PATHS)[i % 4]
        c = b.pc(p, T, b.dressed(p, style), b.BUILDS[name](T)); c.team = [c]
        c.HP = c.maxHP = c.maxHP + 6; c.F = min(10, c.F + 4)
        foes = [b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in SOLO[e]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
            if f.name == 'elite': f.turns = 1
            if f.mob is None: f.HP = f.maxHP = max(1, round(f.HP * EASE[T]))
        won += b.fight_b([c], foes, b.TUNED, 30)[1] is True
    return won / N
def four(T, e, name, N):
    """A whole party that learned it, in four different styles; name's style part is ignored."""
    b.CLASH[0] = True; random.seed(str((T, e, name))); d = random.Random(f'{T}{e}'); won = 0
    for _ in range(N):
        ss = d.sample(STYLES[1:], 4); pcs = []
        for p, s in zip(b.PATHS, ss):
            n = name.replace('ALL', s); _, f = make(n)
            pcs.append(b.pc(p, T, b.dressed(p, next(k for k, w in b.STYLES.items() if s in w)), f(T)))
        for p in pcs: p.team = pcs
        foes = [b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in b.MIXED[e]]
        for f in foes: f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        won += b.fight_b(pcs, foes, b.TUNED)[1] is True
    return won / N
def cell(j):
    b.BUSY[0] = BUSY; b.STAT.clear(); T, e, n, N = j
    w = dict(solo=solo, four=four).get(MODE, lambda T, e, n, N: b.mixed_cell((T, e, n, N, False)))(T, e, n, N)
    return w, b.STAT['answers'] / N, b.STAT['whole'] / N
if __name__ == '__main__':
    N = int(sys.argv[1]); TI = [int(x) for x in arg('t', '12345')]
    F = list(SOLO) if MODE == 'solo' else list(b.MIXED)
    vs = sys.argv[2].split(';')   # variants with ALL for the style
    names = {}
    for v in vs:
        for s in (['ALL'] if MODE == 'four' else STYLES if 'all' in sys.argv else STYLES[1:]):
            n = v.replace('ALL', s) + (' ' if s != 'ALL' else ''); names[v, s] = n
            if s != 'ALL':
                b.BUILDS[n] = None
    for n in list(names.values()):
        if 'ALL' in n: continue
        s, f = make(n); b.BUILDS[n] = f; b.HOME[n] = next((k for k, w in b.STYLES.items() if s in w), None)
    jobs = list({(T, e, n, N) for T in TI for n in names.values() for e in F})
    with Pool() as p: res = dict(zip(jobs, p.map(cell, jobs, 1)))
    ss = [s for (v, s) in names if v == vs[0]]
    ALLS = ss
    W = lambda T, v, s, i=0: st.mean(res[T, e, names[v, s], N][i] for e in F)
    print(MODE, 'busy', BUSY, 'N', N, 'mean wins over styles; first row is the baseline')
    for v in vs:
        print(f'{v:44s}' + ' '.join(f"{100*st.mean(W(T, v, s) for s in (FORM if T == 1 and MODE != 'four' else ss)):6.1f}" for T in TI) + ' | gain ' +
              ' '.join(f"{100*st.mean(W(T, v, s)-W(T, vs[0], s) for s in (FORM if T == 1 and MODE != 'four' else ss)):+5.1f}" for T in TI) + ' | answers ' + ' '.join(f"{st.mean(W(T, v, s, 1) for s in ss):.1f}" for T in TI) + ' | capstone ' + ' '.join(f"{st.mean(W(T, v, s, 2) for s in ss):.2f}" for T in TI))
    if 'by' in sys.argv:
        for s in ss:
            for v in vs[1:]:
                print(f'   {s:22s} {v:36s}' + ' '.join(f"{100*(W(T, v, s)-W(T, vs[0], s)):+6.1f}" for T in TI))
