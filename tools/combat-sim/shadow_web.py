"""The Shadow Arts as a web (30 December 2026): every clan with a build it can really buy, one fighter in a party and alone.

A clan's own trick is free. It then robs the nearest clans whose tricks this script can see, buys its own secret at Tier IV
and the centre of the web at Tier V. The fights are pilgrim.py's (party) and diamond_soul.py's (alone).

Run: python3 shadow_web.py [N] [t=345] [only=Wolf,Fox] [plain] [plans]     (N fights a cell; 300 and one Tier: about 20 seconds)
'plain' also plays each clan without its secret, 'plans' prints what each clan buys. shadow_arts.py plays the old four branches.
Secrets are a rough reading of their words (see the wrappers). Not played: the map and moving, stolen traps and voices, Wasp's Eye,
Fox Voice, Borrowed Face, Stone Beetle Skin and the capstone.
"""
import random
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import diamond_soul as ds
import pilgrim as p

XP = {1: 9, 2: 17, 3: 34, 4: 52, 5: 72}  # what goes on this tree by each Tier, with the Form
RING = 'Moth Bat Wasp Panther Toad Viper Scorpion Wolf Fox Centipede Lizard Beetle Spider'.split()
FIRST = {'Lizard': 'Lizard Skin', 'Panther': 'Panther Silence', 'Bat': 'Bat Glide', 'Moth': 'Moth Step', 'Spider': 'Spider Climb', 'Viper': 'Coated Edge', 'Toad': 'Toad Glands', 'Centipede': 'Centipede Grip', 'Wolf': "Wolf's Partner", 'Beetle': "Beetle's Back", 'Scorpion': 'Scorpion Wire', 'Wasp': "Wasp's Brand", 'Fox': 'Fox Whisper'}
SECRET = {'Lizard': 'Shed Skin', 'Panther': 'Nobody Hears It Fall', 'Bat': 'Carried Off', 'Moth': 'Stolen Weight', 'Spider': 'Above the Door', 'Viper': 'You Already Drank It', 'Toad': 'Second Heart', 'Centipede': 'Every Blade at Once', 'Wolf': 'The Other Throat', 'Beetle': 'Turned Blade', 'Scorpion': 'The Whole Room', 'Wasp': 'What Hatches', 'Fox': 'Hold!'}
DEEP = {'Viper': ('Paralysing Dose', 'Black Lotus'), 'Beetle': ('Flicker Away', 'Stone Beetle Skin'), 'Wasp': ('Silver Blades of Ovis', "Wasp's Eye"), 'Fox': ('Borrowed Face', 'Fox Voice')}


def plan(c):
    """Own trick free; then the nearest of the tricks the test can see, walking the ring; the secret at IV, the centre at V."""
    i, have, got, out, spent = RING.index(c), {c}, set(), {}, 3
    lo = hi = 0
    for T in XP:
        left = XP[T] - spent
        def buy(n, x):
            nonlocal left, spent
            if n not in got and left >= x: got.add(n); left -= x; spent += x
        if T >= 4: buy(SECRET[c], 8)
        reserve = 7 if T == 5 else 0
        while left - reserve >= 3 and len(have) < (13 if T == 5 else 9):
            for k in ('Viper', 'Beetle'):  # a middle step or treasure the test can see, once it's in reach
                if k in have and T >= 3 and left - reserve >= 5 and k == 'Viper': buy(DEEP[k][0], 5)
                if k in have and T >= 4 and DEEP[k][0] in got and left - reserve >= 8 and k == 'Viper': buy(DEEP[k][1], 8)
            if left - reserve < 3 or len(have) == 13: break
            want = lambda d: next((n for n in range(1, 13) if RING[(i + d * (n + (hi if d > 0 else lo))) % 13] in ('Viper', 'Wasp', 'Beetle') and RING[(i + d * (n + (hi if d > 0 else lo))) % 13] not in have), 99)
            if want(1) <= want(-1): hi += 1; new = RING[(i + hi) % 13]
            else: lo += 1; new = RING[(i - lo) % 13]
            have.add(new); left -= 3; spent += 3
        if 'Viper' in have and T >= 3 and left - reserve >= 5: buy(DEEP['Viper'][0], 5)
        if 'Paralysing Dose' in got and T >= 4 and left - reserve >= 8: buy(DEEP['Viper'][1], 8)
        if T == 5 and len(have) >= 6: buy('The Thirteenth School', 7)
        out[T] = (set(have), set(got), left)
    return out


NAME = {'Beetle': 'Stone Beetle'}
def equip(clan, T, got, secret=True):
    m = b.shadow(T, NAME.get(clan, clan), tricks=False)
    c, own = m['clan'], lambda k: clan == k
    coat = 'Coated Edge' in got
    c.update(own=NAME.get(clan, clan), era='new', bone=False, brand="Wasp's Brand" in got, back="Beetle's Back" in got, glide=own('Bat') and 'Bat Glide' in got, sick=own('Viper') and 'Two Venoms' in got,
             wire='Scorpion Wire' in got, marks=1 + (own('Wasp') and 'Two Marks' in got), voice=own('Fox') and 'Fox Whisper' in got, bounce='Stone Beetle Skin' in got,
             stab='Knives of Bone' in got, spines=own('Toad') and 'Knives of Bone' in got, climb='Spider Climb' in got, silver='Silver Blades of Ovis' in got, lotus='Black Lotus' in got and 'spend', secret=secret and SECRET[clan] in got and clan)
    if coat: c['coat'] = 2
    if coat or own('Viper'): m.update(poison=(T + 1) // 2 if own('Viper') else 1, two_venoms='Two Venoms' in got or own('Viper') and T >= 3)
    if 'Paralysing Dose' in got: m.update(gambit=(2, 'Stunned', 1), gambit_need='Poisoned', gambit_stale=None if own('Viper') else 'Dazed')
    if 'Screaming Dose' in got: m['gambit_dmg'] = 2 * T
    if own('Lizard') and 'Only Shadows' in got: m['def'] = m.get('def', 0) + 1
    if 'Lizard Patience' in got: m['ambush_pen'] = 9
    return m

# --- the secrets, laid over the script
sec = lambda u: b.clan_of(u).get('secret')
_wards, _struck, _turn, _edge, _take, _foil = b.wards, b.clan_struck, b.clan_turn, b.clan_edge, b.take, b.clan_foil
def wards(t, d, src):
    s = sec(t)
    if s and src is not None and d >= t.T + 2 and 'secret' not in t.used and (d >= t.HP // 3 or d >= t.HP):
        if s in ('Lizard', 'Beetle', 'Fox') and getattr(t, 'intr_round', 0) != b.ROUND[0] and not (s == 'Beetle' and b.shoots(src)):
            t.used.add('secret'); t.intr_round = b.ROUND[0]
            if s == 'Beetle': src.st['Weakened'] = 1  # Disarmed: half damage for a turn stands in for it
            return 0
        if s == 'Moth':  # an action on an earlier turn, and the foe is light until its next turn ends
            t.used.add('secret'); return d // 2
    return _wards(t, d, src)
def take(t, d, src=None):
    if t.mob is None: t.lastd = d
    _take(t, d, src)
    if t.mob is None and sec(t) == 'Toad' and t.HP <= 0 and 'secret' not in t.used:
        t.used.add('secret'); t.HP = 2 * t.T; t.halves = 0
def struck(a, t, enemies, hit):
    _struck(a, t, enemies, hit)
    s = sec(a)
    if not s or 'secret' in a.used: return
    d, T, near = getattr(t, 'lastd', 0), a.T, [e for e in b.at_close(enemies) if e is not t]
    go = lambda: a.used.add('secret')
    if hit and t.mob is None:
        if s == 'Bat' and b.ROUND[0] >= 2 and t.alive(): go(); take(t, max(0, 2 * T))
        if s == 'Wolf' and t.alive() and random.random() < .8: go(); take(t, int(d * .7))  # it Strikes again, and can miss
        if s == 'Centipede' and near:
            go()
            for e in near:
                if random.random() < .7: take(e, d)
        if s == 'Panther' and a.sly and b.ROUND[0] >= 2 and near: go(); random.random() < .75 and take(near[0], d)
        if s == 'Wasp' and not t.alive() and b.marked(a, t) and near:
            go()
            for e in near: take(e, 3 * T)
def turn(a, tgts):
    _turn(a, tgts)
    s = sec(a)
    solid = [e for e in tgts if e.mob is None and e.alive()]
    if not s or 'secret' in a.used or not solid: return
    if s == 'Viper' and b.ROUND[0] >= 2:
        a.used.add('secret'); e = min(solid, key=lambda e: e.HP); take(e, 2 * a.T); e.st['Poisoned'] = a.m['poison']; e.venom = 2
    if s == 'Scorpion' and b.ROUND[0] >= 2:
        a.used.add('secret')
        for e in b.at_close(tgts): take(e, 2 * a.T); e.wired = True
    if s == 'Spider':
        e = random.choice(solid); a.used.add('secret'); random.random() < .65 and take(e, max(0, a.Edge + a.T + 3 - getattr(e, 'Armor', 0)))  # the drop: a Strike for free
def edge(a, t):
    d, c = _edge(a, t), b.clan_of(a)
    if c.get('climb') and (c['own'] == 'Spider' or 'Spider' not in a.used): a.used.add('Spider'); d += a.T
    if c.get('silver') and b.marked(a, t) and not a.first_done and random.random() < .6: d += a.T
    return d
b.wards, b.clan_struck, b.clan_turn, b.clan_edge, b.take = wards, struck, turn, edge, take
FIGHTS = dict(party=b.MIXED, alone=ds.SOLO)


PL = {c: plan(c) for c in RING}
def make(c, T, secret=True):
    have, got, _ = PL[c][T]
    g = {FIRST[x] for x in have} | got
    if T >= 2:
        g |= {'Two Venoms'} if 'Viper' in have else set()
        if c == 'Toad': g.add('Knives of Bone')
        if c == 'Wasp': g.add('Two Marks')
        if c == 'Lizard': g.add('Only Shadows')
    m = equip(c, T, g, secret); m['clan']['stab'] = False
    m['clan']['pack'] = (c == 'Wolf') + ('Wolf' in have and T >= 2)
    m['clan'].update(jaws=1, loud=True)  # from Tier III a Wolf's and a Fox's obsession is the whole Tier
    return m
for c in RING:
    for tag, s in (('', True), (' plain', False)):
        b.BUILDS[c + tag] = lambda T, c=c, s=s: make(c, T, s)
        b.HOME[c + tag] = 'The Shadow Arts'
if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1000)
    tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    if 'plans' in sys.argv:
        for c in RING: print(c, {T: (len(h), sorted(g), l) for T, (h, g, l) in PL[c].items()})
        sys.exit()
    ONLY = next((a[5:].split(',') for a in sys.argv if a.startswith('only=')), RING)
    names = ONLY + ([c + ' plain' for c in RING] if 'plain' in sys.argv else [])
    jobs = [(m, T, e, n, N) for m in FIGHTS for T in tiers for n in names for e in FIGHTS[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{N} a cell   ' + ''.join(f'{m[:5] + str(T):>8s}' for m in FIGHTS for T in tiers)); tot = {}
    for n in names:
        tot[n] = [100 * st.mean(won[m, T, e, n, N] for e in FIGHTS[m]) for m in FIGHTS for T in tiers]; print(f'{n:15s}' + ''.join(f'{x:8.1f}' for x in tot[n]))
    for lab, f in (('average', st.mean), ('spread', lambda v: max(v) - min(v))): print(f'{lab:15s}' + ''.join(f'{f([tot[c][i] for c in ONLY]):8.1f}' for i in range(len(tot[ONLY[0]]))))
