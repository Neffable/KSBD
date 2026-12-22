/* KSBD play mode: a fight with friends.
 *
 * One browser, the host, runs the whole fight as play mode always does. The
 * others (guests) draw a copy the host sends after every change, and send back
 * what they tap. play.js asks the NET object whose turn or question it is.
 *
 * For now the players are tabs of one browser, talking over a BroadcastChannel.
 * A link is all that has to change to go online: something with send() and
 * close() that hands over what the others sent.
 *
 * Messages from a guest: hello, bye, sit, stand, choose, act, move, end, undo,
 * loose, crew, speed, answer, push. From the host: heroes, state, note, closed.
 *
 * Check it with: node tools/play-fights/together.js <built site>
 */
window.KSBDTogether = function (NET, A) {
  "use strict";
  var UI = A.UI, root = A.root, esc = A.esc, HEROES = A.HEROES;
  var HOST = NET.HOST = "host";
  var NAME_KEY = "ksbd-play-name", MAX = 4;
  var link = null, code = "", players = {}, seats = {};
  function G() { return A.state(); }
  function store(area, k, v) { try { if (v === undefined) return area.getItem(k); area.setItem(k, v); } catch (e) { /* no storage */ } return null; }
  function cleanName(s) { return String(s || "").replace(/[<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 20); }

  // ------------------------------------------------------------ the link
  function tabLink(room, me, got) {
    if (!window.BroadcastChannel) return null;
    var bc = new BroadcastChannel("ksbd-together-" + room);
    bc.onmessage = function (ev) { var d = ev.data; if (d && d.from !== me && (!d.to || d.to === me)) got(d.from, JSON.parse(d.m)); };
    return { send: function (m, to) { bc.postMessage({ from: me, to: to || null, m: JSON.stringify(m) }); }, close: function () { bc.close(); } };
  }

  // ------------------------------------------------------------ who is who
  NET.aims = {}; // each guest's target, for what their hero does
  NET.here = function (p) { return p === HOST || !!(players[p] && players[p].on); };
  NET.name = function (p) { return players[p] ? players[p].name : p === HOST ? "Host" : "Someone"; };
  NET.seat = function (k) { return seats[k] || HOST; };
  function names(ps) {
    var seen = {}, out = [];
    ps.forEach(function (p) { if (!seen[p]) { seen[p] = 1; out.push(p === NET.me ? "you" : esc(NET.name(p))); } });
    return out.length > 1 ? out.slice(0, -1).join(", ") + " and " + out[out.length - 1] : out[0] || "";
  }

  // ------------------------------------------------------------ what everyone sees in a shared fight
  NET.barHtml = function () {
    return '<div class="kp-net" role="status"><b>Shared fight</b>' + [HOST].concat(Object.keys(players).filter(function (p) { return p !== HOST; })).map(function (p) {
      var on = NET.here(p);
      return '<span class="kp-netp' + (on ? "" : " kp-off") + '"><i></i>' + esc(NET.name(p)) + (p === NET.me ? " (you)" : on ? "" : " left, the host plays for them") + "</span>";
    }).join("") + (NET.host ? '<span class="kp-hint">Room ' + esc(code) + "</span>" : "") + "</div>";
  };
  function askedOthers() {
    var m = UI.modal || UI.pushPick;
    if (!m || UI.modal && A.askedMe() || !UI.modal && A.myPush()) return "";
    return names(m.who.filter(function (id) { return !m.passed || !m.passed[id]; }).map(function (id) { return A.pidOf(A.byId(id)); }));
  }
  NET.waitHtml = function () {
    var who = askedOthers();
    return who ? '<div class="kp-pushbar kp-netwait" role="status"><span>Waiting for <b>' + who + "</b> to answer: " + esc((UI.modal || UI.pushPick).title) + "</span></div>" : "";
  };
  NET.waitText = function () {
    var g = G(), w = g && g.waiting, who = askedOthers();
    if (who) return "Waiting for " + who + " to answer…";
    if (!w || UI.modal || UI.pushPick) return "";
    if (w.kind === "act") return esc(NET.name(A.pidOf(w.u))) + " is playing " + A.nm(w.u) + "…";
    return "Waiting for " + names(w.ready.map(A.pidOf)) + " to pick who acts next…";
  };

  // Browsers slow the timers of a tab that's out of sight, and the host's tab
  // often is: a worker's timers keep going.
  var timer = null, waits = {}, waitN = 0;
  NET.wait = function (fn, ms) {
    if (timer === null) {
      try {
        timer = new Worker(URL.createObjectURL(new Blob(["onmessage=function(e){setTimeout(function(){postMessage(e.data[0])},e.data[1])}"], { type: "text/javascript" })));
        timer.onmessage = function (e) { var f = waits[e.data]; delete waits[e.data]; if (f) f(); };
      } catch (e) { timer = false; }
    }
    if (!timer) { setTimeout(fn, ms); return; }
    waits[++waitN] = fn; timer.postMessage([waitN, ms]);
  };

  // ------------------------------------------------------------ the host
  var netHeroes = {}, fxOut = [], queued = false, lastState = "", lastHeroes = "", lastLog = null, lastG = null, fightNo = 0;

  function openRoom() {
    var abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = new Uint8Array(5);
    crypto.getRandomValues(r);
    code = Array.prototype.map.call(r, function (x) { return abc[x % abc.length]; }).join("");
    link = tabLink(code, HOST, fromGuest);
    if (!link) { UI.netNote = "This browser can't link tabs."; A.render(); return; }
    players = {}; seats = {};
    players[HOST] = { name: cleanName(store(localStorage, NAME_KEY)) || "Host", on: true };
    NET.on = NET.host = true; NET.me = HOST;
    if (UI.setup.mode === "solo") UI.setup.mode = "party";
    A.saveSetup(); A.render();
  }
  function closeRoom() {
    link.send({ k: "closed" }); link.close(); link = null;
    UI.setup = NET.ownSetup(UI.setup);
    Object.keys(netHeroes).forEach(function (k) { delete HEROES[k]; });
    netHeroes = {}; players = {}; seats = {}; NET.aims = {}; NET.on = NET.host = false;
    A.saveSetup(); A.render();
  }
  // the setup without the heroes guests brought: what this browser remembers
  NET.ownSetup = function (s) {
    var out = Object.assign({}, s);
    ["party", "wounds", "halo", "scars", "debt", "convOn", "lieut"].forEach(function (f) {
      if (!s[f]) return;
      out[f] = {}; Object.keys(s[f]).forEach(function (k) { if (!netHeroes[k]) out[f][k] = s[f][k]; });
    });
    return out;
  };
  NET.unseat = function (k) { delete seats[k]; };
  NET.fx = function (kind, o) { fxOut.push([kind, o]); NET.changed(); };
  // something may have changed: look once the current step is done
  NET.changed = function () {
    if (queued) return;
    queued = true;
    Promise.resolve().then(function () { queued = false; if (NET.host) sendState(); });
  };

  // A unit inside something else goes as { $u: id }; the guest puts its own copy back
  function pack(v, units, top) {
    return JSON.stringify(v, function (k, x) {
      if (top && this === top && k === "def") return undefined;
      return x && typeof x === "object" && x !== top && units.has(x) ? { $u: x.id } : x;
    });
  }
  var SKIP = { units: 1, enc: 1, waiting: 1, undo: 1, hist: 1, token: 1, log: 1, overShown: 1 };
  function packFight(g) {
    var units = new Set(g.units), rest = {}, w = g.waiting, m = UI.modal, p = UI.pushPick;
    Object.keys(g).forEach(function (k) { if (!SKIP[k] && typeof g[k] !== "function") rest[k] = g[k]; });
    if (g !== lastG) { lastG = g; fightNo++; }
    return {
      no: fightNo, enc: g.enc.id, built: g.enc.built ? A.packFight(g.enc) : undefined, ref: g.enc.mapRef, map: g.enc.mapRef ? { name: g.enc.mapName, map: g.enc.map } : undefined,
      feats: g.enc.Z.map(function (z) { return z.feats || []; }),
      units: g.units.map(function (u) { return [JSON.parse(pack(u, units, u)), u.def ? u.key : null]; }),
      rest: JSON.parse(pack(rest, units, null)),
      waiting: w ? { kind: w.kind, u: w.u && w.u.id, ready: w.ready && w.ready.map(function (u) { return u.id; }) } : null,
      modal: m ? { title: m.title, body: m.body, cls: m.cls, who: m.who, passed: m.passed,
        opts: m.opts.map(function (o) { return { label: o.label, text: o.text, dim: o.dim, off: o.off, who: o.who, none: o.v === null || o.v === 0 }; }) } : null,
      push: p ? { t: p.t, from: p.from, opts: p.opts, title: p.title, optional: p.optional, who: p.who } : null,
      undoL: A.inTurnUndo() ? A.undoLabel() : null, cmdCrew: !!UI.setup.cmdCrew
    };
  }
  // The log only grows, or is cut back by Undo: say what to drop and what to add.
  function packLog(log) {
    var old = lastLog, drop = old && log.length ? old.indexOf(log[0]) : -1, keep = 0;
    lastLog = log.slice();
    if (drop < 0) return { drop: 0, keep: 0, add: log };
    while (keep < log.length && old[drop + keep] === log[keep]) keep++;
    return { drop: drop, keep: keep, add: log.slice(keep) };
  }
  function inFight() { return !!(G() && UI.screen === "play" && !A.TUT.on); }
  function partyKeys() { return Object.keys(UI.setup.party).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && HEROES[k]; }); }
  function heroUnits() { return G().units.filter(function (u) { return u.side === "pc" && !u.crew && !u.summon && HEROES[u.key]; }); }
  function brief(k, ctrl, pid) { var h = HEROES[k]; return { key: k, name: h.name, title: h.title, disc: h.disc, path: h.path, T: h.T || 1, ctrl: ctrl, pid: pid }; }
  function lobby() {
    var fight = inFight(), keys = fight ? [] : partyKeys(), enc = fight ? null : A.encounter(UI.setup.enc, UI.setup.map);
    var fam = {}; keys.forEach(function (k) { fam[HEROES[k].base || k] = 1; });
    var qs = Math.max(1, Math.min(3, +UI.setup.qsTier || 1));
    return {
      fight: fight, enc: fight ? G().enc.name : enc ? enc.name : "", text: fight || !enc ? "" : enc.text,
      party: fight ? heroUnits().map(function (u) { return brief(u.key, u.ctrl, u.pid || HOST); }) : keys.map(function (k) { return brief(k, UI.setup.party[k], NET.seat(k)); }),
      spare: fight || keys.length >= MAX ? [] : A.templateKeys().filter(function (k) { return (HEROES[k].T || 1) === qs && !fam[HEROES[k].base || k]; }).map(function (k) { return brief(k, "off", HOST); }),
      room: !fight && keys.length < MAX
    };
  }
  function sendState() {
    var own = A.roster(), list = {};
    partyKeys().concat(inFight() ? heroUnits().map(function (u) { return u.key; }) : []).forEach(function (k) { if (A.isCustom(k)) list[k] = netHeroes[k] || own[k.slice(2)]; });
    var hs = JSON.stringify(list);
    if (hs !== lastHeroes) { lastHeroes = hs; link.send({ k: "heroes", list: list }); }
    var st = { players: players, lobby: lobby(), fight: inFight() ? packFight(G()) : null }, s = JSON.stringify(st), log = st.fight ? packLog(G().log) : null;
    if (s === lastState && !fxOut.length && !(log && log.add.length)) return;
    lastState = s; if (!st.fight) lastLog = null;
    st.k = "state"; st.log = log; st.fx = fxOut; fxOut = [];
    link.send(st);
  }
  function resend() { lastState = ""; NET.changed(); }

  function fromGuest(from, m) {
    if (m.k === "hello") {
      players[from] = { name: cleanName(m.name) || "Friend", on: true };
      lastHeroes = ""; lastLog = null; lastState = ""; A.render(); return;
    }
    var p = players[from];
    if (!p) return;
    if (m.k === "bye") { p.on = false; A.render(); return; }
    p.on = true;
    if (m.k === "sit") { var no = sit(from, m); if (no) link.send({ k: "note", text: no }, from); A.render(); resend(); return; }
    if (m.k === "stand") { stand(from, m.key); A.render(); resend(); return; }
    if (inFight()) {
      if (m.sel) NET.aims[from] = String(m.sel);
      NET.as = from;
      try { play(m); } finally { NET.as = null; }
      A.render(); // what was drawn meanwhile was drawn as the guest
    }
    resend(); // even if nothing came of it, the guest is waiting to hear
  }
  // carry out what a guest tapped, by the same checks as a tap here
  function play(m) {
    var g = G(), w = A.myWait(), act = w && w.kind === "act" && !g.busy ? w.u : null;
    if (m.k === "answer") A.answer(+m.i);
    else if (m.k === "push") {
      var pp = A.myPush(), c = m.c === null ? null : +m.c;
      if (pp && (c === null ? pp.optional : pp.opts.indexOf(c) >= 0)) pp.resolve(c);
    }
    else if (m.k === "choose") { var u = A.byId(m.u); if (w && w.kind === "choose" && w.ready.indexOf(u) >= 0) w.resolve(u); }
    else if (m.k === "speed") { if (w && w.kind === "choose") A.seoSpeed(+m.to); }
    else if (m.k === "crew") UI.setup.cmdCrew = !!m.on;
    else if (!act) return;
    else if (m.k === "end") A.endMine();
    else if (m.k === "undo") { A.undo(); A.render(); }
    else if (m.k === "loose") { if (act.crew || act.lieut) A.looseCrew(); }
    else if (m.k === "move") { if (g.enc.Z[m.to] && A.dist(act.pos, m.to) <= 2) A.heroMove(act, { to: +m.to, two: !!m.two }); }
    else if (m.k === "act") {
      var a = A.actionById(m.id), o = Object.assign({}, m.o);
      if (!a || (act.crew ? !a.crew && a.id !== "Sprint" : a.crew) || a.show && !a.show(act)) return;
      if (o.wager !== undefined) o.wager = Math.max(0, Math.min(act.F, Math.floor(+o.wager) || 0));
      A.exec(m.id, o);
    }
  }
  function cleanHero(h) {
    var s = JSON.stringify(h);
    if (!h || typeof h !== "object" || s.length > 200000) return null;
    return JSON.parse(s, function (k, v) { return typeof v === "string" ? v.replace(/</g, "‹").replace(/>/g, "›") : v; });
  }
  // a guest takes a hero: one from the host's party, a spare quick-start one, or their own
  function sit(from, m) {
    var key = String(m.key), own = m.hero ? cleanHero(m.hero) : null;
    if (inFight()) {
      var u = heroUnits().filter(function (x) { return x.key === key; })[0];
      if (!u) return "That hero isn't in this fight.";
      if (A.pidOf(u) !== HOST) return NET.name(A.pidOf(u)) + " is playing " + u.name + ".";
      u.pid = seats[key] = from; u.ctrl = "me"; UI.setup.party[key] = "me"; UI.pending = null;
      return "";
    }
    if (own) key = "c:" + from + "-" + key.slice(2);
    if (!own && !HEROES[key]) return "That hero has gone.";
    if (seats[key] && seats[key] !== from && NET.here(seats[key])) return NET.name(seats[key]) + " has that hero.";
    if (partyKeys().indexOf(key) < 0 && partyKeys().length >= MAX) return "The party is full. Take one of the host's heroes, or ask them to make room.";
    if (own) {
      netHeroes[key] = own; A.registerOne(key, own);
      if (!HEROES[key]) { delete netHeroes[key]; return "That hero couldn't be read."; }
      HEROES[key].net = true;
      if (m.convOn) (UI.setup.convOn = UI.setup.convOn || {})[key] = String(m.convOn);
    }
    UI.setup.party[key] = "me"; seats[key] = from; A.saveSetup();
    return "";
  }
  function stand(from, key) {
    if (seats[key] !== from) return;
    delete seats[key];
    if (inFight()) heroUnits().forEach(function (u) { if (u.key === key) u.pid = null; });
    else if (netHeroes[key]) UI.setup.party[key] = "off";
    A.saveSetup();
  }

  // ------------------------------------------------------------ a guest
  var room = null, heroesIn = false, note = "", status = "name", watching = false, encs = {}, seenNo = 0, flash = {};
  function joinRoom(name) {
    var saved = JSON.parse(store(sessionStorage, "ksbd-together-" + code) || "null") || {};
    NET.me = saved.id || "p" + Math.random().toString(36).slice(2, 10);
    name = cleanName(name) || saved.name || "Friend";
    store(sessionStorage, "ksbd-together-" + code, JSON.stringify({ id: NET.me, name: name }));
    store(localStorage, NAME_KEY, name);
    link = tabLink(code, NET.me, fromHost);
    status = link ? "wait" : "no";
    if (link) {
      link.send({ k: "hello", name: name });
      setTimeout(function () { if (status === "wait") { status = "none"; A.render(); } }, 2500);
    }
    A.render();
  }
  function fromHost(from, m) {
    if (from !== HOST) return;
    if (m.k === "closed") { status = "closed"; NET.on = false; UI.screen = "together"; UI.modal = UI.pushPick = UI.pending = null; A.render(); }
    else if (m.k === "note") { note = m.text; A.render(); }
    else if (m.k === "heroes") {
      Object.keys(m.list).forEach(function (k) { if (m.list[k]) A.registerOne(k, m.list[k]); });
      A.registerGen(); heroesIn = true;
    }
    // before the host has answered our hello, a state may lack the heroes and the log
    else if (m.k === "state" && heroesIn && m.players[NET.me]) gotState(m);
  }
  function link2(v, at) { // put units back where pack() left { $u: id }
    if (!v || typeof v !== "object") return v;
    if (v.$u) return at[v.$u] || null;
    Object.keys(v).forEach(function (k) { v[k] = link2(v[k], at); });
    return v;
  }
  function gotState(m) {
    var old = G(), f = m.fight;
    status = "in"; NET.on = true; players = m.players; room = m.lobby;
    if (!f) { A.setState(null); UI.screen = "together"; UI.modal = UI.pushPick = UI.pending = null; watching = false; A.render(); return; }
    var fresh = f.no !== seenNo || !old;
    if (m.log.keep && !old) return; // a piece of a log we never had: the full one is on its way
    if (fresh) { seenNo = f.no; UI.sel = UI.card = UI.sheet = UI.rangeFrom = null; UI.pending = null; flash = {}; }
    else (m.fx || []).forEach(function (e) { A.fx(e[0], e[1]); }); // before the change, while the fallen are still on the map
    var ek = f.enc + "|" + (f.ref || "") + "|" + f.no;
    if (!encs[ek]) { encs = {}; encs[ek] = A.encounter(f.enc, f.ref, f.map, f.built); }
    var g = f.rest, at = {};
    g.enc = encs[ek]; g.enc.Z.forEach(function (z, i) { z.feats = f.feats[i]; });
    g.units = f.units.map(function (x) {
      var u = x[0]; if (x[1]) u.def = A.FOES[x[1]];
      // the shove and hit flashes go by the clock, and this one may not match the host's
      if (u.fx) { var was = flash[u.id]; if (!was || was.at !== u.fx.at) was = flash[u.id] = { at: u.fx.at, here: Date.now() }; u.fx.at = was.here; }
      return at[u.id] = u;
    });
    g.units.forEach(function (u) { Object.keys(u).forEach(function (k) { if (k !== "def") u[k] = link2(u[k], at); }); });
    Object.keys(g).forEach(function (k) { if (k !== "units" && k !== "enc") g[k] = link2(g[k], at); });
    g.log = (old && !fresh || m.log.keep ? old.log.slice(m.log.drop, m.log.drop + m.log.keep) : []).concat(m.log.add);
    g.token = {}; g.hist = []; g.undoL = f.undoL; g.overShown = !!(old && !fresh && old.over && g.over && old.overShown);
    var w = f.waiting;
    g.waiting = w ? { kind: w.kind, u: at[w.u], ready: (w.ready || []).map(function (id) { return at[id]; }), resolve: function (u) { NET.act({ k: "choose", u: u.id }); } } : null;
    A.setState(g);
    UI.setup.cmdCrew = f.cmdCrew;
    UI.modal = f.modal && Object.assign(f.modal, { opts: f.modal.opts.map(function (o) { o.v = o.none ? null : 1; return o; }) });
    UI.pushPick = f.push;
    var mine = A.myWait();
    if (!mine || mine.kind !== "act" || g.busy) UI.pending = null;
    else A.aimFirst(mine.u);
    UI.screen = watching || g.units.some(function (u) { return u.pid === NET.me; }) ? "play" : "together";
    A.render();
  }
  // Send what was tapped. Until the host answers there's nothing to tap here.
  NET.act = function (m) {
    link.send(m);
    if (m.k === "crew") return;
    G().waiting = null; UI.modal = UI.pushPick = UI.pending = null;
    A.render();
  };
  NET.leave = function () { if (link) link.send({ k: "bye" }); store(sessionStorage, "ksbd-together-" + code, "null"); link = null; location.href = location.pathname; };

  // ------------------------------------------------------------ screens
  NET.setupHtml = function () {
    var out = '<h3 id="kp-together">Play with friends</h3>';
    if (!NET.host) {
      return out + '<p class="kp-hint">Share this fight, and let each player run their own hero. <b>First version:</b> it only works between tabs of this browser for now, so you can try it out. Playing from different phones comes next.</p>' +
        (UI.netNote ? '<p class="kp-bad">' + esc(UI.netNote) + "</p>" : "") + '<div class="kp-row"><button type="button" class="kp-btn" data-net="open">Open a room</button></div>';
    }
    var url = location.origin + location.pathname + "?join=" + code, ps = Object.keys(players).filter(function (p) { return p !== HOST; });
    return out + '<div class="kp-netroom"><p><span>Room <b class="kp-netcode">' + esc(code) + '</b> is open.</span> <a class="kp-btn kp-sm" href="' + esc(url) + '" target="_blank" rel="noopener">Join in a second tab ↗</a> <button type="button" class="kp-btn kp-sm" data-net="copy" data-url="' + esc(url) + '">Copy the link</button> <button type="button" class="kp-btn kp-sm" data-net="close">Close the room</button></p>' +
      (ps.length ? "<ul>" + ps.map(function (p) {
        var hs = partyKeys().filter(function (k) { return seats[k] === p; }).map(function (k) { return HEROES[k].name; });
        return "<li><b>" + esc(NET.name(p)) + "</b>" + (NET.here(p) ? hs.length ? ": " + esc(hs.join(", ")) : ": picking a hero" : " has left") + "</li>";
      }).join("") + "</ul>" : '<p class="kp-hint">Nobody has joined yet.</p>') +
      '<p class="kp-hint">Set up the party and the fight as usual, then start. Your friends pick heroes from your party or bring their own, and you play the rest. Keep this tab open: the fight runs here.</p></div>';
  };
  function heroCard(h, btns, who) {
    return '<div class="kp-hero"><div><b>' + esc(h.name) + "</b>, " + esc(h.title || h.disc) + ' <span class="kp-pill">Tier ' + A.ROMAN[h.T || h.tier || 1] + "</span>" + (who ? ' <span class="kp-pill">' + who + "</span>" : "") + '<p class="kp-hint">' + esc(h.disc) + " · " + esc(h.path) + ' Path</p></div><div class="kp-row">' + btns + "</div></div>";
  }
  function guestHtml() {
    var leave = '<div class="kp-row"><button type="button" class="kp-btn kp-sm" data-net="leave">Leave</button></div>';
    var say = { wait: "Looking for room " + esc(code) + "…", no: "This browser can't link tabs.", closed: "The host has closed the room.",
      none: "Room " + esc(code) + " isn't open. For now, both tabs have to be in the same browser, and the host's tab has to stay open." }[status];
    if (status === "name") {
      return "<h3>Join a shared fight</h3><p>Room <b>" + esc(code) + '</b></p><div class="kp-row"><label>Your name <input type="text" class="kp-netname" maxlength="20" value="' + esc(cleanName(store(localStorage, NAME_KEY))) + '"></label><button type="button" class="kp-btn kp-main" data-net="join">Join</button></div>';
    }
    if (say) return "<h3>Shared fight</h3><p>" + say + "</p>" + (status === "none" ? '<div class="kp-row"><button type="button" class="kp-btn" data-net="retry">Try again</button></div>' : "") + leave;
    var L = room, party = L.party.map(function (h) {
      var mine = h.pid === NET.me, free = !NET.here(h.pid) || h.pid === HOST;
      return heroCard(h, mine ? '<button type="button" class="kp-btn kp-sm kp-on" data-net="stand" data-key="' + esc(h.key) + '">Yours: give back</button>' : free ? '<button type="button" class="kp-btn kp-sm" data-net="sit" data-key="' + esc(h.key) + '">Play them</button>' : "",
        mine ? "You" : h.ctrl === "ai" ? "Computer" : esc(NET.name(free ? HOST : h.pid)));
    }).join("");
    var out = "<h3>" + (L.fight ? "A fight is under way: " : "Next fight: ") + esc(L.enc) + "</h3>" + (L.text ? "<p>" + esc(L.text) + "</p>" : "") + (note ? '<p class="kp-bad" role="alert">' + esc(note) + "</p>" : "") +
      "<h4>The party</h4><p class=\"kp-hint\">Pick who you play. You can take more than one.</p><div class=\"kp-heroes\">" + party + "</div>";
    if (L.spare.length) out += '<h4>More quick-start heroes</h4><div class="kp-heroes">' + L.spare.map(function (h) { return heroCard(h, '<button type="button" class="kp-btn kp-sm" data-net="sit" data-key="' + esc(h.key) + '">Play them</button>'); }).join("") + "</div>";
    var own = A.roster(), ids = Object.keys(own).filter(function (id) { return own[id] && own[id].name && !L.party.some(function (h) { return h.key === "c:" + NET.me + "-" + id; }); });
    if (!L.fight && ids.length) {
      out += "<h4>Your characters</h4>" + (L.room ? "" : '<p class="kp-hint">The party is full. The host can make room for one of yours.</p>') + '<div class="kp-heroes">' +
        ids.map(function (id) { return heroCard(own[id], L.room ? '<button type="button" class="kp-btn kp-sm" data-net="sit" data-own="1" data-key="c:' + esc(id) + '">Bring them</button>' : ""); }).join("") + "</div>";
    }
    out += '<p class="kp-hint">' + (L.fight ? "Take a hero to step in, or just watch." : "The fight starts when the host starts it.") + "</p>" + (L.fight ? '<div class="kp-row"><button type="button" class="kp-btn" data-net="watch">Watch</button></div>' : "");
    return NET.barHtml() + out + leave;
  }
  NET.draw = function () {
    var body = '<div class="kp-setup">' + guestHtml() + "</div>";
    root.innerHTML = '<div class="kp' + (A.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(A.APP_HOME) + '">‹ KSBD</a><b>Shared fight</b></header><div class="kpa-scroll">' + body + "</div>" : '">' + body) + "</div>";
  };
  NET.click = function (ds, el) {
    var k = ds.net;
    if (k === "open") openRoom();
    else if (k === "close") closeRoom();
    else if (k === "copy") {
      if (navigator.clipboard) navigator.clipboard.writeText(ds.url).then(function () { el.textContent = "Copied"; }, function () { el.textContent = "Couldn't copy"; });
    }
    else if (k === "join") joinRoom(root.querySelector(".kp-netname").value);
    else if (k === "retry") { link.close(); joinRoom(""); }
    else if (k === "leave") NET.leave();
    else if (k === "watch") { watching = true; UI.screen = "play"; A.render(); }
    else if (k === "stand") { note = ""; link.send({ k: "stand", key: ds.key }); }
    else if (k === "sit") {
      note = "";
      var id = ds.key.slice(2), own = ds.own ? A.roster()[id] : null;
      link.send({ k: "sit", key: ds.key, hero: own || undefined, convOn: own ? A.convOnOf(ds.key) : undefined });
    }
  };
  root.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target.classList.contains("kp-netname")) { ev.preventDefault(); joinRoom(ev.target.value); } });

  window.addEventListener("pagehide", function () { if (link) link.send(NET.host ? { k: "closed" } : { k: "bye" }); });
  window.addEventListener("pageshow", function (ev) { if (ev.persisted && NET.guest && link) joinRoom(""); });

  var want = /[?&]join=([A-Za-z0-9]{4,8})\b/.exec(location.search);
  if (want) {
    code = want[1].toUpperCase(); NET.guest = true;
    // a reload walks straight back in
    if (JSON.parse(store(sessionStorage, "ksbd-together-" + code) || "null")) setTimeout(function () { joinRoom(""); }, 0);
  }
};
