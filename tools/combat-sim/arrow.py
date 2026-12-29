"""Shivering Arrow, before and after its tidy-up, by branch at every Tier, in parties and alone.

Run: python3 arrow.py N 'name[;name]' [t=12345] [party|alone]     name = branch:old|new[&knob=value]
Each branch goes to its keystone before it spends anything elsewhere. Anyone can Declare. alone: one hero with 6 more
HP and 4 more Flame against the fights in ki_rata.py, and every foe comes for the archer.
There are no bands here. A foe has to move to reach someone MOVES of the time, and an arrow that stops the move costs
it an action. Not played: Say It Aloud's new text, Blown Aside, Walk the Road, Nowhere to Hide, cover, darkness, the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
from ki_rata import SOLO

MOVES = 0.35      # how often a melee foe has to move before it can attack (Pin, Here It Comes)
MEDITATED = 0.25  # how often you had a scene to meditate on this foe beforehand
STAT = dict(shots=0, holds=0, quick=0, here=0, day=0)


def declares(a, t, scale, hit):
    p = min(0.95, max(0.05, (21 - t.Def + hit + 3.5 * scale) / 20))
    return p * a.T > (1 - p) * max(0, a.F - 2)


def shoot(a, t, enemies, allies, n, judged, exposed=False):
    """A Bow Strike at Hold n with all the Flame."""
    j = a.m['judge']
    legend, sure = n >= 4 and judged, n >= 4 and judged
    guilty = getattr(t, 'guilty', False)
    named = judged and j['named'] and 'named' not in a.used and t.mob is None
    if named:
        a.used.add('named')
        sure = True
    STAT['shots'] += 1
    STAT['holds'] += n
    if not legend and not j.get('calm_shot') and not (j['fast'] and a.quicked) and b.clash(a, t, a.m):
        a.F = 0
        return
    net = max(-3, min(3, a.T - t.T))
    boons = 0
    if judged and j['med'] and (t.meditated or j['med'] == 'just' or j['med'] == 'guilty' and guilty):
        boons += 1
    if n and j['brew'] and 'brew' not in a.used:
        a.used.add('brew')
        boons += 1
    boons += getattr(a, 'lucky', 0) or 0
    a.lucky = 0
    hit = a.strike_hit + (min(j['aim'], n - 1) if n > 1 else 0)
    says = sure or declares(a, t, net + boons, hit)
    r = b.roll(net + boons + b.sim.attack_bonus(a)) + hit
    if r < t.Def and not sure:
        a.F = 0 if says else max(0, a.F - 1)
        return
    crit = r >= 20 or legend
    d = b.sim.flame(a.F) + a.Edge + b.ARROW['edge'][n] + (a.T if crit else 0) + (a.T if says else 0)
    d += (j['seek'] + (j['bane'] if guilty else 0)) if judged else j['bane'] if guilty else 0
    d += a.extra + j['deep'] * max(0, n - 1)
    a.extra = 0
    a.F = 0
    pen = n >= j['stone']
    b.take(t, max(1, d - (0 if pen else getattr(t, 'Armor', 0))))
    t.press = 0
    if j['line'] and n >= 3:
        near = [e for e in b.at_close(enemies) if e is not t]
        if near:
            b.take(near[0], max(1, (d + 1) // 2 - (0 if pen else getattr(near[0], 'Armor', 0))))
    if not t.alive():
        a.drops += 1
        if j['horizon'] and legend and 'horizon' not in a.used:
            a.used.add('horizon')
            a.hold = 2
        if judged and j['joy'] and 'joy' not in a.used:
            a.used.add('joy')
            for p in allies:
                p.lucky = 1


def let_go(a, t, enemies, allies):
    n, judged = a.hold, t in a.marks
    a.hold = 0
    shoot(a, t, enemies, allies, n if judged else min(n, 1), judged)


def archer_turn(a, allies, enemies, cfg):
    j = a.m['judge']
    if 'go' not in j:
        return THEIRS(a, allies, enemies, cfg)  # a teammate who plays the style the way builds.py does
    up = [e for e in enemies if e.alive() and e.mob is None]
    a.quicked = False
    if not up:
        a.hold = min(a.hold, 1)
        return PLAIN(a, allies, enemies, cfg, True)
    if not hasattr(a, 'marks'):
        a.marks, a.extra = [], 0
        for e in enemies:
            e.meditated = random.random() < MEDITATED
    a.marks = [e for e in a.marks if e.alive()]
    for e in sorted(up, key=lambda e: (e.turns, e.HP), reverse=True):
        if e not in a.marks and len(a.marks) < 1 + bool(j['twice']) and (not a.hold or not a.marks or j['twice']):
            a.marks.append(e)
            if a.hold > 1 and len(a.marks) == 1:
                a.hold = 1  # you changed who it's for
            if j['aloud'] and 'aloud' not in a.used:
                a.used.add('aloud')
                e.F = max(0, e.F - 2)
    a.judged = a.marks[0]
    if b.has(a, 'Stunned') or b.has(a, 'Prone'):
        a.hold = 0
    a.F = min(10, a.F + cfg['fpt'](a.T))
    acts = 0 if b.has(a, 'Stunned') else 1 if b.has(a, 'Dazed') else 2
    if b.has(a, 'Poisoned'):
        a.HP -= a.st['Poisoned']
        acts -= a.st.get('purge', 1)
        a.st.pop('Poisoned'); a.st.pop('purge', None)
    if getattr(a, 'bleeding', False) and acts > 0:
        a.HP -= acts
    if acts <= 0 or not a.alive():
        b.tick(a)
        return
    cands = a.marks if j['twice'] else a.marks[:1]
    room = lambda e, n: a.F + a.Edge + b.ARROW['edge'][n] + a.T - (0 if n >= j['stone'] else getattr(e, 'Armor', 0)) - e.HP - getattr(e, 'vig', 0)
    if j['quick']:
        # Road Warden: Quick Shot, then a Strike at whoever is easiest to finish; Breaking Day at the biggest
        acts -= 1
        a.F, a.quicked = min(10, a.F + 2), True
        STAT['quick'] += 1
        n = j['quick_n']
        t = min(up, key=lambda e: (max(1, e.guard - 1) > a.F, room(e, n) < 0, -room(e, n) if room(e, n) < 0 else room(e, n)))
        big = max(up, key=lambda e: (e.turns, e.HP))
        t.press = min(getattr(t, 'press', 0) + 1, 2)
        if acts <= 0:
            b.tick(a)
            return
        day = j['day'] > sum(u == 'day' or u == 'day2' for u in a.used)
        angry = [e for e in up if getattr(e, 'hit_us', 0) >= b.ROUND[0] - 1 and (j['mine'] or getattr(e, 'hit_ally', 0) >= b.ROUND[0] - 1)]
        if day and angry and a.F >= min(8, 4 + a.T):
            t = max(angry, key=lambda e: (e.turns, e.HP))
            if a.F >= t.guard:
                a.used.add('day2' if 'day' in a.used else 'day')
                STAT['day'] += 1
                j['calm_shot'] = True
                a.extra = 2 * bool(j['guard'])
                shoot(a, t, enemies, allies, 3, t in a.marks)
                j['calm_shot'] = False
                b.tick(a)
                return
        if j['blind'] and not b.has(t, 'Blinded') and t.turns > 1 and (j['blind'] == 'any' or 'blind' not in a.used) and 2 <= a.F < t.guard:
            a.used.add('blind')
            a.F -= 2
            if b.roll(max(-3, min(3, a.T - t.T))) + a.strike_hit >= t.Def:
                t.st['Blinded'] = 1
        elif a.F >= t.guard and (a.F >= j['qmin'] or room(t, n) >= 0):
            if j['guard'] and getattr(t, 'hit_us', 0) >= b.ROUND[0] - 1 and (j['mine'] or getattr(t, 'hit_ally', 0) >= b.ROUND[0] - 1):
                a.extra = 2
            a.extra += j['thorn']
            shoot(a, t, enemies, allies, n, t in a.marks)
        else:
            a.F = min(10, a.F + 1)
        b.tick(a)
        return
    a.hold = min(j['top'], a.hold + 1)
    a.F = min(10, a.F + b.ARROW['flame'])
    acts -= 1
    n = a.hold
    pool = [e for e in cands if a.F >= (0 if b.has(e, 'Exposed') else e.guard)]
    kill = [e for e in pool if room(e, n) >= 0]
    if acts > 0:
        if n == 1 and not kill:  # a lone arrow can finish someone who wasn't judged
            kill = [e for e in up if a.F >= e.guard and room(e, 1) >= 0]
        if kill:
            let_go(a, max(kill, key=lambda e: (e.turns, e.HP)), enemies, allies)
        elif pool and (n >= j['go'] and a.F >= j['full'] or n >= j['top'] and a.F >= j['full'] or a.F >= 10 and n >= min(j['go'], 3)):
            let_go(a, pool[0], enemies, allies)
        else:
            a.F = min(10, a.F + 1)
    if a.hold >= 3 and j['hear'] == 'flame':
        for e in a.marks:
            e.F = max(0, e.F - 1)
    b.tick(a)


def turn(a, allies, enemies, cfg, foes_acted):
    """A foe's turn, with an archer watching it."""
    if a.side == 'pc':
        return PLAIN(a, allies, enemies, cfg, foes_acted)
    arch = next((p for p in enemies if p.alive() and hasattr(p, 'marks')), None)
    if arch is None:
        return PLAIN(a, allies, enemies, cfg, foes_acted)
    j = arch.m['judge']
    walks = not b.shoots(a) and random.random() < MOVES
    near = walks and a in arch.marks
    owes = 0
    if j['here'] and near and arch.hold >= 2 and 'here' not in arch.used and getattr(arch, 'intr_round', 0) != b.ROUND[0] and arch.F >= max(a.guard, 6):
        arch.used.add('here')
        arch.intr_round = b.ROUND[0]
        STAT['here'] += 1
        let_go(arch, a, allies, enemies)
        if not a.alive():
            return
    if j['pin'] and walks and a.mob is None and getattr(arch, 'intr_round', 0) != b.ROUND[0] and (arch.hold == 0 or j['pin_hold']):
        arch.intr_round = b.ROUND[0]
        owes = 2 if j['pin'] == 'immobile' and random.random() < 0.5 else 1  # Immobile: no other way to reach anyone, half the time
    if j['kite'] and getattr(arch, 'quicked', False) and not b.shoots(a) and random.random() < j['kite']:
        owes = max(owes, 1)
    hp, mine = {id(p): p.HP + getattr(p, 'vig', 0) for p in enemies}, arch.HP
    a.owes = owes
    PLAIN(a, allies, enemies, cfg, foes_acted)
    a.owes = 0
    for p in enemies:
        if p.HP + getattr(p, 'vig', 0) < hp[id(p)]:
            a.hit_us = b.ROUND[0]
            if p is not arch:
                a.hit_ally = b.ROUND[0]
    if a.alive() and a in arch.marks and arch.hold >= 3 and j['hear'] == 'exposed' and arch.HP == mine and random.random() < 0.5:
        a.st['Exposed'] = 1


PLAIN, THEIRS, b.turn, b.archer_turn = b.turn, b.archer_turn, turn, archer_turn

BASE = dict(top=2, tough=2, keep=False, aim=0, stone=9, line=False, aloud=False, named=False, start=0, horizon=False, hear=None, bane=0, seek=0,
            joy=0, med=None, brew=False, twice=False, here=False, quick=False, quick_n=0, thorn=0, guard=False, mine=False, pin=None, pin_hold=False,
            blind=None, day=0, wait=0, go=3, full=7, qmin=5, kite=0, deep=0, fast=False)


def tree(T, *nodes):
    j = dict(BASE, top=min(4, T + 1), stone=4)
    for tier, gives in nodes:
        if T >= tier:
            j.update(gives)
    return dict(judge=j, **{'def': j.pop('def', 0)})


def draw(T, new):
    return tree(T, (1, dict(tough=3, brew=True, deep=(T + 1) // 2 if new else 0)), (2, dict(stone=2, aim=2)), (3, dict(line=True, keep=True)), (4, dict(start=1)),
                (5, dict(horizon=True, med='just' if new else 'yes', named=True, bane=T, seek=2)))


def right(T, new):
    return tree(T, (1, dict(med='just' if new else 'yes', aloud=not new)), (2, dict(named=True, twice=True)), (2, dict(here=new)),
                (3, dict(bane=T, hear='exposed' if new else 'flame')), (4, dict(seek=2, joy=1)), (5, dict(tough=3, stone=2, aim=2, line=True, start=1)))


def road(T, new):
    late = (5, dict(med='just' if new else 'yes', named=True, bane=T, seek=2))
    if new:
        return tree(T, (1, dict(quick=True, quick_n=1)), (2, dict(quick_n=2, guard=True, mine=True, pin='stop')), (3, dict(blind='once')), (4, dict(day=1, fast=True)), (5, dict(day=2)), late)
    return tree(T, (1, dict(quick=True)), (2, dict(thorn=1, guard=True, pin='immobile')), (3, dict(blind='any')), (4, {'day': 1, 'def': 1}), (5, dict(day=2)), late)


WAYS = dict(draw=draw, right=right, road=road)


def make(name):
    base, *mods = name.split('&')
    way, era = base.split(':')

    def build(T):
        m = WAYS[way](T, era == 'new')
        for x in mods:
            k, v = x.split('=', 1)
            if '@' in k:
                k, lo = k.split('@')
                if str(T) not in lo:
                    continue
            (m if k == 'def' else m['judge'])[k] = eval(v, dict(T=T))
        return m
    return build


def cell(job):
    T, enc, build, N, how = job
    b.DECLARE[0] = True
    if how == 'party':
        return b.mixed_cell((T, enc, build, N, False))
    random.seed(str((T, enc)))
    b.CLASH[0] = True
    won = 0
    for i in range(N):
        path = list(b.PATHS)[i % 4]
        p = b.pc(path, T, b.dressed(path, b.HOME.get(build)), b.BUILDS[build](T))
        p.HP, p.maxHP, p.F, p.team = p.HP + 6, p.maxHP + 6, min(10, p.F + 4), [p]
        foes = [b.foe(e[0], T, b.TUNED, *e[2:]) for e in SOLO[enc][i // 4 % 3]]
        for f in foes:
            f.m, f.drops, f.first_done, f.halves, f.st, f.turns = {}, 0, True, 0, {}, min(f.turns, 1)
        won += b.fight_b([p], foes, b.TUNED)[1] is True
    return won / N


args = [a for a in sys.argv[1:] if a[:2] != 't=' and a not in ('party', 'alone')]
N = int(args[0]) if args else 1500
NAMES = args[1].split(';') if len(args) > 1 else [f'{w}:{e}' for w in WAYS for e in ('old', 'new')]
for n in NAMES:
    if ':' in n:
        b.BUILDS[n], b.HOME[n] = make(n), 'Shivering Arrow'
if __name__ == '__main__':
    tiers = [int(t) for t in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    how = 'alone' if 'alone' in sys.argv else 'party'
    encs = list(SOLO if how == 'alone' else b.MIXED)
    jobs = [(T, e, n, N, how) for T in tiers for n in ['Bare engine'] + NAMES for e in encs]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    rate = lambda T, n: 100 * st.mean(won[T, e, n, N, how] for e in encs)
    print(f"{how + ', ' + '/'.join(encs):50s}" + ''.join(f'{"T" + str(T):>13s}' for T in tiers))
    for n in ['Bare engine'] + NAMES:
        print(f'{n:50s}' + ''.join(f"{rate(T, n):6.0f} ({rate(T, n) - rate(T, 'Bare engine'):+4.0f})" for T in tiers), flush=True)
