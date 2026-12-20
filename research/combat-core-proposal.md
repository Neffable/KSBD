# Combat core proposal: merging ICON and Exalted Essence

Status: first draft for discussion (2026-12-20). Not published on the site.

Ethan's brief: the game centres on combat. It should have **fast combat**, **deep character construction**, and a **power scale from Heroic to Demigod**. This draft proposes how to build that by merging *ICON 1.5* and *Exalted: Essence*. All rules here are original wording; the source books are summarised under `docs/dev/icon` and `docs/dev/exalted-essence`.

Working names (Flame, Halo, Guard, Path, Discipline and so on) are placeholders and easy to change.

## 1. The short version

- **ICON is the chassis.** Its turn structure, d20 attack roll, alternating initiative, two-action turns, six-ability loadout, statuses and foe types (mob, elite, legend) are what make it fast and tactical. We keep all of that.
- **Exalted supplies the engine and the ladder.** Its *Power* momentum (withering attacks build it, decisive attacks spend it), *Hardness* (you need enough momentum to really hurt someone), *anima* (visible escalation), *Essence* tiers, *Charm modes*, *martial arts styles* and *gambits* are what give it scale and depth. We bolt those onto the chassis, but strip out Exalted's dice pools, motes and eight-step attack sequence, which are what make it slow.
- **The rule that holds it together: deep build, shallow turn.** Almost all the complexity is spent at character creation and between fights. At the table, a turn is one move, two actions and usually one d20 roll per attack, with no damage roll.

## 2. What each game contributes

| Need | From ICON | From Exalted Essence | Dropped |
| --- | --- | --- | --- |
| Fast turns | Move + 2 actions; one attack ability per turn; no repeats | Flat damage (no pool to roll) | Exalted's dice pools, 8 attack steps, flurry penalties |
| No wasted turns | Fray: an attack does something even on a miss | Withering attacks always build toward something | — |
| Initiative | Players always go first, sides alternate, slow turns | — | Join Battle roll |
| Momentum | — | Power (here **Flame**), cap 10, transferable | — |
| Damage gate | — | Hardness (here **Guard**): a decisive hit needs enough momentum | Soak + damage roll (folded into flat Armor) |
| Escalation you can see | Limit breaks | Anima levels and iconic effects (here **Halo**) | ICON's party/personal resolve |
| Build depth | Classes, jobs, talents, masteries, loadout limit | Charm modes per Exalt type, martial arts styles, Merits, Great Curse | Motes as a second combat currency |
| Power scale | Chapter gating (I–III) | Essence 1–5 and threat-by-Essence tables | — |
| Battlefield | Grid, terrain, statuses | Gambits (priced special attacks), battle groups | Range bands (kept as an optional variant) |
| Bosses | Legends with phases, one turn per player | Battle groups with rout checks | — |

## 3. The combat loop

### Rounds and turns (ICON)

- A player character always acts first. Then sides alternate one character at a time. When one side runs out, the other finishes.
- **Slow turn**: you may pass and act at the end of the round instead. Some techniques have stronger *charge* effects on a slow turn.
- On your turn: **one move** (free) and **two actions**. You may make **one Press and one Strike** per turn (they are different abilities, so the no-repeat rule handles this). A gambit takes the place of your Strike. You may use **one interrupt** per turn, yours or anyone else's.

### Flame (Exalted's Power, made faster)

Flame is your momentum in this fight. It starts at **Tier − 1**, rises by **1 at the start of each of your turns** (so nobody is ever stuck at zero), and caps at **10**. Flame over the cap turns into Halo at 2 for 1. It is lost at the end of the fight.

### The two attacks

**Press** (1 action; the withering attack)

- Roll d20 + boons − curses against the target's **Defense**.
- **Hit**: gain **2 Flame**. On an *exceed* (total 15+), gain 1 more and the target loses 1 Flame.
- **Miss**: gain **1 Flame**. (ICON's fray, reborn: you always get something.)
- Each Press that hits lowers the target's Guard by 1 until a Strike lands on them (Exalted's concentrated attack). This is what lets a party gang up on a big foe.

**Strike** (1 action; the decisive attack)

- Choose how much Flame to wager. It must be at least the target's **Guard**.
- Roll d20 + boons − curses against Defense.
- **Hit**: deal **Flame wagered + Edge** damage, minus the target's Armor. A *crit* (total 20+) adds your Tier. All the wagered Flame is spent.
- **Miss**: lose 1 Flame and keep the rest.

There is no damage roll. A typical turn is Press, then Strike if the Press got you enough Flame, so the satisfying build-and-release happens inside a single turn.

### Guard, Edge, Armor, Defense

| Stat | What it does | Typical value |
| --- | --- | --- |
| **Defense** | Target number for attacks. Set by Path, barely moved by Tier. | 6–10 |
| **Guard** | Minimum Flame to Strike you. 2 + Tier + armour (0–2). | Heroic 3–5, Demigod 7–9 |
| **Edge** | Flat damage added to a Strike. Equal to your Tier, plus weapon/technique bonuses. | 1–7 |
| **Armor** | Subtracted from every instance of damage (ICON). | 0–2 |
| **HP** | Path base + 4 per Tier. Bloodied at half (ICON triggers still apply). | Heroic ~14–18, Demigod ~30–34 |
| **Vigor** | ICON's temporary shield, capped at a quarter of HP. Main output of the Breath Path. | — |

### Gambits (Exalted gambits, ICON statuses)

A gambit is an attack that spends Flame for an effect instead of damage. One d20 roll against Defense; on a miss you lose 1 Flame. Every effect is an existing ICON status, so there's only one list of conditions to learn.

| Gambit | Flame | Effect on a hit |
| --- | --- | --- |
| Disarm | 3 | Weakened until they spend an action to recover |
| Feint | 2 | The target is **Exposed** (see section 5) until your side's next turn |
| Hook | 3 | Immobile until the end of their next turn |
| Shove | 3 | Push 2 spaces; collide deals 2 |
| Sweep | 4 | Prone and Dazed |
| Find the flaw | 3 | Vulnerable for 2 rounds |
| Silence | 4 | Sealed; also blocks the Art (spells need a voice) |

Techniques can create new gambits or make these cheaper.

### Halo (Exalted's anima, ICON's limit break)

Halo is a 0–10 track for how brightly your atum is burning. It rises by 1 each time you spend Flame on a Strike, gambit or technique (once per action, not per point), and from overflow Flame. It drops to 0 after the fight. The steps reuse the lore's atum tells:

| Halo | Tell | Effect |
| --- | --- | --- |
| 0 | Unlit | — |
| 1–2 | Spark: eyes or brand glow | Origin passive only |
| 3–5 | Halo: a ring or aura of light | Your **Discipline's active effect** turns on |
| 6–9 | Body-flame: smokeless fire over the body | Active effect improves; you can't use stealth |
| 10 | Golden or iconic | You may use your **Signature** (ICON's limit break). Using it drops Halo to 0. |

This replaces ICON's resolve pools. The upside: a fight visibly heats up, and the Signature comes out when the fight earns it rather than on a round count.

### Defeat and injury

- At 0 HP you are **defeated** and take a **Wound**, which locks off a quarter of your HP until a long rest (ICON). Four Wounds and the character is out of the story.
- Once per fight, instead of being defeated, you may take a **Scar** (Exalted's dramatic injury): drop to 1 HP and mark a lasting narrative cost (a broken weapon, a lost name, a hurt ally, a debt to a devil). Scars clear at story milestones.
- **Rescue**: an adjacent ally spends 1 action and 3 Flame to bring you back at a quarter HP.

### Stunts (Exalted)

Describe an action with real flair or use the terrain well, and the GM gives **+1 Flame**, at most once per character per round. That's the only stunt reward, so it costs no table time.

### The speed budget

Per attack: one d20, compare to Defense, add flat numbers. Per character per attack: at most **one technique** from the attacker and **one interrupt** from the defender (this replaces Exalted's one-Charm-per-step across eight steps). Resources tracked in a fight: HP/vigor, Flame, Halo, interrupts. That's one fewer than ICON and three fewer than Exalted.

## 4. Character construction

Six layers, each simple on its own. Depth comes from how they combine.

1. **Origin** (by flame, from the Old Devil's Tale): Human, Devil, Angel, Servant-peoples, and later more. Each gives **two Advantages**, a **passive Halo effect**, and a **Nature**, its version of Exalted's Great Curse. Examples:
    - *Human* (Will): +1 boon when using the Art; can take Keys without the usual cost. Nature: Hubris.
    - *Devil* (hot black): a mask instead of a body; return after defeat if the mask survives, at a cost. **Names** act as a power limiter: shedding a name is how a devil advances a Tier. Nature: Hunger.
    - *Angel* (white): cannot lie, so cannot use the Art directly; gets holy fire and martial techniques instead. Reincarnates on death with hazy memory. Nature: Law.
2. **Path** (ICON class, four roles, renamed for the setting's powers):

    | Path | Role | Base Def / HP | Path mechanic |
    | --- | --- | --- | --- |
    | **Iron** | Knight, juggernaut, line-holder | 6 / 14, Armor 2 | *Heroics*: bonus effects when its Discipline's condition is met |
    | **Edge** | Duellist, cutter, assassin | 10 / 10 | *Finishing Blow* vs bloodied targets; an exceed on a Press gives +1 more Flame |
    | **Breath** | Atum cultivator, Atru priest, healer | 8 / 14 | *Kindle*: pass Flame to allies at range (Exalted's power exchange), grant vigor, clear statuses |
    | **Art** | Sorcerer of the White or Red Art | 7 / 12 | *Will*: a d6 die that rises each turn and is spent to empower spells (ICON's aether). Spells are resisted by a target of higher Tier |

3. **Discipline** (ICON job): four per Path, each with traits, a Halo active effect, a Signature and an ability list with talents and masteries. A few sketches:
    - Iron: *Belligerent Knight* (gains Flame when hit), *Wall of Throne* (protects allies, vigilance), *Juggernaut* (rushes and collisions).
    - Edge: *Cutter* (White-Art-touched swordsman; Signature cuts at range "without a blade"), *Shadeside Knife* (stealth and teleport), *Duellist* (counters).
    - Breath: *Halo-Bearer* (shares Flame and vigor), *Atru Mystic* (paradox prayers as blessings), *Iron Monk* (unarmed, fights with own atum).
    - Art: *White Hand* (Division: speed, teleport, perception), *Red Hand* (Dominion: paper soldiers, transmuting terrain), *Word-Smith* (single words of power, PERISH-style blasts).
4. **Styles** (Exalted martial arts): short chains of 3–5 techniques ending in a **Form** (an ICON stance). Any Path can learn a style, which gives cross-build depth. Styles are learned from in-world manuals, which makes them loot: Cutting and Sword Law as the two great sword paths, a *Hands and Feet* unarmed style, a *49 Empty Palms* style, and so on.
5. **Modes** (Exalted Charm modes): every technique has a short Origin mode. A Devil using a dodge leaves a burst of black flame; an Angel using it reflects light that dazzles. This multiplies options without new cards to read.
6. **Loadout** (ICON): you know many techniques but bring **six abilities, one Form and your Signature** into a fight, chosen between fights. This is the main guard against slow turns: build deep, play from a short list.

Outside combat, characters keep Exalted's **Merits** (allies, backing, artifacts, devils on contract) and **Intimacies**. The narrative skill system is a separate question (see section 7).

## 5. The power scale: Heroic to Demigod

Five Tiers, matched to the lore's atum tells and to Exalted's Essence 1–5. ICON's chapters I–III stretch into five Tier gates for abilities.

| Tier | Name | Atum tell | Rough lore scale (suggestions) | Guard base | Flame at start |
| --- | --- | --- | --- | --- | --- |
| I | **Heroic** | Spark | Seasoned swords, minor sorcerers, pale and blue devils | 3 | 0 |
| II | **Haloed** | Halo | Masters, knight-captains, red devils | 4 | 1 |
| III | **Flame-bodied** | Body-flame | Sect heads, angel captains, rare ebon devils | 5 | 2 |
| IV | **Golden** | Golden animus | Sage-kings, legendary angels and devils | 6 | 3 |
| V | **Demigod** | Iconic, Key-bearer | Key holders below the Seven; the Seven themselves are Legends beyond the scale | 7 | 4 |

**Each Tier gives**: +1 Guard, +1 Edge, +4 HP, +1 starting Flame, the next gate of Discipline abilities, and one more Style technique. At **Tier V** a character can hold a **Key**: an *Authority* slot with Division-scale powers (teleport, folding space, commanding a realm's rules) whose strength grows with the number of voices fused into it. That makes Keys the Demigod tier's defining toy, which is where the lore puts them.

### How Tiers interact in a fight

- **Guard does the work.** A Demigod's Guard of 7–9 means a Heroic attacker needs several turns of Pressing, or a party focusing their Presses, before a Strike is even legal. A Demigod Strikes a Heroic every turn.
- **Scale**: +1 boon per Tier you are above your target, +1 curse per Tier below (max 3). Combined with Guard, two Tiers of difference is a hard fight and three is near hopeless head-on.
- **Exposed** is the giant-killer valve. Some gambits (Feint), terrain tricks, broken contracts, true names, or a clever plan set up in narrative play make a foe Exposed: for one Strike, they have **no Guard requirement and ignore Scale**. This is the canon pattern of cleverness and conviction beating raw power (winning the drinking contest, slapping a king), and it keeps low-Tier play viable against high-Tier threats.
- **Tier shifting for foes**: a foe two or more Tiers below the party runs as a **mob** member automatically; one two or more Tiers above runs as a **Legend** or can only be beaten after making it Exposed. One stat block then serves a whole campaign.

### Foes

- **Mob** (ICON mob plus Exalted battle group): one stat block, several bodies. Each Strike drops members by its damage over a threshold; at half strength it makes a rout check unless led or mindless.
- **Elite**: double HP and two turns a round.
- **Legend**: one turn per player character, phases that change its moves, and clears one status or mark per round. Demigod antagonists and the Seven live here.
- **Faction templates** (ICON): a template turns any basic foe into a member of a faction (Belligerent Knights, Count priests, the Thorn, devil gangs), so the GM writes fewer stat blocks.

## 6. A sample turn

A Tier I Edge/Cutter (Defense 10, Guard 3, Edge 1, starting Flame 0) faces a Tier II knight (Defense 7, Guard 5, Armor 2).

1. Her turn. Start of turn: Flame 0 → 1.
2. **Press** (action 1): rolls 13 vs 7, a hit. Flame 1 → 3, and the knight's Guard drops 5 → 4.
3. She can't Strike yet (she has 3, Guard is 4), so she uses her Strike slot for a **Feint** gambit (action 2), spending 2 Flame: rolls 11, a hit. The knight is Exposed until her side's next turn. Flame 1, Halo 1.
4. The knight takes its turn and hits her ally.
5. The ally's turn: Flame 2 → 3. Because the knight is Exposed, the ally can **Strike** with any amount of Flame and ignores Scale. Wagering 3: rolls 9, a hit. Damage 3 + 1 Edge − 2 Armor = 2, and the knight's Guard resets to 5.

Each step is one roll and some addition. The tension (when do I cash in?) comes from Exalted; the pace comes from ICON.

## 7. Open questions for Ethan

1. **Grid or zones?** This draft assumes ICON's grid, kept small (8×8 to 10×10) for speed. Exalted's range bands would be faster still but cost ICON's positional abilities.
2. **Five Tiers or three?** Five fits Exalted's Essence and the atum tells. Three (Heroic, Exalted, Demigod) would be quicker to balance.
3. **How much narrative system?** Options: ICON's ten actions, Exalted's three approaches with Abilities, or a very light skill list since combat is the focus.
4. **Is the Art a Path or spread across all of them?** Here it's a Path (the Wright slot). An alternative is to make it a Style-like layer anyone can learn.
5. **Should the party share any resource?** Dropping ICON's party resolve loses some teamwork; Kindle (Flame sharing) and focused Presses are meant to replace it.

## 8. Suggested next steps

1. Prototype the math: run a few mock fights (Tier I vs Tier I, Tier I vs Tier III, Tier V vs a Legend) in a spreadsheet to tune Flame gain, Guard and HP.
2. Write one complete Discipline per Path and two Styles.
3. Write a one-page quick-reference to test whether a turn really fits in under a minute.
