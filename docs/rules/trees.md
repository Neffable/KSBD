---
title: Trees and ladders
---

# Trees and ladders

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

Design decision: every martial art style is its own ability tree, and the full tree structure below is approved. Trees go only where they add depth, and stay small so turns stay fast. The structure borrows from Exalted Third Edition's martial arts (see [Exalted 3e martial arts](../dev/exalted-3e/martial-arts.md)): small closed trees, entered cheaply, funnelled through a Form, split into short branches that rejoin at a capstone. It avoids Ex3's Ability "forests" of 20–55 Charms with prerequisites that cross between lines.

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
- Buying nodes from **two colour trees** makes you a **vatra** (see the [Art Disciplines](disciplines.md#art)).

## Martial styles as trees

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
- **Lineage.** Styles pass from teacher to student, in the setting's "X ten Y" naming ("X, student of Y"). A student of a named lineage gets one free **lineage node**, a technique unique to that line and outside the normal tree. Meti's sword line is the obvious first example.

**Worked example: Cutting** (White Art swordsmanship; any Path; needs a blade)

| | Branch 1: *Division* (damage) | Branch 2: *Imperceptible Step* (movement) | Branch 3: *Severance* (control) |
| --- | --- | --- | --- |
| **Form** | *First Cut* stance: your Strikes ignore 1 Armor | | |
| Tier I | **Clean Line**: a Strike that hits deals +1 damage per Press you hit this turn | **Half-Step**: after a Press, move one band, ignoring Withdraw | **Cut the Thread**: gambit, 2 Flame, ends one stance or mark on the target |
| Tier II | **Through the Guard**: once a fight, Strike at Guard − 2 | **Afterimage**: interrupt, when missed, leave a shade behind and move one band away | **Sever Reach**: your Strikes reach Short |
| Tier III | **Divide the Many**: a Strike also hits a second foe at Close to the target, for half | **Between Moments**: once a round, act out of turn order after an ally | **Cut the Word**: gambit, the target is Sealed and can't use the Art |
| Tier IV | **Ten Thousand Lines**: on a crit, Strike again for free | **Imperceptible**: you can't be targeted by interrupts during your turn | **Sever Fate**: the target can't gain Flame until your next turn |
| Branch bonus to Form | Ignore 2 Armor | +2 Defense | Gambits cost 1 less |
| **Capstone** (Tier V) | **Bladeless Cut**: your Strikes reach any foe you can see, out to Extreme, with or without a sword | | |

**Second sketch: Sword Law** (the "God of Shapes" counterpart, built on force and form rather than division). Form *Law of Shape*: your Strikes push the target one band. Branches: *Weight* (raw damage and smashing foes into hazards), *Shape* (areas that break the scene's features), *Command* (forcing foes into your stance's rules, via Hatred and Pacified). Capstone: a strike that remakes the battlefield's terrain.

Other trees to write: *Hands and Feet* (unarmed), *49 Empty Palms* (defence and counters), plus a devil style and an angel style.
