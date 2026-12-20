---
title: Mock fights
---

# Mock fights

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

Before anyone plays at a table, the core numbers were tested with simulated fights: thousands of runs of the bare combat engine, to find out whether fights last 3 to 5 rounds, whether the encounter budget means what it says, and whether the game holds together from Tier I to Tier V. The simulator is in the repository at `tools/combat-sim/sim.py`.

## Method

- **The party**: four player characters, one of each Path (Iron, Edge, Breath, Art), using each Path's Defense, HP and Armor from [Characters](characters.md), a weapon worth +1 Edge, and the Guard formula.
- **The engine**: Press, Strike, Flame, Guard (with the Press reduction), Edge, Armor, crits, Scale, mobs, elites and Legends, as written in [Combat](combat.md) and [Foes and encounters](foes.md).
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
2. **Foe HP per Tier drops from 4 to 3**, so a standard foe is 6 + 3 × Tier.
3. **Elites** have half again a standard foe's HP (not double) and Edge Tier + 1.
4. **Legends** have ¾ of (standard HP × player characters) and Edge Tier + 2.
5. **Mobs** get one boon at six or more bodies, and +1 damage per three bodies.
6. **Deadly budget** is now player characters + 3, not × 2. A Legend alone is a Hard fight, and a Legend with one helper is Deadly.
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

Deadly is a Legend + 1 standard. Old-rule cells are from 1,500 fights each, new-rule cells from 2,000. Under the old rule a whole party's spread moved Deadly odds from 10% to 25%; under the new one every spread lands within a few points of the baseline, which is about the noise in a run this size. Rerun it with `python3 tools/combat-sim/builds.py attributes`. Defense also stops gambits, which foes don't use in this engine, so if anything Grace is still a touch underrated here.

## Tree builds

After the tree redesign, a second script, `tools/combat-sim/builds.py`, adds real tree builds to the bare engine. Each build is a party of four built the same way, with the nodes a character can afford at that Tier (about 7 nodes at Tier III, about 13 at Tier V, the rest of the XP going to Discipline abilities). Only the flat, always-on part of each node is modelled: Edge, Armor, Defense, HP, starting Flame, damage and Flame riders, and the built-in costs of Pattram's round-4 curse and Single Point's self-damage. Each cell is the win rate from 1,500 fights, with the average number of rounds in brackets.

**Tier III**

| Build | Hard: 2 elites + 2 standard | Hard: Legend alone | Deadly: Legend + 1 standard |
| --- | --- | --- | --- |
| Bare engine | 43% (5.6r) | 67% (4.2r) | 22% (5.0r) |
| Cutting | 62% (5.0r) | 85% (3.4r) | 44% (4.5r) |
| Sword Law | 73% (4.9r) | 90% (3.3r) | 54% (4.6r) |
| Pattram Sword Hand | 91% (3.9r) | 96% (2.8r) | 79% (3.7r) |
| Ki Rata | 72% (4.7r) | 95% (2.7r) | 67% (3.9r) |
| Murderous Blade | 74% (4.9r) | 72% (4.1r) | 42% (4.8r) |
| Krayu Mat | 61% (5.7r) | 90% (3.6r) | 54% (4.8r) |
| Head of John | 87% (5.6r) | 96% (3.8r) | 73% (5.1r) |

**Tier V**

| Build | Hard: 2 elites + 2 standard | Hard: Legend alone | Deadly: Legend + 1 standard |
| --- | --- | --- | --- |
| Bare engine | 37% (5.9r) | 75% (4.1r) | 29% (5.1r) |
| Cutting | 67% (5.6r) | 94% (3.2r) | 67% (4.7r) |
| Sword Law | 70% (5.1r) | 93% (3.2r) | 61% (4.6r) |
| Pattram Sword Hand | 85% (4.5r) | 100% (2.4r) | 85% (4.0r) |
| Ki Rata | 87% (4.2r) | 99% (2.0r) | 89% (3.2r) |
| Murderous Blade | 61% (5.6r) | 80% (4.0r) | 47% (5.0r) |
| Krayu Mat | 63% (6.3r) | 94% (3.7r) | 66% (5.0r) |
| Head of John | 84% (6.1r) | 98% (3.7r) | 76% (5.2r) |

What this showed, and what changed:

- **HP nodes were too strong.** In this engine an extra 2 HP per Tier on every character moved a Deadly fight by 25 to 30 points, more than any damage node. Every "+2 HP per Tier" tree node is now "+1 HP per Tier" (Old Shell, Ancient Hide, Train Until You Vomit, Steaming Body, Starve Untroubled, Gem Weight, Mendicant's Body). The same bonus on the Kind Person Origin and the Iron Body talent is unchanged for now.
- **Some new riders stacked too well.** These were cut back: *All or Nothing* (now +2 damage, and only on a Declared all-in Strike), *Three Blows* and *Exhausted Killer* (+2, not +Tier), *Predator's Hunger* (+1 to hit, not Edge), *First Touch* (+1), *First Blood* (+1 starting Flame, +2 with its upgrade), *A Few Serious Blows* (+2, or +Tier against a higher-Tier foe), and *Older Than Gods* (now extends Primal Movement to every Legend instead of adding Edge).
- **Read the spread with care.** Trees whose nodes are mostly flat numbers (Pattram, Ki Rata, Head of John) look strongest here, because the script can credit them in full. Trees built on movement, statuses, gambits and areas (Cutting's Severance, Murderous Blade's drain, Krayu Mat's protection, and most of the Art) look weaker than they are, because it can't. The result to trust is that no build now wins more than about 85–90% of Deadly fights, and that nothing else stands out the way the uncut Pattram build did (it won 99%).
- Every build sits well above the bare engine. That's expected, since the bare engine was always meant as a floor. If table play finds fights too easy, raise encounter budgets before cutting tree nodes.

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

## Compendium encounters

The [enemy compendium](compendium/index.md) comes with fifteen [sample encounters](compendium/encounters.md), three per Tier, run in this engine by `tools/combat-sim/compendium.py`, which reads the stat blocks from the pages. That check found brute Legends too strong (a brute now adds +25% HP to a Legend, not +50%) and showed that foes one Tier above the party count for more than their doubled cost.

## Still to test

- Done: a simulation round with real parties, their abilities, Declare, Halo, Signatures, clashes, interrupts and foe moves. See [Simulated playtest](simulated-playtest.md), with battle logs and a count of choices per turn.
- Whether Edge characters' high Defense and low HP make them too safe or too fragile once foes use gambits.
- Tier V Hard fights trend a little harder than Tier I. Watch this at the table.
- Every number here should be checked again after real play.
