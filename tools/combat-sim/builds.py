"""Tree builds in the mock fights (docs/rules/playtest.md, "Tree builds").

The bare engine in sim.py leaves abilities out. This adds the flat, always-on
part of real tree nodes (Edge, Armor, Defense, HP, starting Flame, damage
riders, Flame riders) to a whole party built the same way, and compares each
build's odds with the bare party. A build far above the others points at
nodes that stack too well.

Run: python3 tools/combat-sim/builds.py             (tree builds)
     python3 tools/combat-sim/builds.py attributes  (Body spreads)
     python3 tools/combat-sim/builds.py combos      (cross-style combos, attack tags)
     python3 tools/combat-sim/builds.py crowds      (fights with many foes)
"""
import random
import statistics as st

import sim
from sim import PATHS, TUNED, ENCOUNTERS, roll, foe, fight

# Each build: the nodes it owns at Tier III (about 8 purchases) and Tier V
# (about 16), reduced to numbers. T is the character's Tier. Keys:
#   edge, armor, def, hp_t (HP per Tier), flame0 (starting Flame)
#   pen (ignore Armor), dmg (flat Strike damage), dmg_press (per Press hit
#   this turn), allin (damage when the Strike spends all Flame), first (damage
#   on the first Strike of the fight), bloodied_dmg, both_hit (damage when the
#   Press and the Strike hit the same foe this turn), drop_flame (Flame on a
#   drop), press_flame (Flame on a Press hit), drain (target loses Flame on a
#   Press hit), selfdmg8 (damage to yourself when you Strike with 8+ Flame),
#   channel (once a fight, it doesn't hurt), doom (Doom the GM gets to spend),
#   halve (halve one hit a fight), vigor_drink (heal half damage)
BUILDS = {
    'Bare engine': lambda T: {},
    # III: First Cut, Clean Line, Edge of Intent, Through the Guard, Half-Step,
    #      Divide the Many, Ahead of the Blade.
    # V adds Meti's Infinite Edge (keystone), Afterimage, Between Moments,
    #      Imperceptible (keystone), Guard Means Nothing, Ryam's Lesson.
    'Cutting': lambda T: dict(pen=1 + (T >= 4), dmg_press=2 if T >= 3 else 1, **({'def': 2} if T >= 5 else {})),
    # III: Law of Shape, Naked Instrument, Hungry for Blood, Iron Wrist,
    #      Blade Without Fear, Never Step Back, Splitting Blow.
    # V adds The Hand Becomes the Sword (keystone, +1 Edge), Split the
    #      Mountain, Thought Is Slower, Kill Your Master, No Hesitation, Wide Arc.
    'Sword Law': lambda T: dict(edge=1 + (T >= 3) + (T >= 5), pen=1, **{'def': 1}),
    # III: Sword Hand, Part Flesh, First Blood, A Few Serious Blows,
    #      Two Blows One Breath, Kill to Rest, Train Until You Vomit.
    # V adds Three Blows, Exhausted Killer, Ruined Body, Blood Before
    #      Breakfast, Sunder Armour, Cleave Bone.
    # (December 2026: A Few Serious Blows +1, Kill to Rest 1 Flame; the round-4 curse
    #  now applies at Tier V too, lifted only while bloodied by Exhausted Killer, and
    #  Sunder Armour counts as 1 more Armor ignored.)
    'Pattram Sword Hand': lambda T: dict(
        edge=1, pen=1 + (T >= 5), flame0=1 + (T >= 5), first=1, both_hit=1 + (T >= 5), drop_flame=1,
        hp_t=1, bloodied_dmg=2 if T >= 5 else 0, r4curse=True if T < 5 else 'bloodied'),
    # III: Single Point, One-Point Blow, First Touch, Two-Point Blow,
    #      Breathing Method, Empty the Lungs, Eight Points.
    # V adds Pin-Prick, Four Points, Ten-Point Blow (keystone), Second
    #      Breath, Stolen Moment, Hidden Channel.
    # (December 2026, "the deadliest style": Single Point gives Tier in Edge on a foe
    #  you've Pressed, Eight Points 2 x Tier, Breathing Method 1 Flame on a Press that
    #  hits. The price: Tier in self-damage at 8+ Flame (half with the keystone, and
    #  not once a fight with Hidden Channel), and 1 Doom each, all spent in this fight.)
    'Ki Rata': lambda T: dict(dmg_press=T, pen=9, first_touch=1, eight=2 * T, drain=1, flame0=1, press_flame=1,
                              selfdmg8=T if T < 5 else (T + 1) // 2, channel=T >= 5, doom=1),
    # III: Drinking Edge, Taste, Scent of Blood, Frenzy, Drink the Fire,
    #      Starve the Blade, Choke on It, Feed Now.
    # V adds Soul Draw, Never Sated (keystone), Long Draught, Loose the Leash,
    #      Deep Cut, Red Mouth.
    # (December 2026, "the hungry blade": Hunger 0 to 3 gives that much Edge, rises on a
    #  turn without a Strike that hits, and at 3 drinks your Tier + 1 in HP from you or
    #  an ally. A drop empties it (to 1 with the keystone) and heals your Tier; Soul Draw
    #  heals fully once a fight; Frenzy stops at +2.)
    'Murderous Blade': lambda T: dict(hunger=dict(start=1, drink=T + 1, floor=int(T >= 5), leash=2 if T >= 5 else 0),
                                      vigor_drink=T >= 5, kill_heal=T, soul_draw=T >= 5,
                                      frenzy=2, frenzy_max=2, drop_flame=3, bloodied_hit=1, feed_now=T >= 3, choke=T >= 3),
    # III: Resplendent Soul, Primal Movement, Older Than Gods, Twin Soul Form,
    #      Old Shell, Made Against Giants, Shell of Ages.
    # V adds Soul Leads, Ten Thousand Places (keystone), Remembered Lives,
    #      Unbreakable Order (keystone, +1 Armor), Wall Against Black Flame.
    'Krayu Mat': lambda T: dict(hp_t=1, armor=1 if T >= 5 else 0, edge_legend=1, noscale=True),
    # III: Studded Skull, Impervious, Take It on the Brow, Hardening Breath,
    #      Skull Like a Stone, Thick Skull, Iron in the Bone.
    # V adds No Blade Cuts It (keystone, +1 Armor) and the Third Stud branch.
    # (December 2026: Skull Like a Stone no longer adds Armor while bloodied.)
    'Head of John': lambda T: dict(armor=1 + (T >= 5), halve=1),
    # Second round: builds whose value is in statuses, interrupts and support.
    # III: The Circle, Artless Strike, No Form at All, One More Cup, Stagger
    #      Aside, Pankration Hold, Fall Down Laughing.
    # V adds The Beetle Cuts the Lion (keystone: Artless Strike costs 2),
    #      Continuous Motion (keystone: 2 Flame after a hit), Lean Back.
    'Pankrash': lambda T: dict(circle=True, artless=2 if T >= 5 else 3, stagger=5, stagger_flame=2, hit_flame=2 if T >= 5 else 0),
    # III: Healing Press, Set the Bone, Two Hands, Wrong Meridian, Long Ache,
    #      Blood Runs Backward, Calm Hands.  V adds Last Press (keystone),
    #      Close the Channel, Stop the Heart (keystone).
    'Medicine Palm': lambda T: dict(heal=T + 1, heal_two=True, gambit=(2, 'Weakened', 2), gambit_dmg=T, heal_flame=T >= 5),
    # III: Road Stance, Heal on the Road, Pilgrim's Stride, Bad Roads Make Hard
    #      Feet, Useful News, Dance at the Crossroads, Know the Style.
    # V adds Walk It Off (keystone), Warned in Time (keystone, +1 Guard).
    'Pilgrim Fist': lambda T: {'def': 1, 'armor': 1, 'armor_bloodied': 1, 'party_flame0': 1, 'know_style': 1},
    # III: Clan Initiate, Coated Edge, Slow Rot, Two Venoms, Lizard Skin,
    #      Lizard Patience, Paralysing Dose.  V adds Black Lotus (keystone:
    #      poison deals Tier), Screaming Dose, Mark the Quarry, Silver Blades.
    'Shadow Arts': lambda T: dict(ambush=True, ambush_pen=9, poison=T if T >= 5 else 1, two_venoms=True,
                                  gambit=(2, 'Stunned', 1) if T >= 3 else None, gambit_need='Poisoned'),
    # III: Answering Blade, Quick Whistle, A Lifted Hand, Will Alone, Blades in
    #      Orbit, Many Edges (six weapons), Hungry Steel, Blades Already Drawn.
    # V adds Crushing Weight (keystone: orbit damage ignores 1 Armor), Thousand
    #      Edges, Blood Draining Sword Soul, Death Poetry, Scatter the Field,
    #      Wreck the Ground, Cleave the Mountain (keystone).
    # Orbit damage never rolls. With no bands here, half the living foes (rounded
    # up) count as at Close.
    'Sword Souls': lambda T: dict(
        edge=3 if T >= 5 else 2, flame0=2,
        orbit=dict(dmg=(T + 1) // 2, blood=1, pierce=int(T >= 5), drink=int(T >= 5)),
        **(dict(drop_flame=2, scatter=1, cleave=1) if T >= 5 else {})),
}

# Doom comes once a session: this is every fight after the first.
BUILDS['Ki Rata, later fights'] = lambda T: dict(BUILDS['Ki Rata'](T), doom=0)


# Cross-style combos (styles.md#attack-tags): a Form's build plus tagged
# passives from a second style, which work in any Form. Each entry: the base
# build and the dip's numbers. "Same bonus, best one" (styles.md#same-bonus-
# best-one): for the same kind of bonus from two styles, only the bigger counts.
SAME_KIND = ('edge', 'pen', 'dmg', 'dmg_press', 'first', 'allin', 'bloodied_dmg')
COMBOS = {
    # Bladed fists: Naked Instrument (+1 Edge) and Iron Wrist (ignore 1 Armor).
    'Pattram + Sword Law dip': ('Pattram Sword Hand', lambda T: dict(edge=1, pen=1)),
    # A Cutter with Naked Instrument and Iron Wrist.
    'Cutting + Sword Law dip': ('Cutting', lambda T: dict(edge=1, pen=1)),
    # A Sword Law fighter with Clean Line (+1 damage per Press hit).
    'Sword Law + Clean Line': ('Sword Law', lambda T: dict(dmg_press=1)),
    # Sword Law with Many Edges (six weapons in the air; Thousand Edges at Tier V).
    'Sword Law + Many Edges': ('Sword Law', lambda T: dict(edge=min(T, 3 if T >= 5 else 2))),
    # Pankrash with No Sword Needed, Naked Instrument and Iron Wrist.
    'Pankrash + Sword Law dip': ('Pankrash', lambda T: dict(edge=1, pen=1)),
}


def combo(name, T, best):
    base, dip = COMBOS[name]
    m, d = dict(BUILDS[base](T)), dip(T)
    for k, v in d.items():
        if k in SAME_KIND and best:
            m[k] = max(m.get(k, 0), v)
        else:
            m[k] = m.get(k, 0) + v
    return m


def combos(N=1500):
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(pick))
        for name, (base, _) in COMBOS.items():
            BUILDS['_stack'] = lambda T_, n=name: combo(n, T_, False)
            BUILDS['_best'] = lambda T_, n=name: combo(n, T_, True)
            for label, b in ((base, base), (name + ', stacked', '_stack'), (name + ', best one', '_best')):
                cells = [run(T, ENCOUNTERS[e], b, N) for e in pick]
                print(f'{label:40s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
            print()
        BUILDS.pop('_stack'); BUILDS.pop('_best')


def pc(path, T, cfg, mods):
    c = sim.pc(path, T, cfg)
    m = dict(mods)
    c.m = m
    c.Edge += m.get('edge', 0)
    c.Armor = min(3, c.Armor + m.get('armor', 0))
    c.Def += m.get('def', 0) + m.get('know_style', 0)
    c.HP = c.maxHP = c.maxHP + m.get('hp_t', 0) * T + m.get('hp', 0)
    c.F += m.get('flame0', 0) + m.get('party_flame0', 0)
    c.first_done = False
    c.halves = m.get('halve', 0)
    c.G += m.get('guard', 0)
    c.saves = m.get('already_dead', 0)       # relic: a hit that would defeat you deals nothing
    c.not_yet = m.get('not_yet', 0)          # relic: a hit that would defeat you deals half
    c.ash = m.get('ash', 0)                  # relic: once, take your Tier less from a hit
    c.used = set()                           # once-a-fight relic powers spent
    c.sweeps = m.get('free_sweep', 0)
    c.hit_by = 0
    c.drops = 0
    c.hungry = m['hunger']['start'] if m.get('hunger') else 0
    c.st = {}
    return c


def take(t, d):
    if t.mob is not None:
        k = max(1, d // t.thr)
        t.mob = max(0, t.mob - k)
        return
    m = getattr(t, 'm', None)
    if m is not None and t.halves and d >= 6:
        t.halves -= 1
        d //= 2
    if m is not None and getattr(t, 'ash', 0) and d >= 2 * t.T:
        t.ash -= 1
        d = max(0, d - t.T)
    v = getattr(t, 'vig', 0)
    if m is not None and d >= t.HP + v:
        if getattr(t, 'saves', 0):
            t.saves -= 1
            d = 0
        elif getattr(t, 'not_yet', 0):
            t.not_yet -= 1
            d //= 2
    if v:
        soak = min(v, d); t.vig = v - soak; d -= soak
    was_up = m is not None and t.HP > t.maxHP // 2
    t.HP -= d
    if was_up and m.get('bloodied_flame') and 0 < t.HP <= t.maxHP // 2 and 'bf' not in t.used:
        t.used.add('bf')
        t.F = min(10, t.F + m['bloodied_flame'])  # Devil-bound: the devil wants you alive


ROUND = [1]


def has(c, s):
    return getattr(c, 'st', {}).get(s, 0) > 0


def tick(c):
    """Statuses last until the end of the bearer's next turn."""
    for k in list(c.st):
        if k != 'Poisoned':
            c.st[k] -= 1
            if c.st[k] <= 0:
                del c.st[k]


def turn(a, allies, enemies, cfg, foes_acted):
    a.F = min(10, a.F + cfg['fpt'](a.T))
    tgts = [e for e in enemies if e.alive()]
    if not tgts:
        return
    m = getattr(a, 'm', {})
    acts = 2
    if has(a, 'Poisoned'):
        a.HP -= a.st['Poisoned']  # 1, or the poisoner's Tier with Black Lotus
        acts -= a.st.get('purge', 1)  # an action to purge it (two with Two Venoms)
        a.st.pop('Poisoned'); a.st.pop('purge', None)
        if not a.alive():
            return
    if has(a, 'Stunned'):
        acts = 0
    elif has(a, 'Dazed'):
        acts = min(acts, 1)
    if m.get('heal'):
        # Healing Press: the Press action goes to an ally at Close (no roll).
        hurt = sorted([p for p in allies if p.alive() and getattr(p, 'vig', 0) < p.maxHP // 4 and p.HP < p.maxHP], key=lambda p: p.HP / p.maxHP)
        for k, p in enumerate(hurt[:2 if m.get('heal_two') else 1]):
            amt = m['heal'] if k == 0 else m['heal'] // 2  # Two Hands: the second ally gets half
            p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + amt)  # vigor, capped at a quarter of HP
        if hurt:
            a.pressed_ally = True
            if m.get('heal_flame'):
                a.F = min(10, a.F + 1)
    if a.side == 'pc' and getattr(a, 'sweeps', 0):
        a.sweeps -= 1  # relic: a free Sweep that wagers Tier + 2 Flame that isn't yours
        w = a.T + m.get('sweep_wager', 2)
        half = m.get('sweep_half') == 'all' or (m.get('sweep_half') and a.sweeps == 0 and m.get('free_sweep', 0) > 1)
        for e in tgts:
            if e.alive() and (e.mob is not None or w >= e.guard):
                if roll(max(-3, min(3, a.T - e.T))) >= e.Def:
                    dd = max(1, w + a.Edge - getattr(e, 'Armor', 0))
                    take(e, (dd + 1) // 2 if half else dd)
                    if e.mob is None:
                        e.press = 0
        tgts = [e for e in enemies if e.alive()]
        if not tgts:
            return
    if a.side == 'pc' and m.get('stun_once') and 'stun' not in a.used and acts:
        big = max(tgts, key=lambda e: (e.mob is None, e.turns, e.HP))
        if big.mob is None:
            a.used.add('stun')  # relic: once a fight, a foe within Short is Stunned (an action)
            big.st = getattr(big, 'st', {})
            big.st['Stunned'] = 1
            acts -= 1
    if a.side == 'pc':
        t = min(tgts, key=lambda e: (e.mob is None, e.guard if e.mob is None else 0))
    else:
        t = random.choice(tgts)
    scale = max(-3, min(3, a.T - t.T))
    if m.get('noscale') and scale < 0:
        scale = 0
    scale += m.get('boon', 0)  # Angel-stuff against devils
    if (m.get('r4curse') and ROUND[0] >= 4 and not a.drops
            and not (m['r4curse'] == 'bloodied' and a.HP <= a.maxHP // 2)):
        scale -= 1  # Sword Hand: a curse from round 4 until you drop a foe (Exhausted Killer: not while bloodied)
    pressed = getattr(a, 'pressed_ally', False)
    a.pressed_ally = False
    if pressed:
        acts -= 1
    struck = False
    press_hits = 0
    armor_t = getattr(t, 'Armor', 0)
    if getattr(t, 'm', None) is not None and t.HP <= t.maxHP // 2:
        armor_t = min(3, armor_t + t.m.get('armor_bloodied', 0))
    while acts > 0 and t.alive():
        exposed = has(t, 'Exposed') or (m.get('ambush') and not a.first_done)
        feed = m.get('feed_now') and t.mob is None and t.HP <= t.maxHP // 2  # Feed Now: ignore Guard vs bloodied
        g = m.get('gambit')
        if (not struck and g and t.mob is None and not has(t, g[1]) and a.F >= g[0] and a.F < t.guard and not exposed
                and (not m.get('gambit_need') or has(t, m['gambit_need']))
                and getattr(a, 'gambits_used', 0) < m.get('gambit_max', 99)):
            a.gambits_used = getattr(a, 'gambits_used', 0) + 1
            r = roll(scale + sim.attack_bonus(a))
            a.F -= g[0]
            if r >= t.Def:
                t.st[g[1]] = g[2]
                if m.get('gambit_dmg'):
                    take(t, m['gambit_dmg'])
            else:
                a.F = max(0, a.F - 1)
            struck = True
            acts -= 1
            continue
        if (not struck and m.get('artless') and t.mob is None and not exposed and pressed and
                a.F >= m['artless'] + 1 and a.F < t.guard):
            # Artless Strike: pay the cost and Strike as if the target were Exposed.
            a.F -= m['artless']
            exposed = True
        if (not struck and m.get('noguard_once') and 'ng' not in a.used and pressed and t.mob is None
                and 3 <= a.F < t.guard):
            a.used.add('ng')  # relic: once a fight, a Strike that needs no Guard
            feed = True
        if not struck and (a.F >= t.guard or ((exposed or feed) and a.F >= 1)) and (pressed or exposed or a.F >= t.guard + cfg['press_first_margin'] or t.mob is not None):
            if exposed:
                scale = max(scale, 0)
                t.st.pop('Exposed', None)
            wide = area_strike(a, enemies, scale) if a.side == 'pc' else None
            if wide is not None:
                a.F = min(10, getattr(a, 'F_next', 0)) if wide else max(0, a.F - 1)
                a.F_next = 0
                struck = a.first_done = True
                acts -= 1
                continue
            bl = t.mob is None and t.HP <= t.maxHP // 2
            f0 = a.F  # the Flame you Strike with
            r = roll(scale + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) + (m.get('bloodied_hit', 0) if bl else 0)
            tm = getattr(t, 'm', None) or {}
            if (tm.get('paradox') or tm.get('curse_first')) and getattr(t, 'rint', 0) != ROUND[0]:
                t.rint = ROUND[0]  # relic interrupts: once a round, a Strike at you rolls twice (keep lower) or takes a curse
                r2 = roll(scale - 1 + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) if tm.get('curse_first') else \
                    roll(scale + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0)
                r = min(r, r2) if tm.get('paradox') else r2
            tdef = t.Def + (2 if tm.get('zero_def') and t.F == 0 else 0)
            if t.Def <= r < tdef:
                r = -1  # Nothing to Cling To: +2 Defense at 0 Flame
            if r >= t.Def and (tm.get('books') or tm.get('foreclose')):
                t.hit_since = True
                t.hit_by += 1
            if r >= t.Def and tm.get('stagger') and getattr(t, 'intr_round', 0) != ROUND[0]:
                t.intr_round = ROUND[0]  # Stagger Aside: one interrupt a round
                if random.randint(1, 6) >= tm['stagger']:
                    r = -1
                    t.F = min(10, t.F + tm.get('stagger_flame', 0))
            if r >= t.Def:
                d = a.F + a.Edge + sim.dmg_bonus(a) + (a.T if r >= 20 else 0)
                d += m.get('dmg', 0) + m.get('dmg_press', 0) * press_hits + m.get('allin', 0)
                if m.get('frenzy'):  # +1 per foe dropped (and, from December 2026, per foe left bloodied)
                    d += min(m.get('frenzy_max', a.T), a.drops + len(getattr(a, 'blooded', ())))
                if m.get('hunger'):
                    d += a.hungry
                    a.fed = True
                    if m['hunger']['leash'] and a.hungry == 3:  # Loose the Leash
                        d += m['hunger']['leash'] * a.hungry
                        a.hungry = 0
                if m.get('first') and not a.first_done:
                    d += m['first']
                if m.get('both_hit') and press_hits:
                    d += m['both_hit']
                if m.get('bloodied_dmg') and a.HP <= a.maxHP // 2:
                    d += m['bloodied_dmg']
                if m.get('first_touch') and not foes_acted:
                    d += m['first_touch']
                if m.get('eight') and a.F >= 8:
                    d += m['eight']
                if m.get('edge_legend') and t.mob is None and t.T >= a.T and t.turns > 2:
                    d += m['edge_legend']
                if m.get('higher_dmg') and t.T > a.T:
                    d += m['higher_dmg']  # War-relic
                if m.get('books') and getattr(a, 'hit_since', False):
                    d += m['books']  # Balance the Books
                    a.hit_since = False
                if m.get('foreclose') and 'fc' not in a.used and a.hit_by >= 2:
                    a.used.add('fc')
                    d += min(2 * a.hit_by, 2 * a.T)
                if has(t, 'Vulnerable'):
                    d += 2
                if has(a, 'Weakened'):
                    d //= 2
                pen = m.get('pen', 0) + (m.get('ambush_pen', 0) if m.get('ambush') and not a.first_done else 0)
                d -= max(0, armor_t - pen)
                d = max(1, d)
                before = t.alive()
                was_bl = t.mob is None and t.HP <= t.maxHP // 2
                take(t, d)
                if m.get('double_once') and 'dbl' not in a.used and t.alive():
                    a.used.add('dbl')  # the damage again
                    take(t, d)
                if m.get('maybe_cut') and 'mc' not in a.used and t.alive() and t.mob is None:
                    a.used.add('mc')  # Maybe Cut: the GM picks the lighter choice for the foe
                    if d >= t.HP + getattr(t, 'vig', 0):
                        t.st['Exposed'] = 1
                    elif m['maybe_cut'] == 'exposed' or d >= 6:
                        t.st['Exposed'] = 1
                    else:
                        take(t, d)
                if m.get('wave_once') and 'wave' not in a.used and any(e.alive() and e is not t for e in enemies):
                    a.used.add('wave')  # once a fight, a Wave at full damage
                    for e in enemies:
                        if e.alive() and e is not t and roll(scale) >= e.Def:
                            take(e, max(1, d + max(0, armor_t - pen) - getattr(e, 'Armor', 0)))
                if m.get('frenzy') == 2 and t.mob is None and not was_bl and t.alive() and t.HP <= t.maxHP // 2:
                    a.blooded = getattr(a, 'blooded', set()) | {id(t)}  # Frenzy also counts foes you've left bloodied
                if m.get('vigor_drink'):
                    a.HP = min(a.maxHP, a.HP + d // 4)  # vigor is capped at a quarter of HP
                if m.get('choke') and t.mob is None and not was_bl and t.alive() and t.HP <= t.maxHP // 2:
                    t.st['Dazed'] = 1  # Choke on It
                if m.get('poison') and t.alive() and t.mob is None:
                    t.st['Poisoned'] = m['poison']
                    t.st['purge'] = 2 if m.get('two_venoms') else 1
                if m.get('hit_flame'):
                    a.F_next = m['hit_flame']
                if before and not t.alive():
                    a.drops += 1
                    a.F_next = m.get('drop_flame', 0)
                    if m.get('kill_heal'):  # Drinking Edge: the dying foe's soul flame
                        if m.get('soul_draw') and 'soul' not in a.used and a.HP <= a.maxHP // 2:
                            a.used.add('soul')  # Soul Draw: once a fight, all your HP
                            a.HP = a.maxHP
                        a.HP = min(a.maxHP, a.HP + m['kill_heal'])
                    if m.get('hunger'):
                        a.hungry = min(a.hungry, m['hunger']['floor'])
                t.press = 0
                a.F = 0 + getattr(a, 'F_next', 0)
                a.F_next = 0
            else:
                a.F = 0 if m.get('allin') else max(0, a.F - 1)
            struck = True
            a.first_done = True
            if m.get('selfdmg8') and f0 >= 8:  # Single Point: hit or miss, ignoring Armor
                if m.get('channel') and 'channel' not in a.used:
                    a.used.add('channel')  # Hidden Channel: once a fight, it doesn't hurt
                else:
                    a.HP -= m['selfdmg8']
                    if not a.alive():
                        break
        elif not pressed:
            # The Circle: a boon on your first attack each round (the Press) against a foe who attacked you.
            r = roll(scale + sim.attack_bonus(a) + (1 if m.get('circle') else 0) + m.get('press_boon', 0)) + getattr(a, 'press_hit', 0)
            tm = getattr(t, 'm', None) or {}
            if r >= t.Def + (2 if tm.get('zero_def') and t.F == 0 else 0):
                a.F += 2 + m.get('press_flame', 0)
                press_hits += 1
                if r >= 15:
                    a.F += 1 + m.get('press15_flame', 0)
                    t.F = max(0, t.F - 1)
                if m.get('drain'):
                    t.F = max(0, t.F - m['drain'])
                if a.path == 'Edge' and r >= 15:
                    a.F += 1
                if t.mob is None:
                    t.press += 1
                elif r >= 15:
                    t.mob -= 1
            else:
                a.F += 1 + m.get('press_miss_flame', 0)
            a.F = min(10, a.F)
            pressed = True
        else:
            break
        acts -= 1
    if hasattr(a, 'st'):
        tick(a)


def hunger(a, allies):
    """Murderous Blade: the end of the turn. No blood drawn: hungrier. At 3 it drinks,
    from you while you're above half HP, or else from the healthiest one standing."""
    h = getattr(a, 'm', {}).get('hunger')
    if not h or not a.alive():
        return
    if not getattr(a, 'fed', False):
        a.hungry = min(3, a.hungry + 1)
    a.fed = False
    if a.hungry == 3:
        who = a if a.HP > a.maxHP // 2 else max((p for p in allies if p.alive()), key=lambda p: p.HP / p.maxHP)
        who.HP -= h['drink']  # vigor and Armor don't stop it


def at_close(foes):
    """The foes at Close, for a script with no bands: half the living, rounded up."""
    up = [f for f in foes if f.alive()]
    return up[:(len(up) + 1) // 2]


def orbit(a, enemies):
    """Sword Souls: what the flying weapons do by themselves at the end of the turn."""
    o = getattr(a, 'm', {}).get('orbit')
    if not o or not a.alive():
        return
    for e in at_close(enemies):
        bl = e.mob is None and e.HP <= e.maxHP // 2
        d = max(0, o['dmg'] - max(0, getattr(e, 'Armor', 0) - o['pierce'])) + (o['blood'] if bl else 0)
        if d <= 0:
            continue
        if bl and o['drink']:  # Blood Draining Sword Soul: vigor, capped at a quarter of HP
            a.vig = min(a.maxHP // 4, getattr(a, 'vig', 0) + o['drink'])
        take(e, d)
        if not e.alive():
            a.drops += 1
            a.F = min(10, a.F + a.m.get('drop_flame', 0))


def area_strike(a, enemies, scale):
    """Cleave the Mountain (once a fight, full damage) or Scatter the Field (half)
    in place of a Strike at one foe, when enough foes are in reach. None if not."""
    m = getattr(a, 'm', {})
    if not m.get('cleave') and not m.get('scatter'):
        return None
    near = at_close(enemies)
    full = m.get('cleave') and 'cleave' not in a.used and ROUND[0] >= 2 and len(near) >= 2
    if full:
        a.used.add('cleave')
    else:
        if not m.get('scatter') or len(near) < 3:
            return None
    w, any_hit = a.F, False
    for e in near:
        if e.mob is None and w < e.guard:
            continue
        r = roll(scale + sim.attack_bonus(a))
        if r < e.Def:
            continue
        any_hit = True
        d = max(1, w + a.Edge + (a.T if r >= 20 else 0) - getattr(e, 'Armor', 0))
        take(e, d if full else (d + 1) // 2)
        e.press = 0
        if not e.alive():
            a.drops += 1
            a.F_next = getattr(a, 'F_next', 0) + m.get('drop_flame', 0)
    return any_hit


def fight_b(pcs, foes, cfg, maxr=15):
    doom = sum(getattr(p, 'm', {}).get('doom', 0) for p in pcs)
    for r in range(1, maxr + 1):
        ROUND[0] = r
        if doom:  # the GM spends 1 Doom a round: 2 Flame to the biggest foe standing
            big = max((f for f in foes if f.alive()), key=lambda f: (f.mob is None, f.turns, f.HP))
            big.F = min(10, big.F + 2)
            doom -= 1
        for i, p in enumerate(pcs):
            # PCs and foes alternate; a foe has acted before the second PC goes.
            if p.alive():
                turn(p, pcs, foes, cfg, foes_acted=i > 0)
                orbit(p, foes)
                hunger(p, pcs)
            if i < len(foes) and foes[i].alive():
                for _ in range(foes[i].turns):
                    turn(foes[i], foes, pcs, cfg, True)
        for f in foes[len(pcs):]:
            for _ in range(f.turns):
                if f.alive():
                    turn(f, foes, pcs, cfg, True)
        if not any(f.alive() for f in foes):
            return r, True
        if not any(p.alive() for p in pcs):
            return r, False
    return maxr, None


def run(T, enc, build, N, mixed=False):
    """mixed: one character with the build and three bare ones (support builds)."""
    W = 0
    R = []
    for _ in range(N):
        pcs = [pc(p, T, TUNED, BUILDS[build](T) if (i == 0 or not mixed) else {}) for i, p in enumerate(PATHS)]
        if mixed and BUILDS[build](T).get('party_flame0'):
            for p in pcs[1:]:
                p.F += 1  # Dance at the Crossroads reaches allies at Close
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in enc]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        r, w = fight_b(pcs, foes, TUNED)
        W += w is True
        R.append(r)
    return W / N, st.mean(R)


MIGHT_HP = 1  # Max HP per point of Might shift (was 2 until the attribute rerun)


def spread_pc(path, T, spread):
    """A bare character with a Body spread (Might, Grace, Wits)."""
    mi, gr, wi = (x - 2 for x in spread)
    c = pc(path, T, TUNED, {})
    c.HP = c.maxHP = c.maxHP + MIGHT_HP * mi
    c.Def += gr
    f = T - 1 + wi
    c.F = f if f >= 0 else -TUNED['fpt'](T)  # Low Wits: no Flame on the first turn
    return c


def run_spread(T, enc, spread, N):
    W = 0
    for _ in range(N):
        pcs = [spread_pc(p, T, spread) for p in PATHS]
        foes = [foe(*e[:1], T + e[1], TUNED, *e[2:]) for e in enc]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st = {}, 0, True, 0, {}
        W += fight_b(pcs, foes, TUNED)[1] is True
    return W / N


def attributes():
    pick = ['Hard: 2 elites + 2 standard', 'Deadly: Legend + 1 standard']
    print('Body spread   ' + '  '.join(f'T{T} {e.split(":")[0]}' for T in (1, 3) for e in pick))
    for s in [(2, 2, 2), (3, 1, 2), (3, 2, 1), (2, 3, 1), (2, 1, 3), (1, 2, 3), (1, 3, 2),
              (3, 2, 2), (2, 3, 2), (2, 2, 3), (1, 2, 2), (2, 1, 2), (2, 2, 1)]:
        print(f'{str(s):13s} ' + '  '.join(f'{run_spread(T, ENCOUNTERS[e], s, 2000):7.0%}' for T in (1, 3) for e in pick))


# Fights with many foes, where styles that cut everything at once should lead.
CROWDS = {
    'Crowd: 4 mobs of 6 + 2 standard': [('mob', 0, '', 6)] * 4 + [('std', 0)] * 2,
    'Crowd: 7 standard': [('std', 0)] * 7,
    'Crowd: 2 elites + 3 mobs of 6': [('elite', 0)] * 2 + [('mob', 0, '', 6)] * 3,
}


def crowds(N=1500):
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(CROWDS))
        for b in BUILDS:
            cells = [run(T, e, b, N) for e in CROWDS.values()]
            print(f'{b:28s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))


if __name__ == '__main__':
    import sys
    if sys.argv[1:] == ['crowds']:
        crowds()
        sys.exit()
    if sys.argv[1:] == ['attributes']:
        attributes()
        sys.exit()
    if sys.argv[1:] == ['combos']:
        combos()
        sys.exit()
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(pick))
        for b in BUILDS:
            cells = [run(T, ENCOUNTERS[e], b, 1500) for e in pick]
            print(f'{b:28s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
        print('  one of the build + three bare characters:')
        for b in BUILDS:
            cells = [run(T, ENCOUNTERS[e], b, 1500, mixed=True) for e in pick]
            print(f'  {b:26s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
