"""Tree builds in the mock fights (docs/rules/playtest.md, "Tree builds").

The bare engine in sim.py leaves abilities out. This adds the flat, always-on
part of real tree nodes (Edge, Armor, Defense, HP, starting Flame, damage
riders, Flame riders) to a whole party built the same way, and compares each
build's odds with the bare party. A build far above the others points at
nodes that stack too well.

Run: python3 tools/combat-sim/builds.py             (tree builds)
     python3 tools/combat-sim/builds.py attributes  (Body spreads)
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
#   Press hit), halve (halve one hit a fight), vigor_drink (heal half damage)
BUILDS = {
    'Bare engine': lambda T: {},
    # III: First Cut, Clean Line, Edge of Intent, Through the Guard, Half-Step,
    #      Divide the Many, Ahead of the Blade.
    # V adds Ten Thousand Lines (keystone), Afterimage, Between Moments,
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
    'Pattram Sword Hand': lambda T: dict(
        edge=1, pen=1, flame0=1 + (T >= 5), first=2, both_hit=1 + (T >= 5), drop_flame=2,
        hp_t=1, bloodied_dmg=2 if T >= 5 else 0, r4curse=T < 5),
    # III: Single Point, One-Point Blow, First Touch, Two-Point Blow,
    #      Breathing Method, Empty the Lungs, Eight Points.
    # V adds Pin-Prick, Four Points, Ten-Point Blow (keystone), Second
    #      Breath, Stolen Moment, Hidden Channel.
    'Ki Rata': lambda T: dict(dmg_press=1, pen=9, first_touch=1, eight=T, drain=1, flame0=1, selfdmg8=T < 5),
    # III: Drinking Edge, Taste, Scent of Blood, Frenzy, Drink the Fire,
    #      Choke on It (not modelled), Feed Now (not modelled).
    # V adds Soul Draw, Red Haze, Never Sated, Long Draught, Deep Cut, Red Mouth.
    'Murderous Blade': lambda T: dict(vigor_drink=1, frenzy=1, drop_flame=3, bloodied_hit=1),
    # III: Resplendent Soul, Primal Movement, Older Than Gods, Twin Soul Form,
    #      Old Shell, Made Against Giants, Shell of Ages.
    # V adds Soul Leads, Ten Thousand Places (keystone), Remembered Lives,
    #      Unbreakable Order (keystone, +1 Armor), Wall Against Black Flame.
    'Krayu Mat': lambda T: dict(hp_t=1, armor=1 if T >= 5 else 0, edge_legend=1, noscale=True),
    # III: Studded Skull, Impervious, Take It on the Brow, Hardening Breath,
    #      Skull Like a Stone, Thick Skull, Uncomfortable in Cold.
    # V adds No Blade Cuts It (keystone, +1 Armor) and the Third Stud branch.
    'Head of John': lambda T: dict(armor=1 + (T >= 5), armor_bloodied=1, halve=1),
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
    # III: Road Stance, Heal on the Road, Planted Feet, Bad Roads Make Hard
    #      Feet, Useful News, Dance at the Crossroads, Know the Style.
    # V adds Walk It Off (keystone), Warned in Time (keystone, +1 Guard).
    'Pilgrim Fist': lambda T: {'def': 1, 'armor': 1, 'armor_bloodied': 1, 'party_flame0': 1, 'know_style': 1},
    # III: Clan Initiate, Coated Edge, Slow Rot, Two Venoms, Lizard Skin,
    #      Lizard Patience, Paralysing Dose.  V adds Black Lotus (keystone:
    #      poison deals Tier), Screaming Dose, Mark the Quarry, Silver Blades.
    'Shadow Arts': lambda T: dict(ambush=True, ambush_pen=9, poison=T if T >= 5 else 1, two_venoms=True,
                                  gambit=(2, 'Stunned', 1) if T >= 3 else None, gambit_need='Poisoned'),
}


def pc(path, T, cfg, mods):
    c = sim.pc(path, T, cfg)
    m = dict(mods)
    c.m = m
    c.Edge += m.get('edge', 0)
    c.Armor = min(3, c.Armor + m.get('armor', 0))
    c.Def += m.get('def', 0) + m.get('know_style', 0)
    c.HP = c.maxHP = c.maxHP + m.get('hp_t', 0) * T
    c.F += m.get('flame0', 0) + m.get('party_flame0', 0)
    c.first_done = False
    c.halves = m.get('halve', 0)
    c.drops = 0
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
    v = getattr(t, 'vig', 0)
    if v:
        soak = min(v, d); t.vig = v - soak; d -= soak
    t.HP -= d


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
    if a.side == 'pc':
        t = min(tgts, key=lambda e: (e.mob is None, e.guard if e.mob is None else 0))
    else:
        t = random.choice(tgts)
    scale = max(-3, min(3, a.T - t.T))
    if m.get('noscale') and scale < 0:
        scale = 0
    if m.get('r4curse') and ROUND[0] >= 4 and not a.drops:
        scale -= 1  # Sword Hand: a curse from round 4 until you drop a foe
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
        g = m.get('gambit')
        if (not struck and g and t.mob is None and not has(t, g[1]) and a.F >= g[0] and a.F < t.guard and not exposed
                and (not m.get('gambit_need') or has(t, m['gambit_need']))):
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
        if not struck and (a.F >= t.guard or (exposed and a.F >= 1)) and (pressed or exposed or a.F >= t.guard + cfg['press_first_margin'] or t.mob is not None):
            if exposed:
                scale = max(scale, 0)
                t.st.pop('Exposed', None)
            bl = t.mob is None and t.HP <= t.maxHP // 2
            r = roll(scale + sim.attack_bonus(a)) + getattr(a, 'strike_hit', 0) + (m.get('bloodied_hit', 0) if bl else 0)
            tm = getattr(t, 'm', None) or {}
            if r >= t.Def and tm.get('stagger') and getattr(t, 'intr_round', 0) != ROUND[0]:
                t.intr_round = ROUND[0]  # Stagger Aside: one interrupt a round
                if random.randint(1, 6) >= tm['stagger']:
                    r = -1
                    t.F = min(10, t.F + tm.get('stagger_flame', 0))
            if r >= t.Def:
                d = a.F + a.Edge + sim.dmg_bonus(a) + (a.T if r >= 20 else 0)
                d += m.get('dmg', 0) + m.get('dmg_press', 0) * press_hits + m.get('allin', 0)
                d += min(a.T, a.drops) if m.get('frenzy') else 0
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
                if m.get('selfdmg8') and a.F >= 8:
                    a.HP -= 2  # Single Point: Striking with 8+ Flame hurts you
                if m.get('edge_legend') and t.mob is None and t.T >= a.T and t.turns > 2:
                    d += m['edge_legend']
                if has(t, 'Vulnerable'):
                    d += 2
                if has(a, 'Weakened'):
                    d //= 2
                pen = m.get('pen', 0) + (m.get('ambush_pen', 0) if m.get('ambush') and not a.first_done else 0)
                d -= max(0, armor_t - pen)
                d = max(1, d)
                before = t.alive()
                take(t, d)
                if m.get('vigor_drink'):
                    a.HP = min(a.maxHP, a.HP + d // 4)  # vigor is capped at a quarter of HP
                if m.get('poison') and t.alive() and t.mob is None:
                    t.st['Poisoned'] = m['poison']
                    t.st['purge'] = 2 if m.get('two_venoms') else 1
                if m.get('hit_flame'):
                    a.F_next = m['hit_flame']
                if before and not t.alive():
                    a.drops += 1
                    a.F_next = m.get('drop_flame', 0)
                t.press = 0
                a.F = 0 + getattr(a, 'F_next', 0)
                a.F_next = 0
            else:
                a.F = 0 if m.get('allin') else max(0, a.F - 1)
            struck = True
            a.first_done = True
        elif not pressed:
            # The Circle: a boon on your first attack each round (the Press) against a foe who attacked you.
            r = roll(scale + sim.attack_bonus(a) + (1 if m.get('circle') else 0)) + getattr(a, 'press_hit', 0)
            if r >= t.Def:
                a.F += 2 + m.get('press_flame', 0)
                press_hits += 1
                if r >= 15:
                    a.F += 1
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
                a.F += 1
            a.F = min(10, a.F)
            pressed = True
        else:
            break
        acts -= 1
    if hasattr(a, 'st'):
        tick(a)


def fight_b(pcs, foes, cfg, maxr=15):
    for r in range(1, maxr + 1):
        ROUND[0] = r
        for i, p in enumerate(pcs):
            # PCs and foes alternate; a foe has acted before the second PC goes.
            if p.alive():
                turn(p, pcs, foes, cfg, foes_acted=i > 0)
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


if __name__ == '__main__':
    import sys
    if sys.argv[1:] == ['attributes']:
        attributes()
        sys.exit()
    pick = ['Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard']
    for T in (3, 5):
        print(f'== Tier {T}  (win % / rounds)   ' + ' | '.join(pick))
        for b in BUILDS:
            cells = [run(T, ENCOUNTERS[e], b, 1500) for e in pick]
            print(f'{b:28s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
        print('  one of the build + three bare characters:')
        for b in ('Bare engine', 'Medicine Palm', 'Pilgrim Fist', 'Pankrash', 'Shadow Arts'):
            cells = [run(T, ENCOUNTERS[e], b, 1500, mixed=True) for e in pick]
            print(f'  {b:26s} ' + '  '.join(f'{w:4.0%} {r:3.1f}r' for w, r in cells))
