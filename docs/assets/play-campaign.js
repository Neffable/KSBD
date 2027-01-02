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
 * Every scene can have gm (notes for the game master) and to: where it leads,
 * "" for the next scene, "end", or a scene's id. A story can have ways [{ text, to }]
 * to choose from, a fight lose (where a lost one leads), and a skill check has the
 * action, the Attribute and ok, cost and bad: { text, to } for how the roll goes.
 * The run keeps trail, the scenes behind it, and roll, the check being made.
 * A dungeon scene has rooms on a grid, the first being the way in: { id, x, y, title,
 * text, gm, has: "" | "fight" | "check" with that scene's own fields, find (treasure),
 * xp, heal, secret, out and to (a way out, and where it leads), e and s: false where
 * the side towards the room east or south is walled }. The run keeps maps, by scene:
 * { at, was, seen, took, open (secret rooms uncovered), res: how each room went },
 * bag, what the party has found, and shown, the handouts the players have seen.
 * Scenes and rooms have cards: [{ id, title, text }], handouts and secrets the game
 * master shows when they like, in a fight too. A campaign file is
 * { ksbdCampaign: 1, campaign }: fights in it carry their own maps and monsters.
 * Friends are only sent the rooms uncovered.
 * A rest is a long rest, or downtime if down is true. Short rests (long: false) went
 * with the December 2026 rest rules, so an old one becomes a story scene.
 * side is a fight that broke out on the spot, like a fight scene: while it's there it
 * is what the party faces, and the scene is as it was once it's over.
 * An arena run (play-arena.js) is a run too, with `arena` and no campaign behind it.
 * px and py: where a scene's card is on the story map (play-story-map.js). pages: the game master's
 * binder (play-gm.js). gmv: the run is on the game master's screen. log: what has happened, for the
 * recap, and told: when the last one was drafted. fresh: what was shown in this scene. pic, on a
 * handout or a page: a picture's id (play-pics.js).
 * solo: one hero and no game master, so what's for a game master is left out and a lost fight never ends the story.
 * The stories in play-stories.js are played this way. They aren't saved: byId() finds them, and a copy can be edited.
 * art on a scene is [place, figure], and gift: "relic" offers one; the run keeps gifts, by scene: { names, took }.
 * A solo story remembers choices. set, on a way, a roll's end or a scene, is the marks it leaves (a scene's when it's left, a fight's
 * only when it's won); the run keeps them in marks. if, on a way, and {mark} at the start of a paragraph show it only with that mark:
 * "a|b" is either, "a+b" both, "!a" without. helps, on a fight or a check, is what a mark does to it: { if, text, cut (HP the strongest foe starts
 * without, by Tier), flame (more for the hero, though at Tier I most of it is over the cap), vigor (by Tier, up to half their HP), hush (nobody answers a foe's call), add and drop (foes), dice }. mend clears Wounds.
 * The hero's Origin and people are marks as well, without being left by anything: human, devil, angel, servant, goblin.
 * says on the campaign is { mark: [what's said when it's left, what came of it, for the last page] }.
 * crew, with solo: a story for two to four heroes and no game master. alone() is true for it as well. play-crew-story.js lists what it has
 * besides (jobs, all, job, each, choose, pays, by). The run keeps job ({ job: hero } as the crew shared them out), each ({ scene: { hero:
 * the way they chose on their own } }), named, paid, votes ({ player: way }, with friends in the room) and vote, how the last one went.
 * A crew's story can have secrets, { key: { text, tell, tea, then, ways } }, one for each hero: a scene with secret: "deal" deals them out and one with
 * secret: "pay" gives each hero their own choice about theirs. The run keeps dealt ({ hero: key }), used ({ job: where its power went }, until the
 * next chapter) and heard, what the rest are told. A dungeon's room can have if, and is only there with that mark.
 * crewView() is all that's on the screen for the crew to do, as plain data: friends are sent it, and both sides draw it with crewHtml().
 * Any new field must be added to clean() or it is dropped.
 */
window.KSBDCampaigns = function (api) {
  "use strict";
  var esc = api.esc, UI = api.UI, root = api.root, HEROES = api.HEROES, ROMAN = api.ROMAN, FIGHTS = api.FIGHTS, MAPS = api.MAPS, NET = api.NET, BAG = api.BAG;
  var KEY = "ksbd-play-campaigns-v1", RUNS = "ksbd-play-runs-v1", ID = /^k:\w{1,30}$/;
  var MAXSCENES = 60, MAXTEXT = 2000;
  var MAXWAYS = 6, MAXCARDS = 8, MAXFILE = 6e7;
  // the action roll in docs/rules/beyond-combat.md: each action and its usual Attribute
  var ACTS = { Force: "Might", Finesse: "Grace", Endure: "Resolve", Sneak: "Grace", Travel: "Might", Sense: "Wits", Study: "Wits", Sway: "Presence", Command: "Presence", Make: "Wits" };
  var ATTRS = ["Might", "Grace", "Wits", "Presence", "Guile", "Resolve"];
  var ENDS = { ok: "Success", cost: "Success with a cost", bad: "It goes wrong" };
  // the quick-start heroes' dots, from the creator's templates
  var DOTS = {
    cutter: { a: { Finesse: 3, Sense: 2, Travel: 1 }, b: [1, 3, 2, 2, 1, 3], s: ["Finesse: swordplay drills", "Sense: reading an opponent"] },
    monk: { a: { Force: 3, Endure: 2, Sway: 1 }, b: [3, 2, 1, 3, 1, 2], s: ["Endure: holding my drink", "Sway: tavern talk"] },
    boss: { a: { Command: 3, Sway: 2, Force: 1 }, b: [3, 1, 2, 3, 2, 1], s: ["Command: my crew", "Sway: shaking people down"] },
    angel: { a: { Force: 2, Endure: 2, Study: 2 }, b: [3, 1, 2, 2, 1, 3], s: ["Study: the Old Law", "Sense: devils in disguise"] },
    white: { a: { Study: 3, Sense: 2, Sneak: 1 }, b: [1, 2, 3, 1, 3, 2], s: ["Study: forbidden texts", "Sneak: slipping through crowds"] },
    hunter: { a: { Sneak: 3, Sense: 2, Sway: 1 }, b: [1, 3, 2, 1, 3, 2], s: ["Sense: smelling fear", "Sneak: rooftops"] }
  };
  var KINDS = { story: "Story", check: "Skill check", fight: "Fight", rest: "Rest", chapter: "Chapter", grow: "Level up", dungeon: "Dungeon" };
  var GW = 5, GH = 6, MAXROOMS = 24, MAXLOOT = 4;
  var CARRIED = ["wounds", "halo", "scars", "scarred", "seen", "debt", "kiss", "packs", "oath", "mounts", "soul", "hp"], STATE = ["party", "mode", "lieut", "xp", "gave"].concat(CARRIED), FIELDS = STATE.concat(["enc", "lastEnc", "map", "tier", "fb"]);
  var ED = null, del = null, said = "", note = "";
  UI.kept = UI.kept || {};
  var ARENA = window.KSBDArena(Object.assign({ dropCamp: function (id) { drop(RUNS, id); } }, api), { run: run, scene: scene, leave: leave, enter: enter, seat: seat, arrive: arrive, runOf: runOf });

  var STORIES = null;
  // the campaigns that come with the app, read the first time they're asked for
  function stories() { return STORIES || (STORIES = window.KSBDStories ? window.KSBDStories(ARENA.draw).list.map(function (c) { var o = clean(c); o.art = c.art; o.hero = c.hero; return o; }) : []); }
  function story(id) { return stories().filter(function (c) { return c.id === id; })[0] || null; }
  var PICS = window.KSBDPics, GM = window.KSBDGm(api, { run: run, scene: scene, dun: dun, team: team, label: label, isObj: isObj, has: has, line: line, btn: btn, opt: opt, paras: paras, callForm: callForm, brawlForm: brawlForm,
    show: show, savePages: savePages, editing: function () { return UI.screen === "campaigns" && ED ? ED.c : null; }, openScene: function (id) { ED.view = ""; ED.open = id; draw(); var e = root.querySelector(".kpc-sc.kp-on"); if (e) e.scrollIntoView({ block: "nearest" }); } });
  var MAP = window.KSBDStoryMap({ esc: esc, label: label, KINDS: KINDS, store: store, draw: draw, editing: function () { return UI.screen === "campaigns" && ED ? ED.c : null; } });

  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function line(s, n) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, n); }
  function prose(s) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\r/g, "").slice(0, MAXTEXT); }
  function int(x, a, b) { x = Math.round(+x); return isFinite(x) ? Math.max(a, Math.min(b, x)) : a; }
  function newId() { return Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

  // ------------------------------------------------------------ campaigns and runs, checked
  function cleanCheck(o, s, leads) {
    o.act = has(ACTS, s.act) ? s.act : "Sense"; o.attr = ATTRS.indexOf(s.attr) >= 0 ? s.attr : "";
    Object.keys(ENDS).forEach(function (k) { var e = isObj(s[k]) ? s[k] : {}; o[k] = { text: prose(e.text) }; if (leads) o[k].to = ref(e.to); marked(o[k], e); });
    if (s.all === true) o.all = true; if (WORD.test(s.job)) o.job = s.job;
    helped(o, s);
  }
  var WORD = /^[a-z]{1,20}$/;
  // what a solo story remembers: the marks, and what they change
  function marked(o, s) { var l = (Array.isArray(s.set) ? s.set : [s.set]).filter(function (x) { return typeof x === "string" && /^\w{1,20}$/.test(x); }).slice(0, 4); if (l.length) o.set = l; if (typeof s["if"] === "string" && /^[\w!|+]{1,80}$/.test(s["if"])) o["if"] = s["if"]; return o; }
  function helped(o, s) {
    var l = (Array.isArray(s.helps) ? s.helps : []).filter(isObj).slice(0, 14).map(function (h) {
      var x = marked({ text: line(h.text, 200), cut: int(h.cut, 0, 20), flame: int(h.flame, 0, 5), vigor: int(h.vigor, 0, 20), dice: int(h.dice, 0, 3), hush: h.hush === true }, h);
      if (Array.isArray(h.add)) x.add = h.add.filter(function (e) { return Array.isArray(e) && typeof e[0] === "string"; }).slice(0, 3).map(function (e) { return [e[0], int(e[1], 1, 4)]; });
      if (Array.isArray(h.drop)) x.drop = h.drop.map(String).slice(0, 3);
      return x;
    });
    if (l.length) o.helps = l;
  }
  // who's playing counts as marks too: a hero's Origin, and a servant's people ("human", "goblin")
  function bornAs(k) { return [HEROES[k].origin, HEROES[k].species].filter(Boolean).map(function (x) { return String(x).toLowerCase().replace(/\W/g, ""); }); }
  function born() { return team().reduce(function (l, k) { return l.concat(bornAs(k)); }, []); }
  function holds(cond, r) {
    var m = ((r || run() || {}).marks || []).concat(born(), dealtNow());
    return !cond || cond.split("|").some(function (any) { return any.split("+").every(function (x) { return x.charAt(0) === "!" ? m.indexOf(x.slice(1)) < 0 : m.indexOf(x) >= 0; }); });
  }
  function helping(s) { return (s && s.helps || []).filter(function (h) { return holds(h["if"]); }).concat(crew() ? powersOn(s) : []); }
  // the secrets in this crew count as marks too
  function dealtNow() { var r = run(), d = r && r.dealt || {}; return team().map(function (k) { return d[k]; }).filter(Boolean); }
  // ---- what each job can do once a part (from chapter to chapter), besides rolling better. used says in which fight or check
  var POWERS = { talk: 1, spot: 1, front: 1, fix: 1 };
  function plainFoes(fb) { return fb.foes.filter(function (e) { var f = api.FOES[e[0]]; return f && !/^mo_/.test(e[0]) && f.kind !== "Legend"; }); }
  // the one who can be talked out of a fight: one of those there are most of, and never the only foe there is
  function softest(fb) { var l = plainFoes(fb).sort(function (a, b) { return b[1] - a[1]; }); return l.length && fb.foes.reduce(function (n, e) { return n + e[1]; }, 0) > 1 ? l[0] : null; }
  function powersOn(s) {
    var b = battle(), r = run(), by = jobs(); if (!b || b.s !== s) return [];
    return Object.keys(r.jobs).filter(function (j) { return (r.used || {})[j] === b.id && by[j]; }).map(function (j) {
      var p = r.jobs[j][3], h = { text: words(r.jobs[j][5]), cut: 0, flame: 0, vigor: 0, dice: 0, hush: false };
      if (p === "spot") h.cut = 4; if (p === "front") h.front = by[j]; if (p === "talk") h.talk = true;
      return h;
    });
  }
  // the powers that would do something here, for the buttons
  function powersFor() {
    var r = run(), b = battle(), c = check(), by = jobs(), l = []; if (!r || !r.crew) return l;
    Object.keys(r.jobs).forEach(function (j) {
      var p = r.jobs[j][3], k = by[j]; if (!p || !k || (r.used || {})[j]) return;
      if (p === "fix" ? !(c && c.q.end === "bad") : !b) return;
      if (p === "talk" && !(b.s.src === "own" && softest(crewFoes(b.s)))) return;
      l.push({ job: j, k: k, name: HEROES[k].name, p: seatOf(k), what: r.jobs[j][0], text: words(r.jobs[j][4]) });
    });
    return l;
  }
  function crewFoes(s) { return s.by && s.by[Math.max(2, team().length)] || s.fb; }
  function usePower(j) {
    var r = run(), b = battle(), c = check(), x = powersFor().filter(function (y) { return y.job === j; })[0]; if (!x) return false;
    r.used = r.used || {}; r.used[j] = b ? b.id : "check";
    if (!b && c) { // it went wrong, and now it only costs them
      (c.s.bad.set || []).forEach(function (m) { ["marks", "news"].forEach(function (f) { r[f] = (r[f] || []).filter(function (y) { return y !== m; }); }); });
      c.q.end = "cost"; c.q.dice = c.q.dice || []; c.q.fixed = true; mark(c.s.cost.set, true);
    }
    GM.told("act", x.name + " did what only " + x.what + " can."); arrive(); return true;
  }
  // leave marks. now: they're told of here, and not in the next scene
  function mark(l, now) {
    var r = run(); if (!r || !r.solo) return;
    (l || []).forEach(function (x) { r.marks = r.marks || []; if (r.marks.indexOf(x) < 0) { r.marks.push(x); var k = now ? "news" : "due"; r[k] = (r[k] || []).concat(x); } });
  }
  function newsHtml(r) { return (r.news || []).map(function (x) { var s = (r.says || {})[x]; return s && s[0] ? '<p class="kpt-news">' + esc(s[0]) + "</p>" : ""; }).join(""); }
  function cleanFight(o, s) {
    var fb = s.src === "own" && FIGHTS.clean(s.fb);
    if (fb && fb.foes.length) { o.src = "own"; o.fb = fb; }
    else { o.src = "set"; o.enc = api.ENCOUNTERS.some(function (e) { return e.id === s.enc; }) ? s.enc : "alley"; o.tier = int(s.tier, 0, 5); }
    // for a crew of two or three
    if (o.fb && isObj(s.by)) [2, 3].forEach(function (n) { var b = FIGHTS.clean(s.by[n]); if (b && b.foes.length) (o.by = o.by || {})[n] = b; });
    helped(o, s);
  }
  function cleanCards(cards) {
    var ids = {}, n = 1;
    return (Array.isArray(cards) ? cards : []).filter(isObj).slice(0, MAXCARDS).map(function (c, i, all) {
      var id = /^h\d{1,3}$/.test(c.id) && !ids[c.id] ? c.id : "";
      while (!id) { if (!ids["h" + n] && !all.some(function (x) { return x.id === "h" + n; })) id = "h" + n; n++; }
      ids[id] = 1;
      var o = { id: id, title: line(c.title, 80), text: prose(c.text) };
      if (PICS.ok(c.pic)) o.pic = c.pic;
      return o;
    });
  }
  function cleanRooms(rooms) {
    var out = [], used = {}, ids = {};
    (Array.isArray(rooms) ? rooms : []).filter(isObj).slice(0, MAXROOMS).forEach(function (q) {
      var o = { id: /^r\d{1,3}$/.test(q.id) && !ids[q.id] ? q.id : "", x: int(q.x, 0, GW - 1), y: int(q.y, 0, GH - 1), title: line(q.title, 40), text: prose(q.text), gm: prose(q.gm), cards: cleanCards(q.cards), has: q.has === "fight" || q.has === "check" ? q.has : "",
        find: line(q.find, 200), loot: BAG.cleanItems(q.loot, MAXLOOT), xp: int(q.xp, 0, 99), heal: int(q.heal, 0, 4), secret: q.secret === true, out: q.out === true, to: ref(q.to), e: q.e !== false, s: q.s !== false };
      var on = marked({}, q)["if"]; if (on) o["if"] = on;
      if (used[o.x + "," + o.y + (on || "")]) return;
      if (!o.id) for (var n = 1; !o.id; n++) if (!ids["r" + n] && !rooms.some(function (z) { return isObj(z) && z.id === "r" + n; })) o.id = "r" + n;
      used[o.x + "," + o.y + (on || "")] = ids[o.id] = 1;
      if (o.has === "check") cleanCheck(o, q);
      if (o.has === "fight") cleanFight(o, q);
      out.push(o);
    });
    if (!out.length) return cleanRooms([{ x: 2, y: GH - 1, title: "The way in" }]);
    out[0].secret = false;
    return out;
  }
  function cleanScene(s) {
    if (!isObj(s) || !has(KINDS, s.t)) return null;
    if (s.t === "rest" && s.long === false) s = Object.assign({}, s, { t: "story", title: s.title || "A short rest" });
    var o = { id: typeof s.id === "string" && /^\w{1,30}$/.test(s.id) ? s.id : newId(), t: s.t, title: line(s.title, 80), text: prose(s.text), gm: prose(s.gm), cards: cleanCards(s.cards), to: ref(s.to) };
    var art = (Array.isArray(s.art) ? s.art : []).slice(0, 2).map(function (x) { return /^[\w-]{1,40}$/.test(x) ? x : ""; }); if (art[0]) o.art = art;
    if (s.gift === "relic") o.gift = s.gift;
    marked(o, s); if (s.mend) o.mend = int(s.mend, 0, 4);
    if (s.jobs === true) o.jobs = true; if (s.pays === true) o.pays = true; if (WORD.test(s.choose)) o.choose = s.choose;
    if (Array.isArray(s.each) && s.each.length) o.each = s.each.slice(0, 4).map(prose);
    if (s.secret === "deal" || s.secret === "pay") { o.secret = s.secret; o.each = [""]; }
    if (s.t === "story") o.ways = (Array.isArray(s.ways) ? s.ways : []).filter(isObj).slice(0, MAXWAYS).map(function (w) { var x = marked({ text: line(w.text, 120), to: ref(w.to) }, w); if (w.loot) x.loot = line(w.loot, 60); if (w.tell === true) x.tell = true; return x; });
    if (s.t === "check") cleanCheck(o, s, true);
    if (s.t === "dungeon") o.rooms = cleanRooms(s.rooms);
    if (s.t === "rest") o.down = s.down === true;
    if (s.t === "grow") { o.tier = s.tier !== false; o.xp = int(s.xp, 0, 99); }
    if (s.t === "fight") {
      o.lose = ref(s.lose); cleanFight(o, s);
    }
    if (isFinite(s.px) && isFinite(s.py) && s.px !== null && s.py !== null) { o.px = int(s.px, 0, 12000); o.py = int(s.py, 0, 12000); }
    return o;
  }
  function ref(x) { return typeof x === "string" && /^\w{1,30}$/.test(x) ? x : ""; }
  // every place a scene can lead: [the object, the field]
  function leads(s) { return [[s, "to"]].concat(s.t === "fight" ? [[s, "lose"]] : [], (s.ways || []).map(function (w) { return [w, "to"]; }), s.t === "check" ? Object.keys(ENDS).map(function (k) { return [s[k], "to"]; }) : [], (s.rooms || []).map(function (q) { return [q, "to"]; })); }
  function clean(c) {
    var seen = {}, out = { id: ID.test(c.id) ? c.id : "k:" + newId(), v: 1, at: +c.at || 0, name: line(c.name, 60), about: prose(c.about), scenes: [] };
    (Array.isArray(c.scenes) ? c.scenes : []).slice(0, c.solo === true ? 2 * MAXSCENES : MAXSCENES).forEach(function (s) {
      s = cleanScene(s); if (!s) return;
      while (seen[s.id]) s.id = newId();
      seen[s.id] = 1; out.scenes.push(s);
    });
    if (c.solo === true) { out.solo = true; out.mins = int(c.mins, 0, 999); if (c.xp) out.xp = int(c.xp, 0, 99); out.says = {}; if (isObj(c.says)) Object.keys(c.says).slice(0, 60).forEach(function (k) { var v = c.says[k]; if (/^\w{1,20}$/.test(k) && Array.isArray(v)) out.says[k] = [line(v[0], 200), line(v[1], 200)]; }); }
    if (out.solo && c.crew === true) {
      out.crew = true; out.jobs = {};
      if (isObj(c.jobs)) Object.keys(c.jobs).filter(function (k) { return WORD.test(k) && Array.isArray(c.jobs[k]); }).slice(0, 6).forEach(function (k) { var j = c.jobs[k]; out.jobs[k] = [line(j[0], 40), line(j[1], 120), (Array.isArray(j[2]) ? j[2] : []).filter(function (a) { return has(ACTS, a); }), has(POWERS, j[3]) ? j[3] : "", line(j[4], 120), line(j[5], 200)]; });
      out.secrets = {};
      if (isObj(c.secrets)) Object.keys(c.secrets).filter(function (k) { return WORD.test(k) && isObj(c.secrets[k]); }).slice(0, 12).forEach(function (k) {
        var x = c.secrets[k]; out.secrets[k] = { text: prose(x.text), tell: line(x.tell, 200), tea: prose(x.tea), then: prose(x.then), ways: (Array.isArray(x.ways) ? x.ways : []).filter(isObj).slice(0, 3).map(function (w) { var y = marked({ text: line(w.text, 120), heard: line(w.heard, 200) }, w); if (w.loot) y.loot = line(w.loot, 60); return y; }) };
      });
    }
    // a scene that's gone leads nowhere: go to the next one instead
    out.scenes.forEach(function (s) { leads(s).forEach(function (l) { if (l[0][l[1]] !== "end" && !seen[l[0][l[1]]]) l[0][l[1]] = ""; }); });
    if (Array.isArray(c.pages) && c.pages.length) out.pages = GM.cleanPages(c.pages, out.scenes);
    return out;
  }
  function cleanRun(r) {
    var o = clean(r), res = {};
    o.i = int(r.i, 0, o.scenes.length); o.xp = int(r.xp, 0, 9999);
    if (isObj(r.res)) Object.keys(r.res).forEach(function (k) { if (/^\w{1,30}$/.test(k) && /^(win|lose|done|skip)$/.test(r.res[k])) res[k] = r.res[k]; });
    o.res = res;
    o.trail = (Array.isArray(r.trail) ? r.trail : []).filter(function (id) { return o.scenes.some(function (s) { return s.id === id; }); }).slice(-200);
    if (isObj(r.roll) && /^\w{1,40}$/.test(r.roll.id)) {
      var q = r.roll; o.roll = { id: q.id, who: String(q.who || "").slice(0, 80), plus: int(q.plus, -9, 9) };
      if (has(ENDS, q.end)) { o.roll.end = q.end; if (q.fixed) o.roll.fixed = true; o.roll.dice = (Array.isArray(q.dice) ? q.dice : []).slice(0, 30).map(function (d) { return int(d, 1, 6); }); }
      if (isObj(q.all)) { o.roll.all = {}; Object.keys(q.all).slice(0, 8).forEach(function (k) { var a = q.all[k]; if (k !== "__proto__" && isObj(a) && has(ENDS, a.end)) o.roll.all[k.slice(0, 80)] = { end: a.end, dice: (Array.isArray(a.dice) ? a.dice : []).slice(0, 30).map(function (d) { return int(d, 1, 6); }) }; }); }
    }
    if (o.crew) cleanCrew(o, r);
    o.maps = {};
    if (isObj(r.maps)) o.scenes.forEach(function (s) { if (s.t === "dungeon" && has(r.maps, s.id) && isObj(r.maps[s.id])) o.maps[s.id] = cleanMap(s, r.maps[s.id]); });
    o.bag = (Array.isArray(r.bag) ? r.bag : []).slice(-60).map(function (x) { return isObj(x) ? BAG.cleanItem(x) : line(x, 200); }).filter(Boolean);
    o.shown = (Array.isArray(r.shown) ? r.shown : []).filter(function (x, i, l) { return typeof x === "string" && /^\w{1,50}$/.test(x) && l.indexOf(x) === i; }).slice(-60);
    ["marks", "news", "due"].forEach(function (k) { o[k] = (Array.isArray(r[k]) ? r[k] : []).filter(function (x) { return typeof x === "string" && /^\w{1,20}$/.test(x); }).slice(0, 60); });
    o.gifts = {};
    if (isObj(r.gifts)) o.scenes.forEach(function (s) { var g = s.gift && has(r.gifts, s.id) && r.gifts[s.id]; if (isObj(g)) o.gifts[s.id] = { names: (Array.isArray(g.names) ? g.names : []).slice(0, 2).map(String).filter(function (n) { return BAG.trophy(n); }), took: line(g.took, 60), who: line(g.who, 400) }; if (isObj(g) && o.crew) { o.gifts[s.id].names = (Array.isArray(g.names) ? g.names : []).slice(0, 8).map(String).filter(function (n) { return BAG.trophy(n); }); o.gifts[s.id].by = keyed(g.by, function (v) { return line(v, 60); }); } });
    if (isObj(r.side)) cleanFight(o.side = {}, r.side);
    o.extra = int(r.extra, 0, 999);
    if (r.gmv === true) o.gmv = true;
    if (Array.isArray(r.log)) o.log = GM.cleanLog(r.log);
    if (+r.told) o.told = +r.told;
    if (Array.isArray(r.fresh)) o.fresh = r.fresh.filter(function (x) { return o.shown.indexOf(x) >= 0; });
    if (isObj(r.arena)) o.arena = ARENA.clean(r.arena);
    if (isObj(r.snap) && /^\w{1,40}$/.test(r.snap.id)) { o.snap = { id: r.snap.id, lost: !!r.snap.lost }; CARRIED.forEach(function (f) { o.snap[f] = isObj(r.snap[f]) ? copy(r.snap[f]) : {}; }); }
    return o;
  }
  function keyed(x, fn) { var o = {}; if (isObj(x)) Object.keys(x).slice(0, 12).forEach(function (k) { if (k !== "__proto__" && k.length < 90) o[k] = fn(x[k]); }); return o; }
  function cleanCrew(o, r) {
    o.job = {}; if (isObj(r.job)) Object.keys(o.jobs).forEach(function (j) { if (typeof r.job[j] === "string") o.job[j] = r.job[j].slice(0, 90); });
    o.each = {}; if (isObj(r.each)) o.scenes.forEach(function (s) { if (s.each && has(r.each, s.id)) o.each[s.id] = keyed(r.each[s.id], function (v) { return int(v, 1, MAXWAYS); }); });
    o.votes = keyed(r.votes, function (v) { return /^r\d{1,3}$/.test(v) ? v : int(v, 1, MAXWAYS); });
    o.dealt = keyed(r.dealt, function (v) { return has(o.secrets, v) ? v : ""; }); o.used = {}; if (isObj(r.used)) Object.keys(o.jobs).forEach(function (j) { if (typeof r.used[j] === "string") o.used[j] = r.used[j].slice(0, 60); });
    o.heard = (Array.isArray(r.heard) ? r.heard : []).slice(0, 8).map(function (x) { return line(x, 300); });
    o.vote = line(r.vote, 200);
    if (r.paid === true) o.paid = true;
    if (isObj(r.named)) o.named = { k: line(r.named.k, 90), name: line(r.named.name, 60), t: line(r.named.t, 20) };
  }
  function cleanMap(s, m) {
    function known(l) { return (Array.isArray(l) ? l : []).filter(function (id, i) { return l.indexOf(id) === i && s.rooms.some(function (q) { return q.id === id; }); }); }
    var o = { seen: known(m.seen), took: known(m.took), open: known(m.open), res: {} }, in1 = s.rooms[0].id;
    o.at = known([m.at])[0] || in1; o.was = known([m.was])[0] || in1;
    [in1, o.at, o.was].forEach(function (id) { if (o.seen.indexOf(id) < 0) o.seen.push(id); });
    if (isObj(m.res)) known(Object.keys(m.res)).forEach(function (id) { if (/^(win|skip|ok|cost|bad)$/.test(m.res[id])) o.res[id] = m.res[id]; });
    return o;
  }
  function read(key) { var o; try { o = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { o = null; } return isObj(o) ? o : {}; }
  function write(key, o) { try { localStorage.setItem(key, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function all() { var o = read(KEY); return Object.keys(o).filter(function (k) { return ID.test(k) && isObj(o[k]); }).map(function (k) { o[k].id = k; return clean(o[k]); }).sort(function (a, b) { return b.at - a.at; }); }
  function byId(id) { return all().filter(function (c) { return c.id === id; })[0] || copy(story(id)); }
  function store(c) { var o = read(KEY); c.at = Date.now(); o[c.id] = c; said = write(KEY, o) ? "Saved on this device as you go." : "Couldn't save: this browser's storage is full or turned off."; }
  // the binder, changed while it's being edited or played. A campaign that's here keeps it once the run is over
  function savePages() {
    if (UI.screen === "campaigns" && ED) { store(ED.c); return; }
    var r = run(), o = read(KEY); if (!r || NET.guest) return;
    if (isObj(o[r.id])) { o[r.id].pages = r.pages; o[r.id].at = Date.now(); if (!write(KEY, o)) UI.gmSaid = "Couldn't save: this browser's storage is full or turned off."; }
    api.saveSetup();
  }
  // what friends' browsers hold in case one takes over as host: the binder stays with whoever wrote it, but for the pages shown
  function lent(r) { return r && Object.assign({}, r, { log: undefined, pages: (r.pages || []).filter(function (p) { return (r.shown || []).indexOf("p_" + p.id) >= 0; }).map(function (p) { return Object.assign({}, p, { gm: "" }); }) }); }
  function runOf(id) { var r = read(RUNS)[id]; if (!isObj(r)) return null; r.id = id; var o = cleanRun(r); o.state = isObj(r.state) ? r.state : {}; return o; }
  function drop(key, id) { var o = read(key); delete o[id]; write(key, o); }
  // fights are copies: take the saved fight as it is now, if it's still there
  function sync(c) {
    c.scenes.concat.apply(c.scenes, c.scenes.map(function (s) { return s.rooms || []; })).forEach(function (s) {
      var f = s.fb && s.fb.id && FIGHTS.saved().filter(function (x) { return x.id === s.fb.id; })[0];
      if (f && f.foes.length) s.fb = FIGHTS.withOwnMap(f);
    });
    return c;
  }

  // ------------------------------------------------------------ playing one
  function run() { return UI.setup.camp || null; }
  function scene(r) { r = r || run(); return r && r.scenes[r.i] || null; }
  function label(s) { return s.title || (!s.t ? "Room " + s.id.slice(1) : s.t === "fight" ? fightName(s) : s.t === "rest" ? (s.down ? "Downtime" : "Long rest") : KINDS[s.t]); }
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
  // ---- a dungeon: its state in the run, the room the party is in, and what's in the way there
  function dun() {
    var r = run(), s = scene(r); if (!s || s.t !== "dungeon") return null;
    if (r.crew && s.rooms.some(function (q) { return q["if"]; })) s = Object.assign({}, s, { rooms: s.rooms.filter(function (q) { return holds(q["if"]); }) }); // which carriages there are goes by how they got on
    r.maps = r.maps || {};
    var m = r.maps[s.id] = cleanMap(s, r.maps[s.id] || {}), q = s.rooms.filter(function (x) { return x.id === m.at; })[0];
    return { r: r, s: s, m: m, q: q, key: s.id + "_" + q.id };
  }
  function clear(d, q) { var x = d.r.roll; return !q.has || !!d.m.res[q.id] || q.has === "check" && q === d.q && !!x && x.id === d.key && !!x.end; }
  function at(rooms, x, y) { return rooms.filter(function (q) { return q.x === x && q.y === y; })[0]; }
  // the rooms beside one, and whether there's a way through
  function beside(rooms, q) {
    var n = at(rooms, q.x, q.y - 1), e = at(rooms, q.x + 1, q.y), s = at(rooms, q.x, q.y + 1), w = at(rooms, q.x - 1, q.y);
    return [["North", n, n && n.s, n, "s"], ["East", e, q.e, q, "e"], ["South", s, q.s, q, "s"], ["West", w, w && w.e, w, "e"]].filter(function (x) { return x[1]; }).map(function (x) { return { dir: x[0], q: x[1], open: x[2], on: x[3], k: x[4] }; });
  }
  function isSeen(d, q) { return d.m.seen.indexOf(q.id) >= 0; }
  function hiddenYet(d, q) { return q.secret && !isSeen(d, q) && d.m.open.indexOf(q.id) < 0; }
  // the rooms on the map now: those the party has been in, and those a way leads to
  function shownRooms(d) { return d.s.rooms.filter(function (q) { return isSeen(d, q) || !hiddenYet(d, q) && beside(d.s.rooms, q).some(function (b) { return b.open && isSeen(d, b.q); }); }); }
  function canGo(d, q) { return q !== d.q && (isSeen(d, q) || shownRooms(d).indexOf(q) >= 0 && beside(d.s.rooms, q).some(function (b) { return b.open && isSeen(d, b.q) && clear(d, b.q); })); }
  function lairs(d) { return d.s.rooms.filter(function (q) { return hiddenYet(d, q) && beside(d.s.rooms, q).some(function (b) { return isSeen(d, b.q); }); }); }
  function move(d, id) {
    var q = d.s.rooms.filter(function (x) { return x.id === id; })[0], f = api.saved(); if (!q || q !== d.q && !canGo(d, q)) return;
    if (d.r.roll && d.r.roll.id === d.key && d.r.roll.end) { if (!d.m.res[d.q.id]) tellRoll(d.q, d.r.roll); d.m.res[d.q.id] = d.r.roll.end; }
    if (f && f.camp && f.camp.id === d.r.id) api.dropFight();
    delete d.r.roll; delete d.r.snap; if (q !== d.q) d.r.news = []; if (d.r.crew) { d.r.votes = {}; d.r.vote = ""; }
    if (q !== d.q) { if (!isSeen(d, q)) GM.told("scene", label(q)); d.m.was = d.q.id; d.m.at = q.id; if (!isSeen(d, q)) d.m.seen.push(q.id); }
    arrive(); api.saveSetup();
  }
  function hoard(q) { return !!(q.find || q.loot.length || q.xp || q.heal); }
  // XP for everyone: the campaign keeps count, and it goes onto each hero
  function earn(n, why) { if (!n) return; run().xp += n; BAG.give(team(), n, why); }
  function takeIt(d) {
    if (!hoard(d.q) || !clear(d, d.q) || d.m.took.indexOf(d.q.id) >= 0) return;
    d.m.took.push(d.q.id); GM.told("act", "They found " + [foundWords(d.q), d.q.xp ? d.q.xp + " XP each" : "", d.q.heal ? "a chance to heal" : ""].filter(Boolean).join(", ") + "."); earn(d.q.xp, label(d.q));
    // somebody on their own has nobody to share it with, so it goes straight into their bag if there's room
    d.r.bag = (d.r.bag || []).concat(d.q.find || [], d.q.loot.filter(function (x) { return !(d.r.solo && x.k === "use" && team().length === 1 && BAG.prize(team()[0], x.of)); }).map(function (x) { return BAG.make(x.k + ":" + x.of, x.n, x.spell); })).slice(-60);
    if (d.q.heal) team().forEach(function (k) { var w = UI.setup.wounds; if (w && w[k]) w[k] = Math.max(0, w[k] - d.q.heal); });
  }
  // ---- handouts and secrets
  function deck(s, q) {
    function of(list, key, now) { return list.map(function (c, i) { return { id: key + "_" + c.id, title: c.title || "Handout " + (i + 1), text: c.text, now: now, pic: c.pic }; }); }
    var here = s === scene(), m = q && dun();
    return of(s.cards, s.id, here).concat.apply(of(s.cards, s.id, here), (s.rooms || []).map(function (x) { return of(x.cards, s.id + "_" + x.id, here && !!m && m.q === x); }));
  }
  // the ones to hand here: the scene's own and the room's
  function cards() { var r = run(), s = scene(); return s ? deck(s, true).filter(function (c) { return c.now; }).map(function (c) { c.on = (r.shown || []).indexOf(c.id) >= 0; return c; }) : []; }
  // the ones the players have been shown, in that order
  function handouts() {
    var r = run(), all = {}; if (!r) return [];
    r.scenes.forEach(function (s) { deck(s, true).forEach(function (c) { all[c.id] = c; }); });
    (r.pages || []).forEach(function (p) { all["p_" + p.id] = { id: "p_" + p.id, title: GM.name(p), text: p.text, now: (r.fresh || []).indexOf("p_" + p.id) >= 0, pic: p.pic }; });
    return (r.shown || []).filter(function (id) { return has(all, id); }).map(function (id) { return all[id]; });
  }
  function show(id, on) {
    var r = run(), p = r && (r.pages || []).filter(function (x) { return "p_" + x.id === id; })[0], c = p ? { title: GM.name(p), on: (r.shown || []).indexOf(id) >= 0 } : cards().filter(function (x) { return x.id === id; })[0]; if (!r || !c || c.on === on) return;
    if (p) r.fresh = (r.fresh || []).filter(function (x) { return x !== id; }).concat(on ? id : []);
    if (on) GM.told("act", "They were shown " + c.title + ".");
    r.shown = (r.shown || []).filter(function (x) { return x !== id; }).concat(on ? id : []).slice(-60);
    if (UI.screen === "play") {
      if (on) { UI.hand = id; api.log("info", "📜 A handout: <b>" + esc(c.title) + "</b>."); }
      else if (UI.hand === id) UI.hand = null;
    }
    api.saveSetup();
  }
  function hands() { return NET.guest ? NET.hands() : handouts(); }
  // the fight here, if there is one still to fight: a fight scene, or a dungeon room's
  function battle() {
    var s = scene(), d = dun(), r = run();
    if (r && r.side) return { s: r.side, id: (s ? s.id : "end") + "_side" };
    if (d) return d.q.has === "fight" && !clear(d, d.q) ? { s: d.q, id: d.key } : null;
    return s && s.t === "fight" ? { s: s, id: s.id } : null;
  }
  // what the marks change in a fight
  function tilt(fb, l) {
    var t = { cut: 0, flame: 0, vigor: 0, hush: false };
    l.forEach(function (h) {
      if (h.front) t.front = h.front;
      if (h.talk) { var soft = softest(fb); if (soft && !--soft[1]) fb.foes.splice(fb.foes.indexOf(soft), 1); }
      t.cut += h.cut; t.flame += h.flame; t.vigor += h.vigor; t.hush = t.hush || h.hush;
      if (h.drop) fb.foes = fb.foes.filter(function (e) { return h.drop.indexOf(e[0]) < 0; });
      (h.add || []).forEach(function (e) { var x = fb.foes.filter(function (x) { return x[0] === e[0]; })[0]; if (!x) fb.foes.push(e.slice()); else if (crew()) x[1] += e[1]; }); // more of the same only for a crew
    });
    if (crew()) t.cut *= team().length; // a Legend's HP goes by the number of heroes, and so does this
    if (t.cut || t.flame || t.vigor || t.hush || t.front) fb.tilt = t;
  }
  // the fight the setup screen and newGame() will use. sized: the crew it was made for
  var sized = 0;
  function arrive() {
    var b = battle(), s = b && b.s; if (!s) return;
    UI.setup.map = ""; sized = team().length;
    if (s.src === "own") { UI.setup.enc = "fb"; UI.setup.fb = copy(crew() ? crewFoes(s) : s.fb); if (alone()) tilt(UI.setup.fb, helping(s)); } else { UI.setup.enc = s.enc; UI.setup.tier = s.tier; }
  }
  // Start or go on with a campaign. False if it's gone.
  function enter(id) {
    leave();
    var c = byId(id), r = runOf(id), fresh = !r, st;
    if (c) sync(c);
    if (!c && !r || !(c || r).scenes.length && !r.arena) return false;
    if (fresh) { r = Object.assign(copy(c), { i: 0, xp: 0, res: {}, trail: [], log: [{ t: Date.now(), k: "scene", x: label(c.scenes[0]) }] }); r.state = { party: copy(UI.setup.party), mode: UI.setup.mode }; }
    if (fresh && r.solo && !r.crew && team().length > 1) r.state.party = {};
    else if (c) { // the campaign may have been edited since: find the place again
      var at = scene(r), k = at ? c.scenes.map(function (s) { return s.id; }).indexOf(at.id) : -1;
      r.i = k >= 0 ? k : Math.min(r.i, c.scenes.length);
      r.name = c.name; r.about = c.about; if (c.says) r.says = copy(c.says); if (c.jobs) r.jobs = copy(c.jobs); if (c.secrets) r.secrets = copy(c.secrets); r.scenes = copy(c.scenes); r.pages = copy(c.pages || []);
    }
    st = r.state; delete r.state; GM.reset();
    seat(r, st);
    return fresh ? "new" : "on";
  }
  // This run, with its party and what they carry, takes the place of the one-off fights'
  function seat(r, st) {
    var own = NET.ownSetup(take(FIELDS));
    withGuests(function () { put(st, FIELDS); });
    UI.setup.campOwn = own; UI.setup.camp = r;
    if (r.solo) { UI.setup.mode = r.crew ? "party" : "solo"; UI.setup.gm = ""; }
    if (r.arena) ARENA.register();
    BAG.regear(); arrive(); api.saveSetup();
  }
  // Put the one-off fights' party back. The run is kept for next time.
  function leave() {
    if (!run()) return;
    GM.reset(); keep();
    var own = UI.setup.campOwn || {};
    withGuests(function () { put(own, FIELDS); });
    delete UI.setup.camp; delete UI.setup.campOwn;
    ARENA.register(); // its heroes go with it
    api.saveSetup();
  }
  // called with every saveSetup(). False if another window has ended this run since: saving it would bring it back
  function keep() {
    var r = run(); if (!r || NET.guest) return true;
    var o = read(RUNS); if (r.arena && ARENA.stale(r, o[r.id])) return false;
    o[r.id] = Object.assign({}, r, { at: Date.now(), state: take(STATE) }); write(RUNS, o); return true;
  }
  function go(i, back) {
    var r = run(), f = api.saved(), from = scene(), d = dun();
    if (d) move(d, d.q.id); // keeps how a check in the room went
    if (back) r.trail.pop(); else if (from) r.trail = r.trail.concat(from.id).slice(-200);
    r.news = r.due || []; r.due = []; if (r.crew) { r.votes = {}; r.vote = ""; r.heard = heardOf(from); UI.tete = ""; }
    delete r.roll; delete r.side; delete r.fresh; UI.call = null; UI.gmSaid = "";
    if (f && f.camp && f.camp.id === r.id) api.dropFight(); // it belonged to the scene we're leaving
    r.i = int(i, 0, r.scenes.length); delete r.snap;
    if (scene() && scene() !== from) GM.told("scene", label(scene()));
    if (r.crew) pay();
    arrive(); api.saveSetup();
  }
  // where a scene leads: its place in the list
  function leadsTo(to) {
    var r = run(), i = r.scenes.map(function (s) { return s.id; }).indexOf(to);
    return to === "end" ? r.scenes.length : i >= 0 ? i : r.i + 1;
  }
  function behind() { var r = run(), id = r.trail[r.trail.length - 1], i = r.scenes.map(function (s) { return s.id; }).indexOf(id); return i >= 0 ? i : r.i - 1; }
  // ---- the skill check on screen
  function dotsOf(k) {
    var h = HEROES[k], b = h && (h.base || k);
    if (h && h.acts && h.attrs) return { a: h.acts, b: h.attrs, s: h.specs || [] };
    if (!h || h.custom || !has(DOTS, b)) return null;
    var o = {}; ATTRS.forEach(function (n, i) { o[n] = DOTS[b].b[i]; });
    return { a: DOTS[b].a, b: o, s: DOTS[b].s };
  }
  function check() {
    var r = run(), s = scene(), dn = dun(), id = s && s.id;
    if (dn) { s = dn.q; id = dn.key; if (s.has !== "check" || dn.m.res[s.id]) return null; } else if (!s || s.t !== "check") return null;
    var q = r.roll && r.roll.id === id ? r.roll : r.roll = { id: id, who: "", plus: 0 }, on = team(), attr = s.attr || ACTS[s.act];
    function pool(k) { var d = dotsOf(k); return d ? (d.a[s.act] || 0) + (d.b[attr] || 0) : 0; }
    if (s.all) return { q: q, s: s, attr: attr, pool: pool, all: true, n: 1 };
    var mine = s.job && alone() ? jobs()[s.job] : "";
    if (!q.end && mine && on.indexOf(q.who) < 0) q.who = mine;
    if (!q.end && on.indexOf(q.who) < 0) q.who = on.slice().sort(function (a, b) { return pool(b) - pool(a); })[0] || "";
    var d = dotsOf(q.who), act = d ? d.a[s.act] || 0 : 0;
    var extra = mine && mine === q.who ? 1 : 0;
    return { q: q, s: s, attr: attr, pool: pool, d: d, act: act, job: mine, extra: extra, n: Math.max(1, pool(q.who) + q.plus + extra + helping(s).reduce(function (n, h) { return n + h.dice; }, 0)) };
  }
  // the highest die decides: 6 success, 5 a success with a cost, less goes wrong. Untrained, a 6 is a 5.
  function throwDice(n) { var l = []; while (l.length < n) l.push(1 + Math.floor(Math.random() * 6)); return l; }
  function verdict(dice, d, act) { var top = Math.max.apply(null, dice); return top === 6 && (!d || d.a[act]) ? "ok" : top >= 5 ? "cost" : "bad"; }
  function roll() {
    var c = check(); if (!c || c.q.end) return;
    if (c.all) { team().forEach(function (k) { rollFor(c, k); }); return; }
    c.q.dice = throwDice(c.n); c.q.end = verdict(c.q.dice, c.d, c.s.act);
    mark(c.s[c.q.end].set, true);
  }
  // everybody rolls: more who do it than don't is a success, more who don't goes wrong, and the same of each is a cost
  function poolAll(c, k) { return Math.max(1, (c.pool(k) || 2) + helping(c.s).reduce(function (n, h) { return n + h.dice; }, 0)); }
  function rollFor(c, k) {
    var q = c.q; if (q.end || team().indexOf(k) < 0) return;
    q.all = q.all || {}; if (q.all[k]) return;
    var dice = throwDice(poolAll(c, k)); q.all[k] = { dice: dice, end: verdict(dice, dotsOf(k), c.s.act) };
    if (!team().every(function (x) { return q.all[x]; })) return;
    q.end = allEnd(team().map(function (x) { return q.all[x].end; })); q.dice = []; q.who = "";
    mark(c.s[q.end].set, true);
  }
  function allEnd(l) { function n(e) { return l.filter(function (x) { return x === e; }).length; } return n("ok") > n("bad") ? "ok" : n("bad") > n("ok") ? "bad" : "cost"; }
  // Before a fight: remember what the party had, so that a lost or abandoned one can be played again from there.
  function begin() {
    var r = run(), b = battle(); if (!b) return;
    if (r.snap && r.snap.id === b.id) CARRIED.forEach(function (f) { UI.setup[f] = copy(r.snap[f]); });
    if (r.arena) ARENA.begin();
    if (r.solo) ease();
    r.snap = { id: b.id };
    CARRIED.forEach(function (f) { r.snap[f] = copy(UI.setup[f] || {}); });
    arrive(); api.saveSetup();
  }
  // Alone, each Wound takes a quarter of their HP and four would end the story, so a hero on their own never carries more than one. In a crew it's two
  function ease() { var most = crew() ? 2 : 1; team().forEach(function (k) { var w = UI.setup.wounds; if (w && w[k] > most) w[k] = most; }); }
  // ---- a fight on the spot: from any scene, and back to it
  function brawl(v, tier) {
    var r = run(), f = FIGHTS.saved().filter(function (x) { return x.id === v; })[0], o = {}, old = api.saved(); if (!r) return;
    cleanFight(o, f ? { src: "own", fb: FIGHTS.withOwnMap(f) } : { src: "set", enc: v, tier: tier });
    if (old && old.camp && old.camp.id === r.id) api.dropFight();
    r.side = o; delete r.snap; arrive(); api.saveSetup();
  }
  function calm() { var r = run(), f = api.saved(); if (f && f.camp && f.camp.id === r.id) api.dropFight(); delete r.side; delete r.snap; arrive(); api.saveSetup(); }
  // what a fight carries to know where it belongs
  function tag() { var r = run(), b = battle(); return b ? { id: r.id, sid: b.id, name: r.name } : null; }
  // A saved fight is being resumed: be in its campaign, or in none.
  function resume(t) {
    if (!t) { leave(); return null; }
    if (!run() || run().id !== t.id) enter(t.id);
    var now = tag();
    if (now && now.id === t.id && now.sid === t.sid) return now;
    leave(); return null;
  }
  // a Debt paid off stays paid if the fight is played again
  // a Scar that cleared stays clear if the last fight is played again
  function healed(k, id) { var r = run(), l = r && r.snap && r.snap.scarred, o = l && Array.isArray(l[k]) ? l[k].filter(function (e) { return e.id !== id; }) : null; if (!o || o.length === l[k].length) return; if (o.length) l[k] = o; else delete l[k]; if (id === "debt") paid(k); }
  function paid(k, devil) { var r = run(), s = r && r.snap, d = s && s.debt, n = d && d[k] || 0, q = Math.min(n, s && s.kiss && s.kiss[k] || 0); if (devil ? !q : n <= q) return; d[k]--; if (devil) s.kiss[k] = q - 1; }
  // for the recap: how a roll or a fight went
  function tellRoll(s, q) { GM.told("act", (HEROES[q.who] ? HEROES[q.who].name : "The party") + " tried to use " + s.act + ". " + endWords(q) + "."); }
  function tellFight(s, how) {
    var g = api.state(), n = g && g.round, down = g ? g.units.filter(function (u) { return u.side === "pc" && u.down && !u.crew && !u.summon; }).map(function (u) { return u.name; }) : [];
    GM.told("act", (how === "win" ? "They won the fight" : "They lost the fight") + " (" + fightName(s) + ")" + (n ? " in " + n + (n === 1 ? " round" : " rounds") : "") + "." + (how === "win" && down.length ? " " + down.join(" and ") + (down.length > 1 ? " were" : " was") + " struck down." : ""));
  }
  function over(how) {
    var r = run(); if (r.arena) { ARENA.over(how); return; }
    var bt = battle(); if (bt) tellFight(bt.s, how);
    var s = scene(), d = dun(); // after battle(), which makes a new copy of the dungeon's state
    if (r.side) { if (how === "win") { r.extra = (r.extra || 0) + 1; calm(); } else if (r.snap) r.snap.lost = true; return; }
    if (!s) return;
    if (d) { if (how === "win") { d.m.res[d.q.id] = "win"; delete r.snap; api.saveSetup(); } else if (r.snap) r.snap.lost = true; return; }
    r.res[s.id] = how;
    if (how === "win") { mark(s.set); go(leadsTo(s.to)); } else if (r.snap) r.snap.lost = true;
  }
  function next(skip, way) {
    var r = run(), s = scene(); if (!s) return;
    if (r.solo) ease();
    var done = r.res[s.id] === "done", to = s.to, d = dun();
    if (d && !skip && d.q.out && clear(d, d.q)) to = d.q.to || s.to;
    if (s.t === "fight" && r.snap && r.snap.lost && s.lose) to = s.lose;
    if (s.each && !skip && !eachDone()) return;
    if (way && s.ways && s.ways[way - 1]) mark(s.ways[way - 1].set);
    if (way && s.ways && s.ways[way - 1]) to = s.ways[way - 1].to || to;
    if (way && s.ways && s.ways[way - 1]) GM.told("act", "They chose this: " + (s.ways[way - 1].text || "way " + way).replace(/[.!?]$/, "") + ".");
    if (s.t === "check" && r.roll && r.roll.end && !skip) tellRoll(s, r.roll);
    if (s.t === "check" && r.roll && r.roll.end && !skip) to = s[r.roll.end].to || to;
    if (s.t === "fight") { if (r.res[s.id] !== "lose") r.res[s.id] = "skip"; }
    else if (skip) { if (!done) r.res[s.id] = "skip"; }
    else {
      if (s.t === "rest") { api.restUp(s.down); GM.told("act", s.down ? "They took their downtime." : "They took a long rest."); }
      if (s.t === "chapter") { UI.setup.scars = {}; UI.setup.seen = {}; r.used = {}; }
      if (s.t === "grow" && !done) { earn(s.xp, label(s)); if (s.tier) climb(); GM.told("act", [s.xp ? "Everyone earned " + s.xp + " XP." : "", s.tier ? "Everyone climbed a Tier." : ""].filter(Boolean).join(" ")); }
      if (s.mend && r.solo) team().forEach(function (k) { var w = UI.setup.wounds; if (w && w[k]) w[k] = Math.max(0, w[k] - s.mend); });
      mark(s.set); r.res[s.id] = "done";
    }
    go(leadsTo(to));
  }
  // the same quick-start hero a Tier up, if there is one
  function grown(k) {
    var h = HEROES[k], b = h && (h.base || k);
    return h && !h.custom && Object.keys(HEROES).filter(function (x) { return HEROES[x].base === b && HEROES[x].T === (h.T || 1) + 1; })[0] || null;
  }
  function team() { var p = UI.setup.party || {}; return Object.keys(p).filter(function (k) { return p[k] && p[k] !== "off" && HEROES[k]; }); }
  function climb() {
    UI.setup.scars = {};
    // one Scar clears at each Tier climb. Which is up to them, so with more than one it waits for the button by their name
    team().forEach(function (k) { var l = api.scarsOf(k); if (l.length === 1) api.clearScar(k, l[0].id); });
    team().forEach(function (k) {
      var to = grown(k); if (!to) return;
      ["party", "lieut", "xp"].concat(CARRIED).forEach(function (f) { var o = UI.setup[f]; if (o && has(o, k)) { o[to] = o[k]; delete o[k]; } });
      if (run() && run().crew) rekey(run(), k, to);
      NET.reseat(k, to);
    });
  }
  function rekey(r, k, to) {
    Object.keys(r.job || {}).forEach(function (j) { if (r.job[j] === k) r.job[j] = to; });
    Object.keys(r.each || {}).map(function (s) { return r.each[s]; }).concat(Object.keys(r.gifts || {}).map(function (s) { return r.gifts[s].by || {}; })).forEach(function (o) { if (has(o, k)) { o[to] = o[k]; delete o[k]; } });
    if (r.named && r.named.k === k) r.named.k = to;
    if (r.dealt && has(r.dealt, k)) { r.dealt[to] = r.dealt[k]; delete r.dealt[k]; }
  }
  // A friend's hero has a new key in each room. If this campaign knew them, they still have what they carried.
  function known(key) {
    var end = key.replace(/^c:[^-]*/, ""), r = run(); if (!r || HEROES[key] && team().indexOf(key) >= 0) return;
    var old = {};
    CARRIED.concat("lieut", "xp").forEach(function (f) { Object.keys(UI.setup[f] || {}).forEach(function (k) { if (k !== key && /^c:p[^-]*-/.test(k) && k.replace(/^c:[^-]*/, "") === end && !(HEROES[k] && team().indexOf(k) >= 0)) old[k] = 1; }); });
    Object.keys(old).forEach(function (k) {
      CARRIED.concat("lieut", "xp").forEach(function (f) { var o = UI.setup[f]; if (o && has(o, k)) { o[key] = o[k]; delete o[k]; } if (r.snap && r.snap[f] && has(r.snap[f], k)) { r.snap[f][key] = r.snap[f][k]; delete r.snap[f][k]; } });
      if (r.crew) rekey(r, k, key);
    });
  }

  // ------------------------------------------------------------ the scene, on the setup screen
  // a line that is all somebody's words is a speech bubble (play-speech.js, in the app)
  var SPEECH = api.APP && window.KSBDSpeech;
  // in a story: the paragraphs these choices show, with the crew's names in
  function words(t) {
    if (!alone()) return t;
    t = t.split(/\n+/).map(function (x) { var m = /^\{([\w!|+]+)\}\s*/.exec(x); return !m ? x : holds(m[1]) ? x.slice(m[0].length) : ""; }).join("\n");
    return crew() ? t.replace(/@([a-z]+)/g, function (all, w) { return called(w) || all; }) : t;
  }
  function lean(t) { return esc(t).replace(/\*([^*]+)\*/g, "<i>$1</i>"); }
  function told(t, tale) { return String(t).split(/\n+/).filter(function (x) { return x.trim(); }).map(function (x) { return SPEECH && SPEECH.line(x) || "<p>" + (tale ? lean(x) : esc(x)) + "</p>"; }).join(""); }
  function paras(t) { return told(words(t), alone()); }
  function btn(attrs, text, cls) { return '<button type="button" class="kp-btn kp-sm' + (cls ? " " + cls : "") + '" ' + attrs + ">" + text + "</button>"; }
  function place(r) { return r.i < r.scenes.length ? "Scene " + (r.i + 1) + " of " + r.scenes.length : "The end"; }
  function canFight() { return team().some(function (k) { return ((UI.setup.wounds || {})[k] || 0) < 4; }); }
  function tally(r) {
    var n = { win: r.extra || 0, lose: 0 };
    r.scenes.forEach(function (s) { var m = (r.maps || {})[s.id]; if (s.t === "fight" && has(n, r.res[s.id])) n[r.res[s.id]]++; if (m) Object.keys(m.res).forEach(function (k) { if (m.res[k] === "win") n.win++; }); });
    return (n.win || n.lose ? n.win + (n.win === 1 ? " fight won" : " fights won") + (n.lose ? ", " + n.lose + " lost" : "") + ". " : "") + (r.xp ? r.xp + " XP earned by each hero." : "");
  }
  function alone() { var r = run(); return !!r && !!r.solo; }
  function crew() { var r = run(); return !!r && !!r.crew; }
  // what earlier choices do here, before the dice or the first blow
  function helpsHtml(s) { var l = alone() ? helping(s) : []; return l.length ? '<ul class="kpt-helps">' + l.map(function (h) { return "<li>" + esc(words(h.text)) + "</li>"; }).join("") + "</ul>" : ""; }
  // what the fight is about, if it isn't only beating everybody
  function rideHtml(e) {
    var r = e.ride, l = []; if (!r) return "";
    if (r.hold) l.push("Hold out until the end of round " + r.hold + ", or beat them all.");
    if (r.rout && api.FOES[r.rout]) l.push("Beat " + api.FOES[r.rout].name + " and the rest give up.");
    if (r.low) l.push("There are low bridges on this stretch: get off high ground before the round ends when one is called.");
    if (r.waves) l.push("More of them are on their way.");
    return l.length ? '<p class="kpt-goal">' + l.map(esc).join(" ") + "</p>" : "";
  }
  function fightHtml(s) {
    if (crew() && sized !== team().length) arrive(); // somebody came or went
    var e = api.findEnc(UI.setup.enc); if (!e) return "";
    var names = {}, n = team().length;
    e.foes.filter(function (f) { return f[1] <= Math.max(1, n); }).forEach(function (f) { var x = api.FOES[f[0]].name; names[x] = (names[x] || 0) + 1; });
    return '<div class="kpc-fight">' + MAPS.thumb(MAPS.clean(e.map)) + "<div><b>" + esc(fightName(s)) + "</b>" + (alone() ? "" : ' <span class="kp-pill">' + esc(e.level) + "</span>") + '<p class="kp-hint">' + Object.keys(names).map(function (x) { return (names[x] > 1 ? names[x] + " × " : "") + esc(x); }).join(", ") + "</p>" + rideHtml(e) + "</div></div>" + helpsHtml(s) + (crew() ? powersHtml(crewView(), NET.HOST) : "") +
      (crew() ? run().snap && run().snap.lost ? "<p><b>You lost this fight.</b> Try it again as you all were before it, or take the loss: the story goes on, and you keep the Wounds.</p>" : "" : alone() ? run().snap && run().snap.lost ? "<p><b>You lost this fight.</b> Try it again as you were before it, or take the loss: the story goes on, and you keep the Wound.</p>" : "" : run().snap && run().snap.lost ? "<p><b>The party lost this fight.</b> Try it again as they were before it, or " + (dun() && !run().side ? "fall back to the last room" : "go on") + " with the Wounds they took.</p>" : "") +
      (canFight() || alone() ? "" : '<p class="kpf-warn">⚠ Nobody in the party can fight. Pick a hero, or skip to the next rest.</p>');
  }
  function restHtml(s) {
    var w = team().filter(function (k) { return (UI.setup.wounds || {})[k]; }).map(function (k) { var x = UI.setup.wounds[k]; return esc(HEROES[k].name) + ": " + x + (x > 1 ? " Wounds" : " Wound"); });
    if (crew()) return '<p class="kp-hint">A long rest clears one Wound from each of you, and puts out any Halo.' + (w.length ? " Now: " + w.join(", ") + "." : " Nobody is hurt.") + "</p>";
    if (alone()) return '<p class="kp-hint">A long rest clears one Wound and puts out your Halo.' + (w.length ? " Now: " + w.join("") + "." : " You have no Wounds.") + "</p>";
    return '<p class="kp-hint">' + (s.down ? "Downtime clears every Wound and puts out any Halo." : "A long rest clears one Wound from each hero and puts out any Halo. A hero with four Wounds stays out until downtime.") + (w.length ? " Now: " + w.join(", ") + "." : "") + "</p>";
  }
  function growHtml(s) {
    var done = run().res[s.id] === "done";
    if (alone() && !crew()) return s.xp && !done ? "<p><b>You earn " + s.xp + " XP.</b></p>" + '<p class="kp-hint">' + (team().some(function (k) { return HEROES[k].custom; }) ? 'It goes straight to their sheet. You can spend it in the <a href="' + esc(api.creator) + '">character creator</a> and come back: the story waits for you.' : "It can wake the powers of a relic, in the bag on the Hero tab. To grow in other ways, play a character of your own.") + "</p>" : "";
    var own = team().filter(function (k) { return HEROES[k].custom; }), top = team().filter(function (k) { return !HEROES[k].custom && !grown(k); });
    return (s.xp ? "<p><b>Each hero earns " + s.xp + " XP.</b></p>" : "") + (s.tier ? "<p><b>Everyone climbs a Tier.</b> Scars clear.</p>" : "") + (done ? '<p class="kp-hint">The party has already had this.</p>' :
      '<ul class="kp-hint">' + (s.tier ? team().filter(grown).map(function (k) { return "<li>" + esc(HEROES[k].name) + " goes to Tier " + ROMAN[(HEROES[k].T || 1) + 1] + ".</li>"; }).join("") + top.map(function (k) { return "<li>" + esc(HEROES[k].name) + " stays at Tier " + ROMAN[HEROES[k].T] + ": quick-start heroes stop there.</li>"; }).join("") : s.xp && team().some(function (k) { return !HEROES[k].custom; }) ? "<li>Quick-start heroes grow when they climb a Tier. Their XP can wake the powers of a relic they find.</li>" : "") +
      own.map(function (k) { var h = HEROES[k]; return "<li>" + esc(h.name) + " is at Tier " + ROMAN[h.T || 1] + ". " + (h.net ? "Their XP goes to their own character creator. Their player raises them there, then gives them back and brings them again." : 'Their XP goes straight to their sheet. Raise them in the <a href="' + esc(api.creator) + '">character creator</a> and come back.') + "</li>"; }).join("") + "</ul>");
  }
  // what only the game master should read
  function notesHtml(text, more) { return text || more ? '<details class="kpc-gm"' + (UI.gmOpen ? " open" : "") + "><summary>Game master's notes" + (NET.host ? " (your friends don't see these)" : "") + "</summary>" + paras(text) + (more || "") + "</details>" : ""; }
  // the same beside a scene. On the game master's screen they're open, with the binder's pages for it
  function gmView() { var r = run(); return !!r && !!r.gmv && !r.arena && !NET.guest; }
  function besideHtml(text, more) { return gmView() ? GM.secret(text) + (more ? '<div class="kpg-hands">' + more + "</div>" : "") : notesHtml(text, more); }
  // for the game master: what can be shown here
  function cardsHtml(list) {
    return list && list.length ? '<p class="kpc-gmh"><b>Handouts and secrets</b></p>' + list.map(function (c) { return '<div class="kpc-hand"><b>' + esc(String(c.title)) + "</b>" + PICS.img(c.pic, String(c.title)) + paras(String(c.text)) + btn('data-camp="' + (c.on ? "hide" : "show") + '" data-id="' + esc(String(c.id)) + '"', c.on ? "Shown. Take it back" : "Show the players", c.on ? "" : "kp-main") + "</div>"; }).join("") : "";
  }
  function fightMenu(v) {
    var mine = FIGHTS.saved().filter(function (x) { return x.foes.length; });
    return (mine.length ? '<optgroup label="Your fights">' + mine.map(function (x) { return opt(x.id, x.name, x.id === v); }).join("") + "</optgroup>" : "") +
      '<optgroup label="From the compendium">' + api.ENCOUNTERS.filter(function (e) { return !e.built; }).map(function (e) { return opt(e.id, e.name + " (" + e.level + ")", v === e.id); }).join("") + "</optgroup>";
  }
  function brawlForm() {
    var f = form();
    return '<details class="kpc-now" data-keep="brawl"' + (UI.kept && UI.kept.brawl ? " open" : "") + '><summary>Start a fight here</summary><p class="kp-hint">For when the players draw steel. Afterwards the party is back in this scene.</p><label>The fight <select data-gmform="fight">' + fightMenu(f.fight) + '</select></label><label>Its Tier, for a compendium fight <select data-gmform="tier">' + [0, 1, 2, 3, 4, 5].map(function (t) { return opt(String(t), t ? "Tier " + ROMAN[t] : "The party's", +f.tier === t); }).join("") + "</select></label><p>" + btn('data-camp="brawl"', "Set up the fight", "kp-main") + "</p></details>";
  }
  // ---- a roll called for on the spot: UI.call is { n, who, act, attr, plus, dice, end }
  // on the host's page, and what callView() sends on the friends'
  function form() { return UI.gmForm || (UI.gmForm = {}); }
  function inFight() { return UI.screen === "play" && api.state(); }
  function callers() {
    var g = inFight();
    return g ? g.units.filter(function (u) { return u.side === "pc" && !u.crew && !u.summon && !u.gone && HEROES[u.key]; }).map(function (u) { return u.key; }) : NET.guest ? NET.roomKeys().filter(function (k) { return HEROES[k]; }) : team();
  }
  function callPool(c) { var d = dotsOf(c.who); return Math.max(1, (d ? (d.a[c.act] || 0) + (d.b[c.attr] || 0) : 0) + c.plus); }
  function callView() {
    var c = UI.call; if (!c || NET.guest) return c || null;
    return { n: c.n, who: c.who, name: HEROES[c.who] ? HEROES[c.who].name : "", act: c.act, attr: c.attr, count: callPool(c), dice: c.dice, end: c.end, words: c.end ? endWords(c) : "" };
  }
  // gm: whoever asks runs the game; own: they play the hero who rolls
  function callOp(m, gm, own) {
    var c = UI.call;
    if (m.op === "ask" && gm) {
      if (callers().indexOf(m.who) < 0 || !has(ACTS, m.act)) return;
      UI.call = { n: Date.now(), who: m.who, act: m.act, attr: ATTRS.indexOf(m.attr) >= 0 ? m.attr : ACTS[m.act], plus: 0, dice: [], end: "" }; return;
    }
    if (!c || +m.n !== c.n) return;
    if (m.op === "roll" && (gm || own) && !c.end) { c.dice = throwDice(callPool(c)); c.end = verdict(c.dice, dotsOf(c.who), c.act); }
    else if (m.op === "table" && gm && !c.end && has(ENDS, m.end)) c.end = m.end;
    else if (m.op === "again" && gm && c.end) { c.end = ""; c.dice = []; return; }
    else if (/^(more|less)$/.test(m.op) && gm && !c.end) { c.plus = Math.max(-9, Math.min(9, c.plus + (m.op === "more" ? 1 : callPool(c) > 1 ? -1 : 0))); return; }
    else return;
    if (run() && HEROES[c.who]) tellRoll(c, c);
    if (inFight()) api.log("info", "🎲 <b>" + esc(HEROES[c.who].name) + "</b>, " + c.act + " with " + c.attr + (c.dice.length ? ", rolls " + c.dice.join(", ") : "") + ": <b>" + endWords(c) + "</b>.");
  }
  function callGm() { return !NET.guest || NET.runsFoes(); }
  function callForm() {
    var f = form(), ks = callers(); if (!ks.length) return "";
    return '<details class="kpc-now" data-keep="call"' + (UI.kept && UI.kept.call ? " open" : "") + '><summary>Call for a roll</summary><label>Who <select data-gmform="who">' + ks.map(function (k) { return opt(k, HEROES[k].name, f.who === k); }).join("") + '</select></label><label>The action <select data-gmform="act">' + Object.keys(ACTS).map(function (a) { return opt(a, a, (f.act || "Sense") === a); }).join("") +
      '</select></label><label>The Attribute <select data-gmform="attr">' + opt("", "The usual one", !f.attr) + ATTRS.map(function (a) { return opt(a, a, f.attr === a); }).join("") + "</select></label><p>" + btn('data-camp="call-ask"', "Ask for the roll", "kp-main") + "</p></details>";
  }
  function callKey(v) { return v.n + (v.end ? "e" : ""); }
  function callHtml() {
    var v = callView(); if (!v || UI.callShut === callKey(v)) return "";
    var gm = callGm(), own = NET.guest && NET.playsKey(v.who), a = 'data-id="' + (+v.n) + '" ', n = Math.max(1, +v.count || 1);
    return '<div class="kpc-call" role="group" aria-label="A roll"><h4>' + (v.end ? "The roll" : "Roll the dice") + "</h4><p><b>" + esc(String(v.name)) + "</b>: " + esc(String(v.act)) + " with " + esc(String(v.attr)) + "</p>" +
      (v.end ? diceHtml({ dice: (v.dice || []).map(Number) }) + '<p role="status"><b>' + esc(String(v.words)) + ".</b></p>" :
        '<div class="kp-row"><span>Dice</span>' + (gm ? btn(a + 'data-camp="call-less" aria-label="One die fewer"' + (n > 1 ? "" : " disabled"), "−") : "") + '<b class="kpc-n" role="status">' + n + "</b>" + (gm ? btn(a + 'data-camp="call-more" aria-label="One die more"', "+") : "") + "</div>" + (gm || own ? "" : '<p class="kp-hint">Waiting for them to roll.</p>')) +
      '<div class="kp-row">' + (!v.end && (gm || own) ? btn(a + 'data-camp="call-roll"', "Roll", "kp-main") : "") + (v.end && gm ? btn(a + 'data-camp="call-again"', "Roll again") : "") + btn('data-camp="call-shut"', v.end ? "Done" : "Close", v.end ? "kp-main" : "") + "</div>" +
      (!v.end && gm ? '<div class="kp-row"><span>Rolled it at the table?</span>' + Object.keys(ENDS).map(function (k) { return btn(a + 'data-camp="call-table" data-end="' + k + '"', ENDS[k]); }).join("") + "</div>" : "") + "</div>";
  }
  function callBox() { var h = callHtml(); return h ? '<div class="kp-modal kp-hands" role="dialog" aria-modal="true" aria-label="A roll"><div class="kp-mbox">' + h + "</div></div>" : ""; }
  root.addEventListener("change", function (ev) { var k = ev.target.dataset && ev.target.dataset.gmform; if (k) form()[k] = ev.target.value; });
  function handHtml(c) { return '<div class="kpc-hand kpc-shown"><b>' + esc(String(c.title)) + "</b>" + PICS.img(c.pic, String(c.title)) + paras(String(c.text)) + "</div>"; }
  // for the players: this scene's in full, the earlier ones folded
  function handsHtml(list) {
    var old = list.filter(function (c) { return !c.now; });
    return list.filter(function (c) { return c.now; }).map(handHtml).join("") + (old.length ? '<details class="kpc-old"' + (UI.oldOpen ? " open" : "") + "><summary>Earlier handouts (" + old.length + ")</summary>" + old.map(handHtml).join("") + "</details>" : "");
  }
  // over a fight: one that has just been shown, or all of them
  function handBox() {
    var l = UI.hand ? hands() : [], on = UI.hand === "all" ? l : l.filter(function (c) { return c.id === UI.hand; });
    return on.length ? '<div class="kp-modal kp-hands" role="dialog" aria-modal="true" aria-label="Handout"><div class="kp-mbox">' + on.map(handHtml).join("") + '<div class="kp-row"><button type="button" class="kp-btn kp-main" data-camp="handx">Back to the fight</button></div></div></div>' : "";
  }
  function jumpHtml(r) {
    return r.scenes.length > 1 || r.i ? '<details class="kpc-jump"' + (UI.jumpOpen ? " open" : "") + "><summary>Jump to any scene</summary><p class=\"kp-hint\">For when the players go another way. <i>Previous scene</i> brings you back.</p><ol>" + r.scenes.map(function (s, i) {
      var h = r.res[s.id], here = i === r.i;
      return '<li><button type="button" class="kp-btn" data-camp="jump" data-id="' + s.id + '"' + (here ? ' disabled aria-current="true"' : "") + "><small>" + KINDS[s.t] + (here ? ", you're here" : h === "win" ? ", won" : h === "lose" ? ", lost" : h === "skip" ? ", skipped" : h || r.trail.indexOf(s.id) >= 0 ? ", played" : "") + "</small> " + esc(label(s)) + "</button></li>";
    }).join("") + "</ol>" + btn('data-camp="jump" data-id="end"' + (r.i >= r.scenes.length ? " disabled" : ""), "The end") + "</details>" : "";
  }
  function waysHtml(s) {
    var gm = gmView(), r = run();
    return '<div class="kpc-ways">' + s.ways.map(function (w, i) { if (alone() && !holds(w["if"])) return ""; var t = gm && r.scenes[leadsTo(w.to || s.to)]; return '<button type="button" class="kp-btn" data-camp="way" data-id="' + (i + 1) + '">' + esc(w.text || "Way " + (i + 1)) + (gm ? "<small>" + (t ? esc(label(t)) : "The end") + "</small>" : "") + "</button>"; }).join("") + "</div>";
  }
  function diceHtml(q) { return q.dice && q.dice.length ? '<p class="kpc-dice" role="img" aria-label="Rolled ' + q.dice.join(", ") + '">' + q.dice.map(function (d) { return "<i" + (d === Math.max.apply(null, q.dice) ? ' class="kp-on"' : "") + ">" + d + "</i>"; }).join("") + "</p>" : ""; }
  function endWords(q) {
    if (q.fixed) return "It went wrong, and was put right: success with a cost";
    var six = (q.dice || []).filter(function (d) { return d === 6; }).length;
    return q.end === "ok" && six > 1 ? "A critical success, with something extra" : ENDS[q.end] + (q.end === "cost" && six ? " (untrained, so a 6 counts as a 5)" : "");
  }
  // for somebody on their own: no table to roll at, no allies to help, and the roll stands
  function aloneCheck(s, c, name) {
    var q = c.q, fits = c.d ? c.d.s.filter(function (x) { return x.indexOf(s.act + ":") === 0; }) : [];
    return "<p><b>" + s.act + " with " + c.attr + ".</b> " + (c.d ? c.n + (c.n === 1 ? " die" : " dice") + ": " + s.act + " " + c.act + " + " + c.attr + " " + (c.d.b[c.attr] || 0) + (q.plus > 0 ? " + " + q.plus : "") + (helping(s).some(function (h) { return h.dice; }) ? " + " + helping(s).reduce(function (n, h) { return n + h.dice; }, 0) : "") + "." : "") + "</p>" + helpsHtml(s) +
      (!name ? '<p class="kp-hint">Pick your hero on the Hero tab first.</p>' : !c.d ? '<div class="kp-row"><span>Dice</span>' + btn('data-camp="less" aria-label="One die fewer"' + (c.n > 1 ? "" : " disabled"), "−") + '<b class="kpc-n" role="status">' + c.n + "</b>" + btn('data-camp="more" aria-label="One die more"' + (q.plus < 9 ? "" : " disabled"), "+") + '<span class="kp-hint">Set ' + name + "'s dice: " + s.act + " + " + c.attr + ".</span></div>" :
        fits.length ? '<label class="kp-chk"><input type="checkbox" data-campspec' + (q.plus > 0 ? " checked" : "") + "> Use your specialty, if you think it fits: " + esc(fits.map(function (x) { return x.slice(s.act.length + 1).trim(); }).join(", ")) + " (+1 die)</label>" : "") +
      '<p class="kp-hint">The highest die decides: 6 is a success, 5 a success with a cost, 1 to 4 goes wrong.' + (c.d && !c.act ? " You're untrained in " + s.act + ", so a 6 counts as a 5." : "") + " Whatever happens, the story goes on.</p>";
  }
  function checkHtml(s) {
    var c = check(), q = c.q; if (c.all) return allHtml(crewView().all, NET.HOST) + (q.end ? powersHtml(crewView(), NET.HOST) : "") + (q.end ? '<p role="status"><b>' + endWords(q) + ".</b></p>" + '<div class="kpc-prose">' + paras(s[q.end].text) + "</div>" : "");
    var name = HEROES[q.who] ? esc(HEROES[q.who].name) : "";
    var fix = crew() ? powersHtml(crewView(), NET.HOST) : "";
    if (q.end) return fix + "<p>" + (name ? "<b>" + name + "</b>, " : "") + s.act + " with " + c.attr + ".</p>" + diceHtml(q) + '<p role="status"><b>' + endWords(q) + ".</b></p>" + '<div class="kpc-prose">' + paras(s[q.end].text) + "</div>" + (alone() ? "" : "<p>" + btn('data-camp="reroll"', "Roll again") + "</p>");
    if (crew()) return crewCheck(s, c, name);
    if (alone()) return aloneCheck(s, c, name);
    var fits = c.d ? c.d.s.filter(function (x) { return x.indexOf(s.act + ":") === 0; }) : [];
    return "<p><b>" + s.act + " with " + c.attr + ".</b> Who tries it?</p>" +
      '<div class="kp-row">' + team().map(function (k) { return btn('data-camp="who" data-id="' + esc(k) + '" aria-pressed="' + (k === q.who) + '"', esc(HEROES[k].name) + (dotsOf(k) ? " <small>" + c.pool(k) + " dice</small>" : ""), k === q.who ? "kp-on" : ""); }).join("") + "</div>" +
      '<div class="kp-row"><span>Dice</span>' + btn('data-camp="less" aria-label="One die fewer"' + (c.n > 1 ? "" : " disabled"), "−") + '<b class="kpc-n" role="status">' + c.n + "</b>" + btn('data-camp="more" aria-label="One die more"' + (q.plus < 9 ? "" : " disabled"), "+") +
      '<span class="kp-hint">' + (c.d ? s.act + " " + c.act + " + " + c.attr + " " + (c.d.b[c.attr] || 0) + (q.plus ? (q.plus > 0 ? " + " : " − ") + Math.abs(q.plus) : "") : name ? "Set " + name + "'s dice: " + s.act + " + " + c.attr + ". Opening them in the character creator fills this in next time." : "Pick a hero in the party first.") + "</span></div>" +
      '<p class="kp-hint">Add a die for help from an ally, a push (1 damage a Tier, or 1 Debt to somebody who helps), a fitting Merit' + (fits.length ? ", or their specialty (" + esc(fits.map(function (x) { return x.slice(s.act.length + 1).trim(); }).join(", ")) + ")" : " or a specialty") + ". The highest die decides: 6 is a success, 5 a success with a cost, 1 to 4 goes wrong." + (c.d && !c.act ? " " + name + " is untrained in " + s.act + ", so a 6 counts as a 5." : "") + "</p>" +
      '<div class="kp-row"><span>Rolled it at the table?</span>' + Object.keys(ENDS).map(function (k) { return btn('data-camp="table" data-id="' + k + '"', ENDS[k]); }).join("") + "</div>";
  }
  // for a crew: whose work it is rolls a die more, and anybody else can try
  function crewCheck(s, c, name) {
    var q = c.q, j = s.job && run().jobs[s.job], fits = c.d ? c.d.s.filter(function (x) { return x.indexOf(s.act + ":") === 0; }) : [];
    return "<p><b>" + s.act + " with " + c.attr + ".</b> " + (j ? "This is work for " + esc(j[0].replace(/^The /, "the ")) + ", who gets 1 more die. " : "") + "Who tries it?</p>" + helpsHtml(s) +
      '<div class="kp-row">' + team().map(function (k) { return btn('data-camp="who" data-id="' + esc(k) + '" aria-pressed="' + (k === q.who) + '"', esc(HEROES[k].name) + (dotsOf(k) ? " <small>" + (c.pool(k) + (k === c.job ? 1 : 0)) + " dice</small>" : ""), k === q.who ? "kp-on" : ""); }).join("") + "</div>" +
      (c.d ? '<p class="kp-hint">' + c.n + (c.n === 1 ? " die" : " dice") + ": " + s.act + " " + c.act + " + " + c.attr + " " + (c.d.b[c.attr] || 0) + (c.extra ? " + 1 for their work" : "") + (q.plus > 0 ? " + " + q.plus : "") + (helping(s).some(function (h) { return h.dice; }) ? " + " + helping(s).reduce(function (n, h) { return n + h.dice; }, 0) : "") + ".</p>" :
        name ? '<div class="kp-row"><span>Dice</span>' + btn('data-camp="less" aria-label="One die fewer"' + (c.n > 1 ? "" : " disabled"), "−") + '<b class="kpc-n" role="status">' + c.n + "</b>" + btn('data-camp="more" aria-label="One die more"' + (q.plus < 9 ? "" : " disabled"), "+") + '<span class="kp-hint">Set ' + name + "'s dice: " + s.act + " + " + c.attr + ".</span></div>" : "") +
      (fits.length ? '<label class="kp-chk"><input type="checkbox" data-campspec' + (q.plus > 0 ? " checked" : "") + "> Use " + name + "'s specialty, if you all think it fits: " + esc(fits.map(function (x) { return x.slice(s.act.length + 1).trim(); }).join(", ")) + " (+1 die)</label>" : "") +
      '<p class="kp-hint">The highest die decides: 6 is a success, 5 a success with a cost, 1 to 4 goes wrong.' + (c.d && !c.act ? " " + name + " is untrained in " + s.act + ", so a 6 counts as a 5." : "") + " Whatever happens, the story goes on.</p>";
  }
  // The rooms uncovered so far, as friends are sent them: [{ x, y, id, name, st, go, e, s, mark }]
  function mapOf(d) {
    var on = shownRooms(d);
    return on.map(function (q) {
      var seen = isSeen(d, q), out = { x: q.x, y: q.y, id: q.id, name: seen ? label(q) : "", st: q === d.q ? "here" : seen ? "seen" : "new", go: canGo(d, q), mark: !seen ? "" : !clear(d, q) ? (q.has === "fight" ? "⚔" : "?") : hoard(q) && d.m.took.indexOf(q.id) < 0 ? "💰" : q.out ? "⇲" : "" };
      beside(d.s.rooms, q).forEach(function (b) { if (b.open && on.indexOf(b.q) >= 0 && (seen || isSeen(d, b.q))) { if (b.dir === "East") out.e = true; if (b.dir === "South") out.s = true; } });
      return out;
    });
  }
  // V: for a crew with friends here, whose votes are on which room
  function mapHtml(cells, play, V) {
    var xs = cells.map(function (c) { return +c.x; }), ys = cells.map(function (c) { return +c.y; }), x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), wide = Math.max.apply(null, xs) - x0 + 1;
    return '<div class="kpd" role="group" aria-label="The map" style="grid-template-columns:repeat(' + Math.max(3, wide) + ',minmax(0,1fr))">' + cells.map(function (c) {
      var t = play && c.go ? "button" : "div", name = c.st === "new" ? "Unexplored" : String(c.name), marks = { "⚔": "a fight here", "?": "a check here", "💰": "treasure here", "⇲": "a way out" };
      return "<" + t + (t === "button" ? ' type="button" data-camp="room" data-id="' + esc(String(c.id)) + '"' : "") + ' class="kpd-r kpd-' + (/^(here|seen|new)$/.test(c.st) ? c.st : "seen") + (c.e ? " kpd-e" : "") + (c.s ? " kpd-s" : "") + '" style="grid-area:' + (c.y - y0 + 1) + "/" + (c.x - x0 + 1) + '"' + (c.st === "here" ? ' aria-current="true"' : "") + ' aria-label="' + esc(name) + (has(marks, c.mark) ? ", " + marks[c.mark] : "") + (c.st === "here" ? ", the party is here" : "") + '"><span>' + (c.st === "new" ? "?" : esc(name)) + "</span>" + (has(marks, c.mark) ? "<i>" + c.mark + "</i>" : "") + (V && V.votes ? V.voters.filter(function (p) { return V.votes[p] === c.id; }).map(function (p) { return '<em class="kpd-by">' + esc(p === NET.me ? "You" : NET.name(p)) + "</em>"; }).join("") : "") + "</" + t + ">";
    }).join("") + "</div>";
  }
  // ranks: a friend in the room is sent the names and how rare each is, not the items
  function bagHtml(bag, mine, ranks) {
    return bag && bag.length ? '<details class="kpc-bag"' + (UI.bagOpen ? " open" : "") + "><summary>" + (alone() ? "What you've" : "What the party has") + " found (" + bag.length + ")</summary><ul>" + bag.map(function (x, i) {
      var nm = BAG.fullName(x);
      return "<li>" + BAG.tint(x, "", ranks && ranks[i]) + (mine ? ' <select class="kpb-give" data-bagin="found" data-id="' + i + '" aria-label="Give ' + esc(nm) + ' to">' + opt("", "Give to…", true) + team().map(function (k) { return opt(k, HEROES[k].name); }).join("") + "</select> " + btn('data-camp="spent" data-id="' + i + '" aria-label="Cross off ' + esc(nm) + '"', "✕") : "") + "</li>";
    }).join("") + "</ul></details>" : "";
  }
  function foundWords(q) { return [q.find].concat(q.loot.map(BAG.fullName)).filter(Boolean).join(", "); }
  function hoardHtml(q) { var f = foundWords(q); return (f ? "<b>" + esc(f) + "</b>" : "") + (q.xp || q.heal ? (f ? ". " : "") + [q.xp ? q.xp + " XP" + (alone() ? "" : " for each hero") : "", q.heal ? (q.heal > 1 ? q.heal + " Wounds" : "1 Wound") + " cleared" + (alone() ? "" : " for each hero") : ""].filter(Boolean).join(", ") : "") + "."; }
  function dungeonHtml(d) {
    var q = d.q, how = d.m.res[q.id], free = clear(d, q), l = lairs(d);
    var V = crew() ? crewView() : null;
    return mapHtml(mapOf(d), true, V) + (V ? roomsHtml(V, NET.HOST) : "") + '<h3 class="kpd-name">' + esc(label(q)) + '</h3><div class="kpc-prose">' + paras(q.text) + "</div>" +
      besideHtml([d.s.gm, q.gm].filter(Boolean).join("\n"), (l.length ? '<div class="kp-row"><span>Hidden rooms near here</span>' + l.map(function (x) { return btn('data-camp="uncover" data-id="' + x.id + '"', "Show " + esc(label(x))); }).join("") + "</div>" : "") + cardsHtml(cards())) + handsHtml(handouts()) +
      (q.has === "fight" ? (free ? '<p class="kp-hint">' + (how === "win" ? alone() ? "You won the fight here." : "The party won the fight here." : alone() ? "You found a way round the fight here." : "The fight here was skipped.") + "</p>" : fightHtml(q)) : q.has === "check" ? (how ? '<p class="kp-hint">' + (ENDS[how] || "Skipped") + ".</p>" + (q[how] ? '<div class="kpc-prose">' + paras(q[how].text) + "</div>" : "") : checkHtml(q)) : "") +
      (free && hoard(q) ? (d.m.took.indexOf(q.id) >= 0 ? '<p class="kp-hint">Taken: ' + hoardHtml(q) + "</p>" : '<p class="kpd-find">💰 Treasure: ' + hoardHtml(q) + "</p><p>" + btn('data-camp="take"', "Take it", "kp-main") + "</p>") : "") +
      (free ? '<p class="kp-hint">' + (mapOf(d).some(function (c) { return c.st === "new"; }) ? "Tap a room marked ? to go there and uncover it." : alone() ? "You've been everywhere you can reach." : "Everywhere the party can reach is uncovered.") + (q.out ? " There's a way out here." : "") + "</p>" : "");
  }
  function exits(d) { return d.s.rooms.some(function (q) { return q.out; }); }
  // a fight on the spot stands in for the scene until it's over
  function sideHtml(r) {
    var at = esc(r.name || "Your campaign") + " · " + place(r), body = '<h2 class="kpc-title">A fight breaks out</h2>' + callHtml() + fightHtml(r.side) + besideHtml(scene() ? scene().gm : "", cardsHtml(cards())) + handsHtml(handouts()) +
      '<div class="kp-row kpc-nav">' + btn('data-camp="calm"', r.snap && r.snap.lost ? "Go on anyway" : "Call it off") + "</div>";
    if (gmView()) return '<h3>2. The story</h3><div class="kpc kpc-wide">' + GM.screenHtml({ place: at, scene: body, jump: "", side: true }) + "</div>";
    return '<h3>2. The story</h3><div class="kpc"><p class="kp-hint">' + at + " " + btn('data-gm="view-on"', "Game master's screen") + "</p>" + body + callForm() + "</div>";
  }
  // ---- a story for a crew: who does what, what each chose alone, votes with the friends in the room
  // whose screen a hero is on: the friend who plays them, if they're here
  function seatOf(k) { var p = NET.host && (UI.setup.party || {})[k] !== "ai" ? NET.seat(k) : NET.HOST; return p !== NET.HOST && NET.here(p) ? p : NET.HOST; }
  function bot(k) { return (UI.setup.party || {})[k] === "ai"; }
  function jobs() {
    var r = run(), on = team(), got = {}, n = {}; if (!r || !r.jobs || !on.length) return got;
    Object.keys(r.jobs).forEach(function (j) { var k = (r.job || {})[j]; if (on.indexOf(k) >= 0) { got[j] = k; n[k] = (n[k] || 0) + 1; } });
    // what nobody has taken goes to whoever has least to do, and is best at it
    Object.keys(r.jobs).forEach(function (j) {
      if (got[j]) return;
      var k = on.slice().sort(function (a, b) { return (n[a] || 0) - (n[b] || 0) || good(b, r.jobs[j][2]) - good(a, r.jobs[j][2]); })[0];
      got[j] = k; n[k] = (n[k] || 0) + 1;
    });
    return got;
  }
  function good(k, acts) { var d = dotsOf(k); return d ? acts.reduce(function (n, a) { return n + (d.a[a] || 0) + (d.b[ACTS[a]] || 0); }, 0) : 0; }
  function listed(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0] || ""; }
  // what an @word in a text stands for
  function called(w) {
    var r = run(), j = jobs()[w]; if (j) return HEROES[j].name;
    if (w === "crew") return listed(team().map(function (k) { return HEROES[k].name; }));
    if (w === "named") return r.named ? r.named.name : "one of you";
    var l = team().filter(function (k) { return bornAs(k).indexOf(w) >= 0; }).slice(0, 1).map(function (k) { return HEROES[k].name; });
    r.scenes.forEach(function (s) { if (s.each) team().forEach(function (k) { var x = waysFor(s, k)[((r.each || {})[s.id] || {})[k] - 1]; if (x && (x.set || []).indexOf(w) >= 0 && l.indexOf(HEROES[k].name) < 0) l.push(HEROES[k].name); }); });
    if (r.secrets && has(r.secrets, w)) l = team().filter(function (k) { return (r.dealt || {})[k] === w; }).map(function (k) { return HEROES[k].name; });
    return listed(l);
  }
  // ---- a secret each, dealt once and read alone. The same ones come back near the end, with a choice of their own
  function secretOf(k) {
    var r = run(), d = r.dealt = r.dealt || {}; if (bot(k) || !r.secrets) return null;
    if (!d[k]) { var out = Object.keys(d).map(function (x) { return d[x]; }), l = Object.keys(r.secrets), free = l.filter(function (x) { return out.indexOf(x) < 0; }); l = free.length ? free : l; if (!l.length) return null; d[k] = l[Math.floor(Math.random() * l.length)]; api.saveSetup(); }
    return r.secrets[d[k]];
  }
  function waysFor(s, k) { var x = s.secret === "pay" ? secretOf(k) : null; return x ? x.ways : s.ways || []; }
  // what one hero is told on their own. i: which of them they are
  function aside(s, k, i) { var x = s.secret ? secretOf(k) : null, t = (run().dealt || {})[k]; return x ? s.secret === "deal" ? x.text : x.then : s.each[i % s.each.length] + (t && run().secrets[t] && run().secrets[t].tea ? "\n" + run().secrets[t].tea : ""); }
  // what the rest hear of it, in the scene after
  function heardOf(s) {
    var r = run(), l = []; if (!s || !s.secret) return l;
    team().forEach(function (k) { var w = waysFor(s, k)[((r.each || {})[s.id] || {})[k] - 1], x = w && (s.secret === "pay" ? w.heard : w.tell && secretOf(k).tell); if (x) l.push(x.replace(/@me/g, HEROES[k].name)); });
    return l;
  }
  function eachDone() { var r = run(), s = scene(), g = (r.each || {})[s.id] || {}; return team().every(function (k) { return bot(k) || g[k]; }); }
  function pay() {
    var r = run(), s = scene(); if (!s || !s.pays || r.paid) return;
    r.paid = true;
    r.scenes.forEach(function (x) { if (x.each) team().forEach(function (k) { var w = x.ways[((r.each || {})[x.id] || {})[k] - 1]; if (w && w.loot && !BAG.prize(k, w.loot)) r.bag = (r.bag || []).concat(BAG.make("use:" + w.loot) || []); }); });
  }
  // votes: the host and every friend who plays one of the crew
  function voters() { var l = []; if (crew() && NET.host) team().forEach(function (k) { var p = seatOf(k); if (p !== NET.HOST && l.indexOf(p) < 0) l.push(p); }); return l.length ? [NET.HOST].concat(l) : []; }
  function voting() { var s = scene(); return !!s && !!s.ways && s.ways.length > 0 && !s.each && voters().length > 0; }
  function vote(p, i) {
    var r = run(), w = scene().ways[i - 1]; if (!voting() || voters().indexOf(p) < 0 || !w || !holds(w["if"])) return;
    r.votes = r.votes || {}; r.votes[p] = i;
    if (voters().every(function (q) { return r.votes[q]; })) count();
  }
  // in a dungeon they vote on the room
  function roomVote(p, id) {
    var r = run(), d = dun(), q = d && d.s.rooms.filter(function (x) { return x.id === id; })[0]; if (!q || voters().indexOf(p) < 0 || !canGo(d, q)) return;
    r.votes = r.votes || {}; r.votes[p] = id;
    if (voters().every(function (x) { return r.votes[x]; })) count();
  }
  function count() {
    var r = run(), s = scene(), n = {}, l, d = dun(); voters().forEach(function (p) { var v = (r.votes || {})[p]; if (v) n[v] = (n[v] || 0) + 1; });
    l = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }); if (!l.length) return;
    var top = l.filter(function (x) { return n[x] === n[l[0]]; }), won = top[Math.floor(Math.random() * top.length)], i = +won, rm = d && d.s.rooms.filter(function (x) { return x.id === won; })[0], t = d ? rm && (isSeen(d, rm) ? label(rm) : "on, into the next carriage") : s.ways[i - 1].text;
    if (d) move(d, won); else next(false, i);
    r.vote = l.length < 2 ? "" : top.length > 1 ? "You were split, so a coin settled it: " + t : "You voted, and it was " + l.map(function (x) { return n[x]; }).join(" to ") + ": " + t;
    api.saveSetup();
  }
  // all there is for the crew to do in this scene, as plain data
  function crewView() {
    var r = run(), s = scene(), c = check(), V = { heroes: team().map(function (k) { var w = (UI.setup.wounds || {})[k] || 0; return { k: k, name: HEROES[k].name, p: seatOf(k), ai: bot(k), w: w, gone: !!r.named && r.named.k === k }; }), art: s ? s.art : (r.scenes[behind()] || {}).art || null,
      news: (r.vote ? [r.vote] : []).concat(r.heard || [],(r.news || []).map(function (x) { return words(((r.says || {})[x] || [])[0] || ""); }).filter(Boolean)), helps: [], xp: r.xp, end: !s };
    if (!s) { V.came = (r.marks || []).map(function (x) { return ((r.says || {})[x] || [])[1]; }).filter(Boolean); return V; }
    var b = battle(), d = dun(), x = d ? d.q : s;
    if (b || c && !c.q.end) V.helps = helping(x).map(function (h) { return words(h.text); }).filter(Boolean);
    if (b) V.lost = !!r.snap && !!r.snap.lost;
    V.powers = powersFor(); if (d) { V.rooms = voters().length > 0 && mapOf(d).some(function (q) { return q.go; }); V.votes = V.rooms ? r.votes || {} : null; V.voters = voters(); }
    if (r.named && r.named.t && s.id !== "who") { V.scar = { k: r.named.k, t: r.named.t, p: seatOf(r.named.k) }; }
    if (s.jobs) { var j = jobs(); V.jobs = Object.keys(r.jobs).map(function (k) { return { id: k, name: r.jobs[k][0], text: r.jobs[k][1], acts: r.jobs[k][2], once: words(r.jobs[k][4]), who: j[k] }; }); }
    if (s.each) { var g = (r.each || {})[s.id] || {}, n = 0; V.each = { secret: s.secret || "", who: team().filter(function (k) { return !bot(k); }).map(function (k) { return { k: k, name: HEROES[k].name, p: seatOf(k), done: !!g[k], ways: waysFor(s, k).map(function (w) { return w.text; }), text: words(aside(s, k, n++)) }; }) }; }
    else if (s.ways && s.ways.length) { V.ways = s.ways.map(function (w, i) { return { i: i + 1, text: w.text || "Way " + (i + 1), on: holds(w["if"]) }; }).filter(function (w) { return w.on; }); V.votes = voting() ? r.votes || {} : null; V.voters = voters(); }
    if (s.choose) V.choose = true;
    if (c && c.all) V.all = { what: c.s.act + " with " + c.attr, act: c.s.act, end: !!c.q.end, who: team().map(function (k) { var a = (c.q.all || {})[k], dt = dotsOf(k); return { k: k, name: HEROES[k].name, p: seatOf(k), n: poolAll(c, k), raw: !!dt && !dt.a[c.s.act], dice: a ? a.dice : [], end: a ? a.end : "" }; }) };
    if (s.gift) { var gf = giftOf(r, s); if (gf) V.gift = { by: gf.by, of: gf.names.map(function (nm) { var t = BAG.trophy(nm, team()); return t && { name: t.name, item: t.item, material: t.material, who: t.who, wakes: t.wakes, q: BAG.rarity({ k: "relic", of: nm }) }; }).filter(Boolean) }; }
    return V;
  }
  function plays(h, me) { return h.p === me; }
  function crewLine(V) { return V.heroes.length ? V.heroes.map(function (h) { return esc(h.gone ? "Somebody" : h.name) + (h.w ? " (" + h.w + (h.w > 1 ? " Wounds)" : " Wound)") : ""); }).join(", ") : "nobody picked yet"; }
  function helpList(l) { return l && l.length ? '<ul class="kpt-helps">' + l.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : ""; }
  function jobsHtml(V, me) {
    return "<h4>Share out the work</h4>" + '<p class="kp-hint">A hero rolls 1 more die when it\'s their work. Each job can also do one thing that nobody else can, once in each of the story\'s three parts. Anyone can have more than one job.</p><div class="kpt-jobs">' + V.jobs.map(function (j) {
      return '<div class="kpt-job"><b>' + esc(j.name) + "</b><span>" + esc(j.text) + '</span><span class="kp-hint">' + esc(listed(j.acts)) + "</span>" + (j.once ? '<span class="kp-hint"><b>Once a part:</b> ' + esc(j.once) + "</span>" : "") + '<div class="kp-row">' + V.heroes.map(function (h) { var on = h.k === j.who, can = me === NET.HOST || plays(h, me); return btn('data-camp="job" data-id="' + esc(h.k) + '" data-job="' + esc(j.id) + '" aria-pressed="' + on + '" aria-label="' + esc(h.name + " is " + j.name) + '"' + (can ? "" : " disabled"), esc(h.name), on ? "kp-on" : ""); }).join("") + "</div></div>";
    }).join("") + "</div>";
  }
  function eachHtml(V, me) {
    var mine = V.each.who.filter(function (h) { return plays(h, me); }), at = mine.filter(function (h) { return h.k === UI.tete && !h.done; })[0], left = V.each.who.filter(function (h) { return !h.done; });
    if (at) return '<div class="kpt-tete"><h4>Only for ' + esc(at.name) + '</h4><div class="kpc-prose">' + told(at.text, true) + '</div><div class="kpc-ways">' + at.ways.map(function (w, i) { return '<button type="button" class="kp-btn" data-camp="pick" data-id="' + esc(at.k) + '" data-way="' + (i + 1) + '">' + esc(w) + "</button>"; }).join("") + '</div>' + (V.each.secret ? "" : '<p class="kp-hint">Nobody else is told what you choose.</p>') + "</div>";
    var S = V.each.secret;
    return '<div class="kpt-tete"><h4>One at a time</h4>' + (left.length ? "<p>" + (S ? mine.length > 1 ? "Pass the screen round. Everybody else looks " + (S === "deal" ? "at their soup." : "the other way.") : "This is for you alone." : mine.length > 1 ? "Pass the screen to whoever goes in next. Everybody else looks out of the window." : "What he says to you is for you alone.") + "</p>" : S ? "<p>That's everybody.</p>" : "<p>Everybody has been in.</p>") + '<div class="kpc-ways">' + V.each.who.map(function (h) {
      return h.done ? "<p>" + esc(h.name) + (S ? " is done." : " has been in, and isn't saying.") + "</p>" : plays(h, me) ? '<button type="button" class="kp-btn" data-camp="sit" data-id="' + esc(h.k) + '">' + esc(h.name) + (S ? " takes a minute alone" : " goes in") + "</button>" : "<p>" + esc(h.name) + (S ? " is thinking." : " is with him now.") + "</p>";
    }).join("") + "</div></div>";
  }
  function votesHtml(V, me) {
    var on = !!V.votes, me1 = on && V.voters.indexOf(me) >= 0;
    return '<div class="kpc-ways">' + V.ways.map(function (w) {
      var by = on ? V.voters.filter(function (p) { return V.votes[p] === w.i; }) : [], mine = by.indexOf(me) >= 0, in1 = esc(w.text) + (by.length ? "<small>" + by.map(function (p) { return p === me ? "You" : esc(NET.name(p)); }).join(", ") + "</small>" : "");
      return me1 || me === NET.HOST ? '<button type="button" class="kp-btn' + (mine ? " kp-on" : "") + '" data-camp="way" data-id="' + w.i + '"' + (on ? ' aria-pressed="' + mine + '"' : "") + ">" + in1 + "</button>" : '<div class="kp-btn kpt-look">' + in1 + "</div>";
    }).join("") + "</div>" + (on ? '<p class="kp-hint">Everybody votes, and a coin settles a tie. Still to vote: ' + esc(listed(V.voters.filter(function (p) { return !V.votes[p]; }).map(function (p) { return p === me ? "you" : NET.name(p); }))) + "." + (me === NET.HOST && Object.keys(V.votes).length ? " " + btn('data-camp="count"', "Count the votes now") : "") + "</p>" : "");
  }
  function powersHtml(V, me) {
    return V.powers && V.powers.length ? '<div class="kpt-powers"><p class="kp-hint">Once a part, each job can do something nobody else can:</p>' + V.powers.map(function (x) {
      return plays(x, me) ? '<button type="button" class="kp-btn" data-camp="use" data-id="' + esc(x.k) + '" data-job="' + esc(x.job) + '"><b>' + esc(x.what) + "</b> " + esc(x.text) + "</button>" : '<div class="kp-btn kpt-look"><b>' + esc(x.what) + "</b> " + esc(x.text) + "<small>" + esc(x.name) + "'s to use</small></div>";
    }).join("") + "</div>" : "";
  }
  // under the map, when there are friends to vote with
  function roomsHtml(V, me) {
    if (!V.rooms) return "";
    var by = V.voters.filter(function (p) { return V.votes[p]; });
    return '<p class="kp-hint">You all choose the way: tap a carriage to vote for it. ' + (by.length ? "Voted: " + esc(listed(by.map(function (p) { return p === me ? "you" : NET.name(p); }))) + ". " : "") + (me === NET.HOST && by.length ? btn('data-camp="count"', "Count the votes now") : "") + "</p>";
  }
  function chooseHtml(V, me) { return '<p class="kp-hint">It costs more than the story. Whoever does it takes a Scar, a lost name: when they attack, they count as one Tier lower for Scale. They keep it after this campaign, until they clear it. In return the engine gives them 4 XP of their own.</p><div class="kpc-ways">' + V.heroes.filter(function (h) { return plays(h, me); }).map(function (h) { return '<button type="button" class="kp-btn" data-camp="named" data-id="' + esc(h.k) + '">' + esc(h.name) + " gives up their name</button>"; }).join("") + "</div>"; }
  function allHtml(a, me) {
    if (!a) return "";
    return "<p><b>" + esc(a.what) + ".</b> Everybody rolls.</p>" + (a.end ? "" : helpList(run() ? crewView().helps : [])) + '<div class="kpt-all">' + a.who.map(function (h) {
      return "<div><b>" + esc(h.name) + "</b>" + (h.end ? diceHtml(h) + "<span>" + ENDS[h.end] + (h.end === "cost" && h.dice.indexOf(6) >= 0 ? " (untrained, so a 6 counts as a 5)" : "") + "</span>" : "<span>" + h.n + (h.n === 1 ? " die" : " dice") + (h.raw ? ", untrained" : "") + "</span>" + (plays(h, me) ? btn('data-camp="mine" data-id="' + esc(h.k) + '" aria-label="Roll for ' + esc(h.name) + '"', "Roll") : "")) + "</div>";
    }).join("") + "</div>" + (a.end ? "" : '<p class="kp-hint">For each of you, a 6 is a success, a 5 is a cost, and 1 to 4 goes wrong. If more of you succeed than go wrong, it works. If more go wrong, it doesn\'t. If it\'s even, it works, and it costs you.</p>');
  }
  function giftsHtml(V, me) {
    var g = V.gift, left = V.heroes.filter(function (h) { return !g.by[h.k]; }); if (!g.of.length) return "";
    return "<h4>One each</h4><div class=\"kpar-relics kpt-gifts\">" + g.of.map(function (t) {
      var got = V.heroes.filter(function (h) { return g.by[h.k] === t.name; })[0];
      return '<div class="kpar-relic' + BAG.rarBox(t.q) + '"><b class="kpr-name">' + esc(t.name) + "</b>" + BAG.rarWord(t.q) + '<span class="kp-hint">' + esc(t.item.charAt(0).toUpperCase() + t.item.slice(1)) + ". " + esc(t.material) + ".</span>" +
        t.wakes.map(function (w) { return '<span class="kpar-prize">' + esc(w.name) + ": " + esc(w.text) + "</span>"; }).join("") + (got ? "<span><b>" + esc(got.name) + "</b> has this one.</span>" :
          '<div class="kp-row">' + left.filter(function (h) { return t.who.indexOf(h.k) >= 0; }).map(function (h) { return plays(h, me) ? btn('data-camp="gift" data-id="' + esc(t.name) + '" data-who="' + esc(h.k) + '" aria-label="' + esc(h.name + " takes " + t.name) + '"', esc(h.name) + " takes it") : ""; }).join("") + "</div>") + "</div>";
    }).join("") + "</div>";
  }
  function cameList(l) { return l && l.length ? "<h4>What came of it</h4><ul class=\"kpt-came\">" + l.map(function (t) { return "<li>" + lean(t) + "</li>"; }).join("") + "</ul>" : ""; }
  // the same for the host and for friends. me: whose page it is
  function crewHtml(V, me) { return (V.jobs ? jobsHtml(V, me) : "") + (V.each ? eachHtml(V, me) : "") + (V.ways ? votesHtml(V, me) : "") + (V.choose ? chooseHtml(V, me) : "") + (V.gift ? giftsHtml(V, me) : ""); }
  function crewNews(V) { return V.news.map(function (t) { return '<p class="kpt-news">' + lean(t) + "</p>"; }).join(""); }
  // what somebody in the crew does: the host on this page, or a friend. True if it was theirs to do
  function crewDo(from, m) {
    var r = run(), s = scene(), k = String(m.k || ""), c = check(); if (!r || !r.crew || !s) return false;
    var own = team().indexOf(k) >= 0 && (seatOf(k) === from || from === NET.HOST && m.op === "job");
    if (m.op === "way") { if (voting()) vote(from, +m.i); return true; }
    if (m.op === "room") { roomVote(from, String(m.k)); api.saveSetup(); return true; }
    if (!own) return false;
    if (m.op === "job" && s.jobs && has(r.jobs, m.job)) { r.job = jobs(); r.job[m.job] = k; }
    else if (m.op === "use") { if (jobs()[m.job] !== k || !usePower(m.job)) return false; }
    else if (m.op === "pick" && s.each && waysFor(s, k)[+m.i - 1] && !bot(k)) {
      r.each = r.each || {}; var g = r.each[s.id] = r.each[s.id] || {}; if (g[k]) return false;
      var w = waysFor(s, k)[+m.i - 1]; g[k] = +m.i; mark(w.set); if (s.secret && w.loot) BAG.prize(k, w.loot);
    }
    else if (m.op === "mine" && c && c.all) rollFor(c, k);
    else if (m.op === "roll" && c && !c.all && c.q.who === k) roll();
    else if (m.op === "gift" && s.gift) {
      var f = giftOf(r, s), nm = String(m.name); if (!f || f.by[k] || f.names.indexOf(nm) < 0 || Object.keys(f.by).some(function (x) { return f.by[x] === nm; }) || !BAG.takeTrophy(k, nm, team().length)) return false;
      f.by[k] = nm; GM.told("act", HEROES[k].name + " took " + nm + ".");
    }
    else if (m.op === "named" && s.choose) { r.named = { k: k, name: HEROES[k].name, t: newId() }; nameless(UI.setup, k); if (UI.setup.campOwn && !HEROES[k].net) nameless(UI.setup.campOwn, k); BAG.give([k], 4, "The engine's thanks"); next(); }
    else return false;
    api.saveSetup(); return true;
  }
  // the Scar that goes with giving up a name. o: where a party keeps what it carries
  function nameless(o, k) { o.scarred = isObj(o.scarred) ? o.scarred : {}; var l = Array.isArray(o.scarred[k]) ? o.scarred[k] : []; if (!l.some(function (e) { return e && e.id === "name"; })) o.scarred[k] = l.concat({ id: "name" }); }
  // on a friend's page: their own hero has it in their own fights too, once
  function scarHome(x) {
    if (!x || x.p !== NET.me || typeof x.k !== "string" || read("ksbd-play-named-v1")[x.t]) return;
    var done = {}, pre = "c:" + NET.me + "-", k = x.k.indexOf(pre) === 0 ? "c:" + x.k.slice(pre.length) : x.k, own = read("ksbd-play-v1"); done[x.t] = k; write("ksbd-play-named-v1", done);
    nameless(UI.setup, k); nameless(own, k); write("ksbd-play-v1", own);
  }
  // a friend's page of the story, from what lobby() sent
  function friendHtml(C) {
    scarHome(C.crew.scar);
    var V = C.crew, c = C.check, me = NET.me, mine = c && V.heroes.some(function (h) { return h.k === c.key && h.p === me; });
    return '<div class="kpc kpt">' + artHtml(V.art) + '<p class="kp-hint">' + esc(C.name) + " · " + crewLine(V) + (V.xp ? " · " + V.xp + " XP" : "") + '</p><h2 class="kpc-title">' + esc(C.title) + "</h2>" + crewNews(V) + '<div class="kpc-prose">' + told(C.text, true) + "</div>" +
      (C.map ? mapHtml(C.map, V.rooms && V.voters.indexOf(me) >= 0, V) + roomsHtml(V, me) + '<h3 class="kpd-name">' + esc(C.room) + '</h3><div class="kpc-prose">' + told(C.said, true) + "</div>" : "") +
      (V.all ? helpList(V.helps) + allHtml(V.all, me) + (c && c.end ? '<p role="status"><b>' + esc(c.end) + '.</b></p><div class="kpc-prose">' + told(c.text, true) + "</div>" : "") :
        c ? "<p><b>" + esc(c.what) + ".</b> " + esc(c.who) + (c.end ? " tried it.</p>" : " tries it with " + (+c.n || 1) + (+c.n === 1 ? " die." : " dice.") + "</p>" + helpList(V.helps) + (mine ? '<p><button type="button" class="kp-btn kp-main" data-camp="roll" data-id="' + esc(c.key) + '">Roll the dice</button></p>' : "")) +
          (c.end ? diceHtml({ dice: c.dice.map(Number) }) + '<p role="status"><b>' + esc(c.end) + '.</b></p><div class="kpc-prose">' + told(c.text, true) + "</div>" : "") : C.fight ? helpList(V.helps) : "") + powersHtml(V, me) +
      crewHtml(V, me) + cameList(V.came) + (C.find ? "<p><b>💰 " + esc(C.find) + ".</b></p>" : "") + bagHtml((C.bag || []).slice(0, 60), false, Array.isArray(C.ranks) ? C.ranks : []) + "</div>";
  }
  // ---- a story for one hero, with no game master
  function artHtml(a) { return a ? '<div class="kpt-art"><img src="' + esc(api.assets + "art/stories/" + a[0] + ".webp") + '" alt="" width="1200" height="525">' + (a[1] ? '<img class="kpt-who" src="' + esc(api.assets + "models/" + a[1] + ".webp") + '" alt="">' : "") + "</div>" : ""; }
  function giftOf(r, s) {
    var k = team()[0]; if (!s || !s.gift || !k) return null;
    r.gifts = r.gifts || {};
    if (r.crew) { // one for each of them, offered again if the crew changes before anybody has one
      var on = team(), old = r.gifts[s.id]; if (!old || !old.by || !Object.keys(old.by).length && old.who !== on.join()) old = r.gifts[s.id] = { names: BAG.offer(on, 0), by: {}, took: "", who: on.join() };
      // nobody is left with nothing that suits them because of what the others took
      on.forEach(function (x) {
        var free = old.names.filter(function (n) { return !Object.keys(old.by).some(function (y) { return old.by[y] === n; }); });
        if (old.by[x] || free.some(function (n) { var t = BAG.trophy(n, on); return t && t.who.indexOf(x) >= 0; })) return;
        var more = BAG.offer([x], 0).filter(function (n) { return old.names.indexOf(n) < 0; })[0]; if (more) { if (free.length >= on.length - Object.keys(old.by).length) old.names.splice(old.names.indexOf(free[0]), 1); old.names.push(more); }
      });
      return old;
    }
    var g = r.gifts[s.id]; if (!g || !g.took && (!g.names.length || g.who !== k)) { g = r.gifts[s.id] = { names: BAG.offer([k], 0), took: "", who: k }; }
    return g;
  }
  function giftHtml(r, s) {
    if (r.crew) return "";
    var g = giftOf(r, s), k = team()[0]; if (!g || !g.names.length) return "";
    if (g.took) return '<p class="kpd-find">You signed for <b>' + esc(g.took) + "</b>. It's in your bag.</p>";
    return "<h4>Sign for one of two parcels</h4><div class=\"kpar-relics kpt-gifts\">" + g.names.map(function (n) {
      var t = BAG.trophy(n, [k]), q = BAG.rarity({ k: "relic", of: n }); if (!t) return "";
      return '<div class="kpar-relic' + BAG.rarBox(q) + '"><b class="kpr-name">' + esc(t.name) + "</b>" + BAG.rarWord(q) + '<span class="kp-hint">' + esc(t.item.charAt(0).toUpperCase() + t.item.slice(1)) + ". " + esc(t.material) + ".</span>" +
        t.wakes.map(function (w) { return '<span class="kpar-prize">' + esc(w.name) + ": " + esc(w.text) + "</span>"; }).join("") + btn('data-camp="gift" data-id="' + esc(n) + '" aria-label="Sign for ' + esc(n) + '"', "Sign for it", "kp-main") + "</div>";
    }).join("") + "</div>";
  }
  function cameHtml(r) {
    var l = (r.marks || []).map(function (x) { return ((r.says || {})[x] || [])[1]; }).filter(Boolean);
    return l.length ? "<h4>What came of it</h4><ul class=\"kpt-came\">" + l.map(function (t) { return "<li>" + esc(t).replace(/\*([^*]+)\*/g, "<i>$1</i>") + "</li>"; }).join("") + "</ul>" : "";
  }
  function aloneHtml(r, s, d, lost) {
    var k = team()[0], w = k && (UI.setup.wounds || {})[k] || 0, V = crew() ? crewView() : null;
    return '<h3>2. The story</h3><div class="kpc kpt">' + artHtml(s ? s.art : (r.scenes[behind()] || {}).art) + '<p class="kp-hint">' + esc(r.name) + " · " + (V ? crewLine(V) : k ? esc(HEROES[k].name) + (w ? ", " + w + (w > 1 ? " Wounds" : " Wound") : ", unhurt") : "nobody picked yet") + (r.xp ? " · " + r.xp + " XP" : "") + "</p>" +
      '<h2 class="kpc-title' + (s && s.t === "chapter" ? " kpc-chapter" : "") + '">' + esc(s ? label(s) : "The end") + "</h2>" + (V ? crewNews(V) : newsHtml(r)) +
      (s ? '<div class="kpc-prose">' + paras(s.text) + "</div>" + (d ? dungeonHtml(d) : V && s.t === "story" ? crewHtml(V, NET.HOST) : s.ways && s.ways.length ? waysHtml(s) : s.t === "check" ? checkHtml(s) : s.t === "fight" ? fightHtml(s) : s.t === "rest" ? restHtml(s) : s.t === "grow" ? growHtml(s) : "") + giftHtml(r, s) : "<p>" + esc(V ? tally(r) : tally(r).replace("earned by each hero", "earned")) + "</p>" + cameHtml(r) + "<p>Play it again and choose differently, and it goes differently.</p>") +
      bagHtml(r.bag, true) + '<div class="kp-row kpc-nav">' + (battle() && lost ? btn('data-camp="' + (d ? "round" : "next") + '"', d ? "Find a way round" : "Take the loss and go on") : "") + btn('data-camp="list"', "Leave the story for now") + "</div></div>";
  }
  function setupHtml() {
    if (ARENA.run()) return ARENA.setupHtml();
    var r = run(), s = scene(), end = !s, d = dun(), lost = r.snap && r.snap.lost;
    if (r.side) return sideHtml(r);
    if (r.solo) return aloneHtml(r, s, d, lost);
    var gm = gmView(), at = esc(r.name || "Your campaign") + " · " + place(r) + (r.xp ? " · " + r.xp + " XP" : ""), body =
      (r.i === 0 && r.about ? '<div class="kpc-prose">' + paras(r.about) + "</div>" : "") +
      '<h2 class="kpc-title' + (s && s.t === "chapter" ? " kpc-chapter" : "") + '">' + esc(end ? "The end" : label(s)) + "</h2>" + callHtml() +
      (end ? "<p>That was the last scene. " + esc(tally(r)) + "</p>" : '<div class="kpc-prose">' + paras(s.text) + "</div>" + (d ? dungeonHtml(d) : besideHtml(s.gm, cardsHtml(cards())) + handsHtml(handouts())) +
        (s.ways && s.ways.length ? waysHtml(s) : s.t === "check" ? checkHtml(s) : s.t === "fight" ? fightHtml(s) : s.t === "rest" ? restHtml(s) : s.t === "grow" ? growHtml(s) : s.t === "chapter" ? '<p class="kp-hint">A new session: a hero who took a Scar can take one again.</p>' : "")) + bagHtml(r.bag, true) +
      '<div class="kp-row kpc-nav">' + (battle() && lost ? btn('data-camp="next"', d ? "Fall back" : "Go on anyway") : "") + (d && !clear(d, d.q) && !lost ? btn('data-camp="pass"', d.q.has === "fight" ? "Skip the fight here" : "Skip the check here") : "") +
      (behind() >= 0 ? btn('data-camp="back"', "‹ Previous scene") : "") + (s && s.t !== "story" && !(r.snap && r.snap.lost) ? btn('data-camp="skip"', d ? "Skip this dungeon" : "Skip this scene") : "") + btn('data-camp="list"', "Leave the campaign") + "</div>";
    if (gm) return '<h3>2. The story</h3><div class="kpc kpc-wide">' + GM.screenHtml({ place: at, scene: body, jump: jumpHtml(r) }) + "</div>";
    return '<h3>2. The story</h3><div class="kpc"><p class="kp-hint">' + at + " " + BAG.awardBtn() + " " + btn('data-gm="view-on"', "Game master's screen") + "</p>" + body + callForm() + brawlForm() + jumpHtml(r) + "</div>";
  }
  function goHtml() {
    if (ARENA.run()) return ARENA.goHtml();
    var s = scene(), r = run(), d = dun();
    if (r.solo && s && !team().length) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="hero">' + (r.crew ? "Pick your crew" : "Pick your hero") + "</button>";
    if (r.crew && s && team().length < 2) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="hero">Pick at least two heroes</button>';
    if (battle()) return '<button type="button" class="kp-btn kp-main" data-cmd="start"' + (canFight() ? "" : " disabled") + ">" + (r.snap && r.snap.lost ? "Try again" : "Start the fight") + "</button>";
    if (s && s.each && !eachDone()) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="next">One at a time</button>';
    if (s && s.choose) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="next">Choose one of you</button>';
    if (s && s.ways && s.ways.length && !s.each) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="next">Choose what to do</button>';
    if (check() && !check().q.end) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="roll">' + (check().all ? check().q.all ? "Roll for the rest of you" : "Roll for everybody" : "Roll the dice") + "</button>";
    if (d && exits(d) && !d.q.out) return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="next">' + (r.crew ? "Pick a room" : "Pick a room on the map") + "</button>";
    return '<button type="button" class="kp-btn kp-main" data-campgo data-camp="' + (s ? "next" : "finish") + '">' + (!s ? "Finish" : d ? "Leave the dungeon" : s.t === "rest" ? "Rest" : s.t === "chapter" ? "Begin" : "Go on") + "</button>";
  }
  // the buttons after a fight
  function overHtml(how, small) {
    if (ARENA.run()) return ARENA.overHtml(how, small);
    var c = "kp-btn kp-main" + (small ? " kp-sm" : "");
    return how === "win" ? '<button type="button" class="' + c + '" data-cmd="setup">Go on</button>'
      : '<button type="button" class="' + c + '" data-cmd="again">Try again</button>' + (small ? "" : run().solo ? ' <button type="button" class="kp-btn" data-camp="' + (dun() ? 'round">Find a way round' : 'next">Take the loss and go on') + "</button>" : ' <button type="button" class="kp-btn" data-camp="next">' + (dun() && !run().side ? "Fall back" : "Go on anyway") + '</button> <button type="button" class="kp-btn" data-cmd="setup">Change the party</button>');
  }
  // what the friends in the room see between fights
  function lobby() {
    var r = run(), s = scene(); if (!r) return null;
    if (r.arena) return ARENA.lobby();
    var top = s;
    if (r.side) return { ways: [], check: null, map: null, room: "", said: "", bag: (r.bag || []).map(BAG.fullName), ranks: (r.bag || []).map(BAG.rankIn), find: "", name: r.name || "A campaign", at: place(r), title: "A fight breaks out", text: "", fight: true, tier: false };
    var c = check(), q = c && c.q.end ? c.q : null, d = dun(), how = d && d.m.res[d.q.id];
    if (c) s = c.s;
    return { crew: r.crew ? crewView() : null, ways: s && s.ways ? s.ways.map(function (w, i) { return w.text || "Way " + (i + 1); }) : [],
      check: c ? { key: c.q.who, what: s.act + " with " + c.attr, who: HEROES[c.q.who] ? HEROES[c.q.who].name : "", n: c.n, dice: q ? q.dice || [] : [], end: q ? endWords(q) : "", text: q ? words(s[q.end].text) : "" } : null,
      map: d ? mapOf(d) : null, room: d ? label(d.q) : "", said: d ? words(d.q.text + (how && d.q[how] ? "\n" + d.q[how].text : "")) : "", bag: (r.bag || []).map(BAG.fullName), ranks: (r.bag || []).map(BAG.rankIn),
      find: d && hoard(d.q) && clear(d, d.q) ? (d.m.took.indexOf(d.q.id) >= 0 ? "Taken: " : "Treasure: ") + [foundWords(d.q), d.q.xp ? d.q.xp + " XP" : "", d.q.heal ? "clears Wounds" : ""].filter(Boolean).join(", ") : "",
      name: r.name || "A campaign", at: place(r), title: top ? label(top) : "The end", text: (r.i === 0 && r.about && !r.crew ? r.about + "\n" : "") + (top ? words(top.text) : tally(r)), fight: !!battle(), tier: !!top && top.t === "grow" && top.tier };
  }

  // ------------------------------------------------------------ the builder
  function open(id) { GM.flush(); leave(); GM.reset(); MAP.reset(); if (!id) PICS.sweep((localStorage.getItem(KEY) || "") + (localStorage.getItem(RUNS) || "") + JSON.stringify(UI.setup)); ED = id ? { c: sync(byId(id)), open: "" } : null; del = null; said = ""; UI.screen = "campaigns"; api.render(); if (!api.APP) root.scrollIntoView({ block: "start" }); }
  function listHtml() {
    var cs = all(), rs = read(RUNS), ids = cs.map(function (c) { return c.id; });
    // a friend's campaign, taken over from them: only the run is here
    Object.keys(rs).forEach(function (id) { if (ID.test(id) && ids.indexOf(id) < 0 && !story(id)) { var r = runOf(id); if (r && !r.arena) { r.lent = true; cs.push(r); } } });
    var ready = "<h4>Ready to play</h4>" + stories().map(function (c) {
      var r = runOf(c.id), a = 'data-id="' + c.id + '" ';
      return '<div class="kpc-card kpt-card">' + artHtml(c.art) + "<div><b>" + esc(c.name) + '</b>' + (c.hero ? ' <span class="kp-pill">' + esc(c.hero) + "</span>" : "") + "<p>" + esc(c.about) + '</p><p class="kp-hint">' + (c.hero ? "No extra XP needed, and you earn " + (c.xp || c.scenes.reduce(function (n, s) { return n + (s.xp || 0) + (s.rooms || []).reduce(function (m, q) { return m + q.xp; }, 0); }, 0)) + (c.crew ? " each along the way. Heroes of a higher Tier meet tougher foes. " : " along the way. A hero of a higher Tier meets tougher foes. ") : "") + (c.mins ? "About " + (c.mins === 60 ? "an hour" : c.mins % 60 ? c.mins + " minutes" : c.mins / 60 + " hours") + ". " : "") + "" + (c.crew ? "No game master: the computer plays the foes. Share one screen, open a room for your friends, or let the computer play some of the crew." : "One hero, no game master: the computer plays the foes.") + " It saves as you go." + (r ? " You're at: " + esc(r.scenes[r.i] ? label(r.scenes[r.i]) : "The end") + "." : "") + "</p>" +
        '<div class="kp-row">' + btn(a + 'data-camp="play"', r ? "Continue" : "Play", "kp-main") + (r ? btn(a + 'data-camp="restart"', del === "r" + c.id ? "Start over? Progress is lost" : "Start over", del === "r" + c.id ? "kpf-sure" : "") : "") + btn(a + 'data-camp="copy"', "Make a copy to change") + "</div></div></div>";
    }).join("");
    // somebody with campaigns of their own sees those first
    return (cs.length ? "" : ready) + "<h4>Your campaigns</h4><p>A campaign is a story in scenes: fights, rests and whatever happens between them, played in order. The party keeps its Wounds, Halo, Scars and Debt from one fight to the next, apart from the fights you play on their own.</p>" +
      '<p><button type="button" class="kp-btn kp-main" data-camp="new">New campaign</button> <label class="kp-btn kpc-pick">Open a campaign file<input type="file" data-campfile></label></p>' + (note ? '<p role="status"><b>' + esc(note) + "</b></p>" : "") +
      (cs.length ? cs.map(function (c) {
        var r = c.lent ? c : runOf(c.id), n = c.scenes.length, fights = c.scenes.reduce(function (n, s) { return n + (s.t === "fight" ? 1 : (s.rooms || []).filter(function (q) { return q.has === "fight"; }).length); }, 0), a = 'data-id="' + c.id + '" ';
        return '<div class="kpc-card"><b>' + esc(c.name || "Unnamed campaign") + '</b><p class="kp-hint">' + n + (n === 1 ? " scene, " : " scenes, ") + fights + (fights === 1 ? " fight" : " fights") + (r ? ". " + place(r) + (r.scenes[r.i] ? ": " + esc(label(r.scenes[r.i])) : "") : "") + "." + (c.lent ? " Taken over from a friend." : "") + "</p>" +
          '<div class="kp-row">' + btn(a + 'data-camp="play"' + (n ? "" : " disabled"), r ? "Continue" : "Play", "kp-main") + (c.lent ? "" : btn(a + 'data-camp="edit"', "Edit")) +
          (r && !c.lent ? btn(a + 'data-camp="restart"', del === "r" + c.id ? "Start over? Progress is lost" : "Start over", del === "r" + c.id ? "kpf-sure" : "") : "") +
          btn(a + 'data-camp="del"', del === c.id ? "Delete it for good?" : "Delete", del === c.id ? "kpf-sure" : "") + (c.lent ? "" : btn(a + 'data-camp="file"' + (n ? "" : " disabled"), "Share as a file")) + "</div></div>";
      }).join("") : '<p class="kp-hint">None yet.</p>') + (cs.length ? ready : "");
  }
  function opt(v, text, on) { return '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(text) + "</option>"; }
  // a menu of the scenes, to say where one leads
  function toHtml(k, v, first) {
    return '<select data-kpc="' + k + '">' + opt("", first || "The next scene", !v) + ED.c.scenes.map(function (x, i) { return x.id === ED.open ? "" : opt(x.id, i + 1 + ". " + label(x), v === x.id); }).join("") + opt("end", "The end of the campaign", v === "end") + "</select>";
  }
  function checkFields(s) { return '<label>The action <select data-kpc="act">' + Object.keys(ACTS).map(function (a) { return opt(a, a, s.act === a); }).join("") + '</select></label><label>The Attribute <select data-kpc="attr">' + opt("", "The usual one: " + ACTS[s.act], !s.attr) + ATTRS.map(function (a) { return opt(a, a, s.attr === a); }).join("") + "</select></label>"; }
  function endFields(s, leads) {
    return Object.keys(ENDS).map(function (k) { return '<fieldset class="kpc-way"><legend>' + ENDS[k] + (k === "ok" ? " (a 6)" : k === "cost" ? " (a 5)" : " (1 to 4)") + '</legend><label>What happens <textarea rows="2" maxlength="' + MAXTEXT + '" data-kpc="end" data-n="' + k + '">' + esc(s[k].text) + "</textarea></label>" + (leads ? "<label>Leads to " + toHtml("endto", s[k].to).replace("<select", '<select data-n="' + k + '"') + "</label>" : "") + "</fieldset>"; }).join("");
  }
  function fightFields(s) {
    var mine = FIGHTS.saved().filter(function (x) { return x.foes.length; }), id = s.src === "own" ? s.fb.id : "", gone = s.src === "own" && !mine.some(function (x) { return x.id === id; });
    return '<label>The fight <select data-kpc="fight">' + (gone ? opt("keep", FIGHTS.title(s.fb) + " (not in your fights)", true) : "") +
      (mine.length ? '<optgroup label="Your fights">' + mine.map(function (x) { return opt(x.id, x.name, x.id === id); }).join("") + "</optgroup>" : "") +
      '<optgroup label="From the compendium">' + api.ENCOUNTERS.map(function (e) { return opt(e.id, e.name + " (" + e.level + ")", s.src === "set" && s.enc === e.id); }).join("") + "</optgroup></select></label>" +
      (s.src === "set" ? '<label>Its Tier <select data-kpc="tier">' + [0, 1, 2, 3, 4, 5].map(function (t) { return opt(t, t ? "Tier " + ROMAN[t] : "The party's", s.tier === t); }).join("") + "</select></label>" : '<p class="kp-hint">' + esc(FIGHTS.names(s.fb.foes)) + ". Foes you built fight as printed, whatever the party's size.</p>") +
      (gone ? "<p>" + btn('data-camp="adopt"', "Add it to your fights") + ' <span class="kp-hint">Then you can change it there, with its map and enemies.</span></p>' : "") +
      "<p>" + btn('data-camp="build"', "Build a fight") + ' <span class="kp-hint">Save it there, and it\'s in this list.</span></p>';
  }
  function tick(k, on, text) { return '<label class="kp-chk"><input type="checkbox" data-kpc="' + k + '"' + (on ? " checked" : "") + "> " + text + "</label>"; }
  function cardFields(s, where) {
    return "<h4>Handouts and secrets</h4>" + (s.cards.length ? "" : '<p class="kp-hint">A letter, a rumour, what the statue really is. Nobody sees one until you show it, which you can do in a fight too.</p>') +
      s.cards.map(function (c, i) { return '<fieldset class="kpc-way"><legend>Handout ' + (i + 1) + '</legend><label>Title <input type="text" maxlength="80" data-kpc="cardt" data-n="' + i + '" value="' + esc(c.title) + '"></label><label>Text <textarea rows="3" maxlength="' + MAXTEXT + '" data-kpc="cardx" data-n="' + i + '">' + esc(c.text) + "</textarea></label>" + GM.picField(c.pic, 'data-kpc="cardpic" data-n="' + i + '"', 'data-camp="cardnopic" data-id="' + where + ":" + i + '"', c.title) + btn('data-camp="cardcut" data-id="' + where + ":" + i + '"', "Remove this handout") + "</fieldset>"; }).join("") +
      (s.cards.length < MAXCARDS ? "<p>" + btn('data-camp="cardadd" data-id="' + where + '"', "Add a handout") + "</p>" : "");
  }
  function openRoom(s) { return s.rooms.filter(function (q) { return q.id === ED.room; })[0] || s.rooms[0]; }
  function marksOf(s, q) { return (q === s.rooms[0] ? "▶" : "") + (q.has === "fight" ? "⚔" : q.has === "check" ? "?" : "") + (hoard(q) ? "💰" : "") + (q.out ? "⇲" : ""); }
  function gridHtml(s) {
    var q = openRoom(s), cells = "", full = s.rooms.length >= MAXROOMS;
    for (var y = 0; y < GH; y++) for (var x = 0; x < GW; x++) {
      var c = at(s.rooms, x, y), area = ' style="grid-area:' + (y + 1) + "/" + (x + 1) + '"', b = c && beside(s.rooms, c), open = function (dir) { return b.some(function (z) { return z.dir === dir && z.open; }); };
      if (c) cells += '<button type="button" class="kpd-r kpd-' + (c === q ? "here" : "seen") + (c.secret ? " kpd-hid" : "") + (open("East") ? " kpd-e" : "") + (open("South") ? " kpd-s" : "") + '" data-camp="ropen" data-id="' + c.id + '" aria-pressed="' + (c === q) + '"' + area + "><span>" + esc(label(c)) + "</span><i>" + marksOf(s, c) + "</i></button>";
      else if (!full && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (n) { return at(s.rooms, x + n[0], y + n[1]); })) cells += '<button type="button" class="kpd-r kpd-add" data-camp="radd" data-id="' + x + "," + y + '" aria-label="Add a room in column ' + (x + 1) + ", row " + (y + 1) + '"' + area + ">+</button>";
    }
    return '<h4>The rooms</h4><p class="kp-hint">Tap + to add a room and tap a room to change it. The party starts at ▶ and sees only the rooms it has been in and the ways on from them. ⚔ is a fight, ? a check, 💰 treasure, ⇲ a way out.</p><div class="kpd kpd-edit">' + cells + "</div>" + (s.rooms.some(function (z) { return z.out; }) ? "" : '<p class="kp-hint">No room is a way out yet, so the party can leave from anywhere.</p>') +
      '<div class="kpd-body" data-kpr="' + q.id + '"><h4 data-kprname>' + esc(label(q)) + '</h4><label>Room\'s name <input type="text" maxlength="40" data-kpc="title" placeholder="Room ' + q.id.slice(1) + '" value="' + esc(q.title) + '"></label><label>What they see <textarea rows="3" maxlength="' + MAXTEXT + '" data-kpc="text">' + esc(q.text) + "</textarea></label>" +
      '<label>What\'s in the way <select data-kpc="has">' + opt("", "Nothing", !q.has) + opt("fight", "A fight", q.has === "fight") + opt("check", "A skill check", q.has === "check") + "</select></label>" + (q.has === "fight" ? fightFields(q) : q.has === "check" ? checkFields(q) + endFields(q) : "") +
      '<label>Treasure <input type="text" maxlength="200" data-kpc="find" placeholder="A relic, a key, a purse of coin" value="' + esc(q.find) + '"></label>' +
      '<p class="kp-hint">Or pick things the heroes can use, wear or wield:</p>' + q.loot.map(function (x, i) { return '<div class="kp-row kpb-loot"><span>' + BAG.tint(x) + "</span>" + btn('data-camp="lootcut" data-id="' + i + '" aria-label="Take out ' + esc(BAG.fullName(x)) + '"', "✕") + "</div>"; }).join("") +
      (q.loot.length < MAXLOOT ? '<select data-kpc="loot" aria-label="Add an item">' + opt("", "Add an item…", true) + BAG.itemMenu("", true) + "</select>" : "") + '<div class="kpo-grid"><label>XP for each hero <input type="number" inputmode="numeric" min="0" max="99" data-kpc="xp" value="' + q.xp + '"></label><label>Wounds it clears <input type="number" inputmode="numeric" min="0" max="4" data-kpc="heal" value="' + q.heal + '"></label></div>' +
      beside(s.rooms, q).map(function (b) { return '<label class="kp-chk"><input type="checkbox" data-kpc="door" data-n="' + b.dir + '"' + (b.open ? " checked" : "") + "> A way " + b.dir.toLowerCase() + ", to " + esc(label(b.q)) + "</label>"; }).join("") +
      (q === s.rooms[0] ? "" : tick("secret", q.secret, "Hidden: only you see it until you show it")) + tick("out", q.out, "A way out of the dungeon") + (q.out ? "<label>It leads to " + toHtml("to", q.to) + "</label>" : "") +
      '<label>Notes on this room, which players don\'t see <textarea rows="2" maxlength="' + MAXTEXT + '" data-kpc="gm">' + esc(q.gm) + "</textarea></label>" + cardFields(q, "room") +
      (q === s.rooms[0] ? '<p class="kp-hint">The party starts here.</p>' : '<div class="kp-row">' + btn('data-camp="rfirst" data-id="' + q.id + '"', "Start here") + btn('data-camp="rcut" data-id="' + q.id + '"', del === q.id ? "Delete it?" : "Delete this room", del === q.id ? "kpf-sure" : "") + "</div>") + "</div>";
  }
  function bodyHtml(s) {
    var f = "", more = "";
    if (s.t === "story") more = "<h4>Choices</h4>" + (s.ways.length ? "" : '<p class="kp-hint">Give the players a choice, and each one can lead to a different scene.</p>') +
      s.ways.map(function (w, i) { return '<fieldset class="kpc-way"><legend>Choice ' + (i + 1) + '</legend><label>What they do <input type="text" maxlength="120" data-kpc="way" data-n="' + i + '" value="' + esc(w.text) + '"></label><label>Leads to ' + toHtml("wayto", w.to).replace("<select", '<select data-n="' + i + '"') + "</label>" + btn('data-camp="wayx" data-id="' + i + '"', "Remove") + "</fieldset>"; }).join("") +
      (s.ways.length < MAXWAYS ? "<p>" + btn('data-camp="wayadd" data-id="' + s.id + '"', "Add a choice") + "</p>" : "");
    if (s.t === "check") { f = checkFields(s); more = endFields(s, true); }
    if (s.t === "fight") { f = fightFields(s); more = "<label>If they lose and go on, it leads to " + toHtml("lose", s.lose, "The same place") + "</label>"; }
    if (s.t === "dungeon") more = gridHtml(s);
    if (s.t === "rest") f = '<label>Which rest <select data-kpc="down">' + opt("", "Long rest: clears one Wound each, and Halo", !s.down) + opt("1", "Downtime: clears all Wounds, and Halo", s.down) + "</select></label>";
    if (s.t === "chapter") f = '<p class="kp-hint">A title card that starts a new session, so everyone can take a Scar again.</p>';
    if (s.t === "grow") f = '<label class="kp-chk"><input type="checkbox" data-kpc="climb"' + (s.tier ? " checked" : "") + '> Everyone climbs a Tier</label><label>XP for each hero <input type="number" inputmode="numeric" min="0" max="99" data-kpc="xp" value="' + s.xp + '"></label><p class="kp-hint">Quick-start heroes climb by themselves, as far as Tier III. Players raise their own characters in the character creator.</p>';
    return '<div class="kpc-body"><label>Title <input type="text" maxlength="80" data-kpc="title" placeholder="' + esc(label(Object.assign({}, s, { title: "" }))) + '" value="' + esc(s.title) + '"></label>' + f +
      "<label>" + (s.t === "fight" ? "What happens before it" : "Text") + ' <textarea rows="5" maxlength="' + MAXTEXT + '" data-kpc="text">' + esc(s.text) + "</textarea></label>" + (SPEECH ? '<p class="kp-hint">To give somebody a speech bubble, put what they say on its own line, like this: The guard: "The gate is shut."</p>' : "") + more +
      (s.t === "check" || s.t === "story" && s.ways.length ? "" : "<label>" + (s.t === "fight" ? "If they win, it leads to " : s.t === "dungeon" ? "If they leave some other way, or skip it, it leads to " : "Then it leads to ") + toHtml("to", s.to) + "</label>") +
      '<label>Game master\'s notes, which players don\'t see <textarea rows="3" maxlength="' + MAXTEXT + '" data-kpc="gm">' + esc(s.gm) + "</textarea></label>" + cardFields(s, "scene") + "</div>";
  }
  // one scene in the list, or beside the story map: its name, its buttons and its fields when it's open
  function itemHtml(c, s, i, tag) {
    var on = ED.open === s.id, a = 'data-id="' + s.id + '" ', nm = esc(label(s)), n = c.scenes.length;
    return "<" + tag + ' class="kpc-sc' + (on ? " kp-on" : "") + '"><div class="kpc-head"><button type="button" class="kpc-tog" ' + a + 'data-camp="open" aria-expanded="' + on + '"><i>' + (i + 1) + "</i><span><small>" + KINDS[s.t] + "</small><b>" + nm + "</b></span></button>" +
      btn(a + 'data-camp="up" aria-label="Move ' + nm + ' up"' + (i ? "" : " disabled"), "↑") + btn(a + 'data-camp="down" aria-label="Move ' + nm + ' down"' + (i < n - 1 ? "" : " disabled"), "↓") +
      btn(a + 'data-camp="cut" aria-label="Delete ' + nm + '"', del === s.id ? "Delete?" : "✕", del === s.id ? "kpf-sure" : "") + "</div>" + (on ? bodyHtml(s) : "") + "</" + tag + ">";
  }
  function roomy() { return !!api.APP && window.innerWidth >= 960; } // for the story map
  function view() { var v = ED.view || (roomy() ? "map" : "list"); return v === "map" && !roomy() ? "list" : v; }
  function editHtml() {
    var c = ED.c, n = c.scenes.length, v = view(), i = c.scenes.map(function (s) { return s.id; }).indexOf(ED.open), rn = runOf(c.id), here = rn && rn.scenes[rn.i];
    var addRow = n < MAXSCENES ? '<div class="kp-row kpc-add"><span>' + (ED.open ? "Add after the open scene" : "Add a scene") + "</span>" + Object.keys(KINDS).map(function (t) { return btn('data-camp="add" data-id="' + t + '"', KINDS[t]); }).join("") + "</div>" : '<p class="kp-hint">' + MAXSCENES + " scenes is the most a campaign takes.</p>";
    return '<div class="kp-row">' + btn('data-camp="list"', "‹ All campaigns") + btn('data-camp="play" data-id="' + c.id + '"' + (n ? "" : " disabled"), rn ? "Continue it" : "Play it", "kp-main") + btn('data-camp="file" data-id="' + c.id + '"' + (n ? "" : " disabled"), "Share as a file") + '<span class="kp-hint" role="status" data-kpcsaid>' + esc(said) + "</span></div>" +
      '<div class="' + (roomy() ? "kpc-names" : "") + '"><label>Name <input type="text" maxlength="60" data-kpc="name" placeholder="Name your campaign" value="' + esc(c.name) + '"></label>' +
      '<label>What it\'s about, shown before the first scene <textarea rows="' + (roomy() ? 2 : 3) + '" maxlength="' + MAXTEXT + '" data-kpc="about">' + esc(c.about) + "</textarea></label></div>" +
      '<div class="kpc-views" role="group" aria-label="Show">' + (roomy() ? [["map", "Story map"]] : []).concat([["list", roomy() ? "List of scenes" : "Scenes"], ["binder", "Binder" + ((c.pages || []).length ? " (" + c.pages.length + ")" : "")]]).map(function (x) { return '<button type="button" data-camp="view" data-id="' + x[0] + '" aria-pressed="' + (x[0] === v) + '"' + (x[0] === v ? ' class="kp-on"' : "") + ">" + x[1] + "</button>"; }).join("") + "</div>" +
      (v === "binder" ? GM.binderHtml() : v === "map" ? addRow.replace("</div>", btn('data-camp="tidy"', "Tidy the map") + "</div>") + MAP.html(c, ED.open, i >= 0 ? itemHtml(c, c.scenes[i], i, "div") : "", here ? here.id : "") :
        (n ? '<ol class="kpc-list">' + c.scenes.map(function (s, k) { return itemHtml(c, s, k, "li"); }).join("") + "</ol>" : "") + addRow);
  }
  function draw() {
    var sc = root.querySelector(".kpa-scroll"), top = sc && root.querySelector(".kpc-page") ? sc.scrollTop : 0; MAP.keep(root);
    var body = '<div class="kpc kpc-page">' + (ED ? editHtml() : listHtml()) + "</div>";
    root.innerHTML = '<div class="kp' + (api.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(api.APP_HOME) + '">‹ KSBD</a><b>' + (ED ? "Edit a campaign" : "Campaigns") + '</b></header><div class="kpa-scroll">' + body + "</div>" : '"><h3>' + (ED ? "Edit a campaign" : "Campaigns") + "</h3>" + (ED ? "" : btn('data-camp="out"', "‹ Back to single fights")) + body) + "</div>";
    sc = root.querySelector(".kpa-scroll"); if (sc) sc.scrollTop = top;
    MAP.put(root);
  }
  function again(what, id) { draw(); var b = root.querySelector('[data-camp="' + what + '"][data-id="' + id + '"]'); if (b && b.disabled) b = root.querySelector('[data-camp="open"][data-id="' + id + '"]'); if (b) b.focus({ preventScroll: true }); }
  function toSetup(tab) { UI.screen = "setup"; UI.modal = null; if (api.tab) api.tab(tab); api.render(); }

  // ---- a campaign as a file
  function toFile(id) {
    var c = byId(id); if (!c) return;
    // session notes are about this table, so another game master doesn't get them
    if (c.pages) c.pages = GM.cleanPages(c.pages.filter(function (p) { return p.k !== "note"; }), c.scenes);
    var ids = PICS.named(c); if (!ids.length) { sendFile(c); return; }
    PICS.many(ids).then(function (pics) { sendFile(c, pics); });
  }
  function sendFile(c, pics) {
    var name = (c.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "campaign") + ".ksbd.json", text = JSON.stringify(Object.assign({ ksbdCampaign: 1, campaign: sync(c) }, pics ? { pics: pics } : {})), f = null;
    function tell(t) { said = note = t; if (UI.screen === "campaigns") draw(); }
    try { f = new File([text], name, { type: "application/json" }); } catch (e) { /* old browser */ }
    // a home-screen app can't always download, so phones get the share sheet
    if (f && window.matchMedia && matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).then(function () { tell("Shared " + name + "."); }, function (e) { tell(e && e.name === "AbortError" ? "Not shared: the share sheet was closed." : "This browser won't share the file."); });
      return;
    }
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    tell("Look for " + name + " in your downloads.");
  }
  // always a new campaign: one opened twice doesn't write over what was changed or played
  function fromFile(text) {
    var o = null, c; try { o = JSON.parse(text); } catch (e) { /* not a campaign */ }
    if (!isObj(o) || !isObj(o.campaign) || !Array.isArray(o.campaign.scenes)) return o && o.ksbdBackup ? "That's a backup. Load it on the backup page instead." : "That isn't a campaign file.";
    if (o.ksbdCampaign !== 1) return "That file is from a newer version of the app. Reload the page and try again.";
    c = clean(Object.assign({}, o.campaign, { id: "" }));
    if (!c.scenes.length) return "That campaign has no scenes.";
    if (all().some(function (x) { return x.name === c.name; })) c.name = line(c.name || "Unnamed campaign", 52) + " (copy)";
    store(c);
    if (isObj(o.pics)) PICS.putMany(o.pics).catch(function () { note = "Added " + (c.name || "the campaign") + ", but this browser couldn't keep its pictures."; if (UI.screen === "campaigns" && !ED) draw(); });
    return byId(c.id) ? "Added " + (c.name || "the campaign") + "." : said;
  }
  root.addEventListener("change", function (ev) {
    var el = ev.target, f = el.dataset && el.dataset.campfile !== undefined && el.files[0]; if (!f) return;
    function done(t) { note = t; if (UI.screen === "campaigns" && !ED) draw(); }
    if (f.size > MAXFILE) { done("That file is too big to be a campaign."); return; }
    var rd = new FileReader(); rd.onload = function () { done(fromFile(String(rd.result))); }; rd.onerror = function () { done("That file couldn't be read."); }; rd.readAsText(f);
  });

  function click(what, id, more) {
    if (what === "hands" || what === "handx") { UI.hand = what === "hands" ? "all" : null; api.render(); return; }
    if (what === "show" || what === "hide") { if (NET.guest) NET.show(id, what === "show"); else { show(id, what === "show"); api.render(); } return; }
    if (/^call-/.test(what)) {
      if (what === "call-shut") { var cv = callView(); UI.callShut = cv ? callKey(cv) : ""; api.render(); return; }
      var cm = { op: what.slice(5), n: +id };
      if (cm.op === "ask") { ["who", "act", "attr"].forEach(function (k) { cm[k] = root.querySelector('[data-gmform="' + k + '"]').value; }); UI.kept.call = false; UI.tools = false; }
      if (cm.op === "table") cm.end = more.end;
      if (NET.guest) NET.call(cm); else callOp(cm, true, true);
      api.render(); return;
    }
    if (what === "file") { toFile(id); return; }
    note = "";
    var sure = del, c = ED && ED.c, i = c ? c.scenes.map(function (s) { return s.id; }).indexOf(id) : -1, r = run();
    del = null;
    if (what === "list") { open(); return; }
    if (what === "out") { ED = null; toSetup("party"); return; }
    if (what === "edit") { open(id); return; }
    if (what === "copy") { var mine = clean(Object.assign({}, byId(id), { id: "" })); mine.name = line(mine.name, 50) + " (my copy)"; store(mine); open(mine.id); return; }
    if (what === "play" && NET.host && (byId(id) || {}).solo && !byId(id).crew) { note = "This one is for somebody on their own. Close the room you have open with your friends, then start it."; draw(); return; }
    if (what === "play") { var how = enter(id); ED = null; if (how) toSetup(how === "new" ? "party" : "fight"); else draw(); return; }
    if (what === "new") { c = clean({ name: "", scenes: [{ t: "story" }] }); store(c); open(c.id); ED.open = c.scenes[0].id; draw(); return; }
    if (what === "restart") { if (sure !== "r" + id) del = "r" + id; else { forget(id); drop(RUNS, id); } again(what, id); return; }
    if (what === "del") { if (sure !== id) del = id; else { forget(id); drop(RUNS, id); drop(KEY, id); } again(what, id); return; }
    // in the editor
    if (c) {
      if (what === "view") { GM.flush(); ED.view = id; again(what, id); return; }
      if (what === "tidy") { MAP.tidy(c); store(c); draw(); return; }
      if (what === "build") { UI.setup.enc = "fb"; ED = null; api.saveSetup(); toSetup("fight"); return; }
      if (what === "open") { ED.open = ED.open === id ? "" : id; again(what, id); return; }
      if (what === "add") {
        var s = cleanScene({ t: id }), k = c.scenes.map(function (x) { return x.id; }).indexOf(ED.open);
        c.scenes.splice(k < 0 ? c.scenes.length : k + 1, 0, s); ED.open = s.id; store(c); again("open", s.id); MAP.show(root, s.id);
        var li = root.querySelector(".kpc-sc.kp-on"); if (li) li.scrollIntoView({ block: "nearest" });
        return;
      }
      var sc = c.scenes.filter(function (x) { return x.id === ED.open; })[0];
      if (/^r(open|add|cut|first)$/.test(what) && sc && sc.rooms) {
        var rm = sc.rooms.filter(function (q) { return q.id === id; })[0], xy = String(id).split(",");
        if (what === "rcut" && sure !== id) { del = id; again(what, id); return; }
        if (what === "radd") { sc.rooms = cleanRooms(sc.rooms.concat({ x: +xy[0], y: +xy[1] })); id = sc.rooms[sc.rooms.length - 1].id; }
        if (what === "rcut") sc.rooms = cleanRooms(sc.rooms.filter(function (q) { return q !== rm; }));
        if (what === "rfirst") sc.rooms = cleanRooms([rm].concat(sc.rooms.filter(function (q) { return q !== rm; })));
        ED.room = what === "rcut" ? sc.rooms[0].id : id; store(c); again("ropen", ED.room); return;
      }
      if (/^card(add|cut|nopic)$/.test(what) && sc) {
        var at1 = String(id).split(":"), own = at1[0] === "room" ? openRoom(sc) : sc, box1 = at1[0] === "room" ? "[data-kpr] " : "";
        if (what === "cardadd") own.cards = cleanCards(own.cards.concat({})); else if (what === "cardnopic") delete own.cards[+at1[1]].pic; else own.cards.splice(+at1[1], 1);
        store(c); draw();
        var ts = Array.prototype.filter.call(root.querySelectorAll(box1 + '[data-kpc="cardt"]'), function (e) { return box1 || !e.closest("[data-kpr]"); }); if (what === "cardadd" && ts.length) ts[ts.length - 1].focus();
        return;
      }
      if (what === "adopt" && sc) { var af = sc.rooms ? openRoom(sc) : sc; af.fb = FIGHTS.adopt(af.fb); store(c); draw(); return; }
      if (what === "lootcut" && sc && sc.rooms) { openRoom(sc).loot.splice(+id, 1); store(c); draw(); return; }
      if (what === "wayadd" && sc) { sc.ways.push({ text: "", to: "" }); store(c); draw(); var ins = root.querySelectorAll('[data-kpc="way"]'); ins[ins.length - 1].focus(); return; }
      if (what === "wayx" && sc) { sc.ways.splice(+id, 1); store(c); draw(); return; }
      if (i < 0) return;
      if (what === "cut") { if (sure !== id) { del = id; again(what, id); return; } c.scenes.splice(i, 1); if (ED.open === id) ED.open = ""; ED.c = c = clean(c); store(c); draw(); return; }
      var to = i + (what === "up" ? -1 : 1);
      if (to >= 0 && to < c.scenes.length) { c.scenes.splice(to, 0, c.scenes.splice(i, 1)[0]); store(c); }
      again(what, id); return;
    }
    // in play
    if (NET.guest && /^(way|job|pick|mine|gift|named|roll|use|room)$/.test(what)) { NET.tale(what === "way" ? { op: what, i: +id } : what === "gift" ? { op: what, k: more.who, name: id } : { op: what, k: id, i: +more.way || 0, job: more.job || "" }); UI.tete = ""; api.render(); return; }
    if (what === "sit") { UI.tete = id; api.render(); var tt = root.querySelector(".kpt-tete"); if (tt) tt.scrollIntoView({ block: "nearest" }); return; }
    if (!r || NET.guest) return;
    // from the Party tab, go to the scene first: it hasn't been read yet
    if ((what === "next" || what === "roll") && UI.screen === "setup" && api.tabNow && api.tabNow() !== "fight") { toSetup("fight"); return; }
    if (what === "brawl") { brawl(root.querySelector('[data-gmform="fight"]').value, +root.querySelector('[data-gmform="tier"]').value); UI.kept.brawl = false; api.render(); var bt = root.querySelector(".kpc-title"); if (bt) bt.scrollIntoView({ block: "nearest" }); return; }
    if (r.side && (what === "calm" || what === "next")) { calm(); if (UI.screen === "play") api.endFight(); toSetup("fight"); return; }
    if (what === "hero") { toSetup("party"); return; }
    if (r.solo && (!team().length || r.crew && scene() && team().length < 2)) { toSetup("party"); return; }
    if (r.crew && (/^(job|pick|mine|gift|named|use)$/.test(what) || what === "way" && voting() || what === "room" && voters().length)) {
      var was1 = scene(); crewDo(NET.HOST, what === "way" ? { op: what, i: +id } : what === "gift" ? { op: what, k: more.who, name: id } : { op: what, k: id, i: +more.way || 0, job: more.job || "" }); UI.tete = "";
      if (scene() !== was1 || what === "room") { toSetup("fight"); return; }
      api.render(); var to3 = root.querySelector(what === "job" ? '[data-camp="job"][data-job="' + more.job + '"].kp-on' : what === "way" ? '[data-camp="way"].kp-on' : what === "pick" ? '[data-camp="sit"], [data-campgo]' : '[data-camp="' + what + '"], [data-campgo]'); if (to3) to3.focus({ preventScroll: true });
      return;
    }
    if (what === "count" && (voting() || voters().length && dun())) { count(); toSetup("fight"); return; }
    if (r.crew && what === "next" && UI.screen === "setup" && scene() && (scene().each && !eachDone() || scene().choose)) { var w3 = root.querySelector('.kpt-tete, [data-camp="named"]'); if (w3) w3.scrollIntoView({ block: "center" }); var w4 = root.querySelector('[data-camp="sit"], [data-camp="pick"], [data-camp="named"]'); if (w4) w4.focus({ preventScroll: true }); return; }
    if (what === "gift") {
      var gf = giftOf(r, scene()); if (gf && !gf.took && gf.names.indexOf(id) >= 0 && BAG.takeTrophy(team()[0], id, 1)) { gf.took = id; GM.told("act", "They took " + id + "."); }
      api.saveSetup(); api.render(); var gg = root.querySelector("[data-campgo]"); if (gg) gg.focus({ preventScroll: true }); return;
    }
    if (what === "round" && dun()) { var dr = dun(); dr.m.res[dr.q.id] = "skip"; ease(); move(dr, dr.q.id); if (UI.screen === "play") api.endFight(); toSetup("fight"); return; }
    var here = scene(), ck = check(), q = ck && ck.q, d = dun();
    if (d && UI.screen !== "setup" && what === "next") { move(d, d.m.was); api.endFight(); toSetup("fight"); return; }
    if (d && /^(room|take|uncover|pass)$/.test(what) || what === "spent" || d && what === "next" && r.snap && r.snap.lost) {
      if (what === "room") move(d, id);
      if (what === "next") move(d, d.m.was);
      if (what === "take") takeIt(d);
      if (what === "uncover" && lairs(d).some(function (x) { return x.id === id; })) d.m.open.push(id);
      if (what === "pass" && !clear(d, d.q)) { d.m.res[d.q.id] = "skip"; move(d, d.q.id); }
      if (what === "spent") r.bag.splice(+id, 1);
      api.saveSetup(); api.render();
      var to2 = root.querySelector(what === "take" ? "[data-campgo]" : ".kpd-here"); if (to2 && what !== "spent") { if (to2.tagName !== "BUTTON") to2.tabIndex = -1; to2.focus({ preventScroll: true }); }
      return;
    }
    if (d && what === "next" && exits(d) && !d.q.out) { var mp = root.querySelector(".kpd"), nx = mp && (mp.querySelector("button.kpd-new") || mp.querySelector("button")); if (mp) mp.scrollIntoView({ block: "center" }); if (nx) nx.focus({ preventScroll: true }); return; }
    if (what === "next" && here && here.ways && here.ways.length && !here.each && UI.screen === "setup") { var w1 = root.querySelector('[data-camp="way"]'); if (w1) { w1.scrollIntoView({ block: "center" }); w1.focus(); } return; }
    if (q && /^(who|less|more|roll|table|reroll)$/.test(what)) {
      if (what === "who") { q.who = id; q.plus = 0; }
      if (what === "less") q.plus--;
      if (what === "more") q.plus++;
      if (what === "roll") roll();
      if (what === "table") { q.end = id; q.dice = []; }
      if (what === "reroll") { delete q.end; delete q.dice; }
      api.saveSetup(); api.render();
      var f = root.querySelector('[data-camp="' + (/^(who|less|more)$/.test(what) ? what : what === "reroll" ? "roll" : "next") + '"]' + (what === "who" ? '[data-id="' + id + '"]' : "")); if (f) f.focus({ preventScroll: true });
      return;
    }
    if (what === "jump") { UI.jumpOpen = false; go(id === "end" ? r.scenes.length : leadsTo(id)); }
    if (what === "way") next(false, +id);
    if (what === "next" || what === "skip") next(what === "skip");
    if (what === "back") go(behind(), true);
    if (what === "finish") { var rid = r.id; leave(); drop(RUNS, rid); open(); return; }
    if (UI.screen === "play") api.endFight();
    toSetup("fight");
  }
  // a fight waiting to be resumed goes with its campaign's progress
  function forget(id) { var f = api.saved(); if (f && f.camp && f.camp.id === id) api.dropFight(); }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-camp]");
    if (b && !b.disabled) click(b.dataset.camp, b.dataset.id, b.dataset);
    else if (del && UI.screen === "campaigns") { del = null; draw(); }
  });
  function openScene() { return ED.c.scenes.filter(function (x) { return x.id === ED.open; })[0]; }
  function typed(ev) {
    var k = ev.target.dataset && ev.target.dataset.kpc, el = ev.target, v = el.value; if (!k || !ED) return;
    var c = ED.c, s = openScene();
    var rm = s && s.rooms && el.closest("[data-kpr]") ? openRoom(s) : null; if (rm) s = rm;
    // boxes save as you type; a menu or a tick is done when it changes
    if (/^(name|title)$/.test(k)) (k === "name" ? c : s)[k] = line(v, k === "name" ? 60 : rm ? 40 : 80);
    else if (k === "find") s.find = line(v, 200);
    else if (k === "heal") s.heal = int(v, 0, 4);
    else if (k === "about") c.about = prose(v);
    else if (k === "text" || k === "gm") s[k] = prose(v);
    else if (k === "way") s.ways[+el.dataset.n].text = line(v, 120);
    else if (k === "cardt") s.cards[+el.dataset.n].title = line(v, 80);
    else if (k === "cardpic") {
      var cd = s.cards[+el.dataset.n], fl = ev.type === "change" && el.files[0]; if (!fl) return;
      PICS.add(fl).then(function (id) { cd.pic = id; store(c); if (UI.screen === "campaigns" && ED && ED.c === c) draw(); }, function (e) { var t = root.querySelector("[data-kpcsaid]"); said = e.message; if (t) t.textContent = said; });
      return;
    }
    else if (k === "cardx") s.cards[+el.dataset.n].text = prose(v);
    else if (k === "end") s[el.dataset.n].text = prose(v);
    else if (k === "xp") s.xp = int(v, 0, 99);
    else if (ev.type !== "change") return;
    else if (k === "to" || k === "lose") s[k] = ref(v);
    else if (k === "wayto") s.ways[+el.dataset.n].to = ref(v);
    else if (k === "endto") s[el.dataset.n].to = ref(v);
    else if (k === "has") { s.has = v; if (v === "check") cleanCheck(s, s); if (v === "fight") cleanFight(s, s); }
    else if (k === "secret" || k === "out") s[k] = el.checked;
    else if (k === "door") beside(openScene().rooms, s).forEach(function (b) { if (b.dir === el.dataset.n) b.on[b.k] = el.checked; });
    else if (k === "loot") { var got = BAG.make(v); if (got && rm && s.loot.length < MAXLOOT) s.loot.push(got); }
    else if (k === "act") s.act = v;
    else if (k === "attr") s.attr = v;
    else if (k === "climb") s.tier = el.checked;
    else if (k === "down") s.down = !!v;
    else if (k === "tier") s.tier = int(v, 0, 5);
    else if (k === "fight" && v !== "keep") {
      var f = FIGHTS.saved().filter(function (x) { return x.id === v; })[0];
      if (f) { s.src = "own"; s.fb = FIGHTS.withOwnMap(f); delete s.enc; delete s.tier; } else { s.src = "set"; s.enc = v; s.tier = s.tier || 0; delete s.fb; }
    }
    store(c);
    if (/^(fight|long|act|has|secret|out|door|loot)$/.test(k)) { draw(); var at2 = root.querySelector((rm ? "[data-kpr] " : "") + '[data-kpc="' + k + '"]' + (k === "door" ? '[data-n="' + el.dataset.n + '"]' : "")); if (at2) at2.focus({ preventScroll: true }); return; }
    // its tile on the map, changed in place: a redraw here would swallow the tap that ended the typing
    var tile = rm && root.querySelector('[data-camp="ropen"][data-id="' + rm.id + '"]');
    if (tile) { tile.firstChild.textContent = label(rm); tile.lastChild.textContent = marksOf(openScene(), rm); }
    var st = root.querySelector("[data-kpcsaid]"), nm = root.querySelector(rm ? "[data-kprname]" : ".kpc-sc.kp-on .kpc-tog b");
    if (st) st.textContent = said;
    if (nm && s) nm.textContent = label(s);
    var mc = !rm && s && root.querySelector('[data-kps="' + s.id + '"] .kps-h b'); if (mc) mc.textContent = label(s);
    if (ev.type === "change" && /^(to|lose|wayto|endto|way)$/.test(k) && view() === "map") { draw(); var at3 = root.querySelector('.kpc-body [data-kpc="' + k + '"]' + (el.dataset.n ? '[data-n="' + el.dataset.n + '"]' : "")); if (at3 && k !== "way") at3.focus({ preventScroll: true }); }
  }
  root.addEventListener("toggle", function (ev) { if (ev.target.classList && ev.target.classList.contains("kpc-gm")) UI.gmOpen = ev.target.open; if (ev.target.classList && ev.target.classList.contains("kpc-bag")) UI.bagOpen = ev.target.open; if (ev.target.classList && ev.target.classList.contains("kpc-jump")) UI.jumpOpen = ev.target.open; if (ev.target.classList && ev.target.classList.contains("kpc-old")) UI.oldOpen = ev.target.open; }, true);
  root.addEventListener("change", function (ev) { var c = ev.target.dataset && ev.target.dataset.campspec !== undefined && check(); if (c && !c.q.end) { c.q.plus = ev.target.checked ? 1 : 0; api.saveSetup(); api.render(); var e = root.querySelector("[data-campspec]"); if (e) e.focus({ preventScroll: true }); } });
  root.addEventListener("input", typed); root.addEventListener("change", typed);

  // what the award panel gives goes in the recap (play-items.js is loaded first)
  UI.told = function (x, a, why) { GM.told("act", "The party was given " + x + (why ? " (" + why + ")" : "") + ".", a); };
  UI.untold = function (a) { var r = run(); if (r && r.log) r.log = r.log.filter(function (e) { return e.a !== a; }); };
  // the story map gives way to the list in a narrow window
  var wasRoomy = roomy(); window.addEventListener("resize", function () { if (roomy() !== wasRoomy) { wasRoomy = roomy(); if (UI.screen === "campaigns" && ED) draw(); } });
  return { arena: ARENA, gm: GM, map: MAP, lent: lent, draw: draw, open: open, all: all, byId: byId, store: store, clean: clean, cleanRun: cleanRun, runOf: runOf, enter: enter, leave: leave, keep: keep, begin: begin, tag: tag, resume: resume, over: over, paid: paid, healed: healed, known: known,
    run: run, scene: scene, label: label, own: function () { return take(FIELDS); }, setupHtml: setupHtml, goHtml: goHtml, overHtml: overHtml, lobby: lobby, crewDo: crewDo, friendHtml: friendHtml,
    notes: function () { var s = scene(), d = dun(); return d ? [s.gm, d.q.gm].concat(lairs(d).map(function (q) { return "Hidden near here: " + label(q) + "."; })).filter(Boolean).join("\n") : s ? s.gm : ""; }, mapHtml: mapHtml, bagHtml: bagHtml, cards: cards, cardsHtml: cardsHtml, handouts: handouts, handsHtml: handsHtml, hands: hands, handBox: handBox, callForm: callForm, callHtml: callHtml, callBox: callBox, callView: callView, callOp: callOp, show: show, fromFile: fromFile, notesHtml: notesHtml, diceHtml: diceHtml };
};
