"""Krayu Mat with and without Both Souls Strike and Nothing Left but Fire (taken out on 1 January 2027), in krayu.py's fights.

Before: both could be bought for 5 XP each at Tier III, and are, as soon as they can be. After: the same plan without them, so that XP goes on what comes next.

python3 tools/combat-sim/krayu_two.py 640 [modes=party,solo] [t=345]
"""
import sys

import krayu
import krayu_wings as kw

SIM = {'Both Souls Strike': 'Soul Leads', 'Nothing Left but Fire': "What's Left Burns Hotter"}  # krayu.py's names for them
NEED = kw.NEED | {'Both Souls Strike': (3, ('Twin Soul Form',)), 'Nothing Left but Fire': (3, ('Soul for Tinder',))}


def ok(n, got):
    return all(x in got for x in NEED[n][1]) if n in SIM else kw.new_ok(n, got)


def names(got, T):
    return kw.whole(got, T) - set(SIM.values()) | {SIM[n] for n in got if n in SIM}


for plan, order in kw.NEW_PLANS.items():
    at = order.index('Twin Soul Form') + 1
    two = [n for n in SIM if NEED[n][1][0] in order]
    kw.PLANS[plan + ' after'] = kw.buy(order, kw.NEED, kw.new_ok), names
    kw.PLANS[plan + ' before'] = kw.buy(order[:at] + two + order[at:], NEED, ok), names


def make(u, era, build, T, mods):
    return kw.make(u, era, build, T, ['spare=1', *mods] if build.startswith('aguray') else mods)


krayu.make = make

if __name__ == '__main__':
    args = sys.argv[1:]
    N = args.pop(0) if args and args[0].isdigit() else '640'
    krayu.main([N, *(f'new:{p} {w}' for p in kw.NEW_PLANS for w in ('before', 'after')), *args])
