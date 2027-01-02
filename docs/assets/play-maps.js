/* KSBD play mode: the map builder.
 *
 * Loaded before play.js, which calls KSBDMaps(api) with the drawing and map
 * functions both files share. A saved map has the same shape as the maps in
 * ENCOUNTERS (play.js), plus "own": 1. Maps live in this browser under
 * "ksbd-play-maps-v1": { "m:...": { id, name, v, at, map, ok, warn } }.
 * "ok" means the map can be played; "warn" lists things worth fixing. The
 * fight builder reads the same key.
 */
window.KSBDMaps = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root;
  var KEY = "ksbd-play-maps-v1", CODE = "KSBDMAP1:";
  var COLS = [3, 10], ROWS = [3, 8]; // a map with small hexes opens zoomed in (autoZoom in play.js)

  var FAR = 6; // spaces between the two sides' nearest starts before the builder says something

  // ------------------------------------------------------------ what you can paint
  var GROUNDS = { cobble: "Cobbles", stone: "Stone", tile: "Tiles", plank: "Planks", straw: "Straw", mud: "Mud", blood: "Blood", ash: "Dust", slag: "Molten metal", roof: "Rooftop", water: "Water", void: "Open air", mist: "Mist" };
  var FLAT = { cobble: "#48423e", stone: "#3d3a37", tile: "#50443f", plank: "#5b4733", straw: "#5e5238", mud: "#413830", blood: "#6e231f", roof: "#3b302c", water: "#2c5560", void: "#151313", wall: "#221d1c", sky: "#3a3140", ash: "#55504b", slag: "#c4551c", mist: "#747278" };
  var BACKS = { wall: "Indoors (walls)", roof: "Rooftops", water: "Water", sky: "Sky", mist: "Mist" };
  var PROP_NAMES = { stair: "Stairs", door: "Door", rubbish: "Rubbish", lamp: "Lamp", stall: "Stall", booth: "Booth", railing: "Railing", hooks: "Hooks", crowd: "Crowd", smoke: "Smoke", edge: "Ledge", face: "Stone face", tree: "Bare tree", tent: "Tent", shrine: "Shrine", hand: "Stone hand" };
  // "t" is the ground a preset lays down with it
  var TERRAIN = [
    { label: "Light cover", f: { type: "cover", grade: "light", name: "Crates" } },
    { label: "Heavy cover", f: { type: "cover", grade: "heavy", name: "Barricade" } },
    { label: "High ground", f: { type: "high", name: "High ground" } },
    { label: "Difficult", f: { type: "difficult", name: "Rubble" } },
    { label: "Concealment", f: { type: "conceal", name: "Smoke", ev: "smoke" } }
  ];
  var HAZARDS = [
    { label: "Fire", f: { type: "hazard", name: "Fire", dmg: 2, tags: ["lingering"], ev: "fire" } },
    { label: "Deep water", t: "water", f: { type: "hazard", name: "Deep water", dmg: 2, tags: ["hindering"], immune: ["rog", "canallan"] } },
    { label: "Long drop", t: "void", f: { type: "hazard", name: "Long drop", dmg: 4, tags: ["falling"] } },
    { label: "Molten metal", t: "slag", f: { type: "hazard", name: "Molten metal", dmg: 2, tags: ["lingering"] } },
    { label: "Spikes", f: { type: "hazard", name: "Spikes", dmg: 2 } },
    { label: "Boiling oil", f: { type: "hazard", name: "Boiling oil", dmg: 2, tags: ["lingering", "hindering"] } }
  ];
  var TABS = [["ground", "Ground"], ["terrain", "Cover"], ["hazard", "Hazards"], ["prop", "Props"], ["start", "Starts"], ["hex", "Edit"]];
  var HOW = {
    ground: "Tap a hex or drag across several to paint them. Empty hexes are scenery nobody can enter.",
    terrain: "Tap or drag to add. Tap a hex that already has it to take it away.",
    hazard: "Tap or drag to add. Tap a hex that already has it to take it away.",
    prop: "Drawings only: they don't change the rules.",
    start: "Tap where each side starts. Characters fill the hexes in the order you tap them, then go round again.",
    hex: "Tap a hex to rename it, set its damage, or put up walls."
  };

  // ------------------------------------------------------------ checking and storing
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function text(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>"&]/g, "").replace(/\s+/g, " ").slice(0, n); }
  function int(x, a, b, or) { x = Math.round(+x); return isFinite(x) ? Math.max(a, Math.min(b, x)) : or; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function list(x) { return Array.isArray(x) ? x : []; }
  function coord(z) { return "ABCDEFGHIJ"[z.h[0]] + (z.h[1] + 1); }
  // a hex you haven't named is called after what's in it, and where it is
  function autoName(z) {
    var fs = z.feats || [], f = fs.filter(function (x) { return x.type === "hazard"; })[0] || fs[0];
    return (f ? f.name : z.prop ? PROP_NAMES[z.prop] : GROUNDS[z.t]) + " " + coord(z);
  }
  function cleanFeat(f) {
    if (!f || !has(api.FEAT, f.type)) return null;
    var o = { type: f.type, name: text(f.name, 30).trim() || api.FEAT[f.type].label };
    if (f.type === "cover") o.grade = f.grade === "heavy" ? "heavy" : "light";
    if (f.type === "hazard") {
      o.dmg = int(f.dmg, 2, 9, 2);
      var tags = list(f.tags).filter(function (t, i, all) { return t !== "sharp" && has(api.HAZ, t) && all.indexOf(t) === i; });
      if (tags.length) o.tags = tags;
      var im = list(f.immune).filter(function (k) { return /^\w{1,20}$/.test(k); });
      if (im.length) o.immune = im;
    }
    if (+f.from > 1) o.from = int(f.from, 2, 20, 2);
    if (+f.until > 1) o.until = int(f.until, 2, 20, 2);
    if (["fire", "smoke", "collapse"].indexOf(f.ev) >= 0) o.ev = f.ev;
    if (f.say) o.say = text(f.say, 160);
    return o;
  }
  // rebuild a map from only the parts we know, so a pasted code, an old save
  // or an edit that removed a hex can't leave anything broken behind
  function clean(m) {
    m = m || {};
    var g = list(m.grid), out = { own: 1, bg: has(BACKS, m.bg) ? m.bg : "wall", grid: [int(g[0], COLS[0], COLS[1], 5), int(g[1], ROWS[0], ROWS[1], 4)] };
    if (m.odd) out.odd = 1;
    if (m.look === "pit") out.look = "pit"; // an arena, with a crowd round it (play-scene.js)
    var ids = {}, cells = {};
    out.zones = [];
    list(m.zones).forEach(function (z) {
      if (!z || !/^\w{1,24}$/.test(z.id) || has(ids, z.id) || !Array.isArray(z.h)) return;
      var c = +z.h[0], r = +z.h[1];
      if (c !== Math.floor(c) || r !== Math.floor(r) || c < 0 || r < 0 || c >= out.grid[0] || r >= out.grid[1] || cells[c + "," + r]) return;
      ids[z.id] = 1; cells[c + "," + r] = 1;
      var o = { id: z.id, name: "", t: has(GROUNDS, z.t) ? z.t : "stone", h: [c, r] };
      var fs = list(z.feats).map(cleanFeat).filter(Boolean).slice(0, 6);
      if (fs.length) o.feats = fs;
      if (has(PROP_NAMES, z.prop)) o.prop = z.prop;
      if (o.prop && has(api.FEAT, z.propIf)) o.propIf = z.propIf;
      o.name = text(z.name, 40).trim();
      if (z.auto || !o.name) { o.auto = 1; o.name = autoName(o); }
      out.zones.push(o);
    });
    ["pcs", "foes"].forEach(function (k) { out[k] = list(m[k]).filter(function (id) { return has(ids, id); }).slice(0, 12); });
    ["cut", "add"].forEach(function (k) {
      var ps = list(m[k]).filter(function (p) { return Array.isArray(p) && p[0] !== p[1] && has(ids, p[0]) && has(ids, p[1]); }).map(function (p) { return [p[0], p[1]]; });
      if (ps.length) out[k] = ps;
    });
    ["hide", "arrive"].forEach(function (k) { if (has(ids, m[k])) out[k] = m[k]; });
    return out;
  }
  function names(zs) {
    var n = zs.map(function (z) { return z.name; });
    return n.length > 3 ? n.slice(0, 3).join(", ") + " and " + (n.length - 3) + " more" : n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0];
  }
  // What stops a map from being played (errs) and what could spoil a fight on
  // it (warns). The computer's characters won't walk into a hazard, so a map
  // whose two sides only meet across one can stand still for ever.
  function check(map) {
    var errs = [], warns = [], e = { map: map };
    api.buildMap(e);
    var Z = e.Z;
    function at(ids) { return ids.map(function (id) { return Z[e.zid[id]]; }).filter(function (z, i, all) { return all.indexOf(z) === i; }); }
    function hz(z, now) { return (z.feats || []).some(function (f) { return f.type === "hazard" && (!now || !f.from); }); }
    // every hex you can walk to from `from`, staying off the ones `shut` says no to
    function reach(from, shut) {
      var seen = {}, q = [from.i]; seen[from.i] = 1;
      while (q.length) Z[q.shift()].links.forEach(function (y) { if (!seen[y] && !shut(Z[y])) { seen[y] = 1; q.push(y); } });
      return seen;
    }
    var pcs = at(map.pcs), foes = at(map.foes), all = pcs.concat(foes);
    if (!pcs.length) errs.push("Mark at least one hex where the heroes start.");
    if (!foes.length) errs.push("Mark at least one hex where the foes start.");
    if (errs.length) return { errs: errs, warns: warns };
    var open = reach(pcs[0], function () { return false; });
    var apart = all.filter(function (z) { return !open[z.i]; });
    if (apart.length) errs.push("There's no way to walk from " + pcs[0].name + " to " + names(apart) + ". Join them up with more hexes, or take down a wall.");
    if (Z.every(function (z) { return hz(z, true); })) errs.push("Every hex is a hazard, so nobody has a safe place to stand.");
    if (errs.length) return { errs: errs, warns: warns };
    var wet = all.filter(function (z) { return hz(z, true); });
    if (wet.length) warns.push(names(wet) + (wet.length > 1 ? " are hazards" : " is a hazard") + ": anyone starting there is moved to the nearest safe hex.");
    // where each side really starts (play.js place())
    var from = all.map(function (z) {
      if (!hz(z, true)) return z;
      return Z.filter(function (q) { return !hz(q, true); }).sort(function (a, b) { return e.D[z.i][a.i] - e.D[z.i][b.i]; })[0];
    });
    // Both sides' starts, walked from a safe one, staying off every hazard
    // the map will ever have. Someone standing where one breaks out steps out of it.
    function meets(z, r) { return r[z.i] || hz(z) && z.links.some(function (y) { return r[y]; }); }
    var base = from.filter(function (z) { return !hz(z); })[0] || Z.filter(function (z) { return !hz(z); })[0] || from[0];
    var safe = reach(base, function (z) { return hz(z); });
    if (from.some(function (z) { return !meets(z, safe); })) {
      var key = Z.filter(function (z) {
        if (!hz(z)) return false;
        var r = reach(base, function (q) { return q !== z && hz(q); });
        return from.every(function (x) { return meets(x, r); });
      });
      var later = Z.some(function (z) { return hz(z) && !hz(z, true); });
      warns.push("The two sides can only reach each other across a hazard" + (key.length ? " (" + names(key) + ")" : "") + (later ? ", at least once every hazard has started" : "") +
        ". The computer's characters won't walk into one, so the fight could stand still for ever. Leave a safe way round.");
    } else {
      var lost = Z.filter(function (z) { return !hz(z) && !safe[z.i]; });
      if (lost.length) warns.push(names(lost) + " can't be reached without crossing a hazard or a gap, so the computer's characters will never go there.");
    }
    var gap = Math.min.apply(null, pcs.map(function (a) { return Math.min.apply(null, foes.map(function (b) { return e.D[a.i][b.i]; })); }));
    if (gap > FAR) warns.push("The two sides start " + gap + " spaces apart, so anyone without a long reach will spend the first rounds walking. " + FAR + " or fewer gets them fighting sooner.");
    if (Z.filter(function (z) { return !hz(z); }).length < 8) warns.push("Fewer than 8 safe hexes: a full party and its foes will be cramped.");
    return { errs: errs, warns: warns };
  }
  function read() {
    var o; try { o = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { o = null; }
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  }
  function write(all) { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; } }
  function all() {
    var o = read();
    return Object.keys(o).filter(function (k) { return /^m:\w+$/.test(k) && o[k] && o[k].map; }).map(function (k) {
      return { id: k, name: text(o[k].name, 40).trim() || "Unnamed map", at: +o[k].at || 0, map: clean(o[k].map), ok: !!o[k].ok, warn: list(o[k].warn).map(String) };
    }).sort(function (a, b) { return b.at - a.at; });
  }
  function byId(id) { return id && all().filter(function (m) { return m.id === id; })[0] || null; }
  function store(m) {
    var o = read(), c = check(m.map);
    o[m.id] = { id: m.id, name: m.name, v: 1, at: Date.now(), map: m.map, ok: !c.errs.length, warn: c.warns };
    return write(o);
  }
  function newId() { return "m:" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  // an encounter played on a saved map. `snap` is the copy kept inside a
  // saved fight, so changing or deleting the map doesn't touch the fight.
  function withMap(enc, ref, snap) {
    var m = snap || (byId(ref) || {});
    if (!enc || !m.map || !snap && (!m.ok || enc.built)) return enc; // a fight from the fight builder has its own map
    var e = Object.assign({}, enc, { map: clean(m.map), mapRef: ref || "", mapName: text(m.name, 40), field: [], svgBase: null }), seen = {};
    e.map.zones.forEach(function (z) { (z.feats || []).forEach(function (f) { var k = f.type + f.name; if (!seen[k]) { seen[k] = 1; e.field.push(f); } }); });
    api.buildMap(e);
    return e;
  }

  // ------------------------------------------------------------ share codes
  function toCode(m) {
    var bytes = new TextEncoder().encode(JSON.stringify({ name: m.name, map: m.map })), s = "";
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return CODE + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromCode(s) {
    s = String(s).replace(/\s+/g, "");
    if (s.indexOf(CODE) !== 0) return null;
    try {
      var raw = atob(s.slice(CODE.length).replace(/-/g, "+").replace(/_/g, "/"));
      var o = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, function (c) { return c.charCodeAt(0); })));
      if (!o || !o.map || !Array.isArray(o.map.zones)) return null;
      return { id: newId(), name: text(o.name, 40).trim() || "Shared map", map: clean(o.map) };
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------ drawing
  // walls: a heavy line along the edge two hexes share (map.cut)
  function walls(e) {
    return (e.map.cut || []).map(function (p) {
      var a = e.Z[e.zid[p[0]]], b = e.Z[e.zid[p[1]]];
      if (!a || !b) return "";
      var dx = b.cx - a.cx, dy = b.cy - a.cy, l = Math.hypot(dx, dy) || 1, k = e.hw / Math.sqrt(3) / 2;
      if (l > e.hw * 1.1) return "";
      var mx = (a.cx + b.cx) / 2, my = (a.cy + b.cy) / 2, ux = -dy / l * k, uy = dx / l * k;
      var d = "M" + (mx - ux).toFixed(1) + " " + (my - uy).toFixed(1) + " L" + (mx + ux).toFixed(1) + " " + (my + uy).toFixed(1);
      return '<path d="' + d + '" stroke="#0d0b0b" stroke-width="16" stroke-linecap="round"/><path d="' + d + '" stroke="#a08c6c" stroke-width="7" stroke-linecap="round"/>';
    }).join("");
  }
  function built(map) { var e = { map: map }; api.buildMap(e); return e; }
  // every hex of the grid, with its zone if it has one
  function cells(e) {
    var out = [], m = e.map, at = {};
    e.Z.forEach(function (z) { at[z.h.join()] = z; });
    for (var r = 0; r < m.grid[1]; r++) for (var c = 0; c < m.grid[0]; c++) {
      var odd = (r + (m.odd || 0)) % 2;
      out.push({ c: c, r: r, z: at[c + "," + r] || null, hw: e.hw, hh: e.hh, cx: e.hw * (c + 0.5 + (odd ? 0.5 : 0)), cy: e.hh * (0.5 + 0.75 * r) });
    }
    return out;
  }
  // marks: ids of hexes to ring in gold
  function thumb(map, flat, marks) {
    var e = built(map), pt = !flat && api.onSide(); // the way round the map itself is
    return '<svg class="kpm-thumb" viewBox="0 0 ' + (pt ? e.H + " " + api.MAPW : api.MAPW + " " + e.H) + '" aria-hidden="true"><g' + (pt ? ' transform="matrix(0 1 1 0 0 0)"' : "") + '><rect width="' + api.MAPW + '" height="' + e.H + '" fill="' + FLAT[map.bg] + '"/>' +
      e.Z.map(function (z) {
        var hz = (z.feats || []).some(function (f) { return f.type === "hazard"; });
        return '<polygon points="' + api.hexPts(z, 4) + '" fill="' + FLAT[z.t] + '" stroke="' + (hz ? "#e0644a" : "#8a7f70") + '" stroke-width="' + (hz ? 12 : 5) + '"/>' +
          (map.pcs.indexOf(z.id) >= 0 || map.foes.indexOf(z.id) >= 0 ? '<circle cx="' + z.cx + '" cy="' + z.cy + '" r="' + (z.hw * 0.2).toFixed(1) + '" fill="' + (map.pcs.indexOf(z.id) >= 0 ? "#3fb8a8" : "#d0523c") + '"/>' : "");
      }).join("") + walls(e) + e.Z.filter(function (z) { return marks && marks.indexOf(z.id) >= 0; }).map(function (z) { return '<polygon points="' + api.hexPts(z, 9) + '" fill="rgba(240,196,90,0.2)" stroke="#f0c45a" stroke-width="14"/>'; }).join("") + "</g></svg>";
  }

  // ------------------------------------------------------------ the editor
  var ED = null; // { m: {id, name, map}, tab, tool: {tab: index}, sel, undo, redo, saved, look: seeing it in 3D, top: where the page was scrolled to }
  var LIST = { del: null, msg: "" };
  function open(m) {
    ED = { m: { id: m.id, name: m.name, map: m.map }, tab: "ground", tool: { ground: "cobble", terrain: 0, hazard: 0, prop: "door", start: "pcs" }, sel: null, zoom: 1, undo: [], redo: [], saved: store(m) };
    LIST.del = null; LIST.msg = "";
    UI.screen = "maps"; draw(); toTop();
  }
  function blank() {
    var m = { bg: "wall", grid: [5, 4], zones: [], pcs: ["h0_1", "h0_2"], foes: ["h4_1", "h4_2"] };
    for (var r = 0; r < 4; r++) for (var c = 0; c < 5; c++) m.zones.push({ id: "h" + c + "_" + r, auto: 1, t: "cobble", h: [c, r] });
    return clean(m);
  }
  function state() { return JSON.stringify({ name: ED.m.name, map: ED.m.map }); }
  function restore(s) { var o = JSON.parse(s); ED.m.name = o.name; ED.m.map = o.map; ED.saved = store(ED.m); }
  // every change goes through here: one undo step, tidied and saved
  function change(fn) {
    var before = state(); fn(); ED.m.map = clean(ED.m.map); keep(before);
  }
  function keep(before) {
    if (state() === before) return;
    ED.undo.push(before); if (ED.undo.length > 60) ED.undo.shift();
    ED.redo = []; ED.saved = store(ED.m);
  }
  function zoneAt(c, r) { return ED.m.map.zones.filter(function (z) { return z.h[0] === c && z.h[1] === r; })[0] || null; }
  function preset() { return ED.tab === "terrain" ? TERRAIN[ED.tool.terrain] : ED.tab === "hazard" ? HAZARDS[ED.tool.hazard] : null; }
  function sameFeat(z, p) { return !!z && (z.feats || []).some(function (f) { return f.type === p.f.type && (f.type === "cover" ? f.grade === p.f.grade : f.type !== "hazard" || f.name === p.f.name); }); }
  // would the tool in hand take something away from this hex?
  function removes(z) {
    var p = preset(), t = ED.tool[ED.tab], map = ED.m.map;
    if (p) return sameFeat(z, p);
    if (ED.tab === "prop") return !!z && z.prop === t;
    if (ED.tab === "start") return !!z && map[t].indexOf(z.id) >= 0;
    return false;
  }
  function paint(c, r, off) {
    var map = ED.m.map, z = zoneAt(c, r), t = ED.tool[ED.tab], p = preset();
    if (ED.tab === "ground" && t === "erase") { map.zones = map.zones.filter(function (q) { return q !== z; }); return; }
    if (off && !z) return;
    if (!z) { z = { id: "h" + c + "_" + r, auto: 1, t: "cobble", h: [c, r] }; if (map.zones.some(function (q) { return q.id === z.id; })) z.id += "_" + Math.floor(Math.random() * 1e6); map.zones.push(z); }
    if (ED.tab === "ground") z.t = t;
    else if (p) {
      z.feats = (z.feats || []).filter(function (f) { return off ? !sameFeat({ feats: [f] }, p) : f.type !== p.f.type; });
      if (!off) { z.feats.push(copy(p.f)); if (p.t) z.t = p.t; }
    }
    else if (ED.tab === "prop") { if (off) delete z.prop; else z.prop = t; delete z.propIf; }
    else if (ED.tab === "start") {
      ["pcs", "foes"].forEach(function (k) { map[k] = map[k].filter(function (id) { return id !== z.id; }); });
      if (!off) map[t].push(z.id);
    }
  }

  function boardInner() {
    var e = built(ED.m.map), map = ED.m.map, pt = api.portrait(), W = pt ? e.H : api.MAPW, H = pt ? api.MAPW : e.H, cs = cells(e);
    var svg = '<svg class="kp-msvg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><g' + (pt ? ' transform="matrix(0 1 1 0 0 0)"' : "") + ">" + api.mapDefs() +
      '<rect width="' + api.MAPW + '" height="' + e.H + '" fill="url(#kpg-' + map.bg + ')"/>' +
      cs.map(function (c) { return c.z ? '<polygon points="' + api.hexPts(c, 0) + '" fill="url(#kpg-' + c.z.t + ')" stroke="rgba(10,8,8,0.7)" stroke-width="4"/>' : '<polygon points="' + api.hexPts(c, 5) + '" fill="rgba(0,0,0,0.25)" stroke="rgba(230,220,200,0.28)" stroke-width="2" stroke-dasharray="5 9"/>'; }).join("") +
      e.Z.map(function (z) { return z.prop ? api.propSvg(z, 64) : ""; }).join("") +
      e.Z.map(function (z) { return (z.feats || []).some(function (f) { return f.type === "hazard"; }) ? '<polygon points="' + api.hexPts(z, 7) + '" fill="rgba(224,100,74,0.12)" stroke="#e0644a" stroke-width="4"/>' : ""; }).join("") + walls(e) +
      cs.map(function (c) { return ED.tab === "hex" && ED.sel === c.c + "," + c.r ? '<polygon points="' + api.hexPts(c, 5) + '" fill="none" stroke="#d8b24a" stroke-width="8"/>' : ""; }).join("") + "</g></svg>";
    var btns = cs.map(function (c) {
      var z = c.z, x = pt ? c.cy : c.cx, y = pt ? c.cx : c.cy, w = pt ? c.hh : c.hw, h = pt ? c.hw : c.hh;
      var pi = z ? map.pcs.indexOf(z.id) : -1, fi = z ? map.foes.indexOf(z.id) : -1;
      var fs = z && z.feats || [];
      var say = z ? z.name + ", " + GROUNDS[z.t] + fs.map(function (f) { return ", " + f.name + " (" + api.featLabel(f) + ")"; }).join("") + (pi >= 0 ? ", heroes start " + (pi + 1) : "") + (fi >= 0 ? ", foes start " + (fi + 1) : "") : "Empty hex " + "ABCDEFGHIJ"[c.c] + (c.r + 1);
      return '<button type="button" class="kpm-cell" data-c="' + c.c + '" data-r="' + c.r + '" aria-label="' + esc(say) + '" style="left:' + ((x - w / 2) / W * 100).toFixed(2) + "%;top:" + ((y - h / 2) / H * 100).toFixed(2) + "%;width:" + (w / W * 100).toFixed(2) + "%;height:" + (h / H * 100).toFixed(2) + '%">' +
        (z ? '<span class="kpm-n">' + esc(z.name) + "</span>" + (fs.length ? "<span>" + fs.map(function (f) { return '<span class="kp-feat kp-f-' + f.type + '">' + api.featMark(f) + (f.from ? " R" + f.from : "") + "</span>"; }).join("") + "</span>" : "") +
          (pi >= 0 ? '<span class="kpm-s kpm-s-pc">Hero ' + (pi + 1) + "</span>" : "") + (fi >= 0 ? '<span class="kpm-s kpm-s-foe">Foe ' + (fi + 1) + "</span>" : "") : '<span class="kpm-plus">+</span>') + "</button>";
    }).join("");
    return { html: svg + btns, ar: W + " / " + H, W: W, H: H, cs: cs, pt: pt };
  }
  function btn(attrs, label, on, more) { return '<button type="button" class="kp-btn kp-sm' + (on ? " kp-on" : "") + (more || "") + '" ' + attrs + (on === undefined ? "" : ' aria-pressed="' + !!on + '"') + ">" + label + "</button>"; }
  function swatch(k) { return '<i class="kpm-sw" style="background:' + FLAT[k] + '"></i>'; }
  function paletteHtml() {
    var t = ED.tool[ED.tab];
    function feats(ps) { return ps.map(function (p, i) { return btn('data-tool="' + i + '"', '<span><span class="kp-feat kp-f-' + p.f.type + '">' + api.featMark(p.f) + "</span> " + p.label + "</span>", t === i); }).join(""); }
    if (ED.tab === "ground") return Object.keys(GROUNDS).map(function (k) { return btn('data-tool="' + k + '"', "<span>" + swatch(k) + GROUNDS[k] + "</span>", t === k); }).join("") + btn('data-tool="erase"', "<span>✕ Remove hex</span>", t === "erase");
    if (ED.tab === "terrain") return feats(TERRAIN);
    if (ED.tab === "hazard") return feats(HAZARDS);
    if (ED.tab === "prop") return Object.keys(PROP_NAMES).map(function (k) { return btn('data-tool="' + k + '"', '<span><svg class="kpm-prop" viewBox="0 0 40 40" aria-hidden="true">' + api.PROPS[k] + "</svg>" + PROP_NAMES[k] + "</span>", t === k); }).join("");
    if (ED.tab === "start") return btn('data-tool="pcs"', '<span><i class="kpm-sw kpm-s-pc"></i>Heroes start here</span>', t === "pcs") + btn('data-tool="foes"', '<span><i class="kpm-sw kpm-s-foe"></i>Foes start here</span>', t === "foes");
    return hexHtml();
  }
  function selZone() { if (!ED.sel) return null; var p = ED.sel.split(","); return zoneAt(+p[0], +p[1]); }
  function hexHtml() {
    var z = selZone();
    if (!z) return '<p class="kp-hint">' + (ED.sel ? "That hex is empty. Paint some ground on it first." : "No hex picked yet.") + "</p>";
    var map = ED.m.map, e = built(map), me = e.Z[e.zid[z.id]];
    var free = Object.assign({}, map, { cut: [] }), nb = built(free).Z[me.i].links.map(function (i) { return e.Z[i]; });
    return '<div class="kpm-hex"><label>Name <input type="text" maxlength="40" data-zname value="' + esc(z.auto ? "" : z.name) + '" placeholder="' + esc(autoName(z)) + '"></label>' +
      (z.feats || []).map(function (f, i) {
        var h = f.type === "hazard", tags = f.tags || [];
        return '<fieldset><legend>' + esc(api.featLabel(f)) + '</legend><label>Called <input type="text" maxlength="30" data-fname="' + i + '" value="' + esc(f.name) + '"></label>' +
          (h ? '<div class="kp-row"><span>Damage</span>' + btn('data-fdmg="' + i + '" data-by="-1" aria-label="Less damage"' + (f.dmg <= 2 ? " disabled" : ""), "−") + "<b>" + f.dmg + "</b>" + btn('data-fdmg="' + i + '" data-by="1" aria-label="More damage"' + (f.dmg >= 9 ? " disabled" : ""), "+") + "</div>" +
            '<div class="kp-row">' + Object.keys(api.HAZ).filter(function (k) { return k !== "sharp"; }).map(function (k) { return btn('data-ftag="' + i + '" data-tag="' + k + '" title="' + esc(api.HAZ[k].text) + '"', api.HAZ[k].label, tags.indexOf(k) >= 0); }).join("") + "</div>" : "") +
          '<div class="kp-row"><label>Starts <select data-ffrom="' + i + '">' + [1, 2, 3, 4, 5, 6, 7, 8].concat(f.from > 8 ? [f.from] : []).map(function (n) { return '<option value="' + n + '"' + ((f.from || 1) === n ? " selected" : "") + ">" + (n === 1 ? "with the fight" : "in round " + n) + "</option>"; }).join("") + "</select></label>" +
          btn('data-fdel="' + i + '"', "Remove") + "</div>" + (f.until ? '<p class="kp-hint">Gone from round ' + f.until + ".</p>" : "") + '<p class="kp-hint">' + esc(api.featInfo(f).text) + "</p></fieldset>";
      }).join("") +
      (nb.length ? '<div><b>Walls</b><p class="kp-hint">A wall stops movement between two hexes and adds to the range between them. It doesn\'t give cover.</p><div class="kp-row">' + nb.map(function (n) { return btn('data-wall="' + n.id + '"', esc(n.name), me.links.indexOf(n.i) < 0); }).join("") + "</div></div>" : "") + "</div>";
  }
  function checksHtml() {
    var c = check(ED.m.map);
    return (c.errs.map(function (s) { return '<p class="kpm-err"><b>Can\'t be played yet.</b> ' + esc(s) + "</p>"; }).join("") + c.warns.map(function (s) { return '<p class="kpm-warn"><b>Watch out.</b> ' + esc(s) + "</p>"; }).join("")) ||
      '<p class="kpm-ok">✓ Ready to play. Both sides can reach each other safely.</p>';
  }
  function editorHtml() {
    var m = ED.m, map = m.map, b = boardInner(), pt = b.pt, bad = check(map).errs.length;
    function size(i, label) {
      var lim = i ? ROWS : COLS, v = map.grid[i];
      return "<span>" + label + "</span>" + btn('data-size="' + i + '" data-by="-1" aria-label="' + label + ': fewer"' + (v <= lim[0] ? " disabled" : ""), "−") + "<b>" + v + "</b>" + btn('data-size="' + i + '" data-by="1" aria-label="' + label + ': more"' + (v >= lim[1] ? " disabled" : ""), "+");
    }
    // on a phone the map lies on its side, so its columns run down the screen
    return '<div class="kpm-ed"><div class="kpm-head"><button type="button" class="kp-btn kp-sm" data-do="list">‹ Maps</button><input type="text" maxlength="40" data-mname aria-label="Map name" value="' + esc(m.name) + '">' +
      '<button type="button" class="kp-btn kp-sm" data-do="undo" aria-label="Undo"' + (ED.undo.length ? "" : " disabled") + '>↶</button><button type="button" class="kp-btn kp-sm" data-do="redo" aria-label="Redo"' + (ED.redo.length ? "" : " disabled") + ">↷</button></div>" +
      '<div class="kpm-main"><div class="kpm-left"><div class="kpm-view' + (isBig(map) ? " kpm-big" : "") + '"><div class="kpm-board' + (ED.tab === "hex" ? "" : " kpm-paint") + (pt ? " kpm-port" : "") + '" style="--kp-ar:' + b.ar + (isBig(map) ? ";--kpm-z:" + ED.zoom : "") + '">' + b.html + "</div></div>" + zoomRow(map) + lookRow() + "</div>" +
      '<div class="kpm-side"><div class="kpm-tabs" role="group" aria-label="Tools">' + TABS.map(function (t) { return btn('data-tab="' + t[0] + '"', t[1], ED.tab === t[0]); }).join("") + "</div>" +
      '<p class="kp-hint">' + HOW[ED.tab] + '</p><div class="kpm-pal">' + paletteHtml() + "</div>" +
      '<div class="kpm-checks" aria-live="polite">' + checksHtml() + "</div>" +
      '<div class="kp-row"><button type="button" class="kp-btn kp-main" data-do="use"' + (bad ? " disabled" : "") + '>Use in a fight</button><span class="kp-hint kpm-saved">' + savedText() + "</span></div>" +
      '<h4>The whole map</h4><div class="kp-row">' + size(pt ? 1 : 0, "Across") + size(pt ? 0 : 1, "Down") + "</div>" +
      '<div class="kp-row"><label>Around it <select data-bg>' + Object.keys(BACKS).map(function (k) { return '<option value="' + k + '"' + (map.bg === k ? " selected" : "") + ">" + BACKS[k] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="kp-row"><button type="button" class="kp-btn kp-sm" data-do="code">Copy a code for this map</button></div><p class="kp-hint" data-codemsg>Paste the code on another device to open the map there.</p><textarea class="kpm-code" readonly hidden aria-label="Map code"></textarea></div></div></div>';
  }
  // A big map gets a box to move around in, with the hexes kept big enough to
  // tap: on a phone the board fills the width and scrolls. ED.zoom makes it bigger.
  function isBig(map) { return map.grid[0] > 7 || map.grid[1] > 5; }
  function zoomRow(map) {
    if (!isBig(map)) return "";
    return '<div class="kp-row kpm-zoom">' + btn('data-zoom="-1" aria-label="Make the map smaller"' + (ED.zoom <= 1 ? " disabled" : ""), "−") + btn('data-zoom="1" aria-label="Make the map bigger"' + (ED.zoom >= 2.5 ? " disabled" : ""), "+") +
      '<span class="kp-hint">' + (api.portrait() ? "Two fingers move and zoom the map." : "Zoom") + "</span></div>";
  }
  // z times the normal size, keeping the spot at x, y of the screen (or the middle) where it is
  function setZoom(z, x, y) {
    var v = root.querySelector(".kpm-view"), b = v && v.querySelector(".kpm-board"); if (!b) return;
    var m = v.getBoundingClientRect(), a = b.getBoundingClientRect();
    if (x === undefined) { x = m.left + m.width / 2; y = m.top + m.height / 2; }
    var fx = (x - a.left) / a.width, fy = (y - a.top) / a.height;
    ED.zoom = Math.max(1, Math.min(2.5, z)); b.style.setProperty("--kpm-z", ED.zoom);
    a = b.getBoundingClientRect();
    v.scrollLeft += a.left + fx * a.width - x; v.scrollTop += a.top + fy * a.height - y;
    var out = root.querySelector('[data-zoom="-1"]'), into = root.querySelector('[data-zoom="1"]');
    if (out) { out.disabled = ED.zoom <= 1; into.disabled = ED.zoom >= 2.5; }
  }
  // ------------------------------------------------------------ a look at it in 3D
  // The picture fights are fought on (D3 in play.js), with a piece on every start
  // hex. Only the app has it. You look here, and go back to draw.
  function canLook() { return !!api.d3 && !!ED && ED.m.map.zones.length > 0 && api.d3.can(built(ED.m.map)); }
  function lookRow() {
    return api.d3 && api.d3.can(built(ED.m.map)) ? '<div class="kp-row kpm-look"><button type="button" class="kp-btn" data-do="look"' + (canLook() ? "" : " disabled") + ">Preview in 3D</button></div>" : "";
  }
  function lookHtml() {
    var a = api.d3.arrow, late = ED.m.map.zones.some(function (z) { return (z.feats || []).some(function (f) { return f.from; }); });
    return '<div class="kpm-3d"><div class="kpm-3dbtns"><button type="button" class="kp-btn kp-sm" data-turn="-1" title="Turn the map left (Q)" aria-label="Turn the map left">' + a(true) + '</button><button type="button" class="kp-btn kp-sm" data-turn="1" title="Turn the map right (R)" aria-label="Turn the map right">' + a() + '</button><button type="button" class="kp-btn kp-sm" data-do="whole">Whole map</button></div>' +
      '<p class="kpm-3dsay" role="status"></p><p class="kpm-3dkey"><span class="kpm-s kpm-s-pc">Heroes start</span> <span class="kpm-s kpm-s-foe">Foes start</span>' + (late ? " Later hazards are shown too." : "") + "</p></div>";
  }
  function lookSay(state) {
    var p = root.querySelector(".kpm-3dsay"); if (!p) return;
    p.hidden = state === "ready";
    p.innerHTML = state === "ready" ? "" : state === "loading" ? "Loading 3D…" : state === "off" ? "This browser can't show the map in 3D." : (state === "lost" ? "The 3D picture stopped." : "3D didn't load.") + ' <button type="button" class="kp-btn kp-sm" data-do="again">Try again</button>';
    root.querySelector(".kpm-3dbtns").hidden = state !== "ready";
  }
  function look(on) {
    var sc = root.querySelector(".kpa-scroll"), top = ED.top || 0;
    if (on) ED.top = sc ? sc.scrollTop : 0; else api.d3.unpeek();
    ED.look = on; draw();
    sc = root.querySelector(".kpa-scroll"); if (!on && sc) sc.scrollTop = top;
    var b = root.querySelector('[data-do="' + (on ? "draw" : "look") + '"]'); if (b) b.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", function (ev) {
    if (UI.screen !== "maps" || !ED || !ED.look || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "Escape") { ev.preventDefault(); look(false); }
    else if (/^[qr]$/i.test(ev.key)) { ev.preventDefault(); api.d3.peekTurn(/q/i.test(ev.key) ? -1 : 1); }
  });
  function savedText() { return ED.saved ? "Saved on this device as you go." : "Couldn't save: this browser's storage is full or turned off."; }
  function listHtml() {
    var ms = all();
    return '<div class="kpm-list"><div class="kp-row"><button type="button" class="kp-btn kp-sm" data-do="back">‹ Back to the fight</button></div><h3>Your maps</h3>' +
      '<p class="kp-hint">Maps you build are kept in this browser. Use one in any fight from the compendium, or in a fight you build.</p>' +
      '<div class="kp-row"><button type="button" class="kp-btn kp-main" data-do="new">New map</button></div>' +
      (LIST.msg ? '<p class="kpm-warn">' + esc(LIST.msg) + "</p>" : "") +
      '<div class="kpm-cards">' + ms.map(function (m) {
        return '<div class="kpm-card">' + thumb(m.map) + "<b>" + esc(m.name) + "</b>" + (m.ok ? m.warn.length ? '<span class="kp-hint">⚠ Playable, with a warning</span>' : "" : '<span class="kp-hint">Not finished: can\'t be played yet</span>') +
          '<div class="kp-row">' + btn('data-edit="' + m.id + '"', "Edit") + (m.ok ? btn('data-use="' + m.id + '"', "Use in a fight") : "") + btn('data-dup="' + m.id + '"', "Copy") + btn('data-del="' + m.id + '"', LIST.del === m.id ? "Really delete?" : "Delete", undefined, LIST.del === m.id ? " kpm-sure" : "") + "</div></div>";
      }).join("") + "</div>" + (ms.length ? "" : '<p class="kp-hint">None yet. Start a new one, or change a copy of a compendium map.</p>') +
      '<h3>Start from a compendium map</h3><div class="kpm-cards">' + api.ENCOUNTERS.filter(function (e) { return !e.map.own; }).map(function (e) { return '<button type="button" class="kpm-card" data-from="' + esc(e.id) + '">' + thumb(clean(e.map)) + "<b>" + esc(e.name) + "</b></button>"; }).join("") + "</div>" +
      '<h3>Open a map code</h3><textarea class="kpm-code" data-paste placeholder="Paste a code that starts with ' + CODE + '" aria-label="Map code"></textarea><div class="kp-row"><button type="button" class="kp-btn" data-do="paste">Add this map</button></div></div>';
  }

  // ------------------------------------------------------------ screen and events
  var lastPt = null;
  function toTop() { root.scrollIntoView({ block: "start" }); }
  function draw() {
    var sc = root.querySelector(".kpa-scroll"), top = sc && root.querySelector(".kpm") ? sc.scrollTop : 0;
    var view = root.querySelector(".kpm-view"), vx = view ? view.scrollLeft : 0, vy = view ? view.scrollTop : 0;
    lastPt = api.portrait();
    if (ED && ED.look && !canLook()) ED.look = false;
    var seeing = !!ED && !!ED.look, body = seeing ? lookHtml() : ED ? editorHtml() : listHtml();
    root.innerHTML = '<div class="kp kpm' + (api.APP ? ' kpa kpa-setup"><header class="kpa-top">' + (seeing ? '<button type="button" class="kp-btn kp-sm" data-do="draw">‹ Back to drawing</button><b>' + esc(ED.m.name) : '<a class="kpa-home" href="' + esc(api.APP_HOME) + '">‹ KSBD</a><b>Map builder') + "</b></header>" + (seeing ? body : '<div class="kpa-scroll">' + body + "</div>") : '">' + body) + "</div>";
    var el = root.firstChild; sc = root.querySelector(".kpa-scroll"); if (sc) sc.scrollTop = top;
    view = el.querySelector(".kpm-view"); if (view) { view.scrollLeft = vx; view.scrollTop = vy; }
    // play.js listens on root for the fight's own buttons: keep ours to ourselves
    el.addEventListener("click", function (ev) { ev.stopPropagation(); click(ev); });
    el.addEventListener("change", function (ev) { ev.stopPropagation(); changed(ev.target); });
    var board = el.querySelector(".kpm-board"); if (board) paintable(board);
    if (seeing) api.d3.peek(el.querySelector(".kpm-3d"), built(ED.m.map), lookSay);
  }
  // redraw what a stroke changes, leaving the board itself (it holds the pointer)
  function refresh(all) {
    var b = root.querySelector(".kpm-board"); if (!b) return;
    b.innerHTML = boardInner().html;
    if (!all) return;
    root.querySelector(".kpm-checks").innerHTML = checksHtml();
    root.querySelector(".kpm-saved").textContent = savedText();
    root.querySelector('[data-do="use"]').disabled = check(ED.m.map).errs.length > 0;
    var see = root.querySelector('[data-do="look"]'); if (see) see.disabled = !canLook();
    root.querySelector('[data-do="undo"]').disabled = !ED.undo.length;
    root.querySelector('[data-do="redo"]').disabled = !ED.redo.length;
  }
  function paintable(board) {
    var stroke = null, down = {}, two = null; // two: a second finger is down, moving and zooming the map
    function pair() {
      var a = Object.keys(down).map(function (k) { return down[k]; });
      return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.max(20, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)) };
    }
    function slide() {
      var p = pair(), v = board.parentNode;
      v.scrollLeft -= p.x - two.x; v.scrollTop -= p.y - two.y; two.x = p.x; two.y = p.y;
      setZoom(two.k * p.d / two.d, p.x, p.y);
    }
    function hit(ev) {
      var b = boardInner(), r = board.getBoundingClientRect();
      var x = (ev.clientX - r.left - board.clientLeft) / board.clientWidth * b.W, y = (ev.clientY - r.top - board.clientTop) / board.clientHeight * b.H;
      if (b.pt) { var s = x; x = y; y = s; }
      var best = null, bd = 1e9;
      b.cs.forEach(function (c) { var d = Math.hypot(c.cx - x, c.cy - y); if (d < bd) { bd = d; best = c; } });
      return best && bd < best.hw * 0.56 ? best : null;
    }
    function step(ev) {
      var c = hit(ev); if (!c) return;
      var k = c.c + "," + c.r; if (stroke.done[k]) return;
      if (stroke.off === undefined) stroke.off = removes(zoneAt(c.c, c.r));
      stroke.done[k] = 1; paint(c.c, c.r, stroke.off); ED.m.map = clean(ED.m.map); refresh();
    }
    board.addEventListener("pointerdown", function (ev) {
      if (ED.tab === "hex" || ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      if (ev.pointerType === "touch" && isBig(ED.m.map)) {
        down[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
        if (Object.keys(down).length === 2) {
          // the first finger wasn't painting after all: take back what it did
          if (stroke) { var was = stroke.before; stroke = null; if (state() !== was) { restore(was); refresh(true); } }
          two = pair(); two.k = ED.zoom; board.setPointerCapture(ev.pointerId);
        }
        if (two) return;
      }
      if (stroke) return;
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      stroke = { id: ev.pointerId, done: {}, before: state() };
      board.setPointerCapture(ev.pointerId); step(ev);
    });
    board.addEventListener("pointermove", function (ev) {
      if (down[ev.pointerId]) {
        down[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
        if (two) { if (Object.keys(down).length === 2) slide(); return; }
      }
      if (!stroke || ev.pointerId !== stroke.id) return;
      (ev.getCoalescedEvents && ev.getCoalescedEvents().length ? ev.getCoalescedEvents() : [ev]).forEach(step);
    });
    function end(ev) { delete down[ev.pointerId]; if (!Object.keys(down).length) two = null; if (!stroke || ev.pointerId !== stroke.id) return; var s = stroke; stroke = null; keep(s.before); refresh(true); }
    board.addEventListener("pointerup", end);
    board.addEventListener("pointercancel", end);
  }
  function useMap(id) {
    UI.setup.map = id;
    if (UI.setup.fb) UI.setup.fb.map = id;
    api.saveSetup(); ED = null; UI.screen = "setup"; api.render();
    var el = root.querySelector(".kpm-pick"); if (el) el.scrollIntoView({ block: "center" });
  }
  function click(ev) {
    var cell = ev.target.closest(".kpm-cell");
    if (cell) {
      var c = +cell.dataset.c, r = +cell.dataset.r;
      if (ED.tab === "hex") { ED.sel = c + "," + r; draw(); }
      else if (ev.detail === 0) { // Enter or Space; a pointer has already painted it
        change(function () { paint(c, r, removes(zoneAt(c, r))); }); refresh(true);
        var again = root.querySelector('.kpm-cell[data-c="' + c + '"][data-r="' + r + '"]'); if (again) again.focus();
      }
      return;
    }
    var b = ev.target.closest("button"); if (!b) return;
    var d = b.dataset, z = ED && selZone(), sure = LIST.del;
    LIST.del = null;
    if (d.tab) { ED.tab = d.tab; draw(); return; }
    if (d.tool) { ED.tool[ED.tab] = /^\d+$/.test(d.tool) ? +d.tool : d.tool; draw(); return; }
    if (d.zoom) { setZoom(ED.zoom + 0.5 * +d.zoom); return; }
    if (d.size) { change(function () { ED.m.map.grid[+d.size] += +d.by; }); draw(); return; }
    if (d.fdmg && z) { change(function () { z.feats[+d.fdmg].dmg += +d.by; }); draw(); return; }
    if (d.fdel && z) { change(function () { z.feats.splice(+d.fdel, 1); }); draw(); return; }
    if (d.ftag && z) {
      change(function () { var f = z.feats[+d.ftag], t = f.tags || [], i = t.indexOf(d.tag); if (i >= 0) t.splice(i, 1); else t.push(d.tag); f.tags = t; });
      draw(); return;
    }
    if (d.wall && z) {
      change(function () {
        var m = ED.m.map, was = (m.cut || []).length;
        m.cut = (m.cut || []).filter(function (p) { return !(p[0] === z.id && p[1] === d.wall || p[1] === z.id && p[0] === d.wall); });
        if (m.cut.length === was) m.cut.push([z.id, d.wall]);
      });
      draw(); return;
    }
    if (d.edit) { open(byId(d.edit)); return; }
    if (d.use) { useMap(d.use); return; }
    if (d.dup) { var o = byId(d.dup); open({ id: newId(), name: text(o.name + " (copy)", 40), map: o.map }); return; }
    if (d.del) {
      if (sure !== d.del) { LIST.del = d.del; draw(); return; }
      var s = read(); delete s[d.del]; write(s);
      if (UI.setup.map === d.del) { UI.setup.map = ""; api.saveSetup(); }
      draw(); return;
    }
    if (d.from) { var e = api.ENCOUNTERS.filter(function (x) { return x.id === d.from; })[0]; open({ id: newId(), name: text(e.name + " (mine)", 40), map: clean(e.map) }); return; }
    if (d.do === "new") { open({ id: newId(), name: "Map " + (all().length + 1), map: blank() }); return; }
    if (d.do === "back") { UI.screen = "setup"; api.render(); return; }
    if (d.do === "list") { ED = null; draw(); toTop(); return; }
    if (d.do === "look" || d.do === "draw") { look(d.do === "look"); return; }
    if (d.do === "whole") { api.d3.peekWhole(); return; }
    if (d.do === "again") { api.d3.again(); return; }
    if (d.turn) { api.d3.peekTurn(+d.turn); return; }
    if (d.do === "use") { useMap(ED.m.id); return; }
    if (d.do === "undo" && ED.undo.length) { ED.redo.push(state()); restore(ED.undo.pop()); draw(); return; }
    if (d.do === "redo" && ED.redo.length) { ED.undo.push(state()); restore(ED.redo.pop()); draw(); return; }
    if (d.do === "paste") {
      var got = fromCode(root.querySelector("[data-paste]").value);
      if (got) open(got); else { LIST.msg = "That isn't a whole map code. Copy it again from the other device."; draw(); LIST.msg = ""; toTop(); }
      return;
    }
    if (d.do === "code") {
      var code = toCode(ED.m), msg = root.querySelector("[data-codemsg]"), ta = root.querySelector(".kpm-code");
      var show = function () { ta.hidden = false; ta.value = code; ta.select(); msg.textContent = "Copy this code, then paste it on the other device."; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { msg.textContent = "Copied. Paste it under Open a map code on the other device."; }, show); else show();
    }
  }
  function changed(el) {
    var d = el.dataset, z = ED && selZone();
    if (!ED) return;
    if (d.mname !== undefined) { change(function () { ED.m.name = text(el.value, 40).trim() || ED.m.name; }); el.value = ED.m.name; refresh(true); return; }
    if (d.bg !== undefined) { change(function () { ED.m.map.bg = el.value; }); refresh(true); return; }
    if (!z) return;
    // these leave the panel as it is, so the button you tapped next still gets its tap
    if (d.zname !== undefined) { change(function () { z.name = el.value; if (el.value.trim()) delete z.auto; else z.auto = 1; }); refresh(true); }
    if (d.fname !== undefined) { change(function () { z.feats[+d.fname].name = el.value; }); refresh(true); }
    if (d.ffrom !== undefined) { change(function () { z.feats[+d.ffrom].from = +el.value; }); refresh(true); }
  }
  window.addEventListener("resize", function () { if (UI.screen === "maps" && api.portrait() !== lastPt) draw(); });

  // the "Map" row on the setup screen, for the compendium fights
  function setupRow() {
    var ms = all(), on = byId(UI.setup.map), ok = ms.filter(function (m) { return m.ok; });
    if (on && !on.ok) on = null;
    return '<div class="kpm-pick"><div class="kp-row kp-mode"><span>Map</span>' + btn('data-mapset=""', "The fight's own", !on) + ok.map(function (m) { return btn('data-mapset="' + m.id + '"', esc(m.name), !!on && on.id === m.id); }).join("") +
      '<button type="button" class="kp-btn kp-sm" data-mapset="build">' + (ms.length ? "Build and edit maps" : "Build a map") + "</button></div>" +
      (on ? '<div class="kpm-onmap">' + thumb(on.map) + '<p class="kp-hint">The fight takes place on <b>' + esc(on.name) + "</b>. Things that happen on the fight's own map, such as fires starting, are left out." + (on.warn.length ? "<br>⚠ " + esc(on.warn.join(" ")) : "") + "</p></div>" : "") + "</div>";
  }
  function pick(v) {
    if (v === "build") { ED = null; UI.screen = "maps"; draw(); toTop(); return; }
    UI.setup.map = v; api.saveSetup(); api.render();
  }

  return { FLAT: FLAT, LAY: TERRAIN.concat(HAZARDS), store: store, draw: draw, thumb: thumb, byId: byId, setupRow: setupRow, pick: pick, withMap: withMap, walls: walls, check: check, clean: clean, all: all, open: open, toCode: toCode, fromCode: fromCode };
};
