"""Leisure Kicks as a staircase, against the branches it had until 31 December 2026, for the same XP (see same_xp.py).

python3 tools/combat-sim/leisure_stairs.py N [t=12345] [plans]

Not played: where people stand, being Prone, Halo and the capstone.
"""
from same_xp import *
KEY = {'RAIN', 'SHAME', 'BOTH'}
ST = 'FK IT LL FS SL TK MO SW PO TA KH DS HN DT NG RAIN SHAME BOTH CAP'.split()
TR = [1]*5 + [2]*5 + [3]*5 + [4]*3 + [5]
def need(i): return '' if i < 2 else '|'.join(ST[i-2:i])
N_ = {n: (TR[i], need(i)) for i, n in enumerate(ST)}
cap = lambda g: len(g & KEY) >= 2
O_ = dict(FK=(1,''), LT=(1,''), LL=(1,''), TK=(2,'FK'), SW=(2,'FK|LT'), KD=(2,'FK|LT'), LG=(2,'LL'), HA=(2,'LL'), KH=(3,'TK'), BF=(3,'TK'), SS=(3,'SW'), RAIN=(4,'KH|BF'), LK=(4,'RAIN'),
  IT=(1,''), FS=(1,''), SO=(1,''), MO=(2,'IT'), NE=(2,'IT'), TO=(2,'IT'), PO=(2,'IT|FS'), DS=(3,'MO|PO'), LA=(3,'MO'), DE=(3,'MO'), DT=(3,'FS'), SHAME=(4,'DS|LA'),
  HS=(1,''), SL=(1,''), ON=(2,'HS|SL'), TA=(2,'HS|SL'), WH=(3,'TA'), NW=(3,'TA'), NG=(3,'ON|TA'), BOTH=(4,'WH|NW|NG'), CAP=(5,cap))
def make(g, T, new):
    h = lambda n, t=0: n in g and T >= t
    m = dict(kick=0)
    P = dict(start=0, cap=(T + 1) // 2 + 2, tear=2, dmg=2, thrift=3, fine=h('FS'), miss=1, boon=0, kick=False, pen=False, saw=False, wipe=False, other=False)
    P['toes'] = int(h('FK') if new else h('LT'))
    P['taunt'] = h('IT')
    if h('IT', 2) if new else h('TO'): m['too_angry'] = True
    if h('IT', 2) if new else h('NE'): P['look'] = True
    if h('TK'): m['two_press'] = 'light'; P['second'] = 0
    if h('KH'): m['press_daze'] = True
    if h('MO'): P['laugh'] = True
    if h('MO', 3) if new else h('LA'): P['mockboon'] = True
    if h('DS'): P['den'] = 'contempt'
    if h('DS') if new else h('DE'): P['deeper'] = 2
    if h('SHAME'): P['shame'] = 'goad'
    if h('SL'): P['boon'] = 1
    if h('TA'): P['saw'] = True
    if h('NG'): P['bet'] = 2
    if h('NG') if new else h('WH'): P['wipe'] = True
    if h('BOTH'): P.update(pen=False, other=True)
    if h('RAIN'): P['kick'] = True
    return dict(m, pride=P)
NEW = {'feet and hands': 'FK LL SL TK SW TA KH HN NG RAIN BOTH CAP FS IT',
 'tongue and hands': 'IT FS SL MO TA DS DT NG SHAME CAP BOTH PO FK TK',
 'feet and tongue': 'IT LL FS TK MO SW PO KH DS DT RAIN SHAME CAP FK SL TA NG',
 'every other step': 'IT FS TK SW TA DS DT RAIN SHAME CAP FK SL MO KH NG BOTH',
 'two at a time (odd)': 'FK LL SL MO PO KH HN NG SHAME CAP IT TK DS TA BOTH'}
OLD = {'now, Faster': 'LT FK LL TK SW KH BF RAIN SL TA NG BOTH CAP IT TO',
 'now, Den of Sin': 'IT FS MO TO NE LA DE SHAME SL TA NG BOTH CAP DS',
 'now, Fists': 'SL IT TA ON NG WH BOTH FK TK KH RAIN CAP TO',
 'now, best mix': 'IT FK SL TO TK KH TA LA MO NG DE BOTH SHAME CAP DS'}
PL = {n: (buy(o.split(), N_, KEY), True) for n, o in NEW.items()} | {n: (buy(o.split(), O_, KEY), False) for n, o in OLD.items()}
run('Leisure Kicks', PL, make)
if __name__ == '__main__': main(PL)
