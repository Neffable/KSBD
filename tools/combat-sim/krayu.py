"""Krayu Mat, node by node, in table.py's fights (bands, pushes, foes with their moves).

One angel on each of the eight Iron and Breath Disciplines in turn, with and without the tree: how much more often
the fight is won. Parties and alone, foes and budgets from level.py; nobody else has a tree or bought spells. Each
build is played up one branch to its keystone before it spends elsewhere. The soul starts every fight whole.

Run: python3 krayu.py N 'era:build[&key=value...]' ...  [modes=party,solo] [t=12345] [big]
     era: old | new; build: wings | twin | aguray; keys: +Node, -Node, cap (stages shown), rush, hop, and the knobs in K
     big: the largest foe is one Tier higher
Not played: height, Kick From Above, Carried Out of It, Pinned Blossom, ambushes and hiding, the capstone.
"""
import random
import re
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
    'wings': ['First Feather', 'Descend Like Judgment', 'Law in the Bones', 'Long Feathers', 'One Down, Next', 'Wind Off the Wings', 'Nothing to Hold', 'Eyes in the Wings',
              'Six Wings', 'Nowhere Is Far', 'Primal Movement', 'Twin Soul Form', 'Burst the Seams', 'Soul Leads', 'Ten Thousand Places'],
    'twin': ['Primal Movement', 'Old Shell', 'Holy Fire Hands', 'Twin Soul Form', 'Older Than Gods', 'Burst the Seams', 'Soul Leads', 'Made Against Giants',
             'Ten Thousand Places', 'Holy Fire Burns Deep', 'From Both Sides', 'First Feather', 'Descend Like Judgment', 'Fold Back In', 'Long Feathers'],
    'aguray': ['Soul for Tinder', 'Petal Shield', 'Falling Petals', 'Pyre', 'Stiff Sadness', "What's Left Burns Hotter", 'Light Before the Dark', 'Burn Brighter',
               'The Holy Plum Blossom', 'Blinding Bloom', 'Second Petal', 'Primal Movement', 'Grief Becomes Fire', 'Twin Soul Form', 'Soul Leads']}
K = dict(five=0, shut=1, tithe=0, primal=1, near=1, cap=3, rush=1, hop=0, spare=0, dive='grow', law=1, halve=1, petal=1, second=1, hands='big', wind='grow', fire=0, blow=2, defn=1, keys=1, hold=1, hold_when='hurt', open=2)  # hold: Tiers of soul to keep the flower open another round (0: never); tithe=1: Petal Shield costs your Tier in soul and gives twice your Tier, as since 1 January 2027; keys=0: a keystone gives its Form nothing, as since 30 December 2026
TOUGH = {'party': 1, 'solo': 1.25}  # foes' HP, so that the angel doesn't win nearly every fight alone
BOUND = re.compile(r'undead|corpse|skeleton|risen|ghost|golem|construct|summon|bound by', re.I)
HUGE = re.compile(r'\b(giant|huge|enormous|towering|colossal|house-sized|immense|gigantic)\b', re.I)


def make(u, era, build, T, mods):
    u.nodes, u.era, u.k = set(ORDER[build][:COUNT[T - 1]]), era, dict(K, spare=int(build == 'aguray'))
    for x in mods:
        if x[0] == '+':
            u.nodes.add(x[1:])
        elif x[0] == '-':
            u.nodes.discard(x[1:])
        else:
            a, v = x.split('=')
            u.k[a] = int(v) if v.lstrip('-').isdigit() else v
    u.base_reach, u.shown, u.cost, u.ashes, u.whole, u.free_burn, u.grief, u.sat = u.reach, 0, 0, 0, u.maxHP, False, False, False
    if 'Old Shell' in u.nodes:
        u.vig = min(u.vigmax, u.vig + (T + 1) // 2)
    if 'Made Against Giants' in u.nodes:
        u.feats['Made Against Giants'] = 1
    return u


class Fight(table.Fight):
    me = None

    def n(self, node):
        return self.me.alive() and node in self.me.nodes

    def new(self):
        return self.me.era == 'new'

    def close(self, r=0):
        return [f for f in self.foes if f.alive() and band(f, self.me) <= r]

    def giant(self, t):
        return not t.mob and (t.kind == 'Legend' or t.T > self.me.T or getattr(t, 'huge', False))

    # the true form
    def show(self, u, n):
        u.Def += u.cost
        u.shown = n
        u.cost = max(0, (n - 1 - (self.n('Six Wings') and u.k['keys'])) * u.k['defn']) if not u.k['five'] else 2 * u.k['defn'] * (n >= 4)
        u.Def -= u.cost
        self.set_reach(u)

    def set_reach(self, u):
        r = 0
        if u.k['five']:
            r = (1 + (u.shown == 5)) * bool(u.shown and self.n('Long Feathers'))
        elif u.shown:
            es = [f for f in self.foes if f.alive()]
            long = self.n('Long Feathers')
            r = 1 if long or any(u.F >= self.guard_vs(u, f) for f in es if band(u, f) <= 1) else 0
            if long and self.new() and u.shown == 3:
                r = 2
        u.reach = max(u.base_reach, r)

    def move_toward(self, u, t, free=True):
        was = band(u, self.me)
        out = super().move_toward(u, t, free)
        if out and u.side == 'foe' and self.me.once['bloom_due'] and self.me.k['hold'] and self.me.alive() and was > 1 >= band(u, self.me):
            self.damage(u, 2 * self.me.T, self.me)  # it walks into the flower
        return out

    def pc_policy(self, u, t, acts):
        if not (u is self.me and u.nodes and u.sat):
            super().pc_policy(u, t, acts)

    def start_turn(self, u):
        acts = super().start_turn(u)
        if u is not self.me or not u.nodes or not u.alive():
            return acts
        u.sat = False
        if u.k['hold'] and u.once['bloom_due'] and acts:
            safe = [p for p in self.pcs if p is not u and p.alive() and band(p, u) <= 1]
            hurt = u.k['hold_when'] == 'any' or any(p.bloodied() for p in [u, *safe])
            if safe and hurt and self.burn(u.k['hold'] * u.T):  # it sits, and the flower stays open
                u.once['held'] += 1
                u.sat = True
                for p in [u, *safe]:
                    p.aguray_by = u
                return 0
        low = u.HP * 3 <= u.maxHP
        if low and u.shown >= 2 and self.n('Fold Back In') and not u.once['fold']:
            u.once['fold'] = 1
            u.vig = min(u.vigmax, u.vig + 2 * u.T)
            self.show(u, 0)
        elif not low or u.shown:
            if self.n('First Feather') and not u.once['feather']:
                u.once['feather'] = 1
                self.show(u, max(1, u.shown))
                near = min((f for f in self.foes if f.alive()), key=lambda f: band(u, f), default=None)
                if near and band(u, near) > u.reach:
                    self.move_toward(u, near)
            spare = u.k['spare'] and self.can_burn(u.T + 1)
            for _ in range(min(acts, u.k['rush'])):
                if u.shown < u.k['cap'] and not spare:
                    self.stage(u)
                    acts -= 1
        self.set_reach(u)
        big = [f for f in self.close(1)]
        if acts and self.n('The Holy Plum Blossom') and self.lit(u) and not u.once['plum'] and sum(1 + (f.turns > 1) for f in big) >= u.k['open'] and self.burn(3 * u.T):
            u.once['plum'] = 1
            acts -= 1
            for p in self.pcs:
                if p.alive() and band(p, u) <= 1:
                    p.aguray_by = u
            for f in big:
                self.damage(f, 2 * u.T, u)
                if self.n('Blinding Bloom') and not self.new() and f.alive() and not f.mob:
                    self.status(f, 'Blinded', src=u)
            u.once['bloom_due'] = int(self.n('Blinding Bloom') and self.new())
        elif u.once['bloom_due']:
            u.once['bloom_due'] = 0
            for f in self.close(1) if u.k['shut'] else []:
                self.damage(f, u.T, u)
        if acts and self.pyre_worth(3):
            self.pyre(u)
            acts -= 1
        t = self.pick_target(u)
        if u.k['near'] and u.shown and not u.base_reach and not u.moved and t is not None and band(u, t) > 0:
            u.moved = self.move_toward(u, t)  # reach is for when there's no getting closer
        if u.shown and u.k['hop'] and not u.moved and self.n('Long Feathers') and self.n('Descend Like Judgment') and self.close() and not u.S('Immobile') and u.held_by is None \
                and u.pos > table.FIELD[0]:
            u.pos -= 1  # up and back, to come down again
            u.moved_n += 1
            u.moved = True
        return acts

    def stage(self, u):
        self.show(u, min(5 if u.k['five'] else 3, u.shown + 1 + self.n('Burst the Seams')))

    def held(self, u):
        return False if u is self.me and u.nodes and u.shown else super().held(u)

    # burning
    def can_burn(self, n):
        u = self.me
        if self.n('The Holy Plum Blossom') and u.k['keys'] and not u.once['half']:
            n = (n + 1) // 2
        return u.free_burn or (u.whole - u.ashes - n) * 2 >= u.whole and u.HP > 0

    def burn(self, n):
        u = self.me
        if not self.can_burn(n):
            return False
        if u.free_burn:
            u.free_burn = False
            return True
        if self.n('The Holy Plum Blossom') and u.k['keys'] and not u.once['half']:
            u.once['half'] = 1
            n = (n + 1) // 2
        u.ashes += n
        u.maxHP -= n
        u.HP = min(u.HP, u.maxHP)
        return True

    def pyre_worth(self, k):
        u = self.me
        return self.n('Pyre') and sum(1 + (f.turns > 1) for f in self.close(1 + self.n('Burn Brighter'))) >= k and self.can_burn(u.T + 3)

    def pyre(self, u):
        self.burn(u.T + 3)
        for f in self.close(1 + self.n('Burn Brighter')):
            self.damage(f, 2 * u.T, u)

    # an action with no better use
    def set_trap(self, u, t=None):
        if u is not self.me or not u.nodes or t is not None:
            return super().set_trap(u, t)
        if self.pyre_worth(2):
            self.pyre(u)
            return True
        near = [p for p in self.pcs if p.alive() and band(p, u) <= int(self.n('Second Petal')) and p.vig < p.vigmax]
        if u.k['tithe'] and self.n('Petal Shield'):
            room = sum(min(2 * u.T, p.vigmax - p.vig) for p in near)
            if room >= (3 if len([p for p in self.pcs if p.alive()]) > 1 else 2) * u.T and self.burn(u.T):
                for p in near:
                    p.vig = min(p.vigmax, p.vig + 2 * u.T)
                return True
        elif self.n('Petal Shield') and (u in near or len(near) > 1):
            n = u.T + ((u.T + 1) // 2 if self.new() and self.n('Second Petal') and u.k['second'] else 0)
            for p in near:
                p.vig = min(p.vigmax, p.vig + n)
            return True
        if self.n('Wind Off the Wings') and any(f.reach == 0 for f in self.close()) and (u.shown >= 2 or not self.new()):
            for f in self.close():
                self.push(u, f, max(1, min(3, u.shown)) if self.new() and u.k['wind'] == 'grow' else 1)
            return True
        if u.shown < u.k['cap'] and u.HP * 3 > u.maxHP:
            self.stage(u)
            return True
        return super().set_trap(u, t)

    # its attacks
    def extra(self, a, t, kw, press=False):
        """Boons and the like on an attack; the first of the turn only."""
        if a.once['first', self.turn_id] or not getattr(a, 'cur_turn', False) or press:
            return
        a.once['first', self.turn_id] = 1
        if self.n('Descend Like Judgment') and a.shown and a.moved_n:
            if self.new() and a.k['dive'] == 'grow':
                a.dive = a.dive_hit = min(3, a.shown)
            elif self.new() and a.k['dive'] == 'dmg':  # a boon, and damage for each stage after the first
                kw['boons'] = kw.get('boons', 0) + 1
                a.dive = a.shown - 1
            else:
                kw['boons'] = kw.get('boons', 0) + 1
        if self.new() and self.n('Law in the Bones') and a.k['law'] and t is getattr(a, 'breaker', None):
            kw['boons'] = kw.get('boons', 0) + 1

    def press(self, a, t, *x, **kw):
        if a is self.me and a.nodes:
            self.extra(a, t, kw, True)
        return super().press(a, t, *x, **kw)

    def cover(self, a, t):
        return 0 if a is self.me and a.nodes and a.shown and self.n('Eyes in the Wings') else super().cover(a, t)

    def strike(self, a, t, wager=None, label='Strike', **kw):
        me = self.me
        if a is me and me.nodes and a.k['five'] and a.shown >= 2:  # the Eyes
            kw['bonus_hit'] = kw.get('bonus_hit', 0) + 1
        if a is not me or not me.nodes or label in table.EXTRA_STRIKES:
            return super().strike(a, t, wager, label, **kw)
        self.extra(a, t, kw)
        if getattr(a, 'dive_hit', 0):
            kw['bonus_hit'] = kw.get('bonus_hit', 0) + a.dive_hit
            a.dive_hit = 0
        plain = label == 'Strike' and kw.get('single', True) and wager is None
        if plain and self.lit(me) and self.n('Six Wings') and not me.once['six']:
            tg = [f for f in self.close(2) if f.mob or a.F >= self.guard_vs(a, f)]
            if len(tg) > 1:
                me.once['six'] = 1
                r = self.area(a, tg, 'Six Wings', kw)
                self.soul(a)
                return r
        if plain and self.lit(me) and self.n('Ten Thousand Places') and not me.once['ttp'] and len([f for f in self.foes if f.alive() and f.pos == t.pos]) > 1:
            me.once['ttp'] = 1
            others = [f for f in self.foes if f.alive() and f is not t and f.pos == t.pos]
            r = super().strike(a, t, wager, label, **kw)
            if isinstance(r, int) and r:
                for f in others:
                    self.damage(f, r // 2, a)
            self.soul(a)
            return r
        if self.n('Twin Soul Form') and kw.get('single', True):
            kw['twin'] = True
        r = super().strike(a, t, wager, label, **kw)
        if r != 'illegal':
            self.soul(a)
        return r

    def area(self, a, tg, label, kw):
        w, best = a.F, None
        kw = {k: v for k, v in kw.items() if k in ('edge', 'bonus_hit', 'boons')}
        for f in tg:
            if f.mob or w >= self.guard_vs(a, f):
                r = super().strike(a, f, w, label, single=False, area=True, **kw)
                if isinstance(r, int):
                    best = max(best or 0, r)
                    if self.n('Nowhere Is Far') and f.alive() and not f.mob:
                        if self.new():
                            self.push(a, f, max(1, min(3, a.shown)))
                        else:
                            self.status(f, 'Prone', src=a)
        a.F = 0 if best is not None else max(0, a.F - 1)
        return best

    def soul(self, a):
        if a.shown < (4 if a.k['five'] else 3) or a.once['soul', self.turn_id] or not a.alive() or not getattr(a, 'cur_turn', False):
            return
        a.once['soul', self.turn_id] = 1
        es = self.close(1)
        if es:
            f = min(es, key=lambda f: (f.mob, f.HP if not f.mob else 0))
            self.damage(f, max(0, 2 * a.T + a.k['blow'] * (not a.k['five']) - f.armor()), a)
            if self.n('From Both Sides') and f.alive() and not f.mob:
                f.press += 1

    def pc_strike_mods(self, a, t, d, pen, notes, declare, wager, label, both, crit):
        d, pen, notes = super().pc_strike_mods(a, t, d, pen, notes, declare, wager, label, both, crit)
        if a is not self.me or not a.nodes:
            return d, pen, notes
        g = self.giant(t)
        divine = t.ftags.get('devil') or self.n('Holy Fire Hands') and (getattr(t, 'bound', False) or self.new() and a.k['hands'] == 'big' and g)
        divine = divine or self.n('Ten Thousand Places') and a.k['keys'] and a.shown == 3
        if divine:
            pen = 9
            d += a.T * self.n('Holy Fire Burns Deep')
        if a.shown == 5 if a.k['five'] else a.shown >= 2 and (g or t.ftags.get('devil')):
            d += 2
        d += getattr(a, 'dive', 0)
        a.dive = 0
        d += (((a.T + 1) // 2 if a.k['primal'] == 'half' else a.k['primal']) if self.new() else 1) * bool(self.n('Primal Movement') and (t.T > a.T or getattr(t, 'huge', False) or self.n('Older Than Gods') and t.kind == 'Legend'))
        d += a.T * bool(both and self.n('Soul Leads'))
        d += 2 * bool(self.n("What's Left Burns Hotter") and a.ashes * 4 >= a.whole)
        if a.grief:
            a.grief = False
            d += a.T
        if self.n('Soul for Tinder') and not a.once['tinder', self.turn_id] and not t.mob and d - t.armor() * (pen < 9) < t.HP + t.vig \
                and (t.turns > 1 or t.kind == 'elite' or d + 3 * a.T - t.armor() >= t.HP + t.vig or a.k.get('eager')) and self.burn(a.T + 1):
            a.once['tinder', self.turn_id] = 1
            d += 3 * a.T
        return d, pen, notes

    def on_drop(self, a, t):
        super().on_drop(a, t)
        u = self.me
        if a is u and self.n('One Down, Next') and getattr(a, 'cur_turn', False) and not a.once['next', self.turn_id]:
            es = [f for f in self.close(1 + a.reach) if f is not t]
            if es:
                a.once['next', self.turn_id] = 1
                f = min(es, key=lambda f: band(a, f))
                if band(a, f) > a.reach:
                    self.move_toward(a, f)
                self.press(a, f, boons=1)

    def end_turn(self, u):
        super().end_turn(u)
        if u is self.me and u.nodes and u.alive() and u.shown >= 2 + u.k['five']:
            for f in self.close():
                self.damage(f, max(0, (u.T if u.k['fire'] else (u.T + 1) // 2) - f.armor()), u)

    # being hit
    def status(self, t, s, dur=1, src=None):
        if t is self.me and self.n('Nothing to Hold') and t.shown and (s == 'Immobile' or s == 'Prone' and self.new() and t.shown >= 2 + t.k['five']):
            return
        super().status(t, s, dur, src)

    def push(self, a, t, n=1, label='push'):
        if t is self.me and t.nodes and (t.shown == 3 + 2 * t.k['five'] or t.shown and self.n('Nothing to Hold') and not self.new()):
            return False
        return super().push(a, t, n, label)

    def damage(self, t, d, src=None, **kw):
        me = self.me
        ours = me.nodes and me.alive() and src is not None and src.side == 'foe' and t.side == 'pc' and at_close(t, me) and self.new()
        if ours and me.k['halve'] and self.n('Light Before the Dark') and getattr(t, 'aguray_by', None) is None and d >= me.T + 3 and self.interrupt_free(me) and self.can_burn(me.T):
            self.spend_interrupt(me)
            self.burn(me.T)
            d = (d + 1) // 2
            if self.n('Petals on Halve') and src.alive() and band(src, me) <= 1:  # the tree from krayu_wings.py
                super().damage(src, (me.T + 1) // 2, me)
        if ours and t is me and me.shown and self.n('The Wing Closes') and band(src, me) <= 1 and d >= 3 and self.interrupt_free(me):
            self.spend_interrupt(me)
            d = max(0, d - me.T - min(3, me.shown))
        was = me.bloodied()
        out = super().damage(t, d, src, **kw)
        if ours and me.k['petal'] and self.n('Falling Petals') and out and src.alive() and me.once['petals'] != self.round and band(src, me) <= 1:
            me.once['petals'] = self.round
            super().damage(src, (me.T + 1) // 2, me)
        if t is me and self.new() and not was and me.bloodied():
            self.sad()
        return out

    def sad(self):
        u = self.me
        if self.n('Stiff Sadness') and not u.once['sad']:
            u.once['sad'] = 1
            u.free_burn = True
            u.grief = self.n('Grief Becomes Fire')

    def defeat(self, t, src):
        me = self.me
        if t.side == 'pc' and self.n('Not While I Burn') and not me.once['not while'] and (t is me or me.alive() and at_close(t, me)) and not me.down and self.interrupt_free(me) \
                and (me.whole - me.ashes - 3 * me.T) * 2 >= me.whole:
            me.once['not while'] = 1
            self.spend_interrupt(me)
            if t is me:
                me.HP = 1
            self.burn(3 * me.T)
            t.HP = 1
            return
        if t.side == 'pc' and t is not me and me.nodes and at_close(t, me) and me.alive():
            if self.new():
                self.sad()
            elif self.n('Stiff Sadness'):
                self.add_flame(me, 3)
                self.gain_halo(me, 2)
                me.grief = self.n('Grief Becomes Fire')
        near = [x for x in self.close() + [p for p in self.pcs if p is not me and p.alive() and at_close(p, me)]] if t is me and me.nodes and me.shown == 3 + 2 * me.k['five'] else []
        super().defeat(t, src)
        for x in near:
            self.damage(x, max(0, 2 * me.T - x.armor()), me)


def play(mode, disc, T, lvl, i, name, db, halo, big):
    seed = f'level {mode} {T} {lvl} {i}'
    rng = random.Random(seed)
    enc = L.lineup(db, mode, T, lvl, rng)
    me = random.Random(seed + ' me')
    hero = L.member(disc, T, me, 'Hero')
    hero.nodes, hero.k, hero.era, hero.shown = set(), dict(K), 'old', 0
    if name:
        spec, *mods = name.split('&')
        era, build = spec.split(':')
        make(hero, era, build, T, mods)
    pcs = [hero]
    if mode == 'party':
        pcs += [L.member(d, T, rng, f'Ally {k}') for k, d in enumerate(rng.choice(L.ALL) for _ in range(3))]
        pcs.sort(key=lambda p: L.PATHS.index(p.path))
    foes = table.build_foes(enc, db, 4 if mode == 'party' else 1)
    for f in foes:
        txt = f"{f.block} {db[f.block]['text']} {db[f.block]['moves']}" if getattr(f,"block","") in db else f.name
        f.bound, f.huge = bool(BOUND.search(txt)), bool(HUGE.search(txt))
    if big:
        max(foes, key=lambda f: (not f.mob, f.maxHP or 0)).huge = True
    hero.breaker = max(foes, key=lambda f: (not f.mob, f.kind == 'Legend', f.kind == 'elite', f.maxHP or 0))
    if mode == 'solo':
        hero.maxHP = hero.HP = hero.maxHP + 6
        hero.whole = hero.maxHP
        hero.F = min(10, hero.F + 4)
        for f in foes:
            if f.mob:
                f.bodies = f.start_bodies = f.bodies * .8
            if f.kind == 'elite':
                f.turns = 1
    table.HALO_END.clear()
    table.HALO_END.update({p.name: halo[p.disc] for p in pcs if p.disc in halo})
    f = Fight.__new__(Fight)
    f.me = hero
    f.__init__(pcs, foes, random.Random(seed + ' dice'), {**table.RULES, 'foe_hp': table.RULES['foe_hp'] * L.EASE[mode][T - 1] * TOUGH[mode]})
    random.seed(seed)
    won = f.run()[1] is True
    for p in pcs:
        table.drop_halo(p)
        halo[p.disc] = p.halo
    return won, hero.alive(), f.round, hero.shown, hero.ashes / hero.whole if hero.nodes else 0, sum(getattr(x, 'huge', False) or x.T > T or x.kind == 'Legend' for x in foes) > 0


def job(a):
    mode, T, name, start, n, big = a
    db = job.db = getattr(job, 'db', None) or table.load_foes()
    W.TREES = False
    W.use_settings({**W.LIVE, 'trap_cost': 'action'})
    halo = {}
    return [play(mode, DISCS[i % 8], T, L.LEVELS[i // 8 % 2], i // 16, name, db, halo, big) for i in range(start, start + n)]


def main(argv):
    N, args = int(argv[0]), argv[1:]
    modes = next((a[6:] for a in args if a.startswith('modes=')), 'party,solo').split(',')
    tiers = [int(x) for x in next((a[2:] for a in args if a.startswith('t=')), '12345')]
    names, big = [a for a in args if ':' in a], 'big' in args
    jobs = [(m, T, x, s, min(160, N - s), big) for m in modes for T in tiers for x in ['', *names] for s in range(0, N, 160)]
    res = defaultdict(list)
    with Pool() as pool:
        for (m, T, x, *_), r in zip(jobs, pool.map(job, jobs, 1)):
            res[m, T, x] += r
    win = lambda m, T, x: 100 * st.mean(r[0] for r in res[m, T, x])
    for m in modes:
        print(f'{m}, {N} fights a cell: win % (gain over no style)')
        for x in ['', *names]:
            al = [r for T in tiers for r in res[m, T, x]]
            print(f'  {x or "no style":44s}' + ''.join(f'{win(m, T, x):5.0f}' + (f' ({win(m, T, x) - win(m, T, ""):+5.1f})' if x else ' ' * 8) for T in tiers)
                  + (f'  mean {st.mean(win(m, T, x) - win(m, T, "") for T in tiers):+5.1f}' if x else '')
                  + f'  rounds {st.mean(r[2] for r in al):.1f} up {100 * st.mean(r[1] for r in al):.0f}% shown {st.mean(r[3] for r in al):.1f} ash {st.mean(r[4] for r in al):.2f} giant {st.mean(r[5] for r in al):.2f}', flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
