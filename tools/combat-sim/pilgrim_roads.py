"""Pilgrim Fist's uneven roads (30 December 2026): each road by itself, then the strongest things together.

One fighter, in a party and alone, in the same fights as pilgrim.py. Keystones add nothing to the Form.

Run: python3 pilgrim_roads.py [N] [t=345]      (2,000 fights a cell and one Tier: about 40 seconds)
Not played: bands and moving, Prone, Off the Beat, Shared Wager, healing between fights, Halo 6, the capstone.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import diamond_soul as ds
import pilgrim as p

NODES = {**p.NEW, 'Get Back Up': {'road.up': 4, 'road.up_flame': 3}, 'Master': {'lesson.noscale': True}, 'Chorus': {'song.chorus': 2}, 'Walking Staff': {'def': 1},
         'Marching Song': {'song.own_def': 1, 'song.hymn': 2, 'song.flame': 0, 'song.cost': 1}, 'Gone by Morning': {'road.gone': 3}, 'Every Mile': {'road.blow': 5, 'road.per_mile': 3}}
SONG = 'Marching Song,Road Songs;Steady Beat'
WAY = 'Walking Staff;Second Wind,Bad Roads;Walk It Off;Get Back Up'
STEEP = 'Thank You;Studied;Silent Monk;Master'
STAFF = 'Walking Staff,Road Behind the Blow'
ROADS = {  # what each has by Tier I; II; III; IV. After a fifth ";", what else a Tier V fighter could add
    'Form only': '', 'Steep Path': STEEP, 'Festival Road': SONG + ';Song of Winning;Chorus', 'Funeral Road': SONG + ',Hymn;Caravan Guard;Fallen',
    'Lonely Road': ';Know the Style;;Seen That Before', 'Back Road': ';Know the Style;;Gone by Morning', 'Long Way Round': WAY, 'Staff trail': STAFF + ';;;Every Mile',
    'Long Way + staff trail': WAY + ';Road Behind the Blow,Every Mile', 'Lonely + staff trail': f';Know the Style;;Seen That Before;{STAFF},Every Mile',
    'Steep + staff trail': f'{STEEP};{STAFF},Every Mile', 'Long Way + Lonely': WAY + ';Know the Style,Seen That Before', 'Lonely + Back': ';Know the Style;;Seen That Before;Gone by Morning'}


def make(plan):
    def build(T):
        got = [n for part in plan.split(';')[:T] for n in part.split(',') if n]
        m = dict(road=dict(per=1, cap=5), lesson={})
        if 'Marching Song' in got:
            m['song'] = dict(hymn=0, beat=0, drum=0, win='', fallen=0, chorus=0, own=0)
        for n in got:
            for k, v in NODES.get(n, {}).items():
                if isinstance(v, str) and k not in ('song.win', 'song.beat', 'lesson.mimic', 'lesson.thanks'):
                    v = eval(v, dict(T=T, half=p.half))
                d, _, k2 = k.rpartition('.')
                if d:
                    m[d][k2] = v
                else:
                    m[k] = m.get(k, 0) + v
        return m
    return build


if __name__ == '__main__':
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 2000)
    tiers = [int(c) for c in next((a[2:] for a in sys.argv[1:] if a.startswith('t=')), '345')]
    for n, plan in ROADS.items():
        b.BUILDS[n], b.HOME[n] = make(plan), 'Pilgrim Fist'
    names, fights = ['Bare engine', *ROADS, 'Sword Law'], dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for T in tiers for m in fights for n in names if T == 5 or ROADS.get(n, '').count(';') < 4 for e in fights[m]]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(p.cell, jobs, 4)))
    for T in tiers:
        print(f'Tier {T}: wins in 100          party  alone')
        for n in names:
            if any(j[1] == T and j[3] == n for j in jobs):
                print(f'  {n:26s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in fights[m]):7.1f}' for m in fights), flush=True)
