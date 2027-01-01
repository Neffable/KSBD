"""Leisure Kicks as a staircase of thirty (1 January 2027), against the one of twenty before it, for the same XP (see same_xp.py).

python3 tools/combat-sim/leisure_stairs.py N [t=12345] [plans]

Not played: pulls and pushes, Sweep's Prone, Halo, the capstone, and a foe that agrees to Kneel.
"""
from same_xp import *
KEY = {'RAIN', 'SHAME', 'BOTH'}
# thirty steps, red, violet and gold in turn; each needs one of the three below it
ST = 'FK IT WI LL FS SL SU TO BOW TK MO SAW SW KP SF LG PO OK HH DEN KN KH DES NG HN DT WH RAIN SHAME BOTH'.split()
NEW_T = {n: ([1]*9 + [2]*9 + [3]*9 + [4]*3)[i] for i, n in enumerate(ST)}
NEW_T = {n: (t, '' if i < 3 else '|'.join(ST[i-3:i])) for i, (n, t) in enumerate(NEW_T.items())} | {'CAP': (5, 'SHAME|BOTH')}
# the twenty before: each step needed one of the two below it, and two upgrades hung beside theirs
OS = 'FK IT LL FS SL TK MO SW PO TA KH DS HN DT NG RAIN SHAME BOTH'.split()
OLD_T = {n: (([1]*5 + [2]*5 + [3]*5 + [4]*3)[i], '' if i < 2 else '|'.join(OS[i-2:i])) for i, n in enumerate(OS)}
OLD_T |= {'KP': (2, 'IT'), 'LG': (2, 'LL'), 'CAP': (5, 'SHAME|BOTH')}
def make(g, T, new):
    h = lambda n: n in g
    m = dict(kick=0)
    P = dict(start=0, cap=(T + 1) // 2 + 2, tear=2, dmg=2, thrift=3, miss=1, pen=False, fine=h('FS'), boon=int(h('SL')), kick=h('RAIN'), other=h('BOTH'), taunt=h('IT'), look=h('KP'), bet=2*h('NG'))
    if h('TK'): m['two_press'] = 'light'; P['second'] = 0
    if h('KH'): m['press_daze'] = True
    if h('SHAME'): P['shame'] = 'goad'
    if new:
        P.update(start=2*h('WI'), toes=0, plus=int(h('FK')), saw=h('SAW'), wipe=h('WH'), trip=h('MO') and 'prone', swat=int(h('SF')), kneel=h('KN') and 'each', knees=h('OK'), deeper=2*h('DES'))
        if h('DEN'): P['den'] = 'contempt'
        if h('TO'): m['too_angry'] = True
    else:
        P.update(toes=int(h('FK')), saw=h('TA'), wipe=h('NG'), laugh=h('MO'))
        if h('DS'): P['den'] = 'contempt'; P['deeper'] = 2
        if h('KP'): m['too_angry'] = True
    return dict(m, pride=P)
NEW = {'red and gold': 'FK WI SL TK BOW SAW SF LG KN KH NG HN WH RAIN BOTH CAP SW OK HH FS IT',
 'violet and gold': 'IT TO WI SL BOW MO KP SF PO DEN KN DES NG DT SHAME CAP BOTH WH FS OK',
 'red and violet': 'FK IT TO TK MO KP SW PO DEN KH DES HN DT RAIN SHAME CAP FS SU',
 'a mix': 'FK IT TO TK MO KP SF PO DEN KN DES NG DT RAIN SHAME BOTH CAP WI SL KH WH'}
OLD = {'before, red and gold': 'FK LL SL TK SW KH HN NG RAIN BOTH CAP LG FS IT KP',
 'before, violet and gold': 'IT FS SL MO KP TA PO DS DT NG SHAME CAP BOTH FK TK',
 'before, red and violet': 'IT FS FK TK MO KP PO KH DS HN DT RAIN SHAME CAP LL SW',
 'before, a mix': 'IT FS SL TK MO KP TA DS DT NG RAIN SHAME BOTH CAP FK PO KH'}
PL = {n: (buy(o.split(), NEW_T, KEY), True) for n, o in NEW.items()} | {n: (buy(o.split(), OLD_T, KEY), False) for n, o in OLD.items()}
run('Leisure Kicks', PL, make)
if __name__ == '__main__': main(PL)
