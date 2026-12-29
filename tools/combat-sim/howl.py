"""Howl of the Cursed, before and after the tidy-up of 29 December 2026 (playtest.md, "Howl of the Cursed, tidied up").

Each branch is played to its keystone, and at Tier V it adds a few nodes from the rest of the tree.
In a party: one fighter with three of the other styles, as in `builds.py styles`. Alone: one fighter
on the Lone Hero rules. Anyone can Declare, so don't compare with the older tables.

Run: python3 howl.py [N] [tiers] [party|alone|both] [names] [branch]
     names, split by "/": before, after, "after, miss costs nothing", "after, always savage",
     "before, you win", "before, beast wins", "after, new win", "after, new beast" (the capstone), or one
     changed number, such as "x raw3" (the list is below).
     N = 5000 with nothing else takes about 5 minutes on 4 cores; N = 1500 with one Tier about 20 seconds.
Not played: positions (a foe or a friend is at Close about as often as not), pushes and throws, Prone,
Pounce, Shrug Off the Spears, Eat Like a Beast, Breathe First, Second Skin, Half-Changed, On My Terms,
The Beast Learns, Fever and Turn on Them.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b


def W(T, *nodes):
    m = dict(hide=3, edge=1)
    for tier, gives in nodes:
        if T >= tier:
            m.update(gives)
    return dict(howl=m)


def before(T, br):
    # Beast: Claws, Thick Pelt; Feed, Pounce; Maul, Flesh Knits, Cornered; Bigger Than the Door; then Leash I-II
    return W(T, *{
        'Beast': [(1, dict(pelt=2)), (2, dict(feed=1)), (3, dict(maul=2, knit=1, cornered=1)), (4, dict(hide=4, door=1)), (5, dict(hold=1, name=2, back=1))],
        'Leash': [(1, dict(hold=1, name=2)), (2, dict(back=1, eyes=1)), (3, dict(wake=2)), (4, dict(named=1)), (5, dict(pelt=2, feed=1))],
        'Curse': [(1, dict(call=1, answer=0, thorns=1, look=1)), (2, dict(bitten=0, bite=1, call=2, answer=1)), (3, dict(bitten=2, old_fear=1)), (4, dict(pack=1)), (5, dict(pelt=2, feed=1))],
    }[br])


def after(T, br, **k):
    raw, name = k.get('raw', 2), k.get('name', 2)
    thorns, bm, pd = k.get('thorns', 'late'), k.get('bm', 1), k.get('pd', .5)
    pelt = {'pelt': T + k.get('pelt', 1)}
    return W(T, *{
        'Beast': [(1, pelt), (2, dict(feed=1)), (3, dict(maul=2, raw=raw, cornered=1)), (4, dict(claw=k.get('claw', 1), door=1)), (5, dict(hold=1, call_name=name, back=k.get('back', 2)))],
        'Leash': [(1, dict(hold=1, call_name=name)), (2, dict(back=k.get('back', 2), eyes=1)), (3, dict(wake=2)), (4, dict(named=1)), (5, dict(feed=1, **pelt))],
        'Curse': [(1, dict(call=1, answer=0, thorns=thorns)), (2, dict(bite_mend=bm, bite=1, call=2, answer=1, self_howl=k.get('sh', 'one'), rehowl=k.get('rh', 1))), (3, dict(bitten=2, old_fear=1)), (4, dict(pack=1, pack_dmg=pd)), (5, dict(feed=1, **pelt))],
    }[br])


def add(name, f):
    def make(T):
        m = f(T)
        return m
    b.BUILDS[name], b.HOME[name] = make, 'Howl of the Cursed'
    NAMES.append(name)


def moon(f, **k):
    def make(T):
        m = f(T)
        if T >= 5:
            m['howl'].update(k)
        return m
    return make


NAMES = []
for _b in ('Beast', 'Leash', 'Curse'):
    add(f'{_b}, before', lambda T, x=_b: before(T, x))
    add(f'{_b}, after', lambda T, x=_b: after(T, x))
    for _n, _k in (('raw1', dict(raw=1)), ('raw3', dict(raw=3)), ('raw0', dict(raw=0)), ('noclaw', dict(claw=0)), ('pelt0', dict(pelt=0)),
                   ('name0', dict(name=0)), ('name1', dict(name=1)), ('name3', dict(name=3)), ('back2', dict(back=2)),
                   ('thorn1', dict(thorns=1)), ('thornT', dict(thorns='tier')), ('bm0', dict(bm=.01)), ('bm.5', dict(bm=.5)), ('pdA', dict(pd='armor')), ('pd.5', dict(pd=.5)), ('pd0', dict(pd=0)), ('sh0', dict(sh=0)), ('one', dict(sh='one')), ('hide', dict(sh='hide')), ('one1', dict(sh='one', thorns=1)), ('hide.5', dict(sh='hide', bm=.5)), ('one.5', dict(sh='one', bm=.5)), ('rh0', dict(rh=0)), ('pelt-T', dict(pelt=-3)), ('raw3name3', dict(raw=3, name=3, back=2)), ('back2name3', dict(name=3, back=2))):
        add(f'{_b}, x {_n}', lambda T, x=_b, k=_k: after(T, x, **k))
    for _e, _f in (('before', before), ('after', after)):
        for _n, _k in (('miss costs nothing', dict(free_miss=1)), ('you win', dict(tame=1, edge=2)), ('beast wins', dict(double=1, lost=1, named=0)), ('new win', dict(tame=1, edge=3)), ('new beast', dict(double=1.5, lost=1, named=0)), ('beast wins, one Hide', dict(lost=1, named=0)), ('you win 3', dict(tame=1, edge=3)), ('beast wins 1.5', dict(double=1.5, lost=1, named=0)), ('always savage', dict(lost=1, named=0)),
                       ('tame', dict(tame=1))):
            add(f'{_b}, {_e}, {_n}', (lambda T, x=_b, f=_f, k=_k: (lambda m: (m['howl'].update(k), m)[1])(f(T, x))) if _n.startswith(('miss', 'tame', 'always')) else moon(lambda T, x=_b, f=_f: f(T, x), **_k))

ALONE = {'Duel': [('elite', 0)], 'Pair': [('std', 0)] * 2, 'Pack': [('std', 0), ('mob', 0, '', 4)]}


def alone(job):
    T, e, name, N, _ = job
    random.seed(str(job))
    b.CLASH[0] = True
    won = 0
    for i in range(N):
        path = list(b.PATHS)[i % 4]
        c = b.pc(path, T, b.dressed(path, b.HOME.get(name)), b.BUILDS[name](T))
        c.HP = c.maxHP = c.maxHP + 6
        c.F = min(10, c.F + 4)
        c.team = [c]
        foes = [b.foe(x[0], T + x[1], b.TUNED, *x[2:]) for x in ALONE[e]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
            if f.mob is None:
                f.turns = 1
        won += b.fight_b([c], foes, b.TUNED)[1] is True
    return won / N


def cell(job):
    b.DECLARE[0] = True
    b.STAT.clear()
    r = alone(job) if job[1] in ALONE else b.mixed_cell(job)
    return r, dict(b.STAT)


if __name__ == '__main__':
    args = sys.argv[1:]
    N = int(args[0]) if args else 2000
    tiers = [int(t) for t in (args[1] if len(args) > 1 else '12345')]
    which = args[2] if len(args) > 2 else 'both'
    want = args[3].split('/') if len(args) > 3 else ['before', 'after']
    kinds = [(k, list(e)) for k, e in (('party', b.MIXED), ('alone', ALONE)) if which in (k, 'both')]
    names = ['Bare engine'] + [n for n in NAMES if any(n == w or n.endswith(', ' + w) for w in want)]
    names = [n for n in names if n != 'Bare engine'] if 'nobare' in args else names
    names = [n for n in names if len(args) < 5 or n.startswith(args[4])]
    jobs = [(T, e, n, N, False) for _, es in kinds for T in tiers for n in names for e in es]
    with Pool() as pool:
        out = dict(zip(jobs, pool.map(cell, jobs, 1)))
    for kind, es in kinds:
        print(f"{'wins in 100, ' + kind + ': ' + '/'.join(es):46s}" + ''.join(f'{"T" + str(T):>6s}' for T in tiers) + '   mean | savage misses a fight')
        for n in names:
            w = [100 * st.mean(out[T, e, n, N, False][0] for e in es) for T in tiers]
            l = [sum(out[T, e, n, N, False][1].get('lash', 0) for e in es) / N / len(es) for T in tiers]
            print(f'{n:46s}' + ''.join(f'{x:6.1f}' for x in w) + f'{st.mean(w):7.1f} |' + ''.join(f'{x:5.2f}' for x in l), flush=True)
