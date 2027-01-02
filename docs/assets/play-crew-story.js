/* KSBD play mode: The Long Way Round, a campaign that's ready to play, for two to four heroes and no game master.
 *
 * Loaded before play-stories.js, which lists it with the one for a hero alone and explains the form. With crew: true it's
 * for a party, and has these as well (play-campaign.js runs them):
 *   jobs: true on a scene is where the crew shares out the campaign's jobs, { key: [name, what it is, [actions it's good at]] }.
 *     @face in any text is then whoever is the Face, and job on a check is whose work it is: they get a die more
 *   all: true on a check is rolled by everyone: see allEnd()
 *   each: [what each of them is told, in turn] is a choice everyone makes on their own, without the rest seeing. Its ways
 *     have set, as ever, and loot, which they get at the scene with pays: true. @took is whoever chose the way that sets took
 *   choose: "named" is a scene where the crew picks one of them: @named from then on
 *   secrets on the campaign: { key: { text, tell, tea, then, ways } }. A scene with secret: "deal" gives every hero one of them to read alone: text. Its
 *     ways are to keep it, or with tell: true to have the rest told, in the words of tell (@me is whoever it is). tea is what the host of an each scene
 *     adds for them. A scene with secret: "pay" brings each one back: then, with ways of its own, and heard on a way is what the rest hear of it.
 *     A key is a mark too, while somebody has it, and @key is who
 *   jobs can have a fourth, fifth and sixth part: a power for once a chapter ("talk" one foe leaves, "spot" the strongest starts hurt, "front" they start
 *     with Vigor, "fix" a check that went wrong only costs), what its button says, and what's said in the fight it's used for
 *   ride on a fight: { hold: a round to last to the end of, rout: the foe whose fall ends it, low: [rounds with a low bridge, which hits whoever is on
 *     high ground], waves: [[round, foe, how many]], end: what's said when it ends early }
 *   if on a room of a dungeon: it's only there with that mark
 *   by: { 2: foes, 3: foes } are a fight's foes for a smaller crew. foes is for four
 * In a text, @crew is everybody's names, and @devil, @angel, @goblin and so on whoever is one: see born(). Keep the scenes' ids: a run in somebody's browser finds its place by them.
 */
window.KSBDCrewStory = (function () {
  "use strict";
  var DROP = { name: "Over the side", t: "void", feats: [{ type: "hazard", name: "Over the side", dmg: 2, tags: ["falling"] }] };
  var CAGE = { name: "Cage", t: "plank", feats: [{ type: "cover", name: "Iron cage", grade: "light" }], prop: "railing" };
  var RACK = { name: "Luggage rack", t: "plank", feats: [{ type: "cover", name: "Luggage rack", grade: "heavy" }] };
  var FLOORS = {
    roofs: { name: "The carriage roofs", ground: ["Carriage roof", "roof"], bg: "sky", starts: ["B2 B4 A3 C3", "G2 G4 H3 G3"], rows: ["..k.v..k", "....=...", "..h.v.h.", "....=...", "k...v..."], hex: { v: DROP, "=": { name: "Coupling", t: "plank" }, h: { name: "Water tank", t: "plank", feats: [{ type: "high", name: "Water tank" }], prop: "stair" } } },
    third: { name: "Third class", ground: ["Third class", "plank"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" t.C.t. ", "g..b...g", ".k..L.k.", "g...b..g", " t.C.t. "], hex: { t: { name: "Bunks", t: "plank", feats: [{ type: "cover", name: "Stacked bunks", grade: "light" }], prop: "tent" } } },
    beasts: { name: "The livestock car", ground: ["Livestock car", "straw"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" c.c.c. ", "g..k...g", ".c..L.c.", "g...k..g", " c.c.c. "], hex: { c: CAGE } },
    racks: { name: "The luggage van", ground: ["Luggage van", "plank"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" P.P.P. ", "g..k...g", ".P..L.P.", "g...k..g", " P.P.P. "], hex: { P: RACK } },
    parting: { name: "The last carriages", ground: ["Carriage roof", "roof"], bg: "sky", starts: ["B2 B4 A3 C3", "G2 G4 H3 G3"], rows: ["..k.v..k", "....c...", "..h.v.h.", "....=...", "k...v..."], hex: { v: DROP, "=": { name: "Coupling", t: "plank" }, h: { name: "Water tank", t: "plank", feats: [{ type: "high", name: "Water tank" }], prop: "stair" },
      c: { name: "Old coupling", t: "plank", feats: [{ type: "hazard", name: "Broken coupling", dmg: 2, tags: ["falling"], from: 3, ev: "collapse", say: "The old coupling gives way. There's only one way across now." }] } } },
    mailvan: { name: "The dead letter van", ground: ["Mail van", "plank"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" P.s.P. ", "g..k...g", "s..L..s.", "g...k..g", " P.s.P. "], hex: { P: { name: "Pigeonholes", t: "plank", feats: [{ type: "cover", name: "Pigeonholes", grade: "heavy" }] }, s: { name: "Mail sacks", t: "plank", feats: [{ type: "cover", name: "Mail sacks", grade: "light" }] } } },
    opera: { name: "The opera car", ground: ["Opera car", "tile"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 G2 G4"], rows: [" b.L.b. ", "g......g", "b..h..b.", "g......g", " b.L.b. "], hex: { b: { name: "Velvet seats", t: "tile", feats: [{ type: "cover", name: "Velvet seats", grade: "light" }] }, h: { name: "The stage", t: "plank", feats: [{ type: "high", name: "The stage" }], prop: "stair" } } },
    couple: { name: "Between the carriages", ground: ["Open platform", "plank"], bg: "sky", starts: ["B2 B4 C2 C4", "G2 G4 F2 F4"], rows: ["..bvvb..", "...==...", "k..vv..k", "...==...", "..bvvb.."], hex: { v: DROP, "=": { name: "Coupling", t: "plank" } } },
    engine: { name: "The engine", ground: ["Footplate", "stone"], bg: "sky", starts: ["B2 B4 C2 C4", "F3 G2 G4 F2"], rows: [" k.#.k. ", "g..x...g", ".h.sLsh.", "g...x..g", " k.#.k. "], hex: { s: { name: "Steam pipe", t: "stone", feats: [{ type: "hazard", name: "Scalding steam", dmg: 2, tags: ["lingering"], from: 3, until: 4, ev: "smoke", say: "The engine breathes out. There is steam all round the firebox door." }] }, h: { name: "Coal bunker", t: "stone", feats: [{ type: "high", name: "Coal bunker" }], prop: "stair" }, x: { name: "Spilled coals", t: "slag", feats: [{ type: "hazard", name: "Spilled coals", dmg: 2, tags: ["lingering"] }] } } }
  };
  // places nobody fights in, for their pictures
  var PLACES = {
    stall: { name: "Sabat's stall", ground: ["Under the viaduct", "cobble"], bg: "wall", starts: ["B2", "F2"], rows: [" o.S.o ", "..L....", "T..S..o", ".....L.", " o.S.o "] },
    dining: { name: "The dining car", ground: ["Dining car", "tile"], bg: "wall", starts: ["B2", "F2"], rows: [" L.b.L. ", "g......g", "b..b..b.", "g......g", " L.b.L. "], hex: { b: { name: "Laid table", t: "tile", feats: [{ type: "cover", name: "Laid table", grade: "light" }], prop: "stall" } } }
  };

  // this story's own enemies, in the form play-monsters.js keeps
  var LOVELY = { v: 5, per: 2, id: "mo_lovely", base: "", name: "Captain Lovely", T: 1, kind: "standard", role: "leader", Def: 9, guard: 3, hit: 1, edge: 4, armor: 0, HP: 16, F: 1, reach: 0, atk: { t: "A borrowed sabre", g: ["Bladed"] }, look: { m: "black-cat-mercenary", z: 1 },
    made: [{ p: "gambit", name: "Dramatic Pause", cost: 3, r: 1, st: "Dazed", turns: 1 }, { p: "trait", t: "smoke", n: "" }] };
  var HALCYON = { v: 5, per: 2, id: "mo_halcyon", base: "", name: "Mr. Halcyon", T: 1, kind: "Legend", role: "leader", Def: 9, guard: 5, hit: 1, edge: 4, armor: 1, HPper: 13, F: 2, reach: 1, kin: "devil", atk: { t: "A gold chain and a heavy seal", g: ["Smashing"] }, look: { m: "gilded-devil-broker", z: 1.3 },
    made: [{ p: "gambit", name: "Terms and Conditions", cost: 4, r: 2, st: "Sealed", turns: 1, drain: 1 }, { p: "trait", t: "halfguard", n: "" }, { p: "sig", name: "Calling in the Loan", when: "bloodied", how: "self", flame: 2, clear: 1, foe: "thugs", n: 4 }] };
  var PERPETUAL = { v: 5, per: 2, id: "mo_perpetual", base: "", name: "The Perpetual", T: 1, kind: "Legend", role: "brute", Def: 7, guard: 5, hit: 1, edge: 5, armor: 1, HPper: 12, F: 2, reach: 0, kin: "devil", atk: { t: "Hands of black iron and steam", g: ["Unarmed"] }, look: { m: "armour-bound-devil", z: 1.7 },
    made: [{ p: "trait", t: "aura", n: 2 }, { p: "strike", name: "Three Hundred Years", shove: "push1" }, { p: "sig", name: "Full Steam", when: "bloodied", how: "self", flame: 3, clear: 1 }] };

  var STORY = { id: "k:story_train", name: "The Long Way Round", mins: 180, hero: "Tier I, 2 to 4 new heroes", crew: true, art: ["roofs", "gilded-devil-broker"],
    about: "One train circles the whole of Throne, and in three hundred years it has never once stopped. Tonight your crew is going to rob it.",
    jobs: {
      face: ["The Face", "Talks. Lies. Wears the good coat.", ["Sway", "Command"], "talk", "Talk one of them out of it before it starts. They won't be in the fight.", "@face has had a word. One of them has remembered somewhere else to be."],
      hands: ["The Hands", "Locks, levers, and anything that ticks.", ["Make", "Finesse"], "fix", "When somebody's roll goes wrong, put it right. It works after all, at a cost.", ""],
      eyes: ["The Eyes", "Goes first and quietly, and sees it before it sees you.", ["Sense", "Sneak"], "spot", "See them first, and choose the moment. The strongest of them starts the fight hurt.", "@eyes saw them first. The strongest of them starts the fight hurt."],
      muscle: ["The Muscle", "Carries things. Breaks things. Stands in doors.", ["Force", "Endure"], "front", "Stand in front. The Muscle starts the fight with Vigor worth half their HP.", "@muscle is standing in front, and starts with plenty of Vigor."]
    },
    secrets: {
      kin: { tell: "@me: \"My mother's name is on that train. I'm not leaving it there.\"",
        text: `You know this train.
When you were small there wasn't any money, and your mother went away on the *Perpetual* to find some. She came home in a week. She was quite well. She made the dinner. And she asked you, very politely, whose child you were.
She never did find out. She's been kind to you ever since, the way people are kind to a neighbour's child.
You have told the others that you're here for the strongbox.`,
        tea: `Mr. Halcyon: "How is your mother? I don't suppose that she'd know, would she? Poor thing."`,
        then: `You've found it. It was in the third row, near the end. It's a plain brown tag on a loop of string, and it has your mother's name on it. On the back somebody has written *Mother of one.*
You could have it off the hook in a second, and into your coat. Then whatever the others decide to do about the rest of them, she'd be safe.
Nobody is looking. They're all listening to the engine.`,
        ways: [{ text: "Take it now. She's waited long enough", set: "kept", heard: "@me has one hand inside their coat, and won't say what's in it." }, { text: "Leave it with the others, and say whose it is", set: "trust", heard: "@me: \"That one is my mother. So, whatever we do next, we do it right.\"" }] },
      bounty: { tell: "@me: \"A man from the Goliath guild has paid me to steal the Bank's book. I thought that you ought to know.\"",
        text: `You've been paid already.
There was a man from the Goliath guild, in a back room, with a purse. He doesn't care about a strongbox. He wants a *book.* The Bank keeps a ledger of what it puts in the engine, and with that in his hand he could own the Bank by the end of the month.
He doesn't want it stopped, whatever it is. He was clear about that. He wants to be the one who's paid for it.
You spent half the purse on boots.`,
        tea: `Mr. Halcyon: "I see the Goliath guild is paying for boots, these days. They're *very* nice boots."`,
        then: `It's on Mr. Halcyon's desk, beside the steam gauge. It's a big black book with FUEL on the spine.
The man from the Goliath guild said that he'd have somebody waiting by the line, just past the viaduct. You'd only have to drop it out of the window. He'd never hang another name on a hook himself. He'd only know who did, and send them a bill.
It's heavier than you'd thought.`,
        ways: [{ text: "Out of the window with it. A job is a job", set: "booked", loot: "Smoke pellet", heard: "Something big and black goes out of the window. @me says that it was only the wind." }, { text: "Into the firebox", set: "burned", heard: "@me has put the Bank's ledger in the firebox, and is warming their hands at it." }] },
      born: { tell: "@me: \"I was born on that train. I've got a brother on it, if he's still there. I left him.\"",
        text: `You've ridden the *Perpetual* before. You were born on it.
You got off when you were nine. There was a bank of grass, and a door that wouldn't shut, and you'd been daring each other for a month. You jumped. You rolled. When you looked up he was still standing in the doorway, your little brother, with one foot out.
He didn't jump. You watched the lamp on the last carriage until it was gone.
It has been over your head every twenty-eight hours since. You've never once looked up.`,
        tea: `Mr. Halcyon: "Third class, born and bred! I never forget a passenger. Your brother is in the kitchens, by the way. He's no trouble. He doesn't know that he's anybody's brother."`,
        then: `One of the cooks has come up from the galley to see what the noise was. He's a big man with a blank tag round his neck, and he's holding a soup ladle as if it were a sword.
He has a scar through his left eyebrow. You gave him that, with a tin train, when he was four.
He looks at you, very politely.
The cook: "Sorry. Do I know you?"`,
        ways: [{ text: "\"No. I thought you were somebody else.\"", set: "stranger", heard: "@me had a word with one of the cooks, and came back without saying what about." }, { text: "Tell him who he is, and what you did", set: "brother", heard: "@me has their arms round a cook, and neither of them is saying anything." }] },
      pirate: { tell: "@me: \"I may have told somebody about this. In a bar. It was a *wonderful* hat.\"",
        text: `It was a good evening. You remember most of it.
There was a person in a red hat, buying everybody drinks, and they wanted to hear about *trains.* You didn't give anything away. You only said that there was a job. And which train. And which night. And then you drew them a map on the tablecloth, because they said it couldn't be done.
They kept the tablecloth.
It's probably nothing.`,
        tea: `Mr. Halcyon: "I have a tablecloth here, with some beer on it. Is this your handwriting?"`,
        then: `There's a red feather on the floor, by the coal. You'd know it anywhere.
Nobody has worked it out yet. They've all said what rotten luck it was that somebody else should choose *tonight,* of all nights. @face has said it twice.
You could go on agreeing with them.`,
        ways: [{ text: "Agree. It was rotten luck", set: "mum", heard: "@me agrees that it was rotten luck about Captain Lovely." }, { text: "Tell them about the tablecloth", set: "owned", heard: "@me: \"It was me. I told Lovely. I drew a *map.*\"" }] },
      debtor: { tell: "@me: \"I owe the Bank more than I can ever pay. It falls due tonight.\"",
        text: `There's a letter in your boot. You've read it so often that it's coming apart at the folds.
*The Grand Dragon Bank regrets.* It goes on for a page, but that's what it says. You signed for somebody else, years ago, and they ran, and now it's yours, and it has been growing. It falls due tonight, at midnight. If you can't pay in money, they'll take the other thing.
You hadn't known what the other thing was, until you heard her say that somebody had *taken* it.
The letter is signed *H. Halcyon.*`,
        tea: `Mr. Halcyon: "Midnight, wasn't it? I've got it written down. Dear me, look at the time."`,
        then: `Mr. Halcyon's coat is hanging on the back of the cab door. He always took it off to do the accounts.
In the inside pocket there's a bundle of letters, tied up with ribbon. The top one is yours. Under it there are some hundreds more, and they're all due tonight. It would take a while to burn them all. The train will be over the viaduct soon, and the others need your hands.
Yours would only take a second.`,
        ways: [{ text: "Burn yours", set: "cleared", heard: "@me comes back from the cab smelling of smoke, and a good deal lighter." }, { text: "Burn the lot, if it takes all night", set: "jubilee", heard: "@me has burned every letter in Mr. Halcyon's coat, and then the coat." }] },
      axeman: { tell: "@me: \"I used to wear one of those top hats. I've done the eleven o'clock collection myself.\"",
        text: `You still have the hat. It's in a box under the bed.
It was two years, when you were young and hungry. You were good at it. You never hit anybody who paid. There was an old man in third class who never could, and he used to shut his eyes before you got to him, to save you the trouble.
You left. You don't tell people why, and you don't tell them what.
Nobody on that train would know you now. You've thought about it a good deal, and you're nearly sure.`,
        tea: `Mr. Halcyon: "I have your old hat size here, you know. You were *very* good. I was sorry to lose you."`,
        then: `There's an old man from third class at the door of the cab, leaning on two children. He has come all this way up the train to shake everybody's hand.
He gets to you. He takes your hand in both of his. Then he stops, and you see him look at your face, and go a long way back.
His eyes start to close.`,
        ways: [{ text: "Let go, and look away", set: "hat", heard: "@me is looking very hard at a steam gauge." }, { text: "Say it out loud, in front of everybody", set: "sorry", heard: "@me has told third class about the hat. It took some time. Nobody hit them. Somebody has given them some soup." }] }
    },
    says: {
      roofed: ["", "You came aboard by the roof, which nobody had ever done on purpose."],
      mailed: ["", "You came aboard as post."],
      ticketed: ["", "You came aboard with tickets, like honest people."],
      lit: ["The lamplighters know your names now.", "You carried oil for the lamplighters, and they left a light on for you."],
      letter: ["There's a letter in @eyes's coat. It isn't yours.", "You carried one letter for the dead letter office."],
      widow: ["Mrs. Vole is watching you go, and counting.", "You paid Mrs. Vole's fare for her. She never forgot it, which for Mrs. Vole is saying something."],
      honest: ["", "You told each other the truth at the start, or some of you did."],
      kept: ["", "Somebody's mother got her name back, whatever became of everybody else's."],
      trust: ["", "Somebody left the one name that mattered to them on the rack, and trusted the rest of you with it."],
      booked: ["", "The Goliath guild has the Bank's ledger. That's going to be somebody's next problem."],
      burned: ["", "The Bank's ledger went into the firebox. Nobody will ever know how it was done."],
      stranger: ["", "There's a cook who still wonders who that was."],
      brother: ["", "A cook found out that he was somebody's little brother."],
      mum: ["", "Nobody ever did find out how Captain Lovely knew which night to come."],
      owned: ["", "The tablecloth hangs over Sabat's counter now, in a frame."],
      cleared: ["", "One debt to the Bank was settled, very quietly."],
      jubilee: ["", "Four hundred debts to the Bank went up the chimney in one night."],
      hat: ["", "One of you still has a top hat in a box under the bed."],
      sorry: ["", "One of you said sorry to fourteen hundred people, and meant it."],
      four: ["Sabat will remember that you asked about the bowls.", "You asked Sabat about the fourth bowl, and she told you the truth."],
      signed: ["Your names are in the Bank's book now.", "You signed your own names to get aboard, and Halcyon had your papers ready."],
      forged: ["The Bank has three pages of very convincing lies.", "You signed for your tickets as somebody else. Somewhere, a dead duke owes the Bank four fares."],
      stood: ["Third class won't forget that.", "You stood up for third class, and third class stood up for you."],
      looked: ["Nobody in third class will look at you.", "You looked away in third class. They noticed."],
      bird: ["You have a bird. It's asleep.", "You carried Wick's bird the whole length of the train, and it sang when it mattered."],
      cats: ["The Black Cats owe you one. They hate that.", "You cheated the Black Cats better than they cheated you, and they had the manners to stay out of it."],
      loud: ["Somebody will have heard that.", "You let the whole train know that you'd reached the luggage van."],
      promised: ["You've given your word to the engine.", "You gave the engine your word, and it remembered."],
      tail: ["Fourteen hundred people are still on this train.", "You went back for third class when Halcyon cut it loose."],
      left: ["Behind you, in the dark, the singing gets smaller.", "You let the last carriages go. They rolled to a stop in the Shades, and most people walked home from there. Most."],
      lovely: ["You have a pirate. You aren't sure that you wanted one.", "You made friends with Captain Lovely, who tells the story with a good deal more of Captain Lovely in it."],
      took: ["", "Somebody took Mr. Halcyon's envelope and told him a pack of lies. The Bank still has the signature."],
      sold: ["", "Somebody took Mr. Halcyon's envelope and told him the plan. You all know who it was."],
      freed: ["", "You gave every name back, and let the engine go."],
      stays: ["", "One of you gave their name to the engine, so that nobody else would ever have to."],
      deal: ["", "You came to an arrangement with the Bank."]
    },
    scenes: [
      // ------------------------------------------------ one: sunside
      { id: "stall", t: "story", title: "Four bowls", art: ["stall", "sabat"],
        text: `On the bright side of Ashton it's always noon, and under the railway viaduct it's always lunch.
Sabat's noodle stall has one counter, no roof, and the best broth in the seventeenth district. She is seventy if she's a day. She has one good eye and a robber's hands, and she has asked you here because somebody told her that you're cheap.
Every twenty-eight hours the cups start to rattle. Then the *Perpetual* goes over.
It takes eleven minutes to go by. It's black, and as long as a town, and it runs all the way round the outer wall of Throne, through the day and into the dark and out again. It has never stopped. It was built not to.
Sabat waits until the last carriage has gone. Then she wipes down the counter and sets out four bowls, though she hasn't asked how many of you are eating.
Sabat: "I want you to rob that."`,
        ways: [{ text: "Ask who the fourth bowl is for", to: "plan", set: "four" }, { text: "Ask how much is on it", to: "plan" }] },
      { id: "plan", t: "story", title: "The job", to: "jobs", art: ["stall", "sabat"],
        text: `{four}She looks at the bowl for some time.
{four}Sabat: "There were four of us on the last job. Me, Juno Brack, Little Fen."
{four}Sabat: "I can tell you what Fen had for *breakfast.* And every night I put out four bowls, and I don't know who the other one's for."
{four}Sabat: "You don't forget a person. Not like that. Somebody *took* it."
{!four}Sabat: "Enough. It's in the luggage van, in a strongbox as big as a horse."
{!four}She says it a little too quickly. She has put out a fourth bowl, and she keeps turning it round so that the chip faces the wall.
The Grand Dragon Bank owns the *Perpetual.* Every carriage is rented to a different gang of mercenaries, who protect the passengers from robbers, and then rob them. The luggage van is right behind the engine. Nobody has ever got that far up the train and come back to say what's in it.
Sabat: "You get on at the back. You walk to the front. You've got one time round the city, and then it comes past here again and you jump."
Sabat: "I'll have the soup on."` },
      { id: "jobs", t: "story", title: "Who does what", jobs: true, to: "why", art: ["stall", "sabat"],
        text: `Sabat deals four pairs of chopsticks onto the counter, like cards.
Sabat: "Every crew's the same crew. Somebody talks. Somebody opens it. Somebody sees them coming. And somebody stands in the door when it all goes wrong."
Sabat: "If there's fewer than four of you, somebody's working double. I did it for years. It's *murder* on the knees."` },
      { id: "why", t: "story", title: "Why you said yes", secret: "deal", to: "board", art: ["stall", "sabat"],
        text: `Sabat ladles out the soup. She does it without looking, because she's looking at you.
Sabat: "Nobody robs that train for *money.* There's easier money. So I won't ask, and you don't have to say."
Sabat: "But if it's going to matter, say it *here,* where there's soup."
*There's a real reason that you said yes. It's yours alone, and the others don't know it. Read it, and then decide if they ought to.*`,
        ways: [{ text: "Keep it to yourself. It won't matter" }, { text: "Tell the others, before you go", set: "honest", tell: true }] },
      { id: "board", t: "story", title: "It doesn't stop", art: ["stall", "sabat"],
        text: `So you can't get on it at a station. There aren't any.
There's a water tower beside the line, and if you jump from the top of that you might land on a roof. There's a brass hook that swings out to snatch the mail sacks as they go by, and it's rated for four hundredweight. And there's a little painted ticket office on a moving platform, which will take you aboard in perfect comfort, and is free.
Sabat: "*Free.* Mind that. It doesn't cost anything to get on. It's getting off they charge for."
Whichever way you go, it's a different train. It always is, depending on which end you start from.
The cups are starting to rattle.`,
        ways: [{ text: "Up the water tower, and jump", to: "jump", set: "roofed" }, { text: "Hang on to the mail hook", to: "mail", set: "mailed" }, { text: "Go and get a ticket, like honest people", to: "ticket", set: "ticketed" }] },
      { id: "jump", t: "check", title: "All together now", act: "Finesse", all: true, art: ["roofs", ""],
        text: `The roofs go by underneath you at the speed of a galloping horse. @eyes does the counting.
Nobody can do this one for you.`,
        ok: { text: `You come down like cats, one after another, and roll. @hands has lost a hat. Nobody has lost anything that they can't buy another of.
Somebody is clapping. There's a row of people sitting along the edge of the next roof, with their legs over the side, eating onions.`, to: "lamps" },
        cost: { text: `Most of a crew lands on a roof. The rest of it lands on the edge of one, and has to be pulled up by the collar. There's a good deal of language.
Somebody has got hold of @muscle's other arm, and is helping. She has a brass hook for a hand, and a lantern hanging on it.`, to: "lamps" },
        bad: { text: `You don't so much land as arrive.
When you've all stopped rolling, and somebody has got hold of @muscle by the boots, you look up. Six people in railway caps are standing on the next roof, holding crossbows and sandwiches.
It's their lunch break. They look very upset.`, to: "roof" } },
      { id: "mail", t: "check", title: "The mail hook", act: "Force", job: "muscle", art: ["roofs", "sweeper"],
        text: `It comes round the bend like a brass fist. One of you has to catch hold of it. The others have to catch hold of that one.`,
        ok: { text: `There's a bang, and the whole of Ashton goes sideways, and then you're in a pile of mail sacks with all your arms still on.
An old man in grey is sweeping the floor. He sweeps round you. He's whistling something, and he doesn't seem to think that you're at all unusual.
He opens an inner door and holds it for you.`, to: "sorting" },
        cost: { text: `It works. It also takes the skin off both of @muscle's hands, and leaves one of @face's shoes in the seventeenth district.
An old man in grey is sweeping the mail van. He looks at the shoe that's left, goes to a box marked LOST, and finds you one that nearly matches. Then he holds open an inner door.`, to: "sorting" },
        bad: { text: `The hook was rated for four hundredweight in the year it was made.
It breaks, and throws you up instead of in. You come down on a roof in a shower of other people's letters. There's a crew of six up here, in railway caps, having their lunch.
Nobody says anything for a moment. Then somebody puts down a sandwich and picks up a crossbow.`, to: "roof" } },
      { id: "ticket", t: "story", title: "Sign here", art: ["dining", ""],
        text: `The clerk has a green hood, no visible face, and beautiful manners. Tickets are free. There's only the form.
It's a long form. Right at the bottom there's a space for your name, and above it some very small print, which @eyes reads aloud.
*The passenger deposits the above with the Bank, to be returned upon payment of the fare.*
@eyes: "The above *what?*"
{angel}The clerk looks @angel up and down, and turns to another page. Angels can go as passengers or as freight. Freight has a better view.
The clerk: "Just the name, please. Press *hard.*"`,
        ways: [{ text: "Sign your real names. What harm can it do?", to: "second", set: "signed" }, { text: "Sign, but as somebody else", to: "forge" }] },
      { id: "forge", t: "check", title: "Somebody else", act: "Sway", attr: "Guile", job: "face", art: ["dining", ""],
        text: `The pen gets heavier as it writes. It knows its work, and it can tell that it's being lied to. You'll have to *be* somebody else, for about as long as it takes to sign.`,
        ok: { set: "forged", text: `@face signs for the whole party as the late Duke of Narrows and his household, with a flourish. The pen believes every word. It seems rather honoured.
The clerk bows you aboard. First class is that way, Your Grace. There's been some mistake with the booking, so Your Grace will be in second.`, to: "second" },
        cost: { set: "forged", text: `It takes all of @face's breath and three goes at the signature. By the end of it the Duke of Narrows is a real person, with debts and a bad knee, and @face can't quite remember what their own mother calls them.
It comes back after a minute. It's a *bad* minute.`, to: "second" },
        bad: { text: `The pen stops. It writes one word on its own, in red. The word is LIAR.
The clerk: "Oh, *dear.*"
The clerk rings a little bell. You leave by the window, and then by the ladder, and a lot of people in railway caps come up after you.`, to: "roof" } },
      { id: "lamps", t: "story", title: "The people on the roof", art: ["roofs", ""],
        text: `They're the lamplighters. There are nineteen of them, and they live up here, in the lee of the chimneys, because somebody has to light the lamps before the train goes into the dark. It takes them all day. By the time they've done the front, the back needs doing again.
The one with the hook is called Mother Tallow. She's as brown as a boot, and ties herself to things without noticing that she's doing it.
Mother Tallow: "You jumped. On *purpose.* Well, I've seen stupid, but that was lovely."
She looks at the long line of dark lamps, going away toward the engine, and then at the cans of oil, and then, rather hopefully, at you.
Mother Tallow: "We're two short, this time round. There was a bridge. I don't suppose you're going *up* the train?"`,
        ways: [{ text: "Take a can each, and light them as you go", to: "third", set: "lit" }, { text: "You can't carry oil and rob a bank. Say sorry, and go in", to: "third" }] },
      { id: "sorting", t: "story", title: "Dead letters", art: ["mailvan", ""],
        text: `The walls are pigeonholes, from the floor to the roof, and every one is full. The postmistress has a grey bun with four pencils in it. Her badge says MISS QUILL. She's holding a letter up to the light.
Miss Quill: "Here's another. *To my husband.* Well, *whose?* It was perfectly clear when she posted it."
People write to the passengers, she says. Then the passenger's name is gone, and so nobody can say who the letter's for. They can't be delivered, and they can't be sent back. She has been here for thirty years, and she's never thrown one away.
She has one that won't stay in its hole. It falls out every time they go over a certain viaduct. It's addressed to *S., at the noodle stall.* There isn't any stamp, and the back says only *From B.*
Miss Quill: "I'm not permitted to ask. But if anybody were to be getting *off...*"`,
        ways: [{ text: "Put it in your coat. You know the address", to: "third", set: "letter" }, { text: "You've got enough to carry. Leave it in its hole", to: "third" }] },
      { id: "second", t: "story", title: "Second class", art: ["dining", ""],
        text: `It's very nice, in second class. It has curtains. Everybody is polite, and everybody is rather vague.
The woman across from you has on a good black dress. She's been round eleven times. She only meant to visit her sister.
Mrs. Vole: "One pays as one goes, you see. It's very fair. I gave them my middle name first, as I never used it. Then my maiden name. I've nearly got to the end of Vole."
Mrs. Vole: "When it's all gone, they move you down to third. I'm told that it's quite lively."
A conductor is coming along the seats with a brass punch and a basket full of little tags. He has got as far as her. She starts to take off her glove.
@eyes sees that his hand is out for a *coin,* as well. It says so on his hat. Nobody has ever thought to mention it.`,
        ways: [{ text: "Turn out your pockets, and pay her fare in money", to: "third", set: "widow" }, { text: "Don't draw attention to yourselves", to: "third" }] },
      { id: "roof", t: "fight", title: "The rail crew's lunch", ride: { low: [2, 4] }, foes: [["silver-spike-rail-crew", 1], ["cutpurses", 1], ["patkun-sharper", 3]], by: { 2: [["silver-spike-rail-crew", 1], ["patkun-sharper", 1]], 3: [["silver-spike-rail-crew", 1], ["cutpurses", 1], ["patkun-sharper", 1]] }, floor: "roofs", to: "third", lose: "roofx", art: ["roofs", ""],
        text: `They're hired to keep people off the roof. This is the first time that anybody has ever been *on* it.
Mind the gaps. And when somebody shouts *bridge,* don't be standing on the water tank.` },
      { id: "roofx", t: "story", title: "The man with the broom", to: "third", art: ["roofs", "sweeper"],
        text: `The last thing that @muscle sees is a boot, and then a lot of sky.
Then somebody gets you all by the collars, one at a time, and posts you down a hatch like parcels. He's an old man in grey, with a broom under his arm. He puts the hatch back, and sweeps up your teeth.
@face: "Thank you. Who are you?"
He thinks about that. You can see him go and look for it, and come back without it.
He shrugs, and goes on up the train, whistling.` },

      { id: "third", t: "story", title: "Third class", art: ["third", "wick"],
        text: `You had thought that it would be a carriage.
It's a town. It's eleven carriages long and the bunks go up to the roof. There are cooking fires, a barber, two temples, and a school. Fourteen hundred people live here, and most of them only meant to go as far as the next bridge. Then they found out what it costs to get off.
A girl of about nine has decided that you're hers. She's called Wick, because of the lamps. It's what she does, so it's what she's called. She was born between the Shades and the Gate of Apes.
Wick: "Everybody's got a tag. Mine's blank, 'cause I never had one to give them. What's it like outside? Does it really not *move?*"
{goblin}She has a good long look at @goblin's ears. Then she asks, very politely, if she can hold one.
{!goblin+devil}She has a good long look at @devil's teeth. Then she asks, very politely, if they're all real.
Then the far door bangs open and she's gone, up into the bunks like a mouse. Eight men in top hats have come in. The Axe Gang rents this end of the train.
The man in front: "Good afternoon, ladies and gentlemen. It's that time *again.*"`,
        ways: [{ text: "Get up, and stand in the way", to: "gang" }, { text: "Have the Face explain that the fare has been abolished", to: "talk" }, { text: "You're here to do a job. Look at the floor", to: "bed", set: "looked" }] },
      { id: "talk", t: "check", title: "A change of policy", act: "Command", job: "face", art: ["third", ""],
        text: `There's a cap on a hook by the door, with a brass badge on it. @face puts it on. It's remarkable what people will believe about a hat.`,
        ok: { set: "stood", text: `@face: "*Inspection.* Who's in charge here? You? Is that a *regulation* hatchet?"
It isn't. There isn't any such thing. By the time they've worked that out, they're in the corridor, the door is locked, and the man in front is holding a receipt for eight hatchets.
For a moment nobody in third class makes a sound. Then an old woman starts to laugh, and can't stop.`, to: "bird" },
        cost: { set: "stood", text: `It nearly works. They hand over the hatchets, and seven of them go quietly. The eighth one asks to see @face's papers.
@muscle shows him out. It's a moving train, but there's a hedge.`, to: "bird" },
        bad: { text: `The man in front listens to all of it, very politely.
The man in front: "That's *my* hat."`, to: "gang" } },
      { id: "gang", t: "fight", title: "The eleven o'clock collection", set: "stood", ride: { hold: 4, end: "Somebody in the bunks stands up, with a saucepan. Then everybody does. The Axe Gang looks at fourteen hundred people, and leaves." }, foes: [["axe", 1], ["thugs", 1], ["cutpurses", 1], ["patkun-sharper", 3]], by: { 2: [["axe", 1], ["patkun-sharper", 2]], 3: [["axe", 1], ["thugs", 1], ["patkun-sharper", 2]] }, floor: "third", to: "bird", lose: "gangx", art: ["third", "gang-brawler"],
        text: `People are pulling their children up into the bunks. Somebody takes the soup off the stove, so that it won't get spilled. They've done this before.
What they haven't seen before is anybody standing up. They're watching you very closely. If it went on for long enough, somebody might join in.` },
      { id: "gangx", t: "story", title: "Down, and out", set: "stood", to: "bird", art: ["third", ""],
        text: `You wake up on the floor of third class with fourteen hundred people looking at you.
The Axe Gang has been and gone. They took what they came for. But nobody here has ever seen them have to *work* for it, and one of them left without his front teeth.
Somebody has put a pillow under @muscle's head. Somebody else has put a bowl in @eyes's hand. It's the good soup.` },
      { id: "bird", t: "story", title: "Contraband", art: ["third", "wick"],
        text: `Later, when the lamps are lit, Wick comes and sits by you with something under her coat.
It's a cage, about as big as a teapot. There's a small brown bird in it, fast asleep.
Wick: "You're not allowed them. It's the *only* rule. You can have a knife or a goat or anything. But if they find a bird, they stop the soup for a week."
@eyes: "Whose rule is it?"
Wick: "Mr. Halcyon's. He's the Bank. He lives at the front, and he's never, ever come down here."
She looks at the bird, and then she looks at you. She pushes the cage an inch across the blanket.
Wick: "It sings when it's scared. You could borrow it. If you bring it *back.*"`,
        ways: [{ text: "Take the bird, and promise to bring it back", to: "bed", set: "bird" }, { text: "It's hers. Tell her to keep it safe", to: "bed" }] },
      { id: "bed", t: "rest", title: "Somebody's bunk", to: "one", art: ["third", ""],
        text: `{stood}Nobody will let you pay for anything. You're given three dinners and the bunk nearest the stove, and a man you've never met insists on mending @face's coat.
{looked}You find a corner. The collection takes half an hour. You can hear all of it. When it's over, a woman comes past with a pan of soup, looks at each of you, and keeps walking.
The wheels say the same thing over and over. Outside, for the first time in your lives, the sun is going down. It isn't really. It's only that you're leaving it behind.` },
      { id: "one", t: "grow", title: "The light on the wall", to: "two", tier: false, xp: 4, art: ["third", ""],
        text: `The light goes gold, and then red, and slides along the carriage until it's only on the ceiling. Fourteen hundred people stop what they're doing to watch it. They do it every day.
You wake up knowing something that you didn't know before.` },

      // ------------------------------------------------ two: twilight
      { id: "two", t: "chapter", title: "Twilight", to: "cars", art: ["roofs", ""],
        text: `Between the day side of Throne and the night side there's a strip, about a mile wide, where it's always just after sunset. The *Perpetual* takes an hour and a half to cross it. In that time you have to get from third class to the engine.
{roofed}There's a light going on, a long way up the roof, and then another. The lamplighters have started. You know the ladders now, so you'll go by the roof and the goods cars.
{mailed}The sweeper is waiting at the grille. He has a key to the mail side of the train, where nobody goes but the porters. He jingles it.
{ticketed}You have tickets. They don't say *which* class, if you hold a thumb over it. So you'll go by the passenger side, with your chins up.` },
      { id: "cars", t: "dungeon", title: "Up the train", to: "dining", art: ["beasts", ""],
        text: `Every carriage belongs to somebody else, and none of them like visitors.`,
        rooms: [
          { id: "r1", x: 2, y: 5, title: "The last door", text: `There's a brass grille between third class and everything else. On this side it says NO PASSENGERS. On the other side it says NO PASSENGERS, but in gold.
@hands has it open before anybody has finished reading.
{roofed}You can go on through the carriages, or there's a ladder up to the roof.
{mailed}You can go on through the carriages, or the sweeper has the little side door open.
{ticketed}You can go on through the carriages, or there's a door with a curtain, and a bell.` },
          { id: "r2", x: 2, y: 4, e: false, title: "The Black Cats", has: "check", act: "Finesse", job: "hands", text: `This one belongs to the Black Cat company. They've taken out the seats and put in a card table. Nine mercenaries in black fur look round at you, and the one with the deck pushes out a chair with her foot.
The dealer: "House rules. You win, you walk through. You lose, you walk *back.*"
She shuffles. It's very good. It's nearly good enough for you not to see her do it.`,
            ok: { set: "cats", text: `She deals herself four queens. @hands turns over five.
Nobody breathes. Then the whole table roars, and somebody slaps @hands on the back hard enough to loosen a tooth. They keep the money, of course. But they open the door, and they don't look at who goes through it.` },
            cost: { text: `You lose, but so slowly and so well that they've grown fond of you by the end. They let you through in your socks.` },
            bad: { text: `The ace falls out of @hands's sleeve. So does another one. There are six knives in the table before the second one lands.
@face talks. @face has never talked so fast. You get through, but it costs you everything that was in your pockets, and two buttons.` } },
          { id: "r3", "if": "roofed", x: 3, y: 5, title: "Up the ladder", has: "check", act: "Travel", job: "eyes", text: `The wind up here has come a long way to meet you. The next roof is wet, the one after that has a chimney, and there's a low bridge somewhere ahead. @eyes goes first.`,
            ok: { text: `@eyes: "*Down!*"
You all lie down. The bridge goes over your heads, and takes somebody's feather with it. You have the finest view in Throne, and it's nearly free.` },
            cost: { text: `You learn about the bridge at about the same time as the bridge learns about you. It only gets @muscle's hat. It was a good hat.` },
            bad: { text: `There isn't time to shout. You end up hanging down the side by your fingers, all in a row, past the windows of second class. A lady with a teacup looks out at you. After a moment she pulls down the blind.` } },
          { id: "r4", "if": "roofed", x: 2, y: 3, title: "Livestock", has: "fight", ride: { waves: [[2, "rog", 1]] }, foes: [["rog-pack", 1], ["rog", 3], ["dolo-monkeys", 1]], by: { 2: [["rog-pack", 1], ["rog", 1]], 3: [["rog-pack", 1], ["rog", 1], ["dolo-monkeys", 1]] }, floor: "beasts", loot: [{ k: "use", of: "Herbal brew" }], text: `The next carriage is straw, and bars, and a smell you could lean on. It's going to a menagerie in Palaces. There are a good many cages with teeth in them.
There are also some cages with their doors open.
And there's one big one at the back with a door that isn't going to last.
@eyes: "Is that one *supposed* to be...?"` },
          { id: "r5", "if": "roofed", x: 3, y: 4, title: "The water tank", loot: [{ k: "use", of: "Smoke pellet" }], text: `Somebody has made a home up here, behind the tank. There's a blanket folded very square, a tin cup, and a broom leaning on the chimney.
On the back of the tank there are marks scratched in the paint, in fives, one for every time round. You stop counting at four thousand. Above them he has tried to write something. It starts with a B, and then he's crossed it out. He has tried it again, and crossed that out as well. He's been at it for years.` },
          { id: "r10", "if": "mailed", x: 3, y: 5, title: "The mail chute", has: "check", act: "Force", job: "muscle", text: `The side door opens on a brass pipe, as wide as a barrel. It's how they send the heavy sacks up the train. There's a lever, and a gauge that says LETTERS, PARCELS, PIANOS.
@muscle looks at the pipe. The pipe looks at @muscle.`,
            ok: { text: `@muscle puts a shoulder to the lever and pushes it right round to PIANOS. There's a noise like a giant swallowing. You come out forty yards further up, in a heap, *beautifully* sorted by weight.` },
            cost: { text: `You get as far as the bend. Then it's @muscle's turn, and the whole pipe stops working until somebody thinks of butter.` },
            bad: { text: `The lever comes off. You go up the chute, and down the chute, and up it again. By the time that somebody shuts it off you've each been stamped REFUSED in three places.` } },
          { id: "r11", "if": "mailed", x: 3, y: 4, title: "The shelf marked B", loot: [{ k: "use", of: "Smoke pellet" }], text: `These are the ones that nobody has ever come for, packed in tight by the first letter. The shelf marked B has a groove worn in the wood in front of it, where somebody has stood.
They've all been opened, and read, and folded up again very small. *Bram, come home. Dear Bernard. To my own Bettany.* He's been going through them one at a time, for years, to see if any of them was his.
@hands looks round. The sweeper is very busy with a corner.` },
          { id: "r12", "if": "mailed", x: 2, y: 3, title: "The dead letter van", has: "fight", foes: [["dead-letter-carrier", 2], ["shades", 1], ["cutpurses", 1]], by: { 2: [["dead-letter-carrier", 1], ["shades", 1]], 3: [["dead-letter-carrier", 2], ["shades", 1]] }, floor: "mailvan", loot: [{ k: "use", of: "Herbal brew" }], text: `The porters on this side are grey, and tall, and have been at it for so long that there isn't much left of them but the uniform. They're sorting. They pick up whatever's in front of them, look for the address, and put it where it goes.
One of them picks up @face. It looks at the front, and it looks at the back.
It can't find an address. It turns towards the furnace.` },
          { id: "r13", "if": "ticketed", x: 3, y: 5, title: "The smoking car", has: "check", act: "Command", job: "face", text: `There are nine gentlemen in here, and one cigar, which seems to be the whole of the air. They all stop talking.
A gentleman: "I say. Is this seat *taken?* By somebody we *know?*"`,
            ok: { text: `@face sits down, and holds out a hand, and doesn't say anything at all. After a moment somebody puts a brandy in it. In four minutes you own a small share in a canal.
They hold the far door for you, and ask to be remembered to your uncle.` },
            cost: { text: `They're very decent about it. They only want to know who your people are, and where you went to school, and by the end of it @face is engaged to somebody's niece. She's said to have a wonderful seat on a horse.` },
            bad: { text: `@muscle has picked up the cigar, to see what it is, and bitten the end off. Nobody says a word. Nobody *needs* to. You walk the whole length of that carpet, and you can feel every eye on your boots.` } },
          { id: "r14", "if": "ticketed", x: 3, y: 4, title: "The fitting room", loot: [{ k: "use", of: "Smoke pellet" }], text: `When you've paid with all of your name, somebody has to change your clothes. You don't need *those* any more.
They're all here, on hangers, with the gloves pinned to the sleeves. There's a wedding dress. There are a great many small shoes. At the end of the rail there's a good brown coat from forty years ago, with a tin whistle in the pocket, and a pawn ticket, and half a bag of bird seed.
Somebody has brushed it. You can tell that it's been brushed every day. He can't have known why.` },
          { id: "r15", "if": "ticketed", x: 2, y: 3, title: "The opera car", has: "fight", foes: [["fragrant-flower-guard", 2], ["patkun-sharper", 1], ["cutpurses", 1]], by: { 2: [["fragrant-flower-guard", 1], ["cutpurses", 1]], 3: [["fragrant-flower-guard", 1], ["patkun-sharper", 1], ["cutpurses", 1]] }, floor: "opera", loot: [{ k: "use", of: "Herbal brew" }], text: `It's the third act. There's a stage no bigger than a door, and on it a very large woman is dying of love. The house is full. You go along the front row, bent over, saying *excuse me.*
She stops. She points.
The soprano: "*Those* are not their *tickets!*"
It's the best note that she's hit all night. Half of the audience gets up, and it turns out that the good seats were all bought by the guards.` },
          { id: "r6", x: 3, y: 3, title: "The galley", heal: 1, text: `It's hot, and bright, and there are eleven cooks. Every one of them has a blank tag round their neck. Not one of them asks who you are. They don't seem to think that it's a thing you can ask.
One of them looks at the state of you, and sits you down, and gets out the brandy and a needle.` },
          { id: "r7", x: 2, y: 2, title: "The sleeping car", has: "check", act: "Sneak", job: "eyes", text: `There are forty berths with forty curtains. Somebody in here is snoring like a sawmill. Outside every curtain there's a pair of boots, and there's a loaded pistol in every other boot. It's a carriage full of bankers.`,
            ok: { text: `You go through on your toes, in time with the snoring. @eyes even puts one of the boots straight.` },
            cost: { text: `You're nearly through when somebody sits up. He looks at @face for a long time.
The banker: "Mother?"
@face: "Go back to sleep."
He does.` },
            bad: { text: `It was the last pair of boots. There's no excuse for it.
The curtains open one at a time, all the way down the carriage. You shut the far door behind you, and @muscle bends the handle, and you listen to forty bankers pulling on it in their nightshirts.` } },
          { id: "r8", x: 3, y: 2, title: "The inspector's office", xp: 1, find: "A page from the fuel ledger", text: `There's nobody in. There's a desk, a stamp, and a ledger that's marked FUEL.
@hands opens it, and looks for the coal. There isn't any coal. There's a column of dates, and beside each of them there's a name.
*Anselm Roe. Third class. Two hundred miles. Pell Dunmarrow. Third class. Ninety miles; thin. Infant, unnamed. No use.*
It goes back three hundred years. @hands tears out the last page, and for once nobody makes a joke.` },
          { id: "r9", x: 2, y: 1, title: "First class", out: true, text: `The carpet starts here. So do the chandeliers. Everything that can be gold is gold, and somebody has wrapped all the door handles in felt, so that they won't make a noise.
At the end of the corridor there's a table laid for one. A card is propped against the glass.
*To the persons who have come up from the back. I should so like to meet you. One at a time, if you please; the dining car is rather small.*
*H. Halcyon, Vice President (Rolling Stock)*` }
        ] },
      { id: "dining", t: "story", title: "A table for one", to: "after", art: ["dining", "gilded-devil-broker"],
        text: `Mr. Halcyon is a gilded devil. He has on a gold mask with a kind expression, and a great many very good robes, one on top of another. He stands up when you come in, and he doesn't sit down until you have.
He sees you one at a time. He shuts the door himself. *What he says to each of you is between you and him.*`,
        each: [
          `Mr. Halcyon: "You're the clever one. I always like to start with the clever one."
He pours the tea. He slides an envelope across the cloth. It's thick, and it has your name on it, spelled correctly.
Mr. Halcyon: "That's yours. I won't insult you by saying what it's for. I only want to know what your friends are here to take."
Mr. Halcyon: "You needn't tell them that you told me. I certainly shan't."`,
          `Mr. Halcyon: "Milk? No. I do *like* a person who knows their mind."
Your envelope is already on the table. It's rather thinner than the last one. He lets you notice that.
Mr. Halcyon: "Your colleague has just been sitting where you are. We had such a good talk."
Mr. Halcyon: "I'll be frank with you, somebody is going to tell me what you're all here for, and I pay the *first* person best. Was that you? Or am I too late?"`,
          `Mr. Halcyon: "They don't tell you everything, you know. The others. I expect you had noticed."
He turns your envelope round with one gold finger, so that it's facing you.
Mr. Halcyon: "An old woman with one eye sent you. She was on my train once. Did she mention what she *left* here? No? Well."
Mr. Halcyon: "You ought to know who you're working for. Tell me what it is that she wants, and I'll tell you what she did."`,
          `Mr. Halcyon: "And last of all, the one who'll have to carry it."
He looks tired, or the mask does. He doesn't bother with the tea. He puts the envelope straight into your hand, and closes your fingers over it.
Mr. Halcyon: "There's a door behind me, and a little platform. In ten minutes we pass a bank of grass."
Mr. Halcyon: "It's quite soft. You could be *home.* Just tell me what the rest of them came for, and step off."`
        ],
        ways: [{ text: "Finish the tea. Leave the envelope where it is" }, { text: "Take the envelope, and tell him a pack of lies", set: "took", loot: "Liar's knucklebone" }, { text: "Take the envelope, and tell him the plan", set: "sold", loot: "Liar's knucklebone" }] },
      { id: "after", t: "story", title: "In the corridor", to: "door", art: ["dining", ""],
        text: `You meet on the far side, by the coal scuttle. Nobody asks. Everybody looks at everybody else's pockets.
@face: "Well, I thought that he was *charming.*"
{devil}@devil doesn't laugh. A devil can always smell what another devil has eaten, and Mr. Halcyon has been eating *people's mothers' names for them.*
It's the first time that any of you have noticed the quiet. In first class you can't hear the wheels at all. And when you can't hear the wheels, you can hear something else, up ahead, slow and deep. It sounds like somebody breathing in their sleep.` },
      { id: "door", t: "check", title: "The luggage van", act: "Make", job: "hands", art: ["racks", ""],
        text: `The door has nine locks. Eight of them are only expensive. The ninth is a brass face about as big as a plate, and its eyes are shut.
@hands: "Nobody *sneeze.*"`,
        ok: { text: `The ninth lock wakes up just as the last pin drops. It opens its mouth to scream, and @hands puts a boiled sweet in it.
It looks surprised. It shuts its eyes again. The door swings open without a sound.`, to: "vault" },
        cost: { text: `Eight locks, eleven minutes, and two broken picks. The ninth one gets as far as "Thie..." before @muscle puts a hand over it. It bites. You go in with the whole brass face still hanging off @muscle's thumb.`, to: "vault" },
        bad: { set: "loud", text: `The face opens its eyes.
It has a *wonderful* voice. They must be able to hear it in Spires.
The lock: "THIEVES! THIEVES IN THE LUGGAGE! THIEVES!"
@muscle opens the door the other way.`, to: "vault" } },
      { id: "vault", t: "fight", title: "Left luggage", foes: [["mimic-room", 1], ["shades", 1], ["dead-letter-carrier", 2]], by: { 2: [["mimic-room", 1], ["dead-letter-carrier", 1]], 3: [["mimic-room", 1], ["shades", 1], ["dead-letter-carrier", 1]] }, floor: "racks", to: "tags", lose: "vaultx", art: ["racks", "shades"],
        helps: [{ "if": "sold", text: "Somebody told Halcyon the plan. He has put men in here to wait for you.", add: [["cutpurses", 1]] }, { "if": "loud+!sold", text: "The lock woke the guards, and they're already here.", add: [["cutpurses", 1]] }, { "if": "cats", text: "The Black Cats heard the noise. They've decided that they didn't, and they've sent a bottle down the corridor. Everyone starts with some Vigor.", vigor: 3 }],
        text: `There's no strongbox. There are trunks, up to the ceiling, with nobody's name on them, and grey porters standing among them with their hands hanging down.
One of the trunks is breathing.` },
      { id: "vaultx", t: "story", title: "Put away", to: "tags", art: ["racks", "sweeper"],
        text: `The porters don't kill you. They're porters. They pick you up, look for your labels, don't find any, and put you on a shelf.
It takes @hands twenty minutes to get the strap undone from the inside. By then the lamps are out, and the porters have gone back to standing still.` },
      { id: "tags", t: "story", title: "What was in the luggage van", to: "lost", art: ["racks", "sweeper"],
        text: `Behind the trunks there's a curtain. Behind the curtain there's a rack that runs the whole length of the van, and on it there are tags. They're plain brown luggage tags on loops of string. There are nine thousand of them, and every one has a name on it.
They're all swinging, gently, in time. That's what was breathing.
@eyes finds the year that Sabat robbed the train. It's one tag in the middle of a row. *Bertram Oll. Third class.*
On the back, the clerk has written down where the name was taken from. They're very thorough. *Husband of S. Oll, called Sabat.*
She didn't forget one of her crew. She forgot that she was *married.*
A long iron pipe goes from the end of the rack, through the wall, and into the engine.` },
      { id: "lost", t: "story", title: "Lost property", gift: "relic", to: "engine", art: ["racks", "sweeper"],
        text: `The sweeper has come in behind you. He sets his broom against the wall, and looks at the trunks, and then at you.
He goes along the row, tapping the lids, until he finds one that he likes the sound of. He kicks the lock off.
These belonged to people who couldn't pay, and now there isn't anybody left who knows whose they were. He holds the lid open. *Go on,* says his face. *They'd want somebody to.*` },
      { id: "engine", t: "story", title: "The other end of the pipe", art: ["racks", "armour-bound-devil"],
        text: `@hands puts an ear to the pipe. Then @hands steps back from it, rather quickly.
The Perpetual: "I can hear you. I can hear *everyone.* I have nine thousand names, and none of them is mine."
Every name that's hung on a devil makes it smaller. Everybody knows that. The Bank caught something enormous three hundred years ago, and put it in a boiler, and it has been hanging names on it ever since.
The Perpetual: "They hold me down, and they burn so slowly. I used to eat *stars.* Now I go round."
{devil}The Perpetual: "There's a little one with you. @devil. I can hear it *rattle.* I knew your people when they were weather."
The Perpetual: "Take them off me. Say that you will. Nobody has said anything to me since the bolts went in."`,
        ways: [{ text: "Give it your word. You'll let it go", to: "berth", set: "promised" }, { text: "\"We're thieves. We'll see.\"", to: "berth" }] },
      { id: "berth", t: "rest", title: "Nobody looks in the luggage", to: "twoxp", art: ["racks", "sweeper"],
        text: `The sweeper shows you where he hides when the inspectors come. It's a wardrobe with no back. There's room for everybody, if nobody is proud.
He sits outside with his broom across his knees. He's whistling that tune again, the same eight notes. He always stops in the same place, as though somebody else ought to be doing the rest.` },
      { id: "twoxp", t: "grow", title: "The last of the light", to: "three", tier: false, xp: 4, art: ["racks", ""],
        text: `There's a crack in the boards, and through it you watch the edge of the sky. It's green, and then it's a colour that hasn't got a name.
Then somebody turns out the sun.` },

      // ------------------------------------------------ three: shadeside
      { id: "three", t: "chapter", title: "Shadeside", to: "cut", art: ["couple", ""],
        text: `No light has touched this half of the line for ten thousand years. The *Perpetual* goes through it with every window shuttered, as fast as it can.` },
      { id: "cut", t: "story", title: "Economies", art: ["couple", "gilded-devil-broker"],
        text: `The jolt throws you out of the wardrobe.
You get to the back window in time to see it. Mr. Halcyon is standing on the last platform of first class in his good robes, with a lamp in one hand and a brass pin in the other. He's reading from a small card.
Mr. Halcyon: "...that owing to *attempted theft,* the Bank regrets that it can no longer guarantee the service. Third class will terminate here."
He drops the pin over the side.
There's a gap between the carriages. It's a foot wide, and then it's a yard. On the other side of it you can see Wick's face, and a great many faces behind it. They're going to stop on the line, in the dark, in the Shades, with nobody to guard them. And everything that lives in the Shades can smell soup.
{promised}Behind you, in the pipe, something very old is holding its breath.`,
        ways: [{ text: "Go back. Get that pin in, whatever it takes", to: "tail" }, { text: "Go on. Stop the engine, and you stop all of it", to: "rivals", set: "left" }] },
      { id: "tail", t: "check", title: "Everybody pull", act: "Force", all: true, art: ["couple", "wick"],
        text: `There's a chain. On the far platform somebody has already thrown the other end of it. There are eleven carriages and fourteen hundred people on it, and a goat.
@muscle takes the front. Everyone else takes @muscle.`,
        helps: [{ "if": "stood", text: "Third class hasn't forgotten what you did. Two hundred people have got hold of the other end. Everyone gets 1 more die.", dice: 1 }],
        ok: { set: "tail", text: `It comes an inch at a time. Somebody over there is calling the stroke, and it's the song that the sweeper whistles, only they know the rest of it.
The couplings meet with a noise like a church falling over. Wick leans across and drops in the pin. It's a soup ladle.`, to: "rivals" },
        cost: { set: "tail", text: `It comes, and it takes the skin off your hands, and at the last moment it very nearly goes again. @hands jams the coupling with the first thing within reach. It's @face's good coat.
It holds. They cheer so loudly that you can't hear what @face is saying, which is just as well.`, to: "rivals" },
        bad: { text: `You've almost got it. Then the lamp on first class swings round, and behind it there's a line of railway caps and a lot of crossbows.
An officer: "Drop the *chain,* please!"
You can't fight and pull. @muscle wraps the chain twice round the rail, and turns round.`, to: "couple" } },
      { id: "couple", t: "fight", title: "Holding the chain", set: "tail", ride: { hold: 4, waves: [[2, "cutpurses", 1], [3, "fragrant-flower-guard", 1]], end: "The couplings meet, with a noise like a church falling over. Wick drops in the pin, and two hundred people with ladles come across it." }, foes: [["silver-spike-rail-crew", 1], ["axe", 1], ["fragrant-flower-guard", 2]], by: { 2: [["silver-spike-rail-crew", 1], ["fragrant-flower-guard", 1]], 3: [["silver-spike-rail-crew", 1], ["cutpurses", 1], ["fragrant-flower-guard", 2]] }, floor: "couple", to: "rivals", lose: "tailx", art: ["couple", ""],
        text: `There's a yard of nothing on either side of you, and a chain that's singing like a wire. Behind you they're hauling it in, a foot at a time. More of the guard are coming down the train.
You don't have to beat them. You only have to still be *here.*`,
        helps: [{ "if": "widow", text: "Mrs. Vole has shut the door of second class, and is standing on the other side of it with an umbrella. Nobody else gets through.", hush: true }] },
      { id: "tailx", t: "story", title: "The chain", set: "left", to: "rivals", art: ["couple", ""],
        text: `The chain goes. It makes one sharp sound, like a slap.
You lie where you've fallen and watch the lights of third class get small. They've started singing. They aren't frightened of the dark. They've been through it four thousand times.
The sweeper is standing on the edge with his broom held out, as if there were some way that they could still reach it.` },
      { id: "rivals", t: "story", title: "The other robbery", art: ["roofs", "black-cat-mercenary"],
        text: `{tail}You climb for the roofs, with fourteen hundred people cheering you on. It isn't *subtle.*
{left}You climb for the roofs, and you don't look back.
You're three carriages from the engine when a grappling hook comes up over the edge, and then another, and then a magnificent hat.
Captain Lovely: "*Nobody move!* This train is being robbed by Captain Lovely and the Bridge Boys!"
There's a silence. The hat is red, and as wide as a door. The Captain used to be a Black Cat, until the company asked for the hat back.
The Captain looks at your crowbar. You look at the Captain's sack, which has a hole in it.
Captain Lovely: "Oh, you're *joking.* Tonight? We've been planning this for a *year!*"`,
        ways: [{ text: "Offer a partnership. They can have first class", to: "join" }, { text: "You haven't got time for this", to: "boys" }] },
      { id: "join", t: "check", title: "Professional courtesy", act: "Sway", job: "face", art: ["roofs", "black-cat-mercenary"],
        helps: [{ "if": "pirate", text: "The Captain seems to know @pirate from somewhere, and is trying very hard to wink. 1 more die.", dice: 1 }],
        text: `{pirate}Captain Lovely: "I don't know *any* of you people. I've never seen @pirate before in my life, or drunk with them."
There are forty sleeping bankers back there, with their boots outside the curtains. It's only a question of letting the Captain think of it first.`,
        ok: { set: "lovely", text: `@face: "I couldn't possibly tell you about the bankers."
Captain Lovely: "What bankers?"
Two minutes later you've shaken hands on it. The Boys are off down the ladder with their sacks, as happy as children. The Captain stays. The Captain wants to see how *professionals* do it.`, to: "fire" },
        cost: { set: "lovely", text: `It's a deal. It takes a while, as the Captain wants it in writing, and wants top billing, and can't spell *billing.* @face has to promise that whoever tells this story will mention the hat.
It was a very fine hat.`, to: "fire" },
        bad: { text: `@face: "With respect, this is a job for professionals."
It was going so well.
Captain Lovely: "*Boys!*"`, to: "boys" } },
      { id: "boys", t: "fight", title: "The Bridge Boys", ride: { rout: "mo_lovely", low: [2, 5], end: "The Boys look at the Captain, lying there under the hat, and remember that they've all got mothers. They go over the side with their sacks." }, foes: [["mo_lovely", 1], ["thugs", 1], ["axe", 1], ["cutpurses", 1], ["patkun-sharper", 2]], by: { 2: [["mo_lovely", 1], ["cutpurses", 1], ["patkun-sharper", 1]], 3: [["mo_lovely", 1], ["thugs", 1], ["cutpurses", 1], ["patkun-sharper", 2]] }, mons: [LOVELY], floor: "parting", to: "fire", lose: "boysx", art: ["roofs", "black-cat-mercenary"],
        helps: [{ "if": "lit", text: "Every lamp on this roof is burning, because you lit them, and Mother Tallow's people are throwing onions. Everyone starts with some Vigor.", vigor: 3 }],
        text: `They've never robbed a train before. Nobody has told them that you don't fight *standing up* on one.
There are two couplings between you and them, and one of them is very old.` },
      { id: "boysx", t: "story", title: "Robbed", to: "fire", art: ["roofs", "black-cat-mercenary"],
        text: `They tie you to a chimney with your own rope, and then they can't agree on what to steal. They've got one of your boots and a door handle when the train goes into the long bend.
You're tied on. They aren't.
Captain Lovely, going past: "*Curse* you!"
It's a canal. They'll be fine. @hands has had the knots undone for some time.` },
      { id: "fire", t: "story", title: "The firebox", pays: true, to: "hal", art: ["engine", "gilded-devil-broker"],
        text: `The engine is as big as a temple, and it's alive. The door of the firebox is open. There isn't any fire in it. There's an eye.
Mr. Halcyon is standing in front of it, with his sleeves rolled up. He has a pen behind one gold ear. He's feeding in luggage tags, one at a time.
Mr. Halcyon: "You've no idea what it costs to run a railway."
{signed}He takes some forms out of his sleeve. You know the signatures. They're yours. Hooded clerks step out of the steam, to hold them up where the engine can see.
{signed+widow}Then there's a cough. Mrs. Vole is behind them, with her umbrella. She has *views* on clerks. They don't stay for the rest of it.
{sold}Mr. Halcyon: "And may I thank @sold? It was all *most* helpful."
{sold}Nobody looks round. You can all feel how hard nobody is looking round.
{took}Mr. Halcyon: "As for @took, I sent a dozen men to guard a *teapot.* I've kept my best ones back to talk to you about that."
{!took+!sold}Mr. Halcyon: "I offered every one of you a fortune. Not one of you opened the envelope."
{!took+!sold}Mr. Halcyon: "Do you know, that has *never* happened before? I don't know what to do with my hands."
{lovely}Captain Lovely: "I say. He's rather *tall,* isn't he?"
He takes off his rings, one at a time, and puts them away somewhere safe.` },
      { id: "hal", t: "fight", title: "Mr. Halcyon, Vice President", foes: [["mo_halcyon", 1], ["thugs", 1]], by: { 2: [["mo_halcyon", 1]], 3: [["mo_halcyon", 1], ["cutpurses", 1]] }, mons: [HALCYON], floor: "engine", to: "minute", lose: "halx", art: ["engine", "gilded-devil-broker"],
        helps: [
          { "if": "bird", text: "Wick's bird wakes up, and it's scared, and it sings. Gilded devils can't bear birdsong. He starts the fight hurt.", cut: 3 },
          { "if": "tail", text: "Third class has come up the train behind you, with ladles. When he calls for help, nobody gets through.", hush: true },
          { "if": "lovely", text: "Captain Lovely: \"I'll take the ones on the left!\" Everyone starts with some Vigor.", vigor: 3 },
          { "if": "promised", text: "The engine leans on him a little. It can't do much, but it has waited a long time. Everyone starts with some Vigor.", vigor: 3 },
          { "if": "!took+!sold", text: "He has no hold on any of you. Everyone starts with some Vigor.", vigor: 2 },
          { "if": "honest", text: "He starts to tell you all what @honest hasn't told you. You know already. It puts him right off his stride.", cut: 2 },
          { "if": "signed+!widow", text: "You signed your real names. His clerks have your papers, and they've come to collect.", add: [["cutpurses", 1]] },
          { "if": "took|sold", text: "Somebody took the envelope, so he knew who to expect. He has brought company.", add: [["cutpurses", 1]] }],
        text: `He's very strong. He lifted this engine onto its rails himself, one end at a time, in the days before he had people for it.` },
      { id: "halx", t: "story", title: "Written off", art: ["engine", "gilded-devil-broker"],
        text: `Mr. Halcyon puts his foot on @muscle's chest and picks up four blank tags.
Mr. Halcyon: "Nothing personal. I'd only like you to *be* nothing personal."
Then somebody whistles. It's eight notes. The old man in grey is standing by the tank with his broom, and he has his hand on the chain for the steam whistle.
He pulls it.
The *Perpetual* screams. It has wanted to for three hundred years. Every window in first class goes at once, and Mr. Halcyon claps both hands over his ears, and lets go of you.`,
        ways: [{ text: "Get up", to: "again" }, { text: "Stay down, and give the devil room", to: "slip" }] },
      { id: "again", t: "fight", title: "Second demand", foes: [["mo_halcyon", 1]], mons: [HALCYON], floor: "engine", to: "minute", lose: "slip", art: ["engine", "gilded-devil-broker"],
        helps: [{ text: "His mask has cracked from top to bottom, and he can't hear a thing.", cut: 5 }],
        text: `You get up.` },
      { id: "slip", t: "story", title: "The engine's share", to: "minute", art: ["engine", "armour-bound-devil"],
        text: `You stay down. So you have an excellent view.
He has his back to the firebox. In three hundred years he has never once turned his back on it, and he wouldn't have now, but he can't hear you laughing.
A hand comes out. It's made of smoke, and it's only as big as a door. It takes Mr. Halcyon by the collar of his good robes, quite gently, as you would pick up a kitten.
The Perpetual: "*Tickets,* please."
The firebox shuts.` },

      { id: "minute", t: "story", title: "A minute each", secret: "pay", to: "throttle", art: ["engine", "sweeper"],
        text: `It's very quiet. The sweeper has started on the broken glass.
@eyes says that there are still some miles to go. @muscle sits down on the coal. For a minute nobody needs anything from anybody, and everyone goes off a little way to look at something, or at nothing.
*Each of you has a minute alone with the reason that you came.*` },
      { id: "throttle", t: "story", title: "Nine thousand names", art: ["engine", "armour-bound-devil"],
        text: `The rack has come forward on its chain, and it's turning slowly beside you, nine thousand names on loops of string. There's a lever to let them all go. It's stiff. It's never been used.
Outside there's a grey line along the edge of the world. You're coming round to the morning. In half an hour you'll be over Sabat's stall.
The eye in the firebox looks at each of you in turn.
{promised}The Perpetual: "You said that you would."
{!promised}The Perpetual: "You said that you would *see.* Well? I am what's holding up the train. If you let me go, I will not be tame. I've been counting what I'm *owed.*"
The sweeper has found a tag. He's holding it a long way from his face, and then close up. His lips are moving.`,
        ways: [
          { text: "Pull the lever. Everybody gets their name back, and it goes free", to: "stop", set: "freed", "if": "promised" },
          { text: "Pull the lever, and deal with whatever gets out", to: "angry", set: "freed", "if": "!promised" },
          { text: "Give the rest back. One of you can stay on as its only name", to: "who", set: "stays" },
          { text: "There's a desk, and a pen, and a railway. Sit down at it", to: "sell", set: "deal" }] },
      { id: "angry", t: "fight", title: "Three hundred years' back pay", foes: [["mo_perpetual", 1]], mons: [PERPETUAL], floor: "engine", to: "stop", lose: "angryx", art: ["engine", "armour-bound-devil"],
        helps: [{ "if": "tail", text: "Nobody on this train wants to see you eaten. Third class is throwing things. Everyone starts with plenty of Vigor.", vigor: 6 },
          { "if": "trust", text: "It heard what @trust said about one of those names. It isn't hitting as hard as it could.", cut: 2 }],
        text: `The names go up like a flock of starlings, out through the roof and back along the train. You can hear people start to shout. They're shouting who they are.
The boiler opens like a flower. What gets out of it keeps on getting out.
The Perpetual: "*I REMEMBER BEING LARGER.*"` },
      { id: "angryx", t: "story", title: "Small", to: "stop", art: ["engine", "armour-bound-devil"],
        text: `It picks you up, all of you, in one hand. It brings you up to its eye.
It's in there for a while, looking. You have the feeling of being read, like a menu.
The Perpetual: "You could have said *no.* You had the pen."
It puts you down. It's surprisingly careful about it.
The Perpetual: "I only wanted somebody to be afraid of me. It's been so *long.* Thank you."` },
      { id: "who", t: "story", title: "One name", choose: "named", to: "stay", art: ["engine", "armour-bound-devil"],
        text: `A devil needs a name, or it's only weather. But it only needs *one.* One is enough to hold it to a shape, and a promise, and a timetable. And if the name was given, and not taken, it isn't a chain. It's more like a friend.
The Perpetual: "I would be careful with it."
It would be gone, though. All of it. Nobody would remember it, and that means everyone here, and everyone who ever called it up a flight of stairs.
{devil}The eye stops at @devil. Devils come apart without a name. Everybody knows that too. @devil could still do it. It would be a bigger present than anyone else's.
You look at each other. It goes on for a while. Then one of you takes a tag off the rack, and turns it over to the blank side.
*Talk it over. Who gives up their name?*` },

      { id: "stop", t: "story", title: "The first stop", to: "bowls", art: ["engine", "wick"],
        text: `{promised}The names go up like a flock of starlings, out through the roof and back along the train. You can hear people start to shout. They're shouting who they are.
{promised}What was in the boiler stands up. It goes on standing up for some time. It steps down onto the line, as softly as snow, and looks back at you.
{promised}The Perpetual: "You *said.*"
{promised}It says it as if that were the strangest thing in the world.
{!promised}It stretches, one arm into the night and the other into the morning. Something in its back goes *click,* and three hundred years fall off.
Then it's gone, up, between one breath and the next. There's a hole in the clouds, and a few stars that look nervous.
Without it, the *Perpetual* is just a lot of carriages. They roll a little slower, and a little slower than that. They go over the seventeenth district at a walking pace. And under the viaduct, with a long sigh, for the first time since it was built, the train stops.
Nobody moves. Nobody here knows how you do it.
Then Wick jumps down off the step and lands with both feet.
Wick: "It *doesn't!* It really doesn't *move!*"` },
      { id: "stay", t: "story", title: "The driver", to: "bowls", art: ["engine", ""],
        text: `You write it down. The ink is still wet when the tag goes onto the hook, and then the others all come off at once.
The names go up like a flock of starlings, out through the roof and back along the train. You can hear people start to shout. They're shouting who they are.
And the engine breathes in. It isn't any smaller. It's only *quieter,* like a big dog lying down.
The Perpetual: "Oh. That's a *good* one."
It asks where you'd like to go. Nobody has ever asked that on this train before, so it takes some time to settle. In the end you tell it to go the same way round, and to stop wherever anybody is waiting. And nobody is to pay.
At the next bend somebody in the crew turns round to say something to somebody, and then can't think who.
It pulls in under the viaduct, in the noon light, as gently as a boat. It rings its bell twice. Someone has shown it how.` },
      { id: "sell", t: "story", title: "Vice President", to: "bowls", art: ["engine", "armour-bound-devil"],
        text: `It's a very comfortable chair.
The Bank answers in under a minute. It isn't angry. It had been meaning to do something about Halcyon. It wonders if you'd consider a *salary.*
You put some of the names back. You aren't a monster. You do it by seniority. You start with the thin ones, which only do ninety miles.
The eye watches you from the firebox the whole time.
{promised}The Perpetual: "You *said.*"
{promised}It doesn't say anything to you again after that, or to anyone.
{!promised}The Perpetual: "I see. *You're* the next one."
The sweeper puts a tag back on its hook, very carefully, and picks up his broom.
When the train goes over the viaduct, none of you jumps. You can see a small woman down there, standing at a counter, looking up. She gets smaller. It takes eleven minutes.` },
      { id: "bowls", t: "story", title: "The long way round", to: "ends", art: ["stall", "sabat"],
        text: `{freed|stays}Sabat has the soup on. She sees you come down the steps, and counts you, and then she sees who's behind you.
{freed|stays}He's an old man in grey, with a broom. He's stopped at the bottom of the steps. He's whistling something, eight notes of it, and he stops where he always stops.
{freed|stays}She does the rest. It's another eight. She's crying so hard that it's barely a tune.
{freed|stays}Sabat: "*Bertram Oll,* you have missed your *dinner.*"
{freed|stays+four}Later on, she pushes the chipped bowl across to him. She turns it round first, so that the chip is facing him. It turns out that he did it. They'd argued about it for eleven years.
{freed}There wasn't any strongbox. There never was. She tells you that, as if you might mind. You look up at the train, and the people climbing down from it, and somebody's goat. Nobody minds.
{stays}There's only one odd thing. She has put out the bowls for your crew. You've all sat down, and you're all eating, and there's one left over.
{stays}Nobody says anything. She looks at it, and she looks at you. She knows better than anyone in Throne what that is.
{stays}She fills it, and leaves it where it is. Up on the line, a bell rings twice.
{deal}The money is excellent. You have a suite in first class, and somebody to warm your slippers.
{deal}You don't sleep very well. It's the wheels. They say the same thing over and over, and lately you've started to make out the words. It's names.
{deal}Some nights you walk down the train, and an old man in grey holds the doors for you. He's always whistling the same eight notes. You've asked him to stop. He's very sorry. He can't remember how it ends.
{deal}Every twenty-eight hours you go over a noodle stall. She still puts out four bowls.
{bird+!deal}Wick has her bird back. She's opened the cage. It's sitting on the roof of it, thinking it over.` },
      { id: "ends", t: "story", title: "Loose ends", to: "end_xp", art: ["stall", "wick"],
        text: `{!deal}Nobody goes home. It gets to be that time in the evening when everybody tells everybody everything.
{deal}There are some things that they don't put in the Bank's annual report.
{freed+kept|stays+kept}@kept goes home with a luggage tag in one hand, and knocks. It takes her a moment. Then she says a name, and it's the right one.
{freed+trust|stays+trust}There's a woman coming down the steps of the viaduct with her hat on crooked. She has walked across half of Ashton. She's shouting for @trust, by a name that nobody has used since they were six.
{deal+kept}@kept's mother has her name back. She's the only one of the nine thousand who ever did. It isn't a thing that you discuss.
{deal+trust}@trust's mother is still on the rack. @trust used to go and look at the tag. They don't, now.
{booked}A man from the Goliath guild has bought the whole of the next street. He's having it measured for rails. @booked doesn't come to the window to look.
{burned}The Bank says that there never was a ledger. It has asked everybody very nicely if they've seen it.
{freed+brother|stays+brother}A cook is teaching @brother to make soup. They don't talk much. He keeps looking across at the scar on @brother's knee, which he did, with the other half of the same train.
{deal+brother}There's one cook who takes his dinner up to @brother every night, and sits with them, and calls them by their name. He isn't supposed to.
{stranger}There's a big man at the next table with a soup ladle in his belt. He's asking everybody if they know whether he had a family. @stranger has gone out for some air.
{cleared}@cleared sleeps well, these days. There were some hundreds of others in that bundle. It doesn't come up.
{hat}@hat goes home early, and looks for a while at a box under the bed.
{sorry+!deal}There's an old man next to @sorry, who has talked without stopping for an hour about his knees. Every so often he pats them on the hand.` },
      { id: "end_xp", t: "grow", title: "Once round", to: "end", tier: false, xp: 6, art: ["stall", "sweeper"],
        text: `{freed+letter|stays+letter}@eyes remembers the letter. Sabat looks at the writing on the front for a long while. Then she gives it to the man who wrote it, and has him read it to her, out loud, in front of all of you. It's forty years old. It says that he'll be home on Thursday.
{deal+letter}You still have the letter. You haven't worked out how to send it.
{lit+!deal}Nineteen people are sitting along the edge of the viaduct with their legs over the side. They've never had a day off before. They aren't sure what it's for.
{widow+!deal}Mrs. Vole has gone to see her sister. She signed the visitors' book with all four of her names, and had to ask for another line.
{mum+lovely}Captain Lovely leans over to @mum and says, in a whisper that you could hear in Spires, "I never said a *word.*"
{owned}Nobody has let @owned near a tablecloth since.
{jubilee}All over Ashton there are people sitting up at midnight with their coats on, waiting for a knock. It gets to be one o'clock. Somebody starts to laugh.
{!deal}In Ashton they'll tell you that no one has ever robbed the *Perpetual.* Nothing was missing, after all. Nine thousand people had simply come to collect their luggage.
{deal}In Ashton they'll tell you that no one has ever robbed the *Perpetual.* They're quite right. You should know. You're the one who checks.` }
    ] };
  return { FLOORS: FLOORS, PLACES: PLACES, story: STORY };
})();
