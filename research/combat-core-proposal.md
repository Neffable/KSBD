# Combat core proposal: merging ICON and Exalted Essence

Status: first draft for discussion (2026-12-20). Not published on the site.

Ethan's brief: the game centres on combat. It should have **fast combat**, **deep character construction**, and a **power scale from Heroic to Demigod**. This draft proposes how to build that by merging *ICON 1.5* and *Exalted: Essence*. All rules here are original wording; the source books are summarised under `docs/dev/icon` and `docs/dev/exalted-essence`.

Working names (Flame, Halo, Guard, Path, Discipline and so on) are placeholders and easy to change.

## 1. The short version

- **ICON is the chassis.** Its turn structure, d20 attack roll, alternating initiative, two-action turns, six-ability loadout, statuses and foe types (mob, elite, legend) are what make it fast and tactical. We keep all of that.
- **Exalted supplies the engine and the ladder.** Its *Power* momentum (withering attacks build it, decisive attacks spend it), *Hardness* (you need enough momentum to really hurt someone), *anima* (visible escalation), *Essence* tiers, *Charm modes*, *martial arts styles* (rebuilt here as ability trees) and *gambits* are what give it scale and depth. We bolt those onto the chassis, but strip out Exalted's dice pools, motes and eight-step attack sequence, which are what make it slow.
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
    - *Devil* (hot black): a mask instead of a body; return after defeat if the mask survives, at a cost. **Names** act as a power limiter: shedding a name is how a devil advances a Tier. Nature: Appetite.
    - *Angel* (white): cannot lie, so cannot use the Art directly; gets holy fire and martial techniques instead. Reincarnates on death with hazy memory. Nature: Law.
    - Any Origin can swap its Nature for **the Fated** (see below).
2. **Path** (ICON class, four roles, renamed for the setting's powers):

    | Path | Role | Base Def / HP | Path mechanic |
    | --- | --- | --- | --- |
    | **Iron** | Knight, juggernaut, line-holder | 6 / 14, Armor 2 | *Heroics*: bonus effects when its Discipline's condition is met |
    | **Edge** | Duellist, cutter, assassin | 10 / 10 | *Finishing Blow* vs bloodied targets; an exceed on a Press gives +1 more Flame |
    | **Breath** | Atum cultivator, Atru priest, healer | 8 / 14 | *Kindle*: pass Flame to allies at range (Exalted's power exchange), grant vigor, clear statuses |
    | **Art** | Sorcerer of the White, Red or Red-White Art | 7 / 12 | *Will*: a d6 die that rises each turn and is spent to empower spells (ICON's aether). Spells are resisted by a target of higher Tier |

3. **Discipline** (ICON job): four per Path, each with traits, a Halo active effect, a Signature and an ability list with talents and masteries. It climbs a five-rung ladder as you gain Tiers. See [Disciplines by Path](#disciplines-by-path) and [Trees and ladders](#trees-and-ladders-how-advancement-is-built) below.
4. **Trees**: each martial art style is its own ability tree, open to any Path, and the Art has one tree per colour. See [Trees and ladders](#trees-and-ladders-how-advancement-is-built) below.
5. **Modes** (Exalted Charm modes): every technique has a short Origin mode. A Devil using a dodge leaves a burst of black flame; an Angel using it reflects light that dazzles. This multiplies options without new cards to read.
6. **Loadout** (ICON): you know many techniques but bring **six active abilities, one Form and your Signature** into a fight (style passives are always on and don't count), chosen between fights. This is the main guard against slow turns: build deep, play from a short list.

### Disciplines by Path

Ethan's call (2026-12-20): the Broken Worlds playbooks become Disciplines, for **flavour only** (none of Broken Worlds' rules are reused). Three playbooks merge into Disciplines the draft already had, four become new Disciplines, the Hunger's pact magic folds into the Refined, and the Fated becomes a Nature any character can take. Each entry below gives a core trait, the Halo active effect (Halo 3+), and the Signature (Halo 10). Talents, masteries and the full ability lists come later.

| Path | Disciplines | From Broken Worlds |
| --- | --- | --- |
| Iron | Belligerent Knight, Wall of Throne, Juggernaut, **The Boss** | Fury → Belligerent Knight; Law → Wall of Throne; Boss (new) |
| Edge | Cutter, Shadeside Knife, Duellist, **The Hunter** | Hunter (new) |
| Breath | Halo-Bearer, Atru Mystic, Iron Monk, **The Master** | Beggar → Iron Monk; Master (new) |
| Art | White Hand, Red Hand, Word-Smith, **The Refined** | Refined (new, absorbing the Hunger's pacts) |

Ethan's call (2026-12-20): Art has four Disciplines, one per colour of the Art that players can learn, and the Black Art is not a player option.

#### Iron

**Belligerent Knight** *(absorbs the Fury: scarred, raging, blood-soaked)*

- *Fed by Wounds*: when a Strike damages you, gain 2 Flame.
- *Scarred*: each Scar you carry gives +1 starting Flame in every fight (max +3). Scars become a badge, not only a cost.
- Halo active, *Battle Trance*: +2 Edge on your Strikes, but you take +1 damage from every hit.
- Signature, *Heaven-Reaching Blow*: Strike any foe in sight, ignoring Guard and Armor. If it defeats them, every foe of a lower Tier is Dazed.

**Wall of Throne** *(absorbs the Law: keeper of the Old Law in a corrupt city)*

- *Tenets*: write three tenets of the Old Law; one is always "do not kill the innocent". A foe you see break one becomes **Guilty**: you may Strike them at Guard − 2.
- *Plant the Staff* (interrupt): take a Strike meant for an adjacent ally.
- Halo active, *Burning Emblem*: allies adjacent to you gain +1 Armor.
- Signature, *Pillar of Basalt*: until your next turn, no foe can move into or through spaces within 2 of you, and Strikes on allies within 2 hit you instead, at half damage.

**Juggernaut**: unchanged from the first draft (rushes, shoves and collisions).

**The Boss** *(new: a gang leader who fights with their crew)*

- *The Crew*: you come with a **Lackeys** mob that acts on your turn and is yours alone. Lost lackeys come back between fights.
- *Make an Example*: spend a lackey (remove a member) to gain 3 Flame, or to make your next gambit hit automatically.
- *Meat Shield* (interrupt): a lackey takes a Strike meant for you.
- Halo active, *Loyalty*: each lackey Press that hits gives you 1 Flame as well.
- Signature, *That's Our Boss!*: the whole crew piles on one foe. It's Immobile and Exposed, and every Press against it this round gives double Flame.
- The Boss could also work as a Discipline in any Path (a sorcerer with a gang, a monk with disciples). Iron is the default because the Boss leads from the front.

#### Edge

**Cutter**, **Shadeside Knife** and **Duellist**: unchanged from the first draft.

**The Hunter** *(new: an assassin of the shadow schools)*

- *Quarry*: mark one foe per fight. You always know where it is, and it can't hide from you.
- *Shadow School*: choose one school at creation, and learn others as abilities. *Moth* (weightless movement, walk on water), *Panther* (silent; stealth on the move), *Wasp* (brand a foe by touch and see through its eyes), *Scorpion* (lay traps before a fight), *Toad* (hidden body-weapons), *Wolf* (a pack-mate ally).
- *Unseen Blade*: a foe that hasn't noticed you counts as Exposed to your first Strike.
- Halo active, *Shadow-Step*: once a round, teleport to any space adjacent to your Quarry.
- Signature, *The Empty One Watches*: vanish from the map. At the start of your next turn, appear adjacent to your Quarry and Strike, counting your wagered Flame twice.

#### Breath

**Halo-Bearer** and **Atru Mystic**: unchanged from the first draft.

**Iron Monk** *(absorbs the Beggar: a drunken, mocking street fighter)*

- *Anything Is a Weapon*: improvised weapons work as real ones for you. Once per fight, break one to cancel a Strike against you.
- *Mockery* (gambit, 2 Flame): the target is Dazed and gains Hatred of you.
- *Street Friends*: outside combat, the poor of any city help you, at a price to someone powerful.
- Halo active, *Drunken Flow*: every attack that misses you gives you +1 Defense until your next turn.
- Signature, *Sparrow Pecks the Ox*: a Strike that ignores Guard, Scale and size. The target is knocked Prone and Stunned.

**The Master** *(new: a renowned, impatient teacher of a school)*

- *Student*: choose one ally as your student. *Instruct* (1 action): name a foe and an approach. Your student's next attack following it gets +1 boon and +1 Flame.
- *Swat Flies* (interrupt, Tier uses per fight): turn a hit from a foe of your Tier or lower into a miss.
- *Lineage*: your student can learn your style's lineage node from you (see [Martial styles as trees](#martial-styles-as-trees)).
- Halo active, *Rooted Mountain*: you can't be moved, and gambits against you automatically fail.
- Signature, *Sublime Parry*: until your next turn, any attack that misses you or your student is turned back on the attacker for its full damage.

#### Art

Each Art Discipline is tied to one colour of the Art. Red-White, the Art that works on other beings' bodies and minds, splits into a loud force caster and a quiet mind caster.

| Discipline | Colour | Plays as |
| --- | --- | --- |
| White Hand | White (Division) | The self, space and time: speed, teleporting, perception |
| Red Hand | Red (Dominion) | Matter: transmuting terrain, paper soldiers, reshaping objects |
| Word-Smith | Red-White (force) | Words of power such as PERISH: a direct blaster |
| The Refined | Red-White (mind) | Illusions, charm and pacts: a subtle manipulator who makes deals and bends people |

**Will is opposed.** Every Art Discipline uses the Path's Will die, and a spell aimed at a being of a higher Tier is resisted by that being's own will (it takes a curse per Tier of difference). Spells need a voice, so Silence and gags shut the Art down.

**Vatra: crossing the colours.** A character can take abilities from two colours (two Art Disciplines, or nodes in two colour trees), but that makes them a **vatra**, which is forbidden. Mechanically, a vatra gains a second Will die but takes a **Taboo**: anyone who sees both colours used knows what they are, orders of angels and many cities treat them as outlaws, and the GM gains a Doom point (spent to give a foe 2 Flame or an extra interrupt) the first time each fight they use both colours. It's meant to be a strong, risky option, not a free upgrade.

**The Black Art stays forbidden lore.** Creation from nothing isn't a player Discipline. It belongs to villains, legends and the Seven, and at most could be a Tier V secret the GM introduces through the story.

**White Hand** *(White: Division)*

- *Imperceptible Speed*: once a round, after any ally acts, move 2 spaces.
- *Fold Space*: teleport as your standard move (range equal to your speed).
- *Divination*: at the start of a fight, ask the GM which foe is most dangerous and which is weakest.
- Halo active, *Shade Left Behind*: when you teleport, you leave a shade in the space you left. You can swap places with it as an interrupt.
- Signature, *Cut the Moment*: take a full extra turn immediately after this one.

**Red Hand** *(Red: Dominion)*

- *Transmute*: once a turn, change one space of terrain within range 4 (difficult, dangerous, an object, or clear it).
- *Paper Soldiers*: summon up to two paper soldiers. They act on your turn, take one hit each, and can Press (their hits give you the Flame).
- *Iron to Gold*: changing things close to what they already are is cheap; your terrain changes cost no Will if you keep them in the same material family.
- Halo active, *Living Ground*: terrain you've changed deals 2 damage to foes who enter it.
- Signature, *Remake the Field*: rewrite every space within 4 of you, and up to three foes in that area are Immobile.

**Word-Smith** *(Red-White: force)*

- *Words of Power*: you know three Words. Each is a short-range Strike or gambit that uses your Will die as extra Edge (PERISH: force damage; BIND: Immobile; FALL: Prone).
- *Ringing Voice*: your Words reach range 5 and ignore cover.
- *Echo*: a Word that misses still deals your Tier in damage.
- Halo active, *Thunderous*: your Words also push the target 2 spaces.
- Signature, *The Great Word*: a Word that hits every foe in line of sight, ignoring Guard. Foes of a higher Tier take half damage, since their will resists.

**The Refined** *(Red-White: mind; absorbs the Hunger's pacts)*

- *Platinum Silk*: fine clothing gives Armor 1 and works as a reach-2 weapon. In shabby clothes you take a curse on everything.
- *Double*: summon an illusory double you can swap places with. A foe that attacks the double loses 1 Flame.
- *Exquisite*: Feint costs you 1 less Flame, and the Exposed you create lasts until the end of the round.
- *Pact*: you have a patron (a devil, a master or a ruler) who grants a favour each session while pleased and asks one when displeased. In a fight, once per fight, call on the pact to refill your Will die; the GM gains a Doom point.
- *Bend the Mind* (gambit, 3 Flame): the target gains Hatred of a creature you choose, or is Pacified.
- Halo active, *Writhing Shadow*: anyone who strikes one of your illusions is Dazed.
- Signature, *House of Smoke*: for one round, rearrange terrain within 5 spaces as an illusion, and every foe inside is Pacified. At the end of the round, as many changes as your Will die shows become real.

#### The Fated: a Nature anyone can take

The Fated doesn't fit one Path, so it becomes a **Nature** that any character can take instead of their Origin's usual one. It covers the hero of destiny, and the person a Key is waiting for.

- *Destiny*: write "My destiny is to…". Once per session, a roll that serves it counts its boon die as a 6.
- *Heirloom*: start with 1 extra tree point for a named heirloom style. Someone powerful contests your claim to it.
- *Vengeful Star*: the first time you're defeated in a fight, deal your Edge to every adjacent foe.
- *Chosen*: a Fated character can claim a Key one Tier early, at Tier IV.
- The cost (in place of Hubris, Appetite or Law): destiny draws enemies. The GM may add one Fated-specific foe or complication to any fight, and when you turn away from your destiny, take a curse on every roll until you turn back.

### Trees and ladders: how advancement is built

Ethan's calls (2026-12-20): every martial art style is its own ability tree, and the full tree structure below is approved. Trees go only where they add depth, and stay small so turns stay fast. The structure borrows from Exalted Third Edition's martial arts (see `docs/dev/exalted-3e/martial-arts.md`): small closed trees, entered cheaply, funnelled through a Form, split into short branches that rejoin at a capstone. It avoids Ex3's Ability "forests" of 20–55 Charms with prerequisites that cross between lines.

| Layer | Structure | Size | Gate | How it's paid for |
| --- | --- | --- | --- | --- |
| **Martial style** | Full tree | 14 nodes: Form + 3 branches × 4 + capstone | Tier per row | Tree points |
| **Art colour** (White, Red, Red-White) | Full tree, built like a style | 14 nodes | Tier per row | Tree points |
| **Discipline** | Short ladder, one rung per Tier | 5 rungs, plus an ability list | Tier, automatic | Free on reaching the Tier; abilities by picks |
| **Loadout** | A cap, not a tree | 6 active abilities + 1 Form + Signature | — | Chosen between fights |

**The four rules of trees**

1. **Prerequisites never leave their tree.** A node only ever needs nodes in the same tree (and a Tier). You never hunt across chapters to work out what you can buy next. The one rule that sounds like an exception, the capstone needing two finished branches, is still inside the tree.
2. **Tier is the only gate for depth.** Exalted uses two gates (Ability dots for depth, Essence for power). Here one number does both: row N of any tree needs Tier N.
3. **One pool of tree points.** Martial styles and Art trees are bought from the same pool: 2 at creation, +2 per Tier, +1 per major story milestone. That's roughly 12–14 points by Tier V, enough to master one tree completely, or to get most of one and part of a second. Mastery is a real commitment, as it is in Ex3.
4. **Own many, bring few.** You can own any number of nodes, but the loadout cap decides what reaches the table: six actives across your Discipline and all your trees, the passives of your Discipline and current Form, one Form, and your Signature. Deep build, shallow turn.

**Discipline ladders**

A Discipline isn't a tree. It's a ladder that climbs on its own as you gain Tiers, much like an Exalted Essence Charm's built-in upgrades, so nobody needs a flowchart for their class.

| Rung | Tier | What improves |
| --- | --- | --- |
| 1 | I | Core trait, Path mechanic, 2 abilities from the Discipline list |
| 2 | II | The core trait gains its upgraded form; +1 ability |
| 3 | III | The Halo active effect gains its upgraded form; +1 ability |
| 4 | IV | A mastery on one Discipline ability (ICON's third upgrade); +1 ability |
| 5 | V | The Signature gains its **Ultimate** form (ICON's chapter III upgrade); +1 ability |

Each Discipline ability has two talents and you pick one (ICON), bought with the same ability picks. A Discipline list runs to about ten abilities, so even at Tier V a character has made real choices inside it.

**Art trees, one per colour**

The Art uses the same tree shape as a martial style, with one tree for each colour players can learn:

| Tree | Branches (suggested) | Capstone idea |
| --- | --- | --- |
| **White** (Division) | Speed, Space, Sight | Turning back a moment of time, the White Art's rumoured, never-seen height |
| **Red** (Dominion) | Transmutation, Paper Soldiers, Silence | Remaking a whole place's matter |
| **Red-White** (bodies and minds) | Force (Words of power), Mind (illusion and charm), Flesh | A Word no lesser will can resist |

- An **Art Path** character gets the root of their Discipline's colour tree free.
- Anyone else can buy an Art tree's root for 2 tree points. It gives a smaller Will die (d4) if they don't already have one. Angels can't, since they cannot lie.
- Buying nodes from **two colour trees** makes you a **vatra** (see the Art Disciplines above).

### Martial styles as trees

**Shape of a tree**

```
                     [Capstone]            Tier V, needs two branches finished
                /        |        \
          [B1-4]      [B2-4]      [B3-4]    Tier IV
          [B1-3]      [B2-3]      [B3-3]    Tier III
          [B1-2]      [B2-2]      [B3-2]    Tier II
          [B1-1]      [B2-1]      [B3-1]    Tier I
                \        |        /
                  [Root: the Form]          Tier I
```

- **Root: the Form.** Learning a style gives its **Form**, a stance (ICON: one stance at a time). You can fight in the style from day one.
- **Three branches**, each four nodes deep. Each branch has a theme, usually attack, defence and movement or control, but each style picks its own. Node depth is gated by Tier: a depth-3 node needs Tier III. That's how the tree tracks the Heroic-to-Demigod scale.
- **Nodes** are a mix of actives (count against the six-ability loadout), passives (always on while in the Form) and **gambits** that only the style can use or that it makes cheaper.
- **Form upgrades.** Finishing a branch adds that branch's bonus to the Form itself, Exalted-upgrade style. A master's stance is visibly stronger than a student's.
- **Capstone.** One per style, Tier V, and you need two of the three branches finished. These are the setting-defining feats: cutting without a blade, a punch that breaks a Key's authority, and so on.
- **Origin modes** apply to every node, so a Devil and an Angel climbing the same tree still fight differently.

**Getting points**

- **Tree points** (shared with the Art trees): one point buys one node. Points can be spread across several trees, but you hold only one Form at a time, so most characters go deep in one style and dip into a second.
- **Entry requirements** (in place of Exalted's complementary Abilities): a teacher or a manual, plus the style's **weapon** (sword, unarmed, spear, chain…). Some styles also need a Path or Origin.
- **Manuals as loot.** A found manual opens a tree's root and its first row. Deeper nodes need practice (a milestone) or a living teacher.
- **Lineage.** Styles pass from teacher to student, in the setting's "X ten Y" naming ("X, student of Y"). A student of a named lineage gets one free **lineage node**, a technique unique to that line and outside the normal tree. Meti's sword line, which Ethan confirmed as canon, is the obvious first example.

**Worked example: Cutting** (White Art swordsmanship; any Path; needs a blade)

| | Branch 1: *Division* (damage) | Branch 2: *Imperceptible Step* (movement) | Branch 3: *Severance* (control) |
| --- | --- | --- | --- |
| **Form** | *First Cut* stance: your Strikes ignore 1 Armor | | |
| Tier I | **Clean Line**: a Strike that hits deals +1 damage per Press you hit this turn | **Half-Step**: after a Press, teleport 1 space | **Cut the Thread**: gambit, 2 Flame, ends one stance or mark on the target |
| Tier II | **Through the Guard**: once a fight, Strike at Guard − 2 | **Afterimage**: interrupt, when missed, leave a shade and swap places with it | **Sever Reach**: your Strikes reach 2 spaces |
| Tier III | **Divide the Many**: a Strike also hits a second adjacent foe for half | **Between Moments**: once a round, act out of turn order after an ally | **Cut the Word**: gambit, the target is Sealed and can't use the Art |
| Tier IV | **Ten Thousand Lines**: on a crit, Strike again for free | **Imperceptible**: you can't be targeted by interrupts during your turn | **Sever Fate**: the target can't gain Flame until your next turn |
| Branch bonus to Form | Ignore 2 Armor | +2 Defense | Gambits cost 1 less |
| **Capstone** (Tier V) | **Bladeless Cut**: your Strikes reach anywhere in line of sight, with or without a sword | | |

**Second sketch: Sword Law** (the "God of Shapes" counterpart, built on force and form rather than division). Form *Law of Shape*: your Strikes push the target 1 space. Branches: *Weight* (raw damage and collisions), *Shape* (terrain-breaking areas), *Command* (forcing foes into your stance's rules, via Hatred and Pacified). Capstone: a strike that remakes the battlefield's terrain.

Other trees to write: *Hands and Feet* (unarmed), *49 Empty Palms* (defence and counters), plus a devil style and an angel style.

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

**Each Tier gives**: +1 Guard, +1 Edge, +4 HP, +1 starting Flame, the next rung of your Discipline ladder, 2 tree points, and access to the next row of every tree. At **Tier V** a character can hold a **Key**: an *Authority* slot with Division-scale powers (teleport, folding space, commanding a realm's rules) whose strength grows with the number of voices fused into it. That makes Keys the Demigod tier's defining toy, which is where the lore puts them.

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

## 8. Theme gaps: where the rules don't yet feel like KSBD

Added 2026-12-20 at Ethan's request. The surface is already KSBD (the colours of the Art, vatra, manuals and "X ten Y" lineages, Halo following atum's tells, Keys at Demigod, Cutting, Sword Law, the Fated). Underneath, the engine is still mostly ICON with Exalted's momentum. These five gaps are open items, each checked against the lore pages, with a first idea for closing it.

### 8.1 Will and self-overcoming should drive Flame

*Lore:* the Art is will honed into a cutting edge, a lie told convincingly enough to become true. Strong beings resist it with their own strength of being. The scripture holds two opposed, equally orthodox paths: self-assertion (Royalty, love of the "I") and self-annihilation (destroy the grand enemy called "I"). See `docs/lore/powers.md` and `docs/lore/cosmology.md`.

*Gap:* Flame is a neutral momentum meter. Nothing in a fight is decided by will or conviction.

*First ideas:*

- **Convictions** replace Intimacies in combat: each character writes two or three. Acting on one in a fight gives +1 Flame (in place of the generic stunt award).
- **Declare** before a Strike: say out loud what your will makes true ("this blow ends him"). On a hit, add your Tier again to the damage. On a miss, lose all your Flame, not just 1. High risk, very KSBD.
- **Clash of wills**: when two Strikes meet (Exalted's clash), both sides compare Flame plus Tier, and the loser's Strike is unmade.
- **Two roads, two Flame engines**: *Royalty* characters gain Flame by imposing themselves (Declaring, dominating, refusing to yield); *Dead Man* characters gain it by letting go (taking hits, giving Flame away, spending HP). The choice could live in the Nature slot or a Creed (8.2).

### 8.2 Philosophies should shape advancement

*Lore check, one correction:* the *15 Ways of Ruling* is **Au Vam's** book of kingship (Pankrator of the Yellow City), not the Seven's. The Seven each carry a colour, a sin and a Word (Jagganoth, Red, Wrath, "Blade"; Mottom, Orange, Gluttony, GLORY; Mammon, Gold, Greed, TOWER; and so on; Jadis's and Gog-Agog's Words aren't in our sources). See `docs/lore/seven.md` and `docs/lore/library.md`.

*Gap:* a character's beliefs change their name, not their growth.

*First ideas:*

- **Creeds** (from the design notes: Atru mystic, Knight Belligerent, Dead Man, Concordant, a demiurge cult). Each Creed lists the deeds that earn milestones, as Exalted Essence's caste milestones do. You climb by living your creed, not just by fighting.
- **Patron demiurges** at Tier IV–V: swearing to one of the Seven grants a Word-themed Signature upgrade and binds you to their sin as a second Nature.
- **Au Vam's maxims** as a ruler layer: when you hold a domain (8.5), each maxim is a principle you follow for a bonus and break at a cost.

### 8.3 Debt and karma need rules

*Lore:* devils trade the Black Flame for contracts, debts and mask repairs, and taking it leaves the Devil's Kiss, a growth that can spread [BW]. A broken contract unbinds a devil (Vladok). The Bank of Yre is Mammon's, and was wrecked in the Discordance. Humans don't reincarnate; angels and servants do; masters of Royalty may outlast death. See `docs/lore/peoples.md`, `docs/lore/powers.md`, `docs/lore/places/realms.md` and `docs/lore/cosmology.md`.

*Gap:* the Refined's pact and the GM's Doom points are the only debt in the rules. Death and rebirth are the same for everyone.

*First ideas:*

- **Debt track**: borrow from a creditor (a devil, the Bank, a patron, a guild) for instant power: refill Flame, gain Halo, or unlock a tree node early. The creditor calls it in at the worst moment. Unpaid debt turns into Scars, and for Black Flame debt, a spreading Devil's Kiss.
- **Contracts as weapons**: knowing a foe's contract terms lets you make them Exposed by forcing a breach. Breaking a devil's contract unbinds it.
- **Death by Origin**: humans die (or take the Fated route); angels reincarnate with their number +1 and lose a tree node; devils return if the mask survives, a Tier lower; Royalty masters at Tier V might refuse death once.

### 8.4 Origins need real rules, playable and hostile

*Lore:* devils are masked, named and limited by their names, with mask colour as rank (pale up to the rare single-named Ebon), and they need payment or sacrifice. Angels cannot lie, have names that are verses of the Old Law, reincarnate with a rising number, and split into Thorn, Root and Petal. See `docs/lore/peoples.md`.

*Gap:* Origins are a few lines each, and foes don't use them at all.

*First ideas:*

- Full Origin write-ups: Human (Will, Key affinity, no reincarnation), Devil (mask colour tracks Tier, shed a name to rise, upkeep for Ebon), Angel (lying cracks the shell for damage; no Art; order choice), Servant peoples (sub-options).
- **Mask colour = Tier** for devils, so the lore's ranks are the power scale.
- Each Origin doubles as a **foe template** (ICON-style), so a GM can turn any stat block into a devil or an angel.

### 8.5 Keys should mean claiming a universe

*Lore:* a Key is a tuning fork for God's voices. Every holder can fold space and teleport, and loses control at their peril. Keys pass by extraction from the skull, purchase, theft, surrender or gift, and killing a holder passes on their domain (Mottom and the Tree of Woe). The Wheel has 777,777 universes. Folk fear the star on the brow. See `docs/lore/powers.md`, `docs/lore/wheel.md` and the Au Vam notes.

*Gap:* in the draft a Key is a power boost at Tier V.

*First ideas:*

- A Key comes with a **Domain**: a universe or realm with its own rules, run between fights as a faction layer (and where Au Vam's maxims apply).
- **Voices** scale the Key, and taking another holder's Key (from the skull) adds theirs. Every Key-holder becomes a target, which drives a campaign by itself.
- **Overload**: pushing a Key's Authority past your Tier risks losing control and becoming Exposed to everyone.
- **The star on the brow**: holders are barred from cities and hunted, a social cost that comes with the power.

### 8.6 Tone: short, brutal, decided by will

KSBD fights end fast and turn on one decisive act. The current HP and Flame numbers lean toward ICON's longer tactical fights. Options to test: lower HP across the board, Declare (8.1) as the standard finisher, and making Exposed and Signatures the main way fights end.

## 9. Suggested next steps

1. Prototype the math: run a few mock fights (Tier I vs Tier I, Tier I vs Tier III, Tier V vs a Legend) in a spreadsheet to tune Flame gain, Guard and HP.
2. Write full ability lists, talents and masteries for the Disciplines (start with one per Path) and finish the Cutting and Sword Law trees.
3. Write a one-page quick-reference to test whether a turn really fits in under a minute.
