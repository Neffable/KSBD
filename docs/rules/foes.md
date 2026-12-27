---
title: Foes and encounters
---

# Foes and encounters

Foes use the same engine as player characters: Press and Strike, Flame, Guard, damage bonus and the [status list](combat.md#statuses). They are simpler to run. A foe has no tree, no Discipline ladder and no loadout, only a handful of named moves. This page covers how to build foes, how to build a fight, and a set of sample foes from the lore. Ready-to-run foes for every Tier are in the [enemy compendium](compendium/index.md).

## Foe types

| Type | Bodies | Turns | What makes it different |
| --- | --- | --- | --- |
| **Mob** | 4–10 bodies, one stat block | 1 a round | Damage removes bodies, not HP. Fights as one creature that grows weaker as it shrinks |
| **Standard** | 1 | 1 a round | A full foe, roughly a player character's match at its Tier |
| **Elite** | 1 | 2 a round | Half again the HP, one interrupt a round, a stronger move list |
| **Legend** | 1 | 1 per player character | Phases, one interrupt per player character, clears a status each round |

**Mobs**

- A mob has a **threshold** instead of HP: Tier + 2. A Strike that hits removes one body for every full threshold of damage it deals (at least one). The first Press on it each round also removes one body.
- The mob makes one attack a turn: a Press, a Strike or a gambit. While it has six or more bodies it gets **+1 boon**, and its Strikes deal **+1 damage** for every three bodies left.
- Areas (Burst, Sweep, Wave, Field) hit a mob at full damage and remove an extra body.
- When a mob first drops to half its bodies, it **routs** (flees or surrenders) unless it has a leader in the scene or is mindless.
- A mob is never Exposed by a Feint, but it can be made Immobile, Prone or Dazed as a whole.

**Elites** act twice a round, at two different points in the foes' turn order, with half again a standard foe's HP. Each turn is a free move plus two actions, as normal. They hold one interrupt a round.

**Legends** (the Seven, demiurges, demigods and the worst things in the Wheel)

- One turn for each player character, spread through the round. They hold one interrupt per player character.
- **Phases**: a Legend changes when it becomes bloodied and again at a quarter HP. Each phase swaps in new moves, clears every status on it, and often changes the battlefield.
- Once a round, at the start of one of its turns, it may clear one status or mark on itself, but not one put on it since its last turn: every status gets at least one of the Legend's turns. (Design decision, December 2026: without this, a Legend with a turn per character shrugged off most statuses before they did anything, so status builds had nothing to do against the biggest foes. In the mock fights it changes win rates by a point or two.)
- Head on, a Legend of a higher Tier than the party is close to unbeatable. The way through is making it **Exposed** (see [Power scale](power-scale.md#how-tiers-interact-in-a-fight)): a true name, a broken contract, a stolen Key, a plan set up out of combat.

## Building a foe

Start from the foe's Tier and type, then pick a role.

| Stat | Standard foe | Elite | Legend | Mob |
| --- | --- | --- | --- | --- |
| **Defense** | 8 (role ±2) | 8 (role ±2) | 9 | 7 |
| **Guard** | 2 + Tier | 3 + Tier | 4 + Tier | 1 + Tier |
| **To hit** | Tier | Tier | Tier | Tier |
| **Damage bonus** | Tier + 1 | Tier + 1 | Tier + 2 | Tier |
| **Armor** | 0–1 | 1 | 2 | 0 |
| **HP** | 9 + 4.5 × Tier | half more than a standard foe | ¾ of a standard foe × player characters | Threshold Tier + 2, 4–10 bodies |
| **Damage dice** | 2d6 for every 3 Flame | 2d6 for every 3 Flame | 2d6 for every 3 Flame | 2d6 for every 3 Flame |
| **Starting Flame** | Tier | Tier + 1 | Tier + 2 | 1 |
| **Moves** | 2 | 3–4 | 2–3 per phase, plus a Signature | 1 |

HP is already worked out here, before the role:

| HP | Tier I | Tier II | Tier III | Tier IV | Tier V |
| --- | --- | --- | --- | --- | --- |
| **Standard foe** | 14 | 18 | 23 | 27 | 32 |
| **Elite** | 21 | 27 | 35 | 41 | 48 |
| **Legend**, for each player character | 11 | 14 | 17 | 21 | 24 |

A foe has the same HP however many characters it fights, even one alone. Only a Legend's HP goes up and down with the party.

Foes gain Flame exactly as player characters do: +1, +2 or +3 at the start of each turn by Tier, and +2 for a Press.

**Halo.** Elites and Legends build [Halo](combat.md#halo) exactly as player characters do, from 0 at the start of a fight: +1 each time they spend Flame on a Strike, gambit or move, and from overflow Flame. Standard foes and mobs don't: their atum never shows. A foe has no Discipline, so its Halo does two things:

- At **6+** (body-flame) it can't use stealth, and lower-Tier characters are **shaken** by it, exactly as foes are by a hero: the first attack each of them makes against it each round takes a curse.
- An elite or Legend may have a **Signature**, once a fight. It is ready at **Halo 6+ or when the foe becomes bloodied**, whichever comes first, and the GM picks the moment after that. Once it's finished, Halo drops to 0 (to 5 from Halo 10), as for a hero. A foe without Halo (a standard foe given a Signature) uses it when bloodied.

??? note "Design note"

    In the mock fights, foe Halo moves win rates by 0 to 5 points (Deadly fights about 2 points harder for the template parties, no change for custom parties). Its main effect is that a foe's Signature can come before it is bloodied. Shaking only works on lower-Tier characters, so it matters in fights against a bigger foe.

**Fight with what's printed.** The numbers in the table, and in every stat block here and in the [compendium](compendium/index.md), are the ones a foe fights with. Nothing is added at the table, and a foe is the same whoever it meets. Only a Legend's HP goes by the number of player characters.

- **To hit** goes on its attack rolls: Strikes and gambits.
- **Damage** goes on its Strikes. When a foe hurts someone in another way, its move says how much.
- **Flame** is what it starts the fight with.
- **Bodies** are how many a mob starts the fight with.

Well-built parties win about 98% of the [sample](compendium/encounters.md) Standard fights, 78% of the Hard ones and 65% of the Deadly ones, in about 4, 5 and 5 rounds.

??? note "Design note"

    Foes were first tuned against characters with no techniques. Characters with their Discipline, trees and Scars beat those foes almost every time, Deadly fights included (see [Simulated playtest](simulated-playtest.md)). So every foe got half more HP, its Tier to hit, three times its Tier in extra Strike damage, and mobs got a quarter more bodies. Those extras used to be added at the table. Since December 2026 they're in the table above and in every stat block. The extra damage has since become [more dice](#foe-dice).

**Foes roll more dice.**
{ #foe-dice }

When a foe's Strike hits, it rolls **2d6 for every 3 Flame it wagered**, where a hero rolls 1d6. Each Flame left over still adds 1. A foe with little Flame hits softly and a foe with a lot of it hits very hard, so watch its Flame: strip it, clash with it, or get out of the way.

| Flame wagered | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **A foe rolls** | 1 | 2 | 2d6 | 2d6 + 1 | 2d6 + 2 | 4d6 | 4d6 + 1 | 4d6 + 2 | 6d6 | 6d6 + 1 |

- It rolls the same way for its areas and for a counter-Strike when it wins a clash.
- A blow sent back at a foe keeps the foe's dice, because it's the foe's Flame.
- The Boss's crew and Lieutenant aren't foes. They roll like heroes, and start with 1 less Flame than the table says.

??? note "Design note"

    Until December 2026 a foe rolled the same dice as a hero and added three times its Tier to every Strike that hit. The bonus was most of the damage, so the roll and the wager hardly mattered. Ethan picked this instead. It's about as hard as before, and single hits are a little smaller (see [Foes roll more dice](playtest.md#foes-roll-more-dice)).

**Roles.** Pick one. It adjusts the numbers above and suggests moves.

| Role | Adjust | Typical moves |
| --- | --- | --- |
| **Brute** | Defense −2, HP +50% (+25% for a Legend), Damage +1 | Big Strikes, pushes, Areas at Close |
| **Skirmisher** | Defense +2, HP −25% | Moves before and after attacking, Withdraw for free |
| **Artillery** | Defense −1, attacks reach Long | Areas at range, Blinded, Prone |
| **Controller** | — | Gambits: Immobile, Sealed, Dazed, Hatred |
| **Leader** | — | Gives allies Flame or actions; mobs it leads never rout |
| **Defender** | Armor +1, Guard +1 | Takes hits for allies, punishes attackers |

**Attacks.** Say what the foe fights with and give it the [attack tags](equipment.md#attack-tags) that fit: Bladed, Unarmed, Bow, Thrown, Smashing or Gun. Abilities that care how you're attacked read this line: Bladed attacks deal 1 less damage to someone with *Skin Turns Blades*, whether they come from a sword or a claw.

**Flying.** If the foe has wings or hovers, say "it flies" in one of its abilities, and it can use [height](combat.md#height). Remember that a party with nothing that reaches it can't touch it until it swoops, so give a flyer that shoots a reason to come down.

- The numbers in the block already include the weapon, so a foe's weapon adds no damage, Defense or gambits of its own.
- Fire, spells, whips and staves have **no tag**. A move that isn't made with the weapon (*Black Flame*, an explosion) has none either.
- Thrown only counts when the weapon is thrown. A foe with two ways to attack lists both.
- Change the line if you give the foe another weapon.
- A foe can be [Disarmed](combat.md#disarmed) if this line names a weapon it holds. Its Strikes then deal 2 less damage, it only reaches Close, and it can't use attacks that need the weapon, until it spends an action to get it back. Attacks tagged Unarmed can't be taken away, and neither can fire or magic. A mob is Disarmed as a whole.

**Moves.** A move is an action, a gambit, an interrupt or a passive, written like a tree node. Borrow freely from the [martial style trees](styles.md), [Words of the Art](art.md) and [Disciplines](disciplines.md): a Belligerent Knight foe can simply use *Bloody Charge* and *Roar*.

**Tier shifting.** A foe two or more Tiers below the party runs as a mob member automatically. A foe two or more Tiers above runs as a Legend. One stat block then serves the whole campaign.

## Faction templates

A template turns any foe into a member of a faction. Add it on top of a stat block.

| Template | Adds |
| --- | --- |
| **Belligerent Knight** | +1 damage. *Remove Its Skull*: when it drops a foe, gain 3 Flame. Never routs |
| **Root Knight** (angel) | Divine Strikes against devils. *Old Law*: gains Hatred of anyone who breaks the law in front of it. Reincarnates if slain |
| **Thorn Knight** (angel) | +1 Armor. *Sterilize*: its Strikes leave the target Poisoned. Prefers Areas |
| **Petal Knight** (angel) | Skirmisher. Will take a bribe in place of a fight (out of combat, Debt) |
| **Concordant Knight** (angel police) | Defender. *Arrest*: gambit, 3 Flame, Immobile and Sealed |
| **Guild enforcer** | Comes with a Lackeys mob. *Paid Up*: the GM gains 1 Doom when it enters the fight |
| **Devil gang** | +3 HP per Tier. *Black Flame*: once a fight, a Burst of black fire at Close |
| **Priest of the Count** | Controller. *Number Called*: a foe it names loses 2 Flame. Promotes the next priest when slain (another enters next round) |
| **Pursuer** (bounty hunter) | Elite. Knows one target's weakness: that target is Exposed to its first Strike |
| **Paper construct** (Red Art) | Mob. Immune to Poisoned and Blinded; burns: Areas remove two extra bodies |
| **Void thing** | +1 Tier for Scale. Empty Palms Strikes deal +2 damage to it |

## Doom

The GM has a **Doom** pool, which some player options feed (a vatra using both colours, a Refined calling on a pact, [Ki Rata](styles.md#ki-rata) used in front of witnesses). The GM also gains 1 Doom at the start of a fight for every Legend in it.

Spend 1 Doom to give a foe 2 Flame, give a foe an extra interrupt this round, or bring a mob's routed bodies back as reinforcements. Doom empties at the end of the session.

## Building a fight

**Budget.** Count the party's player characters. Each foe costs points, at the party's Tier:

| Foe | Cost |
| --- | --- |
| Mob of 4–6 bodies | 1 |
| Mob of 7–10 bodies | 2 |
| Standard | 1 |
| Elite | 2 |
| Legend | as many as there are player characters, plus 2 |
| Each Tier above the party | double the cost |
| Each Tier below the party | half the cost (a foe two below becomes a mob member) |

Then spend this many points, by the number of player characters:

| Fight | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| **Easy** (a warm-up, a skirmish on the way) | 1 | 1½ | 3 | **4** | 5 |
| **Standard** (a Legend alone fits here) | 1½ | 2 | 4 | **6** | 8 |
| **Hard** | 2 | 3 | 5 | **7** | 9 |
| **Deadly** (a Legend with help, a final battle) | 2½ | 4 | 6 | **8** | 10 |

A Legend alone costs more than a Standard budget for one to three characters. Save it for a Hard or Deadly fight there, and for a lone character, leave it out.

**What each fight aims for.** These are the targets every balance change is measured against:

| Fight | Won | HP left |
| --- | --- | --- |
| **Easy** | 100% | 75–100% |
| **Standard** | 95% | 50–75% |
| **Hard** | 80% | 25–50% |
| **Deadly** | 70% | 0–25% |

*Won* is for a well-built party of four, played well. *HP left* is the whole party's average in the fights it wins. New players will find each fight harder than this.

**These are for a rested party.** When several fights share one [long rest](beyond-combat.md#recovery), pick each one a step lower than you would alone: Easy where you want Standard, Standard for Hard, and Hard for the Deadly finale. Or let the party take a long rest before the Hard and Deadly ones. A Deadly fight at the end of a hard day is close to a sure loss.

??? note "Design note"

    Ethan set these numbers, to replace the older ones (Standard about 100%, Hard 60 to 90%, Deadly 35 to 65%). The budgets were raised to meet them. For four characters the old ones were 3, 4, 6 and 7 points. In the mock fights the sample Standard fights are now won 99% of the time with 55% HP left, the Hard ones 83% with 38%, and the Deadly ones 71% with 35%. A Deadly fight a party wins 70% of the time leaves it about a third of its HP, a little over the target. `python3 tools/combat-sim/table.py targets` shows where every sample fight stands, and [Bigger budgets](playtest.md#bigger-budgets) has the details.

A fight should last **3 to 5 rounds**. If it runs longer, the foes rout, change phase, or the scene changes.

What counts most is how many turns the foes get. The [mock fights](playtest.md) showed that much more than one standard foe per player character drags a fight past five rounds and hits much harder than its budget suggests. Spend the rest of a big budget on mobs. Elites take two turns each, so three of them at once play harder than their points.

**Make the field matter.** Every fight should have at least two features (see [Range bands](combat.md)) and, ideally, a goal other than killing everyone: hold a door, grab a relic, get a hostage out, survive until the Key turns. A goal gives Edge characters and the Art something to do besides Strike, and makes Exposed a plan rather than a die roll.

**Ending a fight early.** Foes are people, devils and angels with their own wants. Most surrender or flee when bloodied and outmatched. A surrendered foe can become Debt, a contact, a Merit or a later enemy.

## Sample foes

The full [enemy compendium](compendium/index.md) has over a hundred more stat blocks, grouped by place and faction, with [sample encounters](compendium/encounters.md) for every Tier. The samples below are the ones the rest of the rules refer to.

Each block lists Tier, type and role, then Defense, Guard, bonus to hit, damage bonus, Armor, HP (or threshold and bodies) and starting Flame, and what it attacks with.

**Gutlicker swarm** *(Tier I mob, skirmisher)*. Def 7, Guard 2, To hit +1, Damage +1, Armor 0, threshold 3, 8 bodies, Flame 1.

**Attacks.** A long proboscis (Unarmed).

- *Proboscis*: its Strikes leave the target Poisoned.
- Pale carrion feeders of Throne's alleys. They flee from fire and light: a Halo of 3+ makes them take a curse on attacks.

**Rog** *(Tier I standard, brute)*. Def 6, Guard 3, To hit +1, Damage +3, Armor 1, HP 21, Flame 1.

**Attacks.** Jaws (Unarmed).

- *Crocodile Jaws*: a Strike at Close; on a hit the target is Immobile while the rog holds on.
- *Death Roll* · Gambit (3 Flame): the held target is Prone and takes 3 damage.

**Guild thugs** *(Tier I mob)*. Def 7, Guard 2, To hit +1, Damage +1, Armor 0, threshold 3, 6 bodies, Flame 1.

**Attacks.** Knives (Bladed).

- *Pile On*: +1 boon against a target another foe attacked this round.
- Routs at half unless their enforcer is standing.

**Devil gang bruiser** *(Tier I standard, brute; Devil gang template)*. Def 6, Guard 3, To hit +1, Damage +3, Armor 0, HP 24, Flame 1.

**Attacks.** Knuckle irons (Unarmed, Smashing).

- *Knuckle Iron*: a Strike with +1 damage that pushes one band.
- *Black Flame*: once a fight, a Burst of black fire at Close: Strike damage to everyone there, friend or foe.

**Belligerent Knight** *(Tier II standard, brute; Belligerent Knight template)*. Def 6, Guard 4, To hit +2, Damage +5, Armor 1, HP 27, Flame 2.

**Attacks.** A greatsword (Bladed).

- *Bloody Charge* · Press + Strike + Move: Rush, then Strike with +1 damage.
- *Roar*: every foe within Short gains Hatred of it.
- *Remove Its Skull*: when it drops a foe, gain 3 Flame. Never routs.

**Root Knight** *(Tier II elite, defender; Root Knight template)*. Def 8, Guard 6, To hit +2, Damage +3, Armor 2, HP 27, Flame 3.

**Attacks.** Krayu Mat fists (Unarmed).

- *Krayu Mat Form*: its Strikes ignore Armor against devils.
- *Twin Soul Form*: a Strike that rolls twice and keeps the better.
- *Shield the Innocent* · Interrupt: take a Strike meant for a bystander or ally at Close.
- Reincarnates if slain, and remembers who killed it.

**Priests of the Count** *(Tier II mob, controller; Priest of the Count template)*. Def 7, Guard 3, To hit +2, Damage +2, Armor 0, threshold 4, 8 bodies, Flame 1.

**Attacks.** Chain-blade spears (Bladed).

- *Number Called*: a foe it names loses 2 Flame.
- *Recount*: when a body falls, the next priest takes its number; once a fight, return one body.

**Puppet wasp hive** *(Tier II standard, controller)*. Def 8, Guard 4, To hit +2, Damage +3, Armor 0, HP 18, Flame 2.

**Attacks.** Spines (Unarmed).

- *Spine in the Neck* · Gambit (3 Flame): the target gains Hatred of its own ally until the end of its next turn (a clash of wills ends it early).
- *Ridden*: one puppeted body (a Tier I mob of 4) fights for it.

**Pursuer** *(Tier III elite, skirmisher; Pursuer template)*. Def 10, Guard 6, To hit +3, Damage +4, Armor 1, HP 26, Flame 4.

**Attacks.** A sword (Bladed).

- *Bounty Known*: its first Strike against its named target treats the target as Exposed.
- *Mirror Ward*: once a round, an attack that misses it is turned back on the attacker at half damage.
- *Three Ways Out* · Interrupt: when bloodied, move two bands and become Concealed.

**Flayer** *(Tier III standard, skirmisher)*. Def 10, Guard 5, To hit +3, Damage +4, Armor 0, HP 17, Flame 3.

**Attacks.** Flaying knives (Bladed).

- *Wears a Face*: starts Concealed among a crowd, disguised as someone the party knows.
- *Flay*: a Strike that also leaves the target Vulnerable for the fight.
- *Skin-Sensitive*: Areas and fire deal +2 damage to it.

**Thorn Knight captain** *(Tier IV elite, artillery; Thorn Knight template)*. Def 7, Guard 7, To hit +4, Damage +5, Armor 2, HP 41, Flame 5.

**Attacks.** Sterilizing light (no tag); at Close, a lance (Bladed).

- *Sterilizing Light*: a Strike in a Wave out to Long; everyone hit is Poisoned.
- *Thorn Hedge*: once a round, turn a band within Medium into a hazard.
- *Path of Thorns*: when bloodied, gains 4 Flame and every foe within Short is Blinded.

**Unbound devil** *(Tier IV Legend, brute; Void thing template)*. Def 7, Guard 8, To hit +4, Damage +7, Armor 2, HP (26 × player characters), Flame 6.

**Attacks.** Many mouths (Unarmed).

- **Phase 1, Hungering**: *Many Mouths* (a Strike in a Sweep around it), *Swallow* (gambit, 4 Flame, a target at Close is Immobile and takes 7 damage each round until freed).
- **Phase 2, Bloodied: Unchained**: its Guard drops by 2, but it gets +2 damage, and every Strike pushes two bands.
- **Phase 3, Quarter HP: Falling Apart**: at the end of each of its turns, every creature within Short takes damage equal to its Tier. Breaking its binding name (a goal set up out of combat) makes it Exposed.
- *Signature, The Mouth Opens*: once a fight, a Field area at Medium: Strike damage at its full Flame to everyone in it.

**A demiurge's herald** *(Tier V Legend)*. Def 9, Guard 9, To hit +5, Damage +7, Armor 2, HP (24 × player characters), Flame 7.

**Attacks.** The Art (no tag); from Phase 2, a blade in its master's style (Bladed).

- **Phase 1, Ambassador**: *Word of the Master* (an Art power: every foe within Long loses 2 Flame), *Key Shard* (Authority as a rank V Key holder; see [Keys](keys.md)).
- **Phase 2, Bloodied: Wrath**: draws a weapon of its master's style and uses that style's capstone once.
- **Phase 3, Quarter HP: Last Message**: it tries to escape to its master; if it gets away, the party has a Legend-sized enemy for the rest of the story.
- Built to be beaten by a plan, not by trading blows: forged orders, a broken treaty or a stolen seal make it Exposed.
