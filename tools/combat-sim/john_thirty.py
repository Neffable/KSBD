"""Head of John with 31 abilities, against the 19 it had, for the same XP (see same_xp.py).

python3 tools/combat-sim/john_thirty.py N [t=12345] [plans] [@new]    python3 ... cheapest

Not played: pushes, Prone, stuns, the immunities, Ring the Skull, Go On, Hit It, Read the Heart, lost clashes, reach, the capstone.
"""
from same_xp import *
KEY = {'FBM', 'NB', 'FW', 'FLY'}
cap = lambda g: len(g & KEY) >= 2
O_ = dict(HB=(1,''), IM=(1,''), TI=(1,''), RH=(1,''), KT=(1,''), SKC=(2,'HB'), ST=(2,'HB|TI'), CS=(2,'TI|IM'), MB=(2,'IM|RH'), RS=(2,'RH|KT'), BD=(2,'KT'),
  CB=(3,'SKC|ST'), FL=(3,'ST|CS'), BW=(3,'CS|MB'), GT=(3,'MB|RS'), TM=(3,'RS|BD'), FBM=(4,'CB'), NB=(4,'FL|BW'), FW=(4,'GT|TM'), CAP=(5,cap))
N_ = dict(HF=(1,''), HB=(1,''), UH=(1,''), TI=(1,''), IM=(1,''), RH=(1,''), OE=(1,''), KT=(1,''),
  SKC=(2,'HF|HB'), TW=(2,'HB'), IB=(2,'HB'), ST=(2,'HB|UH'), BTA=(2,'UH|TI'), CS=(2,'TI|IM'), GO=(2,'IM'), MB=(2,'IM|RH'), RS=(2,'RH|OE|KT'), BD=(2,'KT'),
  SL=(3,'SKC'), CB=(3,'TW|IB'), SBL=(3,'IB|ST'), FL=(3,'ST|BTA'), SB=(3,'BTA|CS'), BW=(3,'CS|GO'), NR=(3,'MB'), GT=(3,'MB|RS'), TM=(3,'RS|BD'), GN=(3,'BD'),
  FBM=(4,'SL|CB|SBL'), NB=(4,'FL|SB|BW'), FLY=(4,'NR|GT|TM|GN'), CAP=(5,cap))
def make(g, T, new):
    h = lambda n: n in g
    m, k = dict(edge=2), dict(brow=None, lone=3, lone_guard=1, lone_pen=False)
    if new and not h('UH'): k['hard'] = False
    if h('HB'): m['pen'] = 9
    if h('CB'): m['crack'] = 'T'
    if h('ST'): k['stone'] = 'butt' if new and 'stone' not in OPT else True
    if h('TI'): k['brow'] = 2
    if h('CS'): k['scalp'] = 'hurt'
    if h('FL'): k['flat'] = True
    if h('SB') if new else h('CS') and T >= 3: k['smash'] = True
    if h('BW'): k['wall'] = True
    if h('NB'): k['last'] = True
    if h('KT'): k['shout'] = 'boon'
    if h('BD'): k['teeth'] = True
    if h('TM'): k['throw'] = True
    if h('FW'): k['gnaw'] = True  # (not weeks: that also gave half HP after a lone bite, which the rules don't)
    if h('GN'): k['gnaw'] = True
    if h('FLY'): k['flung'] = OPT.get('fly', 'half')
    return dict(m, head=k)
PL = {
 'now: hit': ('HB TI ST SKC CB FL FBM CS NB CAP', 0), 'now: stop': ('HB TI CS ST FL CB BW NB FBM CAP', 0), 'now: live on': ('HB KT BD RS TM GT FW TI ST CB FBM CAP FL', 0),
 'new: hit': ('HB UH TI ST IB CB FL TW SBL FBM SB NB CAP CS', 1), 'new: stop': ('HB UH TI CS ST SB FL CB IB NB FBM CAP BW', 1),
 'new: stop, no HB': ('UH TI CS SB ST FL BTA HB BW NB CB IB FBM CAP', 1),
 'new: live on': ('HB KT BD UH TI RS GN TM GT FLY CS SB ST FL NB CAP CB', 1), 'new: live, no HB': ('KT UH RH BD RS MB GN TM FLY TI CS SB ST FL NB CAP', 1),
 'new: hit and live': ('HB UH KT TI IB CB BD GN FLY FBM CAP ST FL', 1)}
PL = {n: (buy(o.split(), N_ if new else O_, KEY), new) for n, (o, new) in PL.items()}
run('Head of John', PL, make)
if __name__ == '__main__':
    if 'cheapest' in sys.argv:
        import heapq
        for G in (O_, N_):
            best, heap, seen = None, [(3, ())], set()
            while heap:
                c, g = heapq.heappop(heap)
                if g in seen: continue
                seen.add(g)
                if 'CAP' in g: print(c, *g, '| whole tree', 3 + sum(G[n][0] + 2 + 2 * (n in KEY) for n in G), '| nodes', len(G) - 1); break
                for n in G:
                    if n not in g and ok(G[n][1], set(g)): heapq.heappush(heap, (c + G[n][0] + 2 + 2 * (n in KEY), tuple(sorted(g + (n,)))))
        sys.exit()
    main(PL)
