---
title: "Compendium: Sample encounters"
---

# Sample encounters

Three fights for each Tier, built from the [compendium](index.md) with the budgets on [Foes and encounters](../foes.md#building-a-fight), for a party of four. Each was run 800 times in the [full-rules simulator](../simulated-playtest.md), half with each of two well-built parties. Foes had their moves and the numbers in their stat blocks.

*Won* and *HP left* are measured the way the [targets](../foes.md#building-a-fight) are: HP left is the whole party's average in the fights it wins. `python3 tools/combat-sim/table.py targets` runs them again, straight from the stat blocks on these pages, so rerun it after changing a block. Terrain isn't simulated.

## Results

| Encounter | Tier | Budget | Rounds | Won | Party HP left |
| --- | --- | --- | --- | --- | --- |
| [Toll on the Broken Bridge](#toll-on-the-broken-bridge) | I | Standard (6) | 4.7 | 100% | 53% |
| [Night in the Hollows](#night-in-the-hollows) | I | Hard (7) | 5.7 | 79% | 34% |
| [Praman Nand's daughters](#praman-nands-daughters) | I | Hard (7) | 5.5 | 83% | 35% |
| [Devils' night out](#devils-night-out) | II | Standard (6) | 4.5 | 99% | 59% |
| [Oscar's betrayal](#oscars-betrayal) | II | Hard (7) | 4.9 | 90% | 43% |
| [Raid on the Golden Pearl](#raid-on-the-golden-pearl) | II | Deadly (7) | 4.7 | 76% | 37% |
| [The Prison of Air](#the-prison-of-air) | III | Standard (6) | 3.7 | 100% | 64% |
| [The Pursuers catch up](#the-pursuers-catch-up) | III | Hard (6½) | 4.9 | 75% | 39% |
| [Fire over Hell 71](#fire-over-hell-71) | III | Deadly (7¾) | 4.5 | 59% | 36% |
| [Thorn on the King's Road](#thorn-on-the-kings-road) | IV | Standard (6) | 3.0 | 100% | 65% |
| [The satrap's court](#the-satraps-court) | IV | Hard (5) | 5.0 | 86% | 39% |
| [The vault of Ynamon](#the-vault-of-ynamon) | IV | Deadly (7½) | 5.1 | 69% | 34% |
| [Audience with the Court](#audience-with-the-court) | V | Standard (5) | 3.5 | 97% | 54% |
| [The Republic's last guard](#the-republics-last-guard) | V | Hard (7) | 5.0 | 81% | 36% |
| [Tea with Juggernaut Star](#tea-with-juggernaut-star) | V | Deadly (7½) | 4.1 | 86% | 42% |

## Tier I

### Toll on the Broken Bridge

A bridge in Ashton that has declared itself a kingdom wants a toll. The party doesn't pay.

- **Foes**: [King of the Broken Bridge](streets.md#king-of-the-broken-bridge), [Axe Gang](streets.md#axe-gang) (8 bodies), 3 × [Canallan](streets.md#canallan).
- **Budget**: Standard: 1 + 2 + 3 × 1 = 6.
- **Field**: The bridge deck (Close), the railings (Light cover), the canal beyond them and through the broken span (a Hindering hazard: a push off the bridge drops a foe into the water with the canallan), a toll booth (Heavy cover).
- **Goal**: Get across. If the king surrenders, so does the gang.
- **Simulated**: 4.7 rounds, won 100%, 53% HP left.

### Night in the Hollows

Looking for someone in the Hollows, the party walks into a butchery and a drug deal at the same time.

- **Foes**: 2 × [Butchers' Guild legion](streets.md#butchers-guild-legion), [Gutternight pushers](streets.md#gutternight-pushers) (6 bodies), 2 × [Gossip dog](streets.md#gossip-dog).
- **Budget**: Hard: 2 + 2 + 1 + 1 + 1 = 7.
- **Field**: Hooks and carcasses (Concealment), a blood channel (Difficult), the only lamp (whoever holds it ignores Concealment).
- **Goal**: Find the missing person in the meat store before the legion locks it.
- **Simulated**: 5.7 rounds, won 79%, 34% HP left.

### Praman Nand's daughters

In the House of Cockroaches on Hell 71, the Gilded Cage sends its boss's "daughters" to collect what it is owed.

- **Foes**: 2 × [Sweetie Pie and Honey Bunch](legends.md#sweetie-pie-and-honey-bunch), [Devil gang bruiser](../foes.md#sample-foes), [Rog](../foes.md#sample-foes), [Guild thugs](../foes.md#sample-foes) (6 bodies).
- **Budget**: Hard: 2 + 2 + 1 + 1 + 1 = 7.
- **Field**: Stalls and crates (Light cover), a ledge over the god's stone face (a Falling hazard, 4 damage, to anyone pushed off it), a crowd that panics in round 2 (Difficult).
- **Goal**: Get out of the House.
- **Simulated**: 5.5 rounds, won 83%, 35% HP left.

## Tier II

### Devils' night out

A red devil company celebrates a payday on Old King's Road, and someone insults one of them. Guild war is forbidden here; brawling is not.

- **Foes**: [Red devil war-band](devils.md#red-devil-war-band) (8 bodies), 3 × [Red war devil](devils.md#red-war-devil), [Blue imp](devils.md#blue-imp), [Market cutpurses](streets.md#market-cutpurses) (6 bodies).
- **Budget**: Standard: 2 + 3 × 1 + ½ + ½ = 6.
- **Field**: Market stalls (Light cover), a spilled cart of tobacco (Difficult), the angels' bells (the Traveling Hours start in round 4 and the road clears).
- **Goal**: Stop the brawl before the Traveling Hours, or buy the war devils a drink (out of combat, 1 Debt).
- **Simulated**: 4.5 rounds, won 99%, 59% HP left.

### Oscar's betrayal

The gang that supplied the party's job turns on them on the way back, with two hired killers.

- **Foes**: [Oscar (Dhuutholmel)](legends.md#oscar-dhuutholmel), [Badstar (Red devil war-band)](devils.md#red-devil-war-band) (8 bodies), [Red war devil](devils.md#red-war-devil), [Hunter School killer](orders.md#hunter-school-killer), [Ssyleth assassin](streets.md#ssyleth-assassin).
- **Budget**: Hard: 2 + 2 + 1 + 1 + 1 = 7.
- **Field**: An airship deck or a Lower Shades rooftop (over the edge is a Falling hazard), smoke (Concealment), a cargo hold (Heavy cover).
- **Goal**: Keep the loot. Oscar's Signature only fires if he was on the party's side.
- **Simulated**: 4.9 rounds, won 90%, 43% HP left.

### Raid on the Golden Pearl

The party breaks into the Golden Pearl to arrest, rob or rescue. Omun Vash smells them coming.

- **Foes**: [Omun Vash](legends.md#omun-vash), [KILL BOSS](legends.md#kill-boss), [Pale cacodaemon gang](devils.md#pale-cacodaemon-gang) (8 bodies).
- **Budget**: Deadly: 2 + 4 + 1 = 7.
- **Field**: Silk curtains (Concealment, which Vash ignores), an olfactory hookah lounge (Difficult), the vault door (Heavy cover).
- **Goal**: Get to Vash. KILL BOSS quits when bloodied (the simulation counts him at half HP); the fight turns when he does.
- **Simulated**: 4.7 rounds, won 76%, 37% HP left.

## Tier III

### The Prison of Air

Inside Yre, the party crosses the invisible maze while priests strike through hidden doors.

- **Foes**: [Prison of Air ambushers](realms.md#prison-of-air-ambushers) (8 bodies), 3 × [Chain-blade priest](orders.md#chain-blade-priest), [Priests of the Count](../foes.md#sample-foes) (8 bodies).
- **Budget**: Standard: 2 + 3 × 1 + 1 = 6.
- **Field**: The whole Prison is Difficult without the Labyrinth's silver coin; an open shaft (a Falling hazard, a long fall).
- **Goal**: Cross the Prison. Whoever holds the coin removes the Difficult feature for the party.
- **Simulated**: 3.7 rounds, won 100%, 64% HP left.

### The Pursuers catch up

Five Pursuers find the party at a crossroads shrine. They are as likely to fight each other once one of them gets close to the bounty.

- **Foes**: [Layla Brimstone](legends.md#layla-brimstone), [Eris-Lo Kai](legends.md#eris-lo-kai), 2 × [Blue Bellied Meng and Red Tusked Saar](legends.md#blue-bellied-meng-and-red-tusked-saar), [Krismayana](legends.md#krismayana), [Crimson Lamb mercenaries](realms.md#crimson-lamb-mercenaries) (9 bodies).
- **Budget**: Hard: 2 + 2 + ½ + ½ + ½ + 1 = 6½.
- **Field**: A shrine (Heavy cover), rooftops (High ground, which Layla wants), a burning stall once Krismayana starts (a Lingering hazard).
- **Goal**: Survive and get away, or break the band: Pursuers who lose two of their number usually decide the bounty isn't worth it.
- **Simulated**: 4.9 rounds, won 75%, 39% HP left.

### Fire over Hell 71

Praman Nand's pleasure house, with the bidding about to open on someone the party cares about.

- **Foes**: [Praman Nand](legends.md#praman-nand), 2 × [Sweetie Pie and Honey Bunch](legends.md#sweetie-pie-and-honey-bunch), [Red war devil](devils.md#red-war-devil), [Guild thugs](../foes.md#sample-foes) (6 bodies).
- **Budget**: Deadly: 6 + ½ + ½ + ½ + ¼ = 7¾.
- **Field**: A balcony (High ground for Nand), a crowd of bidders (Difficult, and his fire hits them too), the stage (Close to the prize).
- **Goal**: Get the prize off the stage. The GM gains 1 Doom at the start for the Legend.
- **Simulated**: 4.5 rounds, won 59%, 36% HP left.

## Tier IV

### Thorn on the King's Road

The Thorn ride down the party on the King's Road, and the noise draws unbound devils from the edge.

- **Foes**: [Thorn lance](angels.md#thorn-lance) (6 bodies), 2 × [Thorn outrider](angels.md#thorn-outrider), [Void-drift devils](realms.md#void-drift-devils) (8 bodies), [Thorn Knight captain](../foes.md#sample-foes).
- **Budget**: Standard: 1 + ½ + ½ + 2 + 2 = 6.
- **Field**: The Road itself (leaving it puts you among the devils), a broken span (a Falling hazard), a Peregrine shrine (Heavy cover).
- **Goal**: Stay on the Road and keep moving. The devils attack whoever is off it, Thorn included.
- **Simulated**: 3.0 rounds, won 100%, 65% HP left.

### The satrap's court

A satrap of the Celestial Empire holds court and takes offence at the party's petition.

- **Foes**: [Imperial satrap](realms.md#imperial-satrap), 2 × [Ring of Power champion](realms.md#ring-of-power-champion), [Imperial legion](realms.md#imperial-legion) (10 bodies).
- **Budget**: Hard: 2 + 1 + 1 + 1 = 5. That is under a Hard budget, but three elites get six turns a round, so it plays Hard as it is.
- **Field**: Throne dais (High ground), pillars (Heavy cover), a crowd of petitioners who must not be hurt (lying in court is a capital crime; so is killing a petitioner).
- **Goal**: Get the petition heard, or get out alive. Beating a champion in single combat makes the satrap listen.
- **Simulated**: 5.0 rounds, won 86%, 39% HP left.

### The vault of Ynamon

Deep in Yre, the High Priestess stands between the party and Mammon's procession across the gold fields.

- **Foes**: [000001](legends.md#000001), 2 × [Chain-blade priest](orders.md#chain-blade-priest), [Priests of the Count](../foes.md#sample-foes) (8 bodies).
- **Budget**: Deadly: 6 + ½ + ½ + ½ = 7½.
- **Field**: Heaps of gold (Difficult), running water (Light cover), the procession (bystanders: priests' families who live in the vault).
- **Goal**: Get what you came for and leave. Threatening Mammon triggers her Phase 2 early.
- **Simulated**: 5.1 rounds, won 69%, 34% HP left.

## Tier V

### Audience with the Court

At the bottom of the White-Eyed Woman, a judge of the Heretic's Court decides the party has outstayed its welcome.

- **Foes**: 2 × [Judge of the Heretic's Court](devils.md#judge-of-the-heretics-court), [Armour-bound devil](devils.md#armour-bound-devil), [Gilded devil broker](devils.md#gilded-devil-broker), [Red devil war-band](devils.md#red-devil-war-band) (8 bodies).
- **Budget**: Standard: 2 + 2 + ¼ + ½ + ¼ = 5. One point short, because three elites hit above their cost.
- **Field**: Flesh pits (a Lingering hazard: they eat whoever stays in them), crimson thrones (High ground), the Final Gate (anyone pushed through it is out of the fight, and in a much worse place).
- **Goal**: Leave with the bargain, or without it. A Tier V Standard fight, mostly lower-Tier foes.
- **Simulated**: 3.5 rounds, won 97%, 54% HP left.

### The Republic's last guard

Loyalists of the old empire hold the Celestial Republic's embassy in Throne, and an emissary still carries a borrowed Key [B6].

- **Foes**: [Star Emperor's emissary](realms.md#star-emperors-emissary), 2 × [Imperial satrap](realms.md#imperial-satrap), 2 × [Imperial legion](realms.md#imperial-legion) (10 bodies), [Celestial Guard](realms.md#celestial-guard) (8 bodies).
- **Budget**: Hard: 2 + 1 + 1 + ½ + ½ + 2 = 7.
- **Field**: Embassy gates (Heavy cover), a courtyard (open ground), a sealed door to the Key (the goal).
- **Goal**: Take the borrowed Key, or get Solomon to recall it. Either ends the emissary's part in the fight.
- **Simulated**: 5.0 rounds, won 81%, 36% HP left.

### Tea with Juggernaut Star

On a petrified Prime in the Void, the voice of the Thorn serves tea, then its riders arrive.

- **Foes**: [6 Juggernaut Star](legends.md#6-juggernaut-star), [Thorn lance](angels.md#thorn-lance) (6 bodies), 4 × [Thorn outrider](angels.md#thorn-outrider).
- **Budget**: Deadly: 6 + ½ + 4 × ¼ = 7½.
- **Field**: The Prime's stone body (High ground at its head), the Void beyond its edge (a Falling hazard: anyone pushed off is lost for two rounds), the tea table (Light cover).
- **Goal**: Pull it from its wheel before it leaves the fight, or it will be back.
- **Simulated**: 4.1 rounds, won 86%, 42% HP left.

## The Seven

Each of the Seven, alone, against four Tier V characters, run 2,000 times in the bare engine without abilities (`tools/combat-sim/compendium.py`), head on and again after the party has [brought it to the scale](index.md#beyond-the-scale).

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

- **Every fight but the satrap's court got more foes in December 2026.** The first versions were too easy for the [targets](../foes.md#building-a-fight): real parties won 100% of the Standard fights with 83% HP left, 96% of the Hard ones and 90% of the Deadly ones. With more foes that became 99%, 88% and 74% (see [Bigger budgets](../playtest.md#bigger-budgets)). Since Iron's Armor bonus fell to 1 and foes' [bonus damage](../playtest.md#same-dice-bonus-damage) to twice their Tier, it's 99%, 82% and 72%.
- **Brute Legends were too strong.** A brute's +50% HP stacks on a Legend's HP per player character. The unbound devil, the Gossilob and Yemmod each won only about half their fights as a lone Legend, which was meant to be won about 80 to 93% of the time in that engine. A brute Legend now gets **+25% HP**, and the unbound devil on [Foes and encounters](../foes.md#sample-foes) drops from 20 to 17 HP per player character (26 now that blocks print their full HP). All three now win about 80% alone.
- **Foes one Tier up count for more than double.** An elite one Tier up (KILL BOSS against Tier II) is worse still: counted at full HP (as if he never quit), Omun Vash and KILL BOSS alone were beaten only 22% of the time. Use foes above the party's Tier sparingly, and count them generously.
- **Extra foe turns matter more than anything.** In the bare engine, adding one more elite to the satrap's court (a Gun Witch) dropped it from 78% to 17%. The rule on [Foes and encounters](../foes.md#building-a-fight) holds: past one foe per player character, spend the budget on mobs.
- **Fights with five or more foes run long.** The longest fights here are the ones with many separate foes and few mobs, at 5 rounds or a little more. Mobs help: they shrink as the fight goes on.
- **Roles are close at the Standard level.** In the bare engine, two elites or four standard foes of one role each were won 99 to 100% of the time at Tier III. Brutes cost the most HP (about 55% left) and skirmishers the least (about 73%), but the skirmisher's worth is in moving, which the engine doesn't model.
