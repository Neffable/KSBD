"""Murderous Blade, before and after the rework of 29 December 2026 (playtest.md, "Murderous Blade, reworked").

Each branch is played to its keystone, and at Tier V it adds a few nodes from the rest of the
tree. In a party: one fighter with three of the other styles, as in `builds.py styles`. Alone:
one fighter against an elite, two standard foes, or a standard foe and a mob. Anyone can Declare,
as in sword_law.py, so don't compare with the older tables.

Run: python3 murderous_blade.py [N] [tiers] [party|alone|both]     (N = 2000 takes about a minute on 4 cores)
Not played: positions (a foe or an ally is at Close about as often as not), Killer's Appetite,
Red Haze, Bloodhound, feeding at rests, and the capstone unless you ask for it: `capstone`.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b

ADD = ('edge', 'hp_t', 'pen', 'drop_flame')


def tree(T, *nodes):
    """nodes: (from Tier, what it gives). Keys that start with h. are the weapon's own (builds.py, m['hunger'])."""
    m = {'hunger': {}}
    for tier, gives in nodes:
        for k, v in gives.items() if T >= tier else ():
            if k.startswith('h.'):
                m['hunger'][k[2:]] = v
            else:
                m[k] = m.get(k, 0) + v if k in ADD else v
    return m


def H(**k):
    return {'h.' + q: v for q, v in k.items()}


def before(T, branch):
    form = (1, H(start=0, drink=T + 1, floor=0, leash=0, meal=1))
    return tree(T, form, *{
        # Taste, Red Mouth; Drink the Fire, Soul Draw; Sip the Flame, Deep Cut; Fading Flame, Soul Hoard; Scent of Blood, Frenzy, Starve the Blade
        'Drain': [(1, dict(hit_flame=1, **H(vig=1))), (2, dict(drop_flame=3, **H(soul=1))), (3, dict(hit_flame=T, **H(sip=2))), (4, H(hoard=1, ally=.5)),
                  (5, dict(bloodied_hit=1, frenzy=2, frenzy_max=2, **H(start=1)))],
        # Scent of Blood; Frenzy, Starve the Blade; Choke on It, Feed Now, Loose the Leash; Never Sated; Always Hungrier, Taste, Red Mouth
        'Hunger': [(1, dict(bloodied_hit=1)), (2, dict(frenzy=2, frenzy_max=2, **H(start=1))), (3, dict(choke=True, feed_now=True, **H(leash=2))),
                   (4, H(floor=1, sated=1)), (5, dict(hit_flame=1, **H(again=1, vig=1)))],
        # Blood Price, Bargain in Red; Cheaper Blood, Borrowed Blood; Hundred Hells, Name Spoken in Whispers; Thirsting Steel; Taste, Drink the Fire, Red Mouth
        'The Bargain': [(1, dict(bloodied_flame=2, **H(price=1))), (2, H(cheap=1, borrowed=1)), (3, H(hells=1, whisper=1)), (4, H(thirst=2, thirst_foe=1)),
                        (5, dict(hit_flame=1, drop_flame=3, **H(vig=1)))]}[branch])


def after(T, branch):
    D = T + 1  # a drink
    form = (1, H(tick=1, start=0, drink=D, floor=0, leash=0, meal=1, per=2))
    return tree(T, form, *{
        'Drain': [(1, H(taste=D, vig=D)), (2, H(soul=1, meal=2)), (3, H(sip=D, deep=D, deep_cost=2, hoard=1)), (4, H(ally=.5, soul=99)),
                  (5, dict(bloodied_hit=1, **H(per=3, ally=.9)))],
        'Hunger': [(1, dict(bloodied_hit=1)), (2, H(per=3, start=2)), (3, dict(feed_now=True, **H(bleed=1, leash=2))), (4, H(floor=1, sated='free')),
                   (5, H(whole=1, taste=D, vig=D))],
        'The Bargain': [(1, H(price=1, bargain=1)), (2, H(cheap=1, borrowed=1)), (3, H(feed=1, hells=1, whisper=1)), (4, H(thirst=2, thirst_foe=1)),
                        (5, H(taste=D, vig=D, meal=2))]}[branch])


NAMES = []
for _br in ('Drain', 'Hunger', 'The Bargain'):
    for _era, _f in (('before', before), ('after', after), ('after, capstone', after)):
        _n = f'Murderous Blade, {_br}, {_era}'
        if _f is before or 'capstone' in sys.argv or 'capstone' not in _era:
            NAMES.append(_n)

        def _make(T, f=_f, br=_br, cap='capstone' in _era):
            m = f(T, br)
            if cap and T >= 5:
                m['hunger']['feast'] = True
            return m
        b.BUILDS[_n], b.HOME[_n] = _make, 'Murderous Blade'

ALONE = {'Duel': [('elite', 0)], 'Pair': [('std', 0)] * 2, 'Pack': [('std', 0), ('mob', 0, '', 4)]}


def alone(job):
    """How often one fighter wins. Lone Hero (combat.md): 6 more HP, 4 more Flame, and foes at their printed numbers."""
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
    return alone(job) if job[1] in ALONE else b.mixed_cell(job)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != 'capstone']
    N = int(args[0]) if args else 2000
    tiers = [int(t) for t in (args[1] if len(args) > 1 else '12345')]
    which = args[2] if len(args) > 2 else 'both'
    kinds = [(k, list(e)) for k, e in (('party', b.MIXED), ('alone', ALONE)) if which in (k, 'both')]
    names = ['Bare engine'] + NAMES
    jobs = [(T, e, n, N, False) for _, es in kinds for T in tiers for n in names for e in es]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    for kind, es in kinds:
        print(f"{'wins in 100, ' + kind + ': ' + '/'.join(es):46s}" + ''.join(f'{"T" + str(T):>6s}' for T in tiers))
        for n in names:
            print(f'{n:46s}' + ''.join(f'{100 * st.mean(won[T, e, n, N, False] for e in es):6.0f}' for T in tiers))
