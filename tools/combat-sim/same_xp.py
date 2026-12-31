"""Shared by the trees that were given a new shape: buys two trees' abilities in order, for the same XP, and fights them in
table.py's fights. pattram_oak.py, leisure_stairs.py, empty_palms_hands.py and empty_palms_fingers.py use it.

need: 'A|B+C' (A, or both B and C), or a function of what's owned. Arguments: N fights a cell, t=135 for some Tiers, @word for
some builds, plans to print what each one buys."""
import statistics as st, sys
ARGV, sys.argv = sys.argv, sys.argv[:1]
from multiprocessing import Pool
import builds as b, pilgrim as p, diamond_soul as ds
sys.argv = ARGV
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
OPT = dict(a.split('=') for a in sys.argv[1:] if '=' in a and a[0] != 't')
def ok(need, got):
    if callable(need): return need(got)
    return not need or any(all(x in got for x in alt.split('+')) for alt in need.split('|'))
def buy(order, G, KEY):
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); got, spent, out = [], 3, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(G[n][1], set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
def run(home, PL, make):
    for n, (pl, new) in PL.items():
        b.BUILDS[n] = lambda T, pl=pl, new=new: make(set(pl[T][0]), T, new); b.HOME[n] = home
def main(PL):
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:22s}', T, 'left', pl[T][1], *pl[T][0]) for T in XP]
        return
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 600); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    only = next((a[1:] for a in sys.argv if a[0] == '@'), '')
    names = ['Bare engine', 'Sword Law', *[n for n in PL if only in n]]; F = dict(party=b.MIXED, alone=ds.SOLO)
    jobs = [(m, T, e, n, N) for m in F for T in tiers for n in names for e in F[m]]
    with Pool() as pool: won = dict(zip(jobs, pool.map(p.cell, jobs, 2)))
    print(f'{"wins in 100":23s}' + ''.join(f'{m[:5] + str(T):>8s}' for m in F for T in tiers))
    for n in names: print(f'{n[:22]:23s}' + ''.join(f'{100 * st.mean(won[m, T, e, n, N] for e in F[m]):8.1f}' for m in F for T in tiers), flush=True)
