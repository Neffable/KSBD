/* KSBD play mode: the tutorial fight.
 *
 * One hero (Mathra), one foe, about three rounds. A coach card says what to
 * tap and why; the first two rounds go step by step with set dice, and the
 * rest is a normal fight. It runs on play.js through the hooks in its TUT
 * object, uses its own copy of the setup, and saves nothing but "done", so
 * your party, Wounds and any fight in progress are left alone.
 *
 * Check it with: node tools/play-fights/tutorial.js <built site>
 */
(function () {
  "use strict";
  var TUT = window.KSBDPlay && window.KSBDPlay.tut;
  if (!TUT || !TUT.api) return;
  var A = TUT.api, UI = A.ui, root = A.root;
  var DONE_KEY = "ksbd-play-tutorial-v1";
  function done() { try { return !!localStorage.getItem(DONE_KEY); } catch (e) { return false; } }

  // ------------------------------------------------------------ the fight
  // A plain foe with no moves of its own, so nothing happens that the coach
  // hasn't covered. It swings what the guild thugs do.
  A.foes.bravo = { name: "Guild bravo", block: "Guild thugs", T: 1, kind: "standard", role: "brute", Def: 7, guard: 3, hit: 1, edge: 3, armor: 0, HP: 24, F: 0,
    moves: "No special moves: it Presses, and Strikes when it has the Flame." };
  TUT.enc = { id: "tutorial", name: "Tutorial: a purse in an alley", level: "Tutorial", text: "A Butchers' Guild bravo steps out of a doorway in Throne and asks for your purse.",
    foes: [["bravo", 1]], field: [],
    map: { bg: "roof", grid: [3, 2], zones: [
      { id: "stair", name: "Doorstep", t: "cobble", h: [0, 0], prop: "stair" },
      { id: "alley", name: "Alley", t: "cobble", h: [1, 0] },
      { id: "door", name: "Doorway", t: "stone", h: [2, 0], prop: "door" },
      { id: "back", name: "Back of the alley", t: "cobble", h: [0, 1], prop: "rubbish" },
      { id: "mouth", name: "Alley mouth", t: "cobble", h: [1, 1], prop: "lamp" }],
      pcs: ["stair"], foes: ["alley"] } };
  A.buildMap(TUT.enc);

  // ------------------------------------------------------------ the lesson
  var game = null, at = 0, mem = {}, real = null, hold = null, speed = null;
  function G() { return A.state(); }
  function me() { return G().units.filter(function (u) { return u.side === "pc"; })[0]; }
  function foe() { return G().units.filter(function (u) { return u.side === "foe"; })[0]; }
  function myTurn(round) { var g = G(), w = g.waiting; return !!(w && w.kind === "act" && !g.busy && (!round || g.round === round)); }
  // the lowest number on the die that hits, once the to-hit bonus is added
  function needs(a, t) { return Math.max(1, A.defense(t, a) - (a.hit || 0)); }
  function flame(n) { return "<b>" + n + " Flame</b>"; }
  function pend(id) { return UI.pending && UI.pending.id === id; }
  var AIM = ".kp-board .kp-tok.kp-tgtable"; // the bravo, once an action is picked
  var TILE = function (id) { return '.kp-tile[data-act="' + id + '"]'; };

  // Each step: text() is what the coach says; `act`, `move` or `end` is the one
  // thing it lets you do; `hi` lists what to light up (the first that's on
  // screen); done() moves on by itself. A `beat` step belongs to the bravo's turn:
  // its Next button comes once the fight has stopped there (TUT.beat), and `early`
  // ones say their piece before that. A step with none of those has a Next button.
  var STEPS = [
    { text: function () { return "You play <b>Mathra</b>, a duellist. A guild bravo wants her purse. The coach lights up what to tap. For two rounds the dice are set, so you see each rule work."; }, next: "Start" },

    { text: function () { return "<b>Read your screen.</b> The green " + (A.app && document.querySelector(".kpa-bar") ? "bar" : "ring") + " is your <b>HP</b>: at 0 you're down. The flame is your <b>Flame</b>, " + me().F + " now. It rises as you fight, and it's what you spend to hurt people."; },
      hi: [".kpa-bar .kpa-hp, .kpa-bar .kpa-res", ".kp-res .kp-r-hp, .kp-res .kp-r-flame"] },

    { text: function () { return "The two gold diamonds are your <b>actions</b>. The " + (A.app ? "sun" : "star") + " is <b>Halo</b>: it goes up by 1 when you spend Flame on an attack. At 3 and 6 it turns on stronger powers."; },
      hi: [".kpa-bar .kpa-pips, .kpa-bar .kpa-res", ".kp-res .kp-r-turn, .kp-res .kp-r-halo"] },

    { move: true, text: function () { return "<b>Move.</b> Your sword only reaches <b>Close</b>: the same hex. You get one free move a turn. Tap the bravo's hex."; },
      done: function () { return A.band(me(), foe()) === 0 && myTurn(); } },

    { act: "Press", text: function () {
        return pend("Press") ? "The card shows what it gives you. There's no roll: a Press always hits. Tap the bravo to use it."
          : "<b>Flame and Guard.</b> A Strike costs Flame: at least the target's <b>Guard</b>. The bravo has Guard " + A.guardOf(foe(), me()) + " and you have " + flame(me().F) + ". So <b>Press</b> first.";
      }, hi: [AIM, TILE("Press")], enter: function () { mem.f0 = me().F; mem.g0 = A.guardOf(foe(), me()); },
      done: function () { return G().turn && G().turn.pressed && myTurn(); } },

    { text: function () { return "<b>It always hits.</b> A Press does no damage. It builds you up and wears them down: you went from " + mem.f0 + " to " + flame(me().F) + ", and the bravo's Guard fell from " + mem.g0 + " to <b>" + A.guardOf(foe(), me()) + "</b>."; } },

    { text: function () {
        var u = me(), f = foe(), b = f.hit || 0;
        return "<b>Defense</b> is the total a Strike has to reach. You roll a 20-sided die" + (u.hit ? " and add " + u.hit + " for your sword" : "") + ". The bravo's Defense is " + A.defense(f, u) + ", so a roll of <b>" + needs(u, f) + " or more</b> hits: that's " + A.hitChance(u, f, "strike").p + "% of the time. " +
          (b ? "The bravo adds " + b + " too" : "The bravo adds nothing") + ", so to reach your Defense of " + A.defense(u, f) + " it has to roll " + needs(f, u) + " or more.";
      },
      hi: [".kpa-tgt", ".kp-tg.kp-on"] },

    { act: "Strike", text: function () {
        return pend("Strike") ? "<b>Pick a wager, then tap the bravo.</b> A bigger one hits harder. All in is a <b>Declared</b> Strike: extra damage. A Declared miss costs most heroes all their Flame, but Mathra is human, and humans keep it (Try Again)."
          : "<b>Strike.</b> Now you have the Flame to get past that Guard. This is what does damage.";
      }, hi: [AIM + ", .kp-wset", TILE("Strike")], enter: function () { mem.hp = foe().HP; mem.f0 = me().F; },
      done: function () { return G().turn && G().turn.struck && myTurn(); } },

    { text: function () { return "<b>" + (mem.hp - foe().HP) + " damage</b>. Every 3 Flame you wager rolls a <b>six-sided die</b>, and any left over adds 1 each. Then comes your <b>damage bonus</b> of " + me().edge + ", which you add to every Strike that lands, and Mathra's own tricks. The bravo has " + foe().HP + " of its " + foe().maxHP + " HP left. You're both <b>Tier " + me().T + "</b>: Tier is how powerful someone is, from 1 to 5, and it raises HP, Guard and damage."; } },

    { text: function () { return "Flame you wager is spent" + (me().F >= mem.f0 ? ", but her Creed and Conviction pay some back for going all in: you have " + flame(me().F) + "." : ", so you have " + flame(me().F) + " left.") + " Spending it raised your Halo to " + me().halo + ". A Strike that lands also puts the bravo's Guard back to " + A.guardOf(foe(), me()) + "."; } },

    { end: true, text: function () { return "<b>Two actions a turn</b>, with one Press and one Strike at most. You've used both, so end your turn."; }, hi: ['[data-cmd="end"]'], enter: function () { mem.f1 = me().F; },
      done: function () { return !G().waiting; } },

    // the bravo's turns: it stops after each thing it does until you tap Next
    { beat: true, early: true, text: function () { return "<b>The bravo's turn.</b> Sides take turns, one character at a time. It plays by the same rules as you: Press, then Strike."; }, enter: function () { mem.mg = A.guardOf(me(), foe()); } },

    { beat: true, text: function () { return "<b>It Presses.</b> Now it has " + flame(foe().F) + ", and <b>your</b> Guard fell from " + mem.mg + " to " + A.guardOf(me(), foe()) + ". That's enough for it to Strike."; } },

    { beat: true, text: function () { return "<b>It Strikes, and misses.</b> It wagered all its Flame, so the miss lost the lot. That's the risk of going all in." + (me().F > mem.f1 ? " Mathra gains " + flame(me().F - mem.f1) + " when a foe's attack misses her." : ""); } },

    { act: "Press", text: function () { return pend("Press") ? "Same again: tap the bravo." : "<b>Round 2.</b> A new round starts once everyone has acted. You gain 1 Flame at the start of each turn, so you have " + flame(me().F) + ". Press again."; },
      hi: [AIM, TILE("Press")], done: function () { return G().turn && G().turn.pressed && myTurn(2); } },

    { act: "Guard Up", text: function () {
        return pend("Guard Up") ? "It lasts until your next turn starts." : "You could Strike with " + flame(me().F) + ", but it wouldn't finish the bravo. This time keep it: Flame defends you too. Use your second action to <b>Guard Up</b>, for +2 Defense.";
      }, hi: ["[data-go]", TILE("Guard Up")], done: function () { return G().turn && G().turn.used["Guard Up"] && myTurn(2); } },

    { end: true, text: function () { return "Harder to hit, and " + flame(me().F) + " in hand. End your turn and let it come."; }, hi: ['[data-cmd="end"]'],
      enter: function () { mem.mhp = me().HP; mem.hp = foe().HP; }, done: function () { return !G().waiting; } },

    { beat: true, early: true, text: function () { return "<b>The bravo's turn.</b> Guard Up makes your Defense " + A.defense(me(), foe()) + " for now, so a Strike needs a better roll to hit you."; } },

    { beat: true, text: function () { return "<b>It Presses.</b> Guard Up doesn't stop that, because a Press never rolls. It has " + flame(foe().F) + " and your Guard is down to " + A.guardOf(me(), foe()) + ", so it can Strike."; } },

    { beat: true, early: true, text: function () {
        if (UI.modal && /^Clash/.test(UI.modal.title)) return "Match its total and the Strike is cancelled. Beat it and you <b>hit back</b>. Flame you wager is spent either way.";
        if (UI.modal) return "Now it Strikes, and you can answer with a <b>Clash of wills</b>. You bid Flame against the Flame behind the Strike, and the higher wager wins.";
        if (!hold) return "The Strike comes in.";
        var hurt = mem.mhp - me().HP, back = mem.hp - foe().HP;
        var what = G().clashRound === "2:" + me().id
          ? (back > 0 ? "You won the clash and hit back for <b>" + back + " damage</b>." : hurt > 0 ? "It won the clash and hit you for " + hurt + "." : "You stopped its Strike cold.")
          : hurt > 0 ? "You let it come and took " + hurt + " damage." : "You let it come and it missed.";
        return what + " You can clash once a round, so it pays to keep some Flame back.";
      } },

    { free: true, text: function () {
        var u = me(), f = foe(), g = A.guardOf(f, u), t = G().turn;
        if (UI.modal) return "";
        if (!myTurn()) return "The bravo's turn. If it Strikes, you can clash.";
        if (G().round === 3 && !t.pressed && !t.struck) return "<b>Now finish it.</b> The dice are real from here, and all of Mathra's actions are open. <b>Draw and Cut</b> is a Press and a Strike in one action, once, until you spend an action to sheathe the blade.";
        if (!t.acts) return "Both actions used. End your turn.";
        if (t.struck) return "You've used your Strike. <b>Guard Up</b> or <b>Gather</b> is a good use of what's left, then end your turn.";
        if (A.band(u, f) > 0) return "It's out of reach. Move into its hex.";
        if (u.F < g) return t.pressed ? "Guard " + g + ", and you have " + flame(u.F) + ": not enough to Strike yet. <b>Gather</b> gives 1 more." : "Guard " + g + ", and you have " + flame(u.F) + ". Press to close the gap.";
        return "Its Guard is " + g + " and you have " + flame(u.F) + ". You can Strike.";
      } }
  ];
  var FREE = STEPS.length - 1;
  function step() { return STEPS[at]; }
  function guided() { return at < FREE; }
  function go(n) {
    at = n;
    if (step().enter) step().enter();
    // Undo can't reach back into the lesson
    if (at === FREE) { G().hist = []; G().undo = null; }
  }

  // ------------------------------------------------------------ hooks for play.js
  // the lesson's dice: each lands just past (or short of) what it needs
  TUT.nat = function (a, t, kind) {
    if (!guided()) return 0;
    var by = { "pc strike 1": 5, "foe strike 1": -3 }[a.side + " " + kind + " " + G().round];
    return by === undefined ? 0 : Math.max(1, Math.min(19, A.defense(t, a) + by - (a.hit || 0)));
  };
  // and so do its damage dice, so the lesson's numbers always work out
  TUT.die = function () { return guided() ? 3 : 0; };
  // the fight stops here until Next: returns what it should wait for, if anything
  TUT.beat = function () {
    if (!guided()) return null;
    var p = new Promise(function (r) { hold = r; });
    A.render();
    return p;
  };
  function letGo() { var r = hold; hold = null; if (r) r(); }
  TUT.reacts = function () { return !guided() || G().round > 1; };
  TUT.moves = function (c) { return !guided() || !!step().move && c === foe().pos; };
  TUT.shows = function (id) {
    if (!guided()) return true;
    var last = STEPS.slice(0, at + 1).map(function (s) { return s.act; });
    return id === "Press" || last.indexOf(id) >= 0;
  };
  TUT.before = function () {
    if (!TUT.on) return;
    if (UI.screen === "setup" || !G()) { leave(); return; }
    if (G() !== game) { game = G(); mem = {}; at = 0; hold = null; }
    if (game.over) { finish(); game.overShown = true; return; } // the coach has the last word, not the summary sheet
    while (guided() && step().done && step().done()) go(at + 1);
    // one hero: no need to ask who acts next
    var w = game.waiting;
    if (w && w.kind === "choose") Promise.resolve().then(function () { if (game.waiting === w) w.resolve(w.ready[0]); });
  };
  TUT.after = function () {
    root.classList.toggle("kp-tut", !!TUT.on);
    root.classList.toggle("kp-tut-hold", !!TUT.on && guided() && !game.over);
    root.classList.toggle("kp-tut-end", !!TUT.on && !!step().end);
    if (!TUT.on) { if (UI.screen === "setup" && !A.title) invite(); return; }
    var html = game.over ? endCard() : card();
    if (html) {
      var c = document.createElement("div");
      c.className = "kp-coach"; c.setAttribute("role", "note"); c.setAttribute("aria-label", "Coach");
      c.innerHTML = html;
      var box = root.querySelector(".kp-mbox"), main = root.querySelector(".kpa-main") || root.querySelector(".kp-mapwrap");
      if (box) box.insertBefore(c, box.firstChild); else if (main) main.parentNode.insertBefore(c, main);
      say(c.querySelector("p").textContent);
    }
    light();
  };

  function card() {
    // while an action plays out, the line that asked for it stays put
    var s = step(), wait = s.act || s.move || s.end || s.free || s.beat && !hold;
    var t = mem.line = (s.act && !myTurn() || s.beat && !hold && !s.early) && mem.line || s.text();
    if (!t) return "";
    return "<p>" + t + "</p>" + (s.free ? "" : '<div class="kp-coachb">' + (wait ? "" : '<button type="button" class="kp-btn kp-main kp-sm" data-coach="next">' + (s.next || "Next") + "</button>") +
      "<small>" + (at + 1) + " of " + FREE + '</small><span class="kp-sp"></span>' + (UI.modal || !myTurn() && !hold ? "" : '<button type="button" class="kp-coachx" data-coach="skip">Skip the lesson</button>') + "</div>");
  }
  function endCard() {
    var win = game.over === "win";
    return "<p>" + (win ? "<b>The purse is yours.</b> Press to build Flame and break Guard, Strike to spend it, and keep some back to clash. That's most of every fight." : "<b>Mathra is down.</b> The dice were real at the end, and that happens. Nothing from this fight is kept: no Wound, no Scar.") + "</p>" +
      '<div class="kp-coachb"><button type="button" class="kp-btn kp-sm' + (win ? " kp-main" : "") + '" data-cmd="setup">Pick a real fight</button><button type="button" class="kp-btn kp-sm' + (win ? "" : " kp-main") + '" data-cmd="again">Play it again</button></div>';
  }
  function light() {
    if (game.over || !guided()) return;
    var s = step(), els = [];
    if (UI.modal) return;
    if (s.move && myTurn()) els = [root.querySelector('.kp-col[data-col="' + foe().pos + '"]')];
    else if (myTurn()) (s.hi || []).some(function (q) { els = Array.prototype.filter.call(root.querySelectorAll(q), function (e) { return e.offsetParent; }); return els.length; });
    els.forEach(function (e) { if (e) e.classList.add("kp-tut-hi"); });
    // it can be below the fold on the rules page, or at the edge of the phone's map or action card
    var k = at + (UI.pending ? "p" : "");
    if (els[0] && mem.shown !== k && (!A.app || s.move || UI.pending)) { requestAnimationFrame(function () { if (!els[0].isConnected) return; mem.shown = k; els[0].scrollIntoView({ block: s.move ? "center" : "nearest" }); }); }
  }
  // read each new line out once, for screen readers
  var live = document.createElement("div"), said = "";
  live.className = "kp-tut-live"; live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);
  function say(t) { if (t !== said) { said = t; live.textContent = t; } }

  // ------------------------------------------------------------ starting and leaving
  function start() {
    var s = UI.setup;
    if (!TUT.on) real = s;
    TUT.on = true;
    UI.setup = Object.assign({}, s, { party: { cutter: "me" }, mode: "solo", tier: 0, wounds: {}, halo: {}, soul: {}, scars: {}, scarred: {}, seen: {}, ask: true, confirm: true,
      speed: s.speed && s.speed < 1 ? s.speed : 1, soloTune: { hp: 7, flame: 0 } });
    UI.screen = "play"; UI.modal = null;
    A.newGame();
    // newGame's solo note is about picking a lone hero for a real fight
    G().log = G().log.filter(function (l) { return !/Lone Hero/.test(l.html); });
    A.render();
  }
  function leave() {
    if (real) real.sound = UI.setup.sound;
    UI.setup = real || UI.setup;
    TUT.on = false; real = null; game = null; at = 0; hold = null;
    // a speed picked in the lesson's menu is meant for every fight
    if (speed !== null) { UI.setup.speed = speed; speed = null; A.saveSetup(); }
  }
  function finish() { try { localStorage.setItem(DONE_KEY, "1"); } catch (e) { /* no storage */ } }
  // the way in, at the top of the setup screen
  function invite() {
    var box = root.querySelector(".kp-setup");
    if (!box) return;
    var c = document.createElement("div"), old = done();
    c.className = "kp-resume kp-invite" + (old ? " kp-invite-old" : "");
    c.innerHTML = (old ? "<span>Need a refresher?</span>" : "<span><b>New here?</b> Learn Press, Strike, Flame and Guard in one short fight: one hero, one foe, about three rounds.</span>") +
      ' <button type="button" class="kp-btn kp-sm' + (old ? "" : " kp-main") + '" data-coach="start">' + (old ? "Replay the tutorial" : "Play the tutorial") + "</button>";
    var res = box.querySelector(".kp-resume");
    box.insertBefore(c, res ? res.nextSibling : box.firstChild);
  }

  // ------------------------------------------------------------ keeping to the lesson
  function nudge() {
    var c = root.querySelector(".kp-coach");
    if (!c) return;
    c.classList.remove("kp-nudge"); void c.offsetWidth; c.classList.add("kp-nudge");
  }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-coach]"), sp = TUT.on && ev.target.closest("[data-speedset]");
    if (sp) speed = +sp.dataset.speedset;
    if (b) {
      ev.stopPropagation();
      if (b.dataset.coach === "start") start();
      else if (TUT.on && (myTurn() || hold)) { UI.pending = null; go(b.dataset.coach === "skip" ? FREE : at + 1); letGo(); A.render(); }
      return;
    }
    if (!TUT.on || !guided() || UI.modal) return;
    var s = step(), col = ev.target.closest(".kp-board .kp-col");
    // anywhere in the lit hex is a move: its name and the foe's token too
    if (s.move && myTurn() && col && +col.dataset.col === foe().pos) {
      if (ev.target !== col && ev.target.closest(".kp-colh, .kp-tok")) { ev.stopPropagation(); col.click(); }
      return;
    }
    var el = ev.target.closest("button");
    if (!el) return;
    var d = el.dataset, no = d.act ? d.act !== s.act : d.cmd === "end" ? !s.end : d.cmd === "undo";
    if (no) { ev.stopPropagation(); ev.preventDefault(); nudge(); }
  }, true);
  window.addEventListener("keydown", function (ev) {
    if (!TUT.on || !guided() || UI.modal) return;
    var k = String(ev.key).toLowerCase();
    if (k === "e" && !step().end || k === "u" || k === "z" && (ev.ctrlKey || ev.metaKey)) { ev.stopImmediatePropagation(); ev.preventDefault(); nudge(); }
  }, true);

  if (location.hash === "#tutorial") start(); else A.render();
})();
