"""Krayu Mat before and after the changes of 1 January 2027, in krayu.py's fights.

Before: three stages (Wings with reach, Burning Crown, Whole Form), Petal Shield for free, Light Before the Dark with its holy fire, Stiff Sadness, and a flower that
burns again as it closes. After: five small stages, reach only from Long Feathers, Petal Shield for your Tier in maximum HP, no Stiff Sadness but Not While I Burn,
and a flower that just closes.

python3 tools/combat-sim/krayu_five.py 640 [modes=party,solo] [t=345] [+knobs, as in krayu.py]
"""
import sys

import krayu
import krayu_wings as kw

GONE = {'Soul Leads', "What's Left Burns Hotter"}  # taken out before this (krayu_two.py)
AFTER = GONE | {'Stiff Sadness', 'Grief Becomes Fire', 'Petals on Halve', 'Second Petal'}
KNOBS = ['five=1', 'cap=5', 'shut=0', 'tithe=1']

for plan, order in kw.NEW_PLANS.items():
    was = kw.buy(order, kw.NEED, kw.new_ok)
    kw.PLANS[plan + ' before'] = was, lambda got, T: kw.whole(got, T) - GONE
    # the new petal costs what the old one did, and comes at the same Tier
    kw.PLANS[plan + ' after'] = was, lambda got, T: kw.whole(got, T) - AFTER | ({'Not While I Burn'} if 'Stiff Sadness' in got else set())


def make(u, era, build, T, mods):
    mods = [*(KNOBS if build.endswith('after') else []), *mods]
    return kw.make(u, era, build, T, ['spare=1', *mods] if build.startswith('aguray') else mods)


krayu.make = make

if __name__ == '__main__':
    args = sys.argv[1:]
    N = args.pop(0) if args and args[0].isdigit() else '640'
    more = [a[1:] for a in args if a[0] == '+']
    names = [f'new:{p} {w}' for p in kw.NEW_PLANS for w in ('before', 'after')] + [f'new:{p} after&{m}' for p in kw.NEW_PLANS for m in more]
    krayu.main([N, *names, *(a for a in args if a[0] != '+')])
