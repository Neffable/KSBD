/* KSBD play mode: the screens before a fight, in three looks (docs/app/ only).
 *
 * "steps": Party, Foes and Map, one after the other, each tab saying what's picked.
 * "faces": both sides stand on the map at the top, with the cards to pick from below.
 * "board": party, map and foes side by side; the lists open over them.
 * The player picks one in the options ("Setup screens"). Ordinary single fights, and the party
 * and rules before an arena run (arena() below: no foes or map to pick, and the Classic Arena's
 * red marks). Campaigns, a run in progress and a friend's copy of a shared fight keep the plain
 * tabs in play-game.js.
 *
 * play.js still writes its one long page first. draw() takes from it what isn't laid out anew
 * (the options, the shared fight, rests, a fight in progress), so a control added there turns
 * up here too. Cards use the same data- attributes as that page, so play.js and play-fights.js
 * do the work when one is tapped; data-ks is for what belongs only to these screens.
 * Styles: play-setup.css. Test: tools/play-fights/setup-looks.js.
 */
window.KSBDSetup = function (A) {
  "use strict";
  var esc = A.esc, UI = A.UI, root = A.root, HEROES = A.HEROES, FOES = A.FOES, F = A.FIGHTS, P = F.parts, MAPS = A.MAPS;
  var KEY = "ksbd-play-setup-look", LOOKS = [["steps", "Three steps", "Party, foes and map, one at a time"], ["faces", "Face to face", "Both sides on the map, with the cards below"], ["board", "One board", "Party, map and foes at once"]];
  var look = "steps", info = null, keep = {}, last = "", fresh = false, seen = {};
  try { var v0 = localStorage.getItem(KEY); if (LOOKS.some(function (l) { return l[0] === v0; })) look = v0; } catch (e) { /* no storage */ }
  var SAYS = {}; try { SAYS = JSON.parse(document.getElementById("ksbd-play-says").textContent); } catch (e2) { /* a site built without it */ }

  var PATHS = { Iron: ["#91c8f8", "shield"], Edge: ["#f0447c", "crescent-blade"], Breath: ["#b4e46a", "lotus-flower"], Art: ["#ad86fa", "third-eye"] };
  var ABOUT = {
    bridge: "A narrow deck over deep water. Railings and a toll booth give cover.", alley: "Small and tight. A lamp sets the alley on fire from round 3.",
    hollows: "A small butchery with carcasses to hide behind. Fire from round 3.", praman: "Stalls for cover, a crowd to push through, and a long drop.",
    oscar: "A short deck in the sky. Anyone pushed off it falls.", nightout: "A busy street full of cover. From round 4 the road itself is deadly.",
    pearl: "A big gambling hall with plenty of places to hide.", prison: "Slow going on every hex, round one open shaft.",
    hell71: "A theatre with a high balcony. The curtains burn from round 3.", pursuers: "By far the largest map, with rooftops and a drop into the Void."
  };

  // ------------------------------------------------------------ the setting
  function on() { return !UI.setup.camp && !A.CAMP.run() && !A.CAMP.arena.run() && !A.NET.guest && !A.TUT.on; }
  // choosing who goes into the arena: "fight" is then the arena's own page
  function arena() { return A.CAMP.arena.picking(); }
  function row() {
    if (!on()) return "";
    return '<div class="kp-row kp-speed"><span>Setup screens</span>' + LOOKS.map(function (l) { return '<button type="button" class="kp-btn kp-sm' + (l[0] === look ? " kp-on" : "") + '" aria-pressed="' + (l[0] === look) + '" data-setupset="' + l[0] + '" title="' + l[2] + '">' + l[1] + "</button>"; }).join("") + "</div>";
  }
  function set(v) {
    if (!LOOKS.some(function (l) { return l[0] === v; })) return;
    look = v; try { localStorage.setItem(KEY, v); } catch (e) { /* no storage */ }
  }

  // ------------------------------------------------------------ what's picked
  function team() { var p = UI.setup.party || {}; return Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && HEROES[k]; }); }
  function solo() { return UI.setup.mode === "solo"; }
  function built() { return UI.setup.enc === "fb"; }
  function ready() { return A.ENCOUNTERS.filter(function (e) { return e.id === UI.setup.enc; })[0] || A.ENCOUNTERS.filter(function (e) { return e.id === "bridge"; })[0]; }
  // a set fight's foes for this many heroes: [[key, how many]]
  function foesOf(e, n) {
    var out = [], at = {};
    e.foes.forEach(function (f) { if (f[1] > Math.max(1, n)) return; if (at[f[0]] === undefined) { at[f[0]] = out.length; out.push([f[0], 0]); } out[at[f[0]]][1]++; });
    return out;
  }
  function foes() { return built() ? P.cur().foes.map(function (e) { return [e[0], e[1] * (FOES[e[0]].pairOf ? 2 : 1)]; }) : foesOf(ready(), team().length); }
  function level() { var p = F.party(), b; if (!built()) return ready().level; b = P.cur(); return b.foes.length ? P.levelOf(F.total(b.foes, p), p.n) : ""; }
  function band(l) { l = String(l).replace(/^Tier [IV]+ /, ""); return ["Easy", "Standard", "Hard", "Deadly", "Past Deadly"].indexOf(l); }
  function spot() {
    if (built()) { var b = P.cur(); return P.mapFor(b) || P.mapOf("bridge"); }
    var own = MAPS.byId(UI.setup.map), e = ready();
    return own && own.ok ? { id: own.id, name: own.name, map: own.map, warn: own.warn } : { id: e.id, name: P.MAPNAMES[e.id] || e.name, map: e.map, warn: [], set: true };
  }
  function many(n, one, more) { return n + " " + (n === 1 ? one : more || one + "s"); }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  function roman(t) { return A.ROMAN[t] || t; }
  // "the Broken Bridge" in a sentence; a map of your own keeps its name as it is
  function named(m) { return m.set && !/^(The|Old) /.test(m.name) ? "the " + m.name : m.name.replace(/^The /, "the "); }

  // ------------------------------------------------------------ pictures of people
  function pic(u, crest) {
    var w = A.who(u), mine = w.own;
    if (mine && /^<img/.test(mine)) return '<span class="ks-pic ks-photo">' + mine + "</span>";
    if (mine || !w.key) return '<span class="ks-pic ks-paper"><u>' + (mine || A.icon(crest)) + "</u></span>";
    return '<span class="ks-pic"><img class="ks-cut" src="' + esc(A.base + "models/cut/" + w.key + ".webp") + '" alt="" draggable="false"' + (seen[w.key] ? ' decoding="sync"' : ' loading="lazy" data-cut="' + w.key + '"') + "></span>";
  }
  function heroPic(k) { var h = HEROES[k]; return pic({ side: "pc", key: k, name: h.name, disc: h.disc, tpl: h.base }, A.crestHero(h, k)); }
  function foePic(k) { var f = FOES[k], b = built() && P.cur().looks; return pic({ side: "foe", key: k, name: f.name, def: f, dress: b && b[k] || f.dress }, A.crestFoe(f)); }
  function face(html, foe) { return '<span class="ks-face' + (foe ? " ks-red" : "") + '">' + html + "</span>"; }
  function path(h) { return PATHS[h.path] || ["#d9a94e", "crossed-swords"]; }
  function hue(h) { return ' style="--p:' + path(h)[0] + '"'; }
  function disc(h) { return '<span class="ks-disc">' + A.icon(path(h)[1]) + esc(h.disc) + "</span>"; }

  // ------------------------------------------------------------ pictures of maps
  // Painted once each by play-scene.js, one after the other and only while these screens are
  // open. Until one is ready its hexes show in flat colours.
  var shots = {}, queue = [], busy = false, PAST = 0.55, ids = 0;
  function shot(m, big) {
    var key = JSON.stringify(m.map), s = shots[key];
    if (!s) {
      var e = { map: MAPS.clean(JSON.parse(key)) }; if (m.map.look) e.map.look = m.map.look;
      A.buildMap(e); s = shots[key] = { id: "s" + ++ids, e: e };
    }
    var size = big ? "big" : "small";
    if (!s[size] && !s["ask" + size]) { s["ask" + size] = true; queue.push([s, size]); }
    return s;
  }
  function paintNext() {
    if (busy || !queue.length || UI.screen !== "setup") return;
    queue.sort(function (a, b) { return (a[1] === "big" ? 0 : 1) - (b[1] === "big" ? 0 : 1); });
    var q = queue.shift(), s = q[0];
    busy = A.SCENE.picture && A.SCENE.picture(s.e, PAST, q[1] === "big" ? 130 : 58, function (cv) {
      cv.toBlob(function (b) {
        busy = false; if (b) { s[q[1]] = URL.createObjectURL(b); hang(); }
        paintNext();
      }, "image/jpeg", 0.86);
    });
  }
  function hang() {
    root.querySelectorAll("[data-ksmap]").forEach(function (el) {
      var s = Object.keys(shots).map(function (k) { return shots[k]; }).filter(function (x) { return x.id === el.dataset.ksmap; })[0], url = s && (el.dataset.big && s.big || s.small || s.big);
      if (!url || el.dataset.url === url) return;
      el.dataset.url = url; el.classList.add("ks-inked");
      el.querySelectorAll(".ks-ink").forEach(function (i) { i.style.backgroundImage = "url(" + url + ")"; });
    });
  }
  function hex(z, e, k) {
    var x = z.cx / e.hw, y = z.cy / e.hw, a = 0.5 * k, b = e.hh / e.hw / 2 * k;
    return [[x, y - b], [x + a, y - b / 2], [x + a, y + b / 2], [x, y + b], [x - a, y + b / 2], [x - a, y - b / 2]].map(function (p) { return p[0].toFixed(3) + "," + p[1].toFixed(3); }).join(" ");
  }
  function hazards(z) { return (z.feats || []).filter(function (f) { return f.type === "hazard"; }); }
  function mapPic(m, o) {
    o = o || {};
    var s = shot(m, o.big), e = s.e, W = 1000 / e.hw, H = e.H / e.hw, w = o.big ? 0.035 : 0.05;
    function start(z, c) { return '<polygon points="' + hex(z, e, 0.86) + '" fill="' + c + '55" stroke="' + c + '" stroke-width="' + w + '"/><circle cx="' + z.cx / e.hw + '" cy="' + z.cy / e.hw + '" r=".2" fill="' + c + '" stroke="#120c0b" stroke-width=".035"/>'; }
    function cross(z) {
      var x = z.cx / e.hw, y = z.cy / e.hw, d = 0.12, l = "M" + (x - d) + " " + (y - d) + "L" + (x + d) + " " + (y + d) + "M" + (x + d) + " " + (y - d) + "L" + (x - d) + " " + (y + d), now = hazards(z).some(function (f) { return !f.from; });
      return '<polygon points="' + hex(z, e, 0.9) + '" fill="#ffb02e22" stroke="#ffb02e" stroke-width="' + w * 0.7 + '"' + (now ? "" : ' stroke-dasharray=".1 .08"') + '/><path d="' + l + '" stroke="#120c0b" stroke-width=".13"/><path d="' + l + '" stroke="#ffb02e" stroke-width=".07"/>';
    }
    return '<span class="ks-map' + (o.big ? " ks-big" : "") + '" data-ksmap="' + s.id + '"' + (o.big ? ' data-big="1"' : "") + '><i class="ks-ink"></i>' + (o.big ? '<i class="ks-ink ks-sharp"></i>' : "") +
      (o.bare ? "" : '<svg viewBox="' + [-PAST, -PAST, W + 2 * PAST, H + 2 * PAST].join(" ") + '" preserveAspectRatio="xMidYMid ' + (o.big ? "meet" : "slice") + '" aria-hidden="true">' +
      e.Z.map(function (z) { return '<polygon class="ks-hex" points="' + hex(z, e, 1) + '" fill="' + MAPS.FLAT[z.t] + '"/>'; }).join("") +
      e.Z.map(function (z) { return e.map.pcs.indexOf(z.id) >= 0 ? start(z, "#3fd6c2") : e.map.foes.indexOf(z.id) >= 0 ? start(z, "#ff5a42") : hazards(z).length ? cross(z) : ""; }).join("") + "</svg>") + "</span>";
  }
  function facts(m) {
    var Z = shot(m).e.Z;
    function n(t) { return Z.filter(function (z) { return (z.feats || []).some(function (f) { return f.type === t; }); }).length; }
    return '<span class="ks-facts">' + [many(Z.length, "hex", "hexes"), n("cover") && n("cover") + " with cover", n("high") && n("high") + " high ground", n("conceal") && n("conceal") + " to hide in", n("hazard") && n("hazard") + " dangerous"].filter(Boolean).map(function (t) { return "<span>" + t + "</span>"; }).join("") + "</span>";
  }
  function about(m) { return m.set ? ABOUT[m.id] || "" : "A map of your own."; }
  var MAPKEY = '<p class="ks-key"><span><i style="--c:#3fd6c2"></i>You start here</span><span><i style="--c:#ff5a42"></i>Foes start here</span><span><em>✕</em>Dangerous</span><span><em class="ks-later">✕</em>Dangerous later</span></p>';

  // ------------------------------------------------------------ buttons
  function btn(attrs, label, cls, isOn) { return '<button type="button" class="kp-btn kp-sm' + (cls ? " " + cls : "") + (isOn ? " kp-on" : "") + '"' + (isOn === undefined ? "" : ' aria-pressed="' + !!isOn + '"') + " " + attrs + ">" + label + "</button>"; }
  function seg(label, opts) { return '<span class="ks-seg" role="group" aria-label="' + esc(label) + '">' + opts.map(function (o) { return '<button type="button"' + (o[2] ? ' class="ks-on"' : "") + ' aria-pressed="' + !!o[2] + '" ' + o[0] + ">" + o[1] + "</button>"; }).join("") + "</span>"; }
  function go(tab, label, cls) { return btn('data-game="tab" data-k="' + tab + '"', label, cls); }
  function more(k, name) { return '<button type="button" class="ks-i" data-ks="info" data-k="' + esc(k) + '" aria-label="About ' + esc(name) + '" title="About ' + esc(name) + '">i</button>'; }

  // ------------------------------------------------------------ heroes
  // what heroRow() in play.js says about them besides who they are: Wounds, Halo, Debt, their bag, Scars
  function extras(k) {
    var d = document.createElement("div"), o = { now: "", bag: "", scars: "", forget: "", notes: "", check: "", bad: false }; d.innerHTML = A.heroRow(k);
    var c = d.querySelector(".kpar-check"); if (c) { o.check = c.outerHTML; o.bad = c.matches(".kpar-bad"); } // the Classic Arena
    d.querySelectorAll(".kp-hero > div:first-child > *").forEach(function (x) {
      if (x.matches(".kp-wound, [data-paydebt]") || x.matches(".kp-pill") && !/^Tier /.test(x.textContent)) o.now += x.outerHTML;
      else if (x.matches(".kp-scars")) o.scars = x.outerHTML;
      else if (x.matches(".kp-forget")) o.forget = x.outerHTML;
      else if (x.querySelector("[data-bag]")) o.bag = x.innerHTML;
      else if (x.matches(".kp-hint")) o.notes += "<p>" + x.innerHTML + "</p>";
    });
    var ai = d.querySelector('[data-party][data-v="me"]'); o.you = ai ? ai.innerHTML : "You";
    return o;
  }
  function slots() { var t = team(); while (t.length < (solo() ? 1 : 4)) t.push(""); return t; }
  function who(k, x) { var v = UI.setup.party[k]; return seg("Who plays " + HEROES[k].name, [['data-party="' + k + '" data-v="me"', x.you, v === "me"], ['data-party="' + k + '" data-v="ai"', "Computer", v === "ai"]]); }
  function out(k) { return '<button type="button" class="ks-x" data-party="' + k + '" data-v="off" aria-label="Take ' + esc(HEROES[k].name) + ' out" title="Take out">✕</button>'; }
  function scarred(k, x) { return x.scars ? btn('data-ks="info" data-k="' + esc(k) + '"', x.scars.split("<li>").length > 2 ? x.scars.split("<li>").length - 1 + " Scars" : "1 Scar") : ""; }
  // the Classic Arena: a mark by everyone in the party, and what to put right for whoever can't go in
  function mark(k, x) { return x.check ? btn('data-ks="info" data-k="' + esc(k) + '"', x.bad ? "✗ Not allowed" : /kpar-legal/.test(x.check) ? "✓ Legal" : "Checking…", "ks-mark" + (x.bad ? " ks-bad" : /kpar-legal/.test(x.check) ? " ks-legal" : "")) : ""; }
  function fixes() {
    if (!arena()) return "";
    return team().map(function (k) { var x = extras(k); return x.bad ? '<section class="ks-fix"><h3>' + esc(HEROES[k].name) + "</h3>" + x.check + "</section>" : ""; }).join("");
  }
  function slot(k) {
    if (!k) return '<div class="ks-slot ks-none"><span class="ks-plus">+</span><span class="ks-tx"><b>Pick a hero</b><small>' + (solo() ? "One hero against them all" : "Up to four") + "</small></span></div>";
    var h = HEROES[k], x = extras(k);
    return '<div class="ks-slot"' + hue(h) + ">" + heroPic(k) + '<div class="ks-tx"><h3>' + esc(h.name) + "</h3>" + disc(h) + who(k, x) + '<div class="ks-now">' + mark(k, x) + x.now + scarred(k, x) + x.bag + "</div></div>" + more(k, h.name) + out(k) + "</div>";
  }
  function heroCard(k, full) {
    var h = HEROES[k], is = team().indexOf(k) >= 0, x = A.isCustom(k) || arena() ? extras(k) : { now: "" }, no = !is && full && !team().some(function (t) { return !A.isCustom(t) && !A.isCustom(k) && (HEROES[t].base || t) === (h.base || k); });
    return '<div class="ks-hero' + (is ? " ks-in" : no ? " ks-no" : "") + '"' + hue(h) + '><button type="button" class="ks-hit" data-party="' + esc(k) + '" data-v="' + (is ? "off" : "me") + '" aria-pressed="' + is + '" aria-label="' + (is ? "Take " + esc(h.name) + " out" : "Add " + esc(h.name)) + '"' + (no ? ' disabled title="The party is full"' : "") + "></button>" + heroPic(k) +
      '<div class="ks-tx"><h3>' + esc(h.name) + "</h3>" + disc(h) + "<small>" + esc(h.title) + (A.isCustom(k) ? " · Tier " + roman(h.T || 1) : "") + "</small><p>" + esc(SAYS[h.disc] || "") + "</p>" + (x.now ? '<div class="ks-now">' + x.now + "</div>" : "") + (x.check && !(is && x.bad) ? x.check : "") + "</div>" + (is ? '<span class="ks-tick">In the party</span>' : "") + more(k, h.name) + "</div>";
  }
  function heroPane(o) {
    var s = UI.setup, T = arena() ? 1 : Math.max(1, Math.min(3, +s.qsTier || 1)), full = !solo() && team().length >= 4, keys = Object.keys(HEROES);
    var mine = keys.filter(A.isCustom).sort(function (a, b) { return (HEROES[b].saved || 0) - (HEROES[a].saved || 0); });
    var own = '<div class="ks-hd"><h2>Your characters</h2>' + o.maker + "</div>" + o.tidy + (mine.length ? '<div class="ks-heroes">' + mine.map(function (k) { return heroCard(k, full); }).join("") + "</div>" : "");
    return '<div class="ks-pane" data-keep="heroes">' + (full ? '<p class="ks-say">Your party is full. To swap someone in, take someone out first.</p>' : "") + (look === "board" ? "" : fixes()) + (mine.length ? own : "") + '<div class="ks-hd"><h2>Quick-start heroes</h2>' + (arena() ? "" : seg("Tier", [1, 2, 3].map(function (t) { return ['data-qstier="' + t + '"', "Tier " + roman(t), t === T]; }))) + "</div>" +
      '<div class="ks-heroes">' + A.templateKeys().filter(function (k) { return (HEROES[k].T || 1) === T; }).map(function (k) { return heroCard(k, full); }).join("") + "</div>" + (mine.length ? "" : own) + "</div>";
  }
  function partyTools(o) {
    return '<div class="ks-tools">' + seg("Play", [['data-playmode="party"', "A party", !solo()], ['data-playmode="solo"', "Solo", solo()]]) + (look === "steps" ? o.mode : "") + o.rest + "</div>";
  }

  // ------------------------------------------------------------ foes
  function kind(f) { return cap(P.kindName(f)); }
  function step(k, n) { var b = P.cur(), f = FOES[k]; return '<span class="ks-step"><button type="button" data-kpf="less" data-k="' + k + '" aria-label="One fewer ' + esc(f.name) + '">−</button><b>' + n + "</b>" + (F.single(f) ? "" : '<button type="button" data-kpf="more" data-k="' + k + '" aria-label="One more ' + esc(f.name) + '"' + (P.full(b) ? " disabled" : "") + ">+</button>") + "</span>"; }
  function foeRow(e) {
    var k = e[0], f = FOES[k];
    return '<div class="ks-row">' + foePic(k) + '<div class="ks-tx"><h3>' + esc(f.name) + "</h3><small>Tier " + roman(f.T) + " · " + esc(kind(f)) + (f.role ? " · " + esc(f.role) : "") + "</small></div>" + (built() ? '<div class="ks-rt">' + step(k, e[1]) + "<small>" + P.points(F.cost(k, F.party()) * (f.pairOf ? 1 : e[1])) + "</small></div>" : '<b class="ks-x2">' + (e[1] > 1 ? "×" + e[1] : "") + "</b>") + more(k, f.name) + "</div>";
  }
  function foeRows() { var l = foes(); return l.length ? '<div class="ks-rows">' + l.map(foeRow).join("") + "</div>" : '<div class="ks-slot ks-none"><span class="ks-plus">+</span><span class="ks-tx"><b>No foes yet</b><small>Add some from the cards, or roll a random fight</small></span></div>'; }
  function foeCard(k, b, p) {
    var f = FOES[k], has = b.foes.filter(function (e) { return e[0] === k; })[0], no = P.full(b) || has && F.single(f);
    return '<div class="ks-foe' + (has ? " ks-in" : "") + '"><button type="button" class="ks-hit" data-kpf="more" data-k="' + k + '" aria-label="Add ' + esc(f.name) + '"' + (no ? " disabled" : "") + "></button>" + foePic(k) + "<h4>" + esc(f.name) + "</h4><small>" + esc(kind(f)) + (f.role ? " · " + esc(f.role) : "") + '</small><span class="ks-cost"><i>Tier ' + roman(f.T) + "</i>" + P.points(F.cost(k, p)) + '</span><b class="ks-add" aria-hidden="true">' + (has ? "×" + (f.pairOf ? 2 : has[1]) : "+") + "</b>" + more(k, f.name) + "</div>";
  }
  function foeGrid() {
    var b = P.cur(), p = F.party(), ks = P.listed();
    return '<p class="ks-say" role="status">' + (ks.length ? many(ks.length, "foe") + (P.full(b) ? ". The map is full: " + P.MAXFOES + " is the most it takes." : "") : "No foe matches.") + '</p><div class="ks-foes">' + ks.map(function (k) { return foeCard(k, b, p); }).join("") + "</div>";
  }
  function encCard(e) {
    var n = team().length, is = !built() && ready().id === e.id, fs = foesOf(e, n);
    return '<button type="button" class="ks-enc kp-enc' + (is ? " ks-in" : "") + '" data-enc="' + e.id + '" aria-pressed="' + is + '">' + mapPic({ map: e.map }, { bare: true }) + '<span class="ks-crowd">' + fs.slice(0, 4).map(function (f) { return foePic(f[0]); }).join("") + "</span><b>" + esc(e.name) + '</b><span class="ks-lv ks-l' + band(e.level) + '">' + esc(e.level) + "</span><span>" + esc(e.text) + "</span><small>" + esc(fs.map(function (f) { return (f[1] > 1 ? f[1] + " × " : "") + FOES[f[0]].name; }).join(", ")) + "</small></button>";
  }
  function source() { return seg("Fight", [['data-enc="' + esc(UI.setup.lastEnc || "bridge") + '"', "Ready-made fights", !built()], ['data-enc="fb"', "Build your own", built()]]); }
  function foePane() {
    return '<div class="ks-hd">' + source() + (built() ? btn('data-mon="open"', "Enemy builder") : '<span class="ks-say">The foes suit the size of your party.</span>') + "</div>" + (built() ? P.findHtml() : "") +
      '<div class="ks-pane ks-' + (built() ? "list" : "sets") + '" data-keep="' + (built() ? "list" : "sets") + '">' + (built() ? foeGrid() : '<div class="ks-encs">' + A.ENCOUNTERS.map(encCard).join("") + "</div>") + "</div>";
  }
  function tier() {
    var s = UI.setup, T = A.fightTier();
    return '<div class="kp-row kp-mode"><span>Fight Tier</span>' + btn('data-tierset="0"', "Party's (" + roman(T) + ")", "", !+s.tier) + [1, 2, 3, 4, 5].map(function (t) { return btn('data-tierset="' + t + '"', roman(t), "", +s.tier === t); }).join("") + "</div>";
  }
  // five bands, as wide as what each allows. In a fight of your own, tapping one aims for it
  function meter() {
    var p = F.party(), b = built() && P.cur(), is = band(level()), from = 0;
    return '<div class="ks-meter" role="group" aria-label="Difficulty">' + P.LEVELS.concat([["", "Past Deadly"]]).map(function (l, i) {
      var to = l[0] ? P.budget(l[0], p.n) : from, w = Math.max(1.3, Math.min(2.2, to - from)); from = to;
      var aim = b && b.lvl === l[0], cls = "ks-b" + i + (i === is ? " ks-on" : "") + (aim ? " ks-aim" : ""), inside = "<u></u><span>" + l[1] + "</span>";
      return b && l[0] ? '<button type="button" class="' + cls + '" style="flex:' + w + ' 1 0" data-kpf="lvl" data-k="' + l[0] + '" aria-pressed="' + aim + '" aria-label="Aim for ' + l[1] + '" title="Aim for ' + l[1] + '">' + inside + "</button>" : '<div class="' + cls + '" style="flex:' + w + ' 1 0">' + inside + "</div>";
    }).join("") + "</div>";
  }
  function says() { var l = level(); return l ? 'This fight is <b class="ks-lv ks-l' + band(l) + '">' + esc(l) + "</b>" : "Pick some foes"; }
  function why() {
    if (!built()) return A.fightTier() > 1 ? "Foes of a lower Tier are brought up to Tier " + roman(A.fightTier()) + "." : "";
    var b = P.cur(), p = F.party(), L = P.LEVELS.filter(function (l) { return l[0] === b.lvl; })[0];
    return "<b>" + P.points(F.total(b.foes, p)) + "</b> of foes. " + L[1] + " is up to " + P.points(P.budget(b.lvl, p.n)) + " for " + (p.n > 1 ? many(p.n, "hero", "heroes") : "one hero") + " at Tier " + roman(p.T) + ".";
  }
  function roll() { return built() ? btn('data-kpf="roll"', "🎲 Roll a random fight", "kp-main") : ""; }
  function foeTools(o) {
    var b = built() && P.cur();
    return '<div class="ks-tools">' + (b ? (b.foes.length ? P.notes(b, F.party()) : []).map(function (t) { return '<p class="kpf-warn">⚠ ' + esc(t) + "</p>"; }).join("") + P.savedHtml(b) + P.keepHtml(b) : tier()) + o.foesBy + "</div>";
  }

  // ------------------------------------------------------------ maps
  function mapCard(m) {
    var at = spot(), is = at.id === m.id, own = !built();
    return '<button type="button" class="ks-mc' + (is ? " ks-in" : "") + '" aria-pressed="' + is + '" ' + (own ? 'data-mapset="' + (m.set ? "" : esc(m.id)) + '"' : 'data-kpf="map" data-k="' + esc(m.id) + '"') + ">" + mapPic(m) + "<b>" + esc(m.name) + "</b><span>" + esc(about(m)) + "</span></button>";
  }
  function maps() {
    var mine = MAPS.all().filter(function (m) { return m.ok; }).map(function (m) { return P.mapOf(m.id); }), e = ready();
    return built() ? mine.concat(Object.keys(P.MAPNAMES).map(P.mapOf)) : [{ id: e.id, name: P.MAPNAMES[e.id] || e.name, map: e.map, set: true }].concat(mine);
  }
  function mapPane() {
    return '<div class="ks-hd"><h2>' + (built() ? "Pick a map" : "This fight's map, or one of yours") + "</h2>" + btn('data-mapset="build"', MAPS.all().length ? "Build and edit maps" : "Build a map") + "</div>" +
      '<div class="ks-pane" data-keep="maps"><div class="ks-maps">' + maps().map(mapCard).join("") + "</div>" + (built() ? "" : '<p class="ks-say">A ready-made fight keeps its own map, or moves to one you built. To use any of the ten maps, build your own fight.</p>') + "</div>";
  }
  function mapWarn() {
    var m = spot(), lost = built() && !P.mapFor(P.cur());
    return (lost ? ["That map is gone or can't be played any more, so the fight will use the Broken Bridge."] : []).concat(m.warn && m.warn.length ? [m.warn.join(" ")] : [], !built() && !m.set ? ["Things that happen on the fight's own map, such as fires starting, are left out."] : []).map(function (t) { return '<p class="kpf-warn">⚠ ' + esc(t) + "</p>"; }).join("");
  }
  function mapSide(change) {
    var m = spot();
    return mapPic(m, { big: true }) + '<div class="ks-mapsays"><div><h2>' + esc(m.name) + "</h2><p>" + esc(about(m)) + "</p></div>" + (change ? go("map", "Change map") : "") + "</div>" + facts(m) + MAPKEY + mapWarn();
  }

  // ------------------------------------------------------------ the arena, before a run
  function pit() { return { map: A.CAMP.arena.floor(0, 0), name: "The arena" }; }
  function arenaPane(o) { return '<div class="ks-pane ks-arena" data-keep="arena">' + o.arena + "</div>"; }
  function last1() { return FOES["solomon-david"] ? '<div class="ks-st ks-them">' + foePic("solomon-david") + "<u></u><h4>Solomon David</h4><small>After five rounds</small></div>" : ""; }
  function arenaTabs(tab) { return [["party", "Heroes"], ["fight", "The arena"]].map(function (t) { return '<button type="button" data-game="tab" data-k="' + t[0] + '"' + (t[0] === tab ? ' class="ks-on" aria-current="step"' : "") + ">" + A.crestUi(t[0]) + t[1] + "</button>"; }).join(""); }

  // ------------------------------------------------------------ the three looks
  function foeSide(o) { return '<div class="ks-side" data-keep="side"><div class="ks-hd"><h2>' + says() + "</h2>" + roll() + "</div>" + meter() + (why() ? '<p class="ks-say">' + why() + "</p>" : "") + foeRows() + foeTools(o) + "</div>"; }
  var DRAW = {
    steps: function (tab, o) {
      if (tab === "party") return '<div class="ks-slots ks-n' + slots().length + '">' + slots().map(slot).join("") + "</div>" + partyTools(o) + heroPane(o);
      if (arena()) return arenaPane(o);
      return '<div class="ks-two">' + (tab === "fight" ? foeSide(o) : '<div class="ks-side" data-keep="side">' + mapSide() + "</div>") + '<div class="ks-main">' + (tab === "fight" ? foePane() : mapPane()) + "</div></div>";
    },
    faces: function (tab, o) {
      // on a phone there's only room for the figures: tapping one opens its card, which has the switches
      function tap(k, x) { return '<button type="button" class="ks-hit ks-tap" data-ks="info" data-k="' + esc(k) + '" aria-label="' + esc(x.name) + '"></button>'; }
      function us(k) {
        if (!k) return '<div class="ks-st ks-none"><span class="ks-plus">+</span><u></u><h4>Pick a hero</h4></div>';
        var h = HEROES[k], x = extras(k);
        return '<div class="ks-st">' + tap(k, h) + out(k) + more(k, h.name) + heroPic(k) + "<u></u><h4>" + esc(h.name) + "</h4>" + who(k, x) + (x.now || x.bag || x.scars || x.check ? '<div class="ks-now">' + mark(k, x) + x.now + scarred(k, x) + x.bag + "</div>" : "") + "</div>";
      }
      function them(e) { var f = FOES[e[0]]; return '<div class="ks-st ks-them">' + tap(e[0], f) + more(e[0], f.name) + foePic(e[0]) + "<u></u><h4>" + esc(f.name) + "</h4>" + (built() ? step(e[0], e[1]) : "<small>" + (e[1] > 1 ? "×" + e[1] : esc(kind(f))) + "</small>") + "</div>"; }
      if (arena()) return '<div class="ks-stage">' + mapPic(pit(), { bare: true, big: true }) + '<div class="ks-us"><h5>Your side</h5><div>' + slots().map(us).join("") + '</div></div><div class="ks-mid">' + o.mode + '</div><div class="ks-foeside"><h5>At the end</h5><div>' + last1() + "</div></div></div>" +
        '<div class="ks-tray"><div class="ks-trayh"><nav class="ks-tabs" aria-label="Setup">' + arenaTabs(tab) + "</nav>" + (tab === "party" ? partyTools(o) : "") + '</div><div class="ks-main">' + (tab === "party" ? heroPane(o) : arenaPane(o)) + "</div></div>";
      var fs = foes(), m = spot();
      return '<div class="ks-stage">' + mapPic(m, { bare: true, big: true }) + '<div class="ks-us"><h5>Your side</h5><div>' + slots().map(us).join("") + "</div></div>" +
        (tab === "map" ? '<div class="ks-mid ks-mapmid">' + mapPic(m, { big: true }) + "<h2>" + esc(m.name) + "</h2>" + MAPKEY + "</div>" : '<div class="ks-mid"><h2>' + says() + "</h2>" + meter() + (why() ? '<p class="ks-say">' + why() + "</p>" : "") + roll() + "</div>") +
        '<div class="ks-foeside"><h5>Foes</h5><div>' + (fs.length ? fs.map(them).join("") : '<div class="ks-st ks-them ks-none"><span class="ks-plus">+</span><u></u><h4>Add a foe</h4></div>') + "</div></div></div>" +
        '<div class="ks-tray"><div class="ks-trayh"><nav class="ks-tabs" aria-label="Setup">' + [["party", "Heroes"], ["fight", "Foes"], ["map", "Map"]].map(function (t) { return '<button type="button" data-game="tab" data-k="' + t[0] + '"' + (t[0] === tab ? ' class="ks-on" aria-current="step"' : "") + ">" + A.crestUi(t[0]) + t[1] + "</button>"; }).join("") + "</nav>" + (tab === "party" ? partyTools(o) : tab === "fight" ? foeTools(o) : facts(m)) + "</div>" +
        '<div class="ks-main">' + (tab === "party" ? heroPane(o) : tab === "fight" ? foePane() : mapWarn() + mapPane()) + "</div></div>";
    },
    board: function (tab, o) {
      var n = team().length, ar = arena(), fs = ar ? [] : foes(), b = !ar && built() && P.cur();
      function cols(k) { return '<section class="ks-col" data-keep="' + k + 'col">' + (k === "party" ? '<div class="ks-hd"><h2>Your party</h2><small>' + n + " of " + (solo() ? 1 : 4) + "</small>" + (tab === "board" ? go("party", "Change heroes") : "") + "</div>" + slots().map(slot).join("") + fixes() + partyTools(o) : '<div class="ks-hd"><h2>Foes</h2><small>' + (b ? P.points(F.total(b.foes, F.party())) : fs.length ? esc(ready().name) : "") + "</small>" + (tab === "board" ? go("fight", "Change foes") : "") + "</div>" + foeRows() + foeTools(o)) + "</section>"; }
      function mid() { return '<div class="ks-hd"><h2>' + says() + "</h2>" + roll() + "</div>" + meter() + (why() ? '<p class="ks-say">' + why() + "</p>" : ""); }
      if (ar && tab !== "party") return '<div class="ks-board ks-ar">' + cols("party") + '<section class="ks-col ks-cmid" data-keep="midcol">' + o.mode + arenaPane(o) + "</section></div>";
      if (tab === "board") return '<div class="ks-board">' + cols("party") + '<section class="ks-col ks-cmid" data-keep="midcol">' + mid() + mapSide(true) + "</section>" + cols("fight") + "</div>";
      var title = { party: "Pick your heroes", fight: "Pick the foes", map: "The map" }[tab];
      return '<div class="ks-board ks-open"><section class="ks-drawer" aria-label="' + title + '"><div class="ks-hd"><h2>' + title + "</h2>" + go("board", "Done", "kp-main") + "</div>" + (tab === "party" ? heroPane(o) : tab === "fight" ? foePane() : mapPane()) + '</section><div class="ks-over">' + (tab === "party" ? cols("party") : tab === "fight" ? '<div class="ks-mtop">' + mid() + "</div>" + cols("fight") : '<section class="ks-col ks-cmid" data-keep="midcol">' + mapSide() + "</section>") + "</div></div>";
    }
  };

  // ------------------------------------------------------------ the bar at the bottom, and a closer look at someone
  function foot(start) {
    if (arena()) return arenaFoot(start);
    var t = team(), fs = foes(), n = fs.reduce(function (s, e) { return s + e[1]; }, 0), m = spot(), l = level(), el = document.createElement("footer");
    var me = t.filter(function (k) { return UI.setup.party[k] === "me"; }).map(function (k) { return HEROES[k].name; }), ai = t.filter(function (k) { return UI.setup.party[k] === "ai"; }).map(function (k) { return HEROES[k].name; });
    var miss = !t.length ? "Pick a hero first" : !fs.length ? "Add a foe first" : "";
    el.className = "kg-foot ks-foot";
    el.innerHTML = '<div class="ks-faces"><span class="kg-team">' + t.map(function (k) { return face(heroPic(k)); }).join("") + "</span>" + (t.length && fs.length ? "<em>vs</em>" : "") + "<span>" + fs.slice(0, 4).map(function (e) { return face(foePic(e[0]), true); }).join("") + (fs.length > 4 ? "<small>+" + (fs.length - 4) + "</small>" : "") + "</span></div>" +
      '<div class="ks-sum"><b>' + (miss && !t.length ? "No heroes yet" : cap(t.length === 1 ? "one hero" : t.length + " heroes")) + (fs.length ? " against " + (n === 1 ? "one foe" : n + " foes") : "") + " on " + esc(named(m)) + "</b><small>" + (A.NET.host || !t.length ? "" : (me.length ? "You play " + esc(list(me)) + ". " : "") + "The computer plays " + esc(list(ai.concat("the foes"))) + ".") + "</small></div>" + (l ? '<b class="ks-lv ks-l' + band(l) + '">' + esc(l) + "</b>" : "");
    if (start) { start.classList.add("kg-go"); start.disabled = !!miss; if (miss) start.textContent = miss; el.appendChild(start); }
    return el;
  }
  function arenaFoot(start) {
    var t = team(), el = document.createElement("footer");
    function by(v) { return t.filter(function (k) { return UI.setup.party[k] === v; }).map(function (k) { return HEROES[k].name; }); }
    el.className = "kg-foot ks-foot ks-arfoot";
    el.innerHTML = '<div class="ks-faces"><span class="kg-team">' + t.map(function (k) { return face(heroPic(k)); }).join("") + '</span></div><div class="ks-sum"><b>' + (t.length ? cap(t.length === 1 ? "one hero" : t.length + " heroes") + " for the " + (UI.setup.arenaClassic ? "Classic Arena" : "arena") : "No heroes yet") + "</b><small>" +
      (A.NET.host || !t.length ? "" : [by("me").length ? "You play " + esc(list(by("me"))) + "." : "", by("ai").length ? "The computer plays " + esc(list(by("ai"))) + "." : ""].join(" ")) + "</small></div>";
    if (start) { start.classList.add("kg-go"); if (!t.length) start.textContent = "Pick a hero first"; el.appendChild(start); }
    return el;
  }
  function about1(k) {
    var h = HEROES[k], f = FOES[k], x = h && extras(k), b = !arena() && built() && P.cur(), has = f && b && b.foes.some(function (e) { return e[0] === k; });
    if (!h && !f) return "";
    return '<div class="ks-over1" data-ks="shut"><section class="ks-about' + (b ? " kpf" : "") + '" data-keep="about" role="dialog" aria-label="' + esc((h || f).name) + '"' + (h ? hue(h) : "") + '><div class="ks-hd"><h2>' + esc((h || f).name) + '</h2><button type="button" class="ks-x" data-ks="shut" aria-label="Close">✕</button></div>' + (h ? heroPic(k) : foePic(k)) +
      '<div class="ks-atx">' + (h ? "<p>" + esc(h.title) + " · Tier " + roman(h.T || 1) + "</p>" + disc(h) + "<p>" + esc(SAYS[h.disc] || "") + "</p>" + (team().indexOf(k) >= 0 ? '<div class="kp-row">' + who(k, x) + btn('data-party="' + esc(k) + '" data-v="off"', "Take out") + "</div>" : "") + x.notes + (x.now || x.bag ? '<div class="ks-now">' + x.now + x.bag + "</div>" : "") + x.scars + x.check + (x.forget ? "<p>" + x.forget + "</p>" : "")
        : '<p class="ks-say">Tier ' + roman(f.T) + " · " + esc(kind(f)) + (f.role ? " · " + esc(f.role) : "") + (f.where ? " · " + esc(f.where) : "") + "</p>" + (b ? '<div class="kp-row">' + (has ? step(k, foes().filter(function (e) { return e[0] === k; })[0][1]) : btn('data-kpf="more" data-k="' + k + '"', "Add to the fight", "kp-main")) + "</div>" : "") + P.gapNote(f) + P.block(k) + (has ? P.lookHtml(k, b) : "")) + "</div></section></div>";
  }

  // ------------------------------------------------------------ putting it on the page
  // el: what play.js just drew. Gives back the tab it ended up on
  function draw(el, tab) {
    var ar = arena();
    if (look !== "board" && tab === "board") tab = "party";
    if (ar && tab === "map" || ar && look === "board" && tab === "fight") tab = first();
    if (["party", "fight", "map", "friends", "options", "board"].indexOf(tab) < 0) tab = first();
    var box = el.querySelector(".kp-setup"), at = "party", o = { rest: "", tidy: "", maker: "", foesBy: "", mode: "", arena: "" }, inMode = false, secs = { friends: [], options: [] }, resume = box.querySelector(".kp-resume"), start = box.querySelector('[data-cmd="start"], [data-campgo]');
    Array.prototype.slice.call(box.children).forEach(function (c) {
      if (c.tagName === "H3") at = c.id === "kp-together" ? "friends" : /^2/.test(c.textContent) ? "fight" : /^3/.test(c.textContent) ? "options" : "party";
      if (secs[at]) { if (c.tagName !== "H3" || at === "friends") secs[at].push(c); return; }
      if (at === "fight" && ar) { if (c.tagName !== "H3") o.arena += c.outerHTML; return; }
      if (at === "fight") { if (c.matches(".kp-foesby")) o.foesBy = c.outerHTML + (c.nextElementSibling && c.nextElementSibling.matches(".kp-hint") ? c.nextElementSibling.outerHTML : ""); return; }
      if (c.matches(".kpar-mode")) inMode = true; else if (c.matches(".kp-mode")) inMode = false;
      if (inMode) { o.mode += c.outerHTML; return; } // open or Classic, and what that asks
      if (c === resume || c.matches("h3, h4, .kp-heroes, .kp-mode")) return;
      var link = c.querySelector('a[href*="creator"]');
      if (link) { o.maker = '<span class="ks-say">' + (box.querySelector(".kp-heroes [data-party^='c:']") ? "" : "None yet. ") + '<a href="' + esc(link.getAttribute("href")) + '">Make one in the character creator</a></span>'; return; }
      if (c.querySelector("[data-tidy], [data-tidypick]") || c.matches(".kp-tidy")) { o.tidy += c.outerHTML; return; }
      if (/^(The creator's six|The same six)/.test(c.textContent)) return;
      var say = c.querySelector(".kp-say"); if (say) say.remove();
      if (c.textContent.trim()) o.rest += c.outerHTML;
    });
    if (o.mode) o.mode = '<div class="ks-armode">' + o.mode + "</div>";
    if (start) start.remove();
    box.className = "kp-setup ks ks-look-" + look + " ks-at-" + tab; box.textContent = "";
    if (resume) box.appendChild(resume);
    var two = tab === "friends" || tab === "options";
    if (!two) { var w = document.createElement("div"); w.className = "ks-body"; w.innerHTML = DRAW[look](tab, o); box.appendChild(w); }
    Object.keys(secs).forEach(function (k) {
      var d = document.createElement("section"); d.className = "kg-sec kg-sec-" + k; d.hidden = k !== tab; d.dataset.keep = k;
      if (k === "options") d.insertAdjacentHTML("beforeend", "<h2>Options</h2>");
      secs[k].forEach(function (c) { d.appendChild(c); });
      if (look !== "steps") d.insertAdjacentHTML("afterbegin", "<p>" + go(first(), ar ? "‹ Back to the arena" : "‹ Back to the fight", "kp-main") + "</p>");
      box.appendChild(d);
    });
    // Friends and Options sit in the header
    var top = el.querySelector(".kpa-top");
    top.insertAdjacentHTML("beforeend", '<span class="kp-sp"></span>' + [["friends", "Friends"], ["options", "Options"]].map(function (t) { return '<button type="button" class="ks-top' + (t[0] === tab ? " ks-on" : "") + '" data-game="tab" data-k="' + t[0] + '" aria-label="' + t[1] + '">' + A.crestUi(t[0]) + "<span>" + t[1] + "</span></button>"; }).join(""));
    if (look === "steps") {
      var n = team().length, nf = ar ? 0 : foes().reduce(function (s, e) { return s + e[1]; }, 0), l = ar ? "" : level(), bar = document.createElement("nav");
      bar.className = "ks-steps"; bar.setAttribute("aria-label", "Setup");
      var p1 = ["party", "Party", n ? n === 1 ? HEROES[team()[0]].name : n + " heroes" : "Nobody yet", n];
      bar.innerHTML = (ar ? [p1, ["fight", "The arena", "How it works", 0]] : [p1, ["fight", "Foes", nf ? many(nf, "foe") + ", " + l.replace(/^Tier [IV]+ /, "") : "None yet", nf], ["map", "Map", spot().name, 1]]).map(function (t, i) {
        return '<button type="button" data-game="tab" data-k="' + t[0] + '"' + (t[0] === tab ? ' class="ks-on" aria-current="step"' : "") + '><i class="' + (t[3] ? "ks-done" : "") + '">' + (t[3] ? "✓" : i + 1) + "</i><span><b>" + t[1] + "</b><small>" + esc(t[2]) + "</small></span></button>";
      }).join("");
      el.insertBefore(bar, el.querySelector(".kpa-scroll"));
    }
    el.classList.add("ks-app", "ks-app-" + look); el.appendChild(foot(start));
    if (info) el.insertAdjacentHTML("beforeend", about1(info));
    var sc = el.querySelector(".kpa-scroll"); sc.dataset.keep = "page";
    if (fresh) keep = {};
    el.querySelectorAll("[data-keep]").forEach(function (x) { x.scrollTop = keep[x.dataset.keep] || 0; });
    fresh = false;
    // the button just pressed keeps the focus, for whoever plays with a keyboard
    if (last && (!document.activeElement || document.activeElement === document.body)) { var f = el.querySelector(last); if (f) f.focus({ preventScroll: true }); }
    hang(); paintNext();
    return tab;
  }
  // a fight of your own changed: true if these screens took care of it. Typing in the search box only redraws the cards
  function changed(parts) {
    if (!on() || UI.screen !== "setup" || !root.querySelector(".ks")) return false;
    var l = root.querySelector(".ks-list");
    if (parts.top === false && l) { l.innerHTML = foeGrid(); l.scrollTop = 0; return true; }
    A.render(); return true;
  }
  function first() { return on() && look === "board" ? "board" : "party"; }

  root.addEventListener("scroll", function (ev) { var k = ev.target.dataset && ev.target.dataset.keep; if (k && ev.target.isConnected) keep[k] = ev.target.scrollTop; }, true);
  root.addEventListener("load", function (ev) { var k = ev.target.dataset && ev.target.dataset.cut; if (k) seen[k] = 1; }, true);
  function shut() { var k = info; info = null; A.render(); var b = root.querySelector('[data-ks="info"][data-k="' + k + '"]'); if (b) b.focus({ preventScroll: true }); }
  root.addEventListener("click", function (ev) {
    if (!root.querySelector(".ks")) { last = ""; info = null; return; }
    var b = ev.target.closest("button"), d = b && b.dataset;
    last = b ? "button" + ["party", "v", "kpf", "k", "game", "ks", "enc", "mapset", "qstier", "playmode", "tierset", "setupset"].filter(function (n) { return d[n] !== undefined && !(n === "v" && d.v === "off"); }).map(function (n) { return "[data-" + n + '="' + d[n] + '"]'; }).join("") : "";
    if (last === "button") last = "";
    var t = ev.target.closest("[data-ks]"); if (!t) return;
    if (t.dataset.ks === "info") { ev.stopPropagation(); info = t.dataset.k; delete keep.about; A.render(); var x = root.querySelector(".ks-about .ks-x"); if (x) x.focus({ preventScroll: true }); }
    else if (t.dataset.ks === "shut" && (t === ev.target || b === t)) { ev.stopPropagation(); shut(); }
  }, true);
  window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && info && root.querySelector(".ks-about")) { ev.stopPropagation(); shut(); } }, true);

  return { row: row, set: set, on: on, draw: draw, changed: changed, first: first, turned: function () { fresh = true; info = null; }, look: function () { return look; } };
};
