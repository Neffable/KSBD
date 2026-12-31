"""Demon Flips the Cart, node by node, in table.py's fights (bands, pushes, foes with their moves).

One fighter with bare fists, on each of the eight Iron and Breath Disciplines in turn, with and without the
tree: how much more often the fight is won. Parties and alone, foes and budgets from level.py; nobody else has
a tree or bought spells. Each build is played up one branch to its keystone before it spends elsewhere.

Run: python3 demon.py N 'era:build[&key=value...]' ...  [modes=party,solo] [t=12345]
     era: old | new; build: lift | hold | last; keys: fire (damage), +Node, -Node, fuel, meals,
     keys=1 (the keystones' bonuses to the Form, which are gone since 30 December 2026)
Not played: cover, Shut the Damper, Steam Cloud, Last Meal's own explosion, Embers Remain, the capstone.
"""
import random
import statistics as st
import sys
from collections import defaultdict
from multiprocessing import Pool

import level as L
import table
import winrates as W
from table import at_close, band

DISCS = L.DISCIPLINES['Iron'] + L.DISCIPLINES['Breath']
COUNT = (3, 5, 8, 11, 15)  # nodes besides the Form at each Tier
ORDER = {
    'old': {
        'lift': ['One Finger', 'By the Belt', 'Eat Like Three', 'Hurl a Man', 'Ox in the Arms', 'House-Sized Boulder', 'Man Into Men', 'Tear Down the House',
                 'Throw the Ship', 'Landslide', 'Pick Up the Wall', 'Steaming Body', 'Heat Haze', 'Load Bearer', 'Hot to Touch'],
        'hold': ['Steaming Body', 'Load Bearer', 'Eat Like Three', 'Clog the Bridge', 'Heat Haze', 'Dead Men and Horses', 'Burn the Miss', 'Immovable Bulk',
                 'Shoulder It', 'Hot to Touch', 'By the Belt', 'Shut the Damper', 'Share the Table', 'Ox in the Arms', 'Hurl a Man'],
        'last': ['Burning Sweat', 'Burning Blood', 'By the Belt', 'Empty Belly', 'Let It Out', 'Ox in the Arms', 'Red Flush', 'Fire in the Belly',
                 'Last Meal', 'Crimson Flush', 'Scalding Sweat', 'Breath Like a Forge', 'Steaming Body', 'Heat Haze', 'Hot to Touch']}}
ORDER['new'] = ORDER['old']


def make(u, era, build, T, mods):
    """Give the fighter the tree."""
    u.demon, u.era = set(ORDER[era][build][:COUNT[T - 1]]), era
    k = dict(fire=2 if era == 'old' else 3, fuel=0 if build == 'last' else 4, meals=0 if build == 'last' else 3)
    if T == 1:
        k.update(fuel=4, meals=3)  # nobody starves on purpose before Empty Belly
    for x in mods:
        if x[0] == '+':
            u.demon.add(x[1:])
        elif x[0] == '-':
            u.demon.discard(x[1:])
        else:
            a, b = x.split('=')
            k[a] = int(b)
    u.k, u.fuel, u.meals, u.lit_fire = k, k['fuel'], k['meals'], False
    u.empty_plan = build == 'last'
    if 'One Finger' in u.demon and k.get('far', T >= 3):  # from Tier III (House-Sized Boulder) it pays to stand back
        u.reach = max(u.reach, 2 if 'Pick Up the Wall' in u.demon else 1)
    u.heap, u.grip, u.doomed, u.stand, u.ate = 0, None, False, False, False
    return u


class Fight(table.Fight):
    me = None

    def n(self, node, u=None):
        return self.me is not None and self.me.alive() and (u is None or u is self.me) and node in self.me.demon

    def on(self):
        return self.me.lit_fire

    def empty(self):
        return self.me.lit_fire and not self.me.fuel

    def new(self):
        return self.me.era == 'new'

    def bonus(self):  # what the keystones added to the Form, until 30 December 2026
        return self.new() and self.me.k.get('keys', 0)

    def close(self):
        return [f for f in self.foes if f.alive() and at_close(f, self.me)]

    # the fire
    def start_turn(self, u):
        acts = super().start_turn(u)
        if u is not self.me or not u.demon or not u.alive():
            return acts
        es = [f for f in self.foes if f.alive()]
        cost = 2 * u.T - (2 if self.n('Empty Belly') else 0)
        if not u.lit_fire and any(band(u, f) <= u.reach + 2 for f in es):
            u.lit_fire = u.fuel > 0 or u.meals > 0 or u.HP > cost
        elif u.lit_fire and not u.fuel and not u.meals and u.HP <= cost and u.scar:
            u.lit_fire = False  # it would only kill you
        if u.lit_fire and u.meals and u.fuel == 0 or u.meals and u.fuel <= 2 and self.n('Eat Like Three') and not u.once['quick']:
            if self.n('Eat Like Three') and not u.once['quick']:
                u.once['quick'] = 1
                self.eat(u)
            elif acts and (u.HP <= u.maxHP // 2 or len(es) > 1):
                acts -= 1
                self.eat(u)
        return acts

    def standing(self):
        return self.bonus() and 'Last Meal' in self.me.demon and not self.me.once['stand']

    def eat(self, u):
        u.meals -= 1
        u.fuel = min(6, u.fuel + (4 if self.n('Eat Like Three') else 3))
        if self.n('Share the Table') and not u.once['shared']:
            mate = min((p for p in self.pcs if p is not u and p.alive() and at_close(p, u)), key=lambda p: p.HP / p.maxHP, default=None)
            who = ([u] if self.new() else []) + ([mate] if mate else [])
            for p in who:
                p.HP = min(p.maxHP, p.HP + u.T)
            u.once['shared'] = bool(who)

    def end_turn(self, u):
        super().end_turn(u)
        if u is not self.me or not u.demon or not u.alive():
            return
        if u.doomed:
            u.doomed = False
            u.HP = 0
            self.fall(u)
            return
        if not u.lit_fire:
            return
        if u.fuel:
            u.fuel -= 1
            return
        near = self.close()
        self.damage(u, 2 * u.T - (2 if self.n('Empty Belly') and u.k.get('thin', 1) else 0), None, pierce_vigor=True)
        u.ate = True
        if u.alive() and 'Let It Out' in u.demon:
            for f in near:
                self.damage(f, u.T - f.armor(), u)

    def fall(self, u):
        near = self.close() + [p for p in self.pcs if p is not u and p.alive() and at_close(p, u)] if u.lit_fire and not u.fuel else []
        super().defeat(u, None)
        for x in near:  # Combustion
            self.damage(x, max(0, 2 * u.T - x.armor()), u)

    def defeat(self, t, src):
        if t is self.me:
            if self.empty() and self.standing() and self.now is not None:
                t.once['stand'] = 1
                t.HP, t.doomed = 1, True
                return
            if src is None and t.lit_fire and not t.fuel:
                return self.fall(t)
        super().defeat(t, src)

    def damage(self, t, d, src=None, **kw):
        me = self.me
        if t is not me:
            return super().damage(t, d, src, **kw)
        if me.doomed:
            return 0
        if self.bonus() and self.n('Shoulder It') and src is not None and src.side == 'foe' and self.on() and me.fuel and me.once['burnt'] != self.round \
                and d >= min(2 * me.T, me.k.get('burn_at', me.T + 2)) and me.fuel >= me.k.get('price', 1) and (me.fuel > me.k.get('price', 1) or me.meals):
            me.once['burnt'] = self.round
            me.fuel -= me.k.get('price', 1)
            d = max(0, d - me.k.get('burn', 1) * me.T)
        was = t.bloodied()
        out = super().damage(t, d, src, **kw)
        if not self.new() and self.n('Steaming Body') and not was and t.bloodied() and not t.once['steam']:
            t.once['steam'] = 1
            t.vig = min(t.vigmax, t.vig + (t.T + 1) // 2)
        return out

    # what it throws
    def fire_dmg(self):
        me, d = self.me, 0
        if self.on():
            d += me.k['fire']
        if self.n('Ox in the Arms') and not self.new():
            d += 1
        if self.on() and self.n('Throw the Ship') and not self.new():
            d += 1
        if self.empty():
            if self.new():
                d += (me.T if self.n('Fire in the Belly') and me.k.get('belly', 1) == 1 else 2) * self.n('Empty Belly')
            else:
                d += 2 * self.n('Empty Belly') + 2 * self.n('Fire in the Belly') + self.n('Last Meal')
        if not self.new() and self.n('Red Flush') and me.bloodied():
            d += 1
        return d

    def scale(self, a, t, art=False):
        s = super().scale(a, t, art)
        return max(0, s) if a is self.me and self.n('Tear Down the House') and self.on() else s

    def strike(self, a, t, wager=None, label='Strike', **kw):
        me = self.me
        if a.side == 'foe' and t is not me and kw.get('single', True) and self.n('Shoulder It') and at_close(me, t) and t.alive() and me.HP > me.maxHP * .6 \
                and t.HP < t.maxHP * .5 and self.interrupt_free(me):
            self.spend_interrupt(me)
            t = me
        if a is not me or not me.demon:
            return super().strike(a, t, wager, label, **kw)
        d = self.fire_dmg()
        if self.new() and self.n('Fire in the Belly') and me.k.get('belly', 1) == 2 and self.empty() and me.HP + me.vig > 4 * me.T and not me.once['fed', self.turn_id] \
                and not t.mob and t.HP > a.F + a.Edge + d:
            me.once['fed', self.turn_id] = 1  # feed it early
            self.damage(me, 2 * me.T, None, pierce_vigor=True)
            d += 2 * me.T
        if self.empty() and (self.new() or me.bloodied()):
            kw['bonus_hit'] = kw.get('bonus_hit', 0) + (self.n('Red Flush') if self.new() else 0)
        if not self.new() and me.bloodied() and self.n('Crimson Flush'):
            kw['bonus_hit'] = kw.get('bonus_hit', 0) + 1
        if self.new() and self.empty() and self.n('Crimson Flush'):
            kw['no_clash'] = True
        kw['edge'] = kw.get('edge', 0) + d
        plain = label == 'Strike' and kw.get('single', True) and wager is None
        if plain and self.on() and self.lit(me) and self.n('Throw the Ship') and not me.once['ship']:
            tg = [f for f in self.foes if f.alive() and f.pos == t.pos]
            if len(tg) > 1:
                me.once['ship'] = 1
                return self.area(a, tg, 'Throw the Ship', kw)
        if plain and self.on() and self.n('House-Sized Boulder') and band(a, t) >= 1:
            tg = [f for f in self.burst(a, t) if f is t or f.mob or a.F >= self.guard_vs(a, f)]
            if len(tg) > 1:
                return self.area(a, tg, 'Boulder', kw)
        return super().strike(a, t, wager, label, **kw)

    def area(self, a, tg, label, kw):
        w, best = a.F, None
        kw = {k: v for k, v in kw.items() if k in ('edge', 'bonus_hit', 'boons')}
        for f in tg:
            if f.mob or w >= self.guard_vs(a, f):
                r = super().strike(a, f, w, label, single=False, area=True, **kw)
                if isinstance(r, int):
                    best = max(best or 0, r)
        a.F = 0 if best is not None else max(0, a.F - 1)
        return best

    def after_strike_hit(self, a, t, d, wager, crit, declare, label):
        super().after_strike_hit(a, t, d, wager, crit, declare, label)
        me = self.me
        if a is not me or not me.demon:
            return
        thrown = label in ('Boulder', 'Throw the Ship') or band(a, t) >= 1
        if label == 'Throw the Ship' and self.n('Landslide') and t.alive() and not t.mob:
            self.status(t, 'Immobile' if self.new() else 'Prone', src=a)
        if self.bonus() and self.on() and self.n('Throw the Ship') and thrown and t.alive() and not t.mob:
            self.status(t, 'Prone', src=a)
        if self.new() and self.on() and self.n('Throw the Ship') and thrown and t.alive() and a.k.get('back'):
            self.push(a, t, a.k['back'])
        if label in ('Boulder', 'Throw the Ship') or not t.alive():
            return
        far = 3 if self.n('Hurl a Man') else (2 if a.T >= 3 else 1) if self.n('By the Belt') and self.on() and at_close(a, t) else 0
        if self.new() and self.n('Ox in the Arms') and self.on() and at_close(a, t):
            others = [f for f in self.close() if f is not t]
            if others:  # one of them is the club
                o = min(others, key=lambda f: (f.mob, f.HP))
                self.damage(o, max(1, a.Edge + self.fire_dmg() - o.armor()), a)
        if far and t.held_by is None:
            crash = self.collision_behind(a, t, far)
            if crash or a.reach >= 1 and t.reach == 0:
                frm = t.pos
                hit = self.push(a, t, far)
                if hit and self.n('Man Into Men') and (self.new() or self.n('Hurl a Man')):
                    o = next((f for f in self.foes if f.alive() and f is not t and f.pos == t.pos), None)
                    for x in (t, o):
                        if x is not None:
                            self.damage(x, max(1, a.Edge + self.fire_dmg() - x.armor()), a)
                if self.bonus() and self.n('Throw the Ship') and t.alive() and not t.mob and t.pos != frm:
                    self.status(t, 'Prone', src=a)

    def let_go(self):
        g, self.me.grip = self.me.grip, None
        if g is not None and g.held_by is self.me:
            g.held_by = None

    def pick_target(self, u):
        t = super().pick_target(u)
        if u is self.me and u.grip is not None and t is u.grip and u.alive() and u.k.get('swing', 1):
            es = [f for f in self.close() if f is not t]
            if es:
                return min(es, key=lambda e: (max(0, self.guard_vs(u, e) - u.F), e.HP if not e.mob else 0))
        return t

    def pc_acts(self, u):
        super().pc_acts(u)
        if u is self.me and u.grip is not None and (not u.alive() or not u.grip.alive() or not at_close(u, u.grip) or not self.on()):
            self.let_go()

    # being in the way
    def attack_roll(self, a, t, extra_boons=0, art=False):
        if t is self.me and a.side == 'foe' and self.n('Steaming Body') and self.new() and self.on() and band(a, t) >= 1:
            extra_boons -= 1
        if t is self.me and a.side == 'foe' and self.n('Heat Haze') and at_close(a, t) and getattr(self, 'striking', False) and t.once['haze_r'] != self.round:
            t.once['haze_r'] = self.round
            extra_boons -= 1
        return super().attack_roll(a, t, extra_boons, art)

    def press(self, a, t, *x, **kw):
        out = super().press(a, t, *x, **kw)
        if t is self.me and a.side == 'foe' and at_close(a, t) and t.alive() and self.n('Hot to Touch') and (self.on() or not self.new()):
            self.damage(a, max(0, ((t.T + 1) // 2 if self.new() and t.k.get('hot', 2) == 2 else 1) - a.armor() * self.new()), t)
        return out

    def foe_press(self, f, t, **kw):
        rushed = kw.get('boons', 0) > 0
        out = super().foe_press(f, t, **kw)
        if rushed and t is self.me and self.new() and self.n('Immovable Bulk') and self.on() and not f.mob:
            self.status(f, 'Prone', src=t)
        return out

    def on_missed(self, t, a, kind='strike'):
        super().on_missed(t, a, kind)
        if t is self.me and self.n('Burn the Miss') and a.alive() and at_close(a, t):
            self.damage(a, (t.T + 1) // 2, t)

    def on_drop(self, a, t):
        super().on_drop(a, t)
        if a is self.me and self.n('Dead Men and Horses'):
            if self.new():
                if at_close(a, t):
                    a.heap = self.round + 1
            else:
                a.def_until_turn += 1

    def cover(self, a, t):
        c = super().cover(a, t)
        return max(c, 2) if t is self.me and self.new() and t.heap >= self.round and band(a, t) >= 1 else c

    def foe_step(self, f, t):
        me = self.me
        if self.n('Clog the Bridge') and f.pos == me.pos and t.pos != f.pos and t.pos < f.pos:
            return False
        frm = f.pos
        out = super().foe_step(f, t)
        if out and self.new() and self.n('Dead Men and Horses') and me.heap >= self.round and frm != f.pos and f.pos == me.pos:
            f.move_tax = getattr(f, 'move_tax', 0) + 1
        return out

    def push(self, a, t, n=1, label='push'):
        if t is self.me and self.n('Load Bearer') and (self.new() and self.on() or a.T <= t.T):
            return False
        return super().push(a, t, n, label)

    def status(self, t, s, dur=1, src=None):
        if t is self.me and self.new() and self.on() and (s == 'Prone' and self.n('Load Bearer') or s in ('Weakened', 'Poisoned') and self.n('Burning Blood')):
            return
        if t is self.me and not self.new() and s == 'Weakened' and self.n('Burning Blood') and t.bloodied():
            return
        super().status(t, s, dur, src)

    # Burning Sweat: with a crowd at Close in place of the Press, or with an action that has no better use
    def do_press(self, u, t):
        if u is self.me and self.n('Burning Sweat') and len(self.close()) >= u.k.get('crowd', 3) and at_close(u, t) and u.F >= self.guard_vs(u, t):
            return self.sweat(u)
        super().do_press(u, t)

    def set_trap(self, u, t=None):
        if u is self.me and self.n('Burning Sweat') and self.close() and any(f.armor() < u.T for f in self.close()):
            self.sweat(u)
            return True
        return super().set_trap(u, t)

    def sweat(self, u):
        for f in [f for f in self.foes if f.alive() and band(f, u) <= int(self.n('Breath Like a Forge'))]:
            self.damage(f, u.T - f.armor(), u)
            if self.n('Scalding Sweat') and f.alive() and not f.mob:
                f.press += 1


def bare_fists(u):
    we, wh, wd = table.sim.WEAPONS[u.weapon]
    u.Edge -= we
    u.hit -= wh
    u.Def -= wd
    u.weapon, u.quick = 'light', table.sim.LIGHT_FIRST
    return u


def play(mode, disc, T, lvl, i, name, db, halo):
    seed = f'level {mode} {T} {lvl} {i}'
    rng = random.Random(seed)
    enc = L.lineup(db, mode, T, lvl, rng)
    me = random.Random(seed + ' me')
    hero = bare_fists(L.member(disc, T, me, 'Hero'))
    hero.demon, hero.lit_fire, hero.doomed, hero.era, hero.k, hero.grip = set(), False, False, 'old', {}, None
    if name:
        spec, *mods = name.split('&')
        era, build = spec.split(':')
        make(hero, era, build, T, mods)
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
    table.HALO_END.clear()
    table.HALO_END.update({p.name: halo[p.disc] for p in pcs if p.disc in halo})
    f = Fight(pcs, foes, random.Random(seed + ' dice'), {**table.RULES, 'foe_hp': table.RULES['foe_hp'] * L.EASE[mode][T - 1]})
    f.me = hero
    random.seed(seed)
    won = f.run()[1] is True
    for p in pcs:
        table.drop_halo(p)
        halo[p.disc] = p.halo
    return won, hero.alive(), f.round


def job(a):
    mode, T, name, start, n = a
    db = job.db = getattr(job, 'db', None) or table.load_foes()
    W.TREES = False
    W.use_settings({**W.LIVE, 'trap_cost': 'action'})
    halo = {}
    return [play(mode, DISCS[i % 8], T, L.LEVELS[i // 8 % 2], i // 16, name, db, halo) for i in range(start, start + n)]


def run(names, N, modes, tiers, block=160):
    jobs = [(m, T, x, s, min(block, N - s)) for m in modes for T in tiers for x in ['', *names] for s in range(0, N, block)]
    out = defaultdict(list)
    with Pool() as pool:
        for (m, T, x, _, _), r in zip(jobs, pool.map(job, jobs, 1)):
            out[m, T, x] += r
    return out


if __name__ == '__main__':
    N, args = int(sys.argv[1]), sys.argv[2:]
    modes = next((a[6:] for a in args if a.startswith('modes=')), 'party,solo').split(',')
    tiers = [int(x) for x in next((a[2:] for a in args if a.startswith('t=')), '12345')]
    names = [a for a in args if ':' in a]
    res = run(names, N, modes, tiers)
    win = lambda m, T, x: 100 * st.mean(r[0] for r in res[m, T, x])
    for m in modes:
        print(f'{m}, {N} fights a cell: win % (gain over no style)')
        for x in ['', *names]:
            print(f'  {x or "no style":44s}' + ''.join(f'{win(m, T, x):7.0f}' + (f' ({win(m, T, x) - win(m, T, ""):+5.1f})' if x else ' ' * 8) for T in tiers)
                  + (f'   mean {st.mean(win(m, T, x) - win(m, T, "") for T in tiers):+5.1f}' if x else '')
                  + f'   rounds {st.mean(r[2] for T in tiers for r in res[m, T, x]):.1f}  hero up {100 * st.mean(r[1] for T in tiers for r in res[m, T, x]):.0f}%', flush=True)
