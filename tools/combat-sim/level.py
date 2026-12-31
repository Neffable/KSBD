"""Are all sixteen Disciplines equal? The no-trees test (docs/rules/playtest.md, "All sixteen level, without trees").

winrates.py compares the four Disciplines of a Path in the ten sample fights. This compares all sixteen with each
other, alone and in parties, against foes drawn from the whole compendium so that every role comes up equally often:
damage dealers (brutes), tanks (defenders), ranged foes (artillery), status dealers (controllers) and movers
(skirmishers), with a leader half as often. Otherwise a Discipline that happens to be good against the foes that
were picked would look stronger than it is.

- party: the Discipline and three others drawn from all sixteen, so the Paths can be compared too, at Hard and Deadly.
- solo:  the Discipline alone, on the Lone Hero rules, at Hard and Deadly.
Every Discipline meets the same teammates, foes and dice. No martial trees or bought spells on anyone, unless --trees.

Run: python3 tools/combat-sim/level.py [Path or Discipline ...] [--fights N] [--modes party,solo] [--trees]
     python3 tools/combat-sim/level.py try 'setting=value,...' [...] -- Discipline ...     (rule changes side by side)
     python3 tools/combat-sim/level.py try 'perks=none' 'perks=Heavy Hands+Something Breaks' -- Cutter     (Attribute perks, on that hero only)
     python3 tools/combat-sim/level.py roles [Discipline ...]     (win rates by the foes' role)
     python3 tools/combat-sim/level.py foes                       (how often each role and foe comes up)
"""
import argparse
import math
import os
import random
import statistics as st
import sys
from collections import Counter, defaultdict
from multiprocessing import Pool

import disciplines
import table
import winrates as W
from disciplines import DISCIPLINES, PATHS

ALL = [d for p in PATHS for d in DISCIPLINES[p]]
LEVELS = ('Hard', 'Deadly')
BUDGET = {'party': {'Hard': 6, 'Deadly': 7}, 'solo': {'Hard': 1.5, 'Deadly': 2}}  # foes.md, "Building a fight"
# The share of their HP and bodies the foes keep at each Tier, to bring every Tier's average near 75%: a Tier that is
# won 99% of the time shows no difference between two Disciplines. The Tiers themselves are leveled in the foes' rules.
EASE = {'party': (1.75, 1.2, 0.95, 0.93, 1.32), 'solo': (1.6, 1.2, 1.0, 0.92, 1.05)}
ROLES = {'brute': 2, 'defender': 2, 'artillery': 2, 'controller': 2, 'skirmisher': 2, 'leader': 1}
CALLED = {'brute': 'damage', 'defender': 'tank', 'artillery': 'ranged', 'controller': 'status', 'skirmisher': 'mover', 'leader': 'leader'}
LEGENDS = 0.15  # of the party's fights at Tiers III to V
FIGHTS = 10240


def foe_role(f):
    return (f['role'].split() or ['brute'])[0].strip(',;')


def costs(db, T):
    """{role: [(foe, cost)]} for a fight at Tier T: foes of the Tier, and of the one below for half."""
    out = defaultdict(list)
    for n, f in db.items():
        if f['kind'] == 'Legend' or f['T'] not in (T, T - 1):
            continue
        c = {'standard': 1, 'elite': 2, 'mob': 1 if round(f['bodies'] * 1.25) <= 6 else 2}[f['kind']]
        out[foe_role(f)].append((n, c if f['T'] == T else c / 2))
    return out


def lineup(db, mode, T, level, rng):
    """Foes that spend the budget: the role is drawn first, so rare roles come up as often as common ones."""
    left, out, heroes = BUDGET[mode][level], Counter(), 4 if mode == 'party' else 1
    if T == 1 and left % 1:
        left += rng.choice((-.5, .5))  # nothing costs half a point at Tier I
    if mode == 'party' and T >= 3 and rng.random() < LEGENDS:
        out[rng.choice([n for n, f in db.items() if f['kind'] == 'Legend' and f['T'] == T])] += 1
        left -= heroes + 2
    table_ = costs(db, T)
    while left > 0:
        elites = sum(k for n, k in out.items() if db[n]['kind'] in ('elite', 'Legend'))
        bodies = sum(out.values())
        can = {r: [(n, c) for n, c in v if c <= left and out[n] < 2 and not (db[n]['kind'] == 'elite' and elites >= 2)
                   and not (bodies >= heroes + 1 and c < min(left, 1))] for r, v in table_.items() if r in ROLES}
        can = {r: v for r, v in can.items() if v}
        if not can:
            break
        r = rng.choices(sorted(can), [ROLES[x] for x in sorted(can)])[0]
        n, c = rng.choice(can[r])
        out[n] += 1
        left -= c
    return list(out.items())


def member(disc, T, rng, name):
    """A character of the Discipline: one of the table's two bodies for its Path, and any of its builds."""
    u = W.hero(rng.choice(W.bodies(W.PATH_OF[disc])), disc, T, rng.choice(W.builds(disc)))
    u.name = name
    if name == 'Hero' and table.TUNE['race']:
        u.race = tuple(table.TUNE['race'].split('+'))
        bad = [r for r in u.race if r not in table.RACES]
        if bad:
            raise SystemExit(f'Not a benefit in a fight: {", ".join(bad)}')
        if 'Long Limbs' in u.race:
            u.reach = max(u.reach, 1)
    if name == 'Hero':
        h = table.TUNE['hands']
        u.Edge += (h == 'two') - (h == 'oldshield')
        u.Def += h in ('shield', 'oldshield')
        if h == 'pair':
            table.give(u, 'second blade')
    only = table.TUNE['perks']
    if name == 'Hero' and isinstance(only, str):  # measuring a perk: the Hero has these (the 5-dot ones from Tier III) and no others
        u.halo -= 1 * ('Already Burning' in u.perks)
        late = [five for _, five in table.PERKS]
        table.set_perks(u, [p for p in only.split('+') if p != 'none' and (T >= 3 or p not in late)])
    return u


def play(mode, disc, T, level, i, ease, db, halo):
    """One fight. Returns (won, roles of the foes, HP left)."""
    seed = f'level {mode} {T} {level} {i}'
    rng = random.Random(seed)
    enc = lineup(db, mode, T, level, rng)
    me = random.Random(seed + ' me')  # the same body and build slot for every Discipline
    pcs = [member(disc, T, me, 'Hero')]
    if mode == 'party':
        pcs += [member(d, T, rng, f'Ally {k}') for k, d in enumerate(rng.choice(ALL) for _ in range(3))]
        pcs.sort(key=lambda p: PATHS.index(p.path))
    foes = table.build_foes(enc, db, 4 if mode == 'party' else 1)
    if mode == 'solo':  # the Lone Hero rules (play.md)
        p = pcs[0]
        p.maxHP = p.HP = p.maxHP + 6
        p.F = min(10, p.F + 4)
        for f in foes:
            if f.mob:
                f.bodies = f.start_bodies = f.bodies * .8
            if f.kind == 'elite':
                f.turns = 1
    table.HALO_END.clear()
    table.HALO_END.update({p.name: halo[p.disc] for p in pcs if p.disc in halo})
    f = table.Fight(pcs, foes, random.Random(seed + ' dice'), {**table.RULES, 'foe_hp': table.RULES['foe_hp'] * ease})
    random.seed(seed)
    won = f.run()[1] is True
    for p in pcs:
        table.drop_halo(p)
        halo[p.disc] = p.halo
    me = next(p for p in pcs if p.name == 'Hero')
    return won, sorted({foe_role(db[n]) for n, _ in enc}), max(0, me.HP) / me.maxHP


def parse(cfg):
    out = {}
    for kv in filter(None, cfg.split(',')):
        k, v = kv.split('=')
        if k not in table.TUNE:
            raise SystemExit(f'table.TUNE has no setting {k!r}')
        out[k] = {'True': True, 'False': False}.get(v, int(v) if v.lstrip('-').isdigit() else v)
    return out


BLOCK = 128


def _job(a):
    mode, disc, T, level, start, n, trees, ease, cfg = a
    db = _job.db = getattr(_job, 'db', None) or table.load_foes()
    W.TREES = trees
    W.use_settings({**W.LIVE, **parse(cfg)})
    halo = {}
    return [play(mode, disc, T, level, i, ease, db, halo) for i in range(start, start + n)]


def run(modes, discs, fights, trees=False, cfgs=('',), eases=None):
    """{(mode, Discipline, config): {(Tier, level): [fights]}}"""
    per = max(1, round(fights / 10))
    keys = [(m, d, c) for m in modes for d in discs for c in cfgs]
    jobs = [(m, d, T, l, s, min(BLOCK, per - s), trees, (eases or EASE)[m][T - 1], c) for m, d, c in keys
            for T in range(1, 6) for l in LEVELS for s in range(0, per, BLOCK)]
    with Pool() as pool:
        res = pool.map(_job, jobs, chunksize=1)
    out = defaultdict(lambda: defaultdict(list))
    for (m, d, T, l, _, _, _, _, c), rows in zip(jobs, res):
        out[m, d, c][T, l] += rows
    return out


def wins(cells, want=lambda T, l: True):
    return 100 * st.mean(st.mean(r[0] for r in v) for k, v in cells.items() if want(*k))


def error(cells):
    return 196 * math.sqrt(sum(st.pvariance([r[0] for r in v]) / len(v) for v in cells.values())) / len(cells)


def report(modes, discs, fights, trees, eases):
    res = run(modes, discs, fights, trees, eases=eases)
    for m in modes:
        w = {d: wins(res[m, d, '']) for d in discs}
        print(f'\n{m}, {"with" if trees else "no"} trees: average {st.mean(w.values()):.1f}, best to worst {max(w.values()) - min(w.values()):.1f} '
              f'({fights:,} fights each, give or take {error(res[m, discs[0], ""]):.1f})')
        for p in PATHS:
            mine = sorted((d for d in discs if W.PATH_OF[d] == p), key=lambda d: -w[d])
            for d in mine:
                c = res[m, d, '']
                print(f'  {p:7s} {d:20s} {w[d]:5.1f}   Hard {wins(c, lambda T, l: l == "Hard"):3.0f}  Deadly {wins(c, lambda T, l: l == "Deadly"):3.0f}   Tiers '
                      + ' '.join(f'{wins(c, lambda T, l, q=q: T == q):3.0f}' for q in range(1, 6)))


def compare(modes, discs, fights, trees, cfgs, eases):
    res = run(modes, discs, fights, trees, cfgs, eases)
    for d in discs:
        print(f'{d:42s} ' + ' '.join(f'{m:>6s}' for m in modes) + '   ' + '   '.join(f'{m} by Tier' for m in modes))
        for c in cfgs:
            print(f'  {c or "now":40s} ' + ' '.join(f'{wins(res[m, d, c]):6.1f}' for m in modes) + '   '
                  + '   '.join(' '.join(f'{wins(res[m, d, c], lambda T, l, q=q: T == q):3.0f}' for q in range(1, 6)) for m in modes))


def by_role(modes, discs, fights, trees, eases):
    res = run(modes, discs, fights, trees, eases=eases)
    for m in modes:
        print(f'\n{m}: how much better or worse each Discipline does than the average of them, in fights that have the role')
        print(f'  {"":20s} {"all":>6s} ' + ' '.join(f'{CALLED[r]:>7s}' for r in ROLES))
        rate = {(d, r): [x[0] for v in res[m, d, ''].values() for x in v if not r or r in x[1]] for d in discs for r in ['', *ROLES]}
        mean = {r: st.mean(st.mean(rate[d, r]) for d in discs) for r in ['', *ROLES]}
        for d in discs:
            print(f'  {d:20s} ' + ' '.join(f'{100 * (st.mean(rate[d, r]) - mean[r]):+{6 if not r else 7}.1f}' for r in ['', *ROLES]))
        print(f'  {"average wins":20s} ' + ' '.join(f'{100 * mean[r]:{6 if not r else 7}.1f}' for r in ['', *ROLES]))


def foe_mix(n=2000):
    db = table.load_foes()
    for m in ('party', 'solo'):
        for T in range(1, 6):
            role, kind, size = Counter(), Counter(), []
            for l in LEVELS:
                for i in range(n):
                    e = lineup(db, m, T, l, random.Random(f'level {m} {T} {l} {i}'))
                    size.append(sum(k for _, k in e))
                    for name, k in e:
                        role[CALLED[foe_role(db[name])]] += k
                        kind[db[name]['kind']] += k
            tot = sum(role.values())
            print(f'{m:6s} Tier {T}: {st.mean(size):.1f} foes. ' + ', '.join(f'{r} {100 * role[r] / tot:.0f}%' for r in CALLED.values())
                  + ' | ' + ', '.join(f'{k} {100 * v / tot:.0f}%' for k, v in kind.most_common()))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('words', nargs='*')
    p.add_argument('--fights', type=int, default=FIGHTS)
    p.add_argument('--modes', default='party,solo')
    p.add_argument('--trees', action='store_true')
    p.add_argument('--ease', type=float, default=1, help='make the foes this much tougher still')
    a = p.parse_args()
    modes, words = a.modes.split(','), list(a.words)
    eases = {m: [e * a.ease for e in v] for m, v in EASE.items()}
    what = words.pop(0) if words and words[0] in ('try', 'roles', 'foes') else ''
    cfgs = [''] + [w for w in words if '=' in w]
    words = [w for w in words if '=' not in w]
    bad = [w for w in words if w not in PATHS and w not in ALL]
    if bad:
        raise SystemExit(f'Not a Path or Discipline: {", ".join(bad)}')
    discs = [d for d in ALL if not words or d in words or W.PATH_OF[d] in words]
    if what == 'foes':
        foe_mix()
    elif what == 'roles':
        by_role(modes, discs, a.fights, a.trees, eases)
    elif what == 'try':
        compare(modes, discs, a.fights, a.trees, cfgs, eases)
    else:
        report(modes, discs, a.fights, a.trees, eases)


if __name__ == '__main__':
    main()
