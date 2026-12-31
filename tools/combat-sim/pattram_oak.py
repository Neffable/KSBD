"""Pattram Sword Hand as an oak, against the branches it had until 31 December 2026, for the same XP (see same_xp.py).

python3 tools/combat-sim/pattram_oak.py N [t=12345] [might=3] [plans]

Not played: features, Disarming Chop, Killer's Stare, Last Strength and being Immobile.
"""
from same_xp import *
import pattram as P_
KEY = {'SIGHT', 'ROCK', 'MONKS'}
cap = lambda g: len(g & KEY) >= 2
N_ = dict(FB=(1,''), FS=(2,'FB'), KR=(3,'FS'), SIGHT=(4,'KR'), PF=(1,''), SA=(2,'PF'), CB=(3,'SA'), ROCK=(4,'CB'),
  LO=(1,''), KS=(2,'LO'), TB=(3,'KS|FS'), PT=(1,''), DC=(2,'PT'), BK=(3,'DC|SA'),
  FW=(1,''), RB=(2,'FW'), EK=(3,'RB|KS'), TV=(1,''), LS=(3,'TV|DC'), MONKS=(4,'EK|LS'), CAP=(5,cap))
O_ = dict(PF=(1,''), PT=(1,''), SA=(2,'PF'), HC=(2,'PF'), BK=(2,'SA'), DC=(2,'PF'), CB=(3,'SA|PT'), SB=(3,'SA'), SP=(3,'CB'), ROCK=(4,'CB|SB'), TP=(4,'ROCK'),
  FB=(1,''), LO=(1,''), FS=(2,'FB'), BB=(2,'FB'), TB=(2,'FB'), KS=(2,'FB'), KR=(3,'FS|BB'), SE=(3,'FS'), T3=(3,'TB'), SIGHT=(4,'KR|SE'), NO=(4,'SIGHT'),
  TV=(1,''), FW=(1,''), RB=(2,'TV|FW'), VA=(2,'TV'), LS=(3,'RB|VA'), EK=(3,'RB+FS'), PH=(3,'RB'), MONKS=(4,'LS|EK'), CAP=(5,cap))
MIGHT = int(OPT.get('might', 3))
def make(g, T, new):
    h = lambda n, t=0: n in g and T >= t
    B = lambda **k: dict(breath=k)
    p = [P_.body(MIGHT), B(n=MIGHT, dmg=6 if T >= 3 else 4, kill='last')]
    if h('PF'): p.append(dict(pen=1))
    if h('SA'): p.append(B(sunder=2 if (T >= 3 if new else h('SB')) else 1))
    if h('BK'): p.append(B(bare=2, bare_any=new))
    if h('CB'): p.append(dict(strike_st='Weakened', st_cost=2))
    if h('ROCK'): p.append(B(pierce=True, sever=T, thirty=int(T >= int(OPT.get('thirty', 5)) if new else h('TP'))))
    if h('FB'): p.append(dict(flame0=2 if (T >= 2 if new else h('BB')) else 1))
    if h('LO'): p.append(B(aim=1))
    if h('FS'): p.append(B(each='all' if (T >= 3 if new else h('SE')) else 'one'))
    if h('TB'): p.append(dict(both_hit=2 if new or h('T3') else 1))
    if h('KR'): p.append(dict(drop_flame=2))
    if h('SIGHT'): p.append(B(sight=T if (T >= 5 if new else h('NO')) else 1))
    if h('TV'): p.append(B(pain=1 if (T >= 2 if new else h('VA')) else 2))
    w = 2 * h('FW') + 2 * h('EK')
    if w: p.append(B(worn=w))
    if h('EK'): p.append(B(calm=True))
    if h('RB', 3) if new else h('PH'): p.append(dict(bloodied_aim=1))
    if h('MONKS'): p.append(B(debt=1))
    if h('CAP'): p.append(B(evil=True))
    return P_.mk({}, *p)
NEW = {'first breath, left': 'FB LO FS KS KR TB SIGHT PF SA CB ROCK CAP TV',
 'first breath, right': 'PF FB SA FS CB BK ROCK KR SIGHT CAP LO KS TB',
 'second breath': 'LO PT FB KS DC TB BK FS KR SIGHT PF SA CB ROCK CAP',
 'last breath': 'TV FW FB RB FS EK LS MONKS KR SIGHT CAP PF SA',
 'low, then last': 'FB TV LO FS KR LS MONKS SIGHT CAP FW RB EK PF SA'}
OLD = {'now, Edge': 'PF FB SA BK CB SB ROCK FS LO SE KR SIGHT CAP TP',
 'now, Killing School': 'FB LO FS TB SE KR T3 SIGHT PF NO SA CB ROCK CAP',
 'now, Low Oak': 'TV FW FB VA FS RB EK SE LS MONKS KR SIGHT CAP LO',
 'now, best mix': 'FB LO TV FS VA SE KR SIGHT TB LS MONKS NO T3 CAP PF'}
PL = {n: (buy(o.split(), N_, KEY), True) for n, o in NEW.items()} | {n: (buy(o.split(), O_, KEY), False) for n, o in OLD.items()}
run('Pattram Sword Hand', PL, make)
if __name__ == '__main__': main(PL)
