/* KSBD play mode: the fight builder.
 *
 * Loaded before play.js, which calls KSBDFights(api). The player picks foes
 * from the compendium, a map and a difficulty, or rolls a random fight.
 * The fight on screen is UI.setup.fb: { id, name, foes: [[key, count]], map, lvl, looks };
 * looks are the models picked for some of the foes here, { key: { m, z } } (LOOKS in play.js);
 * map is a set fight's id or "m:..." for one of the player's own maps.
 * Saved fights live in this browser under "ksbd-play-fights-v1":
 * { "f:...": { id, name, v, at, foes, map, lvl } }.
 * Costs follow "Building a fight" in docs/rules/foes.md.
 */
window.KSBDFights = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, FOES = api.FOES, ROMAN = api.ROMAN, MAPS = api.MAPS, MONS = api.MONS;
  var KEY = "ksbd-play-fights-v1";
  var MAPNAMES = { alley: "Back alley", bridge: "Broken Bridge", hollows: "Butchery in the Hollows", praman: "Market on Hell 71", oscar: "Airship deck", nightout: "Old King's Road", pearl: "The Golden Pearl", prison: "The Prison of Air", hell71: "Pleasure house on Hell 71", pursuers: "Crossroads on the King's Road" };
  // points for each difficulty, for one to five heroes, set so rolled fights reach the targets in foes.md
  // (tools/play-fights/builder.js). Its table asks up to two points less: heroes win more
  // often here than in the mock fights it comes from
  var LEVELS = [["easy", "Easy", [1, 1.5, 3, 4, 5]], ["standard", "Standard", [1.5, 2, 4, 6, 8]], ["hard", "Hard", [2, 3.5, 6, 8, 10]], ["deadly", "Deadly", [2.5, 4.5, 7, 9, 11]]];
  var MAXFOES = 12; // tokens on the map
  var find = { q: "", T: "", kind: "", where: "" }, open = {}, del = null, said = "";

  // ------------------------------------------------------------ the party and the budget
  function party() {
    var p = UI.setup.party || {};
    var on = Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && api.HEROES[k]; });
    return { n: Math.max(1, on.length), T: on.reduce(function (m, k) { return Math.max(m, api.HEROES[k].T || 1); }, 1) };
  }
  function budget(lvl, n) { var L = LEVELS.filter(function (l) { return l[0] === lvl; })[0] || LEVELS[1]; return L[2][Math.min(5, n) - 1] + 2 * Math.max(0, n - 5); }
  function unitCost(f, p) {
    var c = f.cost ? f.cost : f.kind === "mob" ? (f.bodies > 6 ? 2 : 1) : f.kind === "elite" ? 2 : f.kind === "Legend" ? p.n + 2 : 1;
    return c * Math.pow(2, f.T - p.T);
  }
  // one entry's cost: a pair fights together, and some foes bring a mob
  function cost(key, p) {
    var f = FOES[key], c = unitCost(f, p) * (f.pairOf ? 2 : 1);
    ((f.fx || {}).with || []).forEach(function (k) { c += unitCost(FOES[k], p); });
    return c;
  }
  function total(foes, p) { return foes.reduce(function (s, e) { return s + cost(e[0], p) * e[1]; }, 0); }
  function tokens(foes) { return foes.reduce(function (s, e) { var f = FOES[e[0]]; return s + e[1] * ((f.pairOf ? 2 : 1) + ((f.fx || {}).with || []).length); }, 0); }
  function levelOf(c, n) {
    var hit = LEVELS.filter(function (l) { return c <= budget(l[0], n); })[0];
    return hit ? hit[1] : "Past Deadly";
  }
  function num(x) { return x === Math.round(x) ? String(x) : x < 1 ? { 0.5: "½", 0.25: "¼", 0.75: "¾" }[x] || x.toFixed(2) : x.toFixed(2).replace(/\.?0+$/, ""); }
  // someone with a name of their own turns up once
  function single(f) { return !!f.pairOf || f.kind === "Legend" || f.where === "Named characters" || f.key === "king"; }
  function catalogue() { return Object.keys(FOES).filter(function (k) { return FOES[k].list && FOES[k].key === k && !FOES[k].lent && !FOES[k].ragged; }); }

  // ------------------------------------------------------------ the fight on screen
  function clean(b) {
    b = b || {};
    MONS.lend(b.mons);
    var foes = [], seen = {};
    (Array.isArray(b.foes) ? b.foes : []).forEach(function (e) {
      var f = Array.isArray(e) && Object.prototype.hasOwnProperty.call(FOES, e[0]) && FOES[e[0]];
      if (!f || !f.list || seen[e[0]]) return;
      seen[e[0]] = 1; foes.push([e[0], single(f) ? 1 : Math.max(1, Math.min(MAXFOES, Math.round(+e[1]) || 1))]);
    });
    var looks; foes.forEach(function (e) { var o = b.looks && Object.prototype.hasOwnProperty.call(b.looks, e[0]) && api.LOOKS.clean(b.looks[e[0]]); if (o) (looks = looks || {})[e[0]] = o; });
    return { looks: looks, mons: MONS.recs(foes.map(function (e) { return e[0]; })), id: /^f:\w+$/.test(b.id) ? b.id : "", name: String(b.name || "").slice(0, 60), foes: foes, map: String(b.map || "bridge"), lvl: LEVELS.some(function (l) { return l[0] === b.lvl; }) ? b.lvl : "standard", rise: b.rise === true || undefined, tilt: b.tilt ? { cut: Math.max(0, Math.min(40, +b.tilt.cut || 0)), flame: Math.max(0, Math.min(10, +b.tilt.flame || 0)), vigor: Math.max(0, Math.min(20, +b.tilt.vigor || 0)), hush: b.tilt.hush === true, front: b.tilt.front ? String(b.tilt.front).slice(0, 90) : undefined } : undefined, ride: cleanRide(b.ride), own: b.own && b.own.map ? { name: String(b.own.name || "").slice(0, 40), map: MAPS.clean(b.own.map) } : undefined };
  }
  // what a story's fight is about besides beating everybody: see goalStart() in play.js
  function cleanRide(r) {
    if (!r || typeof r !== "object") return undefined;
    var n = function (x) { return Math.max(0, Math.min(12, Math.round(+x) || 0)); }, o = {};
    if (n(r.hold)) o.hold = n(r.hold);
    if (/^\w[\w-]{0,40}$/.test(r.rout)) o.rout = r.rout;
    if (Array.isArray(r.low)) o.low = r.low.map(n).filter(Boolean).slice(0, 6);
    if (Array.isArray(r.waves)) o.waves = r.waves.filter(function (w) { return Array.isArray(w) && /^\w[\w-]{0,40}$/.test(w[1]); }).slice(0, 4).map(function (w) { return [n(w[0]), w[1], Math.max(1, Math.min(4, n(w[2])))]; });
    if (r.end) o.end = String(r.end).replace(/[<>]/g, "").slice(0, 200);
    return o;
  }
  function cur() { return (UI.setup.fb = clean(UI.setup.fb)); }
  // the map picked: a set fight's, or one of your own while it's still there and playable
  function mapOf(id) {
    var own = MAPS.byId(id);
    if (own) return own.ok ? { id: id, name: own.name, map: own.map, warn: own.warn } : null;
    var e = api.ENCOUNTERS.filter(function (x) { return x.id === id; })[0];
    return e ? { id: id, name: MAPNAMES[id] || e.name, map: e.map, warn: [], set: true } : null;
  }
  // a campaign's copy of a fight brings its map along
  function mapFor(b) { return b.own ? { id: b.map, name: b.own.name, map: b.own.map, warn: [] } : mapOf(b.map); }
  function withOwnMap(b) { var m = mapOf(b.map); b = clean(b); if (m && !m.set) b.own = { name: m.name, map: m.map }; return clean(b); }
  function autoName(b) {
    if (!b.foes.length) return "Your fight";
    var top = b.foes.slice().sort(function (a, c) { return cost(c[0], { n: 4, T: 1 }) - cost(a[0], { n: 4, T: 1 }); })[0], m = mapFor(b);
    return FOES[top[0]].name + (b.foes.length > 1 ? " and company" : "") + (m ? ", " + m.name : "");
  }
  function title(b) { return b.name || autoName(b); }
  function names(foes) { return foes.map(function (e) { return (e[1] > 1 ? e[1] + " × " : "") + FOES[e[0]].name; }).join(", "); }
  function shape(x) {
    MONS.lend(x.mons);
    var e = { id: "fb", built: true, name: x.name, text: x.text, level: x.level, tier: x.tier, mapId: x.mapId, map: x.map, foes: x.foes, looks: x.looks, rise: x.rise, tilt: x.tilt, ride: x.ride };
    api.gatherField(e); api.buildMap(e);
    return e;
  }
  // the encounter play.js runs; null when nothing is picked
  function encounter() {
    var b = cur(), p = party(), m = mapFor(b) || mapOf("bridge"), foes = [];
    if (!b.foes.length) return null;
    b.foes.forEach(function (e) { for (var i = 0; i < e[1] * (FOES[e[0]].pairOf ? 2 : 1); i++) foes.push([e[0], 1]); });
    return shape({ name: title(b), text: names(b.foes) + ". " + m.name + ".", level: levelOf(total(b.foes, b.rise ? { n: p.n, T: 1 } : p), p.n), rise: b.rise ? p.T - 1 : 0, tilt: b.tilt, ride: b.ride, tier: p.T, mapId: m.set ? m.id : "", map: JSON.parse(JSON.stringify(m.map)), foes: foes, looks: b.looks });
  }
  // a fight in progress keeps its own copy of the foes and the map
  function pack(e) { return { name: e.name, text: e.text, level: e.level, tier: e.tier, mapId: e.mapId, map: e.map, foes: e.foes, looks: e.looks, rise: e.rise, tilt: e.tilt, ride: e.ride, mons: MONS.recs(e.foes.map(function (f) { return f[0]; })) }; }

  // ------------------------------------------------------------ saved fights
  function read() { var o; try { o = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { o = null; } return o && typeof o === "object" && !Array.isArray(o) ? o : {}; }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function saved() { var o = read(); return Object.keys(o).filter(function (k) { return /^f:\w+$/.test(k) && o[k]; }).map(function (k) { var b = clean(o[k]); b.id = k; b.at = +o[k].at || 0; return b; }).sort(function (a, b) { return b.at - a.at; }); }
  function save() {
    var b = cur(), o = read();
    if (!b.id || !o[b.id]) b.id = "f:" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    b.name = title(b);
    o[b.id] = { id: b.id, name: b.name, v: 1, at: Date.now(), foes: b.foes, map: b.map, lvl: b.lvl, mons: b.mons, looks: b.looks };
    said = write(o) ? "Saved in this browser." : "This browser won't store it.";
  }

  // Someone else's fight, out of a campaign: keep it, its map and its monsters here
  function adopt(b) {
    var o = read(); b = clean(b);
    if (!b.id || o[b.id]) b.id = "f:" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    if (b.own && !MAPS.byId(b.map) && /^m:\w+$/.test(b.map)) MAPS.store({ id: b.map, name: b.own.name, map: b.own.map });
    Object.keys(b.mons || {}).forEach(function (k) { if (FOES[k] && FOES[k].lent) MONS.store(MONS.clean(b.mons[k])); });
    b.name = title(b); o[b.id] = { id: b.id, name: b.name, v: 1, at: Date.now(), foes: b.foes, map: b.map, lvl: b.lvl, mons: b.mons, looks: b.looks }; write(o);
    return b;
  }

  // ------------------------------------------------------------ rolling one
  // Tries a few dozen line-ups and keeps the best: close to the budget, not
  // too many turns for the foes (what drags a fight), and people who belong together.
  function any(list) { return list[Math.floor(Math.random() * list.length)]; }
  function turns(f, p) { return f.kind === "Legend" ? p.n : f.kind === "elite" ? 2 : f.pairOf ? 2 : 1; }
  function pool(p, lvl, skip) {
    var hard = lvl === "hard" || lvl === "deadly";
    return catalogue().filter(function (k) {
      var f = FOES[k], d = f.T - p.T;
      if (skip && skip.indexOf(k) >= 0) return false;
      if (k === "face-door" || f.own) return false; // a door that raises the alarm: no fight on its own
      if (f.T > 5 || d > (hard ? 1 : 0) || d < (p.T > 1 ? -1 : 0)) return false;
      if (f.kind === "Legend" && (!hard || d > 0 && lvl !== "deadly")) return false;
      return true;
    });
  }
  // o, for the arena: { p: the party, B: the budget, cap: turns the foes may have, skip: foes to leave out, start: who is there already,
  // mix: for one or two heroes, whose few points buy a foe or two: no leaning towards mobs, and not `last`, the shape of the wave before.
  // A lone hero who meets two gets a mob for one of them: two of the others beat too many }
  function lineup(foes) { return foes.map(function (e) { return FOES[e[0]].kind + e[1]; }).sort().join(); }
  function roll(lvl, o) {
    o = o || {};
    var p = o.p || party(), B = o.B || budget(lvl, p.n), ks = pool(p, lvl, o.skip), best = null, cap = o.cap || Math.max(2, Math.ceil(B)), start = o.start || [];
    for (var tries = 0; tries < 60; tries++) {
      var foes = start.map(function (e) { return e.slice(); }), left = B - total(start, p), t = start.reduce(function (n, e) { return n + e[1] * turns(FOES[e[0]], p); }, 0), home = start.length ? FOES[start[0][0]].where : null, ok;
      while (foes.length < 4) {
        ok = ks.filter(function (k) {
          var f = FOES[k], has = foes.filter(function (e) { return e[0] === k; })[0];
          return cost(k, p) <= left && tokens(foes.concat([[k, 1]])) <= MAXFOES && t + turns(f, p) <= cap && !(has && single(f)) && !(f.kind === "Legend" && foes.length);
        });
        if (!ok.length) break;
        var near = home && ok.filter(function (k) { return FOES[k].where === home || FOES[k].kin && FOES[k].kin === FOES[foes[0][0]].kin; });
        var k = near && near.length && Math.random() < 0.75 ? any(near) : any(ok), had = foes.filter(function (e) { return e[0] === k; })[0];
        if (had) had[1]++; else foes.push([k, 1]);
        if (!home) home = FOES[k].where;
        left -= cost(k, p); t += turns(FOES[k], p);
      }
      if (!foes.length) continue;
      var led = foes.some(function (e) { return FOES[e[0]].leads || FOES[e[0]].leadAny; }), mob = foes.some(function (e) { return FOES[e[0]].kind === "mob"; });
      var strays = foes.filter(function (e) { return FOES[e[0]].where !== home; }).length;
      var score = -left / B * 6 + (led && !mob ? -0.6 : 0) + (mob && !o.mix ? 0.4 : 0) - (o.mix && lineup(foes) === o.last ? 3 : 0) - (o.mix && p.n === 1 && foes.length > 1 && !mob ? 3 : 0) - strays * 0.3 + (foes.length > 1 ? 0.3 : 0) + Math.random();
      if (!best || score > best.score) best = { score: score, foes: foes };
    }
    return best ? best.foes : [["thugs", 1]];
  }
  function rollInto() {
    var b = cur();
    var own = MAPS.all().filter(function (m) { return m.ok && !m.warn.length; }).map(function (m) { return m.id; });
    b.foes = roll(b.lvl); b.id = ""; b.name = "";
    b.map = any(Object.keys(MAPNAMES).concat(own));
  }

  // ------------------------------------------------------------ drawing it
  function btn(attrs, label, on, cls) { return '<button type="button" class="kp-btn kp-sm' + (on ? " kp-on" : "") + (cls ? " " + cls : "") + '" ' + (on !== undefined ? 'aria-pressed="' + !!on + '" ' : "") + attrs + ">" + label + "</button>"; }
  var SLOT = { sig: "Signature", phase1: "Phase 1", phase2: "Phase 2", phase3: "Phase 3" };
  var MARK = { part: "partly runs", not: "not run" };
  // the stat block's moves, with a mark on any that play mode leaves out
  function moves(f) {
    return f.list.filter(function (m) { return m[3] !== "story" && m[0] !== "note" || m[4]; }).map(function (m) {
      return "<p><b>" + esc(m[1] || "Note") + "</b>" + (m[0] && m[0] !== "note" ? ' <span class="kp-hint">' + esc(SLOT[m[0]] || m[0]) + "</span>" : "") + ": " + esc(m[2]) +
        (m[4] ? ' <span class="kpf-mark kpf-' + (m[3] === "not" ? "not" : "part") + '">' + (MARK[m[3]] || "partly runs") + "</span> <small>" + esc(m[4]) + "</small>" : "") + "</p>";
    }).join("");
  }
  function gaps(f) { return f.list.filter(function (m) { return m[4]; }); }
  function kindName(f) { return f.kind === "mob" ? "mob of " + f.bodies : f.kind; }
  function block(k) {
    var f = FOES[k], a = api.attacks(k);
    return '<div class="kpf-block"><p>Defense ' + f.Def + " · Guard " + f.guard + " · To hit +" + f.hit + " · Damage +" + f.edge + " · Armor " + f.armor + " · " + (f.kind === "mob" ? f.bodies + " bodies, threshold " + f.thr : f.kind === "Legend" ? f.HPper + " HP per hero" : f.HP + " HP") + " · Flame " + (f.F || 0) + "</p>" +
      (a ? "<p><b>Attacks:</b> " + esc(a) + ".</p>" : "") + moves(f) + (MONS.canStart(k) ? "<p>" + btn('data-mon="from" data-id="' + k + '"', "Make your own from this") + "</p>" : f.own && !f.lent ? "<p>" + btn('data-mon="edit" data-id="' + k + '"', "Edit it") + "</p>" : "") + "</div>";
  }
  function pills(f) { return '<span class="kp-pill">Tier ' + ROMAN[f.T] + '</span> <span class="kp-pill">' + esc(kindName(f)) + "</span>" + (f.role ? ' <span class="kp-pill">' + esc(f.role) + "</span>" : ""); }
  function gapNote(f) {
    var g = gaps(f), no = g.filter(function (m) { return m[3] === "not"; }).length, part = g.length - no;
    return g.length ? '<span class="kpf-gap">' + [no ? no + (no > 1 ? " moves" : " move") + " not run" : "", part ? part + (no ? "" : part > 1 ? " moves" : " move") + (part > 1 ? " partly run" : " partly runs") : ""].filter(Boolean).join(", ") + "</span>" : "";
  }
  function points(c) { return num(c) + (c > 1 ? " points" : " point"); }
  function details(k, where) {
    var id = where + k;
    return '<details data-kpfopen="' + id + '"' + (open[id] ? " open" : "") + "><summary>Stat block " + gapNote(FOES[k]) + "</summary>" + (open[id] ? block(k) : "") + "</details>";
  }
  // the model it wears in this fight: one picked here goes before the enemy's own
  function lookHtml(k, b) {
    var id = "m" + k, o = b.looks && b.looks[k];
    return '<details data-kpfopen="' + id + '"' + (open[id] ? " open" : "") + "><summary>Model: " + esc(api.LOOKS.name(o || FOES[k].dress)) + "</summary>" + (open[id] ? api.LOOKS.html('data-look="fb" data-id="' + esc(k) + '"', o || FOES[k].dress) : "") + "</details>";
  }
  function dress(k, patch) {
    var b = cur(); if (!b.foes.some(function (e) { return e[0] === k; })) return;
    b.looks = b.looks || {}; b.looks[k] = Object.assign({}, b.looks[k] || FOES[k].dress, patch); cur(); api.saveSetup(); refresh({});
  }
  function pickedHtml(b, p) {
    if (!b.foes.length) return '<p class="kp-hint">No foes yet. Add some from the list below, or roll a random fight.</p>';
    return b.foes.map(function (e) {
      var k = e[0], f = FOES[k], one = single(f);
      return '<div class="kpf-foe"><div class="kpf-row"><div class="kpf-nm"><b>' + esc(f.name) + "</b> " + pills(f) + ' <span class="kp-hint">' + points(cost(k, p) * e[1]) + "</span></div>" +
        '<div class="kpf-n">' + btn('data-kpf="less" data-k="' + k + '" aria-label="One fewer ' + esc(f.name) + '"', "−") + "<b>" + (f.pairOf ? 2 : e[1]) + "</b>" +
        (one ? "" : btn('data-kpf="more" data-k="' + k + '" aria-label="One more ' + esc(f.name) + '"' + (tokens(b.foes) >= MAXFOES ? " disabled" : ""), "+")) + "</div></div>" + details(k, "p") + lookHtml(k, b) + "</div>";
    }).join("");
  }
  function notes(b, p) {
    var out = [], st = 0, up = [], c = total(b.foes, p);
    b.foes.forEach(function (e) { var f = FOES[e[0]]; if (f.kind === "standard") st += e[1] * (f.pairOf ? 2 : 1); if (f.T - p.T >= 2) up.push(f.name); });
    if (c > budget("deadly", p.n)) out.push("This is past a Deadly budget. Expect to lose.");
    if (up.length) out.push(up.join(", ") + (up.length > 1 ? " are" : " is") + " two or more Tiers above your party. Scale will cost you every hit.");
    if (st > p.n) out.push("More than one standard foe for each hero makes a fight long. Mobs and elites use the points better.");
    if (b.foes.some(function (e) { return FOES[e[0]].kind === "Legend"; }) && b.foes.length > 1 && c > p.n + 3) out.push("A Legend with this much help is a final battle.");
    return out;
  }
  function meterHtml(b, p) {
    var c = total(b.foes, p), B = budget(b.lvl, p.n), max = Math.max(budget("deadly", p.n), c, B);
    var want = LEVELS.filter(function (l) { return l[0] === b.lvl; })[0][1];
    return '<div class="kpf-meter" role="img" aria-label="' + num(c) + " of " + num(B) + ' points"><i style="width:' + (c / max * 100).toFixed(1) + '%" class="' + (c > B ? "kpf-over" : "") + '"></i><s style="left:' + (B / max * 100).toFixed(1) + '%"></s></div>' +
      "<p><b>" + num(c) + " of " + points(B) + "</b> for " + want + " with " + (p.n > 1 ? p.n + " heroes" : "one hero") + " at Tier " + ROMAN[p.T] + "." + (b.foes.length ? " As picked, this is <b>" + levelOf(c, p.n) + "</b>." : "") + "</p>" +
      (b.foes.length ? notes(b, p) : []).map(function (t) { return '<p class="kpf-warn">⚠ ' + esc(t) + "</p>"; }).join("");
  }
  function savedHtml(b) {
    var s = saved();
    return s.length ? '<div class="kp-row kp-mode kpf-saved"><span>Your fights</span>' + s.map(function (x) {
      return '<span class="kpf-chip">' + btn('data-kpf="load" data-k="' + x.id + '"', esc(x.name), x.id === b.id) + btn('data-kpf="del" data-k="' + x.id + '" aria-label="Delete ' + esc(x.name) + '"', del === x.id ? "Delete?" : "✕", undefined, del === x.id ? "kpf-sure" : "") + "</span>";
    }).join("") + (b.id ? btn('data-kpf="new"', "New fight") : "") + "</div>" : "";
  }
  function topHtml() {
    var b = cur(), p = party();
    return savedHtml(b) +
      '<div class="kp-row kp-mode"><span>Difficulty</span>' + LEVELS.map(function (l) { return btn('data-kpf="lvl" data-k="' + l[0] + '"', l[1], b.lvl === l[0]); }).join("") + btn('data-kpf="roll"', "🎲 Roll a random fight", undefined, "kp-main") + "</div>" +
      meterHtml(b, p) + pickedHtml(b, p);
  }
  function listed() {
    var q = find.q.trim().toLowerCase();
    return catalogue().filter(function (k) {
      var f = FOES[k];
      return (!find.T || f.T === +find.T) && (!find.kind || f.kind === find.kind) && (!find.where || f.where === find.where) &&
        (!q || (f.name + " " + f.role + " " + f.where + " " + (f.kin || "") + " " + f.list.map(function (m) { return m[1]; }).join(" ")).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) { return FOES[a].T - FOES[b].T || FOES[a].name.localeCompare(FOES[b].name); });
  }
  function listHtml() {
    var b = cur(), p = party(), ks = listed(), full = tokens(b.foes) >= MAXFOES;
    return '<p class="kp-hint" role="status">' + (ks.length ? ks.length + (ks.length > 1 ? " foes" : " foe") + (full ? ". The map is full: " + MAXFOES + " is the most it takes." : ".") : "No foe matches.") + "</p>" + ks.map(function (k) {
      var f = FOES[k], has = b.foes.filter(function (e) { return e[0] === k; })[0];
      return '<div class="kpf-foe"><div class="kpf-row"><div class="kpf-nm"><b>' + esc(f.name) + "</b> " + pills(f) + ' <span class="kp-hint">' + points(cost(k, p)) + " · " + esc(f.where) + "</span></div>" +
        btn('data-kpf="more" data-k="' + k + '" aria-label="Add ' + esc(f.name) + '"' + (full || has && single(f) ? " disabled" : ""), has ? "Added" + (single(f) ? "" : " " + has[1]) : "Add", undefined, "kpf-add") + "</div>" + details(k, "l") + "</div>";
    }).join("");
  }
  function mapsHtml() {
    var b = cur(), at = mapOf(b.map);
    var ms = MAPS.all().filter(function (m) { return m.ok; }).map(function (m) { return m.id; }).concat(Object.keys(MAPNAMES)).map(mapOf);
    return '<div class="kpf-maps">' + ms.map(function (m) {
      var on = at && at.id === m.id;
      return '<button type="button" class="kpf-map' + (on ? " kp-on" : "") + '" aria-pressed="' + !!on + '" data-kpf="map" data-k="' + m.id + '">' + MAPS.thumb(m.map) + "<span>" + esc(m.name) + "</span>" + (m.set ? "" : '<small class="kp-hint">Yours</small>') + "</button>";
    }).join("") + "</div>" + (at ? "" : '<p class="kpf-warn">⚠ That map is gone or can\'t be played any more, so the fight will use the Broken Bridge.</p>') +
      (at && at.warn.length ? '<p class="kpf-warn">⚠ ' + esc(at.warn.join(" ")) + "</p>" : "") +
      '<p><button type="button" class="kp-btn kp-sm" data-mapset="build">' + (MAPS.all().length ? "Build and edit maps" : "Build a map") + "</button></p>";
  }
  function select(name, label, opts) {
    return '<select data-kpffind="' + name + '" aria-label="' + label + '"><option value="">' + label + "</option>" + opts.map(function (o) { return '<option value="' + esc(String(o[0])) + '"' + (String(find[name]) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
  }
  function findHtml() {
    var wheres = [];
    catalogue().forEach(function (k) { if (wheres.indexOf(FOES[k].where) < 0) wheres.push(FOES[k].where); });
    return '<div class="kpf-find"><input type="search" data-kpffind="q" placeholder="Search by name, role or move" aria-label="Search foes" value="' + esc(find.q) + '">' +
      select("T", "Any Tier", [1, 2, 3, 4, 5, 6].map(function (t) { return [t, "Tier " + ROMAN[t]]; })) + select("kind", "Any kind", [["mob", "Mobs"], ["standard", "Standard"], ["elite", "Elites"], ["Legend", "Legends"]]) + select("where", "Anywhere", wheres.sort().map(function (w) { return [w, w]; })) + "</div>";
  }
  function keepHtml(b) {
    return '<div class="kpf-keep"><input type="text" data-kpfname maxlength="60" aria-label="Name of the fight" placeholder="' + esc(autoName(b)) + '" value="' + esc(b.name) + '">' + btn('data-kpf="save"' + (b.foes.length ? "" : " disabled"), "Save this fight") + '<span class="kp-hint" role="status" data-kpfsaid>' + esc(said) + "</span></div>";
  }
  function setupHtml() {
    var b = cur();
    return '<div class="kpf"><p class="kp-hint">Pick any foes from the compendium and a map, or roll a fight that suits your party. Foes fight with the numbers in their stat blocks.</p>' +
      '<div class="kpf-top">' + topHtml() + "</div>" +
      '<h4>Add foes</h4><p>' + btn('data-mon="open"', "Enemy builder") + "</p>" + findHtml() +
      '<div class="kpf-list" tabindex="0" role="region" aria-label="Foes you can add">' + listHtml() + "</div>" +
      '<h4>Map</h4><div class="kpf-mapbox">' + mapsHtml() + "</div>" +
      '<h4>Keep it</h4>' + keepHtml(b) + "</div>";
  }
  // redraw what a pick changes, and leave the search box, the lists' scroll and the focus alone
  function refresh(parts) {
    if (api.looks && api.looks(parts)) return; // the app's own setup screens (play-setup.js) draw themselves
    var box = root.querySelector(".kpf"); if (!box) return;
    var el = document.activeElement, mark = el && box.contains(el) && el.dataset.kpf ? [el.closest(".kpf-list, .kpf-top, .kpf-mapbox"), '[data-kpf="' + el.dataset.kpf + '"]' + (el.dataset.k ? '[data-k="' + el.dataset.k + '"]' : "")] : null;
    if (parts.top !== false) box.querySelector(".kpf-top").innerHTML = topHtml();
    if (parts.list) { var L = box.querySelector(".kpf-list"), y = L.scrollTop; L.innerHTML = listHtml(); L.scrollTop = parts.list === "top" ? 0 : y; }
    if (parts.map) { var M = box.querySelector(".kpf-maps"), x = M.scrollLeft; box.querySelector(".kpf-mapbox").innerHTML = mapsHtml(); box.querySelector(".kpf-maps").scrollLeft = x; }
    var b = cur(), nm = box.querySelector("[data-kpfname]");
    nm.placeholder = autoName(b); if (nm !== document.activeElement) nm.value = b.name;
    box.querySelector('[data-kpf="save"]').disabled = !b.foes.length;
    box.querySelector("[data-kpfsaid]").textContent = said;
    var go = root.querySelector('[data-cmd="start"]'); if (go) go.disabled = !b.foes.length || !Object.keys(UI.setup.party).some(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && api.HEROES[k]; });
    if (mark && mark[0]) { var again = mark[0].querySelector(mark[1]); if (again) again.focus({ preventScroll: true }); }
  }

  // ------------------------------------------------------------ using it
  function act(what, k) {
    var b = cur(), e = b.foes.filter(function (x) { return x[0] === k; })[0], sure = del;
    del = null; said = "";
    if (what === "more") {
      if (e) e[1]++; else b.foes.push([k, 1]);
      if (tokens(b.foes) > MAXFOES) { if (e) e[1]--; else b.foes.pop(); }
    }
    if (what === "less" && e) { e[1]--; if (e[1] < 1) b.foes.splice(b.foes.indexOf(e), 1); }
    if (what === "lvl") b.lvl = k;
    if (what === "map") { b.map = k; delete b.own; }
    if (what === "roll") rollInto();
    if (what === "new") UI.setup.fb = clean({ lvl: b.lvl, map: b.map });
    if (what === "load") { var s = saved().filter(function (x) { return x.id === k; })[0]; if (s) UI.setup.fb = clean(s); }
    if (what === "save") save();
    if (what === "del") {
      if (sure !== k) del = k;
      else { var o = read(); delete o[k]; write(o); if (b.id === k) b.id = ""; }
    }
    cur(); api.saveSetup();
    refresh({ list: true, map: what === "map" || what === "roll" || what === "load" });
    if (what === "roll" || what === "load") { var on = root.querySelector(".kpf-map.kp-on"), row = root.querySelector(".kpf-maps"); if (on && row) row.scrollLeft = on.offsetLeft - row.offsetLeft - 20; }
  }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-kpf]");
    if (b && !b.disabled) act(b.dataset.kpf, b.dataset.k);
  });
  root.addEventListener("input", function (ev) {
    var d = ev.target.dataset || {};
    if (d.kpffind) { find[d.kpffind] = ev.target.value; refresh({ top: false, list: "top" }); }
    if (d.kpfname !== undefined) { cur().name = ev.target.value.slice(0, 60); said = ""; api.saveSetup(); }
  });
  // a stat block is drawn the first time it's opened
  root.addEventListener("toggle", function (ev) {
    var id = ev.target.dataset && ev.target.dataset.kpfopen; if (!id) return;
    if (!ev.target.open) { delete open[id]; return; }
    open[id] = 1;
    if (id.charAt(0) === "m") { if (!ev.target.querySelector(".kp-looks")) refresh({}); }
    else if (!ev.target.querySelector(".kpf-block")) ev.target.insertAdjacentHTML("beforeend", block(id.slice(1)));
  }, true);

  // what the app's setup screens are made of (play-setup.js)
  var parts = { LEVELS: LEVELS, MAPNAMES: MAPNAMES, cur: cur, budget: budget, levelOf: levelOf, notes: notes, listed: listed, tokens: tokens, full: function (b) { return tokens(b.foes) >= MAXFOES; }, MAXFOES: MAXFOES, points: points, kindName: kindName, block: block, gapNote: gapNote, lookHtml: lookHtml, savedHtml: savedHtml, findHtml: findHtml, keepHtml: keepHtml, mapOf: mapOf, mapFor: mapFor };
  return { parts: parts, dress: dress, adopt: adopt, clean: clean, saved: saved, title: title, names: names, withOwnMap: withOwnMap, encounter: encounter, pack: pack, unpack: shape, setupHtml: setupHtml, ready: function () { return cur().foes.length > 0; }, moves: moves, slot: function (s) { return SLOT[s] || s; }, pick: function (k) { act("more", k); }, roll: roll, turns: turns, single: single, lineup: lineup, catalogue: catalogue, cost: cost, budget: budget, total: total, party: party };
};
