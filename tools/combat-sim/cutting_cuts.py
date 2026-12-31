"""The Art of Cutting as straight cuts that cross (rows of 3, 4, 5, 4, 3, 4, 3, 4, then three keystones), by route, against its three branches of the day before and Sword Law, for the same XP.

python3 tools/combat-sim/cutting_cuts.py N [hard] [plans] [form=1]   form=1: First Cut ignores 1 Armor, not 2

Not played: movement, reach, control (Cut the Thread, the Severance gambits), interrupts from the tree, the capstone.
"""
import sys
import statistics as st
from multiprocessing import Pool
import builds as b
A=sys.argv[1:]; N=int(A[0]); hard='hard' in A; FORM=1 if 'form=1' in A else 2; sys.argv=[sys.argv[0]]
import sword_swings as s, pilgrim as p, diamond_soul as ds
b.TWICE[0]=10
ROWS=[['CL','HS','FS'],['EI','BR','UF','CT'],['AN','RY','TS','SR','UN'],['TG','RS','AI','DL'],['GM','ND','CM'],['SG','CB','AG','TE'],['AB','SH','OS'],['LC','BM','CW','SP'],['ME','IM','SF']]
T=[1,1,2,2,3,3,3,3,4]; KEY={'ME','IM','SF'}
TI={n:T[i] for i,r in enumerate(ROWS) for n in r}; TI['CAP']=5; TI['US']=4
NEED={n:set() for n in TI}
for a,c in zip(ROWS,ROWS[1:]):
    for k,n in enumerate(a):
        for w in (-1,1):
            q=k+(w+len(c)-len(a))//2
            if 0<=q<len(c) and n+c[q] not in ('RSGM','AIND'): NEED[c[q]].add(n)
NEED['US']={'ME'}
ok=lambda n,g: len(KEY&g)>=2 if n=='CAP' else not NEED[n] or bool(NEED[n]&g)
def buy(order):
    got,sp,out=[],6,{}
    for t in s.XP:
        while True:
            n=next((n for n in order if n not in got and TI[n]<=t and ok(n,set(got))),None)
            if n is None: break
            c=TI[n]+2+2*(n in KEY)
            if sp+c>s.XP[t]: break
            got.append(n); sp+=c
        out[t]=list(got)
    return out
PL={'left edge':'CL EI AN TG GM SG AB LC ME US CB RY BR BM IM CAP',
 'left middle':'CL EI RY TG GM SG CB AB BM ME US LC BR AN IM CAP',
 'steps':'HS CL EI UF TS AI RY CM AG SH AN BM IM ME CAP TG GM US',
 'right':'FS CT CL EI UN DL SR CM TE OS AN SP SF CW IM CAP TG GM'}
def mod(g,t,**o):
    h=lambda n:n in g
    m=dict(pen=o.get('form',2)+(t>=4 and h('EI')))
    if h('CL') or h('AB'): m['line']=2 if h('CL') and h('AB') else 1
    if h('BR'): m['draw_cut']=True
    if h('AN') or h('RY'): m['declared']=(t+1)//2*h('AN')+h('RY')
    if h('TG'): m['under']=2+h('GM')
    if h('SG'): m['press_aim']=4
    if h('ME') : m['cut_twice']=True if h('US') else 'crit'
    if h('LC'): m['life_cut']=True
    return m
V=[]
for n,o in PL.items():
    pl=buy(o.split())
    if 'plans' in A: print(n,*[(t,' '.join(x)) for t,x in pl.items()],sep='\n  ')
    b.BUILDS['x '+n]=lambda t,pl=pl: mod(set(pl[t]),t,form=FORM); b.HOME['x '+n]='The Art of Cutting'; V.append('x '+n)
V=['Cutting, branches']+V+['weave 1+2','weave 2+3','weave 3+4','weave 4+5']
F=dict(party=b.MIXED,alone=ds.SOLO)
if hard:
    b.MIXED=F['party']={'Four elites':[('elite',0)]*4+[('std',0)]*3,'A Legend and two elites':[('legend',0),('elite',0),('elite',0),('std',0)]}
    ds.SOLO=F['alone']={'Elite and one more':[('elite',0),('std',0)],'Two elites':[('elite',0)]*2}
tiers=[4,5] if hard else [1,2,3,4,5]
if __name__=='__main__':
    jobs=[(m,t,e,n,N) for m in F for t in tiers for n in V for e in F[m]]
    with Pool() as pool: won=dict(zip(jobs,pool.map(p.cell,jobs,2)))
    print(' '*20,*(f'{m[0]}{t:<4}' for m in F for t in tiers))
    for n in V: print(f'{n:20s}',*(f'{100*st.mean(won[m,t,e,n,N] for e in F[m]):5.0f}' for m in F for t in tiers))
