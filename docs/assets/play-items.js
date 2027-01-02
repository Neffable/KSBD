/* KSBD play mode: XP, bags and loot.
 *
 * What a hero carries is a pack, in UI.setup.packs under the hero's key:
 *   { items: [{ id, k, of, n, spell }], on: [ids], stay: [ids],
 *     woke: { itemId: [powers] }, aside: [abilities] }
 * An item's k is "use" (a one-use item), "weapon", "armour", "relic", "wonder" or "thing", and
 * `of` names it in the rules' lists (hooks/play_items.py reads them from the pages);
 * n is the name the game master gave it. `on` is what's worn, wielded and attuned,
 * `stay` the one-use items left behind, `woke` the powers awakened in each relic (they
 * stay with the hero, so a relic lent to someone else starts asleep for them).
 *
 * What's worn changes the hero: HEROES holds the hero dressed in it, and BASE the hero
 * as the creator or the quick-start page made them. dress() works out the difference.
 * Gear only changes between fights; a unit carries what it wore in `wear` and its
 * one-use items in `bag`, so a saved or shared fight doesn't depend on the packs.
 *
 * XP is a list of entries { a: id, n, t: time, w: why }, where n can be below zero for XP
 * spent on a relic. For a character on this device it's the ledger "ksbd-play-xp-v1",
 * which the character creator reads and adds to their XP. For quick-start heroes and
 * characters friends bring, it's UI.setup.xp; a friend's browser copies theirs into its
 * own ledger, so the XP reaches their creator too.
 *
 * Devil liquor leaves marks of the Devil's Kiss: `marks` and `growths` in the pack, and
 * `paled` once pale liquor has cleared its Wound this adventure. In a fight a unit counts
 * its marks in `kissed`; settle() moves them to the pack.
 *
 * `mend` is the HP pilgrim's wraps gave back since the last fight, on top of the arena's
 * short rest (UI.setup.hp). The next fight's end clears it.
 *
 * What a hero holds (equipment.md#what-you-hold): the weapon is in one hand, and `off` in a pack
 * is what's in the other: an item's id, "none" for an empty hand, or "" for what their sheet says.
 * A dressed hero has `off`, the thing itself, and `offs`, everything they could hold instead:
 *   { k: "empty" | "full" | "shield" | "weapon" | "relic", id, name, size, tags, kinds, pw }
 * "full" is both hands on a Two-handed weapon, and pw the relic powers that work only in hand.
 * A hero's numbers count what's in the other hand; their gear text doesn't name it (gearSays does).
 *
 * How special a thing is (equipment.md#item-colours) is a rank, 0 to 5, a place in RANKS: rankOf() for
 * the thing, rarity() for the thing as a hero has it, with the relic's powers that are awake. It's only
 * for show: a colour, a word and, for a relic, a stone for each power and a glow that grows with them.
 *
 * All changes go through op(), which a friend's taps also reach (play-together.js), and
 * everything that arrives goes through clean(). Test: tools/play-fights/bags.js.
 */
window.KSBDItems = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, HEROES = api.HEROES, BASE = api.BASE, ROMAN = api.ROMAN, NET = api.NET, TUT = api.TUT, afx = api.afx;
  var LEDGER = "ksbd-play-xp-v1", BRING = 3, ATTUNED = 3, SLOTS_MAX = 6, MAXITEMS = 30, MAXENTRIES = 100;
  var D = (function () {
    var el = document.getElementById("ksbd-play-items");
    try { return JSON.parse(el.textContent); } catch (e) { return { use: [], sizes: [], armour: [], weapons: [], spells: [], materials: {}, relics: [], legendCost: 8 }; }
  })();
  var KIND = { use: "one use", weapon: "weapon", armour: "armour", shield: "shield", relic: "relic", wonder: "wonder", thing: "" }, SHIELDS = [{ name: "Shield" }];
  var SPELLS = D.spells.filter(function (s) { return api.usable(s.name); });

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function line(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n); }
  function named(list, n) { return list.filter(function (x) { return x.name === n; })[0] || null; }
  function newId() { return "i" + Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function many(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function strings(l, n) { return (Array.isArray(l) ? l : []).filter(function (x, i) { return typeof x === "string" && x.length < 80 && l.indexOf(x) === i; }).slice(0, n); }

  // ------------------------------------------------------------ the lists, and checking what's saved
  function listOf(k) { return k === "use" ? D.use : k === "weapon" ? D.weapons : k === "armour" ? D.armour : k === "shield" ? SHIELDS : k === "relic" ? D.relics : k === "wonder" ? D.wonders || [] : []; }
  function entry(it) { return named(listOf(it.k), it.of); }
  // example weapons that have another name now, some without the shield they came with (31 December 2026)
  var RENAMED = { "Pair of hook swords": ["Hook sword"], "Wind-and-fire wheels": ["Wind-and-fire wheel"], "Tower shield and short spear": ["Short spear", 1], "Spear and shield": ["Soldier's spear", 1], "War fan and buckler": ["War fan", 1] };
  function cleanItem(x) {
    if (!isObj(x) || !has(KIND, x.k)) return null;
    var o = { id: /^i\w{1,30}$/.test(x.id) ? x.id : newId(), k: x.k, of: line(x.of, 80), n: line(x.n, 80) };
    if (o.k === "weapon" && has(RENAMED, o.of)) o.of = RENAMED[o.of][0];
    if (o.k !== "thing" && !entry(o)) return null;
    if (o.k === "thing" && !o.n) return null;
    if (o.of === "Paper talisman") o.spell = named(SPELLS, x.spell) ? x.spell : (SPELLS[0] || {}).name || "";
    if (o.k === "weapon" && Array.isArray(x.tags)) o.tags = cleanTags(x.tags); // changed in the arena (retag)
    return o;
  }
  // every weapon tag (equipment.md#weapon-tags), and what the arena says to adding it: "" is for any weapon
  var IDLE = "It only matters outside a fight, so it isn't for sale.", FAR = "Only a ranged weapon can have it.";
  var TAGS = { Balanced: "", Chopping: "", Concealable: IDLE, Defensive: "", Flame: FAR, Flexible: "", Gun: "A gun is made as one. The shop sells them.", Hooked: "", Paired: "", Piercing: "", "Point-Blank": FAR, Pulling: "", Scattershot: FAR, Smashing: "", Thrown: "", "Two-handed": "", Worn: "" };
  function cleanTags(l) { return strings(l, 20).filter(function (t) { return has(TAGS, t); }).slice(0, 2); }
  function whole(n, top) { return Math.max(0, Math.min(top, Math.round(+n) || 0)); }
  function cleanItems(l, n) { return (Array.isArray(l) ? l : []).map(cleanItem).filter(Boolean).slice(0, n || MAXITEMS); }
  function cleanPack(p) {
    p = isObj(p) ? p : {};
    (Array.isArray(p.items) ? p.items : []).forEach(function (x) { // the shield that came with it
      if (!isObj(x) || x.k !== "weapon" || !has(RENAMED, x.of) || !RENAMED[x.of][1] || !/^i\w{1,28}$/.test(x.id)) return;
      p = Object.assign({}, p, { items: p.items.concat({ id: x.id + "s", k: "shield", of: "Shield", n: "" }) });
      if ((p.on || []).indexOf(x.id) >= 0 && !p.off) p.off = x.id + "s";
    });
    var o = { items: cleanItems(p.items), stay: strings(p.stay, 40), aside: strings(p.aside, 20), woke: {}, marks: whole(p.marks, 30), growths: whole(p.growths, 9), mend: whole(p.mend, 7), paled: p.paled === true, pilled: p.pilled === true };
    if (Array.isArray(p.plain)) o.plain = cleanTags(p.plain); // the tags put on the plain weapon they walked into the arena with
    o.on = strings(p.on, 12).filter(function (id) { var it = byId(o, id); return it && slotOf(it) && it.k !== "shield"; });
    o.off = p.off === "none" || typeof p.off === "string" && byId(o, p.off) ? p.off : "";
    if (isObj(p.woke)) Object.keys(p.woke).slice(0, 40).forEach(function (id) { var l = strings(p.woke[id], 12); if (/^i\w{1,30}$/.test(id) && l.length) o.woke[id] = l; });
    return o;
  }
  function cleanEntries(l) {
    return (Array.isArray(l) ? l : []).filter(function (e) { return isObj(e) && /^\w{1,40}$/.test(e.a) && Math.round(+e.n); }).slice(-MAXENTRIES).map(function (e) { return { a: e.a, n: Math.max(-999, Math.min(999, Math.round(+e.n))), t: +e.t || 0, w: line(e.w, 120) }; });
  }
  function clean(o, fn) { var out = {}; if (isObj(o)) Object.keys(o).slice(0, 60).forEach(function (k) { if (k !== "__proto__") out[k] = fn(o[k]); }); return out; }
  UI.setup.packs = clean(UI.setup.packs, cleanPack); UI.setup.xp = clean(UI.setup.xp, cleanEntries);

  function byId(p, id) { return p.items.filter(function (x) { return x.id === id; })[0] || null; }
  function gearOf(it) {
    if (it.k === "plain") return { slot: "weapon", size: it.size, ranged: it.ranged, tags: it.tags, kinds: it.kinds };
    if (it.k === "weapon") { var w = entry(it); return { slot: "weapon", size: w.size, ranged: w.ranged, tags: it.tags || w.tags, kinds: w.kinds }; }
    if (it.k === "armour") return { slot: "armour", weight: it.of };
    if (it.k === "shield") return { slot: "shield" };
    return it.k === "relic" ? entry(it).gear : null;
  }
  function slotOf(it) { var g = gearOf(it); return g ? g.slot : ""; }
  function nameOf(it) { return typeof it === "string" ? it : it.k === "thing" ? it.n : (it.n || (it.k === "armour" ? it.of + " armour" : it.of)) + (it.spell ? ": " + it.spell : ""); }
  function fullName(it) { return typeof it === "string" ? it : nameOf(it) + (KIND[it.k] ? " (" + KIND[it.k] + ")" : ""); }
  function gearText(g) { return !g ? "" : g.slot === "weapon" ? [g.size + (g.ranged ? ", ranged" : "")].concat(g.tags).join(", ") : g.slot === "armour" ? g.weight + " armour" : g.slot === "shield" ? "A shield: +1 Defense in your other hand" : g.slot === "held" ? "Held in a hand" : "Worn"; }

  // ------------------------------------------------------------ how special it is: equipment.md#item-colours
  var RANKS = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Ultimate"];
  // names: the relic's powers that are awake. -1 for a thing that isn't in the rules' lists
  function rankOf(it, names) {
    var e = entry(it), g;
    if (it.k === "relic") return e.rating < 3 ? 3 : powersOf(e, names || []).some(function (p) { return p.type === "Legend"; }) ? 5 : 4;
    if (it.k === "weapon" || it.k === "plain") { g = gearOf(it); return g.tags.length ? 1 : 0; }
    return it.k === "use" ? e.rare ? 2 : 1 : it.k === "wonder" ? 2 : it.k === "shield" ? 1 : it.k === "armour" ? 0 : -1;
  }
  // { n: its rank, gems: [for each power of a relic, 1 awake, 2 the legend power awake, 0 asleep], on: attuned }
  function rarity(it, k) {
    if (it.k !== "relic") return { n: rankOf(it) };
    var p = k && BASE[k] ? packOf(k) : null, r = entry(it), names = p ? awake(BASE[k], r, p.woke[it.id] || []) : [];
    return { n: rankOf(it, names), on: !!p && p.on.indexOf(it.id) >= 0, gems: p ? gemsOf(r, names) : null };
  }
  function gemsOf(r, names) { return r.powers.map(function (p) { return names.indexOf(p.name) < 0 ? 0 : p.type === "Legend" ? 2 : 1; }); }
  // the relic on a hero's own sheet. One they wrote themselves isn't in the list, so the sheet says what it is
  function ownRarity(b) {
    var r = named(D.relics, b.relic), names = b.relicPw || [], g = [];
    if (r) return { n: rankOf({ k: "relic", of: r.name }, names), on: true, gems: gemsOf(r, names) };
    for (var i = 0; i < Math.max(b.relicAll || 0, names.length); i++) g.push(i < names.length ? b.relicRank === 5 && i === names.length - 1 ? 2 : 1 : 0);
    return { n: b.relicRank || 3, on: true, gems: g };
  }
  function lit(q) { return !q.gems ? 0 : q.on && q.gems.length ? q.gems.filter(Boolean).length / q.gems.length : 0; }
  // for the class and style of its box, the word beside its name, and the stones
  function rarBox(q) { return q.n < 0 ? "" : " kpr kpr-" + q.n + (q.gems ? lit(q) === 1 ? " kpr-full" : lit(q) ? " kpr-lit" : " kpr-dull" : ""); }
  function rarGlow(q) { return lit(q) ? ' style="--lit:' + lit(q).toFixed(2) + '"' : ""; }
  function rarWord(q) { return q.n < 0 ? "" : ' <span class="kpr-word">' + RANKS[q.n] + "</span>"; }
  function rarGems(q) {
    if (!q.gems || !q.gems.length) return "";
    var n = q.gems.filter(Boolean).length, all = q.gems.length, t = !n ? "No power awake" : n === all ? "Every power awake" : n + " of " + all + " powers awake";
    return '<span class="kpr-gems">' + q.gems.map(function (x) { return '<i class="' + (x ? "kpr-on" : "") + (x === 2 ? " kpr-legend" : "") + '" aria-hidden="true"></i>'; }).join("") + "<small>" + t + "</small></span>";
  }
  // its name in its colour, with the word. Plain text goes through as it is
  // (rank: for an item that's only a name here, as a friend's screen has it)
  function rankIn(it) { return typeof it === "string" ? -1 : rankOf(it); }
  function tint(it, text, rank) { var q = typeof it !== "string" ? rarity(it) : { n: typeof rank === "number" && RANKS[rank] ? rank : -1 }; return q.n < 0 ? esc(text || fullName(it)) : '<span class="kpr kpr-' + q.n + '"><b class="kpr-name">' + esc(text || fullName(it)) + "</b>" + rarWord(q) + "</span>"; }

  // ------------------------------------------------------------ packs
  var far = { packs: {}, xp: {} }; // a guest's copy of the host's
  function packs() { return NET.guest ? far.packs : UI.setup.packs = UI.setup.packs || {}; }
  function packOf(k) { var p = cleanPack(packs()[k]); p.on = p.on.filter(function (id) { return !tooHeavy(k, byId(p, id)); }); return p; }
  // armour that the stance they start in doesn't allow (styles.md#armour-in-a-form)
  function tooHeavy(k, it) { return !!it && slotOf(it) === "armour" && !!BASE[k] && !!BASE[k].form && !!api.armWhy(BASE[k].form, gearText(gearOf(it))); }
  // how many relics they're attuned to with these things on: their sheet's too, but not their own once it's put away
  function attuned(k, p, on) {
    var b = BASE[k], its = (on || p.on).map(function (id) { return byId(p, id); }).filter(Boolean), away = /^(weapon|armour)$/.test(b.relicAt) && its.some(function (x) { return x.id !== p.off && slotOf(x) === b.relicAt; });
    return ((b.relicAt || b.relic) && !away ? 1 : 0) + (b.relicsOther || 0) + its.filter(function (x) { return x.k === "relic"; }).length;
  }
  // Three at most (relics.md#attunement). A hero saved with more keeps them, but can't add another.
  function tooMany(k, p, on) { var n = attuned(k, p, on); return n > ATTUNED && n > attuned(k, p); }
  // what's on once this goes on: it takes the place of the weapon or armour in use, but not of a relic weapon in the other hand
  function putOn(p, it) { var s = slotOf(it); return p.on.filter(function (x) { return x !== it.id && (x === p.off || s !== "weapon" && s !== "armour" || slotOf(byId(p, x)) !== s); }).concat(it.id); }
  // a relic weapon that fits in the other hand: one made for two hands doesn't, nor one that comes with a shield or a twin
  function sideArm(it) { var g = it && it.k === "relic" && gearOf(it); return !!g && g.slot === "weapon" && !g.shield && !g.pair && g.tags.indexOf("Two-handed") < 0; }
  function useItems(p) { return p.items.filter(function (it) { return it.k === "use"; }); }
  // the ones that go into the next fight: the first three not left behind
  function brought(k, p) { p = p || packOf(k); return useItems(p).filter(function (it) { return !entry(it).out && p.stay.indexOf(it.id) < 0; }).slice(0, BRING); }
  function count(k) { return packOf(k).items.length; }

  // ------------------------------------------------------------ XP
  function read() { var o; try { o = JSON.parse(localStorage.getItem(LEDGER) || "{}"); } catch (e) { o = null; } return isObj(o) ? o : {}; }
  function mineHere(k) { return api.isCustom(k) && !(BASE[k] && (BASE[k].net || BASE[k].arena)) && !NET.guest; }
  function credit(id, name, list) {
    var o = read(), r = isObj(o[id]) ? o[id] : {}, had = cleanEntries(r.list), add = cleanEntries(list).filter(function (e) { return !had.some(function (x) { return x.a === e.a; }); });
    if (!add.length) return;
    o[id] = { name: line(name, 80), at: Date.now(), list: had.concat(add).slice(-MAXENTRIES) };
    try { localStorage.setItem(LEDGER, JSON.stringify(o)); } catch (e) { /* no storage */ }
  }
  function entries(k) {
    if (mineHere(k)) { var r = read()[k.slice(2)]; return cleanEntries(r && r.list); }
    return cleanEntries((NET.guest ? far.xp : UI.setup.xp || {})[k]);
  }
  function addXp(k, e) {
    if (mineHere(k)) credit(k.slice(2), BASE[k].name, [e]);
    else { UI.setup.xp = UI.setup.xp || {}; UI.setup.xp[k] = cleanEntries(UI.setup.xp[k]).concat(e).slice(-MAXENTRIES); }
  }
  // what they have left to spend: what the creator last said, and what has come since
  function left(k) {
    var b = BASE[k] || {}, seen = b.xpGot || [];
    return (b.xpLeft || 0) + entries(k).reduce(function (n, e) { return n + (seen.indexOf(e.a) >= 0 || e.t < (b.born || 0) ? 0 : e.n); }, 0);
  }
  function give(ks, n, why, a) { a = a || newId(); ks.forEach(function (k) { addXp(k, { a: a, n: n, t: Date.now(), w: line(why, 120) }); }); return a; }

  // ------------------------------------------------------------ relics
  function bare(x) { return x.toLowerCase().replace(/\(.*?\)/g, "").replace(/^the /, "").trim().replace(/^(angel|devil)s$/, "$1"); }
  function whoIs(h) {
    var trees = h.abil.concat(h.form ? [h.form] : []).map(function (n) { var s = afx(n); return s && s.g === "s" ? s.src : ""; });
    return [h.disc, h.origin, h.path && h.path + " Path"].concat(trees, h.forms && h.forms.length ? h.forms.map(function (n) { return (afx(n) || {}).src; }) : []).filter(Boolean).map(bare);
  }
  function among(list, me) { return list.split(/, and |, /).some(function (x) { return !!x.trim() && me.indexOf(bare(x)) >= 0; }); }
  // the relic knows them ("yes"), fights them ("no"), or neither
  function resonance(h, r) {
    var m = D.materials[r.material] || { resonant: "", dissonant: "" }, me = whoIs(h);
    if (/^Everyone/.test(m.resonant) || among(r.resonates, me) || among(m.resonant, me)) return "yes";
    return among(r.dissonant || "", me) || among(m.dissonant || "", me) ? "no" : "";
  }
  function price(p) { return p.type === "Legend" ? D.legendCost : p.tier + 2; }
  function powersOf(r, names) { return r.powers.filter(function (p) { return names.indexOf(p.name) >= 0; }); }
  function giftOf(r, names) { var g = powersOf(r, names).filter(function (p) { return p.tier === 1; })[0]; return g ? g.name : ""; }
  function worth(r, names) { var g = giftOf(r, names); return powersOf(r, names).reduce(function (n, p) { return n + (p.name === g ? 0 : price(p)); }, 0); }
  // why a power can't be awakened, or ""
  function lock(k, r, names, p) {
    var h = BASE[k];
    if (p.tier > (h.T || 1)) return "Needs Tier " + ROMAN[p.tier];
    if (resonance(h, r) === "no" && p.tier > 2) return "This relic fights them: nothing above Tier II";
    for (var i = 0; i < p.needs.length; i++) if (!p.needs[i].some(function (n) { return names.indexOf(n) >= 0; })) return "Needs " + p.needs[i].join(" or ");
    var c = worth(r, names.concat(p.name)) - worth(r, names);
    return c > Math.max(0, left(k)) ? "Costs " + c + " XP" : "";
  }
  // those whose Tier and needs still hold (a hero can change under a relic)
  function awake(h, r, names) {
    var out = powersOf(r, names).map(function (p) { return p.name; }), n;
    do {
      n = out.length;
      out = out.filter(function (x) { var p = named(r.powers, x); return p.tier <= (h.T || 1) && p.needs.every(function (g) { return g.some(function (y) { return out.indexOf(y) >= 0; }); }); });
    } while (out.length < n);
    return out;
  }
  // two relics can have a power with the same name as something else: play mode's own name for it
  function idOf(r, n) { return afx(n + " (relic)") && api.dup(r.name, n) ? n + " (relic)" : n; }

  // ------------------------------------------------------------ dressing a hero
  // what changes a hero, or null: { g: [items, with their powers as pw], aside }
  function wearOf(k) {
    var p = packOf(k), g = p.on.map(function (id) { var it = byId(p, id), o = { k: it.k, of: it.of, n: it.n, i: it.id }; if (it.tags) o.tags = it.tags; if (it.k === "relic") o.pw = awake(BASE[k], entry(it), p.woke[id] || []); return o; });
    if (p.plain && !g.some(function (o) { return o.i !== p.off && slotOf(o) === "weapon"; })) g.push(plainOf(k, p));
    // and what they carry that could go in the other hand
    var more = p.items.filter(function (it) { return it.k === "shield" || it.k === "weapon" && p.on.indexOf(it.id) < 0 && gearOf(it).tags.indexOf("Two-handed") < 0; }).map(function (it) { var o = { k: it.k, of: it.of, n: it.n, i: it.id }; if (it.tags) o.tags = it.tags; return o; });
    return g.length || p.aside.length || more.length || p.off ? { g: g, aside: p.aside, more: more, off: p.off } : null;
  }
  // the weapon on their sheet, which in the arena is the plain one, with the tags it has now
  function plainOf(k, p) { var w = handed(BASE[k]); return w && { k: "plain", i: "plain", of: "", n: w.name, size: w.size, ranged: w.ranged, tags: p.plain || w.tags, kinds: BASE[k].kinds || [] }; }
  // ---- changing a weapon's tags, in the arena (play-arena.js takes the guilders)
  // the weapons in a hero's hands: { id, name, size, ranged, kinds, tags, hit, edge, relic, off }, the main one first
  function inHand(k) {
    var p = packOf(k), h = HEROES[k], held = (gripped(h).off || {}), main = p.on.map(function (id) { return byId(p, id); }).filter(function (x) { return slotOf(x) === "weapon" && x.id !== p.off; })[0] || plainOf(k, p), off = held.k === "weapon" && byId(p, held.id);
    function say(it, o) { var g = gearOf(it), n = numbers(g), r = it.k === "relic"; return { id: it.id || it.i, name: nameOf(it), size: g.size, ranged: g.ranged, kinds: g.kinds, tags: g.tags.slice(), hit: n.hit, edge: n.edge + (r ? 1 : 0), relic: r, off: o }; }
    return (main ? [say(main, false)] : []).concat(off ? say(off, true) : []);
  }
  // why this tag can't go on a weapon from inHand, or why it can't come off it; "" if it can
  function tagWhy(w, t) {
    if (w.relic) return "A relic's tags can't be changed.";
    if (w.tags.indexOf(t) >= 0) return t === "Gun" ? "A gun stays a gun." : "";
    if (!has(TAGS, t)) return "There's no such tag.";
    if (TAGS[t] && !(TAGS[t] === FAR && w.ranged)) return TAGS[t];
    if (t === "Thrown" && w.ranged) return "It's ranged already.";
    if (t === "Thrown" && w.kinds.indexOf("Unarmed") >= 0) return "You can't throw your own hands.";
    return w.off && (t === "Two-handed" || TAGS[t] === FAR && t !== "Point-Blank") ? "Only a main weapon can have it." : "";
  }
  // put these tags on a weapon they hold. Returns { why } or { n: how many are new }
  function retag(k, id, tags) {
    var w = inHand(k).filter(function (x) { return x.id === id; })[0], now = cleanTags(tags), why = "";
    if (!w) return { why: "That weapon isn't in hand any more." };
    if (!Array.isArray(tags) || now.length !== tags.length) return { why: "A weapon has two tags at most." };
    w.tags.filter(function (t) { return now.indexOf(t) < 0; }).concat(now).forEach(function (t) { why = why || tagWhy(w, t); });
    if (why) return { why: why };
    return { n: now.filter(function (t) { return w.tags.indexOf(t) < 0; }).length, go: function () {
      both(function (P) { var q = P(k), x = byId(q, id); if (id === "plain") q.plain = now.slice(); else if (x) x.tags = now.slice(); });
      done();
    } };
  }
  // ---- the other hand
  var NOHAND = { k: "empty", id: "none", name: "", tags: [], kinds: [] }, FULL = { k: "full", id: "full", name: "", tags: [], kinds: [] };
  function two(tags) { return tags.indexOf("Two-handed") >= 0; }
  function mainOf(h) { var g = handed(h); return { tags: g ? g.tags : [], kinds: h.kinds || h.atags || [], ranged: !!g && g.ranged }; }
  // what their own sheet puts there, and whatever else on it could go there
  function ownHand(b) {
    var out = [], o = b.off, r = named(D.relics, b.relic), pw = (b.relicPw || []).concat(b.relicTrait || []);
    if (o && o.k !== "empty" && o.k !== "full" && o.k !== "relic") out.push(Object.assign({}, o, { id: "own", pw: b.relicAt === "shield" && o.k === "shield" ? pw : [] }));
    if (b.relicAt === "shield" && !(o && o.k === "shield")) out.push({ k: "shield", id: "ownrel", name: r ? r.name : "Relic shield", tags: [], kinds: [], pw: pw });
    if (b.relicAt === "held") out.push({ k: "relic", id: "ownrel", name: o && o.k === "relic" && o.name || b.relic || "Relic", tags: [], kinds: [], pw: pw });
    return out;
  }
  // everything a hero could have in the other hand, and which of them they start with
  function hands(h, list, want) {
    var m = mainOf(h), full = two(m.tags);
    h.offs = [full ? FULL : NOHAND].concat(list.filter(function (o) { return o.k !== "weapon" || !full; }));
    h.off = full ? FULL : h.offs.filter(function (o) { return o.id === want; })[0] || NOHAND;
    return h;
  }
  function gripped(b) { return b.offs ? b : hands(b, ownHand(b), b.off && b.off.k === "relic" ? "ownrel" : "own"); }
  // what a thing in the other hand gives, over what the main weapon has already. A second weapon adds its tags only if it's Paired
  function gives(m, o) {
    var g = { Def: o.k === "shield" ? 1 : 0, atags: [] }, t = function (n) { return o.k === "weapon" && o.tags.indexOf(n) >= 0 && m.tags.indexOf(n) < 0; };
    if (o.k !== "weapon" || o.tags.indexOf("Paired") < 0) return g;
    g.atags = o.kinds.concat(["Thrown", "Smashing", "Gun"].filter(t)).filter(function (x) { return m.kinds.indexOf(x) < 0; });
    [["Piercing", "pierce"], ["Smashing", "smashing"], ["Hooked", "hooked"], ["Flexible", "flexible"], ["Pulling", "pulling"], ["Balanced", "balanced"], ["Gun", "gun"], ["Defensive", "defensive"], ["Chopping", "chopping"]].forEach(function (x) { if (t(x[0])) g[x[1]] = 1; });
    return g;
  }
  // put it on a hero or a unit (sign 1), or take it off again (-1)
  function lend(x, g, sign) {
    var on = sign > 0;
    x.Def += sign * g.Def; if (g.gun) x.edge += sign; if (g.balanced) x.feintCost = (x.feintCost || 2) - sign;
    if (g.pierce) x.pierce = on ? 1 : 0;
    ["smashing", "hooked", "flexible", "pulling", "defensive", "chopping"].forEach(function (k) { if (g[k]) x[k] = on; });
    if (g.atags.length) x.atags = on ? (x.atags || []).concat(g.atags.filter(function (t) { return (x.atags || []).indexOf(t) < 0; })) : (x.atags || []).filter(function (t) { return g.atags.indexOf(t) < 0; });
  }
  function offText(o) { return !o || o.k === "empty" || o.k === "full" ? "" : o.k === "weapon" ? (o.name || "Second weapon") + (o.tags.length ? " (" + o.tags.join(", ") + ")" : "") : o.name || "Shield"; }
  function gearSays(h, off) { var t = offText(off || h.off); return (h.gear || "") + (t ? (/[.]$/.test(h.gear || "") ? "" : ".") + " Other hand: " + t + "." : ""); }
  var ARM = /\b(no|light|medium|heavy) armour\b/i;
  function handed(b) {
    var m = /^(.*?) \((Light|Medium|Heavy)(, ranged)?(?:; ([^)]*))?\)(.*)$/.exec(b.gear || "");
    if (!m) return null;
    var a = ARM.exec(m[5]);
    return { name: m[1], size: m[2], ranged: !!m[3], tags: m[4] ? m[4].split(", ") : [], rest: m[5], weight: a ? a[1].charAt(0).toUpperCase() + a[1].slice(1).toLowerCase() : "None" };
  }
  function numbers(w) {
    var s = named(D.sizes, w.size) || D.sizes[1], t = function (n) { return w.tags.indexOf(n) >= 0 ? 1 : 0; };
    return { edge: s.edge + t("Two-handed") + t("Gun"), hit: s.hit, reach: w.ranged ? (t("Flame") || t("Scattershot") ? 1 : w.size === "Light" ? 2 : 3) : 0, balanced: t("Balanced") };
  }
  function armorAdd(weight) { var a = named(D.armour, weight); return a ? a.armor : 0; }
  function bonus(h, x, sign) {
    if (!x) return;
    h.edge += sign * (x.edge || 0); h.guard += sign * (x.guard || 0);
    h.armor = Math.max(0, h.armor + sign * (x.armor || 0));
    var hp = sign * (x.hpPerTier || 0) * h.T;
    if (hp) { h.vigmax = Math.max(0, h.vigmax + Math.floor((h.HP + hp) / 4) - Math.floor(h.HP / 4)); h.HP += hp; }
  }
  function dress(b, w) {
    gripped(b);
    if (!w || !w.g) return b;
    // a relic weapon in the other hand, unless the main one leaves no room for it
    var side = w.off && w.g.filter(function (it) { return it.i === w.off && sideArm(it); })[0];
    if (side) {
      var mw = w.g.filter(function (it) { return it !== side && slotOf(it) === "weapon"; })[0], mg0 = mw ? gearOf(mw) : handed(b);
      if (mg0 && (two(mg0.tags) || !!mg0.ranged !== !!gearOf(side).ranged || mg0.shield || mg0.pair)) { w = Object.assign({}, w, { g: w.g.filter(function (it) { return it !== side; }), off: "" }); side = null; }
    }
    var h = Object.assign({}, b, { abil: b.abil.slice(), loadout: b.loadout.slice(), atags: (b.atags || []).slice(), wearing: JSON.stringify(w) }), was = handed(b);
    h.T = b.T || 1;
    lend(h, gives(mainOf(b), b.off), -1); // the sums below are for an empty hand
    if (b.plan) { h.plan = {}; Object.keys(b.plan).forEach(function (k) { h.plan[k] = (b.plan[k] || []).slice(); }); }
    var got = {}, worn = [], kit = { abil: [], loadout: [], plan: { actions: [], watch: [], always: [] } }, reso = {}, loot = 0;
    w.g.forEach(function (it) { var s = slotOf(it); if (it === side) { loot++; return; } if (s === "weapon" || s === "armour") got[s] = it; else worn.push(it); if (it.k === "relic") loot++; });
    // their own relic, if it's the weapon or armour they've put away
    var own = b.relicAt ? 1 + (b.relicsOther || 0) : b.relicsOther || 0, drop = b.relicAt && got[b.relicAt];
    if (drop) {
      var out = (b.relicPw || []).concat(b.relicTrait || []), keep = function (n) { return out.indexOf(n) < 0; }, mine = named(D.relics, b.relic);
      h.abil = h.abil.filter(keep); h.loadout = h.loadout.filter(keep);
      Object.keys(h.plan || {}).forEach(function (k) { h.plan[k] = h.plan[k].filter(function (x) { return keep(x.name); }); });
      if (mine) powersOf(mine, b.relicPw || []).forEach(function (p) { bonus(h, p.bonus, -1); });
      h.relic = ""; h.resonant = false;
    }
    if (got.weapon) { h.kinds = gearOf(got.weapon).kinds; h.wpnRelic = got.weapon.k === "relic"; h.mainPw = h.wpnRelic ? (got.weapon.pw || []).map(function (n) { return idOf(entry(got.weapon), n); }) : []; }
    if (got.weapon) {
      var g = gearOf(got.weapon), n = numbers(g), o = was ? numbers(was) : { edge: 0, hit: h.hit, reach: h.reach, balanced: 0 };
      h.edge += n.edge - o.edge + (got.weapon.k === "relic" ? 1 : 0) - (b.wpnRelic ? 1 : 0); h.hit += n.hit - o.hit;
      h.reach = h.reach === o.reach ? n.reach : Math.max(h.reach, n.reach);
      if (n.balanced !== o.balanced) h.feintCost = Math.max(1, (h.feintCost || 2) + (o.balanced ? 1 : -1));
      h.pierce = g.tags.indexOf("Piercing") >= 0 ? 1 : 0; h.smashing = g.tags.indexOf("Smashing") >= 0;
      h.atags = g.kinds.concat(g.tags.filter(function (t) { return t === "Thrown" || t === "Smashing" || t === "Gun"; }));
    }
    if (got.armour) h.armor = Math.max(0, h.armor + armorAdd(gearOf(got.armour).weight) - armorAdd(was ? was.weight : "None") + (got.armour.k === "relic" ? 1 : 0) - (b.armRelic ? 1 : 0));
    var gw = got.weapon && gearOf(got.weapon), rest = was ? was.rest : ", " + (b.gear || ""), aw = got.armour && nameOf(got.armour) + " (" + gearOf(got.armour).weight.toLowerCase() + " armour)";
    if (aw) rest = ARM.test(rest) ? rest.replace(ARM, aw) : ", " + aw + rest;
    h.gear = (gw ? nameOf(got.weapon) + " (" + gw.size + (gw.ranged ? ", ranged" : "") + (gw.tags.length ? "; " + gw.tags.join(", ") : "") + ")" : was ? b.gear.slice(0, b.gear.length - was.rest.length) : "") + rest;
    if (!gw && !was) h.gear = h.gear.replace(/^, /, "");
    if (worn.length) h.gear = h.gear.replace(/\.?$/, "") + ". Also " + worn.map(nameOf).join(", ") + ".";
    // the other hand
    var mg = got.weapon && gearOf(got.weapon), mine2 = ownHand(b).filter(function (o) { return !(drop && o.pw && o.pw.length); }), ms = mainOf(h), pws = function (it) { var r = entry(it); return (it.pw || []).map(function (n) { return idOf(r, n); }).concat(r.material + " trait"); };
    if (mg && mg.shield) mine2.push({ k: "shield", id: "with", name: "Its own shield", tags: [], kinds: [], pw: [] });
    if (mg && mg.pair) mine2.push({ k: "weapon", id: "with", name: "The other one", size: mg.size, tags: mg.tags, kinds: mg.kinds, pw: [], relic: true });
    mine2 = mine2.filter(function (o) { return o.k !== "weapon" || o.id === "with" || !was || was.ranged === ms.ranged; });
    w.g.concat(w.more || []).forEach(function (it) {
      var s = slotOf(it), g2;
      if (s === "held" || s === "shield") mine2.push({ k: s === "held" ? "relic" : "shield", id: it.i, name: nameOf(it), tags: [], kinds: [], pw: it.k === "relic" ? pws(it) : [] });
      else if (s === "weapon" && it !== got.weapon && (g2 = gearOf(it)).ranged === ms.ranged) mine2.push({ k: "weapon", id: it.i, name: nameOf(it), size: g2.size, tags: g2.tags, kinds: g2.kinds, pw: it.k === "relic" ? pws(it) : [], relic: it.k === "relic" });
    });
    // a relic that's worn keeps its material's trait awake, whatever is in the hand
    var awakeToo = []; w.g.forEach(function (it) { if (it.k === "relic" && it !== side && !/^(held|shield)$/.test(slotOf(it))) awakeToo = awakeToo.concat(pws(it)); });
    if (b.relicAt && !/^(held|shield)$/.test(b.relicAt) && !drop) awakeToo = awakeToo.concat(b.relicTrait || []);
    mine2.forEach(function (o) { o.pw = (o.pw || []).filter(function (n) { return awakeToo.indexOf(n) < 0; }); });
    hands(h, mine2, w.off || (mg && (mg.shield || mg.pair) ? "with" : b.off.id));
    lend(h, gives(ms, h.off), 1);
    // the powers awake in what they carry, and each material's trait
    w.g.forEach(function (it) {
      if (it.k !== "relic") return;
      var r = entry(it), knows = resonance(b, r) === "yes", trait = r.material + " trait";
      if (h.abil.concat((h.plan && h.plan.always || []).map(function (x) { return x.name; }), kit.abil).indexOf(trait) < 0 && D.materials[r.material]) { kit.abil.push(trait); kit.plan.always.push({ name: trait, sub: r.name, text: D.materials[r.material].trait + "." }); }
      powersOf(r, it.pw || []).forEach(function (p) {
        var id = idOf(r, p.name), act = /^(Active|Gambit|Legend)$/.test(p.type);
        if (h.abil.indexOf(id) >= 0 || kit.abil.indexOf(id) >= 0) return;
        kit.abil.push(id); reso[id] = knows; bonus(h, p.bonus, 1);
        if (act && !/Free/.test(p.slot)) kit.loadout.push(id);
        kit.plan[act ? "actions" : p.type === "Interrupt" ? "watch" : "always"].push({ name: id, sub: r.name, text: p.text, slot: p.slot });
      });
    });
    // six abilities at most, their own first unless they've put some aside
    var ready = h.loadout.concat(kit.loadout).filter(function (n) { return w.aside.indexOf(n) < 0; });
    h.over = Math.max(0, ready.length - Math.max(SLOTS_MAX, b.loadout.length)); h.could = h.loadout.concat(kit.loadout);
    if (h.over) ready = ready.slice(0, ready.length - h.over);
    var idle = h.could.filter(function (n) { return ready.indexOf(n) < 0; });
    if (h.plan && h.plan.actions) h.plan.actions = h.plan.actions.filter(function (x) { return idle.indexOf(x.name) < 0; });
    kit.plan.actions = kit.plan.actions.filter(function (x) { return idle.indexOf(x.name) < 0; }); kit.loadout = kit.loadout.filter(function (n) { return idle.indexOf(n) < 0; });
    h.loadout = ready; h.resoOf = reso;
    if (kit.abil.length) {
      if (b.custom) {
        h.abil = h.abil.concat(kit.abil);
        if (h.plan) Object.keys(kit.plan).forEach(function (k) { h.plan[k] = (h.plan[k] || []).concat(kit.plan[k]); });
      } else h.lootKit = Object.assign(kit, { custom: true, only: true, form: "", disc: b.disc, relic: "", resonant: false, resoOf: reso, gear: h.gear, atags: h.atags });
    }
    // attunement: the first relic is free, each one more costs 1 starting Flame
    var cost = Math.max(0, own - (drop ? 1 : 0) + loot - 1) - (b.relicAt ? own - 1 : own);
    if (cost && b.relicAt || cost > 0) { h.slow = b.F - cost < 0; h.F = Math.max(0, b.F - cost); }
    return h;
  }
  function put(k, w) {
    var b = BASE[k], j = w ? JSON.stringify(w) : undefined, was = HEROES[k];
    if (was && was.from === b && was.wearing === j) return false;
    if (!w && was === b) return false;
    HEROES[k] = dress(b, w);
    if (HEROES[k] !== b) HEROES[k].from = b; // the same hero, dressed the same way, needs no second look
    return true;
  }
  // every hero in what they wear now (in a lesson, in what they started with, or what it gives them: TUT.wear)
  function regear() {
    var p = packs();
    Object.keys(BASE).forEach(function (k) {
      if (!HEROES[k]) { delete BASE[k]; return; }
      if (HEROES[k].net) BASE[k].net = true;
      put(k, TUT.on ? TUT.wear && TUT.wear[k] || null : p[k] ? wearOf(k) : null);
    });
  }
  // a fight that was saved, or comes from the host: its heroes in what they wore for it
  function wore(units) {
    var any = false;
    units.forEach(function (u) { if (u.side === "pc" && !u.crew && !u.lieut && !u.summon && BASE[u.key]) any = put(u.key, u.wear || null) || any; });
    return any;
  }
  // a hero goes into a fight
  function arm(u, k) {
    if (TUT.on) return;
    u.wear = wearOf(k); u.bag = brought(k).map(function (it) { return { id: it.id, of: it.of, n: it.n, spell: it.spell }; });
    u.noKit = !u.bag.length && !!BASE[k].noKit;
  }

  function hand(u, x) {
    if (x.k !== "use" || entry(x).out || (u.bag = u.bag || []).filter(function (b) { return !b.used; }).length >= BRING) return;
    u.bag.push({ id: x.id, of: x.of, n: x.n, spell: x.spell }); u.noKit = false;
  }
  // a fight picks up from its last save: what the game master gave or took back since then still counts
  function late(units, at) {
    units.forEach(function (u) {
      if (u.side !== "pc" || !BASE[u.key] || !u.bag) return;
      var its = packOf(u.key).items, own = function (id) { return its.filter(function (x) { return x.id === id; })[0]; };
      u.bag = u.bag.filter(function (x) { return /^own:/.test(x.id) || own(x.id); }); // own: from a sheet, in a fight saved before January 2027
      cleanGave(UI.setup.gave).reverse().forEach(function (g) {
        if (g.t > at) g.ids.forEach(function (y) { var x = y[0] === u.key && own(y[1]); if (x && !u.bag.some(function (b) { return b.id === x.id; })) hand(u, x); });
      });
    });
  }

  // ------------------------------------------------------------ changing things
  function camp() { return NET.guest ? !!far.camp : !!UI.setup.camp && !UI.setup.camp.arena; } // is there a party's list? The arena has nowhere to show one
  function inFight() { var G = api.state(); return !!(G && !G.over && UI.screen === "play" && !TUT.on); }
  function team() { return Object.keys(UI.setup.party).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && HEROES[k]; }); }
  // a lost fight can be played again from before it: what changes now has to change there too
  function both(fn) {
    var r = UI.setup.camp, sets = [packs()].concat(r && r.snap && isObj(r.snap.packs) ? [r.snap.packs] : []);
    sets.forEach(function (P) { fn(function (k) { return P[k] = cleanPack(P[k]); }); });
  }
  function without(l, x) { return l.filter(function (y) { return y !== x; }); }
  function handEmpty(k) { var h = HEROES[k]; return !!h && gripped(h).off.k === "empty"; }
  // Every change: what the bags and the award panel do, here or in a friend's hands. Returns why not, or "".
  function op(m) {
    var k = String(m.k || ""), id = String(m.id || ""), p, it, r;
    if (m.op === "award" || m.op === "undo") return m.op === "award" ? award(m) : takeBack(String(m.a));
    if (m.op === "found") return handOver(+m.i, String(m.to));
    if (inFight()) return "Gear changes between fights.";
    if (!has(BASE, k)) return "That hero has gone.";
    p = packOf(k); it = byId(p, id);
    if (m.op === "aside") both(function (P) { var q = P(k), n = String(m.n); q.aside = q.aside.indexOf(n) >= 0 ? without(q.aside, n) : q.aside.concat(n).slice(-20); });
    else if (m.op === "stay") both(function (P) { var q = P(k); q.stay = q.stay.indexOf(id) >= 0 ? without(q.stay, id) : q.stay.concat(id).slice(-40); });
    else if (m.op === "hand" && sideArm(it)) { // a relic weapon: attuned, and in the other hand
      var h0 = Object.assign({}, p, { off: "", on: without(p.on, id) }), mw = h0.on.map(function (x) { return byId(p, x); }).filter(function (x) { return slotOf(x) === "weapon" && x.id !== p.off; })[0], mg = mw ? gearOf(mw) : plainOf(k, p);
      if (!mg) return "They have no main weapon to go with it: wield it instead.";
      if (two(mg.tags) || mg.shield || mg.pair) return "Both hands are on their main weapon.";
      if (!!mg.ranged !== !!gearOf(it).ranged) return "Two weapons have to be both melee, or both ranged.";
      var on1 = h0.on.filter(function (x) { return x !== p.off || !sideArm(byId(p, x)); }).concat(id);
      if (tooMany(k, Object.assign({}, p, { off: id }), on1)) return BASE[k].name + " can't attune to more than three relics. End another attunement first.";
      both(function (P) { var q = P(k); if (!byId(q, id)) return; q.on = on1.slice(); q.off = id; });
    }
    else if (m.op === "hand") {
      if (gripped(HEROES[k]).off.k === "full") return "Both hands are on a Two-handed weapon.";
      if (!HEROES[k].offs || !HEROES[k].offs.some(function (o) { return o.id === id; })) return "They can't hold that now.";
      both(function (P) { var q = P(k); if (sideArm(byId(q, q.off))) q.on = without(q.on, q.off); q.off = id === (BASE[k].off || {}).id && id !== "none" ? "" : id; });
    }
    else if (m.op === "spell") {
      if (!named(SPELLS, m.n)) return "That spell can't go on a talisman.";
      both(function (P) { var q = P(k), x = byId(q, id); if (x) { if (x.of === "Paper talisman") x.spell = m.n; } });
    }
    else if (m.op === "mark" || m.op === "growth") both(function (P) { var q = P(k), n = +m.n > 0 ? 1 : -1; if (m.op === "growth") q.growths = whole(q.growths + n, 9); else mark(q, n, k); });
    else if (m.op === "take") return take(k, p, id);
    else if (!it) return "That's no longer in the bag.";
    else if (m.op === "on") {
      if (!slotOf(it)) return "";
      if (tooHeavy(k, it)) return nameOf(it) + " is too heavy for " + BASE[k].form + ", the stance " + BASE[k].name + " starts in." + (api.isCustom(k) ? " They can start in another one, picked in the character creator." : "");
      if (tooMany(k, p, putOn(p, it))) return BASE[k].name + " can't attune to more than three relics. End another attunement first." + (BASE[k].relicsOther ? " Their character sheet lists " + many(BASE[k].relicsOther, "other relic") + " they're attuned to." : "");
      both(function (P) { var q = P(k); if (!byId(q, id)) return; var was = q.off; q.on = putOn(q, it); if (was === id) { q.off = "none"; q.on = putOn(q, it); } if (/^(held|shield)$/.test(slotOf(it)) && handEmpty(k)) q.off = id; });
    }
    else if (/^(off|drop|give)$/.test(m.op) && tooMany(k, p, without(p.on, id))) return "Without " + nameOf(it) + ", " + BASE[k].name + " takes up their own relic again, and that's more than three. End another attunement first.";
    else if (m.op === "off") both(function (P) { var q = P(k); q.on = without(q.on, id); if (q.off === id && it.k === "relic") q.off = ""; });
    else if (m.op === "drop") both(function (P) { var q = P(k); q.on = without(q.on, id); q.items = q.items.filter(function (x) { return x.id !== id; }); });
    else if (m.op === "give") {
      var to = String(m.to);
      if (to === "party" ? !UI.setup.camp : to === k || team().indexOf(to) < 0) return "They aren't in the party.";
      if (to !== "party" && packOf(to).items.length >= MAXITEMS) return BASE[to].name + " can't carry more.";
      both(function (P) { var q = P(k), x = byId(q, id); if (!x) return; q.on = without(q.on, id); q.items = q.items.filter(function (y) { return y !== x; }); if (to !== "party") P(to).items.push(x); });
      if (to === "party") UI.setup.camp.bag = (UI.setup.camp.bag || []).concat(it).slice(-60);
    }
    else if (m.op === "wake" || m.op === "sleep") {
      r = it.k === "relic" && entry(it); var pw = r && named(r.powers, m.n), had = p.woke[id] || [], now, c; if (!pw) return "";
      if (m.op === "wake") {
        if (p.on.indexOf(id) < 0) return "Attune to it first.";
        if (had.indexOf(m.n) >= 0) return "";
        c = lock(k, r, had, pw); if (c) return c + ".";
        now = had.concat(m.n);
      } else now = awake(BASE[k], r, without(had, m.n));
      c = worth(r, now) - worth(r, had);
      both(function (P) { var q = P(k); if (now.length) q.woke[id] = now; else delete q.woke[id]; });
      if (c) give([k], -c, (c > 0 ? "Awakened " : "Put back to sleep: ") + m.n + ", " + nameOf(it));
    } else return "";
    done(); return "";
  }
  // ---- devil liquor and medicine
  function limit(k) { return api.resolve(BASE[k]); }
  // marks on a pack: more than their Resolve run together into a growth
  function mark(q, n, k) { q.marks = whole(q.marks + n, 30); if (q.marks <= limit(k)) return false; q.marks = 0; q.growths = whole(q.growths + 1, 9); return true; }
  function kissWords(q, k) { return q.marks + " of " + limit(k) + " marks of the Devil's Kiss" + (q.growths ? " and " + many(q.growths, "growth") : ""); }
  function owned(q) { return q.growths >= 3 ? " Three growths: the devil owns them now." : ""; }
  // the Wounds and Scars too: a lost fight that's played again starts from after the medicine
  function kept(f, fn) { var r = UI.setup.camp; [UI.setup].concat(r && r.snap && isObj(r.snap.packs) ? [r.snap] : []).forEach(function (o) { o[f] = o[f] || {}; fn(o[f]); }); }
  // Taken between fights: play mode does the Wounds, Scars and marks, and the table the rest. Returns what happened.
  function take(k, p, id) {
    var it = useItems(p).filter(function (x) { return x.id === id; })[0], nm = BASE[k].name, w = (UI.setup.wounds || {})[k] || 0, say, n = 0, r;
    if (!it || !drinkable(it)) return "That's no longer in the bag.";
    if (swallowed(it.of) && fasts(k)) return nm + " gave up Food, and can't swallow it.";
    if (it.of === "Pilgrim's wraps") {
      if (!UI.setup.hp || !(UI.setup.hp[k] > 0)) return nm + " has no HP to get back" + (UI.setup.camp && UI.setup.camp.arena ? "." : ": in play mode only the arena carries damage from one fight to the next.");
      if (p.mend) return nm + " has had one since the last fight.";
      if (UI.setup.hp[k] >= 4 - w) return nm + "'s HP is as high as their Wounds allow.";
      r = d6() + 1; say = nm + " winds the wraps tight and heals " + r + " HP.";
    } else if (it.of === "Pale liquor") {
      if (!w || p.paled) return w ? "Pale liquor clears a Wound once an adventure (until downtime)." : nm + " has no Wound for it to clear.";
      if (w >= 4) return "At four Wounds it takes more than liquor.";
      kept("wounds", function (o) { if (o[k] > 1) o[k]--; else delete o[k]; }); r = d6(); n = r === 6 ? 2 : 1; say = nm + " drinks, and a Wound closes. " + GROWS[r];
    } else if (it.of === "Tiger and Wolf Killing Medicine") {
      var scar = (BASE[k].T || 1) < 3 || p.pilled;
      kept("wounds", function (o) { delete o[k]; }); kept("halo", function (o) { delete o[k]; });
      // the Scar: their nerve, or whatever else they can still lose
      var can = scar ? api.scarsFor(k) : [], got = can.length ? api.newScar(k, (can.filter(function (s) { return s.id === "nerve"; })[0] || can.filter(function (s) { return s.id !== "debt"; })[0] || can[0]).id) : null, si = got && api.scarInfo(got.id);
      if (scar) kept("scars", function (o) { o[k] = si ? si.name : "a Scar"; });
      if (got) { kept("scarred", function (o) { o[k] = (Array.isArray(o[k]) ? o[k] : []).concat(got); }); if (got.id === "debt") kept("debt", function (o) { o[k] = (o[k] || 0) + 1; }); }
      say = nm + " screams all night, and wakes with no Wounds and five days fewer to live." + (scar ? " Their heart nearly burst: a Scar" + (si ? ", " + si.name + ". " + si.cost(BASE[k].T || 1, got) : ".") : "");
    } else if (!/liquor$/.test(it.of)) say = nm + " uses it. " + entry(it).text + ".";
    else { n = /liquor$/.test(it.of) && it.of !== "Ebon liquor" ? 1 : 0; say = nm + " drinks it. " + entry(it).text + "."; }
    both(function (P) {
      var q = P(k); q.items = q.items.filter(function (x) { return x.id !== id; });
      if (it.of === "Pale liquor") q.paled = true; if (/Medicine$/.test(it.of)) q.pilled = true;
      if (n) mark(q, n, k); if (r && it.of === "Pilgrim's wraps") q.mend = r;
    });
    done(); p = packOf(k);
    return say + (n ? " Now " + kissWords(p, k) + "." + owned(p) : "");
  }
  // HP from pilgrim's wraps, for the start of the next fight
  function mended(k) { return UI.setup.packs && isObj(UI.setup.packs[k]) ? packOf(k).mend : 0; }
  function drinkable(it) { return it.k === "use" && (entry(it).out || it.of === "Pale liquor"); }
  // downtime: the marks fade, and a new adventure starts
  function rested() { both(function (P) { Object.keys(packs()).forEach(function (k) { var q = P(k); q.marks = 0; q.paled = q.pilled = false; }); }); }
  function done() { if (!inFight()) regear(); api.saveSetup(); }
  function make(v, n, spell) { var i = String(v).indexOf(":"), k = i < 0 ? String(v) : v.slice(0, i); return cleanItem({ k: k, of: i < 0 ? "" : v.slice(i + 1), n: n, spell: spell }); }
  // XP or an item, to one hero, everyone or the party's list
  function award(m) {
    var G = inFight() ? api.state() : null, on = G ? G.units.filter(function (u) { return u.side === "pc" && !u.crew && !u.summon && !u.lieut && BASE[u.key]; }).map(function (u) { return u.key; }) : team();
    var to = m.to === "all" ? on : on.filter(function (k) { return k === m.to; }), rec = { a: newId(), t: Date.now(), to: to }, n = Math.max(1, Math.min(99, Math.round(+m.n) || 0)), why = line(m.why, 100), who, it;
    if (!to.length && !(m.to === "party" && UI.setup.camp && m.what === "item")) return "Pick a hero in the party first.";
    who = m.to === "all" ? "everyone" : m.to === "party" ? "the party" : BASE[m.to].name;
    if (m.what === "xp") {
      give(to, n, why || "From the game master", rec.a); rec.xp = n; rec.x = n + " XP to " + who;
      if (UI.setup.camp && m.to === "all") UI.setup.camp.xp = (UI.setup.camp.xp || 0) + n;
    } else {
      it = make(m.item, line(m.n2, 80), m.spell); if (!it) return "Say what it is.";
      rec.x = fullName(it) + " to " + who; rec.ids = [];
      if (m.to === "party") { UI.setup.camp.bag = (UI.setup.camp.bag || []).concat(it).slice(-60); rec.ids.push(["party", it.id]); }
      to.forEach(function (k) {
        var x = Object.assign({}, it, { id: newId() });
        both(function (P) { P(k).items.push(Object.assign({}, x)); }); rec.ids.push([k, x.id]);
        // in a fight, a one-use item goes straight to hand if there's room
        var u = G && G.units.filter(function (y) { return y.key === k; })[0];
        if (u) hand(u, x);
      });
    }
    if (G) { G.undo = null; G.hist = []; api.log("hand", "The game master gives " + esc(rec.x) + (why ? ": " + esc(why) : "") + "."); }
    if (UI.told) UI.told(rec.x, rec.a, why);
    UI.setup.gave = [rec].concat(cleanGave(UI.setup.gave)).slice(0, 12);
    done(); return "";
  }
  function cleanGave(l) { return (Array.isArray(l) ? l : []).filter(function (g) { return isObj(g) && /^\w{1,40}$/.test(g.a); }).slice(0, 12).map(function (g) { return { a: g.a, t: +g.t || 0, x: line(g.x, 200), xp: Math.max(0, Math.min(99, Math.round(+g.xp) || 0)), to: strings(g.to, 8), ids: (Array.isArray(g.ids) ? g.ids : []).filter(Array.isArray).slice(0, 8).map(function (x) { return [String(x[0]), String(x[1])]; }) }; }); }
  function takeBack(a) {
    if (UI.untold) UI.untold(a);
    var g = cleanGave(UI.setup.gave).filter(function (x) { return x.a === a; })[0], G = inFight() ? api.state() : null; if (!g) return "";
    if (g.xp) {
      give(g.to.filter(function (k) { return BASE[k]; }), -g.xp, "Taken back", g.a + "b");
      if (UI.setup.camp && / to everyone$/.test(g.x)) UI.setup.camp.xp = Math.max(0, (UI.setup.camp.xp || 0) - g.xp);
    }
    g.ids.forEach(function (x) {
      if (x[0] === "party" && UI.setup.camp) UI.setup.camp.bag = (UI.setup.camp.bag || []).filter(function (y) { return y.id !== x[1]; });
      both(function (P) { if (!has(packs(), x[0])) return; var q = P(x[0]); q.on = without(q.on, x[1]); q.items = q.items.filter(function (y) { return y.id !== x[1]; }); });
      if (G) G.units.forEach(function (u) { if (u.bag) u.bag = u.bag.filter(function (y) { return y.id !== x[1]; }); });
    });
    UI.setup.gave = cleanGave(UI.setup.gave).filter(function (x) { return x !== g && x.a !== a; });
    if (G) { G.undo = null; G.hist = []; api.log("hand", "The game master takes back " + esc(g.x) + "."); }
    done(); return "";
  }
  // something on the party's list goes to a hero
  function handOver(i, to) {
    var r = UI.setup.camp, x = r && (r.bag || [])[i]; if (!x || team().indexOf(to) < 0) return "";
    if (packOf(to).items.length >= MAXITEMS) return BASE[to].name + " can't carry more.";
    var it = typeof x === "string" ? cleanItem({ k: "thing", n: x }) : cleanItem(x); if (!it) return "";
    r.bag.splice(i, 1); both(function (P) { P(to).items.push(Object.assign({}, it)); });
    done(); return "";
  }
  // ---- the arena's prizes (play-arena.js)
  // relics a hero could take as a trophy: ones they don't have that help them in the arena's fights, that they can use, and that
  // don't fight them. n is how many heroes are standing: some powers only help beside an ally
  function suits(k, r, n) {
    var b = BASE[k], h = HEROES[k], g = r.gear || {}, own = handed(b), had = packOf(k).items;
    if (b.relic === r.name || had.some(function (it) { return it.of === r.name; }) || resonance(b, r) === "no" || !gift1(k, r, n)) return false;
    if (g.slot === "armour") return !tooHeavy(k, { k: "relic", of: r.name }) && armorAdd(g.weight) + 1 > armorAdd(own ? own.weight : "None") + (b.armRelic ? 1 : 0);
    if (g.slot !== "weapon") return g.slot === "worn" || !own || !two(own.tags); // a held one is no use to someone with both hands full
    // a weapon their own attacks still work with, no worse than the one in hand. One of no kind, such as a hammer or a
    // gun, goes to someone whose own weapon is the same
    var any = function (l) { return (l || []).some(function (x) { return (h.atags || []).indexOf(x) >= 0; }); }, gun = function (w) { return (w.tags || []).indexOf("Gun") >= 0; };
    if (!own || !!g.ranged !== own.ranged || !((g.kinds || []).length ? any(g.kinds) : !any(["Bladed", "Unarmed", "Bow"]) && gun(g) === gun(own))) return false;
    var w = numbers(g), o = numbers(own);
    return w.edge + 1 >= o.edge + (b.wpnRelic ? 1 : 0) && w.reach >= o.reach;
  }
  // Can this part of a power come up for this hero, whatever foes and floor the arena sends? Not if it waits for
  // something the arena rarely has (devils, poison, foes in hiding, one kind of ground), asks about the story, or
  // needs an ally, a spell or a weapon they don't have.
  var RARE = ["devil", "angel"], RARETAG = ["lampLight", "seeHidden", "seeShort", "nofire", "nohaz"], RAREST = ["Poisoned", "Blinded"];
  function helps(k, r, x, n) {
    var h = HEROES[k], g = r.gear || {}, c = x.if || [], on = function (f) { return c.indexOf(f) >= 0; };
    if (c.some(function (f) { return RARE.indexOf(f) >= 0; }) || c.some(function (f) { return /^fact:/.test(f); }) || on("resonant") && resonance(BASE[k], r) !== "yes") return false;
    if (n < 2 && (x.x === "aura" || has(x, "aura") || /^ally/.test(x.on || "") || /^(ally|their)/.test(x.what || "") || x.what === "hatredAll" || on("higher"))) return false;
    if (x.what === "ask" || x.what === "nohaz" || x.x === "nodiff" || x.x === "tag" && RARETAG.indexOf(x.k) >= 0) return false;
    if (x.x === "immune" && x.st.every(function (f) { return RAREST.indexOf(f) >= 0; })) return false;
    if (x.on === "hookHit") return (g.tags || []).indexOf("Hooked") >= 0 || /\bHooked\b/.test(h.gear || "");
    if (x.x === "reach") return Math.max(h.reach || 0, g.slot === "weapon" ? numbers(g).reach : 0) < x.n;
    if (x.x === "cost") return x.to === "Feint" || x.to === "Shove" || h.abil.concat(h.loadout).some(function (a) { var s = afx(a); return !!s && s.col === x.to && !!s.verb && s.c > 0; });
    if (on("noKit")) return (h.atags || []).indexOf("Unarmed") >= 0 && !brought(k).length && !!BASE[k].noKit;
    return true;
  }
  // the Tier I power it wakes with: the first one that play mode runs and that helps this hero (not a style's ability
  // of the same name, such as Breaking Day)
  function gift1(k, r, n) {
    n = n || team().length;
    return r.powers.filter(function (p) {
      var id = idOf(r, p.name), x = afx(id);
      return p.tier === 1 && !!x && x.g !== "s" && /^(full|part)$/.test(x.s) && api.level(id) !== "hand" && (x.fx || []).some(function (f) { return helps(k, r, f, n); });
    })[0] || null;
  }
  // how many of the heroes in ks can each have a different one of these relics
  function fits(ks, names, n) {
    if (!ks.length) return 0;
    var rest = ks.slice(1), best = fits(rest, names, n);
    for (var i = 0; i < names.length && best < ks.length; i++) if (suits(ks[0], named(D.relics, names[i]), n)) best = Math.max(best, 1 + fits(rest, names.filter(function (x, j) { return j !== i; }), n));
    return best;
  }
  // what a trophy offers: as many relics as there are heroes, so that each can take a different one, and two for
  // a hero alone. Ones that know a hero come up more often, and ones a friend already has only if nothing else is
  // left. great: the chance, 0 to 1, that each one is a great relic. One is also drawn when no plain relic is left that
  // works out, so nobody is offered fewer. keep: the ones the gate showed, which stay if they still work out
  function offer(ks, great, keep) {
    var n = ks.length, out = [], got = 0, all = n === 1 ? 2 : n;
    var pool = D.relics.map(function (r) {
      var who = ks.filter(function (k) { return suits(k, r, n); }), had = ks.some(function (k) { return BASE[k].relic === r.name || packOf(k).items.some(function (it) { return it.of === r.name; }); });
      return { n: r.name, great: r.rating > 2, w: !who.length ? -99 : Math.random() * (who.some(function (k) { return resonance(BASE[k], r) === "yes"; }) ? 2 : 1) - (had ? 20 : 0) + ((keep || []).indexOf(r.name) >= 0 ? 50 : 0) };
    }).filter(function (x) { return x.w > -99; });
    var want = Math.random() < (+great || 0), worth = function (x) { return x.w + (x.great === want ? 9 : 0); };
    while (out.length < all && pool.length) {
      pool.sort(function (a, b) { return worth(b) - worth(a); });
      var x = pool.shift(), f = n === 1 ? 0 : fits(ks, out.concat(x.n), n);
      if (n === 1 || f > got) { out.push(x.n); got = f; want = Math.random() < (+great || 0); } // the next one rolls afresh
    }
    return out;
  }
  // a relic as it's offered to the heroes in ks: who can take it, and each power it could wake with
  function trophy(name, ks) {
    var r = named(D.relics, name), t = r && { name: r.name, item: r.item, material: r.material, gear: gearText(r.gear), who: [], wakes: [] };
    if (t) (ks || []).forEach(function (k) {
      if (!suits(k, r, ks.length)) return;
      var g = gift1(k, r, ks.length), w = t.wakes.filter(function (x) { return x.name === g.name; })[0]; t.who.push(k);
      if (w) w.who.push(k); else t.wakes.push({ name: g.name, text: g.text, who: [k] });
    });
    return t;
  }
  function takeTrophy(k, name, n) {
    var r = named(D.relics, name), it = r && cleanItem({ k: "relic", of: name }), p = packOf(k), g, first; if (!it || !BASE[k] || !suits(k, r, n)) return "";
    g = gift1(k, r, n); first = !BASE[k].relic && !p.on.some(function (id) { return byId(p, id).k === "relic"; });
    both(function (P) {
      var q = P(k), s = slotOf(it); q.items.push(Object.assign({}, it)); q.woke[it.id] = [g.name];
      if (first && !tooMany(k, q, putOn(q, it))) { q.on = putOn(q, it); if ((s === "held" || s === "shield") && handEmpty(k)) q.off = it.id; }
    });
    done(); return packOf(k).on.indexOf(it.id) >= 0 ? "on" : "bag";
  }
  function prize(k, of, kind) { var it = make((kind || "use") + ":" + of); if (!it || !BASE[k] || packOf(k).items.length >= MAXITEMS) return false; both(function (P) { P(k).items.push(Object.assign({}, it)); }); done(); return true; }
  // what the arena's shop says about a weapon
  function armSays(w) { var n = numbers(w); return [w.size + (w.ranged ? ", ranged" : ""), "+" + n.hit + " to hit, +" + n.edge + " damage"].concat(w.tags.length ? w.tags.join(", ") : [], w.kinds.length ? w.kinds.join(", ") + " attacks" : []).join(". "); }
  function relicSays(n) { var r = named(D.relics, n); return r ? r.item.charAt(0).toUpperCase() + r.item.slice(1) + ". " + r.material : ""; }
  // the relics it can sell this hero, with the power each wakes with, and the ones they have
  function relicsFor(k, n) {
    var p = packOf(k);
    return D.relics.map(function (r) {
      var it = p.items.filter(function (x) { return x.k === "relic" && x.of === r.name; })[0], g = it ? named(r.powers, (p.woke[it.id] || [])[0]) : suits(k, r, n) && gift1(k, r, n);
      return it || g ? { name: r.name, great: r.rating > 2, rar: rarity(it || { k: "relic", of: r.name }, it && k), says: relicSays(r.name), wake: g ? g.name : "", text: g ? g.text : "", has: !!it, on: !!it && p.on.indexOf(it.id) >= 0 } : null;
    }).filter(Boolean);
  }
  // ---- selling, in the arena (play-arena.js says what it pays)
  // the XP in a relic's powers, which comes back when it's sold
  function invested(k, it) { return it.k === "relic" ? worth(entry(it), packOf(k).woke[it.id] || []) : 0; }
  // out of the bag for good. Returns why not, or ""
  function sold(k, id) {
    var it = byId(packOf(k), id), n = it ? invested(k, it) : 0, why = op({ op: "drop", k: k, id: id }); if (why) return why;
    both(function (P) { delete P(k).woke[id]; });
    if (n) give([k], n, "Put back to sleep: " + nameOf(it) + ", sold");
    done(); return "";
  }
  // XP that went into relics: it stays behind with them, so a copy's original gets it back
  function sunk(k) { return -entries(k).reduce(function (n, e) { return n + (/^(Awakened|Put back to sleep: )/.test(e.w) ? e.n : 0); }, 0); }
  // the fight is over: what was used is gone
  function settle(units) {
    var P = packs();
    units.forEach(function (u) {
      if (isObj(P[u.key]) && P[u.key].mend) P[u.key].mend = 0;
      var used = (u.bag || []).filter(function (x) { return x.used; }).map(function (x) { return x.id; }); if (!used.length && !u.kissed || !BASE[u.key]) return;
      var q = P[u.key] = cleanPack(P[u.key]);
      q.items = q.items.filter(function (x) { return used.indexOf(x.id) < 0; });
      if (u.kissed) {
        var grew = mark(q, u.kissed, u.key); u.kissed = 0;
        api.log(grew ? "dmg" : "info", F.nm(u) + (grew ? "'s marks run together into a <b>growth</b> of the Devil's Kiss" : " carries " + kissWords(q, u.key)) + "." + owned(q));
      }
    });
  }

  // ------------------------------------------------------------ one-use items in a fight
  var F = api.fight, ICON = { "Blade poison": "🧪", "Herbal brew": "🍵", "Fire dust": "🎇", "Smoke pellet": "💨", "Black powder charge": "💣", "Wine of Lam": "🍶", "Paper talisman": "📜", "Breath pearl": "🦪", "Paper martyr": "🎎", "Devil-sneeze salts": "🧂", "Liar's knucklebone": "🎲", "Thief's skyhook": "🪝", "Pocket fortress": "🏯", "Pilgrim's wraps": "🩹", "Bottled furnace": "🏺", "Heaven-fisher's net": "🕸️", "Thunder egg": "🥚", "Grudge nail": "📌", "Bell-metal biscuit": "🍪", "Unforgivable word": "🤬", "Widow's marbles": "🔮", "Bottled silence": "🤐", "Tattletale powder": "👉", "Hungry knot": "🪢", "Undertaker's refund": "🪙", "Pale liquor": "🥛", "Red liquor": "🍷", "Gold liquor": "🥃" };
  function held(u, of, spell) { return (u.bag || []).filter(function (x) { return !x.used && x.of === of && (!spell || x.spell === spell); }); }
  function spend(u, of, spell) { var x = held(u, of, spell)[0]; if (x) x.used = true; return x && x.n || of; }
  // everyone in a zone, friend or foe
  function burst(u, z, n, st, cover) {
    var G = api.state(), there = G.units.filter(function (x) { return x.pos === z && F.alive(x) && !x.gone; });
    if (cover) {
      var Z = F.zones()[z], was = Z.feats.length; Z.feats = Z.feats.filter(function (f) { return f.type !== "cover"; });
      if (Z.feats.length < was) api.log("scene", "The cover at " + esc(Z.name) + " is blown apart.");
    }
    if (!there.length) api.log("info", "Nobody is caught in it.");
    there.forEach(function (x) {
      F.damage(x, Math.max(0, n - F.areaArmor(x)), x.side === u.side ? null : u, { area: true });
      if (st && F.alive(x)) { F.setStatus(x, st, 1, u); if (x.st[st]) api.log("info", F.nm(x) + " is <b>" + st + "</b>."); }
    });
  }
  var READY = []; // what's readied now and goes off later: [item, the unit's key for it, icon, where it's kept, text]
  function boom(tr, u) { var by = F.byId(tr.by); api.log("pc", "The charge goes off at " + esc(F.zones()[tr.z].name) + "."); burst(by, tr.z, F.gv(tr.dmg, by), null, true); return !F.alive(u); }
  function where(o, u, t) { var z = o.dest; return z !== undefined && F.dist(u.pos, z) <= 1 ? z : t && F.dist(u.pos, t.pos) <= 1 ? t.pos : u.pos; }
  function hot(u, z) { var w = api.state().units.filter(function (x) { return x.pos === z && F.alive(x); }); return { foes: w.filter(function (x) { return x.side !== u.side; }), ours: w.filter(function (x) { return x.side === u.side; }) }; }
  // Iron Monks, and students of Pankrash or the Crashing Wave, ignore the curse
  function drinker(u) { var h = HEROES[u.key]; return u.disc === "Iron Monk" || !!h && whoIs(h).some(function (x) { return /pankrash|crashing wave/.test(x); }); }
  // a reader of the Twenty Five Purities who gave up Food can't swallow anything (styles.md, "What it costs")
  function swallowed(of) { return /brew|wine|liquor|biscuit|Medicine$/i.test(of); }
  function fasts(k) { return ((BASE[k] || {}).gave || []).indexOf("Food") >= 0; }
  // What using one costs (equipment.md, Consumables): nothing with a hand free, or else the free move, or an action once that's gone.
  // What's thrown or set always costs an action, and a talisman what its spell does. One item a turn.
  function cost(a, u) { return T().used["one-use item"] ? "one item a turn" : a.spell ? "" : a.thrown ? F.needAct() : F.handFree(u) ? "" : F.moveGone() ? F.needAct() : ""; }
  function pay(a, u) { var t = T(); t.used["one-use item"] = true; if (a.spell) return; if (a.thrown) t.acts--; else if (F.handFree(u)) return; else if (F.moveGone()) t.acts--; else { t.moved = true; t.moreMove = 0; } }
  function tile(of, a) {
    var spell = a.spell, x = named(D.use, of);
    a.id = "use:" + (a.key || of) + (spell ? ":" + spell : ""); a.group = "abil"; a.item = of; a.label = a.label || (spell ? "Talisman: " + spell : of); a.textId = a.id; a.gkind = a.gkind || "util";
    a.show = function (u) { return held(u, of, spell).length > 0; };
    var why = a.avail || function () { return ""; };
    a.avail = function (u, t) { return F.first(held(u, of, spell).length ? "" : "used up", swallowed(of) && fasts(u.key) ? "you gave up Food" : "", cost(a, u), why(u, t)); };
    F.ACTIONS.push(a); F.TEXT[a.id] = "One use. " + (a.text || x && x.text) + ". "; F.ICONS[a.id] = ICON[of] || "🎒"; F.SLOTS[a.id] = a.slot || (a.thrown ? "Action" : "Move");
  }
  tile("Blade poison", { text: "Coat your weapon: your next Strike that hits leaves the target Poisoned", avail: function (u) { return u.coated ? "already coated" : ""; },
    run: async function (u) { pay(this, u); api.log("pc", F.nm(u) + " coats a weapon with " + esc(spend(u, "Blade poison")) + ": the next Strike that hits poisons."); u.coated = true; } });
  tile("Herbal brew", { gkind: "support", avail: function (u) { return u.vig < u.vigmax || Object.keys(u.st).some(F.bad) ? "" : "nothing to heal"; },
    run: async function (u) {
      var sts = Object.keys(u.st).filter(F.bad), n = Math.min(u.T + 2, Math.max(0, u.vigmax - u.vig)), pick = sts.length ? sts[0] : "";
      if (sts.length && u.ctrl === "me") {
        pick = await F.askModal(u, "Herbal brew", "What does it do for " + F.nm(u) + "?", (n ? [{ label: "Gain " + n + " vigor", v: "vigor" }] : []).concat(sts.map(function (s) { return { label: "End " + s, v: s }; }), [{ label: "Back", v: null }]));
        if (!pick) return;
      }
      pay(this, u); var name = esc(spend(u, "Herbal brew"));
      if (pick && pick !== "vigor") { F.clearStatus(u, pick); api.log("pc", F.nm(u) + " drinks " + name + ": " + esc(pick) + " ends."); }
      else { u.vig += n; api.log("pc", F.nm(u) + " drinks " + name + ": +" + n + " vigor."); }
    } });
  function T() { return api.state().turn; }
  var AT = { x: "trap", r: 1 };
  tile("Fire dust", { thrown: true, gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: everyone in the zone, friend or foe, takes 2 damage and is Blinded",
    run: async function (u, t, o) { var z = where(o, u, t); pay(this, u); api.log("pc", F.nm(u) + " throws " + esc(spend(u, "Fire dust")) + " at " + esc(F.zones()[z].name) + "."); burst(u, z, 2, "Blinded"); await F.settle(); } });
  tile("Smoke pellet", { gkind: "support", text: "You and allies at Close become Concealed until you attack",
    run: async function (u) {
      pay(this, u); var who = F.sideOf(u.side).filter(function (x) { return x.pos === u.pos; }); spend(u, "Smoke pellet");
      who.forEach(function (x) { x.st.Concealed = { left: 99 }; }); api.log("pc", F.nm(u) + " breaks a smoke pellet: " + who.map(F.nm).join(", ") + (who.length > 1 ? " are" : " is") + " Concealed.");
    } });
  tile("Black powder charge", { thrown: true, label: "Black powder: throw", gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: everyone in the zone, friend or foe, takes damage equal to your Tier + 3, and cover there is destroyed",
    run: async function (u, t, o) { var z = where(o, u, t); pay(this, u); spend(u, "Black powder charge"); api.log("pc", F.nm(u) + " throws a charge at " + esc(F.zones()[z].name) + "."); burst(u, z, u.T + 3, null, true); await F.settle(); } });
  tile("Black powder charge", { thrown: true, key: "Black powder trap", label: "Black powder: set", gkind: "attack", picker: "gzone", gzone: AT, text: "Set as a trap at Close or Short. It goes off when a foe comes in: everyone there, friend or foe, takes damage equal to your Tier + 3, and cover there is destroyed",
    run: async function (u, t, o) {
      var G = api.state(), z = where(o, u, null); pay(this, u); spend(u, "Black powder charge");
      G.traps = (G.traps || []).concat({ by: u.id, z: z, name: "Black powder charge", st: [], dmg: u.T + 3, boom: true }); api.log("pc", F.nm(u) + " sets a charge at " + esc(F.zones()[z].name) + ".");
    } });
  tile("Wine of Lam", { gkind: "support", run: async function (u) {
    pay(this, u); spend(u, "Wine of Lam"); F.addFlame(u, 2); F.sip(u); var ok = drinker(u); if (!ok) u.cupCurse = true;
    api.log("pc", F.nm(u) + " drinks the Wine of Lam: +2 Flame" + (ok ? ", and holds it well." : ", and a curse on the next attack."));
  } });
  // ---- readied now, and set off later in the fight (play.js: damageNow, gIntHit, rollAttack)
  [["Breath pearl", "pearl", "🦪", "under the tongue", "The next time you'd drop to 0 HP this fight, you stay at 1"], ["Paper martyr", "martyr", "🎎", "up a sleeve", "The next Strike that hits you this fight tears up the paper you instead, and misses"], ["Liar's knucklebone", "liar", "🎲", "in a closed fist", "You roll your next attack twice this fight and keep the better roll"], ["Grudge nail", "nail", "📌", "against the blade", "Your next Strike that hits this fight deals your Tier + 2 more damage"]].forEach(function (x) {
    READY.push(x);
    tile(x[0], { gkind: "support", text: x[4], avail: function (u) { return u[x[1]] ? "already ready" : ""; },
      run: async function (u) { pay(this, u); u[x[1]] = spend(u, x[0]); api.log("pc", F.nm(u) + " keeps " + esc(u[x[1]]) + " " + x[3] + "."); } });
  });
  var NOSE = ["Stunned", "Dazed", "Blinded"];
  function dizzy(x) { return NOSE.filter(function (s) { return x.st[s]; }); }
  tile("Devil-sneeze salts", { gkind: "support", picker: "gally", gr: 0, gme: true, text: "End Dazed, Stunned and Blinded on you or an ally at Close. If that's you, you get back the actions they took this turn",
    avail: function (u) { return F.sideOf(u.side).some(function (x) { return !x.crew && F.band(x, u) === 0 && dizzy(x).length; }) ? "" : "nobody at Close is Dazed, Stunned or Blinded"; },
    run: async function (u, t, o) {
      var who = F.sideOf(u.side).filter(function (x) { return !x.crew && F.band(x, u) === 0 && dizzy(x).length; }), x = who.filter(function (y) { return o && y.id === o.ally; })[0] || (who.indexOf(u) >= 0 ? u : who[0]), off = dizzy(x), tn = T(), want = u.gasp ? 1 : 2;
      pay(this, u); var nm = esc(spend(u, "Devil-sneeze salts")); off.forEach(function (s) { F.clearStatus(x, s); });
      api.log("pc", F.nm(u) + (x === u ? " breathes in " : " holds ") + nm + (x === u ? "" : " under " + F.nm(x) + "'s nose") + ": " + off.join(" and ") + (off.length > 1 ? " end." : " ends."));
      if (x === u && !tn.bonus && off.some(function (s) { return s !== "Blinded"; }) && tn.began < want) { var n = want - tn.began; tn.began = want; tn.acts += n; tn.paid += n; api.log("pc", F.nm(u) + " can act again: +" + many(n, "action") + "."); }
    } });
  tile("Thief's skyhook", { gkind: "move", picker: "gzone", gzone: { x: "self", n: 1 }, text: "Pull yourself to any zone at Short without needing to Withdraw",
    avail: function (u) { return F.canMove(u, false, true) || (u.st.Prone ? "stand up first" : ""); },
    run: async function (u, t, o) {
      var z = o && o.dest !== undefined && F.dist(u.pos, o.dest) === 1 ? o.dest : t && F.dist(u.pos, t.pos) === 1 ? t.pos : (F.zones()[u.pos].links || [])[0]; if (z === undefined) return;
      pay(this, u); api.log("pc", F.nm(u) + " throws " + esc(spend(u, "Thief's skyhook")) + " and is gone, to " + esc(F.zones()[z].name) + "."); await F.step(u, { to: z }, "slip", true); await F.settle();
    } });
  function walled(z) { return (F.zones()[z].feats || []).some(function (f) { return f.type === "cover" && (f.grade === "heavy" || f.grade === "full"); }); }
  tile("Pocket fortress", { gkind: "support", text: "Unfold heavy cover where you stand (+2 Defense against attacks from Short or further). It lasts until the fight ends", avail: function (u) { return walled(u.pos) ? "there's cover as good here already" : ""; },
    run: async function (u) { pay(this, u); var Z = F.zones()[u.pos], nm = esc(spend(u, "Pocket fortress")); Z.feats = (Z.feats || []).filter(function (f) { return f.type !== "cover"; }).concat([{ type: "cover", name: "Pocket fortress", grade: "heavy" }]); api.log("scene", F.nm(u) + " unfolds " + nm + ": heavy cover at " + esc(Z.name) + "."); } });
  tile("Bottled furnace", { thrown: true, gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: the zone burns until the fight ends, dealing 2 damage to anyone, friend or foe, who is pushed in or ends their turn there",
    run: async function (u, t, o) { var z = where(o, u, t); pay(this, u); api.log("pc", F.nm(u) + " throws " + esc(spend(u, "Bottled furnace")) + "."); F.addHaz(z, { name: "Bottled fire", dmg: 2, tags: ["lingering"], ev: "fire" }); } });
  tile("Heaven-fisher's net", { thrown: true, gkind: "attack", text: "One foe at Close or Short is Immobile until the end of its next turn",
    avail: function (u, t) { return F.first(F.foeTarget(t), t && F.band(u, t) > 1 ? "out of reach: needs Short" : "", t && t.st.Immobile ? "already Immobile" : ""); },
    run: async function (u, t) { pay(this, u); api.log("pc", F.nm(u) + " throws " + esc(spend(u, "Heaven-fisher's net")) + " over " + F.nm(t) + "."); F.setStatus(t, "Immobile", 1, u); if (t.st.Immobile) api.log("info", F.nm(t) + " is <b>Immobile</b>."); } });
  tile("Thunder egg", { thrown: true, gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: everyone else in the zone, friend or foe, is pushed 1 band away from you",
    run: async function (u, t, o) {
      var z = where(o, u, t), there = api.state().units.filter(function (x) { return x !== u && x.pos === z && F.alive(x) && !x.gone; });
      pay(this, u); api.log("pc", F.nm(u) + " throws " + esc(spend(u, "Thunder egg")) + " at " + esc(F.zones()[z].name) + "."); if (!there.length) api.log("info", "Nobody is caught in it.");
      for (var i = 0; i < there.length; i++) if (F.alive(there[i])) await F.pushAway(there[i], u);
      await F.settle();
    } });
  tile("Bell-metal biscuit", { gkind: "support", text: "+2 Armor until the start of your next turn",
    run: async function (u) { pay(this, u); var nm = esc(spend(u, "Bell-metal biscuit")); u.armorBonus = (u.armorBonus || 0) + 2; api.log("pc", F.nm(u) + " bites through " + nm + ", and rings like a bell: +2 Armor until their next turn."); } });
  tile("Unforgivable word", { gkind: "attack", text: "One foe at Close or Short has Hatred of you until the end of its next turn: a curse on its attacks against anyone else",
    avail: function (u, t) { return F.first(F.foeTarget(t), t && F.band(u, t) > 1 ? "out of reach: needs Short" : "", t && t.st.Hatred && t.hated === u.id ? "it hates you already" : ""); },
    run: async function (u, t) {
      pay(this, u); api.log("pc", F.nm(u) + " reads " + esc(spend(u, "Unforgivable word")) + " out loud, to " + F.nm(t) + "."); var was = t.hated; t.hated = u.id; F.setStatus(t, "Hatred", 1, u);
      if (t.st.Hatred && t.st.Hatred.of === u.id) api.log("info", F.nm(t) + " has <b>Hatred</b> of " + F.nm(u) + "."); else t.hated = was;
    } });
  tile("Widow's marbles", { thrown: true, gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: everyone in the zone, friend or foe, is knocked Prone",
    run: async function (u, t, o) {
      var z = where(o, u, t), there = api.state().units.filter(function (x) { return x.pos === z && F.alive(x) && !x.gone; });
      pay(this, u); api.log("pc", F.nm(u) + " rolls " + esc(spend(u, "Widow's marbles")) + " across " + esc(F.zones()[z].name) + "."); if (!there.length) api.log("info", "Nobody is caught in it.");
      there.forEach(function (x) { F.setStatus(x, "Prone", 1, u); if (x.st.Prone) api.log("info", F.nm(x) + " is <b>Prone</b>."); }); await F.settle();
    } });
  function near1(u, t, s) { return F.first(F.foeTarget(t), t && F.band(u, t) > 1 ? "out of reach: needs Short" : "", s && t && t.st[s] ? "already " + s : ""); }
  tile("Bottled silence", { thrown: true, gkind: "attack", text: "One foe at Close or Short is Sealed until the end of its next turn: no interrupts, and no Art",
    avail: function (u, t) { return near1(u, t, "Sealed"); },
    run: async function (u, t) { pay(this, u); api.log("pc", F.nm(u) + " breaks " + esc(spend(u, "Bottled silence")) + " over " + F.nm(t) + "."); F.setStatus(t, "Sealed", 1, u); if (t.st.Sealed) api.log("info", F.nm(t) + " is <b>Sealed</b>."); } });
  tile("Tattletale powder", { thrown: true, gkind: "attack", text: "One foe at Close or Short stops being Concealed or invisible, and is Vulnerable until the end of its next turn",
    avail: function (u, t) { var hid = t && t.side === "foe" && F.alive(t) && t.def && t.def.invisible; return F.first(hid ? "" : F.foeTarget(t), t && F.band(u, t) > 1 ? "out of reach: needs Short" : ""); },
    run: async function (u, t) { pay(this, u); var nm = esc(spend(u, "Tattletale powder")); api.log("pc", F.nm(u) + " throws " + nm + " over " + F.nm(t) + "."); F.showUp(t, " (" + nm + ")"); F.setStatus(t, "Vulnerable", 1, u); if (t.st.Vulnerable) api.log("info", F.nm(t) + " is <b>Vulnerable</b>."); } });
  tile("Hungry knot", { thrown: true, gkind: "attack", picker: "gzone", gzone: AT, text: "Thrown to Close or Short: everyone else within Short of that zone, friend or foe, is pulled into it",
    run: async function (u, t, o) {
      var z = where(o, u, t), there = api.state().units.filter(function (x) { return x !== u && !x.gone && F.alive(x) && F.dist(x.pos, z) === 1; });
      pay(this, u); var nm = spend(u, "Hungry knot"); api.log("pc", F.nm(u) + " throws " + esc(nm) + " at " + esc(F.zones()[z].name) + "."); if (!there.length) api.log("info", "Nobody is near enough to be pulled.");
      // pulled to the knot, not to whoever threw it: a stand-in for them, there on the ground
      var knot = Object.assign(Object.create(u), { pos: z, alt: 0, name: nm }); there.forEach(function (x) { if (F.alive(x)) F.pullToward(x, knot); });
      await F.settle();
    } });
  tile("Undertaker's refund", { gkind: "support", picker: "downed", text: "An ally at Close who's at 0 HP gets up with a quarter of their full HP. It costs no Flame",
    avail: function (u) { return F.fallenBy(u).length ? "" : "no fallen ally at Close"; },
    run: async function (u, t, o) { var down = F.fallenBy(u), x = down.filter(function (y) { return o && y.id === o.ally; })[0] || down[0]; if (!x) return; pay(this, u); var nm = esc(spend(u, "Undertaker's refund")); F.getUp(x); api.log("pc", F.nm(u) + " puts " + nm + " under " + F.nm(x) + "'s tongue, and " + F.nm(x) + " sits up (" + x.HP + " HP)."); } });
  // ---- devil liquor. A second cup in one fight leaves one more mark.
  var GROWS = ["", "Nothing grows.", "A second head grows, and argues: a curse on the next attack.", "One leg grows longer than the other: −1 Defense.", "A thick, pale hide grows: vigor.", "An extra arm grows: +1 to hit.", "An extra arm grows, and it isn't finished: +1 to hit, and one more mark."];
  function d6() { return 1 + Math.floor(Math.random() * 6); }
  function cup(u, of, n) { n += u.cups ? 1 : 0; u.cups = (u.cups || 0) + 1; F.sip(u); u.kissed = (u.kissed || 0) + n; return "<b>" + many(n, "mark") + "</b> of the Devil's Kiss"; }
  tile("Pale liquor", { gkind: "support", text: "Heal a quarter of your full HP, then something may grow (a d6 decides). Leaves a mark of the Devil's Kiss", avail: function (u) { return u.HP < u.maxHP ? "" : "not hurt"; },
    run: async function (u) {
      pay(this, u); var nm = esc(spend(u, "Pale liquor")), n = Math.min(u.maxHP - u.HP, Math.max(1, Math.floor((u.maxHP + (u.woundHP || 0)) / 4))), r = d6(), marks = cup(u, "Pale liquor", r === 6 ? 2 : 1);
      F.diceOne(u, r, "Pale liquor");
      u.HP += n;
      if (r === 2) u.cupCurse = true; else if (r === 3) u.Def -= 1; else if (r === 4) u.vig = Math.max(u.vig, Math.min(u.vigmax, u.vig + u.T)); else if (r > 4) u.hit = (u.hit || 0) + 1;
      api.log("pc", F.nm(u) + " drinks " + nm + ": +" + n + " HP. " + GROWS[r] + " " + marks + ".");
    } });
  tile("Red liquor", { gkind: "support", text: "Until the fight ends, +2 damage and −2 Defense (−1 for Iron Monks, and for students of Pankrash or the Crashing Wave). Leaves a mark of the Devil's Kiss", avail: function (u) { return u.red ? "already drunk on it" : ""; },
    run: async function (u) { pay(this, u); var nm = esc(spend(u, "Red liquor")), d = drinker(u) ? 1 : 2; u.red = d; u.edge += 2; u.Def -= d; api.log("pc", F.nm(u) + " drinks " + nm + ": +2 damage and −" + d + " Defense until the fight ends. " + cup(u, "Red liquor", 1) + "."); } });
  tile("Gold liquor", { gkind: "support", text: "This turn and your next, a third action, and one more Press or Strike. The turn after, you crash and have one action. Leaves two marks of the Devil's Kiss", avail: function (u) { return u.gold ? "already in you" : T().bonus ? "not in a borrowed turn" : ""; },
    run: async function (u) { pay(this, u); var nm = esc(spend(u, "Gold liquor")); u.gold = "next"; T().acts++; goldOn(T()); api.log("pc", F.nm(u) + " drinks " + nm + ": a third action, this turn and the next. " + cup(u, "Gold liquor", 2) + "."); } });
  // Gold: one Press or Strike more than usual. The turn's own "pressed" and "struck" stay
  // open until the extra one is used; g counts what was really done, and goldEnd() puts that back.
  function goldOn(t) { t.gold = { p: t.pressed ? 1 : 0, s: t.struck ? 1 : 0 }; goldSet(t); }
  function goldSet(t) { var g = t.gold, extra = Math.max(0, g.p - 1) + Math.max(0, g.s - 1) > 0; t.pressed = g.shutP = extra && g.p > 0; t.struck = g.shutS = extra && g.s > 0; }
  function goldCount() { var t = T(), g = t && t.gold; if (!g) return; if (t.pressed && !g.shutP) g.p++; if (t.struck && !g.shutS) g.s++; goldSet(t); }
  function goldEnd(t) { if (!t.gold) return; t.pressed = t.pressed || t.gold.p > 0; t.struck = t.struck || t.gold.s > 0; t.gold = null; }
  function goldTurn(u, t) {
    if (u.gold === "next") { u.gold = "crash"; if (t.acts > 0) { t.acts++; goldOn(t); api.log("pc", F.nm(u) + " is still burning gold: a third action."); } }
    else if (u.gold === "crash") { u.gold = "done"; t.acts = Math.min(t.acts, 1); api.log("dmg", F.nm(u) + " crashes: only one action this turn (Gold liquor)."); }
  }
  function chips(u) {
    function c(text, title) { return '<span class="kp-st" title="' + esc(title) + '">' + esc(text) + "</span>"; }
    return READY.filter(function (x) { return u[x[1]]; }).map(function (x) { return c(x[0], x[4]); }).concat(u.red ? [c("Red liquor", "+2 damage and −" + u.red + " Defense until the fight ends")] : [], u.gold && u.gold !== "done" ? [c("Gold liquor", "A third action, this turn and the next, then a crash: one action")] : [],
      u.kissed ? [c("Kissed " + u.kissed, "Marks of the Devil's Kiss from what they drank this fight")] : []);
  }
  SPELLS.forEach(function (s) {
    var g = afx(s.name), at = g.atk || {}, base = F.spell(s.name);
    tile("Paper talisman", { spell: s.name, gkind: base.gkind, slot: base.slot, cost: g.c ? function (u) { return u && u.gp ? F.cost(u, s.name) : g.c; } : 0, art: !!at.art, wager: at.kind === "strike" && !at.allIn && !at.autoW, picker: base.picker, gzone: base.gzone, gr: base.gr, gme: base.gme,
      text: s.text.replace(/\.$/, ""), avail: function (u, t) { return F.gAvail(u, t, s.name); },
      run: async function (u, t, o) { pay(this, u); api.log("pc", F.nm(u) + " burns a paper talisman."); spend(u, "Paper talisman", s.name); await F.gRun(u, t, o || {}, s.name); } });
  });
  // what the computer does with them, at the start of its turn
  async function ai(u, t) {
    if (!(u.bag || []).some(function (x) { return !x.used; }) || !t) return;
    if (u.st.Stunned || u.st.Dazed) await F.aiDo(u, "use:Devil-sneeze salts", t, { ally: u.id });
    var close = F.band(u, t) <= F.reachOf(u), strong = u.F >= Math.max(1, F.guardOf(t, u)), big = t.kind === "elite" || t.kind === "Legend", hurt = u.HP * 2 <= u.maxHP;
    if (F.fallenBy(u).length) await F.aiDo(u, "use:Undertaker's refund", t, { ally: F.fallenBy(u)[0].id });
    if (hurt) { await F.aiDo(u, "use:Breath pearl", t); await F.aiDo(u, "use:Paper martyr", t); }
    if (close && strong && big) await F.aiDo(u, "use:Liar's knucklebone", t);
    if (close && strong) { await F.aiDo(u, "use:Grudge nail", t); await F.aiDo(u, "use:Blade poison", t); }
    var mates = F.sideOf(u.side).some(function (x) { return x !== u && !x.crew; }), beside = hot(u, u.pos).foes.length;
    if (hurt && beside) await F.aiDo(u, "use:Bell-metal biscuit", t);
    if (big && mates && !hurt) await F.aiDo(u, "use:Unforgivable word", t);
    if (big && T().acts > 1) { if (mates && strong) await F.aiDo(u, "use:Tattletale powder", t); await F.aiDo(u, "use:Bottled silence", t); }
    // someone who fights up close brings the fight to them
    if (F.reachOf(u) === 0 && !beside && T().acts > 1 && (F.zones()[u.pos].links || []).reduce(function (n, z) { return n + hot(u, z).foes.length; }, 0) > 1) await F.aiDo(u, "use:Hungry knot", t, { dest: u.pos });
    if (u.HP * 2 <= u.maxHP && u.vig < 2) await F.aiDo(u, "use:Herbal brew", t);
    if (close && !strong) await F.aiDo(u, "use:Wine of Lam", t);
    // liquor only against something that's worth it, and never enough for a growth
    var worthy = t.kind === "elite" || t.kind === "Legend", room = BASE[u.key] ? limit(u.key) - packOf(u.key).marks - (u.kissed || 0) - (u.cups ? 1 : 0) : 0;
    if (worthy && close && room >= 2 && !u.cups) await F.aiDo(u, "use:Gold liquor", t);
    if (worthy && close && room >= 1 && !u.cups && u.HP * 2 > u.maxHP) await F.aiDo(u, "use:Red liquor", t);
    if (worthy && room >= 2 && u.HP * 2 <= u.maxHP && T().acts > 1) await F.aiDo(u, "use:Pale liquor", t);
    // someone who fights from range gets away from Close, or finds cover
    if (F.reachOf(u) > 0) {
      if (F.band(u, t) === 0) { var out = (F.zones()[u.pos].links || []).filter(function (z) { return !hot(u, z).foes.length && !(F.zones()[z].feats || []).some(function (f) { return f.type === "hazard"; }); })[0]; if (out !== undefined) await F.aiDo(u, "use:Thief's skyhook", t, { dest: out }); }
      else if (close) await F.aiDo(u, "use:Pocket fortress", t);
      if (big && F.band(u, t) === 1 && T().acts > 1) await F.aiDo(u, "use:Heaven-fisher's net", t);
    }
    var best = null; F.zones().forEach(function (z) { if (F.dist(u.pos, z.i) > 1) return; var w = hot(u, z.i), v = w.foes.reduce(function (n, x) { return n + (x.kind === "mob" ? 2 : 1); }, 0); if (!w.ours.length && v >= 2 && (!best || v > best.v)) best = { z: z.i, v: v }; });
    if (best && T().acts > 1 && !(await F.aiDo(u, "use:Black powder charge", t, { dest: best.z }))) { await F.aiDo(u, "use:Fire dust", t, { dest: best.z }); await F.aiDo(u, "use:Bottled furnace", t, { dest: best.z }); await F.aiDo(u, "use:Widow's marbles", t, { dest: best.z }); if (best.z !== u.pos) await F.aiDo(u, "use:Thunder egg", t, { dest: best.z }); }
  }

  // ------------------------------------------------------------ the screens
  var said = "", form = { to: "all", what: "xp", n: 3, item: "use:Herbal brew", n2: "", why: "", spell: "" };
  function b(a, text, cls) { return '<button type="button" class="kp-btn kp-sm' + (cls ? " " + cls : "") + '" ' + a + ">" + text + "</button>"; }
  function opt(v, text, on) { return '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function opts(list, on) { return list.map(function (x) { return opt(x[0], x[1], x[0] === on); }).join(""); }
  // the button beside a hero
  function pill(k) { var n = count(k), x = left(k); return b('data-bag="open" data-k="' + esc(k) + '" aria-label="' + esc(BASE[k].name) + "'s bag" + '"', "Bag" + (n ? " (" + n + ")" : "") + (x > 0 ? " · " + x + " XP" : ""), "kpb-open"); }
  // the button on the fight screen: whose bag it opens, or "" (only your own heroes', and lessons have none)
  function fighter(k) { var G = inFight() && api.state(); return G && has(BASE, k) && (!NET.guest || (far.mine || []).indexOf(k) >= 0) ? G.units.filter(function (u) { return u.key === k && u.side === "pc" && !u.crew && !u.summon && !u.lieut; })[0] || null : null; }
  function lookBtn(u, cls) { return u.crew || fighter(u.key) !== u ? "" : b('data-bag="look" data-k="' + esc(u.key) + '" aria-label="Look in ' + esc(u.name) + "'s bag" + '"', "Bag", "kpb-look" + (cls ? " " + cls : "")); }
  function awardBtn() { return b('data-bag="award"', "Award XP or an item"); }
  // a picture for a thing: the app draws its own icon in place of each of these (tools/play-icons/make.js)
  function armPic(g) { return (g.kinds || []).indexOf("Unarmed") >= 0 ? "✊" : g.tags.indexOf("Gun") >= 0 ? "🔫" : g.ranged ? "🏹" : "🗡"; }
  function picOf(it) { var g = gearOf(it); return it.k === "use" ? ICON[it.of] || "🎒" : it.k === "wonder" ? "✨" : !g ? "🎒" : g.slot === "weapon" ? armPic(g) : g.slot === "armour" ? "🦺" : g.slot === "shield" ? "🛡" : "💎"; }
  function pic(e) { return '<span class="kpb-pic" aria-hidden="true">' + e + "</span>"; }
  function tag(t, on) { return '<span class="kp-pill' + (on ? " kp-good" : "") + '">' + esc(t) + "</span>"; }
  function stop(t) { return t + (/[.!?]$/.test(t) ? "" : "."); }
  function thingText(it) { return it.k === "use" ? entry(it).text : it.k === "relic" ? entry(it).item.charAt(0).toUpperCase() + entry(it).item.slice(1) : it.k === "wonder" ? wonderText(it) : slotOf(it) === "armour" && !it.n ? "" : gearText(gearOf(it)); }
  function armLine(it) { return it.k === "weapon" ? " data-gear" : it.k === "relic" ? ' data-gear="relic"' : ""; } // its words are a weapon's (wordNotes in play.js)
  function realName(it) { return it.n && it.k !== "thing" ? ' <span class="kp-hint">' + esc(it.k === "armour" ? it.of + " armour" : it.of) + "</span>" : ""; }
  // one thing in the bag. full: all three places in the next fight are taken
  function itemRow(k, p, it, mates, full) {
    var id = 'data-k="' + esc(k) + '" data-id="' + it.id + '"', worn = p.on.indexOf(it.id) >= 0, s = slotOf(it), r = it.k === "relic" && entry(it), nm = esc(nameOf(it)), go = brought(k, p).some(function (x) { return x.id === it.id; }), q = rarity(it, k), fights = it.k === "use" && !entry(it).out;
    var h = HEROES[k], off = (h.off || {}).id === it.id, verb = it.k === "relic" ? ["Attune", "End attunement"] : s === "weapon" ? ["Wield", "Put away"] : ["Wear", "Take off"];
    var text = thingText(it), tags = [];
    if (worn && it.k === "relic") tags.push("Attuned");
    if (off && s) tags.push("In the other hand"); else if (worn && s !== "held") tags.push(s === "weapon" ? "Main weapon" : "Wearing it");
    var does = (drinkable(it) ? b('data-bag="take" ' + id, swallowed(it.of) ? "Take it now" : "Use it now") : "") +
      (fights ? go ? b('data-bag="stay" ' + id, "Leave in the bag") : full ? "" : b('data-bag="stay" ' + id, "Bring to the fight", "kp-main") : "") +
      (s && it.k !== "shield" && !(off && it.k === "weapon") ? b('data-bag="' + (worn ? "off" : "on") + '" ' + id, verb[worn ? 1 : 0], worn ? "" : "kp-main") : "") +
      (sideArm(it) ? worn && p.off === it.id ? b('data-bag="on" ' + id, "Make it the main weapon") : b('data-bag="hand" ' + id, "Hold in the other hand")
        : off && it.k === "weapon" ? b('data-bag="on" ' + id, "Make it the main weapon") : !off && s && h.off.k !== "full" && (h.offs || []).some(function (o) { return o.id === it.id; }) ? b('data-bag="hand" ' + id, "Hold in the other hand") : "");
    var out = '<div class="kpb-item' + (go || tags.length ? " kpb-in" : "") + rarBox(q) + '"' + rarGlow(q) + ">" + pic(picOf(it)) + '<div class="kpb-what"><b class="kpr-name">' + nm + "</b>" + realName(it) + rarWord(q) + tags.map(function (t) { return " " + tag(t, true); }).join("") + rarGems(q) + (text ? '<p class="kp-hint"' + armLine(it) + ">" + esc(stop(text)) + "</p>" : "") +
      (it.spell ? '<label class="kpb-lab">Its spell <select data-bagin="spell" ' + id + ">" + SPELLS.map(function (x) { return opt(x.name, x.name, x.name === it.spell); }).join("") + "</select></label>" : "") + "</div>";
    out += '<div class="kp-row kpb-acts">' + does + (mates.length ? '<select class="kpb-give" data-bagin="give" ' + id + ' aria-label="Give ' + nm + ' to">' + opt("", "Give to…", true) + opts(mates) + "</select>" : "") +
      b('data-bag="drop" ' + id + ' aria-label="Throw away ' + nm + (UI.bagSure === it.id ? " for good" : "") + '"', UI.bagSure === it.id ? "Throw away for good?" : "Throw away", UI.bagSure === it.id ? "kpf-sure" : "kpb-toss") + "</div>";
    if (r && worn) out += relicHtml(k, p, it, r, id);
    return out + "</div>";
  }
  function relicHtml(k, p, it, r, id) {
    var h = BASE[k], names = p.woke[it.id] || [], live = awake(h, r, names), res = resonance(h, r), m = D.materials[r.material], gift = giftOf(r, names);
    return '<div class="kpb-relic"><p class="kp-hint">' + esc(r.material) + (m ? ": " + esc(m.trait) + "." : ".") + (res === "yes" ? " It knows " + esc(h.name) + ", so its Resonant lines work." : res === "no" ? " It fights " + esc(h.name) + ": no power above Tier II." : "") + (gift ? "" : " <b>One Tier I power is free.</b>") + "</p>" +
      r.powers.map(function (q) {
        if (q.tier > (h.T || 1) && names.indexOf(q.name) < 0) return "";
        var on = names.indexOf(q.name) >= 0, why = on ? "" : lock(k, r, names, q), c = on ? 0 : worth(r, names.concat(q.name)) - worth(r, names), lv = api.level(idOf(r, q.name));
        return '<div class="kpb-pow' + (on ? " kp-on" : "") + '"><div><b>' + esc(q.name) + '</b> <span class="kp-hint">Tier ' + ROMAN[q.tier] + " " + esc(q.type) + (q.slot && q.slot !== "Interrupt" ? " · " + esc(q.slot) : "") + (q.cost ? " · " + q.cost + " Flame" : "") + (lv ? "" : " · by hand") + '</span></div><p class="kp-hint">' + esc(q.text) + "</p>" +
          (on ? b('data-bag="sleep" ' + id + ' data-n="' + esc(q.name) + '"', q.name === gift ? "Awake (free). Put back" : "Awake. Put back for " + price(q) + " XP") + (live.indexOf(q.name) < 0 ? ' <span class="kp-bad">Not working at this Tier</span>' : "")
            : why ? '<span class="kp-hint"><b>' + esc(why) + ".</b></span>" : b('data-bag="wake" ' + id + ' data-n="' + esc(q.name) + '"', c ? "Awaken for " + c + " XP" : "Awaken for free", "kp-main")) + "</div>";
      }).join("") + laterHtml(r.powers.filter(function (q) { return q.tier > (h.T || 1) && names.indexOf(q.name) < 0; })) + "</div>";
  }
  // the powers their Tier is too low for, folded away
  function laterHtml(l) {
    return !l.length ? "" : '<details class="kpb-later"><summary class="kpb-sum">' + many(l.length, "more power") + " at a higher Tier</summary>" + l.map(function (q) { return "<p><b>" + esc(q.name) + '</b> <span class="kp-hint">Tier ' + ROMAN[q.tier] + " " + esc(q.type) + "<br>" + esc(q.text) + "</span></p>"; }).join("") + "</details>";
  }
  // who it belongs to: their face, and the XP they could spend
  function headHtml(k, h, note) {
    var x = left(k), own = api.icon(k), face = own ? api.iconSrc(own) : api.look(h.name, h.base || k, h.model), crest = api.crestOf(h, k), hue = (window.KSBDIcons || {}).hue || {};
    var how = BASE[k].arena ? "Spend it on the arena's screen, or on a relic's powers here." : h.custom ? "Spend it in the " + (NET.guest || BASE[k].net ? "character creator" : '<a href="' + esc(api.creator) + '">character creator</a>') + ", or on a relic's powers here." : "Spend it on a relic's powers.";
    return '<header class="kpb-head"><span class="kpb-face"' + (hue[h.disc] ? ' style="--d:' + hue[h.disc] + '"' : "") + ' aria-hidden="true">' + (face ? '<img' + (own ? ' class="kp-ownpic"' : "") + ' src="' + esc(face) + '" alt="">' : crest || esc(h.name.charAt(0))) + "</span><div><h3>" + esc(h.name) + "'s bag</h3>" + '<p class="kp-hint">' + (note || '<b class="kpb-xp">' + x + " XP to spend</b>" + (x > 0 ? " " + how : "")) + "</p></div></header>";
  }
  // what's in each hand and what they wear, then the numbers that come of it. u: in a fight, as things stand, to look at
  function wornHtml(k, p, h, u) {
    var w = handed(h), arm = p.on.map(function (id) { return byId(p, id); }).filter(function (it) { return slotOf(it) === "armour"; })[0], o = u && u.off || gripped(h).off, rest = w ? w.rest : "";
    var hold = (h.offs || []).map(function (q) { return [q.id, q.k === "empty" ? "Nothing" : q.k === "full" ? "Your Two-handed weapon" : offText(q)]; }), pick = !u && hold.length > 1 && o.k !== "full";
    var main = p.on.map(function (id) { return byId(p, id); }).filter(function (it) { return slotOf(it) === "weapon" && it.id !== p.off; })[0], held = byId(p, o.id), b0 = BASE[k];
    var mq = main ? rarity(main, k) : h.wpnRelic ? ownRarity(b0) : { n: w && w.tags.length ? 1 : 0 }, oq = o.k === "empty" || o.k === "full" ? null : held ? rarity(held, k) : o.k === "relic" || o.k === "shield" && b0.relicAt === "shield" ? ownRarity(b0) : { n: o.k === "shield" || (o.tags || []).length ? 1 : 0 }, aq = arm ? rarity(arm, k) : b0.armRelic ? ownRarity(b0) : { n: 0 };
    function tile(e, where, name, more, none, q, arm) { q = q || { n: -1 }; return '<div class="kpb-slot' + (none ? " kpb-none" : "") + rarBox(q) + '"' + rarGlow(q) + ">" + pic(e) + "<div><small>" + where + rarWord(q) + '</small><b class="kpr-name">' + name + "</b>" + (more ? '<span class="kp-hint"' + (arm ? " data-gear" : "") + ">" + esc(more) + "</span>" : "") + "</div></div>"; }
    if (w) rest = (arm ? rest.replace(nameOf(arm) + " (" + gearOf(arm).weight.toLowerCase() + " armour)", "") : rest.replace(ARM, "")).replace(/^[\s,.;]+/, "").trim();
    var free = o.k === "empty" ? "One-use items don't cost your free move" : o.k === "shield" ? "+1 Defense" : o.k === "relic" ? "Its powers work while you hold it" : "";
    return '<section class="kpb-worn"><h4>In hand and worn</h4><div class="kpb-slots">' +
      (w ? tile(armPic({ kinds: h.kinds || (/^(fists|bare hands)/i.test(w.name) ? ["Unarmed"] : []), tags: w.tags, ranged: w.ranged }), "Main weapon", esc(w.name), u && u.flung ? "Thrown. It lies where it landed" : [w.size + (w.ranged ? ", ranged" : "")].concat(w.tags).join(", "), u && u.flung, mq, true) : tile("🗡", "Gear", esc(h.gear || "Nothing"), "")) +
      (o.k === "full" ? tile("🤲", "Other hand", "On the weapon too", "It takes both hands") : tile(o.k === "empty" ? "🤚" : o.k === "shield" ? "🛡" : o.k === "relic" ? "💎" : armPic({ kinds: o.kinds, tags: o.tags, ranged: w && w.ranged }), "Other hand", pick ? '<select data-bagin="hand" data-k="' + esc(k) + '" aria-label="In the other hand">' + opts(hold, o.id) + "</select>" : o.k === "weapon" ? "<bdi data-gear>" + esc(offText(o)) + "</bdi>" : esc(offText(o) || "Empty"), free, o.k === "empty", oq)) +
      (w ? tile("🦺", "Armour", esc(arm ? nameOf(arm) : w.weight === "None" ? "None" : w.weight + " armour"), arm && nameOf(arm) !== w.weight + " armour" ? w.weight + " armour" : "", !arm && w.weight === "None", arm || !/^No(ne)?$/.test(w.weight) ? aq : null) : "") + "</div>" +
      (rest ? '<p class="kp-hint">' + esc(stop(rest)) + "</p>" : "") +
      (u ? "" : '<dl class="kpb-nums">' + [["HP", h.HP], ["Defense", h.Def], ["Guard", h.guard], ["Armor", h.armor], ["Damage bonus", "+" + h.edge], ["Flame at start", h.F]].map(function (n) { return "<div><dt>" + n[0] + "</dt><dd>" + n[1] + "</dd></div>"; }).join("") + "</dl>") +
      (h.slow ? '<p class="kp-hint">Too many relics: no Flame on the first turn.</p>' : "") + "</section>";
  }
  // the same bag in the middle of a fight: to look at, with what each thing does
  function lookRow(it, tags, more, used, k) {
    var text = thingText(it), q = rarity(it, k);
    return '<div class="kpb-item' + (used ? " kpb-used" : tags.length ? " kpb-in" : "") + rarBox(q) + '"' + rarGlow(q) + ">" + pic(picOf(it)) + '<div class="kpb-what"><b class="kpr-name">' + esc(nameOf(it)) + "</b>" + realName(it) + rarWord(q) + tags.map(function (t) { return " " + tag(t, !used); }).join("") + rarGems(q) + (text ? '<p class="kp-hint"' + armLine(it) + ">" + esc(stop(text)) + "</p>" : "") + (more || "") + "</div></div>";
  }
  function lookHtml(u) {
    // what's worn is what they came in, which is what counts until the fight ends
    var k = u.key, p = packOf(k), on = (u.wear || {}).g || [], bag = u.bag || [], uses = useItems(p), left1 = bag.filter(function (x) { return !x.used; }).length, hand = (u.off || {}).id;
    p.on = on.map(function (x) { return x.i; }).filter(function (id) { return !!byId(p, id); });
    function group(title, l, hint, n) { return l.length ? "<h4>" + title + (n ? ' <span class="kpb-n">' + n + "</span>" : "") + "</h4>" + (hint ? '<p class="kp-hint">' + hint + "</p>" : "") + '<div class="kpb-list">' + l.join("") + "</div>" : ""; }
    function usable(x) {
      var s = x.spell && named(SPELLS, x.spell);
      return lookRow({ k: "use", of: x.of, n: x.n, spell: x.spell }, x.used ? ["Used"] : [], s ? '<p class="kp-hint"><b>' + esc(s.name) + ":</b> " + esc(stop(s.text)) + "</p>" : "", x.used);
    }
    function gear(it) {
      var w = on.filter(function (x) { return x.i === it.id; })[0], r = it.k === "relic" && entry(it), m = r && D.materials[r.material], s = slotOf(it);
      return lookRow(it, hand === it.id ? ["In the other hand"] : !w ? [] : r ? ["Attuned"] : s === "weapon" ? ["Main weapon"] : ["Wearing it"],
        r && w ? (m ? '<p class="kp-hint">' + esc(r.material) + ": " + esc(stop(m.trait)) + "</p>" : "") + powersOf(r, w.pw || []).map(function (q) { return '<p class="kp-hint"><b>' + esc(q.name) + "</b> (" + esc(q.type) + (q.cost ? ", " + q.cost + " Flame" : "") + "): " + esc(stop(q.text)) + "</p>"; }).join("") : "", false, k);
    }
    var idle = uses.filter(function (it) { return !entry(it).out && !bag.some(function (x) { return x.id === it.id; }); }).map(function (it) { return lookRow(it, []); });
    return headHtml(k, HEROES[k], "To look at for now. Gear changes once the fight is over.") + wornHtml(k, p, HEROES[k], u) +
      (bag.length ? group("One-use items in this fight", bag.map(usable), "Use one on your turn. Its button is with your abilities.", left1 + " of " + bag.length + " left") : '<h4>One-use items in this fight</h4><p class="kp-hint">None.</p>') +
      group("Left in the bag", idle, "These didn't come into the fight, so they can't be used in it.") +
      group("For between fights", uses.filter(function (it) { return entry(it).out; }).map(function (it) { return lookRow(it, []); })) +
      group("Weapons, armour and relics", p.items.filter(slotOf).map(gear)) +
      group("Other things", p.items.filter(function (it) { return it.k === "thing" || it.k === "wonder"; }).map(function (it) { return lookRow(it, []); })) +
      (p.marks || p.growths ? "<h4>The Devil's Kiss</h4><p class=\"kp-hint\">" + esc(kissWords(p, k) + "." + owned(p)) + "</p>" : "") +
      '<div class="kp-row kp-toolend"><button type="button" class="kp-btn kp-main" data-bag="close">Back to the fight</button></div>';
  }
  function bagHtml(k) {
    var p = packOf(k), h = HEROES[k], list = p.items, mates = (NET.guest ? far.team || [] : team().map(function (q) { return [q, HEROES[q].name]; })).filter(function (q) { return q[0] !== k; }).concat(camp() ? [["party", "The party's list"]] : []);
    var go = brought(k, p), full = go.length >= BRING, uses = useItems(p), none = "";
    function rows(l) { return l.map(function (it) { return itemRow(k, p, it, mates, full); }).join(""); }
    function group(title, l, hint) { return l.length ? "<h4>" + title + "</h4>" + (hint ? '<p class="kp-hint">' + hint + "</p>" : "") + '<div class="kpb-list">' + rows(l) + "</div>" : ""; }
    for (var i = go.length; i < BRING; i++) none += '<div class="kpb-empty">Empty</div>';
    var gear = list.filter(slotOf), stay = uses.filter(function (it) { return !entry(it).out && go.indexOf(it) < 0; });
    return headHtml(k, h) + (said ? '<p class="kpf-warn kpb-told" role="status">' + esc(said) + "</p>" : "") + wornHtml(k, p, h) +
      (h.could && (h.over || p.aside.length) ? "<h4>Abilities to bring</h4><p class=\"kp-hint\">" + (h.over ? "They know " + many(h.over, "ability").replace("abilitys", "abilities") + " too many. Six fit into a fight: untick what stays behind, or the last ones do." : "Six fit into a fight.") + "</p>" + h.could.map(function (a) { return '<label class="kp-chk"><input type="checkbox" data-bag="aside" data-k="' + esc(k) + '" data-n="' + esc(a) + '"' + (p.aside.indexOf(a) < 0 ? " checked" : "") + "> " + esc(a) + "</label>"; }).join("") : "") +
      '<h4>Going into the next fight <span class="kpb-n">' + go.length + " of " + BRING + '</span></h4><p class="kp-hint">' + (uses.length ? "One-use items. Each works once, then it's gone." : "Three places for one-use items. They don't have any yet.") + '</p><div class="kpb-going">' + rows(go) + none + "</div>" +
      group("Staying in the bag", stay, full ? "To bring one of these, leave one of the three above in the bag." : "") + group("For between fights", uses.filter(function (it) { return entry(it).out; })) +
      group("Weapons, armour and relics", gear, gear.some(function (it) { return it.k === "relic"; }) ? "Attuned to " + attuned(k, p) + " of " + ATTUNED + " relics. The first is free. Each one more costs 1 starting Flame." : "") +
      group("Other things", list.filter(function (it) { return it.k === "thing" || it.k === "wonder"; })) + kissHtml(k, p, uses.some(function (it) { return /liquor/i.test(it.of); })) +
      '<div class="kp-row kp-toolend"><button type="button" class="kp-btn kp-main" data-bag="close">Done</button></div>';
  }
  function kissHtml(k, p, uses) {
    if (!p.marks && !p.growths && !uses) return "";
    function pm(op, what) { return b('data-bag="' + op + '" data-k="' + esc(k) + '" data-n="-1" aria-label="One ' + what + ' fewer"', "−") + " " + b('data-bag="' + op + '" data-k="' + esc(k) + '" data-n="1" aria-label="One ' + what + ' more"', "+"); }
    return "<h4>The Devil's Kiss</h4><p class=\"kp-hint\">Each cup of devil liquor leaves a mark. More marks than their Resolve run together into a growth. Downtime clears marks, not growths." + owned(p) + "</p>" +
      '<div class="kp-row"><span>Marks <b>' + p.marks + "</b> of " + limit(k) + "</span> " + pm("mark", "mark") + '</div><div class="kp-row"><span>Growths <b>' + p.growths + "</b> of 3</span> " + pm("growth", "growth") + "</div>";
  }
  function itemMenu(on, listed) {
    function g(name, k, list) { return '<optgroup label="' + name + '">' + list.map(function (x) { return opt(k + ":" + x.name, (k === "armour" ? x.name + " armour" : x.name) + (k === "relic" ? " (" + x.material + ")" : k === "weapon" ? " (" + x.size + (x.ranged ? ", ranged" : "") + ")" : ""), k + ":" + x.name === on); }).join("") + "</optgroup>"; }
    return g("One-use items", "use", D.use) + g("Relics", "relic", D.relics) + g("Weapons", "weapon", D.weapons) + g("Armour", "armour", D.armour.filter(function (a) { return a.name !== "None"; })) + g("Shields", "shield", SHIELDS) + g("Wonders", "wonder", D.wonders || []) + (listed ? "" : '<optgroup label="Anything else">' + opt("thing", "Something of your own", on === "thing") + "</optgroup>");
  }
  function wonderText(it) { var w = entry(it); return w.text + ". The catch: " + w.catch; }
  function detail(v) { var it = make(v, "x"); if (!it || it.k === "thing") return "A key, a letter, a purse of coin: write its name."; var e = entry(it); return it.k === "use" ? e.text + "." : it.k === "wonder" ? wonderText(it) + "." : it.k === "relic" ? e.item.charAt(0).toUpperCase() + e.item.slice(1) + "." : gearText(gearOf(it)) + "."; }
  function rankLine(v) { var it = make(v, "x"), n = it ? rankOf(it) : -1; return n < 0 ? "" : '<span class="kpr kpr-' + n + '"><span class="kpr-word">' + RANKS[n] + "</span></span> "; }
  function awardHtml() {
    var G = inFight(), ks = NET.guest ? far.team || [] : (G ? api.state().units.filter(function (u) { return u.side === "pc" && !u.crew && !u.summon && !u.lieut && BASE[u.key]; }).map(function (u) { return [u.key, u.name]; }) : team().map(function (k) { return [k, HEROES[k].name]; }));
    var to = [["all", "Everyone in the party"]].concat(ks, camp() && form.what === "item" ? [["party", "The party's list"]] : []), gave = NET.guest ? far.gave || [] : cleanGave(UI.setup.gave);
    if (!to.some(function (x) { return x[0] === form.to; })) form.to = "all";
    return "<h3>Award XP or an item</h3>" + (said ? '<p class="kpb-said" role="status"><b>' + esc(said) + "</b></p>" : "") +
      '<div class="kp-row">' + b('data-bag="what" data-n="xp" aria-pressed="' + (form.what === "xp") + '"', "XP", form.what === "xp" ? "kp-on" : "") + b('data-bag="what" data-n="item" aria-pressed="' + (form.what === "item") + '"', "An item", form.what === "item" ? "kp-on" : "") + "</div>" +
      '<div class="kp-tooladd kpb-form"><label>Who gets it <select data-bagin="to">' + opts(to, form.to) + "</select></label>" +
      (form.what === "xp" ? '<label>How much <input type="number" inputmode="numeric" min="1" max="99" data-bagin="n" value="' + form.n + '"></label>'
        : '<label>What it is <select data-bagin="item">' + itemMenu(form.item) + "</select></label>" + (form.item === "use:Paper talisman" ? '<label>Its spell <select data-bagin="aspell">' + SPELLS.map(function (x) { return opt(x.name, x.name, x.name === form.spell); }).join("") + "</select></label>" : "") +
          "<label>" + (form.item === "thing" ? "Its name" : "Its own name, if it has one") + ' <input type="text" maxlength="80" data-bagin="n2" value="' + esc(form.n2) + '"></label>') +
      '<label>What for (optional) <input type="text" maxlength="100" data-bagin="why" value="' + esc(form.why) + '"></label></div>' +
      (form.what === "item" ? '<p class="kp-hint">' + rankLine(form.item) + (/^weapon:/.test(form.item) ? "<bdi data-gear>" + esc(detail(form.item)) + "</bdi>" : esc(detail(form.item))) + "</p>" : '<p class="kp-hint">A character from the creator gets it on their sheet. The rules suggest 3 to 5 XP a session.</p>') + (G && form.what === "item" ? '<p class="kp-hint">A one-use item can be used at once. Anything else can be worn after the fight.</p>' : "") +
      '<p><button type="button" class="kp-btn kp-main" data-bag="give">Give it</button></p>' +
      (gave.length ? "<h4>Given lately</h4>" + gave.map(function (g) { return '<div class="kp-tool"><div><span>' + esc(g.x) + "</span>" + b('data-bag="undo" data-id="' + esc(g.a) + '" aria-label="Take back ' + esc(g.x) + '"', "Take back") + "</div></div>"; }).join("") : "") +
      '<div class="kp-row kp-toolend"><button type="button" class="kp-btn" data-bag="close">Close</button></div>';
  }
  function html() {
    if (!UI.bag || TUT.on) return "";
    var award = UI.bag === "award", u = UI.bagLook && !award ? fighter(UI.bag) : null;
    if (UI.bagLook && !u) { UI.bag = null; UI.bagLook = false; return ""; } // the fight ended, or the hero isn't yours any more
    if (!award && !u && (!HEROES[UI.bag] || !BASE[UI.bag] || inFight() || NET.guest && !(far.mine || []).some(function (k) { return k === UI.bag; }))) { UI.bag = null; return ""; }
    if (award && NET.guest && !far.gm) { UI.bag = null; return ""; }
    return '<div class="kp-modal kp-tools kpb' + (award ? "" : " kpb-bag") + '" role="dialog" aria-modal="true" aria-label="' + (award ? "Award XP or an item" : "Bag") + '"><div class="kp-mbox">' + (award ? awardHtml() : u ? lookHtml(u) : bagHtml(UI.bag)) + "</div></div>";
  }
  // over a screen that isn't the fight (the fight draws it with its other pop-ups)
  function over(el) { var h = html(); if (h) (el || root.firstChild || root).insertAdjacentHTML("beforeend", h); }
  function draw(find) {
    var bx = root.querySelector(".kpb .kp-mbox"), top = bx ? bx.scrollTop : 0; api.render();
    bx = root.querySelector(".kpb .kp-mbox"); if (!bx) return;
    bx.scrollTop = top; var f = find && bx.querySelector(find) || bx.querySelector("button, select, input"); if (f) f.focus({ preventScroll: true });
  }
  function send(m, ok) { if (NET.guest) { NET.bag(m); said = ""; return true; } said = op(m) || ok || ""; return !said || said === ok; }
  function click(ds, el) {
    var o = ds.bag, sure = UI.bagSure, sel = '[data-bag="' + o + '"]' + (ds.id ? '[data-id="' + ds.id + '"]' : "") + (ds.n ? '[data-n="' + String(ds.n).replace(/["\\]/g, "\\$&") + '"]' : ""); UI.bagSure = null;
    if (o === "open" || o === "award" || o === "look") { said = ""; UI.bag = o === "award" ? "award" : ds.k; UI.bagLook = o === "look"; UI.tools = false; if (UI.bagLook) UI.card = null; draw(); return; }
    if (o === "close") { shut(); return; }
    if (o === "what") { form.what = ds.n; said = ""; draw(sel); return; }
    if (o === "drop" && sure !== ds.id) { UI.bagSure = ds.id; draw(sel); return; }
    if (o === "give") {
      var name = form.to === "all" ? "Everyone" : form.to === "party" ? "The party" : (HEROES[form.to] || {}).name;
      if (send({ op: "award", what: form.what, to: form.to, n: form.n, item: form.item, n2: form.n2, spell: form.spell, why: form.why }, form.what === "xp" ? name + (form.to === "all" ? " gets " : " gets ") + form.n + " XP." : "Given.")) form.n2 = "";
    } else if (o === "undo") send({ op: "undo", a: ds.id });
    else send({ op: o, k: ds.k, id: ds.id, n: ds.n });
    draw(sel);
  }
  function shut() {
    var k = UI.bagLook && UI.bag, f; UI.bag = null; UI.bagLook = false; said = ""; api.render();
    f = k && root.querySelector('[data-bag="look"]'); if (f) f.focus({ preventScroll: true });
  }
  root.addEventListener("change", function (ev) {
    var el = ev.target, k = el.dataset && el.dataset.bagin; if (!k) return;
    if (k === "give") { if (el.value) { send({ op: "give", k: el.dataset.k, id: el.dataset.id, to: el.value }); draw(); } return; }
    if (k === "hand") { send({ op: "hand", k: el.dataset.k, id: el.value }); draw('[data-bagin="hand"]'); return; }
    if (k === "found") { if (el.value) { send({ op: "found", i: +el.dataset.id, to: el.value }); api.render(); } return; }
    if (k === "spell") { send({ op: "spell", k: el.dataset.k, id: el.dataset.id, n: el.value }); draw('[data-bagin="spell"][data-id="' + el.dataset.id + '"]'); return; }
    form[k === "aspell" ? "spell" : k] = k === "n" ? Math.max(1, Math.min(99, Math.round(+el.value) || 1)) : el.value;
    if (k === "item" || k === "to") draw('[data-bagin="' + k + '"]');
  });
  root.addEventListener("input", function (ev) { var k = ev.target.dataset && ev.target.dataset.bagin; if (k === "n2" || k === "why") form[k] = ev.target.value; });
  window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && UI.bag && !UI.modal) { ev.stopImmediatePropagation(); shut(); } }, true);

  // ------------------------------------------------------------ with friends
  // what a guest is sent: the party's bags and the XP of heroes that aren't the host's own characters
  function share(keys, gm) {
    var P = {}, X = {};
    keys.forEach(function (k) { P[k] = packOf(k); X[k] = entries(k); });
    return { packs: P, xp: X, camp: camp(), team: keys.map(function (k) { return [k, HEROES[k].name]; }), gave: gm ? cleanGave(UI.setup.gave) : [] };
  }
  // the guest's side: keep the copy, and put XP their own characters got into their own ledger
  function arrive(m, me, mine, gm) {
    m = isObj(m) ? m : {};
    far = { packs: clean(m.packs, cleanPack), xp: clean(m.xp, cleanEntries), camp: !!m.camp, team: (Array.isArray(m.team) ? m.team : []).filter(Array.isArray).slice(0, 8).map(function (x) { return [String(x[0]), line(x[1], 80)]; }), gave: cleanGave(m.gave), mine: mine, gm: gm };
    var pre = "c:" + me + "-";
    Object.keys(far.xp).forEach(function (k) { if (k.indexOf(pre) === 0 && far.xp[k].length) credit(k.slice(pre.length), (BASE[k] || {}).name, far.xp[k]); });
  }

  return { RANKS: RANKS, rankOf: rankOf, rankIn: rankIn, rarity: rarity, ownRarity: ownRarity, rarBox: rarBox, rarGlow: rarGlow, rarWord: rarWord, armLine: armLine, rarGems: rarGems, tint: tint, D: D, op: op, inHand: inHand, tagWhy: tagWhy, retag: retag, invested: invested, sold: sold, nameOf: nameOf, relicSays: relicSays, ready: gripped, mainOf: mainOf, gives: gives, lend: lend, numbers: numbers, offText: offText, gearSays: gearSays, mended: mended, rested: rested, goldTurn: goldTurn, goldCount: goldCount, goldEnd: goldEnd, chips: chips, limit: limit, regear: regear, wore: wore, late: late, arm: arm, settle: settle, boom: boom, ai: ai, html: html, over: over, click: click, pill: pill, lookBtn: lookBtn, awardBtn: awardBtn, share: share, arrive: arrive, give: give, offer: offer, fits: fits, says: function (of) { return (named(D.use, of) || {}).text || ""; }, trophy: trophy, takeTrophy: takeTrophy, suits: function (k, name, n) { var r = named(D.relics, name); return !!r && suits(k, r, n); }, fasts: fasts, prize: prize, armSays: armSays, relicsFor: relicsFor, most: MAXITEMS, icon: function (of) { return ICON[of] || "🎒"; },
    // why this one-use item is no good to them, or ""
    unfit: function (k, of) { return swallowed(of) && fasts(k) ? "Gave up Food" : ""; }, sunk: sunk, credit: credit, left: left, entries: entries, packOf: packOf, dress: dress, wearOf: wearOf,
    cleanItem: cleanItem, cleanItems: cleanItems, make: make, nameOf: nameOf, fullName: fullName, itemMenu: itemMenu, spells: SPELLS, cleanPack: cleanPack, cleanEntries: cleanEntries };
};
