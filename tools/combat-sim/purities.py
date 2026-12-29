"""Twenty Five Purities Path, before and after the tidy-up (branch by branch).

Fights won in 100, with a fighter of no style in the same seat to compare. Each branch is played to
its keystone before it spends anything elsewhere. The results are in playtest.md, "Twenty Five Purities, tidied up". `party` has three fighters of other styles; `alone` is Lone
Hero, both as in diamond_soul.py. Anyone can Declare, so don't compare with the older tables.

Run: python3 purities.py [N] [tiers] [party,alone] ['name;name']   a name is old|new:branch, then &settings
Not played: what the keystones cost you, the capstone, most statuses, nodes that help allies, movement.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import diamond_soul as ds
import sword_law  # noqa: F401

PLANS = dict(
    flesh=['Skin,Nothing', 'Fists,Blood,Kettle', 'NotMark,See', 'Vessel,Crack', 'Harder,Weakness,Strike'],
    sight=['See,Harder', 'Strike,Remember', 'Weakness,Loathe,Flaws', 'Cuts,Perfect', 'Skin,Nothing,Fists,NotMark'],
    mind=['Unclouded,Shared', 'Rebuke', 'Look,Knew,Mirror', 'Refuse', 'See,Harder,Weakness'],
    water=['Still,Away', 'Nights,Deeper,Share', 'Between,Monk,Knew3', 'Font,Ovis', 'See,Harder,Weakness'])
UP = lambda T: (T + 1) // 2
SAME = {'Flaws': lambda T: {'eye.flaws': True}, 'See': lambda T: dict(first_boon=1), 'Fists': lambda T: dict(skin=0.9, skin_off=2), 'Skin': lambda T: dict(skin=0.5, skin_off=1, skin_guard=1),
        'NotMark': lambda T: {'eye.clean': True}, 'Weakness': lambda T: {'eye.crit': True}, 'Loathe': lambda T: {'eye.loathe': True},
        'Kettle': lambda T: dict(kettle='one'), 'Perfect': lambda T: {'eye.perfect': True}, 'Away': lambda T: {'eye.away': True},
        'Cuts': lambda T: {'eye.pen': True}, 'Look': lambda T: {'eye.seek': 'look'}, 'Rebuke': lambda T: {'eye.seek': 'pacify'},
        }
OLD = {**SAME, 'Nothing': lambda T: {'eye.unmarked': True}, 'Blood': lambda T: {'eye.numb': UP(T)}, 'Vessel': lambda T: dict(armor=2, cancel=1),
       'Knew': lambda T: {'eye.flame': True}, 'Refuse': lambda T: {'eye.less': 1}, 'Still': lambda T: dict(still_water=2),
       'Nights': lambda T: dict(nights=1), 'Font': lambda T: dict(font=1) | {'eye.font': True}, 'Ovis': lambda T: dict(spring_flame=True)}
NEW = {**SAME, 'Nothing': lambda T: {'eye.unmarked': 'clear'}, 'Blood': lambda T: {'eye.nomark': UP(T)}, 'Vessel': lambda T: {'cancel': 1, 'cancel_cost': 3, 'eye.shield': 2},
       'Refuse': lambda T: {'eye.clash': True}, 'Still': lambda T: dict(still_water='clear'), 'Mirror': lambda T: {'eye.both': True},
       'Shared': lambda T: {'eye.shared': True}, 'Knew3': lambda T: {'eye.later': True}, 'Nights': lambda T: {'eye.shield': 1},
       'Loathe': lambda T: {'eye.loathe': 2}, 'Font': lambda T: dict(font=1) | {'eye.font': True}, 'Ovis': lambda T: {'eye.spring': True},
       'Strike': lambda T: {'eye.seek': 'flaw', 'eye.need': 2}, 'Remember': lambda T: {'eye.remember': True}, 'Rebuke': lambda T: {'eye.seek': 'pacify', 'eye.need': 2}}


def make(name):
    base, *changes = name.split('&')
    era, branch = base.split(':')
    nodes = OLD if era == 'old' else NEW

    def build(T):
        got = [n for part in PLANS[branch][:T] for n in part.split(',')]
        got = [n for n in got if '-' + n not in changes] + [c[1:] for c in changes if c[0] == '+']
        m = dict(armor=1, eye=dict(dmg=2, floor=0))
        for gives in [nodes[n](T) for n in got if n in nodes] + [{k: eval(v, dict(T=T))} for k, v in (c.split('=', 1) for c in changes if '=' in c)]:
            for k, v in gives.items():
                (m['eye'] if k.startswith('eye.') else m)[k.removeprefix('eye.')] = v
        return m
    return build


NAMES = [f'{era}:{branch}' for branch in PLANS for era in ('old', 'new')]
_n = sys.argv[4].split(';') if len(sys.argv) > 4 else NAMES
for _b in NAMES + _n:
    if ':' in _b:
        b.BUILDS[_b], b.HOME[_b] = make(_b), 'Twenty Five Purities Path'

if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
    tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]
    for mode in (sys.argv[3] if len(sys.argv) > 3 else 'party,alone').split(','):
        encs = b.MIXED if mode == 'party' else ds.SOLO
        jobs = [(mode, T, e, n, N) for T in tiers for n in ['Bare engine'] + _n for e in encs]
        with Pool() as pool:
            won = dict(zip(jobs, pool.map(ds.cell, jobs, 1)))
        win = lambda T, n: 100 * st.mean(won[mode, T, e, n, N] for e in encs)
        print(f'{mode + ": wins in 100":50s}' + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   mean')
        for n in ['Bare engine'] + _n:
            w = [win(T, n) for T in tiers]
            print(f'{n:50s}' + ''.join(f'{x:7.1f}' for x in w) + f'{st.mean(w):7.1f}', flush=True)
