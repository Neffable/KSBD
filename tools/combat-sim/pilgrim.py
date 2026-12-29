"""Pilgrim Fist, before and after the tidy-up of 29 December 2026.

One fighter, played by branch: each branch goes to its keystone before it spends anything elsewhere.
- party: with three fighters of other styles, in the three fights of `builds.py styles`.
- alone: on the Lone Hero rules, against diamond_soul.py's three fights (foes with a little more HP than usual).
Anyone can Declare, so don't compare with the older tables.

Run: python3 pilgrim.py [N] ['name;name'] [t=12345] [party] [alone]
A name is old|new:road|song|market, then any settings to change (&song.soft=2&-Studied Many Masters&+Second Wind).
Not played: bands (so the free moves, Never Stay Long and Walk in Their Rhythm), Prone, Staff Sweep, Wrong Note,
Off the Beat, Shared Wager, the capstone. Half the party counts as at Close.
"""
import statistics as st
import sys
from multiprocessing import Pool

import builds as b
import diamond_soul as ds
import sword_law  # noqa: F401

half = lambda T: (T + 1) // 2
PLANS = dict(
    road=['Road Behind the Blow,Never Stay Long', 'Second Wind,Bad Roads', 'Walk It Off,Thank You,Studied,Heal on the Road', 'Get Back Up,Last One Standing,Silent Monk',
          'Seen That Before,Master,Know the Style'],
    song=['Marching Song,Road Songs', 'Steady Beat,Hymn', 'Drum,Song of Winning,Verse,Road Behind the Blow', 'Chorus,Wrong Note,Second Wind',
          'Fallen,Walk It Off,Get Back Up,Last One Standing'],
    market=['Thank You,Useful News', 'Know the Style,Studied', 'Rhythm,Silent Monk,Seen That Before,Caravan Guard', 'Master,Road Behind the Blow,Second Wind',
            'Walk It Off,Get Back Up,Last One Standing'])
SAME = {
    'Road Behind the Blow': {'road.blow': 2}, 'Second Wind': {'road.wind': 2}, 'Bad Roads': {'armor_bloodied': 1}, 'Walk It Off': {'road.shake': True},
    'Get Back Up': {'road.up': 4, 'road.cap': 7}, 'Last One Standing': {'road.up_flame': 3}, 'Know the Style': {'lesson.know': True},
    'Silent Monk': {'lesson.pen': 3}, 'Caravan Guard': {'lesson.guard': True}, 'Master': {'lesson.noscale': True, 'lesson.miss': True}, 'Fallen': {'song.fallen': 5}}
OLD = {**SAME, 'Marching Song': {'song.hymn': 0}, 'Road Songs': {'flame0': 1}, 'Steady Beat': {'song.beat': 1}, 'Hymn': {'song.hymn': 1}, 'Drum': {'song.drum': 1},
       'Song of Winning': {'song.win': 'once'}, 'Chorus': {'song.chorus': 2, 'song.own': 1}, 'Thank You': {'lesson.thanks': 1}, 'Studied': {'lesson.hit': 1},
       'Rhythm': {'lesson.deep': True}, 'Seen That Before': {'lesson.seen': True}}
NEW = {**SAME, 'Marching Song': {'song.flame': 0, 'song.hymn': 2, 'song.own_def': 1}, 'Road Songs': {'road.start': 2}, 'Steady Beat': {'song.beat': 'walk'},
       'Hymn': {'song.soft': 'half(T) + 1', 'song.own_soft': 'half(T)'}, 'Drum': {'song.loud': 2}, 'Song of Winning': {'song.win': 'mile'},
       'Chorus': {'song.chorus': 2, 'song.own_def': 2, 'song.own_soft': 'half(T) + 1'}, 'Thank You': {'lesson.thanks': 'miles'}, 'Studied': {'lesson.kind': True},
       'Seen That Before': {'lesson.mimic': '2*T'}}


def make(name):
    base, *changes = name.split('&')
    era, way = base.split(':')

    def build(T):
        m = dict(road=dict(per=1, cap=5), lesson={})
        got = [n for part in PLANS[way][:T] for n in part.split(',') if '-' + n not in changes] + [c[1:] for c in changes if c[0] == '+']
        gives = [(OLD if era == 'old' else NEW).get(n, {}) for n in got]
        if 'Marching Song' in got:
            m['song'] = dict(hymn=0, beat=0, drum=0, win='', fallen=0, chorus=0, own=0)
        for g in gives + [dict([c.split('=', 1)]) for c in changes if '=' in c]:
            for k, v in g.items():
                if isinstance(v, str) and k not in ('song.win', 'song.beat', 'lesson.mimic', 'lesson.thanks'):
                    v = eval(v, dict(T=T, half=half))
                d, _, k2 = k.rpartition('.')
                if d and d in m:
                    m[d][k2] = v
                elif not d:
                    m[k] = m.get(k, 0) + v
        return m
    return build


def cell(job):
    b.DECLARE[0] = True
    mode, *rest = job
    if mode == 'party':
        return b.mixed_cell((*rest, False))
    return ds.cell(job)


if __name__ == '__main__':
    args = sys.argv[1:]
    N = next((int(a) for a in args if a.isdigit()), 2000)
    names = next((a.split(';') for a in args if ':' in a), [f'{e}:{w}' for w in PLANS for e in ('old', 'new')])
    tiers = [int(t) for t in next((a[2:] for a in args if a.startswith('t=')), '12345')]
    modes = [m for m in ('party', 'alone') if m in args] or ['party', 'alone']
    rivals = [r for r in ('Sword Law', 'Head of John', 'Pankrash') if 'rivals' in args]
    for n in names:
        b.BUILDS[n], b.HOME[n] = make(n), 'Pilgrim Fist'
    fights = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in modes for T in tiers for n in ['Bare engine'] + names + rivals for e in fights[m]]
    with Pool() as pool:
        won = dict(zip(jobs, pool.map(cell, jobs, 1)))
    for m in modes:
        print(f'{m + ": wins in 100":60s}' + ''.join(f'{"T" + str(T):>6s}' for T in tiers) + '  mean')
        for n in ['Bare engine'] + names + rivals:
            g = [100 * st.mean(won[m, T, e, n, N] for e in fights[m]) for T in tiers]
            print(f'{n:60s}' + ''.join(f'{x:6.1f}' for x in g) + f'{st.mean(g):6.1f}', flush=True)
