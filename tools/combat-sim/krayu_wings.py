"""Krayu Mat as a way out of the shell (31 December 2026), against the tree it had until then, in krayu.py's fights.

Both get the same XP at each Tier: 9, 17, 34, 52 and 72, with the Form. Every fighter is played up one plan, below.
Keystones add nothing to their Form.

python3 tools/combat-sim/krayu_wings.py 2560 [modes=party,solo] [t=12345] [plans]

Not played: the capstone, height, Kick From Above, hiding and ambushes.
"""
import sys

import krayu

XP = {1: 9, 2: 17, 3: 34, 4: 52, 5: 72}

# the tree now: Tier and what it needs
NEED = {'First Feather': (1, ()), 'Primal Movement': (1, ()), 'Law in the Bones': (1, ()), 'Twin Soul Form': (2, ('First Feather',)), 'Burst the Seams': (3, ('Twin Soul Form',)),
        'Descend Like Judgment': (1, ('First Feather',)), 'One Down, Next': (2, ('Descend Like Judgment',)), 'Long Feathers': (2, ('First Feather',)), 'Wind Off the Wings': (3, ('Long Feathers',)),
        'The Wing Closes': (2, ('Twin Soul Form',)), 'Nothing to Hold': (3, ('The Wing Closes',)), 'Eyes in the Wings': (2, ('Twin Soul Form',)), 'Holy Fire Burns Deep': (3, ('Eyes in the Wings',)),
        'Six Wings': (4, ('Burst the Seams',)), 'Ten Thousand Places': (4, ('Burst the Seams',)),
        'Soul for Tinder': (1, ()), 'Petal Shield': (1, ()), 'Pyre': (2, ()), 'Light Before the Dark': (2, ()), 'Stiff Sadness': (3, ()), 'The Holy Plum Blossom': (4, ()), 'The Ancient Form': (5, ('Burst the Seams',))}
PETALS = ('Soul for Tinder', 'Petal Shield', 'Pyre', 'Light Before the Dark', 'Stiff Sadness')
OPEN = ('Descend Like Judgment', 'Long Feathers', 'The Wing Closes', 'Eyes in the Wings', 'Six Wings', 'Ten Thousand Places', 'The Holy Plum Blossom')


def new_ok(n, got):
    if not all(x in got for x in NEED[n][1]):
        return False
    if n == 'The Holy Plum Blossom':
        return sum(p in got for p in PETALS) >= 3
    if n == 'The Ancient Form':
        return sum(w in got for w in OPEN) >= 5
    return True


def whole(got, T):
    """What the abilities that were folded in bring, under the names krayu.py plays them by."""
    o = set(got)
    for a, t, b in [('Primal Movement', 2, 'Older Than Gods'), ('Twin Soul Form', 3, 'Soul Leads'), ('Holy Fire Burns Deep', 3, 'Holy Fire Hands'), ('Holy Fire Burns Deep', 3, 'Made Against Giants'),
                    ('Eyes in the Wings', 2, 'From Both Sides'), ('Petal Shield', 2, 'Second Petal'), ('Light Before the Dark', 2, 'Petals on Halve'), ('Soul for Tinder', 3, "What's Left Burns Hotter"),
                    ('Pyre', 3, 'Burn Brighter'), ('Stiff Sadness', 3, 'Grief Becomes Fire'), ('Six Wings', 4, 'Nowhere Is Far'), ('The Holy Plum Blossom', 4, 'Blinding Bloom')]:
        if a in got and T >= t:
            o.add(b)
    return o


# the tree before: | is either, + is both
OLD = {'First Feather': (1, ''), 'Descend Like Judgment': (1, ''), 'Eyes in the Wings': (1, ''), 'Law in the Bones': (1, ''), 'Long Feathers': (2, 'First Feather'), 'One Down, Next': (2, 'Descend Like Judgment'),
     'Wind Off the Wings': (3, 'Long Feathers'), 'Nothing to Hold': (3, 'Long Feathers|One Down, Next'), 'Six Wings': (4, 'Wind Off the Wings|Nothing to Hold'), 'Nowhere Is Far': (4, 'Six Wings'),
     'Primal Movement': (1, ''), 'Holy Fire Hands': (1, ''), 'Old Shell': (1, ''), 'Twin Soul Form': (2, 'Primal Movement'), 'Older Than Gods': (2, 'Primal Movement'), 'Fold Back In': (2, 'Old Shell'),
     'Burst the Seams': (3, 'Twin Soul Form'), 'Soul Leads': (3, 'Twin Soul Form'), 'Made Against Giants': (3, 'Twin Soul Form|Older Than Gods'), 'Holy Fire Burns Deep': (3, 'Holy Fire Hands+Twin Soul Form'), 'From Both Sides': (3, 'Twin Soul Form'), 'Ten Thousand Places': (4, 'Burst the Seams|Made Against Giants'),
     'Petal Shield': (1, ''), 'Soul for Tinder': (1, ''), 'Falling Petals': (1, ''), 'Second Petal': (2, 'Petal Shield'), 'Pyre': (2, 'Soul for Tinder'), 'Stiff Sadness': (2, 'Petal Shield|Falling Petals'), 'Light Before the Dark': (2, 'Petal Shield|Falling Petals'),
     'Burn Brighter': (3, 'Pyre'), "What's Left Burns Hotter": (3, 'Pyre'), 'Grief Becomes Fire': (3, 'Stiff Sadness+Primal Movement'), 'The Holy Plum Blossom': (4, "Burn Brighter|What's Left Burns Hotter|Grief Becomes Fire"), 'Blinding Bloom': (4, 'The Holy Plum Blossom'), 'The Ancient Form': (5, '')}
KEYS = {'Six Wings', 'Ten Thousand Places', 'The Holy Plum Blossom'}


def old_ok(n, got):
    if n == 'The Ancient Form':
        return len(KEYS & set(got)) >= 2
    need = OLD[n][1]
    return not need or (all if '+' in need else any)(x in got for x in need.replace('+', '|').split('|'))


def buy(order, tree, ok):
    cost = lambda n: 8 if n in KEYS else tree[n][0] + 2
    got, spent, out = [], 3, {}
    for T in XP:
        def one(names):
            return next((n for n in names if n not in got and tree[n][0] <= T and ok(n, got) and spent + cost(n) <= XP[T]), None)
        while (n := next((n for n in order if n not in got and tree[n][0] <= T and ok(n, got)), None)) and spent + cost(n) <= XP[T]:
            got.append(n)
            spent += cost(n)
        while T == 5 and (n := one(order + sorted(tree, key=lambda n: (-tree[n][0], n)))):  # change left over
            got.append(n)
            spent += cost(n)
        out[T] = list(got)
    return out


NEW_PLANS = {
    'falling': ['First Feather', 'Descend Like Judgment', 'Twin Soul Form', 'One Down, Next', 'Burst the Seams', 'Long Feathers', 'The Wing Closes', 'Six Wings',
                 'The Ancient Form', 'Eyes in the Wings', 'Ten Thousand Places', 'Holy Fire Burns Deep'],
    'great': ['First Feather', 'Primal Movement', 'Twin Soul Form', 'Descend Like Judgment', 'Burst the Seams', 'The Wing Closes', 'Ten Thousand Places',
                 'Long Feathers', 'Eyes in the Wings', 'The Ancient Form', 'Holy Fire Burns Deep', 'Six Wings'],
    'aguray': ['Soul for Tinder', 'Petal Shield', 'Pyre', 'Light Before the Dark', 'First Feather', 'Twin Soul Form', 'The Holy Plum Blossom', 'Stiff Sadness',
                 'Descend Like Judgment', 'Burst the Seams', 'The Wing Closes', 'Long Feathers', 'Eyes in the Wings', 'The Ancient Form'],
}
OLD_PLANS = {
    'wings': ['First Feather', 'Descend Like Judgment', 'Long Feathers', 'One Down, Next', 'Wind Off the Wings', 'Six Wings', 'Primal Movement', 'Twin Soul Form',
                 'Nothing to Hold', 'Burst the Seams', 'Ten Thousand Places', 'The Ancient Form', 'Nowhere Is Far'],
    'fists': ['Primal Movement', 'Holy Fire Hands', 'Twin Soul Form', 'Old Shell', 'Burst the Seams', 'Soul Leads', 'Ten Thousand Places', 'First Feather',
                 'Long Feathers', 'Made Against Giants', 'Descend Like Judgment', 'Wind Off the Wings', 'Holy Fire Burns Deep', 'Six Wings', 'The Ancient Form',
                 'One Down, Next'],
    'heart': ['Soul for Tinder', 'Falling Petals', 'Pyre', 'Light Before the Dark', "What's Left Burns Hotter", 'Burn Brighter', 'The Holy Plum Blossom',
                 'Primal Movement', 'Twin Soul Form', 'Petal Shield', 'Soul Leads', 'Burst the Seams', 'Ten Thousand Places', 'The Ancient Form', 'Stiff Sadness'],
}
PLANS = {n: (buy(o, NEED, new_ok), whole) for n, o in NEW_PLANS.items()} | {n: (buy(o, OLD, old_ok), lambda got, T: set(got)) for n, o in OLD_PLANS.items()}
_make = krayu.make


def make(u, era, build, T, mods):
    """krayu.py's fighter with this tree's abilities. The soul burners keep back enough to burn."""
    got, extra = PLANS[build]
    names = extra(got[T], T)
    u = _make(u, 'new', 'aguray' if build in ('aguray', 'heart') else 'twin', T, ['keys=0', *mods])
    if 'Old Shell' in u.nodes and 'Old Shell' not in names:  # krayu.py handed these out for its own list
        u.vig -= min(u.vigmax, (T + 1) // 2)
    u.feats.pop('Made Against Giants', None)
    u.nodes = {n for n in names if '-' + n not in mods}
    if 'Made Against Giants' in names:
        u.feats['Made Against Giants'] = 1
    if 'Old Shell' in names:
        u.vig = min(u.vigmax, u.vig + (T + 1) // 2)
    return u


krayu.make = make

if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (got, _) in PLANS.items():
            for T in XP:
                print(f'{n:8s} {T}', ', '.join(got[T]))
        sys.exit()
    args = sys.argv[1:]
    N = args.pop(0) if args and args[0].isdigit() else '640'
    krayu.main([N, *('new:' + n for n in PLANS), *args])
