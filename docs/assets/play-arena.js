/* KSBD play mode: the arena.
 *
 * Loaded before play-campaign.js, which calls KSBDArena(api, camp). A run is five
 * battles a round, the fifth against a boss: a short rest and XP after each battle, a
 * long rest and a climb in Tier after the boss, and a bigger foe budget every round.
 * It ends when the whole party falls.
 *
 * A run is a campaign run (play-campaign.js) with one scene, the next battle, and
 * `arena`: { n: battles won, wave: the battle the scene is for, heroes, used: foes met
 * lately, floor: the last floor, last: what the last battle brought, over, at }. So the party,
 * Wounds, saving, resuming and friends in the room work as in a campaign. It's kept
 * with the campaigns' progress, under the id "k:arena".
 *
 * heroes are copies: { "c:ar-...": { build, snap, up, left } }. build is the character
 * creator's own save and snap the numbers it works out from it, the same shape as in
 * its roster. up is a climb still to make, left what the creator says there is to pick.
 * Only the creator can work a character out, so its page is opened in a frame: out of
 * sight to start a run, to climb and to spend XP for the player, and over the screen
 * when they spend it themselves. window.KSBDArenaLink is what the two pages share.
 *
 * XP goes into UI.setup.xp like any quick-start hero's (play-items.js), so a player's
 * own character sheet never changes. UI.setup.hp is the quarters of the bar a hero
 * has after a short rest (beyond-combat.md, Recovery); no entry means full.
 *
 * The best runs are saved under "ksbd-play-arena-v1": { id: { id, name, n, T, at } }.
 * Test: tools/play-fights/arena.js. Balance: tools/play-fights/arena-runs.js.
 */
window.KSBDArena = function (api, camp) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, HEROES = api.HEROES, BASE = api.BASE, FOES = api.FOES, ROMAN = api.ROMAN, FIGHTS = api.FIGHTS, MAPS = api.MAPS, NET = api.NET, BAG = api.BAG;
  var ID = "k:arena", BEST = "ksbd-play-arena-v1", ROUND = 5, KEY = /^c:ar-[\w-]{1,60}$/;
  // XP for each battle of a round, by the hero's Tier. A round at a Tier pays what a hero
  // usually earns there before the next (trees.md): 25 by Tier II, 62 by III, 100 by IV, 150 by V.
  var PAY = { 1: [2, 2, 2, 2, 5], 2: [6, 7, 7, 7, 10], 3: [7, 7, 7, 7, 10], 4: [9, 9, 9, 9, 14], 5: [9, 9, 9, 9, 14] };
  // foe points for each battle past one a hero, for a party of four, and what each round adds
  // (STEP, and LATE more from round 5 on: there the heroes have stopped climbing)
  var ASK = [-1, -0.5, 0, 0.5, 1], STEP = 0.5, LATE = 1;
  // the creator's quick-start templates in order, with the Conviction trigger nearest each hero's own
  var READY = { cutter: [0, "declared"], monk: [1, "avenge"], boss: [2, "fell"], angel: [3, "protect"], white: [4, "signature"], hunter: [5, "fell"] };

  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function int(x, a, b) { x = Math.round(+x); return isFinite(x) ? Math.max(a, Math.min(b, x)) : a; }
  function many(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function any(l) { return l[Math.floor(Math.random() * l.length)]; }

  // ------------------------------------------------------------ the floors
  // The arena is rebuilt between battles. Each floor is drawn as rows of hexes:
  var HEX = {
    ".": { name: "Sand", t: "straw" },
    ",": { name: "Bloody sand", t: "blood" },
    "o": { name: "Pillar", t: "stone", feats: [{ type: "cover", name: "Broken pillar", grade: "heavy" }], prop: "face" },
    "b": { name: "Barricade", t: "straw", feats: [{ type: "cover", name: "Barricade", grade: "light" }], prop: "railing" },
    "r": { name: "Rubble", t: "stone", feats: [{ type: "difficult", name: "Rubble" }], prop: "rubbish" },
    "h": { name: "Block", t: "stone", feats: [{ type: "high", name: "Stone block" }], prop: "stair" },
    "s": { name: "Spikes", t: "stone", feats: [{ type: "hazard", name: "Spikes", dmg: 2 }] },
    "~": { name: "Flooded pit", t: "water", feats: [{ type: "hazard", name: "Flooded pit", dmg: 2, tags: ["hindering"], immune: ["rog", "canallan"] }] },
    "=": { name: "Planks", t: "plank" },
    "f": { name: "Fire pit", t: "stone", feats: [{ type: "hazard", name: "Fire pit", dmg: 2, tags: ["lingering"], ev: "fire" }] },
    "m": { name: "Smoke", t: "straw", feats: [{ type: "conceal", name: "Smoke" }], prop: "smoke" },
    "g": { name: "Gate", t: "stone", prop: "door" }
  };
  var FLOORS = [
    ["The Broken Pillars", ["..o...", "g..r.g", ".o..o.", "g.r..g", "...o.."]],
    ["The Spiked Floor", [".b..b.", "g.s..g", "..hs..", "g..s.g", ".b..b."]],
    ["The Drowned Floor", [".~~~~.", "g=..=g", "~.bb.~", "g=..=g", ".~~~~."]],
    ["The Fire Pits", ["..m.b.", "g.f..g", ".m..m.", "g..f.g", ".b.m.."]]
  ];
  var FINAL = ["The Champion's Floor", [".b.o.b.", "g..,..g", ".o,h,o.", "g..,..g", ".b.o.b."]];
  function floorMap(f) {
    var m = { bg: "wall", grid: [f[1][0].length, f[1].length], zones: [], pcs: [], foes: [] }, W = m.grid[0];
    f[1].forEach(function (row, y) {
      row.split("").forEach(function (c, x) {
        var id = "h" + x + "_" + y, z = Object.assign({ id: id, h: [x, y] }, copy(HEX[c]));
        z.name += " " + "ABCDEFG"[x] + (y + 1); m.zones.push(z);
        if (c === "g") m[x ? "foes" : "pcs"].push(id);
      });
    });
    [1, 3].forEach(function (y) { m.foes.push("h" + (W - 2) + "_" + y); m.pcs.push("h1_" + y); });
    // nobody starts in the spikes
    ["pcs", "foes"].forEach(function (k) { m[k] = m[k].filter(function (id) { return !m.zones.some(function (z) { return z.id === id && (z.feats || []).some(function (q) { return q.type === "hazard"; }); }); }); });
    return MAPS.clean(m);
  }

  // ------------------------------------------------------------ the run
  function run() { var r = camp.run(); return r && r.arena ? r : null; }
  function roundOf(n) { return Math.floor(n / ROUND) + 1; }
  function step(n) { return n % ROUND + 1; }
  function place(n) { return "Round " + roundOf(n) + ", " + (step(n) === ROUND ? "the boss" : "battle " + step(n) + " of " + ROUND); }
  function keys() { var r = run(); return r ? Object.keys(r.arena.heroes) : []; }
  function wounds(k) { return (UI.setup.wounds || {})[k] || 0; }
  function standing() { return keys().filter(function (k) { return HEROES[k] && wounds(k) < 4; }); }
  function clean(a) {
    var o = { n: int(a.n, 0, 9999), wave: int(a.wave, -1, 9999), heroes: {}, used: (Array.isArray(a.used) ? a.used : []).filter(function (k) { return typeof k === "string" && k.length < 60; }).slice(-30), floor: int(a.floor, -1, 9), over: a.over === true, at: +a.at || 0, last: null };
    if (isObj(a.heroes)) Object.keys(a.heroes).slice(0, 4).forEach(function (k) {
      var h = a.heroes[k]; if (!KEY.test(k) || !isObj(h) || !isObj(h.build) || !isObj(h.snap) || !h.snap.name) return;
      var l = isObj(h.left) ? h.left : {};
      o.heroes[k] = { build: h.build, snap: h.snap, up: h.up === true, left: { abilities: int(l.abilities, 0, 9), mastery: int(l.mastery, 0, 1) } };
    });
    if (isObj(a.last)) o.last = { n: int(a.last.n, 0, 9999), xp: String(a.last.xp || "").slice(0, 200), boss: a.last.boss === true, climbed: int(a.last.climbed, 0, 5) };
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

  // ------------------------------------------------------------ who comes through the gate
  function party() { var ks = standing(); return { n: Math.max(1, ks.length), T: ks.reduce(function (m, k) { return Math.max(m, HEROES[k].T || 1); }, 1) }; }
  // points to spend on foes: a small party gets a smaller share of the extra, but a Lone Hero's grows faster
  function budget(n, p) { return Math.max(1, p.n + ASK[n % ROUND] * (p.n + 1) / 5 + (STEP * (roundOf(n) - 1) + LATE * Math.max(0, roundOf(n) - 5)) * (p.n === 1 ? 5 : p.n) / 4); }
  // the boss: a Legend if the party is up to one, else an elite, else the best single foe there is
  function boss(B, p, used) {
    function ok(kinds, loose) {
      return FIGHTS.catalogue().filter(function (k) {
        var f = FOES[k], c = FIGHTS.cost(k, p);
        return !f.own && !f.pairOf && k !== "face-door" && kinds.indexOf(f.kind) >= 0 && c <= B && f.T >= p.T && f.T <= p.T + 1 && (loose || used.indexOf(k) < 0);
      });
    }
    var l = [["Legend"], ["elite"], ["Legend", "elite"], ["standard"]].reduce(function (got, k, i) { return got.length ? got : ok(k, i === 2); }, []);
    // the dearest come first, so later rounds bring worse
    var top = l.reduce(function (m, k) { return Math.max(m, FIGHTS.cost(k, p)); }, 0);
    l = l.filter(function (k) { return FIGHTS.cost(k, p) === top; });
    return l.length ? any(l) : "king";
  }
  function wave(n, used, p) {
    var B = budget(n, p), end = step(n) === ROUND, b = end ? boss(B, p, used) : "", start = b ? [[b, 1]] : [], late = roundOf(n) > 2;
    // a roll can leave points over when nothing left is cheap enough: keep the fullest of a few
    var foes = null, most = -1;
    for (var i = 0; i < 8 && most < B - 0.5; i++) {
      var l = FIGHTS.roll(late || end ? "deadly" : step(n) === 4 ? "hard" : "standard", { p: p, B: B, skip: used, start: start, cap: p.n + (late ? 1 : 0) + (b ? 1 : 0) }), c = FIGHTS.total(l, p);
      if (c > most) { foes = l; most = c; }
    }
    return { foes: foes, boss: b };
  }
  // the battle the scene is for, made when it's needed: after the climb, so foes match the new Tier
  function ready() {
    var r = run(); if (!r || r.arena.over) return;
    var a = r.arena; if (a.wave === a.n || climbing()) return;
    var p = party(), w = wave(a.n, a.used, p), i = Math.floor(Math.random() * FLOORS.length), f;
    if (i === a.floor) i = (i + 1) % FLOORS.length;
    f = w.boss ? FINAL : FLOORS[i]; if (!w.boss) a.floor = i;
    r.scenes = [{ id: "w" + a.n, t: "fight", title: place(a.n), text: "", gm: "", cards: [], to: "", lose: "", src: "own",
      fb: FIGHTS.clean({ name: place(a.n), foes: w.foes, map: "arena", own: { name: f[0], map: floorMap(f) }, lvl: "standard" }) }];
    r.i = 0; r.trail = []; r.res = {}; delete r.snap;
    a.wave = a.n; a.used = a.used.concat(w.foes.map(function (e) { return e[0]; })).slice(-10);
    camp.arrive();
  }

  // ------------------------------------------------------------ the creator, in a frame
  var frame = null, kit = null, waiting = null, busy = "", wrong = "";
  function creatorUrl() { return (api.APP ? root.getAttribute("data-creator") || "creator/" : "../../app/creator/") + "?arena"; }
  function link() { return window.KSBDArenaLink || (window.KSBDArenaLink = { open: false, xp: [], saved: saved, close: close, ready: function (k) { kit = k; if (waiting) waiting(k); } }); }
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
  function load(k, key) { link().xp = BAG.entries(key); return k.load(run().arena.heroes[key].build); }
  function put(key, p) {
    var r = run(); if (!r || !p || !p.snap) return;
    var h = r.arena.heroes[key]; h.build = p.build; h.snap = p.snap; h.left = p.todo;
    regear();
  }
  var opened = "";
  function saved(p) { if (opened && run()) { put(opened, p); api.saveSetup(); } }
  function spend(key) {
    var from = document.activeElement;
    work("Opening the character builder…", function (k) { load(k, key); opened = key; link().open = true; k.show(); }).then(function (ok) {
      if (!ok) return;
      frame.classList.add("kp-arshow"); frame.removeAttribute("aria-hidden"); frame.tabIndex = 0; document.documentElement.classList.add("kp-arlock"); frame.focus();
    });
    if (from && from.blur) from.blur();
  }
  function close() {
    var key = opened; opened = ""; link().open = false;
    frame.classList.remove("kp-arshow"); frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1; document.documentElement.classList.remove("kp-arlock");
    api.saveSetup(); api.render();
    var b = root.querySelector('[data-arena="spend"][data-id="' + key + '"]') || root.querySelector('[data-cmd="start"]'); if (b) b.focus({ preventScroll: true });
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

  // ------------------------------------------------------------ starting one
  function team() { var p = UI.setup.party || {}; return Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && HEROES[k] && !HEROES[k].net; }); }
  // the creator's save for one of the player's own characters: in the roster, or still open in the creator
  function buildOf(k) {
    var c = api.roster()[k.slice(2)], s; if (c && isObj(c.build)) return c.build;
    try { s = JSON.parse(localStorage.getItem("ksbd-creator-v1") || "null"); } catch (e) { s = null; }
    return s && c && s.name === c.name && s.discipline === c.disc ? s : null;
  }
  function lacking() { return team().filter(function (k) { return api.isCustom(k) && !buildOf(k); }); }
  function start() {
    var ks = team().slice(0, UI.setup.mode === "solo" ? 1 : 4), was = copy(UI.setup.party), mode = UI.setup.mode, conv = UI.setup.convOn || {}, heroes = {}, seats = {}, on = {}, xp = {};
    if (!ks.length || lacking().length) return Promise.resolve(false);
    return work("Opening the gates…", function (k) {
      ks.forEach(function (key) {
        var own = api.isCustom(key), t = own ? null : READY[HEROES[key].base || key], id = "c:ar-" + (own ? key.slice(2) : HEROES[key].base || key).replace(/[^\w-]/g, "").slice(0, 60), p;
        if (own) { xp[id] = BAG.entries(key); link().xp = xp[id]; p = k.load(buildOf(key)); on[id] = conv[key]; }
        else { link().xp = []; p = k.template(t[0], BASE[key].name); on[id] = t[1]; }
        heroes[id] = { build: p.build, snap: p.snap, up: false, left: p.todo }; seats[id] = was[key];
      });
      camp.leave();
      UI.setup.convOn = UI.setup.convOn || {}; Object.keys(on).forEach(function (id) { if (on[id]) UI.setup.convOn[id] = on[id]; else delete UI.setup.convOn[id]; });
      api.dropCamp(ID);
      camp.seat({ id: ID, v: 1, at: Date.now(), name: "The arena", about: "", scenes: [], i: 0, xp: 0, res: {}, trail: [], arena: { n: 0, wave: -1, heroes: heroes, used: [], floor: -1, last: null, over: false, at: Date.now() } }, { party: seats, mode: mode, xp: xp });
      regear(); ready(); UI.arenaPick = false; api.saveSetup();
      if (api.tab) api.tab("fight");
    });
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
  function over(how) {
    var r = run(), a = r.arena; if (a.over) return;
    if (how !== "win") { end(); return; }
    var b = a.n % ROUND, last = { n: a.n, boss: b === ROUND - 1, climbed: 0 }, got = {};
    standing().forEach(function (k) { var n = PAY[int(HEROES[k].T, 1, 5)][b]; got[n] = 1; BAG.give([k], n, "The arena, " + place(a.n).toLowerCase()); });
    last.xp = Object.keys(got).join(" or ");
    a.n++;
    keys().forEach(function (k) { delete a.heroes[k].build.adv; }); // what was bought before this battle is locked now
    if (last.boss) {
      api.restUp(false); UI.setup.hp = {}; UI.setup.scars = {}; UI.setup.seen = {};
      Object.keys(UI.setup.packs || {}).forEach(function (k) { if (isObj(UI.setup.packs[k])) { UI.setup.packs[k].gone = []; UI.setup.packs[k].paled = false; } });
      keys().forEach(function (k) { var T = HEROES[k].T || 1; if (T < 5 && wounds(k) < 4) { a.heroes[k].up = true; last.climbed = Math.max(last.climbed, T + 1); } });
    } else shortRest();
    a.last = last;
    if (standing().length) ready(); else end();
  }
  function records() { var o; try { o = JSON.parse(localStorage.getItem(BEST) || "{}"); } catch (e) { o = null; } return isObj(o) ? Object.keys(o).map(function (k) { return o[k]; }).filter(function (x) { return isObj(x) && +x.n > 0; }).sort(function (x, y) { return y.n - x.n || x.at - y.at; }) : []; }
  function end() {
    var r = run(), a = r.arena, l; a.over = true; delete r.snap;
    if (!a.n || NET.guest) return;
    var rec = { id: "r" + (a.at || Date.now()).toString(36), n: a.n, T: keys().reduce(function (m, k) { return Math.max(m, (HEROES[k] || {}).T || 1); }, 1), name: keys().map(function (k) { return a.heroes[k].snap.name; }).join(", "), at: Date.now() };
    l = records().filter(function (x) { return x.id !== rec.id; }).concat(rec).sort(function (x, y) { return y.n - x.n; }).slice(0, 10);
    var o = {}; l.forEach(function (x) { o[x.id] = x; });
    try { localStorage.setItem(BEST, JSON.stringify(o)); } catch (e) { /* no storage */ }
  }

  // ------------------------------------------------------------ the screens
  function btn(what, text, cls, more) { return '<button type="button" class="kp-btn' + (cls ? " " + cls : "") + '" data-arena="' + what + '"' + (more || "") + (busy ? " disabled" : "") + ">" + text + "</button>"; }
  function status() { return busy ? '<p class="kpar-busy" role="status"><i></i>' + esc(busy) + "</p>" : wrong ? '<p class="kpf-warn" role="alert">⚠ ' + esc(wrong) + "</p>" : ""; }
  function bestHtml(n) {
    var l = records().slice(0, n);
    return l.length ? "<h4>Best runs</h4><ol class=\"kpar-best\">" + l.map(function (x) { return "<li><b>" + many(int(x.n, 0, 9999), "battle") + " won</b>, fell in round " + roundOf(int(x.n, 0, 9999)) + ' <span class="kp-hint">' + esc(String(x.name || "").slice(0, 200)) + ", Tier " + (ROMAN[int(x.T, 1, 5)]) + "</span></li>"; }).join("") + "</ol>" : "";
  }
  function picking() { return !!UI.arenaPick && !run() && !NET.guest; }
  // before a run: the ordinary party screen, with this in place of the fight picker
  function introHtml() {
    var no = lacking(), up = team().filter(function (k) { return HEROES[k].base && HEROES[k].T > 1; }), own = team().some(api.isCustom);
    return '<h3>2. The arena</h3><div class="kpc"><h2 class="kpc-title">The arena</h2><div class="kpc-prose"><p>Fight wave after wave until your whole party falls. The floor is rebuilt for every battle.</p></div>' +
      "<ul class=\"kpar-rules\"><li><b>Between battles:</b> a short rest, and XP you can spend at once. HP climbs to the next quarter, and Wounds stay.</li><li><b>Every fifth battle is a boss.</b> Then comes a long rest: full HP, one Wound cleared, and everyone climbs a Tier.</li><li><b>Each round is harder</b> than the one before.</li></ul>" +
      '<p class="kp-hint">The arena uses copies. ' + (own ? "Nothing that happens there changes your own character sheets." : "Your one-off fights and campaigns keep their own Wounds and XP.") + (up.length ? " Quick-start heroes all start at Tier I here." : "") + "</p>" +
      (no.length ? '<p class="kpf-warn">⚠ ' + esc(no.map(function (k) { return HEROES[k].name; }).join(", ")) + (no.length > 1 ? " were" : " was") + ' saved before the arena was built, so it can\'t level them yet. Open them once in the <a href="' + esc(api.creator) + '">character creator</a> and come back.</p>' : "") + status() + bestHtml(5) + "</div>";
  }
  function introGo() { return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="start"' + (busy || !team().length || lacking().length ? " disabled" : "") + ">Enter the arena</button>"; }
  function track(a) {
    var at = a.over ? -1 : a.n % ROUND, done = a.n % ROUND, h = "";
    for (var i = 0; i < ROUND; i++) h += '<li class="' + (i < done ? "kpar-won" : i === at ? "kpar-now" : "") + (i === ROUND - 1 ? " kpar-boss" : "") + '"' + (i === at ? ' aria-current="step"' : "") + "><span>" + (i === ROUND - 1 ? "Boss" : i + 1) + "</span></li>";
    return '<ol class="kpar-track" aria-label="Battles this round">' + h + "</ol>";
  }
  function quarters(k) { var q = (UI.setup.hp || {})[k]; return Math.min(q || 4, 4 - wounds(k)); }
  function barHtml(k) {
    var q = quarters(k), w = wounds(k), h = "";
    for (var i = 0; i < 4; i++) h += '<i class="' + (i < q ? "kpar-hp" : i >= 4 - w ? "kpar-wd" : "") + '"></i>';
    return '<span class="kpar-bar" role="img" aria-label="HP: ' + q + " of 4 quarters" + (w ? ", " + many(w, "Wound") : "") + '">' + h + "</span>";
  }
  function toPick(k) { var l = run().arena.heroes[k].left || {}, x = BAG.left(k); return [x > 0 ? x + " XP" : "", l.abilities ? many(l.abilities, "free ability").replace("abilitys", "abilities") : "", l.mastery ? "a mastery" : ""].filter(Boolean); }
  function heroesHtml() {
    var ks = keys(), some = ks.filter(function (k) { return wounds(k) < 4 && toPick(k).length; });
    return '<h4>Your heroes</h4><ul class="kpar-team">' + ks.map(function (k) {
      var h = HEROES[k], out = wounds(k) >= 4, l = toPick(k); if (!h) return "";
      return '<li class="' + (out ? "kpar-out" : "") + '"><div><b>' + esc(h.name) + '</b> <span class="kp-pill">Tier ' + ROMAN[h.T] + "</span>" + (wounds(k) ? ' <span class="kp-wound">' + (out ? "4 Wounds: out of the run" : many(wounds(k), "Wound")) + "</span>" : "") + "<br>" + barHtml(k) + "</div>" +
        (out ? "" : btn("spend", l.length ? "Spend " + esc(l.join(", ")) : "Look over", "kp-sm" + (l.length ? " kp-main" : ""), ' data-id="' + esc(k) + '" aria-label="' + esc(h.name) + ": " + (l.length ? "spend " + esc(l.join(", ")) : "look over") + '"')) + "</li>";
    }).join("") + "</ul>" + (some.length ? "<p>" + btn("auto", "Spend it all for me", "kp-sm") + ' <span class="kp-hint">The computer buys more of what each hero already knows.</span></p>' : "");
  }
  function lastWords(l) {
    return (l.boss ? "The boss is down." : "Battle won.") + " " + (l.xp ? "+" + l.xp + " XP each. " : "") + (l.boss ? "A long rest: full HP, and one Wound cleared from each hero." + (l.climbed ? " Everyone climbs to Tier " + ROMAN[l.climbed] + "." : "") : "A short rest: HP climbs to the next quarter.");
  }
  var sure = false;
  function setupHtml() {
    var r = run(), a = r.arena, s = camp.scene();
    if (a.over) return '<h3>2. The arena</h3><div class="kpc kpar"><h2 class="kpc-title">The run is over</h2><p>' + (a.n ? "The party won <b>" + many(a.n, "battle") + "</b> and fell in round " + roundOf(a.n) + "." : "The party fell in its first battle.") + "</p>" + status() + bestHtml(10) + '<div class="kp-row kpc-nav">' + btn("leave", "Leave the arena") + "</div></div>";
    var p = party(), fb = s && a.wave === a.n && s.fb;
    return '<h3>2. The arena</h3><div class="kpc kpar"><h2 class="kpc-title">' + esc(place(a.n)) + "</h2>" + track(a) +
      (a.last ? '<p class="kpar-last" role="status">' + esc(lastWords(a.last)) + "</p>" : "") + status() + heroesHtml() +
      (fb ? "<h4>Next through the gate</h4><div class=\"kpc-fight\">" + MAPS.thumb(MAPS.clean(fb.own.map)) + "<div><b>" + esc(fb.own.name) + '</b><p class="kp-hint">' + esc(FIGHTS.names(fb.foes)) + "</p></div></div>" : busy ? "" : "<p>" + btn("retry", "Go on", "kp-main") + "</p>") +
      (p.n < keys().length ? '<p class="kp-hint">Fewer foes come for a smaller party' + (p.n === 1 ? ", and a hero alone fights as a Lone Hero" : "") + ".</p>" : "") +
      '<div class="kp-row kpc-nav">' + btn("leave", "Leave for now") + btn("quit", sure ? "End this run for good?" : "End the run", sure ? "kpf-sure" : "") + "</div></div>";
  }
  function mine() { var f = api.saved(); return !!(f && f.camp && f.camp.id === ID); }
  function goHtml() {
    var a = run().arena;
    if (a.over) return '<button type="button" class="kp-btn kp-main" data-campgo data-arena="new">New run</button>';
    if (mine()) return '<button type="button" class="kp-btn kp-main" data-campgo data-cmd="resume">Back to the battle</button>';
    return '<button type="button" class="kp-btn kp-main" data-cmd="start"' + (busy || a.wave !== a.n || !standing().length ? " disabled" : "") + ">" + (step(a.n) === ROUND ? "Face the boss" : "Open the gate") + "</button>";
  }
  function overHtml(how, small) { return '<button type="button" class="kp-btn kp-main' + (small ? " kp-sm" : "") + '" data-cmd="setup">' + (how === "win" ? "Rest and go on" : "The run is over") + "</button>"; }
  // the party step during a run: who plays them, and their bags
  function partyHtml(convRow) {
    return '<h3>1. Your party</h3><p class="kp-hint">These are copies for the arena. Your own characters, and what your other fights left them with, stay as they were.</p><div class="kp-heroes">' + keys().filter(function (k) { return HEROES[k]; }).map(function (k) {
      var h = HEROES[k], v = UI.setup.party[k] || "ai";
      return '<div class="kp-hero"><div><b>' + esc(h.name) + "</b>, " + esc(h.title) + ' <span class="kp-pill">Tier ' + ROMAN[h.T] + "</span>" + (wounds(k) ? ' <span class="kp-wound">' + (wounds(k) >= 4 ? "4 Wounds: out of the run" : many(wounds(k), "Wound")) + "</span>" : "") + "<br>" + barHtml(k) + '<p class="kp-hint">' + esc(h.disc) + " · " + esc(h.path) + " Path · " + esc(h.gear) + "</p><p>" + BAG.pill(k) + "</p>" + convRow(k) + "</div>" +
        '<div class="kp-seg">' + [["me", NET.host && v === "me" && NET.seat(k) !== NET.me ? NET.name(NET.seat(k)) : "You"], ["ai", "AI"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + (v === o[0] ? " kp-on" : "") + '" data-party="' + esc(k) + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>"; }).join("") + "</div></div>";
    }).join("") + "</div>";
  }
  function lobby() {
    var r = run(), a = r.arena;
    return { ways: [], check: null, map: null, room: "", said: "", bag: [], find: "", name: r.name, at: a.over ? "The run is over" : place(a.n), title: a.over ? "The run is over" : place(a.n), text: a.over ? many(a.n, "battle") + " won." : a.last ? lastWords(a.last) : "Fight until the whole party falls.", fight: !a.over && a.wave === a.n, tier: false };
  }
  // for the title screen: how the run stands, or the best there's been
  function note() {
    var r = camp.runOf(ID), l = records()[0];
    return r && r.arena && !r.arena.over ? place(r.arena.n) : l ? "Best: " + many(int(l.n, 0, 9999), "battle") + " won" : "Waves of foes until you fall";
  }

  // ------------------------------------------------------------ what the buttons do
  function open() {
    if (NET.guest) return;
    var r = camp.runOf(ID);
    sure = false; wrong = "";
    if (r && r.arena && Object.keys(r.arena.heroes).length) { if (!run()) camp.enter(ID); UI.arenaPick = false; toSetup("fight"); if (!run().arena.over) climb(); }
    else { camp.leave(); UI.arenaPick = true; toSetup("party"); }
  }
  function toSetup(tab) { UI.screen = "setup"; UI.modal = null; if (api.tab) api.tab(tab); api.render(); }
  function forget() { if (mine()) api.dropFight(); camp.leave(); api.dropCamp(ID); regear(); }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-arena]"), what = b && b.dataset.arena, was = sure; if (!b || b.disabled) { if (sure && !b) sure = false; return; }
    sure = false;
    if (what === "open") open();
    else if (busy) return;
    else if (what === "start") start();
    else if (what === "cancel") { UI.arenaPick = false; api.render(); }
    else if (what === "spend") spend(b.dataset.id);
    else if (what === "auto") spendFor(standing());
    else if (what === "retry") { if (climbing()) climb(); else { ready(); api.saveSetup(); api.render(); } }
    else if (what === "leave") { if (run() && run().arena.over) forget(); else camp.leave(); UI.arenaPick = false; UI.screen = api.APP ? "title" : "setup"; api.render(); }
    else if (what === "new") { forget(); UI.arenaPick = true; toSetup("party"); }
    else if (what === "quit") {
      if (!was) { sure = true; api.render(); var q = root.querySelector('[data-arena="quit"]'); if (q) q.focus({ preventScroll: true }); return; }
      if (mine()) api.dropFight(); end(); api.saveSetup(); api.render();
    }
  });

  return { run: run, clean: clean, register: register, over: over, climb: climb, picking: picking, introHtml: introHtml, introGo: introGo, setupHtml: setupHtml, goHtml: goHtml, overHtml: overHtml, partyHtml: partyHtml, lobby: lobby, note: note, open: open, start: start, spendFor: spendFor, standing: standing, wave: wave, budget: budget, busy: function () { return busy; },
    // one of its heroes, as friends' browsers need it
    snapOf: function (k) { var r = run(); return r && r.arena.heroes[k] ? r.arena.heroes[k].snap : null; }, isKey: function (k) { return KEY.test(k); } };
};
