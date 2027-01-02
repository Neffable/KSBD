---
title: Mock fights
---

# Mock fights

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

Before anyone plays at a table, the core numbers were tested with simulated fights: thousands of runs of the bare combat engine, to find out whether fights last 3 to 5 rounds, whether the encounter budget means what it says, and whether the game holds together from Tier I to Tier V. The simulator is in the repository at `tools/combat-sim/sim.py`.

## Method

- **The party**: four player characters, one of each Path (Iron, Edge, Breath, Art), using each Path's Defense, HP and Armor from [Characters](characters.md), a weapon worth +1 damage, and the Guard formula.
- **The engine**: Press, Strike, Flame, Guard (with the Press reduction), damage bonus, Armor, crits, Scale, mobs, elites and Legends, as written in [Combat](combat.md) and [Foes and encounters](foes.md).
- **Tactics**: each character Presses, then Strikes with all their Flame once it beats the target's Guard. The party clears mobs first, then focuses the foe with the lowest Guard. Foes pick targets at random.
- **Left out**: abilities, tree nodes, Halo and Signatures, Declare, healing, movement and terrain. Real characters are stronger than these, so the results are a floor. A fight the simulation calls Hard should feel Standard to Hard at the table.
- Each line is 2,000 fights.

## What the first numbers did

| Problem | What the simulation showed |
| --- | --- |
| **Fights slowed down as Tiers rose** | A standard fight took 4.1 rounds at Tier I and 6.1 at Tier V. Guard rises with Tier, but Flame came in at the same 1 a turn, so high-Tier characters spent more turns Pressing before they could Strike |
| **Elites were worth far more than 2 points** | Double HP and two turns made two elites and two standard foes (a Hard budget) a 12–31% win |
| **Legends were unbeatable at their cost** | A lone Legend at the party's Tier won 80% of fights against the party |
| **Big mobs hit too hard** | A boon for every three bodies, plus +1 damage for every two, made an eight-body mob roll like an elite |

## What changed

1. **Flame per turn scales with Tier**: +1 at Tiers I–II, +2 at III–IV, +3 at V ([Combat](combat.md)). Fight length is now flat across Tiers.
2. **Foe HP per Tier drops from 4 to 3**, so a standard foe is 6 + 3 × Tier. (Since December 2026 a stat block prints half more, 9 + 4.5 × Tier.)
3. **Elites** have half again a standard foe's HP (not double) and a damage bonus of Tier + 1.
4. **Legends** have ¾ of (standard HP × player characters) and a damage bonus of Tier + 2.
5. **Mobs** get one boon at six or more bodies, and +1 damage per three bodies.
6. **Deadly budget** is now player characters + 3, not × 2. A Legend alone is a Hard fight, and a Legend with one helper is Deadly. (All budgets changed later: see [Bigger budgets](#bigger-budgets) and [Smaller budgets](#smaller-budgets).)
7. **Encounter advice**: no more than one standard foe per player character. Foe turns matter more than foe HP.

The sample foes on [Foes and encounters](foes.md) were recalculated with these numbers.

## Results with the tuned numbers

| Fight | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Standard: 4 standard foes | 4.0 rounds, won 100%, 73% HP left | 3.9, 100%, 70% | 4.2, 100%, 65% |
| Standard: 2 elites | 3.3, 100%, 69% | 3.1, 100%, 69% | 3.2, 100%, 72% |
| Standard: 2 mobs of 5 + 2 standard | 4.2, 100%, 70% | 4.6, 100%, 61% | 4.7, 100%, 62% |
| Hard: 2 elites + 2 standard | 5.4, 77%, 27% | 5.4, 73%, 23% | 6.0, 61%, 17% |
| Hard: a Legend alone | 4.2, 79%, 31% | 3.6, 92%, 42% | 3.6, 93%, 44% |
| Deadly: a Legend + 1 standard | 4.8, 47%, 13% | 4.6, 63%, 19% | 4.8, 65%, 20% |
| A Legend one Tier above the party | 3.7, 0% | 3.9, 2% | 4.3, 2% |

Read each cell as average rounds, how often the party won, and the party's HP left at the end.

- **Fight length** now sits at 3 to 6 rounds at every Tier, close to the 3–5 target.
- **Budgets** sort fights the way their names say, from Standard (always won, about a third of HP spent) to Deadly (about a coin flip without abilities).
- **A Legend one Tier up can't be beaten head-on.** That's intended: it has to be made [Exposed](power-scale.md#how-tiers-interact-in-a-fight) first, through a plan, a true name or a broken contract.

## Attribute spreads

[Attributes](characters.md#attributes) change Max HP (Might), Defense (Grace) and Flame at the start of a fight (Wits). Each spread below was run with every player character on the same Body spread, the most lopsided case, in the tree-build engine with no tree nodes. Gambit costs, Halo and Vigor (the Spirit group's numbers) aren't in it.

The first run, with Might at ±2 HP, suggested Grace was the weak pick. A second run raised one Attribute at a time from the 2, 2, 2 baseline and showed something else: Grace and Wits were worth about the same (about 8 points of win odds per dot, averaged over Hard and Deadly fights at Tiers I and III), and Might was worth almost twice as much (about 14). So Might was cut to **±1 Max HP**, and Grace was left alone. With that change, all three are worth about 7 to 8 points a dot.

| Body spread (Might, Grace, Wits) | Deadly, Tier I (old rule) | Deadly, Tier III (old rule) | Deadly, Tier I (new rule) | Deadly, Tier III (new rule) |
| --- | --- | --- | --- | --- |
| 2, 2, 2 (baseline) | 16% | 21% | 14% | 22% |
| 3, 1, 2 | 23% | 28% | 15% | 23% |
| 3, 2, 1 | 25% | 26% | 17% | 20% |
| 2, 3, 1 | 18% | 23% | 17% | 21% |
| 2, 1, 3 | 16% | 21% | 16% | 20% |
| 1, 2, 3 | 10% | 16% | 15% | 20% |
| 1, 3, 2 | 10% | 18% | 15% | 25% |

These numbers are gone: since the end of December 2026 Attributes give [perks](#attribute-perks) instead.

Deadly is a Legend + 1 standard. Old-rule cells are from 1,500 fights each, new-rule cells from 2,000. Under the old rule a whole party's spread moved Deadly odds from 10% to 25%; under the new one every spread lands within a few points of the baseline, which is about the noise in a run this size. Defense also stops gambits, which foes don't use in this engine, so if anything Grace is still a touch underrated here.

## Tree builds

After the tree redesign, a second script, `tools/combat-sim/builds.py`, adds real tree builds to the bare engine. Each build is a party of four built the same way, with the nodes a character can afford at that Tier (about 7 nodes at Tier III, about 13 at Tier V, the rest of the XP going to Discipline abilities). Only the flat, always-on part of each node is modelled: damage bonus, Armor, Defense, HP, starting Flame, damage and Flame riders, and the built-in costs of Pattram's round-4 curse and Single Point's self-damage. Each cell is the win rate from 1,500 fights, with the average number of rounds in brackets.

These tables are from the December 2026 style pass (2,000 fights a cell); see the December 2026 bullet below for what changed. The Ki Rata rows are newer (8,000 fights a cell): see [The deadliest style](#the-deadliest-style). So are the Murderous Blade rows (3,000 fights a cell): see [The hungry blade](#the-hungry-blade).

**Tier III**

| Build | Hard: 2 elites + 2 standard | Hard: Legend alone | Deadly: Legend + 1 standard |
| --- | --- | --- | --- |
| Bare engine | 43% (5.5r) | 64% (4.3r) | 23% (5.0r) |
| Cutting | 62% (5.0r) | 84% (3.5r) | 42% (4.6r) |
| Sword Law | 74% (4.9r) | 90% (3.3r) | 55% (4.5r) |
| Pattram Sword Hand | 84% (4.4r) | 93% (3.0r) | 70% (4.1r) |
| Ki Rata, first fight of a session | 77% (3.9r) | 94% (2.3r) | 74% (3.2r) |
| Ki Rata, later fights | 82% (3.9r) | 96% (2.3r) | 81% (3.2r) |
| Murderous Blade | 84% (4.2r) | 83% (3.1r) | 62% (3.9r) |
| Krayu Mat | 59% (5.7r) | 90% (3.7r) | 54% (4.8r) |
| Head of John | 85% (5.7r) | 94% (3.9r) | 68% (5.1r) |

**Tier V**

| Build | Hard: 2 elites + 2 standard | Hard: Legend alone | Deadly: Legend + 1 standard |
| --- | --- | --- | --- |
| Bare engine | 38% (5.9r) | 76% (4.1r) | 30% (5.1r) |
| Cutting | 68% (5.7r) | 94% (3.2r) | 65% (4.7r) |
| Sword Law | 68% (5.1r) | 93% (3.2r) | 60% (4.6r) |
| Pattram Sword Hand | 82% (4.8r) | 99% (2.4r) | 82% (4.1r) |
| Ki Rata, first fight of a session | 84% (3.8r) | 98% (1.9r) | 86% (3.0r) |
| Ki Rata, later fights | 88% (3.8r) | 98% (1.9r) | 89% (2.9r) |
| Murderous Blade | 88% (4.5r) | 91% (3.0r) | 75% (3.9r) |
| Krayu Mat | 60% (6.3r) | 95% (3.6r) | 66% (5.1r) |
| Head of John | 78% (6.3r) | 97% (3.7r) | 74% (5.2r) |

What this showed, and what changed:

- **HP nodes were too strong.** In this engine an extra 2 HP per Tier on every character moved a Deadly fight by 25 to 30 points, more than any damage node. Every "+2 HP per Tier" tree node is now "+1 HP per Tier" (Old Shell, Ancient Hide, Train Until You Vomit, Steaming Body, Starve Untroubled, Gem Weight, Mendicant's Body). The same bonus on the Kind Person Origin and the Iron Body talent is unchanged for now.
- **Some new riders stacked too well.** These were cut back: *All or Nothing* (+2 damage, and only on a Declared all-in Strike; half your Tier since [one of each style](#one-of-each-style)), *Three Blows* and *Exhausted Killer* (+2, not +Tier), *Predator's Hunger* (+1 to hit, not damage), *First Touch* (+1), *First Blood* (+1 starting Flame, +2 with its upgrade), *A Few Serious Blows* (+2, or +Tier against a higher-Tier foe), and *Older Than Gods* (now extends Primal Movement to every Legend instead of adding damage).
- **Read the spread with care.** Trees whose nodes are mostly flat numbers (Pattram, Ki Rata, Head of John) look strongest here, because the script can credit them in full. Trees built on movement, statuses, gambits and areas (Cutting's Severance, Murderous Blade's drain, Krayu Mat's protection, and most of the Art) look weaker than they are, because it can't. The result to trust is that no build but Ki Rata, which is meant to, wins more than about 85–90% of Deadly fights, and that nothing else stands out the way the uncut Pattram build did (it won 99%).
- **December 2026 style pass.** Before it, Deadly at Tier III / V was Pattram Sword Hand 78% / 87%, Ki Rata 69% / 90%, Head of John 73% / 78% and Murderous Blade 42% / 46%. Three trims and one boost: *A Few Serious Blows* +1 (was +2; still +Tier against a higher-Tier foe), *Kill to Rest* 1 Flame (was 2), *Eight Points* adds half your Tier, rounded up (was your Tier), *Skull Like a Stone* no longer adds Armor while bloodied (it now stops you being knocked Prone while bloodied), and *Frenzy* counts foes you've left bloodied as well as foes you've dropped. The script also got more honest: Murderous Blade's *Feed Now* and *Choke on It* are now played (most of its gain came from that), and Pattram's round-4 curse now applies at Tier V too, lifted only while bloodied, as the build has no *Terrible Sight*. After: Pattram 70% / 82%, Ki Rata 62% / 74%, Head of John 68% / 74%, Murderous Blade 62% / 70%. Pattram's Tier V number is now level with Pankrash (84%) and Medicine Palm (80%) rather than above them.
- Every build sits well above the bare engine. That's expected, since the bare engine was always meant as a floor. If table play finds fights too easy, raise encounter budgets before cutting tree nodes.

### The deadliest style

In the lore Ki Rata is the most dangerous fist art there is, but in the tables above it used to trail Pattram Sword Hand (Deadly 62% against 70% at Tier III, 74% against 82% at Tier V). Now it's built to lead, by hitting one foe harder, and its price went up with it.

(These tables came before [one of each style](#one-of-each-style), which changed Ki Rata, Pattram, Sword Law and Sword Souls the most.)

- **Stronger:** *Single Point* gives your Tier in damage against a foe you've Pressed this turn (was +1 per Press), *Eight Points* adds 5 damage against one foe (was half your Tier), and *Breathing Method* also gives 1 Flame on a Press that hits.
- **More dangerous:** every Flame you put into a Strike over your Tier + 2 (or 6, if that's higher) costs you 1 HP. *Ten-Point Blow*'s keystone halves that, and *Hidden Channel* spares you once a fight. The Form shuts out your other styles' passives, and the GM gains 1 Doom the first time it's seen each session. Being Dazed, Stunned, knocked Prone or beaten in a clash breaks your focus.

The script counts the self-damage, and the "first fight" rows have the GM spending every Ki Rata fighter's Doom in that one fight, 1 a round, on Flame for the biggest foe. Its Ki Rata fighters choose their wager: at most 8 Flame until the keystone, and never enough to drop themselves if they can help it. 8,000 fights a cell. The last two columns put one Ki Rata fighter with three bare characters, which is closer to a real party, and average the three fights.

| Build | Tier III Deadly | Tier V Deadly | Three-fight average, III / V | One in a bare party, III / V |
| --- | --- | --- | --- | --- |
| Ki Rata, first fight of a session | 74% | 86% | 81% / 89% | 66% / 72% |
| Ki Rata, later fights | 81% | 89% | 87% / 92% | 70% / 74% |
| Pattram Sword Hand | 72% | 82% | 84% / 88% | 55% / 58% |
| Head of John | 72% | 76% | 84% / 84% | 52% / 53% |
| Sword Souls | 63% | 85% | 83% / 95% | 62% / 72% |

Deadly at the other Tiers, four of the build:

| Build | Tier I | Tier II | Tier IV |
| --- | --- | --- | --- |
| Ki Rata, first fight / later fights | 71% / 80% | 70% / 81% | 79% / 85% |
| Pattram Sword Hand | 76% | 74% | 75% |

- **It kills big foes fastest.** A lone Legend falls in 2.3 rounds at Tier III and 1.9 at Tier V, against 3.0 and 2.4 for Pattram.
- **It isn't the best at everything.** At Tier III, against 2 elites and 2 standard foes, Murderous Blade (84%), Pattram (87%) and Head of John (83%) still beat it (77% to 82%). In the first fight of a session at Tiers I and II, four Ki Rata fighters fall a little behind Pattram, because the GM has four Doom to spend. One in a mixed party still wins more Deadly fights at Tiers III and V than any style but Medicine Palm, whose doctors do more at Tier V.
- **What the last change did.** Self-damage was first your Tier in HP at 8+ Flame, and *Eight Points* was twice your Tier. That made one HP cost cover every big Strike, and Tier V too strong (91% to 93% of Deadly fights). Now you choose how much to pay, and *Eight Points* is a flat 5: the same as your Tier at Tier V, and nearly what it was at Tier III, where cutting it to your Tier dropped Ki Rata 5 points.
- **Why the limit is never under 6.** With Tier + 2 alone, a Tier I fighter paid blood for any Strike that could get past a Legend's Guard, and Deadly wins fell to 51% to 60%. A floor of 5 fixed that, but four Ki Rata fighters still trailed Pattram in the first fight of a session at Tier III (69% against 72%). At 6 they lead there, and Tiers IV and V don't change.
- **What total concentration costs.** The script's foes don't normally use statuses or clash, so the tables above don't show it. For this one, each elite and Legend tries to Daze someone once a round, a Ki Rata fighter first, and then goes for whoever is Exposed. Deadly wins, four of the build / one in a bare party, 4,000 fights a cell, no Doom:

| Build | Tier III: Daze instead of a Strike | Tier III: Daze as well as a Strike | Tier V: Daze instead of a Strike | Tier V: Daze as well as a Strike |
| --- | --- | --- | --- | --- |
| Ki Rata, without the rule | 91% / 73% | 73% / 45% | 92% / 74% | 84% / 50% |
| Ki Rata | 91% / 66% | 72% / 32% | 93% / 65% | 83% / 35% |
| Ki Rata, with *Monk's Silence* | 90% / 67% | 72% / 31% | 92% / 67% | 82% / 39% |
| Ki Rata with *Outside the Moment* | 99% / 73% | 92% / 39% | 99% / 73% | 97% / 46% |
| Pattram Sword Hand | 86% / 58% | 62% / 26% | 91% / 53% | 73% / 25% |

- **It's a price for the lone master.** One Ki Rata fighter whose foes go after their focus wins 7 to 15 fewer Deadly fights in a hundred, and is still ahead of Pattram. *Monk's Silence* makes little difference here. Four of them hardly notice, since only one is open at a time and they hit back just as hard. Foes that give up a Strike to do it are easier to beat overall, so it pays most for a foe whose Strike Dazes or knocks Prone by itself, with a friend to take the opening. `python3 tools/combat-sim/builds.py focus` runs this table.
- **Why the dodge costs 3 Flame.** *Outside the Moment* was first a free miss once a fight, on top of *Coil Away*. One fighter with both in a bare party won 70% / 78% of Deadly fights at Tiers III / V (55% / 63% without), and four of them won every fight. Then it spent *Coil Away*'s one use and 3 Flame: 58% / 69%. (*Coil Away* is once a round now, and the dodge is still once a fight.) At Tier III the fighter gives up *First Touch* and *Empty the Lungs* for the branch.
- **Halving one Strike is strong in fours, whoever has it.** *Coil Away* alone takes four Ki Rata fighters from about 80% to 96% of Deadly fights at Tier III, and it would take four Pattram fighters from 71% to 89%. The rows in the tables above don't have it. If a whole table plays this branch, raise the budget. At Tier II, where *Coil Away* sat at the time, one fighter who took it won no more than one who didn't. It is a Tier I node now.
- The 46th Strike, Ten-Point Blow's area, Stop Time and the capstone aren't in these numbers, nor is being hunted.

### The style for crowds

[Sword Souls](styles.md#sword-souls) had never been in the script. It's now meant to stand just behind Ki Rata against one great foe, and ahead of every style against many. 3,000 fights a cell. *Sword Souls* here is Answering Blade, Quick Whistle, A Lifted Hand, Will Alone, Blades in Orbit, Many Edges, Hungry Steel and Blades Already Drawn at Tier III; Tier V adds Crushing Weight, Thousand Edges, Blood Draining Sword Soul, Death Poetry, Scatter the Field, Wreck the Ground and Cleave the Mountain.

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Sword Souls | 92% | 96% | 64% | 99% | 100% | 84% |
| Ki Rata, first fight of a session | 77% | 94% | 74% | 84% | 98% | 86% |
| Ki Rata, later fights | 82% | 96% | 81% | 88% | 98% | 89% |
| Pattram Sword Hand | 87% | 93% | 72% | 84% | 99% | 83% |

One character with the build in a bare party, which is closer to a real one:

| One of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Sword Souls | 68% | 82% | 35% | 72% | 92% | 53% |
| Ki Rata, first fight of a session | 64% | 84% | 51% | 66% | 90% | 61% |
| Ki Rata, later fights | 67% | 87% | 55% | 68% | 91% | 63% |
| Pattram Sword Hand | 62% | 73% | 33% | 50% | 83% | 35% |

`python3 tools/combat-sim/builds.py crowds` plays three fights far over budget, with four of each build:

| Four of the build | Tier III: 4 mobs of 6 + 2 standard | Tier III: 7 standard | Tier III: 2 elites + 3 mobs of 6 | Tier V: 4 mobs of 6 + 2 standard | Tier V: 7 standard | Tier V: 2 elites + 3 mobs of 6 |
| --- | --- | --- | --- | --- | --- | --- |
| Sword Souls | 100% | 99% | 41% | 100% | 100% | 100% |
| Ki Rata, first fight of a session | 12% | 46% | 3% | 29% | 61% | 6% |
| Pattram Sword Hand | 31% | 47% | 13% | 40% | 28% | 14% |
| Pankrash | 41% | 56% | 12% | 59% | 53% | 24% |

- **The old orbit was too strong.** It dealt your full Tier to every foe at Close from the first node, with no roll. Four such fighters won 82% of Deadly fights at Tier III, more than Ki Rata. Orbit damage is now half your Tier, hits one foe until *Blades in Orbit*, and no longer reaches every foe at Short.
- **Many Edges had no real limit.** It gave up to your Tier in damage if you carried enough blades. It now stops at +2, or +3 with *Thousand Edges*. The table assumes six weapons.
- **The crowd numbers are the upper end.** The script has no range bands, so it counts half the living foes as at Close to every fighter, and only this build's area Strikes are modelled. Other styles' areas (*Wide Arc*, *Terrible Sight*, *Ten-Point Blow*) would close some of the gap.
- **Watch it at Tier V.** If crowds melt too fast at the table, take the damage out of *Hungry Steel* first.
- Being Sealed, riding, reach, the shield branch and the capstone aren't in these numbers. Sealed matters most at Tiers I and II, where it switches the whole Form off.

### The hungry blade

*The tree has been rebuilt since: see [Murderous Blade, reworked](#murderous-blade-reworked). This section is about the older one.*

[Murderous Blade](styles.md#murderous-blade) used to need feeding only at rests, so its price hardly ever mattered in a fight, and from Tier II every kill healed all your HP. Now it has Hunger: up to +3 damage, paid for in blood. It's meant to be strong, but behind Ki Rata against one great foe and behind Sword Souls against anything. 3,000 fights a cell. *Murderous Blade* here is Drinking Edge, Taste, Scent of Blood, Frenzy, Drink the Fire, Starve the Blade, Choke on It and Feed Now at Tier III; Tier V adds Soul Draw, Never Sated, Long Draught, Loose the Leash, Deep Cut and Red Mouth.

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Murderous Blade | 84% | 83% | 62% | 88% | 91% | 75% |
| Ki Rata, first fight of a session | 77% | 94% | 74% | 84% | 98% | 86% |
| Sword Souls | 91% | 96% | 63% | 99% | 99% | 86% |
| Pattram Sword Hand | 86% | 93% | 71% | 84% | 99% | 84% |
| Cutting | 63% | 82% | 42% | 65% | 94% | 63% |

With one character of the build in a bare party, Deadly comes out at 36% and 46% (Tier III and V), against 51% and 61% for Ki Rata and 38% and 52% for Sword Souls.

- **Hunger is worth having, and it costs.** Without Hunger the same party wins 58% of Deadly fights at Tier III and 71% at Tier V, about 5 points less. In return the weapon drinks about 3 HP a fight from each fighter's side at Tier III, and about 4 at Tier V.
- **The drink sets the balance.** At twice your Tier in HP, starting a fight hungry was worse than starting it fed. At your Tier + 1, it's about even, so *Starve the Blade* is a gamble and not a trap or a free bonus.
- **Tier I is safe.** With only *Drinking Edge* and *Scent of Blood*, a Tier I party wins 34% of Deadly fights, against 40% for Sword Law. *Hunger* adds about 14 points there, more than at any other Tier.
- **Frenzy now stops at +2** (was your Tier), because Hunger does the same job.
- **The script plays it plainly.** It never holds back a Strike on purpose to get hungrier, and a real player will. If the style looks too strong at the table, raise the drink first.
- The Bargain, the capstone, and feeding at rests aren't in these numbers.

## Tree builds, round 2: statuses, interrupts and support

The script now also models statuses on foes (Exposed, Stunned, Weakened, Vulnerable, Poisoned with its purge action, Dazed), gambits from trees, an interrupt (Stagger Aside), vigor (capped at a quarter of HP) and healing. That lets it test four trees whose value isn't in flat numbers: Pankrash (Artless Strike, Stagger Aside, The Circle), Medicine Palm (Healing Press, Two Hands, Wrong Meridian), Pilgrim Fist (Road Stance, Dance at the Crossroads) and The Shadow Arts (the ambush, Coated Edge, Paralysing Dose). Support trees are also tested as one character with the build plus three bare characters, which is closer to a real party.

Tier III, whole party with the build (win % and mean rounds):

| Build | Hard: 2 elites + 2 standard | Hard: Legend alone | Deadly: Legend + 1 standard |
| --- | --- | --- | --- |
| Bare engine | 43% (5.6r) | 67% (4.2r) | 24% (5.0r) |
| Pankrash | 83% (5.1r) | 91% (3.6r) | 65% (4.8r) |
| Medicine Palm | 48% (8.3r) | 85% (5.8r) | 30% (7.5r) |
| Pilgrim Fist | 80% (5.7r) | 92% (3.7r) | 64% (5.0r) |
| The Shadow Arts | 63% (5.6r) | 88% (3.7r) | 44% (5.1r) |

One character with the build, three bare:

| Build | Tier III Hard | Tier III Deadly | Tier V Hard | Tier V Deadly |
| --- | --- | --- | --- | --- |
| Bare engine | 41% | 23% | 36% | 31% |
| Medicine Palm | 54% | 37% | 63% | 59% |
| Pilgrim Fist | 54% | 33% | 41% | 37% |
| Pankrash | 56% | 30% | 55% | 50% |
| The Shadow Arts | 52% | 36% | 51% | 51% |

What this showed, and what changed:

- **Artless Strike didn't work as written.** It made a foe Exposed "to your next Strike this turn", but a gambit takes the place of your Strike, so there was no Strike left to use it. Pankrash scored below the bare engine. It's now a gambit that *is* a Strike: pay 3 Flame on top of your wager, and the Strike has no Guard requirement and ignores Scale. Its keystone lowers the cost to 2 (it was 2, then 1). With that, Pankrash sits with the strong flat-number trees.
- **Healing Press with Two Hands was the strongest support.** A healer reaching two allies a turn added about 30 points to a Tier V party. Two Hands is now Tier III, and the second ally regains half as much. A party of four healers is slow (8 rounds at Tier III), which is fine since nobody builds one.
- **Pilgrim Fist and The Shadow Arts are in the pack.** Pilgrim Fist's support (one Flame to allies at the start) is modest at Tier V; watch it at the table. The Shadow Arts gets most of its value from the opening ambush and poison.
- Sealed, Immobile, Prone and movement still aren't modelled, because the script's foes have no interrupts, Art or positioning.

## Cross-style combos

Since 31 December 2026, [bonuses from different styles add up](styles.md#bonuses-add-up). Before that, only the biggest style's bonus counted on an attack. An early test had warned that stacking added 12 to 18 points, but it gave the second style away for free, and Sword Law gave far more damage then.

`python3 tools/combat-sim/stacking.py` charges for it: a fighter spends the same XP on one style, or on one style and a few cheap abilities from others, Forms included. It takes each mix's best build. Wins in 100 at Tier V, in fights hard enough that nobody wins them all, about 2,400 for each number. "Old" is the same mix under the old rule, roughly.

| Build | In a party | Old | Alone | Old |
| --- | --- | --- | --- | --- |
| Sword Law | 26 | | 68 | |
| + *Wisdom* (Empty Palms) | 28 | 25 | 86 | 77 |
| + *All or Nothing* (Cutting), *No Going Back* (Medicine Palm) | 20 | 14 | 71 | 49 |
| Pattram Sword Hand | 19 | | 35 | |
| + *Wisdom* | 20 | 20 | 50 | 41 |
| + *Naked Instrument* (Sword Law), *All or Nothing*, *No Going Back* | 19 | 16 | 57 | 26 |
| Murderous Blade | 37 | | 77 | |
| + *Wisdom* | 44 | 44 | 88 | 86 |
| + *Naked Instrument*, *All or Nothing*, *No Going Back* | 37 | 29 | 78 | 67 |
| The Art of Cutting | 38 | | 98 | |
| + *Wisdom* | 40 | 40 | 99 | 99 |
| Howl of the Cursed | 31 | | 81 | |
| + *Wisdom* | 34 | 33 | 90 | 89 |
| Ki Rata, for comparison | 51 | | 92 | |

What this showed:

- **Mixing pays now, and doesn't take over.** In a party, piling up damage from three or four styles comes out about level with going deep in one. Under the old rule it was a waste of XP. No mix passed Ki Rata in a party.
- **Alone it's worth more.** Pattram gains the most, 15 to 30 points at Tier V, because it's the weakest of these alone. It still finishes behind the others.
- ***Wisdom* is the best cheap pick.** It costs 6 XP with its Form and adds your Tier in damage to a first Strike. It was already good under the old rule. The script lets it work on any foe, when it really has to be the weakest one, so its numbers here are a little high.
- **Before Tier V, mixing usually costs you.** At Tiers II and III most mixes are 0 to 10 points behind one style, and more if they carry in Demon Flips the Cart's fire. The Art of Cutting loses 11 to 20 points at Tier III and more at Tier IV, because its best abilities come late. *Wisdom* is the exception: it puts Sword Law and Pattram 2 to 5 points ahead at Tier III.

Only these five main styles were tried. Movement, control and capstones aren't in the script, so what a deep style gives up by mixing is worth more at the table than here.

## The doctors' oath

[Medicine Palm](styles.md#medicine-palm) was rebuilt around an oath to do no harm, with three ways to play it, and all three are in the script. *Healer* has the Blood Flower Manual, *sworn doctor* has Quiet Hands and puts foes to sleep, and *fallen doctor* has renounced the oath for the Forbidden Points. The older Medicine Palm rows on this page are from before the rebuild. 3,000 to 4,000 fights a cell.

One doctor in a bare party, which is closer to a real one:

| One of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Medicine Palm, healer | 47% | 77% | 39% | 61% | 96% | 69% |
| Medicine Palm, sworn doctor | 62% | 74% | 31% | 75% | 94% | 66% |
| Medicine Palm, fallen doctor | 54% | 82% | 41% | 51% | 89% | 54% |
| Pattram Sword Hand | 61% | 74% | 34% | 51% | 85% | 37% |
| Pankrash | 53% | 70% | 29% | 54% | 87% | 46% |
| Ki Rata, later fights | 67% | 87% | 55% | 68% | 91% | 63% |

Four doctors together:

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Medicine Palm, healer | 26% | 70% | 18% | 87% | 99% | 90% |
| Medicine Palm, sworn doctor | 81% | 31% | 8% | 96% | 97% | 82% |
| Medicine Palm, fallen doctor | 68% | 95% | 67% | 83% | 98% | 86% |
| Pattram Sword Hand | 87% | 94% | 71% | 83% | 99% | 82% |
| Pankrash | 82% | 91% | 62% | 85% | 98% | 80% |
| Ki Rata, later fights | 82% | 96% | 81% | 88% | 98% | 89% |

- **Sleep doesn't lock a fight down.** It takes three different statuses from the same doctor, so usually two turns on one foe, while everyone else is still being hit. Hard fights with four sworn doctors last 5.5 rounds, longer than with fighters. In the full-rules table, one doctor who works for it puts a foe to sleep in about one fight in five to one in two where the fight has a foe that can sleep.
- **Bosses stay bosses.** A Legend is only Stunned, once a fight, and it clears a status each round. Sworn doctors alone are poor at Tier III against one, which is the price of the style.
- **Four healers were close to unbeatable at Tier V.** Each brought their own *Last Press*, and they won 99% of fights. Now only one *Last Press* works in a fight, however many doctors are in it.
- **Long Ache holds the sworn doctor up.** Without it, statuses run out before the third arrives and four of them win under one fight in ten at Tier V.
- **A real party hardly moves.** In the full table, with Ama as a doctor who keeps the oath, the custom party wins 88% of Hard and Deadly fights when she heals first and 89% when she works to put foes to sleep. It was 87% with the old tree.
- **A choice of points.** *Point of Pain* used to give both Immobile and Dazed, and is now a choice between them (see [Statuses that came too easily](#statuses-that-came-too-easily)).

`python3 tools/combat-sim/builds.py doctors` prints the tables, with the tree as it was then.

## Medicine Palm, tidied up

In December 2026 the tree was measured again, in a party and alone, and then changed. The oath stayed as it was. The party is one doctor and three fighters of other styles. *No style* is the same character with no tree at all. Each number is the share of fights won: 3,000 of each of three fights in a party, and 5,000 of each of four alone. The noise is about 1 point.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| No style | 51% | 60% | 56% | 56% | 78% |
| Healer, before | 43% | 53% | 59% | 77% | 92% |
| Healer, now | 54% | 64% | 68% | 79% | 93% |
| Sworn doctor, before | 43% | 57% | 59% | 64% | 91% |
| Sworn doctor, now | 56% | 68% | 66% | 70% | 91% |
| Fallen doctor, before | 46% | 58% | 58% | 61% | 81% |
| Fallen doctor, now | 54% | 65% | 68% | 70% | 88% |
| Sword Law | 65% | 72% | 71% | 71% | 91% |
| Diamond Soul | 61% | 76% | 71% | 75% | 90% |
| Head of John | 61% | 69% | 73% | 74% | 91% |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| No style | 50% | 49% | 34% | 26% | 16% |
| Healer, before | 46% | 44% | 32% | 21% | 50% |
| Healer, now | 57% | 58% | 47% | 57% | 61% |
| Sworn doctor, before | 46% | 83% | 83% | 90% | 86% |
| Sworn doctor, now | 57% | 78% | 78% | 84% | 92% |
| Fallen doctor, before | 47% | 48% | 35% | 40% | 29% |
| Fallen doctor, now | 54% | 65% | 51% | 62% | 60% |
| Sword Law | 76% | 74% | 66% | 53% | 62% |
| Diamond Soul | 72% | 69% | 62% | 55% | 70% |
| Head of John | 79% | 81% | 82% | 83% | 86% |

- **Healing cost too much.** *Healing Press* took the turn's Press and gave no Flame, so at Tiers I and II a doctor did worse than someone with no style. Paying the usual 2 Flame is worth 11 to 13 points there.
- **You can treat yourself.** You get a little less than an ally would, and that keeps the healer in a lone fight.
- **Last Press costs 3 Flame.** For free it was worth about 8 points at Tier IV.
- **Blood Runs Backward is a Press.** As a gambit it was rarely worth giving up the Strike for. As a Press it adds 3 to 8 points.
- **Sleep is still the strong way to fight alone.** Putting one foe at a time out of the fight counts for more when it's the only foe. In a party it's in line with the other styles.

The test leaves out distance, statuses on heroes and clearing them, the nodes shared with other trees, *Know Where It Hurts*, *Douse the Fire* and the capstone. `python3 tools/combat-sim/medicine_palm.py` prints the tables; add `alone` for the second.

## Miles and Lessons

*These numbers are from before 29 December 2026. The newer ones are in [Pilgrim Fist, tidied up](#pilgrim-fist-tidied-up).*

[Pilgrim Fist](styles.md#pilgrim-fist) was rebuilt around Miles (earned by walking) and Lessons (learned by being hit). The script plays three characters: the *pilgrim* who keeps getting up, the *troubadour* who sings for everyone else, and the *merchant* who studies whoever hurts them. The older Pilgrim Fist rows on this page are from before the rebuild. 3,000 fights a cell.

One of the build in a bare party, which is closer to a real one:

| One of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Pilgrim Fist, pilgrim | 55% | 74% | 31% | 56% | 82% | 39% |
| Pilgrim Fist, troubadour | 71% | 80% | 44% | 62% | 91% | 53% |
| Pilgrim Fist, merchant | 55% | 75% | 33% | 50% | 87% | 38% |
| Pankrash | 55% | 69% | 28% | 54% | 86% | 44% |
| Pattram Sword Hand | 61% | 72% | 33% | 52% | 83% | 38% |
| Medicine Palm, healer | 47% | 80% | 37% | 63% | 95% | 69% |
| Ki Rata, later fights | 67% | 87% | 55% | 69% | 92% | 62% |

Four of the build together:

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Pilgrim Fist, pilgrim | 74% | 91% | 59% | 83% | 97% | 78% |
| Pilgrim Fist, troubadour | 85% | 92% | 67% | 85% | 97% | 77% |
| Pilgrim Fist, merchant | 78% | 93% | 64% | 76% | 97% | 72% |
| Pankrash | 83% | 90% | 63% | 85% | 98% | 84% |
| Pattram Sword Hand | 87% | 93% | 70% | 86% | 99% | 82% |
| Ki Rata, later fights | 82% | 96% | 81% | 88% | 99% | 89% |

- **Four pilgrims end up a step behind the killing arts.** At Tier V they win fewer Deadly fights than four from Pankrash or Pattram and take about a round longer. At Tier III the three are in the same range. In a mixed party the troubadour is worth more than either killing art, and the other two about the same.
- **Pacing for Miles doesn't pay.** Someone who spends an action on a Sprint every turn for the second Mile gives up a Press or a Strike for it, and four of them drop from 78% to 37% in the Tier V Deadly fight (pilgrim). A free second Mile would be too good: in an earlier run it took four of any of the three to 94% or more. That's why it takes a Sprint, however far another style lets you move.
- **Get Back Up carries the pilgrim.** Without it one pilgrim at Tier V wins 43% of Hard fights instead of 56%. It takes all your Miles so that the second time in a fight is slow to come round.
- **Songs don't stack.** Each song helps an ally once a round however many troubadours sing it, and there's one *Song for the Fallen* a fight for the whole party. That song is the troubadour's strongest node.
- **What to lower first.** If pilgrims won't stay down at your table, make *Get Back Up* cost at least 5 Miles. If the songs carry the party, make *Marching Song* cost 2 Miles.
- **What the script leaves out.** Knowing a foe from an earlier defeat, *Caravan Guard*, *Ringside Lessons* and everything that happens between fights.

`python3 tools/combat-sim/builds.py pilgrims` prints the tables.

## The beast's Hide

[Howl of the Cursed](styles.md#howl-of-the-cursed) gives you a second health bar, the Hide, for as long as you're the beast, and makes you dangerous to your friends when it's gone. It was rebuilt in December 2026: Wildness, being beaten back and turning human in a fight all went. The tree has been [tidied up](#howl-of-the-cursed-tidied-up) since, and the script here still plays the older nodes. The script plays three characters: the *beast* who feeds and heals, the *leash* who keeps a hold on it, and the *curse* who spreads it. All of them change on their first turn. The script has no bands, so half the time a savage miss finds an ally at Close, and otherwise it hurts the beast. 3,000 fights a cell.

One of the build in a bare party, which is closer to a real one:

| One of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bare engine | 17% | 43% | 63% | 21% | 32% | 71% | 25% |
| Howl of the Cursed, beast | 26% | 63% | 75% | 35% | 54% | 82% | 41% |
| Howl of the Cursed, leash | 21% | 64% | 79% | 40% | 58% | 82% | 44% |
| Howl of the Cursed, curse | 34% | 66% | 80% | 43% | 67% | 80% | 48% |
| Murderous Blade | 29% | 63% | 76% | 38% | 61% | 82% | 46% |
| Pankrash | 43% | 66% | 86% | 60% | 65% | 87% | 65% |
| Pattram Sword Hand | 34% | 72% | 77% | 47% | 71% | 89% | 56% |
| Ki Rata, later fights | 58% | 70% | 91% | 64% | 74% | 95% | 73% |

Four of the build together:

| Four of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bare engine | 16% | 42% | 64% | 21% | 32% | 72% | 23% |
| Howl of the Cursed, beast | 61% | 94% | 97% | 79% | 97% | 99% | 91% |
| Howl of the Cursed, leash | 45% | 95% | 98% | 85% | 97% | 99% | 90% |
| Howl of the Cursed, curse | 67% | 90% | 96% | 80% | 95% | 98% | 85% |
| Murderous Blade | 50% | 83% | 83% | 62% | 89% | 91% | 77% |
| Pankrash | 72% | 95% | 88% | 82% | 96% | 94% | 88% |
| Pattram Sword Hand | 82% | 97% | 98% | 92% | 99% | 100% | 98% |
| Ki Rata, later fights | 85% | 86% | 98% | 89% | 99% | 100% | 99% |

A Hide that healing can mend might be too much beside a healer, so three of each build also fought the Deadly fight with a [Medicine Palm](styles.md#medicine-palm) healer:

| Three of the build, and... | Tier I, a bare fighter | Tier I, a healer | Tier III, a bare fighter | Tier III, a healer | Tier V, a bare fighter | Tier V, a healer |
| --- | --- | --- | --- | --- | --- | --- |
| Howl of the Cursed, beast | 54% | 57% | 68% | 76% | 81% | 92% |
| Howl of the Cursed, leash | 40% | 57% | 77% | 84% | 81% | 93% |
| Howl of the Cursed, curse | 61% | 61% | 72% | 78% | 78% | 90% |
| Murderous Blade | 44% | 50% | 59% | 71% | 72% | 90% |
| Pankrash | 68% | 70% | 81% | 84% | 87% | 93% |

And because *The Beast Learns* takes the Hide into another Form, one leash with every node of both styles changed Form on its second turn:

| Tier V Deadly, one in a bare party | The Form alone | The beast in it |
| --- | --- | --- |
| Sword Law | 64% | 53% |
| Pattram Sword Hand | 58% | 43% |
| Murderous Blade | 45% | 50% |
| Krayu Mat, twin soul | 77% | 83% |
| Head of John | 35% | 38% |
| Pankrash | 62% | 67% |
| Shadow Arts | 48% | 50% |
| Sword Souls | 40% | 49% |
| Cutting | 34% | 41% |

- **3 HP a Tier still works, because the damage came down.** The beast can't be beaten back any more, and the Hide mends. To pay for that, the damage bonus that used to climb from 1 to 3 is a flat 1. With +2 damage, four of the beast won about 75% of Tier I Deadly fights instead of 61%. In [One of each style](#one-of-each-style) the three builds are now worth +14, +15 and +18.
- **A healer is not a problem.** The healer helps the three cursed builds about as much as it helps the other styles in the table, except at Tier I, where the leash gains the most.
- **Being savage costs about 3 or 4 points.** That's how much more often the party wins when a savage miss hurts nobody.
- **Taking the beast to another Form is worth 9 points at best.** It costs an action, and Forms that are strongest in the first rounds, like Sword Law and Pattram Sword Hand, are better off without it.
- **Three nodes came down.** *Come Back* mends the Hide by your Tier, not twice that. *Bad Blood* works once a round. *Answering Howl* gives Flame to one ally, not all of them.
- **The last moon.** The two ways are close: one of the build wins 46% to 57% of Tier V Deadly fights if you win, and 47% to 53% if the beast does.
- **What to lower first.** Take the Hide to 2 HP a Tier. That costs each build about 3 points at Tier V.
- **What the script leaves out.** Where people really stand, *Claws Come Out*, *Pounce*, *Maul*, *Old Fear*, *Turn on Them*, *Second Skin*, *On My Terms* and going hungry between fights.

`python3 tools/combat-sim/builds.py cursed` prints the tables.

## Guns and Vertigo

[Vertigo Bullet](styles.md#vertigo-bullet) is a new style, added with the [Loading](equipment.md#loading) rule in December 2026. The script plays three gunfighters: the *fist*, who uses the gun as a melee weapon, the one who lives on *vertigo*, and the one with a *will* in every bullet. All three circle a foe each turn. 2,000 fights a cell.

One of the build in a bare party:

| One of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Vertigo Bullet, fist | 62% | 83% | 41% | 65% | 86% | 52% |
| Vertigo Bullet, vertigo | 51% | 72% | 29% | 52% | 86% | 40% |
| Vertigo Bullet, will | 60% | 75% | 35% | 59% | 86% | 47% |
| Pankrash | 54% | 71% | 27% | 54% | 86% | 46% |
| Pattram Sword Hand | 62% | 73% | 33% | 50% | 85% | 36% |
| Murderous Blade | 64% | 76% | 39% | 62% | 81% | 46% |
| Sword Souls | 68% | 83% | 37% | 73% | 92% | 52% |
| Ki Rata, later fights | 67% | 87% | 55% | 68% | 93% | 61% |

Four of the build together:

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Vertigo Bullet, fist | 87% | 97% | 73% | 89% | 98% | 82% |
| Vertigo Bullet, vertigo | 60% | 86% | 55% | 93% | 99% | 80% |
| Vertigo Bullet, will | 81% | 90% | 62% | 88% | 97% | 85% |
| Pankrash | 82% | 89% | 64% | 84% | 97% | 82% |
| Pattram Sword Hand | 88% | 93% | 71% | 84% | 99% | 81% |
| Murderous Blade | 84% | 84% | 62% | 88% | 91% | 74% |
| Sword Souls | 90% | 96% | 64% | 99% | 100% | 85% |
| Ki Rata, later fights | 82% | 96% | 81% | 88% | 99% | 88% |

- **In the same range as the other killing arts, and behind Ki Rata in Deadly fights.** The fist hits hardest early. The vertigo fighter is the weakest until Tier V and is worth most when the whole party turns round the same foe, because Vertigo is one shared count.
- **The first draft was far too strong.** Four fists won 97% of Tier III Deadly fights and all of them at Tier V. What went: +1 to hit from the Form, +1 damage for every point of Vertigo (now +1 at 2 and +2 at 3), +Tier damage on *Both Barrels*, a boon after *Pistol-Whip*, a second point of damage from *Will in the Bullet*, and rerolls from *It Knows Your Name*. *Through One, Into the Next* deals half as much.
- **What to lower first.** If gunfighters run away with your fights, make Vertigo worth +1 damage at 3 and nothing at 2.
- **What the script leaves out.** It has no bands, so it can't show pushes, Prone, cover, long range or anyone stepping away from the gun. Nobody in it pays for loading either.

`python3 tools/combat-sim/builds.py gunfighters` prints the tables.

**Rifles against bows.** The same fights were run in play mode by the computer, 40 or 60 each, with three bow or three gun fighters of equal numbers and one swordfighter. Guns that load won as often as bows in all six fights tried, from the Broken Bridge to the Prison of Air, where they took half a round longer (5.1 against 4.7). So gun damage stays as it was. The computer rarely steps back between shots, so a player who uses a bow's distance well will get more from it than this shows.

## The rider and the mount

[Rider of the Endless Path](styles.md#rider-of-the-endless-path) is new, and so are the [rules for mounts](combat.md#mounts). These numbers are from before the tree was [tidied up](#rider-of-the-endless-path-tidied-up). The script plays three characters: the *lancer*, who rides a beast and hits hard, the *keeper*, whose machine takes blows for them, and the *courier*, who rides a shade and helps the others. 2,000 fights a cell.

One of the build in a bare party, which is closer to a real one:

| One of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Rider, lancer | 55% | 78% | 33% | 53% | 81% | 37% |
| Rider, keeper | 54% | 71% | 29% | 49% | 80% | 39% |
| Rider, courier | 55% | 77% | 31% | 54% | 81% | 43% |
| Pankrash | 55% | 70% | 30% | 54% | 87% | 46% |
| Pattram Sword Hand | 62% | 73% | 31% | 48% | 85% | 39% |
| Pilgrim Fist, pilgrim | 54% | 74% | 30% | 53% | 82% | 42% |
| Ki Rata, later fights | 67% | 87% | 55% | 68% | 90% | 63% |

Four of the build together:

| Four of the build | Tier III Hard (2 elites) | Tier III Legend alone | Tier III Deadly | Tier V Hard (2 elites) | Tier V Legend alone | Tier V Deadly |
| --- | --- | --- | --- | --- | --- | --- |
| Rider, lancer | 79% | 91% | 60% | 92% | 98% | 83% |
| Rider, keeper | 79% | 94% | 65% | 88% | 100% | 90% |
| Rider, courier | 75% | 90% | 54% | 87% | 98% | 82% |
| Pankrash | 83% | 91% | 61% | 84% | 97% | 84% |
| Pattram Sword Hand | 87% | 92% | 72% | 83% | 99% | 82% |
| Pilgrim Fist, pilgrim | 74% | 92% | 59% | 84% | 96% | 78% |
| Ki Rata, later fights | 82% | 96% | 81% | 87% | 99% | 87% |

- **One rider is worth about as much as one pilgrim**, a few points less than one Pankrash fighter at Tier V, and much less than one Ki Rata fighter. Four riders together at Tier V reach Ki Rata's numbers, because four mounts shield four people. The keeper is the strongest in fours, at 90% against 87%.
- **Speed after the first band only.** When every band gave Speed, and the mount took a whole blow, four riders won 93% or more of Tier III Deadly fights. The free Sprint made it too easy.
- **The mount takes 2 damage of a blow, not all of it.** One whole blow a fight was already worth 35 points at Tier III.
- **A beast bites only when you hit nobody.** One sure damage every turn took four riders at Tier I from about 45% to 85% in Deadly fights.
- **What to lower first.** If keepers don't go down at your table, make *Between You and the Blade* cost 2 Flame. If a lancer hits too hard, drop *Run Them Down*'s 5 Speed to 4.
- **An ordinary mount is a small edge.** Four people with no style who ride win 32% of Tier V Deadly fights instead of 26%. One rider among them makes a point or two of difference.
- **What the script leaves out.** Foes never Unhorse a rider or attack the mount, and the +1 Defense counts against everyone, so the real numbers should be a little lower. *Too Fast to Hit*, *Ram*, the areas, carrying allies, tight spaces and the Void aren't counted.

`python3 tools/combat-sim/builds.py riders` prints the tables, with Tier I.

## A companion beside every style

These numbers are from before the tree was tidied up on 29 December 2026: see [Five Elements, tidied up](#five-elements-tidied-up).

[Five Elements Internal Technique](styles.md#five-elements-internal-technique) is the first [companion art](styles.md#companion-arts): twelve abilities that work beside any Form. That makes it a danger to every other style at once, so it was run beside the strongest ones. Each cell shows the build without it, then with it. The script gives it the practice and two answers at Tier I, everything but the capstone at Tier III, and all of it at Tier V. 2,000 fights a cell.

One of the build in a bare party, which is closer to a real one:

| One of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Deadly | Tier V Hard (2 elites) | Tier V Deadly |
| --- | --- | --- | --- | --- | --- |
| No style | 17% / 22% | 42% / 51% | 22% / 26% | 32% / 40% | 23% / 30% |
| Sword Law | 27% / 31% | 54% / 62% | 31% / 39% | 47% / 57% | 34% / 40% |
| Pattram Sword Hand | 40% / 44% | 62% / 66% | 31% / 38% | 48% / 60% | 39% / 48% |
| Pankrash | 29% / 28% | 55% / 54% | 30% / 30% | 54% / 51% | 46% / 46% |
| Krayu Mat | 23% / 26% | 47% / 55% | 26% / 33% | 40% / 52% | 32% / 42% |
| Murderous Blade | 28% / 34% | 63% / 71% | 37% / 45% | 63% / 73% | 46% / 58% |
| Head of John | 24% / 30% | 54% / 57% | 32% / 34% | 43% / 49% | 38% / 37% |
| Rider, keeper | 23% / 29% | 54% / 58% | 29% / 31% | 49% / 54% | 39% / 40% |
| Ki Rata, which shuts it out | 52% | 67% | 55% | 68% | 63% |

Four of the build together, every one of them with the companion:

| Four of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Deadly | Tier V Hard (2 elites) | Tier V Deadly |
| --- | --- | --- | --- | --- | --- |
| No style | 16% / 33% | 44% / 69% | 22% / 45% | 32% / 65% | 25% / 53% |
| Sword Law | 53% / 67% | 72% / 86% | 55% / 73% | 66% / 85% | 57% / 76% |
| Pattram Sword Hand | 76% / 84% | 87% / 93% | 72% / 83% | 83% / 92% | 82% / 90% |
| Pankrash | 66% / 68% | 83% / 82% | 61% / 61% | 84% / 84% | 84% / 81% |
| Krayu Mat | 42% / 57% | 66% / 82% | 56% / 74% | 67% / 89% | 68% / 88% |
| Murderous Blade | 50% / 67% | 84% / 92% | 62% / 80% | 88% / 97% | 72% / 88% |
| Head of John | 72% / 81% | 83% / 92% | 72% / 81% | 79% / 88% | 79% / 83% |
| Rider, keeper | 58% / 68% | 79% / 84% | 65% / 70% | 88% / 90% | 90% / 91% |
| Ki Rata, which shuts it out | 80% | 82% | 81% | 87% | 87% |

- **These tables hand the companion over free.** It costs 50 XP in play. Up to Tier III few characters could afford it on top of the style shown, so those columns run high.
- **For the same XP it's about as good as your own style.** At Tier V, six styles bought to Tier III depth were given either the companion or eight more nodes of their own, and fought Deadly fights (5,000 a cell):

| At Tier V, Deadly | Sword Law | Murderous Blade | Krayu Mat | Head of John | Pattram Sword Hand | Rider, keeper |
| --- | --- | --- | --- | --- | --- | --- |
| One: nothing more | 33% | 36% | 27% | 36% | 25% | 31% |
| One: eight more nodes | 35% | 47% | 31% | 36% | 37% | 38% |
| One: the companion | 37% | 44% | 36% | 37% | 34% | 34% |
| One: Ki Rata instead | 63% | 63% | 62% | 62% | 63% | 62% |
| Four: eight more nodes | 57% | 76% | 68% | 77% | 82% | 89% |
| Four: the companion | 76% | 78% | 81% | 79% | 83% | 73% |
| Four: Ki Rata instead | 89% | 89% | 89% | 88% | 88% | 88% |

- **Ki Rata stays on top at equal XP.** One Ki Rata fighter wins far more than anyone with the companion, and a party of four with it wins 73 to 83% against Ki Rata's 88 or 89%. Four veterans who own the companion as well as a deep style come level with Ki Rata: 91% for the Rider and 90% for Pattram are the highest, against 87%.
- **It wants an interrupt you may need.** The script leaves out clashes and most other interrupts. With half of the rounds' interrupts already spent, one character with it gains 1 to 5 points over having nothing more. Pankrash uses its interrupt every round already and gains nothing.
- **Earlier drafts were too strong.** First a seal took off your Tier + 1, *Answer in Wood* gave Tier + 2 vigor, and *Each Feeds the Next* gave Flame for the seals you broke yourself. Then a seal took off 2, and a party with the companion passed Ki Rata for most styles. A seal now takes off 1. Cutting the vigor, the Flame or the capstone as well barely moved the numbers.
- **What to change next.** If a party with it still runs away with your fights, make breaking a seal yourself cost 2 Flame. If nobody bothers to learn it, put the seal back to 2.
- **What the script leaves out.** It has no bands, so *Answer in Earth* and *Answer in Water* do nothing in it. It doesn't ask for Halo 6 before the capstone either.

### The hunt beside every style

[Fierce Horse Soul](styles.md#fierce-horse-soul) used to be a full style, and came last of the 24 in [One of each style](#one-of-each-style). As the second companion art it went through the same fights. (It has been [tidied](#fierce-horse-soul-tidied) since, so these are the older numbers.) Several styles have been rebuilt since the tables above, so these were run again for everyone. Each cell shows the build alone, then with Five Elements, then with Fierce Horse Soul. 2,000 fights a cell.

One of the build in a bare party:

| One of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Deadly | Tier V Hard (2 elites) | Tier V Deadly |
| --- | --- | --- | --- | --- | --- |
| No style | 17% / 21% / 23% | 42% / 52% / 48% | 22% / 28% / 29% | 31% / 42% / 40% | 25% / 30% / 40% |
| Sword Law | 41% / 43% / 47% | 74% / 77% / 79% | 53% / 64% / 63% | 76% / 82% / 80% | 65% / 72% / 79% |
| Pattram Sword Hand | 33% / 37% / 37% | 71% / 75% / 71% | 48% / 52% / 54% | 71% / 77% / 73% | 55% / 64% / 69% |
| Pankrash | 43% / 45% / 48% | 66% / 67% / 67% | 61% / 60% / 61% | 69% / 76% / 72% | 66% / 71% / 74% |
| Krayu Mat | 30% / 33% / 36% | 77% / 82% / 84% | 49% / 57% / 59% | 85% / 92% / 89% | 77% / 85% / 86% |
| Murderous Blade | 30% / 36% / 36% | 62% / 69% / 62% | 39% / 43% / 40% | 61% / 74% / 57% | 45% / 54% / 52% |
| Head of John | 26% / 28% / 34% | 55% / 57% / 62% | 32% / 35% / 43% | 43% / 47% / 54% | 35% / 37% / 57% |
| Rider, keeper | 27% / 29% / 34% | 56% / 57% / 63% | 30% / 32% / 42% | 49% / 54% / 56% | 38% / 40% / 54% |
| Ki Rata, which shuts them out | 57% | 70% | 64% | 74% | 74% |

Four of the build together, all with the same companion:

| Four of the build | Tier I Deadly | Tier III Hard (2 elites) | Tier III Deadly | Tier V Hard (2 elites) | Tier V Deadly |
| --- | --- | --- | --- | --- | --- |
| No style | 16% / 34% / 32% | 42% / 70% / 56% | 21% / 45% / 36% | 31% / 63% / 50% | 24% / 53% / 54% |
| Sword Law | 84% / 93% / 90% | 97% / 99% / 99% | 97% / 99% / 97% | 99% / 100% / 100% | 99% / 100% / 100% |
| Pattram Sword Hand | 82% / 86% / 84% | 97% / 98% / 98% | 92% / 96% / 95% | 99% / 99% / 99% | 98% / 99% / 99% |
| Pankrash | 71% / 75% / 76% | 95% / 94% / 96% | 81% / 85% / 83% | 98% / 99% / 98% | 92% / 96% / 96% |
| Krayu Mat | 57% / 69% / 62% | 99% / 100% / 99% | 90% / 97% / 93% | 100% / 100% / 100% | 100% / 100% / 100% |
| Murderous Blade | 49% / 65% / 59% | 83% / 92% / 76% | 62% / 78% / 56% | 89% / 97% / 84% | 77% / 88% / 80% |
| Head of John | 71% / 84% / 86% | 82% / 91% / 91% | 71% / 81% / 84% | 78% / 89% / 90% | 77% / 85% / 94% |
| Rider, keeper | 57% / 69% / 71% | 80% / 84% / 86% | 65% / 71% / 79% | 88% / 89% / 93% | 89% / 91% / 97% |
| Ki Rata, which shuts them out | 85% | 86% | 90% | 99% | 99% |

And for the same XP, as above (5,000 fights a cell):

| At Tier V, Deadly | Sword Law | Murderous Blade | Krayu Mat | Head of John | Pattram Sword Hand | Rider, keeper |
| --- | --- | --- | --- | --- | --- | --- |
| One: nothing more | 48% | 35% | 62% | 35% | 45% | 31% |
| One: eight more nodes | 64% | 46% | 77% | 36% | 56% | 38% |
| One: Five Elements | 57% | 44% | 70% | 36% | 48% | 33% |
| One: Fierce Horse Soul | 63% | 42% | 75% | 55% | 55% | 47% |
| One: Ki Rata instead | 74% | 74% | 73% | 73% | 73% | 73% |
| Four: nothing more | 93% | 63% | 97% | 73% | 91% | 67% |
| Four: eight more nodes | 99% | 76% | 100% | 78% | 99% | 89% |
| Four: Five Elements | 98% | 78% | 99% | 78% | 93% | 74% |
| Four: Fierce Horse Soul | 98% | 66% | 98% | 92% | 97% | 86% |
| Four: Ki Rata instead | 99% | 99% | 99% | 99% | 99% | 99% |

- **It's best against one big foe.** Fierce Horse Soul gives more than Five Elements when there's a Legend to hunt, and usually less against two elites. In a whole party Five Elements is better at Tiers I and III, because every hit on anyone can break a seal, while a hunter only has one Quarry.
- **It suits steady styles.** Head of John and the Rider gain the most: they live long enough to store the breath and reach the end of the hunt. Murderous Blade gains little, and can lose, because it heals from the foes it drops, and a foe taken alive feeds nobody.
- **For the same XP it's about as good as eight nodes of your own style**, and Ki Rata is still ahead, or level with Krayu Mat.
- **Given free on top of a deep style, it can pass Ki Rata against a Legend.** One Tier V hunter in Krayu Mat wins 86% of Deadly fights and one in Sword Law 79%, where a Ki Rata fighter wins 74%. Krayu Mat was already above it at 77%, and does nearly as well with Five Elements (85%). That's a character with about 50 XP more to spend.
- **Earlier drafts were too strong.** *Taken Alive* first worked at three times your Tier in HP, or five if the Quarry was Guilty. *Evil-Quelling Fist* first added your Halo. Together they gave a party with one hunter 12 points or more at Tier V. How much breath you can hold hardly mattered.
- **What to change next.** If the hunt ends too many fights early, make *Taken Alive* twice your Tier for everyone. Without that gambit, the gain for one hunter at Tier III falls by more than half.
- **What the script leaves out.** It has no bands, so the whole of *The Chase* does nothing in it. *Close and Pin* and the final Fist aren't counted either, nor is the protection against being pushed or Stunned. It counts a foe as Guilty once it has hit a bloodied hero, which nearly every foe does sooner or later.

`python3 tools/combat-sim/builds.py companions` prints the tables, with the Legend alone, and the comparison by XP.

## Changing Form in a fight

[*Change Form*](styles.md#change-form) lets anyone switch to another Form they know, for an action, as often as they like. The worry was a pair of styles that together beat every single style: one Form for your turn and another for everyone else's, or one Form's opening followed by another's staying power. So eleven strong styles were paired in every way and played with four plans, in Deadly fights at 2,000 a cell.

- **Opener**: fight in one Form until its best is spent (the first Strike, or Pattram's first three rounds), then settle in the other.
- **Hurt**: attack in one Form, and go to the other when bloodied.
- **Dance**: attack in one Form and stand in the other for the foes' turns, whenever you can.
- **Cash in**: build Flame in one Form and change for the big Strike.

The numbers are how much more often a switcher won than someone who stayed in the better of the same two styles. "Best pair" is the highest of 110 pairs, so 2 or 3 points there is luck of the dice.

| Best pair (average pair) | Opener | Hurt | Dance | Cash in |
| --- | --- | --- | --- | --- |
| Tier V, one switcher, two styles for about the XP of one | −1 (−15) | −2 (−17) | −21 (−35) | −1 (−16) |
| Tier V, four switchers, two styles for about the XP of one | −1 (−28) | −9 (−34) | −54 (−76) | −6 (−30) |
| Tier III, one switcher, every node of both styles free | +3 (−8) | +2 (−10) | −11 (−23) | 0 (−8) |
| Tier V, one switcher, every node of both styles free | +1 (−10) | −2 (−12) | −14 (−32) | 0 (−11) |
| Tier V, four switchers, every node of both styles free | +8 (−17) | 0 (−22) | −35 (−70) | +2 (−19) |

- **It needs no limit on uses.** The action is price enough: a turn spent changing is a turn without a Press or without a Strike. For the same XP, no pair beat its better half. Changing back and forth, which a limit would have been there to stop, is the worst plan of the four.
- **One pair to watch.** Four veterans who all start in Head of John, soak up the first round, and then change to Sword Souls for good win 93% of Tier V Deadly fights. Sword Souls alone wins 84% and Ki Rata 89%. It takes all of Sword Souls plus Head of John to Tier III depth (92% with only that much), all four players have to do it, and one such fighter in a mixed party does worse than plain Sword Souls (49% against 53%). They change once, so a limit wouldn't stop it. Since then *Take It on the Brow* and *Spinning Ward* cost Flame, and [one of each style](#one-of-each-style) measures one such fighter in a mixed party.
- **Otherwise Ki Rata stays on top.** Pairing it with something else never clearly beat staying in it.
- **Nothing may start over.** The same fights were run again with starting Flame, once-a-fight uses and first-Strike bonuses coming back at every change. Then the best pairs passed the better style by up to 16 points at Tier V. Most of them used Shadow Arts, which got a fresh ambush at every change. That's why spent uses stay spent.
- **Switching is for the fight in front of you.** The script always meets the same kind of foe, so it doesn't show what a second Form is good for: a foe out of reach, a devil, a crowd, or an ally who needs healing.
- **What the script leaves out.** It has no bands, few interrupts and no clashes. It doesn't pair up the styles with a mount, a beast, Miles or an oath.

- **Krayu Mat's stages last in another Form** since 1 January 2027, and fade by one at the end of each turn there. An angel who opens all the way and then changes was tried with each of ten other styles, at Tiers III and V, with six plans and 1,000 fights in each cell. No pair clearly beat its better half. The closest had every node of both styles at Tier V: Sword Souls after Krayu Mat won 60%, and Krayu Mat alone 60%, over 6,000 fights. `python3 tools/combat-sim/builds.py angels 1000` prints it.

`python3 tools/combat-sim/builds.py changers` prints the tables.

## Always on

Every passive and interrupt you own [works in every Form](styles.md#always-on), so a second style's buffs are never switched off. The worry is a fighter who learns a little of everything. The same gifts used to turn up in many styles (+1 HP per Tier in seven of them, 1 more starting Flame in four), and they would all have added up.

**Method.** The mixed parties of [One of each style](#one-of-each-style), 2,500 fights each. One fighter goes *deep*: every node the script knows for their style at that Tier. The *wide* one stops two Tiers earlier in the same style and spends the rest, about 45 XP at Tier III and 75 at Tier V, on seven or more other schools' passives, each paid for with its Form. "Old texts" is the same wide fighter with the passives as they were before this pass. The numbers are the average gain of twelve styles over a fighter with no style.

| Fighter | Tier III | Tier V |
| --- | --- | --- |
| Deep in one style | +18 | +20 |
| Stops two Tiers earlier and buys nothing more | +9 | +13 |
| Wide, other styles' defences | +25 | +27 |
| Wide, other styles' attacks | +27 | +26 |
| Wide, defences with the old texts | +32 | +33 |
| Ki Rata, for comparison | +35 | +34 |

- **Making the passives distinct matters.** With the old texts, a wide fighter nearly matched Ki Rata. Now it falls 7 to 10 points short.
- **Wide is still a little stronger than deep in this script,** by about 7 points. Some of that is the script: it has no bands, no capstones and few statuses, which is most of what a deep style buys. One or two borrowed schools add about 1 to 5 points each at Tier III, less at Tier V.
- **Ki Rata stays on top on average,** and it can't borrow anything. The two best wide fighters, Sword Souls and Krayu Mat at the bottom, come level with it.
- **The first thing to change if it shows at the table:** make every Form after your third cost 1 XP more than the last. That leaves a fighter with two or three styles alone and only charges the collector.
- **The styles themselves kept their strength.** *Old Shell*, *Steaming Body*, *Burn the Miss*, *Mendicant's Body*, *Deep Well*, *Blades Already Drawn*, *Fast Hands* and the Purities' skin all changed, and each style's gain moved by about 2 points or less, which is close to the luck of the dice.

`python3 tools/combat-sim/builds.py wide` prints the full table, and `builds.py styles passives` plays every style with the old texts.

## One of each style

Every table above puts four copies of a build, or one with three bare characters, on the field. Real parties are mixed, and four players with the same loadout break the balance of any game. So this pass asks a different question: how much more often does a party win because **one** of its four fights in this style?

**Method.** One fighter of the style joins three fighters of three other styles, picked at random, on random Paths and in random turn order. The *gain* is that party's win rate minus the same party's with a fighter who has no style at all. It's the average of three fights: *Hard* (2 elites and 3 standard foes), *Deadly* (a Legend and 2 standard foes) and *Crowd* (5 standard foes and 2 mobs of 6), at Tiers III and V, 4,000 fights each. Chance moves a number by about 1 point. All 24 styles are in it, nine of them for the first time: Empty Palms, Fierce Horse Soul, Leisure Kicks, Demon Flips the Cart, Flying Snow, Shivering Arrow, Twenty Five Purities, Diamond Soul and Invincible Heavy Crashing Wave. Each style is shown by its best build.

**The order**, strongest group first. "Lore" means the lore says so; "guess" means it doesn't, and the place is this game's reading. Ki Rata is meant to stand apart, by more than any other two groups do.

| Place | Style | Why it's here | Gain before | Gain after |
| --- | --- | --- | --- | --- |
| 1 | Ki Rata | Lore: the most dangerous fist art in the multiverse | +20 | **+36** |
| 3 | The Art of Cutting | Lore: Meti was the undisputed master of the sword | +24 | **+28** |
| 3 | Pankrash Circle Fighting | Lore: Lord Intra may be the only mortal stronger than Meti | +27 | **+23**, now +22 ([rebuilt](#the-still-centre)) |
| 3 | Krayu Mat | Lore: the oldest art, too strong for mortals. | +15 | **+16**, now +23 ([rebuilt](#the-true-form)) |
| 4 | Twenty Five Purities Path | Guess | +24 | **+24**, still +24 ([rebuilt](#the-eye-that-cant-close)) |
| 4 | Sword Law | Lore: strong and well rounded, but a master of cutting passes it | +11 | **+23** |
| 4 | Demon Flips the Cart | Guess | +31 | **+23**, now +22 ([rebuilt](#the-furnace)) |
| 4 | Pattram Sword Hand | Lore: one of the strongest external styles, short of breath | +13 | **+23** |
| 4 | Invincible Heavy Crashing Wave | Lore: one knight beat Kin Kiran and 130 students, so it's above Leisure Kicks | +23 | **+23**, now +25 ([rebuilt](#at-your-lowest)) |
| 4 | Empty Palms | Lore: YISUN's open palm is an unbeatable move | +20 | **+22**, now +23 ([rebuilt](#many-palms)) |
| 4 | Sword Souls | Lore: Jagganoth's art. Its place, level with Sword Law, is this game's choice | +33 | **+20** |
| 4 | Head of John | Guess | +25 | **+18**, now +19 ([rebuilt](#the-head-that-wont-die)) |
| 5 | Diamond Soul | Lore: its strikes are feeble; the rest is a guess | +22 | **+21**, now +18 ([rebuilt](#the-lent-skin)) |
| 5 | The Shadow Arts | Guess | +20 | **+19**, now +21 ([rebuilt](#one-obsession)) |
| 5 | Howl of the Cursed | Guess | +14 | **+15**, now +16 ([rebuilt](#the-beasts-hide)) |
| 5 | Rider of the Endless Path | Guess | +12 | **+14** |
| 5 | Shivering Arrow | Guess | +10 | **+12**, now +17 ([rebuilt](#the-held-arrow)) |
| 5 | Leisure Kicks | Guess | +10 | **+12**, now +18 ([rebuilt](#pride)) |
| 5 | Vertigo Bullet | Guess | +11 | **+11** |
| 5 | Murderous Blade | Guess | +9 | **+10** |
| 6 | Pilgrim Fist | Lore: a well-known master lost to a low-ranking Ki Rata monk in three moves | +21 | **+20** |
| 6 | Flying Snow | Guess: an art of lightness, not of killing | +32 | **+19**, now +17 ([rebuilt](#drift-and-the-crash)) |
| 6 | Medicine Palm | Lore: healers, sworn to do no harm | +12 | **+12** |
| 6 | Fierce Horse Soul | Lore: a very narrow use, nearly all defence | +4 | **+4**, now a [companion art](#the-hunt-beside-every-style) |

Place 2 is empty on purpose: it's the gap under Ki Rata.

**A style's shape matters as much as its place.** Four styles have a character in the lore that one average hides, so they were also measured at every Tier (1,500 fights each, so chance is nearer 2 points), and again in *long* fights where every foe has twice the HP. The best builds of the other strong styles run from +16 to +24 at Tier III and +23 to +27 at Tier V in the usual fights.

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Ki Rata | +32 | +35 | +36 | +39 | +36 |
| The Art of Cutting | +7 | +8 | +23 | +21 | +34 |
| Sword Law | +20 | +18 | +23 | +22 | +24 |
| Pattram Sword Hand | +18 | +17 | +24 | +24 | +20 |
| Pattram, long fights | +8 | +8 | +16 | +12 | +15 |
| Sword Law, long fights | +22 | +21 | +25 | +22 | +26 |

- **Ki Rata** leads at every Tier. It pays with its focus, with its own blood when it overreaches, and by being hunted.
- **Pattram Sword Hand** is terrible for three rounds, then runs out of breath. Make a fight last and it loses between a quarter and a half of its worth.
- **The Art of Cutting** is the weakest of the strong styles for a beginner. A master passes every style but Ki Rata.
- **Sword Law** is the better sword style at Tiers I and II, is level with Cutting at III and IV, and keeps growing at Tier V while a Cutting master pulls ahead. Its price isn't in the numbers: from Tier IV it can't spare anyone.

**What was wrong.** Ki Rata was only about eleventh. Its lead in [the deadliest style](#the-deadliest-style) came from one seat: an Iron Path fighter who always acts first. In a random seat it was ordinary. The styles above it had something cheap that worked every round, most often an interrupt that halves a blow for nothing. The script used to count those once a fight.

**What changed.**

- **Ki Rata, up:** *Single Point* gives your Tier + 2 in damage (was your Tier). *Breathing Method* gives 2 starting Flame and 2 on a Press hit (was 1 and 1), and *Second Breath* also gives 1 HP per Tier. *Coil Away* comes at Tier I and works once a round (was Tier II, once a fight). *Eight Points* deals 8 extra damage (was 5), and *Stop Time* gives +2 Defense (was +1). Every drawback stays as it was.
- **Pattram, up and shorter of breath:** *Sword Hand* gives +4 damage, +6 from Tier III (was +1). From round 4 you're winded: no such bonus, a curse, and one action a turn, until you drop a foe (was only the curse). With *Terrible Sight* it starts at round 5 (was round 6). *Kill to Rest* gives 2 Flame (was 1).
- **Sword Law, up:** *Law of Shape* gives +2 damage (+3 from Tier III), +1 Defense and 1 HP per Tier (was nothing). *The Hand Becomes the Sword* adds +1 Armor and another 1 HP per Tier, and brings *The poison of the hilt*.
- **The Art of Cutting:** *All or Nothing* adds half your Tier in damage, rounded up (was +2).
- **Sword Souls, down:** orbit damage is 1 (was half your Tier, rounded up), *Many Edges* stops at +1 and *Thousand Edges* at +2 (were +2 and +3), and *Blades Already Drawn* gives 1 Flame (was 2).
- **Halving a blow costs Flame:** *Take It on the Brow* costs 1 and no longer gives 2, *Spinning Ward* and *Drift Aside* cost 2, *Flicker Away* costs 1. *Kettle Body* covers one attack (was every attack for a round).
- **Demon Flips the Cart:** *Ox in the Arms* stays at +1 damage, *Red Flush* gives +1 damage (was +2), *Heat Haze* curses only the first Strike each round, and *Last Meal* makes Burning Sweat free once a fight (was once a turn). The whole tree has been [rebuilt](#the-furnace) since.
- **Flying Snow:** *High Ground Always* counts for your first attack each round (was always), and *Weightless Blade* stops at +2 damage (was your Tier). The whole tree has been [rebuilt](#drift-and-the-crash) since.
- **Pankrash:** *One More Cup* gives 1 Flame (was 2), *Loose Wrists* deals half your Tier (was all of it), and *Knock Them Together* deals your Tier to the second foe (was half the blow). The whole tree has been [rebuilt](#the-still-centre) since.
- **Diamond Soul and Crashing Wave:** *Shatter Out* and *High Tide* add half your Tier in damage, rounded up (was all of it), *Stored Force* stops at the same number, and *Heavy Crash* gives +1 damage (was +2). Diamond Soul has been [rebuilt](#the-lent-skin) since, without *Shatter Out* or *Stored Force*. Crashing Wave has been [rebuilt](#at-your-lowest) too.
- **Twenty Five Purities and Pilgrim Fist:** *Three Nights of Typhoon* stops at +1 Armor (was +2), *The Font Within* heals your Tier (was twice that), and *Song of Winning* works once a fight (was once a round). The Purities have been [rebuilt](#the-eye-that-cant-close) since.

**What to know.**

- **Parties win a little less.** The styles you're fighting beside changed too, so a party with one unstyled fighter went from 65% to 58% in Hard fights at Tier V. Read the gains, not the raw win rates, when you compare.
- **Ki Rata is first in all three fights at both Tiers.** It leads the next style by 11 points at Tier III and by 3 at Tier V, where the next style is a master of cutting. The third is 9 behind. With Ki Rata at Tier V the party already wins about nine fights in ten, so there's little room left above it.
- **Ki Rata needs its Time Stop branch for this.** Without *Coil Away* and *Outside the Moment* a Ki Rata fighter gains the party only +19. Being hunted isn't in its number either.
- **Head of John, then Sword Souls, is not a problem with one of them.** In a mixed party at Tier V, a fighter who opens in one and changes to the other adds +20, against +23 for staying in Sword Souls and +17 for staying in Head of John. With every node of both, +21.
- **Four of a kind still break it.** Four Ki Rata fighters with this branch won 96% of the older Deadly fight at Tier III before any of this, and they are stronger now. That isn't what this pass measures.

**Still out of place.** Pilgrim Fist's troubadour and Flying Snow sit higher than their groups. If they bother your table, make *Marching Song* cost 2 Miles and *Avalanche* need 5 Drift.

**What the script leaves out.** It has no bands, no capstones, and only some pushes, statuses and Gambits. So it probably undersells the styles that live on distance and position: Fierce Horse Soul (when it was a full style), Shivering Arrow and Leisure Kicks. Keystones count from Tier V in the script, so Tier IV is a little low for every style.

`python3 tools/combat-sim/builds.py styles` prints the full table, `styles before` the old one (Flying Snow as it is now), `shapes` the Tier by Tier one, and `switch` the change of Form.

## The still centre

In December 2026 [Pankrash Circle Fighting](styles.md#pankrash-circle-fighting) was rebuilt. It had been a tree of lucky, artless blows. Now a fighter stands still, stakes Flame against a foe's wager without seeing it, and sends the blow back.

**How the script plays it.** Before a foe at Close says its wager, the fighter stakes the Flame that pays best on average, knowing how much Flame the foe has but not how much of it is in the blow. A foe who could get its own blow back wagers a random part of its Flame half the time, and all of it otherwise. One foe in five shoots or throws from further away and can't be turned. The fighter keeps 7 Flame for the foes' turns, and only Strikes when that would drop someone, when the foe is Exposed, or at 10 Flame.

**Results.** The *gain* is what one fighter adds to a mixed party, as in [One of each style](#one-of-each-style).

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Usual fights | +16 | +26 | +21 | +21 | +22 |
| Long fights (twice the HP) | +20 | +29 | +26 | +25 | +25 |

| How many foes attack from range | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| None | +20 | +26 | +24 |
| One in five (the usual) | +17 | +21 | +21 |
| Half | +13 | +14 | +18 |
| All | +5 | +6 | +8 |

What this showed:

- **It lands where the old tree was.** One fighter adds +22 on average at Tiers III and V, against +23 for the old one, among the strong styles and under Ki Rata and a master of cutting.
- **It needs a foe who comes to it.** Against nothing but archers it loses about two thirds of its worth. Bring *Arrows Too*, or a friend with a bow.
- **It's a duellist, not a crowd fighter.** It adds +27 in the Deadly fight at Tier III, and +15 in the Crowd.
- **The refund is what makes it work.** At first a stake was lost whether it worked or not, and the style came out weak: guessing right cost as much as being hit. So you now lose only what you stake above the wager.
- **Drawing the blows doesn't pay.** A fighter who used *Come and Try* every round did worse than one who waited, because it takes more hits than it can turn.
- **The wrestler's way is weaker on paper**, at +15. The script counts being held only as a lost action and leaves out throws, hazards and everything else a held foe makes possible.

The script leaves out the capstone, foes who learn to wait, and how well a real player reads the table. A table that always wagers everything makes the style stronger, and one that never does makes it weaker.

**First things to change** if it's too strong at your table: *Heavier Than It Looks* adds 1 instead of 2, then *Everything Comes Round* works once a fight. If it's too weak, *The Turn* starts at your Tier + 4.

`python3 tools/combat-sim/builds.py styles` prints the average, and `shapes` the Tier by Tier table.

## The true form

*These numbers are from before 29 December 2026, when 18 of the tree's nodes changed. The newer ones are in [Krayu Mat, tidied up](#krayu-mat-tidied-up).*

Krayu Mat was rebuilt in December 2026 around the angel's [true form](styles/krayu-mat.md#the-true-form) coming out of the armour in stages. The goal was to lift the style from about fifteenth to the group just under Ki Rata, where the lore puts it, and to make the player pay for it.

At first each turn showed one more stage for free, and the Burning Crown burned friends as well. Later the same month both changed: **a stage now costs an action**, as many times a turn as you have actions, and **the fire burns only enemies**. To pay for the action, the soul's own blow in the Whole Form went from Tier + 2 to Tier x 2, plus 2.

**Method.** The same as [One of each style](#one-of-each-style): one fighter of the style beside three others, 4,000 fights each. In the script the angel spends one action a turn on the next stage until everything shows. An Aguray Mat fighter burns their soul whenever it's worth it, and shows a stage only with an action they have no better use for, until there's no soul left to burn.

| Build | Gain, Tier III | Gain, Tier V | Mean | Mean with free stages |
| --- | --- | --- | --- | --- |
| Ki Rata, for comparison | +34 | +29 | **+31** | +31 |
| The Art of Cutting, for comparison | +22 | +27 | **+24** | +24 |
| Krayu Mat, Twin Soul first | +22 | +24 | **+23** | +21 |
| Aguray Mat, whole soul | +20 | +24 | **+22** | +23 |
| Krayu Mat, Wings first | +21 | +23 | **+22** | +16 |
| Aguray Mat, half its soul already burned | −10 | +3 | **−3** | −3 |

- **Its place hasn't moved.** It's just under The Art of Cutting and well under Ki Rata. Both columns were measured on the same day, so they're lower than the figures from when the style was first rebuilt.
- **One stage a turn is usually best.** Spending both actions on it in the first turn comes out about a point worse, because you give up your first attack. It's still a real choice when nobody is in reach yet.
- **Aguray Mat is a loan.** With a whole soul it's as strong as Twin Soul. After it has burned all it can, it's worth no more than having no style at all, and it takes several long rests to grow back.
- **First Feather and Burst the Seams are worth more now,** because they save actions.
- **Wings is undersold.** The script has no bands, so flying, reach and free moves count for nothing in it.
- **First things to change.** If the style is too strong, lower the soul's blow to Tier + 2 again, which costs about 3 points. If it's too weak, raise the Burning Crown's fire from half your Tier to your whole Tier, which is worth about 5. If Aguray Mat never seems worth it, let a long rest bring back twice your Tier.

`python3 tools/combat-sim/builds.py souls` prints the table.

## Krayu Mat, tidied up

*These numbers are from before 31 December 2026, when the tree changed shape. The newer ones are in [Krayu Mat as a way out](#krayu-mat-as-a-way-out).*

[Krayu Mat](styles.md#krayu-mat) kept the stages of the true form, burning your soul, the keystones and the capstone. It got rules of its own for the rest: you choose how much to show, it was made to fight gods, fire has a price, holy fire knows its enemies, you aren't human, and the Old Law binds you. Eighteen nodes changed. Several of the Wings nodes now grow with each stage you show, and Aguray Mat has more to do for a fighter on their own.

One fighter of the style, played up one branch, in fights with bands, pushes and foes that use their moves: how many more fights in 100 are won than with a fighter who has no style. Before / after, 2,560 fights a cell. The foes a lone fighter meets have a quarter more HP. Differences of 2 points are mostly luck.

| Tier | Party: Wings | Party: Twin Soul | Party: Aguray Mat | Alone: Wings | Alone: Twin Soul | Alone: Aguray Mat |
| --- | --- | --- | --- | --- | --- | --- |
| I | 9 / 10 | 6 / 6 | 0 / 3 | 15 / 18 | 13 / 13 | 3 / 5 |
| II | 8 / 9 | 4 / 4 | 12 / 10 | 22 / 24 | 18 / 18 | 13 / 15 |
| III | 9 / 9 | 9 / 9 | 15 / 15 | 24 / 26 | 28 / 28 | 20 / 28 |
| IV | 8 / 10 | 8 / 8 | 16 / 16 | 25 / 27 | 32 / 32 | 26 / 33 |
| V | 13 / 13 | 12 / 13 | 14 / 14 | 25 / 25 | 25 / 25 | 20 / 25 |

- **In a party, little has moved.** That was the aim: the style was already where the lore puts it.
- **Aguray Mat is better alone,** by 5 points on average. Most of its old nodes only worked when an ally was hurt.
- **Twin Soul is the same,** because only *Holy Fire Hands* changed there.
- ***Law in the Bones* is worth almost nothing in the numbers.** It's there for the Old Law, and for the nodes that need it.
- **Staying close pays.** An angel who hung back at Short with *Long Feathers* won about 6 fewer fights in 100. The longer reach is for when you can't close in.
- **Not played by the script:** height, hiding and ambushes, *Kick From Above*, *Carried Out of It*, *Pinned Blossom*, the old *Light Before the Dark*, and the capstone.

`python3 tools/combat-sim/krayu.py 2560 old:wings new:wings` runs one branch (also `twin` and `aguray`; add `modes=party` or `modes=solo`). The older `builds.py souls` still plays the tree from before.

## At your lowest

In December 2026 [Invincible Heavy Crashing Wave](styles.md#invincible-heavy-crashing-wave) was rebuilt around humility. The lower a fighter has sunk, the more bodies their wave catches. It used to be an area Strike that was as good for a rich student as for a beggar. This is the test of that first version. The tree has since been [tidied up](#crashing-wave-tidied-up), and the script still plays the older nodes.

**How the script plays it.** One fighter of the style joins three others, as in [One of each style](#one-of-each-style), 2,500 fights for each number, so chance moves one by about 1 point. The fighter drinks a cup a turn while there's a crowd, and stops while their aim is still good against one or two foes. The wave goes through the mobs first and saves the toughest foe for last, when it's at its biggest. Two more fights were added: *Lone*, one Legend a Tier above the party, and *Horde*, three mobs of 8 and two standard foes.

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Owns nothing, drinks | +12 | +23 | +25 | +25 | +26 |
| Owns nothing, sober | +12 | +19 | +20 | +19 | +25 |
| 2 dots of wealth, drinks | +7 | +14 | +14 | +14 | +19 |
| 4 dots of wealth, drinks | +1 | +7 | +5 | +7 | +13 |

| Gain by fight, owning nothing | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Hard | +5 | +22 | +24 |
| Deadly | +3 | +13 | +16 |
| Crowd | +27 | +38 | +38 |
| Horde | +26 | +31 | +16 |
| Lone | +0 | +3 | +13 |

What this showed:

- **It's the crowd-breaker.** Against a crowd it does better than Ki Rata until Tier V, where they draw level. On average Ki Rata is still well ahead of it (+33 at Tiers III and V).
- **Alone against one foe it's just a fighter.** Ki Rata adds +30 in the Lone fight at Tier III, and this style adds +3.
- **Wealth hurts.** Two dots cost about ten points at Tier III and four cost twenty, which is nearly everything the style gives.
- **Drink pays, but not by much**, at Tiers II to IV about five points. At Tier V the *First Step to Royalty* and an unlimited Depth do the same work sober.
- **The first version was far too strong**, up to +60 against a crowd. That's why Depth has a limit unless you learn *One Hundred Thirty*, the damage climbs by 1 a body, and *Nowhere Left to Fall* works once a session.

The script has no bands, so pushes, pulls, drops and *Swinging Wide* aren't in these numbers. A roof edge or a flight of stairs makes *Off the Mountain* better than it looks here.

**First things to change** if it's too strong at your table: *Heavy Crash* deals 1 extra damage instead of half your Tier, then the limit on Depth is half your Tier + 1. If it's too weak, the first body takes 3 damage instead of 2.

`python3 tools/combat-sim/builds.py beggars` prints the tables.

## Drift and the crash

In December 2026 [Flying Snow](styles/flying-snow.md#drift) was rebuilt. A third of the old tree was heavy attacks from a weightless body. Now you hit softly and are hard to catch while you float, and moving and being missed build Drift. Taking your weight back spends all of it on one Strike, and leaves you solid until your next turn. The tree has been [tidied up](#flying-snow-tidied-up) since.

**How the script plays it.** One fighter of the style beside three others, as in [One of each style](#one-of-each-style), 4,000 fights each. The script has no bands, so from Tier III it assumes the fighter moves two bands every turn, and one band before that. The fighter doesn't Strike until it has 3 Drift, unless a light Strike would finish the foe or it has 8 Flame.

| How it's played | Gain, Tier III | Gain, Tier V | Mean |
| --- | --- | --- | --- |
| Float to 3 Drift, then crash | +14 | +21 | **+17** |
| Crash every turn | +10 | +19 | **+15** |
| Tight rooms: no Drift from moving | +8 | +14 | **+11** |

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Usual fights | +6 | +6 | +14 | +14 | +21 |
| Long fights (twice the HP) | +7 | +8 | +15 | +14 | +24 |

What this showed:

- **Floating pays.** At first every point of Drift added damage, and crashing every turn was as good as waiting. So a crash with less than 3 Drift now adds nothing, and waiting is worth about 3 points more.
- **It starts slowly.** At Tiers I and II it's one of the weakest styles. It comes into its own once it can move two bands and leave Close for free.
- **It needs room.** With no Drift from moving, it loses more than a third of its worth.
- **It's still a little high for its group at Tier V.** *Avalanche* is worth about 5 points there, which is why it works once a fight. *Drift Aside* now costs 3 Flame, which took about 2 points off.
- **First things to change.** If it's too strong, let *Avalanche* need 5 Drift. If it's too weak, let *Drift Aside* cost 2 again.

The script leaves out the capstone, hazards, high ground beyond *High Ground Always*, and foes who simply wait for you to land.

`python3 tools/combat-sim/builds.py styles` prints the average, and `shapes` the Tier by Tier table.

## The furnace

In December 2026 [Demon Flips the Cart](styles/demon-flips-the-cart.md#the-furnace) was rebuilt around food. Hunger used to be a bonus: 1 Flame a round for 1 HP, and one node took the HP cost away. Now you light a fire that gives +2 damage at once and burns 1 Fuel a turn. When the Fuel runs out, it burns the fighter. (In between, for a short while, the damage climbed round by round.) These numbers are from before the tree was [tidied up](#demon-flips-the-cart-tidied-up), when the fire gave +2 damage. It gives +3 now.

**How the script plays it.** One fighter of the style joins three others, as in [One of each style](#one-of-each-style), 2,500 fights for each number, so chance moves one by about 1 point. Everyone lights the fire on their first turn and leaves it lit. *Fed* starts with 4 Fuel and three meals. It eats when it has an action to spare, takes the free meal of *Eat Like Three*, and gives up its Press to eat when the fire is about to kill it. *No money for food* is the same fighter with 1 Fuel and no meals. *Starving* has the Last Meal branch and eats nothing on purpose (from Tier II, when *Empty Belly* opens). In *long* fights everyone has twice the HP.

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Fed | +7 | +6 | +20 | +20 | +24 |
| No money for food | 0 | −5 | +7 | +6 | +14 |
| Starving | – | +18 | +19 | +20 | +17 |
| The old tree | +13 | +11 | +21 | +22 | +21 |
| Fed, long fights | +10 | +8 | +25 | +25 | +26 |
| No money for food, long fights | −3 | −11 | +2 | −4 | +8 |
| Starving, long fights | – | +19 | +16 | +15 | +17 |
| Pattram Sword Hand | +14 | +13 | +20 | +19 | +16 |
| Pattram, long fights | +6 | +6 | +12 | +9 | +11 |

What this showed:

- **It still isn't Pattram.** Both are strong from the first round now. But a fed fighter is worth 2 to 5 points more in a long fight than in a short one, and Pattram loses between 5 and 10.
- **A full belly is most of the style.** Without food it gives about a third of what it should at Tier III. At Tier II the fighter would do better to leave the fire out, and in a long fight they are a danger to themselves.
- **Starving on purpose is a real choice, with a clock.** In short fights it's well ahead of the fed fighter at Tier II and level with them at Tiers III and IV. From Tier III it falls 9 or 10 points behind when a fight drags on.
- **It's about as strong as the old tree** from Tier III, and 5 or 6 points weaker at Tiers I and II. Against crowds it's better, because a boulder hits everyone near where it lands. Against a Legend it's worse.

**The fire in another Form.** The fire stays lit when you change Form, so ten other styles that fight with their fists were tried with it too: light it, spend an action to change, and fight on in the other Form with +2 damage and the usual meals. The numbers are the gain at Tiers III and V, with 1,500 fights for each in the long ones.

| Style | Alone | With the fire | Alone, long fights | With the fire, long fights |
| --- | --- | --- | --- | --- |
| Pankrash Circle Fighting | +21, +17 | +15, +14 | +26, +17 | +20, +15 |
| Empty Palms | +18, +27 | +18, +25 | +22, +25 | +22, +24 |
| Krayu Mat | +21, +24 | +19, +19 | +30, +25 | +29, +24 |
| Pattram Sword Hand | +20, +16 | +10, +13 | +13, +10 | +2, +8 |
| Leisure Kicks | +18, +20 | +9, +15 | +25, +23 | +16, +19 |
| Invincible Heavy Crashing Wave | +21, +22 | +17, +17 | +26, +24 | +22, +23 |
| Diamond Soul | +15, +19 | +14, +17 | +15, +15 | +14, +13 |
| Twenty Five Purities Path | +22, +25 | +15, +23 | +17, +21 | +15, +20 |
| Pilgrim Fist | +6, +8 | +7, +7 | +9, +11 | +9, +10 |
| Head of John | +19, +19 | +15, +18 | +22, +19 | +17, +18 |

Nobody comes out ahead by more than chance. (At Tier I Pilgrim Fist gains about 3 points, and Pattram and Twenty Five Purities lose 7 or 8.) The action it takes to change Form, and the ones spent eating, cost about as much as the strength gives, or more. So carrying the fire is safe to allow, and it's a thing to do when you're already burning and the fight changes, not a trick to open with. Ki Rata wasn't tried, because it shuts the strength out.

The script has no bands, so throwing people about isn't in these numbers, and neither are *Dead Men and Horses*, *Share the Table*, *Last Meal* itself or the capstone. It also doesn't burn your friends when you combust, and nobody in it puts the fire out.

**First things to change** if it's too strong at your table: let the fire burn 2 Fuel a turn from Tier III (about 1 or 2 points), then lower the Form to +1 damage (about 3 points). It was too weak at Tiers I and II, so it gives +3 damage now, at every Tier.

`python3 tools/combat-sim/builds.py demons` prints the first table, and `demons carried` the short fights of the second.

## Demon Flips the Cart, tidied up

[Demon Flips the Cart](styles.md#demon-flips-the-cart) kept its fire and its Fuel, and got rules of its own for the rest: the strength comes all at once, Fuel is the only thing to count, everything is something to throw, you're big and in the way, the hunger is never free, and burning up is a way to win. The fire now gives +3 damage instead of +2. Thirteen nodes and all three keystones changed. Most of them used to be small bonuses that any style could have had.

One fighter of the style, played up one branch, in fights with bands, pushes and foes that use their moves: how many more fights in 100 are won than with a fighter who has no style. Before / after, 2,560 fights a cell. Differences of 2 points are mostly luck.

| Tier | Party: Lift the Cart | Party: Hold the Bridge | Party: Last Meal | Alone: Lift the Cart | Alone: Hold the Bridge | Alone: Last Meal |
| --- | --- | --- | --- | --- | --- | --- |
| I | 3 / 4 | 4 / 4 | 2 / 4 | 10 / 13 | 10 / 13 | 8 / 13 |
| II | 2 / 6 | 4 / 4 | 8 / 8 | 11 / 13 | 13 / 15 | 12 / 15 |
| III | 8 / 8 | 5 / 7 | 5 / 7 | 19 / 19 | 15 / 17 | 12 / 13 |
| IV | 10 / 9 | 8 / 10 | 5 / 13 | 17 / 17 | 15 / 22 | 5 / 14 |
| V | 10 / 11 | 7 / 13 | 6 / 11 | 13 / 13 | 11 / 16 | 3 / 6 |

- **The low Tiers are better,** mostly alone. At +4 damage the fire would add only about half a point more in a party.
- **The Last Meal branch gained the most,** because its keystone buys a turn nothing can hurt you in.
- ***Ox in the Arms* swings the foe you hit.** A version that needed a foe already held added nothing.
- ***Shoulder It* takes your Tier off a hit.** Twice your Tier was too strong for someone fighting alone.
- **Some changes are for the feel of it.** *Immovable Bulk* made no difference that could be measured, and *Dead Men and Horses* and *Steaming Body* are worth about 1 point each.
- **The stronger fire is still safe to carry into other Forms.** Ten other fist styles were tried with it. At Tiers III and V they came out level or behind. At Tier I Pankrash gained about 6 points.
- **Not played by the script:** *Shut the Damper*, *Steam Cloud*, the explosion you choose with *Last Meal*, *Embers Remain*, cover on the map and the capstone. It also lets the Press land in *Immovable Bulk*.

`python3 tools/combat-sim/demon.py 2560 old:lift new:lift` runs one branch (also `hold` and `last`; add `modes=party` or `modes=solo`). The older `builds.py demons` plays the new tree too, but has no bands, so it misses most of it. `DEMON=old` gives the tree from before.

## The lent skin

*These numbers are from before 29 December 2026, when half of the tree was turned towards its bearer. The newer ones are in [The stone on your own](#the-stone-on-your-own).*

Diamond Soul was rebuilt in December 2026. A fighter hardens their own body, throws that hardness at sorcery and at blows meant for friends, and a master [lends it](styles/diamond-soul.md#the-gem-skin) to someone else. Being hard always halves the damage of your Strikes. The old tree had a way around that: burst out of the skin for a full blow, then be hard again before the foes moved.

**Method.** The same as [One of each style](#one-of-each-style): one fighter of the style beside three others, 4,000 fights each. One foe in ten fights with sorcery, which is about the compendium's share. The fighter stays hard unless a full blow would drop a foe that a half blow wouldn't. A friend in a lent skin lets go of it to Strike, unless they're badly hurt.

| Build | Gain, Tier III | Gain, Tier V | Mean |
| --- | --- | --- | --- |
| Diamond Soul before, for comparison | | | **+21** |
| Guard: throws the skin at blows and spells | +16 | +20 | **+18** |
| Vessel: lends the skin | +14 | +18 | **+16** |
| Guard, when half the foes use sorcery | +27 | +29 | **+28** |
| Vessel, when half the foes use sorcery | +24 | +24 | **+24** |

- **It comes down a little.** The lore puts it in the fifth group, and it was above it. The guard is still at the top of that group.
- **Sorcerers are its fight.** Against a cult or a court of the Art it's worth as much as a master of cutting. If your campaign is full of them, let *Turn the Word* cost 3 Flame.
- **Lending is a kindness, not an engine.** The friend hits at half strength while hard, so it's best on someone hurt, or on someone who wasn't going to Strike. When it took an action, the vessel did worse for lending it, so it's free and costs 1 Flame.
- **First things to change.** If the guard is too strong, make *Thrown Skin* cost 3. If the vessel seems weak, let *Lend the Skin* cost nothing from the start.
- **What the script leaves out.** Distance, statuses, *Stone Doesn't Answer* and the capstone. So *Cut From One Stone* and *Steady Hand* are worth more than it shows.

`python3 tools/combat-sim/builds.py gems` prints the table.

## The held arrow

In December 2026 [Shivering Arrow](styles/shivering-arrow.md#judgment-and-the-draw) was rebuilt. Drawing used to be an action that gave the next Strike a bonus. Now you judge one foe, draw a little further each turn, and choose when to let go.

**Method.** One archer beside three fighters of other styles, as in [One of each style](#one-of-each-style), 3,000 fights for each number, so chance moves one by about 1 point. The archer judges the toughest foe and draws every turn. While the Hold is 2 or more, a judged foe comes for the archer about one time in three. The rest of the time the archer's friends are in the way.

| When the archer lets go | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| When the arrow would drop the foe, or can't get better | +11 | +18 | +14 | +14 | +19 |
| As soon as there's an arrow on the string | +9 | +13 | +12 | +13 | +19 |
| Only at the longest draw | +11 | +17 | +14 | +14 | +18 |

| How often the judged foe reaches the archer | Tier III | Tier V | Mean |
| --- | --- | --- | --- |
| One time in ten: friends hold the line | +16 | +20 | **+18** |
| One time in three (used above) | +14 | +19 | **+17** |
| Six times in ten: nobody holds the line | +12 | +15 | **+13** |

- **It rises a little inside its group**, from +12 to +17. Ki Rata is still at +34.
- **Waiting pays, but not always.** Up to Tier IV, choosing your moment is worth about 2 points more than letting go at once. At Tier V fights are over sooner, and the quick archer does just as well.
- **Friends matter.** If nobody keeps the judged foe away, the style loses a quarter of its worth.
- **The first version was far too weak**, worse than having no style at all. An archer who only draws makes no Flame and has nothing to put behind the arrow. That's why a Draw takes the place of your Press and gives 2 Flame.
- **First things to change.** If it's too strong, make Hold 3 worth +6 damage and Hold 4 worth +10. If it's too weak, let only a hit of three times your Tier cost Hold, for everyone.

Some nodes have changed since, and [Shivering Arrow, tidied up](#shivering-arrow-tidied-up) has the newer numbers. The script leaves out bands, the capstone and *Road Warden*. Shooting from far away is worth more at a real table than it looks here, and so is *Pin*. It also lets every archer judge rightly.

`python3 tools/combat-sim/builds.py archers` prints the first table. The second comes from changing `lure` in `ARROW`.

## The eye that can't close

Twenty Five Purities Path was rebuilt in December 2026. At the start of each turn the reader chooses [how clearly to look](styles/twenty-five-purities-path.md#the-eye), from 0 to 3. Each point adds 2 damage to their Strikes. Each miss, and the first wound a foe gives them each round, costs them that many HP. The old tree was a set of quiet immunities. The aim was the same strength with a decision in it.

**Method.** The same as [One of each style](#one-of-each-style): one fighter of the style beside three others, 4,000 fights each. *Gain* is how much more often the party wins. *Down* is how often the fighter has fallen by the end of the fight. The one who chooses looks as hard as they can when they have nearly enough Flame to Strike, looks at 1 when they have 6 HP or less, and not at all when they have 3.

| How they look | Gain, Tier I | Gain, Tier III | Gain, Tier V | Down, Tier I | Down, Tier III | Down, Tier V |
| --- | --- | --- | --- | --- | --- | --- |
| Always as little as they can | +8 | +13 | +21 | 71% | 64% | 30% |
| Always 2 | +12 | +19 | +22 | 78% | 66% | 31% |
| Always 3 | +10 | +19 | +27 | 82% | 69% | 27% |
| **Chosen every turn** | +10 | +21 | +27 | 77% | 62% | 25% |
| Mind and Water, chosen every turn | +14 | +21 | +19 | 74% | 64% | 36% |

- **It's as strong as it was.** The mean of Tiers III and V is **+24**, the same as the old tree. A reader who puts their XP into Mind and Water gets +20.
- **Choosing keeps you standing.** Always staring at 3 wins about as many fights, but the reader falls more often: 69 fights in 100 against 62 at Tier III.
- **A beginner should look at 2.** At Tier I one bad turn at 3 can drop you, and you have nothing yet that softens it.
- **At Tier V, staring is nearly safe.** You have the HP to pay for a miss, and *The Perfect Cut* wants you at 3. If that's too easy at your table, let every wound stir the eye, not just the first each round.
- **First things to change.** If the style is too strong, make *Every Weakness* crit on 19+ whatever your Clarity. If it seems weak, let the eye start hurting only from Clarity 2.
- **What the script leaves out.** Everything you give up for a keystone, the piece of your body, the capstone, *Look Harder*, and most statuses. So a master's real number is a little lower than the table's, and *Purity of Blood* and *Unbent* are worth more than it shows.
- **The tree has changed since.** These numbers are from before it was [tidied up](#twenty-five-purities-tidied-up).

`python3 tools/combat-sim/builds.py eyes` prints the table, for the tree as it is now.

## Pride

In December 2026 [Leisure Kicks](styles.md#leisure-kicks) was rebuilt around contempt. It used to kick and then punch every turn. Now everything is a kick, and the hands come out only to finish somebody.

**How the script plays it.** One fighter of the style joins three others, as in [One of each style](#one-of-each-style), 2,000 fights for each number, so chance moves one by about 1 point. The fighter takes their hands out when only that will finish a bloodied foe, or when it saves 3 or more Flame for the next one. *Lone* is one Legend a Tier above the party, and *Horde* is three mobs of 8 and two standard foes.

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Few or no Resources | +16 | +25 | +16 | +18 | +20 |
| 2 or more dots of Resources | +18 | +27 | +19 | +20 | +22 |
| Hands never leave the sleeves | +10 | +20 | +11 | +13 | +17 |

| Gain by fight, few or no Resources | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Hard | +17 | +10 | +17 |
| Deadly | +15 | +15 | +18 |
| Crowd | +15 | +24 | +25 |
| Horde | +11 | +22 | +12 |
| Lone | +1 | +4 | +11 |

What this showed:

- **The killing blow earns its place.** It's worth 3 to 6 points, though it isn't something a fighter does every turn.
- **Wealth helps, but only a little**: about 2 points.
- **It's still below Crashing Wave**, as the lore says it should be, and close to Sword Souls and Diamond Soul.
- **Tier II is its best Tier**, because *Two Kicks* arrives there. It was the same before the rebuild (+25). Two full Presses in one action were too much with Contempt on top (+32 at Tier II), so the second kick gave only 1 Flame. It has given none since [the tidy-up](#leisure-kicks-reworked).
- **A cheap blow was easy to answer.** With only a little Flame behind it, foes could clash with the killing blow for next to nothing, and about half of them failed at Tier V. That's why nobody can clash with it.

The script has no bands and no capstone, and leaves out *Pour Another*, *Sweep* and what follows from it. Reach and room to move make the style a little better than it looks here.

**First things to change** if it's too strong at your table: the limit on Contempt is half your Tier + 1, then a solid hit costs all of it. If it's too weak, the killing blow deals 3 extra damage for each Contempt instead of 2.

`python3 tools/combat-sim/builds.py proud` prints the tables.

## The head that won't die

[Head of John](styles/head-of-john.md#the-head-that-wont-die) was rebuilt in December 2026. The old tree made the whole body hard. Now only the head is: a crit you can see coming does nothing, a hit can be taken on the brow for Flame, and when the body falls the head goes on biting.

**Method.** The same as [One of each style](#one-of-each-style): one fighter of the style beside three others, 3,000 fights for each number, so chance moves one by about 1 point. One Strike in ten comes from a foe the monk can't see. The *talking head* put their XP into the Third Stud instead of the Second. The last row is the same fighter as the first, but the head dies with the body.

| Gain at Tier | I | II | III | IV | V | Mean of III and V |
| --- | --- | --- | --- | --- | --- | --- |
| **Head of John** | +12 | +14 | +18 | +20 | +21 | **+19** |
| The talking head | +13 | +13 | +13 | +14 | +16 | **+15** |
| The old tree | +20 | +22 | +19 | +17 | +14 | **+16** |
| If the head died with the body | +12 | +13 | +13 | +14 | +11 | **+12** |

- **It's worth about what it was**, but it grows. The old tree gave most of its toughness at Tier I and then fell behind. The new one starts softer, because the rest of you is.
- **Living on is a third of the style at Tier III and half of it at Tier V.** A head that bites every round is a Press the party would otherwise have lost.
- **The first version was too strong**, at +25. *Take It on the Brow* cost 1 Flame and could stop all of a blow meant for a friend. Now it costs 2, and a friend always takes half.
- **First things to change.** If it's too strong, let the head act every second round, or move *Flat Against the Studs* to Tier IV, which costs it about 2 points. If it's too weak, make *Take It on the Brow* cost 1 for everyone who only guards themselves.

The script leaves out the capstone, bands, Rescue with no harm done, and everything that happens between fights. So a party with a healer gets more from this style than the table shows.

`python3 tools/combat-sim/builds.py heads` prints the table, with the tree as it is now. It was [tidied](#head-of-john-tidied) after these numbers were written down.

## Head of John, tidied

[Head of John](styles.md#head-of-john) got a theme of its own: *use your head*. Only the head is hard, you meet the blow with it, it's your weapon, and losing your body isn't the end. Nodes that any style could have had now do something with the head. *Head First* replaces *Thick Skull*, and *Iron in the Bone* and *Closed Meridians* are gone, with what they did folded into *Impervious* and *Meridian Block*. *Stone Brow*, *Crack Bone*, *Forehead Beam*, *Callused Scalp*, *Brow Takes the Answer*, *Twenty-Five Studs* and *Keep Talking* do something new, and *Take It on the Brow* starts at Tier I. A head whose owner came alone gets one bite to win the body back.

**In a party.** One Head of John fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 2,500 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

| Tier | The Force | The Skin | The Life |
| --- | --- | --- | --- |
| I | 10 / 9 | 10 / 9 | 9 / 10 |
| II | 8 / 9 | 9 / 9 | 9 / 8 |
| III | 8 / 12 | 14 / 14 | 10 / 9 |
| IV | 7 / 13 | 24 / 19 | 16 / 16 |
| V | 8 / 11 | 14 / 15 | 11 / 13 |

**Alone.** The same fighters with nobody beside them, against foes with 1.4 times the usual HP and their Tier to hit. Fights won in 100, before / after, 6,000 fights a cell. The last column is what the lone head's bite adds.

| Tier | No style | The Force | The Skin | The Life | The bite |
| --- | --- | --- | --- | --- | --- |
| I | 50 | 72 / 78 | 72 / 82 | 72 / 77 | 4 to 5 |
| II | 49 | 73 / 76 | 80 / 82 | 73 / 76 | 2 |
| III | 34 | 64 / 71 | 78 / 79 | 71 / 73 | 2 to 3 |
| IV | 26 | 61 / 75 | 88 / 85 | 70 / 75 | 3 to 8 |
| V | 16 | 72 / 86 | 84 / 88 | 71 / 82 | 3 to 4 |

- **The Force caught up.** It had fallen to the bottom from Tier III on, because a Daze and a hold don't do much for a style that hits things.
- **The jump at Tier IV is smaller.** *No Blade Cuts It* took 1 Flame off every *Take It on the Brow*, which made a wall out of one keystone. Now the block leaves your interrupt free.
- **The bite follows the usual rules for a reason.** One that ignored Guard and Armor added up to 15 points. Letting the last of a fallen party use it added 4 to 6 in parties, so it's only for someone who came alone.
- ***Flat Against the Studs* stays at a total of 15.** Tying it to how far a Strike beats your Defense changed nothing, because a foe's bonus to hit grows with its Tier either way.
- **Not played by the script:** the immunities, pushes, Prone, *Head First*, how far *Forehead Beam* reaches, *Brow Takes the Answer*, nodes shared with other trees and the capstone.

`python3 tools/combat-sim/head_of_john.py` runs the first table, and `alone` after it runs the second. Anyone can Declare in it, so don't compare it with the older style tables.

## Many palms

In December 2026 [Empty Palms](styles.md#empty-palms) was rebuilt around what it's known for: many strikes at once, thrown a long way, and one enormous palm for enormous things.

**How the script plays it.** One fighter of the style joins three others, as in [One of each style](#one-of-each-style), 2,000 fights for each number, so chance moves one by about 1 point. The fighter throws the great palm at anything bigger than they are and a flurry at everything else. *Lone* is one Legend a Tier above the party, and *Horde* is three mobs of 8 and two standard foes.

| Gain at Tier | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Many palms, or the great one when it fits | +20 | +19 | +20 | +24 | +27 |
| Many palms only | +21 | +18 | +19 | +24 | +27 |
| The great palm every time | +17 | +14 | +16 | +20 | +23 |
| One plain palm (always angry) | +5 | +6 | +9 | +8 | +12 |

| Gain by fight | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Hard | +17 | +15 | +23 |
| Deadly | +18 | +22 | +25 |
| Crowd | +24 | +21 | +32 |
| Horde | +18 | +18 | +11 |
| Lone, with the great palm | +3 | +21 | +37 |
| Lone, many palms only | +4 | +14 | +30 |

What this showed:

- **The palms are the style.** Without the flurry it's worth less than half as much, so making the fighter angry is a real way to beat them.
- **The great palm does its own job.** Against a lone Legend it adds 7 points or more from Tier III, and in an ordinary fight a flurry is as good or better.
- **Ki Rata is still ahead**: about +34 at Tier III, against +20. At Tier V they're close (+28 and +27), but the party wins more than 9 fights in 10 there, so there's little room left to show a difference.
- **The first version was far too strong** (+36 at Tier III). The numbers came down to 2 damage a palm, one body from a mob for the whole flurry, and a finisher that needs three hits.
- **The calm had to cost something.** *Little-Finger Parry* and *Turn the Point* were free, and were worth more than the palms were. Now they cost 1 and 3 Flame, and the keystone makes the parry free again.

The script has no bands and no capstone, so it doesn't count reach. That makes the style better than it looks here, above all on a big open map.

**First things to change** if it's too strong at your table: the third palm waits until Tier V. If it's too weak, *No Wasted Palm* rolls every missed palm again, not just one.

`python3 tools/combat-sim/builds.py palms` prints the tables. Several nodes have changed since (see [Empty Palms, tidied up](#empty-palms-tidied-up)), so it no longer gives exactly these numbers.

## One obsession

The [Shadow Arts](styles.md#the-shadow-arts) used to be one general-purpose assassin. Now a character belongs to one of thirteen clans, whose obsession always works, and steals tricks that work fully only once a fight. The test is the one from [One of each style](#one-of-each-style): one fighter of the clan with three fighters of other styles, 2,500 fights for each number, so chance moves one by about 1 point. All thirteen know the same stolen tricks and their own clan's.

| Clan | Gain at Tier III | Gain at Tier V | Mean |
| --- | --- | --- | --- |
| Toad | +25 | +26 | **+25** |
| Fox | +25 | +23 | **+24** |
| Centipede | +21 | +25 | **+23** |
| Wolf | +22 | +23 | **+23** |
| Lizard | +20 | +22 | **+21** |
| Scorpion | +20 | +22 | **+21** |
| Moth | +20 | +21 | **+20** |
| Spider | +23 | +18 | **+20** |
| Stone Beetle | +17 | +24 | **+20** |
| Wasp | +19 | +22 | **+20** |
| Panther | +20 | +20 | **+20** |
| Viper | +19 | +17 | **+18** |
| Bat | +16 | +19 | **+17** |
| *No clan, only the tricks* | +12 | +16 | **+14** |
| *A Viper with no tricks* | +12 | +7 | **+9** |

- **The strength stayed where it was.** The thirteen average +21. In the same test the old tree's best build, with the Centipede's and Wolf's nodes, gains +21, and the old poisoner only +5.
- **You need both halves.** The tricks without a clan, or a clan without tricks, are worth about half to two thirds of the whole.
- **The clans are close, not equal.** Toad and Fox lead, Bat and Viper trail. Bat, Moth, Panther and Spider are about where people stand, and the script has no bands, so they're worth more on a map than here.
- **Fading hardly shows.** In fights where everyone has twice the HP, a Viper, a Centipede and a Toad gain about as much as in short ones, or a little more, because the obsession and the poison keep working. Running out of surprises changes what you can do more than how often you win.
- **At Tier I** a Viper gains +13, a Centipede and a Toad +12.

**Not counted:** the capstone, *Nobody Saw*, clan law, and being hunted. The script guesses how often a partner is at Close (60%), how often a foe walks into a trap (70%) and whether a Panther ends a turn alone (60%).

**If it's too strong at your table,** make *Beetle's Back* cost 2 Flame, or have the Toad's blood Poison one foe a fight. **If it's too weak,** let every trick be fresh again when you've dropped a foe.

`python3 tools/combat-sim/builds.py clans` prints the table, and `clans long` the long fights.

## The Shadow Arts, tidied up

Many of the [Shadow Arts](styles.md#the-shadow-arts) clans had tricks that only repeated their own obsession: a Bat paid an action for a glide it had for free, and a Wolf without a partner had nothing. Twenty-three nodes changed so that a clan's own tricks add to what it already does. Some have a line for that clan alone, and a lone Wolf names a prey.

How many fights in 100 are won, before / after, 7,500 fights a cell. The party is one Shadow Arts fighter with three of other styles. Alone, foes have more HP so that the numbers don't all sit near 100. Differences of 1 or 2 points are mostly luck.

| Tier | In a party, average of the clans | Alone, average of the clans | Alone, the Wolf |
| --- | --- | --- | --- |
| I | 58 / 58 | 77 / 77 | 70 / 75 |
| II | 71 / 71 | 82 / 83 | 77 / 80 |
| III | 68 / 68 | 74 / 77 | 61 / 77 |
| IV | 75 / 75 | 78 / 80 | 67 / 78 |
| V | 91 / 92 | 87 / 89 | 75 / 90 |

- **In a party nothing much moves.** Every clan's average over the five Tiers changes by less than 2 points.
- **The Wolf can hunt alone.** It was the weakest clan alone from Tier III, and now it's in the middle or above.
- **The Panther pays a little.** *Panther Silence* used to mean that attacking never gave a Panther away. Now only a Press doesn't, which costs about 3 or 4 points at Tiers III and IV in a party.
- **Tried and dropped.** A Scorpion's free traps dealing the damage bonus every time was worth 7 points at Tier III, so they deal the whole Tier, and only the first time for each foe. A Toad with no flat damage and no spines fell to 64% alone at Tier III.
- ***Black Lotus* hardly shows.** Only about 1 Strike in 100 meets a foe that's already Poisoned, because poisoned foes are usually dead by then.
- **Not played by the script:** movement, *Black Powder*, *Nobody Saw*, *Kick From the Dark*, *Weightless Drop*, *Wolf Pair*, *Wasp's Eye*, *Flicker Away* and the capstone.

`python3 tools/combat-sim/shadow_arts.py 2500 party` runs the table, and `solo ease=1.35,1.4,1.4,1.6,1.8` the lone fights. The older table in [One obsession](#one-obsession) uses the tricks as they were.

## Path balance

Parties of four of the same Path in the bare engine don't come out even, and aren't meant to: Iron is the wall. `python3 tools/combat-sim/paths.py bare` runs them from Standard to Deadly at Tiers I, III and V (1,000 fights per cell). Before the first December 2026 pass Iron won 96% on average, Breath 88%, Edge 80% and Art 75%, and in a Deadly fight at Tier I Iron won 81% against Art's 20%.

That run leaves out abilities, and real parties mix Paths. So `python3 tools/combat-sim/paths.py compare` plays the Hard and Deadly encounters of the [Simulated playtest](simulated-playtest.md) with its two parties (one character of each Path, every ability counted), then again with one Path's character left at home, foes still built for four. The drop in the party's win rate is the hole that Path leaves: equal holes mean each Path pulls equal weight. 600 fights per cell:

| | Iron | Edge | Breath | Art |
| --- | --- | --- | --- | --- |
| Hole before | 46% | 43% | 53% | 45% |
| Hole after | 46% | 44% | 52% | 45% |
| Defeated in a full party, before | 50% | 35% | 46% | 33% |
| Defeated in a full party, after | 49% | 34% | 45% | 31% |

What this showed:

- **With abilities, the Paths already pull about equal weight.** The holes sit within 10 points of each other. Breath leaves the biggest, because Kindle and rescues hold the rest of the party up. The gap between the two parties' builds of the same Path (up to 17 points: the Hunter and the White Hand are the lightest) is bigger than the gap between Paths, so the next lever is Disciplines, not Path numbers.
- **Path numbers move a mixed party very little.** Taking 4 HP off Iron or adding 2 damage to Edge moved a hole by 1 to 3 points.
- **Art isn't the one that falls.** In a mixed party the sorcerers stand back and go down least; Iron, at the front, goes down most. So Iron keeps its numbers, and its Armor stays as it is.
- **The change:** Edge gets +1 damage, a Path that hits harder rather than dodges more, and Art goes from 12 to 14 base HP. This closes the bare-engine gap where it was widest without moving the mixed-party holes: Edge 80% → 84% and Art 75% → 81% on average, and at Tier I Deadly Edge 35% → 49% and Art 20% → 38%. Iron and Breath don't change.

### HP pass: Iron the toughest

After that pass Iron, Breath and Art all had 14 base HP, so on paper a sorcerer was as tough as a knight before Armor. Base HP is now **Iron 16, Breath 12, Art 12, Edge 10**. Edge stays lowest because it is the hardest to hit: with Defense 10 it already lasts about as long as Art does with 12.

300 fights per cell. The holes are measured as above; the win rates of parties of one Path come from `paths.py bare` (1,000 fights per cell) and `paths.py mono`, a new run with every ability counted, where the party is the Path's four Disciplines in the Hard and Deadly encounters.

| | Iron | Edge | Breath | Art |
| --- | --- | --- | --- | --- |
| Hole, HP 14 / 10 / 14 / 14 | 46% | 50% | 55% | 37% |
| Hole, HP 16 / 10 / 12 / 12 | 48% | 48% | 53% | 36% |
| Four of one Path, every ability, before | 95% | 82% | 96% | 87% |
| Four of one Path, every ability, after | 96% | 82% | 95% | 81% |
| Four of one Path, bare engine, before | 96% | 84% | 88% | 81% |
| Four of one Path, bare engine, after | 97% | 84% | 79% | 74% |

- **Mixed parties barely notice.** The two full parties win 89% on average instead of 90%, and no hole moves by more than 2 points. The Discipline spreads stay within 5 points.
- **Four sorcerers pay for it.** They drop 6 points, to level with four Edge characters. The harshest fights take most of it: Deadly at Tier II goes from 36% to 25%, and Deadly at Tier IV from 72% to 53%. If that shows at the table, strengthen Art's magic rather than its HP. Starting Will at 2 gave back only 1 point; +1 damage gave back 3.
- **Four Breath characters** lose 1 point with their abilities, though 9 in the bare engine: healing and Kindle cover the lost HP.

### One mechanic each for Iron, Edge and Breath

Ethan asked for simpler Paths (December 2026): each gives its Defense, HP, one small benefit and one mechanic that is the same for all its Disciplines. Art stays as it was for now.

| Path | Benefit | Before | Now, once a round |
| --- | --- | --- | --- |
| Iron | Armor 2 | *Heroics*, with a trigger for each Discipline: 1 Flame and +1 damage on the next Strike | 1 Flame when a foe's Strike hits you |
| Edge | Damage +1 | *Finishing Blow*, with an effect for each Discipline, and 1 more Flame from Pressing a bloodied foe | 1 Flame when a foe's Strike misses you |
| Breath | Guard +1 (it had none) | *Kindle*, with a rider for each Discipline | 1 Flame when a foe Presses you |

Iron's Armor has since gone from 2 to 1 (Ethan, December 2026). Every result on this page is from before that.

*Kindle* is now a trait of the Halo-Bearer, *Finishing Blow* a trait of the Shadeside Knife, and the Juggernaut's Flame from a Rush or a collision is part of *Unstoppable*. The other nine riders are gone.

**Parties win a little more, and Breath is the reason.** Full rules, every Hard and Deadly encounter, 300 fights each (120 for four Breath characters). The first row already has the new Iron and Edge.

| Breath has | Templates party | Custom party | Four Breath characters |
| --- | --- | --- | --- |
| Neither change | 93% | 84% | 90% |
| Only the Flame when Pressed | 94% | 85% | 93% |
| Only +1 Guard | 95% | 90% | 94% |
| Both | 96% | 91% | 96% |

Before this pass the two parties won 94% and 88%, and four Breath characters 88%.

- **Four of one Path, before and now:** Iron 97% and 97%, Edge 84% and 82%, Breath 88% and 96%, Art 72% and 72%.
- **The hole each Path leaves** when its character stays at home, before and now: Iron 52% and 50%, Edge 54% and 51%, Breath 54% and 60%, Art 43% and 42%. Breath now carries the most. If it's too strong at the table, the Guard is the part to look at first.
- **The Disciplines are closer together.** The spread went from 8 to 5 points in Iron and from 10 to 9 in Edge. In Breath it went from 5 to 6, with the Atru Mystic lowest.

**How often each one happens.** The share of a character's rounds in which it gives Flame, over every encounter:

| Path | Templates party | Custom party |
| --- | --- | --- |
| Iron | 36% (1.2 a fight) | 50% (1.3 a fight) |
| Edge | 32% (1.1 a fight) | 3% (0.1 a fight) |
| Breath | 56% (1.7 a fight) | 78% (1.7 a fight) |

Foes usually Press before they Strike, so Breath's happens most. The 3% is a Hunter with thrown knives who stands back, where few foes get to Strike them: *Untouched* did almost nothing for an Edge character who fights from range, so *Opening* replaced it (below).

`TUNE=one_mechanic=False EDGE_PRESS=bloodied python3 tools/combat-sim/disciplines.py` runs the old mechanics.

### Opening instead of Untouched

Ethan asked for another Edge mechanic that a foe still sets off (December 2026). *Opening* gives 1 Flame once a round when a foe you can see misses an attack against anyone, where *Untouched* needed a foe's Strike to miss you. How often each happens, as a share of the Edge character's rounds over every encounter (100 fights each). The last two rows swap the two characters between the parties, because the parties differ in more than range.

| Edge character | *Untouched* | *Opening* |
| --- | --- | --- |
| Cutter, up close, templates party | 41% (1.7 a fight) | 78% (3.2 a fight) |
| Hunter with thrown knives, at range, custom party | 6% (0.2 a fight) | 27% (1.1 a fight) |
| Cutter in the custom party | 31% (0.9 a fight) | 42% (1.2 a fight) |
| Hunter in the templates party | 5% (0.3 a fight) | 66% (3.3 a fight) |

At range it now happens at least four times as often. The rest depends on the party: the templates party's allies are missed more.

**Win rates barely move.** Over the sample fights with both parties (400 each), Standard stays at 99%, Hard goes from 88% to 89% and Deadly from 74% to 76%. HP left doesn't change. Leaving the Edge character at home costs about 1 point more than before (69% and 70%). Four Edge characters together go from 59% to 64% over the Hard and Deadly fights. The four Edge Disciplines keep their order: Hunter 86%, Duellist 84%, Shadeside Knife 75%, Cutter 72%.

`EDGE_MISS=own` before any of the simulation's commands goes back to *Untouched*.

### Edge's base benefits, made passive

Ethan's rules for a Discipline's base benefit (December 2026): it's passive, and it never improves by itself. What improves it is an ability you can pick from rung 2. Edge is the first Path to follow them:

- **Cutter.** *One Cut* gives +Tier damage on your first Strike each round (now +1, see [Edge abilities](#edge-abilities)). It gave that on your first Strike each fight, and from rung 2 also after each foe fell.
- **Shadeside Knife.** *Finishing Blow* gives +2 damage against a foe at half HP or less, seen or not. It dropped a foe that couldn't see you. *Shade-Step* is now an ability to pick.
- **Duellist.** *Challenge* no longer curses the foe's attacks on others. Its upgrade is the ability *Next Challenger* (first from rung 2, now from Tier I). Later it lost its +1 to hit as well (see [Edge abilities](#edge-abilities)).
- **The Hunter.** The *Shadow School* is the base benefit. The Quarry is still marked, but the mark gives no bonus. *Deep Mark* (+1 damage against it) and *Next Trail* (a free new mark) are rung-2 abilities.

Party win rate with each Discipline in the Edge seat, over the Hard and Deadly fights (600 each). Every character has as many Discipline abilities as their Tier allows:

| Discipline | Before | After |
| --- | --- | --- |
| The Hunter | 87% | 85% |
| Duellist | 84% | 83% |
| Shadeside Knife | 77% | 76% |
| Cutter | 73% | 74% |
| *spread* | *14.3 points* | *10.9 points* |

- **The Cutter is still last.** It gains up to 3 points at Tiers I to IV and none at Tier V. A flat +1 damage each round was tried first: it left the Cutter at 71%, because +1 doesn't grow with Tier as the damage around it does.
- **Most of the gap is in one party.** The Cutter wins 87% in the templates party and 61% in the custom party, where the seat belongs to a character who throws knives from range.
- **The sample fights** go from 90% to 88% won at Hard and from 78% to 77% at Deadly. Standard stays at 99%.
- The simulation's Hunter has the Wolf school. Its pack-mate now gives the Flame the rules say. Before, it did nothing at range.

**Through Many no longer splits its damage** (December 2026), because working out the shares was slow. It's now one Strike, and a hit deals damage equal to your damage bonus to up to two other foes in the band, if the same roll also meets their Defense. A Cutter who takes it in place of *Parting Cut* wins 78% of the Hard and Deadly fights (500 each), against 74% without it. With the split it was a bad pick: 70%. It helps most at Tiers I, II and IV and hardly changes Tiers III and V. Without the check against each foe's Defense it won the same 78%. `TUNE=through_many=edge` runs the rule, `=auto` leaves out that check and `=split` is the old text.

**Hair-Fine Edge only cuts Armor** (December 2026). The Cutter's Halo active is now just "your Strikes ignore 1 Armor". It also made Strikes reach Short, and from rung 3 ignored 2 Armor and reached Medium. The Cutter still wins 74% of the Hard and Deadly fights (600 each). The simulated Cutter doesn't use reach well: with the longer reach it won no more than without. A player who used it to stay out of danger may feel the change more. `TUNE=hair_fine=old` goes back.

**Bladeless Cut no longer ignores Armor or cover** (December 2026). It still can't be clashed and always gets *One Cut*'s bonus. The Cutter still wins 74% (600 each). The simulation never let it ignore cover, so only the Armor is measured. `TUNE=bladeless_armor=True` goes back.

**Halo drops after the Signature, not before it** (December 2026). Halo effects now count during a Signature, for every Discipline and for foes. It hardly moves the win rates. Over the Hard and Deadly fights (300 each), only The Refined gains more than a point, from 65% to 67%, probably because *Writhing Shadow* now stays lit through *House of Smoke*. The other fifteen Disciplines stay within 1 point, which is about the noise. `TUNE=sig_halo=before` goes back.

**Bladeless Cut became *Final Slash*** (December 2026). The Cutter's Signature is now a Strike at normal reach that can't be clashed, always gets *One Cut*'s bonus and is a crit if it hits. It used to reach any foe in sight, and at rung 5 every foe in sight. The Cutter wins 73% (600 each), against 74% before. The loss is all at Tier V (74% to 69%), from cutting only one foe. The crit adds nothing you can see in the win rate: a Signature comes about once a fight, and a crit is worth +Tier damage. `TUNE=final_slash=bladeless,ultimates=True` goes back, and `=plain` leaves out the crit.

**No more Ultimates** (December 2026). A Signature no longer grows stronger at rung 5, so rung 5 gives one more ability. With no Ultimates anywhere in the party, the Tier V Hard and Deadly fights go from 81% won to 78%, averaged over all sixteen Disciplines in their seats (500 fights each). The seats that lose most are the Duellist (86% to 80%) and the Shadeside Knife (77% to 72%). Only two sample fights are at Tier V, so read these as rough. `TUNE=ultimates=True` goes back.

**Draw and Cut's mastery** (December 2026) makes sheathing a free action, where it gave two uses a fight that cost no action. A Cutter with it can use *Draw and Cut* every turn. It can't loop inside a turn, because each use takes both the Press and the Strike. In the Tier IV and V Hard and Deadly fights (1,000 each) the two are level: 61% and 69% won with the new one, 60% and 69% with the old, 59% and 68% with neither. `TUNE=draw_mastery=twice` runs the old one. The mock fights never used the old mastery before, and only Tier V builds take one.

**Read the Line is about one foe** (December 2026). The boon is for your next Strike this turn against the foe you Pressed, not against anyone, and it doesn't stack. With its first talent, if you don't Strike, you keep it against that foe until the end of your next turn. The Cutter wins 73% with the old text, the new text and the new talent alike (600 each), because the simulated Cutter nearly always Strikes the foe it Pressed, in the same turn. `TUNE=read_line=any` goes back.

**Parting Cut and Sever** (December 2026). *Parting Cut*'s second talent now cancels the foe's move on a hit, so it's Immobile on the hex it was leaving. In play mode it used to finish its step first. *Sever*'s mastery lets you choose which effects end. The mock fights use neither ability, so there are no win rates for them.

**Still Mind** (December 2026). It used to stop every Daze and give 1 Flame on a turn that started with no foe at Close, which paid a swordsman for staying away. Its talents and mastery each added one more status. Now it lets you ignore one Daze, Pacified or Hatred a round. The Cutter goes from 73% to 72% of Hard and Deadly fights (600 each). Foes in the mock fights rarely use Pacified or Hatred, so the talents barely show there.

**Through Many cuts along a line** (December 2026). The other foes can now stand in the same band or in a straight line from you through the first, as long as the Strike reaches them. The second talent used to give the Strike reach out to Medium, and now gives 1 Flame for each other foe hit (max 2). In the Hard and Deadly fights (600 each) a Cutter wins 72% without *Through Many*, 77% with it either way, and 79–80% with the new talent. The line adds little there because a sword only reaches Close.

**Through Many's second talent gives 1 Flame at most** (December 2026). It gave 1 for each other foe hit, up to 2, and now gives 1 Flame if the Strike also hits another foe. In the Hard and Deadly fights (1,500 each) the Cutter wins 80.0% with it, against 80.5% before and 78.4% with *Through Many* and no talent. So the cap changes little: nearly all of the talent's worth was in the first Flame. `TUNE=through_many=line,through_many_flame=2` plays the old talent, and `=1` the new one.

**Through Many cuts through one other foe** (December 2026). It reached two, and Talent A added two more. Now it reaches one, and Talent A adds one. Only Cutters with *Through Many* were winning too often, so the cut is there and not in *One Cut*. In the Hard and Deadly fights (1,500 each; 1,000 for a Cutter without it):

| The Cutter has | Before | Now |
| --- | --- | --- |
| No *Through Many* | 73% | 73% |
| *Through Many* | 78% | 76% |
| With Talent A | not tested | 78% |
| With Talent B | 80% | 77% |
| With both | not tested | 80% |

Other trims tried, all with Talent B (1,000 each): the others take damage equal to your Tier, 77%; they take half your damage bonus, 77%; Armor reduces it, 79%; it costs 1 Flame, 78%; *One Cut* gives +1 instead of +Tier, 78%, but 70% for a Cutter without *Through Many*. `TUNE=through_many=line,through_many_max=2` plays two foes, and `through_many_dmg` and `through_many_cost` play the others.

**Through Many costs Flame** (December 2026). It costs 1 Flame on top of the wager. Its talents and mastery stay the same. The win rates above are from before this cost, and will be measured again once the other changes to the abilities are in. `TUNE=through_many_cost=0` goes back.

**Lunge and Footwork** (December 2026). *Lunge* is now a Sprint and a Strike as one action. It was a Strike that reached Short. The Duellist goes from 72% to 73% of the Hard and Deadly fights (600 each), with either talent. Its mastery lets you Lunge again whenever the Strike drops the foe, with no limit but Flame, and that doesn't change the win rate. In the four Hard and Deadly fights at Tiers IV and V, at most 6 turns in 100 with a *Lunge* reached a second one. Against ten weak foes or groups at Tier V it was 37 in 100, and against sixteen it was 29, four of them with a third. A mob counts as one foe, so the chain only goes on once its last body falls or it routs. *Next Challenger* and its Flame were in those tests. *Footwork* loses its second band of movement and its pass through difficult features. The mock fights don't use it. `TUNE=lunge=reach` goes back to the old *Lunge*.

**Hidden Reserve's mastery** (December 2026). It used to add your Tier to one clash a fight. Now a foe that clashes with your hidden wager and loses takes a crit, every time. The simulated Duellist doesn't have *Hidden Reserve*, so there's no win rate for it.

**The Duellist loses Measure and Salute** (December 2026). *Measure* spent an action to learn the challenged foe's numbers and gain 2 Flame. *Salute* made a formal duel hard to refuse, outside combat. That leaves the Duellist eight abilities, the usual number. A saved character who had either picks another in its place, and any XP spent on its talents comes back. The simulated Duellist never used them, so the win rate stays at 72%.

**Disarmed and Bind the Blade** (December 2026). *Disarmed* used to be *Weakened* until you spent an action. Now it takes the weapon away: a hero fights unarmed, and a foe has −2 damage and only reaches Close, until they spend an action to get it back. No foe in the compendium can Disarm a hero, and 56 of the 113 stat blocks hold a weapon that can be knocked away.

*Bind the Blade* Disarms as well with its talent A, and its mastery goes on to a Strike in the same action. The Duellist's share of the Hard and Deadly fights (600 each):

| Bind the Blade | Won |
| --- | --- |
| Not used at all | 76% |
| Talent B (1 Flame) | 74% |
| Talents A and B | 74% |
| Talent B and the mastery | 72% |
| Everything | 72% |

The mock Duellist uses it whenever the Flame allows, and that costs more than it saves: a miss uses up the Strike, and Weakened covers one foe for one turn. The mastery also takes the place of *Parry*'s. `TUNE=bind_pick=A` (or `mastery`, `both`) plays each version.

**Perfect Counter no longer draws the challenged foe** (December 2026). The Duellist wins 72% of the Hard and Deadly fights, against 76% when the challenged foe had to attack (600 each). If every foe leaves the Duellist alone while it's up, that falls to 69%.

**You choose Perfect Counter's wager** (December 2026). It used to spend all your Flame. Now you choose how much, and one wager still pays for every answer. The Duellist wins 72% of the Hard and Deadly fights wagering everything, and 71% keeping 2 or 4 Flame back (600 each). `TUNE=counter_keep=2` keeps 2 back. The Flame is spent even if nobody attacks.

**Concealed counts from Short, and anyone can Hide** (December 2026). *Concealed* used to curse attacks from Medium or further, and now does from Short or further. The Shadeside Knife wins 74% of the Hard and Deadly fights either way (600 each), because most foes that attack a Knife are at Close, where Concealed does nothing. Standing in Concealment used to curse attacks from Medium or further as well. Now it does nothing unless you *Hide*. The new action isn't in the mock fights, which have no Concealment to hide in. `TUNE=concealed_from=2` goes back.

**Edge has no rung 3 Halo upgrades** (December 2026). *Smokeless Dark* no longer adds Defense, and *Shadow-Step* works once a round at every Tier. The Shadeside Knife still wins 74% of the Hard and Deadly fights (600 each). The mock fights never used the Hunter's extra teleports, so there's no win rate for that. *Still Mind*'s first talent now gives at most 1 Flame a round.

**Riposte takes no interrupt** (December 2026). It answers only your challenged foe, at every Tier, and leaves your interrupt free for *Parry*. It used to answer any foe from rung 3. The two changes cancel out: the Duellist wins 76% of the Hard and Deadly fights, against 75% before (600 each).

**The Duellist's list** (December 2026). *Next Challenger* can be taken from Tier I, *Parry* is only +3 Defense against one attack, and *Second Intention* (keep all your Flame when a Strike misses) is gone. The Duellist wins 78% of the Hard and Deadly fights (600 each), where it won 83%. Nearly all of that is *Second Intention*: a missed Strike now costs its Flame, as it does for everyone else. *Parry* and *Riposte* are separate interrupts again, so doing both takes *Parry*'s mastery or two rounds, which makes no difference to the win rate. `TUNE=duel=old` goes back to the old list.

**A smaller Parry** (December 2026). *Parry* adds +2 Defense against one attack, or +3 with Talent A, where it was +3 and 5. It still stacks with *Guard Up* and *Challenge*. The Duellist wins 74% of the Hard and Deadly fights (600 each), the same as before, and with Talent A 74% where it was 75%. `TUNE=parry=3/5` goes back, and `parry_pick` chooses the talents.

**Parry costs Flame** (December 2026). It costs 2, or 1 with Talent B, which used to pay 1 Flame when the attack missed. Spending it builds Halo, like any other Flame. It's also used after the attack is rolled, so the Flame only goes on an attack the extra Defense turns into a miss. The Duellist wins 74% of the Hard and Deadly fights (600 each), and 73% if they never *Parry*. Paid for before the roll, it won no more than never using it. `TUNE=parry_cost=0/0` and `parry_roll=before` go back, and `parry_when` changes how freely it's used.

**The Shadeside Knife, reviewed** (December 2026). It now depends on Concealment. *Smokeless Dark* gave a free *Hide* once a turn (since changed, below), *Shade-Step* is an action that lands in Concealment, and *Backstab* and *Mark the Throat* only ask whether you're Concealed. *Smoke Bomb* makes a place to hide, and *Fade* and *Whisper Network* are gone. *Knife in the Dark* is one wager and one roll against every foe within Short.

| Over the Hard and Deadly fights (600 each) | Knife wins |
| --- | --- |
| The old abilities | 72% |
| The new ones, with *Smoke Bomb* | 74% |
| Without *Smoke Bomb*, so nowhere to hide | 74% |
| With Concealment everywhere | 76% |
| *Knife in the Dark* at half damage to all but one foe | 73% |

The mock fights have no Concealment except the smoke. They also used to let a hero stay Concealed after a Press. A Press is an attack, so now it ends, and that took the old Knife from 74% to 72%. They don't play *Shade-Step* or *Distraction*. `TUNE=smokeless=both,backstab=armor,knife_fade=True,knife_sig=split,throat=18,knife_poison=hit,knife_blind=True` goes back to the old abilities.

**Smokeless Dark and Backstab** (December 2026). For the Knife at Halo 3, any hex with a foe in it now has Concealment, and the free *Hide* is gone. *Backstab*'s first talent stops the foe using interrupts against it, so it can't clash, where it used to ignore Armor. Its second keeps you Concealed only if the Strike drops the foe. The Knife wins 75% of the Hard and Deadly fights, level with the text before (600 each). The mock Knife also plays better now, for both: when it's Concealed with the Flame for a *Backstab*, it stabs before it Presses, because a Press ends Concealed. That's worth about a point. Hiding costs an action again, so it takes the place of a Press, and that trade comes out even: a Knife who never Hides wins 75% too. The mock fights don't play *Shade-Step*, which can now land with a foe. `TUNE=smokeless=bomb,backstab=armor` goes back, and `TUNE=knife_hides=6` never Hides.

`TUNE=one_cut=fight,knife=drop,challenge_curse=True,edge_picks=False,duel=old` goes back to the old text. `TUNE=one_cut=round` gives *One Cut* +Tier each round, as it did until its fixed +1.

**The Hunter, rebuilt** (December 2026). It's now a trapper with a beast. *Quarry* lowers one foe's Guard by 2 against your Strikes, in place of a Shadow School. *Who Hunts Who?* curses that foe's Strikes against you, and *Nowhere Left* pins it. *Trap*, *Prepared Ground* and *Drive the Prey* are new or rewritten, and *Go for the Throat*, *Harry* and *Bring It Down* belong to the beast. *Second School*, *Killing Ground*, *Track*, *Pack*, *Unseen Blade* and *Hunter's Patience* are gone. The Hunter wins 77% of the Hard and Deadly fights, where the text before won 85% (600 each). Eight other choices of abilities and masteries won 74% to 77%, and so did traps that only catch half the foes they should. *Prepared Ground*'s mastery with *Drive the Prey* won 76%. A Tier V Hunter who also buys the masteries of *Trap*, *Drive the Prey* and *Go for the Throat* wins 83% of the Tier V fights, against 80% with one mastery. The mock fights use one line of bands, so a trap is harder to walk around there than on a map. `TUNE=beast=True,traps=False` goes back to *Unseen Blade* and *Hunter's Patience*, and `quarry=`, `hunter_sig=empty`, `beast=False` and `who_hunts=False` go back further.

**The Hunter's beast on the map** (December 2026). The *Quarry* is gone, and so is its 2 lower Guard. The beast has a place of its own, moves up to two bands a turn (now one, see [Edge abilities](#edge-abilities)), and *Beast Strike* hits a foe at Close to it. *Who Hunts Who?*, *Nowhere Left*, *Bring It Down*, *Drive the Prey* and *Harry* work on foes at Close to the beast. *Go for the Throat* is a passive for *Beast Strikes*, *Pack Tactics* takes the place of *Deep Mark*, and *Snarl* takes the place of *Next Trail*. A Hunter who takes *Snarl* at Tier II wins 72% to 76% of the Hard and Deadly fights (two builds, 600 each). The text before won 77%. Hunters who take *Snarl* later or never won 68% to 73% (six builds), because two Presses in one action pay for a lot of Strikes. The four masteries tried are within a point or so of each other. `TUNE=beast=True` goes back to the *Quarry*, and `hunter_order` and `hunter_talents` change the build.

**Two kinds of trap** (December 2026). Both are hidden. *Trap* makes the first foe to enter Immobile and deals no damage, and its Talent A sets two at once. *Deadly Trap* deals twice your Tier, less Armor, and takes the place of *Prepared Ground*. *Drive the Prey*'s mastery keeps the trap set, where it doubled the damage. The usual Hunter wins 73% of the Hard and Deadly fights (600 each), where the text before won 76%. Three other builds won 67% to 71%. Without *Prepared Ground*'s free traps, each one costs an action, so setting them at the start of each turn won no more than only setting them with a spare action.

*Deadly Trap*'s mastery hits everyone within Short, so it was tried against crowds. It adds 6 points against two legions and their leaders at Tier V, and 3 against Juggernaut Star's riders. For a Hunter who uses *Drive the Prey* to set it off, it adds 8 to 10 points there, up to a 78% win rate. That build still wins only 67% over all the fights, so the mastery keeps its reach. `TUNE=deadly=False` and `trap_dmg=edge` go back, and `trap_when` and `trap_pick` change how the Hunter uses traps.

**The beast's own Press and Strike** (December 2026). *Beast Press* and *Beast Strike* are part of the core trait. Each costs an action and works once a turn, apart from the Hunter's own Press and Strike. *Beast Press* gives full Flame. *Beast Strike* deals full damage, with a wager of at most your Tier + 2. *Snarl* is a passive for *Beast Presses*, where it used to be a double Press, and *Bring It Down* knocks a foe Prone, where it used to stop it Sprinting or Withdrawing.

With *Snarl*'s Talent B and its mastery, the Hunter wins 72% of the Hard and Deadly fights (600 each), and five other builds with that mastery won 70% to 73%. *Deadly Trap*'s mastery in its place won 71%. Without Talent B or *Snarl*'s mastery, eight builds won 63% to 70%. The Hunter does best with a *Beast Press* and their own Strike each turn. A *Beast Strike* takes the action either of those needs, so using it whenever the Hunter was out of reach won no more. *Bring It Down* only paid off with Talent A, to open a foe up for allies who couldn't meet its Guard. `TUNE=beast_press=free`, `beast_when`, `beast_first` and `bring_down` change how the beast is used.

<a id="edge-abilities"></a>**Edge abilities worth about the same** (December 2026). Ethan wants the abilities of a Discipline to be worth roughly the same, so no single pick decides how well it does. Each ability was tried as the only one a character takes, with one talent, over the Hard and Deadly fights (800 each). Most add 0.5 to 2.5 points to the party's win rate. *Snarl* and *Read the Line* added over 3, and the two traps added nothing, because setting one cost the action a Press needs. So:

- **Read the Line** gives +2 to hit, where it gave a boon.
- **Snarl**'s second talent stops the foe's interrupts for the rest of the turn, where it lasted until your next turn.
- **Trap** and **Deadly Trap** are free to set, one trap a turn, whichever kind. They cost an action. A Hunter can have three set at once, and a fourth replaces the oldest. The mock Hunter sets fewer than one a fight, so the limit doesn't touch these numbers.

| Ability | Points added before | Now |
| --- | --- | --- |
| Read the Line | 3.2 | 1.9 |
| Snarl | 3.4 | 2.3 |
| Trap | −0.7 | 1.3 |
| Deadly Trap | −0.2 | 1.4 |

Luck can move each of these by about 0.8. The four Disciplines, with every ability their Tier allows (1,500 fights each, give or take 0.4):

| Discipline | Before | Now |
| --- | --- | --- |
| Duellist | 78.9% | 79.1% |
| Cutter, with *Through Many* | 78.6% | 77.9% |
| The Hunter | 77.0% | 77.6% |
| Shadeside Knife | 76.6% | 76.6% |
| *The Hunter without Snarl* | *74.4%* | *75.7%* |

- **The Duellist** was measured at 77.4% before this. The simulated one used *Bind the Blade* before it Pressed, which wasted turns. Now it waits until a Press leaves it short of a Strike. `TUNE=bind_when=any` goes back.
- **Not judged.** The mock fights have no rules for *Parting Cut*, *Sever*, *Shade-Step*, *Distraction*, *Footwork*, *Overbear* and *Hidden Reserve*. *Cut the Arrow*, *Still Mind*, *Smoke Bomb*, *Bind the Blade*, *Feint Master*, *Drive the Prey*, *Bring It Down* and *Go for the Throat* almost never come up. That doesn't make them weak.
- `TUNE=read_hit=0,snarl_hush=round,trap_cost=action` goes back to the old text.

**One Cut gives a fixed +1 damage** (December 2026). It gave +Tier. Ethan asked for the Edge Disciplines closer to 75%, and for *One Cut* to be a fixed bonus. A Cutter with *Through Many*, over the Hard and Deadly fights (1,500 each, give or take 0.4 overall):

| One Cut | Overall | Tier I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- |
| +Tier, before | 78% | 87% | 87% | 68% | 69% | 79% |
| **+1, now** | 76% | 87% | 85% | 65% | 66% | 76% |
| +2, tried | 77% | 88% | 87% | 67% | 67% | 77% |

*Final Slash* always gets *One Cut*'s bonus, so it adds 1 as well. `TUNE=one_cut=round` goes back.

**Challenge gives only +1 Defense** (December 2026). It also gave +1 to hit against the challenged foe. The Duellist was the strongest of the four at 79%, and Ethan asked for something that takes off a point or two. Each change on its own, over the Hard and Deadly fights (1,500 each, give or take 0.4; the ones marked * are 600 each, give or take 0.7):

| Duellist | Wins |
| --- | --- |
| Before | 79% |
| **Challenge without its +1 to hit, now** | 77% |
| Challenge without its +1 Defense * | 78% |
| *Perfect Counter* stops and answers one attack, not every attack | 77% |
| *Perfect Counter* stops every attack and answers one | 78% |
| *Lunge* without its +1 damage talent, or for 1 Flame * | 78% |
| No *Riposte* * | 79% |
| Challenge without its +1 to hit, and *Perfect Counter* against one attack | 75%, but 61% at Tier IV |

*Parry* isn't judged here, because the mock Duellist doesn't save Flame for it the way a player would. `TUNE=challenge_hit=1` goes back.

**The Hunter's beast moves one band** (December 2026). It moved up to two. Ethan asked why the Hunter was at 78%, and for a point or two less. This is what the Hunter loses without each part (600 fights each, give or take 0.7):

| Part taken away | Points lost |
| --- | --- |
| *Snarl* | 4.0 |
| Both traps | 2.0 |
| *Who Hunts Who?* | 1.4 |
| *Pack Tactics* | 1.3 |
| *Beast Press* | 0.8 |

The changes tried, each on its own (1,500 each, give or take 0.4):

| The Hunter | Wins |
| --- | --- |
| Before | 77.6% |
| **The beast moves one band, now** | 75.8% |
| *Beast Press* costs 1 Flame | 75.9% |
| *Snarl* costs 1 Flame each time it works | 75.1% |
| Setting a trap costs 1 Flame | 77.3% |

At 1 Flame, *Snarl* added nothing over not taking it. A Hunter without *Snarl* wins 75% with either speed. `TUNE=beast_move=2` goes back.

## The Discipline win-rate test

The current test for how often each Discipline wins, and the one the 75% target (give or take 2) is measured with. It replaces the two fixed parties used in [Discipline balance](#discipline-balance) below, where a Discipline's number depended a lot on its teammates. Run it with `python3 tools/combat-sim/winrates.py Edge` (about a minute and a half for a Path).

- **Every party.** A party has one Discipline of each Path, so there are 256. Each Discipline plays beside all 64 mixes of the other three Paths, with both table parties' characters (tree, attributes and gear) in every seat.
- **The same fights.** The ten Hard and Deadly sample fights, two at each Tier. The four Disciplines of a Path get the same teammates, foes and dice in the same order.
- **Several builds.** Eight to fourteen for each Discipline. Every ability the fights can play is held equally often, and its talents take turns. An ability that comes up in fewer than one in ten of the fights it's held in is only taken once the others run out. Abilities that can't be played are left out.
- **Frozen teammates.** They come from a saved copy (`tools/combat-sim/teammates.json`), refreshed only when a whole Path is finished. Changing one Path's settings doesn't move another Path's numbers. Changes to the foes or to the shared fight code still move everyone, and the test says so when that happens.
- **Error.** At 25,600 fights each, another run lands within 0.5 points. Ten separate runs of 3,200 fights came out closer together than the stated error (0.9 points against 1.5), so it's on the safe side.

The dice are the small part of the error. The rest comes from the choice of ten sample fights: with ten others of the same kind, a Discipline's gap to the rest of its Path could move by 2 to 8 points. The Duellist wins 50% of *The vault of Ynamon* and 82% of *The Republic's last guard*, for example.

### Edge, December 2026

| Discipline | Wins | Hard | Deadly | Tiers I to V | Worst and best build |
| --- | --- | --- | --- | --- | --- |
| Cutter | 76.5% | 80% | 71% | 85 / 75 / 74 / 76 / 72 | 75–78% |
| Shadeside Knife | 76.1% | 80% | 70% | 83 / 72 / 73 / 77 / 76 | 75–77% |
| The Hunter | 74.1% | 79% | 67% | 84 / 73 / 72 / 71 / 72 | 72–77% |
| Duellist | 73.8% | 80% | 64% | 79 / 75 / 74 / 64 / 77 | 72–76% |

All four are on target, 2.7 points apart.

The fights also changed one habit first: a Duellist whose tree has *Through the Guard* or *Black Lotus* now uses *Lunge* whenever those aren't ready. Before, they almost never did, which cost about half a point.

### Where every Path stands

Measured after [every Discipline was made selfish](#every-discipline-made-selfish) and before [*Battle Trance* changed](#battle-trance-counts-as-bloodied), with the new teammates in every party, at 12,800 fights each.

| Path | Wins | Best to worst |
| --- | --- | --- |
| Edge | Cutter 78.1%, Shadeside Knife 76.1%, The Hunter 75.8%, Duellist 74.5% | 3.5 points |
| Iron | The Boss 75.4%, Wall of Throne 75.2%, Juggernaut 73.6%, Belligerent Knight 71.9% | 3.5 points |
| Breath | Iron Monk 79.0%, Atru Mystic 77.8%, Halo-Bearer 77.2%, The Master 76.6% | 2.3 points |
| Art | Red Hand 77.9%, The Refined 77.2%, Word-Smith 75.5%, White Hand 74.0% | 4.0 points |

All 16 are between 71.9% and 79.0%. The Belligerent Knight is 1 point under the target range. None of its own rules changed, but its teammates now keep more of their help for themselves. The Cutter, the Iron Monk, the Atru Mystic, the Red Hand and two others are up to 2 points over the range. That is left for when the Paths are compared.

Every party has one Discipline of each Path, so finishing one Path moves the others. Iron's rework raised Edge, Breath and Art by 2 to 3 points, because the weakest two Iron Disciplines got stronger. Breath's lowered Edge, Iron and Art by 1 to 3, because its strongest got weaker. Art's raised the others by 1 to 2. The tables of each Path show the numbers from when it was finished. Iron started at Juggernaut 86.7%, The Boss 80.3%, Wall of Throne 66.0% and Belligerent Knight 65.2%.

The Belligerent Knight's earlier 79% came from a few chosen builds in the two fixed parties. On this test it won 65%.

### Without martial trees or spells

Every character in the test has a martial tree or spells, and each Path only has two sets of them. So a Discipline's number is partly its trees'. This run takes them all off, teammates included, and leaves the Discipline, attributes, gear and Origin. Art keeps what its Path and Disciplines give free: a colour's Form, and *PERISH* and *FALL* for the Word-Smith.

Everyone wins less that way (56% on average), so all the foes were cut to 83% of their HP and mob bodies in parties, and 87% alone. **Compare these numbers with each other, not with the 75% target.** 12,800 fights each in parties (give or take 0.7) and 6,000 alone (give or take 1.2), Hard and Deadly. Alone uses the Lone Hero rules. Measured before *Shield Wall* and *Recite the Law* changed, against foes that only use their numbers.

| Discipline | Party, with trees | Party, without | Alone, with trees | Alone, without |
| --- | --- | --- | --- | --- |
| Juggernaut | 73.6% | 78.9% | 76.5% | 75.4% |
| The Boss | 74.3% | 72.6% | 83.7% | 83.1% |
| Belligerent Knight | 73.8% | 72.0% | 86.4% | 85.5% |
| Wall of Throne | 74.4% | 71.1% | 82.2% | 80.9% |
| Cutter | 78.0% | 81.0% | 77.4% | 75.9% |
| Shadeside Knife | 76.6% | 77.4% | 79.6% | 77.6% |
| The Hunter | 75.9% | 76.4% | 79.5% | 76.6% |
| Duellist | 74.6% | 70.8% | 71.9% | 65.7% |
| The Master | 77.0% | 78.1% | 77.4% | 82.8% |
| Iron Monk | 79.1% | 78.0% | 79.1% | 82.9% |
| Atru Mystic | 77.6% | 76.8% | 72.3% | 82.1% |
| Halo-Bearer | 77.1% | 74.1% | 78.8% | 82.2% |
| Word-Smith | 75.8% | 79.2% | 83.6% | 86.6% |
| Red Hand | 77.4% | 78.7% | 70.2% | 75.8% |
| White Hand | 74.2% | 77.9% | 63.6% | 69.6% |
| The Refined | 76.7% | 66.1% | 78.9% | 70.1% |
| *Average* | *76.0%* | *75.6%* | *77.6%* | *78.3%* |

- **The trees hide real gaps.** In parties the sixteen are 5.5 points apart with trees and 14.9 without.
- **The Juggernaut** goes from the lowest of the Iron four to 6 points above the next. Alone it is still the lowest of them.
- **The Duellist** is the weakest Edge Discipline by 5.6 points in parties and 10.9 alone. It has been raised since: see [A stronger Duellist](#a-stronger-duellist).
- **The Refined** loses the most, 10.6 points in parties and 8.8 alone, since its test character does most of its damage with spells.
- **The Atru Mystic** gains the most alone, 9.8 points.

The order held when the foes used the moves in their stat blocks, and when their damage was eased along with their HP. The Iron Monk and the White Hand moved the most, by 2 to 5 points. The choice of ten fights still matters: the Juggernaut's lead could move by 9 points with ten others.

Run it with `python3 tools/combat-sim/winrates.py --no-trees`, and `--ease 0.83` to set how much HP the foes keep. It is for comparing the Disciplines of a Path. The test with trees stays the check for the 75% target, because every real character has a tree or spells.

### The Wall of Throne with simpler Tenets

*Tenets* is now one rule: a foe that attacks an ally at Close to you becomes Guilty, and you Strike Guilty foes at 2 less Guard. There are no tenets to write. The rung 2 upgrade (a curse on Guilty foes' attacks against your allies) and the rung 3 upgrade of *Burning Emblem* (reach Short, 1 vigor a turn) are gone.

The fights also play the whole list now. They used to skip *Recite the Law*, *Vigilance* and *Hold the Gate*, gave *Judgment* its first talent for free, and ignored most of the other talents. That alone changed nothing: the old text still wins 66%.

| | Wins | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before | 66.0% | 71% | 58% | 80 / 71 / 59 / 59 / 61 |
| Simpler *Tenets* | 61.3% | 68% | 52% | 79 / 63 / 53 / 54 / 57 |

- **The lost upgrades were worth about 5 points.** The strength is meant to come back through the abilities.
- **2 less Guard is worth nothing in these fights.** Without it the Wall wins as often, because one Press is nearly always enough to Strike.
- **The abilities add little.** Taken alone, each one is worth between nothing and 2 points. *Arrest* loses 2, because its Flame is better spent on a Strike. *Shield Wall* and *Recite the Law* cost an action, and the Wall almost never has one to spare after its Press and Strike.

`TUNE=tenets=law,emblem3=True,wall_aura=False` runs the old text, and `TUNE=wall_aura=False` the simpler *Tenets* alone.

### The Wall of Throne's Armor and abilities

*Shield of the Law* is a second trait: you and allies at Close to you gain Armor equal to half your Tier, rounded up. *Burning Emblem* now adds 1 to that, in place of 1 Armor for allies only. It was the biggest gain found, because it works from the first turn and nobody has to spend anything.

| | Wins | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- |
| Simpler *Tenets* | 61.3% | 68% | 52% | 79 / 63 / 53 / 54 / 57 |
| With *Shield of the Law* | 69.2% | 76% | 59% | 87 / 71 / 62 / 61 / 66 |
| *Plant the Staff* at half damage | 71.5% | 78% | 61% | 88 / 73 / 64 / 63 / 70 |
| *Hold the Gate* with a curse | 73.4% | 80% | 64% | 89 / 75 / 66 / 65 / 72 |
| *Shield Wall* with a Press | 74.5% | 80% | 66% | 88 / 76 / 68 / 67 / 74 |
| *Recite the Law* free, once a fight | 74.5% | 81% | 66% | 89 / 76 / 68 / 67 / 73 |
| *Judgment* with +Tier damage | 75.0% | 81% | 66% | 89 / 76 / 68 / 68 / 74 |
| *Oath of Service* with +1 Defense | 75.5% | 82% | 66% | 89 / 76 / 68 / 69 / 74 |
| *Arrest* as a passive | 76.6% | 82% | 69% | 89 / 77 / 71 / 70 / 76 |
| *Vigilance* with an extra interrupt | 76.6% | 82% | 69% | 89 / 77 / 71 / 70 / 76 |

*Plant the Staff* now halves the damage in its main text. Its Talent A, which used to do that, deals your Tier in damage to the foe, whether its Strike hits or misses. Since each Strike costs it less HP, the Wall in the fights takes a Strike for any ally while it has more than a quarter of its HP, where it used to wait until the ally was hurt.

*Hold the Gate* gives foes at Close to you a curse on attacks against anyone else. Its main text used to make foes spend an action to move past you, which hardly ever came up in the fights. That is Talent B now, in place of a talent that hurt a foe for trying, and with the mastery they can't pass at all.

*Shield Wall* comes with a Press now, for the same 1 Flame. It used to take an action of its own, so the Wall hardly ever used it.

*Recite the Law* used to take an action as well. It's free now, once a fight. It adds no wins that the test can measure, but it gets used, and the Wall has a Guilty foe for *Judgment* more often. Once a turn would add about 1 point, and every foe would have to choose every turn.

*Judgment* deals +Tier damage in its main text now, as well as ignoring Armor. The damage was Talent A, which is +1 boon on the Strike instead. Before that, a Wall that never used *Judgment* won as often as one that did.

*Oath of Service* gives the ally you name +1 Defense in its main text now, and Talent B makes it +2. Taking Strikes for them at any range adds nothing by itself in the fights, where most allies are at Close anyway.

*Arrest* was a gambit for 3 Flame, and a Wall that never used it won more, because the gambit takes the place of a Strike. It's a passive now: a Guilty foe your Strike hits is also Immobile and Sealed. The talents that lowered its cost and raised its reach are gone. Instead, the foe is also Pacified (A) or gains Hatred of you (B).

*Vigilance* gives an extra interrupt every round in its main text now, where that used to be its mastery. Talent A sees Concealed foes at Short or closer, and the mastery gives allies at Close the extra interrupt too. It adds no wins that the test can measure, because the Wall seldom spends a second interrupt in a round.

That is all eight abilities, and the Wall is near the top of the target.

### The Juggernaut's rework

The Juggernaut won 87%, and one combination did most of it. *Wrecking Ball* Strikes every foe at Close, and each hit set off *Earthshaker* on all the others, so a crowd took damage many times over. *Wrecking Ball* was worth 20 points, *Earthshaker* 12, and the other abilities 1 or nothing.

| | Wins | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before | 86.7% | 91% | 80% | 90 / 83 / 96 / 87 / 77 |
| *Earthshaker* once a turn | 81.4% | 88% | 71% | 89 / 82 / 83 / 79 / 75 |
| The whole rework | 75.6% | 83% | 65% | 83 / 69 / 72 / 73 / 82 |

- ***Unstoppable*** is only the longer Rush and its push. The Flame it gave once a round is gone, and so are the higher-rung upgrades here and in *Earthshaker*, which added no wins.
- ***Wrecking Ball*** costs 2 Flame on top of its wager. It has gone up to 3 since: see [A Juggernaut that holds up alone](#a-juggernaut-that-holds-up-alone).
- ***Trample*** used to take an action and 1 Flame. It's a passive now, and hurts the other foes your Rush reaches. It's worth about 5 points.
- ***Collide*** used to take an action too. It's a Press now, and you go along with the foe, so you can still Strike it.
- ***Grab and Throw*** was a gambit for 3 Flame that took the place of a Strike. It's a passive now, once a turn, when your Strike hits.

*Collide* and *Grab and Throw* still add no wins that the test can measure. They depend on what stands behind the foe.

### The Boss's rework

The Boss won 80%, and the crew did nearly all of it. With no abilities at all the Boss won 76%. *Get Him!* and *Rally* each took an action that was better spent on a Strike, so they hardly came up.

| | Wins | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before | 80.3% | | | 91 / 86 / 73 / 76 / 78 |
| The whole rework | 76.6% | 83% | 67% | 93 / 82 / 69 / 67 / 72 |

- ***The Crew*** is five lackeys from the start. It was four, then six with +1 Defense from rung 2. *Loyalty* no longer lowers Guard at rung 3, which added no wins.
- ***Get Him!*** is your Press now, for 1 Flame, and every lackey in reach Presses with you.
- ***Make an Example*** is free, once a turn.
- ***Rally*** is free, once a fight, but at least one lackey has to be standing. If it could bring the crew back from nothing, it would be worth 6 points by itself.
- ***Meat Shield*** costs 1 Flame.

The abilities still add little each. The crew is often scattered by one good hit, and four of the five need lackeys. The size of the crew sets the Boss's strength: four lackeys win 73.5%.

### The Belligerent Knight, tougher

The Knight won 65%. Iron is the Path that takes the hits, so the strength it needed went into staying up. Its damage is the same.

| | Wins | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before | 65.2% | 71% | 56% | 76 / 67 / 56 / 60 / 67 |
| The whole rework | 74.8% | 80% | 66% | 80 / 73 / 68 / 72 / 80 |

- ***Fed by Wounds*** gives +Tier Armor while you're bloodied, as well as the damage. It's worth 4 points.
- ***Battle Trance*** no longer makes you take 1 more damage from every hit (1 point).
- ***Grit Teeth*** costs 1 Flame, or nothing with Talent A. It was 2, or 1 (1 point).
- ***Shrug It Off*** gives vigor equal to your Tier in its main text, and Talent A doubles it (1 to 2 points).
- ***Roar*** and ***Belligerent Oath*** no longer take an action. They still cost 2 Flame (2 points together).

### Battle Trance counts as bloodied

*Battle Trance* gave +2 damage on Strikes, which any Discipline could have. Now the Knight counts as bloodied while their Halo is active, so *Fed by Wounds*, *Blood for Blood* and the mastery of *Knight's Fury* all work.

| | In a party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| +2 damage (before) | 71.7% | 71 / 72 / 63 / 69 / 83 | 85.3% | 90 / 83 / 82 / 78 / 93 |
| Counts as bloodied (now) | 73.8% | 71 / 73 / 65 / 72 / 88 | 87.1% | 89 / 84 / 84 / 82 / 96 |

- **How often.** The Knight is bloodied on 74% of their turns, up from 61%.
- ***Shrug It Off*** and anything else that happens when you *become* bloodied still waits for half HP. If the trance set it off, a Knight who starts a fight with their Halo active would never get it (73.1% in a party).
- **Your own abilities only.** That includes martial trees, such as *Exhausted Killer* (not tested here). Anything someone else has that works against a bloodied target, such as *Scent of Blood*, needs the Knight to be at half HP. The wins barely move: 80.1% to 80.4% in a party and 84.3% to 84.4% alone, against foes that use their moves.

`TUNE=trance=damage` goes back.

### Iron, December 2026

| Discipline | Wins | Hard | Deadly | Tiers I to V | Worst and best build |
| --- | --- | --- | --- | --- | --- |
| The Boss | 76.6% | 83% | 67% | 93 / 82 / 69 / 67 / 72 | 74–80% |
| Wall of Throne | 76.6% | 82% | 69% | 89 / 77 / 71 / 70 / 76 | 75–79% |
| Juggernaut | 75.6% | 83% | 65% | 83 / 69 / 72 / 73 / 82 | 72–78% |
| Belligerent Knight | 74.8% | 80% | 66% | 80 / 73 / 68 / 72 / 80 | 70–81% |

All four are on target, 1.8 points apart. They were 21.5 points apart before.

### Breath's rework

Breath's four were 8 points apart. Most of the Halo-Bearer's lead came from its Signature, and the Atru Mystic and The Master each had a core trait that took choices or an action every turn.

| | Before | After | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- | --- |
| Iron Monk | 78.3% | 77.3% | 85% | 66% | 89 / 76 / 70 / 71 / 80 |
| Atru Mystic | 73.4% | 76.6% | 82% | 68% | 87 / 76 / 71 / 70 / 78 |
| The Master | 77.6% | 76.4% | 82% | 68% | 84 / 71 / 70 / 80 / 78 |
| Halo-Bearer | 81.2% | 75.9% | 81% | 69% | 82 / 72 / 72 / 75 / 78 |

All four are on target, or within half a point of its edge, and 1.3 points apart. Builds run from 72% to 83%. No Breath Discipline has a rung 2 or 3 upgrade to its core trait or Halo active now.

- **Halo-Bearer.** *Sun Among Us* filled every ally's Flame to 10 and gave them 3 Halo, which was worth 8 points. It gives 4 Flame now. *Shared Flame* and *Corona* give vigor each time you spend Flame, in place of Halo and Flame. *Vigor Wash* is free, for 2 Flame.
- **Atru Mystic.** *Paradox Prayer* works by itself on the first Strike near you each round, with nothing to pick. *Blessing* and *Sanctuary* are free for Flame, and *Litany* is a Press. Before, each took an action and was hardly used. *Contradiction* costs 2 Flame.
- **Iron Monk.** *Anything Is a Weapon* is worth 9 points, so it stays at once a fight. *Raining Wine* is free, for 2 Flame, once a fight.
- **The Master.** *Student* needs no action. The student gets a boon on Strikes against any foe The Master has attacked since the start of their last turn. It adds 1 to 2 points.

`TUNE` settings that go back: `breath_rungs`, `shared_flame`, `corona`, `sun`, `wash`, `prayer`, `litany`, `blessing`, `contra_cost`, `sanctuary`, `wine` and `student`.

### Art's rework

Art's four were 25 points apart, further than any other Path's.

| | Before | After | Hard | Deadly | Tiers I to V |
| --- | --- | --- | --- | --- | --- |
| Red Hand | 88.3% | 76.7% | 81% | 70% | 80 / 81 / 79 / 67 / 76 |
| The Refined | 63.2% | 76.6% | 84% | 66% | 83 / 78 / 63 / 71 / 88 |
| White Hand | 73.2% | 75.7% | 80% | 70% | 76 / 74 / 69 / 78 / 81 |
| Word-Smith | 75.8% | 74.9% | 81% | 66% | 81 / 78 / 66 / 66 / 83 |

All four are on target, 1.8 points apart. Builds run from 73% to 80%. No Art Discipline has a rung 2 or 3 upgrade to its core trait or Halo active now, which finishes that change for all 16.

- **A habit changed first.** The sorcerers in the fights often spent 3 Flame on a gambit before they had Pressed, and then couldn't Strike. They Press first now. That alone was worth 7 points to The Refined, 6 to the Word-Smith and 1 to 2 to the White Hand.
- **Gambits came with a cost nobody paid.** A gambit takes the place of a Strike. *Turn to Salt*, *Melt Armour*, *Slow Time*, *Bend the Mind* and *Whisper Doubt* come with a Press now, and so does *BREAK*, which took an action.
- **Red Hand.** *Paper Soldiers* was worth 27 points: free, as often as you liked, and foes wasted their attacks on them. It's once a fight for 3 Flame. *Stone Fist* deals half your Tier more damage, so it beats the spell *Rising Spike*.
- **Word-Smith.** *BURN* costs 2 Flame on top of its wager. It deals full damage to everyone it catches, and was worth about 8 points.
- **The Refined.** Without the upgrade that made *Platinum Silk* reach Medium, they stand near their allies, and *Lovely Lie* covers more of them. That was worth 6 points. *Double* and *Contract* are free.
- **White Hand.** *Shade Left Behind* puts a curse on the first attack against you each round. It was an interrupt.

`TUNE` settings that go back: `art_rungs`, `art_binds`, `art_press`, `paper_cost`, `fist_half`, `burn_cost`, `lies_free` and `shade`.

### Every Discipline made selfish

No Discipline is a support class any more. Each part of one has to help its owner more than any one ally, and still work with no ally there. Of the 16, eight had parts that failed that, 33 in all. Support comes from the martial trees and the Words of the Art instead.

| | Before | After, in parties | Alone, before | Alone, after |
| --- | --- | --- | --- | --- |
| Wall of Throne | 76.1% | 76.9% | 81% | 89% |
| The Hunter | 75.5% | 76.4% | 82% | 82% |
| Halo-Bearer | 77.7% | 77.2% | 69% | 82% |
| Atru Mystic | 78.2% | 77.2% | 73% | 73% |
| The Master | 77.5% | 76.7% | 79% | 81% |
| White Hand | 75.2% | 74.0% | 63% | 66% |

The party numbers use the old teammates, so they show each Discipline's own change. The numbers alone are for a Lone Hero, the app's rule for one character, in Hard and Deadly fights. The Shadeside Knife's and The Refined's changes (*Distraction* and *Mirage*) aren't played in these fights.

- **Wall of Throne.** Everything it did for allies works on the Wall too. That was worth more than the target allows, so *Plant the Staff* costs 2 Flame, and allies only get Armor at Halo 3. *Hold the Gate* is a Strike that ignores Guard, once a round, in place of a curse.
- **Halo-Bearer.** *Kindle* is gone, and *Shared Flame* is *Inner Sun*: spending Flame gives the Halo-Bearer vigor. That is worth about 2 points in a party. *Shelter in Light* takes your Tier off a hit. At half the damage it was 4 points stronger. *Vigor Wash* costs 3 Flame.
- **Atru Mystic.** *Paradox Prayer* works on the Mystic's own Strikes and on Strikes against them. *Martyrdom* at 2 Flame gives up 4 points, and *Blessing* at 2 Flame gives up 2.
- **The Master.** The boon against foes they've attacked is the Master's, and a student gets +1 to hit. *Swat Flies* costs 2 Flame. It has gone up to 3 since: see [Breath measured again](#breath-measured-again).
- **White Hand.** *Haste* is an extra action of their own, once a fight. It can be a second Press or Strike. They're still the weakest alone.

`TUNE` settings that go back: `wall`, `halo`, `atru`, `master`, `white` and `harry`, each set to `ally`.

### The Lone Hero's bonus

A Lone Hero, the app's rule for one character, used to have half again their max HP and +2 starting Flame. The Belligerent Knight, Wall of Throne and The Boss won 88 to 90% of their Hard and Deadly fights that way. A share of max HP gives the most to Iron, which has the most HP already. Ethan picked a flat bonus: +6 max HP and +4 starting Flame. Fights in a party don't change.

| Discipline | Before | +6 HP, +4 Flame (now) | +4 HP, +4 Flame | No bonus |
| --- | --- | --- | --- | --- |
| Belligerent Knight | 90% | 85% | 83% | 76% |
| Wall of Throne | 89% | 83% | 81% | 75% |
| The Boss | 88% | 84% | 83% | 79% |
| Iron Monk | 83% | 80% | 78% | 73% |
| Shadeside Knife | 83% | 80% | 77% | 69% |
| Word-Smith | 83% | 84% | 83% | 68% |
| Juggernaut | 82% | 77% | 75% | 68% |
| The Hunter | 82% | 80% | 78% | 72% |
| Halo-Bearer | 82% | 79% | 77% | 70% |
| The Master | 82% | 78% | 76% | 71% |
| Cutter | 80% | 78% | 76% | 67% |
| The Refined | 79% | 79% | 77% | 68% |
| Duellist | 74% | 72% | 70% | 60% |
| Atru Mystic | 73% | 72% | 71% | 65% |
| Red Hand | 71% | 70% | 69% | 58% |
| White Hand | 66% | 63% | 62% | 52% |
| **Average** | 80% | 78% | 76% | 68% |

These are Hard and Deadly fights at all five Tiers, 10,000 for each number, against foes that spend one hero's budget. In every column an elite takes one turn a round and mobs have a fifth fewer bodies. The fights are different from the party test's, so compare the Disciplines with each other, not with their party numbers.

Most of the gap that's left is in the Disciplines, not the bonus. Trimming the three at the top was tried: each trim cost them about as much in a party, where they win 72 to 75% already. The White Hand is still too weak alone.

### The Wall of Throne on its own

The Wall of Throne's toughness used to come from an Armor aura. Now it comes from the law. A Guilty foe deals less damage to the Wall, equal to half the Wall's Tier, from the attack that made it Guilty until the end of the fight. *Shield of the Law* is 1 Armor, only while the Halo burns.

| | Before | After |
| --- | --- | --- |
| In a party | 74.7% | 74.4% |
| Alone, with the Lone Hero bonus | 82.8% | 82.2% |

The party numbers are 25,600 fights each, give or take 0.5, and the numbers alone are give or take 0.6. After the change the Wall wins 79% of Hard fights and 67% of Deadly ones, and 80 / 74 / 65 / 71 / 82% at Tiers I to V.

What each part is worth, measured by taking it away:

| Part | In a party | Alone |
| --- | --- | --- |
| *Tenets*, the damage taken off | 7 | 4.5 |
| *Shield of the Law* | 2 | 2.5 |
| *Plant the Staff* | 7 | 4 |
| *Judgment* | 1 | 3.5 |
| *Oath of Service* | 1.5 | 0.5 |
| *Vigilance* | 1 | 0.5 |
| *Hold the Gate* | 1 | 0 |
| *Shield Wall*, *Arrest*, *Recite the Law* | about 0 | about 0 |

- **Defense does little here.** The Wall starts from 5 Defense, so most attacks hit with or without *Shield Wall*.
- **Two abilities can't be judged.** Every foe in these fights is a melee foe that never leaves Close, so *Arrest* and *Hold the Gate* have little to do. They're [measured again](#foes-that-use-their-moves) against foes that do.
- **Tried and left out:** *Hold the Gate* as a Strike every round (4 points more alone), *Oath of Service* giving Armor (2 points more), and *Plant the Staff* for 3 Flame (4 points less in a party).

`TUNE=lone_wall=False` goes back to the Wall as it was.

### Shield Wall and Recite the Law

These two were worth about nothing, so they do something else now. *Shield Wall* costs 2 Flame, and the next Strike that hits the Wall deals half damage. *Recite the Law* makes every foe within Short Guilty, and the Wall's Strikes deal half its Tier more damage to Guilty foes for the rest of the fight.

| | In a party | Alone |
| --- | --- | --- |
| Before | 74.4% | 82.3% |
| With *Shield Wall* | 75.6% | 83.5% |
| With *Recite the Law* | 75.7% | 84.1% |
| With both | 76.0% | 85.0% |

The first and last party numbers are 25,600 fights each, give or take 0.5. The two in the middle come from a trial with 12,800, where the Wall started from 74.8%. The numbers alone are 10,000 fights each, give or take 0.3 against the first row.

The other versions that were tried, in points gained:

| Version | In a party | Alone |
| --- | --- | --- |
| *Shield Wall*: half damage from the next Strike, for 1 Flame | 1.5 | 5 |
| *Shield Wall*: *Tenets* takes off the full Tier for a round | 0.5 | 1 |
| *Shield Wall*: vigor equal to the Tier | 1.5 | 4.5 |
| *Recite the Law*: each foe takes the Tier in damage or is Pacified | 2.5 | 1 |
| *Recite the Law*: every foe takes the Tier in damage | 5.5 | 2 |
| *Recite the Law*: *Tenets* takes off the full Tier all fight | 3.5 | 2.5 |

**The foes here had no moves.** When these fights were run, the test read each foe's numbers but not its moves, reach, Signatures or statuses. [The next section](#foes-that-use-their-moves) shows what that changes.

`TUNE=wall_press=defense,recite=choice` goes back.

### Foes that use their moves

From 22 to 28 December 2026, the test's foes fought with their numbers alone. The *Attacks* line added to every stat block made the script stop reading before it reached the moves. Play mode wasn't affected. Foes now use their moves, read from the stat blocks the same way play mode reads them (`foe_moves.py`):

- **Moves** (`foe_text`): reach, statuses, gambits, actions that help their friends, phases and Signatures.
- **Movement** (`foe_range`): archers and guns stay as far off as they can still shoot from, skirmishers step back after attacking, and some get away when they're bloodied. A hero with a foe at Close pays for a Withdraw to chase another, so heroes finish who's in reach first.

`RULES=foe_text=False,foe_range=False` goes back to numbers alone, to compare with results from that week. With both off, 8,000 fights came out exactly as they did before the change.

**In a party.** The win-rate test, before (5,120 fights for each Discipline) and after (2,560, give or take 1.8):

| | Average of all 16 | Lowest and highest | Hard | Deadly |
| --- | --- | --- | --- | --- |
| Numbers alone | 76% | 74–80% | 82% | 68% |
| With their moves | 62% | 59–66% | 69% | 52% |

The Disciplines still land close together, so the leveling mostly holds. It's the fights that are harder than their names say.

**Fight by fight.** The sample fights as they were before they were [trimmed](#smaller-budgets). Random mixes of the 256 parties, 500 fights for each number (give or take 4). The last column is play mode, which has its own code for all of this: its ready-made heroes against the same foes, 60 or 100 fights each (give or take 6 to 13). They stop at Tier III.

| Sample encounter | Tier | Level | Numbers alone | With their moves | Play mode |
| --- | --- | --- | --- | --- | --- |
| Night in the Hollows | I | Hard | 80% | 64% | 98% |
| Praman Nand's daughters | I | Hard | 77% | 77% | 90% |
| Oscar's betrayal | II | Hard | 81% | 72% | 76% |
| Raid on the Golden Pearl | II | Deadly | 74% | 86% | 99% |
| The Pursuers catch up | III | Hard | 84% | 70% | 48% |
| Fire over Hell 71 | III | Deadly | 61% | 54% | 53% |
| The satrap's court | IV | Hard | 92% | 83% | |
| The vault of Ynamon | IV | Deadly | 59% | 35% | |
| The Republic's last guard | V | Hard | 79% | 61% | |
| Tea with Juggernaut Star | V | Deadly | 87% | 43% | |

- **No single move is to blame.** Taking away one kind at a time (Signatures, phases, statuses, extra boons and damage, movement) gives back 8 points at most of the 16 the Deadly fights lost. Taking them all away gives back everything.
- **The Golden Pearl got easier**, because KILL BOSS now quits when he's bloodied, as his Signature says.

**What a budget buys.** [Bigger budgets](#bigger-budgets) set the points while foes had no moves. The levels in this table are those old budgets. Here are random line-ups from the compendium against random mixes of the 256 parties, four heroes at every Tier: 1,600 fights for each Tier and number with moves (800 without), averaged over the Tiers.

| Points | No Legend: numbers alone | No Legend: with moves | HP left | A Legend and help: numbers alone | A Legend and help: with moves | HP left |
| --- | --- | --- | --- | --- | --- | --- |
| 4 (Easy) | 100% | 99% | 71% | | | |
| 5 | | 94% | 60% | | | |
| 6 (Standard) | 86% | 80% | 50% | 100% | 95% | 49% |
| 7 (Hard) | 67% | 59% | 45% | 92% | 78% | 40% |
| 8 (Deadly) | 48% | 40% | 39% | 66% | 50% | 33% |

- **Every level but Easy plays about one step harder than its name.** The [targets](foes.md#building-a-fight) are 95% for Standard, 80% for Hard and 70% for Deadly.
- **Tiers IV and V are hardest.** At 6 points without a Legend, parties win 98, 90, 86, 64 and 63% from Tier I to V.
- **Softer foes would have to be much softer.** Holding today's points means taking away all the bonus damage foes get. Half of it (their Tier instead of twice their Tier) gives 88, 71 and 51% without a Legend at 6, 7 and 8 points.

**Alone.** Hard and Deadly fights with the Lone Hero bonus, 20,000 for each number, with the same foes and dice in both columns (give or take 0.4 to 0.6):

| Discipline | Numbers alone | With their moves |
| --- | --- | --- |
| Belligerent Knight | 87.1% | 83.0% |
| Wall of Throne | 84.9% | 82.2% |
| The Boss | 84.5% | 78.5% |
| Word-Smith | 83.9% | 78.5% |
| The Hunter | 80.2% | 73.2% |
| Shadeside Knife | 80.1% | 74.2% |
| Iron Monk | 79.8% | 70.3% |
| The Refined | 79.3% | 75.2% |
| Halo-Bearer | 79.1% | 71.1% |
| Cutter | 78.0% | 72.9% |
| The Master | 78.0% | 70.3% |
| Juggernaut | 76.7% | 73.0% |
| Atru Mystic | 72.5% | 67.5% |
| Duellist | 72.5% | 66.7% |
| Red Hand | 70.3% | 65.3% |
| White Hand | 63.6% | 58.1% |
| **Average** | 78.2% | 72.5% |

- **The top two are real.** The Belligerent Knight and the Wall of Throne stay first and second.
- **Who suffers from archers.** In the 30% of fights with an archer or a gun, heroes win 10 points less than before. The Iron Monk loses 19, the Halo-Bearer 15, and The Hunter and the Word-Smith 14. The Red Hand, who reaches Long, loses 4, and the Wall 5.

What three abilities are worth alone, held by every build and then taken away (give or take 0.5): *Hold the Gate* 3 points (0 with numbers alone), *Arrest* and *Headlong* still nothing. *Arrest* stops a foe from leaving in 14% of fights, which isn't enough to win more of them.

**Still left out:** standing in front of an ally's Strike, Overbear, hazards and webs foes leave behind, swallowing, high ground for foes that fly, cover on the field, and heroes who back away from melee foes.

### Smaller budgets

Ethan chose smaller budgets over weaker foes. Each level but Easy drops a point for four and five characters, and the sample fights lost a foe or two to match.

Random line-ups from the compendium against random mixes of the 256 parties, averaged over the five Tiers. Each number is 2,000 to 4,000 fights, or 8,000 for four characters without a Legend. A Legend's fights are Tiers III to V.

| Characters | Easy | Standard | Hard | Deadly | A Legend alone | A Legend and a point of help |
| --- | --- | --- | --- | --- | --- | --- |
| 1 (as a Lone Hero) | 1: 98% | 1: 98% | 1½: 85% | 2: 76% | | |
| 2 | 1½: 99% | 2: 96% | 2½: 81% | 3: 69% | 92% | |
| 3 | 3: 98% | 3½: 93% | 4: 86% | 5: 62% | 94% | 69% |
| 4 | 4: 99% | 5: 94% | 6: 80% | 7: 59% | 95% | 78% |
| 5 | 5: 100% | 7: 91% | 8: 79% | 9: 64% | 97% | 85% |
| *Target* | *100%* | *95%* | *80%* | *70%* | | |

- **Deadly is a mix.** Without a Legend it falls short of 70%, and with a Legend it's over. Half and half, four characters win 68%.
- **A Legend costs more than it's worth alone**, most of all for two or three characters. Two points of help is where it turns: four characters win 50%.
- **Tiers still differ.** At 7 points without a Legend, four characters win 87, 66, 62, 43 and 38% from Tier I to V.
- **Weaker foes were the other way.** They would have had to lose all their bonus damage to fit the old points.
- **The sample fights** are a little easier than the targets: the two full parties win 99, 90 and 78%.
- **The Discipline win-rate test uses these sample fights**, so its numbers moved too: the sixteen now average 81%, from the Duellist's 75% to The Refined's and The Master's 84 to 85% (5,120 fights each, give or take 1.1). Compare them with each other rather than with 75%.
- **The Golden Pearl is the easy one.** KILL BOSS costs 4 points but quits at half his HP.
- **Play mode keeps its own budgets.** Its rolled fights with four heroes at Tiers II and III won 75 to 82% at Hard and 60 to 67% at Deadly, close to the targets (60 fights each, give or take 12).

### A stronger Duellist

The Duellist was the weakest Edge Discipline in every kind of fight, and more so without a martial tree. Three things changed (December 2026):

- ***Challenge*** also gives +1 damage on Strikes against the challenged foe.
- ***Riposte*** answers every attack from the challenged foe, hit or miss, once a round. The foe takes the Duellist's damage bonus, minus its Armor. It used to be a Strike the Duellist paid for, and only after a miss. That was worth about 0.1 points, because it needed a miss, Halo 3 and enough Flame all at once.
- ***Perfect Counter***'s answers ignore Guard.

| | Duellist before | Duellist now | Cutter | The Hunter | Shadeside Knife |
| --- | --- | --- | --- | --- | --- |
| In a party | 75.8% | 82.1% | 84.3% | 81.3% | 83.4% |
| In a party, no trees | 74.6% | 81.5% | 85.3% | 82.1% | 83.8% |
| Alone | 66.2% | 73.8% | 72.7% | 72.2% | 73.4% |
| Alone, no trees | 62.2% | 71.9% | 72.3% | 70.7% | 73.5% |

Foes use their moves here, and the party fights are the trimmed ones from [Smaller budgets](#smaller-budgets). Each party number is 5,120 fights and each number alone is 8,000, give or take 1.1. Without trees, foes keep 83% of their HP in a party and 87% alone, so compare along a row and not down a column.

What the parts are worth in a party without trees, tried one at a time against the older foes without moves: *Perfect Counter* ignoring Guard 2.7 points, +2 damage from *Challenge* 2.6, +1 to hit 1.0 and +2 Defense 0.6. A free *Parry* gave 0.7, since *Parry* comes up in only 9% of fights.

`TUNE=challenge_dmg=0,counter_guard=False,riposte=free` goes back.

**Riposte answers only Strikes** (30 December 2026). A Press or a gambit from the challenged foe no longer sets it off. An area that deals damage and a Strike that's clashed still do. All four Edge Disciplines on the test of [all sixteen](#all-sixteen-level-without-trees), 10,240 fights each, give or take 0.7:

| | Duellist before | Duellist now | Cutter | The Hunter | Shadeside Knife |
| --- | --- | --- | --- | --- | --- |
| In a party | 82.5% | 82.1% | 82.3% | 81.3% | 81.6% |
| Alone | 84.0% | 81.4% | 82.8% | 83.0% | 83.6% |

`TUNE=riposte=always` goes back.

**Challenge gives +2 damage** (31 December 2026), up from +1, to make up for it. The same test again:

| | Duellist before | Duellist now | Cutter | The Hunter | Shadeside Knife |
| --- | --- | --- | --- | --- | --- |
| In a party | 82.1% | 82.9% | 82.6% | 81.4% | 81.8% |
| Alone | 81.4% | 83.3% | 82.8% | 83.0% | 83.6% |

`TUNE=challenge_dmg=1` goes back.

### A Juggernaut that holds up alone

With foes that use their moves and smaller fights, the Juggernaut was level with the other Iron Disciplines in a party. Alone it was the weakest by 5 to 6 points. *Earthshaker*, *Collide* and *Grab and Throw* need foes near each other, and a lone hero meets only two or three. Two things changed (December 2026):

- ***Unstoppable*** also gives vigor equal to three times your Tier when you drop a foe. A mob that routs doesn't count, only one that is wiped out.
- ***Wrecking Ball*** costs 3 Flame on top of its wager. It was 2.

| | Juggernaut before | Juggernaut now | Belligerent Knight | Wall of Throne | The Boss |
| --- | --- | --- | --- | --- | --- |
| In a party | 81.9% | 81.7% | 79.6% | 83.6% | 83.0% |
| In a party, no trees | 83.5% | 82.9% | 78.9% | 81.2% | 82.0% |
| Alone | 73.1% | 79.5% | 82.9% | 82.1% | 78.3% |
| Alone, no trees | 72.4% | 78.4% | 82.5% | 81.7% | 78.6% |

Each number is 10,240 fights or more, give or take about 1. Without trees, foes keep 83% of their HP in a party and 87% alone, so compare along a row and not down a column.

The vigor adds about 6 points alone and 1 in a party. The dearer *Wrecking Ball* takes the gain in a party back and costs almost nothing alone. At 4 Flame it would cost 4 points more in a party without trees.

`TUNE=unst_vigor=0,wreck_cost=2` goes back.

### A Juggernaut that moves, pushes and hits small areas

Ethan wants the Juggernaut to be about movement, pushing enemies and small areas. Four things changed (December 2026):

- ***Rolling Thunder*** replaces *Iron Hide*. It gives 2 Armor until your next turn once you've moved two bands, where *Iron Hide* gave 1 all the time. *You can't be pushed or pulled* is Talent A now. Going along with *Collide* counts as moving.
- ***Wrecking Ball*** pushes every foe it hits one band, or two with Talent A.
- ***Battering Ram*** hurts foes at Close to what you break without a talent. Talent B pushes them. The test's fights have nothing to break, so this isn't in the numbers.
- ***Earthshaker*** deals half your Tier, rounded up. It was your full Tier.

| | Party | Party, no trees | Alone | Alone, no trees |
| --- | --- | --- | --- | --- |
| Before | 81.3% | 85.6% | 79.3% | 78.2% |
| All four | 80.6% | 85.4% | 78.1% | 77.0% |
| Belligerent Knight | 81.6% | 84.2% | 82.9% | 83.0% |
| Wall of Throne | 83.5% | 83.6% | 82.1% | 81.7% |
| The Boss | 82.6% | 84.8% | 78.3% | 78.6% |

10,240 fights for each number, give or take about 1. Without trees, foes keep 83% of their HP in a party and 87% alone, so compare down a column and not along a row.

One change at a time, against the Juggernaut before (5,120 fights, give or take about 1.4, so most of these are too small to be sure of):

| | Party | Party, no trees | Alone | Alone, no trees |
| --- | --- | --- | --- | --- |
| Before | 81.3% | 85.3% | 79.6% | 78.2% |
| *Rolling Thunder* | 81.5% | 86.4% | 79.7% | 78.2% |
| *Wrecking Ball* pushes | 81.1% | 85.1% | 79.2% | 78.4% |
| *Earthshaker* at half | 80.3% | 84.6% | 78.4% | 77.2% |
| The first two, *Earthshaker* at full | 81.8% | 85.9% | 79.6% | 78.5% |

In a Tier III fight, *Rolling Thunder* is on for about 8 turns in 10 in a party and 6 in 10 alone, counting both talents.

The Juggernaut's share of its party's damage stays where it was: 31% with trees (31% before) and 34% without (34% before). The four Edge Disciplines average 35% and 31%. Only the Cutter deals more without trees, at 37%. About a third of the Juggernaut's damage is to mobs, against a sixth for Edge.

`TUNE=hide=armor,wreck_push=False,quake_dmg=tier` goes back.

### Breath measured again

The four Breath Disciplines were level with foes that use their moves, except for the Master in a party without trees. There it won 4 to 5 points more than the other three, almost all of it at Tiers IV and V. *Swat Flies* now costs 3 Flame, or 2 with its talent. It was 2, or 1 (December 2026).

| | The Master before | The Master now | Halo-Bearer | Atru Mystic | Iron Monk |
| --- | --- | --- | --- | --- | --- |
| In a party | 84.8% | 84.0% | 83.2% | 83.0% | 83.6% |
| In a party, no trees | 86.4% | 84.2% | 81.4% | 81.8% | 82.1% |
| Alone | 70.0% | 67.6% | 70.8% | 67.0% | 70.1% |
| Alone, no trees | 80.0% | 77.5% | 79.0% | 77.7% | 77.2% |

Each number is 10,240 fights, give or take about 1. Compare along a row, not down a column: without trees, foes keep 83% of their HP in a party and 87% alone.

Alone, Breath wins fewer fights with trees than without. That is probably the two trees the test uses, since one of them is *Medicine Palm*, a healer's. The Disciplines weren't changed for it.

`TUNE=swat_cost=2` goes back.

### Paid in Blood

The Belligerent Knight's Signature was *Heaven-Reaching Blow*: a Strike at any foe in sight, ignoring Armor. It didn't suit a brawler, and it cost more than it gave. A Signature drops Halo, which ends *Battle Trance*, so a Knight who never used it won slightly more. *Paid in Blood* replaces it (December 2026). It hits harder the more HP the Knight has lost, and leaves the foe [Bleeding](combat.md#bleeding).

| | Knight before | With *Paid in Blood* | Juggernaut | Wall of Throne | The Boss |
| --- | --- | --- | --- | --- | --- |
| In a party | 79.6% | 80.8% | 81.3% | 83.5% | 82.6% |
| In a party, no trees | 78.9% | 80.0% | 82.6% | 80.7% | 81.1% |
| Alone | 82.9% | 86.4% | 79.5% | 82.1% | 78.3% |
| Alone, no trees | 82.5% | 85.9% | 78.4% | 81.7% | 78.6% |

Each number is 10,240 fights, give or take about 1. Compare along a row, not down a column: without trees, foes keep 83% of their HP in a party and 87% alone.

- **In a party** the four stay close. **Alone** the Knight was already first, and *Paid in Blood* put them about 4 points ahead of the Wall.
- **The cap** hardly moves the win rate: twice the Knight's Tier wins as often in a party and half a point less alone.
- **Bleeding** adds half a point or less, because the foe usually drops soon after.
- **How the fights play it:** at Close, on a foe a plain Strike wouldn't drop, once the Knight has lost HP equal to their Tier. It isn't used on mobs. Foes bind the wound at 4 HP or less.

`TUNE=knight_sig=heaven,grit_cost=1` goes back.

#### Grit Teeth costs 2 Flame

To bring the Knight closer to the others alone, *Grit Teeth* goes from 1 Flame to 2, or 1 with its talent (December 2026).

| | At 1 Flame | At 2 Flame (now) |
| --- | --- | --- |
| In a party | 80.8% | 80.1% |
| In a party, no trees | 80.0% | 79.2% |
| Alone | 86.4% | 84.3% |
| Alone, no trees | 85.9% | 83.8% |

Making *Belligerent Oath* take an action as well would bring the Knight level with the Wall alone (82.5%), but it would leave them last of the four in a party (79.1%).

### Open Wound replaces Belligerent Oath

*Belligerent Oath* was close to the Duellist's *Challenge* and had little to do with bleeding. *Open Wound* takes its place (December 2026): the Knight starts [Bleeding](combat.md#bleeding) on purpose, and gains from it while it lasts. *Shrug It Off* changed at the same time, and now ends one status instead of all of them. 10,240 fights each, give or take 1 point:

| The Knight with | In a party | In a party, no trees | Alone | Alone, no trees |
| --- | --- | --- | --- | --- |
| *Belligerent Oath* (before) | 80.4% | 79.3% | 84.4% | 83.9% |
| *Open Wound*, never used | 79.7% | 78.7% | 84.0% | 84.0% |
| *Open Wound* with only +1 boon | 77.8% | 77.5% | 81.3% | 81.7% |
| +1 boon and +Tier damage | 79.7% | 79.9% | 83.9% | 84.4% |
| +1 boon and +2 Guard | 81.6% | 80.8% | 82.9% | 83.0% |

- **The boon alone wasn't worth the HP.** Two actions and an interrupt cost 3 HP a round, so a Knight who never opened the wound won more. The Guard pays for it in a party. Alone, opening it still costs about a point.
- ***Shrug It Off*** ending one status instead of all of them makes no difference anyone could notice (0.5 points or less).

The four Iron Disciplines with that version, measured before Edge's damage went up (below), which lifts every party without trees by about 3 points:

| | In a party | In a party, no trees | Alone | Alone, no trees |
| --- | --- | --- | --- | --- |
| Belligerent Knight | 81.6% | 80.8% | 82.9% | 83.0% |
| Wall of Throne | 83.5% | 80.7% | 82.1% | 81.7% |
| Juggernaut | 81.3% | 82.6% | 79.5% | 78.4% |
| The Boss | 82.6% | 81.1% | 78.3% | 78.6% |

`TUNE=wound_open=9` never opens the wound and `TUNE=shrug_one=False` ends every status.

#### Open Wound, simpler

*Open Wound* now gives only +1 Guard. Talent A makes that +2, the boon on the first Strike each turn is Talent B, and the mastery makes every Strike that hits leave its target Bleeding, whether or not the Knight is (December 2026). Measured after Edge's damage went up:

| The Knight with | In a party | In a party, no trees | Alone | Alone, no trees |
| --- | --- | --- | --- | --- |
| The version before | 81.6% | 84.2% | 82.9% | 83.0% |
| This one (now) | 78.9% | 82.0% | 80.0% | 80.8% |
| This one, wound never opened | 79.6% | 82.6% | 84.0% | 84.0% |
| +2 Guard, and +3 with Talent A | 80.6% | 84.0% | 80.8% | 81.4% |

Opening the wound costs about as much as it gives in a party, and 3 to 4 points alone. `TUNE=wound_guard=2` plays the last row.

### Edge hits harder than Iron

Ethan wants Edge to deal the most damage and Iron to last the longest. Iron did last longer, but Edge's lead in damage was thin. Edge had a flat +1 while several Iron abilities add their Tier, so without martial trees Edge hit 28% harder than Iron at Tier I and only 2% harder at Tier V. The Edge Path now adds your Tier to your damage in place of 1 (28 December 2026).

This test puts one Iron and one Edge character in the same fights, 10,240 of them, in every mix of Disciplines:

| | Edge before | Edge now | Iron, next to Edge now |
| --- | --- | --- | --- |
| Share of the party's damage | 33% | 35% | 24% |
| Share of the party's damage, no trees | 29% | 31% | 26% |
| The same at Tier III, no trees | 27% | 29% | 29% |
| The same at Tier V, no trees | 29% | 32% | 31% |
| Damage a round, alone | 11.0 | 12.4 | 10.3 |
| Attacks it takes to drop one, party | 3.9 | 3.9 | 4.8 |
| Attacks it takes to drop one, alone | 5.5 | 5.4 | 6.8 |

An attack that misses counts too, so high Defense is part of the last two rows. Iron draws about twice as many attacks as Edge in a party, so it still goes down more often there.

| Wins | Edge before | Edge now | Iron |
| --- | --- | --- | --- |
| Alone | 73.3% | 78.0% | 81.0% |
| Alone, no trees | 72.3% | 77.2% | 80.6% |

Parties with an Edge character win 2 to 3 points more than before: 87% with trees where it was 84%, and 86% without trees where it was 84%. On the [Discipline win-rate test](#the-discipline-win-rate-test) the Cutter wins 86.8%, the Duellist 86.6%, the Shadeside Knife 85.6% and the Hunter 84.5%. Tier I doesn't change.

Halving the Tier damage from the Knight's *Fed by Wounds* and the Juggernaut's *Earthshaker* was tried first, and it moved the shares by about 1 point. The Juggernaut still deals more than three of the four Edge Disciplines in a party without trees, because it hits whole crowds.

`TUNE=edge_dmg=1` goes back.

### The Wall judges first

Six changes to the Wall of Throne, all Ethan's:

- *Tenets*: the attack that makes a foe Guilty lands in full, and only later ones deal less.
- *Shield of the Law*: a free Press against a Guilty foe at Close that attacks you, once a round, in place of +1 Armor.
- *Plant the Staff*: for a Strike meant for you, and the foe takes your Tier in damage. Protecting an ally is Talent A.
- *Shield Wall*: the foe you Press is Weakened, in place of halving the next Strike that hits you.
- *Arrest*: costs 1 Flame, and Talent A Seals each foe only the first time in a fight.
- *Recite the Law*: only makes foes Guilty. The extra damage is Talent A, and the longer reach is the mastery.

Hard and Deadly fights. The first two rows and the last three are 10,240 fights in each column, give or take 0.8. The rest are 5,120, give or take 1.1, and add one change to the Wall as it was (84.8, 82.7, 81.7 and 81.6 in that run). The columns without trees make the foes a little weaker, as [before](#shield-wall-and-recite-the-law), so read down a column and not across.

| | Party, no trees | Party | Alone, no trees | Alone |
| --- | --- | --- | --- | --- |
| The Wall before | 83.6% | 83.4% | 81.7% | 82.1% |
| **All six** | 85.5% | 83.8% | 86.9% | 87.9% |
| *Tenets* only | 84.5% | 82.6% | 81.7% | 81.5% |
| *Shield of the Law* only | 86.2% | 85.7% | 87.9% | 88.4% |
| *Plant the Staff* only | 85.5% | 83.0% | 82.7% | 82.4% |
| *Shield Wall* only | 85.3% | 82.9% | 81.0% | 80.5% |
| *Arrest* only | 83.9% | 82.1% | 81.6% | 81.7% |
| *Recite the Law* only | 83.9% | 81.8% | 80.3% | 80.6% |
| Belligerent Knight | 82.0% | 78.8% | 80.8% | 80.0% |
| Juggernaut | 85.4% | 80.3% | 77.0% | 78.1% |
| The Boss | 84.8% | 82.5% | 78.6% | 78.3% |

- **In a party the Wall is level with the Boss and a little ahead of the other two.** Alone it's the strongest of the four, by 6 points without trees and 8 with them.
- **The shield bash is the reason.** It adds 6 to 7 points alone, because a free Press gives 2 Flame a round and lowers the foe's Guard.
- **Two softer bashes were tried**, with the other five changes in. When the free Press gives only 1 Flame: 83.9, 83.0, 83.8 and 84.0. When only a miss sets it off: 84.3, 82.1, 81.3 and 81.8.
- **Tenets lost almost nothing.** Most foes Press before they Strike, so the attack that lands in full is usually the Press.

*Recite the Law* against a Wall that holds it and never uses it, with it held at every Tier, in points gained (5,120 fights):

| | Party, no trees | Party | Alone, no trees | Alone |
| --- | --- | --- | --- | --- |
| No talent | 1.3 | 1.5 | 1.4 | 1 |
| Talent A | 2.5 | 3.5 | 3.5 | 3.2 |
| Talent B | 1.7 | 1.2 | 1.3 | 1.1 |

`TUNE=law_from=first,law_shield=armor,staff_on=ally,wall_press=halve,arrest_cost=0,law_gain=base` goes back.

### What the fights leave out

`winrates.py gaps` prints this list for any Discipline. For all 16:

| Discipline | Not played | Rarely comes up | Talents and masteries that do nothing |
| --- | --- | --- | --- |
| Cutter | *Parting Cut*, *Sever* | *Still Mind*, *Cut the Arrow* | *Draw and Cut* A and B; *Read the Line* B and mastery; *Through Many* A and mastery; *Still Mind* mastery; all of *Cut the Arrow* and *Edge Sense* |
| Shadeside Knife | *Shade-Step*, *Distraction* | *Smoke Bomb* | *Backstab* B; *Poisoned Knife* B and mastery; *Slip Away* mastery; *Mark the Throat* A and B; *Many Knives* A and B; all of *Smoke Bomb* |
| Duellist | *Footwork*, *Overbear*, *Hidden Reserve* | | *Next Challenger* B and mastery |
| The Hunter | *Beast Strike*, and *Go for the Throat* with it | *Drive the Prey*, *Bring It Down* | *Harry* mastery |
| Belligerent Knight | | *Headlong* | *Headlong* B |
| Wall of Throne | | *Vigilance* | *Vigilance* A and B |
| Juggernaut | *Battering Ram* | *Brace* | *Rolling Thunder* A; *Momentum* B; *Brace* mastery; *Wrecking Ball* mastery |
| The Boss | *Lieutenant*, *Protection Money* | | *Get Him!* B and mastery; *Meat Shield* B and mastery; *Rally* B; all of *Swarm* and *Turf* |
| Iron Monk | *Street Friends* | | *Drunken Stagger* B and mastery; *Iron Body* B and mastery; all of *Mockery*, *Bottle to the Head*, *Hundred Fists* and *Humble* |
| Halo-Bearer | *Warm Hands*, *Dazzle* | | *Burn Bright* B; *Shelter in Light* B and mastery; all of *Flame Lance* |
| Atru Mystic | *Scripture* | *Curse* | *Litany* and *Curse* masteries; *Curse* A; *Contradiction* B; *Sanctuary* B and mastery; all of *Hold Both* |
| The Master | *Dragon Gazes in Mirror*, *Renowned* | *Dragon Swallows the Mountain* | *Swat Flies* A; *Lesson by Pain* mastery; *Deep Root* B and mastery; *Impatient* A and mastery; all of *Dragon Swallows the Mountain* |
| White Hand | *Divination*, *Second Sight* | *Pocket of Now* | *Slow Time* A and mastery; *Haste* A; *Fold Away* A; all of *Blink Strike*, *Space Cut* and *Pocket of Now* |
| Word-Smith | *Ringing Voice*, *SILENCE*, *Hoarse* | *Echo*, *Shout Down* | *Echo* B and mastery; *BREAK* B and mastery; *BURN* A and mastery; all of *Shout Down* and *Command Presence* |
| Red Hand | *Wall*, *Mend Matter*, *Quicksand* | *Melt Armour* | *Paper Soldiers* B and mastery; *Stone Fist* B; *Melt Armour* A and mastery; *Turn to Salt* B and mastery; all of *Shape Weapon* |
| The Refined | *Charm*, *Mirage* | | *Double*, *Bend the Mind* and *Whisper Doubt* B and mastery; *Pact* and *Contract* A and mastery; *Lovely Lie* B |

Three more limits: *Edge Sense* counts against every attack, not only edged weapons, which flatters the Cutter. *Cut the Arrow* works on a 3 or more, as if it had Talent A. And the sample foes rarely give statuses or walk away, so anything that answers those is worth more at a table than here.

## Discipline balance

*The numbers in this section come from the older test, in two fixed parties. See [the win-rate test](#the-discipline-win-rate-test) for current ones.*

All sixteen Disciplines are in the simulation. `python3 tools/combat-sim/disciplines.py` takes each table party's character of a Path, keeps their tree, attributes and gear, and gives them each of that Path's four Disciplines in turn (core trait, Halo active, Signature, Path rider and Discipline abilities). It plays every Hard and Deadly encounter of the [Simulated playtest](simulated-playtest.md) with each version, in both parties, so the rest of the party and the foes stay the same and the change in win rate is down to the Discipline. An Art character's spells come from their Discipline's colour, so for Art only the attributes and gear stay. The target: a party wins **75%** of these fights with any Discipline in the seat, give or take 5 points, and no more than 5 points separate the best and worst Discipline of a Path.

### All sixteen against the 75% target

Party win rate with each Discipline in the seat, both parties averaged (1,000 fights per encounter), with *One Cut* giving +Tier damage on the first Strike each round. The last column is the same test with about 8% more foe HP (250 fights per encounter), to show what slightly harder fights would do. Nothing has been changed yet on the strength of these numbers.

| Path | Discipline | Wins | Hard | Deadly | Against 70% to 80% | With tougher foes |
| --- | --- | --- | --- | --- | --- | --- |
| Iron | Juggernaut | 87% | 92% | 79% | above | 82% |
| Iron | The Boss | 85% | 90% | 78% | above | 79% |
| Iron | Belligerent Knight | 85% | 90% | 77% | above | 79% |
| Iron | Wall of Throne | 79% | 84% | 71% | on target | 72% |
| Iron | *spread* | *8 points* | | | | *11 points* |
| Edge | The Hunter | 85% | 90% | 78% | above | 80% |
| Edge | Duellist | 83% | 89% | 73% | above | 76% |
| Edge | Shadeside Knife | 76% | 83% | 66% | on target | 69% |
| Edge | Cutter | 74% | 80% | 65% | on target | 68% |
| Edge | *spread* | *11 points* | | | | *12 points* |
| Breath | Halo-Bearer | 86% | 89% | 80% | above | 80% |
| Breath | The Master | 84% | 88% | 77% | above | 77% |
| Breath | Iron Monk | 83% | 88% | 75% | above | 77% |
| Breath | Atru Mystic | 76% | 80% | 69% | on target | 68% |
| Breath | *spread* | *10 points* | | | | *12 points* |
| Art | White Hand | 86% | 90% | 80% | above | 79% |
| Art | Red Hand | 82% | 83% | 80% | above | 75% |
| Art | Word-Smith | 78% | 86% | 66% | on target | 72% |
| Art | The Refined | 65% | 71% | 57% | below | 56% |
| Art | *spread* | *20 points* | | | | *23 points* |

- **Five Disciplines are on target**, ten are above it and The Refined is below it. Every Path's spread is wider than 5 points.
- **Much of the excess comes from the fights.** Across all sixteen, Hard fights are won more often than their own 80% target. With tougher foes the average falls to about 74% and eleven Disciplines land on target.
- **The Refined is the outlier.** It has the lowest win rate of its Path in both parties and stays far below target either way. The simulation leaves out *Mirage* and the masteries of *Double* and *Mirage*, so at a table it may do somewhat better.

### Second pass: all sixteen

Party win rate with each Discipline in the seat, both parties averaged (300 fights per encounter). *Before* is the rules text before this pass, *after* is the current text; both use the same engine.

| Path | Discipline | Before | After |
| --- | --- | --- | --- |
| Iron | The Boss | 83% | 83% |
| Iron | Belligerent Knight | 82% | 82% |
| Iron | Wall of Throne | 78% | 78% |
| Iron | Juggernaut | 73% | 77% |
| Iron | *spread* | *10 points* | *6 points* |
| Edge | Duellist | 84% | 83% |
| Edge | The Hunter | 81% | 81% |
| Edge | Cutter | 78% | 78% |
| Edge | Shadeside Knife | 77% | 78% |
| Edge | *spread* | *7 points* | *5 points* |
| Breath | The Master | 85% | 82% |
| Breath | Halo-Bearer | 82% | 82% |
| Breath | Iron Monk | 78% | 78% |
| Breath | Atru Mystic | 75% | 77% |
| Breath | *spread* | *10 points* | *5 points* |
| Art | Red Hand | 86% | 85% |
| Art | The Refined | 77% | 81% |
| Art | White Hand | 81% | 81% |
| Art | Word-Smith | 80% | 80% |
| Art | *spread* | *9 points* | *4 points* |

What this showed (taking abilities away one at a time to see what each is worth):

- **Two abilities were far ahead of the rest.** *Swat Flies* (Tier uses a fight of turning a hit into a miss) was worth about 8 points to the Master on its own, since a foe of your own Tier includes the Legends of an encounter at your Tier. *Paper Soldiers* were worth about 11 points to the Red Hand: each soldier Pressed, so three of them could feed the Red Hand up to 6 Flame a turn and stripped Guard as well as soaking hits.
- **The Juggernaut's kit needs something to collide with.** Its core trait, Heroics trigger and Halo active all need a push into a creature or hazard. In a melee scrum on one line that almost never happens, so its Heroics went off a handful of times in thousands of fights.
- **The Atru Mystic's prayer was spent on Presses.** A boon or curse "on its next roll" went on the target's next Press, which rarely matters. The prayer was still the core of the Discipline (about 5 points), so it was made to last rather than replaced.
- **The Refined's illusions mostly sat idle.** *Lovely Lie* covered only the Refined, who stands back and is rarely attacked, and *Mirror Image*, *Double* and *Contract* were each worth less than a point.
- **The Duellist led Edge** on Challenge's rung 2 (+2 Defense and +2 to hit against one foe all fight), and the **Shadeside Knife** trailed: *Smokeless Dark* hid it at the start of its turn, but its own Strike ended that before any foe acted, so the rung 3 Defense almost never counted.

**The changes:**

- **Juggernaut.** Heroics also trigger when you Rush. *Earthshaker* also goes off when your Strike hits a foe, not only when you push one. *Unstoppable* now says you *can* push a foe you Rush into (the simulation pushes only when it lands the foe in something).
- **Duellist.** Challenge's rung 2 is now a new Challenge as soon as your challenged foe falls, in place of +2 to each bonus.
- **Shadeside Knife.** *Smokeless Dark* makes you Concealed at the end of each of your turns as well as at the start.
- **The Master.** *Swat Flies* is once a fight (its mastery: once a round). *Dragon Swallows the Mountain* now says it lasts until your next turn, which is how an Action can absorb a blow on a foe's turn.
- **Atru Mystic.** *Paradox Prayer*'s boon or curse lasts for the target's rolls until the end of its next turn.
- **Red Hand.** *Paper Soldiers* (and the Paper spell *Fold Soldiers*) make one Press between them, its Flame yours.
- **The Refined.** *Lovely Lie* covers allies within Short too; its talent B, which did that, is now 1 Flame when you use it.

Every Path's four Disciplines now sit within about 5 points (Iron 6, the rest 4 to 5), about the noise of a run this size. The full parties win as often as before the pass (templates 82%, custom 79%), and the [Path balance](#path-balance) holes barely move (Iron 49%, Edge 47%, Breath 53%, Art 41%).

How the simulation plays the eight newer Disciplines, where the rules leave it open:

- **The Boss's crew** is the Lackeys mob from the rules: five Tier I Guild thugs (four, then six with +1 Defense from rung 2, when the numbers here were measured) that act on the Boss's turn and that foes can target. The simulated Boss takes *Get Him!* and *Meat Shield* at Tier I, *Make an Example* and *Swarm* at Tier III, and *Rally* and *Turf* at Tier V (it claims the ground between the Boss and the foes). *Lieutenant* wasn't simulated until 29 December 2026.
- **Pushes and features** sit on the one line of bands: a push moves a foe one band away, and it hits a creature if another stands in the band it lands in. A Red Hand's *Transmute* and *Command Matter* raise high ground and cover at its own band and a hazard behind the foes.
- **Paper soldiers** have the Red Hand's Tier and Defense 7. **Doubles** take an attack on the Refined half the time. A **Contract** is accepted by a lower-Tier foe and by others half the time, and the foe breaks it with its first Strike on the party.
- **Students:** the Master teaches the party's Edge or Iron character, and *Instruct* and the free Kindle go to them.

Points to watch at the table:

- **The Boss is the strongest Iron Discipline.** Its crew's threshold now grows with its Tier ([below](#the-bosss-crew-grows-with-its-tier)), which puts it at 85%. Most of Iron's gap is the Juggernaut trailing at 77%, so that is the one to lift if the spread shows at the table.
- **The Red Hand's free hazards don't add up.** Under the current [hazard rules](combat.md#hazards) a hazard only hurts when someone is pushed into it, so *Living Ground* did little in the simulation. A table that rules its hazards Lingering would see much more from it.
- **An Ultimate that lasts the whole fight.** *Atru's Answer* at rung 5 makes every roll twice for the rest of the fight. In the simulation the Atru Mystic is still the lightest Breath Discipline at Tier V, so it stays.

The engine also changed for everyone in this pass: the Wall of Throne's Heroics trigger, Concealment's curse on attacks from Medium or further and *House of Mirrors* are now simulated. The first pass's swaps (`disciplines.py pairs`, and `pairs same-tree`) still come out within 5 points: Belligerent Knight over Wall of Throne −3 whole build and +3 same tree, The Hunter over Cutter −3 and +3, Halo-Bearer over Iron Monk +4 and +4, Word-Smith over White Hand −2 and 0.

### The Boss's crew grows with its Tier

In the second pass the crew kept a threshold of 3 at every Tier, so from Tier III one hit usually scattered all six lackeys. The threshold is now the Boss's Tier + 2, the same as any mob of that Tier. Tier I doesn't change. The first two rows are the chance that one hit wipes out a crew of four or more, and the last two are the party's win rate with the Boss in the Iron seat (Hard and Deadly, both parties; 600 fights per encounter for the win rates, 60 for the wipes):

| | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Wiped by one hit, threshold 3 | 76% | 60% | 81% | 93% | 94% |
| Wiped by one hit, threshold Tier + 2 | 76% | 12% | 16% | 9% | 12% |
| Party wins, threshold 3 | 96% | 86% | 76% | 77% | 80% |
| Party wins, threshold Tier + 2 | 96% | 87% | 79% | 80% | 80% |

- **What it costs in balance:** the Boss goes from 83% to 85% overall and Iron's spread from 6 points to 8. It leads the next Iron Discipline by 3 points at Tier I, 6 at Tier II, 1 at Tier III and 4 at Tier IV; at Tier V the Belligerent Knight is ahead, 84% to 80%.
- **Steeper thresholds went too far.** 2 × Tier + 1 and 3 × Tier put the Boss at 87% and Iron's spread at about 10 points.
- **Trimming its abilities doesn't offset it.** Taking away *Get Him!*, *Meat Shield*, *Make an Example*, *Rally* or *Turf* moved the Boss by less than half a point each, and *Swarm* by about 1. The crew's worth is the hits it soaks.

### The Edge review

In December 2026 Ethan went through the four Edge Disciplines ability by ability. The changes fix abilities that rarely did anything, clear up vague wording and rein in one that did too much:

- **Cutter.** *Bladeless Cut* can't be clashed and always gets *One Cut*'s bonus. *Read the Line* works after any Press. *Still Mind* also gives 1 Flame on a turn that starts with no foe at Close.
- **Shadeside Knife.** *Finishing Blow* drops mobs and standard foes, and adds twice your Tier in damage against elites and Legends (it used to drop elites and do nothing to the other two). "Can't see you" is now defined. *Slip Away* always halves the damage.
- **Duellist.** *Parry* and *Riposte* can share one interrupt. *Perfect Counter* is paid for once, and your challenged foe must attack you.
- **The Hunter.** You can mark a new Quarry at Tier I for an action. *Hunter's Patience* also saves up damage. Each Shadow School has one effect in a fight and one outside it. *Killing Ground* gives one extra action and Dazed foes, where it gave a whole extra turn and Stunned ones.

Party win rate with each Discipline in the Edge seat, both parties averaged (600 fights per encounter):

| Discipline | Before | After |
| --- | --- | --- |
| The Hunter | 89% | 91% |
| Duellist | 89% | 90% |
| Cutter | 85% | 86% |
| Shadeside Knife | 85% | 86% |
| *spread* | *4.6 points* | *4.8 points* |

- **Everyone gains a point or two**, and the four stay as close together as before.
- **The Shadow Schools are close.** With each school in turn, the Hunter's party wins 89% (Moth, Panther and Wasp), 90% (Scorpion and Toad) or 91% (Wolf). The simulation has one line of bands and starts this Hunter hidden anyway, so it can't show what Moth and Panther are worth.
- **Not simulated:** the new talents and masteries these builds don't take, and *Killing Ground*, which depends on planning an ambush.

`TUNE=edge_review=False` runs the old text and `TUNE=school=Toad` picks a school.

### The Iron review

The same review for the four Iron Disciplines:

- **Belligerent Knight.** *Battle Trance* at rung 3 gives +1 more damage while you carry a Wound, in place of ignoring a penalty that doesn't exist. *Bloody Charge* can't wager more than your Tier + 2 unless you're bloodied. *Grit Teeth* takes off your Tier + 2, or half the hit with its mastery. (*Battle Trance* has had no rung 3 since late December 2026. See [below](#the-belligerent-knight-without-flame).)
- **Wall of Throne.** A foe that attacks an ally at Close to you is Guilty. *Oath of Service* works without *Plant the Staff*. *Shield Wall* gives +2 Defense, as *Guard Up* does. The Ultimate's pillar can be forced for 3 Flame.
- **Juggernaut.** *Brace* also answers a foe that moves to Close. *Trample* covers two bands for your Tier + 1. One talent each of *Momentum* and *Iron Hide* is no longer a trap.
- **The Boss.** A second Lieutenant takes one turn a round. *Turf* is a zone you claim as the fight starts. *Rally*'s mastery works without a Lieutenant. The Signature needs a lackey standing.

Party win rate with each Discipline in the Iron seat, both parties averaged (600 fights per encounter):

| Discipline | Before | After |
| --- | --- | --- |
| The Boss | 93% | 94% |
| Belligerent Knight | 90% | 91% |
| Wall of Throne | 89% | 90% |
| Juggernaut | 89% | 89% |
| *spread* | *4.2 points* | *4.7 points* |

- **The changes barely move the balance.** The Boss still leads and the Juggernaut is still the lightest.
- **What the simulation can't show for the Juggernaut.** Its heroes almost always reach the foes first, so *Brace* never fired in a sample of 100 Tier V fights. *Trample* and *Iron Hide*'s talent aren't simulated. Taking *Momentum*'s first talent left it at 89% (`TUNE=jugg_momentum_a=True`).
- **The second Lieutenant is still very strong.** The simulation has no Lieutenants, so play mode ran it: five fights, 100 times each. Two Lieutenants win 95% where they won 96%, against 91% with one. The party ends with 52% of its HP, down from 57%.
- **Not simulated:** *Rally*'s mastery. Nobody in the simulation starts a fight with a Wound.
- **Corrected in the engine for both columns:** *Bloody Charge* now makes its Press before the Strike, and *Pillar of Basalt* keeps foes out and lasts all fight at rung 5.

`TUNE=iron_review=False` runs the old text.

### The Breath review

The same review for the four Breath Disciplines:

- **Halo-Bearer.** *Flame Lance* uses your Halo only when it's higher than your damage bonus. *Burn Bright*'s mastery adds 3 starting Halo to what you have, and its party talent works once a round for each ally. *Warm Hands* clears one Wound an adventure.
- **Atru Mystic.** *Sanctuary* gives allies vigor in place of a boon, because boons from several sources don't add up. *Contradiction*'s mastery is one use a round without your interrupt. The Ultimate ends if you're defeated.
- **Iron Monk.** You Kindle yourself at the normal rate. *Humble* works on your first Strike against each higher-Tier foe. *Bottle to the Head*'s mastery Stuns each foe once a fight. *Hundred Fists* Presses the same foe at most twice.
- **The Master.** *Instruct* names a foe and either Press or Strike. *Dragon Swallows the Mountain* is an interrupt. *Impatient*'s mastery is the first turn with one extra action. *Dragon Gazes in Mirror* keeps one learned technique at a time.

Party win rate with each Discipline in the Breath seat, both parties averaged (600 fights per encounter):

| Discipline | Before | After |
| --- | --- | --- |
| Halo-Bearer | 92% | 92% |
| Iron Monk | 91% | 91% |
| The Master | 91% | 91% |
| Atru Mystic | 88% | 88% |
| *spread* | *4.2 points* | *3.9 points* |

- **The changes don't move the balance.** The Atru Mystic is still the lightest, mostly at Tier IV.
- **The Iron Monk comes out even.** With *Humble* taken from Tier I (`TUNE=monk_humble=True`), the Monk wins 90% before and after. Without *Hundred Fists*, so that the mastered bottle gets used, it's 91% before and after. At Tier V, where both limits bite, parties win about 97% either way, so the test can't tell small differences apart there.
- **What the simulation can't show.** *Sanctuary*, *Impatient*'s mastery, *Dragon Gazes in Mirror* and *Warm Hands* aren't in its builds. *Dragon Swallows the Mountain* never fired in a sample of 200 Tier V fights. *Contradiction*'s mastery and the Atru Ultimate already ran the new way. The Monk's own Kindle comes up in fewer than one fight in ten.
- **Corrected in the engine for both columns:** *Flame Lance* now takes the place of the Strike. Before, it could be a second one in the same turn.

`TUNE=breath_review=False` runs the old text.

### The Art review

The same review for the four Art Disciplines:

- **White Hand.** *Pocket of Now* costs 4 Flame and works once a fight. *Fold Away* only makes the attack miss if it takes the ally out of reach; otherwise the attack takes a curse. *Slow Time* also makes the target act last next round. *Second Sight* sees Concealed foes from the start, and its talent B is new.
- **Red Hand.** *Iron to Gold* turns one feature into another as a single change. *Turn to Salt*'s mastery Stuns each foe once a fight. *Quicksand* rolls against each foe's Defense and leaves allies alone. *Reshape Ground* changes two features for a Red Hand, or three with Will. *Shape Weapon*'s mastery also ignores 1 Armor.
- **Word-Smith.** *BURN* is a Strike with one roll against everyone in the area. *Ringing Voice*'s mastery ignores 2 Armor, not all of it. *Echo*'s mastery rerolls a Word that misses once a fight. *BREAK* lowers Armor or the damage bonus for the fight. *Hoarse* lets you cast while Sealed, with new talents. A Legend shakes off *SILENCE*'s mastery after a round. *Shout Down* also answers a Signature.
- **The Refined.** *Lovely Lie* costs 1 Flame. *Contract* names one thing a foe must not do on its next turn, once a fight for each foe. *Double*'s mastery gives Flame when you Press. *Mirage*'s mastery keeps allies Concealed after their first attack.

Party win rate with each Discipline in the Art seat, both parties averaged (600 fights per encounter):

| Discipline | Before | After |
| --- | --- | --- |
| Red Hand | 93% | 93% |
| White Hand | 93% | 93% |
| Word-Smith | 90% | 89% |
| The Refined | 89% | 87% |
| *spread* | *3.8 points* | *6.4 points* |

- **Three of the four hold.** The Refined is the lightest, and pays for *Lovely Lie*. Parties of four Art characters win 70% (80% before).
- **Lovely Lie was tried another way first.** Adding Will to the target's Defense brought The Refined down to 84% and four Art characters to 52%, because it is usually back at 1 after the caster's own spell. `TUNE=lie_cost=0` runs that version.
- **BURN deals full damage.** At half damage (`TUNE=burn_half=True`), the Word-Smith drops about 3 points.
- **Art still carries the least of a mixed party.** Leave out the Art character and the party's odds fall 34 points, against 49 to 52 for the other Paths. That was so before the review too (35 points).
- **What the simulation can't show.** *Quicksand*, *Reshape Ground*, *Iron to Gold*, *Second Sight*, *Hoarse* and the masteries of *Turn to Salt*, *Shape Weapon*, *Echo*, *Ringing Voice*, *Double* and *Mirage* aren't in it. *BREAK*, *Shout Down*, *Contract* and *Pocket of Now* are, but rarely come up.
- **Corrected in the engine for both columns:** *Slow Time* costs its 3 Flame and takes the foe's interrupt, and *BURN* only adds Will with its talent.

`TUNE=art_review=False` runs the old text.

### First pass: two Disciplines a Path

Before the second pass, each Path had two Disciplines in the simulation: one in each table party (Wall of Throne and Belligerent Knight, Cutter and The Hunter, Iron Monk and Halo-Bearer, White Hand and Word-Smith). The test swapped one party's character for the other party's character of the same Path, as built (whole build) or keeping the tree and taking only the other's Discipline (same tree).

Each cell is the second Discipline's edge over the first in points of party win rate, averaged over both parties (300 fights per encounter):

| Path | Disciplines | Whole build, before | Whole build, after | Same tree, before | Same tree, after |
| --- | --- | --- | --- | --- | --- |
| Iron | Belligerent Knight over Wall of Throne | 0 | −3 | +6 | +4 |
| Edge | The Hunter over Cutter | −18 | −5 | −8 | +2 |
| Breath | Halo-Bearer over Iron Monk | +7 | +3 | +7 | +3 |
| Art | Word-Smith over White Hand | −1 | −3 | 0 | −1 |

What this showed:

- **The Hunter was the light one, and most of that was the Discipline.** Its core trait did nothing in a fight, its Halo active only moved it, and it had no interrupt. Its build also leant on an Atru Mystic ability (Martyrdom), which a Hunter can't take. The Cutter's *One Cut*, *Hair-Fine Edge* and Finishing Blow add damage on every Strike; the Hunter's only did against a bloodied Quarry.
- **The White Hand isn't light as a Discipline.** Swapped for the Word-Smith in the same seat it comes out level. It leaves a smaller hole in the template party because of that party, not its Discipline.
- **The Halo-Bearer was ahead of the Iron Monk** by about 7 points, mostly from *Corona* and *Sun Among Us*. The Iron Monk's Discipline did nothing for anyone else.
- **Iron is close.** The Belligerent Knight's Discipline is a few points ahead of the Wall of Throne's on the same tree, but with their own trees the two are level, so neither changed.

**The changes:**

- **The Hunter.** *Quarry* now gives +1 damage on Strikes against your Quarry (+2 from rung 2, when you also mark a new Quarry as soon as yours falls; this replaces "mark a second Quarry"). *Shadow-Step* also gives +1 boon on Strikes against your Quarry. *Hamstring* makes the Quarry Exposed as well as Immobile. *Pack* is now one Press slot in which you and your pack-mate each Press the Quarry, and you gain the Flame from both (before, a whole action got one Press whose Flame wasn't yours without a talent). The simulated Hunter takes Pack at Tier III in place of Martyrdom.
- **The Iron Monk.** *Anything Is a Weapon* can cancel a Strike against an ally at Close as well as against you.
- The [Path balance](#path-balance) holes after the changes (`paths.py`): Iron 49%, Edge 48%, Breath 54%, Art 43%. Edge now carries as much as Iron (it was 44%); Art's hole shrank a little (45% before) only because the rest of the party carries more.
- After the changes every pair is within 5 points on both tests, which is about the noise in a run this size. Both parties win a little more (Hard and Deadly averaged: templates 79% → 82%, custom 69% → 78%, nearly all of it the Hunter). If tables find fights easy, raise encounter budgets rather than trim Disciplines.

### Talents and masteries bought with XP

An ability used to come with one talent. Ethan changed it (December 2026): each talent costs 2 XP on its own, and at Tier V a mastery can be bought for an ability that has both. The price of a mastery is 6 XP, and the free one from rung 4 stays.

**Without free talents.** The mock heroes spend their 12 creation XP on their tree or Words, so at Tier I they now have no talents. From Tier II the usual XP covers the ones they had. This is the same-seat test above, over all sixteen Disciplines (600 fights per encounter).

| | One talent free | Talents bought |
| --- | --- | --- |
| Tier I fights won | 87% | 84% |
| Every Tier | 80% | 79% |

- White Hand loses most at Tier I (91% to 83%), because *Haste* used to give two allies an action. Wall of Throne loses 6 points and Juggernaut 5. The other Disciplines move by 4 points or less.
- No Discipline moves by more than 2 points over all Tiers.

**Mastering everything.** At Tier V, both talents and the mastery of all six free abilities cost 54 XP of the usual 150. In play mode, parties with one hero of each Path spent that XP either on this or on more tree nodes and Words. Each party fought the same rolled foes both ways, 160 fights a row, with random abilities and nodes and the computer on both sides.

| Tier V fights won | More nodes | Every talent and mastery |
| --- | --- | --- |
| Hard | 69% | 79% |
| Deadly | 54% | 63% |

- When all four heroes do it, the party wins about 10 points more, so there's no limit on how many you buy. The computer picks nodes at random here, and a player who picks them well should close some of that gap.
- `python3 tools/combat-sim/disciplines.py` runs the first test (`TUNE=talents=free` for the old rule), and `tools/play-fights/masteries.js` the second.

### Talents without small Flame gains

At the table Flame is counted on a die, and small gains on the side are easy to forget. So Ethan's rule (December 2026) is that a talent never adds a Flame gain to an ability that has none in its main text. It changed 26 Discipline abilities:

- 13 of them now cost 1 Flame, and the talent makes them free (*Roar*, *Grit Teeth*, *Belligerent Oath*, *Plant the Staff*, *Shield Wall*, *Collide*, *Trample*, *Brace*, *Slip Away*, *Harry*, *Shelter in Light*, *Drunken Stagger* and *Swat Flies*).
- The other 13 have a bonus that isn't Flame in place of the gain.

The same-seat test, over the Hard and Deadly fights with both parties (600 fights per encounter):

| Discipline | Before | After |
| --- | --- | --- |
| Juggernaut | 80% | 80% |
| The Boss | 75% | 76% |
| Belligerent Knight | 73% | 73% |
| Wall of Throne | 65% | 66% |
| Shadeside Knife | 75% | 74% |
| Duellist | 74% | 74% |
| Cutter | 73% | 75% |
| The Hunter | 72% | 73% |
| Halo-Bearer | 73% | 75% |
| Iron Monk | 70% | 68% |
| The Master | 67% | 65% |
| Atru Mystic | 63% | 62% |
| White Hand | 77% | 75% |
| Red Hand | 76% | 75% |
| Word-Smith | 66% | 67% |
| The Refined | 57% | 57% |

- **No Discipline moves by more than 2 points**, so nothing was made stronger to pay for the new costs. Spending the Flame also raises Halo by 1, which gives some of it back.
- The mock heroes don't use *Roar*, *Trample*, *Hold the Gate*, *Battering Ram*, *Raining Wine* or *Hidden Reserve*, and they don't have the changed talents of *Flame Lance*, *Shout Down* or *Double*. Those changes aren't in these numbers.
- *Slip Away* went up by 1 more the same day: it now costs 2 Flame, or 1 with the talent. In the same test (600 fights per encounter), the Shadeside Knife goes from 74% to 72%, still within the 5 points its Path may spread. `TUNE=slip_cost=1/0` goes back.
- `TUNE=flame_costs=False` before `python3 tools/combat-sim/disciplines.py` goes back to the old talents.

### Style upgrades without small Flame gains

The same rule for the martial styles changed 18 nodes that upgrade a Form or another node: *The Shade Cuts*, *Second Breath*, *Every Palm Lands*, *Laugh at Them*, *Fire in the Belly*, *Drift Away*, *Wild with Joy*, *I Already Knew*, *Set It Right*, *Weight of Ages*, *Last One Standing*, *Embers in the Steel*, *Borrowed Blood*, *Thirsting Steel* (keystone), *A Name to Answer To*, *Wake Up Swinging*, *Answering Howl* and *Reload on the Beat*. Each has another bonus now, or makes something cheaper.

One fighter of the style with three others, win rate over the Hard, Deadly and Crowd fights, for the ways to fight where the mock fights can tell the difference (1,000 fights each, 5,000 for those marked *):

| Way to fight | Tier III | Tier V |
| --- | --- | --- |
| Ki Rata * | 58% → 58% | 84% → 84% |
| Empty Palms | 62% → 61% | 92% → 92% |
| Leisure Kicks | 57% → 58% | 84% → 83% |
| Demon Flips the Cart, starving * | 61% → 59% | 82% → 81% |
| Shivering Arrow | 54% → 53% | 82% → 82% |
| Twenty Five Purities | 66% → 65% | 91% → 93% |
| Twenty Five Purities, calm | 62% → 59% | 84% → 84% |
| Pilgrim Fist, pilgrim * | 51% → 50% | 77% → 75% |
| Pilgrim Fist, merchant | 51% → 51% | 79% → 78% |
| Howl of the Cursed, beast | 60% → 60% | 83% → 83% |
| Howl of the Cursed, leash * | 62% → 60% | 81% → 81% |
| Howl of the Cursed, curse | 63% → 62% | 85% → 85% |

- **Nothing moves by more than 3 points**, and with 1,000 fights a gap of 2 or 3 can be chance.
- *Fire in the Belly* gives +2 damage because +1 cost its fighter 4 points at Tier III.
- *The Shade Cuts*, *Drift Away*, *Set It Right*, *Weight of Ages*, *Embers in the Steel*, *Borrowed Blood*, *Thirsting Steel* and *Reload on the Beat* aren't in this comparison.
- `python3 tools/combat-sim/builds.py styles oldflame` runs the old upgrades.

## Compendium encounters

The [enemy compendium](compendium/index.md) comes with fifteen [sample encounters](compendium/encounters.md), three per Tier, run in this engine by `tools/combat-sim/compendium.py`, which reads the stat blocks from the pages. That check found brute Legends too strong (a brute now adds +25% HP to a Legend, not +50%) and showed that foes one Tier above the party count for more than their doubled cost.

## A Press without a roll

Ethan found that rolling for a Press didn't feel good and slowed the game down. So a [Press](combat.md#the-two-attacks) now always works. In the same pass, [weapons](equipment.md#weapons) took new to-hit and damage numbers, heavy weapons stopped costing Defense, and [worn armour](equipment.md#armour) went from Guard to Armor. These were tested together, because each one moves the others.

**Method.** The two full parties from [Simulated playtest](simulated-playtest.md), with their abilities, against the sample encounters at every Tier, 500 fights each. The last columns are the chance to win.

| Version | Attack rolls a fight | Rounds (Standard / Hard / Deadly) | Standard | Hard | Deadly |
| --- | --- | --- | --- | --- | --- |
| Before: a Press rolls | 37 | 2.5 / 4.0 / 4.1 | 100% | 96% | 83% |
| No roll, and the new weapons | 15 | 2.3 / 3.7 / 3.5 | 100% | 99% | 96% |
| The same, foes with half more HP | 16 | 2.4 / 4.0 / 3.9 | 100% | 96% | 92% |
| The same, armour adds to Armor (the rules now) | 17 | 2.4 / 4.1 / 4.0 | 100% | 95% | 87% |

- **Less than half the dice, and the fights last as long.** A fight still has about 21 Presses in it. They just don't need a roll.
- **What makes up for the lost roll.** A boon on a Press has nothing to do now, so a Rush, a light weapon and the Edge Path each give 1 more Flame instead. Giving 1 more Flame for every boon was tried first, and it was far too strong: 91 to 95% of Deadly fights won. (The Edge Path's and the light weapon's extra Flame have both been [removed since](equipment.md#how-the-numbers-were-checked).)
- **A mob loses one body a round to Presses,** the first time one lands. Taking a body every time emptied mobs before they acted.
- **Foes got tougher to match.** They have half more HP, where they had a quarter more. Characters hit with more of their Strikes now.
- **Armour is an even choice in these fights.** Deadly fights won: 84% with nobody armoured, 87% all in light, 90% all in heavy. As Guard it was 84, 92 and 94%.
- **Armor has no limit now.** It used to stop at 3, which made heavy armour no better than light for the Iron Path. Ethan chose to drop the limit, and it moves wins by 2 points at most. The one style it lifts is Diamond Soul, by 4 to 5 points, because Gem Skin's +3 now adds to what you wear.
- **The styles keep their order at the top.** Ki Rata is still first (+32), with the Art of Cutting and the Twenty Five Purities next (+24).
- **The Disciplines spread out.** The gap between a Path's best and worst Discipline is now 10 points for Iron and Edge, 6 for Breath and 11 for Art. The Wall of Throne and the Refined are the furthest behind, by 6 and 7 points. They're the first to look at if it shows at the table.

`python3 tools/combat-sim/table.py scale` runs it. Set `PRESS=roll` in front to go back to every old number at once, or one of the settings at the top of `sim.py` to change a single one.

## Rolling for damage

Ethan wanted some luck in the damage. So a Strike that hits now [rolls 1d6 for every 3 Flame wagered](combat.md#damage-dice), and each Flame left over adds 1. Before, it dealt exactly the Flame wagered. HP, Armor, the damage bonus and critical hits are the same.

**Method.** The two full parties from [Simulated playtest](simulated-playtest.md), with their abilities, against the sample encounters at every Tier, 1,000 fights each. Foes and mobs roll the same way.

| Budget | Wins, exact damage | Wins, rolled | Rounds, exact damage | Rounds, rolled |
| --- | --- | --- | --- | --- |
| Standard | 100% | 100% | 2.4 | 2.4 |
| Hard | 94% | 94% | 4.2 | 4.0 |
| Deadly | 85% | 86% | 4.1 | 4.0 |

- **Full parties win as often as before.** HP left, scars and defeats are about the same too. The encounters that moved most are the Tier V fight over Hell 71 (85 to 91%), the satrap's court (76 to 80%) and the Juggernaut Star (83 to 79%).
- **Hits are about 5% bigger,** because a d6 averages 3.5 for 3 Flame. At Tier I a character's average hit went from 8.6 to 9.1, and at Tier V from 22.5 to 23.7.
- **The luck shows, but it doesn't take over.** Damage is spread 10 to 15% wider than it was. Most of the spread was already there, in how much Flame each side wagers.
- **A few more hits are big enough to drop someone from full HP.** For foes hitting characters that's 8.6% of hits at Tier I (was 6.7%), 13.2% at Tier II (was 11.6%), 17.5% at Tier III (was 16.7%), and under 2% at Tiers IV and V.
- **Crowds are harder for a party without its abilities.** In the simple engine, which has no abilities, two elites and two standard foes went from 94 to 84% won at Tier I, 75 to 64% at Tier III and 68 to 56% at Tier V. Legends moved by about 3 points. Real parties have interrupts, healing and Halo to absorb a bad roll, so these fights are the ones to watch with new players.
- **The martial styles keep their order.** Each style's gain over having no style moved by about 2 points at most. Ki Rata is still first (+33), then the Art of Cutting (+28) and the Twenty Five Purities (+24).

- **The set fights in [play mode](play.md) hold too.** Seven of them were played by the computer 125 times each, before and after. The bridge and the night out were still won every time, the hollows stayed at 98%, and the harder ones moved between 0 and 8 points, all in the party's favour. That's close to the luck of 125 fights.

The Disciplines weren't run again.

`python3 tools/combat-sim/table.py scale` runs it. Set `DAMAGE=flat` in front to go back to exact damage.

## Armour in a Form

Once worn armour took damage off every hit, each martial style got a limit on what you can wear in its Form: none, light or any (see [Armour in a Form](styles.md#armour-in-a-form)).

**Method.** The mixed parties of [One of each style](#one-of-each-style), 4,000 fights for each number, so chance moves one by about 1 point. The *gain* is how much more often a party wins with this fighter in it than with one who has no style. In the first two columns everyone wears what suits their Path (Iron heavy, Breath light, Edge and Art none), or less if their style says so. In the last, everyone wears the heaviest armour their style allows, and the fighter with no style wears heavy, so every gain is lower. Compare the numbers inside one column.

| Style (best build) | Armour | No limits | With the limits | Everyone at their limit |
| --- | --- | --- | --- | --- |
| Ki Rata | None | +31 | **+32** | +26 |
| The Art of Cutting | Light | +24 | **+24** | +20 |
| Twenty Five Purities Path | None | +24 | **+23** | +18 |
| Krayu Mat | Any | +22 | **+22** | +22 |
| The Shadow Arts | Light | +22 | **+22** | +18 |
| Demon Flips the Cart | Any | +21 | **+22** | +20 |
| Pankrash Circle Fighting | Light | +22 | **+22** | +18 |
| Pattram Sword Hand | Light | +21 | **+21** | +17 |
| Sword Law | Any | +20 | **+21** | +19 |
| Invincible Heavy Crashing Wave | None | +22 | **+21** | +16 |
| Head of John | Light | +20 | **+20** | +16 |
| Empty Palms | None | +21 | **+20** | +15 |
| Howl of the Cursed | Light | +20 | **+19** | +16 |
| Diamond Soul | None | +21 | **+18** | +14 |
| Pilgrim Fist | Light | +17 | **+17** | +14 |
| Sword Souls | Any | +15 | **+15** | +15 |
| Shivering Arrow | Any | +15 | **+15** | +12 |
| Leisure Kicks | None | +16 | **+14** | +10 |
| Medicine Palm | Light | +14 | **+14** | +11 |
| Rider of the Endless Path | Any | +12 | **+12** | +11 |
| Vertigo Bullet | Light | +11 | **+11** | +8 |
| Murderous Blade | Any | +10 | **+10** | +10 |
| Flying Snow | None | +10 | **+9** | +4 |

- **Ki Rata still leads**, by about 8 points, even though it goes without armour. When everyone dresses for the fight, its lead over Krayu Mat is about 4.
- **Diamond Soul comes back down.** It had gained 4 to 5 points when the limit on Armor went, because plate added to Gem Skin. Now it's back at the +18 it had after its [rebuild](#the-lent-skin).
- **The unarmoured styles pay the most when everyone dresses for the fight.** Flying Snow, Leisure Kicks and Empty Palms feel it first. If one falls behind at your table, let its Form wear light armour.
- **Parties win a little less,** because fewer of them wear plate. A party with one unstyled fighter wins 43% of Hard fights at Tier III, where it won 50%, and 69% at Tier V, the same as before.

`python3 tools/combat-sim/builds.py styles` runs it with the limits. Set `ARMOUR_LIMIT=off` in front for no limits, or `ARMOUR_LIMIT=most` for everyone at their limit.

## Weak links in the Art of Cutting

Ethan asked which nodes of [The Art of Cutting](styles.md#the-art-of-cutting) didn't pull their weight. *Cut Before the Bow* was the clearest. A Tier III character starts with 2 Flame and a foe of that Tier has Guard 5, so its Strike could rarely be paid for without *Through the Guard*. Now that Strike ignores Guard.

**Method.** The first full party from [Simulated playtest](simulated-playtest.md) against the nine sample encounters of Tiers III to V, 1,200 fights each. Its Cutter has the node or doesn't. The numbers are the chance to win.

| Cut Before the Bow | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- |
| Not taken | 94% | 94% | 100% |
| Before | 94% | 91% | 100% |
| Now | 96% | 92% | 100% |

- **It's worth its slot at Tier III now, and not too strong.** At Tier IV the party still wins slightly less often with it, because the first turn loses an action.
- **Not measured:** *Unhurried Feet*, *Find the Seam*, *Cut the Thread*, *Unravel* and *Cut Between Moments*. The mock fights don't play them.

### Second pass on the Art of Cutting

Three more parts of the tree were stronger on paper than in a fight. *Through the Guard* now deals +2 damage, *Return to the Scabbard* costs the free move instead of an action, and *Sever Fate* lets a Declared Strike land a gambit once a fight. *Find the Seam* went from a passive to a free ability, because you choose when to use it and on whom.

- ***Through the Guard* is worth taking now.** With it, the party of the table above wins 0.7 points more often at Tiers III and IV. Before, it made no difference.
- ***Return to the Scabbard* still barely shows,** at 0.1 points. That's within the error of the test.
- **The style keeps its place.** In a party with three other styles, the Art of Cutting gives +24 points before and after, and Ki Rata still leads it with +31.
- **Not measured:** the new *Sever Fate* and *Find the Seam*. The mock fights don't play Severance.

### Draw and Cut, The Line and Through the Guard

Ethan changed the sword arts in several places:

- The Cutter's [*Draw and Cut*](disciplines.md#cutter) works once, and then the blade has to go back in its sheath, which costs an action.
- *Blade at Rest* is a plain +1 boon on the first Strike of the fight.
- *Clean Line* builds stacks of *The Line* with each Press on the same foe, and the next Bladed Strike spends them. *Ahead of the Blade* gives two stacks a Press instead of doubling the damage.
- *Through the Guard* works once against each foe, not once a fight.
- *Guard Means Nothing* makes it Guard − 3, instead of giving a second use.
- *Return to the Scabbard* costs an action again and gives 2 Flame. It resets your first Strike, but no longer your first attack or *Through the Guard*.
- *Half-Step*'s free move can't be answered by an interrupt.
- *Already Gone* is new. It makes *Afterimage* a passive that works once a round.
- *Sheathe After the Clash* is gone.
- *One Step, One Cut* is an extra free move before a Strike, once a fight, instead of a Strike that reaches Medium. The mock fights play neither version, so the numbers below don't include it.
- *The Life Cut* gives 4 Flame and Strikes that can't miss on your last turn, instead of Declared Strikes without a weapon.

**The style is a little stronger, and passes Ki Rata at Tier V.** One fighter of the style with three of other styles, 4,000 fights a cell. The numbers are the points gained over a fighter with no style, and the error is about 1.

| Style | Tier III | Tier V |
| --- | --- | --- |
| The Art of Cutting, before | +23 | +26 |
| The Art of Cutting, now | +23 | +28 |
| Ki Rata, now | +36 | +27 |

*The Life Cut* makes the difference at Tier V. Without its new text the style stood at +26 there.

### Imperceptible can be clashed

*Imperceptible* used to stop every interrupt on your turn. Since 30 December 2026 a foe can still answer with a clash of wills, at Ethan's request. With every cut played at Tier V, in a party with one of each style, the Art of Cutting gives +20.2 points instead of +20.7 (8,000 fights a cell). The clash is the only interrupt the test's foes use, so what's left of the passive isn't measured: foes that step in front of a friend, call the blow, or Press you when you miss or walk past.

**The Cutter got weaker.** The four Edge Disciplines took turns in the same seat of both parties, in every Hard and Deadly encounter, 300 fights each. The numbers are the chance to win.

| Edge Discipline | Before | Now |
| --- | --- | --- |
| The Hunter | 92% | 92% |
| Duellist | 89% | 89% |
| Shadeside Knife | 83% | 84% |
| Cutter | 84% | 81% |

- The loss comes from *Draw and Cut*, and it's largest at Tiers II to IV, at 3 to 6 points.
- The plain sheathe is rarely worth an action in the mock fights. A Press and a Strike cost the same two actions as a sheathe and a *Draw and Cut*, so the computer only sheathes when it has nothing better to do.
- *Return to the Scabbard* is worth its action now, because it gives as much Flame as the Press it replaces. The computer uses it far more often than the plain sheathe, but the Cutter still wins 81%.
- *Already Gone* is safe but modest. For a Cutter who has *Afterimage* and *The Shade Cuts*, it adds 0.2 points or less in the Hard and Deadly fights of Tiers III to V, 1,200 fights each. *The Shade Cuts* adds 3 to 5 at Tiers III and IV. The mock fights don't count what moving out of reach is worth.

### Cut the Thread takes Flame

*Cut the Thread* used to end one thing the target relied on, and most foes had nothing to end. Ethan changed it: the target loses 2 Flame, and nothing else. *Unravel* makes that 4, and *Cut Between Moments* takes 1 Flame from a foe at Close.

The Cutter of the templates party played every Hard and Deadly encounter with and without it, 1,200 fights each. The numbers are the chance to win.

| Tier | Without | With *Cut the Thread* | With *Unravel* too |
| --- | --- | --- | --- |
| II | 93% | 93% | 93% |
| III | 90% | 88% | 89% |
| IV | 86% | 82% | 83% |

So 4 Flame isn't too much. It costs your Strike for the turn, and the mock Cutter uses it on elites and Legends whenever it can't reach their Guard, when a Feint for an ally or saving the Flame is often better. *Cut Between Moments* isn't in the mock fights.

### Bladeless Cut reaches Long

The capstone used to reach any foe in sight and let every Declared Strike ignore Guard. Ethan changed it: Bladed Strikes reach Long, each band past that costs 1 Flame, and Guard counts again.

Losing the free pass through Guard barely matters. In the three Tier V fights, 1,600 runs each, the party with the Cutter won 99% to 100% before and after, with the same HP left. The mock fights don't use the new reach, so it isn't measured.

## Bigger budgets

**The foes here had no moves**, by accident, so these budgets played harder than this section says. They have been lowered: see [Smaller budgets](#smaller-budgets).

Ethan set [targets](foes.md#building-a-fight) for how hard each kind of fight should be. Measured against them, every fight was about one step too easy, so the budgets went up and the foes' own numbers stayed as they were.

**Method.** The two full parties from [Simulated playtest](simulated-playtest.md), with their abilities. First against random line-ups at every Tier that spent an exact number of points (up to 400 line-ups for each number, 12 fights each), then against the 15 [sample encounters](compendium/encounters.md), 800 fights each.

| Four characters | Old points | New points | Won, target | Won, random line-ups | HP left, target | HP left, random line-ups |
| --- | --- | --- | --- | --- | --- | --- |
| Easy | 3 | 4 | 100% | 100% | 75–100% | 74% |
| Standard | 4 | 6 | 95% | 95% | 50–75% | 55% |
| Hard | 6 | 7 | 80% | 84% | 25–50% | 47% |
| Deadly | 7 | 8 | 70% | 68% | 0–25% | 40% |

| Sample encounters | Won before | Won now | HP left before | HP left now |
| --- | --- | --- | --- | --- |
| Standard | 100% | 99% | 83% | 60% |
| Hard | 96% | 88% | 52% | 39% |
| Deadly | 90% | 74% | 41% | 32% |

- **Other party sizes have their own numbers.** One flat bonus doesn't fit them all. At their new budgets, two, three and five characters win Standard fights 95 to 98% of the time, Hard ones 74 to 85% and Deadly ones 64 to 65%.
- **Deadly fights leave more HP than the target.** A fight this party wins 70% of the time leaves it about 30%. Pushing HP below 25% drops the wins to about half.
- **Points don't measure every Tier the same.** At the same budget Tier I and Tier V parties win more, and Tier IV parties less: at 8 points, 85% and 73% against 56%.
- **The new fights need a rested party.** `adventure.py` links six fights: Standard, Hard, Standard, a long rest, then Standard, Hard and Deadly. The party won the last one 80% of the time with the old fights and 16% with the new ones, and lost a hero in 74% of adventures instead of 9% (250 adventures each). With a long rest after every fight it's 70%. Each old fight was worth about what the next step down is now, so [Foes and encounters](foes.md#building-a-fight) says to go one step lower when fights share a rest.
- **A Legend alone is now a Standard fight.** Every Legend of Tiers III to V was beaten 96 to 100% of the time, with about half the party's HP left.

`python3 tools/combat-sim/table.py targets` runs the sample encounters.

## Foes roll more dice

A foe used to add three times its Tier to every Strike that hit. A Butchers' Guild legion's wager of 5 rolled 1d6 + 2 and then added 12, so the roll hardly mattered. Ethan asked for a better way to make foes dangerous that doesn't depend on the party, and picked more dice from these options: a foe rolls **2d6 for every 3 Flame** and starts with **1 more Flame**, and the extra damage is gone.

**Method.** The 15 [sample encounters](compendium/encounters.md) with both full parties, 400 fights each. *Average hit* is the damage as a share of the hero's full HP, and *huge hits* are those that deal three quarters of it or more.

| Foes | Standard won | Hard won | Deadly won | Average hit | Huge hits |
| --- | --- | --- | --- | --- | --- |
| Target | 95% | 80% | 70% | | |
| Before: + 3 × Tier damage | 98% | 79% | 66% | 66% | 40% |
| 2d6 for every 3 Flame, 1 more Flame (picked, then [taken back](#same-dice-bonus-damage)) | 99% | 83% | 71% | 57% | 26% |
| 3 more Flame each turn | 97% | 81% | 65% | 43% | 9% |
| + 2 × Tier damage, and each hit leaves a status | 99% | 80% | 68% | 56% | 24% |
| + Tier damage, and big blows readied a turn ahead | 97% | 77% | 71% | 101% | 56% |

- **The wager matters now.** About three quarters of a foe's damage comes from its Flame, up from a third.
- **Taking Flame off foes is worth more.** Stripping 3 Flame a round lifts wins in Hard and Deadly fights by 9 points, up from 8.
- **More Flame each turn** kept foes close to 10 Flame, so Guard and stripping Flame mattered less, and in play mode it was much too hard.
- **Statuses alone can't carry it.** With less than + 2 × Tier damage the fights got easy.
- **The big blows may be judged unfairly.** The mock heroes don't get out of the way of a blow they can see coming.

**After Iron's Armor bonus fell to 1.** The table was measured with Iron's old bonus of 2. With 1, and the reworked Belligerent Knight, parties win 98%, 78% and 65% with the new dice, against 98%, 75% and 62% with the old extra damage. So more dice is still a little easier than before, and Deadly is now 5 points under its target.

`python3 tools/combat-sim/threat.py` runs the options.

### Same dice, bonus damage

Ethan took more dice back the same day: foes shouldn't have a better way to turn Flame into damage than heroes do. So a foe rolls **1d6 for every 3 Flame**, like everyone else, and starts with the Flame it had before. Its Strikes get bonus damage again, **twice its Tier** instead of three times, printed in its stat block.

| Foes, with Iron's Armor bonus at 1 | Standard won | Hard won | Deadly won |
| --- | --- | --- | --- |
| Target | 95% | 80% | 70% |
| + 3 × Tier damage | 98% | 75% | 62% |
| 2d6 for every 3 Flame, 1 more Flame | 98% | 78% | 65% |
| **Now: + 2 × Tier damage** | 99% | 82% | 72% |

The number will be set for good once the changes to the Disciplines are done. `python3 tools/foe_damage.py` changes it everywhere at once.

## Feint takes the Press

A Feint used to take your Strike for the turn, so on your own you could open a foe and never use it. Ethan changed it: a Feint takes your **Press**, and Exposed lasts **a round** instead of ending with your side's next turn. The two full parties played the [sample encounters](compendium/encounters.md), 600 to 800 fights each.

| When the mock heroes Feint | Hard | Deadly |
| --- | --- | --- |
| Before the change | 87% | 77% |
| Never | 87% | 78% |
| When a Press wouldn't pay for a Strike, and the Strike it opens should drop the foe | 87% | 78% |
| Whenever a Press wouldn't pay for a Strike | 87% | 74% |
| Also to open a foe for an ally | 86% | 68% |
| Also whenever the foe is of a higher Tier | 85% | 72% |

- **It isn't too strong.** You pay 2 Flame, give up the 2 Flame of a Press and can miss, so the Strike that follows is a small one. A Feint is for finishing a foe you couldn't otherwise reach, or for getting past Scale.
- **For your own Strike, it matters from Guard 7 up** (6 if your Feint costs 1). With less Guard than that, anyone with the Flame to Feint and Strike could Press and Strike instead, for 4 more Flame.
- **Feint Master** Dazes each foe once, not every time. With both talents and the mastery, the Duellist wins 73%, the same as without it (Hard and Deadly fights of every Tier, 400 each). Dazing on every Feint wouldn't have locked fights down: a Duellist who went for it each time won less often, because it cost them the Press.

`TUNE=feint=strike,exposed=turn` in `table.py` plays the old rule, and `feint_when` picks when heroes Feint.

## The Belligerent Knight without Flame

*Fed by Wounds* used to give 2 Flame each time a Strike damaged the Knight, on top of *Heroics*, then 3 Flame and 1 Halo from Tier II. Ethan changed it (December 2026) so there is no Flame to track:

| Part | Before | Now |
| --- | --- | --- |
| *Fed by Wounds* | 2 Flame when a Strike damages you, 3 Flame and 1 Halo from rung 2 | +Tier damage on your Strikes while you're bloodied |
| *Battle Trance* | +2 damage, then +3 from rung 3 and +1 more with a Wound | +2 damage, at every Tier |
| *Heaven-Reaching Blow* | Dazed every foe of a lower Tier if it defeated its target | Only the Strike, and it ignores Armor but not Guard |
| *Blood for Blood*, talent B | +1 damage while bloodied | You can't be Prone while bloodied |
| *Bloody Charge* | Rush, then Strike the same foe with +1 damage, wagering your Tier + 2 at most unless bloodied | Take your Tier in damage, then move up to one band and Strike for that much extra |
| *Bloody Charge*, talent A | The Rush moves one extra band | Move up to two bands |
| *Bloody Charge*, talent B | +2 damage if you're bloodied | +1 boon on the Strike if you're bloodied |
| *Roar* | 1 Flame, foes within Short. Talent A: no Flame. Talent B: allies within Short gain 1 vigor each. Mastery: foes of a lower Tier are also Dazed | 2 Flame, foes at Close. Talent A: 1 Flame. Talent B: foes within Short. Mastery: foes affected also have −1 Guard |
| *Grit Teeth* | 1 Flame, none with talent A | 2 Flame, 1 with talent A |
| *Belligerent Oath* | 1 Flame, or none with a talent. +2 damage on Strikes against the named foe. Mastery: it's Vulnerable | 2 Flame, or 1 with talent A. The same +2, and −1 damage on Strikes against other foes. Mastery: it's Vulnerable to you |
| *Shrug It Off* | Once a fight, end a status on yourself at the start of your turn | When you become bloodied, end every status on yourself |
| *Headlong* | Withdraw never costs you an action. Talent A: foes must spend 2 actions to Withdraw from you | Once a round, follow a foe at Close that moves away |
| *Knight's Fury* | No Flame | 1 Flame |
| *Knight's Fury*, mastery | A Strike after the two Presses, in the same action | Three Presses instead of two while bloodied |

Before the last three trims, the Belligerent Knight won 82% of Hard and Deadly fights, above the 75% target (give or take 5). *Knight's Fury* cost no Flame, *Blood for Blood*'s talent A gave +1 Guard and *Heaven-Reaching Blow* ignored Guard as well. With the trims it wins 79%, in both parties and with 1,500 fights an encounter. Other picks of abilities win 78% to 79%.

What each ability adds to a Knight with no other abilities, with one talent and before the trims, in points: *Knight's Fury* 4.1, *Blood for Blood* 3.7, *Roar* 2.8, *Belligerent Oath* 2.5, *Bloody Charge* 2.4, *Shrug It Off* 2.0 and *Grit Teeth* 1.2. *Headlong* isn't judged, because the simulated foes almost never move away.

The custom party's own Knight now plays all of this too, which makes that party stronger: it wins 70% of these fights. So the four Edge Disciplines, measured in both parties, read 80% to 81% where they read 76% to 77% before, though none of their rules changed. Every other result on this page with a Belligerent Knight in the party is from before this. `TUNE=knight=flame,charge=rush` in `table.py` plays the old rules.

## Statuses that came too easily

Dazed takes away half a foe's turn, and Stunned all of it. Some abilities gave them for nothing, every turn, and since a [Press can't miss](#a-press-without-a-roll) the ones on a Press always landed. December 2026: Sealed, Dazed and Stunned cost Flame or work once a fight on each foe, and Immobile needs a cost or a limit. That changed 23 abilities, talents and masteries. The Art wasn't touched.

| What changed | Which |
| --- | --- |
| Once a fight on each foe | The masteries of *Collide*, *Mark the Throat*, *Trap* and *Dazzle*, *Bottle to the Head*, *Kick the Head Off*, *Crack Bone*, *Skull Bell*, *Meridian Map*, *Skull Like a Cartwheel*, *Toad Glands*, *Choke on It*, and the Stun of *Paralysing Dose* (even for a Viper) and *Silent Voice* |
| Costs Flame | *Cleave Bone* (2), *Crushing Weight* (3), *Burning Finger* (1), *Stone Brow* (1 for Immobile) and the Spider clan's Tier V (1 for Immobile). *Stone Brow* and *Crack Bone* have since been [changed](#head-of-john-tidied) and give no status |
| Something else | *Make an Example*'s talent Dazes in place of the Flame. *Point of Pain* gives Dazed in place of Immobile, not both. *Mockery*'s mastery Dazes only the target. *Cripple the Leg* holds until the foe spends an action |

What each style adds to a mixed party's chance to win, for one fighter of it with three of other styles, at Tiers III and V (4,000 fights a cell, give or take about 1):

| Style | Before | Now |
| --- | --- | --- |
| Medicine Palm, sworn doctor | +16.2 | +9.1 |
| Pattram Sword Hand, cleaving | +17.4 | +13.7 |
| Empty Palms | +17.0 | +15.3 |

Head of John, Leisure Kicks, the Shadow Arts, Murderous Blade and the other two doctors moved by less than 2 points, which is mostly noise. The sworn doctor loses most because *Point of Pain* was two of the three statuses that put a foe to sleep, on one Press.

On the [Discipline win-rate test](#the-discipline-win-rate-test) the twelve Iron, Edge and Breath Disciplines win about 2 points less than before (25,600 fights each, give or take 0.5):

| Discipline | Before | Now |
| --- | --- | --- |
| Wall of Throne | 86.5% | 83.0% |
| The Boss | 85.5% | 82.8% |
| Juggernaut | 82.0% | 80.1% |
| Belligerent Knight | 81.8% | 81.8% |
| Cutter | 89.0% | 87.5% |
| Duellist | 88.7% | 87.0% |
| Shadeside Knife | 87.9% | 86.5% |
| The Hunter | 87.9% | 85.8% |
| Iron Monk | 85.7% | 83.3% |
| The Master | 85.4% | 83.5% |
| Halo-Bearer | 84.5% | 82.2% |
| Atru Mystic | 83.8% | 82.2% |

Even Disciplines with no change of their own lose a point or two, because the trees in their party changed. This was measured before the Wall's new *Arrest*.

These fights leave out *Dazzle*'s and *Mockery*'s masteries, the talent of *Make an Example*, *Skull Bell*, *Stone Brow*, *Meridian Map*, *Silent Voice*, *Crushing Weight*, *Toad Glands*, *Cripple the Leg*, *Skull Like a Cartwheel* and the Spider's Tier V, so those changes are only checked in play mode.

`STATUS=always python3 tools/combat-sim/builds.py styles` plays the trees by the old rules, and `TUNE=collide_daze=always,edge_daze=always,bottle_daze=always,tree_statuses=free` does it in `table.py`.

## All sixteen level, without trees

All sixteen Disciplines, the Art's included, now win about the same number of fights without a martial tree or spells to help, in a party and alone (December 2026). `python3 tools/combat-sim/level.py` runs the test: Hard and Deadly fights at every Tier, 10,240 for each number, give or take 0.7.

| Path | Discipline | Party, before | Party, now | Alone, before | Alone, now |
| --- | --- | --- | --- | --- | --- |
| Iron | Juggernaut | 81.8 | **80.1** | 69.8 | **76.8** |
| Iron | The Boss | 79.1 | **77.0** | 78.3 | **78.3** |
| Iron | Wall of Throne | 81.6 | **76.9** | 87.0 | **78.3** |
| Iron | Belligerent Knight | 77.1 | **75.8** | 78.7 | **78.7** |
| Edge | Cutter | 78.3 | **77.3** | 76.8 | **76.7** |
| Edge | Duellist | 76.3 | **76.6** | 77.6 | **77.6** |
| Edge | Shadeside Knife | 76.3 | **75.9** | 76.9 | **76.9** |
| Edge | The Hunter | 75.3 | **75.5** | 74.8 | **77.9** |
| Breath | Atru Mystic | 81.2 | **79.5** | 75.4 | **75.4** |
| Breath | Halo-Bearer | 81.7 | **79.4** | 76.3 | **76.3** |
| Breath | The Master | 81.7 | **79.3** | 75.8 | **75.8** |
| Breath | Iron Monk | 80.1 | **78.3** | 73.7 | **75.4** |
| Art | Word-Smith | 77.5 | **77.5** | 76.7 | **76.4** |
| Art | The Refined | 73.6 | **76.6** | 63.9 | **77.5** |
| Art | Red Hand | 73.7 | **76.3** | 69.0 | **75.7** |
| Art | White Hand | 70.6 | **75.4** | 62.7 | **78.6** |
| | *Best to worst* | 11.2 | **4.8** | 24.3 | **3.3** |

In a party, the other three are drawn from all sixteen Disciplines. Foes are a little tougher or weaker at each Tier here, so that every Tier is won about three times in four and shows its differences. The *now* party fights have tougher foes than the *before* ones, so compare within a column.

**Foes of every kind.** The ten older Hard and Deadly sample fights hold 40 foes: 15 damage dealers, 8 movers, 6 leaders, 5 tanks, 5 that hand out statuses and only 1 that shoots. That could have flattered some Disciplines, so this test draws a foe's role first and then a foe from the whole [compendium](compendium/index.md): about 18% each of brutes, defenders, artillery, controllers and skirmishers, and 9% leaders. Seven new foes fill the roles that had few: the dead-letter carrier, Patkun sharper, Fragrant Flower guard, Holy Ledger auditors, Golden Army gun line, Celestial bowmen and Court bailiffs. Sorted by the roles they faced, a party's Disciplines stay within about 2 points of their overall place, so no kind of foe inflates one of them there. Alone it matters more, up to about 5 points: the Juggernaut does best against foes that shoot or move, and worst against damage dealers.

**What changed**

| Discipline | Change | Why |
| --- | --- | --- |
| All four Art | You can spend Will on any Strike. Talents that gave this do something else now | A plain Strike had nothing from the Path |
| White Hand | *Imperceptible Speed* gives +2 Defense. *Blink Strike* and *Space Cut* deal half your Tier more. *Shade Left Behind* curses two attacks a round. *Slow Time* Dazes each foe once a fight | The weakest of all, 14 points behind alone |
| Red Hand | *Paper Soldiers* costs 2 Flame, not 3. *Turn to Salt* Weakens each foe once a fight. Two talents that made foes Immobile cost 1 Flame or work once on each foe | Weak alone at low Tiers |
| Word-Smith | *BURN* costs 3 Flame, or 2 with its talent | It gets Will without a talent now |
| The Refined | *Lovely Lie* covers you and allies at Close, and Short with its talent. *Writhing Shadow* Dazes each foe once a fight | Will put it ahead in parties |
| Wall of Throne | *Shield of the Law* Presses a Guilty foe only when its attack misses | 9 points ahead alone |
| Juggernaut | *Unstoppable* gives its vigor once a turn, for a Rush, a push or a drop. *Trample* pushes, and only its mastery hurts. *Wrecking Ball* costs 4 Flame | Weak alone, strong in a party, and it dealt more damage than most of Edge |
| The Hunter | The beast moves two bands, not one. *Pack Tactics* gives +2 damage, not +1, and +3 with its mastery | A little behind alone and in a party |
| Iron Monk | *Iron Body* also gives 1 HP per Tier | A little behind alone |

The Cutter, Duellist, Shadeside Knife, Belligerent Knight, Boss, Halo-Bearer, Atru Mystic and Master didn't change.

**Who does what.** In these party fights the Cutter deals 33% of its party's damage, the Word-Smith 31%, the Shadeside Knife and the Juggernaut 30%, the Hunter 28% and the Duellist 27%. Edge averages 30% and Iron 24%.

**Mistakes in the test, fixed.** Only Breath characters and the Wall ever Rescued a fallen ally, though anyone can, which made them look better in a party. A status put on a foe during its own turn ended at once, when it should last until the end of its next turn. And the Red Hand's mastered *Stone Fist* hit two foes at half damage, where one Strike does as much.

**What's left.** The Boss ([since changed](#the-bosss-crew-grows-as-4-tier)) and the Word-Smith are weaker at Tiers IV and V than at I, and the Refined is stronger ([both since changed](#three-disciplines-evened-out-across-the-tiers)). The martial trees aren't leveled again yet: with trees and spells the Disciplines are about 6 points apart in a party and 10 alone, on a small run of 1,280 fights each. That comes next, then the foes. The fights don't play *Quicksand*, *Trample*'s push, *Slow Time*'s longer reach or most talents that work outside a fight.

`level.py try 'setting=value' Discipline` tries a rule on one Discipline, `level.py roles` sorts the wins by the foes' roles, and `level.py foes` counts the roles. The rules before this one are `TUNE=rescue=breath,fist_burst=2,art_will=,white_def=0,pack_dmg=1,white_shades=1,cut_tier=,cut_talents=False,writhe=always,slow_daze=always,salt_weak=always,paper_cost=3,burn_cost=2,lovely_allies=True,law_shield=bash,way_vigor=0,unst_vigor=3,trample=rush,wreck_cost=3,beast_move=1,body_hp=0`.

## The Boss's crew grows as 4 + Tier

The Boss won 85% of party fights at Tier I but only 70% and 72% at Tiers IV and V, because the crew stayed at five while the foes kept growing. *The Crew* is now 4 + Tier lackeys: five at Tier I, nine at Tier V (December 2026). `level.py`, 10,240 fights for each number, give or take 0.8, no trees:

| The Boss's crew | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before: five, threshold Tier + 2 | 77.0 | 85, 80, 78, 70, 72 | 78.3 | 83, 80, 77, 73, 79 |
| 4 + Tier, threshold Tier + 2 | 82.0 | 85, 83, 84, 78, 80 | 85.2 | 83, 84, 85, 85, 90 |
| **4 + Tier, threshold Tier, at least 3** | **78.3** | 85, 80, 78, 73, 75 | **79.7** | 83, 79, 76, 76, 85 |

- **The bigger crew needed a price.** With the old threshold the Boss won more than every other Discipline, by 2 points in a party and 6 alone. The crew's worth is the hits it soaks, so its threshold pays: each lackey is as easy to drop as before at Tier I, and easier from Tier II.
- **Other prices did little.** Tried with a threshold of Tier + 1: a dearer *Meat Shield*, a weaker *Rally*, a weaker Signature, less Defense, Guard or damage for the crew, and no boon for a big mob each took less than 1 point. Fewer lackeys Pressing with *Get Him!* did nothing.
- **Alone the Boss is now the highest,** by about 1 point. A threshold of Tier, at least 2, brings that to 77.0, but drops Tier II to 70%.
- With trees and spells (a small run, 1,280 fights each): 90.2 in a party and 86.2 alone, from 88.4 and 83.5.
- The rules never gave the lackeys' numbers. They do now, as play mode and these fights always had them: Tier I *Guild thugs* with no bonus to hit and Damage 1.

The rule before is `TUNE=crew_size=5,crew_thr=tier`. *Lieutenant* isn't simulated here; in play mode it still takes the place of one lackey.

## Three Disciplines evened out across the Tiers

The Word-Smith, the Refined and the Master won about as often as the others overall, but not at every Tier: the Word-Smith faded, the Refined started slowly and then ran away, and the Master jumped at Tier V (December 2026). `level.py`, 10,240 fights for each number, give or take 0.8, no trees:

| Discipline | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Word-Smith, before | 77.7 | 82, 78, 77, 74, 77 | 76.6 | 80, 84, 79, 67, 73 |
| **Word-Smith, now** | **77.9** | 80, 77, 79, 75, 78 | **77.7** | 77, 82, 80, 73, 77 |
| The Refined, before | 76.8 | 77, 71, 74, 78, 85 | 77.5 | 70, 72, 76, 77, 92 |
| **The Refined, now** | **76.3** | 79, 73, 74, 73, 81 | **77.6** | 78, 75, 77, 71, 87 |
| The Master, before | 79.6 | 79, 78, 79, 77, 85 | 75.8 | 72, 76, 75, 73, 83 |
| **The Master, now** | **78.2** | 79, 79, 79, 76, 79 | **75.7** | 72, 76, 75, 73, 82 |
| *All sixteen, now* | *77.3* | *79, 77, 78, 75, 78* | *77.2* | *74, 76, 79, 75, 83* |

Compare each Tier with the last row, because some Tiers are easier for everyone.

| Discipline | Change | Why |
| --- | --- | --- |
| Word-Smith | A Word adds Will or the Word-Smith's Tier, whichever is higher, and it then drops to 1, not to half | A Will of up to 6 is a lot at Tier I and little at Tier V |
| Word-Smith | Dropping a foe raises Will by their Tier. It used to go straight to 6 | It gave the most at low Tiers, where foes fall fastest |
| The Refined | *Platinum Silk* deals +2 damage | A flat bonus helps most at Tier I |
| The Refined | *Double*'s Talent A drains 2 Flame. It used to summon two doubles | *Double* was the strongest ability by far: worth about 20 points alone at Tier V |
| The Refined | *Lovely Lie*'s mastery no longer makes it free | It was worth about 5 points in parties, and only from Tier IV |
| The Master | *Dragon Swallows the Mountain* costs 2 Flame and gives none | It was worth about 9 points in a Tier V party, and nearly nothing alone |

- **What's left.** Alone, the Word-Smith is still 6 points ahead at Tier II and 6 behind at Tier V (8 and 12 before), and the Refined is 4 behind at Tier IV and 4 ahead at Tier V. More damage at Tier V would put the Word-Smith ahead in parties, so the rest would have to come from protection. [The Word-Smith has since changed](#the-boss-the-red-hand-and-the-word-smith-smoothed-from-tier-to-tier).
- **The Master's jump was partly the test's.** Its builds take *Dragon Swallows the Mountain* last, so only Tier V characters have it. One who takes it earlier would have had the same edge sooner.
- **The test played too little of the Word-Smith.** It left out *Hoarse*, *Ringing Voice* and *Echo* without its talent, and gave no mastery, so a Tier V Word-Smith held one ability fewer than the others. They're in now, which was worth a point or less.
- **With trees and spells** (a small run, 1,280 fights each) the sixteen are 7 points apart in a party and 10 alone.
- **Tried and dropped:** a Word that adds the whole Will and the Tier (82 in a party, 84 alone); *BURN* for 4 Flame; *Lovely Lie* or *Double* for 2 Flame, which hurt the Refined's start; *Swat Flies*' mastery twice a fight, which changed nothing.

The rules before are `TUNE=words=half,words_reset=max,silk_dmg=0,double_a=two,lie_mastery=both,dragon_cost=0`.

## Sworn Ground replaces Oath of Service

*Oath of Service* gave the Wall of Throne +1 Defense at a place named as the fight began. *Sworn Ground* takes its place (December 2026): the hex can't have a foe in it, everything works only while the Wall is there, and foes that walk up to it become Guilty. `level.py`, 10,240 fights for each number, give or take 0.8, no trees:

| The Wall of Throne | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| *Oath of Service* (before) | 77.1 | 80, 76, 77, 74, 78 | 78.3 | 75, 75, 79, 75, 88 |
| ***Sworn Ground*** | **76.3** | 79, 75, 76, 75, 77 | **77.2** | 74, 74, 79, 73, 86 |
| *Sworn Ground*, and the Wall never waits on it | 76.2 | 79, 75, 76, 73, 77 | 77.3 | 75, 74, 77, 74, 86 |

The Wall stays level. In a smaller run of all sixteen (2,560 fights each, give or take 1.6) it wins 77.2 in a party, where the average is 77.8, and 77.9 alone, where the average is 77.3.

What it's worth to a Wall that always holds it (5,120 fights, give or take 1.1), and next to *Recite the Law*, which also makes foes Guilty early:

| | Party | Alone |
| --- | --- | --- |
| Held and never used | 76.4 | 75.9 |
| No talent | 75.8 | 76.3 |
| Talent A, +1 Defense there | 76.0 | 77.0 |
| Talent B, a new hex | 75.8 | 76.3 |
| *Oath of Service*, no talent | 77.4 | 77.1 |

| | Party | Alone |
| --- | --- | --- |
| Neither ability | 74.2 | 73.0 |
| Only *Sworn Ground* | 75.4 | 73.6 |
| Only *Recite the Law* | 75.9 | 74.4 |
| Both | 75.7 | 73.6 |

- **On its own it adds about nothing here.** Every difference in the first of these two tables is within the noise of the run or close to it. Waiting on the ground makes about two foes Guilty in a party fight and one alone, but the Wall gives up its first turn's attacks for that. If the Wall walks on to the foes, almost nobody comes to its ground.
- **It overlaps with *Recite the Law*.** Either one helps a Wall that has neither. Together they do no better than *Recite the Law* alone.
- **How the fights play it.** The Wall names the free band next to the foes, goes there, and in round 1 gets Ready and Guards Up if a melee foe can reach it. With Talent B it names the band it stands in, from round 2, once no foe is there.
- **What the fights can't show.** They have one line of bands and no map, so choosing the hex means nothing in them: a doorway, a bridge, an ambush, or ground beside an ally. Foes always walk up to the Wall, where a person would play them to go around. Being pushed off the ground is rare too.

`TUNE=ground=False` goes back.

## Wrecking Ball deals only the damage bonus

Each foe *Wrecking Ball* hits now takes only the Juggernaut's damage bonus, plus the push (December 2026). Before, it took half a Strike's damage, so a bigger wager hit harder. The wager only has to meet Guard now, and the Juggernaut keeps the rest of its Flame. It still costs 4 Flame, and Talent B still adds the Tier to one foe.

| `level.py`, 10,240 fights, no trees | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before: half a Strike's damage | 80.2 | 83, 79, 79, 79, 80 | 76.8 | 73, 76, 80, 78, 78 |
| **Now: the damage bonus** | **80.0** | 83, 79, 79, 78, 81 | **76.2** | 73, 76, 79, 75, 78 |

- **It hits about a third less hard at Tiers III and IV,** where it was strongest: 7 damage to a single foe became 5 at Tier IV. At Tiers I and II, half a Strike was no more than the damage bonus, so nothing changes there.
- **The Juggernaut's share of a party's damage hardly moves** (31%). Most of what *Wrecking Ball* does in these fights is to mobs, and an area always takes at least one extra body from a mob, however little damage it deals.

`TUNE=wreck_dmg=half` goes back.

The four Iron Disciplines in the same fights, with this change:

| | Party: damage share | Falls | HP lost a round | Alone: damage a round | Falls | HP lost a round | Bands moved a turn, party |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wall of Throne | 22% | 50% | 6.1 | 7.6 | 22% | 3.6 | 0.6 |
| Belligerent Knight | 24% | 59% | 7.9 | 10.2 | 21% | 5.5 | 0.8 |
| Juggernaut | 31% | 43% | 5.8 | 8.8 | 24% | 3.9 | 0.9 |
| The Boss | 22% | 52% | 6.6 | 8.8 | 20% | 3.5 | 0.7 |

*Falls* is how many fights in a hundred it goes down in. HP lost leaves out what vigor soaked.

## Each Iron Discipline gets its role

The Wall of Throne should be the hardest to bring down, the Belligerent Knight should deal the most damage and take the most, and the Juggernaut should lead on movement and area attacks but not on damage or toughness. In parties the Juggernaut led on both (December 2026). What changed, on top of [*Wrecking Ball*](#wrecking-ball-deals-only-the-damage-bonus):

- **Knight, *Fed by Wounds*:** twice your Tier in extra damage while bloodied (before: your Tier), and Armor equal to half your Tier, rounded up (before: your Tier). *Battle Trance* still counts as bloodied.
- **Wall, *Tenets*:** Guilty foes deal your Tier less damage to you (before: half your Tier, rounded up).
- **Wall, to pay for it:** *Judgment* and *Plant the Staff* deal half your Tier, rounded up (before: your Tier).
- **Juggernaut, *Earthshaker*:** it goes off only when you push a foe (before: also when your Strike hit).

`level.py` fights, 10,240 for each number, no trees. *Falls* is how many fights in a hundred the character goes down in:

| Party | Wins | Damage share | Falls | HP lost a round |
| --- | --- | --- | --- | --- |
| Wall of Throne | 76.2 to **78.2** | 22% to **22%** | 50 to **46** | 6.1 to **5.5** |
| Belligerent Knight | 74.9 to **75.2** | 24% to **26%** | 59 to **59** | 7.9 to **8.3** |
| Juggernaut | 80.0 to **77.3** | 31% to **28%** | 43 to **47** | 5.8 to **5.9** |
| The Boss (no change) | 77.5 to **77.0** | 22% to **22%** | 52 to **52** | 6.6 to **6.6** |

| Alone | Wins | Damage a round | Falls | HP lost a round |
| --- | --- | --- | --- | --- |
| Wall of Throne | 77.2 to **80.3** | 7.6 to **7.2** | 22 to **19** | 3.6 to **3.2** |
| Belligerent Knight | 78.7 to **81.1** | 10.2 to **11.4** | 21 to **19** | 5.5 to **5.7** |
| Juggernaut | 76.2 to **75.0** | 8.8 to **8.6** | 24 to **25** | 3.9 to **3.9** |
| The Boss (no change) | 79.7 to **79.7** | 8.8 to **8.8** | 20 to **20** | 3.5 to **3.5** |

- **The Wall and the Knight have their roles.** The Wall loses the least HP of the three, and the Knight loses the most and hits single foes the hardest: 5.7 damage a round to them in a party, against 5.3 for the Juggernaut and 4.3 for the Wall.
- **The Juggernaut still deals slightly more in total in a party,** because about a quarter of its damage is to several foes at once, mostly mobs. It also goes down less often than the Knight, and about as often as the Wall.
- **A deeper cut costs it too much alone.** *Unstoppable*'s vigor at twice the Tier, tried before the *Earthshaker* change, dropped it from 76% to about 73%.

`TUNE=fed_dmg=1,fed_armor=True,tenets_cut=half,judgment=tier,staff_hurt=T,jugg_shake_strike=True` goes back.

## Battle Trance starts at Halo 4

The Belligerent Knight's *Battle Trance* counts them as bloodied before they have lost much HP, and [their role](#each-iron-discipline-gets-its-role) made being bloodied worth more. It now starts at Halo 4, not 3 (December 2026). Everything the Knight gains still hangs on being bloodied, so there is only one thing to track.

`level.py` fights, 10,240 for each number, no trees:

| *Battle Trance* starts at | Party | Alone |
| --- | --- | --- |
| Halo 3 (before) | 75.2 | 81.1 |
| **Halo 4 (now)** | **74.5** | **79.6** |
| Halo 5 | 74.1 | 77.9 |
| Halo 6 | 73.9 | 77.1 |
| Never | 72.5 | 74.9 |

The level a Halo active starts at is a way to tune any Discipline without changing what it does. The others still start at Halo 3.

`TUNE=trance_halo=3` goes back.

## Earthshaker works on a lone foe

Alone, the Juggernaut was the weakest of the four Iron Disciplines, because *Earthshaker* needs a crowd and a solo fight has only two or three foes. Now a foe you push with no other foe at Close to it takes the damage itself (December 2026). It is still once a turn.

`level.py` fights, 10,240 for each number, no trees:

| | Party | Alone | Tiers I to V alone |
| --- | --- | --- | --- |
| Other foes only (before) | 77.3 | 75.0 | 73 / 75 / 77 / 73 / 77 |
| **The pushed foe if it's alone (now)** | **77.6** | **76.0** | 73 / 76 / 78 / 74 / 79 |

`TUNE=quake_lone=False` goes back.

## Plant the Staff only defends

Alone, the Wall of Throne was the strongest of the sixteen. *Plant the Staff* still takes a Strike at half damage, but the foe no longer takes damage back (before: half your Tier, rounded up; December 2026).

`level.py` fights, 10,240 for each number, no trees. *Falls* is how many fights in a hundred the Wall goes down in, and the damage and HP columns are for each round:

| | Wins | Damage | HP lost | Falls |
| --- | --- | --- | --- | --- |
| Party, before | 78.1 | 7.4 | 5.5 | 46 |
| **Party, now** | **77.1** | 6.8 | 5.5 | 47 |
| Alone, before | 80.3 | 7.2 | 3.2 | 19 |
| **Alone, now** | **78.5** | 6.8 | 3.2 | 20 |

The Wall is as tough as it was, and still loses the least HP of the four Iron Disciplines. Starting *Shield of the Law* at Halo 4 as well was tried and adds little: 76.6 in a party and 78.2 alone.

`TUNE=staff_hurt=half` goes back.

## The Boss, the Red Hand and the Word-Smith smoothed from Tier to Tier

These three won about as often as the others overall, but not at every Tier: the Boss started strong and faded in a party, and alone the Red Hand dipped at Tier II and jumped at Tier III, while the Word-Smith faded (December 2026). `level.py`, 10,240 fights for each number, give or take 0.8 overall and about 2 for a single Tier, no trees:

| Discipline | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| The Boss, before | 76.8 | 85, 79, 77, 71, 72 | 79.7 | 83, 79, 76, 76, 85 |
| **The Boss, now** | **77.2** | 81, 79, 79, 72, 75 | **80.1** | 78, 78, 79, 78, 87 |
| Red Hand, before | 75.9 | 78, 74, 80, 72, 75 | 75.7 | 69, 70, 84, 71, 85 |
| **Red Hand, now** | **77.8** | 79, 76, 80, 76, 78 | **77.6** | 71, 72, 84, 76, 84 |
| Word-Smith, before | 77.3 | 80, 77, 78, 75, 77 | 77.7 | 77, 82, 80, 73, 77 |
| **Word-Smith, now** | **77.2** | 78, 76, 79, 75, 78 | **78.5** | 76, 78, 81, 73, 84 |
| *All sixteen, now* | *77.1* | *78, 76, 78, 76, 78* | *77.4* | *73, 76, 79, 75, 84* |

Compare each Tier with the last row, because some Tiers are easier for everyone.

| Discipline | Change | Why |
| --- | --- | --- |
| The Boss | The crew's threshold is 1 + the Boss's Tier. It was the Tier, but at least 3 | Lackeys are easier to drop at Tier I and harder from Tier III. The crew is still 4 + Tier |
| The Boss | *Rally* costs 3 Flame. It was free | It pays for the tougher crew. *Rally* is the Boss's best ability alone, worth about 6 points at Tier IV |
| Red Hand | *Stone Fist* deals 2 more damage. It was half the Tier, rounded up | That was 1 at Tiers I and II, then doubled at Tier III |
| Red Hand | *Stone Fist*'s mastery gives the target full damage and every other foe at Close to it half. It gave them all half | The mastery made a Red Hand worse: without it they won 4 points more alone at Tier IV |
| Word-Smith | *Command Presence* adds half the Tier, rounded up, to clashes of wills. It was a boon | A flat bonus is worth most at low Tiers. It was worth about 10 points alone at Tier II and 3 at Tier V |
| Word-Smith | *Command Presence*'s Talent A gives 1 Halo for winning a clash. It was a second boon | Adding 1 more to the total instead was worth 5 points alone |

- **What's left.** The Boss is still 3 or 4 points behind in a party at Tiers IV and V, and 5 ahead alone at Tier I. The Red Hand is still 4 behind alone at Tier II and 5 ahead at Tier III. Part of that is the test's: a quarter of its Tier II Red Hands don't have *Stone Fist* yet, and all of them do from Tier III.
- **The fights undersold *Command Presence*.** They played its boon as 2, but a d6 averages 3.5, so at the table a Word-Smith was stronger alone than these numbers said. The new bonus isn't rolled, so now the two match.
- **Tried and dropped:** for the Boss, *Loyalty* from Halo 2 or 4, more Defense or damage for the crew, a dearer *Meat Shield* (all under 1 point), and a flat crew of six; for the Red Hand, dearer third paper soldiers, which hurt Tier II; for the Word-Smith, more damage or vigor from Tier IV, and Words that push two bands and knock Prone (82 alone, most of it at low Tiers).
- **With trees and spells** (2,560 fights each, give or take 1.3) the Boss wins 90.5 in a party and 86.6 alone, the Word-Smith 86.4 and 81.1, and the Red Hand 85.3 and 78.8.

The rules before are `TUNE=crew_thr=least3,rally_cost=0,fist_dmg=half,fist_mastery=half,fist_burst=3,command=boon`.

## Breath helps itself more than its allies

All four Breath Disciplines did better in parties than alone, by 2 to 4 points. Taking the parts that help allies out one at a time showed where most of that came from: nearly every one was worth about a point in a party, and none of them did anything alone. So one such part in each Discipline is now a talent or gone, and each Discipline got a little damage of its own (December 2026).

`level.py`, 10,240 fights for each number, give or take 0.8, no trees:

| Discipline | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Halo-Bearer, before | 79.6 | 81, 81, 80, 76, 81 | 76.3 | 70, 74, 76, 76, 86 |
| **Halo-Bearer, now** | **78.1** | 79, 80, 79, 75, 78 | **77.8** | 72, 75, 77, 77, 87 |
| Atru Mystic, before | 79.5 | 79, 80, 80, 79, 80 | 75.4 | 73, 75, 76, 69, 85 |
| **Atru Mystic, now** | **78.6** | 78, 79, 79, 76, 80 | **77.5** | 75, 77, 78, 71, 87 |
| Iron Monk, before | 78.1 | 79, 79, 80, 75, 77 | 75.4 | 72, 75, 76, 72, 82 |
| **Iron Monk, now** | **77.3** | 79, 78, 79, 75, 75 | **77.0** | 73, 76, 78, 74, 84 |
| The Master, before | 78.2 | 77, 78, 79, 77, 80 | 75.7 | 72, 76, 75, 73, 82 |
| **The Master, now** | **77.7** | 76, 78, 80, 76, 79 | **76.5** | 72, 77, 76, 75, 82 |

| Discipline | Less for allies | More for you |
| --- | --- | --- |
| Halo-Bearer | *Corona* gives no ally vigor, and *Vigor Wash* reaches allies only with Talent A | *Corona* adds 1 damage to your Strikes |
| Atru Mystic | *Martyrdom* takes a hit for an ally only with Talent B, and *Blessing*'s Talent A shares the vigor but not the boon | *Blessing* adds 1 damage to your next Strike |
| Iron Monk | *Anything Is a Weapon* cancels only Strikes against you | An attacker at Close takes your Tier in damage |
| The Master | *Lesson by Pain*'s Talent A gave your student 1 Flame | It adds 2 damage to your next Strike this turn |

- **Edge still leads on damage.** The four Breath Disciplines deal 6.7 to 9.6 damage a round alone, up by 0.1 to 0.2. The four Edge Disciplines deal 9.9 to 12.7. (1,280 fights each.)
- **What still helps allies.** *Shelter in Light*, *Contradiction*, the Master's student and one talent on some abilities. The student's +1 to hit is worth less than half a point, so it stayed.
- **Tried and dropped, all too strong alone:** 1 damage on every Strike *Paradox Prayer* blesses (80 alone), 1 damage on every Strike against a foe the Master has attacked (79), and twice the Monk's Tier from *Anything Is a Weapon* (79). A *Blessing* worth 2 damage won 79 both ways.

The rules before are `TUNE=corona_ally=True,corona_dmg=0,wash_ally=base,martyr_ally=base,bless_dmg=0,bless_share=all,stool_ally=True,stool_dmg=0,lesson_a=student`.

## The Knight and the Boss brought to the middle

After the Breath change two Disciplines were still 3 points from the 77% target: the Belligerent Knight in parties, too low, and the Boss alone, too high (December 2026). `level.py`, 10,240 fights for each number, give or take 0.8, no trees:

| Discipline | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Belligerent Knight, before | 74.1 | 76, 73, 74, 72, 75 | 79.6 | 76, 76, 80, 78, 88 |
| **Belligerent Knight, now** | **75.7** | 82, 77, 75, 73, 73 | **78.8** | 76, 76, 79, 77, 86 |
| The Boss, before | 77.2 | 81, 79, 79, 72, 74 | 80.1 | 78, 78, 79, 78, 87 |
| **The Boss, now** | **77.2** | 82, 80, 79, 72, 74 | **78.6** | 77, 77, 78, 76, 85 |

Best to worst, all sixteen are now 3.6 points apart in parties and 2.8 alone.

| Discipline | Change | Why |
| --- | --- | --- |
| Belligerent Knight | *Fed by Wounds* gives 1 Armor for each foe at Close, up to 4, while bloodied. It was half the Tier, rounded up | It's worth most in a crowd, which is what a party's fight has and a lone hero's doesn't |
| The Boss | *Make an Example* gives 2 Flame, or 3 with Talent A. It was 3, or 4 | Worth about 0.7 alone and nothing in a party |
| The Boss | *Loyalty* gives no Flame for the Presses from *Get Him!* | The same, and there's no handful of Flame to add up |

- **The Knight's role holds.** They still take the most damage a round standing of the four Iron, fall the most often, and deal the most to foes that aren't mobs (2,560 fights).
- **What's left.** The Knight and the Boss are still 3 or 4 points behind the average in parties at Tiers IV and V.
- **Tried for the Knight** (5,120 fights, party / alone, from 73.7 / 79.2): vigor equal to the Tier when they drop a foe while bloodied 74.8 / 81.2, or when any foe at Close drops 76.8 / 81.2; 2 more Armor with two foes at Close 76.9 / 80.1; Tier more damage with two foes at Close 74.2 / 79.8; the new Armor capped at 2 or 3 instead of 4 74.4 or 75.4 / 78.3.
- **Tried for the Boss** (5,120 fights, from 77.1 / 80.0): *Rally* brings back one lackey 76.7 / 79.5; *Meat Shield* at 2 Flame 77.2 / 79.5; *Get Him!* at 2 Flame 76.9 / 79.6; the crew with no damage bonus 77.0 / 79.6; *Swarm* only with four lackeys 76.4 / 80.1.
- **Not in these fights:** the Lieutenant, which the test didn't play yet. See the next section.

The rules before are `TUNE=fed_armor=half,example_flame=3,him_loyal=True`.

## The Boss's Lieutenant

The fights played every part of the Boss's crew except the *Lieutenant*. Now they do (December 2026), and it was far stronger than any other ability in the game. `level.py`'s fights, no trees. Every Boss in a row takes the Lieutenant first, or never:

| The Boss | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Without the Lieutenant | 77.2 | 82, 80, 79, 72, 74 | 78.6 | 77, 77, 78, 76, 85 |
| With it, before | 92.7 | 94, 93, 94, 92, 90 | 96.3 | 92, 95, 97, 98, 98 |
| With it and its mastery, before | 94.4 | 94, 93, 94, 96, 94 | 96.8 | 92, 95, 97, 100, 100 |
| **With it, now** | **80.3** | 85, 80, 81, 77, 78 | **79.0** | 79, 75, 76, 78, 87 |
| **With it and its mastery, now** | **82.2** | 85, 80, 81, 82, 83 | **81.6** | 79, 75, 76, 84, 94 |

The rows before are 5,120 fights each, give or take 1.1; the others are 10,240, give or take 0.8. A Boss who takes any other ability first wins 77 to 79.

| Change | Before |
| --- | --- |
| A third of an elite's HP | Two thirds |
| Each of its turns costs the Boss 2 Flame; unpaid, it does nothing | Free |
| Two other lackeys stay | All but one of the 4 + Tier |

It still takes two turns a round, or one when the Boss fights alone.

- **No single cut was enough** (1,280 to 2,560 fights, party / alone): one turn a round 89.5 / 96.6, no damage bonus 90.4 / 95.3, a quarter of its old HP 86.3 / 91.6, none of the crew 85.5 / 89.7, never Striking 85.1 / 89.1. A Lieutenant that only stands there is worth 2 or 3 points, because foes attack it.
- **Other ways to level it** (5,120 fights): in place of the whole crew, with a third of an elite's HP and no cost, 78.5 / 77.7, but then *Meat Shield* and *Make an Example* have no lackeys to use. With no body of its own, only letting the crew Press and Strike in one turn, 77.8 / 81.5.
- **What's left.** The mastery is a little high alone at Tier V. The Lieutenant's two talents aren't played, because they need a style tree. The simulated Boss pays whenever there's Flame to pay with.
- **The Boss's builds** in `level.py` can now hold the Lieutenant, as any other ability: 80.4 in a party and 79.9 alone (5,120 fights).

The rules before are `TUNE=lieut_hp=two,lieut_fee=0,lieut_left=99`.

## The Boss defends the gang

The Boss's abilities should strengthen the gang, spend it, or shield it with the Boss's own body (December 2026). Nothing did the last. So two abilities went, and two came in. `level.py`'s fights, no trees, 10,240 each, give or take 0.8:

| The Boss | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before, without the Lieutenant | 77.2 | 82, 80, 79, 72, 74 | 78.6 | 77, 77, 78, 76, 85 |
| **Now, without the Lieutenant** | **77.2** | 82, 80, 78, 73, 73 | **80.1** | 78, 79, 79, 78, 87 |
| **Now, any build** | **79.1** | 83, 80, 79, 76, 78 | **80.1** | 78, 77, 77, 79, 89 |

| Change | Before |
| --- | --- |
| ***Hands Off My Crew***: take a hit meant for the crew, at half damage, once you know what it deals | *Protection Money*, which is part of *The Crew* now |
| ***You'll Pay for That***: Tier more damage on the next Strike against a foe that dropped a lackey | *Turf*: +1 boon on ground you claimed |

- **Neither old ability was missed.** With both gone and nothing in their place, the Boss won 77.2 in a party and 78.8 alone.
- **Half damage, not the Tier less.** With only the Tier off, a Boss who took *Hands Off My Crew* first won 75.8 to 76.3 in a party (2,560 to 5,120 fights): their own HP is worth more than the lackeys it saves.
- **Each one taken first** (5,120 fights, party / alone): *Hands Off My Crew* 76.5 / 80.3, *You'll Pay for That* 76.8 / 81.0, with its mastery 77.1 / 81.3.
- **At 1 Flame** instead of 2, *Hands Off My Crew* gives 77.3 / 80.8.
- **How often.** *Hands Off My Crew* comes up about once every two fights, and *You'll Pay for That* about 0.7 times in a party's fight and 1.3 times alone. The simulated Boss only takes the hit when it saves two lackeys or the Lieutenant, and leaves the Boss a third of their HP.
- **What's left.** Alone at Tier V the Boss is still high, at 87.

The other cost is `TUNE=hands_cost=1`, and the Tier off is `hands_cut=tier`.

## The Lieutenant with one action, and Rally without a limit

Two more changes to the Boss (December 2026). The Lieutenant's own Flame and its upkeep were too much to track, so it has neither now, and it takes one action a round. *Rally* lost its once-a-fight limit. `level.py`'s fights, no trees, give or take 0.8 at 10,240 and 1 at 7,680:

| The Boss, with the Lieutenant taken first | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before: two turns a round, 2 Flame each, two other lackeys | 79.4 | | 80.5 | |
| One action, two other lackeys | 79.4 | 84, 82, 82, 74, 75 | 83.4 | 82, 82, 84, 82, 87 |
| **Now: one action, one other lackey** | **76.8** | 82, 79, 78, 73, 73 | **79.4** | 79, 78, 79, 77, 84 |
| **Now, mastered: two actions** | **76.9** | 82, 79, 78, 73, 73 | **80.5** | 79, 78, 79, 81, 86 |

- **No Flame of its own.** Its Press pays the Boss, and its Strike has no wager and ignores Guard, so it deals only its damage bonus.
- **A second Lieutenant** as the mastery won 80.1 in a party and 84.0 alone, 92 alone at Tiers IV and V, so the mastery is a second action instead.
- **Two actions from the start** gave 79.1 / 83.9 with one other lackey (5,120 fights).
- **Not played:** its talents A and B, which need a style tree.

| *Rally*, taken first | Party | Alone | Uses a fight, party / alone |
| --- | --- | --- | --- |
| Before: once a fight (2,560 fights) | 77.3 | 80.5 | 0.4 / 0.6 |
| **Now: 3 Flame, no limit** | **76.9** | **80.5** | 0.8 / 1.6 |
| **Now, mastered** | **77.4** | **82.0** | 0.7 / 1.4 |
| 4 Flame, no limit | 76.4 | 78.9 | 0.6 / 1.2 |
| 4 Flame, mastered | 76.8 | 79.5 | 0.5 / 1.1 |
| **Any build, now** | **77.2** | **79.9** | |

- **The Flame is limit enough.** *Rally* costs what a Strike would, and *Make an Example* gives back 2 Flame (3 with its talent), once a turn, so the two can't pay for each other forever.
- **What's left.** Alone at Tier V the mastered *Rally* wins 91. At 4 Flame it wins 87.

The Lieutenant before is `TUNE=lieut_acts=0,lieut_fee=2,lieut_left=2`. *Rally* before is `rally_limit=fight`.

## Paid in Blood hits harder at low Tiers

*Paid in Blood*, the Belligerent Knight's Signature, added the HP they'd lost, up to three times their Tier. At Tier I that was only 3 damage, no better than not using it. The cap is now 5 plus twice their Tier (December 2026): 7, 9, 11, 13 and 15 instead of 3, 6, 9, 12 and 15. `level.py`'s fights, no trees, 10,240 each, give or take 0.8:

| The Knight | Party | Tiers I to V | Alone | Tiers I to V |
| --- | --- | --- | --- | --- |
| Before: three times the Tier | 75.7 | 81, 77, 75, 72, 73 | 78.8 | 76, 76, 79, 77, 86 |
| 5 plus twice the Tier, used as before | 75.8 | 82, 78, 75, 72, 73 | 79.0 | 77, 76, 79, 77, 86 |
| **Now: used only at half HP** | **75.8** | 83, 77, 75, 72, 73 | **79.6** | 78, 77, 79, 78, 85 |
| Never used | 75.8 | 82, 78, 76, 72, 71 | 77.6 | 76, 74, 78, 76, 83 |

- **When the fights use it.** The simulated Knight used it once they'd lost their Tier in HP. That's often while *Battle Trance* alone makes them count as bloodied, and the Signature ends the trance. Now they wait until they're truly at half HP, where the damage is always at the cap.
- **How often** (1,024 fights a Tier): about once every 2 to 4 fights in a party, and once every 4 to 6 alone.
- **What's left.** In a party the Signature still doesn't change how often the Knight wins.

The cap before is `TUNE=paid_base=0,paid_cap=3`, and the use before is `paid_when=T`.

## Sword Law, reworked

Ethan asked for the whole [Sword Law](styles.md#sword-law) tree to push you to act: hesitation is defeat. Its two gambits, *Kill Your Master* and *Fill Him with Death*, took the place of your Strike, so they worked against the tree. Both are now things your Strike does. The Form gives +1 to hit after a turn with a Strike, where it gave +1 Defense, and ten other nodes and the capstone changed with it.

One Sword Law fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 4,000 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

| Tier | Command | Weight | Shape | The Art of Cutting |
| --- | --- | --- | --- | --- |
| I | 14 / 14 | 15 / 15 | 14 / 13 | 6 |
| II | 16 / 17 | 13 / 13 | 12 / 12 | 10 |
| III | 21 / 21 | 15 / 17 | 15 / 15 | 22 |
| IV | 19 / 22 | 20 / 22 | 18 / 19 | 23 |
| V | 15 / 16 | 15 / 15 | 15 / 15 | 23 |

- **It keeps its place.** Strong from the first lesson, level with The Art of Cutting at Tiers III and IV, and passed by it at Tier V.
- **Gambits were the weak part.** Played as a gambit that Dazes, *Fill Him with Death* cost the party 6 points at Tier IV, because the fighter gave up a Strike for it.
- **The penalty is a nudge.** Losing 1 Flame for hesitating costs about half a point. The script plays it now.
- ***Thought Is Slower* needs its boon.** Ignoring Guard in place of the boon lost about 4 points, since a first-turn Strike has little Flame behind it.
- ***No Hesitation* stays.** An ordinary miss costs only 1 Flame already, so "keep half your Flame on any miss" would have been worse than nothing.
- **Watch Command at Tier III.** It's still the best branch there.
- **Not played by the script:** pushes, free moves, cover, *Break the Answer* and the capstone.

`python3 tools/combat-sim/sword_law.py` runs the table. It lets anyone Declare, which the older style tables don't, so compare it only with itself.

## Pattram, by the breath { #pattram-breaths }

[Pattram Sword Hand](styles.md#pattram-sword-hand) was winded from round 4, whatever you'd done until then. Now each Strike costs a breath, and you have as many as your Might. Nearly every node changed with it, so that the tree is about killing before you run out.

One Pattram fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. 2,000 fights a cell or a little fewer, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck. Before is Might 2, which didn't matter to the old Form.

| Tier | Edge of the Hand: before | after, Might 2 / 3 / 4 | Killing School: before | after, Might 2 / 3 / 4 | Low Oak: before | after, Might 2 / 3 / 4 |
| --- | --- | --- | --- | --- | --- | --- |
| I | 11 | 8 / 11 / 14 | 12 | 10 / 14 / 16 | 10 | 8 / 10 / 11 |
| II | 7 | 7 / 10 / 11 | 11 | 10 / 14 / 16 | 11 | 8 / 10 / 10 |
| III | 8 | 7 / 8 / 10 | 15 | 14 / 17 / 18 | 14 | 10 / 12 / 12 |
| IV | 6 | 7 / 9 / 11 | 15 | 16 / 19 / 21 | 19 | 11 / 14 / 13 |
| V | 7 | 6 / 7 / 9 | 8 | 8 / 9 / 11 | 13 | 10 / 11 / 11 |

- **Might matters now.** The dots cost something elsewhere, and the table counts that: Might 4 leaves less for starting Flame and Defense.
- **A kill helps only when you have no breath left.** In the Killing School, Might 2 ends 49 to 64% of its fights winded, Might 3 28 to 49%, and Might 4 11 to 27%. With a breath for every kill, Might 4 was winded in 2 to 7%, and the price of the style was gone.
- **A usual fight takes two or three Strikes.** So breaths past 3 rarely matter, and Might 5 gains little on Might 4 after Tier I.
- **Killing School is still the best branch** up to Tier IV.
- **Low Oak gave up its toughness.** It lost the HP and the Armor, and *Three Monks* no longer switches winded off for the whole fight. It's the branch that lost the most, up to 8 points at Tier IV.
- **Evil School** came out no stronger or weaker than the old capstone, within a point.
- **Not played by the script:** features, cover, *Disarming Chop*, *Killer's Stare*, *Iron Skull Drills* and *Last Strength*.

`python3 tools/combat-sim/pattram.py` runs the branches. It lets anyone Declare, which the older style tables don't, so compare it only with itself. The sample Belligerent Knight in the full fight test (`table.py`) still plays the old tree, so the difficulty numbers are untouched.

**Blunt.** The same change added the [Blunt](equipment.md#attack-tags) tag for blows with no edge. It only takes the damage of blade passives off palms, headbutts, holds and points, which no build in these tables was using.

## Empty Palms, tidied up

[Empty Palms](styles.md#empty-palms) kept its Form, flurry, keystones and capstone, and 20 of its other nodes changed, so that each branch answers one question. *Many Palms* is how many you hit, *The Great Palm* is how big you can fight, and *Trigram Mantra* is how you keep your head. Nodes about small bits of Flame, about fighting at Close and about waiting are gone.

One Empty Palms fighter with three fighters of other styles, following one branch to its keystone before spending anything elsewhere: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 3,000 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

| Tier | Many Palms | The Great Palm | Trigram Mantra |
| --- | --- | --- | --- |
| I | 8 / 8 | 4 / 6 | 10 / 10 |
| II | 10 / 11 | 4 / 5 | 15 / 13 |
| III | 5 / 10 | 4 / 6 | 20 / 18 |
| IV | 20 / 23 | 11 / 13 | 31 / 27 |
| V | 12 / 14 | 9 / 12 | 18 / 17 |

Against one Legend a Tier above the party:

| Tier | Many Palms | The Great Palm | Trigram Mantra |
| --- | --- | --- | --- |
| I | 4 / 2 | -1 / 4 | 2 / 3 |
| II | 2 / 1 | 3 / 7 | 7 / 4 |
| III | 1 / 3 | 9 / 16 | 16 / 10 |
| IV | 10 / 8 | 14 / 24 | 27 / 20 |
| V | 12 / 12 | 11 / 14 | 15 / 12 |

- **The great palm does its own job now.** The boon against bigger things is most of it. From Tier II, nothing else in the tree is as good against something huge.
- **It's still the weakest branch in an ordinary fight.** Part of its worth is reach and pushing, which the script can't show.
- **One more palm is worth having.** *Every Palm Lands* adds about 4 points at Tiers II and III.
- ***Teacher's Bruise* gave a boon on every Strike for nothing.** That was worth about 3 points, so now it needs a bloodied foe.
- ***Restraint* is a real choice.** Giving up the Press for one more palm, and spending the spare action on Guard Up, comes out level with Pressing.
- **A fighter who takes the best of all three branches is as strong as before.**
- **Not played by the script:** pushes, movement, reach, cover, flying foes, being Prone, Hatred and the capstone.

`python3 tools/combat-sim/palms.py` runs the table. It lets anyone Declare, which the older style tables don't, so compare it only with itself.

## Pankrash, tidied up

[Pankrash Circle Fighting](styles.md#pankrash-circle-fighting) got rules of its own: the enemy's strength is your weapon, you stand still, you read them and then bet, you make them come to you, it has bad days, and it looks like nothing. Eight nodes broke one of them and were changed: *Vagrant in a Barrel*, *Dedicated to Foolishness*, *Holy Fool*, *Two Masters*, *False Opening*, *Borrowed Strength*, *Ringside Crowd* and *Nothing Is Too Big*.

One Pankrash fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 6,000 fights a cell, three kinds of fight averaged. Differences of 1 point are mostly luck.

| Tier | The Axis | The Orbit | The Hold |
| --- | --- | --- | --- |
| I | 9 / 9 | 9 / 9 | 7 / 7 |
| II | 15 / 14 | 12 / 12 | 9 / 8 |
| III | 14 / 15 | 11 / 11 | 10 / 9 |
| IV | 16 / 15 | 13 / 14 | 8 / 8 |
| V | 10 / 10 | 9 / 10 | 7 / 8 |

- **It's as strong as it was.** The changes are about where the strength comes from.
- **Archers are still its bad day.** Against nothing but archers it adds 2 or 3 points at most, before and after.
- **The Hold is the weakest branch from Tier II on.** Several other keystones were tried, and none moved it.
- ***False Opening* is on the Press for a reason.** As something added to *Come and Try* it lost 2 or 3 points, because the gambit costs Flame and an action the fighter needs for the next Turn.
- **Not played by the script:** throws, hazards, Halo from a crowd, allies' Strikes turned, *Arrows Too*, *Empty the Hand* and the capstone.

`python3 tools/combat-sim/pankrash.py` runs the table. Like Sword Law's, it lets anyone Declare, so don't compare it with the older style tables.

## Murderous Blade, reworked

The idea is that the weapon feeds you for as long as you feed it. The old tree didn't hold to that. Its Hunger only rose on a round when you drew no blood, which hardly ever happened, and many of its nodes gave a little Flame, which any other style can do. Now Hunger rises at the end of every turn on which you don't drop a foe, hit or miss, and gives +2 damage a point. One amount, a drink (your Tier + 1), runs through the tree, and most of its healing comes from blood and deaths.

`murderous_blade.py` plays each branch to its keystone, and adds a few nodes from the rest of the tree at Tier V. The numbers are wins in 100 over three kinds of fight, 2,000 of each, before and after. They're good to about 2 points.

| One fighter in a mixed party | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| No style | 50 | 58 | 52 | 51 | 75 |
| Drain | 62 / 65 | 75 / 74 | 69 / 67 | 75 / 71 | 88 / 89 |
| Hunger | 52 / 56 | 63 / 69 | 57 / 61 | 58 / 67 | 84 / 88 |
| The Bargain | 53 / 57 | 62 / 67 | 58 / 60 | 59 / 66 | 87 / 89 |

| Alone | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| No style | 77 | 78 | 69 | 63 | 57 |
| Drain | 93 / 92 | 94 / 92 | 89 / 83 | 88 / 79 | 83 / 79 |
| Hunger | 83 / 84 | 82 / 85 | 76 / 81 | 71 / 83 | 81 / 87 |
| The Bargain | 81 / 85 | 82 / 86 | 73 / 77 | 78 / 85 | 89 / 92 |

- **The three branches are closer together.** Drain used to be far ahead in a party, by up to 17 points at Tier IV. It's still a little ahead at most Tiers, and Hunger and The Bargain have caught up.
- **Drain alone gives up the most:** 9 points at Tier IV. A lone fighter gets fewer kills to feed on, and *Deep Cut* costs Flame now. With no cost it was worth 7 points on its own, which was too much.
- **+1 damage a point wasn't enough.** With the new clock, the Form was then worth 0 to 1 point from Tier III, because the weapon drinks far more often.
- **The size of the drink sets the balance.** At twice your Tier, the Hunger branch loses 1 to 3 points in a party and up to 11 alone.
- **Never Sated is a Strike now, not an action.** The extra action did nothing in the test, because nobody had Flame left to use it.
- **Watch the capstone.** *Ten Thousand Fed* adds 1 to 5 points in a party. Alone it adds 2 to 14, and Drain gets the most: it goes from 81 to 95.
- *Killer's Appetite*, *Red Haze*, *Bloodhound* and feeding at rests aren't in these numbers. The script has no map, so a foe or an ally is at Close about as often as not.

## The stone on your own

A [Diamond Soul](styles.md#diamond-soul) fighter with no friends to guard was barely better than a fighter with no style. Ethan asked for an even split between helping yourself and helping your allies. The price of being hard, half damage from your Strikes, stays as it was, and so do the three branches. Most of the nodes that only helped someone else now help you too.

How many more fights in 100 are won than by a fighter who has no style. Before / after, 1,600 fights a cell, three kinds of fight averaged. Differences of 2 or 3 points are mostly luck.

| Alone, by Tier | I | II | III | IV | V | Mean |
| --- | --- | --- | --- | --- | --- | --- |
| Worldstone Body | 1 / 1 | −5 / 10 | −10 / 15 | 23 / 32 | 26 / 37 | **7 / 19** |
| Thrown Hardness | 3 / 16 | −11 / 17 | −9 / 15 | −8 / 18 | 26 / 35 | **0 / 20** |
| The Vessel | 1 / 6 | −8 / 10 | −6 / 20 | −2 / 20 | 33 / 43 | **4 / 20** |

| In a party, by Tier | I | II | III | IV | V | Mean |
| --- | --- | --- | --- | --- | --- | --- |
| Worldstone Body | 4 / 4 | 6 / 8 | 4 / 10 | 16 / 17 | 12 / 14 | **8 / 11** |
| Thrown Hardness | 10 / 10 | 10 / 17 | 9 / 14 | 10 / 20 | 12 / 13 | **10 / 15** |
| The Vessel | 2 / 4 | 4 / 8 | 10 / 17 | 11 / 18 | 12 / 16 | **8 / 12** |

| Other styles, mean of the five Tiers | Alone | In a party |
| --- | --- | --- |
| Sword Law | 27 | 14 |
| Pankrash Circle Fighting | 28 | 14 |
| Head of John | 21 | 12 |
| Empty Palms | 25 | 14 |

To see who the style helps, the same party was played twice more: once with only the parts that help the fighter, and once with only the parts that help the others.

| Means of the five Tiers | Helps you | Helps your allies | Share that's yours |
| --- | --- | --- | --- |
| Worldstone Body | 5 / 7 | 1 / 1 | 83% / 83% |
| Thrown Hardness | 3 / 7 | 6 / 7 | 28% / 50% |
| The Vessel | 3 / 7 | 3 / 4 | 57% / 65% |

- **It can stand alone now.** Each branch adds about 20 points alone, level with Head of John. It's still a little behind the styles that hit harder, which fits a skin that halves your Strikes.
- **The guard is the even one.** *Thrown Hardness* is half and half. The body was always about yourself, so the whole tree leans to you, at about 64 to 36.
- **In a party it's no stronger than the others.** *Thrown Hardness* is the best branch, level with Sword Law.
- **Lending at 1 Flame was too much.** With vigor equal to a full Tier for each person, the vessel passed Sword Law by 6 to 9 points at Tiers III and IV. So it costs 2, and gives half your Tier.
- **The old capstone lost every fight you had alone.** You couldn't be hurt much, but your Strikes dealt nothing. In a separate test at Tier V, a fighter alone won 94 fights in 100 with the new one, and 86 without using it.
- **Tier V alone is high for every style.** Compare the styles with each other there, not with the lower Tiers.
- **Not played by the script:** distance, pushes, and statuses on heroes. So *Steady Hand*, *Cut From One Stone*, *Rooted Together* and *Weight of the World* are worth more than it shows. *Shatter the Blade* and *Wide Wall* aren't in it either.
- **First things to change.** If *Thrown Hardness* is too strong in a party, make its keystone lower only *Turn the Word* again.

`python3 tools/combat-sim/diamond_soul.py` runs the tables. Like Sword Law's, it lets anyone Declare, so don't compare it with the older style tables.

## Sword Souls, tidied up

Ethan agreed one rule above all for [Sword Souls](styles.md#sword-souls): the weapons fight by themselves, and everything feeds their orbit damage. Eleven things changed. *Many Edges* no longer asks you to count weapons, the small gains of Flame are gone, three plain toughness nodes became one, and *Turn All Edges* costs 3 Flame.

How many fights in 100 are won, before / after. Each row is a fighter who follows one branch to its keystone first. Differences of 1 or 2 are mostly luck.

**In a party**, with three fighters of other styles (4,000 fights a cell, three kinds of fight averaged):

| Tier | No style | Command | Edges Turn From Flesh | Blood Sated |
| --- | --- | --- | --- | --- |
| I | 51 | 56 / 58 | 53 / 54 | 58 / 57 |
| II | 58 | 67 / 66 | 63 / 63 | 64 / 64 |
| III | 52 | 64 / 68 | 63 / 66 | 64 / 64 |
| IV | 52 | 68 / 77 | 80 / 76 | 71 / 73 |
| V | 76 | 87 / 91 | 93 / 92 | 88 / 90 |

**Alone**, against foes with half more HP than usual (2,500 fights a cell):

| Tier | No style | Command | Edges Turn From Flesh | Blood Sated |
| --- | --- | --- | --- | --- |
| I | 47 | 72 / 70 | 68 / 68 | 72 / 69 |
| II | 44 | 71 / 71 | 68 / 67 | 64 / 64 |
| III | 32 | 61 / 63 | 72 / 72 | 64 / 63 |
| IV | 28 | 69 / 76 | 92 / 86 | 66 / 67 |
| V | 22 | 64 / 75 | 92 / 89 | 56 / 68 |

- **The branches are closer together.** At Tier IV in a party they were 12 points apart, and now they're 4 apart.
- **It's level with [Sword Law](#sword-law-reworked)** at Tiers IV and V, which wins 74 to 75 and 90 to 91 in the same test.
- **Blood Sated is the crowd branch.** At Tier IV it adds 34 points against a crowd, and 13 against a Legend with two others.
- **Turning a blow back for free was too much.** It was worth about 14 points at Tier IV, close to half of what its branch gave.
- **Orbit damage of 3 at Tier IV was too much as well,** so *Thousand Edges* reaches one more foe instead.
- **Not played by the script:** Immobile, Sealed, Disarmed, pushes, movement, hazards, reach, *Poem of Steel* and the capstone. It counts half the foes as at Close.

`python3 tools/combat-sim/sword_souls.py` runs both tables. It lets anyone Declare, as the Sword Law test does.

## Ki Rata, reworked

[Ki Rata](styles.md#ki-rata) got rules of its own: one point and one foe, too much power hurts you, total concentration, and it stands alone. It's still meant to be the strongest style, with every drawback kept. Points now pushes past the limit, Gentle Forms is about holding your focus and not tearing yourself apart, and Time Stop ends the fight before it matters. *Terror of Stillness*, *Numbing Point*, *Lasting Numbness*, *Mercy of the Temple* and *Second Breath* are gone.

One Ki Rata fighter with three fighters of other styles: how many fights in 100 the party wins. Before / after, 1,500 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

| Tier | Points | Gentle Forms | Time Stop | The Art of Cutting | No style |
| --- | --- | --- | --- | --- | --- |
| I | 67 / 70 | 65 / 66 | 75 / 74 | 58 | 52 |
| II | 83 / 87 | 82 / 81 | 86 / 85 | 69 | 59 |
| III | 77 / 80 | 74 / 77 | 80 / 80 | 74 | 53 |
| IV | 84 / 91 | 81 / 82 | 90 / 89 | 76 | 52 |
| V | 92 / 96 | 90 / 93 | 93 / 96 | 98 | 77 |

Alone, 3,000 fights a cell:

| Tier | Points | Gentle Forms | Time Stop | The Art of Cutting | No style |
| --- | --- | --- | --- | --- | --- |
| I | 78 / 82 | 78 / 77 | 91 / 91 | 64 | 53 |
| II | 93 / 95 | 91 / 90 | 93 / 94 | 70 | 53 |
| III | 85 / 88 | 79 / 87 | 89 / 92 | 78 | 44 |
| IV | 93 / 94 | 86 / 91 | 94 / 94 | 74 | 41 |
| V | 90 / 97 | 82 / 90 | 88 / 97 | 97 | 35 |

- **It leads up to Tier IV, but not at Tier V.** There The Art of Cutting is level with it. With one more elite in every fight, it's behind: 75 (Points), 64 and 73, against 82. Before the rework they were 58, 51 and 60.
- **Much of the old lead was *Coil Away*.** Halving a Strike every round is worth about 8 points. It stays free.
- ***Count the Points* is the biggest gain,** about 4 points for the boon.
- **Gentle Forms' safety hardly shows in one fight.** The script's fighter loses about half a HP to each Strike, so there's little to save. It's worth more when HP has to last.
- **Foes that go for its focus** change little: with elites and Legends trying to Daze, Points gains a point or so and the other branches are level.
- **Not played by the script:** *Breathe Again*, *Nine Strikes*, *The 46th Strike*, *Unseen Fingers*, *Meridian Map* and being hunted.

**Stop Time, later the same day.** *Stop Time* had no danger of its own. Now, if your focus breaks before your next turn starts, or a Strike misses in the extra turn, you take three times your Tier. Held to the end, it still costs nothing. Before / after, 1,500 fights a cell, played by the Time Stop branch:

| Fights | Tier IV | Tier V |
| --- | --- | --- |
| Party | 90 / 88 | 95 / 94 |
| Alone | 94 / 92 | 98 / 93 |
| Party, foes that go for its focus | 93 / 90 | 96 / 95 |

- **It goes wrong** about 3 times in 10 at Tier IV and 2 in 10 at Tier V, nearly always on a missed Strike. Foes that try to Daze raise Tier IV to 4 or 5 in 10.
- **The script never holds back.** It uses *Stop Time* whatever its HP, so a careful player loses less.

**Wings on the Breath, the same day.** An angel can have Krayu Mat's Wings out in Ki Rata's Form for two turns, once a fight: three times your Tier in extra damage once a turn, against twice your Tier in damage if focus breaks. Party / alone, 1,500 fights a cell:

| Fighter, Time Stop branch | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- |
| Without it | 82 / 93 | 88 / 92 | 94 / 93 |
| With it | 83 / 91 | 87 / 92 | 94 / 93 |
| With it and *Monk's Silence* | 86 / 95 | 91 / 97 | 96 / 95 |

- **It's level until you can hold it.** Focus breaks about half the time in those two turns, and *Monk's Silence* is what makes the wings pay. At three times your Tier, like *Stop Time*, using them lost 1 to 5 fights in 100.
- **Flight and reach aren't in these numbers**, nor is the XP for *First Feather* and the Form it needs.

`python3 tools/combat-sim/ki_rata.py` runs the first table; add `alone`, `crowd` or `daze` after the Tiers for the others. Like Sword Law's, it lets anyone Declare, so don't compare it with the older style tables.

## Leisure Kicks, reworked

[Leisure Kicks](styles.md#leisure-kicks) got one idea to follow: *nobody here deserves my hands*. Feet are for the fight and hands are for the kill, and everything that taunts now happens because a foe missed, not in place of your Strike. Nineteen things changed. The Form, Contempt, the torn silk, the killing blow and the capstone didn't.

One Leisure Kicks fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 12,000 fights a cell (7,500 for the two styles on the right), three kinds of fight averaged. Differences of 1 point are mostly luck.

| Tier | Faster Than the Eye | Den of Sin | Unworthy of My Fists | Sword Law | The Art of Cutting |
| --- | --- | --- | --- | --- | --- |
| I | 4 / 5 | −6 / 3 | 4 / 5 | 14 | 6 |
| II | 12 / 8 | −4 / 8 | 4 / 6 | 13 | 10 |
| III | 18 / 14 | 5 / 18 | 9 / 10 | 17 | 23 |
| IV | 23 / 19 | 7 / 19 | 12 / 12 | 15 | 23 |
| V | 12 / 12 | 11 / 14 | 13 / 10 | 15 | 23 |

- **Den of Sin was worse than no style at all.** *Is That All?* and *Shame* were gambits, and a gambit spends your Strike. *Shame* alone cost 11 points at Tier IV. Both now happen when a foe misses you.
- **The kicks come down a little.** The second kick's 1 Flame was worth about 5 points at Tier II, so it's gone. The best mix of branches at Tier II went from 14 to 10.
- ***Mock the Fallen* stops clashes for a reason.** As a loss of 1 Guard it measured the same as nothing.
- **The hands still pay.** At Tier IV the killing blow is worth about 6 points.
- **Not played by the script:** pushes, bands, Prone, Halo, *Flicker Kick*, *Out of Nowhere* and the capstone.

`python3 tools/combat-sim/leisure.py` runs the table. It lets anyone Declare, so don't compare it with the older style tables. `builds.py proud`, further up this page, still plays the tree as it was before.

## Fierce Horse Soul, tidied

[Fierce Horse Soul](styles.md#fierce-horse-soul) kept its shape and got one idea to follow: *you chose one person, and you won't stop until they answer for it*. Nine of its twelve nodes changed. *Hardship*, *Breath Mends Body* and *Taken Alive* didn't.

The main style is the average of seven: Sword Law, Pattram, Pankrash, Krayu Mat, Murderous Blade, Head of John and the Rider. *Free on top* adds the whole companion art to it. *Same XP* pays for the art by leaving out the main style's newest nodes. Fights won in 100, before / after. Differences of 1 point are mostly luck.

One hunter with three fighters of other styles:

| Tier | Main style only | Free on top | Same XP |
| --- | --- | --- | --- |
| I | 61 | 63 / 62 | the same |
| II | 70 | 70 / 70 | 70 / 68 |
| III | 69 | 70 / 68 | 64 / 64 |
| IV | 73 | 74 / 74 | 69 / 68 |
| V | 89 | 90 / 90 | 86 / 86 |

One hunter alone, against ordinary groups:

| Tier | Main style only | Free on top | Same XP |
| --- | --- | --- | --- |
| I | 74 | 77 / 76 | the same |
| II | 74 | 77 / 76 | 75 / 73 |
| III | 70 | 74 / 73 | 66 / 66 |
| IV | 67 | 72 / 71 | 67 / 65 |
| V | 69 | 74 / 73 | 66 / 66 |

One hunter alone, against a single Legend. It's a Tier lower than the hunter, except at Tier I:

| Tier | Main style only | Free on top | Same XP |
| --- | --- | --- | --- |
| I | 13 | 19 / 16 | the same |
| II | 67 | 76 / 72 | 72 / 69 |
| III | 81 | 87 / 87 | 80 / 80 |
| IV | 59 | 75 / 72 | 65 / 62 |
| V | 74 | 82 / 81 | 75 / 74 |

- **It's still a side dish.** For the same XP it's level with the main style or a little behind. The one place it's ahead is alone against one strong foe, which is what it's for.
- **The old pin wasn't worth using.** *Close and Pin* was a gambit, so it cost the turn's Strike and lowered the win rate. As a Press for 1 Flame it's safe to use. *Before* leaves the old pin out.
- **Breath is stored by closing in, not by holding back a Strike.** It's capped at your Tier now. At Tier + 1, the art was 6 points better than the same XP at Tier II against a Legend.
- **The fist runs instead of doubling.** A run-up of two bands and breath that counts twice were too strong together.
- **The capstone isn't in the tables,** because it works once a story. In the one fight it's used, it takes a lone hunter from 81 to 88 against a Legend at Tier V.
- **Not played by the script:** distance. It guesses how often a foe walks away or stands in the blast. It also leaves out the hunter's safety from pushes, Dazed, Stunned and Prone.

`python3 tools/combat-sim/fierce_horse.py 1500 12345 party` runs the first table. Use `alone` or `legend` in place of `party` for the others.

## Crashing Wave, tidied up

[Invincible Heavy Crashing Wave](styles.md#invincible-heavy-crashing-wave) kept its Depth, its Baggage (then called Burden), its cups and its wave, and got rules of its own for the rest: weakness is power, owning things holds you back, throw people into people, everything is a weapon, one lone foe is your bad day, and it's funny before it's frightening. Small gains of Flame and favours from friends made way for things that use your Depth or throw somebody. *Roll Them Back* and *Breakers* are gone.

One fighter who owns nothing, played up one branch, in fights with bands, pushes and foes that use their moves: how many more fights in 100 are won than with a fighter who has no style. Before / after, 1,920 fights a cell. Differences of 2 points are mostly luck.

| Tier | Party: The Wave | Party: Nothing to Cling To | Party: Off the Mountain | Alone: The Wave | Alone: Nothing to Cling To | Alone: Off the Mountain |
| --- | --- | --- | --- | --- | --- | --- |
| I | 5 / 6 | 6 / 8 | 5 / 5 | 1 / 2 | 2 / 3 | 0 / 0 |
| II | 6 / 7 | 8 / 11 | 5 / 7 | 2 / 3 | 6 / 10 | 0 / 2 |
| III | 5 / 6 | 8 / 10 | 3 / 6 | 4 / 6 | 9 / 13 | 2 / 7 |
| IV | 8 / 10 | 8 / 10 | 9 / 15 | 7 / 14 | 12 / 14 | 5 / 16 |
| V | 11 / 12 | 11 / 13 | 9 / 13 | 8 / 10 | 11 / 13 | 7 / 13 |

- ***Off the Mountain* gained the most.** Being thrown into walls and other foes is worth about 4 points. The script puts a wall in one band out of four, so an open field makes the branch weaker and a crowded street makes it stronger.
- **It jumps at Tier IV,** when *Kin Kiran's Fall* and *Crushing Return* add up against a wall. If that's too strong at your table, let *Crushing Return* count only against other foes. That takes about 2 points off in a party at Tiers IV and V.
- **Alone, the style is still weak at Tiers I and II,** apart from *Nothing to Cling To*. There's nobody to throw anyone into.
- ***Mendicant's Vow* is worth about 1 point** in a party, and so is *Ripples Spread*. *Swinging Wide* comes up once in ten fights, and it's there because it's funny.
- **Not played by the script:** *Whatever's to Hand*, *Feet Like Roots*, *Unstoppable Push*, *Tide Pulls In*, the nodes that need another style, size and the capstone.

`python3 tools/combat-sim/crashing_wave.py 1920 old:wave new:wave` runs one branch (also `low` and `off`; add `modes=party` or `modes=solo`, and `scene=0` after a build's name with an `&` for a field with no walls or drops).

## Flying Snow, tidied up

[Flying Snow](styles.md#flying-snow) got one idea to follow: *you can't hit snow, until it all comes down at once*. Thirteen things changed. The Form, Drift, being solid, the crash and the capstone didn't.

One Flying Snow fighter with three fighters of other styles: how many more fights in 100 the party wins than with a fighter who has no style. Before / after, 5,400 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

| Tier | Leaf | Wind | Avalanche | A mix, after | Sword Law | The Art of Cutting |
| --- | --- | --- | --- | --- | --- | --- |
| I | −2 / 8 | 1 / 8 | 2 / 8 | 8 | 14 | 7 |
| II | 1 / 10 | 5 / 10 | 1 / 9 | 12 | 14 | 10 |
| III | 4 / 10 | 2 / 8 | 8 / 11 | 15 | 16 | 21 |
| IV | 9 / 14 | 4 / 10 | 13 / 14 | 20 | 15 | 22 |
| V | 8 / 9 | 7 / 8 | 10 / 10 | 11 | 13 | 20 |

The same fighter alone, 10,000 fights a cell, against foes with 1.4 times the usual HP:

| Tier | Leaf | Wind | Avalanche | A mix, after | Sword Law | The Art of Cutting |
| --- | --- | --- | --- | --- | --- | --- |
| I | 2 / 16 | 10 / 16 | 6 / 23 | 17 | 27 | 9 |
| II | −3 / 16 | 9 / 24 | −4 / 13 | 28 | 26 | 14 |
| III | 8 / 16 | 5 / 23 | 15 / 24 | 38 | 32 | 36 |
| IV | 15 / 19 | 3 / 36 | 19 / 26 | 46 | 27 | 38 |
| V | 28 / 33 | 28 / 47 | 37 / 40 | 49 | 45 | 78 |

- **The first crash decides it.** Landing it a turn sooner is worth up to 10 points in a party. The old tree added next to nothing at Tiers I and II, so now each branch has its own quick start: *Lost in the Snow* and *Mock and Bound*, *Fingertip Push*, or *Descend*.
- **Mocking can't cost your Strike.** As a gambit, *Mock and Bound* lost about 11 points alone at Tier II. It's a Press now.
- **Waiting still pays.** Floating to 3 Drift beats crashing every turn by up to 3 points in a party and up to 12 alone. In a party, Avalanche comes out about level.
- **It still needs room.** With no Drift from moving, the style is worse than none. That's its bad day, and nothing in the tree buys it off.
- **The keystone's price hardly matters.** *You Can't Hit Snow* measures about the same at 1 Drift as at 2, and a little worse at 3.
- **Not played by the script:** pushes, hiding, areas, real height, *Leap the Field*, *Lead Them a Dance*, *Laughing All the Way* and the capstone.

`python3 tools/combat-sim/flying_snow.py` explains how to run it. It lets anyone Declare, so don't compare it with the older style tables.

## Shivering Arrow, tidied up

In December 2026 fifteen nodes of [Shivering Arrow](styles/shivering-arrow.md) changed. Judging, drawing, the Hold and the capstone stayed as [the held arrow](#the-held-arrow) describes. The old tree had three problems: waiting for a long draw barely beat shooting every turn, one ordinary Draw beat *Quick Shot*, and several nodes were quiet passives that would fit any archer.

**Method.** One archer of each branch, in two tests. In the party test they fight beside three fighters of other styles, 6,000 fights for each number. In the other they fight alone, 8,000 fights for each number. Chance moves a number by about 1 point. Each number is the better of two plans: letting go at once, or waiting for Hold 3. Fights won, before / after:

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| The Long Draw | 58 / 59% | 68 / 69% | 65 / 66% | 72 / 73% | 88 / 90% |
| Right and Proper | 59 / 58% | 71 / 69% | 67 / 66% | 74 / 75% | 89 / 89% |
| Road Warden | 53 / 56% | 69 / 73% | 67 / 70% | 69 / 72% | 92 / 93% |
| *No style* | 51% | 61% | 56% | 56% | 78% |
| *Sword Law* | 65% | 72% | 71% | 71% | 91% |
| *The Art of Cutting* | 57% | 68% | 77% | 78% | 98% |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| The Long Draw | 76 / 76% | 72 / 72% | 64 / 66% | 61 / 72% | 59 / 76% |
| Right and Proper | 75 / 80% | 79 / 79% | 69 / 70% | 63 / 65% | 64 / 66% |
| Road Warden | 64 / 73% | 72 / 78% | 57 / 65% | 54 / 60% | 64 / 76% |
| *No style* | 54% | 53% | 43% | 41% | 36% |
| *Sword Law* | 80% | 77% | 73% | 67% | 80% |
| *The Art of Cutting* | 64% | 70% | 78% | 75% | 97% |

The Long Draw alone, after the change, by when the archer lets go:

| | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| At once | 76% | 72% | 63% | 61% | 65% |
| At Hold 3, or the longest draw | 72% | 68% | 66% | 72% | 76% |

- **Road Warden gains at every Tier in both tests**: 1 to 4 points in a party, and 6 to 12 alone.
- **Waiting now pays when you're alone from Tier III**, by 11 points at Tiers IV and V. At Tiers I and II letting go at once still wins about 4 more fights in 100. In a party the two plans come out within 3 points of each other.
- **Meditate First is counted for one foe in four.** The test takes it that you rarely had a scene to meditate on the foe beforehand. If your archer always does, Right and Proper is stronger than it looks here.
- **Quick Shot at Hold 3 was far too strong.** It added 23 points at Tier I in a party, so it counts as Hold 1, or 2 with *Thorned Arrow*.
- **The keystone of *Breaking Day* is worth about 5 points alone** at Tiers IV and V. *Here It Comes* made no difference the test could measure.
- **First things to change.** If Road Warden is too strong, let *Thorned Arrow* add 2 damage instead of a point of Hold. If the long draw is too weak at high Tiers, give *Peregrine's Eye* your whole Tier for the fourth Hold.

`python3 tools/combat-sim/arrow.py 1000 'draw:new&go=3;road:new' party` plays two of the builds, and the top of the script lists what it leaves out. The tables in [One of each style](#one-of-each-style) still use the old tree.

## Five Elements, tidied up

[Five Elements Internal Technique](styles.md#five-elements-internal-technique) got one idea to follow: *the first blow of each kind breaks on you, and then you give it back*. Four abilities changed and one is new, *One Feeds the Other*, so the order of the cycle matters from Tier II. The seals, the cycle and the capstone didn't change.

It's a side dish, so it should never beat putting the same XP into your main style. This test plays it beside eight of them: Sword Law, Pankrash, Pattram Sword Hand, Head of John, Murderous Blade, Krayu Mat, Empty Palms and the Endless Path rider. Tier I uses only the four whose Form can be played without its Tier I abilities: Sword Law, Pankrash, Pattram and Murderous Blade. Each number is how many more fights in 100 are won than by the same fighter with that XP unspent. Differences of 1 or 2 points are mostly luck.

| | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| **One in a mixed party**: Five Elements before | 2 | 3 | 2 | 3 | 2 |
| Five Elements after | 2 | 3 | 4 | 4 | 3 |
| The same XP in the main style | 3 | 2 | 6 | 7 | 4 |
| **Alone**: Five Elements before | 3 | 3 | 5 | 4 | 4 |
| Five Elements after | 3 | 5 | 7 | 8 | 9 |
| The same XP in the main style | 4 | 2 | 7 | 8 | 6 |
| **All four in the party**: Five Elements before | 11 | 10 | 11 | 10 | 11 |
| Five Elements after | 11 | 11 | 16 | 14 | 14 |
| The same XP in the main style | 7 | 8 | 24 | 18 | 20 |

- **From Tier III, a party does better with the main style.** At Tier II the companion is ahead by a little, as it was before. The script has no distances, and many Tier II abilities are about movement.
- **Alone at Tier V it's ahead by 2 points.** That comes from Pattram, whose late abilities make it do worse alone in this script.
- **It wants your interrupt.** With half of the rounds' interrupts spent on something else, the lone fighter gains only 3 to 4 points from Tier II up.
- **Watch Pankrash alone at Tier V.** The companion gives it 15 points, against 5 for its own abilities.
- **A seal still takes off 1.** At 2 damage from Tier V, a lone fighter gained about 11 points there, against 7 for the main style.
- **Making the cycle cost your interrupt was worse.** Breaking the fed seal yourself then lost a lone fighter more than it gave at Tiers III and IV, and the capstone hardly ever came up.
- **What to change first.** If it's still too good alone, take the extra vigor out of *Shelter of the Branches*.
- **Not played by the script:** Earth's push, Water's step and the status it ends. *The Mountain Leans* is counted as a lost turn for the foe half the time in a party, and 8 times in 10 alone. That's a guess.

`python3 tools/combat-sim/five_elements.py` explains how to run it. It lets anyone Declare, so don't compare it with the older style tables. It's climbed [as a circle](#five-elements-as-a-circle) since.

## Vertigo Bullet, tidied

[Vertigo Bullet](styles.md#vertigo-bullet) got one idea to follow: *a gun is a fist that arrives early*. Vertigo is the only thing to count, every branch builds it or spends it, and A Bullet with a Will stops being the long-range branch: its bullets curve and come back while you stay close. Twenty things changed. The Form, how Vertigo is counted, the three branches and the capstone didn't.

One gunfighter with three fighters of other styles: how many fights in 100 the party wins. Before / after, 15,000 fights a cell, three kinds of fight averaged. Differences of 1 point are mostly luck.

| Tier | No style | The Gun Is a Fist | Which Way Is Up | A Bullet with a Will | Sword Law | The Art of Cutting |
| --- | --- | --- | --- | --- | --- | --- |
| I | 51 | 55 / 55 | 52 / 56 | 54 / 53 | 65 | 57 |
| II | 60 | 65 / 68 | 62 / 66 | 65 / 69 | 73 | 69 |
| III | 55 | 60 / 64 | 58 / 62 | 65 / 68 | 72 | 76 |
| IV | 56 | 66 / 70 | 61 / 75 | 69 / 72 | 71 | 78 |
| V | 78 | 85 / 88 | 82 / 89 | 88 / 89 | 91 | 98 |

The same fighter with no party, 20,000 fights a cell, four small fights averaged:

| Tier | No style | The Gun Is a Fist | Which Way Is Up | A Bullet with a Will | Sword Law | The Art of Cutting |
| --- | --- | --- | --- | --- | --- | --- |
| I | 50 | 60 / 60 | 57 / 62 | 58 / 57 | 76 | 61 |
| II | 49 | 66 / 68 | 60 / 75 | 60 / 73 | 74 | 66 |
| III | 34 | 47 / 48 | 37 / 58 | 43 / 60 | 66 | 71 |
| IV | 26 | 58 / 63 | 33 / 59 | 46 / 63 | 53 | 65 |
| V | 16 | 46 / 56 | 34 / 57 | 45 / 52 | 62 | 94 |

- **The fist never got the foe dizzy.** About 80% of its Strikes hit a foe with 1 Vertigo, where the Form gives nothing. With *Reload on the Beat* and *Elbow, Barrel, Knee* giving Vertigo, that's about 3% at Tier III.
- ***Elbow, Barrel, Knee* keeps its curse.** Trading the curse for the Vertigo cost the fist about 6 points alone at Tier II.
- ***Which Way Is Down* takes your Press.** In place of your Strike, as gambits usually are, it was slightly worse than never using it.
- ***Bullet Meets Bullet* at any distance** is worth about 4 points at Tier III, and *Still in the Air* 1 at most.
- **What to lower first.** *Shoot From the Fall*. It's worth up to 9 points at Tier III.
- **Not played by the script:** pushes, bands, cover, the curve of *Round the Corner*, *No Such Thing as a Fair Draw*, *It's Catching*, *The Argument* and the capstone.

`python3 tools/combat-sim/vertigo.py` runs the first table, and adding `alone` runs the second. `builds.py gunfighters`, further up this page, still plays the tree as it was before.

## Howl of the Cursed, tidied up

[Howl of the Cursed](styles.md#howl-of-the-cursed) got one idea to follow: *the beast is stronger than you, and it doesn't care who your friends are*. The Hide, being savage and the craving didn't change. Being savage used to be only bad, so The Beast now makes it worth the risk. No node hands out or takes small amounts of Flame any more.

One cursed fighter with three fighters of other styles: how many fights in 100 the party wins, before / after. 15,000 fights a cell over a Hard fight, a Deadly fight and a crowd. A gap of 2 or less can be chance.

| Tier | No style | The Beast | The Leash | The Curse |
| --- | --- | --- | --- | --- |
| I | 51 | 61 / 60 | 58 / 58 | 63 / 62 |
| II | 60 | 71 / 72 | 69 / 72 | 76 / 77 |
| III | 55 | 72 / 75 | 68 / 70 | 74 / 74 |
| IV | 56 | 79 / 80 | 71 / 73 | 80 / 82 |
| V | 78 | 90 / 92 | 88 / 89 | 91 / 94 |

The same fighter alone, on the Lone Hero rules, against an elite, two standard foes, or a standard foe and a mob:

| Tier | No style | The Beast | The Leash | The Curse |
| --- | --- | --- | --- | --- |
| I | 78 | 89 / 90 | 87 / 89 | 92 / 92 |
| II | 77 | 89 / 90 | 86 / 90 | 91 / 94 |
| III | 69 | 90 / 93 | 83 / 87 | 86 / 90 |
| IV | 64 | 91 / 92 | 87 / 90 | 87 / 94 |
| V | 57 | 91 / 94 | 86 / 92 | 86 / 95 |

- **A savage miss alone isn't too heavy.** It costs a lone beast 1 to 3 wins in 100. It comes up less than once a fight, because a Press can't miss.
- **Letting the Hide break is a fair bet.** A Tier III beast that is savage all fight, whatever its Hide has left, wins 75 in 100 in a party, the same as one that isn't. Before, it won 71 against 72.
- **The capstone's two ways are level.** Savage claws made *the beast wins* 1 to 3 points better, so its Hide is half again as big, not twice. *You win* gives up the claws and gets +2 damage, not +1. At Tier V they win 90 to 94 in a party either way.
- **The Pack had to be small.** A beast that deals your full Tier every turn was worth about 5 points in a party at Tier IV. Half of it is worth about 2.
- **What to lower first.** *Bad Blood*. Two damage at Tier III took a lone Curse from 90 to 93.
- **What the script leaves out.** Where people stand, pushes and throws, *Pounce*, *Shrug Off the Spears*, *Eat Like a Beast*, *Breathe First*, *Second Skin*, *Half-Changed*, *On My Terms*, *The Beast Learns*, *Fever* and *Turn on Them*.

`python3 tools/combat-sim/howl.py` explains how to run it. It lets anyone Declare, so don't compare it with the older style tables.

## Rider of the Endless Path, tidied up

[Rider of the Endless Path](styles.md#rider-of-the-endless-path) got one idea to follow: *one fighter with two bodies, and the road is your run-up*. Twelve things changed. The Form, Speed, the bond and the capstone didn't.

How many fights in 100 the party wins with one Rider and three fighters of other styles. Before / after, 12,000 fights a cell, three kinds of fight averaged. The Charge rides a beast here, The Bond a machine and The Endless Road a shade. Differences of 1 point are mostly luck.

| Tier | The Charge | The Bond | The Endless Road | No style | Sword Law |
| --- | --- | --- | --- | --- | --- |
| I | 56 / 63 | 60 / 59 | 56 / 57 | 51 | 65 |
| II | 64 / 69 | 67 / 67 | 67 / 69 | 59 | 72 |
| III | 62 / 68 | 62 / 65 | 63 / 66 | 55 | 72 |
| IV | 62 / 70 | 64 / 66 | 68 / 70 | 56 | 71 |
| V | 82 / 87 | 83 / 86 | 88 / 90 | 78 | 91 |

One Rider alone, 12,000 fights a cell, four kinds of fight averaged:

| Tier | The Charge | The Bond | The Endless Road | No style | Sword Law |
| --- | --- | --- | --- | --- | --- |
| I | 62 / 72 | 69 / 69 | 61 / 61 | 50 | 77 |
| II | 62 / 73 | 67 / 67 | 62 / 67 | 48 | 74 |
| III | 51 / 65 | 50 / 58 | 45 / 53 | 34 | 66 |
| IV | 38 / 62 | 41 / 49 | 46 / 46 | 26 | 53 |
| V | 27 / 53 | 30 / 44 | 43 / 54 | 16 | 61 |

- **The Charge was the weakest branch in long fights.** *Couched Blow* now counts every Speed, and the mount joins in with *Hooves, Wheels and Smoke*. Those two make most of the difference.
- **What you ride matters.** Three nodes do something different for a machine, a beast and a shade. In the new tree the kinds stay close in a party: 66, 68 and 64 wins in 100 at Tier III, and 88, 88 and 87 at Tier V. The beast leads a little alone.
- **The beast's bite works again.** It counted every attack, and since a Press always hits, it almost never bit. It now looks at your Strike or gambit.
- **Two rescues for the mount are gone.** *Get Up, Old Friend* and *Stubborn Thing* measured the same as nothing.
- ***Ram* and *Lance Through Plate* measure about zero.** They're there for the foe by a wall and the foe in heavy armour.
- **Not played by the script:** distances, walls, Prone, attacks on the mount, *Shot from the Saddle*, *Crack in the World* and the capstone. It assumes that a rammed foe crashes 7 times in 10.

`python3 tools/combat-sim/rider.py` runs the first table, and `rider.py 3000 alone` the second. `builds.py riders`, further up this page, still plays the tree as it was before.

## Twenty Five Purities, tidied up

[Twenty Five Purities Path](styles.md#twenty-five-purities-path) kept [the eye that can't close](#the-eye-that-cant-close), what each keystone costs you and its capstone. The nodes around them now follow one idea: you can see the flaw in anyone, and you can't stop seeing your own. Most nodes change your Clarity or what it does. Small gains of Flame became *a clear moment*, and the extra Armor lasts only while you're *unmarked*. Six immunities in Purity of Mind became three, *They See It Too* and *Broken Mirror* turn the eye on your foe, and only *Look Away* and *I Already Knew* handle the pain.

**Method.** One reader, each branch played to its keystone before anything else is bought. Fights won in 100, before / after, 3,000 fights a cell, three kinds of fight averaged. Differences of 1 or 2 points are mostly luck.

**In a party,** with three fighters of other styles:

| Tier | No style | Flesh | Sight | Mind | Water |
| --- | --- | --- | --- | --- | --- |
| I | 51 | 54 / 56 | 59 / 59 | 54 / 58 | 58 / 57 |
| II | 60 | 72 / 72 | 67 / 67 | 61 / 65 | 67 / 68 |
| III | 56 | 74 / 74 | 67 / 68 | 61 / 64 | 62 / 64 |
| IV | 56 | 84 / 81 | 70 / 70 | 62 / 64 | 70 / 69 |
| V | 78 | 93 / 91 | 88 / 88 | 84 / 84 | 87 / 87 |

**Alone,** as a Lone Hero:

| Tier | No style | Flesh | Sight | Mind | Water |
| --- | --- | --- | --- | --- | --- |
| I | 64 | 64 / 64 | 69 / 70 | 62 / 76 | 69 / 68 |
| II | 62 | 75 / 75 | 69 / 68 | 61 / 71 | 73 / 73 |
| III | 58 | 82 / 82 | 77 / 80 | 63 / 74 | 68 / 70 |
| IV | 56 | 93 / 88 | 85 / 87 | 66 / 74 | 76 / 76 |
| V | 53 | 94 / 90 | 91 / 92 | 75 / 83 | 86 / 85 |

- **It's about as strong as it was in a party.** Mind, the weakest branch, gained 2 to 4 points up to Tier IV.
- **Mind can fight alone now.** *They See It Too* does most of that. For a reader of Flesh or Sight on their own it adds 14 or 15 points at Tier I and 2 to 5 at Tiers IV and V, so it's a strong pick for anyone who came alone. In a party it adds 0 to 5.
- ***Pure Vessel* costs 3 Flame.** Cancelling a hit for nothing was most of Flesh's jump at Tier IV.
- **Looking hard is still a choice.** At Tier I, alone, it wins no more fights than not looking.
- **First things to change.** If *They See It Too* is too strong alone, let it work only at Clarity 2 or more. If Mind feels weak in a party, that's the first node to look at too.
- **Not played by the script:** what the keystones cost you, the capstone, moving and pushing, most statuses, and nodes that help allies. Mind and Water are worth more than the tables show, because their immunities and status clearing never come up. *Strike the Imperfection* and *Silent Rebuke* barely register.

`python3 tools/combat-sim/purities.py 3000` runs both tables. Anyone can Declare in it, so don't compare it with the older style tables.

## Pilgrim Fist, tidied up

[Pilgrim Fist](styles.md#pilgrim-fist) kept its Miles and Lessons, and got a theme for the rest: you lose, you learn, and you get up again. Songs now give movement, Miles or Defense and never Flame, and the singer hears them too. The merchant's branch gives a foe its own move back. Twenty-one nodes changed, moved or went, and one keystone changed.

One fighter of the style, played up one branch, in fights with foes that use their moves. The numbers are wins in 100, before / after, over three kinds of fight. In a party (6,000 fights a cell, 3,000 for Sword Law):

| Tier | No style | The Long Road | Troubadour's Rhythm | Merchant's Network | Sword Law |
| --- | --- | --- | --- | --- | --- |
| I | 51 | 55 / 55 | 56 / 59 | 57 / 61 | 65 |
| II | 60 | 65 / 65 | 68 / 69 | 65 / 67 | 72 |
| III | 56 | 62 / 64 | 69 / 70 | 61 / 64 | 71 |
| IV | 56 | 65 / 69 | 71 / 71 | 63 / 67 | 71 |
| V | 78 | 83 / 86 | 87 / 91 | 83 / 86 | 91 |

Alone (5,000 fights a cell):

| Tier | No style | The Long Road | Troubadour's Rhythm | Merchant's Network | Sword Law |
| --- | --- | --- | --- | --- | --- |
| I | 64 | 77 / 77 | 80 / 81 | 79 / 84 | 86 |
| II | 63 | 76 / 76 | 75 / 77 | 79 / 77 | 84 |
| III | 59 | 70 / 71 | 64 / 69 | 74 / 74 | 84 |
| IV | 56 | 81 / 82 | 66 / 74 | 71 / 81 | 82 |
| V | 54 | 81 / 87 | 72 / 78 | 79 / 86 | 94 |

- **It stays a step behind Sword Law,** as it should: pilgrims lose more than they win. In a party the troubadour catches up with it by Tier III.
- **A troubadour alone has a use for their songs.** They gain 5 to 8 points from Tier III, where the old songs only helped other people.
- **The first Miles matter most.** *Road Songs* and *Thank You for the Lesson* give 2 Miles each, and each is worth about 3 points.
- ***Seen That Before* is the merchant's big blow.** At twice your Tier it adds about 10 points alone. At your Tier it would add about 5.
- ***Drum in the Chest* is worth a point at most.**
- **What to lower first.** If the merchant is too strong alone, make *Seen That Before* deal extra damage equal to your Tier.
- **Not played by the script:** distances and free moves, being Prone, *Off the Beat*, *Shared Wager*, the status from *Seen That Before* and the capstone. The songs are worth more at a table where moving a friend out of trouble matters.

`python3 tools/combat-sim/pilgrim.py` prints the tables. The older `builds.py pilgrims`, and the tables in [Miles and Lessons](#miles-and-lessons), still play the tree from before.

## The Shadow Arts as a web

On 30 December 2026 the [Shadow Arts](styles.md#the-shadow-arts) stopped being four branches with 48 abilities. It's a ring of thirteen clans with 35: you start in your own clan and rob your neighbours. Eleven old abilities became part of the trick they improved, and sixteen are gone.

One fighter of each clan, with a build it can buy: its own trick, then the nearest tricks this script can see, its secret at Tier IV and the centre at Tier V. Wins in 100, in a party / alone, against the same foes as [the tidy-up](#the-shadow-arts-tidied-up).

| Clan | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| Moth | 55 / 73 | 76 / 92 | 77 / 93 | 82 / 96 | 91 / 99 |
| Bat | 53 / 72 | 67 / 80 | 72 / 84 | 78 / 94 | 90 / 99 |
| Wasp | 55 / 83 | 70 / 86 | 75 / 94 | 83 / 95 | 94 / 100 |
| Panther | 53 / 72 | 66 / 78 | 75 / 90 | 80 / 91 | 91 / 98 |
| Toad | 58 / 78 | 66 / 79 | 75 / 91 | 85 / 96 | 95 / 100 |
| Viper | 58 / 78 | 68 / 84 | 74 / 91 | 81 / 93 | 91 / 97 |
| Scorpion | 56 / 77 | 66 / 77 | 75 / 93 | 86 / 96 | 94 / 99 |
| Wolf | 62 / 90 | 71 / 92 | 72 / 91 | 79 / 97 | 92 / 99 |
| Fox | 55 / 77 | 72 / 92 | 76 / 94 | 85 / 98 | 94 / 99 |
| Centipede | 55 / 79 | 68 / 81 | 72 / 90 | 83 / 92 | 95 / 99 |
| Lizard | 59 / 79 | 69 / 80 | 77 / 89 | 82 / 95 | 93 / 100 |
| Stone Beetle | 64 / 87 | 72 / 88 | 71 / 89 | 79 / 94 | 93 / 100 |
| Spider | 60 / 82 | 71 / 84 | 74 / 90 | 80 / 93 | 91 / 98 |
| **Average, now** | 57 / 79 | 69 / 84 | 74 / 91 | 82 / 95 | 92 / 99 |
| Average, the four branches | 59 / 80 | 72 / 86 | 71 / 84 | 78 / 94 | 91 / 97 |
| Best clan less the worst, now | 11 / 18 | 10 / 15 | 6 / 10 | 7 / 7 | 5 / 3 |

- **The web is about as strong as the branches were.** It's a point or two weaker up to Tier II, and 3 or 4 points stronger at Tiers III and IV, once there are more tricks to steal and then the secrets.
- **Wolf and Fox needed help.** With obsessions like everyone else's, the Wolf won 68 and 74 in a party at Tiers III and IV, and the Fox 70 and 79. From Tier III their obsession now adds the whole Tier, not half.
- **Clans are closest late.** At Tier I alone there are 18 points between a Wolf, who always has prey, and a Bat. By Tier V alone there are 3.
- **No limit on stealing.** A limit of six clans made everybody 3 or 4 points weaker from Tier III and widened the gaps between clans, so there isn't one. XP is the limit.
- **First things to change.** If a secret is the only reason to choose a clan, the clan's Tier III step needs work. If Wolves lead at your table, give them half the Tier again and a boon.
- **Not played by the script:** the map and moving, stolen traps and voices, *Wasp's Eye*, *Fox Voice*, *Borrowed Face*, *Stone Beetle Skin* and the capstone. The secrets are a rough reading of their words.

`python3 tools/combat-sim/shadow_web.py 1500` prints the table in about two minutes, and `plain` adds each clan without its secret. `shadow_arts.py` still plays the four branches.

## Pilgrim Fist's uneven roads

On 30 December 2026 [Pilgrim Fist](styles.md#pilgrim-fist) became six roads that split and never rejoin, with one destination. They aren't level on purpose: a longer walk ends in a stronger ability. One fighter of the style walks one road, with nothing from the others. Wins in 100, in a party / alone, over the same fights as [the tidy-up](#pilgrim-fist-tidied-up) (6,000 fights a cell, 3,600 at Tier III). XP is what the whole road costs, with the Form and the capstone.

| Road | XP | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- |
| No style | | 55 / 59 | 55 / 55 | 73 / 54 |
| Road Stance only | 3 | 56 / 65 | 58 / 64 | 75 / 59 |
| The Steep Path | 30 | 61 / 69 | 61 / 66 | 76 / 62 |
| The Festival Road | 33 | 64 / 69 | 65 / 67 | 79 / 62 |
| The Funeral Road | 37 | 67 / 70 | 70 / 66 | 82 / 65 |
| The Back Road | 37 | 57 / 65 | 59 / 72 | 75 / 67 |
| The Lonely Road | 37 | 58 / 66 | 59 / 74 | 76 / 76 |
| The Long Way Round | 41 | 61 / 72 | 63 / 80 | 76 / 75 |
| The staff trail, a dead end | 19 | 59 / 66 | 63 / 71 | 77 / 71 |
| Sword Law | | 72 / 84 | 71 / 82 | 84 / 88 |

Two strong things on one fighter, at Tier V:

| Together | Party | Alone |
| --- | --- | --- |
| The Long Way Round, and the staff trail | 77 | 76 |
| The Lonely Road, and the staff trail | 78 | 82 |
| The Lonely Road, and the Back Road | 76 | 79 |
| The Steep Path, and the staff trail | 81 | 79 |
| The Long Way Round, and the Lonely Road | 79 | 85 |

- **The strong abilities don't pile up.** *Every Mile Behind It*, *Gone by Morning* and *Get Back Up* all spend the same Miles, so the staff trail adds about a point to the Long Way Round. The best pair is *Get Back Up* with *Seen That Before*. That's two whole roads, 68 XP with the capstone, and it still loses to Sword Law.
- **No road is worse than Road Stance alone,** though the Back Road is only level with it in a party. The songs help a party most, as they should.
- ***Gone by Morning* costs 3 Miles for a reason.** At 2 Miles it wins 82 in 100 alone, the best single road by far.
- ***Every Mile Behind It* is +3 a Mile.** At +2 it adds about 4 points less alone.
- ***Walking Staff* lost its damage penalty.** With it, the staff was worse than nothing at Tier I.
- **First things to change.** If the Back Road feels weak in a party, let *Gone by Morning* work before you know the foe's Lesson. If the staff trail is too good for its 16 XP, make it +2 a Mile.
- **Not played by the script:** distances and moving, being Prone, *Off the Beat*, *Shared Wager*, healing between fights, the Halo 6 that *Song for the Fallen* needs (so the Funeral Road looks a little better here than it is) and the capstone.

`python3 tools/combat-sim/pilgrim_roads.py` prints the tables. `pilgrim.py` still plays the tree from before.

## Pankrash as rings

On 30 December 2026 [Pankrash Circle Fighting](styles.md#pankrash-circle-fighting) lost its three branches. Its abilities stand on rings round the capstone now, and any two on a ring open the next one in. Of its 34 abilities 22 are left: eight went into others and four are gone. That gives more for the same XP, so the test compares fighters with the same XP: 9, 17, 34, 52 and 72 at Tiers I to V.

Seven ways of buying through the rings were played against four through the old branches. Wins in 100, from the weakest way to the strongest, over the same fights as [the uneven roads](#pilgrim-fists-uneven-roads). Each way fought 2,100 times a cell, which is good to about 2 points.

| Tier | Party, rings | Party, branches | Alone, rings | Alone, branches |
| --- | --- | --- | --- | --- |
| I | 58–64 | 59–63 | 94–95 | 94–95 |
| II | 70–76 | 68–75 | 92–94 | 93–94 |
| III | 66–74 | 66–71 | 91–94 | 92–93 |
| IV | 72–78 | 66–79 | 78–81 | 76–79 |
| V | 80–84 | 77–85 | 67–69 | 65–71 |

- **It's as strong as it was,** with a third fewer abilities to read.
- **The worst case is a fighter who buys mostly what the script can't play:** goading, dragging, taking weapons, guarding friends. With a party they win 64 in 100 at Tier III, 65 at Tier IV and 78 at Tier V, and a fighter with no style wins 54, 55 and 72.
- **Archers are still its bad day.** Against nothing but archers it adds 5 points at most.
- **Holding someone doesn't pay for itself in Flame early.** A fighter who grabs with 6 Flame has none left for the Turn and loses 6 to 9 points. Waiting for 9 costs nothing.
- **The quickest way to the capstone is 50 XP** with the Form (46 before). The whole tree is 101.
- **Not played by the script:** throws and hazards, being Prone, Hatred, Disarmed, allies' Strikes turned, *Arrows Too* and the capstone.

`python3 tools/combat-sim/pankrash_rings.py` runs the table for both trees. `pankrash.py` still plays the branches one by one.

**The Form, shortened.** On 31 December 2026 "you can't be pushed, pulled or knocked Prone" left the Form and became *Not One Step*, a Tier I ability. Play mode's own fights, 40 for each of three groups in each of four encounters, were played with it and without it on the same dice. The share of fights won was the same in every one, and a party ended with at most 2 points less HP. One matchup cares a lot: a lone Tier III fighter in the Prison of Air ends with 97% HP with it and 66% without.

## Crashing Wave as currents

On 31 December 2026 [Invincible Heavy Crashing Wave](styles.md#invincible-heavy-crashing-wave) lost its three branches. Its abilities lie on four currents that meet and split on the way down, and in a fight each one works only while your Depth is at least its Tier. Of its 34 abilities 20 are left: six went into others and eight are gone. That gives more for the same XP, so the test compares fighters with the same XP: 9, 17, 32, 49 and 66 at Tiers I to V, on top of the Form.

A beggar for each current was played against one for each old branch. Wins in 100, from the weakest to the strongest, in the same fights. Each fought 960 times a cell, which is good to about 3 points.

| Tier | Party, currents | Party, branches | Party, no style | Alone, currents | Alone, branches | Alone, no style |
| --- | --- | --- | --- | --- | --- | --- |
| I | 87–89 | 87–89 | 83 | 78–83 | 78–83 | 79 |
| II | 84–89 | 83–88 | 77 | 81–90 | 80–90 | 79 |
| III | 91–93 | 88–92 | 84 | 92–95 | 87–94 | 82 |
| IV | 90–93 | 90–91 | 81 | 91–92 | 89–92 | 83 |
| V | 91–93 | 91–92 | 80 | 97–98 | 96–97 | 91 |

- **The best way through is as strong as it was,** and the others have caught up with it. Over all Tiers a current adds 9 to 10 points with a party and 5 to 8 alone. The old branches added 7 to 9 and 4 to 8.
- **The Rip is weakest alone at Tiers I and II,** where there's often nobody to throw anyone into.
- **Sinking is quick enough.** With a crowd at Close you start at Depth 2, and one cup a turn makes it 3 on the second turn. Someone with a purse of 2 gets little out of the style, as before.
- **The quickest way to the capstone is 30 XP** with the Form, straight down one current. The whole tree is 101.
- **Not played by the script:** *Whatever's to Hand*, the capstone, and choosing where to leave people. It pushes only when that would hurt.

`python3 tools/combat-sim/crashing_currents.py 960 sea:flood sea:rip sea:jug sea:blood now:wave now:low now:off` runs the table. `crashing_wave.py` still plays the branches one by one.

## Ki Rata as a point

On 31 December 2026 [Ki Rata](styles.md#ki-rata) became a funnel. Its rows are six, five, four and three wide, two abilities side by side open the one between them, and any one keystone opens the capstone. Of its 33 abilities 19 are left: eleven went into others and three are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 800 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Left side, now | 71 | 87 | 82 | 89 | 90 | 98 | 99 | 98 | 99 | 98 |
| Points branch, before | 67 | 80 | 86 | 95 | 92 | 87 | 89 | 99 | 100 | 96 |
| Middle, now | 73 | 87 | 79 | 88 | 91 | 98 | 99 | 96 | 97 | 98 |
| Time Stop branch, before | 72 | 83 | 82 | 86 | 91 | 97 | 98 | 96 | 98 | 96 |
| Right side, now | 74 | 85 | 80 | 85 | 88 | 98 | 99 | 98 | 99 | 90 |
| Gentle Forms branch, before | 65 | 81 | 77 | 86 | 92 | 87 | 96 | 96 | 99 | 99 |
| Sword Law | 65 | 73 | 72 | 71 | 86 | 85 | 82 | 85 | 81 | 89 |

- **It's still the strongest style** at Tiers I to IV, and better than it was at Tiers I and II. At Tier V the Art of Cutting wins more often in a party (97), as before.
- **The left side is about 6 lower at Tier IV.** Any Strike that dropped its target used to repeat. Now only *Ten-Point Blow* does, once a fight. If that's too low at the table, let *Eight Points* deal more.
- **The right side is 4 lower at Tier V** in a party and 9 lower alone, but the script can't play *Silent Voice* or *The 46th Strike*.
- **Where you start matters early.** Those three all begin with *Breathing Method* and *Coil Away*. *Count the Points* and *One-Point Blow* first wins 61 at Tier I, and *Slow, Frightening Form* and *Monk's Silence* first wins 55. Both catch up by Tier III.
- **The quickest way to the capstone is 55 XP** with the Form (53 before). The whole tree is 100.
- **Not played by the script:** *Pin-Prick*, *Two-Point Blow*'s reach, *Conservation of Life*, *Wings on the Breath*, *Monk's Silence* giving your focus back, and being hunted.

`python3 tools/combat-sim/ki_rata_point.py 800` runs the table for both trees. `ki_rata.py` still plays the branches one by one.

## Ki Rata with 28 abilities

On 1 January 2027 [Ki Rata](styles.md#ki-rata) grew from 20 abilities to 28, and most of the old ones changed. *Single Point* gives an extra action instead of damage, the limit is 1 + your Resolve instead of your Tier + 2 (or 6 if that was higher), and every ability needs Total Concentration. The test compares fighters with the same XP, 12, 20, 37, 55 and 76 at Tiers I to V with the Form, and a Resolve of 3 unless the row says otherwise.

Wins in 100. Each fighter fought 1,200 times in each kind of fight, which is good to about 3 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sword Law | 67 | 73 | 73 | 73 | 86 | 87 | 83 | 81 | 81 | 89 |
| Left side, before | 72 | 86 | 85 | 89 | 93 | 97 | 98 | 97 | 99 | 98 |
| Left side, now | 57 | 73 | 83 | 86 | 88 | 83 | 91 | 97 | 98 | 96 |
| Middle, before | 75 | 86 | 78 | 90 | 92 | 98 | 99 | 96 | 96 | 98 |
| Middle, now | 57 | 70 | 81 | 87 | 92 | 84 | 89 | 96 | 95 | 96 |
| Right side, before | 71 | 85 | 83 | 87 | 87 | 97 | 99 | 98 | 99 | 90 |
| Right side, now | 61 | 71 | 65 | 69 | 81 | 84 | 90 | 80 | 76 | 69 |
| Left side, *Two-Point Blow* never hits twice | 57 | 73 | 69 | 74 | 81 | 83 | 91 | 80 | 84 | 76 |
| Middle, *Two-Point Blow* never hits twice | 57 | 70 | 66 | 75 | 84 | 84 | 89 | 75 | 68 | 80 |
| Left side, Resolve 1 | 52 | 66 | 80 | 74 | 82 | 77 | 80 | 97 | 94 | 92 |
| Left side, Resolve 5 | 57 | 71 | 87 | 88 | 91 | 86 | 83 | 98 | 98 | 97 |

- **It starts weaker.** At Tiers I and II Ki Rata wins 10 to 18 fewer fights in 100 than it did in a party. It's now behind Sword Law at Tier I and about level with it at Tier II.
- **From Tier III, *Two-Point Blow* decides it.** The left side and the middle have it, and win about as often as the old tree did: 8 to 14 ahead of Sword Law in a party at Tiers III and IV. The second hit alone is worth 12 to 15 there. Without it they'd be level with Sword Law or a little behind.
- **The size of the second hit hardly matters.** A quarter of the damage, or your Tier + 1, is still worth about 10. It's the extra action every turn having a sure hit to go into.
- **The right side is the weak one,** 4 to 9 behind Sword Law from Tier III, because it doesn't pass through *Two-Point Blow*.
- **Resolve matters now.** For the left side, going from 1 to 3 is worth 3 to 12 at every Tier in a party. Going from 3 to 5 is worth less.
- **Total Concentration comes back at the start of your turn,** so losing it on a foe's turn never costs you the extra action. It does cost you *Coil Away* and the other interrupts until then, and leaves you Exposed.
- **Not played by the script:** *Pin-Prick*, *The 46th Strike*, *Silent Voice*, *Monk's Silence*, *Your Own Life Too* and being hunted. So the right side is a little better than it looks here.

`python3 tools/combat-sim/ki_rata_thirty.py 400` runs the table. `resolve=1` changes the Resolve, and `keep=tp` turns off the second hit.

## Krayu Mat as a way out

On 31 December 2026 [Krayu Mat](styles.md#krayu-mat) became an angel coming out of its armour. Three stages go up the middle, each stage opens the two wings beside it, and Aguray Mat goes down from the Form as a flower of five petals. It has 22 abilities instead of 39, one of them new. Twelve old ones went into others and six are gone. That gives more for the same XP, so the test compares angels with the same XP: 9, 17, 34, 52 and 72 at Tiers I to V, with the Form.

Wins in 100, in the same fights. One angel takes each of the eight Iron and Breath Disciplines in turn, beside three others in a party and then alone, for 2,560 fights in each cell. That's good to about 1 point. The first row has no style at all. Foes have a quarter more HP when the angel is alone, or it would win nearly every fight.

| Angel | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| No style | 83 | 79 | 85 | 82 | 82 | 70 | 67 | 69 | 64 | 72 |
| The falling wing first, now | 91 | 88 | 94 | 92 | 93 | 85 | 91 | 99 | 98 | 97 |
| Wings branch, before | 91 | 87 | 91 | 90 | 92 | 85 | 87 | 91 | 95 | 94 |
| Big foes first, now | 90 | 85 | 94 | 91 | 92 | 82 | 88 | 98 | 98 | 96 |
| Twin Soul branch, before | 86 | 82 | 93 | 90 | 94 | 81 | 84 | 96 | 96 | 97 |
| Aguray Mat first, now | 83 | 86 | 94 | 94 | 92 | 73 | 88 | 95 | 95 | 95 |
| Aguray Mat branch, before | 86 | 87 | 93 | 90 | 90 | 76 | 88 | 91 | 89 | 92 |

- **In a party it's level or up to 4 better.** Alone it's up to 8 better at Tier III and up to 6 at Tier IV.
- **Aguray Mat first is 3 lower at Tier I.** It has only two petals then, and *Falling Petals* went into *Light Before the Dark* at Tier II. It catches up at Tier II.
- **If it's too strong,** make *Twin Soul Form* add your Tier from Tier IV instead of Tier III. That's where the lone angel's lead comes from.
- ***The Wing Closes*** is the new ability, and it made no difference that this test can see.
- **The quickest way to the capstone is 45 XP** with the Form (50 before).
- **Holding *The Holy Plum Blossom* open** was added after this table. An angel who saves their soul for the flower and holds it wins the same share of ordinary party fights as before, within 1 point. When foes have half as much HP again, the angel wins 2 more in 100. The soul runs out after a round or two. That was 640 fights in each cell, at Tiers IV and V.
- **Two upgrades went on 1 January 2027:** *Both Souls Strike* and *Nothing Left but Fire*. An angel who puts that XP into the next abilities instead wins the same share of fights, within 1 point, at Tiers III to V, in a party and alone. `python3 tools/combat-sim/krayu_two.py 1280 t=345` prints it.
- **Not played by the script:** the capstone, height, hiding and ambushes.

`python3 tools/combat-sim/krayu_wings.py 2560` runs the table for both trees, with keystones that add nothing to their Form. `krayu.py` still plays the old branches one by one.

### Five small stages

Later on 1 January 2027 the true form went from three stages to five smaller ones, and Wings stopped giving your Strikes reach. *Petal Shield* got a price and gives more vigor, *Light Before the Dark* lost its fire, *Not While I Burn* took the place of *Stiff Sadness*, and *The Holy Plum Blossom* no longer burns as it closes. The fights are the same kind as above, 2,560 in each cell, and the angel spends one action a turn on opening up.

| Angel | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| No style | 82 | 78 | 82 | 79 | 81 | 70 | 67 | 67 | 63 | 72 |
| The falling wing first, before | 90 | 86 | 94 | 90 | 93 | 84 | 90 | 98 | 97 | 96 |
| The falling wing first, now | 85 | 80 | 91 | 87 | 90 | 77 | 82 | 94 | 90 | 93 |
| Big foes first, before | 90 | 84 | 92 | 89 | 92 | 81 | 87 | 98 | 96 | 95 |
| Big foes first, now | 84 | 78 | 90 | 86 | 90 | 73 | 78 | 92 | 89 | 92 |
| Aguray Mat first, before | 83 | 85 | 93 | 94 | 91 | 72 | 87 | 93 | 94 | 94 |
| Aguray Mat first, now | 83 | 85 | 91 | 91 | 88 | 72 | 86 | 89 | 91 | 92 |

- **The climbers lost 2 to 6 in a party and 3 to 9 alone,** most of it at Tiers I and II. At Tier II a climber in a party is only 0 to 3 ahead of having no style. Aguray Mat lost up to 3 in a party and up to 4 alone.
- **The last two stages are barely worth it in a party.** An angel who stops at the Crown wins 1 more in 100 than one who goes on, because of the −2 Defense. Without that price, going all the way wins about 1 more than it does now. That was 1,920 fights in each cell.
- **Opening up faster helps early.** With two actions a turn spent on it, climbers win about 2 more at Tiers I and II in a party, and 5 to 6 more alone. Later in a party it makes no difference.
- ***Petal Shield*'s vigor fits.** Twice your Tier is under everyone's vigor limit up to Tier III. Later a fighter with no vigor left has room for 7 or 8 of the 8 at Tier IV, and 8 or 9 of the 10 at Tier V.

`python3 tools/combat-sim/krayu_five.py 2560` prints the table.

## Howl of the Cursed as a moon

On 31 December 2026 [Howl of the Cursed](styles.md#howl-of-the-cursed) became one moon that fills from left to right. Of its 34 abilities 19 are left: ten went into others and five are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,500 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| High on the moon, now | 61 | 72 | 73 | 79 | 92 | 79 | 82 | 83 | 90 | 98 |
| The Beast branch, before | 61 | 71 | 73 | 82 | 90 | 80 | 82 | 85 | 92 | 95 |
| Across the middle, now | 61 | 72 | 76 | 84 | 93 | 80 | 79 | 88 | 94 | 98 |
| The Leash branch, before | 58 | 71 | 73 | 79 | 92 | 79 | 81 | 86 | 92 | 96 |
| Low on the moon, now | 62 | 75 | 79 | 87 | 94 | 81 | 82 | 90 | 96 | 98 |
| The Curse branch, before | 61 | 75 | 76 | 85 | 94 | 81 | 83 | 85 | 94 | 98 |
| Sword Law | 65 | 72 | 71 | 71 | 85 | 87 | 83 | 84 | 82 | 89 |

- **It's as strong as it was.** Nearly every number is within the test's error of the branch it came from.
- **The low road leads by 3 to 5 at Tier III.** *The Bite* gives +2 damage from there. If that's too much at the table, make it +1.
- **The high road is 3 lower at Tier IV** in a party, but the script can't play *Pounce*, throws or being Prone, and that's where the high road has the most of them.
- ***Come Back* mends your Tier now,** not twice your Tier. At twice it put the middle 5 ahead at Tier III.
- **The quickest way to the capstone is 43 XP** with the Form (50 before).
- **Not played by the script:** *Claws Come Out*, *Turn on Them*, *The Beast Learns*, choosing to mend the Hide first, and where people stand.

`python3 tools/combat-sim/howl_moon.py 1500` runs the table for both trees. `howl.py` still plays the branches one by one.

## Vertigo Bullet as a spiral

On 31 December 2026 [Vertigo Bullet](styles.md#vertigo-bullet) became three grooves that spiral out from the gun. Each ability opens the next on its groove, the first two on each groove also open one on the groove beside it, and any one keystone opens the capstone. Of its 36 abilities 18 are left: twelve went into others and six are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 900 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Gold first, now | 53 | 67 | 69 | 77 | 88 |
| The Gun Is a Fist branch, before | 56 | 68 | 64 | 70 | 85 |
| Teal first, now | 56 | 66 | 69 | 76 | 88 |
| Which Way Is Up branch, before | 57 | 67 | 64 | 71 | 86 |
| Red first, now | 54 | 66 | 69 | 81 | 93 |
| A Bullet with a Will branch, before | 54 | 69 | 72 | 76 | 89 |
| Red, then a ricochet into gold, now | 55 | 66 | 75 | 82 | 91 |
| The best mix of branches, before | 60 | 69 | 70 | 78 | 90 |
| Sword Law | 68 | 73 | 71 | 72 | 85 |
| Art of Cutting | 57 | 68 | 76 | 78 | 97 |

- **The best way out is about as strong as the best mix was.** It's within 5 points at every Tier: 5 behind at Tier I, 5 ahead at Tier III and 4 ahead at Tier IV.
- **Every groove alone beats its old branch at Tiers IV and V,** by 2 to 7 points.
- **Fighting alone,** the best way out wins 75, 85, 86, 99 and 100 in 100, against 77, 86, 87, 92 and 98 before.
- **Two abilities were too strong to fold in.** *Say It and Fire* gave red 4 points more, so it's gone. *Through One, Into the Next* gave 3 more on a Tier I ability, so it went into *Will in the Bullet*.
- **What to lower first.** If red runs away with your fights, take the curse off *Bullet Meets Bullet* at any distance but Close.
- **The quickest way to the capstone is 40 XP** with the Form, or 32 with a ricochet (49 before).
- **Not played by the script:** pushes, cover, *Round the Corner*'s curve, *Faster Than the Fist* and the capstone.

`python3 tools/combat-sim/vertigo_spiral.py 900` runs the table for both trees. `vertigo.py` still plays the branches one by one.

## Flying Snow as a snowflake

On 31 December 2026 the three branches of [Flying Snow](styles.md#flying-snow) became [a snowflake](styles/flying-snow.md#the-snowflake): six arms of four abilities round the Form, joined by a ring at Tier II. Of its 31 abilities 24 are left. Five went into others and two are gone. Three got stronger to become keystones: *Light Again*, *Storm Rider* and *Laughing All the Way*.

Eight ways of buying through the snowflake were played against four through the old branches, with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Wins in 100, from the weakest to the strongest, in the same fights. Each fought 450 fights of each kind at each Tier. Differences of 2 points are mostly luck.

| Tier | Party, snowflake | Party, branches | Party, no style | Alone, snowflake | Alone, branches | Alone, no style |
| --- | --- | --- | --- | --- | --- | --- |
| I | 53–65 | 55–66 | 50 | 68–84 | 69–81 | 64 |
| II | 64–72 | 64–73 | 60 | 67–88 | 67–86 | 62 |
| III | 66–71 | 65–71 | 55 | 79–93 | 75–89 | 58 |
| IV | 71–77 | 68–76 | 57 | 74–91 | 79–91 | 56 |
| V | 82–87 | 82–88 | 71 | 77–93 | 80–93 | 52 |

How much each keystone's fighter gains over one with no style, over all Tiers:

| Goes for first | Party | Alone |
| --- | --- | --- |
| *Flight* | 12 | 29 |
| *Light Again* | 12 | 26 |
| *Storm Rider* | 10 | 23 |
| *Avalanche* | 13 | 26 |
| *Laughing All the Way* | 14 | 20 |
| *You Can't Hit Snow* | 11 | 25 |
| A mix of everything | 15 | 29 |
| The best mix of the old branches | 16 | 29 |

- **The strongest fighter is no stronger than before,** in a party or alone.
- **You Can't Hit Snow holds up alone now.** It wins 93 and 91 fights in 100 at Tiers III and IV. The old Leaf branch won 78 and 79. The way to it goes through *Tired of Chasing*, and *High Ground Always* is next door on the ring.
- **Laughing All the Way is weakest alone,** at 74 to 79 from Tier III. In a party it's one of the best, because the others can hit whoever is chasing you.
- **Light Again every time changes little.** You still have to gather the Drift again before the next big crash.
- **More Drift for a miss is worth nothing,** because you can only hold 3. That's why *Laughing All the Way* fills you up at once instead.
- **The quickest way to the capstone is 50 XP** with the Form: one arm, then across the ring and out to the next tip.
- **Not played by the script:** pushes, hiding, areas, real height, *Wind's Ear*, *Leap the Field*, *Lead Them a Dance*, *Flight*, what *Storm Rider* itself adds, *Avalanche*'s stun and the capstone.

`python3 tools/combat-sim/flying_snowflake.py 450` runs the table for both trees. `flying_snow.py` still plays the branches.

## Demon Flips the Cart as a climbing fire

(The tree has changed since: see [Demon Flips the Cart with thirty-one abilities](#demon-flips-the-cart-with-thirty-one-abilities)).

On 31 December 2026 [Demon Flips the Cart](styles.md#demon-flips-the-cart) became one fire, where each flame lights the ones above that its tips touch. Of its 37 abilities 18 are left: 14 went into others and five are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the fights of *Demon Flips the Cart, tidied up*. Each figure comes from 800 fights, which is good to about 3 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Left first, now | 86 | 83 | 88 | 88 | 89 | 89 | 86 | 92 | 89 | 96 |
| Lift the Cart, before | 86 | 83 | 90 | 89 | 88 | 89 | 86 | 92 | 88 | 91 |
| Middle first, now | 87 | 84 | 90 | 89 | 87 | 90 | 90 | 95 | 93 | 95 |
| Hold the Bridge, before | 87 | 81 | 87 | 86 | 87 | 90 | 85 | 88 | 88 | 92 |
| Right first, now | 85 | 81 | 89 | 89 | 87 | 90 | 82 | 89 | 86 | 88 |
| Last Meal, before | 85 | 85 | 88 | 88 | 89 | 90 | 87 | 85 | 82 | 88 |
| Throwing and holding, now | 87 | 83 | 92 | 89 | 89 | 90 | 86 | 96 | 93 | 96 |
| Throwing and holding, before | 87 | 83 | 90 | 87 | 88 | 90 | 86 | 90 | 88 | 94 |
| No style | 82 | 76 | 83 | 82 | 79 | 78 | 70 | 76 | 74 | 84 |

- **In a party every way up is within 4 of the branch it came from.**
- **Alone, the middle gains 5 to 7 from Tier II to IV,** because *Steaming Body* and *Hot to Touch* now do what used to take four abilities. If that's too much at the table, take the burn for a foe that misses you out of *Hot to Touch* first.
- **The right is 4 or 5 lower at Tier II,** because the fire spreads to your foes only from *Fire in the Belly* at Tier III. After that it's level or ahead.
- **The quickest way to the capstone is 43 XP** with the Form. An earlier count here said 46, because the script counted the Form twice.
- **Not played by the script:** *Steam Cloud*, *Last Meal*'s explosion and the capstone.

`python3 tools/combat-sim/demon_fire.py 800` runs the table for both trees. `demon.py` still plays the old branches one by one.

## Demon Flips the Cart with thirty-one abilities

On 1 January 2027 the fire of [Demon Flips the Cart](styles.md#demon-flips-the-cart) went from 20 abilities to 31. Abilities that did two or three things were split, so each does one, and there are more things to do with the strength. The Form and the capstone are as they were. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,400 times in each kind of fight, which is good to about 3 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Left first | 86 | 78 | 85 | 84 | 89 | 85 | 81 | 88 | 85 | 87 |
| Middle first | 87 | 82 | 88 | 88 | 92 | 85 | 87 | 89 | 92 | 92 |
| Right first, starving | 86 | 79 | 85 | 83 | 88 | 84 | 79 | 81 | 86 | 90 |
| Right first, fed, with *Bellows* | 86 | 83 | 88 | 86 | 90 | 85 | 83 | 88 | 90 | 92 |
| Throwing and holding | 86 | 81 | 89 | 88 | 91 | 85 | 84 | 92 | 91 | 93 |
| Left first, before | 86 | 81 | 89 | 88 | 92 | 85 | 84 | 91 | 86 | 90 |
| Middle first, before | 87 | 82 | 89 | 87 | 90 | 85 | 87 | 90 | 92 | 91 |
| Right first, before | 87 | 83 | 88 | 84 | 90 | 86 | 85 | 88 | 88 | 89 |
| Throwing and holding, before | 86 | 81 | 89 | 86 | 90 | 85 | 84 | 92 | 90 | 91 |
| No style | 82 | 77 | 81 | 79 | 83 | 74 | 69 | 73 | 73 | 79 |

- **Mixing two sides is as good as before or a little better.** So is the middle on its own.
- **Only throwing costs 2 to 4 at Tiers II to IV.** *Ox in the Arms* is the strongest ability at Tier II, and a thrower who skips it feels that.
- **Starving alone is the weakest way up at Tier III,** 81 where it was 88. Strikes can be clashed again while you're burning empty, and the bonus to hit is gone. Feeding the fire with *Bellows* instead stays level with the old tree.
- **The quickest way to the capstone is 43 XP** with the Form, the same as before. The whole tree is 148.
- **Not played by the script:** *Flip the Cart*, *Steam Cloud*, *Last Meal*'s explosion, cover, the immunities and the capstone.

`python3 tools/combat-sim/demon_thirty.py 1400` runs the table for both trees.

## Murderous Blade with thirty-one abilities

On 1 January 2027 the heart of [Murderous Blade](styles.md#murderous-blade) went from 18 abilities to 31. Abilities that did two or three things were split, so each does one, and two keystones became bigger moves. The Form and the capstone are as they were. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,200 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Drinking first | 67 | 78 | 76 | 81 | 91 | 85 | 88 | 86 | 82 | 94 |
| Paying first | 65 | 78 | 76 | 78 | 89 | 85 | 85 | 82 | 78 | 90 |
| Starving first | 66 | 79 | 75 | 82 | 90 | 85 | 90 | 91 | 91 | 91 |
| Starving, then drinking | 67 | 79 | 76 | 79 | 92 | 85 | 89 | 81 | 78 | 94 |
| Fear first | 66 | 76 | 73 | 82 | 89 | 85 | 85 | 87 | 89 | 89 |
| Drinking first, before | 65 | 78 | 78 | 83 | 93 | 85 | 87 | 86 | 90 | 92 |
| Starving first, before | 66 | 79 | 79 | 84 | 90 | 85 | 89 | 90 | 91 | 89 |
| Fear first, before | 66 | 76 | 73 | 80 | 90 | 86 | 85 | 88 | 88 | 93 |
| No style | 52 | 61 | 54 | 57 | 73 | 63 | 64 | 59 | 55 | 53 |

- **In a party it's level with the old tree,** within 2 at most Tiers and 5 behind at worst.
- **Alone, the ways up that lean on *Thirsting Steel* dip at Tier IV,** to 78 where the lowest was 85. It costs up to three drinks of your own blood, and it waits for Halo 6. They catch up again at Tier V.
- **Starving alone is as strong as it was,** 91 at Tiers III to V.
- ***Let It Starve* is worth about nothing here.** Most of the fights are over before Hunger gets to 5.
- **The quickest way to the capstone is 50 XP** with the Form, the same as before. The whole tree is 146.
- **Not played by the script:** *It Moves by Itself*, *Blood Answers Blood*, *It Won't Let Go*, *It Pulls You On*, *Follow the Trail* and *Fresh Kill*.

`python3 tools/combat-sim/blade_thirty.py 1200` runs the table for both trees, and `blade_thirty.py cheapest` counts the XP.

## Head of John as a cracking wall

The tree has changed since (see [Head of John with thirty-one abilities](#head-of-john-with-thirty-one-abilities)).

On 31 December 2026 [Head of John](styles.md#head-of-john) became a temple wall that cracks from three studs. Of its 34 abilities 19 are left: eleven went into others and four are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,500 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Left stud first, now | 67 | 73 | 76 | 80 | 88 | 88 | 83 | 84 | 90 | 92 |
| The Force, before | 67 | 75 | 76 | 80 | 89 | 87 | 82 | 84 | 90 | 93 |
| Middle stud first, now | 66 | 74 | 78 | 80 | 91 | 86 | 82 | 84 | 90 | 93 |
| The Skin, before | 67 | 73 | 72 | 80 | 89 | 88 | 83 | 79 | 90 | 93 |
| Right stud first, now | 67 | 74 | 69 | 80 | 88 | 84 | 78 | 76 | 83 | 89 |
| The Life, before | 66 | 73 | 70 | 79 | 87 | 84 | 78 | 76 | 83 | 90 |
| Sword Law | 65 | 72 | 71 | 71 | 85 | 87 | 83 | 84 | 82 | 89 |

- **Nearly every figure is within 2 of what it was.** The exception is the middle stud at Tier III, 5 or 6 better, because *Callused Scalp* now also breaks weapons from there.
- **If the middle is too strong at the table,** let weapons break from Tier IV instead.
- **The quickest way to the capstone is 43 XP** with the Form. An earlier count here said 46, because the script counted the Form twice.
- **Not played by the script:** pushes, Prone, stuns, the immunities, *Ring the Skull*, a lost clash with *Stone Brow*, how far *Forehead Beam* reaches, and the capstone.

`python3 tools/combat-sim/john_wall.py 1500` runs the table for both trees. `head_of_john.py` still plays the branches one by one.

## Head of John with thirty-one abilities

On 1 January 2027 the wall of [Head of John](styles.md#head-of-john) went from 19 abilities to 31. Abilities that did two or three things were split, so each does one. The hard head left the Form and became a passive, *Unbreakable Head*, that works in every stance. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,000 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Left stud first | 66 | 74 | 74 | 79 | 88 | 87 | 82 | 82 | 88 | 92 |
| Middle stud first | 67 | 75 | 72 | 81 | 90 | 86 | 83 | 79 | 90 | 93 |
| Middle stud, *Headbutt* late | 66 | 74 | 72 | 80 | 91 | 87 | 83 | 79 | 84 | 93 |
| Right stud first | 67 | 74 | 73 | 81 | 90 | 84 | 82 | 75 | 79 | 87 |
| Right stud, no *Headbutt* | 65 | 73 | 72 | 80 | 90 | 84 | 78 | 75 | 79 | 86 |
| Left and right | 68 | 75 | 75 | 83 | 90 | 84 | 82 | 82 | 85 | 90 |
| Left stud first, before | 67 | 73 | 76 | 81 | 89 | 88 | 82 | 84 | 90 | 93 |
| Middle stud first, before | 66 | 73 | 79 | 83 | 90 | 87 | 83 | 85 | 90 | 93 |
| Right stud first, before | 68 | 73 | 70 | 79 | 89 | 87 | 83 | 76 | 84 | 89 |
| Sword Law | 65 | 73 | 70 | 72 | 85 | 85 | 83 | 84 | 82 | 89 |

- **In a party it's level with the tree before it,** within 3 at every Tier, except for the middle stud at Tier III.
- **The middle stud is 7 behind at Tier III,** and still level with Sword Law. Stopping crits and breaking weapons used to come free with the Form and *Callused Scalp*, and now each is bought.
- **Alone, the right stud is 5 behind at Tier IV.** *Throw Your Own Head* needs a crowd, and *Gnaw* only works once your body has fallen and a friend is still standing.
- **Full damage on every bounce** of *Throw Your Own Head* lifts the right stud by 1 to 3 in a party at Tiers IV and V, and hardly at all alone, so the bounces stay at half. Giving *Stone Brow* back its Tier in damage changes nothing you'd notice.
- **The quickest way to the capstone is 43 XP** with the Form, the same as before. The whole tree is 148.
- **Not played by the script:** pushes, Prone, stuns, the immunities, *Ring the Skull*, *Go On, Hit It*, a lost clash with *Brow Takes the Answer*, how far *Forehead Beam* reaches, and the capstone.

`python3 tools/combat-sim/john_thirty.py 1000` runs the table for both trees.

## Murderous Blade as a heart

(The tree has changed since: see [Murderous Blade with thirty-one abilities](#murderous-blade-with-thirty-one-abilities)).

On 31 December 2026 [Murderous Blade](styles.md#murderous-blade) became a heart with the weapon driven through it, where every step crosses the blade. Of its 34 abilities 18 are left: ten went into others and six are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,500 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Drinking first, now | 65 | 77 | 76 | 81 | 92 | 84 | 87 | 86 | 89 | 92 |
| The Drain branch, before | 65 | 74 | 72 | 76 | 87 | 85 | 84 | 80 | 77 | 72 |
| Hunger first, now | 60 | 74 | 77 | 83 | 91 | 76 | 83 | 90 | 91 | 91 |
| The Hunger branch, before | 61 | 73 | 74 | 81 | 88 | 79 | 82 | 88 | 90 | 92 |
| Fear first, now | 61 | 71 | 74 | 79 | 90 | 76 | 76 | 89 | 87 | 93 |
| The Bargain branch, before | 58 | 67 | 70 | 75 | 89 | 75 | 70 | 81 | 88 | 93 |
| Sword Law | 65 | 72 | 71 | 71 | 85 | 87 | 83 | 84 | 82 | 89 |

- **In a party it's up to 5 better than the branch it came from,** and level with the best of them or up to 4 ahead.
- **Drinking alone improves most.** The old Drain branch faded from 85 at Tier I to 72 at Tier V, and now it stays between 84 and 92. The old figure has no capstone, because that branch couldn't afford one by then.
- **Starve the Blade is Tier I now,** because starting with only *Blood Price* or *Bargain in Red* was about 5 behind.
- **If it's too strong at the table,** take the twice-your-Tier healing out of *Soul Draw* first. It's worth about 2.
- **The quickest way to the capstone is 50 XP** with the Form, the same as before. An earlier count here said 53, because the script counted the Form as 6 and it costs 3.
- **Not played by the script:** following a trail or walking past Withdraw, never being Dazed or Pacified, *Wicked Reputation* against lower Tiers, and feeding the weapon at rests.

`python3 tools/combat-sim/blade_heart.py 1500` runs the table for both trees. `murderous_blade.py` still plays the branches one by one.

## Sword Souls as a rain of swords

On 31 December 2026 [Sword Souls](styles.md#sword-souls) became [one sword that comes down as thousands](styles/sword-souls.md#the-rain): four swords at Tier I, five at Tier II, six at Tier III and three great ones at Tier IV, each opened by a sword just above it. Of its 36 abilities 18 are left: eleven went into others and seven are gone. That gives more for the same XP, so the test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100, in the same fights. Each fighter fought 1,300 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Red first, now | 57 | 67 | 68 | 74 | 89 | 80 | 75 | 74 | 81 | 93 |
| Blood Sated branch, before | 58 | 68 | 71 | 72 | 84 | 80 | 77 | 81 | 83 | 86 |
| Gold first, now | 59 | 67 | 68 | 76 | 91 | 82 | 75 | 84 | 87 | 94 |
| Command branch, before | 59 | 68 | 69 | 74 | 83 | 81 | 78 | 84 | 87 | 86 |
| Blue first, now | 56 | 66 | 70 | 80 | 92 | 79 | 79 | 91 | 95 | 97 |
| Edges Turn From Flesh branch, before | 55 | 64 | 71 | 77 | 89 | 78 | 76 | 86 | 93 | 96 |
| Blue, then gold, now | 58 | 65 | 75 | 85 | 91 | 79 | 78 | 91 | 96 | 97 |
| The best mix of branches, before | 58 | 67 | 69 | 82 | 90 | 83 | 81 | 88 | 95 | 96 |
| Sword Law | 66 | 74 | 71 | 70 | 85 | 87 | 83 | 83 | 82 | 89 |
| Art of Cutting | 57 | 69 | 76 | 78 | 97 | 74 | 77 | 86 | 85 | 98 |

- **The best way down is about as strong as the best mix was.** In a party it's level at Tiers I, II and V, and 3 to 6 ahead at Tiers III and IV.
- **Blue, then gold, is the strongest at Tier IV.** It joins *Turn All Edges* to the full storm. If that's too much at your table, let *Blades in Orbit* wait until Tier V to reach a foe at Short. That took about 3 off.
- **Red first is the weakest at Tier III,** 3 behind in a party and 7 behind alone. It leans on *Wreck the Ground*, which the script can't play.
- **The quickest way to the capstone is 43 XP** with the Form (50 before).
- **Not played by the script:** *Drive Into the Sea*, *Crushing Weight*, flying, pushes, hazards, extra reach, being Sealed or Disarmed, and the capstone's Strike.

`python3 tools/combat-sim/sword_rain.py 1300` runs the table for both trees. `sword_souls.py` still plays the branches one by one.

## Sword Law as six swings

On 31 December 2026 the three branches of [Sword Law](styles.md#sword-law) became swings of one sword, each a step further forward. There were four at first, with 18 abilities. The same day they became [six swings](styles/sword-law.md) with 28 abilities that each do one thing, because the 18 each did too much. Nothing gets better by itself at a later Tier any more. A step forward went straight up a column for a few hours. Now it lands one column over, the way the swing was going, and the next step brings you back. So the quickest routes weave between two columns. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100. Each fighter fought at least 700 times in each kind of fight, which is good to about 3 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Be first and stand firm | 58 | 69 | 66 | 78 | 87 | 77 | 78 | 81 | 91 | 93 |
| Stand firm and hit hard | 60 | 73 | 70 | 80 | 92 | 81 | 87 | 84 | 96 | 99 |
| Hit hard and wade in | 62 | 70 | 73 | 80 | 91 | 81 | 82 | 83 | 95 | 97 |
| Wade in and hit everyone | 57 | 66 | 66 | 74 | 93 | 76 | 70 | 76 | 80 | 94 |
| A mix | 62 | 73 | 69 | 77 | 91 | 80 | 86 | 85 | 91 | 97 |
| The best mix of the old branches | 67 | 75 | 76 | 77 | 87 | 87 | 86 | 92 | 94 | 96 |
| Art of Cutting | 58 | 69 | 73 | 83 | 95 | 72 | 77 | 84 | 98 | 99 |

Harder fights tell the two styles apart at Tiers IV and V, where both win most of the ones above. The party meets four elites and three others, or a Legend with two elites and one more. Alone, it's an elite and one more, or two elites.

| Fighter | Party IV | V | Alone IV | V |
| --- | --- | --- | --- | --- |
| The four Sword Law routes | 5 to 7 | 18 to 26 | 26 to 56 | 49 to 70 |
| Art of Cutting, before | 10 | 33 | 52 | 76 |
| Art of Cutting, now | 14 | 38 | 90 | 96 |

- **Two sword styles, two themes.** Sword Law is high damage, many attacks, short reach and middling accuracy. The Art of Cutting is high damage, one target, high accuracy and reach. So *No Hesitation* now gives a second Strike at −2 to hit where it gave +2 to hit, *Take Its Skull* adds a Strike at half the wager after a kill, and the Art of Cutting's *Divide the Many* gives +4 to hit a foe you Pressed where it cut a second foe. The table has all three.
- **The Art of Cutting is the better style from Tier IV,** which is the aim: Sword Law is a plainer style of small damage bonuses. *Meti's Infinite Edge* used to give a second Strike at another foe. Now the cut deals its damage twice, on a crit or, with *Unbroken Stream*, on any Declared Strike that hits. That's worth most alone against one strong foe. Earlier versions of this table understated the Art of Cutting at Tier IV, because that fighter hadn't bought its keystone.
- **Sword Law has two keystones.** *Fill Him with Death* is gone, and the capstone needs both of the others. That moved nothing by more than the test can tell.
- ***Naked Instrument* is +1 damage now,** down from +2. That took about 1 to 5 points off in a party. The other notes here were measured at +2.
- **What the two themes changed.** Sword Law stays level, except that *Take Its Skull* adds about 4 points in a party at Tier IV for a fighter who hits everyone. The Art of Cutting lost about 3 to 5 points in a party at Tiers III and IV, because it no longer cuts two people in a crowd, and 1 to 3 alone. At +2 to hit it would have lost 6 to 8. The Art of Cutting in older tables on this page still cuts two.
- **The extra Strikes ignore Guard.** Two Strikes that both had to beat Guard would cost more Flame than anyone has at Tier III.
- **Any weave works.** With the Form at +3, all four stayed within 5 points of the old best mix in a party. At +1 they win 2 to 6 points less at Tiers I to III and up to 3 less at IV and V. When steps went straight, the five columns won 65 to 76 at Tier III and 76 to 80 at Tier IV.
- **Hitting everyone is the weakest,** 66 in a party at Tier III. It leans on pushes, broken cover and *Cleaving Line*'s reach, which the script doesn't play.
- **A clash doesn't stop the damage.** Clashing is every fighter's basic defense, so nothing in this tree takes it away. *Split the Mountain* deals your damage bonus through a clash instead. That's worth about 2 points at Tier IV.
- **The Form's four abilities are a choice, not a must.** Taking the ones on your way is worth about a point at Tiers IV and V. Going out of your way for one costs about as much as it gives, because your other abilities come later.
- **The Form only gives damage.** *Law of Shape* is +1 damage with Bladed attacks and the lost Flame. It was +3 for its first day. *The Hand Kills*, *Strength Is My God*, *Man and Sword* and *I Will Kill Him Too* add 1 each, for a fighter who goes to the far end of a swing. Everything else is in the tree, and nothing in it ignores Armor, which belongs to the Art of Cutting.
- **Even a miss hurts.** On the four swings, *It Does What It Was Made For* was worth 4 to 5 points at Tier IV. If that's too much at your table, let a miss deal your Tier instead: that took 2 to 3 off.
- **The quickest way to the capstone is 47 XP** with the Form (50 with the old branches, 38 with four swings). It still waits for Tier V.
- **Not played by the script:** pushes, movement, *Cut Through*, cover, being knocked Prone, *Hatred Is a Leash*, *They Shoot Their Friends*, the Disarm in *Break the Answer* and the capstone.

`python3 tools/combat-sim/sword_swings.py 1500` runs the table for both trees, `hard` plays the harder fights, `fd=1` brings *Fill Him with Death* back, `ni=2` puts *Naked Instrument* back at +2, `ends=0` puts the Form back at +3, and `two=0 tk=0` takes the extra Strikes out. `sword_law.py` still plays the old branches one by one.

## Clashes without Tier

Both sides of a [clash of wills](combat.md#clash-of-wills) used to add their Tier to the Flame they wagered. Since 29 December 2026 the higher wager wins. Between fighters of the same Tier nothing changes, because both added the same number.

How often the heroes won, before and after. The ordinary fights are `level.py`'s (2,560 for each Discipline). The others are 200 fights for each Tier with a party and 400 alone, and the last row is 1,000 for each of Tiers III to V.

| Fights | With Tier | Without |
| --- | --- | --- |
| Ordinary fights, a party | 78% | 77% |
| Ordinary fights, alone | 78% | 77% |
| A party against a Legend one Tier up | 11% | 15% |
| A party against two elites one Tier up | 44% | 56% |
| Alone against an elite one Tier up | 24% | 34% |
| A party against four elites one Tier down, with their HP raised to make it close | 55% | 48% |

- **Bosses aren't shut down.** Heroes cancel about 17% of the Strikes from a Legend one Tier up, where they cancelled 12%.
- **Saving Flame only to clash a bigger foe** usually won fewer fights than attacking.
- **Weaker foes are a bit more dangerous,** since clashing them costs more Flame and they can clash you for less.
- **Not played by the script:** *Overbear*.

`RULES=clash_tier=True python3 tools/combat-sim/level.py` plays the old rule.

## Attribute perks

*29 December 2026.* Attributes used to move small numbers: HP, Defense, starting Flame, gambit costs, Vigor. In test fights the third dot in most of them was worth less than one win in a hundred, and in Guile it was worth nothing. Each Attribute now gives a [perk](characters.md#attributes) at 3 dots and another at 5, and the numbers are gone.

**The whole game.** All sixteen Disciplines without martial trees, 2,560 fights each, with everyone's own Attributes. The perks count a hero's best Attribute as 5 dots from Tier III.

| | Old numbers | Perks |
| --- | --- | --- |
| Fights won in a party of four | 77% | 84% |
| Fights won alone | 77% | 82% |
| Best Discipline to worst, party | 4 points | 4 points |
| Best Discipline to worst, alone | 5 points | 7 points |

These were played before *Already Burning* was cut (below). With the cut, a shorter run of 1,280 fights each gave 82% in a party and 81% alone.

So heroes are a little stronger, and the Disciplines stay about as level as they were. Foes have not been raised to match. Alone, Edge gains the most (8 or 9 points) and the Word-Smith and Juggernaut the least (3).

**Each perk.** One hero has only the perks in the row, and is compared with the same hero without any. 1,280 fights for each Discipline. The last digit is within the luck of the dice.

| Attribute | Points won in a party, at 3 dots | Alone, at 3 dots | In a party, at 5 dots | Alone, at 5 dots |
| --- | --- | --- | --- | --- |
| Might | +1 | +2 | +1 | +4 |
| Grace | +1 | +3 | +2 | +7 |
| Wits | +1 | +1 | +1 | +2 |
| Presence | 0 | +1 | 0 | +1 |
| Guile | 0 | 0 | +1 | +2 |
| Resolve | +1 | +1 | +3 | +3 |

The columns for 5 dots count both perks, averaged over all five Tiers, though the second one works only from Tier III.

- **Grace is the strongest alone**, because *Roll with the Blow* halves a hit nobody else is there to take. In a party Grace and Resolve lead together (2.4 and 2.6 points, too close to call).
- **Guile at 3 dots can't be judged here.** The heroes in the test hardly ever use a gambit, so a sure one is worth nothing to them. A player who uses gambits will get more from it.
- **Presence was cut on 30 December 2026.** *Already Burning* used to start you at Halo 3, with your Halo active on from the first turn. That was worth 9 points alone to the Duellist and 7 to the Belligerent Knight, but 3 or less to most others. Now it starts you at Halo 1, and *Never Goes Out* works once you've reached Halo 3. Halo 2 was tried as well. 5,120 fights for each Discipline:

| Points won alone | From Halo 3 | From Halo 2 | From Halo 1 |
| --- | --- | --- | --- |
| Average | +2.0 | +1.4 | +0.6 |
| Duellist | +9.4 | +7.0 | +2.9 |
| Belligerent Knight | +6.9 | +4.1 | +1.8 |
| Halo-Bearer | +4.7 | +2.5 | +1.0 |
| Best Discipline to worst (6 without the perk) | 14 | 9 | 7 |

- **A fault in the test turned up.** It never made gambits cheaper for a hero with high Guile, so older results undervalue the old Guile. The old numbers above have that fixed.

To play the old numbers, use `perks=False`:

```
python3 tools/combat-sim/level.py try 'perks=False' 'perks=True' -- Cutter
python3 tools/combat-sim/level.py try 'perks=none' 'perks=Heavy Hands' -- Cutter
```

## Scars

At the end of December 2026 [Scars](combat.md#scars) got costs you feel in a fight. Each was measured on one hero of each Discipline, in a party of four and alone, at every Tier, without martial trees: 20,480 fights a line in each column. The yardstick is the same hero with this session's Scar used up and no cost, who wins 80.8% in a party and 77.1% alone.

| Scar | Wins lost in 100, in a party | Alone | Average |
| --- | --- | --- | --- |
| Broken weapon | 1.2 | 5.4 | 3.3 |
| Lost name | 1.8 | 6.0 | 3.9 |
| Debt to a devil | 1.5 | 5.2 | 3.4 |
| Maimed leg | 2.5 | 5.2 | 3.9 |
| Maimed eye | 1.1 | 4.8 | 3.0 |
| Forgotten technique | 1.7 | 4.7 | 3.2 |
| Broken vow | 1.6 | 6.3 | 3.9 |
| Shaken nerve | 2.2 | 5.6 | 3.9 |
| Known weakness | 2.1 | 4.9 | 3.5 |
| *A Wound, to compare* | 2.7 | 9.8 | 6.3 |

- **Having a Scar ready is worth 6.5 wins in 100**, about twice what carrying one costs. So taking one is a good trade the first time, and a poor one by the third.
- **With martial trees they cost less**, 2 to 3.3 on average (320 fights each), because everyone wins more.
- **It depends a little on who you are.** Picking the cheapest Scar for their Discipline, a hero loses 2 on average, and at least 1.1.
- **The broken vow changed in January 2027**, when Convictions left the rules. It used to take their Flame away. Now a Declared Strike adds half your Tier to its damage instead of all of it. Adding none cost 4.6 wins.
- **Tried and dropped**: losing your Signature (8 for the Mystic, nothing for the Cutter), choosing which ability to forget (free for some), no interrupts, no Attribute perks, starting at 0 Flame, and a first Strike that misses.

```
python3 tools/combat-sim/scars.py 1280 spent dmg=h low_atk hp=T1 def=3 hit=2
```

## Origins

**These benefits are gone.** On 1 January 2027 every [Origin](origins.md) lost its bonus in fights, so races matter only outside them. This is what they were worth.

*30 December 2026.* Each Origin gave one benefit in fights, always on. Before that, a Kind Person's extra HP and Armor won 3 more fights in a hundred in a party and 6 alone, while the other Origins were worth less than 1.

One hero has only the benefit in the row, and is compared with the same hero without any. All sixteen Disciplines at every Tier, no martial trees, 1,280 fights for each Discipline. Without a benefit the hero wins 82% in a party and 81% alone. The last digit is within the luck of the dice.

| Benefit | Whose | Points won in a party | Alone |
| --- | --- | --- | --- |
| *Try Again* (before 1 January 2027) | Human | +0.6 | +3.1 |
| *Black Flame* | Devil | +1.4 | +3.0 |
| *Cracked Shell* | Angel | +0.6 | +4.2 |
| *Blood in the Air* | Goblin | +0.4 | +1.6 |
| *Too Big to Break* | Kind Person | +1.6 | +1.7 |
| *Long Limbs* | Rootless | 0 | 0 |
| *Shed Mass* | Infinite Mother | +1.0 | +1.7 |
| *Crystal Heart* | Eidolon | +0.7 | +1.7 |
| *Many in One* | Xixo Vong | +0.9 | +0.7 |
| *Pounce* | Androsphinx | +0.7 | +1.3 |
| *Too Big to Break* and *Shed Mass* together | nobody | +2.6 | +3.4 |

- **In a party they're close.** Nothing is worth more than 2 fights in a hundred, so pick the one you like.
- **Alone, humans, devils and angels gain more than Servants.** A lone hero is hit more, misses with nobody to cover for them, and has no friends at Close for an angel's fire to hurt.
- **Try Again was cut back on 1 January 2027.** A Declared miss used to cost a human nothing, and now it loses half their Flame (rounded up). Run again that day, the old rule was worth +0.6 in a party and +3.2 alone, and the new one +0.4 and +1.4. A human who Declares whenever they can gets no more out of it (+0.2 and +1.5). The old rule's test already Declared every time.
- **Devils lost their immunity to being Poisoned, Blinded and Bleeding on 1 January 2027.** It was hardly worth anything here: with it, *Black Flame* measured +1.4 in a party and +3.6 alone.
- **Two Bodies at once is too much**, which is why a home-made species gets one.
- **Long Limbs can't be judged here.** The test's heroes walk up to Close and stay there. A player who keeps a step back will get more from it.
- **Everything else on this page has no Origin benefit in it.** The other tests compare Disciplines, so their heroes have none.

To try one, use `race=`:

```
python3 tools/combat-sim/level.py try 'race=' 'race=Shed Mass' -- Cutter
python3 tools/combat-sim/level.py try 'race=' 'race=Try Again,again=always' -- Cutter
```

## Keystones without bonuses

Until 30 December 2026 each keystone also added something to its Form, such as more damage or a higher limit. All 71 of those bonuses are gone, and the keystones themselves stay. This compares a Tier V fighter with the old bonuses and without them, in a mixed party with three other styles, over 2,000 of each kind of fight. Differences under about 2 can be luck. "Over no style" is how much more often the party wins than with a fighter who has no style.

| Build | Wins with | Wins without | Change | Over no style |
| --- | --- | --- | --- | --- |
| Shivering Arrow | 82.1 | 75.6 | -6.5 | +8.6 |
| Sword Law, splitting | 87.3 | 82.5 | -4.9 | +15.5 |
| Sword Law | 85.4 | 81.5 | -3.9 | +14.5 |
| Diamond Soul | 86.8 | 83.7 | -3.0 | +16.7 |
| Invincible Heavy Crashing Wave | 85.4 | 82.5 | -2.9 | +15.5 |
| Empty Palms | 89.1 | 86.4 | -2.6 | +19.4 |
| Flying Snow | 80.0 | 77.3 | -2.6 | +10.3 |
| Twenty Five Purities, calm | 83.6 | 81.0 | -2.6 | +14.0 |
| Krayu Mat, twin soul | 87.5 | 85.1 | -2.4 | +18.1 |
| Howl of the Cursed, beast | 81.4 | 79.2 | -2.2 | +12.1 |
| Sword Souls | 86.1 | 84.0 | -2.2 | +16.9 |
| Shadow Arts, many blades | 90.6 | 88.5 | -2.1 | +21.5 |
| Vertigo Bullet, vertigo | 74.1 | 72.6 | -1.5 | +5.6 |
| Pilgrim Fist, pilgrim | 74.4 | 73.3 | -1.1 | +6.3 |

- **Shivering Arrow loses the most**, then Sword Law. Every other build loses 3 or less.
- **Every style still beats having none.** The closest is an Art of Cutting build that plays only part of the tree, at +2.2 (a full one is at +28.6). After it, Vertigo Bullet, Pilgrim Fist and the Rider were already the lowest and still are.
- **Shivering Arrow here is the tree from before its tidy-up**, so its number is a rough guide.
- **Not played:** the bonuses of Demon Flips the Cart, Sever Fate and Howl's curse, and anything about pushes, distance or cover.

```
python3 tools/combat-sim/builds.py keystones
```

## Five Elements as a circle

[Five Elements Internal Technique](styles.md#five-elements-internal-technique) is climbed as [a circle](styles/five-elements-internal-technique.md#the-circle) now. You start at any element, each one opens the next, and the two cycle abilities come free: *One Feeds the Other* with your second element, *Each Feeds the Next* when you know all five. None of the abilities changed. The whole tree costs 45 XP (it was 54), and the quickest way to the capstone 25 (it was 34).

The same test as [the tidy-up](#five-elements-tidied-up): how many more fights in 100 are won than by the same fighter with that XP unspent. The circle starts at a different element each fight. 200 to 400 fights a cell, so differences of 2 points are mostly luck, and 4 in the rows for a whole party.

| | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| **One in a mixed party**: the tree before | 5 | 3 | 6 | 5 | 4 |
| The circle | 3 | 2 | 4 | 5 | 3 |
| The same XP in the main style | 4 | 2 | 6 | 4 | 3 |
| **Alone**: the tree before | 3 | 4 | 7 | 7 | 9 |
| The circle | 3 | 3 | 8 | 7 | 9 |
| The same XP in the main style | 4 | 2 | 7 | 5 | 5 |
| **All four in the party**: the tree before | 10 | 13 | 17 | 14 | 15 |
| The circle | 10 | 7 | 16 | 13 | 15 |
| The same XP in the main style | 6 | 8 | 21 | 14 | 17 |

- **It's about as strong as before, for less XP.** From Tier III the circle is within 2 points of the old tree everywhere, and at Tier V it does that with 9 XP less.
- **A whole party of four does worse with it at Tier II.** The old fighter could pick Wood and Fire, the two best answers in this script. The circle gives you whichever two are next to each other.
- **Wood is the best place to start early.** At Tiers I and II a fighter who starts there wins 1 to 2 more fights in 100 than the average start. From Tier III the starts are level.
- **Alone from Tier IV it beats the main style**, as the old tree did.
- **Tried and left out:** letting the seal of your first element break against any hit at the start of a fight. It made the start matter for good, but beginning at Wood or Fire then beat the main style by 3 to 6 points at Tiers I and II.
- **What to change first.** If it's too good for its price, charge the usual 5 XP for *Each Feeds the Next*.
- **Not played**, as before: Earth's push, Water's step and the status it ends.

```
python3 tools/combat-sim/five_elements.py 400 45 alone
```

## Fierce Horse Soul as three chains

On 31 December 2026 [Fierce Horse Soul](styles.md#fierce-horse-soul) was redrawn as three chains on one Quarry. Its abilities, their Tiers and their costs are the same. What changed is what opens the *Evil-Quelling Fist*: any whole chain, where it used to take *Hardship* and one of two other links. Its run-up now stores breath for that one blow even without *Store the Breath*.

A hunter with each chain was played against one who spent the same XP on their main style only. Wins in 100.

| | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| **Party:** main style only | 62 | 69 | 65 | 70 | 82 |
| Party: the Chase, then the Fist | 63 | 69 | 65 | 71 | 82 |
| Party: the Arrest, then the Fist | 62 | 69 | 64 | 70 | 83 |
| Party: the Long Breath, then the Fist | 62 | 70 | 64 | 70 | 82 |
| **Alone:** main style only | 74 | 73 | 66 | 64 | 62 |
| Alone: the Chase, then the Fist | 74 | 73 | 66 | 64 | 61 |
| Alone: the Arrest, then the Fist | 74 | 71 | 65 | 67 | 65 |
| Alone: the Long Breath, then the Fist | 77 | 75 | 69 | 68 | 66 |
| **Against a Legend:** main style only | 13 | 57 | 73 | 48 | 58 |
| Legend: the Chase, then the Fist | 13 | 57 | 73 | 50 | 60 |
| Legend: the Arrest, then the Fist | 13 | 55 | 76 | 56 | 68 |
| Legend: the Long Breath, then the Fist | 16 | 64 | 77 | 58 | 67 |

- **In a party it's level** with putting the XP into your main style, whichever chain you climb.
- **It shines against one big foe,** up to 10 fights in 100 better at Tiers IV and V. That's what the art is for.
- **The Long Breath is the best chain alone,** by up to 4.
- **First thing to change,** if it's too strong against Legends: let the Fist need two whole chains.

`tools/combat-sim/chains.py` runs it.

## Fierce Horse Soul as a gate

The same day [Fierce Horse Soul](styles.md#fierce-horse-soul) was rebuilt around protecting people. *Stand in the Gate* takes the place of *Every Step Followed*, *Blood Bridle Reversal* and *Shut the Gate* are new, *Hardship* and *Unlimited Chariot* count allies, and any one Tier III ability opens both of the Tier IV ones. Each row climbs one pillar the cheapest way, and is played against a hunter who spent the same XP on their main style only. Wins in 100.

| | III | IV | V |
| --- | --- | --- | --- |
| **Party:** main style only | 65 | 70 | 83 |
| Party: Stand in the Gate, then the Fist | 66 | 71 | 83 |
| Party: Stand in the Gate, then Shut the Gate | 67 | 71 | 84 |
| Party: the same, with the reversal and the Fist | 66 | 71 | 83 |
| Party: the Open Hand and the reversal, then the Fist | 65 | 70 | 82 |
| Party: the Long Breath, then the Fist | 66 | 71 | 83 |
| Party: the Long Breath, then Shut the Gate | 66 | 72 | 83 |
| Party: the Long Breath, then both | 66 | 70 | 84 |
| **Alone:** main style only | 65 | 64 | 62 |
| Alone: Stand in the Gate, then the Fist | 65 | 62 | 59 |
| Alone: the Open Hand and the reversal, then the Fist | 65 | 62 | 61 |
| Alone: the Long Breath, then the Fist | 67 | 66 | 65 |
| **Against a Legend:** main style only | 73 | 48 | 56 |
| Legend: Stand in the Gate, then the Fist | 73 | 50 | 59 |
| Legend: the Open Hand and the reversal, then the Fist | 66 | 48 | 59 |
| Legend: the Long Breath, then the Fist | 77 | 57 | 67 |

- **In a party it's level** with putting the XP into your main style, whichever pillar you climb: never more than 2 ahead, or 1 behind.
- **Shut the Gate moves the damage, it doesn't stop it.** That's why it's worth about the same as the Fist and no more. The hunter pays for it in HP.
- **Two rows spend more.** The ones with both Tier IV abilities, or with the reversal added on top, cost 5 to 13 XP more than the others by Tier V, and still aren't ahead.
- **Alone, the Gate pillar has nobody to guard,** and is up to 3 behind. The Long Breath is the pillar for a lone hunter, as before.
- **The reversal isn't worth more Flame.** At 2 Flame, in the old tree, it was 1 or 2 behind.
- **What's guessed:** the mock fights have no map. A hunter is at Close to an ally who's hit half the time, and 7 foes in 10 that go for an ally are within Short of a shut gate. A thrown foe loses an action getting back three times in four against a lone hunter, and about one time in three when somebody else is nearer. Hazards, which make a throw better, aren't counted, and neither is *Unlimited Chariot* toward an ally.

`tools/combat-sim/chains.py` runs it.

## Shivering Arrow as a drawn bow

On 31 December 2026 the three branches of [Shivering Arrow](styles.md#shivering-arrow) became [a bow with four strings](styles/shivering-arrow.md#the-drawn-bow), with a left hand and a right hand on each. Of its 35 abilities 20 are left. The others went into those or are gone.

The three ways most people would pull it were played against the old branches with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Nobody shoots at Close. Wins in 100, over 400 party fights and 700 fights alone of each kind.

| Party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Long draw, the bow | 57 | 68 | 65 | 77 | 87 |
| Long draw, the branches | 56 | 65 | 65 | 68 | 90 |
| Judgment, the bow | 57 | 67 | 72 | 77 | 88 |
| Judgment, the branches | 58 | 67 | 67 | 70 | 83 |
| Quick shots, the bow | 53 | 74 | 81 | 85 | 95 |
| Quick shots, the branches | 55 | 70 | 78 | 80 | 95 |
| Sword Law, to compare | 64 | 71 | 72 | 72 | 85 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Long draw, the bow | 64 | 65 | 57 | 79 | 72 |
| Long draw, the branches | 62 | 55 | 62 | 55 | 67 |
| Judgment, the bow | 71 | 73 | 73 | 77 | 74 |
| Judgment, the branches | 69 | 73 | 65 | 56 | 48 |
| Quick shots, the bow | 58 | 75 | 76 | 80 | 79 |
| Quick shots, the branches | 58 | 64 | 75 | 76 | 81 |
| Sword Law, to compare | 80 | 77 | 76 | 69 | 70 |

- **Quick shots are still the strongest way to shoot in a party,** as they were before.
- **The step back is what keeps a long draw going alone.** Without the last sentence of *Hold the Draw*, the long draw wins 62, 55, 44, 58 and 56.
- **You're still exposed while you draw.** The step back takes your free move, and a hard hit still costs you Hold.
- **Judging is worth it alone at last,** from Tier III on.
- **The quickest way to the capstone is 53 XP** with the Form: one ability with each hand on every string.
- **Not played by the script:** the capstone, *Nowhere to Hide*'s hidden arrow, walls and height.

`python3 tools/combat-sim/bow.py 400 near=1 steps=1` runs both trees.

## Rider as a figure of eight

On 31 December 2026 the three branches of [Rider of the Endless Path](styles.md#rider-of-the-endless-path) became [a road like an 8](styles/rider-of-the-endless-path.md#the-figure-of-eight): the rider's loop above, the mount's loop below, and the Form where they cross. 24 abilities are left. The others went into those or are gone.

Each way round each loop was played against the old branches with the same XP. Wins in 100, over 900 fights of each kind.

| Party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| The Lance first | 62 | 71 | 70 | 73 | 84 |
| The Reins first | 59 | 69 | 69 | 72 | 82 |
| The Bond first | 63 | 71 | 69 | 72 | 81 |
| The Wild first | 65 | 70 | 66 | 75 | 87 |
| The Lance and the Bond together | 64 | 73 | 71 | 74 | 87 |
| Best mix of the branches | 66 | 73 | 73 | 74 | 86 |
| Sword Law, to compare | 68 | 73 | 71 | 72 | 85 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| The Lance first | 72 | 76 | 70 | 67 | 58 |
| The Reins first | 65 | 69 | 63 | 54 | 45 |
| The Bond first | 73 | 75 | 67 | 58 | 44 |
| The Wild first | 71 | 77 | 63 | 70 | 58 |
| The Lance and the Bond together | 76 | 80 | 74 | 70 | 64 |
| Best mix of the branches | 77 | 78 | 76 | 70 | 63 |
| Sword Law, to compare | 77 | 75 | 66 | 55 | 46 |

- **The strongest rider is no stronger than before,** in a party or alone.
- **Any of the four ways is good enough in a party.** They end up within 6 of each other.
- **A bit of both loops is better than one loop alone,** which is the point of the style: on foot you're half of yourself.
- **The Reins and the Bond are weakest alone at Tier V,** level with Sword Law.
- **The quickest way to the capstone is 53 XP** with the Form: once round each loop.
- **Not played by the script:** distances, walls, Prone, *Ride Them Under* and the capstone.

`tools/combat-sim/endless.py` runs both.

## Pattram Sword Hand as an oak

On 31 December 2026 [Pattram Sword Hand](styles.md#pattram-sword-hand) became an oak with three pairs of limbs, one pair for each breath. Of its 32 abilities 20 are left: ten went into others and two are gone. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form and Might 3.

Wins in 100. Each fighter fought 900 times in each kind of fight, which is good to about 2 points.

| Fighter | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| First breath, left | 64 | 70 | 72 | 72 | 83 | 73 | 73 | 88 | 63 | 79 |
| Killing School branch, before | 64 | 73 | 72 | 74 | 80 | 73 | 74 | 88 | 83 | 69 |
| First breath, right | 64 | 72 | 70 | 70 | 82 | 72 | 73 | 79 | 65 | 72 |
| Edge of the Hand branch, before | 65 | 69 | 66 | 69 | 82 | 72 | 69 | 67 | 62 | 70 |
| Second breath | 64 | 68 | 70 | 76 | 80 | 70 | 69 | 87 | 86 | 72 |
| Last breath | 64 | 70 | 70 | 74 | 82 | 74 | 72 | 86 | 85 | 85 |
| Low Oak branch, before | 63 | 70 | 67 | 72 | 85 | 73 | 73 | 83 | 82 | 86 |
| First breath, then last | 65 | 73 | 72 | 75 | 86 | 77 | 78 | 90 | 87 | 89 |
| Sword Law | 68 | 73 | 71 | 72 | 85 | 87 | 84 | 83 | 82 | 89 |

- **It's level with the old tree** in a party.
- **Alone, buying breath back matters most.** At Tier IV a fighter with only the first breath's limbs wins 63 to 65, because *Sever Rock* burns two breaths and nobody else can finish the fight. The old Edge of the Hand had the same problem. If that's too low at the table, let *Sever Rock* cost one breath (not tested).
- **The quickest way to the capstone is 46 XP** with the Form (50 before). The whole tree is 102.
- **Not played by the script:** features, *Disarming Chop*, *Killer's Stare*, *Last Strength* and being Immobile.

`python3 tools/combat-sim/pattram_oak.py 900` runs the table for both trees. `pattram.py` still plays the old branches one by one.

## Leisure Kicks as a staircase

The tree has changed since (see [Leisure Kicks with thirty steps](#leisure-kicks-with-thirty-steps)).

On 31 December 2026 [Leisure Kicks](styles.md#leisure-kicks) became one staircase of 18 steps, where every step opens the next two. It had 38 abilities before: 17 went into others and three are gone. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100 for a party of four with one Leisure Kicks fighter. Each fighter fought 900 times in each kind of fight, which is good to about 2 points.

| Fighter | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Red and gold steps | 57 | 68 | 68 | 77 | 88 |
| Violet and gold steps | 57 | 71 | 74 | 77 | 89 |
| Red and violet steps | 56 | 69 | 72 | 79 | 89 |
| A mix of all three | 58 | 70 | 73 | 78 | 91 |
| Faster Than the Eye branch, before | 55 | 67 | 68 | 75 | 86 |
| Den of Sin branch, before | 57 | 70 | 71 | 73 | 87 |
| Unworthy of My Fists branch, before | 56 | 64 | 67 | 73 | 85 |
| Sword Law | 68 | 73 | 71 | 72 | 85 |

- **Any two colours work.** The routes are within 6 of each other at every Tier. Red and gold is the lowest at Tier III.
- **It's level with the old tree up to Tier III**, and about 2 to 4 better at Tiers IV and V.
- **Alone,** the new routes win 88 to 95 at Tier IV and 92 to 96 at Tier V. The old branches won 87 to 92 and 89 to 92.
- **If it's too strong at the table,** the first thing to trim is *Is That All?*, which holds three old abilities.
- **The quickest way to the capstone is 50 XP** with the Form, as before. The whole tree is 94.
- **Not played by the script:** where people stand, being Prone, Halo and the capstone.

The script now plays this staircase against the one of thirty steps, so it no longer runs this table.

## Leisure Kicks with thirty steps

On 1 January 2027 the staircase of [Leisure Kicks](styles.md#leisure-kicks) went from 20 abilities to 30. Abilities that did two or three things were split, so each does one, and every step opens the next three instead of two. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100 for a party of four with one Leisure Kicks fighter. Each fighter fought 700 times in each kind of fight, which is good to about 2 points.

| Fighter | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Red and gold steps | 60 | 73 | 70 | 75 | 89 |
| Violet and gold steps | 55 | 71 | 70 | 78 | 88 |
| Red and violet steps | 58 | 70 | 70 | 78 | 88 |
| A mix of all three | 60 | 72 | 73 | 79 | 91 |
| Red and gold, before | 56 | 70 | 68 | 76 | 88 |
| Violet and gold, before | 58 | 71 | 72 | 77 | 90 |
| Red and violet, before | 57 | 68 | 69 | 77 | 88 |
| A mix of all three, before | 58 | 69 | 72 | 79 | 89 |
| Sword Law | 66 | 74 | 71 | 72 | 86 |

- **It's level with the tree before it**, within 4 at every Tier.
- **One colour is enough.** Fighters who climb on a single colour win 58 to 59, 66 to 69, 67 to 72, 73 to 77 and 85 to 91 at Tiers I to V. Gold on its own is the lowest at Tier II.
- **Alone,** the new routes win 78 to 85 at Tier I, 82 to 88 at Tier II, 85 to 92 at Tier III and 89 to 95 at Tiers IV and V.
- **It's still behind Sword Law at Tier I.** With +2 damage in place of +1, *Flicker Kick* lifts the fighters who start with it to between 62 and 65, but the best mix then wins 82 at Tier IV. It stays at +1.
- **The quickest way to the capstone is 54 XP** with the Form (50 before). The whole tree is 142.
- **Not played by the script:** pulls and pushes, *Sweep*'s Prone, Halo, the capstone, and a foe that agrees to *Kneel*.

`python3 tools/combat-sim/leisure_stairs.py 700` runs the table for both trees.

## Empty Palms, one and many

The tree has changed shape since (see [Empty Palms, an open hand](#empty-palms-an-open-hand)).

On 31 December 2026 [Empty Palms](styles.md#empty-palms) took the shape of open hands: one palm that becomes many on the left, many that become one on the right, and a calm middle. Of its 37 abilities 20 are left: 15 went into others and two are gone. The test compares fighters with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form.

Wins in 100 for a party of four with one Empty Palms fighter. Each fighter fought 900 times in each kind of fight, which is good to about 2 points.

| Fighter | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Left: many palms | 63 | 76 | 74 | 79 | 92 |
| Many Palms branch, before | 61 | 71 | 73 | 78 | 89 |
| Right: the great palm | 58 | 67 | 76 | 81 | 90 |
| The Great Palm branch, before | 60 | 69 | 69 | 72 | 87 |
| Middle: calm | 64 | 72 | 72 | 83 | 91 |
| Trigram Mantra branch, before | 60 | 68 | 72 | 77 | 88 |
| Calm, then the great palm | 61 | 69 | 75 | 80 | 91 |
| Sword Law | 68 | 73 | 71 | 72 | 85 |

- **The left and the middle are up to 6 better than before**, and the great palm up to 9 better from Tier III, where it was weakest.
- **Alone, the great palm gains most.** From Tier III to V it wins 88 to 93, and it won 70 to 80 before. The left and the middle are within 6 of the old branches.
- **The weakest route skips the parry.** Both sides and nothing from the middle wins only 62 at Tier III and 67 at Tier IV in a party.
- **If it's too strong at the table,** the first thing to trim is *Emptiness* opening *YISUN's Open Palm*.
- **The quickest way to the capstone is 38 XP** with the Form (47 before), through *Emptiness*. The whole tree is 101. (Humans and devils paid 1 XP more an ability at the time. Now it's [once, on the Form](styles.md#soul-flame).)
- **Not played by the script:** pushes, movement, cover, flyers, being Prone and the capstone.

`python3 tools/combat-sim/empty_palms_hands.py 900` runs the table for both trees.

## Areas against mobs

Until 30 December 2026 an area Strike dealt half damage to a mob, like to anyone else, and took one extra body. A strong Strike at one foe then killed more of a mob than a Wide Arc did. Now a hero's area Strikes deal full damage to mobs, and *Grass Before the Scythe*, which used to do that for Wide Arc, takes one more body from each mob instead.

How often the party wins, before and after, with one fighter of the style (2,500 fights a cell, error about 1). *Crowd* is five standard foes and two mobs, *Horde* is three mobs and two standard foes.

| Fighter | Fight | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- |
| Sword Law, Shape | Crowd | 70, 70 | 75, 75 | 70, 70 | 79, 79 | 95, 95 |
| Sword Law, Shape | Horde | 95, 98 | 98, 99 | 99, 100 | 100, 100 | 100, 100 |
| Sword Souls, Blood Sated | Crowd | 65, 65 | 74, 74 | 78, 82 | 89, 91 | 97, 98 |
| Sword Souls, Blood Sated | Horde | 90, 90 | 99, 100 | 100, 100 | 100, 100 | 100, 100 |

- **The fights barely change**, because a fighter only swings an area when enough foes are close. Fights without mobs don't change at all.
- **The Red Hand's** *Stone Fist* mastery is the only Discipline ability it touches in the tests: 81.5% to 81.7% won in a party, 78.6% to 78.5% alone.
- **Not measured:** the areas other styles have, and a fight against a mob alone.

```
MOBS=half python3 tools/combat-sim/sword_law.py 1500 12345 horde
python3 tools/combat-sim/level.py try 'area_mobs=half' 'area_mobs=full' 'Red Hand' --fights 5120
```

## Diamond Soul as a shard

On 31 December 2026 the three branches of [Diamond Soul](styles.md#diamond-soul) became [one stone](styles/diamond-soul.md#the-diamond): 19 facets, and each opens every facet it touches. It had 34 abilities. Most of the ones that went are part of another ability now, often from a later Tier.

Four ways of buying through the shard were played against four through the old branches, with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Wins in 100, in the same 1,000 fights of each kind at each Tier. Differences of 2 or 3 points are mostly luck.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Shard, left face first | 55 | 66 | 75 | 77 | 87 |
| Shard, middle face first | 62 | 76 | 67 | 74 | 88 |
| Shard, right face first | 62 | 76 | 77 | 79 | 87 |
| Shard, left and right | 62 | 78 | 74 | 76 | 89 |
| Branches, Worldstone Body | 53 | 62 | 75 | 78 | 87 |
| Branches, The Vessel | 56 | 66 | 68 | 73 | 86 |
| Branches, Thrown Hardness | 62 | 75 | 73 | 76 | 86 |
| Branches, a mix | 60 | 79 | 75 | 75 | 85 |
| Sword Law | 66 | 74 | 71 | 71 | 85 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Shard, left face first | 63 | 73 | 84 | 90 | 93 |
| Shard, middle face first | 80 | 80 | 71 | 84 | 90 |
| Shard, right face first | 80 | 79 | 82 | 87 | 85 |
| Shard, left and right | 80 | 84 | 82 | 86 | 91 |
| Branches, Worldstone Body | 65 | 59 | 81 | 88 | 84 |
| Branches, The Vessel | 69 | 72 | 74 | 84 | 93 |
| Branches, Thrown Hardness | 78 | 80 | 73 | 75 | 79 |
| Branches, a mix | 79 | 84 | 83 | 87 | 82 |
| Sword Law | 85 | 83 | 84 | 82 | 89 |

- **The best way through is about as strong as before.** What went up is the weaker ways, because every facet leads somewhere useful.
- **The right face was trimmed at Tier IV.** It won 88 fights in 100 alone there, against 75 for the old *Thrown Hardness*. Now *Unbreakable* hurts whoever hit you only from Tier V. That left 87. Over 3,000 fights it's 85 against 77, and level with the old *Worldstone Body* at 88.
- **What's left of that lead is *Unbreakable* itself.** The right face can reach it by Tier IV now. Without it the right face wins 77, the same as before.
- **The quickest way to the capstone is 41 XP** with the Form. It was 53.
- **Not played by the script:** distance, pushes, statuses on heroes, *Shatter the Blade* and the capstone. So *Clear Stone*, *Steady Hand*, *Cut From One Stone* and *Weight of the World* are worth more than it shows.
- **First thing to change.** If the right face is still too strong alone, cut the damage *Unbreakable* stops before anything in the face itself.

`python3 tools/combat-sim/diamond_shard.py 1000` runs the table for both trees. `diamond_soul.py` still plays the branches.

## Diamond Soul with thirty-two abilities

On 1 January 2027 the 19 facets of [Diamond Soul](styles.md#diamond-soul) became [32 smaller abilities](styles/diamond-soul.md#the-diamond). Gem Skin used to give +3 Armor the moment you took it. Ethan asked for +1, with other abilities adding to it, so that nobody takes the Form just for a cheap +3.

What Armor costs now, with the Form:

| Armor while hard | What you need | XP | From Tier |
| --- | --- | --- | --- |
| +1 | *Gem Skin* | 3 | I |
| +2 | and *Hardness* | 6 | I |
| +3 | and *Glittering Guard*, by way of *Thrown Skin* or *Turn the Word* | 13 | II |
| +4 | and *Adamant*, by the shortest way down | 25 | III |

Four ways of buying through the new tree were played with the same XP as before: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Wins in 100, in 1,200 fights of each kind. Differences of 2 or 3 points are mostly luck. "Before" is the lowest and the highest of four ways through the 19 facets.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Hard, and foes break on you | 63 | 80 | 81 | 84 | 87 |
| Hard, then lets go | 60 | 65 | 65 | 79 | 89 |
| Lends the skin | 63 | 69 | 75 | 73 | 84 |
| All against sorcery | 54 | 74 | 67 | 63 | 82 |
| Gem Skin and nothing else | 47 | 55 | 51 | 56 | 69 |
| Before | 54 to 62 | 66 to 78 | 67 to 77 | 77 to 80 | 86 to 88 |
| Sword Law | 67 | 72 | 72 | 73 | 86 |
| No style | 50 | 60 | 56 | 58 | 72 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Hard, and foes break on you | 76 | 84 | 89 | 95 | 93 |
| Hard, then lets go | 72 | 64 | 73 | 89 | 92 |
| Lends the skin | 75 | 67 | 78 | 81 | 84 |
| All against sorcery | 69 | 73 | 65 | 60 | 62 |
| Gem Skin and nothing else | 52 | 48 | 52 | 50 | 47 |
| Before | 66 to 80 | 71 to 83 | 72 to 84 | 86 to 94 | 83 to 92 |
| Sword Law | 87 | 83 | 83 | 81 | 89 |
| No style | 61 | 64 | 57 | 55 | 52 |

- **The Form alone is no bargain any more.** It wins less than having no style, because you still hit for half and can't wear armour.
- **The best way through is level with before, or a few points ahead.** That holds at every Tier, in a party and alone.
- ***Patience of Stone* gives damage now, not a boon.** It was changed the same day, and the two ways that use it were played again. They win about 3 points less than with the boon at most Tiers, and up to 6 less. Alone at Tier I, letting go wins 5 more.
- **Going all in against sorcery is for a party that needs it.** These fights hold few sorcerers. Alone, with sorcery from half the foes, it wins 75 at Tier III and 67 at Tier IV.
- ***Stone Shoulder* hurts each foe once a fight.** On every Press it was worth about 20 points alone at Tier I.
- **The quickest way to the capstone is 45 XP** with the Form. It was 41.
- **Not played by the script:** distance, pushes, statuses on heroes, *Shatter the Blade*, *Break the Storm*, *Nothing Gets Past* and the capstone.

`python3 tools/combat-sim/diamond_thirty.py 300 t=34` plays Tiers III and IV. Add `base=1` for the +1 in the tables above.

### Gem Skin at +2

On 3 January 2027 Ethan raised Gem Skin from +1 Armor to +2. *Hardness*, *Glittering Guard* and *Adamant* still add 1 each, so the Form gives +2 for 3 XP, +3 for 6, +4 for 13 and +5 for 25. The same four ways were played at +1 and at +2, in 250 fights against each group of foes. Differences of 3 or 4 points are mostly luck.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Hard, and foes break on you | 64 → 71 | 82 → 88 | 76 → 88 | 86 → 91 | 87 → 90 |
| Hard, then lets go | 60 → 70 | 66 → 69 | 66 → 69 | 80 → 83 | 88 → 91 |
| Lends the skin | 63 → 72 | 66 → 78 | 76 → 80 | 74 → 82 | 84 → 85 |
| All against sorcery | 56 → 62 | 74 → 79 | 65 → 72 | 63 → 68 | 78 → 84 |
| Gem Skin and nothing else | 46 → 52 | 54 → 56 | 50 → 52 | 56 → 62 | 72 → 71 |
| Sword Law, from above | 67 | 72 | 72 | 73 | 86 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Hard, and foes break on you | 73 → 91 | 85 → 91 | 86 → 93 | 94 → 98 | 88 → 96 |
| Hard, then lets go | 71 → 83 | 64 → 73 | 72 → 82 | 90 → 89 | 92 → 92 |
| Lends the skin | 76 → 89 | 68 → 85 | 76 → 86 | 79 → 91 | 84 → 91 |
| All against sorcery | 70 → 85 | 75 → 86 | 66 → 77 | 59 → 69 | 63 → 75 |
| Gem Skin and nothing else | 53 → 53 | 51 → 55 | 50 → 52 | 51 → 50 | 50 → 51 |
| Sword Law, from above | 87 | 83 | 83 | 81 | 89 |

- **The Form alone still isn't a bargain.** In a party it wins about as often as no style, and alone it wins less.
- **Every way through the tree gains.** In a party it's mostly 2 to 11 points, and alone it's up to 18, most of it at Tiers I to III.
- **Staying hard is ahead of Sword Law now.** In a party it wins 88 to 91 at Tiers II to IV, where Sword Law wins 72 or 73. Alone it wins 91 to 98.

## Medicine Palm as one plant

On 31 December 2026 the three branches of [Medicine Palm](styles.md#medicine-palm) became [one plant](styles/medicine-palm.md#the-plant): 14 leaves and flowers above the ground, and 7 roots below it. It had 33 abilities. Nine are part of another ability now, some from a later Tier, and three are gone.

Four ways of buying through the plant were played against four through the old branches, with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Wins in 100, in the same 1,500 fights of each kind at each Tier. Differences of 2 points are mostly luck.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Healer, plant | 55 | 64 | 67 | 80 | 90 |
| Healer, branches | 58 | 64 | 67 | 80 | 91 |
| Sworn doctor, plant | 54 | 69 | 67 | 77 | 90 |
| Sworn doctor, branches | 54 | 71 | 64 | 75 | 89 |
| Both flowers, plant | 55 | 68 | 72 | 81 | 90 |
| Both, branches | 55 | 70 | 68 | 79 | 89 |
| Fallen doctor, plant | 54 | 67 | 73 | 78 | 86 |
| Fallen doctor, branches | 55 | 65 | 75 | 77 | 86 |
| Sword Law | 65 | 72 | 71 | 71 | 85 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Healer, plant | 71 | 70 | 75 | 84 | 93 |
| Healer, branches | 72 | 71 | 76 | 84 | 85 |
| Sworn doctor, plant | 70 | 84 | 88 | 95 | 92 |
| Sworn doctor, branches | 69 | 70 | 85 | 94 | 94 |
| Both flowers, plant | 70 | 83 | 94 | 95 | 92 |
| Both, branches | 70 | 72 | 93 | 95 | 94 |
| Fallen doctor, plant | 68 | 77 | 78 | 86 | 85 |
| Fallen doctor, branches | 69 | 77 | 79 | 85 | 84 |
| Sword Law | 87 | 83 | 84 | 82 | 89 |

- **In a party every way to play is within about 4 of what it was.**
- **Putting foes to sleep comes earlier.** *Three Points* now makes your statuses last by itself, so a sworn doctor alone wins 14 more at Tier II, level with Sword Law. If that's too much, *Lock the Knee* can wait until Tier III to leave a foe Dazed.
- **The healer alone gains 8 at Tier V,** because the way to the second flower is shorter.
- **The quickest way to the capstone is 41 XP** with the Form. It was 45.
- **Not played by the script:** distance, clearing statuses, *Close the Channel* ending a stance, *Walk On*, *Doctor's Eye* and the capstone.

`python3 tools/combat-sim/medicine_plant.py 1500` runs the table for both trees. `medicine_palm.py` still plays the branches.

## Twenty Five Purities as eyes within eyes

On 31 December 2026 the branches of [Twenty Five Purities](styles.md#twenty-five-purities-path) became [four eyes, each inside the last](styles/twenty-five-purities-path.md#eyes-within-eyes). It had 44 abilities. With First Purity and the Last there are 25 now: 13 are part of another ability, some from a later Tier, and 8 are gone.

Five ways of buying through the eyes were played against five through the old branches, with the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Wins in 100, in the same 800 to 1,000 fights of each kind at each Tier. Differences of 2 or 3 points are mostly luck.

| In a party | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Flesh first, eyes | 57 | 67 | 76 | 82 | 93 |
| Flesh first, branches | 57 | 72 | 73 | 79 | 91 |
| Sight first, eyes | 64 | 75 | 75 | 82 | 94 |
| Sight first, branches | 60 | 70 | 75 | 76 | 92 |
| Mind first, eyes | 59 | 65 | 69 | 79 | 91 |
| Mind first, branches | 59 | 65 | 71 | 73 | 87 |
| Water first, eyes | 59 | 73 | 75 | 82 | 94 |
| Water first, branches | 59 | 68 | 68 | 75 | 86 |
| A mix, eyes | 59 | 74 | 78 | 83 | 95 |
| A mix, branches | 61 | 72 | 69 | 82 | 89 |
| Sword Law | 66 | 74 | 71 | 71 | 85 |

| Alone | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Flesh first, eyes | 64 | 69 | 91 | 95 | 99 |
| Flesh first, branches | 63 | 74 | 81 | 90 | 93 |
| Sight first, eyes | 85 | 85 | 92 | 95 | 99 |
| Sight first, branches | 68 | 79 | 89 | 86 | 97 |
| Mind first, eyes | 77 | 73 | 86 | 95 | 99 |
| Mind first, branches | 76 | 73 | 85 | 86 | 94 |
| Water first, eyes | 67 | 78 | 91 | 94 | 99 |
| Water first, branches | 70 | 73 | 80 | 87 | 92 |
| A mix, eyes | 78 | 83 | 93 | 96 | 99 |
| A mix, branches | 77 | 80 | 80 | 91 | 94 |
| Sword Law | 85 | 83 | 84 | 81 | 89 |

- **In a party the weaker ways catch up.** At Tier V all five are 2 to 8 above what they were.
- **Alone, this is one of the strongest styles from Tier III,** and it was close to that already. If it's too much, three purities instead of two could open each pupil (`need=3`).
- **Sight alone gains 17 at Tier I,** because it takes *They See It Too* first. That is level with Sword Law.
- **Flesh is 5 lower at Tier II,** because its first upgrades come later.
- **The quickest way to the capstone is still 61 XP** with the Form.
- **Not played by the script:** what you give up, the capstone, most statuses, movement, *Refuse* outside a clash, *Through the Typhoon*, *Unclouded*, *Mind Like a Closed Gate* and *Purity of Blood*.

`python3 tools/combat-sim/purities_eyes.py 1000` runs the table for both trees. `purities.py` still plays the branches.

## Spells that can't be parried

On 31 December 2026 fighters lost most of their answers to magic: [sorcery can't be clashed or parried](combat.md#you-cant-parry-a-lie). The first table is the Art Disciplines, 7,680 fights each. Foes can no longer clash their spells.

| Discipline | Before | After |
| --- | --- | --- |
| Red Hand | 88.6 | 89.1 |
| White Hand | 86.7 | 88.3 |
| The Refined | 84.9 | 87.1 |
| Word-Smith | 85.8 | 86.2 |

The second is the heroes' side: all twelve other Disciplines with no martial trees, against foes whose archers were all turned into sorcerers, 640 fights each.

| | Before | After |
| --- | --- | --- |
| In a party | 82.4 | 80.9 |
| Alone | 81.9 | 80.7 |

- **It's a small change to who wins.** Nearly every foe in the compendium fights with a weapon, so most fights won't change at all. A fight full of sorcerers gets a little harder.
- **The Refined gains most,** 2 points. The gap between the best and worst Art Discipline shrinks from 3.6 points to 3.
- **Alone, the Master and the Iron Monk lose most,** about 4 points each. They live on *Swat Flies* and *Drunken Stagger*.
- **Not played by the script:** interrupts from martial styles, and *Perfect Counter* and *Rooted Mountain* against sorcery.

`python3 tools/combat-sim/winrates.py Art --fights 7680` runs the first, and `TUNE=foe_mages=artillery python3 tools/combat-sim/level.py Iron Edge Breath --fights 640` the second. Add `cant_parry=False` to `TUNE` for the old rule.

## The Art of Cutting as crossing cuts

Since 31 December 2026 the tree is straight cuts that cross, with 33 abilities where it had 35. *Sever the Distance* and *Unbroken Stream* are gone and *Divide the Many* is called *Steady Grip*. Four upgrades became abilities of their own, because you can now reach them without what they used to improve: *Two Steps*, *Already Gone*, *The Shade Cuts* and *Ahead of the Blade*. *First Cut* ignores 2 Armor, up from 1.

For a few hours that day the tree had 28 abilities, with *Ryam's Lesson*, *Guard Means Nothing*, *Never Fully Drawn*, *Unravel*, *Cut Between Moments* and *Unbroken Stream* built into others. Ethan asked for them as abilities of their own again, and then took *Unbroken Stream* out. *Meti's Infinite Edge* now deals its damage twice only on a crit.

Each fighter spends the same XP on one way down the tree. Wins out of 100, 1,200 fights for each foe group:

| Way down | Party I | II | III | IV | V | Alone I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The three branches, before | 58 | 70 | 72 | 82 | 95 | 75 | 75 | 84 | 99 | 99 |
| Down the left edge (damage) | 54 | 66 | 70 | 83 | 92 | 71 | 71 | 78 | 92 | 97 |
| Left of the middle | 56 | 65 | 67 | 72 | 93 | 70 | 71 | 75 | 80 | 96 |
| Down the middle (movement) | 55 | 61 | 57 | 61 | 77 | 70 | 67 | 63 | 66 | 70 |
| Down the right edge (control) | 52 | 64 | 56 | 59 | 75 | 64 | 68 | 60 | 64 | 65 |
| Sword Law, four ways | 58 to 61 | 66 to 73 | 67 to 74 | 75 to 81 | 88 to 93 | 76 to 81 | 70 to 87 | 75 to 84 | 81 to 96 | 94 to 99 |

The harder fights of [Sword Law's test](#sword-law-as-six-swings):

| Way down | Party IV | V | Alone IV | V |
| --- | --- | --- | --- | --- |
| The three branches, before | 16 | 39 | 91 | 96 |
| Down the left edge (damage) | 17 | 28 | 66 | 73 |
| Left of the middle | 7 | 27 | 36 | 70 |
| Sword Law, four ways | 6 to 8 | 19 to 26 | 29 to 55 | 46 to 67 |

- **Level with Sword Law up to Tier III, and a little ahead from Tier IV,** for a fighter who goes down the left edge. The lead shows in the harder fights. In ordinary ones the two are level at Tier V.
- **Taking *Unbroken Stream* out costs the left edge 7 points at Tier IV and 3 at Tier V.** With it, the left edge won 90 and 95 in a party, and 28 and 41 in the harder fights.
- **The second point of Armor hardly shows.** With *First Cut* at 1 Armor every number is within 2 points of these. Few foes in these fights wear enough for it to matter.
- **The middle and the right look weak here, but most of what they do isn't played:** movement, reach, taking Flame, the gambits and the interrupts. Before, those branches weren't measured at all.

`python3 tools/combat-sim/cutting_cuts.py 1200` runs it. Add `hard` for the second table and `form=1` for *First Cut* at 1 Armor.

## Pankrash without improvements that come free

On 31 December 2026 four Pankrash abilities stopped improving at a later Tier. What they gained is bought instead: *Bear Hug* and *Vagrant in a Barrel* at Tier II, *Holy Fool* and *Throw Out of the Ring* at Tier III. Wins in 100 for the same XP, 400 fights for each kind of fight, before and after:

| Fighter | Party II | III | IV | V | Alone II | III | IV | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Patient, before | 70 | 71 | 79 | 84 | 94 | 93 | 80 | 67 |
| Patient, after | 70 | 70 | 79 | 84 | 94 | 92 | 79 | 67 |
| Sends blows back, before | 74 | 72 | 79 | 84 | 94 | 94 | 81 | 68 |
| Sends blows back, after | 74 | 70 | 76 | 82 | 94 | 92 | 76 | 64 |
| Wrestler, before | 72 | 68 | 74 | 81 | 94 | 93 | 80 | 69 |
| Wrestler, after | 69 | 68 | 70 | 79 | 95 | 92 | 74 | 66 |

- **Most fighters lose 1 to 5 points at Tiers III to V,** and 6 at most (a lone wrestler at Tier IV). Tier I doesn't change.
- *Throw Out of the Ring* isn't played in this test.

`python3 tools/combat-sim/pankrash_rings.py 400` runs it.

## Pankrash by touching

The same day Pankrash's rings changed again: a node opens once you know one that touches it, in place of any two on the ring outside it. Eight ways of buying were played 300 times in each kind of fight. Wins in 100, from the weakest way to the strongest:

| Tier | Party, any two | Party, touching | Alone, any two | Alone, touching |
| --- | --- | --- | --- | --- |
| II | 67–74 | 66–74 | 93–95 | 93–95 |
| III | 62–70 | 64–72 | 91–92 | 90–92 |
| IV | 66–79 | 67–77 | 74–79 | 73–79 |
| V | 76–84 | 78–84 | 64–67 | 64–70 |

- **It's about as strong as before.** You reach the keystones with fewer abilities, but you can't pick the best of each ring.
- **The quickest way to the capstone is 38 XP** with the Form (50 before).

`python3 tools/combat-sim/pankrash_rings.py 300` runs it.

## The other trees without improvements that come free

The same day the rule reached the other martial trees: nothing in a tree gets better by itself with your Tier. Of about 120 improvements, those worth 5 XP or more became 38 abilities to buy, in 17 trees, and the rest were cut. Amounts equal to your Tier stay, and so do the Five Elements' free circle and Demon Flips the Cart's lifting strength. Empty Palms is being rebuilt separately.

- **Checked in the app's fights:** each new ability does what its text says, and does nothing until it's bought.
- **Win rates:** the table shows wins lost in 100 for the same XP at Tiers II to V, against the tree before. About 400 to 1,000 fights for each kind of fight, so 1 or 2 points are luck. The other 11 styles mostly lost 0 to 4. Pushes, distance and clearing statuses aren't played.

| Style | Party | Alone | Given back | Party after | Alone after |
| --- | --- | --- | --- | --- | --- |
| Medicine Palm | 0 to 1 | 8 to 14 | *Lock the Knee* can leave a foe Dazed the first time | 0 to 1 | 0 to 1 |
| Shivering Arrow | 1 to 5 | 3 to 7 | *Quick Shot* counts as Hold 2 | 1 to 3 | 0 to 4 |
| Vertigo Bullet | 1 to 4 | 1 to 6 | *Turn Them Round* knocks a dizzy foe Prone | 0 to 4 | 0 to 5 |
| Sword Souls | 0 to 6 | 1 to 3 | *Scatter the Field* reaches Short; *Blades in Orbit* also hits one foe at Short | 0 to 1 | 1 |
| Twenty Five Purities | 0 to 6 | 1 to 6 | *They See It Too* works on your own misses | 0 to 4 | 0 to 4 |
| Diamond Soul (Tiers IV and V only) | 0 to 3 | 0 to 6 | *One Stone* gives +1 Armor while nobody else wears your skin | 0 to 2 | 0 to 2 |

- **Given back means from the start:** each is part of its ability as soon as you buy it, so nothing grows by itself. *Already Drawn*, *Off Their Feet* and *Both Sides of the Glass* are folded into the abilities they improved, which leaves 35 of the 38. At Tier I that makes a lone Vertigo Bullet fighter win 6 more fights in 100, and lone Shivering Arrow and Purities fighters 3 to 4 more.

## Empty Palms, an open hand

Later on 31 December 2026 [Empty Palms](styles.md#empty-palms) became one open hand, with an ability for each of its 27 bones and three keystones above the fingertips. That's 30, and there were 20. Ten of them are things that used to come free: a longer reach, a third palm, a surer parry, what *Ovis' Palm* does to a foe it throws into something, and so on. Now each is learned.

Wins in 100 for a party of four with one Empty Palms fighter, for the same XP: 12, 20, 37, 55 and 76 at Tiers I to V, with the Form. Each fighter fought 900 times in each kind of fight, which is good to about 2 points.

| Fighter | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Thumb, then little finger | 56 | 70 | 69 | 76 | 88 |
| Thumb and index finger | 55 | 70 | 66 | 73 | 86 |
| Index finger, then ring | 59 | 71 | 69 | 74 | 89 |
| Middle finger, then little | 63 | 73 | 70 | 74 | 87 |
| Ring finger, then middle | 59 | 70 | 74 | 80 | 89 |
| Little finger, then ring | 59 | 69 | 69 | 74 | 87 |
| A bit of everything | 59 | 70 | 74 | 77 | 88 |
| Before: many palms | 63 | 75 | 75 | 80 | 93 |
| Before: the great palm | 56 | 65 | 77 | 82 | 91 |
| Before: calm | 61 | 72 | 74 | 82 | 91 |
| Sword Law | 66 | 70 | 72 | 71 | 86 |

Alone, the same fighters:

| Fighter | I | II | III | IV | V |
| --- | --- | --- | --- | --- | --- |
| Thumb, then little finger | 73 | 76 | 68 | 82 | 90 |
| Thumb and index finger | 74 | 77 | 68 | 82 | 90 |
| Index finger, then ring | 79 | 78 | 82 | 90 | 96 |
| Middle finger, then little | 82 | 84 | 83 | 85 | 88 |
| Ring finger, then middle | 80 | 83 | 92 | 92 | 94 |
| Little finger, then ring | 80 | 80 | 79 | 86 | 91 |
| A bit of everything | 78 | 83 | 88 | 89 | 93 |
| Sword Law | 87 | 84 | 83 | 82 | 89 |

- **Most of the hand is about level with the tree it replaces**, though it buys more abilities for the same strength.
- **The flurry came with the Form at first.** Now it's *Flurry of Palms*, the first ability anyone learns, in the place of *It Looked Like Nothing*, which stopped foes clashing from a distance. At Tier I that changed nothing in a party. Later it costs up to 4 in a party and up to 8 alone, the thumb most of all.
- **A round of changes the same night.** *Prayer of Forgiveness* is free now, where it cost an action, and its Defense is a passive of its own, *Nothing in the Hand*. It took the place of *A Short Lecture*, so the hand still has 27 bones. *Little-Finger Parry* works on a 5 or 6, and on 4 to 6 with *Two Fingers*: one worse than before. *YISUN's Open Palm* wins a clash and adds the foe's Flame to the blow, where it was a Strike that couldn't miss, which the script never played. Beside the hand before, the early parry costs up to 3 fights in 100 at Tiers I and II, and losing *A Short Lecture* costs those who climb the ring finger up to 5 at Tier IV. The thumb and the index finger gain up to 5 in a party and up to 15 alone from Tier IV. These tables are from after the change.
- **The thumb is the weakest finger until its keystone,** by up to 8 in a party at Tier III, and more alone. It's for one enormous foe, and the test has few of them. If it's too weak at the table, let *Handprint in the Street* do more first.
- **The capstone is further away.** The quickest way there is 63 XP with the Form, before you pay for the capstone, and it was 38.
- **Not played by the script:** reach, pushes, movement, cover, flyers, being Prone and the capstone. The index finger is mostly these.

`python3 tools/combat-sim/empty_palms_fingers.py 450` runs both tables in under a minute.

## The art of Space

On 31 December 2026 Space became the first subject with an [art of its own](art.md#the-art-of-space). The app's fights compare White Hands who start the same and then spend some XP on it, spend it elsewhere, or keep it. They meet the same foes with the same dice, and the computer plays everybody.

150 fights each (100 for Tier V alone), give or take about 5. The White Hand prepares only the spells of Space, so the new abilities get used. The party is a Cutter, an Iron Monk and a Wall of Throne; its fights are Deadly.

| Wins in 100 | Tier III party | Tier III alone, Hard |
| --- | --- | --- |
| None of it | 78 | 98 |
| All four upgrades (18 XP) | 79 | 97 |
| *The Room Between* and *The Long Hall*, with what they need (19 XP) | 78 | 96 |
| Flesh alone, for comparison | 79 | 97 |
| *Heart in Hand*, on top of Flesh (5 XP) | 81 | 89 |

| Wins in 100 | Tier V party | Tier V alone, Deadly |
| --- | --- | --- |
| None of it | 87 | 88 |
| 33 XP elsewhere | 89 | 88 |
| Upgrades and *Here and There* | 87 | 92 |
| *There Is No Distance* as well | 87 | 92 |
| The same, cast as soon as it can be | 82 | 94 |

- **Nothing had to be weakened.** For the same XP it's about as strong as going deeper anywhere else.
- **The worry was *There Is No Distance* beside people who hit everybody at Close.** With three Juggernauts at Tier V, casting it as soon as possible won 55 fights in 100 against 48 without it. That's its best case, and it's a small gain for 33 XP. In an ordinary party it costs a few fights, because the foes get to everybody too.
- ***Heart in Hand* is a risk alone.** Fights end sooner, but more of them are lost.
- **What this can't show:** the computer rarely casts *Here and There*, *The Long Hall* and *The Room Between*, and doesn't set up clever moves with doorways. A person will get more out of them. They start Tier V with 5 Halo here, or the big powers would come too late to matter.

`node tools/play-fights/art-fights.js <site> 3 150` runs it; the options are at the top of the file.

## The arts of Self, Sight and Time

On 31 December 2026 the other three White subjects got [arts of their own](art.md#a-subjects-own-art), tested the way Space was: the same White Hand, foes and dice, with the computer playing everybody. 100 fights each, give or take about 6. In a party the fights are Deadly. Alone they're Hard at Tier III and Deadly at Tier V. At Tier V everybody starts with 5 Halo.

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| **Self**: none of it | 79 | 96 | 84 | 93 |
| The same XP elsewhere | 75 | 98 | 89 | 87 |
| The upgrades | 76 | 96 | 86 | 92 |
| With *Ten Thousand Selves* | | | 86 | 97 |
| With *A Greater Form Still* as well | | | 84 | 97 |
| **Sight**: none of it | 77 | 91 | 88 | 87 |
| The same XP elsewhere | 79 | 88 | 88 | 85 |
| The upgrades | 77 | 91 | 92 | 88 |
| With *Eyes on Every Wall* | | | 93 | 76 |
| With *Eyes Down* as well | | | 93 | 76 |
| **Time**: none of it | 78 | 84 | 95 | 81 |
| The same XP elsewhere | 78 | 87 | 96 | 84 |
| The upgrades | 79 | 85 | 95 | 87 |
| *The Same Wound* | 79 | 91 | 97 | 90 |
| *Tomorrow's Strength* | 83 | 78 | 96 | 78 |
| With *The River's Bed* | | | 95 | 86 |
| With *Between Two Seconds* as well | | | 95 | 85 |

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| *Yesterday's Sword* | 82 | 90 | 88 | 96 |
| Its two subjects without it | 78 | 90 | 88 | 87 |

- **Nothing had to be weakened.** In a party every version is within the test's error of spending the XP elsewhere.
- ***Eyes on Every Wall* is for a party.** Alone it cost 11 fights in 100, because you lose your cover and have nobody to share the eyes with. That's its price, so it stays. The computer no longer casts it alone.
- ***Yesterday's Sword* and *The Same Wound* are the best buys alone.** At Tier V each wins 9 more fights in 100 there, and almost nothing more in a party. Watch both at the table.
- ***Tomorrow's Strength* is a gamble alone.** It won about 6 fights in 100 fewer there, because the turn you borrowed has to be paid back while everybody is looking at you.
- **What this can't show:** the computer never got anything out of *The One Who Stayed*, *A Better Lie* and *Keep It for Later* in these fights, and rarely used *Leave It Behind* and *The Blind Room*. They need a person who plans a turn ahead. A fixed test checks that each one works.

## The arts of Stone, Steel, Paper and Air

On 31 December 2026 the four Red subjects got [arts of their own](art.md#a-subjects-own-art), tested the way the White ones were: 100 fights each, give or take about 6, with the computer playing everybody. The sorcerer is a Red Hand here. In a party the fights are Deadly. Alone they're Hard at Tier III and Deadly at Tier V. At Tier V everybody starts with 5 Halo.

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| **Stone**: none of it | 80 | 69 | 89 | 61 |
| The same XP elsewhere | 81 | 67 | 90 | 57 |
| The upgrades | 81 | 83 | 90 | 66 |
| *It Stays Standing* | 79 | 81 | 93 | 63 |
| *A House with No Doors* | 80 | 83 | 87 | 63 |
| With *The Field Obeys* | | | 88 | 55 |
| With *Down Is Where I Say* as well | | | 90 | 55 |
| **Steel**: none of it | 76 | 80 | 87 | 63 |
| The same XP elsewhere | 76 | 77 | 87 | 62 |
| The upgrades | 74 | 80 | 88 | 59 |
| *Drop Them* | 77 | 80 | 90 | 58 |
| With *The Armour Stands Up* | | | 90 | 56 |
| With *Every Blade Is Water* as well | | | 90 | 56 |
| **Paper**: none of it | 83 | 96 | 93 | 85 |
| The same XP elsewhere | 82 | 97 | 93 | 85 |
| The upgrades | 83 | 97 | 92 | 92 |
| *Struck Through* | 81 | 97 | 92 | 98 |
| With *The Library at War* | | | 91 | 96 |
| With *Write One True Thing* as well | | | 91 | 96 |
| **Air**: none of it | 81 | 74 | 87 | 63 |
| The same XP elsewhere | 82 | 74 | 87 | 61 |
| The upgrades | 83 | 72 | 87 | 61 |
| *Updraft* | 81 | 72 | 89 | 67 |
| With *Weather* | | | 89 | 62 |
| With *No Sound at All* as well | | | 89 | 63 |

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| *Siege Works* | 81 | 69 | 90 | 56 |
| Its two subjects without it | 81 | 69 | 90 | 56 |
| *Burning Letter* | 82 | 97 | 92 | 84 |
| Its two subjects without it | 81 | 97 | 93 | 85 |

- **In a party every version is level.** Each one is within the test's error of spending the XP elsewhere, *Down Is Where I Say* and *Burning Letter* too.
- ***It's Still Burning* is a choice now.** It used to leave the band burning after every cast, and its own side burned with it: 11 fewer wins in 100 in a Tier III party, and 24 fewer alone at Tier V. Now the caster decides, and the computer only lets it burn where none of its friends stand.
- ***It Stays Standing* leaves one spike at a time.** At first every cast left another one. It's still the best buy alone at Tier III, about 12 more wins in 100, because you fight from behind your own cover. In a party, and at Tier V, it adds next to nothing.
- ***Struck Through* is good alone** at Tier V, about 6 more wins in 100 than the upgrades by themselves. It takes away one big move from a foe who has only one.
- **A wall or an engine can hurt you alone.** *Rampart* and *Siege Works* cost a lone sorcerer 8 or 9 fights in 100 when the computer used them every time, because hiding gives nobody else a chance to act. The computer now keeps them for when they help. The table shows it that way.
- ***The Field Obeys* costs a lone sorcerer 11 fights in 100** at Tier V: an action and 4 Flame early on is a lot when nobody covers for you. In a party it breaks even. *The Armour Stands Up* now has your damage bonus, since at first it hit too softly to be worth its price.
- **What this can't show:** the computer never uses *Ride the Ground* or *Chained Together*, and seldom casts the spells that *Up to the Knees*, *Come Here*, *Written Orders* and *In Your Own Voice* improve. It rarely finds a good moment for *Down Is Where I Say*, *Every Blade Is Water* and *No Sound at All*. Those need a person. A fixed test checks that each one works.

## The arts of Flesh, Mind, Heart and Soul

On 1 January 2027 the four Red-White subjects got [arts of their own](art.md#a-subjects-own-art), so all twelve have one. They were tested the way the others were: 100 fights each, give or take about 6, with the computer playing everybody. The sorcerer is a Word-Smith here. In a party the fights are Deadly. Alone they're Hard at Tier III and Deadly at Tier V. At Tier V everybody starts with 5 Halo.

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| **Flesh**: none of it | 72 | 92 | 97 | 93 |
| The same XP elsewhere | 72 | 94 | 98 | 96 |
| The upgrades | 72 | 92 | 97 | 97 |
| *One Blood* | 71 | 92 | 96 | 96 |
| *WITHER* | 74 | 93 | 96 | 96 |
| With *Storey High* | | | 96 | 98 |
| With *DIE* as well | | | 96 | 100 |
| **Mind**: none of it | 79 | 88 | 96 | 82 |
| The same XP elsewhere | 79 | 90 | 96 | 83 |
| The upgrades | 83 | 94 | 95 | 88 |
| *The Wrong Face* | 81 | 93 | 94 | 89 |
| *Never Met Them* | 79 | 94 | 96 | 88 |
| With *Come and Dream with Me* | | | 95 | 92 |
| With *That Was Never Them* as well | | | 96 | 89 |
| **Heart**: none of it | 73 | 90 | 97 | 84 |
| The same XP elsewhere | 74 | 92 | 98 | 85 |
| The upgrades | 73 | 89 | 97 | 84 |
| *Swear It* | 75 | 89 | 97 | 84 |
| *Every Door at Once* | 80 | 89 | 96 | 83 |
| With *The Whole Room Loves You* | | | 97 | 87 |
| With *Nobody Wants This* as well | | | 98 | 91 |
| **Soul**: none of it | 76 | 89 | 94 | 76 |
| The same XP elsewhere | 77 | 89 | 95 | 80 |
| The upgrades | 76 | 90 | 96 | 77 |
| *A Fair Offer* | 77 | 94 | 98 | 81 |
| *One Fire* | 74 | 89 | 93 | 75 |
| With *Out of the Body* | | | 96 | 89 |
| With *The Bill* as well | | | 96 | 89 |

- **In a party every version is within the test's error** of spending the XP elsewhere. A Tier V party with a Word-Smith wins nearly every one of these fights whatever they buy, so that column can't show much.
- ***A Fair Offer* costs 3 Flame now.** At 2 it won a lone sorcerer 12 more fights in 100 than the upgrades did, for 5 XP. At 3 it's level.
- ***Out of the Body* is the strongest of these alone**, about 12 more wins in 100. Its worth is the turn the foe spends getting its soul back. When we let the foe do it for one action, the keystone was worth nothing alone, so it keeps its price.
- ***A Splinter* is the best upgrade alone**, about 6 more wins in 100, because a foe with friends spends one attack on them.
- ***The Whole Room Loves You* could make a fight last forever.** A flying foe with no Flame never won the clash, and the sorcerer couldn't reach it. A foe that's held off now gathers Flame for the next clash.
- ***Come and Dream with Me* is a spell for the start of a fight.** When the computer cast it in round 3, instead of finishing a foe that was nearly down, a lone sorcerer won 12 fewer in 100. It doesn't do that any more, and so it hardly ever casts it alone.
- **What this can't show:** the computer never uses *Somebody You Loved*, *Trade Eyes*, *Passenger* or *Name on Paper*. In these fights it never found a use for *Storey High* or *The Bill*, and hardly any for *It's Mutual*, *Fine Print* and *They Can Lean on It*. Those need a person. A fixed test checks that each one works.

To run it again: `node tools/play-fights/art-fights.js <built site> <Tier> 100 deadly` with `ART=Flesh`, `Mind`, `Heart` or `Soul`, `HALO=5` for Tier V, and `SOLO=1` for one hero alone.

## Words of power, and three spells for the battlefield

On 2 January 2027 [PERISH and FALL](art.md#words-of-power) became single words, Flesh got two spells in their place, and three [crossings](art.md#crossings) came in that change the field. They were tested like the arts above: 100 fights each or more, give or take about 7, with the computer playing everybody. In a party the fights are Deadly. Alone they're Hard.

| Wins in 100 | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| **Flesh**: none of it | 67 | | 72 | |
| The upgrades | 66 | 83 | 70 | 100 |
| *Grasping Hands* | 72 | 88 | 77 | 100 |
| Its two subjects without it | 66 | 76 | 69 | 99 |
| *Wall of Flame* | 63 | 57 | 70 | 93 |
| Its two subjects without it | 64 | 57 | 71 | 94 |
| *The Drain* | 69 | 55 | 75 | 96 |
| Its two subjects without it | 67 | 56 | 74 | 95 |

- ***Grasping Hands* no longer hurts when it comes up.** At first everybody it beat took the caster's Tier in damage as well. That won a lone sorcerer 94 fights in 100 at Tier III, against 74 without it. Now the hands knock foes down, and only the ground hurts. It's still the strongest of the three. Its Tier V numbers alone are from before that change.
- **A wall of fire is easy to put in your own way.** When the computer used it freely it cost a lone sorcerer 23 fights in 100 at Tier III, and its friends with swords had to walk round it. Now it doesn't draw one alone, and it counts its friends' walk as well as the foes'.
- **What this can't show:** the computer seldom finds a good place for *The Drain*, and few foes in these fights are sorcerers, so *Bend the Lie* was only checked by hand with fixed dice.

## Where Styles Meet

On 1 January 2027 the abilities that need two styles got [a page of their own](where-styles-meet.md), with twelve new ones. Each was tested on a fighter who knows both halves: once with the ability, once with the same 4 or 5 XP spent elsewhere (which can go deeper into either style), and once with that XP kept. The foes and dice were the same each time, and the computer played everybody. The fights are Deadly, 150 for each number, give or take about 5.

Wins in 100, with it / XP elsewhere / XP kept:

| Ability | Tier III party | Tier III alone | Tier V party | Tier V alone |
| --- | --- | --- | --- | --- |
| *The Line Goes On* | 81 / 83 / 81 | 74 / 75 / 74 | 82 / 83 / 82 | 94 / 95 / 94 |
| *Pale Bolt* | 87 / 87 / 87 | 99 / 100 / 99 | 89 / 89 / 89 | 97 / 97 / 97 |
| *Two Mouths* | 83 / 83 / 83 | 89 / 86 / 87 | 92 / 92 / 92 | 100 / 100 / 100 |
| *Not Worth a Fist* | 87 / 84 / 85 | 94 / 91 / 91 | 91 / 89 / 89 | 95 / 97 / 95 |
| *Drive-By* | 87 / 84 / 85 | 77 / 79 / 78 | 83 / 85 / 85 | 98 / 99 / 99 |
| *A Cart Full of People* | 75 / 77 / 76 | 75 / 77 / 75 | 73 / 71 / 71 | 77 / 73 / 73 |
| *Flawless* | 80 / 81 / 80 | 58 / 61 / 58 | 92 / 90 / 91 | 100 / 100 / 100 |
| *Dark Cloud* | 82 / 83 / 82 | 76 / 83 / 75 | 83 / 83 / 83 | 93 / 93 / 93 |
| *Hands and Feet* | 85 / 88 / 87 | 87 / 89 / 87 | 81 / 81 / 83 | 97 / 95 / 95 |
| *No Space That Is Not a Sword* | 84 / 86 / 85 | 88 / 84 / 83 | 83 / 85 / 85 | 91 / 91 / 91 |
| *Cease to Be a Hand* | 87 / 86 / 86 | 91 / 91 / 90 | 93 / 91 / 92 | 99 / 98 / 99 |
| *Nobody Looks Up* | 79 / 79 / 79 | 63 / 64 / 63 | 89 / 93 / 89 | 100 / 100 / 100 |

- **Nothing had to be weakened.** The biggest gain over spending the XP elsewhere is 4 fights in 100, and the biggest loss is 7.
- ***Nobody Looks Up* was never needed.** By the time the computer crashes, it has more Flame than the foe has Guard, so getting past Guard changed nothing. It's the one to watch: it may be too weak for 5 XP.
- ***Flawless*, *Cease to Be a Hand* and *The Line Goes On* come up rarely at Tier III.** The computer puts all its Flame into one Strike, so it seldom makes a second one. Somebody who splits their Flame gets more out of them.
- **Wins can't show everything.** *Not Worth a Fist* and *Drive-By* let you end a turn away from the foe, which a person will use better than the computer does.

`node tools/play-fights/meet-fights.js <site> 3 150` runs it; the options are at the top of the file. `styles-meet.js` checks that each ability does what it says.

## Still to test

- The art of Space with people playing it: *Here and There* and *The Long Hall* above all.
- The arts of Self, Sight and Time with people playing them: *The Blind Room*, *Leave It Behind* and *The River's Bed* above all.
- The arts of Flesh, Mind, Heart and Soul with people playing them: *Out of the Body*, *The Bill*, *DIE*, *It's Mutual* and *Passenger* above all.
- The arts of Stone, Steel, Paper and Air with people playing them: *Down Is Where I Say*, *Chained Together*, *Drop Them* and *Write One True Thing* above all.
- The abilities on [Where Styles Meet](where-styles-meet.md) with people playing them: *Nobody Looks Up* above all.
- Iron's Armor of 1 instead of 2: the win rates, and the gaps between Paths and between Iron's four Disciplines.
- Done: a simulation round with real parties, their abilities, Declare, Halo, Signatures, clashes, interrupts and foe moves. See [Simulated playtest](simulated-playtest.md), with battle logs and a count of choices per turn.
- Whether Edge characters' high Defense and low HP make them too safe or too fragile once foes use gambits.
- Tier V Hard fights trend a little harder than Tier I. Watch this at the table.
- Every number here should be checked again after real play.
- The Belligerent Knight's new *Fed by Wounds*: does the Knight fall behind before they're bloodied?
