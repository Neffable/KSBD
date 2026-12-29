// Music in the app's character builder (overrides/creator-app.html): the title screen's track carries on
// here, with the same volume, which opens from the note at the top. The rules site's builder has none.
// Test: tools/play-fights/music.js
(function () {
  "use strict";
  var MUS = window.KSBDMusic, SND = window.KSBDSound, bar = document.querySelector(".ka-music");
  if (!MUS || !SND || !bar) return;
  if (window.parent !== window) return; // the arena opens the builder inside its own page, which has its own music
  var LEVEL = "ksbd-play-music", SETUP = "ksbd-play-v1"; // both are play.js's
  var CHOICES = [["off", "Off"], ["quiet", "Quiet"], ["normal", "Normal"], ["loud", "Loud"]];
  function setup() { try { return JSON.parse(localStorage.getItem(SETUP) || "null") || {}; } catch (e) { return {}; } }
  function level() {
    if (setup().sound === false) return "off"; // the app's sound switch silences the music too
    try { var v = localStorage.getItem(LEVEL); return v === "off" || MUS.levels.indexOf(v) >= 0 ? v : "normal"; } catch (e) { return "normal"; }
  }
  var now = level(), open = false;
  function play() { MUS.play(now === "off" ? null : MUS.builder, now === "off" ? "" : now, SND.context); }
  function draw() {
    bar.querySelector(".ka-note").setAttribute("aria-expanded", open);
    var row = bar.querySelector(".ka-vol"); row.hidden = !open;
    row.innerHTML = CHOICES.map(function (c) { return '<button type="button" data-v="' + c[0] + '" aria-pressed="' + (c[0] === now) + '">' + c[1] + "</button>"; }).join("");
  }
  function wake() { if (now !== "off") SND.wake(); }
  // a browser that kept the page silent lets it play from the first touch
  ["pointerdown", "touchend", "keydown"].forEach(function (k) { document.addEventListener(k, wake, { capture: true, passive: true }); });
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest(".ka-music button");
    if (!b) { if (open) { open = false; draw(); } return; }
    if (!b.dataset.v) { open = !open; draw(); return; }
    now = b.dataset.v;
    try {
      localStorage.setItem(LEVEL, now);
      var s = setup(); if (now !== "off" && s.sound === false) { s.sound = true; localStorage.setItem(SETUP, JSON.stringify(s)); }
    } catch (e) { /* no storage */ }
    play(); wake(); draw(); bar.querySelector('[data-v="' + now + '"]').focus();
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && open) { open = false; draw(); bar.querySelector(".ka-note").focus(); } });
  bar.hidden = false; draw(); play(); wake();
})();
