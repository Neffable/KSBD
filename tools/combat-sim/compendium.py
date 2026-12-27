"""Sample encounters from the enemy compendium (docs/rules/compendium/encounters.md).

Reads every stat block from docs/rules/compendium/*.md and the samples on
docs/rules/foes.md, so the pages stay the single source of the numbers, then
runs each sample encounter in the bare engine from sim.py: four player
characters, one per Path, against the foes as written. Foe moves, Signatures
and phases are left out, as they are in sim.py, so results are a floor for the
party and a ceiling for the foes' danger only as far as numbers go.

Run: python3 tools/combat-sim/compendium.py           (all encounters)
     python3 tools/combat-sim/compendium.py check     (parse every block, list problems)
"""
import os
import random
import re
import statistics as st
import sys

import sim
from sim import C, TUNED, pc, PATHS, fight

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'rules')
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}
TYPE = re.compile(r'(?:Tier (I|II|III|IV|V)|counts as Tier (VI)\)?) (mob|standard|elite|Legend)')
STATS = re.compile(r'Def (\d+), Guard (\d+), To hit \+\d+, Damage \+(\d+), Armor (\d+), '
                   r'(?:HP \(?(\d+)(?: × player characters)?|threshold (\d+), (\d+) bodies)')


# The blocks print what a foe fights with (foes.md, December 2026): half more HP than the bare engine was
# tuned on, sim.FOE_BONUS x Tier more damage and a quarter more bodies. The bare fights here, and table.py, start from
# the old numbers. table.py adds the rest back, with +Tier to hit (RULES, foe_*), so old results still compare.
def bare(hp): return round(hp / 1.5)
def bare_edge(edge, T): return edge - sim.FOE_BONUS * T
def bare_bodies(n): return round(n / 1.25)


def load():
    """Return {name: dict(T, kind, Def, Guard, Edge, Armor, HP, thr, bodies)}."""
    foes = {}
    pages = [os.path.join(ROOT, 'foes.md')]
    cdir = os.path.join(ROOT, 'compendium')
    pages += sorted(os.path.join(cdir, p) for p in os.listdir(cdir) if p.endswith('.md'))
    for path in pages:
        name = None
        for line in open(path, encoding='utf-8'):
            if line.startswith('### '):
                name = line[4:].strip()
                continue
            m = re.match(r'\*\*(.+?)\*\* \*\((.+?)\)\*\. (.*)', line)  # foes.md style
            if m:
                name, head, rest = m.groups()
                line = head + ' ' + rest
            t, s = TYPE.search(line), STATS.search(line)
            if name and t and s:
                T = ROMAN[t.group(1) or t.group(2)]
                foes[name] = dict(T=T, kind=t.group(3), Def=int(s.group(1)), Guard=int(s.group(2)),
                                  Edge=bare_edge(int(s.group(3)), T), Armor=int(s.group(4)),
                                  HP=bare(int(s.group(5) or 0)), thr=int(s.group(6) or 0),
                                  bodies=bare_bodies(int(s.group(7) or 0)))
                name = None
    return foes


# Foes whose block says they leave the fight once bloodied: for the party,
# that's half their HP to get through.
QUITS = {'KILL BOSS'}


def make(f, players, name=''):
    k = f['kind']
    if k == 'mob':
        c = C('mob', 'foe', f['T'], f['Def'], 0, f['Armor'], f['Guard'], f['Edge'], 0, mob=f['bodies'])
        c.thr = f['thr']
        return c
    flame = {'standard': f['T'] - 1, 'elite': f['T'], 'Legend': f['T'] + 1}[k]
    hp = f['HP'] * (players if k == 'Legend' else 1)
    if name in QUITS:
        hp = (hp + 1) // 2
    turns = {'standard': 1, 'elite': 2, 'Legend': players}[k]
    return C(k, 'foe', f['T'], f['Def'], hp, f['Armor'], f['Guard'], f['Edge'], flame, turns=turns)


def to_scale(f):
    """A Seven brought to the scale: counts as Tier V, Guard 9."""
    return dict(f, T=5, Guard=9)


# (label, party Tier, budget note, [(foe name, count)], modifier)
ENCOUNTERS = [
    ('Toll on the Broken Bridge', 1, 'Standard 6', [('King of the Broken Bridge', 1), ('Axe Gang', 1), ('Canallan', 3)]),
    ('Night in the Hollows', 1, 'Hard 7', [("Butchers' Guild legion", 2), ('Gutternight pushers', 1), ('Gossip dog', 2)]),
    ("Praman Nand's daughters", 1, 'Hard 7', [('Sweetie Pie and Honey Bunch', 2), ('Devil gang bruiser', 1), ('Rog', 1), ('Guild thugs', 1)]),
    ("Devils' night out", 2, 'Standard 6', [('Red devil war-band', 1), ('Red war devil', 3), ('Blue imp', 1), ('Market cutpurses', 1)]),
    ("Oscar's betrayal", 2, 'Hard 7', [('Oscar (Dhuutholmel)', 1), ('Red devil war-band', 1), ('Red war devil', 1), ('Hunter School killer', 1), ('Ssyleth assassin', 1)]),
    ('Raid on the Golden Pearl', 2, 'Deadly 7', [('Omun Vash', 1), ('KILL BOSS', 1), ('Pale cacodaemon gang', 1)]),
    ('The Prison of Air', 3, 'Standard 6', [('Prison of Air ambushers', 1), ('Chain-blade priest', 3), ('Priests of the Count', 1)]),
    ('The Pursuers catch up', 3, 'Hard 6.5', [('Layla Brimstone', 1), ('Eris-Lo Kai', 1), ('Blue Bellied Meng and Red Tusked Saar', 2), ('Krismayana', 1), ('Crimson Lamb mercenaries', 1)]),
    ('Fire over Hell 71', 3, 'Deadly 7.75', [('Praman Nand', 1), ('Sweetie Pie and Honey Bunch', 2), ('Red war devil', 1), ('Guild thugs', 1)]),
    ("Thorn on the King's Road", 4, 'Standard 6', [('Thorn lance', 1), ('Thorn outrider', 2), ('Void-drift devils', 1), ('Thorn Knight captain', 1)]),
    ("The satrap's court", 4, 'Hard 5', [('Imperial satrap', 1), ('Ring of Power champion', 2), ('Imperial legion', 1)]),
    ('The vault of Ynamon', 4, 'Deadly 7.5', [('000001', 1), ('Chain-blade priest', 2), ('Priests of the Count', 1)]),
    ('Audience with the Court', 5, 'Standard 5', [("Judge of the Heretic's Court", 2), ('Armour-bound devil', 1), ('Gilded devil broker', 1), ('Red devil war-band', 1)]),
    ("The Republic's last guard", 5, 'Hard 7', [("Star Emperor's emissary", 1), ('Imperial satrap', 2), ('Imperial legion', 2), ('Celestial Guard', 1)]),
    ('Tea with Juggernaut Star', 5, 'Deadly 7.5', [('6 Juggernaut Star', 1), ('Thorn lance', 1), ('Thorn outrider', 4)]),
]
SEVEN = ['Mottom', 'Mammon', 'Incubus', 'Solomon David', 'Jagganoth', 'Gog-Agog']


def run(T, enc, foes, N=2000, mod=None, players=4):
    R, W, H = [], 0, []
    for _ in range(N):
        pcs = [pc(p, T, TUNED) for p in PATHS]
        fs = []
        for name, n in enc:
            f = foes[name] if mod is None else mod(foes[name])
            fs += [make(f, players, name) for _ in range(n)]
        r, w = fight(pcs, fs, TUNED)
        R.append(r); W += (w is True)
        H.append(sum(max(0, p.HP) for p in pcs) / sum(p.maxHP for p in pcs))
    return st.mean(R), W / N, st.mean(H)


def main():
    random.seed(1)
    foes = load()
    if 'check' in sys.argv:
        for name, f in sorted(foes.items(), key=lambda x: (x[1]['T'], x[0])):
            print(f"{f['T']} {f['kind']:8s} {name}")
        print(len(foes), 'stat blocks parsed')
        return
    print('Encounter                          Tier  Budget         rounds  win   party HP left')
    for label, T, budget, enc in ENCOUNTERS:
        r, w, h = run(T, enc, foes)
        print(f'{label:34s} {T:>4}  {budget:13s} {r:5.1f}  {w:4.0%}  {h:4.0%}')
    print('\nThe Seven, alone, against a Tier V party')
    for name in SEVEN:
        r1, w1, _ = run(5, [(name, 1)], foes)
        r2, w2, h2 = run(5, [(name, 1)], foes, mod=to_scale)
        print(f'{name:16s} head on: {w1:4.0%} ({r1:.1f}r)   brought to the scale: {w2:4.0%} ({r2:.1f}r, {h2:.0%} HP left)')


if __name__ == '__main__':
    main()
