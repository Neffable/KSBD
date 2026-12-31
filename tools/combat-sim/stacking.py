"""Bonuses from two styles add up (since 31 December 2026): one style against the same XP spent on two or three, in table.py's fights.

python3 tools/combat-sim/stacking.py N [t=2345] [hard] [old: the old rule too] [@words,for some mixes] [cap=N: no more than N always-on damage from the other styles]

Each main style is bought from its own script's plans with the XP the second style leaves it. "old rule" is the same mix with the
second style's extra damage taken off, which is what the main style's bigger bonus used to do to it (about right: a winded Pattram
fighter kept it).

Taken as better than they are: No Going Back works from the first Strike and costs 2 Flame at the start (its Press gives none).
Wisdom's damage lands on one Strike a fight. Not played: everything the other scripts leave out.
"""
import statistics as st, sys
ARGV, sys.argv = sys.argv, sys.argv[:1]
from multiprocessing import Pool
import same_xp, builds as b, pilgrim as p, diamond_soul as ds, sword_swings as law, pattram_oak as oak, blade_heart as heart, howl_moon as moon
sys.argv = ARGV
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')
EXTRA = ('edge', 'hungry_edge', 'bloodied_dmg', 'fearless', 'line', 'declared', 'first')

CUT = dict(CL=(1,''), EI=(1,''), BR=(1,''), AN=(2,'CL'), TG=(2,'CL'), DM=(3,'CL'), AB=(3,'TG'), GM=(3,'TG'), HS=(1,''), AF=(2,'HS'), LC=(3,'AF'), ME=(4,'DM GM'), US=(4,'ME'))
def cutting(g, T, new=True):
    h = lambda n: n in g
    m = dict(pen=1, line=(1 + h('AB')) * h('CL'), draw_cut=True, declared=(T + 1) // 2 * h('AN'), under=2 * h('TG') + h('GM'), press_aim=4 * h('DM'))
    if h('BR'): m['first_boon'] = 1
    if h('ME'): m['cut_twice'] = True
    if h('LC'): m['life_cut'] = True
    return m
def cut_buy(order, cap):
    got, spent = [], 3
    for T in XP:
        while T <= cap[0]:
            n = next((n for n in order if n not in got and CUT[n][0] <= T and (not CUT[n][1] or set(CUT[n][1].split()) & set(got))), None)
            c = n and CUT[n][0] + 2 + 2 * (n == 'ME')
            if n is None or spent + c > cap[1]: break
            got.append(n); spent += c
    return got

def bought(mod, order, T, xp, *a):
    """What this order buys by Tier T with xp in all: the script's own buy(), with its purse changed."""
    keep = dict(mod.XP); mod.XP.clear(); mod.XP.update({t: min(keep[t], xp) for t in keep if t <= T})
    try: return set(mod.buy(order, *a)[T][0])
    finally: mod.XP.clear(); mod.XP.update(keep)
HOMES = {}
for n, o in law.NEW.items(): HOMES['Sword Law, ' + n] = ('Sword Law', lambda T, xp, o=o: law.make(bought(law, o.split(), T, xp, True), T, True))
for n, o in oak.NEW.items(): HOMES['Pattram, ' + n] = ('Pattram Sword Hand', lambda T, xp, o=o: oak.make(bought(same_xp, o.split(), T, xp, oak.N_, oak.KEY), T, True))
for n, o in heart.NEW.items(): HOMES['Murderous, ' + n] = ('Murderous Blade', lambda T, xp, o=o: heart.make(bought(heart, o.split(), T, xp, heart.N_), T, True))
for n, o in moon.NEW.items(): HOMES['Howl, ' + n] = ('Howl of the Cursed', lambda T, xp, o=o: moon.make(bought(moon, o.split(), T, xp, moon.N_), T, True, 'win'))
for n, o in {'one cut': 'CL EI AN DM TG AB GM ME US BR HS AF LC', 'then live': 'CL AN BR DM ME US HS AF LC TG AB GM EI'}.items():
    HOMES['Cutting, ' + n] = ('The Art of Cutting', lambda T, xp, o=o: cutting(cut_buy(o.split(), (T, xp)), T))

# the second style: what it costs with its Form, from which Tier, and what it gives. Weapon: B(laded), U(narmed), * (any)
DIP = {
    'Law 6': (6, 1, 'B', lambda T: dict(edge=1)),                                              # Naked Instrument
    'Law 19': (19, 3, 'B', lambda T: dict(edge=1, bleeds='first', hungry_edge=2, fearless='all')),  # + Crowd Is a Wall, Hungry for Blood, Blade Without Fear
    'Law 29': (29, 3, 'B', lambda T: dict(edge=1, bleeds='first', hungry_edge=2, fearless='all', split=2, bloodied_dmg=2)),  # + Splitting Blow, Soaked with Death
    'Cut 6': (6, 1, 'B', lambda T: dict(line=1)),                                              # Clean Line
    'Cut 10': (10, 2, 'B', lambda T: dict(line=1, declared=(T + 1) // 2)),                     # + All or Nothing
    'Cut 13': (13, 2, 'B', lambda T: dict(line=1, declared=(T + 1) // 2, first_boon=1)),       # + Blade at Rest
    'Fire 3': (3, 1, 'U', lambda T: dict(edge=3, furnace=dict(fuel=4, meals=3, carried=True))),  # Kindled Flesh, carried in
    'Doctor 10': (10, 2, '*', lambda T: dict(edge=3, flame0=-2)),                              # Blood Runs Backward, No Going Back
    'Doctor 15': (15, 3, '*', lambda T: dict(edge=3, flame0=-2, pen=2)),                       # + Doctor's Knowledge
    'Wise 6': (6, 1, '*', lambda T: dict(first_boon=1, first=T if T >= 3 else 0)),             # Wisdom
    'Scent 6': (6, 1, '*', lambda T: dict(bloodied_hit=1)),                                    # Scent of Blood
    'Centipede 6': (6, 1, 'B', lambda T: dict(edge=1)),                                        # Centipede Grip, with a light weapon
}
MIXES = [('Law 6',), ('Law 19',), ('Law 29',), ('Cut 6',), ('Cut 10',), ('Fire 3',), ('Doctor 10',), ('Doctor 15',), ('Wise 6',), ('Scent 6',),
         ('Fire 3', 'Doctor 10'), ('Fire 3', 'Doctor 15'), ('Law 6', 'Fire 3'), ('Law 6', 'Cut 10'), ('Law 19', 'Cut 10'), ('Law 19', 'Fire 3'), ('Law 19', 'Doctor 10'), ('Cut 10', 'Doctor 10'),
         ('Cut 10', 'Doctor 15'), ('Law 6', 'Cut 10', 'Doctor 10'), ('Law 6', 'Fire 3', 'Doctor 10'), ('Law 6', 'Cut 10', 'Fire 3', 'Doctor 10'), ('Law 6', 'Cut 6', 'Fire 3', 'Centipede 6')]
OWN = {'Sword Law': 'Law', 'The Art of Cutting': 'Cut'}
HELD = {'Sword Law': 'B', 'Pattram Sword Hand': 'BU', 'Murderous Blade': 'B', 'The Art of Cutting': 'B', 'Howl of the Cursed': 'U'}
def fits(style, mix): return not any(d.split()[0] == OWN.get(style) or DIP[d][2] not in HELD[style] + '*' for d in mix)
def add(m, ds_, T, old):
    m, extra = dict(m), 0
    for d in ds_:
        g = dict(DIP[d][3](T))
        if old: g = {k: v for k, v in g.items() if k not in EXTRA}
        if 'cap' in OPT and 'edge' in g: g['edge'], extra = min(g['edge'], max(0, int(OPT['cap']) - extra)), extra + g['edge']
        for k, v in g.items():
            if k in ('bleeds', 'fearless', 'furnace'): m.setdefault(k, v)
            elif k == 'split': m[k] = max(m.get(k, 0), v)
            else: m[k] = m.get(k, 0) + v
    return m
def name(h, mix, old=False): return h + ''.join(' + ' + d for d in mix) + (' (old rule)' if old else '')
def register():
    for h, (style, make) in HOMES.items():
        for mix in [()] + [m for m in MIXES if fits(style, m)]:
            for old in (False, True) if mix else (False,):
                n = name(h, mix, old)
                b.BUILDS[n] = lambda T, make=make, mix=mix, old=old: add(make(T, XP[T] - sum(DIP[d][0] for d in mix if DIP[d][1] <= T)), [d for d in mix if DIP[d][1] <= T], T, old)
                b.HOME[n] = style
register()
def affordable(mix, T): return sum(DIP[d][0] for d in mix) <= XP[T] - 6 and all(DIP[d][1] <= T for d in mix)
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 400); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '2345')]
    only = next((a[1:].split(',') for a in sys.argv if a[0] == '@'), [''])
    F = dict(party=b.MIXED, alone=ds.SOLO)
    if 'hard' in sys.argv:  # fights nobody wins every time, to tell builds apart at Tiers IV and V
        b.MIXED = F['party'] = {'Four elites': [('elite', 0)] * 4 + [('std', 0)] * 3, 'A Legend and two elites': [('legend', 0), ('elite', 0), ('elite', 0), ('std', 0)]}
        ds.SOLO = F['alone'] = {'Elite and one more': [('elite', 0), ('std', 0)], 'Two elites': [('elite', 0)] * 2}
    def play(rows, n):
        jobs = [(m, T, e, x, n) for m, T, x in rows for e in F[m]]
        won = dict(zip(jobs, pool.map(p.cell, jobs, 4)))
        return {(m, T, x): 100 * st.mean(won[m, T, e, x, n] for e in F[m]) for m, T, x in rows}
    cols = [(m, T) for m in F for T in tiers]
    mixes = [(s, mix, old) for s in HELD for mix in [()] + [m for m in MIXES if fits(s, m)] for old in ((False, True) if mix and 'old' in sys.argv else (False,)) if not mix or any(o in name(s, mix) for o in only)]
    with Pool() as pool:
        # each style's two best plans here, then the better of the two for each mix; every pick is measured again on new fights, so luck doesn't count twice
        first = play([(m, T, h) for m, T in cols for h in HOMES], max(60, N // 4))
        two = {(m, T, s): sorted((h for h in HOMES if HOMES[h][0] == s), key=lambda h: -first[m, T, h])[:2] for m, T in cols for s in HELD}
        rows = {(m, T, x): [name(h, x[1], x[2]) for h in two[m, T, x[0]]] for m, T in cols for x in mixes if affordable(x[1], T)}
        again = play([(m, T, n) for (m, T, x), ns in rows.items() for n in ns], N // 2)
        best = {k: max(ns, key=lambda n: again[k[0], k[1], n]) for k, ns in rows.items()}
        last = play(list({(k[0], k[1], n) for k, n in best.items()}) + [(m, T, 'Ki Rata, dodging') for m, T in cols], N)
    print(f'{"wins in 100, the same XP":62s}' + ''.join(f'{m[:5] + str(T):>8s}' for m, T in cols))
    for x in mixes: print(f'{name(*x):62s}' + ''.join(f'{last[m, T, best[m, T, x]]:8.1f}' if (m, T, x) in best else ' ' * 8 for m, T in cols), flush=True)
    print(f'{"Ki Rata":62s}' + ''.join(f'{last[m, T, "Ki Rata, dodging"]:8.1f}' for m, T in cols))
