"""Empty Palms as an open hand with 30 abilities, one for each bone and three keystones, against the 20 it had for a day (one palm and many), for the same XP (see same_xp.py).

python3 tools/combat-sim/empty_palms_fingers.py N [t=12345] [plans]

Not played: pushes, movement, cover, flyers, being Prone and the capstone.
"""
from same_xp import *
KEY = {'VANQ', 'OPEN', 'TURN'}
cap = lambda g: len(g & KEY) >= 2
O_ = dict(NW=(1,''), WI=(1,''), LP=(1,''), MM=(1,''), BE=(1,''), PA=(1,''),
  KJ=(2,'NW'), EL=(2,'NW|WI'), RE=(2,'WI|LP'), PR=(2,'WI|LP'), GP=(2,'MM+BE'), OV=(2,'BE+PA'),
  FE=(3,'KJ'), TM=(3,'KJ|EL'), BF=(3,'EL|RE'), EM=(3,'RE|PR'), HA=(3,'GP+OV'),
  VANQ=(4,'FE|TM|BF|EM'), TURN=(4,'EM'), OPEN=(4,'HA|EM'), CAP=(5,cap))
# one ability for each of the 27 bones in a hand, and three keystones above it. The flurry comes first, not with the Form. The wrist is three rows of three, two and three, and each finger grows from a bone of its own
WRIST = dict(FL='', BE='FL NW', WI='FL NW', PA='BE', MM='BE', NW='BE WI', LP='WI', PR='WI')
FINGERS = dict(thumb='MM GP OX HA', index='BE TP OV CO FP', middle='NW EL NS FE TM', ring='WI RE NH EM THIRD', little='LP KJ TF AK BF')
N_ = {n: (1, a.replace(' ', '|')) for n, a in WRIST.items()}
for f in FINGERS.values():
    f = f.split()
    N_ |= {n: (3 if i >= len(f) - 3 else 2, f[i]) for i, n in enumerate(f[1:])}
N_ |= dict(NH=(2, 'RE'), OPEN=(4, 'HA|FP'), VANQ=(4, 'TM'), TURN=(4, 'THIRD|BF'), CAP=(5, cap))
def make(g, T, new):
    h = lambda n, t=0: n in g and T >= t
    later = lambda n, old, t: h(n) if new else h(old, t)  # bought now, and free at a later Tier before
    m, q = {}, dict(n=(h('FL') + h('THIRD')) if new else 1 + (T >= 4), dmg=2, again=h('NW'), great=False, all=False, many=h('TM'), boom=h('VANQ'), chain=h('EL'), bodies=int(h('FE')))
    if not new and h('BE'): m['unseen'] = 'far'
    if later('AK', 'KJ', 3): m['knee'] = 'new'
    elif h('KJ'): m['knee'] = 'old'
    if h('BF'): m.update(pen=0, st_pen=9, strike_st='Vulnerable', st_cost=0 if new else 1)
    if new and h('TP'): m['edge'] = 2  # Thirty Paces
    if h('MM'): m['big'] = max(2, T) if later('OX', 'MM', 3) else 2
    if h('GP'): q.update(great=True, sure=1, plus=2)
    if h('HA'): q.update(print='tier', great='always')
    if h('WI'): m['first_boon'] = 1
    if not new and h('WI', 3): m['lecture'] = 9
    if h('PR'): m['free_prayer' if new else 'prayer'] = 2
    if h('NH'): m['calm_def'] = 1
    if new and h('OPEN'): m['open_palm'] = True
    if h('LP'): m.update(parry=(4 if h('TF') else 5) if new else 3 if T >= 2 else 4, parry_p=.6, parry_cost=1)
    if h('RE'): m.update(restrain=1, restrain_n=1)
    if later('RE', 'RE', 3): m['mercy'] = 'bloodied'
    if h('TURN'): m.update(turn_point=1 if new or T < 5 else 2, turn_cost=3)
    return dict(m, palm=q)
F = lambda *names: ' '.join(FINGERS[n][3:] for n in names)
NEW = {'thumb, then little': 'FL BE MM NW WI ' + F('thumb') + ' OPEN LP ' + F('little') + ' TURN CAP',
 'thumb and index': 'FL BE MM ' + F('thumb', 'index') + ' OPEN WI NW LP ' + F('little') + ' TURN CAP',
 'middle, then little': 'FL WI NW LP ' + F('middle') + ' VANQ ' + F('little') + ' TURN CAP ' + F('ring'),
 'little, then ring': 'FL WI LP NW ' + F('little') + ' TURN ' + F('ring', 'middle') + ' VANQ CAP',
 'ring, then middle': 'FL WI LP NW ' + F('ring') + ' TURN ' + F('middle') + ' VANQ CAP ' + F('little'),
 'index, then ring': 'FL WI LP BE NW ' + F('index') + ' OPEN ' + F('ring') + ' TURN CAP',
 'a bit of everything': 'FL WI LP NW RE EL PR BE MM KJ TF GP TP NH ' + F('ring', 'middle', 'thumb') + ' TURN VANQ OPEN CAP'}
OLD = {'before, left': 'NW LP EL WI KJ TM BF VANQ FE RE EM TURN CAP MM BE GP PA',
 'before, right': 'MM BE GP PA OV HA LP OPEN WI RE EM TURN CAP NW EL',
 'before, middle': 'LP WI RE NW PR EM TURN BF VANQ CAP EL TM MM BE GP',
 'before, calm then great': 'LP WI RE MM BE EM OPEN GP TURN CAP PA OV HA NW EL'}
PL = {n: (buy(o.split(), N_, KEY), True) for n, o in NEW.items()} | {n: (buy(o.split(), O_, KEY), False) for n, o in OLD.items()}
run('Empty Palms', PL, make)
if __name__ == '__main__': main(PL)
