"""Relics in the mock fights (docs/rules/relics.md, relic-catalogue.md).

Each sample relic is reduced to the parts of its powers the tree-build engine
(builds.py) can play: flat numbers, once-a-fight Waves and double hits, free
Sweeps, saves from a killing blow, gambits that leave a status, and the
interrupts that make one Strike a round worse. A relic gambit is played once a fight (the engine's simple
player would otherwise spend its Flame on it every turn and never Strike), and
where even that loses, the cell keeps the plan without it, since a player who
sees a gambit not paying off stops using it. Against a Legend, which has a turn
per character, a one-turn status is spent almost at once. One character (the Iron one)
carries the relic with every power up to the party's Tier awake; the other
three are bare. That is compared with the same party where the bearer has a
plain relic weapon (+1 damage) and no powers, and with one character of a style
build (builds.py's mixed rows), since a relic's whole list is meant to be worth
about as much as the same number of tree nodes.

Out-of-combat powers, Halo, spells, Debt, devils/angels-only riders, field
features and once-a-story legend powers are left out, as in builds.py.

Run: python3 tools/combat-sim/relics.py            (every sample relic)
     python3 tools/combat-sim/relics.py materials  (material traits, attunement cost)
     python3 tools/combat-sim/relics.py fixes      (the two outliers, before and after)
"""
import statistics as st
import sys

import builds as B
from sim import PATHS, TUNED, ENCOUNTERS, foe

PICK = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']


def W(T):  # a relic weapon: +1 damage on top of its size
    return dict(edge=1)


# name: (great relic?, mods(T)). Powers above Tier III only on great relics.
RELICS = {
    'An iron feather nail': (False, lambda T: dict(hp_t=1, not_yet=(T >= 2) + (T >= 3))),
    'A Universal War standard': (True, lambda T: dict(W(T), ally_flame0=1, wave_once=T >= 4)),
    "The Wall's tower shield": (True, lambda T: dict(W(T), armor=1 if T >= 5 else 0)),
    "A boss's signet ring": (False, lambda T: {}),
    # Maybe Cut: the target chooses, so the GM picks Exposed over taking the damage twice
    'A broken heirloom blade': (True, lambda T: dict(W(T), maybe_cut='exposed' if T >= 2 else None, wave_once=T >= 4)),
    'A plain jian with a long name': (False, lambda T: dict(W(T), press_miss_flame=1, first=T if T >= 3 else 0)),
    'A puresilver pistol': (False, lambda T: dict(W(T), gambit=(3, 'Exposed', 1) if T >= 2 else None)),
    'A Shadeside needle': (False, lambda T: dict(W(T), gambit=(3, 'Vulnerable', 1) if T >= 3 else None)),
    'A two-faced coin': (False, lambda T: dict(paradox=T >= 2, stun_once=False)),
    'An iron begging bowl': (False, lambda T: {'def': 1, 'gambit': (2, 'Dazed', 1) if T >= 2 else None, 'curse_first': T >= 2}),
    "A teacher's staff of notches": (True, lambda T: dict(W(T), gambit=(2, 'Weakened', 1) if T >= 2 else None)),
    'A fan of red paper': (True, lambda T: dict(W(T), wave_once=T >= 3)),
    'A shard of the listening skull': (True, lambda T: dict(armor_bloodied=1 if T >= 3 else 0, noguard_once=T >= 4,
                                                            edge=1 if T >= 5 else 0, guard=1 if T >= 5 else 0)),
    'A gourd that is never empty': (False, lambda T: dict(flame0=1, curse_first=True, zero_def=T >= 2, noguard_once=T >= 3)),
    'Thorn-plate': (True, lambda T: dict(guard=1, armor=1 if T >= 5 else 0)),
    "A Root Knight's halo-ring": (True, lambda T: dict(ash=1 if T >= 2 else 0, guard=1 if T >= 5 else 0)),
    'A gang coat that says EVIL': (False, lambda T: dict(guard=1, drop_flame=1 if T >= 2 else 0)),
    'The Holy Ledger': (True, lambda T: dict(books=2, foreclose=T >= 4)),
    "A Gun Witch's pair": (True, lambda T: dict(W(T), press15_flame=1, wave_once=T >= 4, **({'edge': 2} if T >= 5 else {}))),
    "A stoker's Everflame lamp": (False, lambda T: dict(gambit=(3, 'Dazed', 1) if T >= 2 else None, gambit_dmg=2)),
    # December 2026: with Pull Every Needle (twice a fight) both Sweeps deal half damage
    'A devil-bound chain': (False, lambda T: dict(W(T), free_sweep=(T >= 2) + (T >= 3), sweep_half='all' if T >= 3 else None)),
    'A chain-blade of the Count': (False, lambda T: dict(W(T), pen=1, gambit=(3, 'Vulnerable', 1) if T >= 2 else None)),
    'A crown of grave-iron': (True, lambda T: dict(already_dead=1 if T >= 2 else 0, hp_t=2 if T >= 5 else 0)),
    'A veil of the Eye Revealed': (False, lambda T: dict(gambit=(3, 'Exposed', 1) if T >= 2 else None, stun_once=T >= 3)),
}
NOT_MODELLED = ['A halo-glass lantern (Halo)', 'A mirror of turning (spells and ranged foes)', 'A stick of white chalk (field)',
                'A contract pen (Debt)', 'A Peregrine bell (statuses on allies)', 'The comb of Prim (Pacified, hazards)']


def run(T, enc, mods, N, allies=None):
    if mods.get('gambit'):
        mods = dict(mods, gambit_max=1)  # a relic gambit is played once, as an opener: spamming it starves the Strikes
    w = 0
    for _ in range(N):
        pcs = [B.pc(p, T, TUNED, mods if i == 0 else (allies or {})) for i, p in enumerate(PATHS)]
        if mods.get('ally_flame0'):
            pcs[1].F += mods['ally_flame0']  # Rally to the Banner: one ally within Short
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in enc]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        w += B.fight_b(pcs, foes, TUNED)[1] is True
    return w / N


def row(name, mods_fn, Ts=(3, 5), N=2000):
    out = []
    for T in Ts:
        m = mods_fn(T)
        m = {k: v for k, v in m.items() if v}
        cells = [run(T, ENCOUNTERS[e], m, N) for e in PICK]
        if m.get('gambit'):  # a player who sees the gambit not paying off doesn't use it: keep the better plan
            m2 = {k: v for k, v in m.items() if k != 'gambit'}
            cells = [max(c, run(T, ENCOUNTERS[e], m2, N)) for c, e in zip(cells, PICK)]
        out.append(cells)
    return out


def show(name, cells, base):
    txt = ' | '.join(' '.join(f'{c:4.0%}' for c in cs) for cs in cells)
    delta = st.mean(c - b for cs, bs in zip(cells, base) for c, b in zip(cs, bs))
    print(f'{name:34s} {txt}   {delta:+5.0%}')


if __name__ == '__main__':
    print(f'{"":34s} T3: ' + ' / '.join(p.split(':')[0] for p in PICK) + '  |  T5: same   (mean change vs a plain relic weapon)')
    base = row('plain', W)
    show('Bare engine (no relic)', row('bare', lambda T: {}), base)
    show('Plain relic weapon (+1 damage)', base, base)
    if sys.argv[1:] == ['materials']:
        mats = {
            'Devil-bound (2 Flame when bloodied)': lambda T: dict(W(T), bloodied_flame=2),
            'War-relic (+1 vs higher Tier)': lambda T: dict(W(T), higher_dmg=1),
            'Angel-stuff, old (+1 boon on all attacks), all foes devils': lambda T: dict(W(T), boon=1),
            'Angel-stuff (+1 boon on Presses), all foes devils': lambda T: dict(W(T), press_boon=1),
        }
        for n, f in mats.items():
            show(n, row(n, f), base)
        # the attunement cost: each relic beyond the first costs 1 starting Flame
        two = lambda T: dict(W(T), maybe_cut='exposed' if T >= 2 else None, wave_once=T >= 4, not_yet=(T >= 2) + (T >= 3), hp_t=1)
        show('Heirloom blade + feather nail, free', row('2', two), base)
        show('  ... with -1 starting Flame', row('2c', lambda T: dict(two(T), flame0=-1)), base)
        sys.exit()
    if sys.argv[1:] == ['fixes']:
        for n, f in {'heirloom, foe always takes it twice': lambda T: dict(W(T), double_once=T >= 2, wave_once=T >= 4),
                     'heirloom, GM picks (Exposed)': lambda T: dict(W(T), maybe_cut='exposed', wave_once=T >= 4),
                     'chain, before (full damage twice)': lambda T: dict(W(T), free_sweep=(T >= 2) + (T >= 3)),
                     'chain, 2nd Sweep half': lambda T: dict(W(T), free_sweep=(T >= 2) + (T >= 3), sweep_half=True),
                     'chain, wager Tier+1': lambda T: dict(W(T), free_sweep=(T >= 2) + (T >= 3), sweep_wager=1),
                     'chain, Tier+1 and 2nd half': lambda T: dict(W(T), free_sweep=(T >= 2) + (T >= 3), sweep_wager=1, sweep_half=True),
                     }.items():
            show(n, row(n, f), base)
        sys.exit()
    for name, (great, fn) in RELICS.items():
        show(name + (' *' if great else ''), row(name, fn), base)
    print('  * great relic.  Not modelled:', '; '.join(NOT_MODELLED))
    print('  For scale, one character of a style build (builds.py mixed rows):')
    for b in ('Pankrash', 'Shadow Arts', 'Pilgrim Fist, pilgrim'):
        show('  ' + b, row(b, B.BUILDS[b]), base)
