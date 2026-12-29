"""Invincible Heavy Crashing Wave, node by node, in table.py's fights (bands, pushes, foes with their moves).

One fighter who owns nothing and wears no armour, on each of the twelve Iron, Edge and Breath Disciplines in
turn, with and without the tree: how much more often the fight is won. Parties and alone, foes and budgets from
level.py; nobody else has a tree or bought spells. Each build is played up one branch to its keystone before it
spends elsewhere. In each fight one band in four has a wall to be thrown into, and one in sixteen a drop
(scene=0 takes both away).

Run: python3 crashing_wave.py N 'era:build[&key=value...]' ...  [modes=party,solo] [t=12345]
     era: old | new; build: wave | low | off; keys: +Node, -Node, burden, cups, scene and the numbers in make()
Not played: Whatever's to Hand, Feet Like Roots, Unstoppable Push, Tide Pulls In, nodes shared with other trees,
the capstone, and size.
"""
import random
import statistics as st
import sys
from collections import Counter, defaultdict
from multiprocessing import Pool

import level as L
import sim
import table
import winrates as W
from table import at_close, band

DISCS = L.DISCIPLINES['Iron'] + L.DISCIPLINES['Edge'] + L.DISCIPLINES['Breath']
COUNT = (3, 5, 8, 11, 15)  # nodes besides the Form at each Tier
LAST = ['Riptide', 'Old Friend, the Jug', 'Nothing to Cling To', 'Many Against One']
ORDER = {
    'wave': ['High Tide', 'Undertow', "Mendicant's Body", 'Breaking Wave', 'Ripples Spread', 'Heavy Crash', 'One Hundred Thirty', 'Second Wave',
             'Tsunami', 'Shout That Moves the Sea', "Mendicant's Vow"] + LAST,
    'low': ["Mendicant's Vow", "Mendicant's Body", 'High Tide', 'Old Friend, the Jug', 'Nothing to Cling To', 'Many Against One', 'Nowhere Left to Fall',
            'Begging Bowl', 'The First Step to Royalty', 'Swinging Wide', 'Weather the Storm', 'Undertow', 'Breaking Wave', 'One Hundred Thirty', 'Heavy Crash'],
    'off': ['Driving Force', "Whatever's to Hand", 'High Tide', 'By the Ankle', 'Cliff Edge', 'Undertow', 'Wave Off the Mountain', "Kin Kiran's Fall",
            'Crushing Return', 'Breakers', 'Breaking Wave', 'Heavy Crash', 'One Hundred Thirty', "Mendicant's Body", 'Old Friend, the Jug']}
STAT = Counter()


def make(u, era, build, T, mods):
    """Give the fighter the tree."""
    u.low, u.era = set(ORDER[build][:COUNT[T - 1]]), era
    if era == 'new' and 'Breakers' in u.low:
        u.low = set([n for n in ORDER[build] if n != 'Breakers'][:COUNT[T - 1]])
    k = dict(burden=0, cups=3, twice=1, vow=1, body=1, cling=1, stumble=1, ripple=1, bowl=1, royal=1, crash=1, prone=3, far=1, sober=1)
    for x in mods:
        if x[0] == '+':
            u.low.add(x[1:])
        elif x[0] == '-':
            u.low.discard(x[1:])
        else:
            a, b = x.split('=')
            k[a] = float(b) if '.' in b else int(b)
    u.k, u.cups, u.waved, u.alms, u.bowl_r, u.ankle, u.fall_ready = k, 0, None, 0, 0, 0, False
    a, b = sim.ARMOUR[u.armour]  # no armour in this stance
    u.G -= a
    u.Armor -= b
    u.armour = 'none'
    return u


class Fight(table.Fight):
    me, scene = None, {}

    def n(self, node, u=None):
        return self.me is not None and self.me.low and (u is None or u is self.me) and self.me.alive() and node in self.me.low

    def new(self):
        return self.me.era == 'new'

    def near(self, x):
        return [f for f in self.foes if f.alive() and at_close(f, x)]

    def depth(self):
        u, odds = self.me, self.near(self.me)
        d = 1 - u.k['burden'] + u.cups + u.bloodied() + (len(odds) > 1 or any(f.mob for f in odds))
        if not self.new() and 'The First Step to Royalty' in u.low:
            d += 1
        cap = 99 if 'One Hundred Thirty' in u.low else (u.T + 1) // 2 + 2
        return max(0, min(cap, d)) + u.alms

    def half(self, most=3):
        return min(most, (self.depth() + 1) // 2)

    def aim(self):
        u = self.me
        if self.new() and 'The First Step to Royalty' in u.low and u.bloodied() and u.k['sober']:
            return 0
        return max(0, u.cups - (2 if 'Old Friend, the Jug' in u.low else 1))

    # the turn: a cup, the bowl
    def start_turn(self, u):
        acts = super().start_turn(u)
        if u is not self.me or not u.low or not u.alive():
            return acts
        es = [f for f in self.foes if f.alive()]
        crowd = len(es) > 2 or any(f.mob for f in es)
        free = 3 if self.new() and 'The First Step to Royalty' in u.low and u.bloodied() and u.k['sober'] else 2 if self.n('Old Friend, the Jug') else 1
        if u.cups < u.k['cups'] and (u.cups < free or crowd and self.depth() < (99 if self.n('One Hundred Thirty') else (u.T + 1) // 2 + 2)):
            u.cups += 1
        if self.n('Begging Bowl') and not u.once['bowl']:
            if self.new():
                if len(self.near(u)) >= 2 or self.round >= 2 and self.near(u):
                    u.once['bowl'], u.bowl_r = 1, self.round
            else:
                give = [p for p in self.pcs if p is not u and p.alive() and p.F > 0 and band(p, u) <= 1]
                if len(give) > 1:
                    u.once['bowl'] = 1
                    for p in give:
                        p.F -= 1
                    self.add_flame(u, len(give))
        if not self.new() and self.n('The First Step to Royalty') and u.bloodied():
            self.add_flame(u, 1)
        return acts

    def end_turn(self, u):
        super().end_turn(u)
        if u is self.me and u.low and u.bowl_r != self.round:
            u.alms = 0

    # the Form
    def strike(self, a, t, wager=None, label='Strike', **kw):
        me = self.me
        if not me.low:
            return super().strike(a, t, wager, label, **kw)
        if a is not me:
            if a.side == 'pc' and getattr(t, 'wide', False):
                t.wide = False
                kw['boons'] = kw.get('boons', 0) + 1
            r = super().strike(a, t, wager, label, **kw)
            if a.side == 'foe' and t is me and isinstance(r, int) and me.alive():
                if me.bowl_r and me.bowl_r in (self.round, self.round - 1) and me.k['bowl']:
                    me.alms += 1
                    STAT['alms'] += 1
                if self.new() and self.n('The First Step to Royalty') and me.k['royal'] and at_close(a, me) and me.once['fell_r'] != self.round and a.alive():
                    me.once['fell_r'] = self.round  # knocked off their feet and into the one who did it
                    STAT['fell'] += 1
                    self.wave(a, start=True, why='fell')
            return r
        d = 0
        if self.n('Nothing to Cling To') and not me.k['burden']:
            d += self.half() * me.k['cling'] if self.new() and me.k['cling'] else int(self.depth() >= 3)
        d += me.ankle
        me.ankle = 0
        kw['edge'] = kw.get('edge', 0) + d
        kw['bonus_hit'] = kw.get('bonus_hit', 0) - self.aim()
        if self.n('The First Step to Royalty') and me.bloodied():
            kw['boons'] = kw.get('boons', 0) - min(0, self.scale(a, t))
        close, single = at_close(a, t), kw.get('single', True)
        f0 = a.F
        r = super().strike(a, t, wager, label, **kw)
        if not me.alive() or not close or r == 'illegal' or me.waved == self.turn_id:
            return r
        if isinstance(r, int):
            me.waved = self.turn_id
            self.wave(t)
        elif single and self.n('Swinging Wide') and me.cups >= 2:
            if not self.new():
                t.wide = True
            elif me.k['stumble']:
                me.waved = self.turn_id
                STAT['stumble'] += 1
                self.wave(t, why='stumble')
        return r

    def wave(self, t, start=False, why='hit'):
        """The wave from t. start: t is caught as well (it wasn't Struck)."""
        me = self.me
        high = self.n('High Tide') and me.press_hits > 0 and why == 'hit'
        left = self.depth() + high
        short, once = self.n('Breaking Wave'), Counter()
        pool = [f for f in self.foes if f.alive() and (f is not t or start or f.mob) and (at_close(f, t) or short and band(f, t) <= 1)]
        # on a map not everyone at Close to you is at Close to each other
        pool = [f for f in pool if f is t or self.rng.random() < (1 if short and at_close(f, t) else .75)]
        all_ = False
        if self.n('Tsunami') and not me.once['tsunami'] and why == 'hit' and self.lit(me):
            r = 3 if self.n('Shout That Moves the Sea') else 2
            who = [f for f in self.foes if f.alive() and band(f, me) <= r and (f is not t or f.mob)]
            if sum(f.bodies if f.mob else 1 for f in who) >= 4 or len(who) >= 3:
                me.once['tsunami'], pool, left, all_ = 1, who, 99, True
        times = 2 if self.new() and me.k['twice'] and self.n('Tsunami') and not all_ else 1
        plus = 1 if self.n('Tsunami') and not (self.new() and me.k['twice']) else 0
        if why == 'hit' and self.new() and self.n('Ripples Spread') and not t.alive():
            left += me.k['ripple']
        n, caught, last = 0, [], None
        while left > 0:
            mobs = [f for f in pool if f.alive() and f.mob]
            rest = sorted([f for f in pool if f.alive() and not f.mob and once[id(f)] < times and (f is not last or f is t and start and not n)], key=lambda f: (once[id(f)], f.HP))
            if times == 2 and not rest and not mobs and t.alive() and not t.mob and last is not None and last is not t and once[id(t)] < 1:
                rest = [t]  # back into the one you Struck
            if start and not n and t.alive():
                f = t
            elif mobs and (not rest or len(rest) * times < left):
                f = mobs[0]
            elif rest:
                f = rest[0]
            else:
                break
            n += 1
            left -= 1
            once[id(f)] += 1
            STAT['bodies'] += 1
            if f.mob:
                self.damage(f, 1, me)
            else:
                dmg = max(1, n + 1 + plus - f.armor())
                self.damage(f, dmg, me)
                caught.append((f, dmg))
            last = f
            if not f.alive() and self.new() and self.n('Ripples Spread'):
                left += me.k['ripple']
        STAT['waves'] += 1
        if caught and self.n('Heavy Crash') and last is caught[-1][0]:
            self.damage(last, (me.T + 1) // 2, me)
        if len(caught) > 1 and self.n('Second Wave') and not me.once['back']:
            me.once['back'] = 1
            for f, dmg in caught[:-1]:
                self.damage(f, dmg, me)
        self.carry(t, [f for f in dict.fromkeys(x for x, _ in caught)] + [f for f in pool if f.mob and once[id(f)]], why)

    # where they land
    def carry(self, t, caught, why):
        me = self.me
        if why == 'fell':
            return
        out = [f for f in dict.fromkeys(caught + ([t] if why == 'hit' else [])) if f.alive()]
        wet = me.k['prone'] and self.depth() >= me.k['prone'] if self.new() else True
        if self.n('Driving Force') and out:
            far = 1 + self.n('Crushing Return')
            if self.new() and self.n('Wave Off the Mountain') and me.k['far']:
                far += self.half() - 1
            if self.n('Cliff Edge') and any(self.lands(f, far, out) for f in out) or far >= 2:
                for f in out:
                    if f.alive():
                        self.throw(f, far, out)
                return
        if self.n('Undertow'):
            for f in caught:
                if f.alive() and f.pos != me.pos:
                    f.pos += 1 if f.pos < me.pos else -1
                    if self.n('Riptide') and wet and not f.mob:
                        self.status(f, 'Prone', src=me)
                elif f.alive() and self.new() and self.n('Riptide') and wet and me.k.get('dunk') and not f.mob:
                    self.status(f, 'Prone', src=me)

    def lands(self, f, far, out):
        me = self.me
        d = 1 if f.pos >= me.pos else -1
        for i in range(1, far + 1):
            p = f.pos + d * i
            thing = 'wall' if not table.FIELD[0] <= p <= table.FIELD[1] else self.scene.get(p)
            if thing == 'drop' and (f.kind not in ('elite', 'Legend') or f.kind == 'elite' and self.n('Wave Off the Mountain')):
                return True
            if self.new() and me.k['crash'] and (thing == 'wall' or any(x.alive() and x not in out and x.pos == p for x in self.foes)):
                return True
            if not self.new() and self.n('Crushing Return') and any(x.alive() and x not in out and x.pos == p for x in self.foes):
                return True
        return False

    def throw(self, f, far, out):
        me = self.me
        d = 1 if f.pos >= me.pos else -1
        for _ in range(far):
            p = f.pos + d
            thing = 'wall' if not table.FIELD[0] <= p <= table.FIELD[1] else self.scene.get(p)
            if self.n('Cliff Edge') and thing == 'drop' and (f.kind not in ('elite', 'Legend') or f.kind == 'elite' and self.n('Wave Off the Mountain')):
                STAT['drops'] += 1
                self.defeat(f, me)
                return
            if thing == 'wall':
                if self.new() and self.n('Cliff Edge') and me.k['crash']:
                    STAT['walls'] += 1
                    self.damage(f, me.T + 2 + (me.Edge if self.n('Crushing Return') else 0) if self.n("Kin Kiran's Fall") else self.crash(), me)
                if not table.FIELD[0] <= p <= table.FIELD[1]:
                    return
                f.pos = p
                return
            f.pos = p
            o = next((x for x in self.foes if x.alive() and x is not f and x not in out and x.pos == p), None)
            if o is not None and (self.new() and self.n('Cliff Edge') and me.k['crash'] or not self.new() and self.n('Crushing Return')):
                STAT['crashes'] += 1
                for x in (f, o):
                    self.damage(x, self.crash() if self.new() else me.Edge, me)
                    if self.n('Breakers') and not self.new():
                        self.status(x, 'Prone', src=me)
                if not f.alive():
                    return

    def crash(self):
        me = self.me
        return (me.T + 1) // 2 + (me.Edge if self.n('Crushing Return') else 0)

    # taking it
    def guard_vs(self, a, t):
        g = super().guard_vs(a, t)
        if t is self.me and a.side == 'foe' and self.n("Mendicant's Vow") and not t.k['burden']:
            g += self.half() if self.new() and t.k['vow'] else 1
        return g

    def attack_roll(self, a, t, extra_boons=0, art=False):
        out = super().attack_roll(a, t, extra_boons, art)
        if t is self.me and a.side == 'foe' and self.n('Many Against One') and self.depth() >= 2:
            out = (out[0] - min(2, max(0, len(self.near(t)) - 1)), out[1])
        return out

    def press(self, a, t, bonus=0, *x, **kw):
        if a is self.me and self.me.low:
            bonus -= self.aim()
        if a.side == 'pc' and getattr(t, 'wide', False):
            t.wide, bonus = False, bonus + 2
        return super().press(a, t, bonus, *x, **kw)

    def on_drop(self, a, t):
        super().on_drop(a, t)
        if a is self.me and a.low and self.now is a and self.n('By the Ankle'):
            a.ankle = a.T

    def damage(self, t, d, src=None, area=False, **kw):
        me = self.me
        if t is me and me.low and src is not None and src.side == 'foe' and me.alive() and d > 0:
            if area and self.n('Weather the Storm') and self.interrupt_free(me):
                self.spend_interrupt(me)
                d = (d + 1) // 2
            if self.n("Mendicant's Body") and me.bloodied():
                d = max(1, d - (self.half() if self.new() and me.k['body'] else 1))
            if self.n('Nowhere Left to Fall') and me.fall_ready and not me.k['burden'] and d >= me.HP + me.vig:
                me.fall_ready, me.HP, me.vig = False, 1, 0
                return 0
        return super().damage(t, d, src, area=area, **kw)


def play(mode, disc, T, lvl, i, name, db, halo):
    seed = f'level {mode} {T} {lvl} {i}'
    rng = random.Random(seed)
    enc = L.lineup(db, mode, T, lvl, rng)
    me = random.Random(seed + ' me')
    hero = L.member(disc, T, me, 'Hero')
    hero.low = set()
    place = random.Random(seed + ' place')
    scene = {p: 'wall' if x < .25 else 'drop' if x < .3125 else None for p, x in ((p, place.random()) for p in range(-1, 5))}
    fall = place.random() < 1 / 3  # once a session, about three fights
    if name:
        spec, *mods = name.split('&')
        era, build = spec.split(':')
        make(hero, era, build, T, mods)
        hero.fall_ready = fall
        if not hero.k.get('scene', 1):
            scene = {}
    pcs = [hero]
    if mode == 'party':
        pcs += [L.member(d, T, rng, f'Ally {k}') for k, d in enumerate(rng.choice(L.ALL) for _ in range(3))]
        pcs.sort(key=lambda p: L.PATHS.index(p.path))
    foes = table.build_foes(enc, db, 4 if mode == 'party' else 1)
    if mode == 'solo':
        hero.maxHP = hero.HP = hero.maxHP + 6
        hero.F = min(10, hero.F + 4)
        for f in foes:
            if f.mob:
                f.bodies = f.start_bodies = f.bodies * .8
            if f.kind == 'elite':
                f.turns = 1
    lone = len(foes) == 1 and not foes[0].mob
    table.HALO_END.clear()
    table.HALO_END.update({p.name: halo[p.disc] for p in pcs if p.disc in halo})
    f = Fight(pcs, foes, random.Random(seed + ' dice'), {**table.RULES, 'foe_hp': table.RULES['foe_hp'] * L.EASE[mode][T - 1]})
    f.me, f.scene = hero, scene
    random.seed(seed)
    won = f.run()[1] is True
    for p in pcs:
        table.drop_halo(p)
        halo[p.disc] = p.halo
    return won, hero.alive(), f.round, lone


def job(a):
    mode, T, name, start, n = a
    db = job.db = getattr(job, 'db', None) or table.load_foes()
    W.TREES = False
    W.use_settings({**W.LIVE, 'trap_cost': 'action'})
    halo = {}
    STAT.clear()
    return [play(mode, DISCS[i % 12], T, L.LEVELS[i // 12 % 2], i // 24, name, db, halo) for i in range(start, start + n)], Counter(STAT)


def run(names, N, modes, tiers, block=120):
    jobs = [(m, T, x, s, min(block, N - s)) for m in modes for T in tiers for x in ['', *names] for s in range(0, N, block)]
    out, stat = defaultdict(list), defaultdict(Counter)
    with Pool() as pool:
        for (m, T, x, _, _), (r, c) in zip(jobs, pool.map(job, jobs, 1)):
            out[m, T, x] += r
            stat[m, x] += c
    return out, stat


if __name__ == '__main__':
    N, args = int(sys.argv[1]), sys.argv[2:]
    modes = next((a[6:] for a in args if a.startswith('modes=')), 'party,solo').split(',')
    tiers = [int(x) for x in next((a[2:] for a in args if a.startswith('t=')), '12345')]
    names = [a for a in args if ':' in a]
    res, stat = run(names, N, modes, tiers)
    win = lambda m, T, x: 100 * st.mean(r[0] for r in res[m, T, x])
    for m in modes:
        print(f'{m}, {N} fights a cell: win % (gain over no style)')
        for x in ['', *names]:
            c = stat[m, x]
            print(f'  {x or "no style":34s}' + ''.join(f'{win(m, T, x):6.0f}' + (f' ({win(m, T, x) - win(m, T, ""):+5.1f})' if x else ' ' * 8) for T in tiers)
                  + (f'  mean {st.mean(win(m, T, x) - win(m, T, "") for T in tiers):+5.1f}' if x else '')
                  + (f"  lone foe {100 * st.mean(r[0] for T in tiers for r in res[m, T, x] if r[3]):.0f}%" if any(r[3] for T in tiers for r in res[m, T, x]) else '')
                  + f'  up {100 * st.mean(r[1] for T in tiers for r in res[m, T, x]):.0f}%'
                  + ('  a fight: ' + ' '.join(f'{k} {v / N / len(tiers):.1f}' for k, v in sorted(c.items())) if c else ''), flush=True)
