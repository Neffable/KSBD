---
title: Simulated playtest
---

# Simulated playtest

!!! warning "Draft"

    These rules are an early design draft, not a finished game. Numbers are starting guesses that still need playtesting, and anything here may change.

There's no table yet, so this round of playtesting was done by simulation. Eight characters were built with the creator's rules at Tiers I, III and V and sent into the fifteen [sample encounters](compendium/encounters.md). Unlike the earlier [mock fights](playtest.md), which used a bare engine, these characters fight with their real Discipline abilities, tree nodes, Halo, Signatures, Declare, clashes of wills, interrupts and statuses, and the foes use the moves in their stat blocks. Three fights are written out below turn by turn, the way a table would play them; the rest were run thousands of times for win rates and for a count of how many choices a turn really offers.

The script is `tools/combat-sim/table.py` in the repository. `python3 tools/combat-sim/table.py log "<encounter>" <seed> templates` prints a fight like the ones below; `scale` and `variants` print the tables.

## The parties

Each character was built at Tier I with 12 XP, then climbed on paper to Tier III (24 XP) and Tier V (48 XP), buying what a player chasing that concept would buy. The Tier III and V builds are also used for Tiers II and IV, with that Tier's numbers.

**Templates** (the creator's starting templates, grown):

| Character | Build | Tier I | Tier V loadout |
| --- | --- | --- | --- |
| **Ithiel**, angel of the Thorn | Iron / Wall of Throne, Krayu Mat and Aguray Mat | Def 5, HP 20, Guard 5, Armor 2 | Judgment, Twin Soul Form, Petal Shield, Blossoming Fire, Aguray Mat, Ten Thousand Places, capstone *What They Would Wreak Upon Flesh* |
| **Mathra**, Maya-style cutter | Edge / Cutter, The Art of Cutting | Def 11, HP 13, Guard 3 | Draw and Cut, Through the Guard, both keystones and the *Bladeless Cut* capstone |
| **Gub**, Iron Monk brawler | Breath / Iron Monk, Pankrash Circle Fighting | Def 8, HP 19, Guard 3, Armor 2 | Bottle to the Head, Artless Strike, Mockery, Hundred Fists, The Beetle Cuts the Lion, capstone *Royalty Has No Steps* |
| **Seo**, White Hand sorcerer | Art / White Hand, White Art | Def 7, HP 15, Guard 3 | Blink Strike, Haste, Slow Time, Space Cut, Pocket of Now, Hasten |

**Custom builds** (one Discipline per Path that the templates don't use):

| Character | Build | Tier I | Tier V loadout |
| --- | --- | --- | --- |
| **Grest**, devil brawler | Iron / Belligerent Knight, Pattram Sword Hand | Def 5, HP 20, Guard 4, Armor 2 | Bloody Charge, Belligerent Oath, Cleave Bone, Sever Rock, Terrible Sight, Knight's Fury |
| **Nim**, goblin hunter | Edge / The Hunter (template), The Shadow Arts | Def 11, HP 13, Guard 4 | Hamstring, Paralysing Dose, Black Lotus, Four Knives, Pack, Wasp's Eye |
| **Ama**, cultivator | Breath / Halo-Bearer, Medicine Palm | Def 8, HP 18, Guard 4 | Wrong Meridian, Vigor Wash, Flame Lance, Stop the Heart, Re-align, Rekindle |
| **Ves**, sorcerer of Words | Art / Word-Smith, Red-White Art | Def 8, HP 15, Guard 3 | PERISH, BURN, FALL, SHATTER, House of Mirrors, BREAK |

## How the simulation plays

- **Players**: each character follows a short priority list built from their sheet: use the Signature at Halo 10; rescue a fallen ally; use a support technique when it's worth an action; Strike once Flame covers Guard (or the target is Exposed), with the best technique on the list; otherwise a gambit from the loadout, then a Press. Declare when the hit chance is about 70% or better. Interrupts fire when they would help. It's a sensible player, not a perfect one.
- **The GM**: foes Press, then Strike once their Flame covers Guard, at a random character among the nearest. Their moves come from the stat block text: Poisoned on a Strike, reach, gambits, phase changes, Signatures when bloodied. Elites hold one interrupt a round, Legends one per player character, and they clash when they'd win.
- **Range bands** are one line: two creatures are at Close when they share a band. Most fights end as one scrum, so a Burst catches each other foe in it on a 50% roll.
- **Left out**: terrain features, illusions, traps, out-of-combat setups and once-a-story powers.
- **Check against the old engine**: with bare characters (no abilities, no Declare, no Scars) this script's results land within about 10 points of the [compendium's](compendium/encounters.md#results) on every encounter, so the foe side matches what was tuned before.

## Battle logs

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
- Ves's *PERISH* adds the Will die to both the hit and the damage. After a foe drops, the Will die resets to 6, and the next *PERISH* hits Red Tusked Saar for 21, more than his full 18 HP.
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

## Results at scale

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

## How many choices a turn really involves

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

## What feels off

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
9. **Halo-Bearer's Kindle rider** ("1 less Flame per transfer") doesn't say what a transfer of 1 costs.

## Proposals

These change the design, so they're for Ethan to decide. Nothing below is in the rules yet.

1. **One interrupt per round, not per turn.** It halves off-turn decisions, matches the "once a round" wording on most interrupts, and reins in Fold Away, Grit Teeth and Shelter in Light in one move.
2. **Cut the universal gambits to Feint.** Move Disarm, Hook, Shove, Sweep, Find the flaw and Silence into trees and Disciplines (several already have their own versions). A Tier V turn drops from about 15 options to about 9.
3. **Make Declare automatic for an all-in Strike.** Wager everything and you get +Tier damage, and a miss loses everything. It's what players do anyway, and it removes one thing to say and decide each turn.
4. **Bring Signatures forward.** Either a Signature at Halo 6 (body-flame), or Halo +2 per spend. At Halo 6 the custom party's Signatures went from 0.2 to about 1 a fight at Tiers III and V.
5. **Gate Tier IV and V nukes behind Halo.** Capstones and the once-a-fight Tier IV actives need Halo 6 or more. Round 1 stops being a nova, and the fight builds the way the Halo track already promises.
6. **Tune foes against built parties, not the bare engine.** The quickest lever is foe offense: as it stands, foes Strike about once a round against a whole party. Options: foes gain +1 more Flame a turn, elites and Legends Strike at Guard − 2, or Legends get a free Strike at each phase change. Rerun `table.py scale` after any change; a Deadly fight should land at 35 to 65%.
7. **Fix the outliers**: Fold Away costs 2 Flame or works on a d6 roll of 4–6; SHATTER divides its damage like Through Many (or is once a fight); Grit Teeth's mastery is once a round; extra Strikes from *Ten Thousand Lines* don't trigger first-Strike or per-Press riders again; The Word Unresisted affects only foes of a lower Tier.
8. **Scars cost more.** One Scar per session instead of per fight, or a Scar also uses up the character's interrupt for the rest of the fight.
9. **A floor on Guard.** Presses can't take Guard below 1 (or below the target's Tier).
10. **Legends**: let statuses stick for one of the Legend's turns before it can clear them, so status builds have a job against the biggest foes.

## Fixed in this round

Two clear contradictions were fixed directly:

- **Legends clear one status a round.** The foe rules said both "each round" (the type table, and [Power scale](power-scale.md)) and "at the start of each of its turns" (the Legend rules). All three now say once a round.
- **Word-Smith's gambit Words** had no Flame cost in the core trait. They now cost 3 Flame and match the Red-White tree's BIND and FALL (FALL is Prone and Dazed in both places).
