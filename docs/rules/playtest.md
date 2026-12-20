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

## Still to test

- A second simulation round that adds Declare, Halo and Signatures, and one representative tree for each Path.
- Whether Edge characters' high Defense and low HP make them too safe or too fragile once foes use gambits.
- Tier V Hard fights trend a little harder than Tier I. Watch this at the table.
- Every number here should be checked again after real play.
