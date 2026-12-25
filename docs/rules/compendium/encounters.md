---
title: "Compendium: Sample encounters"
---

# Sample encounters

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

Three fights for each Tier, built from the [compendium](index.md) with the budgets on [Foes and encounters](../foes.md#building-a-fight), for a party of four. Each was run 2,000 times in the bare combat engine, the same one the [mock fights](../playtest.md) use. The script is `tools/combat-sim/compendium.py`; it reads the stat blocks straight from these pages, so rerun it after changing a block.

The engine leaves out foe moves, Signatures, phases, tree nodes, Halo and terrain, so read each result as a check on the numbers, not on the whole fight. These results are for foes with two thirds of their printed HP, against bare characters with no abilities. At the table, foes have their full HP and also get the [full-party changes](../foes.md#building-a-foe), and against real parties those land the same fights near the targets; see [Simulated playtest](../simulated-playtest.md#results-at-scale) for each encounter. Real characters are stronger than the simulated ones; real foes have their moves. The targets, from the mock fights, are about **100%** for Standard, **60 to 90%** for Hard and **35 to 65%** for Deadly, in **3 to 6 rounds**.

## Results

| Encounter | Tier | Budget | Rounds | Won | Party HP left |
| --- | --- | --- | --- | --- | --- |
| [Toll on the Broken Bridge](#toll-on-the-broken-bridge) | I | Standard (4) | 3.6 | 100% | 80% |
| [Night in the Hollows](#night-in-the-hollows) | I | Hard (6) | 6.2 | 85% | 35% |
| [Praman Nand's daughters](#praman-nands-daughters) | I | Hard (6) | 6.8 | 59% | 18% |
| [Devils' night out](#devils-night-out) | II | Standard (4) | 4.3 | 100% | 77% |
| [Oscar's betrayal](#oscars-betrayal) | II | Hard (6) | 6.1 | 87% | 35% |
| [Raid on the Golden Pearl](#raid-on-the-golden-pearl) | II | Deadly (6.5) | 5.2 | 43% | 11% |
| [The Prison of Air](#the-prison-of-air) | III | Standard (4) | 4.0 | 100% | 71% |
| [The Pursuers catch up](#the-pursuers-catch-up) | III | Hard (5.5) | 5.9 | 74% | 21% |
| [Fire over Hell 71](#fire-over-hell-71) | III | Deadly (7) | 4.6 | 66% | 20% |
| [Thorn on the King's Road](#thorn-on-the-kings-road) | IV | Standard (4) | 4.2 | 100% | 74% |
| [The satrap's court](#the-satraps-court) | IV | Hard (5) | 6.3 | 78% | 23% |
| [The vault of Ynamon](#the-vault-of-ynamon) | IV | Deadly (6.5) | 5.6 | 44% | 10% |
| [Audience with the Court](#audience-with-the-court) | V | Standard (3.75) | 4.2 | 100% | 61% |
| [The Republic's last guard](#the-republics-last-guard) | V | Hard (5.5) | 5.9 | 85% | 30% |
| [Tea with Juggernaut Star](#tea-with-juggernaut-star) | V | Deadly (7) | 5.3 | 41% | 10% |

## Tier I

### Toll on the Broken Bridge

A bridge in Ashton that has declared itself a kingdom wants a toll. The party doesn't pay.

- **Foes**: [King of the Broken Bridge](streets.md#king-of-the-broken-bridge), [Axe Gang](streets.md#axe-gang) (6 bodies), [Canallan](streets.md#canallan).
- **Budget**: Standard: 1 + 2 + 1 = 4.
- **Field**: The bridge deck (Close), the railings (Light cover), the canal beyond them and through the broken span (a Hindering hazard: a push off the bridge drops a foe into the water with the canallan), a toll booth (Heavy cover).
- **Goal**: Get across. If the king surrenders, so does the gang.
- **Simulated**: 3.6 rounds, won 100%, 80% HP left.

### Night in the Hollows

Looking for someone in the Hollows, the party walks into a butchery and a drug deal at the same time.

- **Foes**: [Butchers' Guild legion](streets.md#butchers-guild-legion), [Bound shades](streets.md#bound-shades) (6 bodies), [Gutternight pushers](streets.md#gutternight-pushers) (5 bodies), [Gossip dog](streets.md#gossip-dog).
- **Budget**: Hard: 2 (a Tier II standard) + 2 + 1 + 1 = 6.
- **Field**: Hooks and carcasses (Concealment), a blood channel (Difficult), the only lamp (whoever holds it ignores Concealment).
- **Goal**: Find the missing person in the meat store before the legion locks it.
- **Simulated**: 6.2 rounds, won 85%, 35% HP left.

### Praman Nand's daughters

In the House of Cockroaches on Hell 71, the Gilded Cage sends its boss's "daughters" to collect what it is owed.

- **Foes**: 2 × [Sweetie Pie and Honey Bunch](legends.md#sweetie-pie-and-honey-bunch), [Devil gang bruiser](../foes.md#sample-foes), [Rog](../foes.md#sample-foes).
- **Budget**: Hard: 2 + 2 (two Tier II standards) + 1 + 1 = 6.
- **Field**: Stalls and crates (Light cover), a ledge over the god's stone face (a Falling hazard, 4 damage, to anyone pushed off it), a crowd that panics in round 2 (Difficult).
- **Goal**: Get out of the House. This is the Tier I fight that plays Deadly (see below).
- **Simulated**: 6.8 rounds, won 59%, 18% HP left.

## Tier II

### Devils' night out

A red devil company celebrates a payday on Old King's Road, and someone insults one of them. Guild war is forbidden here; brawling is not.

- **Foes**: [Red devil war-band](devils.md#red-devil-war-band) (6 bodies), [Red war devil](devils.md#red-war-devil), [Blue imp](devils.md#blue-imp), [Market cutpurses](streets.md#market-cutpurses) (5 bodies).
- **Budget**: Standard: 2 + 1 + ½ + ½ = 4.
- **Field**: Market stalls (Light cover), a spilled cart of tobacco (Difficult), the angels' bells (the Traveling Hours start in round 4 and the road clears).
- **Goal**: Stop the brawl before the Traveling Hours, or buy the war devils a drink (out of combat, 1 Debt).
- **Simulated**: 4.3 rounds, won 100%, 77% HP left.

### Oscar's betrayal

The gang that supplied the party's job turns on them on the way back, with two hired killers.

- **Foes**: [Oscar (Dhuutholmel)](legends.md#oscar-dhuutholmel), [Badstar (Red devil war-band)](devils.md#red-devil-war-band) (6 bodies), [Hunter School killer](orders.md#hunter-school-killer), [Ssyleth assassin](streets.md#ssyleth-assassin).
- **Budget**: Hard: 2 + 2 + 1 + 1 = 6.
- **Field**: An airship deck or a Lower Shades rooftop (over the edge is a Falling hazard), smoke (Concealment), a cargo hold (Heavy cover).
- **Goal**: Keep the loot. Oscar's Signature only fires if he was on the party's side.
- **Simulated**: 6.1 rounds, won 87%, 35% HP left.

### Raid on the Golden Pearl

The party breaks into the Golden Pearl to arrest, rob or rescue. Omun Vash smells them coming.

- **Foes**: [Omun Vash](legends.md#omun-vash), [KILL BOSS](legends.md#kill-boss), [Blue imp](devils.md#blue-imp).
- **Budget**: Deadly: 2 + 4 (a Tier III elite) + ½ = 6.5.
- **Field**: Silk curtains (Concealment, which Vash ignores), an olfactory hookah lounge (Difficult), the vault door (Heavy cover).
- **Goal**: Get to Vash. KILL BOSS quits when bloodied (the simulation counts him at half HP); the fight turns when he does.
- **Simulated**: 5.2 rounds, won 43%, 11% HP left.

## Tier III

### The Prison of Air

Inside Yre, the party crosses the invisible maze while priests strike through hidden doors.

- **Foes**: [Prison of Air ambushers](realms.md#prison-of-air-ambushers) (6 bodies), 2 × [Chain-blade priest](orders.md#chain-blade-priest).
- **Budget**: Standard: 2 + 1 + 1 = 4.
- **Field**: The whole Prison is Difficult without the Labyrinth's silver coin; an open shaft (a Falling hazard, a long fall).
- **Goal**: Cross the Prison. Whoever holds the coin removes the Difficult feature for the party.
- **Simulated**: 4.0 rounds, won 100%, 71% HP left.

### The Pursuers catch up

Five Pursuers find the party at a crossroads shrine. They are as likely to fight each other once one of them gets close to the bounty.

- **Foes**: [Layla Brimstone](legends.md#layla-brimstone), [Eris-Lo Kai](legends.md#eris-lo-kai), 2 × [Blue Bellied Meng and Red Tusked Saar](legends.md#blue-bellied-meng-and-red-tusked-saar), [Krismayana](legends.md#krismayana).
- **Budget**: Hard: 2 + 2 + ½ + ½ + ½ = 5.5.
- **Field**: A shrine (Heavy cover), rooftops (High ground, which Layla wants), a burning stall once Krismayana starts (a Lingering hazard).
- **Goal**: Survive and get away, or break the band: Pursuers who lose two of their number usually decide the bounty isn't worth it.
- **Simulated**: 5.9 rounds, won 74%, 21% HP left.

### Fire over Hell 71

Praman Nand's pleasure house, with the bidding about to open on someone the party cares about.

- **Foes**: [Praman Nand](legends.md#praman-nand), 2 × [Sweetie Pie and Honey Bunch](legends.md#sweetie-pie-and-honey-bunch).
- **Budget**: Deadly: 6 (a Legend) + ½ + ½ = 7.
- **Field**: A balcony (High ground for Nand), a crowd of bidders (Difficult, and his fire hits them too), the stage (Close to the prize).
- **Goal**: Get the prize off the stage. The GM gains 1 Doom at the start for the Legend.
- **Simulated**: 4.6 rounds, won 66%, 20% HP left.

## Tier IV

### Thorn on the King's Road

The Thorn ride down the party on the King's Road, and the noise draws unbound devils from the edge.

- **Foes**: [Thorn lance](angels.md#thorn-lance) (5 bodies), 2 × [Thorn outrider](angels.md#thorn-outrider), [Void-drift devils](realms.md#void-drift-devils) (6 bodies).
- **Budget**: Standard: 1 + ½ + ½ + 2 = 4.
- **Field**: The Road itself (leaving it puts you among the devils), a broken span (a Falling hazard), a Peregrine shrine (Heavy cover).
- **Goal**: Stay on the Road and keep moving. The devils attack whoever is off it, Thorn included.
- **Simulated**: 4.2 rounds, won 100%, 74% HP left.

### The satrap's court

A satrap of the Celestial Empire holds court and takes offence at the party's petition.

- **Foes**: [Imperial satrap](realms.md#imperial-satrap), 2 × [Ring of Power champion](realms.md#ring-of-power-champion), [Imperial legion](realms.md#imperial-legion) (8 bodies).
- **Budget**: Hard: 2 + 1 + 1 + 1 = 5.
- **Field**: Throne dais (High ground), pillars (Heavy cover), a crowd of petitioners who must not be hurt (lying in court is a capital crime; so is killing a petitioner).
- **Goal**: Get the petition heard, or get out alive. Beating a champion in single combat makes the satrap listen.
- **Simulated**: 6.3 rounds, won 78%, 23% HP left.

### The vault of Ynamon

Deep in Yre, the High Priestess stands between the party and Mammon's procession across the gold fields.

- **Foes**: [000001](legends.md#000001), [Chain-blade priest](orders.md#chain-blade-priest).
- **Budget**: Deadly: 6 (a Legend) + ½ = 6.5.
- **Field**: Heaps of gold (Difficult), running water (Light cover), the procession (bystanders: priests' families who live in the vault).
- **Goal**: Get what you came for and leave. Threatening Mammon triggers her Phase 2 early.
- **Simulated**: 5.6 rounds, won 44%, 10% HP left.

## Tier V

### Audience with the Court

At the bottom of the White-Eyed Woman, a judge of the Heretic's Court decides the party has outstayed its welcome.

- **Foes**: [Judge of the Heretic's Court](devils.md#judge-of-the-heretics-court), 2 × [Armour-bound devil](devils.md#armour-bound-devil), [Gilded devil broker](devils.md#gilded-devil-broker), [Red devil war-band](devils.md#red-devil-war-band) (6 bodies).
- **Budget**: Standard: 2 + ½ + ½ + ½ + ¼ = 3.75.
- **Field**: Flesh pits (a Lingering hazard: they eat whoever stays in them), crimson thrones (High ground), the Final Gate (anyone pushed through it is out of the fight, and in a much worse place).
- **Goal**: Leave with the bargain, or without it. A Tier V Standard fight, mostly lower-Tier foes.
- **Simulated**: 4.2 rounds, won 100%, 61% HP left.

### The Republic's last guard

Loyalists of the old empire hold the Celestial Republic's embassy in Throne, and an emissary still carries a borrowed Key [B6].

- **Foes**: [Star Emperor's emissary](realms.md#star-emperors-emissary), [Imperial satrap](realms.md#imperial-satrap), [Imperial legion](realms.md#imperial-legion) (8 bodies), [Celestial Guard](realms.md#celestial-guard) (6 bodies).
- **Budget**: Hard: 2 + 1 + ½ + 2 = 5.5.
- **Field**: Embassy gates (Heavy cover), a courtyard (open ground), a sealed door to the Key (the goal).
- **Goal**: Take the borrowed Key, or get Solomon to recall it. Either ends the emissary's part in the fight.
- **Simulated**: 5.9 rounds, won 85%, 30% HP left.

### Tea with Juggernaut Star

On a petrified Prime in the Void, the voice of the Thorn serves tea, then its riders arrive.

- **Foes**: [6 Juggernaut Star](legends.md#6-juggernaut-star), [Thorn lance](angels.md#thorn-lance) (5 bodies), 2 × [Thorn outrider](angels.md#thorn-outrider).
- **Budget**: Deadly: 6 (a Legend) + ½ + ¼ + ¼ = 7.
- **Field**: The Prime's stone body (High ground at its head), the Void beyond its edge (a Falling hazard: anyone pushed off is lost for two rounds), the tea table (Light cover).
- **Goal**: Pull it from its wheel before it leaves the fight, or it will be back.
- **Simulated**: 5.3 rounds, won 41%, 10% HP left.

## The Seven

Each of the Seven, alone, against four Tier V characters, run head on and again after the party has [brought it to the scale](index.md#beyond-the-scale).

| Foe | Head on | Brought to the scale |
| --- | --- | --- |
| [Mammon](legends.md#mammon) | 1% | 84% (4.0 rounds) |
| [Gog-Agog](legends.md#gog-agog) | 0% | 57% (4.7 rounds) |
| [Mottom](legends.md#mottom) | 0% | 56% (4.7 rounds) |
| [Solomon David](legends.md#solomon-david) | 0% | 54% (4.3 rounds) |
| [Incubus](legends.md#incubus) | 0% | 32% (5.1 rounds) |
| [Jagganoth](legends.md#jagganoth) | 0% | 22% (4.5 rounds) |

Head on, none of them can be beaten, which is the point: their Guard is out of reach and Scale works against the party. With the weakness used, most become a Deadly fight. Mammon, the weakest of the Seven, is only Hard; Incubus (hard to hit) and Jagganoth (as strong as the other six) stay worse than Deadly. That matches the lore. Add their people from the compendium and they get harder still.

## What the check found

- **Brute Legends were too strong.** A brute's +50% HP stacks on a Legend's HP per player character. The unbound devil, the Gossilob and Yemmod each won only about half their fights as a lone Legend, which should be a Hard fight (about 80 to 93%). A brute Legend now gets **+25% HP**, and the unbound devil on [Foes and encounters](../foes.md#sample-foes) drops from 20 to 17 HP per player character (26 now that blocks print their full HP). All three now win about 80% alone.
- **Foes one Tier up count for more than double.** Two Tier II standard foes cost 4 against a Tier I party, but with two more foes ([Praman Nand's daughters](#praman-nands-daughters)) the fight plays Deadly, not Hard. An elite one Tier up (KILL BOSS against Tier II) is worse still: counted at full HP (as if he never quit), Omun Vash and KILL BOSS alone were beaten only 22% of the time. Use foes above the party's Tier sparingly, and count them generously.
- **Extra foe turns matter more than anything.** Adding one more elite to the satrap's court (a Gun Witch) dropped it from 78% to 17%. The rule on [Foes and encounters](../foes.md#building-a-fight) holds: past one foe per player character, spend the budget on mobs.
- **Fights with five or more foes run long.** Every encounter with four or more separate foes took about 6 rounds, at the top of the target. Mobs help: they shrink as the fight goes on.
- **Roles are close at the Standard level.** Two elites or four standard foes of one role each were won 99 to 100% of the time at Tier III. Brutes cost the most HP (about 55% left) and skirmishers the least (about 73%), but the skirmisher's worth is in moving, which the engine doesn't model.
