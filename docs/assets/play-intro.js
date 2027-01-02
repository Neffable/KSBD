/* KSBD play app: the introduction, and the list of lessons.
 *
 * What Tutorial on the title screen opens (play-game.js draws it over the
 * Wheel). A new player gets five short screens: where they are, a roll at a
 * gate, a taste of a fight, the four Paths. Everyone else goes straight to the
 * list, which ticks off the lessons they've done.
 *
 * Check it with: node tools/play-fights/intro.js <built site>
 */
window.KSBDIntro = function (H) {
  "use strict";
  var root = H.root, icon = H.icon, LIST = 5;
  // "1" once a lesson is done. The introduction keeps "0" if it was skipped.
  var KEYS = { intro: "ksbd-play-intro-v1", fight: "ksbd-play-tutorial-v1", smart: "ksbd-play-smarter-v1", hands: "ksbd-play-hands-v1", hero: "ksbd-creator-tutorial-v1", art: "ksbd-art-tutorial-v1" };
  var at = 0, way = null, dice = null, fight = 0;
  function saved(k) { try { return localStorage.getItem(KEYS[k]); } catch (e) { return null; } }
  function keep(v) { if (saved("intro") !== "1") try { localStorage.setItem(KEYS.intro, v); } catch (e) { /* no storage */ } }
  function done(k) { return saved(k) === "1"; }
  // nothing done or skipped yet
  function fresh() { return !Object.keys(KEYS).some(saved); }

  // the gate: what you try, the action and Attribute behind it, how many dice, and how a 6, a 5 and less turn out
  var WAYS = [
    { name: "Talk your way past", by: "Sway and Presence", dice: 4, ic: "shaking-hands",
      out: ["She laughs and waves you through.", "She lets you through, and now she wants a favour.", "She has heard that one before. She calls for the captain."] },
    { name: "Slip over the wall", by: "Sneak and Grace", dice: 3, ic: "cloak-dagger",
      out: ["You drop down on the far side. Nobody turns a head.", "You're over, but your bag is still on the wrong side.", "A tile slides, and every lantern swings your way."] },
    { name: "Push the gate open", by: "Force and Might", dice: 5, ic: "mailed-fist",
      out: ["The bar snaps and the gate swings wide.", "The gate opens. The whole street heard it.", "The gate holds. The gatekeeper draws her sword."] }
  ];
  var PATHS = [["Iron", "#91c8f8", "shield", "Stands in front and takes the hits."], ["Edge", "#f0447c", "crescent-blade", "Kills quickly, and is hard to hit."],
    ["Breath", "#b4e46a", "lotus-flower", "Recovers, endures and outlasts."], ["Art", "#ad86fa", "third-eye", "Bends the world with sorcery."]];
  // you and the gatekeeper before the Press, after it, and after the Strike (Combat: a Press gives 2 Flame and takes 1 Guard)
  var FLAME = [1, 3, 0], GUARD = [3, 2, 3];

  function row(ic, name, note, cls) { return icon(ic) + "<span><b>" + name + "</b><small>" + note + "</small></span>" + (cls || ""); }
  function btn(act, label, cls) { return '<button type="button" class="kp-btn' + (cls || "") + '" data-intro="' + act + '">' + label + "</button>"; }
  function foot(next) {
    var dots = "";
    for (var i = 0; i < LIST; i++) dots += "<i" + (i <= at ? ' class="ki-on"' : "") + "></i>";
    return '<div class="ki-foot">' + (at ? btn("back", "Back") : '<button type="button" class="kp-btn" data-game="learn">Back</button>') +
      (at < LIST - 1 ? '<button type="button" class="ki-text" data-intro="skip">Skip<span class="ki-lg"> to the lessons</span></button>' : "") +
      '<span class="ki-dots" role="img" aria-label="Screen ' + (at + 1) + " of " + LIST + '">' + dots + "</span>" + (next ? btn("next", next, " kp-main") : "") + "</div>";
  }
  function pips(ic, n) { var s = ""; for (var i = 0; i < 3; i++) s += icon(ic, i < n ? "" : "ki-off"); return '<span class="ki-pips">' + s + "</span>"; }

  var SCREENS = [
    function () {
      return "<h1>Welcome to Throne</h1><p>God is dead. This city stands on the bodies of the gods who came after, at the hub of <b>777,777 universes</b>, and seven tyrants rule them all.</p>" +
        "<p>You play someone dangerous enough to change that: a swordfighter, a monk, a sorcerer, a devil or an angel.</p>" + foot("Begin");
    },
    function () {
      return "<h1>You say what you do</h1><p>One player is the <b>game master</b>, who describes the world and plays everyone in it. The rest play one hero each. Most of the game is talk, like this:</p>" +
        '<p>A gatekeeper bars the gate you need to get through.</p>' + (window.KSBDSpeech ? window.KSBDSpeech.line('The gatekeeper: "Gate\'s shut. Come back when it\'s *somebody else\'s* shift."') : "") + '<p><b>What do you do?</b></p><div class="ki-list">' + WAYS.map(function (w, i) {
          return '<button type="button" class="kg-item" data-intro="way" data-k="' + i + '">' + row(w.ic, w.name, w.by + ": roll " + w.dice + " dice") + "</button>";
        }).join("") + "</div>" + foot("");
    },
    function () {
      var top = Math.max.apply(null, dice), first = dice.indexOf(top), k = top === 6 ? 0 : top === 5 ? 1 : 2;
      return "<h1>" + ["A 6: you do it", "A 5: you do it, at a cost", "A " + top + ": it goes wrong"][k] + '</h1><div class="ki-dice" role="img" aria-label="You rolled ' + dice.join(", ") + '">' +
        dice.map(function (d, i) { return "<span" + (i === first ? ' class="ki-best"' : "") + ">" + d + "</span>"; }).join("") + "</div><p><b>" + WAYS[way].out[k] + "</b></p>" +
        "<p>When it's risky, you roll a die for each dot you have in what you're doing, and only the <b>highest</b> counts. 6 works, 5 works at a cost, and 4 or less goes wrong. That's how it goes outside a fight.</p>" +
        '<p><button type="button" class="ki-text" data-intro="again">Roll again</button></p>' + foot("Next");
    },
    function () {
      return "<h1>In a fight, you burn</h1><p>" + [
        "A fight runs on <b>Flame</b>, your momentum. To hurt the gatekeeper, you must spend at least as much Flame as her <b>Guard</b>. You don't have enough yet, so <b>Press</b> her.",
        "A <b>Press</b> always works. It hurts nobody, but you gained 2 Flame and her Guard fell by 1. Now you can <b>Strike</b>.",
        "A <b>Strike</b> spends Flame to do damage, if your roll hits. This one did. So each turn asks: <b>strike now, or build for something bigger?</b>"][fight] + "</p>" +
        '<div class="ki-two ki-duel"><div><strong>You</strong><small>Flame ' + FLAME[fight] + "</small>" + pips("flame", FLAME[fight]) + "</div><div><strong>The gatekeeper</strong><small>" + (fight === 2 ? "Hit! Guard 3 again" : "Guard " + GUARD[fight]) + "</small>" + pips("shield", GUARD[fight]) + "</div></div>" +
        '<div class="ki-two">' + [["press", "fist", "Press"], ["strike", "crossed-swords", "Strike"]].map(function (b, i) {
          return '<button type="button" class="kp-btn' + (fight === i ? " kp-main" : "") + '" data-intro="' + b[0] + '"' + (fight === i ? "" : " disabled") + ">" + icon(b[1]) + " " + b[2] + "</button>";
        }).join("") + "</div>" + foot(fight === 2 ? "Next" : "");
    },
    function () {
      return "<h1>Who will you be?</h1><p>Every hero follows one of four <b>Paths</b>. Then you choose from sixteen Disciplines and 23 martial arts.</p>" +
        '<div class="ki-two ki-paths">' + PATHS.map(function (p) { return '<div style="--c: ' + p[1] + '">' + icon(p[2]) + "<p><b>" + p[0] + "</b>" + p[3] + "</p></div>"; }).join("") + "</div>" +
        "<p>You start at the first of five <b>Tiers</b>. By the fifth, you fight demigods.</p>" + foot("Choose a lesson");
    },
    function () {
      var next = !done("fight") ? "fight" : !done("smart") ? "smart" : !done("hands") ? "hands" : H.creator && !done("hero") ? "hero" : H.creator && !done("art") ? "art" : !done("intro") ? "intro" : "", some = done("fight") || done("hero");
      function lesson(k, tag, end, ic, name, note) {
        return "<" + tag + ' class="kg-item' + (k === next ? " kg-main" : "") + '">' + row(ic, name, note, done(k) ? '<em class="ki-done"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="M190 420 50 280l50-50 90 90L412 98l50 50z"/></svg>Done</em>' : "") + "</" + end + ">";
      }
      return "<h1>Tutorials</h1><p>" + (!next ? "You've done them all. Go back over any you like." : some ? "Pick up where you left off, or go back over one." :
        done("intro") ? "That's the heart of it. Learn to fight next" + (H.creator ? ", or start with your own hero." : ".") : "New here? Start with a fight" + (H.creator ? ", or make your own hero." : ".")) + '</p><div class="ki-list">' +
        lesson("intro", 'button type="button" data-intro="start"', "button", H.icons.learn, "Introduction", "What the game is, in two minutes") +
        lesson("fight", 'button type="button" data-coach="start"', "button", H.icons.play, "Learn to fight", "One hero, one foe, about three rounds") +
        lesson("smart", 'button type="button" data-coach="start" data-lesson="smart"', "button", H.icons.foe, "Fight smarter", "Two foes: range, cover, gambits and Halo") +
        lesson("hands", 'button type="button" data-coach="start" data-lesson="hands"', "button", "shield", "What you hold", "Two weapons, a shield, and one to throw") +
        (H.creator ? lesson("hero", 'a href="' + H.creator + '#tutorial"', "a", H.icons.hero, "Make a character", "One choice at a time, with a coach") + lesson("art", 'a href="' + H.creator + '#tutorial-art"', "a", "third-eye", "Learn the Art", "How sorcerers build spells, one Word at a time") : "") +
        '</div><div class="ki-foot"><button type="button" class="kp-btn" data-game="learn">Main menu</button></div>';
    }
  ];

  function draw(q) {
    var c = root.querySelector(".ki-card");
    if (!c) return;
    c.innerHTML = SCREENS[at](); words();
    if (q) { var e = c.querySelector(q); if (e) e.focus(); } else focus();
  }
  // the notes over its rules words (keywords.js)
  function words() { if (window.KSBDWords) root.querySelectorAll(".ki-card p").forEach(window.KSBDWords.mark); }
  // a new screen is read from its heading
  function focus() {
    var h = root.querySelector(".ki-card h1");
    if (!h) return;
    h.tabIndex = -1; h.focus({ preventScroll: true });
    h.closest(".ki-wrap").scrollTop = 0;
  }
  function go(n) { at = n; if (at === 3) fight = 0; draw(); }
  function roll() { dice = []; for (var i = 0; i < WAYS[way].dice; i++) dice.push(1 + Math.floor(Math.random() * 6)); }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-intro]");
    if (!b || !b.closest(".ki-card")) return;
    var a = b.dataset.intro;
    if (a === "next") { if (at === LIST - 1) keep("1"); go(at + 1); }
    else if (a === "back") go(at - 1);
    else if (a === "skip") { keep("0"); go(LIST); }
    else if (a === "start") go(0);
    else if (a === "way") { way = +b.dataset.k; roll(); go(2); }
    else if (a === "again") { roll(); draw('[data-intro="again"]'); }
    else if (a === "press") { fight = 1; draw('[data-intro="strike"]'); }
    else if (a === "strike") { fight = 2; draw('[data-intro="next"]'); }
  });
  return { fresh: fresh, words: words, learned: function () { return done("fight") || done("hero"); }, focus: focus, open: function () { at = fresh() ? 0 : LIST; }, html: function () { return SCREENS[at](); } };
};
