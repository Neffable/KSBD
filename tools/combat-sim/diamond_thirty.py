"""Diamond Soul with 32 abilities (1 January 2027) against the 19 facets it had for a day.

usage: python3 tools/combat-sim/diamond_thirty.py [fights] [t=345] [@name]   wins in 100, party and alone
       ... graph   which facet touches which, and the cheapest way to the capstone
       ... plans   what each fighter buys at each Tier
Gem Skin is +2 Armor here (base=1 for the +1 it had for two days), and Hardness, Glittering Guard and Adamant add 1 each ("base", "more" and "lent" in
builds.py); "today" is the tree before, at +3. name=number on the command line changes one thing (see OPT).
Not played: distance, pushes, statuses on heroes, Shatter the Blade, Break the Storm, Nothing Gets Past, the capstone.
The results are in docs/rules/playtest.md, "Diamond Soul with thirty-two abilities".
"""
import heapq, random, statistics as st, sys
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds, diamond_shard as o
XP, FORM = o.XP, 3
OPT = {k: float(v) for k, v in (a.split('=') for a in sys.argv[1:] if '=' in a and a[:2] != 't=' and a[:3] != 'sm=')}
KEY = {'UN','OS','NG'}
ROWS = [('HD SS PS TS TW','11111'), ('FA CS OU AK GG SD','111122'), ('HV TT SH ST GL WW','222222'), ('AD WG SP SB LT','32333'), ('NW TA LE BS','3333'), ('UN OS NG','444')]
CUT = [[.2,.4,.6,.8],[.17,.33,.5,.67,.83],[.17,.33,.5,.67,.83],[.2,.4,.6,.8],[.24,.47,.76],[.36,.64]]
N_ = {n:(int(t),set()) for r,ts in ROWS for n,t in zip(r.split(),ts)}
def join(a,c): N_[a][1].add(c); N_[c][1].add(a)
S2 = OPT.get('side',1)
for i,(r,_) in enumerate(ROWS):
    r=r.split()
    if S2:
        for x,y in zip(r,r[1:]): join(x,y)
    if i+1<len(ROWS):
        q=ROWS[i+1][0].split(); A=[0,*CUT[i],1]; B=[0,*(CUT[i+1]),1]
        for j,x in enumerate(r):
            for k,y in enumerate(q):
                if min(A[j+1],B[k+1])-max(A[j],B[k])>.02: join(x,y)
L = dict(YT=(2,'TS'), CU=(3,'LE'), CL=(4,'LE'))  # labels
for n,(t,h) in L.items(): N_[n]=(t,{h})
N_['CAP']=(5,set())
cost=lambda n: N_[n][0]+2+2*(n in KEY)
TOP=set(ROWS[0][0].split())
def ok(n,g): return len(g&KEY)>=2 if n=='CAP' else n in TOP or n not in L and N_[n][0]==1 and not OPT.get('strict',1) or bool(N_[n][1]&g)
def buy(order):
    order,got,spent,out=order.split(),[],FORM,{}
    for T in XP:
        while True:
            n=next((n for n in order if n not in got and N_[n][0]<=T and ok(n,set(got))),None)
            if n is None or spent+cost(n)>XP[T]: break
            got.append(n); spent+=cost(n)
        out[T]=(list(got),XP[T]-spent)
    return out
def make(got,T):
    h=lambda n:n in got
    own=h('HD')+h('AD')
    g=dict(new=1, base=int(OPT.get('base',2)), throw=int(OPT.get('tc',1)) if h('TS') else 99, selfonly=not h('YT'), mult=OPT.get('mult',1), turn=2 if h('TW') else None, twice=h('TS'), far=h('LT'), guard=h('GG'), more=h('GG')*(not OPT.get('nogg'))+own,
      lend=2 if h('LE') else None, lent=int(OPT.get('base',2))+own, two=False, whole=h('OS'), all=h('OS'), calm=False, thorn=1,
      shoulder=h('SS') and not OPT.get('noss'), sm=next((a[3:] for a in sys.argv if a[:3]=='sm='),'first'), splint=h('SP') and not OPT.get('nosp'), shed=h('SH'), patient=h('PS'), throwall=h('TA'), layer2=h('GL'), bold=OPT.get('bold',9))
    return dict(gem=g,hp_t=int(h('HV')),cancel=int(h('UN')),armor=0,facets=h('FA'))
def today(got,T):
    h=lambda n:n in got
    g=dict(throw=2 if h('TS') else 99, turn=2 if h('TW') else None, twice=h('TS'), far=h('LT'), guard=h('GG'), more=h('GG')+h('AD'), calm=h('TT'), boon='once' if h('PS') else None,
      lend=2 if h('LE') else None, two=False, spare=h('OS'), whole=h('OS'), all=h('OS'), bold=OPT.get('bold',9))
    if h('LE'): g['layer']=g['give']=(T+1)//2/T
    return dict(gem=g,hp_t=int(h('HD')),cancel=int(h('UN')),armor=0,facets=h('FA'))
old_turn, old_thrown, old_drops = b.gem_turn, b.thrown, b.drops_it
if OPT.get('sorc'): b.SORCERY[0]=OPT['sorc']
def drops(a,tgts):
    g=a.m.get('gem')
    if not g: return old_drops(a,tgts)
    if old_drops(a,tgts): return True
    t=min(tgts,key=lambda e:(e.mob is None,e.guard if e.mob is None else 0))
    if g.get('patient') and OPT.get('bank') and getattr(a,'hard_for',0)>=OPT['bank'] and a.HP>a.maxHP*.4 and a.F+2>=t.guard: return True  # bank=3: lets go whenever it has saved that much
    return a.HP>a.maxHP*g.get('bold',9) and a.F+2>=t.guard
def turn(a,allies,tgts):
    g=a.m['gem']
    if not g.get('new'): return old_turn(a,allies,tgts)
    was=a.stone; a.saved=0; a.hard_for=min(3,getattr(a,'hard_for',0)+1) if was and b.ROUND[0]>1 and g['patient'] and not OPT.get('nops') and not OPT.get('boon') else 0
    if 'cap' in a.used: return old_turn(a,allies,tgts)
    spent=0
    near=[t for t in b.at_close(tgts) if t.alive()] or tgts[:1]
    alone=not [q for q in allies if q is not a and q.alive()]
    big=max(tgts,key=lambda e:(e.mob is None,e.HP))
    if g['throwall'] and was and a.F>=OPT.get('tac',2) and ('ta' not in a.used or OPT.get('tamany',0)) and not b.has(a,'Dazed') and not b.has(a,'Stunned') and a.HP>a.maxHP*.4 and big.mob is None:
        x=int(OPT.get('ta',2)*a.Armor)-(big.Armor or 0)
        if x>=min(8,big.HP) or x>=big.HP:
            a.used.add('ta'); a.F-=OPT.get('tac',2); b.take(big,x); a.drops+=not big.alive(); spent=1; b.in_stone(a,False)
            if g['shed']: shed(a,near)
            if g['patient']: patience(a)
            a.thorny=-9
            return spent
    if g['shed'] and was and a.HP>a.maxHP*OPT.get('shedhp',.35):
        # worth it when the splinters drop someone, or there are several
        n=sum(min(a.T,t.HP if t.mob is None else a.T) for t in near)
        if n>=2*a.T or any(t.mob is None and t.HP<=a.T-(t.Armor or 0) for t in near):
            if a.F+2>=min(t.guard if t.mob is None else 1 for t in tgts):
                b.in_stone(a,False); shed(a,near); a.thorny=-9
                if g['patient']: patience(a)
                return 0
    r=old_turn(a,allies,tgts) or 0
    if was and not a.stone:
        if g['shed']: shed(a,near)
        if g['patient']: patience(a)
    if a.stone and g['layer2'] and 'gl' not in a.used and a.F>=2 and a.HP<=a.maxHP*.75:
        a.used.add('gl'); a.F-=2; a.vig=min(a.maxHP//4,getattr(a,'vig',0)+int(OPT.get('gl',1)*a.Armor))
    return r
def patience(a):
    # +1 damage for each round in a row in the skin, up to +3 (boon=1: the boon it gave before)
    if OPT.get('boon'): a.lucky=max(getattr(a,'lucky',0),1)
    elif not OPT.get('nops'): a.saved=a.hard_for
def shed(a,near):
    for t in near:
        x=a.T-(getattr(t,'Armor',0) or 0)
        if x>0: b.take(t,x); a.drops+=not t.alive()
def thrown(t,d,src):
    g=(t.m.get('gem') or {}) if t.stone else {}
    far=b.shoots(src)
    save=[]
    for q in t.team:
        gq=q.m.get('gem')
        if gq and gq.get('new') and gq.get('selfonly') and q is not t: save.append((gq,gq['throw'])); gq['throw']=99
        if gq and gq.get('new'): gq['thorn_']=1
    d=old_thrown(t,d,src)
    for gq,v in save: gq['throw']=v
    if g.get('new') and g['splint'] and not far and src.alive():
        x=t.Armor-(getattr(src,'Armor',0) or 0)
        if x>0: b.take(src,int(x))
    return d
b.gem_turn, b.thrown, b.drops_it = turn, thrown, drops
TOD={k:v for k,v in o.NEW.items()}
NEW={'hard':'HD SS FA CS HV AD TT WG NW UN TA OS CAP SP GG TS',
 'hard, lets go':'HD SS PS OU SH TT SP AD TA UN LE OS CAP HV FA NW',
 'lets go':'SS PS OU SH HD TA SP LE OS UN CAP NW AD WG TT',
 'throw':'TS HD TW GG SD GL LT SB BS NG LE OS CAP SS FA AD SP',
 'throw, hard':'TS HD SS GG GL SP AD FA SB WG NW UN LE OS CAP HV',
 'vessel':'TS PS HD AK GG ST GL SB LE SP YT OS CL CU UN CAP TA',
 'vessel, hard':'HD TS SS PS AK GG GL SP LE OS AD UN TA CAP FA YT SB',
 'mix':'HD SS TS GG FA GL HV AD SP NW UN TA OS CAP LE'}
PL={}
for n,q in TOD.items(): PL['today, '+n]=(o.buy(q.split(),o.N_),today)
for n,q in NEW.items(): PL['new, '+n]=(buy(q),make)
if OPT.get('bare'): PL['form only']=({T:([],0) for T in XP},make); PL['form only, +3']=({T:([],0) for T in XP},today)
SH_=[9,.4,0] if not 'bold' in OPT else [OPT['bold']]
ALL={}
for n,(pl,f) in PL.items():
    for k in SH_:
        def mk(T,pl=pl,f=f,k=k):
            m=f(set(pl[T][0]),T); m['gem']['bold']=k; return m
        ALL[n,k]=f'{n}|{k}'; b.BUILDS[f'{n}|{k}']=mk; b.HOME[f'{n}|{k}']='Diamond Soul'
if __name__=='__main__':
    if 'graph' in sys.argv:
        for n,(t,s) in N_.items(): print(n,t,*sorted(s))
        heap,seen=[(FORM,())],set()
        while heap:
            c,g=heapq.heappop(heap)
            if g in seen: continue
            seen.add(g)
            if 'CAP' in g: print('cheapest',c,*g,'| whole',FORM+sum(map(cost,N_)),'| nodes',len(N_)); break
            if len(g)>8: continue
            for n in N_:
                if n not in g and ok(n,set(g)): heapq.heappush(heap,(c+cost(n),tuple(sorted(g+(n,)))))
        sys.exit()
    if 'plans' in sys.argv:
        for n,(pl,_) in PL.items(): [print(f'{n:24s}',T,'left',pl[T][1],*pl[T][0]) for T in XP]
        sys.exit()
    N=next((int(a) for a in sys.argv[1:] if a.isdigit()),300); tiers=[int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')),'12345')]
    only=next((a[1:] for a in sys.argv if a[0]=='@'),''); names=(['Bare engine','Sword Law'] if not only else [])+[n for n in PL if only in n]; F=dict(party=b.MIXED,alone=ds.SOLO)
    jobs=[(m,T,e,n,N) for m in F for T in tiers for n in names for e in F[m]]
    jobs=[(m,T,e,x,N) for m,T,e,n,N in jobs for x in ([n] if n not in PL else [ALL[n,k] for k in SH_])]
    W=lambda m,T,n: max(st.mean(won[m,T,e,x,N] for e in F[m]) for x in ([n] if n not in PL else [ALL[n,k] for k in SH_]))
    with Pool() as pool: won=dict(zip(jobs,pool.map(p.cell,jobs,2)))
    print(f'{"wins in 100":26s}'+''.join(f'{m[:5]+str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:25]:26s}'+''.join(f'{100*W(m,T,n):8.1f}' for m in F for T in tiers),flush=True)
