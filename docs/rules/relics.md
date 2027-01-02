---
title: Relics
---

# Relics

A relic is a weapon, piece of armour or object with a name, a history and power of its own. It sleeps until someone bonds with it. As you carry it through fights that matter, you **awaken** its powers one at a time with XP, so a famous sword can grow with a character for a whole campaign.

Each relic has its own short list of powers, like a small tree, and a material that sets its theme. The Artifact rating sets how far up the Tiers the list reaches, not how long it is. You pay for powers with XP, as you do for tree nodes, and your Tier caps how deep you can go. A relic is never a second Key: see [Relics and Keys](#relics-and-keys).

## Artifact rating

Relics come from the **Artifact** Merit (see [Merits](beyond-combat.md#merits)) or from the story. When the story hands you one, the GM grants the Merit dots for free.

| Artifact rating | What you have | Powers |
| --- | --- | --- |
| **1: Wonder** | A useful or one-use marvel with no combat stats: a compass that points to a door, a vault in an egg, a mask that remembers faces. [Wonders](wonders.md) has twenty | None. A wonder does one thing |
| **2: Relic** | A relic weapon, armour piece or worn object | Powers of Tier I to III, usually four to six |
| **3: Great relic** | A relic of legend | Powers of Tier I to V, usually six to eight, and a **legend power** |

**Relic stats**: a relic weapon gets +1 damage on top of its size and can take three tags (see [Equipment](equipment.md#weapon-tags)). Relic armour gives +1 Armor more than its weight.

## Attunement

You attune to a relic in a scene of focus, bloodshed or ritual. Only one person can be attuned to a relic at a time. Unattuned, a relic is just a fine weapon, with no powers.

- **The waking gift**: when you first attune, its [material's trait](#materials) wakes, and so does one Tier I power of your choice, both for free.
- **Wielded, not owned**: a relic's powers work only while you wield, hold or wear it. A weapon's powers work only on attacks made with it. A **held** relic, such as a lantern or a pen, fills one of your [two hands](equipment.md#what-you-hold). A **worn** one, such as a ring or armour, doesn't. You can stay attuned to a held relic while it's put away: its powers sleep until you swap it into your hand.
- **Three at most**: you can be attuned to up to three relics at a time. To attune to another, end one attunement first. Wonders don't count toward the limit or the cost.
- **Attunement has a cost**: your first relic is free, and **each relic beyond the first costs 1 starting Flame** in every fight while you stay attuned to it. If this takes your starting Flame below 0, you start at 0 and gain no Flame on your first turn. You can end an attunement in a scene of rest; your awakened powers come back when you attune to it again.

??? note "Design note"

    Carrying many relics drains your power. One relic is free, so the usual case costs nothing; a character attuned to three relics, the most you can have, starts every fight 2 Flame down. The limit is there because the cost alone stops counting once your starting Flame is gone: at Tier I, a third or fourth relic would be free. It also makes choosing your three part of building your character. In the mock fights, a second relic on one character still helped the party a lot more than the Flame it cost (`relics.py materials`).

## Awakening powers

You spend XP to awaken a relic's powers, in downtime, like buying a tree node (see [Experience](trees.md#experience-growing-between-tiers)).

| Power | Cost | Limit |
| --- | --- | --- |
| A power | Its Tier + 2 XP: **3** at Tier I, **4** at II, **5** at III, **6** at IV, **7** at V | Its Tier can't be above your Tier. You need the powers listed under Needs |
| The legend power (great relics only) | **8** XP | Tier IV, and needs the powers listed |

- **The bond**: you can awaken **one power a session**, and only if you've carried the relic through a fight with real stakes, or a story scene that fits the power, since your last awakening. The relic is the teacher, so you need no manual.
- **Types** are the same as tree nodes. **Active** powers and **gambits** take a loadout slot, and an active (or a legend power) names the [turn slot](combat.md#turn-slots) it spends: *Active · Strike*, *Legend · Action*. **Interrupts** are always ready while you wield the relic and count toward your one interrupt a round. **Passive** powers are always on. An **Upgrade** improves the power it names.
- **Big powers**: Tier IV powers that work once a fight, and every legend power, need **Halo 6**, as capstones do (see [Halo](combat.md#halo)). Using them doesn't lower Halo.
- **The legend power** works once a story. It is a feat on the scale of a capstone.
- **Its colour**: a relic is Epic (purple) and a great relic is Legendary (orange). Once its legend power is awake, a great relic turns Ultimate (red). See [Item colours](equipment.md#item-colours).

## Materials

Every relic is made of something, and what it's made of shapes what it can become. A material gives three things:

- **A trait**: a small passive the relic has from the moment you attune, at no XP cost. Like every passive, it needs no decision in a turn.
- **Themes** its powers lean toward, for the GM and player writing them.
- **Resonance and dissonance**: who it answers to, and who it fights (see [Resonance](#resonance)).

| Material | What it is | Trait | Powers lean toward | Resonant | Dissonant |
| --- | --- | --- | --- | --- | --- |
| **Angel-stuff** | Puresilver, feathers, halo-glass: things exhaled or shed by angels | Your first Press each round against a devil gives 1 more Flame | Silence, emptiness, sealing the Art, purging devils | Angels | Devils |
| **Devil-bound** | Iron, bone or a box with a devil pinned inside by vacus needles | Once a fight, when you become Bloodied, gain 2 Flame: the devil wants you alive | Debt, hunger, contracts, power that has a price | Devils, and anyone with the Devil Bound Merit | Angels |
| **Heartsblood** | Forged in secret by its first owner's own will, often from something worthless | When you clash while holding it, add 1 to your total | Will, Declared Strikes, clashes, cutting what can't be cut | Its maker, and their lineage (students written "X ten Y") | — |
| **War-relic** | Made for a demiurge or one of their generals, often in the Universal War | Your Strikes with it deal +1 damage to foes of a higher Tier | Scale, conquest, sweeping many foes, a demiurge's sin or Word | Key-holders | — |
| **Art-worked** | Paper, ink, glass or brass altered by the Art to ignore natural law | Your spells reach one band further while you hold it | Words, turning attacks aside, sight, folding space | The Art Path | Angels (who can't use the Art) |
| **Deed-steel** | Ordinary steel made great by the deeds done with it | Until it has a Tier III power awake, the Art can't sense it and its old enemies don't recognise it | Skill, discipline, the style of the hand that carries it | Everyone | — |

- **Mixed materials**: a relic can be made of two. It takes the trait of the main one; the second adds its themes and its dissonance.
- **Wonders** have a material too, for flavour, but no trait.

## Resonance

Each relic was made for someone, and it knows its own. A bearer is **resonant** if they match the relic's material, or what its heading says it resonates with: a martial style, a Discipline or an Origin.

- **Resonant** bearers get the extra written after "Resonant:" in some powers.
- A **dissonant** bearer (one the material or the heading names as dissonant) can't awaken powers above Tier II, and may suffer the drawback the relic names. If a bearer is both, resonance wins.

## Changing hands

A relic's powers belong to the bond, not the object. When a relic passes to someone new, they attune and start again from the waking gift, and the GM may rewrite its list to fit the new bearer.

- **Lost or stolen**: getting it back should be a story. Your awakened powers return when you hold it again.
- **Gone for good** (destroyed, given away, buried with you): regain half the XP you spent on its powers, rounded down, to spend as usual.
- **Relics are wanted.** Powerful groups want them back, and a relic's past wielders may have enemies who recognise it.

## Relics and Keys

A Key is not a relic. A Key gives **Authority** and **Key techniques** by Key rank, arrives only through the story and is never bought with XP (see [Keys](keys.md)). A relic's powers come from its maker, its material and the deeds done with it, and you buy them with XP.

- A relic can't copy Authority: no Folding, no Universal Fire, no flight, no King's Doors, no rules of the scene.
- A weapon a Key manifests from Universal Fire is not a relic and has no powers of its own.
- A Key-holder can carry relics like anyone else.

## Writing your own relic

The GM and player write a relic together, from its history. Ask four questions:

| Question | What it shapes | For example |
| --- | --- | --- |
| **Who made it, and why?** | Its first powers and what it resonates with | A swordsmith who forged in secret; an angel who exhaled it |
| **What is it made of?** | Its trait and themes (see [Materials](#materials)) | Angel-stuff, devil-bound iron, heartsblood |
| **Who carried it before?** | Middle powers: the deeds it remembers | A duellist who never lost; a jailer of devils |
| **What is it for, at the end?** | The Tier IV, Tier V and legend powers | Cutting a god; outlasting death |

Keep these limits:

- At least one Tier I power with no Needs, so the waking gift has a choice.
- A power of Tier N is about as strong as a tree node of Tier N. Compare it with the [martial style trees](styles.md) before you write it.
- Armor from every source adds up, so be sparing with powers that add it. Powers that add flat stats are passives, written as a plain bonus ("+1 Defense.").
- A relic covers one or two ideas. A sword that does everything is a dull sword.

## Sample relics

The [relic catalogue](relic-catalogue.md) has seventy sample relics, twenty-six of them great relics. Some are grouped by Path and faction, and the rest by what they are: hammers and axes, bows, fists and claws, knives and staves, armour, relics with someone inside, and charms. The groups help a GM find ideas. They aren't restrictions: anyone can attune to any relic, and fit is handled by resonance.
