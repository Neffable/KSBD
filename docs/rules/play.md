---
title: Play a fight
hide:
  - navigation
  - toc
---

# Play a fight

!!! warning "Draft"

    This is a first version. It plays the draft rules and will change with them. Only the six quick-start heroes at Tier I and five compendium encounters are in it so far.

!!! tip "Play it as an app"

    **[Open the full-screen app](../app/index.md)**: the same fights without the site around them. On a phone the map fills the screen, your actions sit in a bar at the bottom, and details, foes, the scene and the log slide up when you need them. Add it to your home screen (Share, then *Add to Home Screen* on an iPhone) and it opens like an app.

Pick a party of quick-start heroes from the [character creator](creator.md) (or your own characters: see below), pick a fight from the [sample encounters](compendium/encounters.md), and play it against the computer, with a party or solo. You choose who acts on your side's turn, the foes play themselves, and every roll is shown in the combat log. Tap a foe (on the map or in the Target row) to target it, then tap an action: a card shows what it does, what it costs and your chance to hit, with a button to use it (you can turn that step off on the setup screen). Actions are colour-coded: red attacks, purple gambits, blue support, teal movement, grey other. Your hero's resources sit above the actions: HP and vigor, Flame, Halo, Will, what's left of the turn, and once-a-fight powers. Nothing leaves your browser.

<noscript><p>Play mode needs JavaScript.</p></noscript>

<div id="ksbd-play" markdown="0"></div>

<!-- ksbd-play -->

## What the computer handles

The page follows [Combat](combat.md): rounds alternate one character at a time from your side, a free move and two actions a turn, one Press and one Strike (or gambit), Flame by Tier, Guard lowered by Presses, Declared Strikes, crits on 20+, boons and curses, Scale, Halo, statuses, one interrupt a round and clashes of wills. Foes use the [full-party changes](foes.md#building-a-foe) (a quarter more HP, +Tier to hit, +3 × Tier Edge), mobs follow the mob rules (threshold, bodies, routing at half), and smaller parties face fewer foes.

**How the foes fight.** On its turn a foe looks at every hero and every zone it can reach (where it stands, one step on its free move, a second on a Sprint) and picks the pair that hurts your party most for the least risk. It counts its real chance to hit, with cover, Guard Up, Concealment and high ground; a hero whose Guard has been Pressed down, who is Exposed or bloodied, whom a Strike would drop, or whom its side already attacked this round (it gangs up); and a hero at Halo 6. A Strike that would drop a hero goes in at once. Foes that fight at range keep their distance and take high ground, cover and smoke; every foe keeps out of Difficult ground it would be stuck in, pays an action to Withdraw from Close (a skirmisher steps back for free, into the safest zone next door), and a leader with its gang still standing hangs back. Without the Flame to Strike, a foe shoves a hero standing next to a hazard into it. With actions left and nothing worth attacking, it holds back: Ready against a hero who could come into reach, Guard Up when heroes can reach it or it's bloodied, otherwise Gather. The foe with the best opening acts first.

**Moving and targeting on the map.** Drag your hero's token onto a lit zone to move there (or tap the zone). Pick an action, then tap a lit foe on the map to use it on them: a plain action starts at once, one with a wager opens its wager card on that foe. Every wager card works like Draw and Cut's: your Flame, the lowest and highest wager and why, then one button per amount with the damage it would roughly deal, so a single tap picks the amount and attacks. You can also pick *Sprint* or *Rush* first: the map then lights only the zones that action reaches, and you tap one or drag your hero onto it (for Rush, drag into the zone of the foe you're charging).

**Hotbar.** Your party sits at the top as portrait cards (HP ring, Flame, Halo); a gold glow means that hero can act, so tap the card to pick them. Each action is a tile with an icon, its Flame cost in the corner and the turn slot it takes. Greyed tiles say why they can't be used yet, and striped ones are already used this turn. Hover a tile (or long-press it on a phone) for what it does and your chance to hit the targeted foe. On a keyboard, 1 to 9 and 0 pick the numbered tiles, Esc backs out, and Ctrl+Z undoes.

**Previews on the map.** Hover an action tile, or pick an action, and the map shows what it would touch before you commit: every foe you could use it on with your chance to hit, the target's zone in red, where a Shove (or a Smashing crit) would push them in gold (⚠ marks a hazard), where you'd land after a Blink Strike, and the allies a Shield Wall or Petal Shield would cover.

**Living scenes.** Every fight changes as it goes on. In the alley a lamp falls and the fire spreads to the crates, the toll booth on the Broken Bridge collapses and the mid deck sags, fat catches fire in the Hollows butchery, the spice stalls burn in Praman's market and the airship's engine catches fire. A banner and the log say when it happens, the zone changes on the map, and the scene list shows what's coming ("From round 3") and what's gone. Hits flash and shake the token, crits shake the map, and the fallen burst away. Sound effects are made in your browser (no files): 🔊 in the top bar turns them off.

**Stat cards.** Hover any character on the map (or long-press it on a phone) for its full card: HP or bodies, Flame and Halo, Defense, Guard (with what lowered it), Edge, Armor, reach and to-hit, every status with how long it lasts, its abilities, and, from the acting hero, the range and your chance to Press it. The Foes sheet on a phone shows the same cards. A status that points at someone names them: Hatred shows who it hates, a Quarry shows its hunter, a hold shows the holder, and other statuses name who put them there. Hover the status (or open the card) and a dashed gold line joins the two characters on the map.

**Reading the log.** Each line of the combat log has an icon (🗡 Strike, ✊ Press, 💨 miss, 🩸 damage, 💀 defeat, ✨ status, 👣 movement, 🔥 Flame or a scene change) and a colour band for its side. Lines marked ⓘ show the maths when you hover them (tap on a phone): the d20, to-hit bonus, boon or curse dice and why, Defense and what it's made of, and what you needed; damage lines break down wager + Edge, every bonus, Armor, Cover and vigor.

**Undo.** On your turn, *↶ Undo* (beside *End turn*) takes back your last move or action, one step at a time, back to the start of the turn. Dice stay rolled: an attack you take back and make again gets the same roll, so undo fixes a misclick, not a bad roll. Once you end the turn, it's done.

**Solo.** Pick *Solo (one hero)* on the setup screen, or just take one hero. A hero fighting alone is a **Lone Hero**: half again their max HP and +2 starting Flame. The foes are the one-hero version of the fight without the full-party bonus HP (mobs keep their smallest size), and an elite acts once a round instead of twice, with three quarters of its HP. In all-AI test fights (December 2026, 60 per hero and fight) a lone hero wins the alley almost every time, Praman and the Hollows about nine times in ten, the bridge about four times in five, and Oscar's betrayal about a third of the time (Nix two in three, Seo almost never). See [Simulated playtest](simulated-playtest.md#solo-play-mode).

Each fight is played on a drawing of the place (the bridge over the canal, the alley, the butchery, the market over the god's face, the airship deck), split into zones drawn as hexes: a toll booth, a railing, a blood channel, a cloud of smoke. Each zone is one hex, and hexes that share an edge are linked (up to six neighbours, with no corner-only touches to argue over); range is the number of steps between two zones, so the band names stay the same as at the table: your own zone is Close, the next one Short, two steps Medium, and so on. Each zone shows its range from whoever's turn it is, or from the last character you tapped. On a phone the drawing turns on its side so the whole place fits the screen. On your turn the zones you can step into light up and say what the step costs (a move, a Withdraw, a Sprint, Difficult ground) and what you'd find there (a hazard, Cover, a foe in reach). Tap one to take that step. The move buttons under the actions list the same zones by name. Foes within your weapon's reach get a dashed ring, tokens slide when they move, and a token shakes when it's hit or shoved. Every attack flashes a line from attacker to target, and damage, Miss, Crit, Flame gained and new statuses float up over the tokens. Tap a zone's name for a card with its features, who is there and how far it is; long-press a token (or hover over it with a mouse) for its full card.

Each fight has the [scene features](combat.md#range-bands-exalted) from its compendium entry, shown as markers in their zones and listed under the board: light cover gives +1 Defense and heavy cover +2 against attacks from Short or further, high ground gives a boon, stepping into Difficult ground is a normal move but getting out of it takes your Sprint as well, hazards hurt anyone shoved into them or ending a turn there, and Concealment curses attacks from Medium or further. The computer's own characters won't walk into a hazard. Some features start later, like the panicking crowd in round 2.

Each hero plays with their Discipline abilities, Form, tree nodes, Path mechanic, Halo 3 effect and Signature, as on their creator template. The angel's tenets are judged by the computer: a foe becomes Guilty when it attacks someone who is bloodied, Prone, Stunned or Immobile. When a foe attacks one of your heroes, you're asked whether to react (clash, *Plant the Staff*, *Fold Away*, the Turn spells, *Anything Is a Weapon*); turn that off in the options and the computer reacts for you. The clash card marks every wager that would lose, and *Back* returns to the reaction card without spending Flame or your interrupt (if no wager can win, the clash drops off the list).

**Convictions.** Each hero has the Major Conviction from their template, and the computer judges it by one trigger shown on the setup screen (Mathra's *I will master the cut* fires on a Declared Strike, for example). Your own characters bring their Major Conviction from the creator, and you pick its trigger on the setup screen: attacking a foe that has already attacked the party, shielding or rescuing an ally, a Declared Strike, dropping a foe, attacking while bloodied, or using your Signature. Acting on it gives +1 Flame, once a round.

**Defeat, Scars and Wounds.** When a hero you play drops to 0 HP and hasn't used their Scar this session, you choose: take a Scar (stay up at 1 HP and pick its cost: a broken weapon, a lost name, a hurt ally or a debt to a devil) or fall and take a Wound, keeping the Scar for later. Heroes the computer plays always take the Scar. A used Scar stays used between fights until you press *New session* on the setup screen. Otherwise each defeat is a Wound. Wounds stay between fights in this browser, each locking a quarter of the hero's HP, until you take a long rest on the setup screen. Four Wounds and the hero is out of the story. Halo carries over the same way: it cools by 2 after each fight (never above 5), and a short or long rest on the setup screen puts it out. At Halo 6 or more, lower-Tier enemies are shaken (a curse on their first attack each round against them). Elites build Halo too and show it on their token and stat card, so Oscar (Tier II) shakes Tier I heroes once he reaches Halo 6.

**Signatures.** Heroes use theirs at Halo 6. Foes that have one use it once, when bloodied or (for an elite) at Halo 6, whichever comes first: Oscar's *Betrayal* in **Oscar's betrayal**, a Tier II fight that plays Deadly. Seo leaves a shade behind when teleporting at Halo 3 and can swap places with it when attacked.

**Between turns.** The bar above the map shows who has acted this round. The fight is saved in your browser at the start of each turn, so a reload can pick it up again from the setup screen. When a fight ends you get a summary: damage dealt and taken, Flame wagered, hits, Wounds and the turning points.

**Not in this version yet:** abilities that add or remove features, the Hollows lamp, the compendium's hired killers in Oscar's fight, and Tiers above I for heroes.

## Your own characters

Every character you name in the [character creator](creator.md) is copied, on this device, to the **Your characters** list on the setup screen, at its own Tier. Its Defense, HP, Guard, Edge, Armor, reach, starting Flame and Halo, Form, Discipline abilities, tree nodes and loadout come across, and its stat card lists everything it has. Play mode runs abilities it already knows by name (the quick-start heroes' abilities and the shared actions); the others are marked *not in play mode yet* on the card. A Signature that's a Strike plays as a **Signature Strike** (wager any Flame; it ignores Guard and Armor and adds your Tier to the damage). *Remove* takes a character off the list without touching the creator.

**Fight Tier.** A fight runs at your party's highest Tier, or pick Tier I to V on the setup screen. Above Tier I, every foe is rebuilt that many Tiers up with the [foe-building rules](foes.md#building-a-foe): +1 Guard, Edge, starting Flame and mob threshold a Tier, +3 HP a Tier (elites +4.5), and the full-party bonuses at its new Tier (+Tier to hit, +3 × Tier Edge, a quarter more HP). The scenes and the foes' moves stay the same.

