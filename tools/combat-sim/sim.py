"""Monte Carlo mock fights for the KSBD draft rules (docs/rules/playtest.md).

Bare engine only: Press, Strike, Flame, Guard, Edge, Armor, Scale, mobs, elites
and Legends. Abilities, Halo, Signatures, Declare and movement are left out.
Run: python3 tools/combat-sim/sim.py            (encounter tuning)
     python3 tools/combat-sim/sim.py equipment  (weapon and armour test)
     python3 tools/combat-sim/sim.py liquor     (devil liquor test, about 15 seconds)
"""
import os, random, statistics as st
PATHS={'Iron':(6,16,1),'Edge':(10,10,0,'T'),'Breath':(8,12,0,0,1),'Art':(7,12,0)}  # Defense, HP, Armor, Edge bonus, Guard bonus
# A Press works without a roll (combat.md, December 2026). PRESS=flat, the default: 2 Flame and 1 Guard
# every time. PRESS=roll goes back to the rule before that, with everything below it. PRESS=boon: flat, with
# 1 more Flame if it would have had a boon and 1 less if a curse. PRESS=boonx: that, but Scale doesn't count.
# MOB_PRESS=1: a Press takes a body off a mob; 2: only the first Press on it each round does.
# EDGE_PRESS=missed, the default: once a round, Iron gains 1 Flame when a Strike hits it, Edge when a foe misses anyone and
# Breath when it's Pressed (path_flame). EDGE_PRESS=bloodied goes back to the Edge Path's 1 more Flame from Pressing
# a bloodied foe, and nothing for the others. RUSH=flame: a Rush is
# worth 1 more Flame (table.py). LIGHT_FIRST: extra Flame from a light weapon's first
# Press each fight, a rule until 31 December 2026 (LIGHT_FIRST=1 brings it back).
# WEAPON_HIT: to-hit for light, medium and heavy weapons. HEAVY_DEF: Defense while wielding a heavy one.
# ARMOUR_TO: what worn armour adds to, 'armor' or (as it was) 'guard'. ARMOR_CAP: the most Armor a character can have (it was 3). FOE_HP and PC_HP multiply HP, and FOE_GUARD and
# PC_GUARD add to Guard. FOE_HP=1.2 on top of table.py's quarter more is the half more that the stat blocks in foes.md print.
PRESS = os.environ.get('PRESS', 'flat')
AUTO = PRESS != 'roll'
MOB_PRESS = int(os.environ.get('MOB_PRESS', 2 if AUTO else 0))
EDGE_PRESS = os.environ.get('EDGE_PRESS', 'missed' if AUTO else '')
RUSH = os.environ.get('RUSH', 'flame' if AUTO else 'boon')
LIGHT_FIRST = int(os.environ.get('LIGHT_FIRST', 0))
WEAPON_HIT = [int(x) for x in os.environ.get('WEAPON_HIT', '2,1,0' if AUTO else '1,0,0').split(',')]
ARMOUR_TO = os.environ.get('ARMOUR_TO', 'armor' if AUTO else 'guard')
ARMOR_CAP = int(os.environ.get('ARMOR_CAP', 99 if AUTO else 3))
HEAVY_DEF = int(os.environ.get('HEAVY_DEF', 0 if AUTO else -2))
FOE_HP, PC_HP = float(os.environ.get('FOE_HP', 1.2 if AUTO else 1)), float(os.environ.get('PC_HP', 1))
FOE_GUARD, PC_GUARD = int(os.environ.get('FOE_GUARD', 0)), int(os.environ.get('PC_GUARD', 0))
def pressed_for(net, edge=False, bloodied=False, scale=0):
    """Flame from a Press that needs no roll."""
    if PRESS == 'boonx': net -= scale
    f = 2 + ((net > 0) - (net < 0) if PRESS in ('boon', 'boonx') else 0)
    return f + (1 if edge and bloodied and EDGE_PRESS == 'bloodied' else 0)
def tweak(c):
    if c.side == 'pc': c.G += PC_GUARD; c.HP = c.maxHP = round(c.maxHP * PC_HP)
    else:
        c.G += FOE_GUARD
        if c.mob is None: c.HP = c.maxHP = round(c.maxHP * FOE_HP)
    return c
# What the stat blocks print on top of a foe's own damage bonus, for each Tier. tools/foe_damage.py changes it.
FOE_BONUS = 2
# DAMAGE=dice, the default: a Strike rolls 1d6 for every 3 Flame wagered, and each Flame left over adds 1
# (combat.md, December 2026). DAMAGE=flat goes back to 1 damage for each Flame, with no roll.
DAMAGE = os.environ.get('DAMAGE', 'dice')
def flame(n, rng=random, perks=()):
    """The damage n wagered Flame deals. perks: Heavy Hands counts a 1 or 2 as 3, Something Breaks adds a die for each 6."""
    if DAMAGE == 'flat' or n < 3: return n
    if perks and ('Heavy Hands' in perks or 'Something Breaks' in perks):
        d, left = n % 3, n // 3
        while left:
            r = rng.randint(1, 6)
            left -= not (r == 6 and 'Something Breaks' in perks)
            d += max(3, r) if 'Heavy Hands' in perks else r
        return d
    return sum(rng.randint(1, 6) for _ in range(n // 3)) + n % 3
NOW = [0]  # the round, for MOB_PRESS=2
def bodies(t):
    """How many bodies a Press that needs no roll takes off this mob."""
    if MOB_PRESS != 2: return MOB_PRESS
    if getattr(t, 'pressed_in', 0) == NOW[0]: return 0
    t.pressed_in = NOW[0]
    return 1
FLAME_ON = {'Iron': 'hit', 'Edge': 'miss', 'Breath': 'press'}
def path_flame(t, what):
    """Three Paths' mechanics: once a round, 1 Flame when a foe's Strike hits you (Iron), a foe misses anyone (Edge,
    see opening) or a foe Presses you (Breath)."""
    if EDGE_PRESS == 'missed' and t.side == 'pc' and FLAME_ON.get(t.path) == what and getattr(t, 'flamed_in', 0) != NOW[0]:
        t.flamed_in = NOW[0]
        t.F = min(10, t.F + 1)
# EDGE_MISS=any, the default: Opening, for a foe's miss against anyone. EDGE_MISS=own goes back to Untouched, for a
# foe's Strike that misses you.
EDGE_MISS = os.environ.get('EDGE_MISS', 'any')
def opening(t, side):
    """A Strike has missed t, one of side: the Edge characters who gain from it."""
    for e in side if EDGE_MISS == 'any' else [t]:
        if e.alive(): path_flame(e, 'miss')
def hurt_half(t): return t.mob is None and t.HP <= t.maxHP / 2
DIE=[0]
def roll(net):
    r=random.randint(1,20); DIE[0]=r
    if net>0: r+=max(random.randint(1,6) for _ in range(net))
    if net<0: r-=max(random.randint(1,6) for _ in range(-net))
    return r
class C:
    def __init__(s,name,side,T,Def,HP,Armor,Guard,Edge,flame,turns=1,mob=None,role=''):
        s.name=name;s.side=side;s.T=T;s.Def=Def;s.HP=s.maxHP=HP;s.Armor=Armor;s.G=Guard;s.press=0
        s.Edge=Edge;s.F=flame;s.turns=turns;s.mob=mob;s.path=role
    @property
    def guard(s): return max(0,s.G-s.press)
    def alive(s): return (s.mob>0) if s.mob is not None else s.HP>0
WEAPONS = {'light': (0, WEAPON_HIT[0], 0), 'medium': (1, WEAPON_HIT[1], 0), 'heavy': (2, WEAPON_HIT[2], HEAVY_DEF)}  # Edge, to-hit, Defense
ARMOUR = {'none': (0, 0), 'light': (0, 1), 'heavy': (0, 2)} if ARMOUR_TO == 'armor' else {'none': (0, 0), 'light': (1, 0), 'heavy': (2, 0)}  # Guard, Armor
DEFAULT_ARMOUR = {'Iron': 'heavy', 'Edge': 'none', 'Breath': 'light', 'Art': 'none'}


def pc(path,T,cfg):
    d,hp,ar,*more=PATHS[path]
    pe,pg=(more+[0,0])[:2]
    if pe=='T': pe=T  # the Edge Path adds its Tier
    hp=hp+cfg['pc_hp_per_tier']*T
    we, wh, wd = WEAPONS[cfg.get('weapon', 'medium')]
    ag, aa = ARMOUR[cfg.get('armour', DEFAULT_ARMOUR[path])]
    c=C(path,'pc',T,d+wd,hp,min(ARMOR_CAP,ar+aa),2+T+ag+pg,T+we+pe,T-1,role=path)
    c.press_hit=wh
    c.strike_hit=wh
    c.quick=LIGHT_FIRST if cfg.get('weapon') == 'light' else 0  # the first Press of a fight gives this much more Flame
    return tweak(c)
def foe(*a,**k): return tweak(foe_(*a,**k))
def foe_(kind,T,cfg,role='',n=5,players=4):
    adj={'brute':(-2,1.5,1,0,0),'skirm':(2,.75,0,0,0),'def':(0,1,0,1,1),'':(0,1,0,0,0)}[role]
    if kind=='mob':
        c=C('mob','foe',T,7,0,0,1+T,T,0,mob=n); c.thr=T+2; return c
    if kind=='std': return C('std','foe',T,8+adj[0],round((cfg['std_hp']+cfg.get('fhpt',4)*T)*adj[1]),0+adj[3],2+T+adj[4],T+1+adj[2],T-1)
    if kind=='elite': return C('elite','foe',T,8+adj[0],round((cfg['std_hp']+cfg.get('fhpt',4)*T)*cfg.get('elite_mult',2)*adj[1]),1+adj[3],3+T+adj[4],T+cfg.get('elite_edge',2)+adj[2],T,turns=2)
    if kind=='legend': return C('legend','foe',T,9+adj[0],round((cfg['std_hp']+cfg.get('fhpt',4)*T)*players*adj[1]*cfg['leg_mult']),2+adj[3],4+T,T+cfg.get('leg_edge',3)+adj[2],T+1,turns=players)
def attack_bonus(a):
    if a.mob is not None: return 1 if a.mob>=6 else 0
    return 0
def dmg_bonus(a): return a.mob//3 if a.mob is not None else 0
def take(t,d,aT,area=False):
    if t.mob is not None:
        k=max(1,d//t.thr); t.mob=max(0,t.mob-k); return
    t.HP-=d
def drink(a,what):
    """Devil liquor: (actions this turn, whether gold gives an extra Press or Strike)."""
    a.turns_in=getattr(a,'turns_in',0)+1
    if what=='red' and a.turns_in==1: a.Edge+=2; a.Def-=2
    if what=='pale' and a.HP<=a.maxHP/2 and not getattr(a,'healed',False):
        a.healed=True; a.HP=min(a.maxHP,a.HP+a.maxHP//4); return 1,False
    if what=='gold': return (3,True) if a.turns_in<3 else (1 if a.turns_in==3 else 2,False)
    return 2,False
def turn(a,allies,enemies,cfg):
    a.F=min(10,a.F+cfg.get('fpt',lambda T:1)(a.T))
    tgts=[e for e in enemies if e.alive()]
    if not tgts: return
    if a.side=='pc':
        t=min(tgts,key=lambda e:(e.mob is None, e.guard if e.mob is None else 0))  # mobs first, then lowest guard
        if any(e.mob is None for e in tgts) and cfg.get('focus_big'): t=min([e for e in tgts if e.mob is None],key=lambda e:e.HP)
    else:
        t=random.choice(tgts)
    scale=max(-3,min(3,a.T-t.T))
    acts=2;pressed=False;struck=False;extra=False
    if a.side=='pc' and cfg.get('drink') and cfg.get('drinker',a.path)==a.path: acts,extra=drink(a,cfg['drink'])
    while acts>0 and t.alive():
        # gold liquor: one Press or Strike more; Press again if that's what it takes to Strike
        if extra and struck: struck=extra=False
        elif extra and pressed and not struck and a.F<t.guard: pressed=extra=False
        if not struck and a.F>=t.guard and (pressed or a.F>=t.guard+cfg['press_first_margin'] or t.mob is not None):
            r=roll(scale+attack_bonus(a))+getattr(a,'strike_hit',0)
            if r>=t.Def:
                d=flame(a.F)+a.Edge-t.Armor+dmg_bonus(a)+(a.T if r>=20 else 0)
                d=max(1,d); take(t,d,a.T); t.press=0; a.F=0
                path_flame(t, 'hit')
            else:
                a.F=max(0,a.F-1)
                opening(t, enemies)
            struck=True
        elif not pressed and AUTO:
            a.F=min(10,a.F+pressed_for(scale+attack_bonus(a),a.path=='Edge',hurt_half(t),scale)+getattr(a,'quick',0)); a.quick=0; pressed=True
            if t.mob is None: t.press+=1
            else: t.mob-=bodies(t)
            path_flame(t, 'press')
        elif not pressed:
            r=roll(scale+attack_bonus(a))+getattr(a,'press_hit',0)
            if r>=t.Def:
                a.F+=2
                if r>=15: a.F+=1; t.F=max(0,t.F-1)
                if a.path=='Edge' and r>=15: a.F+=1
                if t.mob is None: t.press+=1
                elif r>=15: t.mob-=1
            else: a.F+=1
            a.F=min(10,a.F); pressed=True
        else: break
        acts-=1
def fight(pcs,foes,cfg,maxr=15):
    for r in range(1,maxr+1):
        NOW[0]=r
        for p in pcs:
            if p.alive(): turn(p,pcs,foes,cfg)
        if not any(f.alive() for f in foes): return r,True
        for f in foes:
            for _ in range(f.turns):
                if f.alive(): turn(f,foes,pcs,cfg)
        if not any(p.alive() for p in pcs): return r,False
    return maxr,None
def run(T,enc,cfg,N=2000):
    R=[];W=0;down=[];hpl=[]
    for _ in range(N):
        pcs=[pc(p,T,cfg) for p in PATHS]
        foes=[foe(*e[:1],T+e[1],cfg,*e[2:]) for e in enc]
        r,w=fight(pcs,foes,cfg); R.append(r); W+= (w is True)
        down.append(sum(not p.alive() for p in pcs)); hpl.append(sum(max(0,p.HP) for p in pcs)/sum(p.maxHP for p in pcs))
    return st.mean(R),W/N,st.mean(down),st.mean(hpl)


TUNED = dict(pc_hp_per_tier=4, std_hp=6, fhpt=3, elite_mult=1.5, elite_edge=1,
             leg_mult=.75, leg_edge=2, press_first_margin=2,
             fpt=lambda T: 1 + (T - 1) // 2)
OLD = dict(pc_hp_per_tier=4, std_hp=6, fhpt=4, elite_mult=2, elite_edge=2,
           leg_mult=1, leg_edge=3, press_first_margin=2, fpt=lambda T: 1)
ENCOUNTERS = {
    'Standard: 4 standard': [('std', 0)] * 4,
    'Standard: 2 elites': [('elite', 0)] * 2,
    'Standard: 2 mobs of 5 + 2 standard': [('mob', 0, '', 5)] * 2 + [('std', 0)] * 2,
    'Hard: 2 elites + 2 standard': [('elite', 0)] * 2 + [('std', 0)] * 2,
    'Hard: Legend alone': [('legend', 0)],
    'Deadly: Legend + 1 standard': [('legend', 0), ('std', 0)],
    'Hopeless: Legend one Tier up': [('legend', 1)],
}

def equipment_test():
    for T in (1, 3, 5):
        for key, opts in (('weapon', WEAPONS), ('armour', ARMOUR)):
            for opt in opts:
                cells = []
                for name, enc in list(ENCOUNTERS.items())[:5]:
                    r, w, d, h = run(T, enc, dict(TUNED, **{key: opt}), 2000)
                    cells.append(f'{w:4.0%}/{h:4.0%}')
                print(f'Tier {T}  {key} {opt:7s} ' + '  '.join(cells))


def liquor_test():
    for who, opts in (('one drinker (Edge Path)', {'drinker': 'Edge'}), ('the whole party', {})):
        for what in (None, 'pale', 'red', 'gold'):
            row = []
            for T in (1, 3, 5):
                for name in ('Hard: 2 elites + 2 standard', 'Hard: Legend alone', 'Deadly: Legend + 1 standard'):
                    row.append(f"{run(T, ENCOUNTERS[name], dict(TUNED, drink=what, **opts), 2000)[1]:4.0%}")
            print(f"{who:24s} {what or 'nothing':8s} " + ' '.join(row))


if __name__ == '__main__':
    import sys
    if 'equipment' in sys.argv:
        equipment_test()
        raise SystemExit
    if 'liquor' in sys.argv:
        liquor_test()
        raise SystemExit
    for label, cfg in (('Old numbers', OLD), ('Tuned numbers', TUNED)):
        print('==', label)
        for T in (1, 3, 5):
            for name, enc in ENCOUNTERS.items():
                r, w, d, h = run(T, enc, cfg, 2000)
                print(f'Tier {T}  {name:38s} rounds {r:4.1f}  win {w:4.0%}  party HP left {h:4.0%}')
