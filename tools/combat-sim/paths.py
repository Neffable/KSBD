"""How much each Path carries a mixed party (docs/rules/playtest.md, "Path balance").

Each table party (table.py) has one character of each Path. This plays every
Hard and Deadly encounter with the whole party, then again with one Path's
character left at home (the foes are still built for four), and reports how
far the party's odds fall. A Path that leaves a bigger hole carries more of
the party. The goal is not equal odds for parties of one Path (Iron is meant
to be the wall) but holes of about the same size.

It also reports how often each Path's character is defeated in the full party.

The two parties use different Disciplines and trees, so a Path's number also
holds its builds; reading both parties side by side keeps that in view.

A second test (`bare`) plays parties of four of the same Path in sim.py's
bare engine, with no abilities: there Iron is meant to come out on top.

A third (`mono`) plays parties of four of the same Path with every ability
counted: the Path's four Disciplines, on the two table parties' characters.

Run: python3 tools/combat-sim/paths.py [N]               (current Path numbers)
     python3 tools/combat-sim/paths.py [N] compare       (each earlier set of Path numbers, then now)
     python3 tools/combat-sim/paths.py [N] bare          (bare engine, four of one Path, the same sets)
     python3 tools/combat-sim/paths.py [N] mono          (full rules, four of one Path, the same sets)
"""
import random
import sys
import statistics as st
from multiprocessing import Pool

import disciplines
import sim
import table
from table import PARTIES, ENCOUNTERS, Fight, build_foes, load_foes, HALO_END, RULES

ORDER = ['Iron', 'Edge', 'Breath', 'Art']
CURRENT = dict(table.PATH_BASE)
# Every set of Path numbers so far: base Defense, HP, Armor and (optional) Edge and Guard.
STAGES = [
    ('Before the first pass', {'Iron': (6, 14, 2), 'Edge': (10, 10, 0), 'Breath': (8, 14, 0), 'Art': (7, 12, 0)}),
    ('First pass: Edge +1 damage, Art 14 HP',
     {'Iron': (6, 14, 2), 'Edge': (10, 10, 0, 1), 'Breath': (8, 14, 0), 'Art': (7, 14, 0)}),
    ('HP pass: Iron 16, Breath and Art 12 HP',
     {'Iron': (6, 16, 2), 'Edge': (10, 10, 0, 1), 'Breath': (8, 12, 0), 'Art': (7, 12, 0)}),
    ('One mechanic each: Breath +1 Guard',
     {'Iron': (6, 16, 2), 'Edge': (10, 10, 0, 1), 'Breath': (8, 12, 0, 0, 1), 'Art': (7, 12, 0)}),
    ('Iron 1 Armor',
     {'Iron': (6, 16, 1), 'Edge': (10, 10, 0, 1), 'Breath': (8, 12, 0, 0, 1), 'Art': (7, 12, 0)}),
    ('Now: Edge +Tier damage', CURRENT),
]


def play(party, enc, N, leave_out=None):
    """Win rate and per-Path defeat rate for one party in one encounter."""
    label, T, budget, foes, *_ = enc
    db = FOES
    W = 0
    downs = {p: 0 for p in ORDER}
    HALO_END.clear()
    for i in range(N):
        rng = random.Random(i)
        pcs = [mk(T) for mk in PARTIES[party]]
        if leave_out:
            pcs = [p for p in pcs if p.path != leave_out]
        fs = build_foes(foes, db)
        f = Fight(pcs, fs, rng, RULES)
        random.seed(i)
        r, w = f.run()
        for p in pcs:
            table.drop_halo(p)
            HALO_END[p.name] = p.halo
            if p.down:
                downs[p.path] += 1
        W += w is True
    return W / N, {k: v / N for k, v in downs.items()}


def measure(N, base, parties=('templates', 'custom')):
    table.PATH_BASE.clear()
    table.PATH_BASE.update(base)
    encs = [e for e in ENCOUNTERS if e[2] in ('Hard', 'Deadly')]
    out = {}
    for party in parties:
        full, hole, down = [], {p: [] for p in ORDER}, {p: [] for p in ORDER}
        for e in encs:
            w, d = play(party, e, N)
            full.append(w)
            for p in ORDER:
                down[p].append(d[p])
                hole[p].append(w - play(party, e, N, p)[0])
        out[party] = dict(full=st.mean(full), hole={p: st.mean(v) for p, v in hole.items()},
                          down={p: st.mean(v) for p, v in down.items()})
    return out


def report(title, res):
    print(f'== {title}')
    print(f'{"":10s}' + ''.join(f'{p:>18s}' for p in ORDER) + '   spread')
    for party, r in res.items():
        holes = [r['hole'][p] for p in ORDER]
        print(f'{party:10s}' + ''.join(f'   hole {r["hole"][p]:4.0%} dn {r["down"][p]:3.0%}' for p in ORDER)
              + f'   {max(holes) - min(holes):4.0%}   (full party wins {r["full"]:.0%})')
    avg = {p: st.mean(r['hole'][p] for r in res.values()) for p in ORDER}
    dn = {p: st.mean(r['down'][p] for r in res.values()) for p in ORDER}
    print(f'{"both":10s}' + ''.join(f'   hole {avg[p]:4.0%} dn {dn[p]:3.0%}' for p in ORDER)
          + f'   {max(avg.values()) - min(avg.values()):4.0%}')
    print()


def bare(N, base):
    """Parties of four of one Path in the bare engine: average win and Deadly at Tier I."""
    keep = dict(sim.PATHS)
    sim.PATHS.update(base)
    random.seed(1)
    print(f'{"":8s} avg win  Deadly T1   (Standard to Deadly, Tiers I, III and V)')
    for p in ORDER:
        ws, d1 = [], None
        for T in (1, 3, 5):
            for name, enc in sim.ENCOUNTERS.items():
                if name.startswith('Hopeless'):
                    continue
                W = 0
                for _ in range(N):
                    pcs = [sim.pc(p, T, sim.TUNED) for _ in range(4)]
                    fs = [sim.foe(*e[:1], T + e[1], sim.TUNED, *e[2:]) for e in enc]
                    W += sim.fight(pcs, fs, sim.TUNED)[1] is True
                ws.append(W / N)
                if name.startswith('Deadly') and T == 1:
                    d1 = W / N
        print(f'{p:8s} {st.mean(ws):6.0%}  {d1:8.0%}')
    sim.PATHS.clear()
    sim.PATHS.update(keep)
    print()


def _mono_job(args):
    base, path, enc, N = args
    table.PATH_BASE.clear()
    table.PATH_BASE.update(base)
    db = load_foes()
    i = ORDER.index(path)
    a, b = PARTIES['templates'][i], PARTIES['custom'][i]
    return st.mean(disciplines.win([disciplines.seat(body, d) for body, d in zip(bodies, disciplines.DISCIPLINES[path])],
                                   enc, N, db) for bodies in ((a, b, a, b), (b, a, b, a)))


def mono(N, base):
    """Parties of four of one Path with full rules: Hard and Deadly at every Tier."""
    encs = disciplines.encounters()
    with Pool() as pool:
        res = pool.map(_mono_job, [(base, p, e, N) for p in ORDER for e in encs], chunksize=1)
    print(f'{"":8s} avg win  ' + ' '.join(f'T{e[1]} {e[2]:6s}' for e in encs))
    for i, p in enumerate(ORDER):
        ws = res[i * len(encs):(i + 1) * len(encs)]
        print(f'{p:8s} {st.mean(ws):6.0%}   ' + ' '.join(f'{w:9.0%}' for w in ws))
    print()


FOES = None

if __name__ == '__main__':
    args = sys.argv[1:]
    N = int(args[0]) if args and args[0].isdigit() else 300
    for mode, run in (('bare', bare), ('mono', mono)):
        if mode in args:
            for title, base in STAGES:
                print(f'== {mode}: {title}', base)
                run(N, base)
            raise SystemExit
    FOES = load_foes()
    if 'compare' in args:
        for title, base in STAGES[:-1]:
            report(f'{title} {base}', measure(N, base))
    report('Current Path numbers ' + str(CURRENT), measure(N, CURRENT))
    table.PATH_BASE.clear()
    table.PATH_BASE.update(CURRENT)
