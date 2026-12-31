"""Empty Palms as one palm and many, against the branches it had until 31 December 2026, for the same XP (see same_xp.py).

python3 tools/combat-sim/empty_palms_hands.py N [t=12345] [plans]

Not played: pushes, movement, cover, flyers, being Prone and the capstone.
"""
from same_xp import *
KEY = {'VANQ', 'OPEN', 'TURN'}
cap = lambda g: len(g & KEY) >= 2
N_ = dict(NW=(1,''), WI=(1,''), LP=(1,''), MM=(1,''), BE=(1,''), PA=(1,''),
  KJ=(2,'NW'), EL=(2,'NW|WI'), RE=(2,'WI|LP'), PR=(2,'WI|LP'), GP=(2,'MM+BE'), OV=(2,'BE+PA'),
  FE=(3,'KJ'), TM=(3,'KJ|EL'), BF=(3,'EL|RE'), EM=(3,'RE|PR'), HA=(3,'GP+OV'),
  VANQ=(4,'FE|TM|BF|EM'), TURN=(4,'EM'), OPEN=(4,'HA|EM'), CAP=(5,cap))
O_ = dict(NW=(1,''), LN=(1,''), KJ=(2,'NW'), NS=(2,'NW|LN'), PE=(2,'NW'), EL=(2,'NW'), FH=(3,'KJ|TF'), AK=(3,'KJ'), BF=(3,'NS|RE'), TM=(3,'PE|EL'), VANQ=(4,'BF|TM'),
  BE=(1,''), PA=(1,''), MM=(1,''), GP=(2,'BE|MM'), OV=(2,'BE'), RB=(2,'BE'), RA=(2,'BE|PA'), HA=(3,'GP'), OX=(3,'MM+GP'), CO=(3,'OV'), OPEN=(4,'HA|OX|CO'),
  WI=(1,''), PR=(1,''), LP=(1,''), SW=(1,''), RE=(2,'WI'), DE=(2,'WI'), SL=(2,'WI'), TF=(2,'LP'), GG=(2,'LP'), EM=(3,'RE+KJ'), TB=(3,'RE'), TURN=(4,'FH|EM'), NB=(4,'TURN'), CAP=(5,cap))
def make(g, T, new):
    h = lambda n, t=0: n in g and T >= t
    m, q = {}, dict(n=1 + (T >= 4), dmg=2, again=h('NW'), great=False, all=False, many=h('TM'), boom=h('VANQ'), chain=h('EL'), bodies=int(h('FE') if new else h('PE')))
    if h('BE') if new else h('LN'): m['unseen'] = 'far'
    if h('KJ'): m['knee'] = 'new' if (T >= 3 if new else h('AK')) else 'old'
    if h('BF'): m.update(pen=0, st_pen=9, strike_st='Vulnerable', st_cost=1)
    if h('MM'): m['big'] = max(2, T) if (T >= 3 if new else h('OX')) else 2
    if h('GP'): q.update(great=True, sure=1, plus=2)
    if h('HA'): q.update(print='tier', great='always')
    if h('WI'): m['first_boon'] = 1
    if h('WI', int(OPT.get('lec', 3))) if new else h('SL'): m['lecture'] = 9 if new or h('DE') else 1
    if h('PR'): m['prayer'] = 2
    if h('LP'): m.update(parry=3 if (T >= 2 if new else h('TF')) else 4, parry_p=.6, parry_cost=1)
    if h('RE'): m.update(restrain=1, restrain_n=1)
    if h('RE', 3) if new else h('TB'): m['mercy'] = 'bloodied'
    if h('TURN'): m.update(turn_point=2 if (T >= 5 if new else h('NB')) else 1, turn_cost=3)
    return dict(m, palm=q)
NEW = {'left: many': 'NW LP EL WI KJ TM BF VANQ FE RE EM TURN CAP MM BE GP PA',
 'right: one great palm': 'MM BE GP PA OV HA LP OPEN WI RE EM TURN CAP NW EL',
 'middle: calm': 'LP WI RE NW PR EM TURN BF VANQ CAP EL TM MM BE GP',
 'calm, then great': 'LP WI RE MM BE EM OPEN GP TURN CAP PA OV HA NW EL',
 'many and one': 'NW MM BE GP EL BF PA OV HA OPEN VANQ CAP LP WI'}
OLD = {'now, Many Palms': 'NW LN EL PE BF TM VANQ LP TF KJ WI RE EM TURN CAP',
 'now, Great Palm': 'MM BE GP LP HA OX OPEN TF WI RE NW KJ EM TURN CAP',
 'now, Trigram': 'LP WI PR RE TF SL TB NW KJ EM TURN BF VANQ NB CAP',
 'now, best mix': 'LP WI MM TF RE SL GP HA OX NW KJ EM TURN OPEN CAP NB'}
PL = {n: (buy(o.split(), N_, KEY), True) for n, o in NEW.items()} | {n: (buy(o.split(), O_, KEY), False) for n, o in OLD.items()}
run('Empty Palms', PL, make)
if __name__ == '__main__': main(PL)
