/* KSBD play mode: monsters of your own.
 *
 * Loaded before play.js, which calls KSBDMonsters(api). Each one starts from a foe
 * in the compendium: change its name, numbers and moves, borrow moves from other
 * foes, and write some that the game master runs by hand. The builder is
 * UI.screen "monsters", opened from the fight builder.
 *
 * Saved in this browser under "ksbd-play-monsters-v1":
 *   { "mo_...": { id, base, name, T, kind, role, Def, guard, edge, armor, HP | HPper |
 *     thr and bodies, F, reach, drop: [names of the base's moves left out],
 *     add: [[foe, move]], own: [{ name, text }], at } }
 * Each is also in FOES under its id, so fights use it like any other foe. A fight
 * carries the records of the monsters in it (recs), for friends, campaigns and
 * fights that outlive the monster: lend() puts those in FOES without saving them.
 * Any new field must be added to clean() or it is dropped.
 */
window.KSBDMonsters = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, FOES = api.FOES, ROMAN = api.ROMAN;
  var KEY = "ksbd-play-monsters-v1", ID = /^mo_\w{1,30}$/, MAXMOVES = 10;
  var KINDS = { mob: "Mob", standard: "Standard", elite: "Elite", Legend: "Legend" }, ROLES = ["brute", "skirmisher", "artillery", "controller", "leader", "defender"], REACH = ["Close", "Short", "Medium", "Long"];
  var NOBASE = { nand: 1, sister: 1 }; // their own code goes by who they are
  var NUMS = { Def: [1, 20], guard: [0, 15], edge: [0, 25], armor: [0, 8], HP: [1, 200], HPper: [1, 60], thr: [1, 15], bodies: [1, 12], F: [0, 10] };
  var ED = null, del = null, said = "";

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function line(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, n); }
  function int(x, r, d) { x = Math.round(+x); return isFinite(x) ? Math.max(r[0], Math.min(r[1], x)) : d; }
  function real(k) { return has(FOES, k) && FOES[k].list && FOES[k].key === k && !FOES[k].own; }
  function bases() { return Object.keys(FOES).filter(function (k) { return real(k) && !NOBASE[k]; }); }
  function isMove(m) { return !!m[1] && m[0] !== "note"; }

  // ------------------------------------------------------------ the numbers in docs/rules/foes.md, "Building a foe"
  function usual(T, kind, role) {
    var o = { Def: { mob: 7, Legend: 9 }[kind] || 8, guard: T + { mob: 1, standard: 2, elite: 3, Legend: 4 }[kind], edge: T + { mob: 0, standard: 1, elite: 1, Legend: 2 }[kind],
      armor: { mob: 0, standard: 0, elite: 1, Legend: 2 }[kind], F: { mob: 0, standard: T - 1, elite: T, Legend: T + 1 }[kind] };
    var hp = 6 + 3 * T, x = role === "brute" ? (kind === "Legend" ? 1.25 : 1.5) : role === "skirmisher" ? 0.75 : 1;
    if (role === "brute") { o.Def -= 2; o.edge++; }
    if (role === "skirmisher") o.Def += 2;
    if (role === "artillery") o.Def--;
    if (role === "defender") { o.armor++; o.guard++; }
    if (kind === "mob") { o.thr = T + 2; o.bodies = 5; }
    else if (kind === "Legend") o.HPper = Math.round(hp * 0.75 * x);
    else o.HP = Math.round(hp * (kind === "elite" ? 1.5 : 1) * x);
    return o;
  }
  function sizes(kind) { return kind === "mob" ? ["thr", "bodies"] : kind === "Legend" ? ["HPper"] : ["HP"]; }

  // ------------------------------------------------------------ the records
  function clean(m) {
    if (!isObj(m) || !ID.test(m.id) || !real(m.base) || NOBASE[m.base]) return null;
    var b = FOES[m.base], T = int(m.T, [1, 5], Math.min(5, b.T)), leg = b.kind === "Legend";
    var kind = leg ? "Legend" : has(KINDS, m.kind) && m.kind !== "Legend" ? m.kind : b.kind, role = ROLES.indexOf(m.role) >= 0 ? m.role : b.role, u = usual(T, kind, role);
    var o = { id: m.id, base: m.base, name: line(m.name, 40), T: T, kind: kind, role: role, at: +m.at || 0, reach: int(m.reach, [0, 3], b.reach || 0) };
    ["Def", "guard", "edge", "armor", "F"].concat(sizes(kind)).forEach(function (k) { o[k] = int(m[k], NUMS[k], u[k]); });
    o.drop = b.hand ? [] : (Array.isArray(m.drop) ? m.drop : []).map(String).filter(function (n, i, all) { return all.indexOf(n) === i && b.list.some(function (x) { return x[1] === n; }); });
    o.add = (Array.isArray(m.add) ? m.add : []).filter(function (a) { return Array.isArray(a) && lendable(a[0]).some(function (x) { return x[1] === a[1]; }); }).slice(0, MAXMOVES).map(function (a) { return [a[0], a[1]]; });
    o.own = (Array.isArray(m.own) ? m.own : []).filter(isObj).slice(0, MAXMOVES).map(function (x) { return { name: line(x.name, 40), text: line(x.text, 400) }; });
    return o;
  }
  // the moves another foe can lend: those with effects of their own, outside a Legend's phases
  function lendable(k) { return real(k) ? FOES[k].list.filter(function (m) { return isMove(m) && m[5] && (m[3] === "run" || m[3] === "part") && !/^phase/.test(m[0]) && !m[5].pair && !m[5].phase; }) : []; }
  function fresh(k) {
    var b = FOES[k], o = { id: "mo_" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36), base: k, name: "", T: Math.min(5, b.T), kind: b.kind, role: b.role, reach: b.reach || 0 };
    Object.keys(NUMS).forEach(function (n) { if (b[n] !== undefined) o[n] = b[n]; });
    return clean(o);
  }

  // effects from several moves, put together as hooks/foe_blocks.py does
  function merge(into, more) {
    Object.keys(more).forEach(function (k) {
      var v = more[k], w = into[k];
      if (k === "reach") into[k] = Math.max(v, w || 0);
      else if (k === "sig" && w) return; // one Signature each: its own first
      else if (Array.isArray(v) && Array.isArray(w)) into[k] = w.concat(copy(v));
      else if (isObj(v) && isObj(w)) merge(w, v);
      else into[k] = copy(v);
    });
    return into;
  }
  function put(m, lent) {
    var b = FOES[m.base], list = b.list.filter(function (x) { return m.drop.indexOf(x[1]) < 0; }).concat(m.add.map(function (a) { return lendable(a[0]).filter(function (x) { return x[1] === a[1]; })[0]; }).filter(Boolean)), fx = {};
    list.forEach(function (x) { if (x[5]) merge(fx, x[5]); });
    delete fx.pair;
    var own = m.own.filter(function (x) { return x.name || x.text; }).map(function (x) { return ["", x.name || "Its own move", x.text, "not", "The game master runs this one by hand."]; });
    // a foe whose moves are written out in play.js brings that code along
    var f = b.hand ? Object.assign({}, b) : { swims: b.swims, moves: "" };
    f.name = m.name || "Your " + b.name; f.look = b.name; f.block = b.block || b.name;
    ["T", "kind", "role", "Def", "guard", "edge", "armor", "F", "reach", "HP", "HPper", "thr", "bodies"].forEach(function (k) { if (m[k] === undefined) delete f[k]; else f[k] = m[k]; });
    delete f.pairOf; delete f.sisters;
    ["devil", "angel", "human", "beast", "priest"].concat(b.kin || []).forEach(function (k) { if (b[k]) f[k] = b[k]; });
    if (Object.keys(fx).length || !b.hand) api.wire(f, fx, list.concat(own));
    f.key = m.id; f.list = list.concat(own); f.hand = false; f.where = "Your monsters"; f.kin = b.kin; f.at = undefined; f.own = true; f.lent = !!lent; f.rec = m;
    FOES[m.id] = f;
  }
  function read() { var o; try { o = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { o = null; } return isObj(o) ? o : {}; }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function all() { var o = read(); return Object.keys(o).map(function (k) { return ID.test(k) && isObj(o[k]) ? clean(Object.assign({}, o[k], { id: k })) : null; }).filter(Boolean).sort(function (a, b) { return b.at - a.at; }); }
  function load() {
    var mine = all(), ids = mine.map(function (m) { return m.id; });
    Object.keys(FOES).forEach(function (k) { if (FOES[k].own && !FOES[k].lent && ids.indexOf(k) < 0) FOES[k].lent = true; }); // deleted, but a fight on screen may still have it
    mine.forEach(function (m) { put(m); });
  }
  function store(m) { var o = read(); m.at = Date.now(); o[m.id] = m; said = write(o) ? "Saved on this device as you go." : "Couldn't save: this browser's storage is full or turned off."; put(m); }
  // the records of the monsters among these foes, and the way back
  function recs(keys) { var o = null; keys.forEach(function (k) { if (has(FOES, k) && FOES[k].own) (o = o || {})[k] = copy(FOES[k].rec); }); return o || undefined; }
  function lend(o) {
    if (!isObj(o)) return;
    Object.keys(o).slice(0, 40).forEach(function (k) { if (!ID.test(k) || has(FOES, k) && FOES[k].own && !FOES[k].lent) return; var m = isObj(o[k]) && clean(Object.assign({}, o[k], { id: k })); if (m) put(m, true); });
  }

  // ------------------------------------------------------------ the builder
  function btn(attrs, text, cls) { return '<button type="button" class="kp-btn kp-sm' + (cls ? " " + cls : "") + '" ' + attrs + ">" + text + "</button>"; }
  function opt(v, text, on) { return '<option value="' + esc(String(v)) + '"' + (on ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function byTier(ks, on) {
    return [1, 2, 3, 4, 5, 6].map(function (T) {
      var l = ks.filter(function (k) { return FOES[k].T === T; }).sort(function (a, b) { return FOES[a].name.localeCompare(FOES[b].name); });
      return l.length ? '<optgroup label="Tier ' + ROMAN[T] + '">' + l.map(function (k) { return opt(k, FOES[k].name + " (" + FOES[k].kind + ")", k === on); }).join("") + "</optgroup>" : "";
    }).join("");
  }
  function sums(m) {
    return "Defense " + m.Def + " · Guard " + m.guard + " · Edge +" + m.edge + " · Armor " + m.armor + " · " + (m.kind === "mob" ? m.bodies + " bodies, threshold " + m.thr : m.kind === "Legend" ? m.HPper + " HP per hero" : m.HP + " HP") + " · Flame " + m.F;
  }
  function listHtml() {
    var ms = all();
    return "<p>Start from a foe in the compendium and make it your own: another name, other numbers, other moves. It's then in the fight builder's list with the rest.</p>" +
      '<label>Start from <select data-mon-base>' + byTier(bases(), UI.monBase) + "</select></label><p>" + btn('data-mon="new"', "Make a monster", "kp-main") + "</p>" +
      (ms.length ? ms.map(function (m) {
        return '<div class="kpc-card"><b>' + esc(FOES[m.id].name) + '</b><p class="kp-hint">Tier ' + ROMAN[m.T] + " " + m.kind + ", " + m.role + ", from " + esc(FOES[m.base].name) + ". " + sums(m) + '</p><div class="kp-row">' + btn('data-mon="edit" data-id="' + m.id + '"', "Edit") + btn('data-mon="copy" data-id="' + m.id + '"', "Copy") +
          btn('data-mon="del" data-id="' + m.id + '"', del === m.id ? "Delete it for good?" : "Delete", del === m.id ? "kpf-sure" : "") + "</div></div>";
      }).join("") : '<p class="kp-hint">None yet.</p>');
  }
  function num(m, k, label, hint) { return "<label>" + label + ' <input type="number" inputmode="numeric" min="' + NUMS[k][0] + '" max="' + NUMS[k][1] + '" data-mon-f="' + k + '" value="' + m[k] + '">' + (hint ? '<small class="kp-hint">' + hint + "</small>" : "") + "</label>"; }
  function moveHtml(x, b) { return '<div class="kpo-move"><div><b>' + esc(x[1]) + "</b>" + (x[0] ? ' <span class="kp-hint">' + esc(api.slot(x[0])) + "</span>" : "") + ": " + esc(x[2]) + (x[4] ? ' <small class="kp-hint">' + esc(x[4]) + "</small>" : "") + "</div>" + b + "</div>"; }
  function editHtml() {
    var m = ED, b = FOES[m.base], full = m.add.length >= MAXMOVES, lender = UI.monFrom && lendable(UI.monFrom).length ? UI.monFrom : "";
    var gone = b.list.filter(function (x) { return isMove(x) && m.drop.indexOf(x[1]) >= 0; });
    return '<div class="kp-row">' + btn('data-mon="list"', "‹ All your monsters") + btn('data-mon="use"', "Put it in a fight", "kp-main") + '<span class="kp-hint" role="status" data-mon-said>' + esc(said) + "</span></div>" +
      '<label>Name <input type="text" maxlength="40" data-mon-f="name" placeholder="' + esc("Your " + b.name) + '" value="' + esc(m.name) + '"></label><p class="kp-hint">Made from ' + esc(b.name) + ".</p>" +
      '<div class="kpo-grid"><label>Tier <select data-mon-f="T">' + [1, 2, 3, 4, 5].map(function (T) { return opt(T, ROMAN[T], T === m.T); }).join("") + "</select></label><label>Kind <select data-mon-f=\"kind\"" + (b.kind === "Legend" ? " disabled" : "") + ">" + Object.keys(KINDS).filter(function (k) { return (k === "Legend") === (b.kind === "Legend"); }).map(function (k) { return opt(k, KINDS[k], k === m.kind); }).join("") +
      '</select></label><label>Role <select data-mon-f="role">' + ROLES.map(function (r) { return opt(r, r.charAt(0).toUpperCase() + r.slice(1), r === m.role); }).join("") + "</select></label></div>" +
      '<h3>Numbers</h3><p class="kp-hint">Changing the Tier, kind or role moves these by what the rules give. In a fight every foe also gets the full-party bonuses.</p><div class="kpo-grid">' + num(m, "Def", "Defense") + num(m, "guard", "Guard") + num(m, "edge", "Edge") + num(m, "armor", "Armor") +
      (m.kind === "mob" ? num(m, "bodies", "Bodies") + num(m, "thr", "Threshold") : m.kind === "Legend" ? num(m, "HPper", "HP per hero") : num(m, "HP", "HP")) + num(m, "F", "Flame at the start") +
      '<label>Its attacks reach <select data-mon-f="reach">' + REACH.map(function (r, i) { return opt(i, r, i === m.reach); }).join("") + "</select></label></div><p>" + btn('data-mon="usual"', "Set the usual numbers for its Tier, kind and role") + "</p>" +
      "<h3>Moves</h3>" + (b.hand ? '<p class="kp-hint">' + esc(b.name) + "'s own moves come as a set. You can add to them.</p>" : "") +
      b.list.filter(function (x) { return isMove(x) && m.drop.indexOf(x[1]) < 0; }).map(function (x) { return moveHtml(x, b.hand ? "" : btn('data-mon="drop" data-id="' + esc(x[1]) + '" aria-label="Take out ' + esc(x[1]) + '"', "✕")); }).join("") +
      m.add.map(function (a, i) { var x = lendable(a[0]).filter(function (y) { return y[1] === a[1]; })[0]; return moveHtml(x, btn('data-mon="unadd" data-id="' + i + '" aria-label="Take out ' + esc(x[1]) + '"', "✕")); }).join("") +
      (gone.length ? '<div class="kp-row"><span>Taken out</span>' + gone.map(function (x) { return btn('data-mon="keep" data-id="' + esc(x[1]) + '"', "Put back " + esc(x[1])); }).join("") + "</div>" : "") +
      (full ? "" : '<h4>Borrow a move</h4><div class="kpo-grid"><label>From <select data-mon-from>' + opt("", "Pick a foe", !lender) + byTier(Object.keys(FOES).filter(function (k) { return lendable(k).length; }), lender) + "</select></label></div>" +
        (lender ? lendable(lender).map(function (x) { var on = m.add.some(function (a) { return a[0] === lender && a[1] === x[1]; }); return moveHtml(x, btn('data-mon="add" data-id="' + esc(x[1]) + '" aria-label="Add ' + esc(x[1]) + '"' + (on ? " disabled" : ""), on ? "Added" : "Add")); }).join("") : "")) +
      '<h4>Moves you run by hand</h4><p class="kp-hint">The computer doesn\'t play these. In a fight they\'re in the game master\'s tools, with a button that says in the log that it was used.</p>' +
      m.own.map(function (x, i) { return '<fieldset class="kpc-way"><legend>Your move ' + (i + 1) + '</legend><label>Name <input type="text" maxlength="40" data-mon-own="name" data-n="' + i + '" value="' + esc(x.name) + '"></label><label>What it does <textarea rows="2" maxlength="400" data-mon-own="text" data-n="' + i + '">' + esc(x.text) + "</textarea></label>" + btn('data-mon="unown" data-id="' + i + '"', "Remove") + "</fieldset>"; }).join("") +
      (m.own.length < MAXMOVES ? "<p>" + btn('data-mon="own"', "Write a move") + "</p>" : "");
  }
  function draw() {
    var sc = root.querySelector(".kpa-scroll"), top = sc && root.querySelector(".kpo-page") ? sc.scrollTop : 0;
    var body = '<div class="kpc kpc-page kpo-page">' + (ED ? editHtml() : btn('data-mon="out"', "‹ Back to the fight") + listHtml()) + "</div>";
    root.innerHTML = '<div class="kp' + (api.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(api.APP_HOME) + '">‹ KSBD</a><b>' + (ED ? "Edit a monster" : "Your monsters") + '</b></header><div class="kpa-scroll">' + body + "</div>" : '"><h3>' + (ED ? "Edit a monster" : "Your monsters") + "</h3>" + body) + "</div>";
    sc = root.querySelector(".kpa-scroll"); if (sc) sc.scrollTop = top;
  }
  function open(id) { ED = id ? all().filter(function (m) { return m.id === id; })[0] || null : null; del = null; said = ""; UI.screen = "monsters"; api.render(); }
  function begin(k) { if (!real(k) || NOBASE[k]) return; var m = fresh(k); store(m); open(m.id); }
  function out() { ED = null; UI.setup.enc = "fb"; UI.screen = "setup"; api.saveSetup(); if (api.tab) api.tab("fight"); api.render(); }
  function click(what, id) {
    var sure = del, m = ED; del = null;
    if (what === "open" || what === "list") { open(); return; }
    if (what === "from") { begin(id); return; }
    if (what === "new") { begin(root.querySelector("[data-mon-base]").value); return; }
    if (what === "out") { out(); return; }
    if (what === "edit") { open(id); return; }
    if (what === "copy") { var c = clean(all().filter(function (x) { return x.id === id; })[0]); c.id = fresh(c.base).id; c.name = line(FOES[id].name + " copy", 40); store(c); open(c.id); return; }
    if (what === "del") { if (sure !== id) del = id; else { var o = read(); delete o[id]; write(o); load(); } api.render(); return; }
    if (!m) return;
    if (what === "use") { api.pick(m.id); out(); return; }
    if (what === "usual") Object.assign(m, usual(m.T, m.kind, m.role), m.role === "artillery" ? { reach: 3 } : {});
    if (what === "drop") m.drop.push(id);
    if (what === "keep") m.drop = m.drop.filter(function (n) { return n !== id; });
    if (what === "add") m.add.push([UI.monFrom, id]);
    if (what === "unadd") m.add.splice(+id, 1);
    if (what === "own") m.own.push({ name: "", text: "" });
    if (what === "unown") m.own.splice(+id, 1);
    ED = m = clean(m); store(m); draw(); if (api.after) api.after();
    var f = what === "own" ? root.querySelectorAll('[data-mon-own="name"]') : null; if (f && f.length) f[f.length - 1].focus();
  }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-mon]");
    if (b && !b.disabled) { ev.preventDefault(); click(b.dataset.mon, b.dataset.id); }
    else if (del && UI.screen === "monsters") { del = null; api.render(); }
  });
  function typed(ev) {
    var d = ev.target.dataset || {}, v = ev.target.value, m = ED, k = d.monF;
    if (d.monBase !== undefined) { UI.monBase = v; return; }
    if (!m || UI.screen !== "monsters") return;
    if (d.monFrom !== undefined) { if (ev.type === "change") { UI.monFrom = v; draw(); if (api.after) api.after(); root.querySelector("[data-mon-from]").focus({ preventScroll: true }); } return; }
    if (d.monOwn) m.own[+d.n][d.monOwn] = line(v, d.monOwn === "name" ? 40 : 400);
    else if (k === "name") m.name = line(v, 40);
    else if (/^(T|kind|role)$/.test(k)) {
      if (ev.type !== "change") return;
      // carry on from what's there: only the difference between the two is applied
      var was = usual(m.T, m.kind, m.role), now; m[k] = k === "T" ? +v : v; now = usual(m.T, m.kind, m.role);
      Object.keys(now).forEach(function (n) { m[n] = m[n] !== undefined && was[n] !== undefined ? int(m[n] + now[n] - was[n], NUMS[n], now[n]) : now[n]; });
      ED = m = clean(m); store(m); draw(); if (api.after) api.after(); root.querySelector('[data-mon-f="' + k + '"]').focus({ preventScroll: true }); return;
    } else if (k === "reach") m.reach = int(v, [0, 3], 0);
    else if (k) { if (v === "") return; m[k] = int(v, NUMS[k], m[k]); if (ev.type === "change") ev.target.value = m[k]; }
    else return;
    store(m); var st = root.querySelector("[data-mon-said]"); if (st) st.textContent = said;
  }
  root.addEventListener("input", typed); root.addEventListener("change", typed);

  load();
  return { draw: draw, open: open, all: all, clean: clean, store: store, recs: recs, lend: lend, usual: usual, load: load, canStart: function (k) { return real(k) && !NOBASE[k]; } };
};
