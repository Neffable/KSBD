"""Ways to make foes dangerous (docs/rules/foes.md, "Building a foe"; docs/rules/playtest.md, "Foes roll more dice").

Every foe used to add 3 x its Tier to each Strike that hits. This swaps some or all of that for things a
party can see coming and answer, in the mock fights of table.py, and prints how each one plays: fights won
and HP left against the targets, what a hit is made of, how often one blow takes most of a hero's HP, and
what taking Flame off the foes is worth.

An option is a dict; every number can be a list, one for each Tier:
  flat   extra damage on each Strike that hits, in place of 3 x Tier
  dice   (count, size) of the dice for every 3 Flame a foe wagers, in place of (1, 6);
         or a dict of them by kind of foe
  start  more Flame at the start of the fight
  gain   more Flame at the start of each turn
  windup extra damage on a heavy blow. A foe readies it in place of a Strike, keeping its Flame, and it lands
         on its next turn. A status that isn't Poisoned breaks it
  rider  a status a big foe's (elite, Legend, or anyone with 'all') Strike leaves for a turn when it hits
The rule now is 'less flat damage'. 'more dice' was the rule for a day (playtest.md, "Same dice, bonus damage").
Run: python3 tools/combat-sim/threat.py [N] [option name ...]      (300 fights each, about 10 s an option on 4 cores)
"""
import os
import statistics as st
import sys
from collections import Counter
from multiprocessing import Pool

import sim
import table

FLAT = [3, 6, 9, 12, 15]
OPTIONS = {
    'flat damage': {},  # the rule before: 3 x Tier
    'less flat damage': dict(flat=[2, 4, 6, 8, 10]),  # the rule now: sim.FOE_BONUS x Tier
    'no extra damage': dict(flat=0),
    # the four that came closest to the same difficulty, one of each kind
    'more dice': dict(flat=0, dice=(2, 6), start=1),
    'more Flame': dict(flat=0, gain=3),
    'nastier hits': dict(flat=[2, 4, 6, 8, 10], rider='all'),
    'heavy blows': dict(flat=[1, 2, 3, 4, 5], windup=[8, 16, 24, 32, 40]),
}
RIDERS = {'brute': 'Prone', 'skirmisher': 'Poisoned', 'artillery': 'Blinded', 'controller': 'Dazed', 'leader': 'Vulnerable', 'defender': 'Weakened'}


def at(v, T):
    return v[min(T, 5) - 1] if isinstance(v, list) else v


# This study was run while the test's foes had only their numbers, and its numbers are for that.
table.RULES.update(foe_text=False, foe_range=False)


class Fight(table.Fight):
    opt = {}
    drain = 0  # Flame the party takes off the foe with the most, each round

    def __init__(self, pcs, foes, rng, rules):
        super().__init__(pcs, foes, rng, rules)
        self.hits = []
        for f in foes:
            f.F = min(10, f.F + at(self.opt.get('start', 0), f.T))
            f.wound = None
            f.extra = at(self.opt.get('flat', FLAT), f.T)

    def blow(self, a, w, label, single):
        if a.side != 'foe':
            return super().blow(a, w, label, single)
        key = (id(a), self.turn_id, label, w)
        if single or getattr(self, 'area_blow', (None,))[0] != key:
            dice = self.opt.get('dice', (1, 6))
            n, size = dice.get(a.kind, (1, 6)) if isinstance(dice, dict) else at(dice, a.T)
            d = sum(self.rng.randint(1, size) for _ in range(w // 3 * n)) + w % 3
            self.area_blow = (key, d)
        d = self.area_blow[1]
        heavy = 0
        if a.wound == 'now':
            heavy = at(self.opt['windup'], a.T)
            a.wound = None if single else a.wound  # an area is heavy for everyone in it
        flat = a.extra
        self.last_blow = (d, flat + a.Edge, heavy, w)
        return d + flat + heavy

    def damage(self, t, d, src=None, area=False, pierce_vigor=False, what='hit'):
        blow, self.last_blow = getattr(self, 'last_blow', None), None
        before = t.HP + t.vig
        out = super().damage(t, d, src, area, pierce_vigor, what)
        if blow and t.side == 'pc' and not t.mob and src is not None and src.side == 'foe':
            self.hits.append((d, d / t.maxHP, *blow, before / t.maxHP, d >= before))
            who = self.opt.get('rider')
            if who and t.alive() and (who == 'all' or src.kind in ('elite', 'Legend')):
                s = RIDERS.get(src.role)
                if s:
                    self.status(t, s, 1, src=src)
        return out

    def status(self, t, s, dur=1, src=None):
        super().status(t, s, dur, src)
        if t.side == 'foe' and getattr(t, 'wound', None) and s != 'Poisoned' and t.S(s):
            t.wound = None
            self.count['broken'] += 1

    def foe_turn(self, f):
        self.count = getattr(self, 'count', Counter())
        if self.drain and getattr(self, 'drained', 0) != self.round:
            self.drained = self.round
            big = max((x for x in self.foes if x.alive()), key=lambda x: x.F)
            big.F = max(0, big.F - self.drain)
        gain = at(self.opt.get('gain', 0), f.T)
        if gain:
            self.add_flame(f, gain)
        if 'windup' in self.opt and not f.mob:
            if f.wound == 'ready':
                f.wound = 'now'  # this turn's Strike is the heavy one
                self.count['heavy'] += 1
            elif f.wound is None and not f.S('Stunned') and self.round % 2 == 1:
                return self.wind(f)
        super().foe_turn(f)
        if f.wound == 'now':
            f.wound = None

    def wind(self, f):
        """Close in, Press, and ready the heavy blow: a turn with no Strike."""
        acts = self.start_turn(f)
        f.acted = True
        pcs = self.enemies(f)
        if not f.alive() or not pcs:
            return
        d = min(table.band(f, p) for p in pcs)
        t = self.rng.choice([p for p in pcs if table.band(f, p) <= max(d, f.reach)])
        if table.band(f, t) > f.reach and not f.moved:
            self.foe_step(f, t)
        if acts >= 2 and table.band(f, t) <= f.reach:
            self.press(f, t)
        if acts >= 1 and f.alive():
            f.wound = 'ready'
            self.count['wound'] += 1
        self.end_turn(f)

    def start_turn(self, u):
        if not hasattr(self, 'count'):
            self.count = Counter()
        return super().start_turn(u)


def one(job):
    """One sample fight, N times: (party, encounter index, option, drain, N)."""
    party, i, opt, drain, N = job
    label, T, level, enc = table.ENCOUNTERS[i]
    Fight.opt, Fight.drain = opt, drain
    table.Fight = Fight
    foes = one.foes = getattr(one, 'foes', None) or table.load_foes()
    for f in foes.values():
        f['role'] = f['role'] or ''
    rules = dict(table.RULES, foe_edge_T=0)
    table.HALO_END.clear()
    r = dict(level=level.split()[0], T=T, label=label, party=party, won=0, hp=[], rounds=0, down=0, hits=[], n=Counter())
    for s in range(N):
        f, rounds, w = table.one_fight(party, label, foes, seed=s, rules=rules)
        r['won'] += (w is True) / N
        r['rounds'] += rounds / N
        r['down'] += f.metrics['defeats'] / N
        if w is True:
            r['hp'].append(sum(max(0, p.HP) for p in f.pcs) / sum(p.maxHP for p in f.pcs))
        r['hits'] += f.hits
        r['n'].update(getattr(f, 'count', {}))
    r['hp'] = st.mean(r['hp']) if r['hp'] else 0
    return r


def measure(pool, options, N=300, drain=0):
    """{name: rows} for {name: option}."""
    jobs = [(k, (p, i, o, drain, N)) for k, o in options.items() for p in ('templates', 'custom') for i in range(len(table.ENCOUNTERS))]
    out = {k: [] for k in options}
    for (k, _), r in zip(jobs, pool.map(one, [j for _, j in jobs], chunksize=1)):
        out[k].append(r)
    return out


def corr(x, y):
    mx, my = st.mean(x), st.mean(y)
    sx, sy = sum((a - mx) ** 2 for a in x), sum((b - my) ** 2 for b in y)
    return sum((a - mx) * (b - my) for a, b in zip(x, y)) / (sx * sy) ** .5 if sx and sy else 0


def show(name, rows, drained=None):
    m = lambda k, rs: st.mean(r[k] for r in rs)
    by = lambda key, v: [r for r in rows if r[key] == v]
    print(f'\n== {name}')
    print('  ' + '  '.join(f"{lv} {m('won', by('level', lv)):.0%}/{m('hp', by('level', lv)):.0%}" for lv in ('Standard', 'Hard', 'Deadly'))
          + f"   rounds {m('rounds', rows):.1f}  heroes down {m('down', rows):.2f}")
    print('  by Tier   ' + '  '.join(f"{T}: {m('won', by('T', T)):.0%}/{m('hp', by('T', T)):.0%}" for T in range(1, 6)))
    h = [x for r in rows for x in r['hits']]
    lo = [x[1] for x in h if x[5] <= 4]
    hi = [x[1] for x in h if x[5] >= 7]
    print(f"  a hit: {st.mean(x[0] for x in h):.1f} damage, {st.mean(x[1] for x in h):.0%} of the hero's HP; "
          f"from Flame {sum(x[2] for x in h) / sum(x[2] + x[3] + x[4] for x in h):.0%}; "
          f"wagers of 4 or less {st.mean(lo) if lo else 0:.0%} of HP, 7 or more {st.mean(hi) if hi else 0:.0%}; link {corr([x[5] for x in h], [x[1] for x in h]):.2f}")
    print(f"  hits a fight {len(h) / sum(1 for r in rows) / N:.1f}; three quarters of a hero's HP or more in one hit {st.mean(x[1] >= .75 for x in h):.1%}; "
          f"dropped from half HP or more {st.mean(x[7] and x[6] >= .5 for x in h):.1%}")
    n = sum((r['n'] for r in rows), Counter())
    if n:
        print('  ', dict(n))
    if drained:
        d = lambda rs: m('won', [r for r in rs if r['level'] != 'Standard'])
        print(f"  taking 3 Flame a round off the foes: Hard and Deadly won {d(rows):.0%} -> {d(drained):.0%}")


if __name__ == '__main__':
    args = sys.argv[1:]
    N = int(args.pop(0)) if args and args[0].isdigit() else 300
    pick = {k: v for k, v in OPTIONS.items() if not args or k in args}
    with Pool(os.cpu_count()) as pool:
        plain, less = measure(pool, pick, N), measure(pool, pick, N, drain=3)
    for k in pick:
        show(k, plain[k], less[k])
