"""Linked fights for the KSBD draft rules: what rests and Wounds do over an adventure.

table.py plays single fights from full HP. This plays an adventure: six of its
encounters in a row at one Tier (Standard, Hard, Standard, long rest, Standard,
Hard, Deadly), carrying HP, Wounds, Halo and Scars from fight to fight, under
different rest rules. The results are on docs/rules/simulated-playtest.md (Rests and Wounds).

Run: python3 tools/combat-sim/adventure.py compare [N]   (every rest rule, N adventures per Tier and party)
     python3 tools/combat-sim/adventure.py bad [N]       (the same, but everyone starts with a Wound: a fight gone wrong)
     python3 tools/combat-sim/adventure.py long [N]      (nine fights and two long rests)
     python3 tools/combat-sim/adventure.py spiral [N]    (one fight started with 0-6 Wounds in the party)

How it counts:
- A Wound for every defeat (a character rescued and dropped again takes two),
  or at most one a fight (`cap`). Each locks a quarter of maximum HP.
- Four Wounds and the character is out for the rest of the adventure. Nobody
  replaces them and the foes stay the same.
- A lost fight does not end the adventure: the party gets away with its Wounds
  and plays on, so later fights show what the loss cost.
- A session is three fights: Scars come back after the third.
- Healing abilities used between fights are left out, so real parties do better.
"""
import os
import random
import sys
from concurrent.futures import ProcessPoolExecutor

import table as t

ORDER = ['Standard', 'Hard', 'Standard', 'Standard', 'Hard', 'Deadly']
LONG = ['Standard', 'Hard', 'Standard'] + ORDER  # a long rest follows every third fight
FIGHT_RULES = dict(t.RULES, halo_carry=False)  # Halo is carried here instead

# half: a character at a quarter or less climbs to half. clear: Wounds a long rest clears.
# short: the heal after a fight is a short rest, which puts Halo out. every: a long rest after every fight.
# cap: Wounds one character can take in one fight.
REST = {
    'old, a long rest every fight': dict(half=False, clear=9, short=True, every=True, cap=9),
    'old, a long rest after three': dict(half=False, clear=9, short=True, every=False, cap=9),
    'ICON: Wounds last': dict(half=True, clear=0, short=False, every=False, cap=9),
    'ICON, one Wound a fight at most': dict(half=True, clear=0, short=False, every=False, cap=1),
    'now: a long rest clears one': dict(half=True, clear=1, short=False, every=False, cap=9),
    'now, one Wound a fight at most': dict(half=True, clear=1, short=False, every=False, cap=1),
    'ICON, no climb to half': dict(half=False, clear=0, short=False, every=False, cap=9),
}


def encounter(T, kind):
    """A Tier's encounter of this budget. Tier I has no Deadly one, so its second Hard fight stands in."""
    of = {k: [e for e in t.ENCOUNTERS if e[1] == T and e[2] == k] for k in ('Standard', 'Hard', 'Deadly')}
    return (of[kind] or of['Hard'][1:])[0]


def climb(hp, full, wounds, half):
    """HP after a fight: up to the next quarter of the bar, never past the Wounds."""
    q = full // 4
    if half and hp <= q:
        to = full // 2
    else:
        to = next((m for m in (q, full // 2, full * 3 // 4, full) if m > hp), full)
    return max(1, min(to, full - wounds * q))


def play(party, enc, state, foes_db, seed):
    """One fight from a saved state {name: dict(hp, w, halo, scar)}; updates it and returns the result."""
    rng = random.Random(seed)
    random.seed(seed)
    pcs = [p for p in t.build_party(party, enc[1]) if state.get(p.name, {}).get('w', 0) < 4]
    full = {p.name: p.maxHP for p in pcs}
    fight = t.Fight(pcs, t.build_foes(enc[3], foes_db), rng, FIGHT_RULES)
    for p in pcs:
        s = state.setdefault(p.name, dict(hp=p.maxHP, w=0, halo=0, scar=False))
        p.maxHP -= s['w'] * (p.maxHP // 4)
        p.HP = min(s['hp'], p.maxHP)
        p.halo = max(p.halo, s['halo'])
        p.scar = s['scar']
    fell = dict.fromkeys(full, 0)
    defeat = fight.defeat

    def counted(u, src):
        if u.name in fell and u.side == 'pc' and u.owner is None:
            fell[u.name] += 1
        defeat(u, src)
    fight.defeat = counted
    _, won = fight.run()
    for p in pcs:
        t.drop_halo(p)
        state[p.name].update(hp=max(0, p.HP) if not p.down else 0, halo=max(0, min(5, p.halo - 2)), scar=p.scar)
    return won, fell, full


def adventure(party, T, rule, foes_db, seed, order=ORDER, start=0):
    state, out = {}, []
    if start:
        for p in t.build_party(party, T):
            state[p.name] = dict(hp=p.maxHP, w=start, halo=0, scar=False)
    for i, kind in enumerate(order):
        rest = i % 3 == 2
        before = sum(s['w'] for s in state.values())
        if sum(s['w'] < 4 for s in state.values()) == 0 and state:
            out.append((False, before, 0))
            continue
        won, fell, full = play(party, encounter(T, kind), state, foes_db, seed * 10 + i)
        for n, k in fell.items():
            s = state[n]
            s['w'] = min(4, s['w'] + min(k, rule['cap']))
            if s['w'] >= 4:
                continue
            if rule['every'] or rest:
                s['w'] = max(0, s['w'] - rule['clear'])
                s['hp'], s['halo'] = full[n] - s['w'] * (full[n] // 4), 0
            else:
                s['hp'] = climb(s['hp'], full[n], s['w'], rule['half'])
                if rule['short']:
                    s['halo'] = 0
            if rest:
                s['scar'] = False
        out.append((won, before, sum(fell.values())))
    return out, sum(s['w'] >= 4 for s in state.values())


def job(a):
    kind, party, T, arg, N = a
    foes_db = t.load_foes()
    if kind != 'spiral':
        return [adventure(party, T, REST[arg], foes_db, i, LONG if kind == 'long' else ORDER, kind == 'bad')
                for i in range(N)]
    budget, wounds = arg
    enc = encounter(T, budget)
    won = new = 0
    for i in range(N):
        names = [p.name for p in t.build_party(party, T)]
        random.Random(i).shuffle(names)
        state = {n: dict(hp=999, w=0, halo=0, scar=i % 2 == 0) for n in names}
        for k in range(wounds):
            state[names[k % 4]]['w'] += 1
        w, fell, _ = play(party, enc, state, foes_db, i)
        won += w is True
        new += sum(fell.values())
    return won / N, new / N


def mean(x):
    x = list(x)
    return sum(x) / len(x) if x else 0


def compare(N, pool, kind='compare'):
    order = LONG if kind == 'long' else ORDER
    last = len(order) - 1
    cells = [(p, T) for p in ('templates', 'custom') for T in range(1, 6)]
    runs = list(pool.map(job, [(kind, p, T, r, N) for r in REST for p, T in cells]))
    head = ' '.join(f'{i + 1}:{k[:4]}' for i, k in enumerate(order))
    print(f'{"rest rule":32s} won, by fight ({head}) | won all before the last | Wounds going into it | lost a hero | mean heroes lost')
    for i, name in enumerate(REST):
        part = runs[i * len(cells):(i + 1) * len(cells)]
        for label, sel in [('all', part), ('  templates', part[:5]), ('  custom', part[5:])] + \
                          [(f'  Tier {T}', [part[T - 1], part[T + 4]]) for T in range(1, 6)]:
            a = [x for c in sel for x in c]
            by = ' '.join(f'{mean(o[k][0] is True for o, _ in a):6.0%}' for k in range(len(order)))
            print(f'{name if label == "all" else label:32s} {by} | {mean(all(f[0] is True for f in o[:last]) for o, _ in a):4.0%}'
                  f' | {mean(o[last][1] for o, _ in a):4.1f} | {mean(d > 0 for _, d in a):4.0%} | {mean(d for _, d in a):.2f}')


def spiral(N, pool):
    cells = [(p, T) for p in ('templates', 'custom') for T in range(1, 6)]
    args = [(b, w) for b in ('Standard', 'Hard', 'Deadly') for w in (0, 1, 2, 3, 4, 6, 8)]
    runs = list(pool.map(job, [('spiral', p, T, a, N) for a in args for p, T in cells]))
    print('Wounds spread over the party, HP otherwise full: win rate (new Wounds)')
    for i, (b, w) in enumerate(args):
        part = runs[i * len(cells):(i + 1) * len(cells)]
        print(f'{b:9s} {w} Wounds: {mean(x[0] for x in part):4.0%} ({mean(x[1] for x in part):.1f})')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'compare'
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 200
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        spiral(n, ex) if cmd == 'spiral' else compare(n, ex, cmd)
