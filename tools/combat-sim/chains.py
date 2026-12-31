"""Fierce Horse Soul as three chains: the cheapest way to the fist, bought out of the main style's XP.
python3 chains.py N [tiers] [party|alone|legend] [how many of the last variants]. One chain costs 6, 10, 15, 21 and 28 XP by Tier V, about one Tier of a main style.
"""
import sys, statistics as st
from multiprocessing import Pool
import fierce_horse as f, builds as b
f.LAG.update({1: 0, 2: 1, 3: 1, 4: 1, 5: 1})
A = f.after
def dip(T, **k): return A(T, **dict(dict(chase=None, pin=False, harm=None, take=False, mend=False, hard=False, bridle=False), **k))
f.VARIANTS.update({
 'the Chase, then the fist': lambda T: dip(T, near='never', chase=(True if T == 2 else 'take') if T >= 2 else None, **{'from': 0}),
 'the Arrest, then the fist': lambda T: dip(T, near='never', pin='press', harm='bloodied' if T >= 2 else None, take=T >= 3, **{'from': 0}),
 'the Breath, then the fist': lambda T: dip(T, hard=T >= 2, mend=T >= 3),
 'the Breath, the bridle, then the fist': lambda T: dip(T, hard=T >= 2, mend=T >= 4, bridle=T >= 3),
 'the same, bridle for 2 Flame': lambda T: dip(T, hard=T >= 2, mend=T >= 4, bridle=T >= 3, bridle_cost=2)})
# the gate (playtest.md, "Fierce Horse Soul as a gate"): the cheapest way up each pillar, with whatever the lintel gives
def gate(T, **k): return dip(T, **dict(dict(guard=True, vow=True), **k))
f.VARIANTS.update({
 'Stand in the Gate, then the fist': lambda T: gate(T, near='never', chase=(True if T == 2 else 'take') if T >= 2 else None, **{'from': 0}),
 'Stand in the Gate, then Shut the Gate': lambda T: gate(T, near='never', chase=(True if T == 2 else 'take') if T >= 2 else None, fist=False, shut=T >= 4),
 'the Gate and the bridle, both Tier IV': lambda T: gate(T, near='never', chase=(True if T == 2 else 'take') if T >= 2 else None, bridle=T >= 4, shut=T >= 4, **{'from': 0}),
 'the Hand and the bridle, then the fist': lambda T: gate(T, near='never', pin='press', harm='bloodied' if T >= 2 else None, bridle=T >= 3, **{'from': 0}),
 'the Breath, then the fist, as a gate': lambda T: gate(T, hard=T >= 2, mend=T >= 3),
 'the Breath, then Shut the Gate': lambda T: gate(T, hard=T >= 2, mend=T >= 3, fist=False, shut=T >= 4),
 'the Breath, then both': lambda T: gate(T, hard=T >= 2, mend=T >= 3, shut=T >= 4)})
N = int(sys.argv[1]); tiers = [int(t) for t in (sys.argv[2] if len(sys.argv) > 2 else '12345')]; how = sys.argv[3] if len(sys.argv) > 3 else 'party'
V = [None, *list(f.VARIANTS)[-(int(sys.argv[4]) if len(sys.argv) > 4 else 5):]]
if __name__ == '__main__':
    E = {'party': list(b.MIXED), 'alone': list(f.SOLO), 'legend': ['Legend']}[how]
    jobs = [(T, e, (s, v, 'swap'), N, how) for T in tiers for s in f.MAIN if s != 'No style' for v in V for e in E]
    with Pool() as p: won = dict(zip(jobs, p.map(f.cell, jobs, 2)))
    print(f'{how:30s}' + ''.join(f'{t:>7d}' for t in tiers))
    for v in V: print(f"{v or 'main style only':30s}" + ''.join(f"{100*st.mean(won[T, e, (s, v, 'swap'), N, how] for s in f.MAIN if s != 'No style' for e in E):7.1f}" for T in tiers), flush=True)
