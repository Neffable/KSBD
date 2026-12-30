"""The foes' moves in the combat simulator, from the same reading of the stat blocks that play mode uses.

hooks/foe_blocks.py turns each stat block into `fx` (the words are listed in hooks/foe_said.py). HAND holds the
foes play.js writes out itself (FOES), in the same words plus a few of their own. table.Fight inherits Moves and
uses it when RULES['foe_text'] is on.

Not played: standing in front of an ally's Strike, Overbear, Foresee, pulls, hazards left behind, auras, webs,
siege, swallowing (held gambits), what changes the scene, and Signatures or phases that only do one of those.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, '..', '..', 'docs')

BLACK = {'black': 1}  # Black Flame: once a fight, a Burst of its full Flame at Close, friend or foe
SONG = {'song': 1}    # Drinking Song: 1 Flame a turn with six or more bodies
HAND = {
    'King of the Broken Bridge': {'leads': 'Royal Toll', 'leadGain': 1},
    'Axe Gang': {},
    'Canallan': {'hide': 1, 'first': {'boon': 1}, 'hit': [['Poisoned', 99]]},
    "Butchers' Guild legion": {'hit': [['Weakened', 1]], 'souls': 1},
    'Bound shades': {'mindless': 1, 'immune': ['Poisoned', 'Dazed']},
    'Gutternight pushers': {'pressSt': ['Dazed']},
    'Gossip dog': {'gam': [{'n': 'Voice in the Dark', 'cost': 2, 'r': 1, 'hateSelf': 1}]},
    'Sweetie Pie and Honey Bunch': {'hit': [['Immobile', 1]]},
    'Devil gang bruiser': {'plus': 1, 'push': 1, **BLACK},
    'Rog': {'hit': [['Immobile', 1]], 'gam': [{'n': 'Death Roll', 'cost': 3, 'r': 0, 'st': [['Prone', 1]], 'dmg': 3, 'need': 'Immobile'}]},
    'Oscar (Dhuutholmel)': {'vs': [{'if': 'hurt', 'boon': 1, 'only': 'strike'}], 'leads': 'the Badstar', 'leadMob': 1,
                            'sig': {'when': 'bloodied', 'betray': 1}, **BLACK},
    'Red devil war-band': {**SONG},
    'Guild thugs': {'vs': [{'if': 'ganged', 'boon': 1}]},
    'Red war devil': {'gain': 1, **BLACK},
    'Blue imp': {},
    'Market cutpurses': {'flees': 3},
    'Omun Vash': {'leads': 'Obstacle Eliminator', 'leadWho': 'KILL BOSS', 'hangs': 1, 'sig': {'when': 'bloodied'}},
    'KILL BOSS': {'plus': 2, 'sig': {'when': 'bloodied', 'quits': 1}, **BLACK},
    'Prison of Air ambushers': {},
    'Chain-blade priest': {'hit': [['Vulnerable', 1]], 'vs': [{'if': 'bloodied', 'boon': 1}], 'promotion': 1},
    'Praman Nand': {'sig': {'area': 'band', 'r': 2, 'dmg': 1, 'all': 1},
                    'phase': {'1': {'acts': [{'flame': 2, 'r': 9, 'who': 'all', 'n': 'Open the Bidding'}],
                                    'gam': [{'n': 'Lord Androsphinx', 'cost': 4, 'r': 0, 'st': [['Prone', 1]], 'push': 1}]},
                              '2': {'burst': 1, 'spawnNow': ['Guild thugs', 6]},
                              '3': {'againNow': 1}}},
}
NUMBERS = ('edge', 'Def', 'guard')
NOW = ('boomNow', 'healNow', 'spawnNow', 'againNow', 'meltHaz')


def moves(seen={}):
    """{foe: its fx}"""
    if not seen:
        sys.path.insert(0, os.path.join(HERE, '..', '..', 'hooks'))
        import foe_blocks
        for name, b in foe_blocks.compile_all(DOCS).items():
            seen[name] = {'slug': name.lower(), **b['fx'], **HAND.get(name, {})}
    return seen


def slug(name):
    """A foe's name the way the compiled moves write it: Imperial satrap -> imperial-satrap."""
    return ''.join(c if c.isalnum() else '-' for c in name.lower()).replace('--', '-').strip('-')


def merged(fx, more):
    """fx with a phase's effects added."""
    out = dict(fx)
    for k, v in more.items():
        if k not in NUMBERS + NOW:
            out[k] = out[k] + v if k in ('hit', 'vs') and k in out else v
    return out


def arm(u, f):
    """Give a new foe its moves."""
    fx = f.get('fx', {})
    u.block, u.phase = f['name'], 1
    u.fx = merged(fx, fx.get('phase', {}).get('1', {}))


class Moves:
    """What table.Fight does with a foe's fx."""

    def fx_on(self, u):
        return u.fx if u.side == 'foe' else {}

    def friends(self, f):
        return [x for x in self.foes if x.alive() and x is not f]

    # --- attacks
    def foe_cond(self, c, a, t):
        for s in c.split('|'):
            if s == 'bloodied' and t.half_hp() or s == 'hurt' and not t.mob and t.HP < t.maxHP or s == 'peer' and t.T >= a.T:
                return True
            if s == 'ganged' and self.foe_went_for.get((self.round, id(t)), set()) - {id(a)}:
                return True
            if s == 'paired' and any(p.block == a.block and self.foe_landed.get((id(p), id(t))) == self.round for p in self.friends(a)):
                return True
            if s[0].isupper() and t.S(s):
                return True
        return False

    def foe_boons(self, a, t, kind):
        n = sum(v.get('boon', 0) for v in a.fx.get('vs', []) if v.get('only', kind) == kind and self.foe_cond(v['if'], a, t))
        if a.block in ('Chain-blade priest', 'Priests of the Count', 'Low-number priest') and any(p.fx.get('numberOne') and abs(p.pos - a.pos) <= 3 for p in self.friends(a)):
            n += 1  # Number One
        return n

    def opens(self, f, t):
        """Its first Strike treats the target as Exposed (a Pursuer's bounty)."""
        return bool(f.fx.get('first', {}).get('exposed')) and not f.once['first'] and not t.mob

    def foe_strike(self, f, t, **kw):
        """A foe's Strike with its moves in it. Returns the damage, None on a miss."""
        x, first = f.fx, not f.once['first']
        kw['boons'] = kw.get('boons', 0) + self.foe_boons(f, t, 'strike') + (x.get('first', {}).get('boon', 0) if first else 0)
        kw['edge'] = kw.get('edge', 0) + x.get('plus', 0) + (x.get('first', {}).get('edge', 0) if first else 0)
        kw['pen'] = max(kw.get('pen', 0), min(99, x.get('pierce', 0)))
        for v in x.get('vs', []):
            if (v.get('edge') or v.get('pierce')) and self.foe_cond(v['if'], f, t):
                kw['edge'] += v.get('edge', 0)
                kw['pen'] += v.get('pierce', 0)
        if self.opens(f, t):
            kw['exposed'] = True
        w = f.F
        out = self.strike(f, t, twin=bool(x.get('adv')), **kw)
        if out == 'illegal':
            return out
        f.once['first'] = 1
        self.foe_went_for.setdefault((self.round, id(t)), set()).add(id(f))
        if out is not None:
            self.foe_struck(f, t, w, out)
        return out

    def foe_struck(self, f, t, w, dealt):
        x = f.fx
        self.foe_landed[(id(f), id(t))] = self.round
        if x.get('gain') and f.alive():
            self.add_flame(f, x['gain'])
        if x.get('heal') and f.alive() and not f.mob:
            f.HP = min(f.maxHP, f.HP + int(dealt * x['heal']))
        if x.get('allyBoon'):
            for p in self.friends(f)[:1]:
                p.boon_next = 1
        if t.side == 'pc' and t.alive():
            self.mark(f, t, x.get('hit', []))
            if x.get('school') and not getattr(f, 'school_of', None):
                f.school_of = self.rng.choice(x['school'])
            if x.get('school'):
                self.mark(f, t, [[f.school_of, 1]])
            for v in x.get('vs', []):
                if (v.get('st') or v.get('drain')) and self.foe_cond(v['if'], f, t):
                    self.mark(f, t, v.get('st', []))
                    t.F = max(0, t.F - v.get('drain', 0))
            self.shove(f, t, x.get('push', 0))
        if f.alive() and (x.get('burst') or x.get('sweep') or x.get('wave')):
            # the rest of the area takes half (combat.md, Areas); a Burst doesn't tell friend from foe
            near = f if x.get('sweep') else t
            more = [p for p in self.enemies(f) + (self.friends(f) if x.get('burst') else []) if p is not t and p.alive() and p.pos == near.pos]
            self.foe_area(f, more, w, 'The fire' if x.get('burst') else 'The sweep', st=x.get('hit', []), split=2)
        if x.get('hitPress') and f.alive() and t.alive() and f.once['again'] != self.turn_id:
            f.once['again'] = self.turn_id
            self.foe_press(f, t)

    def foe_press(self, f, t, **kw):
        kw['boons'] = kw.get('boons', 0) + self.foe_boons(f, t, 'press')
        hit = self.press(f, t, **kw)
        self.foe_went_for.setdefault((self.round, id(t)), set()).add(id(f))
        if hit and t.side == 'pc':
            x = f.fx
            self.foe_landed[(id(f), id(t))] = self.round
            if x.get('pressGuard') and t.alive():
                t.press += x['pressGuard']
            if x.get('pressDrain'):
                t.F = max(0, t.F - 1)
            if not f.once[('pressed', id(t))] and t.alive():
                f.once[('pressed', id(t))] = 1
                self.mark(f, t, [[s, 1] for s in x.get('pressSt', [])])
                self.add_flame(f, x.get('pressGain', 0))
        return hit

    def mark(self, f, t, sts):
        for s, n in sts:
            if t.alive() and not (s == 'Poisoned' and t.has('Antidote Habit')):
                self.status(t, s, n, src=f)

    def shove(self, f, t, n):
        if n and self.R['foe_range'] and t.alive() and not t.S('Immobile') and t.held_by is None \
                and not (self.TUNE['ground'] and t.oath_of() and t.on_post()):  # Sworn Ground
            lo, hi = self.FIELD
            way = 1 if t.pos > f.pos else -1
            t.pos = max(lo, min(hi, t.pos + way * n))

    def foe_area(self, f, tg, w, label, st=(), dmg=True, push=0, split=1, once=False):
        """An area from f: each one caught is rolled for, then hurt and marked."""
        heroes = self.swallow(f, [p for p in tg if p.side == 'pc'])
        for p in heroes + [p for p in tg if p.side != 'pc']:
            if not p.alive() or p is f:
                continue
            if dmg:
                hit = self.strike(f, p, wager=w, exposed=True, single=False, area=True, label=label, split=split) is not None
            else:
                r, _ = self.attack_roll(f, p)
                hit = r >= p.defense(f)
                self.riposte(p, f, kind='gambit')
            if hit and p.side == 'pc' and p.alive():
                self.mark(f, p, st)
                self.shove(f, p, push)

    # --- the turn
    def foe_start(self, f):
        """What a foe does for free as its turn starts."""
        x = f.fx
        if f.mob:
            if x.get('song') and f.bodies >= 6:
                self.add_flame(f, 1)
            if x.get('regrow') and f.once['regrow_r'] != self.round and f.bodies < f.start_bodies:
                f.once['regrow_r'] = self.round
                f.bodies += 1
            if x.get('regain') and not f.once['regain'] and f.bodies < f.start_bodies:
                f.once['regain'] = 1
                f.bodies += 1
            if x.get('flees') and self.round >= x['flees']:
                f.down = True
                return
        if x.get('clear'):
            for s in [s for s in f.st if s in self.BAD and (x['clear'] == 'all' or s in x['clear'])]:
                f.st.pop(s)
        if x.get('named') and f.once['named_r'] != self.round:
            rich = [p for p in self.pcs if p.alive() and p.F > 0 and abs(p.pos - f.pos) <= 3]
            if rich:
                f.once['named_r'] = self.round
                p = max(rich, key=lambda p: p.F)
                p.F -= min(p.F, x['named'])
                self.L(f'    {f.name} calls a number: {p.name} is down to {p.F} Flame.')
        if x.get('pin'):
            free = [p for p in self.pcs if p.alive() and not p.S('Immobile')]
            if free:
                self.status(max(free, key=lambda p: abs(p.pos - f.pos)), 'Immobile', 1, src=f)
        if x.get('roar') and not f.once['roar']:
            heard = [p for p in self.pcs if p.alive() and abs(p.pos - f.pos) <= 1]
            for p in heard:
                f.once['roar'] = 1
                self.status(p, 'Hatred', 1, src=f)

    def hangs(self, f):
        """A boss who hides behind hired muscle stays back while the muscle stands."""
        return bool(f.fx.get('hangs')) and self.led(f) is not None

    def led(self, f):
        """Who attacks when f gives the word."""
        if 'leads' not in f.fx:
            return None
        who = f.fx.get('leadWho')
        return next((x for x in self.friends(f) if (x.block == who if who else x.mob)), None)

    def foe_toll(self, f):
        """An action: the mob it leads attacks now. True if it did."""
        m = self.led(f)
        if m is None or f.once['toll'] == self.turn_id:
            return False
        f.once['toll'] = self.turn_id
        near = [p for p in self.enemies(m) if abs(p.pos - m.pos) <= max(1, m.reach)]
        t = self.rng.choice([p for p in near if abs(p.pos - m.pos) <= m.reach] or near) if near else None
        if t is None:
            return False
        self.L(f'    {f.name} gives the word: {m.name} attacks.')
        if abs(t.pos - m.pos) > m.reach:
            if m.S('Immobile') or m.held_by is not None or not self.foe_step(m, t):
                return True
        if m.F >= max(1, self.guard_vs(m, t)) or t.S('Exposed'):
            hit = self.foe_strike(m, t) is not None
        else:
            hit = self.foe_press(m, t)
        if f.fx.get('leadMob') and m.alive():
            self.add_flame(m, 1)
        elif f.fx.get('leadFlame') or f.fx.get('leadGain') and hit:
            self.add_flame(f, 1)
        if f.fx.get('leadWith'):
            self.foe_help(f)
        return True

    def foe_help(self, f):
        """An action that helps its friends. True if there was one worth taking."""
        for a in f.fx.get('acts', []):
            key = ('act', a['n'])
            if a.get('once') and f.once[key] or f.once[key] == self.round or f.once['act_t'] == self.turn_id:
                continue
            pals = [p for p in self.friends(f) if abs(p.pos - f.pos) <= a['r']]
            if a['who'] == 'foes':
                hs = [p for p in self.pcs if p.alive() and p.F > 0 and abs(p.pos - f.pos) <= a['r']]
                if sum(p.F for p in hs) < 3:
                    continue
                for p in hs:
                    p.F -= min(p.F, a.get('drain', 0))
            else:
                if a['who'] == 'devils':
                    pals = [p for p in pals if p.ftags.get('devil')]
                if a['who'] == 'priests':
                    pals = [p for p in pals if 'riest' in p.block]
                thin = [p for p in pals if p.mob and a.get('bodies') and p.start_bodies - p.bodies >= a['bodies']]
                if thin:
                    thin[0].bodies += a['bodies']
                elif a.get('flame'):
                    pals = [p for p in pals if p.F < 7]
                    if not pals:
                        continue
                    for p in pals if a['who'] in ('all', 'devils', 'priests') else [max(pals, key=lambda p: p.Edge - p.F)]:
                        self.add_flame(p, a['flame'])
                elif a.get('clear'):
                    ill = [p for p in pals + [f] if any(s in self.BAD for s in p.st)]
                    if not ill:
                        continue
                    for p in ill:
                        p.st.pop(next(s for s in p.st if s in self.BAD))
                else:
                    continue
            f.once[key], f.once['act_t'] = self.round, self.turn_id
            self.L(f'    {f.name}: {a["n"]}.')
            return True
        return False

    def foe_special(self, f, t, struck):
        """One of its own moves instead of a plain attack: 'strike', 'act' or ''. The order and odds are play mode's."""
        x, g = f.fx, self.guard_vs(f, t)
        can = f.F >= max(1, g) or t.S('Exposed')
        near = abs(f.pos - t.pos) <= f.reach
        if self.foe_toll(f):
            return 'act'
        sig = x.get('sig', {})
        if not struck and sig.get('strike') is not None and getattr(f, 'sig_ready', False) and not f.once['sig'] and f.F > 0 \
                and (can or sig['strike'].get('ignGuard')) and (near or sig['strike'].get('fold')) and (sig.get('need') != 'bloodied' or t.half_hp()):
            self.foe_signature(f, t)
            return 'strike'
        kill = can and near and max(g, f.F) + f.Edge - t.armor() >= t.HP + t.vig
        if kill:
            return ''
        if self.foe_help(f):
            return 'act'
        if struck:
            return ''
        if x.get('black') and not f.once['black'] and f.F >= 3 and sum(p.alive() and p.pos == f.pos for p in self.pcs + self.minions) >= 2:
            f.once['black'], w = 1, f.F
            self.L(f'    {f.name} erupts in black flame.')
            self.foe_area(f, [p for p in self.enemies(f) + self.friends(f) if p.pos == f.pos], w, 'Black Flame')
            f.F = 0
            return 'strike'
        gams = [m for m in x.get('gam', []) if f.F >= m['cost'] and abs(f.pos - t.pos) <= max(m['r'], 0 if m['r'] else f.reach) and not m.get('held')
                and not (m.get('need') and not t.S(m['need']))
                and (any(not t.S(s) for s, _ in m.get('st', [])) or m.get('hateSelf') and not t.S('Hatred') or m.get('drain') or m.get('dmg'))]
        if not gams or self.rng.random() > (0.9 if not can else 0.7 if f.role == 'controller' else 0.4):
            return ''
        m = self.rng.choice(gams)
        self.foe_gambit(f, t, m)
        return 'strike'

    def foe_gambit(self, f, t, m):
        f.F -= m['cost']
        self.gain_halo(f)
        for p in [p for p in self.pcs if p.alive() and p.pos == f.pos] if m.get('burst') else [t]:
            r, _ = self.attack_roll(f, p, self.foe_boons(f, p, 'gambit'))
            if self.rooted(p):
                self.L(f'    {f.name}\'s gambit on {p.name} fails against Rooted Mountain.')
            elif r >= p.defense(f):
                self.L(f'    {f.name} uses a gambit ({m["n"]}) on {p.name}: {r}, hit.')
                self.mark(f, p, m.get('st', []))
                if m.get('hateSelf'):
                    self.status(p, 'Hatred', 1, src=f)
                p.F = max(0, p.F - m.get('drain', 0))
                if m.get('halo'):
                    p.halo = 0
                if m.get('dmg'):
                    self.damage(p, max(0, m['dmg'] - p.armor()), f)
                self.shove(f, p, m.get('push', 0))
                self.riposte(p, f, kind='gambit')
            else:
                self.L(f'    {f.name} uses a gambit ({m["n"]}) on {p.name}: {r}, miss.')
                self.opening(p, f, 'gambit')
                self.riposte(p, f, kind='gambit')

    # --- Signatures and phases
    def sig_worth(self, f):
        """Is a Signature that isn't a Strike worth using now?"""
        s = f.fx.get('sig')
        if s is None or s.get('strike') is not None:
            return False
        if s.get('dmg') and f.F < min(6, f.T + 2):
            return False
        if s.get('area'):
            return bool(self.caught(f, s))
        return True

    def caught(self, f, s):
        """Who a Signature's area would hit: one band for a Wave or an area at a distance, else everyone that near."""
        hs = [p for p in self.enemies(f) if abs(p.pos - f.pos) <= s['r'] and not (s.get('lower') and p.T >= f.T)]
        if s['area'] in ('band', 'zone') and hs:
            best = max({p.pos for p in hs}, key=lambda b: sum(p.pos == b for p in hs))
            hs = [p for p in hs if p.pos == best]
            if s['area'] == 'zone' or s.get('all'):
                hs += [p for p in self.friends(f) if p.pos == best]
        elif s['area'] == 'field' and hs:
            hs += [p for p in self.friends(f) if abs(p.pos - f.pos) <= s['r']]
        return hs

    def foe_signature(self, f, t):
        s = f.fx['sig']
        f.once['sig'] = 1
        self.metrics['foe_sig_halo'] += f.halo >= 6
        f.sig_low = 5 if f.halo >= 10 else 0
        self.L(f'    ** {f.name} uses its Signature: {s.get("name", "")} **')
        me = s.get('self', {})
        if s.get('quits'):
            f.down = True
            self.L(f'    {f.name} isn\'t paid enough for this, and leaves.')
            return
        if self.shouted_down(f):
            return
        if s.get('betray'):
            pals = self.friends(f)
            if pals:
                w, v = f.F, max(pals, key=lambda p: not p.mob)
                self.strike(f, v, exposed=True)
                self.add_flame(f, max(2, w))
        if me.get('clear'):
            for k in [k for k in f.st if k in self.BAD]:
                f.st.pop(k)
        self.add_flame(f, me.get('flame', 0))
        if me.get('hide'):
            f.st['Concealed'] = 99
        for p in self.friends(f) if s.get('allies') else []:
            if s['allies'].get('press'):
                near = [h for h in self.enemies(p) if abs(h.pos - p.pos) <= p.reach]
                if near and p.alive():
                    self.foe_press(p, near[0])
            if s['allies'].get('clear'):
                for k in [k for k in p.st if k in self.BAD]:
                    p.st.pop(k)
        if s.get('spawn'):
            self.spawn(f, s['spawn'])
        if s.get('area'):
            tg, w = self.caught(f, s), f.F
            if s.get('dmg') or s['area'] != 'within':
                self.foe_area(f, tg, w, 'Signature', st=s.get('st', []), dmg=bool(s.get('dmg')), push=s.get('push', 0))
                if s.get('dmg'):
                    f.F = 0
            else:  # no attack in it: no roll
                for p in tg:
                    self.shove(f, p, s.get('push', 0))
                    self.mark(f, p, s.get('st', []))
            self.add_flame(f, s.get('flameEach', 0) * len(tg))
        if s.get('strike') is not None:
            q = s['strike']
            if q.get('fold'):
                f.pos = t.pos
                self.trespass(f)
            out = self.foe_strike(f, t, declare=bool(q.get('declared')), boons=q.get('boon', 0), ignore_guard=bool(q.get('ignGuard')), pen=q.get('pierce', 0))
            if out not in (None, 'illegal') and t.side == 'pc':
                self.mark(f, t, q.get('st', []))

    def spawn(self, f, what):
        name, n = what
        b = self.foe_book(name)
        if b is None:
            return
        u = self.make_foe(b)
        if u.mob:
            u.bodies = u.start_bodies = n
        u.name += f' ({len(self.foes)})'
        u.pos, u.first_curse, u.circle_round, u.oath, u.acted, u.int_left = f.pos, False, -1, None, False, 0
        self.foes.append(u)
        self.L(f'    {u.name} joins the fight.')

    def foe_phase(self, f, n):
        """A Legend's next phase."""
        f.phase = n
        p = f.fx.get('phase', {}).get(str(n), {})
        for k in ('acts', 'gam') if n == 2 and '1' in f.fx.get('phase', {}) else ():
            f.fx.pop(k, None)  # what only the first phase had
        f.fx = merged(f.fx, p)
        f.G += p.get('guard', 0)
        f.Def += p.get('Def', 0)
        f.Edge += p.get('edge', 0)
        f.reach = max(f.reach, p.get('reach', 0))
        if p.get('healNow'):
            f.HP = min(f.maxHP, f.HP + round(f.maxHP * p['healNow']))
        if p.get('spawnNow'):
            self.spawn(f, p['spawnNow'])
        if p.get('boomNow'):
            self.boom(f, p['boomNow'])
        if p.get('againNow') and f.fx.get('sig'):  # one last breath of fire
            self.again = f

    def boom(self, f, b):
        d = {'tier2': 2 * f.T, 'T+1': f.T + 1}.get(b['dmg'], b['dmg'])
        for p in [p for p in self.enemies(f) if abs(p.pos - f.pos) <= b['r']]:
            self.L(f'    {f.name} bursts at {p.name}.')
            self.damage(p, max(0, d - p.armor()), f, area=True)

    def foe_bloodied(self, f):
        b = f.fx.get('blood')
        if b:
            self.add_flame(f, b['flame'])
            for p in [p for p in self.pcs if p.alive() and abs(p.pos - f.pos) <= b['r']]:
                self.mark(f, p, b['st'])

    def foe_falls(self, t, src):
        """A foe reaches 0 HP. True if it stands back up."""
        x = t.fx
        if x.get('souls') and not t.once['souls']:
            t.once['souls'], t.HP = 1, max(1, t.maxHP // 4)
            t.down = False
            self.L(f'      {t.name} stands back up: many souls.')
            return True
        t.down = True
        if x.get('boom'):
            self.boom(t, x['boom'])
        if x.get('spawn'):
            self.spawn(t, x['spawn'])
        if x.get('promotion'):
            for p in [p for p in self.friends(t) if 'riest' in p.block][:1]:
                self.add_flame(p, 2)
        return False

    def foe_stays(self, t):
        x = t.fx
        stay = x.get('stay')
        return bool(x.get('noRout') or x.get('mindless')) or bool(stay) and any(
            p.kind in ('elite', 'Legend') if stay == '*' else slug(p.block) in stay for p in self.friends(t))
