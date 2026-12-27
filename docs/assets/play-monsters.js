/* KSBD play mode: the enemy builder.
 *
 * Loaded before play.js, which calls KSBDMonsters(api). An enemy starts from nothing
 * or from a foe in the compendium: set its name, numbers, weapon and model, put moves
 * together (play-moves.js), borrow moves from other foes, and write some that the
 * game master runs by hand. The builder is UI.screen "monsters", opened from the
 * title screen and the fight builder.
 *
 * Saved in this browser under "ksbd-play-monsters-v1":
 *   { "mo_...": { id, base ("" when it's built from nothing), name, T, kind, role, Def,
 *     guard, hit, edge, armor, HP | HPper | thr and bodies, F, reach, kin, atk: { t, g: [tags] },
 *     look: { m: model, z: size } (LOOKS in play.js), drop: [names of the base's moves left
 *     out], add: [[foe, move]], made: [moves put together], own: [{ name, text }], at } }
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
  var NUMS = { Def: [1, 20], guard: [0, 15], hit: [0, 15], edge: [0, 40], armor: [0, 8], HP: [1, 300], HPper: [1, 90], thr: [1, 15], bodies: [1, 12], F: [0, 10] };
  var TAGS = ["Bladed", "Unarmed", "Bow", "Thrown", "Smashing", "Gun"], KIN = { "": "Mortal, beast or anything else", devil: "A devil", angel: "An angel" };
  // what an enemy built from nothing stands on
  var BLANK = { key: "", name: "Enemy", T: 1, kind: "standard", role: "brute", reach: 0, list: [] };
  var ED = null, del = null, said = "", home = "";
  var MV = window.KSBDMoves({ esc: esc, foes: function () { return bases().filter(function (k) { return FOES[k].T < 6; }); }, foeName: function (k) { return FOES[k].name; }, isMob: function (k) { return FOES[k].kind === "mob"; }, byTier: function (ks, on) { return byTier(ks, on); } });

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function line(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, n); }
  function int(x, r, d) { x = Math.round(+x); return isFinite(x) ? Math.max(r[0], Math.min(r[1], x)) : d; }
  function real(k) { return has(FOES, k) && FOES[k].list && FOES[k].key === k && !FOES[k].own; }
  function bases() { return Object.keys(FOES).filter(function (k) { return real(k) && !NOBASE[k]; }); }
  function baseOf(m) { return m.base ? FOES[m.base] : BLANK; }
  function isMove(m) { return !!m[1] && m[0] !== "note"; }

  // ------------------------------------------------------------ the numbers in docs/rules/foes.md, "Building a foe"
  function half(n) { return Math.round(n * 1.5); }
  function more(n) { return Math.min(12, Math.round(n * 1.25)); }
  function usual(T, kind, role) {
    var o = { Def: { mob: 7, Legend: 9 }[kind] || 8, guard: T + { mob: 1, standard: 2, elite: 3, Legend: 4 }[kind], hit: T, edge: (1 + api.foeBonus) * T + { mob: 0, standard: 1, elite: 1, Legend: 2 }[kind],
      armor: { mob: 0, standard: 0, elite: 1, Legend: 2 }[kind], F: { mob: 0, standard: T - 1, elite: T, Legend: T + 1 }[kind] };
    // a foe's HP was half more than its block printed until December 2026, so it's worked out the old way and raised
    var hp = 6 + 3 * T, x = role === "brute" ? (kind === "Legend" ? 1.25 : 1.5) : role === "skirmisher" ? 0.75 : 1;
    if (role === "brute") { o.Def -= 2; o.edge++; }
    if (role === "skirmisher") o.Def += 2;
    if (role === "artillery") o.Def--;
    if (role === "defender") { o.armor++; o.guard++; }
    if (kind === "mob") { o.thr = T + 2; o.bodies = 6; }
    else if (kind === "Legend") o.HPper = half(Math.round(hp * 0.75 * x));
    else o.HP = half(Math.round(hp * (kind === "elite" ? 1.5 : 1) * x));
    return o;
  }
  function sizes(kind) { return kind === "mob" ? ["thr", "bodies"] : kind === "Legend" ? ["HPper"] : ["HP"]; }

  // ------------------------------------------------------------ the records
  function clean(m) {
    if (!isObj(m) || !ID.test(m.id) || m.base !== "" && (!real(m.base) || NOBASE[m.base])) return null;
    var b = baseOf(m), T = int(m.T, [1, 5], Math.min(5, b.T)), leg = b.kind === "Legend";
    var kind = leg ? "Legend" : has(KINDS, m.kind) && (m.kind !== "Legend" || !m.base) ? m.kind : b.kind, role = ROLES.indexOf(m.role) >= 0 ? m.role : b.role, u = usual(T, kind, role);
    // an enemy saved before the stat blocks printed their full HP (no `v`) keeps the HP it fought with
    if (!(m.v >= 2)) { m = Object.assign({}, m); ["HP", "HPper"].forEach(function (k) { if (+m[k]) m[k] = half(Math.min(+m[k], k === "HP" ? 200 : 60)); }); }
    // before v 3 the block left out what every foe got in a fight: its Tier to hit, three times its Tier in damage, a quarter more bodies
    if (!(m.v >= 3)) {
      m = Object.assign({}, m, { hit: T });
      if (isFinite(parseInt(m.edge, 10))) m.edge = int(m.edge, [0, 25]) + 3 * T;
      if (+m.bodies) m.bodies = more(m.bodies);
      if (Array.isArray(m.made)) m.made = m.made.map(function (x) { return isObj(x) && +x.n && x.p !== "trait" ? Object.assign({}, x, { n: more(x.n) }) : x; });
    }
    // what foes add to their damage for each Tier (`per`): 3 up to v 3, and none in v 4, when they rolled twice the
    // dice and started with 1 more Flame. A record keeps up when the number changes.
    var per = m.v === 5 ? int(m.per, [0, 9], api.foeBonus) : m.v === 4 ? 0 : 3;
    if (per !== api.foeBonus || m.v === 4) {
      m = Object.assign({}, m);
      if (isFinite(parseInt(m.edge, 10))) m.edge = Math.max(0, int(m.edge, [0, 40]) + (api.foeBonus - per) * T);
      if (m.v === 4 && isFinite(parseInt(m.F, 10))) m.F = Math.max(0, int(m.F, NUMS.F) - 1);
    }
    var o = { v: 5, per: api.foeBonus, id: m.id, base: m.base, name: line(m.name, 40), T: T, kind: kind, role: role, at: +m.at || 0, reach: int(m.reach, [0, 3], b.reach || 0) };
    ["Def", "guard", "hit", "edge", "armor", "F"].concat(sizes(kind)).forEach(function (k) { o[k] = int(m[k], NUMS[k], u[k]); });
    o.drop = b.hand ? [] : (Array.isArray(m.drop) ? m.drop : []).map(String).filter(function (n, i, all) { return all.indexOf(n) === i && b.list.some(function (x) { return x[1] === n; }); });
    o.add = (Array.isArray(m.add) ? m.add : []).filter(function (a) { return Array.isArray(a) && lendable(a[0]).some(function (x) { return x[1] === a[1]; }); }).slice(0, MAXMOVES).map(function (a) { return [a[0], a[1]]; });
    o.own = (Array.isArray(m.own) ? m.own : []).filter(isObj).slice(0, MAXMOVES).map(function (x) { return { name: line(x.name, 40), text: line(x.text, 400) }; });
    var sig = false;
    o.made = (Array.isArray(m.made) ? m.made : []).map(MV.clean).filter(function (x) {
      if (!x || MV.KINDS[x.p].legend && kind !== "Legend" || x.p === "sig" && sig) return false;
      if (x.p === "sig") sig = true;
      return true;
    }).slice(0, MAXMOVES);
    if (!m.base) o.kin = has(KIN, m.kin) ? m.kin : "";
    if (isObj(m.atk) || !m.base) { var a = isObj(m.atk) ? m.atk : { g: ["Bladed"] }; o.atk = { t: line(a.t, 60).replace(/[();]/g, ""), g: TAGS.filter(function (t) { return Array.isArray(a.g) && a.g.indexOf(t) >= 0; }) }; }
    var look = api.LOOKS.clean(m.look); if (look) o.look = look;
    return o;
  }
  // the moves another foe can lend: those with effects of their own, outside a Legend's phases
  function lendable(k) { return real(k) ? FOES[k].list.filter(function (m) { return isMove(m) && m[5] && (m[3] === "run" || m[3] === "part") && !/^phase/.test(m[0]) && !m[5].pair && !m[5].phase; }) : []; }
  function fresh(k) {
    var b = k ? FOES[k] : BLANK, o = { v: 5, per: api.foeBonus, id: "mo_" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36), base: k, name: "", T: Math.min(5, b.T), kind: b.kind, role: b.role, reach: b.reach || 0 };
    Object.keys(NUMS).forEach(function (n) { if (b[n] !== undefined) o[n] = b[n]; });
    return clean(o);
  }

  // effects from several moves, put together as hooks/foe_blocks.py does. Of two numbers the larger counts
  function merge(into, more) {
    Object.keys(more).forEach(function (k) {
      var v = more[k], w = into[k];
      if (typeof v === "number" && typeof w === "number") into[k] = Math.max(v, w);
      else if (w === "all") return; // clears everything already
      else if (k === "sig" && w) return; // one Signature each: its own first
      else if (Array.isArray(v) && Array.isArray(w)) into[k] = w.concat(copy(v));
      else if (isObj(v) && isObj(w)) merge(w, v);
      else into[k] = copy(v);
    });
    return into;
  }
  function put(m, lent) {
    var b = baseOf(m), names = b.list.map(function (x) { return x[1]; }).concat(m.add.map(function (a) { return a[1]; })), made = m.made.map(function (x) { return MV.build(x, names); }).filter(Boolean), list = b.list.filter(function (x) { return m.drop.indexOf(x[1]) < 0; }).concat(m.add.map(function (a) { return lendable(a[0]).filter(function (x) { return x[1] === a[1]; })[0]; }).filter(Boolean)).concat(made), fx = {};
    list.forEach(function (x) { if (x[5]) merge(fx, x[5]); });
    delete fx.pair;
    var own = m.own.filter(function (x) { return x.name || x.text; }).map(function (x) { return ["", x.name || "Its own move", x.text, "not", "The game master runs this one by hand."]; });
    // a foe whose moves are written out in play.js brings that code along
    var f = b.hand ? Object.assign({}, b) : { swims: b.swims, moves: "" };
    f.name = m.name || "Your " + (m.base ? b.name : "enemy"); f.block = b.block || b.name;
    if (m.base) f.look = b.name; // its crest
    f.dress = m.look;
    if (m.kin) f[m.kin] = true;
    if (m.atk) f.atk = { text: (m.atk.t || (m.atk.g.length ? "Its weapon" : "Its power")) + " (" + (m.atk.g.join(", ") || "no tag") + ")", tags: m.atk.g };
    ["T", "kind", "role", "Def", "guard", "hit", "edge", "armor", "F", "reach", "HP", "HPper", "thr", "bodies"].forEach(function (k) { if (m[k] === undefined) delete f[k]; else f[k] = m[k]; });
    delete f.pairOf; delete f.sisters;
    ["devil", "angel", "human", "beast", "priest"].concat(b.kin || []).forEach(function (k) { if (b[k]) f[k] = b[k]; });
    if (Object.keys(fx).length || !b.hand) api.wire(f, fx, list.concat(own));
    f.key = m.id; f.list = list.concat(own); f.hand = false; f.where = "Your enemies"; f.kin = m.kin || b.kin; f.at = undefined; f.own = true; f.lent = !!lent; f.rec = m;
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
    return "Defense " + m.Def + " · Guard " + m.guard + " · To hit +" + m.hit + " · Damage +" + m.edge + " · Armor " + m.armor + " · " + (m.kind === "mob" ? m.bodies + " bodies, threshold " + m.thr : m.kind === "Legend" ? m.HPper + " HP per hero" : m.HP + " HP") + " · Flame " + m.F;
  }
  function listHtml() {
    var ms = all();
    return "<p>Build an enemy from nothing, or start from one in the compendium and change it. It's then in the fight builder's list with the rest, and the game master can add it in the middle of a fight.</p>" +
      "<p>" + btn('data-mon="blank"', "Build one from nothing", "kp-main") + "</p>" +
      '<label>Or start from <select data-mon-base>' + byTier(bases(), UI.monBase) + "</select></label><p>" + btn('data-mon="new"', "Change this one") + "</p>" + (ms.length ? "<h3>Your enemies</h3>" : "") +
      (ms.length ? ms.map(function (m) {
        return '<div class="kpc-card">' + api.LOOKS.pic(m.look, "kp-lookpic") + '<b>' + esc(FOES[m.id].name) + '</b><p class="kp-hint">Tier ' + ROMAN[m.T] + " " + m.kind + ", " + m.role + (m.base ? ", from " + esc(FOES[m.base].name) : "") + ". " + sums(m) + '</p><div class="kp-row">' + btn('data-mon="edit" data-id="' + m.id + '"', "Edit") + btn('data-mon="copy" data-id="' + m.id + '"', "Copy") +
          btn('data-mon="del" data-id="' + m.id + '"', del === m.id ? "Delete it for good?" : "Delete", del === m.id ? "kpf-sure" : "") + "</div></div>";
      }).join("") : '<p class="kp-hint">None yet.</p>');
  }
  function num(m, k, label, hint) { return "<label>" + label + ' <input type="number" inputmode="numeric" min="' + NUMS[k][0] + '" max="' + NUMS[k][1] + '" data-mon-f="' + k + '" value="' + m[k] + '">' + (hint ? '<small class="kp-hint">' + hint + "</small>" : "") + "</label>"; }
  function moveHtml(x, b) { return '<div class="kpo-move"><div><b>' + esc(x[1]) + "</b>" + (x[0] ? ' <span class="kp-hint">' + esc(api.slot(x[0])) + "</span>" : "") + ": " + esc(x[2]) + (x[4] ? ' <small class="kp-hint">' + esc(x[4]) + "</small>" : "") + "</div>" + b + "</div>"; }
  function editHtml() {
    var m = ED, b = baseOf(m), leg = m.base && b.kind === "Legend", full = m.add.length >= MAXMOVES, lender = UI.monFrom && lendable(UI.monFrom).length ? UI.monFrom : "";
    var gone = b.list.filter(function (x) { return isMove(x) && m.drop.indexOf(x[1]) >= 0; }), atk = m.atk || { t: "", g: [] };
    var sigs = b.list.filter(function (x) { return x[0] === "sig" && m.drop.indexOf(x[1]) < 0; }).length + m.add.filter(function (a) { return lendable(a[0]).some(function (x) { return x[0] === "sig" && x[1] === a[1]; }); }).length + m.made.filter(function (x) { return x.p === "sig"; }).length;
    return '<div class="kp-row">' + btn('data-mon="list"', "‹ All your enemies") + btn('data-mon="use"', "Put it in a fight", "kp-main") + '<span class="kp-hint" role="status" data-mon-said>' + esc(said) + "</span></div>" +
      '<label>Name <input type="text" maxlength="40" data-mon-f="name" placeholder="' + esc("Your " + (m.base ? b.name : "enemy")) + '" value="' + esc(m.name) + '"></label>' + (m.base ? '<p class="kp-hint">Made from ' + esc(b.name) + ".</p>" : "") +
      '<div class="kpo-grid"><label>Tier <select data-mon-f="T">' + [1, 2, 3, 4, 5].map(function (T) { return opt(T, ROMAN[T], T === m.T); }).join("") + "</select></label><label>Kind <select data-mon-f=\"kind\"" + (leg ? " disabled" : "") + ">" + Object.keys(KINDS).filter(function (k) { return !m.base || (k === "Legend") === !!leg; }).map(function (k) { return opt(k, KINDS[k], k === m.kind); }).join("") +
      '</select></label><label>Role <select data-mon-f="role">' + ROLES.map(function (r) { return opt(r, r.charAt(0).toUpperCase() + r.slice(1), r === m.role); }).join("") + "</select></label>" +
      (m.base ? "" : '<label>What it is <select data-mon-f="kin">' + Object.keys(KIN).map(function (k) { return opt(k, KIN[k], k === m.kin); }).join("") + "</select></label>") + "</div>" +
      '<div data-mon-sum>' + sumHtml(m) + "</div>" +
      "<h3>Model</h3>" + api.LOOKS.html('data-look="mon"', m.look) +
      '<h3>Numbers</h3><p class="kp-hint">Changing the Tier, kind or role moves these by what the rules give. It fights with exactly these.</p><div class="kpo-grid">' + num(m, "Def", "Defense") + num(m, "guard", "Guard") + num(m, "hit", "To hit") + num(m, "edge", "Damage bonus") + num(m, "armor", "Armor") +
      (m.kind === "mob" ? num(m, "bodies", "Bodies") + num(m, "thr", "Threshold") : m.kind === "Legend" ? num(m, "HPper", "HP per hero") : num(m, "HP", "HP")) + num(m, "F", "Flame at the start") +
      '<label>Its attacks reach <select data-mon-f="reach">' + REACH.map(function (r, i) { return opt(i, r, i === m.reach); }).join("") + "</select></label></div><p>" + btn('data-mon="usual"', "Set the usual numbers for its Tier, kind and role") + "</p>" +
      '<h3>What it fights with</h3><label>In words <input type="text" maxlength="60" data-mon-atk placeholder="' + esc(m.atk ? "A chipped cleaver" : api.attacks(m.base) || "Nothing") + '" value="' + esc(atk.t) + '"></label><div class="kp-row kpo-tags" role="group" aria-label="Attack tags">' + TAGS.map(function (t) { return '<button type="button" class="kp-btn kp-sm' + (atk.g.indexOf(t) >= 0 ? " kp-on" : "") + '" aria-pressed="' + (atk.g.indexOf(t) >= 0) + '" data-mon="tag" data-id="' + t + '">' + t + "</button>"; }).join("") +
      (m.base && m.atk ? btn('data-mon="unatk"', "Back to " + esc(b.name) + "'s own") : "") + '</div><p class="kp-hint">' + (m.atk ? "Pick every tag that fits. Fire, spells and whips have none. A Gun has to be loaded, unless it has the passive for that." : "It fights with what " + esc(b.name) + " does until you change this.") + "</p>" +
      '<h3>Moves</h3><p class="kp-hint">' + { mob: "One move is usual for a mob.", standard: "Two moves are usual for a standard enemy.", elite: "Three or four moves are usual for an elite.", Legend: "Two or three moves for each phase, and a Signature, are usual for a Legend." }[m.kind] + " The computer plays these, and you can pick them yourself when you run the foes.</p>" + (b.hand ? '<p class="kp-hint">' + esc(b.name) + "'s own moves come as a set. You can add to them.</p>" : "") +
      b.list.filter(function (x) { return isMove(x) && m.drop.indexOf(x[1]) < 0; }).map(function (x) { return moveHtml(x, b.hand ? "" : btn('data-mon="drop" data-id="' + esc(x[1]) + '" aria-label="Take out ' + esc(x[1]) + '"', "✕")); }).join("") +
      m.add.map(function (a, i) { var x = lendable(a[0]).filter(function (y) { return y[1] === a[1]; })[0]; return moveHtml(x, btn('data-mon="unadd" data-id="' + i + '" aria-label="Take out ' + esc(x[1]) + '"', "✕")); }).join("") +
      (gone.length ? '<div class="kp-row"><span>Taken out</span>' + gone.map(function (x) { return btn('data-mon="keep" data-id="' + esc(x[1]) + '"', "Put back " + esc(x[1])); }).join("") + "</div>" : "") +
      m.made.map(MV.form).join("") +
      (m.made.length < MAXMOVES ? '<h4>Make a move</h4><div class="kpo-kinds">' + Object.keys(MV.KINDS).filter(function (p) { return !MV.KINDS[p].legend || m.kind === "Legend"; }).map(function (p) { var had = p === "sig" && sigs; return btn('data-mon="make" data-id="' + p + '"' + (had ? ' disabled title="It has a Signature already"' : ""), esc(MV.KINDS[p].label)); }).join("") + "</div>" : "") +
      (full ? "" : '<h4>Borrow a move</h4><div class="kpo-grid"><label>From <select data-mon-from>' + opt("", "Pick a foe", !lender) + byTier(Object.keys(FOES).filter(function (k) { return lendable(k).length; }), lender) + "</select></label></div>" +
        (lender ? lendable(lender).map(function (x) { var on = m.add.some(function (a) { return a[0] === lender && a[1] === x[1]; }); return moveHtml(x, btn('data-mon="add" data-id="' + esc(x[1]) + '" aria-label="Add ' + esc(x[1]) + '"' + (on ? " disabled" : ""), on ? "Added" : "Add")); }).join("") : "")) +
      '<h4>Moves you run by hand</h4><p class="kp-hint">For anything the lists above can\'t do. The computer doesn\'t play these: in a fight they\'re in the game master\'s tools, with a button that says in the log that it was used.</p>' +
      m.own.map(function (x, i) { return '<fieldset class="kpc-way"><legend>Your move ' + (i + 1) + '</legend><label>Name <input type="text" maxlength="40" data-mon-own="name" data-n="' + i + '" value="' + esc(x.name) + '"></label><label>What it does <textarea rows="2" maxlength="400" data-mon-own="text" data-n="' + i + '">' + esc(x.text) + "</textarea></label>" + btn('data-mon="unown" data-id="' + i + '"', "Remove") + "</fieldset>"; }).join("") +
      (m.own.length < MAXMOVES ? "<p>" + btn('data-mon="own"', "Write a move") + "</p>" : "");
  }
  // what it costs in a fight, and whatever is past the usual for its Tier, kind and role: the points don't count that
  function sumHtml(m) {
    var u = usual(m.T, m.kind, m.role), L = { Def: "Defense", guard: "Guard", hit: "To hit", edge: "Damage bonus", armor: "Armor", HP: "HP", HPper: "HP per hero", thr: "Threshold", bodies: "Bodies", F: "Flame" }, up = [], down = [];
    Object.keys(L).forEach(function (k) { if (m[k] === undefined || u[k] === undefined || m[k] === u[k] || k === "bodies" && m[k] <= 10 && m[k] >= 4) return; (m[k] > u[k] ? up : down).push(L[k] + (m[k] > u[k] ? " +" : " −") + Math.abs(m[k] - u[k])); });
    return '<p class="kp-hint">' + esc(api.worth(m.id)) + "</p>" + (up.length || down.length ? '<p class="kp-hint">Against the usual for its Tier, kind and role: ' + up.concat(down).join(", ") + ". The points don't count that.</p>" : "");
  }
  function draw() {
    var sc = root.querySelector(".kpa-scroll"), top = sc && root.querySelector(".kpo-page") ? sc.scrollTop : 0;
    var body = '<div class="kpc kpc-page kpo-page">' + (ED ? editHtml() : btn('data-mon="out"', home === "title" ? "‹ Back" : "‹ Back to the fight") + listHtml()) + "</div>";
    root.innerHTML = '<div class="kp' + (api.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(api.APP_HOME) + '">‹ KSBD</a><b>' + (ED ? "Edit an enemy" : "Enemy builder") + '</b></header><div class="kpa-scroll">' + body + "</div>" : '"><h3>' + (ED ? "Edit an enemy" : "Enemy builder") + "</h3>" + body) + "</div>";
    sc = root.querySelector(".kpa-scroll"); if (sc) sc.scrollTop = top;
  }
  function open(id) { ED = id ? all().filter(function (m) { return m.id === id; })[0] || null : null; del = null; said = ""; if (UI.screen !== "monsters") home = UI.screen; UI.screen = "monsters"; api.render(); }
  function begin(k) { if (k !== "" && (!real(k) || NOBASE[k])) return; var m = fresh(k); store(m); open(m.id); }
  function out() { ED = null; UI.setup.enc = "fb"; UI.screen = "setup"; api.saveSetup(); if (api.tab) api.tab("fight"); api.render(); }
  function click(what, id) {
    var sure = del, m = ED; del = null;
    if (what === "open" || what === "list") { open(); return; }
    if (what === "from") { begin(id); return; }
    if (what === "new") { begin(root.querySelector("[data-mon-base]").value); return; }
    if (what === "blank") { begin(""); return; }
    if (what === "out") { if (home === "title") { ED = null; UI.screen = "title"; api.render(); } else out(); return; }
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
    if (what === "make") m.made.push(MV.fresh(id));
    if (what === "unmake") m.made.splice(+id, 1);
    if (what === "tag") { if (!m.atk) m.atk = { t: "", g: [] }; var at = m.atk.g.indexOf(id); if (at < 0) m.atk.g.push(id); else m.atk.g.splice(at, 1); }
    if (what === "unatk") delete m.atk;
    if (what === "own") m.own.push({ name: "", text: "" });
    if (what === "unown") m.own.splice(+id, 1);
    redo(m);
    var f = what === "own" ? root.querySelectorAll('[data-mon-own="name"]') : what === "make" ? root.querySelectorAll('[data-mon-made="name"]') : what === "tag" ? root.querySelectorAll('[data-mon="tag"][data-id="' + id + '"]') : null; if (f && f.length) f[f.length - 1].focus({ preventScroll: what !== "own" });
    if (what === "make" && f.length) f[f.length - 1].closest("fieldset").scrollIntoView({ block: "nearest" });
  }
  function redo(m) { ED = clean(m); store(ED); draw(); if (api.after) api.after(); }
  // a model or a size picked for the enemy being edited
  function dress(patch) { if (!ED || UI.screen !== "monsters") return; ED.look = Object.assign({}, ED.look, patch); redo(ED); }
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
    if (d.monMade) {
      var mv = m.made[+d.n]; if (!mv) return;
      if (d.monMade === "name") mv.name = line(v, 40);
      else { if (ev.type !== "change") return; mv[d.monMade] = v; redo(m); root.querySelector('[data-mon-made="' + d.monMade + '"][data-n="' + d.n + '"]').focus({ preventScroll: true }); return; }
    } else if (d.monAtk !== undefined) { if (!v && !m.atk) return; if (!m.atk) { redo(Object.assign(m, { atk: { t: line(v, 60), g: api.tags(m.base) } })); var w = root.querySelector("[data-mon-atk]"); w.focus({ preventScroll: true }); w.setSelectionRange(v.length, v.length); return; } m.atk.t = line(v, 60).replace(/[();]/g, ""); }
    else if (d.monOwn) m.own[+d.n][d.monOwn] = line(v, d.monOwn === "name" ? 40 : 400);
    else if (k === "name") m.name = line(v, 40);
    else if (k === "kin") m.kin = has(KIN, v) ? v : "";
    else if (/^(T|kind|role)$/.test(k)) {
      if (ev.type !== "change") return;
      // carry on from what's there: only the difference between the two is applied
      var was = usual(m.T, m.kind, m.role), now; m[k] = k === "T" ? +v : v; now = usual(m.T, m.kind, m.role);
      Object.keys(now).forEach(function (n) { m[n] = m[n] !== undefined && was[n] !== undefined ? int(m[n] + now[n] - was[n], NUMS[n], now[n]) : now[n]; });
      ED = m = clean(m); store(m); draw(); if (api.after) api.after(); root.querySelector('[data-mon-f="' + k + '"]').focus({ preventScroll: true }); return;
    } else if (k === "reach") m.reach = int(v, [0, 3], 0);
    else if (k) { if (v === "") return; m[k] = int(v, NUMS[k], m[k]); if (ev.type === "change") ev.target.value = m[k]; }
    else return;
    store(m); var st = root.querySelector("[data-mon-said]"), sm = root.querySelector("[data-mon-sum]"); if (st) st.textContent = said; if (sm) sm.innerHTML = sumHtml(m);
  }
  root.addEventListener("input", typed); root.addEventListener("change", typed);

  load();
  return { dress: dress, moves: MV, draw: draw, open: open, all: all, clean: clean, store: store, recs: recs, lend: lend, usual: usual, load: load, canStart: function (k) { return real(k) && !NOBASE[k]; } };
};
