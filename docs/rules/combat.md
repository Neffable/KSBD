---
title: Combat
---

# Combat

New to the game? Read [Learn to play](learn.md) first: it takes you through one turn with real numbers. This page has every combat rule, in the order you'll need them.

- **For your first fight**: from [Rounds and turns](#rounds-and-turns) to [Defeat and injury](#defeat-and-injury).
- **Once that feels easy**: [Halo](#halo), [Convictions](#convictions-in-a-fight), [Declare](#declare) and the [clash of wills](#clash-of-wills).
- **Look up when it comes up**: [turn slots](#turn-slots), [height](#height), [mounts](#mounts) and the [fine print](#fine-print).

## Rounds and turns

- A player character always acts first. Then sides alternate one character at a time. When one side runs out, the other finishes.
- On your turn you get **one free move** (one range band) and **two actions**. You can't use the same action or ability twice in a turn, so that's at most **one Press and one Strike**. A gambit takes the place of your Strike, except **Feint**, which takes the place of your Press.
- You may use **one interrupt per round**, on your turn or anyone else's. It comes back at the start of your turn. Every interrupt you own from your Discipline and your style trees is ready without taking a loadout slot, but you still pick only one per round.
- **Slow turn**: you may pass and act at the end of the round instead. Some techniques have stronger *charge* effects on a slow turn. A character made to **act last** (*Slow Time*) takes every turn it has that round after everyone else is done.

## Flame

Flame is your momentum in this fight. It starts at **Tier − 1**, rises at the start of each of your turns by **1 at Tiers I–II, 2 at Tiers III–IV and 3 at Tier V** (so nobody is ever stuck at zero, and Flame keeps pace with rising Guard), and caps at **10**. Flame over the cap turns into Halo at 2 for 1. It is lost at the end of the fight.

## The two attacks

**Press** · Press (builds Flame)

- Choose a foe in reach. **There's no roll: a Press always hits.**
- You gain **2 Flame**.
- The target's Guard drops by 1 until a Strike lands on them. This is what lets a party gang up on a big foe.

Boons, curses and bonuses to hit are only for attacks that roll: Strikes, gambits and spells. A Press doesn't use up a bonus or a curse on your "first" or "next" attack, and Defense doesn't stop it. [Cover](#range-bands) does: you can't Press someone in cover from Short or further. An ability that triggers when a Press hits always triggers. If an ability turns a Press aside (makes it miss, cancels it or takes its target out of reach), you gain 1 Flame and nothing else happens. Only then does a Press count as a miss.

??? note "Design note"

    A Press used to roll like a Strike. Ethan found that rolling for it didn't feel good and slowed the game down, so now only the attacks that hurt someone roll. In mock fights that takes a fight from about 37 attack rolls to 17, with no change to how many rounds it lasts. The [mock fights](playtest.md#a-press-without-a-roll) show what else moved to make room for it.

**Strike** · Strike (spends Flame to hurt someone)

- Choose how much Flame to wager. It must be at least the target's **Guard**.
- Roll d20 + your weapon's [to hit](equipment.md#weapons) + boons − curses against Defense.
- **Hit**: roll **1d6 for every 3 Flame you wagered**. Each Flame left over adds 1. Add your **damage bonus**, then take off the target's Armor: that's the damage. A *crit* (total 20+) adds your Tier. All the wagered Flame is spent.
- **Miss**: lose 1 Flame and keep the rest.

| Flame wagered | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **You roll** | 1 | 2 | 1d6 | 1d6 + 1 | 1d6 + 2 | 2d6 | 2d6 + 1 | 2d6 + 2 | 3d6 | 3d6 + 1 |

A typical turn is Press, then Strike if the Press got you enough Flame, so the satisfying build-and-release happens inside a single turn.

**Boons and curses** are extra dice for having the upper hand, or not having it. They go on any attack that rolls. They cancel one for one. Roll a d6 for each one left over and add the highest to your d20 (boons) or subtract it (curses). Scale, high ground and statuses such as Prone are the usual sources. The Play tab of the [character creator](creator.md) rolls this for you.

**Damage dice**
{ #damage-dice }

- **Foes roll the same way**, and so do mobs. A mob compares the whole total with its threshold.
- **An area rolls once.** Everyone it hits takes that roll. Each of them takes off their own Armor, and half damage is worked out at the end.
- **Work out damage in this order**: take off Armor, then halve it (once for each thing that halves it, such as Weakened and *Pillar of Basalt*), then take off set amounts, such as from *Tenets*.
- **Flame counted more than once** (*Splitting Blow*) is counted first, then turned into dice: a wager of 6 counted twice rolls 4d6.
- **Anything else that deals damage from a wager rolls it too**: a [clash's](#clash-of-wills) counter-Strike, a blow sent back by *the Turn*, a Strike you make as if you'd wagered Flame. Damage given as a plain number (2 for a hazard, your Tier) isn't rolled.
- **Roll the damage before anyone answers the hit.** An interrupt that softens or turns aside a hit can wait until the dice are down.

??? note "Design note"

    A Strike used to deal exactly the Flame wagered. It was fast, but Ethan wanted some luck in the damage without much more to work out. Three Flame makes a die because a d6 averages 3.5, so a Strike deals about what it did before, and foes keep their HP. The [mock fights](playtest.md#rolling-for-damage) show what moved.

## Guard, damage bonus, Armor, Defense

| Stat | What it does | Typical value |
| --- | --- | --- |
| **Defense** | Target number for attacks that roll. Set by Path, barely moved by Tier. | 6–10 |
| **Guard** | Minimum Flame to Strike you. 2 + Tier, +1 on the Breath Path. | Heroic 3–4, Demigod 6–7 |
| **Damage bonus** | Flat damage added to a Strike's dice. Equal to your Tier, plus your Tier again on the Edge Path, plus weapon/technique bonuses (see [Equipment](equipment.md)). When an ability just says “+1 damage”, your Strikes deal 1 more. Extra damage from different styles [adds up](styles.md#bonuses-add-up). | 1–7 |
| **Armor** | Subtracted from every instance of damage. | 0–4, more for a wall of iron |
| **HP** | Path base + 4 per Tier. You're **bloodied** at half or less, and some abilities care about that. | Heroic ~14–18, Demigod ~30–34 |
| **Vigor** | A temporary shield that takes damage before your HP does, capped at a quarter of HP. Comes mostly from Breath's Disciplines. | — |

**You always know a foe's Guard and its Flame**, as they stand right now, and how many bodies a mob has left. Guard tells you how much Flame a Strike needs, and Flame tells you how much the foe has to wager. Its Defense, Armor and other numbers stay with the GM until a roll or an ability gives them away.

## Range bands

There's no grid. Distance is counted in **range bands**, so a fight needs no map and no measuring.

| Band | Meaning | What reaches |
| --- | --- | --- |
| **Close** | Within arm's reach | Melee weapons and unarmed attacks |
| **Short** | A few quick steps away | Pulling weapons, thrown weapons, most Words and spells |
| **Medium** | Shouting distance | Bows, guns, spells |
| **Long** | Within sight | Bows, guns and long-range spells only |
| **Extreme** | Too far to touch without magic | Key powers and a few capstones |
| **Extreme +1**, **+2**… | One more for each band past Extreme | Whatever reaches Extreme, at −1 to hit for each |

Distance is always between two characters (or a character and a feature). Past Extreme you keep counting: Extreme +1, Extreme +2 and so on. An attack that reaches Extreme still reaches, with −1 to hit for each band past it. Keep it light: a sketch with the two sides facing each other, or index cards for places in the scene (a rooftop, an alley, a bridge), is plenty.

**Moving**

- **Move** · Move: change your band by one toward or away from one character.
- **Sprint** · Action: move one more band.
- **Withdraw** · Action + Move: if a foe is at Close with you, moving away takes an action as well as your free move. If you've already spent your free move this turn, it takes the action alone. Teleporting and *slip* effects ignore this, and a free move that ignores Withdraw costs only the free move.
- **Teleport**: put yourself at any band from a character, up to the range the ability gives (Medium unless it says otherwise).
- **Rush** · Press + Move: charge one band toward a foe and, if that puts you at Close, Press them as part of the same action. The charge makes that Press give **1 more Flame**. Until your next turn you're **Overextended**: −2 Defense. You can Rush into Difficult ground but not out of it. An ability that gives you a Rush for free, or as part of another action, doesn't spend your free move, but you're still Overextended.

**Push and pull**

- A **push** moves the target one band away from you; a **pull** moves it one band closer.
- You choose where it lands: any zone next to the target that's further from you. When you're both at Close, that's any zone next to yours except the one you just came from (you can't push it back past you). You can drive it into a hazard next to it.
- **Knockback**: when a Strike with a Smashing weapon crits, you can also push the target one band, free. It's your choice, made after the damage, and works like any other push.
- Pushing a foe into a **hazard** (fire, a drop, deep water, a spike wall) deals 2 damage, or the hazard's own damage if it's worse. Its tags can add more: see [Hazards](#hazards). 

**Areas**

| Area | Who it hits |
| --- | --- |
| **Burst** | The target and everyone at Close to it |
| **Sweep** | Every foe at Close to you |
| **Wave** | Every foe at one band you choose from you, up to the ability's range |
| **Field** | Everyone at Short or closer to you |

**In a line** means a straight line from you through your target, as far as the attack reaches. If your target is at Close, you choose the direction.

A Strike that hits an area deals **half damage** (round up) to each foe unless the ability says otherwise. Powers usable only once a fight deal full damage, and so does any area Strike a hero lands on a [mob](foes.md#building-a-foe).

**Features of the scene**

The GM names a few features at the start of a fight and says which band they're at (relative to the party). Some abilities add or remove them.

| Feature | Effect |
| --- | --- |
| **Cover** | Against attacks from Short or further: **light** cover +1 Defense, **heavy** cover +2, and no one can Press you from there. **Full** cover can't be attacked from Short or further at all |
| **High ground** | +1 boon on attacks against foes below you |
| **Difficult** | Stepping into it is a normal move; moving out of it takes your Sprint as well as your move |
| **Hazard** | Deals damage when you're pushed into it. A Lingering one also hurts you when you end your turn in it (see below) |
| **Concealment** | You can [Hide](#holding-back) here. Just standing in it does nothing |

**Cover.** Light cover hides a good part of you (a crate, a market stall, a railing). Heavy cover hides all but a head and an arm (a toll booth, a pillar, an arrow slit). Full cover hides you completely (inside a building, behind a high wall). It only counts against attacks from Short or further: at Close, cover gets in both fighters' way alike, so it does nothing. **No one can Press you in cover from Short or further**, foe or hero. They can still Strike you or use a gambit, against your higher Defense, or come to Close and Press you there. An attack that ignores cover gets past this too, but something that only lets your Strikes ignore cover doesn't help a Press. If an interrupt puts you in cover against a Press from range, the Press is turned aside. Full cover blocks attacks from Short or further, but it blocks yours too: if you attack out of it at Short or further, you lose it until your next turn. Cover only protects against attacks from the side it faces; the GM says so when a foe gets behind it. When a rule or ability grants "cover" without saying which, it's light cover.

### Hazards

Every hazard hurts when you're pushed into it: 2 damage, or its own damage if that's worse. The GM gives each hazard tags for whatever else it does. A hazard can have more than one tag (boiling oil is Lingering and Hindering), and one with no tags is Sharp. Only a Lingering hazard hurts you for staying in it. Standing next to a drop is safe; going over it isn't.

| Tag | What it adds | For example |
| --- | --- | --- |
| **Lingering** | Damage again every time you end your turn in it | Fire, lava, acid, poison gas, molten gold |
| **Falling** | You land Prone | A ledge, a gap in a bridge, over the side of an airship |
| **Hindering** | Moving out of it takes your Sprint as well as your move, as Difficult ground | Deep water, mud, tar |
| **Sharp** | Nothing: the push damage is all | A spike wall, broken glass, a wall of blades |

The edge of something is ordinary ground (a railing is light cover); the hazard is the place beyond it, the water or the fall. Stepping into a hazard on your own is a normal move and does no damage.

## Holding back

Everyone has five basic actions for a turn when attacking isn't worth it: you're out of range and don't want to close, you're hurt, or you're waiting for a foe to come to you. Each takes one action (its tag says whether it also spends your Press or your move), and none can be taken twice in a turn. Foes have them too.

- **Guard Up** · Action: +2 Defense until the start of your next turn. It cancels being Overextended.
- **Ready** · Press: name a foe. The first time before your next turn that it ends a move within your reach, or attacks you from within your reach, you Press it at once. This doesn't use your interrupt.
- **Gather** · Action: gain 1 Flame.
- **Hide** · Action: you become [Concealed](#statuses). You can only Hide in a band (a hex, on a map) that has the Concealment feature. You stay Concealed if you leave it, until you attack.
- **Aim** · Action + Move (you give up your free move this turn): your next ranged Strike this turn against a foe at Short or further gets **+1 boon**. Ranged means shot, thrown or cast with the Art, so a spear or a whip that reaches Short can't Aim, unless you throw it. Take it before you move; if you've already used your free move, you can't Aim.

??? note "Design note"

    These exist so a turn spent waiting still does something, and so charging in is a choice rather than the only option. They're single taps with nothing to work out.

## Gambits

A gambit is an attack that spends Flame for an effect instead of damage. One d20 roll against Defense; on a miss you lose 1 Flame. Most of those effects are on one short list of [statuses](#statuses).

**Everyone knows two gambits: Feint and Shove.** Everyone can also Unhorse a foe who is [riding](#mounts). The rest of your gambits come from your loadout, your Discipline and your weapon's tags, so the menu on your turn is short and is all on your sheet.

| Gambit | Flame | Effect on a hit | Who has it |
| --- | --- | --- | --- |
| Feint | 2 | The target is **Exposed** (see [Power scale](power-scale.md#how-tiers-interact-in-a-fight)). It uses your Press, so you can still Strike this turn | Everyone |
| Disarm | 3 | The target is [**Disarmed**](#disarmed) until it spends an action to get its weapon back | A Hooked weapon |
| Hook | 3 | Immobile (can't change band) until the end of their next turn | A Hooked or Flexible weapon |
| Pull | 2 | Drag 1 band toward you; into a hazard, 2 damage | A Pulling weapon |
| Shove | 3 (2 with a Smashing weapon) | Push 1 band; into a hazard, 2 damage | Everyone |
| Sweep | 4 | Prone and Dazed | A Smashing weapon |
| Unhorse | 3 (2 with a Hooked weapon) | A mounted target is thrown off: Prone at Close to its mount | Everyone |

Techniques create other gambits or make these cheaper.

## Statuses

One list of conditions serves every gambit, technique and tree node. A status lasts until the end of the target's next turn unless its source says otherwise. The biggest foes, Legends, can clear one a round (see [Foes](foes.md#foe-types)).

**Exposed lasts a round**: until the start of the next turn of whoever caused it, or until one Strike hits. If they caused it on someone else's turn, such as with an interrupt, it lasts until the end of their next turn, so they get a chance to use it.

| Status | Effect |
| --- | --- |
| **Bleeding** | Take 1 damage each time you spend an action or use an interrupt, until you spend an action to bind the wound (see [Bleeding](#bleeding)) |
| **Blinded** | Can't see past Close; a curse on attacks |
| **Concealed** | Attacks against you from Short or further take a curse, wherever you are. It ends when you attack. Anything that ignores Concealment ignores this too |
| **Dazed** | Only one action on your turn (the free move still works) |
| **Disarmed** | You've lost your weapon, and fight unarmed until you spend an action to get it back (see [Disarmed](#disarmed)) |
| **Exposed** | For one Strike, no Guard requirement and Scale is ignored (see [Power scale](power-scale.md#how-tiers-interact-in-a-fight)). Lasts a round if no Strike uses it |
| **Overextended** | −2 Defense until the start of your next turn (from a Rush) |
| **Hatred** | A curse on attacks that don't target the creature you hate |
| **Immobile** | Can't change band, even when pushed |
| **Pacified** | A curse on Strikes and gambits, and your Strikes can't be Declared |
| **Poison of the Hilt** | You can't hold back. Any living foe you drop dies, even if you or an ability would spare it. It lasts for as long as you know an ability that gives it (see [Sword Law](styles/sword-law.md#poison-of-the-hilt)) |
| **Poisoned** | Take 1 damage at the start of each of your turns until you spend an action to purge it |
| **Prone** | Attacks against you from Close get +1 boon; standing up takes your free move (a *Move*) |
| **Sealed** | Can't use interrupts, and can't use the Art or cast spells (they need a voice) |
| **Stunned** | No actions on your next turn, only the free move; attacks against you get +1 boon |
| **Total Concentration** | A status that helps you, from Ki Rata's *Single Point*. It breaks if you're Dazed, Stunned or lose a clash of wills, and comes back at the start of your next turn (see [Ki Rata](styles/ki-rata.md)) |
| **Vulnerable** | Take +2 damage from every hit |
| **Weakened** | Your Strikes deal half damage |

### Bleeding

Every effort opens the wound. You take 1 damage each time you spend an action or use an interrupt, so a full turn of two actions costs 2 HP.

- **When.** Once the action or interrupt is finished, so you always get to complete it, even if the damage drops you.
- **Armor doesn't reduce it.** Vigor soaks it as usual.
- **What counts.** Each action you spend: a Withdraw is one, and an ability that takes both your actions is two. Any interrupt counts, a [clash](#clash-of-wills) included, even one that an ability lets you use for free.
- **What doesn't.** Your free move, anything *Free*, a Press you made *Ready*, and an attack an ability gives you without spending an action or interrupt.
- **A mob** bleeds bodies: it loses one each time. It makes one attack a turn, so it usually has an action to spare to bind its wounds.
- **How long.** Until you spend an action to bind the wound, like [purging poison](#statuses). That action doesn't cost you 1 damage: the bleeding has stopped by the time it's finished. Bleeding twice is no worse than once.

### Disarmed

You've lost your weapon. You fight unarmed: no bonuses or tags from the weapon, you only reach Close, and you can't use abilities that need it. It lasts until you spend an action to get the weapon back.

- **What you lose.** Your weapon's to-hit bonus, its damage bonus and everything its tags give you. Bare hands count as a light weapon (+2 to hit, +0 damage).
- **What's in your other hand** stays there. A shield still protects you, and if you hold a [second weapon](equipment.md#what-you-hold), you fight with that instead of bare hands.
- **What needs the weapon.** Anything [tagged](styles.md#attack-tags) for a kind of attack your hands don't make (*Cut the Tendon* is Bladed, and an arrow needs a bow), and the powers of a relic, if the relic is the weapon you lost. Everything else still works, so a Cutter can still use *One Cut* with a fist.
- **A sorcerer's implement.** Whoever Disarms someone who uses the Art can take their [implement](art.md#implements) instead of their weapon. They keep the weapon, but can't spend their Will, and their attacks with the Art take a curse until they spend an action to get it back.
- **A foe** deals 2 less damage with its Strikes instead, only reaches Close, and can't use attacks that need the weapon.
- **No weapon, nothing to lose.** Unarmed fighters can't be Disarmed, and neither can beasts with claws and teeth, or a foe that attacks with fire or magic, unless its *Attacks* line gives it an implement. That line says what it fights with.

## A sample turn

A Tier I Edge/Cutter (Defense 10, Guard 3, damage bonus +2, starting Flame 0) faces a Tier II knight (Defense 7, Guard 5, Armor 2).

1. Her first turn. Start of turn: Flame 0 → 1.
2. **Press** (action 1): no roll. Flame 1 → 3, and the knight's Guard drops 5 → 4.
3. She can't Strike yet (she has 3, Guard is 4), so she puts her **Guard Up** (action 2): +2 Defense until her next turn. The knight takes its turn and misses her.
4. Her second turn: Flame 3 → 4. This time she uses her Press on a **Feint** (action 1), spending 2 Flame: rolls 11, a hit. The knight is Exposed until her next turn. Flame 2, Halo 1.
5. She still has her Strike, and could use the opening herself. But her ally has more Flame to put into it, so she **Gathers** (action 2): Flame 3.
6. The ally's turn, with 4 Flame. Because the knight is Exposed, the ally can **Strike** with any amount of Flame and ignores Scale. Wagering 3: rolls 9, a hit. Three Flame is 1d6, which comes up 4. Damage 4 + 1 damage bonus − 2 Armor = 3. The knight's Guard goes back to 5, and it isn't Exposed any more.

Each step is one attack roll at most, a die or two of damage, and some addition. The question on every turn is when to cash in.

## Defeat and injury

- At 0 HP you are **defeated** and take a **Wound**, which locks off a quarter of your full HP (rounded down) until it clears. A long rest clears one Wound, and downtime clears them all (see [Recovery](beyond-combat.md#recovery)). Four Wounds and the character is out of the story.
- Once per session, instead of being defeated, you may take a **[Scar](#scars)**: drop to 1 HP, and choose a lasting cost that you feel in every fight until it clears.
- **Rescue** · Action (3 Flame): an ally at Close brings you back at a quarter HP.
- One style lives on after this. Anyone who has [Head of John](styles/head-of-john.md#the-head-that-wont-die)'s three studs is *just a head* while they're down, and their fourth Wound kills only the body. If they came to the fight alone, the head gets one bite to win the body back.

### Scars

Choose one from the table. Its cost starts with your **next** fight, and lasts until it clears.

| Scar | What it costs you | How it clears |
| --- | --- | --- |
| **A broken weapon** | Your weapon or implement breaks, or the hand or voice you fight with. Every Strike you make deals less damage, whatever you use, spells too: 1 less at Tiers I and II, 2 at III and IV, 3 at V. | Have it remade by someone worth the trip. |
| **A lost name** | When you attack, you count as one Tier lower for Scale. | Win the name back, or earn a new one. |
| **A debt to a devil** | Take 1 [Debt](beyond-combat.md#debt-and-contracts), and start each fight down HP equal to your Tier + 1. | Pay off that Debt. |
| **A maimed leg** | −3 Defense. | A new leg, or a healer who can regrow it. |
| **A maimed eye** | −2 to hit. | A new eye, or a healer who can regrow it. |
| **A forgotten technique** | Roll for one of your Discipline's abilities, passives and interrupts included: you can't use it. From Tier IV, roll for two. | Find a teacher, or relearn it in downtime. |
| **A broken vow** | Your Convictions give you no Flame, and you have −1 to hit. | Make peace with the vow, or swear a new one. |
| **A shaken nerve** | The first time you're bloodied in each fight, you lose the actions on your next turn. You keep your free move. | Face whatever nearly killed you. |
| **A known weakness** | The first Strike against you in each fight can't miss. | Silence whoever is spreading it. |

- You can't take a Scar you already have, or the broken vow if your Convictions already give you no Flame.
- Nothing cancels a Scar's cost: a shaken nerve isn't a status, and *Iron Will* doesn't stop it.
- A Scar clears when the story does what the table says. You also clear one, of your choice, each time you climb a Tier.
- If something else gives you a Scar, choose it from the table too.

??? note "Design note"

    Each of these costs a party between 1 and 3 wins in every 100 fights, and someone fighting alone about 5, so the choice is about your story ([the test](playtest.md#scars)). A Wound costs about twice as much.

## Halo

Halo is a 0–10 track for how brightly your atum is burning. Elites and Legends build it too ([Foes](foes.md#building-a-foe)); standard foes and mobs don't. It rises by 1 each time you spend Flame on a Strike, gambit or technique (once per action, not per point), and from overflow Flame. It **cools rather than resets**: when a fight ends, Halo drops by 2, and never stays above 5, so body-flame always has to be lit again in the new fight. A **long rest** or downtime puts it out (back to 0). Back-to-back fights start warmer, and running hot through a city has a cost: your atum is still showing when the next trouble finds you. Anything that starts you at a set Halo (*Already Burning* at Presence 3, Soul Flame, Kindled and the like) is a minimum: if you are carrying more, keep it. The steps reuse the lore's atum tells:

| Halo | Tell | Effect |
| --- | --- | --- |
| 0 | Unlit | — |
| 1–2 | Spark: eyes or brand glow | Nothing yet |
| 3–5 | Halo: a ring or aura of light | Your **Discipline's active effect** turns on at 3, or at the level it names |
| 6–9 | Body-flame: smokeless fire over the body | Active effect improves; you can't use stealth, unless your active effect gives you Concealment. Lower-Tier enemies are **shaken**: the first attack each of them makes against you each round takes a curse. This works both ways: an elite or Legend at Halo 6+ shakes lower-Tier characters. You may use your **Signature**, which drops Halo to 0 once it's finished, and your **big powers**: capstones and Tier IV actives that work once a fight or once a story (these don't lower Halo). |
| 10 | Golden or iconic | As 6–9, but a Signature used at Halo 10 drops Halo only to 5. |

**When Halo drops.** Your Halo drops when your Signature is finished, not when you start it, so your Halo active and body-flame still count during it. Halo you gain in the meantime goes too. If the Signature lasts past your turn, as *Perfect Counter* does, your Halo stays up until the start of your next turn. *Cut the Moment* drops it after its last extra turn. You can't use another Signature until your Halo has dropped. With *Never Goes Out* (Presence 5, from Tier III) it only drops to 3.

So a fight visibly heats up: the Signature and the big Tier IV and V powers come out when the fight earns them (around round 2 or 3) rather than in the first turn.

## Convictions in a fight

Acting on one of your [Convictions](beyond-combat.md#convictions) gives **+1 Flame**, at most once per character per round.

## Declare

Will decides fights in KSBD. When you wager **all** your Flame on a Strike, it's **Declared**: there's nothing to decide, you just say out loud what your will makes true ("this blow ends him").

- **Hit**: add your Tier to the damage again.
- **Miss**: lose **all** your Flame, not just 1.
- Some techniques make a Strike count as Declared without going all in.
- Characters with the Royalty Creed get 2 Flame back when a Declared Strike hits (see [Creeds](beyond-combat.md#creeds)).

## Clash of wills

When a Strike is aimed at you and you have Flame, you may spend your interrupt to **clash**. You wager any amount of Flame against the Flame behind the Strike, and **the higher wager wins**. Tier doesn't count. A few abilities add to your side, so the rules below talk about your *total*: your wager, plus anything they add.

- You clash **before the attack roll**, once the attacker has named the target and its wager. A clash replaces the roll: nobody rolls to hit.
- **If the attacker's total is higher**, they win: their Strike lands as normal, and the clasher's wager is spent for nothing.
- **If the totals are equal**, the clash is a stand-off: the Strike is cancelled and both wagers are spent, but nobody wins and there's no counter-Strike.
- **If the clasher's total is higher**, they win: the Strike is cancelled and the attacker's wager is spent for nothing, and the clasher's **counter-Strike** lands on the attacker with no roll. It deals only the **winning margin** (your total − theirs) + your damage bonus, minus Armor. Roll the margin as if it were wagered Flame: win by 1 or 2 and it's just that number, win by 3 and it's 1d6. Matching the attacker turns the blow aside; to really hurt someone with a counter you have to outbid them heavily, which costs more Flame than striking on your own turn.
- Abilities that cancel something with a clash (*Cut the Spell*, *Shout Down*) do it on a stand-off too. Abilities that pay off when you **win** a clash need the higher total.
- **Range.** Anyone can clash a Strike aimed at them, from any range, but the counter-Strike is your own attack, so it only lands if the attacker is within your reach. Clash an archer at Long with a sword and you turn the arrow aside; that's all.
- One clash per round, and a clash can't itself be clashed. The one exception is *Overbear* (a [Duellist](disciplines.md#duellist) ability, and a few foes): the attacker spends their interrupt to add Flame to their total once, after the clasher bids, when the clasher has matched or beaten them. Check the attacker's sheet before you bid. A few other abilities bend the clash without breaking this rule: *Hidden Reserve* (Duellist) keeps the attacker's wager secret until the clasher bids, *Shared Wager* ([Pilgrim Fist](styles.md#pilgrim-fist)) lets an ally at Close add Flame to either side's total, *False Opening* ([Pankrash](styles.md#pankrash-circle-fighting)) refunds half the wager of an attacker whose Strike is cancelled, *Brow Takes the Answer* ([Head of John](styles.md#head-of-john)) takes the damage out of a counter-Strike, and *Crimson Flush* ([Demon Flips the Cart](styles.md#demon-flips-the-cart)) burns a foe that stops your Strike. Contesting a Key's Authority uses the same rule (see [Keys](keys.md)).
- [Pankrash Circle Fighting](styles.md#pankrash-circle-fighting) has an answer of its own, *the Turn*. It comes earlier, before the attacker says its wager: the GM settles the wager in secret, then both sides show. A blow that's turned deals the attacker's own damage (the wager's dice and its damage bonus, minus the Armor of whoever it hits), and the wager is spent. A Strike someone tried to turn can't be clashed as well.
- **Sorcery can't be clashed**, except by another sorcerer.

### You can't parry a lie

A sword stops a sword. It doesn't stop a spell.

- **Sorcery** is anything made with the Art, black flame, or magical fire, light or cold, whether it's a Strike, a gambit or an Area. That covers every spell and every attack an [Art Discipline](disciplines.md#art) gives. A blade, a fist or a bullet isn't sorcery, even when a sorcerer adds their Will to it. If it isn't clear, the GM decides.
- **It can't be clashed.** No ability can make it miss, cancel it or send it back, and no interrupt can curse it or add to your Defense against it, unless that ability is the Art itself or says it works on sorcery, spells or the Art.
- **You can still take it.** Your Defense, Armor and passive bonuses count as usual. So do interrupts that take damage off a hit, move you out of the way, or put somebody else in front of it.
- **Will against will.** Characters on the Art Path, and foes that fight with sorcery, can clash a sorcery Strike as usual.
- **It works both ways.** Enemy fighters can't clash or parry your spells either.

| What answers sorcery | Where it comes from |
| --- | --- |
| *Cut the Spell* | [Art of Cutting](styles.md#the-art-of-cutting) |
| *Turn the Word*, *Stone Doesn't Answer*, *Nothing Gets Past* | [Diamond Soul](styles.md#diamond-soul) |
| *Refuse* | [Twenty Five Purities Path](styles.md#twenty-five-purities-path) |
| *Cut the Arrow*, with Talent B | [Cutter](disciplines.md#cutter) |
| Turn spells, *Fold Away*, *Lovely Lie*, *Shout Down* | [The Art](art.md) and its Disciplines |
| *Turn It Back*, *Silence of Thorns* | [Relics](relic-catalogue.md) |
| Sealing or gagging the sorcerer, or taking their implement | Anyone who can do it |

## Turn slots

Every ability that you use, rather than one that's always on, carries a **turn slot** tag: the part of your turn it spends. You'll find it in the Type column of every ability table (*Active · Strike*), after the name in a feature (*Signature, Paid in Blood* · Strike), and on the creator, the character sheet and the Play page.

| Tag | What it spends |
| --- | --- |
| **Strike** | One action, and it's your Strike this turn. Every gambit but Feint is a Strike, so gambits don't repeat the tag. |
| **Press** | One action, and it's your Press this turn. A [Feint](#gambits) spends it too, though it isn't a Press: it gives no Flame and doesn't lower Guard. |
| **Action** | One of your two actions, and nothing else. |
| **Move** | Your free move. It's also what [loading](equipment.md#loading) a gun costs. |
| **Interrupt** | Your one interrupt a round. Every interrupt is tagged by its type. |
| **Free** | No action and no slot. The text says how often (once a turn, once a fight). |

Tags join with **+** when an ability spends more than one: *Press + Move* is a Rush, *Strike + Action* takes both actions with the Strike as one of them. Unless the text says otherwise, an ability that spends both your Press and your Strike (*Press + Strike*) still takes a single action. A Flame cost follows in brackets: *Gambit (3 Flame)*, *Active · Action (4 Flame)*. Passives, upgrades and Forms have no turn slot: they're always on, or add to the ability they name. A style ability may also carry an [attack tag](equipment.md#attack-tags), such as Bladed: a passive with one works only for attacks with that tag, and anything else with one needs a weapon that has it (see [Martial style trees](styles.md#attack-tags)).

## Height

Only someone who can fly leaves the ground: an angel with its wings out, someone with [*Flight*](styles.md#flying-snow) or on [*Ride the Blade*](styles.md#sword-souls), the rider of a flying mount, a foe whose stat block says it flies. Height is counted in the same bands as distance. One band up is Short from the ground, two is Medium, three is Long.

- **Going up or down** is moving. Each band costs what any other band costs: your free move, then a Sprint. One across and one up is two bands.
- **Range** between two characters is the larger of the distance across and the difference in height. A flyer two bands up and one band across is at Medium.
- **How high.** Long, under an open sky. Indoors the roof is at Short, and somewhere cramped there's no room to fly at all.
- **In the air** you have high ground on anyone lower. Hazards, Difficult ground and traps set on the ground don't touch you, and you get no cover. Leaving Close never takes a Withdraw when you can fly.
- **Swooping.** If you attack someone lower with anything but a ranged attack, a thrown weapon or the Art, you come down to their height as you hit. The attack still has high ground. Once you've attacked, you can't go up until your next turn.
- **Falling.** If you're knocked Prone, Stunned or can't fly any more while you're in the air, you fall. You take 2 damage for each band and you're Prone. If there's a hazard underneath, take its damage instead if that's worse. If a technique puts you at Close with someone in the air and you can't fly, you're up there for that attack and fall once it's done.
- **Pulled down.** A pull from below brings a flyer down one band, with no fall.

??? note "Design note"

    Height is Ethan's idea, and so is counting past Extreme. It uses the bands you already know, so there's nothing new to measure. Swooping is there so that a flyer can't hit people with a sword all fight while nobody on the ground can answer. A gambit called Bring Down, which let anyone knock a flyer out of the air, was taken out at Ethan's request.

## Mounts

A mount is anything you ride that moves under its own power: a horse, a giant lizard, a motorbike, a bound shade. Anyone can ride one. A rider and a mount share **one place and one turn**. The mount has no turn of its own, and anything that moves, pushes or pulls one of you moves both.

- **Getting on** takes your free move, at Close to the mount. You can do it while Prone, and it stands you up. Getting off is free.
- **Riding.** Once a turn, you can Sprint without spending an action.
- **In the saddle.** You get +1 Defense against attacks made at Close by foes on foot, unless their attacks reach Short or further.
- **Falling off.** If you become Prone, you fall off. You land at Close to the mount.
- **Tight spaces.** In a stairwell, a cellar or a packed crowd, you lose the free Sprint and the Defense. The GM can say that a mount doesn't fit at all.
- **Passengers.** An ordinary mount carries one more person, and a big one carries four. A passenger moves when you do and takes their own turns, but gets nothing else from the mount. Everyone aboard falls when it goes down.

**Hurting the mount.** A mount has HP equal to 4 + its rider's Tier × 2, no Armor, and its rider's Defense and Guard. A foe can attack it instead of you. An Area that hits you both only hurts you. At 0 HP the mount **goes down**: you take 2 damage and you're Prone. It isn't dead. An ordinary mount that went down can be ridden again after a rest, and one still standing has all its HP back after each fight.

**Flying and huge mounts.** A flying mount crosses drops, water and Difficult ground, leaves Close without a Withdraw, and can go up and down (see [Height](#height)). If it goes down in the air, or you're thrown off up there, you [fall](#height) as well. On a huge mount, such as a war elephant, you and foes on foot can only reach each other at Close with attacks that reach Short or further.

**Foes who ride.** A foe's stat block already counts its mount, so don't add anything. Unhorse still works on it: it loses any ability that comes from its mount until it spends its free move to get back on.

??? note "Design note"

    A rider and mount share one place and one turn so that riding adds nothing to keep track of. Being mounted doesn't make your attacks hit harder, on purpose: hitting harder from the saddle belongs to the [Rider of the Endless Path](styles.md#rider-of-the-endless-path).

## Fine print

These only matter once you own an ability that uses them.

- **Changing Form.** If you know more than one Form, you can spend an action to switch to another (*Change Form*, once a turn). You can also drop your Form and stand in none, which is free, once a turn, before you attack. See [Martial style trees](styles.md#change-form).
- **Extra Strikes.** A Strike that a technique gives you outside your two actions (*Terrible Sight*, *Take Its Skull* and the like) is a plain Strike: riders that count your first Strike, your Presses this turn or a foe falling (*One Cut*, *A Few Serious Blows*) don't apply to it again.
- **Given actions.** An action someone gives you (from *Quicken*, or *Haste*'s talent) can't be used to give another one, so two characters can't pass it back and forth.
- **Sheathing.** *Return to the Scabbard* in [The Art of Cutting](styles.md#the-art-of-cutting) resets every rider that counts your first Strike of the fight (*A Few Serious Blows*, *Blade at Rest* and the like): your next Strike counts as your first again. Riders that count your first attack, not your first Strike, don't reset, and neither does anything tied to the first turn of the fight (*Thought Is Slower*). Riders that work once per foe or once a round aren't affected. It also makes a Cutter's [*Draw and Cut*](disciplines.md#cutter) ready again. A Cutter's own sheathe, an action that *Draw and Cut*'s mastery makes free, does only that: it readies *Draw and Cut* and resets nothing else.

??? note "Design note: how fast a turn should be"

    Per attack: one d20 against Defense, then on a hit a few d6s (three at most from an ordinary wager) and flat numbers. Per character per attack: at most **one technique** from the attacker and **one interrupt** from the defender, and each character has one interrupt a round. Resources tracked in a fight: HP/vigor, Flame, Halo, interrupts (plus Debt, if you borrow).
