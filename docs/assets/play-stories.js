/* KSBD play mode: campaigns that are ready to play, for one hero and no game master.
 *
 * Loaded before play-campaign.js, which calls KSBDStories(draw) and lists them on the Campaigns
 * screen. Each is a campaign in the form that file's header explains, with solo: true, which
 * hides what's for a game master, and mins, about how long it takes, and hero, who it's written for, on its card. Two more things a scene can have here:
 *   art: [place, figure]: a picture of the place (docs/assets/art/stories/<place>.webp, made from
 *     the floors below by tools/story-places.js) and who is standing in it (a model's name, or nothing)
 *   gift: "relic": the hero picks one of two relics they can use
 * A fight is { foes: [[key, how many]], floor: a name in FLOORS } or { enc: a set fight }, for one hero at Tier I.
 * A hero of a higher Tier meets the same foes rebuilt up to it (rise, in play-fights.js).
 * A floor is drawn by floorMap() in play-arena.js, whose HEX says what the letters are; hex adds to them.
 * A line that is all somebody's words, as  Name: "words"  is a speech bubble. *Word* leans.
 * Once a story is out, keep its scenes' ids: a run in somebody's browser finds its place by them.
 *
 * Check them with: node tools/play-fights/solo-story.js <built site>
 */
window.KSBDStories = function (draw) {
  "use strict";
  var FLOORS = {
    gorun: { name: "The ribs of UN-Gorun", ground: ["Rib street", "ash"], bg: "mist", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: [" R.m.R ", "g..L..g", ".l.h.k.", "g.....g", " R...R "],
      hex: { R: { name: "Rib", t: "stone", feats: [{ type: "cover", name: "Petrified rib", grade: "heavy" }], prop: "face" }, l: { name: "Washing line", feats: [{ type: "conceal", name: "Wet sheets" }], prop: "tent" }, h: { name: "Landlady's steps", t: "stone", feats: [{ type: "high", name: "Landlady's steps" }], prop: "stair" }, g: { name: "Gap between the ribs", t: "stone", prop: "door" } } },
    under: { name: "Under the Ghost Market", ground: ["Tunnel", "mud"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: [" F.ww. ", "g..=..g", "F.S.L.F", "g..=..g", " .ww.F "] },
    sorting: { name: "The sorting hall", ground: ["Sorting floor", "tile"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" P.L.P. ", "g..d...g", "P.hdd..P", "g...d..g", " .P.L.P "],
      hex: { P: { name: "Pigeonholes", t: "plank", feats: [{ type: "cover", name: "Wall of pigeonholes", grade: "heavy" }], prop: "booth" }, d: { name: "Drift of letters", t: "straw", feats: [{ type: "difficult", name: "Drift of letters" }], prop: "rubbish" }, h: { name: "Sorting desk", t: "plank", feats: [{ type: "high", name: "Sorting desk" }], prop: "stair" } } },
    vault: { name: "The vault of undeliverables", ground: ["Vault floor", "stone"], bg: "wall", starts: ["B2 B4 C2 C4", "E2 E4 F3 E3"], rows: [" k.k. ", "g...k.", "..L...", "g.k...", " .k.k "] },
    lane: { name: "Tallow Lane", ground: ["Lane", "cobble"], bg: "roof", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: [" T.k.. ", "g..L..g", ".F.h.F.", "g...b.g", " k.r.T "] },
    cages: { name: "The cage walk", ground: ["Cage walk", "plank"], bg: "sky", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: ["..vv.c..", "g..c...g", ".c.L..c.", "g...c..g", "..c.vv.."],
      hex: { c: { name: "Hanging cage", t: "plank", feats: [{ type: "cover", name: "Iron cage", grade: "light" }], prop: "railing" }, v: { name: "The drop", t: "void", feats: [{ type: "hazard", name: "The drop", dmg: 2, tags: ["falling"] }] } } },
    block: { name: "The auction block", ground: ["Market floor", "tile"], bg: "wall", starts: ["B2 B4 C2 C4", "F3 F2 F4 E3"], rows: [" .L.C.. ", "gC....Cg", "..b,h,. ", "gC....Cg", " .L.C.. "],
      hex: { h: { name: "The block", t: "stone", feats: [{ type: "high", name: "The auction block" }], prop: "stair" } } }
  };
  // places nobody fights in, for their pictures
  var PLACES = {
    well: { name: "The lamp well", ground: ["Well yard", "stone"], bg: "wall", starts: ["B2", "F2"], rows: ["  LgL  ", " L...L ", "L..f..L", " L...L ", "  L.L  "] }
  };
  // two enemies of this story's own, in the form play-monsters.js keeps
  var KESH = { v: 5, per: 2, id: "mo_kesh", base: "demi-imp", name: "Kesh", T: 1, kind: "elite", role: "skirmisher", look: { m: "wardevil", z: 0.75 } };
  var VELL = { v: 5, per: 2, id: "mo_vell", base: "", name: "Ossun Vell", T: 1, kind: "elite", role: "leader", Def: 8, guard: 4, hit: 1, edge: 4, armor: 1, HP: 26, F: 1, reach: 0, atk: { t: "A collector's knife", g: ["Bladed"] }, look: { m: "hunger-ledger-enforcer", z: 1.3 },
    made: [{ p: "vs", name: "Smells Fear", "if": "bloodied", boon: 1 }, { p: "gambit", name: "Compound Interest", cost: 3, r: 1, st: "Weakened", turns: 1, drain: 1 }, { p: "sig", name: "Foreclosure", when: "bloodied", how: "self", flame: 2, clear: 1, foe: "thugs", n: 4 }] };

  var LETTER = { id: "k:story_letter", name: "Forty Years Late", mins: 60, hero: "Tier I, new hero", art: ["gorun", "hunger-ledger-enforcer"],
    about: "A dead postman brings you a letter that should have come forty years ago. Thirty families will be sold at the bells unless you can prove what it says.",
    scenes: [
      // ------------------------------------------------ one: the letter
      { id: "room", t: "story", title: "Two in the morning", art: ["gorun", ""],
        text: "On the shaded side of Ashton it is always two in the morning. The sun broke long ago and never moves, so the noodle shops never close and nobody has ever once slept well.\n\nYou rent a room in the corpse of a god. UN-Gorun was a god of combat, and when he died he turned to stone sitting up. Thirty families live in him now. Your bed is in the third rib on the left. The hot water comes up his spine.\n\nIt's a good room. The rent is fair, the landlady feeds you, and the monkeys only steal one shoe at a time.\n\nTonight somebody is coming up the rib stairs, slowly, with a wet and heavy tread. Behind them come a great many boots, much faster.\n\nThen there's a knock. It is very polite.",
        ways: [{ text: "Open the door with your weapon drawn", to: "knock" }, { text: "Open the door with your hands empty", to: "knock" }] },
      { id: "knock", t: "story", title: "The postman", to: "stairs", art: ["gorun", ""],
        text: "He is dead. That isn't unusual: the Mail and Letter Openers Guild delivers all of Throne's post by way of the dead, when it comes at all. But this one is *very* dead. There is canal weed growing in his satchel. He has on a postman's cap forty years out of fashion, and when he speaks, three voices take turns.\n\nThe postman: \"Good evening. We have a letter for the householder.\"\n\nThe postman: \"We are sorry it's late.\"\n\nHe holds it out. The envelope is brown, soft with water, and sealed in red wax. Before you can take it a hatchet hits the doorframe between you.\n\nThere are eight men in black coats and top hats on the rib stairs. The Axe Gang dresses well for this kind of work.\n\nThe man in front: \"The *letter,* please. And then the postman. Then you can go back to bed.\"" },
      { id: "stairs", t: "fight", title: "The rib stairs", foes: [["axe", 1], ["cutpurses", 1]], floor: "gorun", to: "letter", lose: "stairsx", art: ["gorun", ""],
        text: "The stairs are narrow, your neighbours' washing is still out, and some lighter feet are coming along the line behind it. You can hear shutters closing all the way up to the collarbone." },
      { id: "stairsx", t: "story", title: "Under the washing", to: "letter", art: ["gorun", ""],
        text: "You come round under somebody's wet sheets with a hatchet handle across your shins. The men in top hats are gone. They took the satchel, your other shoe, and a good deal of your pride.\n\nThe postman is sitting beside you. He lifts his cap. The letter is on his head.\n\nThe postman: \"We have been robbed before.\"" },
      { id: "letter", t: "story", title: "The letter", art: ["gorun", ""],
        text: "The landlady comes down with a lamp and a ladle. Auntie Ruo has run the house for fifty years, and she isn't frightened of hatchets. But she sees the red seal and sits down on the step as if somebody had cut her strings.\n\nIt's the seal of the Hunger Ledger.\n\nYou know the name. Everybody in the Shades does. The Ledger is a bank that lends food and takes its payment in people.\n\nAuntie Ruo: \"We borrowed from them once. In the bad year, when I was a girl. Every house in Gorun did. We have been paying it off ever since.\"\n\nAuntie Ruo: \"They say it's due. *All* of it. Tonight, at the bells.\"",
        ways: [{ text: "Break the seal and read it", to: "read" }, { text: "Ask the postman what he remembers", to: "ask" }] },
      { id: "read", t: "check", title: "Forty-year-old ink", act: "Study", art: ["gorun", ""],
        text: "The paper comes apart in layers. Most of the ink has run, and what's left is written in Ledger hand, which was invented so that borrowers couldn't read it.",
        ok: { text: "It's a receipt. *Received of the thirty houses of Gorun, four hundred measures of grain, being the whole of the debt and its interest. Nothing further is owed.*\n\nThe date is forty years ago. They had already paid. They had paid *everything,* and the Ledger went on collecting for forty years because the post was late.\n\nAt the bottom is one more line, very small. *Void unless shown beside its counterfoil.*", to: "vell" },
        cost: { text: "You get it in the end, though the corner with the signature crumbles in your fingers. It's a receipt. Forty years ago the thirty houses paid back every grain they owed. The Ledger has been collecting on nothing ever since.\n\nThere's a line at the bottom. *Void unless shown beside its counterfoil.* The signature would have told you who knew. Now it's dust on your knee.", to: "vell" },
        bad: { text: "You make out three words and a smear. Auntie Ruo takes it from you, holds it up to the lamp, and reads it straight off. She has had forty years to learn their handwriting.\n\nAuntie Ruo: \"It says we *paid.* It says we paid, and there's nothing owing.\"\n\nAuntie Ruo: \"It says it's no good without the other half.\"", to: "vell" } },
      { id: "ask", t: "check", title: "Three voices", act: "Sway", art: ["gorun", ""],
        text: "He is a Legion: three dying people whose last heat ran together and made somebody new. They don't always agree on what happened. You'll have to be patient, or kind, or both.",
        ok: { text: "The postman: \"It was a *receipt.* They had paid. We were so pleased to be carrying it.\"\n\nThe postman: \"Somebody was waiting for us at the canal. He held us under. He apologised, the whole time.\"\n\nThe postman: \"It took us a long time to remember which way was up.\"\n\nThen he remembers his training. A Ledger receipt is no good alone. There's a counterfoil, and the Guild keeps those.", to: "vell" },
        cost: { text: "He tells you, but it costs him. By the end one of the three voices has gone quiet and doesn't come back.\n\nThe postman: \"They paid. It's a receipt. They paid all of it, and somebody drowned us so that they'd never know.\"\n\nThe postman: \"You need the other half. The Guild keeps the other half.\"", to: "vell" },
        bad: { text: "You push too hard, and all three start talking at once: about a canal, a mother, a dog they had. Auntie Ruo puts a bowl of noodles in front of him, which he can't eat, and he calms down at once.\n\nThe postman: \"It says they paid. Forty years ago. It says it needs its other half.\"\n\nYou could have asked nicely.", to: "vell" } },
      { id: "vell", t: "story", title: "The collector", art: ["gorun", "hunger-ledger-enforcer"],
        text: "There's a goblin at the foot of the stairs, marking the doors with chalk.\n\nHe is tall for one of his people, and dressed like a bookkeeper at a funeral. Goblins have no eyes. He turns his long face up towards you and breathes in.\n\nOssun Vell: \"Good evening. Ossun Vell, of the Hunger Ledger. A hundred and twelve people, I make it. I do like to count them myself.\"\n\nOssun Vell: \"You aren't on my list. You smell of wet paper, and of somebody else's *trouble.* Put both of them down and you may keep the room.\"\n\nHe makes his last mark, on your door, and puts away the chalk.\n\nOssun Vell: \"The carts come at once, and the sale is at the bells. At the Flesh Hook, if you would care to wave.\"",
        ways: [{ text: "\"I'll be there. So will the receipt.\"", to: "plan" }, { text: "Say nothing, and let him smell that you aren't afraid", to: "plan" }, { text: "Put the chalk mark out with your thumb while he listens", to: "plan" }] },
      { id: "plan", t: "story", title: "Two ways down", art: ["gorun", ""],
        text: "He's as good as his word. The carts are already in the road, with forty hired men round them. You might fight your way through. The hundred and twelve people in between would not.\n\nSo it has to be the paper. The Ledger's own law says that a debt is void if its receipt is read from the block with the counterfoil beside it, in front of the buyers. They wrote that law themselves. Nobody has ever been able to use it.\n\nThe counterfoil will be in the Dead Letter Office, in the Hollows, where the dead live. The postman puts on his cap.\n\nThe postman: \"We'll show you. We know the way. We have been trying to walk it for forty years.\"\n\nThere are two ways down into the Shades from here.",
        ways: [{ text: "Over the top, by the Broken Bridge. It's quick, and it has a king", to: "bridge" }, { text: "Underneath, through the Ghost Market. It's quiet, and it shouldn't be", to: "under" }] },

      { id: "bridge", t: "story", title: "The kingdom of the Broken Bridge", art: ["bridge", ""],
        text: "Of the great bridges out of Ashton, one has declared its independence. It's two hundred paces long, it has a hole in the middle, and its king is sitting on the toll booth in a crown made out of a colander.\n\nThe king: \"*Halt!* You stand upon sovereign planks!\"\n\nThe king: \"The toll is one month's wages. Each. The dead gentleman pays double, for the smell.\"\n\nBehind him his army puts down its cards and picks up its hatchets.",
        ways: [{ text: "Address him as a fellow head of state", to: "toll" }, { text: "You don't have time for this. Walk through him", to: "king" }] },
      { id: "toll", t: "check", title: "Diplomacy", act: "Sway", art: ["bridge", ""],
        text: "Nobody has ever taken him seriously. You can see how much he'd like it.",
        ok: { text: "You bow. You ask after the harvest. You regret that you come without an ambassador.\n\nThe king wipes his eyes. He'll waive the toll entirely, for an ally. And since you are allies, there's a small matter of national defence, and it has been eating the navy.", to: "beast" },
        cost: { text: "You get as far as \"Your Majesty\" and run out. He thinks about it.\n\nThe king: \"You may pass, when you've done us a *service.* There's a beast under the third span. It ate the navy.\"", to: "beast" },
        bad: { text: "You say something about the colander.\n\nYou didn't mean to. It was right there.\n\nThe king: \"*WAR!*\"", to: "king" } },
      { id: "king", t: "fight", title: "War with the Broken Bridge", enc: "bridge", to: "well", lose: "bridgex", art: ["bridge", ""],
        text: "It is the kingdom's first war, and everybody is very excited. Mind the hole." },
      { id: "beast", t: "fight", title: "What ate the navy", foes: [["canallan", 1]], floor: "under", to: "well", lose: "bridgex", art: ["under", ""],
        text: "There's a ladder down to the landing, and half a rowing boat. The water is black and still. The postman stands well back from it.\n\nThe postman: \"We don't like canals.\"" },
      { id: "bridgex", t: "story", title: "Fished out", to: "well", art: ["bridge", ""],
        text: "The king's men pull you out with a boathook and lay you on the far bank. Somebody has put a blanket over you. It has a little crown stitched on it.\n\nThe king: \"You fought well. We shall write a *song.* Now, get off our bridge.\"\n\nIt's the far side of the bridge, at least." },

      { id: "under", t: "story", title: "The Ghost Market", art: ["under", ""],
        text: "There's a market under Ashton that runs the whole way round the district. The living use it to sell what they've stolen. The dead use it too, and nobody knows why. They set out their stalls with buttons, teeth and single gloves, and if you hold something up they only nod. It's all free.\n\nThe postman stops at one stall for a long time. He picks up a tin whistle, turns it over, and puts it back where it was.\n\nThe postman: \"One of us had one of these.\"\n\nFurther in, the lamps stop. From the dark ahead you hear Auntie Ruo's voice, quite clearly, crying for help.",
        ways: [{ text: "Listen before you take another step", to: "voice" }, { text: "Run towards her", to: "pack" }] },
      { id: "voice", t: "check", title: "A voice in the dark", act: "Sense", art: ["under", ""],
        text: "You left Auntie Ruo half an hour ago, on the far side of a wall a hundred paces thick.",
        ok: { text: "It says \"help\" three times, and each time it's exactly the same. Under the words there's a wet snuffling.\n\nIt's a gossip dog: a pig, more or less, with a human face and a gift for voices. They lead people off alone, and call the pack when they have them. This one hasn't called yet. You go round behind it.", to: "dog" },
        cost: { text: "You work it out about one step too late. It's a gossip dog, a pig with a human face and a good ear for voices. It knows you've stopped walking. But you can see it, and it hasn't called its friends yet.", to: "dog" },
        bad: { text: "You take a few steps nearer, to hear better.\n\nThat was what the voice was for. Something behind you starts to growl, and then a good many more of them do.", to: "pack" } },
      { id: "dog", t: "fight", title: "The gossip dog", foes: [["dog", 1]], floor: "under", to: "well", lose: "underx", art: ["under", ""],
        text: "The face is nearly right. It tries Auntie Ruo's voice again, and then it tries yours." },
      { id: "pack", t: "fight", title: "The dog and its friends", foes: [["dog", 1], ["rog-pack", 1]], floor: "under", to: "well", lose: "underx", art: ["under", "hound"],
        text: "Auntie Ruo steps into the last of the lamplight. She has four legs. She smiles at you with a human face, and behind her the dark is full of teeth." },
      { id: "underx", t: "story", title: "Carried", to: "well", art: ["under", ""],
        text: "You remember the teeth, and then a tin whistle, very loud and not at all in tune.\n\nWhen you open your eyes you're over the postman's shoulder. He smells terrible. He's holding the whistle in his other hand.\n\nThe postman: \"They don't like the high notes. We had forgotten that we knew that.\"" },

      { id: "well", t: "rest", title: "The lamp well", to: "one", art: ["well", ""],
        text: "No sun has touched the Shades for ten thousand years. People get by with lamps, and the lamps are filled at wells kept by the priests of YS-Yorma, the Holy Brand. Nobody has ever harmed one of those priests. Even the slavers need to see where they're going.\n\nA priest with burned hands gives you a light, a corner, and something hot in a cup. There's time to sleep a little. The postman doesn't sleep. He sits up with his satchel on his knees and turns the letter over and over.\n\nThe postman: \"What if they're pleased to get it? We've thought about that. All this time.\"" },
      { id: "one", t: "grow", title: "What the night has taught you", to: "two", tier: false, xp: 4, art: ["well", ""],
        text: "You dream of a stone man sitting up in the dark with lights in his ribs. When you wake, your hands know something they didn't know before." },

      // ------------------------------------------------ two: the Dead Letter Office
      { id: "two", t: "chapter", title: "The Dead Letter Office", to: "office", art: ["sorting", ""],
        text: "The Hollows are where Throne's dead live, if that's the word. They do the city's butchery, its night work, and its post." },
      { id: "office", t: "dungeon", title: "The Dead Letter Office", to: "shelf", art: ["sorting", ""],
        text: "Nine storeys of letters nobody could deliver, under a roof nobody has mended.",
        rooms: [
          { id: "r1", x: 2, y: 5, title: "Front desk", text: "There's a brass bell on the counter, and a sign that says *Back in five minutes.* The sign has a century of dust on it.\n\nThe postman rings the bell, waits for exactly five minutes, and lifts the flap.\n\nThe postman: \"The counterfoils are at the top. Past sorting. Don't let them *sort* you.\"" },
          { id: "r2", x: 2, y: 4, title: "The sorting hall", has: "fight", foes: [["shades", 1], ["dead-letter-carrier", 1]], floor: "sorting", text: "It's as big as a temple, and the letters lie in drifts. The night shift is still working, grey hands moving along grey shelves. They were told to sort whatever comes through the door, and nobody ever told them to stop.\n\nTheir overseer looks up from a ledger and weighs a letter knife in her hand.\n\nThe overseer: \"No stamp. No address. *Undeliverable.*\"" },
          { id: "r3", x: 1, y: 4, title: "The staff room", heal: 1, loot: [{ k: "use", of: "Pilgrim's wraps" }, { k: "use", of: "Herbal brew" }], text: "There are forty hooks with forty coats on them, and none of the coats has been worn in living memory. Somebody has kept the stove lit all the same. There's a first aid box on the wall with the seal unbroken. The dead have no use for it." },
          { id: "r4", x: 3, y: 4, title: "The tube room", has: "check", act: "Make", loot: [{ k: "use", of: "Liar's knucklebone" }], text: "Brass tubes climb the wall like ivy. One of them is stuck, and it has been whistling the same note for so long that the plaster has cracked around it. There's something jammed in the bend.",
            ok: { text: "You find the right collar and give it half a turn. The tube coughs and drops a parcel into your hand, and the whistling stops. All over the building, the dead pause for a moment to listen." }, cost: { text: "It comes free all at once and takes the skin off two of your knuckles. But it's free, and so is the parcel that was stuck in it." }, bad: { text: "The pipe comes off the wall, and then so does the wall. When the dust settles, the parcel is lying on top of the heap, perfectly safe. You have made a great deal of noise." } },
          { id: "r6", x: 1, y: 3, title: "The butcher's hatch", loot: [{ k: "use", of: "Black powder charge" }], text: "The Office shares a wall with the Butchers' Guild. There's a hatch in it, and a very large dead man leaning there, eating nothing off a plate.\n\nThe butcher: \"You're after the Ledger. We hear it through the wall, you know. Every sale. *Every* name.\"\n\nThe butcher: \"We can't go up there ourselves. There's a treaty. But things do fall out of this hatch.\"\n\nSomething falls out of the hatch. It has a fuse." },
          { id: "r5", x: 2, y: 3, title: "The paper stairs", has: "check", act: "Endure", text: "Somebody gave up on these stairs about thirty years ago and just threw the post down them. It has packed solid. You'll have to climb up through the middle of it, in the dark, with your mouth shut.",
            ok: { text: "You go up it like a mole. Halfway there, a page lies across your eyes long enough to read: *I forgive you. Come home. Supper is at six.* It's ninety years old." }, cost: { text: "You get through, and spend some time at the top coughing up bits of other people's news. One of them was a birth. You hope it went well." }, bad: { text: "You get lost. In a staircase. By the time the postman finds your foot and pulls, you have swallowed most of a love letter, and you can hear cart wheels in the distance." } },
          { id: "r7", x: 2, y: 2, title: "The vault", has: "fight", foes: [["mimic-room", 1]], floor: "vault", text: "Here are the parcels with no address at all. There are trunks, crates, a birdcage, and a wardrobe with its door a little open.\n\nThe postman stops on the threshold and counts under his breath.\n\nThe postman: \"There are more of them than there *were.*\"\n\nThe wardrobe licks its lips." },
          { id: "r9", x: 3, y: 2, title: "The postmaster's office", xp: 1, text: "The postmaster has been dead for so long that he's mostly cobweb and good manners. He rises when you come in. He has heard that the letter for Gorun has been found.\n\nThe postmaster: \"Route eleven. Lost at the canal. I wrote to his family. To all three of them.\"\n\nHe takes the postman's cap, brushes the weed from it, and sets it straight.\n\nThe postmaster: \"Your round isn't over. Off you go.\"" },
          { id: "r8", x: 2, y: 1, title: "The counterfoils", out: true, find: "The counterfoil for Gorun", text: "There's a wall of tiny drawers, one for every promise the Ledger has ever made. The postman goes straight to Gorun's and opens it.\n\nThe counterfoil is as crisp as the day it was cut, and the signature is whole.\n\n*Issued by O. Vell, junior clerk.*\n\nHe knew. He wrote the receipt himself, and then he went down to the canal and waited for the postman. He has been collecting on it for forty years.\n\nThe postman looks at the name for some time.\n\nThe postman: \"He apologised. The whole time.\"" }
        ] },
      { id: "shelf", t: "story", title: "Unclaimed", gift: "relic", to: "yours", art: ["vault", ""],
        text: "On the way out, the postmaster unlocks a cupboard.\n\nThe postmaster: \"These have been here for over a thousand years. The senders are dead. So are the gods they were sent to.\"\n\nThe postmaster: \"Guild rules. After a thousand years a parcel belongs to whoever signs for it. So, if you would, sign *here.*\"" },
      { id: "yours", t: "story", title: "One more thing", art: ["vault", ""],
        text: "You're nearly at the door when the postman touches your sleeve. He has been looking along the shelves, out of habit. He's holding an envelope.\n\nIt has your name on it.\n\nIt isn't the name you use here. It's the one you were called before you ever came to Throne. You know the handwriting, too, and you know that it can't have been written lately.",
        ways: [{ text: "Open it", to: "opened" }, { text: "Put it in your coat. Not tonight", to: "kept" }] },
      { id: "opened", t: "story", title: "Your letter", to: "lane", art: ["vault", ""],
        text: "It's one line long.\n\n*I kept your bowl. Come whenever you can.*\n\nYou read it a few more times than it needs.\n\nThe postman: \"Is it bad news?\"\n\nYou tell him no. He looks so pleased that you have to go and see to your boots for a while." },
      { id: "kept", t: "story", title: "Your letter", to: "lane", art: ["vault", ""],
        text: "You put it inside your coat, against your ribs, where you'll feel it every time you breathe in.\n\nThe postman nods as if that were the usual thing to do. Perhaps it is.\n\nThe postman: \"It'll keep. They do keep. That's what's good about them.\"" },

      { id: "lane", t: "story", title: "Tallow Lane", art: ["lane", "wardevil"],
        text: "You're one street from the Flesh Hook when a voice says \"Oi.\"\n\nIt comes from about the height of your knee.\n\nThe devil standing in the road is red, horned, scarred and furious, and would fit in a bucket. Devils who go too long without a pact begin to shrink. This one must have gone a *very* long time.\n\nKesh: \"I am Kesh the Unroofer! I have eaten *cities!* I was *this* big!\"\n\nKesh: \"The goblin says that if I bring him two bits of paper he'll put his name to a pact. A real one. I'd be *tall* again. So give them here, or I'll bite you somewhere you'll regret.\"",
        ways: [{ text: "Talk to Kesh as you would to somebody twelve feet tall", to: "talk" }, { text: "Hold the papers up high, out of reach", to: "kesh" }] },
      { id: "talk", t: "check", title: "An offer", act: "Sway", attr: "Guile", art: ["lane", "wardevil"],
        text: "A devil will go back on anything except a bargain. All you need is a better one than Vell's. You could point out what Vell's signature has turned out to be worth, for a start.",
        ok: { text: "You show Kesh the counterfoil, and then the postman. This is what becomes of people who do business with O. Vell.\n\nKesh reads it twice. Something goes on behind the horns.\n\nKesh: \"He drowned the *postman?* You can't drown a postman. Even *I* never drowned a postman.\"\n\nKesh knows a back way in. All you have to do is get past the old crew, who didn't take it well when their boss got short.", to: "crew" },
        cost: { text: "Kesh thinks about it for a long time, and bites you once on principle.\n\nKesh: \"Fine. *Fine!* But I get to see his face. And you tell people that I was *big.*\"\n\nThere's a back way in. Unfortunately Kesh's old crew is guarding it.", to: "crew" },
        bad: { text: "It was going well until you crouched down.\n\nKesh: \"Did you just... Are you *bending down* to me?\"", to: "kesh" } },
      { id: "kesh", t: "fight", title: "Kesh the Unroofer", foes: [["mo_kesh", 1]], mons: [KESH], floor: "lane", to: "camp", lose: "lanex", art: ["lane", "wardevil"],
        text: "Small, yes. But everything that used to be twelve feet of devil is still in there, and it's all teeth." },
      { id: "crew", t: "fight", title: "The Unroofer's old crew", foes: [["pale-cacodaemon-gang", 1]], floor: "lane", to: "camp", lose: "lanex", art: ["lane", "wardevil"],
        text: "Eight pale devils stand in front of a door. They can't speak, and they don't tire. They look down at Kesh, and then they look at you.\n\nKesh: \"Right, lads! It's me! It's your *boss!* ... They're not going to move, are they.\"" },
      { id: "lanex", t: "story", title: "Somebody's doorstep", to: "camp", art: ["lane", "wardevil"],
        text: "When you wake up, Kesh is sitting on your chest with the receipt in one claw and the counterfoil in the other, moving both lips.\n\nKesh: \"It says here that he drowned the postman.\"\n\nA long silence.\n\nKesh: \"You can't drown a *postman.*\"\n\nYou get the papers back. They've been chewed a little." },
      { id: "camp", t: "rest", title: "Behind the tannery", to: "three", art: ["lane", ""],
        text: "You can hear the Flesh Hook from here. It sounds like any other market: a crowd, a bell, somebody selling fried eels.\n\nYou find a dry corner and bind up what needs it. The postman has polished his buttons. Kesh, who says it's only to watch, is sharpening a nail.\n\nThe postman: \"We've never read one out before. We only carry them. Would you do it?\"" },

      // ------------------------------------------------ three: the Flesh Hook
      { id: "three", t: "chapter", title: "The Flesh Hook", to: "gate", art: ["cages", ""],
        text: "The largest slave market in Throne is never the same shape twice. Tonight it's a pit, with galleries round it, and cages hanging over the galleries on chains." },
      { id: "gate", t: "story", title: "Above the pit", art: ["cages", ""],
        text: "You find them by the singing. Auntie Ruo has a hundred and eleven people in four cages, singing the song about the goat, badly, to keep the small ones from listening to the auctioneer.\n\nThe block is down at the bottom, with the buyers round it. The law says that the paper has to be read from *there.*\n\nYou can see Vell on the far side, with his face turned up. He knows that somebody is coming. He can smell it. But two thousand frightened people are in this place tonight, and he can't tell which of them is you.",
        ways: [{ text: "March down the main stair as if you owned it", to: "front" }, { text: "Go down the chains, over their heads", to: "chains" }, { text: "Break open the cages and let the crowd do the rest", to: "break" }] },
      { id: "front", t: "check", title: "As if you owned it", act: "Command", art: ["cages", ""],
        text: "Nobody here looks anybody in the face. What they look at is how you walk.",
        ok: { text: "You snap your fingers at a guard and tell him that his boots are a disgrace. He apologises. His friend carries your lamp. You're halfway down before anyone thinks to ask who you are, and by then only the last few are between you and the block.", to: "few" },
        cost: { text: "It works on everybody except one bottle-seller, who wants to know what you're buying, and for how much, and whether you'd like some holy water. He has friends. He also has a very loud voice.", to: "few" },
        bad: { text: "It works. It works so well that they send for somebody important to look after you.\n\nHe has to come in sideways. He's carrying a roof beam.", to: "giant" } },
      { id: "chains", t: "check", title: "The chains", act: "Sneak", art: ["cages", ""],
        text: "The cages hang on chains as thick as your arm, and the chains run all the way down. Nobody ever looks up in here. Looking up is what the goods do.",
        ok: { text: "You go down hand under hand through the dark above the lamps. In one of the cages a small girl sees you. She puts a finger to her own lips and goes on singing, louder.\n\nYou drop onto the last gallery. There are only a few of them left to get past.", to: "few" },
        cost: { text: "You're nearly down when a link gives way. It's only a little one. It lands in somebody's drink, and he looks up, and so do his friends.", to: "few" },
        bad: { text: "The chain you've picked isn't holding a cage. It's holding a bell.\n\nWhen it stops ringing, a voice like a cellar door says \"Sorry,\" and something enormous stands up.", to: "giant" } },
      { id: "break", t: "check", title: "The locks", act: "Force", art: ["cages", ""],
        text: "The locks are good. The hinges were put in by the lowest bidder.",
        ok: { text: "The first door comes off in your hands. Auntie Ruo looks at it, and at you, and picks up a length of chain.\n\nAuntie Ruo: \"Go and read them their letter. We'll be *busy* up here.\"\n\nHalf the guards run up the stairs past you. That leaves the other half.", to: "few" },
        cost: { text: "It takes three tries and most of a shoulder, but the door goes. The noise brings them running, and not all of them get by Auntie Ruo's ladle. The ones who do are for you.", to: "few" },
        bad: { text: "You're pulling at the third hinge when a hand the size of a door comes down gently on the bars.\n\nThe giant: \"I'm not supposed to let people do that. Sorry.\"", to: "giant" } },
      { id: "few", t: "fight", title: "The last gallery", foes: [["pushers", 1], ["thugs", 1]], floor: "cages", to: "blockx", lose: "hookx", art: ["cages", "gang-brawler"],
        text: "They work for the Gutternight gang, and they sell holy water that's neither. They have crates of the stuff. Some of them start throwing it. The rest have clubs." },
      { id: "giant", t: "fight", title: "The hired giant", foes: [["giant-for-hire", 1]], floor: "cages", to: "blockx", lose: "hookx", art: ["cages", ""],
        text: "He's paid by the day, and it's been a long one. He really doesn't want to hurt you. He'd just like you to be over *there.*\n\nThere isn't any floor over there." },
      { id: "hookx", t: "story", title: "Goods", to: "blockx", art: ["cages", ""],
        text: "They throw you in with the others. You lie on your back on the iron and look up at the chains.\n\nIt takes the auctioneer a while to work down to your cage. It takes Kesh rather less, because Kesh can walk in between the bars.\n\nKesh: \"I've opened bigger doors than this. I've opened *cities.* Hold still, it's the little key.\"\n\nYou go down to the block after all. You just go as lot ninety-one." },
      { id: "blockx", t: "story", title: "Read from the block", to: "foreclose", art: ["block", "hunger-ledger-enforcer"],
        text: "You climb onto the block. The hall goes quiet, because people who climb up there on their own are always worth watching.\n\nYou read it out. *Received of the thirty houses of Gorun, the whole of the debt and its interest.* You hold the counterfoil up beside it. The torn edges meet.\n\n*Issued by O. Vell, junior clerk.*\n\nThen there's just the sound of two hundred buyers working out what else of theirs O. Vell might have signed.\n\nVell takes the receipt out of your fingers. He's really very quick. He folds it once, puts it in his mouth, and swallows.\n\nOssun Vell: \"What receipt?\"\n\nBehind you, a wet voice speaks up. Three wet voices.\n\nThe postman: \"We remember what it said.\"\n\nThe postman: \"We remember *you.*\"\n\nFor the first time tonight, the goblin takes a step back. Then he draws a long knife. Far above, the first of the bells begins to ring." },
      { id: "foreclose", t: "fight", title: "Ossun Vell, collector", foes: [["mo_vell", 1]], mons: [VELL], floor: "block", to: "after", lose: "vellx", art: ["block", "hunger-ledger-enforcer"],
        text: "Nobody in the hall moves to help him. Nobody moves to help you, either. They're buyers. They want to see who wins." },
      { id: "vellx", t: "story", title: "The second bell", art: ["block", "hunger-ledger-enforcer"],
        text: "You're on your knees on the block, and there's a knife under your chin.\n\nOssun Vell: \"You should have kept the *room.*\"\n\nThen something lands between you. It's a letter. Another one falls, and another. The dead are leaning out all along the top gallery, the whole night shift, with sacks. They're delivering. Every letter that the Ledger ever lost comes down on the Flesh Hook like snow, and the buyers are on their hands and knees in it, reading.\n\nVell turns round to smell what is happening. It's the only chance you're going to get.",
        ways: [{ text: "Get up", to: "again" }, { text: "Stay down, and let the letters do it", to: "slip" }] },
      { id: "again", t: "fight", title: "Ossun Vell, called to account", foes: [["mo_vell", 1]], mons: [VELL], floor: "block", to: "after", lose: "slip", art: ["block", "hunger-ledger-enforcer"],
        text: "You get up." },
      { id: "slip", t: "story", title: "Paid in full", to: "after", art: ["block", ""],
        text: "You don't win. The post does.\n\nA buyer stands up with a letter in her hand. It has O. Vell's name on it, and so does the next one. Forty years of customers turn round, quite slowly, to look at him.\n\nHe's gone before the third bell, out by the drains, with two hundred people behind him. They find his knife. Nobody ever finds the rest.\n\nThe postman helps you up." },
      { id: "after", t: "story", title: "The Ledger", art: ["block", ""],
        text: "It's over, and the bells are still ringing. Up on Old King's Road the market is clearing for the Traveling Hours. Somebody has found the keys. The cages are coming down one at a time, and people are climbing out and holding on to each other.\n\nVell's book is lying open on the block. It's his own copy, with every debt he ever collected: Gorun's, and about nine hundred more.\n\nNo one in the hall says a word. The buyers are looking at the book. Auntie Ruo is looking at you.",
        ways: [{ text: "Burn it. All of it, here, where they can see", to: "burn" }, { text: "Give it to Auntie Ruo", to: "give" }, { text: "Put it in your coat", to: "take" }] },
      { id: "burn", t: "story", title: "Ash", to: "home", art: ["block", "wardevil"],
        text: "It takes a long time to catch. Kesh helps, by breathing on it.\n\nNine hundred families are free by the time the cover goes, and most of them will never know why. The Hunger Barons will. They'll send people, and then better people, and your name will be at the top of somebody's list for the rest of your life.\n\nKesh watches the last page curl up. The firelight throws a shadow across the whole back wall of the Flesh Hook. It has horns, and it's twelve feet tall.\n\nAnd a very small voice says:\n\nKesh: \"*There* I am.\"" },
      { id: "give", t: "story", title: "Auntie Ruo's book", to: "home", art: ["block", ""],
        text: "She turns the pages with a wet thumb. She stops, goes back, and reads a name aloud, and somewhere up in the galleries a man begins to cry.\n\nAuntie Ruo: \"That's the baker on Xe Tao Road. He finished paying *nineteen years* ago.\"\n\nShe closes it and puts it in her apron. There's a light in her face that you wouldn't care to be a Hunger Baron under.\n\nAuntie Ruo: \"I learned their handwriting. I may as well get some use out of it.\"\n\nBy spring there are thirty people round her kitchen table every night, with pens." },
      { id: "take", t: "story", title: "Your book now", to: "home", art: ["block", "hunger-ledger-enforcer"],
        text: "It's heavier than it looks. You feel the whole room lean towards you. There are guild masters in this book, a magistrate, and two minor gods. Every one of them owes, and every one would do a great deal for you to lose the page.\n\nNobody stops you on the stairs. They get out of your way. Someone bows.\n\nAuntie Ruo thanks you, and she means it. But she doesn't take your arm on the way up, and you notice that she's counting everyone twice.\n\nThe postman: \"Will you post them? The receipts?\"\n\nYou tell him that you'll think about it. He waits for a while, in case that was the joke." },
      { id: "home", t: "story", title: "Special delivery", to: "three_xp", art: ["gorun", ""],
        text: "You come back up to Ashton behind a hundred and twelve people, a dead man and a very small devil. It's two in the morning. The noodle shops are open.\n\nAt the third rib on the left, the postman stops. He straightens his cap. Then he knocks, though the door is hanging off and the householder is standing right beside him.\n\nThe postman: \"Good evening. A letter for the house.\"\n\nThere's no letter any more, of course. He holds out the counterfoil. Auntie Ruo signs for it.\n\nHe looks at the signature for a long time. Then all three of them let go of a breath that they've been holding for forty years. What's left on the step is a cap, a satchel and a little canal water.\n\nIt turns out there's one more letter in the bottom of the satchel. It's for the next street over. And somebody ought to take it.\n\nYou put on the cap." },
      { id: "three_xp", t: "grow", title: "What you carried", to: "end", tier: false, xp: 8, art: ["gorun", ""],
        text: "A god of combat sits up in the dark with a light in every rib. They're singing the one about the goat.\n\nWord will get round. It always does, in Throne, even when the post is slow. The next time that somebody tells your story, you'll be bigger in it." }
    ] };

  function fight(s) {
    if (!s.foes) return s.enc ? Object.assign(s, { src: "set", tier: 0 }) : s;
    var f = FLOORS[s.floor], mons = {};
    (s.mons || []).forEach(function (m) { mons[m.id] = m; });
    return Object.assign(s, { src: "own", fb: { name: s.title, foes: s.foes, mons: mons, map: "arena", own: { name: f.name, map: draw(f) }, lvl: "standard", rise: true } });
  }
  return { FLOORS: Object.assign({}, FLOORS, PLACES), list: [LETTER].map(function (c) {
    c.solo = true; c.scenes.forEach(function (s) { fight(s); (s.rooms || []).forEach(fight); });
    return c;
  }) };
};
