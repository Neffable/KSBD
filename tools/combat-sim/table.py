"""Table-style mock fights for the KSBD draft rules (docs/rules/simulated-playtest.md).

The other scripts here test the bare engine (sim.py), flat tree numbers
(builds.py) and the compendium's stat blocks (compendium.py). This one plays a
fight the way a table would: real parties built with the creator's rules, their
Discipline abilities, tree nodes, Halo, Signatures, Declare, clashes of wills,
interrupts, statuses, Flame and range bands, against compendium foes with their
moves. It writes a readable battle log for one fight, or runs thousands for
win rates, and counts how many choices each turn offers.

Run: python3 tools/combat-sim/table.py log <encounter> [seed]   (one fight, logged)
     python3 tools/combat-sim/table.py scale [N]                 (every encounter, both parties)
     python3 tools/combat-sim/table.py variants [N]              (rules readings compared)
     python3 tools/combat-sim/table.py list                      (encounters)

Simplifications (also listed on the playtest page):
- Range bands are one line: each creature has a band number, and two creatures
  are at Close when they share a band. A melee scrum puts most of a fight at
  one band, which is how most table fights end up anyway.
- Foe moves are read from the compendium text by keyword (Poisoned on a Strike,
  reach, Wave or Burst Signatures, phase changes, gambits) and played by a
  simple GM: press, then strike once Flame covers Guard; targets are picked at
  random among the closest. Foes get the full-party changes from foes.md
  (a quarter more HP, +Tier to hit, +3 x Tier damage); RULES has the knobs.
- A Scar is once a session; a session is taken to be about two fights, so a
  character has an unused Scar in half of their fights (RULES['scar_ready']).
- Out-of-combat effects, terrain tricks, illusions, traps and once-a-story
  powers are left out. Features of the field are off by default; RULES has
  knobs for cover (ranged characters) and Difficult ground (the foes' band).
- Clashes follow combat.md: declared before the roll, the clasher bids just
  enough to tie, which cancels the Strike with no counter (foes clash 85% of
  the time they can, as in play mode), or one more when it can afford it and a
  counter would hurt: a win's counter-Strike is the winning margin + Edge -
  Armor, only within reach.
  Rush, Guard Up, Gather, Aim and Ready are played by simple rules in
  pc_policy. Half of all fights are a session's second fight, where Halo
  starts at last fight's end - 2, capped at 5.
- Elites and Legends build Halo like the party (RULES['foe_halo']): their
  Signature is ready at Halo 6 or when bloodied, and Halo 6+ shakes
  lower-Tier characters. Standard foes and mobs don't.
"""
import os
import random
import re
import statistics as st
import sys
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'rules')
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6}

# Rules readings that the text leaves open. The defaults are the ones the
# playtest page argues for; `variants` runs the others.
RULES = dict(
    pc_interrupts='round',  # 'round': one interrupt a round (current rule); 'turn': one in every turn (old rule)
    clash=True,             # use clashes of wills at all
    clash_autohit=True,     # the winner's Strike lands without a roll
    mob_attacks=1,          # attacks a mob makes on its turn (foes.md says 1)
    signature_halo=6,       # Halo needed for a Signature (old rule: 10)
    scar=True,              # a character may take a Scar instead of falling
    scar_ready=0.5,         # chance the Scar is still unused this session (1.0 = old once-a-fight rule)
    gambits='feint',        # 'feint': Feint is the only shared gambit (current); 'all': the old list of seven
    declare='allin',        # 'allin': a Strike that wagers all your Flame is Declared (current); 'choice': old rule
    nuke_halo=6,            # Halo needed for capstones and Tier IV once-a-fight actives (0 = no gate)
    outliers='fixed',       # 'fixed': Fold Away 2 Flame, SHATTER splits, Grit Teeth mastery Tier+2,
                            #          extra Strikes skip riders; 'old': as in the first playtest
    foe_moves=True,         # foes use the moves in their stat blocks
    gm='random',            # 'random': foes hit a random nearby character; 'focus': the most hurt one in reach
    foe_hp=1.25,            # multiplier on foe HP and mob bodies (foes.md: a quarter more)
    foe_hit=0,              # flat bonus on foe attack rolls (budget tests)
    foe_hit_T=1,            # foes add Tier x this to attack rolls (foes.md: their Tier)
    foe_edge=0,             # flat bonus on foe Strike damage (budget tests)
    foe_edge_T=3,           # foes add Tier x this to Strike damage (foes.md: three times their Tier)
    foe_hit_big=0,          # extra attack bonus for elites and Legends only (budget tests)
    sheathe=True,           # The Art of Cutting's sheathe nodes (Blade at Rest, Return to the Scabbard, Cut Before the Bow)
    clash_rule='margin',    # 'margin': clash before the roll, clasher bids enough to tie (a block) or win, counter-Strike =
                            #   winning margin + Edge - Armor and only if the attacker is in the clasher's reach
                            #   (combat.md); 'old': clasher bids its whole pool, needs Flame >= Guard, counter =
                            #   all of it + Edge - Armor at any range
    rush=True,              # Rush: +1 boon on the Press, then Overextended (-2 Defense until your next turn)
    basic=True,             # Guard Up, Gather, Ready and Aim (combat.md "Holding back")
    cover_foes=0,           # cover for ranged foes against attacks from Short or further: 0 none, 1 light, 2 heavy
    cover_pcs=0,            # the same for the party's ranged characters
    difficult='',           # '' none; 'leave': the foes' band is Difficult and leaving it costs a Sprint
                            #   (current rule); 'enter': entering it costs a Sprint (old rule)
    halo_carry=True,        # half of all fights are a session's second fight: Halo starts at last fight's - 2, max 5
    shaken=True,            # Halo 6+: the first attack each round from each lower-Tier enemy takes a curse
    foe_halo=True,          # elites and Legends build Halo like heroes (foes.md); mobs and standard foes don't.
                            #   Their Signature comes ready at Halo 6+ or when bloodied, whichever is first,
                            #   and drops Halo to 0 (to 5 from 10). False: the old rule, no foe Halo
    halo_tier=False,        # proposal, not a rule: Halo 6+ counts as one Tier higher for Scale
    guard_floor=0,          # Presses can't take Guard below this ('tier': the target's Tier)
    legend_window=True,     # a status on a Legend can't be cleared before it has lasted one of the Legend's turns (foes.md)
)

HALO_END = {}  # character name -> Halo at the end of their last fight (for halo_carry)


EXTRA_STRIKES = {"Meti's Infinite Edge", 'Terrible Sight (again)'}


def fpt(T):
    return 1 if T <= 2 else 2 if T <= 4 else 3


class Log:
    def __init__(self, on=False):
        self.on = on
        self.lines = []

    def __call__(self, s):
        if self.on:
            self.lines.append(s)


LOG = Log()
STATS = defaultdict(Counter)  # per character: ability -> uses


EVENTS = Counter()


def use(u, what):
    STATS[u.name][what] += 1
    EVENTS[u.name] += 1


def verb(label, base='Strikes'):
    if label in ('Press', 'Strike'):
        return base
    return f'uses {label} on'


def roll(net, rng=random):
    r = rng.randint(1, 20)
    nat = r
    if net > 0:
        r += max(rng.randint(1, 6) for _ in range(min(net, 6)))
    elif net < 0:
        r -= max(rng.randint(1, 6) for _ in range(min(-net, 6)))
    return r, nat


class U:
    """A character or foe."""

    def __init__(self, name, side, T, Def, HP, Armor, guard, Edge, F, kind='pc', turns=1, reach=0):
        self.name, self.side, self.T = name, side, T
        self.Def, self.maxHP, self.HP, self.Armor, self.G, self.Edge = Def, HP, HP, Armor, guard, Edge
        self.F, self.kind, self.turns, self.reach = F, kind, turns, reach
        self.press = 0          # Press hits since the last Strike landed (Guard −1 each)
        self.st = {}            # status -> turns left (ticks at the end of the bearer's turn)
        self.halo = 0
        self.vig = 0
        self.vigmax = HP // 4
        self.pos = 0
        self.will = None        # Art Path Will die
        self.feats = {}
        self.once = Counter()   # once-a-fight counters
        self.bodies = None
        self.thr = 0
        self.tags = set()
        self.int_mark = None    # turn id (or round) of the last interrupt used
        self.int_left = 0       # foes: interrupts left this round
        self.clash_round = -1
        self.scar = False
        self.down = False
        self.first_strike_done = False
        self.after_drop = False
        self.attacked_me = set()
        self.noflame_first = False
        self.loadout = []
        self.phase = 1
        self.guilty = False
        self.quarry = None
        self.next_edge = 0      # Heroics: +1 Edge on the next Strike
        self.def_until_turn = 0  # temporary Defense until own next turn
        self.armor_until_turn = 0
        self.half_until_turn = False
        self.pillar = False
        self.fold_left = 0
        self.press_hits = 0
        self.held_by = None
        self.exposed_to = None  # Bad Time to Swing: Exposed to one character's next Strike
        self.patience = 0
        self.hated = None
        self.vanished = False
        self.lackeys = None

    def has(self, f):
        return f in self.feats

    def ft(self, f, default=None):
        return self.feats.get(f, default)

    @property
    def mob(self):
        return self.bodies is not None

    def alive(self):
        if self.mob:
            return self.bodies > 0 and not self.down
        return self.HP > 0 and not self.down

    def bloodied(self):
        return not self.mob and self.HP <= self.maxHP // 2

    def S(self, s):
        return self.st.get(s, 0) > 0

    def defense(self, att=None):
        d = self.Def + self.def_until_turn
        if self.has('Edge Sense'):
            d += 1
        if self.has('No Form at All') and att is not None and att.T > self.T:
            d += 1
        if self.has('Imperceptible'):
            d += 2
        if self.has('Read the Weave'):
            d += 1
        if self.has('Blood for Blood A') and self.bloodied():
            d += 1
        if self.quickened:
            d += 1
        return d

    quickened = False

    def armor(self):
        a = self.Armor + self.armor_until_turn
        if self.has('Vomit Again') and self.bloodied():
            a += 1
        return min(3, a)


def band(a, b):
    return abs(a.pos - b.pos)


def at_close(a, b):
    return a.pos == b.pos


# ---------------------------------------------------------------- the party

# Path base Defense, HP, Armor and (optional) Edge (characters.md). paths.py swaps these to test changes.
ART_WILL = 1  # the Art Path's Will die at the start of a fight
PATH_BASE = {'Iron': (6, 14, 2), 'Edge': (10, 10, 0, 1), 'Breath': (8, 14, 0), 'Art': (7, 14, 0)}


def base_pc(name, path, T, attrs, weapon='medium', armour='none', origin='Human'):
    """Numbers from Characters: Path base, Tier, Attributes and equipment."""
    d, hp, ar, *more = PATH_BASE[path]
    pe = more[0] if more else 0  # Path Edge bonus
    mi, gr, wi, pr, gu, re_ = (x - 2 for x in attrs)
    we, wh, wd = {'light': (0, 1, 0), 'medium': (1, 0, 0), 'heavy': (2, 0, -2)}[weapon]
    ag = {'none': 0, 'light': 1, 'heavy': 2}[armour]
    u = U(name, 'pc', T, d + gr + wd, hp + 4 * T + mi, ar, 2 + T + ag, T + we + pe, T - 1 + wi)
    u.path, u.origin, u.hit = path, origin, wh
    u.vigmax = u.maxHP // 4 + 2 * re_
    u.guile = gu
    if u.F < 0:
        u.F = 0
        u.noflame_first = True
    if pr >= 1:
        u.halo = 1
    if path == 'Art':
        u.will = ART_WILL
    return u


def give(u, *names, **valued):
    for n in names:
        u.feats[n] = True
    u.feats.update(valued)


def wall(T):
    """Angel of the Thorn (template): Wall of Throne, Krayu Mat."""
    u = base_pc('Ithiel', 'Iron', T, (3, 1, 2, 2, 1, 3), 'medium', 'heavy', 'Angel')
    u.disc = 'Wall of Throne'
    give(u, 'Resplendent Soul', 'Petal Shield', 'Old Shell', 'Plant the Staff', 'Judgment', 'Shield Wall',
         'Tenets', 'Holy Fire', 'Thorn', 'Piercing')
    u.loadout = ['Judgment', 'Shield Wall', 'Petal Shield']
    if T >= 3:
        give(u, 'Second Petal', 'Stiff Sadness', 'Blossoming Fire', 'Primal Movement', 'Arrest', 'Oath of Service')
        u.loadout += ['Arrest', 'Blossoming Fire']
    if T >= 5:
        give(u, 'Older Than Gods', 'Twin Soul Form', 'Made Against Giants', 'Soul Leads', 'Holy Fire Burns Deep',
             'Ten Thousand Places', 'Aguray Mat', 'What They Would Wreak', 'Shell of Ages', 'Hold the Gate',
             'Plant the Staff mastery')
        u.loadout = ['Judgment', 'Twin Soul Form', 'Petal Shield', 'Blossoming Fire', 'Aguray Mat', 'Ten Thousand Places']
    u.HP = u.maxHP = u.maxHP + T  # Old Shell
    u.vigmax = u.maxHP // 4 + 2
    return u


def cutter(T):
    """Maya-style Cutter (template): The Art of Cutting."""
    u = base_pc('Mathra', 'Edge', T, (1, 3, 2, 2, 1, 3), 'medium', 'none')
    u.disc = 'Cutter'
    give(u, 'First Cut', 'Clean Line', 'Edge of Intent', 'Half-Step', 'Draw and Cut', 'Parting Cut', 'One Cut',
         'Balanced', 'Piercing', 'Blade at Rest')
    u.loadout = ['Draw and Cut']
    if T >= 3:
        give(u, 'Through the Guard', 'All or Nothing', 'Divide the Many', 'Ahead of the Blade', 'Read the Line',
             'Cut the Arrow')
        u.loadout += ['Through the Guard']
        give(u, 'Return to the Scabbard')
        u.loadout += ['Return to the Scabbard']
    if T >= 5:
        give(u, 'Cut Before the Bow', 'Never Fully Drawn')
        give(u, 'Guard Means Nothing', "Meti's Infinite Edge", 'Unbroken Stream', 'Afterimage', 'Between Moments',
             'The Shade Cuts', 'Imperceptible', 'Bladeless Capstone', 'Still Mind', 'Edge Sense',
             'Draw and Cut mastery')
    return u


def monk(T):
    """Iron Monk brawler (template): Pankrash Circle Fighting."""
    u = base_pc('Gub', 'Breath', T, (3, 2, 1, 3, 1, 2), 'light', 'none')
    u.disc = 'Iron Monk'
    give(u, 'The Circle', "Lord Intra's Circle", 'One More Cup', 'Pankration Hold', 'Bottle to the Head',
         'Iron Body', 'Anything Is a Weapon')
    u.Armor += 2  # Iron Body, talent A
    u.loadout = ['Bottle to the Head', 'Pankration Hold']
    if T >= 3:
        give(u, 'Bottomless Cup', 'Stagger Aside', 'Artless Strike', 'Fall Down Laughing', 'Mockery', 'Drunken Stagger')
        u.loadout += ['Artless Strike', 'Mockery']
    if T >= 5:
        give(u, 'Again, Stupidly', 'Dedicated to Foolishness', 'Holy Fool', 'The Beetle Cuts the Lion', 'Loose Wrists',
             'Continuous Motion', 'Royalty Has No Steps', 'Bad Time to Swing', 'Humble', 'Hundred Fists',
             'Bottle mastery')
        u.loadout = ['Bottle to the Head', 'Artless Strike', 'Mockery', 'Hundred Fists', 'The Beetle Cuts the Lion',
                     'Royalty Has No Steps']
    return u


def whitehand(T):
    """White Hand sorcerer (template): Words of the Art, White."""
    u = base_pc('Seo', 'Art', T, (1, 2, 3, 1, 3, 2), 'light', 'none')
    u.disc = 'White Hand'
    # Words: Space (free subject), Cut, Bind, Turn, Self. Spells as named on art.md.
    give(u, 'Divided Self', 'Distance Cut', 'Blade of the Self', 'Shared Stillness', 'Like Water',
         'Blink Strike', 'Fold Away', 'Haste')
    u.loadout = ['Blink Strike', 'Haste', 'Distance Cut', 'Blade of the Self', 'Shared Stillness']
    u.reach = 1
    if T >= 3:
        # + Sight; Cut, Space and Self deepened; Discipline: Slow Time, Space Cut
        give(u, 'Seen and Struck', 'Foreseen', 'Cut deep', 'Space deep', 'Self deep', 'Slow Time', 'Space Cut')
        u.loadout = ['Blink Strike', 'Haste', 'Space Cut', 'Distance Cut', 'Slow Time', 'Blade of the Self']
        u.F += 1  # Self deepened: 1 more Flame at the start of a fight
    if T >= 5:
        # + Open, Time, Unmake, Bind deepened; Discipline: Pocket of Now, Fold Away mastery
        give(u, 'Held Instant', 'Annihilation', 'Bind deep', 'Pocket of Now', 'Fold Away mastery')
        u.loadout = ['Blink Strike', 'Haste', 'Space Cut', 'Distance Cut', 'Pocket of Now', 'Annihilation']
    return u


def knight(T):
    """Belligerent Knight (custom): Pattram Sword Hand."""
    u = base_pc('Grest', 'Iron', T, (3, 1, 2, 2, 1, 3), 'light', 'light', 'Devil')
    u.disc = 'Belligerent Knight'
    give(u, 'Sword Hand', 'Part Flesh', 'First Blood', 'Train Until You Vomit', 'Bloody Charge', 'Grit Teeth',
         'Fed by Wounds')
    u.Edge += 1
    u.F += 1
    u.HP = u.maxHP = u.maxHP + T
    u.loadout = ['Bloody Charge']
    if T >= 3:
        give(u, 'Sunder Armour', 'Two Blows, One Breath', 'A Few Serious Blows', 'Kill to Rest', 'Belligerent Oath',
             'Blood for Blood B')
        u.loadout += ['Belligerent Oath']
    if T >= 5:
        give(u, 'Cleave Bone', 'Three Blows', 'Ruined Body', 'Exhausted Killer', 'Sever Rock', 'Terrible Sight',
             'Serious Blow', 'Evil School', "Knight's Fury", 'Shrug It Off', 'Grit Teeth mastery')
        u.loadout = ['Bloody Charge', 'Belligerent Oath', 'Cleave Bone', 'Sever Rock', 'Terrible Sight', "Knight's Fury"]
    u.vigmax = u.maxHP // 4 + 2
    return u


def hunter(T):
    """Goblin shadow hunter (template): The Shadow Arts."""
    u = base_pc('Nim', 'Edge', T, (1, 3, 2, 1, 3, 2), 'light', 'light', 'Goblin')
    u.disc = 'The Hunter'
    give(u, 'Clan Initiate', 'Lizard Skin', 'Coated Edge', 'Centipede Grip', 'Unseen Blade', 'Hamstring', 'Quarry',
         'Guild Blood')
    u.Edge += 1
    u.reach = 2  # throwing knives
    u.loadout = ['Hamstring']
    if T >= 3:
        give(u, 'Slow Rot', 'Two Venoms', 'Paralysing Dose', 'Mark the Quarry', "Hunter's Patience", 'Pack')
        u.loadout += ['Paralysing Dose', 'Pack']
    if T >= 5:
        give(u, 'Screaming Dose', 'Black Lotus', 'Lizard Patience', 'Four Knives', 'Wolf Pair', 'Two Marks',
             'Silver Blades of Ovis', "Wasp's Eye", 'Trap', 'Unseen mastery')
        u.loadout = ['Hamstring', 'Paralysing Dose', 'Black Lotus', 'Four Knives', 'Pack', "Wasp's Eye"]
    return u


def halobearer(T):
    """Halo-Bearer (custom): Medicine Palm."""
    u = base_pc('Ama', 'Breath', T, (2, 2, 2, 3, 1, 2), 'medium', 'light')
    u.disc = 'Halo-Bearer'
    give(u, 'Healing Press', 'Set the Bone', 'Wrong Meridian', 'Point of Pain', 'Burn Bright A', 'Shelter in Light',
         'Shared Flame')
    u.loadout = ['Wrong Meridian', 'Set the Bone']
    if T >= 3:
        give(u, 'Two Hands', 'Long Ache', 'Blood Runs Backward', 'Physician, Heal Yourself', 'Vigor Wash', 'Flame Lance')
        u.loadout += ['Vigor Wash', 'Flame Lance']
    if T >= 5:
        give(u, 'Close the Channel', "Doctor's Knowledge", 'Re-align', 'Set It Right', 'Last Press', 'Herb Lore',
             'Stop the Heart', 'Diagnosis', 'Rekindle', 'Blaze of Glory', 'Burn Bright mastery')
        u.loadout = ['Wrong Meridian', 'Vigor Wash', 'Flame Lance', 'Stop the Heart', 'Re-align', 'Rekindle']
        u.halo = 3
    return u


def wordsmith(T):
    """Word-Smith (custom): Words of the Art, Red-White."""
    u = base_pc('Ves', 'Art', T, (1, 3, 2, 2, 2, 2), 'light', 'none')
    u.disc = 'Word-Smith'
    # Words: Cut and Bind free (core trait), Flesh free (Art Path), + Mind, Turn, Shape; + Command Presence.
    give(u, 'Voice of Command', 'PERISH', 'FALL', 'Mind Spike', 'Knit', 'Echo A', 'BURN', 'Command Presence')
    u.reach = 1
    u.loadout = ['PERISH', 'BURN', 'FALL']
    if T >= 3:
        # rung 2: Open free and Words reach one band further; + Heart, Cut and Flesh deepened; SILENCE
        give(u, 'Cut deep', 'Flesh deep', 'SILENCE')
        u.reach = 3
        u.loadout += ['SILENCE']
    if T >= 5:
        # + Unmake, Soul, Bind deepened, Mind deepened; Shout Down, BREAK
        give(u, 'House of Mirrors', 'Unmake the Body', 'Bind deep', 'Shout Down', 'BREAK', 'BURN mastery')
        u.loadout = ['PERISH', 'BURN', 'FALL', 'Unmake the Body', 'House of Mirrors', 'BREAK']
    return u


def bare(path):
    def mk(T):
        u = base_pc(path, path, T, (2, 2, 2, 2, 2, 2), 'medium', {'Iron': 'heavy', 'Breath': 'light'}.get(path, 'none'))
        u.disc = ''
        u.bare = True
        return u
    return mk


PARTIES = {
    'bare': [bare('Iron'), bare('Edge'), bare('Breath'), bare('Art')],
    'templates': [wall, cutter, monk, whitehand],
    'custom': [knight, hunter, halobearer, wordsmith],
}


# ---------------------------------------------------------------- foes

def load_foes():
    """{name: dict(stats..., text)} from the compendium and foes.md."""
    TYPE = re.compile(r'(?:Tier (I|II|III|IV|V)|counts as Tier (VI)\)?) (mob|standard|elite|Legend)(?:, ([a-z]+))?')
    STATS_RE = re.compile(r'Def (\d+), Guard (\d+), Edge (\d+), Armor (\d+), '
                          r'(?:HP \(?(\d+)(?: × player characters)?|threshold (\d+), (\d+) bodies)')
    foes = {}
    pages = [os.path.join(ROOT, 'foes.md')]
    cdir = os.path.join(ROOT, 'compendium')
    pages += sorted(os.path.join(cdir, p) for p in os.listdir(cdir) if p.endswith('.md'))
    for path in pages:
        name, cur = None, None
        for line in open(path, encoding='utf-8'):
            if line.startswith('### ') or line.startswith('## '):
                name = line.lstrip('#').strip() if line.startswith('### ') else None
                cur = None
                continue
            m = re.match(r'\*\*(.+?)\*\* \*\((.+?)\)\*\. (.*)', line)
            if m:
                name, head, rest = m.groups()
                line = head + ' ' + rest
                cur = None
            t, s = TYPE.search(line), STATS_RE.search(line)
            if name and t and s:
                cur = dict(name=name, T=ROMAN[t.group(1) or t.group(2)], kind=t.group(3), role=t.group(4) or '',
                           Def=int(s.group(1)), Guard=int(s.group(2)), Edge=int(s.group(3)), Armor=int(s.group(4)),
                           HP=int(s.group(5) or 0), thr=int(s.group(6) or 0), bodies=int(s.group(7) or 0),
                           text=line, page=os.path.basename(path))
                foes[name] = cur
                continue
            if cur is not None and line.startswith('- '):
                cur['text'] += '\n' + line.strip()
            elif cur is not None and line.strip() == '':
                pass
            elif cur is not None and not line.startswith('- '):
                cur = None
    return foes


STATUS_WORDS = ['Poisoned', 'Immobile', 'Prone', 'Dazed', 'Stunned', 'Vulnerable', 'Weakened', 'Sealed', 'Blinded',
                'Pacified', 'Hatred', 'Exposed']


def foe_tags(f):
    t = f['text']
    lo = t.lower()
    tags = {}
    for line in t.split('\n'):
        l = line.lower()
        if 'signature' in l:
            sig = dict(area=any(w in l for w in ('wave', 'burst', 'field', 'sweep', 'every foe', 'everyone')),
                       st=[w for w in STATUS_WORDS if w.lower() in l and w != 'Exposed'],
                       noguard='ignor' in l and 'guard' in l, text=line)
            tags['signature'] = sig
            continue
        g = re.search(r'gambit, (\d) flame', l)
        if g and 'phase' not in l:
            sts = [w for w in STATUS_WORDS if w.lower() in l]
            if sts:
                tags.setdefault('gambits', []).append((int(g.group(1)), sts, line))
        if 'phase 2' in l:
            tags['phase2'] = l
        if 'phase 3' in l:
            tags['phase3'] = l
        if ('strike in a sweep' in l or 'strike in a wave' in l) and 'signature' not in l and 'once a fight' not in l:
            tags['area_strike'] = True
    lo = '\n'.join(l for l in lo.split('\n') if 'signature' not in l and 'once a fight' not in l)
    if re.search(r'reach(?:es)? long|out to long|attacks reach long', lo):
        tags['reach'] = 3
    elif re.search(r'reach(?:es)? medium|attacks reach medium|at medium', lo):
        tags['reach'] = 2
    elif re.search(r'reach(?:es)? short|reach short', lo):
        tags['reach'] = 1
    if re.search(r'strikes? (?:leave|leaves) the target poisoned|its strikes leave the target poisoned|sterilize', lo):
        tags['poison'] = True
    if 'immobile' in lo and 'strike' in lo and 'on a hit' in lo:
        tags['immobile_hit'] = True
    if 'vulnerable for the fight' in lo:
        tags['vuln_hit'] = True
    if 'rolls twice and keeps the better' in lo:
        tags['twin'] = True
    if 'turned back on the attacker' in lo:
        tags['mirror'] = True
    if 'pursuer template' in lo or 'bounty known' in lo or 'exposed to its first strike' in lo or 'exposed to her first strike' in lo:
        tags['bounty'] = True
    if 'starts the fight concealed' in lo or 'starts concealed' in lo:
        tags['concealed'] = True
    if 'leader' in f['role'] or 'never rout' in lo or 'mindless' in lo or 'never routs' in lo:
        tags['norout'] = True
    if 'loses 2 flame' in lo:
        tags['drain'] = True
    if 'devil' in lo or f['page'] == 'devils.md' or 'black flame' in lo:
        tags['devil'] = True
    if 'ignore armor' in lo and 'phase' not in lo:
        tags['pen'] = True
    return tags


def make_foe(f, players=4, tag=''):
    k = f['kind']
    tags = foe_tags(f)
    if k == 'mob':
        u = U(f['name'] + tag, 'foe', f['T'], f['Def'], 0, f['Armor'], f['Guard'], f['Edge'], 0, kind='mob')
        u.bodies = u.start_bodies = f['bodies']
        u.thr = f['thr']
    else:
        flame = {'standard': f['T'] - 1, 'elite': f['T'], 'Legend': f['T'] + 1}[k]
        hp = f['HP'] * (players if k == 'Legend' else 1)
        turns = {'standard': 1, 'elite': 2, 'Legend': players}[k]
        u = U(f['name'] + tag, 'foe', f['T'], f['Def'], hp, f['Armor'], f['Guard'], f['Edge'], flame, kind=k, turns=turns)
    u.ftags = tags
    u.reach = tags.get('reach', 0)
    u.role = f['role']
    if tags.get('concealed'):
        u.st['Concealed'] = 99
    return u


# ---------------------------------------------------------------- encounters

# (label, Tier, budget, [(foe name, count)], start distance in bands)
ENCOUNTERS = [
    ('Toll on the Broken Bridge', 1, 'Standard', [('King of the Broken Bridge', 1), ('Axe Gang', 1), ('Canallan', 1)]),
    ('Night in the Hollows', 1, 'Hard', [("Butchers' Guild legion", 1), ('Bound shades', 1), ('Gutternight pushers', 1), ('Gossip dog', 1)]),
    ("Praman Nand's daughters", 1, 'Hard', [('Sweetie Pie and Honey Bunch', 2), ('Devil gang bruiser', 1), ('Rog', 1)]),
    ("Devils' night out", 2, 'Standard', [('Red devil war-band', 1), ('Red war devil', 1), ('Blue imp', 1), ('Market cutpurses', 1)]),
    ("Oscar's betrayal", 2, 'Hard', [('Oscar (Dhuutholmel)', 1), ('Red devil war-band', 1), ('Hunter School killer', 1), ('Ssyleth assassin', 1)]),
    ('Raid on the Golden Pearl', 2, 'Deadly', [('Omun Vash', 1), ('KILL BOSS', 1), ('Blue imp', 1)]),
    ('The Prison of Air', 3, 'Standard', [('Prison of Air ambushers', 1), ('Chain-blade priest', 2)]),
    ('The Pursuers catch up', 3, 'Hard', [('Layla Brimstone', 1), ('Eris-Lo Kai', 1), ('Blue Bellied Meng and Red Tusked Saar', 2), ('Krismayana', 1)]),
    ('Fire over Hell 71', 3, 'Deadly', [('Praman Nand', 1), ('Sweetie Pie and Honey Bunch', 2)]),
    ("Thorn on the King's Road", 4, 'Standard', [('Thorn lance', 1), ('Thorn outrider', 2), ('Void-drift devils', 1)]),
    ("The satrap's court", 4, 'Hard', [('Imperial satrap', 1), ('Ring of Power champion', 2), ('Imperial legion', 1)]),
    ('The vault of Ynamon', 4, 'Deadly', [('000001', 1), ('Chain-blade priest', 1)]),
    ('Audience with the Court', 5, 'Standard', [("Judge of the Heretic's Court", 1), ('Armour-bound devil', 2), ('Gilded devil broker', 1), ('Red devil war-band', 1)]),
    ("The Republic's last guard", 5, 'Hard', [("Star Emperor's emissary", 1), ('Imperial satrap', 1), ('Imperial legion', 1), ('Celestial Guard', 1)]),
    ('Tea with Juggernaut Star', 5, 'Deadly', [('6 Juggernaut Star', 1), ('Thorn lance', 1), ('Thorn outrider', 2)]),
]


# ---------------------------------------------------------------- the fight

class Fight:
    def __init__(self, pcs, foes, rng=random, rules=RULES):
        self.pcs, self.foes, self.rng, self.R = pcs, foes, rng, rules
        for p in pcs:  # a Scar is once a session: some fights start with it already spent
            p.scar = rng.random() >= rules.get('scar_ready', 1.0)
        self.round = 0
        self.turn_id = 0
        self.metrics = dict(options=[], loadout_opts=[], targets=[], interrupt_prompts=0, pc_turns=0,
                            triggers=[], sig_used=Counter(), declares=0, clashes=0, clash_won_def=0,
                            scars=0, defeats=0, halo_peak={}, shaken=Counter(), foe_sig_halo=0)
        for p in pcs:
            p.pos = 0
            # Halo cools by 2 between fights and never carries above 5; a start value is a minimum
            if rules.get('halo_carry') and p.name in HALO_END and rng.random() < 0.5:
                p.halo = max(p.halo, min(5, HALO_END[p.name] - 2))
        self.fresh = {}  # Legend status window: (id, status) -> the Legend's turn count when it was put on
        if rules.get('foe_hp', 1) != 1:
            for f in foes:
                if f.mob:
                    f.bodies = f.start_bodies = min(12, round(f.bodies * rules['foe_hp']))
                else:
                    f.HP = f.maxHP = round(f.maxHP * rules['foe_hp'])
        for i, f in enumerate(foes):
            f.pos = 2 if f.reach < 2 else 3

    # --- helpers
    def L(self, s):
        LOG(s)

    def allies(self, u):
        return [x for x in (self.pcs if u.side == 'pc' else self.foes) if x.alive()]

    def enemies(self, u):
        return [x for x in (self.foes if u.side == 'pc' else self.pcs) if x.alive() and not x.vanished]

    def scale(self, a, t, art=False):
        s = max(-3, min(3, self.tier(a) - self.tier(t)))
        if a.has('Made Against Giants') and s < 0:
            s = 0
        return s

    def tier(self, u):
        """Tier for Scale. The halo_tier proposal adds 1 at Halo 6+."""
        return u.T + (1 if self.R.get('halo_tier') and u.halo >= 6 else 0)

    def builds_halo(self, u):
        return u.side == 'pc' or (self.R.get('foe_halo') and u.kind in ('elite', 'Legend'))

    def guard_vs(self, a, t):
        g = t.G - t.press
        if t.press:
            fl = self.R.get('guard_floor', 0)
            g = max(g, min(t.G, t.T if fl == 'tier' else fl))
        if t.mob:
            g = t.G
        if a.has('Tenets') and t.guilty:
            g -= 2
        if t.phase >= 2 and getattr(t, 'phase_guard', 0):
            g -= t.phase_guard
        return max(0, g)

    def lit(self, u):
        """Capstones and Tier IV once-a-fight actives need Halo (body-flame)."""
        return u.halo >= self.R['nuke_halo']

    def nukes_left(self, u):
        keys = [('What They Would Wreak', 'wtww'), ('Ten Thousand Places', 'ttp'), ('Royalty Has No Steps', 'rhns'),
                ('The Beetle Cuts the Lion', 'beetle'), ('Terrible Sight', 'ts'), ('Aguray Mat', 'am'),
                ('Annihilation', 'unmake'), ('Unmake the Body', 'unmake')]
        return self.R['nuke_halo'] > 0 and any(u.has(k) and not u.once[o] for k, o in keys)

    def gain_halo(self, u, n=1):
        if not self.builds_halo(u):
            return
        if u.has('Burn Bright A') or u.has('Burn Bright mastery'):
            n += 1
        elif u.side == 'pc' and any(a.has('Burn Bright A') and a.alive() and band(a, u) <= 1 for a in self.pcs if a is not u):
            n += 1
        u.halo = min(10, u.halo + n)
        self.metrics['halo_peak'][u.name] = max(self.metrics['halo_peak'].get(u.name, 0), u.halo)
        if u.side == 'foe' and u.halo >= 6 and u.ftags.get('signature') and not u.once['sig']:
            u.sig_ready = True  # a foe's Signature comes ready at body-flame (or when bloodied)

    def add_flame(self, u, n):
        u.F += n
        if u.F > 10:
            over = u.F - 10
            u.F = 10
            if over >= 2:
                self.gain_halo(u, over // 2)

    def status(self, t, s, dur=1, src=None):
        if not t.alive():
            return
        if s == 'Dazed' and t.has('Still Mind'):
            return
        if s in ('Immobile',) and t.has('Unbreakable Order'):
            return
        if t.mob and s == 'Exposed':
            return
        if t.kind == 'Legend' and s in ('Stunned',) and t.st.get('_stun_cleared'):
            pass
        t.st[s] = max(t.st.get(s, 0), dur)
        if t.kind == 'Legend' and self.R.get('legend_window'):
            self.fresh[(id(t), s)] = getattr(t, 'turns_taken', 0)
        if s == 'Hatred' and src is not None:
            t.hated = src
        self.L(f'      {t.name} is {s}.')

    # --- damage
    def damage(self, t, d, src=None, area=False, pierce_vigor=False, what='hit'):
        if not t.alive() or d <= 0:
            return 0
        if getattr(t, 'aguray_by', None) is not None:
            self.L(f'      The flower of holy fire turns it aside.')
            return 0
        if t.mob:
            k = max(1, d // t.thr) + (1 if area and 'Purge Formation' not in t.ftags.get('text', '') else 0)
            k = min(k, t.bodies)
            t.bodies -= k
            self.L(f'      {t.name} loses {k} bod{"y" if k == 1 else "ies"} ({t.bodies} left).')
            if t.bodies <= 0:
                self.defeat(t, src)
            elif not t.ftags.get('norout') and t.bodies <= t.start_bodies // 2 and not getattr(t, 'routed', False):
                leader = any(f.alive() and f is not t and 'leader' in f.role for f in self.foes)
                if not leader:
                    t.routed = True
                    t.down = True
                    self.L(f'      {t.name} routs at half strength.')
                    if src is not None:
                        self.on_drop(src, t)
            return k
        if t.half_until_turn:
            d = (d + 1) // 2
        if t.vig and not pierce_vigor:
            s = min(t.vig, d)
            t.vig -= s
            d -= s
            if s:
                self.L(f'      {s} soaked by vigor.')
        was_bloodied = t.bloodied()
        t.HP -= d
        self.L(f'      {t.name} takes {d} ({max(0, t.HP)}/{t.maxHP} HP).')
        if t.HP <= 0:
            if t.side == 'pc' and not t.scar and self.R['scar']:
                t.scar = True
                t.HP = 1
                self.metrics['scars'] += 1
                self.L(f'      {t.name} takes a Scar instead of falling: 1 HP.')
            else:
                self.defeat(t, src)
                return d
        if t.side == 'foe' and not was_bloodied and t.bloodied():
            self.on_bloodied(t)
        if t.side == 'pc' and not was_bloodied and t.bloodied() and t.has('Blaze of Glory'):
            self.gain_halo(t, 2)
        return d

    def defeat(self, t, src):
        t.down = True
        if t.side == 'pc':
            self.metrics['defeats'] += 1
            self.L(f'      ** {t.name} is defeated (a Wound). **')
            for a in self.pcs:
                if a.alive() and a.has('Stiff Sadness') and at_close(a, t):
                    self.add_flame(a, 3)
                    self.gain_halo(a, 2)
                    use(a, 'Stiff Sadness')
                    self.L(f'      Stiff Sadness: {a.name} gains 3 Flame and 2 Halo.')
        else:
            self.L(f'      ** {t.name} is defeated. **')
            if 'Sisters' in t.ftags.get('text', '') or 'Sweetie' in t.name:
                for f in self.foes:
                    if f.alive() and f is not t and 'Sweetie' in f.name:
                        f.F = min(10, f.F + 3)
                        if src is not None:
                            f.st['Hatred'] = 2
                            f.hated = src
                        self.L(f'      {f.name} gains 3 Flame and Hatred of {src.name if src else "the party"}.')
        if src is not None:
            self.on_drop(src, t)

    def on_drop(self, a, t):
        if a.side != 'pc':
            if 'Remove Its Skull' in a.ftags.get('text', ''):
                a.F = min(10, a.F + 3)
            return
        a.after_drop = True
        if a.has('Kill to Rest'):
            self.add_flame(a, 1)
            use(a, 'Kill to Rest')
        if a.path == 'Art' and a.disc == 'Word-Smith':
            a.will_reset = True
            use(a, 'Will rider (reset)')
        if (a.has('Two Marks') or (a.has('Quarry') and a.T >= 2)) and a.quarry is t:
            a.quarry = None

    def on_bloodied(self, t):
        if t.kind == 'Legend' or t.ftags.get('phase2'):
            p2 = t.ftags.get('phase2', '')
            t.phase = 2
            t.st = {k: v for k, v in t.st.items() if k == 'Concealed'}
            t.press = 0
            self.L(f'    {t.name} changes phase (bloodied): statuses cleared.')
            if 'guard −2' in p2 or 'guard drops by 2' in p2 or 'guard -2' in p2:
                t.G -= 2
            if 'defense +2' in p2:
                t.Def += 2
            if '+2 edge' in p2:
                t.Edge += 2
            if 'ignore armor' in p2:
                t.ftags['pen'] = True
            if 'tier × 2 to everyone at close' in p2:
                for p in [x for x in self.pcs if x.alive() and at_close(x, t)]:
                    self.L(f'    Its armour explodes at {p.name}.')
                    self.damage(p, max(0, t.T * 2 - p.armor()), t, area=True)
            if 'gains 4 flame' in p2:
                t.F = min(10, t.F + 4)
        if t.ftags.get('signature') and t.kind in ('elite', 'Legend') and not t.once['sig']:
            t.sig_ready = True

    # --- attacks
    def interrupt_free(self, u):
        if u.S('Sealed') or u.S('Stunned'):
            return False
        if u.side == 'pc':
            key = self.turn_id if self.R['pc_interrupts'] == 'turn' else self.round
            return u.int_mark != key
        return u.int_left > 0

    def spend_interrupt(self, u):
        if u.side == 'pc':
            u.int_mark = self.turn_id if self.R['pc_interrupts'] == 'turn' else self.round
        else:
            u.int_left -= 1

    def try_clash(self, a, t, wager):
        """Clash of wills: t answers a's Strike. Returns 'att', 'def' or None."""
        if not self.R['clash'] or t.mob or a.mob:
            return None
        if a.has('Imperceptible') or getattr(a, 'no_int_vs', False):
            return None
        if t.clash_round == self.round or not self.interrupt_free(t):
            return None
        if self.R.get('clash_rule', 'margin') == 'margin':
            return self.clash_margin(a, t, wager)
        need = self.guard_vs(t, a)
        if t.F < need or t.F < 1:
            return None
        bonus_t = 2 if t.has('Command Presence') else 0
        bonus_a = 2 if a.has('Command Presence') else 0
        if t.side == 'pc':
            self.metrics['interrupt_prompts'] += 1
        att_total = wager + a.T + bonus_a
        def_total = t.F + t.T + bonus_t
        if def_total < att_total:
            return None
        # only worth it if the hit would hurt
        self.spend_interrupt(t)
        t.clash_round = self.round
        self.metrics['clashes'] += 1
        self.L(f'    {t.name} clashes: {def_total} (Flame {t.F} + Tier {t.T}) against {att_total}. {t.name} wins.')
        if t.side == 'pc':
            use(t, 'Clash of wills')
        self.gain_halo(t)
        self.metrics['clash_won_def'] += 1
        w = t.F
        t.F = 0
        d = w + t.Edge - max(0, a.armor())
        self.damage(a, max(1, d), t)
        if t.has('Sheathe After the Clash'):
            t.F = 2
        return 'def'

    def clash_bid(self, a, t, wager):
        """The least Flame t must wager to block a's Strike (a tie cancels it, with no counter)."""
        bonus_t = 2 if t.has('Command Presence') else 0
        bonus_a = 2 if a.has('Command Presence') else 0
        return max(1, wager + a.T + bonus_a - t.T - bonus_t)

    def clash_margin(self, a, t, wager):
        """Clash as combat.md has it now: declared before the roll, the clasher wagers
        just enough to win, and the counter-Strike deals the winning margin + Edge -
        Armor, only if the attacker is within the clasher's reach. A tie cancels the
        Strike with no counter, so the clasher bids one more when it can afford it
        and the counter would land and hurt."""
        bid = self.clash_bid(a, t, wager)
        if bid > t.F:
            return None
        if bid + 1 <= t.F and band(t, a) <= t.reach and 1 + t.Edge - max(0, a.armor()) > 0:
            bid += 1
        if t.side == 'foe' and self.rng.random() >= 0.85:
            return None  # the same GM habit as play mode
        if t.side == 'pc':
            self.metrics['interrupt_prompts'] += 1
        self.spend_interrupt(t)
        t.clash_round = self.round
        self.metrics['clashes'] += 1
        bonus_t = 2 if t.has('Command Presence') else 0
        bonus_a = 2 if a.has('Command Presence') else 0
        margin = bid + t.T + bonus_t - (wager + a.T + bonus_a)
        t.F -= bid
        if t.side == 'pc':
            use(t, 'Clash of wills')
        self.gain_halo(t)
        if margin == 0:
            self.L(f'    {t.name} clashes with {bid} Flame: {bid + t.T + bonus_t} against {wager + a.T + bonus_a}. '
                   f'A tie: the Strike is cancelled, with no counter-Strike.')
            return 'def'
        self.metrics['clash_won_def'] += 1
        self.L(f'    {t.name} clashes with {bid} Flame: {bid + t.T + bonus_t} against {wager + a.T + bonus_a}. {t.name} wins.')
        if band(t, a) <= t.reach:
            d = margin + t.Edge - max(0, a.armor())
            if d > 0:
                self.damage(a, d, t)
        else:
            self.L(f'      {a.name} is out of reach: no counter-Strike.')
        if t.has('Sheathe After the Clash'):
            t.F = max(t.F, 2)
        return 'def'

    def int_ready(self, p, t, a):
        """Does character p hold an interrupt that applies to a Strike from a on t?"""
        if not p.alive() or not self.interrupt_free(p):
            return False
        if p is t:
            own = ('Cut the Arrow', 'Anything Is a Weapon', 'Bad Time to Swing', 'Drunken Stagger', 'Foreseen', 'Grit Teeth',
                   'Stagger Aside', 'Afterimage', 'Stone, Fire and Darkness', 'Flicker Away', 'Like Water')
            if self.R.get('clash_rule', 'margin') == 'margin':
                return any(p.has(k) for k in own) or (self.R['clash'] and p.F >= 1)
            return any(p.has(k) for k in own) or (self.R['clash'] and p.F >= self.guard_vs(p, a) and p.F >= 1)
        if p.has('Anything Is a Weapon') and at_close(p, t):
            return True
        ally = ('Fold Away', 'Plant the Staff', 'Shelter in Light', 'Martyrdom', 'Meat Shield', 'Light Before the Dark')
        return any(p.has(k) for k in ally)

    def pc_defend(self, t, a, kind, ranged=False):
        """Interrupts a character uses when an attack comes at them before the roll.
        Returns (curse, auto_miss, redirect_to)."""
        curse, miss, redirect = 0, False, None
        if t.side != 'pc':
            return 0, False, None
        # allies protecting t
        if kind == 'strike':
            for w in self.pcs:
                if w is t or not w.alive():
                    continue
                # Fold Away: the attack misses
                if w.has('Fold Away') and band(w, t) <= (3 if w.has('Fold Away B') else 2) and self.interrupt_free(w) and t.HP <= t.maxHP * 0.75:
                    cost = (1 if w.has('Fold Away mastery') else 2) if self.R['outliers'] == 'fixed' else 0
                    if (self.R['pc_interrupts'] == 'turn' or w.fold_left > 0) and w.F >= cost:
                        w.fold_left -= 1
                        w.F -= cost
                        if cost:
                            self.gain_halo(w)
                        self.spend_interrupt(w)
                        self.metrics['interrupt_prompts'] += 1
                        use(w, 'Fold Away')
                        self.L(f'    {w.name} uses Fold Away: {t.name} blinks a band away and the attack misses.')
                        return 0, True, None
            for w in self.pcs:
                if w is t or not w.alive():
                    continue
                # Iron Monk's Anything Is a Weapon also covers an ally at Close
                if w.has('Anything Is a Weapon') and at_close(w, t) and w.once['aiw'] < (2 if w.T >= 2 else 1) \
                        and self.interrupt_free(w) and t.HP < t.maxHP * 0.6:
                    w.once['aiw'] += 1
                    self.spend_interrupt(w)
                    use(w, 'Anything Is a Weapon')
                    self.L(f'    {w.name} breaks a stool across the blow meant for {t.name}: the Strike is cancelled.')
                    return 0, True, None
                if w.has('Plant the Staff') and (at_close(w, t) or w.has('Oath of Service') or (w.has('Plant the Staff mastery') and band(w, t) <= 1)) \
                        and self.interrupt_free(w) and w.HP > w.maxHP * 0.4 and t.HP < t.maxHP * 0.8:
                    self.spend_interrupt(w)
                    self.metrics['interrupt_prompts'] += 1
                    use(w, 'Plant the Staff')
                    self.L(f'    {w.name} plants the staff and takes the Strike meant for {t.name}.')
                    w.pos = t.pos
                    return 0, False, w
        if t.has('Cut the Arrow') and ranged and self.interrupt_free(t):
            self.spend_interrupt(t)
            use(t, 'Cut the Arrow')
            if self.rng.randint(1, 6) >= 3:
                self.L(f'    {t.name} cuts the arrow out of the air.')
                return 0, True, None
        if t.has('Anything Is a Weapon') and kind == 'strike' and t.once['aiw'] < (2 if t.T >= 2 else 1) \
                and self.interrupt_free(t) and t.HP < t.maxHP * 0.6:
            t.once['aiw'] += 1
            self.spend_interrupt(t)
            use(t, 'Anything Is a Weapon')
            self.L(f'    {t.name} breaks a stool across the blow: the Strike is cancelled.')
            return 0, True, None
        if t.has('Bad Time to Swing') and self.interrupt_free(t) and t.once['btts_r'] != self.round:
            t.once['btts_r'] = self.round
            self.spend_interrupt(t)
            use(t, 'Bad Time to Swing')
            t_ex = a
            a.exposed_to = t
            self.L(f'    {t.name}: Bad Time to Swing. The attack takes a curse and {a.name} is Exposed to {t.name}\'s next Strike.')
            return 1, False, None
        if t.has('Drunken Stagger') and kind == 'strike' and self.interrupt_free(t):
            self.spend_interrupt(t)
            use(t, 'Drunken Stagger')
            self.add_flame(t, 1)
            self.L(f'    {t.name} staggers away (Drunken Stagger): a curse, +1 Flame.')
            return 1, False, None
        if (t.has('Foreseen') or t.has('Like Water')) and self.interrupt_free(t) and t.once['fs_r'] != self.round and (t.has('Foreseen') or (t.will or 0) >= 4):
            t.once['fs_r'] = self.round
            self.spend_interrupt(t)
            nm = 'Foreseen' if t.has('Foreseen') else 'Like Water'
            use(t, nm)
            t.foreseen = t.will or 1
            t.will = 1  # Turn spells spend the Will die
            self.L(f'    {t.name} ({nm}): +{t.foreseen} Defense.')
        return curse, miss, redirect

    def cover(self, a, t):
        """Cover (combat.md, from Exalted): light +1, heavy +2 Defense against attacks from
        Short or further; nothing at Close. Ranged characters are the ones who take it."""
        if band(a, t) < 1 or t.reach < 2 or t.mob:
            return 0
        return self.R.get('cover_foes' if t.side == 'foe' else 'cover_pcs', 0)

    def attack_roll(self, a, t, extra_boons=0, art=False):
        net = self.scale(a, t, art) + extra_boons
        if t.S('Stunned'):
            net += 1
        if t.S('Prone') and at_close(a, t):
            net += 1
        if a.S('Blinded'):
            net -= 1
        if a.S('Hatred') and a.hated is not None and a.hated is not t and a.hated.alive():
            net -= 1
        if a.side == 'foe' and t.side == 'pc':
            if a.guilty and any(w.has('Tenets') and w.T >= 2 for w in self.pcs if w.alive()):
                net -= 1
            if a.mob and a.bodies >= 6:
                net += 1
        if a.mob and a.side == 'pc':
            pass
        if art and a.origin == 'Human':
            net += 1  # Strong Will
        if (self.R.get('shaken') and t.halo >= 6 and a.T < t.T and a.side != t.side
                and a.once[('shaken', id(t))] != self.round):
            a.once[('shaken', id(t))] = self.round  # body-flame shakes lower-Tier enemies: first attack each round
            self.metrics['shaken'][a.side] += 1
            net -= 1
        if getattr(a, 'aim', False) and band(a, t) >= 1:
            a.aim = False  # Aim: +1 boon on the next Strike or Press at Short or further
            net += 1
        r, nat = roll(net, self.rng)
        if a.side == 'foe':
            r += self.R['foe_hit'] + round(self.R['foe_hit_T'] * a.T) + (self.R['foe_hit_big'] if a.kind in ('elite', 'Legend') else 0)
        if a.has('Dedicated to Foolishness') and 1 <= nat <= 5:
            g = 3 if (nat == 1 and a.has('Holy Fool')) else 1
            self.add_flame(a, g)
            use(a, 'Dedicated to Foolishness')
        return r, nat

    def press(self, a, t, bonus=0, boons=0, label='Press'):
        """A Press. Returns True on a hit."""
        if a.first_curse:
            boons -= 1
            a.first_curse = False
        if a.has('The Circle') and a.circle_round != self.round and (t in a.attacked_me or a.has("Lord Intra's Circle") and getattr(t, 'hit_ally_round', -1) == self.round):
            boons += 1
            a.circle_round = self.round
        if a.has('Mark the Quarry') and a.quarry is t and a.once['mq_r'] != self.round:
            bonus += 1
            a.once['mq_r'] = self.round
        if a.has('Wolf Pair') and any(x.alive() and x is not a and at_close(x, t) for x in self.allies(a)):
            boons += 1
        defend = t.defense(a) + getattr(t, 'foreseen', 0) + self.cover(a, t)
        r, nat = self.attack_roll(a, t, boons)
        r += a.hit + bonus if a.side == 'pc' else bonus
        hit = r >= defend
        a.pressed = True
        if hit:
            g = 2
            if r >= 15:
                g += 1
                t.F = max(0, t.F - 1)
                if a.side == 'pc' and a.path == 'Edge':
                    g += 1
                if t.mob:
                    t.bodies -= 1
                    self.L(f'      The exceed drops one of {t.name}.')
                    if t.bodies <= 0:
                        self.defeat(t, a)
            if a.has('Bottle to the Head') and label == 'Bottle to the Head':
                g += 1
            self.add_flame(a, g)
            if not t.mob:
                t.press += 1
            a.press_hits += 1
            self.L(f'    {a.name} {verb(label, "Presses")} {t.name}: {r} vs {defend}, hit. Flame {a.F}' + (f'; Guard now {self.guard_vs(a, t)}' if not t.mob else '') + '.')
            if a.side == 'foe' and t.side == 'pc':
                self.on_foe_hit(a, t)
        else:
            self.add_flame(a, 1)
            self.L(f'    {a.name} {verb(label, "Presses")} {t.name}: {r} vs {defend}, miss. Flame {a.F}.')
            if t.side == 'pc':
                self.on_missed(t, a)
            if a.side == 'pc' and a.has('Loose Wrists'):
                self.damage(t, a.T, a)
                use(a, 'Loose Wrists')
        if t.side == 'pc':
            t.attacked_me.add(a)
            a.hit_ally_round = self.round
        t.foreseen = 0
        return hit

    def on_missed(self, t, a):
        if t.halo >= 3 and t.disc == 'Iron Monk':
            t.def_until_turn += 1
            use(t, 'Drunken Flow')
            if t.T >= 3:
                self.add_flame(t, 1)
        if t.has('The Shade Cuts') and self.interrupt_free(t):
            self.spend_interrupt(t)
            use(t, 'Afterimage + The Shade Cuts')
            self.L(f'    {t.name}\'s shade cuts back:')
            self.press(t, a, label='shade Press')

    def on_foe_hit(self, a, t):
        pass

    def strike(self, a, t, wager=None, label='Strike', exposed=False, boons=0, bonus_hit=0, edge=0, pen=0,
               declare=None, ignore_guard=False, twin=False, area=False, no_clash=False, art=False, double=False,
               ignore_armor=False, single=True, split=1, hold=None):
        """A Strike (or a technique that is one). Returns damage dealt or None on a miss."""
        if wager is None:
            wager = a.F
        g = self.guard_vs(a, t)
        ex = exposed or t.S('Exposed') or (t.exposed_to is a)
        if a.side == 'pc' and a.has('Unseen Blade') and not a.first_strike_done and (not getattr(t, 'noticed', False) or a.S('Concealed')):
            ex = True
            a.unseen_now = True
            use(a, 'Unseen Blade')
        if a.side == 'pc' and self.R['sheathe'] and a.has('Blade at Rest') and not a.once['bar'] and label not in EXTRA_STRIKES:
            a.once['bar'] = 1  # the draw-cut: +Tier damage if the target hasn't acted yet, else +1 boon
            if not getattr(t, 'acted', True) or getattr(a, 'sheathed', False):
                a.bar_dmg = True
            else:
                boons += 1
            a.sheathed = False
            use(a, 'Blade at Rest')
        if a.side == 'pc' and a.disc == 'The Hunter' and a.halo >= 3 and a.quarry is t:
            boons += 1  # Shadow-Step: in at Close from an angle it didn't expect
            use(a, 'Shadow-Step (Halo)')
        if a.has('Clan Initiate') and a.S('Concealed') and not a.once['ci']:
            ignore_guard = True
            a.once['ci'] = 1
            use(a, 'Clan Initiate')
        if a.side == 'foe' and a.ftags.get('bounty') and not a.once['bounty'] and t is getattr(a, 'bounty_target', None):
            ex = True
            a.once['bounty'] = 1
        if not (ex or ignore_guard) and wager < g:
            return 'illegal'
        # all in: wagering all your Flame on a Strike Declares it
        if a.side == 'pc' and self.R['declare'] == 'allin' and single and label not in EXTRA_STRIKES:
            if declare:
                pass  # techniques that count as Declared
            else:
                if hold is None:
                    hold = getattr(a, 'hold_pref', None)
                if hold is None:
                    hold = not self.should_declare(a, t)
                if hold and a.F - 1 >= 1 and (ex or ignore_guard or a.F - 1 >= g) and wager >= a.F:
                    wager = a.F - 1   # hold one back so a miss costs only 1
                declare = wager >= a.F and wager > 0 and not a.S('Pacified') and not getattr(a, 'no_declare', False)
        if a.first_curse:
            boons -= 1
            a.first_curse = False
        if a.S('Concealed'):
            a.st.pop('Concealed')  # attacking ends concealment
        if ex:
            boons = max(boons, boons - min(0, self.scale(a, t)))  # Exposed ignores Scale
        # declare
        if declare is None:
            declare = False
        if declare:
            self.metrics['declares'] += 1
        if single:  # an area's caller spends the wager once for every target
            a.F -= wager
        if wager > 0 or label != 'Strike':
            self.gain_halo(a)
        # clash
        if not no_clash and single and not t.mob and self.R['clash'] and t.F >= 1:
            if self.clash_risk(a, t, wager, check_only=True):
                self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}).')
            c = self.try_clash(a, t, wager)
            if c == 'def':
                t.press = 0
                if ex:
                    t.st.pop('Exposed', None)
                    if t.exposed_to is a:
                        t.exposed_to = None
                a.first_strike_done = True
                return None
        if t.side == 'pc' and single:
            self.metrics.setdefault('int_ready', []).append(sum(1 for p in self.pcs if self.int_ready(p, t, a)))
        # defender interrupts
        redirect = None
        miss_auto = False
        if t.side == 'pc' and single:
            c, miss_auto, redirect = self.pc_defend(t, a, 'strike', ranged=band(a, t) >= 2)
            boons -= c
        elif t.side == 'foe' and single and not t.mob:
            pass
        if redirect is not None:
            t = redirect
        if a.has('The Circle') and a.circle_round != self.round and (t in a.attacked_me or a.has("Lord Intra's Circle") and getattr(t, 'hit_ally_round', -1) == self.round):
            boons += 1
            a.circle_round = self.round
        if a.has('Read the Line') and a.pressed:
            boons += 1
        if a.has('Mark the Quarry') and a.quarry is t and a.once['mq_r'] != self.round:
            bonus_hit += 1
            a.once['mq_r'] = self.round
        if a.side == 'pc' and a.has('Pacified') and a.S('Pacified'):
            boons -= 1
        if a.S('Pacified'):
            boons -= 1
        defend = t.defense(a) + getattr(t, 'foreseen', 0) + self.cover(a, t)
        r, nat = self.attack_roll(a, t, boons, art)
        if twin:
            r2, _ = self.attack_roll(a, t, boons, art)
            both = r >= defend and r2 >= defend
            r = max(r, r2)
        else:
            both = False
        r += (a.hit if a.side == 'pc' else 0) + bonus_hit
        if a.side == 'pc' and a.will is not None and art and a.has('Voice of Command'):
            r += a.will
        if t.has('Already Elsewhere') and getattr(t, 'foreseen', 0):
            r2, _ = self.attack_roll(a, t, boons, art)
            r = min(r, r2 + (a.hit if a.side == 'pc' else 0) + bonus_hit)
        t.foreseen = 0
        if miss_auto:
            r = -99
        a.first_strike_done = True
        if t.side == 'pc':
            t.attacked_me.add(a)
            a.hit_ally_round = self.round
        if r < defend:
            # miss
            if declare:
                lost = a.F
                a.F = 0
                self.L(f'    {a.name} {verb(label)} {t.name} (Declared, wager {wager}): {r} vs {defend}, miss. All Flame lost.')
            else:
                if a.has('Again, Stupidly') and label == 'Artless Strike':
                    a.F += wager
                elif single:
                    a.F += max(0, wager - 1)
                self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}): {r if r > -50 else "auto"} vs {defend}, miss. Flame {a.F}.')
            if a.side == 'pc' and a.has('Echo A') and label in ('PERISH',):
                self.damage(t, 2 * a.T, a)
                use(a, 'Echo')
            if a.side == 'pc' and a.has('Loose Wrists'):
                self.damage(t, a.T, a)
                use(a, 'Loose Wrists')
            if t.side == 'pc':
                self.on_missed(t, a)
            if t.side == 'foe' and t.ftags.get('mirror') and t.once['mirror_r'] != self.round:
                t.once['mirror_r'] = self.round
                d = (wager + a.Edge) // 2
                self.L(f'    {t.name}\'s Mirror Ward turns it back: ')
                self.damage(a, max(1, d - a.armor()), t)
            return None
        # hit
        crit = r >= 20
        d = wager + a.Edge + edge + a.next_edge
        a.next_edge = 0
        notes = []
        if crit:
            d += a.T
            notes.append('crit')
        if declare:
            d += a.T
            notes.append('Declared')
        armor_ignore = pen
        if a.side == 'pc':
            d, armor_ignore, notes = self.pc_strike_mods(a, t, d, armor_ignore, notes, declare, wager, label, both, crit)
        else:
            d += self.R['foe_edge'] + round(self.R['foe_edge_T'] * a.T)
            if a.mob:
                d += a.bodies // 3
            if a.ftags.get('pen'):
                armor_ignore = 9
        if split > 1:
            d = max(1, d // split)
        if t.S('Vulnerable'):
            d += 2
        if a.S('Weakened'):
            d //= 2
        if double:
            d *= 2
        tarm = t.armor()
        if ignore_armor:
            armor_ignore = 9
        if t.side == 'pc' and t.has('Burning Emblem'):
            pass
        if t.side == 'pc':
            tarm = min(3, tarm + self.emblem_armor(t))
        d = max(1, d - max(0, tarm - armor_ignore))
        if t.side == 'pc' and t.halo >= 3 and t.disc == 'Belligerent Knight':
            d += 1
        if t.side == 'pc' and t.has('Grit Teeth') and self.interrupt_free(t) and d >= 4:
            self.spend_interrupt(t)
            red = (t.T + 2 if self.R['outliers'] == 'fixed' else 2 * t.T) if t.has('Grit Teeth mastery') else t.T
            d = max(0, d - red)
            self.add_flame(t, 1)
            use(t, 'Grit Teeth')
            notes.append(f'Grit Teeth −{red}')
        if t.side == 'pc' and t.has('Shelter in Light') is False:
            pass
        sh = [w for w in self.pcs if w.alive() and w is not t and w.has('Shelter in Light') and band(w, t) <= 1 and self.interrupt_free(w)] if t.side == 'pc' else []
        if sh and d >= 5:
            w = sh[0]
            self.spend_interrupt(w)
            d = (d + 1) // 2
            use(w, 'Shelter in Light')
            notes.append(f'{w.name} Shelter in Light halves it')
        if t.side == 'pc' and getattr(t, 'pillar_by', None) is not None and t.pillar_by.alive() and t.pillar_by is not t:
            w = t.pillar_by
            self.L(f'    Pillar of Basalt: the blow lands on {w.name} instead, at half damage.')
            t = w
            d = (d + 1) // 2
        self.L(f'    {a.name} {verb(label)} {t.name} (wager {wager}{", " + ", ".join(notes) if notes else ""}): {r} vs {defend}, hit for {d}.')
        dealt = self.damage(t, d, a, area=area)
        if a.side == 'pc':
            STATS[a.name]['damage: ' + label] += d
        if not t.mob:
            t.press = 0
        if ex:
            t.st.pop('Exposed', None)
            if t.exposed_to is a:
                t.exposed_to = None
        self.after_strike_hit(a, t, d, wager, crit, declare, label)
        return d

    def burst(self, u, t):
        """A Burst: the target and everyone at Close to it. On one line of bands every
        foe in a scrum shares a band, so each other foe there is caught on a 50% roll."""
        return [t] + [e for e in self.enemies(u) if e is not t and at_close(e, t) and self.rng.random() < 0.5]

    def emblem_armor(self, t):
        b = 0
        for w in self.pcs:
            if w.alive() and w.disc == 'Wall of Throne' and w.halo >= 3 and w is not t and band(w, t) <= (1 if w.T >= 3 else 0):
                b = 1
        return b

    def pc_strike_mods(self, a, t, d, pen, notes, declare, wager, label, both, crit):
        # Discipline cores and finishing blows
        extra = label in EXTRA_STRIKES and self.R['outliers'] == 'fixed'  # extra Strikes don't repeat riders
        if a.has('One Cut') and not extra and (not a.once['onecut'] or (a.T >= 2 and a.after_drop)):
            a.once['onecut'] = 1
            a.after_drop = False
            d += a.T
            notes.append('One Cut')
            use(a, 'One Cut')
        if getattr(a, 'bar_dmg', False):
            a.bar_dmg = False
            d += a.T
            notes.append('Blade at Rest')
        if a.path == 'Edge' and t.bloodied():
            if a.disc == 'Cutter':
                d += a.T
                pen += 1
                notes.append('Finishing Blow')
            elif a.disc == 'The Hunter' and a.quarry is t:
                d += a.halo
                notes.append(f'Finishing Blow +{a.halo}')
            use(a, 'Finishing Blow')
        if a.has('First Cut'):
            pen += 2 if a.has("Meti's Infinite Edge") else 1
        if a.has('Piercing'):
            pen += 1
        if a.has('Edge of Intent') and declare:
            pen += 1
        if a.disc == 'Cutter' and a.halo >= 3:
            pen += 2 if a.T >= 3 else 1
            use(a, 'Hair-Fine Edge (Halo)')
        if a.has('Clean Line') and a.press_hits and not extra:
            k = a.press_hits * (2 if a.has('Ahead of the Blade') and a.F + wager > t.F else 1)
            d += k
            notes.append(f'Clean Line +{k}')
            use(a, 'Clean Line')
        if a.has('All or Nothing') and declare and a.F == 0:
            d += 2
            notes.append('All or Nothing')
            use(a, 'All or Nothing')
        # Wall
        if a.has('Resplendent Soul') and t.ftags.get('devil'):
            pen = 9
            notes.append('divine')
            if a.has('Holy Fire Burns Deep'):
                d += a.T
            if a.has('Thorn'):
                d += 1
        if a.has('Primal Movement') and (t.T > a.T or (a.has('Older Than Gods') and t.kind == 'Legend')):
            d += 1
        if both and a.has('Soul Leads'):
            d += a.T
            notes.append('Soul Leads')
        # Knight
        if a.has('Part Flesh'):
            pen += 1
        if a.disc == 'Belligerent Knight' and a.halo >= 3:
            d += 3 if a.T >= 3 else 2
            notes.append('Battle Trance')
            use(a, 'Battle Trance (Halo)')
        if a.has('Two Blows, One Breath') and a.press_target is t and a.press_hits:
            d += 2 if a.has('Three Blows') else 1
        if a.has('A Few Serious Blows') and not extra and (not a.once['afsb'] or (a.has('Serious Blow') and t.name not in a.once)):
            a.once['afsb'] = 1
            a.once[t.name] = 1
            d += a.T if t.T > a.T else 1
            notes.append('Serious Blow')
        if a.has('Blood for Blood B') and a.bloodied():
            d += 1
        if a.has('Exhausted Killer') and a.bloodied():
            d += 2
        if a.oath is t:
            d += 2
        # Hunter
        if a.has('Quarry') and a.quarry is t:
            d += 2 if a.T >= 2 else 1
            notes.append('Quarry')
        if a.has('Unseen Blade') and label == 'Strike' and getattr(a, 'unseen_now', False):
            d += a.T
            a.unseen_now = False
        if a.has('Silver Blades of Ovis') and a.quarry is t and not getattr(t, 'acted', False):
            d += a.T
        # Word-Smith
        if label in ('PERISH', 'BURN', 'SHATTER', 'Great Word') and a.will:
            d += a.will
            notes.append(f'Will {a.will}')
            if a.has('Sharp Voice'):
                pen += 1
        if label == 'PERISH' and a.has('Flesh deep'):
            d += a.T
        if label in ('PERISH', 'Distance Cut', 'Blade of the Self', 'Seen and Struck') and a.has('Cut deep'):
            pen += 1
        if label in ('Blink Strike', 'Blade of the Self') and a.has('Space deep'):
            pen += 1
        # White Hand
        if label in ('Blink Strike', 'Space Cut', 'Distance Cut', 'Blade of the Self', 'Seen and Struck') and a.will:
            d += a.will
            notes.append(f'Will {a.will}')
        if a.has('From Nowhere'):
            pen += 1
        if label == 'Space Cut':
            pen = 9
        if a.has("Doctor's Knowledge"):
            pen += 2
        return d, pen, notes

    def after_strike_hit(self, a, t, d, wager, crit, declare, label):
        if a.side == 'foe':
            if t.side == 'pc':
                if a.ftags.get('poison') and t.alive():
                    if not t.has('Antidote Habit'):
                        self.status(t, 'Poisoned', 99)
                if a.ftags.get('immobile_hit'):
                    self.status(t, 'Immobile', 1)
                if a.ftags.get('vuln_hit'):
                    self.status(t, 'Vulnerable', 99)
                if t.alive() and t.disc == 'Belligerent Knight':
                    g = 3 if t.T >= 2 else 2
                    self.add_flame(t, g)
                    use(t, 'Fed by Wounds')
                    if t.T >= 2:
                        self.gain_halo(t)
                    if t.once['heroics_r'] != self.round:
                        t.once['heroics_r'] = self.round
                        self.add_flame(t, 1)
                        t.next_edge = 1
                        use(t, 'Heroics')
            return
        if a.has('Coated Edge') and t.alive() and not t.mob:
            self.status(t, 'Poisoned', 99)
            t.poison_dmg = a.T if a.has('Black Lotus keystone') else 1
            t.purge_cost = 2 if a.has('Two Venoms') else 1
        if a.has('Sunder Armour') and not t.mob:
            t.Armor = max(0, t.Armor - (2 if crit and a.has('Strip to the Bone') else 1))
        if a.has('Continuous Motion'):
            a.F_after = 2
        if a.has('Divide the Many') and label == 'Strike':
            others = [f for f in self.enemies(a) if f is not t and at_close(f, t)]
            if others:
                o = others[0]
                self.L(f'      Divide the Many: {o.name} takes half.')
                self.damage(o, max(1, d // 2 - o.armor()), a)
                use(a, 'Divide the Many')
        if a.has("Meti's Infinite Edge") and (crit or (declare and a.has('Unbroken Stream'))) and not getattr(self, '_ttl', False):
            others = [f for f in self.enemies(a) if f is not t and band(a, f) <= max(a.reach, 1)]
            if others:
                self._ttl = True
                o = min(others, key=lambda f: f.HP if not f.mob else 0)
                use(a, "Meti's Infinite Edge")
                self.L(f"      Meti's Infinite Edge: a second cut at {o.name}.")
                self.strike(a, o, wager=0, label="Meti's Infinite Edge", exposed=True, edge=wager, declare=False)
                self._ttl = False

    # --- turns
    def start_turn(self, u):
        for p in self.pcs:
            if getattr(p, 'aguray_by', None) is u:
                p.aguray_by = None
        u.pressed = False
        u.press_hits = 0
        u.press_target = None
        u.first_curse = getattr(u, 'first_curse', False)
        u.def_until_turn = 0
        u.armor_until_turn = 0
        u.half_until_turn = False
        u.pillar_target = None
        u.quickened = False
        for p in self.pcs:
            if getattr(p, 'pillar_by', None) is u:
                p.pillar_by = None
        if u.noflame_first:
            u.noflame_first = False
        else:
            self.add_flame(u, fpt(u.T))
        if getattr(u, 'F_after', 0):
            self.add_flame(u, u.F_after)
            u.F_after = 0
        if u.will is not None:
            u.will = min(6, u.will + 1)
            if getattr(u, 'will_reset', False):
                u.will, u.will_reset = 6, False
        # Corona and other Halo auras
        for h in self.pcs:
            if u.side == 'pc' and h is not u and h.alive() and h.disc == 'Halo-Bearer' and h.halo >= 3 and band(h, u) <= (2 if h.T >= 3 else 1):
                self.add_flame(u, 1)
                if h.T >= 3:
                    u.vig = min(u.vigmax, u.vig + 1)
                use(h, 'Corona (Halo)')
            if u.side == 'pc' and h.alive() and h.disc == 'Wall of Throne' and h.halo >= 3 and h.T >= 3 and band(h, u) <= 1 and h is not u:
                u.vig = min(u.vigmax, u.vig + 1)
        if u.has('Lizard Skin') and not any(at_close(u, e) for e in self.enemies(u)):
            u.st['Concealed'] = 99
        if u.has("Hunter's Patience") and u.quarry is not None and not getattr(u, 'hit_quarry_last', True):
            u.patience = min(2 * u.T, u.patience + 1)
        if u.kind == 'Legend' and u.once['clear_r'] != self.round:
            u.once['clear_r'] = self.round  # once a round (foes.md type table and Power scale)
            bad = [s for s in ('Stunned', 'Dazed', 'Immobile', 'Sealed', 'Vulnerable', 'Weakened', 'Exposed', 'Poisoned', 'Prone', 'Pacified', 'Hatred') if u.S(s)]
            if self.R.get('legend_window'):  # a status has to last one of the Legend's turns first
                bad = [s for s in bad if self.fresh.get((id(u), s), -1) < getattr(u, 'turns_taken', 0)]
            if bad:
                u.st.pop(bad[0])
                self.L(f'  {u.name} shrugs off {bad[0]}.')
        u.turns_taken = getattr(u, 'turns_taken', 0) + 1
        u.ready = None  # Ready lasts until your next turn
        acts = 2
        if u.S('Poisoned'):
            pd = getattr(u, 'poison_dmg', 1)
            self.L(f'  {u.name} is Poisoned: {pd} damage.')
            self.damage(u, pd, None, pierce_vigor=True)
            if not u.alive():
                return 0
            cost = getattr(u, 'purge_cost', 1)
            if pd >= 2 or u.HP <= 3 * pd + 2:
                acts -= min(cost, 2)
                u.st.pop('Poisoned', None)
                self.L(f'  {u.name} spends {cost} action{"s" if cost > 1 else ""} to purge the poison.')
        if u.S('Stunned'):
            acts = 0
        elif u.S('Dazed'):
            acts = min(acts, 1)
        if u.S('Prone'):
            u.st.pop('Prone')
            u.moved = True  # standing uses the free move
        else:
            u.moved = False
        if getattr(u, 'opener', False):  # Cut Before the Bow spent one of the first turn's actions
            u.opener = False
            acts -= 1
        return acts

    def end_turn(self, u):
        for k in list(u.st):
            if k in ('Poisoned', 'Concealed'):
                continue
            u.st[k] -= 1
            if u.st[k] <= 0:
                del u.st[k]
        if u.held_by is not None and not u.held_by.alive():
            u.held_by = None

    def move_toward(self, u, t, free=True):
        if u.S('Immobile') or u.held_by is not None:
            return False
        if u.pos == t.pos:
            return False
        frm = u.pos
        u.pos += 1 if t.pos > u.pos else -1
        d = self.R.get('difficult')
        if (d == 'leave' and frm == 2) or (d == 'enter' and u.pos == 2):
            u.move_tax = getattr(u, 'move_tax', 0) + 1  # Difficult ground: the move takes a Sprint as well
        return True

    def pay_tax(self, u):
        t = getattr(u, 'move_tax', 0)
        u.move_tax = 0
        return t

    def check_ready(self, f):
        """Ready: a character who named f Presses it at once when it ends a move in their
        reach or attacks them from there. It doesn't use the interrupt."""
        for p in self.pcs:
            if getattr(p, 'ready', None) is f and p.alive() and f.alive() and band(p, f) <= p.reach:
                p.ready = None
                use(p, 'Ready')
                self.L(f'    {p.name} was Ready: Presses {f.name} as it comes in.')
                self.press(p, f)

    def reach_ok(self, u, t):
        return band(u, t) <= u.reach

    # ----------------------------------------------------------- PC turn
    def count_options(self, u, t_list, acts, struck, pressed):
        """Choices on the table at the start of the turn: core actions, universal
        gambits and loadout techniques that are legal right now."""
        core = 0
        reach_t = [t for t in t_list if band(u, t) <= max(u.reach, 1)]
        if not pressed:
            core += 1  # Press
        if not struck and any(u.F >= self.guard_vs(u, t) for t in reach_t):
            core += 1  # Strike
        if any(band(u, t) > u.reach for t in t_list):
            core += 2  # Rush, Sprint
        if u.path == 'Breath' and u.F >= 1:
            core += 1  # Kindle
        if any(p.down for p in self.pcs) and u.F >= 3:
            core += 1  # Rescue
        gamb = 0
        if not struck:
            costs = {'Feint': 2 - (1 if u.has('Balanced') else 0) - max(0, u.guile - 2), 'Disarm': 3, 'Hook': 3, 'Shove': 3,
                     'Sweep': 4, 'Find the flaw': 3 - max(0, u.guile - 2), 'Silence': 4}
            if self.R['gambits'] == 'feint':
                gs = max(0, u.guile - 2)
                costs = {'Feint': costs['Feint']}
                if u.has('Hooked'):
                    costs.update(Disarm=3 - gs, Hook=2 - gs)
                if u.has('Smashing'):
                    costs.update(Shove=2 - gs, Sweep=4 - gs)
            gamb = sum(1 for c in costs.values() if u.F >= max(1, c))
        lo = 0
        for ab in u.loadout:
            c = LOADOUT_COST.get(ab, 0)
            if ab in ONCE and u.once[ab]:
                continue
            if u.F >= c:
                lo += 1
        return core, gamb, lo, len(reach_t)

    def pick_target(self, u):
        es = self.enemies(u)
        if not es:
            return None
        if u.S('Hatred') and u.hated is not None and u.hated.alive():
            return u.hated
        if u.oath is not None and u.oath.alive():
            return u.oath
        if u.quarry is not None and u.quarry.alive():
            return u.quarry

        def key(e):
            g = self.guard_vs(u, e)
            k = 0
            if e.mob:
                k -= 3 if e.bodies <= 3 else 1
            if e.S('Exposed') or e.exposed_to is u:
                k -= 6
            if e.bloodied():
                k -= 2
            k += max(0, g - u.F) * 0.7
            k += band(u, e) * 1.5
            if e.kind == 'Legend':
                k -= 1
            return k
        return min(es, key=key)

    def pc_turn(self, u):
        self.turn_id += 1
        u.cur_turn = True
        acts = self.start_turn(u)
        self.metrics['pc_turns'] += 1
        self.L(f'  {u.name} ({u.disc}, HP {max(0, u.HP)}/{u.maxHP}{" +" + str(u.vig) + " vigor" if u.vig else ""}, Flame {u.F}, Halo {u.halo}'
               + (f', Will {u.will}' if u.will is not None else '') + (f', {", ".join(sorted(k for k in u.st if not k.startswith("_")))}' if u.st else '') + ')')
        if not u.alive():
            return
        if u.vanished:
            u.vanished = False
            t = u.quarry if u.quarry and u.quarry.alive() else self.pick_target(u)
            if t:
                u.pos = t.pos
                self.L(f'    The Empty One Watches: {u.name} appears beside {t.name}.')
                use(u, 'Signature: The Empty One Watches')
                self.strike(u, t, wager=u.F, label='Strike', edge=u.F, ignore_guard=u.T >= 5, no_clash=u.T >= 5)
        es = self.enemies(u)
        if not es:
            return
        t = self.pick_target(u)
        core, gamb, lo, nt = self.count_options(u, es, acts, False, False)
        self.metrics['options'].append(core + gamb + lo)
        self.metrics.setdefault('core', []).append(core)
        self.metrics.setdefault('gambits', []).append(gamb)
        ev0 = EVENTS[u.name]
        self.metrics['loadout_opts'].append(lo)
        self.metrics['targets'].append(nt)
        self.pc_policy(u, t, acts)
        self.metrics['triggers'].append(EVENTS[u.name] - ev0)
        u.cur_turn = False
        self.end_turn(u)

    def signature(self, u):
        """Use the Signature (Halo 10). Returns True if used."""
        es = self.enemies(u)
        if not es:
            return False
        u.halo = 5 if u.halo >= 10 and self.R['signature_halo'] < 10 else 0
        self.metrics['sig_used'][u.disc] += 1
        use(u, 'Signature')
        ult = u.T >= 5
        t = self.pick_target(u)
        self.L(f'    ** {u.name} burns golden: Signature! **')
        d = u.disc
        if d == 'Cutter':
            targets = es if ult else [t]
            w = u.F
            for x in targets:
                self.strike(u, x, wager=w if ult else u.F, label='Bladeless Cut', ignore_armor=True, exposed=False, single=not ult)
                if ult:
                    u.F = w
            u.F = 0
        elif d == 'Wall of Throne':
            for p in self.pcs:
                if p.alive() and p is not u and at_close(p, u):
                    p.pillar_by = u
            self.L(f'    Pillar of Basalt: Strikes on allies at Close hit {u.name} instead, at half damage.')
        elif d == 'Iron Monk':
            self.strike(u, t, wager=u.F, label='Sparrow Pecks the Ox', ignore_guard=True, exposed=True, double=ult)
            if t.alive():
                self.status(t, 'Prone')
                self.status(t, 'Stunned')
        elif d == 'White Hand':
            for _ in range(2 if ult else 1):
                self.L(f'    Cut the Moment: {u.name} takes an extra turn.')
                self.pc_policy(u, self.pick_target(u), 2)
        elif d == 'Belligerent Knight':
            r = self.strike(u, t, wager=u.F, label="Heaven-Reaching Blow", ignore_guard=True, ignore_armor=True)
            if (r and not t.alive()) or ult:
                for f in self.enemies(u):
                    if f.T < u.T or (ult and f.T <= u.T):
                        self.status(f, 'Dazed')
            if ult:
                u.HP = min(u.maxHP, u.HP + u.maxHP // 2)
        elif d == 'The Hunter':
            u.vanished = True
            self.L(f'    The Empty One Watches: {u.name} vanishes from the fight.')
        elif d == 'Halo-Bearer':
            for p in self.pcs:
                if p.alive():
                    p.F = 10
                    if p is not u:
                        self.gain_halo(p, 3)
            self.L('    Sun Among Us: every ally to 10 Flame and +3 Halo.')
            if ult:
                for p in self.pcs:
                    if p.alive() and p is not u:
                        p.halo = 10
        elif d == 'Word-Smith':
            w = u.F
            for x in es:
                if band(u, x) <= 3:
                    dd = self.strike(u, x, wager=w, label='Great Word', ignore_guard=True, single=False, art=True)
            u.F = 0
            u.will = 1
        return True

    def pc_policy(self, u, t, acts):
        """The player's choices, written as a short priority list. Each line is
        a real option on the character's sheet."""
        if t is None:
            return
        struck = False
        pressed = False
        u.held_back = False
        es = self.enemies(u)
        R = self.round
        # free move toward the target (melee); ranged characters hold back
        u.moved_free = u.moved
        u.sprinted = False
        if not u.moved and band(u, t) > u.reach:
            self.move_toward(u, t)
            u.moved_free = True
            acts -= self.pay_tax(u)
        # Aim: a ranged character with Flame to spare and a hard shot gives up the move for a boon
        if (self.R.get('basic') and not u.moved_free and u.reach >= 1 and 1 <= band(u, t) <= u.reach and acts >= 2
                and not t.mob and u.F >= self.guard_vs(u, t) + 2 and not self.should_declare(u, t)):
            u.aim = True
            u.moved_free = True
            use(u, 'Aim')
            self.L(f'    {u.name} Aims at {t.name}.')
            acts -= 1
        # Opening moves
        if u.has('Quarry') and (u.quarry is None or (not u.quarry.alive() and (u.has('Two Marks') or u.T >= 2))):
            u.quarry = max(es, key=lambda e: (e.kind == 'Legend', e.kind == 'elite', not e.mob, e.maxHP))
            if u.has('Mark the Quarry'):
                pass
            self.L(f'    {u.name} marks {u.quarry.name} as Quarry.')
            t = u.quarry
        if u.has('Belligerent Oath') and u.oath is None and 'Belligerent Oath' in u.loadout and acts > 0 and R == 1:
            u.oath = max(es, key=lambda e: (not e.mob, e.kind == 'Legend', e.maxHP))
            self.L(f'    {u.name} swears a Belligerent Oath against {u.oath.name}.')
            use(u, 'Belligerent Oath')
            acts -= 1
            t = u.oath
        # Return to the Scabbard: spend an action to make the next Strike a "first Strike" again
        if (self.R['sheathe'] and u.has('Return to the Scabbard') and 'Return to the Scabbard' in u.loadout and acts >= 2
                and u.once['rts'] < (2 if u.has('Never Fully Drawn') else 1) and t is not None and not t.mob
                and (u.once['onecut'] or u.once['bar'] or u.once['afsb'] or u.once['ttg'])
                and (u.F >= self.guard_vs(u, t) + 1 or (u.once['ttg'] and u.F >= self.guard_vs(u, t) - 2))
                and t.HP > u.F + u.Edge):
            u.once['rts'] += 1
            for k in ('onecut', 'bar', 'afsb'):
                u.once[k] = 0
            u.first_strike_done = False
            u.sheathed = True
            if u.once['ttg']:
                u.once['ttg'] -= 1  # the sheathe gives back a use of Through the Guard
            self.L(f'    {u.name} sheathes the blade: Return to the Scabbard.')
            use(u, 'Return to the Scabbard')
            acts -= 1
        easy = t is not None and not t.mob and u.F >= self.guard_vs(u, t) and t.HP <= u.F + u.Edge - t.armor()
        if u.halo >= self.R['signature_halo'] and acts > 0 and not easy and not self.nukes_left(u):  # save it if a plain Strike finishes the job
            if self.signature(u):
                acts -= 1
                struck = True
                if u.vanished:
                    return  # gone until the start of the next turn
                es = self.enemies(u)
                if not es:
                    return
                t = self.pick_target(u)
        guard = lambda x: self.guard_vs(u, x)
        while acts > 0:
            es = self.enemies(u)
            if not es:
                return
            if not t.alive():
                t = self.pick_target(u)
            # movement
            if band(u, t) > max(u.reach, 0) and not u.S('Immobile'):
                if not pressed and u.has('Bloody Charge') and 'Bloody Charge' in u.loadout and u.F >= guard(t) and not struck:
                    self.move_toward(u, t)
                    if at_close(u, t):
                        use(u, 'Bloody Charge')
                        self.L(f'    {u.name} uses Bloody Charge.')
                        self.strike(u, t, edge=1 + (2 if u.bloodied() else 0), label='Bloody Charge', declare=self.should_declare(u, t))
                        struck = True
                        acts -= 1
                        continue
                if u.has('Blink Strike') and not struck and (u.F >= guard(t) or t.S('Exposed')):
                    pass  # handled below, teleports
                elif u.disc == 'White Hand' or u.disc == 'Word-Smith':
                    pass
                else:
                    if (self.R.get('basic') and not pressed and u.moved_free and band(u, t) - max(u.reach, 0) >= 2
                            and not u.S('Immobile') and getattr(u, 'sprinted', False)):
                        u.ready = t  # still too far after a Sprint: Ready for it instead of running on
                        pressed = True
                        use(u, 'Ready (set)')
                        self.L(f'    {u.name} Readies against {t.name}.')
                        acts -= 1
                        continue
                    self.move_toward(u, t)
                    if at_close(u, t) and not pressed:
                        self.L(f'    {u.name} Rushes {t.name}.')
                        if self.R.get('rush'):
                            self.press(u, t, boons=1)
                            u.def_until_turn -= 2  # Overextended
                        else:
                            self.press(u, t)
                        u.press_target = t
                        pressed = True
                    else:
                        self.L(f'    {u.name} Sprints.')
                        u.sprinted = True
                    acts -= 1 + self.pay_tax(u)
                    continue
            # rescue
            downed = [p for p in self.pcs if p.down and p.HP <= 0 and not getattr(p, 'rescued', False)]
            if downed and u.F >= 3 and (u.path == 'Breath' or u.disc == 'Wall of Throne'):
                p = downed[0]
                p.down = False
                p.rescued = True
                p.HP = max(1, p.maxHP // 4)
                cost = 2 if u.has('Rekindle') else 3
                u.F -= cost
                p.pos = u.pos
                use(u, 'Rescue')
                self.L(f'    {u.name} spends {cost} Flame to bring {p.name} back ({p.HP} HP).')
                acts -= 1
                continue
            # support actives
            if self.support(u, t, acts, struck, pressed):
                acts -= 1
                continue
            g = guard(t)
            exposed = t.S('Exposed') or t.exposed_to is u or (u.has('Unseen Blade') and not u.first_strike_done) \
                or (u.has('Clan Initiate') and u.S('Concealed') and not u.once['ci'])
            # one strike only
            can_strike = not struck and (u.F >= g or (exposed and u.F >= 1))
            want_strike = can_strike and (pressed or exposed or u.F >= g + 2 or t.mob or acts == 1)
            if want_strike and self.clash_risk(u, t, u.F):
                want_strike = False if not pressed else want_strike
            if want_strike and pressed and u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and acts >= 1:
                want_strike = False  # Draw and Cut below: one more Press before the same Strike
            if want_strike:
                self.do_strike(u, t, acts)
                struck = True
                acts -= 1
                continue
            # techniques in place of a Strike when Flame falls short of Guard
            if not struck and self.gambit(u, t, g, pressed):
                struck = True
                acts -= 1
                continue
            if not pressed:
                self.do_press(u, t)
                pressed = True
                u.press_target = t
                acts -= 1
                continue
            # Draw and Cut: a second Press and the Strike in one action
            if not struck and u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and t.alive():
                use(u, 'Draw and Cut')
                self.L(f'    {u.name}: Draw and Cut.')
                self.press(u, t)
                g = guard(t)
                if t.alive() and (u.F >= g or t.S('Exposed')):
                    self.do_strike(u, t, acts)
                struck = True
                acts -= 1
                continue
            # second action left after a press without enough Flame
            if u.path == 'Breath' and self.kindle(u):
                acts -= 1
                continue
            if not struck and (u.F >= g or exposed) and u.F >= 1:
                self.do_strike(u, t, acts)
                struck = True
                acts -= 1
                continue
            # an action with nothing better to do: Guard Up if a foe can reach you, else Gather
            if self.R.get('basic') and not getattr(u, 'held_back', False):
                u.held_back = True
                nxt = u.F + fpt(u.T)
                near = any(band(e, u) <= max(e.reach, 0) + 1 for e in es)
                if near and not (not struck and nxt < g <= nxt + 1):
                    u.def_until_turn = max(0, u.def_until_turn) + 2
                    use(u, 'Guard Up')
                    self.L(f'    {u.name}: Guard Up.')
                else:
                    self.add_flame(u, 1)
                    use(u, 'Gather')
                    self.L(f'    {u.name} gathers Flame ({u.F}).')
                acts -= 1
                continue
            break

    def clash_risk(self, u, t, wager, check_only=False):
        """Would the target win a clash against this Strike?"""
        if not self.R['clash'] or t.mob or u.has('Imperceptible') or not self.interrupt_free(t) or t.clash_round == self.round:
            return False
        if self.R.get('clash_rule', 'margin') == 'margin':
            return t.F >= self.clash_bid(u, t, wager)
        return t.F >= self.guard_vs(t, u) and t.F + t.T >= wager + u.T

    def should_declare(self, u, t, boons=0, bonus=0):
        if t.mob or u.S('Pacified') or getattr(u, 'bare', False) or getattr(u, 'no_declare', False):
            return False
        need = t.defense(u) - u.hit - bonus - (u.will if (u.will and u.has('Voice of Command')) else 0)
        p = max(0, min(1, (21 - need) / 20)) + 0.08 * (self.scale(u, t) + boons)
        return p >= 0.7

    def do_press(self, u, t):
        if band(u, t) > max(u.reach, 0) and u.reach == 0:
            self.move_toward(u, t)
        if u.has('Hundred Fists') and 'Hundred Fists' in u.loadout and at_close(u, t):
            use(u, 'Hundred Fists')
            self.L(f'    {u.name}: Hundred Fists.')
            for _ in range(3):
                if t.alive():
                    self.press(u, t, bonus=1)
            return
        if u.has('Bottle to the Head') and 'Bottle to the Head' in u.loadout and not t.S('Dazed') and not t.mob:
            use(u, 'Bottle to the Head')
            if self.press(u, t, label='Bottle to the Head'):
                self.status(t, 'Stunned' if u.has('Bottle mastery') else 'Dazed')
            return
        if u.has("Knight's Fury") and "Knight's Fury" in u.loadout:
            use(u, "Knight's Fury")
            self.press(u, t)
            if t.alive():
                self.press(u, t, bonus=1)
            return
        if u.has('Pack') and 'Pack' in u.loadout and u.quarry is t:
            use(u, 'Pack')
            self.L(f'    {u.name} and the pack-mate close on {t.name}: Pack.')
            self.press(u, t)
            if t.alive():
                self.press(u, t, label='Pack')
            return
        if u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and not u.struck_this_turn():
            pass
        self.press(u, t)

    def do_strike(self, u, t, acts):
        if self.R['declare'] == 'allin':
            # the only call is how much to wager: all in (Declared) when the hit looks likely,
            # otherwise hold one Flame back
            u.hold_pref = not self.should_declare(u, t)
        try:
            return self._do_strike(u, t, acts)
        finally:
            u.hold_pref = None

    def _do_strike(self, u, t, acts):
        R = self.round
        g = self.guard_vs(u, t)
        ex = t.S('Exposed') or t.exposed_to is u
        dec = self.should_declare(u, t) and self.R['declare'] != 'allin'
        # capstone: Declared Strikes ignore Guard
        if u.has('Bladeless Capstone'):
            dec = dec or not t.mob
        # Signature-strength techniques once a fight
        if u.has('What They Would Wreak') and self.lit(u) and not u.once['wtww'] and t.kind in ('Legend', 'elite') and u.F >= g:
            u.once['wtww'] = 1
            use(u, 'What They Would Wreak (capstone)')
            self.L(f'    {u.name} unleashes What They Would Wreak Upon Flesh.')
            r = self.strike(u, t, declare=dec, double=True)
            if r and t.alive():
                self.status(t, 'Stunned')
            return
        if u.has('Ten Thousand Places') and 'Ten Thousand Places' in u.loadout and self.lit(u) and not u.once['ttp'] and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2 and u.F >= g:
            u.once['ttp'] = 1
            use(u, 'Ten Thousand Places')
            r = self.strike(u, t, declare=dec, label='Ten Thousand Places')
            if r:
                for o in self.burst(u, t)[1:]:
                    self.damage(o, max(1, r // 2), u, area=True)
            return
        if u.has('Judgment') and t.guilty and 'Judgment' in u.loadout:
            use(u, 'Judgment')
            self.strike(u, t, label='Judgment', ignore_armor=True, edge=u.T, declare=dec)
            return
        if u.has('Twin Soul Form') and 'Twin Soul Form' in u.loadout:
            use(u, 'Twin Soul Form')
            self.strike(u, t, label='Twin Soul Form', twin=True, declare=dec)
            return
        if u.has('Royalty Has No Steps') and self.lit(u) and not u.once['rhns'] and u.F >= 6:
            u.once['rhns'] = 1
            use(u, 'Royalty Has No Steps (capstone)')
            self.L(f'    {u.name}: Royalty Has No Steps. The cut keeps going.')
            w = u.F
            self.strike(u, t, wager=w, declare=False)
            u.F = max(u.F, w)
            u.extra_turn = True
            return
        if u.has('The Beetle Cuts the Lion') and self.lit(u) and not u.once['beetle'] and t.kind in ('Legend', 'elite') and u.F >= 3:
            u.once['beetle'] = 1
            use(u, 'The Beetle Cuts the Lion')
            self.strike(u, t, label='The Beetle Cuts the Lion', exposed=True, declare=dec)
            return
        if u.has('Through the Guard') and 'Through the Guard' in u.loadout and u.F < g and u.F >= g - 2 and u.once['ttg'] < (2 if u.has('Guard Means Nothing') else 1) and not ex:
            u.once['ttg'] += 1
            use(u, 'Through the Guard')
            self.L(f'    {u.name}: Through the Guard.')
            self.strike(u, t, declare=dec, ignore_guard=True)
            return
        if u.has('Black Lotus') and 'Black Lotus' in u.loadout and t.S('Poisoned') and not t.mob:
            use(u, 'Black Lotus')
            self.strike(u, t, label='Black Lotus', double=True, declare=dec, ignore_guard=t.S('Stunned'))
            return
        if u.has('Sever Rock') and 'Sever Rock' in u.loadout and t.armor() >= 2:
            use(u, 'Sever Rock')
            self.strike(u, t, label='Sever Rock', ignore_armor=True, declare=dec)
            return
        if u.has('Cleave Bone') and 'Cleave Bone' in u.loadout and not t.S('Weakened') and not t.mob:
            use(u, 'Cleave Bone')
            if self.strike(u, t, label='Cleave Bone', declare=dec):
                self.status(t, 'Weakened')
            return
        if u.has('Terrible Sight') and self.lit(u) and not u.once['ts'] and 'Terrible Sight' in u.loadout and (t.mob or t.HP <= u.F + u.Edge + 4):
            u.once['ts'] = 1
            use(u, 'Terrible Sight')
            r = self.strike(u, t, label='Terrible Sight', declare=dec)
            if r and not t.alive():
                nxt = [e for e in self.enemies(u) if band(u, e) <= max(u.reach, 1)]
                if nxt:
                    self.add_flame(u, 0)
                    self.strike(u, nxt[0], wager=u.F, label='Terrible Sight (again)')
            return
        if u.disc == 'White Hand':
            if u.has('Space Cut') and 'Space Cut' in u.loadout and band(u, t) <= 2 and not u.S('Sealed'):
                use(u, 'Space Cut')
                self.strike(u, t, label='Space Cut', art=True, declare=dec)
                u.will = 1
                return
            reach_cut = 3 if u.has('Cut deep') else 2
            if u.has('Distance Cut') and 'Distance Cut' in u.loadout and band(u, t) <= reach_cut and not u.S('Sealed') and band(u, t) >= 1 and 'Blink Strike' not in u.loadout:
                use(u, 'Distance Cut')
                self.strike(u, t, label='Distance Cut', art=True, declare=dec)
                u.will = 1
                return
            if u.has('Blink Strike') and 'Blink Strike' in u.loadout and not u.S('Sealed'):
                use(u, 'Blink Strike')
                u.pos = t.pos
                u.quickened = u.has('Quickened')
                if u.has('Short Hop'):
                    u.no_int_vs = True
                self.strike(u, t, label='Blink Strike', art=True, declare=dec)
                u.no_int_vs = False
                u.will = 1
                if u.has('Cut and Gone'):
                    u.pos = 0
                return
            if u.has('Blade of the Self') and 'Blade of the Self' in u.loadout and not u.S('Sealed') and band(u, t) <= reach_cut - 1:
                use(u, 'Blade of the Self')
                u.pos = t.pos
                self.strike(u, t, label='Blade of the Self', art=True, declare=dec)
                u.will = 1
                return
        if u.disc == 'Word-Smith' and not u.S('Sealed'):
            if u.has('SHATTER') and 'SHATTER' in u.loadout and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2:
                use(u, 'SHATTER')
                w = u.F
                caught = [o for o in self.burst(u, t) if w >= self.guard_vs(u, o) or o.mob]
                n = len(caught) if self.R['outliers'] == 'fixed' else 1
                for o in caught:
                    self.strike(u, o, wager=w, label='SHATTER', art=True, single=False, area=True, split=n)
                u.F = 0
                u.will = 1
                return
            if u.has('BURN') and 'BURN' in u.loadout and band(u, t) <= 1 and len([e for e in self.enemies(u) if at_close(e, t)]) >= 2:
                use(u, 'BURN')
                w = u.F
                for o in self.burst(u, t):
                    if w >= self.guard_vs(u, o) or o.mob:
                        r = self.strike(u, o, wager=w, label='BURN', art=True, single=False, area=True)
                        if r:
                            self.status(o, 'Poisoned', 99)
                u.F = 0
                u.will = 1
                return
            use(u, 'PERISH')
            self.strike(u, t, label='PERISH', art=True, declare=dec)
            u.will = (u.will + 1) // 2  # Words of Power: the Will die drops only to half
            return
        if u.has('Draw and Cut') and 'Draw and Cut' in u.loadout and not u.pressed_twice and acts >= 1 and not u.pressed is False:
            pass
        if u.has('Artless Strike') and 'Artless Strike' in u.loadout and u.F < g and not t.mob:
            cost = 2 if u.has('The Beetle Cuts the Lion') else 3
            if u.F >= cost + 1:
                u.F -= cost
                use(u, 'Artless Strike')
                self.gain_halo(u)
                self.strike(u, t, label='Artless Strike', exposed=True, declare=dec)
                return
        self.strike(u, t, declare=dec and (u.F >= g or ex or u.has('Bladeless Capstone')), ignore_guard=u.has('Bladeless Capstone') and dec)

    def gambit(self, u, t, g, pressed):
        """Spend Flame on an effect instead of a Strike. Returns True if used."""
        if t.mob or getattr(u, 'bare', False):
            return False
        F = u.F
        if F >= g:
            return False
        allies_next = [p for p in self.pcs if p.alive() and p is not u and not getattr(p, 'acted_round', -1) == self.round]

        def go(cost, label, status, dur=1, art=False, also=None):
            u.F -= cost
            self.gain_halo(u)
            use(u, label)
            r, nat = self.attack_roll(u, t, 0, art)
            r += u.hit + (u.will if art and u.will and u.has('Voice of Command') else 0)
            if r >= t.defense(u):
                self.L(f'    {u.name} uses {label} ({cost} Flame) on {t.name}: {r} vs {t.defense(u)}, hit.')
                for s in ([status] if isinstance(status, str) else status):
                    self.status(t, s, dur, src=u)
                if also:
                    also()
            else:
                u.F = max(0, u.F - 1)
                self.L(f'    {u.name} uses {label} ({cost} Flame) on {t.name}: {r} vs {t.defense(u)}, miss.')
            if art and u.will:
                u.will = 1
            return True
        # Artless Strike covers Flame below Guard for the monk
        if u.has('Artless Strike') and 'Artless Strike' in u.loadout and F >= (2 if u.has('The Beetle Cuts the Lion') else 3) + 1:
            return False
        if u.has('Paralysing Dose') and 'Paralysing Dose' in u.loadout and t.S('Poisoned') and F >= 2 and not t.S('Stunned'):
            return go(2, 'Paralysing Dose', 'Stunned', also=(lambda: self.damage(t, 2 * u.T, u)) if u.has('Screaming Dose') else None)
        if u.has('Stop the Heart') and 'Stop the Heart' in u.loadout and F >= 4 and not t.S('Stunned'):
            return go(4, 'Stop the Heart', 'Stunned', also=lambda: self.damage(t, 2 * u.T, u))
        bind = 2 if u.has('Bind deep') else 3
        if u.has('Held Instant') and 'Held Instant' in u.loadout and F >= bind and not t.S('Dazed') and not u.S('Sealed'):
            return go(bind, 'Held Instant', 'Dazed', art=True)
        if u.has('Shared Stillness') and 'Shared Stillness' in u.loadout and F >= bind and not t.S('Dazed') and not u.S('Sealed'):
            return go(bind, 'Shared Stillness', 'Dazed', art=True)
        if u.has('Slow Time') and 'Slow Time' in u.loadout and F >= 2 and not t.S('Dazed') and t.kind != 'Legend':
            return go(2, 'Slow Time', 'Dazed', art=True)
        if u.has('Mockery') and 'Mockery' in u.loadout and F >= 1 and not t.S('Dazed') and t.kind in ('elite', 'Legend', 'standard'):
            return go(1, 'Mockery', ['Dazed', 'Hatred'])
        if u.has('Wrong Meridian') and 'Wrong Meridian' in u.loadout and F >= 2 and not t.S('Weakened'):
            return go(2, 'Wrong Meridian', 'Weakened', dur=2 if u.has('Long Ache') else 1,
                      also=(lambda: self.damage(t, u.T, u)) if u.has('Blood Runs Backward') else None)
        if u.has('FALL') or (u.has('BIND/FALL') and 'FALL' in u.loadout):
            if F >= 3 and not t.S('Dazed') and not u.S('Sealed'):
                return go(2 if u.has('Bind deep') else 3, 'FALL', ['Prone', 'Dazed'], art=True)
        if u.has('Hamstring') and 'Hamstring' in u.loadout and F >= 2 and t.reach == 0 and not t.S('Immobile') and band(u, t) >= 1:
            return go(2, 'Hamstring', ['Immobile', 'Exposed'])
        if u.has('Arrest') and 'Arrest' in u.loadout and F >= 3 and t.guilty and not t.S('Sealed'):
            return go(3, 'Arrest', ['Immobile', 'Sealed'])
        if u.has('Pankration Hold') and 'Pankration Hold' in u.loadout and F >= 3 and t.held_by is None and t.kind != 'Legend' and at_close(u, t):
            ok = go(3, 'Pankration Hold', 'Immobile', dur=1)
            if t.S('Immobile'):
                t.held_by = u
            return ok
        # universal gambits: Feint to set up an ally who can't reach Guard
        if getattr(u, 'no_universal', False):
            return False
        feint = max(1, 2 - (1 if u.has('Balanced') else 0) - max(0, u.guile - 2))
        if F >= feint and t.kind in ('elite', 'Legend', 'standard') and allies_next and any(p.F + fpt(p.T) + 2 < g + 2 for p in allies_next) and pressed:
            ok = go(feint, 'Feint', 'Exposed')
            return ok
        ftf = max(1, 3 - max(0, u.guile - 2))
        if self.R['gambits'] == 'all' and F >= ftf and t.kind in ('Legend', 'elite') and not t.S('Vulnerable') and pressed:
            return go(ftf, 'Find the flaw', 'Vulnerable', dur=2)
        return False

    def support(self, u, t, acts, struck, pressed):
        """Non-attack actives worth an action right now."""
        R = self.round
        hurt = [p for p in self.pcs if p.alive() and p.HP < p.maxHP * 0.6]
        # Halo-Bearer and healers
        if u.has('Healing Press') and not getattr(u, 'hp_turn', -1) == self.turn_id:
            near = sorted([p for p in self.pcs if p.alive() and at_close(p, u) and p.vig < p.vigmax and p.HP < p.maxHP and (p is not u or u.has('Physician, Heal Yourself') and not u.once['phy'])], key=lambda p: p.HP / p.maxHP)
            if near and near[0].HP < near[0].maxHP * 0.75 and not pressed:
                u.hp_turn = self.turn_id
                amt = u.T + 1
                tgts = near[:2] if u.has('Two Hands') else near[:1]
                for i, p in enumerate(tgts):
                    a = amt if i == 0 else amt // 2
                    p.vig = min(p.vigmax, p.vig + a)
                    if p is u:
                        u.once['phy'] = 1
                use(u, 'Healing Press')
                self.L(f'    {u.name} uses Healing Press on {", ".join(p.name for p in tgts)} (vigor).')
                self.gain_halo(u) if False else None
                u.pressed_ally = True
                return True
        if u.has('Re-align') and 'Re-align' in u.loadout:
            low = [p for p in self.pcs if p.alive() and at_close(p, u) and p.HP < p.maxHP * 0.4]
            if low:
                p = low[0]
                p.HP = min(p.maxHP, p.HP + 2 * u.T)
                use(u, 'Re-align')
                self.L(f'    {u.name} re-aligns {p.name}: +{2 * u.T} HP.')
                return True
        if u.has('Vigor Wash') and 'Vigor Wash' in u.loadout and len(hurt) >= 2 and not u.once[f'vw{R}']:
            u.once[f'vw{R}'] = 1
            for p in self.pcs:
                if p.alive() and band(p, u) <= 2:
                    p.vig = min(p.vigmax, p.vig + u.T)
            use(u, 'Vigor Wash')
            self.L(f'    {u.name}: Vigor Wash, +{u.T} vigor to allies within Medium.')
            return True
        # Wall of Throne
        if u.has('Blossoming Fire') and 'Blossoming Fire' in u.loadout and R >= 2 and not u.once[f'bf{R}'] and len(hurt) >= 2 and u.F >= 0 and not struck:
            u.once[f'bf{R}'] = 1
            for p in self.pcs:
                if p.alive() and at_close(p, u):
                    p.half_until_turn = True
            use(u, 'Blossoming Fire')
            self.L(f'    {u.name}: Blossoming Fire. Allies at Close take half damage until their next turn.')
            return True
        if u.has('Aguray Mat') and 'Aguray Mat' in u.loadout and self.lit(u) and not u.once['am'] and len([e for e in self.enemies(u) if band(e, u) <= 1]) >= 2:
            u.once['am'] = 1
            use(u, 'Aguray Mat')
            self.L(f'    {u.name}: Aguray Mat, a shield of holy fire.')
            for p in self.pcs:
                if p.alive() and band(p, u) <= 1:
                    p.aguray_by = u  # no damage until the start of u's next turn
            return True
        if u.has('Petal Shield') and 'Petal Shield' in u.loadout and not struck:
            near = [p for p in self.pcs if p.alive() and band(p, u) <= (1 if u.has('Second Petal') else 0) and p.vig < p.vigmax]
            need = sum(min(u.T, p.vigmax - p.vig) for p in near)
            if need >= 2 * u.T + 2 and (R == 1 or hurt) and not u.once[f'ps{R}'] and pressed:
                u.once[f'ps{R}'] = 1
                for p in near:
                    p.vig = min(p.vigmax, p.vig + u.T)
                use(u, 'Petal Shield')
                self.L(f'    {u.name}: Petal Shield, +{u.T} vigor to {len(near)} allies.')
                return True
        if u.has('Shield Wall') and 'Shield Wall' in u.loadout and R == 1 and not u.once['sw'] and pressed and u.F < self.guard_vs(u, t):
            u.once['sw'] = 1
            for p in self.pcs:
                if p.alive() and at_close(p, u):
                    p.def_until_turn += 1
                    p.armor_until_turn += 1
            use(u, 'Shield Wall')
            self.L(f'    {u.name}: Shield Wall, allies at Close +1 Defense and +1 Armor.')
            return True
        # Unmake spells (Words of the Art): 4 Flame, once a fight, Halo 6
        if self.lit(u) and not u.S('Sealed') and u.F >= 4 and not u.once.get('unmake'):
            foes = [e for e in self.enemies(u) if band(u, e) <= 1 and not e.mob]
            if foes and 'Annihilation' in u.loadout:
                e = max(foes, key=lambda x: x.HP)
                u.F -= 4
                u.once['unmake'] = 1
                use(u, 'Annihilation')
                dmg = 2 * u.T + (u.will or 1)
                u.will = 1
                self.L(f'    {u.name}: Annihilation on {e.name}, {dmg} damage ignoring Armor.')
                self.damage(e, dmg, u)
                return True
            if foes and 'Unmake the Body' in u.loadout:
                e = max(foes, key=lambda x: x.HP)
                u.F -= 4
                u.once['unmake'] = 1
                use(u, 'Unmake the Body')
                r, _ = self.attack_roll(u, e, 0, True)
                r += u.hit + (u.will if u.will else 0)
                if r >= e.defense(u):
                    self.status(e, 'Stunned')
                    self.status(e, 'Vulnerable')
                    dmg = u.T + (u.will or 1)
                    self.L(f'    {u.name}: Unmake the Body on {e.name}: Stunned, Vulnerable, {dmg} damage.')
                    self.damage(e, dmg, u)
                else:
                    self.L(f'    {u.name}: Unmake the Body on {e.name} misses.')
                return True
        # White Hand
        if u.has('Hasten') and 'Hasten' in u.loadout and self.lit(u) and u.once['hasten'] < (2 if u.has('Borrowed Hours') else 1):
            best = max([p for p in self.pcs if p.alive() and p is not u], key=lambda p: p.F, default=None)
            if best is not None and best.F >= 6:
                u.once['hasten'] += 1
                use(u, 'Hasten')
                self.L(f'    {u.name}: Hasten. {best.name} takes a full extra turn.')
                self.pc_turn(best)
                return True
        if u.has('Haste') and 'Haste' in u.loadout and not u.S('Sealed'):
            cands = [p for p in self.pcs if p.alive() and p is not u and band(p, u) <= (2 if u.has('Haste B') else 1)]
            ready = [p for p in cands if self.enemies(p) and p.F >= self.guard_vs(p, self.pick_target(p)) >= 0]
            if ready and (pressed or u.F < self.guard_vs(u, t)):
                use(u, 'Haste')
                k = 2 if u.has('Haste') else 1  # talent A: two allies
                self.L(f'    {u.name}: Haste. {", ".join(p.name for p in ready[:k])} act{"s" if len(ready[:k]) == 1 else ""} now.')
                for p in ready[:k]:
                    tt = self.pick_target(p)
                    if tt is None:
                        break
                    if band(p, tt) > max(p.reach, 0):
                        self.move_toward(p, tt)
                    if band(p, tt) <= max(p.reach, 0):
                        p.pressed = False
                        p.press_hits = 0
                        self.do_strike(p, tt, 1)
                return True
        if u.has('Pocket of Now') and 'Pocket of Now' in u.loadout and not u.once['pon'] and u.will and u.will >= 4:
            grp = max(self.enemies(u), key=lambda e: len([x for x in self.enemies(u) if at_close(x, e)]))
            hit = [e for e in self.enemies(u) if at_close(e, grp) and not e.mob]
            if len(hit) >= 1 and grp.kind != 'mob':
                u.once['pon'] = 1
                use(u, 'Pocket of Now')
                self.L(f'    {u.name}: Pocket of Now. Time stops around {grp.name}.')
                for e in hit:
                    if e.F + e.T > u.will + u.T:
                        self.L(f'      {e.name} resists with a clash of wills.')
                        continue
                    self.status(e, 'Stunned')
                u.will = 1
                return True
        # Halo-Bearer Kindle and Flame Lance handled in kindle()
        return False

    def kindle(self, u):
        if u.path != 'Breath' or u.F < 2:
            return False
        if u.disc == 'Iron Monk':
            if u.vig < u.vigmax and u.HP < u.maxHP * 0.7:
                u.F -= 2
                u.vig = min(u.vigmax, u.vig + u.T)
                use(u, 'Kindle (self)')
                self.L(f'    {u.name} kindles their own breath: +{u.T} vigor.')
                return True
            return False
        best = None
        for p in self.pcs:
            if p is u or not p.alive() or band(p, u) > 2:
                continue
            tt = self.pick_target(p)
            if tt is None:
                continue
            short = self.guard_vs(p, tt) - (p.F + fpt(p.T) + 2)
            if 0 < short <= u.F + (1 if u.disc == 'Halo-Bearer' else 0):
                best = (p, short)
                break
        if best:
            p, n = best
            cost = max(1, n - 1) if u.disc == 'Halo-Bearer' else n
            u.F -= cost
            self.add_flame(p, n)
            self.gain_halo(u)
            if u.has('Shared Flame'):
                self.gain_halo(p)
                if u.T >= 2:
                    p.vig = min(p.vigmax, p.vig + u.T)
            use(u, 'Kindle')
            self.L(f'    {u.name} kindles {p.name}: +{n} Flame for {cost}.')
            return True
        if u.has('Flame Lance') and 'Flame Lance' in u.loadout and u.halo >= 1:
            t = self.pick_target(u)
            if t and u.F >= self.guard_vs(u, t):
                use(u, 'Flame Lance')
                self.strike(u, t, label='Flame Lance', edge=u.halo - u.Edge)
                return True
        return False

    # ----------------------------------------------------------- foe turn
    def foe_turn(self, f):
        self.turn_id += 1
        acts = self.start_turn(f)
        f.acted = True
        if not f.alive():
            return
        self.L(f'  {f.name} (' + (f'{f.bodies} bodies' if f.mob else f'HP {max(0, f.HP)}/{f.maxHP}') + f', Flame {f.F}' +
               (f', {", ".join(sorted(k for k in f.st if not k.startswith("_")))}' if f.st else '') + ')')
        pcs = self.enemies(f)
        if not pcs:
            return
        # pick a target: Hatred first, then the nearest, at random among them
        if f.S('Hatred') and f.hated is not None and f.hated.alive():
            t = f.hated
        else:
            dmin = min(band(f, p) for p in pcs)
            near = [p for p in pcs if band(f, p) <= max(dmin, f.reach) + (1 if self.R['gm'] == 'focus' else 0)]
            if self.R['gm'] == 'focus':
                t = min(near, key=lambda p: (p.HP + p.vig, p.defense()))
            else:
                t = self.rng.choice(near)
        if f.ftags.get('bounty') and not hasattr(f, 'bounty_target'):
            f.bounty_target = t
        f.st.pop('Concealed', None) if band(f, t) <= f.reach + 1 else None
        if any(w.has('Tenets') for w in self.pcs if w.alive()) and not f.guilty:
            # the Wall's tenets: the GM rules the foe guilty once it attacks someone weaker or helpless
            if t.disc != 'Wall of Throne' and (t.bloodied() or t.S('Stunned') or t.S('Prone') or self.rng.random() < 0.3):
                f.guilty = True
                self.L(f'    {f.name} breaks one of Ithiel\'s tenets: Guilty.')
        # signature
        if getattr(f, 'sig_ready', False) and not f.once['sig'] and f.F >= 3 and acts > 0:
            f.once['sig'] = 1
            if self.builds_halo(f):
                self.metrics['foe_sig_halo'] += f.halo >= 6
                f.halo = 5 if f.halo >= 10 else 0
            sig = f.ftags['signature']
            self.L(f'    ** {f.name} uses its Signature: {sig["text"].split(":")[0].strip("- *")} **')
            tg = [p for p in pcs if band(p, t) <= 1] if sig['area'] else [t]
            w = f.F
            for p in tg:
                self.strike(f, p, wager=w, exposed=True, single=False, area=True, label='Signature')
                for s in sig['st']:
                    if p.alive():
                        self.status(p, s, 2 if 'Vulnerable' in s else 1)
            f.F = 0
            acts -= 1
        if not f.moved and band(f, t) > f.reach:
            self.move_toward(f, t)
            acts -= self.pay_tax(f)
            self.check_ready(f)
        attacks = self.R['mob_attacks'] if f.mob else 9
        pressed = struck = False
        while acts > 0 and attacks > 0 and t.alive() and f.alive():
            if band(f, t) > f.reach:
                if f.S('Immobile') or f.held_by is not None:
                    break
                self.move_toward(f, t)
                self.check_ready(f)
                if not f.alive():
                    break
                if at_close(f, t) and not pressed and f.reach == 0:
                    self.L(f'    {f.name} Rushes {t.name}.')
                    if self.R.get('rush'):
                        self.press(f, t, boons=1)
                        f.def_until_turn -= 2  # Overextended
                    else:
                        self.press(f, t)
                    pressed = True
                    attacks -= 1
                acts -= 1 + self.pay_tax(f)
                continue
            self.check_ready(f)  # it attacks a Ready character from within reach
            if not f.alive():
                break
            if f.held_by is not None and f.held_by.alive() and f.held_by is not t:
                t = f.held_by
            g = self.guard_vs(f, t)
            ex = t.S('Exposed')
            gm = f.ftags.get('gambits')
            if not struck and gm and f.F < g:
                cost, sts, line = gm[0]
                if f.F >= cost and not t.S(sts[0]):
                    f.F -= cost
                    r, _ = self.attack_roll(f, t)
                    if r >= t.defense(f):
                        self.L(f'    {f.name} uses a gambit ({line.split(":")[0].strip("- *")}) on {t.name}: {r}, hit.')
                        for s in sts:
                            if s in ('Hatred',):
                                continue
                            self.status(t, s, 1)
                    else:
                        self.L(f'    {f.name} uses a gambit on {t.name}: {r}, miss.')
                        f.F = max(0, f.F - 1)
                    struck = True
                    attacks -= 1
                    acts -= 1
                    continue
            if not struck and (f.F >= g or ex) and (pressed or f.F >= g + 2 or f.mob or acts == 1 or ex):
                if f.ftags.get('area_strike') or (f.kind == 'mob' and False):
                    tg = [p for p in pcs if p.alive() and at_close(p, t)]
                    w = f.F
                    for p in tg:
                        if w >= self.guard_vs(f, p):
                            self.strike(f, p, wager=w, single=False, area=True)
                    f.F = 0
                else:
                    if self.clash_risk(f, t, f.F) and not ex and not pressed:
                        pass
                    else:
                        self.strike(f, t, twin=f.ftags.get('twin', False))
                struck = True
                attacks -= 1
                acts -= 1
                continue
            if not pressed:
                self.press(f, t)
                pressed = True
                attacks -= 1
                acts -= 1
                continue
            break
        # phase 3 escape
        self.end_turn(f)

    # ----------------------------------------------------------- the round
    def order(self):
        pcs = [p for p in self.pcs if p.alive()]
        fturns = []
        for f in self.foes:
            fturns += [f] * f.turns
        # spread repeated turns (elites and Legends) through the round
        spread = []
        groups = defaultdict(list)
        for f in fturns:
            groups[id(f)].append(f)
        while any(groups.values()):
            for k in list(groups):
                if groups[k]:
                    spread.append(groups[k].pop())
        seq = []
        i = j = 0
        while i < len(pcs) or j < len(spread):
            if i < len(pcs):
                seq.append(pcs[i]); i += 1
            if j < len(spread):
                seq.append(spread[j]); j += 1
        return seq

    def run(self, maxr=12):
        for p in self.pcs:
            p.first_curse = False
            p.circle_round = -1
            p.oath = None
            p.pressed_twice = False
            p.struck_this_turn = lambda: False
            if p.has('One More Cup') and (p.has('Bottomless Cup') or self.rng.random() < 0.5):
                p.F += 2
                p.first_curse = True
                use(p, 'One More Cup')
            if p.has('Clan Initiate'):
                p.st['Concealed'] = 99
            if p.has('Guild Blood'):
                p.guild_blood = True
        for f in self.foes:
            f.first_curse = False
            f.circle_round = -1
            f.oath = None
            f.acted = False
        self.L('Positions: the party at band 0; ' + ', '.join(f'{f.name} at {f.pos}' for f in self.foes) + '.')
        for p in self.pcs:  # Cut Before the Bow: move one band and Strike before the first round
            p.opener = False
            if self.R['sheathe'] and p.has('Cut Before the Bow') and p.alive():
                t = self.pick_target(p)
                for _ in range(2):
                    if t is not None and band(p, t) > p.reach:
                        self.move_toward(p, t)
                if t is not None and band(p, t) <= p.reach and p.F >= max(1, self.guard_vs(p, t) - 2):
                    p.pressed, p.press_hits, p.press_target = False, 0, None
                    self.L(f'  {p.name}: Cut Before the Bow.')
                    use(p, 'Cut Before the Bow')
                    self.do_strike(p, t, 1)
                    p.opener = True
        for r in range(1, maxr + 1):
            self.round = r
            for f in self.foes:
                f.int_left = {'elite': 1, 'Legend': len(self.pcs)}.get(f.kind, 0)
            for p in self.pcs:
                p.fold_left = 2 if p.has('Fold Away mastery') and self.R['outliers'] == 'old' else 1
            self.L(f'\n**Round {r}**')
            for u in self.order():
                if not u.alive():
                    continue
                if u.side == 'pc':
                    self.pc_turn(u)
                    if getattr(u, 'extra_turn', False) and u.alive():
                        u.extra_turn = False
                        self.L(f'  {u.name} takes the extra turn from Royalty Has No Steps.')
                        u.rhns_free = True
                        self.pc_turn(u)
                    u.acted_round = r
                else:
                    self.foe_turn(u)
                if not any(f.alive() for f in self.foes):
                    return r, True
                if not any(p.alive() for p in self.pcs):
                    return r, False
        return maxr, None


LOADOUT_COST = {'Judgment': 0, 'Shield Wall': 0, 'Petal Shield': 0, 'Arrest': 3, 'Blossoming Fire': 0,
                'Twin Soul Form': 0, 'Aguray Mat': 0, 'Ten Thousand Places': 0, 'Draw and Cut': 0,
                'Through the Guard': 0, 'Bottle to the Head': 0, 'Pankration Hold': 3, 'Artless Strike': 3,
                'Mockery': 1, 'Hundred Fists': 0, 'The Beetle Cuts the Lion': 0, 'Royalty Has No Steps': 0,
                'Blink Strike': 0, 'Haste': 0, 'Fold': 0, 'Slow Time': 2, 'Space Cut': 0, 'Pocket of Now': 0,
                'Hasten': 0, 'Bloody Charge': 0, 'Belligerent Oath': 0, 'Cleave Bone': 0, 'Sever Rock': 0,
                'Terrible Sight': 0, "Knight's Fury": 0, 'Hamstring': 2, 'Paralysing Dose': 2, 'Black Lotus': 0,
                'Four Knives': 0, 'Pack': 0, "Wasp's Eye": 0, 'Wrong Meridian': 2, 'Set the Bone': 0,
                'Vigor Wash': 0, 'Flame Lance': 0, 'Stop the Heart': 4, 'Re-align': 0, 'Rekindle': 2,
                'PERISH': 0, 'BURN': 0, 'FALL': 3, 'SILENCE': 2, 'SHATTER': 0, 'House of Mirrors': 4, 'BREAK': 0,
                'Distance Cut': 0, 'Blade of the Self': 0, 'Shared Stillness': 3, 'Held Instant': 3, 'Annihilation': 4,
                'Unmake the Body': 4}
ONCE = {'Ten Thousand Places', 'Aguray Mat', 'Through the Guard', 'The Beetle Cuts the Lion', 'Royalty Has No Steps',
        'Pocket of Now', 'Hasten', 'Terrible Sight', "Wasp's Eye", 'Annihilation', 'Unmake the Body', 'House of Mirrors'}


def build_party(name, T):
    return [mk(T) for mk in PARTIES[name]]


def build_foes(enc, foes, players=4):
    out = []
    for name, n in enc:
        for i in range(n):
            tag = f' {"AB"[i]}' if n > 1 else ''
            if 'Sweetie' in name:
                tag = [' (Sweetie Pie)', ' (Honey Bunch)'][i] if n == 2 else tag
            f = make_foe(foes[name], players, tag)
            if 'Sweetie' in name:
                f.name = ['Sweetie Pie', 'Honey Bunch'][i] if n == 2 else f.name
            if name in ('Blue Bellied Meng and Red Tusked Saar',):
                f.name = ['Blue Bellied Meng', 'Red Tusked Saar'][i] if n == 2 else f.name
            if name == 'KILL BOSS':
                f.HP = f.maxHP = (f.HP + 1) // 2  # leaves the fight once bloodied
            out.append(f)
    return out


STRIP = set()  # ablation: features to take away from every character ('Declare', 'Feint' or a feat name)


def one_fight(party, label, foes_db, seed=None, rules=RULES, log=False, party_tier=None):
    rng = random.Random(seed)
    enc = next(e for e in ENCOUNTERS if e[0] == label)
    T = party_tier or enc[1]
    LOG.on = log
    LOG.lines = []
    pcs = build_party(party, T)
    for p in pcs:
        for k in STRIP:
            p.feats.pop(k, None)
            if k in p.loadout:
                p.loadout.remove(k)
        p.no_declare = 'Declare' in STRIP
        p.no_universal = 'Feint' in STRIP
    fs = build_foes(enc[3], foes_db)
    fight = Fight(pcs, fs, rng, rules)
    random.seed(seed)
    r, w = fight.run()
    for p in pcs:
        HALO_END[p.name] = p.halo
    return fight, r, w


def scale(N=400, rules=RULES, parties=('templates', 'custom'), quiet=False, encounters=None):
    foes_db = load_foes()
    rows = []
    for party in parties:
        for label, T, budget, enc in ENCOUNTERS:
            if encounters and label not in encounters:
                continue
            W, R, H = 0, [], []
            HALO_END.clear()
            agg = defaultdict(list)
            cnt = Counter()
            for i in range(N):
                f, r, w = one_fight(party, label, foes_db, seed=i, rules=rules)
                W += w is True
                R.append(r)
                H.append(sum(max(0, p.HP) for p in f.pcs) / sum(p.maxHP for p in f.pcs))
                for k in ('options', 'core', 'gambits', 'loadout_opts', 'triggers', 'int_ready'):
                    agg[k] += f.metrics.get(k, [])
                cnt['sigs'] += sum(f.metrics['sig_used'].values())
                for k in ('declares', 'clashes', 'scars', 'defeats', 'pc_turns', 'interrupt_prompts'):
                    cnt[k] += f.metrics[k]
                cnt['rounds'] += r
            m = lambda k: st.mean(agg[k]) if agg[k] else 0
            row = dict(party=party, label=label, T=T, budget=budget, win=W / N, rounds=st.mean(R), hp=st.mean(H),
                       opts=m('options'), core=m('core'), gamb=m('gambits'), lo=m('loadout_opts'), trig=m('triggers'),
                       intr=m('int_ready'), **{k: cnt[k] / N for k in ('sigs', 'declares', 'clashes', 'scars', 'defeats')},
                       int_per_round=cnt['interrupt_prompts'] / max(1, cnt['rounds']),
                       declare_share=cnt['declares'] / max(1, cnt['pc_turns']))
            rows.append(row)
            if not quiet:
                print(f"{party:9s} {label:28s} T{T} {budget:8s} win {row['win']:4.0%} {row['rounds']:4.1f}r HP {row['hp']:4.0%}"
                      f" | opts {row['opts']:4.1f} = core {row['core']:.1f} + gambits {row['gamb']:.1f} + loadout {row['lo']:.1f}"
                      f" | events/turn {row['trig']:.1f} | interrupts ready per enemy Strike {row['intr']:.1f}"
                      f" | sig {row['sigs']:.2f} clash {row['clashes']:.1f} scar {row['scars']:.1f} down {row['defeats']:.1f}")
    return rows


VARIANTS = {
    'current rules': {},
    'old: one interrupt every turn': dict(pc_interrupts='turn'),
    'old: Signature at Halo 10': dict(signature_halo=10),
    'old: seven shared gambits': dict(gambits='all'),
    'old: Declare is a choice': dict(declare='choice'),
    'old: outliers unfixed': dict(outliers='old'),
    'old: Scar every fight': dict(scar_ready=1.0),
    'no Halo gate on big powers': dict(nuke_halo=0),
    'old: stat-block foes': dict(foe_hp=1.0, foe_hit_T=0, foe_edge_T=0),
    'first playtest rules': dict(pc_interrupts='turn', signature_halo=10, gambits='all', declare='choice',
                                 outliers='old', scar_ready=1.0, nuke_halo=0, foe_hp=1.0, foe_hit_T=0, foe_edge_T=0),
    'no Scars': dict(scar=False),
    'GM focuses the most hurt': dict(gm='focus'),
    # December 2026 rules update (clash margin, Rush, basic actions, cover, Difficult, Halo cooling)
    'before the December update': dict(clash_rule='old', rush=False, basic=False, halo_carry=False, shaken=False, legend_window=False),
    'old: clash bids the whole pool': dict(clash_rule='old'),
    'no Rush trade-off': dict(rush=False),
    'no Guard Up, Gather, Ready or Aim': dict(basic=False),
    'no Halo carried between fights': dict(halo_carry=False),
    'no shaken foes': dict(shaken=False),
    'old: foes don\'t build Halo': dict(foe_halo=False),
    'ranged foes in light cover': dict(cover_foes=1),
    'ranged foes in heavy cover': dict(cover_foes=2),
    'ranged characters on both sides in light cover': dict(cover_foes=1, cover_pcs=1),
    'Difficult ground: Sprint to leave (current)': dict(difficult='leave'),
    'Difficult ground: Sprint to enter (old)': dict(difficult='enter'),
    # open proposals
    'Guard floor 1 against Presses': dict(guard_floor=1),
    'Guard floor = Tier against Presses': dict(guard_floor='tier'),
    'old: Legends clear fresh statuses': dict(legend_window=False),
    'Halo 6+ counts one Tier higher for Scale': dict(halo_tier=True),
}


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args[0] == 'list':
        for e in ENCOUNTERS:
            print(e[1], e[2], e[0])
    elif args[0] == 'log':
        party = args[3] if len(args) > 3 else 'templates'
        seed = int(args[2]) if len(args) > 2 else 1
        f, r, w = one_fight(party, args[1], load_foes(), seed=seed, log=True)
        print('\n'.join(LOG.lines))
        print(f'\nResult: {"party wins" if w else "party loses" if w is False else "unfinished"} in {r} rounds.')
        for k, v in STATS.items():
            print(k, dict(v))
    elif args[0] == 'scale':
        scale(int(args[1]) if len(args) > 1 else 400)
    elif args[0] == 'variants':
        N = int(args[1]) if len(args) > 1 else 300
        pick = args[2:]
        for name, v in VARIANTS.items():
            if pick and not any(k.lower() in name.lower() for k in pick):
                continue
            HALO_END.clear()
            print('==', name)
            scale(N, rules=dict(RULES, **v))
    elif args[0] == 'usage':
        N = int(args[1]) if len(args) > 1 else 200
        STATS.clear()
        scale(N, quiet=True)
        for k, v in STATS.items():
            print(k, sorted(v.items(), key=lambda x: -x[1]))
