"""Demon Flips the Cart as one climbing fire, against the branches it had until 31 December 2026, for the same XP, in demon.py's fights.

python3 tools/combat-sim/demon_fire.py N [t=12345] [plans]

Not played: Steam Cloud, Last Meal's own explosion, the capstone.
"""
import statistics as st, sys
import demon as d
XP = {1: 12, 2: 20, 3: 37, 4: 55, 5: 76}
KEY = {'SHIP', 'SHO', 'LM'}
N_ = dict(OF=(1,''), BB=(1,''), EAT=(1,''), SB=(1,''), SW=(1,''), HM=(2,'OF BB'), OX=(2,'BB EAT'), CL=(2,'EAT SB'), HOT=(2,'SB'), EB=(2,'SW'),
  BO=(3,'HM'), MM=(3,'HM OX'), DM=(3,'OX CL'), SC=(3,'CL HOT'), FB=(3,'EB'), SHIP=(4,'BO MM'), SHO=(4,'DM SC'), LM=(4,'FB'), CAP=(5,''))
FULL = dict(OF='One Finger', BB='By the Belt', EAT='Eat Like Three', SB='Steaming Body', SW='Burning Sweat', HM='Hurl a Man', OX='Ox in the Arms', CL='Clog the Bridge', HOT='Hot to Touch', EB='Empty Belly',
  BO='House-Sized Boulder', MM='Man Into Men', DM='Dead Men and Horses', SC='Steam Cloud', FB='Fire in the Belly', SHIP='Throw the Ship', SHO='Shoulder It', LM='Last Meal', CAP='Capstone',
  PW='Pick Up the Wall', TD='Tear Down the House', LS='Landslide', LB='Load Bearer', HH='Heat Haze', SD='Shut the Damper', IB='Immovable Bulk', BM='Burn the Miss', ST='Share the Table',
  BL='Burning Blood', LO='Let It Out', RF='Red Flush', SCA='Scalding Sweat', CF='Crimson Flush', BF='Breath Like a Forge', ER='Embers Remain')
O_ = dict(OF=(1,''), BB=(1,''), HM=(2,'OF BB'), PW=(2,'OF'), OX=(2,'OF BB'), BO=(3,'HM PW'), TD=(3,'PW OX'), MM=(3,'HM'), SHIP=(4,'BO MM TD'), LS=(4,'SHIP'),
  SB=(1,''), LB=(1,''), EAT=(1,''), CL=(2,'SB LB'), HOT=(2,'SB'), HH=(2,'SB'), SD=(2,'EAT'), DM=(3,'CL'), IB=(3,'CL'), BM=(3,'CL HOT'), ST=(3,'SD'), SHO=(4,'DM IB ST'),
  SW=(1,''), BL=(1,''), EB=(2,'SW BL'), LO=(2,'SW BL'), RF=(2,'SW BL'), SCA=(2,'SW'), SC=(3,'RF LO'), FB=(3,'EB'), CF=(3,'RF'), BF=(3,'SCA'), LM=(4,'SC FB CF'), ER=(4,'LM'), CAP=(5,''))
FOLD = dict(OF=[(2,'PW')], EAT=[(3,'ST')], SB=[(2,'HH')], SW=[(1,'BL'),(2,'SCA')], CL=[(2,'LB'),(3,'IB')], HOT=[(3,'BM')], EB=[(2,'RF')], FB=[(3,'CF'),(3,'LO')], BO=[(3,'TD')], SHIP=[(4,'LS')], LM=[(4,'ER')])
def buy(order, G):
    ok = lambda n, g: len(g & KEY) >= 2 if n == 'CAP' else not G[n][1] or bool(g & set(G[n][1].split()))
    cost = lambda n: G[n][0] + 2 + 2 * (n in KEY); order, got, spent, out = order.split(), [], 6, {}
    for T in XP:
        while True:
            n = next((n for n in order if n not in got and G[n][0] <= T and ok(n, set(got))), None)
            if n is None or spent + cost(n) > XP[T]: break
            got.append(n); spent += cost(n)
        out[T] = (list(got), XP[T] - spent)
    return out
NEW = {'left, now': 'OF EAT HM OX BO MM SHIP BB CL DM SHO CAP SB HOT SC',
 'middle, now': 'SB EAT CL HOT DM SC SHO BB OX MM SHIP CAP OF HM BO',
 'right, now': 'SW EAT EB OX FB BB MM LM DM SHO CAP HM SHIP SB HOT',
 'throw and hold, now': 'BB EAT OX HM DM MM SHIP SHO CAP SB HOT CL OF BO'}
OLD = {'Lift the Cart, before': 'OF EAT HM OX BO MM TD SHIP BB SB CL DM SHO CAP PW',
 'Hold the Bridge, before': 'SB EAT CL HH DM BM IB SHO OF OX HM MM SHIP CAP HOT',
 'Last Meal, before': 'SW BL EB LO OX BB FB RF CF LM SCA HM MM SHIP CAP SB',
 'throw and hold, before': 'BB EAT OX HM MM SB CL DM SHIP SHO CAP HOT HH'}
PL = {n: (buy(o, N_), True) for n, o in NEW.items()} | {n: (buy(o, O_), False) for n, o in OLD.items()}
def make(u, era, build, T, mods):
    pl, new = PL[build]
    ks = set(pl[T][0])
    if new: ks |= {x for k in list(ks) for t, x in FOLD.get(k, []) if T >= t}
    empty = 'EB' in ks and build in ('right, now', 'Last Meal, before')
    u.demon, u.era = {FULL[k] for k in ks}, 'new'
    u.k = dict(fire=3, fuel=0 if empty else 4, meals=0 if empty else 3)
    u.fuel, u.meals, u.lit_fire, u.empty_plan = u.k['fuel'], u.k['meals'], False, empty
    if 'One Finger' in u.demon and T >= 3: u.reach = max(u.reach, 2 if 'Pick Up the Wall' in u.demon else 1)
    u.heap, u.grip, u.doomed, u.stand, u.ate = 0, None, False, False, False
    return u
d.make = make
if __name__ == '__main__':
    if 'plans' in sys.argv:
        for n, (pl, _) in PL.items(): [print(f'{n:24s}', T, 'left, now', pl[T][1], *pl[T][0]) for T in XP]
        sys.exit()
    N = next((int(a) for a in sys.argv[1:] if a.isdigit()), 800); tiers = [int(x) for x in next((a[2:] for a in sys.argv if a.startswith('t=')), '12345')]
    print('wins in 100, in a party  |  alone')
    res = d.run([f'new:{n}' for n in PL], N, ['party', 'solo'], tiers)
    for x in ['', *[f'new:{n}' for n in PL]]:
        print(f'{x[4:] or "no style":26s}' + '  |'.join(''.join(f'{100*st.mean(r[0] for r in res[m, T, x]):7.1f}' for T in tiers) for m in ('party', 'solo')))
