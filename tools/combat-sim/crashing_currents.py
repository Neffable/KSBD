"""Crashing Wave as currents, against the branches it had until 31 December 2026, for the same XP, in table.py's fights.
An ability works only while Depth is at least its Tier.

python3 tools/combat-sim/crashing_currents.py N 'sea:flood' 'sea:rip' 'now:low' ... [t=12345] [modes=party,solo]
python3 tools/combat-sim/crashing_currents.py plans      what each beggar buys

sea: the currents (flood, rip, jug, blood, split, both). now: the old branches (wave, low, off). 'sea:blood:burden=2' has a purse.
"""
import sys
import crashing_wave as C
TI = {1: ['High Tide','Undertow',"Mendicant's Vow","Mendicant's Body",'Driving Force',"Whatever's to Hand",'Feet Like Roots'],
      2: ['Breaking Wave','Ripples Spread','Old Friend, the Jug','Nothing to Cling To','Many Against One','Swinging Wide','By the Ankle','Cliff Edge'],
      3: ['Heavy Crash','One Hundred Thirty','Second Wave','Riptide','Begging Bowl','Weather the Storm','Nowhere Left to Fall','Wave Off the Mountain',"Kin Kiran's Fall"],
      4: ['Tsunami','Shout That Moves the Sea','The First Step to Royalty','Crushing Return']}
TIER = {n: t for t, ns in TI.items() for n in ns}
KEY = {'Tsunami', 'The First Step to Royalty', 'Crushing Return'}
def xp(n, tier=TIER, key=KEY): return tier[n] + 2 + 2 * (n in key)
NEW = {**{n: 1 for n in ('High Tide','Undertow','Driving Force',"Mendicant's Vow","Mendicant's Body","Whatever's to Hand")},
       **{n: 2 for n in ('Breaking Wave','Cliff Edge','Old Friend, the Jug','Nothing to Cling To','Many Against One','By the Ankle')},
       **{n: 3 for n in ('Heavy Crash','One Hundred Thirty','Second Wave','Begging Bowl','Nowhere Left to Fall')},
       **{n: 4 for n in ('Tsunami','The First Step to Royalty','Wave Off the Mountain')}}
NKEY = {'Tsunami', 'The First Step to Royalty', 'Wave Off the Mountain'}
now = {k: [n for n in v if n != 'Breakers'] for k, v in C.ORDER.items()}
def spent(b, T): return sum(xp(n) for n in now[b][:C.COUNT[T-1]])
BUD = [max(spent(b, T) for b in now) for T in (1,2,3,4,5)]
H, U, D, V, B, W = 'High Tide','Undertow','Driving Force',"Mendicant's Vow","Mendicant's Body","Whatever's to Hand"
BW, CE, J, N, M, A = 'Breaking Wave','Cliff Edge','Old Friend, the Jug','Nothing to Cling To','Many Against One','By the Ankle'
HC, O, S, BB, F = 'Heavy Crash','One Hundred Thirty','Second Wave','Begging Bowl','Nowhere Left to Fall'
K = F
T4, R, WO = 'Tsunami','The First Step to Royalty','Wave Off the Mountain'
class Fight(C.Fight):
    deep = property(lambda s: s.me.era == 'sea')
    def new(s): return True
    def n(s, node, u=None):
        if not super().n(node, u): return False
        return not s.deep or s.me.k.get('gate', 1) == 0 or s.depth() >= NEW[node]
    def aim(s):
        u = s.me
        if s.deep:
            if s.n(R): return 0
        elif R in u.low and u.bloodied(): return 0
        return max(0, u.cups - (2 if s.n(J) else 1))
    def start_turn(s, u):
        if u is s.me and u.low and s.deep and u.alive() and u.cups < u.k['cups'] and u.k.get('sip', 1):
            # a cup that opens a deeper level it knows something on, if the aim after it is still fine
            d, lv = s.depth(), [NEW[x] for x in u.low]
            if d + 1 in lv and u.cups < u.k.get('most', 2): u.sipped = True; u.cups += 1; k = u.k['cups']; u.k['cups'] = 0; r = super().start_turn(u); u.k['cups'] = k; return r
        return super().start_turn(u)
    def wave(s, t, start=False, why='hit'):
        k = s.me.k; k['twice'] = 0; s.noplus = True
        return super().wave(t, start, why)
    def carry(s, t, caught, why):
        me = s.me
        if not s.deep: return super().carry(t, caught, why)
        out = [f for f in dict.fromkeys(caught + ([t] if why == 'hit' else [])) if f.alive()]
        push, far = [], 0
        if s.n(WO): push, far = out, min(3, s.half() + s.n(D))
        elif s.n(D): push, far = out, 1
        elif s.n(CE) and caught: push, far = [f for f in caught[-1:] if f.alive()], 1
        if push and (s.n(CE) or s.n(WO)) and any(s.lands(f, far, push) for f in push) or far >= 2:
            for f in push:
                if f.alive(): s.throw(f, far, push)
            return
        if s.n(U):
            for f in caught:
                if f.alive() and f.pos != me.pos:
                    f.pos += 1 if f.pos < me.pos else -1
                    if s.depth() >= 3 and not f.mob: s.status(f, 'Prone', src=me)
    def throw(s, f, far, out):
        if not s.deep: return super().throw(f, far, out)
        me = s.me; d = 1 if f.pos >= me.pos else -1; hits = s.n(CE) or s.n(WO)
        for _ in range(far):
            p = f.pos + d; thing = 'wall' if not C.table.FIELD[0] <= p <= C.table.FIELD[1] else s.scene.get(p)
            if hits and thing == 'drop' and (f.kind not in ('elite','Legend') or f.kind == 'elite' and s.n(WO)):
                C.STAT['drops'] += 1; s.defeat(f, me); return
            if thing == 'wall':
                if hits: C.STAT['walls'] += 1; s.damage(f, s.crash(), me)
                if C.table.FIELD[0] <= p <= C.table.FIELD[1]: f.pos = p
                return
            f.pos = p
            o = next((x for x in s.foes if x.alive() and x is not f and x not in out and x.pos == p), None)
            if o is not None and hits:
                C.STAT['crashes'] += 1
                for x in (f, o): s.damage(x, s.crash(), me)
                if not f.alive(): return
    def crash(s):
        me = s.me
        if not s.deep: return (me.T + 1)//2 + (me.Edge if s.n('Crushing Return') else 0)
        return (me.T + 1)//2 + (me.Edge if s.n(WO) and me.k.get('ret', 1) else 0)
IN = {BW:[H,U], CE:[U,D], A:[W], J:[W], N:[V,B], M:[B], S:[BW], HC:[BW,CE,A], O:[J], BB:[J,N], K:[N,M], T4:[S,HC], WO:[HC,O], R:[O,BB]}
T_ = {'split': [W,J,O,R,WO,V,N,B,H,BW,M,A,HC,BB,K,T4],
      'both': [H,BW,HC,T4,WO,B,N,S,V,M,U,BB,K,R],
      'flood': [H,BW,B,S,T4,V,N,M,BB,K,R,U,CE],
      'rip':   [D,CE,U,HC,WO,H,BW,B,M,V,N,S,BB,K,T4],
      'jug':   [W,J,B,O,R,A,V,N,M,HC,WO,H,BW,K,BB],
      'blood': [V,N,B,BB,M,R,K,H,BW,S,T4,W,J,O]}
def buy(b, T):
    left, low = BUD[T-1], []
    more = True
    while more:
        more = False
        for n in T_[b]:
            c = NEW[n]+2+2*(n in NKEY)
            if n not in low and NEW[n] <= T and c <= left and (n not in IN or any(x in low for x in IN[n])):
                low.append(n); left -= c; more = True; break
    return low, left
def make(u, era, build, T, mods):
    base = C._make(u, era, build if era == 'now' else 'low', T, [])
    u.low = set(now[build][:C.COUNT[T-1]] if era == 'now' else buy(build, T)[0])
    u.k['royal'] = 0
    for x in mods:
        if x[0] == '-': u.low.discard(x[1:])
        else: a, b = x.split('='); u.k[a] = int(b)
    return u
# the tree as it was: crashing_wave.py still plays Form bonuses its keystones lost on 30 December 2026
import inspect
src = inspect.getsource(C.Fight.wave).replace("plus = 1 if self.n('Tsunami') and not (self.new() and me.k['twice']) else 0", 'plus = 0').replace("r = 3 if self.n('Shout That Moves the Sea') else 2", "r = 3 if self.n('Shout That Moves the Sea') or getattr(self, 'deep', False) and self.depth() >= 5 else 2").replace('self.n(\'Heavy Crash\')', "self.n('Heavy Crash')")
src2 = inspect.getsource(C.Fight.carry).replace("far = 1 + self.n('Crushing Return')", 'far = 1')
assert 'plus = 0' in src and 'far = 1\n' in src2
import textwrap; ns = {}
exec(textwrap.dedent(src) + '\n' + textwrap.dedent(src2), C.__dict__, ns); C.Fight.wave, C.Fight.carry = ns['wave'], ns['carry']
C._make, C.make = C.make, make
_sm = Fight.n
def n2(s, node, u=None):  # folded nodes
    if s.me is not None and s.me.low and s.deep:
        if node == 'Swinging Wide': node = J
        elif node in ('Shout That Moves the Sea','Ripples Spread','Riptide','Weather the Storm',"Kin Kiran's Fall",'Crushing Return'): return False
    return _sm(s, node, u)
Fight.n = n2
C.Fight = Fight
if __name__ == '__main__':
    if sys.argv[1] == 'plans':
        for b in T_:
            for T in (1,2,3,4,5): print(b, T, *buy(b, T)[::-1])
        sys.exit()
    exec(compile(open(C.__file__).read().split("if __name__ == '__main__':")[1].replace('\n    ', '\n').strip(), 'main', 'exec'), {**C.__dict__, 'sys': sys})
