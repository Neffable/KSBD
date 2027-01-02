/* KSBD play mode: a fight with friends.
 *
 * One browser, the host, runs the whole fight as play mode always does. The
 * others (guests) draw a copy the host sends after every change, and send back
 * what they tap. play.js asks the NET object whose turn or question it is.
 *
 * Two kinds of link carry the messages. Online, everyone connects to the relay
 * in relay/ (see its README), whose address is RELAY below. With no address the
 * players are tabs of one browser, talking over a BroadcastChannel.
 *
 * Messages from a guest: hello, bye, sit, stand, choose, act, move, end, undo,
 * loose, crew, speed, answer, push, back, foe, gm, bag, arena. From the host: heroes, state, note,
 * closed, keep, arena.
 *
 * When someone drops out: the host plays their heroes, or hands them to the
 * computer (setMode). When the host does, any guest can take over: `keep` is what
 * they need for it, the room and the fight as last saved, between turns.
 *
 * The foes have a seat too: G.gm (UI.setup.gm before the fight) names who runs
 * them, empty for the computer. The host can hand any hero, or the foes, to
 * anyone in the room at any time (assign).
 *
 * What arrives over a link came from someone else's browser: scrub() makes it
 * safe to put on the page before anything else sees it.
 *
 * Check it with: node tools/play-fights/together.js <built site>
 * (its first lines say how to run it through the relay)
 */
window.KSBDTogether = function (NET, A) {
  "use strict";
  var UI = A.UI, root = A.root, esc = A.esc, HEROES = A.HEROES;
  // The relay's address. Empty: tabs only. The checks set their own.
  var RELAY = window.KSBD_RELAY !== undefined ? window.KSBD_RELAY : "wss://ksbd-relay.neffable.au";
  var HOST = NET.HOST = "host";
  var NAME_KEY = "ksbd-play-name", MAX = 4;
  var link = null, code = "", players = {}, seats = {};
  function G() { return A.state(); }
  function store(area, k, v) { try { if (v === undefined) return area.getItem(k); area.setItem(k, v); } catch (e) { /* no storage */ } return null; }
  function cleanName(s) { return String(s || "").replace(/[<>&"]/g, "").replace(/\s+/g, " ").trim().slice(0, 20); }

  // ------------------------------------------------------------ making what arrives safe
  // Play mode writes names, log lines and questions into the page as HTML. Only
  // the few plain tags it uses itself get through, exactly as it writes them.
  var TAG = /^<\/?(b|i|em|strong|small|span|br|p|ul|li)( class="[\w -]*")?( data-mi="\d+")?( data-k="(?:(?:&[lg]t;)?-?\d+|-?\d+–-?\d+)")?>$/;
  function scrubText(s) {
    if (/</.test(s)) s = s.replace(/<[^<>]*>?/g, function (t) { return TAG.test(t) ? t : t.replace(/</g, "&lt;"); });
    // a quote and an equals sign could turn an attribute into a script
    if (/"/.test(s) && /=/.test(s)) s = s.replace(/<[^<>]*>|"/g, function (t) { return t === '"' ? "”" : t; });
    return s;
  }
  function plainText(s) { return scrubText(s.replace(/</g, "‹").replace(/>/g, "›")); }
  function scrub(v, text) {
    if (typeof v === "string") return text(v);
    if (!v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(function (x) { return scrub(x, text); });
    var out = {};
    Object.keys(v).forEach(function (k) { if (k !== "__proto__") out[text(k)] = scrub(v[k], text); });
    return out;
  }
  function parse(s) {
    var m = JSON.parse(s);
    if (!m || typeof m !== "object") return {};
    // characters are plain text all through
    var hero = m.hero, list = m.k === "heroes" ? m.list : null;
    delete m.hero; if (list) delete m.list;
    m = scrub(m, scrubText);
    if (hero) m.hero = scrub(hero, plainText);
    if (list) m.list = scrub(list, plainText);
    return m;
  }

  // ------------------------------------------------------------ the link
  // A link has send(message, to) and close(over). It calls on.open(me, here) when
  // connected, on.got(from, message), on.up(id) and on.down(id) as others come and
  // go, on.lost() when the connection drops (it keeps trying), and on.end(why) when
  // it's over for good.
  function tabLink(room, me, on) {
    if (!window.BroadcastChannel) return null;
    var bc = new BroadcastChannel("ksbd-together-" + room);
    bc.onmessage = function (ev) { var d = ev.data; if (d && d.from !== me && (!d.to || d.to === me)) on.got(d.from, parse(d.m)); };
    setTimeout(function () { on.open(me, [HOST]); }, 0);
    return { send: function (m, to) { bc.postMessage({ from: me, to: to || null, m: JSON.stringify(m) }); }, close: function () { bc.close(); } };
  }

  // Bigger messages go compressed: a fight is some 50 KB of text, 8 KB packed.
  var ZIP = !!(window.CompressionStream && window.DecompressionStream), BIG = 3e6;
  function squeeze(s) {
    return new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf), out = "";
      for (var i = 0; i < b.length; i += 8192) out += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
      return btoa(out);
    });
  }
  function unsqueeze(s) {
    var b = Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }), rd = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), dec = new TextDecoder(), out = "";
    return rd.read().then(function step(r) {
      if (r.done) return out + dec.decode();
      out += dec.decode(r.value, { stream: true });
      if (out.length > BIG) { rd.cancel(); throw new Error("too big"); }
      return rd.read().then(step);
    });
  }
  var ENDS = { 4403: "taken", 4404: "none", 4409: "replaced", 4410: "closed", 4429: "full" }; // the relay's close codes that are final
  function relayLink(room, key, isHost, on) {
    var ws = null, over = false, tries = 0, heard = 0, turn = 0, outQ = Promise.resolve(), inQ = Promise.resolve();
    function open() {
      if (over || ws) return;
      var w, mine = ++turn;
      try { w = ws = new WebSocket(RELAY + "/room/" + room + "?key=" + key + (isHost ? "&host=1" : "")); }
      catch (e) { end("no"); return; }
      heard = Date.now();
      w.onmessage = function (ev) {
        if (w !== ws) return;
        heard = Date.now();
        var d = String(ev.data), cut = d.indexOf("\n"), from = d.slice(0, cut), body = d.slice(cut + 1);
        if (cut < 0) return; // pong
        // one at a time, in the order they came
        inQ = inQ.then(function () { return from && body[0] === "z" ? unsqueeze(body.slice(1)) : body; }).then(function (s) {
          if (w !== ws || over) return;
          if (from) { on.got(from, parse(s)); return; }
          var m = JSON.parse(s);
          if (m.k === "in") { tries = 0; on.open(m.me, m.here); }
          else if (m.k === "up") on.up(m.id);
          else if (m.k === "down") on.down(m.id);
          else if (m.k === "end") gone(m.code);
          else if (m.k === "yours" || m.k === "no") on.claimed(m.k === "yours");
        }).catch(function (e) { console.warn("A message from the shared fight couldn't be read", e); });
      };
      w.onclose = function (ev) { if (w === ws) inQ = inQ.then(function () { if (w === ws) gone(ev.code); }); };
      ping(mine);
    }
    function end(why) { if (over) return; over = true; stop(); on.end(why); }
    function stop() { var w = ws; ws = null; turn++; if (w) try { w.close(); } catch (e) { /* never opened */ } }
    function gone(code) {
      if (ENDS[code]) { end(ENDS[code]); return; }
      stop(); on.lost(++tries);
      NET.wait(open, Math.min(15000, 500 * Math.pow(2, tries - 1)) * (0.75 + Math.random() / 2));
    }
    // a phone that changes network isn't told its connection has died: listen for the relay's answer
    function ping(mine) {
      NET.wait(function () {
        if (mine !== turn || !ws) return;
        if (Date.now() - heard > 32000) { gone(0); return; }
        if (ws.readyState === 1) ws.send("ping");
        ping(mine);
      }, 20000);
    }
    // back on this page, or back on a network: don't sit out the wait
    function wake() {
      if (over || document.visibilityState === "hidden") return;
      if (!ws) { open(); return; }
      if (ws.readyState !== 1) return;
      var w = ws, t = Date.now(); w.send("ping");
      NET.wait(function () { if (w === ws && heard < t) gone(0); }, 4000);
    }
    document.addEventListener("visibilitychange", wake); window.addEventListener("online", wake);
    open();
    return {
      // what's sent while the connection is down is lost: both sides start afresh from on.open
      send: function (m, to) {
        var w = ws, s = JSON.stringify(m);
        outQ = outQ.then(function () { return ZIP && s.length > 2000 ? squeeze(s).then(function (z) { return "z" + z; }) : s; })
          .then(function (b) { if (w && w === ws && w.readyState === 1) w.send((to || "") + "\n" + b); }).catch(function () { /* on.open sorts it out */ });
      },
      // ask to become the host; the relay agrees if there's none connected
      claim: function (newKey) { if (ws && ws.readyState === 1) ws.send("!host " + newKey); },
      close: function (all) {
        var w = ws; over = true;
        document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake);
        if (all && w && w.readyState === 1) w.send("!close");
        stop();
      }
    };
  }
  function newKey() { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (x) { return (x + 256).toString(16).slice(1); }).join(""); }
  // the id the relay gives whoever joins a room with this key
  function idFor(room, key) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode("/room/" + room + " " + key)).then(function (d) {
      return "p" + Array.prototype.map.call(new Uint8Array(d), function (x) { return (x + 256).toString(16).slice(1); }).join("").slice(0, 12);
    });
  }
  NET.online = !!RELAY;
  NET.cut = false; // this browser's own connection is down

  // ------------------------------------------------------------ who is who
  NET.aims = {}; // each guest's target, for what their hero does
  // someone who's gone, or whose heroes the host has stepped in for ("host" or "ai")
  NET.plays = function (p) { return NET.here(p) && !(players[p] && players[p].mode); };
  // the player running the foes has been swapped for the computer
  NET.gmAway = function () { var p = players[G().gm]; return !!(p && p.mode === "ai"); };
  NET.here = function (p) { return p === HOST && !NET.guest || !!(players[p] && players[p].on); };
  NET.name = function (p) { return players[p] ? players[p].name : p === HOST ? "Host" : "Someone"; };
  NET.seat = function (k) { return seats[k] || HOST; };
  function names(ps) {
    var seen = {}, out = [];
    ps.forEach(function (p) { if (!seen[p]) { seen[p] = 1; out.push(p === NET.me ? "you" : esc(NET.name(p))); } });
    return out.length > 1 ? out.slice(0, -1).join(", ") + " and " + out[out.length - 1] : out[0] || "";
  }

  // ------------------------------------------------------------ what everyone sees in a shared fight
  function heroesOf(p) { return inFight() ? heroUnits().filter(function (u) { return u.pid === p; }) : []; }
  function runsFoes(p) { return inFight() && G().gm === p; }
  function busyWith(p) { return heroesOf(p).length > 0 || runsFoes(p); }
  // buttons for who plays a hero (or "foes"): the computer, the host, anyone here
  function givers(key, now) {
    var ps = [HOST].concat(NET.host ? Object.keys(players).filter(function (p) { return p !== HOST && (NET.here(p) || p === now); }) : []).map(function (p) { return [p, p === HOST ? "Me" : NET.name(p)]; });
    return (key === "foes" ? [["ai", "The computer"]].concat(ps) : ps.concat([["ai", "The computer"]])).map(function (o) {
      return '<button type="button" class="kp-btn kp-sm' + (now === o[0] ? " kp-on" : "") + '" data-net="give" data-key="' + esc(key) + '" data-v="' + esc(o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("");
  }
  NET.foesHtml = function () { return NET.guest ? "" : givers("foes", UI.setup.gm || "ai"); };
  function whoHtml() {
    var fight = inFight(), rows = fight ? heroUnits().map(function (u) { return [u.key, u.name, u.ctrl === "ai" && !u.stood ? "ai" : u.pid || HOST]; })
      : partyKeys().map(function (k) { return [k, HEROES[k].name, UI.setup.party[k] === "ai" ? "ai" : NET.seat(k)]; });
    return '<div class="kp-netwho">' + rows.concat([["foes", "The foes", (fight ? G().gm : UI.setup.gm) || "ai"]]).map(function (r) {
      return '<div class="kp-row"><span>' + esc(r[1]) + "</span>" + givers(r[0], r[2]) + picBtn(r[0]) + "</div>";
    }).join("") + "</div>";
  }
  NET.barHtml = function () {
    var out = '<div class="kp-net" role="status"><b>Shared fight</b>' + [HOST].concat(Object.keys(players).filter(function (p) { return p !== HOST; })).map(function (p) {
      var on = NET.here(p), mode = players[p] && players[p].mode, by = mode === "ai" ? "the computer plays for them" : "the host plays for them";
      var t = esc(NET.name(p)) + (p === NET.me ? " (you)" : on ? mode ? ": " + by : "" : p === HOST ? " is away: the fight waits for them" : " left, " + by);
      return NET.host && p !== HOST && busyWith(p)
        ? '<button type="button" class="kp-netp kp-netb' + (on ? "" : " kp-off") + '" data-net="who" data-p="' + esc(p) + '" aria-expanded="' + (UI.netMenu === p) + '"><i></i>' + t + " ▾</button>"
        : '<span class="kp-netp' + (on ? "" : " kp-off") + '"><i></i>' + t + "</span>";
    }).join("") + (NET.cut ? '<span class="kp-bad">Connection lost. Trying again…</span>' : "") + (NET.host ? '<span class="kp-hint">Room ' + esc(code) + "</span>" + (inFight() ? '<button type="button" class="kp-btn kp-sm" data-net="whos" aria-expanded="' + !!UI.netWho + '">Who plays who</button>' : "") : "");
    if (NET.host && UI.netWho && inFight()) out += whoHtml();
    var m = NET.host && UI.netMenu, hs = m && players[m] ? heroesOf(m).map(function (u) { return u.name; }).concat(runsFoes(m) ? ["the foes"] : []) : [], me = NET.guest && players[NET.me];
    if (hs.length) {
      var now = players[m].mode || (NET.here(m) ? "" : "host");
      out += '<span class="kp-netmenu"><span>Who plays ' + esc(hs.join(" and ")) + "?</span>" + (NET.here(m) ? [["", NET.name(m)]] : []).concat([["host", "Me"], ["ai", "The computer"]]).map(function (o) {
        return '<button type="button" class="kp-btn kp-sm' + (now === o[0] ? " kp-on" : "") + '" data-net="mode" data-p="' + esc(m) + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>";
      }).join("") + "</span>";
    }
    if (me && me.mode) out += '<span class="kp-netmenu"><span>' + (me.mode === "ai" ? "The computer" : "The host") + ' is playing for you.</span><button type="button" class="kp-btn kp-sm kp-main" data-net="back">Take over again</button></span>';
    if (NET.guest && !NET.cut && status === "in" && !NET.here(HOST) && keep && awayAt && Date.now() - awayAt >= AWAY_MS) {
      out += '<span class="kp-netmenu"><span>' + (claimNo ? esc(claimNo) : "Don't want to wait?") + '</span><button type="button" class="kp-btn kp-sm kp-main" data-net="take"' + (claim ? " disabled" : "") + ">Take over as host</button></span>";
    }
    return out + "</div>";
  };
  // the time left to answer a question
  var asked = {};
  NET.limitHtml = function (m) {
    if (!m.limit) return "";
    if (asked.n !== m.n) asked = { n: m.n, at: Date.now() };
    return '<div class="kp-netlimit"><i style="animation-duration:' + (+m.limit) + "s;animation-delay:-" + ((Date.now() - asked.at) / 1000).toFixed(1) + 's"></i></div><p class="kp-hint">Without an answer in ' + (+m.limit) + " seconds, it happens.</p>";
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
    if (NET.guest && NET.cut) return "Connection lost. Trying again…";
    if (NET.guest && !NET.here(HOST)) return "Waiting for " + esc(NET.name(HOST)) + ", the host, to come back…";
    var g = G(), w = g && g.waiting, who = askedOthers();
    if (who) return "Waiting for " + who + " to answer…";
    if (!w || UI.modal || UI.pushPick) return "";
    if (w.kind === "act" || w.kind === "foe") return esc(NET.name(A.pidOf(w.u))) + " is playing " + A.nm(w.u) + "…";
    return "Waiting for " + names(w.ready.map(A.pidOf)) + " to pick " + (w.foe ? "which foe acts next…" : "who acts next…");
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

  // ------------------------------------------------------------ pictures friends brought
  // A friend's own icon goes to the host with their character, and from the host to everyone (the "heroes"
  // message, so those who come late or come back get it too). The host can hide them, a friend at a time:
  // then it's taken out of what's sent, and a character they bring again comes without it.
  var noPics = {};
  function bringer(k) { var m = /^c:(p[a-f0-9]{12})-/.exec(k); return m ? m[1] : k; }
  NET.hides = function (k) { return !!noPics[bringer(k)]; };
  function shown(k, h) { return h && h.icon && NET.hides(k) && A.ICON.picture(h.icon) ? Object.assign({}, h, { icon: "", build: h.build && typeof h.build === "object" ? Object.assign({}, h.build, { icon: "" }) : undefined }) : h; }
  function picBtn(k) {
    if (!NET.host || !netHeroes[k] || !A.ICON.picture(netHeroes[k].icon)) return "";
    var off = NET.hides(k);
    return '<button type="button" class="kp-btn kp-sm" data-net="pic" data-key="' + esc(k) + '">' + (off ? "Show" : "Hide") + " their picture</button>";
  }

  // ------------------------------------------------------------ the host
  var netHeroes = {}, fxOut = [], queued = false, lastState = "", lastNotes = "", gmNotes = "", gmCards = [], lastHands = "", picsSent = {}, PICS = window.KSBDPics, lastCall = "", hands = null, lastHeroes = "", lastLog = null, lastG = null, fightNo = 0;

  var ROOM_KEY = "ksbd-together-host", hostKey = "", ready = false, altId = null, lastKeep = "";
  function newCode() {
    var abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(6)), function (x) { return abc[x % abc.length]; }).join("");
  }
  function openRoom(old) {
    UI.netNote = "";
    if (RELAY && !ZIP) { UI.netNote = "This browser is too old for online play. Update it and try again."; A.render(); return; }
    code = old ? old.code : newCode(); hostKey = old ? old.key : newKey(); ready = false;
    noPics = old && old.noPics || {}; players = old ? old.players : {}; seats = old ? old.seats : {};
    Object.keys(players).forEach(function (p) { players[p].on = false; });
    players[HOST] = { name: old && players[HOST] ? players[HOST].name : cleanName(store(localStorage, NAME_KEY)) || "Host", on: true };
    NET.on = NET.host = true; NET.me = HOST; NET.cut = false;
    lastHeroes = lastState = lastKeep = ""; lastLog = lastG = altId = null; picsSent = {}; UI.netMenu = null;
    // if someone takes over from this host, this is who they come back as
    if (RELAY) idFor(code, hostKey).then(function (id) { altId = id; NET.changed(); });
    var on = {
      open: function (me, here) {
        ready = true; NET.cut = false;
        Object.keys(players).forEach(function (p) { if (p !== HOST && here.indexOf(p) < 0) players[p].on = false; });
        afresh(); saveRoom(); A.render();
      },
      got: fromGuest,
      up: function () { /* they say hello next */ },
      down: function (p) { if (players[p]) { players[p].on = false; if (busyWith(p)) UI.netMenu = p; A.render(); } },
      lost: function () { NET.cut = true; A.render(); },
      end: function (why) {
        if (why === "taken" && !old && !ready) { openRoom(); return; }
        if (why === "taken") { stepDown(); return; }
        link = null; shut();
        UI.netNote = why === "replaced" ? "The room is now open in another tab or window." : why === "closed" ? "The room was closed." : "The room couldn't be opened.";
        A.render();
      }
    };
    link = RELAY ? relayLink(code, hostKey, true, on) : tabLink(code, HOST, on);
    if (!link) { shut(); UI.netNote = "This browser can't link tabs."; A.render(); return; }
    if (UI.setup.mode === "solo") UI.setup.mode = "party";
    A.saveSetup(); A.render();
  }
  // Someone took over while this host was away: join them as a player. The relay
  // knows this browser by the same key, so its heroes are waiting for it.
  function stepDown() {
    store(sessionStorage, "ksbd-together-" + code, JSON.stringify({ key: hostKey, name: NET.name(HOST) }));
    store(localStorage, ROOM_KEY, "null"); store(sessionStorage, ROOM_KEY, "null");
    var to = "?join=" + code;
    link = null; shut();
    location.href = location.pathname + to;
  }
  function closeRoom() {
    link.send({ k: "closed" }); link.close(true); link = null;
    store(localStorage, ROOM_KEY, "null"); shut(); A.render();
  }
  function shut() {
    UI.setup = NET.ownSetup(UI.setup);
    if (!inFight()) Object.keys(netHeroes).forEach(function (k) { delete HEROES[k]; });
    if (UI.setup.gm !== HOST) UI.setup.gm = "";
    netHeroes = {}; players = {}; seats = {}; NET.aims = {}; UI.netWho = false; NET.on = NET.host = NET.cut = false;
    store(sessionStorage, ROOM_KEY, "null"); A.saveSetup();
  }
  // Online, a room outlives the page: phones drop pages they need the memory of.
  // What it takes to open it again is kept here, and the fight is saved as always.
  function saveRoom() {
    if (!RELAY || !NET.host) return;
    var party = {}; Object.keys(netHeroes).forEach(function (k) { party[k] = UI.setup.party[k]; });
    store(localStorage, ROOM_KEY, JSON.stringify({ code: code, key: hostKey, players: players, seats: seats, noPics: noPics, heroes: netHeroes, party: party, gm: UI.setup.gm || "", camp: UI.setup.camp ? UI.setup.camp.id : "", fight: inFight(), at: Date.now() }));
    store(sessionStorage, ROOM_KEY, JSON.stringify(code));
  }
  function savedRoom() {
    try { var r = JSON.parse(store(localStorage, ROOM_KEY) || "null"); return RELAY && r && r.code && Date.now() - r.at < 20 * 3600 * 1000 ? r : null; } catch (e) { return null; }
  }
  function reopenRoom() {
    var r = savedRoom();
    if (!r) return;
    if (r.camp && !(UI.setup.camp && UI.setup.camp.id === r.camp)) A.CAMP.enter(r.camp);
    netHeroes = r.heroes || {};
    Object.keys(netHeroes).forEach(function (k) {
      A.registerOne(k, netHeroes[k]);
      if (!HEROES[k]) { delete netHeroes[k]; return; }
      HEROES[k].net = true; UI.setup.party[k] = r.party[k] || "off";
    });
    if (r.gm) UI.setup.gm = r.gm;
    if (UI.screen === "title") UI.screen = "setup"; // where the room shows
    openRoom(r);
    var f = A.saved();
    if (f && (r.fight || f.at > r.at)) A.resume(); // the page may have gone without a chance to save the room
  }
  function afresh() { lastHeroes = lastState = lastKeep = lastNotes = lastHands = lastCall = ""; lastLog = null; picsSent = {}; NET.changed(); }
  // the setup without the heroes guests brought: what this browser remembers
  NET.ownSetup = function (s) {
    var out = Object.assign({}, s);
    ["party", "wounds", "halo", "scars", "scarred", "seen", "debt", "kiss", "lieut", "packs", "xp", "oath", "mounts", "soul", "hp"].forEach(function (f) {
      if (!s[f] || s.camp && f !== "party") return; // a campaign remembers what its guests carry
      out[f] = {}; Object.keys(s[f]).forEach(function (k) { if (!netHeroes[k]) out[f][k] = s[f][k]; });
    });
    if (s.gm && s.gm !== HOST) out.gm = "";
    return out;
  };
  NET.unseat = function (k) { delete seats[k]; };
  NET.reseat = function (k, to) { if (seats[k]) { seats[to] = seats[k]; delete seats[k]; } };
  NET.fx = function (kind, o) { fxOut.push([kind, o]); NET.changed(); };
  // something may have changed: look once the current step is done
  // (online, a few times a second is plenty: the last state is the one that counts)
  var sentAt = 0;
  NET.changed = function () {
    if (queued) return;
    queued = true;
    var go = function () { queued = false; sentAt = Date.now(); if (NET.host && link) { nudge(); sendState(); } }, rest = RELAY ? 120 - (Date.now() - sentAt) : 0;
    if (rest > 0) NET.wait(go, rest); else Promise.resolve().then(go);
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
      waiting: w ? { kind: w.kind, foe: w.foe, ts: w.ts, opts: w.opts, u: w.u && w.u.id, ready: w.ready && w.ready.map(function (u) { return u.id; }) } : null,
      modal: m ? { title: m.title, body: m.body, cls: m.cls, pick: m.pick, who: m.who, passed: m.passed, n: m.n, limit: m.limit,
        opts: m.opts.map(function (o) { return { label: o.label, text: o.text, dim: o.dim, off: o.off, who: o.who, on: o.on, z: o.z, none: o.v === null || o.v === 0 }; }) } : null,
      push: p ? { t: p.t, from: p.from, opts: p.opts, title: p.title, optional: p.optional, go: p.go, who: p.who } : null,
      undoL: A.inTurnUndo() ? A.undoLabel() : null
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
    var fight = inFight(), keys = fight ? [] : partyKeys(), camp = fight ? null : A.CAMP.lobby(), enc = fight || camp && !camp.fight ? null : A.encounter(UI.setup.enc, UI.setup.map);
    var fam = {}; keys.forEach(function (k) { fam[HEROES[k].base || k] = 1; });
    var qs = Math.max(1, Math.min(3, +UI.setup.qsTier || 1)), shut = !!A.CAMP.arena.run(); // an arena run keeps the party it started with
    return {
      fight: fight, camp: camp, enc: fight ? G().enc.name : enc ? enc.name : "", text: fight || !enc ? "" : enc.text,
      party: fight ? heroUnits().map(function (u) { return brief(u.key, u.ctrl, u.pid || HOST); }) : keys.map(function (k) { return brief(k, UI.setup.party[k], NET.seat(k)); }),
      spare: fight || shut || keys.length >= MAX ? [] : A.templateKeys().filter(function (k) { return (HEROES[k].T || 1) === qs && !fam[HEROES[k].base || k]; }).map(function (k) { return brief(k, "off", HOST); }),
      room: !fight && !shut && keys.length < MAX, shut: shut, gm: (fight ? G().gm : UI.setup.gm) || ""
    };
  }
  function sendState() {
    if (!ready || !Object.keys(players).some(function (p) { return p !== HOST && players[p].on; })) { fxOut = []; lastState = ""; lastLog = null; return; }
    var own = A.roster(), list = {};
    partyKeys().concat(inFight() ? heroUnits().map(function (u) { return u.key; }) : []).forEach(function (k) { if (A.isCustom(k)) list[k] = shown(k, netHeroes[k] || A.CAMP.arena.snapOf(k) || own[k.slice(2)]); });
    var hs = JSON.stringify(list);
    if (hs !== lastHeroes) { lastHeroes = hs; link.send({ k: "heroes", list: list }); }
    var st = { players: players, lobby: lobby(), fight: inFight() ? packFight(G()) : null };
    st.bags = A.BAG.share(st.lobby.party.map(function (h) { return h.key; }), !!st.lobby.gm && st.lobby.gm !== HOST);
    var s = JSON.stringify(st), log = st.fight ? packLog(G().log) : null;
    var gmId = st.lobby.gm, notes = gmId && gmId !== HOST && UI.setup.camp ? A.CAMP.notes() : "", cards = gmId && gmId !== HOST && UI.setup.camp ? A.CAMP.cards() : [], nk = gmId + "|" + notes + JSON.stringify(cards);
    if (nk !== lastNotes) { lastNotes = nk; if (gmId && gmId !== HOST) link.send({ k: "notes", text: notes, cards: cards }, gmId); }
    var hs2 = JSON.stringify(UI.setup.camp ? A.CAMP.handouts() : []);
    var cl = JSON.stringify(A.CAMP.callView());
    if (cl !== lastCall) { lastCall = cl; link.send({ k: "call", call: JSON.parse(cl) }); }
    if (hs2 !== lastHands) { lastHands = hs2; link.send({ k: "hands", list: JSON.parse(hs2) }); }
    sendPics(JSON.parse(hs2), ""); if (gmId && gmId !== HOST) sendPics(cards, gmId);
    if (s === lastState && !fxOut.length && !(log && log.add.length)) return;
    lastState = s; if (!st.fight) lastLog = null;
    st.k = "state"; st.log = log; st.fx = fxOut; fxOut = [];
    link.send(st);
    sendKeep();
  }
  // the pictures on what they've been shown, each once
  function sendPics(list, to) {
    list.forEach(function (c) {
      var id = c.pic, k = to + "|" + id, on = link; if (!id || picsSent[k] || picsSent["|" + id]) return;
      picsSent[k] = 1; var sent = picsSent;
      PICS.get(id).then(function (url) { if (url && link === on && ready && picsSent === sent) link.send({ k: "pic", id: id, url: url }, to || undefined); });
    });
  }
  // what a guest needs to take over
  var KEPT = ["party", "wounds", "halo", "scars", "scarred", "seen", "debt", "kiss", "packs", "oath", "mounts", "soul", "hp", "xp", "gave", "lieut", "mode", "enc", "lastEnc", "qsTier", "fb", "netLimit", "gm", "tier", "camp", "hideFoes"];
  function sendKeep() {
    if (!RELAY || !altId) return;
    var f = inFight() && !G().over ? A.saved() : null, setup = {};
    KEPT.forEach(function (k) { if (UI.setup[k] !== undefined) setup[k] = k === "camp" ? A.CAMP.lent(UI.setup[k]) : UI.setup[k]; });
    var m = { k: "keep", alt: altId, seats: seats, setup: setup, fight: f }, s = JSON.stringify(m);
    if (s !== lastKeep) { lastKeep = s; link.send(m); }
  }

  // ------------------------------------------------------------ slow or missing players
  // Questions someone is asked outside their own turn have a time limit: after it, "Let it happen".
  var askN = 0, slow = {}, SLOW_MS = 60000;
  function limit() { return UI.setup.netLimit === undefined ? 30 : +UI.setup.netLimit; }
  function guestsHere() { return Object.keys(players).some(function (p) { return p !== HOST && players[p].on; }); }
  NET.asked = function (m) {
    var t = G() && G().turn, lim = limit();
    m.n = ++askN;
    if (!lim || !guestsHere() || !m.opts.some(function (o) { return o.v === null; }) || t && t.u && m.who.indexOf(t.u.id) >= 0 || m.cls === "kp-mscar") return;
    m.limit = lim;
    NET.wait(function () { if (UI.modal === m && NET.host) { A.log("info", "Nobody answered in time."); m.resolve(null); } }, lim * 1000);
  };
  // Who plays a guest's heroes: "" they do, "host" the host does, "ai" the computer does.
  function setMode(p, mode) {
    if (!players[p]) return;
    players[p].mode = mode || undefined;
    heroesOf(p).forEach(function (u) {
      if (mode === "ai" && u.ctrl === "me") { u.ctrl = "ai"; u.stood = 1; }
      else if (mode !== "ai" && u.stood) { u.ctrl = "me"; delete u.stood; }
    });
    UI.pending = null; saveRoom();
  }
  // Give a hero, or "foes", to someone: a player's id, or "ai" for the computer.
  function assign(key, to) {
    var ai = to === "ai", who = ai ? "The computer" : NET.name(to);
    if (!ai && to !== HOST && !players[to]) return;
    if (key === "foes") {
      UI.setup.gm = ai ? "" : to;
      if (inFight()) { G().gm = UI.setup.gm; A.log("info", esc(who) + " runs the foes now."); }
    } else {
      UI.setup.party[key] = ai ? "ai" : "me";
      if (ai || to === HOST) delete seats[key]; else seats[key] = to;
      if (inFight()) heroUnits().forEach(function (u) {
        if (u.key !== key) return;
        u.pid = seats[key] || null; u.ctrl = ai ? "ai" : "me"; delete u.stood;
        if (!ai && players[to] && players[to].mode === "ai") { u.ctrl = "ai"; u.stood = 1; }
        A.log("info", esc(who) + " plays " + A.nm(u) + " now.");
      });
    }
    UI.pending = null; A.saveSetup(); saveRoom();
  }
  // the computer plays this one: its own, or handed over in the middle of a turn or a question
  function auto(id) { var u = A.byId(id), o = u && u.owner ? A.byId(u.owner) || u : u; return !!(o && (o.side === "pc" ? o.ctrl === "ai" : !A.gmRuns(o))); }
  // answer or play on for heroes the computer has just been given
  function nudge() {
    var g = G(), m = UI.modal, p = UI.pushPick, w = g && g.waiting;
    if (!inFight() || g.over) return;
    if (m) {
      if (!m.who.some(auto)) return;
      m.who.forEach(function (id) { if (auto(id)) m.passed[id] = 1; });
      if (m.who.some(function (id) { return !m.passed[id]; })) return;
      var o = m.opts.filter(function (x) { return x.v === null; })[0] || m.opts.filter(function (x) { return !x.off; })[0];
      m.resolve(o ? o.v : null);
      return;
    }
    if (p) {
      if (auto(p.who[0])) { var c = p.go ? null : A.awayCell(A.byId(p.t), A.byId(p.from), true); p.resolve(c && p.opts.indexOf(c.c) >= 0 ? c.c : p.optional ? null : p.opts[0]); }
      return;
    }
    if (!w || g.busy) return;
    if (w.foe) { if (!A.gmRuns(w.ready[0])) { w.resolve(A.nextFoe(w.ready)); return; } }
    else if (w.kind === "foe") { if (!A.gmRuns(w.u)) { w.resolve("auto"); return; } }
    else if (w.kind === "choose") { if (!w.ready.some(function (u) { return u.ctrl === "me"; })) w.resolve(w.ready[0]); return; }
    var on = w.u || w.ready[0];
    if (w.u && auto(w.u.id)) { g.turn.handed = true; w.resolve(); return; }
    // a turn that isn't moving: offer the host to step in
    var who = A.pidOf(on), key = fightNo + "|" + g.turnNo + "|" + on.id + "|" + g.log.length;
    if (who === HOST || slow.key === key) return;
    slow = { key: key };
    NET.wait(function () { if (slow.key === key && NET.host && G() === g && g.waiting === w && !UI.netMenu) { UI.netMenu = who; A.render(); } }, SLOW_MS);
  }
  function resend() { lastState = ""; NET.changed(); }

  function fromGuest(from, m) {
    if (m.k === "hello") {
      // those who came, took nobody and left don't stay on the list
      Object.keys(players).forEach(function (p) { if (p !== HOST && !players[p].on && !Object.keys(seats).some(function (k) { return seats[k] === p; }) && UI.setup.gm !== p && !runsFoes(p)) delete players[p]; });
      if (players[from] && !players[from].on) setMode(from, ""); // back from being away: their heroes are theirs again
      players[from] = { name: cleanName(m.name) || "Friend", on: true, mode: players[from] && players[from].mode };
      if (UI.netMenu === from) UI.netMenu = null;
      afresh(); saveRoom(); A.render(); return;
    }
    var p = players[from];
    if (!p) return;
    if (m.k === "bye") { p.on = false; if (busyWith(from)) UI.netMenu = from; A.render(); return; }
    if (m.k === "back") { setMode(from, ""); if (UI.netMenu === from) UI.netMenu = null; A.render(); resend(); return; }
    p.on = true;
    if (m.k === "sit") { var no = sit(from, m); if (no) link.send({ k: "note", text: no }, from); saveRoom(); A.render(); resend(); return; }
    if (m.k === "gm") { // the empty seat is anyone's before the fight; giving it back is always fine
      if (m.on ? !UI.setup.gm && !inFight() : (inFight() ? G().gm : UI.setup.gm) === from) assign("foes", m.on ? from : "ai");
      A.render(); resend(); return;
    }
    if (m.k === "call") { A.CAMP.callOp(m.m && typeof m.m === "object" ? m.m : {}, (inFight() ? G().gm : UI.setup.gm) === from, !!UI.call && seats[UI.call.who] === from); A.render(); resend(); return; }
    if (m.k === "tale") { if (!inFight()) A.CAMP.crewDo(from, m.m && typeof m.m === "object" ? m.m : {}); A.render(); resend(); return; }
    if (m.k === "gmshow") { if ((inFight() ? G().gm : UI.setup.gm) === from) A.CAMP.show(String(m.id), !!m.on); A.render(); resend(); return; }
    if (m.k === "bag") { // the hero you play, or the award panel if you run the foes
      var b = m.m && typeof m.m === "object" ? m.m : {}, gm = (inFight() ? G().gm : UI.setup.gm) === from, no2 = "";
      if (b.op === "award" || b.op === "undo" ? gm : b.op !== "found" && seats[String(b.k)] === from) no2 = A.BAG.op(b);
      if (no2) link.send({ k: "note", text: no2 }, from);
      A.render(); resend(); return;
    }
    if (m.k === "arena") { // XP spent on a hero they play, or ready for the next battle
      var no3 = inFight() ? "The battle had already started, so nothing was " + (m.op === "sell" ? "sold" : "bought") + ". The " + (m.op === "sell" ? "item is" : m.op === "buy" || m.op === "tags" ? "guilders are" : "XP is") + " still there." : A.CAMP.arena.fromFriend(from, m, function (x) { x.k = "arena"; link.send(x, from); });
      if (no3) link.send({ k: "note", text: no3 }, from);
      A.render(); resend(); return;
    }
    if (m.k === "gmtool") { if (inFight() && G().gm === from) { UI.pending = null; A.gmTool(m); } resend(); return; }
    if (m.k === "stand") { stand(from, String(m.key)); saveRoom(); A.render(); resend(); return; }
    if (inFight()) {
      if (m.sel) NET.aims[from] = String(m.sel);
      NET.as = from;
      try { play(m); } catch (e) { console.warn("A guest's move couldn't be played", e); } finally { NET.as = null; }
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
    else if (m.k === "foe") { if (w && w.kind === "foe" && !g.busy) w.resolve(String(m.key), +m.w); }
    else if (m.k === "speed") { if (w && (w.kind === "choose" || act)) A.seoSpeed(+m.to); }
    else if (!act) return;
    else if (m.k === "end") A.endMine(true);
    else if (m.k === "undo") { A.undo(); A.render(); }
    else if (m.k === "gang") A.gangPick(A.byId(m.u));
    else if (m.k === "move") { if (g.enc.Z[m.to] && A.dist(act.pos, m.to) <= 2) A.heroMove(act, { to: +m.to, two: !!m.two }); }
    else if (m.k === "act") {
      var a = A.actionById(m.id), o = Object.assign({}, m.o);
      if (!a || (act.crew ? !a.crew && a.id !== "Sprint" && a.id !== "Bind wound" : a.crew) || a.show && !a.show(act)) return;
      if (o.wager !== undefined) o.wager = Math.max(0, Math.min(act.F, Math.floor(+o.wager) || 0));
      A.exec(m.id, o);
    }
  }
  function cleanHero(h) {
    var s = JSON.stringify(h);
    return !h || typeof h !== "object" || s.length > 200000 ? null : h; // parse() has made it plain text
  }
  // a guest takes a hero: one from the host's party, a spare quick-start one, or their own
  function sit(from, m) {
    var key = String(m.key), own = m.hero ? cleanHero(m.hero) : null;
    if (inFight()) {
      var u = heroUnits().filter(function (x) { return x.key === key; })[0];
      if (!u) return "That hero isn't in this fight.";
      if (A.pidOf(u) !== HOST) return NET.name(A.pidOf(u)) + " is playing " + u.name + ".";
      u.pid = seats[key] = from; u.ctrl = "me"; delete u.stood; UI.setup.party[key] = "me"; UI.pending = null;
      return "";
    }
    if (A.CAMP.arena.run() && (own || partyKeys().indexOf(key) < 0)) return "An arena run keeps the party it started with. Take one of its heroes.";
    if (own) key = "c:" + from + "-" + key.slice(2).replace(/[^\w-]/g, "").slice(0, 60);
    if (!own && !Object.prototype.hasOwnProperty.call(HEROES, key)) return "That hero has gone.";
    if (seats[key] && seats[key] !== from && NET.here(seats[key])) return NET.name(seats[key]) + " has that hero.";
    if (partyKeys().indexOf(key) < 0 && partyKeys().length >= MAX) return "The party is full. Take one of the host's heroes, or ask them to make room.";
    if (own) {
      if (key in netHeroes === false && Object.keys(netHeroes).length >= 12) return "The host has too many heroes on hand.";
      netHeroes[key] = own; A.registerOne(key, own);
      if (!HEROES[key]) { delete netHeroes[key]; return "That hero couldn't be read."; }
      A.CAMP.known(key);
      HEROES[key].net = true;
    }
    UI.setup.party[key] = "me"; seats[key] = from; A.saveSetup();
    return "";
  }
  function stand(from, key) {
    if (seats[key] !== from) return;
    delete seats[key];
    if (inFight()) heroUnits().forEach(function (u) { if (u.key === key) { u.pid = null; if (u.stood) { u.ctrl = "me"; delete u.stood; } } });
    else if (netHeroes[key]) UI.setup.party[key] = "off";
    A.saveSetup();
  }

  // ------------------------------------------------------------ a guest
  var room = null, heroesIn = false, note = "", status = "name", watching = false, encs = {}, seenNo = 0, flash = {};
  var keep = null, brought = {}, awayAt = 0, claim = null, claimNo = "", AWAY_MS = 10000;
  function mine() { try { return JSON.parse(store(sessionStorage, "ksbd-together-" + code) || "null") || {}; } catch (e) { return {}; } }
  function joinRoom(name) {
    var saved = mine(), old = link;
    link = null; if (old) old.close();
    if (RELAY && !ZIP) { status = "old"; A.render(); return; }
    name = cleanName(name) || saved.name || "Friend";
    var id = saved.id || "p" + newKey().slice(0, 12), key = saved.key || newKey();
    store(sessionStorage, "ksbd-together-" + code, JSON.stringify({ id: id, key: key, name: name }));
    store(localStorage, NAME_KEY, name);
    status = "wait"; NET.cut = false;
    var hello = function () { link.send({ k: "hello", name: name }); }, on = {
      open: function (me, here) {
        NET.me = me; NET.cut = false;
        if (here.indexOf(HOST) >= 0) hello(); else hostAway();
        A.render();
      },
      got: fromHost,
      up: function (p) { if (p === HOST) hello(); },
      down: function (p) { if (p === HOST) { hostAway(); A.render(); } },
      lost: function (n) { NET.cut = true; if (status === "wait" && n > 2) status = "far"; A.render(); },
      claimed: function (yes) {
        var k = claim; claim = null;
        if (yes && k) takeOver(k); else { claimNo = "Someone is already hosting."; A.render(); }
      },
      end: function (why) { over(why); }
    };
    link = RELAY ? relayLink(code, key, false, on) : tabLink(code, id, on);
    if (!link) status = "no";
    else if (!RELAY) setTimeout(function () { if (status === "wait") { status = "none"; A.render(); } }, 2500);
    A.render();
  }
  function hostAway() {
    if (status !== "in") { status = "away"; return; }
    if (players[HOST]) players[HOST].on = false;
    awayAt = Date.now(); claimNo = "";
    NET.wait(function () { if (NET.guest && !NET.here(HOST)) A.render(); }, AWAY_MS + 100);
  }
  function askToHost() {
    var k = claim = newKey();
    claimNo = ""; link.claim(k); A.render();
    NET.wait(function () { if (claim === k) { claim = null; claimNo = "That didn't work. Try again."; A.render(); } }, 6000);
  }
  // This guest is the host now. Everyone keeps their heroes: this player's become
  // the host's, and the old host's wait under the name they'd come back with.
  function takeOver(key) {
    var me = NET.me, was = keep.alt, ps = {}, st = {}, f = keep.fight;
    Object.keys(players).forEach(function (p) { if (p !== HOST && p !== me) ps[p] = { name: players[p].name }; });
    ps[was] = { name: NET.name(HOST) }; ps[HOST] = { name: NET.name(me) };
    Object.keys(keep.setup.party || {}).forEach(function (k) {
      var p = keep.seats[k] || (keep.setup.party[k] === "me" ? was : me);
      if (p !== me) st[k] = p;
    });
    if (f) f.units.forEach(function (u) {
      if (u.stood) { u.ctrl = "me"; delete u.stood; }
      if (u.pid === me) u.pid = HOST; else if (u.ctrl === "me" && !u.owner && (u.pid === HOST || !u.pid)) u.pid = was;
    });
    var gm = function (p) { return p === me ? HOST : p === HOST ? was : p || ""; };
    keep.setup.gm = gm(keep.setup.gm); if (f) f.gm = gm(f.gm);
    link.close(); link = null;
    NET.guest = false; status = "name"; watching = false; fightNo = seenNo;
    history.replaceState(null, "", location.pathname); // a reload comes back as the host
    netHeroes = {};
    Object.keys(brought).forEach(function (k) { if (HEROES[k] && !A.CAMP.arena.isKey(k)) { netHeroes[k] = brought[k]; HEROES[k].net = true; } });
    var own = A.CAMP.own();
    Object.assign(UI.setup, keep.setup, { map: "" });
    if (keep.setup.camp) { UI.setup.camp = A.CAMP.cleanRun(keep.setup.camp); PICS.putMany(PICS.held()).catch(function () { /* no storage: they stay until the page closes */ }); UI.setup.campOwn = own; Object.keys(own).forEach(function (f) { if (keep.setup[f] === undefined) delete UI.setup[f]; }); A.CAMP.arena.register(); }
    A.setState(null); UI.screen = "setup"; UI.modal = UI.pushPick = UI.pending = null; keep = null;
    openRoom({ code: code, key: key, players: ps, seats: st });
    if (f) { A.resume(f); A.log("info", esc(NET.name(HOST)) + " is the host now."); A.render(); }
  }
  function over(why) { A.CAMP.arena.cut(); status = why; NET.on = NET.cut = false; UI.screen = "together"; UI.modal = UI.pushPick = UI.pending = null; A.render(); }
  function fromHost(from, m) {
    if (from !== HOST) return;
    if (m.k === "closed") over("closed");
    else if (m.k === "note") { note = String(m.text); A.render(); }
    else if (m.k === "arena") { note = ""; A.CAMP.arena.fromHost(m); }
    else if (m.k === "pic") PICS.hold(m.id, m.url);
    else if (m.k === "notes") { gmNotes = String(m.text || ""); gmCards = Array.isArray(m.cards) ? m.cards : []; A.render(); }
    else if (m.k === "call") { UI.call = m.call && typeof m.call === "object" ? m.call : null; if (UI.call && !UI.call.end && UI.screen === "play") UI.tools = false; A.render(); }
    else if (m.k === "hands") {
      var had = hands; hands = (Array.isArray(m.list) ? m.list : []).slice(0, 60);
      // a new one opens over the fight; those shown before this player came don't
      var more = had && UI.screen === "play" ? hands.filter(function (c) { return !had.some(function (x) { return x.id === c.id; }); }) : [];
      if (more.length) { UI.hand = String(more[more.length - 1].id); UI.tools = false; }
      A.render();
    }
    else if (m.k === "heroes") {
      Object.keys(m.list).forEach(function (k) { if (m.list[k] && /^c:[\w-]+$/.test(k)) A.registerOne(k, m.list[k]); });
      brought = m.list; A.registerGen(); heroesIn = true;
    }
    else if (m.k === "keep") keep = m.setup && m.seats && /^p[a-f0-9]{12}$/.test(m.alt) ? m : null;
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
    A.BAG.arrive(m.bags, NET.me, room.party.filter(function (h) { return h.pid === NET.me; }).map(function (h) { return h.key; }), room.gm === NET.me);
    if (!f) A.BAG.regear(); else if (A.BAG.wore(f.units.map(function (x) { return x[0]; }))) A.registerGen();
    if (!f) { A.setState(null); UI.screen = "together"; UI.modal = UI.pushPick = UI.pending = null; watching = false; A.render(); return; }
    if (A.CAMP.arena.cut()) note = "The host opened the gate while you were choosing, so nothing was bought. The XP is still there.";
    var fresh = f.no !== seenNo || !old;
    if (m.log.keep && !old) return; // a piece of a log we never had: the full one is on its way
    if (fresh) { seenNo = f.no; UI.sel = UI.card = UI.sheet = UI.rangeFrom = null; UI.pending = null; flash = {}; }
    else (m.fx || []).forEach(function (e) { A.fx(e[0], e[1]); }); // before the change, while the fallen are still on the map
    A.lend(f.rest.mons);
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
    g.waiting = w ? { kind: w.kind, foe: w.foe, ts: w.ts, opts: w.opts, u: at[w.u], ready: (w.ready || []).map(function (id) { return at[id]; }), resolve: function (u) { NET.act({ k: "choose", u: u.id }); } } : null;
    A.setState(g);
    UI.modal = f.modal && Object.assign(f.modal, { opts: f.modal.opts.map(function (o) { o.v = o.none ? null : 1; return o; }) });
    UI.pushPick = f.push;
    var mine = A.myWait();
    if (!mine || mine.kind !== "act" || g.busy) UI.pending = null;
    else A.aimFirst(mine.u);
    if (!mine || mine.kind !== "foe") UI.gm = null; else A.gmAim(mine);
    UI.screen = watching || g.units.some(function (u) { return u.pid === NET.me; }) || g.gm === NET.me ? "play" : "together";
    A.render();
  }
  // Send what was tapped. Until the host answers there's nothing to tap here.
  NET.act = function (m) {
    link.send(m);
    G().waiting = null; UI.modal = UI.pushPick = UI.pending = UI.gm = null;
    A.render();
  };
  NET.bag = function (m) { note = ""; link.send({ k: "bag", m: m }); };
  // between battles a friend hears what the host does; in one, G.tune says
  NET.tune = function () { var a = room && !room.fight && room.camp && room.camp.arena; return a && a.music || null; };
  NET.arena = function (m) { note = ""; m.k = "arena"; link.send(m); };
  NET.tale = function (m) { note = ""; link.send({ k: "tale", m: m }); };
  NET.gmNotes = function () { return gmNotes; };
  NET.gmCards = function () { return gmCards; };
  NET.hands = function () { return hands || []; };
  NET.call = function (m) { link.send({ k: "call", m: m }); };
  NET.runsFoes = function () { return !!room && room.gm === NET.me; };
  NET.playsKey = function (k) { return !!room && room.party.some(function (h) { return h.key === k && h.pid === NET.me; }); };
  NET.roomKeys = function () { return room ? room.party.map(function (h) { return h.key; }) : []; };
  NET.show = function (id, on) { link.send({ k: "gmshow", id: id, on: on }); };
  NET.leave = function () { if (link) { link.send({ k: "bye" }); link.close(); } store(sessionStorage, "ksbd-together-" + code, "null"); link = null; location.href = location.pathname; };

  // ------------------------------------------------------------ screens
  NET.setupHtml = function () {
    var out = '<h3 id="kp-together">Play with friends</h3>';
    if (!NET.host) {
      return out + '<p class="kp-hint">Share this fight, and let each player run their own hero' + (RELAY ? " on their own phone or computer. You open a room and send your friends the link.</p>" : '. <b>First version:</b> it only works between tabs of this browser for now, so you can try it out. Playing from different phones comes next.</p>') +
        (UI.netNote ? '<p class="kp-bad">' + esc(UI.netNote) + "</p>" : "") + '<div class="kp-row"><button type="button" class="kp-btn" data-net="open">Open a room</button>' + (savedRoom() ? ' <button type="button" class="kp-btn" data-net="reopen">Go back to room ' + esc(savedRoom().code) + "</button>" : "") + "</div>";
    }
    var url = location.origin + location.pathname + "?join=" + code, ps = Object.keys(players).filter(function (p) { return p !== HOST; });
    return out + '<div class="kp-netroom"><p><span>Room <b class="kp-netcode">' + esc(code) + '</b> ' + (ready ? "is open." : "is opening…") + (NET.cut ? ' <span class="kp-bad">Connection lost. Trying again…</span>' : "") + "</span> " +
      (!RELAY ? '<a class="kp-btn kp-sm" href="' + esc(url) + '" target="_blank" rel="noopener">Join in a second tab ↗</a>' : navigator.share ? '<button type="button" class="kp-btn kp-main kp-sm" data-net="share" data-url="' + esc(url) + '">Send the link</button>' : "") + ' <button type="button" class="kp-btn kp-sm" data-net="copy" data-url="' + esc(url) + '">Copy the link</button> <button type="button" class="kp-btn kp-sm" data-net="close">Close the room</button></p>' +
      (ps.length ? "<ul>" + ps.map(function (p) {
        var hs = partyKeys().filter(function (k) { return seats[k] === p; }).map(function (k) { return HEROES[k].name; });
        if (UI.setup.gm === p) hs.push("the foes");
        return "<li><b>" + esc(NET.name(p)) + "</b>" + (NET.here(p) ? hs.length ? ": " + esc(hs.join(", ")) : ": picking a hero" : " has left") + "</li>";
      }).join("") + "</ul>" : '<p class="kp-hint">Nobody has joined yet.</p>') +
      (ps.some(NET.here) && partyKeys().length ? "<h4>Who plays who</h4>" + whoHtml() : "") +
      '<p class="kp-hint">Set up the party and the fight as usual, then start. Your friends pick heroes from your party or bring their own, and you play the rest. ' + (RELAY ? "Keep this page open and in front: the fight runs here, and waits while you're away. If you drop out, a friend can take over. Anyone with the link can join." : "Keep this tab open: the fight runs here.") + '</p>' +
      '<div class="kp-row kp-mode"><span>Time to answer when a foe attacks</span>' + [[0, "No limit"], [20, "20 s"], [30, "30 s"], [60, "60 s"]].map(function (o) { return '<button type="button" class="kp-btn kp-sm' + (limit() === o[0] ? " kp-on" : "") + '" data-net="limit" data-v="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div></div>";
  };
  function heroCard(h, btns, who) {
    return '<div class="kp-hero kp-netcard">' + (h.key ? A.heroPic(h.key) : A.ICON.img(h.icon, "kp-lobbypic")) + '<div><b>' + esc(h.name) + "</b>, " + esc(h.title || h.disc) + ' <span class="kp-pill">Tier ' + A.ROMAN[h.T || h.tier || 1] + "</span>" + (who ? ' <span class="kp-pill">' + who + "</span>" : "") + '<p class="kp-hint">' + esc(h.disc) + " · " + esc(h.path) + ' Path</p></div><div class="kp-row">' + btns + "</div></div>";
  }
  function guestHtml() {
    var leave = '<div class="kp-row"><button type="button" class="kp-btn kp-sm" data-net="leave">Leave</button></div>';
    var say = { wait: "Looking for room " + esc(code) + "…", no: "This browser can't link tabs.", closed: "The host has closed the room.",
      old: "This browser is too old for online play. Update it and try again.", full: "Room " + esc(code) + " is full.", replaced: "You're in this fight in another tab or window.",
      away: "The host isn't here right now. You'll join as soon as they're back.", far: "Can't get through to the room. Check your connection. Still trying…",
      none: RELAY ? "Room " + esc(code) + " isn't open. Check the link with whoever sent it." : "Room " + esc(code) + " isn't open. For now, both tabs have to be in the same browser, and the host's tab has to stay open." }[status];
    if (status === "name") {
      return "<h3>Join a shared fight</h3><p>Room <b>" + esc(code) + '</b></p><div class="kp-row"><label>Your name <input type="text" class="kp-netname" maxlength="20" value="' + esc(cleanName(store(localStorage, NAME_KEY))) + '"></label><button type="button" class="kp-btn kp-main" data-net="join">Join</button></div>';
    }
    if (say) return "<h3>Shared fight</h3><p>" + say + "</p>" + (/^(none|full|replaced)$/.test(status) ? '<div class="kp-row"><button type="button" class="kp-btn" data-net="retry">Try again</button></div>' : "") + leave;
    var L = room, arena = !L.fight && L.camp && L.camp.arena, party = L.party.map(function (h) {
      var mine = h.pid === NET.me, free = !NET.here(h.pid) || h.pid === HOST;
      return heroCard(h, mine ? '<button type="button" class="kp-btn kp-sm kp-on" data-net="stand" data-key="' + esc(h.key) + '">Yours: give back</button>' + (L.fight ? "" : A.BAG.pill(h.key) + (arena ? A.CAMP.arena.guestHero(arena, h.key) : "")) : free ? '<button type="button" class="kp-btn kp-sm" data-net="sit" data-key="' + esc(h.key) + '">Play them</button>' : "",
        mine ? "You" : h.ctrl === "ai" ? "Computer" : esc(NET.name(free ? HOST : h.pid)));
    }).join("");
    var C = L.camp, out = '<div class="kpc">' + A.CAMP.callHtml() + (C && L.gm === NET.me ? A.CAMP.callForm() : "") + "</div>" + (C && C.crew ? A.CAMP.friendHtml(C) : C ? '<div class="kpc"><p class="kp-hint">' + esc(C.name) + " · " + esc(C.at) + '</p><h2 class="kpc-title">' + esc(C.title) + '</h2><div class="kpc-prose">' + String(C.text).split(/\n+/).map(function (t) { return t.trim() ? "<p>" + esc(t) + "</p>" : ""; }).join("") + "</div>" +
        (C.map ? A.CAMP.mapHtml(C.map) + '<h3 class="kpd-name">' + esc(C.room) + '</h3><div class="kpc-prose">' + String(C.said).split(/\n+/).map(function (t) { return t.trim() ? "<p>" + esc(t) + "</p>" : ""; }).join("") + "</div>" : "") + A.CAMP.notesHtml(L.gm === NET.me ? gmNotes : "", L.gm === NET.me ? A.CAMP.cardsHtml(gmCards) : "") + A.CAMP.handsHtml(NET.hands()) +
        ((C.ways || []).length ? "<p><b>Choose together:</b></p><ul>" + C.ways.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
        (C.check ? "<p><b>" + esc(C.check.what) + ".</b>" + (C.check.who ? " " + esc(C.check.who) + (C.check.end ? " tried it." : " tries it with " + (+C.check.n || 1) + (+C.check.n === 1 ? " die." : " dice.")) : "") + "</p>" + (C.check.end ? A.CAMP.diceHtml({ dice: C.check.dice.map(Number) }) + '<p role="status"><b>' + esc(C.check.end) + '.</b></p><div class="kpc-prose"><p>' + esc(C.check.text) + "</p></div>" : "") : "") +
        (C.find ? "<p><b>💰 " + esc(C.find) + ".</b></p>" : "") + A.CAMP.bagHtml((C.bag || []).slice(0, 60), false, Array.isArray(C.ranks) ? C.ranks : []) + "</div>" : "") +
      (C && !C.fight ? "" : "<h3>" + (L.fight ? "A fight is under way: " : "Next fight: ") + esc(L.enc) + "</h3>" + (L.text ? "<p>" + esc(L.text) + "</p>" : "")) +
      (C && C.tier ? '<p class="kp-hint">Everyone climbs a Tier here. If you brought your own character, raise them in the character creator, then give them back and bring them again.</p>' : "") + (note ? '<p class="kp-bad" role="alert">' + esc(note) + "</p>" : "") +
      "<h4>The party</h4><p class=\"kp-hint\">Pick who you play. You can take more than one.</p><div class=\"kp-heroes\">" + party + "</div>" + (arena ? A.CAMP.arena.guestReady(arena) : "");
    var gm = L.gm === NET.me;
    if (!(C && C.crew) && (L.gm || !L.fight)) out += '<h4>The foes</h4><div class="kp-row"><span>' + (gm ? "You run the foes." : L.gm ? esc(NET.name(L.gm)) + " runs the foes." : "The computer runs the foes.") + "</span>" +
      (gm ? A.BAG.awardBtn() + '<button type="button" class="kp-btn kp-sm kp-on" data-net="gm">Yours: give back</button>' : L.gm ? "" : '<button type="button" class="kp-btn kp-sm" data-net="gm" data-v="1">Run the foes</button>') + "</div>";
    if (L.spare.length) out += '<h4>More quick-start heroes</h4><div class="kp-heroes">' + L.spare.map(function (h) { return heroCard(h, '<button type="button" class="kp-btn kp-sm" data-net="sit" data-key="' + esc(h.key) + '">Play them</button>'); }).join("") + "</div>";
    var own = A.roster(), ids = Object.keys(own).filter(function (id) { return own[id] && own[id].name && !L.party.some(function (h) { return h.key === "c:" + NET.me + "-" + id; }); });
    if (!L.fight && ids.length) {
      out += "<h4>Your characters</h4>" + (L.room ? "" : L.shut ? '<p class="kp-hint">An arena run keeps the party it started with.</p>' : '<p class="kp-hint">The party is full. The host can make room for one of yours.</p>') + '<div class="kp-heroes">' +
        ids.map(function (id) { return heroCard(own[id], L.room ? '<button type="button" class="kp-btn kp-sm" data-net="sit" data-own="1" data-key="c:' + esc(id) + '">Bring them</button>' : ""); }).join("") + "</div>";
    }
    out += '<p class="kp-hint">' + (L.fight ? "Take a hero to step in, or just watch." : arena ? "The host opens the gate." : C ? "The host moves the story on." : "The fight starts when the host starts it.") + "</p>" + (L.fight ? '<div class="kp-row"><button type="button" class="kp-btn" data-net="watch">Watch</button></div>' : "");
    return NET.barHtml() + out + leave;
  }
  NET.draw = function () {
    var body = '<div class="kp-setup">' + guestHtml() + "</div>";
    root.innerHTML = '<div class="kp' + (A.APP ? ' kpa kpa-setup"><header class="kpa-top"><a class="kpa-home" href="' + esc(A.APP_HOME) + '">‹ KSBD</a><b>Shared fight</b></header><div class="kpa-scroll">' + body + "</div>" : '">' + body) + "</div>";
  };
  NET.click = function (ds, el) {
    var k = ds.net;
    if (k === "open") openRoom();
    else if (k === "reopen") reopenRoom();
    else if (k === "share") navigator.share({ title: "Join my fight", url: ds.url }).catch(function () { /* they thought better of it */ });
    else if (k === "close") closeRoom();
    else if (k === "limit") { UI.setup.netLimit = +ds.v; A.saveSetup(); A.render(); }
    else if (k === "who") { UI.netMenu = UI.netMenu === ds.p ? null : ds.p; A.render(); }
    else if (k === "mode") { setMode(ds.p, ds.v); UI.netMenu = null; A.render(); resend(); }
    else if (k === "whos") { UI.netWho = !UI.netWho; A.render(); }
    else if (k === "give") { assign(ds.key, ds.v); A.render(); if (NET.host) resend(); }
    else if (k === "pic") { var by = bringer(ds.key); if (noPics[by]) delete noPics[by]; else noPics[by] = 1; saveRoom(); A.render(); if (NET.host) resend(); }
    else if (k === "gm") link.send({ k: "gm", on: !!ds.v });
    else if (k === "back") link.send({ k: "back" });
    else if (k === "take") askToHost();
    else if (k === "copy") {
      if (navigator.clipboard) navigator.clipboard.writeText(ds.url).then(function () { el.textContent = "Copied"; }, function () { el.textContent = "Couldn't copy"; });
    }
    else if (k === "join") joinRoom(root.querySelector(".kp-netname").value);
    else if (k === "retry") joinRoom("");
    else if (k === "leave") NET.leave();
    else if (k === "watch") { watching = true; UI.screen = "play"; A.render(); }
    else if (k === "stand") { note = ""; link.send({ k: "stand", key: ds.key }); }
    else if (k === "sit") {
      note = "";
      var id = ds.key.slice(2), own = ds.own ? A.roster()[id] : null;
      link.send({ k: "sit", key: ds.key, hero: own || undefined });
    }
  };
  root.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target.classList.contains("kp-netname")) { ev.preventDefault(); joinRoom(ev.target.value); } });

  // online, the relay notices who has gone, and a page put aside may well be back
  window.addEventListener("pagehide", function () { if (RELAY) saveRoom(); else if (link) link.send(NET.host ? { k: "closed" } : { k: "bye" }); });
  window.addEventListener("pageshow", function (ev) { if (ev.persisted && NET.guest && link) joinRoom(""); });

  var want = /[?&]join=([A-Za-z0-9]{4,8})\b/.exec(location.search);
  if (want) {
    code = want[1].toUpperCase(); NET.guest = true;
    // a reload walks straight back in
    if (mine().name) setTimeout(function () { joinRoom(""); }, 0);
  }
  else if (savedRoom() && store(sessionStorage, ROOM_KEY) === JSON.stringify(savedRoom().code)) setTimeout(reopenRoom, 0);
};
