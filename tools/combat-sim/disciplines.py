"""Discipline balance: swap one Discipline's character for the other of the same Path (docs/rules/playtest.md, "Discipline balance").

The two table parties (table.py) each hold one character of each Path, so every Path has two
Disciplines in the sim. This plays every Hard and Deadly encounter with each party, then again
with one character swapped for the other party's character of the same Path. The rest of the
party and the foes stay the same, so the change in win rate is down to the Discipline and its
build. Equal Disciplines swap with no change.

A second test (`same-tree`) keeps each character's tree, attributes and gear and swaps only
the Discipline: its core trait, Halo active, Signature and Discipline abilities come from the
other character of that Path. This takes the trees out of the comparison.

Run: python3 tools/combat-sim/disciplines.py [N] [same-tree] [Path ...]
"""
import os
import random
import re
import sys
import statistics as st

import table
from table import PARTIES, ENCOUNTERS, Fight, build_foes, load_foes, HALO_END, RULES

PATHS = ['Iron', 'Edge', 'Breath', 'Art']


def discipline_names():
    """{Discipline: names of its core trait, Halo active, Signature and abilities} from disciplines.md."""
    txt = open(os.path.join(table.ROOT, 'disciplines.md')).read()
    out = {}
    for sec in re.split(r'^### ', txt, flags=re.M)[1:]:
        name = sec.split('\n')[0].strip()
        out[name] = set(re.findall(r'\*([^*]+)\*\*\*', sec)) | set(re.findall(r'^\| \*\*([^*]+)\*\*', sec, re.M))
    return out


NAMES = discipline_names()


def own(f, disc):
    return re.sub(r' (mastery|A|B)$', '', f) in NAMES[disc]


def swap_discipline(body, donor):
    """A maker: body's character (tree, attributes, gear) with donor's Discipline and Discipline picks."""
    def mk(T):
        u, v = body(T), donor(T)
        for f in [f for f in u.feats if own(f, u.disc)]:
            del u.feats[f]
        u.loadout = [x for x in u.loadout if not own(x, u.disc)]
        for f in v.feats:
            if own(f, v.disc):
                u.feats[f] = v.feats[f]
        u.loadout += [x for x in v.loadout if own(x, v.disc)]
        # Discipline numbers applied straight to the character in table.py
        if u.disc == 'Iron Monk':
            u.Armor -= 2  # Iron Body
        if v.disc == 'Iron Monk':
            u.Armor += 2
        if u.disc == 'Halo-Bearer' and T >= 5:
            u.halo = 0  # Burn Bright mastery
        if v.disc == 'Halo-Bearer' and T >= 5:
            u.halo = 3
        u.disc = v.disc
        return u
    return mk


def win(makers, enc, N, foes_db):
    label, T, budget, foes = enc
    W = 0
    HALO_END.clear()
    for i in range(N):
        rng = random.Random(i)
        pcs = [mk(T) for mk in makers]
        f = Fight(pcs, build_foes(foes, foes_db), rng, RULES)
        random.seed(i)
        W += f.run()[1] is True
        for p in pcs:
            HALO_END[p.name] = p.halo
    return W / N


def main(N, only=(), same_tree=False):
    foes_db = load_foes()
    encs = [e for e in ENCOUNTERS if e[2] in ('Hard', 'Deadly')]
    A, B = PARTIES['templates'], PARTIES['custom']
    base = {p: st.mean(win(PARTIES[p], e, N, foes_db) for e in encs) for p in ('templates', 'custom')}
    print(f'Full parties: templates {base["templates"]:.0%}, custom {base["custom"]:.0%}  ({N} fights per encounter)')
    print(f'{"Path":7s} {"templates Discipline":22s} {"custom Discipline":22s} {"in templates":>14s} {"in custom":>12s} {"mean":>7s}')
    for i, path in enumerate(PATHS):
        if only and path not in only:
            continue
        a, b = A[i], B[i]
        b_in, a_in = (swap_discipline(a, b), swap_discipline(b, a)) if same_tree else (b, a)
        into_t = st.mean(win(A[:i] + [b_in] + A[i + 1:], e, N, foes_db) for e in encs) - base['templates']
        into_c = st.mean(win(B[:i] + [a_in] + B[i + 1:], e, N, foes_db) for e in encs) - base['custom']
        # positive: the custom Discipline is stronger than the template one
        gap = (into_t - into_c) / 2
        print(f'{path:7s} {a(1).disc:22s} {b(1).disc:22s} {into_t:+14.0%} {-into_c:+12.0%} {gap:+7.0%}')
    print('A + means the custom party\'s Discipline wins more in that seat.')


if __name__ == '__main__':
    args = sys.argv[1:]
    main(int(args[0]) if args and args[0].isdigit() else 300, [a for a in args if a in PATHS], 'same-tree' in args)
