---
title: Equipment
---

# Equipment

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

Equipment is kept light, in the spirit of *Exalted: Essence*'s panoply: a weapon is a **size** plus up to **two tags**, armour is one of two **weights**, and anything legendary is a [relic](relics.md) that grows with you. Gear matters, but your styles and Discipline do the heavy lifting. In KSBD a broken sword in the right hands beats a perfect one in the wrong hands.

Design decision: weapons barely differ in raw damage. Each size trades something, so no single weapon is simply best (see [the test below](#how-the-numbers-were-checked)).

## Weapons

Your **Edge** is your Tier plus your weapon's bonus (see [Combat](combat.md#guard-edge-armor-defense)).

| Size | Examples | Edge | Trade-off |
| --- | --- | --- | --- |
| **Light** | Knife, short sword, chain, bare hands | +0 | **+1 to hit** on every attack |
| **Medium** | Sword, spear, axe, staff | +1 | — |
| **Heavy** | Greatsword, maul, halberd | +2 | **−2 Defense** while you wield it |

- **Unarmed** counts as a light weapon. Unarmed martial styles add their own bonuses on top.
- **Ranged weapons** (bows, crossbows, guns) use the same sizes. A ranged weapon reaches **Medium** (light) or **Long** (medium and heavy), but it can't Press or Strike a foe at Close, unless it has the Point-Blank tag.
- **Improvised** weapons count as light and take a curse on attacks, unless you're an Iron Monk or a style says otherwise.
- **Changing weapons** costs your free move.

## Weapon tags

A weapon has up to **two** tags. A relic can have three.

| Tag | Effect |
| --- | --- |
| **Balanced** | Feint costs you 1 less Flame |
| **Concealable** | Can be hidden on the body; searches miss it unless they're thorough |
| **Gun** | Ranged. +1 Edge, but an Art user who sees the shot can turn the bullet aside with an interrupt and a clash of wills, adding their Will die (a sword carries its wielder's will; a bullet doesn't) |
| **Hooked** | You can use the Disarm and Hook gambits (see [Combat](combat.md#gambits-exalted-gambits-icon-statuses)), and Hook costs you 1 less Flame |
| **Paired** | Once a turn, a Press exceed (15+) gives you 1 more Flame |
| **Piercing** | Your Strikes ignore 1 Armor |
| **Point-Blank** | A ranged weapon that can also attack at Close |
| **Reach** | Melee that also reaches Short |
| **Shield** | +1 Defense, −1 Edge |
| **Smashing** | You can use the Sweep gambit (see [Combat](combat.md#gambits-exalted-gambits-icon-statuses)), Shove costs you 2 Flame instead of 3, and a Strike that crits can also knock the target back one band (**knockback**, free) |
| **Thrown** | Melee that can also be thrown to Medium (it's gone until you pick it up, unless you carry several) |
| **Two-handed** | +1 Edge. You can't use a shield or a second weapon |

Gambit discounts from tags and from techniques stack, but no gambit can cost less than 1 Flame.

**Sample weapons**

| Weapon | Size | Tags |
| --- | --- | --- |
| Throne-steel jian | Medium | Balanced |
| Knight's spear | Medium | Reach, Piercing |
| Pair of hook swords | Light | Paired, Hooked |
| Belligerent Knight's maul | Heavy | Two-handed, Smashing |
| Silverwood greatbow | Heavy (ranged) | Two-handed |
| Petal Knight's pistol | Light (ranged) | Gun, Concealable |
| Throwing knives | Light | Thrown, Concealable |
| Tower shield and short spear | Light | Shield, Reach |

## Armour

The "armour" term in the Guard formula (2 + Tier + armour) comes from what you wear.

| Weight | Guard | Cost |
| --- | --- | --- |
| **None** (robes, street clothes) | +0 | — |
| **Light** (leather, lacquer, a knight's coat) | +1 | — |
| **Heavy** (plate, scale, a temple guard's harness) | +2 | You can't Sprint, and you take a curse on stealth and on swimming or climbing |

- Worn armour raises **Guard** (how much Flame a foe needs to Strike you), not the **Armor** stat. Armor comes from your Path, tree nodes and relics.
- Armor from every source is **capped at 3**. Past that, damage maths breaks.
- Some styles and Disciplines work only unarmoured or in fine clothes (the Iron Monk's *Iron Body*, the Refined's *Platinum Silk*).

## Relics

A relic is a weapon, piece of armour or object with a name, a history and power of its own. Relics come from the **Artifact** Merit (see [Merits](beyond-combat.md#merits)) or from the story.

| Artifact rating | What you have |
| --- | --- |
| **1: Wonder** | A useful or one-use marvel with no combat stats: a compass that points to a door, a vault in an egg, a mask that remembers faces |
| **2: Relic** | A relic weapon, armour piece or worn object, with powers up to Tier III |
| **3: Great relic** | A relic of legend, with powers up to Tier V and a **legend power** |

- **Relic stats**: a relic weapon gets +1 Edge on top of its size and can take three tags. Relic armour gives +1 Guard more than its weight.
- **Powers grow with you**: once attuned, you awaken a relic's powers one at a time with XP, like *Exalted*'s Evocations. Each relic has its own short list of powers. Each relic is made of a material that gives it a trait and a theme. See [Relics](relics.md) for the rules and materials, and the [relic catalogue](relic-catalogue.md) for thirty sample relics.

## Consumables

One-use items are bought with **Resources** (a fitting purchase is just made; something rare is a roll or a story). Carry up to three into a fight. Each one is tagged with the turn slot it uses (see [Turn slots](combat.md#turn-slots)).

| Item | Effect |
| --- | --- |
| **Blade poison** · Free | Coat a weapon before a fight: your first Strike that hits leaves the target Poisoned |
| **Herbal brew** · Action | Gain vigor equal to your Tier + 2, or clear one status |
| **Fire dust** · Action | Thrown to Short: a Burst; everyone in it takes 2 damage and is Blinded |
| **Smoke pellet** · Free | You and allies at Close become Concealed until you attack |
| **Black powder charge** · Action | Thrown to Short, or set as a trap: a Burst dealing your Tier + 3 damage; destroys cover |
| **Wine of Lam** · Action | Gain 2 Flame and take a curse on your next attack. Iron Monks and Pankrash students ignore the curse |
| **Paper talisman** | One use of a Red spell you name when it's made (*Reshape Ground* or *Fold Soldiers*, say), even if you have no Art |

## How the numbers were checked

The weapon sizes and armour weights were run through the [mock fight simulator](playtest.md) (`python3 tools/combat-sim/sim.py equipment`): the whole party using one size, or one weight, against the standard and Hard fights at Tiers I, III and V, 2,000 fights each.

| Version tested | What happened | Change |
| --- | --- | --- |
| Light: +1 to hit on Presses only. Heavy: −1 Defense | Heavy was best and light worst everywhere: light won 68% of Hard Legend fights at Tier I, heavy 87% | Light gets +1 to hit on **every** attack; heavy costs **−2** Defense |
| Heavy armour: +2 Guard and +1 Armor | Heavy armour was much the best choice: Hard fights won 89–93% against 62–76% unarmoured | Heavy armour gives Guard only |

With the final numbers, Hard fights won:

| Choice | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Light weapon | 68% | 78–92% | 72–94% |
| Medium weapon | 71–77% | 71–91% | 61–94% |
| Heavy weapon | 69–83% | 66–91% | 54–91% |
| No armour | 74–76% | 63–87% | 52–90% |
| Light armour | 72–74% | 71–90% | 58–93% |
| Heavy armour | 80–84% | 77–93% | 66–93% |

Each range runs from the two-elites fight to the lone-Legend fight. Heavy weapons are a little stronger at Tier I and light weapons at Tier V, because a flat Edge bonus matters less once Strikes carry more Flame. That gives both a reason to exist. Heavy armour stays slightly ahead in the simulation, which doesn't model its real costs: no Sprint, and curses on stealth and movement.
