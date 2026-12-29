"""Medicine Palm, before and after the tidy-up of 29 December 2026.

One doctor with three fighters of other styles (as in head_of_john.py), or nobody at all. The doctor heals or
uses points when that's worth more, and otherwise fights like anyone else (builds.turn), so a doctor who
knows nothing plays exactly like "Bare engine".

Run: python3 medicine_palm.py [N] [tiers] [alone] [only=text] [knob=value ...]
Knobs after `way:` names change one way, such as heal:realign=3
Not played: distance, statuses on heroes and what clears them, Sealed and Immobile (they only count for
Three Points), nodes shared with other trees, Know Where It Hurts, Douse the Fire, the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import head_of_john as h
from builds import has, roll, sim, take

ST = b.STYLE_ST


def missing(p):
    return p.maxHP - p.HP - getattr(p, 'vig', 0)


def doctor(a, allies, enemies, cfg):
    k = a.m['doctor']
    foes = [e for e in enemies if e.alive()]
    if not foes:
        return
    old, a.holds = getattr(a, 'holds', []), []
    half = k.get('fallen')

    def end():
        for t, s in old:  # Long Ache: until the end of your next turn
            if (t, s) not in a.holds and t.st.get(s, 0) > 50 and t.by.get(s) is a:
                del t.st[s]

    def fight(owes=0, pressed=False):
        a.owes, a.pressed_ally = owes, pressed
        n = a.drops
        b.turn(a, allies, enemies, cfg, True)
        a.owes = 0
        if a.drops > n and not half:
            a.mercy = True
        end()

    if has(a, 'Stunned') or has(a, 'Dazed') or has(a, 'Poisoned'):
        return fight()
    F = min(10, a.F + cfg['fpt'](a.T))  # what there is to spend this turn

    def give(p, n, hp=False):
        n = max(1, n // 2) if half else n
        if getattr(a, 'mercy', False) and (p is not a or k.get('self')):
            a.mercy = False
            n += a.T
        if hp:
            p.HP = min(p.maxHP, p.HP + n)
        else:
            p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + n)
        b.STAT['healed'] += n

    def wants(p, n, vig=True):  # would this much not be wasted, and is it hurt enough to matter
        room = p.maxHP // 4 - getattr(p, 'vig', 0) if vig else p.maxHP - p.HP
        return p.alive() and p.HP + getattr(p, 'vig', 0) <= p.maxHP * 3 // 4 and room >= min(n, 2)

    def put(t, s, turns=1):
        if k.get('ache'):
            turns = max(turns, 90)
            if turns == 90:
                a.holds.append((t, s))
        t.st[s] = max(t.st.get(s, 0), turns)
        t.by = getattr(t, 'by', {})
        t.by[s] = a
        if s == 'Pacified':
            t.st['Blinded'] = max(t.st.get('Blinded', 0), 1)  # a curse on its Strikes
        b.STAT[s] += 1

    def mine(t):
        return [s for s in ST if has(t, s) and getattr(t, 'by', {}).get(s) is a]

    def asleep(t):
        if t.name == 'legend' or t.T > a.T:
            if not getattr(t, 'slept', False):
                t.slept = True
                t.st['Stunned'] = 1
                b.STAT['legend stunned'] += 1
            return
        b.STAT['asleep'] += 1
        t.HP = 0
        a.drops += 1
        a.mercy = not half
        if k.get('catch'):
            hurt = [p for p in allies if p.alive() and (p is not a or k.get('self'))]
            if hurt:
                p = min(hurt, key=lambda q: (q.HP + getattr(q, 'vig', 0)) / q.maxHP)
                p.vig = min(p.maxHP // 4, getattr(p, 'vig', 0) + a.T)

    def grown(n):
        if k.get('grow'):
            more = getattr(a, 'fell', 0)
            a.fell = min(k.get('cap', 1) * a.T, more + k['grow'])
            a.Edge += a.fell - more

    def points(t):
        if k.get('points') and t.mob is None and t.alive() and len(mine(t)) >= 3:
            asleep(t)

    mates = sorted((p for p in allies if p is not a and p.alive()), key=lambda p: (p.HP + getattr(p, 'vig', 0)) / p.maxHP)
    everyone = sorted(mates + [a], key=lambda p: (p.HP + getattr(p, 'vig', 0)) / p.maxHP)
    spend = 0  # actions gone on healing

    # an action on a bigger heal, when it's worth more than a Press or a Strike
    r = k.get('realign')
    if r:
        n, cost = r * a.T, k.get('realign_cost', 0)
        ok = [p for p in (everyone if k.get('self') and k.get('phys') else mates) if p.HP <= p.maxHP * k.get('low', .5) and ('re', id(p)) not in a.used]
        if ok and F >= cost and (not half or a.T > 2) and not (mates == [] and foes[0].HP < 6):
            p = min(ok, key=lambda p: p.HP / p.maxHP)
            give(p, n // (2 if p is a and k.get('phys') == 'half' else 1), True)
            if k.get('realign_once'):
                a.used.add(('re', id(p)))
            a.F -= cost
            F -= cost
            spend += 1
            b.STAT['realign'] += 1
    g = k.get('triage')
    if g and not spend and F >= k.get('triage_cost', 0):
        n = a.T
        who = [p for p in (everyone if k.get('triage_me') else mates) if wants(p, n)][:k.get('triage_n', 9)]
        if len(who) >= 3:
            for p in who:
                give(p, n)
            a.F -= k.get('triage_cost', 0)
            F -= k.get('triage_cost', 0)
            spend += 1
            b.STAT['triage'] += 1

    # a patient: the foe you're working to put to sleep
    big = [e for e in foes if e.mob is None]
    t = None
    if big and k.get('points'):
        others = lambda e: any(d is not a and has(e, s) for s, d in getattr(e, 'by', {}).items())
        t = min(big, key=lambda e: (others(e), -len(mine(e)), e.name == 'legend', -e.HP))
        if t.name == 'legend' and getattr(t, 'slept', False):
            t = None
    elif big and k.get('forbid'):
        t = min(big, key=lambda e: (-(('bled', id(a)) in getattr(e, 'marks', ())), e.guard))
    elif big and k.get('numb'):
        t = max(big, key=lambda e: (e.turns, e.HP))

    # Healing Press
    own = a.T + 1 if k.get('own') == 'full' else a.T if k.get('own') == 'tier' else (a.T + 2) // 2 if k.get('own') == 'half' else 0
    if k.get('own') == 'once':
        own = a.T + 1 if 'own' not in a.used else 0
    amt = lambda p: own if p is a else a.T + 1
    ill = [p for p in everyone if amt(p) and wants(p, amt(p))]
    busy = t is not None and k.get('points') and mine(t)
    if busy and not k.get('hands'):
        ill = [p for p in ill if p.HP <= p.maxHP // 2]
    ready = k.get('flame') or F >= min(e.guard for e in foes)  # it can Strike without a Press
    if ill and ill[0] is a and not k.get('hands') and not (ready or a.HP <= a.maxHP // 3):
        ill = ill[1:]
    healed = False
    if ill and (not spend or k.get('hands')) and (not k.get('forbid') or k.get('hands') or ill[0].HP <= ill[0].maxHP * .4):
        p = ill[0]
        give(p, amt(p))
        if p is a:
            a.used.add('own')
        if k.get('two') and len(ill) > 1:
            give(ill[1], (a.T + 1) // 2)
        if k.get('plus1') and p is not a:
            p.F = min(10, p.F + 1)  # it goes to the patient, as in the app
        healed = True
        b.STAT['press self' if p is a else 'press ally'] += 1
        if not k.get('hands'):
            spend += 1
            a.F = min(10, a.F + k.get('flame', 0))  # a Press like any other: its 2 Flame are yours
            F = min(10, F + k.get('flame', 0))
    if spend >= 2:
        a.F = F
        return end()

    # points, or a Strike?
    if t is not None:
        bl = t.HP <= t.maxHP // 2
        can_press = not spend
        cheap = 1 if k.get('cheap') and can_press else 0
        lock = can_press and k.get('lock') and k.get('points') and t.name != 'legend' and F >= 2
        f1 = min(10, F + (0 if lock else 2) * can_press)
        guard = max(0, t.guard - can_press)
        left = t.HP + getattr(t, 'vig', 0)
        blow = f1 * 7 / 6 + a.Edge + k.get('fell', 0) - max(0, getattr(t, 'Armor', 0) - a.m.get('pen', 0)) if f1 >= guard else 0
        have = set(mine(t))
        pain = 'Dazed' if k.get('pain') and ('pain', id(t)) not in a.used else 'Immobile'
        if lock:
            have.add(pain)
        pick = None
        def worth():  # is a point better than a Strike? Yes if there's no Strike to make, if it finishes the job, or if the foe has a lot left
            if not (k.get('points') and t.name != 'legend'):
                return not blow
            return not blow or len(have) >= 2 and left > blow * k.get('fin', .8) or left > blow * (k.get('begin', 4) if mates else .5)
        if k.get('points') or k.get('numb') or k.get('still'):
            price = lambda n: max(1, n - cheap)
            if k.get('still') and bl and f1 >= price(4) and blow < left * 1.1 and not getattr(t, 'slept', False):
                pick = ('still', price(4))
            elif blow < left and worth():
                for s, c, own_ in (('Weakened', 2, k.get('numb')), ('Sealed', 3, k.get('close')), ('Pacified', 2, k.get('unclench'))):
                    if own_ and not has(t, s) and f1 >= price(c) and (k.get('points') and t.name != 'legend' or s == 'Weakened' and not blow):
                        pick = (s, price(c))
                        break
        if k.get('forbid'):
            free = k.get('free') and 'free' not in a.used
            price = lambda n: 0 if free else max(1, n - cheap - k.get('less', 0))
            bleed = k.get('bm', 1) * a.T + 2 + getattr(a, 'fell', 0)
            if k.get('stop') and id(t) not in a.used and f1 >= price(4) and (bl and t.T <= a.T and t.name != 'legend' or not k.get('patient') and 3 * a.T + 4 > blow * .8 or k.get('patient') == 1 and t.turns > 1 and not blow):
                pick = ('stop', price(4))
            elif k.get('cripple') and f1 >= price(3) and 'crip' not in getattr(t, 'marks', ()) and left > t.maxHP * .4 and t.turns > 1 and not blow:
                pick = ('cripple', price(3))
            elif k.get('blood') == 'press':
                bleed = k.get('bm', 1) * a.T + k.get('bp', 2) + getattr(a, 'fell', 0)
                f0 = F + (2 if free else 0)
                go = can_press and (f0 >= guard or bleed >= left or k.get('eager') and f1 < guard or free)
                if go:
                    if k.get('rage') and 'free' not in a.used:
                        a.Edge += k['rage']
                    a.used.add('free')
                    grown(1)
                    a.F += 2 if free else 0
                    b.STAT['blood press'] += 1
                    t.press += 1
                    take(t, bleed)
                    if k.get('bare') and t.alive():
                        t.st['Vulnerable'] = max(1, t.st.get('Vulnerable', 0))
                    if not t.alive():
                        a.drops += 1
                    if any(e.alive() for e in foes):
                        return fight(spend, True)
                    return end()
            elif k.get('blood') and f1 >= price(2) and (not blow or k.get('rage') and 'free' not in a.used and free or bleed >= left or k.get('slot') and F - price(2) >= t.guard or blow - 1.5 * (f1 - price(2)) * .5 < bleed):
                pick = ('blood', price(2))
        if pick and k.get('forbid') and k.get('slot') and can_press and pick[1] <= F:
            can_press = False
            after_point = True
        else:
            after_point = False
        if pick:
            a.F = F
            scale = max(-3, min(3, a.T - t.T)) + (1 if has(t, 'Stunned') else 0)
            if can_press:
                if lock:
                    put(t, pain)
                    a.used.add(('pain', id(t)))
                else:
                    a.F = min(10, a.F + 2)
                t.press += 1
                points(t)
            if t.alive():
                hit = roll(scale) + k.get('sure', 0) >= t.Def
                a.F -= pick[1]
                if k.get('forbid'):
                    if k.get('rage') and 'free' not in a.used:
                        a.Edge += k['rage']  # No Going Back: once you've used one
                    a.used.add('free')
                b.STAT[pick[0] + (' hit' if hit else ' miss')] += 1
                if not hit:
                    a.F = max(0, a.F - 1)
                else:
                    more = getattr(a, 'fell', 0)
                    if k.get('forbid') and k.get('grow'):
                        a.fell = min(k.get('cap', 1) * a.T, more + k['grow'])
                        a.Edge += a.fell - more  # Strikes as well
                    t.marks = getattr(t, 'marks', set())
                    if pick[0] == 'stop':
                        a.used.add(id(t))
                        if bl and t.T <= a.T and t.name != 'legend':
                            t.HP = 0
                        else:
                            take(t, 3 * a.T + more)
                            t.st['Stunned'] = 1
                    elif pick[0] == 'cripple':
                        t.marks.add('crip')
                        if k['cripple'] == 'weak':
                            t.st['Weakened'] = 99
                        else:
                            if b.bladed(t):
                                t.Edge -= k.get('drop', 2)  # its weapon, for good
                            if not b.bladed(t) or k['cripple'] == 'both':
                                t.st['Weakened'] = max(1, t.st.get('Weakened', 0))
                                if t.turns > 1 and k.get('round'):
                                    t.st['Weakened'] = max(t.turns, t.st['Weakened'])
                    elif pick[0] == 'blood':
                        take(t, k.get('bm', 1) * a.T + 2 + more)
                        if k.get('bare'):
                            t.st['Vulnerable'] = 1
                    elif pick[0] == 'still':
                        asleep(t)
                    else:
                        put(t, pick[0])
                        points(t)
                    if not t.alive() and k.get('forbid'):
                        a.drops += 1
            if after_point:
                a.F -= cfg['fpt'](a.T)  # builds.turn adds it again
                return fight(spend, True)
            b.tick(a)
            return end()
    if k.get('mobs') and not spend:
        m = next((e for e in foes if e.mob is not None), None)
        if m:
            m.mob = max(0, m.mob - (a.T + 1) // 2)
    if healed and k.get('hands'):
        return fight(spend)
    fight(max(0, spend - healed), healed)


def ways(T, way, new):
    k, m = {}, {}
    if new:
        k.update(own='tier', self=True, flame=2, last_cost=3)
    if way == 'heal':  # Set the Bone, Doctor's Eye; then the bigger heals; the keystone; then Quiet Hands
        if new:
            k.update(phys='half' if T >= 2 else None, hands=T >= 3, realign=3 if T >= 3 else 0, realign_cost=2, triage=T >= 3, triage_n=9, triage_me=True, last=T >= 4)
        else:
            k.update(own='once' if T >= 2 else None, two=T >= 3, realign=2 if T >= 3 else 0, triage=T >= 3, triage_n=3, last=T >= 4, plus1=T >= 4)
        k.update(numb=T >= 1, lock=T >= 5, points=T >= 5, ache=T >= 5, close=T >= 5)
    elif way == 'quiet':  # Wrong Meridian, Lock the Knee; Close, Long Ache, Pain, Three Points; Unclench, Catch, Diagnosis; Still the Heart
        k.update(numb=True, lock=True, close=T >= 2, ache=T >= 2, pain=T >= 2, points=T >= 2, unclench=T >= 3, catch=T >= 3, cheap=T >= 3,
                 still=T >= 4, **(dict(mobs=T >= 4) if new else dict(sure=int(T >= 4))))
        if T >= 5:
            k.update(last=True, **(dict(hands=True, phys='half') if new else dict(two=True, plus1=True)))
    else:  # the oath renounced: Blood, Cripple; No Going Back; Bare the Nerve, Doctor's Knowledge; Stop the Heart; then the Manual
        k.update(fallen=True, forbid=True, blood='press' if new else True, cripple='drop' if new else 'weak', bare=T >= 3, stop=T >= 4, patient=1)
        if T >= 2:
            k.update(dict(rage=3) if new else dict(free=True))
        m['pen'] = 2 if T >= 3 else 0
        if T >= 4:
            k.update(dict(grow=1) if new else dict(less=1))
        if T >= 5:
            k.update(cheap=True, **(dict(hands=True) if new else {}))
    m['doctor'] = k
    if k.get('last'):
        m['last_press'] = True
    return m


EXTRA = {}
NAMES = []


def build(T, way, new):
    m = ways(T, way, new)
    if new:
        for key, v in EXTRA.items():
            w, _, key = key.rpartition(':')
            if (not w or w == way) and (not isinstance(v, tuple) or T >= v[0]):
                m['doctor'][key] = v[1] if isinstance(v, tuple) else v
        m.update(last_cost=m['doctor'].get('last_cost', 0), last_bare=m['doctor'].get('last_bare', False))
        if not m['doctor'].get('last'):
            m.pop('last_press', None)
    return m


for _w in ('heal', 'quiet', 'forbid'):
    for _n in (False, True):
        NAMES.append(f"{_w}, {'after' if _n else 'before'}")
        b.BUILDS[NAMES[-1]], b.HOME[NAMES[-1]] = (lambda T, w=_w, n=_n: build(T, w, n)), 'Medicine Palm'
b.BUILDS['nothing learned'], b.HOME['nothing learned'] = (lambda T: dict(doctor=dict(none=True))), 'Medicine Palm'
OLD = b.doctor_turn  # the teammates in the older tables
b.doctor_turn = lambda a, *rest: (doctor if isinstance(a.m['doctor'], dict) else OLD)(a, *rest)
RIVALS = ['Sword Law', 'Diamond Soul', 'Head of John']


def go(job):
    b.STAT.clear()
    solo, job = job
    return (h.alone if solo else h.party)(job), dict(b.STAT)


if __name__ == '__main__':
    N, tiers, solo, only, count = 2000, [1, 2, 3, 4, 5], False, '', False
    for x in sys.argv[1:]:
        if x == 'alone': solo = True
        elif x == 'count': count = True
        elif x.startswith('only='): only = x[5:]
        elif '=' in x:
            key, v = x.split('=')
            EXTRA[key] = eval(v)
        elif N and len(x) > 2 and int(x) > 99 and int(x) not in (123, 1234, 12345, 345, 135, 234, 245): N = int(x)
        else: tiers = [int(c) for c in x]
    fights = list(h.ALONE if solo else b.MIXED)
    names = [n for n in ['Bare engine', 'nothing learned'] + NAMES + RIVALS if any(o in n for o in only.split('|'))]
    jobs = [(solo, (T, e, n, N)) for T in tiers for n in names for e in fights]
    with Pool() as pool:
        got = dict(zip(jobs, pool.map(go, jobs, 1)))
    print(f"{('alone ' if solo else 'party ') + '/'.join(fights):40s}" + ''.join(f'{"T" + str(T):>7s}' for T in tiers) + '   ' + ' '.join(f'{k}={v}' for k, v in EXTRA.items()))
    for n in names:
        print(f'{n:40s}' + ''.join(f'{100 * st.mean(got[solo, (T, e, n, N)][0] for e in fights):7.1f}' for T in tiers))
        if count:
            for T in tiers:
                c = {}
                for e in fights:
                    for s, v in got[solo, (T, e, n, N)][1].items(): c[s] = c.get(s, 0) + v
                print('   T', T, {s: round(v / N / len(fights), 2) for s, v in c.items() if s not in ('rounds', 'fights', 'ever')})
