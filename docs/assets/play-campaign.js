/* KSBD play mode: campaigns.
 *
 * Loaded before play.js, which calls KSBDCampaigns(api). A campaign is a list of
 * scenes in order: story, fight, rest, chapter, level up. This has the builder
 * (UI.screen "campaigns") and plays one through.
 *
 * While a campaign is being played, UI.setup.camp is the run: a copy of the
 * campaign, the scene it's at and how the fights went. The setup screen then shows
 * the scene in place of the fight picker, so the party, friends and options work
 * as for any fight. The campaign has a party, Wounds, Halo, Scars and Debt of its
 * own: what one-off fights use waits in UI.setup.campOwn, and leave() puts it back.
 *
 * Saved in this browser: the campaigns under "ksbd-play-campaigns-v1",
 *   { "k:...": { id, name, about, v, at, scenes: [{ id, t, title, text, ... }] } }
 * and how far each has got under "ksbd-play-runs-v1",
 *   { "k:...": the run, with state: the party and what it carries }.
 * A fight scene is { src: "set", enc, tier } or { src: "own", fb }: fb is a copy of a
 * saved fight, with its map if that's the player's own, kept up to date by sync().
 * Any new field must be added to clean() or it is dropped.
 */
window.KSBDCampaigns = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, HEROES = api.HEROES, ROMAN = api.ROMAN, FIGHTS = api.FIGHTS, MAPS = api.MAPS, NET = api.NET;
  var KEY = "ksbd-play-campaigns-v1", RUNS = "ksbd-play-runs-v1", ID = /^k:\w{1,30}$/;
  var MAXSCENES = 40, MAXTEXT = 2000;
  var KINDS = { story: "Story", fight: "Fight", rest: "Rest", chapter: "Chapter", grow: "Level up" };
  var CARRIED = ["wounds", "halo", "scars", "debt"], STATE = ["party", "mode", "lieut"].concat(CARRIED), FIELDS = STATE.concat(["enc", "lastEnc", "map", "tier", "fb"]);
  var ED = null, del = null, said = "";

  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function line(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, n); }
  function prose(s) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\r/g, "").slice(0, MAXTEXT); }
  function int(x, a, b) { x = Math.round(+x); return isFinite(x) ? Math.max(a, Math.min(b, x)) : a; }
  function newId() { return Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

  // ------------------------------------------------------------ campaigns and runs, checked
  function cleanScene(s) {
    if (!isObj(s) || !has(KINDS, s.t)) return null;
    var o = { id: typeof s.id === "string" && /^\w{1,30}$/.test(s.id) ? s.id : newId(), t: s.t, title: line(s.title, 80), text: prose(s.text) };
    if (s.t === "rest") o.long = s.long !== false;
    if (s.t === "grow") { o.tier = s.tier !== false; o.xp = int(s.xp, 0, 99); }
    if (s.t === "fight") {
      var fb = s.src === "own" && FIGHTS.clean(s.fb);
      if (fb && fb.foes.length) { o.src = "own"; o.fb = fb; }
      else { o.src = "set"; o.enc = api.ENCOUNTERS.some(function (e) { return e.id === s.enc; }) ? s.enc : "alley"; o.tier = int(s.tier, 0, 5); }
    }
    return o;
  }
  function clean(c) {
    var seen = {}, out = { id: ID.test(c.id) ? c.id : "k:" + newId(), v: 1, at: +c.at || 0, name: line(c.name, 60), about: prose(c.about), scenes: [] };
    (Array.isArray(c.scenes) ? c.scenes : []).slice(0, MAXSCENES).forEach(function (s) {
      s = cleanScene(s); if (!s) return;
      while (seen[s.id]) s.id = newId();
      seen[s.id] = 1; out.scenes.push(s);
    });
    return out;
  }
  function cleanRun(r) {
    var o = clean(r), res = {};
    o.i = int(r.i, 0, o.scenes.length); o.xp = int(r.xp, 0, 9999);
    if (isObj(r.res)) Object.keys(r.res).forEach(function (k) { if (/^\w{1,30}$/.test(k) && /^(win|lose|done|skip)$/.test(r.res[k])) res[k] = r.res[k]; });
    o.res = res;
    if (isObj(r.snap) && /^\w{1,30}$/.test(r.snap.id)) { o.snap = { id: r.snap.id, lost: !!r.snap.lost }; CARRIED.forEach(function (f) { o.snap[f] = isObj(r.snap[f]) ? copy(r.snap[f]) : {}; }); }
    return o;
  }
  function read(key) { var o; try { o = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { o = null; } return isObj(o) ? o : {}; }
  function write(key, o) { try { localStorage.setItem(key, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function all() { var o = read(KEY); return Object.keys(o).filter(function (k) { return ID.test(k) && isObj(o[k]); }).map(function (k) { o[k].id = k; return clean(o[k]); }).sort(function (a, b) { return b.at - a.at; }); }
  function byId(id) { return all().filter(function (c) { return c.id === id; })[0] || null; }
  function store(c) { var o = read(KEY); c.at = Date.now(); o[c.id] = c; said = write(KEY, o) ? "Saved on this device as you go." : "Couldn't save: this browser's storage is full or turned off."; }
  function runOf(id) { var r = read(RUNS)[id]; if (!isObj(r)) return null; r.id = id; var o = cleanRun(r); o.state = isObj(r.state) ? r.state : {}; return o; }
  function drop(key, id) { var o = read(key); delete o[id]; write(key, o); }
  // fights are copies: take the saved fight as it is now, if it's still there
  function sync(c) {
    c.scenes.forEach(function (s) {
      var f = s.fb && s.fb.id && FIGHTS.saved().filter(function (x) { return x.id === s.fb.id; })[0];
      if (f && f.foes.length) s.fb = FIGHTS.withOwnMap(f);
    });
    return c;
  }

  // ------------------------------------------------------------ playing one
  function run() { return UI.setup.camp || null; }
  function scene(r) { r = r || run(); return r && r.scenes[r.i] || null; }
  function label(s) { return s.title || (s.t === "fight" ? fightName(s) : s.t === "rest" ? (s.long ? "Long rest" : "Short rest") : KINDS[s.t]); }
  function fightName(s) { return s.src === "own" ? FIGHTS.title(s.fb) : api.ENCOUNTERS.filter(function (e) { return e.id === s.enc; })[0].name; }
  function put(from, fields) { fields.forEach(function (f) { if (from[f] === undefined) delete UI.setup[f]; else UI.setup[f] = copy(from[f]); }); }
  function take(fields) { var o = {}; fields.forEach(function (f) { if (UI.setup[f] !== undefined) o[f] = copy(UI.setup[f]); }); return o; }
  // the heroes friends have brought to the open room stay in the party
  function withGuests(fn) {
    var was = UI.setup.party || {}, ks = NET.host ? Object.keys(was).filter(function (k) { return HEROES[k] && HEROES[k].net; }) : [];
    fn();
    UI.setup.party = UI.setup.party || {};
    ks.forEach(function (k) { UI.setup.party[k] = was[k]; });
    if (NET.host) UI.setup.mode = "party";
  }
  // the fight the setup screen and newGame() will use
  function arrive() {
    var s = scene(); if (!s || s.t !== "fight") return;
    UI.setup.map = "";
    if (s.src === "own") { UI.setup.enc = "fb"; UI.setup.fb = copy(s.fb); } else { UI.setup.enc = s.enc; UI.setup.tier = s.tier; }
  }
  // Start or go on with a campaign. False if it's gone.
  function enter(id) {
    leave();
    var c = byId(id), r = runOf(id), fresh = !r;
    if (c) sync(c);
    if (!c && !r || !(c || r).scenes.length) return false;
    if (fresh) { r = Object.assign(copy(c), { i: 0, xp: 0, res: {} }); r.state = { party: copy(UI.setup.party), mode: UI.setup.mode }; }
    else if (c) { // the campaign may have been edited since: find the place again
      var at = scene(r), k = at ? c.scenes.map(function (s) { return s.id; }).indexOf(at.id) : -1;
      r.i = k >= 0 ? k : Math.min(r.i, c.scenes.length);
      r.name = c.name; r.about = c.about; r.scenes = copy(c.scenes);
    }
    var own = NET.ownSetup(take(FIELDS)), st = r.state;
    delete r.state;
    withGuests(function () { put(st, FIELDS); });
    UI.setup.campOwn = own; UI.setup.camp = r;
    arrive(); api.saveSetup();
    return fresh ? "new" : "on";
  }
  // Put the one-off fights' party back. The run is kept for next time.
  function leave() {
    if (!run()) return;
    keep();
    var own = UI.setup.campOwn || {};
    withGuests(function () { put(own, FIELDS); });
    delete UI.setup.camp; delete UI.setup.campOwn;
    api.saveSetup();
  }
  // called with every saveSetup()
  function keep() {
    var r = run(); if (!r || NET.guest) return;
    var o = read(RUNS); o[r.id] = Object.assign({}, r, { at: Date.now(), state: take(STATE) }); write(RUNS, o);
  }
  function go(i) {
    var r = run(), f = api.saved();
    if (f && f.camp && f.camp.id === r.id) api.dropFight(); // it belonged to the scene we're leaving
    r.i = int(i, 0, r.scenes.length); delete r.snap;
    arrive(); api.saveSetup();
  }
  // Before a fight: remember what the party had, so that a lost or abandoned one can be played again from there.
  function begin() {
    var r = run(), s = scene(); if (!s || s.t !== "fight") return;
    if (r.snap && r.snap.id === s.id) CARRIED.forEach(function (f) { UI.setup[f] = copy(r.snap[f]); });
    r.snap = { id: s.id };
    CARRIED.forEach(function (f) { r.snap[f] = copy(UI.setup[f] || {}); });
    arrive(); api.saveSetup();
  }
  // what a fight carries to know where it belongs
  function tag() { var r = run(), s = scene(); return s && s.t === "fight" ? { id: r.id, sid: s.id, name: r.name } : null; }
  // A saved fight is being resumed: be in its campaign, or in none.
  function resume(t) {
    if (!t) { leave(); return null; }
    if (!run() || run().id !== t.id) enter(t.id);
    var now = tag();
    if (now && now.id === t.id && now.sid === t.sid) return now;
    leave(); return null;
  }
  // a Debt paid off stays paid if the fight is played again
  function paid(k) { var r = run(), d = r && r.snap && r.snap.debt; if (d && d[k]) d[k]--; }
  function over(how) {
    var r = run(), s = scene(); if (!s) return;
    r.res[s.id] = how;
    if (how === "win") go(r.i + 1); else if (r.snap) r.snap.lost = true;
  }
  function next(skip) {
    var r = run(), s = scene(); if (!s) return;
    var done = r.res[s.id] === "done";
    if (s.t === "fight") { if (r.res[s.id] !== "lose") r.res[s.id] = "skip"; }
    else if (skip) { if (!done) r.res[s.id] = "skip"; }
    else {
      if (s.t === "rest") { UI.setup.halo = {}; if (s.long) UI.setup.wounds = {}; }
      if (s.t === "chapter") UI.setup.scars = {};
      if (s.t === "grow" && !done) { r.xp += s.xp; if (s.tier) climb(); }
      r.res[s.id] = "done";
    }
    go(r.i + 1);
  }
  // the same quick-start hero a Tier up, if there is one
  function grown(k) {
    var h = HEROES[k], b = h && (h.base || k);
    return h && !h.custom && Object.keys(HEROES).filter(function (x) { return HEROES[x].base === b && HEROES[x].T === (h.T || 1) + 1; })[0] || null;
  }
  function team() { var p = UI.setup.party || {}; return Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && HEROES[k]; }); }
  function climb() {
    UI.setup.scars = {}; // Scars clear at story milestones
    team().forEach(function (k) {
      var to = grown(k); if (!to) return;
      ["party", "lieut"].concat(CARRIED).forEach(function (f) { var o = UI.setup[f]; if (o && has(o, k)) { o[to] = o[k]; delete o[k]; } });
      NET.reseat(k, to);
    });
  }
  // A friend's hero has a new key in each room. If this campaign knew them, they still have what they carried.
  function known(key) {
    var end = key.replace(/^c:[^-]*/, ""), r = run(); if (!r || HEROES[key] && team().indexOf(key) >= 0) return;
    var old = {};
    CARRIED.concat("lieut").forEach(function (f) { Object.keys(UI.setup[f] || {}).forEach(function (k) { if (k !== key && /^c:p[^-]*-/.test(k) && k.replace(/^c:[^-]*/, "") === end && !(HEROES[k] && team().indexOf(k) >= 0)) old[k] = 1; }); });
    Object.keys(old).forEach(function (k) {
      CARRIED.concat("lieut").forEach(function (f) { var o = UI.setup[f]; if (o && has(o, k)) { o[key] = o[k]; delete o[k]; } if (r.snap && r.snap[f] && has(r.snap[f], k)) { r.snap[f][key] = r.snap[f][k]; delete r.snap[f][k]; } });
    });
  }

  // ------------------------------------------------------------ the scene, on the setup screen
  function paras(t) { return t.split(/\n+/).filter(function (x) { return x.trim(); }).map(function (x) { return "<p>" + esc(x) + "</p>"; }).join(""); }
  function btn(attrs, text, cls) { return '<button type="button" class="kp-btn kp-sm' + (cls ? " " + cls : "") + '" ' + attrs + ">" + text + "</button>"; }
  function place(r) { return r.i < r.scenes.length ? "Scene " + (r.i + 1) + " of " + r.scenes.length : "The end"; }
  function canFight() { return team().some(function (k) { return ((UI.setup.wounds || {})[k] || 0) < 4; }); }
  function tally(r) {
    var n = { win: 0, lose: 0 };
    r.scenes.forEach(function (s) { if (s.t === "fight" && has(n, r.res[s.id])) n[r.res[s.id]]++; });
    return (n.win || n.lose ? n.win + (n.win === 1 ? " fight won" : " fights won") + (n.lose ? ", " + n.lose + " lost" : "") + ". " : "") + (r.xp ? r.xp + " XP earned by each hero." : "");
  }
  function fightHtml(s) {
    var e = api.findEnc(UI.setup.enc); if (!e) return "";
    var names = {}, n = team().length;
    e.foes.filter(function (f) { return f[1] <= Math.max(1, n); }).forEach(function (f) { var x = api.FOES[f[0]].name; names[x] = (names[x] || 0) + 1; });
    return '<div class="kpc-fight">' + MAPS.thumb(MAPS.clean(e.map)) + "<div><b>" + esc(fightName(s)) + '</b> <span class="kp-pill">' + esc(e.level) + '</span><p class="kp-hint">' + Object.keys(names).map(function (x) { return (names[x] > 1 ? names[x] + " × " : "") + esc(x); }).join(", ") + "</p></div></div>" +
      (run().snap && run().snap.lost ? "<p><b>The party lost this fight.</b> Try it again as they were before it, or go on with the Wounds they took.</p>" : "") +
      (canFight() ? "" : '<p class="kpf-warn">⚠ Nobody in the party can fight. Pick a hero, or skip to the next rest.</p>');
  }
  function restHtml(s) {
    var w = team().filter(function (k) { return (UI.setup.wounds || {})[k]; }).map(function (k) { var x = UI.setup.wounds[k]; return esc(HEROES[k].name) + ": " + x + (x > 1 ? " Wounds" : " Wound"); });
    return '<p class="kp-hint">' + (s.long ? "A long rest clears every Wound and puts out any Halo." + (w.length ? " Now: " + w.join(", ") + "." : "") : "A short rest puts out any Halo. Wounds stay until a long rest.") + "</p>";
  }
  function growHtml(s) {
    var done = run().res[s.id] === "done";
    var own = team().filter(function (k) { return HEROES[k].custom; }), top = team().filter(function (k) { return !HEROES[k].custom && !grown(k); });
    return (s.xp ? "<p><b>Each hero earns " + s.xp + " XP.</b></p>" : "") + (s.tier ? "<p><b>Everyone climbs a Tier.</b> Scars clear.</p>" : "") + (done ? '<p class="kp-hint">The party has already had this.</p>' :
      '<ul class="kp-hint">' + (s.tier ? team().filter(grown).map(function (k) { return "<li>" + esc(HEROES[k].name) + " goes to Tier " + ROMAN[(HEROES[k].T || 1) + 1] + ".</li>"; }).join("") + top.map(function (k) { return "<li>" + esc(HEROES[k].name) + " stays at Tier " + ROMAN[HEROES[k].T] + ": quick-start heroes stop there.</li>"; }).join("") : s.xp && team().some(function (k) { return !HEROES[k].custom; }) ? "<li>Quick-start heroes don't spend XP. They grow when they climb a Tier.</li>" : "") +
      own.map(function (k) { var h = HEROES[k]; return "<li>" + esc(h.name) + " is at Tier " + ROMAN[h.T || 1] + ". " + (h.net ? "Their player raises them in the character creator, then gives them back and brings them again." : 'Raise them in the <a href="' + esc(api.creator) + '">character creator</a> and come back.') + "</li>"; }).join("") + "</ul>");
  }
  function setupHtml() {
    var r = run(), s = scene(), end = !s;
    return '<h3>2. The story</h3><div class="kpc"><p class="kp-hint">' + esc(r.name || "Your campaign") + " · " + place(r) + (r.xp ? " · " + r.xp + " XP" : "") + "</p>" +
      (r.i === 0 && r.about ? '<div class="kpc-prose">' + paras(r.about) + "</div>" : "") +
      '<h2 class="kpc-title' + (s && s.t === "chapter" ? " kpc-chapter" : "") + '">' + esc(end ? "The end" : label(s)) + "</h2>" +
      (end ? "<p>That was the last scene. " + esc(tally(r)) + "</p>" : '<div class="kpc-prose">' + paras(s.text) + "</div>" +
        (s.t === "fight" ? fightHtml(s) : s.t === "rest" ? restHtml(s) : s.t === "grow" ? growHtml(s) : s.t === "chapter" ? '<p class="kp-hint">A new session: a hero who took a Scar can take one again.</p>' : "")) +
      '<div class="kp-row kpc-nav">' + (s && s.t === "fight" && r.snap && r.snap.lost ? btn('data-camp="next"', "Go on anyway") : "") +
      (r.i ? btn('data-camp="back"', "‹ Previous scene") : "") + (s && s.t !== "story" && !(r.snap && r.snap.lost) ? btn('data-camp="skip"', "Skip this scene") : "") + btn('data-camp="list"', "Leave the campaign") + "</div></div>";
  }
  function goHtml() {
    var s = scene(), r = run();
    if (s && s.t === "fight") return '<button type="button" class="kp-btn kp-main" data-cmd="start"' + (canFight() ? "" : " disabled") + ">" + (r.snap && r.snap.lost ? "Try again" : "Start the fight") + "</button>";
    return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="' + (s ? "next" : "finish") + '">' + (!s ? "Finish" : s.t === "rest" ? "Rest" : s.t === "chapter" ? "Begin" : "Go on") + "</button>";
  }
  // the buttons after a fight
  function overHtml(how, small) {
    var c = "kp-btn kp-main" + (small ? " kp-sm" : "");
    return how === "win" ? '<button type="button" class="' + c + '" data-cmd="setup">Go on</button>'
      : '<button type="button" class="' + c + '" data-cmd="again">Try again</button>' + (small ? "" : ' <button type="button" class="kp-btn" data-camp="next">Go on anyway</button> <button type="button" class="kp-btn" data-cmd="setup">Change the party</button>');
  }
  // what the friends in the room see between fights
  function lobby() {
    var r = run(), s = scene(); if (!r) return null;
    return { name: r.name || "A campaign", at: place(r), title: s ? label(s) : "The end", text: (r.i === 0 && r.about ? r.about + "\n" : "") + (s ? s.text : tally(r)), fight: !!s && s.t === "fight", tier: !!s && s.t === "grow" && s.tier };
  }

  // ------------------------------------------------------------ the builder
  function open(id) { leave(); ED = id ? { c: sync(byId(id)), open: "" } : null; del = null; said = ""; UI.screen = "campaigns"; api.render(); if (!api.APP) root.scrollIntoView({ block: "start" }); }
  function listHtml() {
    var cs = all(), rs = read(RUNS), ids = cs.map(function (c) { return c.id; });
    // a friend's campaign, taken over from them: only the run is here
    Object.keys(rs).forEach(function (id) { if (ID.test(id) && ids.indexOf(id) < 0) { var r = runOf(id); if (r) { r.lent = true; cs.push(r); } } });
    return "<p>A campaign is a story in scenes: fights, rests and whatever happens between them, played in order. The party keeps its Wounds, Halo, Scars and Debt from one fight to the next, apart from the fights you play on their own.</p>" +
      '<p><button type="button" class="kp-btn kp-main" data-camp="new">New campaign</button></p>' +
      (cs.length ? cs.map(function (c) {
        var r = c.lent ? c : runOf(c.id), n = c.scenes.length, fights = c.scenes.filter(function (s) { return s.t === "fight"; }).length, a = 'data-id="' + c.id + '" ';
        return '<div class="kpc-card"><b>' + esc(c.name || "Unnamed campaign") + '</b><p class="kp-hint">' + n + (n === 1 ? " scene, " : " scenes, ") + fights + (fights === 1 ? " fight" : " fights") + (r ? ". " + place(r) + (r.scenes[r.i] ? ": " + esc(label(r.scenes[r.i])) : "") : "") + "." + (c.lent ? " Taken over from a friend." : "") + "</p>" +
          '<div class="kp-row">' + btn(a + 'data-camp="play"' + (n ? "" : " disabled"), r ? "Continue" : "Play", "kp-main") + (c.lent ? "" : btn(a + 'data-camp="edit"', "Edit")) +
          (r && !c.lent ? btn(a + 'data-camp="restart"', del === "r" + c.id ? "Start over? Progress is lost" : "Start over", del === "r" + c.id ? "kpf-sure" : "") : "") +
          btn(a + 'data-camp="del"', del === c.id ? "Delete it for good?" : "Delete", del === c.id ? "kpf-sure" : "") + "</div></div>";
      }).join("") : '<p class="kp-hint">None yet.</p>');
  }
  function opt(v, text, on) { return '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function bodyHtml(s) {
    var f = "";
    if (s.t === "fight") {
      var mine = FIGHTS.saved().filter(function (x) { return x.foes.length; }), id = s.src === "own" ? s.fb.id : "", gone = s.src === "own" && !mine.some(function (x) { return x.id === id; });
      f = '<label>The fight <select data-kpc="fight">' + (gone ? opt("keep", FIGHTS.title(s.fb) + " (no longer in your fights)", true) : "") +
        (mine.length ? '<optgroup label="Your fights">' + mine.map(function (x) { return opt(x.id, x.name, x.id === id); }).join("") + "</optgroup>" : "") +
        '<optgroup label="From the compendium">' + api.ENCOUNTERS.map(function (e) { return opt(e.id, e.name + " (" + e.level + ")", s.src === "set" && s.enc === e.id); }).join("") + "</optgroup></select></label>" +
        (s.src === "set" ? '<label>Its Tier <select data-kpc="tier">' + [0, 1, 2, 3, 4, 5].map(function (t) { return opt(t, t ? "Tier " + ROMAN[t] : "The party's", s.tier === t); }).join("") + "</select></label>" : '<p class="kp-hint">' + esc(FIGHTS.names(s.fb.foes)) + ". Foes you built fight as printed, whatever the party's size.</p>") +
        "<p>" + btn('data-camp="build"', "Build a fight") + ' <span class="kp-hint">Save it there, and it\'s in this list.</span></p>';
    }
    if (s.t === "rest") f = '<label>Which rest <select data-kpc="long">' + opt("1", "Long: clears Wounds and Halo", s.long) + opt("", "Short: puts out Halo", !s.long) + "</select></label>";
    if (s.t === "chapter") f = '<p class="kp-hint">A title card that starts a new session, so everyone can take a Scar again.</p>';
    if (s.t === "grow") f = '<label class="kp-chk"><input type="checkbox" data-kpc="climb"' + (s.tier ? " checked" : "") + '> Everyone climbs a Tier</label><label>XP for each hero <input type="number" inputmode="numeric" min="0" max="99" data-kpc="xp" value="' + s.xp + '"></label><p class="kp-hint">Quick-start heroes climb by themselves, as far as Tier III. Players raise their own characters in the character creator.</p>';
    return '<div class="kpc-body"><label>Title <input type="text" maxlength="80" data-kpc="title" placeholder="' + esc(label(Object.assign({}, s, { title: "" }))) + '" value="' + esc(s.title) + '"></label>' + f +
      "<label>" + (s.t === "fight" ? "What happens before it" : "Text") + ' <textarea rows="5" maxlength="' + MAXTEXT + '" data-kpc="text">' + esc(s.text) + "</textarea></label></div>";
  }
  function editHtml() {
    var c = ED.c, n = c.scenes.length;
    return '<div class="kp-row">' + btn('data-camp="list"', "‹ All campaigns") + btn('data-camp="play" data-id="' + c.id + '"' + (n ? "" : " disabled"), runOf(c.id) ? "Continue it" : "Play it", "kp-main") + '<span class="kp-hint" role="status" data-kpcsaid>' + esc(said) + "</span></div>" +
      '<label>Name <input type="text" maxlength="60" data-kpc="name" placeholder="Name your campaign" value="' + esc(c.name) + '"></label>' +
      '<label>What it\'s about, shown before the first scene <textarea rows="3" maxlength="' + MAXTEXT + '" data-kpc="about">' + esc(c.about) + "</textarea></label><h3>Scenes</h3>" +
      (n ? '<ol class="kpc-list">' + c.scenes.map(function (s, i) {
        var on = ED.open === s.id, a = 'data-id="' + s.id + '" ', nm = esc(label(s));
        return '<li class="kpc-sc' + (on ? " kp-on" : "") + '"><div class="kpc-head"><button type="button" class="kpc-tog" ' + a + 'data-camp="open" aria-expanded="' + on + '"><i>' + (i + 1) + '</i><span><small>' + KINDS[s.t] + "</small><b>" + nm + "</b></span></button>" +
          btn(a + 'data-camp="up" aria-label="Move ' + nm + ' up"' + (i ? "" : " disabled"), "↑") + btn(a + 'data-camp="down" aria-label="Move ' + nm + ' down"' + (i < n - 1 ? "" : " disabled"), "↓") +
          btn(a + 'data-camp="cut" aria-label="Delete ' + nm + '"', del === s.id ? "Delete?" : "✕", del === s.id ? "kpf-sure" : "") + "</div>" + (on ? bodyHtml(s) : "") + "</li>";
      }).join("") + "</ol>" : "") +
      (n < MAXSCENES ? '<div class="kp-row kpc-add"><span>' + (ED.open ? "Add after the open scene" : "Add a scene") + "</span>" + Object.keys(KINDS).map(function (t) { return btn('data-camp="add" data-id="' + t + '"', KINDS[t]); }).join("") + "</div>" : '<p class="kp-hint">' + MAXSCENES + " scenes is the most a campaign takes.</p>");
  }
  function draw() {
    var sc = root.querySelector(".kpa-scroll"), top = sc && root.querySelector(".kpc-page") ? sc.scrollTop : 0;
    var body = '<div class="kpc kpc-page">' + (ED ? editHtml() : listHtml()) + "</div>";
    root.innerHTML = '<div class="kp' + (api.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(api.APP_HOME) + '">‹ KSBD</a><b>' + (ED ? "Edit a campaign" : "Campaigns") + '</b></header><div class="kpa-scroll">' + body + "</div>" : '"><h3>' + (ED ? "Edit a campaign" : "Campaigns") + "</h3>" + (ED ? "" : btn('data-camp="out"', "‹ Back to single fights")) + body) + "</div>";
    sc = root.querySelector(".kpa-scroll"); if (sc) sc.scrollTop = top;
  }
  function again(what, id) { draw(); var b = root.querySelector('[data-camp="' + what + '"][data-id="' + id + '"]'); if (b && b.disabled) b = root.querySelector('[data-camp="open"][data-id="' + id + '"]'); if (b) b.focus({ preventScroll: true }); }
  function toSetup(tab) { UI.screen = "setup"; UI.modal = null; if (api.tab) api.tab(tab); api.render(); }

  function click(what, id) {
    var sure = del, c = ED && ED.c, i = c ? c.scenes.map(function (s) { return s.id; }).indexOf(id) : -1, r = run();
    del = null;
    if (what === "list") { open(); return; }
    if (what === "out") { ED = null; toSetup("party"); return; }
    if (what === "edit") { open(id); return; }
    if (what === "play") { var how = enter(id); ED = null; if (how) toSetup(how === "new" ? "party" : "fight"); else draw(); return; }
    if (what === "new") { c = clean({ name: "", scenes: [{ t: "story" }] }); store(c); open(c.id); ED.open = c.scenes[0].id; draw(); return; }
    if (what === "restart") { if (sure !== "r" + id) del = "r" + id; else { forget(id); drop(RUNS, id); } again(what, id); return; }
    if (what === "del") { if (sure !== id) del = id; else { forget(id); drop(RUNS, id); drop(KEY, id); } again(what, id); return; }
    // in the editor
    if (c) {
      if (what === "build") { UI.setup.enc = "fb"; ED = null; api.saveSetup(); toSetup("fight"); return; }
      if (what === "open") { ED.open = ED.open === id ? "" : id; again(what, id); return; }
      if (what === "add") {
        var s = cleanScene({ t: id }), k = c.scenes.map(function (x) { return x.id; }).indexOf(ED.open);
        c.scenes.splice(k < 0 ? c.scenes.length : k + 1, 0, s); ED.open = s.id; store(c); again("open", s.id);
        var li = root.querySelector(".kpc-sc.kp-on"); if (li) li.scrollIntoView({ block: "nearest" });
        return;
      }
      if (i < 0) return;
      if (what === "cut") { if (sure !== id) { del = id; again(what, id); return; } c.scenes.splice(i, 1); if (ED.open === id) ED.open = ""; store(c); draw(); return; }
      var to = i + (what === "up" ? -1 : 1);
      if (to >= 0 && to < c.scenes.length) { c.scenes.splice(to, 0, c.scenes.splice(i, 1)[0]); store(c); }
      again(what, id); return;
    }
    // in play
    if (!r || NET.guest) return;
    // from the Party tab, go to the scene first: it hasn't been read yet
    if (what === "next" && UI.screen === "setup" && api.tabNow && api.tabNow() !== "fight") { toSetup("fight"); return; }
    if (what === "next" || what === "skip") next(what === "skip");
    if (what === "back") go(r.i - 1);
    if (what === "finish") { var rid = r.id; leave(); drop(RUNS, rid); open(); return; }
    if (UI.screen === "play") api.endFight();
    toSetup("fight");
  }
  // a fight waiting to be resumed goes with its campaign's progress
  function forget(id) { var f = api.saved(); if (f && f.camp && f.camp.id === id) api.dropFight(); }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-camp]");
    if (b && !b.disabled) click(b.dataset.camp, b.dataset.id);
    else if (del && UI.screen === "campaigns") { del = null; draw(); }
  });
  function typed(ev) {
    var k = ev.target.dataset && ev.target.dataset.kpc, el = ev.target, v = el.value; if (!k || !ED) return;
    var c = ED.c, s = c.scenes.filter(function (x) { return x.id === ED.open; })[0];
    // boxes save as you type; a menu or a tick is done when it changes
    if (/^(name|title)$/.test(k)) (k === "name" ? c : s)[k] = line(v, k === "name" ? 60 : 80);
    else if (k === "about") c.about = prose(v);
    else if (k === "text") s.text = prose(v);
    else if (k === "xp") s.xp = int(v, 0, 99);
    else if (ev.type !== "change") return;
    else if (k === "climb") s.tier = el.checked;
    else if (k === "long") s.long = !!v;
    else if (k === "tier") s.tier = int(v, 0, 5);
    else if (k === "fight" && v !== "keep") {
      var f = FIGHTS.saved().filter(function (x) { return x.id === v; })[0];
      if (f) { s.src = "own"; s.fb = FIGHTS.withOwnMap(f); delete s.enc; delete s.tier; } else { s.src = "set"; s.enc = v; s.tier = s.tier || 0; delete s.fb; }
    }
    store(c);
    if (k === "fight" || k === "long") { draw(); root.querySelector('[data-kpc="' + k + '"]').focus({ preventScroll: true }); return; }
    var st = root.querySelector("[data-kpcsaid]"), nm = root.querySelector(".kpc-sc.kp-on .kpc-tog b");
    if (st) st.textContent = said;
    if (nm && s) nm.textContent = label(s);
  }
  root.addEventListener("input", typed); root.addEventListener("change", typed);

  return { draw: draw, open: open, all: all, byId: byId, store: store, clean: clean, cleanRun: cleanRun, runOf: runOf, enter: enter, leave: leave, keep: keep, begin: begin, tag: tag, resume: resume, over: over, paid: paid, known: known,
    run: run, scene: scene, label: label, own: function () { return take(FIELDS); }, setupHtml: setupHtml, goHtml: goHtml, overHtml: overHtml, lobby: lobby };
};
