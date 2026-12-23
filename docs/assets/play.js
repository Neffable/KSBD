/* KSBD play mode: fight a compendium encounter against the computer.
 *
 * Plain JavaScript, no libraries, nothing leaves the browser. The rules come
 * from docs/rules (combat.md, foes.md, disciplines.md, styles.md, art.md);
 * the heroes are the character creator's quick-start templates at Tier I and
 * the foes are the compendium's Tier I stat blocks with the full-party
 * changes from foes.md. Everything the page automates is listed on play.md.
 */
(function () {
  "use strict";
  var root = document.getElementById("ksbd-play");
  if (!root) return;
  // On the app page (app/) the fight takes the whole screen: a top bar, the
  // map, and on phones an action bar with sheets for the rest.
  var APP = root.hasAttribute("data-app");
  var APP_HOME = root.getAttribute("data-app") || "../";
  // the app has the creator as a screen of its own (overrides/creator-app.html)
  var CREATOR = APP ? root.getAttribute("data-creator") || APP_HOME + "rules/creator/" : "../creator/";

  // ------------------------------------------------------------ helpers
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Every random number in a fight goes through rnd(). Undo hands the numbers
  // it took back to the queue, so taking an action back can't re-roll the dice.
  var RNG = { log: [], queue: [] };
  function rnd() { var r = RNG.queue.length ? RNG.queue.shift() : Math.random(); RNG.log.push(r); return r; }
  function d(n) { return 1 + Math.floor(rnd() * n); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function pick(list) { return list[Math.floor(rnd() * list.length)]; }
  var BANDS = ["Close", "Short", "Medium", "Long", "Extreme"];
  function bandName(n) { return BANDS[Math.min(4, Math.abs(n))]; }
  // The map is a drawing split into zones. Neighbouring zones are linked, and
  // range is the number of steps between two zones, so the band names stay
  // the same as at the table: same zone Close, next zone Short, and so on.
  // A unit's zone is u.pos (an index into the encounter's zone list).
  function ZS() { return G.enc.Z; }
  function dist(a, b) { return G.enc.D[a][b]; }
  function rowOf() { return 0; }
  function band(a, b) { return Math.min(4, dist(a.pos, b.pos)); }
  function cellBand(c, r, u) { return Math.min(4, dist(c, u.pos)); }
  function onBoard(c) { return c >= 0 && c < ZS().length; }
  function setCell(u, c) {
    if (u.pos !== c) { u.prevPos = u.pos; if (G && G.turn && G.turn.u === u && G.enc && G.enc.D) { u.movedTurn = true; u.bandsTurn = (u.bandsTurn || 0) + dist(u.pos, c); } }
    if (u.sunk && u.pos !== c) { u.sunk = false; delete u.st.Concealed; } // Stone That Listens: only until you move
    u.pos = c; u.row = 0; coinCheck(u);
  }
  // The Prison of Air: a hero who reaches the coin's zone picks up the
  // Labyrinth's silver coin, and the maze stops being Difficult for the party
  function coinCheck(u) {
    if (!G || !G.enc || !G.enc.map.coin || G.coinBy || u.side !== "pc" || u.crew || !G.enc.zid || G.enc.zid[G.enc.map.coin] !== u.pos) return;
    G.coinBy = u.id;
    log("scene", nm(u) + " picks up the Labyrinth's <b>silver coin</b>: the way through the maze shows, and it's no longer Difficult for the party.");
    moment(u.name + " found the silver coin.");
  }
  function sameCell(a, b) { return a.pos === b.pos; }
  function sgn(x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }
  function links(c) { return ZS()[c].links; }
  // a direction is {to: zone}; a step goes to that neighbouring zone
  function nextCell(u, dir) { return { c: dir && dir.to !== undefined ? dir.to : u.pos, r: 0 }; }
  // the neighbouring zone that gets u closest to t (keeping clear of hazards if it can)
  function toward(u, t) {
    var best = null, bs = 1e9;
    links(u.pos).forEach(function (z) {
      var sc = dist(z, t.pos) * 10 + (feat(z, 0, "hazard", u) ? 5 : 0);
      if (sc < bs) { bs = sc; best = z; }
    });
    return { to: best === null ? u.pos : best };
  }
  // a step away from a character: a neighbouring zone further from them
  // the zone one step further from `from`. A push (push: true) is aimed by
  // the pusher, who drives the target into a hazard if one is next to it;
  // anyone moving themselves keeps out of hazards. Otherwise the step goes
  // the way the push points: straight away from the pusher's zone, or, when
  // both share a zone, onward in the direction the pusher came from (or
  // away from the pusher's friends if it hasn't moved).
  function zc(z) { var r = ZS()[z].r; return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }
  function awayCell(t, from, push) {
    var d0 = dist(t.pos, from.pos), best = null, bs = -1e9, here = zc(t.pos), o = null;
    if (d0 > 0) o = zc(from.pos);
    else if (from.prevPos !== undefined && from.prevPos !== from.pos) o = zc(from.prevPos);
    else {
      var fr = G.units.filter(function (x) { return x !== from && x.side === from.side && alive(x) && x.pos !== from.pos; });
      if (fr.length) { o = [0, 0]; fr.forEach(function (x) { var c = zc(x.pos); o[0] += c[0] / fr.length; o[1] += c[1] / fr.length; }); }
    }
    var dir = o ? [here[0] - o[0], here[1] - o[1]] : [0, 0], dl = Math.hypot(dir[0], dir[1]) || 1;
    links(t.pos).forEach(function (z) {
      if (dist(z, from.pos) <= d0) return;
      if (d0 === 0 && z === from.prevPos) return; // not back past the pusher
      var c = zc(z), v = [c[0] - here[0], c[1] - here[1]], vl = Math.hypot(v[0], v[1]) || 1;
      var sc = (dir[0] * v[0] + dir[1] * v[1]) / dl / vl;
      var hz = feat(z, 0, "hazard", t);
      if (hz) sc += push ? 10 : -10;
      if (sc > bs) { bs = sc; best = z; }
    });
    return best === null ? null : { c: best, r: 0 };
  }
  // every hex a push could send t into: a neighbour further from the pusher
  // (when they share a hex, any neighbour but the one the pusher came from)
  function pushChoices(t, from) {
    var d0 = dist(t.pos, from.pos);
    return links(t.pos).filter(function (z) { return dist(z, from.pos) > d0 && !(d0 === 0 && z === from.prevPos); });
  }
  // Where a push sends t. A player's hero picks the hex on the map when
  // there's more than one; everyone else takes awayCell's pick (a hazard
  // if one is next to the target, else straight away). `opt` adds a
  // "leave it" choice (knockback is optional): returns null if taken.
  async function pushPick(t, from, opt) {
    opt = opt || {};
    var auto = awayCell(t, from, true);
    if (!auto || from.ctrl !== "me" && !gmRuns(from) || G.fast) return auto;
    var cs = pushChoices(t, from);
    if (cs.length < 2 && !opt.optional) return auto;
    return new Promise(function (resolve) {
      UI.pushPick = { t: t.id, from: from.id, who: [from.id], opts: cs, title: opt.title || "Push " + t.name, optional: !!opt.optional,
        resolve: function (c) { UI.pushPick = null; render(); resolve(c === null ? null : { c: c, r: 0 }); } };
      render();
      // bring the target's hex into view if the page has scrolled past it
      var tk = root.querySelector('.kp-board .kp-tok[data-unit="' + t.id + '"]'), tr = tk && tk.getBoundingClientRect();
      if (tr && (tr.bottom < 60 || tr.top > window.innerHeight - 120)) tk.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  // Each map is a grid of hexes ("grid": [columns, rows]), one zone to a
  // hex ("h": [column, row]); odd rows sit half a hex to the right. Hexes
  // with no zone are scenery. "odd": 1 shifts the even rows instead, so a
  // row can be added on top without moving the rest. A zone's links are the hexes it shares an
  // edge with (plus extras), and its box (z.r) is the hex's bounding box.
  var MAPW = 1000, SQ3 = Math.sqrt(3);
  function hexTouch(a, b) {
    var dr = b.h[1] - a.h[1], dc = b.h[0] - a.h[0];
    if (!dr) return Math.abs(dc) === 1;
    if (Math.abs(dr) !== 1) return false;
    return a.odd ? dc === 0 || dc === 1 : dc === -1 || dc === 0;
  }
  // a hex's corners, shrunk by `inset` map units all round
  function hexPts(z, inset) {
    var k = 1 - 2 * (inset || 0) / z.hw, x = z.cx, y = z.cy, a = z.hw / 2 * k, b = z.hh / 2 * k;
    return [[x, y - b], [x + a, y - b / 2], [x + a, y + b / 2], [x, y + b], [x - a, y + b / 2], [x - a, y - b / 2]].map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
  }
  // build each map's links (hexes that share an edge, plus extras)
  // and the step distances between every pair of zones
  function buildMap(e) {
    var Z = e.map.zones.map(function (z, i) { return Object.assign({ i: i, links: [], feats0: z.feats || [] }, z); });
    var idx = {}; Z.forEach(function (z) { idx[z.id] = z.i; });
    var hw = MAPW / (e.map.grid[0] + 0.5), hh = hw * 2 / SQ3;
    e.H = Math.round(hh * (0.75 * (e.map.grid[1] - 1) + 1));
    e.hw = hw; e.hh = hh;
    Z.forEach(function (z) {
      z.hw = hw; z.hh = hh; z.odd = (z.h[1] + (e.map.odd || 0)) % 2;
      z.cx = hw * (z.h[0] + 0.5 + (z.odd ? 0.5 : 0)); z.cy = hh * (0.5 + 0.75 * z.h[1]);
      z.r = [z.cx - hw / 2, z.cy - hh / 2, hw, hh];
    });
    var touch = hexTouch;
    var cut = {}; (e.map.cut || []).forEach(function (p) { cut[p[0] + "|" + p[1]] = cut[p[1] + "|" + p[0]] = 1; });
    Z.forEach(function (a) { Z.forEach(function (b) { if (a !== b && touch(a, b) && !cut[a.id + "|" + b.id]) a.links.push(b.i); }); });
    (e.map.add || []).forEach(function (p) { var a = Z[idx[p[0]]], b = Z[idx[p[1]]]; if (a.links.indexOf(b.i) < 0) a.links.push(b.i); if (b.links.indexOf(a.i) < 0) b.links.push(a.i); });
    var D = Z.map(function (z) {
      var d = Z.map(function () { return 99; }), q = [z.i]; d[z.i] = 0;
      while (q.length) { var x = q.shift(); Z[x].links.forEach(function (y) { if (d[y] > d[x] + 1) { d[y] = d[x] + 1; q.push(y); } }); }
      return d;
    });
    e.Z = Z; e.D = D; e.zid = idx;
  }
  // scene features: each sits on a zone of the map
  var FEAT = {
    cover: { label: "Cover", icon: "▣", text: "Against attacks from Short or further: light cover +1 Defense, heavy cover +2. Full cover can't be attacked from Short or further at all." },
    high: { label: "High ground", icon: "▲", text: "+1 boon on attacks against anyone not on high ground." },
    difficult: { label: "Difficult", icon: "≈", text: "Stepping in is a normal move; moving out of it takes your Sprint as well as your move." },
    hazard: { label: "Hazard", icon: "✕", text: "Deals damage when you're pushed into it (at least 2)." },
    conceal: { label: "Concealment", icon: "◐", text: "Attacks against you from Medium or further take a curse." }
  };
  // Hazards carry tags for what they do. Every hazard hurts when you're
  // pushed into it; the tags add the rest, and a hazard can have several
  // (boiling oil: Lingering, Hindering). No tags means Sharp: damage only.
  var HAZ = {
    lingering: { label: "Lingering", icon: "✸", lasting: true, text: "hurts again whenever you end your turn in it" },
    falling: { label: "Falling", icon: "⤓", prone: true, text: "you land Prone" },
    hindering: { label: "Hindering", icon: "≋", slow: true, text: "moving out of it takes your Sprint as well as your move" },
    sharp: { label: "Sharp", icon: "✕", text: "" }
  };
  function hazOf(f) {
    var ts = (f.tags || []).filter(function (t) { return HAZ[t]; }); if (!ts.length) ts = ["sharp"];
    var h = { label: "Hazard (" + ts.map(function (t) { return HAZ[t].label; }).join(", ") + ")", icon: HAZ[ts[0]].icon };
    var more = ts.map(function (t) { return HAZ[t].text; }).filter(Boolean);
    ts.forEach(function (t) { ["lasting", "prone", "slow"].forEach(function (k) { if (HAZ[t][k]) h[k] = true; }); });
    h.text = "Deals damage when you're pushed into it (at least 2)" + (more.length ? "; " + more.join("; ") : "") + ".";
    return h;
  }
  function featInfo(f) { return f.type === "hazard" ? hazOf(f) : FEAT[f.type]; }
  // "Heavy cover", "Light cover", the hazard's kind, or the plain label for other features
  function featLabel(f) { return f.type === "cover" ? (f.grade === "heavy" ? "Heavy cover" : f.grade === "full" ? "Full cover" : "Light cover") : featInfo(f).label; }
  function coverBonus(t, a) {
    if (!a || !t || band(a, t) < 1) return 0; // at Close cover protects both sides alike
    var c = featU(t, "cover", t);
    return c ? (c.grade === "heavy" ? 2 : c.grade === "full" ? 2 : 1) : 0;
  }
  // small top-down drawings for map zones (viewBox 0 0 40 40)
  var PROPS = {
    stair: '<rect x="4" y="6" width="32" height="6" fill="#5b5148"/><rect x="4" y="14" width="32" height="6" fill="#4d443c"/><rect x="4" y="22" width="32" height="6" fill="#40382f"/><rect x="4" y="30" width="32" height="5" fill="#332c25"/>',
    rubbish: '<rect x="3" y="18" width="13" height="11" fill="#5a4a33" transform="rotate(-12 9 23)"/><rect x="17" y="10" width="11" height="11" fill="#6b5838"/><circle cx="30" cy="28" r="6" fill="#3f4a3a"/><circle cx="12" cy="10" r="4" fill="#4a4033"/>',
    lamp: '<circle cx="20" cy="20" r="14" fill="#d8b968" opacity="0.12"/><circle cx="20" cy="20" r="7" fill="#d8b968" opacity="0.22"/><circle cx="20" cy="20" r="3" fill="#f0d898"/>',
    edge: '<rect x="0" y="0" width="40" height="5" fill="#2a2522"/><path d="M0 5 L40 5" stroke="#8a7f70" stroke-width="2" stroke-dasharray="4 3"/>',
    booth: '<rect x="7" y="9" width="26" height="22" fill="#5a3f2a" stroke="#2b1d12" stroke-width="2"/><path d="M7 9 L20 3 L33 9" fill="#7a2a1e"/><rect x="14" y="17" width="12" height="7" fill="#1d1410"/>',
    railing: '<path d="M0 6 H40 M0 34 H40" stroke="#6e5a40" stroke-width="3"/><path d="M5 6 V34 M15 6 V34 M25 6 V34 M35 6 V34" stroke="#4e402e" stroke-width="1.5" opacity="0.6"/>',
    door: '<rect x="12" y="2" width="16" height="7" fill="#3b2a1e" stroke="#1a120c"/><circle cx="25" cy="5.5" r="1" fill="#b8963f"/>',
    hooks: '<path d="M4 4 H36" stroke="#777" stroke-width="1.5"/><path d="M10 4 V12 q0 4 -3 4 M22 4 V10 q0 4 -3 4 M32 4 V14 q0 4 -3 4" stroke="#999" fill="none" stroke-width="1.4"/><ellipse cx="9" cy="24" rx="5" ry="9" fill="#6b2a22"/><ellipse cx="31" cy="27" rx="5" ry="10" fill="#5c241d"/>',
    stall: '<rect x="3" y="8" width="16" height="12" fill="#6a4a2a" stroke="#2b1d12"/><rect x="3" y="8" width="16" height="4" fill="#8a3524"/><rect x="22" y="20" width="14" height="14" fill="#5a4a33" stroke="#2b1d12"/><path d="M22 20 L36 34 M36 20 L22 34" stroke="#3a2e20"/>',
    crowd: '<g fill="#8a7a6a"><circle cx="6" cy="8" r="3"/><circle cx="15" cy="5" r="3"/><circle cx="26" cy="9" r="3"/><circle cx="35" cy="6" r="3"/><circle cx="10" cy="18" r="3"/><circle cx="21" cy="17" r="3"/><circle cx="32" cy="19" r="3"/><circle cx="5" cy="29" r="3"/><circle cx="16" cy="30" r="3"/><circle cx="27" cy="28" r="3"/><circle cx="36" cy="32" r="3"/></g>',
    smoke: '<g fill="#8a8580" opacity="0.35"><circle cx="12" cy="14" r="9"/><circle cx="24" cy="10" r="8"/><circle cx="28" cy="24" r="10"/><circle cx="14" cy="28" r="8"/></g>',
    face: '<path d="M6 14 q14 -10 28 0" stroke="#5a5048" stroke-width="2" fill="none"/><ellipse cx="13" cy="20" rx="4" ry="2" fill="#4a423b"/><ellipse cx="27" cy="20" rx="4" ry="2" fill="#4a423b"/><path d="M12 31 q8 4 16 0" stroke="#4a423b" stroke-width="2" fill="none"/>'
  };
  function zoneAt(c) { return G && G.enc && G.enc.Z && G.enc.Z[c] || null; }
  function featsAt(c, r, all) {
    var z = zoneAt(c);
    if (!z || !z.feats) return [];
    return z.feats.filter(function (f) { return all || (!f.from || G.round >= f.from) && (!f.until || G.round < f.until); });
  }
  // a flier can't fall, and a swimmer doesn't mind water
  function atHome(u, f, z) { return !!u.def && (u.def.swims && (z.t === "water" || /water/i.test(f.name)) || !!(f.tags && f.tags.indexOf("falling") >= 0 && u.def.fx && u.def.fx.flies)); }
  function feat(c, r, type, u) {
    return featsAt(c).filter(function (f) { return f.type === type && !(type === "hazard" && u && atHome(u, f, zoneAt(c))) && !(u && f.immune && f.immune.indexOf(u.key) >= 0) && !(f.maze && u && u.side === "pc" && G.coinBy); })[0] || null;
  }
  function featU(u, type, who) { return feat(u.pos, rowOf(u), type, who); }

  // ------------------------------------------------------------ heroes
  // Numbers worked out from Characters (Path base, Tier I, Attributes,
  // equipment) for the six quick-start templates in the creator.
  var HEROES = {
    cutter: {
      name: "Mathra", title: "Maya-style Cutter", path: "Edge", disc: "Cutter", origin: "Human", creed: "Royalty",
      Def: 11, HP: 13, armor: 0, guard: 3, edge: 3, hit: 0, F: 0, halo: 0, vigmax: 5, reach: 0,
      gear: "Broken heirloom jian (Medium; Balanced, Piercing)", feintCost: 1, pierce: 1,
      form: "First Cut", abil: ["Draw and Cut", "Parting Cut", "One Cut", "Clean Line", "Edge of Intent", "Half-Step"],
      loadout: ["Draw and Cut"],
      halo3: "Hair-Fine Edge: your Strikes ignore 1 Armor and reach Short.",
      sig: "Bladeless Cut", conv: "I will master the cut", convWhen: "she makes a Declared Strike", convOn: "declared"
    },
    monk: {
      name: "Gub", title: "Iron Monk brawler", path: "Breath", disc: "Iron Monk", origin: "Human", creed: "Dead Man",
      Def: 8, HP: 17, armor: 1, guard: 3, edge: 1, hit: 1, F: 0, halo: 1, vigmax: 4, reach: 0,
      gear: "Fists and a wine jug (Light). Iron Body: +1 Armor.",
      form: "The Circle", abil: ["Bottle to the Head", "Pankration Hold", "Kindle", "Anything Is a Weapon", "Planted Feet", "Round and Back"],
      loadout: ["Bottle to the Head", "Pankration Hold"],
      halo3: "Drunken Flow: every attack that misses you gives you +1 Defense until your next turn.",
      sig: "Sparrow Pecks the Ox", conv: "Never strike first", convWhen: "he attacks a foe that has already attacked the party", convOn: "avenge"
    },
    boss: {
      name: "Vorga", title: "Devil gang boss", path: "Iron", disc: "The Boss", origin: "Devil", creed: "Knight Belligerent",
      Def: 5, HP: 21, armor: 2, guard: 4, edge: 2, hit: 0, F: 0, halo: 1, vigmax: 3, reach: 0,
      gear: "Cleaver (Medium; Smashing), light armour. Comes with a crew of four lackeys.", smashing: true,
      form: "The Circle", abil: ["Get Him!", "Make an Example", "Pankration Hold", "Round and Back", "No Form at All", "Shove", "Smashing Sweep"],
      loadout: ["Get Him!", "Make an Example", "Pankration Hold"],
      halo3: "Loyalty: each lackey Press that hits gives you 1 Flame as well.",
      sig: "That's Our Boss!", conv: "My crew eats first", convWhen: "a lackey's Press hits", convOn: "crew"
    },
    angel: {
      name: "Ithiel", title: "Angel of the Thorn", path: "Iron", disc: "Wall of Throne", origin: "Angel", creed: "Concordant",
      Def: 5, HP: 22, armor: 2, guard: 5, edge: 2, hit: 0, F: 0, halo: 0, vigmax: 7, reach: 1,
      gear: "Knight's spear (Medium; Reach, Piercing), heavy armour.", pierce: 1,
      form: "Resplendent Soul", abil: ["Judgment", "Shield Wall", "Plant the Staff", "Petal Shield", "Tenets", "Law in the Bones", "Holy Fire"],
      loadout: ["Judgment", "Shield Wall", "Petal Shield"],
      halo3: "Burning Emblem: allies at Close to you gain +1 Armor.",
      sig: "Pillar of Basalt", conv: "Protect the innocent", convWhen: "she shields or rescues an ally (Shield Wall, Petal Shield, Plant the Staff, Rescue)", convOn: "protect"
    },
    white: {
      name: "Seo", title: "White Hand sorcerer", path: "Art", disc: "White Hand", origin: "Human", creed: "Atru Mystic",
      Def: 7, HP: 15, armor: 0, guard: 3, edge: 1, hit: 1, F: 1, halo: 0, vigmax: 3, reach: 0, will: true,
      gear: "Knife (Light). Words: Space, Self; Cut, Bind, Turn.",
      form: "Divided Self", abil: ["Blink Strike", "Haste", "Fold Away", "Distance Cut", "Blade of the Self", "Shared Stillness", "Knot of Distance", "Fold Aside", "Like Water", "Imperceptible Speed", "Fold Space"],
      loadout: ["Blink Strike", "Haste", "Distance Cut", "Blade of the Self", "Shared Stillness", "Knot of Distance"],
      halo3: "Shade Left Behind: when you teleport, you leave a shade where you were. As an interrupt when you're attacked, swap places with it.",
      sig: "Cut the Moment", conv: "Time is mine", convWhen: "he bends time (Haste, Imperceptible Speed, Cut the Moment)", convOn: "time"
    },
    hunter: {
      name: "Nix", title: "Goblin shadow hunter", path: "Edge", disc: "The Hunter", origin: "Servant", creed: "Royalty",
      Def: 11, HP: 13, armor: 0, guard: 4, edge: 3, hit: 1, F: 0, halo: 0, vigmax: 5, reach: 2,
      gear: "Throwing knives (Light; Thrown), light armour. Centipede Grip: +1 Edge.",
      form: "Clan Initiate", abil: ["Hamstring", "Unseen Blade", "Quarry", "Lizard Skin", "Coated Edge"],
      loadout: ["Hamstring"],
      halo3: "Shadow-Step: once a round, teleport to Close with your Quarry. Your Strikes against it get +1 boon.",
      sig: "The Empty One Watches", conv: "The contract is sacred", convWhen: "she attacks her Quarry", convOn: "quarry"
    }
  };

  // What each ability says (shown on the buttons). Quoted from the rules pages.
  var TEXT = {
    "Press": "Roll against Defense. Hit: +2 Flame, and the target's Guard drops by 1 until a Strike lands. 15+: +1 more Flame and the target loses 1. Miss: +1 Flame.",
    "Strike": "Wager Flame (at least the target's Guard). Hit: wager + Edge − Armor damage; 20+ adds your Tier. All in = Declared: +Tier damage, but a miss loses all your Flame.",
    "Crew Press": "The crew's one attack this turn, as a Press. Hit: +2 Flame to the crew, and the target's Guard drops by 1. Each lackey Press that hits can feed the Boss.",
    "Crew Strike": "The crew's one attack this turn, as a Strike: wager its Flame (at least the target's Guard). It deals +1 damage for every three bodies left, and six or more bodies give +1 boon.",
    "Feint": "Gambit. On a hit the target is Exposed: the next Strike against it needs no Guard and ignores Scale.",
    "Sprint": "Move one more band.",
    "Change shape": "Cursed Flesh, once a fight: spend your free move to change. The Hide takes damage before your HP, and your Strikes get Edge from Wildness. When the Hide breaks you're human again, and Dazed.",
    "Attack prey": "You're Lost, and the nearest creature is a friend. You have to attack them if you can reach them: a Strike if you have the Flame, otherwise a Press. End your turn without it and the beast does it anyway.",
    "Call them back": "Call the beast's name from Short: its Wildness falls by 1. Once a round.",
    "Rush": "Charge one band toward the target and, if that puts you at Close, Press it with +1 boon. You're Overextended (−2 Defense) until your next turn. You can charge into Difficult ground, not out of it.",
    "Guard Up": "+2 Defense until the start of your next turn. Cancels Overextended.",
    "Ready": "The first time before your next turn that the target ends a move within your reach, or attacks you from within your reach, you Press it at once.",
    "Gather": "Gain 1 Flame.",
    "Aim": "You give up your free move this turn: your next Strike or Press this turn against a foe at Short or further gets +1 boon.",
    "Load": "Your gun is empty. Loading it costs your free move, or an action if you've used that.",
    "Circle": "Spend your free move turning round a foe at Close. You stay where you are, and it counts as moving a band for Vertigo Bullet.",
    "Rescue": "An ally at Close who is down comes back at a quarter HP.",
    "Purge": "Purge the poison (ends Poisoned).",
    "Break free": "Break a hold (ends Immobile from a hold).",
    "Stand up": "You're no longer Prone.",
    "Draw and Cut": "Press and Strike as a single action; the Strike's wager can't exceed your Tier + 2.",
    "Parting Cut": "Interrupt. When a foe Withdraws from Close, Strike it.",
    "One Cut": "Your first Strike each fight gets +Tier Edge.",
    "Clean Line": "A Strike that hits deals +1 damage for each Press you hit this turn.",
    "Edge of Intent": "A Declared Strike ignores 1 more Armor.",
    "Half-Step": "After a Press, move one band, ignoring Withdraw.",
    "First Cut": "Your Strikes ignore 1 Armor. You can't make more than one Strike a turn.",
    "Bottle to the Head": "Press and break an improvised weapon: on a hit the target is Dazed.",
    "Pankration Hold": "Gambit. The target is Immobile and you're at Close with it until one of you spends an action to break free.",
    "Kindle": "Give an ally within Medium Flame, give vigor equal to twice the Flame spent, or clear one status for 2 Flame. Gub can Kindle himself at the same rate.",
    "Anything Is a Weapon": "Once a fight, break an improvised weapon to cancel a Strike against you or an ally at Close to you.",
    "The Circle": "While you're Still, you can't be pushed, pulled or knocked Prone, and you can use your interrupt to turn a Strike from Close: stake Flame before the foe shows its wager, up to your Tier + 3. Match the wager or beat it and the blow goes back.",
    "Lam Tavern Stance": "Stillness and the Turn, as in The Circle. Stepping away from a foe doesn't break your Stillness, but you can stake 2 less Flame.",
    "Planted Feet": "End your turn Still, with no Strike or gambit made in it: gain 1 Flame.",
    "Round and Back": "A blow you turn deals extra damage equal to half your Tier (rounded up).",
    "Heavier Than It Looks": "You can stake up to 2 more Flame on the Turn.",
    "Take Root": "A Turn that fails doesn't break your Stillness, and the Strike deals your Tier less damage.",
    "Behind the Stone": "While you're Still, allies at Close to you can't be pushed, pulled or knocked Prone.",
    "The Unmoved": "While you're Still, you can't be Dazed, Stunned or made Immobile, and you have +1 Armor (the keystone's bonus).",
    "Into the Next One": "When you turn a blow, a second foe at Close to you takes damage equal to your Tier.",
    "Empty the Hand": "Once a fight for each foe, when you turn a Strike made with a weapon, the foe is Disarmed.",
    "Borrowed Strength": "After you turn a blow, your next Strike before the end of your next turn deals extra damage equal to your Tier.",
    "Arrows Too": "Once a fight, you can turn a Strike from Short or further. It can only go back to whoever sent it.",
    "Meant for Them": "You can turn a Strike at an ally at Close to you as if it were at you. If the Turn fails, it hits you instead.",
    "Everything Comes Round": "Once a round, when you turn a blow, you get your interrupt back. A blow you turn also deals half your Tier more, rounded up (the keystone's bonus).",
    "Bigger They Are": "Pankration Hold ignores Scale and size.",
    "Over the Hip": "A foe at Close that's hit by a blow you turn is also knocked Prone.",
    "Caught Mid-Swing": "When you send a blow back at a foe at Close, you also hold it, unless you're holding someone already.",
    "Shield of Meat": "While you hold a foe, other foes take a curse on attacks against you.",
    "Nothing Is Too Big": "Your Strikes against a foe you hold deal extra damage equal to your Tier, and Pankration Hold costs 1 less Flame (the keystone's bonus).",
    "The Beetle and the Lion": "Once a fight, at Halo 6, turn a Strike from Close without staking anything, however big it is. It goes back with all the foe's Flame + its Edge + your Tier, doubled, and ignores Armor.",
    "Beneath My Feet": "You Press and Strike with kicks. Contempt: +1 each time a kick hits a foe or a foe misses you, up to half your Tier (rounded up) + 2. Each point is +1 to hit with kicks and +1 Defense. A foe's Strike that costs you HP costs you 2 Contempt. The killing blow: take your hands out against a bloodied foe at Close.",
    "Killing blow": "Your hands come out of your sleeves, against a bloodied foe at Close. No Guard, no clash, and 2 extra damage for each Contempt, but Contempt doesn't help you hit. If the foe is still standing afterwards, hit or miss, you lose all your Contempt.",
    "The Head Leaves the Body": "Once a fight, at Halo 6 and full Contempt: a killing blow against any foe at Close, bloodied or not. If it leaves the target bloodied, the target is defeated.",
    "Fine Silk": "The first time each fight that a Strike would cost you Contempt, it doesn't.",
    "The Sleeve Falls Back": "Your killing blow gets +1 boon.",
    "They All Saw That": "When your killing blow drops a foe, every other foe within Short of you loses 1 Guard, as if a Press had hit it.",
    "Wipe Your Hands": "When your killing blow drops a foe, gain Flame equal to half your Contempt (rounded up).",
    "Perhaps You Were Worthy": "When your killing blow leaves a foe standing, gain 1 Halo for each Contempt you lose.",
    "Both Hands": "Once a turn, when your killing blow drops a foe, your other hand can hit another bloodied foe at Close for half that damage, with no roll. If that one is still standing, you lose all your Contempt. Your killing blow ignores Armor (the keystone's bonus).",
    "Rising Tide": "The wave: once a turn, when your Strike hits a foe at Close, you throw it into the next foe at Close to it, and so on. It catches as many more as your Depth, with no roll, for 2 damage, then 3, then 4, minus Armor. Depth: 1, less your Burden, and 1 more for each cup, while you're bloodied, and while two foes or a mob are at Close.",
    "Drink": "Free, once a turn, up to three a fight. A cup from your own jug: +1 Depth until the fight ends. The first only warms you up. Each one after it takes 1 off all your attack rolls.",
    "High Tide": "When your Press hits, the wave from your next Strike this turn catches one body more.",
    "Undertow": "After the wave, you can pull every foe it caught one band toward you.",
    "Breaking Wave": "The wave can catch a foe at Close or Short to the last one.",
    "Heavy Crash": "The last foe the wave catches takes extra damage equal to half your Tier (rounded up).",
    "One Hundred Thirty": "Your Depth has no upper limit.",
    "Riptide": "Foes pulled by Undertow are also Prone.",
    "Second Wave": "Once a fight, when the wave has caught two or more foes, it rolls back through all of them but the last for the same damage again.",
    "Shout That Moves the Sea": "Tsunami's wave catches every foe within Long of you.",
    "Mendicant's Vow": "+1 Guard while you have no Burden: no dots of Resources or Artifact, and no heavy armour.",
    "Old Friend, the Jug": "Your second cup doesn't spoil your aim either.",
    "Swinging Wide": "When you miss a foe with two or more cups in you, the next ally to attack it before your next turn gets +1 boon.",
    "Pass the Jug": "When you Drink, an ally at Close can have a cup as well: they gain 1 Flame, and take a curse on their next attack.",
    "Nowhere Left to Fall": "Once a session, while you have no Burden, a hit that would defeat you leaves you at 1 HP instead.",
    "The First Step to Royalty": "While you have no Burden and you're bloodied, your Strikes ignore Scale and you gain 1 more Flame at the start of each of your turns. Your Depth starts at 2 (the keystone's bonus).",
    "Driving Force": "After the wave, you can push the foe you Struck and every foe the wave caught one band. A foe can't be pushed and pulled by the same wave.",
    "By the Ankle": "When you drop a foe on your turn, your next Strike before the end of your next turn deals extra damage equal to your Tier.",
    "Wave Off the Mountain": "Elite foes your wave pushes off a drop are also out of the fight (not Legends).",
    "Judge": "Free, once a turn. Name a foe you can see and say what it has done. Your held draw is meant for it: against anyone else it counts as Hold 1. If you change your mind while you hold, your Hold drops to 1.",
    "Draw": "Instead of a Press, with no roll: gain 2 Flame and 1 Hold, up to your Tier + 1 (4 at most). Your next Strike spends it. Hold 1: +2 Edge, reaches Extreme. Hold 2: +4, and the foe you judged has Hatred of you. Hold 3: +8, ignores cover, and shots at you and allies at Close take a curse. Hold 4: +12, ignores Armor, can't miss or be clashed, and it's a crit. Draw every turn or it's gone.",
    "Ease the string": "Free. Let the string back without shooting: your Hold is gone, and you can Sprint, Rush and Withdraw again.",
    "Hold the Draw": "Only a hit that deals damage of three times your Tier or more costs you Hold.",
    "Through Stone": "From Hold 2, your drawn Strike ignores cover and Armor.",
    "Breath Held Long": "Once a fight, a hit that would cost you Hold doesn't.",
    "Whiskers Blown Off": "When you let go at Hold 3 or more, every foe at Close to you is knocked Prone, and one other foe at Close to your target takes half the arrow's damage.",
    "Blown Aside": "Once a round, when a foe comes to Close to you while you're at Hold 3 or more, it's pushed back one band.",
    "Over the Horizon": "Once a fight, when an arrow you let go at Hold 4 drops its target, you're at Hold 2 again.",
    "Say It Aloud": "The first foe you judge each fight loses 2 Flame.",
    "Judge Twice": "You can have two judged foes at once.",
    "It Can Hear the String": "If you end your turn at Hold 3 or more, each foe you've judged loses 1 Flame.",
    "Wild with Joy": "Once a fight, when a foe you've judged falls to your arrow, you and every ally gain 2 Flame.",
    "Get Him!": "Every lackey Presses one foe you name.",
    "Make an Example": "Spend a lackey to gain 3 Flame.",
    "No Form at All": "+1 Defense against foes of a higher Tier.",
    "Shove": "Gambit (2 Flame with a Smashing weapon). Push the target one band; into a hazard it takes 2 damage.",
    "Smashing Sweep": "Gambit (Smashing weapon). The target is Prone and Dazed.",
    "Disarm": "Gambit (Hooked weapon). The target is Disarmed: Weakened until it spends an action to recover its weapon.",
    "Hook": "Gambit (Hooked or Flexible weapon). The target is Immobile (can't change band) until the end of its next turn.",
    "Pull": "Gambit (Pulling weapon). Drag the target one band toward you; into a hazard, it takes 2 damage.",
    "Recover weapon": "Spend an action to pick your weapon back up and end being Disarmed.",
    "Command Matter": "Art Form. Once a turn, free: take away the cover a foe within Medium hides behind, or raise cover where you stand. (Play mode picks: a foe's cover first.)",
    "Judgment": "A Strike against a Guilty foe that ignores Armor.",
    "Shield Wall": "You and allies at Close gain +2 Defense until your next turn.",
    "Plant the Staff": "Interrupt. Take a Strike meant for an ally at Close to you.",
    "Petal Shield": "You and allies at Close gain vigor equal to your Tier.",
    "Tenets": "A foe you see break a tenet of the Old Law becomes Guilty, and so does a foe that attacks an ally at Close to you: you may Strike it at Guard − 2. Here a foe also turns Guilty when it attacks someone who is bloodied, Prone, Stunned or Immobile.",
    "Law in the Bones": "Your first attack against a Guilty foe gets +1 boon.",
    "Holy Fire": "Once a fight, a Strike counts as divine: it ignores Armor.",
    "Resplendent Soul": "Your Strikes ignore Armor against devils. Once a turn, for free, show one more stage of your true form, or fold it away: Wings, Burning Crown, Whole Form.",
    "Show form": "Free, once a turn. One more stage of what's inside the armour. Wings: you fly, leaving Close is free, and your Strikes reach Short. Burning Crown: +2 Edge against devils, Legends and anything of a higher Tier, but everyone else at Close burns at the end of your turn, and −1 Defense. Whole Form: once a turn your soul strikes too, and nothing can push you, but −2 Defense in all, and if you fall your shell bursts.",
    "Fold form": "Free, instead of showing more this turn. Take back as many stages as you like.",
    "The Ancient Form": "Free, once a fight, at Halo 6. Show your Whole Form at once. Until the end of your next turn it costs no Defense, your soul strikes every foe within Short, and your Strikes deal double damage to devils, Legends and anything of a higher Tier. Afterwards you must enforce the Old Law on the nearest offender.",
    "Blink Strike": "Teleport to Close with a foe within Long and Strike it.",
    "Haste": "An ally within Short takes one action now.",
    "Fold Away": "Interrupt, 2 Flame. When an ally is attacked, teleport them one band. If that takes them out of its reach, the attack misses; if not, it takes a curse.",
    "Distance Cut": "Spell (Cut + Space). A Strike made with the Art that reaches Medium. Spend your Will die to add it to Edge.",
    "Blade of the Self": "Spell (Cut + Self). Teleport to Close with a foe within Short, then Strike it. Spend your Will die to add it to Edge.",
    "Shared Stillness": "Spell (Bind + Self), a gambit: the target is Dazed.",
    "Knot of Distance": "Spell (Bind + Space), a gambit: the target is Immobile and can't teleport.",
    "Fold Aside": "Spell (Turn + Space), interrupt. When you or an ally within Short is attacked, spend your Will die to add it to their Defense; once the attack is done, teleport them one band.",
    "Like Water": "Spell (Turn + Self), interrupt. When you're attacked, spend your Will die to add it to your Defense. If it misses, move one band.",
    "Mending Press": "Healing Press. Press an ally at Close, with no roll: they regain vigor equal to your Tier + 1.",
    "By hand": "What's on this sheet that play mode doesn't run. Pick one and it spends what it costs and goes in the log, then you change the numbers and statuses it changes.",
    "Gem form": "Gem Skin. Enter or leave the stance, free, once a turn, before you attack: +3 Armor while it's on, but your Strikes deal half damage.",
    "Lent skin": "The gem skin an ally lent you. Harden or let go, free, once a turn, before you attack: +3 Armor while you're hard, but your Strikes deal half damage.",
    "Yebn Bal Pura's Last Purity": "Free, once a story. For the rest of the fight your Clarity is 5, the eye can't hurt you, and you're immune to every status.",
    "The Worldstone Whole": "Once a story: for the rest of the fight, nothing below your Tier can hurt you or any ally within Short, and everything else deals half damage to you. Your Strikes deal no damage until the fight is over.",
    "Change Form": "One action. Switch to another Form you know. Its effect, upgrades and keystones take over from the old one's. Your passives and interrupts stay on. Your loadout stays the same, and anything you've already used up stays used.",
    "Free Rush": "One Down, Next. You dropped a foe: Rush another one, without spending an action, your Press or your free move.",
    "Petal move": "Falling Petals. Move to Close with the foe that hit an ally at your side, as your free move, even if you've used it.",
    "Hold back": "Teacher's Bruise. While it's on, your Strikes get +1 boon and a foe they drop is beaten, not dead.",
    "Subdue": "Without Harm. Your next Strike deals no damage; on a hit the target is Pacified and can't act on its next turn.",
    "Release breath": "Store the Breath. Your next Strike lets out all the Flame you've stored, as extra damage.",
    "Pay in blood": "Blood Price, once a round. Turn HP into Flame for this turn's Strike: 2 HP for each. What you don't use is gone.",
    "Drop the curse": "Three Monks. Ignore being winded for the rest of the fight, for 1 Debt to your school.",
    "Divided Self": "Once a turn, spend your Will die to teleport one band per point shown (Medium at most), ignoring Withdraw.",
    "Imperceptible Speed": "Once a round, after any ally acts, move one band (ignoring Withdraw).",
    "Fold Space": "Your free move can be a teleport, up to Medium.",
    "Hamstring": "Gambit: the Quarry is Immobile and Exposed.",
    "Unseen Blade": "A foe that hasn't noticed you counts as Exposed to your first Strike.",
    "Quarry": "Mark one foe. Your Strikes against it get +1 Edge (+2 from Tier II). When it falls, marking a new one takes an action (from Tier II it's free and at once). Finishing Blow against your Quarry adds your Halo to the damage.",
    "Lizard Skin": "Become Concealed as a free action whenever no foe is at Close.",
    "Coated Edge": "Your Strikes that hit make the target Poisoned.",
    "Clan Initiate": "Begin the fight Concealed. Your first Strike from concealment ignores Guard.",
    "Shadow-Step": "Halo 3+: once a round, teleport to Close with your Quarry. Your Strikes against your Quarry get +1 boon.",
    "Signature": "Halo 6+: your Signature. It drops Halo to 0."
  };
  var SIGTEXT = {
    "Bladeless Cut": "A Strike at any foe in sight. It ignores Armor and cover, it can't be clashed, and it always gets One Cut's bonus.",
    "Sparrow Pecks the Ox": "A Strike that ignores Guard and Scale. The target is knocked Prone and Stunned.",
    "That's Our Boss!": "With at least one lackey standing, the whole crew piles on one foe. It's Immobile and Exposed, and every Press against it this round gives double Flame.",
    "Pillar of Basalt": "Until your next turn, no foe can move to Close with you or your allies there, and Strikes on allies at Close to you hit you instead, at half damage.",
    "Cut the Moment": "Take a full extra turn immediately after this one.",
    "The Empty One Watches": "Vanish from the fight. At the start of your next turn, appear at Close to your Quarry and Strike, counting your wagered Flame twice."
  };

  var OWNSIG = Object.assign({}, SIGTEXT); // the ones play mode has rules for

  // Tier II and III builds of the same six heroes, made in the character
  // creator with "Starting above Tier I" (25 and 62 XP): each Tier's numbers,
  // Discipline rung (the core trait's or Halo active's upgrade and one more
  // ability), an Attribute dot a Tier and a few tree nodes. XP they spend
  // outside fights (actions, specialties, Merits) isn't listed. The numbers
  // are the Tier I hero's plus what the creator adds for each climb.
  var GROWN = {
    cutter: [
      { d: { Def: 1, HP: 4, guard: 1, edge: 1, F: 1, vigmax: 1 }, abil: ["Still Mind", "All or Nothing"], buys: "Grace 4. Rung 2: One Cut also comes back after each foe falls; Still Mind. Node: All or Nothing." },
      { d: { Def: 1, HP: 8, guard: 2, edge: 2, F: 2, vigmax: 4 }, abil: ["Still Mind", "All or Nothing", "Read the Line", "Two Steps", "Divide the Many"], buys: "Grace 4, Resolve 4. Rung 3: Hair-Fine Edge ignores 2 Armor and reaches Medium; Read the Line. Nodes: All or Nothing, Two Steps, Divide the Many." }
    ],
    monk: [
      { d: { HP: 5, guard: 1, edge: 1, vigmax: 1 }, abil: ["Hundred Fists", "Ringside Crowd"], load: ["Hundred Fists"], buys: "Might 4. Rung 2: Anything Is a Weapon twice a fight; Hundred Fists. Node: Ringside Crowd." },
      { d: { Def: 1, HP: 9, guard: 2, edge: 2, F: 1, vigmax: 4 }, abil: ["Hundred Fists", "Ringside Crowd", "Mockery", "Bear Hug", "Vagrant in a Barrel"], load: ["Hundred Fists", "Mockery"], buys: "Might 4, Resolve 3. Rung 3: Drunken Flow also gives 1 Flame; Mockery. Nodes: Ringside Crowd, Bear Hug, Vagrant in a Barrel (+1 Defense, counted)." }
    ],
    boss: [
      { d: { HP: 5, guard: 1, edge: 1, F: 1, vigmax: 1 }, abil: ["Swarm", "Ringside Crowd"], buys: "Might 4. Rung 2: the crew grows by two and gets +1 Defense; Swarm. Node: Ringside Crowd." },
      { d: { Def: 1, HP: 9, guard: 2, edge: 2, F: 2, vigmax: 2 }, abil: ["Swarm", "Ringside Crowd", "Rally", "Dedicated to Foolishness", "Bear Hug"], load: ["Rally"], buys: "Might 4, Grace 2. Rung 3: Loyalty also drops the target's Guard; Rally. Nodes: Ringside Crowd, Dedicated to Foolishness, Bear Hug." }
    ],
    angel: [
      { d: { HP: 6, guard: 1, edge: 1, F: 1, vigmax: 2 }, abil: ["Arrest", "Second Petal"], load: ["Arrest"], buys: "Might 4. Rung 2: Guilty foes take a curse on attacks against her allies; Arrest. Node: Second Petal." },
      { d: { Def: 1, HP: 11, guard: 2, edge: 2, F: 2, vigmax: 3 }, abil: ["Arrest", "Second Petal", "Oath of Service", "Stiff Sadness", "Shell of Ages"], load: ["Arrest"], buys: "Might 4, Grace 2. Rung 3: Burning Emblem reaches Short and gives 1 vigor; Oath of Service. Nodes: Second Petal, Stiff Sadness, Shell of Ages." }
    ],
    white: [
      { d: { HP: 4, guard: 1, edge: 1, F: 2, vigmax: 1 }, abil: ["Slow Time"], load: ["Slow Time"], buys: "Wits 4. Rung 2: Imperceptible Speed teleports; Slow Time." },
      { d: { Def: 1, HP: 8, guard: 2, edge: 2, F: 3, vigmax: 2 }, abil: ["Slow Time", "Space Cut"], load: ["Slow Time", "Space Cut"], buys: "Wits 4, Grace 3. Rung 3: the shade swap is free once a round; Space Cut." }
    ],
    hunter: [
      { d: { Def: 1, HP: 4, guard: 1, edge: 1, F: 1, vigmax: 1 }, abil: ["Hunter's Patience", "Lizard Patience"], buys: "Grace 4. Rung 2: Quarry +2 Edge and a new Quarry when it falls; Hunter's Patience. Node: Lizard Patience." },
      { d: { Def: 1, HP: 8, guard: 2, edge: 2, F: 2, vigmax: 4 }, abil: ["Hunter's Patience", "Lizard Patience", "Pack", "Only Shadows", "Antidote Habit"], load: ["Pack"], buys: "Grace 4, Resolve 3. Rung 3: Shadow-Step as often as you like; Pack. Nodes: Lizard Patience, Only Shadows, Antidote Habit." }
    ]
  };
  Object.keys(GROWN).forEach(function (k) {
    GROWN[k].forEach(function (g, i) {
      var b = HEROES[k], T = i + 2, h = Object.assign({}, b, { T: T, base: k, buys: g.buys });
      Object.keys(g.d).forEach(function (s) { h[s] = b[s] + g.d[s]; });
      h.abil = b.abil.concat(g.abil); h.loadout = b.loadout.concat(g.load || []);
      if (k === "boss") h.gear = b.gear.replace("four lackeys", "six lackeys");
      HEROES[k + T] = h;
    });
  });
  Object.assign(TEXT, {
    "Still Mind": "You can't be Dazed. When you start your turn with no foe at Close, gain 1 Flame.",
    "All or Nothing": "Your Declared Strikes deal extra damage equal to half your Tier (rounded up).",
    "Read the Line": "After any Press, hit or miss, your next Strike this turn gets +1 boon.",
    "Two Steps": "Half-Step also works after a Strike, hit or miss.",
    "Divide the Many": "A Strike also hits a second foe at Close to the target, for half damage.",
    "Hundred Fists": "Make three Presses against foes at Close, no more than two of them against the same foe.",
    "Ringside Crowd": "At the start of your turn, gain 1 Halo if two or more foes are at Close to you.",
    "Mockery": "Gambit (2 Flame). The target is Dazed and gains Hatred of you.",
    "Bear Hug": "A foe you hold takes damage equal to your Tier at the start of each of its turns.",
    "Vagrant in a Barrel": "+1 Defense while you wear no armour.",
    "Swarm": "Foes at Close to two or more lackeys take a curse on attacks.",
    "Rally": "Bring back two lost lackeys.",
    "Dedicated to Foolishness": "When you roll a 1–5 on an attack, gain 1 Flame.",
    "Arrest": "Gambit (3 Flame). The target is Immobile; if it's Guilty, also Sealed.",
    "Second Petal": "Petal Shield reaches allies at Short.",
    "Oath of Service": "Name an ally at the start of a fight: you can Plant the Staff for them at any range, even if you don't have that ability.",
    "Stiff Sadness": "When an ally at Close is defeated, gain 3 Flame and 2 Halo.",
    "Shell of Ages": "+1 Armor against Areas.",
    "Slow Time": "Gambit (3 Flame). The target is Dazed and can't use interrupts, and it acts last next round.",
    "Space Cut": "A Strike that divides space: it ignores Armor and cover, reaching Medium.",
    "Hunter's Patience": "Each round you don't attack your Quarry, gain +1 Flame (max Tier), and your next Strike against it gets +1 Edge (max Tier).",
    "Lizard Patience": "Your first Strike from concealment each fight also ignores Armor.",
    "Pack": "You and an ally each Press your Quarry; you gain the Flame from both hits.",
    "Only Shadows": "Becoming Concealed also gives +1 Defense until your next turn.",
    "Antidote Habit": "You can't be Poisoned."
  });

  // ------------------------------------------------------------ your own characters
  // The creator copies every named build (with its worked-out numbers) to this
  // list. Each becomes a hero here under the key "c:<id>". Abilities that play
  // mode knows by name work; the rest are listed on the stat card as not yet in.
  // BASE is each hero as they were made; HEROES has them in the gear they've found (play-items.js).
  var BASE = Object.assign({}, HEROES), BAG = null;
  var ROSTER_KEY = "ksbd-play-roster-v1", ROMAN = ["", "I", "II", "III", "IV", "V", "VI"];
  function roster() { try { return JSON.parse(localStorage.getItem(ROSTER_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function isCustom(k) { return String(k).indexOf("c:") === 0; }
  function templateKeys() { return Object.keys(HEROES).filter(function (k) { return !isCustom(k); }); }
  function registerRoster() {
    var r = roster();
    Object.keys(HEROES).forEach(function (k) { if (isCustom(k) && !HEROES[k].net && !r[k.slice(2)]) delete HEROES[k]; });
    Object.keys(r).forEach(function (id) { registerOne("c:" + id, r[id]); });
    if (BAG) BAG.regear();
  }
  // the dots a character rolls outside a fight; null if it was saved before the creator sent them
  function dots(o) {
    if (!o || typeof o !== "object") return null;
    var out = {}; Object.keys(o).slice(0, 12).forEach(function (k) { out[k] = clamp(Math.round(+o[k]) || 0, 0, 5); });
    return out;
  }
  function names(l, n) { return (Array.isArray(l) ? l : []).slice(0, n).map(String); }
  // [name, text] of each upgrade and keystone that adds to a Form
  function moreOf(c) { return (Array.isArray(c.formMore) ? c.formMore : []).filter(Array.isArray).slice(0, 20).map(function (m) { return [String(m[0] || ""), String(m[1] || "")]; }); }
  // the other Forms a character can change to, as the creator wrote them down
  function altForms(c) {
    var num = function (x) { return Math.round(+x) || 0; };
    return (Array.isArray(c.alts) ? c.alts : []).filter(function (a) { return a && a.form; }).slice(0, 40).map(function (a) {
      var pl = a.plan && typeof a.plan === "object" ? {} : null;
      if (pl) Object.keys(a.plan).forEach(function (k) { pl[k] = (Array.isArray(a.plan[k]) ? a.plan[k] : []).filter(function (x) { return x && x.name; }); });
      return { form: String(a.form), formText: String(a.formText || ""), formMore: moreOf(a), Def: num(a.Def), HP: num(a.HP), armor: num(a.armor), guard: num(a.guard), edge: num(a.edge), vigmax: num(a.vigmax), atags: names(a.atags, 12), plan: pl };
    });
  }
  function registerOne(key, c) {
    if (!c || !c.name) return;
    var generic = !OWNSIG[c.sig]; // SIGTEXT won't do: registering a hero twice finds its own entry there
    var net = HEROES[key] && HEROES[key].net;
    BASE[key] = HEROES[key] = {
      name: c.name, title: c.title || c.disc, path: c.path, disc: c.disc, origin: c.origin, creed: c.creed, T: clamp(+c.tier || 1, 1, 5),
      Def: c.Def, HP: c.HP, armor: c.armor, guard: c.guard, edge: c.edge, hit: c.hit || 0, F: c.F || 0, halo: c.halo || 0,
      vigmax: c.vigmax || 0, reach: c.reach || 0, will: !!c.will, feintCost: c.feintCost || 2, pierce: c.pierce || 0, smashing: !!c.smashing,
      gear: c.gear || "", form: c.form || "", formText: c.formText || "", formMore: moreOf(c), abil: (c.abil || []).slice(), loadout: (c.loadout || []).slice(),
      halo3: c.halo3 || "", sig: c.sig || "", sigText: c.sigText || "", atags: (c.atags || []).slice(), sigGeneric: generic && c.sigSlot === "Strike",
      alts: altForms(c), forms: (c.forms || []).slice(), debtMax: c.debtMax || 0, conv: majorConv(c), convText: c.conv || "", plan: c.plan || null, custom: true, saved: c.saved,
      relic: c.relic || "", resonant: !!c.resonant, noKit: !!c.noKit, acts: dots(c.acts), attrs: dots(c.attrs), specs: (Array.isArray(c.specs) ? c.specs : []).slice(0, 12).map(String),
      // what play-items.js needs to change their gear and their XP
      kit: names(c.kit, 6), relicPw: names(c.relicPw, 20), relicTrait: c.relicTrait ? String(c.relicTrait) : "", relicAt: /^(weapon|armour|worn)$/.test(c.relicAt) ? c.relicAt : "", relicsOther: clamp(Math.round(+c.relicsOther) || 0, 0, 9),
      wpnRelic: !!c.wpnRelic, armRelic: !!c.armRelic, xpLeft: clamp(Math.round(+c.xpLeft) || 0, -999, 999), xpGot: names(c.xpGot, 200), born: +c.born || 0, burden: clamp(Math.round(+c.burden) || 0, 0, 6), gave: names(c.gave, 8), wealth: clamp(Math.round(+c.wealth) || 0, 0, 5)
    };
    if (net) BASE[key].net = true;
    if (generic && c.sig) SIGTEXT[c.sig] = (c.sigText || "") + (c.sigSlot === "Strike" ? " (Play mode plays it as a Signature Strike: wager any Flame; it ignores Guard and Armor and adds your Tier to the damage.)" : " (By hand: play mode spends the action and the Halo, writes this in the log, and you apply it.)");
  }
  // the creator saves Convictions as "Major · Minor · Minor"; the first is the Major
  function majorConv(c) { return String(c.conv || "").split(" · ")[0].trim(); }
  function forgetCustom(k) {
    var r = roster(); delete r[k.slice(2)];
    try { localStorage.setItem(ROSTER_KEY, JSON.stringify(r)); } catch (e) { /* private mode */ }
    delete HEROES[k]; delete BASE[k]; delete UI.setup.party[k];
  }
  registerRoster();
  // Fights at Tiers II-V rebuild each foe d Tiers up with the foe-building
  // rules (foes.md): Guard, Edge, starting Flame and mob threshold +1 a Tier,
  // HP +3 a Tier (elites +4.5), and the full-party bonuses at the new Tier.
  // how many Tiers a fight's foes are rebuilt up: from the Tier the
  // compendium wrote the fight for to the fight Tier (never down)
  function tierUp(e, FT) { return Math.max(0, FT - (e.tier || 1)); }
  function fightTier() {
    var t = +UI.setup.tier || 0;
    if (t) return clamp(t, 1, 5);
    var on = Object.keys(UI.setup.party || {}).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && HEROES[k]; });
    return on.reduce(function (m, k) { return Math.max(m, HEROES[k].T || 1); }, 1);
  }

  // ------------------------------------------------------------ foes
  // Compendium stat blocks (Tier I encounters). mk() adds the full-party
  // changes from foes.md: +1/4 HP or bodies, +Tier to hit, +3 x Tier Edge.
  var FOES = {
    king: { name: "King of the Broken Bridge", T: 1, kind: "standard", role: "leader", Def: 8, guard: 3, edge: 2, armor: 0, HP: 9, F: 0, leads: "axe",
      moves: "Royal Toll · Action: the Axe Gang attacks now; if it hits, the king gains 1 Flame. Long Live the King: while the king stands, the gang never routs." },
    axe: { name: "Axe Gang", T: 1, kind: "mob", role: "brute", Def: 7, guard: 2, edge: 1, armor: 0, thr: 3, bodies: 6, reach: 1,
      moves: "Axe Rain: its attacks reach Short. Routs at half unless the king stands." },
    canallan: { name: "Canallan", T: 1, kind: "standard", role: "brute", Def: 6, guard: 3, edge: 3, armor: 0, HP: 14, F: 0, concealed: true, poison: true,
      moves: "From Under the Water: starts Concealed; its first Strike gets +1 boon. Filthy Bite: its Strikes leave the target Poisoned." },
    legion: { name: "Butchers' Guild legion", T: 2, kind: "standard", role: "brute", Def: 6, guard: 4, edge: 4, armor: 0, HP: 18, F: 1, weaken: true, souls: true,
      moves: "Cleaver Work: its Strikes leave the target Weakened. Many Souls: once a fight, when it drops, it stands back up at a quarter HP." },
    shades: { name: "Bound shades", T: 1, kind: "mob", role: "defender", Def: 7, guard: 3, edge: 1, armor: 0, thr: 3, bodies: 6, mindless: true, immune: ["Poisoned", "Dazed"],
      moves: "Lashed to Flesh: mindless, never routs. Poisoned and Dazed do nothing to it." },
    pushers: { name: "Gutternight pushers", T: 1, kind: "mob", role: "controller", Def: 7, guard: 2, edge: 1, armor: 0, thr: 3, bodies: 5, holyWater: true,
      moves: "Holy Water: a Press that hits on 15+ leaves the target Dazed. Routs at half." },
    dog: { name: "Gossip dog", T: 1, kind: "standard", role: "controller", Def: 8, guard: 3, edge: 2, armor: 0, HP: 9, F: 0, voice: true,
      moves: "Voice in the Dark · Gambit (2 Flame): at Short, the target gains Hatred of the dog." },
    sister: { name: "Sweetie Pie", block: "Sweetie Pie and Honey Bunch", T: 2, kind: "standard", role: "skirmisher", Def: 10, guard: 4, edge: 3, armor: 0, HP: 9, F: 1, grab: true, sisters: true,
      moves: "Sisters: when one drops, the other gains 3 Flame and Hatred of whoever did it. Viscera Grab: its Strikes leave the target Immobile." },
    bruiser: { name: "Devil gang bruiser", T: 1, kind: "standard", role: "brute", Def: 6, guard: 3, edge: 3, armor: 0, HP: 16, F: 0, devil: true, knuckle: true, blackFlame: true,
      moves: "Knuckle Iron: its Strikes get +1 Edge and push one band. Black Flame: once a fight, a Burst of black fire at Close hits everyone there, friend or foe." },
    rog: { name: "Rog", T: 1, kind: "standard", role: "brute", Def: 6, guard: 3, edge: 3, armor: 1, HP: 14, F: 0, jaws: true,
      moves: "Crocodile Jaws: its Strikes at Close hold the target (Immobile). Death Roll · Gambit (3 Flame): the held target is Prone and takes the rog's Edge." },
    oscar: { name: "Oscar", block: "Oscar (Dhuutholmel)", T: 2, kind: "elite", role: "leader", Def: 8, guard: 5, edge: 3, armor: 1, HP: 22, F: 2, devil: true, reach: 2, shootHelp: true, blackFlame: true, overbear: true,
      leads: "badstar", leadText: "calls in the Badstar: they attack now (Money and Power Through Homicide)", leadGain: "mob",
      sig: { name: "Betrayal", text: "Once a fight, when bloodied: he shoots one of his own allies for Flame. The ally takes his Strike; Oscar keeps the Flame." },
      moves: "Shoot the Help: his pistols reach Medium, with +1 boon against a target that's already hurt. Money and Power Through Homicide · Action: the Badstar attack now and gain 1 Flame. Black Flame: once a fight, a Burst of black fire at Close hits everyone there, friend or foe. Overbear: when his Strike is clashed and he is tied or losing, he can spend his interrupt to add more Flame to his total. Elite: acts twice a round." },
    badstar: { name: "Badstar", block: "Red devil war-band", T: 2, kind: "mob", role: "brute", Def: 7, guard: 3, edge: 2, armor: 0, thr: 4, bodies: 6, devil: true, drinkingSong: true,
      moves: "Drinking Song: while it has six or more bodies it gains 1 Flame at the start of each turn (and the big-mob boon). Routs at half." },
    thugs: { name: "Guild thugs", T: 1, kind: "mob", role: "brute", Def: 7, guard: 2, edge: 1, armor: 0, thr: 3, bodies: 5, pileOn: true,
      moves: "Pile On: +1 boon against a target another of its side attacked this round. Routs at half." },
    // ---- Tier II and III fights
    warband: { name: "Red devil war-band", T: 2, kind: "mob", role: "brute", Def: 7, guard: 3, edge: 2, armor: 0, thr: 4, bodies: 6, devil: true, drinkingSong: true,
      moves: "Drinking Song: while it has six or more bodies it gains 1 Flame at the start of each turn (and the big-mob boon). Routs at half." },
    wardevil: { name: "Red war devil", T: 2, kind: "standard", role: "brute", Def: 6, guard: 4, edge: 4, armor: 0, HP: 22, F: 1, devil: true, sport: true, blackFlame: true,
      moves: "Sport: when it hits with a Strike, it gains 1 Flame and laughs about it. Black Flame: once a fight, a Burst of black fire at Close hits everyone there, friend or foe." },
    imp: { name: "Blue imp", T: 1, kind: "standard", role: "controller", Def: 8, guard: 3, edge: 2, armor: 0, HP: 9, F: 0, devil: true, liar: true,
      moves: "Born Liar · Gambit (2 Flame), at Short: the target gains Hatred of another foe the imp names, until the end of its next turn. (Shiny, which steals a small item, isn't in play mode.)" },
    cutpurses: { name: "Market cutpurses", T: 1, kind: "mob", role: "skirmisher", Def: 8, guard: 2, edge: 1, armor: 0, thr: 3, bodies: 5, flees: 3,
      moves: "Never stands and fights: from round 3 the survivors run off with whatever they took. Routs at half. (Lift, which steals an item, isn't in play mode.)" },
    vash: { name: "Omun Vash", T: 2, kind: "elite", role: "leader", Def: 8, guard: 5, edge: 3, armor: 1, HP: 18, F: 2, smells: true, noStick: true, hangsBack: true,
      leads: "killboss", leadText: "points at an obstacle: KILL BOSS Strikes now (Obstacle Eliminator)", leadGain: "none",
      sig: { name: "Not Paid Enough", bloodied: true, text: "Once a fight, when bloodied: he offers double pay to every hired ally of the party. Each must win a clash of wills against him or switch sides." },
      moves: "He hides behind his hired muscle: while KILL BOSS fights, he stays back. Smells Everything: he ignores Concealment and Blinded. Obstacle Eliminator · Action: KILL BOSS makes a Strike now. Charges Never Stick: once a fight, when he would be Immobile or Sealed, he isn't. Elite: acts twice a round." },
    killboss: { name: "KILL BOSS", T: 3, kind: "elite", role: "brute", Def: 6, guard: 6, edge: 5, armor: 1, HP: 40, F: 3, devil: true, kill: true, bossPush: true, blackFlame: true,
      sig: { name: "Quits", bloodied: true, text: "Once a fight, when bloodied, he decides he's not paid enough and leaves." },
      moves: "Kill: his Strikes get +2 Edge. Boss: when he drops a foe, every other foe of his at Close is pushed one band. Black Flame: once a fight, a Burst of black fire at Close hits everyone there, friend or foe. Elite: acts twice a round." },
    ambush: { name: "Prison of Air ambushers", T: 3, kind: "mob", role: "skirmisher", Def: 8, guard: 4, edge: 3, armor: 0, thr: 5, bodies: 6, invisible: true, mindless: false,
      moves: "Invisible Blades: its attacks come through hidden doors, so it can't be targeted from beyond Close. Routs at half." },
    priest: { name: "Chain-blade priest", T: 3, kind: "standard", role: "brute", Def: 6, guard: 5, edge: 5, armor: 0, HP: 23, F: 2, reach: 1, chainsaw: true, excise: true, promotion: true,
      moves: "Chainsaw Spear: its attacks reach Short, and a Strike that hits leaves the target Vulnerable until the end of its next turn. Excise the Weakness: +1 boon against a bloodied foe. Promotion: when it drops, another priest gains 2 Flame. It never surrenders." },
    nand: { name: "Praman Nand", T: 3, kind: "Legend", role: "leader", Def: 9, guard: 7, edge: 5, armor: 2, HPper: 11, F: 4, reach: 1, bidding: true, sphinx: true,
      sig: { name: "Fire Over the Crowd", text: "Once a fight: a Wave of fire out to Medium. Strike damage at his full Flame to everyone in that band, friend or foe." },
      moves: "Legend: one turn for each hero, and once a round he shrugs off a status that has had one of his turns. He fights from his balcony: his fire reaches Short. Phase 1, Guild Master Supreme: Open the Bidding · Action: every hired foe gains 2 Flame. Lord Androsphinx · Gambit (4 Flame): the target is pushed one band and Prone. Phase 2, bloodied, The Gold Devil Shows: his Strikes become a Burst of fire on the target's zone, and a mob of guild thugs arrives. Phase 3, a quarter HP, Make an Offer: he offers the party a deal; refused, he breathes fire one last time." }
  };

  var ENCOUNTERS = [
    { id: "alley", name: "A rog in the alley", level: "Easy", text: "A rog has crawled up out of the canal and into a back alley, and the guild thugs who were meant to deal with it want your purse instead.",
      foes: [["rog", 1], ["thugs", 3]],
      map: {"bg":"roof","grid":[4,3],"zones":[{"id":"stair","name":"Doorstep stair","t":"cobble","h":[0,0],"feats":[{"type":"high","name":"Doorstep stair"}],"prop":"stair"},{"id":"door","name":"Doorway","t":"stone","h":[0,1],"prop":"door"},{"id":"back","name":"Back of the alley","t":"cobble","h":[0,2]},{"id":"rub1","name":"Rubbish heaps","t":"cobble","h":[1,0],"feats":[{"type":"cover","name":"Rubbish heaps","grade":"light"}],"prop":"rubbish"},{"id":"alleyW","name":"Alley","t":"cobble","h":[1,2]},{"id":"alleyM","name":"Middle of the alley","t":"cobble","h":[1,1]},{"id":"rub2","name":"Bins and crates","t":"cobble","h":[2,2],"feats":[{"type":"cover","name":"Bins and crates","grade":"light"}],"prop":"stall"},{"id":"lamp","name":"Under the lamp","t":"cobble","h":[2,0],"prop":"lamp"},{"id":"mouth","name":"Alley mouth","t":"cobble","h":[2,1]},{"id":"edgeN","name":"Canal edge, north","t":"stone","h":[3,0],"prop":"edge"},{"id":"edgeS","name":"Canal edge, south","t":"stone","h":[3,2],"prop":"edge"},{"id":"canal","name":"The canal","t":"water","h":[3,1],"feats":[{"type":"hazard","name":"The canal","dmg":2,"immune":["rog"],"tags":["hindering"]}]}],"pcs":["alleyW","rub1","door","back"],"foes":["lamp","mouth","alleyM"],"hide":"canal"} },
    { id: "bridge", name: "Toll on the Broken Bridge", level: "Standard", text: "A bridge in Ashton that has declared itself a kingdom wants a toll. You don't pay.",
      foes: [["king", 1], ["axe", 1], ["canallan", 3]],
      map: {"bg":"water","grid":[5,5],"zones":[{"id":"bankN","name":"Ashton bank, north","t":"cobble","h":[0,1]},{"id":"bankS","name":"Ashton bank, south","t":"cobble","h":[0,3]},{"id":"railNW","name":"North railing, west","t":"plank","h":[1,1],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"west","name":"West deck","t":"plank","h":[0,2]},{"id":"railSW","name":"South railing, west","t":"plank","h":[1,3],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"booth","name":"Toll booth","t":"plank","h":[1,2],"feats":[{"type":"cover","name":"Toll booth","grade":"heavy"}],"prop":"booth"},{"id":"railNE","name":"North railing, east","t":"plank","h":[4,1],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"mid","name":"Mid deck","t":"plank","h":[2,2]},{"id":"railSE","name":"South railing, east","t":"plank","h":[4,3],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"broken","name":"Broken span","t":"water","h":[3,2],"feats":[{"type":"hazard","name":"The broken span","dmg":2,"immune":["canallan"],"tags":["hindering"]}]},{"id":"far","name":"Far end","t":"plank","h":[4,2]},{"id":"canal","name":"Under the bridge","t":"water","h":[3,4],"feats":[{"type":"hazard","name":"The canal","dmg":2,"immune":["canallan"],"tags":["hindering"]}]},{"id":"railN2","name":"North railing, by the booth","t":"plank","h":[2,1],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"railN3","name":"North railing, by the gap","t":"plank","h":[3,1],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"railS2","name":"South railing, by the booth","t":"plank","h":[2,3],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"railS3","name":"South railing, by the gap","t":"plank","h":[3,3],"feats":[{"type":"cover","name":"Railing","grade":"light"}],"prop":"railing"},{"id":"canalN1","name":"Canal, north, west","t":"water","h":[1,0],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalN2","name":"Canal, north, by the booth","t":"water","h":[2,0],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalN3","name":"Canal, north, by the gap","t":"water","h":[3,0],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalN4","name":"Canal, north, east","t":"water","h":[4,0],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalS1","name":"Canal, south, west","t":"water","h":[1,4],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalS2","name":"Canal, south, by the booth","t":"water","h":[2,4],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]},{"id":"canalS4","name":"Canal, south, east","t":"water","h":[4,4],"feats":[{"type":"hazard","tags":["hindering"],"name":"The canal","dmg":2,"immune":["canallan"]}]}],"pcs":["west","bankN","bankS","west"],"foes":["mid","mid","booth"],"hide":"canal","odd":1} },
    { id: "hollows", name: "Night in the Hollows", level: "Hard", text: "Looking for someone in the Hollows, you walk into a butchery and a drug deal at the same time.",
      foes: [["shades", 1], ["dog", 1], ["legion", 3], ["pushers", 4]],
      map: {"bg":"wall","grid":[5,3],"zones":[{"id":"door","name":"Street door","t":"stone","h":[0,0],"prop":"door"},{"id":"front","name":"Butchery floor","t":"tile","h":[0,1]},{"id":"block","name":"Chopping block","t":"tile","h":[1,2],"prop":"stall"},{"id":"chanN","name":"Blood channel, north","t":"blood","h":[1,0],"feats":[{"type":"difficult","name":"Blood channel"}]},{"id":"chanS","name":"Blood channel, south","t":"blood","h":[1,1],"feats":[{"type":"difficult","name":"Blood channel"}]},{"id":"hooksN","name":"Hooks","t":"tile","h":[2,0],"feats":[{"type":"conceal","name":"Hooks and carcasses"}],"prop":"hooks"},{"id":"kill","name":"Killing floor","t":"blood","h":[2,1]},{"id":"rail","name":"Carcass rail","t":"tile","h":[2,2],"feats":[{"type":"conceal","name":"Carcass rail"}],"prop":"hooks"},{"id":"hang","name":"Hanging carcasses","t":"tile","h":[3,0],"feats":[{"type":"conceal","name":"Hanging carcasses"}],"prop":"hooks"},{"id":"rear","name":"Back of the butchery","t":"stone","h":[3,1]},{"id":"backrm","name":"Back room","t":"straw","h":[4,0],"prop":"lamp"},{"id":"table","name":"Drug table","t":"straw","h":[4,1],"prop":"booth"},{"id":"drain","name":"Drain","t":"mud","h":[3,2]},{"id":"exit","name":"Back door","t":"stone","h":[4,2],"prop":"door"}],"pcs":["front","door","block","front"],"foes":["kill","hang","rear","hooksN"]} },
    { id: "praman", name: "Praman Nand's daughters", level: "Hard (plays Deadly)", text: "In the House of Cockroaches on Hell 71, the Gilded Cage sends its boss's daughters to collect what it is owed.",
      foes: [["bruiser", 1], ["sister", 2], ["sister", 3], ["rog", 4]],
      map: {"bg":"wall","grid":[5,3],"zones":[{"id":"corrN","name":"North corridor","t":"stone","h":[0,0],"prop":"door"},{"id":"arcade","name":"Arcade","t":"tile","h":[0,1]},{"id":"corrS","name":"South corridor","t":"stone","h":[0,2],"prop":"door"},{"id":"floorN","name":"Market floor, north","t":"tile","h":[1,0]},{"id":"floorS","name":"Market floor, south","t":"tile","h":[1,1]},{"id":"spice","name":"Spice stalls","t":"straw","h":[2,0],"feats":[{"type":"cover","name":"Spice stalls","grade":"light"}],"prop":"stall"},{"id":"lane","name":"Market lane","t":"tile","h":[2,1]},{"id":"cloth","name":"Cloth stalls","t":"straw","h":[1,2],"feats":[{"type":"cover","name":"Cloth stalls","grade":"light"}],"prop":"stall"},{"id":"sqN","name":"Square, north","t":"cobble","h":[3,0],"feats":[{"type":"difficult","name":"Panicking crowd","from":2}],"prop":"crowd","propIf":"difficult"},{"id":"sqS","name":"Square, south","t":"cobble","h":[2,2],"feats":[{"type":"difficult","name":"Panicking crowd","from":2}],"prop":"crowd","propIf":"difficult"},{"id":"walkN","name":"Rail walk, north","t":"stone","h":[4,0]},{"id":"fount","name":"Fountain","t":"tile","h":[3,1]},{"id":"walkS","name":"Rail walk, south","t":"stone","h":[3,2]},{"id":"ledge","name":"Ledge","t":"stone","h":[4,1],"prop":"edge"},{"id":"face","name":"The god's face","t":"void","h":[4,2],"feats":[{"type":"hazard","name":"The god's face","dmg":4,"tags":["falling"]}],"prop":"face"}],"pcs":["floorN","arcade","floorS","corrN"],"foes":["sqN","sqS","fount","lane"]} },
    { id: "oscar", name: "Oscar's betrayal", level: "Tier II Hard (plays Deadly)", text: "The gang that supplied your job turns on you on the airship home. Oscar is an elite with a Signature; the hired killers from the compendium are left out so Tier I heroes stand a chance.",
      foes: [["oscar", 1], ["badstar", 3]],
      map: {"bg":"sky","grid":[5,4],"zones":[{"id":"gang","name":"Gangway","t":"plank","h":[0,2],"prop":"door"},{"id":"sternP","name":"Stern deck, port","t":"plank","h":[0,1]},{"id":"sternS","name":"Stern deck, starboard","t":"plank","h":[1,2]},{"id":"hold","name":"Cargo hold","t":"straw","h":[1,1],"feats":[{"type":"cover","name":"Cargo hold","grade":"heavy"}],"prop":"rubbish"},{"id":"nets","name":"Cargo nets","t":"plank","h":[2,2]},{"id":"waistP","name":"Waist, port","t":"plank","h":[2,1]},{"id":"waistS","name":"Waist, starboard","t":"plank","h":[3,2]},{"id":"smokeP","name":"Engine smoke","t":"plank","h":[3,1],"feats":[{"type":"conceal","name":"Smoke"}],"prop":"smoke"},{"id":"smokeS","name":"Funnel smoke","t":"plank","h":[4,2],"feats":[{"type":"conceal","name":"Smoke"}],"prop":"smoke"},{"id":"bow","name":"Bow","t":"plank","h":[4,1]},{"id":"overP","name":"Over the side, port","t":"void","h":[3,0],"feats":[{"type":"hazard","name":"Over the side","dmg":4,"tags":["falling"]}]},{"id":"overS","name":"Over the side, starboard","t":"void","h":[3,3],"feats":[{"type":"hazard","name":"Over the side","dmg":4,"tags":["falling"]}]},{"id":"overB","name":"Over the bow","t":"void","h":[4,0],"feats":[{"type":"hazard","name":"Over the side","dmg":4,"tags":["falling"]}]}],"add":[["bow","overB"]],"pcs":["sternP","gang","sternS","sternP"],"foes":["waistP","waistS","smokeP"]} },
    { id: "nightout", tier: 2, name: "Devils' night out", level: "Tier II Standard", text: "A red devil company celebrates a payday on Old King's Road, and someone insults one of them. Guild war is forbidden here; brawling is not. Stop it before the angels' bells bring the Traveling Hours down the road.",
      foes: [["warband", 1], ["wardevil", 1], ["cutpurses", 3], ["imp", 4], ["imp", 4]],
      map: {"bg":"roof","grid":[6,4],"zones":[{"id":"alley","name":"Side alley","t":"cobble","h":[0,0],"prop":"door"},{"id":"tobacco","name":"Tobacco stalls","t":"straw","h":[1,0],"feats":[{"type":"cover","name":"Tobacco stalls","grade":"light"}],"prop":"stall"},{"id":"meat","name":"Meat stalls","t":"straw","h":[2,0],"feats":[{"type":"cover","name":"Meat stalls","grade":"light"}],"prop":"hooks"},{"id":"bells","name":"Bell shrine steps","t":"stone","h":[3,0],"feats":[{"type":"high","name":"Bell shrine steps"}],"prop":"stair"},{"id":"lantern","name":"Lantern stalls","t":"straw","h":[4,0],"feats":[{"type":"cover","name":"Lantern stalls","grade":"light"}],"prop":"stall"},{"id":"roadNE","name":"Road toward Throne","t":"cobble","h":[5,0]},{"id":"roadW","name":"Road, west","t":"cobble","h":[0,1]},{"id":"road1","name":"Old King's Road","t":"cobble","h":[1,1]},{"id":"road2","name":"Road, middle","t":"cobble","h":[2,1]},{"id":"road3","name":"Road, east","t":"cobble","h":[3,1]},{"id":"road4","name":"Road by the tavern","t":"cobble","h":[4,1]},{"id":"roadE","name":"Road, far east","t":"cobble","h":[5,1]},{"id":"porch","name":"Tavern porch","t":"plank","h":[0,2],"prop":"door"},{"id":"cart","name":"Spilled tobacco cart","t":"mud","h":[1,2],"feats":[{"type":"difficult","name":"Spilled tobacco"}],"prop":"rubbish"},{"id":"jewel","name":"Jewellers' stalls","t":"straw","h":[2,2],"feats":[{"type":"cover","name":"Jewellers' stalls","grade":"light"}],"prop":"stall"},{"id":"fount","name":"Public fountain","t":"stone","h":[3,2],"feats":[{"type":"cover","name":"Fountain","grade":"heavy"}]},{"id":"tavern","name":"Devils' tavern","t":"plank","h":[4,2],"prop":"door"},{"id":"roadSE","name":"Road toward the gates","t":"cobble","h":[5,2]},{"id":"lane","name":"Back lane","t":"cobble","h":[1,3]},{"id":"yard","name":"Tavern yard","t":"cobble","h":[2,3]},{"id":"barrels","name":"Beer barrels","t":"plank","h":[3,3],"feats":[{"type":"cover","name":"Beer barrels","grade":"light"}],"prop":"rubbish"},{"id":"cellar","name":"Cellar hatch","t":"stone","h":[4,3],"prop":"door"}],"pcs":["roadW","alley","porch","roadW"],"foes":["road3","tavern","road2","bells"]} },
    { id: "pearl", tier: 2, name: "Raid on the Golden Pearl", level: "Tier II Deadly", text: "You break into the Golden Pearl to get to Omun Vash. He smells you coming, and his hired devil, KILL BOSS, quits when bloodied.",
      foes: [["vash", 1], ["killboss", 1], ["imp", 3]],
      map: {"bg":"wall","grid":[6,4],"zones":[{"id":"alley","name":"Back alley","t":"cobble","h":[0,0]},{"id":"curtN","name":"Silk curtains","t":"straw","h":[1,0],"feats":[{"type":"conceal","name":"Silk curtains"}],"prop":"smoke"},{"id":"lounge","name":"Hookah lounge","t":"straw","h":[2,0],"feats":[{"type":"difficult","name":"Olfactory hookahs"}],"prop":"smoke"},{"id":"dice","name":"Dice tables","t":"plank","h":[3,0],"feats":[{"type":"cover","name":"Dice tables","grade":"light"}],"prop":"stall"},{"id":"bar","name":"Bar","t":"plank","h":[4,0],"prop":"stall"},{"id":"office","name":"Vash's office","t":"tile","h":[5,0],"prop":"lamp"},{"id":"street","name":"Street door","t":"stone","h":[0,1],"prop":"door"},{"id":"foyer","name":"Foyer","t":"tile","h":[1,1]},{"id":"floor","name":"Gambling floor","t":"tile","h":[2,1],"prop":"stall"},{"id":"stakes","name":"High-stakes floor","t":"tile","h":[3,1]},{"id":"hall","name":"Back hall","t":"tile","h":[4,1]},{"id":"strong","name":"Strongroom","t":"stone","h":[5,1]},{"id":"gutter","name":"Gutter","t":"cobble","h":[0,2]},{"id":"curtS","name":"Silk booths","t":"straw","h":[1,2],"feats":[{"type":"conceal","name":"Silk booths"}],"prop":"smoke"},{"id":"booths","name":"Card booths","t":"plank","h":[2,2],"feats":[{"type":"cover","name":"Card booths","grade":"light"}]},{"id":"dancers","name":"Dancers' stage","t":"plank","h":[3,2],"feats":[{"type":"high","name":"Dancers' stage"}]},{"id":"vault","name":"Vault door","t":"stone","h":[4,2],"feats":[{"type":"cover","name":"Vault door","grade":"heavy"}],"prop":"door"},{"id":"bstair","name":"Back stair","t":"stone","h":[5,2],"prop":"stair"},{"id":"kitchenP","name":"Kitchen","t":"stone","h":[1,3],"feats":[{"type":"cover","name":"Kitchen counters","grade":"light"}]},{"id":"servP","name":"Servants' corridor","t":"stone","h":[2,3]},{"id":"cellarP","name":"Cellar steps","t":"stone","h":[3,3],"prop":"stair"}],"pcs":["street","alley","gutter","street"],"foes":["office","hall","floor","bar"]} },
    { id: "prison", tier: 3, name: "The Prison of Air", level: "Tier III Standard", text: "Inside Yre you cross the invisible maze while priests of the Count strike through hidden doors. The whole Prison is Difficult until someone picks up the Labyrinth's silver coin in the niche.",
      foes: [["ambush", 1], ["priest", 1], ["priest", 3]],
      map: {"bg":"sky","grid":[4,3],"zones":[{"id":"a1","name":"Air stair, top","t":"stone","h":[0,0],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}],"prop":"stair"},{"id":"a2","name":"Air stair","t":"stone","h":[0,1],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}]},{"id":"a3","name":"Folded hall, west","t":"stone","h":[0,2],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}]},{"id":"b1","name":"Coin niche","t":"stone","h":[1,0],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}],"prop":"lamp"},{"id":"b2","name":"Glass corridor","t":"stone","h":[1,1],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}]},{"id":"b3","name":"Hall of doors","t":"stone","h":[1,2],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}],"prop":"door"},{"id":"c1","name":"Hanging bridge","t":"stone","h":[2,0],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}],"prop":"railing"},{"id":"c2","name":"Open shaft","t":"void","h":[2,1],"feats":[{"type":"hazard","name":"Open shaft","dmg":4,"tags":["falling"]}]},{"id":"c3","name":"Mirror turn","t":"stone","h":[2,2],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}]},{"id":"d1","name":"Priests' gallery","t":"stone","h":[3,0],"feats":[{"type":"difficult","name":"The invisible maze","maze":true},{"type":"high","name":"Priests' gallery"}],"prop":"stair"},{"id":"d2","name":"Far door","t":"stone","h":[3,1],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}],"prop":"door"},{"id":"d3","name":"Chain chapel","t":"stone","h":[3,2],"feats":[{"type":"difficult","name":"The invisible maze","maze":true}]}],"cut":[["a1","b1"],["b3","c3"],["c1","d1"]],"coin":"b1","pcs":["a2","a1","a3","a2"],"foes":["d2","d1","d3","c1"]} },
    { id: "hell71", tier: 3, name: "Fire over Hell 71", level: "Tier III Deadly", text: "Praman Nand's pleasure house, with the bidding about to open on someone you care about. He fights from his balcony while his daughters earn their keep. A Legend: one turn for each hero.",
      foes: [["nand", 1], ["sister", 2], ["sister", 3]],
      map: {"bg":"wall","arrive":"cloak","grid":[6,4],"zones":[{"id":"cloak","name":"Cloakroom","t":"tile","h":[0,0],"prop":"door"},{"id":"bidN","name":"Bidders' floor, north","t":"tile","h":[1,0],"feats":[{"type":"difficult","name":"Crowd of bidders"}],"prop":"crowd"},{"id":"boxes","name":"Private boxes","t":"plank","h":[2,0],"feats":[{"type":"cover","name":"Private boxes","grade":"light"}]},{"id":"boxes2","name":"Upper boxes","t":"plank","h":[3,0],"feats":[{"type":"cover","name":"Upper boxes","grade":"light"}]},{"id":"wingN","name":"Stage wings, north","t":"straw","h":[4,0],"feats":[{"type":"conceal","name":"Velvet curtains"}]},{"id":"balc","name":"Nand's balcony","t":"stone","h":[5,0],"feats":[{"type":"high","name":"Nand's balcony"}],"prop":"edge"},{"id":"door","name":"Velvet door","t":"tile","h":[0,1],"prop":"door"},{"id":"bidS","name":"Bidders' floor, south","t":"tile","h":[1,1],"feats":[{"type":"difficult","name":"Crowd of bidders"}],"prop":"crowd"},{"id":"aisle","name":"Aisle","t":"tile","h":[2,1]},{"id":"front","name":"Front row","t":"tile","h":[3,1]},{"id":"stage","name":"The stage","t":"plank","h":[4,1],"prop":"lamp"},{"id":"under","name":"Under the balcony","t":"tile","h":[5,1]},{"id":"kitchen","name":"Kitchen passage","t":"stone","h":[0,2]},{"id":"bidB","name":"Bidders' floor, back","t":"tile","h":[1,2],"feats":[{"type":"difficult","name":"Crowd of bidders"}],"prop":"crowd"},{"id":"stair","name":"Servants' stair","t":"stone","h":[2,2],"prop":"stair"},{"id":"pit","name":"Orchestra pit","t":"stone","h":[3,2],"feats":[{"type":"difficult","name":"Orchestra pit"}]},{"id":"wingS","name":"Stage wings, south","t":"straw","h":[4,2],"feats":[{"type":"conceal","name":"Velvet curtains"}]},{"id":"dress","name":"Dressing rooms","t":"plank","h":[5,2],"feats":[{"type":"cover","name":"Dressing screens","grade":"light"}]},{"id":"cellar","name":"Wine cellar","t":"stone","h":[1,3],"feats":[{"type":"cover","name":"Wine racks","grade":"heavy"}]},{"id":"serv","name":"Servants' passage","t":"stone","h":[2,3]},{"id":"trap","name":"Under the stage","t":"stone","h":[3,3],"feats":[{"type":"conceal","name":"Under the stage"}]}],"pcs":["door","cloak","kitchen","door"],"foes":["balc","stage","aisle","under"]} }
  ];

  // Living scenes: each fight changes as it goes on. A feature with "from"
  // appears at the start of that round, one with "until" is gone from then;
  // "ev" picks how the change looks on the map (fire, collapse, smoke).
  var SCENE_EVENTS = {
    alley: [["lamp", { type: "hazard", name: "Burning lamp oil", tags: ["lingering"], dmg: 2, from: 3, ev: "fire", say: "The lamp crashes down and the oil catches." }],
      ["rub2", { until: "cover", at: 4 }], ["rub2", { type: "hazard", name: "Burning crates", tags: ["lingering"], dmg: 2, from: 4, ev: "fire", say: "The fire spreads to the bins and crates." }]],
    bridge: [["booth", { until: "cover", at: 3 }], ["booth", { type: "difficult", name: "Toll booth wreckage", from: 3, ev: "collapse", say: "The toll booth gives way and folds into the deck." }],
      ["mid", { type: "difficult", name: "Sagging deck", from: 5, ev: "collapse", say: "The mid deck groans and sags toward the canal." }]],
    hollows: [["hooksN", { type: "hazard", name: "Burning fat", tags: ["lingering"], dmg: 2, from: 3, ev: "fire", say: "A lamp bursts among the hooks and the fat catches." }],
      ["hang", { type: "hazard", name: "Burning carcasses", tags: ["lingering"], dmg: 2, from: 4, ev: "fire", say: "The fire runs along the hanging carcasses." }]],
    praman: [["spice", { until: "cover", at: 4 }], ["spice", { type: "hazard", name: "Burning spice", tags: ["lingering"], dmg: 2, from: 4, ev: "fire", say: "A brazier tips and the spice stalls go up." }],
      ["lane", { type: "conceal", name: "Spice smoke", from: 5, ev: "smoke", say: "Choking spice smoke rolls down the market lane." }]],
    oscar: [["smokeP", { type: "hazard", name: "Engine fire", tags: ["lingering"], dmg: 2, from: 3, ev: "fire", say: "The engine coughs fire across the port deck." }],
      ["waistP", { type: "conceal", name: "Black smoke", from: 4, ev: "smoke", say: "Black smoke pours over the port waist." }]],
    nightout: [["road1", { type: "hazard", name: "The Traveling Hours", tags: ["lingering"], dmg: 3, from: 4, ev: "collapse", say: "The angels' bells ring and the Traveling Hours roll down Old King's Road: anyone on the road is trampled." }],
      ["road2", { type: "hazard", name: "The Traveling Hours", tags: ["lingering"], dmg: 3, from: 4, ev: "collapse" }],
      ["road3", { type: "hazard", name: "The Traveling Hours", tags: ["lingering"], dmg: 3, from: 4, ev: "collapse" }],
      ["road4", { type: "hazard", name: "The Traveling Hours", tags: ["lingering"], dmg: 3, from: 4, ev: "collapse" }]],
    pearl: [["floor", { type: "conceal", name: "Hookah smoke", from: 3, ev: "smoke", say: "Sweet smoke from the olfactory hookahs drifts over the gambling floor." }],
      ["lounge", { type: "hazard", name: "Burning cushions", tags: ["lingering"], dmg: 2, from: 4, ev: "fire", say: "A hookah tips over and the silk cushions in the lounge go up." }]],
    prison: [["c1", { type: "hazard", name: "Swaying bridge", tags: ["falling"], dmg: 2, from: 4, ev: "collapse", say: "The hanging bridge over the shaft starts to sway and buck." }]],
    hell71: [["wingN", { until: "conceal", at: 3 }], ["wingN", { type: "hazard", name: "Burning curtains", tags: ["lingering"], dmg: 2, from: 3, ev: "fire", say: "A spill of fire from the balcony catches the velvet curtains." }],
      ["wingS", { until: "conceal", at: 4 }], ["wingS", { type: "hazard", name: "Burning curtains", tags: ["lingering"], dmg: 2, from: 4, ev: "fire", say: "The fire runs along the curtains to the south wing." }]]
  };
  ENCOUNTERS.forEach(function (e) {
    (SCENE_EVENTS[e.id] || []).forEach(function (x) {
      var z = e.map.zones.filter(function (q) { return q.id === x[0]; })[0];
      if (!z) return;
      z.feats = z.feats || [];
      if (x[1].until) { z.feats.forEach(function (f) { if (f.type === x[1].until && !f.until) f.until = x[1].at; }); return; }
      if (!z.feats.some(function (f) { return f.name === x[1].name; })) z.feats.push(Object.assign({}, x[1]));
    });
  });

  // the scene list for each encounter, gathered from its zones
  ENCOUNTERS.forEach(function (e) {
    gatherField(e);
    buildMap(e);
  });

  // the scene list for an encounter, gathered from its zones
  function gatherField(e) {
    var seenF = {};
    e.field = [];
    e.map.zones.forEach(function (z) {
      (z.feats || []).forEach(function (f) { var key = f.type + f.name; if (!seenF[key]) { seenF[key] = 1; e.field.push(f); } });
    });
  }
  // a set fight, or (as "fb") the one put together in the fight builder
  function findEnc(id) {
    if (id === "fb") return FIGHTS.encounter();
    return ENCOUNTERS.filter(function (e) { return e.id === id; })[0] || null;
  }

  // Every other foe in the compendium, from its stat block: hooks/foe_blocks.py
  // reads the numbers and what each move does when the site is built. The foes
  // written out in FOES above keep their own code and only take the move list.
  // what a foe's effects set on the foe itself (a monster of the player's own goes through here too)
  function wireFoe(f, x, moves) {
    f.fx = x;
    if (x.mindless) f.mindless = true;
    if (x.immune) f.immune = x.immune;
    if (x.overbear) f.overbear = true;
    if (x.sees) f.smells = true;
    if (x.swims) f.swims = true;
    if (x.devil) f.devil = true;
    if (x.sig) f.sig = { name: x.sig.name, text: x.sig.text, bloodied: x.sig.when === "bloodied", fx: x.sig };
    moves.forEach(function (m) {
      var ph = /^phase([23])$/.exec(m[0]);
      if (ph) (f.phases = f.phases || {})[ph[1]] = [m[1], m[2]];
    });
    if (x.leads !== undefined) { f.leads = "*"; f.leadText = x.leads; f.leadQuiet = !x.leads; f.leadGain = x.leadFlame ? "always" : "none"; }
  }
  var BLOCKS = (function () {
    var el = document.getElementById("ksbd-play-blocks");
    try { return el ? JSON.parse(el.textContent) : {}; } catch (e) { return {}; }
  })();
  FOES.puppet = { name: "Puppeted body", T: 1, kind: "mob", role: "brute", Def: 7, guard: 2, edge: 1, armor: 0, thr: 3, bodies: 3, F: 0, mindless: true, moves: "", hidden: true };
  FOES.rog.swims = FOES.canallan.swims = true;
  // in a fight you build, these two lead whoever is there to be led
  FOES.king.leadAny = "mob"; FOES.vash.leadAny = "any";
  (function () {
    var byBlock = {};
    Object.keys(FOES).forEach(function (k) { var b = FOES[k].block || FOES[k].name; if (!byBlock[b] || FOES[k].name === b) byBlock[b] = k; });
    Object.keys(BLOCKS).forEach(function (name) {
      var b = BLOCKS[name], hand = byBlock[name], x = b.fx || {}, f = hand && FOES[hand];
      if (!f) {
        f = FOES[b.id] = { name: name, T: b.T, kind: b.kind, role: b.role, Def: b.Def, guard: b.guard, edge: b.edge, armor: b.armor, F: b.F, reach: x.reach || 0, moves: "" };
        ["HP", "HPper", "thr", "bodies"].forEach(function (k) { if (b[k]) f[k] = b[k]; });
        if (b.kin) f[b.kin] = true;
        wireFoe(f, x, b.moves);
      }
      f.key = hand || b.id; f.list = b.moves; f.hand = !!hand; f.at = b.at; f.where = b.where; f.kin = b.kin;
      f.pairOf = x.pair || (f.sisters ? ["Sweetie Pie", "Honey Bunch"] : null);
    });
  })();

  // ------------------------------------------------------------ state
  // The tutorial (play-tutorial.js) plugs in here. While its fight is on it can
  // bring its own encounter, set a die, hide tiles and moves it hasn't taught
  // yet, and draw its coach card after each render. Empty outside the tutorial.
  var TUT = {};
  // The full-screen app's looks plug in here (play-game.js): the title screen,
  // menus, icons and crests. On the rules page GAME is empty and nothing changes.
  var GAME = APP && window.KSBDGame || {};
  // what's drawn inside a character's disc: a crest in the app, else the text
  function face(u, text) { if (hid(u)) { u = Object.assign({}, u, { bodies: "" }); if (/^\d+$/.test(String(text))) text = initials(u.name); } return GAME.face ? GAME.face(u, text) : esc(text); }
  // A shared fight (play-together.js) plugs in here. One browser, the host,
  // runs the fight; the others (NET.guest) draw a copy of G and send what they
  // tap through NET.act. A hero's `pid` names the player it belongs to.
  // Outside a shared fight NET.on is off and everything is yours.
  var NET = {};
  function pidOf(u) {
    var o = u && u.owner ? byId(u.owner) || u : u, p = o && (o.side === "foe" ? G.gm : o.pid);
    return p && NET.plays(p) ? p : NET.HOST; // whoever leaves, the host plays for them
  }
  // `NET.as` is set while the host carries out what another player asked for
  function mineU(u) { return !NET.on || pidOf(u) === (NET.as || NET.me); }
  function localU(u) { return !NET.on || pidOf(u) === NET.me; }
  function aimOf(u) { return byId(localU(u) ? UI.sel : NET.aims && NET.aims[pidOf(u)]); }
  function asks() { return !!(NET.on || UI.setup.ask); }
  // what the fight is waiting for, if it's waiting for you
  function myWait() {
    var w = G && G.waiting;
    if (!w || !NET.on) return w;
    if (UI.modal || UI.pushPick) return null;
    if (w.kind === "act" || w.kind === "foe") return mineU(w.u) ? w : null;
    var r = w.ready.filter(function (u) { return mineU(u) || !w.foe && u.ctrl === "ai" && !u.owner; });
    return r.length ? { kind: w.kind, foe: w.foe, ready: r, resolve: w.resolve } : null;
  }
  function askedMe() {
    var m = UI.modal;
    return !m || !NET.on || m.who.some(function (id) { return !m.passed[id] && mineU(byId(id)); }) ? m : null;
  }
  function optMine(o) { return !NET.on || !o.who || mineU(byId(o.who)); }
  function myPush() { var p = UI.pushPick; return !p || !NET.on || mineU(byId(p.who[0])) ? p : null; }
  function sendPush(c) { if (NET.guest) NET.act({ k: "push", c: c }); else UI.pushPick.resolve(c); }
  var G = null, CAMP = null;
  var UI = { sel: null, pending: null, logOpen: true, setup: { party: { cutter: "me", monk: "me", angel: "me", white: "me" }, enc: "bridge", ask: true, speed: 1 } };
  try { var saved = JSON.parse(localStorage.getItem("ksbd-play-v1") || "null"); if (saved) Object.assign(UI.setup, saved); } catch (e) { /* no storage */ }
  function saveSetup() { if (TUT.on || NET.guest) return; if (CAMP) CAMP.keep(); try { localStorage.setItem("ksbd-play-v1", JSON.stringify(NET.host ? NET.ownSetup(UI.setup) : UI.setup)); } catch (e) { /* no storage */ } }

  var uid = 0;
  function baseUnit(o) {
    return Object.assign({
      id: "u" + (++uid), st: {}, pressHits: 0, intReady: true, vig: 0, halo: 0, pos: 0, once: {}, attackedBy: {},
      down: false, gone: false, heldBy: null, holding: null, defBonus: 0, armorBonus: 0, nextEdge: 0, roundFlags: {}
    }, o);
  }

  // Halo cools between fights: −2 after each, never above 5; a long rest or downtime puts it out
  function haloCarried(k) { return (UI.setup.halo && UI.setup.halo[k]) || 0; }
  // Recovery (beyond-combat.md): a long rest clears one Wound, downtime clears them
  // all, and either puts Halo out. At four Wounds only downtime brings a hero back.
  function restUp(downtime) {
    var w = UI.setup.wounds || {}, left = {};
    if (!downtime) Object.keys(w).forEach(function (k) { var n = w[k] >= 4 || ((HEROES[k] || {}).gave || []).indexOf("Sleep") >= 0 ? w[k] : w[k] - 1; if (n > 0) left[k] = n; });
    UI.setup.wounds = left; UI.setup.halo = {};
    // soul burned with Aguray Mat grows back by your Tier at each long rest
    var so = UI.setup.soul || {}, ash = {};
    if (!downtime) Object.keys(so).forEach(function (k) { var n = so[k] - ((HEROES[k] || {}).T || 1); if (n > 0) ash[k] = n; });
    UI.setup.soul = ash;
    if (downtime && BAG) BAG.rested();
    UI.setup.mounts = {}; // a wrecked mount is mended, and a new one can be bonded
    // a broken oath is whole again after a long rest; a renounced one never is
    var o = UI.setup.oath || {};
    Object.keys(o).forEach(function (k) { if (o[k] === "broken") delete o[k]; });
  }
  function woundsOf(k) { return (UI.setup.wounds && UI.setup.wounds[k]) || 0; }
  // a Scar is once a session: remembered between fights until a new session
  function scarOf(k) { return (UI.setup.scars && UI.setup.scars[k]) || ""; }
  // Ki Rata gives the GM its Doom once a session, kept the same way
  function kiSeen(k) { return !!(UI.setup.seen && UI.setup.seen[k]); }
  // Convictions: the computer can't read a Conviction a player wrote, so each
  // of your own characters names the moment their Major Conviction fires.
  var CONV_TRIGGERS = {
    avenge: "you attack a foe that has already attacked the party",
    protect: "you shield or rescue an ally (Shield Wall, Petal Shield, Plant the Staff, Rescue)",
    declared: "you make a Declared Strike",
    fell: "you drop a foe",
    bloodied: "you attack while bloodied",
    signature: "you use your Signature"
  };
  function convOnOf(k) {
    var h = HEROES[k];
    if (!h || !h.custom) return h ? h.convOn || "" : "";
    var v = UI.setup.convOn && UI.setup.convOn[k];
    return CONV_TRIGGERS[v] ? v : "avenge";
  }
  function heroHas(u, h) {
    u.has = {};
    h.abil.concat([h.form]).forEach(function (a) { u.has[a] = true; });
    // these core traits aren't in the creator's list of abilities
    if (h.custom && h.disc === "Cutter") u.has["One Cut"] = true;
    if (h.custom && h.disc === "Wall of Throne") u.has.Tenets = true;
  }
  function mkHero(key, ctrl) {
    var h = HEROES[key];
    var u = baseUnit({
      key: key, tpl: h.base || key, side: "pc", ctrl: ctrl, kind: "pc", name: h.name, title: h.title, T: h.T || 1, path: h.path, disc: h.disc,
      origin: h.origin, creed: h.creed, Def: h.Def, maxHP: h.HP, HP: h.HP, armor: h.armor, guard: h.guard, edge: h.edge,
      hit: h.hit, F: h.F, halo: Math.max(h.halo, haloCarried(key)), vigmax: h.vigmax, reach: h.reach, has: {}, loadout: h.loadout.slice(), form: h.form,
      sig: h.sig, conv: h.conv, convOn: convOnOf(key), convWhen: h.custom ? CONV_TRIGGERS[convOnOf(key)] : h.convWhen, feintCost: h.feintCost || 2, pierce: h.pierce || 0, smashing: !!h.smashing, firstStrike: true, firstAttack: true,
      custom: !!h.custom, sigGeneric: !!h.sigGeneric
    });
    heroHas(u, h);
    if (h.will) u.will = 1;
    u.wounds = woundsOf(key);
    if (scarOf(key)) u.once.scar = true;
    u.debt = debtOf(key);
    if (h.slow) u.noFirstFlame = true; // more relics than their Flame can feed
    if (u.wounds) { u.woundHP = u.wounds * Math.floor(h.HP / 4); u.maxHP = u.HP = h.HP - u.woundHP; }
    // weapon tags that give gambits (combat.md): Hooked (Disarm, Hook), Flexible (Hook), Pulling (Pull)
    u.hooked = /\bHooked\b/.test(h.gear || ""); u.flexible = /\bFlexible\b/.test(h.gear || ""); u.pulling = /\bPulling\b/.test(h.gear || "");
    if (u.tpl === "hunter") { u.st.Concealed = { left: 99 }; u.unseen = true; u.clanFirst = true; }
    if (u.custom && u.form === "Clan Initiate") { u.st.Concealed = { left: 99 }; u.clanFirst = true; }
    if (u.tpl === "white") u.dividedUsed = false;
    genSetup(u, h);
    if (u.woundHP) u.maxHP = u.HP = h.HP - woundLock(u);
    var sf = gsum(u, "startF", null, null, {}), shl = gsum(u, "startHalo", null, null, {});
    if (sf.n) u.F += sf.n;
    if (u.will) u.will = Math.max(u.will, gsum(u, "startWill", null, null, {}).n);
    if (shl.n) u.halo = Math.min(10, u.halo + shl.n);
    u.F0 = u.F;
    // Blood Before Breakfast: Flame on loan, kept only by a Strike on the first turn
    var ln = gsum(u, "loanF", null, null, {});
    if (ln.n) { u.F += ln.n; u.loan = ln.n; }
    return u;
  }

  // What each foe attacks with: the Attacks line of its stat block, read when
  // the site is built (hooks/foe_attacks.py) and put in the page as JSON. A foe
  // whose name here isn't its block's title names the block in "block".
  var FOE_ATTACKS = (function () {
    var el = document.getElementById("ksbd-play-foes");
    try { return el ? JSON.parse(el.textContent) : {}; } catch (e) { return {}; }
  })();
  function foeAttacks(key) { var f = FOES[key]; return (f && FOE_ATTACKS[f.block || f.name]) || { text: "", tags: [] }; }
  function attacksLine(u) { var a = u.side === "foe" ? foeAttacks(u.key).text : ""; return a ? "<p><b>Attacks:</b> " + esc(a) + ".</p>" : ""; }
  function mkFoe(key, n, tag, up, pcs) {
    var f = FOES[key], d = up || 0, T = Math.max(f.T, Math.min(5, f.T + d));
    d = T - f.T;
    var u = baseUnit({
      key: key, side: "foe", ctrl: "ai", kind: f.kind, role: f.role, name: f.name + (tag || ""), T: T, Def: f.Def,
      armor: f.armor, guard: f.guard + d, edge: f.edge + d + 3 * T, hit: T, F: (f.F || 0) + d,
      reach: f.reach || 0, def: f, moves: f.moves, has: {}, atags: foeAttacks(key).tags.slice()
    });
    if (f.kind === "mob") {
      var b = Math.round(f.bodies * n / 4 * 1.25);
      u.bodies = u.startBodies = clamp(b, 3, 12);
      u.thr = f.thr + d;
      u.maxHP = u.HP = 1;
    } else if (f.kind === "Legend") {
      // a Legend's HP is per player character: (6 + 3 x Tier) x 3/4 each, so +2.25 a Tier up
      u.baseHP = Math.round((f.HPper + 2.25 * d) * (pcs || n || 4));
      u.maxHP = u.HP = Math.round(u.baseHP * 1.25);
      u.phase = 1;
    } else {
      u.baseHP = f.HP + Math.round(3 * d * (f.kind === "elite" ? 1.5 : 1));
      u.maxHP = u.HP = Math.round(u.baseHP * 1.25);
    }
    u.vigmax = 0;
    if (f.concealed) u.st.Concealed = { left: 99 };
    if (f.mindless) u.mindless = true;
    var x = f.fx || {};
    if (x.hide) { u.st.Concealed = { left: 99 }; u.hidOn = !!x.keepHid; }
    if (x.school) { u.school = pick(x.school); u.name += " (" + { Poisoned: "Viper", Immobile: "Spider", Vulnerable: "Scorpion", Prone: "Panther" }[u.school] + " School)"; }
    return u;
  }

  // Solo: a lone hero is the whole party, so they get the Lone Hero rules
  // and the foes drop the full-party changes. Tuned with the all-AI runs.
  var SOLO = { hp: 1.5, flame: 2, foeHP: 1, bodies: 1, eliteOnce: true, eliteHP: 0.75 };
  function soloOn(n) { return n === 1; }
  function newGame() {
    uid = 0; RNG.log = []; RNG.queue = []; zoom.k = 1;
    registerRoster(); registerGen();
    var party = Object.keys(UI.setup.party).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && HEROES[k] && woundsOf(k) < 4; });
    if (!party.length) party = ["cutter"];
    var enc = TUT.on && TUT.enc || MAPS.withMap(findEnc(UI.setup.enc) || ENCOUNTERS[0], UI.setup.map);
    var n = party.length;
    var solo = soloOn(n), tune = Object.assign({}, SOLO, UI.setup.soloTune || {});
    var FT = enc.built ? enc.tier : fightTier();
    G = { camp: TUT.on ? null : CAMP.tag(), tier: FT, solo: solo, pcCount: n, units: [], round: 0, log: [], enc: enc, over: null, turn: null, waiting: null, busy: false, token: {}, gm: TUT.on ? "" : UI.setup.gm || "", hide: !TUT.on && !!UI.setup.hideFoes, shown: {}, stats: {}, moments: [], traps: [], wards: [], turnNo: 0, hist: [] };
    enc.Z.forEach(function (z) { z.feats = z.feats0.slice(); });
    party.forEach(function (k, i) {
      var u = mkHero(k, UI.setup.party[k] === "ai" ? "ai" : "me");
      BAG.arm(u, k);
      if (NET.on && !TUT.on) u.pid = NET.seat(k);
      place(u, enc.zid[enc.map.pcs[i % enc.map.pcs.length]]);
      if (solo) { u.hpk = tune.hp; u.maxHP = Math.round(u.maxHP * tune.hp); u.HP = u.maxHP; if (u.woundHP) u.woundHP = Math.round(u.woundHP * tune.hp); u.F += tune.flame; u.lone = true; }
      var ash = Math.min((UI.setup.soul || {})[k] || 0, u.maxHP - 1);
      if (ash > 0) { u.ashes = ash; u.maxHP -= ash; u.HP = Math.min(u.HP, u.maxHP); }
      G.units.push(u);
      if (k === "boss" || HEROES[k].disc === "The Boss") {
        var c = mkFoe("thugs", 4, "");
        c.side = "pc"; c.ctrl = "ai"; c.name = u.name + "'s crew"; c.crew = true; c.owner = u.id;
        c.edge = FOES.thugs.edge; c.hit = 0; c.thr = u.T + 2; c.bodies = c.startBodies = 4 + (u.T >= 2 ? 2 : 0);
        if (u.T >= 2) c.Def += 1;
        setCell(c, u.pos, u.row);
        u.crewId = c.id;
        G.units.push(c);
        if (gtag(u, "lieut")) addLieuts(u, c, solo);
      }
    });
    var count = {};
    var foeList = solo && enc.soloFoes ? enc.soloFoes : enc.foes;
    foeList.forEach(function (e) { if (e[1] <= n) count[e[0]] = (count[e[0]] || 0) + 1; });
    var seen = {}, fi = 0;
    foeList.forEach(function (e) {
      if (e[1] > n) return;
      seen[e[0]] = (seen[e[0]] || 0) + 1;
      var tag = count[e[0]] > 1 ? " " + seen[e[0]] : "";
      // a fight you built has the bodies its stat blocks print; a set one trims its mobs for a small party
      var f = mkFoe(e[0], enc.built ? (solo ? 3.2 : 4) : n, "", tierUp(enc, FT), n);
      if (solo) {
        if (f.kind === "mob") { f.bodies = f.startBodies = Math.max(2, Math.round(f.bodies * tune.bodies)); }
        else { f.maxHP = f.HP = Math.round((f.baseHP || FOES[e[0]].HP) * tune.foeHP); }
        if (f.kind === "elite") { if (tune.eliteOnce) f.oneTurn = true; f.maxHP = f.HP = Math.round(f.HP * tune.eliteHP); }
      }
      if (FOES[e[0]].pairOf) f.name = FOES[e[0]].pairOf[(seen[e[0]] - 1) % 2];
      else if (tag) f.name += tag;
      place(f, f.def.concealed && enc.map.hide ? enc.zid[enc.map.hide] : enc.zid[enc.map.foes[fi++ % enc.map.foes.length]], true);
      G.units.push(f);
    });
    pairLeaders(enc.built);
    if (enc.built) foeSetting(enc);
    log("info", "<b>" + esc(enc.name) + "</b>. " + esc(enc.text));
    var up = tierUp(enc, FT);
    if (up) log("info", "A Tier " + ROMAN[FT] + " fight: every foe is rebuilt " + up + " Tier" + (up > 1 ? "s" : "") + " up (more Guard, Edge, HP and Flame).");
    else if (!enc.built && FT < (enc.tier || 1)) log("info", "A Tier " + ROMAN[enc.tier] + " fight against a Tier " + ROMAN[FT] + " party: the foes are as the compendium prints them, and Scale works against you.");
    if (solo) log("info", "Solo: " + nm(G.units[0]) + " fights alone as a Lone Hero (" + Math.round((tune.hp - 1) * 100) + "% more HP, +" + tune.flame + " starting Flame). The foes drop their full-party bonus HP" + (G.units.some(function (u) { return u.oneTurn; }) ? ", and an elite acts once a round instead of twice" : "") + ".");
    else if (n < 4 && !enc.built) log("info", "Scaled for " + n + " heroes: fewer foes and smaller mobs.");
    sideOf("pc").filter(function (u) { return u.has && u.has["Oath of Service"]; }).forEach(function (u) {
      var ward = sideOf("pc").filter(function (x) { return x !== u && !x.crew; }).sort(function (a, b) { return a.maxHP - b.maxHP; })[0];
      if (ward) { u.oath = ward.id; log("pc", nm(u) + " swears an Oath of Service to " + nm(ward) + ": she can Plant the Staff for them at any range."); }
    });
    G.units.forEach(function (u) { if (u.gp && u.gp.length) gtrig(u, "fightStart", null, {}); });
    sideOf("pc").forEach(function (u) { if (hunts(u) && !u.quarry) autoQuarry(u); });
    sideOf("pc").forEach(function (u) { if (bowForm(u) && u.has["Fifteen Miles"]) { u.drawN = 1; log("pc", nm(u) + " comes to the fight with an arrow on the string: Hold 1 (Fifteen Miles)."); } });
    G.units.forEach(function (u) { if (u.form === "Drinking Edge" && u.has && u.has["Drinking Edge"] && !u.iron) log("info", nm(u) + "'s weapon can't drink, so Drinking Edge does nothing: it needs iron or steel that touches the wound."); });
    UI.sel = null; UI.pending = null; UI.card = null; UI.rangeFrom = null;
    fxQueue.length = 0; fxLayer.textContent = "";
    root.innerHTML = ""; UI.sheet = null; UI.tools = UI.peek = false; UI.hand = UI.call = null;
    render();
    runGame().catch(function (e) { console.error(e); log("info", "Something went wrong: " + esc(e.message)); render(); });
  }

  // who leads whom. In a fight you build, a leader without its own followers
  // takes over someone else who is there to be led.
  function pairLeaders(any) {
    G.units.forEach(function (u) {
      var L = u.def && u.def.leads;
      if (!L || u.side !== "foe") return;
      var free = G.units.filter(function (x) { return x.side === "foe" && x !== u && !x.ledBy; });
      var m = free.filter(function (x) { return L === "*" ? x.kind === "mob" : x.key === L; })[0];
      if (!m && any && u.def.leadAny) {
        m = free.filter(function (x) { return x.kind === "mob"; })[0] ||
          u.def.leadAny === "any" && free.filter(function (x) { return x.kind !== "Legend"; }).sort(function (a, b) { return b.edge - a.edge; })[0];
      }
      if (m) m.ledBy = u.id;
    });
  }
  // what some foes bring to a fight you build: the bodies that fight for them, and their webs
  function foeSetting(enc) {
    sideOf("foe").slice().forEach(function (u) {
      var x = ffx(u);
      (x.with || []).forEach(function (k) {
        var m = spawnFoe(k, 0, u.pos, (FOES[k].kind === "mob" && /s$/.test(FOES[k].name) ? "come" : "comes") + " with " + esc(u.name));
        if (m) { m.acted = 0; if (u.def.leads && !G.units.some(function (y) { return y.ledBy === u.id; })) m.ledBy = u.id; }
      });
      if (x.hide) used(u, "hide");
      if (x.webs) {
        used(u, "webs");
        enc.Z.filter(function (z) { return !z.feats.length && dist(u.pos, z.i) <= 2; }).sort(function (a, b) { return dist(u.pos, a.i) - dist(u.pos, b.i); }).slice(0, x.webs)
          .forEach(function (z) { z.feats.push({ type: "difficult", name: "Webs", immune: [u.key] }); });
      }
    });
  }

  // The Lieutenant (disciplines.md, The Boss): one of the lackeys is an elite, two with the
  // mastery. It has the elite row of the foe-building table (foes.md) at the Boss's Tier with
  // every number one lower, and none of the extras foes get against a full party. Each one takes
  // the place of a body in the crew.
  var LIEUT = { turns: 2 };
  function addLieuts(boss, c, solo) {
    Object.assign(LIEUT, { turns: 2 }, UI.setup.lieutTune || {});
    var n = gtag(boss, "lieut2") ? 2 : 1, T = boss.T;
    c.bodies = c.startBodies = c.startBodies - n;
    boss.lieuts = [];
    for (var i = 0; i < n; i++) {
      var l = baseUnit({
        key: "lieut", tpl: "lieut", side: "pc", ctrl: "ai", kind: "elite", role: "lieutenant", lieut: true, owner: boss.id, no: i, custom: true,
        name: boss.name + "'s Lieutenant" + (n > 1 ? " " + (i + 1) : ""), title: "elite lackey", T: T,
        Def: 7 + (T >= 2 ? 1 : 0), armor: 0, guard: T + 2, edge: T, hit: 0, F: T - 1, vigmax: 0, reach: boss.reach, has: {}, loadout: [], form: "",
        feintCost: 2, pierce: 0, smashing: boss.smashing, hooked: boss.hooked, flexible: boss.flexible, pulling: boss.pulling, firstStrike: true, firstAttack: true
      });
      l.maxHP = l.HP = Math.round((6 + 3 * T) * 1.5) - 1;
      l.once.scar = true; // a Scar is for heroes
      if (solo || LIEUT.turns === 1 || i > 0) l.oneTurn = true; // the second one takes a single turn a round
      lieutKit(l, boss, "", []);
      setCell(l, boss.pos, boss.row);
      l.ctrl = crewCommanded(boss) ? "me" : "ai";
      boss.lieuts.push(l.id);
      G.units.push(l);
    }
  }
  // what Rally could bring back, and whether its mastery has a Lieutenant to heal
  function lostLackeys(boss) { var c = byId(boss.crewId); return (c ? c.startBodies - Math.max(0, c.bodies) : 0) + lieutsOf(boss).filter(function (l) { return l.down; }).length; }
  function lieutHurt(boss) { return gtag(boss, "rallyLieut") && lieutsOf(boss).some(function (l) { return alive(l) && l.HP < l.maxHP; }); }
  function lieutsOf(boss) { return ((boss && boss.lieuts) || []).map(byId).filter(Boolean); }
  // every lackey still standing: the crew and the Lieutenants
  function lackeysOf(boss) { return [byId(boss.crewId)].concat(lieutsOf(boss)).filter(function (c) { return c && alive(c); }); }
  // whose lackey this is, if it's one
  function bossOf(u) { return (u.crew && !u.summon || u.lieut) && u.owner ? byId(u.owner) : null; }
  // give it a Form and abilities of the Boss's (its talents): they run as they do for your own characters
  function lieutKit(l, boss, form, abil) {
    var h = HEROES[boss.key] || {};
    var acts = abil.filter(function (n) { return isActive(afx(n)) || actionById(n); });
    // what the Boss has learned to improve an ability comes with it
    var ups = (h.abil || []).filter(function (n) { var s = afx(n); return s && s.t === "U" && abil.indexOf(s.up) >= 0; });
    var k = { custom: true, flat: true, abil: abil.concat(ups), loadout: acts, form: form, disc: "", relic: "", atags: h.atags || boss.atags || [], gear: h.gear || "", plan: null };
    l.form = form; l.loadout = acts.slice(); l.kit = abil.slice(); l.has = {};
    k.abil.concat(form ? [form] : []).forEach(function (n) { l.has[n] = true; });
    if (form === "Clan Initiate") { l.st.Concealed = { left: 99 }; l.clanFirst = true; }
    if (form === "First Purity") l.armor += 1; // its flat bonus: a character's is in the creator's numbers
    genSetup(l, k);
  }
  // the root Forms of the style trees a character knows
  function formsKnown(h) {
    if (h.forms && h.forms.length) return h.forms.filter(function (n) { return afx(n) && afx(n).t === "F"; });
    var srcs = {};
    h.abil.concat(h.form ? [h.form] : []).forEach(function (n) { var s = afx(n); if (s && s.g === "s") srcs[s.src] = 1; });
    return Object.keys(AFX).filter(function (n) { return n.indexOf("::") < 0 && AFX[n].t === "F" && srcs[AFX[n].src]; });
  }
  // the abilities a Boss can lend: style nodes play mode runs. The Boss's own Discipline
  // abilities all need a crew, a relic's powers need the relic, and a spell needs a Will die.
  function lendable(h) {
    return h.abil.filter(function (n, i) { var s = afx(n); return s && s.g === "s" && "AGPI".indexOf(s.t) >= 0 && playLevel(n) && s.s !== "story" && h.abil.indexOf(n) === i; });
  }
  // the computer's pick: things to do before things that just are
  function lendRank(n) { var s = afx(n), at = s.atk || {}; return at.kind === "strike" || at.kind === "press" ? 5 - (s.c || 0) * 0.5 : s.t === "I" ? 3.5 : s.t === "G" ? 3 : s.t === "A" ? 2 : 1; }
  // before the first round: which Form it fights in and which two abilities it uses
  async function lieutSetup(boss, me, tok) {
    var h = HEROES[boss.key], ls = lieutsOf(boss);
    if (!h || !ls.length) return;
    var forms = gtag(boss, "lieutForm") ? formsKnown(h) : [], abil = gtag(boss, "lieutAbil") ? lendable(h) : [];
    if (!forms.length && !abil.length) return;
    var mem = (UI.setup.lieut || {})[boss.key] || [];
    for (var i = 0; i < ls.length; i++) {
      var l = ls[i], was = mem[i] || {};
      var form = forms.indexOf(was.form) >= 0 ? was.form : forms.indexOf(h.form) >= 0 ? h.form : forms[0] || "";
      var picks = (was.abil || []).filter(function (n) { return abil.indexOf(n) >= 0; }).slice(0, 2);
      abil.slice().sort(function (a, b) { return lendRank(b) - lendRank(a); }).forEach(function (n) { if (picks.length < 2 && picks.indexOf(n) < 0) picks.push(n); });
      if (me && (forms.length > 1 || abil.length > 2)) {
        var keep = await askModal(boss, l.name, "How does " + nm(l) + " fight?", [{ label: [form, picks.join(" and ")].filter(Boolean).join(", with "), text: was.abil || was.form ? "As last time" : "The computer's pick", v: 1 }, { label: "Choose", text: [forms.length > 1 ? "its Form" : "", abil.length > 2 ? "its two abilities" : ""].filter(Boolean).join(" and "), v: 2 }]);
        if (G.token !== tok) return;
        if (keep === 2) {
          if (forms.length > 1) form = await askModal(boss, l.name + ": its Form", "It fights in a Form from a tree " + nm(boss) + " knows.", forms.map(function (n) { return { label: n, text: afx(n).src, v: n }; }), forms.length > 4 ? "kp-mgrid" : "");
          if (G.token !== tok) return;
          if (abil.length > 2) {
            picks = [];
            for (var k = 0; k < 2; k++) {
              picks.push(await askModal(boss, l.name + ": " + (k ? "second" : "first") + " ability", "It can use two of " + nm(boss) + "'s abilities.", abil.filter(function (n) { return picks.indexOf(n) < 0; }).map(function (n) { return { label: n, text: TEXT[n] || abilText(h, n), v: n }; }), "kp-mgrid"));
              if (G.token !== tok) return;
            }
          }
        }
      }
      mem[i] = { form: form, abil: picks };
      lieutKit(l, boss, form, picks);
      if (l.gp && l.gp.length) gtrig(l, "fightStart", null, {});
      log("pc", nm(l) + " fights" + (form ? " in " + esc(form) : "") + (picks.length ? " with " + picks.map(esc).join(" and ") : "") + " (Lieutenant).");
    }
    if (me) { (UI.setup.lieut = UI.setup.lieut || {})[boss.key] = mem; saveSetup(); }
  }
  function abilText(h, n) {
    var out = "", pl = h.plan || {};
    Object.keys(pl).forEach(function (k) { (pl[k] || []).forEach(function (x) { if (x.name === n) out = out || x.text || ""; }); });
    return out || (afx(n) || {}).src || "";
  }

  // put a unit on a zone, or the nearest one that isn't a hazard for it
  function place(u, c) {
    // a concealed foe may start in a hazard it's immune to; anyone else
    // starts in the nearest zone that isn't a hazard for them
    if (!feat(c, 0, "hazard", u) || (u.def && u.def.concealed)) { setCell(u, c); return; }
    var best = c, bd = 99;
    ZS().forEach(function (z) { if (!feat(z.i, 0, "hazard", u) && dist(c, z.i) < bd) { bd = dist(c, z.i); best = z.i; } });
    setCell(u, best);
  }
  function byKey(k) { return G.units.filter(function (u) { return u.tpl === k && u.side === "pc" && !u.crew; })[0]; }
  function byId(id) { return G.units.filter(function (u) { return u.id === id; })[0]; }
  function alive(u) { return u && !u.gone && !u.down && (u.kind !== "mob" || u.bodies > 0); }
  function sideOf(side) { return G.units.filter(function (u) { return u.side === side && alive(u); }); }
  function enemies(u) { return sideOf(u.side === "pc" ? "foe" : "pc").filter(function (x) { return !x.vanishTill; }); }
  function allies(u) { return sideOf(u.side).filter(function (x) { return x !== u; }); }
  function heroes() { return G.units.filter(function (u) { return u.side === "pc" && !u.crew && !u.lieut && !u.gone; }); }
  function bloodied(u) { return u.kind !== "mob" && u.HP <= Math.floor(u.maxHP / 2); }
  function S(u, s) { return !!u.st[s]; }

  function moment(text) { if (G) G.moments.push({ r: G.round, text: text }); }
  function stat(u, k, n) { if (!G || !u) return; var x = G.stats[u.id] || (G.stats[u.id] = { dealt: 0, taken: 0, wager: 0, hits: 0, misses: 0, bodies: 0 }); x[k] = (x[k] || 0) + n; }
  // ---- hidden foe stats (a setup option): the heroes' players see a foe's
  // Flame, its Guard and whether it's bloodied, and each of its moves once it
  // has used it. secret(u) is for text built for a hero's player; hid(u) is
  // for what this screen draws, so whoever runs the foes sees them in full.
  function secret(u) { return !!(G && G.hide && !G.over && u && u.side === "foe" && u.read !== "stats" && u.read !== "all"); }
  function hid(u) { return secret(u) && !seesFoes(); }
  function seesFoes() { return !!UI.peek && !NET.guest || !!G.gm && (NET.on ? G.gm === NET.me : G.gm === NET.HOST); }
  function hurt(u) { return u.kind === "mob" ? u.bodies <= u.startBodies / 2 : bloodied(u); }
  // a number in a log line that only some may read: kp-hq shows as "?", kp-hd not at all
  function veil(u, text, cls) { return secret(u) ? '<span class="' + (cls || "kp-hd") + '">' + text + "</span>" : text; }
  var VEIL = /<span class="kp-h([dq])">[^<]*<\/span>/g;
  function veiled(l) { return G.hide && !G.over && !seesFoes() && l.html.search(VEIL) >= 0; }
  function logText(l) { return veiled(l) ? l.html.replace(VEIL, function (m, k) { return k === "q" ? "?" : ""; }) : l.html; }
  // a foe's moves as [slot, name, text, , , effects], from its stat block or its
  // notes. A Legend's phase that lists several moves counts as several.
  var ML = {};
  function moveList(f) {
    if (f.list && f.key && ML[f.key] && ML[f.key].of === f.list) return ML[f.key];
    if (f.list) {
      var out = [];
      f.list.forEach(function (m) {
        if (!m[1] || m[0] === "note") return;
        var ph = /^phase/.test(m[0]), many = [], re = /([A-Z][^(),.:;]{2,40}) \(([^()]+)\)/g, x;
        while (ph && (x = re.exec(m[2]))) many.push(["", x[1].replace(/^(?:And|Then) /, ""), x[2].charAt(0).toUpperCase() + x[2].slice(1) + ".", "", "", m[5]]);
        if (many.length) out = out.concat(many); else out.push(ph ? [m[0], m[1], m[2], m[3], m[4], m[5]] : m);
      });
      if (f.key) { ML[f.key] = out; out.of = f.list; }
      return out;
    }
    return String(f.moves || "").split(/\.\s+(?=[A-Z][^:.]{1,40}:)/).map(function (m) { var k = m.indexOf(":"); return k > 0 && k < 42 ? ["", m.slice(0, k).split(" · ")[0], m.slice(k + 1).trim()] : null; }).filter(Boolean);
  }
  function show(u, name) { if (!G.shown) G.shown = {}; (G.shown[u.key] || (G.shown[u.key] = {}))[name] = 1; }
  function shown(u, name) { return !!(G.shown && G.shown[u.key] && G.shown[u.key][name]); }
  // one of a compendium foe's effects just happened, so whatever move gives it shows.
  // A phase's own moves share its effects: those show by what they say (see struckBy).
  function used(u, keys) {
    if (!G.hide || !u || u.side !== "foe" || !u.def) return;
    keys = [].concat(keys);
    moveList(u.def).forEach(function (m) { if (m[5] && keys.some(function (k) { return m[5][k] !== undefined; }) && !shown(u, m[1])) show(u, m[1]); });
  }
  // the same for a move that says so in words: its text matches, and names the status
  function saidOf(u, re, word) {
    if (!G.hide || !u || u.side !== "foe" || !u.def) return;
    moveList(u.def).forEach(function (m) { if (re.test(m[2]) && (!word || m[2].indexOf(word) >= 0)) show(u, m[1]); });
  }
  // its Strike landed, or its Press landed well: whatever the move says about that has been seen
  var ON_HIT = /\b(?:a|its|his|her|their|the)(?: first)? Strikes? (?:at|that|with|leave|in a|become|gets?|ignore)|\bstrikes? leave|\bhits? with a Strike|\battacks reach|^Strike/i,
    ON_MISS = /\bagainst (?:it|her|him|them)\b|\bagainst a target|\bAttacks against|\btake a Strike|\bwould drop|^once a /i;
  function struckBy(u, kind) {
    if (!G.hide || !u || u.side !== "foe" || !u.def) return;
    moveList(u.def).forEach(function (m) {
      if (m[0] && m[0] !== "phase" + (u.phase || 1) || shown(u, m[1])) return;
      if (kind === "press" ? /Press that hits/.test(m[2]) : ON_HIT.test(m[2]) && !ON_MISS.test(m[2])) show(u, m[1]);
    });
  }
  // a log line that names a foe and one of its moves: the table has seen it
  function spot(html) {
    var said = html.replace(/<[^>]*>/g, "");
    G.units.forEach(function (u) {
      if (u.side !== "foe" || !u.def || said.indexOf(esc(u.name)) < 0) return;
      moveList(u.def).forEach(function (m) { if (!shown(u, m[1]) && said.indexOf(esc(m[1])) >= 0) show(u, m[1]); });
    });
  }
  function shownHtml(u) {
    var ms = moveList(u.def || {}).filter(function (m) { return u.read === "moves" || shown(u, m[1]); });
    var att = shown(u, "*") ? attacksLine(u) : "";
    return '<div class="kp-scab">' + (att || ms.length ? att + ms.map(function (m) { return "<p><b>" + esc(m[1]) + "</b>" + (m[0] ? ' <span class="kp-hint">' + esc(FIGHTS.slot(m[0])) + "</span>" : "") + ": " + esc(m[2]) + "</p>"; }).join("") : "") +
      '<p class="kp-hint">' + (att || ms.length ? "Anything else it can do shows here once it has done it." : "Its moves show here once it has used them.") + "</p></div>";
  }
  function hidLine(u, ref) { return "Flame " + u.F + ", Guard " + guardOf(u, ref) + (hurt(u) ? ", bloodied" : ""); }

  // a log line can carry the maths behind it (shown when you hover it): either
  // passed in, or picked up from a roll marker that rollAttack put in the text
  var MATH = {}, mathN = 0;
  function log(cls, html, math) {
    G.logN = (G.logN || 0) + 1;
    var e = { cls: cls, html: html, r: G.round };
    var mm = /data-mi="(\d+)"/.exec(html);
    if (mm && MATH[mm[1]]) { e.m = MATH[mm[1]]; delete MATH[mm[1]]; }
    if (math) e.m = (e.m || []).concat(math);
    G.log.push(e); if (G.log.length > 400) G.log.shift();
    if (G.units) spot(html);
  }
  function nm(u) { return '<b class="kp-n kp-' + u.side + '">' + esc(u.name) + "</b>"; }
  function pause(ms) {
    var s = UI.setup.speed, tok = G.token;
    if (!s || G.fast) return Promise.resolve();
    return new Promise(function (r) { (NET.on ? NET.wait : setTimeout)(function () { if (G && G.token === tok) r(); }, ms / s); });
  }

  // ------------------------------------------------------------ numbers
  function haloLit(u, n) { return u.side === "pc" && u.halo >= n; }
  function defense(t, a) {
    var x = t.Def + t.defBonus;
    if (t.shieldBy && alive(byId(t.shieldBy))) x += 2;
    if (t.has && t.has["No Form at All"] && a && a.T > t.T) x += 1;
    if (t.tempDef) x += t.tempDef;
    x -= formCost(t);
    x += contemptOf(t);
    if (t.holding && ffx(t).bloat) x -= ffx(t).bloat;
    if (t.st && t.st.Overextended) x -= 2;
    if (t.st && t.st.Guarded) x += 2;
    if (heavyNow(t)) x -= 1;
    x += coverBonus(t, a) + saddle(t, a);
    if (t.gp) x += gsum(t, "def", null, a, { preview: true }).n;
    x += wardCover(t, a);
    return x;
  }
  // what makes up a Defense number, for the log's maths
  function defLines(t, a) {
    var out = ["base " + t.Def];
    if (t.defBonus) out.push((t.defBonus > 0 ? "+" : "") + t.defBonus + " gear/abilities");
    if (t.shieldBy && alive(byId(t.shieldBy))) out.push("+2 Shield Wall");
    if (t.has && t.has["No Form at All"] && a && a.T > t.T) out.push("+1 No Form at All");
    if (t.tempDef) out.push("+" + t.tempDef + " this round");
    if (t.holding && ffx(t).bloat) out.push("−" + ffx(t).bloat + " Bloated");
    if (contemptOf(t)) out.push("+" + contemptOf(t) + " Contempt");
    if (formCost(t)) out.push("−" + formCost(t) + " " + STAGES[formUp(t)]);
    if (t.st && t.st.Overextended) out.push("−2 Overextended");
    if (t.st && t.st.Guarded) out.push("+2 Guard Up");
    if (heavyNow(t)) out.push("−1 Solid");
    if (saddle(t, a)) out.push("+1 in the saddle");
    var cb = coverBonus(t, a); if (cb) out.push("+" + cb + " " + featLabel(featU(t, "cover", t)).toLowerCase());
    var gd = t.gp ? gsum(t, "def", null, a, { preview: true }) : { n: 0 };
    if (gd.n) out.push("+" + gd.n + " " + gd.why.join(", "));
    if (wardCover(t, a)) out.push("+1 blessed ground");
    return out.length > 1 ? out : [];
  }
  // the Walls of Throne still standing: the ones who judge by the Old Law
  function wallsOf() { return G.units.filter(function (w) { return w.side === "pc" && alive(w) && w.has && w.has.Tenets; }); }
  // the Wall's Burning Emblem: +1 Armor to allies at Close (within Short from rung 3)
  function emblemOn(t) {
    var angel = G.units.filter(function (x) { return x.tpl === "angel" && x.side === "pc" && alive(x); })[0];
    return !!(angel && angel !== t && haloLit(angel, 3) && band(angel, t) <= (angel.T >= 3 ? 1 : 0));
  }
  // an area's damage after Armor (Shell of Ages adds 1 Armor against Areas)
  function areaArmor(t) { return Math.min(3, armorOf(t) + (t.has && t.has["Shell of Ages"] ? 1 : 0) + (t.gp && t.gp.length ? gsum(t, "areaArmor", null, null, { preview: true }).n : 0)); }
  // hazard damage, after armor that counts against hazards (Hardening Breath)
  function falls(hz) { return !!hz && (hz.tags || []).indexOf("falling") >= 0; }
  function hazHurt(t, n, hz) {
    if (n > 0 && falls(hz) && gtag(t, "noFall")) { log("pc", nm(t) + " lands as lightly as a moth (Moth Step)."); return 0; }
    if (n > 0 && falls(hz) && formUp(t)) { log("pc", nm(t) + " is flying, and doesn't fall."); return 0; }
    if (gtag(t, "nohaz") || gAuras(t, "nohaz").length || hz && gtag(t, "nofire") && /fire|flame|burn|furnace|coal|ember|oil/i.test(hz.name || "")) { log("pc", nm(t) + " takes no harm from it."); return 0; }
    if (gtag(t, "hazSoft")) n = Math.max(0, n - 2);
    if (n > 1 && gtag(t, "hazHalved")) { n = Math.ceil(n / 2); log("pc", nm(t) + " takes half damage from it (Iron Hide)."); }
    return n;
  }
  function armorOf(t) {
    var hard = gtag(t, "adamant"); // Adamant: in Gem Skin nothing lowers it
    if (t.stripBy && !hard) return 0;
    var a = t.armor + t.armorBonus - (hard ? 0 : t.sunder || 0);
    if (t.gp) a += gsum(t, "armor", null, null, { preview: true }).n;
    if (t.side === "pc") {
      if (emblemOn(t)) a += 1;
      if (t.has && t.has["The Unmoved"] && isStill(t)) a += 1;
      if (skinHard(t)) a += 3;
    }
    return clamp(a, 0, 3);
  }
  function guardOf(t, a) {
    if (S(t, "Exposed")) return 0;
    var g = t.guard - t.pressHits;
    if (a && a.has && a.has.Tenets && t.guilty) g -= 2;
    if (t.side === "foe" && swarmed(t, "swarmGuard")) g -= 1;
    return Math.max(0, g);
  }
  function reachOf(u, kind, noLunge) {
    var r = u.reach;
    if (u.tpl === "cutter" && haloLit(u, 3)) r = Math.max(r, u.T >= 3 ? 2 : 1);
    if (formUp(u) && (kind || "strike") === "strike") r = Math.max(r, 1); // Wings
    if (u.gp && u.gp.length) gmatch(u, "reach", kind || "strike", null, {}).forEach(function (c) { r = Math.max(r, gv(c.n, u)); });
    if (!noLunge && (kind || "strike") === "strike" && u.gp && u.gp.length) gmatch(u, "lunge", null, null, {}).forEach(function (c) { r = Math.max(r, c.n); });
    if (u.drawN && (kind || "strike") === "strike") r = 4; // the string sings
    if (S(u, "Blinded") && !blindAim(u)) r = 0;
    return r;
  }
  // Peregrine's Eye, No Wall Between Us: an archer who doesn't need to see
  function blindAim(u, t) {
    if (!u.gp || !u.gp.length) return false;
    return gtag(u, "eyeSeen") && (!t || !!t.wasSeen) || gtag(u, "lifeAim") && (!t || !(t.def && t.def.mindless) || !!t.def.undead);
  }
  // who hides from whom: a Marked foe can't, from the hunter whose heart beats with it
  function heartOf(a, t) { return a.gmarked === t.id && gtag(a, "syncHeart"); }
  function addFlame(u, n) {
    if (n > 0 && u.noFlameBy) { if (alive(byId(u.noFlameBy))) return; u.noFlameBy = null; }
    u.F += n;
    if (u.F > 10) { var over = u.F - 10; u.F = 10; if (buildsHalo(u)) u.halo = Math.min(10, u.halo + (gtag(u, "bankFire") ? over : Math.floor(over / 2))); }
    if (u.F < 0) u.F = 0;
  }
  // heroes build Halo; so do elites and Legends (foes.md), but not standard foes, mobs or lackeys
  function buildsHalo(u) { return u.side === "pc" ? !u.crew : u.kind === "elite" || u.kind === "Legend"; }
  function gainHalo(u) {
    if (!buildsHalo(u)) return;
    u.halo = Math.min(10, u.halo + 1 + (u.gp && u.side === "pc" ? gsum(u, "haloUp", null, null, {}).n : 0));
    if (u.side === "foe" && u.halo === 6) log("foe", nm(u) + " burns with body-flame (Halo 6)" + (u.def && u.def.sig && !u.once.sig ? ": its Signature is ready." : "."));
  }
  // Halo an ability gives, not Flame spent
  function addHalo(u, n) { if (buildsHalo(u)) u.halo = Math.min(10, u.halo + n); }
  function flamePerTurn(u) { return u.T >= 5 ? 3 : u.T >= 3 ? 2 : 1; }

  function setStatus(t, s, left, src) {
    if (!alive(t)) return;
    if (t.def && t.def.immune && t.def.immune.indexOf(s) >= 0) { log("info", nm(t) + " shrugs off " + s + "."); used(t, "immune"); saidOf(t, new RegExp("(?:ignores|do nothing|never|can't be)", "i"), s); return; }
    if (t.kind === "mob" && s === "Exposed") { log("info", "A mob can't be Exposed."); return; }
    if (t.has && s === "Dazed" && gtag(t, "dazeFlame")) { addFlame(t, 1); log("pc", nm(t) + " gains 1 Flame (Still Mind)."); }
    if ((t.gp || t.lent) && gimmune(t, s)) { log("pc", nm(t) + " can't be " + s + "."); return; }
    if (t.has && ((s === "Dazed" && t.has["Still Mind"]) || (s === "Poisoned" && t.has["Antidote Habit"]))) { log("pc", nm(t) + " can't be " + s + " (" + (s === "Dazed" ? "Still Mind" : "Antidote Habit") + ")."); return; }
    if (s === "Prone" && centred(t) || shrugsOff(t, s)) { log("pc", nm(t) + " is Still, and can't be " + (s === "Prone" ? "knocked Prone" : s) + "."); return; }
    if (s === "Immobile" && t.heldBy && t.swallow) return;
    if (t.def && t.def.noStick && !t.once.noStick && (s === "Immobile" || s === "Sealed")) { t.once.noStick = true; log("foe", nm(t) + " isn't " + s + ": someone has been bribed (Charges Never Stick)."); return; }
    if (t.origin === "Devil" && t.side === "pc" && (s === "Poisoned" || s === "Blinded") && !t.once.masked) {
      t.once.masked = true; log("pc", nm(t) + " has no true body to hurt (Masked): " + s + " is ignored."); return;
    }
    if (s === "Prone" && riding(t) && !throwRider(t)) return; // knocked down is knocked off
    if (left === undefined) left = 1;
    if (G.turn && G.turn.u === t && left < 50) left += 1;
    if (!t.st[s]) fx("float", { on: t.id, text: s, cls: "status" });
    t.st[s] = { left: left, src: src ? src.id : null };
    if (t.drawN && (s === "Stunned" || s === "Prone")) dropDraw(t, "is " + s + ", and the arrow falls");
    if (s === "Dazed" || s === "Stunned" || s === "Prone") breakFocus(t, s === "Prone" ? "knocked Prone" : s);
  }
  // Ki Rata takes total concentration: Dazed, Stunned, knocked Prone or beaten in
  // a clash, you lose the Form's Edge and the next Strike finds you Exposed. Both
  // end when your next turn starts, and focus that's already broken can't break again
  function breakFocus(u, how) {
    if (!alive(u) || u.unfocused || !gtag(u, "focus")) return;
    var hold = gtagRec(u, "holdFocus");
    if (hold) { onceUse(u, hold); log("pc", nm(u) + " is " + how + ", but keeps their focus (Monk's Silence)."); return; }
    u.unfocused = true;
    log("pc", nm(u) + " is " + how + ", and their focus breaks: no Edge from Single Point until their next turn.");
    if (S(u, "Exposed")) return;
    setStatus(u, "Exposed", 99);
    if (S(u, "Exposed")) u.st.Exposed.focus = true;
  }
  function clearStatus(t, s) { delete t.st[s]; if (s === "Immobile" && t.heldBy) releaseHold(t); }
  function releaseHold(t) {
    var h = byId(t.heldBy);
    if (h) h.holding = null;
    t.heldBy = null;
    if (t.swallow) foeRelease(t);
    delete t.st.Immobile;
  }

  // ------------------------------------------------------------ dice
  function boonDie(net) {
    if (!net) return { v: 0, txt: "" };
    var n = Math.min(Math.abs(net), 6), best = 0, rolls = [];
    for (var i = 0; i < n; i++) { var r = d(6); rolls.push(r); best = Math.max(best, r); }
    return { v: net > 0 ? best : -best, rolls: rolls, txt: (net > 0 ? " +" : " −") + best + " (" + Math.abs(net) + (net > 0 ? " boon" : " curse") + (Math.abs(net) > 1 ? "s" : "") + ")" };
  }

  // boons and curses on an attack from a to t
  function boons(a, t, kind, o) {
    var b = 0, c = 0, why = [];
    var ignoreScale = o.ignoreScale || (kind === "strike" && (S(t, "Exposed") || royal(a) && t.T > a.T)) || (a.gp && a.gp.length && gmatch(a, "ignScale", kind, t, gctx(a, t, kind, o)).length > 0);
    if (!ignoreScale) {
      var sc = clamp(a.T - t.T, -3, 3);
      if (sc > 0) { b += sc; why.push("Scale"); } else if (sc < 0) { c -= sc; why.push("Scale"); }
    }
    var still = gtag(t, "readAir"), bow = blindAim(a, t); // Read the Air: nothing about how you stand helps them
    if (S(t, "Prone") && band(a, t) === 0 && !still) { b++; why.push("Prone"); }
    if (S(t, "Stunned")) { b++; why.push("Stunned"); }
    if (a.roundFlags && a.roundFlags.aim && (kind === "press" || kind === "strike") && band(a, t) >= 1) { b++; why.push("Aimed"); delete a.roundFlags.aim; }
    var nose = a.def && a.def.smells;
    var sees = nose || bow || heartOf(a, t) || gtag(a, "arrowBend") || o.seeHidden || (a.gp && (gtag(a, "seeHidden") || gtag(a, "wordSees") && (afx(o.gname || o.label) || {}).word)); // No Illusion: concealment hides nothing
    if (S(a, "Blinded") && !nose && !bow) { c++; why.push("Blinded"); }
    if (S(a, "Pacified") && kind !== "press") { c++; why.push("Pacified"); }
    if (S(a, "Hatred") && a.hated && a.hated !== t.id) { c++; why.push("Hatred"); }
    // body-flame: a lower-Tier enemy's first attack each round against it is shaken (both ways)
    if (a.side !== t.side && buildsHalo(t) && t.halo >= 6 && a.T < t.T) {
      G.roundShaken = G.roundShaken || {};
      if (!G.roundShaken[a.id + ">" + t.id]) { c++; why.push("shaken by body-flame"); G.roundShaken[a.id + ">" + t.id] = true; }
    }
    if (band(a, t) >= 2 && (S(t, "Concealed") || featU(t, "conceal") || shadeRide(t)) && !sees) { c++; why.push(S(t, "Concealed") ? "Concealed" : featU(t, "conceal") ? featU(t, "conceal").name : "shade mount"); }
    if ((featU(a, "high") || (a.gp && gflag(a, "high", t, gctx(a, t, kind, o)))) && !featU(t, "high") && !still) { b++; why.push("high ground"); }
    if (a.gp && a.gp.length) { var gb = gsum(a, "boon", kind, t, gctx(a, t, kind, o)); if (gb.n) { b += gb.n; why.push(gb.why.join(", ")); } }
    if (t.gp) { var gc = gsum(t, "curseIn", null, a, gctx(t, a, kind, o)); if (gc.n) { c += gc.n; why.push(gc.why.join(", ")); } }
    if (a.gp && a.gp.length) { var gcs = gsum(a, "curseSelf", kind, t, gctx(a, t, kind, o)); if (gcs.n) { c += gcs.n; why.push(gcs.why.join(", ")); } }
    if (shivering(a, t, o)) { c++; why.push("the air shivers"); }
    if (a.gboon && a.gboon.id === t.id && (!a.gboon.only || a.gboon.only === o.label) && (!a.gboon.kind || a.gboon.kind === kind)) { b++; why.push(a.gboon.why); if (!o.preview) a.gboon = null; }
    if (t.wide && a.side === "pc" && t.wide !== a.id) { b++; why.push("Swinging Wide"); if (!o.preview) t.wide = null; }
    if (o.hands && a.has["The Sleeve Falls Back"]) { b++; why.push("The Sleeve Falls Back"); }
    if (a.pressCurse && kind === "press") { c++; why.push(a.pressCurse); if (!o.preview) a.pressCurse = null; }
    if (a.curseVs && a.curseVs.id === t.id) { c++; why.push(a.curseVs.why); if (!o.preview) a.curseVs = null; }
    if (a.kind === "mob" && a.bodies >= 6) { b++; why.push("big mob"); }
    var fbo = foeBoons(a, t, kind);
    if (fbo.b || fbo.c) { b += fbo.b; c += fbo.c; why.push(fbo.why.join(", ")); }
    if (a.def && a.def.pileOn || a.crew) {
      if (G.roundAttacked && G.roundAttacked[t.id] && G.roundAttacked[t.id] !== a.id) { b++; why.push("Pile On"); }
    }
    if (a.def && a.def.concealed && !a.once.firstStrike && kind === "strike" && !(band(a, t) <= 2 && gtag(t, "windEar"))) { b++; why.push("from under the water"); }
    if (a.def && a.def.shootHelp && kind === "strike" && t.kind !== "mob" && t.HP < t.maxHP) { b++; why.push("Shoot the Help"); }
    if (t.has && t.has["Shield of Meat"] && t.holding && t.holding !== a.id && a.side !== t.side) { c++; why.push("Shield of Meat"); }
    if (a.has && a.has["Law in the Bones"] && t.guilty && !t.once["law" + a.id]) { b++; why.push("Law in the Bones"); t.once["law" + a.id] = true; }
    if (turfBoon(a)) { b++; why.push("Turf"); }
    if (inDebt(a)) { c++; why.push("too much Debt"); }
    if (a.nextBoon) { b++; why.push(a.nextBoonWhy || "an opening"); if (!o.preview) a.nextBoon--; }
    if (t.gp && t.gp.length) { var gbi = gsum(t, "boonIn", null, a, gctx(t, a, kind, o)); if (gbi.n) { b += gbi.n; why.push(gbi.why.join(", ")); } }
    (G.wards || []).forEach(function (w) {
      var by = byId(w.by);
      if (w.z.indexOf(a.pos) < 0 || !by) return;
      if (w.boon && a.side === by.side) { b++; why.push(w.name); }
      if (w.curse && a.side !== by.side) { c++; why.push(w.name); }
    });
    if (S(a, "Poisoned") && a.side === "foe" && sideOf("pc").some(function (p) { return gtag(p, "venomCurse"); })) { c++; why.push("poison"); }
    if (a.nextCurse) { c++; why.push("cursed on its next attack"); if (!o.preview) a.nextCurse--; }
    var taunt = G.units.filter(function (x) { return x.taunt && alive(x) && x.side !== a.side && x !== t && band(a, x) === 0; })[0];
    if (taunt) { c++; why.push(taunt.taunt); }
    if (o.art && a.gp && t.T > a.T && gflag(a, "artResist")) { c += t.T - a.T; why.push("resists the Art (Voice of Command)"); }
    if (o.art && a.origin === "Human") { b++; why.push("Strong Will"); }
    if (kind === "strike" && a.disc === "The Hunter" && a.quarry === t.id && haloLit(a, 3)) { b++; why.push("Shadow-Step"); }
    if (kind === "strike" && a.has && a.has["Read the Line"] && a.readLine && (gtag(a, "readKeep") || G.turn && G.turn.u === a && a.readLine === G.turn.no)) { b++; why.push("Read the Line"); if (!o.preview) a.readLine = 0; }
    if (a.side === "foe" && swarmed(a)) { c += swarmed(a, "swarm2") ? 2 : 1; why.push("Swarm"); }
    if (a.side === "foe" && a.guilty && t.side === "pc" && wallsOf().some(function (w) { return w.T >= 2 && w !== t; })) { c++; why.push("Guilty (Tenets)"); }
    if (a.def && a.def.excise && bloodied(t)) { b++; why.push("Excise the Weakness"); }
    if (o.boons) { b += o.boons; why.push(o.gen ? o.gen : "charge"); }
    if (o.curseX) { c += o.curseX; why.push(o.curseWhy || "interrupt"); }
    if (kind === "strike" && a.holdBack && gtag(a, "mercy")) { b++; why.push("Teacher's Bruise"); }
    if (a.side === "foe" && S(a, "Immobile")) {
      var pin = sideOf("pc").filter(function (p) { return p !== t && (a.heldBy === p.id || a.st.Immobile.src === p.id) && gtag(p, "pinned"); })[0];
      if (pin && t.side === "pc") { c++; why.push("Pinned Blossom"); }
    }
    // Water Finds the Flaw: an ally at Close told you where to hit it
    if (a.side === "pc" && t.by && ((a.atkOn || {})[t.id] || 0) + (o.preview || o.pre ? 1 : 0) <= 1) {
      var told = allies(a).filter(function (p) { return t.by[p.id + "|See the Flaw"] && band(p, a) === 0 && gtag(p, "flawTold"); })[0];
      if (told) { b++; why.push("Water Finds the Flaw"); }
    }
    if (b < c && !o.preview) {
      var bowl = gtagRec(a, "bowl");
      if (bowl) { onceUse(a, bowl); c--; why.push("one curse poured out (Empty Bowl)"); }
    }
    return { net: b - c, why: why };
  }

  // foes pinned by a crew with Swarm, and what its talents add
  function swarmed(f, k) {
    return G.units.some(function (b) {
      if (!b.crewId && !b.lieuts || !b.has || !b.has.Swarm || k && !gtag(b, k)) return false;
      return lackeysOf(b).filter(function (c) { return band(c, f) === 0; }).reduce(function (n, c) { return n + (c.kind === "mob" ? c.bodies : 1); }, 0) >= 2;
    });
  }
  // Turf: the zone a Boss claimed as the fight began, and the ones touching it
  function onTurf(u, boss) { return !!(boss.facts && boss.facts.turf) && dist(u.pos, boss.facts.turf - 1) <= 1; }
  function turfZones(boss) { return ZS().filter(function (q) { return onTurf({ pos: q.i }, boss); }); }
  // Turf's talent: the Boss's lackeys get the same boon on the same ground
  function turfBoon(a) { var b = bossOf(a); return !!b && onTurf(a, b) && gtag(b, "turfCrew") && (gtag(b, "turfAll") || !(a.roundFlags && a.roundFlags.turf)); }
  // the lowest total that crits or exceeds (20 and 15, unless an ability says so)
  function markAt(a, x, kind, t, ctx, n) { if (a.gp && a.gp.length) gmatch(a, x, kind, t, ctx).forEach(function (c) { n = Math.min(n, gv(c.n, a)); }); return n; }
  function rollAttack(a, t, kind, o) {
    var bc = boons(a, t, kind, o), mx = gctx(a, t, kind, o), cAt = markAt(a, "critOn", kind, t, mx, 20), eAt = markAt(a, "exceedOn", kind, t, mx, 15);
    if (kind === "strike" && bc.why.indexOf("Read the Line") >= 0 && gtag(a, "readCrit")) cAt = Math.min(cAt, 18);
    var nat = o.nat || TUT.on && TUT.nat(a, t, kind) || d(20), bd = boonDie(bc.net);
    var low = 0;
    if (o.adv) { var nat2a = d(20); low = Math.min(nat, nat2a); if (nat2a > nat) nat = nat2a; }
    if (o.worse) { var nat2w = d(20); if (nat2w < nat) nat = nat2w; bc.why.push(o.worse + ": the worse of two d20s"); }
    var gh = a.gp ? gsum(a, "hit", kind, t, gctx(a, t, kind, o)) : { n: 0 };
    var jug = aimLost(a), scorn = kickAim(a, kind, o), mod = (a.hit || 0) + (o.hit || 0) + gh.n - jug + scorn;
    if (scorn) bc.why.push("Contempt +" + scorn + " to hit");
    if (jug) bc.why.push("the jug −" + jug + " to hit");
    var total = nat + mod + bd.v;
    var def = defense(t, a) + (o.defBonus || 0);
    var cov = coverBonus(t, a);
    if (cov) {
      var icv = !o.ignCover && a.gp && (kind === "strike" || gtag(a, "arrowBend")) && gmatch(a, "ignCover", null, t, gctx(a, t, kind, o)).sort(function (x, y) { return (x.once ? 1 : 0) - (y.once ? 1 : 0); })[0];
      if (icv) onceUse(a, icv);
      if (o.ignCover || icv) def -= cov;
    }
    if (a.roundFlags && bossOf(a)) a.roundFlags.turf = true;
    if (a.roundFlags) a.roundFlags["ro:" + t.id] = true; // it has attacked them this round (Hear the Heartbeat)
    if (nat <= 5 && a.gp) gtrig(a, "lowRoll", t);
    if (a.has && a.has["Dedicated to Foolishness"] && nat <= 5 && kind !== "clash") { var laugh = nat === 1 && gtag(a, "holyFool") ? 3 : 1; addFlame(a, laugh); log("pc", nm(a) + " rolls a " + nat + " and laughs it off: +" + laugh + " Flame (" + (laugh > 1 ? "Holy Fool" : "Dedicated to Foolishness") + ")."); }
    var res = { nat: nat, total: total, def: def, hit: total >= def, crit: total >= cAt, exceed: total >= eAt, why: bc.why };
    if (o.auto && !res.hit) { res.hit = true; bc.why.push("can't miss"); }
    if (o.legend) res.crit = true;
    if (!res.hit && a.creed === "Atru Mystic" && !a.once.atru) {
      a.once.atru = true;
      var nat2 = d(20), bd2 = boonDie(bc.net), t2 = nat2 + mod + bd2.v;
      log("pc", nm(a) + " holds two outcomes at once (Atru Mystic) and rolls again: " + t2 + ".");
      if (t2 > total) { nat = nat2; bd = bd2; total = t2; res = { nat: nat, total: total, def: def, hit: total >= def, crit: total >= cAt, exceed: total >= eAt, why: bc.why }; }
    }
    // Hold Both, Heads and Heads: roll a miss again and keep either result
    if (!res.hit && a.side === "pc" && (!o.nat || o.lead) && (kind === "strike" || kind === "gambit")) {
      var rrBy = [a].concat(allies(a).filter(function (p) { return band(p, a) <= 1; })).map(function (p) { var c = p.gp && gmatch(p, "reroll", null, t, { kind: kind, label: o.gname || o.label }).filter(function (c) { return p === a || c.lend; })[0]; return c && { p: p, c: c }; }).filter(Boolean)[0];
      if (rrBy) {
        onceUse(rrBy.p, rrBy.c);
        var nat3 = d(20), bd3 = boonDie(bc.net), t3 = nat3 + mod + bd3.v;
        log("pc", nm(a) + " rolls again and keeps either result (" + esc(rrBy.c.src) + "): " + t3 + ".");
        if (o.lead && t3 > total) a.newNat = nat3;
        if (t3 > total) { nat = nat3; bd = bd3; total = t3; res = { nat: nat, total: total, def: def, hit: total >= def, crit: total >= cAt, exceed: total >= eAt, why: bc.why }; }
      }
    }
    if (o.adv) res.both = low + mod + bd.v >= def;
    fx("line", { from: a.id, to: t.id, cls: res.hit ? (res.crit ? "crit" : kind === "press" ? "press" : "hit") : "miss" });
    if (!res.hit) fx("float", { on: t.id, text: "Miss", cls: "miss" });
    else if (res.crit && kind === "strike") fx("float", { on: t.id, text: "Crit!", cls: "crit" });
    var mi = ++mathN, dl = defLines(t, a);
    if (a.side === "foe") {
      show(a, "*");
      if (band(a, t) > 0) used(a, "reach");
      if (kind === "strike" && ffx(a).first && !a.once.firstStrike) used(a, "first");
      if (kind === "press") used(a, "pressBoon");
      if ((ffx(a).vs || []).some(function (v) { return v.boon && foeCond(v.if, a, t); })) used(a, "vs");
      bc.why.forEach(function (w) { var m = moveList(a.def || {}).filter(function (x) { return x[1] === w; })[0]; if (m) show(a, w); });
    } else bc.why.forEach(function (w) { var m = t.def && moveList(t.def).filter(function (x) { return x[1] === w; })[0]; if (m) show(t, w); });
    if (o.defBonus) dl.push("+" + o.defBonus + " this attack");
    MATH[mi] = [(kind === "press" ? "Press" : kind === "gambit" ? "Gambit" : kind === "clash" ? "Clash" : "Strike") + " roll: " + a.name + " → " + t.name,
      "d20 rolled " + nat + (nat === 20 ? " (natural 20)" : ""),
      mod ? "To hit " + signed(mod) : null,
      bd.rolls ? (bc.net > 0 ? "+" : "−") + Math.abs(bd.v) + ": best of " + bd.rolls.length + "d6 [" + bd.rolls.join(", ") + "] from " + Math.abs(bc.net) + (bc.net > 0 ? " boon" : " curse") + (Math.abs(bc.net) > 1 ? "s" : "") : null,
      bc.why.length ? "Why: " + bc.why.join(", ") : null,
      "= " + total + " against Defense " + def + (dl.length ? " (" + dl.join(", ") + ")" : ""),
      res.hit ? "Hit by " + (total - def) + (res.crit ? ". " + cAt + "+: a crit (+Tier damage on a Strike)" : res.exceed ? ". " + eAt + "+: exceeds" : "") : "Missed by " + (def - total) + ": needed " + (def - mod - bd.v) + "+ on the d20"].filter(Boolean);
    res.txt = '<span class="kp-mx" data-mi="' + mi + '">d20 ' + nat + (mod ? " " + signed(mod) : "") + bd.txt + " = <b>" + total + "</b> vs Defense " + veil(t, def, "kp-hq") + "</span>" + (bc.why.length ? ' <span class="kp-why">(' + esc(bc.why.join(", ")) + ")</span>" : "");
    return res;
  }

  // ------------------------------------------------------------ damage
  function damage(t, n, src, o) {
    o = o || {};
    if (!alive(t)) return 0;
    if (n > 0) G.lastHurt = G.round;
    if (n > 0 && t.vanishTill) { log("pc", nm(t) + " isn't there to be hurt."); n = 0; }
    if (n > 0) { t.cowed = false; t.hidOn = t.faceOn = false; if (o.area && ffx(t).areaWeak) { n += ffx(t).areaWeak; used(t, "areaWeak"); } }
    if (n > 0 && t.zeroBy && alive(byId(t.zeroBy))) { log("pc", nm(t) + " is inside the " + esc(t.zeroWhy || "shield") + ": no damage."); n = 0; }
    if (n > 0 && src && src.side === "foe" && t.side === "pc") n = wholeStone(t, n, src);
    if (n > 0 && t.miles && src && src.side !== t.side) n = roadSoften(t, n, o);
    if (n <= 0) { log("info", nm(t) + " takes no damage.", o.math); fx("float", { on: t.id, text: "0", cls: "zero" }); return 0; }
    if (t.kind === "mob") {
      var k = Math.max(1, Math.floor(n / t.thr)) + (o.area ? 1 : 0);
      if (o.oneBody) k = 1;
      k = foeBodies(t, Math.min(k, t.bodies), o);
      t.fx = { kind: "hit", at: Date.now() };
      fx("float", { on: t.id, text: "−" + k + " bod" + (k > 1 ? "ies" : "y"), cls: "dmg" });
      stat(src, "bodies", k); stat(src, "dealt", n); stat(t, "taken", n);
      if (!G.firstBlood && src) { G.firstBlood = true; moment(src.name + " drew first blood on " + t.name + "."); }
      t.bodies -= k;
      log("dmg", nm(t) + " loses " + k + " bod" + (k > 1 ? "ies" : "y") + veil(t, " (" + t.bodies + " left)") + ".", o.math ? o.math.concat([n + " ÷ threshold " + t.thr + " = " + k + " bod" + (k > 1 ? "ies" : "y") + (o.area ? " (area +1)" : "")]) : null);
      if (t.crew && !t.summon) { var boss = byId(t.owner); if (boss) heroics(boss, "lackey"); }
      if (t.bodies <= 0) { defeat(t, src); return n; }
      routCheck(t);
      return n;
    }
    t.fx = { kind: "hit", at: Date.now() };
    fx("float", { on: t.id, text: "−" + n, cls: n >= 8 ? "big" : "dmg" });
    stat(src, "dealt", n); stat(t, "taken", n);
    if (!G.firstBlood && src) { G.firstBlood = true; moment(src.name + " drew first blood on " + t.name + "."); }
    if (t.drawN) jolted(t, n);
    var v = o.past ? 0 : Math.min(t.vig, n);
    t.vig -= v;
    // the beast's Hide goes before its HP (Howl of the Cursed)
    var pelt = o.past || !t.beast ? 0 : Math.min(t.hide, n - v);
    t.hide -= pelt;
    var rest = n - v - pelt;
    var wasBloodied = bloodied(t), hp0 = t.HP;
    t.HP -= rest;
    if (t.HP <= 0 && src && hp0 >= t.maxHP && gtag(t, "skull")) { log("pc", nm(t) + " can't be killed by one blow (Studded Skull)."); t.HP = 1; }
    if (t.HP <= 0 && t.lifeCut) t.HP = 1;
    if (t.HP <= 0 && src && src.side !== t.side && t.has && t.has["Nowhere Left to Fall"] && !burdenOf(t) && !kiSeen("fall:" + t.key)) {
      (UI.setup.seen = UI.setup.seen || {})["fall:" + t.key] = 1; saveSetup();
      t.HP = 1; log("pc", nm(t) + " is already on the floor, and there's nowhere left to fall: 1 HP (Nowhere Left to Fall, once a session).");
    }
    var lc = t.HP <= 0 && src && !t.hold1 && gtagRec(t, "lifeCut");
    if (lc) { onceUse(t, lc); t.HP = 1; t.lifeCut = { on: false }; log("pc", nm(t) + " should be dead and isn't (The Life Cut): 1 HP, and nothing drops them until the end of their next turn."); }
    var gotUp = t.HP <= 0 && t.miles >= GETUP && src && src.side !== t.side && gtag(t, "getUp");
    if (gotUp) t.HP = t.T;
    var saved = t.HP <= 0 && src && src.side !== t.side && !t.undying ? rideSaves(t) : null;
    if (saved) t.HP = 1;
    log("dmg", nm(t) + " takes <b>" + n + "</b> damage" + (v || pelt ? " (" + [v ? v + " to vigor" : "", pelt ? pelt + " to the Hide" : ""].filter(Boolean).join(", ") + ")" : "") + "." + veil(t, " HP " + Math.max(0, t.HP) + "/" + t.maxHP + "."), o.math ? o.math.concat(v ? ["Vigor soaks " + v + ", " + (rest + pelt) + " left"] : [], pelt ? ["The Hide takes " + pelt + ", " + rest + " to HP"] : []) : null);
    if (pelt && t.hide <= 0) beatenBack(t);
    if (gotUp) roadGetUp(t);
    if (saved) rideSave(t, saved, src);
    if (t.holding && ffx(t).gam && ffx(t).gam.some(function (m) { return m.held && m.held.free && n >= m.held.free; })) { var cut = byId(t.holding); if (cut) { log("pc", nm(cut) + " is cut free."); releaseHold(cut); } }
    if (t.HP <= 0 && t.hold1) { log("pc", nm(t) + " stays up at 1 HP (" + esc(t.hold1) + ")."); t.HP = 1; t.hold1 = null; }
    if (!wasBloodied && bloodied(t) && t.HP > 0) {
      log("info", nm(t) + " is bloodied.");
      if (t.def && t.def.fx) foeBloody(t, src);
      if (t.gp && !t.gBlood) { t.gBlood = true; gtrig(t, "bloodied", src, {}); }
      if (src && src.side !== t.side) (src.felled = src.felled || {})[t.id] = 1;
      if (src && src.gp && src.side !== t.side) gtrig(src, "foeBloodied", t, {});
    }
    if (t.kind === "Legend" && t.HP > 0) legendPhase(t);
    if (t.HP <= 0 && src && src !== t && src.side !== t.side && alive(src) && t.gp && !o.retort) {
      var rt = gmatch(t, "retort", null, src, {})[0];
      if (rt) { onceUse(t, rt); log("pc", nm(src) + " takes the same damage back (" + esc(rt.src) + ")."); damage(src, n, t, { retort: true }); }
    }
    if (t.HP <= 0 && t.undying) {
      t.HP = 0;
      if (!t.undFell) { t.undFell = true; log("pc", nm(t) + " doesn't fall: they fight on at 0 HP, and will drop when the fight is over."); }
      return n;
    }
    if (t.HP <= 0) return defeatMaybe(t, src, n, o);
    if (rest > 0 && src && src.side !== t.side && eyeForm(t)) eyeStung(t, rest);
    return n;
  }

  function defeatMaybe(t, src, n, o) {
    if (t.side === "pc" && !t.once.scar) {
      // a Scar: once a session, drop to 1 HP instead of falling. It's the
      // player's choice: their hero waits at 0 HP until settleScars() asks
      // them, at the next point the game can stop. AI heroes always take it.
      if (t.ctrl === "me") { if (!t.scarAsk) t.scarAsk = { src: src ? src.id : null }; return n; }
      takeScar(t, "");
      return n;
    }
    if (t.def && t.def.souls && !t.once.souls && !(o && o.noReturn)) {
      t.once.souls = true;
      t.HP = Math.ceil(t.maxHP / 4);
      log("foe", nm(t) + " stands back up as the souls in it argue over who dies (Many Souls)." + veil(t, " HP " + t.HP + "."));
      return n;
    }
    if (ffx(t).last && !t.once.last && !(o && o.noReturn)) {
      used(t, "last");
      t.once.last = true; t.HP = 1;
      if (ffx(t).last.clear) Object.keys(t.st).filter(bad).forEach(function (s0) { clearStatus(t, s0); });
      log("foe", nm(t) + " should have fallen, and stands at 1 HP.");
      return n;
    }
    defeat(t, src);
    return n;
  }

  // the lasting costs a Scar can mark (combat.md, Defeat and injury)
  var SCAR_COSTS = [
    ["a broken weapon", "Something you carry, maybe the thing you fight with, is broken past mending."],
    ["a lost name", "A title, a name or a reputation is gone, and someone else picks it up."],
    ["a hurt ally", "Someone you care about pays for this, now or later."],
    ["a debt to a devil", "Something got you back up, and it will come to collect."]
  ];
  function takeScar(t, cost) {
    t.once.scar = true; t.scarAsk = null;
    t.HP = 1;
    UI.setup.scars = UI.setup.scars || {};
    UI.setup.scars[t.key] = cost || "a Scar";
    log("pc", nm(t) + " refuses to fall and takes a <b>Scar</b>" + (cost ? ", " + esc(cost) : "") + " (once a session): back to 1 HP.");
    fx("float", { on: t.id, text: "Scar!", cls: "crit" });
    moment(t.name + " took a Scar" + (cost ? ", " + cost + "," : "") + " rather than fall.");
  }
  // a hero the player controls has dropped to 0 HP with their Scar unused: ask
  async function settleScars() {
    if (!G) return;
    while (G.falling && G.falling.length && !G.over) {
      var fa = G.falling.shift(), fb = byId(fa.by), ft = byId(fa.id);
      if (!alive(fb) || !alive(ft)) continue;
      log("pc", "The arrow " + nm(fb) + " loosed before the fight comes down on " + nm(ft) + " (Nowhere to Hide).");
      await strike(fb, ft, guardOf(ft, fb), { label: "Nowhere to Hide", dmg: ft.guilty ? 0 : fb.T, noPay: true, unpaid: true, noReact: true });
    }
    await gLastActs();
    for (var si = 0, sl = G.units.filter(function (u) { return u.slipAsk; }); si < sl.length; si++) { sl[si].slipAsk = false; if (canAnswer(sl[si])) await gmSlip(sl[si]); }
    var hs = G.units.filter(function (u) { return u.scarAsk && !u.down && !u.gone; });
    for (var i = 0; i < hs.length; i++) {
      var t = hs[i], src = byId(t.scarAsk.src);
      t.scarAsk = null;
      if (t.once.scar) { defeat(t, src); continue; }
      render();
      var v = await askModal(t, t.name + " is going down", nm(t) + " drops to 0 HP" + (src ? " from " + nm(src) + "'s attack" : "") + ". Once a session, instead of falling, a hero can take a <b>Scar</b>: back up at 1 HP, at a lasting cost in the story. Scars clear at story milestones.",
        SCAR_COSTS.map(function (c) { return { label: "Take a Scar: " + c[0], text: c[1], v: c[0] }; }).concat([{ label: "Fall", text: "Defeated: take a Wound (" + (t.wounds + 1) + " of 4) and keep the Scar for later. An ally at Close can Rescue you.", v: null, dim: true }]), "kp-mscar");
      if (v) takeScar(t, v); else defeat(t, src);
      render();
    }
  }

  function defeat(t, src) {
    fx("ko", { on: t.id, side: t.side });
    if (t.heldBy) releaseHold(t);
    if (t.holding) { var h = byId(t.holding); if (h) releaseHold(h); }
    t.ward = t.whole = false;
    lentOut(t).forEach(function (x) { endLoan(x, nm(t) + " has fallen"); });
    if (t.drawN) { t.drawN = 0; syncHatred(t); }
    if (t.summon) { t.gone = true; log("dmg", nm(t) + (t.summon === "beast" ? " drops for good." : t.summon !== "paper" ? " vanishes." : " are torn apart.")); return; }
    if (t.crew) { t.gone = true; log("dmg", nm(t) + " is scattered."); return; }
    if (src && src.side !== t.side) palmMercy(src);
    if (t.asleep) src = null; // put to sleep, not dropped: nothing that feeds on a fall happens
    if (src && src.side !== t.side) { (src.felled = src.felled || {})[t.id] = 1; src.dropN = (src.dropN || 0) + 1; src.dropR = G.round; }
    if (src && src.side !== t.side && src.has && src.has["By the Ankle"] && alive(src) && G.turn && G.turn.u === src) { src.borrowed = { n: src.T, ends: 2, why: "By the Ankle" }; log("pc", nm(src) + " still has " + nm(t) + " by the ankle: +" + src.T + " damage on the next Strike."); }
    if (src && src.gp && src.side !== t.side) gtrig(src, "drop", t, {});
    // Rot Spreads: the poison jumps to one foe at Close
    if (t.side === "foe" && !t.asleep && S(t, "Poisoned") && sideOf("pc").some(function (p) { return gtag(p, "rot"); })) {
      var rotTo = sideOf("foe").filter(function (x) { return x !== t && band(x, t) === 0 && !S(x, "Poisoned"); })[0];
      if (rotTo) { setStatus(rotTo, "Poisoned", 99, src); if (S(rotTo, "Poisoned")) log("pc", "The rot spreads from " + nm(t) + ": " + nm(rotTo) + " is Poisoned."); }
    }
    G.units.forEach(function (x) {
      if (x === t || !x.gp || !x.gp.length || !alive(x)) return;
      if (x.beast && t.bitten === x.id && x.has["The Pack"] && !t.asleep) mendHide(x, x.T, " (The Pack)"); // the Curse keystone, whoever drops it
      if (x.side === t.side) { if (band(x, t) === 0) gtrig(x, "allyDown", t, {}); gtrig(x, "allyDownAny", t, {}); }
      else if (src && x !== src && src.side === x.side) {
        gtrig(x, "allyDrop", src, {});
        // Fading Flame, the Drain keystone: Drinking Edge works on what an ally drops beside you
        if (x.has && x.has["Fading Flame"] && band(x, t) === 0 && gtag(x, "drinks")) {
          sated(x, " (Fading Flame)");
          var sip = Math.min(x.T, x.maxHP - x.HP);
          if (sip > 0) { x.HP += sip; log("pc", nm(x) + " drinks the last flame of " + nm(t) + ": +" + sip + " HP (Fading Flame)."); }
        }
      }
    });
    if (t.lieut) {
      t.down = true; t.HP = 0; t.vig = 0;
      log("dmg", nm(t) + " goes down." + (byId(t.owner) && inLoadout(byId(t.owner), "Rally") ? " Rally can bring them back." : ""));
      moment(t.name + " went down" + (src ? " to " + src.name : "") + ".");
      if (byId(t.owner)) heroics(byId(t.owner), "lackey");
      return;
    }
    if (t.side === "pc") {
      t.down = true; t.HP = Math.min(t.HP, 0); t.vig = 0;
      if (t.beast) turnHuman(t);
      if (formUp(t)) shellBreaks(t);
      if (!t.crew && sideOf("pc").some(function (p) { return p !== t && band(p, t) <= 1 && gtag(p, "lastAct"); })) (G.lastActs = G.lastActs || []).push(t.id);
      t.wounds = (t.wounds || 0) + 1; t.newWounds = (t.newWounds || 0) + 1;
      log("dmg", nm(t) + " is <b>defeated</b> and takes a <b>Wound</b> (a quarter of their HP is locked until it clears). An ally at Close can Rescue them (1 action, 3 Flame).");
      moment(t.name + " was defeated" + (src ? " by " + src.name : "") + " and took a Wound.");
      sideOf("pc").forEach(function (w) {
        if (w !== t && w.has && w.has["Stiff Sadness"] && band(w, t) === 0) { addFlame(w, 3); w.halo = Math.min(10, w.halo + 2); log("pc", nm(w) + " grieves in silence: +3 Flame and 2 Halo (Stiff Sadness)."); if (gtag(w, "griefFire")) { w.gdecl = { why: "Grief Becomes Fire" }; log("pc", nm(w) + "'s next Strike counts as Declared (Grief Becomes Fire)."); } }
      });
      heroFell(t, src);
      if (src && src.def && src.def.bossPush) {
        sideOf("pc").filter(function (x) { return x !== t && !x.crew && band(x, src) === 0 && !S(x, "Immobile"); }).forEach(function (x) { log("foe", nm(src) + " roars over the body: " + nm(x) + " is pushed back (Boss)."); moveAway(x, src, 1, true, true); });
      }
    } else {
      t.gone = true;
      if (t.asleep) moment(t.name + " was put to sleep by " + byId(t.asleep).name + ".");
      else {
        log("dmg", nm(t) + (t.kind === "mob" ? " is wiped out." : " is <b>defeated</b>."));
        moment(t.name + (t.kind === "mob" ? " was wiped out" : " fell") + (src ? " to " + src.name : "") + ".");
      }
      sideOf("pc").forEach(function (c) { if (c.disc === "Cutter" && c.has["One Cut"] && c.T >= 2) c.oneCutAgain = true; });
      if (t.def && t.def.fx) foeFell(t);
      if (t.def && t.def.promotion) {
        var heir = G.units.filter(function (x) { return x.def && x.def.promotion && alive(x) && x !== t; })[0];
        if (heir) { addFlame(heir, 2); log("foe", nm(heir) + " takes the fallen priest's number: +2 Flame (Promotion)."); }
      }
      if (src && src.side === "pc") {
        convIf(src, "fell");
        sideOf("pc").filter(function (p) { return p.disc === "The Boss"; }).forEach(function (p) { heroics(p, "fall"); });
        if (src.creed === "Concordant") {
          var ally = sideOf("pc").filter(function (x) { return Object.keys(x.st).some(bad); })[0];
          if (ally) { var s = Object.keys(ally.st).filter(bad)[0]; clearStatus(ally, s); log("pc", nm(src) + "'s penance lifts " + s + " from " + nm(ally) + " (Concordant)."); }
        }
      }
      if (t.def && t.def.sisters) {
        var sis = G.units.filter(function (x) { return x.def && x.def.sisters && alive(x) && x !== t; })[0];
        if (sis) {
          addFlame(sis, 3);
          if (src) { sis.hated = src.id; sis.st.Hatred = { left: 99 }; }
          show(sis, "Sisters");
          log("foe", nm(sis) + " screams for her sister: +3 Flame" + (src ? ", and Hatred of " + nm(src) : "") + ".");
        }
      }
      if (t.def && t.def.leads) {
        G.units.filter(function (x) { return x.ledBy === t.id && alive(x); }).forEach(function (m) { m.ledBy = null; routCheck(m, true); });
      }
    }
  }
  function bad(s) { return ["Blinded", "Dazed", "Hatred", "Immobile", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned", "Vulnerable", "Weakened", "Exposed"].indexOf(s) >= 0; }

  function routCheck(m, force) {
    if (m.kind !== "mob" || m.crew || m.mindless || !alive(m)) return;
    // a leader's own followers stand with them; other mobs only take orders
    var L = m.ledBy && byId(m.ledBy);
    if (alive(L) && !(L.def.leads === "*" && !L.def.leadQuiet)) { if (m.bodies * 2 <= m.startBodies) saidOf(L, /mob it leads never routs/); return; }
    if (m.routed) return;
    if (foeStays(m)) { if (m.bodies * 2 <= m.startBodies) used(m, ["noRout", "stay"]); return; }
    if (m.bodies * 2 <= m.startBodies) {
      m.routed = true; m.gone = true;
      log("foe", nm(m) + " breaks and flees (routs at half).");
      moment(m.name + " routed.");
    }
  }

  // Convictions: acting on one gives +1 Flame, once per character per round.
  // The computer judges each quick-start hero's Major Conviction by one trigger.
  function conviction(u) {
    if (!u || !u.conv || u.side !== "pc" || u.crew || !alive(u) || u.roundFlags.conv) return;
    u.roundFlags.conv = true;
    if (gaveUp(u, "Joy")) { log("info", nm(u) + " does what they believe in, and feels nothing: no Flame."); return; }
    addFlame(u, 1);
    log("pc", nm(u) + " acts on a Conviction, <i>" + esc(u.conv) + "</i>: +1 Flame.");
  }
  // each hero's Major Conviction fires on one trigger (convOn)
  function convIf(u, on) { if (u && (u.convOn || (HEROES[u.key] && HEROES[u.key].convOn)) === on) conviction(u); }
  var CONV_ACTS = { protect: ["Shield Wall", "Petal Shield", "Rescue"], time: ["Haste"] };
  function afterAction(u, id) {
    id = (actionById(id) || {}).gname || id;
    Object.keys(CONV_ACTS).forEach(function (on) { if (CONV_ACTS[on].indexOf(id) >= 0) convIf(u, on); });
    if (id === "Signature") { moment(u.name + " used the Signature " + u.sig + "."); convIf(u, "signature"); if (u.sig === "Cut the Moment") convIf(u, "time"); }
  }
  function heroics(u, why) {
    if (!alive(u) || u.path !== "Iron" || u.roundFlags.heroics) return;
    u.roundFlags.heroics = true;
    addFlame(u, 1);
    u.nextEdge += 1;
    log("pc", nm(u) + " rises to it (Heroics): +1 Flame and +1 Edge on the next Strike.");
  }

  // ------------------------------------------------------------ reactions
  // Before an attack is rolled, the defending side may use one interrupt.
  function reactionOptions(a, t, kind, o) {
    o = o || {};
    var out = [];
    if (t.side === "pc") {
      var pcs = sideOf("pc");
      // Clash
      if (kind === "strike" && t.intReady && !S(t, "Sealed") && !t.crew && G.clashRound !== G.round + ":" + t.id) {
        var need = guardOf(a, t);
        if (t.F >= 1) out.push({ id: "clash", who: t, label: "Clash of wills (" + t.name + ")", text: "Wager any Flame. Both add Flame + Tier. Match their total and the Strike is cancelled; " + (counterReach(t, a) ? "beat it and your counter-Strike also deals your winning margin + Edge, minus their Armor." : gunEmpty(t, a) ? "your gun is empty, so there's no counter-Strike." : "they're beyond your reach, so there's no counter-Strike.") + (canOverbear(a) ? " Careful: " + a.name + " can Overbear, answering your bid with up to " + (a.F - (o.wager || 0)) + " more Flame." : "") });
      }
      pcs.forEach(function (p) {
        if (!p.intReady || S(p, "Sealed") || S(p, "Stunned")) return;
        if (p.tpl === "angel" && p !== t && kind === "strike" && (band(p, t) === 0 || p.oath === t.id) && !t.crew)
          out.push({ id: "plant", who: p, label: "Plant the Staff (" + p.name + ")", text: TEXT["Plant the Staff"] });
        if (p.tpl === "white" && p !== t && p.F >= 2 && !t.crew)
          out.push({ id: "foldaway", who: p, label: "Fold Away (" + p.name + ", 2 Flame)", text: TEXT["Fold Away"] });
        if (p.tpl === "white" && (p === t || band(p, t) <= 1) && !t.crew)
          out.push({ id: "foldaside", who: p, label: "Fold Aside (" + p.name + ", Will " + p.will + ")", text: TEXT["Fold Aside"] });
        if (p.tpl === "white" && p === t && p.shade && !(p.shade.c === p.pos && p.shade.r === rowOf(p)) && haloLit(p, 3))
          out.push({ id: "shade", who: p, label: "Shade Left Behind: swap places with your shade (" + bandName(cellBand(p.shade.c, p.shade.r, a)) + " from " + a.name + ")", text: (p.T >= 3 && !p.roundFlags.freeShade ? "Free once a round (rung 3)." : "Interrupt.") + " Swap places with your shade. If the attacker can't reach you there, the attack misses.", noInt: p.T >= 3 && !p.roundFlags.freeShade });
        if (p.tpl === "white" && p === t)
          out.push({ id: "likewater", who: p, label: "Like Water (Will " + p.will + ")", text: TEXT["Like Water"] });
      });
      pcs.forEach(function (p) {
        if (p.tpl === "monk" && alive(p) && kind === "strike" && (p.once.anything || 0) < anyUses(p) && (p === t || band(p, t) === 0))
          out.push({ id: "anything", who: p, label: "Anything Is a Weapon (" + p.name + ", " + (anyUses(p) - (p.once.anything || 0)) + " left this fight)", text: TEXT["Anything Is a Weapon"], noInt: true });
      });
    }
    return out.concat(gIntOpts("attacked", a, t, kind, o), kind === "strike" && areaStrike(a, o) ? gIntOpts("area", a, t, kind, o) : []);
  }

  // Anything Is a Weapon: once a fight, twice from rung 2
  function anyUses(p) { return p.T >= 2 ? 2 : 1; }
  function aiPickReaction(opts, a, t, kind, o) {
    var w = o.wager || 0;
    var dmgGuess = kind === "strike" ? w + a.edge + (a.kind === "mob" ? Math.floor(a.bodies / 3) : 0) - armorOf(t) : 0;
    var hurts = kind === "strike" && dmgGuess >= t.HP + t.vig;
    function find(id) { return opts.filter(function (x) { return x.id === id; })[0]; }
    var c = find("clash");
    if (c && t.F + t.T >= overbearMax(a, w) + a.T) return c;
    if (kind === "strike" && dmgGuess >= 4) {
      if (find("anything") && hurts) return find("anything");
      if (find("foldaway") && (foldsOut(a, t, kind, 1) || hurts)) return find("foldaway");
      if (find("plant") && (bloodied(t) || hurts)) return find("plant");
      var sh = find("shade");
      if (sh && cellBand(sh.who.shade.c, sh.who.shade.r, a) > (a.reach || 0)) return sh;
      if (find("likewater") && t.will >= 3) return find("likewater");
      if (find("foldaside") && find("foldaside").who.will >= 3) return find("foldaside");
    }
    // interrupts read from the rules: the one that saves the most, unless the
    // same character could do better once the attack has hit
    var gbest = null, gbv = 0;
    opts.forEach(function (x) {
      if (x.id !== "gint") return;
      var v = gIntScorePre(x, a, t, kind, o);
      if (v > gbv && v > gIntBestHit(x.who, a, t, kind, o)) { gbv = v; gbest = x; }
    });
    // an interrupt not spent this round is lost at the start of the next turn,
    // so even a small edge is worth taking when nothing better is coming
    if (gbest && gbv >= 0.5) return gbest;
    return null;
  }

  function reactionAsker(opts) {
    // a player hero among the reacting characters decides; otherwise the AI
    var mine = opts.filter(function (x) { return x.who.ctrl === "me"; });
    return mine.length && asks();
  }

  // cls "kp-mgrid": short answers side by side instead of one to a line.
  // `who` is the hero the question is for, or null when the options belong to
  // different heroes (each option then names its own in `who`). It only
  // matters in a shared fight, where it decides whose screen the question is on.
  function askModal(who, title, body, opts, cls) {
    if (typeof who === "string") { cls = opts; opts = body; body = title; title = who; who = G.turn && G.turn.u; }
    return new Promise(function (resolve) {
      var ids = who ? [who.id] : opts.map(function (o) { return o.who; }).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
      UI.modal = { title: title, body: body, opts: opts, cls: cls || "", who: ids, passed: {}, resolve: function (v) { UI.modal = null; render(); resolve(v); } };
      if (NET.host) NET.asked(UI.modal);
      render();
    });
  }
  // Option i, picked by whoever answers. When several players are asked at
  // once, "Let it happen" (null) only counts once all of them have said so.
  function answer(i) {
    var m = askedMe(), o = m && m.opts[i];
    if (!o || o.off || !optMine(o)) return;
    if (NET.guest) { NET.act({ k: "answer", i: i }); return; }
    if (o.v === null && m.who.length > 1) {
      m.who.forEach(function (id) { if (mineU(byId(id))) m.passed[id] = 1; });
      if (m.who.some(function (id) { return !m.passed[id]; })) { render(); return; }
    }
    m.resolve(o.v);
  }

  // returns {t (maybe changed), miss, defBonus, after(fn), clashDone}
  // a readied hero Presses a foe that comes within reach or attacks them
  async function fireReady(foe) {
    var hs = G.units.filter(function (h) { return h.readyOn === foe.id && alive(h) && !h.down && alive(foe) && inReach(h, foe); });
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i]; h.readyOn = null; delete h.st.Ready;
      log(h.side === "pc" ? "pc" : "foe", nm(h) + " was ready for " + nm(foe) + ".");
      await press(h, foe, { label: "Ready" });
    }
  }
  function foeMayClash(a, t, kind, o) {
    return kind === "strike" && t.intReady && !hushed(t) && !S(t, "Sealed") && !o.noClash && !o.noReact && t.kind !== "mob" && G.clashRound !== G.round + ":" + t.id && !(a.gp && t.T < a.T && gflag(a, "noClashLower"));
  }
  async function foeClash(a, t, cw, o, out) {
    var w = o.wager || 0, short = cw + t.T < w + a.T;
    await clash(a, t, w, cw, o); out.clashDone = true;
    if (short && t.F > 0 && a.gp && gtag(a, "hiddenWager") && gtag(a, "hiddenDrain")) { t.F -= 1; log("pc", nm(t) + " guessed wrong and loses 1 more Flame (Hidden Reserve)."); }
  }
  // the same, when someone runs the foes: they pick who answers a hero's attack, and how
  async function gmReact(a, t, kind, o, out) {
    var hid = a.gp && gtag(a, "hiddenWager"), w = o.wager || 0, theirs = w + a.T, called = false;
    for (;;) {
      var opts = [], add = function (f, id, label, text) { opts.push({ label: label + " (" + f.name + ")", text: text, who: f.id, v: { id: id, f: f } }); };
      if (a.side === "pc" && !called) {
        foeShields(a, t, kind, o).forEach(function (p) { var half = ffx(p).shield.half; add(p, "shield", half ? "Share the blow" : "Step in front", half ? "Takes half of the damage meant for " + t.name + "." : "Takes the Strike instead of " + t.name + ". " + Math.max(0, p.HP) + "/" + p.maxHP + " HP."); });
        foeSeers(t).forEach(function (p) { add(p, "foresee", "Call the blow", "+" + ffx(p).foresee + " Defense for " + t.name + " against this attack."); });
      }
      if (foeMayClash(a, t, kind, o) && t.F >= 1 && (hid || t.F + t.T >= theirs)) add(t, "clash", "Clash of wills", "Wager Flame against theirs. Match their total and the Strike is cancelled; beat it and " + t.name + " counters.");
      if (!opts.length) break;
      var got = await askModal(null, "The foes' answer", nm(a) + " " + (kind === "strike" ? "Strikes" : kind === "press" ? "Presses" : "uses a gambit on") + " " + nm(t) +
        (kind !== "strike" ? "." : hid ? ", and hides the wager." : ", wagering <b>" + w + "</b> Flame (about " + gEstDmg(a, t, w, o, null) + " damage if it hits)."), opts.concat([{ label: "Let it happen", v: null }]));
      if (!got) break;
      if (got.id === "shield") {
        got.f.intReady = false;
        used(got.f, "shield");
        log("foe", nm(got.f) + (ffx(got.f).shield.half ? " takes half of the blow meant for " : " steps in front of ") + nm(t) + ".");
        if (ffx(got.f).shield.half) { out.half = true; o.share = got.f.id; } else out.t = got.f;
        return;
      }
      if (got.id === "foresee") { called = true; out.defBonus += foeCalls(got.f, t); continue; }
      var bids = [];
      for (var x = t.F; x >= 1; x--) {
        var win = x + t.T >= theirs, tie = x + t.T === theirs, cd = win && !tie && counterReach(t, a) ? counterDmg(t, a, x + t.T - theirs) : 0;
        if (hid) bids.push({ label: "Wager " + x, v: x });
        else if (win) bids.push({ label: "Wager " + x + (tie ? ": a tie, the Strike is cancelled (no counter)" : cd ? ": it wins and counters for " + cd : ": it wins, the Strike is cancelled"), text: canOverbear(a) && x + t.T < a.F + a.T ? "Overbear could still push them past it" : "", v: x });
      }
      var bid = await askModal(t, "Clash of wills", nm(t) + "'s total is the wager + " + t.T + ". " + (hid ? "Theirs is hidden." : "Theirs is " + theirs + ".") + " A tie cancels the Strike; only a higher total counters.", bids.concat([{ label: "Don't clash", text: "Keep its Flame and its interrupt: let it happen", v: null }]));
      if (bid) { await foeClash(a, t, bid, o, out); return; }
      break;
    }
    if (hid && kind === "strike" && gtag(a, "hiddenFlame") && w > 0 && foeMayClash(a, t, kind, o)) { addFlame(a, 1); log("pc", "No one answers " + nm(a) + "'s hidden wager: +1 Flame (Hidden Reserve)."); }
  }
  // a yes or no for one foe's interrupt: the computer always says yes
  async function gmMay(f, title, body, yes, text) {
    return !gmRuns(f) || !!await askModal(f, title, body, [{ label: yes, text: text || "", v: 1 }, { label: "Let it go", v: null }]);
  }
  // ---- Pankrash, the still centre (styles.md#the-still-centre)
  var CIRCLES = ["The Circle", "Lam Tavern Stance"];
  function circleForm(u) { return !!u.has && u.side === "pc" && CIRCLES.indexOf(u.form) >= 0; }
  // on your own feet, with nothing having broken it: u.unstill counts the ends of your turns until it's back
  function isStill(u) { return circleForm(u) && alive(u) && !u.unstill && !riding(u) && !S(u, "Prone"); }
  // what a Still fighter (or, Behind the Stone, the ally beside one) can't have done to them
  function centred(u) { return u.side === "pc" && (isStill(u) || allies(u).some(function (p) { return p.has && p.has["Behind the Stone"] && isStill(p) && band(p, u) === 0; })); }
  function shrugsOff(u, s) { return !!u.has && !!u.has["The Unmoved"] && (s === "Dazed" || s === "Stunned" || s === "Immobile") && isStill(u); }
  function loseStill(u, why) {
    var was = isStill(u);
    u.unstill = G.turn && G.turn.u === u ? 2 : 1; // until the end of your next turn
    if (was) log("pc", nm(u) + " " + why + ": no Stillness until the end of their next turn.");
  }
  function turnCap(u) { return u.T + 3 + (u.has["Heavier Than It Looks"] ? 2 : 0) - (u.form === "Lam Tavern Stance" ? 2 : 0); }
  function turnBonus(p) { return Math.ceil(p.T / 2) * ((p.has["Round and Back"] ? 1 : 0) + (p.has["Everything Comes Round"] ? 1 : 0)); }
  // what p could answer a's Strike on t with: a stake, the capstone, or neither
  function turnWith(p, a, t, o) {
    if (!isStill(p) || p.down || !p.intReady || S(p, "Sealed") || S(p, "Stunned")) return null;
    if (o.area || areaStrike(a, o) || p !== t && !(p.has["Meant for Them"] && band(p, t) === 0)) return null;
    var far = band(a, p) > 0;
    if (far && (!p.has["Arrows Too"] || p.once.arrows)) return null;
    var low = Math.max(1, guardOf(t, a)), top = Math.min(p.F, turnCap(p), Math.max(low, a.F));
    var lion = !far && !!p.has["The Beetle and the Lion"] && haloLit(p, 6) && !p.once.lion;
    return top >= low || lion ? { p: p, low: low, top: top, far: far, lion: lion } : null;
  }
  // how much of its Flame a computer-run foe puts in when the blow could come back at it
  var WARY = 0.5;
  // the computer's stake: it knows the foe's Flame and Guard's minimum, not the wager
  function turnStake(x, a, t) {
    var p = x.p, hit = Math.min(0.95, Math.max(0.05, (21 - defense(t, a)) / 20)), best = 0, stake = 0, bonus = turnBonus(p);
    for (var s = x.low; s <= x.top; s++) {
      var sure = s >= a.F, odds = sure ? 1 : WARY * (s - x.low + 1) / (a.F - x.low + 1);
      var mean = sure ? a.F : (x.low + s) / 2, all = a.F + a.edge - armorOf(p);
      var v = odds * (hit * (mean + a.edge - armorOf(t)) + Math.max(0, mean + a.edge + bonus - armorOf(a)) - (s - mean)) - (1 - odds) * ((p === t ? 1 - hit : 1) * all + s);
      if (p !== t && !sure && all >= gLeft(p)) v = 0; // not for a blow that could drop them
      if (v > best) { best = v; stake = s; }
    }
    return stake;
  }
  // before the foe shows its wager. True when the Strike has been answered, one way or the other
  async function circleTurn(a, t, o, out) {
    var xs = [t].concat(allies(t)).map(function (p) { return turnWith(p, a, t, o); }).filter(Boolean);
    for (var i = 0; i < xs.length; i++) {
      var x = xs[i], p = x.p, pick = 0;
      if (p.ctrl === "me" && asks()) {
        var list = [];
        for (var s = x.low; s <= x.top; s++) list.push({ label: "Stake " + s + (s >= a.F ? ": enough, whatever it wagers" : ""), text: s >= a.F ? "" : "Too little if it wagers " + (s + 1) + " or more", v: s });
        if (x.lion) list.unshift({ label: "The Beetle and the Lion (once a fight)", text: TEXT["The Beetle and the Lion"], v: "lion" });
        pick = await askModal(p, "The Turn", nm(a) + " Strikes " + nm(t) + " and has <b>" + a.F + "</b> Flame" + (x.low > 1 ? "; it has to wager at least " + x.low : "") + ". Stake Flame before it shows its wager. Match it or beat it and the blow goes back. You lose only what you stake above the wager. Too little, and you lose it all and the blow lands on " + nm(p) + " with no roll.",
          list.concat([{ label: x.far ? "Let the shot come" : "Don't turn it", v: 0 }]));
      } else {
        pick = x.top >= x.low ? turnStake(x, a, t) : 0;
        // the big one is for a blow worth the wait
        if (x.lion && (a.F + a.edge - armorOf(t) >= gLeft(t) || 2 * (a.F + a.edge + p.T) >= gLeft(a) || a.F >= 7)) pick = "lion";
      }
      if (!pick) continue;
      if (x.far) p.once.arrows = true;
      useInt(p); gainHalo(p);
      if (pick === "lion") { p.once.lion = true; await turned(p, a, o, x, null); out.clashDone = true; return true; }
      var w = o.wager || 0;
      if (pick >= w) { p.F -= pick - w; await turned(p, a, o, x, pick); out.clashDone = true; return true; }
      p.F -= pick;
      log("pc", nm(p) + " stakes " + pick + " against a wager of " + w + ": too little. " + pick + " Flame is gone, and the blow lands.");
      if (p.has["Take Root"]) { out.cut = p.T; out.cutWhy = "Take Root"; } else loseStill(p, "is knocked off centre");
      out.t = p; o.auto = true;
      return true;
    }
    return false;
  }
  function holdFoe(u, x) { x.heldBy = u.id; u.holding = x.id; x.st.Immobile = { left: 99, src: u.id }; }
  // the blow goes round. stake is null for the capstone, which takes everything the foe has
  async function turned(p, a, o, x, stake) {
    var lion = stake === null, w = lion ? a.F : o.wager || 0, ask = p.ctrl === "me" && asks();
    a.F = Math.max(0, a.F - w); stat(a, "wager", w);
    var near = foesAtClose(p), to = a;
    if (!lion && !x.far && near.length > 1) {
      if (ask) to = await askModal(p, "The Turn", nm(p) + " has " + nm(a) + "'s blow. Who does it land on?", near.map(function (f) { return { label: f.name, v: f }; }));
      else to = near.filter(function (f) { return f.kind !== "mob" && gLeft(f) <= w + a.edge + turnBonus(p) - armorOf(f); })[0] || a;
    }
    var bonus = turnBonus(p), raw = (lion ? 2 * (w + a.edge + p.T) : w + a.edge) + bonus, arm = lion ? 0 : armorOf(to), dmg = Math.max(0, raw - arm + (S(to, "Vulnerable") ? 2 : 0));
    log("roll", "<b>" + (lion ? "The Beetle and the Lion." : "The Turn.") + "</b> " + nm(a) + "'s blow goes round " + nm(p) + " and into " + (to === a ? "the one who threw it" : nm(to)) + (lion ? ", with all " + w + " of its Flame, doubled." : ": " + nm(p) + " staked " + stake + " against " + w + "."));
    moment(p.name + " sent " + a.name + "'s own blow " + (to === a ? "back at it." : "into " + to.name + "."));
    await pause(500);
    stat(p, "counter", dmg);
    damage(to, dmg, p, { math: ["A turned blow: " + a.name + " → " + to.name, "Its wager " + w, "Its Edge +" + a.edge, lion ? "Your Tier +" + p.T + ", all doubled" : "", bonus ? "Round your circle +" + bonus : "", arm ? "Armor −" + arm : "", S(to, "Vulnerable") ? "Vulnerable +2" : "", "= " + dmg + " damage"].filter(Boolean) });
    if (to.def && to.def.fx && alive(to)) used(to, "hit");
    var next = p.has["Into the Next One"] ? foesAtClose(p).filter(function (f) { return f !== to; }) : [];
    if (next.length) {
      var n2 = ask && next.length > 1 ? await askModal(p, "Into the Next One", "It carries on into a second foe, for " + p.T + " damage.", next.map(function (f) { return { label: f.name, v: f }; })) : next[0];
      log("pc", "It carries on into " + nm(n2) + " (Into the Next One)."); damage(n2, p.T, p);
    }
    if (p.has["Empty the Hand"] && alive(a) && !(p.emptied || {})[a.id] && armed(a)) { (p.emptied = p.emptied || {})[a.id] = 1; log("pc", nm(p) + " keeps the weapon (Empty the Hand)."); disarm(a, p); }
    if (alive(to) && band(to, p) === 0) {
      if (p.has["Over the Hip"]) { setStatus(to, "Prone", 1, p); if (S(to, "Prone")) log("pc", nm(to) + " goes over the hip and lands Prone."); }
      if (p.has["Caught Mid-Swing"] && !p.holding && !to.heldBy && to.kind !== "mob") { holdFoe(p, to); log("pc", nm(p) + " has hold of " + nm(to) + " (Caught Mid-Swing)."); }
    }
    if (p.has["Borrowed Strength"]) { p.borrowed = { n: p.T, ends: G.turn && G.turn.u === p ? 2 : 1 }; log("pc", nm(p) + "'s next Strike deals +" + p.T + " damage (Borrowed Strength)."); }
    if (p.has["Deep Well"]) { p.vig = Math.max(p.vig, Math.min(p.vigmax, p.vig + Math.ceil(p.T / 2))); log("pc", nm(p) + " draws on it: " + p.vig + " vigor (Deep Well)."); }
    if (p.has["Everything Comes Round"] && !p.roundFlags.round) { p.roundFlags.round = true; p.intReady = true; log("pc", nm(p) + " has the interrupt back (Everything Comes Round)."); }
    await settleScars();
  }
  // is that Strike made with something you could take off them? Beasts and bare hands don't count
  function armed(f) { return !gimmune(f, "Disarmed") && f.kind !== "mob" && ((f.atags || f.def && f.def.atags || []).join() !== "Unarmed"); }
  function circleEnd(u) {
    if (u.borrowed && G.turn && G.turn.u === u && !G.turn.bonus && --u.borrowed.ends <= 0) u.borrowed = null;
    if (!circleForm(u) || G.turn && G.turn.bonus || !(G.turn && G.turn.u === u)) return;
    if (u.has["Planted Feet"] && isStill(u) && !G.turn.struck) { addFlame(u, 1); log("pc", nm(u) + " hasn't moved: +1 Flame (Planted Feet)."); }
    if (u.unstill) u.unstill--;
  }
  // the computer holds its Strike back while it would leave too little to stake
  function circleWaits(u, t) {
    if (!isStill(u) || t.kind === "mob" || S(t, "Exposed") || u.F >= 10 || !foesAtClose(u).some(function (f) { return f.kind !== "mob"; })) return false;
    return u.F - 7 < guardOf(t, u) && gLeft(t) > u.F + u.edge - armorOf(t);
  }
  async function reactions(a, t, kind, o) {
    if (t.readyOn === a.id && !(o && o.label === "Ready")) await fireReady(a);
    var out = { t: t, defBonus: 0, after: [], onMiss: [] };
    if (a.gp && G.turn && G.turn.u === a && gflag(a, "noIntVs")) return out;
    if (t.side === "pc") {
      // Wall of the Throne: attacks on your allies at Close must target you
      var wl = a.side === "foe" && !t.crew && !gflag2(t, "wall") && sideOf("pc").filter(function (p) { return p !== t && band(p, t) === 0 && gflag2(p, "wall"); })[0];
      if (wl) { log("pc", nm(wl) + " is the wall: the attack on " + nm(t) + " has to go through them."); t = out.t = wl; }
      // Tenets: whoever attacks an ally at Close to a Wall is Guilty once the attack is made
      var warder = a.side === "foe" && wallsOf().filter(function (w) { return w !== t && band(w, t) === 0; })[0];
      a.atWard = warder ? warder.id : null;
      // heroics trigger for the Wall: an ally at Close is attacked
      var angel = byKey("angel");
      if (angel && alive(angel) && angel !== t && band(angel, t) === 0) heroics(angel, "ally");
      if (angel && alive(angel) && angel.pillar && angel !== t && band(angel, t) === 0 && kind === "strike" && !t.crew) {
        log("pc", "The pillar of basalt turns the blow onto " + nm(angel) + ", at half damage.");
        out.t = angel; out.half = true; return out;
      }
    }
    if (t.side === "foe") {
      if (gmRuns(t)) { await gmReact(a, t, kind, o, out); return out; }
      if (a.side === "pc") {
        var fsh = foeShield(a, t, kind, o);
        if (fsh) {
          var half = ffx(fsh).shield.half;
          used(fsh, "shield");
          log("foe", nm(fsh) + (half ? " takes half of the blow meant for " : " steps in front of ") + nm(t) + ".");
          if (half) { out.half = true; o.share = fsh.id; } else out.t = fsh;
          return out;
        }
        out.defBonus += foeForesee(a, t);
      }
      // foes may clash a Strike when they would win
      if (foeMayClash(a, t, kind, o)) {
        var need = guardOf(a, t), w = o.wager || 0;
        // a hidden wager (Hidden Reserve): the foe can only guess at it
        var hid = a.gp && gtag(a, "hiddenWager"), cw = clashBid(a, t, hid ? Math.min(w, Math.max(1, guardOf(t, a)) + 1) : w, t.F);
        if (TEST.oldClash && t.F >= need && counterReach(t, a)) cw = Math.max(cw, need);
        if (cw >= 1 && cw <= t.F && rnd() < 0.85) {
          await foeClash(a, t, cw, o, out);
        } else if (hid && gtag(a, "hiddenFlame") && w > 0) { addFlame(a, 1); log("pc", "No one answers " + nm(a) + "'s hidden wager: +1 Flame (Hidden Reserve)."); }
      }
      return out;
    }
    if (warded(t) && isSorcery(a, kind, o)) { out.cancel = true; log("pc", "The sorcery breaks before it reaches " + nm(t) + " (Nothing Gets Past)."); return out; }
    if (o.noReact || TUT.on && !TUT.reacts()) return out;
    if (kind === "strike" && a.side === "foe" && await circleTurn(a, t, o, out)) return out;
    var opts = reactionOptions(a, t, kind, o);
    if (asks()) opts = opts.concat(handInts(a, t));
    if (!opts.length) return out;
    var choice, cw2 = 0, w2 = o.wager || 0, reach2 = counterReach(t, a);
    // a hero can back out of the clash card to the reaction card: nothing is spent until a wager is picked
    for (;;) {
      if (reactionAsker(opts)) {
        var desc = nm(a) + " " + (kind === "strike" ? "Strikes" : kind === "press" ? "Presses" : "uses a gambit on") + " " + nm(t) +
          (kind === "strike" ? ", wagering <b>" + (o.wager || 0) + "</b> Flame (about " + gEstDmg(a, t, o.wager || 0, o, null) + " damage if it hits)." : ".");
        choice = await askModal(null, "Reaction", desc, opts.map(function (x) { return { label: x.label, text: x.text, v: x, who: x.who.id }; }).concat([{ label: "Let it happen", v: null }]));
      } else {
        choice = aiPickReaction(opts, a, t, kind, o);
      }
      if (!choice || choice.id !== "clash") break;
      cw2 = clamp(clashBid(a, t, overbearMax(a, w2), t.F), 1, t.F);
      if (TEST.oldClash && t.F >= guardOf(a, t) && reach2) cw2 = Math.max(cw2, guardOf(a, t));
      if (TEST.turtle) cw2 = t.F;
      if (!(choice.who.ctrl === "me" && asks())) break;
      var choices = [], wins = 0, theirs = w2 + a.T;
      for (var x = t.F; x >= 1; x--) {
        var win = x + t.T >= theirs, tie = x + t.T === theirs, cd = win && !tie && reach2 ? counterDmg(t, a, x + t.T - theirs) : 0;
        if (win) wins++;
        choices.push({ label: "Wager " + x + (tie ? ": a tie, their Strike is cancelled (no counter)" : win ? (cd ? ": you win and counter" + (secret(a) ? "" : " for " + cd) : ": you win, their Strike is cancelled") : ": you lose"), v: x, dim: !win,
          text: win ? (canOverbear(a) && x + t.T < a.F + a.T ? "Overbear could still push them past you" : "") : "Their Strike lands anyway and the Flame is gone" });
      }
      var back = { label: wins ? "Back" : "Cancel the clash", text: wins ? "Keep your Flame and your interrupt" : "Every wager loses: keep your Flame and your interrupt", v: 0 };
      if (wins) choices.push(back); else choices.unshift(back);
      var picked = await askModal(choice.who, "Clash of wills", "Your total is wager + " + t.T + ". Theirs is " + theirs + ". A tie cancels their Strike; only a higher total counters. " + (wins ? "" : "<b>You can't stop this one: you have " + t.F + " Flame and need " + Math.max(1, theirs - t.T) + ".</b> ") + (reach2 ? "If you win, your counter-Strike deals the margin + your Edge (" + t.edge + "), minus their Armor" + (secret(a) ? "" : " (" + armorOf(a) + ")") + "." : a.name + " is beyond your reach (" + bandName(band(t, a)) + "), so winning only cancels the Strike.") + (canOverbear(a) && a.F > w2 ? " " + a.name + " can Overbear: if you're ahead, it can add up to " + (a.F - w2) + " more Flame, so it could reach " + (a.F + a.T) + "." : ""), choices);
      if (picked) { cw2 = picked; break; }
      // back to the reaction card, without the clash if it can't be won
      if (!wins) opts = opts.filter(function (x) { return x.id !== "clash"; });
      if (!opts.length) { choice = null; break; }
    }
    if (!choice) return out;
    var p = choice.who;
    if (!choice.noInt && choice.id !== "gint") useInt(p);
    switch (choice.id) {
      case "gint":
        await gIntPre(choice, a, t, kind, o, out);
        break;
      case "hand":
        await handAnswer(choice, a, t, kind, out);
        break;
      case "clash":
        await clash(a, t, w2, cw2, o);
        out.clashDone = true;
        break;
      case "plant":
        log("pc", nm(p) + " plants the staff and takes the blow meant for " + nm(t) + ".");
        convIf(p, "protect");
        out.t = p;
        if (p.creed === "Dead Man") addFlame(p, 1);
        break;
      case "foldaway":
        p.F -= 2; gainHalo(p);
        foldAway(t, 1, a);
        log("pc", nm(p) + " folds space: " + nm(t) + " is a band away.");
        foldedOut(a, t, kind, out, "Fold Away");
        break;
      case "foldaside":
        out.defBonus = p.will;
        log("pc", nm(p) + " spends Will " + p.will + " on Fold Aside: +" + p.will + " Defense for " + nm(t) + ".");
        p.will = 1;
        out.after.push(function () { if (alive(t)) { var fc2 = awayCell(t, a); if (fc2) { setCell(t, fc2.c, fc2.r); log("pc", nm(t) + " is folded one band away."); } } });
        break;
      case "likewater":
        out.defBonus = p.will;
        log("pc", nm(p) + " becomes like water: +" + p.will + " Defense.");
        p.will = 1;
        out.likeWater = true;
        break;
      case "shade":
        var was = { c: p.pos, r: rowOf(p) };
        setCell(p, p.shade.c, p.shade.r); p.shade = was;
        if (choice.noInt) p.roundFlags.freeShade = true;
        log("pc", nm(p) + " swaps places with the shade left behind.");
        if (band(a, p) > (a.reach || 0)) { log("info", "The attack lands on the shade and finds nothing."); out.miss = true; }
        break;
      case "anything":
        p.once.anything = (p.once.anything || 0) + 1;
        log("pc", nm(p) + " smashes the jug across the blow" + (p === t ? "" : " meant for " + nm(t)) + " (Anything Is a Weapon): the Strike is cancelled.");
        out.cancel = true;
        break;
    }
    return out;
  }

  // ------------------------------------------------------------ interrupts read from the rules
  // Your own characters' interrupts, as hooks/ability_fx.py reads them from
  // the rules tables (genSetup puts them in u.gints). Each one answers one
  // moment: an attack about to be rolled ("attacked"), a hit before its damage
  // ("hit", and "defeat" or "bloodied" when the hit would do that), a miss
  // ("missed"), a foe on the move ("foeLeaves", "foeMove") or a clash. Using
  // one spends the character's interrupt for the round (combat.md: one a
  // round, back at the start of their turn), and its own once-a-fight or
  // once-a-round limit. A player with "Ask me before my heroes react" picks;
  // otherwise the computer weighs what each one would save.
  function gIntUsable(p, c, a) {
    if (!alive(p) || !(p.intReady || gIntFree(p, c)) || S(p, "Sealed") || S(p, "Stunned")) return false;
    if (c.cost && p.F < gIntCost(p, c, a) && !(c.freeCost && gIntFree(p, c))) return false;
    if (c.miles && (p.miles || 0) < c.miles) return false;
    if (c.with && !gIntWith(p, c)) return false;
    if (c.unless && p.has && p.has[c.unless]) return false;
    if (c.src === "Last Press" && (p.oath === "broken" || G.lastPress)) return false; // one a fight for the whole side
    if (c.uses && (p.gonce["n:" + c.src] || 0) >= gv(c.uses, p)) return false;
    return onceFree(p, c);
  }
  // what it costs to answer a: Turn the Word asks more for a stronger maker, and less with its keystone
  function gIntCost(p, c, a) {
    if (!c.cost || !c.tierCost) return c.cost || 0;
    return Math.max(0, c.cost + (a ? Math.max(0, a.T - p.T) : 0) - (p.has["Nothing Gets Past"] ? 1 : 0));
  }
  // an upgrade that spends another interrupt's own use (Outside the Moment, with Coil Away)
  function gIntWith(p, c) { return p.gints.filter(function (x) { return x.src === c.with && onceFree(p, x); })[0]; }
  // spend the round's interrupt, or an extra one (Vigilance)
  function useInt(p) {
    var x = p.gp && p.gp.length && p.roundFlags ? gsum(p, "extraInt", null, null, { preview: true }).n : 0;
    cutMoment(p);
    if (x > (p.roundFlags.xint || 0)) {
      var xi = gmatch(p, "extraInt", null, null, {}), once = xi.filter(function (c) { return c.once; })[0], from = xi[0];
      if (once && (p.roundFlags.xint || 0) >= x - gv(once.n, p)) { onceUse(p, once); from = once; }
      p.roundFlags.xint = (p.roundFlags.xint || 0) + 1; log("pc", nm(p) + " has another interrupt this round (" + esc(from.src) + ")."); return;
    }
    p.intReady = false;
  }
  // Cut Between Moments: any interrupt also cuts a stance or mark on a foe at Close
  function cutMoment(p) {
    var cm = gtagRec(p, "cutMoment"); if (!cm) return;
    var f = foesAtClose(p).filter(function (x) { return S(x, "Guarded") || S(x, "Ready") || S(x, "Concealed") || x.tempDef > 0 || x.halfBy; })[0];
    if (!f) return;
    onceUse(p, cm); log("pc", nm(p) + " cuts between moments."); dispel(p, f);
  }
  // an interrupt that costs none: always, or the first time each round or fight
  function gIntFree(p, c) { return c.free === "fight" ? !p.gonce["fi:" + c.src] : c.free === "always" || !!c.free && !(p.roundFlags && p.roundFlags["fi:" + c.src]); }
  // who the moment happens to: you, an ally (not you), or either, within c.r bands of you
  function gIntWho(p, c, t) {
    if (c.who === "self") return p === t;
    if (c.who === "ally" && p === t) return false;
    if (c.ward) return !!t && p.oath === t.id && alive(t); // only for the ally you named
    if (t && p.oath === t.id && gIntHas(c, "redirect")) return alive(t); // Oath of Service: at any range
    return !!t && t.side === p.side && !t.crew && band(p, t) <= c.r;
  }
  function gIntFits(p, c, a, t, kind, o) {
    if (c.k && c.k !== kind) return false;
    if (c.sameFoe && p.gsame && p.gsame[c.src] && p.gsame[c.src] !== a.id) return false;
    if (c.tag === "melee" && band(a, t) > 0) return false;
    if (c.tag === "ranged" && band(a, t) < 1) return false;
    if (c.tag === "weapon" && o.art) return false;
    if (c.tag === "area" && !o.area) return false;
    if (c.tag === "declared" && !(o.declared || gctx(a, t, kind, o).declared)) return false;
    return (c.if || []).every(function (k) {
      var i = k.indexOf(":"), arg = i < 0 ? "" : k.slice(i + 1);
      switch (i < 0 ? k : k.slice(0, i)) {
        case "aClose": return band(a, p) === 0;
        case "aTierLE": return a.T <= p.T;
        case "tLower": return !!t && t.T < p.T;
        case "aWithin": return band(a, p) <= +arg;
        case "aHatred": return a.hated === p.id && S(a, "Hatred");
        case "devil": return a.origin === "Devil" || !!(a.def && a.def.devil);
        case "mounted": return riding(p);
        case "focused": return !p.unfocused;
        case "sorcery": return isSorcery(a, kind, o);
        case "lesson": return knowsLesson(p, a);
        case "adrift": return isLight(p);
        case "aVert": return (a.vertigo || 0) >= +arg;
        case "aBreached": return !!a.breachBy && a.breachBy === p.id;
        case "tDebt": return !!t && t.debt > 0;
        case "form": return p.form === arg;
        case "seal": return sealChoices(p, a).length > 0;
      }
      return false;
    });
  }
  // what a Defense bonus is worth right now ("W" is the Will die; "far" is
  // the value against an attack from Short or further)
  function gIntDefN(p, x, a, t) {
    var v = a && t && band(a, t) >= 1 && x.far !== undefined ? x.far : x.n;
    return v === "W" ? p.will || 0 : v === "2W" ? 2 * (p.will || 0) : gv(v, p);
  }
  function gIntDefWill(x, a, t) { var v = a && t && band(a, t) >= 1 && x.far !== undefined ? x.far : x.n; return v === "W" || v === "2W"; }
  function gIntHas(c, e) { return c.do.some(function (x) { return x.e === e; }); }
  // can p do what the interrupt asks, here and now
  function gIntCan(p, c, a, t, o) {
    if (gIntHas(c, "clashFor")) {
      var cb = clashBid(a, p, overbearMax(a, (o && o.wager) || 0), p.F);
      if (o && (o.noClash || !o.wager) || cb > p.F || G.clashRound === G.round + ":" + p.id) return false;
    }
    if (gIntHas(c, "press") && band(p, a) > reachOf(p, "press") && !(c.if || []).some(function (k) { return k.indexOf("aWithin") === 0; })) return false;
    if (gIntHas(c, "strike") && (p.F < Math.max(1, guardOf(a, p)) || gunEmpty(p, a))) return false;
    if (gIntHas(c, "follow") && canMove(p)) return false;
    if (c.goto !== undefined && band(p, t) > 0 && canMove(p)) return false;
    if (gIntHas(c, "lackey")) { var cr = byId(p.crewId); if (!alive(cr)) return false; }
    if (gIntHas(c, "soldier") && !soldiersOf(p).length) return false;
    if (c.do.some(function (x) { return x.e === "def" && gIntDefWill(x, a, t); }) && !p.will) return false;
    if (gIntHas(c, "cut") && c.do.some(function (x) { return x.e === "cut" && x.n === "W"; }) && !p.will) return false;
    return true;
  }
  // a few words on what using it does, for the reaction card
  function gIntSays(p, c, a, t) {
    var who = p === t ? "you" : t ? t.name : "";
    var bits = c.do.map(function (x) {
      switch (x.e) {
        case "def": return "+" + gIntDefN(p, x, a, t) + " Defense" + (p !== t ? " for " + who : "") + (gIntDefWill(x, a, t) ? " (spends the Will die)" : "");
        case "curse": return "the attack takes a curse";
        case "seal": return x.n + " less damage, and you hold " + sealChoices(p, a).map(function (e) { return SEALS[e].name; }).join(" or ");
        case "clashFor": return "clash it yourself, with the Flame it takes to win";
        case "worse": return "the attacker rolls twice and keeps the worse";
        case "skin": return who + " takes it on your Armor, " + armorOf(p) + " instead of " + armorOf(t);
        case "miss": return c.tierCost ? "it breaks on your hardness and does nothing to " + who : c.chance ? "on a d6 of " + c.chance + "–6 it's a miss" : "the attack misses";
        case "cancel": return "the Strike is cancelled" + (x.lose ? " and the attacker loses its wager" : "");
        case "redirect": return p.name + " takes it instead";
        case "half": return "half damage";
        case "zero": return "no damage";
        case "cut": return "−" + (x.n === "W" ? p.will || 0 : gv(x.n, p)) + " damage" + (x.n === "W" ? " (spends the Will die)" : "") + (x.orHalf ? ", or half if that's more" : "");
        case "move": return "move one band away";
        case "moveTgt": return (t ? t.name : "they") + " moves " + (x.n > 1 ? "two bands" : "one band") + " away";
        case "outMiss": return a && t ? foldsOut(a, t, "strike", foldBands(c)) ? "out of its reach, so it misses" : "still in its reach, so it takes a curse" : "";
        case "shout": var sb = shoutBid(p, c, a); return sb.free ? "it's cancelled, with no clash" : "a clash of wills for " + sb.flame + " Flame" + (p.will ? " and your Will die (" + p.will + ")" : "") + " cancels it";
        case "conceal": return "become Concealed";
        case "flame": return "+" + x.n + " Flame";
        case "pushSrc": return "push it one band";
        case "stSrc": return "it's " + x.st.join(" and ");
        case "noIntSrc": return "it loses its interrupt";
        case "strike": return "Strike it (wager " + p.F + ")";
        case "press": return "Press it first";
        case "follow": return "follow it to Close";
        case "stop": return "it stops one band short";
        case "reroll": return "it rerolls and keeps the lower";
        case "reflect": return "the blow lands on the attacker instead";
        case "stay1": return (t ? t.name : "they") + " stays at 1 HP";
        case "heal": return "regain " + gv(x.n, p) + " HP";
        case "selfSt": return "you're " + x.st.join(" and ") + " until the end of your next turn";
        case "kettle": return "half damage if it hits";
        case "after": return x.what === "moveTgt" ? "then " + (t ? t.name : "they") + " moves one band away" : "then push the attacker one band";
        case "hurtSrc": return "it takes " + gv(x.n, p) + " damage" + (x.close ? " if it's at Close" : "");
        case "shadePress": return "your shade Presses it";
        case "vertSrc": return "it gains " + x.n + " Vertigo";
        case "vertHit": return "a foe next to it takes " + gv(x.n, p) + " damage, or it does";
        case "curseNext": return "its next attack takes a curse";
        case "healTgt": return (t ? t.name : "they") + " regains " + gv(x.n, p) + " HP";
        case "startFlame": return "your Flame returns to " + (p.F0 || 0);
        case "disarm": return "it's Disarmed";
        case "vigor2": return (p.gonce["i:" + c.src] || 0) >= 1 ? "+" + gv(x.n, p) + " vigor" : "";
        case "hook": return "Hook it, at no Flame cost";
        case "lackey": return "a lackey takes it instead";
        case "soldier": return "a paper soldier takes the whole hit";
        case "debt": return "1 of " + who + "'s Debt (" + ((t && t.debt) || 0) + ") moves onto it: a curse on its attacks for the rest of the fight";
        case "clearSelf": return "end one status on you";
        case "flameTgt": return "+" + x.n + " Flame for " + who;
        case "drainSrc": return "it loses " + x.n + " Flame";
        case "absorb": return "it does nothing to anyone " + (c.r ? "within Short" : "at Close") + ", +" + a.T + " Flame" + (c.spit ? ", then breathe it back out" : "");
        case "haloWager": return "+" + ((G.turn && G.turn.lastW) || 0) + " Halo";
      }
      return "";
    }).filter(Boolean);
    if (c.miss) bits.push("if it misses: " + c.miss.map(function (x) { return x.e === "move" ? "move one band" : x.e === "drainSrc" ? "it loses " + x.n + " Flame" : x.e === "stSrc" ? "it's " + x.st.join(" and ") : x.e === "flame" ? "+" + x.n + " Flame" : x.e === "reflectHalf" ? "the blow turns back on it at half damage" : x.e === "noAtk" ? "it can't attack you on its next turn" : x.e; }).join(", "));
    return bits.join(", ") + (c.cost && !(c.freeCost && gIntFree(p, c)) ? " (" + gIntCost(p, c, a) + " Flame)" : "") + (c.miles ? " (" + c.miles + " Miles)" : "") + (c.once ? " · once a " + c.once : c.uses ? " · " + gv(c.uses, p) + " uses a fight" : "");
  }
  // every interrupt that could answer this moment
  function gIntOpts(on, a, t, kind, o) {
    o = o || {};
    var out = [];
    if (o.noReact || !a || !t) return out;
    if (a.gp && G.turn && G.turn.u === a && gflag(a, "noIntVs")) return out;
    sideOf(t.side).forEach(function (p) {
      (p.gints || []).forEach(function (c) {
        if (c.on !== on || !gIntUsable(p, c, a) || !gIntWho(p, c, t) || !gIntFits(p, c, a, t, kind, o) || !gIntCan(p, c, a, t, o)) return;
        out.push({ id: "gint", who: p, c: c, label: c.src + " (" + p.name + "): " + gIntSays(p, c, a, t), text: c.text || "" });
      });
    });
    return out;
  }
  // spend the interrupt (and the ability's own limits and Flame)
  function gIntSpend(p, c, a, by) {
    if (spendsDraw(p, c)) dropDraw(p, "lets the arrow go to pin " + nm(a));
    var noCost = c.freeCost && gIntFree(p, c);
    if (gIntFree(p, c)) { cutMoment(p); p.roundFlags["fi:" + c.src] = true; if (c.free === "fight") p.gonce["fi:" + c.src] = true; if (c.free !== "always" && p.intReady) log("info", esc(c.src) + " doesn't use " + nm(p) + "'s interrupt this time."); }
    else useInt(p);
    p.gonce["i:" + c.src] = (+p.gonce["i:" + c.src] || 0) + 1;
    if (c.sameFoe && a) (p.gsame = p.gsame || {})[c.src] = a.id;
    onceUse(p, c);
    if (c.with) onceUse(p, gIntWith(p, c));
    if (c.src === "Last Press") G.lastPress = p.id;
    if (c.uses) p.gonce["n:" + c.src] = (p.gonce["n:" + c.src] || 0) + 1;
    if (c.cost && !noCost) { p.F = Math.max(0, p.F - gIntCost(p, c, by || a)); gainHalo(p); }
    if (c.miles) spendMiles(p, c.miles);
    if (c.rest) log("info", '<span class="kp-why">' + esc(c.src) + ": play mode does what it can read; apply the rest yourself: " + esc(c.rest) + "</span>");
  }
  // the player picks (when they asked to), or the computer takes the best one worth using
  async function gIntChoose(opts, title, desc, score) {
    if (!opts.length) return null;
    if (opts.some(function (x) { return x.who.ctrl === "me"; }) && asks())
      return await askModal(null, title, desc, opts.map(function (x) { return { label: x.label, text: x.text, v: x, who: x.who.id }; }).concat([{ label: "Let it happen", v: null }]));
    var best = null, bv = 0;
    opts.forEach(function (x) { var v = score(x); if (v > bv) { bv = v; best = x; } });
    return bv >= 1.5 ? best : null;
  }
  // Turn order (Between Moments, Stolen Moment, Stolen Instant): an interrupt
  // that lets a hero act out of turn. "allyTurnEnd": right after an ally's
  // turn, take your own turn now. "foeTurn": as a foe starts its turn, you (or
  // an ally in reach) take one action first.
  function gIntActBy(p, c, f) {
    var e = c.do[0] || {};
    if (e.who !== "any") return p;
    var list = sideOf(p.side).filter(function (a) { return !a.crew && band(a, p) <= (e.r || 0); });
    return list.sort(function (a, b) { return gIntActWorth(b, f) - gIntActWorth(a, f); })[0] || p;
  }
  // what an action now is worth to the computer: a foe in reach and the Flame to hurt it
  function gIntActWorth(a, f) {
    var foes = enemies(a);
    if (!foes.length || S(a, "Stunned")) return 0;
    var inReach = foes.some(function (x) { return band(a, x) <= reachOf(a, "strike") && a.F >= Math.max(1, guardOf(x, a)); });
    var pressable = foes.some(function (x) { return band(a, x) <= reachOf(a, "press"); });
    return (inReach ? 2 : pressable ? 1.6 : 0.5) + (f && band(a, f) === 0 ? 0.3 : 0);
  }
  async function gIntBeforeFoe(f) {
    var opts = [];
    sideOf("pc").forEach(function (p) {
      (p.gints || []).forEach(function (c) {
        if (c.on !== "foeTurn" || !gIntUsable(p, c) || !gIntFits(p, c, f, p, null, {})) return;
        var who = gIntActBy(p, c, f);
        opts.push({ id: "gint", who: p, c: c, by: who, label: c.src + " (" + p.name + "): " + (who === p ? p.name : who.name) + " takes one action before " + f.name + " moves", text: c.text || "" });
      });
    });
    var pick = await gIntChoose(opts, "Act first?", nm(f) + " is about to take its turn.", function (x) {
      var v = gIntActWorth(x.by, f);
      if (x.c.once === "fight" && f.kind === "mob") v -= 1;
      return v;
    });
    if (!pick) return;
    gIntSpend(pick.who, pick.c);
    log("pc", nm(pick.who) + " uses " + esc(pick.c.src) + ": " + nm(pick.by) + " acts before " + nm(f) + ".");
    var w0 = G.waiting, b0 = G.busy; G.busy = false;
    await takeTurn(pick.by, 1);
    G.busy = b0; if (!G.over) G.waiting = w0;
    await settleScars();
    checkOver();
  }
  async function gIntAfterAlly(u) {
    var opts = [];
    sideOf("pc").forEach(function (p) {
      if (p === u || p.crew || p.acted) return;
      (p.gints || []).forEach(function (c) {
        if (c.on !== "allyTurnEnd" || !gIntUsable(p, c)) return;
        opts.push({ id: "gint", who: p, c: c, label: c.src + " (" + p.name + "): take your turn now, right after " + u.name, text: c.text || "" });
      });
    });
    var pick = await gIntChoose(opts, "Act out of turn?", nm(u) + "'s turn is over.", function (x) { return gIntActWorth(x.who, null); });
    if (!pick) return;
    gIntSpend(pick.who, pick.c);
    log("pc", nm(pick.who) + " acts out of turn order, right after " + nm(u) + " (" + esc(pick.c.src) + ").");
    await takeTurn(pick.who);
    await settleScars();
    checkOver();
  }

  // roughly the damage a Strike will deal, before it lands (for the card and the AI)
  function gEstDmg(a, t, w, o, r) {
    o = o || {};
    var n = w * (o.doubleWager ? 2 : 1);
    if (o.wagerMult) n = Math.floor(w * o.wagerMult);
    n += a.edge + (o.edge || 0) + (o.dmg || 0) + (o.will || 0) + (a.nextEdge || 0);
    if (a.gmark && a.gmark.id === t.id) n += a.gmark.edge;
    if (a.gp) { var gx = gctx(a, t, "strike", Object.assign({}, o, { preview: true })); gx.preview = true; n += gsum(a, "edge", "strike", t, gx).n + gsum(a, "dmg", "strike", t, gx).n; }
    if (a.kind === "mob" && a.bodies >= 3) n += Math.floor(a.bodies / 3);
    if (r && r.crit) n += a.T;
    if (o.declared || (w > 0 && w >= a.F && !S(a, "Pacified"))) n += a.T;
    n -= o.ignoreArmor || metalOn(a, t) ? 0 : Math.max(0, armorOf(t) - (o.pierce || 0) - (a.pierce || 0));
    if (S(a, "Weakened")) n = Math.floor(n / 2);
    if (S(t, "Vulnerable")) n += 2;
    if (o.mult >= 2) n *= o.mult;
    if (o.half || t.kettle || t.halfBy || skinHard(a) || gx && gmatch(a, "halfOut", "strike", t, gx).length) n = Math.ceil(n / 2);
    return a.whole ? 0 : Math.max(0, n);
  }
  function gLeft(t) { return t.HP + (t.vig || 0) + (t.beast ? t.hide : 0); }
  // the chance an attack hits, without leaving any trace of the look
  function gHitP(a, t, kind, o) {
    var sh = Object.assign({}, G.roundShaken || {});
    var p = hitChance(a, t, kind, Object.assign({}, o, { preview: true })).p / 100;
    G.roundShaken = sh;
    return p;
  }
  // the computer's worth of an interrupt, in hit points saved (roughly)
  function gIntWorth(p, c, v, est, t, a) {
    if (c.cost) v -= gIntCost(p, c, a) * 0.7;
    if ((c.once === "fight" || c.uses) && est < gLeft(t) * 0.4) v *= 0.4;
    return v;
  }
  function gIntScorePre(x, a, t, kind, o) {
    var p = x.who, c = x.c, est = kind === "strike" ? gEstDmg(a, t, o.wager || 0, o, null) : kind === "gambit" ? 3 : 1;
    var ph = gHitP(a, t, kind, o), v = 0;
    c.do.forEach(function (e) {
      switch (e.e) {
        case "def": v += est * Math.min(ph, 0.05 * gIntDefN(p, e, a, t)); break;
        case "curse": v += est * Math.min(ph, 0.15); break;
        case "worse": v += est * ph * (1 - ph); break;
        case "miss": case "cancel": v += est * ph; break;
        case "absorb": v += est * ph + a.T * 0.5; break;
        case "redirect": if (gLeft(p) > est * 1.5 && (bloodied(t) || est >= gLeft(t))) v += est * ph * 0.8; break;
        case "press": v += 2; break;
        case "clashFor": v += est * ph + 1; break;
        case "noIntSrc": v += 0.5; break;
        case "stSrc": v += 1; break;
        case "kettle": v += kind === "strike" ? est * ph * 0.5 + 1 : 0; break;
        case "outMiss": v += foldsOut(a, t, kind, foldBands(c)) ? est * ph : est * Math.min(ph, 0.15); break;
        case "move": case "moveTgt": v += band(p, a) === 0 && bloodied(p) ? 1 : 0.3; break;
        case "curseNext": case "disarm": v += 1; break;
        case "hurtSrc": v += e.close && band(p, a) > 0 ? 0 : gv(e.n, p); break;
        case "half": v += est * ph / 2; break;
        case "cut": v += Math.min(est, gv(e.n, p)) * ph; break;
        case "lackey": v += est * ph - 1; break;
        case "clearSelf": v += Object.keys(p.st).some(bad) ? 1.5 : 0; break;
        case "flame": case "flameTgt": v += e.n * 0.5; break;
      }
    });
    if (est >= gLeft(t)) v *= 1.5;
    return gIntWorth(p, c, v, est, t, a);
  }
  function gIntScoreHit(x, a, t, kind, est, o) {
    var p = x.who, c = x.c, v = 0, dies = est >= gLeft(t);
    c.do.forEach(function (e) {
      switch (e.e) {
        case "miss": v += c.chance ? est * (7 - c.chance) / 6 : c.tierCost && kind === "gambit" ? 4 : est; break;
        case "soldier": v += est; break;
        case "skin": var sv = Math.min(est, skinSaves(p, t, o)); if (sv >= 2) v += sv + 1; break; // two points of Armor are worth the Flame
        case "stSrc": case "clearSelf": v += 0.7; break;
        case "reroll": v += est * 0.5; break;
        case "half": v += est / 2; break;
        case "zero": v += est; break;
        case "mount": v += Math.min(est, e.n, p.mount.HP) * (p.mount.HP > e.n ? 1.2 : 0.3); break;
        case "speed": if ((p.speed || 0) < speedCap(p)) v += 0.5; break;
        case "seal": v += Math.min(est, e.n) + (p.seals.held ? 0.5 : 1); break;
        case "cut": v += Math.min(est, Math.max(e.n === "W" ? p.will || 0 : gv(e.n, p), e.orHalf ? est / 2 : 0)); break;
        case "redirect": if (p !== t && gLeft(p) > est && (bloodied(t) || dies)) v += est * 0.8; break;
        case "reflect": v += est * 1.5; break;
        case "move": v += band(p, a) === 0 && bloodied(p) ? 1 : 0.3; break;
        case "conceal": v += 1; break;
        case "pushSrc": v += 0.5; break;
        case "flame": v += e.n; break;
        case "stay1": v += 12; break;
        case "debt": v += a.kind === "mob" || a.T > p.T || a.HP > a.maxHP / 2 ? 3 : 1.5; break;
        case "heal": v += gv(e.n, p); break;
        case "strike": v += 4; break;
        case "selfSt": v -= 1; break;
        case "curseNext": case "disarm": v += 1; break;
        case "hurtSrc": v += e.close && band(p, a) > 0 ? 0 : gv(e.n, p); break;
        case "healTgt": v += gv(e.n, p); break;
        case "startFlame": v += Math.max(0, (p.F0 || 0) - p.F) * 0.5; break;
      }
    });
    if (dies) v *= 1.5;
    return gIntWorth(p, c, v, est, t, a);
  }
  // the best a character could still do once the attack has hit (so the AI
  // can hold its interrupt for it instead of spending it before the roll)
  function gIntBestHit(p, a, t, kind, o) {
    var est = kind === "strike" ? gEstDmg(a, t, o.wager || 0, o, null) : kind === "gambit" ? 3 : 1;
    var ph = gHitP(a, t, kind, o), best = 0;
    gIntOpts("hit", a, t, kind, o).filter(function (x) { return x.who === p; }).forEach(function (x) { best = Math.max(best, gIntScoreHit(x, a, t, kind, est, o) * ph); });
    return best;
  }

  // ---- Five Elements Internal Technique (styles.md#five-elements-internal-technique)
  // u.seals: {broken: {wood: 1}, held, last, run, whole}. A foe's Strike breaks
  // the seal of its element, for your interrupt; your next attack that hits
  // lets the element go. All five are whole again when a fight starts.
  var CYCLE = ["wood", "fire", "earth", "metal", "water"];
  var SEALS = {
    wood: { name: "Wood", answer: "Answer in Wood", up: "Shelter of the Branches" },
    fire: { name: "Fire", answer: "Answer in Fire", up: "Fire Finds Fuel" },
    earth: { name: "Earth", answer: "Answer in Earth", up: "The Mountain Leans" },
    metal: { name: "Metal", answer: "Answer in Metal", up: "Filed to an Edge" },
    water: { name: "Water", answer: "Answer in Water", up: "Water Takes Any Shape" }
  };
  function sealAfter(e) { return CYCLE[(CYCLE.indexOf(e) + 1) % 5]; }
  // the elements a foe's attack could be, from the Attacks line of its stat
  // block ("Sterilizing light (no tag); at Close, a lance (Bladed)")
  function elementsOf(a, t) {
    var close = band(a, t) === 0, ways = (a.side === "foe" ? foeAttacks(a.key).text : "").split("; ").filter(Boolean);
    var here = ways.filter(function (w) { return close ? /^at Close/i.test(w) : /^past Close/i.test(w); });
    ways = here.length ? here : ways.filter(function (w) { return !(close ? /^past Close/i : /^at Close/i).test(w); });
    if (!ways.length) ways = ["(" + (a.atags || []).join(", ") + ")"];
    var out = {};
    ways.forEach(function (w) {
      if (/Bladed|Gun/.test(w)) out.metal = 1;
      if (/Unarmed|Bow|staff|staves|cane|poison/i.test(w)) out.wood = 1;
      if (/Smashing|\bstones?\b/i.test(w)) out.earth = 1;
      if (/\b(fire|fiery|flam\w*|everflame|molten|lightning|light)\b/i.test(w)) out.fire = 1;
    });
    var list = CYCLE.filter(function (e) { return out[e]; });
    return list.length ? list : ["water"];
  }
  // the element the cycle feeds next, if that seal is whole
  function sealFed(p) { var s = p.seals, e = s && s.last && p.has["Each Feeds the Next"] ? sealAfter(s.last) : ""; return e && !s.broken[e] ? e : ""; }
  // the seals this foe's hit could break, the best one first
  function sealChoices(p, a) {
    if (!p.seals) return [];
    var fed = sealFed(p), can = elementsOf(a, p).filter(function (e) { return !p.seals.broken[e] && e !== fed; });
    can.sort(function (x, y) { return (p.has[SEALS[y].answer] ? 1 : 0) - (p.has[SEALS[x].answer] ? 1 : 0); });
    return fed ? [fed].concat(can) : can;
  }
  async function sealPick(p, a) {
    var can = sealChoices(p, a), e = can[0];
    if (can.length > 1 && p.ctrl === "me" && asks()) e = await askModal(p, "Which seal?", nm(a) + "'s hit can break more than one seal. You hold the element that breaks.", can.map(function (x) { return { label: SEALS[x].name + (x === sealFed(p) ? " (fed by the cycle: +1 Flame)" : ""), text: p.has[SEALS[x].answer] ? "You know " + SEALS[x].answer + "." : "You don't know its answer yet.", v: x }; })) || e;
    if (e) breakSeal(p, e);
  }
  function breakSeal(p, e, self) {
    var s = p.seals, next = !!s.last && e === sealAfter(s.last), feeds = next && !!p.has["Each Feeds the Next"];
    s.run = next ? s.run + 1 : 1;
    s.broken[e] = 1; s.held = s.last = e;
    log("pc", nm(p) + (self ? " breaks their own seal of " : "'s seal of ") + "<b>" + SEALS[e].name + "</b>" + (self ? "" : " breaks") + ", and they hold it.");
    if (feeds && !self) { addFlame(p, 1); log("pc", nm(p) + " gains 1 Flame (Each Feeds the Next)."); }
    if (s.run >= 5 && p.has["Five Breaths, One Body"]) { s.whole = true; s.run = 0; log("pc", "All five, in order: " + nm(p) + "'s next hit can land every answer at once (Five Breaths, One Body, at Halo 6)."); }
  }
  function metalOn(a, t) { return !!a.metalOn && a.metalOn.id === t.id && a.metalOn.no === G.turnNo; }
  // an attack has hit: the held element goes. Returns the answers to land once the blow is done, or null
  function sealGo(a, t) {
    var s = a.seals; if (!s || a.side === t.side) return null;
    var all = s.whole && a.halo >= 6;
    if (!s.held && !all) return null;
    var list = (all ? CYCLE : [s.held]).filter(function (e) { return a.has[SEALS[e].answer]; });
    if (all) { s.whole = false; s.broken = {}; log("pc", nm(a) + " breathes out five times at once (<b>Five Breaths, One Body</b>). All five seals mend."); }
    else log("pc", nm(a) + " lets " + SEALS[s.held].name + " go" + (list.length ? "." : ", with no answer to land."));
    s.held = "";
    if (list.indexOf("metal") >= 0) a.metalOn = { id: t.id, no: G.turnNo };
    return list.length ? list : null;
  }
  async function sealAnswer(a, t, list) {
    var mine = G.turn && G.turn.u === a, ask = a.ctrl === "me" && asks();
    var up = function (e) { return !!a.has[SEALS[e].up]; }, why = function (e) { return " (" + SEALS[e].answer + ")."; };
    var near = enemies(a).filter(function (f) { return f !== t && band(f, t) === 0; }); // before anyone is pushed
    if (list.indexOf("wood") >= 0) {
      var pal = up("wood") && allies(a).filter(function (x) { return !x.crew && band(x, a) === 0; }).sort(function (x, y) { return x.HP + x.vig - y.HP - y.vig; })[0];
      [a].concat(pal ? [pal] : []).forEach(function (x) { x.vig = Math.max(x.vig, Math.min(x.vigmax || a.T, x.vig + given(x, a, a.T))); log("pc", nm(x) + " has " + x.vig + " vigor" + why("wood")); });
    }
    if (list.indexOf("fire") >= 0) [t].concat(up("fire") ? near : []).forEach(function (f) { if (alive(f)) { log("pc", nm(f) + " burns" + why("fire")); damage(f, 2, a); } });
    if (list.indexOf("metal") >= 0 && up("metal") && alive(t)) { t.pressHits += 1; log("pc", nm(t) + "'s Guard is now " + guardOf(t, a) + " (Filed to an Edge)."); }
    if (list.indexOf("earth") >= 0 && alive(t)) {
      // the computer pushes when that won't cost it its own next blow
      var push = band(a, t) > 0 || !mine || T().struck;
      if (gpushImmune(t, a)) push = false;
      else if (ask) push = await askModal(a, "Answer in Earth", "Push " + nm(t) + " one band?", [{ label: "Push", v: true }, { label: "Leave it there", v: false }]);
      if (push) await gPush(t, a, 1);
      if (up("earth") && alive(t)) { setStatus(t, "Prone", 1, a); if (S(t, "Prone")) log("pc", nm(t) + " is Prone (The Mountain Leans)."); }
    }
    if (list.indexOf("water") >= 0) {
      if (mine) { T().extraMove = (T().extraMove || 0) + 1; log("pc", nm(a) + " can move one band now, ignoring Withdraw" + why("water")); }
      var st = up("water") && Object.keys(a.st).filter(bad)[0];
      if (st) { clearStatus(a, st); log("pc", nm(a) + " is no longer " + st + " (Water Takes Any Shape)."); }
    }
    var next = sealFed(a);
    if (next && a.F >= 1 && !a.roundFlags.fedSeal && alive(a) && !G.over) {
      var go = !mine || T().struck || !alive(t) || a.F - 1 >= Math.max(1, guardOf(t, a));
      if (ask) go = await askModal(a, "Each Feeds the Next", SEALS[next].name + " is fed. Spend 1 Flame to break its seal yourself and hold it?" + (a.has[SEALS[next].answer] ? "" : " You don't know its answer yet."), [{ label: "Break it (1 Flame)", v: true }, { label: "Not now", v: false }]);
      if (go) { a.roundFlags.fedSeal = true; a.F -= 1; gainHalo(a); breakSeal(a, next, true); }
    }
  }

  // before the roll: apply the chosen interrupt to the reaction result `out`
  async function gIntPre(ch, a, t, kind, o, out) {
    var p = ch.who, c = ch.c;
    gIntSpend(p, c, G.turn && G.turn.u.side !== p.side ? G.turn.u : null);
    log("pc", nm(p) + " answers with <b>" + esc(c.src) + "</b>.");
    if (c.goto !== undefined && band(p, t) > 0) { setCell(p, t.pos); log("pc", nm(p) + " is at " + nm(t) + "'s side."); }
    if (c.zeroOnce && !p.gonce["zo:" + c.src]) { p.gonce["zo:" + c.src] = true; out.zero = c.src; }
    if (c.missOnce && !p.gonce["mo:" + c.src]) { p.gonce["mo:" + c.src] = true; out.miss = true; log("pc", "The attack misses outright (once a fight)."); }
    for (var i = 0; i < c.do.length; i++) {
      var x = c.do[i];
      switch (x.e) {
        case "half": out.half = true; break;
        case "cut": out.cut = (out.cut || 0) + (x.n === "W" ? spendWill(p) : gv(x.n, p)); out.cutWhy = c.src; break;
        case "lackey":
          var crw = byId(p.crewId), tough = c.tough ? d(6) : 0;
          out.cancel = true;
          if (tough >= (c.tough || 9)) log("pc", "A lackey takes the blow for " + nm(t) + " and is still standing (d6: " + tough + ").");
          else { log("pc", "A lackey steps in front of " + nm(t) + " and goes down."); damage(crw, 1, a, { oneBody: true }); }
          if (o.wager) { var lwm = Math.min(a.F, o.wager); a.F -= lwm; out.lostWager = true; log("pc", nm(a) + "'s wager of " + lwm + " Flame is spent on the wrong body."); }
          break;
        case "def":
          var dn = gIntDefN(p, x, a, t);
          if (gIntDefWill(x, a, t)) p.will = 1;
          out.defBonus += dn; log("pc", nm(t) + " gets +" + dn + " Defense against this attack.");
          break;
        case "curse": out.curse = (out.curse || 0) + 1; out.curseWhy = (out.curseWhy ? out.curseWhy + ", " : "") + c.src; break;
        case "worse": out.worse = c.src; break;
        case "miss": out.miss = true; log("pc", "The attack misses (" + esc(c.src) + ")."); break;
        case "cancel":
          out.cancel = true;
          if (x.lose && kind === "strike" && o.wager) { var lw = Math.min(a.F, o.wager); a.F -= lw; out.lostWager = true; log("pc", nm(a) + "'s Strike is cancelled, and it loses the " + lw + " Flame it wagered."); }
          break;
        case "absorb": out.cancel = true; a.swallowed = true; swallow(p, c, a, o.wager || 0); break;
        case "redirect": out.t = p; log("pc", nm(p) + " steps in to take it instead of " + nm(t) + "."); break;
        case "clashFor":
          await clash(a, p, o.wager || 0, clamp(clashBid(a, p, overbearMax(a, o.wager || 0), p.F), 1, p.F), Object.assign({}, o, { landOn: t }));
          out.clashDone = true; break;
        case "moveTgt": foldAway(t, x.n || 1, a); log("pc", nm(t) + " is folded " + (x.n > 1 ? "two bands" : "one band") + " away."); break;
        case "outMiss": foldedOut(a, t, kind, out, c.src); break;
        case "move":
          moveAway(p, a, x.n || 1, true);
          if (p === t && band(a, p) > reachOf(a, kind === "press" ? "press" : "strike")) { out.miss = true; log("info", nm(a) + " can't reach " + nm(p) + " there: the attack misses."); }
          break;
        case "stSrc": gIntSt(a, x.st, p, c); break;
        case "noIntSrc": a.intReady = false; log("pc", nm(a) + " loses its interrupt."); break;
        case "kettle": p.kettle = c.src; out.after.push(function () { p.kettle = null; }); log("pc", nm(p) + " takes half damage if this hits."); break;
        case "flame": addFlame(p, x.n); break;
        case "press":
          var pr = await press(p, a, { label: c.src, noReact: true });
          if (pr && pr.hit && c.onHit) c.onHit.forEach(function (e) { if (e.e === "curse") { out.curse = (out.curse || 0) + 1; out.curseWhy = c.src; } else if (e.e === "stSrc") gIntSt(a, e.st, p, c); });
          if (!alive(a) || !alive(p) && out.t === p) out.cancel = true;
          break;
        case "after":
          out.after.push(x.what === "moveTgt"
            ? function () { if (alive(t)) { var fc = awayCell(t, a); if (fc) { setCell(t, fc.c); log("pc", nm(t) + " is moved one band away (" + esc(c.src) + ")."); } } }
            : function () { if (alive(a)) moveAway(a, p, 1, true, true); });
          break;
        default: await gIntAlso(p, c, x, a, t, out.after);
      }
    }
    if (c.miss) out.onMiss.push(function () { gIntMissFx(p, c, a, kind === "strike" ? (o.wager || 0) + a.edge : 0); });
  }
  // Fold Away: how far it takes them, where they would land, and whether the attacker still reaches them there
  function foldBands(c) { return c.do.reduce(function (n, x) { return x.e === "moveTgt" ? x.n || 1 : n; }, 1); }
  function foldTo(t, a, n) {
    var ghost = Object.assign({}, t);
    for (var i = 0; i < n; i++) { var c = awayCell(ghost, a); if (!c) break; ghost.pos = c.c; }
    return ghost.pos;
  }
  function foldsOut(a, t, kind, n) { return dist(foldTo(t, a, n), a.pos) > reachOf(a, kind === "press" ? "press" : "strike"); }
  function foldAway(t, n, a) { var z = foldTo(t, a, n); if (t.heldBy) releaseHold(t); if (z !== t.pos) setCell(t, z); }
  function foldedOut(a, t, kind, out, why) {
    if (band(a, t) > reachOf(a, kind === "press" ? "press" : "strike")) { out.miss = true; log("pc", nm(a) + " can't reach " + nm(t) + " there: the attack misses (" + esc(why) + ")."); return; }
    out.curse = (out.curse || 0) + 1; out.curseWhy = (out.curseWhy ? out.curseWhy + ", " : "") + why;
    log("pc", nm(a) + " still reaches " + nm(t) + ": the attack takes a curse (" + esc(why) + ").");
  }
  // Shout Down: a clash of wills against a foe's Signature. The foe puts all its Flame
  // behind it; matching its total is enough to cancel (a stand-off), beating it wins.
  function shoutBid(p, c, f) {
    if (c.noClash && f.T < p.T) return { free: true, flame: 0 };
    return { flame: Math.max(0, f.F + f.T - p.T - (p.will || 0)) };
  }
  async function shoutDown(f, sg) {
    var t = sideOf("pc").filter(function (p) { return !p.crew; })[0];
    var opts = t ? gIntOpts("signature", f, t, "signature", {}).filter(function (x) { return shoutBid(x.who, x.c, f).flame <= x.who.F; }) : [];
    var pick = await gIntChoose(opts, "Shout it down?", nm(f) + " uses its Signature, <b>" + esc(sg.name) + "</b>: " + esc(sg.text), function () { return sg.name === "Quits" ? 0 : 5; });
    if (!pick) return false;
    var p = pick.who, c = pick.c, bid = shoutBid(p, c, f);
    gIntSpend(p, c, f);
    if (bid.free) { log("pc", nm(p) + " shouts it down: " + nm(f) + "'s Signature is cancelled, without a clash (" + esc(c.src) + ")."); return true; }
    var w = Math.min(p.F, bid.flame + (c.gain && f.F ? 1 : 0)), foeW = f.F, their = f.F + f.T;
    p.wordNow = true;
    var die = spendWill(p); p.wordNow = false;
    var mine = w + p.T + die + (gflag2(p, "clashBoon") ? Math.max(0, boonDie(gsum(p, "clashBoon", null, null, {}).n).v) : 0);
    p.F -= w; if (w) gainHalo(p);
    f.F = 0;
    log("roll", "<b>Clash of wills.</b> " + nm(p) + " " + mine + " against " + nm(f) + " " + their + ": the Signature is cancelled (" + esc(c.src) + ").");
    if (mine > their) { gtrig(p, "clashWin", f, {}); if (c.gain && foeW) { addFlame(p, foeW); log("pc", nm(p) + " takes the " + foeW + " Flame it spent (" + esc(c.src) + ")."); } }
    return true;
  }
  // what an upgrade adds to an interrupt, whichever moment it answers
  async function gIntAlso(p, c, x, a, t, after) {
    switch (x.e) {
      case "shadePress": if (alive(a)) { log("pc", nm(p) + "'s shade stays behind and Presses " + nm(a) + "."); await press(p, a, { label: "The Shade Cuts", noReact: true }); } break;
      case "debt":
        if (!alive(a) || !(t.debt > 0)) break;
        t.debt--; (a.owes = a.owes || {}).other = (a.owes.other || 0) + 1;
        gHold(p, a, [{ x: "curseSelf", n: 1, on: "attack" }], "fight", c.src);
        log("pc", "1 of " + nm(t) + "'s Debt is " + nm(a) + "'s now (" + nm(t) + " has " + t.debt + " left): it takes a curse on attacks until the end of the fight (" + esc(c.src) + ")."); break;
      case "curseNext": if (alive(a)) { a.nextCurse = (a.nextCurse || 0) + 1; log("pc", nm(a) + " takes a curse on its next attack (" + esc(c.src) + ")."); } break;
      case "hurtSrc": if (alive(a) && !(x.close && band(p, a) > 0)) { log("pc", nm(a) + " is hurt by " + esc(c.src) + "."); damage(a, gv(x.n, p), p); } break;
      case "vertSrc": giveVertigo(p, a, x.n, c.src); break;
      case "drift": addDrift(p, x.n, c.src); break;
      case "vertHit":
        var wo = enemies(p).filter(function (f) { return f !== a && band(f, a) === 0; }).sort(function (x1, x2) { return gLeft(x1) - gLeft(x2); })[0] || a;
        if (alive(wo)) { log("pc", nm(a) + " swings at where " + nm(p) + " was" + (wo === a ? " and hurts itself" : " and hits " + nm(wo)) + " (" + esc(c.src) + ")."); damage(wo, gv(x.n, p), p); } break;
      case "disarm": if (alive(a)) disarm(a, p); break;
      case "flame": addFlame(p, x.n); log("pc", nm(p) + " gains " + x.n + " Flame (" + esc(c.src) + ")."); break;
      case "boonVs": if (alive(a)) { p.gboon = { id: a.id, only: "", kind: x.kind || "", why: "after " + c.src }; log("pc", nm(p) + "'s next " + (x.kind === "strike" ? "Strike" : "attack") + " against " + nm(a) + " gets +1 boon (" + esc(c.src) + ")."); } break;
      case "startFlame": if (p.F < (p.F0 || 0)) { p.F = p.F0; log("pc", nm(p) + "'s Flame is back to " + p.F + " (" + esc(c.src) + ")."); } break;
      case "vigor2": if ((p.gonce["i:" + c.src] || 0) >= 2) { var vg = gv(x.n, p); p.vig = Math.max(p.vig, Math.min(p.vigmax || vg, p.vig + vg)); log("pc", nm(p) + " gains " + vg + " vigor (" + esc(c.src) + ")."); } break;
      case "clearSelf": var cs = Object.keys(p.st).filter(bad)[0]; if (cs) { clearStatus(p, cs); log("pc", nm(p) + " shakes off " + cs + " (" + esc(c.src) + ")."); } break;
      case "flameTgt": addFlame(t, x.n); log("pc", nm(t) + " gains " + x.n + " Flame (" + esc(c.src) + ")."); break;
      case "haloWager": var hw = (G.turn && G.turn.lastW) || 0; addHalo(p, hw); log("pc", nm(p) + " gains " + hw + " Halo (" + esc(c.src) + ")."); break;
      case "drainSrc": if (alive(a)) { var ds = Math.min(a.F, x.n); a.F -= ds; log("pc", nm(a) + " loses " + ds + " Flame (" + esc(c.src) + ")."); } break;
      case "stSrc": after.push(function () { gIntSt(a, x.st, p, c); }); break;
      case "pushSrc": if (alive(a)) moveAway(a, p, x.n || 1, true, true); break;
      case "healTgt": after.push(function () { if (alive(t)) { var n = given(t, p, palmHalf(p, gv(x.n, p))); t.HP = Math.min(t.maxHP, t.HP + n); log("pc", nm(t) + " regains " + n + " HP (" + esc(c.src) + ")."); palmGift(p, t, "hp"); } }); break;
    }
  }
  // ---- Diamond Soul, the gem skin (styles.md#the-gem-skin)
  // Gem Skin is a stance: its Form is on (u.form) or put away (u.formOff).
  // x.lent: a skin someone lent x: {by, hard, n (which came first), round (One Stone's, until by's next turn)}.
  // u.ward: Nothing Gets Past. u.whole: The Worldstone Whole.
  function gemSet(u, on) {
    if (on === (u.form === "Gem Skin")) return;
    if (on) { u.form = "Gem Skin"; u.formOff = null; } else { u.formOff = u.form; u.form = null; }
    log("pc", nm(u) + (on ? " turns to gem: +3 Armor, and Strikes deal half damage (Gem Skin)." : " lets the gem skin go."));
  }
  function beforeAttack() { return T().struck || T().pressed ? "only before you attack" : ""; }

  // Sorcery is anything made with the Art, black flame, or magical fire or light. A foe's plain
  // Strike is sorcery when the way it attacks has no weapon in it ("Breath of fire (no tag)");
  // these are the moves that are, whatever their maker fights with. "fire" stands for the ones with no name.
  var SPELLS = ["fire", "Black Magic", "Contract Spoken", "Diamond Word", "Fireball of Demiurgic Power", "Flying Blades", "Fragment of the Key", "Lord Androsphinx", "PERISH", "Petals", "The Night Curse"];
  function isSorcery(a, kind, o) {
    if (!a || a.side !== "foe" || kind === "press") return false;
    if (SPELLS.indexOf((o && (o.move || o.label)) || "") >= 0) return true;
    return kind === "strike" && foeAttacks(a.key).text.split("; ").some(function (w) { return /\(no tag\)/.test(w) && /\b(the Art|magic|fire|fiery|everflame|molten|light)\b/i.test(w); });
  }
  // Armor the gem skin of p adds to t against this blow
  function skinSaves(p, t, o) {
    var left = function (x) { return gtag(x, "adamant") ? armorOf(x) : o && o.ignoreArmor ? 0 : Math.max(0, armorOf(x) - ((o && o.pierce) || 0)); };
    return Math.max(0, left(p) - left(t));
  }
  // Shatter the Blade
  function chipBlade(p, a) {
    var c = gtagRec(p, "chip");
    if (!c || !alive(a) || !(a.atags || []).length || !armed(a) || isSorcery(a, "strike", {})) return;
    onceUse(p, c); log("pc", "The weapon chips on the stone (Shatter the Blade)."); disarm(a, p);
  }
  // Send It Back
  function sendBack(p, a) {
    var c = gtagRec(p, "sendBack");
    if (!c || !alive(a)) return;
    onceUse(p, c); log("pc", "It breaks back over " + nm(a) + " (Send It Back)."); damage(a, 2 * p.T, p);
  }
  // Nothing Gets Past, for whoever holds it and allies within Short
  function warded(x) { return x.side === "pc" && sideOf("pc").some(function (p) { return p.ward && alive(p) && band(p, x) <= 1; }); }
  // Turn the Word against an Area: one person, or with Wide Wall everyone in reach
  function turnOpts(f, list, what) {
    var out = [], o = { move: what };
    if (!isSorcery(f, "strike", o)) return out;
    sideOf("pc").forEach(function (p) {
      (p.gints || []).forEach(function (c) {
        if (!c.tierCost || !gIntUsable(p, c, f) || !gIntFits(p, c, f, p, "strike", o)) return;
        var safe = list.filter(function (x) { return x === p || x.side === "pc" && !x.crew && band(x, p) <= c.r; });
        if (!safe.length) return;
        (gtag(p, "wideWall") ? [safe] : safe.map(function (x) { return [x]; })).forEach(function (who) {
          out.push({ id: "gint", who: p, c: c, safe: who, label: c.src + " (" + p.name + "): it does nothing to " + who.map(function (x) { return x === p ? "you" : x.name; }).join(", ") + " (" + gIntCost(p, c, f) + " Flame)", text: c.text || "" });
        });
      });
    });
    return out;
  }
  function turnWorth(q, f, w) { return q.safe.reduce(function (n, x) { return n + (w ? 0.6 * Math.max(0, w + f.edge - areaArmor(x)) : 1.5); }, 0) - gIntCost(q.who, q.c, f) * 0.7; }
  function turnArea(q, f, list) {
    gIntSpend(q.who, q.c, f, f);
    log("pc", nm(q.who) + " answers with <b>" + esc(q.c.src) + "</b>: the sorcery does nothing to " + q.safe.map(nm).join(", ") + ".");
    sendBack(q.who, f);
    return list.filter(function (x) { return q.safe.indexOf(x) < 0; });
  }
  // The Worldstone Whole: what's left of n damage from a foe
  function wholeStone(t, n, src) {
    if (sideOf("pc").some(function (p) { return p.whole && alive(p) && src.T < p.T && band(p, t) <= 1; })) { log("pc", nm(src) + " can't hurt " + nm(t) + " (The Worldstone Whole)."); return 0; }
    return t.whole ? Math.ceil(n / 2) : n;
  }

  // lending the skin
  function skinHard(x) { return !!(x.lent && x.lent.hard); }
  function lentOut(u) { return G.units.filter(function (x) { return x.lent && x.lent.by === u.id && !x.lent.round; }); }
  function lendReach(u) { return u.has["Longer Vein"] ? 1 : 0; }
  // allies in reach with no gem skin yet, their own or someone else's
  function canWear(u, r) { return allies(u).filter(function (x) { return !x.crew && band(x, u) <= r && !x.lent && x.form !== "Gem Skin" && x.formOff !== "Gem Skin"; }); }
  function endLoan(x, why) { x.lent = null; log("pc", nm(x) + " has no lent gem skin any more: " + why + "."); }
  function wearSkin(u, x, round) { G.loans = (G.loans || 0) + 1; x.lent = { by: u.id, hard: true, n: G.loans, round: round }; }
  async function lendSkin(u, x) {
    if (canWear(u, lendReach(u)).indexOf(x) < 0) { log("info", (x ? nm(x) : "No one") + " can wear it."); return; }
    // only someone willing: a player's hero is asked before the computer lends to them
    if (x.ctrl === "me" && u.ctrl !== "me" && asks() && !await askModal(x, "Lend the Skin", nm(u) + " offers you a gem skin: +3 Armor, but your Strikes deal half damage. You can harden or let go for free, once on each of your turns, before you attack.", [{ label: "Take it", v: true }, { label: "No, thank you", v: false }])) {
      (u.refused = u.refused || {})[x.id] = 1; u.F += gCost(u, "Lend the Skin");
      log("pc", nm(x) + " would rather go without."); return;
    }
    var old = lentOut(u).sort(function (a, b) { return a.lent.n - b.lent.n; });
    if (old.length >= (u.has["Two at Once"] ? 2 : 1)) endLoan(old[0], nm(u) + " lends it to someone else");
    wearSkin(u, x, false);
    log("pc", nm(u) + " lays a hand on " + nm(x) + ", and the gem spreads: +3 Armor, and Strikes deal half damage, until the fight ends (Lend the Skin).");
  }
  function oneStone(u) {
    var who = canWear(u, 1);
    who.forEach(function (x) { wearSkin(u, x, true); });
    log("pc", nm(u) + " and " + who.map(nm).join(", ") + " are one stone: +3 Armor, and Strikes deal half damage, until " + nm(u) + "'s next turn (One Stone).");
  }
  // the computer: hard, unless letting go drops a foe that a half-strength Strike wouldn't.
  // Someone in a lent skin who isn't badly hurt lets go to Strike.
  async function aiGem(u, t) {
    var now = u.form || u.formOff, can = u.F >= Math.max(1, guardOf(t, u)) && band(u, t) <= Math.max(reachOf(u), 1), full = can ? gEstDmg(u, t, u.F, {}, null) * (skinHard(u) || u.form === "Gem Skin" ? 2 : 1) : 0;
    var drops = t.kind !== "mob" && full >= gLeft(t) && Math.ceil(full / 2) < gLeft(t);
    if (now === "Gem Skin" && drops === (u.form === now)) await aiDo(u, "Gem form", t);
    if (u.lent && (drops || can && u.HP > u.maxHP * 0.3) === u.lent.hard) await aiDo(u, "Lent skin", t);
    if (u.form !== "Gem Skin" || (u.gacts || []).indexOf("Lend the Skin") < 0 || lentOut(u).length >= (u.has["Two at Once"] ? 2 : 1)) return;
    var pal = canWear(u, lendReach(u)).filter(function (x) { return armorOf(x) < 2 && !(u.refused || {})[x.id]; }).sort(function (a, b) { return a.HP / a.maxHP - b.HP / b.maxHP; })[0];
    if (pal) await aiDo(u, ownId("Lend the Skin"), t, { ally: pal.id });
  }
  // statuses an interrupt puts on someone (only the ones that stick are named)
  function gIntSt(u, st, by, c) {
    if (!alive(u)) return;
    st.forEach(function (s) { setStatus(u, s, 1, by); });
    var on = st.filter(function (s) { return S(u, s); });
    if (on.length) log("pc", nm(u) + " is " + on.join(" and ") + " (" + esc(c.src) + ").");
  }
  // what happens when an attack answered this way misses
  function gIntMissFx(p, c, a, dmg) {
    (c.miss || []).forEach(function (x) {
      if (x.e === "flame") { addFlame(p, x.n); log("pc", nm(p) + " gains " + x.n + " Flame (" + esc(c.src) + ")."); }
      else if (x.e === "noAtk") { a.noAtkOn = { id: p.id, no: G.turnNo || 0 }; log("pc", nm(a) + " can't attack " + nm(p) + " on its next turn (" + esc(c.src) + ")."); }
      else if (x.e === "reflectHalf") { if (alive(a) && dmg) { log("pc", "The blow turns back on " + nm(a) + " (" + esc(c.src) + ")."); damage(a, Math.max(0, Math.ceil((dmg - armorOf(a)) / 2)), p); } }
      else if (x.e === "move") moveAway(p, a, x.n || 1, true);
      else if (x.e === "drainSrc" && alive(a)) { var n = Math.min(a.F, x.n); a.F -= n; log("pc", nm(a) + " loses " + n + " Flame (" + esc(c.src) + ")."); }
      else if (x.e === "stSrc" && alive(a)) gIntSt(a, x.st, p, c);
      else if (x.e === "hammer" && alive(a)) { p.gdecl = { id: a.id, why: "Then the Hammer" }; log("pc", nm(p) + "'s next Strike against " + nm(a) + " counts as Declared (Then the Hammer)."); }
    });
  }

  // after the roll, before the damage: interrupts that answer a hit.
  // Returns {t, miss, half, zero, cut, r, after}; r is a new roll after a reroll.
  async function gIntHit(a, t, kind, o, r, w, ro) {
    var hx = { t: t, r: r, after: [], cut: 0 };
    // Edge Sense, mastered: an edged weapon may simply not touch you
    var dg = t.gp && t.gp.length && gmatch(t, "dodge", null, a, {})[0];
    if (dg) { var dd = d(6); onceUse(t, dg); var dn = dg.decl && o.declared ? dg.decl : dg.n; log("roll", nm(t) + " rolls a d6 for " + esc(dg.src) + ": " + dd + (dd >= dn ? ", <b>it never touches them</b>." : ".")); if (dd >= dn) { hx.miss = true; return hx; } }
    if (G.turn) G.turn.lastW = w || 0;
    if (!sideOf(t.side).some(function (p) { return p.gints && p.gints.length; })) return hx;
    var est = kind === "strike" ? gEstDmg(a, t, w, o, r) : 0;
    var opts = gIntOpts("hit", a, t, kind, o);
    if (kind === "strike" && est >= gLeft(t)) opts = opts.concat(gIntOpts("defeat", a, t, kind, o));
    else if (kind === "strike" && !bloodied(t) && t.HP - Math.max(0, est - (t.vig || 0)) <= Math.floor(t.maxHP / 2)) opts = opts.concat(gIntOpts("bloodied", a, t, kind, o));
    // a Press or gambit deals no damage: only what turns it aside or moves you counts
    if (kind !== "strike") opts = opts.filter(function (x) { return x.c.do.some(function (e) { return ["miss", "reroll", "redirect", "reflect", "move", "conceal", "pushSrc", "debt"].indexOf(e.e) >= 0; }); });
    if (!opts.length) return hx;
    var desc = nm(a) + " hits " + nm(t) + (kind === "strike" ? ": about <b>" + est + "</b> damage" + (est >= gLeft(t) ? ", enough to drop them" : "") + "." : " with a " + (kind === "press" ? "Press" : "gambit") + ".");
    var ch = await gIntChoose(opts, "Reaction", desc, function (x) { return gIntScoreHit(x, a, t, kind, est, o); });
    if (!ch) return hx;
    var p = ch.who, c = ch.c;
    gIntSpend(p, c, G.turn && G.turn.u.side !== p.side ? G.turn.u : null, a);
    log("pc", nm(p) + " answers with <b>" + esc(c.src) + "</b>.");
    if (c.missOnce && !p.gonce["mo:" + c.src]) { p.gonce["mo:" + c.src] = true; hx.miss = true; log("pc", "The attack misses outright (once a fight)."); }
    if (c.zeroOnce && !p.gonce["zo:" + c.src]) { p.gonce["zo:" + c.src] = true; hx.zero = c.src; }
    for (var i = 0; i < c.do.length; i++) {
      var x = c.do[i];
      switch (x.e) {
        case "soldier":
          var sol = soldiersOf(p)[0];
          if (sol) { hx.zero = "a paper soldier takes the hit"; sol.bodies--; log("pc", "One of " + nm(p) + "'s paper soldiers takes the whole hit and is destroyed."); if (sol.bodies <= 0) defeat(sol, a); }
          break;
        case "skin":
          hx.skin = p;
          log("pc", nm(p) + " throws the gem skin over " + nm(t) + ": the blow meets Armor " + armorOf(p) + ".");
          chipBlade(p, a);
          break;
        case "miss":
          if (c.tierCost) { hx.miss = true; log("pc", "The sorcery breaks on " + nm(p) + "'s hardness, and does nothing to " + nm(t) + "."); sendBack(p, a); }
          else if (c.chance) {
            var dr = d(6);
            log("roll", nm(p) + " rolls a d6 for " + esc(c.src) + ": " + dr + (dr >= c.chance ? ", <b>a miss</b>." : ", no luck."));
            if (dr >= c.chance) hx.miss = true;
          } else { hx.miss = true; log("pc", "The hit becomes a miss."); }
          break;
        case "reroll":
          var r2 = rollAttack(a, hx.t, kind, ro || o);
          log("roll", nm(a) + " must roll again and keep the lower: " + r2.txt + ".");
          if (r2.total < hx.r.total) { hx.r = r2; if (!r2.hit) { hx.miss = true; log("info", "It's a miss."); } }
          break;
        case "half": hx.half = c.src; break;
        case "zero": hx.zero = c.src; break;
        case "cut": var cn = x.n === "W" ? p.will || 0 : gv(x.n, p); if (x.n === "W") p.will = 1; hx.cut += cn; hx.cutWhy = c.src; hx.cutHalf = !!x.orHalf; break;
        case "mount": var mn = Math.min(gv(x.n, p), est, p.mount.HP); hx.cut += mn; hx.cutWhy = c.src; mountHurt(p, mn, c.src); break;
        case "speed": if (riding(p)) { addSpeed(p, x.n); log("pc", nm(p) + " gains " + x.n + " Speed (Shared Pulse)."); } break;
        case "seal": hx.cut += x.n; hx.cutWhy = c.src; await sealPick(p, a); break;
        case "redirect": hx.t = p; log("pc", nm(p) + " takes the blow meant for " + nm(t) + "."); break;
        case "reflect": hx.t = a; log("pc", "The blow turns back on " + nm(a) + "."); break;
        case "move": (function (n) { hx.after.push(function () { if (alive(p)) moveAway(p, a, n, true); }); })(x.n || 1); break;
        case "conceal": hx.after.push(function () { if (alive(p)) { p.st.Concealed = { left: 99 }; log("pc", nm(p) + " is Concealed."); } }); break;
        case "pushSrc": (function (n) { hx.after.push(function () { if (alive(a)) moveAway(a, p, n, true, true); }); })(x.n || 1); break;
        case "flame": addFlame(p, x.n); log("pc", nm(p) + " gains " + x.n + " Flame."); break;
        case "stay1": t.hold1 = c.src; break;
        case "heal": (function (n) { hx.after.push(function () { if (alive(p)) { p.HP = Math.min(p.maxHP, p.HP + n); log("pc", nm(p) + " regains " + n + " HP (" + esc(c.src) + ")."); } }); })(gv(x.n, p)); break;
        case "selfSt": (function (st) { hx.after.push(function () { st.forEach(function (s) { setStatus(p, s, 1, p); }); }); })(x.st); break;
        case "strike":
          log("pc", nm(p) + " Strikes first.");
          await strike(p, a, p.F, { label: c.src });
          if (!alive(a)) { hx.miss = true; log("info", nm(a) + " falls before the blow lands."); }
          break;
        default: await gIntAlso(p, c, x, a, t, hx.after);
      }
    }
    // upgrades that pay off when the hit really did become a miss (Stagger Aside)
    if (hx.miss) (c.works || []).forEach(function (x) {
      if (x.e === "flame") { addFlame(p, x.n); log("pc", nm(p) + " gains " + x.n + " Flame as the blow goes wide."); }
      else if (x.e === "boonVs" && alive(a)) { p.gboon = { id: a.id, only: x.only || "", why: "after " + c.src }; log("pc", nm(p) + "'s next " + (x.only || "attack") + " against " + nm(a) + " gets +1 boon."); }
      else if (x.e === "hold" && alive(a) && band(p, a) === 0 && !a.heldBy && !p.holding) { a.heldBy = p.id; p.holding = a.id; a.st.Immobile = { left: 99, src: p.id }; log("pc", nm(p) + " takes hold of " + nm(a) + " as it stumbles past: held."); }
    });
    return hx;
  }
  // a hit that an interrupt turned into a miss, or a miss: interrupts that answer it
  async function gIntMissed(a, t, kind, o, rx) {
    (rx.onMiss || []).forEach(function (f) { f(); });
    var opts = gIntOpts("missed", a, t, kind, o);
    if (!opts.length) return;
    var ch = await gIntChoose(opts, "Reaction", nm(a) + " misses " + nm(t) + ".", function (x) {
      var p = x.who, v = 0;
      x.c.do.forEach(function (e) { if (e.e === "move") v += band(p, a) === 0 ? (bloodied(p) ? 2 : 1) : 0.2; if (e.e === "press" || e.e === "shadePress") v += 2.5; if (e.e === "vertSrc") v += 0.6; if (e.e === "vertHit") v += 2; });
      return v;
    });
    if (!ch) return;
    var p = ch.who, c = ch.c;
    gIntSpend(p, c, G.turn && G.turn.u.side !== p.side ? G.turn.u : null);
    log("pc", nm(p) + " answers with <b>" + esc(c.src) + "</b>.");
    for (var i = 0; i < c.do.length; i++) {
      var x = c.do[i];
      if (x.e === "move") moveAway(p, a, x.n || 1, true);
      else if (x.e === "press" && alive(a)) { var mp = await press(p, a, { label: c.src, noReact: true }); if (mp.hit) (c.onHit || []).forEach(function (e) { if (e.e === "stSrc") gIntSt(a, e.st, p, c); }); }
      else await gIntAlso(p, c, x, a, t, []);
    }
  }
  // a foe moved one step (from zone `from0`): Parting Cut, Run It Down, Pin...
  async function gIntMove(u, from0, leaving, how) {
    if (!alive(u) || u.side !== "foe" || !sideOf("pc").some(function (p) { return p.gints && p.gints.length || p.drawN; })) return;
    // Brace: a foe that has just come to Close is pushed back
    var here = sideOf("pc").filter(function (p) { return p.gints && alive(p) && band(u, p) === 0 && cellBand(from0.c, 0, p) > 0; });
    for (var bi = 0; bi < here.length; bi++) if (await gBraced(u, here[bi])) return;
    if (here.some(function (p) { return blownAside(u, p); })) return;
    var opts = [];
    sideOf("pc").forEach(function (p) {
      (p.gints || []).forEach(function (c) {
        if ((c.on !== "foeLeaves" && c.on !== "foeMove") || !gIntUsable(p, c)) return;
        var before = cellBand(from0.c, 0, p), now = band(u, p);
        if (c.on === "foeLeaves") {
          if (c.prey && (p.quarry !== u.id || !preySeen(p) || !gtag(p, "everyStep") && (how === "teleport" || hardGround(u, p)))) return;
          if ((c.if || []).indexOf("aClose") >= 0) { if (leaving.indexOf(p) < 0 || now === 0 || how === "teleport" || how === "slip") return; }
          else if (now <= before) return;
        } else {
          if (c.tag === "toward" && now >= before) return;
          var aw = (c.if || []).filter(function (k) { return k.indexOf("aWithin:") === 0; })[0];
          if (aw && Math.min(before, now) > +aw.slice(8)) return;
          if (gIntHas(c, "hook") && (canMove(u) || p.F < 0)) return;
          if (gIntHas(c, "stSrc") && (now > reachOf(p) || S(u, "Immobile"))) return;
          if (spendsDraw(p, c) && p.ctrl !== "me") return; // not worth the arrow
        }
        if (gIntHas(c, "strike") && p.F < Math.max(1, guardOf(u, p))) return;
        if (gIntHas(c, "follow") && canMove(p)) return;
        out0(p, c);
      });
      function out0(p, c) { opts.push({ id: "gint", who: p, c: c, label: c.src + " (" + p.name + "): " + gIntSays(p, c, u, u), text: c.text || "" }); }
    });
    if (!opts.length) return;
    var ch = await gIntChoose(opts, "Reaction", nm(u) + " moves " + (cellBand(from0.c, 0, opts[0].who) > band(u, opts[0].who) ? "toward" : "away from") + " " + nm(opts[0].who) + ".", function (x) {
      var p = x.who, v = 0;
      x.c.do.forEach(function (e) {
        if (e.e === "strike") v += 4;
        if (e.e === "follow") v += foesAtClose(p).length || bloodied(p) ? 0 : 2;
        if (e.e === "stop") v += 3;
        if (e.e === "hook") v += 2.5;
        if (e.e === "stSrc") { var near = sideOf("pc").filter(function (h) { return !h.crew; }).some(function (h) { return band(u, h) < cellBand(from0.c, 0, h); }); v += near ? 2.5 : 0.5; }
      });
      return v;
    });
    if (!ch) return;
    var p = ch.who, c = ch.c;
    gIntSpend(p, c, G.turn && G.turn.u.side !== p.side ? G.turn.u : null);
    log("pc", nm(p) + " answers with <b>" + esc(c.src) + "</b>.");
    for (var i = 0; i < c.do.length; i++) {
      var x = c.do[i];
      if (x.e === "strike") {
        var back = u.pos; if (band(p, u) > reachOf(p)) setCell(u, from0.c);
        log("pc", nm(p) + " cuts as " + nm(u) + " leaves.");
        // Parting Cut, trained: up to your Tier more in the wager, for free
        var fw = c.freeW ? gv(c.freeW, p) : 0, cutR = await strike(p, u, p.F, { label: c.src, dmg: fw });
        if (cutR && cutR.hit) (c.onHit || []).forEach(function (e) { if (e.e === "stSrc") gIntSt(u, e.st, p, c); });
        if (alive(u)) setCell(u, back);
      } else if (x.e === "follow") { setCell(p, u.pos); log("pc", nm(p) + " follows " + nm(u) + " to Close."); }
      else if (x.e === "stSrc") gIntSt(u, x.st, p, c);
      else if (x.e === "hook") {
        await gambit(p, u, 0, "Hook", function (q) { setCell(q, from0.c); setStatus(q, "Immobile", 1, p); if (S(q, "Immobile")) log("pc", nm(q) + " is hooked mid-step: the move is cancelled and it's Immobile (" + esc(c.src) + ")."); gtrig(p, "hookHit", q, {}); });
      }
      else if (x.e === "stop") { setCell(u, from0.c); u.st.Immobile = { left: 1, src: p.id }; log("pc", nm(u) + " stops one band short."); }
      else await gIntAlso(p, c, x, u, p, []);
    }
  }
  // Brace: a foe that Rushes you, pushes you or moves to Close is pushed back instead
  async function gBraced(f, t) {
    var opts = [];
    (t.gints || []).forEach(function (c) { if (c.on === "pushed" && gIntUsable(t, c)) opts.push({ id: "gint", who: t, c: c, label: c.src + " (" + t.name + "): " + gIntSays(t, c, f, t), text: c.text || "" }); });
    var ch = await gIntChoose(opts, "Reaction", nm(f) + " comes at " + nm(t) + ".", function () { return 3; });
    if (!ch) return false;
    gIntSpend(t, ch.c, f);
    log("pc", nm(t) + " is braced for it (" + esc(ch.c.src) + ").");
    var after = [];
    for (var i = 0; i < ch.c.do.length; i++) await gIntAlso(t, ch.c, ch.c.do[i], f, t, after);
    after.forEach(function (fn) { fn(); });
    return true;
  }
  // a clash: Break the Answer (Disarms an attacker at Close when you win it) and
  // Turn Back the Parry (a clashed Strike still deals your Tier)
  function gIntClashWon(t, a) {
    (t.gints || []).forEach(function (c) {
      if (!gIntHas(c, "clashWin") || !onceFree(t, c) || !gIntFits(t, c, a, t, "strike", {})) return;
      onceUse(t, c);
      (c.win || []).forEach(function (x) { if (x.e === "stSrc" && alive(a)) gIntSt(a, x.st, t, c); });
    });
  }
  async function gIntClashed(a, t) {
    var opts = [];
    (a.gints || []).forEach(function (c) {
      if (c.on === "clash" && gIntHas(c, "hurtSrc") && gIntUsable(a, c) && alive(t)) opts.push({ id: "gint", who: a, c: c, label: c.src + " (" + a.name + "): " + gIntSays(a, c, a, t), text: c.text || "" });
    });
    var ch = await gIntChoose(opts, "Reaction", nm(t) + " stops " + nm(a) + "'s Strike.", function () { return 3; });
    if (!ch) return;
    gIntSpend(a, ch.c);
    var n = gv(ch.c.do.filter(function (x) { return x.e === "hurtSrc"; })[0].n, a);
    log("pc", nm(a) + "'s blow goes through anyway (" + esc(ch.c.src) + ").");
    damage(t, n, a);
    await settleScars();
  }

  // Overbear: the attacker may answer a clash once with more Flame
  function canOverbear(a) { return !!(a.intReady && !hushed(a) && !S(a, "Sealed") && ((a.def && a.def.overbear) || (a.has && a.has.Overbear))); }
  function overbearMax(a, w) { return canOverbear(a) ? a.F : w; }
  // a clasher's counter-Strike needs its own reach to the attacker
  // Poem of Steel: no interrupts until the swordsman's next turn
  function hushed(f) { return !!f.noIntBy && alive(byId(f.noIntBy)); }
  // and an empty gun has nothing to answer with
  function counterReach(t, a) { return band(t, a) <= reachOf(t, "strike", true) && !gunEmpty(t, a); }
  // a won clash's counter-Strike deals the winning margin + Edge, minus Armor
  function counterDmg(t, a, margin) { var d = margin + t.edge - armorOf(a); if (S(t, "Weakened")) d = Math.floor(d / 2); if (isLight(t)) d = Math.ceil(d / 2); if (S(a, "Vulnerable")) d += 2; return Math.max(0, d); }
  // the clasher's wager: enough to tie (which cancels the Strike) against an attacker total of w + Tier,
  // or one more when it can afford it and the counter-Strike would land and hurt
  function clashBid(a, t, w, F) {
    var tie = Math.max(1, w + a.T - t.T);
    return tie + 1 <= F && counterReach(t, a) && counterDmg(t, a, 1) > 0 ? tie + 1 : tie;
  }
  var TEST = { oldClash: false, turtle: false };
  async function clash(a, t, w, cw, o) {
    G.clashRound = G.round + ":" + t.id;
    var aF = a.F, tF = t.F;
    t.F -= cw; gainHalo(t);
    var at = w + a.T, dt = cw + t.T;
    var gca = a.gp && a.gp.length ? gsum(a, "clash", null, t, { mine: aF, theirs: tF }).n : 0, gct = t.gp && t.gp.length ? gsum(t, "clash", null, a, { clasher: true, mine: tF, theirs: aF }).n : 0;
    if (a.gp && gflag(a, "clashBoon")) gca += Math.max(0, boonDie(gsum(a, "clashBoon", null, null, {}).n).v);
    if (t.gp && gflag(t, "clashBoon")) gct += Math.max(0, boonDie(gsum(t, "clashBoon", null, null, {}).n).v);
    if (gca) { at += gca; log("pc", nm(a) + " adds +" + gca + " to the clash."); }
    if (gct) { dt += gct; log("pc", nm(t) + " adds +" + gct + " to the clash."); }
    // Shared Wager: an ally at Close adds the Flame it takes, up to their Tier
    var short = at <= dt ? { u: a, n: dt - at + 1 } : { u: t, n: at - dt + 1 };
    if (short.u.side === "pc") {
      var lend = allies(short.u).filter(function (p) { return band(p, short.u) === 0 && p.F >= short.n && p.T >= short.n && gtagRec(p, "shareWager"); })[0];
      if (lend) {
        onceUse(lend, gtagRec(lend, "shareWager")); lend.F -= short.n; gainHalo(lend);
        if (short.u === a) at += short.n; else dt += short.n;
        log("pc", nm(lend) + " adds " + short.n + " Flame to " + nm(short.u) + "'s total (Shared Wager).");
      }
    }
    var calm = dt > at && a.side === "pc" && gtagRec(a, "facet");
    if (calm) { onceUse(a, calm); at = dt + 1; log("pc", nm(a) + " simply doesn't lose it (Facet of Calm)."); }
    var old = at === dt ? [a, t].filter(function (x) { return gtag(x, "tieWins"); }) : [];
    if (old.length === 1) { if (old[0] === a) at++; else dt++; log("pc", nm(old[0]) + " wins the tie (Thirty Thousand Years)."); }
    if (dt > at && t.gp) gtrig(t, "clashWin", a, {});
    if (at > dt && a.gp) gtrig(a, "clashWin", t, {});
    if (dt >= at && canOverbear(a) && a.F - w >= dt - at + 1 && await gmMay(a, "Overbear", nm(t) + " " + (dt > at ? "is winning" : "has tied") + " the clash, " + dt + " to " + at + ".", "Overbear: " + (dt - at + 1) + " more Flame", a.name + " wins the clash and the Strike lands.")) {
      var more = dt - at + 1;
      if (gtag(a, "overbearFree") && a.roundFlags && !a.roundFlags.overbear) a.roundFlags.overbear = true; else a.intReady = false;
      w += more; at += more;
      log("roll", nm(a) + " <b>Overbears</b>: +" + more + " Flame to the clash.");
      if (gtag(a, "overbearT")) { at += a.T; log("pc", nm(a) + " adds " + a.T + " more (Overbear)."); }
    }
    log("roll", "<b>Clash of wills.</b> " + nm(a) + " " + at + " against " + nm(t) + " " + dt + ".");
    moment(dt === at ? t.name + " fought " + a.name + " to a standstill in a clash of wills." : (dt > at ? t.name : a.name) + " won a clash of wills against " + (dt > at ? a.name : t.name) + ".");
    await pause(500);
    var falseOp = dt >= at && gtag(a, "falseOpening") ? Math.ceil(w / 2) : 0;
    if (dt >= at) await gIntClashed(a, t);
    if (dt > at) gIntClashWon(t, a);
    if (dt === at && !TEST.oldClash) {
      a.F = Math.max(0, a.F - w); gainHalo(a);
      log("info", "A tie: " + nm(t) + " stops the Strike, but only a higher total earns a counter-Strike.");
      if (falseOp) { addFlame(a, falseOp); log("pc", nm(a) + " takes back " + falseOp + " of the wager (False Opening)."); }
    } else if (dt >= at) {
      a.F = Math.max(0, a.F - w); gainHalo(a);
      if (dt > at) breakFocus(a, "beaten in the clash");
      if (gtag(a, "overbearHalf") && w > 1) { addFlame(a, Math.floor(w / 2)); log("pc", nm(a) + " keeps half the wager (Overbear)."); }
      if (falseOp) { addFlame(a, falseOp); log("pc", nm(a) + " takes back " + falseOp + " of the wager (False Opening)."); }
      if (dt === at + 1 && gtag(a, "noCounter1")) { log("info", nm(t) + " wins the clash by 1 and turns the Strike aside, but there's no opening for a counter-Strike (False Opening)."); return; }
      if (gunEmpty(t, a)) { log("info", nm(t) + " wins the clash and turns the Strike aside, but the gun is empty: no counter-Strike."); return; }
      if (!counterReach(t, a)) { log("info", nm(t) + " wins the clash and turns the Strike aside, but " + nm(a) + " is out of reach (" + bandName(band(t, a)) + "): no counter-Strike."); return; }
      if (TEST.oldClash) {
        if (cw < guardOf(a, t)) { log("info", nm(t) + " wins the clash and turns the Strike aside, but the wager is short of " + nm(a) + "'s Guard: no counter-Strike."); return; }
        var od = cw + t.edge - armorOf(a); if (S(t, "Weakened")) od = Math.floor(od / 2); if (S(a, "Vulnerable")) od += 2;
        stat(t, "counter", od); damage(a, od, t); await settleScars(); return;
      }
      var dmg = counterDmg(t, a, dt - at);
      if (!dmg) { log("info", nm(t) + " wins the clash by " + (dt - at) + " and turns the Strike aside; the counter-Strike doesn't get past " + nm(a) + "'s Armor."); return; }
      if (gtag(a, "brow")) {
        addFlame(t, 2); a.pressHits += 1;
        log("pc", nm(t) + " wins the clash by " + (dt - at) + ", and the counter-Strike rings off " + nm(a) + "'s brow (Brow Takes the Answer): no damage, " + nm(t) + " gains 2 Flame and " + nm(a) + "'s Guard drops by 1.");
        return;
      }
      log("info", nm(t) + " wins the clash by " + (dt - at) + ", and their counter-Strike lands.");
      shotFired(t, a);
      stat(t, "counter", dmg);
      var hp1 = a.HP;
      damage(a, dmg, t);
      if (a.HP < hp1) tearSilk(a);
      await settleScars();
    } else {
      log("info", nm(a) + " wins the clash, and the Strike lands.");
      var on = o.landOn || t, hp2 = on.HP;
      await landStrike(a, on, w, Object.assign({}, o, { clashWon: true }), { crit: false, total: 0 });
      if (kicks(a) && a.side !== on.side) gainContempt(a, 1, "a kick lands");
      if (on.HP < hp2) tearSilk(on);
      breakFocus(t, "beaten in the clash"); // after the Strike that won it: the opening is for the next one
    }
  }

  // ------------------------------------------------------------ attacks
  function noteAttack(a, t, kind) {
    if (a.beast && G.turn && G.turn.u === a) G.turn.preyHit = t.id;
    if (t.summon === "double" && a.side !== t.side && a.F > 0) { a.F -= 1; log("pc", nm(a) + " swings at an illusion and loses 1 Flame."); }
    lineAttack(a, t);
    if (!G.roundAttacked) G.roundAttacked = {};
    G.roundAttacked[t.id] = G.roundAttacked[t.id] || a.id;
    t.attackedBy[a.id] = true;
    if (a.side === "foe") a.hasAttacked = true;
    if (t.hasAttacked) convIf(a, "avenge");
    if (a.tpl === "hunter" && a.quarry === t.id) convIf(a, "quarry");
    if (a.side === "pc" && bloodied(a)) convIf(a, "bloodied");
    if (a.quarry && a.quarry === t.id && a.roundFlags) a.roundFlags.hitQuarry = true;
    if (kind === "press" && a.summons && gtag(a, "doublePress")) {
      var dbl = a.summons.map(byId).filter(function (c) { return c && alive(c) && c.summon === "double"; }).reduce(function (n, c) { return n + c.bodies; }, 0);
      if (dbl) { addFlame(a, dbl); log("pc", nm(a) + " gains " + dbl + " Flame from " + (dbl > 1 ? dbl + " doubles" : "their double") + " (Double)."); }
    }
    if (S(a, "Concealed") && !a.keepHid && a.st.Concealed.keep) { a.st.Concealed.keep--; log("pc", nm(a) + " is still Concealed after that attack (Mirage)."); }
    else if (S(a, "Concealed") && !a.keepHid) {
      var sty = a.gp && gmatch(a, "stay", kind, t, gctx(a, t, kind, {})).sort(function (x, y) { return (x.once ? 1 : 0) - (y.once ? 1 : 0); })[0];
      if (sty) onceUse(a, sty); else delete a.st.Concealed;
    }
    if (a.side === "foe") {
      if (S(a, "Pacified")) sideOf("pc").forEach(function (p) { if (p.gp) gtrig(p, "pacAttack", a, {}); });
      if (a.term && (a.term.what === t.id || a.term.what2 === t.id)) breach(a, "attacks " + nm(t));
    }
    t.cowed = false;
    // Tenets: a foe that attacks someone helpless becomes Guilty
    // (someone at Close to a Wall counts whatever their state; reactions() saw who was aimed at)
    if (a.side === "foe" && !a.guilty && wallsOf().length && (a.atWard || bloodied(t) || S(t, "Prone") || S(t, "Stunned") || S(t, "Immobile"))) {
      a.guilty = true; log("pc", nm(a) + (a.atWard ? " attacks someone under " + nm(byId(a.atWard)) + "'s protection" : " breaks a tenet of the Old Law") + ": <b>Guilty</b>.");
    }
    // Fierce Horse Soul and Shivering Arrow: a hunter sees its Quarry do the same, and an archer a foe they've judged
    if (a.side === "foe" && !a.guilty && (bloodied(t) || S(t, "Prone") || S(t, "Stunned") || S(t, "Immobile"))) {
      var hn = sideOf("pc").filter(function (p) { return p.quarry === a.id && hunts(p) && preySeen(p) || bowForm(p) && isJudged(p, a); })[0];
      if (hn) { a.guilty = true; log("pc", nm(hn) + " sees what " + nm(a) + " does to the helpless: <b>Guilty</b>."); }
    }
    a.atWard = null;
    a.firstAttack = false;
    // who has attacked whom, for "your first attack against each foe" and the like
    a.atkOn = a.atkOn || {}; a.atkOn[t.id] = (a.atkOn[t.id] || 0) + 1;
    if (kind === "strike" && G.turn && G.turn.u === a) G.turn.cut = true; // a Strike, not a gambit
    if (kind === "strike") { a.strOn = a.strOn || {}; a.strOn[t.id] = (a.strOn[t.id] || 0) + 1; }
    t.atkBy = t.atkBy || {}; t.atkBy[a.id] = G.round;
    if (a.roundFlags) a.roundFlags["at:" + t.id] = (a.roundFlags["at:" + t.id] || 0) + 1;
    if (G.turn && G.turn.u === a) {
      G.turn.nAny = (G.turn.nAny || 0) + 1;
      if (kind === "press") { G.turn.nPress = (G.turn.nPress || 0) + 1; if (a.has && a.has["Read the Line"]) a.readLine = G.turn.no; }
      if (kind === "strike") G.turn.nStrike = (G.turn.nStrike || 0) + 1;
    }
    a.nAtk = (a.nAtk || 0) + 1;
    if (a.roundFlags) a.roundFlags.nAtk = (a.roundFlags.nAtk || 0) + 1;
  }

  async function press(a, t, o) {
    o = o || {};
    gunSpin(a, t);
    if (a.drawN) dropDraw(a, "lets the arrow go for a quick shot");
    var label = o.label || "Press";
    if (gNoAnswer(a, t, "press", o)) o = Object.assign({}, o, { noReact: true });
    var rx = await reactions(a, t, "press", o);
    t = rx.t;
    if (rx.miss || rx.cancel) { if (alive(a) && !o.light) addFlame(a, 1); noteAttack(a, t, "press"); if (rx.miss) prideMiss(t, a); rx.after.forEach(function (f) { f(); }); return { hit: false }; }
    var wasConcealedP = S(a, "Concealed");
    var ro = Object.assign({}, o, { defBonus: rx.defBonus, wasConcealed: wasConcealedP, curseX: rx.curse, curseWhy: rx.curseWhy, worse: rx.worse, pre: true });
    var r = rollAttack(a, t, "press", ro);
    noteAttack(a, t, "press");
    log("roll", nm(a) + (o.label ? " uses " + esc(label) + " on " : " Presses ") + nm(t) + ": " + r.txt + " — " + (r.hit ? "<b>hit</b>" : "miss") + ".");
    await pause(350);
    if (r.hit) {
      var hxP = await gIntHit(a, t, "press", o, r, 0, ro);
      r = hxP.r; t = hxP.t;
      if (hxP.miss) r = Object.assign({}, r, { hit: false, exceed: false });
      rx.after = rx.after.concat(hxP.after);
    }
    stat(a, r.hit ? "hits" : "misses", 1);
    if (r.hit) {
      noteHit(a, t);
      var letGo = sealGo(a, t), gain = o.light ? 1 : 2 + (o.hitFlame || 0);
      if (r.exceed) { if (!o.light) gain += 1 + (a.gp ? gsum(a, "exceedFlame", null, t, {}).n : 0) + (a.path === "Edge" ? 1 : 0); if (t.F > 0) t.F -= 1; }
      if (G.bossPile && G.bossPile === t.id) gain *= 2;
      if (t.gp && t.gp.length) { var less = gsum(t, "pressLess", null, a, {}); if (less.n) { gain = Math.max(0, gain - less.n); log("pc", nm(a) + " gets less out of it (" + esc(less.why.join(", ")) + ")."); } }
      if (G.turn && G.turn.u === a) (G.turn.pHit = G.turn.pHit || {})[t.id] = 1;
      var fa = a.summon && byId(a.owner) ? byId(a.owner) : a, knee = await palmKnee(a, t, r, gain);
      if (knee) gain = 0;
      addFlame(fa, gain);
      if (gain) fx("float", { on: fa.id, text: "+" + gain + " Flame", cls: "flame" });
      fx("float", { on: t.id, text: "Guard −1", cls: "status" });
      t.pressHits += 1;
      if (t.kind === "mob" && r.exceed) damage(t, 1, a, { oneBody: true });
      if (a.def && a.def.holyWater && r.exceed) { setStatus(t, "Dazed", 1, a); log("foe", nm(t) + " is splashed with holy water: Dazed."); }
      if (r.exceed) struckBy(a, "press");
      if (a.def && a.def.fx) foePressed(a, t, r);
      if (bossOf(a)) { var boss = bossOf(a); if (boss && haloLit(boss, 3)) { addFlame(boss, 1); if (boss.T >= 3) t.pressHits += 1; } if (boss) convIf(boss, "crew"); }
      if (o.onHit) o.onHit(t, r);
      if (kicks(a) && a.side !== t.side) gainContempt(a, 1, "a kick lands");
      if (o.guardDrop) t.pressHits += Math.max(0, gv(o.guardDrop, a) - 1);
      log("info", (knee ? "" : nm(fa) + " gains " + gain + " Flame (" + fa.F + "). ") + nm(t) + "'s Guard is now " + guardOf(t, a) + ".");
      if (a.gp && a.gp.length) {
        var pctx = gctx(a, t, "press", Object.assign({}, o, { exceed: r.exceed, wasConcealed: wasConcealedP }));
        gmatch(a, "onhit", "press", t, pctx).forEach(function (c) { onceUse(a, c); c.st.forEach(function (st) { setStatus(t, st, 1, a); }); log("pc", nm(t) + " is " + c.st.join(" and ") + " (" + esc(c.src) + ")."); });
        gtrig(a, "pressHit", t, pctx);
        if (alive(t) && band(a, t) > 0 && !gpushImmune(t) && gmatch(a, "pullClose", "press", t, pctx).length) pullToward(t, a);
        var ppu = gsum(a, "push", "press", t, pctx);
        if (ppu.n && alive(t) && !gpushImmune(t)) await gPush(t, a, ppu.n);
      }
      if (o.gHit) await gApply(a, t, { st: o.gHit.st, push: o.gHit.push, hatred: o.gHit.hatred, drain: o.gHit.drain, pressCurse: o.gHit.pressCurse, curseVs: o.gHit.curseVs, untilAct: o.gHit.untilAct, stTurns: o.gHit.stTurns, nearSt: o.gHit.nearSt, crash: o.gHit.crash, crashFoe: o.gHit.crashFoe, disarm: o.gHit.disarm, hexIn: o.gHit.hexIn, hexTill: o.gHit.hexTill, curseNext: o.gHit.curseNext, allyBoon: o.gHit.allyBoon, label: o.gHit.label, stOnce: o.gHit.stOnce });
      if (letGo) await sealAnswer(a, t, letGo);
    } else {
      addFlame(a, (o.light ? 0 : 1) + (a.gp && a.gp.length ? gsum(a, "missFlame", null, t, {}).n : 0));
      swungWide(a, t);
      gAllyTrig(a, "allyMiss");
      if (rx.likeWater) moveAway(t, a, 1, true);
      if (t.gp) gtrig(t, "missed", a, gctx(t, a, "press", {}));
      gMissHurt(a, t);
      await eyeMiss(a, o);
      await driftMiss(t, a, "press", 0);
      prideMiss(t, a);
      await gIntMissed(a, t, "press", o, rx);
      if (t.def && t.def.fx) await foeMissed(a, t, "press");
    }
    if (a.tpl === "monk" && haloLit(a, 3)) {}
    if (!r.hit && t.tpl === "monk" && haloLit(t, 3)) drunkenFlow(t);
    rx.after.forEach(function (f) { f(); });
    if (t.gp && t.gp.length && alive(t) && alive(a)) gtrig(t, "pressed", a, {});
    if (a.gp && a.gp.length && alive(a)) gtrig(a, "press", t, {});
    return r;
  }

  // who has hit whom, and how often this fight
  function noteHit(a, t) {
    if (G.turn && G.turn.u === a) G.turn.anyHit = 1;
    if (a.side === "foe" && t.side === "pc") sideOf("pc").forEach(function (p) { if (p !== t && band(p, t) === 0 && gtag(p, "petals")) p.petalTo = a.id; }); // Falling Petals
    a.hitsOn = a.hitsOn || {}; a.hitsOn[t.id] = (a.hitsOn[t.id] || 0) + 1;
  }
  // something an ally did that another hero's ability answers (First Lesson)
  function gAllyTrig(a, ev) { if (a.side === "pc" && !a.crew) sideOf("pc").forEach(function (p) { if (p !== a && p.gp && p.gp.length) gtrig(p, ev, a, {}); }); }
  function gflag2(u, x) { return !!(u.gp && u.gp.length) && gflag(u, x); }
  // an attack the target's side can't answer with an interrupt (Flicker Kick)
  function gNoAnswer(a, t, kind, o) {
    var na = a.gp && a.gp.length && gmatch(a, "noInt", kind, t, gctx(a, t, kind, Object.assign({ pre: true }, o))).sort(function (x, y) { return (x.once ? 1 : 0) - (y.once ? 1 : 0); })[0];
    if (na) onceUse(a, na);
    return !!na;
  }
  // Loose Wrists: a miss still hurts a little
  function gMissHurt(a, t, o) {
    if (!a.gp || !a.gp.length || !alive(t)) return;
    // Echo: a Word that misses is still a Word
    var ec = o && (afx(o.gname || o.label) || {}).word && gmatch(a, "missWord", null, t, {})[0];
    if (ec) { log("pc", "The Word echoes: " + nm(t) + " is hurt anyway (" + esc(ec.src) + ")."); damage(t, gv(ec.n, a), a); if (ec.push && alive(t) && !gpushImmune(t)) moveAway(t, a, ec.push, true, true); }
    var m = gsum(a, "missDmg", null, t, {});
    if (m.n) { log("pc", nm(a) + " misses, and it hurts anyway (" + esc(m.why.join(", ")) + ")."); damage(t, m.n, a); }
  }

  function drunkenFlow(t) {
    t.tempDef = (t.tempDef || 0) + 1;
    if (t.T >= 3) addFlame(t, 1);
    log("pc", nm(t) + " sways out of it (Drunken Flow): +1 Defense" + (t.T >= 3 ? " and 1 Flame" : "") + ".");
  }
  // wager checks happen in the caller
  async function strike(a, t, w, o) {
    var near = lowForm(a) && band(a, t) <= (a.has["Two Palms, One Wave"] ? 1 : 0), bow = (a.drawN || a.asHold) && !(o && o.noPay) ? holdOn(a, t) : 0, r;
    if (bow >= 4) { o = o || {}; o.legend = o.auto = o.noClash = true; }
    r = await strikeOnce(a, t, w, o);
    if (bow) await bowLoosed(a, t, bow, r);
    if (formUp(a) >= 3) await soulBlow(a, t);
    if (near && r.hit && r.on && !G.over) await crashWave(a, r.on, o || {});
    if (o && o.hands) await handsDone(a, r.on || t, r, o);
    return r;
  }
  async function strikeOnce(a, t, w, o) {
    o = o || {};
    if (!a.gp || !gtag(a, "drift")) return strikeNow(a, t, w, o);
    if (!await driftFall(a, t, w, o)) return { hit: false };
    var r = await strikeNow(a, t, w, o);
    driftLand(a, t, o);
    return r;
  }
  async function strikeNow(a, t, w, o) {
    if (!o.noPay) {
      if (gunEmpty(a, t)) { log("info", nm(a) + "'s gun is empty: no Strike until it's loaded."); return { hit: false }; }
      shotFired(a, t);
    }
    gunSpin(a, t);
    o.wager = w;
    var F0 = a.F, land = null;
    if (o.noPay && o.area && riding(a)) a.speed = a.speedRun || 0;
    if (ffx(a).adv) o.adv = true;
    if (a.gp && a.gp.length) {
      if (gNoAnswer(a, t, "strike", o)) o.noReact = true;
      // One Step, One Cut: the Strike carries you the last band or two
      if (band(a, t) > reachOf(a, "strike", true) && o.reach === undefined) {
        var lg = gmatch(a, "lunge", null, t, {})[0];
        if (lg && band(a, t) <= lg.n && !canMove(a)) { onceUse(a, lg); land = lg; }
      }
    }
    // Named Arrow, carved deep: it can't miss, and it counts as Declared
    if (a.arrowFor && a.arrowFor === t.id && w > 0 && !o.noPay && (a.atags || []).indexOf("Bow") >= 0) { a.arrowFor = null; o.auto = true; if (gtag(a, "arrowDeep")) { o.declared = true; o.softMiss = "Name Carved Deep"; } log("pc", nm(a) + " looses the arrow with " + nm(t) + "'s name on it."); }
    if (a.gdecl && (!a.gdecl.id || a.gdecl.id === t.id) && w > 0) { o.declared = true; o.softMiss = a.gdecl.why; a.gdecl = null; }
    var rx = await reactions(a, t, "strike", o);
    if (rx.clashDone) { if (a.quarry === t.id) a.patEdge = 0; noteAttack(a, t, "strike"); bloodSpent(a, w); return { hit: true }; }
    t = rx.t;
    a.keepHid = !!o.stay && S(a, "Concealed");
    // treating a foe as unaware of you, or any other Guard you ignore only so often
    if (a.gp && a.gp.length && w < guardOf(t, a)) { var ig = gmatch(a, "ignGuard", "strike", t, gctx(a, t, "strike", o)).sort(function (x, y) { return (x.once ? 1 : 0) - (y.once ? 1 : 0); })[0]; if (ig) onceUse(a, ig); }
    var wasHid = S(a, "Concealed");
    noteAttack(a, t, "strike");
    a.keepHid = false;
    if (land && alive(a)) { setCell(a, t.pos); log("pc", nm(a) + " crosses the distance in one step and stands at Close to " + nm(t) + " (" + esc(land.src) + ")."); }
    if (rx.cancel || rx.miss) {
      if (!rx.lostWager) log("info", nm(a) + "'s Strike comes to nothing. They keep their Flame but lose 1.");
      if (!o.noPay && !rx.lostWager) a.F = Math.max(0, a.F - 1);
      if (rx.miss) prideMiss(t, a);
      rx.after.forEach(function (f) { f(); });
      bloodSpent(a, w);
      await eyeMiss(a, o);
      return { hit: false };
    }
    if (rx.half) o.half = true;
    if (rx.zero) o.zeroWhy = rx.zero;
    if (rx.cut) { o.cutDmg = rx.cut; o.cutWhy = rx.cutWhy; }
    o.wasConcealed = !!o.wasConcealed || wasHid;
    var ro = Object.assign({}, o, { defBonus: rx.defBonus, curseX: rx.curse, curseWhy: rx.curseWhy, worse: rx.worse });
    var r = rollAttack(a, t, "strike", ro);
    var declared = ((w === a.F && w > 0 && !o.unpaid && !S(a, "Pacified")) || o.declared) && !gtag(a, "noDeclare");
    if (!r.hit && o.missHalf) { r = Object.assign({}, r, { hit: true, crit: false }); o.half = true; o.halfWhy = "it lands anyway"; }
    log("roll", nm(a) + (o.label ? " uses " + esc(o.label) + " on " : " Strikes ") + nm(t) + (w ? ", wagering " + w + (declared ? " (Declared)" : "") : "") + ": " + r.txt + " — " + (r.hit ? "<b>hit</b>" + (r.crit ? ", crit" : "") : "miss") + ".");
    await pause(400);
    var ho = Object.assign({}, o, { declared: declared, crit: r.crit, both: r.both });
    if (r.hit) {
      // interrupts that answer the hit, before its damage
      var hx = await gIntHit(a, t, "strike", ho, r, w, ro);
      r = hx.r;
      if (hx.miss) r = Object.assign({}, r, { hit: false, crit: false });
      else {
        t = hx.t;
        if (hx.half) { ho.half = true; ho.halfWhy = hx.half; }
        if (hx.zero) ho.zeroWhy = hx.zero;
        if (hx.skin) ho.skin = hx.skin.id;
        if (hx.cut) { ho.cutDmg = hx.cut; ho.cutWhy = hx.cutWhy; ho.cutHalf = hx.cutHalf; }
      }
      rx.after = rx.after.concat(hx.after);
    }
    stat(a, r.hit ? "hits" : "misses", 1);
    if (declared) convIf(a, "declared");
    if (r.hit) {
      noteHit(a, t);
      a.strHits = a.strHits || {}; a.strHits[t.id] = (a.strHits[t.id] || 0) + 1;
      if (r.crit) gAllyTrig(a, "allyCrit");
      gAllyTrig(a, "allyStrike");
      if (a.side !== t.side) { roadLesson(t, a); await roadAsk(a, t, w, ho, r); await roadStrike(a, t, ho); await soulTinder(a, t, ho); }
      var letGo = sealGo(a, t);
      var hp1 = t.HP;
      r.dealt = await landStrike(a, t, w, ho, r); r.on = t;
      if (kicks(a) && !o.hands && a.side !== t.side) gainContempt(a, 1, "a kick lands");
      if (t.HP < hp1 && a.side !== t.side) tearSilk(t);
      if (letGo) await sealAnswer(a, t, letGo);
      if (t.hold1) t.hold1 = null;
      t.mileUse = undefined;
    } else {
      var lostF = 0;
      a.borrowed = null;
      swungWide(a, t);
      gAllyTrig(a, "allyMiss");
      if (o.noPay) { /* a second target of an area: the wager was paid once */ }
      else if (a.gp && gtag(a, "noMissLoss")) log("pc", nm(a) + " loses no Flame on the miss (The Clock Forgets).");
      else if (declared && !o.softMiss) { log("info", nm(a) + " loses all their Flame on the Declared miss."); stat(a, "wager", a.F); lostF = a.F; a.F = 0; }
      else { lostF = Math.min(1, a.F); a.F = Math.max(0, a.F - 1); }
      if (a.gp && !o.noPay) { gtrig(a, declared ? "declMiss" : "strikeMiss", t, { lost: lostF }); if (declared) gtrig(a, "strikeMiss", t, { lost: lostF }); }
      if (t.gp) gtrig(t, "missed", a, gctx(t, a, "strike", {}));
      if (a.side !== t.side && t.has && t.has["The Master Who Lost"] && gtag(t, "lessons")) learnLesson(t, a, 0); // the merchant's keystone
      if (w > 0 && !o.noPay) gainHalo(a);
      if (rx.likeWater) moveAway(t, a, 1, true);
      if (t.tpl === "monk" && haloLit(t, 3)) drunkenFlow(t);
      gMissHurt(a, t, o);
      await eyeMiss(a, o);
      await driftMiss(t, a, "strike", w);
      prideMiss(t, a);
      await gIntMissed(a, t, "strike", o, rx);
      if (t.def && t.def.fx) await foeMissed(a, t, "strike", w);
      // Second Intention, mastered: another Strike right after a miss
      var ag2 = a.gp && alive(a) && alive(t) && !o.noPay && !o.again && !gunEmpty(a, t) && gmatch(a, "again", null, t, {}).filter(function (c) { return c.miss; })[0];
      if (ag2 && a.F >= minWager(a, t)) {
        var w3 = a.F;
        if (a.ctrl === "me" && asks()) w3 = await askModal(a, ag2.src, nm(a) + " can Strike " + nm(t) + " again right away. " + wagerIntro(a, t, minWager(a, t), a.F, ""), wagerChoices(a, t, minWager(a, t), a.F).concat([{ label: "Not now", v: 0 }]));
        if (w3) { onceUse(a, ag2); log("pc", nm(a) + " goes straight into a second Strike (" + esc(ag2.src) + ")."); await strike(a, t, w3, { label: ag2.src, again: true }); }
      }
    }
    rx.after.forEach(function (f) { f(); });
    bloodSpent(a, w);
    if (t.gp && t.gp.length && a.side !== t.side && alive(t) && alive(a)) gtrig(t, "struck", a, {});
    if (riding(a)) rideStrike(a, o, r.hit);
    a.resheathed = false;
    if (a.firstStrike) a.firstStrike = false;
    if (a.quarry === t.id) a.patEdge = 0; // what Hunter's Patience saved up goes on one Strike, hit or miss
    if (a.side === "foe") a.once.firstStrike = true;
    if (a.gp && a.gp.length && alive(a) && !o.noPay) {
      var rc = overFlame(a, w);
      if (rc && rc.spare) { rc.by.spare--; log("pc", nm(a) + " lets the force out through a hidden channel: no self-damage this time (Hidden Channel)."); }
      else if (rc) { log("pc", nm(a) + "'s own body pays for it: " + rc.n + " damage (" + rc.why + ")."); damage(a, rc.n, null); await settleScars(); }
      if (r.hit && !G.over) await gAgain(a, t, w, r, declared, o);
    }
    return r;
  }

  // Single Point: each Flame wagered over your Tier + 2 costs you 1 HP (what a
  // Strike with that wager costs, or null)
  function overFlame(u, w) {
    var c = u.gp && u.gp.length ? gmatch(u, "recoil", null, null, {})[0] : null, safe = c ? Math.max(c.floor, u.T + c.over) : 0;
    if (!c || w <= safe) return null;
    var half = !!(u.has && u.has["Ten-Point Blow"]); // the Points keystone
    return { by: c, safe: safe, spare: c.spare > 0, n: half ? Math.ceil((w - safe) / 2) : w - safe, why: esc(c.src) + ": " + w + " Flame, and " + safe + " is safe" + (half ? ", halved by Ten-Point Blow" : "") };
  }
  // how much Flame the computer puts into a Strike like that: not enough to
  // fall over, and past 8 only when the damage is worth the blood
  function aiFlame(u, t, w) {
    var c = overFlame(u, w); if (!c || c.spare) return w;
    if (w > 8 && c.n === w - c.safe && u.has["Eight Points"]) { w = 8; c = overFlame(u, w); }
    return c && c.n >= u.HP + (u.vig || 0) ? Math.min(w, Math.max(c.safe, t ? minWager(u, t) : 0)) : w;
  }

  // Blood Price: Flame paid for in HP is for this Strike only
  function bloodSpent(u, w) {
    var t = G.turn; if (!t || t.u !== u || !t.bloodF) return;
    var left = Math.min(u.F, Math.max(0, t.bloodF - w)); t.bloodF = 0;
    if (left) { u.F -= left; log("info", nm(u) + "'s unused " + left + " Flame of blood is gone."); }
  }
  // Meti's Infinite Edge: a crit (or a Declared hit) carries on into another foe
  async function gAgain(a, t, w, r, declared, o) {
    var c = gmatch(a, "again", "strike", t, Object.assign(gctx(a, t, "strike", o), { crit: r.crit, declared: declared })).filter(function (x) { return !x.miss; })[0];
    if (!c) return;
    var near = enemies(a).filter(function (f) { return f !== t && band(a, f) <= reachOf(a, "strike", true); }), f2 = near[0];
    if (!f2) return;
    if (near.length > 1 && a.ctrl === "me" && asks()) f2 = await askModal(a, c.src, nm(a) + "'s cut carries on: a second Strike at another foe, with the same wager of <b>" + w + "</b>, at no Flame cost.", near.map(function (f) { return { label: f.name, text: (secret(f) ? "" : "Defense " + defense(f, a) + ", ") + "Guard " + guardOf(f, a), v: f }; }).concat([{ label: "Leave it", v: null }]));
    if (!f2) return;
    log("pc", nm(a) + "'s cut carries on into " + nm(f2) + " (" + esc(c.src) + ").");
    await strike(a, f2, w, { label: c.src, noPay: true });
  }

  // Poisoned Thirst: poison counts as blood
  function bloodyTo(u, t) { return bloodied(t) || S(t, "Poisoned") && gtag(u, "poisonBlood"); }
  async function landStrike(a, t, w, o, r) {
    if (a.fall) a.fall.hit = true;
    var wager = w * (o.doubleWager ? 2 : 1);
    if (o.wagerMult) wager = Math.floor(w * o.wagerMult);
    var dmg = wager + a.edge + (o.edge || 0), notes = [];
    var pen = 0, ignore = !!o.ignoreArmor;
    var gx = a.gp && a.gp.length ? gctx(a, t, "strike", o) : null, pos0 = t.pos;
    if (o.dmg) { dmg += o.dmg; notes.push(o.label + " +" + o.dmg); }
    var breath = letGo(a, t, o); if (breath) { dmg += breath; notes.push("stored breath +" + breath); }
    if (o.tinder) { dmg += o.tinder; notes.push("Soul for Tinder +" + o.tinder); }
    if (formUp(a) >= 2 && gcond("bigger", a, t, gx || {})) { dmg += 2; notes.push("Burning Crown +2 Edge"); }
    var cl0 = clingEdge(a); if (cl0) { dmg += cl0; notes.push("Nothing to Cling To +" + cl0); }
    if (o.hands) { dmg += 2 * contemptOf(a); notes.push("the killing blow +" + 2 * contemptOf(a)); if (a.has["Both Hands"]) { ignore = true; notes.push("Both Hands: ignores Armor"); } }
    else if (heelDmg(a)) { dmg += heelDmg(a); notes.push("Rain of Heels +" + heelDmg(a)); }
    if (o.road) { dmg += o.road; notes.push("Road Behind the Blow +" + o.road); }
    if (o.pierce) pen += o.pierce;
    if (metalOn(a, t)) { ignore = true; notes.push("Answer in Metal: ignores Armor"); }
    if (a.gmark && a.gmark.id === t.id) { dmg += a.gmark.edge; notes.push("named foe +" + a.gmark.edge); }
    if (gx) {
      var ge = gsum(a, "edge", "strike", t, gx); if (ge.n) { dmg += ge.n; notes.push(ge.why.join(", ") + " +" + ge.n + " Edge"); }
      var gd = gsum(a, "dmg", "strike", t, gx); if (gd.n) { dmg += gd.n; notes.push(ge.n && ge.why.join() === gd.why.join() ? "+" + gd.n : gd.why.join(", ") + " +" + gd.n); }
      var gpn = gsum(a, "pierce", "strike", t, gx); if (gpn.n >= 99) { ignore = true; notes.push(gpn.why.join(", ") + ": ignores Armor"); } else if (gpn.n) pen += gpn.n;
    }
    // curses on the target, and allies who make its size count against it
    if (t.gp && t.gp.length) {
      var tx = gctx(t, a, "strike", { pre: true });
      var din = gsum(t, "dmgIn", null, a, tx); if (din.n) { dmg += din.n; notes.push(din.why.join(", ") + " +" + din.n); }
      var pin = gsum(t, "pierceIn", null, a, tx); if (pin.n >= 99) { ignore = true; notes.push(pin.why.join(", ") + ": ignores Armor"); } else if (pin.n) pen += pin.n;
    }
    if (a.side === "pc") allies(a).forEach(function (p) { if (!p.gp || !p.gp.length) return; var av = gmatch(p, "auraVs", "strike", t, {}); if (av.length) { var an = av.reduce(function (n, c) { return n + c.n; }, 0); dmg += an; notes.push(av[0].src + " +" + an); } });
    if (a.has && a.has["Read the Line"] && gtag(a, "readEdge") && r.txt && r.txt.indexOf("Read the Line") >= 0) { dmg += 1; notes.push("Read the Line +1 Edge"); }
    if (o.split) { dmg = Math.floor(dmg / o.split); notes.push("split between " + o.split); }
    if (o.mainDmg) { dmg += o.mainDmg; notes.push(o.label + " +" + o.mainDmg); }
    if (a.kind === "mob" && a.bodies >= 3) { dmg += Math.floor(a.bodies / 3); notes.push("bodies +" + Math.floor(a.bodies / 3)); }
    if (a.nextEdge) { dmg += a.nextEdge; notes.push("Heroics +" + a.nextEdge); a.nextEdge = 0; }
    var noCrit = r.crit && t.gp && gmatch(t, "nocrit", null, a, {}).sort(function (x, y) { return (x.once ? 1 : 0) - (y.once ? 1 : 0); })[0];
    if (noCrit) { onceUse(t, noCrit); notes.push(noCrit.src + ": the crit lands as a normal hit"); }
    else if (r.crit) { dmg += a.T; notes.push("crit +" + a.T); }
    if (a.gnext && a.gnext.id === t.id) { dmg += a.gnext.n; notes.push(a.gnext.why + " +" + a.gnext.n); a.gnext = null; }
    if (o.declared) { dmg += a.T; notes.push("Declared +" + a.T); }
    if (a.has && a.has["One Cut"] && (a.firstStrike || a.oneCutAgain) || o.label === "Bladeless Cut") { dmg += a.T; notes.push("One Cut +" + a.T); }
    a.oneCutAgain = false;
    if (a.borrowed) { dmg += a.borrowed.n; notes.push((a.borrowed.why || "Borrowed Strength") + " +" + a.borrowed.n); a.borrowed = null; }
    if (a.has && a.has["Nothing Is Too Big"] && t.heldBy === a.id) { dmg += a.T; notes.push("Nothing Is Too Big +" + a.T); }
    if (a.has && a.has["All or Nothing"] && o.declared) { var aon = Math.ceil(a.T / 2); dmg += aon; notes.push("All or Nothing +" + aon); }
    if (a.def && a.def.kill) { dmg += 2; notes.push("Kill +2"); }
    if (a.has && a.has["Clean Line"] && G.turn && G.turn.u === a && G.turn.pressHits) { var cl = G.turn.pressHits * (gtag(a, "cleanLine2") && a.F > t.F ? 2 : 1); dmg += cl; notes.push("Clean Line +" + cl); }
    if (o.bothDmg && o.both) { dmg += gv(o.bothDmg, a); notes.push("both rolls hit +" + gv(o.bothDmg, a)); }
    if (a.creed === "Knight Belligerent" && t.T > a.T) { dmg += 1; notes.push("Knight Belligerent +1"); }
    if (a.disc === "The Hunter" && a.quarry === t.id) { var qe = a.T >= 2 ? 2 : 1; dmg += qe; notes.push("Quarry +" + qe); if (a.patEdge) { dmg += a.patEdge; notes.push("Hunter's Patience +" + a.patEdge); } }
    if (a.side === "pc" && a.path === "Edge" && bloodyTo(a, t)) {
      if (a.disc === "Cutter") { dmg += a.T; pen += 1; notes.push("Finishing Blow +" + a.T); }
      if (a.disc === "The Hunter" && a.quarry === t.id && a.halo) { dmg += a.halo; notes.push("Finishing Blow +" + a.halo + " (Halo)"); }
    }
    if (o.will) { dmg += o.will; notes.push("Will +" + o.will); }
    if (a.def && a.def.knuckle) { dmg += 1; notes.push("knuckles +1"); }
    var fm = foeMods(a, t, o, r);
    if (fm.notes.length || fm.pen) { dmg += fm.dmg; pen += fm.pen; ignore = ignore || fm.ignore; notes = notes.concat(fm.notes); }
    pen += a.pierce || 0;
    if (a.form === "First Cut" && a.has["First Cut"]) pen += 1;
    if (a.has && a.has["Edge of Intent"] && o.declared) pen += 1;
    if (a.tpl === "cutter" && haloLit(a, 3)) pen += a.T >= 3 ? 2 : 1;
    if (a.has && a.has["Resplendent Soul"] && (t.devil || t.def && t.def.devil || formUp(a) >= 3 && a.has["Ten Thousand Places"] || gtag(a, "divineDead") && t.def && (t.def.undead || t.def.mindless))) { ignore = true; notes.push("divine"); if (gtag(a, "divineDeep")) { dmg += a.T; notes.push("Holy Fire Burns Deep +" + a.T); } }
    var ar0 = o.area && t.side === "pc" ? areaArmor(t) : armorOf(t), cover = o.skin && byId(o.skin);
    if (cover && skinSaves(cover, t, { ignoreArmor: ignore, pierce: pen }) > 0) { ar0 = armorOf(cover); notes.push(cover.name + "'s gem skin"); } else cover = null;
    // Adamant and Gem Studs: Armor nothing gets around
    if ((ignore || pen > 0) && ar0 > 0 && (gtag(cover || t, "adamant") || r.crit && gtag(t, "studs"))) { ignore = false; pen = 0; notes.push(t.name + "'s Armor can't be ignored"); }
    var ax = !ignore && ar0 > 0 && t.gp && t.gp.length ? gmatch(t, "armorX", null, a, { crit: !!r.crit })[0] : null;
    if (ax) { onceUse(t, ax, a); ar0 *= ax.n; notes.push(ax.src + ": Armor ×" + ax.n); }
    var arm = ignore ? 0 : Math.max(0, ar0 - pen);
    dmg -= arm;
    if (arm) notes.push("Armor −" + arm);
    var dr = t.gp && t.gp.length ? gsum(t, "dr", null, a, {}) : { n: 0 };
    if (dr.n) { dmg = Math.max(0, dmg - dr.n); notes.push(dr.why.join(", ") + " −" + dr.n); }
    if (S(a, "Weakened")) { dmg = Math.floor(dmg / 2); notes.push("Weakened, half"); }
    if (S(t, "Vulnerable")) { dmg += 2; notes.push("Vulnerable +2"); }
    var gm = o.mult || (gx ? gsum(a, "mult", "strike", t, gx).n : 0);
    if (a.ancient && gcond("bigger", a, t, gx || {})) { gm = Math.max(gm, 1) * 2; notes.push("The Ancient Form"); }
    if (gm >= 2) { dmg *= gm; notes.push("×" + gm); }
    var hw = gx && !o.half ? gmatch(a, "halfOut", "strike", t, gx)[0] : null;
    if (hw) { o = Object.assign({}, o, { half: true, halfWhy: hw.src }); }
    else if (skinHard(a) && !o.half) { o = Object.assign({}, o, { half: true, halfWhy: "Lent gem skin" }); }
    if (a.whole) { o = Object.assign({}, o, { zeroWhy: "The Worldstone Whole" }); }
    if (o.flat) { dmg = o.flat; notes.push(o.label + ": " + o.flat + " damage, their max HP"); }
    if (o.half) { dmg = Math.ceil(dmg / 2); notes.push(o.halfWhy ? o.halfWhy + ", half" : "half"); }
    if ((t.kettle || t.halfBy) && !o.half) { dmg = Math.ceil(dmg / 2); notes.push((t.kettle || t.halfWhy) + ", half"); }
    if (o.cutDmg) { var cutN = o.cutHalf ? Math.max(o.cutDmg, Math.floor(dmg / 2)) : o.cutDmg; dmg -= cutN; notes.push(o.cutWhy + " −" + cutN); }
    if (t.def && t.def.fx) dmg = foeSoak(t, dmg, o, notes);
    if (o.zeroWhy) { dmg = 0; notes.push(o.zeroWhy + ": no damage"); }
    if (!o.noPay) { a.F = Math.max(0, a.F - w); stat(a, "wager", w); }
    if ((w > 0 || o.paid) && !o.noPay) gainHalo(a);
    if (notes.length) log("info", '<span class="kp-why">' + esc(notes.join(", ")) + "</span>");
    t.pressHits = 0;
    if (S(t, "Exposed")) delete t.st.Exposed;
    var dmath = ["Strike damage: " + a.name + " → " + t.name, "Wager " + w + (o.doubleWager ? " ×2 = " + wager : "") + " Flame", "Edge +" + (a.edge + (o.edge || 0))].concat(notes.map(function (n) { return n; }));
    if (arm === 0 && armorOf(t) > 0) dmath.push("Armor " + armorOf(t) + " pierced or ignored");
    dmath.push("= " + Math.max(0, dmg) + " damage" + (t.kind === "mob" ? " (a mob loses a body per " + t.thr + ")" : ""));
    var wasB = bloodied(t);
    var past = gx && gmatch(a, "pastVig", "strike", t, gx).length > 0;
    var hpWas = t.HP;
    if (eyeForm(a) && G.turn && G.turn.u === a) G.turn.eyeSpent = 1;
    a.sore = 0;
    var dealt = damage(t, Math.max(0, dmg), a, { math: dmath, area: !!o.area && o.noPay, past: past, noReturn: o.noReturn });
    if (a.side !== t.side && alive(t) && t.HP >= hpWas && t.roundFlags && !t.roundFlags.gotIn && gtag(t, "gotIn")) { t.roundFlags.gotIn = 1; addFlame(t, 1); log("pc", nm(t) + " isn't marked: +1 Flame (Nothing Got In)."); }
    if (dealt > 0 && a.roundFlags) a.roundFlags.bled = 1; // fresh blood, for Drinking Edge
    if (dealt > 0 && t.drinkBy === a.id && t.drinkRd === G.round && a.vig < a.vigmax) { var dv = Math.min(a.vigmax - a.vig, dealt); a.vig += dv; log("pc", nm(a) + " drinks from the wound: +" + dv + " vigor (Taste the Wound)."); }
    if (a.side === "foe" && t.side === "pc") (t.struckBy = t.struckBy || {})[a.id] = 1;
    if (o.area && a.side === "pc" && alive(t) && gtag(a, "poem")) { t.noIntBy = a.id; log("pc", nm(t) + " can't interrupt until " + nm(a) + "'s next turn (Poem of Steel)."); }
    if (!alive(t) && t.side === "foe" && t.kind !== "mob" && a.quarry === t.id && hunts(a) && a.has["Without Harm"]) log("pc", nm(t) + " is left alive and helpless, if " + nm(a) + " wants it so (Without Harm).");
    if (a.holdBack && !alive(t) && t.side === "foe" && t.kind !== "mob" && gtag(a, "mercy")) log("pc", nm(t) + " is beaten, not dead (Teacher's Bruise).");
    var sl = gx && alive(t) ? gmatch(a, "slay", "strike", t, gx)[0] : null;
    if (sl) { log("pc", nm(t) + " is destroyed outright (" + esc(sl.src) + ")."); defeat(t, a); }
    if (gx && dealt > 0 && alive(a)) gtrig(a, "strikeDmg", t, Object.assign({ dealt: dealt }, gx));
    if (gx) {
      var gst = gsum(a, "steal", "strike", t, gx).n, gsu = gsum(a, "sunder", "strike", t, gx).n;
      if (gst) o = Object.assign({}, o, { steal: (o.steal || 0) + gst });
      if (gsu) o = Object.assign({}, o, { sunder: (o.sunder || 0) + gsu });
      if (!wasB && bloodied(t) && alive(t)) gtrig(a, "strikeBloodied", t, gx);
    }
    if (o.steal && alive(t)) { var sn = Math.min(t.F, o.steal); t.F -= sn; addFlame(a, sn); if (sn) log("pc", nm(a) + " steals " + sn + " Flame."); }
    if (o.sunder && alive(t)) { t.sunder = (t.sunder || 0) + o.sunder; log("pc", nm(t) + "'s Armor drops by " + o.sunder + " for the fight."); }
    if (gx) {
      gtrig(a, "strikeHit", t, Object.assign({ wager: w, hitBlood: wasB }, gx));
      gmatch(a, "onhit", "strike", t, gx).forEach(function (c) { onceUse(a, c); if (alive(t)) { c.st.forEach(function (st) { setStatus(t, st, c.st.indexOf("Poisoned") >= 0 && st === "Poisoned" ? 99 : 1, a); }); log("pc", nm(t) + " is " + c.st.join(" and ") + " (" + esc(c.src) + ")."); } });
      var gpu = gsum(a, "push", "strike", t, gx);
      if (gpu.n && alive(t) && !gpushImmune(t)) await gPush(t, a, gpu.n);
    }
    if (o.gHit) await gApply(a, t, Object.assign({}, o.gHit, { kind: "strike", dmg: 0, slay: 0, move: 0, dealt: dealt }), r.crit);
    if (gx && alive(t)) {
      gmatch(a, "breakFeat", "strike", t, gx).forEach(function (c) { if (!c.need || featU(t, c.need, t)) { breakFeat(a, t, c.types, c.src); onceUse(a, c); } });
      // a Strike against a foe you hold: let go, and it flies
      var hpu = t.heldBy === a.id ? gsum(a, "holdPush", "strike", t, gx).n : 0;
      if (hpu && !gpushImmune(t)) { releaseHold(t); log("pc", nm(a) + " lets go of " + nm(t) + " with the blow."); await gPush(t, a, hpu); }
      if (t.pos !== pos0 && gtag(a, "follow") && G.turn && G.turn.u === a && alive(a)) { G.turn.halfStep = 1; log("pc", nm(a) + " may follow " + nm(t) + " one band for free (Step Through)."); }
    }
    if (t.gp && t.gp.length) { gtrig(t, "hit", a, {}); if (dealt > 0) gtrig(t, "hurt", a, {}); }
    await settleScars();
    // Divide the Many: a second foe at Close to the target takes half
    if (a.has && a.has["Divide the Many"] && !o.area && dmg > 1) {
      var t2 = sideOf(t.side).filter(function (x) { return x !== t && !x.crew && band(x, t) === 0; })[0];
      if (t2) { log("pc", nm(a) + "'s blow carries into " + nm(t2) + " (Divide the Many): half damage."); damage(t2, Math.floor(Math.max(0, dmg) / 2), a); }
    }
    if (a.def && a.def.sport && dealt > 0) { addFlame(a, 1); log("foe", nm(a) + " roars with laughter: +1 Flame (Sport)."); }
    if (o.share && alive(byId(o.share))) damage(byId(o.share), Math.max(0, dmg), a);
    struckBy(a, "strike");
    if (a.def && a.def.fx) await foeStruck(a, t, w, o, dealt);
    if (o.declared && a.creed === "Royalty") { addFlame(a, 2); log("pc", nm(a) + " takes 2 Flame back from the Declared hit (Royalty)."); }
    if (alive(t)) {
      if (a.has && a.has["Coated Edge"]) setStatus(t, "Poisoned", 99, a);
      if (a.def && a.def.poison) setStatus(t, "Poisoned", 99, a);
      if (a.coated) { a.coated = false; setStatus(t, "Poisoned", 99, a); if (S(t, "Poisoned")) log("pc", "The coated blade leaves " + nm(t) + " <b>Poisoned</b>."); }
      if (a.def && a.def.weaken) { setStatus(t, "Weakened", 1, a); log("foe", nm(t) + " is Weakened by the cleaver."); }
      if (a.def && a.def.grab) { setStatus(t, "Immobile", 1, a); log("foe", nm(t) + " is grabbed: Immobile."); }
      if (a.def && a.def.chainsaw) { setStatus(t, "Vulnerable", 1, a); log("foe", "The chain-blade bites: " + nm(t) + " is Vulnerable."); }
      if (a.def && a.def.jaws && band(a, t) === 0 && !t.heldBy && !shrugsOff(t, "Immobile") && !(hunts(t) && gimmune(t, "Immobile"))) { t.heldBy = a.id; a.holding = t.id; t.st.Immobile = { left: 99 }; log("foe", nm(a) + "'s jaws lock on " + nm(t) + ": held."); }
      if (a.def && a.def.knuckle) await pushAway(t, a);
      if (o.onHit) o.onHit(t);
      // a crit with a Smashing weapon may knock the target back one band, free
      if (r.crit && a.smashing && alive(t) && !S(t, "Immobile")) {
        var kb = awayCell(t, a, true);
        if (kb) {
          // the player picks the hex (or none); otherwise only into a hazard
          if (a.ctrl === "me" && asks()) kb = await pushPick(t, a, { optional: true, title: "Knockback: " + t.name });
          else if (!feat(kb.c, 0, "hazard", t)) kb = null;
          if (kb && alive(t)) { log("pc", nm(a) + "'s blow knocks " + nm(t) + " back."); moveAway(t, a, 1, true, true, kb); }
        }
      }
    }
    return dealt;
  }

  async function gambit(a, t, cost, label, effect, o) {
    o = o || {};
    if (cost && t.gp && t.gp.length && a.side !== t.side) { var gx = gsum(t, "gambitCost", null, a, {}); if (gx.n) { cost += gx.n; log("pc", "It costs " + nm(a) + " " + gx.n + " more Flame (" + esc(gx.why.join(", ")) + ")."); } }
    gunSpin(a, t);
    if (a.drawN) dropDraw(a, "lets the arrow go for " + esc(label));
    a.F = Math.max(0, a.F - cost);
    if (cost > 0) gainHalo(a);
    if (G.turn && G.turn.u === a && G.turn.bloodF) { if (gtag(a, "bloodAny")) bloodSpent(a, cost); else G.turn.bloodF = 0; }
    if (a.autoGambit) {
      a.autoGambit = false;
      noteAttack(a, t, "gambit");
      log("roll", nm(a) + " uses " + esc(label) + " on " + nm(t) + ": it hits automatically (Make an Example).");
      await effect(t); return { hit: true };
    }
    o.move = label;
    var rx = await reactions(a, t, "gambit", o);
    t = rx.t;
    noteAttack(a, t, "gambit");
    if (rx.miss || rx.cancel) { log("info", esc(label) + " misses."); rx.after.forEach(function (f) { f(); }); await eyeMiss(a, o); return { hit: false }; }
    var ro = Object.assign({}, o, { defBonus: rx.defBonus, curseX: rx.curse, curseWhy: rx.curseWhy, worse: rx.worse });
    var r = rollAttack(a, t, "gambit", ro);
    log("roll", nm(a) + " uses " + esc(label) + " on " + nm(t) + ": " + r.txt + " — " + (r.hit ? "<b>hit</b>" : "miss") + ".");
    await pause(350);
    if (r.hit) {
      var hxG = await gIntHit(a, t, "gambit", o, r, 0, ro);
      r = hxG.r; t = hxG.t;
      if (hxG.miss) r = Object.assign({}, r, { hit: false });
      rx.after = rx.after.concat(hxG.after);
    }
    if (r.hit) { noteHit(a, t); await effect(t); }
    else { gAllyTrig(a, "allyMiss"); a.F = Math.max(0, a.F - 1); if (rx.likeWater) moveAway(t, a, 1, true); if (t.gp) gtrig(t, "missed", a, gctx(t, a, "gambit", {})); gMissHurt(a, t, o); await eyeMiss(a, o); await driftMiss(t, a, "gambit", 0); prideMiss(t, a); await gIntMissed(a, t, "gambit", o, rx); }
    rx.after.forEach(function (f) { f(); });
    return r;
  }

  // ------------------------------------------------------------ movement
  function foesAtClose(u) { return enemies(u).filter(function (e) { return band(e, u) === 0; }); }
  function canMove(u, teleport, slip) {
    if (!teleport && !slip && u.gp && u.gp.length && foesAtClose(u).length && gtag(u, "noWithdraw")) return "you can't Withdraw in this stance";
    if (!teleport && !slip && u.drawN && foesAtClose(u).length && !gflag(u, "freeWithdraw")) return "you can't Withdraw while you hold a draw";
    if (!teleport && !slip && gaveUp(u, "Fear") && foesAtClose(u).length) return "you gave up Fear: you can't Withdraw";
    if (S(u, "Immobile") && !teleport) return "Immobile";
    if (u.heldBy && !teleport) return "held";
    if (u.planted && !teleport) return "the standard is planted";
    if (ffx(u).rooted) return "it can't move";
    if (!teleport && u.stopNo && G.turn && G.turn.no === u.stopNo) return "stopped";
    if (teleport && S(u, "Knotted")) return "can't teleport";
    return null;
  }
  function moveAway(t, from, n, free, push, to) {
    if (!alive(t)) return;
    if (push && from.gp && from.gp.length) n += gsum(from, "pushMore", null, t, {}).n; // Driving Force
    if (push && S(t, "Immobile")) return;
    if (push && (ffx(t).steady || ffx(t).rooted)) { log("info", nm(t) + " can't be pushed."); used(t, ["steady", "rooted"]); return; }
    if (push && centred(t)) { log("pc", nm(t) + " doesn't move: the centre holds."); return; }
    if (push && t.gp && gpushImmune(t, from)) { log("pc", nm(t) + " can't be pushed."); return; }
    var moved = false, np = null, over = push && t.side !== from.side && gtag(from, "cliff") && (t.kind !== "elite" || from.inWave && !!from.has["Wave Off the Mountain"]) && t.kind !== "Legend";
    for (var i = 0; i < n; i++) {
      var ac = i === 0 && to ? to : awayCell(t, from, push);
      if (!ac) { if (over && band(t, from) >= 4) { log("pc", nm(t) + " is driven right out of the fight (Cliff Edge)."); defeat(t, from); return; } break; } var pz = t.pos; setCell(t, ac.c, ac.r); np = ac; moved = true; zoneEnter(t, pz, ac.c); if (!alive(t)) return;
    }
    if (!moved && push) log("info", nm(t) + " has nowhere further to be pushed.");
    if (moved) {
      if (t.heldBy) releaseHold(t);
      if (push) { t.fx = { kind: "push", at: Date.now() }; t.stillN = 0; }
      log("info", nm(t) + (push ? " is pushed" : " moves") + " to " + bandName(band(t, from)) + " from " + nm(from) + ".");
      var hz = push && feat(np.c, np.r, "hazard", t);
      if (over && falls(hz)) { log("pc", nm(t) + " goes over the edge: " + esc(hz.name.toLowerCase()) + " (Cliff Edge). They're out of the fight."); defeat(t, from); return; }
      if (hz) {
        var hd = Math.max(2, hz.dmg || 2);
        if (from.gp && from.gp.length) {
          var hs = gmatch(from, "hazPushSet", null, t, {})[0], hp2 = gsum(from, "hazPush", null, t, {});
          if (hs) hd = Math.max(hd, gv(hs.n, from));
          if (hp2.n) hd += hp2.n;
        }
        log("dmg", nm(t) + " is shoved into the " + esc(hz.name.toLowerCase()) + " (" + featLabel(hz) + ").");
        damage(t, hazHurt(t, hd, hz), from);
        if (hazOf(hz).prone && alive(t)) { setStatus(t, "Prone", 1, from); log("info", nm(t) + " lands Prone."); }
      }
      // Crushing Return: pushed into another foe, both are hurt
      var pc = push && from.gp && from.gp.length && gmatch(from, "pushCrash", null, t, {})[0];
      var other = pc && G.units.filter(function (x) { return x !== t && x.side === t.side && alive(x) && x.pos === t.pos; })[0];
      if (other) { var cd = gv(pc.n, from); log("dmg", nm(t) + " crashes into " + nm(other) + " (" + esc(pc.src) + ")."); damage(t, cd, from); damage(other, cd, from);
        [t, other].forEach(function (q) { (pc.st || []).concat(q === other ? pc.st2 || [] : []).forEach(function (st) { if (alive(q)) { setStatus(q, st, 1, from); if (S(q, st)) log("pc", nm(q) + " is " + st + "."); } }); }); }
    }
  }
  // Disarm (combat.md): Weakened until it spends an action to recover its weapon
  function disarm(x, by) {
    if (gimmune(x, "Disarmed")) { log("pc", nm(x) + " can't be Disarmed."); return; }
    setStatus(x, "Weakened", 99, by);
    if (x.st.Weakened) { x.st.Weakened.disarm = true; log("info", nm(x) + " is <b>Disarmed</b>: Weakened until it spends an action to recover its weapon."); }
  }
  // Pull (combat.md): drag one band toward the puller; into a hazard, 2 damage
  function pullToward(t, by) {
    if (!alive(t) || S(t, "Immobile")) { log("info", nm(t) + " can't be moved."); return; }
    if (centred(t)) { log("pc", nm(t) + " doesn't move: the centre holds."); return; }
    if (t.gp && gpushImmune(t, by) || ffx(t).steady || ffx(t).rooted) { log("info", nm(t) + " can't be pulled."); used(t, ["steady", "rooted"]); return; }
    var d0 = dist(t.pos, by.pos), best = null, bs = 1e9;
    links(t.pos).forEach(function (z) {
      if (dist(z, by.pos) >= d0) return;
      var sc = feat(z, 0, "hazard", t) ? 0 : 1;
      if (sc < bs) { bs = sc; best = z; }
    });
    if (best === null) { log("info", nm(t) + " has nowhere closer to be pulled."); return; }
    if (t.heldBy) releaseHold(t);
    var pz0 = t.pos;
    setCell(t, best);
    zoneEnter(t, pz0, best);
    t.stillN = 0;
    t.fx = { kind: "push", at: Date.now() };
    log("info", nm(t) + " is dragged to " + bandName(band(t, by)) + " from " + nm(by) + ".");
    var hz = feat(best, 0, "hazard", t);
    if (hz) { log("dmg", nm(t) + " is dragged into the " + esc(hz.name.toLowerCase()) + "."); damage(t, hazHurt(t, 2, hz), by); }
  }
  // Command Matter: take away the cover a foe hides behind, or raise some where you stand
  function commandPlan(u, t) {
    if (t && alive(t) && t.side !== u.side && band(u, t) <= 2) {
      var cv = featU(t, "cover", t);
      if (cv && !cv.by) return { z: t.pos, f: cv };
    }
    if (!featU(u, "cover", u)) return { z: u.pos, add: true };
    return null;
  }
  // a push the pusher aims (Shove, Knuckle Iron)
  async function pushAway(t, from) {
    if (!alive(t) || S(t, "Immobile")) return moveAway(t, from, 1, true, true);
    moveAway(t, from, 1, true, true, await pushPick(t, from));
  }
  // move u by dir (−1/+1) columns; returns a promise. Triggers Parting Cut.
  // Difficult: moving out of it takes the Sprint as well as the move (stepping in is free).
  // Returns why the step can't be paid for, or "" if it can (or costs nothing extra).
  function slowU(u) { if (formUp(u) || u.gp && gflag(u, "nodiff") || shadeRide(u) || ffx(u).noDiff) return null; var hz = featU(u, "hazard", u); return featU(u, "difficult", u) || (hz && hazOf(hz).slow ? hz : null); }
  function sprintFree(u) { return (riding(u) || !!(u.gp && u.gp.length) && gflag(u, "freeSprint")) && !(G.turn && G.turn.used.Sprint); } // in the saddle, or Unlimited Chariot
  // Relentless Pursuit, Scent of Blood: a free move toward a foe can ignore Withdraw
  // (and Difficult ground, unless it only smells blood)
  function pursues(u, c) {
    if (!u.gp || !u.gp.length) return null;
    var ps = gmatch(u, "pursuit", null, null, {}).filter(function (p) {
      return enemies(u).some(function (f) { return (p.of !== "bloodied" || bloodied(f)) && (p.of !== "quarry" || f.id === u.quarry && preySeen(u)) && dist(c, f.pos) < dist(u.pos, f.pos); });
    });
    return ps.length ? { diff: ps.some(function (p) { return p.of !== "bloodied"; }) } : null;
  }
  // a foe that can't walk away from a hero: Killer's Stare, Hatred Is a Leash
  function leashedBy(u, c) {
    return sideOf("pc").filter(function (p) {
      if (band(u, p) !== 0 && !(u.leash === p.id) || dist(c, p.pos) <= dist(u.pos, p.pos)) return false;
      return S(u, "Hatred") && u.hated === p.id && (u.leash === p.id || band(u, p) === 0 && gtag(p, "leash"));
    })[0];
  }
  // the Holy Plum Blossom: foes can't come into it
  // Dread Word: it can't come closer to whoever spoke it
  function feared(u, c) { return u.side === "foe" && u.fear && u.fear.map(byId).filter(function (p) { return alive(p) && dist(c, p.pos) < dist(u.pos, p.pos); })[0]; }
  function bloomBlock(u, c) { return u.side === "foe" && sideOf("pc").filter(function (p) { return p.bloomOn && dist(c, p.pos) <= 1 && band(u, p) > 1; })[0]; }
  function diffNeed(u, np, how, actsUsed) {
    var t = G.turn;
    if (!t || t.u !== u || (how !== "move" && how !== "sprint" && how !== "rush")) return "";
    var df = slowU(u); // only leaving Difficult ground (or deep water) costs extra
    if (!df) return "";
    if (how === "move") return (!t.used.Sprint && (sprintFree(u) || t.acts - (actsUsed || 0) >= 1)) ? "" : df.name + " is Difficult: you need your Sprint (and an action) as well";
    return !t.moved ? "" : df.name + " is Difficult: you need your free move as well";
  }
  function payDiff(u, np, how) {
    var t = G.turn;
    var df = t && t.u === u && slowU(u);
    if (!df) return;
    var what = df.type === "hazard" ? "the " + esc(df.name.toLowerCase().replace(/^the /, "")) : "the Difficult ground";
    if (how === "move") { if (!sprintFree(u)) t.acts--; t.used.Sprint = true; log("info", nm(u) + " uses the Sprint as well to get out of " + what + "."); }
    else if (how === "sprint" || how === "rush") { t.moved = true; log("info", nm(u) + " uses the free move as well to get out of " + what + "."); }
  }
  function markShade(u, from) {
    if (u.tpl !== "white" || !haloLit(u, 3) || (from.c === u.pos && from.r === rowOf(u))) return;
    u.shade = from;
    log("pc", nm(u) + " leaves a shade behind where they stood (Shade Left Behind).");
  }
  async function stepUnit(u, dir, how, paid) {
    var np = nextCell(u, dir);
    if (!onBoard(np.c, np.r) || (np.c === u.pos && np.r === rowOf(u))) return false;
    var from0 = { c: u.pos, r: rowOf(u) };
    // the computer's units don't walk into a hazard on their own
    if (u.ctrl === "ai" && !(gmRuns(u) && G.turn && G.turn.u === u) && how !== "teleport" && feat(np.c, np.r, "hazard", u) && !featU(u, "hazard", u) && !goneQuiet()) return false;
    if (!paid) {
      var why = diffNeed(u, np, how);
      if (why) { if (u.ctrl === "me") log("info", esc(why) + "."); return false; }
      payDiff(u, np, how);
    }
    var teleport = how === "teleport";
    // a foe stopped by an interrupt (Pin, Divided Room) goes no further
    if (u.side === "foe" && !teleport && canMove(u)) return false;
    if (u.side === "foe" && !teleport) {
      var lsh = leashedBy(u, np.c); if (lsh) { log("pc", nm(u) + " can't turn away from " + nm(lsh) + "."); return false; }
      var fr = feared(u, np.c); if (fr) { log("pc", nm(u) + " doesn't dare come closer to " + nm(fr) + "."); return false; }
      var blm = bloomBlock(u, np.c); if (blm) { log("pc", nm(u) + " can't step into the flower of holy fire around " + nm(blm) + "."); return false; }
    }
    var leaving = foesAtClose(u), high0 = !!featU(u, "high") || !!u.gp && gflag(u, "high");
    var tc = G.turn && G.turn.u === u ? G.turn : null, along = tc && u.mount ? await rideWith(u, tc, teleport) : null;
    setCell(u, np.c, np.r);
    if (circleForm(u) && u.form !== "Lam Tavern Stance" && leaving.some(function (f) { return alive(f) && band(f, u) > 0; })) loseStill(u, "steps away");
    if (along) { setCell(along, np.c, np.r); log("pc", nm(along) + " rides along with " + nm(u) + " (Room for One More)."); }
    if (tc && u.gp) { roadMile(u, tc, from0.c, np.c, teleport); rideBand(u, tc, from0.c, np.c, teleport); if (!teleport && from0.c !== np.c) driftBands(u, 1); }
    if (tc) {
      tc.drop = high0 && !featU(u, "high"); // Weightless Drop
      // Fold the Wind: two bands in one move is a teleport
      if (!teleport && how !== "sprint") { tc.walk = (tc.walk || 0) + 1; if (tc.walk === 2 && gtag(u, "foldWind")) { log("pc", nm(u) + " folds the wind: the move counts as a teleport."); gtrig(u, "teleport", null, {}); } }
    }
    if (!gtag(u, "stillKeeps")) u.stillN = 0;
    zoneEnter(u, from0.c, np.c);
    if (!alive(u)) return true;
    if (u.side === "foe" && !teleport && u.term && (u.term.what === "leave" || u.term.what2 === "leave")) breach(u, "leaves its place");
    if (!alive(u)) return true;
    if (u.side === "pc" && !teleport) gRam(u);
    if (teleport) markShade(u, from0);
    if (u.holding) { var h = byId(u.holding); if (h && band(h, u) > 0) { releaseHold(h); log("info", nm(u) + " lets go of " + nm(h) + "."); } }
    if (alive(u)) await fireReady(u);
    if (!alive(u)) return true;
    if (!teleport && how !== "slip" && leaving.length) {
      // a Withdraw: Parting Cut from any Cutter left behind
      for (var i = 0; i < leaving.length; i++) {
        var c = leaving[i];
        if (c.tpl === "cutter" && alive(c) && c.intReady && !S(c, "Sealed") && !S(c, "Stunned")) {
          var go;
          var maxw = c.F, g = guardOf(u, c);
          if (maxw < Math.max(1, g)) continue;
          if (c.ctrl === "me" && asks()) go = await askModal(c, "Reaction", nm(u) + " Withdraws from " + nm(c) + ".", [{ label: "Parting Cut: Strike it (wager " + maxw + ")", text: TEXT["Parting Cut"], v: true }, { label: "Let it go", v: null }]);
          else go = true;
          if (go) {
            c.intReady = false;
            var back = { c: u.pos, r: rowOf(u) }; setCell(u, c.pos, rowOf(c));
            log("pc", nm(c) + " cuts as " + nm(u) + " leaves (Parting Cut).");
            await strike(c, u, maxw, { label: "Parting Cut", noClash: false });
            if (alive(u)) setCell(u, back.c, back.r);
          }
        }
      }
    }
    await gIntMove(u, from0, leaving, how);
    if (u.side === "pc" && alive(u)) await foeWatch(u, from0);
    return true;
  }

  // ------------------------------------------------------------ turns
  function startTurn(u) {
    u.intReady = true;
    u.everActed = true;
    u.gateOn = false;
    if (G.traps) G.traps = G.traps.filter(function (tr) { return !(tr.till && tr.by === u.id); });
    u.kettle = null;
    u.bandsLast = u.bandsTurn || 0;
    u.movedTurn = false; u.bandsTurn = 0; u.circled = false; u.bloomOn = false;
    u.defBonus = 0; u.armorBonus = 0; u.tempDef = 0; u.fallOn = false;
    if (u.solid) { u.solid = false; if (gtag(u, "drift")) log("pc", nm(u) + " is light again."); }
    if (u.lifeCut) { u.lifeCut.on = true; u.gdecl = { why: "The Life Cut" }; }
    if (u.side === "foe" && !S(u, "Concealed") && !(u.def && u.def.invisible)) u.wasSeen = true;
    if (u.unfocused) { u.unfocused = false; if (S(u, "Exposed") && u.st.Exposed.focus) delete u.st.Exposed; }
    if (u.st.Overextended) delete u.st.Overextended;
    if (u.st.Guarded) delete u.st.Guarded;
    if (u.st.Ready) delete u.st.Ready;
    u.readyOn = null;
    u.ward = false;
    G.units.forEach(function (x) {
      if (x.lent && x.lent.by === u.id && x.lent.round) endLoan(x, "One Stone is over");
      if (x.shieldBy === u.id) x.shieldBy = null;
      if (x.halfBy === u.id) { x.halfBy = null; x.halfWhy = null; }
      if (x.wide === u.id) x.wide = null;
      if (x.zeroBy === u.id) { x.zeroBy = null; x.zeroWhy = null; }
      if (x.noFlameBy === u.id) x.noFlameBy = null;
      if (x.stripBy === u.id) x.stripBy = null;
      if (x.noIntBy === u.id) x.noIntBy = null;
      if (x.st.Sealed && x.st.Sealed.shake === u.id) shakeOff(x);
    });
    u.taunt = null;
    gExpire(u, "next");
    if (u.noFirstFlame) u.noFirstFlame = false; else addFlame(u, u.kind === "mob" ? 1 : flamePerTurn(u));
    if (royal(u)) { addFlame(u, 1); log("pc", nm(u) + " has nothing left but this: +1 Flame (The First Step to Royalty)."); }
    if (u.will) u.will = Math.min(6, u.will + 1);
    // Sanctuary: allies who start their turn on holy ground
    (G.wards || []).forEach(function (w) {
      var by = byId(w.by);
      if (!w.vig || !by || by === u || by.side !== u.side || w.z.indexOf(u.pos) < 0 || !(u.vig < u.vigmax)) return;
      var wv = given(u, by, w.vig); u.vig = Math.min(u.vigmax, u.vig + wv); log("pc", nm(u) + " gains " + wv + " vigor on holy ground (" + esc(w.name) + ").");
    });
    if (u.def && u.def.drinkingSong && u.bodies >= 6) { addFlame(u, 1); log("foe", nm(u) + " sings: +1 Flame (Drinking Song)."); }
    if (u.def && u.def.fx && u.side === "foe") foeStart(u);
    if (u.swallowDmg && u.heldBy && alive(u)) { log("dmg", nm(u) + " is being eaten alive."); damage(u, u.swallowDmg, byId(u.heldBy)); }
    if (u.pillar) u.pillar = false;
    if (S(u, "Poisoned") && alive(u)) { log("dmg", nm(u) + " suffers the poison."); var ven = byId(u.st.Poisoned.src); damage(u, ven && gtag(ven, "venomTier") ? ven.T : 1, null); }
    if (u.has && u.has["Still Mind"] && alive(u) && !foesAtClose(u).length) { addFlame(u, 1); log("pc", nm(u) + " breathes before the cut: +1 Flame (Still Mind)."); }
    [["Poisoned", "venomDrain", "the poison"], ["Prone", "heel", "a heel on its neck"]].forEach(function (q) {
      var by = S(u, q[0]) && byId(u.st[q[0]].src);
      if (by && by !== u && alive(u) && u.F > 0 && gtag(by, q[1])) { u.F -= 1; log("pc", nm(u) + " loses 1 Flame to " + q[2] + " (" + nm(by) + ")."); }
    });
    // Bear Hug: a held foe is crushed at the start of its turns
    var hug = u.heldBy && byId(u.heldBy), hd = hug && hug.gp && alive(u) ? gmatch(hug, "holdDmg", null, u, {})[0] : null;
    if (hd) { log("pc", nm(hug) + " crushes " + nm(u) + " (" + esc(hd.src) + ")."); damage(u, gv(hd.n, hug), hug); }
    if (u.gp && u.gp.length && alive(u)) gtrig(u, "turn", null, {});
    if (u.has && u.has["Ringside Crowd"] && alive(u) && foesAtClose(u).length > 1) { addHalo(u, 1); log("pc", nm(u) + " has a crowd: +1 Halo (Ringside Crowd)."); }
    var hugger = u.heldBy && byId(u.heldBy);
    if (hugger && alive(hugger) && hugger.has && hugger.has["Bear Hug"] && alive(u)) { log("pc", nm(hugger) + " squeezes " + nm(u) + " (Bear Hug)."); damage(u, hugger.T, hugger); }
    if (u.tpl === "angel" && u.T >= 3 && haloLit(u, 3)) {
      var warm = sideOf("pc").filter(function (x) { return x !== u && !x.crew && band(x, u) <= 1 && x.vig < x.vigmax; });
      warm.forEach(function (x) { x.vig += 1; });
      if (warm.length) log("pc", nm(u) + "'s burning emblem warms " + warm.map(nm).join(", ") + ": +1 vigor.");
    }
    if (u.kind === "Legend" && !u.roundFlags.cleared) {
      // once a round, a Legend clears one status that has had at least one of its turns
      var old = Object.keys(u.st).filter(function (s0) { return bad(s0) && u.st[s0].seen; })[0];
      if (old) { u.roundFlags.cleared = true; clearStatus(u, old); log("foe", nm(u) + " shrugs off " + old + "."); }
      Object.keys(u.st).forEach(function (s0) { u.st[s0].seen = true; });
    }
    var acts = S(u, "Stunned") ? 0 : S(u, "Dazed") ? 1 : 2;
    if (acts > 1 && winded(u)) { acts = 1; log("pc", nm(u) + " is winded: one action, a curse on attacks and no Edge from Sword Hand."); }
    if (u.slowStart) { u.slowStart = false; acts = Math.min(acts, 1); } // Cut Before the Bow
    return acts;
  }
  function endTurn(u) {
    if (G.turn && G.turn.u === u) BAG.goldEnd(G.turn);
    if (u.roundFlags) delete u.roundFlags.aim;
    if (G.turn && G.turn.u === u && !G.turn.bonus) armTires(u);
    if (u.gp && u.gp.length && alive(u)) {
      var mine = G.turn && G.turn.u === u;
      G.orbited = 0;
      gtrig(u, "turnEnd", null, {});
      if (G.orbited >= 2 && gtag(u, "bladesDrink")) drinkBlades(u, G.orbited);
      if (mine) {
        bloodSpent(u, 0);
        u.petalTo = null; u.turnsDone = (u.turnsDone || 0) + 1; u.atkLast = !!(G.turn.struck || G.turn.pressed);
        if (u.lifeCut && u.lifeCut.on) { u.lifeCut = null; u.gdecl = null; log("info", nm(u) + "'s borrowed moment is over (The Life Cut)."); }
        // Borrowed Face: newly hidden, wearing the face of someone a foe trusts
        var face = S(u, "Concealed") && !G.turn.hid0 && gtagRec(u, "borrowed"), fooled = face && nearestFoe(u);
        if (fooled) { onceUse(u, face); fooled.noAtkOn = { id: u.id, no: G.turnNo || 0 }; log("pc", nm(u) + " steps out wearing a face " + nm(fooled) + " trusts: its next attack must be on someone else (Borrowed Face)."); }
      }
      if (mine && !u.movedTurn) u.stillN = Math.min(9, (u.stillN || 0) + 1);
      if (mine && gtag(u, "hesitation") && !G.turn.struck && !u.movedTurn && foesAtClose(u).length && u.F > 0) { u.F -= 1; log("pc", nm(u) + " hesitated with a foe at Close: loses 1 Flame (Law of Shape)."); }
      if (mine && u.loan) { if (!G.turn.struck) { u.F = Math.max(0, u.F - u.loan); log("pc", nm(u) + " spilled no blood on the first turn: loses " + u.loan + " Flame (Blood Before Breakfast)."); } u.loan = 0; }
    }
    if (alive(u)) circleEnd(u);
    if (alive(u) && G.turn && G.turn.u === u && !G.turn.bonus) huntEnd(u);
    if (alive(u) && !(G.turn && G.turn.bonus)) foeEnd(u);
    if (u.oath && !(G.turn && G.turn.bonus)) palmEnd(u);
    if (u.mount && alive(u) && G.turn && G.turn.u === u) rideEnd(u);
    if (u.side === "foe" && alive(u)) sideOf("pc").forEach(function (p) {
      if (!p.gp || !p.gp.length || !alive(u)) return;
      gmatch(p, "endHurt", null, u, {}).forEach(function (c) { if (alive(u)) { log("pc", nm(u) + " burns in the light around " + nm(p) + " (" + esc(c.src) + ")."); damage(u, gv(c.n, p), p); } });
    });
    if (!(G.turn && G.turn.bonus)) {
      gExpire(u, "endnext"); u.fear = null;
      if (u.term && u.term.till === "turn" && !(u.term.turns > 1 && u.term.turns--)) u.term = null;
      if (u.noAtkOn && (u.noAtkOn.no || 0) < (G.turn ? G.turn.no : 0)) u.noAtkOn = null;
    }
    u.struckLast = !!(G.turn && G.turn.u === u && G.turn.struck);
    if (!(G.turn && G.turn.bonus)) u.eyeHit = false;
    if (u.has && u.has["Hunter's Patience"] && alive(u) && !u.roundFlags.hitQuarry && alive(byId(u.quarry))) {
      var more = (u.patience || 0) < u.T * (gtag(u, "patience2") ? 2 : 1);
      if (more) { u.patience = (u.patience || 0) + 1; addFlame(u, 1); }
      u.patEdge = Math.min(u.T, (u.patEdge || 0) + 1);
      log("pc", nm(u) + " waits for the moment: " + (more ? "+1 Flame, and " : "") + "+" + u.patEdge + " Edge on the next Strike against the Quarry (Hunter's Patience).");
    }
    var hz = alive(u) && featU(u, "hazard", u);
    if (hz && hazOf(hz).lasting) { log("dmg", nm(u) + " ends the turn in the " + esc(hz.name.toLowerCase().replace(/^the /, "")) + " (" + featLabel(hz) + ")."); damage(u, hazHurt(u, hz.dmg || 2, hz), null); }
    Object.keys(u.st).forEach(function (s) {
      var x = u.st[s];
      if (x.left >= 50) return;
      x.left -= 1;
      if (x.left <= 0 && !x.hold) { delete u.st[s]; if (s === "Hatred") { u.hated = null; u.leash = null; } }
    });
  }

  // Blades That Drink: a storm of cuts feeds you
  function drinkBlades(u, n) { var v = Math.min(n, u.vigmax - u.vig); if (v > 0) { u.vig += v; log("pc", nm(u) + " drinks from " + n + " wounds: +" + v + " vigor (Blades That Drink)."); } }
  // the weapons around you catch a foe: Armor counts, as for any damage
  function orbit(u, f, n, why) {
    var bl = bloodyTo(u, f), keystone = u.has && u.has["Crushing Weight"], pressed = G.turn && G.turn.u === u && G.turn.pHit && G.turn.pHit[f.id];
    n = Math.max(0, n - Math.max(0, armorOf(f) - (keystone ? 1 : 0))) + (gtag(u, "orbitBlood") && bl ? 1 : 0) + (gtag(u, "orbitPressed") && pressed ? 1 : 0);
    log("pc", nm(f) + " is caught" + why + ".");
    if (damage(f, n, u) > 0) {
      G.orbited = (G.orbited || 0) + 1;
      if (bl && gtag(u, "orbitDrain") && u.vig < u.vigmax) { u.vig += 1; log("pc", nm(u) + " drinks: +1 vigor (Blood Draining Sword Soul)."); }
    }
    if (!alive(f) && gtag(u, "orbitDrink") && u.HP < u.maxHP) { var h = Math.min(u.T, u.maxHP - u.HP); u.HP += h; log("pc", nm(u) + " regains " + h + " HP (Devil-King's Thirst)."); }
  }
  function newTurnCtx(u, acts, bonus) {
    G.turnNo = (G.turnNo || 0) + 1;
    return { u: u, no: G.turnNo, acts: acts, moved: !!bonus, pressed: false, struck: false, used: {}, pressHits: 0, extraMove: 0, halfStep: 0, bonus: !!bonus, hid0: S(u, "Concealed") };
  }

  // ------------------------------------------------------------ undo
  // While it's your turn, each move or action you take first saves the fight.
  // Undo puts the last one back. Ending your turn saves the whole fight too,
  // so Undo can reach back past End turn, through the foes' turns that
  // followed, to the moment before you ended it (the last few turns). The
  // dice that were rolled are kept for whatever you do next.
  var UNDO_G = ["roundAttacked", "roundShaken", "bossPile", "clashRound", "firstBlood", "extraTurn", "stats", "moments", "traps", "turnNo", "coinBy", "wards"];
  var HIST_MAX = 5;
  function unitsJson() { return JSON.stringify(G.units.map(function (u) { var c = Object.assign({}, u); delete c.def; delete c.fx; return c; })); }
  function featsJson() { return JSON.stringify(G.enc.Z.map(function (z) { return z.feats || []; })); }
  function snapshot(label) {
    if (!G || !G.turn) return null;
    if (!G.undo || G.undo.turn !== G.turn) G.undo = { turn: G.turn, list: [] };
    var t = Object.assign({}, G.turn); delete t.u;
    var g = {}; UNDO_G.forEach(function (k) { g[k] = G[k]; });
    var snap = {
      label: label, units: unitsJson(), feats: featsJson(),
      turn: JSON.stringify(t), g: JSON.stringify(g), log: G.log.slice(), logN: G.logN || 0, rngAt: RNG.log.length, sel: UI.sel
    };
    G.undo.list.push(snap);
    return snap;
  }
  // a move or action that did nothing (it only refused) isn't worth an undo
  function dropIfIdle(snap) {
    if (!snap || !G.undo || G.undo.list[G.undo.list.length - 1] !== snap || (G.logN || 0) !== snap.logN) return;
    var t = Object.assign({}, G.turn); delete t.u;
    if (JSON.stringify(t) === snap.turn && unitsJson() === snap.units && featsJson() === snap.feats) G.undo.list.pop();
  }
  // put the units, the ground and the fight's counters back as a snapshot had them
  function restoreUnits(json) {
    var byI = {}; G.units.forEach(function (u) { byI[u.id] = u; });
    G.units = JSON.parse(json).map(function (c) {
      var u = byI[c.id];
      if (!u) return c;
      Object.keys(u).forEach(function (k) { if (k !== "def") delete u[k]; });
      return Object.assign(u, c);
    });
  }
  function restoreFeats(json) { JSON.parse(json).forEach(function (fs, i) { if (G.enc.Z[i]) G.enc.Z[i].feats = fs; }); }
  function inTurnUndo() { return !!(G.waiting && G.waiting.kind === "act" && G.undo && G.undo.turn === G.turn && G.undo.list.length); }
  function canUndo() {
    if (!G || G.over || G.busy || !G.waiting || UI.modal || UI.pushPick) return false;
    // a shared fight: only your own turn, and never back past End turn (that would undo other people's turns)
    if (NET.on) return NET.guest ? !!(G.undoL && myWait()) : !!(inTurnUndo() && G.turn.u && mineU(G.turn.u));
    if (inTurnUndo()) return true;
    return !!(G.hist && G.hist.length && (G.waiting.kind === "act" || G.waiting.kind === "choose") && !(G.turn && G.turn.u && (G.turn.u.crew || G.turn.u.lieut)));
  }
  function undoLabel() {
    if (NET.guest) return G.undoL;
    if (inTurnUndo()) return G.undo.list[G.undo.list.length - 1].label;
    var h = G.hist[G.hist.length - 1];
    return "End turn (back to " + h.name + "'s turn, round " + h.round + ")";
  }
  function undo() {
    if (!canUndo()) return;
    if (NET.guest) { NET.act({ k: "undo" }); return; }
    if (!inTurnUndo()) return undoEnd();
    var s = G.undo.list.pop();
    restoreUnits(s.units);
    restoreFeats(s.feats);
    var t = G.turn;
    Object.keys(t).forEach(function (k) { if (k !== "u") delete t[k]; });
    Object.assign(t, JSON.parse(s.turn));
    Object.assign(G, JSON.parse(s.g));
    G.log = s.log; G.logN = s.logN;
    RNG.queue = RNG.log.slice(s.rngAt).concat(RNG.queue);
    RNG.log.length = s.rngAt;
    if (localU(G.turn.u)) { UI.sel = s.sel; UI.pending = null; UI.card = null; }
    log("info", "↶ Took back: " + esc(s.label) + ".");
    G.logN = s.logN;
  }
  // End turn saves the fight: the hero's turn as it stood, and its own undo list
  function checkpoint() {
    if (!G || !G.turn || !G.turn.u || G.turn.bonus || G.turn.u.crew || G.turn.u.lieut || G.turn.u.ctrl !== "me") return;
    var t = Object.assign({}, G.turn); delete t.u;
    var g = { round: G.round, side: G.side };
    UNDO_G.forEach(function (k) { g[k] = G[k]; });
    G.hist = (G.hist || []).concat([{
      uid: G.turn.u.id, name: G.turn.u.name, round: G.round, units: unitsJson(), feats: featsJson(), turn: JSON.stringify(t), g: JSON.stringify(g),
      log: G.log.slice(), logN: G.logN || 0, rngAt: RNG.log.length, sel: UI.sel, undo: G.undo && G.undo.turn === G.turn ? G.undo.list.slice() : []
    }]).slice(-HIST_MAX);
  }
  function undoEnd() {
    var h = G.hist.pop();
    G.token = {}; // the turns that followed are dropped; the loop starts again inside this one
    G.waiting = null;
    restoreUnits(h.units);
    restoreFeats(h.feats);
    var g = JSON.parse(h.g);
    UNDO_G.forEach(function (k) { G[k] = g[k]; });
    G.round = g.round; G.side = g.side; G.over = null; G.extraTurn = g.extraTurn;
    var u = byId(h.uid);
    G.turn = Object.assign(JSON.parse(h.turn), { u: u });
    G.undo = { turn: G.turn, list: h.undo };
    G.log = h.log; G.logN = h.logN;
    RNG.queue = RNG.log.slice(h.rngAt).concat(RNG.queue);
    RNG.log.length = h.rngAt;
    UI.sel = h.sel; UI.pending = null; UI.card = null; UI.sheet = null;
    fxQueue.length = 0; if (fxLayer) fxLayer.textContent = "";
    log("info", "↶ Took back the end of " + nm(u) + "'s turn and everything after it.");
    G.logN = h.logN;
    runGame(true, u).catch(function (e) { console.error(e); log("info", "Something went wrong: " + esc(e.message)); render(); });
  }
  function looseCrew() {
    UI.pending = null;
    if (NET.guest) { NET.act({ k: "loose", sel: UI.sel }); return; }
    G.turn.crewAuto = true; G.waiting.resolve();
  }
  function endMine() { if (!G.waiting || G.waiting.kind !== "act" || G.busy) return; UI.pending = null; if (NET.guest) { NET.act({ k: "end", sel: UI.sel }); return; } checkpoint(); G.waiting.resolve(); }
  function undoBtn(cls) {
    if (!canUndo()) return "";
    return '<button type="button" class="kp-btn ' + (cls || "") + ' kp-undo" data-cmd="undo" title="' + esc("Take back: " + undoLabel() + ". Any dice it rolled stay rolled.") + ' (U)" aria-keyshortcuts="U Control+Z">↶ Undo</button>';
  }

  // ------------------------------------------------------------ save and resume
  // The fight is saved in this browser between turns, so a reload picks it up
  // again at the start of the turn that was being played.
  var FIGHT_KEY = "ksbd-play-fight-v3";
  function saveFight() {
    if (TUT.on || NET.guest) return; // it would replace a real fight waiting to be resumed
    try {
      if (!G || G.over) { localStorage.removeItem(FIGHT_KEY); return; }
      var units = G.units.map(function (u) { var c = Object.assign({}, u); if (c.def) { c.defKey = c.key; delete c.def; } delete c.fx; return c; });
      localStorage.setItem(FIGHT_KEY, JSON.stringify({
        enc: G.enc.id, mons: G.mons, built: G.enc.built ? FIGHTS.pack(G.enc) : undefined, camp: G.camp || undefined, mapRef: G.enc.mapRef, map: G.enc.mapRef ? { name: G.enc.mapName, map: G.enc.map } : undefined, round: G.round, gm: G.gm || "", hide: !!G.hide, shown: G.shown || {}, side: G.side || "pc", units: units, log: G.log.slice(-200), stats: G.stats, moments: G.moments,
        roundAttacked: G.roundAttacked, bossPile: G.bossPile, clashRound: G.clashRound, firstBlood: G.firstBlood, traps: G.traps || [], wards: G.wards || [], turnNo: G.turnNo || 0,
        feats: G.enc.Z.map(function (z) { return z.feats || []; }), at: Date.now()
      }));
    } catch (e) { /* no storage */ }
  }
  function dropFight() { try { localStorage.removeItem(FIGHT_KEY); } catch (e) { /* no storage */ } }
  function savedFight() { try { return JSON.parse(localStorage.getItem(FIGHT_KEY) || "null"); } catch (e) { return null; } }
  function resumeFight(from) {
    var d = from || savedFight();
    if (!d) return;
    MONS.lend(d.mons);
    var enc = d.built ? FIGHTS.unpack(d.built) : MAPS.withMap(findEnc(d.enc), d.mapRef, d.map);
    if (!enc) { localStorage.removeItem(FIGHT_KEY); return; }
    G = { camp: CAMP.resume(d.camp), units: [], round: d.round, gm: d.gm || "", hide: !!d.hide, shown: d.shown || {}, mons: d.mons, log: d.log || [], enc: enc, over: null, turn: null, waiting: null, busy: false, token: {}, stats: d.stats || {}, moments: d.moments || [],
      roundAttacked: d.roundAttacked || {}, bossPile: d.bossPile, clashRound: d.clashRound, firstBlood: d.firstBlood, side: d.side, traps: d.traps || [], wards: d.wards || [], turnNo: d.turnNo || 0, hist: [] };
    enc.Z.forEach(function (z, i) { z.feats = d.feats && d.feats[i] ? d.feats[i] : z.feats0.slice(); });
    var maxId = 0;
    d.units.forEach(function (c) {
      if (c.defKey) { c.def = FOES[c.defKey]; delete c.defKey; }
      maxId = Math.max(maxId, +String(c.id).slice(1) || 0);
      G.units.push(c);
    });
    uid = maxId;
    BAG.wore(G.units); BAG.late(G.units, +d.at || 0);
    registerGen();
    log("info", "Fight resumed.");
    UI.sel = null; UI.pending = null; UI.screen = "play";
    render();
    runGame(true).catch(function (e) { console.error(e); log("info", "Something went wrong: " + esc(e.message)); render(); });
  }

  // features that appear or end this round: log them, mark the moment, and show it on the map
  function sceneChanges() {
    var said = {};
    G.enc.Z.forEach(function (z) {
      (z.feats || []).forEach(function (f) {
        if (f.from === G.round) {
          var key = f.name + f.type;
          if (said[key]) return; said[key] = 1;
          var zs = G.enc.Z.filter(function (q) { return (q.feats || []).some(function (g) { return g.name === f.name && g.type === f.type; }); }).map(function (q) { return q.name; });
          log("scene", (f.say ? esc(f.say) + " " : "The scene changes. ") + "<b>" + esc(f.name) + "</b>: " + esc(zs.join(", ")) + " " + (zs.length > 1 ? "are" : "is") + " now " + ({ hazard: "a hazard", difficult: "difficult ground", conceal: "in concealment", cover: "cover", high: "high ground" }[f.type] || f.type) + (f.type === "hazard" ? " (" + (f.dmg || 2) + " damage to anyone " + (hazOf(f).lasting ? "who ends a turn there or is pushed in" : "pushed in") + ")" : "") + ".");
          if (f.ev) moment(f.say || f.name);
          fx("scene", { zone: z.i, ev: f.ev || "", text: (f.ev === "fire" ? "🔥 " : f.ev === "collapse" ? "💥 " : f.ev === "smoke" ? "🌫 " : "") + f.name });
        }
        if (f.until === G.round && !said["u" + f.name]) { said["u" + f.name] = 1; log("scene", "<b>" + esc(f.name) + "</b> is gone: no more " + featLabel(f).toLowerCase() + " at " + esc(z.name) + "."); }
      });
    });
  }

  async function runGame(resume, cont) {
    givenDepth = 0;
    var myToken = G.token;
    if (!resume) await gBefore(myToken);
    if (G.token !== myToken) return;
    while (!G.over) {
      if (!resume) {
      G.round += 1;
      spinSettle();
      gExpireRound();
      G.units.forEach(function (x) { if (x.st.Sealed && x.st.Sealed.shake && G.round > x.st.Sealed.rd + 1) shakeOff(x); });
      G.roundAttacked = {}; G.roundShaken = {};
      G.bossPile = null;
      G.units.forEach(function (u) { u.acted = 0; u.roundFlags = {}; });
      log("round", "Round " + G.round);
      sceneChanges();
      }
      render();
      var side = resume ? (G.side || "pc") : "pc";
      resume = false;
      while (!G.over) {
        await settleScars();
        if (G.token !== myToken) return;
        var pcsReady = sideOf("pc").filter(function (u) { return u.lieut ? lieutReady(u) : !u.crew && !u.acted; });
        var foesReady = sideOf("foe").filter(function (u) { return u.acted < foeTurns(u); }).sort(function (a, b) { return a.acted - b.acted; });
        // Slow Time: whoever acts last this round waits until everyone else is done
        var slow = foesReady.filter(actsLast);
        if (slow.length && (pcsReady.length || slow.length < foesReady.length)) foesReady = foesReady.filter(function (u) { return !actsLast(u); });
        if (cont) side = "pc";
        else {
          if (!pcsReady.length && !foesReady.length) break;
          if (side === "pc" && !pcsReady.length) side = "foe";
          if (side === "foe" && !foesReady.length) side = "pc";
        }
        G.side = side;
        if (!cont) saveFight();
        if (side === "pc") {
          var eager = pcsReady.filter(goesFirst);
          var u = cont || await choosePc(eager.length ? eager : pcsReady), again = !!cont;
          cont = null;
          if (G.token !== myToken) return;
          if (!u) continue;
          await takeTurn(u, 0, again);
          if (G.token !== myToken) return;
          if (u.crewId) { var crew = byId(u.crewId); if (alive(crew)) await crewTurn(crew, u); }
          for (var li = 0, ls = lieutsOf(u); li < ls.length && !G.over && G.token === myToken; li++) {
            // the first of its two turns: with the crew, on the Boss's turn
            if (alive(ls[li]) && !ls[li].acted && enemies(ls[li]).length) { ls[li].ctrl = crewCommanded(u) ? "me" : "ai"; await takeTurn(ls[li]); }
          }
          if (u.summons && !G.over && G.token === myToken) await summonTurns(u);
          if (!G.over && G.token === myToken) await gIntAfterAlly(u);
        } else {
          await pause(250);
          var fnext = await gmPick(foesReady);
          if (G.token !== myToken) return;
          if (!fnext) continue; // the last one waiting was taken out of the fight
          await foeTurn(fnext);
        }
        if (G.token !== myToken) return;
        await settleScars();
        if (G.token !== myToken) return;
        checkOver();
        side = side === "pc" ? "foe" : "pc";
      }
      checkOver();
    }
    render();
  }

  function actsLast(u) { return !!u.lastRd && u.lastRd === G.round; }
  // SILENCE, mastered: a Legend is only Sealed for a round
  function shakeOff(t) { clearStatus(t, "Sealed"); log("foe", nm(t) + " finds its voice again: it's no longer Sealed."); }
  // turns a round: an elite two (one in solo), a Legend one per hero, anyone else one
  function foeTurns(u) { return u.kind === "elite" && !u.oneTurn ? 2 : u.kind === "Legend" ? Math.max(1, G.pcCount || 1) : 1; }
  // A Lieutenant's second turn is its own, later in the round. With the Boss down, it still gets one.
  function lieutReady(l) {
    var boss = byId(l.owner);
    if (!alive(boss)) { l.ctrl = "ai"; return !l.acted; }
    l.ctrl = crewCommanded(boss) ? "me" : "ai";
    return l.acted === 1 && !l.oneTurn;
  }
  // the fight stops here: "win" or "lose", without anyone falling for it
  function callIt(how) {
    if (G.over) return;
    G.units.forEach(function (u) { if (u.heldBy) releaseHold(u); });
    if (how === "win") sideOf("foe").forEach(function (u) { u.gone = u.routed = true; });
    log("round", how === "win" ? "The game master ends the fight here: the party has won." : "The game master ends the fight here: the party has lost.");
    checkOver(how);
  }
  // held up at 0 HP by Am-Ayr and played by the computer, with no end in sight: ten rounds is enough
  function spent(u) { if (u.undFell && u.HP <= 0) u.undSince = u.undSince || G.round; else u.undSince = 0; return u.ctrl !== "me" && !!u.undSince && G.round - u.undSince >= 10; }
  function checkOver(called) {
    if (G.over) return;
    if (called === "lose") G.over = "lose"; else
    if (!sideOf("foe").length) { G.units.forEach(function (u) { if (u.undFell && !u.down) { u.down = true; u.wounds = (u.wounds || 0) + 1; u.newWounds = (u.newWounds || 0) + 1; log("dmg", "The fight is over, and " + nm(u) + " falls at last: a <b>Wound</b>."); } }); G.over = "win"; log("round", "Victory in " + G.round + " round" + (G.round > 1 ? "s" : "") + "."); }
    else if (!heroes().some(alive) || heroes().filter(alive).every(spent)) { G.over = "lose"; log("round", "Defeat. The party has fallen."); }
    if (G.over) {
      G.waiting = null;
      heroes().forEach(function (u) { if (u.beast && alive(u)) log("info", nm(u) + " is still the beast. They have to eat what they crave before they turn back, or get back any HP; play mode takes it that they do."); });
      UI.setup.wounds = UI.setup.wounds || {};
      heroes().forEach(function (u) { if (u.wounds) UI.setup.wounds[u.key] = u.wounds; });
      UI.setup.soul = UI.setup.soul || {};
      heroes().forEach(function (u) { if (u.ashes) UI.setup.soul[u.key] = u.ashes; });
      UI.setup.debt = UI.setup.debt || {};
      heroes().forEach(function (u) { UI.setup.debt[u.key] = u.debt || 0; });
      UI.setup.oath = UI.setup.oath || {};
      heroes().forEach(function (u) { if (u.oath && u.oath !== "kept") UI.setup.oath[u.key] = u.oath; });
      UI.setup.mounts = UI.setup.mounts || {};
      heroes().forEach(function (u) { if (u.mount) { var bk = UI.setup.mounts[u.key] = Object.assign({}, UI.setup.mounts[u.key]); bk.out = u.mount.HP > 0 ? 0 : u.has["Feed and Oil"] ? 2 : 1; } });
      UI.setup.halo = UI.setup.halo || {};
      heroes().forEach(function (u) { if (!u.crew) UI.setup.halo[u.key] = clamp(u.halo - 2, 0, 5); });
      if (!TUT.on) BAG.settle(heroes());
      if (G.camp) CAMP.over(G.over);
      saveSetup(); saveFight();
      render();
    }
  }

  function choosePc(ready) {
    var mine = ready.filter(function (u) { return u.ctrl === "me"; });
    if (!mine.length) return Promise.resolve(ready[0]);
    return new Promise(function (resolve) {
      G.waiting = { kind: "choose", ready: ready, resolve: function (u) { G.waiting = null; resolve(u); } };
      if (!UI.sel || !alive(byId(UI.sel)) || byId(UI.sel).side !== "foe") UI.sel = null;
      render();
    });
  }

  // Rider of the Endless Path and riding (combat.md, Mounts). u.mount is the
  // bonded mount: { kind, HP, max, up (in the saddle), pos (where it stands when
  // its rider is off it) }. u.speed is the Speed they hold. Mounts for other
  // characters, and foes that ride, are left to the table.
  var RIDER = "Rider of the Endless Path";
  function riding(u) { return !!(u && u.mount && u.mount.up && u.mount.HP > 0); }
  function shadeRide(u) { return riding(u) && u.mount.kind === "shade"; }
  // the nodes that work without the mount
  var FOOTED = { "It Knows Your Whistle": 1, "Roll with the Wreck": 1, "Get Up, Old Friend": 1 };
  function speedCap(u) { return u.has && u.has["Run Them Down"] ? 5 : 3; } // the charge's keystone
  function addSpeed(u, n) { u.speed = clamp((u.speed || 0) + n, 0, speedCap(u)); }
  // the bond: what the last fight left of it, or a fresh one
  function mountSetup(u) {
    var was = (UI.setup.mounts || {})[u.key] || {};
    u.speed = 0;
    u.mount = { kind: "", HP: 0, max: 0, up: true, pos: u.pos };
    mountKind(u, was.kind || "beast");
    if (was.out) { u.mount.HP = was.out === 2 ? Math.ceil(u.mount.max / 2) : 0; u.mount.up = was.out === 2; }
    if (riding(u) && u.has["Off the Edge of the Map"]) addSpeed(u, 3); // the road's keystone
  }
  function mountKind(u, kind) {
    var m = u.mount, full = m.HP >= m.max;
    m.kind = kind; m.max = 4 + 2 * u.T + (kind === "machine" ? u.T : 0) + (u.has["Feed and Oil"] ? u.T : 0);
    if (full) m.HP = m.max;
  }
  // +1 Defense from the saddle: foes on foot at Close without Reach, or everyone (Too Fast to Hit)
  function saddle(t, a) { return riding(t) && a && (gtag(t, "tooFast") || band(a, t) === 0 && !(a.reach > 0)) ? 1 : 0; }
  // a band ridden on your own turn: after the first, each is 1 Speed. Teleports don't count
  function rideBand(u, tc, from, to, teleport) {
    if (from === to || teleport || tc.bonus || !riding(u)) return;
    tc.rode = (tc.rode || 0) + 1;
    var n = tc.wheel || tc.rode > 1 ? 1 : 0, was = u.speed || 0; tc.wheel = 0;
    if (!n) return;
    addSpeed(u, n);
    if (u.speed > was) log("pc", nm(u) + " gathers Speed (" + u.speed + " of " + speedCap(u) + ").");
  }
  // Room for One More: who comes along, asked once a turn as you set off
  async function rideWith(u, tc, teleport) {
    if (teleport || tc.bonus || !riding(u) || !gtag(u, "roomForOne")) return null;
    if (tc.pillion === undefined) {
      var near = pressAllies(u), a = null;
      if (!near.length) return null;
      if (u.ctrl === "me" && asks()) a = await askModal(u, "Room for One More", "Take an ally at Close along as you ride this turn?", [{ label: "Ride alone", v: null }].concat(near.map(function (x) { return { label: x.name, v: x }; })));
      tc.pillion = a ? a.id : 0;
    }
    var p = tc.pillion && byId(tc.pillion);
    return p && alive(p) && band(p, u) === 0 && !p.heldBy && !S(p, "Immobile") ? p : null;
  }
  // off the mount, which stays where it is. True if the fall leaves them Prone
  function throwRider(u) {
    u.mount.up = false; u.mount.pos = u.pos; u.speed = 0;
    var ok = gtag(u, "rollWreck");
    log(u.side, nm(u) + " is thrown from the saddle" + (ok ? " and lands on their feet (Roll with the Wreck)." : "."));
    return !ok;
  }
  // the mount is hurt; at 0 it's wrecked and its rider comes off
  function mountHurt(u, n, why) {
    var m = u.mount; if (!m || m.HP <= 0 || n <= 0) return;
    var st = gtagRec(u, "stubborn"); // asked first: a wrecked mount's tree is off
    m.HP = Math.max(0, m.HP - n);
    if (m.HP > 0) st = null;
    if (st) { onceUse(u, st); m.HP = 1; }
    log("dmg", nm(u) + "'s mount takes <b>" + n + "</b> damage (" + esc(why) + "). HP " + m.HP + "/" + m.max + (st ? ": it won't go down (Stubborn Thing)" : "") + ".");
    if (m.HP > 0) return;
    log("dmg", nm(u) + "'s mount is <b>wrecked</b>: out of action until a long rest."); moment(u.name + "'s mount was wrecked.");
    if (!m.up || !throwRider(u)) return;
    damage(u, 2, null);
    if (alive(u) && u.HP > 0) setStatus(u, "Prone", 1, null);
  }
  // Nothing Kills It: the mount goes instead of you, for all your Flame
  function rideSaves(u) { return riding(u) && u.F >= 3 && u.mount.HP * 2 > u.mount.max ? gtagRec(u, "nothingKills") : null; }
  function rideSave(u, c, src) {
    var home = gtag(u, "carryHome");
    onceUse(u, c); u.F = 0; u.mount.HP = 0; u.mount.up = false; u.mount.pos = u.pos; u.speed = 0;
    log("pc", nm(u) + "'s mount takes the blow meant to end them and is wrecked: they're alive at 1 HP (Nothing Kills It)."); moment(u.name + "'s mount died for them, nearly.");
    if (home) { moveAway(u, src, 2, true); log("pc", nm(u) + " is carried clear before it falls (Carry Me Home)."); }
    else setStatus(u, "Prone", 1, null);
  }
  // a Strike spends all your Speed, hit or miss. The other foes of an area feel the same Speed
  function rideStrike(u, o, hit) {
    if (o.noPay) { u.speed = 0; return; }
    if (hit || !gtag(u, "noBrakes")) { u.speedRun = u.speed || 0; u.speed = 0; } else log("pc", nm(u) + " doesn't slow down (No Brakes).");
    if (gtag(u, "wheel") && G.turn && G.turn.u === u && !G.turn.bonus && alive(u)) { G.turn.halfStep = 1; G.turn.wheel = 1; }
  }
  // the end of your turn: Speed is lost standing still, and a beast bites if you hit nobody
  function rideEnd(u) {
    if (!riding(u) || G.turn.bonus) return;
    if (!G.turn.rode && u.speed) { u.speed = 0; log("info", nm(u) + " didn't ride this turn and loses their Speed."); }
    if (u.mount.kind !== "beast" || G.turn.anyHit) return;
    var f = foesAtClose(u).sort(function (a, b) { return armorOf(a) - armorOf(b) || a.HP - b.HP; })[0], n = f ? (u.T >= 4 ? 2 : 1) - armorOf(f) : 0;
    if (n > 0) { log("pc", nm(u) + "'s mount goes for " + nm(f) + " on its own."); damage(f, n, u); }
  }
  // the computer gets back in the saddle, and rides out and back for Speed when leaving Close is free
  async function rideAi(u, t) {
    if (!u.mount || goneQuiet()) return;
    if (!riding(u)) { if (u.mount.HP <= 0) await aiDo(u, "own:Get Up, Old Friend", t) || await aiDo(u, "Get Up, Old Friend", t); else await aiDo(u, "Mount up", t); return; }
    if (T().moved || !sprintFree(u) || band(u, t) > 0 || (u.speed || 0) >= speedCap(u) || !gflag(u, "freeWithdraw") || canMove(u) || S(u, "Prone")) return;
    var home = u.pos, z = links(home).filter(function (q) { return !feat(q, 0, "hazard", u) && (!feat(q, 0, "difficult", u) || !slowU(u)) && !enemies(u).some(function (f) { return f.pos === q; }); })[0];
    if (z === undefined || slowU(u)) return;
    await freeMove(u, { to: z });
    if (alive(u) && u.pos === z) await aiDo(u, "Sprint", t, { dir: { to: home } });
  }

  // Pilgrim Fist (Road Stance). u.miles is how many Miles they hold, and
  // u.lessons maps each foe they've learned to how often its Strikes have hit them.
  var GETUP = 4; // the least Get Back Up can be paid with
  var SONGS = { "Marching Song": 1, "Chorus": 1 };
  function mileCap(u) { return u.has && u.has["Get Back Up"] ? 7 : 5; } // the pilgrim's keystone
  function knowsLesson(u, f) { return !!f && !!u && !!u.lessons && u.lessons[f.id] !== undefined && gtag(u, "lessons"); }
  function spendMiles(u, n) { u.miles = Math.max(0, (u.miles || 0) - n); }
  // a song each ally can hear once a round; asking uses it up
  function hears(a, song) {
    if (!a.roundFlags || a.roundFlags["song:" + song]) return false;
    a.roundFlags["song:" + song] = 1; return true;
  }
  // a band walked on your own turn: a Mile, unless you've been over it this turn.
  // One a turn, or two if an action went on a Sprint
  function roadMile(u, tc, from, to, teleport) {
    if (from === to || !gtag(u, "miles")) return;
    tc.trod = tc.trod || {}; tc.trod[from] = 1;
    if (tc.trod[to]) return;
    tc.trod[to] = 1;
    if (teleport || (tc.miles || 0) >= (tc.paidSprint ? 2 : 1) || (u.miles || 0) >= mileCap(u)) return;
    tc.miles = (tc.miles || 0) + 1; u.miles = (u.miles || 0) + 1;
    log("pc", nm(u) + " walks a Mile (" + u.miles + " of " + mileCap(u) + ").");
  }
  // hits: 1 when a Strike of theirs has just hit you, 0 when you learn it some other way
  function learnLesson(u, f, hits, why) {
    u.lessons = u.lessons || {};
    var isNew = u.lessons[f.id] === undefined;
    u.lessons[f.id] = (u.lessons[f.id] || 0) + hits;
    if (isNew) log("pc", nm(u) + " learns " + nm(f) + "'s Lesson: +1 Defense against it" + (why ? " (" + esc(why) + ")" : "") + ".");
  }
  function roadLesson(t, a) {
    if (gtag(t, "lessons")) {
      t.taught = t.taught || {};
      learnLesson(t, a, 1);
      if (!t.taught[a.id]) { t.taught[a.id] = 1; gtrig(t, "taught", a, {}); }
    }
    sideOf(t.side).forEach(function (p) { if (p !== t && alive(p) && band(p, t) === 0 && gtag(p, "ringside") && gtag(p, "lessons") && !knowsLesson(p, a)) learnLesson(p, a, 0, "Ringside Lessons"); });
  }
  // the Miles the computer holds back when a hit isn't going to drop them
  function mileKeep(u) { return gtag(u, "getUp") ? GETUP : gtag(u, "silentMonk") ? 3 : (u.gacts || []).some(function (n) { return (afx(n) || {}).miles; }) ? 2 : 0; }
  // the player says how many Miles go on a Strike before it lands
  async function roadAsk(a, t, w, o, r) {
    t.mileUse = undefined;
    if (!t.miles || !gtag(t, "miles") || t.ctrl !== "me" || !asks() || o.zeroWhy) return;
    var est = Math.max(0, gEstDmg(a, t, w, o, r) - (o.cutDmg || 0)), left = gLeft(t), up = gtag(t, "getUp"), opts = [];
    if (!est) return;
    for (var k = 0; k <= Math.min(t.miles, est); k++) {
      var after = est - k, falls = after >= left;
      opts.push({ label: k ? "Spend " + k + " Mile" + (k > 1 ? "s" : "") : "Keep your Miles", v: k,
        text: "About " + after + " damage" + (falls ? up && t.miles - k >= GETUP ? ": you'd go down, and Get Back Up with your other Miles" : ", enough to drop you" : "") + "." });
    }
    t.mileUse = await askModal(t, "Road Stance", nm(a) + " hits " + nm(t) + " for about <b>" + est + "</b>. You have <b>" + t.miles + "</b> Miles, and each one you spend takes 1 off.", opts) || 0;
  }
  // Miles take 1 each off a hit: what the player said, or enough to stay up, or whatever isn't being saved
  function roadSoften(t, n, o) {
    var said = t.mileUse; t.mileUse = undefined;
    if (!gtag(t, "miles")) return n;
    var left = t.HP + (o.past ? 0 : t.vig || 0), k;
    if (said !== undefined) k = Math.min(said, t.miles, n);
    else if (n >= left) k = n - t.miles < left ? n - left + 1 : 0;
    else k = Math.max(0, Math.min(t.miles - mileKeep(t), n - 1));
    if (!k) return n;
    spendMiles(t, k); log("pc", nm(t) + " rolls with it: " + k + " Mile" + (k > 1 ? "s" : "") + " spent, " + k + " less damage (Road Stance).");
    return n - k;
  }
  function roadGetUp(t) {
    t.miles = 0;
    log("pc", nm(t) + " goes down, and gets back up with " + t.HP + " HP (Get Back Up).");
    moment(t.name + " got back up.");
    setStatus(t, "Prone", 1, null);
    if (gtag(t, "getUpFlame")) { addFlame(t, 3); log("pc", nm(t) + " gains 3 Flame (Last One Standing)."); }
  }
  // Miles spent on your own Strike as it lands: more damage, or straight through Armor
  async function roadStrike(a, t, o) {
    if (!a.miles || o.noPay) return;
    var ar = armorOf(t), me = a.ctrl === "me" && asks(), keep = gtag(a, "getUp") ? GETUP : 0;
    if (a.miles >= 3 && ar > 0 && !o.ignoreArmor && gtag(a, "silentMonk") && knowsLesson(a, t)) {
      var go = me ? await askModal(a, "Lesson of the Silent Monk", nm(a) + " knows how " + nm(t) + " fights. Spend 3 of <b>" + a.miles + "</b> Miles to ignore its Armor (" + ar + ")?", [{ label: "Spend 3 Miles", v: 1 }, { label: "Keep them", v: 0 }]) : ar >= 2 && a.miles - 3 >= keep || ar >= 4;
      if (go) { spendMiles(a, 3); o.ignoreArmor = true; log("pc", nm(a) + " finds the gap: 3 Miles spent, Armor ignored (Lesson of the Silent Monk)."); }
    }
    if (a.miles && gtag(a, "roadBlow")) {
      var top = Math.min(2, a.miles), k = Math.max(0, Math.min(top, a.miles - keep));
      if (me) {
        var opts = []; for (var i = top; i >= 0; i--) opts.push({ label: i ? "Spend " + i + ": +" + i + " damage" : "Keep them", v: i });
        k = await askModal(a, "Road Behind the Blow", nm(a) + "'s Strike hits. Put some of your <b>" + a.miles + "</b> Miles behind it?", opts) || 0;
      }
      if (k) { spendMiles(a, k); o.road = k; }
    }
  }
  // the computer keeps walking: a step out after the blow, a step back in next turn
  async function roadWander(u) {
    var tc = T();
    if (!(gtag(u, "miles") && (u.miles || 0) < mileCap(u) || isLight(u) && (u.drift || 0) < driftCap(u)) || !alive(u) || G.over || tc.moved || S(u, "Prone") || canMove(u)) return;
    if (foesAtClose(u).length && !gflag(u, "freeWithdraw")) return;
    var sing = u.has && (u.has["Steady Beat"] || u.has["Caravan Guard"]), here = allies(u).some(function (x) { return !x.crew && x.pos === u.pos; });
    if (sing && here) return; // they're worth more beside the people they help
    var best = null, bs = -99;
    links(u.pos).forEach(function (c) {
      if (tc.trod && tc.trod[c] || feat(c, 0, "hazard", u) || diffNeed(u, { c: c, r: 0 }, "move")) return;
      var sc = 0;
      sideOf(u.side).forEach(function (x) { if (x !== u && !x.crew && x.pos === c) sc += 1; });
      enemies(u).forEach(function (f) { if (f.pos === c) sc -= 3; });
      var near = nearestFoe(u); if (near && dist(c, near.pos) > 1) sc -= 2;
      if (sc > bs) { bs = sc; best = c; }
    });
    if (best !== null && bs > -3) await freeMove(u, { to: best });
  }

  // Flying Snow (Light Body). u.drift is the Drift they hold and u.solid is true from
  // a crash until their next turn. u.fallOn: the player has said the next Strike
  // is a crash. u.fall is the Strike being made: { n: Drift spent, crash, hit }.
  function isLight(u) { return !!u && !u.solid && !!u.gp && gtag(u, "drift"); }
  // −1 Defense, unless Overextended is already taking more
  function heavyNow(u) { return !!u.solid && !S(u, "Overextended"); }
  function driftCap(u) { return u.has && u.has.Avalanche ? 5 : 3; } // the crash keystone
  function driftDmg(n) { return n >= 3 ? 2 * n : 0; }
  function addDrift(u, n, why) {
    if (!isLight(u)) return 0;
    var was = u.drift || 0; u.drift = Math.min(driftCap(u), was + n);
    if (u.drift > was) log("pc", nm(u) + " gathers Drift (" + u.drift + " of " + driftCap(u) + ")" + (why ? " (" + esc(why) + ")" : "") + ".");
    return u.drift - was;
  }
  // bands moved on your own turn: 1 each, up to 2 a turn
  function driftBands(u, n) {
    var tc = G.turn && G.turn.u === u ? G.turn : null;
    if (!tc || !isLight(u)) return;
    n = Math.min(n, 2 - (tc.drifted || 0)); if (n <= 0) return;
    tc.drifted = (tc.drifted || 0) + n; addDrift(u, n);
  }
  // the zones a blow can carry them to: next door, or two away with You Can't Hit Snow
  function driftZones(t) {
    var far = t.has && t.has["You Can't Hit Snow"] ? 2 : 1;
    return ZS().filter(function (z) { return z.i !== t.pos && dist(t.pos, z.i) <= far; });
  }
  // an attack has missed them: the wind of it is Drift, and once a round it carries them
  async function driftMiss(t, a, kind, w) {
    if (!isLight(t) || !alive(t) || a.side === t.side) return;
    if (a.F > 0 && t.roundFlags && !t.roundFlags.chased && gtag(t, "chased")) { t.roundFlags.chased = 1; a.F -= 1; log("pc", nm(a) + " is tired of chasing: it loses 1 more Flame (Tired of Chasing)."); }
    if (S(t, "Prone") || S(t, "Immobile") || t.heldBy) return;
    addDrift(t, kind === "strike" && w >= 5 && gtag(t, "harder") ? 2 : 1, "the wind of the blow");
    if (!t.roundFlags || t.roundFlags.carried || G.over) return;
    var zs = driftZones(t), to = null, close = band(a, t) === 0, dance = close && alive(a) && gtag(t, "dance") && !S(a, "Immobile") && !ffx(a).steady && !ffx(a).rooted && !gpushImmune(a, t);
    if (t.ctrl === "me" && asks()) {
      to = await askModal(t, "Light Body", nm(a) + " misses " + nm(t) + ", and the wind of it can carry them.", zs.map(function (z) {
        var hz = feat(z.i, 0, "hazard", t);
        return { label: z.name, text: bandName(dist(z.i, a.pos)) + " from " + a.name + (hz ? ", " + hz.name.toLowerCase() : "") + (feat(z.i, 0, "high") ? ", high ground" : "") + (feat(z.i, 0, "cover") ? ", cover" : ""), v: z.i + 1 };
      }).concat([{ label: "Stay here", v: 0 }])) || null;
      if (to) to -= 1;
    } else if (close) {
      // the computer leaves a foe that's on top of it, for wherever has the fewest of them
      var bs = -99;
      zs.forEach(function (z) {
        if (feat(z.i, 0, "hazard", t)) return;
        var sc = -enemies(t).filter(function (f) { return f.pos === z.i; }).length * 3 + (feat(z.i, 0, "cover") ? 1 : 0) - Math.max(0, dist(z.i, a.pos) - 1);
        if (sc > bs) { bs = sc; to = z.i; }
      });
      if (bs <= -3) to = null;
    }
    if (to === null) return;
    t.roundFlags.carried = 1;
    var from = t.pos; setCell(t, to);
    log("pc", nm(t) + " drifts to " + esc(ZS()[to].name) + " on the wind of it (Light Body).");
    zoneEnter(t, from, to);
    if (!dance || !alive(t)) return;
    var hz2 = feat(to, 0, "hazard", a), go = t.ctrl === "me" && asks() ? await askModal(t, "Lead Them a Dance", "Does " + nm(a) + " stumble after " + nm(t) + " to " + esc(ZS()[to].name) + (hz2 ? " and into the " + esc(hz2.name.toLowerCase()) : "") + "?", [{ label: "Lead it on", v: true }, { label: "Leave it behind", v: null }]) : !!hz2;
    if (go) { log("pc", nm(a) + " stumbles after " + nm(t) + " (Lead Them a Dance)."); moveAway(a, t, 1, true, true, { c: to, r: 0 }); }
  }
  // the damage a Strike would do made light, or as a crash
  function driftSays(a, t, w, o, crash) {
    var was = a.fallOn; a.fallOn = crash;
    var n = gEstDmg(a, t, w, o); a.fallOn = was; return n;
  }
  // before a Strike is rolled: does it take their weight back? False if the player thinks better of the Strike
  async function driftFall(a, t, w, o) {
    a.fall = null;
    if (o.noPay && o.area && a.fell) { a.fall = { n: a.fell.n, crash: true, rest: true }; return true; } // the rest of an area
    a.fell = null;
    if (!isLight(a)) return true; // already solid: an ordinary Strike
    var n = a.drift || 0, go = !!(o.crash || a.fallOn);
    if (!go && !o.noPay) {
      if (a.ctrl === "me" && asks()) go = await askModal(a, "Light Body", nm(a) + " Strikes " + nm(t) + " with <b>" + n + "</b> Drift. Take their weight back?", [
        { label: "Crash", text: (secret(t) ? "Full damage" : "About " + driftSays(a, t, w, o, true) + " damage") + (driftDmg(n) ? ", with +" + driftDmg(n) + " from Drift" : "") + ". " + a.name + " is solid until their next turn: easier to hit, and no Drift", v: true },
        { label: "Stay light", text: (secret(t) ? "Half damage" : "About " + driftSays(a, t, w, o, false) + " damage") + ". Keep the Drift", v: false }]);
      else { var left = gLeft(t); go = n >= 3 || driftSays(a, t, w, o, false) < left && driftSays(a, t, w, o, true) >= left; }
    }
    a.fallOn = false;
    a.fall = { n: go ? n : 0, crash: !!go };
    if (go) { a.solid = true; a.drift = 0; a.fell = a.fall; log("pc", nm(a) + " takes their weight back and comes down" + (driftDmg(n) ? ": " + n + " Drift, +" + driftDmg(n) + " damage" : "") + "."); }
    return true;
  }
  function driftLand(a, t, o) {
    var f = a.fall; a.fall = null;
    if (!f || f.rest || !alive(a)) return;
    if (!f.crash) { if (f.hit && gtag(a, "lightHit")) addDrift(a, 1, "Weightless Blade"); return; }
    if (!f.hit) { var k = gtag(a, "settle") ? Math.floor(f.n / 2) : 0; if (k) { a.drift = k; log("pc", nm(a) + " keeps " + k + " Drift (Snow Settles)."); } return; }
    if (f.n >= 3 && alive(t) && gtag(a, "intoGround")) { setStatus(t, "Prone", 1, a); if (S(t, "Prone")) log("pc", nm(t) + " is driven into the ground: Prone (Into the Ground)."); }
    var ag = gtagRec(a, "lightAgain");
    if (ag) { onceUse(a, ag); a.solid = false; log("pc", nm(a) + " is light again at once (Light Again)."); }
  }
  // the computer with too little Drift waits for more, unless the Strike would finish the foe or the Flame is going to waste
  function driftWaits(u, t) {
    if (!isLight(u) || !t || t.kind === "mob" || (u.drift || 0) >= 3 || u.F >= 8 || goneQuiet()) return false;
    return driftSays(u, t, u.F, {}, true) < gLeft(t);
  }
  // the computer goes out and back for Drift before it attacks
  async function driftDance(u, t) {
    var tc = T();
    if (!isLight(u) || tc.moved || moveBands(u) < 2 || band(u, t) > 0 || !gflag(u, "freeWithdraw") || S(u, "Prone") || canMove(u) || slowU(u) || (u.drift || 0) >= driftCap(u)) return;
    var home = u.pos, z = links(home).filter(function (c) { return !feat(c, 0, "hazard", u) && !feat(c, 0, "difficult", u) && !enemies(u).some(function (f) { return f.pos === c; }); })[0];
    if (z === undefined) return;
    await freeMove(u, { to: z });
    if (alive(u) && u.pos === z && tc.moreMove > 0) await freeMove(u, { to: home });
  }

  // Murderous Blade (Drinking Edge). u.thirst is the weapon's Hunger, 0 to 3.
  // ---- Guns (equipment.md, Loading): a Strike empties one, and your free move (or an
  // action, once that's spent) loads it. u.unloaded is all there is to remember.
  // A foe that carries something else too only shoots past Close.
  function usesGun(u, t) {
    var g = u.atags || [];
    return g.indexOf("Gun") >= 0 && !(u.side === "foe" && g.length > 1 && t && band(u, t) === 0);
  }
  function neverLoads(u) { return gtag(u, "noLoad") || !!ffx(u).noLoad; }
  function gunEmpty(u, t) { return !!u.unloaded && usesGun(u, t) && !neverLoads(u); }
  function shotFired(u, t) { if (usesGun(u, t) && !neverLoads(u)) u.unloaded = true; }
  function loadGun(u) {
    var t = T(), free = !t.moved;
    if (free) t.moved = true; else t.acts--;
    u.unloaded = false;
    log("info", nm(u) + " loads the gun" + (free ? " (free move)" : " (1 action)") + ".");
  }
  // the computer loads with a free move it isn't using, or with an action when a Strike follows
  function wantsLoad(u, t) {
    if (!t || !gunEmpty(u, t) || S(u, "Prone")) return false;
    return !T().moved || T().acts >= 2 && !T().struck && u.F >= Math.max(1, guardOf(t, u));
  }

  // ---- Vertigo Bullet (styles.md): t.vertigo is 0 to 3, whoever is turning round it.
  // u.circled: the free move went on circling, which counts as a band for this style.
  function spunBands(u) { return (u.bandsTurn || 0) + (u.circled ? 1 : 0); }
  function giveVertigo(u, t, n, why) {
    if (!alive(t)) return;
    var by = u.spunFoes = u.spunFoes || {};
    if (!by[t.id] && gtag(u, "vertigo") && u.has["The Room Spins"]) n += 1; // the vertigo keystone
    by[t.id] = 1; t.spunRd = G.round;
    var was = t.vertigo || 0; t.vertigo = Math.min(3, was + n);
    if (t.vertigo > was) log("pc", nm(t) + " has " + t.vertigo + " Vertigo" + (why ? " (" + esc(why) + ")" : "") + ".");
  }
  // an attack begins: the first one at Close after a move each turn leaves the foe reeling
  function gunSpin(u, t) {
    if (!gtag(u, "vertigo") || u.side === t.side) return;
    t.spunRd = G.round;
    if (!(G.turn && G.turn.u === u) || G.turn.spun || band(u, t) > 0 || !spunBands(u)) return;
    G.turn.spun = true;
    var near = gtag(u, "vertRoom") ? enemies(u).filter(function (f) { return f !== t && band(f, t) === 0; }) : [];
    giveVertigo(u, t, 1, "Barrel to the Chest");
    near.forEach(function (f) { giveVertigo(u, f, 1, "The Room Spins"); });
  }
  // a new round: whoever nobody turned round in the last one finds their feet
  function spinSettle() {
    G.units.forEach(function (x) {
      if (!x.vertigo || x.spunRd >= G.round - 1) return;
      x.vertigo = 0; if (alive(x)) log("info", nm(x) + " finds its feet: no Vertigo left.");
    });
  }
  // the foes that make you Withdraw: with Where Did She Go, not the ones who've lost track of you
  function holders(u) {
    var f = foesAtClose(u);
    return f.length && gtag(u, "vertSlip") ? f.filter(function (x) { return !x.vertigo; }) : f;
  }

  // The weapon has to be iron and touch the wound: a bow, a gun, a bare fist or
  // a weapon named for another material can't drink.
  function ironArm(gear, tags) {
    var g = (gear || "").split(/[(.]/)[0], iron = /iron|steel/i.test(g);
    if (tags.indexOf("Bow") >= 0 || tags.indexOf("Gun") >= 0 || /\b(bow|gun|pistol|rifle|musket)\b/i.test(g)) return false;
    if (iron) return true;
    if (tags.indexOf("Unarmed") >= 0 && !/claw|gauntlet|knuckle|stud/i.test(g)) return false;
    return !/\b(wood(en)?|stone|silver|bone|glass|bare)\b/i.test(g);
  }
  function sated(u, why) {
    var low = u.has && u.has["Never Sated"] ? 1 : 0; // the Hunger keystone
    if ((u.thirst || 0) <= low) return;
    u.thirst = low; log("pc", nm(u) + "'s weapon is fed: Hunger falls to " + low + why + ".");
  }
  // the end of the turn: no blood drawn this round makes it hungrier, and at 3 it drinks
  async function bladeThirst(u) {
    if (!G || G.over || !alive(u) || !gtag(u, "drinks")) return;
    if (!(u.roundFlags && u.roundFlags.bled) && (u.thirst || 0) < 3) { u.thirst = (u.thirst || 0) + 1; log("pc", nm(u) + " drew no blood this round: the weapon's Hunger rises to " + u.thirst + " (Drinking Edge)."); }
    if ((u.thirst || 0) < 3) return;
    var n = u.T + 1, rec = gtagRec(u, "drinkFoe"), foe = rec && foesAtClose(u).sort(function (a, b) { return (a.kind === "mob" ? 1 : 0) - (b.kind === "mob" ? 1 : 0) || gLeft(a) - gLeft(b); })[0];
    var near = [u].concat(allies(u).filter(function (a) { return a !== u && !a.crew && !a.summon && alive(a) && band(a, u) === 0; })), who = null;
    if (foe && !(u.ctrl === "me" && asks())) who = foe;
    else if ((near.length > 1 || foe) && u.ctrl === "me" && asks()) {
      var tok = G.token;
      who = await askModal(u, "The weapon is starving", nm(u) + "'s weapon is at Hunger 3 and takes a drink: <b>" + n + " HP</b>, past vigor and Armor. From whom?",
        (foe ? [{ label: foe.name, text: "Thirsting Steel, once a fight: " + u.name + " regains what it drinks", v: foe }] : []).concat(near.map(function (a) { return { label: a === u ? u.name + " (you)" : a.name, text: a.HP + " of " + a.maxHP + " HP", v: a }; })));
      if (G.token !== tok) return;
    }
    // the computer pays itself while it can, then asks whoever has the most to spare
    if (!who) who = u.HP > u.maxHP / 2 ? u : near.sort(function (a, b) { return b.HP / b.maxHP - a.HP / a.maxHP; })[0];
    if (who === foe && foe) {
      onceUse(u, rec);
      log("pc", nm(u) + "'s weapon drinks from " + nm(foe) + " instead (Thirsting Steel).");
      damage(foe, n, u, { past: true });
      if (alive(u) && u.HP < u.maxHP) { var h = Math.min(n, u.maxHP - u.HP); u.HP += h; log("pc", nm(u) + " regains " + h + " HP."); }
      return;
    }
    log("pc", nm(u) + "'s weapon drinks from " + (who === u ? "its own bearer" : nm(who)) + ": " + n + " HP (Hunger 3).");
    damage(who, n, null, { past: true });
    if (u.has["Thirsting Steel"]) { addFlame(u, 2); log("pc", nm(u) + " gains 2 Flame from the drink (Thirsting Steel)."); }
    if (who !== u && alive(who) && gtag(u, "bloodLoan")) { addFlame(who, 2); log("pc", nm(who) + " gains 2 Flame for the blood (Borrowed Blood)."); }
  }

  // Krayu Mat (Resplendent Soul). u.shown: stages of the true form outside the shell, 0 to 3;
  // u.ancient: ends of turn left of The Ancient Form. Aguray Mat: u.ashes: max HP burned away,
  // kept between fights in UI.setup.soul
  var STAGES = ["In the shell", "Wings", "Burning Crown", "Whole Form"];
  var STAGE_TEXT = ["Nothing showing.", "You fly, leaving Close is free, and your Strikes reach Short.", "+2 Edge against devils, Legends and anything of a higher Tier. Everyone else at Close burns at the end of your turn, friends too. −1 Defense.", "Once a turn your soul strikes as well, and you can't be pushed. −2 Defense in all. If you fall, everyone at Close burns."];
  function formUp(u) { return u.form === "Resplendent Soul" && u.shown || 0; }
  // the Defense it costs; Six Wings, the Wings keystone, takes 1 off
  function formCost(u) { var n = formUp(u); return n < 2 || u.ancient ? 0 : Math.max(0, n - 1 - (u.has["Six Wings"] ? 1 : 0)); }
  function showForm(u, n) {
    var was = formUp(u);
    u.shown = clamp(n, 0, 3);
    var c = formCost(u);
    fx("float", { on: u.id, text: STAGES[u.shown] + (u.shown ? "!" : ""), cls: "status" });
    log("pc", nm(u) + (u.shown > was ? " lets more of the flame out: <b>" + STAGES[u.shown] + "</b>" : " folds back into the shell: <b>" + STAGES[u.shown] + "</b>") + (c ? " (−" + c + " Defense)" : "") + ".");
    if (u.shown === 3 && was < 3) moment(u.name + " showed their Whole Form.");
    if (!was && u.shown && gtag(u, "featherStep") && G.turn && G.turn.u === u) { T().extraMove = (T().extraMove || 0) + 1; log("pc", nm(u) + " can move one band now, ignoring Withdraw (First Feather)."); }
    var fold = was - u.shown >= 2 && gtagRec(u, "foldBack");
    if (fold) { onceUse(u, fold); var v = 2 * u.T; u.vig = Math.max(u.vig, Math.min(Math.max(u.vigmax || 0, v), u.vig + v)); log("pc", nm(u) + " pulls it all back in: +" + v + " vigor (Fold Back In)."); }
  }
  // the Whole Form's own blow: once on each of your turns, when you Strike, hit or miss
  async function soulBlow(u, t) {
    if (!alive(u) || G.over || !G.turn || G.turn.u !== u || G.turn.soul) return;
    var near = enemies(u).filter(function (f) { return band(f, u) <= 1; });
    if (!near.length) return;
    G.turn.soul = true;
    var all = !!u.ancient, f = near.indexOf(t) >= 0 ? t : near.slice().sort(function (a, b) { return (a.kind === "mob") - (b.kind === "mob") || a.HP - b.HP; })[0];
    if (!all && near.length > 1 && u.ctrl === "me" && asks()) f = await askModal(u, "The soul strikes too", nm(u) + "'s soul lands a blow of its own: <b>" + (u.T + 2) + "</b> damage, and Armor counts. On whom?", near.map(function (x) { return { label: x.name, text: bandName(band(x, u)), v: x }; })) || f;
    (all ? near : [f]).forEach(function (x) {
      if (!alive(x)) return;
      log("pc", nm(u) + "'s soul strikes " + nm(x) + " from another side (Whole Form).");
      damage(x, Math.max(0, u.T + 2 - armorOf(x)), u);
      if (alive(x) && gtag(u, "bothSides")) { x.pressHits += 1; log("pc", nm(x) + " loses 1 Guard (From Both Sides)."); }
    });
    await settleScars();
  }
  // everyone at Close to a flame that's out of its shell, friend or foe
  function scorch(u, n, why) {
    G.units.filter(function (x) { return x !== u && alive(x) && band(x, u) === 0; }).forEach(function (x) {
      var k = hazHurt(x, Math.max(0, n - armorOf(x)), { name: "fire", tags: [] });
      if (k > 0) { log("dmg", nm(x) + " burns: " + why + "."); damage(x, k, u); }
    });
  }
  async function soulEnd(u) {
    if (alive(u) && formUp(u) >= 2) { scorch(u, Math.ceil(u.T / 2), nm(u) + "'s Burning Crown"); await settleScars(); }
    if (u.ancient && --u.ancient === 0) log("info", nm(u) + "'s ancient form dims. The Old Law wants its due: enforce it on the nearest offender in the next quiet scene (The Ancient Form).");
  }
  function shellBreaks(u) {
    var n = formUp(u); u.shown = 0; u.ancient = 0;
    if (n >= 3) { log("dmg", nm(u) + "'s shell bursts, and the fire goes everywhere."); scorch(u, 2 * u.T, "the shell of " + nm(u) + " bursts"); }
  }
  // Aguray Mat burns maximum HP, never past half of what it would be
  function soulWhole(u) { return u.maxHP + (u.ashes || 0) + woundLock(u); }
  // the HP their Wounds lock off: none with Hardship, half with Starve Untroubled
  function woundLock(u) { var w = u.woundHP || 0; return gtag(u, "noWound") ? 0 : gtag(u, "halfWound") ? Math.floor(w / 2) : w; }
  function burnCost(u, n) { return u.has["The Holy Plum Blossom"] && !u.gonce["soul"] ? Math.ceil(n / 2) : n; }
  function burnWhy(u, n) { n = burnCost(u, n); return 2 * (u.maxHP - n) < soulWhole(u) ? "it would burn " + n + " max HP, and you can't go below half" : ""; }
  function burnSoul(u, n, why) {
    if (burnWhy(u, n)) { log("info", nm(u) + " has no more soul to burn (" + esc(why) + ")."); return false; }
    n = burnCost(u, n); u.gonce["soul"] = 1;
    u.maxHP -= n; u.ashes = (u.ashes || 0) + n; u.HP = Math.min(u.HP, u.maxHP);
    fx("float", { on: u.id, text: "−" + n + " max HP", cls: "status" });
    log("pc", nm(u) + " burns their own soul: maximum HP falls by <b>" + n + "</b>, to " + u.maxHP + " (" + esc(why) + ").");
    return true;
  }
  // Soul for Tinder, as a Strike lands
  async function soulTinder(a, t, o) {
    if (o.noPay || !gtag(a, "tinder") || !G.turn || G.turn.u !== a || G.turn.tinder || burnWhy(a, a.T + 1)) return;
    var c = burnCost(a, a.T + 1), n = 3 * a.T;
    var go = a.ctrl === "me" && asks() ? await askModal(a, "Soul for Tinder", nm(a) + "'s Strike hits. Burn <b>" + c + "</b> of their maximum HP for <b>+" + n + "</b> damage? Only long rests bring it back.", [{ label: "Burn " + c + " max HP", text: "+" + n + " damage", v: 1 }, { label: "Keep it", v: 0 }])
      : a.ctrl !== "me" && t.kind !== "mob" && (o.wager || 0) + a.edge < t.HP;
    if (go && burnSoul(a, a.T + 1, "Soul for Tinder")) { G.turn.tinder = true; o.tinder = n; }
  }
  // what an ability asks you to burn, if anything
  function burnOf(u, name) { var b = gfx(u, name).filter(function (x) { return x.x === "self" && x.what === "burn"; })[0]; return b ? gv(b.n, u) : 0; }
  // the computer burns it on a crowd or something big, not when a Strike would do
  function aiBurns(u, t, name) {
    var near = enemies(u).filter(function (f) { return band(f, u) <= 1; });
    if (name === "The Holy Plum Blossom") return G.round >= 2 && near.length > 0 && (near.length > 1 || sideOf(u.side).some(function (a) { return !a.crew && band(a, u) <= 1 && bloodied(a); }));
    return near.length > 1 && (T().struck || u.F < Math.max(1, guardOf(t, u)));
  }
  // the computer opens up a stage a turn, and keeps the fire off its friends unless something big is here
  async function aiForm(u, t) {
    if (u.form !== "Resplendent Soul" || T().used["Show form"]) return;
    var n = formUp(u), low = 3 * u.HP <= u.maxHP;
    if (low && n >= 2 && gtagRec(u, "foldBack")) { await aiDo(u, "Fold form", t); return; }
    var mates = sideOf(u.side).filter(function (a) { return a !== u && !a.crew && band(a, u) === 0; }).length;
    var want = mates >= Math.max(1, foesAtClose(u).length) && !enemies(u).some(function (f) { return gcond("bigger", u, f, {}); }) ? 1 : 3;
    if (n > want) await aiDo(u, "Fold form", t, { n: want });
    else if (n < want && !(low && !n)) await aiDo(u, "Show form", t, { n: Math.min(want, n + (gtag(u, "burstSeams") ? 2 : 1)) });
  }

  // ---- Shivering Arrow, judgment and the held draw (Drawn Breath)
  // u.drawN is their Hold and u.judged the ids of the foes they've judged. u.asHold is
  // the Hold a Strike counts as without a draw, while it's being made (Breaking Day).
  var HOLD_EDGE = [0, 2, 4, 8, 12];
  var HOLD_TEXT = ["No arrow on the string.", "Hold 1, the string sings: the next Strike gets +2 Edge and reaches Extreme.", "Hold 2, your foe knows: +4 Edge, and the foe you judged has Hatred of you.",
    "Hold 3, the air shivers: +8 Edge, ignores cover, and shots at you and allies at Close take a curse.", "Hold 4, stone stops mattering: +12 Edge, ignores Armor, can't miss or be clashed, and it's a crit."];
  var DRAWN = { edge: 1, hit: 1, dmg: 1, pierce: 1, ignCover: 1 };
  function bowForm(u) { return !!u && u.form === "Drawn Breath" && !!u.custom; }
  function holdMax(u) { return Math.min(4, u.T + 1); }
  function isJudged(u, t) { return !!t && !!u.judged && u.judged.indexOf(t.id) >= 0; }
  function theJudged(u) { return (u.judged || []).map(byId).filter(function (f) { return f && alive(f); }); }
  // what the draw is worth against this foe: it's meant for the one they judged
  function holdOn(u, t) { var n = u.drawN || 0; return Math.max(u.asHold || 0, isJudged(u, t) ? n : Math.min(n, 1)); }
  // what it adds to the Strike, as clauses gmatch() can count
  function drawnGives(u, x, t, ctx) {
    var out = [], n = ctx.drawn ? holdOn(u, t) : 0, give = function (k, src) { if (k) out.push({ x: x, n: k, src: src, tr: "Shivering Arrow", g: "s" }); };
    if (x === "dmg" && bowForm(u) && u.has["Seeking Flight"] && isJudged(u, t)) give(2, "Seeking Flight");
    if (!n) return out;
    if (x === "edge") give(HOLD_EDGE[n], "Hold " + n);
    if (x === "hit") { var hc = (u.gp || []).filter(function (c) { return c.x === "drawHit"; })[0]; if (hc) give(Math.min(gv(hc.max, u), n - 1), hc.src); }
    var stone = n >= 2 && u.has["Through Stone"];
    if (x === "pierce" && (n >= 4 || stone)) give(99, stone ? "Through Stone" : "Hold 4");
    if (x === "ignCover" && (n >= 3 || stone)) give(1, stone ? "Through Stone" : "Hold " + n);
    return out;
  }
  function judge(u, t) {
    var was = theJudged(u), room = u.has["Judge Twice"] ? 2 : 1;
    u.judged = was.slice(Math.max(0, was.length - room + 1)).map(function (f) { return f.id; }).concat([t.id]);
    log("pc", nm(u) + " passes judgment on " + nm(t) + ". It's right and proper that this one falls.");
    if (was.length >= room && u.drawN > 1) { u.drawN = 1; log("info", nm(u) + " changes their mind about who the arrow is for: Hold 1."); }
    if (u.has["Say It Aloud"] && !u.once.aloud) { u.once.aloud = true; if (t.F > 0) { t.F = Math.max(0, t.F - 2); log("pc", "Everyone hears it: " + nm(t) + " loses 2 Flame (Say It Aloud)."); } }
    syncHatred(u);
  }
  function drawBow(u) {
    var was = u.drawN || 0;
    G.turn.drew = true;
    u.drawN = Math.min(holdMax(u), was + 1); addFlame(u, 2);
    log("pc", nm(u) + (u.drawN > was ? " draws" : " holds the draw") + ": +2 Flame. " + HOLD_TEXT[u.drawN]);
    syncHatred(u);
  }
  function dropDraw(u, how) { if (!u.drawN) return; u.drawN = 0; log("info", nm(u) + " " + how + ": the Hold is gone."); syncHatred(u); }
  // from Hold 2, the foes they judged hate them for as long as they hold
  function syncHatred(u) {
    enemies(u).forEach(function (f) {
      var on = bowForm(u) && alive(u) && u.drawN >= 2 && isJudged(u, f), mine = S(f, "Hatred") && f.st.Hatred.bow === u.id;
      if (on && !S(f, "Hatred") && !(f.def && (f.def.immune || []).indexOf("Hatred") >= 0)) { setStatus(f, "Hatred", 99, u); if (S(f, "Hatred")) { f.hated = u.id; f.st.Hatred.bow = u.id; log("pc", nm(f) + " knows who that arrow is for: Hatred of " + nm(u) + " while they hold it."); } }
      else if (!on && mine) { clearStatus(f, "Hatred"); f.hated = null; }
    });
  }
  // a hard hit costs them 1 Hold
  function jolted(u, n) {
    if (n < u.T * (u.has["Hold the Draw"] ? 3 : 2)) return;
    if (u.has["Breath Held Long"] && !u.once.breathHeld) { u.once.breathHeld = true; log("pc", nm(u) + " is hit hard, and the arrow doesn't move (Breath Held Long)."); return; }
    u.drawN--; log("info", nm(u) + " is hit hard: " + (u.drawN ? "Hold " + u.drawN : "the draw is broken") + "."); syncHatred(u);
  }
  // the end of their turn: no Draw this turn, and their arm gives out
  function armTires(u) {
    if (!u.drawN || !bowForm(u)) return;
    if (!G.turn.drew) { dropDraw(u, "can't hold the string any longer"); return; }
    if (u.drawN >= 3 && u.has["It Can Hear the String"]) theJudged(u).forEach(function (f) { if (f.F > 0) { f.F--; log("pc", nm(f) + " can hear the string: it loses 1 Flame (It Can Hear the String)."); } });
    syncHatred(u);
  }
  // Hold 3: anything shot or thrown at them, or at an ally at Close to them, takes a curse
  function shivering(a, t, o) {
    if (a.side === t.side || o.art || a.reach < 2 || band(a, t) < 1) return false;
    return sideOf(t.side).some(function (p) { return p.drawN >= 3 && bowForm(p) && alive(p) && band(p, t) === 0; });
  }
  function blownAside(f, p) {
    if (!(p.drawN >= 3) || !bowForm(p) || !p.has["Blown Aside"] || p.roundFlags.blown || gpushImmune(f)) return false;
    p.roundFlags.blown = true;
    log("pc", "The shivering air throws " + nm(f) + " back from " + nm(p) + " (Blown Aside).");
    moveAway(f, p, 1, true, true);
    return true;
  }
  // Pin is a shot like any other, unless they can hold the road
  function spendsDraw(p, c) { return c.src === "Pin" && !!p.drawN && !p.has["Hold the Road"]; }
  // the arrow has gone, at stage n against t; r.on is whoever it hit in the end
  async function bowLoosed(a, t, n, r) {
    var held = a.drawN > 0, meant = isJudged(a, t), to = r.on || t, fell = r.hit && !alive(to);
    a.drawN = 0; a.asHold = 0;
    if (n >= 3 && a.has["Whiskers Blown Off"]) {
      foesAtClose(a).forEach(function (f) { setStatus(f, "Prone", 1, a); if (S(f, "Prone")) log("pc", "The wind of it knocks " + nm(f) + " Prone (Whiskers Blown Off)."); });
      var by = r.hit && r.dealt > 0 && enemies(a).filter(function (f) { return f !== to && f.pos === to.pos; }).sort(function (x, y) { return gLeft(y) - gLeft(x); })[0];
      if (by) { log("pc", "The arrow goes on into " + nm(by) + " (Whiskers Blown Off)."); damage(by, Math.max(1, Math.ceil(r.dealt / 2)), a); }
    }
    if (fell && meant && held && a.has["Wild with Joy"] && !a.once.joy) {
      a.once.joy = true; sideOf(a.side).forEach(function (p) { if (alive(p) && !p.crew) addFlame(p, 2); });
      log("pc", "The one they judged has fallen: " + nm(a) + " and every ally gain 2 Flame (Wild with Joy).");
    }
    if (fell && held && n >= 4 && a.has["Over the Horizon"] && !a.once.horizon && alive(a) && enemies(a).length) {
      a.once.horizon = true; a.drawN = 2; if (G.turn) G.turn.drew = true;
      log("pc", nm(a) + " has another arrow on the string already: Hold 2 (Over the Horizon).");
    }
    syncHatred(a);
  }
  // the computer: judge the biggest foe, hold until the arrow would drop it or can't get
  // much better, and don't waste a draw on someone a plain Strike would finish.
  // True if they're holding, so that the turn's attacks are done.
  async function aiArcher(u) {
    var big = bowForm(u) && !goneQuiet() ? enemies(u).filter(function (f) { return f.kind !== "mob" && !(f.def && f.def.invisible); }).sort(function (a, b) { return (b.kind === "Legend") - (a.kind === "Legend") || gLeft(b) - gLeft(a); })[0] : null;
    if (!big) return false;
    if (!theJudged(u).length) await aiDo(u, "Judge", big);
    var t = theJudged(u)[0];
    if (!t || !u.drawN && t.kind !== "Legend" && t.kind !== "elite" && gLeft(t) <= u.edge + u.F + 2) return false;
    if (!await aiDo(u, "Draw", t)) return u.drawN > 0;
    if (u.F >= Math.max(1, guardOf(t, u)) && band(u, t) <= reachOf(u) && T().acts > 0 &&
      (gEstDmg(u, t, u.F, {}, null) >= gLeft(t) || u.F >= 8 && u.drawN >= holdMax(u) || u.F >= 10 && u.drawN >= 3)) await aiDo(u, "Strike", t, { wager: u.F });
    return true;
  }

  // ---- Twenty Five Purities Path, the eye that can't close (First Purity)
  // u.clar: Clarity until their next turn. u.eyeHit: a foe has taken HP from them since
  // their last turn. u.sore: the eye's last hurt, for Self-Loathing Clarity. u.last25: the
  // capstone. Its bonuses are records like any other's (eyeRecords), so previews show them.
  var PURE = ["Pure Vessel", "Twenty Five Cuts", "Refuse", "The Font Within"];
  function eyeForm(u) { return !!u && u.form === "First Purity"; }
  function clarityOf(u) { return !eyeForm(u) ? 0 : u.last25 ? 5 : u.clar || 0; }
  function eyeFloor(u) { return !u.has["The Font Within"] && PURE.filter(function (n) { return u.has[n]; }).length > 1 ? 1 : 0; }
  // a foe who has read the manual too has no flaw to find
  function readManual(t) { return !!t && (eyeForm(t) || /Twenty Five Purities/i.test(t.def && t.def.name || "")); }
  function eyeClean(u) { return !u.eyeHit && !!(G.turn && G.turn.u === u && !G.turn.eyeSpent) && gtag(u, "eyeClean"); }
  function eyeRecords(u) {
    var put = function (src, x) { u.gp.push(Object.assign({ src: src, tr: "Twenty Five Purities Path", g: "s", on: "strike", if: ["eye"] }, x)); };
    put("Clarity", { x: "dmg", n: "eye" });
    if (gtag(u, "eyeSore")) u.gp.push({ x: "dmg", n: "sore", on: "strike", src: "Self-Loathing Clarity", tr: "Twenty Five Purities Path", g: "s" });
    if (gtag(u, "eyeCrit")) put("Every Weakness", { x: "critOn", n: "eyeCrit" });
    if (u.has["Twenty Five Cuts"]) put("Twenty Five Cuts", { x: "pierce", n: "clarity" });
    u.gp.push({ x: "immune", st: ["Poisoned"], src: "First Purity", tr: "Twenty Five Purities Path", g: "s" });
  }
  function eyeSays(u) {
    var n = clarityOf(u);
    return (n ? "Strikes deal +" + 2 * n + " damage. " + (u.last25 ? "The eye can't hurt you, and neither can any status." : "Each miss, and the first time a foe takes HP from you each round, costs you " + (eyeBite(u, n) ? eyeBite(u, n) + " HP." : "nothing."))
      : "The eye is as good as closed: no bonus, and it can't hurt you.") + (u.last25 ? "" : " You choose again at the start of your turn, from " + eyeFloor(u) + " to 3.");
  }
  // the start of their turn: how clearly do they look?
  async function openEye(u) {
    if (!eyeForm(u) || u.last25) return;
    var low = eyeFloor(u), foes = enemies(u).filter(function (f) { return !readManual(f); }), n;
    if (u.ctrl === "me" && asks()) {
      var tok = G.token, opts = [];
      for (var k = 3; k >= low; k--) opts.push({ label: k ? "Clarity " + k : "Clarity 0: look at nothing", v: k + 1,
        text: k ? "+" + 2 * k + " damage on Strikes" + (gtag(u, "eyeCrit") ? ", crits on " + (20 - k) + "+" : "") + (u.has["Twenty Five Cuts"] ? ", ignore " + k + " Armor" : "") + ". A miss or a wound costs you " + (eyeBite(u, k) ? eyeBite(u, k) + " HP" : "nothing")
          : u.has["The Font Within"] ? "The eye can't hurt you, and you regain " + Math.ceil(u.T / 2) + " vigor" : "No bonus, and the eye can't hurt you" });
      n = await askModal(u, "The eye that can't close", "How clearly does " + nm(u) + " look, until their next turn?", opts) - 1;
      if (G.token !== tok) return;
    } else {
      // the computer looks hard when it has the Flame to use it and the HP to pay for it
      var guard = foes.reduce(function (m, f) { return Math.min(m, guardOf(f, u)); }, 99);
      n = u.F + 2 < guard || u.HP <= 3 ? 0 : u.HP <= 6 ? 1 : 3;
    }
    u.clar = clamp(n || 0, low, 3);
    log("pc", nm(u) + (u.clar ? " looks: <b>Clarity " + u.clar + "</b>." : " looks at nothing: Clarity 0."));
    if (!u.clar && u.has["The Font Within"] && u.vig < u.vigmax) {
      var v = Math.min(Math.ceil(u.T / 2), u.vigmax - u.vig); u.vig += v; log("pc", nm(u) + " regains " + v + " vigor (The Font Within).");
    }
  }
  function eyeBite(u, n) { return Math.max(0, n - (u.has.Refuse ? 1 : 0)); }
  // the eye turns on them: after a miss, or the first wound each round. The two ways out are
  // used by themselves: the Flame when there's 2 or more in it, the shut eye when it matters
  function eyeHurts(u, missed) {
    var n = alive(u) && !u.last25 ? eyeBite(u, clarityOf(u)) : 0;
    if (!n || G.over) return;
    var flame = n > 1 && u.F < 10 && gtagRec(u, "eyeFlame"), shut = (u.HP <= n || bloodied(u)) && gtagRec(u, "eyeShut");
    if (flame) { onceUse(u, flame); addFlame(u, n); log("pc", nm(u) + " has heard it all before: +" + n + " Flame (I Already Knew)."); return; }
    if (shut) { onceUse(u, shut); u.clar = 0; log("pc", nm(u) + " shuts the eye: no harm, and Clarity 0 until their next turn (Look Away)."); return; }
    log("dmg", nm(u) + " sees exactly what went wrong.");
    damage(u, n, null, { past: true });
    if (!alive(u)) return;
    if (gtag(u, "eyeSore")) u.sore = n;
    if (missed && u.clar < 3 && gtag(u, "eyeHarder")) { u.clar++; log("pc", nm(u) + " looks harder: Clarity " + u.clar + "."); }
  }
  // a foe took HP from them
  function eyeStung(u, n) {
    u.eyeHit = true;
    if (!clarityOf(u) || u.roundFlags.eye || n <= Math.ceil(u.T / 2) && gtag(u, "eyeCalm")) return;
    u.roundFlags.eye = 1; eyeHurts(u);
  }
  // an area attack misses if it misses its first target
  async function eyeMiss(a, o) { if (a.side === "pc" && clarityOf(a) && !(o && o.noPay && (o.area || o.second))) { eyeHurts(a, true); await settleScars(); } }

  // What the path has cost them (styles.md, "What it costs"), from the creator
  function gaveUp(u, what) { var h = u && HEROES[u.key]; return !!h && (h.gave || []).indexOf(what) >= 0; }
  // HP or vigor from someone else: half of it reaches a hero who gave up comfort
  function given(u, by, n) { return u !== by && n > 1 && gaveUp(u, "Comfort") ? Math.ceil(n / 2) : n; }

  // ---- Leisure Kicks, pride (Beneath My Feet)
  // u.contempt: what they hold, up to contemptMax. Every Strike in the Form is a kick but
  // the killing blow, which is a tile of its own and strikes with { hands: true }.
  function prideForm(u) { return !!u && u.form === "Beneath My Feet"; }
  function kicks(u) { return prideForm(u) && (u.atags || []).indexOf("Unarmed") >= 0; }
  function contemptMax(u) { return Math.ceil(u.T / 2) + 2; }
  function contemptOf(u) { return prideForm(u) ? u.contempt || 0 : 0; }
  function kickAim(u, kind, o) { return kicks(u) && (kind === "press" || kind === "strike") && !(o && o.hands) ? contemptOf(u) : 0; }
  function heelDmg(u) { return kicks(u) && u.has["Rain of Heels"] ? Math.floor(contemptOf(u) / 2) : 0; } // the kicks' keystone
  function gainContempt(u, n, why) {
    if (!prideForm(u) || !alive(u)) return;
    var was = u.contempt || 0; u.contempt = Math.min(contemptMax(u), was + n);
    if (u.contempt > was) log("pc", nm(u) + "'s Contempt rises to " + u.contempt + " of " + contemptMax(u) + (why ? " (" + esc(why) + ")" : "") + ".");
  }
  function prideMiss(t, a) { if (prideForm(t) && a.side !== t.side) gainContempt(t, t.has.Shame ? 2 : 1, a.name + " missed"); }
  // a foe's Strike has cost them HP
  function tearSilk(t) {
    if (!contemptOf(t) || !alive(t)) return;
    if (t.has["Fine Silk"] && !t.once.fineSilk) { t.once.fineSilk = true; log("pc", nm(t) + " had the good robe on, and loses no Contempt (Fine Silk)."); return; }
    t.contempt = Math.max(0, t.contempt - 2);
    log("info", nm(t) + "'s silk is torn: Contempt falls to " + t.contempt + ".");
  }
  function handsWhy(u, t, any) {
    return first(!contemptOf(u) ? "you need some Contempt first" : "", t.kind === "mob" ? "a mob is never worth it" : "", band(u, t) > 0 ? "your hands only reach Close" : "", any || bloodied(t) ? "" : nm(t) + " isn't bloodied yet");
  }
  function worthyAfterAll(u, t) {
    var n = contemptOf(u); if (!n || !alive(u)) return;
    u.contempt = 0; log("info", nm(t) + " is still standing. They were worthy after all: " + nm(u) + " loses all " + n + " Contempt.");
    if (u.has["Perhaps You Were Worthy"]) { addHalo(u, n); log("pc", nm(u) + " gains " + n + " Halo (Perhaps You Were Worthy)."); }
  }
  // what follows a killing blow, whether it landed or not
  async function handsDone(u, t, r, o) {
    if (o.head && r.hit && alive(t) && bloodied(t)) { log("pc", "Faster than the eye can see, <b>the head leaves the body</b>."); moment(u.name + " took " + t.name + "'s head off."); defeat(t, u); }
    await settleScars();
    if (alive(t)) { worthyAfterAll(u, t); return; }
    if (!alive(u)) return;
    log("pc", nm(u) + "'s hands go back in their sleeves.");
    if (G.over) return;
    if (u.has["Wipe Your Hands"]) { var f = Math.ceil(contemptOf(u) / 2); addFlame(u, f); log("pc", nm(u) + " gains " + f + " Flame (Wipe Your Hands)."); }
    if (u.has["They All Saw That"]) {
      var saw = enemies(u).filter(function (f) { return band(f, u) <= 1; });
      saw.forEach(function (f) { f.pressHits += 1; });
      if (saw.length) log("pc", saw.map(nm).join(", ") + (saw.length > 1 ? " all saw" : " saw") + " that: −1 Guard (They All Saw That).");
    }
    if (u.has["Both Hands"] && !T().used["Both Hands"]) {
      var half = Math.ceil((r.dealt || 0) / 2), next = foesAtClose(u).filter(bloodied), pick = null;
      if (!half || !next.length) return;
      if (u.ctrl === "me" && asks()) pick = await askModal(u, "Both Hands", "The other hand: " + half + " damage, with no roll. If the foe is still standing, " + nm(u) + " loses all their Contempt.", next.map(function (f) { return { label: f.name, text: secret(f) ? "" : f.HP + " HP left", v: f }; }).concat([{ label: "Leave it in the sleeve", v: null }]));
      else pick = next.filter(function (f) { return gLeft(f) <= half; })[0];
      if (!pick) return;
      T().used["Both Hands"] = true; log("pc", nm(u) + "'s other hand finds " + nm(pick) + " (Both Hands)."); damage(pick, half, u);
      await settleScars();
      if (alive(pick)) worthyAfterAll(u, pick);
    }
  }
  // the least Flame that would finish f, with the hands or a kick (0: it can't)
  function finishes(u, f, hands) {
    return wagerChoices(u, f, hands ? 1 : minWager(u, f), u.F, { hands: hands }).filter(function (c) { return c.dmg >= gLeft(f); }).reduce(function (n, c) { return c.v; }, 0);
  }
  // the computer takes its hands out when only they will finish a foe, or when they save Flame for the next one
  async function aiPride(u) {
    if (!kicks(u) || !contemptOf(u) || T().struck || u.F < 1) return false;
    var list = foesAtClose(u).filter(function (f) { return !handsWhy(u, f); }).map(function (f) { return { f: f, n: finishes(u, f, true), kick: finishes(u, f, false) }; })
      .filter(function (x) { return x.n && (!x.kick || u.F - x.n >= 3); }).sort(function (a, b) { return a.n - b.n; });
    return !!list.length && await aiDo(u, "Killing blow", list[0].f, { wager: list[0].n });
  }

  // ---- Invincible Heavy Crashing Wave, at your lowest (Rising Tide)
  // u.drunk: cups this fight, u.jug: those from their own jug. Burden comes from the
  // creator (dots of Resources and Artifact) and the armour they have on.
  function lowForm(u) { return !!u && u.form === "Rising Tide"; }
  function burdenOf(u) { var h = HEROES[u.key]; return h ? (h.burden || 0) + (/\bheavy armour/i.test(h.gear || "") ? 1 : 0) : 0; }
  function longOdds(u) { var near = foesAtClose(u); return near.length > 1 || near.some(function (f) { return f.kind === "mob"; }); }
  // what their Depth is made of, as [number, why]
  function depthParts(u) {
    return [[u.has["The First Step to Royalty"] ? 2 : 1, "to start"], [-burdenOf(u), "Burden"], [u.drunk || 0, "drink"], [bloodied(u) ? 1 : 0, "bloodied"], [longOdds(u) ? 1 : 0, "outnumbered"]].filter(function (p) { return p[0]; });
  }
  function depthMax(u) { return u.has["One Hundred Thirty"] ? 99 : Math.ceil(u.T / 2) + 2; }
  function depthOf(u) { return clamp(depthParts(u).reduce(function (n, p) { return n + p[0]; }, 0), 0, depthMax(u)); }
  function depthWhy(u) { return depthParts(u).map(function (p) { return signed(p[0]) + " " + p[1]; }).join(", ") + (depthMax(u) < 99 ? "; never above " + depthMax(u) : ""); }
  function signed(n) { return (n < 0 ? "−" : "+") + Math.abs(n); }
  // the cups after the first (after the second, with Old Friend, the Jug) spoil their aim, in whatever Form they are
  function aimLost(u) { var h = u.drunk && HEROES[u.key]; return h ? Math.max(0, u.drunk - (h.abil.indexOf("Old Friend, the Jug") >= 0 ? 2 : 1)) : 0; }
  function royal(u) { return !!(u.has && u.has["The First Step to Royalty"]) && bloodied(u) && !burdenOf(u); }
  function clingEdge(u) {
    if (!lowForm(u) || !u.has["Nothing to Cling To"] || burdenOf(u) || depthOf(u) < 3) return 0;
    // a relic, the gourd that is never empty, has a power with the same name
    var h = HEROES[u.key], n = 0;
    if (!h || (h.relicPw || []).indexOf("Nothing to Cling To") < 0) return 1;
    Object.keys(h.plan || {}).forEach(function (k) { n += h.plan[k].filter(function (x) { return x.name === "Nothing to Cling To"; }).length; });
    return n > 1 ? 1 : 0;
  }
  // a cup of anything strong: their own jug, Wine of Lam or devil liquor
  function sip(u) {
    if (!lowForm(u)) return;
    var was = aimLost(u); u.drunk = (u.drunk || 0) + 1;
    log("pc", nm(u) + " has " + (u.drunk === 1 ? "a cup" : "cup number " + u.drunk) + ": Depth " + depthOf(u) + (aimLost(u) > was ? ", and −" + aimLost(u) + " to all attack rolls" : "") + ".");
  }
  async function passJug(u) {
    var list = allies(u).filter(function (a) { return !a.crew && alive(a) && band(a, u) === 0 && a.F < 10; }), a = null;
    if (!list.length) return;
    if (u.ctrl === "me" && asks()) a = await askModal(u, "Pass the Jug", "Who else is drinking? It's worth 1 Flame, and a curse on their next attack.", list.map(function (x) { return { label: x.name, text: x.F + " Flame", v: x }; }).concat([{ label: "Nobody", v: null }]));
    else a = list.filter(function (x) { var f = nearestFoe(x); return f && x.F + 1 === guardOf(f, x); })[0]; // the one more Flame that makes a Strike
    if (!a) return;
    addFlame(a, 1); a.nextCurse = (a.nextCurse || 0) + 1;
    log("pc", nm(a) + " has a cup as well: +1 Flame, and a curse on the next attack (Pass the Jug).");
  }
  function givers(u) { return allies(u).filter(function (a) { return !a.crew && alive(a) && a.F > 0 && band(a, u) <= 1; }); }
  function begBowl(u) {
    var g = givers(u);
    g.forEach(function (a) { a.F -= 1; });
    addFlame(u, g.length);
    log("pc", nm(u) + " holds out the bowl: " + (g.length ? g.map(nm).join(", ") + (g.length > 1 ? " give" : " gives") + " 1 Flame" + (g.length > 1 ? " each" : "") : "nobody has anything to give") + ".");
  }
  function swungWide(a, t) { if (lowForm(a) && a.has["Swinging Wide"] && a.drunk >= 2 && alive(t)) { t.wide = a.id; log("pc", "Nobody saw that coming: the next ally to attack " + nm(t) + " gets +1 boon (Swinging Wide)."); } }
  // Tsunami is worth it when it reaches more than the wave would anyway
  function tideFull(u) { var r = u.has["Shout That Moves the Sea"] ? 3 : 2; return enemies(u).filter(function (f) { return band(f, u) <= r; }).reduce(function (n, f) { return n + (f.kind === "mob" ? f.bodies : 1); }, 0) >= 4; }
  // The wave: once a turn, a foe hit at Close goes into the next one, and so on for Depth
  // more bodies. No roll; the nth takes n + 1 damage, and a mob loses a body each time.
  async function crashWave(a, t, o) {
    if (!alive(a) || a.waved === G.turnNo + ":" + (G.turn ? G.turn.u.id : "")) return;
    a.waved = G.turnNo + ":" + (G.turn ? G.turn.u.id : "");
    var all = o.gname === "Tsunami" || o.label === "Tsunami", far = all ? a.has["Shout That Moves the Sea"] ? 3 : 2 : a.has["Breaking Wave"] ? 1 : 0;
    var deep = depthOf(a), left = all ? 999 : deep + (a.has["High Tide"] && G.turn && G.turn.u === a && G.turn.pressHits ? 1 : 0);
    var hit = {}, caught = [], from = t, n = 0;
    function next() {
      var list = enemies(a).filter(function (f) { return alive(f) && band(f, all ? a : from) <= far && (f.kind === "mob" || f !== t && !hit[f.id]); });
      var mobs = list.filter(function (f) { return f.kind === "mob"; }), rest = list.filter(function (f) { return f.kind !== "mob"; }).sort(function (x, y) { return x.HP - y.HP; });
      // through the mobs first and the toughest foe last: that's when it's at its biggest
      return mobs.length && (!rest.length || rest.length < left) ? mobs[0] : rest[0];
    }
    function crash(f, dmg) { if (f.kind === "mob") damage(f, 1, a, { oneBody: true }); else damage(f, dmg, a, { math: ["The wave: " + a.name + " → " + f.name, "Armor included, at least 1", "= " + dmg + " damage"] }); }
    for (var f = left > 0 && next(); f; f = left > 0 && next()) {
      if (!n) log("pc", "The wave: " + nm(t) + " goes flying (" + (all ? "Tsunami" : "Depth " + deep) + ").");
      n++; left--;
      var dmg = Math.max(1, n + 1 + (a.has.Tsunami ? 1 : 0) - armorOf(f));
      hit[f.id] = 1; caught.push({ f: f, dmg: dmg });
      crash(f, dmg);
      from = f;
      if (G.over) return;
    }
    if (n) moment(a.name + "'s wave caught " + n + (n > 1 ? " more bodies." : " more body."));
    var last = caught[caught.length - 1];
    if (last && a.has["Heavy Crash"] && last.f.kind !== "mob" && alive(last.f)) { log("pc", "And it all lands on " + nm(last.f) + " (Heavy Crash)."); damage(last.f, Math.ceil(a.T / 2), a); }
    var again = caught.slice(0, -1).filter(function (c) { return alive(c.f); });
    if (caught.length > 1 && again.length && a.has["Second Wave"] && !a.once.secondWave && (!(a.ctrl === "me" && asks()) || await askModal(a, "Second Wave", "Once a fight: let the wave roll back through " + again.map(function (c) { return nm(c.f); }).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(", ") + " for the same damage again?", [{ label: "Roll it back", v: true }, { label: "Save it", v: null }]))) {
      a.once.secondWave = true; log("pc", "The wave rolls back (Second Wave).");
      again.reverse().forEach(function (c) { if (alive(c.f)) crash(c.f, c.dmg); });
    }
    await settleScars();
    if (G.over || !alive(a)) return;
    await waveCarry(a, t, caught.map(function (c) { return c.f; }).filter(function (x, i, l) { return l.indexOf(x) === i; }));
    await settleScars();
  }
  // Driving Force pushes everyone it touched, and Undertow drags those it caught
  async function waveCarry(a, t, caught) {
    var out = a.has["Driving Force"] ? caught.concat(caught.indexOf(t) < 0 ? [t] : []).filter(function (f) { return alive(f) && !gpushImmune(f, a); }) : [];
    var back = a.has.Undertow ? caught.filter(function (f) { return alive(f) && band(f, a) > 0 && !gpushImmune(f, a); }) : [];
    if (!out.length && !back.length) return;
    var go;
    if (a.ctrl === "me" && asks()) go = await askModal(a, "After the wave", "Where does it leave them?", (out.length ? [{ label: "Push them back a band", text: out.map(function (f) { return f.name; }).join(", ") + " (Driving Force)", v: "out" }] : []).concat(back.length ? [{ label: "Pull them in a band", text: back.map(function (f) { return f.name; }).join(", ") + " (Undertow)", v: "back" }] : [], [{ label: "Leave them where they lie", v: null }]));
    // the computer wants its crowd close: it only pushes over an edge or into someone
    else go = out.some(function (f) {
      var c = awayCell(f, a, true); if (!c) return false;
      return a.has["Cliff Edge"] && falls(feat(c.c, c.r, "hazard", f)) || a.has["Crushing Return"] && enemies(a).some(function (x) { return x !== f && out.indexOf(x) < 0 && x.pos === c.c; });
    }) ? "out" : back.length ? "back" : null;
    if (go === "out") {
      a.inWave = true;
      out.forEach(function (f) { if (alive(f)) moveAway(f, a, 1, true, true); });
      a.inWave = false;
    } else if (go === "back") back.forEach(function (f) {
      var p0 = f.pos; pullToward(f, a);
      if (f.pos !== p0 && alive(f) && a.has.Riptide) { setStatus(f, "Prone", 1, a); if (S(f, "Prone")) log("pc", nm(f) + " goes under: Prone (Riptide)."); }
    });
  }
  // the computer drinks deep in a crowd, and stops while its aim is good against one or two
  async function aiLow(u, t) {
    if (!lowForm(u)) return;
    var up = enemies(u), crowd = up.length > 2 || up.some(function (f) { return f.kind === "mob"; });
    if (crowd || (u.drunk || 0) < (u.has["Old Friend, the Jug"] ? 2 : 1)) await aiDo(u, "Drink", t);
    var give = givers(u).length, need = Math.max(1, guardOf(t, u));
    if (give && (give > 1 || u.F < need && u.F + give >= need)) await aiDo(u, "Begging Bowl", t);
  }

  // Howl of the Cursed (Cursed Flesh). u.beast: changed; u.hide of u.hideMax: the beast's own
  // health, spent before HP; u.wild: Wildness 0 to 3; u.changes: changes this fight;
  // u.prey: who a Lost beast is after; u.moon: "win" or "beast", the capstone's choice.
  // t.bitten: the hero whose Bite marked that foe.
  function hideFull(u) {
    var n = (3 + (u.has["Bigger Than the Door"] ? 1 : 0)) * u.T + (gtag(u, "pelt") ? 2 : 0); // the Beast keystone: 1 more a Tier
    return u.moon === "beast" ? 2 * n : n;
  }
  function mendHide(u, n, why) {
    var m = Math.min(n, (u.hideMax || 0) - (u.hide || 0));
    if (!u.beast || m <= 0) return;
    u.hide += m; log("pc", nm(u) + "'s Hide regains " + m + why + ": " + u.hide + "/" + u.hideMax + ".");
  }
  function clawed(u) { return (u.beast || !!u.has["Half-Changed"]) && !!u.has["Claws Come Out"] && u.unarmed; }
  function clawTag(u) { // claws are Bladed as well as Unarmed
    var i = u.atags.indexOf("Bladed"), on = clawed(u);
    if (on && i < 0) { u.atags.push("Bladed"); u.clawBlade = true; }
    else if (!on && u.clawBlade) { u.clawBlade = false; if (i >= 0) u.atags.splice(i, 1); }
  }
  // why this character can't change now, or ""
  function changeWhy(u) {
    if (u.beast) return "you're the beast already";
    if (!u.changes) return "";
    if (u.moon === "beast") return "the beast is spent until the fight ends";
    if (u.changes > 1 || !gtag(u, "myTerms")) return "once a fight";
    return !u.wasBeaten ? "only after you've been beaten back" : (UI.setup.seen || {})["terms:" + u.key] ? "once a session" : "";
  }
  async function beastChange(u) {
    var tok = G.token, start = u.moon ? 3 : 0;
    if (u.moon === "win" && u.has["Eyes Stay Yours"] && u.ctrl === "me" && asks()) {
      start = (await askModal(u, "The Last Moon", "How wild is " + nm(u) + " when they change?", [3, 2, 1, 0].map(function (n) { return { label: "Wildness " + n, text: "+" + wildEdge(n) + " Edge" + (n < 2 ? ", and +1 to hit (Eyes Stay Yours)" : ""), v: n + 1 }; }))) - 1;
      if (G.token !== tok) return;
    }
    if (u.changes) { (UI.setup.seen = UI.setup.seen || {})["terms:" + u.key] = 1; saveSetup(); }
    u.changes = (u.changes || 0) + 1; u.beast = true; u.wild = start; u.prey = null;
    u.hide = u.hideMax = hideFull(u);
    clawTag(u);
    fx("float", { on: u.id, text: "The beast!", cls: "crit" });
    log("pc", nm(u) + " changes: bones crack, and the beast stands up with a <b>Hide of " + u.hide + "</b>, spent before its own HP (Cursed Flesh).");
    moment(u.name + " turned into the beast.");
    if (gtag(u, "theLook")) foesAtClose(u).forEach(function (f) { if (f.F > 0) { f.F -= 1; log("pc", nm(f) + " loses 1 Flame (The Look on Their Faces)."); } });
  }
  function turnHuman(u) { u.beast = false; u.hide = 0; u.wild = 0; u.prey = null; clawTag(u); }
  // the Hide is gone, and the beast with it
  function beatenBack(u) {
    turnHuman(u); u.wasBeaten = true;
    log("dmg", nm(u) + "'s Hide breaks, and they're <b>beaten back</b>: human again.");
    fx("float", { on: u.id, text: "Beaten back", cls: "status" });
    if (gtag(u, "wakeUp")) { addFlame(u, 2); log("pc", nm(u) + " gains 2 Flame (Wake Up Swinging)."); }
    if (u.HP <= 0) return;
    if (gtag(u, "secondSkin") && u.F >= 2 && !S(u, "Dazed")) { u.F -= 2; log("pc", nm(u) + " spends 2 Flame and isn't Dazed (Second Skin)."); }
    else setStatus(u, "Dazed", 1, null);
  }
  function wildEdge(n) { return Math.max(1, n || 0); }
  function beastLost(u) { return !!u && !!u.beast && u.wild >= 3 && u.moon !== "win"; }
  // a Lost beast's prey: the nearest creature, a foe on a tie. It stays the prey until it drops
  function preyOf(u) {
    if (!G || !beastLost(u)) return null;
    var p = byId(u.prey);
    if (p && alive(p) && !p.vanishTill) return p;
    var named = u.has["It Knows My Name"] && u.moon !== "beast"; // the Leash keystone: never a friend
    var l = enemies(u).concat(named ? [] : allies(u).filter(function (a) { return alive(a) && !a.summon && !a.vanished && !a.vanishTill; }));
    l.sort(function (a, b) { return band(a, u) - band(b, u) || (a.side === u.side ? 1 : 0) - (b.side === u.side ? 1 : 0) || (b.id === UI.sel ? 1 : 0) - (a.id === UI.sel ? 1 : 0) || gLeft(a) - gLeft(b); });
    u.prey = l.length ? l[0].id : null;
    return l[0] || null;
  }
  // would a Lost beast go for a friend, as everyone stands now?
  function friendNear(u) {
    if (u.has["It Knows My Name"] && u.moon !== "beast") return false;
    var near = function (l) { return l.reduce(function (n, x) { return Math.min(n, band(x, u)); }, 99); };
    return near(allies(u).filter(function (a) { return alive(a) && !a.summon; })) < near(enemies(u));
  }
  function beastStart(u) {
    if (!beastLost(u)) return;
    u.prey = null;
    var p = preyOf(u);
    if (p) log(p.side === u.side ? "dmg" : "info", nm(u) + " is <b>Lost</b>: the beast wants " + nm(p) + ", and won't attack anyone else until their next turn.");
  }
  // one attack on the prey: a Strike if there's Flame for it, otherwise a Press.
  // The computer wagers as little as it can when the prey is a friend.
  async function preyAttack(u, p) {
    var m = minWager(u, p), w = p.side === u.side ? m : u.F, me = u.ctrl === "me" && asks();
    if (T().acts > 0) T().acts--;
    if (!T().struck && u.F >= m) {
      T().struck = true;
      if (me) w = (await askModal(u, "Your prey: " + p.name, wagerIntro(u, p, m, u.F, ""), wagerChoices(u, p, m, u.F))) || m;
      await strike(u, p, w, {});
    } else if (!T().pressed) { T().pressed = true; var r = await press(u, p, {}); if (r.hit) T().pressHits++; }
    await settleScars();
  }
  // the end of a beast's turn: a Lost one that hasn't gone for its prey does, and Wildness rises
  async function beastEnd(u) {
    if (!G || G.over || !alive(u) || !u.beast) return;
    var p = preyOf(u), t = T();
    if (p && t && !S(u, "Stunned") && !S(u, "Pacified") && !(t.preyHit === p.id) && (t.acts > 0 || p.side === u.side)) {
      if (band(u, p) > reachOf(u) && band(u, p) === 1 && !t.moved && !canMove(u) && !foesAtClose(u).length) { t.moved = true; await stepUnit(u, toward(u, p), "move"); }
      if (alive(u) && alive(p) && u.beast && band(u, p) <= reachOf(u)) {
        log("info", nm(u) + " can't hold the beast back: it goes for " + nm(p) + ".");
        await preyAttack(u, p);
      }
      if (G.over || !alive(u) || !u.beast) return;
    }
    if (u.moon === "beast" || u.wild >= 3) return;
    var next = u.wild + 1, risky = next === 3 && u.moon !== "win", free = gtag(u, "holdWild"), paid = !free && gtag(u, "biteTongue") && u.F >= 2, stay = false;
    if ((free || paid) && u.ctrl === "me" && asks()) {
      if (risky || next === 2 && u.has["Eyes Stay Yours"]) {
        var tok = G.token;
        stay = await askModal(u, "The beast stirs", nm(u) + "'s Wildness is about to rise to " + next + ".", [
          { label: "Hold it at " + u.wild, text: (free ? "It Knows My Name" : "2 Flame: Bite Your Tongue") + ". You stay at +" + wildEdge(u.wild) + " Edge", v: true },
          { label: "Let it rise", text: "+" + wildEdge(next) + " Edge" + (risky ? ", and you're Lost: you go for the nearest " + (free ? "foe" : "creature") : ""), v: null }]);
        if (G.token !== tok) return;
      }
    } else stay = paid && risky && friendNear(u);
    if (stay) { if (!free) u.F -= 2; log("pc", nm(u) + " holds the beast at Wildness " + u.wild + " (" + (free ? "It Knows My Name" : "Bite Your Tongue, 2 Flame") + ")."); return; }
    u.wild = next;
    log("pc", nm(u) + "'s Wildness rises to " + next + ": +" + wildEdge(next) + " Edge" + (risky ? ". They're <b>Lost</b> from their next turn, unless an ally calls them back" : "") + ".");
  }
  // allies close enough to hear their name, once a round each
  function callable(u) { return allies(u).filter(function (a) { return alive(a) && a.beast && !a.moon && a.wild > 0 && band(a, u) <= 1; }); }
  // the capstone: which of you won?
  async function lastMoon(u, me, tok) {
    var had = (UI.setup.moon || {})[u.key] || "win", o = [
      { label: "You win", text: "No trigger, never Lost, and you choose how wild you start", v: "win" },
      { label: "The beast wins", text: "Start as the beast, at Wildness 3, with twice the Hide. Nobody can call you back", v: "beast" }];
    if (had === "beast") o.reverse();
    u.moon = me ? await askModal(u, "The Last Moon", "Which of them won, " + nm(u) + " or the beast?", o) : had;
    if (G.token !== tok) return;
    (UI.setup.moon = UI.setup.moon || {})[u.key] = u.moon; saveSetup();
    if (u.moon === "beast") await beastChange(u);
  }
  // The Pack: foes you've Bitten, up again on your side
  function bittenDead(u) { return G.units.filter(function (f) { return f.side === "foe" && f.bitten === u.id && !alive(f) && !f.asleep && !f.risen; }); }
  function packRise(u, n, name) {
    bittenDead(u).slice(0, n).forEach(function (f) {
      f.risen = true;
      var c = baseUnit({ key: "summon-beast", side: "pc", ctrl: "ai", kind: "mob", name: f.name + " (turned)", T: u.T, Def: 8 + u.T, armor: 0, guard: 1, edge: 0, hit: u.hit || 0, F: 0, reach: 0, has: {}, crew: true, summon: "beast", owner: u.id, vigmax: 0 });
      c.bodies = c.startBodies = 1; c.thr = 99; c.maxHP = c.HP = 1;
      setCell(c, f.pos !== undefined ? f.pos : u.pos);
      G.units.push(c);
      u.summons = (u.summons || []).concat([c.id]);
      log("pc", nm(f) + " gets up again, wrong, and on " + esc(u.name) + "'s side until the end of the fight (" + esc(name) + "): one hit drops it, and the Flame from its Presses goes to " + esc(u.name) + ".");
    });
  }

  // Impatient, mastered: the first turn of the fight is theirs
  function goesFirst(u) { return G.round === 1 && gtag(u, "headStart") && !(u.gonce && u.gonce.headStart); }
  // `again`: the turn is already under way (taken back with Undo past End turn)
  async function takeTurn(u, bonusActs, again) {
    var prev = again ? null : G.turn;
    if (!again) {
      if (!bonusActs) u.acted = u.lieut ? (u.acted || 0) + 1 : 1;
      var acts = bonusActs ? bonusActs : startTurn(u);
      G.turn = newTurnCtx(u, acts, !!bonusActs);
      if (!bonusActs) BAG.goldTurn(u, G.turn);
      if (!bonusActs && G.round === 1 && u.facts && u.facts.ambush && gtag(u, "ambushExtra") && !u.gonce0) { u.gonce0 = 1; G.turn.acts++; log("pc", nm(u) + " has an extra action from ambush (Killing Ground)."); }
      if (goesFirst(u) && !bonusActs) { u.gonce.headStart = 1; G.turn.acts++; log("pc", nm(u) + " can't wait: first to act, with an extra action (Impatient)."); }
      if (u.extraNow) { G.turn.extra = u.extraNow; u.extraNow = null; }
      if (u.ctrl === "me" && UI.rangeFrom !== u.id) UI.rangeFrom = null;
      await settleScars();
      if (u.vanished) await reappear(u);
      if (u.vanishTill) await gReturn(u);
      if (u.bonusFull) { G.turn.moved = false; u.bonusFull = false; }
      log("turn", nm(u) + (bonusActs ? " takes an action now" : "'s turn") + (acts === 0 ? " (Stunned: no actions)" : acts === 1 && !bonusActs && S(u, "Dazed") ? " (Dazed: one action)" : "") + ".");
      if (!bonusActs) beastStart(u);
      if (!bonusActs && eyeForm(u) && alive(u)) { var eyeTok = G.token; render(); await openEye(u); if (G.token !== eyeTok) return; }
      if ((u.tpl === "hunter" || u.custom && u.disc === "The Hunter") && (!u.quarry || (u.T >= 2 && !alive(byId(u.quarry))))) { u.quarryLocked = false; autoQuarry(u); }
      else if (!bonusActs && hunts(u) && !hunterOf(u) && (!u.quarry || quarryFell(u))) { u.quarryLocked = false; autoQuarry(u); }
    }
    var myToken = G.token;
    render();
    if (u.ctrl === "me" && alive(u)) {
      await playerTurn(u);
      // "Let them loose", or the computer takes over for a player who left
      if ((u.lieut && G.turn && G.turn.crewAuto || G.turn && G.turn.handed) && G.token === myToken && alive(u) && !G.over) await aiHeroTurn(u);
    }
    else if (alive(u)) await aiHeroTurn(u);
    if (G.token !== myToken) return;
    if (!bonusActs) { await bladeThirst(u); await beastEnd(u); if (formUp(u)) await soulEnd(u); if (G.token !== myToken) return; endTurn(u); }
    await settleScars();
    G.turn = prev;
    UI.pending = null;
    if (G.extraTurn === u.id && !bonusActs) { G.extraTurn = null; u.extraNow = u.extraBy || "extra"; u.extraBy = null; log("pc", nm(u) + " cuts the moment and acts again."); await takeTurn(u); }
    render();
  }

  // at Tier I, marking a new Quarry once yours has fallen takes an action
  // (someone who knows Fierce Horse Soul can change it for an action while it stands, and names a new one for free)
  function quarryPaid(u) { return hunterOf(u) ? quarryFell(u) && u.T < 2 : !!u.quarry && !quarryFell(u) && !!u.quarryLocked; }
  function quarryFell(u) { return !!u.quarry && !alive(byId(u.quarry)); }
  function autoQuarry(u) {
    var foes = enemies(u);
    if (!foes.length) return;
    var q = foes.filter(function (f) { return f.kind !== "mob"; }).sort(function (a, b) { return b.T - a.T || b.HP - a.HP; })[0] || foes[0];
    nameQuarry(u, q);
  }
  function hunterOf(u) { return u.tpl === "hunter" || !!u.custom && u.disc === "The Hunter"; }
  // a new Quarry; the breath stored for the old one is gone (Fierce Horse Soul)
  function nameQuarry(u, q) {
    if (u.quarry && u.quarry !== q.id && u.store) { u.store = 0; u.relOn = false; log("info", nm(u) + "'s stored breath is gone with the old Quarry."); }
    u.quarry = q.id;
    log("pc", nm(u) + " marks " + nm(q) + " as the Quarry.");
  }

  // ------------------------------------------------------------ Fierce Horse Soul, the hunt
  // A companion art (styles.md#fierce-horse-soul): one Quarry (u.quarry, shared
  // with the Hunter's), breath stored for it (u.store), and what to do with the
  // breath when a Strike next hits it (u.relOn: true for damage, "mend" for HP).
  function hunts(u) { return !!(u && u.has && u.has["Relentless Pursuit"]); }
  function preySeen(u) {
    var q = byId(u.quarry);
    if (!alive(q) || S(u, "Blinded")) return false;
    // a Hunter's Quarry can't hide from them
    return hunterOf(u) || !S(q, "Concealed") && !(q.def && q.def.invisible && !(q.lit >= G.round));
  }
  // up, or over water: only Every Step Followed goes there
  function hardGround(u, p) {
    if (u.pos === p.pos) return false;
    return !!feat(u.pos, 0, "high") && !feat(p.pos, 0, "high") || (ZS()[u.pos] || {}).t === "water" && (ZS()[p.pos] || {}).t !== "water";
  }
  function breathMax(u) { return u.T + 1; }
  function breathIn(u, n, why) {
    var had = u.store || 0;
    u.store = Math.max(had, Math.min(breathMax(u), had + n));
    if (u.store > had) log("pc", nm(u) + " stores the breath: " + u.store + " held" + why + ".");
  }
  // a Strike has hit: the damage that stored breath adds, if it's let go now
  function letGo(a, t, o) {
    if (!a.relOn || !a.store || a.side !== "pc" || a.quarry !== t.id || !hunts(a)) return 0;
    var n = a.store * (o.breath2 ? 2 : 1), mend = a.relOn === "mend";
    a.store = 0; a.relOn = false;
    if (!mend) { log("pc", nm(a) + " lets the whole breath go: +" + n + " damage (Store the Breath)."); return n; }
    var hp = Math.min(n, a.maxHP - a.HP);
    a.HP += hp;
    log("pc", nm(a) + " lets the breath go into their own body: +" + hp + " HP (Breath Mends Body).");
    return 0;
  }
  // out of the fight and alive: HP that low, for Taken Alive
  function takeable(u, t) {
    return !!t && (t.kind === "mob" ? t.bodies * t.thr : t.HP) <= u.T * (t.guilty ? 3 : 2);
  }
  function huntEnd(u) {
    if (!hunts(u)) return;
    if (u.quarry && !hunterOf(u)) u.quarryLocked = true;
    if (u.has["Store the Breath"] && preySeen(u)) breathIn(u, G.turn.cut ? 1 : 2, "");
  }
  // the computer takes its Quarry alive when a Strike wouldn't end it
  async function aiTake(u, t) {
    if (!hunts(u) || T().struck || u.F + u.edge - armorOf(t) >= t.HP + t.vig && u.F >= guardOf(t, u)) return false;
    return aiDo(u, ownId("Taken Alive"), t);
  }

  // your target stays from turn to turn while it's standing; otherwise the nearest foe
  function aimFirst(u) {
    var t = byId(UI.sel);
    if (t && alive(t) && t.side === "foe") return;
    var near = enemies(u).sort(function (a, b) { return band(a, u) - band(b, u); })[0];
    UI.sel = near ? near.id : null;
  }
  function playerTurn(u) {
    return new Promise(function (resolve) {
      G.waiting = { kind: "act", u: u, resolve: function () { G.waiting = null; resolve(); } };
      if (localU(u)) aimFirst(u);
      render();
    });
  }

  // ------------------------------------------------------------ actions
  // Each action: {id, label, group, text, cost, avail(u,t)->reason or "", run(u,t,opts)}
  function T() { return G.turn; }
  function inReach(u, t, r) { return t && band(u, t) <= (r === undefined ? reachOf(u) : r) && (!S(u, "Blinded") || band(u, t) === 0 || blindAim(u, t)); }
  function needAct(n) { return T().acts >= (n || 1) ? "" : "no actions left"; }
  function strikeSlot() { return T().struck ? "already used your Strike this turn" : ""; }
  function pressSlot() { return T().pressed ? "already Pressed this turn" : ""; }
  function usedName(id) { return T().used[id] ? "already used this turn" : ""; }
  function foeTarget(t, calm) { var pr = !calm && G.turn && preyOf(G.turn.u); return t && t.side === "foe" && alive(t) ? pr && pr !== t ? "the beast only wants " + pr.name : (t.def && t.def.invisible && !(t.lit >= G.round) && G.turn && G.turn.u && band(G.turn.u, t) > 0 && !heartOf(G.turn.u, t) ? "can't be seen beyond Close" : "") : "pick a foe"; }
  // does this action aim at a foe? (then tapping a foe on the map starts it)
  function targets(a, u) { try { return a.avail(u, null) === "pick a foe"; } catch (e) { return true; } }
  function minWager(u, t, ignoreGuard, gm) {
    if (ignoreGuard || (u.gp && u.gp.length && gmatch(u, "ignGuard", "strike", t, gctx(u, t, "strike", { preview: true })).length)) return 1; return Math.max(1, guardOf(t, u) - (gm || 0)); }
  // the wager choices for a Strike-like action, best first: one row per amount with rough damage
  function wagerChoices(u, t, min, max, o) {
    o = o || {};
    var dark = secret(t), arm = o.ignoreArmor || dark ? 0 : Math.max(0, armorOf(t) - (u.pierce || 0) - (u.form === "First Cut" ? 1 : 0)), out = [];
    var base = u.edge + (u.nextEdge || 0) + (u.kind === "mob" && u.bodies >= 3 ? Math.floor(u.bodies / 3) : 0) + (u.has["One Cut"] && u.firstStrike || o.bladeless ? u.T : 0) + (o.will || 0);
    var ga = o.gen || {};
    if (ga.edge && ga.edge !== "W") base += gv(ga.edge, u);
    if (ga.edgeFrom) base += (ga.edgeFrom === "Guard" ? u.guard : u.halo || 0) - u.edge;
    if (ga.dmg) base += gv(ga.dmg, u);
    if (ga.pierce && ga.pierce !== "all") arm = Math.max(0, arm - ga.pierce);
    if (ga.asDrawn) u.asHold = ga.asDrawn;
    for (var x = max; x >= min; x--) {
      var gdec = u.gdecl && (!u.gdecl.id || u.gdecl.id === t.id);
      var all = (x === u.F || gdec) && x > 0 ;
      var gx = u.gp && u.gp.length ? gctx(u, t, "strike", { wager: x, preview: true, declared: all, crash: !!ga.weight }) : null;
      var gb = gx ? gsum(u, "edge", "strike", t, gx).n + gsum(u, "dmg", "strike", t, gx).n : 0;
      var gpn = gx ? gsum(u, "pierce", "strike", t, gx).n : 0;
      if (u.relOn && u.relOn !== "mend" && u.quarry === t.id && hunts(u)) gb += (u.store || 0) * (ga.fist ? 2 : 1);
      if (ga.fist && t.guilty) arm = 0;
      gb += clingEdge(u) + (u.borrowed ? u.borrowed.n : 0) + (o.hands ? 2 * contemptOf(u) : heelDmg(u));
      if (o.hands && u.has["Both Hands"]) arm = 0;
      var dm = Math.max(0, Math.floor(x * (o.doubleWager ? 2 : ga.wagerMult || 1)) + base + gb + (all ? u.T : 0) - (gpn >= 99 ? 0 : Math.max(0, arm - gpn)));
      if (ga.mult) dm *= ga.mult;
      if (ga.flat) dm = gv(ga.flat, u);
      if (skinHard(u) || gx && gmatch(u, "halfOut", "strike", t, gx).length) dm = Math.ceil(dm / 2);
      if (u.whole) dm = 0;
      var ov = overFlame(u, x);
      out.push({ dmg: dm, label: "Wager " + x + (gdec && all ? " (Declared: " + u.gdecl.why + ")" : all ? " (all in: Declared)" : ""), v: x,
        text: "About " + dm + " damage on a hit" + (dark && !o.ignoreArmor ? ", less its Armor" : "") + (gdec ? "; a miss loses only 1 Flame" : all ? "; a miss loses all your Flame" : "") + (ov ? ov.spare ? "; Hidden Channel spares you" : "; costs you " + ov.n + " HP" : "") });
    }
    if (ga.asDrawn) u.asHold = 0;
    return out;
  }
  function wagerIntro(u, t, min, max, capText, lead, noOdds) {
    return (lead || "You have <b>" + u.F + "</b> Flame.") + " Wager " + min + (max > min ? "–" + max : "") + " (" + (min > 0 ? "Guard " + guardOf(t, u) : "no minimum") + (capText ? ", " + capText : "") + ")." + (noOdds || secret(t) ? "" : " " + hitChance(u, t, "strike").p + "% to hit.");
  }
  var EMPTY = "your gun is empty: load it first";
  function wagerOk(u, t, ignoreGuard, cap, gm) {
    if (!t) return "pick a foe";
    if (gunEmpty(u, t)) return EMPTY;
    var m = minWager(u, t, ignoreGuard, gm);
    if (u.F < m) return "needs " + m + " Flame (Guard " + guardOf(t, u) + ")";
    if (cap !== undefined && cap < m) return "Guard is above the cap of " + cap;
    return "";
  }
  function crewAttack() { return T().pressed || T().struck ? "the crew has made its attack this turn" : ""; }
  function first() { for (var i = 0; i < arguments.length; i++) if (arguments[i]) return arguments[i]; return ""; }
  function inLoadout(u, id) { return u.loadout.indexOf(id) >= 0; }

  function strikeExtras(u, t) {
    var x = {};
    if (u.clanFirst && S(u, "Concealed")) { x.ignoreGuard = true; if (u.has["Lizard Patience"]) x.ignoreArmor = true; }
    if (u.tpl === "hunter" && u.unseen && t && !t.attackedBy[u.id]) x.ignoreGuard = true;
    return x;
  }

  function drawFree(u) { return gtag(u, "drawTwice") && (u.gonce.drawTwice || 0) < 2; }
  function feintCost(u, t) { return u.gp ? gCost(u, "Feint", t, u.feintCost) : u.feintCost; }
  function rushBands(u) { var n = 1; if (u.gp && u.gp.length) gmatch(u, "rush", null, null, {}).forEach(function (c) { n = Math.max(n, c.n); }); return n; }
  function pressAllies(u) { return sideOf(u.side).filter(function (a) { return a !== u && !a.crew && band(a, u) === 0; }); }
  function healSelfLeft(u) { return gtag(u, "healSelf") && !u.gonce["healSelf"]; }

  function holdCost(u) { return u.has && u.has["Nothing Is Too Big"] ? 2 : 3; }
  var ACTIONS = [
    { id: "Press", group: "attack", avail: function (u, t) { return first(foeTarget(t), needAct(), pressSlot(), inReach(u, t, reachOf(u, "press")) ? "" : "out of reach"); },
      run: async function (u, t) { T().pressed = true; T().acts--; var r = await press(u, t); if (r.hit) T().pressHits++; afterPress(u); } },
    { id: "Strike", group: "attack", wager: true, avail: function (u, t) { var x = strikeExtras(u, t); return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", wagerOk(u, t, x.ignoreGuard)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; var x = strikeExtras(u, t); await doHeroStrike(u, t, o.wager, Object.assign(x, o)); } },
    // ---- the Boss's crew, when you command it: a mob makes one attack a turn (foes.md)
    { id: "Crew Press", label: "Press", textId: "Crew Press", group: "attack", crew: true,
      avail: function (u, t) { return first(foeTarget(t), needAct(), crewAttack(), inReach(u, t) ? "" : "out of reach"); },
      run: async function (u, t) { T().pressed = true; T().struck = true; T().acts--; await press(u, t); } },
    { id: "Crew Strike", label: "Strike", textId: "Crew Strike", group: "attack", wager: true, crew: true,
      avail: function (u, t) { return first(foeTarget(t), needAct(), crewAttack(), inReach(u, t) ? "" : "out of reach", wagerOk(u, t)); },
      run: async function (u, t, o) { T().pressed = true; T().struck = true; T().acts--; await strike(u, t, o.wager, {}); } },
    { id: "Feint", group: "attack", cost: function (u) { return feintCost(u, aimOf(u)); }, avail: function (u, t) { var fc = feintCost(u, t); return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= fc ? "" : "needs " + fc + " Flame", t && t.kind === "mob" ? "a mob can't be Exposed" : t && allies(t).some(function (p) { return ffx(p).drill && band(p, t) <= 1; }) ? "drilled against Feints" : ""); },
      run: async function (u, t) {
        var fc = feintCost(u, t); if (u.gp) gCostUse(u, "Feint", t);
        T().struck = true; T().acts--;
        await gambit(u, t, fc, "Feint", function (x) { setStatus(x, "Exposed", gtag(u, "feintLong") ? 2 : 1, u); if (gtag(u, "feintDaze")) setStatus(x, "Dazed", 1, u); if (gtag(u, "feintHush")) { x.noIntBy = u.id; log("pc", nm(x) + " can't interrupt until " + nm(u) + "'s next turn (Feint Master)."); } log("info", nm(x) + " is <b>Exposed</b>" + (gtag(u, "feintDaze") ? " and Dazed" : "") + "."); });
      } },
    // ---- Cutter
    { id: "Draw and Cut", group: "abil", cap: function (u) { return gtag(u, "drawFree") ? 99 : u.T + 2; }, show: function (u) { return inLoadout(u, "Draw and Cut"); },
      avail: function (u, t) { return first(foeTarget(t), drawFree(u) ? "" : needAct(), usedName("Draw and Cut"), pressSlot(), strikeSlot(), inReach(u, t) ? "" : "out of reach"); },
      run: async function (u, t, o) {
        T().used["Draw and Cut"] = true; T().pressed = true; T().struck = true;
        if (drawFree(u)) { u.gonce.drawTwice = (u.gonce.drawTwice || 0) + 1; log("pc", nm(u) + " spends no action on it (" + (2 - u.gonce.drawTwice) + " left this fight)."); } else T().acts--;
        log("pc", nm(u) + " draws and cuts in one motion.");
        var r = await press(u, t, { gname: "Draw and Cut" }); if (r.hit) T().pressHits++;
        if (!alive(t)) return;
        // the wager is chosen after the Press, from the Flame you have now
        var cap = gtag(u, "drawFree") ? 99 : u.T + 2, m = minWager(u, t), top = Math.min(cap, u.F), w;
        if (top < m) { log("info", "Not enough Flame to cut through (Guard " + guardOf(t, u) + ")."); afterPress(u); return; }
        if (u.ctrl === "me") {
          var ch = wagerChoices(u, t, m, top);
          ch.push({ label: "Don't cut", text: "Keep your Flame; the Strike is spent", v: 0 });
          w = await askModal(u, "Draw and Cut: the cut", wagerIntro(u, t, m, top, cap > 90 ? "" : "cap Tier + 2 = " + cap + (u.F > cap ? ", so not all in" : ""), "You have <b>" + u.F + "</b> Flame after the Press."), ch);
          if (!w) { log("info", nm(u) + " holds the cut."); afterPress(u); return; }
        } else w = clamp(o.wager || u.F, m, top);
        await doHeroStrike(u, t, w, { label: "Draw and Cut" });
        afterPress(u);
      } },
    // ---- Monk
    { id: "Bottle to the Head", group: "abil", show: function (u) { return inLoadout(u, "Bottle to the Head"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), usedName("Bottle to the Head"), pressSlot(), inReach(u, t) ? "" : "out of reach"); },
      run: async function (u, t) { T().used["Bottle to the Head"] = true; T().pressed = true; T().acts--; var r = await press(u, t, { label: "Bottle to the Head", onHit: function (x) { setStatus(x, "Dazed", 1, u); log("pc", nm(x) + " is <b>Dazed</b> by the bottle."); } }); if (r.hit) T().pressHits++; } },
    { id: "Pankration Hold", group: "abil", cost: holdCost, show: function (u) { return inLoadout(u, "Pankration Hold"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), band(u, t) === 0 ? "" : "needs Close", u.F >= holdCost(u) ? "" : "needs " + holdCost(u) + " Flame", t && t.heldBy ? "already held" : ""); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, holdCost(u), "Pankration Hold", function (x) { holdFoe(u, x); log("pc", nm(x) + " is held: Immobile until someone breaks free."); }, { label: "Pankration Hold", ignoreScale: !!u.has["Bigger They Are"] }); } },
    { id: "Hundred Fists", group: "abil", show: function (u) { return inLoadout(u, "Hundred Fists"); },
      avail: function (u, t) { return first(needAct(), usedName("Hundred Fists"), pressSlot(), foesAtClose(u).length ? "" : "no foe at Close"); },
      run: async function (u, t) {
        T().used["Hundred Fists"] = true; T().pressed = true; T().acts--;
        log("pc", nm(u) + " throws a hundred fists.");
        var hits = {}; // no more than two against the same foe
        for (var i = 0; i < 3 && alive(u); i++) {
          var near = foesAtClose(u).filter(function (f) { return (hits[f.id] || 0) < 2; });
          if (!near.length) break;
          var x = near.indexOf(t) >= 0 ? t : near[0];
          hits[x.id] = (hits[x.id] || 0) + 1;
          var r = await press(u, x); if (r.hit) T().pressHits++;
        }
      } },
    { id: "Mockery", group: "abil", cost: 2, show: function (u) { return inLoadout(u, "Mockery"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= 2 ? "" : "needs 2 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 2, "Mockery", function (x) { setStatus(x, "Dazed", 1, u); x.hated = u.id; setStatus(x, "Hatred", 1, u); log("pc", nm(u) + " mocks " + nm(x) + " into a rage: Dazed, and Hatred of " + nm(u) + "."); }); } },
    { id: "Kindle", group: "abil", show: function (u) { return u.path === "Breath"; }, picker: "kindle",
      avail: function (u) { return first(gtag(u, "kindleFree") && !T().used.kindleFree ? "" : needAct(), u.F >= 1 ? "" : "needs Flame"); },
      run: async function (u, t, o) {
        // Blaze of Glory: Kindles double while bloodied, and mastered, one a turn costs no action
        var k2 = gtag(u, "kindle2") ? 2 : 1;
        if (gtag(u, "kindleFree") && !T().used.kindleFree) T().used.kindleFree = true; else T().acts--;
        var who = byId(o.ally) || u;
        if (o.mode === "flame") { var n = Math.min(o.n || 1, u.F); u.F -= n; addFlame(who, n * k2); gainHalo(u); log("pc", nm(u) + " kindles " + nm(who) + ": +" + n * k2 + " Flame" + (k2 > 1 ? ", doubled (Blaze of Glory)" : "") + "."); if (u.creed === "Dead Man") { addFlame(u, 1); log("pc", nm(u) + " gains 1 Flame for giving it away (Dead Man)."); } }
        else if (o.mode === "vigor") {
          var m = Math.min(o.n || 1, u.F);
          u.F -= m; var kv = given(who, u, 2 * m * k2); who.vig = Math.min(who.vigmax, who.vig + kv);
          log("pc", nm(u) + " kindles " + (who !== u ? nm(who) : u.custom ? "themself" : "himself") + ": +" + kv + " vigor.");
          if (who !== u && u.creed === "Dead Man") addFlame(u, 1);
          gainHalo(u);
        } else if (o.mode === "clear") {
          var s = Object.keys(who.st).filter(bad)[0];
          u.F -= 2; gainHalo(u); if (s) { clearStatus(who, s); log("pc", nm(u) + " clears " + s + " from " + nm(who) + "."); }
        }
      } },
    // ---- Boss
    { id: "Get Him!", group: "abil", show: function (u) { return inLoadout(u, "Get Him!"); },
      avail: function (u, t) { var ls = lackeysOf(u); return first(foeTarget(t), needAct(), usedName("Get Him!"), ls.length ? "" : "the crew is gone", ls.some(function (c) { return band(c, t) <= c.reach + 1; }) ? "" : "the crew can't reach"); },
      run: async function (u, t) {
        T().used["Get Him!"] = true; T().acts--;
        log("pc", nm(u) + ": <b>“Get him!”</b> Every lackey Presses " + nm(t) + ".");
        var n = 0, got = 0;
        lackeysOf(u).filter(function (c) { return band(c, t) <= c.reach + 1; }).forEach(function (c) {
          if (band(c, t) > c.reach) setCell(c, t.pos, rowOf(t));
          var k = c.kind === "mob" ? c.bodies : 1, hits = 0;
          for (var i = 0; i < k && alive(t) && alive(c); i++) {
            var r = rollAttack(c, t, "press", { hit: gtag(u, "getHimHit") ? 1 : 0 });
            if (r.hit) { hits++; t.pressHits += 1; if (haloLit(u, 3)) addFlame(u, 1); }
          }
          if (hits) addFlame(c, 2);
          noteAttack(c, t);
          n += k; got += hits;
        });
        log("roll", "The crew lands " + got + " of " + n + " Presses. " + nm(t) + "'s Guard is now " + guardOf(t, u) + ".");
        if (gtag(u, "getHimInt") && alive(t)) { t.intReady = false; log("pc", nm(t) + " loses its interrupt this round (Get Him!)."); }
        await pause(400);
        if (gtag(u, "getHimStrike")) await gThen(u, t, {}, "Get Him!");
      } },
    { id: "Make an Example", group: "abil", show: function (u) { return inLoadout(u, "Make an Example"); }, picker: "example",
      avail: function (u) { var c = byId(u.crewId); return first(needAct(), usedName("Make an Example"), alive(c) || gtag(u, "exampleFree") && !u.gonce.example ? "" : "no lackeys left"); },
      run: async function (u, t, o) {
        T().used["Make an Example"] = true; T().acts--;
        var c = byId(u.crewId);
        var spare = gtag(u, "exampleFree") && !u.gonce.example, xf = gtag(u, "example4") ? 4 : 3;
        if (spare) { u.gonce.example = true; log("pc", "It costs no lackey this time (once a fight)."); } else c.bodies -= 1;
        if (gtag(u, "exampleDaze")) { var xd = foesAtClose(u).filter(function (f) { return !S(f, "Dazed"); }).sort(function (a, b) { return b.T - a.T; })[0]; if (xd) { setStatus(xd, "Dazed", 1, u); if (S(xd, "Dazed")) log("pc", nm(xd) + " is Dazed by the sight."); } }
        if (o.mode === "auto") { u.autoGambit = true; log("pc", nm(u) + " makes an example of a lackey: the next gambit hits automatically."); }
        else { addFlame(u, xf); log("pc", nm(u) + " makes an example of a lackey: +" + xf + " Flame."); }
        if (c && c.bodies <= 0) { c.gone = true; log("info", "The crew is gone."); }
        heroics(u, "lackey");
      } },
    { id: "Rally", group: "abil", show: function (u) { return inLoadout(u, "Rally"); },
      avail: function (u) { return first(needAct(), usedName("Rally"), lostLackeys(u) || lieutHurt(u) ? "" : "the crew is whole"); },
      run: async function (u) {
        T().used["Rally"] = true; T().acts--;
        var c = byId(u.crewId), full = gtag(u, "rallyLieut"), left = full && !lieutsOf(u).length ? 99 : gtag(u, "rally3") ? 3 : 2;
        // a fallen Lieutenant is one of the lost lackeys, and the first one back
        lieutsOf(u).filter(function (l) { return l.down; }).slice(0, left).forEach(function (l) {
          left--; l.down = false; l.st = {}; l.pressHits = 0; l.vig = 0;
          l.HP = full ? l.maxHP : Math.ceil(l.maxHP / 4); setCell(l, u.pos);
          log("pc", nm(u) + " hauls " + nm(l) + " back up (" + l.HP + "/" + l.maxHP + " HP).");
        });
        if (full) lieutsOf(u).filter(function (l) { return alive(l) && l.HP < l.maxHP; }).forEach(function (l) { l.HP = l.maxHP; log("pc", nm(l) + " is back to full HP (Rally)."); });
        if (gtag(u, "rallyClose")) lieutsOf(u).filter(alive).forEach(function (l) { setCell(l, u.pos); });
        var n = c ? Math.min(left, c.startBodies - Math.max(0, c.bodies)) : 0;
        if (n > 0) {
          if (c.gone || c.bodies <= 0) { c.gone = false; c.routed = false; c.bodies = 0; setCell(c, u.pos); }
          c.bodies += n;
          log("pc", nm(u) + " whistles up the crew: " + n + " lackey" + (n > 1 ? "s" : "") + " back (" + c.bodies + " now).");
        }
        if (c && alive(c) && gtag(u, "rallyClose")) setCell(c, u.pos);
      } },
    { id: "Shove", group: "attack", cost: function (u) { return gambitCost(u, "Shove", aimOf(u)); },
      avail: function (u, t) { var c = gambitCost(u, "Shove", t); return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= c ? "" : "needs " + c + " Flame", t && S(t, "Immobile") ? "it can't be moved" : ""); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, gambitCost(u, "Shove", t), "Shove", function (x) { return pushAway(x, u); }, { label: "Shove", ignoreScale: gtag(u, "pushScale") }); } },
    { id: "Smashing Sweep", label: "Sweep", group: "abil", cost: function (u) { return gambitCost(u, "Smashing Sweep", aimOf(u)); }, show: function (u) { return u.smashing; },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= gambitCost(u, "Smashing Sweep", t) ? "" : "needs " + gambitCost(u, "Smashing Sweep", t) + " Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, gambitCost(u, "Smashing Sweep", t), "Sweep", function (x) { setStatus(x, "Prone", 1, u); setStatus(x, "Dazed", 1, u); log("pc", nm(x) + " is swept off its feet: Prone and Dazed."); }); } },
    // ---- gambits from weapon tags (combat.md): Disarm, Hook, Pull
    { id: "Force a breach", group: "attack", cost: function (u) { return breachCost(aimOf(u)); },
      show: function (u) { return enemies(u).some(function (f) { return knowsTerms(u, f) && f.kind !== "mob"; }); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", t && t.breachBy ? "its contract is already broken" : "", t && !knowsTerms(u, t) ? "you don't know its terms" : "", t && t.kind === "mob" ? "a mob can't be Exposed" : "", u.F >= breachCost(t) ? "" : "needs " + breachCost(t) + " Flame"); },
      run: async function (u, t) {
        T().struck = true; T().acts--;
        await gambit(u, t, breachCost(t), "Force a breach", function (x) {
          x.breachBy = u.id; setStatus(x, "Exposed", 1, u);
          log("pc", nm(u) + " turns " + nm(x) + "'s own contract against it: the breach is forced" + (S(x, "Exposed") ? ", and it's <b>Exposed</b>." : "."));
          if (isDevil(x)) log("hand", "A bound devil whose contract is broken is unbound: " + nm(x) + " answers to no one now. What it does with that is up to the table.");
        });
      } },
    { id: "Borrow", group: "other", show: function (u) { return u.ctrl === "me" && u.kind === "pc"; }, avail: function (u) { return u.F >= 10 && u.halo >= 10 ? "nothing to borrow" : ""; },
      run: async function (u) {
        var after = (u.debt || 0) + 1, lim = debtLimit(u);
        var v = await askModal(u, "Borrow", "Take 1 Debt: " + nm(u) + " will have " + after + " of " + lim + "." + (after >= lim ? " <b>That's too much</b>: every roll takes a curse until some is paid." : "") + " Note who it's owed to: a devil, the Bank, a patron, a guild or a crime boss.",
          [u.F < 10 && { label: "Refill Flame to 10", text: "You have " + u.F, v: "F" }, u.halo < 10 && { label: "Gain 3 Halo", text: "You have " + u.halo, v: "H" }, { label: "Back", v: null }].filter(Boolean));
        if (!v) return;
        takeDebt(u, "borrowed");
        if (v === "F") u.F = 10; else addHalo(u, 3);
        log("pc", nm(u) + (v === "F" ? "'s Flame is back to 10." : " gains 3 Halo (" + u.halo + ")."));
      } },
    { id: "Disarm", group: "abil", cost: function (u) { return gambitCost(u, "Disarm", aimOf(u)); }, show: function (u) { return !!u.hooked; },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= gambitCost(u, "Disarm", t) ? "" : "needs " + gambitCost(u, "Disarm", t) + " Flame", t && S(t, "Weakened") ? "already Weakened" : ""); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, gambitCost(u, "Disarm", t), "Disarm", function (x) { disarm(x, u); }); } },
    { id: "Hook", group: "abil", cost: function (u) { return gambitCost(u, "Hook", aimOf(u)); }, show: function (u) { return !!(u.hooked || u.flexible); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= gambitCost(u, "Hook", t) ? "" : "needs " + gambitCost(u, "Hook", t) + " Flame", t && S(t, "Immobile") ? "already Immobile" : ""); },
      run: async function (u, t) {
        T().struck = true; T().acts--;
        await gambit(u, t, gambitCost(u, "Hook", t), "Hook", function (x) { setStatus(x, "Immobile", 1, u); log("pc", nm(x) + " is hooked: Immobile until the end of its next turn."); if (u.gp && u.gp.length) gtrig(u, "hookHit", x, {}); });
      } },
    { id: "Pull", group: "abil", cost: function (u) { return gambitCost(u, "Pull", aimOf(u)); }, show: function (u) { return !!u.pulling; },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= gambitCost(u, "Pull", t) ? "" : "needs " + gambitCost(u, "Pull", t) + " Flame", t && band(u, t) === 0 ? "already at Close" : "", t && S(t, "Immobile") ? "it can't be moved" : ""); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, gambitCost(u, "Pull", t), "Pull", function (x) { pullToward(x, u); }); } },
    { id: "Recover weapon", group: "move", show: function (u) { return !!(u.st.Weakened && u.st.Weakened.disarm); },
      avail: function () { return needAct(); },
      run: async function (u) { T().acts--; clearStatus(u, "Weakened"); log("pc", nm(u) + " recovers their weapon."); } },
    // ---- Shivering Arrow: judging a foe, and a bow drawn over several turns (Drawn Breath)
    { id: "Judge", group: "free", show: bowForm,
      avail: function (u, t) { return first(foeTarget(t), usedName("Judge"), t && isJudged(u, t) ? "already judged" : ""); },
      run: async function (u, t) { T().used.Judge = true; judge(u, t); } },
    { id: "Draw", group: "abil", show: bowForm,
      avail: function (u) { return first(needAct(), pressSlot()); },
      run: async function (u) { T().acts--; T().pressed = true; drawBow(u); } },
    { id: "Ease the string", group: "free", show: function (u) { return bowForm(u) && !!u.drawN; }, avail: function () { return ""; },
      run: async function (u) { dropDraw(u, "eases the string back"); } },
    { id: "Swap with double", group: "free", show: function (u) { return (u.summons || []).some(function (id) { var c = byId(id); return c && alive(c) && c.summon === "double"; }); },
      avail: function (u) { var c = (u.summons || []).map(byId).filter(function (c) { return c && alive(c) && c.summon === "double"; })[0]; return first(usedName("Swap with double"), canMove(u, true) || "", c && c.pos === u.pos ? "the double is beside you" : ""); },
      run: async function (u) { var c = (u.summons || []).map(byId).filter(function (c) { return c && alive(c) && c.summon === "double"; })[0]; T().used["Swap with double"] = true; var p0 = u.pos; setCell(u, c.pos); setCell(c, p0); log("pc", nm(u) + " and the double trade places."); } },
    // ---- Medicine Palm: a Press that mends instead of hurting
    { id: "Mending Press", label: "Healing Press", group: "abil", picker: "gally", gr: 0, show: function (u) { return !!u.custom && gflag(u, "healPress"); },
      gme: function (u) { return healSelfLeft(u); },
      avail: function (u) { return first(needAct(), pressSlot(), u.oath === "broken" ? OATHLESS : "", pressAllies(u).length || healSelfLeft(u) ? "" : "no ally at Close"); },
      run: async function (u, t, o) {
        var hurt = function (a, b) { return (a.vig - (a.vigmax || 0)) - (b.vig - (b.vigmax || 0)); };
        var list = pressAllies(u).sort(hurt), who = byId(o.ally) || (list[0] && (!healSelfLeft(u) || list[0].vig <= u.vig) ? list[0] : healSelfLeft(u) ? u : list[0]);
        if (!who) return;
        T().pressed = true; T().acts--;
        if (who === u) u.gonce["healSelf"] = true;
        var n = palmHalf(u, gsum(u, "healPress", null, null, {}).n);
        var give = function (a, k) { k = given(a, u, k); a.vig = Math.max(a.vig, Math.min(Math.max(a.vigmax || 0, k), a.vig + k)); log("pc", nm(u) + " presses the right points on " + (a === u ? "themself" : nm(a)) + ": +" + k + " vigor (Healing Press)."); };
        give(who, n);
        palmGift(u, who, "vig");
        if (who !== u && palmKey(u, "Last Press")) { addFlame(who, 1); log("pc", nm(who) + " gains 1 Flame (Last Press)."); }
        var second = gtag(u, "healSecond") && list.filter(function (a) { return a !== who; })[0];
        if (second) give(second, Math.max(1, Math.floor(n / 2)));
      } },
    // ---- Diamond Soul: hard or free, chosen before you attack
    { id: "Gem form", group: "free", label: "Gem Skin on or off", show: function (u) { return !!u.custom && (u.form === "Gem Skin" || u.formOff === "Gem Skin"); },
      avail: function () { return first(usedName("Gem form"), beforeAttack()); },
      run: async function (u) { T().used["Gem form"] = true; gemSet(u, u.form !== "Gem Skin"); } },
    { id: "Lent skin", group: "free", label: "Lent gem skin on or off", show: function (u) { return !!u.lent; },
      avail: function () { return first(usedName("Lent skin"), beforeAttack()); },
      run: async function (u) { T().used["Lent skin"] = true; u.lent.hard = !u.lent.hard; log("pc", nm(u) + (u.lent.hard ? " hardens the lent skin: +3 Armor, and Strikes deal half damage." : " lets the lent skin go for now.")); } },
    { id: "The Worldstone Whole", group: "abil", show: function (u) { return !!u.has["The Worldstone Whole"]; },
      avail: function (u) { return first(needAct(), u.once.whole ? "once a story" : ""); },
      run: async function (u) {
        T().acts--; u.once.whole = true; u.whole = true;
        log("pc", nm(u) + " stops being the shard's student and becomes its vessel (<b>The Worldstone Whole</b>). Nothing below Tier " + u.T + " can hurt them or an ally within Short, and everything else deals them half damage.");
        moment(u.name + " became the vessel of the Worldstone.");
      } },
    // ---- Krayu Mat: the true form comes out a stage at a time
    { id: "Show form", group: "free", label: "Show true form", show: function (u) { return u.form === "Resplendent Soul"; },
      avail: function (u) { return first(T().used["Show form"] ? "once a turn" : "", formUp(u) >= 3 ? "your Whole Form is showing" : ""); },
      run: async function (u, t, o) {
        var n = formUp(u), to = o && o.n || n + 1;
        if (!(o && o.n) && n < 2 && gtag(u, "burstSeams") && u.ctrl === "me" && asks()) to = await askModal(u, "Burst the Seams", "How far does " + nm(u) + " open up?", [n + 1, n + 2].map(function (k) { return { label: STAGES[k], text: STAGE_TEXT[k], v: k }; }).concat([{ label: "Stay as you are", v: 0 }]));
        if (!to) return;
        T().used["Show form"] = true; showForm(u, to);
      } },
    { id: "Fold form", group: "free", label: "Fold it away", show: function (u) { return formUp(u) > 0; },
      avail: function () { return T().used["Show form"] ? "once a turn" : ""; },
      run: async function (u, t, o) {
        var n = formUp(u), to = o && o.n || 0;
        if (!(o && o.n !== undefined) && n > 1 && u.ctrl === "me" && asks()) to = await askModal(u, "Fold it away", "How much of " + nm(u) + " stays out?", STAGES.slice(0, n).map(function (s, k) { return { label: s, text: STAGE_TEXT[k], v: k + 1 }; }).concat([{ label: "Leave it out", v: 0 }])) - 1;
        if (!(to >= 0)) return;
        T().used["Show form"] = true; showForm(u, to);
      } },
    { id: "The Ancient Form", group: "free", show: function (u) { return !!u.has["The Ancient Form"] && u.form === "Resplendent Soul"; },
      avail: function (u) { return first(u.once.ancient ? "once a fight" : "", haloLit(u, 6) ? "" : "needs Halo 6"); },
      run: async function (u) {
        u.once.ancient = true; u.ancient = 2;
        log("pc", "For a moment " + nm(u) + " is what angels were when they fought lesser gods (<b>The Ancient Form</b>).");
        if (formUp(u) < 3) showForm(u, 3);
      } },
    // ---- Twenty Five Purities Path: nothing left in them to find
    { id: "Yebn Bal Pura's Last Purity", group: "free", show: function (u) { return !!u.has["Yebn Bal Pura's Last Purity"] && eyeForm(u); },
      avail: function (u) { return u.once.last25 ? "once a story" : ""; },
      run: async function (u) {
        u.once.last25 = true; u.last25 = true;
        Object.keys(u.st).filter(bad).forEach(function (x) { clearStatus(u, x); });
        log("pc", nm(u) + " looks at everything, and there's nothing left to find (<b>Yebn Bal Pura's Last Purity</b>): Clarity 5 for the rest of the fight. The eye can't hurt them, and no status can touch them.");
        moment(u.name + " opened the eye all the way.");
      } },

    // ---- Leisure Kicks: the hands come out
    { id: "Killing blow", group: "attack", wager: true, show: function (u) { return kicks(u); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), t ? handsWhy(u, t) : "", wagerOk(u, t, true)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; await strike(u, t, o.wager, { label: "The killing blow", hands: true, noClash: true }); } },
    { id: "The Head Leaves the Body", group: "attack", wager: true, show: function (u) { return kicks(u) && !!u.has["The Head Leaves the Body"]; },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), u.once.head ? "once a fight" : "", haloLit(u, 6) ? "" : "needs Halo 6", contemptOf(u) < contemptMax(u) ? "needs full Contempt" : "", t ? handsWhy(u, t, true) : "", wagerOk(u, t, true)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; u.once.head = true; await strike(u, t, o.wager, { label: "The Head Leaves the Body", hands: true, head: true, noClash: true }); } },
    // ---- Invincible Heavy Crashing Wave: a cup from your own jug
    { id: "Drink", group: "free", gkind: "support", show: function (u) { return lowForm(u); },
      avail: function (u) { return first(usedName("Drink"), (u.jug || 0) >= 3 ? "three a fight, and that's three" : ""); },
      run: async function (u) {
        T().used.Drink = true; u.jug = (u.jug || 0) + 1; sip(u);
        if (u.has["Pass the Jug"]) await passJug(u);
      } },
    // ---- Howl of the Cursed: the change, a Lost beast's prey, and a friend's voice
    { id: "Change shape", group: "free", label: "Become the beast", show: function (u) { return gtag(u, "cursed") && !u.beast && (!u.changes || gtag(u, "myTerms")); },
      avail: function (u) { return first(changeWhy(u), T().moved ? "it takes your free move, already spent" : ""); },
      run: async function (u) { T().moved = true; await beastChange(u); } },
    { id: "Attack prey", group: "attack", label: "Attack your prey", show: function (u) { var p = preyOf(u); return !!p && p.side === u.side; },
      avail: function (u) { var p = preyOf(u); return first(needAct(), !p ? "no prey" : band(u, p) > reachOf(u) ? "out of reach" : "", T().pressed && (T().struck || u.F < minWager(u, p)) ? "you've gone for them already" : ""); },
      run: async function (u) { await preyAttack(u, preyOf(u)); } },
    { id: "Call them back", group: "other", show: function (u) { return callable(u).length > 0; },
      avail: function (u) { return first(needAct(), callable(u).some(function (a) { return !a.roundFlags.called; }) ? "" : "someone has called them this round"); },
      run: async function (u) {
        var l = callable(u).filter(function (a) { return !a.roundFlags.called; }).sort(function (a, b) { return b.wild - a.wild; }), who = l[0];
        if (l.length > 1 && u.ctrl === "me" && asks()) who = await askModal(u, "Call them back", "Whose name?", l.map(function (a) { return { label: a.name, text: "Wildness " + a.wild, v: a }; }));
        if (!who) return;
        T().acts--; who.roundFlags.called = 1;
        var deep = gtag(who, "trueName");
        who.wild = Math.max(0, who.wild - (deep ? 2 : 1));
        log("pc", nm(u) + " calls " + nm(who) + " by name: Wildness falls to " + who.wild + (deep ? " (A Name to Answer To)" : "") + ".");
        if (deep) { addFlame(u, 1); log("pc", nm(u) + " gains 1 Flame (A Name to Answer To)."); }
      } },
    // ---- Change Form: another style's, or a second stance of this one
    { id: "Change Form", group: "other", show: function (u) { return formsOf(u).length > 0; },
      avail: function (u) { return first(formWhy(u), needAct(), usedName("Change Form")); },
      run: async function (u, t, o) {
        var now = u.form || u.formOff, list = formsOf(u), to = list[0];
        if (o && o.form !== undefined) to = list.indexOf(o.form) >= 0 ? o.form : null; // picked on the stance button
        else if (list.length > 1 || u.ctrl === "me" && asks()) to = await askModal(u, "Change Form", nm(u) + " is in <b>" + esc(now) + "</b>. Changing takes an action." + (gtag(u, "focus") ? " Leaving it breaks their focus: they're Exposed to the next Strike until their next turn." : ""),
          list.map(function (n) { var a = altOf(HEROES[u.key], n), s = afx(n); return { label: n + (s && s.src && s.src !== "Art" ? " (" + s.src + ")" : ""), text: a && a.formText || TEXT[n] || "", v: n }; }).concat([{ label: "Stay in " + now, v: null }]));
        if (!to) return;
        T().used["Change Form"] = true; T().acts--;
        await changeForm(u, to);
      } },
    // ---- free choices some style nodes give you
    { id: "Free Rush", group: "free", label: "Rush another foe (free)", show: function (u) { return !!(G.turn && G.turn.u === u && G.turn.freeRush); },
      avail: function (u, t) { return first(foeTarget(t), canMove(u), slowU(u) ? "can't charge out of Difficult ground" : "", t && band(u, t) === 0 ? "already at Close" : "", t && band(u, t) > rushBands(u) ? "too far to Rush" : ""); },
      run: async function (u, t) {
        var tt = T(), was = { acts: tt.acts, pressed: tt.pressed, moved: tt.moved };
        tt.freeRush = false; log("pc", nm(u) + " is already running at the next one (One Down, Next).");
        await actionById("Rush").run(u, t);
        Object.assign(tt, was);
      } },
    { id: "Petal move", group: "free", label: "Falling Petals: go to them", show: function (u) { return !!u.petalTo && alive(byId(u.petalTo)) && !!G.turn && G.turn.u === u && band(byId(u.petalTo), u) > 0; },
      avail: function (u) { return canMove(u, false, true) || ""; },
      run: async function (u) {
        var f = byId(u.petalTo); u.petalTo = null;
        log("pc", nm(u) + " drifts to " + nm(f) + " like a petal (Falling Petals).");
        for (var i = 0; i < 6 && alive(u) && alive(f) && band(u, f) > 0; i++) { var p0 = u.pos; if (!await stepUnit(u, toward(u, f), "slip", true) || u.pos === p0) break; }
      } },
    { id: "Hold back", group: "free", label: "Strike to beat, not kill (on or off)", show: function (u) { return gtag(u, "mercy"); }, avail: function () { return ""; },
      run: async function (u) { u.holdBack = !u.holdBack; log("info", nm(u) + (u.holdBack ? " holds back: +1 boon on Strikes, and foes they drop are beaten, not dead" : " stops holding back") + " (Teacher's Bruise)."); } },
    { id: "Crash", group: "free", label: "Take your weight back", show: function (u) { return gtag(u, "drift"); }, avail: function (u) { return u.solid ? "solid until your next turn" : strikeSlot(); },
      run: async function (u) { u.fallOn = !u.fallOn; log("info", nm(u) + (u.fallOn ? "'s next Strike is a crash: full damage" + (driftDmg(u.drift || 0) ? ", +" + driftDmg(u.drift) + " from Drift" : "") : " stays light after all") + " (Light Body)."); } },
    { id: "Release breath", group: "free", label: "Let the breath go on the next hit", textId: "Store the Breath", show: function (u) { return hunts(u) && u.has["Store the Breath"] && u.store > 0; }, avail: function () { return strikeSlot(); },
      run: async function (u) { u.relOn = u.relOn !== true; log("info", nm(u) + (u.relOn ? "'s next Strike that hits the Quarry lets the breath go: +" + u.store + " damage" : " keeps the breath in") + " (Store the Breath)."); } },
    { id: "Mend with breath", group: "free", label: "Let the breath mend you on the next hit", textId: "Breath Mends Body", show: function (u) { return hunts(u) && u.has["Breath Mends Body"] && u.store > 0; }, avail: function (u) { return first(strikeSlot(), u.HP < u.maxHP ? "" : "you aren't hurt"); },
      run: async function (u) { u.relOn = u.relOn === "mend" ? false : "mend"; log("info", nm(u) + (u.relOn ? "'s next Strike that hits the Quarry gives back " + u.store + " HP" : " keeps the breath in") + " (Breath Mends Body)."); } },
    { id: "Pay in blood", group: "free", label: "Pay in blood", show: function (u) { return gtag(u, "bloodPrice"); },
      avail: function (u) { return first(u.roundFlags.blood ? "once a round" : "", strikeSlot(), needAct(), u.HP > 2 ? "" : "not enough HP", u.F >= 10 ? "your Flame is full" : ""); },
      run: async function (u, t, o) {
        var ch = [], price = function (n) { var hp = u.HP, c = 0; for (var i = 0; i < n; i++) { var k = gtag(u, "bloodCheap") && hp > u.maxHP / 2 ? 1 : 2; hp -= k; c += k; } return c; };
        for (var n = 1; n <= 10 - u.F && price(n) < u.HP; n++) ch.push({ label: n + " Flame", text: price(n) + " HP", v: n });
        if (!ch.length) return;
        n = o && o.n || (u.ctrl === "me" ? await askModal(u, "Blood Price", nm(u) + " can pay for this turn's Strike" + (gtag(u, "bloodAny") ? " or gambit" : "") + " in HP. What isn't used is lost.", ch.concat([{ label: "Keep your blood", v: 0 }]), "kp-mgrid") : 0);
        if (!n) return;
        u.roundFlags.blood = true;
        log("pc", nm(u) + " opens a vein: +" + n + " Flame for " + price(n) + " HP (Blood Price).");
        damage(u, price(n), null, { past: true });
        u.F += n; T().bloodF = n;
      } },
    { id: "Drop the curse", group: "free", label: "Ignore being winded (1 Debt)", show: function (u) { return gtag(u, "monks") && winded(u) && !(u.facts && u.facts.monks); }, avail: function () { return ""; },
      run: async function (u) { (u.facts = u.facts || {}).monks = true; takeDebt(u, "Three Monks, to the school"); if (T().acts < 2 && !T().struck && !T().pressed && !S(u, "Dazed")) T().acts++; log("pc", nm(u) + " fights on as if fresh."); } },
    // ---- Command Matter (an Art Form): add or remove a feature
    { id: "Command Matter", group: "free", show: function (u) { return !!u.custom && u.form === "Command Matter"; },
      avail: function (u, t) { return first(T().used["Command Matter"] ? "once a turn" : "", S(u, "Sealed") ? "Sealed" : "", commandPlan(u, t) ? "" : "nothing to shape in reach"); },
      run: async function (u, t) {
        T().used["Command Matter"] = true;
        var pl = commandPlan(u, t), z = ZS()[pl.z];
        if (pl.add) { z.feats = (z.feats || []).concat([{ type: "cover", name: "Raised stone", by: "Command Matter" }]); log("pc", nm(u) + " raises stone at " + esc(z.name) + ": cover (Command Matter)."); }
        else { z.feats = z.feats.filter(function (f) { return f !== pl.f; }); log("pc", nm(u) + " unmakes the " + esc(pl.f.name.toLowerCase()) + " at " + esc(z.name) + " (Command Matter)."); }
      } },
    // ---- Angel
    { id: "Judgment", group: "abil", wager: true, show: function (u) { return inLoadout(u, "Judgment"); },
      avail: function (u, t) { return first(foeTarget(t), t && !t.guilty ? "only against a Guilty foe" : "", needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", wagerOk(u, t)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; await doHeroStrike(u, t, o.wager, { label: "Judgment", ignoreArmor: true }); } },
    { id: "Arrest", group: "abil", cost: 3, show: function (u) { return inLoadout(u, "Arrest"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= 3 ? "" : "needs 3 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 3, "Arrest", function (x) { setStatus(x, "Immobile", 1, u); if (x.guilty) setStatus(x, "Sealed", 1, u); log("pc", nm(u) + " arrests " + nm(x) + " in the name of the Old Law: Immobile" + (x.guilty ? " and Sealed" : "") + "."); }); } },
    { id: "Shield Wall", group: "abil", show: function (u) { return inLoadout(u, "Shield Wall"); },
      avail: function (u) { return first(needAct(), usedName("Shield Wall")); },
      run: async function (u) {
        T().used["Shield Wall"] = true; T().acts--;
        var who = sideOf("pc").filter(function (x) { return band(x, u) === 0; });
        who.forEach(function (x) { x.shieldBy = u.id; });
        log("pc", nm(u) + " raises the shield wall: +2 Defense for " + who.map(nm).join(", ") + " until his next turn.");
        gainHalo(u);
      } },
    { id: "Petal Shield", group: "abil", show: function (u) { return inLoadout(u, "Petal Shield"); },
      avail: function (u) { return first(needAct(), usedName("Petal Shield")); },
      run: async function (u) {
        T().used["Petal Shield"] = true; T().acts--;
        var who = sideOf("pc").filter(function (x) { return band(x, u) <= (u.has["Second Petal"] ? 1 : 0) && !x.crew; });
        who.forEach(function (x) { x.vig = Math.min(x.vigmax, x.vig + given(x, u, u.T)); });
        log("pc", nm(u) + " opens the petal shield: +" + u.T + " vigor for " + who.map(nm).join(", ") + ".");
      } },
    // ---- White Hand
    { id: "Blink Strike", group: "abil", wager: true, show: function (u) { return inLoadout(u, "Blink Strike"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), usedName("Blink Strike"), band(u, t) <= 3 ? "" : "beyond Long", canMove(u, true), wagerOk(u, t)); },
      run: async function (u, t, o) { T().struck = true; T().used["Blink Strike"] = true; T().acts--; var fromB = { c: u.pos, r: rowOf(u) }; setCell(u, t.pos, rowOf(t)); markShade(u, fromB); log("pc", nm(u) + " blinks to Close with " + nm(t) + "."); await doHeroStrike(u, t, o.wager, { label: "Blink Strike" }); } },
    { id: "Slow Time", group: "abil", cost: 3, show: function (u) { return inLoadout(u, "Slow Time"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), inReach(u, t, Math.max(reachOf(u), 1)) ? "" : "beyond Short", u.F >= 3 ? "" : "needs 3 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 3, "Slow Time", function (x) { setStatus(x, "Dazed", 1, u); x.intReady = false; log("pc", "Time thickens around " + nm(x) + ": Dazed, and no interrupts this round."); slowDown(x); }); } },
    { id: "Space Cut", group: "abil", wager: true, show: function (u) { return inLoadout(u, "Space Cut"); },
      avail: function (u, t) { return first(foeTarget(t), needAct(), strikeSlot(), band(u, t) <= 2 ? "" : "beyond Medium", wagerOk(u, t)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; await doHeroStrike(u, t, o.wager, { label: "Space Cut", ignoreArmor: true, ignCover: true }); } },
    { id: "Haste", group: "abil", picker: "ally", show: function (u) { return inLoadout(u, "Haste"); },
      avail: function (u) { return first(needAct(), usedName("Haste"), sideOf("pc").some(function (x) { return x !== u && !x.crew && band(x, u) <= 1; }) ? "" : "no ally within Short"); },
      run: async function (u, t, o) {
        T().used["Haste"] = true; T().acts--;
        var a = byId(o.ally);
        if (!a || !alive(a)) return;
        log("pc", nm(u) + " hastens " + nm(a) + ".");
        var w0 = G.waiting, b0 = G.busy;
        G.busy = false;
        await takeTurn(a, 1);
        G.busy = b0;
        if (!G.over) G.waiting = w0;
      } },
    { id: "Distance Cut", group: "abil", wager: true, will: true, art: true, show: function (u) { return inLoadout(u, "Distance Cut"); },
      avail: function (u, t) { return first(foeTarget(t), S(u, "Sealed") ? "Sealed" : "", needAct(), strikeSlot(), band(u, t) <= 2 ? "" : "beyond Medium", wagerOk(u, t)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; await doHeroStrike(u, t, o.wager, { label: "Distance Cut", art: true, will: o.spendWill ? spendWill(u) : 0 }); } },
    { id: "Blade of the Self", group: "abil", wager: true, will: true, art: true, show: function (u) { return inLoadout(u, "Blade of the Self"); },
      avail: function (u, t) { return first(foeTarget(t), S(u, "Sealed") ? "Sealed" : "", needAct(), strikeSlot(), band(u, t) <= 1 ? "" : "beyond Short", canMove(u, true), wagerOk(u, t)); },
      run: async function (u, t, o) { T().struck = true; T().acts--; var fromS = { c: u.pos, r: rowOf(u) }; setCell(u, t.pos, rowOf(t)); markShade(u, fromS); log("pc", nm(u) + " steps through the self to Close with " + nm(t) + "."); await doHeroStrike(u, t, o.wager, { label: "Blade of the Self", art: true, will: o.spendWill ? spendWill(u) : 0 }); } },
    { id: "Shared Stillness", group: "abil", cost: 3, art: true, show: function (u) { return inLoadout(u, "Shared Stillness"); },
      avail: function (u, t) { return first(foeTarget(t), S(u, "Sealed") ? "Sealed" : "", needAct(), strikeSlot(), band(u, t) <= 1 ? "" : "beyond Short", u.F >= 3 ? "" : "needs 3 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 3, "Shared Stillness", function (x) { setStatus(x, "Dazed", 1, u); log("pc", nm(x) + " is <b>Dazed</b>."); }, { art: true }); } },
    { id: "Knot of Distance", group: "abil", cost: 3, art: true, show: function (u) { return inLoadout(u, "Knot of Distance"); },
      avail: function (u, t) { return first(foeTarget(t), S(u, "Sealed") ? "Sealed" : "", needAct(), strikeSlot(), band(u, t) <= 1 ? "" : "beyond Short", u.F >= 3 ? "" : "needs 3 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 3, "Knot of Distance", function (x) { setStatus(x, "Immobile", 1, u); setStatus(x, "Knotted", 1, u); log("pc", nm(x) + " is knotted in place: Immobile and can't teleport."); }, { art: true }); } },
    // ---- Hunter
    { id: "Hamstring", group: "abil", cost: 2, show: function (u) { return inLoadout(u, "Hamstring"); },
      avail: function (u, t) { return first(foeTarget(t), t && t.id !== u.quarry ? "only on your Quarry" : "", needAct(), strikeSlot(), inReach(u, t) ? "" : "out of reach", u.F >= 2 ? "" : "needs 2 Flame"); },
      run: async function (u, t) { T().struck = true; T().acts--; await gambit(u, t, 2, "Hamstring", function (x) { setStatus(x, "Immobile", 1, u); if (x.kind !== "mob") setStatus(x, "Exposed", 1, u); log("pc", nm(x) + " is hamstrung: Immobile" + (x.kind !== "mob" ? " and Exposed." : ".")); }); } },
    { id: "Pack", group: "abil", show: function (u) { return inLoadout(u, "Pack"); },
      avail: function (u, t) { return first(foeTarget(t), t && t.id !== u.quarry ? "only on your Quarry" : "", needAct(), pressSlot(), usedName("Pack"), inReach(u, t) ? "" : "out of reach"); },
      run: async function (u, t) {
        T().used.Pack = true; T().pressed = true; T().acts--;
        var r = await press(u, t, { label: "Pack" }); if (r.hit) T().pressHits++;
        var mates = sideOf("pc").filter(function (x) { return x !== u && !x.crew && alive(t) && inReach(x, t, Math.max(reachOf(x), u.riders && gatk(u, "Pack").reach || 0)); }).slice(0, gtag(u, "pack2") ? 2 : 1);
        if (!mates.length || !alive(t)) { log("info", "No pack-mate can reach " + nm(t) + "."); return; }
        for (var i = 0; i < mates.length && alive(t); i++) {
          var mate = mates[i], f0 = mate.F;
          log("pc", nm(mate) + " runs with the pack.");
          var r2 = await press(mate, t, { label: "Pack", hit: gtag(u, "packHit") ? 1 : 0 });
          var got = Math.max(0, mate.F - f0);
          if (got) { mate.F = f0; addFlame(u, got); log("pc", nm(u) + " takes the Flame from both hits (+" + got + " from " + nm(mate) + ")."); }
          if (r2.hit) T().pressHits++;
          if (gtag(u, "packStrike") && alive(t) && mate.F >= minWager(mate, t)) await strike(mate, t, mate.F, { label: "Pack", edge: u.edge - mate.edge });
        }
      } },
    { id: "Hide", group: "free", label: "Hide (Lizard Skin)", textId: "Lizard Skin", show: function (u) { return u.tpl === "hunter" || (u.custom && (!!u.has["Lizard Skin"] || gtag(u, "hideClose"))); },
      avail: function (u) { return first(S(u, "Concealed") ? "already Concealed" : "", foesAtClose(u).length && !gtag(u, "hideClose") ? "a foe is at Close" : "", usedName("Hide")); },
      run: async function (u) { T().used.Hide = true; u.st.Concealed = { left: 99 }; if (u.has["Only Shadows"]) u.tempDef = (u.tempDef || 0) + 1; log("pc", nm(u) + " melts into the shadows: Concealed" + (u.has["Only Shadows"] ? ", and +1 Defense until the next turn (Only Shadows)" : "") + "."); } },
    { id: "Mark Quarry", group: "free", textId: "Quarry", show: function (u) { return hunterOf(u) || hunts(u); },
      avail: function (u, t) { return first(foeTarget(t), t && t.id === u.quarry ? "already your Quarry" : "", quarryPaid(u) ? needAct() : !quarryFell(u) && u.quarryLocked ? "the Quarry is set until it falls" : ""); },
      run: async function (u, t) { if (quarryPaid(u)) T().acts--; nameQuarry(u, t); u.quarryLocked = true; } },
    { id: "Shadow-Step", group: "free", show: function (u) { return u.tpl === "hunter"; },
      avail: function (u) { var q = byId(u.quarry); return first(haloLit(u, 3) ? "" : "needs Halo 3", u.roundFlags.shadow && u.T < 3 ? "once a round" : "", alive(q) ? "" : "no Quarry", q && band(q, u) === 0 ? "already at Close" : ""); },
      run: async function (u) { u.roundFlags.shadow = true; var q = byId(u.quarry); setCell(u, q.pos, rowOf(q)); log("pc", nm(u) + " shadow-steps to Close with " + nm(q) + "."); } },
    // ---- White Hand free moves
    { id: "Divided Self", group: "free", picker: "teleport", show: function (u) { return u.tpl === "white" || (u.custom && u.form === "Divided Self"); },
      avail: function (u) { return first(T().used["Divided Self"] ? "once a turn" : "", S(u, "Sealed") ? "Sealed" : "", u.will ? "" : "no Will die", canMove(u, true)); },
      run: async function (u, t, o) {
        T().used["Divided Self"] = true;
        var n = clamp(Math.abs(o.n || 1), 1, Math.min(2, u.will));
        var w = spendWill(u), from = { c: u.pos, r: 0 };
        var dest = o.dest !== undefined && dist(u.pos, o.dest) <= n ? o.dest : u.pos;
        setCell(u, dest);
        markShade(u, from);
        log("pc", nm(u) + " spends Will " + w + " and teleports " + n + " band" + (n > 1 ? "s" : "") + " (Divided Self).");
      } },
    // ---- common
    { id: "Sprint", group: "move", picker: "dir", avail: function (u) { return first(sprintFree(u) ? "" : needAct(), usedName("Sprint"), u.drawN ? "not while you hold a draw" : "", canMove(u)); },
      run: async function (u, t, o) {
        var why = diffNeed(u, nextCell(u, o.dir), "sprint");
        if (why) { log("info", esc(why) + "."); return; }
        var fs = sprintFree(u);
        if (!fs) { T().acts--; T().paidSprint = true; }
        T().used.Sprint = true; if (await stepUnit(u, o.dir, "sprint")) { log("info", nm(u) + " sprints" + (fs ? riding(u) ? " for free, in the saddle" : " for free (Unlimited Chariot)" : "") + "."); if (!fs && gtag(u, "fullTilt")) { addSpeed(u, 1); log("pc", nm(u) + " rides flat out: Speed " + u.speed + " (Full Tilt)."); } }
      } },
    { id: "Mount up", group: "move", show: function (u) { return !!u.mount && !riding(u); },
      avail: function (u) { var w = gtag(u, "whistle"); return first(u.mount.HP > 0 ? "" : "your mount is wrecked", !w && dist(u.pos, u.mount.pos) > 0 ? "your mount is at " + ZS()[u.mount.pos].name : "", !w && T().moved ? "uses your free move, already spent" : "", u.heldBy ? "held" : ""); },
      run: async function (u) {
        if (!gtag(u, "whistle")) T().moved = true;
        u.mount.up = true; u.mount.pos = u.pos;
        if (S(u, "Prone")) clearStatus(u, "Prone");
        log("pc", nm(u) + " is back in the saddle.");
      } },
    { id: "Rush", group: "move", avail: function (u, t) { var nx = nextCell(u, toward(u, t)); return first(foeTarget(t), needAct(), pressSlot(), T().moved ? "uses your free move, already spent" : "", u.drawN ? "not while you hold a draw" : "", canMove(u), band(u, t) === 0 ? "already at Close" : band(u, t) <= rushBands(u) ? "" : "too far: Rush moves " + (rushBands(u) > 1 ? "two bands" : "one band"), slowU(u) ? "can't charge out of Difficult ground" : ""); },
      run: async function (u, t) {
        T().acts--; T().pressed = true; T().moved = true;
        if (band(u, t) > 1) {
          var rl = gmatch(u, "rush", null, null, {}).sort(function (a, b) { return (a.once ? 1 : 0) - (b.once ? 1 : 0); })[0];
          if (rl) onceUse(u, rl);
          await stepUnit(u, toward(u, t), "rush", true);
        }
        if (alive(u) && band(u, t) > 0) await stepUnit(u, toward(u, t), "rush");
        if (gtag(u, "pounce")) log("info", nm(u) + " pounces, and isn't Overextended (Pounce).");
        else if (gtag(u, "steadyRush")) log("info", nm(u) + " charges in behind a cloud of dust, and isn't Overextended (Kick Up Dust).");
        else { u.st.Overextended = { left: 99 }; log("info", nm(u) + " charges in: <b>Overextended</b> (−2 Defense) until their next turn."); }
        if (alive(u) && band(u, t) === 0) { var r = await press(u, t, { boons: 1, label: "Rush" }); if (r.hit) T().pressHits++; }
      } },
    { id: "Guard Up", group: "other", avail: function (u) { return first(gaveUp(u, "Fear") ? "you gave up Fear" : "", needAct(), usedName("Guard Up")); },
      run: async function (u) { T().used["Guard Up"] = true; T().acts--; delete u.st.Overextended; u.st.Guarded = { left: 99 }; log("info", nm(u) + " guards up: +2 Defense until their next turn."); } },
    { id: "Ready", group: "other", avail: function (u, t) { return first(foeTarget(t), needAct(), pressSlot(), usedName("Ready")); },
      run: async function (u, t) { T().used.Ready = true; T().pressed = true; T().acts--; u.readyOn = t.id; u.st.Ready = { left: 99 }; log("info", nm(u) + " readies a Press against " + nm(t) + "."); } },
    { id: "Aim", group: "other", show: function (u) { return reachOf(u) >= 1; },
      avail: function (u) { return first(needAct(), usedName("Aim"), T().moved ? "you've already used your free move" : "", enemies(u).some(function (f) { return alive(f) && band(u, f) >= 1 && band(u, f) <= reachOf(u); }) ? "" : "no foe at Short or further in your reach"); },
      run: async function (u) { T().used.Aim = true; T().acts--; T().moved = true; u.roundFlags.aim = true; log("info", nm(u) + " stands still and takes aim: +1 boon on the next Strike or Press at range this turn."); } },
    { id: "Load", group: "other", show: function (u) { return gunEmpty(u); },
      avail: function (u) { return T().moved ? needAct() : S(u, "Prone") ? "stand up first: that's your free move" : ""; },
      run: async function (u) { loadGun(u); } },
    { id: "Circle", group: "move", show: function (u) { return gtag(u, "vertigo"); },
      avail: function (u) { return first(T().moved ? "you've already used your free move" : "", S(u, "Prone") ? "stand up first: that's your free move" : "", foesAtClose(u).length ? "" : "no foe at Close", canMove(u)); },
      run: async function (u) { T().moved = true; u.circled = true; log("pc", nm(u) + " circles, and the room turns with them: it counts as moving a band."); } },
    { id: "Gather", group: "other", avail: function (u) { return first(needAct(), usedName("Gather")); },
      run: async function (u) { T().used.Gather = true; T().acts--; var gn = 1 + (u.gp && u.gp.length ? gsum(u, "gather", null, null, {}).n : 0); addFlame(u, gn); log("info", nm(u) + " gathers themself: +" + gn + " Flame."); } },
    { id: "Rescue", group: "other", picker: "downed", avail: function (u) { return first(needAct(), u.F >= 3 ? "" : "needs 3 Flame", heroes().some(function (x) { return x.down && band(x, u) === 0; }) ? "" : "no fallen ally at Close"); },
      run: async function (u, t, o) { var a = byId(o.ally); T().acts--; u.F -= 3; a.down = false; a.HP = Math.ceil(a.maxHP / 4); a.st = {}; log("pc", nm(u) + " pulls " + nm(a) + " back up (" + a.HP + " HP)."); moment(u.name + " rescued " + a.name + "."); } },
    { id: "By hand", group: "other", show: function (u) { return (!!u.custom || !!(u.byhand || []).length) && u.ctrl === "me" && !!u.byhand; }, avail: function () { return ""; },
      run: async function (u, t) { await handMenu(u, t); } },
    { id: "Purge", group: "other", show: function (u) { return S(u, "Poisoned"); }, avail: function (u) { return needAct(); },
      run: async function (u) { T().acts--; delete u.st.Poisoned; log("info", nm(u) + " purges the poison."); } },
    { id: "Break free", group: "other", show: function (u) { return !!u.heldBy || !!u.holding; }, avail: function (u) { return needAct(); },
      run: async function (u) { T().acts--; if (u.heldBy) { var h = byId(u.heldBy); releaseHold(u); log("info", nm(u) + " breaks free of " + (h ? nm(h) : "the hold") + "."); } else if (u.holding) { var x = byId(u.holding); if (x) releaseHold(x); log("info", nm(u) + " lets go."); } } },
    { id: "Signature", group: "sig", wager: function (u) { return u.sigGeneric || ["Bladeless Cut", "Sparrow Pecks the Ox", "The Empty One Watches"].indexOf(u.sig) >= 0; },
      avail: function (u, t) {
        var base = first(u.sig ? "" : "no Signature", haloLit(u, 6) ? "" : "needs Halo 6", needAct());
        if (base) return base;
        if (u.sig === "Bladeless Cut") return first(foeTarget(t), strikeSlot(), wagerOk(u, t));
        if (u.sig === "Sparrow Pecks the Ox") return first(foeTarget(t), strikeSlot(), inReach(u, t) ? "" : "out of reach");
        if (u.sig === "That's Our Boss!") return first(foeTarget(t), lackeysOf(u).length ? "" : "the crew is gone");
        if (u.sig === "The Empty One Watches") return first(alive(byId(u.quarry)) ? "" : "no Quarry", strikeSlot());
        if (u.sigGeneric) return first(foeTarget(t), strikeSlot(), inReach(u, t) ? "" : "out of reach", gunEmpty(u, t) ? EMPTY : "", u.F >= 1 ? "" : "needs 1 Flame");
        if (u.custom && u.ctrl !== "me") return "played by hand"; // the computer can't
        return "";
      },
      run: async function (u, t, o) { await signature(u, t, o); } }
  ];
  function actionById(id) { return ACTIONS.filter(function (a) { return a.id === id; })[0]; }

  // ------------------------------------------------------------ abilities read from the rules
  // hooks/ability_fx.py reads every style node, Discipline ability, spell and
  // relic power on the rules pages and writes what it understood into the page
  // as JSON (#ksbd-play-fx). The abilities written out by hand above keep their
  // own code. For your own characters, every other ability runs through the
  // engine below: bonuses to attacks and Defense, statuses and pushes on a hit,
  // Flame, vigor and HP from events, immunities, and the attack or effect an
  // active ability makes. A sentence the reader couldn't follow is shown as
  // text, for you to apply by hand.
  var AFX = (function () {
    var el = document.getElementById("ksbd-play-fx");
    try { return el ? JSON.parse(el.textContent) : {}; } catch (e) { return {}; }
  })();
  // the names the hand-written code already knows
  var HAND = {};
  Object.keys(TEXT).forEach(function (n) { HAND[n] = 1; });
  ACTIONS.forEach(function (a) { HAND[a.id] = 1; });
  HAND["The Last Moon"] = 1; // asked before the fight (lastMoon)
  function afx(n) { return AFX[n] || null; }
  // a spell that shares its name with a Discipline ability (Rekindle) goes by
  // "Rekindle (spell)" for everyone but that Discipline
  Object.keys(AFX).forEach(function (k) { if (k.indexOf("Art:") === 0) AFX[k.split("::")[1] + " (spell)"] = AFX[k]; else if (k.indexOf("::") > 0 && AFX[k].g === "r") AFX[k.split("::")[1] + " (relic)"] = AFX[k]; });
  function nameSpells(h) {
    function fix(n) { return AFX[n + " (spell)"] && AFX[n] && AFX[n].src !== h.disc ? n + " (spell)" : n; }
    h.abil = h.abil.map(fix); h.loadout = h.loadout.map(fix);
    [h].concat(h.alts || []).forEach(function (o) { Object.keys(o.plan || {}).forEach(function (k) { o.plan[k] = (o.plan[k] || []).map(function (x) { return Object.assign({}, x, { name: fix(x.name) }); }); }); });
  }
  // Discipline actions and spells written out by hand for the quick-start
  // heroes that your own characters run from the rules, so that a talent can
  // change them. ownId is the action's id: the plain name is the quick-start one.
  var OWN = {};
  ACTIONS.forEach(function (a) { var s = afx(a.id); if (s && (s.g === "d" || s.g === "m") && s.s === "full" && genUsable(s)) OWN[a.id] = 1; });
  function ownId(n) { return OWN[n] ? "own:" + n : n; }
  Object.keys(OWN).forEach(function (n) { var a = actionById(n), sh = a.show; a.show = function (u) { return !u.custom && sh(u); }; });
  // written out by hand, but only for a quick-start hero: your own characters run them from the rules, or by hand
  var HAND_ONLY_QUICK = { "Law in the Bones": 1, "Hunter's Patience": 1, "Oath of Service": 1, "Unseen Blade": 1 };
  function isActive(s) { return s && (s.t === "A" || s.t === "G" || s.t === "L"); }
  function genUsable(s) {
    if (!isActive(s) || s.s === "none" || s.s === "story") return false;
    return !!(s.atk || (s.fx && s.fx.some(function (x) { return x.x === "give" || x.x === "self" || x.x === "foe" || x.x === "foes" || x.x === "mark" || x.x === "trap" || x.x === "terrain" || x.x === "summon" || x.x === "buff" || x.x === "hex" || x.x === "ward" || x.x === "scatter" || x.x === "lend" || x.x === "swapTwo"; })));
  }
  // how far play mode runs an ability: "hand" (written out above), "full", "part" or ""
  function playLevel(n) {
    if (HAND[n] && !HAND_ONLY_QUICK[n]) return "hand";
    var s = afx(n);
    if (!s || s.s === "none" || s.s === "story") return "";
    return s.s;
  }

  // Set up a character's abilities from the rules data (your own characters:
  // the quick-start heroes run on the hand-written code alone).
  function genSetup(u, h, again) {
    u.stanceArmor = 0;
    u.gp = []; u.gacts = []; u.riders = {}; u.gonce = {}; u.gints = []; u.reso = !!h.resonant; u.noKit = !!h.noKit; u.resoOf = h.resoOf || null;
    if (!h.custom) { if (!h.lootKit) return; h = h.lootKit; } // a quick-start hero runs on the hand-written code, and only a relic they've found from the rules
    u.atags = (h.atags || []).slice();
    u.light = /\(Light/.test(h.gear || "");
    if (h.abil.concat(h.form || []).some(function (n) { return (afx(n) || {}).src === "Medicine Palm"; })) u.oath = (UI.setup.oath || {})[u.key] || "kept";
    u.iron = ironArm(h.gear, u.atags);
    u.unarmed = u.atags.indexOf("Unarmed") >= 0;
    u.miles = 0; u.lessons = {}; u.mount = null; u.drift = 0; u.contempt = 0;
    if (h.abil.concat(h.form || []).some(function (n) { return (afx(n) || {}).src === RIDER; }) && !again) mountSetup(u);
    var on = {}, texts = {}, pl = h.plan;
    if (pl) {
      // a build saved before the creator sent the once-a-fight passives along:
      // the ones from your Discipline and relic are always yours
      if (!pl.once) h.abil.forEach(function (n) { var s = relicFx(h, n) || afx(n); if (s && s.t === "P" && (s.g === "d" || s.g === "r")) on[n] = 1; });
      ["always", "opening", "once", "bloodied", "watch", "actions"].forEach(function (k) {
        (pl[k] || []).forEach(function (x) { texts[x.name] = x.text || ""; if (k !== "actions") on[x.name] = 1; });
      });
    } else h.abil.forEach(function (n) { on[n] = 1; });
    if (h.form) on[h.form] = 1;
    // Ki Rata stands alone: in its Form, passives from other styles don't work
    // (nor do their upgrades), hand-written ones included
    var fs = h.form && afx(h.form);
    var alone = !!fs && (fs.fx || []).some(function (x) { return x.x === "tag" && x.k === "alone"; });
    if (alone) h.abil.forEach(function (n) {
      var s = afx(n), up = s && s.t === "U" && s.up ? afx(s.up) : null;
      if (s && s.g === "s" && s.src !== fs.src && (s.t === "P" || s.t === "I" || up && up.t !== "A" && up.t !== "G")) { delete on[n]; delete u.has[n]; u.alone = u.alone || []; u.alone.push(n); }
    });
    // in any other Form, another style's passives and interrupts all work (styles.md#always-on),
    // but for upgrades of a Form you aren't in, and what speaks of something only its own Form
    // has ("own": Drift, Gem Skin, Miles). Hand-written ones included
    else if (fs && !h.flat) h.abil.forEach(function (n) {
      var s = afx(n), up = s && s.t === "U" && s.up ? afx(s.up) : null, top = s;
      if (!s || s.g !== "s" || s.src === fs.src || !styleSrc(s.src) || fxOf(h, n).some(function (q) { return q.src === fs.src; })) return;
      for (var i = 0; i < 4 && top && top.t === "U" && top.up; i++) top = afx(top.up);
      if (top && (top.t === "F" || top.t === "S") || s.own || up && up.own) { delete on[n]; delete u.has[n]; }
    });
    // a stance is a second Form of its tree: both are here, and only the one you're in works
    u.stances = stancesOf(h);
    if (u.stances) u.stances.forEach(function (n) { on[n] = 1; u.has[n] = true; });
    // an upgrade works with what it upgrades
    h.abil.forEach(function (n) { var s = afx(n); if (s && s.t === "U" && s.up && (on[s.up] || inLoadout(u, s.up)) && !(u.alone && u.alone.indexOf(n) >= 0)) on[n] = 1; });
    // every interrupt your Discipline gives is ready without a loadout slot (combat.md)
    h.abil.forEach(function (n) { var s = afx(n); if (s && s.t === "I" && s.g === "d") on[n] = 1; });
    var changes = []; u.friders = {};
    function keep(n, s, x) {
      if (!resFits(u, x, n)) return;
      x = Object.assign({}, x);
      var st = u.stances && (u.stances.indexOf(n) >= 0 ? n : s.t === "U" && u.stances.indexOf(s.up) >= 0 ? s.up : null);
      // a flat bonus is in the creator's numbers already; a stance's has to come and go
      if (s.inStats && !h.flat && (x.x === "armor" || x.x === "def" || x.x === "edge" || x.x === "hit")) {
        if (!st) return;
        if (h.form === n && x.x === "armor") { u.armor -= x.n; u.stanceArmor += x.n; }
      }
      if (s.beast) x.if = (x.if || []).concat(["beast"]); // Howl of the Cursed: only in the beast's shape
      if (st && !(x.if || []).some(function (k) { return k.indexOf("form:") === 0; })) x.if = (x.if || []).concat(["form:" + st]);
      if (x.if) { x.if = x.if.filter(function (k) { return k !== "resonant" && k !== "!resonant"; }); if (!x.if.length) delete x.if; }
      if (s.src === RIDER && !FOOTED[n] && !(x.x === "trig" && x.what === "ask")) x.if = (x.if || []).concat(["mounted"]);
      if (x.x === "rider") { (u.riders[x.to] = u.riders[x.to] || []).push(x); return; }
      if (x.x === "frider") { (u.friders[x.to] = u.friders[x.to] || []).push(Object.assign({ src: n }, x)); return; }
      if (x.x === "irider" || x.x === "prider") { changes.push(x); return; }
      if (x.x === "int") { u.gints.push(Object.assign({ src: n, once: s.once, cost: s.c || 0, text: texts[n] || "", rest: s.rest || "" }, x)); return; }
      if (x.x === "stat") return;
      var c = Object.assign({ src: n, tr: s.src || n, g: s.g || "s" }, x);
      if (s.tag) c.tag = s.tag;
      u.gp.push(c);
    }
    Object.keys(on).forEach(function (n) {
      fxOf(h, n).forEach(function (s) {
        // hand-written interrupts belong to the quick-start heroes; yours run from the rules
        if ((HAND[n] && !HAND_ONLY_QUICK[n] && s.t !== "I") || isActive(s) || !s.fx) return;
        s.fx.forEach(function (x) { keep(n, s, x); });
      });
    });
    u.seals = u.gints.some(function (c) { return gIntHas(c, "seal"); }) ? { broken: {}, held: "", last: "", run: 0, whole: false } : null;
    // talents and masteries: the creator writes the ones you have into the
    // ability's text; the ones play mode can't run go to the "By hand" tile
    u.talhand = {};
    Object.keys(texts).forEach(function (n) {
      var s = relicFx(h, n) || afx(n);
      if (!s || !s.tal) return;
      s.tal.forEach(function (tl, i) {
        if (texts[n].indexOf(tl.text) < 0) return;
        if (tl.s === "none") u.talhand[n + (i === 2 ? " (mastery)" : " (talent)")] = tl.text;
        (tl.fx || []).forEach(function (x) { keep(n, s, x); });
      });
    });
    // upgrades that change an interrupt or a passive the character has
    changes.forEach(function (x) {
      (x.x === "irider" ? u.gints : u.gp).forEach(function (c) {
        if (c.src !== x.to || (x.on && c.x !== x.on)) return;
        if (x.set) Object.assign(c, x.set);
        if (x.x === "irider") {
          if (x.setDo) c.do = c.do.map(function (e) { return Object.assign({}, e, x.setDo[e.e] || {}); });
          if (x.swapDef) c.do = c.do.map(function (e) { return e.e === "def" ? Object.assign({}, e, { n: x.swapDef }) : e; });
          ["do", "miss", "works", "onHit"].forEach(function (k) { if (x[k]) c[k] = (c[k] || []).concat(x[k]); });
          return;
        }
        if (x.swap && c.if) c.if = c.if.map(function (k) { return x.swap[k] || k; });
        if (x.addIf) c.if = (c.if || []).concat(x.addIf);
      });
    });
    // "works twice a fight", on an interrupt
    u.gints.forEach(function (c) { (u.riders[c.src] || []).forEach(function (r) { if (r.uses) c.times = r.uses; }); });
    u.byhand = handList(h, on, texts).concat(Object.keys(u.talhand));
    if (gtag(u, "alsoBladed") && u.atags.indexOf("Unarmed") >= 0 && u.atags.indexOf("Bladed") < 0) u.atags.push("Bladed"); // Sword Hand
    // a hand-written passive for one kind of attack (Passive · Bladed) needs that kind of weapon
    h.abil.forEach(function (n) { var s = afx(n); if (s && s.g === "s" && s.t === "P" && s.tag && (HAND[n] || !(s.fx || []).length) && !s.tag.some(function (g) { return u.atags.indexOf(g) >= 0; })) delete u.has[n]; });
    u.gacts = (h.only ? h.loadout : u.loadout).concat(h.abil.filter(function (n) { var s = afx(n); return s && (s.t === "A" && s.slot === "Free" && (s.g === "r" || s.pas) || isActive(s) && s.side && !alone) && u.loadout.indexOf(n) < 0; })).filter(function (n) { return (!HAND[n] || OWN[n]) && genUsable(afx(n)); });
    if (u.gp.some(function (c) { return c.x === "immune" && c.aura === undefined && c.st.indexOf("push") >= 0 && !c.if; })) u.noPush = true;
    if (u.form === "Cursed Flesh") clawTag(u);
    u.staffy = u.atags.indexOf("Unarmed") >= 0 || /staff/i.test(h.gear || "");
    if (eyeForm(u)) eyeRecords(u);
    if (gtag(u, "mercy")) u.holdBack = true;
    if (prideForm(u) && !again && (h.wealth || 0) >= 2) { u.contempt = 1; log("pc", nm(u) + " arrives in fine silk, with good wine already inside: 1 Contempt."); }
    if (u.has["Mendicant's Vow"] && !burdenOf(u)) { u.guard += 1; u.vowOn = true; }
  }
  // a tree with a Form of its own: a companion art has none, and works beside any
  function styleSrc(src) { return Object.keys(AFX).some(function (n) { return AFX[n].t === "F" && AFX[n].src === src; }); }

  // ------------------------------------------------------------ changing Form
  // Change Form (styles.md#change-form): an action, once a turn like any other,
  // as often as you like in a fight. Your numbers, passives, interrupts and
  // upgrades become the new Form's. Nothing starts over: uses that are spent stay
  // spent, start-of-fight bonuses came with the Form you started in, and
  // whatever a Form has stored up (Miles, Hunger, a drawn bow) waits in it.
  // u.alt is the Form they have changed to, if it isn't the one they started in.
  function altOf(h, name) { return (h && h.alts || []).filter(function (a) { return a.form === name; })[0] || null; }
  // the character as they are in the Form they stand in now
  function heroNow(u, name) {
    var h = HEROES[u.key], to = name === undefined ? u.alt : name, a = h && to && altOf(h, to), base = a && altOf(h, h.form), b = h && h.from || h;
    if (!a || !base) return h;
    var o = Object.assign({}, h, { form: a.form, formText: a.formText, formMore: a.formMore });
    ["Def", "HP", "guard", "edge", "vigmax"].forEach(function (k) { o[k] = h[k] + a[k] - base[k]; });
    o.armor = clamp(h.armor + a.armor - base.armor, 0, 3);
    o.atags = String(h.atags) === String(b.atags) ? a.atags.slice() : h.atags;
    if (a.plan) {
      // found gear adds to the plan, or takes their own relic out of it
      var all = function (p) { var m = {}; Object.keys(p || {}).forEach(function (k) { p[k].forEach(function (x) { m[x.name] = 1; }); }); return m; }, was = all(b.plan), now = all(h.plan);
      o.plan = { actions: (h.plan || {}).actions || [] };
      ["watch", "opening", "once", "always", "bloodied"].forEach(function (k) {
        o.plan[k] = (a.plan[k] || []).filter(function (x) { return !was[x.name] || now[x.name]; }).concat(((h.plan || {})[k] || []).filter(function (x) { return !was[x.name]; }));
      });
    }
    return o;
  }
  // every Form they could change to now
  function formsOf(u) {
    var h = HEROES[u.key], now = u.form || u.formOff, l = (h && h.custom && altOf(h, h.form) ? h.alts.map(function (a) { return a.form; }) : []);
    (u.stances || []).forEach(function (n) { if (l.indexOf(n) < 0) l.push(n); });
    return l.filter(function (n) { return n !== now; });
  }
  // what a Form does, and what this character's upgrades and keystones add to it
  function formSays(u, n) {
    var h = HEROES[u.key], a = h && (altOf(h, n) || (h.form === n ? h : null));
    var text = a && a.formText || TEXT[n] || "";
    return { text: text.charAt(0).toUpperCase() + text.slice(1), more: a && a.formMore || [], src: (afx(n) || {}).src || "" };
  }
  function formWhy(u) {
    return u.beast ? "the beast has only one way to fight" : S(u, "Stunned") ? "Stunned" : "";
  }
  async function changeForm(u, to) {
    var now = u.form || u.formOff, was = heroNow(u), h = heroNow(u, to), sameTree = (afx(now) || {}).src === (afx(to) || {}).src;
    if (gtag(u, "focus")) breakFocus(u, "changing Form"); // leaving Ki Rata
    var pain = woundLock(u), mercy = gtag(u, "mercy"), hp = u.HP;
    // what waits in the Form they leave
    u.waits = u.waits || {};
    if (!sameTree) u.waits[(afx(now) || {}).src || now] = { drawN: u.drawN, clanFirst: u.clanFirst };
    if (u.formOff) { u.form = u.formOff; u.formOff = null; }
    if (u.vowOn) { u.guard -= 1; u.vowOn = false; }
    var keep = {};
    ["gonce", "miles", "drift", "contempt", "lessons", "mount", "speed", "noKit", "oath", "holdBack"].forEach(function (k) { keep[k] = u[k]; });
    if (u.seals) u.sealsKept = u.seals;
    u.alt = altOf(HEROES[u.key], to) ? to : u.alt; u.form = to;
    if (h !== was || !sameTree) {
      u.armor += u.stanceArmor || 0;
      ["Def", "guard", "edge", "armor"].forEach(function (k) { u[k] += h[k] - was[k]; });
      var d = Math.round(h.HP * (u.hpk || 1)) - Math.round(was.HP * (u.hpk || 1));
      u.maxHP += d; u.vigmax = Math.max(0, u.vigmax + h.vigmax - was.vigmax);
      heroHas(u, h); u.alone = null; u.noPush = false;
      genSetup(u, h, true);
      Object.keys(keep).forEach(function (k) { u[k] = keep[k]; });
      if (u.seals && u.sealsKept) u.seals = u.sealsKept;
    }
    u.maxHP += pain - woundLock(u);
    u.HP = Math.min(hp, u.maxHP); // a bigger maximum doesn't heal you
    if (h.vigmax < was.vigmax) u.vig = Math.min(u.vig, u.vigmax);
    if (gtag(u, "mercy") !== mercy) u.holdBack = !mercy;
    u.relOn = false; u.fallOn = false; u.shown = 0; u.ancient = 0; // the true form goes back in the shell
    u.clar = 0; u.last25 = false;
    if (!sameTree) {
      var back = u.waits[(afx(to) || {}).src || to] || {};
      u.drawN = back.drawN || 0; syncHatred(u);
      u.clanFirst = back.clanFirst === undefined ? to === "Clan Initiate" : back.clanFirst;
    }
    log("pc", nm(u) + " changes Form, from " + esc(now) + " to <b>" + esc(to) + "</b>.");
    await formFacts(u);
  }
  // what a Form needs to know about them, if it hasn't been asked: whether they came
  // hungry, how many weapons they keep in the air. Then the GM's Doom for a first look at Ki Rata
  async function formFacts(u) {
    var me = u.ctrl === "me" && asks(), tok = G.token, qs = {};
    u.facts = u.facts || {};
    u.gp.forEach(function (c) { if (c.x === "trig" && c.what === "ask" && !qs[c.ask]) qs[c.ask] = c.src; });
    var ks = ["hungry", "blades"];
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i];
      if (!qs[k]) continue;
      if (k === "blades" ? u.blades === undefined : u.facts[k] === undefined) { await gAsk(u, k, qs[k], me, tok); if (G.token !== tok) return; }
    }
    gtrig(u, "fightStart", null, { only: "doom" });
  }
  // the root Form and the stances of its tree this character has learned, if they fight in one of them
  function stancesOf(h) {
    var f = h.form && afx(h.form);
    if (!f || f.g !== "s" || f.t !== "F" && f.t !== "S") return null;
    var mine = function (t) { return Object.keys(AFX).filter(function (n) { return n.indexOf("::") < 0 && AFX[n].src === f.src && AFX[n].t === t; }); };
    var st = mine("S").filter(function (n) { return n === h.form || h.abil.indexOf(n) >= 0; });
    return st.length ? mine("F").concat(st) : null;
  }
  // everything an ability's name stands for: two style trees can share one
  // (Still Water), and which you have shows in the trees you know
  function fxOf(h, n) {
    var own = relicFx(h, n), s = afx(n);
    if (own) return [own];
    var twin = Object.keys(AFX).filter(function (k) { return AFX[k].g === "s" && k.slice(-n.length - 2) === "::" + n; }).map(function (k) { return AFX[k]; });
    if (!s || !twin.length) return s ? [s] : [];
    var knows = function (q) { return h.abil.concat(h.form ? [h.form] : []).some(function (m) { return m !== n && afx(m) && afx(m).src === q.src; }); };
    var had = [s].concat(twin).filter(knows);
    return had.length ? had : [s];
  }

  // "Resonant:" in a relic power: only for a bearer the relic knows
  function knows(u, n) { return u.resoOf && Object.prototype.hasOwnProperty.call(u.resoOf, n) ? u.resoOf[n] : u.reso; }
  function resFits(u, x, n) { return !(x.if || []).some(function (k) { return k === "resonant" && !knows(u, n) || k === "!resonant" && knows(u, n); }); }
  // two abilities can share a name: the second is kept as "where it's from::name".
  // Yours is the one your relic or your Discipline gives you
  function relicFx(h, n) { return (h.relic && AFX[h.relic + "::" + n]) || (h.disc && AFX[h.disc + "::" + n]) || null; }

  // ------------------------------------------------------------ by hand
  // Whatever on a character's sheet play mode can't run (or runs only in part)
  // is still theirs to use: the "By hand" tile lists it, spends what it costs,
  // writes its text in the log, and lets the player change the numbers and
  // statuses it changes.
  function handList(h, on, texts) {
    var out = [], seen = {};
    h.abil.concat(h.form ? [h.form] : [], h.loadout, Object.keys(texts)).forEach(function (n) {
      if (!n || seen[n]) return;
      seen[n] = 1;
      if (playLevel(n) === "hand" || playLevel(n) === "full") return;
      var s = relicFx(h, n) || afx(n);
      if (s && s.s === "full") return;
      if (!s) { if (texts[n]) out.push(n); return; } // a power the player wrote
      if (s.s === "story") return;
      if (s.s === "part" && (isActive(s) || s.t === "I")) return; // its own button logs the rest
      if ((isActive(s) || (s.t === "I" && s.g !== "d")) && h.loadout.indexOf(n) < 0 && !texts[n] && !on[n]) return;
      if (s.t === "U" && s.up && !on[n] && !texts[n] && h.loadout.indexOf(s.up) < 0) return;
      out.push(n);
    });
    if (h.halo3) out.push("Halo 3");
    return out;
  }
  function handInfo(u, n) {
    var h = heroNow(u) || {}, s = afx(n) || {}, text = "", slot = s.slot || "";
    if (u.talhand && u.talhand[n]) return { n: n, text: u.talhand[n], slot: "", kind: "", c: 0, passive: true };
    if (n === "Halo 3") return { n: n, text: h.halo3 || "", slot: "", kind: "", c: 0, passive: true };
    var pl = h.plan || (h.lootKit || {}).plan || {};
    ["actions", "watch", "opening", "always", "once", "bloodied"].forEach(function (k) { (pl[k] || []).forEach(function (x) { if (x.name === n) { text = text || x.text || ""; if (!s.t && k === "actions") slot = x.slot || "Action"; } }); });
    if (s.s === "part") text = s.rest || text;
    return { n: n, text: text || s.text || "", slot: slot, kind: s.t || (slot ? "A" : "P"), c: s.c || 0, passive: !(isActive(s) || s.t === "I" || slot), part: s.s === "part" };
  }
  function handCost(i) {
    var s = afx(i.n) || {};
    return [i.passive ? "Passive" : i.kind === "I" ? "Interrupt" : i.kind === "G" ? "Gambit" : i.slot || "Action", i.c ? i.c + " Flame" : "", s.once ? "once a " + s.once : "", i.part ? "the part play mode doesn't run" : ""].filter(Boolean).join(", ");
  }
  // why it can't be used right now, or ""
  function handWhy(u, i) {
    if (i.n === "Halo 3") return u.halo >= 3 ? "" : "needs Halo 3";
    if (i.passive) return "";
    var s = afx(i.n) || {};
    if (s.once && (s.once === "fight" || s.once === "story" ? u.gonce["a:" + i.n] : s.once === "round" ? u.roundFlags["a:" + i.n] : G.turn && G.turn.u === u && G.turn.used[i.n])) return "once a " + s.once;
    if (i.c && u.F < i.c) return "needs " + i.c + " Flame";
    if (s.verb && S(u, "Sealed") && !gtag(u, "castSealed")) return "Sealed";
    if (i.kind === "I") return !u.intReady ? "interrupt spent" : S(u, "Sealed") ? "Sealed" : "";
    var free = /Free/.test(i.slot);
    return first(free ? "" : needAct(), /Press/.test(i.slot) ? pressSlot() : "", /Strike/.test(i.slot) || i.kind === "G" ? strikeSlot() : "", /Move/.test(i.slot) && T().moved ? "free move already used" : "");
  }
  // pay for it and write it down
  function handPay(u, i) {
    var s = afx(i.n) || {};
    if (!i.passive) {
      if (s.once === "fight" || s.once === "story") u.gonce["a:" + i.n] = (u.gonce["a:" + i.n] || 0) + 1;
      else if (s.once === "round") u.roundFlags["a:" + i.n] = true;
      if (i.kind === "I") u.intReady = false;
      else {
        if (!/Free/.test(i.slot)) T().acts--;
        T().used[i.n] = true;
        if (/Press/.test(i.slot)) T().pressed = true;
        if (/Strike/.test(i.slot) || i.kind === "G") T().struck = true;
        if (/Move/.test(i.slot)) { T().moved = true; T().extraMove = (T().extraMove || 0) + 1; }
      }
      if (i.c) { u.F -= i.c; gainHalo(u); }
    }
    log("hand", nm(u) + " uses <b>" + esc(i.n) + "</b> by hand (" + esc(handCost(i)) + "): " + esc(i.text));
  }
  // the tile on your turn
  async function handMenu(u, t) {
    var list = (u.byhand || []).map(function (n) { return handInfo(u, n); }), rank = function (i) { return i.passive ? 1 : 0; };
    list.sort(function (a, b) { return rank(a) - rank(b); });
    var pick = await askModal(u, "By hand", list.length ? "Play mode doesn't run these for " + nm(u) + " yet. Pick one: it spends what it costs and goes in the log, and you apply what it says." : "Play mode runs everything on " + nm(u) + "'s sheet. You can still change a number or a status yourself.",
      list.map(function (i) { var why = handWhy(u, i); return { label: i.n + " (" + (why || handCost(i)) + ")", text: i.text, v: why ? null : i, dim: !!why, off: !!why }; }).concat([{ label: "Change a number or status", text: "Damage, HP, vigor, Flame, Halo, Guard, statuses, places", v: "fix" }, { label: "Back", v: null }]));
    if (!pick) return;
    if (pick === "fix") return handFix(u);
    // an attack: play mode can roll its Strike or Press, and you add the rest
    var i = pick, how = "log", k = /Strike/.test(i.slot) && i.kind !== "G" ? "Strike" : i.kind === "G" ? "gambit" : /Press/.test(i.slot) ? "Press" : "";
    if (/Press \+ (Strike|Move)/.test(i.slot)) k = "Press";
    if (k && !i.passive && t && alive(t) && t.side === "foe") {
      var m = k === "Strike" ? minWager(u, t) : 0, no = band(u, t) > reachOf(u, k === "Press" ? "press" : "strike") ? "out of reach" : k === "Strike" && u.F < m ? "needs " + m + " Flame" : "";
      how = await askModal(u, i.n, esc(i.text), [{ label: "Roll the " + k + " on " + t.name + (no ? " (" + no + ")" : ""), text: "Play mode rolls a plain " + k + ", then you add what the ability changes", v: no ? null : "roll", dim: !!no, off: !!no },
        { label: "Only write it in the log", text: "Pay for it and apply all of it yourself", v: "log" }, { label: "Back", v: null }]);
      if (!how) return;
      if (how === "roll" && k === "Strike") {
        var w = await askModal(u, i.n + ": the Strike", wagerIntro(u, t, m, u.F, ""), wagerChoices(u, t, m, u.F).concat([{ label: "Back", v: 0 }]));
        if (!w) return;
        handPay(u, i);
        await strike(u, t, w, { label: i.n });
        return handFix(u, t);
      }
    }
    handPay(u, i);
    if (how === "roll" && k === "Press") { var r = await press(u, t, { label: i.n }); if (r.hit) T().pressHits++; }
    if (how === "roll" && k === "gambit") {
      var gr = await gambit(u, t, 0, i.n, async function (x) { log("hand", "It hits " + nm(x) + ": apply " + esc(i.n) + "."); });
      if (!gr.hit) return;
    }
    return handFix(u, t);
  }
  // Change a number or status, one tap at a time. Each change goes in the log.
  var FIX_ST = ["Blinded", "Concealed", "Dazed", "Exposed", "Hatred", "Immobile", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned", "Vulnerable", "Weakened"];
  async function handFix(u, last) {
    var who = null, grid = "kp-mgrid";
    while (!G.over) {
      if (!who || !alive(who) && !who.down) {
        var all = [u].concat(allies(u), enemies(u)).filter(function (x) { return x && !x.gone; });
        if (last && alive(last)) all.sort(function (a, b) { return (b === last ? 1 : 0) - (a === last ? 1 : 0); });
        who = await askModal(u, "Apply it: who changes?", "Pick a character to change a number or a status, or Done.", all.map(function (x) { return { label: x.name, text: secret(x) ? hidLine(x) : x.kind === "mob" ? x.bodies + " bodies, Flame " + x.F : "HP " + Math.max(0, x.HP) + "/" + x.maxHP + (x.vig ? " +" + x.vig : "") + ", Flame " + x.F, v: x }; }).concat([{ label: "Done", v: null }]), grid);
        if (!who) return;
      }
      var mob = who.kind === "mob", mine = G.turn && G.turn.u === who;
      var what = await askModal(u, who.name, statLine(who), [["dmg", "Take damage"], !mob && ["hp", "Regain HP"], mob && ["body", "Regain bodies"], !mob && who.side === "pc" && ["vig", "Gain vigor"], ["flame", "Gain Flame"], ["unflame", "Lose Flame"], buildsHalo(who) && ["halo", "Gain Halo"], buildsHalo(who) && ["unhalo", "Lose Halo"], ["guard", "Lose Guard"], who.pressHits > 0 && ["unguard", "Regain Guard"],
        ["def", "Gain Defense until their next turn"], ["st", "Add a status"], Object.keys(who.st).length > 0 && ["unst", "End a status"], ["move", "Move them"], who.side === "foe" && u.side === "pc" && ["owes", "They owe " + u.name + " 1 Debt"], who.side === "foe" && !who.terms && ["terms", "Your side knows their contract"], who.kind === "pc" && who.debt > 0 && ["pay", "Pay off 1 Debt"], mine && ["act", "Gain an action"]].filter(Boolean).map(function (x) { return { label: x[1], v: x[0] }; }).concat([{ label: "Someone else", v: "who" }, { label: "Done", v: null }]), grid);
      if (!what) return;
      if (what === "who") { who = null; last = null; continue; }
      await fixOne(u, who, what, grid);
      await settleScars();
      checkOver();
    }
  }
  function statLine(x) {
    if (secret(x)) return hidLine(x) + (Object.keys(x.st).length ? ". " + Object.keys(x.st).join(", ") : "") + ".";
    return (x.kind === "mob" ? x.bodies + " bodies" : "HP " + Math.max(0, x.HP) + "/" + x.maxHP + ", vigor " + x.vig) + ", Flame " + x.F + (buildsHalo(x) ? ", Halo " + x.halo : "") + ", Guard " + guardOf(x) + ", Defense " + defense(x) + ", Armor " + armorOf(x) + (Object.keys(x.st).length ? ". " + Object.keys(x.st).join(", ") : "") + ".";
  }
  async function fixOne(u, x, what, grid) {
    var by = " <small>(by hand)</small>", back = { label: "Back", v: null };
    if (what === "owes") { owe(x, u, "by hand"); return; }
    if (what === "terms") { x.terms = "known"; log("hand", "Your side knows the terms " + nm(x) + " is bound by" + by + "."); return; }
    if (what === "pay") { x.debt--; log("hand", nm(x) + " pays off 1 Debt" + by + ": " + x.debt + " left."); return; }
    if (what === "act") { T().acts++; log("hand", nm(x) + " gains an action" + by + "."); return; }
    if (what === "st" || what === "unst") {
      var s = await askModal(u, what === "st" ? "Add a status to " + x.name : "End a status on " + x.name, "", (what === "st" ? FIX_ST.filter(function (q) { return !x.st[q]; }) : Object.keys(x.st)).map(function (q) { return { label: q, v: q }; }).concat([back]), grid);
      if (!s) return;
      if (what === "unst") { clearStatus(x, s); if (s === "Hatred") x.hated = null; log("hand", nm(x) + " is no longer " + s + by + "."); return; }
      setStatus(x, s, s === "Concealed" || s === "Poisoned" ? 99 : 1, u);
      if (s === "Hatred" && S(x, s)) x.hated = u.id === x.id ? null : u.id;
      if (S(x, s)) log("hand", nm(x) + (s === "Hatred" ? " gains Hatred of " + nm(u) : " is " + s) + by + ".");
      return;
    }
    if (what === "move") {
      var z = await askModal(u, "Move " + x.name, "They're at " + esc(ZS()[x.pos].name) + ".", ZS().filter(function (q) { return q.i !== x.pos; }).sort(function (a, b) { return dist(x.pos, a.i) - dist(x.pos, b.i); }).map(function (q) { return { label: q.name, text: bandName(dist(x.pos, q.i)) + " away", v: q.i + 1 }; }).concat([back]), grid);
      if (!z) return;
      if (x.heldBy) releaseHold(x);
      var from = x.pos; setCell(x, z - 1);
      log("hand", nm(x) + " moves to " + esc(ZS()[z - 1].name) + by + ".");
      zoneEnter(x, from, z - 1);
      return;
    }
    var most = { hp: x.maxHP - x.HP, body: x.startBodies - x.bodies, unflame: x.F, unhalo: x.halo, guard: guardOf(x), unguard: x.pressHits, def: 3, halo: 10 - x.halo, flame: 10 }[what], ns = [];
    for (var k = 1; k <= Math.min(most === undefined ? 20 : most, 20); k++) ns.push({ label: String(k), v: k });
    if (!ns.length) return;
    var n = await askModal(u, x.name + ": how much?", statLine(x), ns.concat([back]), grid);
    if (!n) return;
    if (what === "dmg") { log("hand", nm(x) + " takes " + n + " damage" + by + "."); damage(x, n, u.side !== x.side ? u : null); return; }
    var said = { hp: "regains " + n + " HP", body: "regains " + n + " bodies", vig: "gains " + n + " vigor", flame: "gains " + n + " Flame", unflame: "loses " + n + " Flame", halo: "gains " + n + " Halo", unhalo: "loses " + n + " Halo", guard: "loses " + n + " Guard", unguard: "regains " + n + " Guard", def: "gets +" + n + " Defense until their next turn" }[what];
    if (what === "hp") { x.HP = Math.min(x.maxHP, x.HP + n); if (x.down && x.HP > 0) x.down = false; }
    else if (what === "body") x.bodies += n;
    else if (what === "vig") x.vig += n;
    else if (what === "flame") addFlame(x, n);
    else if (what === "unflame") x.F -= n;
    else if (what === "halo") x.halo += n;
    else if (what === "unhalo") x.halo -= n;
    else if (what === "guard") x.pressHits += n;
    else if (what === "unguard") x.pressHits -= n;
    else if (what === "def") x.tempDef = (x.tempDef || 0) + n;
    log("hand", nm(x) + " " + said + by + ".");
  }
  // an interrupt play mode can't read, offered when one of your heroes is attacked
  var HAND_NOT_ATTACK = /\bArt\b|casts a spell|hazard|fight starts|ambush|foe within Short moves/;
  function handInts(a, t) {
    var out = [];
    sideOf("pc").forEach(function (p) {
      if (p.ctrl !== "me" || !p.byhand || !p.byhand.length || !p.intReady || S(p, "Stunned")) return;
      p.byhand.forEach(function (n) {
        var i = handInfo(p, n);
        // ones that answer something else (the Art, a hazard, an ambush, a move) would
        // only nag here: they're on the "By hand" tile
        if (i.kind !== "I" || HAND_NOT_ATTACK.test(i.text) || handWhy(p, i)) return;
        out.push({ id: "hand", who: p, i: i, label: i.n + " (" + p.name + "), by hand", text: i.text });
      });
    });
    return out;
  }
  async function handAnswer(c, a, t, kind, out) {
    var p = c.who;
    handPay(p, c.i);
    var v = await askModal(p, c.i.n, esc(c.i.text) + "<br><br>What happens to " + nm(a) + "'s " + (kind === "strike" ? "Strike" : kind === "press" ? "Press" : "gambit") + "?", [{ label: "It goes ahead", v: "on" }, { label: "It takes a curse", v: "curse" }, { label: "It misses", v: "miss" }].concat(kind === "strike" ? [{ label: "It deals half damage", v: "half" }] : [], p !== t ? [{ label: p.name + " takes it instead", v: "me" }] : []));
    if (v === "curse") { out.curse = (out.curse || 0) + 1; out.curseWhy = c.i.n; }
    if (v === "miss") { out.miss = true; log("hand", "The attack misses (" + esc(c.i.n) + ")."); }
    if (v === "half") out.half = true;
    if (v === "me") { out.t = p; log("hand", nm(p) + " takes it instead of " + nm(t) + "."); }
    await handFix(p, a);
  }

  // an amount: 2, "T" (Tier), "2T", "T+1", "hT" (half Tier, rounded up), "E" (Edge), "H" (Halo), "W" (Will die)
  function gv(v, u) {
    if (typeof v === "number") return v;
    var T = u.T || 1;
    switch (v) {
      case "T": return T;
      case "2T": return 2 * T;
      case "3T": return 3 * T;
      case "-T": return -T;
      case "hT": return Math.ceil(T / 2);
      case "E": return u.edge;
      case "H": return u.halo || 0;
      case "W": return u.will || 0;
      case "all": return 99;
      case "pressHits": return G.turn && G.turn.u === u ? G.turn.pressHits : 0;
      case "crowd": return Math.max(0, foesAtClose(u).length - 1);
      case "crowdHalf": return Math.floor(foesAtClose(u).length / 2);
      case "TW": return T + (u.will || 0);
      case "2TW": return 2 * T + (u.will || 0);
    }
    switch (v) {
      case "bands": return G && G.turn && G.turn.u === u ? u.bandsTurn || 0 : 0;
      case "still": return u.stillN || 0;
      case "drift": return driftDmg(u.fall ? u.fall.n : u.drift || 0); // what a crash adds
      case "fallen": return Object.keys(u.felled || {}).length;
      case "full": return u.maxHP;
      case "bands2": return 2 * gv("bands", u);
      case "clarity": return clarityOf(u); // Twenty Five Purities
      case "eye": return 2 * clarityOf(u) * (eyeClean(u) ? 2 : 1);
      case "eyeCrit": return 20 - clarityOf(u);
      case "sore": return u.sore || 0;
      case "blades3": return Math.floor((u.blades || 0) / 3);
      case "blade": return u.thirst || 0; // Murderous Blade's Hunger
      case "2blade": return 2 * (u.thirst || 0);
      case "wild": return wildEdge(u.wild); // Howl of the Cursed's Edge
      case "speed": return riding(u) ? u.speed || 0 : 0;
      case "blades2": return Math.floor((u.blades || 0) / 2);
    }
    var m = /^(2?)T([+|])(\d)$/.exec(v); // T+1, 2T+2, and T|3: your Tier, or 3 if that's more
    return !m ? 0 : m[2] === "|" ? Math.max(T, +m[3]) : (m[1] ? 2 : 1) * T + +m[3];
  }
  // a condition written by the reader; u owns the ability, t is the other side
  function gcond(c, u, t, ctx) {
    if (c.charAt(0) === "!") return !gcond(c.slice(1), u, t, ctx);
    var i = c.indexOf(":"), k = i < 0 ? c : c.slice(0, i), arg = i < 0 ? "" : c.slice(i + 1);
    switch (k) {
      case "declared": return !!ctx.declared;
      case "sorcery": return !!t && isSorcery(t, ctx.kind, ctx);
      case "bloodied": return bloodied(u);
      case "tBloodied": return !!t && bloodyTo(u, t);
      case "higher": return !!t && t.T > u.T;
      case "lower": return !!t && t.T < u.T;
      case "mob": return !!t && t.kind === "mob";
      case "isPress": return ctx.kind === "press";
      case "depth": return lowForm(u) && depthOf(u) >= +arg;
      case "moreFlame": return ctx.theirs > ctx.mine; // in a clash of wills, before either wager is spent
      case "noArmor": return !!t && t.armor + t.armorBonus - (t.sunder || 0) <= 0;
      case "still": return !u.movedTurn;
      case "moved2": return (u.bandsTurn || 0) >= 2;
      case "mounted": return riding(u);
      case "adrift": return isLight(u);
      case "crash": return u.fall ? u.fall.crash : isLight(u) && (!!u.fallOn || !!ctx.crash); // Flying Snow: in the Strike, or about to be
      case "drift": return isLight(u) && (u.drift || 0) >= +arg;
      case "speed": return riding(u) && (u.speed || 0) >= +arg;
      case "rode2": return !!(G.turn && G.turn.u === u && G.turn.rode >= 2);
      case "concealed": return S(u, "Concealed") || !!ctx.wasConcealed;
      case "unseen": return S(u, "Concealed") || !!ctx.wasConcealed || !!t && S(t, "Blinded");
      case "unarmoured": return !u.armor;
      case "allyClose": return allies(u).some(function (x) { return !x.crew && band(x, u) === 0; });
      case "close": case "aClose": return !!t && band(u, t) === 0;
      case "far": return !!t && band(u, t) >= 1;
      case "farDef": return !!t && band(u, t) >= 2;
      case "pressHit": return !!(G.turn && G.turn.u === u && G.turn.pressHits);
      case "lowFlame": return u.F <= (arg === "" ? 2 : +arg);
      case "notActed": return !!t && !t.acted;
      case "tAllyClose": return !!t && allies(u).some(function (x) { return band(x, t) === 0; });
      case "tGuilty": return !!t && !!t.guilty;
      case "tSt": return !!t && arg.split("|").some(function (s) { return S(t, s); });
      case "first": return ctx.kind === "strike" ? !!ctx.firstStrike : !!ctx.firstAttack;
      case "firstRound": return !!ctx.firstRound;
      case "devil": return !!t && (t.origin === "Devil" || !!(t.def && t.def.devil));
      case "tHatesMe": return !!t && t.hated === u.id && S(t, "Hatred");
      case "light": return !!u.light || (u.gp || []).some(function (c) { return c.x === "tag" && c.k === "light"; });
      case "round<=3": return G.round <= 3;
      case "tag": return (u.atags || []).indexOf(arg) >= 0;
      case "area": return !!ctx.area;
      case "exceed": return !!ctx.exceed;
      case "aHatred": return !!t && t.hated === u.id && S(t, "Hatred");
      case "aExposedByMe": return !!t && S(t, "Exposed");
      case "allyBloodied": return allies(u).some(function (x) { return !x.crew && band(x, u) === 0 && bloodied(x); });
      case "crowd": return foesAtClose(u).length >= (+arg || 2);
      case "noStrike": return G.turn && G.turn.u === u ? !G.turn.struck : !u.struckLast;
      case "noStrikeNow": return !!(G.turn && G.turn.u === u && !G.turn.struck);
      case "noAttackNow": return !!(G.turn && G.turn.u === u && !G.turn.struck && !G.turn.pressed);
      case "form": return arg === "this Form" || u.form === arg;
      case "angel": return !!t && (t.origin === "Angel" || !!(t.def && t.def.angel));
      case "living": return !!t && !(t.def && (t.def.mindless || t.def.undead));
      case "near": return !!t && band(u, t) <= +arg;
      case "art": return !!ctx.art;
      case "tMarked": return !!t && u.gmarked === t.id;
      case "tFresh": return !!t && !t.everActed;
      case "tHeld": return !!t && t.heldBy === u.id;
      case "drawn": return !!ctx.drawn || (!!ctx.need && (u.drawN || 0) > 0);
      case "drawCut": return !!t && (!t.everActed || !!u.resheathed);
      // your first attack (or Strike) against this foe, this fight or this round
      case "tNew": return !!t && ((ctx.kind === "strike" ? u.strOn : u.atkOn) || {})[t.id] + (ctx.pre || 0) <= 1 || !!t && !((ctx.kind === "strike" ? u.strOn : u.atkOn) || {})[t.id];
      case "tRound": return !!t && ((u.roundFlags && u.roundFlags["at:" + t.id]) || 0) + (ctx.pre || 0) <= 1;
      case "firstTurn": return !!(G.turn && G.turn.u === u) && ((ctx.kind === "press" ? G.turn.nPress : ctx.kind === "strike" ? G.turn.nStrike : G.turn.nAny) || 0) + (ctx.pre || 0) <= (+arg || 1);
      case "focused": return !u.unfocused;
      case "tPressed": return !!t && !!(G.turn && G.turn.u === u && G.turn.pHit && G.turn.pHit[t.id]);
      case "crit": return !!ctx.crit;
      case "wager": return (ctx.wager || 0) >= +arg;
      case "by": return !!t && !!(t.by && t.by[u.id + "|" + arg]);
      case "extraTurn": return !!(G.turn && G.turn.u === u && G.turn.extra === "Stop Time");
      case "below": return !!t && t.T <= u.T - (arg === "" ? 1 : +arg);
      case "resonant": return !!u.reso;
      case "bigger": return !!t && (t.T > u.T || t.kind === "Legend" || t.origin === "Devil" || !!(t.def && t.def.devil));
      case "legend": return !!t && t.kind === "Legend";
      case "tHolds": return !!t && !!t.holding && !!byId(t.holding) && byId(t.holding).side === u.side;
      case "movedLast": return (u.bandsLast || 0) >= (+arg || 1);
      case "bands": return (u.bandsTurn || 0) >= (+arg || 1);
      case "dropped": return !!u.dropN;
      case "winded": return winded(u);
      case "clarity": return clarityOf(u) >= +arg;
      case "eye": return clarityOf(u) > 0 && !readManual(t);
      case "shown": return formUp(u) >= (+arg || 1); // Krayu Mat: stages of the true form
      case "burnt": return 4 * (u.ashes || 0) >= soulWhole(u); // Aguray Mat
      case "aTag": return !!t && arg.split("|").some(function (g) { return (t.atags || []).indexOf(g) >= 0 && (g !== "Thrown" || band(u, t) >= 1); }); // Thrown only counts when it's thrown
      case "pressedNow": return !!(G.turn && G.turn.u === u && G.turn.pressed);
      case "onFeature": return featsAt(u.pos).length > 0;
      case "usedInt": return !!(u.gonce && u.gonce["i:" + arg]);
      case "fallen": return Object.keys(u.felled || {}).length >= +arg;
      case "tier": return u.T >= +arg;
      case "lesson": return arg === "2" ? knowsLesson(u, t) && u.lessons[t.id] >= 2 : knowsLesson(u, t);
      case "lessonOf": var lo = arg.split("|"), lu = byId(lo[0]); return knowsLesson(lu, t) && lu.lessons[t.id] >= +lo[1]; // an ally's Lesson, for Caravan Guard
      case "own": return !!(u.has && u.has[arg]);
      case "has": return arg.split("|").some(function (s) { return S(u, s); });
      case "hasBad": return Object.keys(u.st).some(bad);
      case "overext": return S(u, "Overextended");
      case "clasher": return !!ctx.clasher;
      case "lost": return (ctx.lost || 0) >= +arg;
      case "noKit": return !!u.noKit;
      case "onTurf": return onTurf(u, u);
      case "fact": return !!(u.facts && u.facts[arg]);
      case "used": return !!u.gonce["a:" + arg];
      case "isStrike": return ctx.kind === "strike";
      case "notAttacked": return !(u.nAtk > 0);
      case "gnext": return !!t && !!u.gnext && u.gnext.id === t.id;
      case "hitMe": return !!t && hitsOn(t, u) > 0;
      case "tStruck<2": return !!t && ((u.strHits || {})[t.id] || 0) < 2; // hit it with fewer than two Strikes
      case "word": return !!(afx(ctx.label) || {}).word;
      case "armored": return !!t && t.armor > 0;
      case "hunt": return preySeen(u); // your Quarry is in sight
      case "huntFar": return preySeen(u) && band(u, byId(u.quarry)) > 0;
      case "huntGuilty": return preySeen(u) && !!byId(u.quarry).guilty;
      case "takeable": return takeable(u, t);
      case "tQuarry": return !!t && u.quarry === t.id;
      case "tOwes": return owed(t, u);
      case "is": return !!t && t.id === arg;
      case "round": return G.round === +arg;
      case "always": return true;
      case "movedNow": return (u.bandsTurn || 0) > 0;
      case "hitQuarry": return !!u.roundFlags.hitQuarry;
      case "tNamed": return !!t && !!u.gmark && u.gmark.id === t.id;
      case "did": return !!(G.turn && G.turn.u === u && G.turn.did && G.turn.did[arg]);
      // a status you put there yourself
      case "mySt": return !!t && S(t, arg) && t.st[arg].src === u.id;
      case "tWise": return !!t && (u.wise || []).indexOf(t.id) >= 0;
      case "tRead": return !!t && u.readId === t.id;
      case "aFirst": return !!t && !(t.roundFlags && t.roundFlags["ro:" + u.id]);
      case "tAtkAlly": return !!t && allies(u).some(function (x) { return !x.crew && band(x, u) <= +arg && (x.atkBy || {})[t.id] === G.round; });
      // Sword Souls: your weapons answer a voice, then a gesture, then your will alone
      case "voice": return !S(u, "Sealed") || gtag(u, "willAlone") || gtag(u, "gesture") && !S(u, "Immobile");
      // Vertigo Bullet: how far gone the target is, how far you've turned, and a shot you aimed
      case "vert": return !!t && (t.vertigo || 0) >= (+arg || 1);
      case "spun": return spunBands(u) >= (+arg || 1);
      case "aimed": return !!(G.turn && G.turn.u === u && G.turn.used.Aim);
      // Murderous Blade: the weapon can drink; it's this hungry
      case "iron": return !!u.iron;
      case "blade": return (u.thirst || 0) >= +arg;
      // Howl of the Cursed
      case "beast": return !!u.beast;
      case "claws": return clawed(u);
      case "hitBlood": return !!ctx.hitBlood; // bloodied before this Strike
      case "hideLow": return !!u.beast && 2 * u.hide <= u.hideMax;
      case "wild<2": return (u.wild || 0) < 2;
      case "tBitten": return !!t && t.bitten === u.id;
      case "beastLost": return beastLost(u);
      case "walls": return !!(G.enc && G.enc.map) && G.enc.map.bg === "wall";
      case "fromHigh": return !!t && band(u, t) === 0 && !!(G.turn && G.turn.u === u && G.turn.drop);
      case "noAtkLast": return (u.turnsDone || 0) > 0 && !u.atkLast;
      case "hurt": return u.HP < u.maxHP;
      case "knows": return !!(u.has && u.has[arg]);
      case "mateClose": var mt = byId(u.mateId); return !!mt && alive(mt) && [u, mt].some(function (q) { return (q.gp || []).some(function (c) { return c.ask === "partner"; }); }) && enemies(u).some(function (f) { return band(f, u) === 0 && band(f, mt) === 0; });
      case "staff": return !!u.staffy;
    }
    return false;
  }
  // the moment an attack happens, as the conditions see it
  function gctx(a, t, kind, o) {
    o = o || {};
    // before the attack is counted (a preview, or a Press still being rolled)
    var pre = o.preview || o.pre ? 1 : 0;
    return {
      pre: pre, crit: !!o.crit, wager: o.wager || 0,
      kind: kind, label: o.gname || o.label || "", area: !!o.area, exceed: !!o.exceed, preview: !!o.preview,
      declared: !!o.declared || (kind === "strike" && (o.wager || 0) > 0 && o.wager >= a.F && !S(a, "Pacified")),
      firstStrike: !!a.firstStrike, firstAttack: (a.nAtk || 0) + pre <= 1,
      firstRound: ((a.roundFlags && a.roundFlags.nAtk) || 0) + pre <= 1,
      wasConcealed: !!o.wasConcealed, art: !!o.art, move: o.move || "", drawn: kind === "strike" && !o.unpaid && (a.drawN || a.asHold || 0) > 0
    };
  }
  function hitsOn(a, t) { return (a.hitsOn && a.hitsOn[t.id]) || 0; }
  function onceKey(c) { return c.src + "|" + c.x + (c.x === "trig" ? "|" + c.on + "|" + c.what : ""); }
  // c.times: more than once ("use it twice a fight")
  function onceFree(u, c) {
    if (!c.once) return true;
    if (c.once === "fight") return (+(u.gonce || {})[onceKey(c)] || 0) < (c.times || 1);
    if (c.once === "round") return (+u.roundFlags["g:" + onceKey(c)] || 0) < (c.times || 1);
    return !(G.turn && G.turn.u === u && G.turn.used["g:" + onceKey(c)]);
  }
  function onceUse(u, c, t) {
    if (t && c.spend && t.by) delete t.by[u.id + "|" + c.spend];
    if (t && c.mark) (t.by = t.by || {})[u.id + "|" + c.mark] = 1;
    // a boon or curse someone put on you that works only so many times
    if (c.left) { c.left--; if (!c.left) { var ci = u.gp.indexOf(c); if (ci >= 0) u.gp.splice(ci, 1); } }
    if (!c.once) return;
    if (c.once === "fight") { u.gonce = u.gonce || {}; u.gonce[onceKey(c)] = (+u.gonce[onceKey(c)] || 0) + 1; }
    else if (c.once === "round") u.roundFlags["g:" + onceKey(c)] = (+u.roundFlags["g:" + onceKey(c)] || 0) + 1;
    else if (G.turn && G.turn.u === u) G.turn.used["g:" + onceKey(c)] = true;
  }
  // The clauses of one kind that apply right now. Bonuses from one style add
  // up; between styles only the biggest counts for an attack (styles.md, same
  // bonus, best one); Discipline, Art and relic bonuses add to it. What protects
  // you from different styles adds up.
  var BEST_ONE = { edge: 1, hit: 1, dmg: 1, boon: 1, pierce: 1 };
  var AURA = { def: 1, armor: 1, hit: 1, edge: 1, high: 1, curseIn: 1, nohaz: 1, haloUp: 1 };
  function gAuras(u, x) {
    var out = [];
    if (!AURA[x] || u.side !== "pc") return out;
    G.units.forEach(function (a) {
      if (a === u || a.side !== u.side || !alive(a) || !a.gp) return;
      a.gp.forEach(function (c) {
        if (c.x !== "aura" || c.what !== x || band(a, u) > c.r) return;
        var own = (c.if || []).filter(function (k) { return /^((form|own):|mounted$)/.test(k); });
        if (!own.every(function (k) { return gcond(k, a, null, {}); })) return;
        if ((c.if || []).indexOf("oathOf") >= 0 && a.oath !== u.id) return; // only the ally you swore to
        // a "lesson" is one the ability's owner knows, whoever it's helping
        var rest = (c.if || []).filter(function (k) { return !/^((form|own):|mounted$)/.test(k) && k !== "oathOf"; }).map(function (k) { return k === "lesson" ? "lessonOf:" + a.id + "|0" : k === "lesson:2" ? "lessonOf:" + a.id + "|2" : k; });
        out.push(Object.assign({}, c, { x: x, if: rest.length ? rest : undefined, src: c.src + " (" + a.name + ")" }));
      });
    });
    return out;
  }
  function gmatch(u, x, kind, t, ctx) {
    if (!u || !u.gp) return [];
    var list = u.gp.length ? u.gp : [];
    if (AURA[x]) list = list.concat(gAuras(u, x));
    if (ctx && ctx.kind === "strike" && DRAWN[x]) list = list.concat(drawnGives(u, x, t, ctx));
    if (!list.length) return [];
    var sung = {}; // the same song from two troubadours helps you once
    return list.filter(function (c) {
      if (c.x !== x || c.song && sung[c.song]) return false;
      if (c.on && kind && c.on !== "attack" && c.on !== kind) return false;
      if (c.only && c.only !== ctx.label) return false;
      if (c.tag && ![].concat(c.tag).some(function (g) { return (u.atags || []).indexOf(g) >= 0; })) return false;
      if (c.if && !c.if.every(function (k) { return gcond(k, u, t, ctx); })) return false;
      if (c.song) sung[c.song] = 1;
      return onceFree(u, c);
    });
  }
  function gsum(u, x, kind, t, ctx) {
    var cs = gmatch(u, x, kind, t, ctx || {});
    if (!cs.length) return { n: 0, why: [] };
    var by = {}, why = [];
    cs.forEach(function (c) {
      var n = gv(c.n, u);
      if (c.max !== undefined) n = Math.min(n, gv(c.max, u));
      if (!n) return;
      var k = (c.g === "s" && n > 0 && BEST_ONE[x] ? "s:" : "o:") + c.tr; // a cost counts whichever style is best
      by[k] = by[k] || { n: 0, names: [], cs: [] };
      by[k].n += n; by[k].names.push(c.src); by[k].cs.push(c);
    });
    var style = null, total = 0;
    Object.keys(by).forEach(function (k) {
      if (k.indexOf("s:") === 0) { if (!style || by[k].n > style.n) style = by[k]; }
      else { total += by[k].n; why = why.concat(by[k].names); by[k].cs.forEach(function (c) { if (ctx && !ctx.preview) onceUse(u, c, t); }); }
    });
    if (style) { total += style.n; why = why.concat(style.names); style.cs.forEach(function (c) { if (ctx && !ctx.preview) onceUse(u, c, t); }); }
    return { n: total, why: why.filter(function (n, i, all) { return all.indexOf(n) === i; }) };
  }
  // Sword Hand: out of breath from round 4 (5 with Terrible Sight), unless you dropped a foe this round or last
  function winded(u) {
    return G.round >= (u.has && u.has["Terrible Sight"] ? 5 : 4) && !(u.dropR >= G.round - 1) && !(u.facts && u.facts.monks) && gtag(u, "wind");
  }
  function gflag(u, x, t, ctx) { return x === "freeWithdraw" && formUp(u) > 0 || gmatch(u, x, null, t, ctx || {}).length > 0; }
  // a switch an ability turns on, looked up by name (hooks/ability_fx.py, "tag")
  function gtag(u, k) { return !!(u && u.gp && u.gp.length) && gmatch(u, "tag", null, null, {}).some(function (c) { return c.k === k; }); }
  // the record itself, for a tag that works only so often
  function gtagRec(u, k) { return u && u.gp && u.gp.length ? gmatch(u, "tag", null, null, {}).filter(function (c) { return c.k === k; })[0] : undefined; }
  function gimmune(u, s, by) {
    if (u.last25 && eyeForm(u) && bad(s)) return true;
    if ((s === "Dazed" || s === "Pacified" || s === "push") && skinHard(u) && byId(u.lent.by).has["Cut From One Stone"]) return true;
    if (gmatch(u, "immune", null, by || null, {}).some(function (c) { return c.aura === undefined && c.st.indexOf(s) >= 0; })) return true;
    // "Allies at Close to you can't be knocked Prone"
    return u.side === "pc" && G.units.some(function (a) {
      return a !== u && a.side === u.side && alive(a) && a.gp && a.gp.some(function (c) {
        return c.x === "immune" && c.aura !== undefined && band(a, u) <= c.aura && c.st.indexOf(s) >= 0 && (!c.if || c.if.every(function (k) { return gcond(k, a, null, {}); }));
      });
    });
  }

  // something happened to u (an event the rules text names): run what follows
  function gtrig(u, ev, other, ctx) {
    if (!u || !u.gp || !alive(u) && ev !== "allyDown") return;
    gmatch(u, "trig", null, other, ctx || {}).forEach(function (c) {
      if (c.on !== ev || ctx && ctx.only && c.what !== ctx.only) return;
      if (c.miles) { // Walk It Off: only when there's something to walk off
        if ((u.miles || 0) < c.miles || !Object.keys(u.st).some(bad)) return;
        spendMiles(u, c.miles);
      }
      onceUse(u, c);
      var n = c.n === "halfDealt" ? Math.floor((ctx && ctx.dealt || 0) / 2) : gv(c.n, u), why = " (" + esc(c.src) + ")";
      switch (c.what) {
        case "flame": addFlame(u, n); log("pc", nm(u) + " gains " + n + " Flame" + why + "."); break;
        case "halo": addHalo(u, n); log("pc", nm(u) + " gains " + n + " Halo" + why + "."); break;
        case "vig": if (!n) break; u.vig = Math.max(u.vig, Math.min(u.vigmax || n, u.vig + n)); log("pc", nm(u) + " gains " + n + " vigor" + why + "."); break;
        case "hp":
          if (n >= u.maxHP && ev === "drop") n = Math.max(gv("2T", u), u.maxHP - u.HP);
          var over = u.HP + n - u.maxHP;
          u.HP = Math.min(u.maxHP, u.HP + n); if (n > over) log("pc", nm(u) + " regains " + (n - Math.max(0, over)) + " HP" + why + ".");
          if (over > 0 && ev === "drop" && gtag(u, "hoard") && u.vig < (u.vigmax || 0)) { u.vig = Math.min(u.vigmax, u.vig + over); log("pc", nm(u) + " keeps the rest as vigor (Soul Hoard)."); }
          break;
        case "extraAct": if (G.turn && G.turn.u === u) { T().acts++; if (gtag(u, "extraStrike")) T().struck = false; log("pc", nm(u) + " gets an extra action" + (gtag(u, "extraStrike") ? ", which can be a second Strike" : "") + why + "."); } break;
        case "nameFoe":
          var nf = enemies(u).sort(function (a, b) { return (b.kind === "Legend" ? 1 : 0) - (a.kind === "Legend" ? 1 : 0) || b.T - a.T || (b.HP || 0) - (a.HP || 0); })[0];
          if (nf && gtag(u, "lessons")) learnLesson(u, nf, 0, c.src); break;
        case "song":
          var hs = sideOf(u.side).filter(function (x) { return x !== u && !x.crew && band(x, u) <= c.r && hears(x, c.src); });
          hs.forEach(function (x) { addFlame(x, n); });
          if (hs.length) log("pc", hs.map(nm).join(", ") + " gain " + n + " Flame" + why + "."); break;
        case "drain": if (other && alive(other)) { if (c.gain) addFlame(u, Math.min(n, other.F)); other.F = Math.max(0, other.F - n); log("pc", nm(other) + " loses " + n + " Flame" + why + "."); } break;
        case "hurtSrc": if (other && alive(other)) { log("pc", nm(other) + " is hurt" + why + "."); damage(other, n, u); } break;
        case "stSrc": if (other && alive(other)) c.n.forEach && c.n.forEach(function (s) { setStatus(other, s, 1, u); }); break;
        case "guardSrc": if (other && alive(other)) { other.pressHits += n; log("pc", nm(other) + "'s Guard drops by " + n + why + "."); } break;
        case "clear": var bs = Object.keys(u.st).filter(bad).sort(function (a, b) { return (c.miles && /Stunned|Dazed/.test(b) ? 1 : 0) - (c.miles && /Stunned|Dazed/.test(a) ? 1 : 0); })[0]; if (bs) { clearStatus(u, bs); log("pc", nm(u) + " shakes off " + bs + why + "."); } break;
        case "allyFlame": var al = allies(u).filter(function (x) { return !x.crew && band(x, u) <= (c.r || 0); }).sort(function (a, b) { return a.F - b.F; })[0]; if (al) { addFlame(al, n); log("pc", nm(al) + " gains " + n + " Flame from " + nm(u) + why + "."); } break;
        case "keep": addFlame(u, Math.min(n, ctx && ctx.wager || 0)); break;
        case "keepHalf": if (ctx && ctx.lost) { addFlame(u, Math.floor(ctx.lost / 2)); log("pc", nm(u) + " keeps half the Flame" + why + "."); } break;
        case "keepAll": if (ctx && ctx.lost) { addFlame(u, ctx.lost); log("pc", nm(u) + " keeps the Flame" + why + "."); } break;
        case "burnClose": foesAtClose(u).forEach(function (f) { log("pc", nm(f) + " is caught" + why + "."); damage(f, n, u); }); break;
        case "nextStrikeDamage": case "nextStrikeEdge": u.nextEdge += n; log("pc", nm(u) + "'s next Strike gets +" + n + why + "."); break;
        case "move": if (G.turn && G.turn.u === u) T().extraMove = (T().extraMove || 0) + n; else { var mf = other || nearestFoe(u); if (mf) moveAway(u, mf, n, true); } break;
        case "nextVs": if (other) { u.gnext = { id: other.id, n: n, why: c.src }; log("pc", nm(u) + "'s next Strike against " + nm(other) + " gets +" + n + " damage" + why + "."); } break;
        case "curseSrc": if (other && alive(other)) { other.nextCurse = (other.nextCurse || 0) + 1; log("pc", nm(other) + " takes a curse on its next attack" + why + "."); } break;
        case "curseFoes": enemies(u).forEach(function (f) { f.nextCurse = (f.nextCurse || 0) + 1; }); log("pc", "Every foe takes a curse on its next attack" + why + "."); break;
        case "hurtNear": if (other) { var hn = enemies(u).filter(function (f) { return f !== other && band(f, other) === 0; }).sort(function (a, b) { return gLeft(a) - gLeft(b); })[0]; if (hn) { log("pc", "It goes on into " + nm(hn) + why + "."); damage(hn, n, u); } } break;
        case "passVertigo": if (other && other.vertigo) { var pv = enemies(u).filter(function (f) { return f !== other && band(f, other) <= 1; }).sort(function (a, b) { return (a.vertigo || 0) - (b.vertigo || 0) || band(a, u) - band(b, u); })[0]; if (pv) giveVertigo(u, pv, other.vertigo, c.src); } break;
        case "drainNear": if (other) enemies(u).filter(function (f) { return f !== other && band(f, other) === 0; }).forEach(function (f) { var dn = Math.min(f.F, n); f.F -= dn; log("pc", nm(f) + " loses " + dn + " Flame" + why + "."); }); break;
        case "teamFlame": sideOf(u.side).filter(function (x) { return !x.crew && band(x, u) === 0; }).forEach(function (x) { addFlame(x, n); }); log("pc", nm(u) + " and the allies at Close gain " + n + " Flame" + why + "."); break;
        case "hatredAll": enemies(u).forEach(function (f) { f.hated = u.id; setStatus(f, "Hatred", 99, u); }); log("pc", "Every foe gains Hatred of " + nm(u) + why + "."); break;
        case "conceal": u.st.Concealed = { left: 99 }; log("pc", nm(u) + " is Concealed" + why + "."); break;
        case "markFoe": markFoe(u, why); break;
        case "clearSt": (c.st || []).forEach(function (s) { if (S(u, s)) { clearStatus(u, s); log("pc", nm(u) + " is no longer " + s + why + "."); } }); break;
        case "theirFlame": if (other) { addFlame(other, n); log("pc", nm(u) + " gives " + nm(other) + " " + n + " Flame" + why + "."); } break;
        case "nextBoon": u.nextBoon = (u.nextBoon || 0) + n; u.nextBoonWhy = c.src; break;
        // Answering Blade: one foe at Short or closer, the one you're aiming at if it's there;
        // with Blades in Orbit, every foe at Close instead if there is one
        case "orbit":
          var near = gtag(u, "orbitMany") ? foesAtClose(u) : [];
          if (near.length) { near.forEach(function (f) { orbit(u, f, n, why); }); break; }
          var os = enemies(u).filter(function (f) { return band(f, u) <= 1; }).sort(function (a, b) { return (b === aimOf(u) ? 1 : 0) - (a === aimOf(u) ? 1 : 0) || gLeft(a) - gLeft(b); })[0];
          if (os) orbit(u, os, n, why); break;
        case "wise":
          u.wise = enemies(u).slice().sort(function (a, b) { return a.T - b.T || (a.kind === "mob" ? 0 : a.maxHP) - (b.kind === "mob" ? 0 : b.maxHP); }).slice(0, gtag(u, "wiseTwo") ? 2 : 1).map(function (f) { return f.id; });
          if (u.wise.length) log("pc", nm(u) + " sees who is weakest" + why + ": " + u.wise.map(function (id) { var f = byId(id); return nm(f) + " (Guard " + guardOf(f, u) + ", Armor " + armorOf(f) + ")"; }).join(" and ") + ".");
          break;
        case "readFoe":
          if (u.readId && alive(byId(u.readId))) break;
          var rf = enemies(u).sort(function (a, b) { return b.T - a.T || (b.HP || 0) - (a.HP || 0); })[0];
          if (rf) { u.readId = rf.id; log("pc", nm(u) + " reads " + nm(rf) + "'s heart" + why + "."); } break;
        case "def": u.tempDef = (u.tempDef || 0) + n; log("pc", nm(u) + " gets +" + n + " Defense until their next turn" + why + "."); break;
        case "freeRush": if (G.turn && G.turn.u === u && enemies(u).length) { T().freeRush = true; log("pc", nm(u) + " can Rush another foe for free" + why + "."); } break;
        case "store": breathIn(u, n, why); break;
        case "sate": sated(u, why); break;
        case "hide": mendHide(u, n, why); break;
        case "bite":
          if (!other) break;
          other.bitten = u.id;
          if (!alive(other)) break;
          other.F = Math.max(0, other.F - n); log("pc", nm(other) + " is <b>Bitten</b> until the end of the fight, and loses " + n + " Flame" + why + ".");
          if (gtag(u, "fever")) setStatus(other, "Poisoned", 99, u);
          break;
        case "starve": u.thirst = Math.max(u.thirst || 0, n); log("pc", nm(u) + "'s weapon starts the fight at Hunger " + u.thirst + why + "."); break;
        case "hunger":
          var fed = gtag(u, "bellyFire"); addFlame(u, fed ? 2 : 1);
          log("pc", nm(u) + " fights hungry: +" + (fed ? "2 Flame (Fire in the Belly)" : "1 Flame, −1 HP" + why) + ".");
          if (!fed && u.HP > 1) damage(u, 1, null, { past: true }); break;
        case "drift": addDrift(u, n, c.src); break;
        case "perch":
          if (featU(u, "high")) break;
          var pz = ZS().filter(function (z) { return feat(z.i, 0, "high") && !feat(z.i, 0, "hazard", u); }).sort(function (a, b) { return dist(a.i, u.pos) - dist(b.i, u.pos); })[0];
          if (pz) { setCell(u, pz.i); log("pc", nm(u) + " is already up at " + esc(pz.name) + why + "."); } break;
        case "bell": enemies(u).filter(function (f) { return (S(f, "Concealed") || f.def && f.def.concealed) && sideOf(u.side).some(function (p) { return !p.crew && band(p, f) <= 2; }); }).forEach(function (f) { delete f.st.Concealed; f.once.firstStrike = true; f.wasSeen = true; log("pc", "The bells give " + nm(f) + " away" + why + "."); }); break;
        case "unhide": if (other && alive(other)) showUp(other, why); break;
        // once a session, the GM's Doom, spent at once: 2 Flame for the biggest foe (foes.md, Doom)
        case "doom":
          if (kiSeen(u.key)) break;
          (UI.setup.seen = UI.setup.seen || {})[u.key] = 1; saveSetup();
          var df = enemies(u).sort(function (a, b) { return (b.kind === "Legend" ? 1 : 0) - (a.kind === "Legend" ? 1 : 0) || (b.kind === "mob" ? 0 : 1) - (a.kind === "mob" ? 0 : 1) || b.T - a.T || (b.HP || 0) - (a.HP || 0); })[0];
          if (df) { addFlame(df, 2 * n); log("foe", "Ki Rata has been seen: the GM gains " + n + " Doom and spends it. " + nm(df) + " gains " + 2 * n + " Flame" + why + "."); } break;
      }
      if (c.plus) { addFlame(u, c.plus); log("pc", nm(u) + " gains " + c.plus + " Flame" + why + "."); }
    });
  }

  // no hiding: Concealed ends, and an invisible foe can be seen until the end of the next round
  function showUp(f, why) {
    if (!S(f, "Concealed") && !(f.def && f.def.invisible && !(f.lit >= G.round))) return;
    delete f.st.Concealed; if (f.def && f.def.invisible) f.lit = G.round + 1;
    f.wasSeen = true; log("pc", nm(f) + " can be seen" + why + ".");
  }

  // the attack an active ability makes, with the riders its upgrades add
  function gatk(u, name, t) {
    var s = afx(name), at = Object.assign({}, (s && s.atk) || {});
    if (at.like) { at = Object.assign({}, gatk(u, at.like, t), at); }
    if (at.res) { if (knows(u, name)) Object.assign(at, at.res); delete at.res; }
    ((u.riders && u.riders[name]) || []).forEach(function (r) {
      // some only work on the right target ("against a Weakened foe")
      if (r.if && !(t && r.if.every(function (k) { return gcond(k, u, t, gctx(u, t, at.kind, { preview: true })); }))) return;
      Object.assign(at, r.set || {});
      Object.keys(r).forEach(function (k) {
        if (k === "x" || k === "to" || k === "if" || k === "set") return;
        if (k === "st") at.st = (at.st || []).filter(function (x) { return r.st.indexOf(x) < 0; }).concat(r.st);
        else if (typeof r[k] === "number" && typeof at[k] === "number" && k !== "reach") at[k] += r[k];
        else at[k] = r[k];
      });
    });
    if (at.asTier1 && t) at.guardMinus = (at.guardMinus || 0) + Math.max(0, t.T - 1);
    at.gname = name;
    if (name === "Twenty Five Cuts" && clarityOf(u) >= 3 && gtagRec(u, "eyePerfect")) { at.auto = 1; delete at.if; }
    if (at.kind === "gambit" && s.palm !== undefined) palmAtk(u, t, at, s.palm);
    return at;
  }
  // what an action does (its fx records), with what its upgrades change or add
  function gfx(u, name) {
    var s = afx(name), base = ((s && s.fx) || []).filter(function (x) { return resFits(u, x, name); }), fr = u.friders && u.friders[name];
    if (!fr) return base;
    var out = base.map(function (x) { return Object.assign({}, x); });
    fr.forEach(function (r) {
      if (r.on) out.forEach(function (x) {
        var on = r.on.split(":");
        if (x.x !== on[0] || on[1] && x.what !== on[1]) return;
        Object.assign(x, r.set || {});
        if (r.st) x.st = (x.st || []).concat(r.st);
        if (r.also) x.also = r.also;
      });
    });
    fr.forEach(function (r) {
      (r.add || []).forEach(function (x) {
        var g = base.length && out.filter(function (y) { return y.x === "give"; })[0];
        out.push(Object.assign({}, x, x.r === "same" ? { r: g ? g.r : 0 } : {}));
      });
    });
    return out;
  }
  // Take Flight: once a fight, the action it upgrades costs nothing
  function gFreeAct(u, name) {
    var s = afx(name);
    if (/Free/.test((s && s.slot) || "")) return true;
    return ((u.friders && u.friders[name]) || []).some(function (r) { return r.freeOnce && !u.gonce["free:" + name] || r.freeRound && !u.roundFlags["free:" + name]; });
  }
  function gUses(u, name) { var at = gatk(u, name); return at.uses || 1; }
  function gOnceWhy(u, name) {
    var s = afx(name); if (!s || !s.once) return "";
    if (s.once === "fight" || s.once === "story") return (u.gonce["a:" + name] || 0) >= gUses(u, name) ? "once a " + s.once : "";
    if (s.once === "round") return u.roundFlags["a:" + name] ? "once a round" : "";
    return T().used[name] ? "once a turn" : "";
  }
  function gOnceUse(u, name) {
    var s = afx(name); if (!s || !s.once) return;
    if (s.once === "fight" || s.once === "story") u.gonce["a:" + name] = (u.gonce["a:" + name] || 0) + 1;
    else if (s.once === "round") u.roundFlags["a:" + name] = true;
    T().used[name] = true;
  }
  function gReach(u, at) {
    if (at.tp !== undefined) return at.tp;
    var r = reachOf(u, at.kind === "press" ? "press" : "strike");
    if (at.kind === "rush") return at.bands || 1;
    if (at.reach !== undefined) r = Math.max(r, at.reach);
    if ((afx(at.gname) || {}).word) r = Math.max(r, wordReach(u));
    if (at.close) r = 0;
    return r;
  }
  // Ringing Voice: how far a Word carries (0 without it)
  function wordReach(u) { return u.gp && u.gp.length ? gmatch(u, "wordReach", null, null, {}).reduce(function (n, c) { return Math.max(n, c.n); }, 0) : 0; }
  // how far an effect aimed at a foe or a band reaches (Will: the farther reach the die buys)
  function fxReach(u, name, r) { return (afx(name) || {}).word ? Math.max(r, wordReach(u)) : r; }
  var GAMBITS = { Feint: 1, Shove: 1, "Smashing Sweep": 1, Disarm: 1, Hook: 1, Pull: 1 };
  function isGambit(n) { return !!GAMBITS[n] || (afx(n) || {}).t === "G"; }
  // a common gambit's cost, for this character against this foe
  function gambitCost(u, name, t) { var c = { Shove: u.smashing ? 2 : 3, "Smashing Sweep": 4, Disarm: 3, Hook: 3, Pull: 2 }[name]; if (t && (name === "Shove" || name === "Smashing Sweep")) c += ffx(t).shoveCost || 0; return u.gp && u.gp.length ? gCost(u, name, t, c) : c; }
  // what an ability costs this character, with what makes it cheaper
  function gCost(u, name, t, base) {
    var s = afx(name) || {}, c = base === undefined ? s.c || 0 : base;
    gmatch(u, "cost", null, t, {}).forEach(function (r) {
      if (r.to !== name && !(r.to === s.col && s.verb) && !(r.to === "gambits" && isGambit(name))) return;
      if (r.set !== undefined) c = Math.min(c, r.set); else if (c) c = Math.max(r.min || 0, c - r.less);
    });
    if (name === "Lend the Skin" && u.has["One Stone"]) c = 0; // its keystone
    if (s.palm === 2 && c) c = gtag(u, "noGoing") && !u.gonce.noGoing ? 0 : palmKey(u, "Stop the Heart") ? c - 1 : c;
    if (name === "Feint" && t && t.gp && t.gp.length) c = Math.max(1, c - gsum(t, "feintLess", null, u, { preview: true }).n);
    // Flame paid for in blood is for a Strike: a gambit has to find its own
    if (isGambit(name) && G.turn && G.turn.u === u && G.turn.bloodF && !gtag(u, "bloodAny")) c += G.turn.bloodF;
    return Math.max(0, c);
  }
  // the discount it used, if it only works once
  function gCostUse(u, name, t) {
    var s = afx(name) || {};
    gmatch(u, "cost", null, t, {}).forEach(function (r) { if (r.once && (r.to === name || r.to === s.col && s.verb)) onceUse(u, r); });
  }
  // a requirement on the target ("against a Poisoned foe"): a condition the
  // target must meet, not a bonus
  function gNeedWhy(u, t, at) {
    if (!at.if || !t) return "";
    var ctx = gctx(u, t, at.kind, {}); ctx.need = true;
    var bad1 = at.if.filter(function (k) { return !gcond(k, u, t, ctx); })[0];
    if (!bad1) return "";
    var k = bad1.split(":");
    return k[0] === "drift" ? (u.solid ? "you're solid until your next turn" : "needs " + k[1] + " Drift") : k[0] === "tOwes" ? "only against a foe who owes you Debt" : k[0] === "tAtkAlly" ? "only against a foe that has attacked an ally this round" : k[0] === "tSt" ? "only against a " + k[1].split("|").join(" or ") + " foe" : k[0] === "tBloodied" ? "only against a bloodied foe" : k[0] === "tGuilty" ? "only against a Guilty foe" : k[0] === "bloodied" ? "only while you're bloodied" : k[0] === "drawn" ? "draw first" : k[0] === "tMarked" ? "only against your Marked foe" : k[0] === "did" ? "only after " + k[1] + " this turn" : k[0] === "unseen" ? "only against a foe that can't see you" : k[0] === "tQuarry" ? "only on your Quarry" : k[0] === "takeable" ? "it has too much HP left (" + u.T * (t.guilty ? 3 : 2) + " at most)" : k[0] === "hitMe" ? "only against a foe that has hit you" : "not right now";
  }
  // what a strike-like generic ability adds to a Strike
  function gStrikeOpts(u, name, at, o) {
    var x = { label: name, art: !!at.art, gen: name };
    if (at.edge) x.edge = at.edge === "W" ? (o.spendWill ? spendWill(u) : 0) : gv(at.edge, u);
    if (at.willDecl) { if (o.spendWill) { spendWill(u); x.declared = true; x.softMiss = name; } }
    else if (at.dmgWill || at.art && o.spendWill && !x.edge && !at.term) x.will = spendWill(u);
    if (at.edgeFrom) { var ef = (at.edgeFrom === "Guard" ? u.guard : u.halo || 0) - u.edge; x.edge = (x.edge || 0) + (at.edgeMax ? Math.max(0, ef) : ef); }
    if (at.dmg) x.dmg = gv(at.dmg, u);
    if (at.flat) x.flat = gv(at.flat, u);
    if (at.fist) { x.breath2 = 1; if (o.t && o.t.guilty) x.ignoreArmor = true; }
    if (at.boons) x.boons = at.boons;
    if (at.hit) x.hit = at.hit;
    if (at.pierce === "all") x.ignoreArmor = true; else if (at.pierce) x.pierce = at.pierce;
    if (at.ignGuard) { x.ignoreGuard = true; x.ignoreScale = true; }
    if (at.ignScale) x.ignoreScale = true;
    if (at.ignCover) x.ignCover = true;
    if (at.mult) x.mult = at.mult;
    if (at.wagerMult) x.wagerMult = at.wagerMult;
    if (at.adv) x.adv = true;
    if (at.auto) x.auto = true;
    if (at.noClash) x.noClash = true;
    if (at.noInt) x.noReact = true;
    if (at.declared) x.declared = true;
    if (at.bothDmg) x.bothDmg = at.bothDmg;
    if (at.noReturn) x.noReturn = true;
    if (at.weight) x.crash = true; // Avalanche
    if (at.steal) x.steal = gv(at.steal, u);
    if (at.sunder) x.sunder = at.sunder;
    x.gname = name;
    if (at.missHalf) x.missHalf = true;
    if (at.seeHidden) x.seeHidden = true;
    if (at.stay) x.stay = true;
    if (at.dmgHits && o.t) x.dmg = (x.dmg || 0) + Math.min(at.dmgHits * hitsOn(o.t, u), 2 * u.T);
    if (at.declIf && o.t && at.declIf.every(function (k) { return gcond(k, u, o.t, {}); })) { x.declared = true; x.softMiss = name; }
    if (at.boonIf && o.t && at.boonIf.every(function (k) { return gcond(k, u, o.t, {}); })) x.boons = (x.boons || 0) + 1;
    if (at.choice || at.devilSt || at.disarm || at.curseNext || at.loseInt || at.fear || at.haloDrain || at.term || at.knot || at.hexIn || at.dispelAll || at.allyBoon || at.allyFlame || at.drain || at.sunderAll) x.gHit = Object.assign({ label: name }, at);
    if (at.st || at.push || at.hatred || at.critSt || at.proneClose || at.dispel || at.unbind || at.breakFeat || at.untilAct || at.curseVs || at.pressCurse || at.crash) x.gHit = Object.assign({ label: name }, at);
    return x;
  }
  // a hit from a generic ability: statuses, pushes, Flame
  async function gApply(u, t, at, crit) {
    if (!alive(t)) return;
    if (at.pullIn && band(u, t) > 0 && !gpushImmune(t, u)) { var pi = t.pos; setCell(t, u.pos); log("pc", nm(t) + " is dragged to Close."); zoneEnter(t, pi, u.pos); if (!alive(t)) return; }
    if (at.drink) { t.drinkBy = u.id; t.drinkRd = G.round; log("pc", nm(u) + "'s Strikes against " + nm(t) + " give back vigor until the end of the round (Taste the Wound)."); }
    if (at.label) (t.by = t.by || {})[u.id + "|" + at.label] = 1; // for abilities that build on this one
    var sts = at.st || [];
    // Bottle to the Head, mastered: the first hit on each foe Stuns it, later ones only Daze
    if (at.stOnce && !(u.stOnce || {})[t.id]) { u.stOnce = u.stOnce || {}; u.stOnce[t.id] = 1; sts = [at.stOnce]; }
    // Turn to Salt, mastered: Stunned as well, once a fight for each foe
    if (at.stAlso && !(u.stAlso || {})[at.label + t.id]) { u.stAlso = u.stAlso || {}; u.stAlso[at.label + t.id] = 1; sts = sts.concat([at.stAlso]); }
    sts.forEach(function (s) {
      if (at.palm !== undefined) { palmGive(u, t, s, at.palm, at.stTurns); return; }
      setStatus(t, s, at.untilAct ? 99 : at.stTurns || 1, u);
      if (at.shake && t.kind === "Legend" && t.st[s]) { t.st[s].shake = u.id; t.st[s].rd = G.round; }
      if (at.untilAct && t.st[s]) t.st[s].act = u.id + "|" + at.label;
    });
    if (at.take) { log("pc", nm(u) + " takes " + nm(t) + " alive: out of the fight, and beaten (Taken Alive)."); defeat(t, u); return; }
    if (at.devilSt && gcond("devil", u, t, {})) { at.devilSt.forEach(function (s) { setStatus(t, s, 1, u); }); log("info", nm(t) + " is a devil: " + at.devilSt.join(" and ") + " too."); }
    if (at.knot) setStatus(t, "Knotted", 1, u);
    if (at.disarm) disarm(t, u);
    if (at.loseInt) { t.intReady = false; log("pc", nm(t) + " loses its interrupt until its next turn."); }
    if (at.fear) { t.fear = (t.fear || []).concat([u.id]); log("pc", nm(t) + " is too afraid to come closer to " + nm(u) + " until the end of its next turn."); }
    if (at.curseNext && (!at.curseIf || at.curseIf.every(function (k) { return gcond(k, u, t, {}); }))) { t.nextCurse = (t.nextCurse || 0) + 1; log("pc", nm(t) + " takes a curse on its next attack."); }
    if (at.haloDrain && t.halo) { var hl = Math.min(t.halo, gv(at.haloDrain, u)); t.halo -= hl; if (hl) log("pc", nm(t) + " loses " + hl + " Halo."); }
    if (at.hexIn) gHexPut(u, t, { fx: at.hexIn, till: at.hexTill || "next" }, at.label || "");
    if (at.allyBoon) gHexPut(u, t, { fx: [{ x: "boonIn", n: at.allyBoon, uses: 1, if: ["!@me"] }], till: "fight" }, at.label || "");
    if (at.sunderAll) { t.sunder = (t.sunder || 0) + 9; log("pc", nm(t) + "'s Armor is 0 for the rest of the fight."); }
    if (at.term) await setTerm(u, t, { till: "turn", dmg: gv("T", u) + spendWill(u) }, at.label || "");
    if (at.bend) await bendMind(u, t, at.bend);
    if (at.allyFlame) { var fa = await pickAlly(u, at.label || "Flame", 9, "Who gains the Flame?"); if (fa) { var fn = gv(at.allyFlame, u); addFlame(fa, fn); log("pc", nm(fa) + " gains " + fn + " Flame."); } }
    if (at.choice && at.dealt > 0) {
      if (t.kind === "mob" || at.dealt < (t.HP + t.vig) / 3) { log("pc", nm(t) + " would rather bleed again than be Exposed."); damage(t, at.dealt, u); }
      else { setStatus(t, "Exposed", 1, u); log("pc", nm(t) + " drops its guard rather than take that again: Exposed."); }
      if (!alive(t)) return;
    }
    if (at.pressCurse) { t.pressCurse = at.label || "shaken"; log("pc", nm(t) + "'s next Press takes a curse."); }
    if (at.curseVs) { t.curseVs = { id: u.id, why: at.label || "shaken" }; log("pc", nm(t) + "'s next attack against " + nm(u) + " takes a curse."); }
    if (at.noLeave) { t.leash = u.id; log("pc", nm(t) + " can't move away from " + nm(u) + "."); }
    if (at.nearSt) { var ns = enemies(u).filter(function (f) { return f !== t && band(f, t) === 0; })[0]; if (ns) { at.nearSt.forEach(function (s) { setStatus(ns, s, 1, u); }); log("pc", nm(ns) + " is caught too: " + at.nearSt.join(" and ") + "."); } }
    if (crit && at.critSt) at.critSt.forEach(function (s) { setStatus(t, s, 1, u); });
    if (at.proneClose && band(u, t) === 0) setStatus(t, "Prone", 1, u);
    if ((at.st || []).length) log("info", nm(t) + " is " + at.st.filter(function (s) { return S(t, s); }).join(" and ") + ".");
    if (at.hatred) { t.hated = u.id; setStatus(t, "Hatred", 1, u); log("info", nm(t) + " gains Hatred of " + nm(u) + "."); }
    if (at.drain) { var dn = Math.min(t.F, at.drain); t.F -= dn; log("info", nm(t) + " loses " + dn + " Flame."); }
    if (at.gain) { addFlame(u, at.gain); log("pc", nm(u) + " gains " + at.gain + " Flame."); }
    if (at.noHeal) { t.noHeal = true; log("pc", nm(t) + " can't regain HP or vigor for the rest of the fight (Seal the Spring)."); }
    if (at.stopHeart) palmStop(u, t, gv(at.dmg, u));
    else if (at.dmg && at.kind === "gambit") damage(t, gv(at.dmg, u), u);
    if (at.label === "Silent Rebuke" && gtag(u, "eyeShow") && clarityOf(u) && !readManual(t)) { log("pc", nm(t) + " sees what " + nm(u) + " sees (Make Them Look)."); damage(t, 2 * clarityOf(u), u); if (!alive(t)) return; }
    if (at.ram) u.speed = 0;
    if (at.sleep) palmSleep(u, t, at.label);
    if (at.palm !== undefined) palmPoints(u, t);
    if (at.noInt) { t.intReady = false; log("info", nm(t) + " loses its interrupt."); }
    if (at.last) slowDown(t);
    if (at.noFlame) { t.noFlameBy = u.id; log("info", nm(t) + " can't gain Flame until " + nm(u) + "'s next turn."); }
    if (at.guiltySt && t.guilty) at.guiltySt.forEach(function (s) { setStatus(t, s, 1, u); });
    if (at.vert) giveVertigo(u, t, at.vert, at.label);
    if (at.vertClear) { t.vertigo = 0; log("info", nm(t) + "'s Vertigo falls to 0."); }
    if (at.unconceal && S(t, "Concealed")) { delete t.st.Concealed; log("info", nm(t) + " is no longer Concealed."); }
    if (at.strip) { t.stripBy = u.id; log("info", nm(t) + "'s Armor is 0 until " + nm(u) + "'s next turn."); }
    if (at.hatredAlly) {
      var ha = allies(u).filter(function (x) { return !x.crew && alive(x); }).sort(function (a, b) { return (b.HP + b.vig + b.armor * 4) - (a.HP + a.vig + a.armor * 4); })[0];
      if (ha) { t.hated = ha.id; setStatus(t, "Hatred", 1, u); log("info", nm(t) + " gains Hatred of " + nm(ha) + "."); }
    }
    if (at.banish && alive(t) && bloodied(t) && (t.origin === "Devil" || t.origin === "Angel" || (t.def && (t.def.devil || t.def.angel)))) { log("pc", nm(t) + " is banished from the scene."); defeat(t, u); }
    if (at.dispel || at.unbind) dispel(u, t, !!at.unbind, !!at.dispelAll);
    if (at.breakFeat && alive(t)) breakFeat(u, t, ["cover", "high", "difficult", "hazard"], at.label || "the blow");
    if (at.slay && t.T <= u.T - at.slay) { log("pc", nm(t) + " is struck down outright."); defeat(t, u); }
    if (at.push && alive(t) && !gpushImmune(t)) {
      var at0 = t.pos;
      await gPush(t, u, at.push);
      // shoved into a hazard or another foe, both are hurt (Cart Over the Cliff, Man Into Men)
      if (at.crash && t.pos !== at0) {
        var into = at.crashHaz ? null : G.units.filter(function (x) { return x !== t && x.side === t.side && alive(x) && x.pos === t.pos; })[0];
        if (into || (!at.crashFoe && featU(t, "hazard", t))) {
          var cn = gv(at.crash, u); log("dmg", nm(t) + " crashes into " + (into ? nm(into) : "the hazard") + ".");
          if (alive(t)) damage(t, cn, u);
          if (into) damage(into, cn, u);
        }
      }
      var hz2 = at.hazx2 && alive(t) && featU(t, "hazard", t);
      if (hz2) { log("dmg", nm(t) + " lands hard in the " + esc(hz2.name.toLowerCase()) + ": double damage."); damage(t, Math.max(2, hz2.dmg || 2), u); }
    }
    if (at.move) T().extraMove = (T().extraMove || 0) + at.move;
  }
  // ---- Medicine Palm (styles.md): the doctors' oath, and foes put to sleep.
  // u.oath is "kept", "broken" (until a long rest) or "out" (renounced for good)
  var OATHLESS = "the oath is broken: no healing until a long rest",
    OATHS = { kept: "Keeps the doctors' oath", broken: "Broke the doctors' oath: can't heal until a long rest", out: "Renounced the doctors' oath: heals half" };
  // a keystone adds to the Form, so it counts only while you're in it
  function palmKey(u, n) { return !!(u.has && u.has[n]) && gflag(u, "healPress"); }
  function palmHalf(u, n) { return u.oath === "out" ? Math.max(1, Math.floor(n / 2)) : n; }
  // a foe went down alive: the next heal restores more
  function palmMercy(u) {
    if (u.oath !== "kept" || u.mercy || !gflag(u, "healPress")) return;
    u.mercy = true; log("pc", nm(u) + " keeps the oath: their next heal restores " + u.T + " more (Mercy).");
  }
  function palmGift(u, a, what) {
    if (!u.mercy) return;
    u.mercy = false;
    var n = given(a, u, u.T);
    if (what === "hp") a.HP = Math.min(a.maxHP, a.HP + n); else a.vig = Math.max(a.vig, Math.min(a.vigmax || 0, a.vig + n));
    log("pc", "Mercy: " + nm(a) + " regains " + n + " " + (what === "hp" ? "HP" : "vigor") + " more.");
  }
  // using a Forbidden Point breaks the oath; false if the player holds back
  async function palmOath(u, name) {
    if (u.oath !== "kept") return true;
    var v = "broken";
    if (u.ctrl === "me" && asks()) v = await askModal(u, name, "This is a Forbidden Point: using it breaks " + nm(u) + "'s oath to do no harm, whether it hits or misses.", [
      { label: "Break the oath", text: "No Mercy, no Healing Press and nothing from the Blood Flower Manual until the end of the next long rest", v: "broken" },
      { label: "Renounce it for good", text: "No Mercy ever again and healing at half strength, but Forbidden Points cost only Flame from now on", v: "out" },
      { label: "Hold back", text: "Keep the oath and pick something else", v: null }]);
    if (!v) return false;
    u.oath = v; u.mercy = false;
    log("pc", nm(u) + (v === "out" ? " renounces the oath to do no harm, for good." : " breaks the oath to do no harm: no healing until a long rest."));
    moment(u.name + (v === "out" ? " renounced the doctors' oath." : " broke the doctors' oath."));
    return true;
  }
  function palmAtk(u, t, at, br) {
    at.palm = br;
    if (br === 1 && palmKey(u, "Still the Heart")) at.hit = (at.hit || 0) + 1;
    if (br === 2 && t && gtag(u, "readBody") && Object.keys(t.st).some(function (s) { return t.st[s].palm === 1 && t.st[s].src === u.id; })) at.boons = (at.boons || 0) + 1;
  }
  // a status given with the style: whose it is, and how long Long Ache holds it
  function palmGive(u, t, s, br, turns) {
    var old = t.st[s];
    setStatus(t, s, turns || 1, u);
    var x = t.st[s];
    if (!x || x === old) return;
    x.palm = br;
    if (old && old.left > x.left) x.left = old.left;
    if (x.left < 50 && gtag(u, "longAche")) x.hold = { by: u.id, n: G.turn && G.turn.u === u ? 2 : 1 };
  }
  // the end of a doctor's turn: what Long Ache held lets go
  function palmEnd(u) {
    G.units.forEach(function (t) {
      Object.keys(t.st).forEach(function (s) {
        var x = t.st[s];
        if (!x.hold || x.hold.by !== u.id || --x.hold.n > 0) return;
        delete x.hold;
        if (x.left <= 0) clearStatus(t, s);
      });
    });
  }
  // Lock the Knee: once a turn, a Press that hits takes no Flame and leaves the foe Immobile
  async function palmKnee(a, t, r, gain) {
    var no = G.turn ? G.turn.no : 0;
    if (!gtag(a, "lockKnee") || a.kneeNo === no || a.kneeRd === G.round && !G.turn || !alive(t)) return false;
    var two = r.exceed && gtag(a, "pointPain"), sts = two ? ["Immobile", "Dazed"] : ["Immobile"], go;
    if (a.ctrl === "me" && asks()) go = await askModal(a, "Lock the Knee", "The Press hits " + nm(t) + ". What does " + nm(a) + " take from it?", [
      { label: "+" + gain + " Flame", text: "As any Press", v: null }, { label: "Lock the knee", text: nm(t) + " is " + sts.join(" and ") + ", and you gain no Flame", v: true }]);
    // the computer locks a foe it can put to sleep, once it has the Flame for a gambit
    else go = palmCan(a, t) && a.F >= 2 && sts.some(function (s) { return !palmHas(a, t, s); });
    if (!go) return false;
    a.kneeNo = no; a.kneeRd = G.round;
    log("pc", nm(a) + " locks " + nm(t) + "'s knee: " + sts.join(" and ") + ", and no Flame from the Press (Lock the Knee" + (two ? ", Point of Pain" : "") + ").");
    sts.forEach(function (s) { palmGive(a, t, s, 1); });
    palmPoints(a, t);
    return true;
  }
  function palmHas(u, t, s) { var x = t.st[s]; return !!x && x.src === u.id && (x.palm !== undefined || s === "Poisoned" && gtag(u, "draught")); }
  function palmCount(u, t) { return Object.keys(t.st).filter(function (s) { return palmHas(u, t, s); }).length; }
  function palmBoss(u, t) { return t.kind === "Legend" || t.T > u.T; }
  function palmCan(u, t) { return gtag(u, "threePoints") && t.kind !== "mob" && !(palmBoss(u, t) && u.gonce.palmBoss); }
  // Three Points
  function palmPoints(u, t) { if (alive(t) && palmCan(u, t) && palmCount(u, t) >= 3) palmSleep(u, t, "Three Points"); }
  function palmSleep(u, t, why) {
    if (!alive(t)) return;
    if (palmBoss(u, t)) {
      if (u.gonce.palmBoss) { log("info", nm(t) + " fights the sleep off: it only works on a boss once a fight."); return; }
      u.gonce.palmBoss = true;
      setStatus(t, "Stunned", 1, u);
      if (S(t, "Stunned")) log("pc", nm(t) + " sways on its feet: Stunned (" + esc(why) + ").");
      return;
    }
    log("pc", nm(t) + " falls asleep where it stands: it's out of the fight, unhurt (" + esc(why) + ").");
    t.asleep = u.id;
    defeat(t, u);
    if (!gtag(u, "catchFalling")) return;
    var al = pressAllies(u).filter(alive).sort(function (a, b) { return a.vig / (a.vigmax || 1) - b.vig / (b.vigmax || 1); })[0];
    if (al) { var cv = given(al, u, u.T); al.vig = Math.max(al.vig, Math.min(al.vigmax || 0, al.vig + cv)); log("pc", nm(al) + " regains " + cv + " vigor (Catch Them Falling)."); }
  }
  // Stop the Heart
  function palmStop(u, t, n) {
    if (bloodied(t) && t.T <= u.T && t.kind !== "Legend") { log("pc", nm(t) + "'s heart stops."); if (gtag(u, "noPulse")) t.noHeal = true; defeat(t, u); }
    else damage(t, n, u, { noReturn: gtag(u, "noPulse") });
    if (alive(t) || !gtag(u, "noPulse")) return;
    var by = enemies(u).filter(function (f) { return f !== t && band(f, u) <= 1; });
    by.forEach(function (f) { f.nextCurse = (f.nextCurse || 0) + 1; });
    if (by.length) log("pc", by.map(nm).join(", ") + " saw it: a curse on their next attack (No Pulse).");
  }
  // the computer's doctor: numb a foe it can put to sleep before it thinks of a Strike
  async function aiPalm(u, t) {
    if (!alive(t) || t.kind === "mob" && u.oath === "kept") return false;
    var kills = u.F + u.edge - armorOf(t) >= t.HP + t.vig && u.F >= Math.max(1, guardOf(t, u));
    if (kills) return false;
    var list = (u.gacts || []).filter(function (n) { return (afx(n) || {}).palm > 0 && gatk(u, n, t).kind === "gambit"; });
    for (var i = 0; i < list.length; i++) {
      var at = gatk(u, list[i], t), go;
      if (at.palm === 2) go = u.oath !== "kept" && (at.stopHeart || !at.st && u.F < Math.max(1, guardOf(t, u)) || (at.st || []).some(function (s) { return !S(t, s); }) && at.stTurns);
      else go = at.sleep ? !(palmBoss(u, t) && u.gonce.palmBoss) : palmCan(u, t) && (at.st || []).some(function (s) { return !palmHas(u, t, s); });
      if (go && await aiDo(u, ownId(list[i]), t)) return true;
    }
    return false;
  }

  // Slow Time: it acts last next round
  function slowDown(t) { t.lastRd = G.round + 1; log("pc", nm(t) + " acts last next round (Slow Time)."); }
  // a one-band push the pusher aims, like Shove; longer pushes go straight back
  async function gPush(t, u, n) { if (n === 1) await pushAway(t, u); else moveAway(t, u, n, true, true); }
  function gpushImmune(t, by) { return centred(t) || formUp(t) >= 3 || !!t.noPush || !!t.sunk || gimmune(t, "push", by); }
  // everyone an area attack hits besides its target
  function gArea(u, t, at) {
    var foes = enemies(u);
    if (at.area === "sweep" || at.area === "close") return foes.filter(function (f) { return band(f, u) <= (at.areaR || 0) && f !== t; });
    if (at.area === "burst" || at.area === "around") return foes.filter(function (f) { return f !== t && band(f, t) === 0; });
    if (at.area === "wave") return foes.filter(function (f) { return f !== t && band(f, u) === band(t, u); });
    if (at.area === "all") return foes.filter(function (f) { return f !== t; });
    return [];
  }

  // Undertow: foes your Area hit are dragged one band toward you
  async function gRun(u, t, o, name) {
    u.wordNow = !!(afx(name) || {}).word; // for what a Word does to your Will die (Hoarse)
    try { await gRunAct(u, t, o, name); } finally { u.wordNow = false; }
  }
  async function gRunAct(u, t, o, name) {
    var s = afx(name), at = gatk(u, name, t), cost = gCost(u, name, t), free = gFreeAct(u, name);
    if (at.palm === 2 && !(await palmOath(u, name))) return;
    if (at.palm === 2) u.gonce.noGoing = true;
    if (at.eachFoe) u.gonce["ef:" + name + t.id] = true;
    gCostUse(u, name, t);
    gOnceUse(u, name);
    (T().did = T().did || {})[name] = 1;
    var label = name;
    at.label = name;
    if (s.rest) log("info", '<span class="kp-why">' + esc(name) + ": play mode does what it can read; apply the rest yourself: " + esc(s.rest) + "</span>");
    if (!at.kind) {
      if (!free) T().acts--;
      else if (!/Free/.test(s.slot || "")) {
        var fr1 = (u.friders[name] || []).some(function (r) { return r.freeRound; });
        if (fr1) u.roundFlags["free:" + name] = true; else u.gonce["free:" + name] = true;
        log("pc", nm(u) + " spends no action on " + esc(name) + " (once a " + (fr1 ? "round" : "fight") + ").");
      }
      if (cost) { u.F = Math.max(0, u.F - cost); gainHalo(u); }
      if (s.miles) spendMiles(u, s.miles);
      if (name === "Song for the Fallen") G.fallenSong = true;
      await gEffects(u, t, gfx(u, name), name, o);
      // the troubadour's keystone adds to the Form
      if (name === "Marching Song" && u.form === "Road Stance" && u.has && u.has.Chorus && alive(u)) { addFlame(u, 1); log("pc", nm(u) + " gains 1 Flame from their own song (Chorus)."); }
      return;
    }
    if (at.debt && !(at.debt2 && (u.gonce["a:" + name] || 0) > 1)) takeDebt(u, name);
    if (at.kind === "rush") { await gRush(u, t, at, name); return; }
    if (at.kind === "gambit") {
      T().struck = true; T().acts--;
      var tg = [t].concat(gArea(u, t, at));
      if (at.also) tg = tg.concat(enemies(u).filter(function (f) { return f !== t && band(f, u) <= gReach(u, at); }).sort(function (a, b) { return b.T - a.T; }).slice(0, at.also));
      await gambit(u, t, cost, label, async function (x) { await gApply(u, x, at); for (var gi = 1; gi < tg.length; gi++) await gApply(u, tg[gi], at); }, { art: at.art, label: label, gname: name, boons: at.boons, hit: at.hit, ignoreScale: !!at.push && gtag(u, "pushScale") });
      if (at.palm === 2 && u.oath === "broken" && !alive(t)) log("info", nm(u) + " has killed with a doctor's hands: until they make amends, no doctor shelters or teaches them.");
      if (at.after === "move" && alive(u)) T().halfStep = 1;
      return;
    }
    if (at.kind === "press") {
      T().pressed = true; T().acts--;
      var ps = at.area ? [t].concat(gArea(u, t, at)) : [];
      if (at.many) ps = [t].concat(enemies(u).filter(function (f) { return f !== t && band(f, u) <= gReach(u, at); }).sort(function (a, b) { return band(a, u) - band(b, u); })).slice(0, at.many);
      var n = ps.length || (at.n || 1), landed = [], made = {};
      for (var i = 0; i < n; i++) {
        var pt = ps.length ? ps[i] : t;
        // Knight's Fury can split its Presses; Hundred Fists goes on to the next foe
        if (!ps.length && i && (at.spread || !alive(pt))) pt = enemies(u).filter(function (f) { return f !== t && band(f, u) <= gReach(u, at); })[0] || pt;
        // no more than two on the same foe (Hundred Fists)
        if (at.perFoe && (made[pt.id] || 0) >= at.perFoe) pt = enemies(u).filter(function (f) { return alive(f) && band(f, u) <= gReach(u, at) && (made[f.id] || 0) < at.perFoe; })[0];
        if (!pt || !alive(pt)) continue;
        made[pt.id] = (made[pt.id] || 0) + 1;
        var r = await press(u, pt, { label: label, boons: at.boons, hit: (at.hit || 0) + (i ? at.hit2 || 0 : 0), noReact: at.noInt, gen: name, gHit: at, guardDrop: at.guardDrop, hitFlame: at.hitFlame, light: !!(i && at.light2) });
        if (r.hit) { T().pressHits++; landed.push(pt); }
      }
      if (at.hitMove && landed.length && alive(u)) { T().halfStep = 1; log("pc", nm(u) + " can move one band, ignoring Withdraw (" + esc(name) + ")."); }
      if (at.student) await gStudent(u, at, landed.length > 0, name);
      if (at.then && alive(u)) await gThen(u, landed.filter(alive)[0] || t, at.then, name);
      if (at.bothDrain && landed.length >= 2 && alive(t) && t.F > 0) { t.F -= 1; log("pc", "Both land: " + nm(t) + " loses 1 Flame."); }
      if (at.after === "move" && alive(u)) { T().halfStep = 1; if (at.landPress) T().landPress = 1; }
      afterPress(u);
      return;
    }
    // a Strike
    T().struck = true; T().acts--;
    if (at.tp !== undefined && band(u, t) > 0) { var from = { c: u.pos, r: 0 }; o.from0 = u.pos; setCell(u, t.pos); markShade(u, from); log("pc", nm(u) + " is at Close with " + nm(t) + " in a blink."); gtrig(u, "teleport", t, {}); }
    var w = at.autoW ? gv(at.autoW, u) : at.allIn ? u.F : typeof o.wager === "number" ? o.wager : u.F;
    if (at.asDrawn) u.asHold = at.asDrawn;
    var x = gStrikeOpts(u, name, at, Object.assign({ t: t }, o));
    if (at.autoW) x.noPay = true;
    if (name === "Twenty Five Cuts" && x.auto) { onceUse(u, gtagRec(u, "eyePerfect")); log("pc", nm(u) + " has seen exactly where it goes (The Perfect Cut)."); }
    if (at.knives) { await gKnives(u, t, at, name, w, x); return; }
    var others = at.area ? gArea(u, t, at) : [];
    if (at.eachGuard) others = others.filter(function (f) { return at.ignGuard || S(f, "Exposed") || guardOf(f, u) <= w; });
    if (at.max) others = others.slice(0, at.max - 1);
    if (at.split > 0 && others.length) x.split = others.length + 1;
    if (at.split !== undefined && others.length) x.nat = d(20);
    // an area deals half damage, unless it's once a fight (or says full damage)
    var fullA = !!at.full || s.once === "fight" || s.once === "story" || gflag(u, "fullArea") || at.split !== undefined;
    if (at.halfAll) fullA = false;
    var halfMain = at.area && !at.mainFull && !fullA;
    if (at.mobFull && t.kind === "mob" || at.devilFull && gcond("devil", u, t, {})) halfMain = false;
    var hits = [], main = Object.assign({}, x, { half: halfMain, area: !!at.area });
    if (at.mainFull && x.split) main.split = 0;
    if (x.nat) { main.lead = true; u.newNat = 0; } // a reroll of the shared roll counts for everyone in the area
    if (at.mainDmg) main.mainDmg = gv(at.mainDmg, u);
    if (at.mainSt) main.gHit = Object.assign({ label: name }, x.gHit || {}, { st: ((x.gHit && x.gHit.st) || []).concat(at.mainSt) });
    var allDecl = at.area && gtag(u, "areaDecl") && (w === u.F && w > 0 || !!x.declared || !!u.gdecl);
    var r1 = await strike(u, t, w, main);
    if (at.unleash && u.thirst) { u.thirst = 0; log("pc", nm(u) + "'s weapon has had its fill: Hunger falls to 0 (" + esc(name) + ")."); }
    if (r1 && r1.hit) hits.push(t);
    if (x.nat && u.newNat) { x.nat = u.newNat; u.newNat = 0; }
    if (allDecl) x.declared = true; // Shape of Ryam
    for (var j = 0; j < others.length; j++) {
      if (!alive(others[j]) || !alive(u)) continue;
      var fullO = fullA && !(at.areaR && band(others[j], u) > 0) || (at.mobFull && others[j].kind === "mob") || at.devilFull && gcond("devil", u, others[j], {});
      var r3 = await strike(u, others[j], w, Object.assign({}, x, { half: !fullO, area: true, noPay: true }));
      if (r3 && r3.hit) hits.push(others[j]);
    }
    if (at.area && hits.length >= 2 && alive(u) && gtag(u, "bladesDrink")) drinkBlades(u, hits.length);
    if (at.splash) {
      var sp = enemies(u).filter(function (f) { return f !== t && f.pos === (at.splash === "sweep" ? u.pos : t.pos); });
      if (sp.length) log("pc", "Everyone else there is caught: " + sp.map(nm).join(", ") + ".");
      sp.forEach(function (f) { damage(f, Math.max(0, u.T - armorOf(f)), u); });
      await settleScars();
    }
    if (at.goBack && o.from0 !== undefined && o.from0 !== u.pos && alive(u) && (u.ctrl === "me" && asks() ? await askModal(u, name, nm(u) + " can teleport back to " + esc(ZS()[o.from0].name) + ".", [{ label: "Go back", v: true }, { label: "Stay here", v: null }]) : bloodied(u))) { setCell(u, o.from0); log("pc", nm(u) + " blinks back to " + esc(ZS()[o.from0].name) + "."); }
    if (at.selfDmg && alive(u)) { log("pc", nm(u) + " pays for " + esc(name) + " in flesh."); damage(u, gv(at.selfDmg, u), null); await settleScars(); }
    if (at.chain) await gChain(u, t, at, name, x);
    if (at.after === "move" && alive(u)) T().halfStep = 1;
  }

  // Four Knives: one wager split across several foes, each part at least its foe's Guard
  async function gKnives(u, t, at, name, w, x) {
    var need = function (f) { return minWager(u, f, !!at.ignGuard); }, left = w - need(t), list = [t];
    enemies(u).filter(function (f) { return f !== t && band(f, u) <= gReach(u, at); }).sort(function (a, b) { return need(a) - need(b); }).forEach(function (f) { if (list.length < at.knives && need(f) <= left) { list.push(f); left -= need(f); } });
    if (list.length > 1 && u.ctrl === "me" && asks()) {
      var n = await askModal(u, name, "Split the wager of <b>" + w + "</b> between how many foes? Each gets its Guard's worth and " + nm(t) + " gets the rest.", list.map(function (f, i) { return { label: i ? "The first " + (i + 1) : "Only " + t.name, text: list.slice(0, i + 1).map(function (q) { return q.name; }).join(", "), v: i + 1 }; }).reverse());
      list = list.slice(0, n);
    }
    if (list.length === 1) { await strike(u, t, w, x); return; }
    var rest = w, all = w === u.F && !S(u, "Pacified") || !!x.declared, hid = S(u, "Concealed"), paid = 0, missed = false, parts = list.map(need);
    parts.forEach(function (p) { rest -= p; }); parts[0] += rest;
    log("pc", nm(u) + " throws " + list.length + " knives at once: " + list.map(function (f, i) { return nm(f) + " " + parts[i]; }).join(", ") + " Flame.");
    for (var i = 0; i < list.length; i++) {
      if (!alive(list[i]) || !alive(u)) continue;
      var f0 = u.F, r = await strike(u, list[i], parts[i], Object.assign({}, x, { noPay: true, second: i > 0, declared: all, wasConcealed: hid }));
      if (r && r.hit) { if (u.F >= f0) paid += parts[i]; } else missed = true;
    }
    // hits spend their part; a miss costs 1, or everything if it was all in
    u.F = Math.max(0, u.F - paid - (missed ? all && !x.softMiss ? u.F : 1 : 0));
    gainHalo(u); stat(u, "wager", paid);
    if (u.drawN) dropDraw(u, "lets the arrow go");
  }

  // A Rush some ability makes better: more bands, no Overextended, a Strike after it
  async function gRush(u, t, at, name) {
    T().acts--; T().pressed = true; T().moved = true;
    var how = at.slip ? "slip" : "rush";
    log("pc", nm(u) + " charges " + nm(t) + " (" + esc(name) + ").");
    for (var i = 0; i < 6 && alive(u) && alive(t) && band(u, t) > 0; i++) {
      var p0 = u.pos;
      if (!await stepUnit(u, toward(u, t), how, true) || u.pos === p0) break;
    }
    if (!at.noOver && alive(u) && !gtag(u, "pounce")) { u.st.Overextended = { left: 99 }; log("info", nm(u) + " charges in: <b>Overextended</b> (−2 Defense) until their next turn."); }
    if (!alive(u) || !alive(t) || band(u, t) > 0) return;
    var r = await press(u, t, { boons: 1 + (at.boons || 0), label: name, gHit: at });
    if (r.hit) T().pressHits++;
    if (r.hit && r.exceed && at.exGain) { addFlame(u, at.exGain); log("pc", nm(u) + " gains " + at.exGain + " more Flame (" + esc(name) + ")."); }
    if (r.hit && r.exceed && at.exSt && alive(t)) { at.exSt.forEach(function (st) { setStatus(t, st, 1, u); }); log("pc", nm(t) + " is " + at.exSt.join(" and ") + " (" + esc(name) + ")."); }
    if (r.hit && at.proneDmg && alive(t) && S(t, "Prone")) { log("pc", nm(u) + " lands on " + nm(t) + " (Fall on Them)."); damage(t, Math.max(0, gv(at.proneDmg, u) - armorOf(t)), u); await settleScars(); }
    if (at.then) await gThen(u, t, at.cap ? Object.assign({ cap: at.cap }, at.then) : at.then, name);
    afterPress(u);
  }
  // the most an ability lets you wager: Bloody Charge's cap is off while you're bloodied
  function gCap(u, at) { return at.cap && !bloodied(u) ? gv(at.cap, u) : 99; }
  // "then make a Strike as part of the same action"
  async function gThen(u, t, th, name) {
    if (!alive(u) || T().struck) return;
    var reach = Math.max(reachOf(u), th.reach || 0);
    if (!alive(t) || band(u, t) > reach) t = enemies(u).filter(function (f) { return band(u, f) <= reach; })[0];
    if (!t) return;
    var m = minWager(u, t), cap = gCap(u, th), w = Math.min(u.F, cap);
    if (w < m) { log("info", u.F < m ? "Not enough Flame for the Strike that follows (Guard " + guardOf(t, u) + ")." : esc(name) + " can't wager more than " + cap + ", and Guard is " + guardOf(t, u) + ": no Strike follows."); return; }
    if (u.ctrl === "me" && asks()) w = await askModal(u, name + ": the Strike", wagerIntro(u, t, m, w, cap < u.F ? "cap " + cap : ""), wagerChoices(u, t, m, w, { gen: th }).concat([{ label: "Don't Strike", text: "Keep your Flame, and your Strike for later", v: 0 }]));
    if (!w) return;
    T().struck = true;
    await strike(u, t, w, { label: name, edge: th.edge || 0 });
  }
  // the Master's student: gains Flame from the lesson
  async function gStudent(u, at, hit, name) {
    var st = byId(u.student);
    if (!st || !alive(st)) { st = await pickAlly(u, name, 9, "Who is your student?"); if (st) u.student = st.id; }
    if (!st) return;
    if (hit) { addFlame(st, at.student); log("pc", nm(st) + " watches and learns: +" + at.student + " Flame (" + esc(name) + ")."); }
    if (at.studentAct && !G.over && !givenDepth) { log("pc", nm(st) + " tries it right away."); await giveTurn(st, 1); }
  }
  // someone else takes an action (or a full turn) now
  // An action someone gave you can't give one in turn, or two people who can
  // both do it (Haste, Quicken, Lesson by Pain) would never stop
  var givenDepth = 0;
  function givesAct(fx) { return fx.some(function (x) { return x.x === "give" && x.what === "act"; }); }
  async function giveTurn(a, n, full) {
    if (!alive(a) || G.over) return;
    var w0 = G.waiting, b0 = G.busy;
    G.busy = false; if (full) a.bonusFull = true;
    givenDepth++;
    await takeTurn(a, n);
    givenDepth = Math.max(0, givenDepth - 1);
    G.busy = b0; if (!G.over) G.waiting = w0;
  }
  // an ally of the player's choice (the computer picks who needs Flame most)
  async function pickAlly(u, title, r, q) {
    var list = allies(u).filter(function (a) { return !a.crew && band(a, u) <= r; });
    if (u.ctrl === "me" && asks() && list.length > 1) return await askModal(u, title, q, list.map(function (a) { return { label: a.name, text: "Flame " + a.F + ", HP " + a.HP + "/" + a.maxHP, v: a }; }));
    return list.sort(function (a, b) { return a.F - b.F; })[0] || null;
  }

  // ------------------------------------------------------------ boons and curses that last
  // "buff" and "hex" records put more records on a character (u.gp) for a
  // while. till: "next" (the start of the caster's next turn), "endnext" (its
  // end), "round", "round2" (the end of the next round), "fight" or "planted".
  function gHold(by, t, fx, till, name) {
    t.gp = t.gp || []; t.gonce = t.gonce || {};
    // the same thing again only starts its time over
    t.gp = t.gp.filter(function (c) { return !(c.tby === by.id && c.src === name && c.till); });
    fx.forEach(function (f) {
      if (!resFits(by, f)) return;
      var c = Object.assign({}, f, { src: name, tr: name, g: "d", till: till, tby: by.id, at: G.turnNo || 0, rd: G.round });
      if (typeof c.n === "string") c.n = gv(c.n, by);
      if (c.uses) c.left = c.uses;
      if (c.if) c.if = c.if.map(function (k) { return k.replace("@me", "is:" + by.id); });
      t.gp.push(c);
    });
  }
  function gHexPut(u, t, x, name) { gHold(u, t, x.fx, x.till, name); }
  function gDrop(f) { G.units.forEach(function (x) { if (x.gp && x.gp.some(f)) x.gp = x.gp.filter(function (c) { return !f(c); }); }); }
  function gExpire(u, when) {
    gDrop(function (c) { return c.till === when && c.tby === u.id && (when === "next" || c.at !== (G.turn ? G.turn.no : 0)); });
    if (when === "next") {
      G.wards = (G.wards || []).filter(function (w) { return !(w.by === u.id && w.till === "next"); });
      G.units.forEach(function (x) { if (x.term && x.term.by === u.id && x.term.till === "next") x.term = null; });
    }
  }
  function gExpireRound() {
    var gone = function (c) { var by = byId(c.tby || c.by); return c.till === "round" && c.rd < G.round || c.till === "round2" && c.rd < G.round - 1 || (c.till === "next" || c.till === "endnext") && !alive(by); };
    gDrop(gone);
    G.wards = (G.wards || []).filter(function (w) { return !gone(w); });
  }
  // allies standing in a blessed band that also counts as cover
  function wardCover(t, a) { return a && a.side !== t.side && band(a, t) >= 1 && (G.wards || []).some(function (w) { return w.cover && w.z.indexOf(t.pos) >= 0 && byId(w.by) && byId(w.by).side === t.side; }) ? 1 : 0; }

  // ------------------------------------------------------------ contests, terms and the rest
  // A clash of wills over an effect (combat.md): you wager Flame, the target
  // answers if it can afford to, and a tie holds you off. Returns those who lose.
  async function contest(u, foes, name) {
    if (!foes.length) return [];
    var w = Math.min(u.F, Math.max(1, Math.min(4, Math.max.apply(null, foes.map(function (f) { return f.F + f.T - u.T + 1; })))));
    if (u.ctrl === "me" && asks() && u.F > 0) {
      var ch = []; for (var k = 0; k <= u.F; k++) ch.push({ label: "Wager " + k, text: "Your total: " + (k + u.T) + (gflag2(u, "clashBoon") ? " and a boon die" : ""), v: k + 1 });
      w = (await askModal(u, name + ": clash of wills", foes.map(function (f) { return nm(f) + " can reach " + (f.F + f.T); }).join(", ") + ". Both sides add Flame and Tier; a tie resists you.", ch, "kp-mgrid")) - 1;
    }
    u.F -= w; if (w) gainHalo(u);
    var tot = w + u.T + (gflag2(u, "clashBoon") ? Math.max(0, boonDie(gsum(u, "clashBoon", null, null, {}).n).v) : 0);
    return foes.filter(function (f) {
      var need = Math.max(1, tot - f.T);
      if (f.F >= need && f.kind !== "mob") { f.F -= need; gainHalo(f); log("roll", "<b>Clash of wills.</b> " + nm(u) + " " + tot + " against " + nm(f) + " " + (need + f.T) + ": it resists " + esc(name) + "."); return false; }
      log("roll", "<b>Clash of wills.</b> " + nm(u) + " " + tot + " against " + nm(f) + " " + f.T + ": it can't answer.");
      return true;
    });
  }
  // Debt (beyond-combat.md, Debt and contracts). A hero's Debt is a number that stays with them
  // between fights; at their limit every roll takes a curse. A foe's is kept by who it's owed to.
  function debtOf(k) { return (UI.setup.debt && UI.setup.debt[k]) || 0; }
  // 3 + Tier + the Resolve shift. A quick-start hero's shift is in their vigor (a quarter of HP, 2 a dot)
  function debtBase(h) { return h.debtMax || Math.max(1, 3 + (h.T || 1) + Math.round(((h.vigmax || 0) - Math.floor(h.HP / 4)) / 2)); }
  function debtLimit(u) { var h = HEROES[u.key]; return (h ? debtBase(h) : 3 + u.T) + (gtag(u, "credit") ? 2 : 0); }
  function inDebt(u) { return u.side === "pc" && !u.lieut && (u.debt || 0) > 0 && u.debt >= debtLimit(u); }
  function takeDebt(u, why) {
    var was = inDebt(u); u.debt = (u.debt || 0) + 1;
    log("pc", nm(u) + " takes on 1 Debt (" + esc(why) + "): " + u.debt + " of " + debtLimit(u) + "." + (inDebt(u) && !was ? " <b>That's too much</b>: every roll takes a curse until some is paid." : ""));
  }
  function owe(f, u, why) { f.owes = f.owes || {}; f.owes[u.id] = (f.owes[u.id] || 0) + 1; log("pc", nm(f) + " owes " + nm(u) + " " + f.owes[u.id] + " Debt" + (why ? " (" + esc(why) + ")" : "") + "."); }
  function owed(f, u) { return !!f && !!f.owes && f.owes[u.id] > 0; }
  // Forcing a breach: you need the terms of what the foe is bound by. Play mode takes it that
  // every foe is bound to someone, that one breach is all there is to break, and that the terms
  // are known once somebody has read them (Read the Contract, or you before the fight).
  function isDevil(f) { return f.origin === "Devil" || !!(f.def && f.def.devil); }
  function knowsTerms(u, f) { return !!f && !f.breachBy && (!!f.terms || gtag(u, "devilTerms") && isDevil(f) && !!(u.hitsOn || {})[f.id]); }
  function breachCost(f) { return f && f.terms === "read" ? 2 : 3; }
  // Contract, Binding Terms: a thing the target must not do
  async function setTerm(u, t, x, name) {
    var pcs = sideOf("pc").filter(function (p) { return !p.crew; }), near = pcs.slice().sort(function (a, b) { return band(a, t) - band(b, t); })[0];
    var opts = pcs.map(function (p) { return { label: "Don't attack " + p.name, v: p.id }; }).concat([{ label: "Don't leave " + ZS()[t.pos].name, v: "leave" }]);
    var what = u.ctrl === "me" && asks() ? await askModal(u, name + ": the term", "What must " + nm(t) + " not do?", opts) : near ? near.id : "leave";
    t.term = Object.assign({ by: u.id, what: what, name: name }, x);
    (t.bound = t.bound || {})[u.id + name] = 1;
    log("pc", nm(u) + " binds " + nm(t) + " to a term: it must not " + (what === "leave" ? "leave its band" : "attack " + nm(byId(what))) + " (" + esc(name) + ").");
  }
  function breach(f, how) {
    var tm = f.term, by = byId(tm.by); f.term = null;
    log("pc", nm(f) + " " + how + " and breaks the term (" + esc(tm.name) + ").");
    if (tm.out) { tm.out.split(" and ").forEach(function (s) { setStatus(f, s, 1, by); }); if (alive(f)) owe(f, by); }
    if (tm.dmg) damage(f, tm.dmg, by);
  }
  // Bend the Mind: Hatred of a creature you choose, or Pacified (2: both)
  async function bendMind(u, t, n) {
    var others = G.units.filter(function (x) { return x !== t && alive(x) && !x.crew; }), foe = others.filter(function (x) { return x.side === t.side; }).sort(function (a, b) { return band(a, t) - band(b, t); })[0];
    var pick = foe ? foe.id : "pac";
    if (u.ctrl === "me" && asks()) pick = await askModal(u, "Bend the Mind", "What does " + nm(t) + " feel now?", others.map(function (x) { return { label: "Hatred of " + x.name, v: x.id }; }).concat(n > 1 ? [] : [{ label: "Peace: it's Pacified", v: "pac" }]), "kp-mgrid");
    if (pick !== "pac") { t.hated = pick; setStatus(t, "Hatred", 1, u); if (S(t, "Hatred")) log("pc", nm(t) + " gains Hatred of " + nm(byId(pick)) + "."); }
    if (pick === "pac" || n > 1) { setStatus(t, "Pacified", 1, u); if (S(t, "Pacified")) log("pc", nm(t) + " is Pacified."); }
  }
  function soldiersOf(u) { return (u.summons || []).map(byId).filter(function (c) { return c && alive(c) && c.summon === "paper"; }); }
  // Battering Ram: cover a foe is using breaks as you come through
  function gRam(u) {
    var rm = u.gp && u.gp.length ? gmatch(u, "ram", null, null, {})[0] : null, foe = rm && foesAtClose(u)[0];
    if (!foe) return;
    rm.types.forEach(function (ty) { var had = featsAt(u.pos).some(function (f) { return f.type === ty; }); if (!had) return; breakFeat(u, foe, [ty], rm.src); if (rm.flame && !featsAt(u.pos).some(function (f) { return f.type === ty; })) { addFlame(u, rm.flame); log("pc", nm(u) + " gains " + rm.flame + " Flame (" + esc(rm.src) + ")."); } });
  }
  // a foe's Strike that is an Area: a Burst, a Sweep or a Wave around its target
  function areaStrike(a, o) { var x = ffx(a); return a.side === "foe" && !o.area && !!(x.burst || x.sweep || x.wave || o.fxBurst || o.burst); }
  // Dragon Swallows the Mountain: p takes in an Area from f that wagered w
  function swallow(p, c, f, w) {
    addFlame(p, f.T);
    log("pc", nm(p) + " swallows it whole: no harm to anyone " + (c.r ? "within Short" : "at Close") + ", and +" + f.T + " Flame (" + esc(c.src) + ").");
    if (!c.spit) return;
    var back = enemies(p).filter(function (x) { return band(x, f) === 0; });
    log("pc", nm(p) + " breathes it back out over " + back.map(nm).join(", ") + ".");
    back.forEach(function (x) { damage(x, Math.max(0, w + f.edge - armorOf(x)), p, { area: true }); });
  }
  function swallowSafe(q, list) { return list.filter(function (x) { return x.side === "pc" && band(x, q.who) <= q.c.r; }); }
  function swallowOpts(f, list) {
    var out = [];
    sideOf("pc").forEach(function (p) {
      (p.gints || []).forEach(function (c) {
        var q = { id: "gint", who: p, c: c };
        if (c.on === "area" && gIntUsable(p, c) && swallowSafe(q, list).length) out.push(Object.assign(q, { label: c.src + " (" + p.name + "): " + gIntSays(p, c, f, p), text: c.text || "" }));
      });
    });
    return out;
  }
  // what swallowing it saves; an Area with no wager is all statuses
  function swallowWorth(q, f, list, w) { return swallowSafe(q, list).reduce(function (n, x) { return n + (w ? 0.6 * Math.max(0, w + f.edge - areaArmor(x)) : 1.5); }, f.T * 0.5); }
  function swallowed(q, f, list, w) {
    var safe = swallowSafe(q, list);
    gIntSpend(q.who, q.c, f);
    swallow(q.who, q.c, f, w);
    return list.filter(function (x) { return safe.indexOf(x) < 0; });
  }
  // who an Area from f really hits, once the heroes' interrupts have answered it
  async function gShielded(f, list, w, what) {
    list = gSpared(list).filter(function (x) { return !(warded(x) && isSorcery(f, "strike", { move: what })); });
    var ch = await gIntChoose(swallowOpts(f, list), "Reaction", nm(f) + "'s Area is about to catch " + list.map(nm).join(", ") + ".", function (q) { return swallowWorth(q, f, list, w); });
    if (ch) return swallowed(ch, f, list, w);
    for (;;) {
      ch = await gIntChoose(turnOpts(f, list, what), "Reaction", nm(f) + "'s sorcery is about to touch " + list.map(nm).join(", ") + ".", function (q) { return turnWorth(q, f, w); });
      if (!ch) return list;
      list = turnArea(ch, f, list);
    }
  }
  // the same in the middle of taking damage, where there's no stopping to ask
  function gShieldedNow(f, list, w, what) {
    list = gSpared(list).filter(function (x) { return !(warded(x) && isSorcery(f, "strike", { move: what })); });
    var ch = swallowOpts(f, list).sort(function (a, b) { return swallowWorth(b, f, list, w) - swallowWorth(a, f, list, w); })[0];
    if (ch && swallowWorth(ch, f, list, w) >= 1.5) return swallowed(ch, f, list, w);
    var worth = function (a, b) { return turnWorth(b, f, w) - turnWorth(a, f, w); };
    while ((ch = turnOpts(f, list, what).sort(worth)[0]) && turnWorth(ch, f, w) >= 1.5) list = turnArea(ch, f, list);
    return list;
  }
  // Nothing to Strike and Wall of the Throne
  function gSpared(list) {
    list.filter(function (x) { return x.side === "pc" && gtag(x, "noArea"); }).forEach(function (x) { log("pc", "There's nothing of " + nm(x) + " for it to catch (Nothing to Strike)."); });
    list = list.filter(function (x) { return !(x.side === "pc" && gtag(x, "noArea")); });
    sideOf("pc").forEach(function (p) {
      if (!p.gp || !p.gp.length || !list.length) return;
      if (gflag(p, "wall")) list = list.filter(function (x) { return !(x.side === "pc" && x !== p && band(x, p) === 0); });
    });
    return list;
  }
  // the standard comes up again with your free move
  function pullUp(u) { u.planted = false; gDrop(function (c) { return c.till === "planted" && c.tby === u.id; }); log("pc", nm(u) + " pulls up the standard."); }
  // No One There: back at any band within Long, and the next Strike counts as Declared
  async function gReturn(u) {
    u.vanishTill = false;
    var zs = zonesIn(u, 3).filter(function (z) { return !feat(z, 0, "hazard", u); }), t = enemies(u).sort(function (a, b) { return a.HP - b.HP; })[0], z = t && !bloodied(u) ? jumpToward(u, t, 3) : u.pos;
    if (u.ctrl === "me" && asks()) z = (await askModal(u, "Where does " + u.name + " appear?", "Any band within Long.", zs.map(function (q) { return { label: ZS()[q].name, text: bandName(dist(u.pos, q)) + " from where they vanished", v: q + 1 }; }), "kp-mgrid")) - 1;
    setCell(u, z);
    u.gdecl = { why: "No One There" };
    log("pc", nm(u) + " appears at " + esc(ZS()[z].name) + ". Their next Strike counts as Declared.");
  }
  // Crown of grave-iron: one more action before an ally falls
  async function gLastActs() {
    var ids = G.lastActs; if (!ids || !ids.length || G.over) return;
    G.lastActs = [];
    for (var i = 0; i < ids.length; i++) {
      var a = byId(ids[i]);
      if (!a || !a.down || a.lastDone) continue;
      a.lastDone = true; a.down = false; var hp = a.HP; a.HP = 1;
      log("pc", "The crown holds " + nm(a) + " up: one more action before they fall.");
      await giveTurn(a, 1);
      if (!G.over) { a.down = true; a.HP = Math.min(0, hp); a.vig = 0; log("dmg", nm(a) + " falls."); }
    }
  }
  // Before the first round, one question at a time: what only the player knows (is this your turf, did
  // you plan the ambush, does this fight decide your geas), and turns taken early
  var ASKS = ["turf", "ambush", "geas", "hungry", "fed", "blades", "partner", "arrow", "loose", "owes", "terms", "mount"];
  async function gAsk(u, k, src, me, tok) {
    var yn = { ambush: "Did " + u.name + " plan this ambush? If so, they choose where the foes are when it starts.", geas: "Does this fight stand between " + u.name + " and the task of their geas?",
      hungry: "Has " + u.name + " skipped their meals? Hungry, they gain 1 Flame and lose 1 HP a round.", fed: "Did " + u.name + " eat their full meals before the fight? Then they start it with 1 more Flame." }[k];
    var ask = function (body, opts) { return askModal(u, src, body, opts, opts.length > 4 ? "kp-mgrid" : ""); };
    if (yn) {
      if (k === "fed" && u.facts.hungry) return; // it's one or the other
      // the computer keeps its vows and fights hungry if it's healthy; it doesn't guess about the story
      u.facts[k] = me ? !!(await ask(esc(yn), [{ label: "Yes", v: true }, { label: "No", v: null }])) : k === "hungry" ? !u.wounds : k === "fed";
      if (G.token !== tok || !u.facts[k]) return;
      if (k === "fed") { addFlame(u, 1); log("pc", nm(u) + " has eaten well: +1 Flame (" + esc(src) + ")."); }
      if (k === "ambush") {
        var z = (await ask("Where are the foes when it starts?", ZS().filter(function (q) { return !feat(q.i, 0, "hazard"); }).map(function (q) { return { label: q.name, text: bandName(dist(u.pos, q.i)) + " from " + u.name, v: q.i + 1 }; }))) - 1;
        if (G.token !== tok) return;
        enemies(u).forEach(function (f) { place(f, z); });
        log("pc", nm(u) + " springs the ambush: the foes are caught at " + esc(ZS()[z].name) + ".");
        enemies(u).forEach(function (f) { if (gtag(u, "ambushDaze")) setStatus(f, "Dazed", 1, u); if (gtag(u, "ambushProne")) setStatus(f, "Prone", 1, u); });
      }
      return;
    }
    if (k === "turf") {
      // the computer claims the next zone toward the foes: the one it stands in touches it
      var nf0 = nearestFoe(u), claim = nf0 && band(u, nf0) > 0 ? toward(u, nf0).to : u.pos;
      if (claim === undefined) claim = u.pos;
      if (me) claim = (await ask("Which zone does " + nm(u) + " claim? That zone and the ones touching it are their turf.", [ZS()[claim]].concat(ZS().filter(function (q) { return q.i !== claim; })).map(function (q) { return { label: q.name, text: bandName(dist(u.pos, q.i)) + " from " + u.name, v: q.i + 1 }; }))) - 1;
      if (G.token !== tok) return;
      u.facts.turf = claim + 1;
      log("pc", nm(u) + " claims " + esc(ZS()[claim].name) + ": their turf is " + turfZones(u).map(function (q) { return esc(q.name); }).join(", ") + " (" + esc(src) + ").");
      return;
    }
    if (k === "owes" || k === "terms") {
      // the story decides these, so the computer doesn't guess
      while (me) {
        var left = enemies(u).filter(function (f) { return k === "owes" ? !owed(f, u) : !f.terms; });
        if (!left.length) return;
        var fo = await ask(k === "owes" ? "Has anyone here broken a contract written with " + nm(u) + "'s ink? Each one owes them 1 Debt." : "Whose contract has " + nm(u) + " read? Your side can force a breach on them.",
          [{ label: left.length === enemies(u).length ? "No one" : "That's all", v: null }].concat(left.map(function (f) { return { label: f.name, v: f }; })));
        if (G.token !== tok || !fo) return;
        if (k === "owes") owe(fo, u, src); else { fo.terms = "known"; log("pc", nm(u) + " knows the terms " + nm(fo) + " is bound by (" + esc(src) + ")."); }
      }
      return;
    }
    if (k === "mount") {
      if (!u.mount) return;
      var bond = (UI.setup.mounts || {})[u.key];
      if (me && !(bond && bond.kind)) {
        var mk = await ask("What does " + nm(u) + " ride? The bond lasts until a long rest.", [
          { label: "A machine", text: "+1 Armor and " + u.T + " more HP", v: "machine" },
          { label: "A beast", text: "Bites a foe at Close at the end of a turn when you hit nobody", v: "beast" },
          { label: "A shade", text: "Ignores Difficult ground, and is hard to see from Medium or further", v: "shade" }]);
        if (G.token !== tok) return;
        mountKind(u, mk || "beast"); (UI.setup.mounts = UI.setup.mounts || {})[u.key] = { kind: u.mount.kind }; saveSetup();
      }
      log("info", u.mount.HP > 0 ? nm(u) + " rides a " + u.mount.kind + " (HP " + u.mount.HP + "/" + u.mount.max + ")." : nm(u) + "'s mount is still wrecked, and they fight on foot until a long rest.");
      return;
    }
    if (k === "blades") {
      var had = (UI.setup.blades || {})[u.key];
      u.blades = had === undefined ? 6 : had;
      if (me) {
        var ns = [0, 2, 3, 4, 6, 8, 9, 10, 12, 15]; if (had !== undefined) ns = [had].concat(ns.filter(function (n) { return n !== had; }));
        u.blades = (await ask("How many weapons does " + nm(u) + " keep in the air?" + (had !== undefined ? " Last time it was " + had + "." : ""), ns.map(function (n) { return { label: String(n), v: n + 1 }; }))) - 1;
        if (G.token !== tok) return;
        (UI.setup.blades = UI.setup.blades || {})[u.key] = u.blades; saveSetup();
      }
      log("info", nm(u) + " keeps " + u.blades + " weapons in the air.");
    }
    if (k === "partner") {
      var ws = allies(u).filter(function (a) { return !a.crew && !a.lieut; }), w = ws[0];
      if (me && ws.length > 1) w = await ask("Who is " + nm(u) + "'s partner? While they're both at Close to the same foe, each gets +1 Defense.", ws.map(function (a) { return { label: a.name, v: a }; }));
      if (G.token !== tok || !w) return;
      u.mateId = w.id; w.mateId = u.id;
      gHold(u, w, [{ x: "def", n: 1, if: ["mateClose"] }], "fight", src);
      log("pc", nm(u) + " and " + nm(w) + " fight as a pair (" + esc(src) + ").");
    }
    if (k === "arrow") {
      var fs = enemies(u).sort(function (a, b) { return b.T - a.T || (b.HP || 0) - (a.HP || 0); }), f = fs[0];
      if (me && fs.length > 1) f = await ask("Whose name is on the arrow? The first Strike with the bow against them can't miss.", fs.map(function (x) { return { label: x.name, v: x }; }));
      if (G.token !== tok || !f) return;
      u.arrowFor = f.id; log("pc", nm(u) + " carries an arrow with " + nm(f) + "'s name on it (" + esc(src) + ").");
    }
    if (k === "loose") {
      var foes = enemies(u), zs = ZS().filter(function (q) { return !foes.some(function (x) { return x.pos === q.i; }) && !feat(q.i, 0, "hazard"); }), nf = nearestFoe(u);
      if (!zs.length || !nf) return;
      var step = toward(nf, u).to, z2 = zs.some(function (q) { return q.i === step; }) ? step : zs.slice().sort(function (a, b) { return dist(a.i, nf.pos) - dist(b.i, nf.pos); })[0].i;
      if (me) {
        z2 = (await ask("Loose an arrow high over which band? It comes down on the first foe to walk in there, and it takes your interrupt.", zs.map(function (q) { return { label: q.name, text: bandName(dist(u.pos, q.i)) + " from " + u.name, v: q.i + 1 }; }).concat([{ label: "Hold the arrow", v: 0 }]))) - 1;
        if (G.token !== tok || z2 < 0) return;
      }
      u.intReady = false;
      G.traps.push({ by: u.id, z: z2, name: src, arrow: true, st: [], dmg: 0 });
      log("pc", nm(u) + " looses an arrow high over " + esc(ZS()[z2].name) + " (" + esc(src) + ").");
    }
  }
  // Cut Before the Bow: a Strike before the first round, for an action of your first turn
  async function cutFirst(u, me, tok) {
    var r0 = reachOf(u), fs = enemies(u).filter(function (f) { return band(u, f) <= r0 + 2 && u.F >= minWager(u, f); }).sort(function (a, b) { return band(a, u) - band(b, u) || gLeft(a) - gLeft(b); }), f = fs[0];
    if (!f || S(u, "Stunned") || canMove(u) && band(u, f) > r0) return;
    if (me) f = await askModal(u, "Cut Before the Bow", nm(u) + " can move up to two bands and Strike before the first round. Their first turn then has one action.", fs.map(function (x) { return { label: x.name, text: (secret(x) ? "" : "Defense " + defense(x, u) + ", ") + "Guard " + guardOf(x, u) + ", " + bandName(band(x, u)), v: x }; }).concat([{ label: "Wait", v: null }]));
    if (G.token !== tok || !f) return;
    var m = minWager(u, f), w = u.F;
    if (me) w = await askModal(u, "Cut Before the Bow: " + f.name, wagerIntro(u, f, m, u.F, ""), wagerChoices(u, f, m, u.F).concat([{ label: "Wait", v: 0 }]));
    if (G.token !== tok || !w) return;
    log("pc", nm(u) + " cuts before anyone has finished bowing (Cut Before the Bow).");
    G.turn = newTurnCtx(u, 0);
    for (var i = 0; i < 2 && band(u, f) > r0; i++) { await stepUnit(u, toward(u, f), "slip", true); if (G.token !== tok) return; }
    if (alive(u) && alive(f) && band(u, f) <= reachOf(u)) { T().struck = true; await strike(u, f, Math.min(w, u.F), { label: "Cut Before the Bow" }); }
    if (G.token !== tok) return;
    await settleScars();
    if (G.token !== tok) return;
    G.turn = null; u.slowStart = true;
    checkOver(); render();
  }
  async function gBefore(tok) {
    G.units.forEach(function (x) { if (x.side === "foe" && !S(x, "Concealed") && !(x.def && (x.def.concealed || x.def.invisible))) x.wasSeen = true; });
    var hs = heroes().filter(function (u) { return u.gp && u.gp.length && alive(u); });
    for (var i = 0; i < hs.length; i++) {
      var u = hs[i], me = u.ctrl === "me" && asks();
      if (lieutsOf(u).length) { await lieutSetup(u, me, tok); if (G.token !== tok) return; }
      u.facts = u.facts || {};
      var qs = {}; // one question each, however many abilities ask it
      u.gp.forEach(function (c) { if (c.x === "trig" && c.what === "ask" && !qs[c.ask]) qs[c.ask] = c.src; });
      for (var q = 0; q < ASKS.length; q++) {
        if (!qs[ASKS[q]]) continue;
        await gAsk(u, ASKS[q], qs[ASKS[q]], me, tok);
        if (G.token !== tok) return;
      }
      if (u.has["The Last Moon"] && gtag(u, "cursed")) { await lastMoon(u, me, tok); if (G.token !== tok) return; }
      if (gtag(u, "cutFirst")) { await cutFirst(u, me, tok); if (G.token !== tok) return; }
    }
  }

  // Terrible Sight: each foe it drops lets you Strike another, with the Flame you have left
  async function gChain(u, t, at, name, x) {
    var max = at.chain === "T" ? Math.max(2, u.T) : at.chain;
    for (var k = 1; k < max && !alive(t) && alive(u) && !G.over; k++) {
      var next = enemies(u).filter(function (f) { return band(u, f) <= gReach(u, at) && u.F >= minWager(u, f, !!at.ignGuard); });
      if (!next.length) { log("info", "No other foe in reach that " + nm(u) + " has the Flame to Strike (" + esc(name) + ")."); return; }
      var f = next[0], w = u.F;
      if (u.ctrl === "me") {
        if (next.length > 1) f = await askModal(u, name, nm(t) + " falls. Strike again?", next.map(function (q) { return { label: q.name, text: "Guard " + guardOf(q, u) + (secret(q) ? "" : ", Defense " + defense(q, u)), v: q }; }).concat([{ label: "Stop here", v: null }]));
        if (!f) return;
        var m = minWager(u, f, !!at.ignGuard);
        w = await askModal(u, name + ": " + f.name, wagerIntro(u, f, m, u.F, ""), wagerChoices(u, f, m, u.F, { gen: at }).concat([{ label: "Stop here", v: 0 }]));
        if (!w) return;
      }
      log("pc", nm(u) + " moves straight on to " + nm(f) + " (" + esc(name) + ").");
      await strike(u, f, w, Object.assign({}, x));
      t = f;
    }
  }
  // what an action ability does to you, your allies or your foes
  async function gEffects(u, t, fx, name, o) {
    // an amount with the Will die in it spends the die once, for the whole ability
    var will = null;
    function amt(v) {
      if (v === "TW" || v === "2TW") { if (will === null) will = spendWill(u); return (v === "2TW" ? 2 : 1) * (u.T || 1) + will; }
      return gv(v, u);
    }
    // a spell or a Word aimed at foes has to hit them: one d20, compared with
    // each foe's Defense (art.md, Casting). Harmless looks and contests of
    // will don't roll.
    var sp = afx(name) || {}, die = 0, landed = {}, moved = null, me = u.ctrl === "me" && asks();
    function lands(f, x) {
      if (!(sp.verb || sp.word) || x.contest || x.learn && !x.st && !x.dmg) return true;
      if (landed[f.id] !== undefined) return landed[f.id];
      var lead = !die; if (lead) { die = d(20); u.newNat = 0; }
      var ro = { nat: die, lead: lead, art: !!sp.verb, label: name, gname: name }, r = rollAttack(u, f, "gambit", ro);
      if (lead && u.newNat) die = u.newNat; // a reroll counts for everyone it's aimed at
      noteAttack(u, f, "gambit");
      log("roll", nm(u) + " uses " + esc(name) + " on " + nm(f) + ": " + r.txt + " — " + (r.hit ? "<b>hit</b>" : "miss") + ".");
      if (r.hit) noteHit(u, f); else gMissHurt(u, f, ro);
      return (landed[f.id] = r.hit);
    }
    function hurt(f, x) {
      var n = amt(x.dmg);
      if (!x.pierce) n = Math.max(0, n - armorOf(f));
      damage(f, n, u);
    }
    // a song helps each ally once a round, whoever sings it
    var ear = {};
    function heard(a) { if (!SONGS[name]) return true; if (ear[a.id] === undefined) ear[a.id] = hears(a, name); return ear[a.id]; }
    for (var i = 0; i < fx.length; i++) {
      var x = fx[i];
      if (x.x === "give" && x.what === "rescue") {
        var dn = (byId(o.ally) && byId(o.ally).down ? [byId(o.ally)] : heroes().filter(function (a) { return a.down && band(a, u) <= x.r; }))[0];
        if (!dn || u.F < x.n) { log("info", "No fallen ally in reach of " + esc(name) + "."); continue; }
        u.F -= x.n; dn.down = false; dn.HP = Math.ceil(dn.maxHP / (x.half ? 2 : 4)); dn.st = {};
        log("pc", nm(u) + " pulls " + nm(dn) + " back up from " + bandName(band(u, dn)) + " (" + dn.HP + " HP, " + esc(name) + ")."); moment(u.name + " rescued " + dn.name + ".");
        continue;
      }
      if (x.x === "give") {
        var who = x.who === "ally" ? [byId(o.ally) || gPickAlly(u, x)].filter(Boolean)
          : sideOf(u.side).filter(function (a) { return !a.crew && band(a, u) <= x.r && (x.who === "team" || a !== u); });
        // "two allies", or a second one for your Will die
        var most = x.count || 1;
        if (x.wn && o.spendWill) { most = x.wn; spendWill(u); }
        if (x.who === "ally" && most > 1 && who.length) {
          var more = sideOf(u.side).filter(function (a) { return !a.crew && band(a, u) <= x.r && who.indexOf(a) < 0 && (x.me || a !== u); }).sort(function (a, b) { return x.what === "act" ? b.F - a.F : (a.HP / a.maxHP) - (b.HP / b.maxHP); });
          who = who.concat(more.slice(0, most - who.length));
        }
        who = who.filter(heard);
        if (x.what === "act") {
          for (var ai = 0; ai < who.length && !G.over; ai++) {
            if (!alive(who[ai])) continue;
            var full = x.fullOnce && !u.gonce["full:" + name];
            if (full) u.gonce["full:" + name] = true;
            log("pc", nm(u) + " gives " + nm(who[ai]) + (full ? " a full turn" : " an action") + " now (" + esc(name) + ").");
            await giveTurn(who[ai], full ? 2 : 1, full);
          }
          continue;
        }
        if (x.what === "press" || x.what === "strike") {
          var al = who[0], ft = t && alive(t) ? t : al && nearestFoe(al);
          if (!al || !ft) { log("info", "No one is in reach of " + esc(name) + "."); continue; }
          // Collect: the second time each fight, a Strike instead of a Press
          var asStrike = x.what === "press" && name === "Point and Order" && gtag(u, "collect") && u.gonce["a:" + name] > 1 && al.F >= minWager(al, ft) && band(al, ft) <= reachOf(al, "strike");
          if (asStrike) { log("pc", nm(u) + " collects: " + nm(al) + " Strikes " + nm(ft) + " (" + esc(name) + ")."); await strike(al, ft, al.F, { label: name }); continue; }
          if (band(al, ft) > reachOf(al, x.what)) { log("info", nm(ft) + " is out of " + nm(al) + "'s reach (" + esc(name) + ")."); continue; }
          log("pc", nm(u) + " sends " + nm(al) + " in (" + esc(name) + ").");
          if (x.what === "press") await press(al, ft, { label: name, boons: x.n || 0, gen: name });
          else { await strike(al, ft, al.F, { label: name, dmg: x.dmg ? gv(x.dmg, u) : 0 }); if (x.dmg === "speed") u.speed = 0; }
          continue;
        }
        if (x.what === "skin") { await lendSkin(u, who[0]); continue; }
        if (x.what === "swap") {
          var sw = who[0];
          if (sw) { var p0 = u.pos; setCell(u, sw.pos); setCell(sw, p0); log("pc", nm(u) + " and " + nm(sw) + " swap places (" + esc(name) + ")."); }
          continue;
        }
        // Medicine Palm: a fallen doctor heals half, and Mercy goes to whoever needs it most
        var needy = who.slice().sort(function (a, b) { return a.HP / a.maxHP - b.HP / b.maxHP; })[0], half = function (n) { return sp.palm === 0 && (x.what === "hp" || x.what === "vig") ? palmHalf(u, n) : n; };
        who.forEach(function (a) {
          var n = half(amt(x.n));
          if (x.what === "vig" || x.what === "hp") n = given(a, u, n);
          if (x.what === "vig") { a.vig = Math.min(Math.max(a.vigmax || 0, n), a.vig + n); }
          else if (x.what === "def" && x.long) gHold(u, a, [{ x: "def", n: n }], "round2", name);
          else if (x.what === "def") { a.tempDef = (a.tempDef || 0) + n; a.gDefTill = u.id; }
          else if (x.what === "flame") addFlame(a, n);
          else if (x.what === "halo") addHalo(a, n);
          else if (x.what === "hp") a.HP = Math.min(a.maxHP, a.HP + n);
          else if (x.what === "clear") { var bs = Object.keys(a.st).filter(bad)[0]; if (bs) clearStatus(a, bs); if (x.pure) gHold(u, a, [{ x: "immune", st: ["Poisoned", "Dazed"] }], "round", "Pure Physician"); }
          else if (x.what === "clearSt") (x.st || []).forEach(function (st) { if (S(a, st)) clearStatus(a, st); });
          else if (x.what === "conceal") a.st.Concealed = { left: 99, keep: x.keep || 0 };
          else if (x.what === "fetch") { if (a.heldBy) releaseHold(a); setCell(a, u.pos); var b3 = Object.keys(a.st).filter(bad)[0]; if (b3) clearStatus(a, b3); }
          else if (x.what === "half") { a.halfBy = u.id; a.halfWhy = name; }
          else if (x.what === "zero") { a.zeroBy = u.id; a.zeroWhy = "flower of holy fire"; }
          if (sp.palm === 0 && sp.src === "Medicine Palm" && (x.what === "hp" || x.what === "vig") && a === needy) palmGift(u, a, x.what);
          if (x.also === "def1") gHold(u, a, [{ x: "def", n: 1 }], "next", name);
          if (x.also === "clearAll") Object.keys(a.st).filter(bad).forEach(function (b) { clearStatus(a, b); log("pc", nm(a) + " shakes off " + b + "."); });
          if (x.also === "clear") { var b2 = Object.keys(a.st).filter(bad)[0]; if (b2) { clearStatus(a, b2); log("pc", nm(a) + " shakes off " + b2 + "."); } }
        });
        var said = { vig: "gain " + half(amt(x.n)) + " vigor", def: "gain +" + amt(x.n) + " Defense until " + (x.long ? "the end of the next round" : esc(u.name) + "'s next turn"), flame: "gain " + amt(x.n) + " Flame",
          halo: "gain " + amt(x.n) + " Halo", hp: "regain " + half(amt(x.n)) + " HP", clear: "shake off a status", clearSt: "shake off " + (x.st || []).join(" and "),
          conceal: "become Concealed", fetch: "is swept up to Close and shakes off a status", half: "take half damage until " + esc(u.name) + "'s next turn", zero: "take no damage until " + esc(u.name) + "'s next turn" }[x.what];
        if (who.length) log("pc", nm(u) + " uses " + esc(name) + ": " + who.map(nm).join(", ") + " " + said + ".");
        else log("info", "No one is in reach of " + esc(name) + ".");
      } else if (x.x === "self") {
        if (x.w && !o.spendWill) continue;
        var n2 = x.w ? spendWill(u) : amt(x.n);
        if (x.what === "plant") { u.planted = true; log("pc", nm(u) + " plants the standard. Until they pull it up with their free move, they can't move, and they and allies at Close hold fast."); }
        else if (x.what === "mount") { var mh = Math.min(n2, u.mount.max - u.mount.HP); u.mount.HP += mh; log("pc", nm(u) + "'s mount regains " + mh + " HP (" + esc(name) + ")."); }
        else if (x.what === "remount") { u.mount.HP = Math.ceil(u.mount.max / 2); u.mount.up = true; u.mount.pos = u.pos; if (S(u, "Prone")) clearStatus(u, "Prone"); log("pc", nm(u) + "'s mount gets up one more time, and they're in the saddle (" + esc(name) + ")."); }
        else if (x.what === "ward") { u.ward = true; log("pc", nm(u) + "'s hardness stands out past the skin: until their next turn, sorcery does nothing to them or to allies within Short (" + esc(name) + ")."); }
        else if (x.what === "onestone") oneStone(u);
        else if (x.what === "undying") { u.undying = true; log("pc", nm(u) + " can't be defeated until this fight ends (" + esc(name) + ")."); }
        else if (x.what === "cursed") { u.nextCurse = (u.nextCurse || 0) + 1; log("pc", nm(u) + " takes a curse on their next attack (" + esc(name) + ")."); }
        else if (x.what === "vanish") { u.vanishTill = true; log("pc", nm(u) + " is gone: until their next turn nothing can target or harm them (" + esc(name) + ")."); }
        else if (x.what === "move" && x.tp && (x.wn || x.carry || x.team || x.one)) await gCarry(u, t, x, name, o);
        else if (x.what === "flame") { addFlame(u, n2); log("pc", nm(u) + " gains " + n2 + " Flame (" + esc(name) + ")."); }
        else if (x.what === "vig") { u.vig = Math.min(Math.max(u.vigmax || 0, n2), u.vig + n2); log("pc", nm(u) + " gains " + n2 + " vigor (" + esc(name) + ")."); }
        else if (x.what === "hp") { if (n2 < 0) damage(u, -n2, null); else { u.HP = Math.min(u.maxHP, u.HP + n2); log("pc", nm(u) + " regains " + n2 + " HP (" + esc(name) + ")."); } }
        else if (x.what === "conceal") { u.st.Concealed = { left: 99 }; log("pc", nm(u) + " is Concealed (" + esc(name) + ")."); }
        else if (x.what === "sink") { u.st.Concealed = { left: 99 }; u.sunk = true; log("pc", nm(u) + " sinks into the stone: Concealed, and nothing can push them until they move (" + esc(name) + ")."); }
        else if (x.what === "move") {
          if (x.tp && o.dest !== undefined && dist(u.pos, o.dest) <= n2) { var from = { c: u.pos, r: 0 }; setCell(u, o.dest); markShade(u, from); if (name === "Leap the Field") driftBands(u, dist(from.c, u.pos)); log("pc", nm(u) + " teleports to " + esc(ZS()[o.dest].name) + " (" + esc(name) + ")."); gtrig(u, "teleport", t, {}); }
          else if (x.tp && !o.dest && u.ctrl !== "me" && t) { var to = jumpToward(u, t, n2); if (to !== undefined && to !== u.pos) { var tf = u.pos; setCell(u, to); if (name === "Leap the Field") driftBands(u, dist(tf, to)); log("pc", nm(u) + " teleports toward " + nm(t) + " (" + esc(name) + ")."); gtrig(u, "teleport", t, {}); } }
          else { T().extraMove = (T().extraMove || 0) + n2; log("pc", nm(u) + " can move " + n2 + " band" + (n2 > 1 ? "s" : "") + " now, ignoring Withdraw (" + esc(name) + ")."); if (x.tp) gtrig(u, "teleport", t, {}); }
        }
        else if (x.what === "burn") { if (!burnSoul(u, n2, name)) return; }
        else if (x.what === "beg") begBowl(u);
        else if (x.what === "contempt") gainContempt(u, n2, name);
        else if (x.what === "bloom") { u.bloomOn = true; log("pc", "Until " + nm(u) + "'s next turn, no foe can move into the flower (" + esc(name) + ")."); }
        else if (x.what === "extraTurn") { G.extraTurn = u.id; u.extraBy = name; log("pc", nm(u) + " will take a full extra turn after this one (" + esc(name) + ")."); }
        else if (x.what === "gate") { u.gateOn = { curse: x.curse || 0 }; log("pc", nm(u) + " holds the gate: until their next turn, a foe that comes to Close with them stops there" + (x.curse ? " and takes a curse on its next attack" : "") + " (" + esc(name) + ")."); }
        else if (x.what === "sheathe") { u.firstStrike = true; u.nAtk = 0; u.resheathed = true; log("pc", nm(u) + " sheathes the blade: the next attack and Strike count as the first of the fight again (" + esc(name) + ")."); }
        else if (x.what === "regain") { var rk = "a:" + x.name; if (u.gonce[rk]) { u.gonce[rk]--; log("pc", nm(u) + " can use " + esc(x.name) + " again."); } }
        else if (x.what === "human") { var back = Math.min(Math.ceil(u.hide / 2), u.maxHP - u.HP); turnHuman(u); u.HP += back; log("pc", nm(u) + " pulls their own shape back on: +" + back + " HP, and not Dazed (" + esc(name) + ")."); }
        else if (x.what === "feed") { if (u.thirst) { u.thirst = Math.max(0, u.thirst - n2); log("pc", nm(u) + "'s weapon calms: Hunger " + u.thirst + " (" + esc(name) + ")."); } }
        else if (x.what === "taunt") { u.taunt = name; log("pc", nm(u) + " stands in the way: until their next turn, foes at Close to them take a curse on attacks against anyone else (" + esc(name) + ")."); }
      } else if (x.x === "foe") {
        // an extra that takes a foe if there is one in reach (Wrong Note)
        if (x.opt) {
          var ot = t && alive(t) && band(u, t) <= x.r && t.intReady ? t : enemies(u).filter(function (f) { return band(f, u) <= x.r && f.intReady; }).sort(function (a, b) { return b.T - a.T; })[0];
          if (ot && x.noInt) { ot.intReady = false; log("pc", nm(ot) + " loses its interrupt this round (" + esc(name) + ")."); }
          continue;
        }
        if (!t || !alive(t)) continue;
        if (x.if && !x.if.every(function (k) { return gcond(k, u, t, {}); })) { log("info", esc(name) + " does nothing to " + nm(t) + "."); continue; }
        if (x.learn === "terms") { t.terms = "read"; log("pc", nm(u) + " reads every contract and binding on " + nm(t) + ": your side knows the terms, and can force a breach for 2 Flame until the end of the fight (" + esc(name) + ")."); continue; }
        if (x.clearDebt) { t.owes[u.id] = 0; log("pc", nm(t) + " pays its Debt in blood."); }
        if (x.learn) gLearn(u, t, x.learn, name);
        if (!lands(t, x)) continue;
        if (x.contest && !(await contest(u, [t], name)).length) continue;
        if (x.turncoat) {
          // it goes for its own nearest ally, as far as one step
          var mate = turnMate(t);
          if (!mate) { log("info", nm(t) + " has no one of its own in reach to turn on."); continue; }
          if (x.perFoe) (t.bound = t.bound || {})[u.id + name] = 1;
          log("pc", nm(t) + (x.perFoe ? " forgets its friends and turns on " : " hears a voice it trusts and turns on ") + nm(mate) + " (" + esc(name) + ").");
          if (band(t, mate) > t.reach) setCell(t, toward(t, mate).to);
          if (t.F >= Math.max(1, guardOf(mate, t))) await strike(t, mate, t.F, {}); else await press(t, mate);
          await settleScars();
          continue;
        }
        if (x.puppet) {
          var pl = links(t.pos), pz3 = pl.filter(function (z) { return feat(z, 0, "hazard", t); })[0];
          if (pz3 === undefined) pz3 = pl.slice().sort(function (a, b) { return dist(a, u.pos) - dist(b, u.pos); })[0];
          if (me) pz3 = (await askModal(u, name, "Where does " + nm(t) + "'s body go?", pl.map(function (z) { var hzp = feat(z, 0, "hazard", t); return { label: ZS()[z].name, text: hzp ? "Into the " + hzp.name.toLowerCase() : bandName(dist(z, u.pos)) + " from you", v: z + 1 }; }), "kp-mgrid")) - 1;
          log("pc", nm(u) + " sees through " + nm(t) + "'s eyes and moves its body (" + esc(name) + ").");
          moveAway(t, u, 1, true, true, { c: pz3, r: 0 });
          await settleScars();
          continue;
        }
        if (x.drain) { var dq = Math.min(t.F, x.drain); t.F -= dq; log("pc", nm(t) + " loses " + dq + " Flame (" + esc(name) + ")."); }
        if (x.hatred) { t.hated = u.id; setStatus(t, "Hatred", x.turns || 1, u); log("pc", nm(t) + " gains Hatred of " + nm(u) + "."); }
        if (x.sunder) { t.sunder = (t.sunder || 0) + 9; log("pc", nm(t) + "'s armour crumbles: Armor 0 for the rest of the fight."); }
        if (x.disarm) disarm(t, u);
        if (x.unbind) dispel(u, t, true);
        if (x.brk) await gBreakThing(u, t, x, name);
        if (x.term) await setTerm(u, t, { till: x.term, out: x.out, turns: x.turns || 1 }, name);
        if (x.terms > 1 && t.term) t.term.what2 = t.term.what === "leave" ? u.id : "leave";
        if (x.pull === 1) { setCell(t, u.pos); log("pc", nm(u) + " pulls " + nm(t) + " to Close."); }
        if (x.path) {
          // Trample: through one zone after another, hitting whoever is in each
          var passed = band(u, t) === 0 ? enemies(u).filter(function (f) { return band(f, u) === 0; }) : [], stuck = canMove(u);
          if (stuck) log("info", nm(u) + " can't move: " + esc(stuck) + ".");
          for (var pi2 = 0; !stuck && pi2 < x.r && alive(u) && band(u, t) > 0; pi2++) {
            var at0 = u.pos;
            if (!await stepUnit(u, toward(u, t), "slip", true) || u.pos === at0) break;
            enemies(u).forEach(function (f) { if (band(f, u) === 0 && passed.indexOf(f) < 0) passed.push(f); });
          }
          u.passed = passed.map(function (f) { return f.id; });
          log("pc", nm(u) + " tramples through to " + esc(ZS()[u.pos].name) + ".");
        } else if (x.pull === -1) { setCell(u, t.pos); log("pc", nm(u) + " closes in on " + nm(t) + "."); }
        (x.st || []).forEach(function (st) { setStatus(t, st, st === "Concealed" || st === "Poisoned" ? 99 : x.turns || 1, u); });
        if ((x.st || []).some(function (st) { return S(t, st); })) log("pc", nm(t) + " is " + x.st.join(" and ") + " (" + esc(name) + ").");
        if (x.dmg) { log("pc", nm(u) + " uses " + esc(name) + " on " + nm(t) + "."); hurt(t, x); }
        if (x.push && alive(t) && !gpushImmune(t)) {
          if (t.heldBy === u.id) releaseHold(t);
          await gPush(t, u, x.push);
          var hz3 = x.hazx2 && alive(t) && featU(t, "hazard", t);
          if (hz3) { log("dmg", nm(t) + " lands hard in the " + esc(hz3.name.toLowerCase()) + ": double damage."); damage(t, Math.max(2, hz3.dmg || 2), u); }
        }
        if (x.hazDmg && alive(t) && featU(t, "hazard", t)) damage(t, gv(x.hazDmg, u), u);
      } else if (x.x === "foes") {
        var fs = x.pre && moved ? moved : x.at === "t" ? (t ? enemies(u).filter(function (f) { return band(f, t) <= x.r || x.wave && band(f, u) === band(t, u); }) : [])
          : x.path ? enemies(u).filter(function (f) { return (u.passed || []).indexOf(f.id) >= 0; })
          : enemies(u).filter(function (f) { return band(f, u) <= fxReach(u, name, x.r); });
        if (x.if) fs = fs.filter(function (f) { return x.if.every(function (k) { return gcond(k, u, f, {}); }); });
        if (x.contest) {
          var held = await contest(u, fs, name);
          if (x.cow) { held.forEach(function (f) { f.cowed = true; log("pc", nm(f) + " stops fighting until someone attacks it (" + esc(name) + ")."); }); fs.filter(function (f) { return held.indexOf(f) < 0; }).forEach(function (f) { setStatus(f, "Pacified", 1, u); if (S(f, "Pacified")) log("pc", nm(f) + " is Pacified."); }); continue; }
          fs = held;
        }
        fs = fs.filter(function (f) { return lands(f, x); });
        if (x.flamePer && fs.length) { var fpn = Math.min(x.max || 99, x.flamePer * fs.length); addFlame(u, fpn); log("pc", nm(u) + " gains " + fpn + " Flame (" + esc(name) + ")."); }
        if (x.unhide) sideOf(u.side).filter(function (a) { return band(a, u) <= x.r && S(a, "Hatred"); }).forEach(function (a) { a.hated = null; clearStatus(a, "Hatred"); log("pc", "The charm on " + nm(a) + " ends (" + esc(name) + ")."); });
        if (!fs.length) log("info", "No foe is in reach of " + esc(name) + ".");
        else if (x.dmg || x.noInt || x.curse) log("pc", nm(u) + " uses " + esc(name) + ": " + fs.map(nm).join(", ") + ".");
        for (var k = 0; k < fs.length; k++) {
          var f = fs[k];
          if (x.hatred) { f.hated = u.id; setStatus(f, "Hatred", 1, u); }
          (x.st || []).forEach(function (st) { setStatus(f, st, st === "Poisoned" ? 99 : x.turns || 1, u); });
          if (x.noInt) f.intReady = false;
          if (x.unhide) showUp(f, " (" + esc(name) + ")");
          if (x.drain) f.F = Math.max(0, f.F - x.drain);
          // Recite the Law: guilt, or a curse
          if (x.law) {
            var both = x.lawBoth && f.T < u.T, guilt = both || !f.guilty && !!byKey("angel") && f.F < 2 || !f.guilty && rnd() < 0.5;
            if (guilt) { f.guilty = true; log("pc", nm(f) + " spits on the law: <b>Guilty</b>."); }
            if (!guilt || both) { f.nextCurse = (f.nextCurse || 0) + 1; if (x.lawPac) setStatus(f, "Pacified", 1, u); log("pc", nm(f) + " hesitates: a curse on its next attack" + (x.lawPac ? ", and Pacified" : "") + "."); }
          }
          if (x.guard) f.pressHits += x.guard;
          if (x.vigPer) u.vig = Math.max(u.vig, Math.min(u.vigmax || 0, u.vig + x.vigPer));
          if (x.curse) f.nextCurse = (f.nextCurse || 0) + 1;
          if (x.dmg) hurt(f, x);
          if (x.push && alive(f) && !gpushImmune(f)) await gPush(f, u, x.push);
        }
        if (fs.length && (x.hatred || (x.st || []).length)) log("pc", fs.map(nm).join(", ") + (x.hatred ? (fs.length > 1 ? " gain" : " gains") + " Hatred of " + nm(u) : (fs.length > 1 ? " are " : " is ") + x.st.join(" and ")) + " (" + esc(name) + ").");
        if (fs.length && (x.guard || x.vigPer)) log("pc", (x.guard ? "Each loses " + x.guard + " Guard. " : "") + (x.vigPer ? nm(u) + " drinks it in: +" + x.vigPer * fs.length + " vigor." : ""));
        await settleScars();
      } else if (x.x === "mark") {
        if (t && alive(t)) { u.gmark = { id: t.id, edge: x.edge }; (x.st || []).forEach(function (st) { setStatus(t, st, 99, u); }); log("pc", nm(u) + " names " + nm(t) + ": +" + x.edge + " Edge on Strikes against it until it falls (" + esc(name) + ")."); }
      } else if (x.x === "trap") {
        setTrap(u, x, fx.filter(function (y) { return y.x === "trapFx"; })[0], name, o);
      } else if (x.x === "terrain") {
        var tfx = fx.filter(function (y) { return y.x === "terrainFx"; })[0];
        if (tfx && tfx.roll) tfx = Object.assign({ nat: d(20) }, tfx); // one roll, however many bands it covers
        // Reshape Ground: two features for a Red Hand, and one more for the Will die
        if (tfx && tfx.more) x = Object.assign({}, x, { count: (u.disc === "Red Hand" ? 2 : 1) + (o.spendWill && spendWill(u) ? 1 : 0) });
        await ironToGold(u, x, tfx, name, shapeGround(u, x, tfx, name, o, t), me);
        // a talent that shapes a second band, or every band next to it
        var again = x.field ? links(o.dest !== undefined ? o.dest : t ? t.pos : u.pos) : null;
        for (var ti = 1; ti < (again ? again.length + 1 : x.count || 1); ti++) {
          if (tfx && tfx.more && me) {
            var nx = await pickFeature(u, x, tfx, name, t, ti + 1);
            if (!nx) break;
            await ironToGold(u, x, tfx, name, shapeGround(u, x, tfx, name, nx, t), me);
            continue;
          }
          var pz2 = again ? again[ti - 1] : (groundPlans(u, x, tfx, t).filter(function (q) { return q.v > 0; })[0] || {}).z;
          if (pz2 !== undefined && groundPlans(u, x, tfx, t).some(function (q) { return q.z === pz2; })) await ironToGold(u, x, tfx, name, shapeGround(u, x, tfx, name, { dest: pz2 }, t), me);
        }
        await settleScars();
      } else if (x.x === "summon") {
        summon(u, x, name);
      } else if (x.x === "buff") {
        var bw = x.who === "self" ? [u] : x.who === "ally" ? [byId(o.ally) || (x.me ? u : gPickAlly(u, { r: x.r, me: x.me }))].filter(Boolean)
          : sideOf(u.side).filter(function (a) { return !a.crew && band(a, u) <= x.r && (x.who === "team" || a !== u); });
        bw = bw.filter(heard);
        bw.forEach(function (a) { gHold(u, a, x.fx, x.till, name); });
        if (bw.length) log("pc", nm(u) + " uses " + esc(name) + ": " + bw.map(nm).join(", ") + " " + gHoldSays(x.fx, u) + tillSays(x.till, u) + ".");
      } else if (x.x === "hex") {
        var hw2 = x.who === "foe" ? (t && alive(t) ? [t] : []) : enemies(u).filter(function (f) { return band(f, u) <= x.r; }), look = x.fx.some(function (f) { return f.x === "boonIn" || f.x === "feintLess" || f.x === "dmgIn" || f.x === "pierceIn" && f.n < 99; });
        hw2.filter(function (f) { return look || lands(f, x); }).forEach(function (f) { gHexPut(u, f, x, name); log("pc", nm(u) + " uses " + esc(name) + " on " + nm(f) + ": " + gHoldSays(x.fx, u) + tillSays(x.till, u) + "."); });
      } else if (x.x === "ward") {
        var wz = x.r ? (o.dest !== undefined ? o.dest : t ? t.pos : u.pos) : u.pos, zs = x.wide ? zonesIn(u, 1) : [wz];
        G.wards = (G.wards || []).filter(function (w) { return !(w.by === u.id && w.name === name); }).concat([{ by: u.id, z: zs, name: name, curse: x.curse || 0, boon: x.boon || 0, vig: gv(x.vig || 0, u), cover: !!x.cover, till: x.till, rd: G.round }]);
        log("pc", nm(u) + " uses " + esc(name) + " at " + zs.map(function (z) { return esc(ZS()[z].name); }).join(", ") + ": foes there take a curse on attacks" + (x.boon ? ", and allies get a boon" : "") + (x.vig ? ", and allies who start their turn there gain " + gv(x.vig, u) + " vigor" : "") + (x.cover ? " and cover" : "") + (x.till === "seen" ? " until one of them spends an action to see through it" : tillSays(x.till, u)) + ".");
      } else if (x.x === "scatter") {
        moved = enemies(u).filter(function (f) { return band(f, u) <= x.r; });
        for (var mi = 0; mi < moved.length; mi++) {
          var mf = moved[mi], far = ZS().slice().sort(function (a, b) { return dist(b.i, u.pos) - dist(a.i, u.pos); })[0].i, mz = far;
          if (me) mz = (await askModal(u, name + ": " + mf.name, "Fold it to which band?", ZS().map(function (z) { return { label: z.name, text: bandName(dist(z.i, u.pos)), v: z.i + 1 }; }), "kp-mgrid")) - 1;
          if (mf.heldBy) releaseHold(mf);
          setCell(mf, mz); log("pc", nm(mf) + " is folded to " + esc(ZS()[mz].name) + " (" + esc(name) + ").");
        }
      } else if (x.x === "swapTwo") {
        var s2 = byId(o.ally) || gPickAlly(u, { r: x.r, me: true, what: "swap" }) || u;
        if (!t || !alive(t)) continue;
        if (!(await contest(u, [t], name)).length) continue;
        if (t.heldBy) releaseHold(t);
        var sp0 = s2.pos; setCell(s2, t.pos); setCell(t, sp0);
        log("pc", nm(s2) + " and " + nm(t) + " trade places (" + esc(name) + ").");
        zoneEnter(t, s2.pos, sp0);
      } else if (x.x === "soldiers") {
        var sols = soldiersOf(u);
        for (var si = 0; si < sols.length; si++) for (var sb = 0; sb < sols[si].bodies && !G.over; sb++) { var sf = nearestFoe(sols[si]); if (sf && band(sf, sols[si]) <= 1) await strike(sols[si], sf, 0, { label: name, edge: u.T, noPay: true, noReact: true }); }
      } else if (x.x === "actAt") {
        var at2 = t && !givenDepth ? sideOf(u.side).filter(function (a) { return a !== u && !a.crew && a.pos === t.pos; }) : [];
        for (var q2 = 0; q2 < at2.length; q2++) { log("pc", nm(at2[q2]) + " moves while time stands still."); await giveTurn(at2[q2], 1); }
      } else if (x.x === "lend") {
        var bo = await pickAlly(u, name, 9, "Who learns it?"), ls = (u.gacts || []).filter(function (n) { return n !== name && !(afx(n) || {}).verb; });
        if (!bo || !ls.length) { log("info", "There's nothing to teach."); continue; }
        var ln = me ? await askModal(u, name, "Which one may " + nm(bo) + " use as their own?", ls.map(function (n) { return { label: n, text: TEXT[n] || "", v: n }; })) : ls[0];
        bo.gacts = (bo.gacts || []).concat([ln]);
        log("pc", nm(u) + " teaches " + nm(bo) + " " + esc(ln) + ": they can use it for the rest of the fight, with their own Flame.");
      }
    }
  }
  // Fox Voice: the ally a foe could turn on, one step away at most
  function turnMate(f) { return allies(f).filter(function (x) { return band(x, f) <= f.reach + 1; }).sort(function (a, b) { return band(a, f) - band(b, f); })[0]; }
  // what a lasting effect does, in a few words
  function gHoldSays(fx, u) {
    return fx.map(function (f) {
      var n = typeof f.n === "string" ? gv(f.n, u) : f.n;
      switch (f.x) {
        case "def": return "+" + n + " Defense";
        case "armor": return "+" + n + " Armor";
        case "edge": return "+" + n + " Edge";
        case "freeMove": return "a free move of two bands";
        case "nodiff": return "no Difficult ground";
        case "ignScale": return "Scale doesn't count against higher Tiers";
        case "ignGuard": return "Strikes that need no Guard";
        case "wall": return "foes can't attack the allies at Close";
        case "boonIn": return "+" + n + " boon" + (n > 1 ? "s" : "") + " on " + (f.uses ? "the next attack" : "attacks") + " against it";
        case "pierceIn": return (n >= 99 ? "the next hit ignores its Armor" : "attacks ignore " + n + " of its Armor");
        case "dmgIn": return "+" + n + " damage from " + esc(u.name) + "'s Strikes";
        case "feintLess": return "Feints against it cost " + n + " less Flame";
        case "aura": return f.what === "def" ? "+" + n + " Defense for allies at Close" : "";
        case "tag": return f.k === "mirror" ? "it can't tell friend from foe" : "";
      }
      return "";
    }).filter(Boolean).join(", ");
  }
  function tillSays(till, u) { return { next: " until " + esc(u.name) + "'s next turn", endnext: " until the end of " + esc(u.name) + "'s next turn", round: " this round", round2: " until the end of the next round", fight: " for the rest of the fight" }[till] || ""; }
  // Learning about a foe: what's on its stat card, said out loud
  function gLearn(u, t, what, name) {
    t.read = what === "moves" ? (t.read && t.read !== "moves" ? "all" : "moves") : what === "stats" || t.read === "moves" ? "all" : "stats";
    var f = t.def || {}, sig = f.sig ? "Signature: " + f.sig.name + ". " + (f.sig.text || "") : "No Signature.";
    log("pc", nm(u) + " reads " + nm(t) + " (" + esc(name) + "): " + esc(what === "moves" ? sig + " " + (t.moves || "") : "HP " + t.HP + ", Defense " + t.Def + ", Guard " + guardOf(t, u) + ", Armor " + armorOf(t) + ", Flame " + t.F + ". " + (what === "stats" ? t.moves || "" : "")));
  }
  // BREAK: a weapon (−1 Edge, once for each foe), a piece of armour (−x.brk Armor) or a feature of the scene
  function breakable(t, n) {
    var opts = [], ft = featsAt(t.pos).filter(function (f) { return f.type !== "conceal"; })[0];
    if (!t.brokenW && t.edge > 0) opts.push({ label: "Its weapon", text: "−1 Edge for the fight", v: "w" });
    if (armorOf(t) > 0) opts.push({ label: "Its armour", text: "−" + (n || 1) + " Armor for the fight", v: "a" });
    if (ft) opts.push({ label: "The " + ft.name.toLowerCase(), text: featLabel(ft) + " at " + ZS()[t.pos].name, v: "f", ft: ft });
    return opts;
  }
  async function gBreakThing(u, t, x, name) {
    var opts = breakable(t, x.brk), has = function (v) { return opts.some(function (o) { return o.v === v; }); };
    if (!opts.length) { log("info", "There's nothing left to break."); return; }
    var pick = u.ctrl === "me" && asks() && opts.length > 1 ? await askModal(u, name, "What breaks?", opts) : has("f") && featU(t, "cover", t) ? "f" : has("a") ? "a" : opts[0].v;
    if (pick === "w") { t.brokenW = true; t.edge -= 1; log("pc", nm(t) + "'s weapon breaks: −1 Edge for the fight (" + esc(name) + ")."); }
    else if (pick === "a") { t.sunder = (t.sunder || 0) + Math.min(x.brk, armorOf(t)); log("pc", nm(t) + "'s armour breaks: Armor " + (secret(t) ? "−" + x.brk : armorOf(t)) + " (" + esc(name) + ")."); }
    else breakFeat(u, t, [opts.filter(function (o) { return o.v === "f"; })[0].ft.type], name);
  }
  // teleports that take company, or go farther for your Will die
  async function gCarry(u, t, x, name, o) {
    var n = x.n, me = u.ctrl === "me" && asks(), who = [u], close = pressAllies(u);
    if (x.wn && o.spendWill) { spendWill(u); n = x.wn; }
    if (x.team) who = who.concat(close);
    else if (x.one) {
      var wo = gtag(u, "roomForOne") && close.length && me ? await askModal(u, name, "Take an ally at Close with you?", [{ label: "Ride alone", v: null }].concat(close.map(function (a) { return { label: a.name, v: a }; }))) : null;
      if (wo) who.push(wo);
    }
    else if (x.wally && o.spendWill && close.length) {
      var wc = me ? await askModal(u, name, "Take an ally at Close with you?", close.map(function (a) { return { label: a.name, v: a }; }).concat([{ label: "Go alone", v: null }])) : close.filter(bloodied)[0];
      if (wc) who.push(wc);
    } else if (x.carry && close.length && me) who = [await askModal(u, name, "Who does it carry?", [u].concat(close).map(function (a) { return { label: a === u ? "You" : a.name, v: a }; }))];
    var z = o.dest !== undefined && dist(u.pos, o.dest) <= n ? o.dest : t ? jumpToward(u, t, n) : u.pos;
    if (z === u.pos) { log("info", "There's nowhere to go."); return; }
    who.forEach(function (a) { if (a.heldBy) releaseHold(a); if (a.planted) pullUp(a); setCell(a, z); gtrig(a, "teleport", t, {}); });
    log("pc", who.map(nm).join(", ") + (who.length > 1 ? " are" : " is") + " at " + esc(ZS()[z].name) + " in an instant (" + esc(name) + ").");
  }

  // ------------------------------------------------------------ one-off mechanics
  // Traps and lines set on a zone, ground that changes shape, summoned
  // helpers, Marked foes, holds and a bow drawn over several actions: the
  // abilities the rules reader turns into trap, terrain, summon, markFoe,
  // holdDmg/holdPush, gate and draw records.

  // zones within r of u, for an ability aimed at a band
  function zonesIn(u, r) { return ZS().filter(function (z) { return dist(u.pos, z.i) <= r; }).map(function (z) { return z.i; }); }
  function trapsOf(u) { return (G.traps || []).filter(function (tr) { return tr.by === u.id && !tr.arrow && !tr.boom; }); }
  // where the computer sets a trap: where the nearest foe will come in (its
  // next step toward us), or the zone it stands in for a trap that also
  // springs on the way out
  function trapZone(u, x, fx2) {
    var f = nearestFoe(u);
    if (!f) return u.pos;
    if (fx2 && fx2.leave && dist(u.pos, f.pos) <= x.r) return f.pos;
    if (x.line || band(u, f) === 0) return dist(u.pos, f.pos) <= x.r ? (band(u, f) === 0 ? u.pos : f.pos) : u.pos;
    var st = toward(f, u).to, best = dist(u.pos, st) <= x.r ? st : u.pos;
    return best;
  }
  function setTrap(u, x, fx2, name, o) {
    var y = Object.assign({}, x, fx2 || {});
    var z = o.dest !== undefined && dist(u.pos, o.dest) <= x.r ? o.dest : trapZone(u, x, fx2);
    var tr = { by: u.id, z: z, name: name, line: !!y.line, st: y.st || [], dmg: y.dmg || 0, leave: !!y.leave, hold: !!y.hold, stop: !!y.stop, every: !!y.every, till: !!y.till, across: !!y.across };
    G.traps = (G.traps || []).filter(function (q) { return !(q.by === u.id && q.name === name && q.line); });
    var max = 1 + (u.gp ? Math.max(0, gsum(u, "traps", null, null, {}).n - 1) : 0), mine = trapsOf(u).filter(function (q) { return !q.line; });
    if (!tr.line && mine.length >= max) { var old = mine[0]; G.traps.splice(G.traps.indexOf(old), 1); log("info", nm(u) + "'s old trap at " + esc(ZS()[old.z].name) + " is taken up."); }
    G.traps.push(tr);
    log("pc", nm(u) + (tr.line ? " cuts a line across " : " sets a trap at ") + esc(ZS()[z].name) + " (" + esc(name) + ")" + (tr.line ? ": until their next turn, a foe that crosses it or attacks across it is hurt and stopped." : "."));
  }
  // a foe moved into zone z (from zone `from`): traps, lines and gates
  function zoneEnter(u, from, z) {
    if (!alive(u) || u.side !== "foe" || from === z) return;
    var stop = false;
    (G.traps || []).slice().forEach(function (tr) {
      var by = byId(tr.by);
      if (!by || !alive(by) || !alive(u) || G.traps.indexOf(tr) < 0) return;
      if (tr.z !== z && !(tr.leave && tr.z === from)) return;
      // Nowhere to Hide: the arrow comes down (settleScars looses it, once the move is done)
      if (tr.arrow) { G.traps.splice(G.traps.indexOf(tr), 1); G.falling = (G.falling || []).concat([{ by: tr.by, id: u.id }]); return; }
      log("pc", nm(u) + (tr.line ? " crosses " + nm(by) + "'s line" : " springs " + nm(by) + "'s trap") + " (" + esc(tr.name) + ").");
      if (!tr.every) G.traps.splice(G.traps.indexOf(tr), 1);
      if (tr.boom) { BAG.boom(tr); return; }
      if (tr.dmg) damage(u, gv(tr.dmg, by), by);
      if (!alive(u)) return;
      tr.st.forEach(function (st) {
        setStatus(u, st, tr.hold ? 99 : 1, by);
        if (st === "Immobile" && u.st.Immobile && tr.hold) u.st.Immobile.trap = true;
      });
      if (tr.st.length) log("info", nm(u) + " is " + tr.st.join(" and ") + (tr.hold ? " until it spends an action" : "") + ".");
      if (tr.stop || tr.st.indexOf("Immobile") >= 0) stop = true;
    });
    // Hold the Gate: a foe that comes to Close with you stops there
    var gate = null, gx = null;
    sideOf("pc").forEach(function (p) {
      if (gate) return;
      gx = p.gp && p.gp.length ? gmatch(p, "gate", null, null, {})[0] : null;
      if (dist(p.pos, z) <= (gx && gx.r || 0) && (p.gateOn || gx)) gate = p;
    });
    if (gate && alive(u)) {
      stop = true; log("pc", nm(gate) + " holds the gate: " + nm(u) + " stops there" + (gate.gateOn && gate.gateOn.curse ? ", and takes a curse on its next attack" : "") + ".");
      if (gate.gateOn && gate.gateOn.curse) u.nextCurse = (u.nextCurse || 0) + 1;
      if (gx && gx.flame) { addFlame(gate, gx.flame); log("pc", nm(gate) + " gains " + gx.flame + " Flame (" + esc(gx.src) + ")."); }
    }
    if (stop && alive(u) && G.turn) u.stopNo = G.turn.no;
  }
  // a foe attacks across a line: it takes the line's damage
  function lineAttack(a, t) {
    if (!alive(a) || a.side !== "foe" || !G.traps || a.pos === t.pos) return;
    G.traps.forEach(function (tr) {
      if (!tr.across || tr.z === a.pos || dist(a.pos, tr.z) + dist(tr.z, t.pos) !== dist(a.pos, t.pos)) return;
      var by = byId(tr.by);
      if (!by || !alive(by) || !alive(a)) return;
      log("pc", nm(a) + " attacks across " + nm(by) + "'s line (" + esc(tr.name) + ")."); damage(a, gv(tr.dmg, by), by);
    });
  }

  // the field: add or remove a feature (cover, high ground, difficult, hazard)
  var FEAT_NAME = { cover: "Raised stone", high: "Raised ground", difficult: "Broken ground", hazard: "Jagged rubble" };
  function groundPlans(u, x, fx2, t) {
    var out = [], zs = x.here ? [u.pos] : zonesIn(u, x.r);
    var foesAt = function (z) { return enemies(u).filter(function (f) { return f.pos === z; }); };
    var pcsAt = function (z) { return sideOf(u.side).filter(function (p) { return p.pos === z; }); };
    zs.forEach(function (z) {
      var fs = featsAt(z);
      if (x.op === "add" && (x.types.length > 1 || x.prone || x.name)) {
        var ok = x.types.some(function (ty) { return !fs.some(function (f) { return f.type === ty; }); }) || x.prone || x.roll && foesAt(z).length;
        if (ok) out.push({ z: z, op: "add", types: x.types, v: foesAt(z).length * 3 - pcsAt(z).length * (x.prone || x.types.indexOf("hazard") >= 0 ? 4 : 0) + (x.here ? 2 : 0) + (x.types.indexOf("hazard") >= 0 && x.lingering ? foesAt(z).length * 2 : 0), label: "Make " + ZS()[z].name + " " + x.types.map(function (ty) { return FEAT[ty].label.toLowerCase(); }).join(" and ") });
        return;
      }
      x.types.forEach(function (ty) {
        var has = fs.filter(function (f) { return f.type === ty; })[0];
        if (has && x.op !== "add") {
          // take cover or high ground away from foes, a hazard or difficult ground away from us
          var v = ty === "cover" || ty === "high" ? foesAt(z).length * 3 - pcsAt(z).length * 2 : pcsAt(z).length * 3 - foesAt(z).length;
          out.push({ z: z, op: "remove", f: has, v: v, label: "Remove the " + has.name.toLowerCase() + " (" + featLabel(has).toLowerCase() + ") at " + ZS()[z].name });
        }
        if (!has && x.op !== "remove") {
          var v2 = ty === "cover" || ty === "high" ? pcsAt(z).length * 3 - foesAt(z).length * 2 + (z === u.pos ? 1 : 0) : foesAt(z).length * 3 - pcsAt(z).length * 4;
          out.push({ z: z, op: "add", types: [ty], v: v2, label: "Add " + FEAT[ty].label.toLowerCase() + " at " + ZS()[z].name });
        }
      });
    });
    return out.sort(function (a, b) { return b.v - a.v; });
  }
  // another feature to change: which band, then what
  async function pickFeature(u, x, fx2, name, t, n) {
    var plans = groundPlans(u, x, fx2, t), zs = plans.map(function (p) { return p.z; }).filter(function (z, i, all) { return all.indexOf(z) === i; });
    if (!plans.length) return null;
    var z = await askModal(u, name, "Change feature " + n + " of " + x.count + ": at which band?", zs.map(function (q) { return { label: ZS()[q].name, text: bandName(dist(q, u.pos)), v: q + 1 }; }).concat([{ label: "No more", v: null }]), "kp-mgrid");
    if (!z) return null;
    var here = plans.filter(function (p) { return p.z === z - 1; });
    return { dest: z - 1, mode: (await askModal(u, name, ZS()[z - 1].name, here.map(function (p, i) { return { label: p.label, v: i + 1 }; }))) - 1 };
  }
  // Iron to Gold (Red Hand): what you unmake can turn into something else at the same band, as the same change
  async function ironToGold(u, x, fx2, name, pl, me) {
    if (!pl || pl.op !== "remove" || x.op !== "any" || u.disc !== "Red Hand") return;
    var plans = groundPlans(u, Object.assign({}, x, { types: x.types.filter(function (ty) { return ty !== pl.f.type; }) }), fx2, null).filter(function (p) { return p.z === pl.z && p.op === "add"; });
    var i = me ? await askModal(u, "Iron to Gold", "Turn it into something else, as part of the same change?", plans.map(function (p, k) { return { label: p.label, v: k + 1 }; }).concat([{ label: "Leave it empty", v: null }])) : plans[0] && plans[0].v > 0 ? 1 : 0;
    if (i) shapeGround(u, { r: x.r, op: "add", types: plans[i - 1].types }, null, "Iron to Gold", { dest: pl.z });
  }
  // returns the change it made
  function shapeGround(u, x, fx2, name, o, t) {
    var plans = groundPlans(u, x, fx2, t);
    if (o.dest !== undefined) plans = plans.filter(function (p) { return p.z === o.dest; });
    var pl = plans.filter(function (p, i) { return o.mode === undefined ? i === 0 : String(i) === String(o.mode); })[0] || plans[0];
    if (!pl) { log("info", "Nothing to shape in reach (" + esc(name) + ")."); return; }
    var z = ZS()[pl.z];
    if (x.fst) enemies(u).filter(function (f) { return f.pos === pl.z; }).forEach(function (f) { x.fst.forEach(function (st) { setStatus(f, st, 1, u); if (S(f, st)) log("pc", nm(f) + " is " + st + " (" + esc(name) + ")."); }); });
    if (x.clear) sideOf(u.side).filter(function (a) { return a.pos === pl.z; }).forEach(function (a) { x.clear.forEach(function (st) { if (S(a, st)) { clearStatus(a, st); log("pc", nm(a) + " is no longer " + st + "."); } }); });
    if (pl.op === "remove") {
      z.feats = z.feats.filter(function (f) { return f !== pl.f; });
      log("pc", nm(u) + " unmakes the " + esc(pl.f.name.toLowerCase()) + " at " + esc(z.name) + " (" + esc(name) + ").");
      return pl;
    }
    var foesOnly = fx2 && fx2.foesOnly ? sideOf("pc").map(function (p) { return p.key; }) : null;
    if (x.wst && o.spendWill) { spendWill(u); enemies(u).filter(function (f) { return f.pos === pl.z; }).forEach(function (f) { x.wst.forEach(function (st) { setStatus(f, st, 1, u); if (S(f, st)) log("pc", nm(f) + " is " + st + " (" + esc(name) + ")."); }); }); }
    pl.types.forEach(function (ty) {
      if ((z.feats || []).some(function (f) { return f.type === ty && !f.until; })) return;
      var f = { type: ty, name: x.name || FEAT_NAME[ty], by: name };
      if (ty === "hazard") { f.dmg = 2; if (x.lingering) f.tags = ["lingering"]; }
      if (ty === "cover") f.grade = x.name === "Wall" ? "heavy" : "light";
      if (foesOnly) f.immune = foesOnly;
      z.feats = (z.feats || []).concat([f]);
    });
    log("pc", nm(u) + " uses " + esc(name) + ": " + esc(z.name) + " is now " + pl.types.map(function (ty) { return ty === "hazard" ? "a hazard" : FEAT[ty].label.toLowerCase(); }).join(" and ") + (foesOnly ? " for foes" : "") + ".");
    fx("scene", { zone: pl.z, ev: pl.types.indexOf("hazard") >= 0 && x.lingering ? "fire" : "collapse", text: (x.lingering ? "🔥 " : "🪨 ") + (x.name || FEAT_NAME[pl.types[0]]) });
    if (x.prone) G.units.filter(function (q) { return q !== u && q.pos === pl.z && alive(q) && !q.crew; }).forEach(function (q) { setStatus(q, "Prone", 1, u); if (S(q, "Prone")) log("info", nm(q) + " is knocked Prone."); });
    // Quicksand: one roll against each foe's Defense, and only those it beats go down
    if (fx2 && fx2.roll) enemies(u).filter(function (f) { return f.pos === pl.z; }).forEach(function (f) {
      var r = rollAttack(u, f, "gambit", { nat: fx2.nat, label: name, gname: name });
      noteAttack(u, f, "gambit");
      log("roll", nm(u) + "'s " + esc(name) + " against " + nm(f) + ": " + r.txt + " — " + (r.hit ? "<b>it's caught</b>" : "it keeps its footing") + ".");
      if (!r.hit) return;
      fx2.roll.forEach(function (st) { setStatus(f, st, 1, u); });
      var on = fx2.roll.filter(function (st) { return S(f, st); });
      if (on.length) log("pc", nm(f) + " is " + on.join(" and ") + " (" + esc(name) + ").");
    });
    return pl;
  }
  // a Strike that breaks the ground: remove one feature at the target's band
  function breakFeat(u, t, types, name) {
    var z = ZS()[t.pos], f = (z.feats || []).filter(function (q) { return types.indexOf(q.type) >= 0 && featsAt(t.pos).indexOf(q) >= 0; })[0];
    if (!f) return;
    z.feats = z.feats.filter(function (q) { return q !== f; });
    var haz = u.gp && gflag(u, "breakHaz") && f.type !== "hazard";
    if (haz) z.feats = z.feats.concat([{ type: "hazard", name: "Shattered " + f.name.toLowerCase(), dmg: 2, by: name }]);
    log("pc", nm(u) + " breaks the " + esc(f.name.toLowerCase()) + " at " + esc(z.name) + " (" + esc(name) + ")" + (haz ? ": it's a hazard now." : "."));
  }

  // summoned helpers: paper soldiers that Press for you, an illusory double
  function summon(u, x, name) {
    if (x.what === "beast") { packRise(u, x.n, name); return; }
    (u.summons || []).forEach(function (id) { var o0 = byId(id); if (o0 && o0.summon === x.what && alive(o0)) { o0.gone = true; log("info", nm(o0) + " fold away."); } });
    var paper = x.what === "paper", shade = x.what === "shade", lord = shade && gtag(u, "shadeLord");
    var c = baseUnit({ key: "summon-" + x.what, side: "pc", ctrl: "ai", kind: "mob", name: u.name + (paper ? "'s paper soldiers" : shade ? "'s shade" : "'s double"), T: u.T,
      Def: paper ? 8 + u.T : u.Def, armor: 0, guard: 1, edge: 0, hit: paper ? (u.hit || 0) : 0, F: 0, reach: 0, has: {}, crew: true, summon: x.what, owner: u.id, vigmax: 0 });
    if (shade) { c.Def = 8 + u.T; c.hit = u.hit || 0; c.lordly = lord; c.until = lord ? 0 : G.round + 1; }
    c.bodies = c.startBodies = x.n; c.thr = 99; c.maxHP = c.HP = 1;
    setCell(c, u.pos);
    G.units.push(c);
    u.summons = (u.summons || []).filter(function (id) { return alive(byId(id)); }).concat([c.id]);
    log("pc", nm(u) + " uses " + esc(name) + ": " + (shade ? "a shade rises at " + esc(u.name) + "'s side" + (lord ? " for the rest of the fight." : " until the end of the next round.") : paper ? x.n + " paper soldiers unfold (one hit each; they Press on " + esc(u.name) + "'s turn and the Flame goes to " + esc(u.name) + ")." : "an illusory double steps out (a foe that attacks it loses 1 Flame)."));
  }
  // the soldiers' turn, right after their summoner's: close in and Press
  async function summonTurns(u) {
    var list = (u.summons || []).map(byId).filter(function (c) { return c && alive(c) && (c.summon === "paper" || c.summon === "shade" || c.summon === "beast"); });
    for (var i = 0; i < list.length && !G.over; i++) {
      if (list[i].until && G.round > list[i].until) { list[i].gone = true; log("info", nm(list[i]) + " sinks back into the ground."); continue; }
      var c = list[i], ca = aimOf(c), t = ca && ca.side === "foe" && alive(ca) && band(ca, c) <= 1 ? ca : nearestFoe(c);
      if (!t) return;
      var prev = G.turn;
      G.turn = newTurnCtx(c, 2);
      log("turn", nm(c) + (c.summon === "shade" ? " drifts forward." : c.summon === "beast" ? " lopes forward." : " rustle forward."));
      if (band(c, t) > 0 && !canMove(c)) { var st = bestStep(c, t); if (st) { G.turn.moved = true; await stepUnit(c, st, "move"); } }
      if (band(c, t) > 0 && !canMove(c)) { var st2 = bestStep(c, t); if (st2) { G.turn.acts--; await stepUnit(c, st2, "sprint"); } }
      // a shade that serves its lord wagers their Tier; mastered soldiers wager their maker's Flame
      var strikes = c.lordly && u.T >= guardOf(t, c) || c.summon === "paper" && gtag(u, "paperStrike") && u.F >= guardOf(t, c) + 2;
      if (band(c, t) === 0 && alive(c) && alive(t)) {
        if (strikes) { var sw = c.lordly ? u.T : Math.max(1, guardOf(t, c)); if (!c.lordly) { u.F -= sw; gainHalo(u); } await strike(c, t, sw, { noPay: true, label: c.summon === "shade" ? "Grave Strike" : "Paper Strike" }); }
        else await press(c, t, { label: c.summon === "shade" ? "Grave Press" : c.summon === "beast" ? "Turned Press" : "Paper Press" });
      }
      endTurn(c);
      G.turn = prev;
      render();
    }
  }

  // Marked foes: the toughest foe, the first time; another when it drops
  function markFoe(u, why) {
    var foes = enemies(u).filter(function (f) { return f.id !== u.gmarked; });
    if (!foes.length) return;
    var q = foes.filter(function (f) { return f.kind !== "mob"; }).sort(function (a, b) { return b.T - a.T || b.HP - a.HP; })[0] || foes[0];
    var old = byId(u.gmarked); if (old && old.st.Marked) delete old.st.Marked;
    u.gmarked = q.id; q.st.Marked = { left: 99, src: u.id };
    log("pc", nm(u) + " marks " + nm(q) + why + ".");
  }
  // a hit that ends a stance, mark or summoned thing on the target
  function dispel(u, t, unbind, all) {
    if (t.summon) { log("pc", nm(u) + " cuts the thread: " + nm(t) + " is gone."); defeat(t, u); return; }
    var buffs = ["Guarded", "Ready", "Concealed"].filter(function (s) { return t.st[s]; });
    if (buffs.length) { (all ? buffs : [buffs[0]]).forEach(function (b) { delete t.st[b]; if (b === "Ready") t.readyOn = null; log("pc", nm(t) + " loses " + b + "."); }); if (all) { t.tempDef = 0; t.halfBy = null; } }
    else if (t.tempDef || t.halfBy) { t.tempDef = 0; t.halfBy = null; log("pc", nm(t) + "'s protection is cut away."); }
    else if (!unbind) log("info", nm(t) + " has nothing to cut.");
    if (unbind && alive(t)) { setStatus(t, "Stunned", 1, u); if (t.F) log("pc", nm(t) + " loses all its Flame and is Stunned."); t.F = 0; }
  }
  // the ally an ability helps when no one was picked: whoever needs it most
  function gPickAlly(u, x) {
    var list = sideOf(u.side).filter(function (a) { return !a.crew && band(a, u) <= x.r && (x.me || a !== u); });
    var need = function (a) {
      if (x.what === "flame" || x.what === "halo") return -a.F;
      if (x.what === "clear") return -Object.keys(a.st).filter(bad).length;
      if (x.what === "press" || x.what === "strike") return -a.F + (G.turn && a.acted ? 5 : 0);
      if (x.what === "swap") return bloodied(a) ? 0 : 1;
      return (a.HP + a.vig) / a.maxHP;
    };
    return list.sort(function (a, b) { return need(a) - need(b); })[0] || null;
  }

  // one button for each generic active in a character's loadout
  function gAvail(u, t, name) {
    var s = afx(name), at = gatk(u, name, t), cost = gCost(u, name, t);
    var hush = (at.art || s.verb || s.word) && S(u, "Sealed") && !gtag(u, "castSealed");
    var base = first(gOnceWhy(u, name), gFreeAct(u, name) ? "" : needAct(), cost && u.F < cost ? "needs " + cost + " Flame" : "", s.miles && (u.miles || 0) < s.miles ? "needs " + s.miles + " Mile" + (s.miles > 1 ? "s" : "") : "", name === "Song for the Fallen" && G.fallenSong ? "once a fight for the whole party" : "", hush ? "Sealed" : "");
    if (base) return base;
    if (s.palm === 0 && u.oath === "broken") return OATHLESS;
    if (s.beast && !u.beast) return "only as the beast";
    if (name === "The Pack" && !bittenDead(u).length) return "no foe you've Bitten has dropped";
    if (s.src === RIDER && u.mount && !riding(u) && !FOOTED[name]) return "only in the saddle";
    if (name === "Get Up, Old Friend" && !(u.mount && u.mount.HP <= 0)) return "your mount isn't wrecked";
    if (name === "Patch It Up" && u.mount.HP >= u.mount.max) return "your mount isn't hurt";
    if (burnOf(u, name)) { var noBurn = burnWhy(u, burnOf(u, name)); if (noBurn) return noBurn; }
    if (at.halo6 && !haloLit(u, 6)) return "needs Halo 6";
    if (at.eachFoe && t && u.gonce["ef:" + name + t.id]) return "once a fight against each foe";
    if (at.kind === "rush") return first(foeTarget(t), pressSlot(), T().moved ? "uses your free move, already spent" : "", canMove(u), !at.slip && slowU(u) ? "can't charge out of Difficult ground" : "", t && band(u, t) === 0 ? "already at Close" : t && band(u, t) > Math.max(gReach(u, at), rushBands(u)) ? "too far: it moves " + (gReach(u, at) > 1 ? ["", "", "two", "three", "four"][gReach(u, at)] + " bands" : "one band") : "", featU(u, "difficult") && !at.slip && slowU(u) ? "can't charge out of Difficult ground" : "", gNeedWhy(u, t, at));
    if (!at.kind) {
      var fx = gfx(u, name).filter(function (x) { return !x.opt; });
      if (givenDepth && givesAct(fx)) return "you're using an action someone gave you";
      var area = fx.filter(function (x) { return x.x === "foes" && x.at === "t"; })[0];
      if (area) return first(foeTarget(t), t && band(u, t) > fxReach(u, name, area.rng) ? "out of reach (" + bandName(fxReach(u, name, area.rng)) + ")" : "");
      var foe = fx.filter(function (x) { return x.x === "foe" || x.x === "mark" || x.x === "swapTwo" || x.x === "hex" && x.who === "foe"; })[0];
      var fr0 = foe && foe.r !== undefined ? fxReach(u, name, foe.r) : 4;
      if (foe && !(foe.x === "foe" && foe.if && fx.some(function (x) { return x.x === "foes"; }))) return first(foeTarget(t, true), t && band(u, t) > fr0 ? "out of reach (" + bandName(fr0) + ")" : "", foe.perFoe && t && (t.bound || {})[u.id + name] ? "once a fight for each foe" : "", foe.turncoat && foe.if && t && !gcond("tBitten", u, t, {}) ? "only a foe you've Bitten" : "", foe.turncoat && t && !turnMate(t) ? "no friend of its own in reach" : "", foe.brk && t && !breakable(t).length ? "nothing left to break" : "", foe.if && t && foe.if.indexOf("below:0") >= 0 && t.T > u.T ? "only a foe of your Tier or lower" : "", foe.learn === "terms" && t && (t.terms || t.breachBy) ? "its terms are known" : "", foe.if && t && foe.if.indexOf("tOwes") >= 0 && !owed(t, u) ? "it owes you no Debt" : "", foe.turncoat && t && !turnMate(t) ? "it has no ally in reach to turn on" : "", foe.need && t && !foe.need.some(function (st) { return st === "held" ? t.heldBy === u.id : S(t, st); }) ? (foe.need[0] === "held" ? "only against a foe you're holding" : "only against a " + foe.need.join(" or ") + " foe") : "");
      var rsc = fx.filter(function (x) { return x.x === "give" && x.what === "rescue"; })[0];
      if (rsc) return first(u.F >= rsc.n ? "" : "needs " + rsc.n + " Flame", heroes().some(function (a) { return a.down && band(a, u) <= rsc.r; }) ? "" : "no fallen ally in reach");
      var trp = fx.filter(function (x) { return x.x === "trap" || x.x === "terrain"; })[0];
      if (trp && trp.x === "terrain" && !groundPlans(u, trp, null, t).length) return "nothing to shape in reach";
      if (fx.some(function (x) { return x.x === "self" && x.what === "sheathe"; }) && u.firstStrike && !u.nAtk) return "your blade is already sheathed";
      if (fx.some(function (x) { return x.x === "self" && x.what === "plant"; }) && u.planted) return "already planted";
      if (fx.some(function (x) { return x.x === "self" && x.what === "sink"; })) return u.form !== "Gem Skin" ? "only in Gem Skin" : u.sunk ? "already in the stone" : featU(u, "cover", u) || featU(u, "high") ? "" : "no stone feature at your band";
      if (u.form !== "Gem Skin" && fx.some(function (x) { return x.what === "ward" || x.what === "onestone" || x.what === "skin"; })) return "only in Gem Skin";
      if (fx.some(function (x) { return x.what === "onestone"; }) && !canWear(u, 1).length) return "no ally in reach without a gem skin";
      if (fx.some(function (x) { return x.what === "skin"; }) && !canWear(u, lendReach(u)).length) return "no ally in reach without a gem skin";
      if (fx.some(function (x) { return x.x === "scatter"; }) && !enemies(u).some(function (f) { return band(f, u) <= 2; })) return "no foe within Medium";
      if (fx.some(function (x) { return x.x === "lend"; }) && !pressAlliesAny(u)) return "no ally to teach";
      if (fx.some(function (x) { return x.x === "self" && x.what === "move" && x.tp; })) { var tw = canMove(u, true); if (tw) return tw; }
      var give = fx.filter(function (x) { return x.x === "give" && x.who === "ally"; })[0];
      if (give && give.what !== "skin" && !sideOf(u.side).some(function (a) { return !a.crew && band(a, u) <= give.r && (give.me || a !== u); })) return "no ally in reach";
      if (SONGS[name] && !sideOf(u.side).some(function (a) { return !a.crew && a !== u && alive(a) && band(a, u) <= fx[0].r && !a.roundFlags["song:" + name]; })) return "no ally in reach who hasn't heard it this round";
      return "";
    }
    var reach = gReach(u, at);
    var slot = at.kind === "press" ? pressSlot() : strikeSlot();
    if (at.water && !sceneWater()) return "there's no water here";
    var why = first(foeTarget(t), slot, t && band(u, t) > reach ? "out of reach" : "", gNeedWhy(u, t, at), at.tp !== undefined ? canMove(u, true) : "");
    if (why) return why;
    if (at.kind === "strike" && gunEmpty(u, t)) return EMPTY;
    if (at.allIn) return "";
    if (at.autoW) return gv(at.autoW, u) >= guardOf(t, u) ? "" : "its wager of " + gv(at.autoW, u) + " is below Guard " + guardOf(t, u);
    if (at.kind === "strike") return wagerOk(u, t, !!at.ignGuard, undefined, at.guardMinus);
    if (at.kind === "gambit" && t && t.kind === "mob" && (at.st || []).indexOf("Exposed") >= 0 && at.st.length === 1) return "a mob can't be Exposed";
    return "";
  }
  // a pool, a cistern, a canal, rain
  function sceneWater() {
    var wet = /water|river|canal|pool|cistern|rain|fountain|well\b|bath|sea\b|barge|dock|flood/i;
    return G.enc.map.bg === "water" || ZS().some(function (z) { return wet.test(z.name) || (z.feats || []).some(function (f) { return wet.test(f.name || ""); }); });
  }
  function pressAlliesAny(u) { return allies(u).some(function (a) { return !a.crew; }); }
  function gKind(s) {
    var at = s.atk;
    if (at && at.kind === "gambit") return "gambit";
    if (at) return "attack";
    var fx = s.fx || [];
    if (fx.some(function (x) { return x.x === "give" || x.x === "buff" || x.x === "lend"; })) return "support";
    if (fx.some(function (x) { return x.x === "self" && (x.what === "move"); })) return "move";
    if (fx.some(function (x) { return x.x === "self"; })) return "support";
    return "util";
  }
  // what an action read from the rules asks for: whom or where it's aimed, and its slot
  function genParts(name) {
    var s = afx(name), at = s.atk || {};
    var give = (s.fx || []).filter(function (x) { return (x.x === "give" || x.x === "buff") && x.who === "ally" && x.what !== "rescue" || x.x === "swapTwo"; })[0];
    if (give && give.x === "swapTwo") give = Object.assign({ me: 1 }, give);
    var zone = (s.fx || []).filter(function (x) { return (x.x === "trap" || x.x === "terrain") && !x.here || x.x === "ward" && x.r || x.x === "self" && x.what === "move" && x.tp; })[0];
    return { gkind: gKind(s), picker: give ? "gally" : zone ? "gzone" : undefined, gzone: zone || null, gr: give ? give.r : 0, gme: give ? !!give.me : false, slot: s.slot || (at.kind === "press" ? "Press" : at.kind ? "Strike" : "Action") };
  }
  var GEN_TEXT = {};
  function registerGen() {
    Object.keys(HEROES).forEach(function (k) {
      var h = HEROES[k];
      if (!h.custom && !h.lootKit) return;
      if (!h.custom) h = h.lootKit; else nameSpells(h);
      var texts = {};
      ((h.plan && h.plan.actions) || []).forEach(function (x) { texts[x.name] = x.text; });
      h.loadout.concat(h.abil).forEach(function (name) {
        var s = afx(name);
        if (HAND[name] && !OWN[name] || !genUsable(s)) return;
        // (a Boss's Lieutenant can use what the Boss knows, prepared or not)
        if (h.loadout.indexOf(name) < 0 && !(s.slot === "Free" && (s.g === "r" || s.pas)) && !s.side && h.abil.indexOf("Lieutenant") < 0) return;
        GEN_TEXT[name] = (texts[name] || GEN_TEXT[name] || "") + (s.s === "part" ? " (Play mode does part of this; the rest is shown in the log for you to apply.)" : "");
        if (actionById(ownId(name))) return;
        var at = s.atk || {};
        var g = genParts(name);
        // what the Will die buys: damage (Cut spells), or a rider the spell names
        var wfx = (s.fx || []).some(function (x) { return x.wn || x.w || x.wst || x.x === "terrainFx" && x.more; }), wtext = at.willDecl ? "it counts as Declared" : wfx ? "see the spell's text" : "";
        ACTIONS.push({
          id: ownId(name), label: name, textId: name, gname: name, group: "abil", gen: true, gkind: g.gkind, cost: s.c ? function (u) { return u && u.gp ? gCost(u, name, aimOf(u)) : s.c; } : 0, art: !!at.art,
          will: !!s.verb && (at.kind === "strike" && (!!at.art || !!at.willDecl) || at.term === "W" || wfx), wtext: wtext,
          wager: at.kind === "strike" && !at.allIn && !at.autoW, picker: g.picker, gzone: g.gzone, gr: g.gr, gme: g.gme,
          show: function (u) { return !!u.gacts && u.gacts.indexOf(name) >= 0; },
          avail: function (u, t) { return gAvail(u, t, name); },
          run: async function (u, t, o) { await gRun(u, t, o || {}, name); }
        });
        TEXT[name] = GEN_TEXT[name];
        SLOTS[ownId(name)] = g.slot;
      });
    });
  }

  // the computer playing your own character: its loadout actives, simply
  async function aiGeneric(u, t, phase) {
    if (phase === "strike" && u.gacts && t) for (var q = 0; q < u.gacts.length; q++) { var qa = gatk(u, u.gacts[q], t); if (qa.kind === "strike" && (qa.allIn ? u.F >= 3 : qa.autoW) && !T().struck && await aiDo(u, ownId(u.gacts[q]), t, {})) return true; }
    if (phase === "press" && !T().pressed && u.gp && gflag(u, "healPress") && pressAllies(u).concat(healSelfLeft(u) ? [u] : []).some(function (a) { return bloodied(a) && a.vig < (a.vigmax || 0); }) && await aiDo(u, "Mending Press", t)) return true;
    if (!u.gacts || !u.gacts.length) return false;
    for (var i = 0; i < u.gacts.length; i++) {
      var name = u.gacts[i], s = afx(name), at = gatk(u, name), k = at.kind;
      // with two actions and more Flame than the cap allows, an ordinary Rush and then a full Strike hits harder
      if (phase === "rush" && k === "rush" && t && at.cap && (T().acts > 1 && u.F > gCap(u, at) || guardOf(t, u) > gCap(u, at) + 1)) continue;
      if (phase === "rush" && k === "rush" && !T().pressed && await aiDo(u, ownId(name), t)) return true;
      if (phase === "press" && k === "press" && !T().pressed && await aiDo(u, ownId(name), t)) return true;
      if (name === "Tsunami" && !tideFull(u)) continue; // keep it for a crowd
      if (at.unleash && (u.thirst || 0) < 2) continue; // keep the Hunger until it's worth spending
      if (phase === "strike" && k === "strike" && !T().struck && u.F >= Math.max(1, guardOf(t, u)) && await aiDo(u, ownId(name), t, { wager: u.F, spendWill: u.will >= 3 })) return true;
      if (k === "gambit" && s.palm === 2 && u.oath === "kept") continue; // the computer keeps its oath
      if (phase === "gambit" && k === "gambit" && !T().struck && !goneQuiet() && !(at.st || []).every(function (x) { return S(t, x); }) && await aiDo(u, ownId(name), t)) return true;
      // an action that hurts or hinders foes (most spells): once a turn, when a foe is in its reach
      if (phase === "blast" && !k && burnOf(u, name) && !aiBurns(u, t, name)) continue;
      if (phase === "blast" && !k && t && !T().used["gb:" + name]) {
        var bx = gfx(u, name).filter(function (x) { return (x.x === "foe" || x.x === "foes") && (x.dmg || (x.st || []).length || x.noInt || x.sunder || x.unbind || x.law || x.brk && breakable(t).length || x.term && !t.term && !(x.perFoe && (t.bound || {})[u.id + name]) || x.learn === "terms" && !t.terms && !t.breachBy && t.kind !== "mob" && mateReady(u)) && (!x.if || x.if.every(function (k0) { return gcond(k0, u, t, {}); })) || x.x === "scatter" && foesAtClose(u).length > 1; })[0];
        var some = bx && (bx.x === "foe" ? band(u, t) <= bx.r && !(bx.st || []).every(function (st) { return S(t, st); }) || !!bx.dmg
          : bx.x === "scatter" ? true : bx.at === "t" ? band(u, t) <= bx.rng : enemies(u).some(function (f) { return band(f, u) <= bx.r; }));
        // a status alone isn't worth giving up a Strike the character can make now
        var canStrike = !T().struck && band(u, t) <= reachOf(u) && u.F >= Math.max(1, guardOf(t, u));
        if (some && !bx.dmg && canStrike) some = false;
        if (bx && bx.contest && goneQuiet()) some = false; // it keeps being resisted: save the Flame for a Strike
        if (some && (s.c || 0) <= u.F) { T().used["gb:" + name] = true; if (await aiDo(u, ownId(name), t)) return true; }
      }
      if (phase === "support" && !k) {
        var fx = gfx(u, name), need = false;
        fx.forEach(function (x) {
          if (x.x === "give" && (x.what === "hp" || x.what === "vig")) need = need || sideOf(u.side).some(function (a) { return !a.crew && band(a, u) <= x.r && bloodied(a); });
          if (x.x === "give" && x.what === "clear") need = need || sideOf(u.side).some(function (a) { return !a.crew && a !== u && band(a, u) <= x.r && Object.keys(a.st).some(bad); });
          if (x.x === "give" && x.what === "def") need = need || foesAtClose(u).length > 0;
          if (x.x === "give" && x.what === "flame") need = need || !SONGS[name] || sideOf(u.side).some(function (a) { return !a.crew && a !== u && band(a, u) <= x.r && a.F < 8; });
          if (x.x === "self" && (x.what === "flame")) need = need || u.F < 3;
          if (x.x === "self" && (x.what === "vig" || x.what === "hp")) need = need || x.n !== "-T" && bloodied(u);
          if (x.contest && goneQuiet() || x.learn === "terms") return;
          if (x.unhide) { need = need || enemies(u).some(function (f) { return band(f, u) <= x.r && (S(f, "Concealed") || f.def && f.def.invisible && !(f.lit >= G.round)); }); return; }
          if ((x.x === "foe" || x.x === "foes" || x.x === "mark" || x.x === "hex") && t) need = true;
          if (x.x === "buff") need = need || foesAtClose(u).length > 0 || x.till === "fight" && x.r > 0;
          if (x.x === "ward") need = need || (x.r ? enemies(u).some(function (f) { return band(f, u) <= x.r; }) : foesAtClose(u).length > 0);
          if (x.x === "lend") need = true;
          if (x.x === "self" && x.what === "vanish") need = need || bloodied(u) && foesAtClose(u).length > 0;
          if (x.x === "self" && x.what === "ward") need = need || enemies(u).some(function (f) { return f.F >= 3 && isSorcery(f, "strike", {}); });
          if (x.x === "self" && x.what === "onestone") need = need || canWear(u, 1).filter(function (a) { return armorOf(a) < 2 && foesAtClose(a).length; }).length > 1;
          if (x.x === "self" && x.what === "contempt") need = need || contemptMax(u) - contemptOf(u) >= 2 && prideForm(u) && !bloodied(u);
          if (x.x === "self" && x.what === "undying") need = need || bloodied(u);
          if (x.x === "self" && x.what === "mount") need = need || u.mount.HP <= u.mount.max / 2;
          if (x.x === "self" && x.what === "remount") need = true;
          var near = sideOf(u.side).filter(function (a) { return !a.crew && a !== u && band(a, u) <= (x.r || 0); });
          if (x.x === "give" && x.what === "halo") need = need || near.length > 0;
          if (x.x === "give" && x.what === "rescue") need = need || heroes().some(function (a) { return a.down && band(a, u) <= x.r; });
          if (x.x === "give" && (x.what === "press" || x.what === "strike")) need = need || (!!t && near.some(function (a) { return band(a, t) <= reachOf(a, x.what); }));
          if (x.x === "give" && x.what === "act") need = need || near.some(function (a) { return foesAtClose(a).length > 0 || a.F >= 3; });
          if (x.x === "give" && x.what === "clearSt") need = need || near.concat([u]).some(function (a) { return (x.st || []).some(function (st) { return S(a, st); }); });
          if (x.x === "give" && x.what === "conceal") need = need || (bloodied(u) && !S(u, "Concealed"));
          if (x.x === "give" && x.what === "half") need = need || near.some(function (a) { return foesAtClose(a).length > 0; });
          if (x.x === "self" && x.what === "taunt") need = need || (foesAtClose(u).length > 0 && near.length > 0);
          if (x.x === "give" && x.what === "zero") need = need || near.concat([u]).filter(function (a) { return bloodied(a); }).length > 0;
          if (x.x === "self" && x.what === "sink") need = need || foesAtClose(u).length > 0;
          if (x.x === "self" && x.what === "conceal") need = need || (bloodied(u) && !S(u, "Concealed"));
          if (x.x === "self" && x.what === "move" && x.tp) need = need || (!!t && band(u, t) > reachOf(u));
        });
        if (bloodied(u) && fx.some(function (x) { return x.x === "self" && x.n === "-T"; })) need = false; // it costs HP they can't spare
        if (need && await aiDo(u, ownId(name), t)) return true;
      }
    }
    return false;
  }

  // the computer and the one-off abilities: summon when none are out, set a
  // trap or shape the ground when it helps, draw the bow before a Strike
  async function aiOneOffs(u, t) {
    if (!u.gacts || !t) return;
    for (var i = 0; i < u.gacts.length && T().acts > 0; i++) {
      var name = u.gacts[i], s = afx(name), fx = gfx(u, name);
      if (s.atk || (s.c || 0) > u.F || T().used["g1:" + name]) continue;
      var sm = fx.filter(function (x) { return x.x === "summon"; })[0], tp = fx.filter(function (x) { return x.x === "trap"; })[0], tr = fx.filter(function (x) { return x.x === "terrain"; })[0];
      var go = false;
      if (sm) go = !(u.summons || []).some(function (id) { var c = byId(id); return c && alive(c) && c.summon === sm.what; });
      if (tp) go = goneQuiet() ? false : tp.line ? band(u, t) === 1 && !trapsOf(u).some(function (q) { return q.line; }) : trapsOf(u).filter(function (q) { return !q.line; }).length === 0 && band(u, t) >= 1;
      if (tr) { var pl = groundPlans(u, tr, null, t)[0]; go = !!pl && pl.v >= 3; }
      if (fx.some(function (x) { return x.x === "self" && x.what === "gate"; })) go = foesAtClose(u).length === 0 && sideOf("pc").some(function (p) { return p !== u && !p.crew && band(p, u) <= 1; });
      if (fx.some(function (x) { return x.x === "self" && x.what === "plant"; })) go = foesAtClose(u).length > 0 && pressAllies(u).length > 0;
      if (fx.some(function (x) { return x.x === "self" && x.what === "sheathe"; })) go = !u.firstStrike && !T().struck && T().acts >= 2;
      // one a turn, and not at the cost of an attack: only when the Flame won't
      // make a Strike yet or the foe is still far off (a summon is always worth it)
      if (!go || T().used.g1 || (!sm && u.F >= Math.max(1, guardOf(t, u)) && band(u, t) <= reachOf(u) + 1)) continue;
      T().used["g1:" + name] = true;
      if (await aiDo(u, ownId(name), t, {})) T().used.g1 = true;
    }
    if (u.planted && !foesAtClose(u).length && !T().moved) { pullUp(u); T().moved = true; }
  }

  function spendWill(u) {
    var w = u.will || 0, keep = w > 1 && u.wordNow && gtagRec(u, "wordWill");
    if (keep) { onceUse(u, keep); log("pc", nm(u) + "'s Will die stays at " + w + " (" + esc(keep.src) + ")."); return w; }
    u.will = 1; if (w && u.tpl === "white") T().extraMove = (T().extraMove || 0) + 1; return w; }

  function afterPress(u) { if (u.has && u.has["Half-Step"] && alive(u)) T().halfStep = 1; }

  async function doHeroStrike(u, t, w, o) {
    o = o || {};
    if (u.tpl === "angel" && o.holy) { u.once.holy = true; o.ignoreArmor = true; log("pc", nm(u) + "'s Strike burns with holy fire: it ignores Armor."); }
    if (o.ignoreGuard) { o.ignoreScale = true; if (u.tpl === "hunter" || u.clanFirst) { if (u.clanFirst && S(u, "Concealed")) u.clanFirst = false; u.unseen = false; } }
    // House-Sized Boulder: what you throw catches everyone around the target
    var near = [];
    if (!o.area && !o.gen && band(u, t) >= 1 && (u.atags || []).indexOf("Thrown") >= 0 && gtag(u, "boulder")) {
      near = enemies(u).filter(function (f) { return f !== t && band(f, t) === 0; });
      if (near.length && !(u.ctrl === "me" && asks() ? await askModal(u, "House-Sized Boulder", "Throw it to burst over " + [t].concat(near).map(nm).join(", ") + ", for half damage each?", [{ label: "Burst", v: true }, { label: "Only " + t.name, v: null }]) : near.length >= 2 || t.kind === "mob")) near = [];
      if (near.length) { o.area = true; o.half = true; log("pc", "It lands like a house."); }
    }
    var allDecl = near.length && gtag(u, "areaDecl") && w === u.F;
    var r0 = await strike(u, t, w, o), hits = r0 && r0.hit ? 1 : 0;
    for (var i = 0; i < near.length; i++) if (alive(near[i]) && alive(u)) { var r1 = await strike(u, near[i], w, { label: o.label, area: true, half: true, noPay: true, unpaid: true, declared: allDecl }); if (r1 && r1.hit) hits++; }
    if (near.length && hits >= 2 && gtag(u, "bladesDrink")) drinkBlades(u, hits);
    if (u.has && u.has["Two Steps"] && u.has["Half-Step"] && alive(u) && G.turn && G.turn.u === u) T().halfStep = 1;
  }

  async function signature(u, t, o) {
    T().acts--;
    u.halo = 0;
    log("sig", nm(u) + " uses their Signature: <b>" + esc(u.sig) + "</b>.");
    await pause(500);
    if (u.sig === "Bladeless Cut") { T().struck = true; await strike(u, t, o.wager, { label: "Bladeless Cut", ignoreArmor: true, ignCover: true, noClash: true }); }
    else if (u.sig === "Sparrow Pecks the Ox") { T().struck = true; await strike(u, t, Math.max(0, o.wager || 0), { label: "Sparrow Pecks the Ox", ignoreScale: true, onHit: function (x) { setStatus(x, "Prone", 1, u); setStatus(x, "Stunned", 1, u); log("pc", nm(x) + " is knocked down and Stunned."); } }); }
    else if (u.sig === "That's Our Boss!") { setStatus(t, "Immobile", 1, u); if (t.kind !== "mob") setStatus(t, "Exposed", 1, u); G.bossPile = t.id; lackeysOf(u).forEach(function (c) { setCell(c, t.pos, rowOf(t)); }); log("pc", "The crew piles onto " + nm(t) + ": Immobile and Exposed, and every Press against it this round gives double Flame."); }
    else if (u.sig === "Pillar of Basalt") { u.pillar = true; log("pc", "A pillar of basalt rises around " + nm(u) + ": Strikes on allies at Close hit him instead, at half damage."); }
    else if (u.sig === "Cut the Moment") { G.extraTurn = u.id; log("pc", nm(u) + " cuts the moment: an extra turn follows this one."); }
    else if (u.sigGeneric) { T().struck = true; await strike(u, t, Math.max(1, o.wager || 0), { label: u.sig, ignoreGuard: true, ignoreScale: true, ignoreArmor: true, edge: u.T }); }
    else if (u.sig === "The Empty One Watches") { T().struck = true; u.vanished = { wager: o.wager || u.F }; log("pc", nm(u) + " vanishes from the fight."); T().acts = 0; }
    else { log("hand", esc(u.sig) + ", by hand: " + esc((HEROES[u.key] && HEROES[u.key].sigText) || SIGTEXT[u.sig] || "")); if (u.ctrl === "me") await handFix(u, t); }
  }

  async function reappear(u) {
    var v = u.vanished; u.vanished = null;
    var q = byId(u.quarry);
    if (!alive(q)) { log("info", nm(u) + " reappears; the Quarry is gone."); return; }
    setCell(u, q.pos, rowOf(q));
    var w = Math.min(v.wager, u.F);
    log("pc", nm(u) + " appears at Close to " + nm(q) + " and Strikes, counting the wager twice.");
    await strike(u, q, w, { label: "The Empty One Watches", doubleWager: true, ignoreScale: true });
  }

  // Free move: one band toward/away. Withdrawing from Close costs an action
  // instead of the free move. Half-Step and the Will rider give extra moves
  // that ignore Withdraw. Seo's Fold Space makes the free move a teleport.
  // your own move on your turn, which Undo can take back
  // Imperceptible Speed: Seo's one band a round, between turns
  function seoSpeed(to) {
    var seo = byKey("white");
    if (!seo || !alive(seo) || seo.roundFlags.speed || !mineU(seo)) return;
    if (NET.guest) { NET.act({ k: "speed", to: to }); return; }
    seo.roundFlags.speed = true; G.turn = newTurnCtx(seo, 0);
    stepUnit(seo, { to: to }, seo.T >= 2 ? "teleport" : "slip").then(function () { log("pc", nm(seo) + (seo.T >= 2 ? " teleports" : " moves") + " with imperceptible speed."); conviction(seo); G.turn = null; render(); });
  }
  async function heroMove(u, dir) {
    if (NET.guest) { NET.act({ k: "move", to: dir.to, two: !!UI.moveTwo, sel: UI.sel }); return; }
    var z = ZS()[dir.to], snap = snapshot("move" + (z ? " to " + z.name : ""));
    await freeMove(u, dir);
    dropIfIdle(snap);
    render();
  }
  function gflagSafe(u, x) { return !!(u.gp && u.gp.length) && gflag(u, x); }
  function moveBands(u) { var n = 1; if (u.gp && u.gp.length) gmatch(u, "freeMove", null, null, {}).forEach(function (c) { n = Math.max(n, c.n); }); return n; }
  // the second band of a two-band free move: Withdraw and Difficult ground still stop it
  function canMoreMove(u, c, hunt) { return !!(G.turn.moreMove > 0) && (!holders(u).length || !!hunt || u.role === "skirmisher" || gflagSafe(u, "freeWithdraw")) && (!slowU(u) || !!(hunt && hunt.diff)); }
  async function freeMove(u, dir) {
    var t = T();
    var leaving = holders(u).length > 0;
    var fold = u.tpl === "white";
    var how, steps = 1;
    if (u.planted && !t.moved) { t.moved = true; pullUp(u); render(); return; }
    if (S(u, "Prone") && !t.moved) { clearStatus(u, "Prone"); t.moved = true; log("info", nm(u) + " stands up."); render(); return; }
    if (!t.moved && !fold && !t.halfStep && canMove(u)) { log("info", nm(u) + " can't move: " + canMove(u) + "."); render(); return; }
    var np = nextCell(u, dir), diffWhy, inb = onBoard(np.c, np.r), hunt = inb && !fold ? pursues(u, np.c) : null;
    if (leaving && !fold && t.halfStep) { t.halfStep = 0; how = "slip"; }
    else if (!t.moved) {
      if (fold) { how = "teleport"; steps = (dir.two === undefined ? UI.moveTwo : dir.two) ? 2 : 1; t.moved = true; }
      else if (leaving && !hunt && u.role !== "skirmisher" && !(u.gp && gflag(u, "freeWithdraw"))) {
        if (t.acts < 1) { log("info", "Withdrawing from Close costs an action, and you have none left."); render(); return; }
        diffWhy = !canMove(u) && inb && diffNeed(u, np, "move", 1);
        if (diffWhy) { log("info", esc(diffWhy) + "."); render(); return; }
        t.acts--; how = "move"; log("info", nm(u) + " Withdraws (1 action instead of the free move).");
      } else {
        diffWhy = !canMove(u) && inb && !(hunt && hunt.diff) && diffNeed(u, np, "move");
        if (diffWhy) { log("info", esc(diffWhy) + "."); render(); return; }
        how = "move"; t.moved = true;
      }
      if (how === "move" && !canMove(u) && inb) {
        if (!(hunt && hunt.diff)) payDiff(u, np, "move");
        how = "paid";
        t.moreMove = moveBands(u) - 1; // Fingertip Push, Flight: the free move covers two bands
      }
    }
    else if (t.halfStep) { t.halfStep = 0; how = "slip"; }
    else if (t.extraMove) { t.extraMove--; how = "slip"; }
    else if (canMoreMove(u, np.c, hunt)) { t.moreMove--; how = "paid"; }
    else return;
    if (canMove(u, how === "teleport", how === "slip")) { render(); return; }
    for (var i = 0; i < steps; i++) await stepUnit(u, dir, how === "paid" ? "move" : how, how === "paid");
    // Land Kicking: the step after Rain of Heels ends in one more Press
    if (t.landPress && how === "slip" && alive(u)) {
      t.landPress = 0;
      var lk = foesAtClose(u), lt = lk.indexOf(aimOf(u)) >= 0 ? aimOf(u) : lk[0];
      if (lt) { var lr = await press(u, lt, { label: "Land Kicking" }); if (lr.hit) t.pressHits++; }
    }
    render();
  }

  // ------------------------------------------------------------ AI: heroes
  // the neighbouring zone that gets u closest to t, avoiding hazards and
  // zones it can't pay to enter; null if no step gets closer
  // steps from every zone to t's zone without crossing a hazard u would avoid
  // (a straight line can run into a dead end round a hazard or a wall)
  function walkDist(u, to) {
    var d = {}, q = [to]; d[to] = 0;
    while (q.length) {
      var c = q.shift();
      links(c).forEach(function (n) {
        if (d[n] !== undefined || (feat(n, 0, "hazard", u) && n !== u.pos)) return;
        d[n] = d[c] + 1; q.push(n);
      });
    }
    return d;
  }
  // three rounds with nobody hurt: a hazard cuts the map in two and both sides are
  // waiting (or somebody is standing in it), so the computer's characters go through it
  function goneQuiet() { return G.round - (G.lastHurt || 0) > 3; }
  function bestStep(u, t, blocked, how) {
    var stale = goneQuiet();
    var best = null, wd = stale ? {} : walkDist(u, t.pos), bd = wd[u.pos] !== undefined ? wd[u.pos] : band(u, t), bscore = 99;
    links(u.pos).forEach(function (c) {
      if (blocked && blocked({ c: c, r: 0 })) return;
      var haz = feat(c, 0, "hazard", u) && !featU(u, "hazard", u);
      if (haz && !stale) return;
      if (how && diffNeed(u, { c: c, r: 0 }, how)) return;
      var nb = wd[c] !== undefined ? wd[c] : dist(c, t.pos);
      var score = nb * 10 + (haz ? 5 : 0) + (feat(c, 0, "difficult", u) ? 3 : 0) + (feat(c, 0, "cover") ? -1 : 0);
      if (nb < bd && score < bscore) { bscore = score; best = { to: c }; }
    });
    return best;
  }
  // the zone within n steps of u that is closest to t (for teleports)
  function jumpToward(u, t, n) {
    var best = u.pos, bs = 1e9;
    ZS().forEach(function (z) {
      if (dist(u.pos, z.i) > n || feat(z.i, 0, "hazard", u)) return;
      var sc = dist(z.i, t.pos) * 10 + dist(u.pos, z.i);
      if (sc < bs) { bs = sc; best = z.i; }
    });
    return best;
  }
  function nearestFoe(u) {
    var foes = enemies(u);
    if (!foes.length) return null;
    var prey = preyOf(u); if (prey && prey.side !== u.side) return prey;
    var q = u.quarry && alive(byId(u.quarry)) ? byId(u.quarry) : null;
    foes.sort(function (a, b) {
      var sa = band(a, u) * 3 + (bloodied(a) ? -2 : 0) + (a.guilty && u.tpl === "angel" ? -2 : 0) + (a.kind === "mob" ? 1 : 0) + (a.def && a.def.invisible && band(a, u) > 0 ? 4 : 0);
      var sb = band(b, u) * 3 + (bloodied(b) ? -2 : 0) + (b.guilty && u.tpl === "angel" ? -2 : 0) + (b.kind === "mob" ? 1 : 0) + (b.def && b.def.invisible && band(b, u) > 0 ? 4 : 0);
      return sa - sb;
    });
    return q && band(q, u) <= 2 ? q : foes[0];
  }

  // The Prison of Air: while the coin lies there, the computer's nearest free
  // hero goes and gets it, so the party isn't stuck in Difficult ground all fight
  async function aiFetchCoin(u) {
    var c = G.enc.map.coin ? G.enc.zid[G.enc.map.coin] : undefined;
    if (c === undefined || G.coinBy || T().moved || canMove(u) || foesAtClose(u).length) return;
    var d = dist(u.pos, c);
    if (heroes().some(function (x) { return x !== u && !x.down && alive(x) && !x.acted && !foesAtClose(x).length && dist(x.pos, c) < d; })) return;
    var st = bestStep(u, { pos: c }, null, "move");
    if (st) await freeMove(u, st);
  }
  async function aiDo(u, id, t, o) {
    var a = actionById(id);
    if (!a || (a.show && !a.show(u)) || a.avail(u, t)) return false;
    if (o && typeof o.wager === "number") o.wager = aiFlame(u, t, o.wager);
    await a.run(u, t, o || {});
    afterAction(u, id); BAG.goldCount();
    await pause(300);
    render();
    return true;
  }

  // the free choices style nodes give, for the computer
  async function aiFree(u, t) {
    if (!u.gp || !u.gp.length || !alive(u) || !t || !alive(t)) return;
    if (!T().moved && band(u, t) === 0 && !spunBands(u)) await aiDo(u, "Circle", t);
    if (T().freeRush && !bloodied(u)) { var fr = enemies(u).filter(function (f) { return !actionById("Free Rush").avail(u, f); })[0]; if (fr) await aiDo(u, "Free Rush", fr); }
    if (T().struck || !alive(u) || !alive(t) || band(u, t) > reachOf(u)) return;
    // blood only for a Strike that's a little short, from someone who can spare it
    var miss = Math.max(1, guardOf(t, u)) - u.F;
    if (miss > 0 && miss <= 3 && u.HP > u.maxHP * 0.6 && T().acts > 0 && u.F + miss <= 10) await aiDo(u, "Pay in blood", t, { n: miss });
    if (u.store >= 2 && !u.relOn && t.id === u.quarry && u.F >= Math.max(1, guardOf(t, u))) await aiDo(u, bloodied(u) && u.has["Breath Mends Body"] ? "Mend with breath" : "Release breath", t);
  }
  // someone else on your side still to act this round, to use what you set up
  function mateReady(u) { return sideOf("pc").some(function (p) { return !p.acted && p !== u; }); }
  async function aiHeroTurn(u) {
    var t0 = T();
    var said = u.lieut && (byId(u.owner) || {}).ctrl === "me" && aimOf(u);
    var t = said && said.side === "foe" && alive(said) ? said : nearestFoe(u);
    if (!t) return;
    if (gtag(u, "cursed") && !u.beast) await aiDo(u, "Change shape", t);
    if (u.has["The Ancient Form"] && enemies(u).some(function (f) { return gcond("bigger", u, f, {}); })) await aiDo(u, "The Ancient Form", t);
    await aiForm(u, t);
    await aiGem(u, t);
    await aiLow(u, t);
    if (u.has["Yebn Bal Pura's Last Purity"] && (bloodied(u) || enemies(u).some(function (f) { return gcond("bigger", u, f, {}); }))) await aiDo(u, "Yebn Bal Pura's Last Purity", t);
    // a friend about to be the nearest thing to a Lost beast: call its name first
    if (callable(u).some(function (a) { return a.wild >= 3 && !a.acted && friendNear(a); })) await aiDo(u, "Call them back", t);
    var kin = preyOf(u);
    if (kin && kin.side === u.side) {
      if (band(u, kin) > reachOf(u) && !t0.moved && !canMove(u) && !foesAtClose(u).length) { t0.moved = true; await stepUnit(u, toward(u, kin), "move"); }
      if (alive(u) && alive(kin)) await aiDo(u, "Attack prey", t);
      if (alive(u) && T().acts > 0) await aiDo(u, "Guard Up", t);
      return;
    }
    if (u.petalTo && alive(byId(u.petalTo)) && !foesAtClose(u).length && reachOf(u) === 0 && !bloodied(u) && await aiDo(u, "Petal move", t)) { t = nearestFoe(u); if (!t) return; }
    await BAG.ai(u, t);
    if (!alive(t)) t = nearestFoe(u); if (!t || !alive(u) || G.over) return;
    // support first
    if (u.tpl === "angel") {
      var close = sideOf("pc").filter(function (x) { return x !== u && band(x, u) === 0 && !x.crew; });
      if (close.length && !t0.used["Shield Wall"] && t0.acts > 1) await aiDo(u, "Shield Wall", t);
    }
    if (u.tpl === "monk" && heroes().some(function (x) { return x.down && band(x, u) === 0; }) && u.F >= 3) {
      var dn = heroes().filter(function (x) { return x.down && band(x, u) === 0; })[0];
      await aiDo(u, "Rescue", null, { ally: dn.id });
    }
    if (haloLit(u, 6) && !actionById("Signature").avail(u, t)) {
      if (u.sig === "Pillar of Basalt" || u.sig === "Cut the Moment" || u.sig === "That's Our Boss!" || u.F >= guardOf(t, u)) await aiDo(u, "Signature", t, { wager: u.F });
    }
    await aiFetchCoin(u);
    if (u.mount) { await rideAi(u, t); if (!alive(u) || G.over) return; if (!alive(t)) t = nearestFoe(u); if (!t) return; }
    // close the distance
    // an invisible foe can only be found and fought at Close
    var hid = function (x) { return !!(x.def && x.def.invisible); };
    var r = hid(t) || gtag(u, "vertigo") ? 0 : reachOf(u); // Vertigo Bullet wants the barrel against your ribs
    if (u.tpl === "white" && !hid(t)) r = Math.max(r, 2);
    // an archer whose foes won't come out runs dry shooting at them: go and Press
    var walkUp = goneQuiet() && u.F < guardOf(t, u) && reachOf(u) > reachOf(u, "press");
    if (walkUp) r = reachOf(u, "press");
    if (u.tpl === "hunter" && u.halo >= 3) await aiDo(u, "Shadow-Step", t);
    // charge a foe one zone away when healthy and it's worth the risk
    if (band(u, t) >= 1 && reachOf(u) === 0 && !bloodied(u) && !t0.moved && !T().pressed) await aiGeneric(u, t, "rush");
    if (!alive(u) || G.over) return;
    if (!alive(t)) t = nearestFoe(u); if (!t) return;
    if (band(u, t) >= 1 && band(u, t) <= rushBands(u) && (reachOf(u) === 0 || gtag(u, "vertigo")) && !bloodied(u) && !t0.moved && !T().pressed && await aiDo(u, "Rush", t)) { /* charged */ }
    if (band(u, t) > r && !t0.moved && !canMove(u)) { var st0 = bestStep(u, t); if (st0) await freeMove(u, st0); if (T().moreMove > 0 && alive(u) && alive(t) && band(u, t) > r && (st0 = bestStep(u, t))) await freeMove(u, st0); }
    if ((u.tpl === "white" || u.form === "Divided Self") && band(u, t) > Math.max(2, reachOf(u))) await aiDo(u, "Divided Self", t, { dest: jumpToward(u, t, 2), n: 2 });
    if (u.form === "Command Matter" && await aiDo(u, "Command Matter", t)) { /* shaped the ground */ }
    await aiOneOffs(u, t);
    if (alive(u) && alive(t)) await driftDance(u, t);
    var guard = await aiArcher(u) ? 6 : 0; // holding a draw, an archer does nothing else
    while (T().acts > 0 && alive(u) && guard++ < 6 && !G.over) {
      if (!alive(t)) { t = nearestFoe(u); if (!t) break; }
      await aiFree(u, t);
      if (!alive(u) || G.over) break;
      if (wantsLoad(u, t)) await aiDo(u, "Load", t);
      if (!alive(t)) { t = nearestFoe(u); if (!t) break; }
      var g = guardOf(t, u);
      if (u.disc === "The Boss" && (lostLackeys(u) >= 2 || lieutsOf(u).some(function (l) { return l.down || lieutHurt(u) && bloodied(l); })) && await aiDo(u, "Rally", t)) continue;
      if (u.disc === "The Boss" && await aiDo(u, "Get Him!", t)) continue;
      if (await aiTake(u, t)) continue;
      if (u.tpl === "cutter" && !T().pressed && !T().struck && await aiDo(u, "Draw and Cut", t, { wager: Math.min(u.F + 3, u.T + 2) })) continue;
      if (u.tpl === "white") {
        if (!T().struck && u.F >= g && band(u, t) > 1 && await aiDo(u, "Blink Strike", t, { wager: u.F })) continue;
        if (!T().struck && u.F >= g && t.armor + coverBonus(t, u) > 0 && await aiDo(u, "Space Cut", t, { wager: u.F })) continue;
        if (!T().struck && u.F >= g && await aiDo(u, "Distance Cut", t, { wager: u.F, spendWill: u.will >= 3 })) continue;
      }
      if (band(u, t) > (hid(t) ? 0 : walkUp ? r : reachOf(u)) && !(u.tpl === "white" && band(u, t) <= 2 && !hid(t))) {
        if (band(u, t) <= rushBands(u) && await aiDo(u, "Rush", t)) continue;
        var st1 = bestStep(u, t, null, "sprint");
        if (st1 && await aiDo(u, "Sprint", t, { dir: st1 })) continue;
        break;
      }
      if (u.tpl === "monk" && !T().pressed && foesAtClose(u).length && await aiDo(u, "Hundred Fists", t)) continue;
      if (u.tpl === "monk" && await aiDo(u, "Bottle to the Head", t)) continue;
      if (await aiGeneric(u, t, "blast")) continue;
      if (!T().pressed && await aiGeneric(u, t, "press")) continue;
      if (u.tpl === "hunter" && !T().pressed && t.id === u.quarry && await aiDo(u, "Pack", t)) continue;
      if (!T().pressed && await aiDo(u, "Press", t)) continue;
      if (u.oath && !T().struck && await aiPalm(u, t)) continue;
      if (await aiPride(u)) continue;
      if (!T().struck && circleWaits(u, t)) break; // let them come
      var waits = !T().struck && driftWaits(u, t);
      if (!T().struck && !waits && await aiGeneric(u, t, "strike")) continue;
      g = guardOf(t, u);
      if (!T().struck && u.tpl === "angel" && t.guilty && u.F >= g && await aiDo(u, "Judgment", t, { wager: u.F })) continue;
      if (!T().struck && !waits && u.F >= Math.max(1, g) && !TEST.turtle) {
        var x = strikeExtras(u, t);
        if (await aiDo(u, "Strike", t, { wager: u.F, holy: u.tpl === "angel" && !u.once.holy && t.armor > 0 })) continue;
        if (x.ignoreGuard && await aiDo(u, "Strike", t, { wager: Math.max(1, u.F) })) continue;
      }
      if (!T().struck && u.tpl === "hunter" && t.id === u.quarry && !S(t, "Immobile") && await aiDo(u, "Hamstring", t)) continue;
      if (!T().struck && u.tpl === "white" && u.F >= 3 && await aiDo(u, "Slow Time", t)) continue;
      if (!T().struck && u.tpl === "white" && u.F >= 3 && await aiDo(u, "Shared Stillness", t)) continue;
      if (!T().struck && u.tpl === "angel" && t.guilty && !S(t, "Immobile") && u.F >= 3 && await aiDo(u, "Arrest", t)) continue;
      if (!T().struck && u.tpl === "monk" && u.F >= 2 && !S(t, "Dazed") && await aiDo(u, "Mockery", t)) continue;
      if (!T().struck && u.F < Math.max(1, g) && await aiGeneric(u, t, "gambit")) continue;
      // shove a foe into a hazard next to it when the Flame won't make a Strike
      if (!T().struck && u.F < Math.max(1, g)) { var sh = awayCell(t, u, true); if (sh && feat(sh.c, 0, "hazard", t) && await aiDo(u, "Shove", t)) continue; }
      if (!T().struck && u.F < Math.max(1, g) && u.pulling && band(u, t) >= 1 && await aiDo(u, "Pull", t)) continue;
      if (!T().struck && u.F < Math.max(1, g) && u.hooked && !goneQuiet() && t.kind !== "mob" && t.edge >= 4 && !S(t, "Weakened") && await aiDo(u, "Disarm", t)) continue;
      if (!T().struck && u.F < Math.max(1, g) && mateReady(u) && await aiDo(u, "Force a breach", t)) continue;
      if (!T().struck && t.kind !== "mob" && u.F >= feintCost(u, t) && sideOf("pc").filter(function (p) { return !p.acted && p !== u; }).length && await aiDo(u, "Feint", t)) continue;
      if (u.tpl === "angel" && await aiDo(u, "Petal Shield", t)) continue;
      if (u.path === "Breath" && u.F >= 2) {
        var mate = sideOf("pc").filter(function (p) { return p !== u && !p.crew && band(p, u) <= 2 && !p.acted; })[0];
        if (mate && await aiDo(u, "Kindle", t, { mode: "flame", ally: mate.id, n: u.F })) continue;
        var room = u.vigmax - u.vig;
        if (u.disc === "Iron Monk" && room >= 2 && u.HP < u.maxHP * 0.7 && await aiDo(u, "Kindle", t, { mode: "vigor", ally: u.id, n: Math.min(u.F, Math.ceil(room / 2)) })) continue;
      }
      break;
    }
    // spare actions: hold back usefully
    var g2 = 0;
    while (T().acts > 0 && alive(u) && !G.over && g2++ < 3) {
      if (t && !alive(t)) t = nearestFoe(u);
      if (await aiGeneric(u, t, "support")) continue;
      if (u.beast && t && u.gacts && u.gacts.indexOf("Turn on Them") >= 0 && await aiDo(u, ownId("Turn on Them"), t)) continue;
      if (callable(u).some(function (a) { return a.wild >= 2; }) && await aiDo(u, "Call them back", t)) continue;
      if (quarryFell(u) && await aiDo(u, "Mark Quarry", nearestFoe(u))) continue;
      if ((bloodied(u) || foesAtClose(u).length) && await aiDo(u, "Guard Up", t)) continue;
      if (t && band(u, t) > reachOf(u) && await aiDo(u, "Ready", t)) continue;
      if (await aiDo(u, "Gather", t)) continue;
      break;
    }
    if (gunEmpty(u) && !T().moved && alive(u)) await aiDo(u, "Load", t);
    if (!S(u, "Concealed") && !foesAtClose(u).length) await aiDo(u, "Hide", t);
    if (u.gp) await roadWander(u);
  }

  // the Boss's crew: a mob that acts on the boss's turn (disciplines.md, The
  // Crew). By default it goes after the foe you have targeted (or the nearest)
  // on its own; with "Command crew" on, you play its move and its one attack.
  function crewCommanded(boss) { return boss.ctrl === "me" && !!UI.setup.cmdCrew; }
  async function crewTurn(c, boss) {
    if (!enemies(c).length) return;
    var acts = startTurn(c);
    G.turn = newTurnCtx(c, acts);
    if (crewCommanded(boss) && acts > 0) {
      log("turn", nm(c) + " waits for " + nm(boss) + "'s orders.");
      await playerTurn(c);
      if (G.turn && G.turn.crewAuto && alive(c) && !G.over) await crewAuto(c);
    } else {
      log("turn", nm(c) + " piles in.");
      await crewAuto(c);
    }
    endTurn(c);
    G.turn = null;
    UI.pending = null;
    render();
  }
  // the crew's own choice: move toward the target, then its one attack
  async function crewAuto(c) {
    var aim = aimOf(c), t = aim && aim.side === "foe" && alive(aim) ? aim : nearestFoe(c);
    if (!t) return;
    if (!G.turn.moved && band(c, t) > c.reach && !canMove(c)) { var cs = bestStep(c, t); if (cs) { G.turn.moved = true; await stepUnit(c, cs, "move"); } }
    var attacked = G.turn.struck || G.turn.pressed;
    while (G.turn.acts > 0 && alive(c) && alive(t) && !attacked) {
      if (band(c, t) > c.reach) { var cs2 = canMove(c) ? null : bestStep(c, t); if (!cs2) break; await stepUnit(c, cs2, "sprint"); G.turn.acts--; continue; }
      var g = guardOf(t, c);
      if (c.F >= Math.max(1, g)) await strike(c, t, c.F, {});
      else await press(c, t);
      G.turn.acts--; attacked = true;
    }
  }

  // ------------------------------------------------------------ AI: foes
  function tt0(f) { return G.turn && G.turn.u === f && G.turn.acts > 0; }
  // A foe's Signature: once a fight, when it's bloodied or its Halo reaches 6, whichever is first.
  // Like a hero's, it drops Halo to 0 (to 5 from 10).
  async function foeSignature(f, t) {
    f.once.sig = true;
    if (buildsHalo(f)) f.halo = f.halo >= 10 ? 5 : 0;
    var sg = f.def.sig;
    log("sig", nm(f) + " uses a <b>Signature</b>: <b>" + esc(sg.name) + "</b>. " + esc(sg.text));
    moment(f.name + " used the Signature " + sg.name + ".");
    await pause(600);
    if (await shoutDown(f, sg)) return;
    if (sg.fx) { await foeSigFx(f, sg.fx, t); return; }
    if (sg.name === "Quits") {
      f.gone = true;
      log("foe", nm(f) + " spits, drops his cleaver and walks out: “Not paid enough for this.”");
      return;
    }
    if (sg.name === "Not Paid Enough") {
      var crews = G.units.filter(function (x) { return x.crew && !x.summon && alive(x); });
      if (!crews.length) { log("foe", "No one on your side is for hire. The offer hangs in the air."); return; }
      crews.forEach(function (c) {
        var boss = byId(c.owner), mine = boss ? boss.F + boss.T : 0, his = f.F + f.T;
        if (boss && alive(boss) && mine >= his) { log("pc", nm(boss) + " stares the crew down (" + mine + " against " + his + "): they stay loyal."); return; }
        c.side = "foe"; c.crew = false; c.ctrl = "ai"; c.owner = null; c.acted = 1; c.name = "Bought lackeys";
        if (boss) { boss.crewId = null; lieutsOf(boss).filter(alive).forEach(function (l) { log("pc", nm(l) + " spits at the money and stays with " + nm(boss) + "."); }); }
        log("foe", "Double pay: " + nm(c) + " switch sides (" + mine + " against " + his + ").");
      });
      return;
    }
    if (sg.name === "Fire Over the Crowd") {
      var w0 = Math.max(f.F, 1); f.F = 0;
      await fireWave(f, 2, w0, "sends fire over the crowd");
      return;
    }
    if (sg.name === "Betrayal") {
      var mine = sideOf("foe").filter(function (x) { return x !== f; });
      if (!mine.length) { log("foe", "There's no one left for " + nm(f) + " to betray."); return; }
      mine.sort(function (a, b) { return (b.kind === "mob" ? 1 : 0) - (a.kind === "mob" ? 1 : 0); });
      var v = mine[0], w = f.F;
      var r = rollAttack(f, v, "strike", {});
      log("roll", nm(f) + " shoots " + nm(v) + " in the back: " + r.txt + " — " + (r.hit ? "<b>hit</b>" : "miss") + ".");
      if (r.hit) damage(v, Math.max(0, w + f.edge - armorOf(v)), f);
      addFlame(f, Math.max(2, w));
      log("foe", nm(f) + " keeps the Flame (" + f.F + ").");
    }
  }
  // How foes choose. A GM running a fight (foes.md roles, combat.md scene
  // features) looks at every hero and every zone the foe can reach this turn,
  // and picks the pair that hurts the party most for the least risk: the hero
  // it can actually hit (cover, Guard Up, Concealment and high ground all
  // count), the one whose Guard the party has already Pressed down or that a
  // Strike would drop, ganging up on a hero its side already attacked this
  // round. Ranged foes keep their distance and take high ground, cover and
  // smoke; everyone avoids Difficult ground they'd be stuck in, and pays the
  // Withdraw action to leave Close. A foe with actions left and nothing worth
  // attacking holds back: Ready, Guard Up or Gather.

  // a on zone c attacks t: the chance to hit, from the hit-chance preview
  function atCell(u, c, fn) { var p = u.pos; u.pos = c; try { return fn(); } finally { u.pos = p; } }
  function foeHit(a, t, c, kind) {
    var sh = Object.assign({}, G.roundShaken || {});
    var p = atCell(a, c, function () { return hitChance(a, t, kind || "strike").p / 100; });
    G.roundShaken = sh;
    return p;
  }
  // how much f wants to attack t from zone c with `left` actions to spend
  function attackWorth(f, t, c, left) {
    var p = foeHit(f, t, c, "strike"), both = left >= 2 && f.kind !== "mob"; // a Press, then a Strike
    var g = guardOf(t, f), F = f.F + (both ? 2 : 0), gg = both ? Math.max(0, g - 1) : g;
    var canStrike = S(t, "Exposed") || F >= Math.max(1, gg);
    var hp = t.kind === "mob" ? (t.bodies || 1) * (t.thr || 3) : t.HP + t.vig;
    var dmg = canStrike ? Math.max(0, Math.max(F, gg) + f.edge + (f.def && f.def.knuckle ? 1 : 0) - armorOf(t)) : 0;
    var v = 1 + (canStrike ? 1 : 0) + 2 * Math.min(1, dmg / Math.max(1, hp)) + (canStrike && dmg >= hp ? 2 : 0);
    if (bloodied(t)) v += 0.5;
    v += 0.4 * Math.min(3, t.pressHits || 0);
    if (G.roundAttacked && G.roundAttacked[t.id] && G.roundAttacked[t.id] !== f.id) v += 0.5;
    if (S(t, "Exposed")) v += 1;
    if (haloLit(t, 6)) v += 0.7;
    if (t.crew) v -= 1;
    return p * v;
  }
  // what standing in zone c costs f: heroes who can hit it there, cover and
  // Concealment it would have, high ground they'd have on it, Difficult ground
  function zoneRisk(f, c) {
    var r = 0, cov = feat(c, 0, "cover"), hi = feat(c, 0, "high");
    enemies(f).forEach(function (h) {
      if (h.down) return;
      var d0 = dist(c, h.pos), hr = reachOf(h);
      if (d0 > hr + 1) return;
      var x = d0 <= hr ? 1 : 0.6;
      if (d0 >= 1 && cov) x -= cov.grade === "heavy" || cov.grade === "full" ? 0.5 : 0.25;
      if (d0 >= 2 && feat(c, 0, "conceal")) x -= 0.25;
      if (feat(h.pos, 0, "high") && !hi) x += 0.2;
      if (d0 === 0 && f.reach >= 1) x += 0.5; // a shooter caught at Close
      r += Math.max(0, x);
    });
    if (feat(c, 0, "difficult") && !featU(f, "difficult")) r += 0.4;
    return r;
  }
  // the zones f can reach this turn: where it stands, one step on its free
  // move (an action more to Withdraw from Close or get out of Difficult
  // ground) and a second step on a Sprint
  // actions a foe spends to leave Close: one, none for a skirmisher, two from a hero nobody walks away from
  function withdrawCost(f) {
    if (swarmed(f, "swarmHold")) return 9;
    if (ffx(f).noWithdraw) { used(f, "noWithdraw"); return 0; }
    return foesAtClose(f).some(function (p) { return gtag(p, "sticky"); }) ? 2 : f.role === "skirmisher" ? 0 : 1;
  }
  function foeZones(f, acts, blocked) {
    var out = [{ c: f.pos, cost: 0, path: [] }];
    if (canMove(f)) return out;
    var wd = foesAtClose(f).length ? withdrawCost(f) : 0;
    var stale = goneQuiet();
    function ok(c) {
      if (blocked && blocked({ c: c, r: 0 })) return false;
      return stale || !feat(c, 0, "hazard", f) || !!featU(f, "hazard", f);
    }
    var seen = {}; seen[f.pos] = 1;
    var nd = !!ffx(f).noDiff, d1 = !nd && featU(f, "difficult") ? 1 : 0;
    links(f.pos).forEach(function (n) {
      if (!ok(n) || seen[n]) return;
      seen[n] = 1;
      var c1 = wd + d1;
      if (c1 <= acts) out.push({ c: n, cost: c1, path: [n] });
      if (d1 || !nd && feat(n, 0, "difficult") || c1 + 1 > acts) return; // the Sprint is spent or can't get out
      links(n).forEach(function (m) {
        if (!ok(m) || seen[m]) return;
        seen[m] = 1;
        out.push({ c: m, cost: c1 + 1, path: [n, m] });
      });
    });
    return out;
  }
  // the best target and zone for f this turn; noisy adds a little doubt so
  // two foes in the same spot don't always do the same thing
  function foePlan(f, acts, only, blocked, noisy) {
    var heroesUp = (only ? [only] : enemies(f)).filter(function (t) { return alive(t) && !t.down && !t.vanishTill; });
    // Lovely and Terrible: someone it can't attack this turn
    if (f.noAtkOn) heroesUp = heroesUp.filter(function (t) { return t.id !== f.noAtkOn.id; });
    if (!heroesUp.length) return null;
    var jitter = {};
    heroesUp.forEach(function (t) { jitter[t.id] = noisy ? rnd() * 0.3 : 0; });
    // a leader with its gang still standing fights from the back
    var riskW = f.def && f.def.leads && G.units.some(function (x) { return x.ledBy === f.id && alive(x); }) ? 0.6 : 0.25;
    var best = null;
    foeZones(f, acts, blocked).forEach(function (m) {
      var left = acts - m.cost, risk = zoneRisk(f, m.c);
      heroesUp.forEach(function (t) {
        var d0 = dist(m.c, t.pos), sc;
        if (d0 <= f.reach && (left >= 1 || m.cost === 0)) sc = 2 + attackWorth(f, t, m.c, left);
        else sc = -0.5 * (d0 - f.reach) + 0.3 * attackWorth(f, t, t.pos, 2);
        sc += jitter[t.id] - riskW * risk - 0.15 * m.cost;
        if (!best || sc > best.sc) best = { t: t, m: m, sc: sc };
      });
    });
    return best;
  }
  // which foe acts next: the one with the best opening
  function nextFoe(list) {
    if (list.length < 2) return list[0];
    var best = list[0], bs = -1e9;
    list.forEach(function (f) {
      var p = foePlan(f, S(f, "Stunned") ? 0 : S(f, "Dazed") ? 1 : 2, null, null, false);
      var sc = p ? p.sc : -1e9;
      if (sc > bs) { bs = sc; best = f; }
    });
    return best;
  }
  // walk f along a planned path: the free move, then a Sprint
  async function foeWalk(f, path) {
    var tt = G.turn;
    for (var i = 0; i < path.length && alive(f); i++) {
      if (i === 0) {
        var wc = foesAtClose(f).length ? withdrawCost(f) : 0;
        if (wc) { tt.acts -= wc; log("foe", nm(f) + " Withdraws (" + wc + " action" + (wc > 1 ? "s" : "") + ")."); }
        tt.moved = true;
        if (!await stepUnit(f, { to: path[0] }, "move")) return false;
      } else {
        tt.acts--; tt.used.Sprint = true;
        if (!await stepUnit(f, { to: path[i] }, "sprint")) return false;
      }
      if (f.pos !== path[i]) return false; // thrown back on the way (Brace)
    }
    return path.length > 0;
  }
  // Fire on everyone at one band from f (a Wave), friend or foe: each takes a
  // Strike roll, and a hit deals w + Edge less Armor (Shell of Ages counts)
  function fireWave(f, maxBand, w, label, now) {
    var best = 0, bestN = -1;
    for (var b = 0; b <= maxBand; b++) {
      var nb = heroes().filter(function (x) { return alive(x) && band(f, x) === b; }).length;
      if (nb > bestN) { bestN = nb; best = b; }
    }
    var list = G.units.filter(function (x) { return x !== f && alive(x) && !x.vanishTill && band(f, x) === best; });
    if (now) return fireOn(f, best, w, label, gShieldedNow(f, list, w, "fire"));
    return gShielded(f, list, w, "fire").then(function (hit) { fireOn(f, best, w, label, hit); });
  }
  function fireOn(f, best, w, label, hit) {
    log("foe", nm(f) + " " + label + " (" + bandName(best) + ", " + w + " Flame): " + (hit.length ? hit.map(nm).join(", ") : "no one") + ".");
    hit.forEach(function (x) {
      var r = rollAttack(f, x, "strike", { move: "fire" });
      log("roll", "Fire on " + nm(x) + ": " + r.txt + " — " + (r.hit ? "hit" : "miss") + ".");
      if (r.hit) damage(x, Math.max(0, w + f.edge - areaArmor(x)), f, { area: true });
    });
    gainHalo(f);
  }
  // a Legend changes when bloodied and again at a quarter HP: each phase clears its statuses
  function legendPhase(f) {
    var next = f.HP <= Math.floor(f.maxHP / 4) ? 3 : bloodied(f) ? 2 : 1;
    while (f.phase < next && alive(f)) {
      f.phase += 1;
      Object.keys(f.st).filter(bad).forEach(function (s0) { clearStatus(f, s0); });
      if (f.def.fx) foePhase(f);
      if (f.key !== "nand") continue;
      if (f.phase === 2) {
        f.devil = true;
        log("foe", "<b>The Gold Devil shows.</b> " + nm(f) + "'s skin splits on gold and fire (phase 2): his Strikes become a Burst of fire, and his guild thugs pour in.");
        moment("Praman Nand showed the Gold Devil.");
        var th = mkFoe("thugs", G.pcCount || 4, "", Math.max(0, f.T - 1), G.pcCount);
        th.name = "Gilded Cage thugs";
        place(th, G.enc.map.arrive ? G.enc.zid[G.enc.map.arrive] : f.pos);
        th.acted = 1;
        G.units.push(th);
        fx("scene", { zone: th.pos, ev: "smoke", text: "Gilded Cage thugs" });
      } else if (f.phase === 3) {
        log("foe", nm(f) + " raises a burning hand: <b>“Let us make an offer.”</b> Black Glass, a slave, a debt forgiven (phase 3). The party refuses, and he breathes fire one last time.");
        moment("Praman Nand made an offer, and the party refused.");
        fireWave(f, 2, Math.max(f.F, f.T), "breathes fire one last time", true);
      }
    }
  }
  // The moves written by hand for one foe each: whether it can use one now, and
  // the move itself. The computer and a player running the foes both go through these.
  function lieAbout(f) { return sideOf("foe").filter(function (x) { return x !== f && x.kind !== "mob"; })[0]; }
  function canLie(f, t) { return !!(f.def.liar && f.F >= 2 && band(f, t) <= 1 && !S(t, "Hatred") && lieAbout(f)); }
  async function foeLie(f, t, tt) {
    var lie = lieAbout(f);
    tt.acts--;
    await gambit(f, t, 2, "Born Liar", function (x) { x.hated = lie.id; setStatus(x, "Hatred", 1, f); log("foe", nm(f) + " whispers a lie about " + nm(lie) + ", and " + nm(x) + " believes it: Hatred of " + nm(lie) + "."); });
  }
  function canBid(f) { return !!(f.def.bidding && f.phase === 1 && !f.roundFlags.bid && allies(f).length); }
  function foeBid(f, tt) {
    var hired = allies(f);
    f.roundFlags.bid = true; tt.acts--;
    hired.forEach(function (x) { addFlame(x, 2); });
    log("foe", nm(f) + ": <b>“Let the bidding open!”</b> " + hired.map(nm).join(", ") + " gain 2 Flame (Open the Bidding).");
  }
  function canPaw(f, t) { return !!(f.def.sphinx && f.phase === 1 && f.F >= 4 && !S(t, "Immobile") && band(f, t) <= f.reach); }
  async function foePaw(f, t, tt) {
    tt.acts--;
    await gambit(f, t, 4, "Lord Androsphinx", function (x) { log("foe", "A lion's paw of gold and fire swats " + nm(x) + " aside: pushed and Prone."); moveAway(x, f, 1, true, true); setStatus(x, "Prone", 1, f); });
  }
  // the Gold Devil's Strike catches everyone around its target
  async function goldStrike(f, t, w) {
    var others = G.units.filter(function (x) { return x !== f && x !== t && alive(x) && band(x, t) === 0; });
    log("foe", nm(f) + "'s Strike bursts into fire around " + nm(t) + ".");
    f.swallowed = false;
    await strike(f, t, w, { burst: true, move: "fire" });
    if (f.swallowed) { f.swallowed = false; return; }
    others = await gShielded(f, others.filter(alive), w, "fire");
    others.forEach(function (x) {
      if (!alive(x)) return;
      var r = rollAttack(f, x, "strike", { move: "fire" });
      log("roll", "The fire catches " + nm(x) + ": " + r.txt + " — " + (r.hit ? "hit" : "miss") + ".");
      if (r.hit) damage(x, Math.max(0, w + f.edge - areaArmor(x)), f, { area: true });
    });
  }
  function atFeet(f) { return G.units.filter(function (x) { return alive(x) && x !== f && band(x, f) === 0 && !x.down; }); }
  function canBlacken(f) { return !!(f.def.blackFlame && !f.once.black && f.F >= 3); }
  async function blackFlame(f, tt) {
    var there = atFeet(f), w = f.F;
    f.once.black = true; tt.acts--; f.F = 0;
    show(f, "Black Flame");
    log("foe", nm(f) + " erupts in <b>black flame</b>: a Burst at Close, friend or foe.");
    there = await gShielded(f, there, w, "fire");
    for (var i = 0; i < there.length; i++) {
      var x = there[i], r = rollAttack(f, x, "strike", { move: "fire" });
      log("roll", "Black flame on " + nm(x) + ": " + r.txt + " — " + (r.hit ? "hit" : "miss") + ".");
      if (r.hit) damage(x, Math.max(0, w + f.edge - areaArmor(x)), f, { area: true });
    }
    await pause(500);
  }
  function canRoll(f, t) { return !!(f.def.jaws && t.heldBy === f.id && f.F >= 3); }
  async function deathRoll(f, t, tt) {
    tt.acts--;
    await gambit(f, t, 3, "Death Roll", function (x) { setStatus(x, "Prone", 1, f); log("foe", nm(f) + " rolls " + nm(x) + " under: Prone."); damage(x, Math.max(0, f.edge - armorOf(x)), f); });
  }
  function canCall(f, t) { return !!(f.def.voice && f.F >= 2 && !(S(t, "Hatred") && t.hated === f.id) && band(f, t) <= 1); }
  async function darkVoice(f, t, tt) {
    tt.acts--;
    await gambit(f, t, 2, "Voice in the Dark", function (x) { x.hated = f.id; setStatus(x, "Hatred", 1, f); log("foe", nm(x) + " hears a friend's cry for help in the dark: Hatred of " + nm(f) + "."); });
  }
  async function foeShoveOff(f, t, tt) {
    tt.acts--;
    await gambit(f, t, 3, "Shove", async function (x) { if (!await gBraced(f, x)) await pushAway(x, f); });
  }
  // a leader sends its gang in: at `gt`, or at whoever the gang likes best
  function gangOf(f) { return f.def.leads && !f.def.leadQuiet ? G.units.filter(function (x) { return x.ledBy === f.id && alive(x); })[0] : null; }
  async function foeToll(f, gang, tt, gt) {
    tt.used.toll = true; tt.acts--;
    used(f, "leads"); saidOf(f, /attacks? now|makes a Strike now/);
    log("foe", nm(f) + " " + leadSays(f, gang) + ".");
    if (!gt) { var gp = foePlan(gang, 2, null, null, false); gt = gp && gp.t; }
    if (gt) {
      if (band(gang, gt) > gang.reach && !canMove(gang)) { var gs = bestStep(gang, gt); if (gs) await stepUnit(gang, gs, "move"); }
      if (alive(gang) && band(gang, gt) <= gang.reach) {
        var g0 = guardOf(gt, gang), r0;
        if (gang.F >= Math.max(1, g0) && !gunEmpty(gang, gt)) r0 = await strike(gang, gt, gang.F, {}); else r0 = await press(gang, gt);
        if (f.def.leadGain === "mob") { addFlame(gang, 1); log("foe", nm(gang) + " gains 1 Flame."); }
        else if (f.def.leadGain === "always") { addFlame(f, ffx(f).leadFlame); log("foe", nm(f) + " gains " + ffx(f).leadFlame + " Flame."); }
        else if (f.def.leadGain !== "none" && r0 && r0.hit) { addFlame(f, 1); log("foe", nm(f) + " gains 1 Flame from the toll."); }
      }
    }
    var dec = ffx(f).leadWith && ffx(f).acts[0], dw = dec && !tt.used.act && foeHelp(f, dec);
    if (dw) { tt.used.act = true; foeAct(f, dec, dw); }
  }
  // it comes in at a run: a free Press on whoever it ran at
  async function foeRushIn(f, t, tt, how) {
    log("foe", nm(f) + " " + how + ".");
    if (!await gBraced(f, t)) await press(f, t);
    foeCharge(f, tt);
  }
  // the moves of the Tier II and III foes; returns "strike", "press" or "act"
  // when it spent an action, or "" to go on with a plain attack
  async function foeMoves(f, t, tt, struck, pressed) {
    var d0 = f.def;
    if (d0.fx) { var fm0 = await foeFx(f, t, tt, struck); if (fm0) return fm0; }
    if (!struck && canLie(f, t)) { await foeLie(f, t, tt); return "strike"; }
    if (canBid(f)) { foeBid(f, tt); return "act"; }
    if (!struck && canPaw(f, t) && f.F < guardOf(t, f) + 3) { await foePaw(f, t, tt); return "strike"; }
    if (f.key === "nand" && f.phase >= 2 && !struck && band(f, t) <= f.reach && (f.F >= Math.max(1, guardOf(t, f)) || S(t, "Exposed"))) {
      tt.acts--;
      await goldStrike(f, t, Math.max(S(t, "Exposed") ? 1 : guardOf(t, f), f.F));
      return "strike";
    }
    return "";
  }
  // ------------------------------------------------------------ the compendium foes' moves
  // The fight builder can put any foe from the compendium in a fight. Their
  // moves are read when the site is built (hooks/foe_said.py says what each
  // one does) and arrive as one "fx" record per foe. Everything here only
  // touches foes with one; the foes above in FOES keep their hand-written flags.
  var NOFX = {}, FXC = {};
  function mergeFx(into, more) {
    Object.keys(more).forEach(function (k) {
      var v = more[k], w = into[k];
      if (Array.isArray(v) && Array.isArray(w)) into[k] = w.concat(v);
      else into[k] = v;
    });
    return into;
  }
  // a foe's effects now: a Legend's opening moves stop when its phase changes, and each phase adds its own
  function ffx(u) {
    var x = u && u.def && u.def.fx;
    if (!x) return NOFX;
    if (!x.phase || !(u.phase > 1)) return x;
    var k = u.key + ":" + u.phase;
    if (FXC[k]) return FXC[k];
    var o = Object.assign({}, x);
    ["gam", "acts"].forEach(function (m) { if (o[m]) o[m] = o[m].filter(function (r) { return !r.p1; }); });
    for (var i = 2; i <= u.phase; i++) if (x.phase[i]) mergeFx(o, x.phase[i]);
    return (FXC[k] = o);
  }
  function foeKin(u, k) { return !!(u.def && u.def[k]); }
  // whether a foe's bonus against some targets applies to this one
  function foeCond(c, a, t) {
    return c.split("|").some(function (s) {
      if (s === "bloodied") return bloodied(t);
      if (s === "ganged") return !!(G.roundAttacked && G.roundAttacked[t.id] && G.roundAttacked[t.id] !== a.id);
      if (s === "devil") return t.origin === "Devil";
      if (s === "peer") return t.T >= a.T;
      if (s === "lit") return haloLit(t, 3);
      if (s === "paired") return allies(a).some(function (p) { return p.key === a.key && (p.hitR || {})[t.id] === G.round; });
      return S(t, s);
    });
  }
  function foeBoons(a, t, kind) {
    var x = ffx(a), y = ffx(t), r = { b: 0, c: 0, why: [] };
    if (x === NOFX && y === NOFX) return r;
    (x.vs || []).forEach(function (v) {
      if (!v.boon || v.only && v.only !== kind || !foeCond(v.if, a, t)) return;
      if (v.boon > 0) r.b += v.boon; else r.c -= v.boon;
      r.why.push({ bloodied: "it smells blood", peer: "chosen for violence", paired: "a pair", lit: "it fears the light" }[v.if] || v.if);
    });
    if (x.first && x.first.boon && kind === "strike" && !a.once.firstStrike) { r.b += x.first.boon; r.why.push("ambush"); }
    if (x.pressBoon && kind === "press" && !(a.atkOn || {})[t.id]) { r.b += x.pressBoon; r.why.push("Test the Blade"); }
    if (foeKin(a, "priest") && allies(a).some(function (p) { return ffx(p).numberOne && band(p, a) <= 3; })) { r.b++; r.why.push("Number One"); }
    if (t.faceOn) { r.c++; r.why.push("Any Form"); }
    if (t.hidOn && !S(t, "Concealed") && band(a, t) >= 2) { r.c++; r.why.push("Shifting Plates"); }
    return r;
  }
  // a Strike's extra damage and piercing, for a compendium foe or against one
  function foeMods(a, t, o, r) {
    var x = ffx(a), y = ffx(t), m = { dmg: 0, pen: 0, ignore: false, notes: [] };
    if (x === NOFX && y === NOFX) return m;
    if (x.pierce) { if (x.pierce >= 99) m.ignore = true; else m.pen += x.pierce; }
    (x.vs || []).forEach(function (v) {
      if (!(v.edge || v.pierce) || !foeCond(v.if, a, t)) return;
      used(a, "vs");
      if (v.edge) { m.dmg += v.edge; m.notes.push(v.if.replace("|", " or ") + " +" + v.edge); }
      if (v.pierce >= 99) m.ignore = true; else m.pen += v.pierce || 0;
    });
    if (x.first && x.first.edge && !a.once.firstStrike) { m.dmg += x.first.edge; m.notes.push("ambush +" + x.first.edge); }
    if (y.boarded && band(a, t) === 0) { used(t, "boarded"); m.ignore = true; m.notes.push("aboard it: ignores Armor"); }
    if (y.noCrit && r.crit) { used(t, "noCrit"); m.dmg -= a.T; m.notes.push(t.name + " takes nothing extra from a crit"); }
    if (m.ignore) m.notes.push("ignores Armor");
    return m;
  }
  // what a compendium foe takes off a Strike against it
  function foeSoak(t, dmg, o, notes) {
    var y = ffx(t);
    if (y === NOFX || dmg <= 0) return dmg;
    if (y.dr && !o.art && t.kind !== "mob") { used(t, "dr"); dmg = Math.max(0, dmg - y.dr); notes.push("its hide −" + y.dr); }
    if (y.halve && !t.once.halve && dmg >= Math.min(8, t.HP)) { used(t, "halve"); t.once.halve = true; dmg = Math.ceil(dmg / 2); notes.push("Shed the Wound, half"); }
    return dmg;
  }
  // the bodies a mob loses to one blow
  function foeBodies(t, k, o) {
    var y = ffx(t);
    if (y === NOFX) return k;
    if (y.noAreaBody && o.area) { k -= 1; used(t, "noAreaBody"); }
    if (y.bodyLess && !o.area) { if (k > 1) used(t, "bodyLess"); k -= y.bodyLess; }
    k = Math.min(t.bodies, Math.max(1, k));
    if (y.bodyFlame && t.bodies > k) { used(t, "bodyFlame"); var n = Math.min(y.bodyFlame, k); addFlame(t, n); log("foe", nm(t) + " closes over the gap: +" + n + " Flame."); }
    return k;
  }
  function foeSay(f, name, text) { log("foe", nm(f) + ": <b>" + esc(name) + "</b>. " + text); }
  function foeSt(f, t, list) {
    (list || []).forEach(function (s) { if (alive(t)) setStatus(t, s[0], s[1], f); });
    var on = (list || []).filter(function (s) { return alive(t) && S(t, s[0]); }).map(function (s) { return s[0]; });
    if (on.length) log("foe", nm(t) + " is " + on.join(" and ") + ".");
  }
  function foeShove(f, t, n) { if (n && alive(t) && !S(t, "Immobile")) moveAway(t, f, n, true, true); }
  // an area from f: each one caught is rolled for, then hurt and marked
  async function foeAreaHit(f, list, w, sp, label) {
    list = await gShielded(f, list.filter(function (x) { return x !== f && alive(x) && !x.down && !x.vanishTill; }), w, label);
    log("foe", nm(f) + ": <b>" + esc(label) + "</b> catches " + (list.length ? list.map(nm).join(", ") : "no one") + ".");
    var hits = 0;
    list.forEach(function (x) {
      if (!alive(x) || !alive(f)) return;
      var r = rollAttack(f, x, sp.dmg ? "strike" : "gambit", { move: label });
      log("roll", esc(label) + " on " + nm(x) + ": " + r.txt + " — " + (r.hit ? "hit" : "miss") + ".");
      if (!r.hit) return;
      hits++;
      if (sp.slayBelow && x.T < sp.slayBelow && x.side !== f.side) { log("foe", "The word is too big for " + nm(x) + "."); damage(x, x.kind === "mob" ? x.thr * x.bodies : x.HP + (x.vig || 0), f, { area: true }); }
      else if (sp.dmg) { var n = Math.max(0, w + f.edge - areaArmor(x)); var hurtBy = damage(x, sp.half ? Math.ceil(n / 2) : n, f, { area: true }); if (hurtBy > 0 && x.gp && x.gp.length) gtrig(x, "hurt", f, { only: "store" }); }
      if (alive(x)) { foeSt(f, x, sp.st); foeShove(f, x, sp.push); }
    });
    return hits;
  }
  // after a compendium foe's Strike lands
  async function foeStruck(a, t, w, o, dealt) {
    var x = ffx(a);
    if (x === NOFX) return;
    (a.hitR = a.hitR || {})[t.id] = G.round;
    used(a, ["hit", "push", "pull", "pierce", "gain", "heal", "burst", "sweep", "wave", "haz", "allyBoon", "school", "ignScale", "adv"]);
    if (x.gain) { addFlame(a, x.gain); log("foe", nm(a) + " gains " + x.gain + " Flame from the hit."); }
    if (x.heal && dealt > 0 && a.HP < a.maxHP && !a.noHeal) { var h = Math.min(a.maxHP - a.HP, Math.floor(dealt * x.heal)); if (h) { a.HP += h; log("foe", nm(a) + " drinks it in: +" + h + " HP."); } }
    if (x.allyBoon) { var pal = allies(a).filter(function (p) { return !p.nextBoon; })[0]; if (pal) { pal.nextBoon = 1; pal.nextBoonWhy = "the crowd"; } }
    if (alive(t)) {
      foeSt(a, t, (x.hit || []).concat(a.school ? [[a.school, a.school === "Poisoned" ? 99 : 1]] : [], o.fxSt || []));
      (x.vs || []).forEach(function (v) {
        if (!(v.st || v.drain) || !alive(t) || !foeCond(v.if, a, t)) return;
        used(a, "vs");
        foeSt(a, t, v.st);
        if (v.drain && t.F > 0) { var n = Math.min(t.F, v.drain); t.F -= n; log("foe", nm(t) + " loses " + n + " Flame."); }
      });
      foeShove(a, t, Math.max(x.push || 0, o.fxPush || 0));
      if (x.pull && alive(t) && band(a, t) > 0) pullToward(t, a);
      if (x.haz) addHaz(t.pos, { name: x.haz[0], dmg: x.haz[1], tags: ["lingering"], until: G.round + 2, immune: [a.key] });
    }
    if ((x.burst || x.sweep || x.wave || o.fxBurst) && !o.area && alive(a)) {
      // a Burst catches everyone, a Sweep or a Wave only foes; each takes half (combat.md, Areas)
      var pool = x.wave || x.sweep ? enemies(a) : G.units;
      var more = pool.filter(function (y) { return y !== t && y !== a && alive(y) && (x.wave ? band(y, a) === band(t, a) : x.sweep ? band(y, a) <= (a.reach > 1 ? 0 : a.reach || 0) : band(y, t) === 0); });
      if (more.length) await foeAreaHit(a, more, w, { dmg: 1, half: 1, st: x.hit }, x.wave ? "The wave" : x.sweep ? "The sweep" : "The burst");
    }
    if (x.hitPress && alive(t) && G.turn && G.turn.u === a && !G.turn.used.again && band(a, t) <= a.reach) { G.turn.used.again = true; used(a, "hitPress"); await press(a, t); }
  }
  function addHaz(c, f) {
    var z = ZS()[c];
    if (z.feats.some(function (g) { return g.type === "hazard" && g.name === f.name && !(g.until && g.until <= G.round); })) return false;
    z.feats = z.feats.concat([Object.assign({ type: "hazard" }, f)]);
    log("scene", "<b>" + esc(f.name) + "</b> at " + esc(z.name) + ": a hazard, " + f.dmg + " damage.");
    fx("scene", { zone: c, ev: /fire|flame|gold/i.test(f.name) ? "fire" : "smoke", text: f.name });
    return true;
  }
  function foePressed(a, t, r) {
    var x = ffx(a);
    (a.hitR = a.hitR || {})[t.id] = G.round;
    used(a, ["pressDrain", "pressGuard"]);
    if (r.exceed) used(a, "pressSt");
    if (x.pressDrain && t.F > 0) { t.F -= 1; log("foe", nm(a) + " drinks 1 Flame from " + nm(t) + "."); }
    if (x.pressGuard) t.pressHits += x.pressGuard;
    if (r.exceed && x.pressSt) foeSt(a, t, x.pressSt.map(function (s) { return [s, 1]; }));
  }
  function canAnswer(f) { return alive(f) && f.intReady && !hushed(f) && !S(f, "Sealed") && !S(f, "Stunned"); }
  // a hero's attack misses a compendium foe
  async function foeMissed(a, t, kind, w) {
    var y = ffx(t);
    if (y === NOFX || !alive(a) || !alive(t) || a.side === t.side) return;
    if (y.mirror && kind === "strike" && !t.roundFlags.mirror) {
      t.roundFlags.mirror = true; used(t, "mirror");
      var n = Math.max(0, Math.ceil(((w || 0) + a.edge) / 2) - armorOf(a));
      log("foe", nm(t) + "'s ward turns the blow back on " + nm(a) + " (Mirror Ward).");
      damage(a, n, t);
      await settleScars();
    }
    if (y.counter && canAnswer(t) && alive(a) && band(a, t) <= t.reach && await gmMay(t, "Answer the miss", nm(a) + " missed " + nm(t) + ".", "Press " + a.name + " back", "Uses its interrupt.")) { t.intReady = false; used(t, "counter"); log("foe", nm(t) + " answers the miss."); await press(t, a); }
  }
  // a foe who steps in front of a Strike meant for its friend
  function foeShields(a, t, kind, o) {
    return kind !== "strike" || o.area || o.noReact ? [] : allies(t).filter(function (p) { var s = ffx(p).shield; return s && canAnswer(p) && band(p, t) <= (s.r || 0); });
  }
  function foeSeers(t) { return allies(t).filter(function (p) { return ffx(p).foresee && canAnswer(p) && band(p, t) <= 1; }); }
  function foeShield(a, t, kind, o) {
    var g = foeShields(a, t, kind, o).filter(function (p) { return p.HP > p.maxHP * 0.3; })[0];
    if (!g || t.kind !== "mob" && t.HP / t.maxHP > g.HP / g.maxHP || rnd() > 0.75) return null;
    g.intReady = false;
    return g;
  }
  function foeForesee(a, t) { var g = foeSeers(t)[0]; return g ? foeCalls(g, t) : 0; }
  function foeCalls(g, t) {
    g.intReady = false; used(g, "foresee");
    log("foe", nm(g) + " calls the blow before it comes: +" + ffx(g).foresee + " Defense for " + nm(t) + ".");
    return ffx(g).foresee;
  }
  // a compendium foe becomes bloodied
  function foeBloody(t, src) {
    var x = ffx(t);
    if (x.blood) {
      used(t, "blood");
      addFlame(t, x.blood.flame); log("foe", nm(t) + " gains " + x.blood.flame + " Flame.");
      enemies(t).filter(function (h) { return band(h, t) <= x.blood.r; }).forEach(function (h) { foeSt(t, h, x.blood.st); });
    }
    if (x.smoke && !t.once.smoke && canAnswer(t)) {
      if (gmRuns(t)) { t.slipAsk = true; return; } // asked once the blow is settled
      t.once.smoke = true; t.intReady = false;
      used(t, "smoke"); foeSay(t, "Gone", "It slips away and is Concealed.");
      foeSlip(t, x.smoke); t.st.Concealed = { left: 99 };
    }
  }
  // the same, when someone runs the foes: they pick where it goes, or that it stays
  async function gmSlip(f) {
    var n = ffx(f).smoke, zs = t0Stuck(f) ? [f.pos] : ZS().filter(function (z) { return dist(f.pos, z.i) <= n; }).map(function (z) { return z.i; });
    var c = await new Promise(function (resolve) {
      UI.pushPick = { t: f.id, from: f.id, who: [f.id], opts: zs, title: f.name + " can slip away and be Concealed", optional: true, go: true, resolve: function (z) { UI.pushPick = null; render(); resolve(z); } };
      render();
    });
    if (c === null) return;
    f.once.smoke = true; f.intReady = false;
    used(f, "smoke"); foeSay(f, "Gone", "It slips away and is Concealed.");
    if (c !== f.pos) { if (f.heldBy) releaseHold(f); setCell(f, c); }
    f.st.Concealed = { left: 99 };
  }
  // move without being stopped: to the zone within n bands furthest from the heroes
  function foeSlip(f, n) {
    if (t0Stuck(f)) return;
    var best = f.pos, bs = -1;
    ZS().forEach(function (z) {
      if (dist(f.pos, z.i) > n || feat(z.i, 0, "hazard", f)) return;
      var s = enemies(f).reduce(function (m, h) { return Math.min(m, dist(z.i, h.pos)); }, 9);
      if (s > bs) { bs = s; best = z.i; }
    });
    if (f.heldBy) releaseHold(f);
    setCell(f, best);
  }
  function t0Stuck(f) { return !!ffx(f).rooted || S(f, "Immobile"); }
  // a foe that swallowed someone lets go
  function foeRelease(h) { (h.swallow || []).forEach(function (s) { delete h.st[s]; }); h.swallow = null; h.swallowDmg = 0; }
  function spawnFoe(key, bodies, pos, by) {
    if (!FOES[key]) return null;
    if (FOES[key].own) G.mons = Object.assign(G.mons || {}, MONS.recs([key]));
    var u = mkFoe(key, 4, "", 0, G.pcCount);
    if (bodies && u.kind === "mob") u.bodies = u.startBodies = clamp(G.solo ? bodies : Math.round(bodies * 1.25), 1, 12);
    u.acted = 1;
    var same = G.units.filter(function (x) { return x.key === key; }).length;
    if (same) u.name += " " + (same + 1);
    place(u, pos, true);
    G.units.push(u);
    log("foe", nm(u) + " " + (by || (u.kind === "mob" ? "arrive" : "arrives")) + ".");
    moment(u.name + " joined the fight.");
    fx("scene", { zone: u.pos, ev: "smoke", text: u.name });
    return u;
  }
  function foeBoom(f, b, why) {
    var n = b.dmg === "edge" ? f.edge : f.T * 2;
    log("foe", nm(f) + " " + why + ": " + n + " damage to everyone " + (b.r ? "within Short" : "at Close") + ".");
    G.units.filter(function (x) { return x !== f && alive(x) && !x.down && band(x, f) <= b.r; }).forEach(function (x) { damage(x, Math.max(0, n - areaArmor(x)), null, { area: true }); });
  }
  // a compendium foe falls
  function foeFell(t) {
    var x = ffx(t);
    if (foeKin(t, "priest")) G.priestsDown = (G.priestsDown || 0) + 1;
    if (!t.asleep) used(t, ["boom", "spawn"]);
    if (x.boom && !t.asleep) foeBoom(t, x.boom, "bursts");
    if (x.spawn && !t.asleep) spawnFoe(x.spawn[0], x.spawn[1], t.pos, "get loose where it fell");
    G.units.filter(function (m) { return alive(m) && ffx(m).bound === t.key; }).forEach(function (m) { m.gone = true; used(m, "bound"); used(t, "with"); log("foe", nm(m) + " go with " + nm(t) + "."); });
  }
  // a hero falls near a compendium foe
  function heroFell(t, src) {
    if (src && ffx(src).drop) { used(src, "drop"); addFlame(src, ffx(src).drop); log("foe", nm(src) + " gains " + ffx(src).drop + " Flame over the body."); }
    sideOf("foe").filter(function (f) { return ffx(f).feast && band(f, t) <= 1 && f.HP < f.maxHP && !f.noHeal; }).forEach(function (f) { used(f, "feast"); var h = Math.min(f.maxHP - f.HP, ffx(f).feast * t.T); f.HP += h; log("foe", nm(f) + " feeds on the fallen flame: +" + h + " HP."); });
  }
  function foeStays(m) {
    var x = ffx(m);
    return !!x.noRout || !!x.stay && allies(m).some(function (p) { return x.stay === "*" ? p.kind === "elite" || p.kind === "Legend" : x.stay.indexOf(p.key) >= 0; });
  }
  // a Legend's next phase
  function foePhase(f) {
    moveList(f.def).forEach(function (m) { if (m[0] === "phase" + f.phase) show(f, m[1]); });
    var p = f.def.fx.phase && f.def.fx.phase[f.phase], says = (f.def.phases || {})[f.phase];
    if (says) { log("foe", "<b>" + esc(says[0]) + ".</b> " + nm(f) + " changes (phase " + f.phase + ")." + veil(f, " " + esc(says[1].charAt(0).toUpperCase() + says[1].slice(1)))); moment(f.name + ": " + says[0] + "."); }
    if (!p) return;
    f.guard += p.guard || 0; f.edge += p.edge || 0; f.Def += p.Def || 0; f.reach = Math.max(f.reach, p.reach || 0);
    if (p.healNow && f.noHeal) log("pc", nm(f) + " can't regain HP: its blood runs backward.");
    else if (p.healNow) { var h = Math.round(f.maxHP * p.healNow); f.HP = Math.min(f.maxHP, f.HP + h); log("foe", nm(f) + " regains " + h + " HP."); }
    if (p.meltHaz) addHaz(f.pos, { name: p.meltHaz[0], dmg: p.meltHaz[1], tags: ["lingering"], immune: [f.key] });
    if (p.spawnNow) spawnFoe(p.spawnNow[0], p.spawnNow[1], f.pos);
    if (p.boomNow) foeBoom(f, p.boomNow, "explodes out of its armour");
  }
  // the start of a compendium foe's turn, before its actions are counted
  function foeStart(u) {
    var x = ffx(u), first = !u.once.began;
    if (x === NOFX) return;
    u.once.began = true;
    if (u.praying) { u.praying = false; u.guard -= 1; }
    if (x.form) { u.faceOn = true; used(u, "form"); }
    if (x.clear) { var c = Object.keys(u.st).filter(function (s) { return bad(s) && (x.clear === "all" || x.clear.indexOf(s) >= 0); }); if (c.length) { used(u, "clear"); c.forEach(function (s) { clearStatus(u, s); }); log("foe", nm(u) + " shakes off " + c.join(" and ") + "."); } }
    if (x.cleanse) {
      var who = [u].concat(allies(u).filter(function (p) { return band(p, u) === 0; })).filter(function (p) { return x.cleanse.some(function (s) { return S(p, s); }); })[0];
      if (who) { used(u, "cleanse"); var s1 = x.cleanse.filter(function (s) { return S(who, s); })[0]; clearStatus(who, s1); log("foe", nm(u) + " clears " + s1 + " from " + (who === u ? "itself" : nm(who)) + "."); }
    }
    if (x.regrow && !u.roundFlags.regrow && u.bodies < u.startBodies) { used(u, "regrow"); u.roundFlags.regrow = true; u.bodies++; log("foe", nm(u) + " knits a body back together" + veil(u, " (" + u.bodies + ")") + "."); }
    if (x.regain && !u.once.regain && u.bodies < u.startBodies) { used(u, "regain"); u.once.regain = true; u.bodies++; log("foe", nm(u) + " count again: one body returns" + veil(u, " (" + u.bodies + ")") + "."); }
    if (x.roar && !u.once.roar) {
      var heard = enemies(u).filter(function (h) { return band(h, u) <= 1; });
      if (heard.length) { used(u, "roar"); u.once.roar = true; foeSay(u, "Roar", "Everyone within Short gains Hatred of it."); heard.forEach(function (h) { h.hated = u.id; setStatus(h, "Hatred", 1, u); }); }
    }
    if (x.siege) { var far = enemies(u).filter(function (h) { return band(h, u) >= 2; }); if (far.length) { used(u, "siege"); foeSay(u, "Siege", "No one is safe at a distance."); far.forEach(function (h) { damage(h, x.siege, u); }); } }
    if (x.startSt) enemies(u).filter(function (h) { return band(h, u) <= x.startSt[1]; }).forEach(function (h) { used(u, "startSt"); foeSt(u, h, [[x.startSt[0], 1]]); });
    if (x.whiteFlame) { var wings = allies(u).filter(function (p) { return foeKin(p, "angel") && band(p, u) <= 3; }); if (wings.length) { used(u, "whiteFlame"); wings.forEach(function (p) { addFlame(p, x.whiteFlame); }); log("foe", nm(u) + " feeds the white flame: " + wings.map(nm).join(", ") + " gain " + x.whiteFlame + " Flame."); } }
    if (x.named && !u.roundFlags.named) {
      var rich = enemies(u).filter(function (h) { return !h.crew && h.F > 0 && band(h, u) <= 3; }).sort(function (a, b) { return b.F - a.F; })[0];
      if (rich) { used(u, "named"); u.roundFlags.named = true; var n = Math.min(rich.F, x.named); rich.F -= n; foeSay(u, "Number Called", nm(rich) + " loses " + n + " Flame."); }
    }
    if (x.pin) { var pinned = enemies(u).filter(function (h) { return !h.crew && !S(h, "Immobile"); }).sort(function (a, b) { return band(b, u) - band(a, u); })[0]; if (pinned) used(u, "pin"), foeSt(u, pinned, [["Immobile", 1]]); }
    if (x.hedge && !u.roundFlags.hedge) {
      var spots = ZS().filter(function (z) { return dist(z.i, u.pos) <= x.hedge && !G.units.some(function (y) { return alive(y) && y.pos === z.i; }) && !feat(z.i, 0, "hazard") && enemies(u).some(function (h) { return dist(h.pos, z.i) === 1; }); });
      if (spots.length) { used(u, "hedge"); u.roundFlags.hedge = true; addHaz(pick(spots).i, { name: "Thorn hedge", dmg: 2, tags: [], until: G.round + 2, immune: [u.key] }); }
    }
    if (x.alarm) {
      used(u, "alarm");
      if (first) foeSay(u, "Alarm", "It begins to scream for help. Priests of the Count will come in round " + x.alarm[1] + " if it's still standing.");
      else if (!u.once.alarm && G.round >= x.alarm[1]) { u.once.alarm = true; spawnFoe(x.alarm[0], 6, G.enc.zid[G.enc.map.foes[0]], "answer the alarm"); }
    }
    if (x.arrive && !u.roundFlags.arrive && !S(u, "Stunned")) {
      var to = null, most = 0;
      ZS().forEach(function (z) { if (z.i === u.pos || feat(z.i, 0, "hazard", u)) return; var k = enemies(u).filter(function (h) { return h.pos === z.i; }).length; if (k > most) { most = k; to = z.i; } });
      if (to !== null) { used(u, "arrive"); u.roundFlags.arrive = true; if (u.heldBy) releaseHold(u); setCell(u, to); foeSay(u, "Detonating Arrival", "The ground where he lands isn't there any more."); G.units.filter(function (h) { return h !== u && alive(h) && !h.down && band(h, u) === 0; }).forEach(function (h) { damage(h, x.arrive, u, { area: true }); }); }
    }
  }
  // the end of anyone's turn near a compendium foe, and the end of its own
  function foeEnd(u) {
    if (u.side === "pc") sideOf("foe").forEach(function (f) { var a = ffx(f).aura; if (a && a.end && alive(u) && band(u, f) <= a.r) { used(f, "aura"); log("foe", nm(u) + " ends the turn too close to " + nm(f) + "."); damage(u, a.end, f); } });
    var x = ffx(u);
    if (x.aura && x.aura.own && alive(u)) { used(u, "aura"); log("foe", nm(u) + " is coming apart."); G.units.filter(function (y) { return y !== u && alive(y) && !y.down && band(y, u) <= x.aura.r; }).forEach(function (y) { damage(y, u.T, u, { area: true }); }); }
    if (x.escape && alive(u) && u.acted >= foeTurns(u) && !foesAtClose(u).length) { u.gone = true; used(u, "escape"); log("foe", nm(u) + " sinks back into the depths. It got away."); moment(u.name + " got away."); }
  }
  // a hero walks up to a compendium foe, or away from it
  async function foeWatch(u, from) {
    var fs = sideOf("foe").filter(function (f) { return ffx(f).ward || ffx(f).post; });
    for (var i = 0; i < fs.length && alive(u); i++) {
      var f = fs[i], x = ffx(f), was = dist(from.c, f.pos), now = dist(u.pos, f.pos);
      if (x.ward && now === 0 && was > 0) { used(f, "ward"); log("foe", nm(u) + " walks into the blades around " + nm(f) + "."); damage(u, x.ward, f); }
      if (alive(u) && canAnswer(f) && (x.post === "to" && now === 0 && was > 0 || x.post === "away" && was === 0 && now > 0) && await gmMay(f, "Don't let that pass", nm(u) + (now ? " walks away from " : " walks up to ") + nm(f) + ".", "Press " + u.name, x.post === "away" ? "Uses its interrupt. On a hit, they stop where they stand." : "Uses its interrupt.") && alive(u)) {
        f.intReady = false; used(f, "post");
        log("foe", nm(f) + " doesn't let that pass.");
        var r = await press(f, u);
        if (r && r.hit && x.post === "away" && alive(u) && G.turn) { u.stopNo = G.turn.no; log("foe", nm(u) + " is stopped where they stand."); }
      }
    }
    await settleScars();
  }
  function foeSigReady(f) { return !!(f.def.sig && !f.once.sig && (bloodied(f) || !f.def.sig.bloodied && buildsHalo(f) && f.halo >= 6)); }
  // a Signature that is a Strike, against t
  function foeSigReaches(f, t) {
    if (gunEmpty(f, t)) return false;
    var sg = f.def.sig.fx, canS = f.F >= Math.max(1, guardOf(t, f)) || S(t, "Exposed");
    return f.F > 0 && (sg.strike.ignGuard || canS) && (sg.strike.fold || band(f, t) <= f.reach) && (sg.need !== "bloodied" || bloodied(t));
  }
  // whether a compendium foe's Signature would do anything now
  function foeSigUseful(f) {
    var s = f.def.sig && f.def.sig.fx;
    if (!s) return true;
    if (s.strike) return false; // it takes its Strike: see foeFx
    if (s.dmg && s.area && !(s.self && s.self.flame) && f.F < Math.min(6, f.T + 2)) return false;
    if (s.allies) return allies(f).length > 0;
    return !s.area || !!(s.self) || enemies(f).some(function (h) { return !h.down && band(h, f) <= s.r; });
  }
  async function foeSigFx(f, s, t, tt) {
    var me = s.self || {}, i;
    if (me.clear) Object.keys(f.st).filter(bad).forEach(function (k) { clearStatus(f, k); });
    if (me.flame) { addFlame(f, me.flame); log("foe", nm(f) + " gains " + me.flame + " Flame."); }
    if (me.healPriests && G.priestsDown && !f.noHeal) { var h = Math.min(f.maxHP - f.HP, me.healPriests * G.priestsDown); f.HP += h; log("foe", nm(f) + " regains " + h + " HP from the fallen."); }
    if (me.move) foeSlip(f, me.move);
    if (me.hide) f.st.Concealed = { left: 99 };
    if (me.openNext) f.openNext = true;
    if (s.spawn) spawnFoe(s.spawn[0], s.spawn[1], f.pos, "pour out");
    if (s.allies) {
      var pals = allies(f);
      if (s.allies.clear) pals.forEach(function (p) { Object.keys(p.st).filter(bad).forEach(function (k) { clearStatus(p, k); }); });
      if (s.allies.press) for (i = 0; i < pals.length && !G.over; i++) { var near = alive(pals[i]) && enemies(pals[i]).filter(function (h) { return !h.down && band(h, pals[i]) <= pals[i].reach; })[0]; if (near) await press(pals[i], near); await settleScars(); }
    }
    if (s.area) {
      var hs = enemies(f).filter(function (h) { return !h.down; }), w = f.F, list;
      if (s.area === "band") {
        var best = 0, bn = -1;
        for (i = 0; i <= s.r; i++) { var k = hs.filter(function (h) { return band(h, f) === i; }).length; if (k > bn) { bn = k; best = i; } }
        list = hs.filter(function (h) { return band(h, f) === best; });
      } else if (s.area === "zone") {
        var spot = f.pos, sn = -9;
        ZS().forEach(function (z) { if (dist(z.i, f.pos) > s.r) return; var k = hs.filter(function (h) { return h.pos === z.i; }).length * 2 - allies(f).filter(function (p) { return p.pos === z.i; }).length; if (k > sn) { sn = k; spot = z.i; } });
        list = G.units.filter(function (h) { return h.pos === spot; });
      } else list = (s.area === "field" ? G.units : hs).filter(function (h) { return dist(h.pos, f.pos) <= s.r; });
      if (s.lower) list = list.filter(function (h) { return h.T < f.T; });
      if (s.dmg) { f.F = 0; }
      if (s.dmg || s.st && s.area !== "within") {
        var got = await foeAreaHit(f, list, w, s, f.def.sig.name);
        if (s.flameEach && got) addFlame(f, got);
      } else {
        // a Signature with no attack in it needs no roll
        if (isSorcery(f, "gambit", { move: f.def.sig.name })) list = await gShielded(f, list, 0, f.def.sig.name);
        list.filter(function (h) { return alive(h) && h !== f; }).forEach(function (h) { foeShove(f, h, s.push); foeSt(f, h, s.st); });
        if (s.flameEach && list.length) addFlame(f, list.length * s.flameEach);
      }
      await settleScars();
    }
    if (s.strike && t) {
      var st = s.strike, ex = st.ignGuard || S(t, "Exposed");
      if (st.fold && band(f, t) > f.reach) { if (f.heldBy) releaseHold(f); setCell(f, t.pos); log("foe", nm(f) + " crosses the whole field in one beat of its wings."); }
      var up = t.kind !== "mob";
      await strike(f, t, Math.max(ex ? 1 : guardOf(t, f), f.F), { label: f.def.sig.name, declared: !!st.declared, boons: st.boon || 0, ignoreScale: !!st.ignScale, ignoreArmor: st.pierce >= 99, fxSt: st.st });
      if (st.dropFlame && up && !alive(t)) sideOf("foe").filter(function (p) { return p.key === st.dropFlame[0]; }).forEach(function (p) { addFlame(p, st.dropFlame[1]); });
    }
  }
  // the best friends a foe's action could help now, or null
  function foeHelp(f, a) {
    var pals = allies(f).filter(function (p) { return band(p, f) <= a.r; });
    if (a.who === "devils") pals = pals.filter(function (p) { return foeKin(p, "devil"); });
    if (a.who === "priests") pals = pals.filter(function (p) { return foeKin(p, "priest"); });
    if (a.who === "foes") { var hs = enemies(f).filter(function (h) { return !h.down && h.F > 0 && band(h, f) <= a.r; }); return hs.reduce(function (n, h) { return n + h.F; }, 0) >= 3 ? hs : null; }
    if (a.clear && !a.flame) { pals = pals.concat([f]).filter(function (p) { return Object.keys(p.st).some(bad); }); return pals.length ? pals : null; }
    if (a.who === "either") { var thin = pals.filter(function (p) { return p.kind === "mob" && p.startBodies - p.bodies >= a.bodies; })[0]; if (thin) return [thin]; }
    pals = pals.filter(function (p) { return p.F < 7; });
    if (!pals.length) return null;
    return a.who === "all" || a.who === "devils" || a.who === "priests" ? pals : [pals.sort(function (p, q) { return (q.edge - q.F) - (p.edge - p.F); })[0]];
  }
  function foeAct(f, a, who) {
    var said = [];
    who.forEach(function (p) {
      if (a.drain) { var n = Math.min(p.F, a.drain); p.F -= n; said.push(nm(p) + " loses " + n + " Flame"); return; }
      var grow = a.bodies && p.kind === "mob" && p.bodies < p.startBodies ? Math.min(a.bodies, p.startBodies - p.bodies) : 0;
      if (grow) { p.bodies += grow; said.push(nm(p) + " regains " + grow + (grow > 1 ? " bodies" : " body")); }
      if (a.flame && !(grow && a.who === "either")) { addFlame(p, a.flame); said.push(nm(p) + " gains " + a.flame + " Flame"); }
      var s0 = a.clear && Object.keys(p.st).filter(bad)[0];
      if (s0) { clearStatus(p, s0); said.push(nm(p) + " is no longer " + s0); }
    });
    foeSay(f, a.n, said.join(", ") + ".");
  }
  // the actions a compendium foe can take for its friends now, each with who it would reach
  function foeActs(f, tt) {
    if (tt.used.act) return [];
    return (ffx(f).acts || []).filter(function (a) { return !(a.once && f.once["act" + a.n]) && !f.roundFlags["act" + a.n]; })
      .map(function (a) { return { a: a, who: foeHelp(f, a) }; }).filter(function (o) { return o.who; });
  }
  function foeDoAct(f, o, tt) {
    tt.used.act = true; tt.acts--; f.roundFlags["act" + o.a.n] = true; if (o.a.once) f.once["act" + o.a.n] = true;
    foeAct(f, o.a, o.who);
  }
  // the gambits it can afford that would do something to t
  function gamOff(f) { return ffx(f).firstGambit && !f.once.gambit ? ffx(f).firstGambit : 0; }
  function foeGams(f, t) {
    var x = ffx(f), off = gamOff(f);
    return (x.gam || []).filter(function (m) {
      if (f.F < m.cost - off || band(f, t) > Math.max(m.r, m.r ? 0 : f.reach)) return false;
      if (m.burst) return enemies(f).filter(function (h) { return !h.down && band(h, f) === 0; }).length >= 1 && !S(t, m.st[0][0]);
      if (m.held) return !f.holding && !t.heldBy && !t.crew;
      if (m.hate) return !S(t, "Hatred") && !t.crew && heroes().some(function (h) { return h !== t && alive(h); });
      if (m.st) return m.st.some(function (s) { return !S(t, s[0]); });
      return !m.push || !S(t, "Immobile");
    });
  }
  async function foeGambit(f, t, m, tt) {
    var off = gamOff(f);
    tt.acts--; f.once.gambit = true;
    var cost = Math.max(0, m.cost - off);
    if (m.burst) {
      f.F -= cost; gainHalo(f);
      await foeAreaHit(f, enemies(f).filter(function (h) { return band(h, f) === 0; }), 0, { st: m.st }, m.n);
      return;
    }
    await gambit(f, t, cost, m.n, function (h) {
      if (m.pull && band(h, f) > 0) pullToward(h, f);
      if (!alive(h)) return;
      if (m.held && hunts(h) && gimmune(h, "Immobile")) log("pc", nm(h) + " can't be held while their Quarry is in sight (Relentless Pursuit).");
      else if (m.held) {
        h.heldBy = f.id; f.holding = h.id; setCell(h, f.pos);
        h.st.Immobile = { left: 99, src: f.id };
        m.held.st.forEach(function (s) { h.st[s] = { left: 99, src: f.id }; });
        h.swallow = m.held.st.slice(); h.swallowDmg = m.held.dmg === "edge" ? f.def.edge : m.held.dmg;
        log("foe", nm(f) + " swallows " + nm(h) + ": held, and hurt for " + h.swallowDmg + " at the start of each turn until freed.");
        return;
      }
      foeSt(f, h, m.st);
      if (m.hate) {
        var pal = heroes().filter(function (p) { return p !== h && alive(p); }).sort(function (a, b) { return band(a, h) - band(b, h); })[0];
        if (pal) { h.hated = pal.id; setStatus(h, "Hatred", 1, f); log("foe", nm(h) + " turns on " + nm(pal) + ": Hatred."); }
      }
      if (m.drain && h.F > 0) { var n = Math.min(h.F, m.drain); h.F -= n; log("foe", nm(h) + " loses " + n + " Flame."); }
      if (m.halo && h.halo) { h.halo = 0; log("foe", nm(h) + "'s Halo goes out."); }
      if (m.dmg) damage(h, m.dmg, f);
      foeShove(f, h, m.push);
    });
  }
  // a compendium foe picks one of its own moves over a plain attack: returns
  // "strike" (it used its Strike or gambit), "act", or "" to attack as usual
  async function foeFx(f, t, tt, struck) {
    var x = ffx(f), g = guardOf(t, f), canS = f.F >= Math.max(1, g) || S(t, "Exposed");
    var kill = canS && !x.noStrike && t.kind !== "mob" && band(f, t) <= f.reach && Math.max(g, f.F) + f.edge - armorOf(t) >= t.HP + t.vig;
    var sg = f.def.sig && f.def.sig.fx;
    if (sg && sg.strike && !struck && foeSigReady(f) && foeSigReaches(f, t)) {
      tt.acts--; await foeSignature(f, t); return "strike";
    }
    var act = kill ? null : foeActs(f, tt)[0];
    if (act) { foeDoAct(f, act, tt); return "act"; }
    if (struck || kill) return "";
    var gams = foeGams(f, t);
    if (!gams.length) return "";
    var m = pick(gams);
    if (rnd() > (!canS || x.noStrike ? 0.9 : f.role === "controller" ? 0.7 : 0.4)) return "";
    await foeGambit(f, t, m, tt);
    return "strike";
  }
  // before a compendium foe picks its target: true if its turn is already over
  async function foeOpen(f, tt) {
    var x = ffx(f);
    if (x === NOFX) return false;
    if (x.prayer && !f.once.prayer) {
      f.once.prayer = true; f.praying = true; f.guard += 1; addFlame(f, 2);
      foeSay(f, "Prayer for Forgiveness", "It makes no attack: +2 Flame and +1 Guard until its next turn. Now is the time to give up.");
      return true;
    }
    // free bands, spent getting to someone
    if (x.slip && !f.roundFlags.slip && !t0Stuck(f) && !f.heldBy) {
      var near = enemies(f).filter(function (h) { return !h.down; }).sort(function (a, b) { return band(a, f) - band(b, f); })[0];
      for (var i = 0; near && i < x.slip && alive(f) && band(f, near) > f.reach; i++) {
        var to = toward(f, near);
        if (to.to === f.pos || feat(to.to, 0, "hazard", f)) break;
        f.roundFlags.slip = true; used(f, "slip");
        if (!await stepUnit(f, to, "slip", true)) break;
      }
      if (f.roundFlags.slip) log("foe", nm(f) + " covers the ground for free.");
    }
    return false;
  }
  // its next Strike treats the target as Exposed (a Pursuer's bounty, a mother's patience)
  function foeOpens(f, t) {
    var x = ffx(f);
    return x !== NOFX && !S(t, "Exposed") && t.kind !== "mob" && band(f, t) <= f.reach && !!(f.openNext || x.first && x.first.exposed && !f.once.firstStrike);
  }
  function foeOpening(f, t) {
    if (!foeOpens(f, t)) return;
    setStatus(t, "Exposed", 1, f);
    if (S(t, "Exposed")) { f.openNext = false; log("foe", nm(f) + " knows just where to hit " + nm(t) + ": <b>Exposed</b>."); }
  }
  // a rush that is more than a run: Bloody Charge, Trample
  function foeCharge(f, tt) {
    var c = ffx(f).charge;
    if (!c) return;
    tt.charged = true; used(f, "charge");
    if (c.shove) enemies(f).filter(function (h) { return band(h, f) === 0; }).forEach(function (h) { foeShove(f, h, 1); });
  }
  function foeStrikeOpts(f, tt) {
    var c = tt.charged && ffx(f).charge, o = ffx(f).ignScale ? { ignoreScale: true } : {};
    if (c) { tt.charged = false; if (c.edge) o.edge = c.edge; if (c.push) o.fxPush = c.push; if (c.burst) o.fxBurst = true; }
    return o;
  }

  // a leader's order names whoever takes it
  function leadSays(f, gang) {
    var say = f.def.leadText || "demands the royal toll: the gang attacks now";
    if (f.def.leads !== "*" && gang.key === f.def.leads) return say;
    if (f.def.leadAny) return (f.key === "vash" ? "points at an obstacle: " : "demands the royal toll: ") + nm(gang) + " attacks now";
    return say.replace(/the (?:muscle|acolytes|legion) attacks? now/, function () { return nm(gang) + " attacks now"; });
  }

  function foeReady(f, t, tt) { tt.used.Ready = true; tt.acts--; f.readyOn = t.id; f.st.Ready = { left: 99 }; log("foe", nm(f) + " readies a Press against " + nm(t) + "."); }
  function foeGuardUp(f, tt) { tt.used["Guard Up"] = true; tt.acts--; delete f.st.Overextended; f.st.Guarded = { left: 99 }; log("foe", nm(f) + " guards up: +2 Defense until its next turn."); }
  function foeGather(f, tt) { tt.used.Gather = true; tt.acts--; addFlame(f, 1); log("foe", nm(f) + " gathers itself: +1 Flame."); }

  // ------------------------------------------------------------ the GM seat
  // Someone can run the foes (G.gm names the player; UI.setup.gm before the
  // fight). A foe's turn then stops at a list of what it could do now, made
  // afresh after each thing it does. Each entry is plain data, so a guest can
  // be shown it: a key, a label, and what it needs (t a target, to a zone, min
  // and max a wager). `off` says why it can't be used. The rules are the same
  // ones the computer follows; its interrupts ask first (gmReact, gmMay, gmSlip).
  function gmRuns(f) { return !!(G && G.gm && f && f.side === "foe" && !TUT.on && (NET.on ? !NET.gmAway() : G.gm === NET.HOST)); }
  function gmAim(w) { if (w.ts.indexOf(UI.sel) >= 0) return; var f = w.u, near = w.ts.map(byId).sort(function (a, b) { return band(a, f) - band(b, f); })[0]; UI.sel = near ? near.id : null; }
  function gamText(m) {
    var out = [];
    if (m.burst) out.push("everyone at Close");
    if (m.held) out.push("swallowed: held, and hurt each turn until freed");
    if (m.st && m.st.length) out.push(m.st.map(function (x) { return x[0]; }).join(" and "));
    if (m.hate) out.push("Hatred of one of its own allies");
    if (m.drain) out.push("loses " + m.drain + " Flame");
    if (m.halo) out.push("its Halo goes out");
    if (m.dmg) out.push(m.dmg + " damage");
    if (m.pull) out.push("pulled one band");
    if (m.push) out.push("pushed " + m.push + (m.push > 1 ? " bands" : " band"));
    return "On a hit: " + out.join(", ") + ".";
  }
  function actText(a, who) {
    var out = [];
    if (a.drain) out.push("lose " + a.drain + " Flame");
    if (a.bodies) out.push("regain " + a.bodies + (a.bodies > 1 ? " bodies" : " body"));
    if (a.flame) out.push("gain " + a.flame + " Flame");
    if (a.clear) out.push("shake off a status");
    return who.map(function (p) { return p.name; }).join(", ") + ": " + out.join(", ") + ".";
  }
  function gmChoices(f, tt, only, blocked) {
    var out = [], acts = tt.acts, x = ffx(f), noAct = acts < 1 ? "no actions left" : "";
    function add(o, run) { o.key = [o.id, o.n || "", o.t || "", o.to === undefined ? "" : o.to].join("|"); o.run = run; out.push(o); }
    // Hatred is only a curse on attacking anyone else; a hold or a trick leaves it no choice
    var ts = (only && !S(f, "Hatred") ? [only] : enemies(f)).filter(function (t) { return alive(t) && !t.down && !t.vanishTill && !(f.noAtkOn && f.noAtkOn.id === t.id); });
    var made = f.kind === "mob" && (tt.pressed || tt.struck) ? "a mob makes one attack a turn" : "";
    var noStrike = first(noAct, tt.struck ? "already used its Strike" : "", made), noPress = first(noAct, tt.pressed ? "already Pressed" : "", made);

    // moving
    var at = foesAtClose(f).length, wd = at ? withdrawCost(f) : 0;
    if (S(f, "Prone") && !tt.moved) add({ id: "Stand up", kind: "move", slot: "Move", text: "Its free move gets it up." }, function () { tt.moved = true; clearStatus(f, "Prone"); log("foe", nm(f) + " stands up."); });
    else if (!canMove(f) && wd < 9) links(f.pos).forEach(function (z) {
      var np = { c: z, r: 0 };
      if (blocked(np)) return;
      if (x.slip && !t0Stuck(f) && (tt.slips ? tt.slips < x.slip : !f.roundFlags.slip)) {
        add({ id: "slip", kind: "zone", to: z, cost: "Free step" }, async function () { tt.slips = (tt.slips || 0) + 1; f.roundFlags.slip = true; used(f, "slip"); await stepUnit(f, { to: z }, "slip", true); });
      } else if (f.role === "skirmisher" && (tt.pressed || tt.struck) && !tt.back) {
        add({ id: "back", kind: "zone", to: z, cost: "Step back: free" }, async function () { tt.back = true; await stepUnit(f, { to: z }, "slip"); });
      } else if (!tt.moved) {
        var slow = slowU(f);
        if (wd <= acts && !diffNeed(f, np, "move", wd)) add({ id: "move", kind: "zone", to: z, cost: [wd ? "Withdraw" : "Move", slow ? "Sprint (Difficult)" : ""].filter(Boolean).join(" + ") + (wd + (slow ? 1 : 0) ? ": " + (wd + (slow ? 1 : 0)) + " action" + (wd + (slow ? 1 : 0) > 1 ? "s" : "") : "") }, function () { return foeWalk(f, [z]); });
      }
      if (acts < 1 || tt.used.Sprint || diffNeed(f, np, "sprint") || !tt.moved && !(x.charge && !at)) return;
      if ((f.reach === 0 || x.charge) && !noPress) ts.filter(function (t) { return t.pos === z; }).forEach(function (t) {
        add({ id: "Rush", kind: "attack", t: t.id, to: z, slot: "Press + Move", odds: "press", text: "Sprint in and Press " + t.name + " for the same action." }, async function () {
          tt.acts--; tt.used.Sprint = true;
          if (await stepUnit(f, { to: z }, "sprint") && alive(f) && alive(t) && band(f, t) === 0) { tt.pressed = true; await foeRushIn(f, t, tt, x.charge ? "charges" : "rushes in"); }
        });
      });
      if (tt.moved) add({ id: "sprint", kind: "zone", to: z, cost: "Sprint: 1 action" }, async function () { tt.acts--; tt.used.Sprint = true; await stepUnit(f, { to: z }, "sprint"); });
    });

    // on someone
    ts.forEach(function (t) {
      var far = band(f, t) > f.reach ? "out of reach" : "", open = S(t, "Exposed") || foeOpens(f, t), g = Math.max(1, guardOf(t, f)), min = open ? 1 : g;
      function on(o, run) { o.t = t.id; add(o, run); }
      on({ id: "Press", kind: "attack", slot: "Press", odds: "press", off: first(noPress, far), text: "A hit gives +2 Flame and lowers " + t.name + "'s Guard by 1." }, async function () { tt.pressed = true; tt.acts--; await press(f, t); });
      if (!x.noStrike) on({ id: "Strike", kind: "attack", slot: "Strike", odds: "strike", min: min, max: f.F, off: first(noStrike, far, gunEmpty(f, t) ? "its gun is empty: load it first" : "", f.F < min ? "needs " + min + " Flame (Guard " + g + ")" : ""),
        text: "Damage is the wager plus Edge " + f.edge + ", less Armor " + armorOf(t) + ". A miss loses 1 Flame, or all of it if it wagered everything." }, async function (w) {
        tt.struck = true; tt.acts--; foeOpening(f, t);
        if (f.key === "nand" && f.phase >= 2) await goldStrike(f, t, w); else await strike(f, t, w, foeStrikeOpts(f, tt));
      });
      if (foeSigReady(f) && f.def.sig.fx && f.def.sig.fx.strike && !noStrike && foeSigReaches(f, t)) on({ id: "Signature", label: f.def.sig.name, kind: "sig", slot: "Strike", text: f.def.sig.text }, async function () { tt.struck = true; tt.acts--; await foeSignature(f, t); });
      if (!noStrike) {
        var gam = function (label, cost, text, run) { on({ id: "gambit", n: label, label: label, kind: "gambit", slot: "Strike", flame: cost, odds: "gambit", text: text }, async function () { tt.struck = true; await run(); }); };
        foeGams(f, t).forEach(function (m) { gam(m.n, Math.max(0, m.cost - gamOff(f)), gamText(m), function () { return foeGambit(f, t, m, tt); }); });
        if (canRoll(f, t)) gam("Death Roll", 3, "On a hit: Prone, and its Edge in damage.", function () { return deathRoll(f, t, tt); });
        if (canCall(f, t)) gam("Voice in the Dark", 2, "On a hit: Hatred of " + f.name + ".", function () { return darkVoice(f, t, tt); });
        if (canLie(f, t)) gam("Born Liar", 2, "On a hit: Hatred of " + lieAbout(f).name + ".", function () { return foeLie(f, t, tt); });
        if (canPaw(f, t)) gam("Lord Androsphinx", 4, "On a hit: pushed one band and Prone.", function () { return foePaw(f, t, tt); });
        if (!far && f.F >= 3 && !S(t, "Immobile")) gam("Shove", 3, "On a hit: pushed one band. Into a hazard, it hurts.", function () { return foeShoveOff(f, t, tt); });
      }
      var gang = !tt.used.toll && !noAct && gangOf(f);
      if (gang && band(gang, t) <= gang.reach + 1) on({ id: "order", label: "Send " + gang.name, kind: "support", slot: "Action", text: gang.name + " steps up and attacks " + t.name + " now." }, function () { return foeToll(f, gang, tt, t); });
      if (far && !noPress && !tt.used.Ready) on({ id: "Ready", kind: "util", slot: "Press", text: "Press " + t.name + " when they come into reach, before its next turn." }, function () { tt.pressed = true; foeReady(f, t, tt); });
    });

    // on its own
    if (gunEmpty(f) && !(tt.moved && noAct) && !(S(f, "Prone") && !tt.moved)) add({ id: "Load", kind: "util", slot: tt.moved ? "Action" : "Move", text: "Its gun is empty: it can't Strike with it until it's loaded." }, function () { loadGun(f); });
    if (!noAct) {
      if (canBlacken(f) && !tt.struck && atFeet(f).length) add({ id: "Black flame", kind: "attack", slot: "Strike", flame: f.F, text: "Once a fight: all its Flame, at everyone at Close, friend or foe (" + atFeet(f).map(function (u) { return u.name; }).join(", ") + ")." }, function () { tt.struck = true; return blackFlame(f, tt); });
      foeActs(f, tt).forEach(function (o) { add({ id: "act", n: o.a.n, label: o.a.n, kind: "support", slot: "Action", text: actText(o.a, o.who) }, function () { foeDoAct(f, o, tt); }); });
      if (canBid(f)) add({ id: "Open the Bidding", kind: "support", slot: "Action", text: "Once a round: each of its allies gains 2 Flame." }, function () { foeBid(f, tt); });
      if (foeSigReady(f) && !(f.def.sig.fx && f.def.sig.fx.strike) && foeSigUseful(f)) add({ id: "Signature", label: f.def.sig.name, kind: "sig", slot: "Free", text: f.def.sig.text }, function () { return foeSignature(f); });
      if (x.prayer && !f.once.prayer && !tt.pressed && !tt.struck) add({ id: "Prayer", label: "Prayer for Forgiveness", kind: "support", slot: "Whole turn", text: "Once a fight: +2 Flame and +1 Guard, and its turn ends." }, async function () { await foeOpen(f, tt); return "end"; });
      if (!tt.used["Guard Up"]) add({ id: "Guard Up", kind: "util", slot: "Action", text: "+2 Defense until its next turn." }, function () { foeGuardUp(f, tt); });
      if (!tt.used.Gather) add({ id: "Gather", kind: "util", slot: "Action", text: "+1 Flame." }, function () { foeGather(f, tt); });
      if (f.heldBy || f.holding) add({ id: "Break free", label: f.heldBy ? "Break free" : "Let go", kind: "util", slot: "Action", text: f.heldBy ? "Get out of the hold." : "Drop who it's holding." }, function () {
        var h = byId(f.heldBy || f.holding); tt.acts--;
        releaseHold(f.heldBy ? f : h); log("foe", nm(f) + (f.heldBy ? " breaks free of " : " lets go of ") + nm(h) + ".");
        only = null;
      });
    }
    return { opts: out, ts: ts.map(function (t) { return t.id; }) };
  }
  // the turn of a foe someone is running: "auto" if the computer should finish it
  async function gmTurn(f, tt, only, blocked) {
    while (alive(f) && !G.over && G.turn === tt) {
      await settleScars();
      if (!enemies(f).some(function (h) { return !h.down; })) return "end";
      if (only && !(f.heldBy === only.id || f.holding === only.id || S(f, "Hatred") || gtag(f, "mirror"))) only = null;
      var c = gmChoices(f, tt, only, blocked);
      if (!c.opts.some(function (o) { return !o.off; })) return "end";
      var got = await gmAsk(f, c);
      if (got === "again") continue;
      if (got === "end" || got === "auto") return got;
      G.busy = true; render();
      var r; try { r = await got.o.run(got.w); } finally { G.busy = false; }
      if (r === "end") return r;
    }
    return "end";
  }
  function gmAsk(f, c) {
    return new Promise(function (resolve) {
      var w = G.waiting = { kind: "foe", u: f, ts: c.ts, opts: c.opts.map(function (o) { var d = Object.assign({}, o); delete d.run; return d; }), resolve: function (key, wager) {
        var o = c.opts.filter(function (q) { return q.key === key; })[0];
        if (key !== "end" && key !== "auto" && key !== "again" && (!o || o.off)) return;
        G.waiting = null; if (localU(f)) UI.gm = null;
        resolve(o ? { o: o, w: o.min === undefined ? undefined : clamp(Math.floor(+wager) || 0, o.min, o.max) } : key);
      } };
      if (localU(f)) { UI.gm = null; gmAim(w); }
      render();
    });
  }
  // which foe acts next, picked by whoever runs them
  function gmPick(ready) {
    if (!ready.some(gmRuns) || ready.length < 2) return Promise.resolve(nextFoe(ready));
    return new Promise(function (resolve) {
      G.waiting = { kind: "choose", foe: true, ready: ready, resolve: function (u) { G.waiting = null; resolve(u); } };
      render();
    });
  }

  // ---- the game master's tools: change the fight while it waits for someone.
  // For whoever started it, and a friend who runs the foes (their taps come here through play-together.js).
  var MAXTOKENS = 14;
  // the statuses a game master can put on anyone: the rest point at someone, or come with a move
  var GMST = ["Blinded", "Concealed", "Dazed", "Exposed", "Guarded", "Immobile", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned", "Vulnerable", "Weakened"];
  function toolsFor() { return !!G && !G.over && !TUT.on && (!NET.guest || G.gm === NET.me); }
  function toolsReady() { return !!G.waiting && !G.busy && !UI.modal && !UI.pushPick; }
  async function gmTool(m) {
    if (!G || G.over || TUT.on || !toolsReady()) return;
    var u = m.id !== undefined ? byId(String(m.id)) : null, n = clamp(Math.round(+m.n) || 0, -20, 20), by = " <small>(game master)</small>", tok = G.token;
    if (m.op === "end") { G.undo = null; G.hist = []; UI.pending = null; callIt(m.how === "win" ? "win" : "lose"); return; }
    if (m.op === "add") {
      if (!has(FOES, m.key) || !FOES[m.key].list || sideOf("foe").length >= MAXTOKENS || !ZS()[+m.zone]) return;
      u = spawnFoe(m.key, 0, +m.zone); u.acted = foeTurns(u); // it acts from next round
    } else if (m.op === "feat" || m.op === "unfeat") {
      var z = ZS()[+m.zone], f; if (!z) return;
      if (m.op === "feat") {
        f = MAPS.LAY[+m.n]; if (!f || (z.feats || []).length > 5) return;
        z.feats = (z.feats || []).concat([Object.assign(JSON.parse(JSON.stringify(f.f)), { by: "the game master" })]);
        log("scene", esc(z.name) + " changes: " + esc(f.label.toLowerCase()) + by + ".");
      } else {
        f = (z.feats || [])[+m.n]; if (!f || f.name !== m.name) return;
        z.feats = z.feats.filter(function (x) { return x !== f; });
        log("scene", esc(z.name) + " changes: " + esc(f.name.toLowerCase()) + " is gone" + by + ".");
      }
    } else if (!u || !(alive(u) || u.side === "pc" && u.down)) return;
    else if (m.op === "move") {
      var to = ZS()[+m.zone]; if (!to || to.i === u.pos) return;
      if (u.heldBy) releaseHold(u);
      if (u.holding && byId(u.holding)) releaseHold(byId(u.holding));
      // it isn't their own movement: nothing that counts a turn's steps should see it
      var mt = u.movedTurn, bt = u.bandsTurn, pp = u.prevPos; setCell(u, to.i); u.movedTurn = mt; u.bandsTurn = bt; u.prevPos = pp;
      log("hand", nm(u) + (u.kind === "mob" ? " are" : " is") + " now at " + esc(to.name) + by + ".");
    } else if (m.op === "st") {
      if (GMST.indexOf(m.s) < 0 || u.st[m.s] && u.st[m.s].left >= 50) return;
      if (m.s === "Exposed" && u.kind === "mob") { log("info", "A mob can't be Exposed."); render(); return; }
      // the game master's word: what a creature shrugs off or ignores doesn't come into it
      u.st[m.s] = { left: m.long ? 99 : G.turn && G.turn.u === u ? 2 : 1, src: null };
      log("hand", nm(u) + (u.kind === "mob" ? " are " : " is ") + m.s + by + ".");
    } else if (m.op === "unst") {
      if (!has(u.st, m.s)) return;
      clearStatus(u, m.s); if (m.s === "Hatred") { u.hated = null; u.leash = null; }
      log("hand", nm(u) + (u.kind === "mob" ? " are" : " is") + " no longer " + esc(m.s) + by + ".");
    }
    else if (m.op === "say") {
      var mv = byHand(u).filter(function (x) { return x.i === +m.n; })[0]; if (!mv) return;
      show(u, mv.m[1]); log("foe", nm(u) + ": <b>" + esc(mv.m[1]) + "</b>. " + esc(mv.m[2]) + by); render(); return;
    } else if (m.op === "out" && u.side === "foe") {
      if (u.heldBy) releaseHold(u);
      if (u.holding && byId(u.holding)) releaseHold(byId(u.holding));
      u.gone = true; log("foe", nm(u) + (u.kind === "mob" ? " leave" : " leaves") + " the fight" + by + ".");
    } else if (m.op === "flame" && n) {
      n = Math.max(-u.F, n); if (!n) return;
      if (n > 0) addFlame(u, n); else u.F += n;
      log("hand", nm(u) + (n > 0 ? " gains " : " loses ") + Math.abs(n) + " Flame" + by + ".");
    } else if (m.op === "hp" && n) {
      var mob = u.kind === "mob";
      if (mob) {
        n = Math.max(-u.bodies, Math.min(12 - u.bodies, n)); if (!n) return;
        u.bodies += n; u.startBodies = Math.max(u.startBodies, u.bodies);
        log("hand", nm(u) + (n > 0 ? " gain " : " lose ") + Math.abs(n) + (Math.abs(n) > 1 ? " bodies" : " body") + by + "." + veil(u, " " + u.bodies + " now."));
        if (u.bodies <= 0) defeat(u, null); else if (n < 0) routCheck(u);
      } else if (n < 0) {
        n = Math.max(-u.HP, n); if (!n) return;
        log("hand", "A change to " + nm(u) + "'s HP" + by + ":"); damage(u, -n, null, { past: true });
      } else {
        if (u.side === "foe") u.maxHP = Math.max(u.maxHP, u.HP + n); else n = Math.min(n, u.maxHP - Math.max(0, u.HP));
        if (!n) return;
        u.HP = Math.max(0, u.HP) + n; log("hand", nm(u) + " regains " + n + " HP" + by + ".");
        if (u.down) { u.down = false; log("pc", nm(u) + " is back up."); }
      }
    } else return;
    G.undo = null; G.hist = []; UI.pending = null; // there's no way back past this
    await settleScars();
    if (G.token !== tok) return;
    checkOver();
    var w = G.waiting;
    if (w && w.kind === "choose") { for (var i = w.ready.length; i--;) if (!alive(w.ready[i])) w.ready.splice(i, 1); if (!w.ready.length) w.resolve(); else saveFight(); }
    else if (w && w.kind === "foe") w.resolve("again");
    else if (w && w.kind === "act" && !alive(w.u)) w.resolve();
    render();
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  // the moves on its card that the game leaves to a person
  function byHand(u) { return u.def && u.def.list ? u.def.list.map(function (m, i) { return { m: m, i: i }; }).filter(function (x) { return x.m[3] === "not" && x.m[1] && !/^phase/.test(x.m[0]); }) : []; }
  function toolsHtml() {
    if (!UI.tools || !toolsFor()) return "";
    var off = toolsReady() || NET.guest && !G.busy ? "" : " disabled", add = UI.toolAdd || (UI.toolAdd = {}), kept = UI.kept || (UI.kept = {});
    function b(op, id, n, text, label) { return '<button type="button" class="kp-btn kp-sm" data-tool="' + op + '" data-id="' + esc(id) + '" data-n="' + n + '" aria-label="' + esc(label) + '"' + off + ">" + text + "</button>"; }
    function pick(k, label, opts) { return '<select data-tooladd="' + esc(k) + '" aria-label="' + esc(label) + '">' + opts.map(function (o) { return '<option value="' + esc(String(o[0])) + '"' + (String(add[k]) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; }
    function go(op, id, text, label) { return '<button type="button" class="kp-btn kp-sm" data-tool="' + op + '" data-id="' + esc(id) + '" aria-label="' + esc(label) + '"' + off + ">" + text + "</button>"; }
    function moreHtml(u) {
      var on = Object.keys(u.st).filter(function (x) { return x !== "Knotted"; });
      return '<details data-keep="more-' + esc(u.id) + '"' + (kept["more-" + u.id] ? " open" : "") + "><summary>Move, statuses" + (on.length ? ": " + esc(on.join(", ")) : "") + "</summary>" +
        '<div class="kp-toolrow">' + pick("mv" + u.id, "Where " + u.name + " goes", ZS().filter(function (z) { return z.i !== u.pos; }).map(function (z) { return [z.i, "To " + z.name]; })) + go("move", u.id, "Move", "Move " + u.name) + "</div>" +
        '<div class="kp-toolrow">' + pick("st" + u.id, "A status for " + u.name, GMST.map(function (x) { return [x, x + ", its next turn"]; }).concat(GMST.map(function (x) { return [x + "|", x + ", until you clear it"]; }))) + go("st", u.id, "Add", "Add the status to " + u.name) + "</div>" +
        (on.length ? '<div class="kp-row">' + on.map(function (x) { return '<button type="button" class="kp-btn kp-sm" data-tool="unst" data-id="' + esc(u.id) + '" data-n="' + esc(x) + '" aria-label="Clear ' + esc(x) + " from " + esc(u.name) + '"' + off + ">" + esc(x) + " ✕</button>"; }).join("") + "</div>" : "") + "</details>";
    }
    function groundHtml() {
      var zs = ZS(), z = zs[add.gz] || zs[0], fs = z.feats || [];
      return '<details data-keep="ground"' + (kept.ground ? " open" : "") + "><summary>Change the ground</summary><div class=\"kp-toolrow\">" + pick("gz", "Which zone", zs.map(function (q) { return [q.i, q.name]; })) + "</div>" +
        (fs.length ? '<div class="kp-row">' + fs.map(function (f, i) { return '<button type="button" class="kp-btn kp-sm" data-tool="unfeat" data-id="' + z.i + '" data-n="' + i + '" data-name="' + esc(f.name) + '" aria-label="Take ' + esc(f.name) + " out of " + esc(z.name) + '"' + off + ">" + esc(f.name) + " ✕</button>"; }).join("") + "</div>" : '<p class="kp-hint">Nothing special there now.</p>') +
        '<div class="kp-toolrow">' + pick("gf", "What to add", MAPS.LAY.map(function (l, i) { return [i, l.label]; })) + go("feat", String(z.i), "Add", "Add it to " + z.name) + "</div></details>";
    }
    function row(u) {
      var mob = u.kind === "mob", what = mob ? "bodies" : "HP", at = hid(u) ? what : mob ? u.bodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + " HP";
      function s(op, n, w) { return b(op, u.id, n, (n > 0 ? "+" : "−") + Math.abs(n), u.name + ": " + (n > 0 ? "add " : "take ") + Math.abs(n) + " " + w); }
      return '<div class="kp-tool"><div>' + nm(u) + (u.down ? " (down)" : "") + (u.side === "foe" ? b("out", u.id, 0, "Leaves", u.name + " leaves the fight") : "") + "</div>" +
        '<div class="kp-toolrow">' + (mob ? "" : s("hp", -5, what)) + s("hp", -1, what) + "<b>" + at + "</b>" + s("hp", 1, what) + (mob ? "" : s("hp", 5, what)) + "</div>" +
        (u.side === "foe" ? byHand(u).map(function (x) { return '<div class="kp-toolrow"><button type="button" class="kp-btn kp-sm kp-toolsay" data-tool="say" data-id="' + esc(u.id) + '" data-n="' + x.i + '"' + off + ">Use " + esc(x.m[1]) + "</button></div>"; }).join("") : "") +
        moreHtml(u) + '<div class="kp-toolrow">' + s("flame", -1, "Flame") + "<b>🔥 " + u.F + "</b>" + s("flame", 1, "Flame") + "</div></div>";
    }
    var groups = {}, zone = ZS()[add.zone] ? +add.zone : G.enc.zid && G.enc.map.foes ? G.enc.zid[G.enc.map.foes[0]] : 0;
    FIGHTS.catalogue().forEach(function (k) { var f = FOES[k], g = f.own ? "Your monsters" : "Tier " + ROMAN[f.T]; (groups[g] = groups[g] || []).push(k); });
    var notes = NET.guest ? NET.gmNotes() : G.camp ? CAMP.notes() : "", full = sideOf("foe").length >= MAXTOKENS;
    return '<div class="kp-modal kp-tools" role="dialog" aria-modal="true" aria-label="Game master\'s tools"><div class="kp-mbox"><h3>Game master\'s tools</h3>' +
      (off ? '<p class="kp-hint" role="status">Something is happening in the fight. You can change it as soon as it waits for someone.</p>' : "") + CAMP.notesHtml(notes, CAMP.cardsHtml(NET.guest ? NET.gmCards() : G.camp ? CAMP.cards() : [])) + CAMP.callForm() +
      (G.hide && !NET.guest && !G.gm ? '<label class="kp-chk"><input type="checkbox" data-peek ' + (UI.peek ? "checked" : "") + "> Show me the foes' stats" + (NET.on ? " (they stay hidden from your friends)" : "") + "</label>" : "") +
      '<div class="kp-row">' + BAG.awardBtn() + "</div>" +
      "<h4>The foes</h4>" + sideOf("foe").map(row).join("") +
      groundHtml() + '<h4>Add a foe</h4><div class="kp-tooladd"><label>Who <select data-tooladd="key">' + Object.keys(groups).sort(function (x, y) { return (y === "Your monsters") - (x === "Your monsters"); }).map(function (g) { return '<optgroup label="' + esc(g) + '">' + groups[g].map(function (k) { return '<option value="' + esc(k) + '"' + (add.key === k ? " selected" : "") + ">" + esc(FOES[k].name) + "</option>"; }).join("") + "</optgroup>"; }).join("") + "</select></label>" +
      '<label>Where <select data-tooladd="zone">' + ZS().map(function (z) { return '<option value="' + z.i + '"' + (zone === z.i ? " selected" : "") + ">" + esc(z.name) + "</option>"; }).join("") + '</select></label><button type="button" class="kp-btn" data-tool="add"' + (full ? " disabled" : off) + ">Add</button></div>" +
      '<p class="kp-hint">' + (full ? "The map is full." : "It arrives now and acts from the next round.") + "</p>" +
      "<h4>The heroes</h4>" + G.units.filter(function (u) { return u.side === "pc" && (alive(u) || u.down) && !u.gone && !u.summon; }).map(row).join("") +
      '<h4>End the fight early</h4><div class="kp-row">' + [["win", "The party wins"], ["lose", "The party loses"]].map(function (o) { return '<button type="button" class="kp-btn' + (UI.toolSure === o[0] ? " kpf-sure" : "") + '" data-tool="end" data-id="' + o[0] + '"' + off + ">" + (UI.toolSure === o[0] ? "End it now?" : o[1]) + "</button>"; }).join("") + "</div>" +
      '<p class="kp-hint">Nobody takes a Wound for a fight that ends this way. Changes made here can\'t be undone with Undo.</p><div class="kp-row kp-toolend"><button type="button" class="kp-btn kp-main" data-tool="close">Back to the fight</button></div></div></div>';
  }
  function toolClick(ds, el) {
    var op = ds.tool, m = null, sure = UI.toolSure; UI.toolSure = null;
    if (op === "open") { UI.tools = true; UI.card = null; UI.sheet = null; render(); var bx = root.querySelector(".kp-tools .kp-mbox button, .kp-tools summary"); if (bx) bx.focus({ preventScroll: true }); return; }
    if (op === "close") { UI.tools = false; render(); return; }
    if (op === "end") { if (sure !== ds.id) { UI.toolSure = ds.id; render(); return; } m = { op: op, how: ds.id }; UI.tools = false; }
    else if (op === "add") m = { op: op, key: root.querySelector('[data-tooladd="key"]').value, zone: +root.querySelector('[data-tooladd="zone"]').value };
    else if (op === "move") m = { op: op, id: ds.id, zone: +el.parentNode.querySelector("select").value };
    else if (op === "st") { var sv = el.parentNode.querySelector("select").value.split("|"); m = { op: op, id: ds.id, s: sv[0], long: sv.length > 1 }; }
    else if (op === "unst") m = { op: op, id: ds.id, s: ds.n };
    else if (op === "feat") m = { op: op, zone: +ds.id, n: +el.parentNode.querySelector("select").value };
    else if (op === "unfeat") m = { op: op, zone: +ds.id, n: +ds.n, name: ds.name };
    else m = { op: op, id: ds.id, n: +ds.n };
    if (NET.guest) { NET.act(Object.assign({ k: "gmtool" }, m)); return; }
    gmTool(m).then(function () { var q = op === "add" ? '[data-tool="add"]' : '[data-tool="' + op + '"][data-id="' + ds.id + '"][data-n="' + ds.n + '"]', f = UI.tools && root.querySelector(q); if (f) f.focus({ preventScroll: true }); });
  }

  // ---- what the person running the foes sees
  function gmWait() { var w = G && myWait(); return w && w.kind === "foe" && !G.busy ? w : null; }
  function gmSend(key, wager) { UI.gm = null; if (NET.guest) NET.act({ k: "foe", key: key, w: wager }); else { var w = gmWait(); if (w) w.resolve(key, wager); } }
  // tapping zone c: a step there, or a rush at whoever is in it
  function gmZone(w, c) {
    var os = w.opts.filter(function (o) { return o.to === c && !o.off; });
    return os.filter(function (o) { return o.kind === "zone" && o.id !== "sprint"; })[0] || os.filter(function (o) { return o.id === "Rush" && o.t === UI.sel; })[0] || os.filter(function (o) { return o.id === "Rush"; })[0] || os[0];
  }
  function gmMove(w, c) {
    var o = gmZone(w, c); if (!o) return null;
    var info = { how: "foe", key: o.key, cost: o.id === "Rush" ? "Rush " + byId(o.t).name : o.cost, notes: [] };
    var hz = feat(c, 0, "hazard", w.u); if (hz) info.notes.push("⚠ " + (hz.dmg || 2) + " damage if it ends its turn here");
    var fc = feat(c, 0, "cover"); if (fc) info.notes.push(featLabel(fc));
    if (feat(c, 0, "high")) info.notes.push("High ground");
    if (feat(c, 0, "conceal")) info.notes.push("Concealment");
    if (feat(c, 0, "difficult")) info.notes.push("Difficult");
    return info;
  }
  function gmOdds(w, o) {
    var t = o.t && byId(o.t); if (!t || !o.odds) return "";
    var hc = hitChance(w.u, t, o.odds, o.id === "Rush" ? { boons: 0 } : null);
    return '<p class="kp-odds">Against ' + nm(t) + ": <b>" + hc.p + "%</b> to hit (Defense " + defense(t, w.u) + (hc.net ? ", " + Math.abs(hc.net) + (hc.net > 0 ? " boon" : " curse") + (Math.abs(hc.net) > 1 ? "s" : "") + (hc.why.length ? ": " + esc(hc.why.join(", ")) : "") : "") + ").</p>";
  }
  function gmCost(o) { return [o.slot, o.flame ? o.flame + " Flame" : ""].filter(Boolean).join(" · "); }
  function gmPending(w) { return UI.gm && w.opts.filter(function (o) { return o.key === UI.gm && !o.off; })[0] || null; }
  // the card a picked move opens: what it does, the odds, and the wager
  function gmCard(w, o) {
    var out = '<div class="kp-pending kp-pk-' + o.kind + '"><h4><span class="kp-lg kp-k-' + o.kind + '">' + KINDS[o.kind].label + "</span> " + esc(o.label || o.id) + '</h4><p class="kp-cost">' + esc(gmCost(o)) + "</p><p>" + esc(o.text || "") + "</p>" + gmOdds(w, o), go;
    if (o.min !== undefined) {
      go = ""; for (var n = o.max; n >= o.min; n--) go += '<button type="button" class="kp-btn' + (n === o.max ? " kp-main" : "") + '" data-gmgo="' + esc(o.key) + '" data-w="' + n + '">Wager ' + n + (n === w.u.F && n > 0 ? " (all in)" : "") + "</button>";
    } else go = '<button type="button" class="kp-btn kp-main" data-gmgo="' + esc(o.key) + '">Use ' + esc(o.label || o.id) + "</button>";
    return out + '<div class="kp-row">' + go + '<button type="button" class="kp-btn" data-gmback="1">Back</button></div></div>';
  }
  function gmTiles(w) {
    return w.opts.filter(function (o) { return o.kind !== "zone" && (!o.t || o.t === UI.sel); }).map(function (o) {
      return '<button type="button" class="kp-btn kp-tile kp-k-' + o.kind + (o.off ? " kp-off" + (/already/.test(o.off) ? " kp-used" : "") : "") + (UI.gm === o.key ? " kp-on" : "") + '" data-gmo="' + esc(o.key) + '"' + (o.off ? ' aria-disabled="true"' : "") + ' title="' + esc(o.off ? "Can't: " + o.off : o.text || "") + '">' +
        '<span class="kp-ti" aria-hidden="true">' + iconOf({ id: o.id, group: o.kind, gkind: o.kind }) + "</span>" + (o.flame ? '<span class="kp-tc" title="Flame cost">' + o.flame + "</span>" : "") +
        '<span class="kp-tl">' + esc(o.label || o.id) + "</span>" + (o.off ? "<small>" + esc(/already/.test(o.off) ? "used" : o.off) + "</small>" : '<small class="kp-sl">' + esc(o.slot) + "</small>") + '<span class="kp-tk" aria-hidden="true"></span></button>';
    }).join("");
  }
  function gmTargets(w) {
    var f = w.u, t = byId(UI.sel);
    return '<div class="kp-tgts"><span class="kp-hint">Target</span>' + w.ts.map(byId).sort(function (a, b) { return band(a, f) - band(b, f); }).map(function (h) {
      var r = band(f, h) <= f.reach;
      return '<button type="button" class="kp-btn kp-sm kp-tg' + (t === h ? " kp-on" : "") + (r ? " kp-tg-in" : "") + '" data-tgt="' + h.id + '">' + esc(h.name) + " <small>" + bandName(band(f, h)) + (r ? " ⚔" : "") + "</small></button>";
    }).join("") + "</div>" + (t && w.ts.indexOf(t.id) >= 0 ? '<p class="kp-target">' + nm(t) + " · Defense " + defense(t, f) + " · Guard " + guardOf(t, f) + (armorOf(t) ? " · Armor " + armorOf(t) : "") + " · " + (t.kind === "mob" ? t.bodies + " bodies" : Math.max(0, t.HP) + "/" + t.maxHP + " HP") + "</p>" : "");
  }
  function gmMoves(w) {
    var zs = ZS().filter(function (z) { return gmMove(w, z.i); });
    return '<div class="kp-row kp-moves">' + (zs.length ? zs.map(function (z) { var mi = gmMove(w, z.i); return '<button type="button" class="kp-btn kp-sm" data-gmgo="' + esc(mi.key) + '" title="' + esc(myStepTo(z.i, 0)) + '">→ ' + esc(z.name) + "<small>" + esc(mi.cost) + (/⚠/.test(mi.notes.join()) ? " ⚠" : "") + "</small></button>"; }).join("") : '<span class="kp-hint">' + (G.turn.moved ? "Move used." : "It can't move now.") + "</span>") + "</div>";
  }
  function gmAuto(cls) { return '<button type="button" class="kp-btn ' + (cls || "") + '" data-gmgo="auto" title="The computer plays the rest of this turn">Leave it to the computer</button>'; }
  function gmEnd(cls) { return '<button type="button" class="kp-btn kp-main ' + (cls || "") + '" data-gmgo="end" title="End the turn (E)" aria-keyshortcuts="E">End turn</button>'; }
  function gmPickHtml(w) {
    return '<div class="kp-row kp-gmpick">' + w.ready.map(function (f) { return '<button type="button" class="kp-btn" data-pick="' + f.id + '">' + esc(f.name) + " <small>" + (f.kind === "mob" ? f.bodies + " bodies" : Math.max(0, f.HP) + "/" + f.maxHP + " HP") + " · 🔥" + f.F + "</small></button>"; }).join("") + "</div>";
  }
  function gmPanel(w) {
    if (w.kind === "choose") return '<div class="kp-panel"><h3>Which foe acts next?</h3><p class="kp-hint">You run the foes. Pick one (or tap its token).</p>' + gmPickHtml(w) + "</div>";
    var f = w.u, o = gmPending(w);
    var head = partyHtml() + '<div class="kp-me"><b>' + esc(f.name) + "</b> <span>you run the foes</span></div>" + (f.kind === "mob" ? crewResHtml(f, G.turn) : resHtml(f, G.turn)) + gmTargets(w);
    return '<div class="kp-panel">' + head + (o ? gmCard(w, o) : '<div class="kp-groups"><div><h4>Act</h4><div class="kp-row kp-tiles">' + gmTiles(w) + "</div></div><div><h4>Move</h4>" + gmMoves(w) + '</div></div><div class="kp-row kp-endrow">' + gmAuto() + gmEnd() + "</div>") + "</div>";
  }
  function gmBar(w) {
    if (w.kind === "choose") return '<div class="kpa-bar"><div class="kpa-barrow"><b>Which foe acts next?</b></div>' + gmPickHtml(w) + "</div>";
    var f = w.u, t = byId(UI.sel), tt = G.turn, acts = "", mob = f.kind === "mob";
    var hp = clamp(Math.round(100 * (mob ? f.bodies / f.startBodies : Math.max(0, f.HP) / f.maxHP)), 0, 100);
    for (var i = 0; i < Math.max(2, tt.acts); i++) acts += '<i class="' + (i < tt.acts ? "kp-pipa" : "kp-pip0") + '"></i>';
    return '<div class="kpa-bar kpa-gm"><div class="kpa-barrow"><b>' + esc(f.name) + '</b><span class="kpa-hp"><span style="width:' + hp + '%"></span></span><small>' + (mob ? f.bodies + "/" + f.startBodies + " bodies" : Math.max(0, f.HP) + "/" + f.maxHP) + '</small><span class="kpa-res">🔥' + f.F + (buildsHalo(f) ? " ✦" + f.halo : "") + '</span><span class="kp-r kpa-pips">' + acts + '</span><span class="kpa-mv">' + (tt.moved ? "moved" : "move: tap a zone") + '</span><span class="kp-sp"></span><button type="button" class="kp-btn kp-sm" data-sheet="turn">Details</button></div>' +
      '<div class="kpa-barrow kpa-tgtrow">' + w.ts.map(byId).map(function (h) { return '<button type="button" class="kp-btn kp-sm kp-tg' + (t === h ? " kp-on" : "") + '" data-tgt="' + h.id + '">' + esc(h.name) + (band(f, h) <= f.reach ? " ⚔" : "") + "</button>"; }).join("") + '<span class="kp-sp"></span>' + gmAuto("kp-sm").replace("Leave it to the computer", "Computer") + "</div>" +
      '<div class="kpa-actrow"><div class="kpa-acts">' + gmTiles(w) + "</div>" + gmEnd("kpa-end") + "</div></div>";
  }
  // a tap that belongs to the person running the foes
  function gmClick(ds, el) {
    var w = gmWait(); if (!w) return false;
    if (ds.gmback) { UI.gm = null; render(); return true; }
    if (ds.gmgo) { gmSend(ds.gmgo, ds.w === undefined ? undefined : +ds.w); return true; }
    if (ds.gmo) {
      var o = w.opts.filter(function (q) { return q.key === ds.gmo; })[0];
      if (!o || el.getAttribute("aria-disabled")) return true;
      if (o.min === undefined && UI.setup.confirm === false) gmSend(o.key); else { UI.gm = o.key; UI.sheet = UI.sheet === "turn" ? UI.sheet : null; render(); }
      return true;
    }
    if (ds.unit && w.ts.indexOf(ds.unit) < 0) return true; // its own side: long-press or hover for the card
    if (ds.tgt || ds.unit) {
      var was = gmPending(w), id = ds.tgt || ds.unit; UI.sel = id;
      // the same move, on the new target, if it's open to it
      if (was && was.t) { var same = w.opts.filter(function (q) { return q.id === was.id && (q.n || "") === (was.n || "") && q.t === id && !q.off; })[0]; UI.gm = same ? same.key : null; }
      render(); return true;
    }
    if (ds.col !== undefined && !ds.unit) { var z = gmZone(w, +ds.col); if (z) gmSend(z.key); return true; }
    return false;
  }

  async function foeTurn(f) {
    f.acted = (f.acted || 0) + 1;
    if (alive(f)) await gIntBeforeFoe(f);
    if (!alive(f) || G.over) return;
    var acts = startTurn(f);
    G.turn = newTurnCtx(f, acts);
    render();
    if (!alive(f)) { endTurn(f); G.turn = null; return; }
    if (f.def.flees && G.round >= f.def.flees) {
      f.gone = true; G.turn = null;
      log("foe", nm(f) + " scatter into the stalls with whatever they lifted.");
      moment(f.name + " ran off."); render(); return;
    }
    if (f.cowed) { log("turn", nm(f) + " hangs back, its will broken."); endTurn(f); G.turn = null; render(); return; }
    log("turn", nm(f) + "'s turn" + (acts === 0 ? " (Stunned)" : acts === 1 ? " (Dazed)" : "") + ".");
    // statuses that hold until it spends an action on them (Lasting Numbness, Bridle)
    Object.keys(f.st).forEach(function (s0) { if (f.st[s0] && f.st[s0].act && G.turn.acts > 0) {
      // one action ends everything the same technique did
      var same = Object.keys(f.st).filter(function (s1) { return f.st[s1].act === f.st[s0].act; });
      G.turn.acts--; same.forEach(function (s1) { clearStatus(f, s1); }); log("foe", nm(f) + " spends an action shaking off " + same.join(" and ") + ".");
    } });
    if (f.st.Immobile && f.st.Immobile.trap && G.turn.acts > 0) { G.turn.acts--; delete f.st.Immobile; log("foe", nm(f) + " spends an action tearing free of the trap."); }
    if (f.st.Weakened && f.st.Weakened.disarm && G.turn.acts > 0) { G.turn.acts--; clearStatus(f, "Weakened"); log("foe", nm(f) + " spends an action recovering its weapon."); }
    if (S(f, "Prone") && G.turn.acts > 0 && gtag(byId(f.st.Prone.src), "heel")) { G.turn.acts--; clearStatus(f, "Prone"); log("foe", nm(f) + " spends an action getting up (Heel on the Neck)."); }
    // Phantasm: one of them stops to see through it
    var sham = (G.wards || []).filter(function (w) { return w.till === "seen" && w.z.indexOf(f.pos) >= 0; })[0];
    if (sham && G.turn.acts > 1) { G.turn.acts--; G.wards = G.wards.filter(function (w) { return w !== sham; }); log("foe", nm(f) + " spends an action seeing through " + esc(sham.name) + "."); }
    await pause(300);
    var only = null;
    if (S(f, "Hatred") && f.hated && alive(byId(f.hated))) only = byId(f.hated);
    else if (f.heldBy && alive(byId(f.heldBy))) only = byId(f.heldBy);
    else if (f.holding && alive(byId(f.holding))) only = byId(f.holding);
    // House of Mirrors: it goes for whoever is nearest, friend or foe
    if (gtag(f, "mirror")) { only = G.units.filter(function (x) { return x !== f && alive(x) && !x.vanishTill && !(f.def.invisible && x.side === "foe"); }).sort(function (a, b) { return band(a, f) - band(b, f) || (a.side === "foe" ? -1 : 1); })[0] || null; if (only && only.side === "foe") log("pc", nm(f) + " can't tell friend from foe: it goes for " + nm(only) + "."); }
    if (!enemies(f).length) { endTurn(f); G.turn = null; return; }
    // the pillar: foes can't come to Close with the Wall or allies there
    var pillar = G.units.filter(function (x) { return x.pillar && alive(x); })[0];
    function blocked(np) { return pillar && np.c === pillar.pos && np.r === rowOf(pillar) || !!feared(f, np.c); }
    var tt = G.turn;
    // someone is running the foes: they play the turn, or leave the rest of it to the computer
    if (gmRuns(f) && await gmTurn(f, tt, only, blocked) !== "auto") { await settleScars(); if (G.turn === tt) { endTurn(f); G.turn = null; } render(); return; }
    if (foeSigReady(f) && tt0(f) && foeSigUseful(f)) await foeSignature(f);
    if (!alive(f) || G.over) { endTurn(f); G.turn = null; return; }
    if (!tt.pressed && !tt.struck && await foeOpen(f, tt) || !alive(f) || G.over) { endTurn(f); G.turn = null; render(); return; }
    // a boss who hides behind hired muscle stays back while his muscle stands
    var hang = f.def.hangsBack && G.units.some(function (x) { return x.ledBy === f.id && alive(x); });
    var plan = foePlan(f, tt.acts, only, blocked, true);
    if (!plan) { endTurn(f); G.turn = null; return; }
    var t = plan.t, sprinted = plan.m.path.length > 1;
    if (plan.m.path.length && !hang && !tt.moved) await foeWalk(f, plan.m.path); else sprinted = false;
    var pressed = !!tt.pressed, struck = !!tt.struck, guard = 0;
    if (sprinted && !pressed && alive(f) && alive(t) && band(f, t) === 0 && f.reach === 0) { pressed = true; await foeRushIn(f, t, tt, "rushes in"); }
    while (tt.acts > 0 && alive(t) && alive(f) && guard++ < 6 && !G.over) {
      if (f.kind === "mob" && (pressed || struck)) pressed = struck = true; // a mob makes one attack a turn (foes.md)
      await settleScars();
      if (!alive(t)) break;
      // a foe with a charge of its own takes the run-up when it can
      if (ffx(f).charge && !pressed && !tt.used.Sprint && tt.acts >= 2 && band(f, t) === 1 && !canMove(f) && !foesAtClose(f).length) {
        tt.acts--; tt.used.Sprint = true;
        if (await stepUnit(f, toward(f, t), "sprint") && alive(f) && alive(t) && band(f, t) === 0) { pressed = true; await foeRushIn(f, t, tt, "charges"); }
        continue;
      }
      var gang = !tt.used.toll && gangOf(f);
      if (gang) { await foeToll(f, gang, tt); continue; }
      if (f.def.fx && band(f, t) > f.reach) {
        // some of its moves reach further than its weapon
        var ff0 = await foeFx(f, t, tt, struck);
        if (ff0) { if (ff0 === "strike") struck = true; continue; }
      }
      if (band(f, t) > f.reach) {
        if (canMove(f) || tt.used.Sprint || hang) break;
        var d2 = bestStep(f, t, blocked, "sprint");
        if (!d2) break;
        tt.acts--; tt.used.Sprint = true;
        await stepUnit(f, d2, "sprint");
        if (band(f, t) === 0 && !pressed && f.reach === 0) { pressed = true; await foeRushIn(f, t, tt, "rushes in"); }
        continue;
      }
      if (!struck && wantsLoad(f, t)) loadGun(f);
      if (!struck) foeOpening(f, t);
      var g = guardOf(t, f);
      var ex = S(t, "Exposed");
      var fm = await foeMoves(f, t, tt, struck, pressed);
      if (fm) { if (fm === "strike") struck = true; if (fm === "press") pressed = true; continue; }
      if (!alive(t) || !alive(f) || G.over) break;
      // special moves
      if (canBlacken(f) && atFeet(f).filter(function (x) { return x.side === "pc"; }).length >= 2) { struck = true; await blackFlame(f, tt); continue; }
      if (!struck && canRoll(f, t)) { struck = true; await deathRoll(f, t, tt); continue; }
      if (!struck && canCall(f, t)) { struck = true; await darkVoice(f, t, tt); continue; }
      if (ffx(f).split && pressed && !struck && f.F < Math.max(1, g)) {
        var open = enemies(f).filter(function (h) { return !h.down && band(f, h) <= f.reach && f.F >= Math.max(1, guardOf(h, f)); })[0];
        if (open) { t = open; g = guardOf(t, f); ex = S(t, "Exposed"); }
      }
      // a Strike that would drop the hero goes in at once
      var kill = t.kind !== "mob" && f.F >= Math.max(1, g) && Math.max(g, f.F) + f.edge + (f.def.knuckle ? 1 : 0) - armorOf(t) >= t.HP + t.vig;
      // without the Flame to Strike, shove a hero next to a hazard into it
      if (!struck && !kill && f.F >= 3 && f.F < Math.max(1, g) && !ex && !S(t, "Immobile")) {
        var sh = awayCell(t, f, true), shz = sh && feat(sh.c, 0, "hazard", t);
        if (shz) { struck = true; await foeShoveOff(f, t, tt); continue; }
      }
      if (!struck && !ffx(f).noStrike && !gunEmpty(f, t) && (f.F >= Math.max(1, g) || ex) && (pressed || kill || f.F >= g + 2 || f.kind === "mob" || tt.acts === 1 || ex)) {
        struck = true; tt.acts--;
        var fw = Math.max(ex ? 1 : g, f.F);
        // against someone who could send it back, it holds some Flame back half the time
        if (!kill && f.F > g && turnWith(t, f, t, {}) && rnd() < WARY) fw = Math.max(1, g) + Math.floor(rnd() * (f.F - Math.max(1, g) + 1));
        await strike(f, t, fw, foeStrikeOpts(f, tt));
        continue;
      }
      if (!pressed) { pressed = true; tt.acts--; await press(f, t); continue; }
      break;
    }
    if (f.kind === "mob" && struck) pressed = true;
    await settleScars();
    if (alive(f) && !G.over && gunEmpty(f) && !tt.moved && !S(f, "Prone")) loadGun(f);
    // actions left and nothing worth attacking: hold back (combat.md)
    var hb = 0;
    while (alive(f) && !G.over && tt.acts > 0 && hb++ < 3) {
      var coming = enemies(f).filter(function (h) { return !h.down && band(f, h) > f.reach && band(f, h) <= f.reach + 2; });
      if (!pressed && !tt.used.Ready && coming.length) {
        coming.sort(function (a, b) { return attackWorth(f, b, f.pos, 1) - attackWorth(f, a, f.pos, 1); });
        var rt = coming[0];
        pressed = true; foeReady(f, rt, tt);
        continue;
      }
      var menaced = enemies(f).some(function (h) { return !h.down && band(f, h) <= reachOf(h) + 1; });
      if (!tt.used["Guard Up"] && (menaced || bloodied(f))) {
        foeGuardUp(f, tt);
        continue;
      }
      if (!tt.used.Gather) { foeGather(f, tt); continue; }
      break;
    }
    // skirmishers step back after attacking, into the safest zone next door
    if (f.role === "skirmisher" && alive(f) && foesAtClose(f).length && !canMove(f)) {
      var back = null, br = zoneRisk(f, f.pos) - 0.5;
      links(f.pos).forEach(function (z) {
        if (feat(z, 0, "hazard", f) || blocked({ c: z, r: 0 })) return;
        var zr = zoneRisk(f, z);
        if (zr < br) { br = zr; back = z; }
      });
      if (back !== null) await stepUnit(f, { to: back }, "slip");
    }
    endTurn(f);
    G.turn = null;
    render();
  }

  // ------------------------------------------------------------ commands
  async function exec(id, o) {
    if (!G.waiting || G.waiting.kind !== "act" || G.busy) return;
    var u = G.waiting.u;
    var a = actionById(id);
    var t = aimOf(u);
    var why; try { why = a.avail(u, t); } catch (e) { why = "pick a foe"; }
    if (why) return;
    o = o || {};
    // a wager action reached straight from a preview: wager everything
    if ((a.wager === true || (typeof a.wager === "function" && a.wager(u))) && typeof o.wager !== "number") o.wager = u.F;
    if (NET.guest) { NET.act({ k: "act", id: id, o: o, sel: UI.sel }); return; }
    var snap = snapshot(a.label || id);
    G.busy = true; UI.pending = null; render();
    try { await a.run(u, t, o || {}); afterAction(u, id); BAG.goldCount(); }
    catch (e) { console.error(e); log("info", "Error: " + esc(e.message)); }
    G.busy = false;
    dropIfIdle(snap);
    checkOver();
    if (G.over && G.waiting) { var w = G.waiting; w.resolve(); }
    render();
  }

  // ------------------------------------------------------------ render
  // who a status points at: Hatred names the one it hates, Quarry the hunter,
  // a hold the holder, and any other status the character who put it there
  function statusLink(u, s) {
    var o = null, how = "from";
    if (s === "Hatred") { o = byId(u.hated) || (u.st.Hatred && byId(u.st.Hatred.src)); how = "hates"; }
    else if (s === "Quarry") { o = G.units.filter(function (h) { return h.quarry === u.id; })[0]; how = "hunted by"; }
    else if (s === "Immobile" && u.heldBy) { o = byId(u.heldBy); how = "held by"; }
    else if (u.st[s] && u.st[s].src) o = byId(u.st[s].src);
    if (!o || o === u || o.gone) return null;
    return { u: o, how: how };
  }
  function linkName(o) { return o.name.length > 14 ? o.name.split(/\s+/)[0] : o.name; }
  function stChip(u, s, title) {
    var l = statusLink(u, s), named = l && (s === "Hatred" || s === "Quarry" || l.how === "held by");
    return '<span class="kp-st kp-st-' + s.toLowerCase() + (l ? " kp-stl" : "") + '"' + (l ? ' data-from="' + u.id + '" data-link="' + l.u.id + '"' : "") +
      (title ? ' title="' + esc(title + (l ? " (" + l.how + " " + l.u.name + ")" : "")) + '"' : "") + ">" + esc(s) + (named ? '<i>: ' + esc(linkName(l.u)) + "</i>" : "") + "</span>";
  }
  function statusChips(u) {
    var out = Object.keys(u.st).filter(function (s) { return s !== "Knotted"; }).map(function (s) { return stChip(u, s, STATUS[s] || s); });
    if (gtag(u, "drinks") && u.thirst) out.push('<span class="kp-st kp-st-blood" title="Drinking Edge: +' + u.thirst + " Edge" + (u.thirst >= 3 ? ". At the end of each turn the weapon drinks from its bearer or an ally at Close, until it drops a foe" : ". At 3 the weapon starts to drink") + '">Hunger ' + u.thirst + "</span>");
    out = out.concat(BAG.chips(u));
    if (u.vertigo) out.push('<span class="kp-st kp-st-spin" title="Vertigo: a Vertigo Bullet fighter\'s gun Strikes deal +1 damage to it for each point. It falls to 0 after a round without one of them on it">Vertigo ' + u.vertigo + "</span>");
    if (gunEmpty(u)) out.push('<span class="kp-st kp-st-empty" title="Its gun is empty: no Strike with it until it\'s loaded, with the free move or an action">Empty gun</span>');
    if (gtag(u, "miles")) {
      out.push('<span class="kp-st kp-st-road" title="Road Stance: each band you move on your turn earns a Mile, one a turn, or two if you spend an action to Sprint. Each one you spend takes 1 off a hit">Miles ' + (u.miles || 0) + "/" + mileCap(u) + "</span>");
      var known = Object.keys(u.lessons || {}).map(byId).filter(alive);
      if (known.length) out.push('<span class="kp-st kp-st-road" title="Lessons: +1 Defense against ' + esc(known.map(function (f) { return f.name; }).join(", ")) + '">Lessons ' + known.length + "</span>");
    }
    if (gtag(u, "drift") || u.solid) out.push(u.solid ? '<span class="kp-st kp-st-snow" title="Solid after a crash, until the start of your next turn: no Defense from being light, −1 more, and no Drift">Solid</span>'
      : '<span class="kp-st kp-st-snow" title="Light: Strikes deal half damage unless you take your weight back. Then the Strike deals +2 for each Drift if you have 3 or more, and all of it is spent">Drift ' + (u.drift || 0) + "/" + driftCap(u) + "</span>");
    if (bowForm(u)) {
      out.push('<span class="kp-st kp-st-road" title="' + esc(HOLD_TEXT[u.drawN || 0]) + '">Hold ' + (u.drawN || 0) + "/" + holdMax(u) + "</span>");
    }
    if (u.side === "foe") { var jb = sideOf("pc").filter(function (p) { return bowForm(p) && isJudged(p, u); }); if (jb.length) out.push('<span class="kp-st kp-st-guilty" title="' + esc("Judged by " + jb.map(function (p) { return p.name; }).join(", ") + ": the arrow is meant for it") + '">Judged</span>'); }
    if (formUp(u)) out.push('<span class="kp-st kp-st-form" title="' + esc(STAGE_TEXT[formUp(u)]) + '">' + (u.ancient ? "The Ancient Form" : STAGES[formUp(u)]) + "</span>");
    if (eyeForm(u) && (u.clar !== undefined || u.last25)) out.push('<span class="kp-st kp-st-form" title="' + esc(eyeSays(u)) + '">Clarity ' + clarityOf(u) + "</span>");
    if (u.lent) out.push('<span class="kp-st kp-st-form" title="A gem skin lent by ' + esc(byId(u.lent.by).name) + ': +3 Armor and half damage from Strikes while hard">' + (u.lent.hard ? "Lent gem skin" : "Lent skin (off)") + "</span>");
    if (u.ward) out.push('<span class="kp-st kp-st-form" title="Until their next turn, sorcery does nothing to them or to allies within Short">Nothing Gets Past</span>');
    if (u.whole) out.push('<span class="kp-st kp-st-form" title="' + esc(TEXT["The Worldstone Whole"]) + '">The Worldstone Whole</span>');
    if (prideForm(u)) out.push('<span class="kp-st kp-st-road" title="Contempt: +1 to hit with kicks and +1 Defense for each. Kicks that land and foes that miss raise it, and a foe\'s Strike that costs HP takes 2">Contempt ' + contemptOf(u) + "/" + contemptMax(u) + "</span>");
    if (lowForm(u)) {
      out.push('<span class="kp-st kp-st-road" title="' + esc("Depth: " + depthWhy(u)) + ". The wave from your Strike catches that many more bodies" + '">Depth ' + depthOf(u) + "</span>");
      if (burdenOf(u)) out.push('<span class="kp-st" title="Burden: dots of Resources and Artifact, and heavy armour. It comes off your Depth">Burden ' + burdenOf(u) + "</span>");
    }
    if (u.drunk) out.push('<span class="kp-st kp-st-road" title="Cups drunk this fight' + (aimLost(u) ? ": −" + aimLost(u) + " to all attack rolls" : "") + '">Cups ' + u.drunk + "</span>");
    if (u.ashes) out.push('<span class="kp-st kp-st-form" title="Maximum HP burned away with Aguray Mat. Each long rest brings back their Tier">Burned ' + u.ashes + "</span>");
    if (u.beast) {
      out.push('<span class="kp-st kp-st-beast" title="The Hide takes damage before HP. At 0 you turn human and are Dazed">Hide ' + u.hide + "/" + u.hideMax + "</span>");
      var pr = preyOf(u), lost = beastLost(u);
      out.push('<span class="kp-st kp-st-beast" title="+' + wildEdge(u.wild) + " Edge. " + (u.moon === "win" ? "You're never Lost" : lost ? "Lost: you can only attack the nearest creature, and you have to" : "It rises at the end of each of your turns. At 3 you're Lost") + '">Wildness ' + u.wild + (lost && pr ? ", Lost: " + esc(pr.name) : "") + "</span>");
    }
    if (u.bitten) out.push('<span class="kp-st kp-st-beast" title="Bitten until the end of the fight (The Bite)">Bitten</span>');
    if (u.mount) {
      var mt = u.mount;
      if (riding(u)) out.push('<span class="kp-st kp-st-road" title="Speed: each band you ride on your turn after the first adds 1. Your Strikes deal +1 damage for each, and then it drops to 0">Speed ' + (u.speed || 0) + "/" + speedCap(u) + "</span>");
      out.push('<span class="kp-st kp-st-road" title="' + (mt.HP <= 0 ? "Your mount is out of action until a long rest" : mt.up ? "Your mount: a free Sprint each turn, and +1 Defense against foes on foot at Close" : "Your mount is waiting: Mount up uses your free move") + '">' + (mt.HP <= 0 ? "Mount wrecked" : (mt.up ? "Mount " : "On foot, mount ") + mt.HP + "/" + mt.max) + "</span>");
    }
    if (u.seals) {
      var whole = CYCLE.filter(function (e) { return !u.seals.broken[e]; }).map(function (e) { return SEALS[e].name; });
      if (u.seals.held) out.push('<span class="kp-st kp-st-road" title="Morning Calisthenics: your next attack that hits lets it go, and lands its answer if you know it">Holds ' + SEALS[u.seals.held].name + "</span>");
      out.push('<span class="kp-st kp-st-road" title="Morning Calisthenics: each seal takes 1 damage off one hit of its element. ' + (whole.length ? "Whole: " + whole.join(", ") : "All broken") + (sealFed(u) ? ". Fed: " + SEALS[sealFed(u)].name + ", which any hit can break" : "") + '">Seals ' + whole.length + "/5</span>");
    }
    if (hunts(u) && u.has["Store the Breath"]) out.push('<span class="kp-st kp-st-road" title="Store the Breath: +1 damage each when you let it go into a Strike that hits your Quarry. You can hold ' + breathMax(u) + '">Breath ' + (u.store || 0) + "/" + breathMax(u) + "</span>");
    if (circleForm(u)) out.push(isStill(u) ? '<span class="kp-st kp-st-road" title="Stillness: you can\'t be pushed, pulled or knocked Prone, and you can turn a Strike from Close by staking up to ' + turnCap(u) + ' Flame">Still</span>' :
      '<span class="kp-st" title="' + (u.unstill ? "Your Stillness is broken until the end of your next turn" : "You're not on your own feet") + '">Not Still</span>');
    if (u.guilty) out.push('<span class="kp-st kp-st-guilty" title="Guilty under the Old Law: the Wall of Throne Strikes it at Guard − 2, and Fierce Horse Soul is stronger against it">Guilty</span>');
    if (u.side === "foe" && G.units.some(function (h) { return h.quarry === u.id; })) out.push(stChip(u, "Quarry", STATUS.Quarry));
    if (hid(u) && hurt(u)) out.push('<span class="kp-st kp-st-blood" title="At half its HP or less">Bloodied</span>');
    if (u.pressHits) out.push('<span class="kp-st kp-st-press" title="Guard lowered by Presses">Guard −' + u.pressHits + "</span>");
    return out.join("");
  }
  var STATUS = {
    Blinded: "Can't see past Close; a curse on attacks", Concealed: "Attacks from Medium or further take a curse; ends when it attacks",
    Dazed: "Only one action on its turn", Exposed: "The next Strike against it needs no Guard and ignores Scale", Overextended: "Charged in with a Rush: −2 Defense until its next turn", Guarded: "Guard Up: +2 Defense until its next turn", Ready: "Readied a Press: fires when its target comes within reach or attacks it",
    Hatred: "A curse on attacks that don't target the one it hates", Immobile: "Can't change band", Pacified: "A curse on Strikes and gambits",
    Poisoned: "1 damage at the start of each turn until it spends an action", Prone: "Attacks from Close get +1 boon; standing up uses the free move",
    Sealed: "No interrupts and no Art", Stunned: "No actions next turn; attacks against it get +1 boon", Vulnerable: "Takes +2 damage from every hit",
    Weakened: "Its Strikes deal half damage", Quarry: "Someone's marked prey. A Hunter's Strikes against it get +1 Edge, and their Finishing Blow adds their Halo. Someone who knows Fierce Horse Soul chases it down and stores breath for it",
    Marked: "Named as Marked: the marker's abilities against it apply"
  };

  function bar(v, max, cls) { var p = max ? clamp(Math.round(100 * v / max), 0, 100) : 0; return '<span class="kp-bar ' + cls + '"><i style="width:' + p + '%"></i></span>'; }

  function initials(name) {
    var w = String(name).replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(function (x) { return x && !/^(of|the|and)$/i.test(x); });
    if (!w.length) return "?";
    var last = w[w.length - 1];
    if (w.length > 1 && /^\d+$/.test(last)) return (w[0][0] + last).toUpperCase();
    return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
  }
  function token(u) {
    var act = G.turn && G.turn.u === u;
    var sel = UI.sel === u.id;
    var cls = "kp-tok kp-" + u.side + (act ? " kp-act" : "") + (sel ? " kp-sel" : "") + (u.down ? " kp-down" : "") + (u.crew || u.lieut ? " kp-crew" : "") + (u.vanished ? " kp-gone" : "");
    var ready = myWait() && myWait().kind === "choose" && myWait().ready.indexOf(u) >= 0;
    if (ready) cls += " kp-ready";
    var me = myWait() && myWait().kind === "act" ? myWait().u : null;
    if (me && u.side === "foe" && alive(u) && band(me, u) <= reachOf(me)) cls += " kp-inreach";
    if (me && u === me && !G.busy && (!UI.pending || (UI.pending.id === "Sprint" || UI.pending.id === "Rush"))) cls += " kp-drag";
    var gw = gmWait();
    if (gw && gw.ts.indexOf(u.id) >= 0 && band(gw.u, u) <= gw.u.reach) cls += " kp-inreach";
    var pa = me && UI.pending && !G.busy ? actionById(UI.pending.id) : null;
    if (pa && targets(pa, me) && u.side === "foe" && alive(u)) cls += pa.avail(me, u) ? " kp-tgtno" : " kp-tgtable";
    if (pa && pa.picker === "ally" && u.side === "pc" && u !== me && !u.crew && band(u, me) <= 1) cls += " kp-tgtable";
    var mob = u.kind === "mob", dark = hid(u);
    var frac = dark ? (hurt(u) ? 0.5 : 1) : mob ? (u.startBodies ? u.bodies / u.startBodies : 0) : Math.max(0, u.HP) / u.maxHP;
    var vfrac = dark || mob ? 0 : u.beast ? u.hide / Math.max(1, u.hideMax) : u.vig ? Math.min(1, u.vig / (u.vigmax || u.vig)) : 0;
    var col = u.side === "pc" ? (frac > 0.5 ? "#6fbf73" : frac > 0.25 ? "#d8b968" : "#e07a62") : "#d0523c";
    var ring = "conic-gradient(" + col + " " + Math.round(frac * 360) + "deg, rgba(255,255,255,0.08) 0)";
    var nums = dark ? "Guard " + guardOf(u) : mob ? u.bodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + (u.vig || u.beast ? " +" + (u.vig + (u.beast ? u.hide : 0)) : "");
    var tip = u.name + ": " + (dark ? hidLine(u) : (mob ? u.bodies + " bodies" : "HP " + Math.max(0, u.HP) + "/" + u.maxHP) + ", Flame " + u.F + (buildsHalo(u) ? ", Halo " + u.halo : "") + (u.will ? ", Will " + u.will : ""));
    return '<button type="button" class="' + cls + '" data-unit="' + u.id + '" aria-label="' + esc(tip) + '">' +
      '<span class="kp-av" style="background:' + ring + '">' + (vfrac ? '<span class="kp-vring" style="background:conic-gradient(var(--kp-blue) ' + Math.round(vfrac * 360) + 'deg, transparent 0)"></span>' : "") +
      '<span class="kp-avi">' + face(u, mob ? u.bodies : initials(u.name)) + "</span>" +
      '<span class="kp-fl">' + u.F + "</span>" +
      (buildsHalo(u) && u.halo && !dark ? '<span class="kp-ha">' + u.halo + "</span>" : "") + "</span>" +
      '<span class="kp-tn">' + esc(u.name) + (u.down ? " (down)" : "") + "</span>" +
      '<span class="kp-tnums">' + esc(nums) + (u.will && !dark ? ' <span class="kp-wi">◆' + u.will + "</span>" : "") + "</span>" +
      '<span class="kp-sts">' + statusChips(u).replace(/ title="[^"]*"/g, "") + "</span></button>";
  }

  // who has acted this round, who is acting, who is still to come
  function orderHtml() {
    if (G.over) return "";
    function chip(u) {
      var need = u.kind === "elite" && !u.oneTurn ? 2 : 1;
      var now = G.turn && G.turn.u === u, done = (u.acted || 0) >= need && !now;
      return '<button type="button" class="kp-oc kp-' + u.side + (done ? " kp-done" : "") + (now ? " kp-now" : "") + '" data-unit="' + u.id + '" title="' + esc(u.name + (done ? ": has acted" : now ? ": acting now" : ": still to act")) + '">' +
        face(u, u.kind === "mob" ? u.name : initials(u.name)) + (need > 1 ? " " + Math.min(need, u.acted || 0) + "/" + need : "") + "</button>";
    }
    var pcs = sideOf("pc").filter(function (u) { return !u.crew; }), foes = sideOf("foe");
    var next = G.side === "foe" ? "the foes act" : "your side acts";
    var rr = rangeRef();
    return '<div class="kp-order"><span class="kp-oh">Round ' + G.round + " · " + next + (rr ? " · ranges from <b>" + esc(rr.name) + "</b>" : "") + "</span>" +
      '<span class="kp-og">' + pcs.map(chip).join("") + '</span><span class="kp-ovs">vs</span><span class="kp-og">' + foes.map(chip).join("") + "</span></div>";
  }

  // Range labels are measured from the character you last tapped, or else
  // from the hero whose turn it is.
  function rangeRef() {
    var r = UI.rangeFrom && byId(UI.rangeFrom);
    if (r && !r.gone && !r.vanished) return r;
    return (G.turn && G.turn.u && (G.turn.u.side === "pc" || gmWait())) ? G.turn.u : (myWait() && myWait().kind === "act" ? myWait().u : null);
  }

  // ------------------------------------------------------------ the drawn map
  // Each map is one SVG drawing: a background (water, roofs, walls or sky),
  // the zones filled with their ground and given a hand-drawn edge, then the
  // props. Tokens and labels sit in HTML boxes over each zone.
  var GROUND = {
    cobble: '<rect width="24" height="24" fill="#3a3532"/><g fill="#48423e" stroke="#2d2a27"><ellipse cx="6" cy="6" rx="5" ry="4"/><ellipse cx="18" cy="7" rx="5" ry="4.5"/><ellipse cx="12" cy="17" rx="5.5" ry="4.5"/><ellipse cx="0" cy="18" rx="5" ry="4"/><ellipse cx="24" cy="18" rx="5" ry="4"/></g>',
    plank: '<rect width="40" height="18" fill="#4f3e2e"/><path d="M0 0.5 H40 M0 9.5 H40" stroke="#30241b"/><path d="M14 0 V9 M32 9 V18" stroke="#30241b"/><circle cx="3" cy="4.5" r="0.8" fill="#88714f"/><circle cx="20" cy="13.5" r="0.8" fill="#88714f"/>',
    water: '<rect width="40" height="20" fill="#203940"/><path d="M0 10 q5 -5 10 0 t10 0 t10 0 t10 0" stroke="#376471" fill="none" stroke-width="1.3"/><path d="M5 18 q3 -2 6 0" stroke="#2c5560" fill="none"/>',
    stone: '<rect width="32" height="20" fill="#3d3a37"/><g fill="none" stroke="#2b2827"><path d="M0 0.5 H32 M0 10.5 H32"/><path d="M10 0 V10 M26 10 V20"/></g>',
    tile: '<rect width="16" height="16" fill="#443b38"/><path d="M0 0.5 H16 M0.5 0 V16" stroke="#2d2725"/>',
    blood: '<rect width="40" height="40" fill="#443b38"/><rect y="10" width="40" height="20" fill="#6e231f"/><path d="M0 20 q5 -3 10 0 t10 0 t10 0 t10 0" stroke="#a1322a" fill="none"/>',
    straw: '<rect width="20" height="20" fill="#423b2d"/><g stroke="#5e5238"><path d="M2 3 l6 2 M12 8 l5 -3 M4 14 l7 1 M14 16 l4 2"/></g>',
    mud: '<rect width="24" height="24" fill="#342e28"/><g fill="#413830"><ellipse cx="6" cy="7" rx="4" ry="2"/><ellipse cx="18" cy="17" rx="5" ry="2.5"/></g>',
    void: '<rect width="40" height="40" fill="#151313"/><g fill="#2a2625"><circle cx="8" cy="10" r="1"/><circle cx="28" cy="30" r="1"/></g>',
    roof: '<rect width="30" height="16" fill="#2a2321"/><path d="M0 8 q7.5 -8 15 0 t15 0" stroke="#3b302c" fill="none" stroke-width="2"/>',
    wall: '<rect width="36" height="18" fill="#221d1c"/><path d="M0 0.5 H36 M0 9.5 H36 M12 0 V9 M30 9 V18" stroke="#161312"/>',
    sky: '<rect width="80" height="80" fill="#2b2430"/><g fill="#3a3140" opacity="0.7"><ellipse cx="20" cy="22" rx="16" ry="5"/><ellipse cx="60" cy="62" rx="20" ry="6"/></g>'
  };
  var GSIZE = { cobble: [24, 24], plank: [40, 18], water: [40, 20], stone: [32, 20], tile: [16, 16], blood: [40, 40], straw: [20, 20], mud: [24, 24], void: [40, 40], roof: [30, 16], wall: [36, 18], sky: [80, 80] };
  function mapDefs() {
    return "<defs>" + Object.keys(GROUND).map(function (k) { return '<pattern id="kpg-' + k + '" patternUnits="userSpaceOnUse" width="' + GSIZE[k][0] + '" height="' + GSIZE[k][1] + '">' + GROUND[k] + "</pattern>"; }).join("") +
      '<filter id="kp-rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="16"/></filter>' +
      '<filter id="kp-shade"><feGaussianBlur stdDeviation="6"/></filter></defs>';
  }
  // extra drawing per map: the things that make it a place. `under` is drawn
  // before the zones (land, water, a hull), the rest on top of them.
  function mapDeco(e, under) {
    if (e.map.own) return under ? "" : MAPS.walls(e); // a map from the map builder
    var Z = {}, id = e.mapId || e.id; e.Z.forEach(function (z) { Z[z.id] = z; });
    var hw = e.hw, hh = e.hh, H = e.H;
    function f(n) { return n.toFixed(1); }
    if (id === "alley") {
      var cn = Z.canal;
      if (under) return '<rect x="' + f(cn.cx - hw * 0.15) + '" y="0" width="' + f(MAPW - cn.cx + hw * 0.15) + '" height="' + H + '" fill="url(#kpg-water)"/>' +
        '<path d="M' + f(cn.cx - hw * 0.15) + ' 0 V' + H + '" stroke="#2b2827" stroke-width="6"/>';
      return '<g fill="#d8b24a" opacity="0.55"><rect x="22" y="' + f(Z.door.cy - 40) + '" width="20" height="28"/><rect x="60" y="' + f(Z.door.cy + 20) + '" width="20" height="28"/><rect x="' + f(Z.rub1.cx + hw * 0.4) + '" y="6" width="20" height="24"/><rect x="' + f(Z.alleyW.cx + hw * 0.4) + '" y="' + (H - 30) + '" width="20" height="24"/></g>' +
        '<circle cx="' + f(Z.lamp.cx) + '" cy="' + f(Z.lamp.cy) + '" r="' + f(hw * 0.45) + '" fill="#d8b24a" opacity="0.09" filter="url(#kp-shade)"/>';
    }
    if (id === "bridge") {
      if (under) {
        // the Ashton bank on the left, then the deck running east over the canal
        return '<path d="M0 0 H' + f(Z.west.cx - hw * 0.2) + ' V' + H + ' H0 Z" fill="url(#kpg-cobble)"/>' +
          '<path d="M' + f(Z.west.cx - hw * 0.2) + ' 0 V' + H + '" stroke="#24201d" stroke-width="10"/>' +
          '<rect x="' + f(Z.west.cx - hw * 0.2) + '" y="' + f(Z.railNW.cy - hh * 0.2) + '" width="' + f(Z.far.cx + hw * 0.2 - Z.west.cx) + '" height="' + f(Z.railSW.cy - Z.railNW.cy + hh * 0.4) + '" fill="#1a120c" filter="url(#kp-rough)"/>';
      }
      var out = "";
      e.Z.forEach(function (z) {
        if (z.prop !== "railing") return;
        var north = z.h[1] < Z.west.h[1], y = z.cy + (north ? -1 : 1) * hh * 0.2, x0 = z.cx - hw * 0.46, x1 = z.cx + hw * 0.46;
        out += '<path d="M' + f(x0) + " " + f(y) + " H" + f(x1) + '" stroke="#7a6248" stroke-width="4"/>';
        for (var x = x0 + 6; x < x1; x += 30) out += '<rect x="' + f(x) + '" y="' + f(y - 6) + '" width="6" height="12" fill="#2a1f16"/>';
      });
      // splintered deck ends either side of the gap
      var b = Z.broken, jag = function (x, s) { var d = "M" + f(x) + " " + f(b.cy - hh * 0.25); for (var i = 1; i <= 6; i++) d += " L" + f(x + s * (i % 2 ? 14 : 2) + (i === 3 ? s * 6 : 0)) + " " + f(b.cy - hh * 0.25 + hh * 0.5 * i / 6); return d; };
      out += '<path d="' + jag(b.cx - hw * 0.5, 1) + " " + jag(b.cx + hw * 0.5, -1) + '" stroke="#4f3e2e" stroke-width="10" fill="none" stroke-linejoin="round"/>';
      return out + '<g fill="#5a5048"><circle cx="40" cy="' + f(H * 0.12) + '" r="10"/><circle cx="34" cy="' + f(H * 0.88) + '" r="12"/></g>';
    }
    if (id === "hollows") {
      if (under) return "";
      return '<path d="M' + f(Z.hooksN.cx - hw * 0.45) + " " + f(Z.hooksN.cy - hh * 0.3) + " H" + f(Z.hang.cx + hw * 0.45) + '" stroke="#8a8580" stroke-width="2" stroke-dasharray="2 10"/>' +
        '<circle cx="' + f(Z.backrm.cx) + '" cy="' + f(Z.backrm.cy) + '" r="' + f(hw * 0.55) + '" fill="#d8b24a" opacity="0.07" filter="url(#kp-shade)"/>';
    }
    if (id === "praman") {
      if (under) return "";
      var ft = Z.fount, lg = Z.ledge;
      return '<ellipse cx="' + f(ft.cx + hw * 0.24) + '" cy="' + f(ft.cy + hh * 0.2) + '" rx="' + f(hw * 0.12) + '" ry="' + f(hh * 0.1) + '" fill="#2f4c55" stroke="#5a5048" stroke-width="5"/>' +
        '<path d="M' + f(lg.cx - hw * 0.32) + " " + f(lg.cy - hh * 0.36) + " V" + f(lg.cy + hh * 0.36) + '" stroke="#7a6a50" stroke-width="4" stroke-dasharray="4 6"/>';
    }
    if (id === "oscar") {
      if (under) {
        // the hull, bow to the right
        var l = Z.sternP.cx - hw * 0.62, tip = Math.min(MAPW - 6, Z.bow.cx + hw * 0.62), r = tip - hw * 0.45, t = Z.sternP.cy - hh * 0.48, bt = Z.sternS.cy + hh * 0.48, mid = (t + bt) / 2;
        var hull = "M" + f(l) + " " + f(t) + " H" + f(r) + " Q" + f(tip) + " " + f(t + 10) + " " + f(tip) + " " + f(mid) + " Q" + f(tip) + " " + f(bt - 10) + " " + f(r) + " " + f(bt) + " H" + f(l) + " Z";
        return '<path d="' + hull + '" fill="#2a1f16" stroke="#1a120c" stroke-width="10" filter="url(#kp-rough)"/><path d="' + hull + '" fill="none" stroke="#8a6a45" stroke-width="3"/>' +
          '<path d="M0 ' + f(Z.gang.cy - hh * 0.2) + " H" + f(Z.gang.cx) + " M0 " + f(Z.gang.cy + hh * 0.2) + " H" + f(Z.gang.cx) + '" stroke="#6e5a40" stroke-width="4"/>';
      }
      var sp = Z.smokeP, ss = Z.smokeS;
      return '<rect x="' + f((sp.cx + ss.cx) / 2 - 18) + '" y="' + f((sp.cy + ss.cy) / 2 - 40) + '" width="36" height="80" rx="9" fill="#2a2421" stroke="#140f0d" stroke-width="3"/>' +
        '<g fill="#3a3140" opacity="0.8"><ellipse cx="80" cy="' + f(H * 0.1) + '" rx="60" ry="14"/><ellipse cx="90" cy="' + f(H * 0.9) + '" rx="50" ry="12"/></g>';
    }
    return "";
  }
  // a prop's drawing, in the lower right of its hex
  function propSvg(z, max) {
    var sz = Math.min(max, z.hw * 0.32);
    return '<g transform="translate(' + (z.cx + z.hw * 0.38 - sz).toFixed(1) + "," + (z.cy + z.hh * 0.27 - sz).toFixed(1) + ") scale(" + (sz / 40).toFixed(3) + ')"' + (max < 80 ? ' opacity="0.9"' : "") + ">" + PROPS[z.prop] + "</g>";
  }
  // the parts of the drawing that never change in a fight, cached per map
  function mapBase(e) {
    if (e.svgBase) return e.svgBase;
    var props = e.Z.map(function (z) { return !z.prop || !PROPS[z.prop] || (z.prop === "railing" && !e.map.own) || z.propIf ? "" : propSvg(z, 64); }).join("");
    e.svgBase = mapDefs() + '<rect width="' + MAPW + '" height="' + e.H + '" fill="url(#kpg-' + (e.map.bg || "wall") + ')"/>' + mapDeco(e, true) +
      '<g filter="url(#kp-rough)">' + e.Z.map(function (z) { return '<polygon points="' + hexPts(z, -1) + '" fill="url(#kpg-' + z.t + ')"/>'; }).join("") + "</g>" +
      '<g fill="none" stroke="rgba(10,8,8,0.55)" stroke-width="3">' + e.Z.map(function (z) { return '<polygon points="' + hexPts(z, 0) + '"/>'; }).join("") + "</g>" +
      '<g fill="none" stroke="rgba(230,220,200,0.2)" stroke-width="2" stroke-dasharray="7 6">' + e.Z.map(function (z) { return '<polygon points="' + hexPts(z, 3) + '"/>'; }).join("") + "</g>" +
      mapDeco(e, false) + props;
    return e.svgBase;
  }
  // On a phone the map turns on its side (a portrait drawing), so the whole
  // place fits the screen without scrolling sideways.
  function portrait() { return !!(window.matchMedia && window.matchMedia("(max-width: 40em)").matches); }
  var lastPortrait = null;
  var lastWide = null;
  window.addEventListener("resize", function () { if (G && UI.screen !== "setup" && (portrait() !== lastPortrait || GAME.resized && GAME.resized() || (APP && wideApp() !== lastWide))) render(); });
  // the zones an ability that's being aimed can pick (traps, the ground)
  function zonePick(me) {
    if (!me || !UI.pending || G.busy) return null;
    var a = actionById(UI.pending.id);
    if (!a || a.picker !== "gzone") return null;
    return gzones(me, a, byId(UI.sel), UI.pending);
  }
  function gzones(u, a, t, p) {
    var gx = a.gzone;
    if (gx.x === "self") return zonesIn(u, gx.wn && p && p.spendWill ? gx.wn : gx.n).filter(function (z) { return z !== u.pos; }); // a teleport
    if (gx.x !== "terrain") return zonesIn(u, gx.r);
    return groundPlans(u, gx, null, t).map(function (q) { return q.z; }).filter(function (z, i, all) { return all.indexOf(z) === i; });
  }
  function boardHtml() {
    var ref = rangeRef();
    var e = G.enc, Z = e.Z;
    var pt = lastPortrait = portrait(), W = pt ? e.H : MAPW, H = pt ? MAPW : e.H;
    var me = myWait() && myWait().kind === "act" ? myWait().u : null;
    // each zone's box is its hex's bounding box; the hex inside it (pointy-
    // topped, or flat-topped when the map is on its side) is the tap target
    var hexIn = pt ? "0,50 25,0 75,0 100,50 75,100 25,100" : "50,0 100,25 100,75 50,100 0,75 0,25";
    var hi = [], boxes = [];
    var zpick = zonePick(me);
    Z.forEach(function (z) {
      var c = z.i, r = z.r;
      var us = G.units.filter(function (u) { return u.pos === c && !u.gone && !u.vanished; });
      var lab = ref ? bandName(dist(c, ref.pos)) : "";
      var fs = featsAt(c);
      var mi = zpick ? null : moveInfo(c, 0), reach = mi ? myStepTo(c, 0) : "";
      var inr = me && reachOf(me) >= 1 && dist(c, me.pos) <= reachOf(me);
      var here = ref && c === ref.pos;
      var cls = (here ? " kp-zs-here" : "") + (reach ? " kp-zs-reach" : "") + (inr && !reach ? " kp-zs-zreach" : "") + (mi && /⚠/.test(reach) ? " kp-zs-danger" : "") + (UI.card && UI.card.type === "zone" && UI.card.col === c ? " kp-zs-card" : "");
      if (cls) hi.push('<polygon class="kp-zs' + cls + '" points="' + hexPts(z, 4) + '"/>');
      if (z.propIf && feat(c, 0, z.propIf) && PROPS[z.prop]) hi.push(propSvg(z, 80));
      var chips = fs.map(function (f) { return '<span class="kp-feat kp-f-' + f.type + ' kp-fi" title="' + esc(f.name + " (" + featLabel(f) + "): " + featInfo(f).text) + '">' + featInfo(f).icon + "</span>"; }).join("");
      var bx = pt ? [r[1], r[0], r[3], r[2]] : r;
      // keep the name and tokens inside the hex (padding % is of the board's width)
      var pad = pt ? [0.07 * bx[3], 0.1 * bx[2], 0.1 * bx[3], 0.1 * bx[2]] : [0.13 * bx[3], 0.05 * bx[2], 0.2 * bx[3], 0.05 * bx[2]];
      var evs = fs.filter(function (f) { return f.ev; }).map(function (f) { return " kp-ev-" + f.ev; }).join("");
      var pp = myPush() && UI.pushPick.opts.indexOf(c) >= 0 ? pushHz(c) : null;
      if (pp) evs += " kp-pushopt kp-aoe kp-aoe-" + (pp.hz ? "danger" : "push");
      else if (zpick && zpick.indexOf(c) >= 0) evs += " kp-zpick" + (UI.pending.dest === c ? " kp-zpick-on" : "");
      var traps = (G.traps || []).filter(function (tr) { return tr.z === c && alive(byId(tr.by)); });
      boxes.push('<div class="kp-col kp-dz' + (reach ? " kp-reach" : "") + evs + '" data-col="' + c + '" data-row="0" style="left:' + (bx[0] / W * 100).toFixed(3) + "%;top:" + (bx[1] / H * 100).toFixed(3) + "%;width:" + (bx[2] / W * 100).toFixed(3) + "%;height:" + (bx[3] / H * 100).toFixed(3) + "%;padding:" + pad.map(function (v) { return (v / W * 100).toFixed(2) + "%"; }).join(" ") + '">' +
        '<svg class="kp-hexo" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon class="kp-hexp" points="' + hexIn + '">' + (reach ? "<title>" + esc(reach) + "</title>" : "") + "</polygon></svg>" +
        (pp ? '<span class="kp-aoetag">' + esc(pp.tag) + "</span>" : "") +
        '<div class="kp-colh"><span class="kp-zn">' + esc(z.name) + "</span>" + (lab ? '<span class="kp-zr">' + esc(lab) + "</span>" : "") + chips +
        traps.map(function (tr) { return '<span class="kp-feat kp-f-trap kp-fi" title="' + esc(byId(tr.by).name + "'s " + (tr.line ? "line" : "trap") + " (" + tr.name + ")" + (tr.line ? ": a foe that crosses or attacks across it is hurt and stopped" : ": springs on the first foe to " + (tr.leave ? "enter or leave" : "enter"))) + '">' + (tr.line ? "┅" : "⌖") + "</span>"; }).join("") + 
        heroes().filter(function (b) { return alive(b) && b.has && b.has.Turf && onTurf({ pos: c }, b); }).map(function (b) { return '<span class="kp-feat kp-fi" title="' + esc(b.name + "'s turf (Turf)") + '">⚑</span>'; }).join("") + "</div>" +
        (mi ? '<span class="kp-mv"><b>' + esc(mi.cost) + "</b>" + mi.notes.map(function (n) { return "<i>" + n + "</i>"; }).join("") + "</span>" : "") +
        '<div class="kp-dzt">' +
        G.units.filter(function (u) { return u.tpl === "white" && u.side === "pc" && alive(u) && u.shade && u.shade.c === c && u.pos !== c && haloLit(u, 3); }).map(function (u) { return '<span class="kp-shade" title="' + esc(u.name) + "'s shade: as an interrupt when attacked, " + esc(u.name) + ' can swap places with it."><span class="kp-av"><span class="kp-avi">' + face(u, initials(u.name)) + '</span></span><span class="kp-tn">' + esc(u.name) + "'s shade</span></span>"; }).join("") +
        us.filter(function (u) { return u.side === "pc"; }).map(token).join("") +
        us.filter(function (u) { return u.side === "foe"; }).map(token).join("") + "</div></div>");
    });
    return '<div class="kp-mapwrap"><div class="kp-mapz"><div class="kp-board kp-dmap' + (pt ? " kp-port" : "") + '" style="--kp-ar:' + W + " / " + H + '"><svg class="kp-msvg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><g' + (pt ? ' transform="matrix(0 1 1 0 0 0)"' : "") + ">" + mapBase(e) + hi.join("") + "</g></svg>" + '<div class="kp-amb kp-amb-' + esc(e.map.bg || "none") + '" aria-hidden="true"></div>' + boxes.join("") + "</div></div></div>" + (APP ? "" : sceneHtml());
  }
  // What stepping into zone (c, r) would do for the hero whose turn it is.
  // Mirrors freeMove() and the Sprint action. Returns null if the step isn't possible.
  function moveInfo(c, r) {
    var gw = gmWait(); if (gw) return gmMove(gw, c);
    if (!myWait() || myWait().kind !== "act" || G.busy) return null;
    if (TUT.on && !TUT.moves(c)) return null;
    var u = myWait().u, t = G.turn;
    if (!u) return null;
    var dd = dist(u.pos, c);
    if (dd < 1 || dd > (UI.pending && UI.pending.id === "Rush" ? rushBands(u) : u.tpl === "white" && UI.moveTwo && !t.moved ? 2 : 1)) return null;
    var np = { c: c, r: r };
    var fold = u.tpl === "white", hunt = fold ? null : pursues(u, c);
    if (canMove(u, fold && !t.moved, !!(t.halfStep || t.moved && t.extraMove))) return null;
    if (S(u, "Prone") && !t.moved) return null;
    var leaving = holders(u).length > 0;
    var info = { how: "move", cost: "", notes: [] };
    var df = featU(u, "difficult", u);
    // a picked Sprint or Rush: the lit zones are where that action takes you
    var pend = UI.pending ? UI.pending.id : null;
    if (pend === "Sprint") {
      if (dd !== 1 || actionById("Sprint").avail(u) || diffNeed(u, np, "sprint")) return null;
      info.how = "sprint"; info.cost = sprintFree(u) ? "Sprint: free" : "Sprint: 1 action";
    }
    else if (pend === "Rush") {
      var ra = actionById("Rush"), sel = byId(UI.sel);
      var rf = enemies(u).filter(function (f) { return alive(f) && f.pos === c && !ra.avail(u, f); });
      if (!rf.length) return null;
      info.how = "rush"; info.foe = (rf.indexOf(sel) >= 0 ? sel : rf[0]).id; info.cost = "Rush " + byId(info.foe).name;
    }
    else if (leaving && !fold && t.halfStep) { info.cost = "Free step"; }
    else if (!t.moved) {
      if (fold) info.cost = "Fold (teleport)";
      else if (leaving && !hunt && u.role !== "skirmisher" && !(u.gp && gflag(u, "freeWithdraw"))) {
        if (t.acts < 1 || (df && diffNeed(u, np, "move", 1))) return null;
        info.cost = df ? "Withdraw + Sprint: 2 actions" : "Withdraw: 1 action";
      } else {
        if (hunt && hunt.diff) df = null;
        if (df && diffNeed(u, np, "move")) return null;
        info.cost = df ? "Move + Sprint (Difficult): 1 action" : "Move";
      }
    }
    else if (t.halfStep || t.extraMove) info.cost = "Free step";
    else if (canMoreMove(u, c, hunt)) info.cost = "Move: second band";
    else if (!t.used.Sprint && (t.acts >= 1 || sprintFree(u)) && !canMove(u)) {
      if (df) return null;
      info.how = "sprint"; info.cost = sprintFree(u) ? "Sprint: free" : "Sprint: 1 action";
    }
    else return null;
    if (leaving && !fold && foesAtClose(u).some(function (x) { return x.tpl === "cutter"; })) info.notes.push("Parting Cut");
    var hz = feat(c, r, "hazard", u);
    if (hz && hazOf(hz).lasting) info.notes.push("⚠ " + (hz.dmg || 2) + " damage if you end your turn here");
    else if (hz && hazOf(hz).slow) info.notes.push(esc(hz.name) + ": slow to get out of");
    var fc = feat(c, r, "cover"); if (fc) info.notes.push(featLabel(fc));
    if (feat(c, r, "high")) info.notes.push("High ground");
    if (feat(c, r, "conceal")) info.notes.push("Concealment");
    var near = enemies(u).filter(function (e) { return cellBand(c, r, e) <= reachOf(u); });
    if (near.length && !enemies(u).some(function (e) { return band(e, u) <= reachOf(u); })) info.notes.push("puts " + (near.length > 1 ? near.length + " foes" : esc(near[0].name)) + " in reach");
    return info;
  }
  function myStepTo(c, r) { var i = moveInfo(c, r); return i ? i.cost + (i.notes.length ? " · " + i.notes.join(" · ") : "") : ""; }
  function sceneHtml() {
    var seenF = {};
    var fl = (G.enc.field || []).filter(function (f) { var k = f.type + f.name + (f.dmg || ""); if (seenF[k]) return false; seenF[k] = 1; return true; });
    if (!fl.length) return "";
    return '<div class="kp-scene"><b>Scene</b>' + fl.map(function (f) {
      var gone = f.until && G.round >= f.until, on = (!f.from || G.round >= f.from) && !gone;
      return '<span class="kp-scf' + (on ? "" : " kp-off") + '"><span class="kp-feat kp-f-' + f.type + '">' + featInfo(f).icon + " " + esc(f.name) + "</span> " +
        esc(featLabel(f) + (f.type === "hazard" ? " (" + (f.dmg || 2) + " damage)" : "") + ": " + featInfo(f).text) +
        (f.immune ? " Not the " + esc(f.immune.map(function (k) { return FOES[k] ? FOES[k].name.toLowerCase() : k; }).join(", ")) + "." : "") +
        (gone ? " Gone since round " + f.until + "." : on ? (f.until ? " Until round " + f.until + "." : "") : " From round " + f.from + ".") + "</span>";
    }).join("") + "</div>";
  }

  function summaryHtml() {
    function row(u) {
      var x = G.stats[u.id] || { dealt: 0, taken: 0, wager: 0, hits: 0, misses: 0, bodies: 0 };
      var state = u.side === "pc" ? (u.down ? "down" : u.kind === "mob" ? u.bodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + " HP") : (u.routed ? "routed" : u.gone ? "defeated" : hid(u) ? (hurt(u) ? "bloodied" : "standing") : u.kind === "mob" ? u.bodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + " HP");
      return "<tr><td>" + nm(u) + "</td><td>" + x.dealt + (x.bodies ? " <small>(" + x.bodies + " bodies)</small>" : "") + "</td><td>" + x.taken + "</td><td>" + x.wager + "</td><td>" + x.hits + "/" + (x.hits + x.misses) + "</td><td>" + esc(state) +
        (u.newWounds ? ' <span class="kp-wound">+' + u.newWounds + " Wound" + (u.newWounds > 1 ? "s" : "") + "</span>" : "") + "</td></tr>";
    }
    var us = G.units.filter(function (u) { return !u.crew || G.stats[u.id]; });
    var head = "<tr><th></th><th>Dealt</th><th>Taken</th><th>Flame wagered</th><th>Hits</th><th>End</th></tr>";
    var wounded = heroes().filter(function (u) { return u.wounds; });
    return '<div class="kp-sum"><table>' + head + us.filter(function (u) { return u.side === "pc"; }).map(row).join("") + us.filter(function (u) { return u.side === "foe"; }).map(row).join("") + "</table>" +
      (G.moments.length ? "<h4>Turning points</h4><ol>" + G.moments.map(function (m) { return "<li><small>Round " + m.r + ".</small> " + esc(m.text) + "</li>"; }).join("") + "</ol>" : "") +
      (wounded.length ? '<p class="kp-hint">A long rest clears one Wound, and downtime clears them all: ' + wounded.map(function (u) { return esc(u.name) + " " + u.wounds + (u.wounds >= 4 ? " (out of the story)" : " (max HP −" + u.wounds * Math.floor(HEROES[u.key].HP / 4) + ")"); }).join(", ") + ". " + (G.camp ? "Rests come in the story" : "Rest on the setup screen") + ".</p>" : "") +
      (heroes().some(function (u) { return u.ashes; }) ? '<p class="kp-hint">Soul burned away: ' + heroes().filter(function (u) { return u.ashes; }).map(function (u) { return esc(u.name) + ", max HP −" + u.ashes + " (each long rest brings back " + u.T + ")"; }).join("; ") + ".</p>" : "") +
      (heroes().some(function (u) { return !u.crew && u.halo > 2; }) ? '<p class="kp-hint">Halo cools by 2 into the next fight (to 5 at most): ' + heroes().filter(function (u) { return !u.crew && u.halo > 2; }).map(function (u) { return esc(u.name) + " " + u.halo + " → " + clamp(u.halo - 2, 0, 5); }).join(", ") + (G.camp ? "" : ". A long rest on the setup screen puts it out") + ".</p>" : "") +
      "</div>";
  }

  // What kind of action each button is, for its colour.
  var KINDS = {
    attack: { label: "Attack", text: "Rolls against a foe's Defense to Press or Strike it." },
    gambit: { label: "Gambit", text: "Takes your Strike for the turn; costs Flame and puts a status on the foe." },
    support: { label: "Support", text: "Shields, heals or helps you and your allies." },
    move: { label: "Move", text: "Changes where you stand." },
    util: { label: "Other", text: "Hides, marks, frees or clears." },
    sig: { label: "Signature", text: "Your once-a-fight Signature (Halo 6)." }
  };
  var SUPPORT = { Kindle: 1, "Shield Wall": 1, "Petal Shield": 1, Haste: 1, Rescue: 1, "Make an Example": 1 };
  function kindOf(a) {
    if (a.group === "sig") return "sig";
    if (a.gkind) return a.gkind;
    if (SUPPORT[a.id]) return "support";
    if (/gambit/i.test(TEXT[a.textId || a.id] || "")) return "gambit";
    if (a.group === "move" || a.id === "Shadow-Step" || a.id === "Divided Self") return "move";
    if (a.group === "attack" || a.group === "abil") return "attack";
    return "util";
  }
  function costText(a, u) {
    var c = typeof a.cost === "number" ? a.cost : a.cost ? a.cost(u) : 0;
    var parts = [slotWord(a, u)];
    if (c) parts.push(c + " Flame");
    if (a.id === "Rescue") parts.push("3 Flame");
    return parts.join(" · ");
  }
  // chance that an attack of this kind hits, without rolling (boons has a
  // few once-only side effects, so they're put back afterwards)
  function hitChance(a, t, kind, o) {
    var rf = Object.assign({}, a.roundFlags), on = Object.assign({}, t.once);
    var bc = boons(a, t, kind, Object.assign({ preview: true }, o || {}));
    a.roundFlags = rf; t.once = on;
    var gh = a.gp && a.gp.length ? gsum(a, "hit", kind, t, Object.assign(gctx(a, t, kind, Object.assign({ preview: true }, o || {})), { preview: true })).n : 0;
    if (kind === "strike" && holdOn(a, t) >= 4) return { p: 100, why: ["Hold 4: it can't miss"], net: bc.net };
    var need = defense(t, a) - (a.hit || 0) - gh + aimLost(a) - kickAim(a, kind, o), n = Math.min(Math.abs(bc.net), 6), p = 0;
    for (var k = 0; k <= 6; k++) {
      if (k === 0 && n) continue;
      var pk = n ? Math.pow(k / 6, n) - Math.pow((k - 1) / 6, n) : (k === 0 ? 1 : 0);
      var v = bc.net > 0 ? k : -k;
      p += pk * clamp((21 - (need - v)) / 20, 0, 1);
    }
    return { p: Math.round(p * 100), why: bc.why.concat(aimLost(a) ? "the jug −" + aimLost(a) + " to hit" : [], kickAim(a, kind, o) ? "Contempt +" + kickAim(a, kind, o) + " to hit" : []), net: bc.net };
  }
  // an icon for every action, as on a game hotbar (kind icon if none)
  var ICONS = {
    Press: "✊", Strike: "⚔️", Feint: "🎭", "Draw and Cut": "🗡️", "Bottle to the Head": "🍾", "Pankration Hold": "🤼", Kindle: "🔥",
    "Get Him!": "📣", "Make an Example": "💀", Shove: "✋", "Smashing Sweep": "🌀", Judgment: "⚖️", "Shield Wall": "🛡️",
    "Petal Shield": "🌸", "Blink Strike": "⚡", Haste: "💨", "Distance Cut": "🌙", "Blade of the Self": "🔪", "Shared Stillness": "🧘",
    "Knot of Distance": "➰", Hamstring: "🦵", Hide: "🌫️", "Mark Quarry": "🎯", "Shadow-Step": "👤", "Divided Self": "👥",
    "Crew Press": "✊", "Crew Strike": "⚔️", Sprint: "🏃", Rush: "⏩", "Guard Up": "🔰", Ready: "⏳", Gather: "🕯️", Aim: "🏹", Load: "🔄", Circle: "🌀", Rescue: "🤝", Purge: "💧", "Break free": "⛓️", Signature: "🌟",
    Disarm: "🔓", Hook: "🪝", Pull: "🧲", "Recover weapon": "🗡", "Command Matter": "🪨", Draw: "🏹", Judge: "⚖️", "Ease the string": "🕊️", "Swap with double": "🪞", "Mending Press": "🤲", "By hand": "📜", "Gem form": "💎", "Lent skin": "💎", "The Worldstone Whole": "💠",
    "Change Form": "🔄", "Free Rush": "⏩", "Petal move": "🌸", "Hold back": "🕊️", Subdue: "🤚", "Release breath": "🌬️", "Pay in blood": "🩸", "Drop the curse": "⛓️",
    "Show form": "🔥", "Fold form": "🐚", Drink: "🍶", "Killing blow": "👐", "The Head Leaves the Body": "👐", "The Ancient Form": "👁️", "Yebn Bal Pura's Last Purity": "🧿"
  };
  var KICON = { attack: "⚔️", gambit: "🎲", support: "✚", move: "👣", util: "⚙️", sig: "✦" };
  function iconOf(a) { return ICONS[a.id] || KICON[kindOf(a)] || "•"; }
  function flameCost(a, u) { var c = typeof a.cost === "number" ? a.cost : a.cost ? a.cost(u) : 0; return a.id === "Rescue" ? 3 : c; }
  // The turn slot an action spends, tagged as on the rules pages
  // (combat.md#turn-slots): Strike, Press, Action, Move, Interrupt or Free.
  var SLOTS = { "By hand": "Your call", "Change Form": "Action", Press: "Press", "Mending Press": "Press", "Crew Press": "Attack", "Crew Strike": "Attack", "Draw and Cut": "Press + Strike", "Bottle to the Head": "Press", Rush: "Press + Move", Ready: "Press", Draw: "Press",
    Aim: "Action + Move", "Stand up": "Move", Circle: "Move", Load: "Move" };
  function slotWord(a, u) {
    if (a.id === "Load" && T().moved) return "Action";
    if (SLOTS[a.id]) return SLOTS[a.id];
    if (a.group === "free") return "Free";
    var w = typeof a.wager === "function" ? a.wager(u || {}) : a.wager;
    if (kindOf(a) === "gambit" || a.id === "Strike" || w) return "Strike";
    return "Action";
  }
  // a hotbar tile: icon, name, Flame badge; greyed with the reason when it can't be used
  function btn(id, label, why, extra, cls) {
    var a = extra || actionById(id), u = myWait().u;
    var k = a && a.run ? kindOf(a) : "util", c = flameCost(a, u);
    var used = why && /already|used/i.test(why), noact = why === "no actions left";
    var st = used ? " kp-used" : noact ? " kp-spent" : "";
    return '<button type="button" class="kp-btn kp-tile kp-k-' + k + (cls ? " " + cls : "") + st + (why ? " kp-off" : "") + (UI.pending && UI.pending.id === id ? " kp-on" : "") + '" data-act="' + esc(id) + '"' + (why ? ' aria-disabled="true"' : "") +
      ' aria-label="' + esc(label + (why ? ": can't, " + why : ": " + costText(a, u))) + '">' +
      '<span class="kp-ti" aria-hidden="true">' + iconOf(a) + "</span>" +
      (c ? '<span class="kp-tc" title="Flame cost">' + c + "</span>" : "") +
      '<span class="kp-tl">' + esc(label) + "</span>" +
      (used || why ? "<small>" + esc(used ? "used" : why) + "</small>" : '<small class="kp-sl" title="Turn slot">' + esc(slotWord(a, u)) + "</small>") +
      '<span class="kp-tk" aria-hidden="true"></span></button>';
  }
  // the hover card for an action tile
  function tipHtml(id) {
    var w = G && myWait(); if (!w || w.kind !== "act") return "";
    var a = actionById(id); if (!a) return "";
    var u = w.u, t = byId(UI.sel), k = kindOf(a), why = "";
    try { why = a.avail(u, t); } catch (e) { why = "pick a foe"; }
    var out = '<div class="kp-tiph kp-k-' + k + '"><span class="kp-ti">' + iconOf(a) + '</span><b>' + esc(a.id === "Signature" ? u.sig : a.label || a.id) + '</b><span class="kp-lg kp-k-' + k + '">' + KINDS[k].label + "</span></div>" +
      '<p class="kp-cost">' + esc(costText(a, u)) + "</p>" + (TEXT[a.textId || a.id] ? "<p>" + esc(TEXT[a.textId || a.id]) + "</p>" : "");
    if (!why && t && t.side === "foe" && !hid(t) && (k === "attack" || k === "gambit") && a.id !== "Get Him!" && a.id !== "Make an Example") {
      var hc = hitChance(u, t, a.id === "Press" || a.id === "Crew Press" || a.id === "Rush" || a.id === "Bottle to the Head" ? "press" : k === "gambit" ? "gambit" : "strike", a.id === "Rush" ? { boons: 1 } : a.id === "Killing blow" || a.id === "The Head Leaves the Body" ? { hands: true } : null);
      out += '<p class="kp-odds">vs ' + esc(t.name) + ": <b>" + hc.p + "%</b> to hit</p>";
    }
    if (why) out += '<p class="kp-bad">' + (why === "pick a foe" ? "Pick a foe first, or tap this and then a foe." : "Can't: " + esc(why) + ".") + "</p>";
    return out;
  }
  // ---- area previews: which zones and characters an action would touch,
  // lit on the map while you hover a tile or have one picked
  var EFFECT = { Feint: "Exposed", "Smashing Sweep": "Prone + Dazed", "Bottle to the Head": "Dazed", "Pankration Hold": "Held", Hamstring: "Immobile",
    "Shared Stillness": "Dazed", "Knot of Distance": "Immobile", "Mark Quarry": "Quarry" };
  function previewArea(id, u, t) {
    var a = actionById(id); if (!a || !u) return null;
    var out = { z: {}, u: {} };
    function zone(i, kind, tag) { if (i === undefined || i === null) return; var o = out.z[i]; if (!o || o.kind === "maybe") out.z[i] = { kind: kind, tag: tag || "" }; else if (tag && o.tag.indexOf(tag) < 0) o.tag += " · " + tag; }
    function unit(x, tag) { out.u[x.id] = tag; }
    function ok(x) { try { return !a.avail(u, x); } catch (e) { return false; } }
    var k = kindOf(a), isFoe = t && t.side === "foe" && alive(t);
    // allies at Close (shields)
    if (id === "Shield Wall" || id === "Petal Shield") {
      zone(u.pos, "ally", "");
      sideOf("pc").filter(function (x) { return band(x, u) === 0 && !(id === "Petal Shield" && x.crew); }).forEach(function (x) { unit(x, id === "Shield Wall" ? "+2 Def" : "+" + u.T + " vigor"); });
      return out;
    }
    if (!targets(a, u)) return null;
    var rolls = (k === "attack" || k === "gambit") && id !== "Get Him!" && id !== "Make an Example" && id !== "Signature";
    function pct(f) { return hitChance(u, f, id === "Press" || id === "Rush" || id === "Bottle to the Head" ? "press" : k === "gambit" ? "gambit" : "strike", id === "Rush" ? { boons: 1 } : null).p + "%"; }
    // every foe it could be used on, with its chance to hit, so you can pick at a glance
    var any = false, picked = isFoe && ok(t);
    enemies(u).forEach(function (f) {
      if (!alive(f) || f === t && picked || !ok(f)) return;
      any = true; zone(f.pos, "maybe", ""); unit(f, rolls && !hid(f) ? pct(f) : "target?");
    });
    if (!picked) return any ? out : null;
    var tag = rolls && !hid(t) ? pct(t) + " to hit" : "";
    if (EFFECT[id]) tag += (tag ? ", " : "") + EFFECT[id];
    if (id === "Signature" && u.sig === "That's Our Boss!") tag = "Immobile + Exposed";
    zone(t.pos, "hit", t.kind === "mob" ? t.name : "");
    unit(t, tag || "target");
    // who else stands there (bursts and mobs catch the whole zone)
    if (a.area) G.units.filter(function (x) { return x !== t && alive(x) && x.pos === t.pos && !x.down; }).forEach(function (x) { unit(x, x.side === u.side ? "caught too!" : "caught"); });
    // you move there first
    if (id === "Blink Strike" || id === "Blade of the Self") zone(t.pos, "land", "you land here");
    if (id === "Signature" && u.sig === "That's Our Boss!") zone(t.pos, "land", "crew piles on");
    // pushes: where the target ends up
    var pushOn = id === "Shove" || ((id === "Strike" || a.wager) && u.smashing);
    if (pushOn && !S(t, "Immobile")) {
      // a player picks among every hex the push could reach; the AI's is set
      var ac = awayCell(t, u, true), cs = u.ctrl === "me" ? pushChoices(t, u) : ac ? [ac.c] : [];
      cs.forEach(function (c) {
        var hz = feat(c, 0, "hazard", t);
        zone(c, hz ? "danger" : "push", (id === "Shove" ? (cs.length > 1 ? "push here?" : "pushed here") : (cs.length > 1 ? "crit: knock here?" : "crit: knock here")) + (hz ? " ⚠ " + Math.max(2, hz.dmg || 2) + " dmg" : ""));
      });
    }
    return out;
  }
  function clearArea() {
    if (myPush()) return; // the push choices stay lit
    root.querySelectorAll(".kp-aoe").forEach(function (e) { e.className = e.className.replace(/\s*kp-aoe(-\w+)?/g, ""); });
    root.querySelectorAll(".kp-aoetag, .kp-utag").forEach(function (e) { e.remove(); });
  }
  function showArea(id) {
    clearArea();
    var w = G && myWait();
    if (!w || w.kind !== "act" || G.busy || !id) return;
    var pv = previewArea(id, w.u, byId(UI.sel));
    if (!pv) return;
    Object.keys(pv.z).forEach(function (i) {
      var el = root.querySelector('.kp-board .kp-col.kp-dz[data-col="' + i + '"]'); if (!el) return;
      var z = pv.z[i];
      el.className += " kp-aoe kp-aoe-" + z.kind;
      if (z.tag) { var tg = document.createElement("span"); tg.className = "kp-aoetag"; tg.textContent = z.tag; el.appendChild(tg); }
    });
    Object.keys(pv.u).forEach(function (uid) {
      var el = root.querySelector('.kp-board .kp-tok[data-unit="' + uid + '"]'); if (!el) return;
      el.className += " kp-aoe kp-aoe-u";
      var tg = document.createElement("span"); tg.className = "kp-utag"; tg.textContent = pv.u[uid]; el.appendChild(tg);
    });
    // phones: the action card covers the bottom of the map, so bring the lit zone above it
    var map = APP && root.querySelector(".kpa-map"), pend = root.querySelector(".kpa-pend");
    if (map && pend && !wideApp()) {
      var first = root.querySelector(".kp-aoe-hit, .kp-aoe-land, .kp-aoe-ally, .kp-aoe-maybe");
      if (first) {
        map.style.display = "block"; map.style.overflowY = "auto"; map.style.paddingBottom = pend.offsetHeight + "px";
        var mr = map.getBoundingClientRect(), r = first.getBoundingClientRect(), vis = map.clientHeight - pend.offsetHeight;
        map.scrollTop += (r.top + r.height / 2) - (mr.top + Math.max(40, vis / 2));
        if (zoom.k > 1) map.scrollLeft += (r.left + r.width / 2) - (mr.left + mr.width / 2);
      }
    }
  }
  function pendingArea() { showArea(UI.pending && G && myWait() && myWait().kind === "act" ? UI.pending.id : null); }

  // the party as portrait cards: HP ring, Flame, who is acting or ready
  function partyHtml() {
    var w = myWait(), me = w && w.kind === "act" ? w.u : G.turn && G.turn.u;
    var pcs = sideOf("pc").filter(function (u) { return !u.crew; });
    return '<div class="kp-party">' + pcs.map(function (u) {
      var ready = w && w.kind === "choose" && w.ready.indexOf(u) >= 0, act = me === u;
      var frac = clamp(Math.max(0, u.HP) / u.maxHP, 0, 1);
      var col = frac > 0.5 ? "#6fbf73" : frac > 0.25 ? "#d8b968" : "#e07a62";
      var done = !act && !ready && (u.acted || 0) >= (u.lieut && !u.oneTurn ? 2 : 1);
      return '<button type="button" class="kp-pp' + (act ? " kp-pp-act" : "") + (ready ? " kp-pp-ready" : "") + (done ? " kp-pp-done" : "") + (u.down ? " kp-pp-down" : "") + '" ' + (ready ? 'data-pick="' + u.id + '"' : 'data-unit="' + u.id + '"') +
        ' title="' + esc(u.name + ": HP " + Math.max(0, u.HP) + "/" + u.maxHP + ", Flame " + u.F + ", Halo " + u.halo + (ready ? ". Tap to act." : act ? ". Acting now." : done ? ". Has acted." : "")) + '">' +
        '<span class="kp-ppa kp-pp-' + esc(u.tpl || u.key) + '" style="--hp:' + Math.round(frac * 360) + "deg;--hpc:" + col + '"><span>' + face(u, initials(u.name)) + "</span></span>" +
        '<span class="kp-ppn">' + esc(u.name) + (u.ctrl === "ai" ? " <small>AI</small>" : NET.on ? " <small>" + esc(localU(u) ? "you" : NET.name(pidOf(u))) + "</small>" : "") + "</span>" +
        '<span class="kp-ppr">' + Math.max(0, u.HP) + "/" + u.maxHP + ' · 🔥' + u.F + (u.halo ? " · ✦" + u.halo : "") + "</span>" +
        (ready ? '<span class="kp-ppgo">Act</span>' : u.down ? '<span class="kp-ppgo">Down</span>' : "") + "</button>";
    }).join("") + "</div>";
  }

  // the acting hero's resources, as a bar
  function resHtml(u, tt) {
    function pips(n, of, cls) { var o = ""; for (var i = 0; i < of; i++) o += '<i class="' + (i < n ? cls : "kp-pip0") + '"></i>'; return o; }
    var hpPct = clamp(Math.round(100 * Math.max(0, u.HP) / u.maxHP), 0, 100);
    var once = [];
    if (u.sig) once.push([u.sig, u.halo >= 6 ? "ready" : "needs Halo 6"]);
    if (u.tpl === "angel") once.push(["Holy Fire", u.once.holy ? "used" : "ready"]);
    if (u.has && u.has["Anything Is a Weapon"]) once.push(["Anything Is a Weapon", (u.once.anything || 0) >= anyUses(u) ? "used" : anyUses(u) > 1 ? (anyUses(u) - (u.once.anything || 0)) + " left" : "ready"]);
    if (u.creed === "Atru Mystic") once.push(["Atru reroll", u.once.atru ? "used" : "ready"]);
    return '<div class="kp-res">' +
      '<div class="kp-r kp-r-hp" title="Hit points. At 0 you go down. Vigor soaks damage first."><b>HP</b><span class="kp-bar"><span style="width:' + hpPct + '%"></span></span>' + Math.max(0, u.HP) + "/" + u.maxHP + (u.vig ? ' <span class="kp-vig">+' + u.vig + " vigor</span>" : "") + (u.beast ? ' <span class="kp-vig">+' + u.hide + " Hide</span>" : "") + (bloodied(u) ? ' <span class="kp-bad">bloodied</span>' : "") + "</div>" +
      '<div class="kp-r" title="Flame: gained by Pressing, wagered on Strikes, spent on gambits. Over 10 turns into Halo."><b>🔥 Flame</b>' + pips(u.F, 10, "kp-pipf") + " " + u.F + "</div>" +
      '<div class="kp-r" title="Halo: rises as you fight. Halo 3 and 6 light up powers; 6 readies your Signature."><b>✦ Halo</b>' + pips(u.halo, 10, "kp-piph") + " " + u.halo + (u.halo >= 6 && u.sig ? " · Signature ready" : u.halo >= 3 ? " · Halo 3 powers lit" : "") + "</div>" +
      (bowForm(u) ? '<div class="kp-r" title="' + esc(HOLD_TEXT[u.drawN || 0]) + '"><b>Hold</b>' + pips(u.drawN || 0, holdMax(u), "kp-pipa") + " " + (u.drawN || 0) + (theJudged(u).length ? " · for " + theJudged(u).map(function (f) { return esc(f.name); }).join(" and ") : " · no one judged") + "</div>" : "") +
      (u.will !== undefined ? '<div class="kp-r" title="Will die: spend it on spells and Art movement for its value."><b>◆ Will</b>' + u.will + "</div>" : "") +
      (u.debt ? '<div class="kp-r" title="Debt: power borrowed against the future. At the limit every roll takes a curse. It stays between fights; pay it off on the setup screen."><b>Debt</b>' + u.debt + " of " + debtLimit(u) + (inDebt(u) ? ' <span class="kp-bad">too much: a curse on every roll</span>' : "") + "</div>" : "") +
      '<div class="kp-r kp-r-turn" title="This turn: two actions, a free move, one Press and one Strike (or gambit)."><b>Turn</b>' +
        '<span class="kp-slot' + (tt.acts ? " kp-ok" : "") + '">' + pips(tt.acts, Math.max(2, tt.acts), "kp-pipa") + " actions</span>" +
        '<span class="kp-slot' + (tt.moved && !tt.halfStep && !tt.extraMove ? "" : " kp-ok") + '">' + (tt.moved ? (tt.halfStep ? "Half-Step move" : tt.extraMove ? "Will rider move" : "move used") : "free move") + "</span>" +
        '<span class="kp-slot' + (tt.pressed ? "" : " kp-ok") + '">Press ' + (tt.pressed ? "used" : "ready") + "</span>" +
        '<span class="kp-slot' + (tt.struck ? "" : " kp-ok") + '">Strike ' + (tt.struck ? "used" : "ready") + "</span>" +
        '<span class="kp-slot' + (u.intReady ? " kp-ok" : "") + '">Interrupt ' + (u.intReady ? "ready" : "used") + "</span></div>" +
      (once.length ? '<div class="kp-r"><b>Specials</b>' + once.map(function (o) { return '<span class="kp-slot' + (o[1] === "ready" ? " kp-ok" : "") + '">' + esc(o[0]) + ": " + o[1] + "</span>"; }).join("") + "</div>" : "") +
      (Object.keys(u.st).length ? '<div class="kp-r"><b>Status</b>' + Object.keys(u.st).map(function (k) { var l = statusLink(u, k); return '<span class="kp-slot kp-bad' + (l ? ' kp-stl" data-from="' + u.id + '" data-link="' + l.u.id : "") + '">' + esc(k) + (l ? ": " + esc(l.how === "from" ? "from " : "") + esc(l.u.name) : "") + "</span>"; }).join("") + "</div>" : "") +
      "</div>";
  }

  function panelHtml() {
    if (G.over) {
      return '<div class="kp-panel kp-end"><h3>' + (G.over === "win" ? "Victory" : "Defeat") + "</h3><p>" + (G.over === "win" ? "The field is yours after " + G.round + " round" + (G.round > 1 ? "s" : "") + "." : "Every hero is down.") +
        "</p>" + summaryHtml() +
        (NET.guest ? '<p class="kp-hint">The host picks what happens next.</p></div>' :
        G.camp ? CAMP.overHtml(G.over) + "</div>" : '<button type="button" class="kp-btn kp-main" data-cmd="again">Fight again</button> <button type="button" class="kp-btn" data-cmd="setup">Change the party or the fight</button></div>');
    }
    var w = myWait();
    if (!w) return '<div class="kp-panel kp-wait">' + (NET.on ? partyHtml() : "") + '<p>' + (NET.on && NET.waitText() ? NET.waitText() : G.turn && G.turn.u ? esc(G.turn.u.name) + " is acting…" : "…") + "</p></div>";
    if (w.kind === "foe" || w.foe) return gmPanel(w);
    if (w.kind === "choose") {
      var seo = byKey("white");
      var speed = seo && alive(seo) && seo.ctrl === "me" && mineU(seo) && !seo.roundFlags.speed && !canMove(seo, true) && G.round >= 1;
      return '<div class="kp-panel"><h3>Who acts next?</h3><p class="kp-hint">Your side acts. Pick a hero (or tap their token).</p>' + partyHtml() +
        (speed ? '<p class="kp-hint">Imperceptible Speed (once a round): Seo ' + (seo.T >= 2 ? "teleports" : "moves") + ' one band now.</p><div class="kp-row">' + links(seo.pos).map(function (z) { return '<button type="button" class="kp-btn kp-sm" data-speed="' + z + '">Seo → ' + esc(ZS()[z].name) + "</button>"; }).join("") + "</div>" : "") +
        (canUndo() ? '<div class="kp-row">' + undoBtn() + "</div>" : "") + keysHtml() + "</div>";
    }
    var u = w.u, t = byId(UI.sel), tt = G.turn;
    var head = partyHtml() + '<div class="kp-me"><b>' + esc(u.name) + "</b> <span>" + esc(u.crew ? "Lackeys, on " + (byId(u.owner) || {}).name + "'s turn" : u.lieut ? (u.acted === 2 ? "its second turn" : "on " + (byId(u.owner) || {}).name + "'s turn") + (u.form ? ", in " + u.form : "") : u.title) + "</span></div>" + (u.crew ? crewResHtml(u, tt) : resHtml(u, tt)) + stanceBar(u) + crewToggle(u);
    var foes = enemies(u).slice().sort(function (a, b) { return band(a, u) - band(b, u); });
    var tgt = '<div class="kp-tgts"><span class="kp-hint">Target</span>' + foes.map(function (f) {
      var r = inReach(u, f);
      return '<button type="button" class="kp-btn kp-sm kp-tg' + (t === f ? " kp-on" : "") + (r ? " kp-tg-in" : "") + '" data-tgt="' + f.id + '" title="' + esc(f.name + ": " + bandName(band(u, f)) + (r ? ", in reach" : ", out of reach")) + '">' + esc(f.name) + ' <small>' + bandName(band(u, f)) + (r ? " ⚔" : "") + "</small></button>";
    }).join("") + "</div>" +
      (t ? '<p class="kp-target">' + nm(t) + " · " + bandName(band(u, t)) + (inReach(u, t) ? " (in reach)" : " (out of reach " + bandName(reachOf(u)) + ")") + (hid(t) ? " · Guard " + guardOf(t, u) + " · Flame " + t.F + (hurt(t) ? " · bloodied" : "") : " · Defense " + defense(t, u) + " · Guard " + guardOf(t, u) + (t.armor ? " · Armor " + armorOf(t) : "") + (t.kind === "mob" ? " · " + t.bodies + " bodies, threshold " + t.thr : " · " + Math.max(0, t.HP) + "/" + t.maxHP + " HP")) + "</p>"
        : '<p class="kp-target kp-hint">No foe targeted: tap one above or on the map.</p>');
    if (UI.pending) return '<div class="kp-panel">' + head + tgt + pendingHtml(u, t) + "</div>";
    var groups = actionGroups(u, t);
    var stuckWithdraw = !tt.moved && !tt.halfStep && u.tpl !== "white" && holders(u).length && tt.acts < 1 && u.role !== "skirmisher" && !S(u, "Prone");
    var canStep = !canMove(u, u.tpl === "white", !!(tt.halfStep || tt.moved && tt.extraMove)) && (!tt.moved || tt.halfStep || tt.extraMove || tt.moreMove) && !stuckWithdraw;
    var steps = canStep ? ZS().filter(function (z) { var mi = moveInfo(z.i, 0); return mi && mi.how !== "sprint"; }) : [];
    var mv = '<div class="kp-row kp-moves">' + (steps.length ? steps.map(function (z) { var mi = moveInfo(z.i, 0); return '<button type="button" class="kp-btn kp-sm" data-move="' + z.i + '" title="' + esc(myStepTo(z.i, 0)) + '">→ ' + esc(z.name) + "<small>" + esc(mi.cost) + (mi.notes.some(function (n) { return /⚠/.test(n); }) ? " ⚠" : "") + "</small></button>"; }).join("") : '<span class="kp-hint">' + (tt.moved ? "Move used." : "Can't move now.") + "</span>") +
      (u.tpl === "white" && !tt.moved ? '<label class="kp-chk"><input type="checkbox" data-two ' + (UI.moveTwo ? "checked" : "") + '> teleport 2 bands</label>' : "") +
      (S(u, "Prone") && !tt.moved ? '<span class="kp-hint">Your free move stands you up.</span>' : "") + "</div>";
    var legend = '<div class="kp-legend">' + ["attack", "gambit", "support", "move", "util"].map(function (k) { return '<span class="kp-lg kp-k-' + k + '" title="' + esc(KINDS[k].text) + '">' + KINDS[k].label + "</span>"; }).join("") + '<span class="kp-hint">Hover an action (or tap it) to see what it does. Keys 1-9 pick an action; ? lists the other keys.</span></div>';
    return '<div class="kp-panel">' + head + tgt + legend +
      '<div class="kp-groups">' +
      '<div><h4>Attack</h4><div class="kp-row kp-tiles">' + groups.attack.join("") + "</div></div>" +
      (groups.abil.length ? '<div><h4>Abilities</h4><div class="kp-row kp-tiles">' + groups.abil.join("") + "</div></div>" : "") +
      '<div><h4>Move</h4>' + mv + '<div class="kp-row kp-tiles">' + groups.move.join("") + groups.free.join("") + "</div></div>" +
      (groups.other.length || groups.sig.length ? '<div><h4>Other</h4><div class="kp-row kp-tiles">' + groups.sig.join("") + groups.other.join("") + "</div></div>" : "") +
      '</div><div class="kp-row kp-endrow">' + undoBtn() + (u.crew || u.lieut ? '<button type="button" class="kp-btn" data-cmd="crewauto" title="The crew finishes this turn on its own: it closes on your target and attacks if it hasn\'t yet.">Let them loose</button>' : "") + '<button type="button" class="kp-btn kp-main" data-cmd="end" title="End the turn (E)" aria-keyshortcuts="E">' + (u.crew ? "Crew done" : "End turn") + "</button></div>" + keysHtml() + "</div>";
  }
  // the crew's numbers, in place of a hero's HP, Halo and turn slots
  function crewResHtml(u, tt) {
    function pips(n, of, cls) { var o = ""; for (var i = 0; i < of; i++) o += '<i class="' + (i < n ? cls : "kp-pip0") + '"></i>'; return o; }
    var att = tt.pressed || tt.struck;
    return '<div class="kp-res">' +
      '<div class="kp-r" title="Lackeys left. A Strike removes one body for every full threshold of damage."><b>Bodies</b>' + pips(u.bodies, u.startBodies, "kp-pipa") + " " + u.bodies + " of " + u.startBodies + " · threshold " + u.thr + "</div>" +
      '<div class="kp-r" title="The crew\'s own Flame, for its Strikes."><b>🔥 Flame</b>' + pips(u.F, 10, "kp-pipf") + " " + u.F + "</div>" +
      '<div class="kp-r kp-r-turn" title="A mob has two actions, a free move and one attack a turn."><b>Turn</b>' +
        '<span class="kp-slot' + (tt.acts ? " kp-ok" : "") + '">' + pips(tt.acts, Math.max(2, tt.acts), "kp-pipa") + " actions</span>" +
        '<span class="kp-slot' + (tt.moved ? "" : " kp-ok") + '">' + (tt.moved ? "move used" : "free move") + "</span>" +
        '<span class="kp-slot' + (att ? "" : " kp-ok") + '">Attack ' + (att ? "used" : "ready") + "</span></div>" +
      (Object.keys(u.st).length ? '<div class="kp-r"><b>Status</b>' + Object.keys(u.st).map(function (k) { return '<span class="kp-slot kp-bad">' + esc(k) + "</span>"; }).join("") + "</div>" : "") +
      "</div>";
  }
  // "Command crew": shown on the Boss's turn and the crew's own
  function crewToggle(u) {
    var boss = u.crew || u.lieut ? byId(u.owner) : u.crewId || u.lieuts ? u : null;
    if (!boss || boss.ctrl !== "me" || !lackeysOf(boss).length) return "";
    return '<label class="kp-chk kp-crewcmd" title="Off: the crew goes after your target on its own right after your turn. On: you move it and pick its attack."><input type="checkbox" data-cmdcrew ' + (UI.setup.cmdCrew ? "checked" : "") + "> Command crew</label>";
  }

  // The stance button: a wide one that always shows the stance a hero is in and
  // what it does. It opens the list of the others they know.
  function stanceShown(u) { return !!(u && !u.crew && (u.form || u.formOff)) && (!TUT.on || TUT.shows("Change Form")); }
  function stanceBar(u) {
    if (!stanceShown(u)) return "";
    var now = u.form || u.formOff, says = formSays(u, now), n = formsOf(u).length, why = n ? stanceWhy(u) : "";
    var text = u.form ? says.text : "Put away: it does nothing until you enter it again, which is free once a turn, before you attack.";
    // an angel's true form: the stage showing, and what it does, stand in for the rules text
    var stage = u.form === "Resplendent Soul" ? ": " + (u.ancient ? "The Ancient Form" : STAGES[formUp(u)]) : lowForm(u) ? ": Depth " + depthOf(u) : eyeForm(u) ? ": Clarity " + clarityOf(u) : prideForm(u) ? ": Contempt " + contemptOf(u) + " of " + contemptMax(u) : "";
    if (eyeForm(u)) text = eyeSays(u);
    if (lowForm(u)) text = "Once a turn, a Strike that hits at Close throws the foe into the next one, and the wave catches up to " + depthOf(u) + " more. Depth: " + depthWhy(u) + ".";
    if (formUp(u)) text = STAGE_TEXT[formUp(u)] + (u.ashes ? " Burned away: " + u.ashes + " max HP." : "");
    var more = u.form && says.more.length ? " Plus " + says.more.map(function (m) { return m[0]; }).join(", ") + "." : "";
    return '<button type="button" class="kp-btn kp-stance' + (why ? " kp-stance-no" : "") + '" data-stance="open" aria-haspopup="dialog" title="' + (n ? "Change stance (S)" : "Read this stance (S)") + '" aria-keyshortcuts="S">' +
      '<span class="kp-ti" aria-hidden="true">' + iconOf(actionById("Change Form")) + '</span><span class="kp-stb"><b><i>Stance</i> ' + esc(now + stage) + (u.form ? "" : " (off)") + "</b><small>" + esc(text + more) + "</small></span>" +
      '<span class="kp-stgo">' + (n ? "Change" : "Read") + "</span></button>";
  }
  function stanceWhy(u) { var why = actionById("Change Form").avail(u); return /^already|used/i.test(why) ? "you've already changed this turn" : why; }
  // the list it opens
  function stanceBox() {
    var w = myWait(), u = w && w.kind === "act" ? w.u : null;
    if (!UI.stances || !u || UI.stances !== u.id || !stanceShown(u)) { UI.stances = null; return ""; }
    var now = u.form || u.formOff, l = formsOf(u), why = l.length ? stanceWhy(u) : "", k = 0;
    var says = function (n) { var s = formSays(u, n); return "<small>" + esc(s.text) + s.more.map(function (m) { return "<br><b>" + esc(m[0]) + ":</b> " + esc(m[1]); }).join("") + "</small>"; };
    var name = function (n) { var s = formSays(u, n).src; return "<span>" + esc(n) + (s && s !== n ? " <em>" + esc(s) + "</em>" : "") + "</span>"; };
    var gem = actionById("Gem form"), gemNo = gem.show(u) ? gem.avail(u) : "";
    return '<div class="kp-modal" role="dialog" aria-modal="true" aria-label="Stances"><div class="kp-mbox kp-stbox"><h3>' + (l.length ? "Change stance" : "Stance") + "</h3>" +
      (gem.show(u) ? '<button type="button" class="kp-btn kp-mopt" data-stance="gem"' + (gemNo ? " disabled" : "") + "><span>" + (u.form ? "Let the gem skin go" : "Turn to gem again") + "</span><small>" + esc(gemNo ? "Can't: " + gemNo + "." : "Free, once a turn, before you attack.") + "</small></button>" : "") +
      (l.length ? "<p>" + (why ? '<span class="kp-bad">You can\'t change now: ' + esc(why) + ".</span>" : "Changing takes one of your two actions, once a turn." + (gtag(u, "focus") ? " Leaving " + esc(now) + " breaks your focus: you're Exposed to the next Strike until your next turn." : "")) + "</p>" : "<p>You know no other stance.</p>") +
      '<div class="kp-mopts">' + l.map(function (n) { return '<button type="button" class="kp-btn kp-mopt" data-stance="to" data-form="' + esc(n) + '" data-skey="' + (++k) + '"' + (why ? " disabled" : "") + ">" + name(n) + says(n) + "</button>"; }).join("") + "</div>" +
      // the others come first: the one they're in is on the button already
      '<div class="kp-stnow"><b class="kp-stin">' + (u.form ? "You're in" : "Put away") + "</b>" + name(now) + says(now) + "</div>" +
      '<button type="button" class="kp-btn kp-mopt kp-stclose" data-stance="close"><span>' + (l.length ? "Stay in " + esc(now) : "Close") + "</span></button></div></div>";
  }
  function actionGroups(u, t) {
    var groups = { attack: [], abil: [], move: [], free: [], other: [], sig: [] };
    ACTIONS.forEach(function (a) {
      if (u.crew ? !a.crew && a.id !== "Sprint" : a.crew) return;
      if (a.show && !a.show(u)) return;
      if (TUT.on && !TUT.shows(a.id)) return;
      if (a.id === "Change Form" || a.id === "Gem form") return; // on the stance button
      if (a.id === "Signature") { if (u.halo < 6 || !u.sig) return; }
      var why; try { why = a.avail(u, t); } catch (e) { why = "pick a foe"; }
      var label = a.id === "Signature" ? u.sig : (a.label || a.id);
      groups[a.group].push(btn(a.id, label, why, a, a.group === "sig" ? "kp-sigb" : ""));
    });
    return groups;
  }

  // ------------------------------------------------------------ app layout
  function wideApp() { return !!(window.matchMedia && window.matchMedia("(min-width: 60em)").matches); }
  // the bar at the bottom of a phone screen: what you can do right now
  function hotbarHtml() {
    if (G.over) return '<div class="kpa-bar"><div class="kpa-barrow"><b>' + (G.over === "win" ? "Victory" : "Defeat") + '</b><span class="kp-sp"></span><button type="button" class="kp-btn kp-sm" data-sheet="turn">Summary</button>' + (NET.guest ? "" : G.camp ? CAMP.overHtml(G.over, true) : '<button type="button" class="kp-btn kp-sm kp-main" data-cmd="again">Fight again</button>') + '</div></div>';
    var w = myWait();
    if (!w) return '<div class="kpa-bar kpa-wait"><div class="kpa-barrow"><span class="kpa-dots"></span>' + (NET.on && NET.waitText() ? NET.waitText() : G.turn && G.turn.u ? nm(G.turn.u) + " is acting…" : "…") + "</div></div>";
    if (w.kind === "foe" || w.foe) return gmBar(w);
    if (w.kind === "choose") return '<div class="kpa-bar"><div class="kpa-barrow"><b>Who acts next?</b><span class="kp-sp"></span>' + undoBtn("kp-sm") + '<button type="button" class="kp-btn kp-sm" data-sheet="turn">More</button></div>' + partyHtml() + "</div>";
    var u = w.u, t = byId(UI.sel), tt = G.turn;
    var hp = u.crew ? clamp(Math.round(100 * u.bodies / u.startBodies), 0, 100) : clamp(Math.round(100 * Math.max(0, u.HP) / u.maxHP), 0, 100), acts = "";
    for (var i = 0; i < Math.max(2, tt.acts); i++) acts += '<i class="' + (i < tt.acts ? "kp-pipa" : "kp-pip0") + '"></i>';
    var g = actionGroups(u, t);
    var row = [].concat(g.attack, g.abil, g.sig, g.move, g.free, g.other).join("");
    return '<div class="kpa-bar">' +
      '<div class="kpa-barrow"><span class="kp-ppa kp-ppa-sm kp-pp-' + esc(u.tpl || u.key) + '" style="--hp:' + Math.round(hp * 3.6) + 'deg;--hpc:' + (hp > 50 ? "#6fbf73" : hp > 25 ? "#d8b968" : "#e07a62") + '"><span>' + face(u, initials(u.name)) + '</span></span><b>' + esc(u.name) + '</b><span class="kpa-hp" title="' + (u.crew ? "Bodies" : "HP") + '"><span style="width:' + hp + '%"></span></span><small>' + (u.crew ? u.bodies + "/" + u.startBodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + (u.vig ? " +" + u.vig : "")) + "</small>" +
        '<span class="kpa-res">🔥' + u.F + (u.crew ? "" : " ✦" + u.halo) + (u.will !== undefined ? " ◆" + u.will : "") + "</span>" + '<span class="kp-r kpa-pips">' + acts + "</span>" + '<span class="kpa-mv">' + (tt.moved ? "moved" : "move: tap a zone") + "</span>" +
        '<span class="kp-sp"></span>' + (u.crew || u.lieut ? '<button type="button" class="kp-btn kp-sm" data-cmd="crewauto" title="The crew finishes this turn on its own">Let loose</button>' : "") + '<button type="button" class="kp-btn kp-sm" data-sheet="turn">Details</button></div>' +
      '<div class="kpa-barrow kpa-tgtrow">' + (t ? '<button type="button" class="kp-btn kp-sm kpa-tgt" data-sheet="target">🎯 ' + esc(t.name) + " <small>" + bandName(band(u, t)) + (inReach(u, t) ? " ⚔ in reach" : " out of reach") + (hid(t) ? "" : " · Def " + defense(t, u)) + " · Guard " + guardOf(t, u) + "</small></button>" : '<button type="button" class="kp-btn kp-sm kpa-tgt" data-sheet="target">🎯 Pick a target</button>') + crewToggle(u) + "</div>" + stanceBar(u) +
      '<div class="kpa-actrow"><div class="kpa-acts">' + row + '</div>' + undoBtn("kpa-end") + '<button type="button" class="kp-btn kp-main kpa-end" data-cmd="end" title="End the turn (E)" aria-keyshortcuts="E">' + (u.crew ? "Done" : "End turn") + "</button></div>" + keysHtml() + "</div>";
  }
  function sheetHtml() {
    var k = UI.sheet;
    if (!k) return "";
    var tabs = [["turn", G.over ? "Summary" : "Turn"], ["target", "Foes"], ["log", "Log"], ["scene", "Scene"]];
    var body = "";
    if (k === "turn") body = panelHtml();
    else if (k === "target") {
      var u = myWait() && myWait().kind === "act" ? myWait().u : null;
      body = sideOf("foe").map(function (f) {
        return '<div class="kpa-foe' + (UI.sel === f.id ? " kp-on" : "") + '">' + (u ? '<button type="button" class="kp-btn kp-sm' + (UI.sel === f.id ? " kp-on" : "") + '" data-tgt="' + f.id + '">' + (UI.sel === f.id ? "Targeted" : "Target") + "</button> " + bandName(band(u, f)) + (inReach(u, f) ? " ⚔" : "") : "") + statCard(f) + "</div>";
      }).join("") || '<p class="kp-hint">No foes left.</p>';
    }
    else if (k === "log") body = logHtml();
    else if (k === "scene") body = sceneHtml() || '<p class="kp-hint">No scene features here.</p>';
    return '<div class="kpa-sheet" role="dialog" aria-label="Details"><div class="kpa-sheeth">' + tabs.map(function (x) { return '<button type="button" class="kp-btn kp-sm' + (k === x[0] ? " kp-on" : "") + '" data-sheet="' + x[0] + '">' + x[1] + "</button>"; }).join("") + '<span class="kp-sp"></span><button type="button" class="kp-btn kp-sm" data-sheet="close" aria-label="Close">✕</button></div><div class="kpa-sheetb">' + body + "</div></div>";
  }
  function appHtml() {
    var wide = wideApp();
    if (G.over && !G.overShown) { G.overShown = true; if (!wide) UI.sheet = "turn"; }
    var last = G.log.slice(-2).map(function (l) { return '<span class="kp-l-' + l.cls + '">' + logText(l) + "</span>"; }).join("");
    var top = '<header class="kpa-top"><a class="kpa-home" href="' + esc(APP_HOME) + '" title="Back to the site">‹ KSBD</a><b>' + esc(G.enc.name) + '</b><span class="kp-pill">Round ' + G.round + "</span>" + (G.solo ? '<span class="kp-pill">Solo</span>' : "") +
      '<span class="kp-sp"></span>' + soundBtn() + (wide ? "" : '<button type="button" class="kp-btn kp-sm" data-sheet="log">Log</button>') + '<button type="button" class="kp-btn kp-sm" data-cmd="setup">' + (NET.guest ? "Leave" : "New fight") + '</button></header>';
    if (wide) {
      return '<div class="kp kpa kpa-wide">' + top + (NET.on ? NET.barHtml() : "") + orderHtml() + '<div class="kpa-main"><div class="kpa-map">' + boardHtml() + "</div>" +
        '<aside class="kpa-side">' + panelHtml() + foeCard(byId(UI.sel)) + sceneHtml() + logHtml() + "</aside></div>" + modalHtml() + "</div>";
    }
    var pend = UI.pending && myWait() && myWait().kind === "act" ? '<div class="kpa-pend">' + pendingHtml(myWait().u, byId(UI.sel)) + "</div>" : gmWait() && gmPending(gmWait()) ? '<div class="kpa-pend">' + gmCard(gmWait(), gmPending(gmWait())) + "</div>" : "";
    return '<div class="kp kpa">' + top + (NET.on ? NET.barHtml() : "") + orderHtml() + '<div class="kpa-main"><div class="kpa-map">' + boardHtml() + "</div>" +
      (pend || '<button type="button" class="kpa-ticker" data-sheet="log">' + last + "</button>") + "</div>" + hotbarHtml() + sheetHtml() + modalHtml() + "</div>";
  }

  function pendingHtml(u, t) {
    var p = UI.pending, a = actionById(p.id), k = kindOf(a);
    var why; try { why = a.avail(u, t); } catch (e) { why = "pick a foe"; }
    var out = '<div class="kp-pending kp-pk-' + k + '"><h4><span class="kp-lg kp-k-' + k + '">' + KINDS[k].label + "</span> " + esc(p.id === "Signature" ? u.sig : a.label || p.id) + '</h4><p class="kp-cost">' + esc(costText(a, u)) + "</p><p>" + esc(p.id === "Signature" ? SIGTEXT[u.sig] : TEXT[a.textId || p.id] || "") + "</p>";
    if (t && t.side === "foe" && (k === "attack" || k === "gambit") && a.id !== "Get Him!" && a.id !== "Make an Example") {
      var hc = hitChance(u, t, a.id === "Press" || a.id === "Crew Press" || a.id === "Rush" || a.id === "Bottle to the Head" ? "press" : k === "gambit" ? "gambit" : "strike", a.id === "Rush" ? { boons: 1 } : a.id === "Killing blow" || a.id === "The Head Leaves the Body" ? { hands: true } : null);
      out += '<p class="kp-odds">Against ' + nm(t) + ": " + (hid(t) ? "its Defense is hidden (you roll d20" + (u.hit ? " +" + u.hit : "") : "<b>" + hc.p + "%</b> to hit (Defense " + defense(t, u)) + (u.hit && !hid(t) ? ", you +" + u.hit : "") + (hc.net ? ", " + Math.abs(hc.net) + (hc.net > 0 ? " boon" : " curse") + (Math.abs(hc.net) > 1 ? "s" : "") : "") + (hc.why.length ? ": " + esc(hc.why.join(", ")) : "") + ")." +
        (a.id === "Press" || a.id === "Crew Press" ? " A hit gives +2 Flame and lowers its Guard by 1." : "") + "</p>";
    }
    if (targets(a, u)) out += '<p class="kp-hint kp-tgthint">🎯 Tap a lit foe on the map to ' + (p.wager !== undefined || a.picker ? "target it." : "use it on them.") + "</p>";
    if (a.id === "Rush") out += '<p class="kp-hint">Or drag ' + esc(u.name) + " into a lit foe's zone to charge them.</p>";
    if (a.picker === "ally") out += '<p class="kp-hint kp-tgthint">Tap a lit ally on the map, or pick one below.</p>';
    if (why) return out + '<p class="kp-bad">Can\'t right now: ' + esc(why) + '.</p><div class="kp-row"><button type="button" class="kp-btn" data-cancel="1">Back</button></div></div>';
    if (p.preview) return out + '<div class="kp-row"><button type="button" class="kp-btn kp-main" data-go="1">Use ' + esc(p.id === "Signature" ? u.sig : a.label || p.id) + '</button><button type="button" class="kp-btn" data-cancel="1">Back</button></div></div>';
    if (p.wager !== undefined) {
      var x = strikeExtras(u, t), gat = a.gen ? gatk(u, a.gname, t) : null;
      var hands = p.id === "Killing blow" || p.id === "The Head Leaves the Body";
      if (gat && gat.ignGuard || hands) x.ignoreGuard = true;
      var min = (p.id === "Signature" && u.sigGeneric) ? 1 : (p.id === "Signature" && u.sig !== "Bladeless Cut") ? 0 : minWager(u, t, x.ignoreGuard, gat ? gat.guardMinus : 0);
      var max = a.cap ? Math.min(u.F, a.cap(u)) : u.F;
      p.wager = clamp(p.wager, min, Math.max(min, max));
      if (a.will && u.will) out += '<label class="kp-chk"><input type="checkbox" data-opt="spendWill" ' + (p.spendWill ? "checked" : "") + "> Spend Will die (" + (a.wtext || "+" + u.will + (a.gen && gatk(u, a.gname).term ? " damage" : " Edge")) + ")</label>";
      if (u.tpl === "angel" && !u.once.holy && (p.id === "Strike" || p.id === "Judgment")) out += '<label class="kp-chk"><input type="checkbox" data-opt="holy" ' + (p.holy ? "checked" : "") + "> Holy Fire (once a fight: ignore Armor)</label>";
      // the same card as Draw and Cut's: pick the amount and it goes
      var capText = a.cap && a.cap(u) < u.F ? "cap " + a.cap(u) : "";
      out += '<div class="kp-wcard"><p>' + wagerIntro(u, t, min, max, capText, "", true) + " Pick how much:</p>" +
        wagerChoices(u, t, min, max, { hands: hands, will: a.will && p.spendWill && !a.wtext ? u.will : 0, bladeless: p.id === "Signature" && u.sig === "Bladeless Cut", ignoreArmor: p.id === "Judgment" || p.id === "Signature" && u.sig === "Bladeless Cut" || (p.holy && u.tpl === "angel") || !!(gat && gat.pierce === "all"), gen: gat }).map(function (c) {
          return '<button type="button" class="kp-btn kp-mopt kp-main" data-wgo="' + c.v + '"><span>' + esc(c.label) + "</span><small>" + esc(c.text) + "</small></button>";
        }).join("") + '<button type="button" class="kp-btn kp-mopt" data-cancel="1"><span>Back</span><small>Keep your Flame and pick something else</small></button></div></div>';
      return out;
    }
    if (a.will && u.will) out += '<label class="kp-chk"><input type="checkbox" data-opt="spendWill" ' + (p.spendWill ? "checked" : "") + "> Spend Will die (" + (a.wtext || "+" + u.will + (a.gen && gatk(u, a.gname).term ? " damage" : " Edge")) + ")</label>";
    if (u.tpl === "angel" && !u.once.holy && (p.id === "Strike" || p.id === "Judgment")) out += '<label class="kp-chk"><input type="checkbox" data-opt="holy" ' + (p.holy ? "checked" : "") + "> Holy Fire (once a fight: ignore Armor)</label>";
    if (a.picker === "ally" || a.picker === "downed" || a.picker === "kindle" || a.picker === "gally") {
      var list = a.picker === "downed" ? heroes().filter(function (x) { return x.down && band(x, u) === 0; })
        : a.picker === "gally" ? sideOf("pc").filter(function (x) { return (x !== u || (typeof a.gme === "function" ? a.gme(u) : a.gme)) && !x.crew && (a.gname === "Lend the Skin" ? canWear(u, lendReach(u)).indexOf(x) >= 0 : band(x, u) <= a.gr); })
        : a.picker === "ally" ? sideOf("pc").filter(function (x) { return x !== u && !x.crew && band(x, u) <= 1; })
          : sideOf("pc").filter(function (x) { return !x.crew && band(x, u) <= 2; });
      if (!p.ally || !list.some(function (x) { return x.id === p.ally; })) p.ally = list[0] ? list[0].id : null;
      out += '<div class="kp-row">' + list.map(function (x) { return '<button type="button" class="kp-btn' + (p.ally === x.id ? " kp-on" : "") + '" data-ally="' + x.id + '">' + esc(x.name) + (x === u ? " (self)" : "") + "</button>"; }).join("") + "</div>";
    }
    if (a.picker === "kindle") {
      var self = p.ally === u.id;
      // only an Iron Monk can give their own breath back to themselves
      var modes = [["vigor", self ? "Gain vigor (2 per Flame)" : "Give vigor (2 per Flame)"], ["clear", "Clear a status (2)"]];
      if (!self) modes.unshift(["flame", "Give Flame"]); else if (u.disc !== "Iron Monk") modes.shift();
      if (!modes.some(function (m) { return m[0] === p.mode; })) p.mode = modes[0][0];
      out += '<div class="kp-row">' + modes.map(function (m) { return '<button type="button" class="kp-btn' + (p.mode === m[0] ? " kp-on" : "") + '" data-mode="' + m[0] + '">' + esc(m[1]) + "</button>"; }).join("") + "</div>";
      if (p.mode !== "clear") { p.n = clamp(p.n || 1, 1, u.F); out += '<div class="kp-wager"><button type="button" class="kp-btn" data-n="-1">−</button><b>' + p.n + '</b> Flame<button type="button" class="kp-btn" data-n="1">+</button></div>'; }
    }
    if (a.picker === "example") {
      if (!p.mode) p.mode = "flame";
      out += '<div class="kp-row"><button type="button" class="kp-btn' + (p.mode === "flame" ? " kp-on" : "") + '" data-mode="flame">+3 Flame</button><button type="button" class="kp-btn' + (p.mode === "auto" ? " kp-on" : "") + '" data-mode="auto">Next gambit hits</button></div>';
    }
    if (a.picker === "dir") {
      var nb = links(u.pos).filter(function (z) { return !diffNeed(u, { c: z, r: 0 }, "sprint"); });
      if (!p.dir || nb.indexOf(p.dir.to) < 0) p.dir = nb.length ? { to: nb[0] } : null;
      out += '<p class="kp-hint">Where to? Tap a lit zone or drag ' + esc(u.name) + ' onto one.</p><div class="kp-row">' + nb.map(function (z) { return '<button type="button" class="kp-btn' + (p.dir && p.dir.to === z ? " kp-on" : "") + '" data-dir="' + z + '">' + esc(ZS()[z].name) + (feat(z, 0, "hazard", u) ? " ⚠" : "") + "</button>"; }).join("") + "</div>";
    }
    if (a.picker === "gzone") {
      var gx = a.gzone, zl = gzones(u, a, t, p);
      if (p.dest === undefined || zl.indexOf(p.dest) < 0) p.dest = gx.x === "self" ? (t && zl.indexOf(t.pos) >= 0 ? t.pos : zl[0]) : gx.x === "ward" ? (t && zl.indexOf(t.pos) >= 0 ? t.pos : u.pos) : gx.x === "terrain" ? zl[0] : trapZone(u, gx, null);
      out += '<p class="kp-hint">Where? Tap a lit zone, or pick one below.</p><div class="kp-row">' +
        zl.map(function (z) { return '<button type="button" class="kp-btn kp-sm' + (p.dest === z ? " kp-on" : "") + '" data-dest="' + z + '">' + esc(ZS()[z].name) + "</button>"; }).join("") + "</div>";
      if (gx.x === "terrain") {
        var pls = groundPlans(u, gx, null, t).filter(function (q) { return q.z === p.dest; });
        if (p.mode === undefined || +p.mode >= pls.length) p.mode = "0";
        if (pls.length > 1) out += '<div class="kp-row">' + pls.map(function (q, i) { return '<button type="button" class="kp-btn kp-sm' + (String(p.mode) === String(i) ? " kp-on" : "") + '" data-mode="' + i + '">' + esc(q.label) + "</button>"; }).join("") + "</div>";
      }
    }
    if (a.picker === "teleport") {
      p.n = clamp(p.n || Math.min(2, u.will), 1, Math.max(1, Math.min(2, u.will)));
      var tz = ZS().filter(function (z) { return z.i !== u.pos && dist(u.pos, z.i) <= p.n; }).map(function (z) { return z.i; });
      if (p.dest === undefined || tz.indexOf(p.dest) < 0) p.dest = tz[0];
      out += '<p class="kp-hint">Teleport up to ' + p.n + " band" + (p.n > 1 ? "s" : "") + " (Will " + u.will + ")" + (u.will >= 2 ? ' <button type="button" class="kp-btn kp-sm" data-n="' + (p.n === 1 ? 1 : -1) + '">' + (p.n === 1 ? "2 bands" : "1 band") + "</button>" : "") + '</p><div class="kp-row">' +
        tz.map(function (z) { return '<button type="button" class="kp-btn kp-sm' + (p.dest === z ? " kp-on" : "") + '" data-dest="' + z + '">' + esc(ZS()[z].name) + (feat(z, 0, "hazard", u) ? " ⚠" : "") + "</button>"; }).join("") + "</div>";
    }
    out += '<div class="kp-row"><button type="button" class="kp-btn kp-main" data-go="1">Do it</button><button type="button" class="kp-btn" data-cancel="1">Back</button></div></div>';
    return out;
  }

  // an icon for each kind of log line, so the log reads at a glance
  function logIcon(l) {
    var t = l.html.replace(/<[^>]+>/g, "");
    if (l.cls === "round") return "⏱";
    if (l.cls === "scene") return "🔥";
    if (l.cls === "sig") return "🌟";
    if (l.cls === "hand") return "📜";
    if (/defeated|wiped out|is scattered/.test(t)) return "💀";
    if (/takes no damage/.test(t)) return "🛡";
    if (l.cls === "dmg") return "🩸";
    if (/clash/i.test(t)) return "⚔";
    if (/ Strikes | uses .*wagering|Strike/.test(t) && /vs Defense/.test(t)) return /miss/.test(t) ? "💨" : "🗡";
    if (/Press/.test(t) && /vs Defense/.test(t)) return /miss/.test(t) ? "💨" : "✊";
    if (/vs Defense/.test(t)) return /miss/.test(t) ? "💨" : "🎲";
    if (/Flame/.test(t) && /gain|\+\d+ Flame/.test(t)) return "🔥";
    if (/Exposed|Prone|Dazed|Immobile|Stunned|Weakened|Blinded|Poisoned|Sealed|Vulnerable|held|Hatred|Concealed/.test(t)) return "✨";
    if (/moves|sprints|charges|steps|blinks|pushed|knocked/.test(t)) return "👣";
    if (/'s turn\.?$/.test(t)) return "▸";
    if (l.cls === "pc") return "◆";
    if (l.cls === "foe") return "◇";
    return "·";
  }
  function mathHtml(m) { return '<div class="kp-tiph"><b>How it adds up</b></div>' + m.map(function (x, i) { return '<p class="' + (i === 0 ? "kp-mh" : /^=/.test(x) ? "kp-mt" : /^(Hit|Missed)/.test(x) ? "kp-mr" : "") + '">' + esc(x) + "</p>"; }).join(""); }
  function logHtml() {
    var base = Math.max(0, G.log.length - 120);
    var items = G.log.slice(-120).map(function (l, i) { return '<li class="kp-l-' + l.cls + (l.m && !veiled(l) ? " kp-hasm" : "") + '"' + (l.m && !veiled(l) ? ' data-li="' + (base + i) + '" tabindex="0"' : "") + '><span class="kp-li" aria-hidden="true">' + logIcon(l) + "</span><span>" + logText(l) + "</span></li>"; }).join("");
    return '<div class="kp-log' + (UI.logOpen ? "" : " kp-closed") + '"><div class="kp-logh"><b>Combat log</b><button type="button" class="kp-btn kp-sm" data-cmd="log">' + (UI.logOpen ? "Hide" : "Show") + "</button></div><ol>" + items + "</ol></div>";
  }

  function foeCard(t) {
    if (!t) return "";
    var f = t.def;
    if (t.side === "pc") {
      var h = HEROES[t.key];
      if (!h) return '<div class="kp-card"><b>' + esc(t.name) + "</b><p>" + esc(FOES.thugs.moves) + "</p></div>";
      return '<div class="kp-card"><b>' + esc(t.name) + "</b>, " + esc(h.title) + " (" + esc(h.disc) + ", " + esc(h.path) + " Path)<p>Defense " + defense(t) + ", Guard " + t.guard + ", Edge " + t.edge + ", Armor " + armorOf(t) + ". " + esc(h.gear) + "</p><p>Halo 3+: " + esc(h.halo3) + " Halo 6: " + esc(h.sig) + ": " + esc(SIGTEXT[h.sig]) + "</p></div>";
    }
    if (hid(t)) return '<div class="kp-card"><b>' + esc(t.name) + "</b><p>" + hidLine(t) + ".</p>" + shownHtml(t) + "</div>";
    return '<div class="kp-card"><b>' + esc(t.name) + "</b> <span class=\"kp-hint\">Tier " + t.T + " " + esc(t.kind) + ", " + esc(t.role) + "</span><p>Defense " + t.Def + ", Guard " + t.guard + ", Edge " + t.edge + ", Armor " + t.armor +
      (t.kind === "mob" ? ", threshold " + t.thr + ", " + t.bodies + "/" + t.startBodies + " bodies" : ", HP " + Math.max(0, t.HP) + "/" + t.maxHP) + ", Flame " + t.F + ", +" + t.hit + " to hit.</p>" + attacksLine(t) + "<p>" + esc(f.moves) + "</p></div>";
  }

  function convRow(k) {
    var h = HEROES[k];
    if (!h.conv) return h.custom ? '<p class="kp-hint">No Conviction yet: write a Major Conviction in the creator to earn +1 Flame in fights.</p>' : "";
    if (!h.custom) return '<p class="kp-hint">Conviction: <i>' + esc(h.conv) + "</i> (+1 Flame once a round when " + esc(h.convWhen) + ")</p>";
    var on = convOnOf(k);
    return '<p class="kp-hint kp-conv">Conviction: <i>' + esc(h.conv) + '</i>. +1 Flame once a round when <select data-convon="' + esc(k) + '" aria-label="When ' + esc(h.name) + "'s Conviction gives Flame\">" +
      Object.keys(CONV_TRIGGERS).map(function (t) { return '<option value="' + t + '"' + (t === on ? " selected" : "") + ">" + esc(CONV_TRIGGERS[t]) + "</option>"; }).join("") + "</select></p>";
  }

  function setupHtml() {
    var s = UI.setup, camp = CAMP.run();
    registerRoster();
    var heroRow = function (k) {
      var h = HEROES[k], v = s.party[k] || "off";
      var wd = woundsOf(k), sc = scarOf(k);
      return '<div class="kp-hero"><div><b>' + esc(h.name) + "</b>, " + esc(h.title) + (h.base ? ' <span class="kp-pill">Tier ' + ROMAN[h.T] + "</span>" : "") + (h.custom ? ' <span class="kp-pill">Tier ' + ROMAN[h.T] + '</span> <button type="button" class="kp-btn kp-sm kp-forget" data-forget="' + esc(k) + '" title="Remove from this list (the creator keeps the build)">Remove</button>' : "") + (wd ? ' <span class="kp-wound">' + (wd >= 4 ? "4 Wounds: out of the story" : wd + " Wound" + (wd > 1 ? "s" : "") + ", max HP " + (h.HP - wd * Math.floor(h.HP / 4)) + "/" + h.HP) + "</span>" : "") +
        (sc ? ' <span class="kp-pill kp-scar" title="Once a session; Scars clear at story milestones">Scar: ' + esc(sc) + "</span>" : "") +
        (haloCarried(k) > h.halo ? ' <span class="kp-pill kp-halocarry" title="Halo cools by 2 after a fight; a long rest puts it out">✦ Halo ' + haloCarried(k) + " still lit</span>" : "") +
        (debtOf(k) ? ' <span class="kp-pill" title="Debt stays between fights. At the limit every roll takes a curse.">Debt ' + debtOf(k) + " of " + (debtBase(h) + (h.abil.indexOf("Good Credit") >= 0 ? 2 : 0)) + '</span> <button type="button" class="kp-btn kp-sm" data-paydebt="' + esc(k) + '" title="A service, a treasure, a Conviction betrayed or a Scar pays off 1 Debt">Pay 1</button>' : "") +
        '<p class="kp-hint">' + esc(h.disc) + " · " + esc(h.path) + " Path · " + esc(h.gear) + "</p>" + (v !== "off" ? "<p>" + BAG.pill(k) + "</p>" : "") + (h.buys ? '<p class="kp-hint">Since Tier I: ' + esc(h.buys) + "</p>" : "") + convRow(k) + "</div>" +
        '<div class="kp-seg">' + [["off", "Out"], ["me", NET.host && v === "me" && NET.seat(k) !== NET.me ? NET.name(NET.seat(k)) : "You"], ["ai", "AI"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + (v === o[0] ? " kp-on" : "") + '" data-party="' + k + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>"; }).join("") + "</div></div>";
    };
    var qsT = clamp(+s.qsTier || 1, 1, 3);
    var heroRows = templateKeys().filter(function (k) { return (HEROES[k].T || 1) === qsT; }).map(heroRow).join("");
    var otherT = templateKeys().filter(function (k) { return (HEROES[k].T || 1) !== qsT && s.party[k] && s.party[k] !== "off"; }).map(function (k) { return HEROES[k].name + " (Tier " + ROMAN[HEROES[k].T || 1] + ")"; });
    var mine = Object.keys(HEROES).filter(isCustom).sort(function (a, b) { return (HEROES[b].saved || 0) - (HEROES[a].saved || 0); });
    var creatorHref = CREATOR;
    var n = Object.keys(s.party).filter(function (k) { return s.party[k] && s.party[k] !== "off" && HEROES[k]; }).length;
    var solo = s.mode === "solo", built = s.enc === "fb";
    var encRows = ENCOUNTERS.map(function (e) {
      var foes = e.foes.filter(function (f) { return f[1] <= Math.max(1, n); }).map(function (f) { return FOES[f[0]].name; });
      return '<button type="button" class="kp-enc' + (s.enc === e.id ? " kp-on" : "") + '" data-enc="' + e.id + '"><b>' + esc(e.name) + "</b> <span class=\"kp-pill\">" + esc(e.level) + "</span><span>" + esc(e.text) + '</span><span class="kp-hint">' + esc(foes.join(", ")) + "</span>" + (e.field ? '<span class="kp-hint">Scene: ' + esc(e.field.map(function (f) { return f.name + " (" + featLabel(f) + ")"; }).filter(function (x, i, arr) { return arr.indexOf(x) === i; }).join(", ")) + "</span>" : "") + "</button>";
    }).join("");
    var sv = savedFight(), svEnc = sv && (sv.built || findEnc(sv.enc));
    var anyWounds = Object.keys(HEROES).some(function (k) { return woundsOf(k); });
    var burned = camp ? [] : Object.keys(s.soul || {}).filter(function (k) { return HEROES[k] && s.soul[k] > 0; });
    var anyHalo = Object.keys(HEROES).some(function (k) { return haloCarried(k) > HEROES[k].halo; });
    var anyScar = Object.keys(HEROES).some(scarOf);
    var anySeen = !camp && Object.keys(HEROES).some(kiSeen), anyTwice = !camp && Object.keys(HEROES).some(function (k) { return kiSeen("terms:" + k); }), anyFall = !camp && Object.keys(HEROES).some(function (k) { return kiSeen("fall:" + k); });
    var oaths = Object.keys(s.oath || {}).filter(function (k) { return HEROES[k] && (!camp || s.oath[k] === "out"); });
    if (camp) anyWounds = anyHalo = anyScar = false; // rests and new sessions come in the story
    if (camp && !(sv && sv.camp && sv.camp.id === camp.id)) svEnc = null;
    return '<div class="kp-setup">' +
      (GAME.title || camp ? "" : '<p><button type="button" class="kp-btn kp-sm" data-camp="list">Campaigns</button> <span class="kp-hint">Play a story in scenes, or build one.</span></p>') +
      (camp ? '<p class="kp-hint">This party is for <b>' + esc(camp.name || "your campaign") + "</b>. It keeps its Wounds, Halo, Scars and Debt to itself.</p>" : "") +
      (svEnc ? '<div class="kp-resume"><b>A fight in progress:</b> ' + esc(svEnc.name) + ", round " + sv.round + '. <button type="button" class="kp-btn kp-main kp-sm" data-cmd="resume">Resume it</button> <button type="button" class="kp-btn kp-sm" data-cmd="discard">Discard</button></div>' : "") +
      '<h3>1. Your party</h3><div class="kp-row kp-mode"><span>Play</span>' + [["party", "A party (up to four)"], ["solo", "Solo (one hero)"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + ((solo ? "solo" : "party") === o[0] ? " kp-on" : "") + '" data-playmode="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div>" +
      (solo ? '<p class="kp-hint">Pick one hero. Fighting alone, they are a <b>Lone Hero</b>: ' + Math.round((SOLO.hp - 1) * 100) + "% more HP and +" + SOLO.flame + " starting Flame. The foes are the one-hero version of each fight without their full-party bonus HP, and an elite acts once a round instead of twice." :
        '<p class="kp-hint">Pick up to four heroes: the quick-start heroes at Tier I, II or III, or your own. Play them yourself, or let the computer play some of them. With just one hero you get the solo rules.') +
      (anyHalo ? ' Halo still burning from the last fight carries into the next one (it cools by 2 after each fight).' + (anyWounds ? "" : ' <button type="button" class="kp-btn kp-sm" data-cmd="rest">Long rest</button> puts it out.') : "") +
      (anyWounds ? ' Heroes still have Wounds from earlier fights. <button type="button" class="kp-btn kp-sm" data-cmd="rest">Long rest</button> clears one each, <button type="button" class="kp-btn kp-sm" data-cmd="downtime">Downtime</button> clears them all, and both put out Halo.' : "") +
      (oaths.length ? " " + oaths.map(function (k) { return esc(HEROES[k].name) + (s.oath[k] === "broken" ? " broke the doctors' oath and can't heal until a long rest." : ' renounced the doctors\' oath. <button type="button" class="kp-btn kp-sm" data-oath="' + esc(k) + '">Take that back</button>'); }).join(" ") +
        (!anyWounds && !anyHalo && oaths.some(function (k) { return s.oath[k] === "broken"; }) ? ' <button type="button" class="kp-btn kp-sm" data-cmd="rest">Long rest</button>' : "") : "") +
      (burned.length ? " " + burned.map(function (k) { return esc(HEROES[k].name) + " has burned away " + s.soul[k] + " max HP, and a long rest brings back " + (HEROES[k].T || 1) + "."; }).join(" ") + (anyWounds || anyHalo ? "" : ' <button type="button" class="kp-btn kp-sm" data-cmd="rest">Long rest</button>') + (anyWounds ? "" : ' <button type="button" class="kp-btn kp-sm" data-cmd="downtime">Downtime</button> brings back all of it.') : "") +
      (anySeen ? " Ki Rata has been seen this session, so it won't give the GM Doom again until the next one." : "") +
      (anyTwice ? " On My Terms has been used this session." : "") + (anyFall ? " Nowhere Left to Fall has been used this session." : "") +
      (anyScar || anySeen || anyTwice || anyFall ? (anyScar ? " A hero who took a Scar can't take another this session." : "") + ' <button type="button" class="kp-btn kp-sm" data-cmd="newsession">New session</button>' : "") + "</p>" +
      (n ? '<p class="kp-row">' + BAG.awardBtn() + ' <span class="kp-hint">For the game master. What a hero carries is in their bag.</span></p>' : "") +
      '<h4>Your characters</h4>' + (mine.length ? '<p class="kp-hint">Builds from the <a href="' + esc(creatorHref) + '">character creator</a> on this device, at their own Tier. Their numbers, Form, Discipline abilities and loadout come across; abilities play mode doesn\'t know yet are marked on their stat card, and a Strike Signature plays as a Signature Strike.</p><div class="kp-heroes">' + mine.map(heroRow).join("") + "</div>"
        : '<p class="kp-hint">None yet. Name a character in the <a href="' + esc(creatorHref) + '">character creator</a> and it shows up here, at its own Tier, ready to fight.</p>') +
      '<h4>Quick-start heroes</h4><div class="kp-row kp-mode"><span>Tier</span>' + [1, 2, 3].map(function (t) { return '<button type="button" class="kp-btn kp-sm' + (qsT === t ? " kp-on" : "") + '" data-qstier="' + t + '">' + ROMAN[t] + "</button>"; }).join("") + "</div>" +
      '<p class="kp-hint">' + (qsT === 1 ? "The creator's six quick-start templates." : "The same six heroes grown to Tier " + ROMAN[qsT] + " in the creator: the Tier's numbers and Discipline rung, an Attribute dot a Tier and a few tree nodes.") + (otherT.length ? " Also in the party: " + esc(otherT.join(", ")) + "." : "") + "</p>" +
      '<div class="kp-heroes">' + heroRows + "</div>" +
      (camp ? CAMP.setupHtml() : '<h3>2. The fight</h3><div class="kp-row kp-mode"><span>Fight</span><button type="button" class="kp-btn kp-sm' + (built ? "" : " kp-on") + '" data-enc="' + esc(s.lastEnc || "bridge") + '">From the compendium</button><button type="button" class="kp-btn kp-sm' + (built ? " kp-on" : "") + '" data-enc="fb">Build your own</button></div>' +
      (built ? FIGHTS.setupHtml() : '<p class="kp-hint">Encounters from the compendium, scaled to your party.</p>' +
      '<div class="kp-row kp-mode"><span>Fight Tier</span><button type="button" class="kp-btn kp-sm' + (!+s.tier ? " kp-on" : "") + '" data-tierset="0">Party\'s (' + ROMAN[fightTier()] + ")</button>" + [1, 2, 3, 4, 5].map(function (t) { return '<button type="button" class="kp-btn kp-sm' + (+s.tier === t ? " kp-on" : "") + '" data-tierset="' + t + '">' + ROMAN[t] + "</button>"; }).join("") + "</div>" +
      (fightTier() > 1 ? '<p class="kp-hint">At Tier ' + ROMAN[fightTier()] + " every foe in a fight written for a lower Tier is rebuilt up to it with the foe-building rules: +1 Guard, Edge, starting Flame and mob threshold a Tier, +3 HP a Tier, and the full-party bonuses at its new Tier.</p>" : "") +
      '<div class="kp-encs">' + encRows + "</div>" + MAPS.setupRow())) +
      (NET.foesHtml && (!camp || CAMP.tag()) ? '<div class="kp-row kp-mode kp-foesby"><span>Who runs the foes</span>' + NET.foesHtml() + "</div>" + (s.gm ? '<p class="kp-hint">' + (s.gm === NET.HOST ? "You move the foes, pick their attacks" : esc(NET.name(s.gm)) + " moves the foes, picks their attacks") + ", and " + (s.gm === NET.HOST ? "are" : "is") + " asked before a foe interrupts. The computer can finish any foe's turn.</p>" : "") : "") +
      '' + (NET.setupHtml ? NET.setupHtml() : "") + '<h3>3. Options</h3><label class="kp-chk"><input type="checkbox" data-ask ' + (s.ask ? "checked" : "") + "> Ask me before my heroes react (clash, Plant the Staff, Fold Away…)</label>" +
      (Object.keys(s.party || {}).some(function (k) { return s.party[k] && s.party[k] !== "off" && HEROES[k] && HEROES[k].disc === "The Boss"; })
        ? '<label class="kp-chk"><input type="checkbox" data-cmdcrew ' + (s.cmdCrew ? "checked" : "") + "> Command the Boss's crew: move it and pick its attack yourself (untick and it acts on its own after the Boss)</label>" : "") +
      '<label class="kp-chk"><input type="checkbox" data-confirm ' + (s.confirm !== false ? "checked" : "") + "> Show what an action does before using it (untick to act on the first tap)</label>" +
      '<label class="kp-chk"><input type="checkbox" data-hidefoes ' + (s.hideFoes ? "checked" : "") + "> Hide the foes' stats: players see only Flame, Guard and whether a foe is bloodied, and each of its moves once it has used it" + (NET.on ? ". Whoever runs the foes still sees everything" : "") + "</label>" +
      '<div class="kp-row"><span>Speed</span>' + [[0.5, "Slow"], [1, "Normal"], [3, "Fast"], [0, "Instant"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + (s.speed === o[0] ? " kp-on" : "") + '" data-speedset="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div>" +
      '<div class="kp-row">' + (camp ? CAMP.goHtml() : '<button type="button" class="kp-btn kp-main" data-cmd="start"' + (n && (!built || FIGHTS.ready()) ? "" : " disabled") + ">Start the fight</button>") + "</div>" +
      '<p class="kp-hint">Your characters, maps, fights and campaigns are saved only in this browser. <a href="' + (APP ? "backup/" : "../../app/backup/") + '">Back them up or load a backup</a>.</p></div>';
  }

  // a push choice's hazard and map label
  function pushHz(c) {
    var t = byId(UI.pushPick.t), hz = t && feat(c, 0, "hazard", t);
    return { hz: hz, tag: hz ? (UI.pushPick.go ? "go" : "push") + " here ⚠ " + Math.max(2, hz.dmg || 2) + " dmg" : UI.pushPick.go ? "go here" : "push here" };
  }
  // picking where a push sends its target: the map stays live, so this is
  // a bar rather than a dialog; tap a gold hex or a button
  function pushBarHtml() {
    var p = myPush(); if (!p) return NET.on ? NET.waitHtml() : "";
    var t = byId(p.t);
    return '<div class="kp-pushbar" role="group" aria-label="' + esc(p.title) + '"><b>' + esc(p.title) + "</b><span>Tap a gold hex or a name:</span>" +
      p.opts.map(function (c) { var h = pushHz(c); return '<button type="button" class="kp-btn kp-sm' + (h.hz ? " kp-pushhz" : "") + '" data-pushto="' + c + '">' + esc(ZS()[c].name) + (h.hz ? " ⚠ " + Math.max(2, h.hz.dmg || 2) + " dmg" : "") + "</button>"; }).join("") +
      (p.optional ? '<button type="button" class="kp-btn kp-sm" data-pushto="none">' + (p.go ? "Let it go" : "Leave " + esc(t ? t.name : "it") + " where it is") + "</button>" : "") + "</div>";
  }
  function modalHtml() {
    var m = askedMe();
    if (!m && !UI.hand) { var cb = CAMP.callBox(); if (cb) return cb; }
    if (!m && UI.hand) { var hb = CAMP.handBox(); if (hb) return hb; }
    if (!m && UI.stances) { var sb = stanceBox(); if (sb) return sb; }
    if (!m) return UI.pushPick ? pushBarHtml() : BAG.html() || toolsHtml() || pushBarHtml();
    return '<div class="kp-modal" role="dialog" aria-modal="true"><div class="kp-mbox ' + (m.cls || "") + '"><h3>' + esc(m.title) + "</h3>" + (m.body ? "<p>" + m.body + "</p>" : "") + (NET.on ? NET.limitHtml(m) : "") + '<div class="kp-mopts">' +
      m.opts.map(function (o, i) { return !optMine(o) ? "" : '<button type="button" class="kp-btn kp-mopt' + (o.v === null || o.v === 0 || o.dim ? "" : " kp-main") + (o.dim ? " kp-mlose" : "") + '"' + (o.off ? " disabled" : "") + ' data-mopt="' + i + '"><span>' + esc(o.label) + "</span>" + (o.text ? "<small>" + esc(o.text) + "</small>" : "") + "</button>"; }).join("") + "</div></div></div>";
  }

  var zoom = { k: 1 }, pinch = null;
  function render() {
    if (TUT.before) TUT.before();
    if (UI.screen === "together") { NET.draw(); BAG.over(); return; }
    if (NET.host) NET.changed();
    if (UI.screen === "maps") { MAPS.draw(); return; }
    if (UI.screen === "monsters") { MONS.draw(); if (GAME.after) GAME.after(); return; }
    if (UI.screen === "campaigns") { CAMP.draw(); if (GAME.after) GAME.after(); return; }
    if (UI.screen === "title") { GAME.title(); return; }
    if (!G || UI.screen === "setup") {
      var sc0 = root.querySelector(".kpa-scroll"), top0 = sc0 && root.querySelector(".kpa-setup") ? sc0.scrollTop : 0;
      root.innerHTML = '<div class="kp' + (APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(APP_HOME) + '">‹ KSBD</a><b>' + (CAMP.run() ? "Campaign" : "Play a fight") + '</b></header><div class="kpa-scroll">' + setupHtml() + "</div>" : '">' + setupHtml()) + "</div>";
      BAG.over();
      if (top0) root.querySelector(".kpa-scroll").scrollTop = top0;
      if (TUT.after) TUT.after();
      if (GAME.after) GAME.after();
      return;
    }
    var toolBox = root.querySelector(".kp-tools .kp-mbox"), toolTop = toolBox ? toolBox.scrollTop : 0;
    var sel = byId(UI.sel);
    var keepLog = root.querySelector(".kp-log ol");
    var logScroll = keepLog ? keepLog.scrollTop : null;
    var atBottom = keepLog ? keepLog.scrollTop + keepLog.clientHeight >= keepLog.scrollHeight - 8 : true;
    var before = {};
    if (UI.setup.speed) before = tokSpots();
    var mapScroll = mapView(), keepTop = mapScroll ? mapScroll.scrollTop : 0, keepLeft = mapScroll ? mapScroll.scrollLeft : 0;
    if (APP) { lastWide = wideApp(); root.innerHTML = appHtml(); }
    else root.innerHTML = '<div class="kp">' +
      '<div class="kp-top"><b>' + esc(G.enc.name) + '</b><span class="kp-pill">Round ' + G.round + "</span>" +
      (G.turn && G.turn.u ? '<span class="kp-pill kp-turnp">' + esc(G.turn.u.name) + "</span>" : "") +
      '<span class="kp-sp"></span>' + soundBtn() + (toolsFor() ? '<button type="button" class="kp-btn kp-sm" data-tool="open">Game master</button>' : "") + ((G.camp || NET.guest) && CAMP.hands().length ? '<button type="button" class="kp-btn kp-sm" data-camp="hands">Handouts</button>' : "") + '<button type="button" class="kp-btn kp-sm" data-cmd="setup">' + (NET.guest ? "Leave" : "New fight") + '</button></div>' +
      (NET.on ? NET.barHtml() : "") + orderHtml() + boardHtml() +
      '<div class="kp-cols2"><div>' + panelHtml() + foeCard(sel) + "</div>" + logHtml() + "</div>" +
      modalHtml() + "</div>";
    hearPinch();
    if (TUT.after) TUT.after();
    if (GAME.after) GAME.after();
    var ol = root.querySelector(".kp-log ol");
    if (ol) ol.scrollTop = atBottom ? ol.scrollHeight : logScroll;
    toolBox = root.querySelector(".kp-tools .kp-mbox"); if (toolBox) toolBox.scrollTop = toolTop;
    if (zoom.enc !== G.enc.id) { zoom.enc = G.enc.id; zoom.k = 1; }
    sizeZoom();
    fitZones();
    numberTiles(); hideTip();
    var mp = mapView();
    if (mp) { mp.scrollTop = keepTop; mp.scrollLeft = keepLeft; }
    if (fxQueue.length) flushFx();
    if (APP || zoom.k > 1) {
      if (mp && !pinch) {
        var actId = G.turn && G.turn.u ? G.turn.u.id : null;
        if (actId && actId !== UI.followed) {
          UI.followed = actId;
          var tk = mp.querySelector('.kp-tok[data-unit="' + actId + '"]');
          if (tk) { var mr = mp.getBoundingClientRect(), tr = tk.getBoundingClientRect(); if (tr.top < mr.top + 20 || tr.bottom > mr.bottom - 60) mp.scrollTop += tr.top - mr.top - mr.height / 3; if (zoom.k > 1 && (tr.left < mr.left + 10 || tr.right > mr.right - 10)) mp.scrollLeft += (tr.left + tr.right) / 2 - (mr.left + mr.right) / 2; }
        }
      }
    }
    pendingArea();
    animateTokens(before);
    placePop();
  }
  // Keep every token inside its zone on the drawn map: a crowded zone first
  // drops the small print under its tokens, then uses smaller tokens, then
  // shrinks the whole group until it fits below the zone's name.
  function fitZones() {
    root.querySelectorAll(".kp-dmap .kp-dz").forEach(function (dz) {
      var box = dz.querySelector(".kp-dzt");
      if (!box) return;
      dz.classList.remove("kp-fit1", "kp-fit2");
      box.style.transform = "";
      if (!box.children.length) return;
      function over() {
        var b = box.getBoundingClientRect(), l = Infinity, t = Infinity, r = -Infinity, btm = -Infinity;
        Array.prototype.forEach.call(box.children, function (k) { var q = k.getBoundingClientRect(); l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); btm = Math.max(btm, q.bottom); });
        return { s: Math.min(1, b.width / Math.max(1, r - l), b.height / Math.max(1, btm - t)), b: b };
      }
      var o = over();
      if (o.s >= 0.99) return;
      dz.classList.add("kp-fit1"); o = over();
      if (o.s >= 0.99) return;
      dz.classList.add("kp-fit2"); o = over();
      if (o.s < 0.99) box.style.transform = "scale(" + Math.max(0.35, o.s * 0.97).toFixed(3) + ")";
    });
  }
  var fitTimer = null;
  window.addEventListener("resize", function () { clearTimeout(fitTimer); fitTimer = setTimeout(function () { if (G && UI.screen !== "setup") { sizeZoom(); fitZones(); } }, 80); });

  // ------------------------------------------------------------ zooming the board
  // Pinch the board to make it bigger, up to three times, and drag to look
  // around it. Only the board scales: the browser's own pinch is off over it
  // (touch-action in play.css), so the bars and action tiles stay as they are.
  // The app scrolls the board in .kpa-map; the rules page in .kp-mapwrap.
  function mapView() { return root.querySelector(APP ? ".kpa-map" : ".kp-mapwrap"); }
  // measure the board at its normal size, then put the zoom back on
  function sizeZoom() {
    var v = mapView(), z = v && v.querySelector(".kp-mapz");
    if (!z) return;
    var x = v.scrollLeft, y = v.scrollTop;
    v.classList.remove("kp-zoomed"); z.removeAttribute("style"); if (!APP) v.style.height = "";
    v.scrollLeft = v.scrollTop = 0;
    var b = z.firstChild, br = b.getBoundingClientRect(), vr = v.getBoundingClientRect(), cs = getComputedStyle(v);
    zoom.w = br.width; zoom.h = br.height; zoom.vh = v.offsetHeight;
    zoom.x = br.left - vr.left - parseFloat(cs.paddingLeft); zoom.y = br.top - vr.top - parseFloat(cs.paddingTop);
    setZoom(zoom.k);
    v.scrollLeft = x; v.scrollTop = y;
  }
  function setZoom(k) {
    zoom.k = k;
    var v = mapView(), z = v && v.querySelector(".kp-mapz");
    if (!z) return;
    var on = k > 1, fit = root.querySelector(".kp-zoomfit");
    v.classList.toggle("kp-zoomed", on);
    // a second finger must not scroll the board while the pinch is moving it
    v.style.overflow = pinch ? "hidden" : "";
    if (!APP) v.style.height = on ? zoom.vh + "px" : "";
    if (on) {
      z.style.width = zoom.w + "px"; z.style.height = zoom.h + "px";
      z.style.transform = "scale(" + k + ")";
      // keep it centred until it outgrows the space, and leave room to scroll to its end
      z.style.margin = Math.max(0, zoom.y - zoom.h * (k - 1) / 2) + "px 0 " + zoom.h * (k - 1) + "px " + Math.max(0, zoom.x - zoom.w * (k - 1) / 2) + "px";
    } else z.removeAttribute("style");
    if (on && !fit) {
      fit = document.createElement("button");
      fit.type = "button"; fit.className = "kp-btn kp-sm kp-zoomfit"; fit.dataset.zoomfit = "1"; fit.textContent = "Whole map";
      v.parentNode.insertBefore(fit, v.nextSibling);
      fit.style.top = v.offsetTop + 8 + "px"; fit.style.left = v.offsetLeft + v.offsetWidth - fit.offsetWidth - 8 + "px";
    } else if (!on && fit) fit.remove();
  }
  function fingers(ev) {
    var on = Array.prototype.filter.call(ev.touches, function (t) { return t.target.closest && t.target.closest(APP ? ".kpa-map" : ".kp-mapwrap"); });
    if (on.length !== 2 || ev.touches.length !== 2) return null;
    var a = on[0], b = on[1];
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
  }
  function pinchStart(ev) {
    var f = fingers(ev), v = mapView(), z = v && v.querySelector(".kp-mapz");
    if (!f || !z || !G || UI.screen !== "play") return;
    ev.preventDefault();
    clearTimeout(pressTimer); endDrag(null, true);
    var r = z.firstChild.getBoundingClientRect();
    // the spot on the board between the fingers stays between them
    pinch = { d: f.d, k: zoom.k, x: (f.x - r.left) / zoom.k, y: (f.y - r.top) / zoom.k };
    setZoom(zoom.k);
  }
  function pinchMove(ev) {
    var f = pinch && fingers(ev), v = mapView();
    if (!f || !v) return;
    if (ev.cancelable) ev.preventDefault();
    setZoom(clamp(pinch.k * f.d / pinch.d, 1, 3));
    var r = v.querySelector(".kp-board").getBoundingClientRect();
    v.scrollLeft += r.left + pinch.x * zoom.k - f.x; v.scrollTop += r.top + pinch.y * zoom.k - f.y;
  }
  function pinchEnd(ev) {
    if (!pinch || fingers(ev)) return;
    pinch = null;
    setZoom(zoom.k < 1.06 ? 1 : zoom.k);
    if (UI.card) placePop();
  }
  // Each redraw replaces the board, but a finger's events keep going to the
  // one it first touched, so every .kp listens for itself rather than root.
  function hearPinch() {
    var v = root.firstChild;
    v.addEventListener("touchstart", pinchStart, { passive: false });
    v.addEventListener("touchmove", pinchMove, { passive: false });
    v.addEventListener("touchend", pinchEnd); v.addEventListener("touchcancel", pinchEnd);
  }
  // where each token is on the board, so scrolling the board isn't a move
  function tokSpots() {
    var out = {}, b = root.querySelector(".kp-board"), o = b && b.getBoundingClientRect();
    root.querySelectorAll(".kp-board .kp-tok[data-unit]").forEach(function (el) { var r = el.getBoundingClientRect(); out[el.dataset.unit] = { x: (r.left - o.left) / zoom.k, y: (r.top - o.top) / zoom.k }; });
    return out;
  }
  // slide tokens from where they were to where they are now; shake the ones just hit or shoved
  function animateTokens(before) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    UI.flashed = UI.flashed || {};
    var now = tokSpots();
    root.querySelectorAll(".kp-board .kp-tok[data-unit]").forEach(function (el) {
      var id = el.dataset.unit, u = byId(id), r0 = before[id];
      if (u && u.fx && UI.flashed[id] !== u.fx.at && Date.now() - u.fx.at < 1500) { UI.flashed[id] = u.fx.at; el.classList.add("kp-fx-" + u.fx.kind); }
      if (!r0 || reduce) return;
      var r1 = now[id], dx = r0.x - r1.x, dy = r0.y - r1.y;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      el.style.transition = "none";
      el.style.transform = "translate(" + dx + "px," + dy + "px)";
      el.getBoundingClientRect();
      el.style.transition = "transform " + Math.round(380 / Math.max(1, UI.setup.speed)) + "ms ease-out";
      el.style.transform = "";
    });
  }

  // ------------------------------------------------------------ map effects
  // Attack lines and floating numbers. They live in a layer outside the
  // board, so re-rendering the board doesn't cut them short.
  var fxLayer = document.createElement("div");
  fxLayer.className = "kp-fxl";
  document.body.appendChild(fxLayer);
  var fxQueue = [], fxFlushing = false;
  function fx(kind, o) {
    if (NET.host && G && !G.fast) NET.fx(kind, o);
    if (!G || !UI.setup.speed || G.fast || UI.screen === "setup") return;
    if (kind === "ko") o = Object.assign({ rect: tokRect(o.on) }, o);
    fxQueue.push(Object.assign({ kind: kind }, o));
    // draw on the next render, so tokens are where the event left them
    if (!fxFlushing) { fxFlushing = true; setTimeout(function () { if (fxQueue.length) render(); }, 0); }
  }
  function tokRect(id) {
    var el = root.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] .kp-av');
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r.width) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
  }
  function flushFx() {
    fxFlushing = false;
    var q = fxQueue; fxQueue = [];
    var dur = Math.round(1100 / Math.max(0.5, UI.setup.speed || 1));
    var stack = {}, sounds = {}, shake = false;
    // zoomed in, fighters can be off screen: keep their effects off the bars
    var vr = zoom.k > 1 && mapView() ? mapView().getBoundingClientRect() : null;
    fxLayer.style.clipPath = vr ? "inset(" + [vr.top, window.innerWidth - vr.right, window.innerHeight - vr.bottom, vr.left].map(function (n) { return Math.max(0, n) + "px"; }).join(" ") + ")" : "";
    q.forEach(function (e) {
      if (e.kind === "line") sounds[e.cls === "crit" ? "crit" : e.cls === "miss" ? "miss" : e.cls === "press" ? "press" : "hit"] = 1;
      if (e.kind === "float" && e.cls === "flame") sounds.flame = 1;
      if (e.kind === "float" && e.cls === "big") { sounds.big = 1; shake = true; }
      if (e.kind === "line" && e.cls === "crit") shake = true;
      if (e.kind === "line" && e.cls !== "miss") {
        var tk = root.querySelector('.kp-board .kp-tok[data-unit="' + e.to + '"]');
        if (tk) { tk.classList.remove("kp-hitfx", "kp-hitcrit"); void tk.offsetWidth; tk.classList.add(e.cls === "crit" ? "kp-hitcrit" : "kp-hitfx"); }
      }
      if (e.kind === "ko" && e.rect) {
        sounds.ko = 1;
        var ko = document.createElement("div");
        ko.className = "kp-fx-ko kp-fx-ko-" + (e.side || "foe");
        ko.style.left = e.rect.x + "px"; ko.style.top = e.rect.y + "px"; ko.style.width = ko.style.height = Math.max(30, e.rect.h * 1.6) + "px";
        ko.style.animationDuration = Math.round(dur * 1.2) + "ms";
        fxLayer.appendChild(ko);
        setTimeout(function () { ko.remove(); }, dur * 1.2);
      }
      if (e.kind === "scene") {
        sounds[e.ev === "fire" ? "fire" : "rumble"] = 1;
        var zel = root.querySelector('.kp-board .kp-col.kp-dz[data-col="' + e.zone + '"]'), bd = root.querySelector(".kp-board");
        if (zel) { zel.classList.add("kp-evflash"); setTimeout(function () { zel.classList.remove("kp-evflash"); }, 1800); }
        if (bd) {
          var br = vr || bd.getBoundingClientRect(), bn = document.createElement("div");
          bn.className = "kp-fx-banner kp-fx-banner-" + (e.ev || "none");
          bn.textContent = e.text;
          bn.style.left = (br.left + br.width / 2) + "px"; bn.style.top = (Math.max(br.top, 0) + Math.min(br.height, window.innerHeight) * 0.18) + "px";
          fxLayer.appendChild(bn);
          setTimeout(function () { bn.remove(); }, 2600);
        }
        if (e.ev === "collapse") shake = true;
      }
      if (e.kind === "line") {
        var a = tokRect(e.from), b = tokRect(e.to);
        if (!a || !b) return;
        var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
        if (len < 4) return;
        var ln = document.createElement("div");
        ln.className = "kp-fx-line kp-fx-" + (e.cls || "hit");
        ln.style.left = a.x + "px"; ln.style.top = a.y + "px"; ln.style.width = len + "px";
        ln.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
        ln.style.animationDuration = Math.round(dur * 0.7) + "ms";
        fxLayer.appendChild(ln);
        setTimeout(function () { ln.remove(); }, dur);
      } else if (e.kind === "float") {
        var t = tokRect(e.on);
        if (!t) return;
        var n = stack[e.on] = (stack[e.on] || 0) + 1;
        var f = document.createElement("div");
        f.className = "kp-fx-float kp-fx-" + (e.cls || "dmg");
        f.textContent = e.text;
        f.style.left = t.x + "px"; f.style.top = (t.y - t.h / 2 - 4 - (n - 1) * 16) + "px";
        f.style.animationDuration = Math.round(dur * 1.3) + "ms";
        fxLayer.appendChild(f);
        setTimeout(function () { f.remove(); }, dur * 1.3);
      }
    });
    if (shake && !reducedMotion()) { var bd = root.querySelector(".kp-board"); if (bd) { bd.classList.remove("kp-shake"); void bd.offsetWidth; bd.classList.add("kp-shake"); } }
    var order = ["miss", "press", "hit", "crit", "big", "flame", "ko", "fire", "rumble"], k = 0;
    order.forEach(function (n) { if (sounds[n]) { var d = 60 * k++; setTimeout(function () { sfx(n); }, d); } });
  }
  // hover a linked status (a chip, or its line on a stat card) to see who it points at
  var linkEls = [];
  function clearLinks() { linkEls.forEach(function (e) { e.remove(); }); linkEls = []; }
  function showLinks(pairs) {
    clearLinks();
    pairs.forEach(function (p) {
      var a = tokRect(p[0]), b = tokRect(p[1]);
      if (!a || !b) return;
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
      [a, b].forEach(function (r, i) {
        var ring = document.createElement("div");
        ring.className = "kp-linkring" + (i ? " kp-linkto" : "");
        ring.style.left = r.x + "px"; ring.style.top = r.y + "px"; ring.style.width = ring.style.height = (r.h + 10) + "px";
        document.body.appendChild(ring); linkEls.push(ring);
      });
      if (len < 4) return;
      var ln = document.createElement("div");
      ln.className = "kp-linkline";
      ln.style.left = a.x + "px"; ln.style.top = a.y + "px"; ln.style.width = len + "px";
      ln.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
      document.body.appendChild(ln); linkEls.push(ln);
    });
  }
  function linksOf(u) {
    var out = [];
    Object.keys(u.st).concat(G.units.some(function (h) { return h.quarry === u.id; }) ? ["Quarry"] : []).forEach(function (s) {
      var l = statusLink(u, s);
      if (l && !out.some(function (p) { return p[1] === l.u.id; })) out.push([u.id, l.u.id]);
    });
    return out;
  }
  document.addEventListener("pointerover", function (ev) {
    var el = ev.target.closest && ev.target.closest(".kp-stl[data-link]");
    if (el) { showLinks([[el.dataset.from, el.dataset.link]]); return; }
    if (linkEls.length && !(ev.target.closest && ev.target.closest(".kp-board .kp-tok, .kp-pop"))) clearLinks();
  });
  document.addEventListener("pointerout", function (ev) {
    var el = ev.target.closest && ev.target.closest(".kp-stl[data-link]");
    if (el && !(ev.relatedTarget && el.contains(ev.relatedTarget))) cardLinks();
  });
  // an open token card shows every link of that character
  function cardLinks() {
    var u = UI.card && UI.card.type === "unit" && !pop.hidden ? byId(UI.card.id) : null;
    if (u && G) showLinks(linksOf(u)); else clearLinks();
  }
  function soundBtn() { var on = soundOn(); return '<button type="button" class="kp-btn kp-sm kp-snd" data-cmd="sound" aria-pressed="' + on + '" title="Sound effects ' + (on ? "on" : "off") + '">' + (on ? "🔊" : "🔇") + "</button>"; }
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }

  // ------------------------------------------------------------ sound
  // Small synthesised effects (no sound files): the toggle sits in the top bar.
  var AC = null;
  function soundOn() { return UI.setup.sound !== false; }
  function sfx(name) {
    if (!soundOn()) return;
    try {
      if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return; AC = new C(); }
      if (AC.state === "suspended") AC.resume();
      var t0 = AC.currentTime + 0.01, out = AC.createGain();
      out.gain.value = 0.22; out.connect(AC.destination);
      var noise = function (len, f0, f1, q, vol, type) {
        var n = Math.floor(AC.sampleRate * len), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        var src = AC.createBufferSource(); src.buffer = buf;
        var fl = AC.createBiquadFilter(); fl.type = type || "bandpass"; fl.Q.value = q || 1;
        fl.frequency.setValueAtTime(f0, t0); fl.frequency.exponentialRampToValueAtTime(f1, t0 + len);
        var g = AC.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + len);
        src.connect(fl); fl.connect(g); g.connect(out); src.start(t0); src.stop(t0 + len + 0.02);
      };
      var tone = function (type, f0, f1, len, vol, at) {
        var o = AC.createOscillator(), g = AC.createGain(), st = t0 + (at || 0);
        o.type = type; o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f1, st + len);
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, st + len);
        o.connect(g); g.connect(out); o.start(st); o.stop(st + len + 0.02);
      };
      if (name === "hit") { noise(0.12, 1800, 300, 0.8, 0.9); tone("sine", 140, 60, 0.14, 0.6); }
      else if (name === "press") { noise(0.08, 1200, 400, 1.2, 0.6); tone("triangle", 220, 120, 0.08, 0.25); }
      else if (name === "crit") { noise(0.18, 3000, 500, 0.7, 1); tone("square", 660, 640, 0.35, 0.12); tone("square", 990, 960, 0.35, 0.08); tone("sine", 120, 45, 0.3, 0.7); }
      else if (name === "big") { tone("sine", 90, 35, 0.4, 0.8); noise(0.3, 600, 80, 0.6, 0.7, "lowpass"); }
      else if (name === "miss") { noise(0.22, 600, 3200, 2.5, 0.35); }
      else if (name === "flame") { tone("sine", 660, 990, 0.18, 0.18); tone("sine", 990, 1320, 0.2, 0.12, 0.06); }
      else if (name === "ko") { tone("sawtooth", 180, 50, 0.5, 0.18); noise(0.45, 900, 90, 0.7, 0.6, "lowpass"); }
      else if (name === "fire") { noise(1.2, 400, 2400, 0.4, 0.7); noise(0.8, 120, 60, 0.5, 0.6, "lowpass"); }
      else if (name === "rumble") { noise(1.2, 220, 50, 0.6, 1, "lowpass"); tone("sine", 60, 30, 1, 0.5); }
      else if (name === "blip") { tone("sine", 880, 1320, 0.12, 0.2); }
    } catch (err) { /* no audio */ }
  }

  // ------------------------------------------------------------ map cards
  // Tap a zone's name for a card about that zone; long-press (or hover with a
  // mouse) a token for its full card, in place on the map.
  var pop = document.createElement("div");
  pop.className = "kp-pop";
  pop.hidden = true;
  document.body.appendChild(pop);
  function zoneCard(c, r) {
    var z = zoneAt(c, r);
    var me = rangeRef();
    var who = G.units.filter(function (u) { return u.pos === c && rowOf(u) === r && !u.gone && !u.vanished; });
    var fs = featsAt(c, r), later = featsAt(c, r, true).filter(function (f) { return f.from && G.round < f.from; });
    var mi = moveInfo(c, r);
    return "<b>" + esc(z ? z.name : "Zone") + "</b>" +
      (me ? ' <span class="kp-hint">' + bandName(cellBand(c, r, me)) + " from " + esc(me.name) + "</span>" : "") +
      (fs.length ? "<ul>" + fs.map(function (f) { return '<li><span class="kp-feat kp-f-' + f.type + '">' + featInfo(f).icon + " " + esc(f.name) + "</span> " + esc(featLabel(f) + (f.type === "hazard" ? " (" + (f.dmg || 2) + " damage)" : "") + ": " + featInfo(f).text) + (f.immune ? " Not the " + esc(f.immune.map(function (k) { return FOES[k] ? FOES[k].name.toLowerCase() : k; }).join(", ")) + "." : "") + "</li>"; }).join("") + "</ul>" : '<p class="kp-hint">Open ground: no features.</p>') +
      (later.length ? '<p class="kp-hint">From round ' + later[0].from + ": " + esc(later.map(function (f) { return f.name + " (" + featLabel(f) + ")"; }).join(", ")) + ".</p>" : "") +
      (who.length ? "<p>" + who.map(function (u) { return nm(u) + ' <span class="kp-hint">' + (hid(u) ? hidLine(u) : u.kind === "mob" ? u.bodies + " bodies" : Math.max(0, u.HP) + "/" + u.maxHP + " HP") + (u.down ? ", down" : "") + "</span>"; }).join("<br>") + "</p>" : '<p class="kp-hint">Nobody is here.</p>') +
      (mi ? '<p class="kp-mvp">' + esc(myStepTo(c, r)) + ". Tap the zone to go.</p>" : "");
  }
  // the full stat card for any character on the map (hover with a mouse, long-press on touch)
  function statCard(u) {
    var me = myWait() && myWait().kind === "act" ? myWait().u : null;
    var ref = me && me !== u ? me : null, pc = u.side === "pc", mob = u.kind === "mob", dark = hid(u), h = pc && HEROES[u.key] ? heroNow(u) : null;
    var sub = dark ? "A foe" : h ? (h.custom || (h.T || 1) > 1 ? "Tier " + ROMAN[h.T || 1] + " · " : "") + h.title + " · " + h.disc + ", " + h.path + " Path" : u.crew ? "Lackeys" : u.lieut ? "Tier " + ROMAN[u.T] + " elite lackey" + (u.form ? ", in " + u.form : "") + (u.kit && u.kit.length ? ", with " + u.kit.join(" and ") : "") : "Tier " + u.T + " " + u.kind + ", " + u.role;
    var frac = dark ? (hurt(u) ? 0.5 : 1) : mob ? (u.startBodies ? u.bodies / u.startBodies : 0) : clamp(Math.max(0, u.HP) / u.maxHP, 0, 1);
    var col = frac > 0.5 ? "#6fbf73" : frac > 0.25 ? "#d8b968" : "#e07a62";
    var out = '<div class="kp-sc kp-sc-' + u.side + '"><div class="kp-sch"><span class="kp-ppa kp-pp-' + esc(u.tpl || u.key || "") + '" style="--hp:' + Math.round(frac * 360) + "deg;--hpc:" + col + (pc ? "" : ";--pc:#7a2a1e") + '"><span>' + face(u, mob ? u.bodies : initials(u.name)) + "</span></span>" +
      "<div><b>" + esc(u.name) + (u.down ? " (down)" : "") + '</b><small>' + esc(sub) + "</small></div></div>";
    // health and resources
    out += '<div class="kp-scbar"><span class="kp-bar"><span style="width:' + Math.round(frac * 100) + "%;background:" + col + '"></span></span><span>' +
      (dark ? (hurt(u) ? "Bloodied" : "Not bloodied") : mob ? u.bodies + "/" + u.startBodies + " bodies · threshold " + u.thr : Math.max(0, u.HP) + "/" + u.maxHP + " HP" + (u.vig ? " +" + u.vig + " vigor" : "") + (u.beast ? " +" + u.hide + " Hide" : "")) + "</span></div>";
    out += '<div class="kp-scres">🔥 ' + u.F + " Flame" + (buildsHalo(u) && !dark ? " · ✦ Halo " + u.halo : "") + (u.will && !dark ? " · ◆ Will " + u.will : "") + (u.wounds ? " · " + u.wounds + " Wound" + (u.wounds > 1 ? "s" : "") : "") + (u.debt ? " · Debt " + u.debt + " of " + debtLimit(u) + (inDebt(u) ? " (too much)" : "") : "") + "</div>";
    if (!pc) {
      var ow = Object.keys(u.owes || {}).filter(function (k) { return u.owes[k] > 0; }).map(function (k) { return u.owes[k] + " Debt to " + (byId(k) ? byId(k).name : "someone else's creditor"); });
      if (ow.length || u.terms || u.breachBy) out += '<div class="kp-scres">' + esc([ow.length ? "Owes " + ow.join(", ") : "", u.breachBy ? "Its contract is broken" : u.terms ? "You know its contract's terms" : ""].filter(Boolean).join(" · ")) + "</div>";
    }
    if (u.oath) out += '<div class="kp-scres">' + esc(OATHS[u.oath] + (u.mercy ? " · Mercy: the next heal restores " + u.T + " more" : "")) + "</div>";
    // the numbers that matter in a fight
    var g0 = u.guard, g = guardOf(u, ref), d = defense(u, ref), ar = armorOf(u);
    var cells = [["Defense", d, d !== u.Def ? "base " + u.Def : ""], ["Guard", g, g !== g0 ? "base " + g0 + (S(u, "Exposed") ? ", Exposed" : u.pressHits ? ", Pressed −" + u.pressHits : "") : ""],
      ["Edge", u.edge, ""], ["Armor", ar, ""], ["Reach", bandName(reachOf(u)), ""], ["To hit", (u.hit >= 0 ? "+" : "") + (u.hit || 0), ""]];
    if (dark) cells = [cells[1]];
    out += '<div class="kp-scg">' + cells.map(function (c) { return '<div><small>' + c[0] + "</small><b>" + esc(String(c[1])) + "</b>" + (c[2] ? "<i>" + esc(c[2]) + "</i>" : "") + "</div>"; }).join("") + "</div>";
    // you and them
    if (ref && u.side !== ref.side && alive(u)) {
      var inr = band(ref, u) <= reachOf(ref), hc = inr ? hitChance(ref, u, "press") : null;
      out += '<p class="kp-scvs">' + bandName(band(u, ref)) + " from " + esc(ref.name) + ": " + (inr ? "in reach" + (dark ? "" : ", <b>" + hc.p + "%</b> to Press it") : "out of reach (" + esc(ref.name) + " reaches " + bandName(reachOf(ref)) + ")") + (pc ? "" : ". Strike wager at least " + Math.max(1, g) + " Flame") + ".</p>";
    }
    // statuses with how long they last
    var sts = Object.keys(u.st).filter(function (x) { return x !== "Knotted"; });
    if (u.guilty) sts.push("Guilty");
    if (u.side === "foe" && G.units.some(function (h) { return h.quarry === u.id; })) sts.push("Quarry");
    if (sts.length) out += '<div class="kp-scst">' + sts.map(function (x) {
      var st = u.st[x], left = st ? st.left : 99;
      var when = x === "Overextended" || st && st.focus ? "until its next turn" : left >= 50 ? "until removed" : left <= 0 ? "until the end of " + (byId(st.src) || {}).name + "'s next turn" : left === 1 ? "until the end of its next turn" : "for " + left + " more turns";
      var l = statusLink(u, x), who = l ? ' <b class="kp-stl" data-from="' + u.id + '" data-link="' + l.u.id + '">' + esc(l.how.charAt(0).toUpperCase() + l.how.slice(1) + " " + l.u.name) + ".</b>" : "";
      return '<div><span class="kp-st kp-st-' + x.toLowerCase() + '">' + esc(x) + "</span> " + esc(x === "Guilty" ? "Guilty under the Old Law: the Wall of Throne Strikes it at Guard − 2" : STATUS[x] || "") + "." + who + ' <small>(' + when + ")</small></div>";
    }).join("") + "</div>";
    if (pc && !u.crew && ((u.bag || []).length || (u.wear || {}).g)) out += '<div class="kp-scab">' + ((u.wear || {}).g || []).filter(function (x) { return x.k === "relic"; }).map(function (x) { return "<p><b>" + esc(BAG.nameOf(x)) + ":</b> " + esc((x.pw || []).join(", ") || "attuned, no power awake") + "</p>"; }).join("") +
      ((u.bag || []).length ? "<p><b>One-use items:</b> " + u.bag.map(function (x) { return esc((x.n || x.of) + (x.spell ? ": " + x.spell : "")) + (x.used ? " (used)" : ""); }).join(", ") + "</p>" : "") + "</div>";
    // what it can do
    if (h && h.custom) {
      var inPlay = function (n) { var l = playLevel(n); return l === "hand" || l === "full" ? 1 : l === "part" ? 2 : 0; };
      var mark = function (n) { var l = inPlay(n); return l === 1 ? " ✓" : l === 2 ? ' <small class="kp-why">(partly: ' + esc((afx(n) || {}).rest || "") + ")</small>" : (afx(n) || {}).s === "story" ? ' <small class="kp-why">(outside fights)</small>' : ' <small class="kp-why">(by hand)</small>'; };
      var pl = h.plan || {}, list = function (arr) { return (arr || []).map(function (x) { return '<span title="' + esc(x.text || "") + '">' + esc(x.name) + "</span>" + mark(x.name); }).join(", "); };
      out += '<div class="kp-scab"><p><b>Form:</b> ' + esc(h.form || "none") + (h.formText ? ": " + esc(h.formText) : "") + (h.formMore || []).map(function (m) { return " <b>" + esc(m[0]) + ":</b> " + esc(m[1]); }).join("") + "</p><p><b>Gear:</b> " + esc(h.gear) + "</p>" +
        (h.loadout.length ? "<p><b>Loadout:</b> " + h.loadout.map(function (n) { return esc(n) + mark(n); }).join(", ") + "</p>" : "") +
        ((pl.watch || []).length ? "<p><b>Interrupts:</b> " + list(pl.watch) + "</p>" : "") +
        ((pl.always || []).concat(pl.opening || [], pl.once || [], pl.bloodied || []).length ? "<p><b>Always on:</b> " + list((pl.always || []).concat(pl.opening || [], pl.once || [], pl.bloodied || [])) + "</p>" : "") +
        "<p><b>Halo 3:</b> " + esc(h.halo3) + ' <small class="kp-why">(by hand)</small></p><p><b>Signature (Halo 6):</b> ' + esc(h.sig) + ": " + esc(SIGTEXT[h.sig] || "") + "</p>" +
        (h.convText ? "<p><b>Convictions:</b> <i>" + esc(h.convText) + "</i>" + (u && u.conv ? ". The Major gives +1 Flame once a round when " + esc(u.convWhen) + " (pick when on the setup screen)" : "") + "</p>" : "") + "</div>";
    } else if (h) {
      out += '<div class="kp-scab"><p><b>Form:</b> ' + esc(h.form) + ". <b>Gear:</b> " + esc(h.gear) + "</p>" +
        "<p><b>Abilities:</b> " + h.abil.map(function (a) { return '<span title="' + esc(TEXT[a] || "") + '">' + esc(a) + "</span>"; }).join(", ") + "</p>" +
        "<p><b>Halo 3:</b> " + esc(h.halo3) + "</p><p><b>Signature (Halo 6):</b> " + esc(h.sig) + ": " + esc(SIGTEXT[h.sig] || "") + "</p>" +
        (u.conv ? "<p><b>Conviction:</b> <i>" + esc(u.conv) + "</i>: +1 Flame once a round when " + esc(u.convWhen) + ".</p>" : "") + "</div>";
    } else if (dark) {
      out += shownHtml(u);
    } else if (u.def && u.def.list && !u.def.hand) {
      out += '<div class="kp-scab">' + attacksLine(u) + FIGHTS.moves(u.def) + "</div>";
    } else if (u.def && u.def.moves) {
      out += '<div class="kp-scab">' + attacksLine(u) + u.def.moves.split(/\.\s+(?=[A-Z][^:.]{1,40}:)/).map(function (m, i, all) { if (i < all.length - 1) m += "."; var k = m.indexOf(":"); return "<p>" + (k > 0 && k < 42 ? "<b>" + esc(m.slice(0, k)) + "</b>" + esc(m.slice(k)) : esc(m)) + "</p>"; }).join("") + "</div>";
    }
    return out + "</div>";
  }
  function unitCard(u) { return statCard(u); }
  function placePop() {
    clearLinks();
    if (!UI.card || !G || UI.screen === "setup") { pop.hidden = true; return; }
    var html, anchor;
    if (UI.card.type === "zone") { html = zoneCard(UI.card.col, UI.card.row); anchor = root.querySelector('.kp-col[data-col="' + UI.card.col + '"][data-row="' + UI.card.row + '"] .kp-colh'); }
    else {
      var u = byId(UI.card.id);
      if (!u || u.gone) { UI.card = null; pop.hidden = true; return; }
      html = unitCard(u); anchor = root.querySelector('.kp-board .kp-tok[data-unit="' + u.id + '"]');
    }
    if (!anchor) { pop.hidden = true; return; }
    pop.innerHTML = '<button type="button" class="kp-popx" aria-label="Close">×</button>' + html;
    pop.hidden = false;
    var r = anchor.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    if (UI.card.type === "unit") cardLinks();
    if (vw < 640) { pop.classList.add("kp-sheet"); pop.style.left = pop.style.top = ""; return; }
    pop.classList.remove("kp-sheet");
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = r.right + 8, top = r.top;
    if (left + pw > vw - 8) left = r.left - pw - 8;
    if (left < 8) { left = Math.max(8, Math.min(vw - pw - 8, r.left)); top = r.bottom + 8; }
    if (top + ph > vh - 8) top = Math.max(8, vh - ph - 8);
    pop.style.left = left + "px"; pop.style.top = top + "px";
  }
  pop.addEventListener("click", function (ev) { if (ev.target.closest(".kp-popx")) { UI.card = null; placePop(); } });
  document.addEventListener("click", function (ev) {
    if (!UI.card) return;
    if (pop.contains(ev.target) || ev.target.closest("#ksbd-play .kp-colh") || ev.target.closest("#ksbd-play .kp-board .kp-tok")) return;
    UI.card = null; placePop();
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && UI.card) { UI.card = null; placePop(); } else if (ev.key === "Escape" && UI.hand && !UI.modal) { UI.hand = null; render(); } else if (ev.key === "Escape" && !UI.modal && root.querySelector(".kp-modal .kpc-call")) root.querySelector('[data-camp="call-shut"]').click(); else if (ev.key === "Escape" && UI.tools && !UI.modal) { UI.tools = false; render(); } });
  window.addEventListener("scroll", function () { if (UI.card) placePop(); }, { passive: true });
  window.addEventListener("resize", function () { if (UI.card) placePop(); });
  // long-press a token on touch; hover with a mouse
  var pressTimer = null, hoverTimer = null, suppressClick = false;
  root.addEventListener("pointerdown", function (ev) {
    var tk = ev.target.closest(".kp-board .kp-tok");
    if (!tk || ev.pointerType === "mouse") return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () { suppressClick = true; UI.card = { type: "unit", id: tk.dataset.unit }; placePop(); }, 450);
  });
  ["pointerup", "pointercancel", "pointermove"].forEach(function (n) {
    root.addEventListener(n, function (ev) { if (n === "pointermove" && ev.pointerType === "mouse") return; if (n !== "pointermove" || (Math.abs(ev.movementX) + Math.abs(ev.movementY) > 6)) clearTimeout(pressTimer); });
  });
  // drag your own token onto a lit zone to move there (mouse or touch)
  var drag = null;
  root.addEventListener("pointerdown", function (ev) {
    var tk = ev.target.closest(".kp-board .kp-tok.kp-drag");
    if (!tk || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    drag = { el: tk, id: tk.dataset.unit, x: ev.clientX, y: ev.clientY, on: false, pid: ev.pointerId };
  });
  function dropZone(x, y) {
    var el = document.elementFromPoint(x, y), z = el && el.closest ? el.closest("#ksbd-play .kp-board .kp-col") : null;
    return z && z.classList.contains("kp-reach") ? z : null;
  }
  root.addEventListener("pointermove", function (ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) + Math.abs(dy) < 8) return;
      drag.on = true; clearTimeout(pressTimer); clearTimeout(hoverTimer);
      if (UI.card) { UI.card = null; placePop(); }
      // the token itself follows the finger; its zone is lifted above the others
      drag.k = (drag.el.getBoundingClientRect().width / (drag.el.offsetWidth || 1)) || 1;
      drag.zone = drag.el.closest(".kp-col");
      if (drag.zone) drag.zone.style.zIndex = 40;
      drag.el.classList.add("kp-dragging");
      root.classList.add("kp-dragmode");
    }
    drag.el.style.transform = "translate(" + dx / drag.k + "px," + dy / drag.k + "px)";
    var z = dropZone(ev.clientX, ev.clientY);
    if (z !== drag.over) { if (drag.over) drag.over.classList.remove("kp-dropover"); drag.over = z; if (z) z.classList.add("kp-dropover"); }
    ev.preventDefault();
  });
  function endDrag(ev, cancel) {
    if (!drag || (ev && ev.pointerId !== drag.pid)) return;
    var d = drag; drag = null;
    if (!d.on) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 0);
    d.el.style.transform = ""; if (d.zone) d.zone.style.zIndex = "";
    d.el.classList.remove("kp-dragging"); root.classList.remove("kp-dragmode");
    if (d.over) d.over.classList.remove("kp-dropover");
    var z = !cancel && ev ? dropZone(ev.clientX, ev.clientY) : null;
    if (!z || !G || !myWait() || myWait().kind !== "act" || G.busy) return;
    var info = moveInfo(+z.dataset.col, +z.dataset.row);
    if (!info) return;
    var to = { to: +z.dataset.col };
    if (info.how === "rush") { UI.sel = info.foe; exec("Rush", {}); }
    else if (info.how === "sprint") exec("Sprint", { dir: to }); else heroMove(myWait().u, to);
  }
  root.addEventListener("pointerup", function (ev) { endDrag(ev, false); });
  root.addEventListener("pointercancel", function (ev) { endDrag(ev, true); });
  root.addEventListener("contextmenu", function (ev) { if (ev.target.closest(".kp-board .kp-tok")) ev.preventDefault(); });
  root.addEventListener("pointerover", function (ev) {
    if (ev.pointerType !== "mouse") return;
    var tk = ev.target.closest(".kp-board .kp-tok");
    clearTimeout(hoverTimer);
    if (!tk) return;
    hoverTimer = setTimeout(function () { UI.card = { type: "unit", id: tk.dataset.unit, hover: true }; placePop(); }, 450);
  });
  root.addEventListener("pointerout", function (ev) {
    if (ev.pointerType !== "mouse") return;
    var tk = ev.target.closest(".kp-board .kp-tok");
    if (!tk || (ev.relatedTarget && tk.contains(ev.relatedTarget))) return;
    clearTimeout(hoverTimer);
    if (UI.card && UI.card.hover) { UI.card = null; placePop(); }
  });

  // hover cards for hotbar tiles (mouse hover or keyboard focus; long-press on touch)
  var tip = document.createElement("div");
  tip.className = "kp-tip"; tip.hidden = true; tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  var tipTimer = null, tipFor = null;
  function hideTip() { clearTimeout(tipTimer); var had = tipFor; tipFor = null; tip.hidden = true; tip.classList.remove("kp-tipm"); if (had && had.dataset && had.dataset.act) pendingArea(); }
  function showTip(el) {
    var html = tipHtml(el.dataset.act);
    if (!html) return hideTip();
    tipFor = el; tip.innerHTML = html; tip.hidden = false; showArea(el.dataset.act);
    var r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, tw = tip.offsetWidth, th = tip.offsetHeight;
    var left = clamp(r.left + r.width / 2 - tw / 2, 8, vw - tw - 8), top = r.top - th - 8;
    if (top < 8) top = Math.min(vh - th - 8, r.bottom + 8);
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  function logLi(ev) { var el = ev.target.closest && ev.target.closest(".kp-log li.kp-hasm"); return el && root.contains(el) ? el : null; }
  function showMath(li) {
    var e = G && G.log[+li.dataset.li];
    if (!e || !e.m || veiled(e)) return;
    tipFor = li; tip.innerHTML = mathHtml(e.m); tip.hidden = false; tip.classList.add("kp-tipm");
    var r = li.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, tw = tip.offsetWidth, th = tip.offsetHeight;
    var left = r.left - tw - 10; if (left < 8) left = clamp(r.left, 8, vw - tw - 8);
    var top = left === r.left - tw - 10 ? clamp(r.top, 8, vh - th - 8) : (r.top - th - 8 > 8 ? r.top - th - 8 : Math.min(vh - th - 8, r.bottom + 8));
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  root.addEventListener("pointerover", function (ev) {
    if (ev.pointerType !== "mouse") return;
    var li = logLi(ev); if (li && li !== tipFor) showMath(li);
  });
  root.addEventListener("pointerout", function (ev) {
    var li = logLi(ev); if (li && tipFor === li && !(ev.relatedTarget && li.contains(ev.relatedTarget))) hideTip();
  });
  root.addEventListener("click", function (ev) {
    var li = logLi(ev); if (!li) return;
    if (tipFor === li) hideTip(); else showMath(li);
  });
  function tileOf(ev) { var el = ev.target.closest && ev.target.closest(".kp-tile[data-act]"); return el && root.contains(el) ? el : null; }
  root.addEventListener("pointerover", function (ev) {
    if (ev.pointerType !== "mouse") return;
    var el = tileOf(ev);
    if (!el) { if (tipFor && tipFor.dataset.act && !(ev.relatedTarget && tipFor.contains(ev.relatedTarget))) hideTip(); return; }
    if (el === tipFor) return;
    clearTimeout(tipTimer); tipTimer = setTimeout(function () { showTip(el); }, tipFor ? 0 : 220);
  });
  root.addEventListener("pointerout", function (ev) {
    var el = tileOf(ev);
    if (el && !(ev.relatedTarget && el.contains(ev.relatedTarget))) { clearTimeout(tipTimer); if (tipFor === el) hideTip(); }
  });
  var kbNav = false;
  document.addEventListener("keydown", function (ev) { if (ev.key === "Tab") kbNav = true; }, true);
  document.addEventListener("pointerdown", function () { kbNav = false; }, true);
  root.addEventListener("focusin", function (ev) { var el = tileOf(ev); if (el && kbNav) showTip(el); });
  root.addEventListener("focusout", function (ev) { if (tileOf(ev)) hideTip(); });
  root.addEventListener("pointerdown", function (ev) {
    var el = tileOf(ev);
    if (!el || ev.pointerType === "mouse") return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () { suppressClick = true; showTip(el); }, 450);
  });
  document.addEventListener("pointerdown", function (ev) { if (tipFor && ev.pointerType !== "mouse" && !tileOf(ev) && !logLi(ev)) hideTip(); });
  window.addEventListener("scroll", hideTip, { passive: true });
  // number the visible tiles 1-9, 0 for the keyboard
  function numberTiles() {
    var n = 0;
    root.querySelectorAll(".kp-tile[data-act], .kp-tile[data-gmo]").forEach(function (b) {
      if (!b.offsetParent) return;
      var k = b.querySelector(".kp-tk");
      n++; if (k) k.textContent = n <= 10 ? String(n % 10) : "";
      b.dataset.key = n <= 10 ? String(n % 10) : "";
    });
  }
  // Keyboard (desktop): 1-9 and 0 pick action tiles (or a choice in a pop-up),
  // Enter confirms the open action, E ends the turn, U or Ctrl+Z undoes,
  // T and Shift+T step through the foes as targets, Esc backs out, ? lists the keys.
  var KEYS = [["1–9, 0", "pick an action tile, or a choice in a pop-up"], ["Enter", "use the open action (its top choice)"], ["S", "show your stances"], ["E", "end the turn"],
    ["U or Ctrl+Z", "undo (back past End turn too)"], ["T / Shift+T", "next / previous foe as the target"], ["Esc", "back out of an action"], ["?", "show or hide these keys"]];
  function keysHtml() {
    if (!UI.keys) return "";
    return '<div class="kp-keys" role="note"><b>Keys</b>' + KEYS.map(function (k) { return "<span><kbd>" + esc(k[0]) + "</kbd> " + esc(k[1]) + "</span>"; }).join("") + "</div>";
  }
  function clickIf(sel) { var b = root.querySelector(sel); if (b && b.offsetParent && !b.disabled) { b.click(); return true; } return false; }
  document.addEventListener("keydown", function (ev) {
    if (!G || UI.screen !== "play" || ev.altKey || !root.isConnected) return;
    var tag = (ev.target && ev.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (ev.target && ev.target.isContentEditable)) return;
    if (askedMe()) {
      if (!ev.ctrlKey && !ev.metaKey && /^[1-9]$/.test(ev.key) && clickIf('.kp-mopt[data-mopt="' + (+ev.key - 1) + '"]')) ev.preventDefault();
      return;
    }
    var k = ev.key, mine = myWait() && !G.busy;
    if (root.querySelector(".kp-stbox")) {
      if (k === "Escape") { ev.preventDefault(); UI.stances = null; render(); }
      else if (!ev.ctrlKey && !ev.metaKey && /^[1-9]$/.test(k) && clickIf('.kp-stbox [data-skey="' + k + '"]')) ev.preventDefault();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (k === "z" || k === "Z")) {
      if (mine && canUndo()) { ev.preventDefault(); undo(); render(); }
      return;
    }
    if (ev.ctrlKey || ev.metaKey) return;
    if (gmWait() && (k === "Escape" && UI.gm || k === "e" || k === "E")) { ev.preventDefault(); if (k === "Escape") { UI.gm = null; render(); } else gmSend("end"); return; }
    if (k === "Escape" && UI.pending && !UI.card) { UI.pending = null; render(); return; }
    if ((k === "s" || k === "S") && mine && myWait().kind === "act" && !UI.pushPick && stanceShown(myWait().u)) { ev.preventDefault(); UI.stances = myWait().u.id; render(); return; }
    if (k === "?") { UI.keys = !UI.keys; render(); return; }
    if ((k === "u" || k === "U") && mine && canUndo()) { ev.preventDefault(); undo(); render(); return; }
    if ((k === "e" || k === "E") && mine && myWait().kind === "act" && !UI.pushPick) { ev.preventDefault(); endMine(); return; }
    if (k === "Enter" && UI.pending && mine && !(ev.target && ev.target.closest && ev.target.closest("button"))) {
      if (clickIf(".kp-pending [data-go]") || clickIf(".kp-pending [data-wgo]")) ev.preventDefault();
      return;
    }
    if ((k === "t" || k === "T") && mine) {
      var me = myWait().u || null, foes = sideOf("foe");
      if (me) foes.sort(function (a, b) { return band(a, me) - band(b, me) || G.units.indexOf(a) - G.units.indexOf(b); });
      if (!foes.length) return;
      var at = foes.map(function (f) { return f.id; }).indexOf(UI.sel), step = ev.shiftKey ? -1 : 1;
      UI.sel = foes[(at < 0 ? 0 : at + step + foes.length) % foes.length].id;
      ev.preventDefault(); render(); return;
    }
    if (/^[0-9]$/.test(k)) {
      var b = root.querySelector('.kp-tile[data-key="' + k + '"]');
      if (b && b.offsetParent) { ev.preventDefault(); b.click(); }
    }
  });

  // ------------------------------------------------------------ events
  root.addEventListener("change", function (ev) {
    var el = ev.target;
    if (el.tagName === "SELECT" && el.dataset.convon) { UI.setup.convOn = UI.setup.convOn || {}; UI.setup.convOn[el.dataset.convon] = el.value; saveSetup(); }
  });
  root.addEventListener("click", function (ev) {
    if (suppressClick) { suppressClick = false; ev.preventDefault(); return; }
    if (ev.target.closest("[data-zoomfit]")) { setZoom(1); return; }
    // picking where a push goes: a tap anywhere in a lit hex picks it
    var pz = myPush() && !askedMe() && ev.target.closest(".kp-board .kp-col.kp-pushopt");
    if (pz && root.contains(pz)) { sendPush(+pz.dataset.col); return; }
    var gzp = UI.pending && G && !UI.modal && ev.target.closest(".kp-board .kp-col.kp-zpick");
    if (gzp && root.contains(gzp)) { UI.pending.dest = +gzp.dataset.col; UI.pending.mode = undefined; render(); return; }
    var zh = ev.target.closest(".kp-board .kp-colh");
    if (zh && G && UI.screen !== "setup") {
      var zc = +zh.parentNode.dataset.col, zr = +zh.parentNode.dataset.row;
      UI.card = UI.card && UI.card.type === "zone" && UI.card.col === zc && UI.card.row === zr ? null : { type: "zone", col: zc, row: zr };
      placePop(); return;
    }
    var el = ev.target.closest("button, input") || ev.target.closest(".kp-col.kp-reach, .kp-col.kp-pushopt");
    if (!el || !root.contains(el)) return;
    var ds = el.dataset;
    if (ds.mopt !== undefined && askedMe()) { answer(+ds.mopt); return; }
    if (askedMe()) return;
    if (myPush()) {
      if (ds.pushto !== undefined) sendPush(ds.pushto === "none" ? null : +ds.pushto);
      else if (ds.col !== undefined && UI.pushPick.opts.indexOf(+ds.col) >= 0) sendPush(+ds.col);
      return;
    }
    if (ds.tierset !== undefined) { UI.setup.tier = +ds.tierset; saveSetup(); render(); return; }
    if (ds.qstier) { UI.setup.qsTier = +ds.qstier; saveSetup(); render(); return; }
    if (ds.paydebt) { UI.setup.debt[ds.paydebt] = Math.max(0, debtOf(ds.paydebt) - 1); CAMP.paid(ds.paydebt); saveSetup(); render(); return; }
    if (ds.forget) { forgetCustom(ds.forget); saveSetup(); render(); return; }
    if (ds.party) {
      if (UI.setup.mode === "solo" && ds.v !== "off") Object.keys(UI.setup.party).forEach(function (k) { UI.setup.party[k] = "off"; });
      // one version of a quick-start hero at a time: taking Mathra at Tier II benches her Tier I and III selves
      var fam = HEROES[ds.party] && HEROES[ds.party].base || ds.party;
      if (ds.v !== "off" && !isCustom(ds.party)) templateKeys().forEach(function (k) { if (k !== ds.party && (HEROES[k].base || k) === fam) UI.setup.party[k] = "off"; });
      if (NET.host) NET.unseat(ds.party); // the host picks for this hero, so it's theirs again
      UI.setup.party[ds.party] = ds.v; saveSetup(); render(); return;
    }
    if (ds.playmode) {
      UI.setup.mode = ds.playmode;
      if (ds.playmode === "solo") {
        var on = Object.keys(UI.setup.party).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off"; });
        var keep = on.filter(function (k) { return UI.setup.party[k] === "me"; })[0] || on[0] || "cutter";
        Object.keys(HEROES).forEach(function (k) { UI.setup.party[k] = k === keep ? (UI.setup.party[k] === "ai" ? "ai" : "me") : "off"; });
      }
      saveSetup(); render(); return;
    }
    if (ds.mapset !== undefined) { MAPS.pick(ds.mapset); return; }
    if (ds.enc) { UI.setup.enc = ds.enc; if (ds.enc !== "fb") UI.setup.lastEnc = ds.enc; saveSetup(); render(); return; }
    if (ds.ask !== undefined && el.tagName === "INPUT") { UI.setup.ask = el.checked; saveSetup(); return; }
    if (ds.hidefoes !== undefined && el.tagName === "INPUT") { UI.setup.hideFoes = el.checked; saveSetup(); return; }
    if (ds.confirm !== undefined && el.tagName === "INPUT") { UI.setup.confirm = el.checked; saveSetup(); return; }
    if (ds.cmdcrew !== undefined && el.tagName === "INPUT") { UI.setup.cmdCrew = el.checked; if (NET.guest) NET.act({ k: "crew", on: el.checked }); saveSetup(); if (G && UI.screen !== "setup") render(); return; }
    if (ds.speedset !== undefined) { UI.setup.speed = +ds.speedset; saveSetup(); render(); return; }
    if (ds.two !== undefined && el.tagName === "INPUT") { UI.moveTwo = el.checked; render(); return; }
    if (ds.bag !== undefined) { BAG.click(ds, el); return; }
    if (ds.bagin !== undefined) return;
    if (ds.net !== undefined) { NET.click(ds, el); return; }
    if (ds.tool) { toolClick(ds, el); return; }
    if (ds.tooladd) return;
    if (ds.peek !== undefined && el.tagName === "INPUT") { UI.peek = el.checked; render(); return; }
    if (ds.cmd) {
      if (NET.guest && /^(start|again|setup|resume)$/.test(ds.cmd)) { if (ds.cmd === "setup") NET.leave(); return; }
      if (ds.cmd === "start" || ds.cmd === "again") { if (G) G.token = {}; CAMP.begin(); UI.screen = "play"; newGame(); return; }
      if (ds.cmd === "setup") { if (CAMP.run() && GAME.tab) GAME.tab(G && G.over === "lose" ? "party" : "fight"); if (G) { G.token = {}; if (G.waiting) G.waiting = null; } UI.screen = "setup"; UI.modal = null; render(); return; }
      if (ds.cmd === "resume") { if (G) G.token = {}; resumeFight(); return; }
      if (ds.cmd === "discard") { dropFight(); render(); return; }
      if (ds.oath && UI.setup.oath) { delete UI.setup.oath[ds.oath]; saveSetup(); render(); return; }
      if (ds.cmd === "rest" || ds.cmd === "downtime") { restUp(ds.cmd === "downtime"); saveSetup(); render(); return; }
      if (ds.cmd === "newsession") { UI.setup.scars = {}; UI.setup.seen = {}; saveSetup(); render(); return; }
      if (ds.cmd === "log") { UI.logOpen = !UI.logOpen; render(); return; }
      if (ds.cmd === "undo") { undo(); render(); return; }
      if (ds.cmd === "sound") { UI.setup.sound = !soundOn(); saveSetup(); if (UI.setup.sound) sfx("blip"); render(); return; }
      if (ds.cmd === "end" && myWait() && myWait().kind === "act" && !G.busy) { endMine(); return; }
      if (ds.cmd === "crewauto" && myWait() && myWait().kind === "act" && (myWait().u.crew || myWait().u.lieut) && !G.busy) { looseCrew(); return; }
    }
    if (!G) return;
    if (gmClick(ds, el)) return;
    if (ds.sheet) { UI.sheet = ds.sheet === "close" || UI.sheet === ds.sheet && el.closest(".kpa-top, .kpa-main, .kpa-bar") ? null : ds.sheet; render(); return; }
    if (ds.unit && UI.pending && myWait() && myWait().kind === "act" && !G.busy) {
      var pu = byId(ds.unit), pme = myWait().u, pact = actionById(UI.pending.id);
      if (pu && pu.side === "foe" && targets(pact, pme)) {
        UI.sel = pu.id;
        var pw = pact.wager === true || (typeof pact.wager === "function" && pact.wager(pme));
        if (!pact.avail(pme, pu)) {
          // a plain action starts at once; one with a wager or a choice opens its card on this target
          if (!pw && !pact.picker) { var po = Object.assign({}, UI.pending); delete po.preview; delete po.off; exec(pact.id, po); return; }
          delete UI.pending.off;
          if (pw && UI.pending.wager === undefined) { UI.pending.wager = pme.F; UI.pending.spendWill = pme.will >= 3; delete UI.pending.preview; }
        }
        render(); return;
      }
      if (pu && pact.picker === "ally" && pu.side === "pc" && pu !== pme) { UI.pending.ally = pu.id; render(); return; }
    }
    if (ds.unit) {
      var u = byId(ds.unit);
      UI.rangeFrom = ds.unit;
      if (myWait() && myWait().kind === "choose" && myWait().ready.indexOf(u) >= 0) { myWait().resolve(u); return; }
      if (u && u.side === "foe") UI.sel = ds.unit;
      render(); return;
    }
    if (ds.tgt) { UI.sel = ds.tgt; if (APP && UI.sheet === "target") UI.sheet = null; if (UI.pending && UI.pending.preview && !UI.pending.wager) UI.pending = Object.assign({}, UI.pending); render(); return; }
    if (ds.pick) { var p = byId(ds.pick); if (myWait() && myWait().kind === "choose") myWait().resolve(p); return; }
    if (ds.speed) {
      seoSpeed(+ds.speed);
      return;
    }
    if (ds.col !== undefined && myWait() && myWait().kind === "act" && !G.busy) {
      var mu = myWait().u, info = moveInfo(+ds.col, +ds.row);
      if (!info) return;
      var dirc = { to: +ds.col };
      if (info.how === "rush") { UI.sel = info.foe; exec("Rush", {}); }
      else if (info.how === "sprint") exec("Sprint", { dir: dirc }); else heroMove(mu, dirc);
      return;
    }
    if (ds.move && myWait() && myWait().kind === "act" && !G.busy) { if (el.classList.contains("kp-off")) return; heroMove(myWait().u, { to: +ds.move }); return; }
    if (ds.stance && myWait() && myWait().kind === "act" && !G.busy) {
      var su = myWait().u; UI.stances = ds.stance === "open" ? su.id : null;
      if (ds.stance === "to") exec("Change Form", { form: ds.form });
      else if (ds.stance === "gem") exec("Gem form", {});
      if (ds.stance === "open") UI.pending = null;
      render(); return;
    }
    if (ds.act && myWait() && myWait().kind === "act" && !G.busy) {
      var a = actionById(ds.act), me = myWait().u;
      if (el.getAttribute("aria-disabled")) { UI.pending = { id: a.id, preview: true, off: true }; render(); return; }
      var needsPick = a.wager === true || (typeof a.wager === "function" && a.wager(me)) || a.picker;
      if (!needsPick && UI.setup.confirm !== false && a.id !== "By hand") { UI.pending = { id: a.id, preview: true }; render(); return; }
      if (needsPick) { UI.pending = { id: a.id, wager: (a.wager ? me.F : undefined), spendWill: me.will >= 3 }; if (a.picker === "teleport") UI.pending.n = Math.min(2, me.will); render(); return; }
      exec(a.id, {});
      return;
    }
    if (UI.pending) {
      var pd = UI.pending;
      if (ds.w) { pd.wager += +ds.w; render(); return; }
      if (ds.wgo !== undefined) { var wo = Object.assign({}, pd, { wager: +ds.wgo }); delete wo.preview; delete wo.off; exec(pd.id, wo); return; }
      if (ds.n) { pd.n = (pd.n || 1) + +ds.n; render(); return; }
      if (ds.ally) { pd.ally = ds.ally; render(); return; }
      if (ds.mode) { pd.mode = ds.mode; render(); return; }
      if (ds.dir) { pd.dir = { to: +ds.dir }; render(); return; }
      if (ds.dest) { pd.dest = +ds.dest; render(); return; }
      if (ds.opt && el.tagName === "INPUT") { pd[ds.opt] = el.checked; return; }
      if (ds.cancel) { UI.pending = null; render(); return; }
      if (ds.go) { var o = Object.assign({}, pd); delete o.preview; delete o.off; exec(pd.id, o); return; }
    }
  });

  // what play-tutorial.js works with
  TUT.api = { ui: UI, root: root, app: APP, title: !!GAME.title, state: function () { return G; }, newGame: newGame, render: render, foes: FOES, buildMap: buildMap, byId: byId, defense: defense, guardOf: guardOf, band: band };
  // the map builder: its screen, and the player's own maps
  var MAPS = window.KSBDMaps({ esc: esc, UI: UI, root: root, APP: APP, APP_HOME: APP_HOME, MAPW: MAPW, ENCOUNTERS: ENCOUNTERS, FEAT: FEAT, HAZ: HAZ, PROPS: PROPS,
    featInfo: featInfo, featLabel: featLabel, buildMap: buildMap, hexPts: hexPts, mapDefs: mapDefs, propSvg: propSvg, portrait: portrait, saveSetup: saveSetup, render: render });

  // the fight builder: fights the player puts together, or rolls
  var MONS = window.KSBDMonsters({ esc: esc, UI: UI, root: root, APP: APP, APP_HOME: APP_HOME, FOES: FOES, ROMAN: ROMAN, wire: wireFoe, saveSetup: saveSetup, render: render,
    slot: function (s) { return FIGHTS.slot(s); }, pick: function (k) { FIGHTS.pick(k); }, tab: function (t) { if (GAME.tab) GAME.tab(t); }, after: function () { if (GAME.after) GAME.after(); } });
  var FIGHTS = window.KSBDFights({ MONS: MONS, esc: esc, UI: UI, root: root, FOES: FOES, HEROES: HEROES, ENCOUNTERS: ENCOUNTERS, MAPS: MAPS, ROMAN: ROMAN,
    attacks: function (k) { return foeAttacks(k).text; }, buildMap: buildMap, gatherField: gatherField, saveSetup: saveSetup, render: render });

  // XP, bags and loot
  BAG = window.KSBDItems({ esc: esc, UI: UI, root: root, HEROES: HEROES, BASE: BASE, ROMAN: ROMAN, NET: NET, TUT: TUT, afx: afx, isCustom: isCustom,
    resolve: function (h) { return Math.max(1, debtBase(h) - (h.T || 1) - 1); }, // the Debt limit is 3 + Tier + the Resolve shift (dots less 2) creator: CREATOR,
    state: function () { return G; }, saveSetup: saveSetup, render: render, log: log, usable: function (n) { return genUsable(afx(n)); }, level: function (n) { var s = afx(n); return playLevel(n) || s && s.s === "story"; }, dup: function (src, n) { return !!AFX[src + "::" + n]; },
    fight: { ACTIONS: ACTIONS, TEXT: TEXT, SLOTS: SLOTS, ICONS: ICONS, nm: nm, byId: byId, alive: alive, dist: dist, band: band, reachOf: reachOf, guardOf: guardOf, areaArmor: areaArmor, damage: damage, sip: sip, addFlame: addFlame, setStatus: setStatus, clearStatus: clearStatus, bad: bad, sideOf: sideOf, zones: ZS, gv: gv,
      first: first, needAct: needAct, askModal: askModal, settle: settleScars, aiDo: aiDo, gRun: gRun, gAvail: gAvail, cost: gCost, spell: genParts } });
  registerRoster();

  // campaigns: the builder, and the one being played
  CAMP = window.KSBDCampaigns({ esc: esc, restUp: restUp, UI: UI, root: root, APP: APP, APP_HOME: APP_HOME, creator: CREATOR, BAG: BAG, HEROES: HEROES, FOES: FOES, ENCOUNTERS: ENCOUNTERS, ROMAN: ROMAN, FIGHTS: FIGHTS, MAPS: MAPS, NET: NET, tab: GAME.tab, tabNow: GAME.tabNow,
    findEnc: findEnc, saved: savedFight, dropFight: dropFight, endFight: function () { if (G) { G.token = {}; G.waiting = null; } }, saveSetup: saveSetup, render: render, log: log, state: function () { return G; } });
  // the game master's menus keep what was picked, and stay open, when the page is drawn again
  root.addEventListener("change", function (ev) { var k = ev.target.dataset && ev.target.dataset.tooladd; if (!k) return; (UI.toolAdd = UI.toolAdd || {})[k] = ev.target.value; if (k !== "gz") return; root.querySelectorAll("[data-keep]").forEach(function (d) { UI.kept[d.dataset.keep] = d.open; }); render(); });
  root.addEventListener("toggle", function (ev) { var k = ev.target.dataset && ev.target.dataset.keep; if (k) (UI.kept = UI.kept || {})[k] = ev.target.open; }, true);

  // a fight with friends: what play-together.js works with
  if (window.KSBDTogether) window.KSBDTogether(NET, { esc: esc, nm: nm, UI: UI, root: root, APP: APP, APP_HOME: APP_HOME, HEROES: HEROES, FOES: FOES, TUT: TUT, ROMAN: ROMAN,
    state: function () { return G; }, saved: savedFight, resume: resumeFight, setState: function (g) { G = g; }, render: render, fx: fx, byId: byId, alive: alive, dist: dist, mineU: mineU, pidOf: pidOf, myWait: myWait, askedMe: askedMe,
    CAMP: CAMP, BAG: BAG, gmTool: gmTool, lend: MONS.lend, packFight: FIGHTS.pack, roster: roster, isCustom: isCustom, registerOne: registerOne, registerGen: registerGen, templateKeys: templateKeys, saveSetup: saveSetup, convOnOf: convOnOf,
    encounter: function (id, ref, map, built) { return built ? FIGHTS.unpack(built) : MAPS.withMap(findEnc(id), ref, map); }, aimFirst: aimFirst, gmAim: gmAim, gmRuns: gmRuns, nextFoe: nextFoe, awayCell: awayCell, log: log, inTurnUndo: inTurnUndo, undoLabel: undoLabel,
    exec: exec, heroMove: heroMove, endMine: endMine, undo: undo, looseCrew: looseCrew, seoSpeed: seoSpeed, answer: answer, myPush: myPush, actionById: actionById });

  // test hook: lets an automated check read the state and run fights
  window.KSBDPlay = {
    state: function () { return G; }, resume: resumeFight, saved: savedFight, ui: UI, campaigns: CAMP, newGame: newGame, heroes: HEROES, foes: FOES, encounters: ENCOUNTERS, maps: MAPS, fights: FIGHTS, monsters: MONS, tut: TUT, net: NET, bag: BAG, base: BASE,
    setup: function (o) { Object.assign(UI.setup, { wounds: {}, halo: {}, soul: {} }, o); UI.screen = "play"; if (G) G.token = {}; newGame(); },
    // for the movement tests
    _t: { restUp: restUp, wounds: function () { return UI.setup.wounds || {}; }, clarityOf: clarityOf, openEye: openEye, given: given, conviction: conviction, contemptOf: contemptOf, aiPride: aiPride, judge: judge, drawBow: drawBow, holdOn: holdOn, syncHatred: syncHatred, gIntSpend: gIntSpend, canMove: canMove, gctx: gctx, aiArcher: aiArcher, preySeen: preySeen, takeable: takeable, breathIn: breathIn, aiTake: aiTake, takeTurn: takeTurn, depthOf: depthOf, burdenOf: burdenOf, aimLost: aimLost, hitChance: hitChance, isSorcery: isSorcery, lendSkin: lendSkin, foeAreaHit: foeAreaHit, aiGem: aiGem, soulEnd: soulEnd, gpushImmune: gpushImmune, isStill: isStill, turnWith: turnWith, turnStake: turnStake, circleWaits: circleWaits, changeForm: changeForm, heroNow: heroNow, elementsOf: elementsOf, breakSeal: breakSeal, gunEmpty: gunEmpty, loadGun: loadGun, giveVertigo: giveVertigo, spinSettle: spinSettle, withdrawCost: withdrawCost, mountHurt: mountHurt, mountKind: mountKind, gflag: gflag, slowU: slowU, restUp: restUp, gmTool: gmTool, aiFlame: aiFlame, boons: boons, foePlan: foePlan, zoneRisk: zoneRisk, foeZones: foeZones, attackWorth: attackWorth, foeHit: foeHit, moveAway: moveAway, awayCell: awayCell, pushChoices: pushChoices, pushPick: pushPick, setCell: setCell, band: band, clash: clash, render: render, test: TEST, damage: damage, settleScars: settleScars, undo: undo, canUndo: canUndo, rng: RNG,
      dist: dist, toward: toward, hazHurt: hazHurt, blackFlame: blackFlame, goesFirst: goesFirst, takeTurn: takeTurn, gBefore: gBefore, askModal: askModal, checkOver: checkOver, gRun: gRun, gtrig: gtrig, action: actionById, defense: defense, armorOf: armorOf, gimmune: gimmune, press: press, strike: strike, foeSignature: foeSignature, runGame: runGame, gfx: gfx, gatk: gatk, gsum: gsum, gtag: gtag, gambit: gambit, restUp: restUp, freeMove: freeMove, stepUnit: stepUnit, gmChoices: gmChoices, nextFoe: nextFoe, startTurn: startTurn, endTurn: endTurn, bladeThirst: bladeThirst, beastChange: beastChange, beastStart: beastStart, beastEnd: beastEnd, preyOf: preyOf, lastMoon: lastMoon, aiHeroTurn: aiHeroTurn, newTurnCtx: newTurnCtx, setStatus: setStatus, defeat: defeat, reachOf: reachOf, guardOf: guardOf, foeTurn: foeTurn, addFlame: addFlame, gIntPre: gIntPre, foeAttacks: foeAttacks, gAsk: gAsk, cutFirst: cutFirst, hazHurt: hazHurt, gambit0: gambitCost, minWager: minWager, gIntOpts: gIntOpts, zoneEnter: zoneEnter, gShielded: gShielded, lieutReady: lieutReady, lieutSetup: lieutSetup, inDebt: inDebt, debtLimit: debtLimit, takeDebt: takeDebt, setup: UI.setup, exec: exec, gmTool: gmTool, saveSetup: saveSetup }
  };

  if (GAME.init) GAME.init({ esc: esc, toolsFor: toolsFor, UI: UI, root: root, APP_HOME: APP_HOME, HEROES: HEROES, FOES: FOES, ENCOUNTERS: ENCOUNTERS, MAPS: MAPS, CAMP: CAMP, NET: NET, TUT: TUT,
    state: function () { return G; }, render: render, wide: wideApp, portrait: portrait, saved: savedFight, encOf: findEnc, soundOn: soundOn, sfx: sfx, saveSetup: saveSetup, reducedMotion: reducedMotion });
  if (NET.guest) CAMP.leave();
  UI.screen = NET.guest ? "together" : GAME.title ? "title" : "setup";
  render();
})();
