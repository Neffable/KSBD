/* Character creator for the KSBD draft rules (rules/creator.md).
   All options come from the JSON block that hooks/creator_data.py builds out
   of the rules pages. No network, no libraries: the build is saved in this
   browser's localStorage and can be exported or imported as a JSON file. */
(function () {
  "use strict";
  var ICON = window.KSBDIcon; // their icon in play mode (hero-icon.js)

  var root = document.getElementById("ksbd-creator");
  var blob = document.getElementById("ksbd-creator-data");
  if (!root || !blob) return;
  // the fight app has this creator too (overrides/creator-app.html), from where the rules pages are elsewhere
  var APP = root.hasAttribute("data-app"), RULES = root.getAttribute("data-rules") || "../";
  // The arena (play-arena.js) opens this page in a frame to level its own copies of the heroes.
  // Then nothing here is read from or saved to this browser's characters: see "the arena" below.
  var ARENA = null;
  try { if (/[?&]arena\b/.test(location.search) && window.parent !== window) ARENA = window.parent.KSBDArenaLink || null; } catch (e) { /* someone else's frame */ }
  var D = JSON.parse(blob.textContent);
  var STORE = "ksbd-creator-v1";
  var HANDS = [["empty", "Empty", "Use items for free"], ["shield", "A shield", "+1 Defense"], ["weapon", "A second weapon", "Adds its tags if Paired"], ["relic", "A held relic", "Its powers work"]];
  var KINDS = ["Bladed", "Unarmed", "Bow"]; // weapon kinds, the free attack tags (equipment.md#attack-tags)
  var ROMAN = ["", "I", "II", "III", "IV", "V"];
  // the Halo a Discipline's Halo active turns on at: 3, unless its text names another level
  function haloAt(d) { var m = /At Halo (\d+) or higher/.exec(d.halo.text); return m ? +m[1] : 3; }
  var TIER_NAMES = ["", "Heroic", "Haloed", "Flame-bodied", "Golden", "Demigod"];
  var SLOT_TYPES = { Active: 1, Gambit: 1 };  // interrupts are an action type everyone has: no slot
  var LOADOUT_MAX = 6;
  var MERIT_BASE = 3;
  var ACTION_TOP = 5, ACTION_FREE_TOP = 3; // free dots stop at 3; the 4th and 5th are bought
  var ACTION_COST = 3, SPEC_COST = 2, MERIT_COST = 3, TALENT_COST = 2, MASTERY_COST = 6; // XP prices past the free dots, specialties and Merit points; talents are never free
  // a bought Attribute dot costs 2 XP times the rating it brings you to (trees.md); free dots stop at 4
  var ATTR_COST = 2, ATTR_OLD_COST = 6, ATTR_FREE_TOP = 4, ATTR_GROUP_DOTS = 6;
  var ATTR_TOP = 5; // highest Attribute rating
  var A = D.art, WORDS_TREE = "Words of the Art";
  // Builds saved while the Art had trees: each old colour tree becomes that colour's Words (see migrateArtTrees).
  var OLD_ART = {
    "White Art: Division": ["White", ["Space", "Cut", "Turn", "Self", "Bind", "Open", "Sight", "Shape", "Time", "Unmake"]],
    "Red Art: Dominion": ["Red", ["Stone", "Cut", "Shape", "Paper", "Bind", "Turn", "Steel", "Open", "Air", "Unmake"]],
    "Red-White Art: Bodies and Minds": ["Red-White", ["Flesh", "Cut", "Bind", "Mind", "Shape", "Turn", "Heart", "Open", "Soul", "Unmake"]]
  };

  // ------------------------------------------------------------ lookups
  function byName(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }
  function path(s) { return byName(D.paths, s.path); }
  function pathBlock(p) { return p === "Art" && S.origin === "Angel" ? "Angels can't use the Art." : ""; }
  function origin(s) { return byName(D.origins, s.origin); }
  function disc(s) { return byName(D.disciplines, s.discipline); }
  // Where Styles Meet (where-styles-meet.md) holds the abilities that need two styles. It's kept like a tree, but has no Form, capstone or picture.
  var MEET = D.meet;
  function tree(name) { return name === MEET.name ? MEET : byName(D.trees, name); }
  function discsFor(p) { return D.disciplines.filter(function (d) { return d.path === p; }); }

  // ------------------------------------------------------------ state
  var OWN = "own"; // S.people for a home-made species (S.species)
  function blank() {
    var acts = {}, attrs = {};
    D.actions.forEach(function (a) { acts[a.name] = 0; });
    D.attributes.forEach(function (a) { attrs[a.name] = 1; });
    var first = discsFor(D.paths[0].name)[0];
    return {
      v: 1, tab: "origin",
      pid: "", // which entry in play mode's list is theirs (see playId)
      name: "", player: "", tier: 1, xpEarned: null,
      xpGot: [], born: 0, // XP from play mode already added, and when this character was started (see takeXp)
      origin: D.origins[0].name, people: "", species: { name: "", job: "" },
      path: D.paths[0].name, discipline: first.name,
      abilities: {}, lost: [], mastery: "", masteries: [], // the free one from rung 4, and the ones bought at Tier V
      nodes: {}, form: "", gave: {}, gaveNote: {}, // what Twenty Five Purities has cost, by the eye that took it (takers)
      clan: "", formGift: "", // their hidden clan, in the Shadow Arts, and a Form they keep for free (see fromSaved)
      artOpen: false, words: [], deep: [], workings: [], arts: [], artNote: false, artRefund: false, whole: 1, gift: [], // arts: abilities of a subject's own art, and crossings, by name
      implement: "", artRoads: {}, // what they cast through, and where each colour that isn't theirs came from (see roadCost)
      lineage: "", lineageNode: "",
      circle: 1, newCircle: false, // Five Elements as a circle, and whether to say so (see newCircle)
      web: 1, newWeb: false, // the Shadow Arts as a web, and whether to say so (see newWeb)
      roads: 1, newRoads: false, // Pilgrim Fist as roads that split, and whether to say so (see newRoads)
      sea: 1, newSea: false, // Crashing Wave as currents, and whether to say so (see newSea)
      point: 2, newPoint: false, // Ki Rata as a point (2: with 30 abilities), and whether to say so (see newPoint)
      wings: 1, newWings: false, // Krayu Mat as a way out, and whether to say so (see newWings)
      fire: 2, newFire: false, // Demon Flips the Cart as one climbing fire (2: with 31 abilities), and whether to say so (see newFire)
      wall: 2, newWall: false, // Head of John as a cracking wall (2: with 31 abilities), and whether to say so (see newWall)
      heart: 2, newHeart: false, // Murderous Blade as a heart (2: with 31 abilities), and whether to say so (see newHeart)
      moon: 1, newMoon: false, // Howl of the Cursed as a moon, and whether to say so (see newMoon)
      rain: 1, newRain: false, // Sword Souls as a rain of swords, and whether to say so (see newRain)
      spiral: 1, newSpiral: false, // Vertigo Bullet as a spiral, and whether to say so (see newSpiral)
      flake: 1, newFlake: false, // Flying Snow as a snowflake, and whether to say so (see newFlake)
      eyes: 1, newEyes: false, // Twenty Five Purities as eyes within eyes, and whether to say so (see newEyes)
      cuts: 2, // the Art of Cutting as crossing cuts (see newCuts)
      swings: 3, newSwings: false, oldSwings: false, // Sword Law as six swings (1 was four), whether to say so, and whether they learned it when steps went straight ahead (see newSwings)
      plant: 1, newPlant: false, // Medicine Palm as one plant, and whether to say so (see newPlant)
      bow: 1, newBow: false, // Shivering Arrow as a bow, and whether to say so (see newBow)
      eight: 1, newEight: false, // Rider of the Endless Path as a road like an 8, and whether to say so (see newEight)
      chains: 1, oldFist: false, // Fierce Horse Soul as three chains, and whether they opened the Fist the old way (see newChains)
      shard: 2, newShard: false, // Diamond Soul as one stone (2: with 32 abilities), and whether to say so (see newShard)
      palms: 3, newPalms: false, // Empty Palms as an open hand, and whether to say so (see newPalms)
      stairs: 2, newStairs: false, // Leisure Kicks as a staircase, and whether to say so (see newStairs)
      oak: 1, newOak: false, // Pattram Sword Hand as an oak, and whether to say so (see newOak)
      rings: 1, touch: 1, newRings: false, // Pankrash as rings, and whether to say so (see newRings)
      attributes: attrs, perks: 1, respread: false, // Attributes give perks, and whether their dots can still be moved for free (see fromSaved)
      flameCost: 1, flameOld: [], // styles learned before a Form cost more for a soul far from its flame (see flameXp)
      attrCost: 1, attrOld: {}, attrPlaced: null, // the ratings bought when every dot cost 6 XP, and which dots were free (see freeDots)
      specialties: [],
      actions: acts, ideals: ["", "", ""], burdens: [], newIdeals: false, oldFated: false, merits: {}, meritNotes: "", meritStory: 0,
      weapon: { name: "", size: "Medium", ranged: false, tags: [], kinds: [], relic: false }, hand: noHand(),
      armour: "None", armourTag: "", relicArmour: false, relicName: "", relicsOther: 0,
      relic: { sample: "", material: "", powers: [], custom: [], held: false },
      key: { has: false, name: "", voices: "", domain: "" },
      loadout: [], notes: "", override: false,
      portrait: "", appearance: "", background: "", model: "", icon: "", adv: null, play: null
    };
  }

  // A saved build over a blank one. Builds saved before Attributes existed keep
  // the baseline of 2 in each (normalize fills it in), not a new character's 1.
  function fromSaved(s) {
    // Until January 2027 Krayu Mat had a longer name, and a build names its styles in several places
    var was = "Krayu Mat and Aguray Mat", text = JSON.stringify(s);
    if (text.indexOf(was) >= 0) s = JSON.parse(text.split(was).join(KRAYU));
    var b = Object.assign(blank(), { attributes: {} }, s);
    // Until January 2027 a character had three Convictions, a Creed and a Nature (or the Fated). What they believed
    // in is now the first draft of their Ideals, and the rest is gone from the rules
    if (!Array.isArray(s.ideals)) {
      if (Array.isArray(s.convictions)) b.ideals = s.convictions.slice(0, 3);
      b.newIdeals = b.ideals.some(function (t) { return String(t || "").trim(); });
      b.oldFated = !!s.fated;
    }
    ["convictions", "creed", "fated", "destiny", "heirloom"].forEach(function (k) { delete b[k]; });
    delete b.order; // until January 2027 an angel picked one
    delete b.consumables; // until January 2027 a new character picked three one-use items
    if (!/^[a-z0-9-]{1,200}$/.test(b.pid)) b.pid = "";
    // Until 29 December 2026 each Attribute dot moved a number. Now they give perks, so a character made before
    // may move theirs once for free, and keeps the Merit points Presence gave them.
    if (s.perks !== 1) {
      b.perks = 1; b.respread = !!s.attributes;
      var pres = Math.max(0, +((s.attributes || {}).Presence || 2) - 2), mer = Object.keys(b.merits || {}).reduce(function (n, k) { return n + (+b.merits[k] || 0); }, 0);
      b.meritStory = (+b.meritStory || 0) + Math.max(0, Math.min(pres, mer - 3 - (+b.meritStory || 0)));
    }
    // Until 31 December 2026 every bought dot cost 6 XP. Nobody pays more than that for a dot they already had.
    if (s.attrCost !== 1) { b.attrCost = 1; b.attrOld = Object.assign({}, s.attributes); b.attrPlaced = null; }
    // Until 31 December 2026 a style's own flame cost some peoples XP on every ability, or nothing. Whoever knew a Form by then pays nothing more for it.
    if (s.flameCost !== 1) { b.flameCost = 1; b.flameOld = Object.keys(s.nodes || {}).filter(function (t) { return Array.isArray(s.nodes[t]) && s.nodes[t].indexOf("root") >= 0; }); }
    if (!isObj(s.artRoads)) { b.artRoads = {}; b.oldVatra = true; } // a vatra from before the roads keeps what they paid (see normalize)
    if (s.whole !== 1) b.whole = 0; // and a sorcerer from when PERISH was Cut + Flesh keeps what they had (wholeWords)
    if (!isObj(s.hand)) b.hand = null; // saved before the other hand held things (see normalizeHand)
    if (s.circle !== 1) b.circle = 0; // the same for Five Elements (see newCircle)
    if (s.web !== 1) b.web = 0; // the same for the Shadow Arts, a little later that day (see newWeb)
    if (s.roads !== 1) b.roads = 0; // saved before 30 December 2026: normalize() lets a pilgrim choose their road again
    if (s.sea !== 1) b.sea = 0; // and a beggar of the Crashing Wave theirs (newSea)
    if (s.point !== 2) b.point = 0; // and a Ki Rata fighter theirs (newPoint)
    if (s.wings !== 1) b.wings = 0; // and an angel of Krayu Mat theirs (newWings)
    if (s.fire !== 2) b.fire = 0; // and a Demon Flips the Cart theirs (newFire)
    if (s.wall !== 2) b.wall = 0; // and a Head of John theirs (newWall)
    if (s.heart !== 2) b.heart = 0; // and whoever carries a Murderous Blade theirs (newHeart)
    if (s.moon !== 1) b.moon = 0; // and a beast theirs (newMoon)
    if (s.rain !== 1) b.rain = 0; // and a sword soul theirs (newRain)
    if (s.spiral !== 1) b.spiral = 0; // and a gunfighter theirs (newSpiral)
    if (s.flake !== 1) b.flake = 0; // and a dancer of Flying Snow theirs (newFlake)
    if (s.eyes !== 1) b.eyes = 0; // and a reader of the Purities theirs (newEyes)
    if (s.cuts !== 2) b.cuts = 0; // and a student of Cutting theirs (newCuts)
    if (!s.swings) b.swings = 0; // and a Sword Law fighter theirs (newSwings)
    if (s.plant !== 1) b.plant = 0; // and a doctor theirs (newPlant)
    if (s.bow !== 1) b.bow = 0; // and an archer theirs (newBow)
    if (s.eight !== 1) b.eight = 0; // and a rider theirs (newEight)
    if (s.chains !== 1) b.chains = 0; // a hunter keeps everything (newChains)
    if (s.shard !== 2) b.shard = 0; // and a Diamond Soul theirs (newShard)
    if (s.palms !== 3) b.palms = s.palms === 2 ? 2 : 0; // and an Empty Palms student theirs (newPalms)
    if (s.stairs !== 2) b.stairs = 0; // and a Leisure Kicks fighter theirs (newStairs)
    if (s.oak !== 1) b.oak = 0; // and a Pattram killer theirs (newOak)
    if (s.rings !== 1) b.rings = 0; // and a Pankrash fighter theirs (newRings, newTouch)
    if (s.touch !== 1) b.touch = 0;
    // (people is a Servant's species, by its old name: "" or a species that's gone gets the first, OWN is their own)
    // Until December 2026 a Hunter's Shadow School was their clan and came with the Shadow Arts' Form.
    // One who had it keeps it free, in the clan their sheet showed.
    if (s.formGift === undefined && s.discipline === "The Hunter" && s.nodes && (s.nodes["The Shadow Arts"] || []).indexOf("root") >= 0) {
      b.formGift = "The Shadow Arts";
      if (["Moth", "Panther", "Wasp", "Scorpion", "Toad", "Wolf"].indexOf(b.clan) < 0) b.clan = "Panther";
    }
    return b;
  }

  var BURDEN_MAX = 3;
  var WEIGHTS = ["None", "Light", "Heavy"], PILGRIM = "Pilgrim Fist", PURITIES = "Twenty Five Purities Path", PANKRASH = "Pankrash Circle Fighting", SHADOW = "The Shadow Arts", FIVE = "Five Elements Internal Technique", KIRATA = "Ki Rata", HOWL = "Howl of the Cursed", CARTS = "Demon Flips the Cart", JOHN = "Head of John", BLADE = "Murderous Blade", KRAYU = "Krayu Mat", VERTIGO = "Vertigo Bullet", CRASHING = "Invincible Heavy Crashing Wave", SNOW = "Flying Snow", LAW = "Sword Law", CUTTING = "The Art of Cutting", ARROW = "Shivering Arrow", RIDERS = "Rider of the Endless Path", HUNT = "Fierce Horse Soul", FIST = "Evil-Quelling Fist", SWORDS = "Sword Souls", PATTRAM = "Pattram Sword Hand", KICKS = "Leisure Kicks", EMPTY = "Empty Palms", DIAMOND = "Diamond Soul", DOCTOR = "Medicine Palm"; // up here because the first normalize() needs them
  var S;
  try { S = ARENA ? null : JSON.parse(localStorage.getItem(STORE)); } catch (e) { S = null; }
  S = S && S.v === 1 ? fromSaved(S) : blank();
  normalize();

  // The guided lesson (creator-tutorial.js) plugs in here. While it's on, S is a
  // practice sheet: it isn't saved, and the character in this browser is left alone.
  var LESSON = { on: false, after: null };
  // how the app's builder looks (creator-look.js); empty on the rules page, which keeps the plain page
  var LOOK = {};
  function save() { if (ARENA) { arenaSave(); return; } if (LESSON.on) return; if (S.name) playId(); try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* private mode */ } saveToPlay(); }

  // ------------------------------------------------------------ play mode roster
  // Every named build is copied, with its worked-out numbers, to a list the
  // play mode (rules/play/ and app/) reads, so you can fight with it there.
  var PLAY_ROSTER = "ksbd-play-roster-v1", PLAY_XP = "ksbd-play-xp-v1";
  // A character keeps one entry there for good, whatever they're renamed to and
  // whichever Discipline they move to. (A copy in the arena has the original's id, or none.)
  function playId() {
    if (!S.pid && !ARENA) S.pid = "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return S.pid;
  }
  // Until December 2026 the entry was the name and the Discipline, so every letter typed made another.
  function oldId() { return (S.name + "-" + S.discipline).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  // Finds the entry of a character saved before ids. One arriving from a file or a link takes
  // over an entry only if it's plainly theirs, so it never replaces somebody else.
  function claimId(arriving) {
    if (S.pid && !arriving) return;
    var r = {}; try { r = JSON.parse(localStorage.getItem(PLAY_ROSTER) || "{}") || {}; } catch (e) { /* private mode */ }
    function free(id) { var c = r[id]; return !c || c.name === S.name && c.disc === S.discipline; }
    if (S.pid && free(S.pid)) return;
    S.pid = S.name && free(oldId()) ? oldId() : "";
  }
  // XP a game master gives in play mode waits in a list there (play-items.js).
  // Whatever this character hasn't had yet goes onto their XP, once.
  var gift = null;
  function takeXp() {
    var r, list, n = 0, why = [];
    if (!Array.isArray(S.xpGot)) S.xpGot = [];
    if (LESSON.on || !S.name || !byName(D.disciplines, S.discipline)) return false;
    try { r = ARENA ? { list: ARENA.xp } : (JSON.parse(localStorage.getItem(PLAY_XP) || "{}") || {})[playId()]; } catch (e) { return false; }
    list = (r && Array.isArray(r.list) ? r.list : []).filter(function (e) { return e && typeof e.a === "string" && Math.round(+e.n) && +e.t >= (+S.born || 0) && S.xpGot.indexOf(e.a) < 0; });
    if (!list.length) return false;
    list.forEach(function (e) { n += Math.round(+e.n); S.xpGot.push(e.a); if (e.w) why.push((e.n > 0 ? "+" : "−") + Math.abs(e.n) + " " + e.w); });
    S.xpGot = S.xpGot.slice(-200);
    if (n) { S.xpEarned = Math.max(0, (S.xpEarned == null || S.xpEarned === "" ? defaultXp() : +S.xpEarned) + n); gift = { n: n + (gift ? gift.n : 0), why: (gift ? gift.why : []).concat(why).slice(-4) }; }
    return true;
  }
  function giftBar() {
    if (!gift || !gift.n) return "";
    var one = Math.abs(gift.n);
    return '<div class="kc-advbar kc-inbar"><div class="kc-adv-t"><b>' + (gift.n > 0 ? esc(S.name) + " got " + one + " XP in play mode" : esc(S.name) + " spent " + one + " XP in play mode") + "</b><span>" + esc(gift.why.join(", ")) + (gift.why.length ? ". " : "") + 'It\'s on this sheet now.</span></div><button type="button" class="kc-btn"' + attrs("giftok") + ">OK</button></div>";
  }
  function playSnapshot() {
    var d = disc(S); if (!d || !S.name) return null;
    var st = stats(), sz = weaponSize(), aw = armourWeight(), plan = turnPlan(), cands = loadoutCandidates();
    var ranged = !!S.weapon.ranged, reach = ranged ? (mainTag("Flame") || mainTag("Scattershot") ? 1 : sz.name === "Light" ? 2 : 3) : 0;
    var names = takenAbilities().map(function (a) { return a.name; });
    Object.keys(S.nodes).forEach(function (t) { if (tree(t)) S.nodes[t].forEach(function (id) { if (id !== "root" || isSide(t)) { var n = nodeInfo(t, id); if (n && n.name) names.push(n.name); } }); });
    ownedRelicPowers().forEach(function (p) { names.push(p.name); });
    names = names.concat(S.arts);
    var form = S.form ? formInfo(S.form) : null;
    function items(list) { return list.filter(function (x) { return !x.ref; }).map(function (x) { return { name: x.name, sub: x.sub, text: x.text, slot: x.slot }; }); }
    return {
      id: playId(),
      name: S.name, tier: S.tier, path: S.path, disc: S.discipline, origin: S.origin, model: S.model, icon: S.icon,
      species: origin(S).species ? speciesName() : "", // a Servant's
      title: (origin(S).species ? speciesName() : S.origin) || S.discipline,
      Def: st.def, HP: st.hp, armor: st.armor, guard: st.guard, edge: st.edge, hit: st.hit || 0, F: st.flameStart, halo: st.haloStart,
      vigmax: st.vigor, reach: reach, ranged: ranged, will: st.will !== "—", implement: S.implement, keyed: keyRank() > 0, feintCost: st.feint,
      smashing: hasTag("Smashing"), pierce: hasTag("Piercing") ? 1 : 0, atags: attackTags(),
      gear: (S.weapon.name || sz.name + " weapon") + " (" + sz.name + (ranged ? ", ranged" : "") + (S.weapon.tags.length ? "; " + S.weapon.tags.join(", ") : "") + "), " + (aw.name === "None" ? "no armour." : aw.name.toLowerCase() + " armour."),
      words: knownWords(), // of the Art
      forms: Object.keys(S.nodes).filter(function (t) { return tree(t) && !isSide(t) && has(t, "root"); }).map(function (t) { return tree(t).form.name; }), debtMax: st.debt,
      form: form ? form.name : "", formText: form ? form.text : "", formMore: form ? formMore(S.form) : [], alts: formSnapshots(), none: formless(),
      abil: names, loadout: S.loadout.map(function (id) { var c = cands.filter(function (q) { return q.id === id; })[0]; return c ? c.name : null; }).filter(Boolean),
      plan: { actions: items(plan.actions.filter(function (x) { return x.name !== "Change Form"; })), watch: items(plan.watch), opening: items(plan.opening), once: items(plan.once), always: items(plan.always), bloodied: items(plan.bloodied) },
      relic: relicSample() ? relicSample().name : "", resonant: relicResonant(), noKit: true,
      // for play mode's bags: where their own relic is, and the XP they can spend
      relicPw: ownedRelicPowers().map(function (p) { return p.name; }), relicTrait: relicMaterial() ? relicMaterial().name + " trait" : "",
      relicRank: relicRank(), relicAll: artifactRating() < 2 ? 0 : relicPowers().length,
      relicAt: artifactRating() < 2 ? "" : S.weapon.relic ? "weapon" : S.relicArmour ? "armour" : relicHeld() || "worn",
      hands: 2, off: Object.assign({}, handNow(), { name: handText() ? (handNow().k === "weapon" ? S.hand.name || "Second weapon" : handText()) : "" }), kinds: S.weapon.kinds.slice(), // what's in the other hand: Def and atags count it, gear doesn't name it
      relicsOther: Math.max(0, +S.relicsOther || 0), wpnRelic: !!S.weapon.relic, armRelic: !!S.relicArmour,
      xpLeft: xpLeft(), xpGot: S.xpGot.slice(), born: +S.born || 0, burden: burdenDots(), gave: takers().map(gaveNow).filter(Boolean), clan: clanNow() ? clanNow().name : "", wealth: +(S.merits.Resources || 0),
      halo3: d.halo.name + ": " + d.halo.text, sig: d.signature.name, sigText: d.signature.text, sigSlot: d.signature.slot || "",
      ideals: S.ideals.filter(function (t) { return t.trim(); }).join(" · "), saved: Date.now(),
      joy: 1, // F counts what giving up Joy costs (see registerOne in play.js)
      pathGuard: 1, // guard counts the Breath Path's +1 (see registerOne in play.js)
      leveled: 1, // Def counts Imperceptible Speed's +2 and HP Iron Body's (the same)
      races: 1, // HP and Armor leave out the Kind Person's old +2 per Tier and +1 (the same)
      perks: 2, // none of these numbers count an Attribute, and Already Burning starts at Halo 1 (the same)
      silk: 1, // the damage bonus counts Platinum Silk's +2 (the same)
      pathArmor: 1, // armor counts the Iron Path's +1, not the +2 it used to be (the same)
      vesselArmor: 1, // armor leaves out Pure Vessel's, which play mode adds while they're unmarked (the same)
      keyless: 1, // none of these numbers count a keystone: until 30 December 2026 three of them added to a Form (the same)
      pathEdge: 1, // the damage bonus counts the Edge Path's +Tier, not the +1 it used to be (the same)
      acts: Object.assign({}, S.actions), attrs: Object.assign({}, S.attributes), specs: S.specialties.filter(function (q) { return q.t.trim(); }).map(function (q) { return q.a + ": " + q.t.trim(); })
    };
  }
  // what this character's own upgrades add to a Form they stand in
  function formMore(f) {
    var ft = formTree(f), tr = tree(ft), st = formStance(f), out = [];
    if (!tr || artForm(f)) return out;
    owned(MEET.name).forEach(function (u) { var x = nodeOf(MEET.name, u); if (x && x.upgrades === formInfo(f).name) out.push([x.name, x.text]); });
    owned(ft).forEach(function (u) { var x = nodeOf(ft, u); if (x && x.upgrades === (st || "root")) out.push([x.name, x.text]); });
    // the Shadow Arts: the clan's obsession is part of the Form
    if (tr.clans && clanNow()) out.unshift([clanNow().name + " clan, " + clanNow().title.toLowerCase(), clanSteps(clanNow()).join(" ")]);
    return out;
  }
  // Every Form this character can stand in, with the numbers and the always-on
  // abilities it gives: play mode swaps to one when you Change Form in a fight
  // (styles.md#change-form)
  function formSnapshots() {
    var list = formOptions(); // the ones their armour rules out too: play mode can take it off them
    return list.indexOf(S.form) < 0 ? [] : list.map(formSnapshot);
  }
  // and who they are once they drop their Form (styles.md#drop-form)
  function formless() { return formOptions().indexOf(S.form) < 0 ? null : formSnapshot(""); }
  function formSnapshot(f) {
    var now = S.form;
    try {
      S.form = f;
      var st = stats(), info = f ? formInfo(f) : { name: "", text: "" }, out = { form: info.name, formText: info.text, formMore: f ? formMore(f) : [], Def: st.def, HP: st.hp, armor: st.armor, guard: st.guard, edge: st.edge, vigmax: st.vigor, atags: attackTags() };
      // the plan of the Form they start in is on the character already
      if (f !== now) { var pl = turnPlan(); out.plan = {}; ["watch", "opening", "once", "always", "bloodied"].forEach(function (k) { out.plan[k] = pl[k].filter(function (x) { return !x.ref; }).map(function (x) { return { name: x.name, sub: x.sub, text: x.text, slot: x.slot }; }); }); }
      return out;
    } finally { S.form = now; }
  }
  function saveToPlay() {
    try {
      var snap = playSnapshot(); if (!snap) return;
      snap.build = Object.assign(shareData(), { icon: S.icon }); // the choices behind the numbers, so the arena can level a copy
      var r = JSON.parse(localStorage.getItem(PLAY_ROSTER) || "{}") || {};
      r[snap.id] = snap;
      localStorage.setItem(PLAY_ROSTER, JSON.stringify(r));
    } catch (e) { /* private mode, or a half-made build */ }
  }

  // ------------------------------------------------------------ what a path costs
  // Twenty Five Purities (styles.md, "What it costs"): the first look into each deeper eye takes something
  // human for good, and the capstone a piece of the body. S.gave holds the choice, by eye: "eye1" is the second.
  var OTHER = "Something else", BODY = ["An eye", "A hand", "A foot", "Your voice"];
  function losses() {
    var t = tree(PURITIES);
    if (!t || !t.price) return [];
    return t.price.rules.map(function (x) { var i = x.indexOf(". "); return { name: x.slice(0, i), text: x.slice(i + 2) }; });
  }
  // what has taken something: each eye past the first that they've learned from, then the capstone
  function takers() {
    var t = tree(PURITIES);
    if (!t) return [];
    var ids = t.branches.map(function (b, i) { return i && ringOwned(PURITIES, i) ? "eye" + i : ""; }).filter(Boolean);
    return has(PURITIES, "cap") ? ids.concat("cap") : ids;
  }
  function takerName(id) { var t = tree(PURITIES); return id === "cap" ? t.capstone.name : t.branches[+id.slice(3)].name; }
  function lossChoices(id) {
    if (id === "cap") return BODY;
    var gone = takers().filter(function (k) { return k !== id; }).map(function (k) { return S.gave[k]; });
    return losses().map(function (l) { return l.name; }).filter(function (n) { return !/^A piece/.test(n) && (n === OTHER || gone.indexOf(n) < 0); });
  }
  function gaveNow(id) { var g = S.gave[id]; return lossChoices(id).indexOf(g) >= 0 ? g : ""; }
  function gaveUp(name) { return takers().some(function (k) { return gaveNow(k) === name; }); }
  // [what, what it means], for the sheet
  function gaveList() {
    return takers().map(function (id) {
      var g = gaveNow(id), rule = losses().filter(function (l) { return id === "cap" ? /^A piece/.test(l.name) : l.name === g; })[0], note = String(S.gaveNote[id] || "").trim();
      if (!g) return null;
      return [g, g === OTHER ? note || (rule ? rule.text : "") : id === "cap" ? "Gone for good. Maximum HP −" + S.tier + "." + (note ? " " + note : "") : rule ? rule.text : ""];
    }).filter(Boolean);
  }
  function lossPanel() {
    var ids = takers();
    if (!ids.length) return "";
    return '<div class="kc-needs kc-gave"><b>What it has cost you</b>' + ids.map(function (id) {
      var g = gaveNow(id), say = losses().filter(function (l) { return l.name === g; })[0], cap = id === "cap";
      return '<label class="kc-field"><span>' + esc(takerName(id)) + '</span><select data-k="gave" data-i="' + esc(id) + '">' + opt("", "Choose…", !g) + lossChoices(id).map(function (n) { return opt(n, n, n === g); }).join("") + "</select></label>" +
        (g === OTHER || cap && g ? '<label class="kc-field"><span>' + (cap ? "One thing you can't do any more" : "What you gave up") + '</span><input type="text" maxlength="160" data-k="gave-note" data-i="' + esc(id) + '" value="' + esc(S.gaveNote[id] || "") + '"></label>' : "") +
        (cap && g ? '<p class="kc-hint">Your maximum HP is ' + S.tier + " lower for good.</p>" : say && g !== OTHER ? '<p class="kc-hint">' + esc(say.text) + "</p>" : "");
    }).join("") + "</div>";
  }

  // ------------------------------------------------------------ the Shadow Arts' clans
  // One clan for life; its obsession comes with the Form and grows with the Tier.
  function clanChoices() { var t = tree(SHADOW); return t && t.clans || []; }
  // the clan they have, once they know the Form (or the first on the list until they pick)
  function clanNow() {
    if (!tree(SHADOW) || !has(SHADOW, "root")) return null;
    var list = clanChoices();
    return list.filter(function (c) { return c.name === S.clan; })[0] || list[0] || null;
  }
  // the trick that came with the Form, or ""
  function clanTrick() {
    var c = clanNow(), n = c && tree(SHADOW).nodes.filter(function (x) { return x.ring && x.clan === c.name; })[0];
    return n ? n.name : "";
  }
  // The clans stand in a ring. What they know of it, counted from their own clan: a trick whose
  // neighbours they've forgotten isn't within reach any more.
  function clanReach() {
    var got = {}, todo = [clanTrick()];
    while (todo.length) {
      var n = nodeOf(SHADOW, todo.pop());
      if (!n || got[n.name]) continue;
      got[n.name] = true;
      n.needs[0].forEach(function (a) { if (!a.clan && has(SHADOW, a.n)) todo.push(a.n); });
    }
    return got;
  }
  function clansRobbed() { return Object.keys(clanReach()).length; }
  function joinClan(name) {
    var old = clanTrick(), mine = S.nodes[SHADOW] || [];
    S.clan = name;
    if (mine.indexOf(old) >= 0) mine.splice(mine.indexOf(old), 1);
    prune();
  }
  function clanFixed() { return !S.newWeb && lockedWhy("node", SHADOW, "root"); }
  function clanSteps(c) { return c.steps.filter(function (x, i) { return S.tier >= [1, 3, 5][i]; }); }
  function clanPanel(t) {
    var c = clanNow();
    if (!c) return "";
    return '<div class="kc-needs kc-clan"><label class="kc-field"><span>Your clan</span><select data-k="clan"' + (clanFixed() ? ' disabled title="' + esc(clanFixed()) + '"' : "") + ">" + clanChoices().map(function (q) { return opt(q.name, q.name + ": " + q.title.toLowerCase(), q === c); }).join("") + "</select></label>" +
      "<ul>" + c.steps.map(function (x, i) { var on = S.tier >= [1, 3, 5][i]; return "<li" + (on ? "" : ' class="lock"') + "><b>" + ["Tier I", "Tier III", "Tier V"][i] + ".</b> " + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<p class="kc-hint">' + esc(clanTrick()) + " came with your clan, and it's always fresh in this Form. You know the tricks of " + clansRobbed() + " clan" + (clansRobbed() > 1 ? "s" : "") + "; the centre of the web needs six.</p></div>";
  }

  // ------------------------------------------------------------ tree rules
  function owned(t) { return S.nodes[t] || (S.nodes[t] = []); }
  // Poison of the Hilt (styles.md): on for good while they know an ability that says it gives it
  var HILT_SAYS = "You can't hold back. Any living foe you drop dies, even if you or an ability would spare it.";
  function hilted() { return Object.keys(S.nodes).some(function (t) { return tree(t) && owned(t).some(function (id) { var n = nodeOf(t, id); return n && /Gives Poison of the Hilt/.test(n.text); }); }); }
  function has(t, id) { return (S.nodes[t] || []).indexOf(id) >= 0; }
  function nodeOf(t, id) { var tr = tree(t); return tr ? tr.nodes.filter(function (n) { return n.name === id; })[0] : null; }
  // A branch's keystone is its Tier IV node; a capstone asks for two or three.
  // (In the Shadow Arts' web every Tier IV ability is a keystone, and no branch has one of its own.)
  function keystoneOwned(t, b) { return tree(t).rings ? ringOwned(t, b) > 1 : !!tree(t).branches[b].keystone && has(t, tree(t).branches[b].keystone); }
  // A companion art (styles.md#companion-arts) is a small tree with a practice in
  // place of a Form: it works beside any Form, and you can learn only one.
  function isSide(t) { var tr = tree(t); return !!tr && tr.kind === "companion"; }
  function sideArt() { return Object.keys(S.nodes).filter(function (t) { return isSide(t) && has(t, "root"); })[0] || ""; }
  function keystones(t) { return tree(t).nodes.filter(function (n) { return n.keystone && has(t, n.name); }).length; }
  // Pankrash has rings in place of branches, and Twenty Five Purities eyes (hooks/creator_data.py)
  function ringOwned(t, b) { return tree(t).nodes.filter(function (n) { return n.branch === b && has(t, n.name); }).length; }
  // Krayu Mat has wings, and the capstone asks how many are open: a wing is open once you know its first ability
  function wingsOpen(t) { return tree(t).nodes.filter(function (n) { return n.wing && has(t, n.name); }).length; }
  function petalsOwned(t, n) { return ringOwned(t, n.any.b) - (n.branch === n.any.b && has(t, n.name) ? 1 : 0); } // the flower isn't one of its own petals
  function anyLabel(t, n) { return n.any.what ? "any three " + n.any.what + " (" + Math.min(3, petalsOwned(t, n)) + " of 3)" : "any " + ["", "one", "two", "three"][n.any.n] + " of " + tree(t).branches[n.any.b].name; }
  // A Form choice is a tree name, or "Tree::Stance" for a Stance node (a second Form of that tree).
  function formTree(f) { return (f || "").split("::")[0]; }
  function formStance(f) { return (f || "").split("::")[1] || ""; }
  function formInfo(f) {
    var af = artForm(f);
    if (af) return { name: af.name, text: af.text, bonus: af.bonus, colour: af.colour };
    var tr = tree(formTree(f)), st = formStance(f), n = st && nodeOf(tr.name, st);
    return n ? { name: n.name, text: n.text, bonus: n.bonus } : { name: tr.form.name, text: tr.form.text, bonus: tr.form.bonus };
  }
  // Flying Snow is a snowflake (styles.md#the-snowflake), and a ring joins its arms both ways. Diamond Soul is a diamond
  // (#the-diamond), and a facet opens those beside it. Pankrash opens by touch. So two abilities can open each other, and only what's joined up with the Form counts: what they'd still know without `but`.
  function snowReach(t, but) {
    var got = { root: true }, more = true;
    while (more) {
      more = false;
      owned(t).forEach(function (id) {
        var n = nodeOf(t, id);
        if (n && !got[id] && id !== but && n.needs.every(function (g) { return g.some(function (a) { return a.t ? needOk(t, a) : got[a.n]; }); })) got[id] = more = true;
      });
    }
    return got;
  }
  // Five Elements is a circle (styles.md#the-circle): start at any element, and each one opens the next.
  // What they know of it, in order from where they started. An element that isn't joined to the rest
  // any more (they forgot the one before it) isn't counted.
  function elementBefore(n) { return n.needs[0].filter(function (a) { return !a.first; })[0].n; }
  function elementsKnown() {
    var t = tree(FIVE), all = t ? t.nodes.filter(function (n) { return n.circle; }) : [], got = [];
    var mine = (S.nodes[FIVE] || []).map(function (id) { return nodeOf(FIVE, id); }).filter(function (n) { return n && n.circle; });
    if (!mine.length) return got;
    var at = mine[0], i; // the first one they learned, or further back if what's before it is known too
    for (i = 1; i < all.length && has(FIVE, elementBefore(at)); i++) at = nodeOf(FIVE, elementBefore(at));
    while (at && has(FIVE, at.name) && got.indexOf(at.name) < 0) {
      got.push(at.name);
      at = all.filter(function (n) { return elementBefore(n) === at.name; })[0];
    }
    return got;
  }
  // abilities that come free as soon as their needs are met (One Feeds the Other, Each Feeds the Next)
  function isFree(t, id) { return !!(nodeOf(t, id) || {}).free; }

  function anyTrick() { return !!tree(SHADOW) && tree(SHADOW).nodes.some(function (n) { return n.tier === 1 && has(SHADOW, n.name); }); }
  function needOk(t, a) { return a.trick ? anyTrick() : a.elements ? elementsKnown().length >= a.elements : a.clan ? !!clanNow() && clanNow().name === a.clan : a.t === WORDS_TREE ? knows(a.n) : has(a.t || t, a.n); }
  function needLabel(a) {
    if (a.clan) return "the " + a.n;
    if (a.first || a.elements) return a.n.charAt(0).toLowerCase() + a.n.slice(1);
    if (a.t === WORDS_TREE) return a.n + " (Words of the Art)";
    if (a.n === "root") return a.t ? tree(a.t).form.name + " (" + a.t + ")" : "the Form";
    return a.n + (a.t ? " (" + a.t + ")" : "");
  }

  function treeBlock(t) {
    // Why this character can't learn tree t at all, or "".
    var r = t.rules || {};
    if (r.origins && r.origins.indexOf(S.origin) < 0) return "Only " + r.origins.join(" and ").toLowerCase() + "s can learn it.";
    if (r.notOrigins && r.notOrigins.indexOf(S.origin) >= 0) return "Angels can't use the Art.";
    return "";
  }

  function nodeGate(t, id) {
    // Why node id of tree t can't be bought now, or "".
    var tr = tree(t), block = treeBlock(tr);
    if (block) return block;
    if (id === "root") {
      var rt = (tr.rules && tr.rules.rootTier) || 1, side = sideArt();
      if (isSide(t) && side && side !== t) return "One companion art per character, and you know " + side + ".";
      return S.tier < rt ? "The Form needs Tier " + ROMAN[rt] + "." : "";
    }
    if (tr.kind !== "meet" && !has(t, "root")) return isSide(t) ? "Learn the practice first." : "Learn the Form first.";
    function missing(needs) {
      for (var g = 0; g < needs.length; g++) {
        if (!needs[g].some(function (a) { return needOk(t, a); })) return "Needs " + needs[g].map(needLabel).join(" or ") + ".";
      }
      return "";
    }
    if (id === "cap") {
      if (S.tier < 5) return "The capstone needs Tier V.";
      if (tr.capstone.needs) return missing(tr.capstone.needs) || (wingsOpen(t) < (tr.capstone.wings || 0) ? "Needs any five wings open, and " + (wingsOpen(t) || "none") + (wingsOpen(t) === 1 ? " is." : " are.") : "");
      var need = tr.capstone.keys || 2, robbed = tr.capstone.clans ? clansRobbed() : 0;
      if (tr.capstone.clans && robbed < tr.capstone.clans) return "Needs the tricks of six clans, and you know " + robbed + ".";
      if (tr.capstone.clans && !keystones(t)) return "Needs your clan's secret or a treasure.";
      return keystones(t) < need ? "Needs " + ["", "one", "two", "three", "four"][need] + " keystone" + (need > 1 ? "s." : ".") : "";
    }
    var n = nodeOf(t, id);
    if (!n) return "This node isn't in the tree any more.";
    if (n.tier > S.tier) return "Needs Tier " + ROMAN[n.tier] + ".";
    if (n.any && petalsOwned(t, n) < n.any.n) return "Needs " + anyLabel(t, n) + ".";
    if (n.ring) {  // the clans on either side, and only what's joined up with their own
      var reach = clanReach();
      return n.needs[0].some(function (a) { return a.clan ? needOk(t, a) : reach[a.n]; }) ? "" : "Needs " + n.needs[0].filter(function (a) { return !a.clan; }).map(needLabel).join(" or ") + ".";
    }
    if (n.circle) {
      var round = elementsKnown(), prev = elementBefore(n);
      return !round.length || round.indexOf(id) >= 0 || round.indexOf(prev) >= 0 ? "" : "Needs " + prev + ".";
    }
    if (tr.flake) {
      var joined = snowReach(t, id);
      if (n.touch && !n.needs[0].some(function (a) { return joined[a.n]; })) return "Needs a known ability that touches it.";
      if (!n.needs.every(function (g) { return g.some(function (a) { return a.t ? needOk(t, a) : joined[a.n]; }); })) return "Needs " + n.needs.map(function (g) { return g.map(needLabel).join(" or "); }).join(" and ") + ".";
      return "";
    }
    return heldFist(t, id) || heldSwing(t, id) ? "" : missing(n.needs);
  }

  function freeRootTree() {
    // Trees whose root costs nothing: the angel's free style root.
    var free = {};
    if (S.formGift) free[S.formGift] = "free: your old Shadow School";
    if (S.origin === "Angel") {
      var styles = Object.keys(S.nodes).filter(function (n) {
        var t = tree(n); return t && t.kind === "style" && has(n, "root") && !free[n];
      });
      if (styles.length) free[styles[0]] = "free: Angel";
    }
    return free;
  }

  // What a Form costs on top for a soul whose flame is far from the style's (styles.md#soul-flame)
  function flameXp(t) {
    var by = (tree(t).rules || {}).flameCost;
    return by && S.flameOld.indexOf(t) < 0 && by[S.origin] || 0;
  }

  function nodeCost(t, id, free) {
    var tr = tree(t), r = tr.rules || {};
    if (id === "root") {
      if (free[t]) return 0;
      // the angel's free style root, before they've picked which style it is
      if (S.origin === "Angel" && tr.kind === "style" && !has(t, "root") && !Object.keys(free).some(function (n) { return /^free: Angel/.test(free[n]); })) return 0;
      return (r.rootCost || (r.rootTier || 1) + 2) + flameXp(t);
    }
    // A node costs its Tier + 2 XP (3 at Tier I ... 7 at Tier V); keystones cost 2 more.
    var n = id === "cap" ? { tier: 5 } : nodeOf(t, id) || { tier: 1 };
    if (n.free || n.ring && id === clanTrick()) return 0; // it comes with the circle, or with the Form
    return n.tier + 2 + (n.keystone ? 2 : 0);
  }

  function prune() {
    // Drop nodes whose prerequisites are gone, repeating until stable. Some
    // nodes need a node from another tree, so every tree is checked each pass.
    var changed = true, mine = clanTrick();
    if (mine && !has(SHADOW, mine)) owned(SHADOW).push(mine); // your clan's trick comes with the Form
    while (changed) {
      changed = false;
      Object.keys(S.nodes).forEach(function (t) {
        if (!tree(t)) { delete S.nodes[t]; return; }
        owned(t).slice().forEach(function (id) {
          if (nodeGate(t, id)) { S.nodes[t].splice(S.nodes[t].indexOf(id), 1); changed = true; }
        });
        if (!S.nodes[t].length) delete S.nodes[t];
      });
    }
    giveFree();
  }

  function giveFree() {
    Object.keys(S.nodes).forEach(function (t) {
      tree(t).nodes.forEach(function (n) { if (n.free && !has(t, n.name) && !nodeGate(t, n.name)) owned(t).push(n.name); });
    });
  }

  function migrateNodes(nodes) {
    // Builds saved before the tree redesign name nodes "branch-row" ("0-2");
    // the same map also carries nodes renamed since.
    Object.keys(nodes || {}).forEach(function (t) {
      var map = (D.legacyNodes || {})[t] || {};
      nodes[t] = nodes[t].map(function (id) { return Object.prototype.hasOwnProperty.call(map, id) ? map[id] : id; })
        .filter(function (id, i, all) { return all.indexOf(id) === i; }); // two old nodes can be one now
    });
    // Until 31 December 2026 the ones that need two styles sat in one of the two trees
    MEET.nodes.forEach(function (n) {
      n.styles.forEach(function (t) {
        var at = nodes && nodes[t] ? nodes[t].indexOf(n.name) : -1;
        if (at < 0) return;
        nodes[t].splice(at, 1);
        var mine = nodes[MEET.name] || (nodes[MEET.name] = []);
        if (mine.indexOf(n.name) < 0) mine.push(n.name);
      });
    });
  }

  // Until 30 December 2026 Pilgrim Fist's nodes needed other ones. A pilgrim from before keeps the Form and picks
  // their road again: everything else comes back as XP, but for a Tier I node that something in another tree needs.
  function newRoads() {
    if (S.roads === 1) return;
    S.roads = 1;
    var keep = ["root"].concat(["Useful News", "Marching Song"].filter(function (id) {
      return Object.keys(S.nodes).some(function (t) {
        return t !== PILGRIM && tree(t) && S.nodes[t].some(function (n) { return ((nodeOf(t, n) || {}).needs || []).some(function (g) { return g.some(function (a) { return a.t === PILGRIM && a.n === id; }); }); });
      });
    }));
    S.newRoads = (S.nodes[PILGRIM] || []).some(function (id) { return keep.indexOf(id) < 0; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (ns && ns[PILGRIM]) ns[PILGRIM] = ns[PILGRIM].filter(function (id) { return keep.indexOf(id) >= 0; });
    });
  }

  // The same day Pankrash's branches became rings. A fighter from before keeps the Form and what another tree needs,
  // and has everything else back as XP. Two nodes elsewhere needed Ringside Crowd and need Come and Try now.
  function newRings() {
    if (S.rings === 1) return;
    S.rings = 1;
    function kept(ns) {
      var wants = function (id) {
        return Object.keys(ns).some(function (t) {
          return t !== PANKRASH && tree(t) && ns[t].some(function (n) { return ((nodeOf(t, n) || {}).needs || []).some(function (g) { return g.some(function (a) { return a.t === PANKRASH && a.n === id; }); }); });
        });
      };
      return ["root"].concat(["Pankration Hold", "Come and Try"].filter(wants));
    }
    var had = S.nodes[PANKRASH] || [];
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (!ns || !ns[PANKRASH]) return;
      var old = ns[PANKRASH];
      ns[PANKRASH] = kept(ns).filter(function (id) { return old.indexOf(id) >= 0 || id === "Come and Try" && old.indexOf("Ringside Crowd") >= 0; });
    });
    S.newRings = had.some(function (id) { return (S.nodes[PANKRASH] || []).indexOf(id) < 0; });
    // the drunk's stance has to be learned again, so they stand in The Circle till then
    if (S.form === PANKRASH + "::Lam Tavern Stance") S.form = PANKRASH;
  }

  // Until 31 December 2026 any two nodes on a ring opened the next. Now a node has to touch one you know: what
  // isn't joined up with the outside any more goes, and its XP comes back.
  function newTouch() {
    if (S.touch === 1) return;
    S.touch = 1;
    var joined = snowReach(PANKRASH), gone = false;
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (ns && ns[PANKRASH]) ns[PANKRASH] = ns[PANKRASH].filter(function (id) { var ok = id === "cap" || !nodeOf(PANKRASH, id) || joined[id]; gone = gone || !ok; return ok; });
    });
    S.newRings = S.newRings || gone;
  }

  // Until 31 December 2026 Crashing Wave had branches. Whoever knew any of it keeps the Form and gets the XP for the
  // rest back. No other tree needs anything from it.
  function newSea() {
    if (S.sea === 1) return;
    S.sea = 1;
    S.newSea = (S.nodes[CRASHING] || []).some(function (id) { return id !== "root"; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) { if (ns && ns[CRASHING]) ns[CRASHING] = ns[CRASHING].filter(function (id) { return id === "root"; }); });
  }

  // The same day Ki Rata's branches became a funnel that narrows to a point. The same again, and no other tree needs
  // anything from it either. And again on 1 January 2027, when it grew from 20 abilities to 30.
  function newPoint() {
    if (S.point === 2) return;
    S.point = 2;
    S.newPoint = (S.nodes[KIRATA] || []).some(function (id) { return id !== "root"; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (ns && ns[KIRATA]) ns[KIRATA] = ns[KIRATA].filter(function (id) { return id === "root"; });
      if (ns && ns[MEET.name]) ns[MEET.name] = ns[MEET.name].filter(function (id) { return id !== "Wings on the Breath"; }); // it needs one of theirs
    });
  }

  // The same day Krayu Mat became an angel coming out of its armour. An angel from before keeps the Form and what
  // another tree needs, and has everything else back as XP.
  function newWings() {
    if (S.wings === 1) return;
    S.wings = 1; S.newWings = onlyNeeded(KRAYU);
  }

  // Murderous Blade's three branches became a heart, and on 1 January 2027 its 18 abilities became 31 (heart: 2). The same again
  function newHeart() {
    if (S.heart === 2) return;
    S.heart = 2; S.newHeart = onlyNeeded(BLADE);
  }

  // Demon Flips the Cart's three branches became one fire, and on 1 January 2027 its 20 abilities became 31 (fire: 2). The same again
  function newFire() {
    if (S.fire === 2) return;
    S.fire = 2; S.newFire = onlyNeeded(CARTS);
  }

  // Head of John's three branches became cracks in a wall, and on 1 January 2027 its 19 abilities became 31 (wall: 2). The same again
  function newWall() {
    if (S.wall === 2) return;
    S.wall = 2; S.newWall = onlyNeeded(JOHN);
  }

  // And Howl of the Cursed's branches became one moon that fills. The same again.
  function newMoon() {
    if (S.moon === 1) return;
    S.moon = 1;
    S.newMoon = (S.nodes[HOWL] || []).some(function (id) { return id !== "root"; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) { if (ns && ns[HOWL]) ns[HOWL] = ns[HOWL].filter(function (id) { return id === "root"; }); });
  }

  // And Vertigo Bullet's branches became three grooves that spiral out from the gun. The same again.
  function newSpiral() {
    if (S.spiral === 1) return;
    S.spiral = 1;
    S.newSpiral = (S.nodes[VERTIGO] || []).some(function (id) { return id !== "root"; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) { if (ns && ns[VERTIGO]) ns[VERTIGO] = ns[VERTIGO].filter(function (id) { return id === "root"; }); });
  }

  // The same day Flying Snow's branches became a snowflake. A fighter from before keeps the Form and what another tree
  // needs (Fingertip Push or On One Leaf), and has everything else back as XP.
  function newFlake() {
    if (S.flake === 1) return;
    S.flake = 1;
    var had = S.nodes[SNOW] || [];
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (!ns || !ns[SNOW]) return;
      ns[SNOW] = ns[SNOW].filter(function (id) {
        return id === "root" || Object.keys(ns).some(function (t) {
          return t !== SNOW && tree(t) && ns[t].some(function (n) { return ((nodeOf(t, n) || {}).needs || []).some(function (g) { return g.some(function (a) { return a.t === SNOW && a.n === id; }); }); });
        });
      });
    });
    S.newFlake = had.some(function (id) { return S.nodes[SNOW].indexOf(id) < 0; });
  }

  // And Shivering Arrow became a bow with four strings, and Rider of the Endless Path a road like an 8. The same again.
  function newBow() {
    if (S.bow === 1) return;
    S.bow = 1;
    S.newBow = onlyNeeded(ARROW);
  }
  function newEight() {
    if (S.eight === 1) return;
    S.eight = 1;
    S.newEight = onlyNeeded(RIDERS);
  }

  // Fierce Horse Soul's abilities are the same, but the Fist now takes one whole chain. It used to take Hardship and one
  // other link, so a hunter who bought it that way keeps it (heldFist, in nodeGate).
  function newChains() {
    if (S.chains === 1) return;
    S.chains = 1;
    S.oldFist = (S.nodes[HUNT] || []).indexOf(FIST) >= 0;
  }
  function heldFist(t, id) {
    return S.oldFist === true && t === HUNT && id === FIST && has(t, id) && has(t, "Hardship") && (has(t, "Run It Down") || has(t, "Without Harm"));
  }

  // On 31 December 2026 Sword Souls' branches became a rain of swords. The same again.
  function newRain() {
    if (S.rain === 1) return;
    S.rain = 1;
    S.newRain = onlyNeeded(SWORDS);
  }

  // And Pattram Sword Hand's became an oak. The same again.
  function newOak() {
    if (S.oak === 1) return;
    S.oak = 1;
    S.newOak = onlyNeeded(PATTRAM);
  }

  // And Leisure Kicks became a staircase, then one of thirty steps (stairs: 2)
  function newStairs() {
    if (S.stairs === 2) return;
    S.stairs = 2;
    S.newStairs = onlyNeeded(KICKS);
  }

  // And Empty Palms became an open hand. (Twenty Five Purities needed Wisdom until it changed too.)
  function newPalms() {
    if (S.palms === 3) return;
    var hand = S.palms === 2; // 1: one palm and many, for a day. 2: an open hand whose Form came with the flurry
    S.palms = 3;
    if (!hand) { S.newPalms = onlyNeeded(EMPTY); return; }
    // everyone starts with the flurry now, so it takes the place of the ability they started with (the same XP), and the rest stays
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      var own = ns && ns[EMPTY] || [], first = ["It Looked Like Nothing", "Push of Air", "Prayer of Forgiveness"].filter(function (id) { return own.indexOf(id) >= 0; })[0];
      if (first) own[own.indexOf(first)] = "Flurry of Palms";
    });
  }

  // And Diamond Soul became one stone, and on 1 January 2027 its 19 abilities became 32 (shard: 2). What another style needs is Facets.
  function newShard() {
    if (S.shard === 2) return;
    S.shard = 2;
    S.newShard = onlyNeeded(DIAMOND);
  }

  // And Sword Law became four swings, and then six with smaller abilities. What another tree needs is Naked Instrument.
  function newSwings() {
    if (S.swings === 3) return;
    var six = S.swings === 2;
    S.swings = 3;
    if (six) S.oldSwings = (S.nodes[LAW] || []).length > 1;
    else S.newSwings = onlyNeeded(LAW);
  }
  // For a few hours a step forward went straight up a column. Now it lands one column over. Whoever learned an ability
  // the old way keeps it for as long as they know the one that opened it (in nodeGate).
  function heldSwing(t, id) {
    if (S.oldSwings !== true || t !== LAW || !has(t, id)) return false;
    var straight = [["Thought Is Slower", "Kill Your Master", "Hatred Is a Leash", "No Hesitation", "Half a Breath", "It Does What It Was Made For"],
      ["Never Step Back", "Weight of the Blade", "The Law Does Not Move", "Soaked with Death", "Break the Answer", "It Does What It Was Made For"],
      ["Naked Instrument", "Let Us Cut God", "Hungry for Blood", "Splitting Blow", "Split the Mountain", "It Does What It Was Made For"],
      ["Cut Through", "Crowd Is a Wall", "They Shoot Their Friends", "Blade Without Fear", "Take Its Skull", "It Does What It Was Made For"],
      ["Wide Arc", "Break the Ground", "Wheel of Steel", "Cleaving Line", "Grass Before the Scythe", "God of Shapes"]];
    return straight.some(function (col) { var i = col.indexOf(id); return i > 0 && has(t, col[i - 1]); });
  }

  // And the Art of Cutting became crossing cuts. The same again.
  function newCuts() {
    if (S.cuts === 2) return;
    S.cuts = 2; // 1: the same cuts, for a few hours, with six abilities joined to others
    onlyNeeded(CUTTING);
  }

  // And Medicine Palm became one plant. What another tree needs is Walk On.
  function newPlant() {
    if (S.plant === 1) return;
    S.plant = 1;
    S.newPlant = onlyNeeded(DOCTOR);
  }

  // And Twenty Five Purities became eyes within eyes. The same again, but what a reader
  // gave up for their keystones they give up for the second eye, the third and the fourth, in that order.
  function newEyes() {
    if (S.eyes === 1) return;
    S.eyes = 1;
    S.newEyes = onlyNeeded(PURITIES);
    ["gave", "gaveNote"].forEach(function (k) {
      var was = isObj(S[k]) ? S[k] : {}, now = {};
      var paid = ["Pure Vessel", "Twenty Five Cuts", "Refuse", "The Font Within"].filter(function (n) { return isObj(S.gave) && S.gave[n] || was[n]; });
      paid.slice(0, 3).forEach(function (n, i) { if (was[n]) now["eye" + (i + 1)] = was[n]; });
      if (was.cap) now.cap = was.cap;
      S["_" + k] = now;
    });
    S.gave = S._gave; S.gaveNote = S._gaveNote; delete S._gave; delete S._gaveNote;
  }

  // Take back everything somebody knows of one tree but its Form and what they need for another tree. The XP comes
  // back by itself, because it's counted from what they know. Says whether anything went.
  function onlyNeeded(name) {
    var had = (S.nodes[name] || []).length;
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) {
      if (!ns || !ns[name]) return;
      ns[name] = ns[name].filter(function (id) {
        return id === "root" || Object.keys(ns).some(function (t) {
          return t !== name && tree(t) && ns[t].some(function (n) { return ((nodeOf(t, n) || {}).needs || []).some(function (g) { return g.some(function (a) { return a.t === name && a.n === id; }); }); });
        });
      });
    });
    return (S.nodes[name] || []).length < had;
  }

  // Until 30 December 2026 the Shadow Arts had four branches. Whoever knew any of it keeps the Form, gets the
  // XP for the rest back and may choose their clan again. One who needs Coated Edge for another style starts as a Viper.
  function newWeb() {
    if (S.web === 1) return;
    S.web = 1;
    S.newWeb = (S.nodes[SHADOW] || []).indexOf("root") >= 0;
    if (!S.newWeb || !tree(SHADOW)) return;
    var poison = Object.keys(S.nodes).some(function (t) {
      return t !== SHADOW && tree(t) && S.nodes[t].some(function (n) { return ((nodeOf(t, n) || {}).needs || []).some(function (g) { return g.some(function (a) { return a.t === SHADOW; }); }); });
    });
    if (poison) S.clan = "Viper";
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) { if (ns && ns[SHADOW]) ns[SHADOW] = ns[SHADOW].filter(function (id) { return id === "root"; }); });
  }

  // Until 30 December 2026 the elements could be learned in any order, and the two cycle abilities were bought.
  // Whoever knew any of it keeps the practice and gets the XP for the rest back.
  function newCircle() {
    if (S.circle === 1) return;
    S.circle = 1;
    S.newCircle = (S.nodes[FIVE] || []).some(function (id) { return id !== "root"; });
    [S.nodes, S.adv && S.adv.base && S.adv.base.nodes].forEach(function (ns) { if (ns && ns[FIVE]) ns[FIVE] = ns[FIVE].filter(function (id) { return id === "root"; }); });
  }

  // Until December 2026 an ability came with one talent and the other cost 3 XP: { talent, both }.
  // Now each is bought on its own: { talents: [0, 1] }. A character from before keeps what they had,
  // and `gift` marks the ability whose first talent stays free.
  // S.lost holds the abilities they had that the rules no longer have: { n: name, gift }. One picked while
  // any are left takes its place, and its free talent if it had one.
  function newAbility() {
    var l = Array.isArray(S.lost) ? S.lost.shift() : null, m = { talents: [] };
    if (l) { m.was = l.n; if (l.gift) m.gift = true; }
    return m;
  }
  // the rules gave an ability a new name: a character who has it keeps its talents and mastery, and so does
  // the one they were before they leveled up
  function renameAbility(from, to) {
    [S, S.adv && S.adv.base].forEach(function (c) {
      if (!c) return;
      var abs = c.abilities;
      if (abs && abs[from]) { if (!abs[to]) abs[to] = abs[from]; delete abs[from]; }
      if (c.mastery === from) c.mastery = to;
      if (Array.isArray(c.masteries)) c.masteries = c.masteries.map(function (n) { return n === from ? to : n; });
      if (Array.isArray(c.loadout)) c.loadout = c.loadout.map(function (id) { return id === "d:" + from ? "d:" + to : id; });
    });
  }
  // Iron Hide became Rolling Thunder on 28 December 2026. "You can't be pushed" was its Talent B and is A
  // now; whoever had the old Talent A (half damage from hazards) has the new B
  function rollingThunder() {
    [S.abilities, S.adv && S.adv.base && S.adv.base.abilities].forEach(function (abs) {
      var m = abs && abs["Iron Hide"];
      if (m && Array.isArray(m.talents)) m.talents = m.talents.map(function (i) { return 1 - i; }).sort();
    });
    renameAbility("Iron Hide", "Rolling Thunder");
  }
  function dropAbility(n) { var m = S.abilities[n]; delete S.abilities[n]; if (m && m.was) S.lost.unshift({ n: m.was, gift: !!m.gift }); }
  function migrateTalents(abs) {
    Object.keys(abs || {}).forEach(function (n) {
      var m = abs[n]; if (isObj(m) && Array.isArray(m.talents)) return;
      m = isObj(m) ? m : {}; abs[n] = { talents: m.both ? [0, 1] : [m.talent ? 1 : 0], gift: true };
    });
  }
  function hasMastery(a) { return !!a && (S.mastery === a || S.masteries.indexOf(a) >= 0); }
  // What a mastery bought with XP still needs, or "" (GM override lifts the Tier and the talents)
  function masteryNeeds(a) {
    var m = S.abilities[a];
    if (!m) return "Learn the ability first.";
    if (S.override) return "";
    return S.tier < 5 ? "Buying a mastery needs Tier V." : m.talents.length < 2 ? "Buying a mastery needs both of the ability's talents." : "";
  }
  // Tapping a mastery takes the free one if it's unused (below Tier V it moves there), or buys it.
  function masteryFree(a) { return S.tier >= 4 && (S.mastery === a || S.masteries.indexOf(a) < 0 && (!S.mastery || S.tier < 5 && !S.override)); }
  function masteryWhy(a) {
    if (S.masteries.indexOf(a) >= 0) return lockedWhy("mastery", a);
    if (masteryFree(a)) return "";
    var need = masteryNeeds(a);
    return need ? need + (S.mastery ? " Your free one is on " + S.mastery + ": take it off there to use it here." : "") : xpBlock(MASTERY_COST, "A mastery");
  }
  function talentPrice(m, n) { return TALENT_COST * Math.max(0, n - (m.gift ? 1 : 0)); }
  function talentText(a, m) {
    var l = (m && m.talents || []).map(function (i) { return a.talents[i]; });
    return l.length ? " Talent" + (l.length > 1 ? "s" : "") + ": " + l.join("; ") + "." : "";
  }

  // A mastery that asks for a choice (Still Mind: one status you're immune to). Play mode reads the
  // choice from the brackets after the mastery's text.
  function masteryPicks(a) {
    if (!/one of these, chosen/.test(a.mastery || "")) return [];
    return ["Dazed", "Pacified", "Hatred"].concat(S.abilities[a.name] && S.abilities[a.name].talents.indexOf(1) >= 0 ? ["Stunned"] : []);
  }
  function masteryPick(a) { var l = masteryPicks(a), m = S.abilities[a.name]; return m && l.indexOf(m.pick) >= 0 ? m.pick : l[0] || ""; }
  function masteryText(a) { var q = masteryPick(a); return a.mastery + (q ? " (" + q + ")" : ""); }
  function masterySelect(a) {
    var q = masteryPick(a);
    return q ? '<label class="kc-field"><span>You\'re immune to</span><select data-k="mpick" data-i="' + esc(a.name) + '"' + (lockedWhy("mastery", a.name) ? " disabled" : "") + ">" + masteryPicks(a).map(function (s) { return opt(s, s, s === q); }).join("") + "</select></label>" : "";
  }

  function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }

  // ---- What fills the other hand (equipment.md#what-you-hold). k: empty, shield, weapon or relic
  function noHand() { return { k: "empty", name: "", size: "Light", tags: [], kinds: [] }; }
  // what a relic of theirs is, if it's something to hold: "held", "shield" or ""
  function relicHeld() {
    if (artifactRating() < 2 || S.weapon.relic || S.relicArmour) return "";
    var s = relicSample(); return s ? s.held : S.relic.held ? "held" : "";
  }
  function twoHanded() { return S.weapon.tags.indexOf("Two-handed") >= 0; }
  function handNow() { return twoHanded() ? { k: "full", name: "", tags: [], kinds: [] } : S.hand; }
  // a tag only for a main weapon, or one a second weapon can't bring along
  function secondTag(t) { return ["Two-handed", "Flame", "Scattershot", "Worn"].indexOf(t) < 0; }
  function handText() {
    var h = handNow(), r = relicHeld();
    return h.k === "shield" ? (r === "shield" ? S.relicName || relicSample().name : h.name || "shield") : h.k === "weapon" ? (h.name || "second weapon") + (h.tags.length ? " (" + h.tags.join(", ") + ")" : "") : h.k === "relic" ? S.relicName || (relicSample() || {}).name || "relic" : "";
  }
  function normalizeHand() {
    var old = !isObj(S.hand), h = old ? {} : S.hand, w = S.weapon, was = noHand(), had = function (t) { return w.tags.indexOf(t) >= 0; };
    if (!Array.isArray(w.tags)) w.tags = [];
    S.hand = Object.assign(was, { k: HANDS.some(function (x) { return x[0] === h.k; }) ? h.k : "empty", name: typeof h.name === "string" ? h.name : "", size: byName(D.equipment.sizes, h.size) ? h.size : "Light",
      tags: (Array.isArray(h.tags) ? h.tags : []).filter(function (t) { return byName(D.equipment.tags, t) && secondTag(t); }), kinds: (Array.isArray(h.kinds) ? h.kinds : []).filter(function (k) { return KINDS.indexOf(k) >= 0; }) });
    // Shield was a weapon tag until 31 December 2026, and Paired a tag of the main weapon that stood for both
    if (had("Shield")) S.hand = Object.assign(noHand(), { k: "shield" });
    else if (old && had("Paired")) S.hand = Object.assign(noHand(), { k: "weapon", size: w.size, tags: ["Paired"], kinds: (w.kinds || []).slice() });
    w.tags = w.tags.filter(function (t) { return t !== "Shield" && !(old && t === "Paired"); });
    if (!S.override) S.hand.tags = S.hand.tags.slice(0, 2);
    if (old && S.hand.k === "empty" && relicHeld()) S.hand.k = relicHeld() === "shield" ? "shield" : "relic";
    if (S.hand.k === "relic" && relicHeld() !== "held") S.hand.k = "empty";
  }

  function normalize() {
    // the blunderbuss from before it had Scattershot (30 December 2026)
    if (isObj(S.weapon) && S.weapon.name === "Blunderbuss" && S.weapon.ranged && Array.isArray(S.weapon.tags)) S.weapon.tags = S.weapon.tags.map(function (t) { return t === "Point-Blank" ? "Scattershot" : t; });
    // Reach was a weapon tag until 31 December 2026
    if (isObj(S.weapon) && Array.isArray(S.weapon.tags)) S.weapon.tags = S.weapon.tags.filter(function (t) { return t !== "Reach"; });
    if (!modelOf(S.model)) S.model = "";
    S.icon = ICON.clean(S.icon);
    if (!Array.isArray(S.words)) S.words = [];
    if (!Array.isArray(S.deep)) S.deep = [];
    if (!Array.isArray(S.workings)) S.workings = [];
    if (!Array.isArray(S.arts)) S.arts = [];
    migrateArtTrees();
    if (!byName(A.implements, S.implement)) S.implement = "";
    if (!isObj(S.artRoads)) S.artRoads = {};
    if (!path(S) || pathBlock(S.path)) { S.path = D.paths[0].name; S.discipline = ""; }
    if (!disc(S) || disc(S).path !== S.path) { S.discipline = discsFor(S.path)[0].name; S.abilities = {}; S.lost = []; }
    if (!origin(S)) S.origin = D.origins[0].name;
    var o = origin(S);
    var sp0 = isObj(S.species) ? S.species : {};
    S.species = {};
    ["name", "job"].forEach(function (k) { S.species[k] = typeof sp0[k] === "string" ? sp0[k] : ""; });
    if (o.species) {
      if (S.people !== OWN && !byName(o.species, S.people)) S.people = o.species[0].name;
    }
    S.tier = Math.min(5, Math.max(1, +S.tier || 1));
    migrateTalents(S.abilities);
    if (S.adv && S.adv.base) migrateTalents(S.adv.base.abilities);
    var d = disc(S);
    S.lost = (Array.isArray(S.lost) ? S.lost : []).filter(function (l) { return isObj(l) && typeof l.n === "string"; });
    if (S.discipline === "Juggernaut") rollingThunder();
    if (S.discipline === "The Hunter") { renameAbility("Hamstring", "Bring It Down"); renameAbility("Deep Mark", "Pack Tactics"); }
    if (S.discipline === "Belligerent Knight") renameAbility("Belligerent Oath", "Open Wound"); // 28 December 2026
    if (S.discipline === "Wall of Throne") renameAbility("Oath of Service", "Sworn Ground"); // 29 December 2026
    if (S.discipline === "The Boss") { renameAbility("Turf", "You'll Pay for That"); renameAbility("Protection Money", "Hands Off My Crew"); } // the same day
    Object.keys(S.abilities).forEach(function (a) {
      var ab = byName(d.abilities, a);
      if (!ab) { S.lost.push({ n: a, gift: !!S.abilities[a].gift }); delete S.abilities[a]; }
      else if (rungWhy(ab)) delete S.abilities[a];
    });
    if (S.tier < 4 || !S.abilities[S.mastery]) S.mastery = "";
    S.masteries = (Array.isArray(S.masteries) ? S.masteries : []).filter(function (a, i, l) { return l.indexOf(a) === i && a !== S.mastery && !masteryNeeds(a); });
    migrateNodes(S.nodes);
    if (S.adv && S.adv.base) migrateNodes(S.adv.base.nodes);
    newRoads();
    newRings();
    newTouch();
    newWeb();
    newCircle();
    newSea();
    newPoint();
    newWings();
    newFire();
    newWall();
    newHeart();
    newMoon();
    newSpiral();
    newFlake();
    newBow();
    newEight();
    newChains();
    newRain();
    newShard();
    newPlant();
    newEyes();
    newCuts();
    newSwings();
    newOak();
    newStairs();
    newPalms();
    // the stance you fight in, renamed since
    var oldStance = ((D.legacyNodes || {})[formTree(S.form)] || {})[formStance(S.form)];
    if (oldStance) S.form = formTree(S.form) + "::" + oldStance;
    pruneArt();
    if (S.oldVatra) artColours().forEach(function (c) { if (c !== homeColour() && !S.artRoads[c]) S.artRoads[c] = { old: true }; });
    delete S.oldVatra;
    if (!isObj(S.gave)) S.gave = {};
    if (!isObj(S.gaveNote)) S.gaveNote = {};
    if (typeof S.clan !== "string") S.clan = "";
    normalizeRelic();
    normalizeHand();
    S.loadout = S.loadout.map(function (id) {
      var m = /^t:(.+):([^:]+)$/.exec(id), map = m && (D.legacyNodes || {})[m[1]];
      return map && Object.prototype.hasOwnProperty.call(map, m[2]) ? "t:" + m[1] + ":" + map[m[2]] : id;
    });
    prune();
    var forms = formsWorn();
    // too heavily dressed for the stance they picked: another one, until the armour comes off
    if (S.formWant && forms.indexOf(S.formWant) >= 0) S.form = S.formWant;
    if (S.formWant === S.form || formOptions().indexOf(S.formWant) < 0) S.formWant = "";
    if (forms.indexOf(S.form) < 0) {
      if (formOptions().indexOf(S.form) >= 0 && !S.formWant) S.formWant = S.form;
      S.form = forms.filter(function (f) { return formTree(f) === formTree(S.form); })[0] || forms[0] || "";
    }
    var cands = loadoutCandidates().map(function (c) { return c.id; });
    S.loadout = S.loadout.filter(function (id) { return cands.indexOf(id) >= 0; });
    if (!S.override) S.loadout = S.loadout.slice(0, LOADOUT_MAX);
    var maxTags = S.weapon.relic && artifactRating() >= 2 ? 3 : 2;
    if (!S.override) S.weapon.tags = S.weapon.tags.slice(0, maxTags);
    if (!Array.isArray(S.weapon.kinds)) S.weapon.kinds = guessKinds(S.weapon);
    S.weapon.kinds = oneKind(S.weapon);
    S.hand.kinds = oneKind(S.hand);
    if (artifactRating() < 2) { S.weapon.relic = false; S.relicArmour = false; }
    // Actions: 0 to 5. Dots past the free ones, and every dot above 3, are bought with XP (see xp()).
    D.actions.forEach(function (a) { S.actions[a.name] = Math.max(0, Math.min(+S.actions[a.name] || 0, ACTION_TOP)); });
    S.ideals = [0, 1, 2].map(function (i) { return String((Array.isArray(S.ideals) && S.ideals[i]) || ""); });
    S.burdens = (Array.isArray(S.burdens) ? S.burdens : []).filter(isObj).slice(0, BURDEN_MAX).map(function (b) {
      var on = (Array.isArray(b.on) ? b.on : []).slice(0, 2);
      return { t: String(b.t || ""), on: [0, 1].map(function (i) { return byName(D.actions, on[i]) && (i === 0 || on[1] !== on[0]) ? on[i] : ""; }) };
    });
    S.meritStory = Math.max(0, Math.round(+S.meritStory || 0));
    S.relicsOther = artifactRating() < 2 ? 0 : Math.min(5, Math.max(0, Math.round(+S.relicsOther || 0)));
    // Attributes: 1 to 5 at every Tier.
    D.attributes.forEach(function (a) {
      var v = Math.round(+S.attributes[a.name] || 2);
      S.attributes[a.name] = Math.max(1, Math.min(S.override ? ATTR_TOP : attrMax(), v));
    });
    // From the first level-up on, remember which dots were free: a dot bought later costs what it cost.
    if (!isObj(S.attrOld)) S.attrOld = {};
    if (!Array.isArray(S.flameOld)) S.flameOld = [];
    if (S.respread) S.attrPlaced = null;
    else if (isObj(S.attrPlaced)) S.attrPlaced = freeDots(S.attributes);
    else S.attrPlaced = S.adv && S.adv.base ? freeDots(S.adv.base.attributes || S.attributes) : null;
    if (!Array.isArray(S.specialties)) S.specialties = [];
    S.specialties = S.specialties.filter(function (q) { return q && typeof q === "object"; }).map(function (q) {
      return { a: byName(D.actions, q.a) ? q.a : D.actions[0].name, t: String(q.t || "") };
    });
  }

  // ------------------------------------------------------------ Words of the Art
  // The Art isn't a tree: verbs and subjects are bought one at a time (S.words),
  // every known verb works with every known subject as a spell, Words can be
  // deepened (S.deep), and workings are learned on their own (S.workings).
  // Spells go in the loadout as "s:Verb|Subject".
  function verb(n) { return byName(A.verbs, n); }
  function subject(n) { return byName(A.subjects, n); }
  function working(n) { return byName(A.workings, n); }
  // PERISH and FALL: one Word each, learned whole, with no verb or subject behind it (art.md, Words of power)
  function power(n) { return byName(A.power, n); }
  function wordInfo(n) { return verb(n) || subject(n) || power(n); }
  // Until January 2027 PERISH was Cut + Flesh, FALL was Bind + Flesh, and a Word-Smith began with Cut and Bind.
  // Whoever had them keeps them all for nothing: S.gift holds the Words that never cost XP
  function wholeWords() {
    if (S.whole === 1) return;
    S.whole = 1;
    if (!artOpen()) return;
    var smith = S.path === "Art" && S.discipline === "Word-Smith", flesh = S.words.indexOf("Flesh") >= 0;
    S.gift = A.power.map(function (w) { return smith ? w.verb : flesh && S.words.indexOf(w.verb) >= 0 ? w.name : ""; }).filter(function (w) { return w && S.words.indexOf(w) < 0; });
    S.words = S.gift.concat(S.words);
    if (S.adv && S.adv.base && Array.isArray(S.adv.base.words)) S.adv.base.words = S.gift.concat(S.adv.base.words);
    S.loadout = (S.loadout || []).map(function (id) { var w = A.power.filter(function (q) { return id === "s:" + q.verb + "|Flesh"; })[0]; return w && (smith || flesh) ? "w:" + w.name : id; });
  }
  function gifted(w) { return S.gift.indexOf(w) >= 0 && (!verb(w) || S.discipline === "Word-Smith"); }
  function artOpen() { return !pathBlock("Art") && (S.path === "Art" || !!S.artOpen); }
  function freeWordsFor() { var f = (A.freeWords || {})[S.discipline]; return S.path === "Art" && f ? f.verbs : []; }
  function knownWords() {
    if (!artOpen()) return [];
    var mine = freeWordsFor().concat(S.words);
    return A.verbs.concat(A.subjects, A.power).map(function (x) { return x.name; }).filter(function (w) { return mine.indexOf(w) >= 0; });
  }
  function knows(w) { return knownWords().indexOf(w) >= 0; }
  function isDeep(w) { return S.deep.indexOf(w) >= 0 && knows(w); }
  // ---- A subject with an art of its own (Space, art.md#the-art-of-space), and crossings: one verb and two subjects.
  // S.arts holds the names they've bought. Each is an ability of its own, "x:Name" in the loadout; an upgrade adds to its spell
  function artNodes(sub) { return (A.arts || {})[sub] || []; }
  function artNode(n) {
    var out = null;
    Object.keys(A.arts || {}).forEach(function (sub) { artNodes(sub).forEach(function (x) { if (x.name === n) out = Object.assign({ subject: sub }, x); }); });
    if (byName(A.powerUps, n)) return Object.assign({}, byName(A.powerUps, n));
    return out || (byName(A.crossings || [], n) ? Object.assign({ crossing: true }, byName(A.crossings, n)) : null);
  }
  function hasArt(n) { return S.arts.indexOf(n) >= 0; }
  // what they still need to know or have before an ability opens, or ""
  function artNeeds(x) {
    var miss = (x.word ? [x.word] : x.crossing ? x.words : [x.subject].concat(x.verb || [])).filter(function (w) { return !knows(w); });
    if (miss.length) return "Learn " + miss.join(" and ") + " first" + (x.of && miss.indexOf(x.verb) >= 0 ? ": it changes " + x.of : "") + ".";
    var g = (x.needs || []).filter(function (alts) { return !alts.some(function (a) { return hasArt(a.n); }); });
    return g.length ? "Needs " + g.map(function (alts) { return alts.map(function (a) { return a.n; }).join(" or "); }).join(", and ") + "." : "";
  }
  function artGate(n) {
    var x = artNode(n);
    if (!x) return "That isn't in the rules any more.";
    if (pathBlock("Art")) return pathBlock("Art");
    if (!artOpen()) return "Open the Art first.";
    if (hasArt(n)) return "";
    if (artNeeds(x)) return artNeeds(x);
    if (!S.override && S.tier < x.tier) return "Needs Tier " + ROMAN[x.tier] + ".";
    return xpBlock(x.xp, n);
  }
  // a crossing keeps its name to itself until they know both its subjects
  function crossingShown(x) { return knows(x.words[1]) && knows(x.words[2]); }
  function pruneArts() {
    for (var n = -1; n !== S.arts.length;) {
      n = S.arts.length;
      S.arts = S.arts.filter(function (a, i) { var x = artNode(a); return x && S.arts.indexOf(a) === i && !artNeeds(x) && (S.override || x.tier <= S.tier); });
    }
  }
  function artUps(spell) { return S.arts.map(artNode).filter(function (x) { return x && x.of === spell; }); }
  function artActives() { return S.arts.map(artNode).filter(function (x) { return x && x.type !== "Upgrade"; }); }
  function artText(x) { return x.text + (x.tier >= 4 && !x.crossing && !x.of ? " Needs Halo 6." : ""); }
  function artSub(x) { return x.word ? "Word of power" : x.crossing ? "Crossing · " + x.words.join(" + ") : "The art of " + x.subject; }
  function deepTier(w) { return Math.min(5, wordInfo(w).tier + A.deepTiers); }
  function homeColour() {
    if (S.path === "Art") return disc(S).colour || "";
    var first = S.words.map(subject).filter(Boolean)[0];
    return first ? first.colour : "";
  }
  function artFormOf(c) { return A.forms.filter(function (f) { return f.colour === c; })[0] || null; }
  function artForm(f) { return f && f.indexOf("art:") === 0 ? artFormOf(f.slice(4)) : null; }
  function formLabel(f) { var af = artForm(f); return af ? af.colour + " Art" : formTree(f); }

  // What each bought Word cost: the first subject of your home colour is free
  // (an Art Path's free subject, or the one that came with opening the Art), and
  // a free verb from Tier II (the Word-Smith's) makes the first other verb free.
  function wordCosts() {
    var out = {}, met = {}, home = homeColour(), freeSub = false, f = (A.freeWords || {})[S.discipline], freeVerb = S.path === "Art" && f && f.rung2 && S.tier >= 2;
    S.words.forEach(function (w) {
      var sb = subject(w);
      if (gifted(w)) out[w] = 0;
      else if (power(w)) out[w] = 3;
      else if (sb && !freeSub && sb.colour === home) { out[w] = 0; freeSub = true; }
      else if (!sb && freeVerb) { out[w] = 0; freeVerb = false; }
      else if (sb && sb.colour !== home && !met[sb.colour]) { out[w] = roadCost(sb.colour); met[sb.colour] = 1; }
      else out[w] = 3;
    });
    return out;
  }
  // The first subject of a colour that isn't theirs comes by a road (art.md, A new colour).
  // S.artRoads: { colour: { road, old } }. old: a vatra from before there were roads, who paid 3 XP and pays no more.
  function needsRoad(c) { return artOpen() && !!homeColour() && c !== homeColour() && S.origin !== "Devil"; }
  function roadOf(c) { return byName(A.roads, (S.artRoads[c] || {}).road); }
  function roadCost(c) {
    var r = S.artRoads[c] || {};
    return r.old ? 3 : S.origin === "Devil" ? A.devilRoad : roadOf(c) ? roadOf(c).xp : 3;
  }
  function roadLocked(c) {
    if (!S.adv || S.override || !roadOf(c)) return "";
    return (S.adv.base.words || []).some(function (w) { return (subject(w) || {}).colour === c; }) ? lockedWhy("word", S.adv.base.words.filter(function (w) { return (subject(w) || {}).colour === c; })[0]) : "";
  }
  // why they can't take this road now, or "": changing one can cost XP they've spent
  function roadWhy(c, name) {
    if ((S.artRoads[c] || {}).road === name) return "";
    if (roadLocked(c)) return roadLocked(c);
    if ((S.artRoads[c] || {}).old || !knownWords().some(function (w) { return (subject(w) || {}).colour === c; })) return "";
    return xpBlock(byName(A.roads, name).xp - roadCost(c), "This road");
  }
  function wordCost(w) {
    if (S.words.indexOf(w) >= 0) return wordCosts()[w];
    if (gifted(w)) return 0;
    if (power(w)) return 3;
    var c = wordCosts(), used = S.words.filter(function (x) { return c[x] === 0 && !gifted(x); }).map(function (x) { return !!subject(x); });
    var sb = subject(w), home = homeColour();
    if (sb && used.indexOf(true) < 0 && (!home || sb.colour === home)) return 0;
    var f = (A.freeWords || {})[S.discipline];
    if (!sb && S.path === "Art" && f && f.rung2 && S.tier >= 2 && used.indexOf(false) < 0) return 0;
    if (sb && home && sb.colour !== home && artColours().indexOf(sb.colour) < 0) return roadCost(sb.colour);
    return 3;
  }
  function artCost() {
    if (!artOpen()) return { total: 0 };
    var c = wordCosts(), total = S.path !== "Art" && S.artOpen ? A.openCost : 0;
    S.words.forEach(function (w) { total += c[w] || 0; });
    total += A.deepCost * S.deep.length + 3 * S.workings.length;
    S.arts.forEach(function (n) { total += (artNode(n) || { xp: 0 }).xp; });
    return { total: total };
  }
  function openGate() { return pathBlock("Art") || (S.path === "Art" ? "" : lockedWhy("open") ? "" : xpBlock(A.openCost, "Opening the Art")); }
  function powerShut(x) { return homeColour() === x.colour || artColours().indexOf(x.colour) >= 0 ? "" : "Learn a " + x.colour + " subject first."; }
  function wordGate(w) {
    var info = wordInfo(w);
    if (!info) return "That Word isn't in the rules any more.";
    if (pathBlock("Art")) return pathBlock("Art");
    if (!artOpen()) return "Open the Art first.";
    if (knows(w)) return "";
    if (!S.override && S.tier < info.tier) return "Needs Tier " + ROMAN[info.tier] + ".";
    if (power(w)) return powerShut(info) || xpBlock(wordCost(w), "This Word");
    if (info.colour && needsRoad(info.colour) && !roadOf(info.colour) && artColours().indexOf(info.colour) < 0) return "First pick where your " + info.colour + " Art comes from, on the subject's card.";
    return xpBlock(wordCost(w), "This Word");
  }
  function deepGate(w) {
    if (!knows(w)) return "Learn the Word first.";
    if (isDeep(w)) return "";
    if (power(w)) return "A Word of power is never deepened.";
    if ((subject(w) || {}).art) return w + " has an art of its own instead.";
    if (!S.override && S.tier < deepTier(w)) return "Deepening " + w + " needs Tier " + ROMAN[deepTier(w)] + ".";
    return xpBlock(A.deepCost, "Deepening a Word");
  }
  function workingGate(n) {
    var wk = working(n);
    if (!wk) return "That working isn't in the rules any more.";
    if (!artOpen()) return "Open the Art first.";
    if (S.workings.indexOf(n) >= 0) return "";
    if (!S.override && S.tier < wk.tier) return "The " + wk.circle + " needs Tier " + ROMAN[wk.tier] + ".";
    if (!workingMet(wk)) {
      var miss = wk.words.filter(function (w) { return !knows(w); });
      return wk.deep || !miss.length ? "Needs " + wk.asks + "." : "Needs the Word" + (miss.length > 1 ? "s " : " ") + miss.join(" and ") + ".";
    }
    return xpBlock(3, "This working");
  }
  // do they know what a working asks for: its Words, any subject of a colour, deepened if it says so
  function workingMet(wk) {
    // a subject with an art of its own counts as deepened from the first of its abilities
    var ok = !wk.deep ? knows : function (w) { return knows(w) && (isDeep(w) || artNodes(w).some(function (x) { return hasArt(x.name); })); };
    return wk.words.every(ok) && wk.anyOf.every(function (c) { return A.subjects.some(function (x) { return x.colour === c && wk.words.indexOf(x.name) < 0 && ok(x.name); }); });
  }
  function pruneArt() {
    if (!artOpen()) { S.artOpen = false; S.words = []; S.deep = []; S.workings = []; S.arts = []; return; }
    wholeWords();
    var fw = freeWordsFor();
    S.words = S.words.filter(function (w, i) { var info = wordInfo(w); return info && fw.indexOf(w) < 0 && S.words.indexOf(w) === i && (S.override || info.tier <= S.tier); });
    S.words = S.words.filter(function (w) { return !power(w) || !powerShut(power(w)); });
    // A subject with an art of its own (Space, Self, Sight, Time since 31 December 2026) was deepened with one 3 XP purchase before. The XP comes back
    [S.deep, S.adv && S.adv.base && S.adv.base.deep || []].forEach(function (l) { for (var i = l.length - 1; i >= 0; i--) if ((subject(l[i]) || {}).art) { if (S.artRefund === true || !S.artRefund) S.artRefund = []; if (S.artRefund.indexOf(l[i]) < 0) S.artRefund.push(l[i]); l.splice(i, 1); } });
    S.deep = S.deep.filter(function (w, i) { return knows(w) && S.deep.indexOf(w) === i && (S.override || deepTier(w) <= S.tier); });
    pruneArts();
    S.workings = S.workings.filter(function (n, i) {
      var wk = working(n);
      return wk && S.workings.indexOf(n) === i && (S.override || wk.tier <= S.tier) && workingMet(wk);
    });
  }
  function spellObj(v, sb) {
    var key = v.name + "|" + sb.name, sp = A.spells[key];
    return { id: "s:" + key, name: sp.name, verb: v.name, subject: sb.name, colour: sb.colour, type: v.type, slot: v.slot, cost: v.cost, text: sp.text };
  }
  function powerObj(w) { return { id: "w:" + w.name, name: w.name, verb: w.verb, subject: "", word: true, colour: w.colour, type: w.type, slot: w.slot, cost: w.cost, text: w.text }; }
  function madeOf(sp) { return sp.word ? "Word of power" : sp.verb + " + " + sp.subject; }
  function spells() {
    var out = [];
    if (!artOpen()) return out;
    A.power.forEach(function (w) { if (knows(w.name)) out.push(powerObj(w)); });
    A.subjects.forEach(function (sb) {
      if (!knows(sb.name)) return;
      A.verbs.forEach(function (v) { if (knows(v.name)) out.push(spellObj(v, sb)); });
    });
    return out;
  }
  function spellById(id) {
    if (/^w:/.test(id || "")) return power(id.slice(2)) ? powerObj(power(id.slice(2))) : null;
    var m = /^s:([^|]+)\|(.+)$/.exec(id || ""), v = m && verb(m[1]), sb = m && subject(m[2]);
    return v && sb ? spellObj(v, sb) : null;
  }
  function spellText(sp) {
    var t = sp.text + (sp.verb === "Unmake" ? " Once a fight; needs Halo 6." : "");
    if (isDeep(sp.verb)) t += " + Deepened " + sp.verb + ": " + verb(sp.verb).deep;
    if (isDeep(sp.subject)) t += " + Deepened " + sp.subject + ": " + subject(sp.subject).deep;
    artUps(sp.name).forEach(function (x) { t += " + " + x.name + ": " + x.text; });
    return t;
  }
  // Builds saved while the Art had trees: each old colour tree becomes that
  // colour's Words, one Word for each node bought (XP stays about the same).
  function migrateArtTrees() {
    var did = false, tier = Math.min(5, Math.max(1, +S.tier || 1));
    Object.keys(OLD_ART).forEach(function (t) {
      var old = S.nodes && S.nodes[t];
      if (S.adv && S.adv.base && S.adv.base.nodes) delete S.adv.base.nodes[t];
      if (!old) return;
      delete S.nodes[t];
      did = true;
      if (old.indexOf("root") < 0) return;
      if (S.path !== "Art") S.artOpen = true;
      var seq = OLD_ART[t][1], n = old.length - 1;
      if (S.words.indexOf(seq[0]) < 0) S.words.push(seq[0]);
      for (var i = 1; i < seq.length && n > 0; i++) {
        var info = wordInfo(seq[i]);
        if (!info || info.tier > tier || S.words.indexOf(seq[i]) >= 0) continue;
        S.words.push(seq[i]); n--;
      }
      if (formTree(S.form) === t) S.form = "art:" + OLD_ART[t][0];
    });
    if (!did) return;
    S.artNote = true;
    S.loadout = (S.loadout || []).filter(function (id) { return !/^t:(White|Red|Red-White) Art: /.test(id); });
    if (S.adv && S.adv.base) { S.adv.base.words = S.words.slice(); S.adv.base.artOpen = S.artOpen; }
  }
  function randomWords() {
    var col = disc(S).colour, guard = 0;
    S.implement = pick(A.implements).name;
    var subs = shuffle(A.subjects.filter(function (x) { return x.colour === col && x.tier <= S.tier; }));
    if (subs.length) S.words.push(subs[0].name);
    var v0 = shuffle(A.verbs.filter(function (x) { return x.tier <= S.tier && !knows(x.name); }))[0];
    if (v0 && !wordGate(v0.name)) S.words.push(v0.name);
    while (guard++ < 30) {
      var opts = A.verbs.concat(A.subjects.filter(function (x) { return x.colour === col; })).map(function (x) { return x.name; })
        .filter(function (w) { return !knows(w) && !wordGate(w); });
      if (!opts.length) break;
      S.words.push(pick(opts));
    }
  }

  // Spell finder: every spell, with what it would take to cast it. Missing
  // Words are priced in order (the first one may be the free subject).
  var spellQuery = "", spellNear = false;
  function spellPlan(v, sb) {
    var miss = [v.name, sb.name].filter(function (w) { return !knows(w); }), added = [], cost = 0, why = "";
    var vatra = artOpen() && homeColour() && sb.colour !== homeColour() && artColours().indexOf(sb.colour) < 0 && miss.indexOf(sb.name) >= 0;
    miss.forEach(function (w) {
      if (why) return;
      var g = wordGate(w);
      if (g) { why = /XP and you have/.test(g) ? "" : g; if (why) return; }
      cost += wordCost(w);
      S.words.push(w); added.push(w);
    });
    added.forEach(function () { S.words.pop(); });
    if (!why && miss.length) why = xpBlock(cost, "Learning " + miss.join(" and "));
    return { miss: miss, cost: cost, why: why, vatra: vatra };
  }
  function spellFinder() {
    var rows = [];
    A.subjects.forEach(function (sb) {
      A.verbs.forEach(function (v) {
        var o = spellObj(v, sb), pl = spellPlan(v, sb);
        rows.push({ o: o, pl: pl, tier: Math.max(v.tier, sb.tier), q: (o.name + " " + o.verb + " " + o.subject + " " + o.colour + " " + o.type + " " + o.text).toLowerCase() });
      });
    });
    A.power.forEach(function (w) {
      var o = powerObj(w), g = knows(w.name) ? "" : wordGate(w.name);
      rows.push({ o: o, pl: { miss: knows(w.name) ? [] : [w.name], cost: wordCost(w.name), why: g }, tier: w.tier, q: (o.name + " word of power " + o.colour + " " + o.type + " " + o.text).toLowerCase() });
    });
    rows.sort(function (a, b) { return a.pl.miss.length - b.pl.miss.length || (a.pl.why ? 1 : 0) - (b.pl.why ? 1 : 0); });
    var h = '<div class="kc-sfind-bar"><p class="kc-hint">Tap a name to see it on the wheel.</p>' + chip(spellNear, "spellnear", "", "Only one Word away", "Hide spells that need two Words you don't know", "") + "</div>";
    h += '<div class="kc-sfind">';
    rows.forEach(function (r) {
      var o = r.o, pl = r.pl, known = !pl.miss.length;
      var status = known ? '<span class="kc-pill ok">Known</span>' :
        '<span class="kc-pill">Needs ' + esc(pl.miss.join(" + ")) + "</span>" + (pl.why ? "" : '<span class="kc-cost">' + (pl.cost ? pl.cost + " XP" : "free") + "</span>");
      var btn = known ? "" : '<button type="button" class="kc-btn kc-small' + (pl.why ? " no" : " primary") + '"' + (o.word ? attrs("word", o.name) : attrs("learnspell", o.verb + "|" + o.subject)) + blocked(pl.why) +
        ">Learn " + esc(pl.miss.join(" and ")) + (pl.cost ? " · " + pl.cost + " XP" : "") + "</button>";
      h += '<div class="kc-sfind-row' + (known ? " on" : pl.why ? " no" : "") + '" data-q="' + esc(r.q) + '" data-miss="' + pl.miss.length + '"' + (spellNear && pl.miss.length > 1 ? " hidden" : "") + ">" +
        '<div class="kc-sfind-h"><button type="button" class="kc-sgo"' + (o.word ? attrs("powersel", o.name) : attrs("spellgo", o.verb + "|" + o.subject)) + ">" + esc(o.name) + "</button>" + typeBadge(o.type) + slotBadge(o) + typeBadge(o.colour) + '<span class="kc-card-s">' + esc(madeOf(o)) + " · Tier " + ROMAN[r.tier] + "</span>" + status + "</div>" +
        '<p class="kc-abil-t">' + esc(o.text) + (pl.vatra ? " <b>Learning " + esc(o.subject) + " makes you a vatra.</b>" : "") + (pl.why ? ' <span class="kc-dim">(' + esc(pl.why) + ")</span>" : "") + "</p>" + btn + "</div>";
    });
    return h + '</div><p class="kc-hint kc-sfind-none" hidden>No spell matches.</p>';
  }
  function filterSpells() {
    var q = spellQuery.trim().toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
    Array.prototype.forEach.call(root.querySelectorAll(".kc-sfind-row"), function (r) {
      var t = r.getAttribute("data-q"), ok = q.every(function (w) { return t.indexOf(w) >= 0; }) && !(spellNear && +r.getAttribute("data-miss") > 1);
      r.hidden = !ok; if (ok) shown++;
    });
    var none = root.querySelector(".kc-sfind-none"); if (none) none.hidden = shown > 0;
  }

  // ---- the art of Space, drawn as what it does: a world split in two halves that don't meet, Here and There.
  // Where everything stands, on a computer and on a phone, by name. It's one picture, so a new ability needs a place in both.
  var SPACE_AT = {
    wide: { w: 1000, h: 800, bw: 168, bh: 64, at: { Space: [500, 66], "Fold Aside": [106, 212], Doorway: [292, 212], Fold: [500, 225], "Distance Cut": [708, 238], "Knot of Distance": [894, 238], "Wrong Door": [106, 356], "The Door Stays Open": [292, 356], Annihilation: [500, 369],
      "Open Cut": [708, 382], "Tied Together": [894, 382], "Here and There": [500, 526], "There Is No Distance": [500, 660], "The Room Between": [199, 606], "The Long Hall": [801, 606], "The Long Look": [199, 706], "Heart in Hand": [801, 706] } },
    tall: { w: 360, h: 770, bw: 104, bh: 56, at: { Space: [180, 54], "Fold Aside": [62, 136], "Distance Cut": [298, 150], Fold: [180, 143], "Wrong Door": [62, 216], "Open Cut": [298, 230], Doorway: [62, 316], "Knot of Distance": [298, 330], Annihilation: [180, 323],
      "The Door Stays Open": [62, 396], "Tied Together": [298, 410], "Here and There": [180, 500], "There Is No Distance": [180, 590], "The Room Between": [62, 590], "The Long Hall": [298, 590], "The Long Look": [62, 694], "Heart in Hand": [298, 694] } }
  };
  var artSel = "", artTab = "";
  // the art on show: the one they picked, else the first of their own subjects that has one
  function artShown() {
    var home = homeColour(), ok = function (x) { return knows(x.name); };
    return artTab || (A.subjects.filter(ok)[0] || A.subjects.filter(function (x) { return x.colour === home; })[0] || A.subjects[0]).name;
  }
  function spaceBack(tall) {
    var L = SPACE_AT[tall ? "tall" : "wide"], P = L.at, W = L.w, H = L.h, c = W / 2, id = tall ? "kcst" : "kcsw", B = "#0c0c0e", Wh = "#fbfbf9", G = "#8a8a90", w = L.bw / 2;
    var cy = tall ? 300 : 372, r = tall ? 168 : 330, sl = tall ? 14 : 34, cu = function (y) { return c + (tall ? 10 : 34) * (1 - 2 * y / H); };
    function ln(d, k, more) { return '<path d="' + d + '" fill="none" stroke="' + k + '" stroke-width="' + (tall ? 2 : 3) + '"' + (more || "") + "/>"; }
    function rings(y, a, b) { return '<circle cx="' + c + '" cy="' + y + '" r="' + r + '" fill="' + a + '"/><circle cx="' + c + '" cy="' + y + '" r="' + r * 0.62 + '" fill="' + b + '"/><circle cx="' + c + '" cy="' + y + '" r="' + r * 0.3 + '" fill="' + a + '"/>'; }
    var o = '<svg viewBox="0 0 ' + W + " " + H + '" aria-hidden="true"><rect width="' + W + '" height="' + H + '" fill="#e9e9e5"/><clipPath id="' + id + 'a"><path d="M0 0H' + cu(0) + "L" + cu(H) + " " + H + 'H0Z"/></clipPath><clipPath id="' + id + 'b"><path d="M' + W + " 0H" + cu(0) + "L" + cu(H) + " " + H + "H" + W + 'Z"/></clipPath>' +
      '<g clip-path="url(#' + id + 'a)">' + rings(cy, Wh, "#e2e2dd") + '</g><g clip-path="url(#' + id + 'b)"><rect width="' + W + '" height="' + H + '" fill="' + B + '"/>' + rings(cy + sl, "#2a2a2f", "#121215") + "</g>" + ln("M" + cu(0) + " 0L" + cu(H) + " " + H, "#fff");
    function x(n) { return P[n][0]; } function y(n) { return P[n][1]; }
    var hy = y("Here and There");
    if (tall) {
      var gl = 121, gr = 239, y0 = y("Space") + 14, l = x("Fold Aside"), rt = x("Distance Cut");
      o += ln("M" + (c - w) + " " + y0 + "H" + gl + "V" + y("Doorway") + "H" + (l + w) + "M" + gl + " " + y("Fold Aside") + "H" + (l + w), B) + ln("M" + (c + w) + " " + y0 + "H" + gr + "V" + y("Knot of Distance") + "H" + (rt - w) + "M" + gr + " " + y("Distance Cut") + "H" + (rt - w), Wh) +
        ln("M" + l + " " + y("Fold Aside") + "V" + y("Wrong Door") + "M" + l + " " + y("Doorway") + "V" + y("The Door Stays Open"), B) + ln("M" + rt + " " + y("Distance Cut") + "V" + y("Open Cut") + "M" + rt + " " + y("Knot of Distance") + "V" + y("Tied Together"), Wh) +
        ln("M" + (l - w) + " " + y("Wrong Door") + "H4V" + hy + "H" + c + "M" + l + " " + y("The Door Stays Open") + "V" + hy, B) + ln("M" + (rt + w) + " " + y("Open Cut") + "H356V" + hy + "H" + c + "M" + rt + " " + y("Tied Together") + "V" + hy, Wh) + ln("M" + gl + " " + y("Doorway") + "V" + y("Annihilation") + "H" + c, B);
    } else {
      o += ln("M" + c + " 134H" + x("Fold Aside") + "V" + y("Wrong Door") + "M" + x("Doorway") + " 134V" + y("The Door Stays Open"), B) + ln("M" + c + " 134H" + x("Knot of Distance") + "V" + y("Tied Together") + "M" + x("Distance Cut") + " 134V" + y("Open Cut"), Wh) +
        ln("M" + x("Wrong Door") + " " + y("Wrong Door") + "V" + hy + "H" + c + "M" + x("The Door Stays Open") + " " + y("The Door Stays Open") + "V" + hy, B) + ln("M" + x("Tied Together") + " " + y("Tied Together") + "V" + hy + "H" + c + "M" + x("Open Cut") + " " + y("Open Cut") + "V" + hy, Wh) + ln("M396 134V" + y("Annihilation") + "H" + c, B);
    }
    o += ln("M" + c + " " + y("Space") + "V" + y("Fold"), G) + ln("M" + c + " " + hy + "V" + y("There Is No Distance"), G) + ln("M" + x("The Room Between") + " " + hy + "V" + y("The Room Between"), B) + ln("M" + x("The Long Hall") + " " + hy + "V" + y("The Long Hall"), Wh);
    o += ln("M" + x("The Long Look") + " " + y("The Long Look") + "V" + H, B) + ln("M" + x("Heart in Hand") + " " + y("Heart in Hand") + "V" + H, "#e2454f", ' stroke-dasharray="7 5"');
    var tx = function (px, py, s, k, end, f) { return '<text x="' + px + '" y="' + py + '"' + (end ? ' text-anchor="end"' : "") + ' font-family="Cinzel,serif" font-weight="700" font-size="' + f + '" fill="' + k + '">' + s + "</text>"; };
    return o + tx(tall ? 12 : 30, tall ? 32 : 52, "Here", B, 0, tall ? 20 : 30) + tx(W - (tall ? 12 : 30), tall ? 32 : 52, "There", Wh, 1, tall ? 20 : 30) +
      tx(x("The Long Look") + 8, H - 12, "to Sight", B, 0, tall ? 13 : 16) + tx(x("Heart in Hand") - 10, H - 12, "to Flesh", "#ff8b92", 1, tall ? 13 : 16) + "</svg>";
  }
  // ---- the other arts: one layout, drawn over each art's own picture. Its half on the left (h[0]) and its half on the right (h[1]) are each an idea of it.
  // m draws the picture on a 200 x 200 square: a is the paler tone, b the darker, c the strongest
  var ART_LOOK = {
    Space: { h: ["Here", "There"], say: "It cuts both ways: a gap you close is closed for them too. Half of it moves you, and half changes how far away everyone else is." },
    Self: { h: ["Shade", "Stillness"], say: "It only ever works on you. Shade is what you leave behind when you move, and Stillness is what's left when there's nothing to hit.",
      m: function (a, b) { return [0, 1, 2, 3].map(function (i) { return '<g transform="translate(' + (i * 30 - 45) + " " + i * 4 + ')" fill="' + (i % 2 ? b : a) + '"><circle cx="100" cy="42" r="20"/><path d="M58 190Q58 70 100 70T142 190Z"/></g>'; }).join(""); } },
    Sight: { h: ["Watch", "Veil"], say: "Watch is what you see, and Veil is what they see. The strongest abilities open your eyes and leave you with nowhere to hide.",
      m: function (a, b, c) { return '<path d="M0 100Q100 0 200 100Q100 200 0 100Z" fill="' + a + '"/><circle cx="100" cy="100" r="44" fill="' + b + '"/><circle cx="100" cy="100" r="19" fill="' + c + '"/>'; } },
    Time: { h: ["Before", "After"], say: "Before changes what's already been done, and After changes when the rest arrives. Every moment you take comes out of another one.",
      m: function (a, b) { return '<path d="M30 8H170L104 100L170 192H30L96 100Z" fill="' + a + '"/><path d="M62 52H138L103 98H97ZM42 180L100 128L158 180ZM98 96H102V140H98Z" fill="' + b + '"/>'; } },
    Stone: { h: ["Ground", "Mountain"], say: "Ground is what gives way underfoot, and Mountain is what stands up. What you make stays there, for them as well as for you.",
      m: function (a, b) { return '<path d="M0 200L52 74L84 118L124 14L200 200Z" fill="' + a + '"/>' + '<path d="M124 14L200 200H118L104 120Z" fill="' + b + '"/>' + '<path d="M52 74L84 118L70 200H0Z" fill="' + b + '" opacity=".5"/>'; } },
    Steel: { h: ["Theirs", "Yours"], say: "Theirs turns the metal on your foes, and Yours keeps a weapon nobody can take from you. It does nothing to a bare hand, a wooden staff or a beast's teeth.",
      m: function (a, b) { return [1, -1].map(function (s, i) { return '<g transform="rotate(' + 38 * s + ' 100 100)"><path d="M100 -12L110 10V140H90V10Z" fill="' + (i ? b : a) + '"/><path d="M68 140H132V150H68Z" fill="' + (i ? a : b) + '"/><path d="M95 150H105V190H95Z" fill="' + b + '"/></g>'; }).join(""); } },
    Paper: { h: ["Fold", "Write"], say: "Fold makes things that march and fly, and Write makes words that have to be obeyed. Every piece of it is easy to destroy, so it wins by being cheap and everywhere.",
      m: function (a, b) { return '<path d="M100 96L6 20L78 128Z" fill="' + a + '"/>' + '<path d="M100 96L194 20L122 128Z" fill="' + b + '"/>' + '<path d="M78 128L100 96L122 128L100 176ZM122 128L190 116L146 100Z" fill="' + a + '"/>' + '<path d="M78 128L28 188L92 160Z" fill="' + b + '"/>'; } },
    Air: { h: ["Breath", "Fire"], say: "Breath takes sound away and moves people about, and Fire burns whoever stands in it. Neither knows your friends from your foes.",
      m: function (a, b) { return '<path d="M100 2Q168 70 158 130Q148 194 100 196Q52 194 42 130Q38 96 66 64Q70 92 84 92Q104 60 100 2Z" fill="' + a + '"/>' + '<path d="M102 84Q136 122 128 154Q120 184 100 186Q78 184 74 156Q72 134 88 120Q92 134 98 130Q106 112 102 84Z" fill="' + b + '"/>'; } },
    Flesh: { h: ["Mend", "Ruin"], say: "Mend is what keeps a body going, and Ruin is what ends it. They're the same knowledge, and both of them need you close.",
      m: function (a, b) { return '<path d="M60 200V118L30 84Q24 70 38 70L66 92V28Q72 14 82 28V84L88 12Q98 0 106 12V84L116 22Q126 10 134 24L128 92L144 56Q156 46 162 60L150 132Q146 160 134 170V200Z" fill="' + a + '"/><path d="M80 128Q100 108 122 128T100 168Q84 160 80 128Z" fill="' + b + '"/>'; } },
    Mind: { h: ["Mask", "Thread"], say: "Mask changes what they see, and Thread pulls on what they think. Nothing in it is real, so it lasts only until somebody looks properly.",
      m: function (a, b) { return '<path d="M100 6Q18 6 24 90Q30 160 100 196Z" fill="' + a + '"/><path d="M100 6Q182 6 176 90Q170 160 100 196Z" fill="' + b + '"/><path d="M44 82Q64 62 86 84Q64 96 44 82Z" fill="' + b + '"/><path d="M114 84Q136 62 156 82Q136 96 114 84Z" fill="' + a + '"/><path d="M66 136Q84 150 100 146V154Q80 158 66 136Z" fill="' + b + '"/><path d="M134 154Q118 142 100 146V154Q116 150 134 154Z" fill="' + a + '"/>'; } },
    Heart: { h: ["Love", "Dread"], say: "Love gets people to stand by you, and Dread gets them to run. Neither one draws blood: the fight goes the way you want because they do.",
      m: function (a, b) { return '<path d="M100 190Q0 116 14 56Q30 6 74 20Q94 28 100 50Z" fill="' + a + '"/><path d="M100 190Q200 116 186 56Q170 6 126 20Q106 28 100 50L114 88L88 116L106 144Z" fill="' + b + '"/>'; } },
    Soul: { h: ["Oath", "Flame"], say: "Oath is a bargain and what it costs to break, and Flame is what's left when the body isn't there. You pay for most of it out of your own fire.",
      m: function (a, b) { return '<circle cx="100" cy="74" r="66" fill="none" stroke="' + a + '" stroke-width="13"/><path d="M100 30Q132 70 122 98Q116 116 100 116Q84 116 78 98Q72 74 90 58Q96 48 100 30Z" fill="' + a + '"/><path d="M20 150H180V160H106V196H94V160H20Z" fill="' + b + '"/><path d="M4 184L24 158L44 184ZM156 184L176 158L196 184Z" fill="' + b + '"/>'; } }
  };
  var ART_TONE = { White: { l: "#e9e9e5", r: "#0c0c0e", a: ["#fbfbf9", "#d2d2cc", "#0c0c0e"], b: ["#34343a", "#1f1f24", "#fbfbf9"] },
    Red: { l: "#e6d9d3", r: "#7c141b", a: ["#f6eeea", "#d3b3aa", "#7c141b"], b: ["#9c222b", "#5b0c12", "#f6eeea"] },
    "Red-White": { l: "#fbfbf9", r: "#a61e29", a: ["#efd6d3", "#dfaeaa", "#a61e29"], b: ["#c23a44", "#7e121b", "#fbfbf9"] } };
  function artSpell(sub, v) { var o = A.spells[v + "|" + sub]; return o && o.name; }
  function artCross(sub) { return A.crossings.filter(function (x) { return x.words[1] === sub; }); }
  // where everything stands: a spell with its upgrade under it, two to a half, then each half's own spell, and the crossings at the foot
  function artAt(sub, tall) {
    if (sub === "Space") return SPACE_AT[tall ? "tall" : "wide"];
    var h = ART_LOOK[sub].h, c = tall ? 180 : 500, at = {}, slot = {}, N = artNodes(sub), cross = artCross(sub), foot = tall ? 672 : 700;
    function put(k, n, x, y) { slot[k] = n; at[n] = [x, y]; }
    put("r", sub, c, tall ? 54 : 62);
    h.forEach(function (half, i) {
      N.filter(function (x) { return x.half === half && x.of; }).forEach(function (x, j) {
        var X = tall ? (i ? 298 : 62) : [[106, 298], [702, 894]][i][j], y = tall ? [140, 306][j] : 206;
        put("st"[i] + j, x.of, X, y); put("uv"[i] + j, x.name, X, y + (tall ? 73 : 120));
      });
      N.filter(function (x) { return x.half === half && !x.of; }).forEach(function (x) { put("o" + i, x.name, tall ? (i ? 298 : 62) : (i ? 798 : 202), tall ? 580 : 590); });
    });
    Object.keys(A.spells).filter(function (k) { return k.split("|")[1] === sub && !at[A.spells[k].name]; }).forEach(function (k, j) { put("k" + j, A.spells[k].name, c, tall ? [176, 342][j] : [206, 326][j]); });
    put("key", N.filter(function (x) { return x.half === "Keystone"; })[0].name, c, tall ? 480 : 474);
    put("last", N.filter(function (x) { return x.half === "Last secret"; })[0].name, c, tall ? 580 : 620);
    cross.forEach(function (x, j) { at[x.name] = [tall ? (j ? 298 : 62) : (j ? 798 : 202), foot]; });
    return { w: tall ? 360 : 1000, h: (tall ? 640 : 670) + (cross.length ? tall ? 106 : 120 : 0), bw: tall ? 104 : 172, bh: tall ? 63 : 66, at: at, slot: slot };
  }
  function artBack(sub, tall, L) {
    var K = ART_LOOK[sub], t = ART_TONE[subject(sub).colour], W = L.w, H = L.h, c = W / 2, w = L.bw / 2, id = "kca" + sub + (tall ? 1 : 0), B = "#0c0c0e", Wh = "#fbfbf9", G = "#8a8a90", q = tall ? 1.65 : 2.8;
    var mot = function (k) { return '<g transform="translate(' + (c - 100 * q) + " " + (tall ? 140 : 55) + ") scale(" + q + ')">' + K.m.apply(null, k) + "</g>"; };
    var o = '<svg viewBox="0 0 ' + W + " " + H + '" aria-hidden="true"><clipPath id="' + id + 'l"><rect width="' + c + '" height="' + H + '"/></clipPath><clipPath id="' + id + 'r"><rect x="' + c + '" width="' + c + '" height="' + H + '"/></clipPath>' +
      '<g clip-path="url(#' + id + 'l)"><rect width="' + W + '" height="' + H + '" fill="' + t.l + '"/>' + mot(t.a) + '</g><g clip-path="url(#' + id + 'r)"><rect width="' + W + '" height="' + H + '" fill="' + t.r + '"/>' + mot(t.b) + "</g>";
    function ln(d, k, more) { o += '<path d="' + d + '" fill="none" stroke="' + k + '" stroke-width="' + (tall ? 2 : 3) + '"' + (more || "") + "/>"; }
    function x(k) { return L.at[L.slot[k]][0]; } function y(k) { return L.at[L.slot[k]][1]; }
    var ky = y("key");
    if (tall) {
      ln("M" + c + " 54H121V" + y("s1") + "H62M121 " + y("s0") + "H62M121 " + y("k0") + "H" + c, B); ln("M" + c + " 54H239V" + y("t1") + "H298M239 " + y("t0") + "H298M239 " + y("k1") + "H" + c, Wh);
      ln("M62 " + y("s0") + "V" + y("u0") + "M62 " + y("s1") + "V" + y("o0") + "M" + (62 - w) + " " + y("u0") + "H4V" + ky + "H" + c, B); ln("M298 " + y("t0") + "V" + y("v0") + "M298 " + y("t1") + "V" + y("o1") + "M" + (298 + w) + " " + y("v0") + "H356V" + ky + "H" + c, Wh);
    } else {
      ln("M" + c + " 130H" + x("s0") + "V" + ky + "H" + c + "M" + x("s1") + " 130V" + ky + "M" + x("o0") + " " + ky + "V" + y("o0") + "M402 130V" + y("k1") + "H" + c, B); ln("M" + c + " 130H" + x("t1") + "V" + ky + "H" + c + "M" + x("t0") + " 130V" + ky + "M" + x("o1") + " " + ky + "V" + y("o1"), Wh);
      ln("M" + c + " 62V" + y("k0"), G);
    }
    ln("M" + c + " " + ky + "V" + y("last"), G);
    function tx(px, py, words, k, end, f) { o += '<text x="' + px + '" y="' + py + '"' + (end ? ' text-anchor="end"' : "") + ' font-family="Cinzel,serif" font-weight="700" font-size="' + f + '" fill="' + k + '">' + words + "</text>"; }
    artCross(sub).forEach(function (z) {
      var p = L.at[z.name], R = p[0] > c, k = z.forbidden ? (R ? "#ff8b92" : "#b3202a") : R ? Wh : B;
      ln("M" + p[0] + " " + p[1] + "V" + H, k, z.forbidden ? ' stroke-dasharray="7 5"' : ""); tx(p[0] + 8, H - 10, "to " + z.words[2], k, 0, tall ? 13 : 16);
    });
    tx(tall ? 12 : 30, tall ? 32 : 50, K.h[0], B, 0, tall ? 20 : 30); tx(W - (tall ? 12 : 30), tall ? 32 : 50, K.h[1], Wh, 1, tall ? K.h[1].length > 7 ? 17 : 20 : 30);
    return o + "</svg>";
  }
  function artMap(sub, tall) {
    var L = artAt(sub, tall), c = L.w / 2;
    var out = '<div class="kc-art ' + (tall ? "tall" : "wide") + '" style="aspect-ratio:' + L.w + "/" + L.h + '">' + (sub === "Space" ? spaceBack(tall) : artBack(sub, tall, L));
    Object.keys(L.at).forEach(function (n) {
      var q = L.at[n], x = artNode(n), sp = null, mine, why, tier, name = n;
      Object.keys(A.spells).forEach(function (k) { if (A.spells[k].name === n && k.split("|")[1] === sub) sp = k.split("|")[0]; });
      if (n === sub) { mine = knows(sub); why = mine ? "" : wordGate(sub); tier = subject(sub).tier; }
      else if (sp) { mine = knows(sub) && knows(sp); why = mine ? "" : "x"; tier = Math.max(verb(sp).tier, subject(sub).tier); }
      else if (x) { mine = hasArt(n); why = mine ? "" : artGate(n); tier = x.tier; if (x.crossing && !crossingShown(x)) name = "?"; }
      else return;
      var big = n === sub || x && x.tier >= 4 && !x.crossing && !x.of;
      out += '<button type="button" class="kc-an' + (mine ? " on" : why ? " no" : " can") + (big ? " big" : "") + (q[0] > c ? " there" : q[0] < c ? " here" : "") + (x && x.forbidden ? " red" : "") + (artSel === n ? " sel" : "") + '" style="left:' + ((q[0] - L.bw / 2) / L.w * 100).toFixed(2) + "%;top:" + ((q[1] - L.bh / 2) / L.h * 100).toFixed(2) + "%;width:" + (L.bw / L.w * 100).toFixed(2) + "%;height:" + (L.bh / L.h * 100).toFixed(2) + '%"' +
        attrs("artsel", n) + ' aria-pressed="' + (artSel === n) + '"><b>' + esc(name) + "</b><span>" + (mine ? "✓ " : "") + "Tier " + ROMAN[tier] + "</span></button>";
    });
    return out + "</div>";
  }
  function artDetail(sub) {
    var n = artSel, x = artNode(n); if (x && (x.crossing ? x.words[1] : x.subject) !== sub) x = null;
    var key = Object.keys(A.spells).filter(function (k) { return A.spells[k].name === n && k.split("|")[1] === sub; })[0];
    function box(title, meta, text, btn, cls) { return '<div class="kc-msel kc-artd' + (cls || "") + '"><h4>' + esc(title) + '</h4><p class="kc-hint">' + esc(meta) + "</p>" + text.map(function (q) { return "<p>" + esc(q) + "</p>"; }).join("") + (btn || "") + "</div>"; }
    if (key) return spellCard(verb(key.split("|")[0]), subject(sub));
    if (!x) return box("The art of " + sub, "Tap an ability to read it", [ART_LOOK[sub].say + " The keystone opens with one upgrade from each side.", "The six spells come with your Words. Everything else costs its Tier + 2 XP, and the keystone 2 more. Upgrades never take a loadout slot."], knows(sub) ? "" : cardFoot("Not learned", wordBtn(sub)));
    if (x.crossing && !crossingShown(x)) return box("A crossing", "Two subjects in one spell", ["It starts from " + x.words[1] + " and " + x.words[2] + ". Learn both and you'll see what it is." + (x.forbidden ? " They're two colours, so it's forbidden." : "")]);
    var mine = hasArt(n), why = mine ? lockedWhy("art", n) : artGate(n);
    return box(n, (x.crossing ? x.words.join(" + ") + (x.forbidden ? " · forbidden" : "") : x.half) + " · " + (x.of ? "Upgrade of " + x.of : x.type + " · " + slotOf(x)) + (x.cost ? " · " + x.cost + " Flame" : "") + " · Tier " + ROMAN[x.tier], [artText(x)].concat(x.mark ? ["The mark: " + x.mark] : []),
      cardFoot(mine ? "Learned" : why && !/XP and you have/.test(why) ? why : x.xp + " XP", buyBtn("artbuy", n, mine, x.xp, why)), mine ? " own" : "");
  }

  // ---- the page itself: a wheel with the verbs inside and the subjects round them (Ethan's pick, January 2027).
  // A verb and a subject are always picked, and the spell they make is in the middle and on the card beside it.
  // The other views are one subject's art, the workings, and the spell search, which opens as soon as you type.
  var ARTSEC = "Words of the Art"; // the section a fault or the lesson points at
  var artView = "wheel", artVerb = "", artWork = "", artPower = "", artFor = "", workFor = "";
  function cardFoot(status, btn) { return '<div class="kc-msel-f"><span class="kc-node-f">' + esc(status) + "</span>" + (btn || "") + "</div>"; }
  // `label` names what it learns, `opens` says what that gives, and `quiet` is for a button beside the main one
  function buyBtn(act, v, mine, cost, why, label, opens, quiet) {
    return '<button type="button" class="kc-btn kc-small' + (mine ? "" : why ? " no" : quiet ? "" : " primary") + '"' + attrs(act, v) + blocked(why) + ">" + (mine ? lockMark(why) + "Forget it" : "Learn " + esc(label || "it") + " (" + (cost ? cost + " XP" : "free") + ")") + (opens && !mine ? "<small>" + esc(opens) + "</small>" : "") + "</button>";
  }
  function isFreeVerb(w) { return freeWordsFor().indexOf(w) >= 0; }
  function wordBtn(w, quiet) { return knows(w) && isFreeVerb(w) ? "" : buyBtn("word", w, knows(w), knows(w) ? 0 : wordCost(w), knows(w) ? lockedWhy("word", w) : wordGate(w), (quiet ? "only " : "") + w, opensSay([w]), quiet); }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function known(list) { return list.filter(function (x) { return knows(x.name); }).length; }
  // what learning these Words gives: each new verb works with every subject they know, and the other way round
  function opensSay(words) {
    var v = known(A.verbs), s = known(A.subjects), nv = words.filter(verb).length, ns = words.filter(subject).length, n = (v + nv) * (s + ns) - v * s;
    return n ? "Opens " + plural(n, "spell") : nv ? "Works with every subject" : "Works with every verb";
  }
  // a verb they can still take for nothing (the Word-Smith's, from Tier II)
  function freeVerbLeft() { return A.verbs.some(function (v) { return !knows(v.name) && v.tier <= S.tier && wordCost(v.name) === 0; }); }
  function freeSubjectLeft() { return A.subjects.some(function (x) { return !knows(x.name) && !wordGate(x.name) && wordCost(x.name) === 0; }); }
  function offColour(c) { return !!homeColour() && c !== homeColour() && artColours().indexOf(c) < 0; }
  // the few words under a Word's name on the wheel
  function wordSays(w) {
    var info = wordInfo(w);
    if (knows(w)) return isDeep(w) ? "✓ deepened" : "✓ known";
    if (!S.override && info.tier > S.tier) return "Tier " + ROMAN[info.tier];
    if (info.colour && offColour(info.colour)) return "2nd colour";
    var c = wordCost(w);
    return c ? c + " XP" : "free pick";
  }
  function readied(o) { return S.loadout.indexOf(o.id) >= 0 || (o.type === "Interrupt" && !!artForm(S.form) && artForm(S.form).colour === o.colour); }
  function spellCard(v, sb) {
    var o = spellObj(v, sb), pl = spellPlan(v, sb), mine = !pl.miss.length;
    var ups = artNodes(sb.name).filter(function (x) { return x.of === o.name && !hasArt(x.name); });
    var foot = mine ? cardFoot(readied(o) ? "Ready for a fight" : "Known: prepare it on Stances & loadout") :
      cardFoot(pl.why || "Needs " + pl.miss.join(" and "), '<button type="button" class="kc-btn kc-small' + (pl.why ? " no" : " primary") + '"' + attrs("learnspell", v.name + "|" + sb.name) + blocked(pl.why) + ">Learn " + esc(pl.miss.join(" and ")) + " (" + (pl.cost ? pl.cost + " XP" : "free") + ")<small>" + esc(opensSay(pl.miss)) + "</small></button>");
    return '<div class="kc-msel kc-artd' + (mine ? " own" : "") + '"><div class="kc-node-k">' + typeBadge(o.type) + slotBadge(o) + (o.cost ? '<span class="kc-flame">' + o.cost + " Flame</span>" : "") + typeBadge(o.colour) + "</div><h4>" + esc(o.name) + '</h4><p class="kc-hint">' + esc(v.name + " + " + sb.name) + '</p><p class="kc-node-t">' + esc(spellText(o)) + "</p>" +
      (pl.vatra ? '<p class="kc-hint">Learning ' + esc(sb.name) + " makes you a vatra.</p>" : "") +
      (ups.length ? '<p class="kc-hint">Goes deeper with ' + ups.map(function (x) { return "<b>" + esc(x.name) + "</b> (Tier " + ROMAN[x.tier] + ")"; }).join(", ") + ".</p>" : "") + foot + "</div>";
  }
  function roads(c) {
    var home = homeColour();
    if (!home || c === home) return "";
    var mine = artColours().indexOf(c) >= 0, r = S.artRoads[c] || {}, rd = roadOf(c);
    if (S.origin === "Devil") return mine ? "" : '<p class="kc-hint">Makes you a vatra. You\'re already Black Flame, so your first ' + esc(c) + " subject costs " + A.devilRoad + " XP and leaves no Kiss.</p>";
    return '<p class="kc-hint">' + (mine ? "You're a vatra. Where your " + esc(c) + " Art came from:" : "A second colour makes you a vatra, which is forbidden. Pick where your " + esc(c) + " Art comes from:") + '</p><div class="kc-abil-x">' +
      A.roads.map(function (x) { return chip(r.road === x.name, "artroad", c + "|" + x.name, x.name + (r.old ? "" : " · " + (x.xp ? x.xp + " XP" : "free")), x.text, roadWhy(c, x.name)); }).join("") + "</div>" + (rd ? '<p class="kc-up">' + esc(rd.text) + "</p>" : "");
  }
  // what each colour works on
  var COLOUR_SAYS = { White: "the self, space, time and sight", Red: "matter: stone, steel, paper and air", "Red-White": "other beings' bodies, minds and souls" };
  function subjectCard(sb, only, main) {
    var w = sb.name, all = artNodes(w).concat(artCross(w)), n = all.filter(function (x) { return hasArt(x.name); }).length;
    var rows = A.verbs.map(function (v) {
      var o = spellObj(v, sb), k = knows(w) && knows(v.name);
      return '<button type="button" class="kc-wli' + (v.name === artVerb ? " sel" : "") + (k ? "" : " no") + '"' + attrs("artverb", v.name) + ' aria-pressed="' + (v.name === artVerb) + '"><span>' + esc(v.name) + "</span><b>" + esc(o.name) + "</b><small>" + (k ? readied(o) ? "ready" : "✓" : esc(knows(v.name) ? "Needs " + w : !S.override && v.tier > S.tier ? "Tier " + ROMAN[v.tier] : "Needs " + v.name)) + "</small></button>";
    }).join("");
    return '<div class="kc-msel kc-wordc' + (knows(w) ? " own" : "") + '"><div class="kc-node-k">' + typeBadge(sb.colour) + "</div><h4>" + esc(w) + '</h4><p class="kc-node-t">' + esc((knows(w) ? "" : "Once known: ") + sb.known) + "</p>" + roads(sb.colour) + rows +
      '<p class="kc-hint"><b>Going deeper:</b> ' + esc(w) + " has an art of its own, with " + all.length + " more abilities to buy one at a time." + (n ? " You have " + n + "." : "") + '</p><div class="kc-msel-f"><button type="button" class="kc-btn kc-small"' + attrs("artview", "deep") + ">See the art of " + esc(w) + "</button>" + (only === w ? "" : wordBtn(w, main !== w)) + "</div></div>";
  }
  function verbCard(v, only, main) {
    var w = v.name, d = isDeep(w);
    return '<div class="kc-msel kc-wordc' + (knows(w) ? " own" : "") + '"><div class="kc-node-k">' + typeBadge(v.type) + slotBadge(v) + (v.cost ? '<span class="kc-flame">' + v.cost + " Flame</span>" : "") + "</div><h4>" + esc(w) + '</h4><p class="kc-node-t">' + esc(v.text) + "</p>" +
      (knows(w) ? '<p class="kc-hint"><b>Deepened:</b> ' + esc(v.deep) + '</p><div class="kc-abil-x">' + chip(d, "deep", w, d ? "Deepened" : "Deepen · " + A.deepCost + " XP · Tier " + ROMAN[deepTier(w)], "", d ? lockedWhy("deep", w) : deepGate(w)) + "</div>" : "") +
      cardFoot(knows(w) ? isFreeVerb(w) ? "Free with " + S.discipline : "Known" : "Not learned", only === w ? "" : wordBtn(w, main !== w)) + "</div>";
  }

  // above the wheel: what to do next, and what they have to spend on it. It changes with every tap.
  function artPrompt(v, sb) {
    var o = spellObj(v, sb), miss = spellPlan(v, sb).miss, nv = known(A.verbs), ns = known(A.subjects), home = homeColour(), pair = esc(v.name + " + " + sb.name), free = freeSubjectLeft(), freeV = freeVerbLeft() && S.path === "Art";
    function pill(ok, t) { return '<span class="kc-pill' + (ok ? " ok" : "") + '">' + esc(t) + "</span>"; }
    var says = !ns ? "<b>Start with a subject, from the outer ring.</b> " + (free ? home ? "Your first " + esc(home) + " one is free." : "Your first one is free, and its colour becomes yours." : "It's what your magic works on.")
      : !nv ? "<b>Now pick a verb, from the inner ring.</b> It works with every subject you know."
      : !miss.length ? "<b>You know " + esc(o.name) + ".</b> Tap another verb or subject to see what it makes."
      : "<b>" + pair + " makes " + esc(o.name) + ".</b> To cast it, you still need " + esc(miss.join(" and ")) + ".";
    if (!ns || !nv) says += " " + pair + " would make " + esc(o.name) + ".";
    return '<div class="kc-artsay"><p role="status">' + says + "</p><div>" + pill(free, "Free subjects left: " + (free ? 1 : 0)) + (freeV ? pill(true, "Free verbs left: 1") : "") + pill(false, plural(nv, "verb") + " × " + plural(ns, "subject") + " = " + plural(nv * ns, "spell")) + pill(false, xpLeft() + " XP left") + "</div></div>";
  }
  function artKey() {
    var home = homeColour();
    return '<div class="kc-artkey"><p><b>The three colours</b> say what a subject works on. ' + (home ? "Yours is " + esc(home) + "." : "Your first subject sets yours.") + " Learning a second colour is forbidden, and makes you a <b>vatra</b>.</p><ul>" + ["White", "Red", "Red-White"].map(function (c) { return '<li class="c-' + c.toLowerCase() + '"><b>' + c + ":</b> " + esc(COLOUR_SAYS[c]) + "</li>"; }).join("") + "</ul></div>";
  }
  function wheelSvg(v, sb) {
    var C = 480, TAU = Math.PI * 2, home = homeColour() || sb.colour, cols = [home].concat(["White", "Red", "Red-White"].filter(function (c) { return c !== home; }));
    function at(r, a) { return (C + r * Math.sin(a)).toFixed(1) + " " + (C - r * Math.cos(a)).toFixed(1); }
    function seg(r0, r1, a, b) { return "M" + at(r0, a) + "L" + at(r1, a) + "A" + r1 + " " + r1 + " 0 0 1 " + at(r1, b) + "L" + at(r0, b) + "A" + r0 + " " + r0 + " 0 0 0 " + at(r0, a) + "Z"; }
    function cell(act, w, r0, r1, a, b, cls, on) {
      var says = wordSays(w), m = at((r0 + r1) / 2, (a + b) / 2).split(" "), st = knows(w) ? " k" : wordGate(w) ? " no" : "";
      return '<g class="kc-wg ' + cls + st + (on ? " sel" : "") + '"><path d="' + seg(r0, r1, a, b) + '" role="button" tabindex="0"' + attrs(act, w) + ' aria-pressed="' + on + '" aria-label="' + esc(w + ", " + says) + '"/><text x="' + m[0] + '" y="' + m[1] + '">' + esc(w) + '</text><text class="s" x="' + m[0] + '" y="' + (+m[1] + 27) + '">' + esc(says) + "</text></g>";
    }
    var g = [], rim = "";
    cols.forEach(function (c, ci) {
      A.subjects.filter(function (x) { return x.colour === c; }).forEach(function (x, i) { var q = ci * 4 + i - 2; g.push(cell("artsubject", x.name, 292, 428, (q + 0.03) / 12 * TAU, (q + 0.97) / 12 * TAU, "c-" + c.toLowerCase(), x.name === sb.name)); });
      // the colour's name along the rim, turned over at the bottom so it still reads left to right
      var a = (ci * 4 - 1.9) / 12 * TAU, b = (ci * 4 + 1.9) / 12 * TAU;
      rim += '<path id="kcrim' + ci + '" d="' + (ci ? "M" + at(460, b) + "A460 460 0 0 0 " + at(460, a) : "M" + at(444, a) + "A444 444 0 0 1 " + at(444, b)) + '" fill="none"/><text class="rim r-' + c.toLowerCase() + '"><textPath href="#kcrim' + ci + '" startOffset="50%">' + esc(c + (c === homeColour() ? ", your colour" : "")) + "</textPath></text>";
    });
    A.verbs.forEach(function (x, i) { g.push(cell("artverb", x.name, 150, 276, (i - 0.48) / 6 * TAU, (i + 0.48) / 6 * TAU, "verb", x.name === v.name)); });
    g.sort(function (p, q) { return / sel"/.test(p.slice(0, 60)) - / sel"/.test(q.slice(0, 60)); }); // the picked pair on top, so their edges show whole
    var o = spellObj(v, sb), lines = [""];
    o.name.split(" ").forEach(function (w) { var l = lines.length - 1; if (lines[l] && (lines[l] + " " + w).length > 11) lines.push(w); else lines[l] += (lines[l] ? " " : "") + w; });
    var lh = lines.length > 2 ? 31 : 38, y0 = C + 11 - (lines.length - 1) * lh / 2, known = knows(v.name) && knows(sb.name);
    return '<svg class="kc-wheel" viewBox="0 0 960 960" role="group" aria-label="Verbs and subjects of the Art"><circle class="back" cx="480" cy="480" r="478"/>' + rim + g.join("") +
      '<circle class="hub' + (known ? " k" : "") + '" cx="480" cy="480" r="138"/><g class="mid"><text x="480" y="' + (y0 - lh - 8) + '" class="s">' + esc(v.name + " + " + sb.name) + "</text>" + lines.map(function (l, i) { return '<text x="480" y="' + (y0 + i * lh) + '" class="n' + (lines.length > 2 || l.length > 10 ? " l" : "") + '">' + esc(l) + "</text>"; }).join("") +
      '<text x="480" y="' + (y0 + lines.length * lh - 2) + '" class="t t-' + o.type.toLowerCase() + '">' + esc(o.type) + "</text></g></svg>";
  }
  // what the workings are for, in the order art.md first names them
  function workKinds() { return A.workings.map(function (wk) { return wk["for"]; }).filter(function (k, i, all) { return all.indexOf(k) === i; }); }
  function workList() {
    var circles = [], show = A.workings.filter(function (wk) { return workFor === "all" || wk["for"] === workFor; });
    show.forEach(function (wk) { if (circles.indexOf(wk.circle) < 0) circles.push(wk.circle); });
    var chip = function (k, label, n) { return '<button type="button" class="kc-wfor' + (k === workFor ? " on" : "") + '"' + attrs("workfor", k) + ' aria-pressed="' + (k === workFor) + '">' + esc(label) + " <small>" + n + "</small></button>"; };
    return '<p class="kc-hint">Slow sorcery cast outside fights, 3 XP each. Tap one to read it. You always pay its price, and on a roll of 1–4 it backfires.</p><div class="kc-wfors" role="group" aria-label="What they are for">' + workKinds().map(function (k) { return chip(k, k, A.workings.filter(function (wk) { return wk["for"] === k; }).length); }).join("") + chip("all", "All", A.workings.length) + '</div><div class="kc-works">' + circles.map(function (cn) {
      var list = show.filter(function (wk) { return wk.circle === cn; });
      return '<div><h4 class="kc-wcol">' + esc(cn) + ' <span class="kc-card-s">Tier ' + ROMAN[list[0].tier] + "</span></h4>" + list.map(function (wk) {
        var mine = S.workings.indexOf(wk.name) >= 0;
        return '<button type="button" class="kc-work' + (mine ? " on" : workingGate(wk.name) ? " no" : "") + (wk.name === artWork ? " sel" : "") + '"' + attrs("worksel", wk.name) + ' aria-pressed="' + (wk.name === artWork) + '"><b>' + (mine ? "✓ " : "") + esc(wk.name) + "</b><small>" + esc(wk.asks) + "</small></button>";
      }).join("") + "</div>";
    }).join("") + "</div>";
  }
  function workCard(wk) {
    var mine = S.workings.indexOf(wk.name) >= 0, why = mine ? lockedWhy("working", wk.name) : workingGate(wk.name);
    return '<div class="kc-msel kc-artd' + (mine ? " own" : "") + '"><h4>' + esc(wk.name) + '</h4><p class="kc-hint">' + esc(wk.asks + " · " + wk.time + " · " + wk.roll) + '</p><p class="kc-node-t">' + esc(wk.text) + '</p><p class="kc-hint"><b>Price:</b> ' + esc(wk.price) + "</p>" +
      cardFoot(mine ? "Learned" : why && !/XP and you have/.test(why) ? why : "3 XP", buyBtn("working", wk.name, mine, 3, why)) + "</div>";
  }
  // PERISH and FALL, each with what makes it better
  function powerList() {
    return '<p class="kc-hint">One word, shouted, with no verb and no subject behind it. Tap one to read it. They take a loadout slot like any spell.</p><div class="kc-works">' + A.power.map(function (w) {
      return "<div>" + [w].concat(A.powerUps.filter(function (x) { return x.word === w.name; })).map(function (x, i) {
        var mine = i ? hasArt(x.name) : knows(x.name);
        return '<button type="button" class="kc-work' + (mine ? " on" : (i ? artGate(x.name) : wordGate(x.name)) ? " no" : "") + (x.name === artPower ? " sel" : "") + '"' + attrs("powersel", x.name) + ' aria-pressed="' + (x.name === artPower) + '"><b>' + (mine ? "✓ " : "") + esc(x.name) + "</b><small>" + (i ? "Makes " + esc(w.name) + " stronger · " : "") + "Tier " + ROMAN[x.tier] + "</small></button>";
      }).join("") + "</div>";
    }).join("") + "</div>";
  }
  function powerCard(n) {
    var w = power(n), x = w || artNode(n), mine = w ? knows(n) : hasArt(n), free = w && isFreeVerb(n), cost = w ? wordCost(n) : x.xp, why = mine ? lockedWhy(w ? "word" : "art", n) : w ? wordGate(n) : artGate(n);
    return '<div class="kc-msel kc-artd' + (mine ? " own" : "") + '"><div class="kc-node-k">' + typeBadge(x.type) + (w ? slotBadge(w) + (w.cost ? '<span class="kc-flame">' + w.cost + " Flame</span>" : "") + typeBadge(w.colour) : "") + "</div><h4>" + esc(n) + '</h4><p class="kc-hint">' + (w ? "Counts as a " + esc(w.verb) + " spell" : "Upgrade of " + esc(x.of)) + " · Tier " + ROMAN[x.tier] + '</p><p class="kc-node-t">' + esc(w ? spellText(powerObj(w)) : x.text) + "</p>" +
      cardFoot(free ? "Free with " + S.discipline : mine ? w && readied(powerObj(w)) ? "Ready for a fight" : "Learned" : why && !/XP and you have/.test(why) ? why : cost ? cost + " XP" : "Free", free ? "" : buyBtn(w ? "word" : "artbuy", n, mine, cost, why)) + "</div>";
  }
  // type in the search box and the spells that match stand in for the view
  function showFinder() {
    var main = root.querySelector(".kc-artmain"), box = main && main.querySelector(".kc-artfind");
    if (!box) return;
    var on = !!spellQuery.trim();
    if (on && !box.firstChild) box.innerHTML = spellFinder();
    main.querySelector(".kc-artview").hidden = on; box.hidden = !on;
    if (on) filterSpells();
  }
  function setArtView(view, sub, sel, vb) { artFor = S.path + S.discipline; if (vb) artVerb = vb; if (view) artView = view; if (sub) artTab = sub; artSel = sel || ""; }

  function panelArt() {
    if (pathBlock("Art")) return section("The Art", "", '<p class="kc-warn">Angels can\'t use the Art: it\'s lying to the world.</p>');
    var home = homeColour();
    if (!artOpen()) return section("Open the Art", A.openCost + " XP", '<p class="kc-hint">The Art is magic made of Words: a verb and a subject together are a spell. Opening it costs ' + A.openCost + " XP. You get Will (a d4) and your first subject, which also sets your colour.</p>" +
      '<div class="kc-abil-x">' + chip(false, "artopen", "", "Open the Art · " + A.openCost + " XP", "", openGate()) + '</div><p class="kc-hint">Full rules: <a href="' + RULES + 'art/">Words of the Art</a>.</p>');
    if (artFor !== S.path + S.discipline) { artFor = S.path + S.discipline; artTab = artSel = artVerb = ""; }
    if (!artVerb) artVerb = (A.verbs.filter(function (v) { return knows(v.name); })[0] || A.verbs[0]).name;
    if (!workFor) workFor = artWork && working(artWork) ? working(artWork)["for"] : workKinds()[0];
    if (!artWork || workFor !== "all" && working(artWork)["for"] !== workFor) { var ws = A.workings.filter(function (w) { return workFor === "all" || w["for"] === workFor; }); artWork = (ws.filter(function (w) { return !workingGate(w.name); })[0] || ws[0]).name; }
    if (!wordInfo(artPower) && !artNode(artPower)) artPower = A.power[0].name;
    var sb = subject(artShown()), v = verb(artVerb), h = APP && !ARENA ? '<p class="kc-hint">New to the Art? <a href="#tutorial-art">Take the lesson</a>: about three minutes, with a practice sorcerer. Your own character is left as it is.</p>' : "";
    h += '<details class="kc-needs kc-oath kc-how"><summary><b>How the Art works, and what it costs</b></summary><ul>' + [
      "A verb is what the Art does, and a subject is what it works on. Every verb you know works with every subject you know, and each pair is a spell.",
      "Each Word costs 3 XP and needs its Tier. " + (S.path === "Art" ? "Your first " + home + " subject is free" + (freeWordsFor().length ? ", and " + S.discipline + " gives you the Words of power " + freeWordsFor().join(" and ") + " free, plus one verb of your choice from Tier II" : "") + "." : "Your first subject came with opening the Art, and it sets your colour."),
      "A Word of power, such as PERISH, is a spell on its own. You learn it whole, with no verb or subject.",
      "Deepening a verb costs " + A.deepCost + " XP and makes all its spells better. A subject goes deeper through its own art, one ability at a time.",
      "Colour sits on the subjects. A subject of a second colour makes you a vatra, which is forbidden, and it has to come from somewhere.",
      "You prepare spells on the Stances & loadout step, and in a fight you pick from those."
    ].concat(A.forms.map(function (f) { return f.colour + " gives you the Form " + f.name + ": " + f.text; })).map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + '</ul><p>Full rules: <a href="' + RULES + 'art/">Words of the Art</a>.</p>' +
      (S.path !== "Art" ? '<div class="kc-abil-x">' + chip(true, "artopen", "", "The Art is open (tap to close it and forget every Word)", "", lockedWhy("open")) + "</div>" : "") + "</details>";
    h += '<section class="kc-sec kc-artimp"><header><h3>Implement</h3></header><div class="kc-chips">' + A.implements.map(function (x) { return chip(S.implement === x.name, "implement", x.name, x.name, x.text, ""); }).join("") + "</div>" +
      '<p class="kc-hint">' + (S.implement ? "Outside fights: " + esc(byName(A.implements, S.implement).text) : "Pick what you focus your will through. It's free and never needs a spare hand, but without it you can't spend your Will, and your attacks with the Art take a curse." + (keyRank() ? " With a Key you don't need one." : "")) + "</p></section>";
    var main, side;
    if (artView === "deep") {
      var all = artNodes(sb.name).concat(artCross(sb.name)), n = all.filter(function (x) { return hasArt(x.name); }).length;
      main = '<div class="kc-chips kc-arttabs">' + A.subjects.map(function (x) { return '<button type="button" class="kc-chip' + (x === sb ? " on" : knows(x.name) ? "" : " no") + '"' + attrs("arttab", x.name) + ' aria-pressed="' + (x === sb) + '">' + (knows(x.name) ? "✓ " : "") + esc(x.name) + "</button>"; }).join("") + "</div>" +
        '<div class="kc-arthead"><h4>The art of ' + esc(sb.name) + '</h4><span class="kc-pill">' + n + " / " + all.length + '</span></div><div class="kc-artwrap">' + artMap(sb.name, false) + artMap(sb.name, true) + "</div>";
      side = artDetail(sb.name);
    } else if (artView === "workings") { main = workList(); side = workCard(working(artWork)); }
    else if (artView === "power") { main = powerList(); side = powerCard(artPower); }
    else {
      var pl = spellPlan(v, sb), only = pl.miss.length === 1 ? pl.miss[0] : ""; // the spell's card has this Word's button already
      // one main Learn button: the spell's, or if they can't learn that, the first of its two Words they can
      var first = pl.why && !only ? [sb.name, v.name].filter(function (w) { return !knows(w) && !wordGate(w); })[0] : "";
      main = artPrompt(v, sb) + wheelSvg(v, sb) + artKey(); side = spellCard(v, sb) + subjectCard(sb, only, first) + verbCard(v, only, first);
    }
    function tab(id, label) { return '<button type="button" role="tab" class="' + (artView === id ? "on" : "") + '" aria-selected="' + (artView === id) + '"' + attrs("artview", id) + ">" + esc(label) + "</button>"; }
    h += '<section class="kc-sec kc-artpage a-' + artView + '"><header class="kc-sr"><h3>' + ARTSEC + "</h3></header>" + '<div class="kc-artmain"><div class="kc-artbar"><div role="tablist">' + tab("wheel", "The wheel") + tab("deep", "The art of " + sb.name) + tab("power", "Words of power") + tab("workings", "Workings" + (S.workings.length ? " (" + S.workings.length + ")" : "")) + "</div>" +
      '<input type="search" data-spellq placeholder="Search ' + (A.verbs.length * A.subjects.length + A.power.length) + ' spells" value="' + esc(spellQuery) + '" aria-label="Search spells by name, Word or effect"></div>' +
      '<div class="kc-artview"' + (spellQuery.trim() ? " hidden" : "") + ">" + main + '</div><div class="kc-artfind"' + (spellQuery.trim() ? ">" + spellFinder() : " hidden>") + '</div></div><aside class="kc-artside">' + side + "</aside></section>";
    return h;
  }

  // [colour, road] for each colour they came by some other way than their own
  function roadList() { return artColours().filter(function (c) { return needsRoad(c) && roadOf(c); }).map(function (c) { return [c, roadOf(c)]; }); }

  function sheetArt() {
    var h = '<div class="panel"><h4>Words of the Art <span class="hint">Word 3 XP · deepen 3 XP at its Tier + ' + A.deepTiers + " · working 3 XP</span></h4>";
    var kw = knownWords();
    h += '<div class="lr"><span class="k">Verbs</span>' + L(kw.filter(verb).map(function (w) { return w + (isDeep(w) ? "+" : ""); }).join(", ")) + "</div>";
    h += '<div class="lr"><span class="k">Subjects</span>' + L(kw.filter(subject).map(function (w) { return w + (isDeep(w) ? "+" : ""); }).join(", ")) + "</div>";
    if (kw.some(power)) h += '<div class="lr"><span class="k">Words of power</span>' + L(kw.filter(power).join(", ")) + "</div>";
    if (S.arts.length) h += '<div class="lr"><span class="k">Arts</span>' + L(S.arts.join(", ")) + "</div>";
    h += '<div class="lr"><span class="k">Workings</span>' + L(S.workings.join(", ")) + "</div>";
    h += '<div class="lr"><span class="k">Implement</span>' + L([S.implement].concat(roadList().map(function (q) { return q[0] + ": " + q[1].name.toLowerCase(); })).filter(Boolean).join(" · ")) + "</div>";
    h += '<p class="hint">+ = deepened. Every verb works with every subject: see the Techniques page for each spell. Turn spells of your Form\'s colour are ready without a slot.</p></div>';
    return h;
  }

  // ------------------------------------------------------------ numbers
  // Baggage, for Invincible Heavy Crashing Wave: what they own, in dots. Something made to
  // drink from is free.
  function burdenDots() { return +(S.merits.Resources || 0) + (relicSample() && /gourd|cup|jug|bottle|flask/i.test(relicSample().item || relicSample().name) ? 0 : artifactRating()); }
  function artifactRating() { return +(S.merits.Artifact || 0); }

  // ------------------------------------------------------------ relic powers
  // A relic's powers (rules/relics.md) are awakened with XP, like tree nodes.
  // S.relic.sample names a sample relic, whose powers are bought by name in
  // S.relic.powers; with no sample, S.relic.custom holds the player's own
  // powers ({name, tier, type, text, on}). The first Tier I power is the
  // free waking gift.
  var RELIC_TYPES = ["Passive", "Active", "Gambit", "Interrupt", "Upgrade", "Legend"];
  function relicSample() { return S.relic.sample ? byName(D.relics.samples, S.relic.sample) : null; }
  function relicTop() { return artifactRating() >= 3 ? 5 : 3; }
  function customPowerName(c, i) { return c.name.trim() || "Power " + (i + 1); }
  function relicPowers() {
    var rs = relicSample();
    if (rs) return rs.powers;
    return S.relic.custom.map(function (c, i) { return { name: customPowerName(c, i), tier: c.tier, type: c.type, text: c.text, needs: [], custom: i }; });
  }
  function relicPower(n) { return byName(relicPowers(), n); }
  function ownedRelicPowers() {
    if (artifactRating() < 2) return [];
    if (relicSample()) return S.relic.powers.map(relicPower).filter(Boolean);
    return relicPowers().filter(function (p) { return S.relic.custom[p.custom].on; });
  }
  function hasRelicPower(n) { return ownedRelicPowers().some(function (p) { return p.name === n; }); }
  // how special it is, as in the app's bags (equipment.md#item-colours): 3 Epic, 4 Legendary, 5 Ultimate
  function relicRank() { var rs = relicSample(); return (rs ? rs.rating : artifactRating()) < 3 ? 3 : ownedRelicPowers().some(function (p) { return p.type === "Legend"; }) ? 5 : 4; }
  function relicRankHtml() {
    var n = relicRank(), all = relicPowers(), got = all.filter(function (p) { return hasRelicPower(p.name); }).length;
    return '<p class="kc-rar kc-rar-' + n + '"><b>' + ["Epic", "Legendary", "Ultimate"][n - 3] + "</b>" + all.map(function (p) { var on = hasRelicPower(p.name); return '<i class="' + (on ? "on" : "") + (on && p.type === "Legend" ? " legend" : "") + '" aria-hidden="true"></i>'; }).join("") +
      "<span>" + (!got ? "No power awake" : got === all.length ? "Every power awake" : got + " of " + all.length + " powers awake") + "</span></p>";
  }
  function relicCost(p) { return p.type === "Legend" ? D.relics.legendCost : p.tier + 2; }
  function relicGift() { var g = ownedRelicPowers().filter(function (p) { return p.tier === 1; })[0]; return g ? g.name : ""; }
  function relicXp() {
    var gift = relicGift(), t = 0;
    ownedRelicPowers().forEach(function (p) { if (p.name !== gift) t += relicCost(p); });
    return t;
  }
  function relicBlock(p) {
    // Why power p can't be awakened, leaving XP aside, or "".
    var art = artifactRating(), rs = relicSample();
    if (art < 2) return "Relic powers need Artifact 2 or more (Life step).";
    if (rs && rs.rating > art) return "A great relic needs Artifact 3.";
    if (p.type === "Legend" && art < 3) return "Only a great relic (Artifact 3) has a legend power.";
    if (p.tier > relicTop()) return "A relic's powers stop at Tier III. A great relic (Artifact 3) reaches Tier V.";
    if (!S.override && p.tier > S.tier) return "Needs Tier " + ROMAN[p.tier] + ".";
    for (var g = 0; g < (p.needs || []).length; g++) {
      if (!p.needs[g].some(function (a) { return hasRelicPower(a.n); })) return "Needs " + p.needs[g].map(function (a) { return a.n; }).join(" or ") + ".";
    }
    return "";
  }
  function relicGate(p) {
    if (hasRelicPower(p.name)) return lockedWhy("relic", p.name);
    var b = relicBlock(p);
    if (b) return b;
    return p.tier === 1 && !relicGift() ? "" : xpBlock(relicCost(p), "This power");
  }
  function normalizeRelic() {
    var r = S.relic && typeof S.relic === "object" ? S.relic : {};
    S.relic = {
      sample: typeof r.sample === "string" ? r.sample : "",
      material: typeof r.material === "string" && byName(D.relics.materials, r.material) ? r.material : "",
      powers: Array.isArray(r.powers) ? r.powers.filter(function (x) { return typeof x === "string"; }) : [],
      custom: (Array.isArray(r.custom) ? r.custom : []).filter(function (c) { return c && typeof c === "object"; }).map(function (c) {
        return { name: String(c.name || ""), tier: Math.min(5, Math.max(1, Math.round(+c.tier || 1))), type: RELIC_TYPES.indexOf(c.type) >= 0 ? c.type : "Passive", text: String(c.text || ""), on: !!c.on };
      }),
      held: !!r.held
    };
    if (S.relic.sample && !relicSample()) S.relic.sample = "";
    // Drop powers whose rating, Tier or prerequisites are gone, until stable.
    var changed = true;
    while (changed) {
      changed = false;
      if (relicSample()) {
        S.relic.powers = S.relic.powers.filter(function (n, i) {
          var p = relicPower(n), keep = p && S.relic.powers.indexOf(n) === i && !relicBlock(p);
          if (!keep) changed = true;
          return keep;
        });
      } else {
        S.relic.powers = [];
        relicPowers().forEach(function (p) { if (S.relic.custom[p.custom].on && relicBlock(p)) { S.relic.custom[p.custom].on = false; changed = true; } });
      }
    }
  }
  function relicMaterial() {
    // A sample relic's material is fixed; your own relic's is chosen.
    if (artifactRating() < 2) return null;
    var rs = relicSample();
    return byName(D.relics.materials, rs ? rs.material : S.relic.material);
  }
  // Does the relic know its bearer? They match its material, or what its
  // heading says it resonates with: a style, Discipline or Origin
  // (rules/relics.md, Resonance).
  function relicResonant() {
    var m = relicMaterial(), rs = relicSample();
    if (!m) return false;
    if (/^Everyone/.test(m.resonant)) return true;
    var bare = function (x) { return x.toLowerCase().replace(/^the /, "").trim(); };
    var mine = [S.discipline, S.origin, S.path && S.path + " Path"].concat(Object.keys(S.nodes).filter(function (t) { return tree(t) && S.nodes[t].length; })).filter(Boolean).map(bare);
    if (rs && mine.indexOf(bare(rs.resonates)) >= 0) return true;
    return m.resonant.split(/, and |, /).some(function (x) {
      var k = bare(x).replace(/^(angel|devil)s$/, "$1");
      return mine.indexOf(k) >= 0 || /Devil Bound Merit/.test(x) && +(S.merits["Devil Bound"] || 0) > 0;
    });
  }
  // the wonder from wonders.md whose name they've written, if it is one (a history can follow the name)
  function wonder() { return artifactRating() !== 1 ? null : D.wonders.filter(function (w) { return S.relicName.toLowerCase().indexOf(w.name.toLowerCase()) === 0; })[0] || null; }
  function relicLabel() { var rs = relicSample(); return S.relicName || (rs ? rs.name : "Relic"); }
  // Burdens (beyond-combat.md): each takes a die off two actions. Never off the last die
  function burdensOn(name) { return S.burdens.filter(function (b) { return b.on.indexOf(name) >= 0; }).length; }
  function actionDice(a) { return Math.max(1, (+S.actions[a.name] || 0) + attr(a.attribute) - burdensOn(a.name)); }
  function actionDots() { return D.actions.reduce(function (n, a) { return n + (+S.actions[a.name] || 0); }, 0); }
  function actionCap() { return { total: 6 + (S.tier - 1) }; }
  function attr(n) { return +(S.attributes[n] || 2); }
  // the perks an Attribute gives (characters.md#attributes): one at 3 dots, one at 5 from Tier III
  function perkOn(p, a) { return attr(a.name) >= p.dots && S.tier >= p.tier; }
  function perksOwned() {
    var out = [];
    D.attributes.forEach(function (a) { a.perks.forEach(function (p) { if (perkOn(p, a)) out.push({ name: p.name, text: p.text, attr: a.name, dots: p.dots }); }); });
    return out;
  }
  function attrMax() { return ATTR_TOP; }
  function groupDots(g) {
    return D.attributes.filter(function (a) { return a.group === g; }).reduce(function (n, a) { return n + attr(a.name); }, 0);
  }
  function attrGroups() { var g = []; D.attributes.forEach(function (a) { if (g.indexOf(a.group) < 0) g.push(a.group); }); return g; }
  function attrBought() {
    // Dots above the 6 each group gets at creation are bought with XP.
    return attrGroups().reduce(function (n, g) { return n + Math.max(0, groupDots(g) - ATTR_GROUP_DOTS); }, 0);
  }
  // The rating each Attribute reaches with free dots: 3 a group, none past 4. Until the first level-up they
  // cover the dearest dots, as a player would place them. After it (S.attrPlaced) they stay where they were,
  // and only a free dot that's been taken back moves.
  function freeDots(l) {
    var was = S.attrPlaced || {}, out = {};
    attrGroups().forEach(function (g) {
      var names = D.attributes.filter(function (a) { return a.group === g; }).map(function (a) { return a.name; }), left = ATTR_GROUP_DOTS - names.length;
      function top(n) { return Math.min(ATTR_FREE_TOP, +l[n] || 2); }
      names.forEach(function (n) { out[n] = Math.max(1, Math.min(top(n), Math.round(+was[n] || 1))); left -= out[n] - 1; });
      if (left < 0) { names.forEach(function (n) { out[n] = 1; }); left = ATTR_GROUP_DOTS - names.length; }
      for (; left > 0; left--) {
        var up = names.filter(function (n) { return out[n] < top(n); }).sort(function (a, b) { return out[b] - out[a] || (+l[b] || 2) - (+l[a] || 2); })[0];
        if (!up) break;
        out[up]++;
      }
    });
    return out;
  }
  // XP for every bought dot in a set of Attributes
  function attrXp(l) {
    var free = freeDots(l), sum = 0;
    D.attributes.forEach(function (a) {
      for (var i = free[a.name] + 1; i <= (+l[a.name] || 2); i++) sum += S.respread || i <= (+S.attrOld[a.name] || 0) ? Math.min(ATTR_OLD_COST, ATTR_COST * i) : ATTR_COST * i;
    });
    return sum;
  }
  // what raising one Attribute to i costs from here
  function attrRise(name, i) {
    var next = Object.assign({}, S.attributes); next[name] = i;
    return attrXp(next) - attrXp(S.attributes);
  }
  function meritMax() { return MERIT_BASE; }
  function specialtyMax() { return S.tier + 1; }
  function meritFree() { return meritMax() + S.meritStory; }
  function actionBought(acts) {
    // Free dots only fill an action up to 3, so dots above 3 are always bought.
    acts = acts || S.actions;
    var total = 0, fillable = 0;
    D.actions.forEach(function (a) { var v = +acts[a.name] || 0; total += v; fillable += Math.min(v, ACTION_FREE_TOP); });
    return total - Math.min(fillable, actionCap().total);
  }
  function actionFreeUsed() { return actionDots() - actionBought(); }
  function specCount() { return S.specialties.filter(function (q) { return q.t.trim(); }).length; }
  function specBought() { return Math.max(0, specCount() - specialtyMax()); }
  function meritBought() { return Math.max(0, meritPoints() - meritFree()); }
  function meritPoints() { return Object.keys(S.merits).reduce(function (n, k) { return n + (+S.merits[k] || 0); }, 0); }
  function takenAbilities() { return disc(S).abilities.filter(function (a) { return S.abilities[a.name]; }); }
  function freeAbilities() { return S.tier + 1; }
  // Angels can't wield a Key. One left on a character who became an angel is kept, but does nothing.
  function keyBlock() { return S.origin === "Angel" ? "Angels can't wield a Key." : ""; }
  function keyRank() { return S.key.has && !keyBlock() ? S.tier : 0; }
  function artColours() {
    var out = [];
    knownWords().forEach(function (w) { var sb = subject(w); if (sb && out.indexOf(sb.colour) < 0) out.push(sb.colour); });
    return out;
  }
  function isVatra() { return artColours().length >= 2; }

  function xp() {
    var free = freeRootTree(), spent = 0, lines = [];
    var extra = Math.max(0, takenAbilities().length - freeAbilities());
    if (extra) { spent += 3 * extra; lines.push(extra + " extra Discipline abilit" + (extra > 1 ? "ies" : "y") + ": " + 3 * extra); }
    var ab = attrBought();
    if (ab) { var abx = attrXp(S.attributes); spent += abx; lines.push(ab + " Attribute dot" + (ab > 1 ? "s" : "") + ": " + abx); }
    var acb = actionBought();
    if (acb) { spent += ACTION_COST * acb; lines.push(acb + " action dot" + (acb > 1 ? "s" : "") + ": " + ACTION_COST * acb); }
    var spb = specBought();
    if (spb) { spent += SPEC_COST * spb; lines.push(spb + " specialt" + (spb > 1 ? "ies" : "y") + ": " + SPEC_COST * spb); }
    var mb = meritBought();
    if (mb) { spent += MERIT_COST * mb; lines.push(mb + " Merit dot" + (mb > 1 ? "s" : "") + ": " + MERIT_COST * mb); }
    var tn = 0, tc = 0;
    takenAbilities().forEach(function (a) { var m = S.abilities[a.name], c = talentPrice(m, m.talents.length); tc += c; tn += c / TALENT_COST; });
    if (tc) { spent += tc; lines.push(tn + " talent" + (tn > 1 ? "s" : "") + ": " + tc); }
    var mn = S.masteries.length;
    if (mn) { spent += MASTERY_COST * mn; lines.push(mn + " master" + (mn > 1 ? "ies" : "y") + ": " + MASTERY_COST * mn); }
    Object.keys(S.nodes).forEach(function (t) {
      var c = 0;
      S.nodes[t].forEach(function (id) { c += nodeCost(t, id, free); });
      spent += c;
      lines.push(t + " (" + S.nodes[t].length + " node" + (S.nodes[t].length > 1 ? "s" : "") + "): " + c);
    });
    var ac = artCost();
    if (ac.total) { spent += ac.total; lines.push("Words of the Art: " + ac.total); }
    var rp = ownedRelicPowers().length, rx = relicXp();
    if (rp) { spent += rx; lines.push(relicLabel() + " (" + rp + " power" + (rp > 1 ? "s" : "") + (relicGift() ? ", waking gift free" : "") + "): " + rx); }
    var budget = S.xpEarned == null || S.xpEarned === "" ? defaultXp() : +S.xpEarned;
    return { spent: spent, budget: budget, lines: lines, free: free };
  }
  function xpLeft() { var x = xp(); return x.budget - x.spent; }
  function xpBlock(cost, what) {
    // Why the character can't pay cost XP for what, or "" (always "" under GM override).
    if (S.override || cost <= 0) return "";
    var left = xpLeft();
    return cost > left ? what + " costs " + cost + " XP and you have " + Math.max(0, left) + " left." + (ARENA ? "" : " Raise XP earned, or turn on GM override.") : "";
  }
  // some abilities improve the core trait, and come from a later rung
  function rungWhy(a) { return !S.override && S.tier < (a.rung || 1) ? "From rung " + a.rung + " (Tier " + ROMAN[a.rung] + ")." : ""; }
  function abilityBlock(a) {
    if (S.abilities[a.name]) return lockedWhy("ability", a.name);
    if (rungWhy(a)) return rungWhy(a);
    var free = freeAbilities(), taken = takenAbilities().length;
    if (taken < free) return "";
    var why = xpBlock(3, "Another ability");
    return why ? "Your " + free + " free abilities are taken. " + why : "";
  }
  function defaultXp() { return S.tier === 1 ? D.xp.creation : D.xp.thresholds[S.tier - 1]; }

  function weaponSize() { return byName(D.equipment.sizes, S.weapon.size) || D.equipment.sizes[1]; }
  function armourWeight() { return byName(D.equipment.armour, S.armour) || D.equipment.armour[0]; }
  function mainTag(t) { return S.weapon.tags.indexOf(t) >= 0; }
  // on the main weapon, or on a Paired second one
  // a second weapon only counts if it's Paired (equipment.md#what-you-hold)
  function paired() { var h = handNow(); return h.k === "weapon" && h.tags.indexOf("Paired") >= 0; }
  function hasTag(t) { return mainTag(t) || paired() && S.hand.tags.indexOf(t) >= 0; }
  // Attack tags (equipment.md#attack-tags). Bladed, Unarmed and Bow are the
  // weapon's kind, picked freely; Thrown and Smashing come from its tags.
  function guessKinds(w) {
    // Builds saved before attack tags: read the kind off the weapon's name.
    var n = (w.name || "").toLowerCase(), s = byName(D.equipment.samples, w.name || "");
    if (s) return s.kinds.slice();
    if (/sword|blade|knife|knives|dagger|axe|hatchet|spear|harpoon|jian|cleaver|halberd|sabre|saber|katana|glaive|needle|scythe|edge/.test(n)) return ["Bladed"];
    if (/fist|hand|unarmed|bare|knuckle|gauntlet|feet|kick|claw/.test(n)) return ["Unarmed"];
    return /bow/.test(n) ? ["Bow"] : [];
  }
  // A weapon has one kind at most. Until 1 January 2027 it could have several: keep the one
  // its name says, then the one their Form asks for, then the first.
  function oneKind(w) {
    var k = KINDS.filter(function (x) { return w.kinds.indexOf(x) >= 0; });
    if (k.length < 2) return k;
    var t = tree(formTree(S.form)), said = guessKinds(w)[0];
    return [k.indexOf(said) >= 0 ? said : t && /^Unarmed/.test(t.needs || "") && k.indexOf("Unarmed") >= 0 ? "Unarmed" : k[0]];
  }
  // A style passive or Form that makes your Unarmed attacks Bladed too.
  function unarmedIsBladed() {
    return formTree(S.form) === "Pattram Sword Hand" && !formStance(S.form);
  }
  function attackTags() {
    var t = S.weapon.kinds.slice();
    if (paired()) S.hand.kinds.forEach(function (k) { if (t.indexOf(k) < 0) t.push(k); });
    if (hasTag("Thrown")) t.push("Thrown");
    if (hasTag("Smashing")) t.push("Smashing");
    if (hasTag("Gun")) t.push("Gun");
    if (t.indexOf("Unarmed") >= 0 && t.indexOf("Bladed") < 0 && unarmedIsBladed()) t.push("Bladed");
    return t;
  }
  // "Unarmed + Bladed" asks for both. Blunt asks for nothing: it only says the blow has no edge
  function tagOk(n) { var at = attackTags(); return !n.tag || n.tag.some(function (x) { return x === "Blunt" || x.split(" + ").every(function (y) { return at.indexOf(y) >= 0; }); }); }
  // A passive tagged Bladed works only for those attacks; an upgrade goes with it.
  function nodeTag(t, n) {
    if (n.tag) return n.tag;
    var up = n.upgrades && n.upgrades !== "root" ? nodeOf(t, n.upgrades) : null;
    return up && up.type === "Passive" && up.tag ? up.tag : null;
  }
  // Everyone knows Feint and Shove; the other shared gambits come from weapon tags.
  function gearGambits() {
    var g = [], c = function (n) { return n; };
    if (hasTag("Hooked")) g.push("Disarm " + c(3) + " (lose the weapon)");
    if (hasTag("Hooked") || hasTag("Flexible")) g.push("Hook " + c(hasTag("Hooked") ? 2 : 3) + " (Immobile)");
    g.push("Shove " + c(hasTag("Smashing") ? 2 : 3) + " (push 1 band)");
    if (hasTag("Pulling")) g.push("Pull " + c(2) + " (drag 1 band)");
    if (hasTag("Smashing")) g.push("Sweep " + c(4) + " (Prone, Dazed)");
    return g;
  }
  function gambitLine(st) { return ["Feint " + st.feint + " (Exposed, uses your Press)"].concat(st.gambits).join(" · "); }

  // Passives and interrupts (and their upgrades) owned in trees other than the
  // current Form's: they work in any Form (styles.md#always-on), but for upgrades of a
  // Form you aren't in and what speaks of something only its own Form has ("own": Drift, Miles).
  function travelling() {
    var ft = S.form && tree(formTree(S.form)) ? formTree(S.form) : "", out = [];
    Object.keys(S.nodes).forEach(function (t) {
      if (t === MEET.name) S.nodes[t].forEach(function (id) { // some work in one style's Form only; upgrades of a Form are part of it (formMore)
        var m = nodeOf(t, id); if (m && m.type !== "Upgrade" && (!m.form || m.form === ft)) out.push({ tree: t, node: m, tag: nodeTag(t, m) });
      });
      if (t === ft || !tree(t) || tree(t).kind !== "style") return;
      (S.nodes[t] || []).forEach(function (id) {
        var n = nodeOf(t, id), top = n;
        for (var i = 0; i < 4 && top && top.type === "Upgrade"; i++) {
          if (top.own) return;
          top = top.upgrades === "root" ? null : nodeOf(t, top.upgrades);
        }
        if (top && !top.own && (top.type === "Passive" || top.type === "Interrupt")) out.push({ tree: t, node: n, tag: nodeTag(t, n) });
      });
    });
    return out;
  }

  // Flat bonuses from techniques (parsed from the rules text by the build hook).
  // Discipline passives always count, and so do the passives of every tree you own
  // (tagged ones if your weapon's attacks carry the tag). A Form and the upgrades of a
  // Form count only while you stand in it. Bonuses from different styles add up (styles.md#bonuses-add-up). Damage is
  // "edge" here and in saved characters.
  function techBonuses() {
    var tot = { def: 0, armor: 0, guard: 0, edge: 0, hpPerTier: 0 }, src = { def: [], armor: [], guard: [], edge: [], hpPerTier: [] };
    function add(b, name) {
      if (!b) return;
      if (b.cond === "unarmoured" && S.armour !== "None") return;
      if (b.tag && !tagOk(b)) return; // Law of Shape
      if (b.from3) b = S.tier >= 3 ? merge(b.from3, Object.assign({}, b, { from3: undefined })) : b;
      Object.keys(tot).forEach(function (k) {
        if (!b[k]) return;
        tot[k] += b[k]; src[k].push("+" + b[k] + " " + name);
      });
    }
    function merge(base, more) {
      if (!more) return base;
      if (!base) return more.replace ? null : more;
      var out = Object.assign({}, base);
      Object.keys(more).forEach(function (k) {
        if (k === "replace" || k === "cond") return;
        out[k] = more.replace ? more[k] : (out[k] || 0) + more[k];
      });
      return out;
    }
    takenAbilities().forEach(function (a) {
      var m = S.abilities[a.name], b = a.bonus;
      (a.talentBonus || []).forEach(function (tb, i) { if (m.talents.indexOf(i) >= 0) b = merge(b, tb); });
      if (hasMastery(a.name)) b = merge(b, a.masteryBonus);
      add(b, a.name);
    });
    var d = disc(S), cm = /gives Armor (\d)/.exec(d.core.text);
    if (cm) {
      var um = S.tier >= 2 && /^Armor (\d)/.exec(d.core.upgrade || "");
      add({ armor: +(um ? um[1] : cm[1]) }, d.core.name);
    }
    var dm = /^You have \+(\d) Defense\./.exec(d.core.text);
    if (dm) add({ def: +dm[1] }, d.core.name);
    var em = /deals \+(\d) damage\./.exec(d.core.text); // Platinum Silk
    if (em) add({ edge: +em[1] }, d.core.name);
    ownedRelicPowers().forEach(function (p) { if (p.type === "Passive") add(p.bonus, p.name); });
    var ft = S.form && tree(formTree(S.form)) ? formTree(S.form) : "";
    if (ft) {
      // A stance swaps out the root Form and the upgrades of the root for its own effect and upgrades.
      var t = tree(ft), st = formStance(S.form), fi = formInfo(S.form);
      add(fi.bonus, fi.name);
      t.nodes.forEach(function (n) {
        if (!has(ft, n.name) || n.type === "Stance") return;
        if (n.stanceOf ? n.stanceOf !== st : (st && n.upgrades === "root")) return;
        if (!tagOk({ tag: nodeTag(ft, n) })) return;
        add(n.bonus, n.name);
      });
    } else if (artForm(S.form)) {
      add(artForm(S.form).bonus, artForm(S.form).name);
    }
    travelling().forEach(function (x) { if (tagOk({ tag: x.tag })) add(x.node.bonus, x.node.name); });
    return { tot: tot, src: src };
  }

  function stats() {
    var p = path(S), sz = weaponSize(), aw = armourWeight(), kr = keyRank(), tb = techBonuses();
    var notes = {};
    var def = p.defense + (handNow().k === "shield" ? 1 : 0);
    notes.def = p.name + " " + p.defense + (handNow().k === "shield" ? ", shield +1" : "");
    def += tb.tot.def;
    var armor = p.armor + aw.armor + (S.relicArmour ? 1 : 0) + tb.tot.armor;
    notes.armor = [p.armor ? p.name + " " + p.armor : "", aw.armor ? aw.name.toLowerCase() + " armour " + aw.armor : "", S.relicArmour ? "relic 1" : ""].filter(Boolean).join(", ");
    var guard = 2 + S.tier + (p.guard || 0) + (kr >= 3 ? 1 : 0);
    notes.guard = "2 + Tier " + S.tier + (p.guard ? " + " + p.name + " " + p.guard : "") + (kr >= 3 ? " + Key 1" : "");
    guard += tb.tot.guard;
    var pathEdge = p.edge === "Tier" ? S.tier : p.edge || 0;
    var edge = tb.tot.edge + S.tier + pathEdge + sz.edge + (twoHanded() ? 1 : 0) + (hasTag("Gun") ? 1 : 0) + (S.weapon.relic ? 1 : 0);
    notes.edge = "Tier " + S.tier + (pathEdge ? " + " + p.name + " " + pathEdge : "") + " + " + sz.name.toLowerCase() + " " + sz.edge +
      (twoHanded() ? " + two-handed 1" : "") + (hasTag("Gun") ? " + gun 1" : "") + (S.weapon.relic ? " + relic 1" : "");
    var hp = p.hp + 4 * S.tier + 2 * kr + tb.tot.hpPerTier * S.tier;
    notes.hp = p.name + " " + p.hp + " + 4 × Tier" + (kr ? " + Key 2 × rank" : "");
    ["def", "armor", "guard", "edge"].forEach(function (k) { if (tb.src[k].length) notes[k] += (notes[k] ? ", " : "") + tb.src[k].join(", "); });
    if (tb.src.hpPerTier.length) notes.hp += ", " + tb.src.hpPerTier.map(function (x) { return x + " (per Tier)"; }).join(", ");
    if (has(PURITIES, "cap")) { hp = Math.max(1, hp - S.tier); notes.hp += ", a piece of your body −" + S.tier; }
    var will = "—";
    if (S.path === "Art") will = isVatra() ? "2 × d6" : "d6";
    else if (artOpen()) will = isVatra() ? "2 × d4" : "d4";
    var ro = Math.max(0, +S.relicsOther || 0); // attunement: each relic beyond the first costs 1 starting Flame
    var glum = gaveUp("Joy") ? 1 : 0; // what the Purities cost: 1 less starting Flame, never below 0
    var flame = S.tier - 1 - ro, vigor = Math.floor(hp / 4);
    notes.vigor = "¼ HP " + Math.floor(hp / 4);
    notes.flame = "Tier " + S.tier + " − 1" + (ro ? ", " + ro + " more relic" + (ro > 1 ? "s" : "") + " attuned −" + ro : "") + (glum ? ", no Joy −1" : "") + (flame < 0 ? ": start at 0 and gain no Flame on your first turn" : "");
    var lit = attr("Presence") >= 3, halo = kr >= 3 ? 3 : lit || kr ? 1 : 0;
    return {
      def: def, armor: armor, guard: guard, edge: edge, hp: hp,
      bloodied: Math.floor(hp / 2), vigor: vigor, will: will,
      flameStart: Math.max(0, flame - glum), flameSkip: flame < 0, flameTurn: S.tier >= 5 ? 3 : S.tier >= 3 ? 2 : 1,
      haloStart: halo, haloFrom: lit && kr < 3 ? "Presence" : "Key", keyRank: kr, hit: sz.hit, notes: notes, tech: tb,
      debt: 3 + S.tier, feint: hasTag("Balanced") ? 1 : 2, gambits: gearGambits()
    };
  }

  // A Servant's species: one of the ready-made ones, or their own (S.species)
  function speciesNow() { return S.people === OWN ? S.species : byName(origin(S).species, S.people); }
  function speciesName() { return S.people === OWN ? S.species.name.trim() || "Own species" : S.people; }

  // ------------------------------------------------------------ owned techniques
  function nodeInfo(t, id) {
    var tr = tree(t);
    if (id === "root" && isSide(t)) return { name: tr.form.name, type: "Practice", slot: tr.form.slot, text: tr.form.text, tier: 1 };
    if (id === "root") return { name: tr.form.name, type: "Form", text: tr.form.text.replace(/ \(below\)/g, ""), tier: (tr.rules && tr.rules.rootTier) || 1 };
    if (id === "cap") return { name: tr.capstone.name, type: "Capstone", slot: tr.capstone.slot, text: tr.capstone.text, tier: 5, weapon: tr.capstone.weapon };
    var n = nodeOf(t, id);
    return Object.assign({}, n, { branch: tr.branches[n.branch].name, upgradesName: n.upgrades === "root" ? tr.form.name : n.upgrades });
  }

  function loadoutCandidates() {
    var out = [];
    var d = disc(S);
    if (!d) return out;
    takenAbilities().forEach(function (a) {
      if (SLOT_TYPES[a.type]) out.push({ id: "d:" + a.name, name: a.name, type: a.type, slot: slotOf(a), src: S.discipline });
    });
    Object.keys(S.nodes).forEach(function (t) {
      if (!tree(t)) return;
      S.nodes[t].forEach(function (id) {
        if (id === "root" || isSide(t)) return; // nothing in a companion art takes a slot
        var n = nodeInfo(t, id);
        if (SLOT_TYPES[n.type] || n.type === "Capstone") {
          var ups = S.nodes[t].filter(function (u) { var x = nodeOf(t, u); return x && x.upgrades === id; });
          out.push({ id: "t:" + t + ":" + id, name: n.name, type: n.type, slot: slotOf(n), weapon: n.weapon, src: t + (ups.length ? " · upgraded: " + ups.join(", ") : "") });
        }
      });
    });
    ownedRelicPowers().forEach(function (p) {
      if (!SLOT_TYPES[p.type] && p.type !== "Legend") return;
      var ups = ownedRelicPowers().filter(function (u) { return u.upgrades === p.name; }).map(function (u) { return u.name; });
      out.push({ id: "r:" + p.name, name: p.name, type: p.type, slot: slotOf(p), src: relicLabel() + (ups.length ? " · upgraded: " + ups.join(", ") : "") });
    });
    spells().forEach(function (sp) {
      if (!SLOT_TYPES[sp.type]) return;
      var dp = [sp.verb, sp.subject].filter(isDeep);
      var au = artUps(sp.name).map(function (x) { return x.name; });
      out.push({ id: sp.id, name: sp.name, type: sp.type, slot: slotOf(sp), src: "Spell · " + madeOf(sp) + (dp.length ? " · deepened: " + dp.join(", ") : "") + (au.length ? " · upgraded: " + au.join(", ") : "") });
    });
    artActives().forEach(function (x) { out.push({ id: "x:" + x.name, name: x.name, type: x.type, slot: slotOf(x), src: artSub(x) }); });
    return out;
  }
  function formOptions() {
    var out = [];
    Object.keys(S.nodes).forEach(function (t) {
      if (!tree(t) || !has(t, "root") || isSide(t)) return;
      out.push(t);
      tree(t).nodes.forEach(function (n) { if (n.type === "Stance" && has(t, n.name)) out.push(t + "::" + n.name); });
    });
    artColours().forEach(function (c) { out.push("art:" + c); });
    return out;
  }
  // Some styles limit how heavy the armour can be in their Form, and only those mention it (styles.md#armour-in-a-form)
  function armourLimit(f) { var t = tree(formTree(f)); return t && t.armour || "Any"; }
  function limitText(l) { return l === "None" ? "no armour" : "light armour at most"; }
  function formFits(f, weight) { var l = armourLimit(f); return !!S.override || l === "Any" || WEIGHTS.indexOf(weight || armourWeight().name) <= WEIGHTS.indexOf(l); }
  // the Forms they know and can be in, in the armour they wear
  function formsWorn() { return formOptions().filter(function (f) { return formFits(f); }); }

  // ------------------------------------------------------------ checks
  function checks() {
    var w = [], x = xp(), st = stats();
    if (x.spent > x.budget) w.push(["bad", "You've spent " + x.spent + " XP but only have " + x.budget + "."]);
    if (x.spent < x.budget) w.push(["todo", (x.budget - x.spent) + " XP left to spend."]);
    var ta = takenAbilities().length, fa = freeAbilities();
    if (S.lost.length && (ta < fa || xpLeft() >= 3)) w.push(["todo", S.lost.map(function (l) { return l.n; }).join(" and ") + (S.lost.length > 1 ? " are" : " is") + " gone from the rules. Pick " + (S.lost.length > 1 ? "others in their" : "another ability in its") + " place" + (S.lost.some(function (l) { return l.gift; }) ? ", with a free talent" : "") + "."]);
    if (fa - ta > S.lost.length) w.push(["todo", "Pick " + (fa - ta) + " more free Discipline abilit" + (fa - ta > 1 ? "ies" : "y") + "."]);
    if (S.tier >= 4 && !S.mastery && ta) w.push(["todo", "Choose which Discipline ability gets its mastery (rung 4)."]);
    attrGroups().forEach(function (g) {
      var k = D.attributes.filter(function (a) { return a.group === g; }).length, n = groupDots(g) - k, want = ATTR_GROUP_DOTS - k;
      if (n < want) w.push(["todo", "Place " + (want - n) + " more " + g + " Attribute dot" + (want - n > 1 ? "s" : "") + "."]);
    });
    var sp = specCount();
    if (sp < specialtyMax()) w.push(["todo", "Write " + (specialtyMax() - sp) + " more specialt" + (specialtyMax() - sp > 1 ? "ies" : "y") + "."]);
    var dots = actionFreeUsed(), cap = actionCap().total;
    if (dots < cap) w.push(["todo", "Place " + (cap - dots) + " more action dot" + (cap - dots > 1 ? "s" : "") + "."]);
    var mp = meritPoints();
    var mx = meritMax();
    if (mp < meritFree()) w.push(["todo", "Spend " + (meritFree() - mp) + " more Merit point" + (meritFree() - mp > 1 ? "s" : "") + "."]);
    if (origin(S).species && S.people === OWN && !S.species.name.trim()) w.push(["todo", "Name your species."]);
    var unsaid = S.ideals.filter(function (t) { return !t.trim(); }).length;
    if (unsaid) w.push(["todo", "Write " + (unsaid === 3 ? "your three Ideals" : unsaid + " more Ideal" + (unsaid > 1 ? "s" : "")) + "."]);
    S.burdens.forEach(function (b) { if (!b.on[0] || !b.on[1]) w.push(["todo", "Say which two actions " + (b.t.trim() || "your Burden") + " weighs on."]); });
    if (S.artRefund) { var ra = Array.isArray(S.artRefund) ? S.artRefund : ["Space"], many = ra.length > 1; w.push(["warn", (many ? ra.slice(0, -1).join(", ") + " and " + ra[ra.length - 1] + " have arts" : ra[0] + " has an art") + " of " + (many ? "their" : "its") + " own now: the 3 XP you spent on deepening " + (many ? "each of them" : "it") + " is back to spend on the Art step."]); }
    if (S.artNote) w.push(["warn", "Your old Art tree is now Words of the Art: check your Words on the Art step."]);
    if (S.path === "Art" && !artColours().length) w.push(["todo", "Learn your free subject on the Art step."]);
    if (!formOptions().length) w.push(["todo", "Learn at least one Form (a martial style, or a subject of the Art)."]);
    var heavy = formOptions().filter(function (f) { return !formFits(f); });
    if (heavy.length) w.push([S.form ? "warn" : "todo", armourWeight().name + " armour is too heavy for " + heavy.map(function (f) { return formInfo(f).name + " (" + limitText(armourLimit(f)) + ")"; }).join(", ") + (S.form ? "." : ". You have no stance to fight in: change your armour on the Gear step, or learn another Form.")]);
    if (isVatra()) w.push(["warn", "Subjects of two colours make you a vatra: a second Will, and a Taboo."]);
    if (artOpen() && !S.implement && !keyRank()) w.push(["todo", "Pick your implement on the Art step."]);
    artColours().forEach(function (c) { if (needsRoad(c) && !roadOf(c)) w.push(["todo", "Say where your " + c + " Art came from, on the Art step."]); });
    S.workings.forEach(function (n) { if ((working(n) || {}).black) w.push(["warn", n + " also needs one word of the Black Art, which only your GM can give you."]); });
    if (artifactRating() >= 2 && !inRun() && !relicMaterial()) w.push(["todo", "Choose what your relic is made of (Gear step)."]);
    if (artifactRating() >= 2 && !inRun() && !ownedRelicPowers().length) w.push(["todo", "Pick your relic's waking gift: one Tier I power, free (Gear step)."]);
    var owe = takers().filter(function (k) { return !gaveNow(k); }).length;
    if (owe) w.push(["todo", "Choose what Twenty Five Purities has cost you" + (owe > 1 ? " (" + owe + " to choose)" : "") + " on the Martial step."]);
    if (S.armour === "Heavy" && S.discipline === "Iron Monk") w.push(["warn", "Some Iron Monk powers only work unarmoured."]);
    var cands = loadoutCandidates().length;
    if (cands && S.loadout.length < Math.min(LOADOUT_MAX, cands)) w.push(["todo", "Fill your loadout (" + S.loadout.length + " of " + Math.min(LOADOUT_MAX, cands) + ")."]);
    if (!S.name) w.push(["todo", "Give your character a name."]);
    return w;
  }

  // ------------------------------------------------------------ html helpers
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function opt(value, label, sel) { return '<option value="' + esc(value) + '"' + (sel ? " selected" : "") + ">" + esc(label) + "</option>"; }
  function attrs(act, v, extra) { return ' data-act="' + act + '"' + (v != null ? ' data-v="' + esc(v) + '"' : "") + (extra || ""); }
  // whose words these are, for the notes over them (keywords.js): "breath" is one thing in one style and another in the next
  function kwin(style) { return style ? ' data-kwin="' + esc(style) + '"' : ""; }
  function feat(label, name, text, up, style) {
    return '<div class="kc-feat"' + kwin(style) + '><div class="kc-feat-k">' + esc(label) + "</div><div><b>" + esc(name || "") + "</b>" + (name ? " " : "") + esc(text) +
      (up ? '<div class="kc-up">' + esc(up) + "</div>" : "") + "</div></div>";
  }
  function toggle(on, act, v, label, extra) {
    return '<button type="button" class="kc-switch' + (on ? " on" : "") + '" role="switch" aria-checked="' + !!on + '"' + attrs(act, v, extra) + '><span class="kc-knob"></span>' + label + "</button>";
  }
  // What a blocked control looks like: grey when it can't be bought, a lock at full
  // brightness when the character already has it and it can't be undone.
  function dim(why, mine) { return !why ? "" : mine ? " kept" : " no"; }
  function lockMark(why) { return why ? '<span class="kc-lock" aria-hidden="true"></span>' : ""; }
  function chip(on, act, v, label, title, why) {
    return '<button type="button" class="kc-chip' + (on ? " on" : "") + dim(why, on) + '" aria-pressed="' + !!on + '"' + attrs(act, v) + blocked(why, title) + ">" + (on ? lockMark(why) : "") + label + "</button>";
  }
  function seg(items, cur, act) {
    return '<div class="kc-seg" role="group">' + items.map(function (it) {
      return '<button type="button" class="' + (cur === it.v ? "on" : "") + '" aria-pressed="' + (cur === it.v) + '"' + attrs(act, it.v) + (it.title ? ' title="' + esc(it.title) + '"' : "") + ">" + it.label + "</button>";
    }).join("") + "</div>";
  }
  function blocked(why, title) {
    // A greyed-out or locked control: it still gets clicks, so a tap can show why.
    var tip = why || title;
    return (tip ? ' title="' + esc(tip) + '"' : "") + (why ? ' aria-disabled="true" data-why="' + esc(why) + '"' : "");
  }
  function limitWhy(n, max, what) { return !S.override && n >= max ? "You can have " + max + " " + what + ". Remove one first" + (ARENA ? "." : ", or turn on GM override.") : ""; }
  function typeBadge(t) { return '<span class="kc-type kc-' + esc(String(t).toLowerCase()) + '">' + esc(t) + "</span>"; }
  // The turn slot an ability spends (combat.md#turn-slots): written on the rules
  // pages for actives; every gambit an ability gives is a Strike and every interrupt an Interrupt.
  function slotOf(o) { return !o ? "" : o.slot || (o.type === "Gambit" ? "Strike" : o.type === "Interrupt" ? "Interrupt" : ""); }
  function slotBadge(o) {
    var sl = slotOf(o); return sl && sl !== o.type ? '<span class="kc-slotb" title="Turn slot: what it spends on your turn">' + esc(sl) + "</span>" : "";
  }
  // The attack tag it needs, in a box of its own colour (hooks/creator_data.py, weapon_box)
  function needBox(o) { return o && o.weapon ? '<span class="kx-need" data-n="' + o.weapon.length + '" title="' + (o.weapon[0] === "Blunt" ? "An Unarmed blow with no edge: never Bladed" : "Needs this kind of attack") + '">' + esc(o.weapon.join(" or ")) + "</span>" : ""; }
  function section(title, meta, body) {
    return '<section class="kc-sec"><header><h3>' + esc(title) + "</h3>" + (meta ? '<span class="kc-meta">' + meta + "</span>" : "") + "</header>" + body + "</section>";
  }
  function counter(n, of, word) { return '<span class="kc-pill' + (n === of ? " ok" : n > of ? " over" : "") + '">' + n + " / " + of + (word ? " " + word : "") + "</span>"; }

  // ------------------------------------------------------------ is this a legal new character?
  // For the Classic Arena (play-arena.js), which only lets in what the rules give a brand new character: Tier I,
  // D.xp.creation XP, no game master override, nothing from play, and nothing left to pick that a fight needs.
  // Works on a copy of s. Returns { faults, notes, build }: each fault is { tab, step, sec, text, also } (sec: the
  // section's heading, or "" for the top of the step; also: other steps it's about), and build is s with everything
  // that isn't allowed taken off it, except what only the player can choose to give up.
  function newCheck(s) {
    var own = S, faults = [], notes = [], out;
    function bad(tab, sec, text, also) { faults.push({ tab: tab, step: STEPS.filter(function (q) { return q.id === tab; })[0].label, sec: sec, text: text, also: also || [] }); }
    function some(l) { return l.slice(0, 5).join(", ") + (l.length > 5 ? " and " + (l.length - 5) + " more" : ""); }
    // everything they have, as [step, section, name]
    function held() {
      var l = [];
      Object.keys(S.abilities).forEach(function (a) { l.push(["discipline", "Abilities", a]); });
      [S.mastery].concat(S.masteries).filter(Boolean).forEach(function (a) { l.push(["discipline", "Abilities", "the mastery of " + a]); });
      Object.keys(S.nodes).forEach(function (t) { S.nodes[t].forEach(function (id) { l.push(["trees", "", (nodeInfo(t, id) || {}).name || id]); }); });
      S.words.forEach(function (w) { l.push(["art", ARTSEC, w]); });
      S.deep.forEach(function (w) { l.push(["art", ARTSEC, w + ", deepened"]); });
      S.arts.forEach(function (n) { l.push(["art", ARTSEC, n]); });
      S.workings.forEach(function (n) { l.push(["art", ARTSEC, n]); });
      ownedRelicPowers().forEach(function (r) { l.push(["gear", "Relic", r.name]); });
      return l;
    }
    try {
      // as saved, with the limits off, so that nothing is quietly taken away before it has been counted
      S = Object.assign(fromSaved(JSON.parse(JSON.stringify(s))), { adv: null, override: true }); normalize();
      var was = held(), tier = S.tier, slots = S.loadout.length, tags = S.weapon.tags.length, got = s.xpEarned == null || s.xpEarned === "" ? defaultXp() : +s.xpEarned;
      var key = S.key.has && !keyBlock(), others = S.relicsOther, burdens = S.burdens.length, story = S.meritStory;
      // and as the rules make them: nothing kept from older rules or from play
      Object.assign(S, { tier: 1, override: false, xpEarned: D.xp.creation, meritStory: 0, respread: false, attrOld: {}, flameOld: [], formGift: "", oldFist: false, oldSwings: false, lost: [], burdens: [], relicsOther: 0 });
      S.key.has = false;
      Object.keys(S.abilities).forEach(function (a) { S.abilities[a].gift = false; });
      normalize();
      var now = held().map(function (x) { return x[2]; }), gone = {};
      if (tier > 1) bad("origin", "Tier", "This is a Tier " + ROMAN[tier] + " character. A new one is Tier I.");
      if (!S.name.trim()) bad("origin", "Name", "Give your character a name.");
      was.forEach(function (x) { if (now.indexOf(x[2]) < 0) { var k = x[0] + "|" + x[1]; (gone[k] = gone[k] || []).push(x[2]); } });
      Object.keys(gone).forEach(function (k) { bad(k.split("|")[0], k.split("|")[1], "Not open to a new Tier I character: " + some(gone[k]) + "."); });
      if (slots > LOADOUT_MAX) bad("loadout", "Active abilities", LOADOUT_MAX + " active abilities at most, and this loadout has " + slots + ".");
      if (tags > S.weapon.tags.length) bad("gear", "Weapon", S.weapon.tags.length + " weapon tags at most, and this has " + tags + ".");
      if (key) bad("gear", "Key", "A Key comes from the story. A new character has none.");
      if (others) bad("gear", "Relic", "Other relics come from play. A new character has none besides their own.");
      if (burdens) bad("life", "Burdens", "Burdens come from play. A new character has none.");
      // XP, and where it went. The player decides what to give back
      var x = xp(), by = [
        ["trees", Object.keys(S.nodes).reduce(function (n, t) { return n + S.nodes[t].reduce(function (m, id) { return m + nodeCost(t, id, x.free); }, 0); }, 0)],
        ["discipline", 3 * Math.max(0, takenAbilities().length - freeAbilities()) + takenAbilities().reduce(function (n, a) { var m = S.abilities[a.name]; return n + talentPrice(m, m.talents.length); }, 0)],
        ["art", artCost().total],
        ["attributes", attrXp(S.attributes) + ACTION_COST * actionBought() + SPEC_COST * specBought()],
        ["life", MERIT_COST * meritBought()], ["gear", relicXp()]
      ].filter(function (q) { return q[1]; }).sort(function (a, b) { return b[1] - a[1]; });
      if (x.spent > x.budget) bad(by[0][0], by[0][0] === "discipline" ? "Abilities" : "", (Object.keys(gone).length ? "Without those, it still costs " : "This character costs ") + x.spent + " XP, and a new one has " + x.budget + ". Give back " + (x.spent - x.budget) + " XP. Spent on " +
        by.map(function (q) { return STEPS.filter(function (z) { return z.id === q[0]; })[0].label + ": " + q[1]; }).join(", ") + "." + (story && meritBought() ? " Merit points from the story don't count here." : ""), by.slice(1).map(function (q) { return q[0]; }));
      // what a fight needs, still to pick
      var few = freeAbilities() - takenAbilities().length;
      if (few > 0) bad("discipline", "Abilities", "Pick " + few + " more " + (few > 1 ? "abilities. They're free." : "ability. It's free."));
      attrGroups().forEach(function (g) { var n = ATTR_GROUP_DOTS - groupDots(g); if (n > 0) bad("attributes", g, "Place " + n + " more " + g + " dot" + (n > 1 ? "s" : "") + "."); });
      if (S.path === "Art" && !artColours().length) bad("art", ARTSEC, "Learn a subject. The first is free.");
      else if (!formOptions().length) bad("trees", "", "Learn a Form to fight in: a martial style, or a subject of the Art.");
      else if (!S.form) bad("gear", "Armour", armourWeight().name + " armour is too heavy for every Form this character knows.");
      if (artOpen() && !S.implement) bad("art", "Implement", "Pick an implement. It's free.");
      artColours().forEach(function (c) { if (needsRoad(c) && !roadOf(c)) bad("art", ARTSEC, "Say where the " + c + " Art came from."); });
      if (takers().some(function (k) { return !gaveNow(k); })) bad("trees", "", "Choose what " + PURITIES + " has cost.");
      // worth saying, but it doesn't keep them out
      if (got > D.xp.creation) notes.push("They go in with " + D.xp.creation + " XP, as a new character does. The other " + (got - D.xp.creation) + " stays on the sheet.");
      if (x.spent < x.budget) notes.push((x.budget - x.spent) + " XP not spent yet. You can spend it in the arena.");
      var cands = loadoutCandidates().length, room = Math.min(LOADOUT_MAX, cands) - S.loadout.length;
      if (room > 0) notes.push("The loadout has room for " + room + " more.");
      var blank = [[actionFreeUsed() < actionCap().total, "actions"], [specCount() < specialtyMax(), "specialties"], [S.ideals.some(function (t) { return !t.trim(); }), "Ideals"], [meritPoints() < meritFree(), "Merits"]].filter(function (q) { return q[0]; }).map(function (q) { return q[1]; });
      if (blank.length) notes.push("Not finished, but the arena never uses it: " + blank.join(", ") + ".");
      out = { faults: faults, notes: notes, left: Math.max(0, x.budget - x.spent), cut: was.length > now.length || slots > LOADOUT_MAX || tags > S.weapon.tags.length, build: S };
    } finally { S = own; }
    return out;
  }

  // ------------------------------------------------------------ quick start
  var TEMPLATES = [
    { title: "Maya-style Cutter", pitch: "A sword-saint in the making: one perfect cut, and a blade that can't be stopped.",
      origin: "Human", path: "Edge", discipline: "Cutter", abilities: ["Draw and Cut", "Parting Cut"],
      nodes: { "The Art of Cutting": ["root", "Clean Line", "Edge of Intent", "Half-Step"] }, attributes: { Might: 1, Grace: 3, Wits: 2, Presence: 2, Guile: 1, Resolve: 3 }, specialties: [["Finesse", "swordplay drills"], ["Sense", "reading an opponent"]], weapon: { name: "Broken heirloom jian", size: "Medium", tags: ["Balanced", "Piercing"] }, armour: "None",
      actions: { Finesse: 3, Sense: 2, Travel: 1 }, merits: { Artifact: 2, Contacts: 1 }, ideals: ["I settled it with one clean cut", "I did something worthy of my teacher's line", "I refused to kneel"] },
    { title: "Iron Monk brawler", pitch: "A drunken street fighter whose bottle, fists and furniture all hit like hammers.",
      origin: "Human", path: "Breath", discipline: "Iron Monk", abilities: ["Bottle to the Head", "Iron Body"],
      nodes: { "Pankrash Circle Fighting": ["root", "Planted Feet", "Round and Back", "Pankration Hold"] }, attributes: { Might: 3, Grace: 2, Wits: 1, Presence: 3, Guile: 1, Resolve: 2 }, specialties: [["Endure", "holding my drink"], ["Sway", "tavern talk"]], weapon: { name: "Fists and a wine jug", size: "Light", tags: [] }, armour: "None",
      actions: { Force: 3, Endure: 2, Sway: 1 }, merits: { Allies: 2, Contacts: 1 }, ideals: ["I let them strike first", "I stood up for the poor of my ward", "I shared a drink with someone who didn't deserve it"] },
    { title: "Devil gang boss", pitch: "A masked devil with a crew of lackeys who pile onto whoever looks at the boss wrong.",
      origin: "Devil", path: "Iron", discipline: "The Boss", abilities: ["Get Him!", "Make an Example"],
      nodes: { "Pankrash Circle Fighting": ["root", "Pankration Hold", "Round and Back", "No Form at All"] }, attributes: { Might: 3, Grace: 1, Wits: 2, Presence: 3, Guile: 2, Resolve: 1 }, specialties: [["Command", "my crew"], ["Sway", "shaking people down"]], weapon: { name: "Iron-shod gauntlets", size: "Light", tags: ["Worn", "Smashing"] }, armour: "Light",
      actions: { Command: 3, Sway: 2, Force: 1 }, merits: { Followers: 2, Resources: 1 }, ideals: ["I made someone show me respect", "I got a better price than I was offered", "I saw that my crew ate first"] },
    { title: "Angel of the Thorn", pitch: "A holy wall of the Old Law who stands between the innocent and the devils.",
      origin: "Angel", path: "Iron", discipline: "Wall of Throne", abilities: ["Plant the Staff", "Judgment", "Shield Wall"],
      nodes: { "Krayu Mat": ["root", "Petal Shield", "First Feather", "Law in the Bones"] }, attributes: { Might: 3, Grace: 1, Wits: 2, Presence: 2, Guile: 1, Resolve: 3 }, specialties: [["Study", "the Old Law"], ["Sense", "devils in disguise"]], weapon: { name: "Knight's spear", size: "Medium", tags: ["Piercing", "Defensive"] }, armour: "Heavy",
      actions: { Force: 2, Endure: 2, Study: 2 }, merits: { Backing: 2, Influence: 1 }, ideals: ["I stood between the innocent and harm", "I upheld the Old Law when it was hard", "I caught a devil in a lie"] },
    { title: "White Hand sorcerer", pitch: "A slippery mage of division who blinks across the field and steals moments.",
      origin: "Human", path: "Art", discipline: "White Hand", abilities: ["Blink Strike", "Haste"],
      nodes: {}, words: ["Space", "Cut", "Bind", "Turn", "Self"], attributes: { Might: 1, Grace: 2, Wits: 3, Presence: 1, Guile: 3, Resolve: 2 }, specialties: [["Study", "forbidden texts"], ["Sneak", "slipping through crowds"]], weapon: { name: "Knife", size: "Light", tags: ["Concealable"] }, armour: "None",
      actions: { Study: 3, Sense: 2, Sneak: 1 }, merits: { Contacts: 2, Resources: 1 }, ideals: ["I was gone before they knew I'd been there", "I learned something my master hid from me", "I paid the price for a secret"] },
    { title: "Goblin shadow hunter", pitch: "A goblin trapper who smells fear, and whose beast runs down what gets away.",
      origin: "Servant", people: "Goblin", path: "Edge", discipline: "The Hunter", abilities: ["Trap", "Bring It Down"],
      nodes: { "The Shadow Arts": ["root", "Panther Silence", "Wasp's Brand", "Toad Glands", "Coated Edge"] }, clan: "Panther", attributes: { Might: 1, Grace: 3, Wits: 2, Presence: 1, Guile: 3, Resolve: 2 }, specialties: [["Sense", "smelling fear"], ["Sneak", "rooftops"]], weapon: { name: "Throwing knives", size: "Light", tags: ["Thrown", "Concealable"] }, armour: "Light",
      actions: { Sneak: 3, Sense: 2, Sway: 1 }, merits: { Contacts: 2, Allies: 1 }, ideals: ["I left no witnesses", "I did my guild proud", "I kept a contract to the letter"] }
  ];

  function applyTemplate(t) {
    var keep = { tier: 1, player: S.player };
    S = Object.assign(blank(), keep, {
      born: Date.now(),
      name: "", origin: t.origin, people: t.people || "", path: t.path, discipline: t.discipline,
      armour: t.armour, ideals: t.ideals.slice(), merits: Object.assign({}, t.merits), tab: "origin"
    });
    t.abilities.forEach(function (a) { S.abilities[a] = newAbility(); });
    Object.keys(t.nodes).forEach(function (n) { S.nodes[n] = t.nodes[n].slice(); });
    S.words = (t.words || []).slice(); if (S.path === "Art") S.implement = "Mirror"; S.clan = t.clan || "";
    S.weapon = Object.assign(blank().weapon, t.weapon, { tags: t.weapon.tags.slice(), kinds: (t.weapon.kinds || guessKinds(t.weapon)).slice() });
    D.actions.forEach(function (a) { S.actions[a.name] = t.actions[a.name] || 0; });
    S.attributes = Object.assign({}, blank().attributes, t.attributes);
    S.specialties = t.specialties.map(function (q) { return { a: q[0], t: q[1] }; });
    normalize();
    autoLoadout();
  }

  function autoLoadout() {
    var c = loadoutCandidates();
    S.loadout = c.slice(0, LOADOUT_MAX).map(function (q) { return q.id; });
    var forms = formsWorn();
    if (forms.length && forms.indexOf(S.form) < 0) S.form = forms[0];
  }

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function shuffle(list) { var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  var NAME_A = ["Ash", "Vo", "Mer", "Kai", "Tul", "Sa", "Ren", "Iro", "Zan", "Pel", "Oru", "Dha", "Lin", "Quo", "Ves", "Ama", "Gor", "Hesh", "Nim", "Tala"];
  var NAME_B = ["ra", "ten", "mo", "ish", "ul", "ka", "van", "dre", "sha", "o", "ri", "eth", "um", "ai", "ok"];
  // the three kinds of Ideal (beyond-combat.md), with some to start from
  var IDEALS = [
    { kind: "How you act", hint: "e.g. I talked first and drew second", list: ["I talked first and drew second", "I hit the problem until it stopped", "I found the way nobody was watching", "I asked the question nobody else would", "I got there first", "I kept my temper when it counted"] },
    { kind: "Where you come from", hint: "Your people, your faith or your teachers", list: ["I did something worthy of my teacher", "I stood up for the ward that raised me", "I got my way against a stronger will", "I gave something up and asked for nothing", "I made amends for harm I've done"],
      by: { Human: ["I did what I was told couldn't be done"], Devil: ["I got paid", "I made a deal they'll remember"], Angel: ["I upheld the Old Law when it was hard"], Servant: ["I finished the work", "I did my guild proud"] } },
    { kind: "Your own", hint: "Whatever is only yours", list: ["I put my sworn sister before myself", "I got closer to the one who broke my sword", "I learned something about the Key that calls to me", "I chose gold over glory", "I refused to be owned", "I made time for wine, song and good company"] }
  ];
  function someIdeal(i) { var k = IDEALS[i], own = (k.by || {})[S.origin] || []; return pick(own.length && Math.random() < 0.5 ? own : k.list); }

  var rolled = ""; // the last random character, as rolled
  function asRolled() { return JSON.stringify(Object.assign({}, S, { tab: "" })); }
  function randomCharacter() {
    var tier = S.tier, player = S.player;
    S = Object.assign(blank(), { tier: tier, player: player, tab: "origin", born: Date.now() });
    var o = pick(D.origins);
    S.origin = o.name;
    if (o.species) S.people = pick(o.species).name;
    S.path = pick(D.paths.filter(function (p) { return !pathBlock(p.name); })).name;
    S.discipline = pick(discsFor(S.path)).name;
    normalize();
    shuffle(disc(S).abilities.filter(function (a) { return !rungWhy(a); })).slice(0, freeAbilities()).forEach(function (a) { S.abilities[a.name] = newAbility(); });
    if (S.tier >= 4) S.mastery = takenAbilities()[0].name;
    // Spend XP on Words of the Art (Art Paths, in their own colour) or on one martial style tree, in valid order.
    if (S.path === "Art") randomWords();
    if (clanChoices().length) S.clan = pick(clanChoices()).name;
    var trees = D.trees.filter(function (t) { return !treeBlock(t) && !nodeGate(t.name, "root") && t.kind === "style"; });
    var t = pick(trees).name, guard = S.path === "Art" ? 99 : 0;
    if (!guard && !nodeGate(t, "root") && !xpBlock(nodeCost(t, "root", freeRootTree()), "")) owned(t).push("root");
    while (guard++ < 40) {
      var free = freeRootTree();
      var opts = ["cap"].concat(tree(t).nodes.map(function (n) { return n.name; }))
        .filter(function (id) { return id && !has(t, id) && !nodeGate(t, id) && !xpBlock(nodeCost(t, id, free), ""); });
      if (!opts.length) break;
      owned(t).push(pick(opts));
    }
    if (!S.nodes[t] || !S.nodes[t].length) delete S.nodes[t];
    // Leftover XP buys extra Discipline abilities.
    shuffle(disc(S).abilities).forEach(function (a) {
      if (!S.abilities[a.name] && !abilityBlock(a)) S.abilities[a.name] = newAbility();
    });
    var talk; while ((talk = shuffle(talentsToBuy())[0])) S.abilities[talk[0]].talents.push(talk[1]);
    // Actions: spread the free dots, none above 3.
    var dots = actionCap().total, acts = shuffle(D.actions);
    for (var k = 0; k < dots; k++) {
      var a = acts[k % 4];
      if (S.actions[a.name] < 3) S.actions[a.name]++; else S.actions[acts[4].name]++;
    }
    attrGroups().forEach(function (g) {
      var names = shuffle(D.attributes.filter(function (q) { return q.group === g; }).map(function (q) { return q.name; }));
      var spread = Math.random() < 0.3 ? [2, 2, 2] : [3, 2, 1];
      names.forEach(function (n, i) { S.attributes[n] = spread[i] || 1; });
    });
    var SPEC = ["haggling", "rooftops", "old scripture", "devil lore", "reading lies", "bar fights", "the Bank's rules", "tracking", "first aid", "forged papers"];
    shuffle(SPEC).slice(0, specialtyMax()).forEach(function (t) { S.specialties.push({ a: pick(D.actions).name, t: t }); });
    for (var m = 0; m < meritMax(); m++) { var mm = pick(D.merits.slice(0, 8)); S.merits[mm] = Math.min(3, (S.merits[mm] || 0) + 1); }
    S.ideals = [0, 1, 2].map(someIdeal);
    var size = pick(D.equipment.sizes);
    S.weapon = { name: "", size: size.name, ranged: false, tags: shuffle(D.equipment.tags.map(function (x) { return x.name; }).filter(function (n) { return n !== "Gun" && n !== "Point-Blank" && n !== "Scattershot" && n !== "Flame"; })).slice(0, Math.random() < 0.5 ? 1 : 2), kinds: [pick(["Bladed", "Bladed", "Unarmed"])], relic: false };
    S.hand = Object.assign(noHand(), { k: pick(["empty", "empty", "shield", "weapon"]), kinds: ["Bladed"], tags: ["Paired", pick(["Piercing", "Hooked", "Thrown", "Balanced"])] });
    S.armour = pick(D.equipment.armour.filter(function (x) { return !formOptions().length || formOptions().some(function (f) { return formFits(f, x.name); }); })).name;
    S.name = pick(NAME_A) + pick(NAME_B);
    normalize();
    autoLoadout();
  }

  // ------------------------------------------------------------ level-up
  function snapshot() {
    var ab = {};
    Object.keys(S.abilities).forEach(function (a) { ab[a] = { talents: S.abilities[a].talents.slice(), gift: S.abilities[a].gift, pick: S.abilities[a].pick }; });
    var nodes = {};
    Object.keys(S.nodes).forEach(function (t) { nodes[t] = S.nodes[t].slice(); });
    return { tier: S.tier, abilities: ab, nodes: nodes, mastery: S.mastery, masteries: S.masteries.slice(), attributes: Object.assign({}, S.attributes),
      actions: Object.assign({}, S.actions), merits: Object.assign({}, S.merits),
      words: S.words.slice(), deep: S.deep.slice(), workings: S.workings.slice(), arts: S.arts.slice(), artOpen: S.artOpen,
      relic: ownedRelicPowers().map(function (p) { return p.name; }) };
  }
  function lockedWhy(kind, a, b) {
    if (kind === "node" && isFree(a, b)) return "It came with the circle.";
    if (!S.adv) return kind === "node" && a === SHADOW && b === clanTrick() ? "It came with your clan." : "";
    var base = S.adv.base, msg = ARENA ? "Bought before the last battle, so it stays." : "Bought before this level-up, so it stays. Turn on GM override to change it.";
    if (S.override) return "";
    if (kind === "ability") return base.abilities[a] ? msg : "";
    if (kind === "talent") return base.abilities[a] && base.abilities[a].talents.indexOf(b) >= 0 ? msg : "";
    if (kind === "mastery") return (base.masteries || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "node" && a === SHADOW && b === clanTrick()) return "It came with your clan.";
    if (kind === "node") return (base.nodes[a] || []).indexOf(b) >= 0 ? msg : "";
    if (kind === "action") return base.actions && b < (base.actions[a] || 0) ? msg : "";
    if (kind === "merit") return base.merits && b < (base.merits[a] || 0) ? msg : "";
    if (kind === "attr") return !S.respread && base.attributes && b < (base.attributes[a] || 0) ? msg : "";
    if (kind === "word") return (base.words || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "deep") return (base.deep || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "art") return (base.arts || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "working") return (base.workings || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "open") return base.artOpen ? msg : "";
    if (kind === "relic") return (base.relic || []).indexOf(a) >= 0 ? msg : "";
    if (kind === "core") return "Origin, Path and Discipline are fixed in level-up mode." + (ARENA ? "" : " Turn on GM override to change them.");
    return "";
  }
  // Why talent i of an ability they have can't be bought or given back, or "".
  function talentWhy(a, i) {
    var m = S.abilities[a], n = m.talents.length;
    return m.talents.indexOf(i) >= 0 ? lockedWhy("talent", a, i) : xpBlock(talentPrice(m, n + 1) - talentPrice(m, n), "A talent");
  }
  // [ability, talent] for every talent they could pay for now
  function talentsToBuy() {
    var out = [];
    takenAbilities().forEach(function (a) { a.talents.forEach(function (t, i) { if (S.abilities[a.name].talents.indexOf(i) < 0 && !talentWhy(a.name, i)) out.push([a.name, i]); }); });
    return S.override ? [] : out;
  }
  function lockedHint() {
    return !S.adv || S.override ? "" : " A lock marks what you had before " + (ARENA ? "the last battle" : "this level-up") + ": it still works, but it can't be undone.";
  }
  function climbWhy() {
    if (S.tier >= 5) return "Tier V is the top of the scale.";
    return "";
  }
  function advBar() {
    if (!S.adv) return "";
    var x = xp(), cw = climbWhy();
    if (ARENA) return '<div class="kc-advbar"><div class="kc-adv-t"><b>' + esc(S.name) + " in the arena</b><span>" + (x.budget - x.spent) + " XP to spend · what was bought before the last battle is locked. Your own sheet only changes if you save this to it from the arena.</span></div>" +
      '<button type="button" class="kc-btn"' + attrs("arenaspend") + ">Spend it for me</button>" + '<button type="button" class="kc-btn primary"' + attrs("arenadone") + ">Back to the arena</button></div>";
    var h = '<div class="kc-advbar"><div class="kc-adv-t"><b>Level-up mode</b><span>' + (x.budget - x.spent) + " XP to spend · earlier purchases are locked</span></div>" +
      '<div class="kc-adv-add"><input type="number" min="1" max="50" value="3" data-k="advAmount" aria-label="XP to add"><input data-k="advNote" placeholder="What for (optional)"><button type="button" class="kc-btn"' + attrs("advadd") + ">Add XP</button></div>" +
      '<button type="button" class="kc-btn' + (cw ? " no" : " primary") + '"' + attrs("climb") + blocked(cw) + ">Climb to Tier " + ROMAN[Math.min(5, S.tier + 1)] + "</button>" +
      '<button type="button" class="kc-btn"' + attrs("advdone") + ">Finish level-up</button></div>";
    if (S.tier < 5) h += '<p class="kc-hint">Climbing is the GM\'s call at a story milestone. Characters usually have about ' + D.xp.thresholds[S.tier] + " XP earned by Tier " + ROMAN[S.tier + 1] + "; this one has " + x.budget + ".</p>";
    if (S.adv.log.length) h += '<p class="kc-hint kc-advlog">This session: ' + esc(S.adv.log.map(function (l) { return l.text; }).join(" · ")) + "</p>";
    return h;
  }

  // ------------------------------------------------------------ share links
  function b64url(bytes) { var s = ""; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64url(str) { var s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); var out = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
  function streamBytes(bytes, stream) { return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function shareData() { var d = Object.assign({}, S); delete d.tab; delete d.portrait; delete d.adv; delete d.play; if (ICON.picture(d.icon)) delete d.icon; return d; }
  function encodeBuild() {
    var bytes = new TextEncoder().encode(JSON.stringify(shareData()));
    if (typeof CompressionStream === "function") return streamBytes(bytes, new CompressionStream("deflate-raw")).then(function (z) { return "z" + b64url(z); });
    return Promise.resolve("j" + b64url(bytes));
  }
  function decodeBuild(code) {
    var bytes = unb64url(code.slice(1));
    var p = code[0] === "z" ? streamBytes(bytes, new DecompressionStream("deflate-raw")) : Promise.resolve(bytes);
    return p.then(function (b) { var d = JSON.parse(new TextDecoder().decode(b)); if (!d || d.v !== 1) throw new Error("bad"); return d; });
  }
  function shareLink() {
    return encodeBuild().then(function (code) { return new URL(RULES + "creator/", location.href).href + "#b=" + code; });
  }
  var incoming = null;
  function checkIncoming() {
    var m = /[#&]b=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return;
    decodeBuild(m[1]).then(function (d) { incoming = d; render(); })
      .catch(function () { incoming = { bad: true }; render(); });
  }
  function incomingBar() {
    if (!incoming) return "";
    if (incoming.bad) return '<div class="kc-advbar kc-inbar"><div class="kc-adv-t"><b>That share link is damaged</b><span>Ask for it again.</span></div><button type="button" class="kc-btn"' + attrs("inkeep") + ">Dismiss</button></div>";
    var d = incoming;
    return '<div class="kc-advbar kc-inbar"><div class="kc-adv-t"><b>Shared character: ' + esc(d.name || "Unnamed") + "</b><span>Tier " + ROMAN[d.tier] + " " + esc(d.origin) + " · " + esc(d.discipline) +
      ". Opening it replaces the build in this browser.</span></div>" +
      '<button type="button" class="kc-btn primary"' + attrs("inopen") + ">Open it</button><button type=\"button\" class=\"kc-btn\"" + attrs("inkeep") + ">Keep mine</button></div>";
  }

  // ------------------------------------------------------------ portrait
  function loadPortrait(file) {
    if (!file || !/^image\//.test(file.type)) return;
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 360, sc = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        S.portrait = c.toDataURL("image/jpeg", 0.82);
        render();
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  // ------------------------------------------------------------ steps
  var STEPS = [
    { id: "origin", label: "Origin", hint: "Who you are: Tier and people." },
    { id: "discipline", label: "Discipline", hint: "Your fighting role and its abilities." },
    { id: "attributes", label: "Attributes", hint: "Body and Spirit, actions and specialties: who you are, with a perk or two for fights." },
    { id: "trees", label: "Martial", hint: "Martial styles, bought node by node with XP." },
    { id: "art", label: "Art", hint: "Verbs and subjects that combine into spells, and workings cast outside fights." },
    { id: "life", label: "Life", hint: "Ideals, Burdens, Merits and lineage." },
    { id: "gear", label: "Gear", hint: "Weapon, armour, relic powers and a Key." },
    { id: "loadout", label: "Stances & loadout", hint: "What you bring into a fight." },
    { id: "sheet", label: "Sheet", hint: "Check it, then print or save it." },
    { id: "play", label: "Play", hint: "Your sheet at the table: track HP, Flame, Halo and statuses as the fight goes. Saved on this device." }
  ];
  function stepDone(id) {
    var x = xp();
    switch (id) {
      case "origin": return !!S.name;
      case "discipline": return takenAbilities().length >= freeAbilities() && (S.tier < 4 || !!S.mastery);
      case "trees": return formOptions().length > 0 && x.spent <= x.budget && x.budget - x.spent < 3;
      case "art": return S.path === "Art" ? artColours().length > 0 : true;
      case "attributes": return attrGroups().every(function (g) { return groupDots(g) >= ATTR_GROUP_DOTS; }) && actionFreeUsed() >= actionCap().total &&
        specCount() >= specialtyMax();
      case "life": return meritPoints() >= meritFree() && S.ideals.every(function (t) { return !!t.trim(); });
      case "gear": return !!(S.weapon.name || S.weapon.tags.length);
      case "loadout": var c = loadoutCandidates().length; return !!S.form && S.loadout.length >= Math.min(LOADOUT_MAX, c);
      default: return false;
    }
  }
  function stepIndex() { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === S.tab) return i; return 0; }

  // ------------------------------------------------------------ panels
  function speciesPanel(o) {
    var lw = lockedWhy("core");
    function card(act, v, title, sub, text, on) { return '<button type="button" class="kc-card' + (on ? " on" : lw ? " no" : "") + '" aria-pressed="' + on + '"' + attrs(act, v) + blocked(on ? "" : lw) + '><span class="kc-card-t">' + esc(title) + "</span>" + (sub ? '<span class="kc-card-s">' + esc(sub) + "</span>" : "") + '<span class="kc-card-b">' + esc(text) + "</span></button>"; }
    var h = '<h4 class="kc-sub">Species</h4><div class="kc-cards kc-cards4 kc-species">' + o.species.map(function (p) { return card("people", p.name, p.name, "", p.text, S.people === p.name); }).join("") +
      card("people", OWN, "Make your own", "", "Koss made more servants than anyone has counted. Name one, and say what it was made for.", S.people === OWN) + "</div>";
    if (S.people !== OWN) return h;
    h += '<div class="kc-grid2"><label class="kc-field"><span>What your species is called</span><input data-k="sp-name" maxlength="40" value="' + esc(S.species.name) + '" placeholder="Lamplighter"></label>' +
      '<label class="kc-field"><span>The job Koss made it for</span><input data-k="sp-job" maxlength="120" value="' + esc(S.species.job) + '" placeholder="Keeping the lamps of the lower city"></label></div>';
    return h;
  }
  function panelOrigin() {
    var o = origin(S);
    var h = "";
    if (!S.adv) {
      var qs = '<div class="kc-cards kc-cards3">';
      TEMPLATES.forEach(function (t, i) {
        qs += '<button type="button" class="kc-card kc-tpl"' + attrs("template", i) + '><span class="kc-card-t">' + esc(t.title) + '</span><span class="kc-card-s">' + esc(t.origin + " · " + t.discipline) + '</span><span class="kc-card-b">' + esc(t.pitch) + "</span></button>";
      });
      qs += '</div><div class="kc-row"><button type="button" class="kc-btn"' + attrs("random") + ">Random character</button>" +
        '<span class="kc-hint">Rolls a complete Tier ' + ROMAN[S.tier] + ' character: handy for NPCs and one-shots. A template or random roll replaces the current build.</span></div>';
      h += section("Quick start", "or build from scratch below", qs);
    }
    h += section("Name", "", '<div class="kc-grid2"><label class="kc-field"><span>Character</span><input data-k="name" value="' + esc(S.name) + '" placeholder="Who are they?"></label>' +
      '<label class="kc-field"><span>Player</span><input data-k="player" value="' + esc(S.player) + '"></label></div>');
    h += section("Look and story", "printed on page 4", lookPanel());
    var tiers = [];
    for (var t = 1; t <= (making ? Math.max(1, S.tier) : 5); t++) tiers.push({ v: t, label: '<b class="kc-roman">' + ROMAN[t] + "</b><span>" + TIER_NAMES[t] + "</span>" });
    h += section("Tier", S.adv ? "use Climb a Tier in the level-up bar" : "", seg(tiers, S.tier, "tier") + (making ? '<p class="kc-hint">Everyone in the Classic Arena starts at Tier I.</p>' :
      '<p class="kc-hint">The GM picks the starting Tier; Tier I is the default. A higher Tier gives the XP characters usually have by then (' + D.xp.thresholds.slice(1).join(" / ") + '), plus each Tier\'s rung, action dot and specialty. Free action dots stop at 3; higher ones cost XP. Going back down drops nodes the character can no longer hold.</p>'));
    var cards = '<div class="kc-cards kc-cards4">';
    D.origins.forEach(function (x) {
      var lw = S.origin !== x.name ? lockedWhy("core") : "";
      cards += '<button type="button" class="kc-card' + (S.origin === x.name ? " on" : "") + (lw ? " no" : "") + '"' + attrs("origin", x.name) + blocked(lw) + '><span class="kc-card-t">' + esc(x.name) + '</span><span class="kc-card-s">' + esc(x.flame) + '</span><span class="kc-card-b">' + esc(x.blurb) + "</span></button>";
    });
    cards += "</div>";
    var det = '<div class="kc-detail">';
    if (o.species) det += speciesPanel(o);
    o.extras.filter(function (e) { return !/foe template/i.test(e.name); }).forEach(function (e) { det += feat(e.name, "", e.text); });
    det += "</div>";
    h += section("Origin", esc(o.name), cards + (det === '<div class="kc-detail"></div>' ? "" : det));
    return h;
  }

  // The figure they are in play mode's fights, out of the models play.js has (D.models: [key, name]).
  // "" is the usual one, which play mode picks.
  var modelsOpen = false;
  function modelOf(k) { return D.models.filter(function (m) { return m[0] === k; })[0]; }
  function modelPic(k) { return k ? '<img src="../../assets/models/' + esc(k) + '.webp" alt="" loading="lazy" draggable="false">' : '<i aria-hidden="true">?</i>'; }
  function modelNow() { return modelPic(S.model) + "<span><b>Model: " + esc(modelOf(S.model)[1]) + "</b><small>" + (S.model ? "Who you are in every fight and in the arena." : "Play mode picks one that suits your character.") + "</small></span>"; }
  function modelPanel() {
    return '<details class="kc-models"' + (modelsOpen ? " open" : "") + "><summary>" + modelNow() + '</summary><div class="kc-modelgrid" role="group" aria-label="Model">' + D.models.map(function (m) {
      var on = m[0] === S.model;
      return '<button type="button" class="kc-model' + (on ? " on" : "") + '" aria-pressed="' + on + '"' + attrs("model", m[0]) + ">" + modelPic(m[0]) + "<span>" + esc(m[1]) + "</span></button>";
    }).join("") + '</div><p class="kc-hint">It only changes how you look: a 3D figure on the 3D map, a paper cut-out on the flat one. The game master can still change it during a fight.</p></details>';
  }
  // changed in place, so the list stays where it was scrolled to
  function pickModel(k) {
    S.model = k;
    root.querySelector(".kc-models > summary").innerHTML = modelNow();
    root.querySelectorAll(".kc-model").forEach(function (b) { var on = b.getAttribute("data-v") === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    soft();
  }
  root.addEventListener("toggle", function (e) { if (e.target.classList.contains("kc-models")) modelsOpen = e.target.open; }, true);

  // Their icon in play mode (hero-icon.js): the usual one, a crest from the game's own, or a picture of the player's.
  // Play mode shows it instead of the usual picture wherever a hero is drawn flat; the model is still who they are in 3D.
  var iconWrong = "", crestsOpen = false;
  function crestSvg(n) { return '<svg viewBox="0 0 512 512" aria-hidden="true">' + window.KSBDIcons.body[n] + "</svg>"; }
  function iconPanel() {
    var own = ICON.picture(S.icon), l = ICON.crests(), word = { "": "Usual", own: "Your picture", crest: "A crest" }[own ? "own" : S.icon ? "crest" : ""];
    return '<div class="kc-icon"><span class="kc-icon-now">' + (own ? ICON.img(S.icon, "") : S.icon && l.length ? crestSvg(S.icon) : '<i aria-hidden="true">?</i>') + "</span><div><b>Icon: " + word + "</b>" +
      "<small>" + (S.icon ? "On the flat map, your cards and the party list." : "Play mode picks one that suits your character.") + '</small><div class="kc-row"><label class="kc-btn kc-small' + (own ? "" : " primary") + '">' + (own ? "Change the picture" : "Upload a picture") + '<input type="file" accept="image/*" data-act="iconfile"></label>' +
      (S.portrait ? '<button type="button" class="kc-btn kc-small"' + attrs("iconport") + ">Use the portrait</button>" : "") + (S.icon ? '<button type="button" class="kc-btn kc-small"' + attrs("icon", "") + ">Back to usual</button>" : "") + "</div>" +
      (iconWrong ? '<p class="kc-warn" role="alert">' + esc(iconWrong) + "</p>" : "") + "</div></div>" +
      (l.length ? '<details class="kc-crests"' + (crestsOpen ? " open" : "") + "><summary>Or pick a crest</summary><div>" + l.map(function (n) {
        var on = n === S.icon, name = n.replace(/-/g, " ");
        return '<button type="button"' + (on ? ' class="on"' : "") + ' aria-pressed="' + on + '" aria-label="' + esc(name) + '" title="' + esc(name) + '"' + attrs("icon", n) + ">" + crestSvg(n) + "</button>";
      }).join("") + "</div></details>" : "") +
      '<p class="kc-hint">A picture of your own stays in this browser, and in build files and backups, until you play online. Then everyone in the room is sent a small copy, and the host\'s browser can keep it with the fight. Share links leave it out.</p>';
  }
  function setIcon(v) { S.icon = ICON.clean(v); iconWrong = ""; render(); }
  function cutIcon(what) {
    ICON.crop(what).then(function (v) { if (v) setIcon(v); else if (iconWrong) { iconWrong = ""; render(); } }, function (e) { iconWrong = e.message; render(); });
  }
  root.addEventListener("toggle", function (e) { if (e.target.classList.contains("kc-crests")) crestsOpen = e.target.open; }, true);

  function lookPanel() {
    var pic = S.portrait ? '<img class="kc-portrait" src="' + esc(S.portrait) + '" alt="Portrait">' : '<div class="kc-portrait kc-empty">No portrait</div>';
    return '<div class="kc-look">' + '<div class="kc-look-pic">' + pic + '<label class="kc-btn kc-small">' + (S.portrait ? "Change" : "Add portrait") +
      '<input type="file" accept="image/*" data-act="portrait" hidden></label>' + (S.portrait ? '<button type="button" class="kc-btn kc-small"' + attrs("noportrait") + ">Remove</button>" : "") + "</div>" +
      '<div class="kc-look-text"><label class="kc-field"><span>Appearance</span><input data-k="appearance" value="' + esc(S.appearance) + '" placeholder="Scarred, tall, a red mask, a broken sword on the back…"></label>' +
      '<label class="kc-field"><span>Background</span><textarea data-k="background" rows="3" placeholder="Where they come from, who they lost, what they want.">' + esc(S.background) + "</textarea></label>" +
      '<p class="kc-hint">The portrait is for the printed sheet. It stays in this browser and in downloaded build files: it isn\'t uploaded anywhere and isn\'t included in share links.</p></div></div>' + iconPanel() + modelPanel();
  }

  function abilityRules() {
    var fa = freeAbilities();
    return fa + " abilities are free at Tier " + ROMAN[S.tier] + "; after that each costs 3 XP. An ability's two talents are extras: buy either, both or neither, for " + TALENT_COST + " XP each." + (takenAbilities().some(function (a) { return S.abilities[a.name].gift; }) ? " The talents this character had before they had a price stay free." : "") + " Greyed-out options can't be bought: tap one to see why." + lockedHint() + (S.tier >= 4 ? " One ability gets its mastery free, from Tier IV. At Tier V you can buy the mastery of any ability with both talents, for " + MASTERY_COST + " XP." : "");
  }
  // an ability's two talents and, from Tier IV, its mastery
  function abilityExtras(a) {
    var mine = S.abilities[a.name], h = "";
    a.talents.forEach(function (t, i) {
      var on = mine && mine.talents.indexOf(i) >= 0, tw = mine ? talentWhy(a.name, i) : "", free = mine && mine.gift && !mine.talents.length;
      h += '<button type="button" class="kc-talent' + (on ? " on" : "") + dim(tw, on) + '"' + attrs("talent", i, ' data-a="' + esc(a.name) + '"') + (mine ? ' aria-pressed="' + on + '"' + blocked(tw) : blocked("Learn " + a.name + " first.")) + '><span class="kc-tl">' + (i ? "B" : "A") + "</span><span>" + (on ? lockMark(tw) : "") + esc(t) + "</span>" +
        (on ? "" : '<span class="kc-cost">' + (free ? "free" : TALENT_COST + " XP") + "</span>") + "</button>";
    });
    if (mine && S.tier >= 4) {
      h += '<div class="kc-abil-x">' + chip(hasMastery(a.name), "mastery", a.name, "Mastery · " + (masteryFree(a.name) ? "free" : MASTERY_COST + " XP"), a.mastery, masteryWhy(a.name)) + "</div>";
      h += '<p class="' + (hasMastery(a.name) ? "kc-up" : "kc-hint") + '">Mastery: ' + esc(a.mastery) + "</p>" + (hasMastery(a.name) ? masterySelect(a) : "");
    }
    return h;
  }
  function panelDiscipline() {
    var h = "", d = disc(S);
    var cards = '<div class="kc-cards kc-cards4">';
    D.paths.forEach(function (p) {
      var pb = pathBlock(p.name);
      pb = pb || (S.path !== p.name ? lockedWhy("core") : "");
      cards += '<button type="button" class="kc-card' + (S.path === p.name ? " on" : "") + (pb ? " no" : "") + '"' + attrs("path", p.name) + blocked(pb) +
        '><span class="kc-card-t">' + esc(p.name) + '</span><span class="kc-stats-mini"><span><b>' + p.defense + "</b> Def</span><span><b>" + p.hp + "</b> HP</span>" + (p.armor ? "<span><b>" + p.armor + "</b> Armor</span>" : "") + (p.edge ? "<span><b>+" + p.edge + "</b> Damage</span>" : "") + (p.guard ? "<span><b>+" + p.guard + "</b> Guard</span>" : "") +
        '</span><span class="kc-card-b">' + esc(p.plays || p.role) + '</span><span class="kc-card-s">' + esc(pb || p.role) + "</span></button>";
    });
    h += section("Path", esc(S.path), cards + "</div>");
    cards = '<div class="kc-cards kc-cards4">';
    discsFor(S.path).forEach(function (x) {
      var dw = S.discipline !== x.name ? lockedWhy("core") : "";
      cards += '<button type="button" class="kc-card' + (S.discipline === x.name ? " on" : "") + (dw ? " no" : "") + '"' + attrs("discipline", x.name) + blocked(dw) + '><span class="kc-card-t">' + esc(x.name) + "</span>" +
        (x.colour ? '<span class="kc-card-s">' + esc(x.colour) + " Art</span>" : "") + '<span class="kc-card-b">' + esc(x.plays) + "</span>" + (x.flavour ? '<span class="kc-card-s">' + esc(x.flavour) + "</span>" : "") + "</button>";
    });
    cards += "</div>";
    var det = '<div class="kc-detail">' + feat(path(S).mechanic, "Path", path(S).mechanicText) + (d.rider ? feat(d.rider.name, "", d.rider.text) : "") +
      feat("Core trait" + (d.core.slot ? " · " + d.core.slot : ""), d.core.name, d.core.text, S.tier >= 2 && d.core.upgrade ? "Rung 2: " + d.core.upgrade : "");
    d.extras.forEach(function (e) { det += feat("Trait", e.name, e.text); });
    det += feat("Halo " + haloAt(d) + "+" + (d.halo.slot ? " · " + d.halo.slot : ""), d.halo.name, d.halo.text, S.tier >= 3 && d.halo.upgrade ? "Rung 3: " + d.halo.upgrade : "") +
      feat("Signature" + (d.signature.slot ? " · " + d.signature.slot : ""), d.signature.name, d.signature.text) + "</div>";
    h += section("Discipline", esc(d.name), cards + det);
    if (LOOK.discipline) return LOOK.discipline(h);
    var fa = freeAbilities(), ta = takenAbilities().length;
    var ab = '<p class="kc-hint">' + abilityRules() + '</p><div class="kc-abils">';
    d.abilities.forEach(function (a) {
      var mine = S.abilities[a.name], why = abilityBlock(a), paid = !mine && takenAbilities().length >= freeAbilities();
      ab += '<div class="kc-abil' + (mine ? " on" : "") + dim(why, mine) + '"><button type="button" class="kc-abil-h"' + attrs("ability", a.name) + ' aria-pressed="' + !!mine + '"' + blocked(why) +
        '><span class="kc-tick"></span><b>' + (mine ? lockMark(why) : "") + esc(a.name) + "</b>" + (paid && !why ? '<span class="kc-cost">3 XP</span>' : "") + typeBadge(a.type + (a.cost ? " " + a.cost + " Flame" : "")) + slotBadge(a) + (a.rung > 1 ? '<span class="kc-type">Rung ' + a.rung + "</span>" : "") + "</button>";
      ab += '<p class="kc-abil-t">' + esc(a.text) + '</p><div class="kc-talents">' + abilityExtras(a);
      ab += "</div></div>";
    });
    h += section("Abilities", '<span class="kc-pill' + (ta >= fa ? " ok" : "") + '">' + ta + " taken · " + fa + " free</span>", ab + "</div>");
    return h;
  }

  var viewTree = null;
  // Where Styles Meet: a card each, the ones you could learn now first
  function panelMeet(free) {
    var own = S.nodes[MEET.name] || [];
    function halves(n) { return n.needs.filter(function (g) { return g.some(function (a) { return needOk(MEET.name, a); }); }).length; }
    return '<div class="kc-tview kc-meet"><header class="kc-thead"><div><h3>' + esc(MEET.name) + '</h3><p class="kc-card-s">' + esc(MEET.tagline) + "</p></div>" +
      '<span class="kc-pill">' + own.length + " / " + MEET.nodes.length + " known</span></header>" +
      '<p class="kc-hint">Each one opens once you know both abilities it needs. It costs its Tier + 2 XP, belongs to neither tree, and works in any Form unless it says otherwise. Tap one to learn it, tap again to forget it.</p>' +
      MEET.branches.map(function (b, i) {
        var list = MEET.nodes.filter(function (n) { return n.branch === i; }).sort(function (x, y) { return halves(y) - halves(x); });
        return '<div class="kc-bh"><b>' + esc(b.name) + '</b></div><div class="kc-ring">' + list.map(function (n) { return nodeBtn(MEET, n.name, free, ""); }).join("") + "</div>";
      }).join("") + "</div>";
  }

  function panelTrees() {
    var x = xp(), free = x.free;
    if (!viewTree || !tree(viewTree)) viewTree = Object.keys(S.nodes)[0] || D.trees[0].name;
    var list = '<nav class="kc-tlist" aria-label="Martial styles">';
    function item(t) {
      var n = (S.nodes[t.name] || []).length, bl = treeBlock(t);
      return '<button type="button" class="kc-titem' + (t.name === viewTree ? " on" : "") + (bl ? " blocked" : "") + '"' + attrs("view", t.name) + (bl ? ' title="' + esc(bl) + '"' : "") +
        "><span>" + esc(t.name) + "</span>" + (n ? '<span class="kc-pill ok">' + n + "</span>" : free[t.name] ? '<span class="kc-pill">free</span>' : "") + "</button>";
    }
    var mine = D.trees.filter(function (t) { return S.nodes[t.name]; });
    if (mine.length) list += '<div class="kc-tgroup">Learned</div>' + mine.map(item).join("");
    list += '<div class="kc-tgroup">Two styles at once</div>' + item(MEET);
    list += '<div class="kc-tgroup">Martial styles</div>' + D.trees.filter(function (t) { return t.kind === "style" && !S.nodes[t.name]; }).map(item).join("");
    var sides = D.trees.filter(function (t) { return t.kind === "companion" && !S.nodes[t.name]; });
    if (sides.length) list += '<div class="kc-tgroup">Companion art (one, beside any Form)</div>' + sides.map(item).join("");
    list += "</nav>";
    var mobile = '<label class="kc-field kc-tselect"><span>Tree</span><select data-act="view-select">';
    D.trees.concat(MEET).forEach(function (t) { mobile += opt(t.name, t.name + ((S.nodes[t.name] || []).length ? " (" + S.nodes[t.name].length + ")" : ""), t.name === viewTree); });
    mobile += "</select></label>";

    var asList = S.treeView === "list";
    var help = '<p class="kc-hint">' + (asList ? "Tap a node to learn it, tap again to forget it." : "Tap a node to read it, then learn or forget it on its card.") + "</p>" +
      '<details class="kc-needs kc-oath kc-how"><summary><b>Costs, needs and upgrades</b></summary><ul>' + [
        "A node costs its Tier + 2 XP: 3 at Tier I, 7 at Tier V. A keystone costs 2 more.",
        "It needs its Tier and the nodes under \"Needs\". \"Or\" means either one.",
        "An ability that needs two styles is under Where Styles Meet, above the list of styles.",
        "An upgrade improves an ability you own and never takes a loadout slot." + (asList ? "" : " It's the small box in or beside that ability."),
        "A Stance node is a second Form for its tree. It never takes a loadout slot, and you pick the one you start in on the Stances & loadout step.",
        "A companion art is a small tree that works in any Form. You can learn one."
      ].concat(x.lines.length ? ["Spent so far: " + x.lines.join(" · ") + "."] : []).map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul></details>";
    if (viewTree === MEET.name) return '<div class="kc-trees">' + list + '<div class="kc-tmain">' + mobile + panelMeet(free) + "</div></div>";
    var t = tree(viewTree), block = treeBlock(t);
    var v = '<div class="kc-tview"' + kwin(t.name) + '><header class="kc-thead"><div><h3>' + esc(t.name) + '</h3><p class="kc-card-s">' + esc(t.tagline) + "</p></div>" +
      '<span class="kc-pill">' + (S.nodes[t.name] || []).length + " / " + (t.nodes.length + 2) + " nodes</span></header>";
    if (t.needs) v += '<p class="kc-needs"><b>Needs</b> ' + esc(t.needs) + (/^Unarmed/.test(t.needs) && S.weapon.kinds.length && S.weapon.kinds.indexOf("Unarmed") < 0 ? ' <span class="kc-warn">You carry ' + esc(S.weapon.name || "a weapon") + ". Put it away to fight in this Form.</span>" : "") + "</p>";
    if (flameXp(t.name) && !free[t.name] && !block) v += '<p class="kc-needs kc-flamecost"><b>Your soul</b> ' + { Servant: "A Servant's cool white flame", Human: "A human's warm black flame", Devil: "A devil's hot black flame" }[S.origin] + " isn't this style's, so its Form costs you " + nodeCost(t.name, "root", free) + " XP, " + flameXp(t.name) + " more than usual. You pay it once: the rest costs the usual.</p>";
    if (t.armour && t.armour !== "Any") v += '<p class="kc-needs"><b>Armour</b> ' + esc(limitText(t.armour).replace(/^./, function (c) { return c.toUpperCase(); }) + " in its Form." + (t.armourWhy ? " " + t.armourWhy : "")) + (formFits(t.name) ? "" : ' <span class="kc-warn">You wear ' + esc(S.armour.toLowerCase()) + " armour.</span>") + "</p>";
    if (/^At your lowest/.test((t.oath || {}).name || "")) { var bn = burdenDots(); v += '<p class="kc-hint"><b>Your Baggage: ' + bn + ".</b> " + (bn ? "It comes off your Depth in every fight." : "You own nothing worth stealing.") + "</p>"; }
    if (/^The furnace/.test((t.oath || {}).name || "")) v += '<p class="kc-hint"><b>Who feeds you?</b> ' + (+(S.merits.Resources || 0) ? "You have Resources, so you eat your fill and start each fight with 4 Fuel and three meals." : "You have no dots of Resources. Unless someone else pays, each day's food takes a roll.") + "</p>";
    if (/^Pride/.test((t.oath || {}).name || "")) v += '<p class="kc-hint"><b>Silk and wine:</b> ' + (+(S.merits.Resources || 0) >= 2 ? "your Resources start every fight with 1 Contempt." : "with 2 dots of Resources, you'd start every fight with 1 Contempt.") + "</p>";
    [t.oath, t.price].forEach(function (b) { if (b) v += '<details class="kc-needs kc-oath"><summary><b>' + esc(b.name) + "</b></summary><p>" + esc(b.text) + "</p><ul><li>" + b.rules.map(esc).join("</li><li>") + "</li></ul></details>"; });
    if (t.name === PILGRIM && S.newRoads) v += '<div class="kc-needs kc-respread"><b>Pilgrim Fist has new roads</b><p>Its roads split now and never join up again, so this character can choose their way again. They keep Road Stance, and the XP they spent on the rest is back.</p>' + chip(false, "newroads", "", "Got it") + "</div>";
    if (t.name === PANKRASH && S.newRings) v += '<div class="kc-needs kc-respread"><b>Pankrash opens by touch now</b><p>Start on the outer ring of abilities, then learn only what touches something you know. This character has forgotten what doesn\u2019t fit, and the XP they spent on it is back.</p>' + chip(false, "newrings", "", "Got it") + "</div>";
    if (t.name === CRASHING && S.newSea) v += '<div class="kc-needs kc-respread"><b>Crashing Wave has currents now</b><p>Each ability opens the ones it flows into, and in a fight it works once your Depth is as low as its Tier. This character can choose their way down again: they keep Rising Tide, and the XP they spent on the rest is back.</p>' + chip(false, "newsea", "", "Got it") + "</div>";
    if (t.name === KIRATA && S.newPoint) v += '<div class="kc-needs kc-respread"><b>Ki Rata has grown</b><p>Some abilities have been split in two and some are new. Start anywhere on the top row, and any two abilities side by side open the one between them. This character can choose their way down again: they keep Single Point, and the XP they spent on the rest is back.</p>' + chip(false, "newpoint", "", "Got it") + "</div>";
    if (t.name === KRAYU && S.newWings) v += '<div class="kc-needs kc-respread"><b>Krayu Mat is a way out of the armour now</b><p>Climb out from the ring, one step at a time, and each step opens the two wings at its ends. Aguray Mat is the flower inside the ring. This angel can choose their way again: they keep Resplendent Soul and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newwings", "", "Got it") + "</div>";
    if (t.name === CARTS && S.newFire) v += '<div class="kc-needs kc-respread"><b>Demon Flips the Cart has 31 abilities now</b><p>Each one does one thing. Start with any of the eight flames at the bottom, and each one lights the flames its tips touch. This character can choose their way up again: they keep Kindled Flesh and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newfire", "", "Got it") + "</div>";
    if (t.name === JOHN && S.newWall) v += '<div class="kc-needs kc-respread"><b>Head of John has 31 abilities now</b><p>Each one does one thing. Your head stays hard in every stance, and Unbreakable Head stops crits. Start a crack from any of the three studs, and each ability opens the ones its cracks run on to. This character can choose their way up again: they keep Studded Skull and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newwall", "", "Got it") + "</div>";
    if (t.name === BLADE && S.newHeart) v += '<div class="kc-needs kc-respread"><b>Murderous Blade has 31 abilities now</b><p>Each one does one thing. Start with any of the five on the left, where you pay the weapon or starve it, and it feeds you on the right. Each ability opens the ones its veins reach on the other side of the blade. This character can choose their way up again: they keep Drinking Edge and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newheart", "", "Got it") + "</div>";
    if (t.name === HOWL && S.newMoon) v += '<div class="kc-needs kc-respread"><b>Howl of the Cursed is a moon now</b><p>Start anywhere in the crescent, and each ability opens the ones it\'s joined to. This character can choose their way across again: they keep Cursed Flesh, and the XP they spent on the rest is back.</p>' + chip(false, "newmoon", "", "Got it") + "</div>";
    if (t.name === VERTIGO && S.newSpiral) v += '<div class="kc-needs kc-respread"><b>Vertigo Bullet is a spiral now</b><p>Start at the gun and follow a groove outward. Each ability opens the next, and a white arrow is a shortcut to another groove. This character can choose their way out again: they keep Barrel to the Chest, and the XP they spent on the rest is back.</p>' + chip(false, "newspiral", "", "Got it") + "</div>";
    if (t.name === SNOW && S.newFlake) v += '<div class="kc-needs kc-respread"><b>Flying Snow is a snowflake now</b><p>Start in the middle and grow outward: each ability opens the ones it\u2019s joined to. This character can choose their arms again: they keep Light Body, and the XP they spent on the rest is back.</p>' + chip(false, "newflake", "", "Got it") + "</div>";
    if (t.name === ARROW && S.newBow) v += '<div class="kc-needs kc-respread"><b>Shivering Arrow is a bow now</b><p>Start at the bow and pull the string down. One ability with each hand opens the next Tier. This character can choose again: they keep Drawn Breath and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newbow", "", "Got it") + "</div>";
    if (t.name === RIDERS && S.newEight) v += '<div class="kc-needs kc-respread"><b>Rider of the Endless Path is a road like an 8 now</b><p>Start where it crosses and ride out any of the four ways: the rider\u2019s loop is above, and the mount\u2019s is below. This character can choose their road again: they keep Two Bodies, One Road and their mount, and the XP they spent on the rest is back.</p>' + chip(false, "neweight", "", "Got it") + "</div>";
    if (t.name === SWORDS && S.newRain) v += '<div class="kc-needs kc-respread"><b>Sword Souls is a rain of swords now</b><p>Start with the one sword at the top, and each sword opens the two just below it. This character can choose their way down again: they keep Answering Blade and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newrain", "", "Got it") + "</div>";
    if (t.name === DIAMOND && S.newShard) v += '<div class="kc-needs kc-respread"><b>Diamond Soul has 32 abilities now</b><p>Each one does one thing. Gem Skin gives +2 Armor, and Hardness, Glittering Guard and Adamant each add 1 more. Start at the top, and each facet opens every facet it touches. This character can choose their facets again: they keep Gem Skin and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newshard", "", "Got it") + "</div>";
    if (t.name === PURITIES && S.newEyes) v += '<div class="kc-needs kc-respread"><b>Twenty Five Purities is an eye inside an eye now</b><p>Any two purities in an eye open the one inside it, and each time you look deeper you give up something human. This reader can choose their way in again: they keep First Purity and anything another style needs, and the XP they spent on the rest is back. What they gave up counts for as deep as they look.</p>' + chip(false, "neweyes", "", "Got it") + "</div>";
    if (t.name === LAW && S.newSwings) v += '<div class="kc-needs kc-respread"><b>Sword Law is six swings now</b><p>Each ability does one thing. Start anywhere on the first swing. After that, step forward along the arrows or follow a swing the way it points. This character can choose their way forward again: they keep Law of Shape and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newswings", "", "Got it") + "</div>";
    if (t.name === DOCTOR && S.newPlant) v += '<div class="kc-needs kc-respread"><b>Medicine Palm is one plant now</b><p>Start at the ground. Grow up to heal and to stop a fight quietly, or dig down to the Forbidden Points. This doctor can choose their way again: they keep Healing Press and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newplant", "", "Got it") + "</div>";
    if (t.name === PATTRAM && S.newOak) v += '<div class="kc-needs kc-respread"><b>Pattram Sword Hand is an oak now</b><p>Start on any of its six limbs and go out along it. Low limbs help you early in a fight, and high ones once you\'re out of breath. This character can choose their way up again: they keep Sword Hand and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newoak", "", "Got it") + "</div>";
    if (t.name === KICKS && S.newStairs) v += '<div class="kc-needs kc-respread"><b>Leisure Kicks has thirty steps now</b><p>Each ability does one thing. Start on any of the first three steps. Every step opens the next three. This character can choose their way up again: they keep Beneath My Feet and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newstairs", "", "Got it") + "</div>";
    if (t.name === EMPTY && S.newPalms) v += '<div class="kc-needs kc-respread"><b>Empty Palms is an open hand now</b><p>Each ability is a bone. Start with Flurry of Palms, then climb any finger, bone by bone, to the keystones above. This character can choose their way up again: they keep Aligned Meridians and anything another style needs, and the XP they spent on the rest is back.</p>' + chip(false, "newpalms", "", "Got it") + "</div>";
    if (t.name === SHADOW && S.newWeb) v += '<div class="kc-needs kc-respread"><b>The Shadow Arts is a web now</b><p>You start in your own clan and steal from the clans next door. This character keeps Clan Initiate, and the XP they spent on the rest is back. They can choose their clan again below, until you tap the button.</p>' + chip(false, "newweb", "", "Got it") + "</div>";
    if (t.name === FIVE && S.newCircle) v += '<div class="kc-needs kc-respread"><b>Five Elements is a circle now</b><p>Start at any element, and each one opens the next. This character keeps Morning Calisthenics, and the XP they spent on the rest is back.</p>' + chip(false, "newcircle", "", "Got it") + "</div>";
    if (t.name === PURITIES) v += lossPanel();
    if (t.name === SHADOW) v += clanPanel(t);
    if (block) v += '<p class="kc-warn">' + esc(block) + "</p>";
    if (t.rules && t.rules.gmApproval) v += '<p class="kc-warn"><b>GM approval required.</b> Ask your GM before you learn ' + esc(t.name) + ".</p>";
    v += '<div class="kc-vtoggle">' + [["map", "Tree"], ["list", "List"]].map(function (o) {
      return '<button type="button" class="kc-chip' + ((S.treeView || "map") === o[0] ? " on" : "") + '"' + attrs("treeview", o[0]) + ">" + o[1] + "</button>";
    }).join("") + (S.treeView !== "list" && !t.tall ? '<button type="button" class="kc-chip' + (S.mapFit ? " on" : "") + '"' + attrs("mapfit", "") + ">Fit to screen</button>" : "") + "</div>";
    if (S.treeView !== "list") {
      v += treeMap(t, free) + "</div>";
      return help + '<div class="kc-trees side">' + list + '<div class="kc-tmain">' + mobile + v + "</div>" + '<aside class="kc-mside">' + mapCard + "</aside></div>";
    }
    v += '<div class="kc-diagram">' + nodeBtn(t, "root", free, "kc-span");
    // a companion art's shared part hangs under all its columns
    var cols = t.branches.filter(function (b) { return !b.shared; });
    function head(b, bi) {
      return '<div class="kc-bh' + (keystoneOwned(t.name, bi) ? " done" : "") + '"><b>' + esc(b.name) + "</b>" + (b.theme ? "<span>" + esc(b.theme) + "</span>" : "") + "</div>";
    }
    function cell(b, i) {
      return '<div class="kc-cell">' + t.nodes.filter(function (n) { return n.branch === b && n.tier === i; })
        .map(function (n) { return nodeBtn(t, n.name, free, n.keystone ? "kc-key" : ""); }).join("") + "</div>";
    }
    if (t.rings) {  // each ring on its own, from the outside in
      v += t.branches.map(function (b, bi) {
        return head(b, bi) + '<div class="kc-ring">' + t.nodes.filter(function (n) { return n.branch === bi; }).map(function (n) { return nodeBtn(t, n.name, free, n.keystone ? "kc-key" : ""); }).join("") + "</div>";
      }).join("");
      cols = [];
    }
    // Pilgrim Fist's six roads go in two rows of three
    var wide = cols.length > 5 ? 3 : cols.length;
    for (var from = 0; from < cols.length; from += wide) {
      var to = Math.min(cols.length, from + wide);
      v += '<div class="kc-tgrid b' + wide + '"><div></div>' + cols.slice(from, to).map(function (b, k) { return head(b, from + k); }).join("");
      for (var i = 1; i <= 4; i++) {
        if (!t.nodes.some(function (n) { return n.tier === i && n.branch >= from && n.branch < to; })) continue;
        v += '<div class="kc-rt' + (i > S.tier ? " lock" : "") + '"><span>' + ROMAN[i] + "</span></div>";
        for (var b = from; b < to; b++) v += cell(b, i);
      }
      v += "</div>";
    }
    v += t.nodes.filter(function (n) { return !t.rings && n.branch >= cols.length; }).map(function (n) { return nodeBtn(t, n.name, free, "kc-span"); }).join("") + nodeBtn(t, "cap", free, "kc-span") + "</div></div>";
    return help + '<div class="kc-trees">' + list + '<div class="kc-tmain">' + mobile + v + "</div></div>";
  }

  // The tree as a map: the same layout as the rules-page diagram (worked out
  // at build time by hooks/tree_layout.py), with live states. Tap a node to
  // select it; the card under the map reads it out and learns or forgets it.
  var mapCard = "";
  var selNode = null;
  // A tree with a picture of its own (hooks/tree_shapes.py) has two layouts: a wide
  // one, and a tall one for phones and narrow windows. fitMaps() picks between them.
  var mapRoom = 0;
  function mapTall(t) { return !!t.tall && mapRoom < t.layout.w * t.layout.min; }
  function shapeMap(t, free) {
    var tall = mapTall(t), L = tall ? t.tall : t.layout, sel = selNode.id;
    function own(k) { return has(t.name, k); }
    function inside(k) { return (L.inside || []).indexOf(k) >= 0; }
    var svg = '<svg class="kc-medges" width="' + L.w + '" height="' + L.h + '" viewBox="0 0 ' + L.w + " " + L.h + '" aria-hidden="true">' + L.art;
    L.edges.map(function (e) {
      var lit = own(e[0]) && own(e[1]), near = e[0] === sel || e[1] === sel;
      return [lit ? 2 : near ? 1 : 0, '<path class="ln' + (e[3] ? " gold" : "") + (e[2] ? " dash" : "") + (lit ? " lit" : near ? " near" : "") + '" d="' + e[4] + '"/>'];
    }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (e) { svg += e[1]; });  // learned lines on top
    L.marks.forEach(function (m) {
      svg += (own(m[0]) ? '<circle class="glow" cx="' + m[1] + '" cy="' + m[2] + '" r="' + (tall ? 11 : 18) + '"/>' : "") +
        '<circle class="mark' + (own(m[0]) ? " own" : "") + '" cx="' + m[1] + '" cy="' + m[2] + '" r="' + (tall ? 4.5 : 8) + '"/>';
    });
    // nodes that are pieces of the picture: tap anywhere on one
    Object.keys(L.wedges || {}).forEach(function (k) {
      var q = L.wedges[k], n = nodeState(t, k, free);
      if (q[4]) svg += '<g class="pic">' + q[4] + '</g>';
      svg += '<path class="wg ' + (q[4] ? "drawn " : "") + n.state + (sel === k ? " sel" : "") + (k === "cap" || n.n.keystone ? " key" : "") + '"' + attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' style="--wf:' + q[3] + '" d="' + q[0] + '"/>' + (q[5] ? '<g class="pic ' + n.state + '">' + q[5] + "</g>" : "");
    });
    if (L.wedges && L.wedges[sel]) svg += '<path class="wgsel" d="' + L.wedges[sel][0] + '"/>';
    var h = svg + L.over + "</svg>";
    function spot(b) { return ' style="left:' + b[0] + "px;top:" + b[1] + "px;width:" + b[2] + "px;height:" + b[3] + 'px"'; }
    Object.keys(L.boxes).forEach(function (k) {
      var q = nodeState(t, k, free), n = q.n, cross = (n.needs || []).some(function (g) { return g.some(function (a) { return a.t; }); });
      if (L.wedges) {
        h += '<button type="button" class="kc-mnode ' + q.state + (sel === k ? " sel" : "") + '"' + spot(L.boxes[k]) + attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' title="' + esc(n.name + ": " + n.text) +
          '" aria-label="' + esc(n.name) + '"><b style="font-size:' + L.wedges[k][1] + "px" + (L.wedges[k][6] ? ";transform:rotate(" + L.wedges[k][6] + "deg)" : "") + '">' + L.wedges[k][2].map(esc).join("<br>") + "</b></button>";
        return;
      }
      var label = k === "root" ? (isSide(t.name) ? "Practice" : "Form") : k === "cap" ? "Capstone" : n.keystone ? "Keystone" : n.ring ? n.clan : n.free ? "Free" : "";
      h += '<button type="button" class="kc-mnode ' + q.state + (k === "root" ? " root" : k === "cap" ? " cap" : n.keystone ? " key" : "") + (inside(k) ? " in" : "") + (sel === k ? " sel" : "") + '"' + spot(L.boxes[k]) +
        attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' title="' + esc(n.name + ": " + n.text) + '">' +
        (L.names ? (label ? '<span class="k">' + label + "</span>" : "") + "<b>" + esc(n.name) + (cross ? '<span class="x">\u00a0★</span>' : "") + "</b>" + (L.disc ? "" : needBox(n))
          : '<b class="t" aria-hidden="true">' + (q.own ? "" : k === "root" ? "Form" : ROMAN[k === "cap" ? 5 : n.tier]) + '</b><span class="kc-mname">' + esc(n.name) + "</span>") + "</button>";
    });
    Object.keys(L.chips).forEach(function (k) {
      var q = nodeState(t, k, free);
      h += '<button type="button" class="kc-mchip ' + q.state + (inside(L.chips[k][4]) ? " in" : "") + (has(t.name, L.chips[k][4]) ? " lit" : "") + (sel === k ? " sel" : "") + (L.chips[k][5] ? " pill" : "") + '"' + spot(L.chips[k]).slice(0, -1) + (L.chips[k][6] ? ";font-size:" + L.chips[k][6] + 'px"' : '"') +
        attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' title="' + esc(q.n.name + ": " + q.n.text) + '">' + (L.chips[k][5] ? L.chips[k][5].map(esc).join(" <br>") : "+ " + esc(q.n.name) + "\u00a0·\u00a0" + ROMAN[q.n.tier]) + "</button>";
    });
    return '<div class="kc-map shape ' + L.shape + (tall ? " tall" : "") + (L.disc ? " disc" : "") + (L.names ? " named" : "") + (L.wedges ? " wedges" : "") + '" style="' + L.look + '" data-t="' + esc(t.name) + '" data-w="' + L.w + '" data-h="' + L.h +
      '"><div class="kc-mapin" style="width:' + L.w + "px;height:" + L.h + 'px">' + h + "</div></div>";
  }
  function plainMap(t, free) {
    var L = t.layout, h = "";
    var svg = '<svg class="kc-medges" width="' + L.w + '" height="' + L.h + '" viewBox="0 0 ' + L.w + " " + L.h + '" aria-hidden="true">';
    L.rows.forEach(function (r, i) {
      if (i % 2 === 0) svg += '<rect class="band" x="2" y="' + (r[1] - 12) + '" width="' + (L.w - 4) + '" height="' + (r[2] + 24) + '" rx="6"/>';
      svg += '<text class="tier' + (r[0] > S.tier ? " lock" : "") + '" x="8" y="' + (r[1] + 16) + '">' + ROMAN[r[0]] + "</text>";
    });
    var cb = L.boxes.cap;
    svg += '<text class="tier gold" x="8" y="' + (cb[1] + 16) + '">V</text>';
    function ownedKey(k) { return k === "root" ? has(t.name, "root") : has(t.name, k); }
    L.edges.forEach(function (e) {
      var lit = ownedKey(e[0]) && ownedKey(e[1]);
      svg += '<path class="' + (e[3] ? "gold" : "") + (e[2] || e[3] ? " dash" : "") + (lit ? " lit" : "") + '" d="' + e[4] + '"/>';
    });
    svg += "</svg>";
    h += '<div class="kc-map' + (S.mapFit ? " fit" : "") + '" data-t="' + esc(t.name) + '" data-w="' + L.w + '" data-h="' + L.h + '"><div class="kc-mapin" style="width:' + L.w + "px;height:" + L.h + 'px">' + svg;
    L.heads.forEach(function (hd, bi) {
      h += '<div class="kc-mhead' + (keystoneOwned(t.name, bi) ? " done" : "") + '" style="left:' + hd[1] + "px;top:" + hd[2] + 'px">' + esc(hd[0]) + "</div>";
    });
    Object.keys(L.boxes).forEach(function (k) {
      var b = L.boxes[k], q = nodeState(t, k, free), n = q.n;
      var cls = k === "root" ? " root" : k === "cap" ? " cap" : n.keystone ? " key" : n.type === "Stance" ? " stance" : n.type === "Upgrade" ? " upg" : "";
      var sel = selNode.id === k ? " sel" : "";
      if (n.weapon) cls += " need";
      var cross = (n.needs || []).some(function (g) { return g.some(function (a) { return a.t; }); });
      h += '<button type="button" class="kc-mnode ' + q.state + cls + sel + '" style="left:' + b[0] + "px;top:" + b[1] + "px;width:" + b[2] + "px;height:" + b[3] + 'px"' +
        attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' title="' + esc(n.name + ": " + n.text) + '">' +
        '<span class="k">' + esc(k === "root" ? q.kind + (n.slot ? " · " + n.slot : "") : k === "cap" ? "Capstone" : (n.keystone ? "Keystone · " : "") + n.type) + (n.type === "Active" || k === "cap" && n.slot ? " · " + slotOf(n) : "") + (n.cost ? " · " + n.cost + (n.costPlus ? "+" : "") + " Flame" : "") + "</span>" +
        "<b>" + esc(n.name) + "</b>" + needBox(n) + (cross ? '<span class="x">+ another tree</span>' : "") + "</button>";
    });
    Object.keys(L.chips).forEach(function (k) {
      var c = L.chips[k], q = nodeState(t, k, free), n = q.n;
      h += '<button type="button" class="kc-mchip ' + q.state + (selNode.id === k ? " sel" : "") + '" style="left:' + c[0] + "px;top:" + c[1] + "px;width:" + c[2] + "px;height:" + c[3] + 'px"' +
        attrs("sel", k, ' data-t="' + esc(t.name) + '"') + ' title="' + esc(n.name + ": " + n.text) + '">+ ' + esc(n.name) + "\u00a0·\u00a0" + ROMAN[n.tier] + "</button>";
    });
    return h + "</div></div>";
  }
  function treeMap(t, free) {
    if (!selNode || selNode.t !== t.name) selNode = { t: t.name, id: "root" };
    var h = '<div class="kc-mwrap">' + (t.tall ? shapeMap(t, free) : plainMap(t, free));
    // the selected node, read out in full
    var id = selNode.id, sq = nodeState(t, id, free), sn = sq.n;
    var btn = sq.own ? '<button type="button" class="kc-btn"' + attrs("node", id, ' data-t="' + esc(t.name) + '"') + blocked(sq.lock) + ">" + lockMark(sq.lock) + "Forget it</button>"
      : '<button type="button" class="kc-btn primary"' + attrs("node", id, ' data-t="' + esc(t.name) + '"') + blocked(sq.gate) + ">Learn it" + (sq.cost ? " (" + sq.cost + " XP)" : "") + "</button>";
    var card = '<div class="kc-msel ' + sq.state + '"' + kwin(t.name) + '><div class="kc-node-k">' + typeBadge(sq.kind) + slotBadge(sn) + (sn.keystone ? '<span class="kc-keytag">Keystone</span>' : "") + (sn.cost ? '<span class="kc-flame">' + sn.cost + (sn.costPlus ? "+" : "") + " Flame</span>" : "") + needBox(sn) + "</div>" +
      "<b>" + esc(sn.name) + "</b>" + (sn.upgradesName ? '<span class="kc-node-u">of ' + esc(sn.upgradesName) + "</span>" : "") + sq.needs +
      '<p class="kc-node-t">' + ruleLines(sn.text) + "</p>" + '<div class="kc-msel-f"><span class="kc-node-f">' + esc(sq.foot) + "</span>" + btn + "</div></div>";
    mapCard = card;  // also shown in the page's right column on wide screens
    return h + card + "</div>";
  }
  // kept: where the same tree was scrolled to before the page was drawn again
  function fitMaps(kept) {
    Array.prototype.forEach.call(root.querySelectorAll(".kc-map"), function (m) {
      var shaped = m.classList.contains("shape") && tree(m.getAttribute("data-t"));
      if (shaped) {  // always the whole picture: the wide one if it can be read, else the tall one
        document.documentElement.style.setProperty("--kc-mapw", shaped.layout.w + "px");
        mapRoom = m.clientWidth;
        if (mapTall(shaped) !== m.classList.contains("tall")) { m.outerHTML = shapeMap(shaped, xp().free); m = root.querySelector(".kc-map"); }
        var pic = m.firstChild, z = Math.min(mapTall(shaped) ? 1.3 : 1, mapRoom / +m.getAttribute("data-w"));
        pic.style.transform = z === 1 ? "" : "scale(" + z + ")";
        pic.style.marginLeft = Math.max(0, (mapRoom - m.getAttribute("data-w") * z) / 2) + "px";
        m.style.height = Math.ceil(m.getAttribute("data-h") * z) + 2 + "px";
        return;
      }
      var inner = m.firstChild, w = +m.getAttribute("data-w"), hh = +m.getAttribute("data-h");
      // the page and the tree panel grow only as wide as this tree needs (creator.css)
      document.documentElement.style.setProperty("--kc-mapw", w + "px");
      var s = m.classList.contains("fit") ? Math.min(1, (m.clientWidth - 2) / w) : 1;
      inner.style.transform = s < 1 ? "scale(" + s + ")" : "";
      m.style.height = s < 1 ? Math.ceil(hh * s) + 2 + "px" : "";
      m.classList.toggle("pan", !m.classList.contains("fit") && (m.scrollWidth > m.clientWidth || m.scrollHeight > m.clientHeight));
      if (kept && kept.t === m.getAttribute("data-t") && !m.classList.contains("fit")) { m.scrollLeft = kept.x; m.scrollTop = kept.y; return; }
      var sel = m.querySelector(".sel");
      if (s >= 1 && sel) {  // keep the selected node in view
        m.scrollLeft = Math.max(0, sel.offsetLeft + sel.offsetWidth / 2 - m.clientWidth / 2);
        if (sel.offsetTop > m.clientHeight - 80) m.scrollTop = sel.offsetTop - m.clientHeight / 3;
      }
    });
  }
  function mapSpot() {
    var m = panel.querySelector(".kc-map");
    return m && !m.classList.contains("fit") ? { t: m.getAttribute("data-t"), x: m.scrollLeft, y: m.scrollTop } : null;
  }
  window.addEventListener("resize", function () { fitMaps(mapSpot()); });
  // Drag an empty part of the map to move around it. Touch screens already do this themselves.
  root.addEventListener("pointerdown", function (e) {
    var m = e.target.closest(".kc-map.pan");
    if (!m || e.pointerType === "touch" || e.button !== 0 || e.target.closest("button")) return;
    var box = m.getBoundingClientRect();
    if (e.clientX - box.left - m.clientLeft >= m.clientWidth || e.clientY - box.top - m.clientTop >= m.clientHeight) return;  // on a scroll bar
    var x = e.clientX + m.scrollLeft, y = e.clientY + m.scrollTop;
    function move(ev) { m.scrollLeft = x - ev.clientX; m.scrollTop = y - ev.clientY; }
    function end() {
      m.classList.remove("panning");
      m.removeEventListener("pointermove", move);
      m.removeEventListener("lostpointercapture", end);
    }
    m.setPointerCapture(e.pointerId);  // keeps the drag going outside the map; let go of on release
    m.classList.add("panning");
    m.addEventListener("pointermove", move);
    m.addEventListener("lostpointercapture", end);
  });

  function nodeState(t, id, free) {
    var n = nodeInfo(t.name, id), own = has(t.name, id), gate = own ? "" : nodeGate(t.name, id);
    var cost = nodeCost(t.name, id, free);
    if (!own && !gate) gate = xpBlock(cost, "This node");
    var lock = own ? lockedWhy("node", t.name, id) : "";
    var kind = id === "root" ? n.type : id === "cap" ? "Capstone" : n.type;
    var needs = "";
    if (n.needs && !(n.needs.length === 1 && n.needs[0].length === 1 && n.needs[0][0].n === "root" && !n.needs[0][0].t)) {
      needs = '<span class="kc-node-n">' + n.needs.map(function (g) {
        return g.map(function (a) { var l = esc(needLabel(a)); return (a.t ? '<i class="kc-x">' + l + "</i>" : l); }).join(" or ");
      }).join(" + ") + "</span>";
    }
    if (n.any) needs = '<span class="kc-node-n">' + esc(anyLabel(t.name, n)) + "</span>" + (needs && " + " + needs); // an upgrade needs what it improves too
    if (n.touch) needs = '<span class="kc-node-n">' + ["an ability that touches it"].concat(n.needs.slice(1).map(function (g) { return esc(needLabel(g[0])); })).join(" + ") + "</span>";
    // in some trees you can reach an upgrade before what it improves
    var base = t.name === DIAMOND ? { "Longer Throw": ["Turn the Word", "Your Skin for Theirs"], "Break the Storm": ["Turn the Word"] }[id] : t.name === DOCTOR ? { "Bare the Nerve": ["Blood Runs Backward"] }[id] : null;
    if (base && !base.some(function (b) { return has(t.name, b); })) needs += '<span class="kc-node-u">Does nothing until you know ' + base.map(esc).join(" or ") + ".</span>";
    var state = own ? "own" + (lock ? " fixed" : "") : gate ? "locked" : "open";
    var foot = own ? (lock ? n.free ? "Came with the circle" : id === clanTrick() && t.name === SHADOW ? "Your clan's own" : "Learned earlier" : S.adv ? "Learned now" : "Learned") : gate ? (/XP and you have/.test(gate) ? "Not enough XP (" + cost + ")" : /^Needs (?!Tier|two|three)/.test(gate) && needs ? "Missing a prerequisite" : gate) : cost === 0 ? (free[t.name] || "Free") : "+" + cost + " XP";
    return { n: n, own: own, gate: gate, lock: lock, cost: cost, kind: kind, needs: needs, state: state, foot: foot };
  }
  // A Form's text is one opening line, then "Label: the rule" on lines of its own (creator_data.py)
  function ruleLines(s) {
    return String(s).split("\n").map(function (x, i) {
      var m = i && /^([A-Z][^:.]{1,24}): (.+)$/.exec(x);
      return i ? '<span class="kc-line">' + (m ? "<b>" + esc(m[1]) + "</b> " + esc(m[2]) : esc(x)) + "</span>" : esc(x);
    }).join("");
  }
  function nodeBtn(t, id, free, cls) {
    var q = nodeState(t, id, free), n = q.n, own = q.own, gate = q.gate, lock = q.lock, kind = q.kind, needs = q.needs, state = q.state, foot = q.foot;
    return '<button type="button" class="kc-node ' + state + " " + cls + '"' + attrs("node", id, ' data-t="' + esc(t.name) + '"') + ' aria-pressed="' + own + '"' + blocked(gate || lock) +
      '><span class="kc-node-k">' + typeBadge(kind) + slotBadge(n) + (n.keystone ? '<span class="kc-keytag">Keystone</span>' : "") + (n.cost ? '<span class="kc-flame">' + n.cost + (n.costPlus ? "+" : "") + " Flame</span>" : "") + needBox(n) + "</span><b>" + esc(n.name) + "</b>" +
      (n.upgradesName ? '<span class="kc-node-u">of ' + esc(n.upgradesName) + "</span>" : "") + needs + '<span class="kc-node-t">' + ruleLines(n.text) +
      '</span><span class="kc-node-f">' + esc(foot) + "</span></button>";
  }

  function dotRow(name, value, max, act, hint, whyFor, lowerWhy) {
    // whyFor(i): why dot i can't be raised to; lowerWhy(n): why the rating can't drop to n.
    var h = '<div class="kc-dotrow"><span class="kc-dn">' + esc(name) + '</span><span class="kc-dots">';
    for (var i = 1; i <= max; i++) {
      var why = i > value ? (whyFor ? whyFor(i) : "") : lowerWhy ? lowerWhy(i === value ? i - 1 : i) : "";
      h += '<button type="button" aria-label="' + esc(name) + " " + i + '" class="kc-dot' + (i <= value ? " on" : "") + dim(why, i <= value) + '"' + attrs(act, i, ' data-a="' + esc(name) + '"') + blocked(why) + "></button>";
    }
    return h + "</span>" + (hint ? '<span class="kc-dh">' + esc(hint) + "</span>" : "") + "</div>";
  }

  function actionWhy(name, i) {
    if (S.override) return "";
    var next = Object.assign({}, S.actions); next[name] = i;
    var extra = actionBought(next) - actionBought();
    if (extra <= 0) return "";
    var why = xpBlock(ACTION_COST * extra, extra > 1 ? "Buying " + extra + " action dots" : "Another action dot");
    if (!why) return "";
    return (i > ACTION_FREE_TOP ? "Free dots stop at 3: the 4th and 5th are bought. " : "Your " + actionCap().total + " free action dots are placed. ") + why;
  }

  function attrWhy(name, i) {
    if (S.override) return "";
    var a = byName(D.attributes, name), cur = attr(name);
    if (i > attrMax()) return "No Attribute goes above 5.";
    var extra = Math.max(0, groupDots(a.group) - cur + i - ATTR_GROUP_DOTS) - Math.max(0, groupDots(a.group) - ATTR_GROUP_DOTS);
    if (extra <= 0) return "";
    var why = xpBlock(attrRise(name, i), extra > 1 ? "Buying " + extra + " Attribute dots" : "Another Attribute dot");
    if (!why) return "";
    return (groupDots(a.group) < ATTR_GROUP_DOTS ? "Free dots stop at 4: the 5th is bought. " : "Your free " + a.group + " dots are placed. ") + why;
  }

  // dots moved for free keep the price they were bought at
  function endRespread() {
    if (S.respread) D.attributes.forEach(function (a) { S.attrOld[a.name] = Math.max(+S.attrOld[a.name] || 0, attr(a.name)); });
    S.respread = false;
  }
  function dotSum(l) { return D.attributes.reduce(function (n, a) { return n + (+l[a.name] || 2); }, 0); }
  function panelAttributes() {
    var h = "", st = stats();
    if (S.respread) {
      var short0 = S.adv && S.adv.base.attributes ? dotSum(S.adv.base.attributes) - dotSum(S.attributes) : 0;
      h += '<div class="kc-needs kc-respread"><b>Attributes have changed</b><p>They used to move small numbers. Now 3 dots in one give a perk in a fight, and 5 dots a second perk. You can move this character’s dots around once, for free.' +
        (short0 > 0 ? " You still have " + short0 + " dot" + (short0 > 1 ? "s" : "") + " to place." : "") + "</p>" + chip(false, "respread", "", "Done: keep these dots", "", short0 > 0 ? "Place all your dots first." : "") + "</div>";
    }
    var intro = '<p class="kc-hint">Every Attribute starts at 1. Place 3 more dots in each group. Outside a fight you roll a die for each dot. In a fight, 3 dots give a perk and 5 dots a second one from Tier III. ' +
      "More dots cost " + ATTR_COST + " XP times the new dot: " + [2, 3, 4, 5].map(function (i) { return ATTR_COST * i + " for the " + ["2nd", "3rd", "4th", "5th"][i - 2]; }).join(", ") + ". " +
      (S.attrPlaced ? "" : "Until your first level-up, your free dots cover the dearest ones. ") + "Perks work by themselves: there’s nothing to choose on your turn.</p>";
    attrGroups().forEach(function (g, gi) {
      var k = D.attributes.filter(function (a) { return a.group === g; }), placed = groupDots(g) - k.length;
      var body = (gi ? "" : intro) + '<div class="kc-attrs">';
      k.forEach(function (a) {
        var v = attr(a.name);
        body += '<div class="kc-attr"><div class="kc-attr-h"><b>' + esc(a.name) + '</b></div>' +
          '<span class="kc-dots">';
        for (var i = 1; i <= ATTR_TOP; i++) {
          var why = i > v ? attrWhy(a.name, i) : lockedWhy("attr", a.name, Math.max(1, i === v ? v - 1 : i));
          body += '<button type="button" aria-label="' + esc(a.name) + " " + i + '" class="kc-dot' + (i <= v ? " on" : "") + dim(why, i <= v) + '"' + attrs("attr", i, ' data-a="' + esc(a.name) + '"') + blocked(why) + "></button>";
        }
        var rise = v < attrMax() ? attrRise(a.name, v + 1) : 0;
        body += '</span><span class="kc-dh">' + esc(a.text) + (rise ? " · next dot " + rise + " XP" : "") + '</span>' + a.perks.map(function (p) {
          var on = perkOn(p, a);
          return '<span class="kc-attr-e' + (on ? " on" : "") + '"><i>' + p.dots + " dots" + (p.tier > 1 ? " · Tier " + ROMAN[p.tier] : "") + "</i><b>" + esc(p.name) + "</b> " + esc(p.text) + "</span>";
        }).join("") + "</div>";
      });
      body += "</div>";
      h += section(g, counter(Math.min(placed, ATTR_GROUP_DOTS - k.length), ATTR_GROUP_DOTS - k.length, "dots") + (placed > ATTR_GROUP_DOTS - k.length ? ' <span class="kc-pill">+' + (placed - ATTR_GROUP_DOTS + k.length) + " bought</span>" : ""), body);
    });
    var res = '<div class="kc-tiles kc-tiles-wide">' +
      '<div class="kc-tile"><b>' + st.def + "</b><span>Defense</span></div>" + '<div class="kc-tile"><b>' + st.hp + "</b><span>Max HP</span></div>" +
      '<div class="kc-tile"><b>' + st.flameStart + (st.flameSkip ? "*" : "") + "</b><span>Flame at start</span></div>" + '<div class="kc-tile"><b>' + st.vigor + "</b><span>Vigor max</span></div>" +
      '<div class="kc-tile"><b>' + st.haloStart + "</b><span>Halo at start</span></div>" + '<div class="kc-tile"><b>' + meritMax() + "</b><span>Merit points</span></div>" +
      '<div class="kc-tile"><b>' + st.feint + "</b><span>Feint</span></div>" + '<div class="kc-tile"><b>' + st.debt + "</b><span>Debt limit</span></div></div>" +
      (st.flameSkip ? '<p class="kc-hint">* Too many relics: you start at 0 Flame and gain none at the start of your first turn.</p>' : "");
    h += section("Your numbers", "", res);
    var cap = actionCap().total;
    var acts = '<p class="kc-hint">Your Abilities. Outside combat, roll a d6 per action dot plus a d6 per dot of the Attribute that fits (usual pairing shown). At creation: 1 dot from your people, 2 from your Path, 3 anywhere. Each Tier above I adds a dot free. Free dots fill an action up to 3; more dots, and the 4th and 5th, cost ' + ACTION_COST + ' XP each.</p><div class="kc-dotgrid">';
    D.actions.forEach(function (a) {
      acts += dotRow(a.name, S.actions[a.name] || 0, ACTION_TOP, "dot", a.text + " · " + a.attribute + " " + attr(a.attribute) + " → " + actionDice(a) + (actionDice(a) === 1 ? " die" : " dice") + (burdensOn(a.name) ? " (Burden −" + burdensOn(a.name) + ")" : ""), function (i) { return actionWhy(a.name, i); },
        function (n) { return lockedWhy("action", a.name, n); });
    });
    h += section("Actions", counter(actionFreeUsed(), cap, "free dots") + (actionBought() ? ' <span class="kc-pill">+' + actionBought() + " bought</span>" : ""), acts + "</div>");
    var sm = specialtyMax(), sp = '<p class="kc-hint">A narrow focus inside one action, such as Sway: haggling. +1 die when it fits. 2 at creation and 1 more per Tier climbed; more cost ' + SPEC_COST + " XP each.</p>";
    for (var j = 0; j < Math.max(sm, S.specialties.length); j++) {
      var q = S.specialties[j] || { a: D.actions[0].name, t: "" };
      sp += '<div class="kc-spec"><select data-k="spec-a" data-i="' + j + '" aria-label="Specialty action">';
      D.actions.forEach(function (a) { sp += opt(a.name, a.name, q.a === a.name); });
      sp += '</select><input data-k="spec-t" data-i="' + j + '" value="' + esc(q.t) + '" placeholder="' + (j ? "e.g. tracking devils" : "e.g. haggling") + '" aria-label="Specialty"></div>';
    }
    var spWhy = xpBlock(SPEC_COST, "Another specialty");
    if (!S.specialties.slice(sm).some(function (x) { return !x.t.trim(); }))
      sp += '<div class="kc-abil-x">' + chip(false, "specadd", "", "Add a specialty · " + SPEC_COST + " XP", "", spWhy) + "</div>";
    h += section("Specialties", counter(Math.min(specCount(), sm), sm) + (specBought() ? ' <span class="kc-pill">+' + specBought() + " bought</span>" : ""), sp);
    return h;
  }

  function panelLife() {
    var h = "";
    if (S.newIdeals || S.oldFated) h += '<div class="kc-needs kc-respread"><b>Convictions are Ideals now</b><p>' + (S.newIdeals ? "What this character believed in is below as a first draft. Reword each one as something they do, so you can say at the end of a session whether they did it. " : "") +
      "Creeds and Natures are gone from the rules" + (S.oldFated ? ", and so is the Fated: the Form that came free with the heirloom costs XP like any other" : "") + ".</p>" + chip(false, "newideals", "", "Got it") + "</div>";
    var id = '<p class="kc-hint">Three things they do because of who they are. At the end of a session, acting on one earns 1 XP, and acting on two or more earns 2.</p>';
    IDEALS.forEach(function (k, i) {
      id += '<label class="kc-field"><span>' + k.kind + '</span><input data-k="ideal" data-i="' + i + '" value="' + esc(S.ideals[i]) + '" placeholder="' + esc(k.hint) + '"></label>';
    });
    h += section("Ideals", "three", id);
    var bu = '<p class="kc-hint">What the story has left on them, such as a broken arm or a grudge. New characters have none. Each takes 1 die off two actions. Let one get you into trouble, at least once in a session, for 1 XP. Clear one each downtime.</p>';
    S.burdens.forEach(function (b, i) {
      bu += '<div class="kc-burden"><input data-k="burden" data-i="' + i + '" value="' + esc(b.t) + '" placeholder="e.g. A broken arm" aria-label="Burden">' + [0, 1].map(function (j) {
        return '<select data-k="burden-on" data-i="' + i + '" data-j="' + j + '" aria-label="Action it weighs on">' + opt("", "Action…", !b.on[j]) + D.actions.filter(function (a) {
          return b.on[j] === a.name || b.on[1 - j] !== a.name && (+S.actions[a.name] || 0) > 0 && burdensOn(a.name) < 2;
        }).map(function (a) { return opt(a.name, a.name, b.on[j] === a.name); }).join("") + "</select>";
      }).join("") + chip(false, "burdenoff", i, "Clear") + "</div>";
    });
    if (S.burdens.length < BURDEN_MAX) bu += '<div class="kc-abil-x">' + chip(false, "burdenadd", "", S.burdens.length ? "Add another" : "Add one") + "</div>";
    h += section("Burdens", S.burdens.length ? S.burdens.length + " of " + BURDEN_MAX : "none", bu);
    var m = '<p class="kc-hint">Creation gives ' + meritMax() + " Merit points. More cost " + MERIT_COST + " XP a dot, with a story reason the GM accepts. Points the GM grants from the story are free: add them here.</p>" +
      (ARENA ? "" : '<label class="kc-story"><span>Free points from the story</span><input type="number" min="0" max="30" data-k="meritStory" value="' + S.meritStory + '"></label>') +
      '<div class="kc-dotgrid kc-dotgrid3">';
    D.merits.forEach(function (x) {
      m += dotRow(x, +(S.merits[x] || 0), 3, "merit", "", function (i) {
        var extra = Math.max(0, meritPoints() - (+(S.merits[x] || 0)) + i - meritFree()) - meritBought();
        if (S.override || extra <= 0) return "";
        var why = xpBlock(MERIT_COST * extra, extra > 1 ? "Buying " + extra + " Merit dots" : "Another Merit dot");
        return why ? "Your " + meritFree() + " free Merit points are spent. " + why : "";
      }, function (n) { return lockedWhy("merit", x, n); });
    });
    m += '</div><label class="kc-field"><span>Details</span><textarea data-k="meritNotes" rows="2" placeholder="Who your allies are, what your artifact is…">' + esc(S.meritNotes) + "</textarea></label>";
    h += section("Merits", counter(Math.min(meritPoints(), meritFree()), meritFree(), "points") + (meritBought() ? ' <span class="kc-pill">+' + meritBought() + " bought</span>" : ""), m);
    h += section("Lineage", "", '<div class="kc-grid2"><label class="kc-field"><span>Lineage (X ten Y)</span><input data-k="lineage" value="' + esc(S.lineage) + '" placeholder="e.g. Mathangi ten Meti"></label>' +
      '<label class="kc-field"><span>Lineage node, if any</span><input data-k="lineageNode" value="' + esc(S.lineageNode) + '"></label></div>');
    return h;
  }

  function handPanel() {
    var E = D.equipment, H = S.hand, held = relicHeld();
    if (twoHanded()) return '<p class="kc-hint">Both hands are on your Two-handed weapon.' + (held ? " Your relic is held, so its powers sleep until you put the weapon away for it." : "") + "</p>";
    var h = '<div class="kc-row">' + seg(HANDS.filter(function (x) { return x[0] !== "relic" || held === "held"; }).map(function (x) { return { v: x[0], label: "<b>" + esc(x[1]) + "</b><span>" + esc(x[2]) + "</span>", title: x[2] }; }), H.k, "hand") + "</div>";
    if (held === "held" && H.k !== "relic") h += '<p class="kc-warn">Your relic is held: its powers sleep until it\'s in this hand.</p>';
    if (held === "shield" && H.k !== "shield") h += '<p class="kc-warn">Your relic is a shield: its powers sleep until it\'s in this hand.</p>';
    if (H.k === "weapon") {
      h += '<div class="kc-grid2"><label class="kc-field"><span>Name</span><input data-k="hname" value="' + esc(H.name) + '" placeholder="e.g. a hook sword"></label>' +
        '<label class="kc-field"><span>Or start from a sample</span><select data-act="hsample">' + opt("", "Sample weapons…", true);
      E.samples.forEach(function (s, i) { if (s.tags.indexOf("Two-handed") < 0 && /ranged/i.test(s.size) === !!S.weapon.ranged && s.name !== "Bare hands") h += opt(i, s.name + " · " + s.size + " · " + s.tags.join(", "), false); });
      h += "</select></label></div>";
      var chips = "", kinds = "";
      E.tags.forEach(function (t) { if (!secondTag(t.name)) return; var on = H.tags.indexOf(t.name) >= 0; chips += chip(on, "htag", t.name, esc(t.name), t.text, on ? "" : limitWhy(H.tags.length, 2, "tags on this weapon")); });
      KINDS.forEach(function (k) { var at = byName(E.attackTags, k); kinds += chip(H.kinds.indexOf(k) >= 0, "hkind", k, esc(k), at ? at.text : ""); });
      h += '<div class="kc-row kc-row-top"><span class="kc-row-k">Tags ' + counter(H.tags.length, 2) + '</span><div class="kc-chips">' + chips + '</div></div><div class="kc-row kc-row-top"><span class="kc-row-k">Kind</span><div class="kc-chips">' + kinds + "</div></div>";
    }
    var say = { empty: "With a hand free, using a one-use item doesn't cost your free move.", shield: "+1 Defense.", weapon: (paired() ? "Your main weapon sets your damage, to hit and reach. This one is Paired, so its tags count on every attack too." : "Your attacks use your main weapon only. Give this one the Paired tag and its tags count too.") + " At the start of your turn you can make either one your main weapon, for free.", relic: "A held relic's powers work only while it's in your hand." };
    return h + '<p class="kc-hint">' + say[H.k] + " In a fight you can swap what you hold with your free move.</p>";
  }

  // ---- in the arena their own weapons, shield and relics wait outside, so the Gear step shows what they have in hand
  // in the run, and sells tags for it (play-arena.js). `tagged` holds the tags picked but not yet paid for, by weapon
  var tagged = {}, tagSaid = "", gearWas = "";
  function inRun() { return !!(ARENA && ARENA.arms && ARENA.gear); }
  function tagsOf(w) { return tagged[w.id] || w.tags; }
  function runWeapon(g, w) {
    var E = D.equipment, now = tagsOf(w), add = now.filter(function (t) { return w.tags.indexOf(t) < 0; }), off = w.tags.filter(function (t) { return now.indexOf(t) < 0; }), cost = add.length * g.cost, short = cost - g.purse, id = esc(w.id);
    var h = '<p class="kc-arm"><b>' + esc(w.name) + "</b> " + esc([w.size + (w.ranged ? ", ranged" : ""), "+" + w.hit + " to hit", "Damage +" + w.edge].concat(w.kinds).join(" · ")) + "</p>";
    if (w.relic) return h + w.tags.map(function (t) { return feat(t, "", (byName(E.tags, t) || {}).text || ""); }).join("") + '<p class="kc-hint">A relic\'s tags can\'t be changed.</p>';
    h += '<div class="kc-row kc-row-top"><span class="kc-row-k">Tags ' + counter(now.length, 2) + '</span><div class="kc-chips">' + E.tags.filter(function (t) { return now.indexOf(t.name) >= 0 || !ARENA.tagWhy(w, t.name); }).map(function (t) { // only the ones this weapon can have
      var on = now.indexOf(t.name) >= 0, why = ARENA.tagWhy(w, t.name) || (on || now.length < 2 ? "" : "A weapon has two tags at most. Take one off first.");
      return chip(on, "runtag", w.id + "|" + t.name, esc(t.name), t.text, why);
    }).join("") + "</div></div>" + now.map(function (t) { return feat(t, t === "Paired" && !w.off ? "for your other hand" : "", byName(E.tags, t).text); }).join("");
    if (w.off && now.indexOf("Paired") < 0) h += '<p class="kc-hint">In your other hand, its tags count only if one of them is Paired.</p>';
    if (!w.off && now.indexOf("Two-handed") >= 0 && (g.other || g.weapons.length > 1)) h += '<p class="kc-warn">Two-handed fills both hands, so ' + esc(g.other || g.weapons[1].name) + " stays in the bag.</p>";
    if (add.length || off.length) h += '<div class="kc-row"><button type="button" class="kc-btn primary"' + attrs("runpay", w.id) + (short > 0 || !g.open ? " disabled" : "") + ">" + (cost ? "Pay " + cost + " guilders" : "Take off for free") + '</button><button type="button" class="kc-btn"' + attrs("runback", w.id) + ">Cancel</button>" +
      '<span class="kc-hint">' + esc([add.length ? "Adds " + add.join(" and ") : "", off.length ? (add.length ? "takes off " : "Takes off ") + off.join(" and ") : ""].filter(Boolean).join(", ") + "." + (short > 0 ? " " + short + " guilder" + (short === 1 ? "" : "s") + " short." : off.length ? " Putting a tag back later costs " + g.cost + "." : "")) + "</span></div>";
    return h;
  }
  function runGear() {
    var g = ARENA.gear(); if (!g) return "";
    gearWas = JSON.stringify(g);
    return section("In hand in the arena", '<span class="kc-pill">' + g.purse + " guilder" + (g.purse === 1 ? "" : "s") + "</span>",
      '<p class="kc-hint">Each tag you add costs ' + g.cost + " guilders, and taking one off is free. Size and kind stay as they are. Changes last until the run ends. Concealable isn\'t sold, because it only matters outside a fight. " + esc(S.name) + "'s own weapons, shield and relics wait outside until then.</p>" +
      (tagSaid ? '<p class="kc-warn" role="alert">' + esc(tagSaid) + "</p>" : "") +
      g.weapons.map(function (w) { return (g.weapons.length > 1 ? '<h4 class="kc-armh">' + (w.off ? "Other hand" : "Main weapon") + "</h4>" : "") + runWeapon(g, w); }).join("") + (g.other ? '<h4 class="kc-armh">Other hand</h4><p class="kc-arm"><b>' + esc(g.other) + "</b></p>" : ""));
  }

  function panelGear() {
    var E = D.equipment, art = artifactRating(), maxTags = S.weapon.relic ? 3 : 2, h = "";
    var w = '<div class="kc-grid2"><label class="kc-field"><span>Name</span><input data-k="wname" value="' + esc(S.weapon.name) + '" placeholder="e.g. a broken heirloom sword"></label>' +
      '<label class="kc-field"><span>Or start from a sample</span><select data-act="sample">' + opt("", "Sample weapons…", true);
    E.samples.forEach(function (s, i) { w += opt(i, s.name + " · " + s.size + " · " + s.tags.join(", "), false); });
    w += "</select></label></div>";
    w += '<div class="kc-row"><span class="kc-row-k">Size</span>' + seg(E.sizes.map(function (z) {
      return { v: z.name, label: "<b>" + esc(z.name) + "</b><span>+" + z.hit + " to hit · Damage +" + z.edge + "</span>", title: z.examples };
    }), S.weapon.size, "size") + "</div>";
    w += '<div class="kc-row">' + toggle(S.weapon.ranged, "ranged", null, "Ranged") + (art >= 2 ? toggle(S.weapon.relic, "wrelic", null, "Relic weapon (+1 damage, third tag)") : "") + "</div>";
    var tagChips = "";
    E.tags.forEach(function (t) { var on = mainTag(t.name); tagChips += chip(on, "tag", t.name, esc(t.name), t.text, on ? "" : limitWhy(S.weapon.tags.length, maxTags, "tags on this weapon")); });
    w += '<div class="kc-row kc-row-top"><span class="kc-row-k">Tags ' + counter(S.weapon.tags.length, maxTags) + '</span><div class="kc-chips">' + tagChips + "</div></div>";
    S.weapon.tags.forEach(function (t) { w += feat(t, t === "Paired" ? "for your other hand" : "", byName(E.tags, t).text); });
    var kindChips = "";
    KINDS.forEach(function (k) { var at = byName(E.attackTags, k); kindChips += chip(S.weapon.kinds.indexOf(k) >= 0, "wkind", k, esc(k), at ? at.text : ""); });
    var at = attackTags();
    w += '<div class="kc-row kc-row-top"><span class="kc-row-k">Kind</span><div class="kc-chips">' + kindChips + "</div></div>" +
      '<p class="kc-hint">Pick one kind at most. It\'s free. Your attacks with it are ' + (at.length ? at.join(", ") : "untagged") + ": style abilities with that word in a <span class='kx-need'>box</span> work with them.</p>";
    h += inRun() ? runGear() : section("Weapon", "", w) + section("Your other hand", "", handPanel());
    var aw = armourWeight();
    var a = seg(E.armour.map(function (x) { return { v: x.name, label: "<b>" + esc(x.name) + "</b><span>Armor +" + x.armor + "</span>", title: x.examples }; }), S.armour, "armour");
    var tight = formOptions().filter(function (f) { return !formFits(f); });
    if (tight.length) a += '<p class="kc-warn">Too heavy for ' + esc(tight.map(function (f) { return formInfo(f).name + " (" + limitText(armourLimit(f)) + ")"; }).join(", ")) + ". Their other abilities still work.</p>";
    a += '<p class="kc-hint">' + esc(aw.examples) + (aw.cost ? ". " + esc(aw.cost) : "") + ".</p>";
    if (S.armour === "Heavy" && E.armourTags.length) {
      var at = '<div class="kc-chips">';
      E.armourTags.forEach(function (x) { at += chip(S.armourTag === x.name, "atag", x.name, esc(x.name), x.text, ""); });
      a += '<div class="kc-row kc-row-top"><span class="kc-row-k">Tag ' + counter(S.armourTag ? 1 : 0, 1) + "</span>" + at + "</div></div>";
      if (S.armourTag) a += feat(S.armourTag, "", byName(E.armourTags, S.armourTag).text);
    }
    if (art >= 2 && !inRun()) a += toggle(S.relicArmour, "arelic", null, "Relic armour (+1 Armor)");
    h += section("Armour", esc(S.armour), a);
    if (!inRun()) h += section("Relic", art >= 2 ? '<span class="kc-pill">' + ownedRelicPowers().length + " awake</span>" : "", relicPanel());
    var k = toggle(S.key.has, "key", null, "Holds a Key (a story event, at any Tier)");
    if (keyBlock()) k = '<p class="kc-warn">' + keyBlock() + (S.key.has ? " This one does nothing while the character is an angel." : "") + "</p>" + (S.key.has ? k : "");
    else if (S.key.has) {
      k += '<p class="kc-hint">Key rank ' + ROMAN[keyRank()] + ": +2 HP per rank, and fights start at Halo " + stats().haloStart + ".</p>";
      k += '<div class="kc-grid3"><label class="kc-field"><span>Key</span><input data-k="kname" value="' + esc(S.key.name) + '"></label><label class="kc-field"><span>Voices</span><input data-k="kvoices" value="' + esc(S.key.voices) + '"></label>' +
        '<label class="kc-field"><span>Domain</span><input data-k="kdomain" value="' + esc(S.key.domain) + '"></label></div>';
    }
    h += section("Key", "", k);
    return h;
  }

  // Three attuned relics at most, so two besides this one. A character saved with more keeps them until they lower it.
  function othersTop() { return S.override ? 5 : Math.max(2, +S.relicsOther || 0); }
  function relicPanel() {
    var art = artifactRating();
    if (!art) return '<p class="kc-hint">Relics come from the Artifact Merit (Life step): 1 is a wonder, 2 a relic, 3 a great relic. See <a href="' + RULES + 'relics/">Relics</a> and the <a href="' + RULES + 'relic-catalogue/">relic catalogue</a>.</p>';
    var h = '<label class="kc-field"><span>' + (art >= 2 ? "Relic" : "Wonder") + ': name and history</span><input data-k="relicName" value="' + esc(S.relicName) + '" placeholder="' + (art >= 2 ? "e.g. a broken heirloom blade" : "e.g. a compass that points to a door") + '"></label>';
    if (art < 2) {
      var w = wonder(), groups = [];
      D.wonders.forEach(function (x) { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
      h = '<label class="kc-field"><span>Wonder</span><select data-act="wonder">' + opt("", "My own wonder (write it below)", !w) + groups.map(function (g) {
        return '<optgroup label="' + esc(g) + '">' + D.wonders.filter(function (x) { return x.group === g; }).map(function (x) { return opt(x.name, x.name, w === x); }).join("") + "</optgroup>";
      }).join("") + "</select></label>" + (w ? feat("Wonder", w.name, w.text + ". The catch: " + w.catch + ".") : "") + h;
      return h + '<p class="kc-hint">A wonder does one thing and has no powers. See <a href="' + RULES + 'wonders/">Wonders</a>. Artifact 2 gives a relic whose powers you awaken with XP.</p>';
    }
    var rs = relicSample();
    h += '<label class="kc-field"><span>Powers</span><select data-act="rsample">' + opt("", "My own relic (write its powers)", !rs);
    // Grouped by Path and faction, as on the catalogue page: the groups only help you find one.
    var groups = [];
    D.relics.samples.forEach(function (x) { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
    groups.forEach(function (g) {
      h += '<optgroup label="' + esc(g) + '">';
      D.relics.samples.filter(function (x) { return x.group === g; }).forEach(function (x) {
        h += opt(x.name, x.name + " · " + (x.rating === 3 ? "great relic" : "relic") + (x.rating > art ? " (needs Artifact 3)" : ""), rs && rs.name === x.name);
      });
      h += "</optgroup>";
    });
    h += "</select></label>";
    h += '<label class="kc-field"><span>Other relics you\'re attuned to</span><input type="number" min="0" max="' + othersTop() + '" data-k="relicsOther" value="' + (+S.relicsOther || 0) + '"></label>' +
      '<p class="kc-hint">You can be attuned to three relics at most, this one included. Each one beyond the first costs 1 starting Flame.</p>';
    h += '<p class="kc-hint">Awaken one power a session, after a fight or scene with the relic. A power costs its Tier + 2 XP, the legend power ' + D.relics.legendCost + ". Your first Tier I power is the waking gift, free. " +
      (art >= 3 ? "A great relic reaches Tier V." : "A relic's powers stop at Tier III.") + " Active powers and gambits take a loadout slot; interrupts are ready while you wield it.</p>";
    if (rs) {
      h += '<p class="kc-hint"><b>' + esc(rs.item) + ".</b>" + (rs.resonates ? " Resonates with " + esc(rs.resonates) + "." : "") + (rs.dissonant ? " Dissonant with " + esc(rs.dissonant) + "." : "") + "</p>";
      var sm = relicMaterial();
      if (sm) h += feat("Material", sm.name, "Trait: " + sm.trait + ". Resonant: " + sm.resonant + "." + (sm.dissonant ? " Dissonant: " + sm.dissonant + "." : ""));
    } else {
      if (art >= 2) h += '<div class="kc-row">' + toggle(S.relic.held, "rheld", null, "Held in a hand (a lantern, a pen), not worn") + "</div>";
      h += '<label class="kc-field"><span>Material</span><select data-act="rmaterial">' + opt("", "Choose a material…", !S.relic.material);
      D.relics.materials.forEach(function (m) { h += opt(m.name, m.name + ": " + m.trait, S.relic.material === m.name); });
      h += "</select></label>";
      var cm = relicMaterial();
      if (cm) h += feat("Material", cm.name, cm.what + ". Trait: " + cm.trait + ". Powers lean toward " + cm.themes.toLowerCase() + ". Resonant: " + cm.resonant + "." + (cm.dissonant ? " Dissonant: " + cm.dissonant + "." : ""));
      h += '<p class="kc-hint">Write each power with your GM, from the relic\'s maker, material and past bearers. A power of Tier N should match a tree node of Tier N.</p>';
    }
    var gift = relicGift();
    h += relicRankHtml() + '<div class="kc-abils">' + relicPowers().map(function (p) {
      var mine = hasRelicPower(p.name), why = relicGate(p), cost = p.tier === 1 && (!gift || gift === p.name) ? 0 : relicCost(p);
      var c = '<div class="kc-abil' + (mine ? " on" : "") + (why && !mine ? " no" : "") + '"><button type="button" class="kc-abil-h"' + attrs("rpower", p.custom != null ? "#" + p.custom : p.name) + ' aria-pressed="' + mine + '"' + blocked(why) +
        '><span class="kc-tick"></span><b>' + (mine ? lockMark(why) : "") + esc(p.name) + "</b>" + '<span class="kc-cost">' + (cost ? cost + " XP" : "gift") + "</span>" +
        typeBadge(p.type === "Upgrade" && p.upgrades ? "Upgrade" : p.type + (p.cost ? " " + p.cost + " Flame" : "")) + slotBadge(p) + '<span class="kc-cost">' + ROMAN[p.tier] + "</span></button>";
      if (p.custom == null) {
        var nd = (p.needs || []).map(function (g) { return g.map(function (a) { return a.n; }).join(" or "); }).join(" + ");
        c += '<p class="kc-abil-t">' + (p.upgrades ? "<i>Upgrades " + esc(p.upgrades) + ".</i> " : "") + esc(p.text) + (nd ? ' <span class="kc-dim">Needs ' + esc(nd) + ".</span>" : "") + "</p>";
      } else {
        var cu = S.relic.custom[p.custom], i = p.custom;
        c += '<div class="kc-relic-edit"><input data-k="rc-name" data-i="' + i + '" value="' + esc(cu.name) + '" placeholder="Name">' +
          '<select data-k="rc-tier" data-i="' + i + '">' + [1, 2, 3, 4, 5].filter(function (t) { return t <= relicTop(); }).map(function (t) { return opt(t, "Tier " + ROMAN[t], cu.tier === t); }).join("") + "</select>" +
          '<select data-k="rc-type" data-i="' + i + '">' + RELIC_TYPES.filter(function (t) { return t !== "Legend" || art >= 3; }).map(function (t) { return opt(t, t, cu.type === t); }).join("") + "</select>" +
          '<textarea data-k="rc-text" data-i="' + i + '" rows="2" placeholder="What it does">' + esc(cu.text) + "</textarea>" +
          '<button type="button" class="kc-btn kc-small"' + attrs("rcdel", i) + ">Remove</button></div>";
      }
      return c + "</div>";
    }).join("") + "</div>";
    if (!rs) h += '<div class="kc-abil-x"><button type="button" class="kc-btn kc-small"' + attrs("rcadd") + ">Add a power</button></div>";
    return h;
  }

  function panelLoadout() {
    var c = loadoutCandidates(), forms = formOptions(), d = disc(S), h = "";
    if (!forms.length) h += section("Stances", "", '<p class="kc-warn">No Form yet. Learn a martial style on the Martial step, or a subject on the Art step.</p>');
    else h += section("Stances", "no loadout slot", (forms.length > 1 ? '<p class="kc-hint">You bring every stance you know into a fight. Pick the one you start in; changing takes an action, and dropping it to stand in none is free.</p>' : "") + seg(forms.map(function (f) { return { v: f, label: "<b>" + esc(formInfo(f).name) + "</b><span>" + esc(formLabel(f)) + (formStance(f) ? " · stance" : "") + (formFits(f) ? "" : " · " + limitText(armourLimit(f))) + "</span>", title: formFits(f) ? "" : "Your armour is too heavy for it" }; }), S.form, "form") +
      (S.form ? feat(formStance(S.form) ? "Stance" : "Form", formInfo(S.form).name, formInfo(S.form).text, "", formTree(S.form)) : ""));
    var slots = '<div class="kc-slots">';
    for (var i = 0; i < Math.max(LOADOUT_MAX, S.loadout.length); i++) {
      var id = S.loadout[i], x = id && c.filter(function (q) { return q.id === id; })[0];
      slots += x ? '<button type="button" class="kc-slot on"' + attrs("slot", x.id) + ' title="Remove"><span class="kc-sn">' + (i + 1) + "</span><b>" + esc(x.name) + "</b>" + typeBadge(x.type) + slotBadge(x) + needBox(x) + '<span class="kc-card-s">' + esc(x.src) + "</span></button>"
        : '<div class="kc-slot"><span class="kc-sn">' + (i + 1) + '</span><span class="kc-card-s">Empty</span></div>';
    }
    slots += "</div>";
    var pool = '<div class="kc-chips">';
    c.forEach(function (q) { var on = S.loadout.indexOf(q.id) >= 0; pool += chip(on, "slot", q.id, esc(q.name) + " " + typeBadge(q.type) + slotBadge(q) + needBox(q), q.src, on ? "" : limitWhy(S.loadout.length, LOADOUT_MAX, "active abilities in your loadout")); });
    pool += "</div>";
    h += section("Active abilities", counter(S.loadout.length, LOADOUT_MAX, "slots"), slots +
      '<p class="kc-hint">Actives and gambits from your Discipline and trees, and the spells you prepare, take a slot. Passives are always on, interrupts from your Discipline and trees are always ready (one a round), and so are Turn spells of your current Form\'s colour. Upgrades and deepened Words ride along with what they improve. Tap to add or remove, and change it between fights.</p>' +
      (c.length ? pool : '<p class="kc-hint">Nothing to slot yet.</p>'));
    h += section("Signature", "Halo 6+", feat("Signature" + (d.signature.slot ? " · " + d.signature.slot : ""), d.signature.name, d.signature.text));
    h += section("Your turn at a glance", "printed on the sheet", turnGlance());
    return h;
  }

  function turnGlance() {
    var tp = turnPlan(), h = '<div class="kc-turn">';
    function grp(title, hint, list, full) {
      if (!list.length) return "";
      return '<div class="kc-turn-g"><h4>' + esc(title) + (hint ? " <span>" + esc(hint) + "</span>" : "") + "</h4><ul>" + list.map(function (it) {
        return "<li" + kwin(it.sub && it.sub.split(" · ").pop()) + "><b>" + esc(it.name) + "</b>" + slotBadge(it) + needBox(it) + (full && it.text ? " " + esc(short(it.text, coreItem(it) ? 400 : 110)) : "") + "</li>";
      }).join("") + "</ul></div>";
    }
    h += grp("At the start of a fight", "", tp.opening, true);
    h += grp("Each turn, pick from", "plus Press, Strike and Feint", tp.actions, true);
    h += grp("On other turns, watch for", "one interrupt a round", tp.watch, true);
    h += grp("Once a fight: tick when used", "capstones and Tier IV need Halo 6", tp.once, false);
    h += grp("When bloodied", "", tp.bloodied, true);
    h += grp("Always on", "nothing to decide", tp.always, false);
    return h + "</div>" + '<p class="kc-hint">This sorts your Form, passives and loadout by when they matter. Fewer lines here means a faster turn.</p>';
  }

  function panelSheet() {
    return ARENA ? todoList() : '<div class="kc-toolbar"><button type="button" class="kc-btn primary"' + attrs("print") + ">Print or save as PDF</button>" +
      '<button type="button" class="kc-btn"' + attrs("share") + ">Copy share link</button>" +
      '<button type="button" class="kc-btn"' + attrs("export") + ">Download build</button>" +
      '<label class="kc-btn">Load build<input type="file" accept=".json,application/json" data-act="import" hidden></label>' +
      (S.adv ? "" : '<button type="button" class="kc-btn"' + attrs("advstart") + ">Level up</button>") +
      '<button type="button" class="kc-btn danger"' + attrs("reset") + ">Start over</button></div>" +
      '<div class="kc-share" hidden><input readonly aria-label="Share link"><p class="kc-hint">Send this link to your GM. It holds the whole build except the portrait and a picture of your own used as an icon.</p></div>' +
      todoList() + '<label class="kc-field"><span>Notes (printed on page 4)</span><textarea data-k="notes" rows="2">' + esc(S.notes) + "</textarea></label>";
  }


  // ------------------------------------------------------------ your turn
  // Sorts what this build brings to a fight by when it matters, so a player
  // reads one short card instead of every technique: what to do at the start,
  // what to pick from each turn, what to watch for on others' turns, and what
  // to tick off once used.
  var RX_ONCE = /once a (fight|story|session)/i;
  var RX_OPEN = /start of (a|each|the) fight|start each fight|begin (a|each) fight|first round|(first|opening) (Strike|attack|Press|turn)[^.]*(each|this|a) fight/i;
  function turnPlan() {
    var out = { opening: [], actions: [], watch: [], once: [], bloodied: [], always: [] };
    var d = disc(S);
    if (!d) return out;
    function put(name, sub, text, type, slot, weapon) {
      var it = { name: name, sub: sub, text: text, once: RX_ONCE.test(text), slot: slot || "", weapon: weapon };
      if (type === "Interrupt") out.watch.push(it);
      else if (type === "Active" || type === "Gambit" || type === "Capstone" || type === "Legend") out.actions.push(it);
      else if (RX_OPEN.test(text)) out.opening.push(it);
      else if (it.once) out.once.push(it);
      else if (/bloodied/i.test(text)) out.bloodied.push(it);
      else out.always.push(it);
      if (it.once && (type === "Interrupt" || type === "Active" || type === "Gambit" || type === "Capstone" || type === "Legend")) out.once.push({ name: name, sub: "", text: "", ref: true, slot: it.slot });
    }
    function upsOf(t, id) {
      return (S.nodes[t] || []).map(function (u) { return nodeOf(t, u); }).filter(function (x) { return x && x.upgrades === id; });
    }
    function withUps(text, ups) { return text + ups.map(function (u) { return " + " + u.name + ": " + u.text; }).join(""); }
    var cands = loadoutCandidates();
    S.loadout.forEach(function (id) {
      var c = cands.filter(function (q) { return q.id === id; })[0];
      if (!c) return;
      if (id.indexOf("d:") === 0) {
        var a = byName(d.abilities, c.name), m = S.abilities[a.name] || {};
        put(a.name, a.type + (a.cost ? " · " + a.cost + " Flame" : "") + " · " + S.discipline, a.text + talentText(a, m) + (hasMastery(a.name) ? " Mastery: " + masteryText(a) + "." : ""), a.type, slotOf(a));
      } else if (id.indexOf("r:") === 0) {
        var rp = relicPower(id.slice(2));
        put(rp.name, rp.type + (rp.cost ? " · " + rp.cost + " Flame" : "") + " · " + relicLabel(), relicText(rp), rp.type, slotOf(rp));
      } else if (/^[sw]:/.test(id)) {
        var sp = spellById(id);
        put(sp.name, sp.type + (sp.cost ? " · " + sp.cost + " Flame" : "") + " · " + madeOf(sp), spellText(sp), sp.type, slotOf(sp));
      } else if (id.indexOf("x:") === 0) {
        var ax = artNode(id.slice(2));
        put(ax.name, ax.type + (ax.cost ? " · " + ax.cost + " Flame" : "") + " · " + artSub(ax), artText(ax), ax.type, slotOf(ax));
      } else {
        var m2 = /^t:(.+):([^:]+)$/.exec(id), t = m2[1], n = nodeInfo(t, m2[2]);
        put(n.name, n.type + (n.cost ? " · " + n.cost + (n.costPlus ? "+" : "") + " Flame" : "") + " · " + t, withUps(n.text, upsOf(t, m2[2])), n.type, slotOf(n), n.weapon);
      }
    });
    var others = formsWorn().filter(function (f) { return f !== S.form; });
    if (S.form && others.length) put("Change Form", "Everyone", "Switch to " + others.map(function (f) { return formInfo(f).name; }).join(" or ") + ". Its effect and upgrades take over from this Form's.", "Active", "Action");
    if (S.form && tree(formTree(S.form))) {
      var ft = formTree(S.form), tr = tree(ft), st = formStance(S.form), fi = formInfo(S.form);
      var formText = fi.text + formMore(S.form).map(function (m) { return " + " + m[0] + ": " + m[1]; }).join("");
      put(fi.name, (st ? "Stance" : "Form") + " · " + ft, formText, "Form");
      (S.nodes[ft] || []).forEach(function (id) {
        var n = nodeOf(ft, id);
        if (!n || (n.type !== "Passive" && n.type !== "Interrupt")) return;
        put(n.name, n.type + " · " + ft, withUps(n.text, upsOf(ft, id)), n.type, slotOf(n), n.weapon);
      });
    }
    // Passives and interrupts from your other styles work in any Form (styles.md#always-on).
    travelling().forEach(function (x) {
      if (x.node.type === "Upgrade") return;
      put(x.node.name, x.node.type + " · " + x.tree, withUps(x.node.text, upsOf(x.tree, x.node.name)), x.node.type, slotOf(x.node), x.node.weapon);
    });
    // A companion art works in any Form (styles.md#companion-arts).
    var side = sideArt();
    if (side) S.nodes[side].forEach(function (id) {
      var n = nodeInfo(side, id);
      if (id === "root") put(n.name, "Practice · " + side, withUps(n.text, upsOf(side, "root")), n.slot, n.slot);
      else if (id === "cap") put(n.name, "Capstone · " + side, n.text, n.slot ? "Active" : "Passive", n.slot);
      else if (n.type !== "Upgrade") put(n.name, n.type + (n.cost ? " · " + n.cost + (n.costPlus ? "+" : "") + " Flame" : "") + " · " + side, withUps(n.text, upsOf(side, id)), n.type, slotOf(n));
    });
    var af = artForm(S.form);
    if (af) {
      put(af.name, "Form · " + af.colour + " Art", af.text, "Form", af.slot);
      spells().forEach(function (sp) {
        if (sp.type === "Interrupt" && sp.colour === af.colour) put(sp.name, "Turn spell · " + sp.subject, spellText(sp), "Interrupt", "Interrupt");
      });
    }
    knownWords().forEach(function (w) {
      var sb = subject(w);
      if (sb && isDeep(w)) put(w + " (deepened)", sb.colour + " subject", sb.deep, "Passive");
    });
    var mat = relicMaterial();
    if (mat) put(mat.name + " trait", "Material · " + relicLabel(), mat.trait + ".", "Passive");
    ownedRelicPowers().forEach(function (p) {
      if (p.type === "Passive" || p.type === "Interrupt") put(p.name, p.type + " · " + relicLabel(), relicText(p), p.type, slotOf(p));
    });
    perksOwned().forEach(function (p) { put(p.name, "Attribute · " + p.attr + " " + p.dots, p.text, "Passive"); });
    put(d.core.name, "Core trait · " + S.discipline, d.core.text + (S.tier >= 2 && d.core.upgrade ? " " + d.core.upgrade : ""), "Passive", d.core.slot);
    takenAbilities().forEach(function (a) {
      if (a.type !== "Passive" && a.type !== "Interrupt") return;
      var m = S.abilities[a.name];
      put(a.name, a.type + " · " + S.discipline, a.text + talentText(a, m) + (hasMastery(a.name) ? " " + masteryText(a) + "." : ""), a.type, slotOf(a));
    });
    return out;
  }
  function relicText(p) {
    // A power's text, plus the upgrades of it the character has awakened.
    return p.text + ownedRelicPowers().filter(function (u) { return u.upgrades === p.name; }).map(function (u) { return " + " + u.name + ": " + u.text; }).join("");
  }
  function coreItem(it) { return /^Core trait/.test(it.sub || ""); } // shown in full: the Hunter's holds two actions
  function short(text, n) { n = n || 150; return text.length > n ? text.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : text; }


  // ------------------------------------------------------------ play
  // The sheet in use: one fight's trackers, kept in S.play so a reload or a
  // locked phone doesn't lose them. Buttons do the rules' bookkeeping (Flame
  // at the start of a turn, Halo when Flame is spent, overflow at 2 for 1,
  // Wounds locking a quarter of HP) so the player only taps.
  var STATUSES = ["Bleeding", "Dazed", "Weakened", "Vulnerable", "Sealed", "Stunned", "Blind", "Immobile", "Prone", "Pacified", "Hatred", "Exposed", "Slashed", "Poisoned", "Concealed"];
  function playState() {
    var st = stats();
    if (!S.play) S.play = { hp: st.hp, vigor: 0, flame: st.flameStart, halo: st.haloStart, will: 1, wounds: 0, scar: false, round: 0, intr: false, statuses: [], once: {} };
    var P = S.play;
    P.wounds = Math.max(0, Math.min(4, P.wounds | 0));
    P.hp = Math.max(0, Math.min(maxHpNow(), P.hp | 0));
    return P;
  }
  // the Scars this character carries, by name (combat.md, Scars)
  function scarsCarried() { var l = S.play && S.play.scars; return Array.isArray(l) ? l.filter(function (x) { return D.scars.some(function (s) { return s.name === x; }); }) : []; }
  function maxHpNow() { var st = stats(), w = S.play ? S.play.wounds : 0, b = S.play && S.play.soul || 0; return Math.max(0, st.hp - b - w * Math.floor(st.hp / 4)); }
  function burnsSoul() { return Object.keys(S.nodes).some(function (t) { return t === KRAYU && tree(t) && has(t, "root"); }); }
  function addFlame(n) {
    var P = S.play, f = P.flame + n;
    if (f > 10) { P.halo = Math.min(10, P.halo + Math.floor((f - 10) / 2)); f = 10; }
    P.flame = Math.max(0, f);
  }
  // Dice roller: d20 + boons − curses. Boons and curses cancel one for one;
  // roll a d6 for each left over and add (boons) or subtract (curses) the
  // highest. The result is applied to Flame and Halo; Undo puts them back.
  function rollState(P) {
    if (!P.roll) P.roll = { kind: "strike", net: 0, def: 8, armor: 0, wager: "", cost: 3, last: null, undo: null };
    if (P.roll.kind === "press") { P.roll.kind = "strike"; P.roll.last = null; } // saved when a Press still rolled
    return P.roll;
  }
  function rollDie(n) { return 1 + Math.floor(Math.random() * n); }
  function doRoll(P, st) {
    var R = rollState(P);
    var need = R.kind === "gambit" ? (R.cost | 0) : R.kind === "strike" ? 1 : 0;
    if (R.kind === "strike" && R.wager !== "" && R.wager != null) need = Math.max(1, R.wager | 0);
    if (P.flame < need) { R.last = { error: "You have " + P.flame + " Flame; this needs " + need + ". Press first." }; R.undo = null; return; }
    var net = Math.max(-5, Math.min(5, R.net | 0)), d20 = rollDie(20), dice = [];
    for (var i = 0; i < Math.abs(net); i++) dice.push(rollDie(6));
    var mod = dice.length ? Math.max.apply(null, dice) * (net > 0 ? 1 : -1) : 0;
    var total = d20 + mod, def = Math.max(0, R.def | 0), hit = total >= def;
    var out = { d20: d20, dice: dice, net: net, total: total, def: def, hit: hit, kind: R.kind, lines: [] };
    R.undo = { flame: P.flame, halo: P.halo };
    if (R.kind === "strike") {
      var wager = R.wager === "" || R.wager == null ? P.flame : Math.min(P.flame, R.wager | 0);
      out.wager = wager;
      var allIn = wager > 0 && wager >= P.flame;  // wagering all your Flame Declares the Strike
      if (hit) {
        // damage: 1d6 for every 3 Flame wagered, and 1 for each left over
        var blow = [], left = wager % 3, flame = left;
        for (var w = 0; w < Math.floor(wager / 3); w++) { blow.push(rollDie(6)); flame += blow[w]; }
        var crit = total >= 20, dmg = Math.max(0, flame + st.edge - Math.max(0, R.armor | 0) + (crit ? S.tier : 0) + (allIn ? S.tier : 0));
        out.dmg = dmg;
        P.flame -= wager; P.halo = Math.min(10, P.halo + 1);
        out.lines.push("Deal " + dmg + " damage (" + (blow.length ? blow.length + "d6 [" + blow.join(", ") + "]" + (left ? " + " + left : "") : left) + " for " + wager + " Flame wagered + " + st.edge + " damage bonus" + (R.armor | 0 ? " − " + (R.armor | 0) + " Armor" : "") + (crit ? " + " + S.tier + " crit" : "") + (allIn ? " + " + S.tier + " Declared, all in" : "") + "). Spent " + wager + " Flame, +1 Halo.");
      } else if (allIn) { P.flame = 0; out.lines.push("All in and missed: all your Flame is gone."); }
      else { P.flame = Math.max(0, P.flame - 1); out.lines.push("−1 Flame; you keep the rest."); }
    } else {
      var cost = R.cost | 0;
      if (hit) { P.flame -= cost; if (cost > 0) P.halo = Math.min(10, P.halo + 1); out.lines.push("The gambit lands. Spent " + cost + " Flame" + (cost > 0 ? ", +1 Halo." : ".")); }
      else { P.flame = Math.max(0, P.flame - 1); out.lines.push("−1 Flame."); }
    }
    R.last = out;
  }
  function playAct(v) {
    var P = playState(), st = stats(), parts = v.split(":"), op = parts[0], n = +parts[1] || 0;
    switch (op) {
      case "newfight":
        P.flame = st.flameStart; P.halo = Math.max(st.haloStart, P.halo || 0); P.will = 1; P.round = 1; P.intr = false; P.statuses = []; P.once = {}; P.vigor = 0; break;
      case "endfight":
        P.flame = 0; P.halo = Math.min(5, Math.max(0, P.halo - 2)); P.will = 1; P.round = 0; P.intr = false; P.statuses = []; P.once = {}; P.vigor = 0; break;
      case "turn":  // start of your turn
        if (!P.round) P.round = 1;
        addFlame(st.flameTurn); P.will = Math.min(6, P.will + 1); P.intr = false; break;
      case "round": P.round = Math.max(1, P.round + n); break;
      case "hp": P.hp = Math.max(0, Math.min(maxHpNow(), P.hp + n)); break;
      case "vigor": P.vigor = Math.max(0, Math.min(st.vigor, P.vigor + n)); break;
      case "hit": {  // damage soaks vigor first
        var dmg = Math.max(0, parseInt((root.querySelector("[data-k=playDmg]") || {}).value, 10) || 0);
        var soak = Math.min(P.vigor, dmg); P.vigor -= soak; P.hp = Math.max(0, P.hp - (dmg - soak)); break;
      }
      case "heal": {
        var amt = Math.max(0, parseInt((root.querySelector("[data-k=playDmg]") || {}).value, 10) || 0);
        P.hp = Math.min(maxHpNow(), P.hp + amt); break;
      }
      case "flame": addFlame(n); break;
      case "spend":  // spending Flame lights 1 Halo per action
        if (P.flame <= 0) return;
        P.flame = Math.max(0, P.flame - (n === 99 ? P.flame : n)); P.halo = Math.min(10, P.halo + 1); break;
      case "halo": P.halo = n; break;
      case "rkind": rollState(P).kind = parts[1]; rollState(P).last = null; break;
      case "rnet": rollState(P).net = Math.max(-5, Math.min(5, (rollState(P).net | 0) + n)); break;
      case "roll": doRoll(P, st); break;
      case "rundo": { var R = rollState(P); if (R.undo) { P.flame = R.undo.flame; P.halo = R.undo.halo; R.undo = null; R.last = null; } break; }
      case "signature": if (P.halo >= 6) P.halo = P.halo >= 10 ? 5 : 0; break;
      case "will": P.will = n; break;
      case "willspend": P.will = 1; break;
      case "intr": P.intr = !P.intr; break;
      case "status": flip(P.statuses, parts.slice(1).join(":")); break;
      case "once": var k = parts.slice(1).join(":"); P.once[k] = !P.once[k]; break;
      case "wound": P.wounds = Math.min(4, P.wounds + 1); P.hp = maxHpNow(); P.flame = 0; P.halo = 0; P.statuses = []; break;
      case "unwound": P.wounds = Math.max(0, P.wounds - 1); break;
      case "scar": P.picking = !P.picking; break;
      case "scarpick": P.scar = true; P.picking = false; P.hp = 1; P.scars = scarsCarried().concat(D.scars[n].name); break;
      case "scarclear": P.scars = scarsCarried().filter(function (x) { return x !== D.scars[n].name; }); break;
      case "catchbreath": var q = Math.floor(st.hp / 4), marks = [q, Math.floor(st.hp / 2), Math.floor(st.hp * 3 / 4), st.hp]; // HP climbs a quarter (rules: Recovery)
        P.hp = Math.min(maxHpNow(), P.hp <= q ? marks[1] : marks.filter(function (m) { return m > P.hp; })[0] || st.hp); P.vigor = 0; break;
      case "newsession": P.scar = false; break;
      case "soul": P.soul = Math.max(0, Math.min(Math.floor(st.hp / 2), (P.soul | 0) + n)); P.hp = Math.min(P.hp, maxHpNow()); break;
      case "longrest": P.wounds = Math.max(0, P.wounds - (gaveUp("Sleep") ? 0 : 1)); P.soul = Math.max(0, (P.soul | 0) - S.tier); P.hp = maxHpNow(); P.vigor = 0; P.halo = 0; break;
      case "downtime": P.wounds = 0; P.soul = 0; P.hp = maxHpNow(); P.vigor = 0; P.halo = 0; break;
    }
  }
  function panelPlay() {
    var st = stats(), P = playState(), d = disc(S), tp = turnPlan(), maxNow = maxHpNow();
    function pb(v, label, cls, why) { return '<button type="button" class="kc-pb' + (cls ? " " + cls : "") + '"' + attrs("p", v) + (why ? ' title="' + esc(why) + '"' : "") + ">" + label + "</button>"; }
    var bloodied = P.hp <= st.bloodied && P.hp > 0, down = P.hp <= 0;
    var h = '<div class="kc-play">';
    // Fight bar
    h += '<div class="kc-pbar"><div class="kc-pround">' + (P.round ? "Round <b>" + P.round + "</b>" + pb("round:-1", "−", "sm") + pb("round:1", "+", "sm") : "<span>Not in a fight</span>") + "</div>" +
      (P.round ? pb("turn", "Start my turn <small>+" + st.flameTurn + " Flame" + (st.will !== "—" ? ", Will +1" : "") + ", interrupt back</small>", "primary") + pb("endfight", "End fight <small>Halo cools by 2, to 5 at most</small>", "") : pb("newfight", "Start a fight <small>Flame " + st.flameStart + ", Halo " + Math.max(st.haloStart, P.halo || 0) + "</small>", "primary")) + "</div>";
    // Numbers
    h += '<div class="kc-pstats">' + [["Defense", st.def], ["Guard", st.guard], ["Damage", "+" + st.edge], ["Armor", st.armor]].map(function (x) { return '<div class="kc-tile"><b>' + x[1] + "</b><span>" + x[0] + "</span></div>"; }).join("") + "</div>";
    // Dice roller
    var R = rollState(P), kinds = [["strike", "Strike"], ["gambit", "Gambit"]];
    function num(k, val, lbl, ph) { return '<label class="kc-rfield"><span>' + lbl + '</span><input type="number" inputmode="numeric" min="0" max="99" data-k="roll-' + k + '" value="' + esc(val) + '"' + (ph != null ? ' placeholder="' + esc(ph) + '"' : "") + "></label>"; }
    h += '<section class="kc-pcard kc-roll"><header><h3>Roll</h3><span class="kc-plbl">d20 + boons − curses vs Defense</span></header>' +
      '<div class="kc-prow">' + kinds.map(function (x) { return pb("rkind:" + x[0], x[1], R.kind === x[0] ? "on" : ""); }).join("") + "</div>" +
      '<div class="kc-prow"><span class="kc-plbl">Boons − curses</span>' + pb("rnet:-1", "−", "sm") + '<b class="kc-rnet">' + (R.net > 0 ? "+" : "") + R.net + "</b>" + pb("rnet:1", "+", "sm") +
      '<span class="kc-plbl">Scale, high ground, Prone…</span></div>' +
      '<div class="kc-prow">' + num("def", R.def, "Defense") +
      (R.kind === "strike" ? num("wager", R.wager, "Wager", P.flame) + num("armor", R.armor, "Armor") + '<span class="kc-plbl">Leave the wager empty or wager all ' + P.flame + ' to go all in: Declared, hit +' + S.tier + ' damage, miss loses all Flame.</span>' : "") +
      (R.kind === "gambit" ? num("cost", R.cost, "Cost") : "") +
      pb("roll", "Roll", "primary") + (R.undo ? pb("rundo", "Undo", "sm", "Put Flame and Halo back") : "") + "</div>";
    if (R.last && R.last.error) h += '<div class="kc-rres miss"><p>' + esc(R.last.error) + "</p></div>";
    else if (R.last) {
      var L0 = R.last;
      h += '<div class="kc-rres ' + (L0.hit ? "hit" : "miss") + '"><b>' + L0.total + "</b> vs " + L0.def + ": <b>" + (L0.hit ? "hit" : "miss") + "</b>" +
        '<span class="kc-plbl">d20 ' + L0.d20 + (L0.dice.length ? (L0.net > 0 ? " + best of " : " − best of ") + L0.dice.join(", ") : "") + (L0.total >= 20 && L0.kind === "strike" && L0.hit ? " · crit" : "") + "</span>" +
        "<p>" + esc(L0.lines.join(" ")) + "</p></div>";
    }
    h += "</section>";
    // HP
    var pct = maxNow ? Math.round(100 * P.hp / st.hp) : 0, lock = st.hp ? Math.round(100 * (st.hp - maxNow) / st.hp) : 0;
    h += '<section class="kc-pcard' + (bloodied ? " bloodied" : "") + (down ? " down" : "") + '"><header><h3>HP</h3><span class="kc-pbig">' + P.hp + "<small> / " + maxNow + "</small></span>" +
      (P.vigor ? '<span class="kc-pvig">+' + P.vigor + " vigor</span>" : "") + (bloodied ? '<span class="kc-ptag">Bloodied</span>' : "") + "</header>" +
      '<div class="kc-pmeter"><span style="width:' + pct + '%"></span><i style="width:' + lock + '%"></i></div>' +
      '<div class="kc-prow">' + pb("hp:-5", "−5") + pb("hp:-1", "−1") + pb("hp:1", "+1") + pb("hp:5", "+5") +
      '<label class="kc-pdmg"><input type="number" inputmode="numeric" min="0" max="99" data-k="playDmg" placeholder="0" aria-label="Amount"></label>' + pb("hit", "Hit", "warn", "Vigor soaks it first") + pb("heal", "Heal") + "</div>" +
      '<div class="kc-prow"><span class="kc-plbl">Vigor ' + P.vigor + " / " + st.vigor + "</span>" + pb("vigor:-1", "−1", "sm") + pb("vigor:1", "+1", "sm") + '<span class="kc-plbl">Bloodied at ' + st.bloodied + "</span></div>";
    if (down) h += '<div class="kc-pdown"><b>Defeated.</b> Take a Wound, or (once a session) a Scar to stay up at 1 HP. An ally at Close can rescue you for 1 action and 3 Flame.<div class="kc-prow">' +
      pb("wound", "Take a Wound", "warn") + (P.scar ? "" : pb("scar", P.picking ? "Go back" : "Take a Scar (1 HP)")) + "</div>" + (P.picking && !P.scar ? '<p>Its cost starts with your next fight, and lasts until it clears.</p><div class="kc-pscars">' + D.scars.map(function (s, i) { return scarsCarried().indexOf(s.name) >= 0 ? "" : pb("scarpick:" + i, "<b>" + esc(s.name) + "</b><small>" + esc(s.cost) + "</small>"); }).join("") + "</div>" : "") + "</div>";
    if (scarsCarried().length) h += '<ul class="kc-pscarred">' + D.scars.map(function (s, i) { return scarsCarried().indexOf(s.name) < 0 ? "" : "<li><span><b>Scar: " + esc(s.name) + ".</b> " + esc(s.cost) + " <i>" + esc(s.clear) + "</i></span>" + pb("scarclear:" + i, "Clear", "sm", "When the story clears it, or as the one you clear at a Tier climb") + "</li>"; }).join("") + "</ul>";
    h += '<div class="kc-prow"><span class="kc-plbl">Wounds</span>';
    for (var w = 1; w <= 4; w++) h += '<span class="kc-pbox' + (w <= P.wounds ? " on" : "") + '"></span>';
    h += (P.wounds ? pb("unwound", "Heal a Wound", "sm") : "") + pb("catchbreath", "Heal after a fight", "sm", "HP climbs to the next quarter, or to half if you're at a quarter or lower; Wounds stay") + pb("longrest", "Long rest", "sm", "Full HP, clears one Wound, and Halo goes out") + pb("downtime", "Downtime", "sm", "Between adventures: full HP, clears every Wound, and Halo goes out") + (P.scar ? pb("newsession", "New session", "sm", "Your Scar is ready again") : "") + "</div>" +
      (burnsSoul() || P.soul ? '<div class="kc-prow"><span class="kc-plbl">Aguray Mat has lowered your max HP by ' + (P.soul | 0) + "</span>" + pb("soul:-1", "−1", "sm") + pb("soul:1", "+1", "sm") + pb("soul:5", "+5", "sm") + '<span class="kc-plbl">a long rest brings back ' + S.tier + ", and it can't go below half</span></div>" : "") + "</section>";
    // Flame
    h += '<section class="kc-pcard"><header><h3>Flame</h3><span class="kc-pbig">' + P.flame + "<small> / 10</small></span><span class=\"kc-plbl\">over 10: 2 = 1 Halo</span></header><div class=\"kc-ptrack\">";
    for (var f = 0; f <= 10; f++) h += '<span class="' + (f <= P.flame && f ? "on" : "") + '">' + f + "</span>";
    h += '</div><div class="kc-prow">' + pb("flame:1", "+1 <small>Gather</small>") + pb("flame:2", "+2 <small>Press</small>") + pb("flame:3", "+3 <small>Rush</small>") + pb("flame:-1", "−1 <small>Strike miss</small>") + "</div>" +
      '<div class="kc-prow"><span class="kc-plbl">Spend (+1 Halo)</span>' + [1, 2, 3, 4, 5].map(function (k) { return pb("spend:" + k, String(k), "sm"); }).join("") + pb("spend:99", "All", "sm") + "</div></section>";
    // Halo
    var tell = P.halo >= 10 ? "Golden" : P.halo >= 6 ? "Body-flame" : P.halo >= 3 ? "Halo" : P.halo >= 1 ? "Spark" : "Unlit";
    h += '<section class="kc-pcard"><header><h3>Halo</h3><span class="kc-pbig">' + P.halo + '</span><span class="kc-plbl">' + tell + "</span></header><div class=\"kc-ptrack tap\">";
    for (var hl = 0; hl <= 10; hl++) h += '<button type="button" class="' + (hl <= P.halo && hl ? "on" : "") + (hl === haloAt(d) || hl === 6 || hl === 10 ? " mark" : "") + '"' + attrs("p", "halo:" + hl) + ">" + hl + "</button>";
    h += "</div>";
    if (P.halo >= haloAt(d)) h += feat("Halo " + haloAt(d) + "+" + (d.halo.slot ? " · " + d.halo.slot : ""), d.halo.name, d.halo.text, S.tier >= 3 && d.halo.upgrade ? "Rung 3: " + d.halo.upgrade : "");
    if (P.halo >= 6) h += feat("Signature" + (d.signature.slot ? " · " + d.signature.slot : ""), d.signature.name, d.signature.text) + '<div class="kc-prow">' + pb("signature", "Use Signature (Halo to " + (P.halo >= 10 ? 5 : 0) + ")", "primary") + "</div>";
    else h += '<p class="kc-hint">At 6: ' + esc(d.signature.name) + ", plus your capstone and Tier IV once-a-fight actives. Halo 6+ also means no stealth.</p>";
    h += "</section>";
    // Will
    if (st.will !== "—") {
      h += '<section class="kc-pcard"><header><h3>Will</h3><span class="kc-pbig">' + P.will + '</span><span class="kc-plbl">' + esc(st.will) + " · rises 1 a turn, max 6</span></header><div class=\"kc-ptrack tap six\">";
      for (var wl = 1; wl <= 6; wl++) h += '<button type="button" class="' + (wl <= P.will ? "on" : "") + '"' + attrs("p", "will:" + wl) + ">" + wl + "</button>";
      h += '</div><div class="kc-prow">' + pb("willspend", "Spend it (back to 1)") + "</div></section>";
    }
    // Interrupt and statuses
    h += '<section class="kc-pcard"><header><h3>This turn</h3></header><div class="kc-prow">' + pb("intr", P.intr ? "Interrupt used ✓" : "Interrupt ready", P.intr ? "used" : "ready") + "</div>" +
      '<h4 class="kc-ph4">Statuses on you</h4><div class="kc-pchips">' + (hilted() ? '<span class="kc-pb on" title="' + esc(HILT_SAYS) + '">Poison of the Hilt</span>' : "") + (formTree(S.form) === KIRATA ? '<span class="kc-pb on" title="It breaks if you\'re Dazed, Stunned or lose a clash of wills. Your Ki Rata abilities stop working until the start of your next turn, and you\'re Exposed.">Total Concentration</span>' : "") + STATUSES.map(function (x) { return pb("status:" + x, esc(x), P.statuses.indexOf(x) >= 0 ? "on" : ""); }).join("") + "</div></section>";
    // Techniques, in the order you need them
    function item(it, tick) {
      var key = it.name, done = !!P.once[key];
      return '<details class="kc-pitem' + (done ? " done" : "") + '"><summary>' + (tick ? '<span class="kc-ptick">' + pb("once:" + key, done ? "✓" : "", done ? "on" : "", "Tick when used") + "</span>" : "") + "<b>" + esc(it.name) + "</b>" + slotBadge(it) + needBox(it) +
        (it.sub ? '<span class="kc-card-s">' + esc(it.sub) + "</span>" : "") + "</summary>" + (it.text ? "<p" + kwin(it.sub && it.sub.split(" · ").pop()) + ">" + ruleLines(it.text) + "</p>" : "") + "</details>";
    }
    function grp(title, hint, list) {
      if (!list.length) return "";
      return '<h4 class="kc-ph4">' + esc(title) + (hint ? " <span>" + esc(hint) + "</span>" : "") + "</h4>" + list.map(function (it) { return item(it, it.once); }).join("");
    }
    h += '<section class="kc-pcard kc-ptech"><header><h3>Your techniques</h3><span class="kc-plbl">tap a name for its text · tick once-a-fight ones when used</span></header>';
    h += grp("At the start of a fight", "", tp.opening) + grp("Each turn", "Press, then Strike, a gambit or one of these", tp.actions) +
      grp("On other turns", "one interrupt a round", tp.watch) + grp("When bloodied", "", tp.bloodied) + grp("Always on", "nothing to decide", tp.always);
    h += "</section>";
    h += '<details class="kc-pitem kc-pref"><summary><b>Quick rules</b></summary><ul class="kc-pref-l">' +
      "<li><b>Turn:</b> +" + st.flameTurn + " Flame, then 1 move and 2 actions. One Press and one Strike a turn; a gambit takes the Strike's place, or for Feint the Press's. One interrupt a round.</li>" +
      "<li><b>Press:</b> no roll. +2 Flame, and the foe's Guard −1.</li>" +
      "<li><b>Strike:</b> wager Flame ≥ Guard. Hit: 1d6 for every 3 Flame wagered, +1 for each left over, + damage bonus (" + st.edge + ") − Armor; crit 20+ adds +" + S.tier + ". Miss: −1 Flame.</li>" +
      "<li><b>All in:</b> wager all your Flame and the Strike is Declared: hit +" + S.tier + " damage, miss loses all Flame.</li>" +
      "<li><b>Gambits:</b> " + esc(gambitLine(st)) + ", plus any in your loadout.</li></ul></details>";
    return h + "</div>";
  }

  // ------------------------------------------------------------ the sheet
  function L(v) { return '<span class="line">' + esc(v) + "</span>"; }
  function F(w, v, lbl) { return '<div class="f w' + w + '">' + L(v) + '<span class="lbl">' + esc(lbl) + "</span></div>"; }
  function boxes(n, filled) { var s = ""; for (var i = 0; i < n; i++) s += '<span class="box' + (i < (filled || 0) ? " x" : "") + '"></span>'; return s; }

  function sheetHTML() {
    var st = stats(), o = origin(S), p = path(S), d = disc(S), x = xp();
    var originLbl = S.origin + (o.species ? " (" + speciesName() + ")" : "");
    var w = S.weapon, weaponTxt = (w.name || w.size + " weapon") + " · " + w.size + (w.ranged ? " ranged" : "") + (w.tags.length ? " · " + w.tags.join(", ") : "") + (w.kinds && w.kinds.length ? " · " + w.kinds.join(", ") : "") + (w.relic ? " · relic" : "") + (handText() ? " · other hand: " + handText() : "");
    var armourTxt = S.armour + " armour" + (S.armourTag ? " · " + S.armourTag : "") + (S.relicArmour ? " (relic)" : "") + (S.relicName ? " · " + S.relicName : "");
    var relicTxt = ownedRelicPowers().map(function (p) { return p.name + " (" + ROMAN[p.tier] + ")"; }).join(", ");
    var h = '<section class="page"><header class="sheet-head"><div class="title">Kill Six Billion Demons</div><div class="subtitle">Character sheet · draft rules</div></header>';
    h += '<div class="row">' + F(3, S.name, "Name") + F(2, S.player, "Player") + F(1, ROMAN[S.tier] + " · " + TIER_NAMES[S.tier], "Tier (I–V)") + "</div>";
    h += '<div class="row">' + F(2, originLbl, "Origin") + F(2, S.path, "Path") + F(2, S.discipline, "Discipline") + "</div>";
    h += '<div class="row">' + F(7, S.lineage, "Lineage (X ten Y)") + "</div>";
    h += "<h3>Combat</h3>";
    h += '<div class="row">' + F(4, weaponTxt, "Weapon (size · tags)") + F(3, armourTxt, "Armour · relic") + "</div>";
    function stat(v, l, sub) { return '<div class="stat"><span class="val">' + esc(v) + '</span><span class="lbl">' + esc(l) + '</span><span class="sub">' + esc(sub) + "</span></div>"; }
    h += '<div class="stats">' + stat(st.def, "Defense", (st.hit ? "+" + st.hit + " to hit · " : "") + "Path" + (handNow().k === "shield" ? " + shield" : "")) + stat(st.guard, "Guard", "2 + Tier" + (S.path === "Breath" ? " + 1" : "")) + stat("+" + st.edge, "Damage", "Tier + weapon" + (S.path === "Edge" ? " + Tier" : "")) +
      stat(st.armor, "Armor", "Path + armour + techniques") + stat(st.hp, "Max HP", "Path + 4 × Tier") + stat(st.bloodied, "Bloodied", "half HP") + stat(st.vigor, "Vigor max", "¼ HP") + stat(st.will, "Will", S.path === "Art" ? "rises 1 a turn" : st.will === "—" ? "no Art" : "Art opened") + "</div>";
    h += '<div class="two"><div class="panel"><h4>Health</h4><div class="row">' + F(1, st.hp, "Current HP") + F(1, "", "Vigor") + "</div>";
    h += '<div class="lr"><span class="k">Wounds</span>' + boxes(4) + '<span class="hint">each locks ¼ HP (' + Math.floor(st.hp / 4) + ") · 4 = out of the story</span></div>";
    h += '<div class="lr"><span class="k">Scar</span>' + boxes(1) + '<span class="hint">once a session: stay at 1 HP, and choose a cost that lasts until it clears</span></div>';
    h += '<div class="lr"><span class="k">Interrupt</span>' + boxes(1) + '<span class="hint">one a round, back at the start of your turn</span></div>';
    h += '<h4>Scars carried</h4><span class="wl"></span><span class="wl"></span></div>';
    h += '<div class="panel"><h4>Statuses</h4><div class="chips">';
    ["Bleeding", "Blinded", "Concealed", "Dazed", "Disarmed", "Exposed", "Hatred of", "Immobile", "Overextended", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned", "Vulnerable", "Weakened"].forEach(function (c) { h += '<span class="chip"><span class="box"></span>' + c + "</span>"; });
    if (hilted()) h += '<span class="chip">Poison of the Hilt (always)</span>';
    h += '</div><h4>Turn</h4><ul class="ref"><li>Start: <b>+' + st.flameTurn + " Flame</b>. Then 1 move + 2 actions.</li>" +
      "<li><b>Press</b> (1 action), no roll: +2 Flame, foe's Guard −1.</li>" +
      "<li><b>Strike</b> (1 action): wager Flame ≥ Guard. Hit: 1d6 per 3 Flame, +1 per Flame left over, + damage bonus (" + st.edge + ") − Armor. Crit 20+: +" + S.tier + ". Miss: −1 Flame.</li>" +
      "<li>Spend Flame on anything: <b>+1 Halo</b>. Flame over 10: 2 = 1 Halo.</li>" +
      "<li>Wager <b>all</b> your Flame: Declared, hit +" + S.tier + " damage, miss lose all Flame.</li>" +
      "<li><b>Hold back</b> (Action): Guard Up +2 Defense · Ready · Gather +1 Flame · Hide (in concealment) · Aim (and your move) +1 boon on a ranged Strike at Short+.</li>" +
      "<li><b>Clash</b> (interrupt) a Strike at you: wager Flame against theirs, no roll. The higher wager wins. Tie: cancelled. Win: counter for margin (rolled as Flame) + damage bonus − Armor.</li></ul></div></div>";
    h += '<h4>Flame <span class="hint">starts at ' + st.flameStart + (st.flameSkip ? " (too many relics: no Flame on your first turn)" : "") + " · cap 10 · lost after the fight</span></h4><div class=\"track\">";
    for (var i = 0; i <= 10; i++) h += '<div class="tc' + (i === st.flameStart ? " start" : "") + '"><span class="num">' + i + '</span><span class="box"></span></div>';
    h += '</div><h4>Halo <span class="hint">' + (st.haloStart ? "starts at " + st.haloStart + " (" + st.haloFrom + ") · " : "") + "3+: " + esc(d.halo.name) + " · 6+: capstone and Tier IV once-a-fight powers; " + esc(d.signature.name) + ", then drop to 0 (from 10: to 5)</span></h4><div class=\"track\">";
    var tl = { 0: "Unlit", 1: "Spark", 3: "Halo", 6: "Body-flame", 10: "Golden" };
    for (i = 0; i <= 10; i++) h += '<div class="tc' + (i === st.haloStart && st.haloStart ? " start" : "") + '"><span class="num">' + i + '</span><span class="box"></span>' + (tl[i] ? '<span class="tl">' + tl[i] + "</span>" : "") + "</div>";
    h += '</div><h3>Stances <span class="hint">you bring them all, with no loadout slot · one at a time · changing takes an action</span></h3><div class="row">' +
      F(3, S.form ? formInfo(S.form).name + " (" + formLabel(S.form) + ")" : "", "You start in") + F(3, formOptions().filter(function (f) { return f !== S.form; }).map(function (f) { return formInfo(f).name; }).join(" · "), "Others you know") + "</div>";
    h += '<h3>Loadout <span class="hint">chosen between fights</span></h3><div class="loadout">';
    var cands = loadoutCandidates();
    for (i = 0; i < LOADOUT_MAX; i++) {
      var id = S.loadout[i], c = id && cands.filter(function (q) { return q.id === id; })[0];
      h += '<div class="slot"><span class="n">' + (i + 1) + "</span>" + L(c ? c.name : "") + '<span class="src">' + esc(c ? c.type + (c.slot ? " · " + c.slot : "") + (c.weapon ? " · " + c.weapon.join(" or ") : "") + " · " + c.src : "tree / Discipline") + "</span></div>";
    }
    h += '</div><div class="row">' + F(6, d.signature.name, "Signature") + "</div>";
    h += '<div class="gambits"><b>Range bands:</b> Close · Short · Medium · Long · Extreme. Free move = 1 band · Sprint (Action) +1 band · leaving Close with a foe takes an Action and your free move · push/pull = 1 band, into a hazard 2 damage · cover adds Defense against attacks from Short or further, and stops Presses from there.<br><b>Turn slots:</b> Strike and Press (1 action each, one of each a turn; a gambit is a Strike, a Feint is a Press) · Action · Move (your free move) · Interrupt (one a round) · Free.<br><b>Gambits:</b> ' + esc(gambitLine(st)) + ', plus any in your loadout.</div></section>';

    // Page 2: your turn
    var tp = turnPlan();
    function tgrp(title, hint, list, ticks) {
      if (!list.length) return "";
      return "<h4>" + esc(title) + (hint ? ' <span class="hint">' + esc(hint) + "</span>" : "") + "</h4>" + list.map(function (it) {
        return '<div class="rc">' + (ticks ? '<span class="box"></span> ' : "") + "<b>" + esc(it.name) + "</b>" + (it.slot ? ' <span class="sl">' + esc(it.slot) + "</span>" : "") + (it.weapon ? ' <span class="sl">' + esc(it.weapon.join(" or ")) + "</span>" : "") + (it.sub ? ' <span class="rs">' + esc(it.sub) + "</span>" : "") + (it.text ? " " + esc(short(it.text, coreItem(it) ? 400 : 220)) : "") + "</div>";
      }).join("");
    }
    h += '<section class="page ref-page turn-page"><header class="sheet-head small"><div class="title">Your turn</div><div class="subtitle">what this build does, in the order you need it</div></header><div class="cols">';
    h += tgrp("1. At the start of a fight", "", tp.opening, false);
    h += tgrp("2. Each turn", "+" + st.flameTurn + " Flame, then 1 move and 2 actions: Press, then Strike or a gambit, or one of these", tp.actions, false);
    h += tgrp("3. On other turns", "one interrupt a round", tp.watch, false);
    h += tgrp("4. Once a fight", "tick when used, clear after the fight · capstones and Tier IV need Halo 6", tp.once.map(function (it) { return it.ref ? { name: it.name, sub: "see above", text: "" } : it; }), true);
    h += tgrp("When bloodied (" + st.bloodied + " HP or less)", "", tp.bloodied, false);
    h += tgrp("Always on", "these just apply: nothing to decide", tp.always, false);
    h += "</div></section>";

    // Page 3: build
    h += '<section class="page"><header class="sheet-head small"><div class="title">Build</div><div class="subtitle">' + esc(S.name || "Origin · Discipline · Martial") + "</div></header>";
    h += '<div class="two"><div class="panel"><h4>Origin</h4>';
    if (o.species && S.people === OWN && S.species.job.trim()) h += F(6, S.species.job, "What Koss made them for");
    h += F(6, originLbl, "Born as") + "</div>";
    h += '<div class="panel"><h4>Discipline ladder</h4><div class="ladder">';
    var rungs = [["I", "Core trait", d.core.name], ["II", d.core.upgrade ? "Trait upgrade" : "Ability", d.core.upgrade ? d.core.name + "+" : ""], ["III", d.halo.upgrade ? "Halo upgrade" : "Ability", d.halo.upgrade ? d.halo.name + "+" : ""], ["IV", "Mastery", S.mastery], ["V", "Ability", ""]];
    rungs.forEach(function (r, i) {
      h += '<div class="rung"><span class="box' + (S.tier > i ? " x" : "") + '"></span><b>' + r[0] + "</b> " + r[1] + " " + L(S.tier > i ? r[2] : "") + "</div>";
    });
    h += "</div>" + F(6, d.halo.name, "Halo active effect (" + haloAt(d) + "+)") + "</div></div>";
    h += '<h4>Discipline abilities <span class="hint">' + freeAbilities() + " free at Tier " + ROMAN[S.tier] + ", more for 3 XP each · talents " + TALENT_COST + " XP each</span></h4>";
    h += '<div class="abil"><div class="ah">Ability</div><div class="ah">Talents</div><div class="ah">Notes</div>';
    var tk = takenAbilities();
    for (i = 0; i < Math.max(5, tk.length); i++) {
      var a = tk[i], m = a && S.abilities[a.name];
      h += '<div class="ac">' + L(a ? a.name + " (" + a.type + (slotOf(a) ? " · " + slotOf(a) : "") + ")" : "") + '</div><div class="ac">' + L(a ? (m.talents.length > 1 ? "Both" : m.talents.length ? a.talents[m.talents[0]] : "") : "") + '</div><div class="ac">' + L(a && hasMastery(a.name) ? "Mastery: " + masteryText(a) : "") + "</div>";
    }
    h += "</div>";
    h += '<h3>Trees and XP <span class="hint">node Tier + 2 XP, keystone +2 · relic power Tier + 2 · action dot ' + ACTION_COST + " · specialty " + SPEC_COST + " · talent " + TALENT_COST + " · mastery " + MASTERY_COST + " (Tier V) · Merit dot " + MERIT_COST + ' XP · Attribute dot ' + ATTR_COST + ' x the new dot · Tier N node needs Tier N · climb at a GM milestone (usually around ' + D.xp.thresholds.slice(1).join(" / ") + " XP earned)</span></h3>";
    h += '<div class="row">' + F(1, x.budget, "XP earned") + F(1, x.spent, "XP spent") + F(1, x.budget - x.spent, "Unspent") + F(4, "", "Manuals / teachers") + "</div>";
    var shown = Object.keys(S.nodes).filter(function (t) { return t !== MEET.name; }).sort(function (a, b) { return isSide(a) - isSide(b) || S.nodes[b].length - S.nodes[a].length; }).slice(0, 2);
    if (S.form && shown.indexOf(formTree(S.form)) < 0 && shown.length) shown[shown.length - 1] = formTree(S.form);
    h += '<div class="two">' + sheetTree(shown[0], "Main tree (style)") + (artOpen() ? sheetArt() : sheetTree(shown[1], "Second tree")) + "</div>";
    h += '<h3>Attributes <span class="hint">roll a die for each dot outside a fight · a perk at 3 dots, another at 5 from Tier III</span></h3><div class="attrs">';
    D.attributes.forEach(function (at) {
      h += '<div class="attr"><span class="an">' + esc(at.name) + "</span>";
      for (var j = 1; j <= ATTR_TOP; j++) h += '<span class="dot' + (j <= attr(at.name) ? " x" : "") + '"></span>';
      h += '<span class="ae">' + at.perks.filter(function (p) { return perkOn(p, at); }).map(function (p) { return "<b>" + esc(p.name) + "</b>"; }).join(" · ") + "</span></div>";
    });
    h += "</div>";
    h += '<div class="two"><div class="panel"><h4>Actions <span class="hint">roll action + Attribute dice · 6 success · 5 with a cost · 1–4 it goes wrong</span></h4><div class="acts">';
    D.actions.forEach(function (ac) {
      h += '<div class="act"><span class="an">' + esc(ac.name) + "</span>";
      for (var j = 1; j <= ACTION_TOP; j++) h += '<span class="dot' + (j <= (S.actions[ac.name] || 0) ? " x" : "") + '"></span>';
      h += "</div>";
    });
    h += '</div><h4>Ideals <span class="hint">acted on one: 1 XP · two or more: 2 XP</span></h4>';
    S.ideals.forEach(function (t) { h += '<div class="lr">' + L(t) + "</div>"; });
    h += '<h4>Burdens <span class="hint">−1 die on two actions each · clear one each downtime</span></h4>';
    for (i = 0; i < BURDEN_MAX; i++) { var bd = S.burdens[i]; h += '<div class="lr">' + L(bd ? bd.t + (bd.on[0] || bd.on[1] ? " (" + bd.on.filter(Boolean).join(", ") + ")" : "") : "") + "</div>"; }
    h += '</div><div class="panel"><h4>Merits</h4>';
    var ms = D.merits.filter(function (mm) { return +(S.merits[mm] || 0) > 0; });
    h += '<p class="fill">' + esc(ms.map(function (mm) { return mm + " " + S.merits[mm]; }).join(", ")) + "</p>";
    if (S.meritNotes) h += '<p class="fill small">' + esc(S.meritNotes) + "</p>"; else h += '<span class="wl"></span>';
    if (artifactRating() >= 2) h += '<h4>Relic powers <span class="hint">Tier + 2 XP · one a session</span></h4><p class="fill small">' + esc((S.relicName || (relicSample() ? relicSample().name : "")) + (relicMaterial() ? " (" + relicMaterial().name + ")" : "") + (relicTxt ? ": " + relicTxt : "")) + "</p>";
    if (artifactRating() === 1 && S.relicName) h += '<h4>Wonder</h4><p class="fill small">' + esc(S.relicName + (wonder() ? ": " + wonder().text + ". The catch: " + wonder().catch + "." : "")) + "</p>";
    h += '<h4>Specialties <span class="hint">+1 die</span></h4>';
    var spx = S.specialties.filter(function (q) { return q.t.trim(); });
    if (spx.length) h += '<p class="fill">' + esc(spx.map(function (q) { return q.a + ": " + q.t; }).join(" · ")) + "</p>"; else h += '<span class="wl"></span>';
    h += '<h4>Debt <span class="hint">limit ' + st.debt + "</span></h4><div class=\"lr\">" + boxes(st.debt) + '<span class="hint">owed to:</span></div><span class="wl"></span>';
    h += '<h4>Key <span class="hint">rank = Tier</span></h4><div class="row">' + F(3, st.keyRank ? S.key.name + " (rank " + ROMAN[st.keyRank] + ")" : "", "Key") + F(1, st.keyRank ? S.key.voices : "", "Voices") + F(3, st.keyRank ? S.key.domain : "", "Domain") + "</div>";
    h += "</div></div></section>";

    // Page 4: what everything does
    h += '<section class="page ref-page"><header class="sheet-head small"><div class="title">Techniques</div><div class="subtitle">what your choices do</div></header>';
    if (S.portrait || S.appearance || S.background) {
      h += '<div class="look">' + (S.portrait ? '<img src="' + esc(S.portrait) + '" alt="">' : "") + '<div><div class="look-name">' + esc(S.name || "Unnamed") + "</div>" +
        (S.appearance ? '<p class="look-app">' + esc(S.appearance) + "</p>" : "") + (S.background ? '<p class="look-bg">' + esc(S.background) + "</p>" : "") + "</div></div>";
    }
    h += '<div class="cols">';
    function card(title, sub, text, slot, weapon) { return '<div class="rc"><b>' + esc(title) + "</b>" + (slot ? ' <span class="sl">' + esc(slot) + "</span>" : "") + (weapon ? ' <span class="sl">' + esc(weapon.join(" or ")) + "</span>" : "") + (sub ? ' <span class="rs">' + esc(sub) + "</span>" : "") + " " + esc(text) + "</div>"; }
    h += "<h4>Origin: " + esc(originLbl) + "</h4>";
    h += '<div class="rc">' + esc(!o.species ? o.blurb : S.people !== OWN ? speciesNow().text : S.species.job.trim() ? "Made for: " + S.species.job : o.blurb) + "</div>";
    o.extras.filter(function (e) { return !/foe template/i.test(e.name); }).forEach(function (e) { h += card(e.name, "", e.text); });
    h += "<h4>" + esc(S.path) + " · " + esc(d.name) + "</h4>";
    h += card(p.mechanic, "Path", p.mechanicText);
    if (d.rider) h += card(d.rider.name, "", d.rider.text);
    h += card(d.core.name, "Core trait", d.core.text + (S.tier >= 2 && d.core.upgrade ? " Rung 2: " + d.core.upgrade : ""), d.core.slot);
    d.extras.forEach(function (e) { h += card(e.name, "", e.text); });
    h += card(d.halo.name, "Halo active " + haloAt(d) + "+", d.halo.text + (S.tier >= 3 && d.halo.upgrade ? " Rung 3: " + d.halo.upgrade : ""), d.halo.slot);
    h += card(d.signature.name, "Signature", d.signature.text, d.signature.slot);
    tk.forEach(function (a) {
      var m = S.abilities[a.name];
      h += card(a.name, a.type + (a.cost ? ", " + a.cost + " Flame" : ""), a.text + talentText(a, m) + (hasMastery(a.name) ? " Mastery: " + masteryText(a) + "." : ""), slotOf(a));
    });
    Object.keys(S.nodes).forEach(function (t) {
      var tr = tree(t);
      h += "<h4>" + esc(t) + (formTree(S.form) === t ? " (current Form" + (formStance(S.form) ? ": " + formStance(S.form) : "") + ")" : "") + "</h4>";
      S.nodes[t].slice().sort(nodeOrder(t)).forEach(function (id) {
        var n = nodeInfo(t, id);
        h += card(n.name, n.type + (n.upgradesName ? " of " + n.upgradesName : "") + (n.cost ? ", " + n.cost + (n.costPlus ? "+" : "") + " Flame" : "") + (n.branch ? " · " + n.branch : ""), n.text, slotOf(n), n.weapon);
      });
    });
    if (clanNow()) h += "<h4>" + esc(clanNow().name) + " clan</h4>" + card(clanNow().title, "Obsession, in Clan Initiate", clanSteps(clanNow()).join(" "));
    var lost = gaveList();
    if (lost.length) h += "<h4>What the Purities cost you</h4>" + lost.map(function (l) { return card(l[0], "Given up", l[1]); }).join("");
    if (artOpen() && knownWords().length) {
      h += "<h4>Words of the Art" + (artForm(S.form) ? " (current Form: " + esc(artForm(S.form).name) + ")" : "") + "</h4>";
      if (S.implement) h += card(S.implement, "Implement", byName(A.implements, S.implement).text + " Without it you can't spend your Will, and your attacks with the Art take a curse.");
      roadList().forEach(function (q) { h += card(q[1].name, "Where your " + q[0] + " Art comes from", q[1].text); });
      artColours().forEach(function (c) { var f = artFormOf(c); h += card(f.name, c + " Form", f.text, f.slot); });
      knownWords().forEach(function (w) {
        var v = verb(w), sb = subject(w);
        if (power(w)) return; // it's among the spells
        var txt = v ? v.text : "Known: " + sb.known;
        if (isDeep(w)) txt += " Deepened: " + (v ? v.deep : sb.deep);
        h += card(w, v ? "Verb, " + v.type + (v.cost ? " " + v.cost + " Flame" : "") : sb.colour + " subject", txt, v && v.slot);
      });
      spells().forEach(function (sp) { h += card(sp.name, madeOf(sp) + " · " + sp.type, spellText(sp), slotOf(sp)); });
      artActives().forEach(function (x) { h += card(x.name, artSub(x) + " · " + x.type + (x.cost ? ", " + x.cost + " Flame" : ""), artText(x) + (x.mark ? " " + x.mark : ""), slotOf(x)); });
      S.workings.forEach(function (n) { var wk = working(n); if (wk) h += card(wk.name, wk.circle + " working · " + wk.time + " · " + wk.roll, wk.text + " Price: " + wk.price); });
    }
    if (S.weapon.tags.length || handNow().k === "weapon" && S.hand.tags.length) {
      h += "<h4>Gear</h4>";
      S.weapon.tags.forEach(function (t) { var g = byName(D.equipment.tags, t); h += card(t, "Tag", g.text); });
      if (handNow().k === "weapon") S.hand.tags.forEach(function (t) { if (!mainTag(t)) h += card(t, "Tag, other hand", byName(D.equipment.tags, t).text); });
    }
    if (S.lineageNode) h += card(S.lineageNode, "Lineage node", S.lineage);
    if (S.notes) h += "<h4>Notes</h4><p>" + esc(S.notes) + "</p>";
    h += "</div></section>";
    return h;
  }

  function nodeOrder(t) {
    return function (a, b) {
      function k(id) { if (id === "root") return -1; if (id === "cap") return 999; var n = nodeOf(t, id); return n ? n.tier * 10 + n.branch : 998; }
      return k(a) - k(b);
    };
  }

  function sheetTree(t, label) {
    // Tier rows by branch columns; each cell lists the nodes owned there
    // (a blank line if none), so the printed sheet works for any build.
    var h = '<div class="tree"><div class="tree-head">' + L(t || "") + '<span class="lbl">' + esc(label) + "</span></div>";
    var tr = t && tree(t);
    function cell(b, i) {
      var own = tr ? tr.nodes.filter(function (n) { return n.branch === b && n.tier === i && has(t, n.name); }) : [];
      if (!own.length) return '<div class="node node2"><span class="box"></span><span class="line"></span></div>';
      return '<div class="node node2 own">' + own.map(function (n) {
        return '<span class="box x"></span><span class="line nm">' + esc(n.name) + (n.keystone ? " ◆" : "") + "</span>";
      }).join("") + "</div>";
    }
    h += '<div class="tree-form"><span class="box' + (tr && has(t, "root") ? " x" : "") + '"></span> ' + (tr && isSide(t) ? "Practice" : "Form") + ' <span class="line grow">' + esc(tr ? tr.form.name : "") + "</span></div>";
    var nb = tr ? tr.branches.length : 3;
    h += '<div class="tree-grid b' + nb + '"><div></div>';
    for (var b = 0; b < nb; b++) h += '<div class="th">' + esc(tr ? tr.branches[b].name : "Branch " + (b + 1)) + "</div>";
    for (var i = 1; i <= 4; i++) {
      h += '<div class="tier">' + ROMAN[i] + "</div>";
      for (b = 0; b < nb; b++) h += cell(b, i);
    }
    h += "</div>";
    h += '<div class="tree-form"><span class="box' + (tr && has(t, "cap") ? " x" : "") + '"></span> Capstone (Tier V) <span class="line grow">' + esc(tr ? tr.capstone.name : "") + "</span></div></div>";
    return h;
  }

  // ------------------------------------------------------------ render
  var stepper, aside, panel, sheet;
  function shell() {
    root.innerHTML = '<div class="kc-ui"><div class="kc-bars"></div><nav class="kc-steps" aria-label="Steps"></nav><div class="kc-body"><div class="kc-main"><div class="kc-panel"></div><div class="kc-nav"></div></div>' +
      '<aside class="kc-aside" aria-live="polite"></aside></div></div><div class="ksbd-sheet kc-sheet"></div>';
    stepper = root.querySelector(".kc-steps"); aside = root.querySelector(".kc-aside"); panel = root.querySelector(".kc-panel"); sheet = root.querySelector(".kc-sheet");
    if (APP && window.KSBDLook) LOOK = window.KSBDLook({
      get S() { return S; }, D: D, root: root, get arena() { return !!ARENA && !making; }, lesson: LESSON, roman: ROMAN, tiers: TIER_NAMES, render: function () { render(); },
      esc: esc, attrs: attrs, blocked: blocked, dim: dim, lockMark: lockMark, typeBadge: typeBadge, slotBadge: slotBadge,
      path: function () { return path(S); }, disc: function () { return disc(S); }, discsFor: discsFor, pathBlock: pathBlock, lockedWhy: lockedWhy, haloAt: haloAt,
      free: freeAbilities, taken: takenAbilities, abilityBlock: abilityBlock, abilityRules: abilityRules, abilityExtras: abilityExtras, xpLeft: xpLeft, arenaSpend: function () { arenaSpend(); render(); }
    });
  }

  function renderSteps() {
    var cur = stepIndex();
    stepper.innerHTML = STEPS.map(function (s, i) {
      var done = s.id !== "sheet" && stepDone(s.id);
      return '<button type="button" class="kc-step' + (i === cur ? " on" : "") + (done ? " done" : "") + '"' + attrs("tab", s.id) + (i === cur ? ' aria-current="step"' : "") + ' title="' + esc(s.label) + '"' +
        '><span class="kc-step-n">' + (done ? "✓" : i + 1) + '</span><span class="kc-step-l">' + esc(s.label) + "</span></button>";
    }).join("");
  }

  function renderAside() {
    var x = xp(), st = runStats(), d = disc(S);
    var pct = x.budget ? Math.min(100, Math.round(100 * x.spent / x.budget)) : 0;
    function tile(v, l, n) { return '<div class="kc-tile" title="' + esc(n || "") + '"><b>' + esc(v) + "</b><span>" + esc(l) + "</span></div>"; }
    var h = '<div class="kc-id"><div class="kc-tierbadge"><b>' + ROMAN[S.tier] + "</b><span>" + TIER_NAMES[S.tier] + '</span></div><div><div class="kc-cname">' + esc(S.name || "Unnamed") + '</div><div class="kc-card-s">' +
      esc(S.origin + (origin(S).species ? " · " + speciesName() : "")) + " · " + esc(S.path) + " · " + esc(d.name) + "</div></div></div>";
    h += '<div class="kc-tiles">' + tile(st.hp, "HP", st.notes.hp) + tile(st.def, "Defense", st.notes.def) + tile(st.guard, "Guard", st.notes.guard) + tile("+" + st.edge, "Damage", st.notes.edge) +
      tile(st.armor, "Armor", st.notes.armor) + tile(st.vigor, "Vigor", st.notes.vigor) + tile(st.flameStart, "Flame at start", st.notes.flame) + tile(st.will, "Will") + "</div>";
    h += '<div class="kc-xpbox"><div class="kc-xprow"><span>XP spent</span><b class="' + (x.spent > x.budget ? "kc-over" : "") + '">' + x.spent + " / " + x.budget + "</b></div>" +
      '<div class="kc-meter' + (x.spent > x.budget ? " over" : "") + '"><span style="width:' + pct + '%"></span></div>' +
      (ARENA ? "" : '<label class="kc-xprow kc-small"><span>XP earned</span><input type="number" min="0" data-k="xpEarned" value="' + (S.xpEarned == null ? "" : esc(S.xpEarned)) + '" placeholder="' + defaultXp() + '"></label>') + "</div>";
    if (!S.adv && !making) h += '<button type="button" class="kc-btn kc-small"' + attrs("advstart") + ' title="Add XP and buy upgrades for this character, keeping what it already has">Level up this character</button>';
    if (!ARENA) h += '<div class="kc-gm">' + toggle(S.override, "override", null, "GM override") + '<span class="kc-hint">' + (S.override ? "Rules limits are off: XP, free picks and caps." : "Lets the GM break XP and pick limits.") + "</span></div>";
    if (!making) h += todoList(); // the bar on top says what's missing
    aside.innerHTML = LOOK.aside ? LOOK.aside(h) : h;
  }

  function todoList() {
    var w = checks(), h = "";
    if (w.length) {
      h += '<div class="kc-todo"><div class="kc-todo-h">' + (w.some(function (q) { return q[0] !== "todo"; }) ? "Check" : "Still to do") + "</div><ul>";
      w.slice(0, 8).forEach(function (q) { h += '<li class="kc-' + q[0] + '">' + esc(q[1]) + "</li>"; });
      if (w.length > 8) h += '<li class="kc-todo">…and ' + (w.length - 8) + " more</li>";
      h += "</ul></div>";
    } else h += '<div class="kc-todo kc-allset">' + (ARENA ? "Nothing left to do." : "Ready to print.") + "</div>";
    return h;
  }

  function renderNav() {
    var i = stepIndex(), prev = STEPS[i - 1], next = STEPS[i + 1];
    root.querySelector(".kc-nav").innerHTML = (prev ? '<button type="button" class="kc-btn"' + attrs("tab", prev.id) + ">← " + esc(prev.label) + "</button>" : "<span></span>") +
      (next ? '<button type="button" class="kc-btn primary"' + attrs("tab", next.id) + ">" + esc(next.label) + " →</button>" : "");
  }

  function renderPanel() {
    var fn = { origin: panelOrigin, discipline: panelDiscipline, attributes: panelAttributes, trees: panelTrees, art: panelArt, life: panelLife, gear: panelGear, loadout: panelLoadout, sheet: panelSheet, play: panelPlay }[S.tab] || panelOrigin;
    var s = STEPS[stepIndex()];
    var list = panel.querySelector(".kc-tlist"), listTop = list ? list.scrollTop : 0, spot = mapSpot();
    panel.innerHTML = '<header class="kc-phead"><h2>' + esc(s.label) + "</h2><p>" + esc(s.hint) + "</p></header>" + fn();
    if (listTop && (list = panel.querySelector(".kc-tlist"))) list.scrollTop = listTop;
    root.querySelector(".kc-bars").innerHTML = incomingBar() + giftBar() + advBar();
    sheet.innerHTML = sheetHTML();
    root.classList.toggle("kc-on-sheet", S.tab === "sheet");
    root.classList.toggle("kc-wide", S.tab === "trees" || S.tab === "art" && artOpen());
    root.classList.toggle("kc-playing", S.tab === "play");
    fitMaps(spot);
    if (S.tab === "art") showFinder();
  }

  function render() { normalize(); recheck(); save(); renderSteps(); renderAside(); renderPanel(); renderNav(); markNew(); if (LOOK.after) LOOK.after(); if (LESSON.after) LESSON.after(true); }
  function soft() { recheck(); save(); renderSteps(); renderAside(); sheet.innerHTML = sheetHTML(); markNew(); if (LOOK.after) LOOK.after(); if (LESSON.after) LESSON.after(false); }
  function sheetOnly() { save(); sheet.innerHTML = sheetHTML(); }

  // ------------------------------------------------------------ events
  function flip(list, v, max) {
    var i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1); else if (max == null || list.length < max) list.push(v);
  }

  // the wheel's pieces are drawn, so Enter and Space need telling that they're buttons
  root.addEventListener("keydown", function (e) {
    var el = e.target, v = el.getAttribute && el.getAttribute("data-v");
    if (!/^(Enter| )$/.test(e.key) || !el.closest || !el.closest(".kc-wheel")) return;
    e.preventDefault(); el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    Array.prototype.forEach.call(root.querySelectorAll(".kc-wheel [data-v]"), function (x) { if (x.getAttribute("data-v") === v) x.focus({ preventScroll: true }); });
  });
  root.addEventListener("click", function (e) {
    var el = e.target.closest("button[data-act], path[data-act]");
    if (!el || el.disabled) return;
    if (el.getAttribute("aria-disabled") === "true") { flash(el, el.getAttribute("data-why") || el.getAttribute("title") || "Not available."); return; }
    var a = el.getAttribute("data-act"), v = el.getAttribute("data-v");
    switch (a) {
      case "tab": S.tab = v; if (v === "art") S.artNote = S.artRefund = false; break;
      case "p": playAct(v); break;
      case "tier": if (S.adv && !S.override) { flash(el, "In level-up mode, use Climb to Tier in the bar above."); return; } S.tier = +v; break;
      case "template": applyTemplate(TEMPLATES[+v]); break;
      case "random": {
        // rolling again replaces a roll nobody has touched; anyone else keeps their entry in play mode's list
        var again = rolled && rolled === asRolled() ? S.pid : "";
        randomCharacter(); S.pid = again; render(); rolled = asRolled(); break;
      }
      case "noportrait": S.portrait = ""; break;
      case "icon": setIcon(v || ""); return;
      case "iconport": cutIcon(S.portrait); return;
      case "model": pickModel(v); return;
      case "arenaspend": arenaSpend(); break;
      case "arenadone": ARENA.close(); return;
      case "arenatrim": S = Object.assign(found.build, { tab: S.tab }); break;
      case "runtag": case "runpay": case "runback": {
        var rg = ARENA.gear(), rid = v.split("|")[0], rt = v.split("|")[1], rw1 = rg && rg.weapons.filter(function (x) { return x.id === rid; })[0];
        tagSaid = "";
        if (rw1 && a === "runtag") { tagged[rid] = tagsOf(rw1).slice(); flip(tagged[rid], rt, 2); }
        else if (rw1 && a === "runpay") { tagSaid = ARENA.retag(rid, tagsOf(rw1).slice()); }
        else delete tagged[rid];
        render(); return;
      }
      case "advstart": S.xpEarned = xp().budget; S.adv = { base: snapshot(), log: [] }; S.tab = S.tab === "sheet" ? "trees" : S.tab; break;
      case "advdone": endRespread(); S.adv = null; break;
      case "newcircle": S.newCircle = false; break;
      case "newroads": S.newRoads = false; break;
      case "newrings": S.newRings = false; break;
      case "newsea": S.newSea = false; break;
      case "newpoint": S.newPoint = false; break;
      case "newwings": S.newWings = false; break;
      case "newfire": S.newFire = false; break;
      case "newwall": S.newWall = false; break;
      case "newheart": S.newHeart = false; break;
      case "newmoon": S.newMoon = false; break;
      case "newspiral": S.newSpiral = false; break;
      case "newflake": S.newFlake = false; break;
      case "newbow": S.newBow = false; break;
      case "neweight": S.newEight = false; break;
      case "newrain": S.newRain = false; break;
      case "newshard": S.newShard = false; break;
      case "newswings": S.newSwings = false; break;
      case "newplant": S.newPlant = false; break;
      case "neweyes": S.newEyes = false; break;
      case "newpalms": S.newPalms = false; break;
      case "newstairs": S.newStairs = false; break;
      case "newoak": S.newOak = false; break;
      case "newweb": S.newWeb = false; break;
      case "advadd": {
        var amt = Math.max(0, Math.min(99, parseInt(root.querySelector("[data-k=advAmount]").value, 10) || 0));
        if (!amt) return;
        var note = root.querySelector("[data-k=advNote]").value.trim();
        S.xpEarned = xp().budget + amt;
        S.adv.log.push({ text: "+" + amt + " XP" + (note ? " (" + note + ")" : "") });
        break;
      }
      case "climb": S.tier = Math.min(5, S.tier + 1); S.adv.log.push({ text: "climbed to Tier " + ROMAN[S.tier] }); break;
      case "share": {
        var bx = root.querySelector(".kc-share"), inp = bx.querySelector("input");
        shareLink().then(function (url) {
          bx.hidden = false; inp.value = url; inp.select();
          var done = function () { flash(el, "Link copied. It's " + url.length + " characters long."); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { flash(el, "Copy the link from the box below."); });
          else flash(el, "Copy the link from the box below.");
        });
        return;
      }
      case "inopen": S = Object.assign(fromSaved(incoming), { tab: "sheet" }); gift = null; claimId(true); takeXp(); incoming = null; viewTree = null; history.replaceState(null, "", location.pathname + location.search); break;
      case "giftok": gift = null; break;
      case "inkeep": incoming = null; history.replaceState(null, "", location.pathname + location.search); break;
      case "origin": S.origin = v; break;
      case "people": S.people = v; break;
      case "override": S.override = !S.override; break;
      case "path": if (S.path !== v) { S.path = v; S.discipline = discsFor(v)[0].name; S.abilities = {}; S.lost = []; S.formGift = ""; S.mastery = ""; S.masteries = []; } break;
      case "discipline": if (S.discipline !== v) { S.discipline = v; S.path = disc(S).path; S.abilities = {}; S.lost = []; S.formGift = ""; S.mastery = ""; S.masteries = []; } break;
      case "ability": if (S.abilities[v]) dropAbility(v); else S.abilities[v] = newAbility(); break;
      case "talent": {
        var ab = S.abilities[el.getAttribute("data-a")], at = ab ? ab.talents.indexOf(+v) : -1;
        if (ab) { if (at >= 0) ab.talents.splice(at, 1); else { ab.talents.push(+v); ab.talents.sort(); } }
        break;
      }
      case "mastery": {
        var mi = S.masteries.indexOf(v);
        if (mi >= 0) S.masteries.splice(mi, 1);
        else if (masteryFree(v)) S.mastery = S.mastery === v ? "" : v;
        else S.masteries.push(v);
        break;
      }
      case "view": viewTree = v; break;
      case "sel": selNode = { t: el.getAttribute("data-t"), id: v }; break;
      case "treeview": S.treeView = v; break;
      case "mapfit": S.mapFit = !S.mapFit; break;
      case "node": {
        var t = el.getAttribute("data-t");
        if (has(t, v)) { S.nodes[t].splice(S.nodes[t].indexOf(v), 1); prune(t); }
        else if (!nodeGate(t, v)) owned(t).push(v);
        else return;
        break;
      }
      case "dot": {
        var an = el.getAttribute("data-a"), n = +v, cur = S.actions[an] || 0, nv = cur === n ? n - 1 : n;
        if (!S.override && nv > cur && actionWhy(an, nv)) return;
        S.actions[an] = Math.max(0, nv);
        break;
      }
      case "attr": {
        var nm = el.getAttribute("data-a"), at = +v, cv = attr(nm);
        S.attributes[nm] = Math.max(1, cv === at ? at - 1 : at);
        break;
      }
      case "respread": endRespread(); if (S.adv && S.adv.base) S.adv.base.attributes = Object.assign({}, S.attributes); break;
      case "merit": {
        var mn = el.getAttribute("data-a"), mv = +v, mc = +(S.merits[mn] || 0);
        S.merits[mn] = mc === mv ? mv - 1 : mv;
        if (!S.merits[mn]) delete S.merits[mn];
        break;
      }
      case "specadd": specAt(Math.max(specialtyMax(), S.specialties.length)); break;
      case "burdenadd": if (S.burdens.length < BURDEN_MAX) S.burdens.push({ t: "", on: ["", ""] }); break;
      case "burdenoff": S.burdens.splice(+v, 1); break;
      case "newideals": S.newIdeals = S.oldFated = false; break;
      case "hand": S.hand.k = v; break;
      case "htag": flip(S.hand.tags, v, S.override ? null : 2); break;
      case "hkind": S.hand.kinds = S.hand.kinds[0] === v ? [] : [v]; break;
      case "rheld": S.relic.held = !S.relic.held; if (S.relic.held && S.hand.k === "empty") S.hand.k = "relic"; break;
      case "size": S.weapon.size = v; break;
      case "ranged": S.weapon.ranged = !S.weapon.ranged; break;
      case "wrelic": S.weapon.relic = !S.weapon.relic; break;
      case "arelic": S.relicArmour = !S.relicArmour; break;
      case "tag": flip(S.weapon.tags, v, S.override ? null : S.weapon.relic ? 3 : 2); break;
      case "wkind": S.weapon.kinds = S.weapon.kinds[0] === v ? [] : [v]; break;
      case "armour": S.armour = v; if (v !== "Heavy") S.armourTag = ""; break;
      case "atag": S.armourTag = S.armourTag === v ? "" : v; break;
      case "key": if (S.key.has || !keyBlock()) S.key.has = !S.key.has; break;
      case "form": if (formFits(v)) { S.form = v; S.formWant = ""; } break;
      case "artopen": if (S.artOpen) { if (lockedWhy("open")) { flash(el, lockedWhy("open")); return; } S.artOpen = false; S.words = []; S.deep = []; S.workings = []; S.arts = []; } else if (!openGate()) S.artOpen = true; else { flash(el, openGate()); return; } break;
      case "implement": S.implement = S.implement === v ? "" : v; break;
      case "artroad": {
        var rq = v.split("|"), rw = roadWhy(rq[0], rq[1]), rold = (S.artRoads[rq[0]] || {}).old;
        if (rw) { flash(el, rw); return; }
        S.artRoads[rq[0]] = rold ? { road: rq[1], old: true } : { road: rq[1] };
        break;
      }
      case "spellnear": spellNear = !spellNear; break;
      case "learnspell": {
        var parts2 = v.split("|"), vv = verb(parts2[0]), ss = subject(parts2[1]), pl2 = vv && ss && spellPlan(vv, ss);
        if (!pl2 || pl2.why) { flash(el, pl2 ? pl2.why : "Unknown spell."); return; }
        pl2.miss.forEach(function (w) { S.words.push(w); });
        flash(el, "Learned " + pl2.miss.join(" and ") + ": " + spellObj(vv, ss).name + " is yours.");
        break;
      }
      case "word": if (freeWordsFor().indexOf(v) >= 0) { flash(el, "Free with " + S.discipline + "."); return; } if (S.words.indexOf(v) >= 0) { if (lockedWhy("word", v)) { flash(el, lockedWhy("word", v)); return; } S.words.splice(S.words.indexOf(v), 1); } else if (!wordGate(v)) S.words.push(v); else { flash(el, wordGate(v)); return; } break;
      case "deep": if (isDeep(v)) { if (lockedWhy("deep", v)) { flash(el, lockedWhy("deep", v)); return; } S.deep.splice(S.deep.indexOf(v), 1); } else if (!deepGate(v)) S.deep.push(v); else { flash(el, deepGate(v)); return; } break;
      case "artsel": artSel = v; artTab = artShown(); break;
      case "artview": artView = v; spellQuery = ""; break;
      case "artverb": artVerb = v; artTab = artShown(); break;
      case "artsubject": artTab = v; artSel = ""; break;
      case "worksel": artWork = v; break;
      case "powersel": artPower = v; artView = "power"; spellQuery = ""; break;
      case "spellgo": artVerb = v.split("|")[0]; artTab = v.split("|")[1]; artSel = ""; artView = "wheel"; spellQuery = ""; break;
      case "arttab": artTab = v; artSel = ""; break;
      case "artbuy": if (hasArt(v)) { if (lockedWhy("art", v)) { flash(el, lockedWhy("art", v)); return; } S.arts.splice(S.arts.indexOf(v), 1); } else if (!artGate(v)) S.arts.push(v); else { flash(el, artGate(v)); return; } break;
      case "workfor": workFor = v; break;
      case "working": if (S.workings.indexOf(v) >= 0) { if (lockedWhy("working", v)) { flash(el, lockedWhy("working", v)); return; } S.workings.splice(S.workings.indexOf(v), 1); } else if (!workingGate(v)) S.workings.push(v); else { flash(el, workingGate(v)); return; } break;
      case "slot": flip(S.loadout, v, S.override ? null : LOADOUT_MAX); break;
      case "rpower": {
        // Your own powers are addressed by position, so renaming one doesn't lose it.
        var rpw = v.charAt(0) === "#" ? relicPowers().filter(function (q) { return q.custom === +v.slice(1); })[0] : relicPower(v);
        if (!rpw) return;
        v = rpw.name;
        if (hasRelicPower(v)) {
          if (lockedWhy("relic", v)) { flash(el, lockedWhy("relic", v)); return; }
          if (rpw.custom != null) S.relic.custom[rpw.custom].on = false; else S.relic.powers.splice(S.relic.powers.indexOf(v), 1);
        } else if (!relicGate(rpw)) {
          if (rpw.custom != null) S.relic.custom[rpw.custom].on = true; else S.relic.powers.push(v);
        } else { flash(el, relicGate(rpw)); return; }
        break;
      }
      case "rcadd": S.relic.custom.push({ name: "", tier: 1, type: "Passive", text: "", on: false }); break;
      case "rcdel": {
        var rc = S.relic.custom[+v];
        if (rc && rc.on && lockedWhy("relic", customPowerName(rc, +v))) { flash(el, lockedWhy("relic", customPowerName(rc, +v))); return; }
        S.relic.custom.splice(+v, 1);
        break;
      }
      case "print": S.tab = "sheet"; render(); window.print(); return;
      case "export": exportBuild(); return;
      case "reset":
        if (el.getAttribute("data-confirm") === "1") { S = blank(); S.born = Date.now(); viewTree = null; break; }
        el.setAttribute("data-confirm", "1"); el.textContent = "Click again to clear everything"; return;
      default: if (!LOOK.act || !LOOK.act(a, v, el)) return;
    }
    var y = window.scrollY;
    render();
    if (a === "tab") {
      var top = root.getBoundingClientRect().top + window.scrollY - 64;
      if (window.scrollY > top) window.scrollTo({ top: top });
    } else window.scrollTo({ top: y });
  });

  root.addEventListener("change", function (e) {
    var el = e.target, a = el.getAttribute("data-act"), k = el.getAttribute("data-k");
    if (a === "view-select") viewTree = el.value;
    else if (a === "sample") {
      var s = D.equipment.samples[+el.value];
      if (s) {
        S.weapon.name = s.name;
        S.weapon.size = s.size.split(" ")[0];
        S.weapon.ranged = /ranged/i.test(s.size);
        S.weapon.tags = s.tags.filter(function (t) { return byName(D.equipment.tags, t); }).slice(0, S.weapon.relic ? 3 : 2);
        S.weapon.kinds = s.kinds.slice();
      }
    } else if (a === "hsample") {
      var hs = D.equipment.samples[+el.value];
      if (el.value !== "" && hs) { S.hand.name = hs.name; S.hand.size = hs.size.split(" ")[0]; S.hand.tags = hs.tags.filter(function (t) { return byName(D.equipment.tags, t) && secondTag(t); }).slice(0, 2); S.hand.kinds = hs.kinds.slice(); }
    } else if (a === "import") { importBuild(el.files[0]); return; }
    else if (a === "iconfile") { var pf = el.files[0]; el.value = ""; if (pf) cutIcon(pf); return; }
    else if (a === "portrait") { loadPortrait(el.files[0]); return; }
    else if (a === "rmaterial") S.relic.material = el.value;
    else if (a === "wonder") S.relicName = el.value;
    else if (a === "rsample") {
      if (lockedWhy("relic", ownedRelicPowers().map(function (p) { return p.name; })[0] || "")) { flash(el, "Your relic's awakened powers were bought before this level-up. Turn on GM override to change relic."); render(); return; }
      S.relic.sample = el.value; S.relic.powers = [];
      var rh = relicHeld(); if (rh && S.hand.k === "empty") S.hand.k = rh === "shield" ? "shield" : "relic";
    }
    else if (k === "rc-name") return; // saved on input; redrawing here would steal focus from the next field
    else if (k === "rc-tier" || k === "rc-type") { var rci = S.relic.custom[+el.getAttribute("data-i")]; if (rci) { if (k === "rc-tier") rci.tier = +el.value; else rci.type = el.value; } }
    else if (k === "clan") joinClan(el.value);
    else if (k === "mpick") { if (S.abilities[el.getAttribute("data-i")]) S.abilities[el.getAttribute("data-i")].pick = el.value; }
    else if (k === "gave") S.gave[el.getAttribute("data-i")] = el.value;
    else if (k === "burden-on") { var bn = S.burdens[+el.getAttribute("data-i")]; if (bn) bn.on[+el.getAttribute("data-j")] = el.value; }
    else if (k === "spec-a") { specAt(+el.getAttribute("data-i")).a = el.value; soft(); return; }
    else if (k === "relicsOther") S.relicsOther = Math.min(othersTop(), Math.max(0, parseInt(el.value, 10) || 0));
    else if (k === "meritStory") S.meritStory = Math.max(0, parseInt(el.value, 10) || 0);
    else if (k === "xpEarned") S.xpEarned = el.value === "" ? null : Math.max(0, +el.value);
    else return;
    render();
  });

  root.addEventListener("input", function (e) {
    var el = e.target, k = el.getAttribute("data-k");
    if (el.hasAttribute("data-spellq")) { spellQuery = el.value; showFinder(); return; }
    var text = { name: 1, player: 1, lineage: 1, lineageNode: 1, meritNotes: 1, notes: 1, relicName: 1, appearance: 1, background: 1 };
    if (k === "advAmount" || k === "advNote") return;
    if (k && k.indexOf("roll-") === 0) {
      var R = rollState(playState()), f = k.slice(5);
      R[f] = f === "wager" && el.value === "" ? "" : Math.max(0, parseInt(el.value, 10) || 0);
      save(); return;
    }
    if (text[k]) S[k] = el.value;
    else if (k === "ideal") S.ideals[+el.getAttribute("data-i")] = el.value;
    else if (k === "burden") { if (S.burdens[+el.getAttribute("data-i")]) S.burdens[+el.getAttribute("data-i")].t = el.value; }
    else if (k === "spec-t") specAt(+el.getAttribute("data-i")).t = el.value;
    else if (k === "gave-note") S.gaveNote[el.getAttribute("data-i")] = el.value;
    else if (k === "sp-name" || k === "sp-job") S.species[k.slice(3)] = el.value;
    else if (k === "wname") S.weapon.name = el.value;
    else if (k === "hname") S.hand.name = el.value;
    else if (k === "kname") S.key.name = el.value;
    else if (k === "rc-name" || k === "rc-text") {
      var rcx = S.relic.custom[+el.getAttribute("data-i")];
      if (!rcx) return;
      if (k === "rc-text") { rcx.text = el.value; soft(); return; }
      // Renaming keeps the loadout pointing at the same power.
      var oldN = customPowerName(rcx, +el.getAttribute("data-i"));
      rcx.name = el.value;
      var newN = customPowerName(rcx, +el.getAttribute("data-i")), li = S.loadout.indexOf("r:" + oldN);
      if (li >= 0) S.loadout[li] = "r:" + newN;
    }
    else if (k === "kvoices") S.key.voices = el.value;
    else if (k === "kdomain") S.key.domain = el.value;
    else return;
    soft();
  });

  function specAt(i) {
    while (S.specialties.length <= i) S.specialties.push({ a: D.actions[0].name, t: "" });
    return S.specialties[i];
  }

  var flashTimer;
  function flash(el, msg) {
    var box = root.querySelector(".kc-flash");
    if (!box) { box = document.createElement("div"); box.className = "kc-flash"; box.setAttribute("role", "status"); root.appendChild(box); }
    box.textContent = msg;
    var r = el.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 24);
    box.style.width = w + "px";
    box.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + "px";
    box.style.top = (r.bottom + 8) + "px";
    box.classList.add("show");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { box.classList.remove("show"); }, 3500);
  }
  window.addEventListener("scroll", function () { var b = root.querySelector(".kc-flash"); if (b) b.classList.remove("show"); }, { passive: true });

  function exportBuild(build) {
    var data = Object.assign({}, build || S); delete data.tab;
    var text = JSON.stringify(data, null, 2), f = null;
    var name = (data.name || "ksbd-character").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".json";
    // a home-screen app can't always download, so there phones get the share sheet
    try { f = new File([text], name, { type: "application/json" }); } catch (e) { /* old browser */ }
    if (APP && f && window.matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).catch(function () { /* the sheet was closed */ });
      return;
    }
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function importBuild(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var data = JSON.parse(r.result);
        if (!data || data.v !== 1) throw new Error("not a build");
        S = Object.assign(fromSaved(data), { tab: "sheet" });
        gift = null; claimId(true); takeXp();
        viewTree = null;
      } catch (err) {
        panel.insertAdjacentHTML("afterbegin", '<p class="kc-warn">That file isn\'t a character build from this page.</p>');
        return;
      }
      render();
    };
    r.readAsText(file);
  }

  // ------------------------------------------------------------ the arena
  // ARENA is the link play-arena.js leaves on the page around this frame. It gets
  // the functions below, and after every change the build and its numbers.
  // The arena lets each hero in with one plain light weapon (play-arena.js): { name, ranged, kinds, tags }
  var ARMS = {
    blade: ["Plain blade", false, "Bladed"], staff: ["Plain staff", false, ""], hands: ["Bare hands", false, "Unarmed"],
    bow: ["Plain bow", true, "Bow"], gun: ["Plain pistol", true, "", "Gun"], rings: ["Plain throwing blades", true, "Bladed"]
  };
  // the one nearest to their own weapon
  function nearestArms() {
    var w = S.weapon, is = function (k) { return w.kinds.indexOf(k) >= 0; };
    return w.ranged ? mainTag("Gun") ? "gun" : is("Bladed") ? "rings" : "bow" : is("Unarmed") ? "hands" : is("Bladed") ? "blade" : "staff";
  }
  // what fn finds with these in hand, their own weapons, shield and relics left outside. The build isn't touched
  function armedAs(weapon, hand, fn) {
    var own = S;
    try {
      S = Object.assign({}, own, { weapon: weapon, hand: hand, relicArmour: false, relicsOther: 0, merits: Object.assign({}, own.merits, { Artifact: 0 }) });
      return fn();
    } finally { S = own; }
  }
  function armedSnapshot(k) {
    var w = ARMS[k], left = xpLeft(), snap = armedAs({ name: w[0], size: "Light", ranged: w[1], tags: w[3] ? [w[3]] : [], kinds: w[2] ? [w[2]] : [], relic: false }, noHand(), playSnapshot);
    if (snap) { snap.xpLeft = left; snap.relic = ""; }
    return snap;
  }
  // the numbers beside the steps: in the arena, with what they have in hand there
  function runStats() {
    var g = inRun() && ARENA.gear(), m = g && g.weapons[0], o = g && g.weapons[1];
    return m ? armedAs(m, Object.assign(noHand(), o ? { k: "weapon", tags: o.tags, kinds: o.kinds } : g.shield ? { k: "shield" } : {}), stats) : stats();
  }
  function arenaPack() {
    var b = Object.assign({}, S); ["tab", "portrait", "play"].forEach(function (k) { delete b[k]; });
    var free = Math.max(0, freeAbilities() - takenAbilities().length);
    var arms = ARENA.arms === "auto" ? nearestArms() : Object.prototype.hasOwnProperty.call(ARMS, ARENA.arms) ? ARENA.arms : "";
    return { build: b, arms: arms, snap: arms ? armedSnapshot(arms) : playSnapshot(), todo: { xp: Math.max(0, xpLeft()), abilities: free, mastery: S.tier >= 4 && !S.mastery ? 1 : 0 } };
  }
  function arenaSave() { if (ARENA.open) ARENA.saved(arenaPack()); }
  // ---- making or mending a character for the Classic Arena. making is true while that's what this page is for:
  // every step is open, as for a new character, and what newCheck finds is marked in red on its step and its section
  var making = false, found = null;
  function arenaMode(on) {
    making = on; found = null;
    root.classList.toggle("kc-new", on);
    var h = document.querySelector(".ka-top h1"), b = document.querySelector(".ka-top .kl-spend");
    if (h) h.textContent = on ? "New hero" : "Spend XP";
    if (b) b.hidden = on;
  }
  // before each drawing: a new character's XP, and the limits back on once nothing is over them
  function recheck() {
    if (!making) return;
    S.xpEarned = D.xp.creation; S.adv = null;
    found = newCheck(S);
    if (S.override && S.tier === 1 && !found.cut) { S.override = false; normalize(); }
  }
  var listed = null; // whether the list of faults is unfolded: on a phone only once it's tapped
  function newBar() {
    var l = found.faults, head = l.length === 1 ? "✗ One thing to fix before the arena" : "✗ " + l.length + " things to fix before the arena";
    if (listed === null) listed = window.matchMedia("(min-width: 45.01em)").matches;
    return '<div class="kc-newbar' + (l.length ? " kc-bad" : "") + '" role="status"><div>' + (l.length ? "" : "<b>✓ A legal new Tier I character</b>") +
      (l.length ? "<details" + (listed ? " open" : "") + "><summary>" + head + "</summary><ul>" + l.map(function (f) { return '<li><button type="button"' + attrs("tab", f.tab) + "><b>" + esc(f.step + (f.sec && f.sec !== f.step ? ", " + f.sec : "")) + "</b> " + esc(f.text) + "</button></li>"; }).join("") + "</ul></details>" : "<p>" + esc(found.notes.join(" ") || "Ready for the Classic Arena.") + "</p>") +
      (l.length && (S.tier > 1 || S.override || S.key.has || S.relicsOther || S.burdens.length) ? '<button type="button" class="kc-btn"' + attrs("arenatrim") + ">Take off what isn't allowed</button>" : "") + "</div>" +
      '<button type="button" class="kc-btn' + (l.length ? "" : " primary") + '"' + attrs("arenadone") + ">" + (l.length ? "Back to the arena" : "Use this character") + "</button></div>";
  }
  // the red marks: a step's number becomes an !, and the section says what's wrong under its heading
  function markNew() {
    if (!making) return;
    var l = found.faults, tabs = {};
    l.forEach(function (f) { [f.tab].concat(f.also).forEach(function (t) { tabs[t] = 1; }); });
    [].forEach.call(stepper.querySelectorAll(".kc-step"), function (b) {
      if (!tabs[b.getAttribute("data-v")]) return;
      b.classList.add("kc-bad"); b.classList.remove("done"); b.querySelector(".kc-step-n").textContent = "!";
      b.setAttribute("aria-label", b.title + ": something here isn't allowed");
    });
    var bars = root.querySelector(".kc-bars"), fold; bars.innerHTML = newBar(); fold = bars.querySelector("details");
    if (fold) fold.addEventListener("toggle", function () { listed = fold.open; });
    [].forEach.call(panel.querySelectorAll(".kc-badsay"), function (x) { x.remove(); });
    [].forEach.call(panel.querySelectorAll(".kc-sec.kc-bad"), function (x) { x.classList.remove("kc-bad"); });
    l.forEach(function (f) {
      var here = f.tab === S.tab, also = f.also.indexOf(S.tab) >= 0; if (!here && !also) return;
      var sec = here && f.sec && [].filter.call(panel.querySelectorAll(".kc-sec"), function (x) { var h = x.querySelector("h3"); return h && h.textContent === f.sec; })[0], at = sec ? sec.querySelector("header") : panel.querySelector(".kc-phead");
      if (sec) sec.classList.add("kc-bad");
      at.insertAdjacentHTML("afterend", '<p class="kc-badsay">✗ ' + esc(f.text) + "</p>");
    });
  }
  // level-up mode from the start: XP earned is written down before the Tier can change what it defaults to
  function arenaOpen() {
    arenaMode(false);
    S.override = false; S.xpEarned = xp().budget; viewTree = null; incoming = null;
    if (!S.adv) S.adv = { base: snapshot(), log: [] };
    takeXp(); gift = null; normalize();
  }
  // Every purchase the hero can make now that the computer may choose: more of the
  // styles they know, their own colour's Words, Discipline abilities and relic powers.
  // Styles that take something human, or a Doom of their own, are left to the player.
  function arenaOffers() {
    var out = [], left = xpLeft(), free = freeRootTree(), full = loadoutCandidates().length >= LOADOUT_MAX;
    function offer(cost, tier, slot, buy) { if (cost <= left) out.push({ rank: tier * 2 + (slot && full ? -6 : 0) + Math.random() * 4, buy: buy }); }
    Object.keys(S.nodes).forEach(function (t) {
      var tr = tree(t); if (!tr || t === MEET.name || !has(t, "root") || t === PURITIES || (tr.rules || {}).gmApproval) return;
      tr.nodes.map(function (n) { return n.name; }).concat(tr.capstone ? "cap" : []).forEach(function (id) {
        if (has(t, id) || nodeGate(t, id)) return;
        var n = id === "cap" ? { tier: 5 } : nodeOf(t, id);
        if (n.type === "Stance") return;
        offer(nodeCost(t, id, free), n.tier + (n.keystone ? 1 : 0), SLOT_TYPES[n.type], function () { owned(t).push(id); });
      });
    });
    MEET.nodes.forEach(function (n) { if (!has(MEET.name, n.name) && !nodeGate(MEET.name, n.name)) offer(nodeCost(MEET.name, n.name, free), n.tier, false, function () { owned(MEET.name).push(n.name); }); });
    if (S.path === "Art") {
      A.verbs.concat(A.subjects.concat(A.power).filter(function (x) { return x.colour === homeColour(); })).forEach(function (x) {
        if (!knows(x.name) && !wordGate(x.name)) offer(wordCost(x.name), x.tier, true, function () { S.words.push(x.name); });
        else if (knows(x.name) && !power(x.name) && !isDeep(x.name) && !deepGate(x.name)) offer(A.deepCost, x.tier, false, function () { S.deep.push(x.name); });
      });
    }
    if (artOpen()) Object.keys(A.arts).reduce(function (l, sub) { return l.concat(artNodes(sub)); }, []).concat(A.powerUps, A.crossings).forEach(function (x) { if (!hasArt(x.name) && !artGate(x.name) && !(x.forbidden && !isVatra())) offer(x.xp, x.tier + (x.half === "Keystone" ? 1 : 0), x.type !== "Upgrade", function () { S.arts.push(x.name); }); });
    disc(S).abilities.forEach(function (a) { if (!S.abilities[a.name] && !abilityBlock(a)) offer(3, 1, SLOT_TYPES[a.type], function () { S.abilities[a.name] = newAbility(); }); });
    talentsToBuy().forEach(function (q) { var m = S.abilities[q[0]]; offer(talentPrice(m, m.talents.length + 1) - talentPrice(m, m.talents.length), m.talents.length ? 0.5 : 1, false, function () { m.talents.push(q[1]); m.talents.sort(); }); });
    if (S.tier >= 5 && S.mastery) takenAbilities().forEach(function (a) { if (!hasMastery(a.name) && !masteryWhy(a.name)) offer(MASTERY_COST, 4, false, function () { S.masteries.push(a.name); }); });
    if (artifactRating() >= 2 && !(ARENA && ARENA.arms)) relicPowers().forEach(function (p) { if (!hasRelicPower(p.name) && p.custom === undefined && !relicGate(p)) offer(p.tier === 1 && !relicGift() ? 0 : relicCost(p), p.tier, SLOT_TYPES[p.type], function () { S.relic.powers.push(p.name); }); });
    return out;
  }
  function arenaSpend() {
    shuffle(disc(S).abilities).forEach(function (a) { if (!S.abilities[a.name] && !rungWhy(a) && takenAbilities().length < freeAbilities()) S.abilities[a.name] = newAbility(); });
    if (S.tier >= 4 && !S.mastery) S.mastery = pick(takenAbilities()).name;
    for (var i = 0; i < 60; i++) {
      var o = arenaOffers().sort(function (a, b) { return b.rank - a.rank; })[0];
      if (!o) break;
      o.buy(); normalize();
    }
    // what's new goes into the loadout while there's room
    loadoutCandidates().forEach(function (c) { if (S.loadout.length < LOADOUT_MAX && S.loadout.indexOf(c.id) < 0) S.loadout.push(c.id); });
    normalize();
  }
  function arenaKit() {
    return {
      template: function (i, name) { S = blank(); applyTemplate(TEMPLATES[i]); S.name = name; arenaOpen(); return arenaPack(); },
      load: function (build) { S = fromSaved(JSON.parse(JSON.stringify(build))); normalize(); arenaOpen(); return arenaPack(); },
      climb: function () { S.tier = Math.min(5, S.tier + 1); normalize(); return arenaPack(); },
      spend: function () { arenaSpend(); return arenaPack(); },
      // is this build a legal new character? And the ready-made one with this number?
      check: function (build) { return newCheck(build); },
      checkTemplate: function (i) { var own = S; try { S = blank(); applyTemplate(TEMPLATES[i]); S.name = "x"; return newCheck(S); } finally { S = own; } },
      // open the builder on a new character, or on a copy of one that needs mending
      make: function (build, tab) {
        S = build ? fromSaved(JSON.parse(JSON.stringify(build))) : Object.assign(blank(), { born: Date.now() });
        Object.assign(S, { xpGot: [], adv: null, play: null, tab: tab || "origin" });
        // what older rules or the story gave for free costs XP here
        Object.assign(S, { meritStory: 0, respread: false, attrOld: {}, flameOld: [], formGift: "", oldFist: false, oldSwings: false });
        Object.keys(S.abilities).forEach(function (a) { S.abilities[a].gift = false; });
        viewTree = null; incoming = null; gift = null; arenaMode(true); render(); window.scrollTo(0, 0);
      },
      show: function () { S.tab = "trees"; tagged = {}; tagSaid = ""; render(); window.scrollTo(0, 0); },
      // the page around this frame was drawn again: show their weapon or purse here if it changed
      fresh: function () {
        var g = inRun() && ARENA.gear(); if (!g || S.tab !== "gear" || JSON.stringify(g) === gearWas) return;
        tagged = {}; render();
      }
    };
  }
  if (ARENA) {
    root.classList.add("kc-arena");
    var back = document.querySelector(".ka-top a"), head = document.querySelector(".ka-top h1");
    if (back) { back.textContent = "← Back to the arena"; back.addEventListener("click", function (e) { e.preventDefault(); ARENA.close(); }); }
    if (head) head.textContent = "Spend XP";
    shell(); render();
    ARENA.ready(arenaKit());
    return;
  }

  claimId();
  takeXp();
  shell();
  render();
  checkIncoming();
  window.addEventListener("hashchange", checkIncoming);
  // XP given while this page is open: pick it up when they look at it again, but not from under a half-typed field
  function lookForXp() { var f = document.activeElement; if (f && root.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return; if (takeXp()) render(); }
  window.addEventListener("focus", lookForXp);
  window.addEventListener("storage", function (e) {
    if (e.key === PLAY_XP) { lookForXp(); return; }
    // the arena, in another window, saved a run's gains to this character (play-arena.js): show the new sheet, or the next change here would undo it
    if (e.key !== STORE || LESSON.on) return;
    var n; try { n = JSON.parse(e.newValue); } catch (x) { return; }
    if (n && n.v === 1 && n.kept && n.kept !== S.kept && n.name === S.name && n.discipline === S.discipline) { S = Object.assign(fromSaved(n), { tab: S.tab }); render(); }
  });

  // what creator-tutorial.js works with (only the app's builder loads it)
  window.KSBDCreator = {
    artGate: artGate, artNode: artNode, artView: setArtView, artAt: function () { return { view: artView, subject: artShown(), verb: artVerb, sel: artSel }; },
    root: root, D: D, lesson: LESSON, templates: TEMPLATES, maxLoadout: LOADOUT_MAX,
    get S() { return S; },
    use: function (build) { S = build; gift = null; viewTree = selNode = null; },
    blank: function () { var b = blank(); b.born = Date.now(); return b; }, fromSaved: fromSaved,
    render: render, normalize: normalize, exportBuild: exportBuild, checks: checks, snapshot: playSnapshot, template: applyTemplate,
    view: function (t) { viewTree = t; },
    pick: pick, shuffle: shuffle, randomName: function () { return pick(NAME_A) + pick(NAME_B); }, someIdeal: someIdeal,
    disc: function () { return disc(S); }, origin: function () { return origin(S); }, speciesName: speciesName, pathBlock: pathBlock, discsFor: discsFor,
    abilities: takenAbilities, freeAbilities: freeAbilities, abilityBlock: abilityBlock, newAbility: newAbility, talentCost: TALENT_COST,
    groupDots: groupDots, groupMax: ATTR_GROUP_DOTS, actionsUsed: actionFreeUsed, actionsFree: function () { return actionCap().total; }, actionTop: ACTION_FREE_TOP,
    specCount: specCount, specMax: specialtyMax, meritPoints: meritPoints, meritFree: meritFree,
    tree: tree, treeBlock: treeBlock, nodeGate: nodeGate, owned: owned, has: has, xpLeft: xpLeft, forms: formOptions, formFits: formFits, formName: function (f) { return formInfo(f).name; }, armourLimit: function (f) { return limitText(armourLimit(f)); },
    look: function () { return LOOK.now ? LOOK.now() : ""; }, extraAbilities: function () { return Math.max(0, takenAbilities().length - freeAbilities()); }, actionsBought: actionBought, specsBought: specBought,
    canPay: function (t, id) { return !xpBlock(nodeCost(t, id, freeRootTree()), ""); },
    artColours: artColours, homeColour: homeColour, knows: knows, wordGate: wordGate,
    artifact: artifactRating, relicMaterial: relicMaterial, relicPowers: relicPowers, relicOwned: ownedRelicPowers, relicGate: relicGate,
    spend: arenaSpend, loadout: loadoutCandidates, autoLoadout: autoLoadout, guessKinds: guessKinds
  };
})();
