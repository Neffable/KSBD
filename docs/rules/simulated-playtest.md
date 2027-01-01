---
title: Simulated playtest
---

# Simulated playtest

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

There's no table yet, so playtesting was done by simulation, in two rounds: round 1 with the first rules, and round 2 after the changes Ethan picked from it. Eight characters were built with the creator's rules at Tiers I, III and V and sent into the fifteen [sample encounters](compendium/encounters.md). Unlike the earlier [mock fights](playtest.md), which used a bare engine, these characters fight with their real Discipline abilities, tree nodes, Halo, Signatures, Declare, clashes of wills, interrupts and statuses, and the foes use the moves in their stat blocks. Three fights are written out below turn by turn, the way a table would play them; the rest were run thousands of times for win rates and for a count of how many choices a turn really offers.

The script is `tools/combat-sim/table.py` in the repository. `python3 tools/combat-sim/table.py log "<encounter>" <seed> templates` prints a fight like the ones below; `scale` and `variants` print the tables.

## The parties

Each character was built at Tier I with 12 XP, then climbed on paper to Tier III (24 XP) and Tier V (48 XP), buying what a player chasing that concept would buy. The Tier III and V builds are also used for Tiers II and IV, with that Tier's numbers.

**Templates** (the creator's starting templates, grown):

| Character | Build | Tier I | Tier V loadout |
| --- | --- | --- | --- |
| **Ithiel**, angel of the Thorn | Iron / Wall of Throne, Krayu Mat | Def 5, HP 22, Guard 5, Armor 2 | Judgment, Twin Soul Form, Petal Shield, Blossoming Fire, Aguray Mat, Ten Thousand Places, capstone *What They Would Wreak Upon Flesh* |
| **Mathra**, Maya-style cutter | Edge / Cutter, The Art of Cutting | Def 11, HP 13, Guard 3 | Draw and Cut, Through the Guard, both keystones and the *Bladeless Cut* capstone |
| **Gub**, Iron Monk brawler | Breath / Iron Monk, Pankrash Circle Fighting | Def 8, HP 17, Guard 3, Armor 2 | Bottle to the Head, Artless Strike, Mockery, Hundred Fists, The Beetle Cuts the Lion, capstone *Royalty Has No Steps* |
| **Seo**, White Hand sorcerer | Art / White Hand, [Words of the Art](art.md) (White) | Def 7, HP 15, Guard 3 | Blink Strike, Haste, Space Cut, *Distance Cut*, Pocket of Now, *Annihilation* |

Gub and Vorga were played here with the old Pankrash tree, before it was [rebuilt](playtest.md#the-still-centre). Nodes such as *Artless Strike* are no longer in the game.

Ithiel fights here with Krayu Mat as it was before its [December 2026 rebuild](playtest.md#the-true-form), so some of these nodes no longer exist.

**Custom builds** (one Discipline per Path that the templates don't use):

| Character | Build | Tier I | Tier V loadout |
| --- | --- | --- | --- |
| **Grest**, devil brawler | Iron / Belligerent Knight, Pattram Sword Hand | Def 5, HP 22, Guard 4, Armor 2 | Bloody Charge, Belligerent Oath, Cleave Bone, Sever Rock, Terrible Sight, Knight's Fury |
| **Nim**, goblin hunter | Edge / The Hunter (template), The Shadow Arts | Def 11, HP 13, Guard 4 | Hamstring, Paralysing Dose, Black Lotus, Four Knives, Pack, Wasp's Eye |
| **Ama**, cultivator | Breath / Halo-Bearer, Medicine Palm | Def 8, HP 16, Guard 4 | Wrong Meridian, Close the Channel, Still the Heart, Re-align, Vigor Wash, Flame Lance |
| **Ves**, sorcerer of Words | Art / Word-Smith, [Words of the Art](art.md) (Red-White) | Def 8, HP 15, Guard 3 | *PERISH*, BURN, *FALL*, *Unmake the Body*, *House of Mirrors*, BREAK |

Seo and Ves were rebuilt when the Art trees became [Words of the Art](art.md) (spells in italics). Ama's build changed when [Medicine Palm](styles.md#medicine-palm) was rebuilt around its oath. The battle logs further down were recorded with their old tree builds.

The HP above uses the current Path numbers (Iron 16, Breath and Art 12, Edge 10). The results and logs on this page were recorded before that change; [Path balance](playtest.md#path-balance) has what it did. They also use the Path mechanics from before [Iron, Edge and Breath got one each](playtest.md#one-mechanic-each-for-iron-edge-and-breath), and Breath's Guard is now 1 higher than shown.

**Words of the Art rerun** (2,000 fights per line, before → after the change; only lines that moved by 5 points or more):

| Party | Encounter | Tier | Difficulty | Win before | Win after |
| --- | --- | --- | --- | --- | --- |
| Templates | Raid on the Golden Pearl | II | Deadly | 76% | 64% |
| Templates | Fire over Hell 71 | III | Deadly | 73% | 66% |
| Templates | The vault of Ynamon | IV | Deadly | 56% | 38% |
| Custom | Praman Nand's daughters | I | Hard | 67% | 73% |
| Custom | Oscar's betrayal | II | Hard | 85% | 94% |
| Custom | Tea with Juggernaut Star | V | Deadly | 47% | 63% |

Seo (White) lost some power at Tiers II to IV: the White tree's always-on passives (*From Nowhere*'s Armor piercing, *First to Move*) have no match among the Words, which put their depth into spells instead. Ves (Red-White) gained some, mostly because the Word-Smith's Cut spells now add Will without spending it. Options per turn barely moved (about +0.3). The vault of Ynamon is still the harshest encounter.

**Art balance pass** (2,000 fights per line): within each colour, the weak spells got a reliable effect and the ones that auto-won got a roll or a once-a-fight limit (*Fold Aside*, *Paper Screen*, *The Long Second*). Space and Self deepened gained a small always-on edge to stand in for the old White passives. Templates moved back to Raid on the Golden Pearl 64%, Fire over Hell 71 71% and the vault of Ynamon 56%; the custom party's Tea with Juggernaut Star stayed at 63%.

**Martial style pass:** repeatable area Strikes now deal half damage to each foe (a general rule in Combat; *Cleaving Line*, *Empty Palm Vanquishes the Wicked*, *Whiskers Blown Off*, *Scatter the Field* and *Breaking Wave* say so), and *Adamant* no longer breaks the Armor cap. Across styles (`builds.py`, a party of four of one style, Deadly at Tier III / V): Pattram Sword Hand 76% / 84%, Ki Rata 68% / 89% and Head of John 73% / 78% led; Murderous Blade 41% / 46% trailed; the bare engine is 23% / 29%. The December 2026 pass (see [Round 3](#round-3-the-december-2026-rules)) closed most of that gap.

## How the simulation plays

- **Players**: each character follows a short priority list built from their sheet: use the Signature when Halo allows; rescue a fallen ally; use a support technique when it's worth an action; Strike once Flame covers Guard (or the target is Exposed), with the best technique on the list; otherwise a gambit from the loadout, then a Press. Declare (in round 2, go all in) when the hit chance is about 70% or better. Interrupts fire when they would help. It's a sensible player, not a perfect one.
- **The GM**: foes Press, then Strike once their Flame covers Guard, at a random character among the nearest. Their moves come from the stat block text: Poisoned on a Strike, reach, gambits, phase changes, Signatures when bloodied. Elites hold one interrupt a round, Legends one per player character, and they clash when they'd win.
- **Range bands** are one line: two creatures are at Close when they share a band. Most fights end as one scrum, so a Burst catches each other foe in it on a 50% roll.
- **Left out**: terrain features, illusions, traps, out-of-combat setups and once-a-story powers.
- **Check against the old engine**: with bare characters (no abilities, no Declare, no Scars) this script's results land within about 10 points of the [compendium's](compendium/encounters.md#results) on every encounter, so the foe side matches what was tuned before.

## Round 2: after the changes

Ethan picked four of the round 1 [proposals](#proposals), and they are now in the rules, with the outlier fixes and a foe retune:

- **One interrupt a round**, not one a turn. It comes back at the start of your turn.
- **Feint is the only gambit everyone has.** Disarm and Hook come with a Hooked weapon, Shove and Sweep with a Smashing one. Find the flaw and Silence are off the shared list (SILENCE is still a Word).
- **Declare is automatic**: wager all your Flame and the Strike is Declared. The only call left is whether to go all in or hold one Flame back.
- **Signatures at Halo 6** (body-flame). Using one at Halo 10 drops Halo to 5 instead of 0.
- **Outliers**: *Fold Away* costs 2 Flame (1 with its mastery). *SHATTER* divides its damage between the foes it catches. *Grit Teeth*'s mastery takes off Tier + 2, not twice Tier. Extra Strikes (*Ten Thousand Lines*, *Terrible Sight*) don't repeat first-Strike or per-Press riders. A Scar is once a session. *The Word Unresisted* commands only lower-Tier foes.
- **Foes fight a full party**: a quarter more HP (half more since), +Tier to attack rolls and +3 × Tier damage (2 × Tier since), all now printed in the stat blocks (see [Foes and encounters](foes.md#building-a-foe)).
- **Big powers need Halo 6**: capstones, and Tier IV actives that work once a fight or once a story, wait until body-flame (proposal 5, added after the first run of round 2).

The script plays the new rules the same way as before. A player goes all in when the hit looks about 70% likely and otherwise holds one Flame back, and uses the Signature as soon as Halo reaches 6, unless a plain Strike would finish the target or a big power is still unused (those come first, since the Signature drops Halo to 0). For Scars, a session is taken to be about two fights, so each character has an unused Scar in half of their fights.

### Battle log: Fire over Hell 71 (custom builds, Tier III, Deadly)

Praman Nand (a Legend with a turn for each character), Sweetie Pie and Honey Bunch. What to watch:

- **Round 1**: foes hurt now. Praman Nand's first Strike takes 18 off Grest, and his third leaves Ama at 3 HP.
- **All in or hold back**: Ves goes all in with *PERISH* (Declared, +3 damage). Grest and Nim hold one Flame back when the hit isn't likely. That's the whole Declare decision now.
- **Signatures come out**: Grest's comes out in round 2 and again in round 3 (Flame overflow refills his Halo), and Praman Nand clashes the second one. Nim's comes out in round 5.
- **Scars**: Grest takes his Scar in round 3 and still goes down. Ama spends 3 Flame to bring him back, and he falls again. Ves, on a Scar at 1 HP, finishes Praman Nand with a Declared *PERISH*.
- **Choices on a typical turn**: about 7 legal options (Press, Strike, Feint, three or four loadout techniques).

??? example "Full log (5 rounds)"

    ```text
    Positions: the party at band 0; Praman Nand at 3, Sweetie Pie at 2, Honey Bunch at 2.

    **Round 1**
      Grest (Belligerent Knight, HP 30/30, Flame 5, Halo 0)
        Grest swears a Belligerent Oath against Praman Nand.
        Grest Sprints.
      Praman Nand (HP 55/55, Flame 6)
        Praman Nand Presses Grest: 19 vs 5, hit. Flame 9; Guard now 5.
        Praman Nand Strikes Grest (wager 9, Grit Teeth −3): 5 vs 5, hit for 18.
          Grest takes 18 (12/30 HP).
      Nim (The Hunter, HP 21/21, Flame 4, Halo 0, Concealed)
        Nim marks Praman Nand as Quarry.
        Nim Sprints.
        Nim Strikes Praman Nand (wager 3): 11 vs 9, hit for 8.
          Praman Nand takes 8 (47/55 HP).
          Praman Nand is Poisoned.
      Sweetie Pie (HP 11/11, Flame 2)
        Sweetie Pie Presses Grest: 7 vs 5, hit. Flame 4; Guard now 5.
      Ama (Halo-Bearer, HP 26/26, Flame 4, Halo 1)
        Ama Rushes Sweetie Pie.
        Ama Presses Sweetie Pie: 15 vs 10, hit. Flame 7; Guard now 3.
        Ama Strikes Sweetie Pie (wager 6, crit): 20 vs 10, hit for 13.
          Sweetie Pie takes 13 (0/11 HP).
          ** Sweetie Pie is defeated. **
      Honey Bunch (HP 11/11, Flame 2)
        Honey Bunch Presses Grest: 14 vs 5, hit. Flame 4; Guard now 4.
        Honey Bunch Strikes Grest (wager 4, Ama Shelter in Light halves it): 11 vs 5, hit for 6.
          Grest takes 6 (6/30 HP).
          Grest is Immobile.
      Ves (Word-Smith, HP 23/23 +1 vigor, Flame 5, Halo 0, Will 2)
        Ves Presses Honey Bunch: 22 vs 10, hit. Flame 8; Guard now 3.
        Ves uses PERISH on Honey Bunch (wager 8, crit, Declared, Will 2): 25 vs 10, hit for 19.
          Honey Bunch takes 19 (0/11 HP).
          ** Honey Bunch is defeated. **
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (46/55 HP).
      Praman Nand (HP 46/55, Flame 2, Poisoned)
        Praman Nand Presses Grest: 7 vs 5, hit. Flame 4; Guard now 5.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (45/55 HP).
      Praman Nand (HP 45/55, Flame 6, Poisoned)
        Praman Nand Presses Ama: 22 vs 8, hit. Flame 9; Guard now 5.
        Praman Nand Strikes Ama (wager 9): 15 vs 8, hit for 23.
          Ama takes 23 (3/26 HP).
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (44/55 HP).
      Praman Nand (HP 44/55, Flame 2, Poisoned)
        Praman Nand Presses Nim: 15 vs 11, hit. Flame 5; Guard now 5.
        Praman Nand Strikes Nim (wager 5): 10 vs 11, miss. Flame 4.

    **Round 2**
      Grest (Belligerent Knight, HP 6/30 +1 vigor, Flame 10, Halo 7, Immobile)
        ** Grest burns golden: Signature! **
        Grest uses Heaven-Reaching Blow on Praman Nand (wager 9): 7 vs 9, miss. Flame 9.
        Grest Presses Praman Nand: 21 vs 9, hit. Flame 10; Guard now 6.
      Praman Nand shrugs off Poisoned.
      Praman Nand (HP 44/55, Flame 5)
        Praman Nand Presses Nim: 6 vs 11, miss. Flame 6.
        Praman Nand Strikes Nim (wager 6): 6 vs 11, miss. Flame 5.
      Nim (The Hunter, HP 21/21 +1 vigor, Flame 3, Halo 2, Concealed)
        Nim Presses Praman Nand: 15 vs 9, hit. Flame 7; Guard now 5.
        Nim Strikes Praman Nand (wager 6, crit): 20 vs 9, hit for 11.
          Praman Nand takes 11 (33/55 HP).
          Praman Nand is Poisoned.
      Ama (Halo-Bearer, HP 3/26, Flame 2, Halo 3)
        Ama uses Healing Press on Ama (vigor).
        Ama: Vigor Wash, +3 vigor to allies within Medium.
      Ves (Word-Smith, HP 23/23 +1 vigor, Flame 2, Halo 1, Will 6)
        Ves Presses Praman Nand: 4 vs 9, miss. Flame 3.
        Ves uses FALL (3 Flame) on Praman Nand: 30 vs 9, hit.
          Praman Nand is Prone.
          Praman Nand is Dazed.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (32/55 HP).
      Praman Nand (HP 32/55, Flame 6, Dazed, Poisoned)
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (31/55 HP).
      Praman Nand (HP 31/55, Flame 8, Poisoned)
        Praman Nand Strikes Ama (wager 8): 5 vs 8, miss. Flame 7.
        Praman Nand Presses Ama: 21 vs 8, hit. Flame 10; Guard now 5.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (30/55 HP).
      Praman Nand (HP 30/55, Flame 10, Poisoned)
        Praman Nand Presses Grest: 6 vs 5, hit. Flame 10; Guard now 4.

    **Round 3**
      Grest (Belligerent Knight, HP 6/30 +5 vigor, Flame 10, Halo 6)
        ** Grest burns golden: Signature! **
        Grest uses Heaven-Reaching Blow on Praman Nand (wager 9).
        Praman Nand clashes: 13 (Flame 10 + Tier 3) against 12. Praman Nand wins.
          5 soaked by vigor.
          Grest takes 8 (0/30 HP).
          Grest takes a Scar instead of falling: 1 HP.
        Grest Presses Praman Nand: 20 vs 9, hit. Flame 4; Guard now 6.
      Praman Nand shrugs off Poisoned.
      Praman Nand (HP 30/55, Flame 2)
        Praman Nand Presses Grest: 17 vs 5, hit. Flame 5; Guard now 3.
        Praman Nand Strikes Grest (wager 5, crit, Grit Teeth −3, Ama Shelter in Light halves it): 21 vs 5, hit for 9.
          Grest takes 9 (0/30 HP).
          ** Grest is defeated (a Wound). **
      Nim (The Hunter, HP 21/21 +5 vigor, Flame 4, Halo 4, Concealed)
        Nim Presses Praman Nand: 17 vs 9, hit. Flame 8; Guard now 5.
        Nim Strikes Praman Nand (wager 7): 15 vs 9, hit for 9.
          Praman Nand takes 9 (21/55 HP).
        Praman Nand changes phase (bloodied): statuses cleared.
          Praman Nand is Poisoned.
      Ama (Halo-Bearer, HP 3/26 +6 vigor, Flame 3, Halo 3)
        Ama spends 3 Flame to bring Grest back (7 HP).
        Ama uses Healing Press on Grest (vigor).
      Ves (Word-Smith, HP 23/23 +1 vigor, Flame 2, Halo 2, Will 2)
        Ves Presses Praman Nand: 17 vs 9, hit. Flame 5; Guard now 6.
        Ves uses FALL (3 Flame) on Praman Nand: 28 vs 9, hit.
          Praman Nand is Prone.
          Praman Nand is Dazed.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (20/55 HP).
      Praman Nand (HP 20/55, Flame 2, Dazed, Poisoned)
        Praman Nand Presses Ama: 19 vs 8, hit. Flame 5; Guard now 4.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (19/55 HP).
      Praman Nand (HP 19/55, Flame 7, Poisoned)
        ** Praman Nand uses its Signature: Signature, Fire Over the Crowd **
        Praman Nand uses Signature on Nim (wager 7): 5 vs 11, miss. Flame 7.
        Praman Nand uses Signature on Ves (wager 7): 19 vs 8, hit for 21.
          1 soaked by vigor.
          Ves takes 20 (3/23 HP).
        Praman Nand Presses Nim: 13 vs 11, hit. Flame 2; Guard now 4.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (18/55 HP).
      Praman Nand (HP 18/55, Flame 4, Poisoned)
        Praman Nand Presses Grest: 5 vs 5, hit. Flame 6; Guard now 5.
        Praman Nand Strikes Grest (wager 6): 17 vs 5, hit for 18.
          4 soaked by vigor.
          Grest takes 14 (0/30 HP).
          ** Grest is defeated (a Wound). **

    **Round 4**
      Nim (The Hunter, HP 21/21 +5 vigor, Flame 4, Halo 5, Concealed)
        Nim uses Paralysing Dose (2 Flame) on Praman Nand: 14 vs 9, hit.
          Praman Nand is Stunned.
        Nim Presses Praman Nand: 18 vs 9, hit. Flame 6; Guard now 5.
      Praman Nand shrugs off Stunned.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (17/55 HP).
      Praman Nand (HP 17/55, Flame 2, Poisoned)
        Praman Nand Presses Ama: 11 vs 8, hit. Flame 4; Guard now 3.
        Praman Nand Strikes Ama (wager 4): 17 vs 8, hit for 18.
          6 soaked by vigor.
          Ama takes 12 (0/26 HP).
          ** Ama is defeated (a Wound). **
      Ves (Word-Smith, HP 3/23, Flame 4, Halo 3, Will 2)
        Ves uses FALL (3 Flame) on Praman Nand: 28 vs 9, hit.
          Praman Nand is Prone.
          Praman Nand is Dazed.
        Ves Presses Praman Nand: 13 vs 9, hit. Flame 3; Guard now 4.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (16/55 HP).
      Praman Nand (HP 16/55, Flame 2, Dazed, Poisoned)
        Praman Nand Presses Nim: 8 vs 11, miss. Flame 3.
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (15/55 HP).
      Praman Nand (HP 15/55, Flame 5, Poisoned)
        Praman Nand Presses Nim: 6 vs 11, miss. Flame 6.
        Praman Nand Strikes Nim (wager 6).
        Nim clashes: 9 (Flame 6 + Tier 3) against 9. Nim wins.
          Praman Nand takes 8 (7/55 HP).
      Praman Nand is Poisoned: 1 damage.
          Praman Nand takes 1 (6/55 HP).
      Praman Nand (HP 6/55, Flame 2, Poisoned)
        Praman Nand Presses Nim: 9 vs 11, miss. Flame 3.

    **Round 5**
      Nim (The Hunter, HP 21/21 +5 vigor, Flame 2, Halo 7, Concealed)
        ** Nim burns golden: Signature! **
        The Empty One Watches: Nim vanishes from the fight.
      Praman Nand shrugs off Poisoned.
      Praman Nand (HP 6/55, Flame 5)
        Praman Nand Presses Ves: 11 vs 8, hit. Flame 7; Guard now 4.
        Praman Nand Strikes Ves (wager 7): 8 vs 8, hit for 21.
          Ves takes 21 (0/23 HP).
          Ves takes a Scar instead of falling: 1 HP.
      Ves (Word-Smith, HP 1/23, Flame 5, Halo 4, Will 2)
        Ves Presses Praman Nand: 13 vs 9, hit. Flame 7; Guard now 3.
        Ves uses PERISH on Praman Nand (wager 7, Declared, Will 2): 12 vs 9, hit for 14.
          Praman Nand takes 14 (0/55 HP).
          ** Praman Nand is defeated. **
    ```

### Results at scale

Each cell is 400 fights under the current rules: how often the party won, average rounds, and the party's HP left at the end.

| Encounter | Tier | Budget | Templates | Custom builds |
| --- | --- | --- | --- | --- |
| Toll on the Broken Bridge | I | Standard | 100%, 3.4r, 71% | 100%, 3.0r, 75% |
| Night in the Hollows | I | Hard | 100%, 5.0r, 46% | 98%, 4.1r, 50% |
| Praman Nand's daughters | I | Hard | 82%, 6.9r, 21% | 65%, 5.1r, 22% |
| Devils' night out | II | Standard | 100%, 3.0r, 80% | 100%, 2.8r, 83% |
| Oscar's betrayal | II | Hard | 98%, 5.2r, 37% | 87%, 4.4r, 33% |
| Raid on the Golden Pearl | II | Deadly | 78%, 5.6r, 19% | 48%, 3.9r, 16% |
| The Prison of Air | III | Standard | 100%, 2.4r, 73% | 100%, 2.4r, 81% |
| The Pursuers catch up | III | Hard | 83%, 4.6r, 20% | 62%, 4.7r, 20% |
| Fire over Hell 71 | III | Deadly | 68%, 4.4r, 14% | 54%, 4.0r, 15% |
| Thorn on the King's Road | IV | Standard | 100%, 3.0r, 77% | 100%, 3.4r, 83% |
| The satrap's court | IV | Hard | 94%, 4.5r, 39% | 90%, 5.0r, 44% |
| The vault of Ynamon | IV | Deadly | 48%, 4.6r, 7% | 20%, 4.7r, 6% |
| Audience with the Court | V | Standard | 100%, 2.5r, 67% | 99%, 3.3r, 60% |
| The Republic's last guard | V | Hard | 100%, 3.0r, 62% | 100%, 3.7r, 72% |
| Tea with Juggernaut Star | V | Deadly | 48%, 2.6r, 15% | 46%, 3.5r, 14% |

**What this says**: Standard fights are still won every time, in 2.4 to 3.4 rounds. Hard fights land at 62 to 100% (templates 93% on average, custom builds 84%) and Deadly fights at 20 to 78% (templates 61%, custom builds 42%), mostly in 4 to 5 rounds. Tier V fights now last 2.5 to 3.7 rounds. That's the target, with three exceptions listed under [what still feels off](#what-still-feels-off).

### How many choices a turn involves now

| Per turn, round 1 rules → now | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Legal options on your turn | 5.3 → **4.2** | 11.2 → **7.0** | 15.3 → **9.2** |
| ...shared gambits you can afford | 1.7 → 0.6 | 5.3 → 1.0 | 6.9 → 1.0 |
| ...loadout techniques you can afford | 1.6 | 3.3 | 5.5 |
| Rules events on your turn | 1.0 | 1.4 | 1.8 |
| Characters with an interrupt ready, per enemy Strike | 1.5 → 1.3 | 2.0 → 1.6 | 2.1 → 1.6 |
| Signatures per fight, whole party | 0 → 0.4 | 0.05 → 0.5 | 0.07 → 0.7 |
| Strikes that go all in (Declared) | 33% → 52% | 41% → 44% | 26% → 35% |

- **A Tier V turn went from about 15 options to about 9.** Almost all of the cut is the shared gambits. What's left is Press, Strike, Feint and the six-slot loadout.
- **All in is more common at Tier I** because a character whose Flame only just covers Guard has to wager all of it. That's a forced Declare, not a decision.
- **Signatures now happen**: 0.4 to 1.3 a fight for most parties. The custom party gets the most (its Halo-Bearer and Belligerent Knight feed Halo). The Tier V templates now spend their Halo 6 on capstones first, so their Signatures are rare again (0.07 a fight).

### What each change did

Hard and Deadly win rates, with one old rule put back at a time (400 fights for each encounter):

| Rules | Templates, Hard | Templates, Deadly | Custom, Hard | Custom, Deadly | Rounds, Hard / Deadly |
| --- | --- | --- | --- | --- | --- |
| **Current rules** | **93%** | **61%** | **84%** | **42%** | **4.7 / 4.2** |
| Old: one interrupt every turn | 94% | 64% | 90% | 65% | 4.6 / 4.2 |
| Old: Signature at Halo 10 | 92% | 61% | 83% | 39% | 4.7 / 4.1 |
| Old: seven shared gambits | 92% | 57% | 84% | 40% | 4.7 / 4.2 |
| Old: Declare is a choice | 92% | 62% | 80% | 40% | 4.8 / 4.1 |
| Old: outliers unfixed | 97% | 68% | 84% | 46% | 4.5 / 4.0 |
| No Halo gate on big powers | 93% | 70% | 84% | 42% | 4.6 / 4.1 |
| Old: a Scar every fight | 99% | 81% | 93% | 65% | 4.5 / 4.3 |
| Old: foes as in their stat blocks | 100% | 100% | 100% | 100% | 3.6 / 3.2 |
| All of round 1's rules | 100% | 100% | 100% | 100% | 3.5 / 2.9 |
| No Scars at all | 83% | 37% | 70% | 20% | 4.7 / 3.7 |
| GM focuses the most hurt character | 85% | 54% | 78% | 38% | 5.0 / 4.5 |

- **The foe retune does the heavy lifting.** Without it, nothing else moves the win rates off 100%.
- **One interrupt a round** matters most for the custom party (Deadly 65% to 42%): *Grit Teeth* and *Shelter in Light* used to fire in every enemy turn.
- **Scars are now the biggest single dial.** A Scar every fight would put Deadly back at 65 to 81%; no Scars drops it to 20 to 37%. Once a session sits in between, and where exactly depends on how many fights a session has.
- **Feint only, automatic Declare and Halo 6 barely move win rates** (within 4 points). They are speed changes: they cut options and make Signatures happen.
- **The Halo gate** only changes Tier V for the templates, where it matters: their fights go from 1.3 to 1.9 rounds to 2.5 to 3.0, and *Tea with Juggernaut Star* from 84% to 48%. Without the gate, their Deadly average is 70%; with it, 61%.

### What still feels off

- **Tier V is still the shortest Tier**: 2.5 to 3.7 rounds, against 4 to 5 below it. The Halo gate moved the capstones to round 2, which is where most of them now land.
- **The vault of Ynamon** is the hardest Deadly fight: 48% for the templates and 20% for the custom builds. It may want one fewer foe.
- **Praman Nand's daughters** (Tier I, Hard) runs long, 5 to 7 rounds: two Defense 10 skirmishers are hard to hit at Tier I.
- **Scars once a session** make a fight's danger depend on where it falls in the session. A table should watch this one; a fixed number of Scars per story is the other option.
- **From round 1**: proposals 9 (a floor on Guard) and 10 (statuses on Legends) were tested in [Round 3](#round-3-the-december-2026-rules): 10 is now a rule, 9 was dropped. The [rules gaps](#rules-gaps-and-unclear-wording) below are still open.

## Round 3: the December 2026 rules

The table script (`table.py`) had fallen behind the rules. It now plays:

- **Clashes as Combat has them**: declared before the attack roll, the clasher bids just enough Flame to win (ties go to the clasher), and the counter-Strike deals the winning margin + damage bonus − Armor, only if the attacker is within the clasher's reach. Foes clash 85% of the times they can, as in play mode.
- **Rush** with its +1 boon and Overextended (−2 Defense until your next turn), for characters and foes.
- **Guard Up, Gather, Aim and Ready.** A character with an action and nothing better to do takes Guard Up when a foe can reach them, otherwise Gather. A ranged character with Flame to spare and a hard shot Aims. Ready is set when a Sprint still leaves the target out of reach.
- **Cover and Difficult ground** as knobs, since the script's single line of bands has no terrain: light or heavy cover for ranged characters, and a Difficult band where the foes start.
- **Halo cooling**: half of all fights are a session's second fight, where Halo starts at the last fight's Halo − 2, capped at 5. Foes of a lower Tier are **shaken** by Halo 6+.
- **Tiered node costs** don't change the builds: at node = Tier + 2 XP the templates' trees cost 25–37 XP at Tier III and 71–88 XP at Tier V, inside the usual 62 and 150 XP with room for Discipline abilities.

**Results** (`table.py variants`, 400 fights per encounter; Hard and Deadly are averages over the five Tiers):

| Rules | Templates, Hard | Templates, Deadly | Custom, Hard | Custom, Deadly |
| --- | --- | --- | --- | --- |
| Before this update | 90% | 58% | 84% | 44% |
| **Now** | **90%** | **59%** | **84%** | **44%** |
| Clash bids the whole pool (old) | 90% | 60% | 83% | 49% |
| No Rush trade-off | 91% | 62% | 87% | 44% |
| No Guard Up, Gather, Ready or Aim | 90% | 60% | 83% | 45% |
| No Halo carried between fights | 90% | 59% | 82% | 41% |
| Ranged foes in heavy cover | 90% | 58% | 83% | 44% |
| Difficult: Sprint to leave (now) | 88% | 57% | 85% | 42% |
| Difficult: Sprint to enter (old) | 87% | 50% | 81% | 40% |

- **The whole update is close to balance-neutral**: averages moved by a point or less. Underneath, the pieces pull against each other. The margin clash makes clashes more common (0.5 to 0.7 a fight, since bidding only what wins is cheap) but counters weaker, which cost the custom party 5 points of Deadly. Rush's Overextended costs 1 to 3 points. Carried Halo gives back 1 to 3, most at Tier V where Signatures need it.
- **The new basic actions are rare**, as intended for fallbacks: Guard Up comes up about once in 75 turns, Aim once in 130, Gather once in 220 (a Press and a Strike are nearly always better). **Ready never fired** in the script, since foes close the distance themselves on one line of bands; on a real map with distance it will matter more.
- **Difficult ground**: moving it from entering to leaving made it much kinder to the side that attacks into it (Deadly 50% → 57% for the templates).
- **Cover** only touches the few ranged foes, so it barely moves the totals here.

**Proposals 9 and 10 from round 1:**

- **A floor on Guard against Presses: dropped.** Only 3% of the party's Strikes on a Pressed foe came at Guard 0 or below, and 7% below the foe's Tier. A floor of 1 or of the Tier changed no win rate by more than a point. It would be one more rule to remember for nothing.
- **A status window on Legends: adopted.** A Legend can still clear one status a round, but not one put on it since its last turn ([Foes](foes.md)). It helps the custom party's status builds by 2 to 3 points in Deadly fights (Tier III 48% → 50%, Tier IV 22% → 25%) and leaves the templates unchanged.

### Foe Halo

Elites and Legends now build Halo like characters ([Foes](foes.md#building-a-foe)): their Signature is ready at Halo 6 or when bloodied, whichever comes first, and at Halo 6+ they shake lower-Tier characters. `table.py` plays this by default (`foe_halo`); `foe_halo=False` is the old rule. 400 fights per encounter; Hard and Deadly are averages over the five Tiers:

| Rules | Templates, Hard | Templates, Deadly | Custom, Hard | Custom, Deadly |
| --- | --- | --- | --- | --- |
| Foes don't build Halo (old) | 90% | 60% | 84% | 44% |
| **Elites and Legends build Halo (now)** | **90%** | **57%** | **84%** | **44%** |
| Proposal, not adopted: Halo 6+ counts one Tier higher for Scale | 89% | 45% | 86% | 46% |

- **Foe Halo is close to neutral.** No encounter moves more than 5 points (Fire over Hell 71, templates, 69% → 64%). In 25 to 80% of the Hard and Deadly fights with an elite or Legend, the foe now uses its Signature at Halo 6+, which can come before it is bloodied.
- **Shaking now cuts both ways.** It only fires against a higher-Tier foe: in Raid on the Golden Pearl (KILL BOSS, a Tier III elite, against Tier II characters), the template party is shaken about three times a fight. Win rates there didn't move.
- **Halo 6+ as one Tier higher** swings much harder, and both ways at once, since foes would get it too. Deadly fights for the templates drop 12 points (the vault of Ynamon 54% → 33%, Fire over Hell 71 64% → 47%) while the custom party, which reaches Halo 6 sooner, gains up to 6 at Tier V.
- **Play mode, solo, Oscar's betrayal**: Oscar (a Tier II elite) now reaches Halo 6 against Tier I heroes and shakes them, and his *Betrayal* comes earlier. Over 120 all-AI solo fights per hero, the six heroes average 32% before and 30% after, inside the noise (Gub 36% → 40%, Vorga 28% → 25%, Ithiel 48% → 44%, Mathra 19% → 14%, Seo 2% → 4%, Nix 58% → 51%).

### Clash stand-offs

A tie in a clash of wills no longer goes to the clasher: it cancels the Strike, but only a higher total earns a counter-Strike ([Combat](combat.md#clash-of-wills)). In `table.py` the clasher bids enough to tie, or one more when it can afford it, the attacker is in reach and the counter would get past Armor. 400 fights per encounter; Hard and Deadly are averages over the five Tiers:

| Rules | Templates, Hard | Templates, Deadly | Custom, Hard | Custom, Deadly |
| --- | --- | --- | --- | --- |
| Ties go to the clasher (old) | 90% | 58% | 84% | 44% |
| **A tie blocks with no counter (now)** | **90%** | **58%** | **84%** | **44%** |

- **Balance-neutral.** No encounter moves more than 2 points, and clashes stay at 0.6 to 0.7 a fight. About a third of clashes in the Hard and Deadly fights end in a stand-off, mostly when the clasher can't spare the extra Flame.
- **What changes is the choice.** Before, the cheapest bid that stopped the Strike also countered for the damage bonus − Armor. Now the clasher decides whether the counter is worth one more Flame.

### Relics

`relics.py` gives one character (the Iron one) a relic with every power up to the party's Tier awake, beside three bare characters, and compares it with the same party carrying a plain relic weapon (+1 damage). For scale, one character of a full style build adds 4 to 13 points. Cells are Tier III / Tier V mean changes across the three test fights (2,000 fights each).

| Relic | Change | Relic | Change |
| --- | --- | --- | --- |
| A devil-bound chain | +15 (was +18) | A gourd that is never empty | +7 |
| A crown of grave-iron | +13 | A broken heirloom blade | +6 |
| A fan of red paper | +12 | A shard of the listening skull | +3 |
| A plain jian with a long name | +11 | Iron begging bowl, Root Knight's halo-ring, Holy Ledger, chain-blade of the Count | +2 |
| A Gun Witch's pair | +9 | Tower shield, Thorn-plate, coin, pistol, needle, gang coat | 0 |
| An iron feather nail, a Universal War standard | +8 | Signet ring, Everflame lamp, teacher's staff, veil | −1 to −4 |

- **Nothing runs away.** The great relics sit at or under a style build, as a relic's four to eight powers should.
- **The devil-bound chain** was the outlier: *Loosen a Needle* is a free Sweep with Flame that isn't yours, and *Pull Every Needle* made it twice a fight at full damage. As a repeatable area, the two Sweeps now deal half damage each (the Combat rule for areas). The first Sweep is most of its value; its Debt cost, which the script ignores, is the price.
- **The broken heirloom blade** looked like an outlier (+26) until the script let the target choose, as *Maybe Cut* says: a sensible GM takes Exposed over the damage again. With that, +6.
- **Relics at 0 or below** are ones whose value the script can't see: support, statuses that last one turn against a Legend with a turn per character, devils-only riders, Debt and fields. Six relics (the lantern, mirror, chalk, pen, bell and comb) are left out for the same reason.
- **Materials**: Devil-bound +3, War-relic +1 (no fights here have a higher-Tier foe). **Angel-stuff** was +17 when every foe is a devil, more than a whole style build for a free trait. Its trait is now **+1 boon on Presses against devils** (+5).
- **Attunement cost** (Ethan's call): each relic beyond the first costs 1 starting Flame. A character carrying the heirloom blade and the feather nail went from +17 to +16: the cost is felt, but a second relic is still clearly worth carrying.

### Solo (play mode)

All six quick-start heroes, 60 all-AI solo fights per encounter (300 each), with the play app's rules as they stand now:

| Hero | Alley | Bridge | Hollows | Praman | Oscar |
| --- | --- | --- | --- | --- | --- |
| Gub (monk) | 100% | 85% | 98% | 100% | 32% |
| Vorga (boss) | 100% | 85% | 90% | 87% | 35% |
| Ithiel (angel) | 100% | 73% | 80% | 95% | 40% |
| Mathra (cutter) | 97% | 77% | 93% | 98% | 13% |
| Seo (White Hand) | 100% | 82% | 97% | 88% | 2% |
| Nix (hunter) | 100% | 88% | 98% | 100% | 67% |

Gub no longer wins every solo fight: since the margin clash and the other December changes, he wins Oscar's betrayal a third of the time, in the middle of the pack. Nothing needs cutting. The spread that's left is in Oscar's betrayal: Nix wins two in three, Seo almost never, Mathra one in eight.

**Foes at full HP (December 2026).** Foes used to lose the half more HP every foe has when they fought a lone hero, and an elite lost another quarter. Ethan ruled that only a Legend's HP goes by the size of the party. Here are 40 solo fights each with the rules as they stand now (damage dice, no roll to Press), and in brackets the same fights with the old solo HP:

| Hero | Alley | Bridge | Hollows | Praman | Oscar |
| --- | --- | --- | --- | --- | --- |
| Gub (monk) | 100% | 43% (75%) | 100% | 100% | 98% (100%) |
| Vorga (boss) | 100% | 100% | 100% | 100% | 100% |
| Ithiel (angel) | 100% | 100% | 100% | 100% | 33% (98%) |
| Mathra (cutter) | 100% | 88% (98%) | 100% | 100% | 23% (60%) |
| Seo (White Hand) | 100% | 100% | 100% | 98% (100%) | 0% (13%) |
| Nix (hunter) | 100% | 98% (100%) | 100% | 100% | 28% (70%) |

Only the two hardest fights change. The bridge goes from 96% won to 88% on average, and Oscar's betrayal, where the foe is an elite, from 74% to 47%.

**A flat bonus for a Lone Hero (December 2026).** A hero alone gets +6 max HP and +4 starting Flame, where they had half again their max HP and +2 Flame ([why](playtest.md#the-lone-heros-bonus)). Here are 40 solo fights each, with the old bonus in brackets. The alley, the Hollows and Praman stay near 100%, except that Nix wins 88% against Praman.

| Hero | Bridge | Oscar | The Prison of Air (Tier III) |
| --- | --- | --- | --- |
| Gub (monk) | 88% (85%) | 100% (95%) | 100% (100%) |
| Vorga (boss) | 100% (100%) | 65% (73%) | 65% (70%) |
| Ithiel (angel) | 100% (100%) | 80% (78%) | 65% (98%) |
| Mathra (cutter) | 90% (88%) | 10% (5%) | 65% (50%) |
| Seo (White Hand) | 98% (98%) | 0% (0%) | 90% (55%) |
| Nix (hunter) | 85% (83%) | 25% (20%) | 100% (95%) |

Ithiel at Tier III lost the most: half again was worth 17 HP to them there. Solo runs of the arena are no harder. The first boss falls in 84% of runs (96 runs each way; 81% with the old bonus), and the second in 17 of 24 (23 of 36). Later rounds, where a hero has more HP and the flat bonus is worth less, haven't been tested.

### The arena

Whole runs of the [play mode's arena](play.md), with the computer playing both sides and buying the upgrades. Heroes start as Tier I templates. They earned 4 XP a battle and 5 for a boss in these runs; a battle now pays 3, so they meet the first boss at Tier I and climb later than they did here. These runs use the rules where a Press never rolls and foes have half more HP. It's 12 runs a row for parties, so read those numbers as rough. The solo row is 146 runs, averaged over the six heroes. A player who picks their own upgrades and saves their Flame for the boss should get further.

| Party | Runs | Beat the first boss | Beat the second | Beat the third |
| --- | --- | --- | --- | --- |
| Solo (Lone Hero) | 146 | 92% | 74% | 61% |
| Two heroes | 12 | 75% | 42% | 25% |
| Three heroes | 12 | 100% | 83% | 58% |
| Four heroes | 12 | 100% | 83% | 42% |

Since foes keep their full HP against a lone hero, solo runs end sooner. In 36 new solo runs, 92% beat the first boss, 58% the second and 44% the third. With the old solo HP and the same damage dice it was 97, 77 and 66%.

**Since the gates, trophies and Solomon David** (December 2026), with the same computer players and today's rules. The computer takes the first trophy on offer and never awakens more of its powers. These are 24 to 36 solo runs a row, and 8 for the parties, so read them as rough.

| Runs | Beat the first boss | Beat the second | Beat the third | Reached Solomon David |
| --- | --- | --- | --- | --- |
| Solo, before the change (36) | 89% | 83% | 56% | 14% reached round 6 |
| Solo, always the plain gate (24) | 96% | 75% | 67% | 38% |
| Solo, a coin for each gate (24) | 75% | 67% | 38% | 8% |
| Solo, always the harder gate (24) | 58% | 33% | 17% | none |
| Four heroes, before the change (8) | 100% | 63% | 63% | not tested |
| Four heroes, always the plain gate (8) | 100% | 100% | 88% | not tested |

The harder gate is a gamble. It's for when a hero is fresh, not for every battle.

**The Ring of Power, rebuilt** (January 2027). [Solomon David](compendium/legends.md#solomon-david) is now the same for every party. These are rested heroes as they'd be after 25 battles, with their XP spent, trophies taken and a better weapon bought, and the computer playing both sides. It always refused his offer, to see what came next. The rows come from 12 to 60 fights each, so read them as rough.

| Who fights him | Drew blood at Tier III | Then beat him | Drew blood at Tier IV | Then beat him |
| --- | --- | --- | --- | --- |
| Gub, alone | 96% | 13% | 100% | 33% |
| Vorga, alone | 75% | none | 33% | none |
| Ithiel, alone | 55% | none | 67% | none |
| Mathra, alone | 35% | none | 42% | 25% |
| Nix, alone | 30% | none | 33% | none |
| Seo, alone | none | none | none | none |
| Four heroes | 55% | none | 75% | none |

*Then beat him* is out of all the fights, not only those with blood. Gub does best because the Turn sends Solomon's own blows back at him. Seo leans on one big attack a turn, which *So Say I* answers, and the computer never saves enough Flame for a clash of wills.

**Swarm fights** (December 2026). Once a round a lone hero meets three or four ragged foes in place of a usual battle. They were tuned so that a run is as hard as it was. These are solo runs, always through the plain gate:

| Solo runs | Beat the first boss | Beat the second | Beat the third | Beat the fifth (48 runs each) |
| --- | --- | --- | --- | --- |
| Without swarms (168) | 98% | 88% | 66% | 35% |
| With swarms (108) | 98% | 93% | 70% | 38% |

The gaps are within what luck gives in this many runs. A swarm takes about one round longer than a usual battle: 4.8 rounds against 3.7. In the first try the ragged foes had a third of the usual HP and half the damage bonus, and attacked twice a turn. The hero won, but with half their HP gone where a usual battle cost a twentieth, because every foe left standing gets a turn. So now most fall to one good Strike, and they make one attack a turn.

**Guilders and the shop** (December 2026). Solo runs through the plain gate, 24 each way, stopped after the third boss. With the shop, the computer spends its guilders before every battle on items it knows how to use.

| Solo runs | Beat the first boss | Beat the second | Beat the third |
| --- | --- | --- | --- |
| Without the shop (24) | 96% | 92% | 71% |
| With the shop (24) | 100% | 92% | 83% |

It helps a little, but a gap this size could be luck in so few runs. Parties of four beat the second boss in 12 of 12 runs with the shop, and 11 of 12 without. A battle took between 3 and 5 rounds on average, so most wins earn some of the bonus for speed.

**Doom** (January 2027). Every battle with Ki Rata adds 5% to the chance of an extra elite, which goes back to 0 when one comes. These are 36 solo runs a row up to the third boss, always through the plain gate, from before guilders and the shop. In the second row every battle counts as one with Ki Rata, but the heroes keep their own styles, so it shows the price without what Ki Rata gives for it.

| Solo runs | Beat the first boss | Beat the second | Beat the third |
| --- | --- | --- | --- |
| No Doom | 100% | 81% | 64% |
| Ki Rata in every battle | 81% | 39% | 25% |

An elite came about once every six battles, and a lone hero won 35 of those 58. A Tier I party of four won 11 of 12 with a Tier II elite sent into the fourth battle, for about two Wounds each time. A hero who fights in another Form when Doom is high does better than this.

Solo depends a lot on the hero. Vorga (the Boss) and Gub (the monk) beat the third boss in nine runs out of ten or more, Mathra (the cutter) in a little under half, and Seo (White Hand) in 1 run of 40.

The foe budget starts at one point a hero, less than that in the first two battles of a round and more in the last two, and each round adds half a point for a party of four. Three changes came out of earlier runs, under the older rules. With a bigger boss budget, a party of four lost to the first boss six times in ten. A pair lost to it about half the time while it brought a mob along, so in round 1 a pair now meets the boss alone. A Lone Hero, on the other hand, needed the budget to grow much faster than their share of a party's. Solo waves were all single mobs at first, because one point buys one foe and the roller leaned towards mobs. Now a lone hero meets mobs and single fighters in turn, and a mob with someone beside it in the fourth battle. That made the first round a little harder. From round 8 the budget climbs faster still, because heroes are near Tier V by then.

**One plain light weapon** (December 2026). Heroes no longer bring their own weapons, shields and relics. Solo runs through the plain gate, stopped after the third boss, all six quick-start heroes in turn. In the last row the computer buys the biggest weapon of its hero's kind first, then one-use items.

| Solo runs | Beat the first boss | Beat the second | Beat the third |
| --- | --- | --- | --- |
| Their own gear, without the shop (24) | 96% | 79% | 71% |
| A plain light weapon, without the shop (36) | 97% | 81% | 58% |
| A plain light weapon, with the shop (36) | 97% | 86% | 75% |

So the early battles are no harder, and the shop makes up for the later ones. Fighting unarmed isn't ahead: with the shop, Gub and Mathra each beat the third boss in nearly every run. Four heroes beat the second boss in 11 of 12 runs, against 12 of 12 with their own gear.

### Rests and Wounds

`adventure.py` links fights into an adventure: Standard, Hard, Standard, a long rest, then Standard, Hard and Deadly. HP, Wounds, Halo and Scars carry from fight to fight. Each row is 1,500 adventures: both parties at all five Tiers. The old rules cleared every Wound at any long rest. The fights here are from before the [bigger budgets](playtest.md#bigger-budgets): with today's sample encounters, a long rest before each Hard or Deadly fight is needed.

| Rest rule | Wins the last, Deadly fight | Wounds in the party going into it | Loses a hero (four Wounds) |
| --- | --- | --- | --- |
| Old, a long rest after every fight | 85% | 0.0 | 0% |
| Old, one long rest in the adventure | 62% | 0.8 | 6% |
| Wounds last the whole adventure | 61% | 2.0 | 31% |
| **Now: a long rest clears one Wound** | **66%** | **1.1** | **15%** |
| Now, and at most one Wound a fight | 67% | 0.8 | 1% |

The same adventure when everyone already has one Wound, as after a fight that went badly (1,000 adventures):

| Rest rule | Wins the second Hard fight | Wins the Deadly fight | Loses a hero |
| --- | --- | --- | --- |
| Old, one long rest in the adventure | 95% | 56% | 17% |
| Wounds last the whole adventure | 84% | 32% | 76% |
| **Now: a long rest clears one Wound** | **92%** | **52%** | **48%** |
| Now, and at most one Wound a fight | 96% | 59% | 26% |

- **Lasting Wounds spiral after a bad fight.** Smaller HP bars mean more defeats, and each defeat is another Wound: the party reaches the last fight with 7.5 Wounds between them. Letting a long rest clear one Wound brings that down to 3.1.
- **Limiting long rests matters more than the Wound rule.** With a rest after every fight nothing carries over, and the last fight is won 85% of the time.
- **A Wound hurts most in Deadly fights.** From full HP otherwise, four Wounds in the party take Hard fights from 95% to 88% and Deadly from 80% to 65%. Standard fights stay at 100%.
- **Longer adventures** (nine fights, two long rests; 800 adventures) hold up: 63% win the last fight and 22% lose a hero, against 47% and 54% when Wounds last.
- **Tier III is the hardest on heroes** (31% lose one in the six-fight adventure), with Tier V next (20%).
- **What it leaves out**: healing between fights (*Warm Hands*, *Herb Lore*, the Flesh Word, *Mend the Wound*), so a party with a healer does better. Tier I has no Deadly encounter, so its second Hard one stands in. A party that loses a fight gets away and carries on, and nobody replaces a lost hero.

## Round 1 battle logs

These logs and the round 1 sections below were made under the first rules: one interrupt a turn, seven shared gambits, Declare as a choice, Signatures at Halo 10 and foes as in their stat blocks.

Read each line as one roll. Flame is shown after each attack; HP and vigor after each hit. The numbers in brackets after a character's name are their state at the start of their turn.

### Tier I: Praman Nand's daughters (templates, Hard)

The House of Cockroaches. Sweetie Pie and Honey Bunch (Def 10 skirmishers), a devil gang bruiser and a rog. What to watch:

- **Round 1**: the bruiser attacks Gub, breaking one of Ithiel's tenets, so it's Guilty. Two Presses take its Guard from 3 to 1, Guilty takes 2 more off for Ithiel, and when Seo spends an action on *Haste*, Ithiel's *Judgment* lands with a wager of 0.
- **Round 2**: *Fold Away* turns Sweetie Pie's Strike into an automatic miss, at no cost. Mathra's *Draw and Cut* is the turn the Cutter is built for: two Presses and one Strike, with *Clean Line* adding a point of damage for each Press that hit.
- **Rounds 3 to 5**: the last sister has Defense 10, and the party whiffs for two rounds. Three Presses take her Guard to 0, and Seo finishes her.
- **Choices on a typical turn**: about 5 legal options (Press, Strike, a gambit or two, two loadout techniques).

??? example "Full log (5 rounds)"

    ```text
    Positions: the party at band 0; Sweetie Pie at 2, Honey Bunch at 2, Devil gang bruiser at 2, Rog at 2.

    ROUND 1
      Ithiel (Wall of Throne, HP 20/20, Flame 1, Halo 0)
        Ithiel Rushes Devil gang bruiser.
        Ithiel Presses Devil gang bruiser: 12 vs 6, hit. Flame 3; Guard now 2.
        Ithiel Strikes Devil gang bruiser (wager 3, Declared, divine): 17 vs 6, hit for 7.
          Devil gang bruiser takes 7 (9/16 HP).
      Sweetie Pie (HP 9/9, Flame 2)
        Sweetie Pie Presses Ithiel: 17 vs 5, hit. Flame 5; Guard now 4.
        Sweetie Pie Strikes Ithiel (wager 5): 4 vs 5, miss. Flame 4.
      Mathra (Cutter, HP 13/13, Flame 1, Halo 0)
        Mathra Rushes Devil gang bruiser.
        Mathra Presses Devil gang bruiser: 4 vs 6, miss. Flame 2.
        Mathra uses Feint (1 Flame) on Devil gang bruiser: 12 vs 6, hit.
          Devil gang bruiser is Exposed.
      Honey Bunch (HP 9/9, Flame 2)
        Honey Bunch Presses Mathra: 18 vs 11, hit. Flame 5; Guard now 2.
        Honey Bunch Strikes Mathra (wager 5): 9 vs 11, miss. Flame 4.
      Gub (Iron Monk, HP 19/19, Flame 0, Halo 1)
        Gub Rushes Devil gang bruiser.
        Gub Presses Devil gang bruiser: 9 vs 6, hit. Flame 2; Guard now 2.
        Gub Strikes Devil gang bruiser (Declared, wager 2): 2 vs 6, miss. All Flame lost.
      Devil gang bruiser (HP 9/16, Flame 1, Exposed)
        Devil gang bruiser breaks one of Ithiel's tenets: Guilty.
        Devil gang bruiser Presses Gub: 9 vs 8, hit. Flame 3; Guard now 2.
        Devil gang bruiser Strikes Gub (wager 3): 6 vs 8, miss. Flame 2.
      Seo (White Hand, HP 15/15, Flame 2, Halo 0, Will 2)
        Seo Presses Devil gang bruiser: 14 vs 6, hit. Flame 4; Guard now 1.
        Seo: Haste. Ithiel acts now.
        Ithiel uses Judgment on Devil gang bruiser (wager 0, Declared, divine): 6 vs 6, hit for 5.
          Devil gang bruiser takes 5 (4/16 HP).
      Rog (HP 14/14, Flame 1)
        Rog Presses Ithiel: 5 vs 5, hit. Flame 3; Guard now 3.
        Rog Strikes Ithiel (wager 3, crit): 20 vs 5, hit for 5.
          Ithiel takes 5 (15/20 HP).
          Ithiel is Immobile.

    ROUND 2
      Ithiel (Wall of Throne, HP 15/20, Flame 1, Halo 2, Immobile)
        Ithiel Presses Devil gang bruiser: 20 vs 6, hit. Flame 4; Guard now 0.
        Ithiel uses Judgment on Devil gang bruiser (wager 4, Declared, divine): 15 vs 6, hit for 9.
          Devil gang bruiser takes 9 (0/16 HP).
          ** Devil gang bruiser is defeated. **
      Sweetie Pie (HP 9/9, Flame 5)
        Sweetie Pie Presses Ithiel: 6 vs 5, hit. Flame 7; Guard now 4.
        Seo uses Fold Away: Ithiel blinks a band away and the attack misses.
        Sweetie Pie Strikes Ithiel (wager 7): auto vs 5, miss. Flame 6.
      Mathra (Cutter, HP 13/13, Flame 1, Halo 1)
        Mathra Presses Rog: 7 vs 6, hit. Flame 3; Guard now 2.
        Mathra: Draw and Cut.
        Mathra Presses Rog: 6 vs 6, hit. Flame 5; Guard now 1.
        Mathra Strikes Rog (wager 5, Declared, One Cut, Clean Line +2): 6 vs 6, hit for 11.
          Rog takes 11 (3/14 HP).
      Honey Bunch (HP 9/9, Flame 5)
        Honey Bunch Strikes Mathra (wager 5): 12 vs 11, hit for 7.
          Mathra takes 7 (6/13 HP).
          Mathra is Immobile.
        Honey Bunch Presses Mathra: 9 vs 11, miss. Flame 1.
      Gub (Iron Monk, HP 19/19, Flame 1, Halo 2)
        Gub uses Bottle to the Head on Rog: 8 vs 6, hit. Flame 4; Guard now 2.
          Rog is Dazed.
        Gub Strikes Rog (wager 4, Declared): 14 vs 6, hit for 5.
          Rog takes 5 (0/14 HP).
          ** Rog is defeated. **
      Seo (White Hand, HP 15/15, Flame 5, Halo 0, Will 3)
        Seo Presses Sweetie Pie: 10 vs 10, hit. Flame 7; Guard now 3.
        Seo uses Blink Strike on Sweetie Pie (wager 7, Will 3): 13 vs 10, hit for 11.
          Sweetie Pie takes 11 (0/9 HP).
          ** Sweetie Pie is defeated. **

    ROUND 3
      Ithiel (Wall of Throne, HP 15/20, Flame 1, Halo 3)
        Ithiel Presses Honey Bunch: 12 vs 10, hit. Flame 3; Guard now 3.
        Ithiel: Petal Shield, +1 vigor to 4 allies.
      Mathra (Cutter, HP 6/13 +1 vigor, Flame 1, Halo 2, Immobile)
        Mathra Presses Honey Bunch: 2 vs 10, miss. Flame 2.
        Mathra uses Feint (1 Flame) on Honey Bunch: 0 vs 10, miss.
      Honey Bunch (HP 9/9, Flame 2)
        Honey Bunch Presses Gub: 20 vs 8, hit. Flame 5; Guard now 1.
        Honey Bunch Strikes Gub (wager 5, crit): 26 vs 8, hit for 7.
          1 soaked by vigor.
          Gub takes 6 (13/19 HP).
          Gub is Immobile.
      Gub (Iron Monk, HP 13/19, Flame 1, Halo 3, Immobile)
        Gub uses Bottle to the Head on Honey Bunch: 12 vs 10, hit. Flame 4; Guard now 2.
          Honey Bunch is Dazed.
        Gub Strikes Honey Bunch (wager 4): 1 vs 10, miss. Flame 3.
      Seo (White Hand, HP 15/15 +1 vigor, Flame 1, Halo 1, Will 2)
        Seo: Haste. Ithiel, Gub act now.
        Ithiel Strikes Honey Bunch (wager 3): 9 vs 10, miss. Flame 2.
        Gub Strikes Honey Bunch (wager 3): 11 vs 10, hit for 4.
          Honey Bunch takes 4 (5/9 HP).
        Seo Presses Honey Bunch: 10 vs 10, hit. Flame 3; Guard now 3.

    ROUND 4
      Ithiel (Wall of Throne, HP 15/20 +1 vigor, Flame 3, Halo 4)
        Ithiel Presses Honey Bunch: 12 vs 10, hit. Flame 5; Guard now 2.
        Ithiel: Petal Shield, +1 vigor to 4 allies.
      Mathra (Cutter, HP 6/13 +2 vigor, Flame 1, Halo 3)
        Mathra Presses Honey Bunch: 5 vs 10, miss. Flame 2.
        Mathra: Draw and Cut.
        Mathra Presses Honey Bunch: 8 vs 10, miss. Flame 3.
        Mathra Strikes Honey Bunch (wager 3): 8 vs 10, miss. Flame 2.
      Honey Bunch (HP 5/9, Flame 1, Dazed)
        Honey Bunch Presses Ithiel: 22 vs 5, hit. Flame 4; Guard now 3.
      Gub (Iron Monk, HP 13/19 +1 vigor, Flame 1, Halo 5)
        Gub uses Bottle to the Head on Honey Bunch: 13 vs 10, hit. Flame 4; Guard now 1.
          Honey Bunch is Dazed.
        Gub Strikes Honey Bunch (wager 4): 9 vs 10, miss. Flame 3.
      Seo (White Hand, HP 15/15 +2 vigor, Flame 4, Halo 1, Will 3)
        Seo uses Blink Strike on Honey Bunch (wager 4): 2 vs 10, miss. Flame 3.
        Seo Presses Honey Bunch: 15 vs 10, hit. Flame 6; Guard now 0.

    ROUND 5
      Ithiel (Wall of Throne, HP 15/20 +2 vigor, Flame 5, Halo 4)
        Ithiel Strikes Honey Bunch (wager 5): 1 vs 10, miss. Flame 4.
        Ithiel Presses Honey Bunch: 6 vs 10, miss. Flame 5.
      Mathra (Cutter, HP 6/13 +2 vigor, Flame 3, Halo 4)
        Mathra Strikes Honey Bunch (wager 3): 4 vs 10, miss. Flame 2.
        Mathra Presses Honey Bunch: 7 vs 10, miss. Flame 3.
      Honey Bunch (HP 5/9, Flame 4, Dazed)
        Seo uses Fold Away: Gub blinks a band away and the attack misses.
        Honey Bunch Strikes Gub (wager 4): auto vs 8, miss. Flame 3.
      Gub (Iron Monk, HP 13/19 +1 vigor, Flame 4, Halo 6)
        Gub Strikes Honey Bunch (wager 4): 5 vs 10, miss. Flame 3.
        Gub uses Bottle to the Head on Honey Bunch: 14 vs 10, hit. Flame 6; Guard now 0.
          Honey Bunch is Dazed.
      Seo (White Hand, HP 15/15 +2 vigor, Flame 7, Halo 2, Will 2)
        Seo uses Blink Strike on Honey Bunch (wager 7, Will 2): 13 vs 10, hit for 10.
          Honey Bunch takes 10 (0/9 HP).
          ** Honey Bunch is defeated. **

    Result: party wins in 5 rounds.
    ```

### Tier III: The Pursuers catch up (custom builds, Hard)

Layla Brimstone and Eris-Lo Kai (Pursuer elites), the ape brothers and Krismayana. What to watch:

- Nim opens from concealment: *Unseen Blade* treats Layla as Exposed, so Nim Strikes before Pressing, and *Coated Edge* poisons her.
- Eris-Lo Kai's *Black Magic* Seals and Poisons Grest, then Nim. Poison does 1 damage a turn, and nobody spends an action to purge it: at this Tier it's never worth half a turn.
- Ves's *PERISH* adds Will to both the hit and the damage. After a foe drops, Will resets to 6, and the next *PERISH* hits Red Tusked Saar for 21, more than his full 18 HP.
- Grest Declares every Strike. When you wager everything anyway, Declare costs almost nothing, and it adds Tier to the damage.
- **Choices on a typical turn**: about 11 legal options. Five or six of those are the seven universal gambits.

??? example "Full log (3 rounds)"

    ```text
    Positions: the party at band 0; Layla Brimstone at 3, Eris-Lo Kai at 3, Blue Bellied Meng at 2, Red Tusked Saar at 2, Krismayana at 3.

    ROUND 1
      Grest (Belligerent Knight, HP 30/30, Flame 5, Halo 0)
        Grest swears a Belligerent Oath against Layla Brimstone.
        Grest Sprints.
      Layla Brimstone (HP 23/23, Flame 5)
        Layla Brimstone Presses Grest: 3 vs 5, miss. Flame 6.
        Layla Brimstone Strikes Grest (wager 6): 3 vs 5, miss. Flame 5.
      Nim (The Hunter, HP 21/21, Flame 4, Halo 0, Concealed)
        Nim marks Layla Brimstone as Quarry.
        Nim Sprints.
        Nim Strikes Layla Brimstone (wager 4): 14 vs 7, hit for 10.
          Layla Brimstone takes 10 (13/23 HP).
          Layla Brimstone is Poisoned.
      Eris-Lo Kai (HP 23/23, Flame 5)
        Eris-Lo Kai uses a gambit (Black Magic) on Grest: 10, hit.
          Grest is Poisoned.
          Grest is Sealed.
        Eris-Lo Kai Presses Grest: 9 vs 5, hit. Flame 3; Guard now 5.
      Ama (Halo-Bearer, HP 26/26, Flame 4, Halo 1)
        Ama Rushes Blue Bellied Meng.
        Ama Presses Blue Bellied Meng: 22 vs 6, hit. Flame 7; Guard now 3.
        Ama Strikes Blue Bellied Meng (wager 7, crit, Declared): 21 vs 6, hit for 17.
          Blue Bellied Meng takes 17 (1/18 HP).
      Blue Bellied Meng (HP 1/18, Flame 1)
        Blue Bellied Meng Presses Grest: 8 vs 5, hit. Flame 3; Guard now 4.
      Ves (Word-Smith, HP 23/23 +1 vigor, Flame 5, Halo 0, Will 2)
        Ves Presses Blue Bellied Meng: 20 vs 6, hit. Flame 8; Guard now 3.
        Ves uses PERISH on Blue Bellied Meng (wager 8, crit, Declared, Will 2): 25 vs 6, hit for 19.
          Blue Bellied Meng takes 19 (0/18 HP).
          ** Blue Bellied Meng is defeated. **
      Red Tusked Saar (HP 18/18, Flame 2)
        Red Tusked Saar Presses Ama: 14 vs 8, hit. Flame 4; Guard now 5.
      Krismayana (HP 12/12, Flame 2)
        Krismayana Presses Grest: -2 vs 5, miss. Flame 3.
      Layla Brimstone is Poisoned: 1 damage.
          Layla Brimstone takes 1 (12/23 HP).
      Layla Brimstone (HP 12/23, Flame 7, Poisoned)
        Layla Brimstone Strikes Ves (wager 7): 11 vs 8, hit for 11.
          1 soaked by vigor.
          Ves takes 10 (13/23 HP).
        Layla Brimstone Presses Ves: 13 vs 8, hit. Flame 2; Guard now 4.
      Eris-Lo Kai (HP 23/23, Flame 5)
        Eris-Lo Kai uses a gambit (Black Magic) on Nim: 17, hit.
          Nim is Poisoned.
          Nim is Sealed.
        Eris-Lo Kai Presses Nim: 6 vs 11, miss. Flame 2.

    ROUND 2
      Grest is Poisoned: 1 damage.
          Grest takes 1 (29/30 HP).
      Grest (Belligerent Knight, HP 29/30 +1 vigor, Flame 8, Halo 0, Poisoned, Sealed)
        Grest Strikes Layla Brimstone (wager 8, Declared, Serious Blow): 19 vs 7, hit for 19.
          Layla Brimstone takes 19 (0/23 HP).
          ** Layla Brimstone is defeated. **
        Grest Presses Krismayana: 9 vs 7, hit. Flame 4; Guard now 3.
      Nim is Poisoned: 1 damage.
          Nim takes 1 (20/21 HP).
      Nim (The Hunter, HP 20/21 +1 vigor, Flame 3, Halo 2, Concealed, Poisoned, Sealed)
        Nim uses Hamstring (2 Flame) on Red Tusked Saar: 10 vs 6, hit.
          Red Tusked Saar is Immobile.
        Nim Presses Red Tusked Saar: 10 vs 6, hit. Flame 3; Guard now 3.
      Eris-Lo Kai (HP 23/23, Flame 4)
        Eris-Lo Kai Presses Grest: 5 vs 5, hit. Flame 6; Guard now 3.
        Eris-Lo Kai Strikes Grest (wager 6, Grit Teeth −3, Ama Shelter in Light halves it): 17 vs 5, hit for 3.
          1 soaked by vigor.
          Grest takes 2 (27/30 HP).
      Ama (Halo-Bearer, HP 26/26, Flame 2, Halo 3)
        Ama uses Wrong Meridian (2 Flame) on Red Tusked Saar: 20 vs 6, hit.
          Red Tusked Saar is Weakened.
          Red Tusked Saar takes 3 (15/18 HP).
        Ama Presses Red Tusked Saar: 23 vs 6, hit. Flame 3; Guard now 2.
      Ves (Word-Smith, HP 13/23 +1 vigor, Flame 3, Halo 1, Will 6)
        Ves Presses Red Tusked Saar: 21 vs 6, hit. Flame 6; Guard now 1.
        Ves uses PERISH on Red Tusked Saar (wager 6, crit, Declared, Will 6): 28 vs 6, hit for 21.
          Red Tusked Saar takes 21 (0/18 HP).
          ** Red Tusked Saar is defeated. **
      Krismayana (HP 12/12, Flame 4)
        Krismayana Presses Ama: 7 vs 8, miss. Flame 5.
        Krismayana Strikes Ama (wager 5): 9 vs 8, hit for 8.
          Ama takes 8 (18/26 HP).
      Eris-Lo Kai (HP 23/23, Flame 2)
        Eris-Lo Kai Presses Nim: 6 vs 11, miss. Flame 3.

    ROUND 3
      Grest is Poisoned: 1 damage.
          Grest takes 1 (26/30 HP).
      Grest (Belligerent Knight, HP 26/30 +1 vigor, Flame 10, Halo 4, Poisoned)
        Grest Strikes Eris-Lo Kai (wager 10, Declared, Battle Trance): 14 vs 8, hit for 21.
          Eris-Lo Kai takes 21 (2/23 HP).
        Grest Presses Eris-Lo Kai: 16 vs 8, hit. Flame 3; Guard now 5.
      Nim is Poisoned: 1 damage.
          Nim takes 1 (19/21 HP).
      Nim (The Hunter, HP 19/21 +2 vigor, Flame 6, Halo 4, Concealed, Poisoned)
        Nim Presses Eris-Lo Kai: 18 vs 8, hit. Flame 10; Guard now 4.
        Nim Strikes Eris-Lo Kai (wager 10, Declared): 9 vs 8, hit for 17.
          Eris-Lo Kai takes 17 (0/23 HP).
          ** Eris-Lo Kai is defeated. **
      Ama (Halo-Bearer, HP 18/26, Flame 5, Halo 5)
        Ama uses Healing Press on Ama, Grest (vigor).
        Ama Strikes Krismayana (wager 5, Declared): 19 vs 7, hit for 12.
          Krismayana takes 12 (0/12 HP).
          ** Krismayana is defeated. **

    Result: party wins in 3 rounds.
    ```

### Tier V: Tea with Juggernaut Star (custom builds, Deadly)

6 Juggernaut Star (a Tier V Legend, 48 HP, Def 11, Guard 9, Armor 3) with a Thorn lance and two outriders. What to watch:

- **Grit Teeth with its mastery** takes 10 damage off a hit, every turn. Juggernaut Star's 10-Flame Strikes on Grest land for 3 and 4.
- **Clashes of wills** decide two exchanges. An outrider Strikes Grest with 6 Flame; Grest clashes with 8 Flame + Tier 5 against 6 + 3 (the outrider is Tier III), wins, and his own Strike lands for 13. A tie later goes to Grest as the defender.
- **SHATTER** wipes the Thorn lance and an outrider. It's an at-will Burst at full damage to each foe, the biggest damage source of any node in the simulation (about 50 damage a fight at Tier V).
- **Phase 2** happens on schedule: the armour explodes for Tier × 2 at everyone at Close, then the *Wind of Obliteration* Signature.
- **Grest's Signature** comes out in round 3, only because *Fed by Wounds* gives Halo each time he's hit. The other three never get near Halo 10.
- **Choices on a typical turn**: about 15 legal options.

??? example "Full log (3 rounds)"

    ```text
    Positions: the party at band 0; 6 Juggernaut Star at 2, Thorn lance at 2, Thorn outrider A at 2, Thorn outrider B at 2.

    ROUND 1
      Grest (Belligerent Knight, HP 40/40 +1 vigor, Flame 9, Halo 0)
        Grest swears a Belligerent Oath against 6 Juggernaut Star.
        Grest uses Bloody Charge.
        Grest uses Bloody Charge on 6 Juggernaut Star (wager 9): 6 vs 11, miss. Flame 8.
      6 Juggernaut Star (HP 48/48, Flame 9)
        6 Juggernaut Star Presses Grest: 9 vs 5, hit. Flame 10; Guard now 7.
        6 Juggernaut Star Strikes Grest (wager 10): 4 vs 5, miss. Flame 9.
      Nim (The Hunter, HP 29/29 +1 vigor, Flame 8, Halo 0, Concealed)
        Nim marks 6 Juggernaut Star as Quarry.
        Nim uses Hamstring (2 Flame) on 6 Juggernaut Star: 17 vs 11, hit.
          6 Juggernaut Star is Immobile.
        Nim Presses 6 Juggernaut Star: 21 vs 11, hit. Flame 10; Guard now 8.
      Thorn lance (5 bodies, Flame 2)
        Thorn lance Presses Grest: 6 vs 5, hit. Flame 4; Guard now 6.
      Ama (Halo-Bearer, HP 34/34, Flame 7, Halo 3)
        Ama Rushes Thorn lance.
          The exceed drops one of Thorn lance.
        Ama Presses Thorn lance: 17 vs 7, hit. Flame 10.
        Ama Strikes Thorn lance (wager 10): 17 vs 7, hit for 16.
          Thorn lance loses 2 bodies (2 left).
      Thorn outrider A (HP 11/11, Flame 4)
        Thorn outrider A Presses Grest: 9 vs 5, hit. Flame 6; Guard now 5.
        Thorn outrider A Strikes Grest (wager 6).
        Grest clashes: 13 (Flame 8 + Tier 5) against 9. Grest wins.
          Thorn outrider A takes 13 (0/11 HP).
          ** Thorn outrider A is defeated. **
      Ves (Word-Smith, HP 31/31 +1 vigor, Flame 8, Halo 0, Will 2)
        Ves uses SHATTER on Thorn lance (wager 8, Will 2): 10 vs 7, hit for 15.
          Thorn lance loses 2 bodies (0 left).
          ** Thorn lance is defeated. **
        Ves Presses Thorn outrider B: 8 vs 10, miss. Flame 1.
      Thorn outrider B (HP 11/11, Flame 4)
        Thorn outrider B Presses Grest: 7 vs 5, hit. Flame 6; Guard now 7.
      6 Juggernaut Star (HP 48/48, Flame 10, Immobile)
        6 Juggernaut Star Strikes Ama (wager 10): 1 vs 8, miss. Flame 9.
        6 Juggernaut Star Presses Ama: 17 vs 8, hit. Flame 10; Guard now 7.
      6 Juggernaut Star (HP 48/48, Flame 10)
        6 Juggernaut Star Strikes Grest (wager 10, Grit Teeth −10, Ama Shelter in Light halves it): 15 vs 5, hit for 3.
          1 soaked by vigor.
          Grest takes 2 (38/40 HP).
        6 Juggernaut Star Presses Grest: 16 vs 5, hit. Flame 3; Guard now 7.
      6 Juggernaut Star (HP 48/48, Flame 6)
        6 Juggernaut Star Presses Grest: 12 vs 5, hit. Flame 8; Guard now 6.
        6 Juggernaut Star Strikes Grest (wager 8, Grit Teeth −10): 8 vs 5, hit for 4.
          Grest takes 4 (34/40 HP).

    ROUND 2
      Grest (Belligerent Knight, HP 34/40 +1 vigor, Flame 10, Halo 9)
        Grest uses Sever Rock on 6 Juggernaut Star (wager 10): 9 vs 11, miss. Flame 9.
        Grest Presses 6 Juggernaut Star: 16 vs 11, hit. Flame 10; Guard now 7.
        Grest Presses 6 Juggernaut Star: 12 vs 11, hit. Flame 10; Guard now 6.
      6 Juggernaut Star (HP 48/48, Flame 3)
        6 Juggernaut Star Presses Grest: 14 vs 5, hit. Flame 5; Guard now 7.
      Nim (The Hunter, HP 29/29 +2 vigor, Flame 10, Halo 3, Concealed)
        Nim Strikes 6 Juggernaut Star (wager 10, crit): 20 vs 11, hit for 23.
          6 Juggernaut Star takes 23 (25/48 HP).
          6 Juggernaut Star is Poisoned.
        Nim Presses 6 Juggernaut Star: 7 vs 11, miss. Flame 1.
      Ama (Halo-Bearer, HP 34/34, Flame 3, Halo 5)
        Ama uses Wrong Meridian (2 Flame) on Thorn outrider B: 16 vs 10, hit.
          Thorn outrider B is Weakened.
          Thorn outrider B takes 5 (6/11 HP).
        Ama Presses Thorn outrider B: 17 vs 10, hit. Flame 4; Guard now 4.
      Ves (Word-Smith, HP 31/31 +2 vigor, Flame 5, Halo 1, Will 6)
        Ves Presses Thorn outrider B: 23 vs 10, hit. Flame 8; Guard now 3.
        Ves uses SHATTER on Thorn outrider B (wager 8, Will 6): 19 vs 10, hit for 19.
          Thorn outrider B takes 19 (0/11 HP).
          ** Thorn outrider B is defeated. **
      6 Juggernaut Star is Poisoned: 1 damage.
          6 Juggernaut Star takes 1 (24/48 HP).
        6 Juggernaut Star changes phase (bloodied): statuses cleared.
        Its armour explodes at Grest.
          1 soaked by vigor.
          Grest takes 7 (27/40 HP).
        Its armour explodes at Ama.
          Ama takes 10 (24/34 HP).
      6 Juggernaut Star (HP 24/48, Flame 8)
        ** 6 Juggernaut Star uses its Signature: Signature, Wind of Obliteration **
        6 Juggernaut Star uses Signature on Grest (wager 8, Grit Teeth −10, Ama Shelter in Light halves it): 17 vs 5, hit for 3.
          Grest takes 3 (24/40 HP).
          Grest is Poisoned.
        6 Juggernaut Star uses Signature on Ama (wager 8): 13 vs 8, hit for 15.
          Ama takes 15 (9/34 HP).
          Ama is Poisoned.
        6 Juggernaut Star Presses Ama: 19 vs 8, hit. Flame 3; Guard now 7.
      6 Juggernaut Star (HP 24/48, Flame 6)
        6 Juggernaut Star Presses Grest: 16 vs 5, hit. Flame 9; Guard now 7.
        6 Juggernaut Star Strikes Grest (wager 9).
        Grest clashes: 14 (Flame 9 + Tier 5) against 14. Grest wins.
          6 Juggernaut Star takes 12 (12/48 HP).
      6 Juggernaut Star (HP 12/48, Flame 3)
        6 Juggernaut Star Presses Grest: 13 vs 5, hit. Flame 5; Guard now 7.

    ROUND 3
      Grest is Poisoned: 1 damage.
          Grest takes 1 (23/40 HP).
      Grest (Belligerent Knight, HP 23/40 +1 vigor, Flame 4, Halo 10, Poisoned)
        ** Grest burns golden: Signature! **
        Grest uses Heaven-Reaching Blow on 6 Juggernaut Star (wager 4, Serious Blow): 15 vs 13, hit for 15.
          6 Juggernaut Star takes 15 (0/48 HP).
          ** 6 Juggernaut Star is defeated. **

    Result: party wins in 3 rounds.
    ```

The templates' version of this fight is shorter: it ends in round 1. *Aguray Mat* hits every foe for 10, Mathra's Strike drops the lance, *Divide the Many* puts 12 into Juggernaut Star, and *Ten Thousand Lines* adds a free second Strike that repeats *One Cut* and *Clean Line*. Then Gub's capstone gives him an extra turn, and Seo uses *Hasten* twice on Ithiel, who finishes it.

??? example "Full log, templates (1 round)"

    ```text
    Positions: the party at band 0; 6 Juggernaut Star at 2, Thorn lance at 2, Thorn outrider A at 2, Thorn outrider B at 2.

    ROUND 1
      Ithiel (Wall of Throne, HP 40/40, Flame 7, Halo 0)
        Ithiel Rushes Thorn lance.
        Ithiel Presses Thorn lance: 13 vs 7, hit. Flame 9.
        Ithiel: Aguray Mat, a flower of holy fire.
          6 Juggernaut Star takes 10 (38/48 HP).
          Thorn lance loses 2 bodies (3 left).
          Thorn outrider A takes 10 (1/11 HP).
          Thorn outrider B takes 10 (1/11 HP).
      6 Juggernaut Star (HP 38/48, Flame 9)
        6 Juggernaut Star Presses Ithiel: 12 vs 5, hit. Flame 10; Guard now 8.
        6 Juggernaut Star Strikes Ithiel (wager 10, crit): 20 vs 5, hit for 20.
          12 soaked by vigor.
          Ithiel takes 8 (32/40 HP).
      Mathra (Cutter, HP 29/29, Flame 7, Halo 0)
        Mathra Rushes Thorn lance.
          The exceed drops one of Thorn lance.
        Mathra Presses Thorn lance: 22 vs 7, hit. Flame 10.
        Mathra: Draw and Cut.
          The exceed drops one of Thorn lance.
        Mathra Presses Thorn lance: 20 vs 7, hit. Flame 10.
        Mathra Strikes Thorn lance (wager 10, crit, One Cut, Clean Line +4): 24 vs 7, hit for 30.
          Thorn lance loses 1 body (0 left).
          ** Thorn lance is defeated. **
          Divide the Many: 6 Juggernaut Star takes half.
          6 Juggernaut Star takes 12 (26/48 HP).
          Ten Thousand Lines: a second cut at Thorn outrider A.
        Mathra uses Ten Thousand Lines on Thorn outrider A (wager 0, One Cut, Finishing Blow, Clean Line +2): 14 vs 10, hit for 28.
          Thorn outrider A takes 28 (0/11 HP).
          ** Thorn outrider A is defeated. **
      Gub (Iron Monk, HP 35/35, Flame 8, Halo 1)
        Gub Rushes Thorn outrider B.
        Gub Presses Thorn outrider B: 22 vs 10, hit. Flame 10; Guard now 4.
        Gub: Royalty Has No Steps. The cut keeps going.
        Gub Strikes Thorn outrider B (wager 10, crit): 23 vs 10, hit for 19.
          Thorn outrider B takes 19 (0/11 HP).
          ** Thorn outrider B is defeated. **
      Gub takes the extra turn from Royalty Has No Steps.
      Gub (Iron Monk, HP 35/35, Flame 10, Halo 4)
        Gub: Hundred Fists.
        Gub Presses 6 Juggernaut Star: 9 vs 11, miss. Flame 10.
          6 Juggernaut Star takes 5 (21/48 HP).
        6 Juggernaut Star changes phase (bloodied): statuses cleared.
        Its armour explodes at Ithiel.
          Ithiel takes 8 (24/40 HP).
        Its armour explodes at Mathra.
          Mathra takes 10 (19/29 HP).
        Its armour explodes at Gub.
          Gub takes 8 (27/35 HP).
        Gub Presses 6 Juggernaut Star: 7 vs 13, miss. Flame 10.
          6 Juggernaut Star takes 5 (16/48 HP).
        Gub Presses 6 Juggernaut Star: 19 vs 13, hit. Flame 10; Guard now 6.
        Gub uses The Beetle Cuts the Lion on 6 Juggernaut Star (wager 10): 14 vs 13, hit for 12.
          6 Juggernaut Star takes 12 (4/48 HP).
      Seo (White Hand, HP 31/31, Flame 9, Halo 0, Will 2)
        Seo: Hasten. Ithiel takes a full extra turn.
      Ithiel (Wall of Throne, HP 24/40, Flame 10, Halo 1)
        Ithiel unleashes What They Would Wreak Upon Flesh.
        Ithiel Strikes 6 Juggernaut Star (wager 10): 1 vs 13, miss. Flame 9.
        Ithiel Presses 6 Juggernaut Star: 3 vs 13, miss. Flame 10.
        Seo: Hasten. Ithiel takes a full extra turn.
      Ithiel (Wall of Throne, HP 24/40, Flame 10, Halo 3)
        Ithiel uses Twin Soul Form on 6 Juggernaut Star (wager 10): 19 vs 13, hit for 15.
          6 Juggernaut Star takes 15 (0/48 HP).
          ** 6 Juggernaut Star is defeated. **

    Result: party wins in 1 rounds.
    ```

## Round 1 results at scale

Each cell is 400 fights: how often the party won, average rounds, and the party's HP left at the end. The two parties play with Scars (see below); the bare engine column is the old floor, without abilities, Scars or clashes.

| Encounter | Tier | Budget | Templates | Custom builds | Bare engine (no Scars) |
| --- | --- | --- | --- | --- | --- |
| Toll on the Broken Bridge | I | Standard | 100%, 2.7r, 89% | 100%, 2.5r, 90% | 100%, 3.7r, 74% |
| Night in the Hollows | I | Hard | 100%, 3.8r, 75% | 100%, 3.5r, 75% | 99%, 5.4r, 49% |
| Praman Nand's daughters | I | Hard | 100%, 4.6r, 65% | 100%, 3.6r, 68% | 69%, 7.1r, 20% |
| Devils' night out | II | Standard | 100%, 2.5r, 92% | 100%, 2.5r, 95% | 100%, 3.5r, 85% |
| Oscar's betrayal | II | Hard | 100%, 4.0r, 73% | 100%, 3.3r, 76% | 88%, 6.2r, 36% |
| Raid on the Golden Pearl | II | Deadly | 100%, 3.8r, 59% | 100%, 2.8r, 72% | 52%, 5.7r, 14% |
| The Prison of Air | III | Standard | 100%, 1.9r, 92% | 100%, 2.2r, 93% | 100%, 3.2r, 79% |
| The Pursuers catch up | III | Hard | 100%, 3.3r, 62% | 100%, 3.8r, 70% | 67%, 6.1r, 17% |
| Fire over Hell 71 | III | Deadly | 100%, 3.2r, 56% | 100%, 2.9r, 69% | 48%, 4.8r, 11% |
| Thorn on the King's Road | IV | Standard | 100%, 2.5r, 95% | 100%, 2.8r, 98% | 100%, 4.1r, 73% |
| The satrap's court | IV | Hard | 100%, 3.2r, 78% | 100%, 3.9r, 83% | 94%, 6.3r, 36% |
| The vault of Ynamon | IV | Deadly | 100%, 3.8r, 55% | 100%, 3.4r, 73% | 35%, 5.8r, 6% |
| Audience with the Court | V | Standard | 100%, 1.1r, 100% | 100%, 2.4r, 94% | 100%, 4.0r, 69% |
| The Republic's last guard | V | Hard | 100%, 1.4r, 100% | 100%, 2.6r, 95% | 100%, 5.3r, 57% |
| Tea with Juggernaut Star | V | Deadly | 100%, 1.3r, 78% | 100%, 2.4r, 79% | 6%, 4.7r, 1% |

**What this says**: with their real abilities, both parties win every sample encounter, Deadly included. Tier I and III fights run 3 to 5 rounds, the target. Tier V fights are over in 1 to 3 rounds, with the templates averaging under one and a half. The compendium's budgets were tuned against the bare engine, which is a floor; real builds sit well above it.

To find out how far above, the same fights were run with tougher foes:

| Deadly fights, foes changed | Templates, Tiers II, III, IV, V | Custom builds, Tiers II, III, IV, V |
| --- | --- | --- |
| As written | 100%, 100%, 100%, 100% | 100%, 100%, 100%, 100% |
| Twice the HP | 100%, 100%, 94%, 100% | 99%, 100%, 98%, 100% |
| +2 to hit, +3 damage | 100%, 100%, 100%, 100% | 100%, 100%, 100%, 100% |
| Twice the HP, +2 to hit, +3 damage | 98%, 98%, 90%, 100% | 75%, 90%, 83%, 94% |
| Twice the HP, +3 to hit, +5 damage | 93%, 95%, 84%, 99% | 47%, 79%, 60%, 85% |

Even foes with twice the HP, +3 to hit and +5 damage lose most Deadly fights. The main reason is that foes rarely get to Strike: a party's Guard (3 to 9) means a foe spends most turns Pressing, so a party of four faces only one or two enemy Strikes a round, and two of the four characters usually hold an interrupt that blunts it.

## Round 1: how many choices a turn really involves

Ethan's top goal is fast turns with little decision paralysis. The script counts, at the start of every player turn, the options that are legal right then.

| | Tier I | Tier III | Tier V |
| --- | --- | --- | --- |
| Legal options on your turn | 5 | 11 | 15 |
| ...core actions (Press, Strike, Rush or Sprint, Kindle, Rescue) | 2 | 2.6 | 2.9 |
| ...universal gambits you can afford (of 7) | 1.6 | 5.3 | 7.0 |
| ...loadout techniques you can afford (of up to 6) | 1.6 | 3.3 | 5.5 |
| Rules events on your turn (riders, triggers to remember) | 1.0 | 1.3 | 1.9 |
| Interrupt decisions per round, party-wide | 1.8 | 2.7 | 1.2 |
| Turns where Declare is announced | 33% | 40% | 25% |

- **The seven universal gambits are half the menu at Tier V.** Once Flame passes 4, every one of them is affordable every turn. In the simulation they were also a trap: a bare party that used Feint and Find the flaw when it couldn't Strike did worse than one that just kept Pressing (36% against 65% in the Tier II Deadly fight, 5% against 31% in the Tier IV one).
- **The loadout cap works.** Six actives is about five options a turn at Tier V, and most turns use one of them. Passives and upgrades add about two triggers a turn, which is fine.
- **Declare is close to automatic.** When a character wagers all their Flame, which is nearly every Strike, a miss already costs most of it. So Declare is almost free, and it adds Tier to the damage. It's a rule you always say, not a choice.
- **Interrupts are the off-turn load.** At Tier III a party makes about three interrupt decisions a round, on top of its turns.

## Round 1: what felt off

### Balance outliers

| What | Why it stands out | Evidence |
| --- | --- | --- |
| **Fold Away** (White Hand) | An interrupt with no cost, no roll and no limit beyond one interrupt per turn that makes an attack miss. Under the rule as written, that's one cancelled attack in every enemy turn | A White Hand with three bare characters, without it: Tier II Deadly 98% to 68%, Tier V Deadly 90% to 49% |
| **SHATTER** (Red-White tree, Tier IV) | An at-will Burst with full damage to each foe; Wrecking Ball needs the wager to beat every Guard and Through Many splits its damage | About 50 damage a fight at Tier V, the biggest of any node |
| **Grit Teeth** with its mastery | −2 × Tier damage per hit (−10 at Tier V), and an interrupt can be used every turn | Tier V Strikes of 10 Flame landing for 2 to 4 |
| **Extra Strikes that repeat riders** | *Ten Thousand Lines* and *Unbroken Stream* give a free second Strike that picks up *One Cut* again (a foe fell) and *Clean Line*'s Press count again. *Bladeless Cut* lets every Declared Strike ignore Guard, so Mathra Declares every Strike and the free second cut comes nearly every turn | 70 damage in one Tier V turn |
| **Tier V once-a-fight effects stack in round 1** | *Aguray Mat*, three capstones, *Hasten* twice (*Borrowed Hours*) and *Royalty Has No Steps* all come out on the first turn they can | Template Tier V fights end in 1.1 to 1.4 rounds |
| **The Word Unresisted** (Red-White capstone) | Once a story, every foe of your Tier or lower obeys DIE. That ends any fight without a higher-Tier foe | Not simulated: it isn't a fight, it's a skip |
| **Scars** | Once a fight, every character survives one blow at 1 HP. The earlier mock fights left it out | Bare engine, Deadly fights: Tier II 51% without Scars, 94% with; Tier III 68% to 98%; Tier IV 44% to 94% |

### Things that almost never happen

- **Signatures.** At Halo 10, they came out 0 to 0.05 times a fight for the templates and 0.01 to 0.26 for the custom party (whose Halo-Bearer and Belligerent Knight feed Halo). Halo rises about 1 a turn, and fights end in 3 to 5 rounds. At Halo 6 the custom party used about one a fight at Tiers III and V.
- **Statuses on Legends.** A Legend clears a status every round, and with a turn per player character it sees every status before it matters. Poison, Hamstring, Paralysing Dose and Black Lotus are close to dead against a Legend. Against everything else, poison does 1 damage a turn, and purging it costs half a turn, so it's never worth purging.
- **Movement nodes.** Once a fight collapses into one scrum, *Half-Step*, *Parting Cut* (foes rarely Withdraw), *Afterimage*'s step, *Hold the Gate* and *Ring Rules* rarely matter. The script's single line of bands exaggerates this, but a table without terrain will see it too.
- **Ganged Guard reaches 0.** Each Press that hits lowers Guard by 1 with no floor, so a party focusing one foe takes it to 0 and Strikes with no Flame at all.

### Rules gaps and unclear wording

1. **How often can you interrupt?** Combat says one interrupt per turn, "yours or anyone else's". Many interrupts say "once a round", and *Fold Away*'s mastery is "use it twice a round", which reads as if the base is once a round. Read as one per turn, a character can interrupt in every enemy turn. In the toughened fights, one per round instead of one per turn moved the custom party from 87% to 70%.
2. **Clashes of wills.** Is "Flame + Tier" the Flame wagered or the whole pool? Does the winner's Strike still roll to hit? Can a standard foe clash (only elites and Legends are said to hold interrupts)? The script uses the wager for the attacker, the whole pool for the defender, no roll, and no interrupts for standard foes.
3. **Guilty** (*Tenets*). Whether a foe becomes Guilty is up to the GM, and *Judgment*, *Arrest* and the rung 2 curse all hang on it. The script made a foe Guilty when it attacked a hurt or helpless character, or on a 30% roll otherwise. A line on what counts in a typical fight would help.
4. **Draw and Cut** is a Press and a Strike in one action. With the no-repeat rule, can you also make your normal Press? The script says yes (two Presses and one Strike), which is how the Cutter is clearly meant to play.
5. **Capstones and Tier IV "once a fight" actives** have no type, so it's unclear whether they take a loadout slot. The script didn't count them.
6. **Quickened** gives +1 Defense "on any turn you've teleported", but you're attacked on other characters' turns. Until your next turn?
7. **Tier shifting in the samples**: *Tea with Juggernaut Star* sends Tier III outriders against a Tier V party, which the Tier shifting rule says should run as mob members.
8. **Mobs**: the foe rules say a mob makes one attack a turn; `sim.py` lets it Press and Strike. It changed results by only a point or two.
9. **Halo-Bearer's Kindle rider** ("1 less Flame per transfer") doesn't say what a transfer of 1 costs. (The rider is gone since December 2026.)

## Proposals

These change the design, so they were for Ethan to decide. He picked 1 to 4, then 5; those, 6 (as the full-party foe rule), 7 and the first half of 8 are now in the rules (see [Round 2](#round-2-after-the-changes)). 10 is now a rule and 9 was dropped (see [Round 3](#round-3-the-december-2026-rules)).

1. **One interrupt per round, not per turn.** It halves off-turn decisions, matches the "once a round" wording on most interrupts, and reins in Fold Away, Grit Teeth and Shelter in Light in one move.
2. **Cut the universal gambits to Feint.** Move Disarm, Hook, Shove, Sweep, Find the flaw and Silence into trees and Disciplines (several already have their own versions). A Tier V turn drops from about 15 options to about 9.
3. **Make Declare automatic for an all-in Strike.** Wager everything and you get +Tier damage, and a miss loses everything. It's what players do anyway, and it removes one thing to say and decide each turn.
4. **Bring Signatures forward.** Either a Signature at Halo 6 (body-flame), or Halo +2 per spend. At Halo 6 the custom party's Signatures went from 0.2 to about 1 a fight at Tiers III and V.
5. **Gate Tier IV and V nukes behind Halo.** Capstones and the once-a-fight Tier IV actives need Halo 6 or more. Round 1 stops being a nova, and the fight builds the way the Halo track already promises.
6. **Tune foes against built parties, not the bare engine.** The quickest lever is foe offense: as it stands, foes Strike about once a round against a whole party. Options: foes gain +1 more Flame a turn, elites and Legends Strike at Guard − 2, or Legends get a free Strike at each phase change. Rerun `table.py scale` after any change; a Deadly fight should land at 35 to 65%. (The targets have [changed since](foes.md#building-a-fight).)
7. **Fix the outliers**: Fold Away costs 2 Flame or works on a d6 roll of 4–6; SHATTER divides its damage like Through Many (or is once a fight); Grit Teeth's mastery is once a round; extra Strikes from *Ten Thousand Lines* don't trigger first-Strike or per-Press riders again; The Word Unresisted affects only foes of a lower Tier.
8. **Scars cost more.** One Scar per session instead of per fight, or a Scar also uses up the character's interrupt for the rest of the fight.
9. **A floor on Guard.** Presses can't take Guard below 1 (or below the target's Tier).
10. **Legends**: let statuses stick for one of the Legend's turns before it can clear them, so status builds have a job against the biggest foes.

## Fixed in round 1

Two clear contradictions were fixed directly:

- **Legends clear one status a round.** The foe rules said both "each round" (the type table, and [Power scale](power-scale.md)) and "at the start of each of its turns" (the Legend rules). All three now say once a round.
- **Word-Smith's gambit Words** had no Flame cost in the core trait. They now cost 3 Flame and match the Red-White tree's BIND and FALL (FALL is Prone and Dazed in both places).
