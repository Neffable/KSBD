"""Demon Flips the Cart with 31 abilities, against the 20 it had, for the same XP, in demon.py's fights.

python3 tools/combat-sim/demon_thirty.py N [t=12345] [plans] [@word] [key=value]    python3 ... cheapest

Settings to try: tier=1 (Bellows deals this, not your Tier), sho=ally (Shoulder It only for allies, no throw), flush=clash (Crimson
Flush stops clashes, as it did), up=0 (Straight Up deals nothing extra).
Not played: Flip the Cart, Steam Cloud, cover, Last Meal's own explosion, the capstone.
"""
import heapq, statistics as st, sys
import demon as d
from demon_fire import FULL
from table import at_close, band
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
FORM = 5  # what a human pays
KEY = {'SHIP', 'SHO', 'LM'}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't' or a.startswith('tier='))
BEL = int(OPT.get('bel', 1))
FULL.update(SQ='Pick Up the Wall', MO='Mouth Full', BACK='Throw It Back', SKB='Skin and Bone', BEL='Bellows', UP='Straight Up', FLIP='Flip the Cart')
O_ = dict(OF=(1,''), BB=(1,''), EAT=(1,''), SB=(1,''), SW=(1,''), SQ=(2,'OF'), HM=(2,'OF BB'), OX=(2,'BB EAT'), CL=(2,'EAT SB'), HOT=(2,'SB'), EB=(2,'SW'),
  BO=(3,'HM'), MM=(3,'HM OX'), DM=(3,'OX CL'), SC=(3,'CL HOT'), BM=(3,'HOT'), FB=(3,'EB'), SHIP=(4,'BO MM'), SHO=(4,'DM SC'), LM=(4,'FB'), CAP=(5,''))
WITH = dict(EAT=['MO'], SW=['BL'], CL=['LB'], EB=['RF', 'SKB'], FB=['CF', 'LO'], BO=['TD'], SHIP=['LS'])  # what one ability did that is now another's, or gone
N_ = dict(OF=(1,''), BB=(1,''), EAT=(1,''), MO=(1,''), LB=(1,''), SB=(1,''), BL=(1,''), SW=(1,''),
  SQ=(2,'OF'), FLIP=(2,'OF BB'), HM=(2,'BB'), OX=(2,'BB EAT'), CL=(2,'EAT MO LB'), BACK=(2,'LB SB'), HOT=(2,'SB'), BEL=(2,'BL'), EB=(2,'BL SW'), SKB=(2,'SW'),
  BO=(3,'SQ FLIP'), TD=(3,'FLIP HM'), UP=(3,'HM'), MM=(3,'HM OX'), DM=(3,'OX CL'), SC=(3,'BACK HOT'), BM=(3,'HOT'), CF=(3,'BEL EB'), FB=(3,'EB'), LO=(3,'EB SKB'),
  SHIP=(4,'BO TD UP MM'), SHO=(4,'DM SC BM'), LM=(4,'CF FB LO'), CAP=(5,''))
cost = lambda G, n: G[n][0] + 2 + 2 * (n in KEY)
ok = lambda G, n, g: len(g & KEY) >= 2 if n == 'CAP' else not G[n][1] or bool(g & set(G[n][1].split()))
def buy(order, G):
    order, got, spent, out = order.split(), [], FORM, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(G, n, set(got))), None)
            if n is None or spent + cost(G, n) > XP[T]: break
            got.append(n); spent += cost(G, n)
        out[T] = (list(got), XP[T] - spent)
    return out
PLANS = {'now, throw': ('OF EAT HM OX BO MM SHIP BB CL DM SHO CAP SB HOT', 0), 'now, hold': ('SB EAT CL HOT DM BM SHO BB OX MM SHIP CAP HM', 0),
 'now, burn': ('SW EAT EB OX FB BB MM LM DM SHO CAP HM SHIP SB', 0), 'now, throw + hold': ('BB EAT OX HM DM MM SHIP SHO CAP SB HOT CL', 0),
 'new, throw': ('BB MO OF HM OX MM UP SHIP BO TD DM SHO CAP SQ CL SB HOT', 1), 'new, throw far': ('OF MO SQ BO BB HM MM SHIP UP OX TD DM SHO CAP SB', 1),
 'new, hold': ('SB MO HOT BACK BM CL DM SHO BB OX MM HM SHIP CAP LB', 1), 'new, burn': ('SW BL EB BEL CF FB LO SKB LM BB OX MM SHIP CAP HM', 1),
 'new, burn safely': ('SW BB EB SKB OX FB LO MM LM BL HM BEL CF SHIP CAP', 1), 'new, burn + throw': ('BB SW EB OX FB MM SKB LO LM DM SHIP CAP SHO BL CF', 1),
 'new, fed + bellows': ('BB BL BEL OX MO MM DM SHIP HM SHO CAP UP CF CL', 1),
 'new, throw + hold': ('BB MO OX HM DM MM SHIP SHO CAP SB HOT CL UP BM', 1)}
PL = {n: (buy(o, N_ if new else O_), new) for n, (o, new) in PLANS.items()}
def make(u, era, build, T, mods):
    pl, new = PL[build]; ks = set(pl[T][0])
    if not new: ks |= {x for k in list(ks) for x in WITH.get(k, [])}
    empty = 'EB' in ks and 'burn' in build
    fed = OPT.get('start', '4') == '4'  # a starving build eats its fill first, burns it, and then eats only when it's nearly down (0: it came hungry)
    u.demon, u.era, u.new = {FULL[k] for k in ks}, 'new', new
    u.k = dict(fire=3, belly=1, thin=0)
    u.fuel, u.meals, u.lit_fire, u.empty_plan = 4 if fed or not empty else 0, 3 if fed or not empty else 0, False, empty
    if 'One Finger' in u.demon and T >= 3: u.reach = max(u.reach, 2 if 'Pick Up the Wall' in u.demon else 1)
    u.heap, u.grip, u.doomed, u.stand, u.ate = 0, None, False, False, False
    return u
class Fight(d.Fight):
    def fire_dmg(self):
        x = super().fire_dmg()
        if self.me.new and self.empty() and self.n('Empty Belly'):
            old = self.me.T if self.n('Fire in the Belly') else 2
            x += (int(OPT.get('fb', 5)) if self.n('Fire in the Belly') else int(OPT.get('eb', 3))) - old
        return x
    thin = lambda self: (self.me.T if self.me.new and OPT.get('thin') != '2' else 2) * self.n('Skin and Bone')
    def eat(self, u):
        u.meals -= 1; u.fuel = min(6, u.fuel + 3 + self.n('Eat Like Three'))
    def start_turn(self, u):
        acts = d.table.Fight.start_turn(self, u)
        if u is not self.me or not u.demon or not u.alive(): return acts
        es = [f for f in self.foes if f.alive()]; c = 2 * u.T - self.thin()
        if not u.lit_fire and any(band(u, f) <= u.reach + 2 for f in es): u.lit_fire = u.fuel > 0 or u.meals > 0 or u.HP > c
        elif u.lit_fire and not u.fuel and not u.meals and u.HP <= c and u.scar: u.lit_fire = False
        quick = self.n('Mouth Full') and not u.once['quick']
        if u.empty_plan and u.lit_fire and not u.fuel and u.HP > max(c, .35 * u.maxHP): return acts
        if u.empty_plan and u.fuel: return acts
        if u.meals and (u.lit_fire and not u.fuel or quick and u.fuel <= 3):
            if quick: u.once['quick'] = 1; self.eat(u)
            elif acts and (u.HP <= u.maxHP // 2 or len(es) > 1): acts -= 1; self.eat(u)
        return acts
    def damage(self, t, x, src=None, **kw):
        if t is self.me and src is None and kw.get('pierce_vigor') and x == 2 * t.T: x -= self.thin()
        return super().damage(t, x, src, **kw)
    def crash(self, a, t):
        """a throws t one band, into somebody if it can."""
        hit = self.collision_behind(a, t, 1); self.push(a, t, 1)
        if hit and self.n('Man Into Men'):
            for x in (t, next((f for f in self.foes if f.alive() and f is not t and f.pos == t.pos), None)):
                if x is not None: self.damage(x, max(1, a.Edge + self.fire_dmg() - x.armor()), a)
    def strike(self, a, t, wager=None, label='Strike', **kw):
        me = self.me
        if a is me and me.demon and not kw.get('no_clash'):
            if self.n('Bellows') and self.on() and me.fuel >= BEL + (0 if me.empty_plan or me.meals else 2) and label == 'Strike' and not t.mob and me.once['bel'] != self.turn_id \
                    and t.HP > a.F + a.Edge + self.fire_dmg():
                me.once['bel'] = self.turn_id; me.fuel -= BEL; kw['edge'] = kw.get('edge', 0) + int(OPT.get('tier', me.T))
            flush = me.new and self.n('Crimson Flush') and self.empty() and OPT.get('flush') != 'clash'
            if flush:
                me.demon.discard('Crimson Flush'); was = self.metrics['clashes']
                try: out = super().strike(a, t, wager, label, **kw)
                finally: me.demon.add('Crimson Flush')
                if self.metrics['clashes'] > was and out is None and t.alive() and me.alive(): self.damage(t, max(1, a.Edge + self.fire_dmg() - t.armor()), a)
                return out
            return super().strike(a, t, wager, label, **kw)
        if a.side == 'foe' and self.n('Shoulder It') and me.new and OPT.get('sho') != 'ally':
            free, hp = self.interrupt_free(me), me.HP + me.vig; out = super().strike(a, t, wager, label, **kw)
            if out and a.alive() and me.alive() and at_close(a, me) and me.HP + me.vig < hp and not a.mob:
                if not self.interrupt_free(me) and not free: return out
                if self.interrupt_free(me): self.spend_interrupt(me)
                elif t is me: return out  # the interrupt went on something else
                self.crash(me, a)
            return out
        return super().strike(a, t, wager, label, **kw)
    def on_missed(self, t, a, kind='strike'):
        super().on_missed(t, a, kind)
        if t is self.me and self.n('Throw It Back') and kind == 'strike' and a.alive() and band(a, t) >= 1 and self.interrupt_free(t):
            self.spend_interrupt(t); self.damage(a, max(0, t.Edge + self.fire_dmg() - a.armor()), t)
    def after_strike_hit(self, a, t, x, wager, crit, declare, label):
        up = a is self.me and self.n('Straight Up') and label == 'Strike' and at_close(a, t) and t.alive() and not t.mob and not t.once['up'] and not (self.n('Man Into Men') and self.collision_behind(a, t, 3))
        if up and OPT.get('up') != '0':
            t.once['up'] = 1; self.damage(t, 6, a); self.status(t, 'Prone', src=a)
            return d.table.Fight.after_strike_hit(self, a, t, x, wager, crit, declare, label)
        super().after_strike_hit(a, t, x, wager, crit, declare, label)
d.make, d.Fight = make, Fight
if __name__ == '__main__':
    if 'cheapest' in sys.argv:
        for G in (O_, N_):
            heap, seen = [(3, ())], set()
            while heap:
                c, g = heapq.heappop(heap)
                if g in seen: continue
                seen.add(g)
                if 'CAP' in g: print(c, *g, '| whole tree', 3 + sum(cost(G, n) for n in G), '| nodes', len(G) - 1); break
                for n in G:
                    if n not in g and ok(G, n, set(g)): heapq.heappush(heap, (c + cost(G, n), tuple(sorted(g + (n,)))))
        sys.exit()
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:20s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 800); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    only = next((a[1:] for a in sys.argv if a[0] == '@'), ''); names = [f'new:{n}' for n in PL if only in n]
    res = d.run(names, N, ['party', 'solo'], tiers)
    print('wins in 100, in a party  |  alone')
    for x in ['', *names]:
        print(f'{x[4:] or "no style":22s}' + '  |'.join(''.join(f'{100*st.mean(r[0] for r in res[m, T, x]):7.1f}' for T in tiers) for m in ('party', 'solo')), flush=True)
