"""Discipline balance: every Discipline of a Path in the same seat (docs/rules/playtest.md, "Discipline balance").

The two table parties (table.py) each hold one character of each Path. Each Path has four
Disciplines. This tool takes each party's character of a Path, keeps their tree, attributes and
gear, and gives them each of the Path's four Disciplines in turn: its core trait, Halo active,
Signature, Path rider and Discipline abilities. It plays every Hard and Deadly encounter with each
version, in both parties, so the rest of the party and the foes stay the same and the change in
win rate is down to the Discipline. An Art character's spells come from their Discipline's
colour, so for Art only the attributes and gear stay.

For win rates against the 75% target use winrates.py, which plays every mix of teammates.

`pairs` runs the older test for the eight Disciplines that have characters of their own in
table.py: swap one party's character for the other party's character of the same Path, whole
build (`pairs`) or keeping the tree (`pairs same-tree`).

Run: python3 tools/combat-sim/disciplines.py [N] [Path ...]            (all sixteen, same seat)
     python3 tools/combat-sim/disciplines.py pairs [N] [same-tree] [Path ...]
"""
import os
import random
import re
import sys
import statistics as st
from multiprocessing import Pool

import table
from table import PARTIES, ENCOUNTERS, Fight, build_foes, load_foes, HALO_END, RULES, KITS

TARGET, GIVE = 0.75, 0.05  # wins each Discipline aims for, and the points allowed either way (also the most a Path may spread)
PATHS = ['Iron', 'Edge', 'Breath', 'Art']
DISCIPLINES = {
    'Iron': ['Wall of Throne', 'Belligerent Knight', 'Juggernaut', 'The Boss'],
    'Edge': ['Cutter', 'The Hunter', 'Shadeside Knife', 'Duellist'],
    'Breath': ['Iron Monk', 'Halo-Bearer', 'Atru Mystic', 'The Master'],
    'Art': ['White Hand', 'Word-Smith', 'Red Hand', 'The Refined'],
}
OWN = {'Wall of Throne': table.wall, 'Belligerent Knight': table.knight, 'Cutter': table.cutter,
       'The Hunter': table.hunter, 'Iron Monk': table.monk, 'Halo-Bearer': table.halobearer}
ART = {'White Hand': table.whitehand, 'Word-Smith': table.wordsmith, 'Red Hand': table.redhand,
       'The Refined': table.refined}


def discipline_names():
    """{Discipline: names of its core trait, Halo active, Signature and abilities} from disciplines.md."""
    txt = open(os.path.join(table.ROOT, 'disciplines.md')).read()
    out = {}
    for sec in re.split(r'^### ', txt, flags=re.M)[1:]:
        name = sec.split('\n')[0].strip()
        out[name] = set(re.findall(r'\*([^*]+)\*\*\*', sec)) | set(re.findall(r'^\| \*\*([^*]+)\*\*', sec, re.M))
    return out


NAMES = discipline_names()
# abilities since taken off a list, so that the TUNE settings for the old text still move with their Discipline
NAMES['The Hunter'] |= {'Unseen Blade', 'Unseen', "Hunter's Patience", 'Pack', 'Two Marks', 'Quarry', 'Deep Mark', 'Next Trail', 'Prepared Ground'}


def own(f, disc):
    return re.sub(r' (mastery|A|B)$', '', f) in NAMES[disc]


def strip(u, T):
    """Take a character's Discipline off: its abilities, loadout entries and the numbers it sets."""
    for f in [f for f in u.feats if own(f, u.disc)]:
        del u.feats[f]
    u.loadout = [x for x in u.loadout if not own(x, u.disc)]
    if u.disc == 'Iron Monk':
        u.Armor -= 2  # Iron Body
    if u.disc == 'Halo-Bearer' and T >= 5:
        u.halo = 0  # Burn Bright mastery
    u.disc = ''
    return u


def swap_discipline(body, donor):
    """A maker: body's character (tree, attributes, gear) with donor's Discipline and Discipline picks."""
    def mk(T):
        u, v = body(T), donor(T)
        strip(u, T)
        for f in v.feats:
            if own(f, v.disc):
                u.feats[f] = v.feats[f]
        u.loadout += [x for x in v.loadout if own(x, v.disc)]
        if v.disc == 'Iron Monk':
            u.Armor += 2
        if v.disc == 'Halo-Bearer' and T >= 5:
            u.halo = 4 if 'Already Burning' in u.perks else 3
        u.disc = v.disc
        return u
    return mk


def seat(body, disc):
    """A maker: the character body makes, with Discipline disc in place of their own."""
    b = body(1)
    if b.path == 'Art':
        if b.disc == disc:
            return body
        return lambda T: ART[disc](T, attrs=b.attrs, weapon=b.weapon, armour=b.armour, name=b.name)
    if b.disc == disc:
        return body
    if disc in OWN:
        return swap_discipline(body, OWN[disc])

    def mk(T):
        u = strip(body(T), T)
        tree = u.loadout
        u.loadout = []
        KITS[disc](u, T)
        u.loadout = (u.loadout + tree)[:6]  # six loadout slots: the Discipline's actives first
        return u
    return mk


def win(makers, enc, N, foes_db):
    label, T, budget, foes = enc
    W = 0
    HALO_END.clear()
    for i in range(N):
        rng = random.Random(i)
        pcs = [mk(T) for mk in makers]
        for p in pcs:  # ablation (table.STRIP): take features away from every character
            for k in table.STRIP:
                p.feats.pop(k, None)
                if k in p.loadout:
                    p.loadout.remove(k)
        f = Fight(pcs, build_foes(foes, foes_db), rng, RULES)
        random.seed(i)
        W += f.run()[1] is True
        for p in pcs:
            table.drop_halo(p)
            HALO_END[p.name] = p.halo
    return W / N


def encounters():
    return [e for e in ENCOUNTERS if e[2] in ('Hard', 'Deadly')]


def _job(args):
    party, i, disc, N = args
    table.STRIP.update(x for x in os.environ.get('STRIP', '').split(',') if x)
    foes_db = load_foes()
    makers = list(PARTIES[party])
    if disc is not None:
        makers[i] = seat(makers[i], disc)
    return [win(makers, e, N, foes_db) for e in encounters()]


def main(N, only=()):
    jobs = [(p, 0, None, N) for p in ('templates', 'custom')]
    for i, path in enumerate(PATHS):
        if only and path not in only:
            continue
        for p in ('templates', 'custom'):
            for d in DISCIPLINES[path]:
                jobs.append((p, i, d, N))
    with Pool() as pool:
        res = dict(zip([(p, i, d) for p, i, d, _ in jobs], pool.map(_job, jobs)))
    base = {p: st.mean(res[(p, 0, None)]) for p in ('templates', 'custom')}
    print(f'Full parties: templates {base["templates"]:.0%}, custom {base["custom"]:.0%}  '
          f'(Hard and Deadly, {N} fights per encounter)')
    encs = encounters()
    for i, path in enumerate(PATHS):
        if only and path not in only:
            continue
        rows = {d: (st.mean(res[('templates', i, d)]), st.mean(res[('custom', i, d)])) for d in DISCIPLINES[path]}
        mean = st.mean(st.mean(v) for v in rows.values())
        print(f'\n{path}: party win rate with each Discipline in the seat (both parties), and its edge over the Path mean')
        print(f'  {"Discipline":20s} {"templates":>10s} {"custom":>8s} {"both":>6s} {"vs mean":>8s} {"Hard":>5s} {"Deadly":>6s} {"target":>7s}   by Tier (both parties)')
        for d, (a, b) in sorted(rows.items(), key=lambda x: -st.mean(x[1])):
            hard, deadly = (st.mean(res[(p, i, d)][k] for p in ('templates', 'custom')
                                    for k, e in enumerate(encs) if e[2] == level) for level in ('Hard', 'Deadly'))
            both = st.mean((a, b))
            mark = 'above' if both > TARGET + GIVE else 'below' if both < TARGET - GIVE else 'on'
            tiers = []
            for T in range(1, 6):
                idx = [k for k, e in enumerate(encs) if e[1] == T]
                tiers.append(st.mean(res[(p, i, d)][k] for p in ('templates', 'custom') for k in idx))
            print(f'  {d:20s} {a:10.0%} {b:8.0%} {st.mean((a, b)):6.0%} {(st.mean((a, b)) - mean) * 100:+8.1f} '
                  f'{hard:5.0%} {deadly:6.0%} {mark:>7s}   '
                  + ' '.join(f'{x:4.0%}' for x in tiers))
        spread = max(st.mean(v) for v in rows.values()) - min(st.mean(v) for v in rows.values())
        print(f'  spread {spread * 100:.1f} points (target: {GIVE * 100:.0f} at most)')


def pairs(N, only=(), same_tree=False):
    """The first Discipline pass's test: swap the two parties' characters of one Path."""
    foes_db = load_foes()
    encs = encounters()
    A, B = PARTIES['templates'], PARTIES['custom']
    base = {p: st.mean(win(PARTIES[p], e, N, foes_db) for e in encs) for p in ('templates', 'custom')}
    print(f'Full parties: templates {base["templates"]:.0%}, custom {base["custom"]:.0%}  ({N} fights per encounter)')
    print(f'{"Path":7s} {"templates Discipline":22s} {"custom Discipline":22s} {"in templates":>14s} {"in custom":>12s} {"mean":>7s}')
    for i, path in enumerate(PATHS):
        if only and path not in only:
            continue
        a, b = A[i], B[i]
        b_in, a_in = (seat(a, b(1).disc), seat(b, a(1).disc)) if same_tree else (b, a)
        into_t = st.mean(win(A[:i] + [b_in] + A[i + 1:], e, N, foes_db) for e in encs) - base['templates']
        into_c = st.mean(win(B[:i] + [a_in] + B[i + 1:], e, N, foes_db) for e in encs) - base['custom']
        # positive: the custom Discipline is stronger than the template one
        gap = (into_t - into_c) / 2
        print(f'{path:7s} {a(1).disc:22s} {b(1).disc:22s} {into_t:+14.0%} {-into_c:+12.0%} {gap:+7.0%}')
    print('A + means the custom party\'s Discipline wins more in that seat.')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == 'pairs':
        args = args[1:]
        pairs(int(args[0]) if args and args[0].isdigit() else 300, [a for a in args if a in PATHS], 'same-tree' in args)
    else:
        main(int(args[0]) if args and args[0].isdigit() else 300, [a for a in args if a in PATHS])
