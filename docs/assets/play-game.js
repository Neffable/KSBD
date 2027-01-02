/* KSBD play mode: the look of the full-screen app (docs/app/).
 *
 * play.js runs the fights and writes the screens; this turns them into a game:
 * a title screen, a menu in the fight, party and fight select in steps, drawn
 * icons for the emoji and a crest for every character. It's loaded before
 * play.js, which calls it through its GAME object, and only by the app: the
 * rules page doesn't have it. The styles are in play-game.css, the icons in
 * play-icons.js (made by tools/play-icons/make.js).
 */
window.KSBDGame = (function () {
  "use strict";
  var IC = window.KSBDIcons, A = null, root = null, UI = null;
  var S = { tab: "party", menu: false, toTitle: false, open: {}, banner: "" };

  // ------------------------------------------------------------ icons
  var sprite = document.createElement("div");
  sprite.hidden = true;
  sprite.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg">' + Object.keys(IC.body).map(function (n) { return '<symbol id="kg-' + n + '" viewBox="0 0 512 512">' + IC.body[n] + "</symbol>"; }).join("") + "</svg>";
  document.body.appendChild(sprite);
  function icon(name, cls) { return '<svg class="kg-i kg-i-' + name + (cls ? " " + cls : "") + '" aria-hidden="true" focusable="false"><use href="#kg-' + name + '"/></svg>'; }
  function ui(k, cls) { return icon(IC.ui[k], cls); }
  // the badges on a token draw their icon from CSS
  ["flame", IC.emoji["✦"], "shield"].forEach(function (n, i) {
    document.documentElement.style.setProperty(["--kg-flame", "--kg-halo", "--kg-guard"][i], 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' + IC.body[n] + "</svg>") + '")');
  });
  var EMO = new RegExp("(" + Object.keys(IC.emoji).join("|") + ")\\uFE0F?", "gu"), FEA = new RegExp("(" + Object.keys(IC.feat).join("|") + ")", "g");
  function swap(el) {
    if (el.nodeType === 3) return swapText(el);
    if (el.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|svg|SELECT)$/.test(el.tagName)) return;
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [], n;
    while ((n = w.nextNode())) list.push(n);
    list.forEach(swapText);
  }
  function swapText(t) {
    var p = t.parentNode, s = t.nodeValue;
    if (!p || !/[^\u0000-\u024f]/.test(s) || p.closest("svg, select, textarea, script, style")) return;
    var feat = p.closest(".kp-feat, .kp-gi"), re = feat ? FEA : EMO, map = feat ? IC.feat : IC.emoji;
    re.lastIndex = 0;
    if (!re.test(s) || s === "◆" && p.classList.contains("kp-li")) return; // in the log a ◆ only marks a hero's line
    re.lastIndex = 0;
    var span = document.createElement("span"), last = 0, m;
    span.className = "kg-t";
    while ((m = re.exec(s))) {
      span.appendChild(document.createTextNode(s.slice(last, m.index)));
      span.insertAdjacentHTML("beforeend", icon(map[m[1]]));
      last = m.index + m[0].length;
    }
    span.appendChild(document.createTextNode(s.slice(last)));
    p.replaceChild(span, t);
  }

  // ------------------------------------------------------------ crests
  function heroCrest(h, key) {
    if (h && h.icon && IC.body[h.icon]) return h.icon; // picked in the builder
    var base = String((h && h.base) || key || "").replace(/\d+$/, "");
    return IC.hero[base] || (h && IC.disc[h.disc]) || "crossed-swords";
  }
  function foeCrest(f) {
    var n = String(f.look || f.name).toLowerCase();
    for (var i = 0; i < IC.foe.length; i++) if (new RegExp("\\b(" + IC.foe[i][0] + ")").test(n)) return IC.foe[i][1];
    return IC.role[f.role] || "death-skull";
  }
  function crest(u) {
    if (u.crew || u.lieut) return "brass-knuckles";
    return u.side === "pc" ? heroCrest(A.HEROES[u.key] || { disc: u.disc }, u.tpl || u.key) : foeCrest(u.def || u);
  }
  // a hero outside a fight: their own picture, or their crest
  function heroPic(k) { return A.ownPic(k, "kp-facepic kp-ownpic") || icon(heroCrest(A.HEROES[k], k), "kg-crest"); }
  // inside a character's disc: the crest, with a mob's bodies or its number when there are several alike
  // (or the picture of a model picked for it)
  function face(u, text, pic) {
    var no = /\s(\d+)$/.exec(u.name || "");
    return (pic || icon(crest(u), "kg-crest")) + (u.kind === "mob" ? '<span class="kg-n">' + u.bodies + "</span>" : no ? '<span class="kg-n kg-no">' + no[1] + "</span>" : "");
  }

  // ------------------------------------------------------------ the title screen
  // the introduction and the list of lessons, behind Tutorial (play-intro.js)
  var INTRO = null;
  // the patch notes, behind their own button (play-notes.js)
  var NOTES = null;
  // the Feedback screen, from here and from a fight's menu (play-feedback.js)
  var FEEDBACK = null;
  var CAN_FULL = !!(document.documentElement.requestFullscreen && document.fullscreenEnabled);
  function standalone() { return !!(navigator.standalone || window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches); }
  function item(attrs, ic, label, note, main) {
    return '<button type="button" class="kg-item' + (main ? " kg-main" : "") + '" ' + attrs + ">" + ui(ic) + "<span><b>" + label + "</b>" + (note ? "<small>" + note + "</small>" : "") + "</span></button>";
  }
  function link(href, ic, label, note) {
    return '<a class="kg-item" href="' + A.esc(href) + '">' + ui(ic) + "<span><b>" + label + "</b><small>" + note + "</small></span></a>";
  }
  // The app opens on the Wheel seen from its side, with no menu and no message, until a click, tap or key tips
  // it over and brings the menu (S.gate; S.tipped: when). That press is also what lets a browser play the music
  // (play.js wakes the sound). It's skipped on the way back from the app's other pages, and once something's been pressed.
  function arrive() {
    var ac = A.audio(), nav = (performance.getEntriesByType("navigation")[0] || {}).type, ua = navigator.userActivation;
    if (ac && ac.state !== "running") try { ac.resume().catch(function () { /* not yet */ }); } catch (e) { /* no audio */ }
    S.gate = !(ua && ua.hasBeenActive || nav === "back_forward" || nav !== "reload" && document.referrer.indexOf(new URL(".", location.href).href) === 0);
    if (!S.gate) return;
    // our own tests that aren't about the opening run in a browser that allows sound, and go straight in
    if (navigator.webdriver && ac) { if (ac.state === "running") { S.gate = false; return; } ac.addEventListener("statechange", function () { if (ac.state === "running") open(); }); }
    window.addEventListener("keydown", function (ev) {
      // these don't count as a key press to the browser
      if (!S.gate || UI.screen !== "title" || /^(Escape|Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn)$/.test(ev.key) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      ev.preventDefault(); open();
      var b = root.querySelector(".kg-items .kg-item"); if (b) b.focus();
    });
  }
  function open() { if (!S.gate) return; S.gate = false; S.tipped = performance.now(); if (UI.screen === "title") A.render(); }
  function title() {
    if (S.gate === undefined) arrive();
    var lesson = S.learn && !S.gate, notes = S.notes && !S.gate;
    UI.arenaPick = false; A.CAMP.leave(); // the title screen is where one-off fights start
    var sv = A.saved(), enc = null;
    try { enc = sv && (sv.built || A.encOf(sv.enc)); } catch (e) { /* a fight that no longer exists */ }
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent), fresh = INTRO.fresh(), first = !enc && (fresh || !INTRO.learned());
    S.menu = false;
    var back = root.querySelector(".kg-title");
    root.innerHTML = '<div class="kp kpa kg-title' + (back ? "" : " kg-new") + (S.gate ? " kg-gate" : "") + '"><canvas class="kg-wheel" aria-hidden="true"></canvas><canvas class="kg-embers" aria-hidden="true"></canvas>' +
      (lesson ? '<div class="ki-wrap"><section class="ki-card" aria-label="Tutorials">' + INTRO.html() + "</section></div>" :
      notes ? '<div class="ki-wrap kn-wrap"><section class="ki-card" aria-label="Patch notes">' + NOTES.html() + "</section></div>" :
      '<div class="kg-tbody"><h1 aria-label="Kill Six Billion Demons">' + (window.KSBDTitle || "Kill Six Billion Demons") + '</h1><p class="kg-sub">Fights for the fan-made tabletop game</p>' +
      '<nav class="kg-items" aria-label="Main menu">' +
        (enc ? item('data-cmd="resume"', "resume", "Continue", A.esc(enc.name) + ", round " + sv.round, true) : "") +
        item('data-game="learn"', "learn", "Tutorial", first ? fresh ? "The game in two minutes" : "Learn to fight, make a hero" : "", first) +
        item('data-game="new"', "play", enc ? "New fight" : "Fight", enc ? "" : "Pick a party and a fight", !enc && !first) +
        item('data-arena="open"', "win", "Arena", A.esc(A.CAMP.arena.note())) +
        item('data-camp="list"', "log", "Campaigns", "Fights and story, scene by scene") +
        (root.dataset.creator ? link(root.dataset.creator, "hero", "Character builder", "Make a hero or level one up") : "") +
        item('data-mapset="build"', "map", "Map builder") +
        item('data-mon="open"', "foe", "Enemy builder") +
        (root.dataset.backup ? link(root.dataset.backup, "save", "Back up", "Save or load everything") : "") +
        '<div class="kg-minor">' + (NOTES.any ? '<button type="button" class="kg-notes" data-game="notes" title="Patch notes">' + ui("notes") + "<span>Patch notes</span>" + (NOTES.isNew(fresh) ? '<i class="kn-dot" role="img" aria-label="New"></i>' : "") + "</button>" : "") + '<button type="button" class="kg-notes kg-feedback" data-game="feedback" aria-label="Feedback" title="Feedback">' + ui("feedback") + "<span>Feedback</span></button>" + '<button type="button" class="kg-round" data-game="sound" aria-label="Sound ' + (A.soundOn() ? "on" : "off") + '" title="Sound">' + icon(A.soundOn() ? "speaker" : "speaker-off") + "</button>" +
        (A.musicRow() ? '<button type="button" class="kg-round" data-game="music" aria-label="Music" title="Music" aria-expanded="' + !!S.music + '">' + ui("music") + "</button>" : "") +
        (CAN_FULL && !standalone() ? '<button type="button" class="kg-round" data-game="full" aria-label="Full screen" title="Full screen">' + ui("full") + "</button>" : "") +
        '<a class="kg-round" href="' + A.esc(A.APP_HOME) + '" aria-label="Rules and lore site" title="Rules and lore site">' + ui("site") + "</a>" + (S.music && A.musicRow() ? '<div class="kg-music">' + A.musicRow() + "</div>" : "") + "</div></nav>" +
      (ios && !standalone() ? '<p class="kg-tip">To play full screen: Share, then Add to Home Screen.</p>' : "") +
      '<p class="kg-credit">Kill Six Billion Demons is by Abbadon. Icons: game-icons.net (Lorc, Delapouite and others), CC BY 3.0. Music: \'Sanctuary\', \'Juggernaut\', \'Goliath\' and \'Beyond These Walls\' by Scott Buckley, released under CC BY 4.0, www.scottbuckley.com.au (cut to loop).</p></div>') + (S.gate ? '<button type="button" class="kg-begin" data-game="begin" aria-label="Open the menu"></button>' : "") + "</div>";
    if (window.KSBDWheel) KSBDWheel.start(root.querySelector(".kg-wheel"), { view: "face", side: S.gate, tipped: S.tipped, still: A.reducedMotion() || document.documentElement.classList.contains("kp-plain") });
    embers(root.querySelector(".kg-embers"));
    if (lesson) INTRO.words();
  }
  // sparks rising behind the menu, for as long as its canvas is on the page
  function embers(cv) {
    if (!cv || A.reducedMotion()) return;
    var cx = cv.getContext("2d"), ps = [], last = 0;
    if (!cx) return;
    function spark(anyY) { return { x: Math.random(), y: anyY ? Math.random() : 1.03, v: 0.03 + Math.random() * 0.07, r: 0.6 + Math.random() * 1.8, s: Math.random() * 6.3, w: 0.4 + Math.random() }; }
    for (var i = 0; i < 46; i++) ps.push(spark(true));
    requestAnimationFrame(function step(t) {
      if (!cv.isConnected) return;
      requestAnimationFrame(step);
      if (t - last < 30) return; // about 30 frames a second is plenty
      var dt = Math.min(0.1, (t - last) / 1000), w = cv.clientWidth, h = cv.clientHeight;
      last = t;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cx.clearRect(0, 0, w, h);
      cx.globalCompositeOperation = "lighter";
      ps.forEach(function (p, i) {
        p.y -= p.v * dt; p.s += dt * p.w;
        if (p.y < -0.03) p = ps[i] = spark();
        var a = Math.min(1, p.y * 1.6) * (0.55 + 0.45 * Math.sin(p.s * 3)), x = (p.x + Math.sin(p.s) * 0.012) * w, y = p.y * h;
        cx.fillStyle = "rgba(255,140,60," + (a * 0.16).toFixed(3) + ")"; cx.beginPath(); cx.arc(x, y, p.r * 4, 0, 6.3); cx.fill();
        cx.fillStyle = "rgba(255,205,130," + a.toFixed(3) + ")"; cx.beginPath(); cx.arc(x, y, p.r, 0, 6.3); cx.fill();
      });
    });
  }

  // ------------------------------------------------------------ party and fight select
  var TABS = [["party", "Party"], ["fight", "Fight"], ["friends", "Friends"], ["options", "Options"]];
  var thumbs = {};
  function tabs() { var c = UI.setup.camp; return c && c.solo && !c.crew ? TABS.filter(function (t) { return t[0] !== "friends"; }).map(function (t) { return t[0] === "party" ? [t[0], "Hero"] : t; }) : TABS; } // a story for one hero
  function campAt() { var c = UI.setup.camp; return c && c.arena && c.arena.over ? "The run is over" : c ? c.scenes[c.i] ? A.CAMP.label(c.scenes[c.i]) : "The end" : ""; }
  function setup(el) {
    if (A.SETUP.on()) { S.tab = A.SETUP.draw(el, S.tab); return; }
    S.tab = S.tab === "map" ? "fight" : S.tab === "board" || S.tab === "friends" && UI.setup.camp && UI.setup.camp.solo && !UI.setup.camp.crew ? "party" : S.tab; // those two are only in the three looks (play-setup.js)
    var box = el.querySelector(".kp-setup"), sec = { party: [], fight: [], friends: [], options: [] }, at = "party";
    // the screen is one long page: each heading starts a step
    Array.prototype.slice.call(box.children).forEach(function (c) {
      if (c.tagName === "H3") { at = c.id === "kp-together" ? "friends" : /^2/.test(c.textContent) ? "fight" : /^3/.test(c.textContent) ? "options" : "party"; if (at !== "friends") c.remove(); }
      if (c.parentNode) sec[at].push(c);
    });
    tabs().forEach(function (t) {
      var d = document.createElement("section");
      d.className = "kg-sec kg-sec-" + t[0]; d.hidden = t[0] !== S.tab;
      sec[t[0]].forEach(function (c) { d.appendChild(c); });
      box.appendChild(d);
    });
    var bar = document.createElement("nav");
    bar.className = "kg-tabs"; bar.setAttribute("aria-label", "Setup");
    bar.innerHTML = tabs().map(function (t) { return '<button type="button" data-game="tab" data-k="' + t[0] + '"' + (t[0] === S.tab ? ' class="kg-on" aria-current="step"' : "") + ">" + ui(t[0]) + "<span>" + (t[0] === "fight" && (A.CAMP.arena.run() || A.CAMP.arena.picking()) ? "Arena" : t[0] === "fight" && UI.setup.camp ? "Story" : t[1]) + "</span></button>"; }).join("");
    el.insertBefore(bar, el.querySelector(".kpa-scroll"));

    box.querySelectorAll(".kp-hero").forEach(function (h) {
      var b = h.querySelector("[data-party]"), k = b && b.dataset.party, H = A.HEROES[k];
      if (!H) return;
      var v = UI.setup.party[k] || "off";
      h.classList.add("kg-hero"); h.classList.toggle("kg-in", v !== "off"); h.classList.toggle("kg-open", !!S.open[k]);
      h.firstChild.dataset.game = "hero"; h.firstChild.dataset.k = k;
      h.insertAdjacentHTML("afterbegin", '<span class="kg-face kp-pp-' + A.esc(H.base || k) + '">' + heroPic(k) + "</span>");
      // "Mathra, Maya-style Cutter" -> two lines
      var c = h.querySelector("b").nextSibling;
      if (c && c.nodeType === 3) { var s = document.createElement("span"); s.className = "kg-role"; s.textContent = c.nodeValue.replace(/^,\s*/, ""); c.parentNode.replaceChild(s, c); }
    });
    box.querySelectorAll(".kp-enc[data-enc]").forEach(function (b) {
      var e = A.ENCOUNTERS.filter(function (x) { return x.id === b.dataset.enc; })[0];
      if (!e) return;
      if (!thumbs[e.id]) thumbs[e.id] = A.MAPS.thumb(A.MAPS.clean(e.map), true);
      var seen = {}, cs = e.foes.map(function (f) { return A.FOES[f[0]]; }).filter(function (f) { return f && !seen[f.name] && (seen[f.name] = 1); });
      b.insertAdjacentHTML("afterbegin", '<span class="kg-shot">' + thumbs[e.id] + '<span class="kg-foes">' + cs.slice(0, 5).map(function (f) { return '<span class="kg-face kg-foe" title="' + A.esc(f.name) + '">' + icon(foeCrest(f), "kg-crest") + "</span>"; }).join("") + "</span></span>");
    });

    // the way into the fight stays in reach, whichever step you're on
    var go = box.querySelector('[data-cmd="start"], [data-campgo]'), foot = document.createElement("footer"), en = null;
    try { en = A.encOf(UI.setup.enc); } catch (e2) { /* an empty built fight */ }
    var ks = Object.keys(UI.setup.party).filter(function (k) { return UI.setup.party[k] && UI.setup.party[k] !== "off" && A.HEROES[k]; });
    foot.className = "kg-foot";
    foot.innerHTML = '<div class="kg-pick"><span class="kg-team">' + (ks.length ? ks.map(function (k) { var H = A.HEROES[k]; return '<span class="kg-face kp-pp-' + A.esc(H.base || k) + '" title="' + A.esc(H.name) + '">' + heroPic(k) + "</span>"; }).join("") : "Pick a hero") + "</span><small>" + A.esc(UI.setup.camp ? campAt() : A.CAMP.arena.picking() ? "The arena" : UI.setup.enc === "fb" ? "Your own fight" : en ? en.name : "") + "</small></div>";
    if (go) { go.classList.add("kg-go"); foot.appendChild(go); }
    el.appendChild(foot);
  }

  // ------------------------------------------------------------ the fight screen
  function low() { return window.innerHeight < 500 && window.innerWidth > 640; } // a phone on its side
  function resized() { return low() !== S.low; }
  function fight(el) {
    S.low = low();
    var G = A.state(), top = el.querySelector(".kpa-top"), b = top.querySelector("b"), wide = el.classList.contains("kpa-wide"), guest = A.NET.guest;
    var ttl = document.createElement("div"), mine = G.side !== "foe";
    ttl.className = "kg-ttl";
    b.parentNode.insertBefore(ttl, b); ttl.appendChild(b);
    ttl.insertAdjacentHTML("beforeend", "<small>Round " + G.round + (G.enc.ride && G.enc.ride.hold ? " of " + G.enc.ride.hold : "") + (G.over ? "" : ' <i class="' + (mine ? "kg-ours" : "kg-theirs") + '">' + (mine ? "Your side" : "The foes") + "</i>") + (G.solo && !A.TUT.on ? " Solo" : "") + "</small>");
    top.querySelectorAll(".kp-pill, .kp-snd, [data-cmd=setup]").forEach(function (x) { x.remove(); });
    // a wide window has room for the turn order in the header, and a phone on its side has none anywhere else
    var order = el.querySelector(".kp-order"), oh = order && order.querySelector(".kp-oh"), from = oh && oh.querySelector("b");
    if (order && (wide || low())) {
      el.classList.add("kg-topped");
      var goal = oh.querySelector(".kp-goal"); oh.innerHTML = [goal ? goal.outerHTML : "", from ? "Ranges from <b>" + from.innerHTML + "</b>" : ""].filter(Boolean).join(" · "); order.appendChild(oh);
      top.insertBefore(order, top.querySelector(".kp-sp"));
    }
    var ask = UI.modal && UI.modal.title, box = el.querySelector(".kp-mbox");
    if (box && ask !== S.asked) box.classList.add("kg-new");
    S.asked = ask;
    var hp = el.querySelector(".kpa-bar .kpa-hp");
    if (hp) hp.parentNode.classList.add("kg-vitals");
    var end = el.querySelector(".kp-end, .kpa-bar");
    if (G.over && end) el.classList.add("kg-over", "kg-" + G.over);
    if (G.over) el.querySelectorAll(".kp-end h3").forEach(function (h) { h.insertAdjacentHTML("afterbegin", ui(G.over === "win" ? "win" : "lose")); });
    if (S.menu) {
      var m = document.createElement("div");
      m.className = "kg-menu" + (S.menuUp ? "" : " kg-new"); m.setAttribute("role", "dialog"); m.setAttribute("aria-label", "Menu");
      m.innerHTML = '<div class="kg-mbox"><h2>Menu</h2>' + item('data-game="menu"', "back", "Back to the fight", "", true) +
        (wide || UI.modal ? "" : item('data-sheet="log"', "log", "Combat log")) +
        (A.toolsFor() ? item('data-tool="open"', "gm", "Game master's tools", "Add a foe, change HP, end the fight") : "") +
        (A.CAMP.gm.canFly() ? item('data-gm="fly"', "log", "The binder", "Your people, places, threads and notes") : "") +
        ((G.camp || guest) && A.CAMP.hands().length ? item('data-camp="hands"', "log", "Handouts", "What the game master has shown") : "") +
        A.soundRow() + A.musicRow() + (guest ? "" : A.speedRow()) + A.diceRow() + A.lowRow() + A.figRow() +
        (CAN_FULL && !standalone() ? item('data-game="full"', "full", document.fullscreenElement ? "Leave full screen" : "Full screen") : "") +
        item('data-game="feedback"', "feedback", "Feedback", "Report a bug, or say what you think") +
        item('data-cmd="setup"', "leave", guest ? "Leave the shared fight" : A.TUT.on ? "Leave the tutorial" : "Leave the fight", guest || A.TUT.on || G.over || !A.saved() ? "" : "Continue it from the title screen") + "</div>";
      el.appendChild(m);
    }
    S.menuUp = S.menu;
    banner(G);
  }
  // large words across the map when a round or a turn starts, or the fight ends
  var bn = document.createElement("div");
  bn.className = "kg-banner"; bn.hidden = true; bn.setAttribute("aria-hidden", "true");
  document.body.appendChild(bn);
  var bnGame = null, bnTimer = null, bnRound = 0, bnFirst = false;
  // a guest's copy of the fight is a new one with every change
  function sameFight(G) { return bnGame === G || A.NET.guest && !!bnGame && !!G && bnGame.enc === G.enc; }
  function show(cls, html, ms) {
    // across the part of the map the panels leave clear
    var r = A.mapFree();
    bn.className = "kg-banner" + cls; bn.innerHTML = html;
    bn.style.left = r ? r.left + "px" : ""; bn.style.right = r ? window.innerWidth - r.right + "px" : "";
    bn.style.top = r ? (r.top + Math.min(r.bottom, window.innerHeight)) / 2 + "px" : "";
    bn.style.animationDuration = ms + "ms";
    bn.hidden = true; void bn.offsetWidth; bn.hidden = false;
    clearTimeout(bnTimer); bnTimer = setTimeout(hush, ms);
  }
  function hush() { clearTimeout(bnTimer); bn.hidden = true; }
  // "Mathra's turn": gone before the computer moves (turnGap in play.js), and at once
  // when you act. If the round has just started too, the same words say so.
  function turn(o) {
    var G = A.state(), key = "r" + o.round;
    if (UI.screen !== "play" || UI.modal || G.over) return;
    var fresh = !sameFight(G) || S.banner !== key, first = !sameFight(G);
    bnGame = G; S.banner = key;
    A.sfx(o.side === "pc" ? "turn" : "foeturn");
    var round = !A.TUT.on && (fresh || !bn.hidden && Date.now() - bnRound < 1500);
    if (fresh) { bnRound = Date.now(); bnFirst = first; }
    show(" kg-turn kg-turn-" + o.side, (round ? "<small>Round " + o.round + (bnFirst ? " · " + A.esc(G.enc.name) : "") + "</small>" : "") + "<b>" + A.esc(o.name) + (/s$/.test(o.name) ? "’" : "’s") + " turn</b>", Math.round(1250 / A.clamp(UI.setup.speed, 0.5, 3)));
  }
  // the arena's Doom, rolled as the battle starts
  function doom(o) {
    if (UI.screen !== "play" || UI.modal) return;
    A.sfx(o.name ? "foeturn" : "turn");
    show(" kg-turn kg-turn-" + (o.name ? "foe" : "pc"), "<small>Doom " + o.of + "% · the dice come up " + o.d + "</small><b>" + (o.name ? A.esc(o.name) + " joins the fight" : "Nobody else comes") + "</b>", Math.round(2500 / A.clamp(UI.setup.speed, 0.5, 3)));
  }
  function banner(G) {
    var key = G.over || "r" + G.round;
    if (sameFight(G) && S.banner === key) { bnGame = G; return; }
    var first = !sameFight(G);
    bnGame = G; S.banner = key;
    if (!UI.setup.speed || G.fast || UI.modal || !G.over && (A.TUT.on || !G.round)) return;
    bnRound = Date.now(); bnFirst = first;
    show(G.over ? " kg-" + G.over : "", "<b>" + (G.over === "win" ? "Victory" : G.over ? "Defeat" : "Round " + G.round) + "</b>" + (first && !G.over ? "<small>" + A.esc(G.enc.name) + "</small>" : ""), G.over ? 2400 : 1500);
  }

  // ------------------------------------------------------------ after each draw
  function after() {
    var el = root.firstChild;
    if (!el || el.kgDone || !el.classList || el.classList.contains("kg-title")) return;
    if (UI.screen === "setup" && S.toTitle) { S.toTitle = false; UI.screen = "title"; title(); return; }
    el.kgDone = true;
    S.music = false; // its volume is shut when you come back to the title
    if (UI.screen === "maps" || UI.screen === "monsters") S.tab = UI.screen === "maps" ? "map" : "fight"; // where the builder's own way back leads
    var home = el.querySelector(".kpa-home"), play = !!el.querySelector(".kpa-main"), n = document.createElement("button");
    n.type = "button"; n.className = "kg-round kpa-home";
    var camp = !play && UI.screen === "setup" && UI.setup.camp && !UI.setup.camp.arena && !A.NET.guest;
    n.dataset.game = play ? "menu" : camp ? "camps" : "title";
    n.setAttribute("aria-label", play ? "Menu" : camp ? "Back to your campaigns" : "Back to the title screen");
    n.innerHTML = ui(play ? "menu" : "back");
    if (home) { if (A.NET.guest && !play) home.remove(); else home.parentNode.replaceChild(n, home); }
    if (!play) hush();
    if (play) fight(el);
    else if (el.querySelector(".kg-sec")) return;
    else if (UI.screen === "setup" && el.querySelector(".kp-setup")) setup(el);
    swap(el);
  }

  function click(ev) {
    var b = ev.target.closest("[data-game]"), t = ev.target.closest("button, a");
    // anything picked from the menu closes it, except its own switches
    if (S.menu && t && t.closest(".kg-menu") && !b && t.dataset.speedset === undefined && !t.dataset.diceset && !t.dataset.lowset && !t.dataset.figset && !t.dataset.setupset && !t.dataset.soundset && !t.dataset.musicset) {
      S.menu = false;
      // leaving works in the middle of a question too
      if (t.dataset.cmd === "setup") { S.toTitle = !A.NET.guest; if (!A.NET.guest) UI.modal = UI.pushPick = null; }
    }
    if (t && t.closest(".kg-title")) A.sfx("press");
    if (t && t.dataset.coach === "start") S.learn = false; // the title screen is back on its menu after the lesson
    if (!b || b.dataset.game === "hero" && ev.target.closest("button, select, a, input")) {
      if (ev.target.classList.contains("kg-menu")) { S.menu = false; A.render(); }
      return;
    }
    ev.stopPropagation();
    var k = b.dataset.game;
    if (k === "learn") { S.learn = !S.learn; if (S.learn) INTRO.open(); A.render(); if (S.learn) INTRO.focus(); else root.querySelector('[data-game="learn"]').focus(); }
    else if (k === "notes") { S.notes = !S.notes; if (S.notes) NOTES.open(); A.render(); root.querySelector(S.notes ? ".kn-head h1" : ".kg-notes").focus(); }
    else if (k === "feedback") { if (S.menu) { S.menu = false; A.render(); } FEEDBACK.open(); }
    else if (k === "begin") open();
    else if (k === "new") { UI.screen = "setup"; S.tab = A.SETUP.first(); A.render(); }
    else if (k === "title") { UI.screen = "title"; A.render(); }
    else if (k === "camps") A.CAMP.open();
    else if (k === "menu") { S.menu = !S.menu; A.render(); }
    else if (k === "hero") { S.open[b.dataset.k] = !S.open[b.dataset.k]; b.closest(".kg-hero").classList.toggle("kg-open", S.open[b.dataset.k]); }
    else if (k === "sound") { UI.setup.sound = !A.soundOn(); A.saveSetup(); if (UI.setup.sound) A.sfx("blip"); A.render(); }
    else if (k === "music") { S.music = !S.music; A.render(); root.querySelector('[data-game="music"]').focus(); }
    else if (k === "full") {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () { /* the browser said no */ });
    }
    else if (k === "tab") {
      S.tab = b.dataset.k;
      if (A.SETUP.on()) { A.SETUP.turned(); A.render(); return; }
      root.querySelectorAll(".kg-sec").forEach(function (s) { s.hidden = !s.classList.contains("kg-sec-" + S.tab); s.classList.add("kg-new"); });
      root.querySelectorAll(".kg-tabs button").forEach(function (x) { var on = x === b; x.classList.toggle("kg-on", on); if (on) x.setAttribute("aria-current", "step"); else x.removeAttribute("aria-current"); });
      root.querySelector(".kpa-scroll").scrollTop = 0;
    }
  }

  function init(api) {
    A = api; root = A.root; UI = A.UI;
    INTRO = window.KSBDIntro({ root: root, icon: icon, icons: IC.ui, creator: root.dataset.creator });
    NOTES = window.KSBDNotes({ icon: icon, icons: IC.ui });
    FEEDBACK = window.KSBDFeedback(A, { icon: icon, icons: IC.ui });
    root.classList.add("kg");
    root.addEventListener("click", click, true);
    document.addEventListener("fullscreenchange", function () { if (S.menu || UI.screen === "title") A.render(); });
    // Escape opens the menu when there's nothing else for it to close
    window.addEventListener("keydown", function (ev) {
      if (FEEDBACK.isOpen()) return;
      if (ev.key === "Escape" && UI.screen === "title" && S.notes) { root.querySelector('[data-game="notes"]').click(); return; }
      if (ev.key !== "Escape" || UI.screen !== "play" || !A.state()) return;
      if (S.menu) { S.menu = false; ev.stopPropagation(); A.render(); }
      else if (!UI.pending && !UI.card && !UI.modal && !UI.stances && !UI.sheet && !UI.pushPick && !UI.bag) { S.menu = true; ev.stopPropagation(); A.render(); }
    }, true);
    // the map builder, the shared-fight screen and the pop-up cards draw themselves
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.parentNode === root) after(); else if (n.isConnected) swap(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  return { icon: icon, ui: ui, crestOf: heroCrest, heroPic: heroPic, crestFoe: foeCrest, tab: function (t) { S.tab = t; }, tabNow: function () { return S.tab; }, init: init, title: title, after: after, turn: turn, doom: doom, hush: function () { if (!A.state() || !A.state().over) hush(); }, face: face, crest: crest, resized: resized };
})();
