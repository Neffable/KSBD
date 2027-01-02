/* KSBD play mode: the arena.
 *
 * Loaded before play-campaign.js, which calls KSBDArena(api, camp). A run is five
 * battles a round, the fifth against a boss: a short rest and XP after each battle, a
 * long rest after the boss, and a bigger foe budget every round. Heroes climb a Tier when
 * they've earned enough XP.
 * It ends when the whole party falls, or in the Ring of Power: after five rounds (FINAL) they meet Solomon David.
 * One drop of his blood stops the bout, and he offers to let them go (firstBlood() in play.js, which leaves the answer
 * in the fight's `blood`). Accept, and the run is won and over, with a minor sentence each (SENTENCES). Refuse, and
 * he fights at full strength: fall and it's lost, beat him and it's won, and they can fight on.
 *
 * Every battle but the boss has two gates, each with its foes and a prize: gates is
 * [{ foes, hard, prize, relics }] and gate the one picked (relics: what it offers, if it leaves some). The scene is always the picked gate's.
 * Once a round a hero alone meets a swarm instead (swarm()): three or four weak foes at once, from the "ragged-" ones
 * in FOES (play.js). a.swarm is the battle it comes in.
 * With friends in the room everyone votes: votes is { player: gate }, and vote what came of
 * it, { c: [votes for each], coin: true if a tie was settled by one }. A boss, and some gates,
 * leave a trophy: as many relics as there are heroes, who each take a different one (a hero alone picks one of
 * two). It lists what's left, and took the heroes who have theirs. Relics and one-use items go in the hero's pack
 * (play-items.js) and stay in the arena.
 *
 * Every battle also pays guilders to each hero still standing, more for a boss or the harder gate, and more again for
 * winning in fewer rounds (coins()); a purse or a chest of them can be a gate's prize. purse is { hero: guilders }. The
 * shop (shopHtml, over the screen between battles) sells one-use items, weapons, shields and relics
 * (UI.shopTab says which are shown): UI.shop is the hero who's buying. A friend buys
 * for the heroes they play. Its Sell tab buys anything in the bag back for half the price (worth(), sell()). Guilders stay in the arena.
 *
 * A run is a campaign run (play-campaign.js) with one scene, the next battle, and
 * `arena`: { n: battles won, wave: the battle the scene is for, heroes, used: foes met
 * lately, floor: this round's floor, turn: where its shifts start, last: what the last battle brought, won: they were let go or beat him, blood: "spared", "refused" or "beat", over, at }. So the party,
 * Wounds, saving, resuming and friends in the room work as in a campaign. It's kept
 * with the campaigns' progress, under the id "k:arena".
 *
 * heroes are copies: { "c:ar-...": { build, snap, up, left } }. build is the character
 * creator's own save and snap the numbers it works out from it, the same shape as in
 * its roster. earned is all their XP so far, up a climb still to make, left what the creator says there is to pick.
 * Only the creator can work a character out, so its page is opened in a frame: out of
 * sight to start a run, to climb and to spend XP for the player, and over the screen
 * when they spend it themselves. window.KSBDArenaLink is what the two pages share.
 *
 * XP goes into UI.setup.xp like any quick-start hero's (play-items.js), so a player's
 * own character sheet never changes. UI.setup.hp is the quarters of the bar a hero
 * has after a short rest (beyond-combat.md, Recovery); no entry means full.
 *
 * A hero made from the player's own character also has own: its id in the roster, from:
 * the original's build when it was copied, and base: the copy's XP then. saveBack() puts
 * the copy's build in the original's place if the original hasn't changed since. If it
 * has, only the XP crosses (xpOnly), as a game master's award would. What it replaced
 * waits under "ksbd-play-arena-undo-v1", one a character.
 *
 * With friends, each player spends for the heroes they play: the host sends the build,
 * the friend's own browser opens the creator on it, and the result comes back (theirs(),
 * fromFriend(), fromHost()). The host sees who is ready, but can open the gate anyway.
 *
 * Between battles (setupHtml): the road to Solomon David, the heroes as flags in their Discipline's
 * colour, and the two gates, each an arch onto a picture of the floor (art/arena, made by
 * tools/arena-floors.js) with its foes in it. The rules page has the same without the drawn icons.
 *
 * Doom: doom is a percentage. It goes up by DOOM after a battle in which somebody used Ki Rata, and again if somebody
 * used two colours of the Art. begin() rolls it as each battle starts, but not in the Ring of Power: on that number or
 * less an extra elite joins the foes, and doom goes back to 0. hunt is this battle's roll: { n: the battle, d: what came
 * up, of: the doom it was rolled against, key: the elite, or "" }. last.hunter says that the battle just won had one.
 *
 * The Classic Arena (UI.setup.arenaClassic, and classic on its run) is the same run with a stricter way in: every
 * hero has to be a legal new Tier I character. The creator judges that (newCheck() in creator.js), looked() keeps what
 * it said for each build, and start() asks it again. A hero goes in with 12 XP. If the original has more, or less, the
 * difference is spare, which goes back on when gains are saved. make() opens the creator on a new character or on a
 * copy of one that needs mending; it joins the play list under an id of its own, marked fresh, so the one it was made
 * from never changes.
 *
 * The best runs are saved under "ksbd-play-arena-v1": { id: { id, name, n, T, at } }.
 * Test: tools/play-fights/arena.js, arena-keep.js for the copies, and arena-shop.js for guilders and the shop. Balance: tools/play-fights/arena-runs.js.
 */
window.KSBDArena = function (api, camp) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, HEROES = api.HEROES, BASE = api.BASE, FOES = api.FOES, ROMAN = api.ROMAN, FIGHTS = api.FIGHTS, MAPS = api.MAPS, NET = api.NET, BAG = api.BAG;
  var ID = "k:arena", BEST = "ksbd-play-arena-v1", UNDO = "ksbd-play-arena-undo-v1", ROSTER = "ksbd-play-roster-v1", STORE = "ksbd-creator-v1", ROUND = 5, KEY = /^c:ar-[\w-]{1,60}$/;
  // XP for a battle and for a boss: the ends of what one session pays (trees.md, 3 to 5). A hero climbs
  // to the next Tier once they've earned what heroes usually have by then, the 12 at creation included.
  var PAY = 3, BOSSPAY = 5, CLIMB = { 1: 25, 2: 62, 3: 100, 4: 150 };
  // foe points for each battle past one a hero, for a party of four, and what each round adds
  // (STEP, and LATE more after round 7, as the heroes near their last climb in round 9)
  var ASK = [-1, -0.5, 0, 0.5, 1], STEP = 0.5, LATE = 1, LONE = [1, 1, 1, 2, 1];
  // the chance that each relic offered is a great one: this much before the first boss falls, this much more for each
  // one beaten since, and never over the last
  var GREATS = [0.05, 0.1, 0.5];
  // the harder gate: this many points more, for a party of one and for each hero past that. A lone hero's
  // fourth battle is already a pair, so there it's half that, and in round 1 the pair is the harder gate
  var HARD = [1, 0.25], FINAL = 25, RINGFLOOR = 4;
  // what a battle with Ki Rata, or with two colours of the Art, adds to Doom, in
  // percent, and the guilders each hero gets for beating the elite it sends
  var DOOM = 5, BOUNTY = 15;
  // guilders for a battle, a boss, the harder gate on top, and for each round under QUICK it took to win
  var COIN = 10, BOSSCOIN = 20, HARDCOIN = 5, QUICK = 6, FAST = 3, PURSE = { purse: 20, chest: 45 };
  // what the shop asks, by the item's key in PRIZES or EXTRA; ASKS for one that isn't here. Rare ones aren't for sale (equipment.md)
  var EXTRA = { charge: "Black powder charge", wine: "Wine of Lam", talisman: "Paper talisman" }, ASKS = 15;
  var COSTS = { smoke: 10, wraps: 10, hook: 10, brew: 12, poison: 12, egg: 12, dust: 15, salts: 15, liar: 15, furnace: 15, wine: 15, fort: 20, net: 20, charge: 20, talisman: 25, word: 10, nail: 12, biscuit: 12, marbles: 12, tattle: 15, knot: 15, hush: 20 };
  // weapons by size, a shield, and relics by rating: the great ones cost more. A battle pays about 17 with the bonus, a round about 95
  var ARMS = { Light: 25, Medium: 30, Heavy: 35 }, SHIELD = 30, RELIC = 150, GREAT = 225, TAG = 10;
  // what it pays for something in the bag: this much of its price. The rare ones have no price on the shelf, so it goes by this one
  var BACK = 0.5, RARECOST = 30;
  var PRIZES = {
    purse: "A purse of " + PURSE.purse + " guilders", chest: "A chest of " + PURSE.chest + " guilders",
    xp1: "+1 XP each", xp3: "+3 XP each", rest: "Full HP for everyone, as far as Wounds allow", wound: "One Wound healed for each hero", relic: "A relic for each hero",
    brew: "Herbal brew", poison: "Blade poison", dust: "Fire dust", smoke: "Smoke pellet",
    wraps: "Pilgrim's wraps", salts: "Devil-sneeze salts", liar: "Liar's knucklebone", hook: "Thief's skyhook", fort: "Pocket fortress", furnace: "Bottled furnace", net: "Heaven-fisher's net", egg: "Thunder egg",
    pearl: "Breath pearl", martyr: "Paper martyr",
    nail: "Grudge nail", biscuit: "Bell-metal biscuit", word: "Unforgivable word", marbles: "Widow's marbles", hush: "Bottled silence", tattle: "Tattletale powder", knot: "Hungry knot", refund: "Undertaker's refund"
  }, RARE = ["pearl", "martyr", "refund"], TEAM = ["word", "refund"], /* no use to a hero alone */ ITEMS = ["brew", "poison", "dust", "smoke", "wraps", "salts", "liar", "hook", "fort", "furnace", "net", "egg", "nail", "biscuit", "word", "marbles", "hush", "tattle", "knot"].concat(RARE);
  // the creator's quick-start templates in order
  var READY = { cutter: 0, monk: 1, boss: 2, angel: 3, white: 4, hunter: 5 };

  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function int(x, a, b) { x = Math.round(+x); return isFinite(x) ? Math.max(a, Math.min(b, x)) : a; }
  function many(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function any(l) { return l[Math.floor(Math.random() * l.length)]; }

  // ------------------------------------------------------------ the floors
  // One floor lasts a whole round, the boss included; the next round has another. Something on it
  // is different in every battle of the round (shifts).
  // Each is drawn as rows of hexes, by these letters. One with no ground (t) has the floor's own.
  var HEX = {
    ".": {},
    ",": { name: "Bloody sand", t: "blood" },
    "o": { name: "Pillar", t: "stone", feats: [{ type: "cover", name: "Broken pillar", grade: "heavy" }], prop: "face" },
    "b": { name: "Barricade", feats: [{ type: "cover", name: "Barricade", grade: "light" }], prop: "railing" },
    "r": { name: "Rubble", t: "stone", feats: [{ type: "difficult", name: "Rubble" }], prop: "rubbish" },
    "h": { name: "Block", t: "stone", feats: [{ type: "high", name: "Stone block" }], prop: "stair" },
    "s": { name: "Spikes", t: "stone", feats: [{ type: "hazard", name: "Spikes", dmg: 2 }] },
    "~": { name: "Flooded pit", t: "water", feats: [{ type: "hazard", name: "Flooded pit", dmg: 2, tags: ["hindering"], immune: ["rog", "canallan"] }] },
    "=": { name: "Planks", t: "plank" },
    "f": { name: "Fire pit", t: "stone", feats: [{ type: "hazard", name: "Fire pit", dmg: 2, tags: ["lingering"], ev: "fire" }] },
    "m": { name: "Smoke", feats: [{ type: "conceal", name: "Smoke" }], prop: "smoke" },
    "g": { name: "Gate", t: "stone", prop: "door" },
    "x": { name: "Molten metal", t: "slag", feats: [{ type: "hazard", name: "Molten metal", dmg: 2, tags: ["lingering"] }] },
    "#": { name: "Iron grate", t: "stone" },
    "k": { name: "Crates", feats: [{ type: "cover", name: "Crates", grade: "light" }] },
    "S": { name: "Stall", feats: [{ type: "cover", name: "Market stall", grade: "light" }], prop: "stall" },
    "T": { name: "Cart", feats: [{ type: "cover", name: "Loaded cart", grade: "heavy" }], prop: "stall" },
    "C": { name: "Crowd", feats: [{ type: "difficult", name: "Crowd" }], prop: "crowd" },
    "D": { name: "Crowd of the dead", feats: [{ type: "difficult", name: "Crowd of the dead" }], prop: "crowd" },
    "F": { name: "Fog", feats: [{ type: "conceal", name: "Fog", ev: "smoke" }] },
    "L": { name: "Lamp", prop: "lamp" },
    "v": { name: "Long drop", t: "void", feats: [{ type: "hazard", name: "Long drop", dmg: 2, tags: ["falling"] }] },
    "N": { name: "Nothing", t: "void", feats: [{ type: "hazard", name: "Nothing", dmg: 2, tags: ["falling"] }] },
    "w": { name: "Deep water", t: "water", feats: [{ type: "hazard", name: "Deep water", dmg: 2, tags: ["hindering"], immune: ["rog", "canallan"] }] },
    "B": { name: "Banners", feats: [{ type: "cover", name: "Banners", grade: "light" }] },
    "t": { name: "Tent", feats: [{ type: "cover", name: "Refugee tents", grade: "light" }], prop: "tent" },
    "p": { name: "Low wall", t: "stone", feats: [{ type: "cover", name: "Low wall", grade: "light" }] },
    "H": { name: "Finger", t: "ash", feats: [{ type: "high", name: "Finger of a god" }], prop: "hand" },
    "K": { name: "Knuckle", t: "ash", feats: [{ type: "cover", name: "Knuckle of the hand", grade: "heavy" }] }
  };
  // ground: what "." is, its name and how it's drawn. bg: what's round it; with no bg it's the sand, with its crowd.
  // starts: where each side stands, heroes first, filled in order (the sand has its own way, in floorMap). walls: between two hexes.
  // shifts: what can change, in words and then by hex: "C2r" makes C2 rubble, "C2_" takes it away, and "C2|C3" is a
  // wall. A shift with walls of its own replaces the floor's. One of them, or the floor as drawn, is each battle's: see shiftOf().
  // When you change one, run tools/play-fights/floors.js: every shift has to leave two safe ways across.
  var SAND = ["Sand", "straw"];
  var FLOORS = [
    { name: "The Broken Pillars", ground: SAND, rows: ["..o...", "g..r.g", ".o..o.", "g.r..g", "...o.."], shifts: [
      ["two of the pillars have come down", "C1r C4. D5r"],
      ["new columns have gone up in the middle", "D2o C4o"],
      ["the rubble has been cleared for barricades", "D2b C4b"],
      ["a great block has fallen in the middle", "C3h D3h D2. C4."],
      ["stakes have been set between the pillars", "C3s D4s"]] },
    { name: "The Spiked Floor", ground: SAND, rows: [".b..b.", "g.s..g", "..hs..", "g..s.g", ".b..b."], shifts: [
      ["the spikes have moved out to the walls", "C2. D3. D4. C1s D5s"],
      ["spikes ring the block", "C2s C4s D4."],
      ["some of the spikes are broken, and litter the floor", "C2r D4r"],
      ["braziers smoke beside the spikes", "B3m E3m"],
      ["the barricades are gone, and there are more spikes", "B1. E1. B5. E5. C1s"]] },
    { name: "The Drowned Floor", ground: SAND, rows: [".~~~~.", "g=..=g", "~.bb.~", "g=..=g", ".~~~~."], shifts: [
      ["the water is low", "C1. D1. C5. D5."],
      ["the water is high, and the middle is flooded", "C3~"],
      ["planks have been laid over the pits", "B1= C1= D5= E5="],
      ["the barricades have washed up against the planks", "C3. D3. B2b E4b"],
      ["steam hangs over the water", "C2F D4F"]] },
    { name: "The Fire Pits", ground: SAND, rows: ["..m.b.", "g.f..g", ".m..m.", "g..f.g", ".b.m.."], shifts: [
      ["other pits have been lit", "C2. D4. D2f C4f"],
      ["the fires have sunk to smoke", "C2m D4m"],
      ["there's a third fire, in the middle", "C3f"],
      ["wet wood fills the middle with smoke", "C3m D3m B3. E3."],
      ["blocks have been hauled over the fires", "C2h D4h"]] },
    { name: "The Champion's Floor", ground: SAND, rows: [".b.o.b.", "g..,..g", ".o,h,o.", "g..,..g", ".b.o.b."], shifts: [
      ["the block in the middle is gone", "D3,"],
      ["the pillars have moved in", "B3. F3. C3o E3o"],
      ["barricades have been drawn up in the middle", "D2b D4b"],
      ["spikes stand on two sides of the block", "D2s D4s"],
      ["braziers smoke in the corners", "B1m F1m B5m F5m"]] },
    // the city's floors: places in Throne and past it (docs/lore/places)
    { name: "The Slag Works", ground: ["Foundry floor", "ash"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: [" .k.x.. ", "g..x...g", "..h#.h..", "gk....kg", " ..x.k. "], shifts: [
      ["the metal has been turned to the far side", "E1. D2. D5. B1x C1x D1x E1x F1x"],
      ["the metal pours down the near side", "E1. D2. D5. B5x C5x D5x E5x F5x"],
      ["the channel has cooled, and its crust is rough going", "E1r D2r D5r"],
      ["steam pours off the grate", "D3F E3F D4F"],
      ["a ladle has spilled across the middle", "D3x D4x D2. E1."]] },
    { name: "Old King's Road", ground: ["Road", "cobble"], bg: "roof", starts: ["B3 B5 C3 C5", "F3 F5 E3 E5"], rows: ["  S..  ", "  ..T  ", "g.....g", "..C.S..", "g.....g", "  S..  ", "  ...  "], shifts: [
      ["it's the Traveling Hours, and the market has cleared", "C1. E2. C4. E4. C6."],
      ["a crowd has come to watch from the middle", "C4. D3C D4C D5C"],
      ["two carts have met at the crossroads", "C4. D4T C3T"],
      ["a stall is on fire", "E4f"],
      ["stalls have spread out into the road", "C3S E5S C4S"]] },
    { name: "The Ghost Market", ground: ["Alley", "mud"], bg: "mist", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: [" .S.L. ", "gF..F.g", ".S.D.F.", "g.F..Sg", " .L.F. "], shifts: [
      ["the fog has closed in over the middle", "C2F D2F C3F E3F B2. E2."],
      ["the fog has lifted", "B2. E2. F3. C4. E5."],
      ["more of the dead have come to trade", "D2D D4D"],
      ["the dead have set up their stalls in the middle", "D3S C4S D2S"],
      ["the fog lies along the edges", "B2. E2. C4. B1F D1F C5F E5F A3F"]] },
    { name: "The Hanging Walks", ground: ["Deck", "plank"], bg: "sky", starts: ["B2 B4 C2 C4", "F2 F4 F3 G3"], rows: ["g..vv..g", "..k..k..", ".h.vv.h.", "..k..k..", "g..vv..g"], shifts: [
      ["a new bridge has been strung to the north", "D1. E1."],
      ["the south walk is cut", "D4v E4v D3. E3."],
      ["the north walk is cut", "D2v E2v D3. E3."],
      ["smoke from Furnace is blowing up between the boards", "D2F E4F C3F F3F"],
      ["a cargo net has come down in the middle", "D3k E3."]] },
    { name: "The Path of Banners", ground: ["Bridge", "cobble"], bg: "water", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: ["ww.ww.ww", "g.B..B.g", "...ko...", "g.B..B.g", "ww.ww.ww"], shifts: [
      ["part of the span has fallen in", "D3w E3w"],
      ["refugees have pitched their tents on it", "D2t E4t D3. E3t"],
      ["the river is up over the edges", "C1w F1w C5w F5w A3w H3w"],
      ["somebody has barred it, and wants a toll", "D2k D4k E3k"],
      ["the banners have been taken down for washing", "C2. F2. C4. F4."]] },
    { name: "The Empty Square", ground: ["Square", "tile"], bg: "wall", starts: ["B3 B5 C3 C5", "F3 F5 E3 E5"], rows: ["  p..p ", " ..... ", " ..N...", "g..N..g", " ..N...", " ..... ", "  p..p "], shifts: [
      ["the nothing has moved", "D3. D5. C4N E4N"],
      ["the nothing has closed up", "D3. D5."],
      ["the nothing has spread", "C4N E4N"],
      ["worshippers have come to sit round the nothing", "C4C E4C"],
      ["the walls have been moved in", "C1. F1. C7. F7. C2p E2p C6p E6p"]] },
    { name: "The Dead God's Hand", ground: ["Palm", "ash"], bg: "mist", starts: ["B3 B5 C3 C5", "F3 F5 E3 E5"], rows: [" H H H  ", " . . .  ", "g......g", "..K..K. ", "g......g", "  ..H.. "], shifts: [
      ["the first finger has closed on the palm", "B1_ B2_ B4K D4K"],
      ["the middle finger has closed on the palm", "D1_ D2_ D3K D4K"],
      ["the last finger has closed on the palm", "F1_ F2_ E4K G4K"],
      ["the palm has split", "D4v D5v"],
      ["mist is coming up between the fingers", "C3F E3F D4F"]] },
    { name: "The Labyrinth of Yre", ground: ["Hall", "tile"], bg: "wall", starts: ["B2 B4 C2 C4", "F2 F4 E2 E4"], rows: ["..o....", "g.....g", "...h...", "g.....g", "....o.."], walls: "C2|D2 C3|C4 D4|E4 D1|D2", shifts: [
      ["the walls have moved", "C2|D2 C4|D4 B3|C2 E3|E4"],
      ["the walls have moved", "C1|C2 D2|D3 D3|C4 E4|E5"],
      ["the walls have moved", "C2|C3 C3|B4 E3|D2 E3|E4"],
      ["the walls have moved", "C1|D1 C2|D2 D4|D5 C5|D5"],
      ["the walls have sunk into the floor", "|"]] }
  ];
  function coords(s) { return (s || "").split(" ").map(function (c) { return "h" + "ABCDEFGHIJ".indexOf(c.charAt(0)) + "_" + (c.charAt(1) - 1); }); }
  // floor f as drawn (n = 0), or with its nth shift
  function floorMap(f, n) {
    var rows = f.rows.map(function (r) { return r.split(""); }), walls = f.walls || "", s = n && f.shifts[n - 1], W = rows[0].length;
    if (s && /\|/.test(s[1])) walls = s[1];
    else if (s) s[1].split(" ").forEach(function (e) { rows[e.charAt(1) - 1]["ABCDEFGHIJ".indexOf(e.charAt(0))] = e.charAt(2).replace("_", " "); });
    var m = { bg: f.bg || "wall", grid: [W, rows.length], zones: [], pcs: [], foes: [], cut: walls.split(" ").map(function (w) { return coords(w.replace("|", " ")); }) };
    if (!f.bg) m.look = "pit";
    rows.forEach(function (row, y) {
      row.forEach(function (c, x) {
        if (c === " ") return;
        var id = "h" + x + "_" + y, z = Object.assign({ id: id, h: [x, y], name: f.ground[0], t: f.ground[1] }, copy(f.hex && f.hex[c] || HEX[c]));
        z.name += " " + "ABCDEFGHIJ"[x] + (y + 1); m.zones.push(z);
      });
    });
    // The foes of the sand start in their gates and one hex out of them, the heroes one and two hexes out of theirs, so a
    // lone hero starts at Long from the first foe (Extreme on the wider floor). Nobody starts in spikes, fire or rubble:
    // the hex by the wall that's used instead is just as far from every foe. The city's floors keep the same distances.
    if (f.starts) { m.pcs = coords(f.starts[0]); m.foes = coords(f.starts[1]); }
    else {
      [1, 3].forEach(function (y) { m.foes.push("h" + (W - 1) + "_" + y); m.pcs.push("h1_" + y); });
      [1, 3].forEach(function (y) {
        var rough = m.zones.some(function (z) { return z.id === "h2_" + y && (z.feats || []).some(function (q) { return q.type === "hazard" || q.type === "difficult"; }); });
        m.foes.push("h" + (W - 2) + "_" + y); m.pcs.push(rough ? "h3_" + (y === 1 ? 0 : 4) : "h2_" + y);
      });
    }
    return MAPS.clean(m);
  }
  // Which shift a battle has: 0 is the floor as drawn. turn is rolled for the round, and each battle has the next, so none
  // comes twice before the boss is down. The Ring of Power never shifts
  function shiftOf(a) { var f = FLOORS[a.floor]; return !f || ringNow(a) ? 0 : (a.turn + a.n) % (f.shifts.length + 1); }

  // ------------------------------------------------------------ the run
  function run() { var r = camp.run(); return r && r.arena ? r : null; }
  function roundOf(n) { return Math.floor(n / ROUND) + 1; }
  function step(n) { return n % ROUND + 1; }
  // how likely a relic won in this battle is to be a great one. Solomon David leaves them first
  function greatOdds(a) { return ringNow(a) ? 1 : Math.min(GREATS[2], GREATS[0] + GREATS[1] * (roundOf(a.n) - 1)); }
  // what plays (play-music.js): one track for the whole run, another while a boss is being fought
  function tune(g) { var r = run(); return !r || r.arena.over ? null : g && !g.over && (step(r.arena.n) === ROUND || ringNow(r.arena)) ? "goliath" : "juggernaut"; }
  // the next battle is the last one, against Solomon David
  function ringNow(a) { return a.n === FINAL && !a.won; }
  function at(a) { return ringNow(a) ? "The Ring of Power" : place(a.n); }
  function place(n) { return "Round " + roundOf(n) + ", " + (step(n) === ROUND ? "the boss" : "battle " + step(n) + " of " + ROUND); }
  function keys() { var r = run(); return r ? Object.keys(r.arena.heroes) : []; }
  function wounds(k) { return (UI.setup.wounds || {})[k] || 0; }
  function standing() { return keys().filter(function (k) { return HEROES[k] && wounds(k) < 4; }); }
  function relics(l) { return (Array.isArray(l) ? l : []).filter(function (n, i) { return typeof n === "string" && !!BAG.trophy(n) && l.indexOf(n) === i; }).slice(0, 4); }
  function clean(a) {
    var o = { n: int(a.n, 0, 9999), wave: int(a.wave, -1, 9999), swarm: int(a.swarm === undefined ? -1 : a.swarm, -1, 9999), heroes: {}, used: (Array.isArray(a.used) ? a.used : []).filter(function (k) { return typeof k === "string" && k.length < 60; }).slice(-30), floor: int(a.floor, -1, 99), turn: int(a.turn, 0, 99), over: a.over === true, won: a.won === true, classic: a.classic === true, blood: ["spared", "refused", "beat"].indexOf(a.blood) >= 0 ? a.blood : "", at: +a.at || 0, last: null, gates: [], gate: 0, votes: {}, vote: null, trophy: relics(a.trophy), took: [], purse: {}, doom: int(a.doom, 0, 100), hunt: null };
    if (isObj(a.hunt)) o.hunt = { n: int(a.hunt.n, 0, 9999), d: int(a.hunt.d, 1, 100), of: int(a.hunt.of, 0, 100), key: typeof a.hunt.key === "string" && Object.prototype.hasOwnProperty.call(FOES, a.hunt.key) ? a.hunt.key : "" };
    (Array.isArray(a.gates) ? a.gates : []).slice(0, 2).forEach(function (g) { var l = isObj(g) ? FIGHTS.clean({ foes: g.foes }).foes : []; if (l.length) o.gates.push({ foes: l, hard: g.hard === true, prize: Object.prototype.hasOwnProperty.call(PRIZES, g.prize) ? g.prize : "", relics: relics(g.relics) }); });
    o.gate = Math.min(int(a.gate, 0, 1), Math.max(0, o.gates.length - 1));
    if (isObj(a.votes)) Object.keys(a.votes).slice(0, 12).forEach(function (p) { if (p.length < 60 && p !== "__proto__") o.votes[p] = int(a.votes[p], 0, 1); });
    if (isObj(a.vote) && Array.isArray(a.vote.c)) o.vote = { c: [int(a.vote.c[0], 0, 99), int(a.vote.c[1], 0, 99)], coin: a.vote.coin === true };
    if (isObj(a.heroes)) Object.keys(a.heroes).slice(0, 4).forEach(function (k) {
      var h = a.heroes[k]; if (!KEY.test(k) || !isObj(h) || !isObj(h.build) || !isObj(h.snap) || !h.snap.name) return;
      var l = isObj(h.left) ? h.left : {};
      o.heroes[k] = { build: h.build, snap: h.snap, earned: h.earned === undefined ? undefined : int(h.earned, 0, 99999), up: h.up === true, left: { abilities: int(l.abilities, 0, 9), mastery: int(l.mastery, 0, 1) } };
      if (armsOf(h.arms)) o.heroes[k].arms = h.arms;
      if (typeof h.own === "string" && h.own) { o.heroes[k].own = h.own.slice(0, 200); o.heroes[k].base = int(h.base, 0, 99999); if (isObj(h.from)) o.heroes[k].from = h.from; if (h.xpOnly === true) o.heroes[k].xpOnly = true; if (isFinite(h.spare) && Math.round(+h.spare)) o.heroes[k].spare = int(h.spare, -99999, 99999); }
    });
    if (isObj(a.purse)) Object.keys(o.heroes).forEach(function (k) { if (int(a.purse[k], 0, 99999)) o.purse[k] = int(a.purse[k], 0, 99999); });
    o.took = (Array.isArray(a.took) ? a.took : []).filter(function (k, i, l) { return typeof k === "string" && !!o.heroes[k] && l.indexOf(k) === i; });
    if (isObj(a.last)) o.last = { n: int(a.last.n, 0, 9999), xp: String(a.last.xp || "").slice(0, 200), boss: a.last.boss === true, climbed: int(a.last.climbed, 0, 5), all: a.last.all === true, got: String(a.last.got || "").slice(0, 200), ring: a.last.ring === true, hunter: a.last.hunter === true, doom: int(a.last.doom, 0, 100), prize: String(a.last.prize || "").slice(0, 10), coin: int(a.last.coin, 0, 999), fast: int(a.last.fast, 0, 999), rounds: int(a.last.rounds, 0, 999) };
    return o;
  }
  // the run's heroes join the list play mode picks from, for as long as it's being played
  function register() {
    var r = run(), on = r ? r.arena.heroes : {};
    Object.keys(HEROES).forEach(function (k) { if (KEY.test(k) && !on[k] && !NET.guest) { delete HEROES[k]; delete BASE[k]; } });
    Object.keys(on).forEach(function (k) { api.registerOne(k, on[k].snap); if (BASE[k]) BASE[k].arena = HEROES[k].arena = true; });
    if (r) Object.keys(UI.setup.party || {}).forEach(function (k) { if (!on[k]) delete UI.setup.party[k]; });
  }
  function regear() { register(); BAG.regear(); }
  // Another window may have ended this run, or started a new one, since this window last saved it.
  // `held` is the run this window has saved, and gone means that it must leave the saved one alone.
  var held = 0, gone = false;
  function stale(r, st) {
    var at = r.arena.at, now = isObj(st) && isObj(st.arena) ? +st.arena.at || 0 : -1;
    gone = held === at ? now !== at : now > at;
    if (!gone) held = at;
    return gone;
  }

  // ------------------------------------------------------------ who comes through the gate
  function party() { var ks = standing(); return { n: Math.max(1, ks.length), T: ks.reduce(function (m, k) { return Math.max(m, HEROES[k].T || 1); }, 1) }; }
  // points to spend on foes: a small party gets a smaller share of the extra, but a Lone Hero's grows faster
  // (never less than LONE: room for two foes in the fourth battle)
  function budget(n, p) { return Math.max(p.n === 1 ? LONE[n % ROUND] : 1, p.n + ASK[n % ROUND] * (p.n < 3 ? 2 : p.n + 1) / 5 + (STEP * (roundOf(n) - 1) + LATE * Math.max(0, roundOf(n) - 7)) * (p.n === 1 ? 4 : p.n) / 4); }
  // the boss: a Legend if the party is up to one, else an elite, else the best single foe there is.
  // A lone hero can always be sent an elite of their own Tier, which their first two bosses' points don't reach
  function boss(B, p, used) {
    function ok(kinds, loose) {
      return FIGHTS.catalogue().filter(function (k) {
        var f = FOES[k], c = FIGHTS.cost(k, p);
        return !f.own && !f.pairOf && k !== "face-door" && kinds.indexOf(f.kind) >= 0 && (c <= B || p.n === 1 && f.kind === "elite" && f.T === p.T) && f.T >= p.T && f.T <= p.T + 1 && (loose || used.indexOf(k) < 0);
      });
    }
    var l = [["Legend"], ["elite"], ["Legend", "elite"], ["standard"]].reduce(function (got, k, i) { return got.length ? got : ok(k, i === 2); }, []);
    // the dearest come first, so later rounds bring worse
    var top = l.reduce(function (m, k) { return Math.max(m, FIGHTS.cost(k, p)); }, 0);
    l = l.filter(function (k) { return FIGHTS.cost(k, p) === top; });
    return l.length ? any(l) : "king";
  }
  function wave(n, used, p, last, more) {
    var hard = more > 0, B = budget(n, p) + (more || 0), end = step(n) === ROUND, b = end ? boss(B, p, used) : "", start = b ? [[b, 1]] : [], late = roundOf(n) > 2;
    // a roll can leave points over when nothing left is cheap enough: keep the fullest of a few
    var foes = null, most = -1;
    for (var i = 0; i < 8 && most < B - 0.5; i++) {
      var l = FIGHTS.roll(late || end ? "deadly" : hard || step(n) === 4 ? "hard" : "standard", { p: p, B: B, skip: used, start: start, mix: p.n < 3, last: last, cap: Math.max(2, p.n + (late ? 1 : 0) + (b || hard ? 1 : 0)) }), c = FIGHTS.total(l, p);
      if (c > most) { foes = l; most = c; }
    }
    return { foes: foes, boss: b };
  }
  // The battle this round's swarm comes in: any but the boss, and not the first of a run. It's picked once a round,
  // or on the way for a run that hasn't got one yet
  function swarmAt(a) {
    var first = a.n - a.n % ROUND, l = [];
    if (a.swarm >= first) return a.swarm;
    for (var i = Math.max(1, a.n); i < first + ROUND - 1; i++) l.push(i);
    return l.length ? any(l) : -1;
  }
  // three or four ragged foes for B points, of the hero's Tier or one either side, of one or two kinds a Tier. The points
  // are what they were worth when the computer played them against the usual battles (tools/play-fights/swarm.js)
  function swarm(B, p, used) {
    var by = {}, l = [], spare = 0.15;
    Object.keys(FOES).forEach(function (k) { var f = FOES[k]; if (f.ragged && Math.abs(f.T - p.T) < 2) (by[f.T] = by[f.T] || []).push(k); });
    [3, 4].forEach(function (n) {
      for (var up = 0; up <= n; up++) for (var down = 0; up + down <= n; down++) {
        var m = [[p.T + 1, up], [p.T, n - up - down], [p.T - 1, down]].filter(function (x) { return x[1]; });
        if (m.every(function (x) { return by[x[0]]; })) l.push({ m: m, c: m.reduce(function (s, x) { return s + x[1] * FIGHTS.cost(by[x[0]][0], p); }, 0) });
      }
    });
    var least = l.reduce(function (s, x) { return Math.min(s, x.c); }, 99), fit = l.filter(function (x) { return x.c <= Math.max(least, B + spare) + 0.001; }), most = fit.reduce(function (s, x) { return Math.max(s, x.c); }, 0);
    var got = {}, home = "";
    // the fullest, or close to it
    any(fit.filter(function (x) { return x.c >= most - 0.26; })).m.forEach(function (x) {
      var ks = by[x[0]], fresh = ks.filter(function (k) { return used.indexOf(FOES[k].ragged) < 0; }), kinds = [];
      if (fresh.length) ks = fresh;
      var melee = ks.filter(function (k) { return FOES[k].role !== "artillery"; });
      for (var i = 0; i < Math.min(2, x[1]); i++) {
        var from = !i && x[1] > 1 && melee.length ? melee : ks; // no more than half of them shoot
        var near = from.filter(function (k) { return FOES[k].where === home; }), k = any(near.length && Math.random() < 0.75 ? near : from);
        kinds.push(k); home = home || FOES[k].where;
      }
      for (i = 0; i < x[1]; i++) got[kinds[i % kinds.length]] = (got[kinds[i % kinds.length]] || 0) + 1;
    });
    return Object.keys(got).map(function (k) { return [k, got[k]]; });
  }
  // what's behind each gate: the usual battle with something small, or a harder one with something better
  function prize(a, hard) {
    var ks = standing(), its = ITEMS.filter(function (x) { return (x !== "brew" && x !== "biscuit" || !ks.some(BAG.fasts)) && (ks.length > 1 || TEAM.indexOf(x) < 0); }), luck = Math.random(), l = hard ? ["xp3", "chest"] : luck < 0.2 ? ["xp1"] : luck < 0.4 ? ["purse"] : its.concat(its.filter(function (x) { return RARE.indexOf(x) < 0; })); // the rare ones half as often
    if (hard) {
      if (ks.some(function (k) { return (UI.setup.hp || {})[k]; })) l.push("rest");
      if (ks.some(wounds)) l.push("wound", "wound");
      if (roundOf(a.n) > 1 && BAG.offer(ks).length >= Math.max(2, ks.length)) l.push("relic");
    }
    // not the one they've just had, if there's another
    var was = a.last && a.last.prize, fresh = l.filter(function (x) { return x !== was; });
    return any(fresh.length ? fresh : l);
  }
  // the gates, with the relics that wait behind a boss, Solomon David or a gate whose prize they are
  function gatesFor(a, p, last) {
    var ring = ringNow(a), boss = step(a.n) === ROUND;
    return foesFor(a, p, last).map(function (g) { g.relics = ring || boss || g.prize === "relic" ? BAG.offer(standing(), greatOdds(a)) : []; return g; });
  }
  function foesFor(a, p, last) {
    if (ringNow(a)) return [{ foes: [["ring-solomon", 1]], hard: false, prize: "" }];
    if (p.n === 1 && a.n === a.swarm) {
      var B = budget(a.n, p), few = swarm(B, p, a.used), lot = null, had = FIGHTS.total(few, p), l = [{ foes: few, hard: false, prize: prize(a, false) }];
      for (var j = 0; j < 12 && !(lot && FIGHTS.total(lot, p) > had); j++) lot = swarm(Math.max(B + HARD[0], had + 0.5), p, a.used);
      // nobody ragged is bigger than Tier V's, so there the harder gate is a usual one
      if (FIGHTS.total(lot, p) <= had) lot = wave(a.n, a.used, p, last, HARD[0]).foes;
      return FIGHTS.total(lot, p) > had ? l.concat({ foes: lot, hard: true, prize: prize(a, true) }) : l;
    }
    var pair = p.n === 1 && step(a.n) === ROUND - 1, first = pair && p.T === 1, more = first ? 0.001 : pair ? HARD[0] / 2 : HARD[0] + HARD[1] * (p.n - 1);
    var w = wave(a.n, a.used, p, last, first ? -1 : 0), one = { foes: w.foes, hard: false, prize: "" }, c = FIGHTS.total(w.foes, p), two = null;
    if (w.boss) return [one];
    var skip = a.used.concat(w.foes.map(function (e) { return e[0]; }));
    for (var i = 0; i < 12 && !(two && FIGHTS.total(two, p) > c); i++) two = wave(a.n, skip, p, FIGHTS.lineup(w.foes), more).foes;
    one.prize = prize(a, false);
    if (FIGHTS.total(two, p) <= c) return [one];
    return [one, { foes: two, hard: true, prize: prize(a, true) }];
  }
  // the battle the scene is for, made when it's needed: after the climb, so foes match the new Tier
  function ready() {
    var r = run(); if (!r || r.arena.over) return;
    var a = r.arena; if (a.wave === a.n || climbing()) return;
    var p = party(), was = r.scenes[0];
    a.swarm = p.n === 1 ? swarmAt(a) : -1;
    a.gates = gatesFor(a, p, was ? FIGHTS.lineup(was.fb.foes) : "");
    // any floor but the one they've just left
    if (ringNow(a)) a.floor = RINGFLOOR;
    else if (step(a.n) === 1 || !FLOORS[a.floor]) a.floor = any(FLOORS.map(function (x, i) { return i; }).filter(function (i) { return i !== a.floor; }));
    if (step(a.n) === 1) a.turn = Math.floor(Math.random() * 60);
    a.wave = a.n; a.votes = {}; a.vote = null;
    setGate(0);
  }
  function setGate(i) {
    var r = run(), a = r.arena, g = a.gates[i], f = FLOORS[a.floor]; if (!g) return;
    a.gate = i;
    r.scenes = [{ id: "w" + a.n + (ringNow(a) ? "r" : ""), t: "fight", title: at(a), text: "", gm: "", cards: [], to: "", lose: "", src: "own",
      fb: FIGHTS.clean({ name: at(a), foes: g.foes, map: "arena", own: { name: f.name, map: floorMap(f, shiftOf(a)) }, lvl: "standard" }) }];
    r.i = 0; r.trail = []; r.res = {}; delete r.snap;
    camp.arrive();
  }
  function pick(i) { var a = run().arena; if (!a.over && !mine() && a.wave === a.n && a.gates[i] && !a.vote && !voters().length) { setGate(i); api.saveSetup(); } }

  // ---- Doom (the header explains it)
  // an elite of the party's Tier, or the nearest there is, that isn't in the fight already nor met lately
  function hunter(a, p, foes) {
    var inIt = foes.map(function (e) { return e[0]; }), l = FIGHTS.catalogue().filter(function (k) { var f = FOES[k]; return !f.own && !f.pairOf && f.kind === "elite" && !(f.fx || {}).with && k !== "face-door" && inIt.indexOf(k) < 0; });
    var near = l.reduce(function (m, k) { return Math.min(m, Math.abs(FOES[k].T - p.T)); }, 9);
    l = l.filter(function (k) { return Math.abs(FOES[k].T - p.T) === near; });
    var fresh = l.filter(function (k) { return a.used.indexOf(k) < 0; });
    return l.length ? any(fresh.length ? fresh : l) : "";
  }
  // The gate opens: roll. Once a battle, however often it's started
  function begin() {
    var r = run(), a = r.arena, g = a.gates[a.gate], s = r.scenes[0]; if (!g || !s || a.over || ringNow(a)) return;
    if (!(a.hunt && a.hunt.n === a.n)) {
      a.hunt = null; if (!a.doom) return;
      var d = 1 + Math.floor(Math.random() * 100), key = d <= a.doom ? hunter(a, party(), g.foes) : "";
      a.hunt = { n: a.n, d: d, of: a.doom, key: key };
      if (key) a.doom = 0;
    }
    if (a.hunt.key) s.fb = FIGHTS.clean(Object.assign({}, s.fb, { foes: g.foes.filter(function (e) { return e[0] !== a.hunt.key; }).concat([[a.hunt.key, 1]]) }));
  }
  // what the fight that's starting says about it, or null
  function doomRoll() { var r = run(), h = r && r.arena.hunt; return h && h.n === r.arena.n && !ringNow(r.arena) ? { d: h.d, of: h.of, name: h.key ? FOES[h.key].name : "" } : null; }
  // what a won battle adds: DOOM for Ki Rata, DOOM for two colours of the Art, however many heroes did it
  function dread() {
    var g = api.state(), us = g ? g.units.filter(function (u) { return u.side === "pc" && u.once; }) : [];
    return ["ki", "taboo"].reduce(function (n, w) { return n + (us.some(function (u) { return u.once[w]; }) ? DOOM : 0); }, 0);
  }
  // who can bring it on: they know Ki Rata, or have both colours
  function courts(a) { return standing().some(function (k) { return (HEROES[k].abil || []).indexOf("Single Point") >= 0 || api.vatra(HEROES[k]); }); }
  function doomShown(a) { return !a.over && !ringNow(a) && (a.doom > 0 || courts(a)); }
  function doomHtml(n) {
    return '<div class="kpar-doom"><b>' + ic("horned-skull") + " Doom " + n + '%</b><span class="kpar-dread" aria-hidden="true"><i style="width:' + n + '%"></i></span><span>' + (n ? "The chance that an extra elite joins your next battle. Beating it pays " + BOUNTY + " guilders each, and Doom starts again from 0. " : "No extra elite will join your next battle. ") + "Each battle with Ki Rata, or both colours of the Art, adds " + DOOM + "%.</span></div>";
  }

  // ---- with friends, everyone votes on the gate: the host and each friend who plays a hero
  function voters() { var l = friends(); return l.length ? [NET.HOST].concat(l) : []; }
  function voting() { var a = run().arena; return !a.over && a.wave === a.n && a.gates.length > 1 && !a.vote && voters().length > 0; }
  function vote(p, i) {
    if (!voting() || mine() || voters().indexOf(p) < 0) return false;
    var a = run().arena; a.votes[p] = i ? 1 : 0;
    if (voters().every(function (q) { return a.votes[q] !== undefined; })) count();
    api.saveSetup(); return true;
  }
  // the vote is over: the most votes, or a coin for a tie
  function count() {
    if (!voting()) return;
    var a = run().arena, c = [0, 0]; voters().forEach(function (q) { if (a.votes[q] !== undefined) c[a.votes[q]]++; });
    a.vote = { c: c, coin: c[0] === c[1] };
    setGate(a.vote.coin ? Math.floor(Math.random() * 2) : c[1] > c[0] ? 1 : 0);
  }

  // ------------------------------------------------------------ the creator, in a frame
  var frame = null, kit = null, waiting = null, busy = "", wrong = "";
  function creatorUrl() { return (api.APP ? root.getAttribute("data-creator") || "creator/" : "../../app/creator/") + "?arena"; }
  function link() { return window.KSBDArenaLink || (window.KSBDArenaLink = { open: false, xp: [], saved: saved, close: close, gear: gearNow, retag: retagNow, tagWhy: BAG.tagWhy, ready: function (k) { kit = k; if (waiting) waiting(k); } }); }
  function creator() {
    if (kit && frame && frame.isConnected) return Promise.resolve(kit);
    link();
    if (frame) frame.remove();
    kit = null;
    frame = document.createElement("iframe");
    frame.className = "kp-arframe"; frame.title = "Character builder"; frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1;
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { waiting = null; if (frame) frame.remove(); frame = null; no(new Error("late")); }, 30000);
      waiting = function (k) { clearTimeout(t); waiting = null; ok(k); };
      frame.src = creatorUrl();
      document.body.appendChild(frame);
    });
  }
  // one at a time: each job uses the creator's one character
  function work(what, fn) {
    if (busy) return Promise.resolve(false);
    busy = what; wrong = ""; api.render();
    return creator().then(fn).then(function () { busy = ""; return true; }, function (e) {
      busy = ""; if (e && e.message !== "late") console.error(e);
      wrong = "The character builder didn't open, so that couldn't be done. Check your connection and try again."; return false;
    }).then(function (ok) { api.render(); return ok; });
  }
  // Each hero walks in with one plain light weapon: `arms` says which. The creator works the numbers out from it
  // and leaves the build alone, so their own weapons, shield and relics are still on the sheet when the run ends.
  // A hero from a run begun before 1 January 2027 has no `arms` and keeps what they came with.
  var PLAIN = { blade: "Plain blade", staff: "Plain staff", hands: "Bare hands", bow: "Plain bow", gun: "Plain pistol", rings: "Plain throwing blades" };
  function armsOf(x) { return typeof x === "string" && Object.prototype.hasOwnProperty.call(PLAIN, x) ? x : ""; }
  // the character in the creator, armed for the arena, or as they are on the sheet if `own`
  function load(k, key, own) { var h = run().arena.heroes[key]; link().xp = BAG.entries(key); link().arms = own ? "" : h.arms || ""; return k.load(h.build); }
  function put(key, p) {
    var r = run(); if (!r || !p || !p.snap) return;
    var h = r.arena.heroes[key]; h.build = p.build; h.snap = p.snap; h.left = p.todo;
    regear();
  }
  var opened = "";
  function saved(p) { if (making) { made(p); return; } if (lent) { lent.pack = p; return; } if (opened && run()) { put(opened, p); api.saveSetup(); } }
  function showFrame() { frame.classList.add("kp-arshow"); frame.removeAttribute("aria-hidden"); frame.tabIndex = 0; document.documentElement.classList.add("kp-arlock"); frame.focus(); }
  function hideFrame() { link().open = false; frame.classList.remove("kp-arshow"); frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1; document.documentElement.classList.remove("kp-arlock"); }
  function spend(key) {
    var from = document.activeElement;
    work("Opening the character builder…", function (k) { load(k, key); opened = key; link().open = true; k.show(); }).then(function (ok) {
      if (!ok) return;
      showFrame();
    });
    if (from && from.blur) from.blur();
  }
  function close() {
    if (making) { doneMaking(); return; }
    if (lent) { giveBack(true); return; }
    var key = opened; opened = ""; hideFrame();
    api.saveSetup(); api.render();
    var b = root.querySelector('[data-arena="spend"][data-id="' + key + '"]') || root.querySelector('[data-cmd="start"]'); if (b) b.focus({ preventScroll: true });
  }
  // ------------------------------------------------------------ the Classic Arena: legal new characters only
  function classic() { return !!UI.setup.arenaClassic && picking(); }
  // what the creator said about each hero, and the build it was about: { key: { of, r } }
  var seen = {}, unchecked = false;
  function bodyOf(k) { return api.isCustom(k) ? JSON.stringify(buildOf(k)) : "ready"; }
  function looked(k) { var x = seen[k]; return x && x.of === bodyOf(k) ? x.r : null; }
  function look1(c, k) { var r = api.isCustom(k) ? c.check(buildOf(k)) : c.checkTemplate(READY[HEROES[k].base || k]); seen[k] = { of: bodyOf(k), r: r }; return r; }
  function candidates() { return Object.keys(HEROES).filter(function (k) { return !HEROES[k].net && !HEROES[k].arena && (api.isCustom(k) ? buildOf(k) : READY[k] !== undefined); }).concat(team().filter(function (k) { return !api.isCustom(k) && READY[k] === undefined; })); }
  // look over everyone who hasn't been yet. Called as the screen is drawn
  function lookOver() {
    if (!classic() || busy || unchecked || NET.guest) return;
    var l = candidates().filter(function (k) { return !looked(k); }); if (!l.length) return;
    setTimeout(function () {
      if (!classic() || busy) return;
      work("Checking who is allowed in…", function (c) { l.forEach(function (k) { if (HEROES[k]) look1(c, k); }); }).then(function (ok) { if (!ok) { unchecked = true; api.render(); } });
    }, 0);
  }
  function barred() { return team().filter(function (k) { var r = looked(k); return r && r.faults.length; }); }
  function unsure() { return team().some(function (k) { return !looked(k); }); }
  // ---- making one: { key: who it's made from, or "", id: its id in the play list once it's saved, base: the build as it opened, draft: no name yet }
  var making = null, draft = null;
  function make(key, tab) {
    var b = key ? buildOf(key) : draft, mine = key && (api.roster()[key.slice(2)] || {}).fresh;
    if (key && !b) return;
    if (b) { b = copy(b); if (key && !mine) { b.name = (b.name + " (new)").slice(0, 80); b.born = Date.now(); delete b.pid; } }
    work("Opening the character builder…", function (k) {
      making = { key: key || "", id: mine ? key.slice(2) : "", base: "", draft: key ? null : draft }; link().xp = []; link().arms = ""; link().open = true;
      k.make(b, tab);
    }).then(function (ok) { if (ok) showFrame(); else making = null; });
  }
  // every change there: a character with a name is kept at once, as the creator keeps its own
  function made(p) {
    var b = JSON.stringify(bare(p.build));
    if (!making.base) { making.base = b; return; }
    if (b === making.base && !making.id) return; // only looked at
    if (!p.snap) { if (!making.key && !making.id) making.draft = bare(p.build); return; }
    making.draft = null;
    if (!making.id) making.id = "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var r = json(ROSTER) || {}, e = Object.assign({}, p.snap, { id: making.id, saved: Date.now(), fresh: 1, build: bare(p.build) }); e.build.pid = making.id; r[making.id] = e;
    try { store(ROSTER, r); } catch (x) { console.warn(x); making.id = ""; full = true; }
  }
  function doneMaking() {
    var m = making, k = "c:" + m.id, on = UI.setup.party = UI.setup.party || {}, was = m.key && on[m.key] && on[m.key] !== "off" ? on[m.key] : ""; making = null; hideFrame();
    if (!m.key) draft = m.draft;
    if (full) { full = false; wrong = "This browser's storage is full or turned off, so the character wasn't kept."; }
    if (m.id) {
      api.registerRoster();
      if (UI.setup.mode === "solo") Object.keys(on).forEach(function (x) { on[x] = "off"; });
      if (m.key && m.key !== k) on[m.key] = "off";
      if (HEROES[k] && (on[k] || "off") === "off" && team().length < 4) on[k] = was || "me";
    }
    api.saveSetup(); api.render();
    var b = root.querySelector('[data-arena="mend"][data-id="' + k + '"]') || root.querySelector('[data-arena="make"]'); if (b) b.focus({ preventScroll: true });
  }
  // the top of the party step: which arena, and what the classic one asks
  function modeHtml() {
    if (!picking()) return "";
    var on = classic();
    return '<div class="kp-row kp-mode kpar-mode"><span>Arena</span>' + [["", "Open"], ["1", "Classic"]].map(function (o) { return btn("mode", o[1], "kp-sm" + (!!o[0] === on ? " kp-on" : ""), ' data-id="' + o[0] + '" aria-pressed="' + (!!o[0] === on) + '"'); }).join("") + "</div>" +
      (on ? '<p class="kp-hint"><b>Classic Arena.</b> Everyone starts from nothing: only a legal new Tier I character can go in, with the 12 XP a new one has and nothing from earlier play.</p><p>' + btn("make", draft ? "Go on with the new character" : "Build a new character", "kp-main") + "</p>" + status() + (unchecked ? "<p>" + btn("recheck", "Check again", "kp-sm") + "</p>" : "") : '<p class="kp-hint">Bring anyone, at any Tier. In Classic, everyone starts as a new Tier I character.</p>');
  }
  // what the check says, on each hero's card
  function legalHtml(k) {
    if (!classic() || HEROES[k].net) return "";
    var r = looked(k), on = team().indexOf(k) >= 0, own = api.isCustom(k), id = ' data-id="' + esc(k) + '"';
    if (own && !buildOf(k)) return '<div class="kpar-check kpar-bad"><b>✗ Can\'t be checked</b><p>Open them once in the character creator first.</p></div>';
    if (!r) return '<div class="kpar-check"><span class="kp-hint">' + (unchecked ? "Not checked" : "Checking…") + "</span></div>";
    var mend = own ? btn("mend", (api.roster()[k.slice(2)] || {}).fresh ? "Change" : "Change a copy", "kp-sm" + (on && r.faults.length ? " kp-main" : ""), id + ' aria-label="' + esc("Change " + HEROES[k].name) + '"') : "";
    if (!r.faults.length) return '<div class="kpar-check kpar-legal"><b>✓ Legal new Tier I</b>' + (on && own && r.notes.length ? "<p>" + esc(r.notes.join(" ")) + "</p>" : "") + mend + "</div>";
    return '<div class="kpar-check kpar-bad"><b>✗ Not allowed in yet</b>' + (on ? "<ul>" + r.faults.map(function (f) { var t = "<b>" + esc(f.step + (f.sec && f.sec !== f.step ? ", " + f.sec : "")) + "</b> " + esc(f.text); return "<li>" + (own ? '<button type="button" data-arena="mend"' + id + ' data-tab="' + esc(f.tab) + '">' + t + "</button>" : t) + "</li>"; }).join("") + "</ul>" :
      "<p>" + esc(r.faults.map(function (f) { return f.step; }).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(", ")) + "</p>") + mend + "</div>";
  }

  function spendFor(ks) { return work("Spending XP…", function (k) { ks.forEach(function (key) { load(k, key); put(key, k.spend()); }); api.saveSetup(); }); }
  function climbing() { return keys().some(function (k) { return run().arena.heroes[k].up; }); }
  function climb() {
    if (!climbing()) return Promise.resolve(true);
    return work("The party climbs a Tier…", function (k) {
      keys().forEach(function (key) { if (!run().arena.heroes[key].up) return; load(k, key); put(key, k.climb()); run().arena.heroes[key].up = false; });
      ready(); api.saveSetup();
    });
  }

  // ------------------------------------------------------------ with friends
  // the friend who plays this hero and so spends their XP, if it isn't the host
  function theirs(k) { var p = NET.host && UI.setup.party[k] !== "ai" ? NET.seat(k) : NET.HOST; return p && p !== NET.HOST && NET.plays(p) ? p : ""; }
  function yours() { return standing().filter(function (k) { return !theirs(k); }); }
  // what the friends are doing before the battle `n`: "" (nothing yet), "in" (in the builder) or "ready"
  var doing = { n: -1, who: {} };
  function does(p) { return run() && doing.n === run().arena.n && doing.who[p] || ""; }
  function set(p, v) { var n = run().arena.n; if (doing.n !== n) doing = { n: n, who: {} }; doing.who[p] = v; }
  function friends() { var l = []; standing().forEach(function (k) { var p = theirs(k); if (p && l.indexOf(p) < 0) l.push(p); }); return l; }
  function notReady() { return friends().filter(function (p) { return does(p) !== "ready"; }); }
  function friendsHtml() {
    var l = friends();
    return l.length ? '<h4>Your friends</h4><ul class="kpar-friends" role="status">' + l.map(function (p) { var d = does(p); return '<li class="' + (d === "ready" ? "kpar-yes" : "") + '"><b>' + esc(NET.name(p)) + "</b>: " + (d === "ready" ? "ready" : d === "in" ? "choosing upgrades" : "not ready yet") + "</li>"; }).join("") + "</ul>" : "";
  }
  // The host: what a friend sent. Returns what to tell them if it can't be done.
  // Their browser works the hero out, as it does for one they bring to an ordinary fight.
  function fromFriend(from, m, reply) {
    var r = run(), a = r && r.arena, k = String(m.key), h = a && Object.prototype.hasOwnProperty.call(a.heroes, k) ? a.heroes[k] : null;
    if (!a || a.over) return "The run is over.";
    if (m.op === "vote") { vote(from, +m.i); return ""; }
    if (m.op === "trophy") return h && theirs(k) === from ? trophy(k, String(m.name)) ? "" : "Somebody has just taken that relic, or needs it. Pick another." : "That hero isn't yours to pick for.";
    if (m.op === "buy") return h && theirs(k) === from ? buy(k, String(m.item)) : "That hero isn't yours to buy for.";
    if (m.op === "sell") return h && theirs(k) === from ? sell(k, String(m.item)) : "That hero isn't yours to sell for.";
    if (m.op === "tags") return h && theirs(k) === from ? retag(k, String(m.id), m.tags) : "That hero isn't yours to change.";
    if (m.op === "ready") { set(from, m.on ? "ready" : ""); return ""; }
    if (!h || theirs(k) !== from || wounds(k) >= 4) return "That hero isn't yours to spend for.";
    if (m.op === "get") {
      if (h.up || climbing()) return "The party is still climbing a Tier. Try again in a moment.";
      set(from, "in"); reply({ key: k, n: a.n, hero: { build: h.build, arms: h.arms }, xp: BAG.entries(k) }); return "";
    }
    if (m.op !== "put") return "";
    set(from, "");
    if (!m.hero) return ""; // looked, and bought nothing
    var b = m.hero.build, s = m.hero.snap, was = h.snap, l = isObj(m.hero.left) ? m.hero.left : {};
    if (+m.n !== a.n) return "The next battle had already come, so nothing was bought. The XP is still there.";
    if (!isObj(b) || !isObj(s) || JSON.stringify(m.hero).length > 250000 || ["name", "disc", "path", "tier"].some(function (f) { return s[f] !== was[f]; })) return "That hero couldn't be read, so nothing was bought.";
    b.override = false;
    put(k, { build: b, snap: s, todo: { abilities: int(l.abilities, 0, 9), mastery: int(l.mastery, 0, 1) } }); api.saveSetup();
    return "";
  }
  // The friend: `lent` is the hero in their builder, { key, n, pack: what came of it }
  var lent = null;
  function fromHost(m) {
    if (!NET.guest || lent || !isObj(m.hero) || !isObj(m.hero.build)) return;
    work("Opening the character builder…", function (k) { link().xp = Array.isArray(m.xp) ? m.xp : []; link().arms = armsOf(m.hero.arms); k.load(m.hero.build); lent = { key: String(m.key), n: +m.n, pack: null }; link().open = true; k.show(); }).then(function (ok) {
      if (ok && lent) showFrame(); else if (!ok) NET.arena({ op: "put", key: String(m.key), n: +m.n });
    });
  }
  function giveBack(send) {
    var l = lent, p = l.pack; lent = null; hideFrame();
    if (send) NET.arena({ op: "put", key: l.key, n: l.n, hero: p ? { build: p.build, snap: p.snap, left: p.todo } : undefined });
    api.render();
    var b = root.querySelector('[data-arena="mine"][data-id="' + l.key + '"]'); if (b) b.focus({ preventScroll: true });
  }
  // the battle started, or the room closed, with a friend still in the builder
  function cut() { UI.shop = null; if (!lent) return false; giveBack(false); return true; }
  function guestHero(c, k) {
    var h = c.heroes[k]; if (!h) return "";
    return h.out ? "" : btn("mine", h.pick.length ? "Spend " + esc(h.pick.join(", ")) : "Look over", "kp-sm" + (h.pick.length ? " kp-main" : ""), ' data-id="' + esc(k) + '"') + (c.shop ? " " + shopBtn(k, int((c.purse || {})[k], 0, 99999)) : "");
  }
  function guestReady(c) {
    theirRun = c;
    if (c.trophies && c.trophies.length) return '<div class="kpar-guest">' + relicsHtml(c.trophies, function (k) { return !!c.heroes[k] && c.heroes[k].by === NET.me; }, c.solo) + "</div>" + status();
    var d = c.friends[NET.me], g = (c.doom >= 0 ? '<div class="kpar-guest">' + doomHtml(int(c.doom, 0, 100)) + "</div>" : "") + (c.gates.length ? '<div class="kpar-guest">' + gatesHtml(c.gates, c.gate, c.votes, c.vote, d === undefined || c.vote || !c.voting ? "" : "vote", NET.me, !!c.voting, { floor: c.floor, shift: c.shift, boss: c.boss }) + "</div>" : ""); if (d === undefined) return g + status();
    return g + status() + '<div class="kp-row">' + (d === "ready" ? '<span class="kpar-yes" role="status">You\'re ready.</span> ' + btn("unready", "Not yet", "kp-sm") : btn("ready", "I'm ready", "kp-main")) + "</div>";
  }

  // ------------------------------------------------------------ starting one
  function team() { var p = UI.setup.party || {}; return Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && HEROES[k] && !HEROES[k].net; }); }
  // the creator's save for one of the player's own characters: in the roster, or still open in the creator
  function buildOf(k) {
    var c = api.roster()[k.slice(2)], s; if (c && isObj(c.build)) return c.build;
    s = json(STORE);
    return s && c && s.name === c.name && s.discipline === c.disc ? s : null;
  }
  // the XP on a sheet; one that says nothing has what a new character has
  function haves(b, fresh) { return b.xpEarned === null || b.xpEarned === undefined || b.xpEarned === "" ? +fresh.xpEarned : +b.xpEarned || 0; }
  function lacking() { return team().filter(function (k) { return api.isCustom(k) && !buildOf(k); }); }
  function start() {
    var ks = team().slice(0, UI.setup.mode === "solo" ? 1 : 4), was = copy(UI.setup.party), mode = UI.setup.mode, heroes = {}, seats = {}, xp = {};
    if (!ks.length || lacking().length) return Promise.resolve(false);
    var strict = classic();
    return work("Opening the gates…", function (k) {
      // the last word on who is allowed in, whatever the screen said
      if (strict && ks.map(function (key) { return look1(k, key); }).some(function (r) { return r.faults.length; })) return;
      ks.forEach(function (key) {
        var own = api.isCustom(key), t = own ? null : READY[HEROES[key].base || key], id = "c:ar-" + (own ? key.slice(2) : HEROES[key].base || key).replace(/[^\w-]/g, "").slice(0, 60), p;
        link().arms = armsOf((UI.setup.arenaArms || {})[key]) || "auto";
        if (own) { xp[id] = strict ? [] : BAG.entries(key); link().xp = xp[id]; p = k.load(strict ? k.check(buildOf(key)).build : buildOf(key)); }
        else { link().xp = []; p = k.template(t, BASE[key].name); }
        heroes[id] = { build: p.build, snap: p.snap, arms: armsOf(p.arms), up: false, left: p.todo }; if (own) Object.assign(heroes[id], { own: key.slice(2), from: bare(buildOf(key)), base: +p.build.xpEarned || 0 });
        if (own && strict) { heroes[id].base = haves(buildOf(key), p.build); heroes[id].spare = heroes[id].base - p.build.xpEarned; }
        seats[id] = was[key];
      });
      camp.leave();
      api.dropCamp(ID);
      camp.seat({ id: ID, v: 1, at: Date.now(), name: "The arena", about: "", scenes: [], i: 0, xp: 0, res: {}, trail: [], arena: { n: 0, wave: -1, classic: strict, heroes: heroes, used: [], floor: -1, last: null, over: false, won: false, gates: [], gate: 0, votes: {}, vote: null, trophy: [], purse: {}, doom: 0, hunt: null, at: Date.now() } }, { party: seats, mode: mode, xp: xp });
      regear(); ready(); UI.arenaPick = false; api.saveSetup();
      if (api.tab) api.tab("fight");
    });
  }

  // ------------------------------------------------------------ saving a run's gains to the original
  // what isn't the arena's business: these always stay as they are on the original
  var KEEPS = ["pid", "tab", "portrait", "play", "adv", "kept", "player", "name", "notes", "appearance", "background", "model", "icon", "meritNotes", "gaveNote", "override"], XP = ["xpEarned", "xpGot"];
  var look = "", undoing = "", dropping = false;
  function json(key) { var o; try { o = JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { o = null; } return isObj(o) ? o : null; }
  function bare(b) { var o = copy(b); ["tab", "portrait", "play", "adv", "kept"].forEach(function (k) { delete o[k]; }); return o; }
  function sorted(x) { return Array.isArray(x) ? x.map(sorted) : isObj(x) ? Object.keys(x).sort().reduce(function (o, k) { o[k] = sorted(x[k]); return o; }, {}) : x; }
  // the talents in a build, by name; one saved before December 2026 has { talent, both } for an ability
  function talents(b) {
    return Object.keys(b.abilities || {}).reduce(function (l, n) { var m = b.abilities[n] || {}; return l.concat((Array.isArray(m.talents) ? m.talents : m.both ? [0, 1] : [m.talent ? 1 : 0]).map(function (i) { return n + ", talent " + (i ? "B" : "A"); })); }, []).sort();
  }
  function choice(b, k) { return JSON.stringify(sorted(k === "abilities" ? [Object.keys(b[k] || {}).sort(), talents(b)] : b[k])); }
  // the same choices, whatever a newer creator has added since
  // and the one-use items sheets had until January 2027
  function same(old, now) { return Object.keys(old).every(function (k) { return k === "consumables" || KEEPS.indexOf(k) >= 0 || XP.indexOf(k) >= 0 || choice(old, k) === choice(now, k); }); }
  // XP changed by hand on the sheet. XP a game master gave since doesn't count: it's still in the list
  // in play-items.js, so the creator adds it again to whatever build it finds.
  function xpSame(h, id, b) {
    if (JSON.stringify(b.xpGot || []) === JSON.stringify(h.from.xpGot || [])) return b.xpEarned === h.from.xpEarned;
    var had = (h.build.xpGot || []).concat(h.from.xpGot || []);
    return +b.xpEarned === h.base + BAG.entries("c:" + id).reduce(function (n, e) { return n + ((b.xpGot || []).indexOf(e.a) >= 0 && had.indexOf(e.a) < 0 ? e.n : 0); }, 0);
  }
  function idOf(s) { return s.pid || (s.name + "-" + s.discipline).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  // the character open in the creator is saved on its own as well
  function sheet(id) { var s = json(STORE); return s && s.v === 1 && s.name && idOf(s) === id ? s : null; }
  function nameOf(k) { return run().arena.heroes[k].snap.name; }
  // the original this hero is a copy of; a run from before saving back works it out from the key
  function origin(k) {
    var h = run().arena.heroes[k], id = h.own || k.slice(5), c = api.roster()[id];
    if (!c || !h.own && c.name !== h.snap.name) return null;
    var b = buildOf("c:" + id), list = BAG.entries(k), won = list.reduce(function (n, e) { return n + (/^The arena, /.test(e.w || "") ? e.n : 0); }, 0);
    if (!b) return null;
    return { id: id, snap: c, build: b, base: h.own ? h.base : total(k) - won, xpOnly: !!h.xpOnly || !!b.override || !(h.own && h.from ? same(h.from, b) && xpSame(h, id, b) : (+c.saved || 0) < run().arena.at) };
  }
  // what went into relics counts as unspent: the relics stay in the arena
  function spare(k) { return run().arena.heroes[k].spare || 0; } // the original's XP beyond a new character's, which stayed behind (Classic Arena)
  // what the Classic Arena leaves off a copy and the original keeps
  var OLDER = ["meritStory", "respread", "attrOld", "attrPlaced", "flameOld", "formGift", "oldFist", "oldSwings"];
  function total(k) { var b = run().arena.heroes[k].build, got = b.xpGot || []; return (+b.xpEarned || 0) + spare(k) + BAG.entries(k).reduce(function (n, e) { return n + (got.indexOf(e.a) >= 0 ? 0 : e.n); }, BAG.sunk(k)); }
  function fresh(now, was) { return (now || []).filter(function (x, i, l) { return (was || []).indexOf(x) < 0 && l.indexOf(x) === i; }); }
  function raised(now, was) { return Object.keys(now || {}).filter(function (n) { return +now[n] > (+(was || {})[n] || 0); }).map(function (n) { return n + " " + (+(was || {})[n] || 0) + " to " + now[n]; }); }
  // What saving would change, or null if there's nothing to save: { id, name, xp, xpOnly, why, lines }
  function gains(k) {
    var h = run().arena.heroes[k], o = h && HEROES[k] ? origin(k) : null; if (!o) return null;
    var xp = Math.max(0, total(k) - o.base), g = { id: o.id, name: o.snap.name, xp: xp, xpOnly: o.xpOnly, why: "", lines: [] }, b = h.build, was = o.build, s = h.snap;
    if (o.xpOnly) {
      if (!xp) return null;
      g.why = was.override ? g.name + "'s sheet uses GM override, so only the XP is added." : h.xpOnly ? "Only the XP came across last time, so it's the same again." : g.name + "'s sheet has changed since the copy was made, so only the XP is added. Nothing on it is replaced.";
      g.lines = ["+" + xp + " XP to spend in the character creator"]; return g;
    }
    if (s.tier > o.snap.tier) g.lines.push("Tier " + ROMAN[o.snap.tier] + " to Tier " + ROMAN[s.tier]);
    if (xp) g.lines.push("+" + xp + " XP earned, with " + Math.max(0, BAG.left(k) + BAG.sunk(k) + spare(k)) + " left to spend");
    [["New: ", fresh(s.abil, o.snap.abil).concat(fresh(b.words, was.words), fresh(b.workings, was.workings))], ["New talents: ", fresh(talents(b), talents(was))], ["Deepened: ", fresh(b.deep, was.deep)], ["Raised: ", raised(b.attributes, was.attributes).concat(raised(b.actions, was.actions), raised(b.merits, was.merits))], ["Mastery: ", fresh([b.mastery].concat(b.masteries || []), [was.mastery].concat(was.masteries || [])).filter(Boolean)]].forEach(function (x) { if (x[1].length) g.lines.push(x[0] + x[1].join(", ")); });
    if (["loadout", "form", "weapon", "armour", "armourTag"].some(function (f) { return b[f] !== undefined && was[f] !== undefined && JSON.stringify(sorted(b[f])) !== JSON.stringify(sorted(was[f])); })) g.lines.push("The Form, loadout and gear on the copy's sheet");
    return g.lines.length ? g : null;
  }
  function unsaved() { return climbing() ? [] : keys().filter(gains); }
  function undos() { return json(UNDO) || {}; }
  function store(key, o) { localStorage.setItem(key, JSON.stringify(o)); }
  // the original gets this build and its numbers, in the play list and on the creator's sheet
  function write(id, entry, adv) {
    var r = json(ROSTER) || {}, s = sheet(id); if (isObj(entry.build)) entry.build.pid = id; r[id] = entry; store(ROSTER, r);
    if (s) store(STORE, Object.assign({}, s, entry.build, { adv: adv || null, kept: Date.now() }));
  }
  function saveBack(k) {
    var g = gains(k); if (!g || climbing()) return Promise.resolve(false);
    return work("Saving to " + g.name + "'s sheet…", function (c) {
      var a = run().arena, h = a.heroes[k], o = origin(k), s = sheet(o.id), u = undos(), t = total(k), last = u[o.id];
      var rec = { name: g.name, at: Date.now(), run: a.at, key: k, xp: g.xp, was: o.snap, adv: s && s.adv || null, prev: { own: o.id, from: h.from, base: o.base, xpOnly: !!h.xpOnly } };
      try {
        if (g.xpOnly) {
          rec.a = "ar" + rec.at.toString(36); u[o.id] = rec; store(UNDO, u);
          BAG.credit(o.id, g.name, [{ a: rec.a, n: g.xp, t: rec.at, w: "From the arena" }]);
          Object.assign(h, { own: o.id, base: t, xpOnly: true });
        } else {
          var p = load(c, k, true), sunk = BAG.sunk(k) + spare(k), b = bare(Object.assign({}, o.build, p.build));
          if (sunk) { b.xpEarned = (+b.xpEarned || 0) + sunk; p.snap.xpLeft = (+p.snap.xpLeft || 0) + sunk; }
          KEEPS.concat(a.classic ? OLDER : []).forEach(function (f) { if (o.build[f] !== undefined) b[f] = copy(o.build[f]); });
          b = bare(b); rec.made = b; u[o.id] = rec; store(UNDO, u);
          write(o.id, Object.assign({}, p.snap, { id: o.id, name: o.snap.name, model: b.model || "", icon: b.icon || "", saved: Date.now(), build: b }));
          Object.assign(h, { own: o.id, base: +b.xpEarned || 0, from: b });
        }
      } catch (e) { console.warn(e); full = true; if (last) u[o.id] = last; else delete u[o.id]; try { store(UNDO, u); } catch (x) { /* no room for that either */ } }
      look = ""; api.saveSetup();
    }).then(function (ok) { return after(ok, "undo", g.id); });
  }
  var full = false;
  function after(ok, what, id) { if (full) { full = false; ok = false; wrong = "This browser's storage is full or turned off, so the sheet wasn't changed."; } api.render(); if (ok) again(what, id); return ok; }
  function again(what, id) { var b = [].filter.call(root.querySelectorAll('[data-arena="' + what + '"]'), function (x) { return !id || x.dataset.id === id; })[0]; if (b) b.focus({ preventScroll: true }); }
  // would putting it back lose work done on the sheet since?
  function undoLoses(id) { var u = undos()[id], b = u && buildOf("c:" + id); return !!(u && !u.a && b && !(same(u.made, b) && (b.xpEarned === u.made.xpEarned || (b.xpGot || []).length !== (u.made.xpGot || []).length))); }
  function putBack(id) {
    var l = undos(), u = l[id], r = run(), h = r && u && r.arena.at === u.run ? r.arena.heroes[u.key] : null; if (!u) return;
    try {
      // the creator may have added the XP by now, so it's taken off again rather than crossed out
      if (u.a) BAG.credit(id, u.name, [{ a: u.a + "b", n: -u.xp, t: Date.now(), w: "From the arena, undone" }]);
      else write(id, u.was, u.adv);
      delete l[id]; store(UNDO, l);
      if (h) { ["from", "xpOnly"].forEach(function (f) { delete h[f]; }); Object.assign(h, u.prev); if (!u.prev.from) h.from = bare(u.was.build || {}); }
    } catch (e) { console.warn(e); full = true; }
    api.saveSetup(); after(true, "look", u.key);
  }
  function keepHtml() {
    if (NET.guest || climbing()) return "";
    var l = keys().map(function (k) { return [k, gains(k)]; }).filter(function (x) { return x[1]; });
    return l.length ? '<h4>Save to your own characters</h4><p class="kp-hint">The copies in this run gained something the originals don\'t have. It\'s up to you whether to keep it.</p><ul class="kpar-keep">' + l.map(function (x) {
      var k = x[0], g = x[1], on = look === k, id = ' data-id="' + esc(k) + '"';
      return "<li><div class=\"kpar-keeprow\"><b>" + esc(g.name) + "</b>" + btn("look", on ? "Not now" : "See what would change", "kp-sm", id + ' aria-expanded="' + on + '" aria-label="' + esc(g.name) + ": " + (on ? "not now" : "see what would change") + '"') + "</div>" +
        (on ? "<ul>" + g.lines.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" + (g.why ? '<p class="kp-hint">' + esc(g.why) + "</p>" : "") + '<p class="kp-hint">Wounds, items and guilders from the run stay in the arena. You can undo this.</p>' + btn("keep", (g.xpOnly ? "Add the XP to " : "Save to ") + esc(g.name), "kp-main", id) : "") + "</li>";
    }).join("") + "</ul>" : "";
  }
  function undoHtml() {
    var l = NET.guest ? {} : undos(), ids = Object.keys(l).filter(function (id) { return isObj(l[id]) && isObj(l[id].was) && api.roster()[id]; });
    return ids.length ? '<ul class="kpar-keep">' + ids.map(function (id) {
      var u = l[id], s = sheet(id), n = esc(String(u.name || "").slice(0, 80));
      return '<li><div class="kpar-keeprow"><span role="status">✓ <b>' + n + "</b> " + (u.a ? "got " + int(u.xp, 0, 99999) + " XP from the arena" : "has what the copy gained") + ', saved <span class="kp-hint">' + esc(new Date(+u.at || 0).toLocaleDateString()) + "</span></span>" + btn("undo", undoing === id ? "Undo anyway" : "Undo", "kp-sm" + (undoing === id ? " kpf-sure" : ""), ' data-id="' + esc(id) + '" aria-label="' + (undoing === id ? "Undo anyway: " : "Undo: ") + n + '"') + "</div>" +
        (undoing === id ? '<p class="kpf-warn" role="alert">⚠ ' + n + "'s sheet has changed since. Undoing loses those changes too.</p>" : "") +
        (!s && !u.a ? '<p class="kp-hint">The character creator has someone else open, so the change shows here in play mode.</p>' : "") + "</li>";
    }).join("") + "</ul>" : "";
  }

  // ------------------------------------------------------------ after a battle
  // A short rest: HP climbs to the next quarter of the bar, or to half from a quarter or less, never past the Wounds
  function shortRest() {
    var g = api.state(), hp = UI.setup.hp = UI.setup.hp || {};
    g.units.forEach(function (u) {
      if (u.side !== "pc" || u.crew || u.lieut || u.summon || keys().indexOf(u.key) < 0) return;
      var q = Math.floor((u.maxHP + (u.woundHP || 0) + (u.ashes || 0)) / 4) || 1, now = u.down || u.gone ? 0 : u.HP, to = now <= q ? 2 : [2, 3, 4].filter(function (m) { return m * q > now; })[0] || 4;
      to = Math.min(to, 4 - wounds(u.key));
      if (to < 4) hp[u.key] = Math.max(1, to); else delete hp[u.key];
    });
  }
  // all the XP a hero has had, what they started the run with included
  function earned(k) { var h = run().arena.heroes[k], got = h.build.xpGot || []; return h.earned !== undefined ? h.earned : (+h.build.xpEarned || 0) + BAG.entries(k).reduce(function (n, e) { return n + (got.indexOf(e.a) >= 0 ? 0 : Math.max(0, e.n)); }, 0); }
  // guilders for each hero: { coin: all of it, fast: how much of that is for winning quickly, rounds }. A treasure comes on top
  function coins(boss, hard, rounds) { var f = FAST * Math.max(0, QUICK - rounds); return { coin: (boss ? BOSSCOIN : COIN) + (hard ? HARDCOIN : 0) + f, fast: f, rounds: rounds }; }
  function over(how) {
    var r = run(), a = r.arena; if (a.over) return; UI.shop = null;
    var drew = (api.state() || {}).blood;
    if (how !== "win") { if (ringNow(a) && drew) a.blood = "refused"; end(); return; }
    var b = a.n % ROUND, ring = ringNow(a), great = greatOdds(a), g = a.gates[a.gate], p = g ? g.prize : "";
    var last = { n: a.n, boss: b === ROUND - 1 || ring, climbed: 0, all: true, ring: ring, got: "", prize: p, hunter: !ring && !!a.hunt && a.hunt.n === a.n && !!a.hunt.key, doom: dread() }, n = last.boss ? BOSSPAY : p === "xp3" ? PAY + 3 : p === "xp1" ? PAY + 1 : PAY;
    a.doom = Math.min(100, a.doom + last.doom); a.hunt = null;
    a.used = a.used.concat(FIGHTS.clean(run().scenes[0].fb).foes.map(function (e) { return FOES[e[0]].ragged || e[0]; })).slice(-10);
    standing().forEach(function (k) {
      var h = a.heroes[k], T = HEROES[k].T || 1; h.earned = earned(k) + n;
      if (T < 5 && h.earned >= CLIMB[T]) { h.up = true; last.climbed = Math.max(last.climbed, T + 1); } else last.all = false;
    });
    BAG.give(standing(), n, "The arena, " + at(a).toLowerCase());
    last.xp = String(n);
    Object.assign(last, coins(last.boss, !!(g && g.hard), Math.max(1, (api.state() || {}).round || QUICK)));
    if (last.hunter) last.coin += BOUNTY;
    a.purse = a.purse || {}; standing().forEach(function (k) { a.purse[k] = (a.purse[k] || 0) + last.coin + (PURSE[p] || 0); });
    if (ring) { a.won = true; a.blood = drew === "spared" ? "spared" : "beat"; a.wave = -1; } else a.n++;
    keys().forEach(function (k) { delete a.heroes[k].build.adv; }); // what was bought before this battle is locked now
    if (last.boss) {
      api.restUp(false); UI.setup.hp = {}; UI.setup.scars = {}; keys().forEach(api.clearScars); UI.setup.seen = {};
      Object.keys(UI.setup.packs || {}).forEach(function (k) { if (isObj(UI.setup.packs[k])) { UI.setup.packs[k].paled = false; } });
    } else shortRest();
    if (ITEMS.indexOf(p) >= 0) { standing().forEach(function (k) { BAG.prize(k, PRIZES[p]); }); last.got = PRIZES[p] + (standing().length > 1 ? " for each hero" : "") + ", in the bag."; }
    else if (PURSE[p]) last.got = PURSE[p] + " guilders" + (standing().length > 1 ? " for each hero." : ".");
    else if (p === "rest") { UI.setup.hp = {}; last.got = "HP back in full."; }
    else if (p === "wound") { standing().forEach(function (k) { var w = UI.setup.wounds; if (w && w[k] > 1) w[k]--; else if (w) delete w[k]; }); last.got = "One Wound healed for each hero."; }
    a.took = []; a.trophy = last.boss || p === "relic" ? BAG.offer(standing(), great, g && g.relics) : [];
    a.last = last;
    if (standing().length && !(ring && a.blood === "spared")) ready(); else end();
  }
  function records() { var o; try { o = JSON.parse(localStorage.getItem(BEST) || "{}"); } catch (e) { o = null; } return isObj(o) ? Object.keys(o).map(function (k) { return o[k]; }).filter(function (x) { return isObj(x) && +x.n > 0; }).sort(function (x, y) { return y.n - x.n || x.at - y.at; }) : []; }
  function end() {
    var r = run(), a = r.arena, l; a.over = true; delete r.snap;
    a.trophy = [];
    if (!a.n || NET.guest) return;
    var rec = { id: "r" + (a.at || Date.now()).toString(36), n: a.n, T: keys().reduce(function (m, k) { return Math.max(m, (HEROES[k] || {}).T || 1); }, 1), name: keys().map(function (k) { return a.heroes[k].snap.name; }).join(", "), won: a.won || undefined, classic: a.classic || undefined, blood: a.blood || undefined, at: Date.now() };
    l = records().filter(function (x) { return x.id !== rec.id; }).concat(rec).sort(function (x, y) { return y.n - x.n; }).slice(0, 10);
    var o = {}; l.forEach(function (x) { o[x.id] = x; });
    try { localStorage.setItem(BEST, JSON.stringify(o)); } catch (e) { /* no storage */ }
  }

  // ------------------------------------------------------------ the screens
  function btn(what, text, cls, more) { return '<button type="button" class="kp-btn' + (cls ? " " + cls : "") + '" data-arena="' + what + '"' + (more || "") + (busy ? " disabled" : "") + ">" + text + "</button>"; }
  function status() { return busy ? '<p class="kpar-busy" role="status"><i></i>' + esc(busy) + "</p>" : wrong ? '<p class="kpf-warn" role="alert">⚠ ' + esc(wrong) + "</p>" : ""; }
  function bestHtml(n) {
    var l = records().slice(0, n);
    return l.length ? "<h4>Best runs</h4><ol class=\"kpar-best\">" + l.map(function (x) { return "<li><b>" + many(int(x.n, 0, 9999), "battle") + " won</b>, " + (x.won === true ? (x.blood === "spared" ? "drew Solomon David\'s blood and walked free" : x.blood === "beat" ? "beat Solomon David at full strength" : "drew Solomon David\'s blood") + (+x.n > FINAL ? ", fell in round " + roundOf(int(x.n, 0, 9999)) : "") : +x.n === FINAL ? x.blood === "refused" ? "drew Solomon David\'s blood, refused his mercy and fell" : "fell to Solomon David" : "fell in round " + roundOf(int(x.n, 0, 9999))) + ' <span class="kp-hint">' + esc(String(x.name || "").slice(0, 200)) + ", Tier " + (ROMAN[int(x.T, 1, 5)]) + (x.classic === true ? ", Classic" : "") + "</span></li>"; }).join("") + "</ol>" : "";
  }
  function picking() { return !!UI.arenaPick && !run() && !NET.guest; }
  // before a run: the ordinary party screen, with this in place of the fight picker
  function introHtml() {
    var old = classic(), out = old ? barred() : [], no = lacking(), up = team().filter(function (k) { return HEROES[k].base && HEROES[k].T > 1; }), own = team().some(api.isCustom);
    return '<h3>2. The arena</h3><div class="kpc"><h2 class="kpc-title">' + (old ? "The Classic Arena" : "The arena") + '</h2><div class="kpc-prose"><p>Fight your way through five rounds to the Ring of Power, where Solomon David waits. Hurting him at all is a feat. Draw one drop of his blood and he offers to let you go: accept and you\'ve won, or refuse and face his full strength.</p></div>' +
      (out.length ? '<div class="kpar-check kpar-bad" role="alert"><b>✗ ' + esc(out.map(function (k) { return HEROES[k].name; }).join(" and ")) + " can't go in yet.</b><p>Only legal new Tier I characters can. What's wrong is in red on the party step.</p>" + btn("who", "Show me", "kp-sm kp-main") + "</div>" : "") +
      "<ul class=\"kpar-rules\">" + (old ? "<li><b>Everyone starts new.</b> Each hero is a legal new Tier I character with 12 XP.</li>" : "") + "<li><b>Choose your gate.</b> Each battle has two, with different foes and a prize. The harder one pays better.</li>" + (UI.setup.mode === "solo" ? "<li><b>Once a round, a swarm.</b> Both gates hold three or four weak foes, with a fifth of the usual HP and no damage bonus.</li>" : "") + "<li><b>Between battles:</b> a short rest, and XP you can spend at once. HP climbs to the next quarter, and Wounds stay.</li><li><b>Every fifth battle is a boss.</b> Then comes a long rest: full HP, and one Wound cleared. Each hero also takes a relic to keep for the run, all of them different. A hero alone picks one of two.</li><li><b>Every battle pays XP</b> like a whole session: " + PAY + " each, and " + BOSSPAY + " for a boss. Heroes climb a Tier when they've earned enough.</li><li><b>Every battle pays guilders</b> to spend in the shop on one-use items, weapons and relics, and more the fewer rounds it takes you to win.</li><li><b>Each round is harder</b> than the one before.</li><li><b>Ki Rata brings Doom.</b> Each battle where somebody uses it adds " + DOOM + "%, and so does each with both colours of the Art. Doom is the chance, in every battle, that an extra elite joins your foes. Then it goes back to 0.</li></ul>" +
      '<p class="kp-hint">' + (own ? "<b>A copy of " + esc(team().filter(api.isCustom).map(function (k) { return HEROES[k].name; }).join(" and ")) + " goes in.</b> The original stays as it is. You can save what the copy gains to it later, during the run or when it ends." : "The arena uses copies. Your one-off fights and campaigns keep their own Wounds and XP.") + (up.length ? " Quick-start heroes all start at Tier I here." : "") + "</p>" +
      (team().length ? armsHtml() : "") +
      (no.length ? '<p class="kpf-warn">⚠ ' + esc(no.map(function (k) { return HEROES[k].name; }).join(", ")) + (no.length > 1 ? " were" : " was") + ' saved before the arena was built, so it can\'t level them yet. Open them once in the <a href="' + esc(api.creator) + '">character creator</a> and come back.</p>' : "") + status() + undoHtml() + bestHtml(5) + "</div>";
  }
  function armsHtml() {
    var on = UI.setup.arenaArms || {};
    return '<h4>What they walk in with</h4><p class="kp-hint">One plain light weapon each. Their own weapons, shields and relics wait outside and are theirs again after the run. Armour stays on. Anything better is bought in the shop or won at the gates.</p><ul class="kpar-arms">' + team().map(function (k) {
      var v = armsOf(on[k]);
      return "<li><label><b>" + esc(HEROES[k].name) + '</b> <select data-arms="' + esc(k) + '"><option value="">Closest to their own</option>' + Object.keys(PLAIN).map(function (x) { return '<option value="' + x + '"' + (v === x ? " selected" : "") + ">" + PLAIN[x] + "</option>"; }).join("") + "</select></label></li>";
    }).join("") + "</ul>";
  }
  root.addEventListener("change", function (ev) {
    var k = ev.target.dataset && ev.target.dataset.arms; if (!k) return;
    UI.setup.arenaArms = UI.setup.arenaArms || {};
    if (armsOf(ev.target.value)) UI.setup.arenaArms[k] = ev.target.value; else delete UI.setup.arenaArms[k];
    api.saveSetup();
  });
  function introGo() {
    if (classic() && team().length) {
      var n = barred().length;
      if (n) return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="who"' + (busy ? " disabled" : "") + ">✗ " + (n > 1 ? n + " heroes aren't legal" : "Not legal yet: fix it") + "</button>";
      if (unsure()) return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="start" disabled>' + (unchecked || lacking().length ? "Not checked" : "Checking…") + "</button>";
    }
    return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="start"' + (busy || !team().length || lacking().length ? " disabled" : "") + ">Enter the arena</button>";
  }
  // the drawn icons and crests are the app's; the rules page does without
  var GAME = api.APP && window.KSBDGame || {}, HUE = window.KSBDIcons && window.KSBDIcons.hue || {};
  function ic(n) { return GAME.icon ? GAME.icon(n) : ""; }
  function art(p) { return esc(api.assets + "art/" + p); }
  // the road: five rounds of five battles, then Solomon David. Past him, the round they're in and two more
  function track(a) {
    var end = FINAL / ROUND, now = roundOf(a.n), ring = ringNow(a), first = a.won ? now : 1, l = [];
    for (var r = first; r < first + (a.won ? 3 : end); r++) {
      var on = r === now && !ring, won = Math.max(0, Math.min(ROUND, a.n - (r - 1) * ROUND)), h = "";
      for (var i = 0; i < ROUND; i++) h += '<i class="' + (i < won ? "kpar-won" : i === won && on ? "kpar-now" : "") + (i === ROUND - 1 ? " kpar-boss" : "") + '">' + (i === ROUND - 1 ? ic("horned-skull") : "") + "</i>";
      l.push('<li class="' + (on ? "kpar-here" : "") + '"' + (on ? ' aria-current="step"' : "") + '><small>Round ' + r + '</small><span role="img" aria-label="' + won + " of " + ROUND + ' battles won">' + h + "</span></li>");
    }
    var sol = '<li class="kpar-sol' + (ring ? " kpar-here" : "") + '"' + (ring ? ' aria-current="step"' : "") + '><img src="' + art("characters/solomon-david.jpg") + '" alt=""><span>Solomon David' + (a.won ? "<small>beaten</small>" : "") + "</span></li>";
    return '<ol class="kpar-track" aria-label="The road to Solomon David">' + (a.won ? sol + l.join("") : l.join("") + sol) + "</ol>";
  }
  function quarters(k) { var q = (UI.setup.hp || {})[k]; return Math.min(q || 4, 4 - wounds(k)); }
  function barHtml(k) {
    var q = quarters(k), w = wounds(k), h = "";
    for (var i = 0; i < 4; i++) h += '<i class="' + (i < q ? "kpar-hp" : i >= 4 - w ? "kpar-wd" : "") + '"></i>';
    return '<span class="kpar-bar" role="img" aria-label="HP: ' + q + " of 4 quarters" + (w ? ", " + many(w, "Wound") : "") + '">' + h + "</span>";
  }
  function toPick(k) { var l = run().arena.heroes[k].left || {}, x = BAG.left(k); return [x > 0 ? x + " XP" : "", l.abilities ? many(l.abilities, "free ability").replace("abilitys", "abilities") : "", l.mastery ? "a mastery" : ""].filter(Boolean); }
  // what they start the next battle with, as newGame() works it out: [HP, of]
  function hpOf(k) {
    var h = HEROES[k], q = (UI.setup.hp || {})[k], full = h.HP + (standing().length === 1 ? api.SOLO.hp : 0), most = full - wounds(k) * Math.floor(h.HP / 4);
    return [q > 0 ? Math.min(most, Math.max(1, Math.floor(full / 4) * q) + BAG.mended(k)) : most, full];
  }
  function medal(k) {
    var h = HEROES[k], q = quarters(k), w = wounds(k), hp = hpOf(k), own = api.icon(k), pic = own ? api.iconSrc(own) : api.look(h.name, h.base || k, h.model), c = "", out = w >= 4;
    for (var i = 0; i < 4; i++) c += (i ? ", " : "") + (!out && i < q ? "var(--hc)" : i >= 4 - w ? "#8c2c1c" : "#3a302c") + " " + i * 90 + "deg " + (i + 1) * 90 + "deg";
    return '<span class="kpar-medal" style="--hc:' + (q > 2 ? "#6fbf73" : q > 1 ? "#d8b968" : "#e07a62") + ";--ring:" + c + '" role="img" aria-label="' + (out ? "Out of the run" : "HP: " + hp[0] + " of " + hp[1] + (w ? ", " + many(w, "Wound") : "")) + '"><span>' +
      (pic ? '<img' + (own ? ' class="kp-ownpic"' : "") + ' src="' + esc(pic) + '" alt="">' : GAME.crestOf ? ic(GAME.crestOf(h, k)) : "<b>" + esc(h.name.charAt(0)) + "</b>") + "</span><em>" + (out ? "Out" : hp[0] + "/" + hp[1]) + "</em></span>";
  }
  function stat(n, icon, v) { return '<span title="' + n + '">' + (ic(icon) || "<small>" + n + "</small> ") + '<b aria-label="' + n + " " + v + '">' + v + "</b></span>"; }
  function heroesHtml() {
    var first = run().arena.n === 0;
    return '<ul class="kpar-team" aria-label="Your heroes">' + keys().map(function (k) {
      var h = HEROES[k], l = toPick(k), by = theirs(k); if (!h) return "";
      var w = wounds(k), out = w >= 4, up = h.T > 4 ? 0 : CLIMB[h.T], from = h.T > 1 ? CLIMB[h.T - 1] : 0, got = earned(k);
      return '<li class="kpar-flag' + (out ? " kpar-out" : "") + '" style="--d:' + (HUE[h.disc] || "#d4a84a") + '">' + medal(k) + '<div class="kpar-who"><b>' + esc(h.name) + '</b><span>Tier ' + ROMAN[h.T] + " " + esc(h.disc) + "</span>" + (w ? '<span class="kp-wound">' + many(w, "Wound") + "</span>" : "") + "</div>" +
        '<div class="kpar-stats">' + stat("Defense", "archery-target", h.Def) + stat("Guard", "shield", h.guard) + stat("Armor", "visored-helm", h.armor) + "</div>" +
        (out || !up ? "" : '<div class="kpar-xp"><i style="width:' + Math.max(0, Math.min(100, Math.round(100 * (got - from) / (up - from)))) + '%"></i></div><small class="kpar-next">Tier ' + ROMAN[h.T + 1] + " in " + Math.max(1, up - got) + " XP</small>") +
        (out ? "" : api.scarsHtml(k, true)) +
        (first && run().arena.heroes[k].own && BAG.left(k) > 0 ? "<small>The " + BAG.left(k) + " XP is unspent on the original's sheet.</small>" : "") +
        (out ? "" : by ? "<small>" + esc(NET.name(by)) + " plays them" + (l.length ? ". " + esc(l.join(", ")) + " to spend" : "") + "</small>" : btn("spend", l.length ? "Spend " + esc(l.join(", ")) : "Look over", l.length ? "kp-main" : "", ' data-id="' + esc(k) + '" aria-label="' + esc(h.name) + ": " + (l.length ? "spend " + esc(l.join(", ")) : "look over") + '"')) + (out ? "" : BAG.pill(k)) + (out || !shopOpen() ? "" : by ? "<small>" + many(purseOf(k), "guilder") + "</small>" : shopBtn(k, purseOf(k))) + "</li>";
    }).join("") + "</ul>";
  }
  function lastWords(l) {
    return (l.ring ? "Solomon David is beaten." : l.boss ? "The boss is down." : "Battle won.") + " " + (l.xp ? "+" + l.xp + " XP each. " : "") + coinWords(l) + (l.boss ? "A long rest: full HP, and one Wound cleared from each hero." : "A short rest: HP climbs to the next quarter.") + (l.climbed ? (l.all ? " Everyone climbs to Tier " + ROMAN[l.climbed] : " Heroes with enough XP climb a Tier") + "." : "") + (l.got ? " Your prize: " + l.got : "") + (l.doom ? " Doom rises by " + l.doom + "%." : "");
  }
  function coinWords(l) { return l.coin ? "+" + l.coin + " guilders each" + (l.fast ? ", " + l.fast + " of them for winning in " + many(l.rounds, "round") : "") + (l.hunter ? ", " + BOUNTY + " of them for the elite that Doom sent" : "") + ". " : ""; }
  function kindOf(e) { var f = FOES[e[0]]; return (e[1] > 1 ? e[1] + " × " : "") + f.name + (f.kind === "standard" ? "" : " (" + f.kind + ")"); }
  function prizeText(p) { return ITEMS.indexOf(p) >= 0 ? PRIZES[p] + " (one use)" + (standing().length > 1 ? " for each hero" : "") : p === "relic" ? relicText("relic") : PURSE[p] ? PRIZES[p] + (standing().length > 1 ? " for each hero" : "") : PRIZES[p] || ""; }
  function relicText(what) { return standing().length > 1 ? "A " + what + " for each hero, all different" : "A " + what + ": pick one of two"; }
  function sort(f, n) { var one = { mob: "mob", elite: "elite", Legend: "Legend" }[f.kind] || "foe"; return (n > 1 ? f.ragged ? n + " weak foes" : many(n, one) : f.ragged ? "A weak foe" : (one === "elite" ? "An " : "A ") + one) + (one === "mob" && f.bodies ? " of " + f.bodies : ""); }
  function foeHtml(e) {
    var f = FOES[e[0]]; if (!f) return "";
    var pic = api.look(f.name, e[0]), sol = /^ring-solomon/.test(e[0]);
    return '<span class="kpar-foe">' + (sol ? "" : '<span class="kpar-pic">' + (pic ? '<img src="' + esc(pic) + '" alt="">' : GAME.crestOf ? ic(GAME.crestFoe(f)) : "") + "</span>") + "<b>" + esc(f.name) + "</b><small>" + sort(f, e[1]) + "</small></span>";
  }
  // the floor it's on, what's different about it this battle, and a small map with the hexes that changed in gold
  function floorHtml(f, n, two, ring) {
    var s = f.shifts[n - 1], m = floorMap(f, n), was = {}; floorMap(f, 0).zones.forEach(function (z) { was[z.id] = JSON.stringify(z); });
    return '<span class="kpar-floor">' + MAPS.thumb(m, true, s ? m.zones.filter(function (z) { return was[z.id] !== JSON.stringify(z); }).map(function (z) { return z.id; }) : []) +
      "<span>" + (two ? "Both open onto <b>" : "Onto <b>") + esc(f.name.replace(/^The/, "the")) + "</b>." + (ring ? "" : "<br>" + (s ? "This battle, " + esc(s[0]) + "." : "Nothing on it has been changed for this battle.")) + "</span></span>";
  }
  // the gates. how: "gate" to pick one, "vote" to vote, "" to look; me: whose vote is whose; open: the vote isn't over;
  // floor and shift: their numbers, behind the arches; boss: the round's last battle; up: the one just picked, whose bars go up
  function gatesHtml(gs, on, votes, tally, how, me, open, o) {
    o = o || {};
    var f = FLOORS[o.floor], two = gs.length > 1, words = tally ? tally.coin ? "The vote is tied, " + tally.c.join(" to ") + ". A coin is flipped, and it picks the " + (on ? "right" : "left") + " gate." : "The vote is " + Math.max(tally.c[0], tally.c[1]) + " to " + Math.min(tally.c[0], tally.c[1]) + " for the " + (on ? "right" : "left") + " gate." : open ? "Everyone votes. A tie is settled by a coin." : "";
    return '<div class="kpar-gatesh"><h4>' + (two ? open ? "Vote for a gate" : tally ? "The vote is in" : "Choose your gate" : "Next through the gate") + "</h4>" + (f ? floorHtml(f, o.shift | 0, two, gs[0] && gs[0].foes && /^ring-/.test((gs[0].foes[0] || [])[0])) : "") + (gs[0] && gs[0].foes && !(/^ring-/.test((gs[0].foes[0] || [])[0])) ? '<span class="kp-hint">Win in under ' + QUICK + " rounds for extra guilders: " + FAST + " for each round saved</span>" : "") + (words ? '<span class="kpar-words" role="status">' + words + "</span>" : "") + "</div>" +
      '<div class="kpar-gates' + (two ? "" : " kpar-one") + '"' + (f ? ' style="--floor:url(' + art("arena/floor-" + o.floor + ".webp") + ')"' : "") + ">" + gs.map(function (g, i) {
      var by = Object.keys(votes || {}).filter(function (p) { return votes[p] === i; }).map(function (p) { return p === me ? "You" : NET.name(p); }), sel = !two || (open ? !!me && (votes || {})[me] === i : on === i);
      var sol = g.foes && /^ring-solomon/.test((g.foes[0] || [])[0]), cls = "kpar-gate" + (sel ? " kpar-on" : "") + (sel && o.up ? " kpar-up" : "") + (sol ? " kpar-ring" : "");
      var body = '<span class="kpar-bars" aria-hidden="true"></span>' + (g.foes ? '<span class="kpar-foes' + (g.foes.length > 3 ? " kpar-many" : "") + '">' + g.foes.map(foeHtml).join("") + "</span>" : '<span class="kpar-foes">' + esc(g.names) + "</span>") +
        '<span class="kpar-sill"><span class="kpar-name"><b>' + (two ? i ? "Right gate" : "Left gate" : sol ? "The Ring of Power" : o.boss ? "The boss" : "The gate") + "</b>" + (g.hard ? ' <span class="kpar-tag kpar-hard">Harder</span>' : "") + (two && sel ? ' <span class="kpar-tag kpar-chosen">' + (open ? "Your vote" : "Chosen") + "</span>" : "") + "</span>" +
        (g.text || o.boss ? '<span class="kpar-prize">🏆 ' + prizeHtml(g) + "</span>" + (g.says ? '<span class="kpar-says">' + esc(g.says) + ".</span>" : "") + (g.relics || []).map(function (t) { return '<span class="kpar-says">' + BAG.tint({ k: "relic", of: t.name }, t.name) + ". " + esc(t.says) + "</span>"; }).join("") : "") + (by.length ? '<span class="kpar-votes">Votes: ' + esc(by.join(", ")) + "</span>" : "") + "</span>";
      return two && how ? '<button type="button" class="' + cls + '" data-arena="' + how + '" data-id="' + i + '" aria-pressed="' + sel + '"' + (busy ? " disabled" : "") + ">" + body + "</button>" : '<div class="' + cls + '"' + (sol ? ' style="--floor:url(' + art("characters/solomon-david.jpg") + ')"' : "") + ">" + body + "</div>";
    }).join("") + "</div>";
  }
  // a one-use item's name in its colour (equipment.md#item-colours), and any other prize as it is
  function prizeHtml(g) {
    var m = g.says && /^(.+?)( \(one use\).*)$/.exec(g.text), known = m && BAG.D.use.some(function (x) { return x.name === m[1]; });
    return known ? BAG.tint({ k: "use", of: m[1] }, m[1]) + esc(m[2]) : esc(g.text || "A trophy");
  }
  // each gate as it's shown, here and to friends: its foes, its prize and what the prize does
  function gateList(a) {
    var ks = standing(), boss = step(a.n) === ROUND || ringNow(a);
    return a.gates.map(function (g) {
      return { foes: g.foes, names: g.foes.map(kindOf).join(", "), hard: g.hard, text: boss ? relicText("trophy") : prizeText(g.prize), says: ITEMS.indexOf(g.prize) >= 0 ? BAG.says(PRIZES[g.prize]) : "",
        relics: g.relics.map(function (n) { var t = BAG.trophy(n, ks); return { name: n, says: t.wakes.map(function (w) { return w.name + ": " + w.text; }).join(" ") }; }).filter(function (t) { return t.says; }) };
    });
  }
  // ---- the relics to take: a different one for each hero, or one of two for a hero alone
  function choosers(a) { return standing().filter(function (k) { return a.took.indexOf(k) < 0; }); }
  // who can take this one and still leave something for everyone else: { hero: true if it would leave somebody without }
  function takers(a, n) {
    var ks = choosers(a), all = standing().length, most = BAG.fits(ks, a.trophy, all), rest = a.trophy.filter(function (x) { return x !== n; }), out = {};
    ks.forEach(function (k) {
      if (!BAG.suits(k, n, all)) return;
      out[k] = BAG.fits(ks.filter(function (x) { return x !== k; }), rest, all) < most - 1;
    });
    return out;
  }
  // the relics as they're shown, here and to friends. None are left that anybody could take: it's over
  function trophyList(a) {
    var ks = standing(), l = a.trophy.map(function (n) {
      var t = BAG.trophy(n, ks), by = takers(a, n);
      return { name: n, item: t.item, material: t.material, wakes: t.wakes.map(function (w) { return { name: w.name, text: w.text, who: w.who.map(function (k) { return HEROES[k].name; }).join(" and ") }; }), who: Object.keys(by).map(function (k) { return { k: k, name: HEROES[k].name, need: by[k] }; }) };
    }).filter(function (t) { return t.wakes.length; });
    if (!l.some(function (t) { return t.who.length; })) { a.trophy = []; a.took = []; return []; }
    return l;
  }
  function without(l) { return l.length ? '<span class="kp-hint">Held back from ' + esc(l.join(" and ")) + ", so that nobody goes without.</span>" : ""; }
  // may: whose buttons to show
  function relicsHtml(l, may, solo) {
    return '<div class="kpar-gatesh"><h4>' + (solo ? "Pick one of two trophies" : "A trophy for each hero") + '</h4><span class="kp-hint">' + (solo ? "It stays with you until the run ends." : "Everyone takes a different one, and keeps it until the run ends.") + ' You can awaken more of its powers with XP, in the bag.</span></div><div class="kpar-relics">' + l.map(function (t) {
      var q = BAG.rarity({ k: "relic", of: t.name });
      return '<div class="kpar-relic' + BAG.rarBox(q) + '">' + ic("laurel-crown") + '<b class="kpr-name">' + esc(t.name) + "</b>" + BAG.rarWord(q) + '<span class="kp-hint" data-gear="relic">' + esc(t.item.charAt(0).toUpperCase() + t.item.slice(1)) + ". " + esc(t.material) + ".</span>" +
        t.wakes.map(function (w) { return '<span class="kpar-prize">' + (t.wakes.length > 1 ? "For " + esc(w.who) + ", " : "") + esc(w.name) + ": " + esc(w.text) + "</span>"; }).join("") +
        without(t.who.filter(function (x) { return may(x.k) && x.need; }).map(function (x) { return x.name; })) +
        t.who.filter(function (x) { return may(x.k) && !x.need; }).map(function (x) { return btn("trophy", solo ? "Take it" : "For " + esc(x.name), "kp-sm kp-main", ' data-id="' + esc(x.k) + '" data-n="' + esc(t.name) + '" aria-label="' + esc(t.name + " for " + x.name) + '"'); }).join(" ") + "</div>";
    }).join("") + "</div>";
  }
  function trophyHtml(a) {
    if (!a.trophy.length || NET.guest) return "";
    var l = trophyList(a); if (!l.length) return "";
    return relicsHtml(l, function () { return true; }, standing().length === 1) + '<p class="kpar-leave">' + btn("notrophy", a.took.length ? "Leave the rest" : "Leave them all", "kp-sm") + "</p>";
  }
  // ------------------------------------------------------------ the shop
  // Guests see it from what the host sent (theirRun), and the host carries out what they buy.
  var theirRun = null, shopSaid = "", shopTop = 0, shopFind = "", selling = ""; // selling: the item that's waiting for a second tap
  function purseOf(k) { return int(((NET.guest ? theirRun || {} : run().arena).purse || {})[k], 0, 99999); }
  // open between battles, trophies or not, but not with a battle left halfway
  function shopOpen() { if (NET.guest) return !!(theirRun && theirRun.shop); var r = run(); return !!r && !r.arena.over && !gone && !mine(); }
  // ---- a weapon's tags: the builder's Gear step shows what the hero really has in hand here, and sells tags for it.
  // The tags are kept in the bag (play-items.js), so they're gone with the run and never reach the sheet
  function gearNow() {
    var k = opened || lent && lent.key; if (!k || !HEROES[k]) return null;
    var h = HEROES[k], o = (h.off || {}).k;
    return { weapons: BAG.inHand(k), other: o === "shield" || o === "relic" ? BAG.offText(h.off) : "", shield: o === "shield", purse: purseOf(k), cost: TAG, open: shopOpen() };
  }
  // from the builder. A friend's goes to the host, and the builder is drawn again once the answer is in (tell)
  function retagNow(id, tags) {
    if (lent) { NET.arena({ op: "tags", key: lent.key, id: id, tags: tags }); return ""; }
    var no = opened ? retag(opened, id, tags) : ""; api.render(); return no;
  }
  function retag(k, id, tags) {
    var a = run().arena, r, cost; if (!shopOpen() || standing().indexOf(k) < 0 || !a.heroes[k].arms) return "Tags can't be changed now.";
    r = BAG.retag(k, id, tags); if (r.why) return r.why;
    cost = r.n * TAG; if (cost > purseOf(k)) return HEROES[k].name + " is " + many(cost - purseOf(k), "guilder") + " short.";
    a.purse[k] = purseOf(k) - cost; r.go(); return "";
  }
  function tell() { if (link().open && kit && kit.fresh) kit.fresh(); }
  // who this player buys for
  function buyers() { return !shopOpen() ? [] : NET.guest ? Object.keys(theirRun.heroes).filter(function (k) { return HEROES[k] && !theirRun.heroes[k].out && theirRun.heroes[k].by === NET.me; }) : yours(); }
  // what's on the shelf: the arena's items and three more, but nothing rare,
  // and nothing that needs an ally while there's one hero left. The cheapest first
  function shelf() {
    var alone = (NET.guest ? Object.keys((theirRun || {}).heroes || {}).filter(function (k) { return !theirRun.heroes[k].out; }) : run() ? standing() : []).length === 1;
    return ITEMS.filter(function (x) { return RARE.indexOf(x) < 0 && !(alone && TEAM.indexOf(x) >= 0); }).concat(Object.keys(EXTRA)).map(function (x) { var n = PRIZES[x] || EXTRA[x]; return { id: x, name: n, rar: BAG.rarity({ k: "use", of: n }), says: BAG.says(n), cost: COSTS[x] || ASKS }; }).filter(function (x) { return x.says; }).sort(function (a, b) { return a.cost - b.cost || a.name.localeCompare(b.name); });
  }
  function armIc(w) { return w.kinds.indexOf("Bow") >= 0 ? "bow-arrow" : w.tags.indexOf("Gun") >= 0 ? "musket" : w.ranged ? "thrown-daggers" : w.kinds.indexOf("Bladed") >= 0 ? "katana" : w.kinds.length ? "brass-knuckles" : "crossed-swords"; }
  function armsList() {
    return BAG.D.weapons.map(function (w) { return { id: "w:" + w.name, name: w.name, k: "weapon", cost: ARMS[w.size] || ARMS.Medium, rar: BAG.rarity({ k: "weapon", of: w.name }), says: BAG.armSays(w), ic: armIc(w) }; })
      .concat({ id: "w:Shield", name: "Shield", k: "shield", rar: BAG.rarity({ k: "shield", of: "Shield" }), cost: SHIELD, says: "Goes in your other hand: +1 Defense", ic: "shield" });
  }
  // how many heroes are in the run and standing, here or on a friend's screen, and the relics that are taken
  function crew() { return NET.guest ? Object.keys(theirRun.heroes).filter(function (k) { return HEROES[k] && !theirRun.heroes[k].out; }) : standing(); }
  // the relics this hero can buy: as with trophies, ones that help them in the arena's fights, and nobody has two of the same.
  // The ones they have stay on the list, and the ones waiting to be picked as trophies aren't for sale
  function relicList(k) {
    var ks = crew(), off = NET.guest ? (theirRun.trophies || []).map(function (t) { return t.name; }) : run().arena.trophy;
    ks.forEach(function (q) { if (q !== k) off = off.concat(HEROES[q].relic || [], BAG.packOf(q).items.map(function (it) { return it.of; })); });
    return BAG.relicsFor(k, ks.length).filter(function (r) { return r.has || off.indexOf(r.name) < 0; }).map(function (r) { return Object.assign(r, { id: "r:" + r.name, k: "relic", cost: r.great ? GREAT : RELIC, ic: "gems" }); }).sort(function (a, b) { return (b.has ? 1 : 0) - (a.has ? 1 : 0) || a.cost - b.cost || a.name.localeCompare(b.name); });
  }
  function wares(k, tab) { return tab === "arms" ? armsList() : tab === "relics" ? relicList(k) : shelf(); }
  // why this hero can't buy it, or ""
  function noBuy(k, x) { var short = x.cost - purseOf(k); return (x.k ? "" : BAG.unfit(k, x.name)) || (BAG.packOf(k).items.length >= BAG.most ? "Bag full" : short > 0 ? short + " short" : ""); }
  function buy(k, id) {
    var a = run().arena, x, no; if (!shopOpen() || standing().indexOf(k) < 0) return "The shop is shut.";
    x = wares(k, /^w:/.test(id) ? "arms" : /^r:/.test(id) ? "relics" : "use").filter(function (y) { return y.id === id; })[0];
    if (!x || x.has) return x ? HEROES[k].name + " has it already." : "That isn't for sale any more.";
    no = noBuy(k, x); if (no) return HEROES[k].name + " can't buy " + x.name + ": " + no.toLowerCase() + ".";
    if (x.k === "relic" ? !BAG.takeTrophy(k, x.name, standing().length) : !BAG.prize(k, x.name, x.k)) return HEROES[k].name + "'s bag has no room.";
    a.purse[k] = purseOf(k) - x.cost; api.saveSetup(); return "";
  }
  // ---- selling. The plain weapon and the armour they walked in with are on their sheet, not in the bag, so they can't be sold
  // what the shop pays for a thing in the bag, or 0 if it doesn't want it
  function worth(it) {
    var id = Object.keys(EXTRA).concat(ITEMS).filter(function (x) { return (PRIZES[x] || EXTRA[x]) === it.of; })[0], l = it.k === "weapon" ? BAG.D.weapons : it.k === "relic" ? BAG.D.relics : [], e = l.filter(function (x) { return x.name === it.of; })[0], full = 0;
    if (it.k === "use") full = !id ? 0 : RARE.indexOf(id) >= 0 ? RARECOST : COSTS[id] || ASKS;
    else if (it.k === "shield") full = SHIELD;
    else if (e) full = it.k === "relic" ? e.rating > 2 ? GREAT : RELIC : ARMS[e.size] || ARMS.Medium;
    return Math.floor(full * BACK);
  }
  // what a hero could sell: { id, name, pays, says, n: how many the same, use: where it's in use, xp: what comes back from its powers }
  function sellList(k) {
    var p = BAG.packOf(k), held = (HEROES[k].off || {}).id, out = [];
    p.items.forEach(function (it) {
      var pays = worth(it), nm = BAG.nameOf(it), same = it.k === "use" && out.filter(function (x) { return x.k === "use" && x.name === nm; })[0], on = p.on.indexOf(it.id) >= 0, w;
      if (!pays) return; if (same) { same.n++; return; }
      w = it.k === "weapon" && BAG.D.weapons.filter(function (x) { return x.name === it.of; })[0];
      out.push({ id: it.id, k: it.k, of: it.of, name: nm, pays: pays, n: 1, rar: BAG.rarity(it, k), xp: BAG.invested(k, it), use: it.k === "relic" ? on ? "Attuned" : "" : held === it.id ? "In the other hand" : on ? "In hand" : "",
        says: it.k === "use" ? BAG.says(it.of) : w ? BAG.armSays(Object.assign({}, w, { tags: it.tags || w.tags })) : it.k === "shield" ? "+1 Defense in your other hand" : BAG.relicSays(it.of) });
    });
    return out;
  }
  function sell(k, id) {
    var a = run().arena, it, pays, no; if (!shopOpen() || standing().indexOf(k) < 0) return "The shop is shut.";
    it = BAG.packOf(k).items.filter(function (x) { return x.id === id; })[0]; pays = it ? worth(it) : 0;
    if (!pays) return it ? "The shop doesn't want that." : "That's no longer in the bag.";
    no = BAG.sold(k, id); if (no) return no;
    a.purse[k] = purseOf(k) + pays; api.saveSetup(); return "";
  }
  function sellHtml(k) {
    var l = sellList(k);
    return l.length ? '<ul class="kpar-shelf">' + l.map(function (x) {
      var sure = selling === x.id;
      return '<li class="' + BAG.rarBox(x.rar).trim() + '"' + BAG.rarGlow(x.rar) + '><div><b class="kpr-name">' + (x.k === "use" ? BAG.icon(x.of) : ic(x.k === "shield" ? "shield" : x.k === "relic" ? "gems" : armIc(BAG.D.weapons.filter(function (w) { return w.name === x.of; })[0]))) + " " + esc(x.name) + "</b>" + BAG.rarWord(x.rar) + (x.n > 1 ? ' <span class="kp-pill">' + x.n + " in the bag</span>" : "") + (x.use ? ' <span class="kp-pill kp-good">' + x.use + "</span>" : "") + BAG.rarGems(x.rar) + "<p" + BAG.armLine(x) + ">" + esc(x.says) + ".</p>" + (x.xp ? "<p>The " + x.xp + " XP spent on its powers comes back.</p>" : "") + "</div>" +
        btn("sell", (sure ? "Sure?" : "Sell") + "<small>+" + x.pays + " " + ic("coins") + "</small>", sure ? "kpf-sure" : "", ' data-id="' + esc(x.id) + '" aria-label="' + esc((sure ? "Sell for good: " : "Sell ") + x.name + " for " + x.pays + " guilders") + '"') + "</li>";
    }).join("") + "</ul>" : '<p class="kpar-none">' + esc(HEROES[k].name) + " has nothing to sell yet. What they buy here or win at the gates can be sold.</p>";
  }
  function shopBtn(k, n) { return btn("shop", ic("coins") + " Shop · " + n, "kp-sm kpar-shopb", ' data-id="' + esc(k) + '" aria-label="' + esc((HEROES[k] || {}).name + ": shop, " + many(n, "guilder")) + '"'); }
  function shopHtml() {
    var ks = buyers(), k = UI.shop; if (!k) return "";
    if (ks.indexOf(k) < 0) { UI.shop = null; return ""; }
    var n = purseOf(k), p = BAG.packOf(k), its = p.items, tab = UI.shopTab || "use", h = HEROES[k], held = (h.off || {}).id, able = (h.offs || []).map(function (o) { return o.id; });
    var words = { use: "One-use items for " + h.name + ". Up to three go into a fight, and the rest wait in the bag.", arms: h.name + " has: " + BAG.gearSays(h) + " Some abilities need one kind of weapon, such as Bladed, so check before you change. In the other hand, a second weapon's tags count only if it's Paired. To change the tags of a weapon in hand, for " + TAG + " guilders each, open the Gear step where you spend XP.", relics: "Relics that can help " + h.name + " here. Each comes with one power awake, and you can awaken more with XP, in the bag. The first relic is free to attune to. Each one more costs 1 starting Flame.", sell: "The shop pays half its own price for anything " + h.name + " bought here or won at the gates. The plain weapon and the armour they walked in with aren't for sale." }[tab];
    // a weapon or a shield they've bought: into a hand, or out of it
    function grips(x) {
      var l = its.filter(function (it) { return it.k === x.k && it.of === x.name; }), on = l.filter(function (it) { return p.on.indexOf(it.id) >= 0; })[0], off = l.filter(function (it) { return it.id === held; })[0], free = l.filter(function (it) { return it !== on && it !== off; }), next = free.filter(function (it) { return able.indexOf(it.id) >= 0; })[0];
      function g(what, it, t) { return btn("hold", t, "kp-sm", ' data-id="' + esc(it.id) + '" data-v="' + what + '" aria-label="' + esc(t + ": " + x.name) + '"'); }
      if (!l.length) return "";
      return '<div class="kp-row">' + (on ? '<span class="kp-pill kp-good">In hand</span>' : "") + (off ? '<span class="kp-pill kp-good">In the other hand</span>' : "") + (x.k === "weapon" && !on && (free[0] || off) ? g("on", free[0] || off, "Wield") : "") + (next && !off ? g("hand", next, x.k === "shield" ? "Hold it" : "In the other hand") : "") + (on ? g("off", on, "Put away") : off ? g("empty", off, "Put away") : "") + "</div>";
    }
    return '<div class="kp-modal kp-tools kpar-shop" role="dialog" aria-modal="true" aria-label="The shop"><div class="kp-mbox"><div class="kpar-shoph"><h3>The shop</h3><b class="kpar-coin">' + ic("coins") + " " + many(n, "guilder") + "</b></div>" +
      (ks.length > 1 ? '<div class="kp-row" role="group" aria-label="Who is buying">' + ks.map(function (q) { return btn("shopfor", esc(HEROES[q].name) + " · " + purseOf(q), "kp-sm" + (q === k ? " kp-on" : ""), ' data-id="' + esc(q) + '" aria-pressed="' + (q === k) + '"'); }).join("") + "</div>" : "") +
      '<div class="kp-row" role="group" aria-label="What to look at">' + [["use", "One-use items"], ["arms", "Weapons"], ["relics", "Relics"], ["sell", "Sell"]].map(function (t) { return btn("shoptab", t[1], t[0] === tab ? "kp-on" : "", ' data-id="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '"'); }).join("") + "</div>" +
      '<p class="kp-hint"' + (tab === "arms" ? " data-gear" : "") + ">" + esc(words) + " Guilders are only good here, until the run ends.</p>" + (shopSaid ? '<p class="kpar-said" role="status">' + esc(shopSaid) + "</p>" : "") +
      (tab === "sell" ? sellHtml(k) : '<ul class="kpar-shelf">' + wares(k, tab).map(function (x) {
        var no = x.has ? "" : noBuy(k, x), has = x.k === "relic" ? 0 : its.filter(function (it) { return it.of === x.name && it.k === (x.k || "use"); }).length;
        return '<li class="' + (no ? "kpar-no" : "") + BAG.rarBox(x.rar) + '"' + BAG.rarGlow(x.rar) + '><div><b class="kpr-name">' + (x.k ? ic(x.ic) : BAG.icon(x.name)) + " " + esc(x.name) + "</b>" + BAG.rarWord(x.rar) + (has ? ' <span class="kp-pill kp-good">' + has + " in the bag</span>" : "") + (x.has ? BAG.rarGems(x.rar) : "") + '<p' + BAG.armLine(x) + ">" + esc(x.says) + ".</p>" + (x.wake ? "<p><b>" + esc(x.wake) + ".</b> " + esc(x.text) + "</p>" : "") + (x.k === "weapon" || x.k === "shield" ? grips(x) : "") + "</div>" + (x.has ? '<span class="kp-pill kp-good">' + (x.on ? "Attuned" : "In the bag") + "</span></li>" : '<button type="button" class="kp-btn' + (no ? "" : " kp-main") + '" data-arena="buy" data-id="' + esc(x.id) + '" aria-label="' + esc("Buy " + x.name + " for " + x.cost + " guilders" + (no ? ": " + no : "")) + '"' + (no || busy ? " disabled" : "") + ">" + ic("coins") + " " + x.cost + (no ? "<small>" + esc(no) + "</small>" : "") + "</button></li>");
      }).join("") + "</ul>") + '<div class="kp-row kp-toolend">' + btn("shopshut", "Done", "kp-main") + "</div></div></div>";
  }
  // drawn over the setup screen, and a friend's screen, each time either is
  function shopOver() {
    tell();
    var h = shopHtml(), bx, f; if (!h) return;
    (root.firstChild || root).insertAdjacentHTML("beforeend", h); bx = root.querySelector(".kpar-shop .kp-mbox"); bx.scrollTop = shopTop;
    bx.addEventListener("scroll", function () { shopTop = bx.scrollTop; });
    f = shopFind && bx.querySelector(shopFind); if (!f || f.disabled) f = bx.querySelector('[data-arena="shopshut"]'); f.focus({ preventScroll: true });
  }
  function shutShop() { var k = UI.shop; UI.shop = null; shopSaid = selling = ""; api.render(); again("shop", k); }
  window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && UI.shop) { ev.stopPropagation(); shutShop(); } }, true);

  var sure = false, took = "", lifted = false; // lifted: a gate has just been picked, so its bars go up
  function setupHtml() {
    var r = run(), a = r.arena, s = camp.scene();
    if (gone) return '<h3>2. The arena</h3><div class="kpc kpar"><h2 class="kpc-title">This run has ended</h2><p>It was ended in another window, or a new one was started there. This window can\'t go on with it.</p><div class="kp-row kpc-nav">' + btn("leave", "Leave the arena") + "</div></div>";
    if (a.over) return '<h3>2. The arena</h3><div class="kpc kpar"><h2 class="kpc-title">' + (a.blood === "spared" ? "Released from the arena" : a.won ? "You won the Ring of Power" : "The run is over") + '</h2><p>' + (a.blood === "spared" ? "You drew a drop of Solomon David\'s blood, and he kept his word. After <b>" + many(a.n, "battle") + "</b> won, you walk out of the arena with a minor sentence " + (keys().length > 1 ? "each" : "to serve") + ".</p>" + sentencesHtml() + "<p>The run counts as won." : a.won ? (a.blood === "beat" ? "You refused Solomon David\'s mercy and beat him at his full strength. <b>" : "Somebody drew a drop of Solomon David\'s blood. <b>") + many(a.n, "battle") + "</b> won before and after it." : a.blood === "refused" ? "The party won <b>" + many(a.n, "battle") + "</b> and drew a drop of Solomon David\'s blood. They refused his mercy, and he crushed them." : a.n === FINAL ? "The party won <b>" + many(a.n, "battle") + "</b> and fell to Solomon David in the Ring of Power." : a.n ? "The party won <b>" + many(a.n, "battle") + "</b> and fell in round " + roundOf(a.n) + "." : "The party fell in its first battle.") + "</p>" + status() + keepHtml() + undoHtml() + (dropping ? '<p class="kpf-warn" role="alert">⚠ What ' + esc(unsaved().map(nameOf).join(" and ")) + " gained isn't saved to the original. Press again to leave it behind.</p>" : "") + bestHtml(10) + '<div class="kp-row kpc-nav">' + btn("leave", "Leave the arena") + "</div></div>";
    var p = party(), fb = s && a.wave === a.n && s.fb, some = yours().some(function (k) { return toPick(k).length; }), trophies = trophyHtml(a), up = lifted; lifted = false;
    var more = keepHtml() + undoHtml() + friendsHtml(), fewer = p.n < keys().length ? "Fewer foes come for a smaller party" + (p.n === 1 ? ", and a hero alone fights as a Lone Hero" : "") + "." : "";
    return '<h3>2. The arena</h3><div class="kpc kpar kpar-run"><div class="kpar-in"><header class="kpar-head"><div class="kpar-at"><div><h2 class="kpc-title">' + esc(at(a)) + "</h2>" + (a.classic ? '<span class="kpar-tag">Classic Arena</span>' : "") + "</div>" +
      (a.last || fewer ? '<p class="kpar-last" role="status">' + (a.last ? esc(lastWords(a.last)) + " " : "") + fewer + "</p>" : "") + (took ? '<p class="kpar-last" role="status">' + esc(took) + "</p>" : "") + "</div>" + track(a) +
      '<div class="kpar-do">' + (shopOpen() && yours().length ? btn("shop", ic("coins") + " Shop", "kp-sm kpar-shopb", ' data-id="' + esc(yours()[0]) + '"') : "") + (some ? btn("auto", "Spend it all for me", "kp-sm", ' title="The computer buys more of what each hero already knows."') : "") + btn("leave", "Leave for now", "kp-sm") + btn("quit", sure ? "End this run for good?" : "End the run", "kp-sm" + (sure ? " kpf-sure" : "")) + "</div></header>" + status() +
      (a.won && a.last && a.last.ring ? '<div class="kpar-wish"><div><b>You\'ve won.</b><p>You refused Solomon David\'s mercy and beat him at his full strength. Nobody has done that before. Stop here with the win, or fight on for as long as you last. The win counts either way.</p></div>' + btn("finish", "Stop here, victorious", "kp-main") + "</div>" : "") +
      '<div class="kpar-main' + (keys().length < 2 ? " kpar-lone" : "") + '">' + heroesHtml() + '<div class="kpar-side">' +
      (ringNow(a) && !trophies ? '<p class="kpar-ringp">Solomon David steps down onto the sand. He holds back, as he does with every challenger, and hurting him at all is hard. Beat him in a clash of wills to break his focus, then hit him before it returns. <b>Draw one drop of his blood</b> and he stops the fight to make you an offer.</p>' : "") +
      (!trophies && doomShown(a) ? doomHtml(a.doom) : "") +
      (trophies || (fb ? gatesHtml(a.gates.length ? gateList(a) : [{ names: FIGHTS.names(fb.foes) }], a.gate, a.votes, a.vote, mine() || a.vote ? "" : voting() ? "vote" : "gate", NET.HOST, voting(), { floor: a.floor, shift: shiftOf(a), boss: step(a.n) === ROUND && !ringNow(a), up: up }) + (voting() ? "<p>" + btn("count", "Count the votes now", "kp-sm") + "</p>" : "") : busy ? "" : "<p>" + btn("retry", "Go on", "kp-main") + "</p>")) +
      "</div></div>" + (more ? '<div class="kpar-more">' + more + "</div>" : "") + "</div></div>";
  }
  function mine() { var f = api.saved(); return !!(f && f.camp && f.camp.id === ID); }
  function goHtml() {
    var a = run().arena;
    if (gone) return "";
    if (a.over) return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="new">New run</button>';
    if (mine()) return '<button type="button" class="kp-btn kp-main" data-campgo data-cmd="resume">Back to the battle</button>';
    if (a.trophy.length || voting()) return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="wait" disabled>' + (a.trophy.length ? "Trophies first" : "Waiting for the votes") + "</button>";
    return '<button type="button" class="kp-btn kp-main" data-cmd="start"' + (busy || a.wave !== a.n || !standing().length ? " disabled" : "") + ">" + (ringNow(a) ? "Face Solomon David" : step(a.n) === ROUND ? "Face the boss" : "Open the gate") + (notReady().length ? " anyway" : "") + "</button>";
  }
  // what he asks of those he lets go: words only, nothing in the rules
  var SENTENCES = ["sweep the sand of the Ring of Power for forty days", "copy out the Law of Kings a hundred times, by hand", "carry water to the crowd for one season", "teach the children of Rayuba to fall without getting hurt", "polish every gold step of the Celestial Hall", "keep silent for a year and a day about how you did it", "mend the nets of the lake villages until winter", "stand at the arena gate and talk the next challengers out of it"];
  function sentencesHtml() {
    var at = run().arena.at || 0;
    return '<ul class="kpar-sentence">' + keys().map(function (k, i) { return "<li><b>" + esc(nameOf(k)) + "</b> will " + SENTENCES[(at + i) % SENTENCES.length] + ".</li>"; }).join("") + "</ul>";
  }
  function overHtml(how, small) { var l = run() && run().arena.last; return (how === "win" && !small && l && l.coin ? '<p class="kpar-paid">' + ic("coins") + " " + esc(coinWords(l)) + "</p>" : "") + '<button type="button" class="kp-btn kp-main' + (small ? " kp-sm" : "") + '" data-cmd="setup">' + (how !== "win" ? "The run is over" : run() && run().arena.over ? "Hear your sentence" : "Rest and go on") + "</button>"; }
  // the party step during a run: who plays them, and their bags
  function partyHtml() {
    return '<h3>1. Your party</h3><p class="kp-hint">These are copies for the arena. Your own characters stay as they were until you choose to save a copy\'s gains to them.</p><div class="kp-heroes">' + keys().filter(function (k) { return HEROES[k]; }).map(function (k) {
      var h = HEROES[k], v = UI.setup.party[k] || "ai";
      return '<div class="kp-hero"><div><b>' + esc(h.name) + "</b>, " + esc(h.title) + ' <span class="kp-pill">Tier ' + ROMAN[h.T] + "</span>" + (wounds(k) ? ' <span class="kp-wound">' + (wounds(k) >= 4 ? "4 Wounds: out of the run" : many(wounds(k), "Wound")) + "</span>" : "") + "<br>" + barHtml(k) + '<p class="kp-hint">' + esc(h.disc) + " · " + esc(h.path) + " Path · " + esc(h.gear) + "</p><p>" + BAG.pill(k) + "</p>" + "</div>" +
        '<div class="kp-seg">' + [["me", NET.host && v === "me" && NET.seat(k) !== NET.me ? NET.name(NET.seat(k)) : "You"], ["ai", "AI"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + (v === o[0] ? " kp-on" : "") + '" data-party="' + esc(k) + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>"; }).join("") + "</div></div>";
    }).join("") + "</div>";
  }
  function lobby() {
    var r = run(), a = r.arena, hs = {}, fs = {}, ts = a.over || !a.trophy.length ? [] : trophyList(a);
    if (!a.over) { keys().forEach(function (k) { hs[k] = { out: wounds(k) >= 4, pick: toPick(k), by: theirs(k) }; }); friends().forEach(function (p) { fs[p] = does(p); }); }
    var on = !a.over && a.wave === a.n && !climbing();
    return { arena: { trophies: ts, solo: standing().length === 1, heroes: hs, friends: fs, music: tune(null), gates: on ? gateList(a) : [], gate: a.gate, floor: a.floor, shift: shiftOf(a), boss: step(a.n) === ROUND && !ringNow(a), votes: a.votes, vote: a.vote, voting: on && voting(), doom: on && doomShown(a) ? a.doom : -1, purse: a.purse || {}, shop: shopOpen() }, ways: [], check: null, map: null, room: "", said: "", bag: [], find: "", name: r.name, at: a.over ? "The run is over" : at(a), title: a.over ? a.won ? "You won the Ring of Power" : "The run is over" : at(a), text: a.over ? many(a.n, "battle") + " won." : a.last ? lastWords(a.last) + (a.trophy.length ? " Every hero takes a trophy." : "") : "Fight your way to Solomon David.", fight: !a.over && a.wave === a.n, tier: false };
  }
  // for the title screen: how the run stands, or the best there's been
  function note() {
    var r = camp.runOf(ID), l = records()[0];
    return r && r.arena && !r.arena.over ? (r.arena.classic ? "Classic. " : "") + at(r.arena) : l ? "Best: " + many(int(l.n, 0, 9999), "battle") + " won" + (l.won === true ? ", and Solomon\'s blood" : "") : "Five rounds, then Solomon David";
  }

  // a hero takes one. Returns whether they did
  function trophy(k, n) {
    var a = run().arena, how, say; if (a.trophy.indexOf(n) < 0 || takers(a, n)[k] !== false) return false;
    how = BAG.takeTrophy(k, n, standing().length); if (!how) return false;
    say = HEROES[k].name + (how === "on" ? " takes " + n + " and attunes to it." : " takes " + n + ". It's in the bag: attuning to a second relic costs 1 starting Flame.");
    took = a.took.length && took ? took + " " + say : say;
    a.trophy = a.trophy.filter(function (x) { return x !== n; }); a.took.push(k);
    if (standing().length === 1) a.trophy = [];
    if (a.trophy.length) trophyList(a); else a.took = [];
    api.saveSetup(); return true;
  }

  // ------------------------------------------------------------ what the buttons do
  function open() {
    if (NET.guest) return;
    var r = camp.runOf(ID);
    sure = dropping = false; look = undoing = wrong = "";
    if (r && r.arena && Object.keys(r.arena.heroes).length) { if (!run()) camp.enter(ID); UI.arenaPick = false; toSetup("fight"); if (!run().arena.over) climb(); }
    else { camp.leave(); UI.arenaPick = true; toSetup("board"); }
  }
  // "board" is the one screen of the "One board" look (play-setup.js); in the others it means the party step
  function toSetup(tab) { UI.screen = "setup"; UI.modal = null; if (api.tab) api.tab(tab); api.render(); }
  function forget() { var old = gone; if (!old && mine()) api.dropFight(); camp.leave(); if (!old) api.dropCamp(ID); gone = false; regear(); }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-arena]"), what = b && b.dataset.arena, was = sure, drop = dropping, un = undoing; if (!b || b.disabled) { if (sure && !b) sure = false; return; }
    sure = dropping = false; undoing = ""; if (what !== "sell") selling = ""; if (what !== "gate" && what !== "trophy") took = "";
    if (what === "open") open();
    else if (busy) return;
    else if (what === "shop" || what === "shopfor") { UI.shop = b.dataset.id; shopSaid = ""; if (what === "shop") shopTop = 0; shopFind = what === "shop" ? "" : '[data-arena="shopfor"][data-id="' + UI.shop + '"]'; api.render(); }
    else if (what === "shoptab") { UI.shopTab = b.dataset.id; shopSaid = ""; shopTop = 0; shopFind = '[data-arena="shoptab"][data-id="' + UI.shopTab + '"]'; api.render(); }
    else if (what === "hold") {
      var v = b.dataset.v, m = { op: v === "empty" ? "hand" : v, k: UI.shop, id: v === "empty" ? "none" : b.dataset.id };
      shopFind = '[data-arena="hold"][data-id="' + b.dataset.id + '"]';
      if (NET.guest) NET.bag(m); else { shopSaid = BAG.op(m); api.render(); }
    }
    else if (what === "shopshut") shutShop();
    else if (what === "buy") {
      shopFind = '[data-arena="buy"][data-id="' + b.dataset.id.replace(/["\\]/g, "\\$&") + '"]';
      if (NET.guest) NET.arena({ op: "buy", key: UI.shop, item: b.dataset.id });
      else { shopSaid = buy(UI.shop, b.dataset.id); api.render(); }
    }
    else if (what === "sell") {
      // one-use items go at a tap, and anything else asks first
      var sid = b.dataset.id, sx = sellList(UI.shop).filter(function (x) { return x.id === sid; })[0], ask = !!sx && sx.k !== "use" && selling !== sid;
      shopFind = '[data-arena="sell"][data-id="' + sid + '"]'; selling = ask ? sid : "";
      if (ask) { shopSaid = ""; api.render(); } else if (NET.guest) NET.arena({ op: "sell", key: UI.shop, item: sid });
      else { shopSaid = sell(UI.shop, sid) || (sx ? "Sold: " + sx.name + ", for " + sx.pays + " guilders." : ""); sx = sx && sellList(UI.shop).filter(function (x) { return x.name === sx.name; })[0]; shopFind = sx ? '[data-arena="sell"][data-id="' + sx.id + '"]' : '[data-arena="shoptab"][data-id="sell"]'; api.render(); }
    }
    else if (what === "mine") NET.arena({ op: "get", key: b.dataset.id });
    else if (what === "trophy" && NET.guest) NET.arena({ op: "trophy", key: b.dataset.id, name: b.dataset.n });
    else if (what === "vote" && NET.guest) NET.arena({ op: "vote", i: +b.dataset.id });
    else if (what === "ready" || what === "unready") NET.arena({ op: "ready", on: what === "ready" });
    else if (NET.guest) return;
    else if (what === "mode") { UI.setup.arenaClassic = !!b.dataset.id; wrong = ""; unchecked = false; api.saveSetup(); api.render(); again("mode", b.dataset.id); }
    else if (what === "recheck") { unchecked = false; wrong = ""; api.render(); }
    else if (what === "make") make("", draft ? draft.tab : "");
    else if (what === "mend") make(b.dataset.id, b.dataset.tab);
    else if (what === "who") { toSetup("board"); var w = root.querySelector(".kp-hero .kpar-bad ul, .ks-fix ul"); if (w) { w.scrollIntoView({ block: "center" }); if (w.querySelector("button")) w.querySelector("button").focus({ preventScroll: true }); } }
    else if (what === "start") start();
    else if (what === "gate") { lifted = run().arena.gate !== +b.dataset.id; pick(+b.dataset.id); api.render(); again("gate", b.dataset.id); }
    else if (what === "vote") { vote(NET.HOST, +b.dataset.id); api.render(); again("vote", b.dataset.id); }
    else if (what === "count") { count(); api.saveSetup(); api.render(); }
    else if (what === "trophy") { trophy(b.dataset.id, b.dataset.n); api.render(); }
    else if (what === "notrophy") { run().arena.trophy = []; run().arena.took = []; api.saveSetup(); api.render(); }
    else if (what === "finish") { end(); api.saveSetup(); api.render(); }
    else if (what === "cancel") { UI.arenaPick = false; api.render(); }
    else if (what === "spend") spend(b.dataset.id);
    else if (what === "auto") spendFor(yours());
    else if (what === "retry") { if (climbing()) climb(); else { ready(); api.saveSetup(); api.render(); } }
    else if (what === "look") { look = look === b.dataset.id ? "" : b.dataset.id; api.render(); again("look", b.dataset.id); }
    else if (what === "keep") saveBack(b.dataset.id);
    else if (what === "undo") {
      if (un !== b.dataset.id && undoLoses(b.dataset.id)) { undoing = b.dataset.id; api.render(); again("undo", b.dataset.id); } else putBack(b.dataset.id);
    }
    else if ((what === "new" || what === "leave") && !drop && !gone && run() && run().arena.over && unsaved().length) { dropping = true; api.render(); again(what); }
    else if (what === "leave") { if (run() && (gone || run().arena.over)) forget(); else camp.leave(); UI.arenaPick = false; UI.screen = api.APP ? "title" : "setup"; api.render(); }
    else if (what === "new") { forget(); UI.arenaPick = true; toSetup("board"); }
    else if (what === "quit") {
      if (!was) { sure = true; api.render(); var q = root.querySelector('[data-arena="quit"]'); if (q) q.focus({ preventScroll: true }); return; }
      if (mine()) api.dropFight(); end(); api.saveSetup(); api.render();
    }
  });

  return { draw: function (f) { return floorMap(f, 0); }, floor: function (i, n) { return floorMap(FLOORS[i], n || 0); }, floors: FLOORS, shiftOf: shiftOf, greatOdds: greatOdds, run: run, tune: tune, clean: clean, register: register, over: over, begin: begin, doomRoll: doomRoll, climb: climb, picking: picking, introHtml: introHtml, introGo: introGo, setupHtml: setupHtml, goHtml: goHtml, overHtml: overHtml, partyHtml: partyHtml, lobby: lobby, note: note, open: open, start: start, modeHtml: modeHtml, legalHtml: legalHtml, lookOver: lookOver, looked: looked, stale: stale, gains: gains, saveBack: saveBack, putBack: putBack, spendFor: spendFor, standing: standing, wave: wave, ready: ready, budget: budget, busy: function () { return busy; },
    fromFriend: fromFriend, fromHost: fromHost, cut: cut, guestHero: guestHero, guestReady: guestReady,
    shopOver: shopOver, shelf: shelf, wares: wares, buy: buy, sell: sell, sellList: sellList, retag: retag, coins: coins, purseOf: purseOf,
    pick: pick, trophy: trophy, vote: vote, count: count, voting: voting, ringNow: ringNow,
    // one of its heroes, as friends' browsers need it
    snapOf: function (k) { var r = run(); return r && r.arena.heroes[k] ? r.arena.heroes[k].snap : null; }, isKey: function (k) { return KEY.test(k); } };
};
