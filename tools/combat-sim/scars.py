"""How much does carrying each Scar cost? level.py's fights, with a mark on the Hero only.

python3 tools/combat-sim/scars.py FIGHTS cfg cfg ... [--trees] [--d Disc,Disc] [--tiers]
cfg = 'a+b' of the marks below; the first is the yardstick, 'spent' (this session's Scar is used, and costs nothing).
The nine in combat.md: dmg=h; low_atk; hp=T1; def=3; hit=2; forget=tier;
hit=1+hollow=T; nerve=stun; sure=1. wound is a Wound.
"""
import sys, random, statistics as st, math, re, json, os
from collections import defaultdict, Counter
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import level, table
W = level.W
MARK, USES = {}, {}
F = table.Fight
hero = lambda u: u.name == 'Hero' and u.side == 'pc'
half = lambda T: (T + 1) // 2
def amt(k, T):
    v = MARK.get(k)
    if v is None: return 0
    return {'T': T, 'h': half(T), '2T': 2 * T, '3T': 3 * T, 'T1': T + 1, 'T2': T + 2, 'h1': half(T) + 1}.get(v) if not v.lstrip('-').isdigit() else int(v)

def forget(u, how):
    if how == 'tier': how = 'any1' if u.T < 4 else 'any2'
    if how in ('any1', 'any2'):
        own = [f for f in u.feats if f in W.LISTED[u.disc] and f not in ('Iron Body', 'Deep Root', 'Stone Fist', 'Rolling Thunder')]
        for a in random.Random(f'{u.disc}{u.T}{random.random()}').sample(own, min(len(own), int(how[-1]))):
            for f in (a, a + ' A', a + ' B', a + ' mastery'): u.feats.pop(f, None)
            u.loadout = [x for x in u.loadout if x != a]
        return
    own = [a for a in u.loadout if u.has(a) and a in W.ACTIVE]
    if not own: return
    w = [USES.get(f'{u.disc}|{u.T}|{a}', 0) + 1e-6 for a in own]
    ranked = sorted(zip(w, own), reverse=True)
    pick = {'most': [ranked[0][1]], 'least': [ranked[-1][1]], 'last': None, 'two': [x[1] for x in ranked[-2:]]}[how]
    if pick is None: pick = random.Random(f'{u.disc}{u.T}{u.HP}{random.random()}').choices(own, w)
    for a in pick:
        for f in (a, a + ' A', a + ' B', a + ' mastery'): u.feats.pop(f, None)
        u.loadout = [x for x in u.loadout if x != a]

init0 = F.__init__
def init(self, pcs, foes, rng=random, rules=table.RULES):
    init0(self, pcs, foes, rng, rules)
    for p in pcs:
        if not hero(p): continue
        p.scar = 'fresh' not in MARK
        p.nerve = p.weak = False
        p.stricken = False
        if 'wound' in MARK: p.HP = p.maxHP - p.maxHP // 4
        p.HP = max(1, p.HP - amt('hp', p.T))
        p.Def -= amt('def', p.T)
        p.G -= amt('guard', p.T)
        if 'vig' in MARK: p.vigmax = 0
        if 'noperks' in MARK and p.perks:
            if 'Already Burning' in p.perks and not p.has('Burn Bright mastery'): p.halo = 1
            p.perks = ()
        if 'no5' in MARK: p.perks = tuple(x for x in p.perks if x not in [b for _, b in table.PERKS])
        if 'flame0' in MARK: p.F = 0; p.noflame_first = MARK['flame0'] == '2'
        if 'nodecl' in MARK: p.no_declare = True
        if 'forget' in MARK: forget(p, MARK['forget'])
F.__init__ = init

sig0 = F.signature
F.signature = lambda self, u: False if hero(u) and 'nosig' in MARK else sig0(self, u)
pib0 = F.paid_in_blood
F.paid_in_blood = lambda self, u, t, g: False if hero(u) and 'nosig' in MARK else pib0(self, u, t, g)

os0 = F.one_strike
def one_strike(self, a, t, *r, **k):
    if hero(a) and not a.pet_now:
        n = amt('dmg', a.T)
        if n and not ('weapon' in MARK and k.get('art')): k['edge'] = k.get('edge', 0) - n
    if hero(t) and a.side == 'foe' and not t.weak:
        t.weak = True
        n = amt('weakdmg', t.T)
        if n: k['edge'] = k.get('edge', 0) + n
        if 'weakpen' in MARK: k['ignore_armor'] = True
    return os0(self, a, t, *r, **k)
F.one_strike = one_strike

ar0 = F.attack_roll
def attack_roll(self, a, t, extra_boons=0, art=False):
    sure = False
    if hero(t) and a.side == 'foe':
        if 'weakboon' in MARK and not t.once['wb']: t.once['wb'] = 1; extra_boons += 1
        if 'weakround' in MARK and t.once['wbr'] != self.round: t.once['wbr'] = self.round; extra_boons += 1
        if getattr(self, 'striking', False) and t.once['ws'] < amt('sure', t.T): t.once['ws'] += 1; sure = True
    if hero(a) and 'curse1' in MARK and not a.once['c1']: a.once['c1'] = 1; extra_boons -= 1
    if hero(a) and 'curser' in MARK and a.once['cr'] != self.round: a.once['cr'] = self.round; extra_boons -= 1
    miss = hero(a) and 'miss1' in MARK and getattr(self, 'striking', False) and not a.once['m1']
    if miss: a.once['m1'] = 1
    r, nat = ar0(self, a, t, extra_boons, art)
    if hero(a): r -= amt('hit', a.T)
    if miss: r = -60
    if sure: r = max(r, 60)
    return r, nat
F.attack_roll = attack_roll

sm0 = F.pc_strike_mods
def pc_strike_mods(self, a, t, d, pen, notes, declare, *r, **k):
    if hero(a) and declare: d -= amt('hollow', a.T)  # a Declared Strike without its extra damage
    return sm0(self, a, t, d, pen, notes, declare, *r, **k)
F.pc_strike_mods = pc_strike_mods

st0 = F.start_turn
def start_turn(self, u):
    if hero(u) and 'conv' in MARK and random.random() < float(MARK['conv']): self.add_flame(u, 1)
    acts = st0(self, u)
    if hero(u):
        if 'slow1' in MARK and not u.once['s1']: u.once['s1'] = 1; acts = min(acts, max(1, acts - 1))
        if u.nerve == 'due2': u.nerve = 'due'; acts = min(acts, 1)
        elif u.nerve == 'due':
            u.nerve = 'done'; acts = min(acts, 0 if MARK.get('nerve') == 'stun' else 1)
            if MARK.get('nerve') == 'flame': u.F = 0
    return acts
F.start_turn = start_turn

dm0 = F.damage
def damage(self, t, d, src=None, *r, **k):
    was = hero(t) and t.half_hp()
    out = dm0(self, t, d, src, *r, **k)
    if hero(t) and not was and t.alive() and t.half_hp() and not t.nerve:
        if 'nerve' in MARK: t.nerve = 'due2' if MARK['nerve'] == '2' else 'due'
        if 'nervedmg' in MARK: t.nerve = 'done'; t.F = 0
    return out
F.damage = damage
gh0 = F.gain_halo
def gain_halo(self, u, n=1):
    if hero(u) and 'halocap' in MARK:
        c = int(MARK['halocap']); 
        if u.halo >= c: return
        out = gh0(self, u, n); u.halo = min(u.halo, c); return out
    return gh0(self, u, n)
F.gain_halo = gain_halo

if0 = F.interrupt_free
F.interrupt_free = lambda self, u: False if hero(u) and ('noint' in MARK or 'noint1' in MARK and self.round <= int(MARK['noint1'])) else if0(self, u)

sc0 = F.scale
def scale(self, a, t, art=False):
    if hero(a) and 'low_atk' in MARK or hero(t) and 'low_def' in MARK:
        a_, t_ = self.tier(a), self.tier(t)
        s = max(-3, min(3, a_ - t_ + (-1 if hero(a) else 1)))
        return max(s, 0) if a.has('Made Against Giants') else s
    return sc0(self, a, t, art)
F.scale = scale
def parse(c):
    out = {}
    for x in filter(None, c.split('+')):
        k, _, v = x.partition('='); out[k] = v or '1'
    return out
BLOCK = 32
def job(a):
    mode, disc, T, lv, s, n, cfg, trees = a
    db = job.db = getattr(job, 'db', None) or table.load_foes()
    W.TREES = trees; W.use_settings(W.LIVE)
    MARK.clear(); MARK.update(parse(cfg)); halo = {}
    e = level.EASE[mode][T - 1]
    c = Counter(); rows = []
    for i in range(s, s + n):
        table.STATS.clear()
        rows.append(int(level.play(mode, disc, T, lv, i, e, db, halo)[0]))
        c['sig'] += table.STATS['Hero']['Signature']
        for k, v in table.STATS['Hero'].items():
            if k in W.ACTIVE: c[k] += v
    return rows, dict(c)
if __name__ == '__main__':
    argv = sys.argv[1:]; trees = '--trees' in argv; tiers = '--tiers' in argv
    discs = level.ALL
    if '--d' in argv: i = argv.index('--d'); discs = argv[i + 1].split(','); del argv[i:i + 2]
    argv = [a for a in argv if not a.startswith('--')]
    fights, cfgs = int(argv[0]), argv[1:]; per = max(BLOCK, fights // 10)
    up = '/tmp/scar-uses.json'
    if os.path.exists(up): USES.update(json.load(open(up)))
    jobs = [(m, d, T, l, s, min(BLOCK, per - s), c, trees) for c in cfgs for m in ('party', 'solo') for d in discs for T in range(1, 6) for l in level.LEVELS for s in range(0, per, BLOCK)]
    with Pool() as p: res = p.map(job, jobs, chunksize=2)
    R = defaultdict(list); U = Counter()
    for (m, d, T, l, s, n, c, _), (rows, u) in zip(jobs, res):
        R[c, m, d, T] += rows
        if c == cfgs[0]:
            for k, v in u.items(): U[f'{d}|{T}|{k}'] += v
    if '--uses' in sys.argv: json.dump(U, open(up, 'w'))
    def w(c, m, ds=discs, Ts=range(1, 6)): return 100 * st.mean(st.mean(R[c, m, d, T]) for d in ds for T in Ts)
    b = cfgs[0]
    print(f'{"":26s} party  solo  both | by Path party/solo (Iron Edge Breath Art) | least-hurt and most-hurt Disciplines (both){" | Tiers" if tiers else ""}')
    for c in cfgs:
        P = {m: w(c, m) - (w(b, m) if c != b else 0) for m in ('party', 'solo')}
        line = f'{c:26s} {P["party"]:5.1f} {P["solo"]:5.1f} {sum(P.values())/2:5.1f}'
        if c != b:
            pd = lambda ds, Ts=range(1, 6): sum(w(c, m, ds, Ts) - w(b, m, ds, Ts) for m in ('party', 'solo')) / 2
            line += ' | ' + ' '.join(f'{pd([d for d in discs if W.PATH_OF[d] == p]):5.1f}' for p in level.PATHS if any(W.PATH_OF[d] == p for d in discs))
            each = sorted(((pd([d]), d) for d in discs), reverse=True)
            line += ' | ' + ', '.join(f'{d} {v:.1f}' for v, d in each[:3]) + ' ... ' + ', '.join(f'{d} {v:.1f}' for v, d in each[-3:])
            if tiers: line += ' | ' + ' '.join(f'{pd(discs, [T]):5.1f}' for T in range(1, 6))
        print(line, flush=True)
    os.makedirs('/home/user/scars', exist_ok=True)
    json.dump({'|'.join(map(str, k)): sum(v) / len(v) for k, v in R.items()}, open(f'/home/user/scars/r_{"T" if trees else "N"}_{abs(hash(tuple(cfgs)))%99999}.json', 'w'))
