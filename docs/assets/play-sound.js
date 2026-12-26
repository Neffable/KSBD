// The sounds of a fight, for play.js: all made here out of tones and noise, so
// there are no sound files to load. play.js says what happened, and this says
// how it sounds. To add one, add it to SOUNDS; `p` is a small random change of
// pitch, so the same blow twice in a row isn't the same sound twice.
// Test, and a recording of them all: tools/play-fights/sounds.js
window.KSBDSound = (function () {
  "use strict";
  var LEVELS = { quiet: 0.4, normal: 1, loud: 2 };
  var AC = null, desk = null;

  // what every sound goes through: one volume, and a limiter so ten at once don't crackle
  function mixer(ac) {
    var g = ac.createGain(), c = ac.createDynamicsCompressor();
    c.threshold.value = -12; c.knee.value = 6; c.ratio.value = 12; c.attack.value = 0.002; c.release.value = 0.12;
    g.connect(c); c.connect(ac.destination);
    return g;
  }

  // the two things every sound is made of, `at` seconds after t0
  function tools(ac, out, t0) {
    return {
      noise: function (at, len, f0, f1, q, vol, type, rise) {
        var n = Math.floor(ac.sampleRate * len), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0), st = t0 + at;
        for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        var src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = buf; fl.type = type || "bandpass"; fl.Q.value = q;
        fl.frequency.setValueAtTime(f0, st); fl.frequency.exponentialRampToValueAtTime(f1, st + len);
        if (rise) { g.gain.setValueAtTime(0.001, st); g.gain.exponentialRampToValueAtTime(vol, st + rise); } else g.gain.setValueAtTime(vol, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + len);
        src.connect(fl); fl.connect(g); g.connect(out); src.start(st); src.stop(st + len + 0.02);
      },
      tone: function (at, type, f0, f1, len, vol, rise) {
        var o = ac.createOscillator(), g = ac.createGain(), st = t0 + at;
        o.type = type; o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f1, st + len);
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + (rise || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, st + len);
        o.connect(g); g.connect(out); o.start(st); o.stop(st + len + 0.02);
      }
    };
  }

  var SOUNDS = {
    // ---- moving
    step: function (s, p) { [0, 0.13, 0.26].forEach(function (at, i) { s.noise(at, 0.07, (i % 2 ? 420 : 520) * p, 130, 0.8, 0.75, "lowpass"); s.tone(at, "sine", (i % 2 ? 105 : 120) * p, 62, 0.07, 0.4); }); },
    hooves: function (s, p) { [0, 0.09, 0.22, 0.31].forEach(function (at, i) { s.noise(at, 0.035, (i % 2 ? 950 : 1250) * p, 500, 3, 0.7); s.tone(at, "triangle", (i % 2 ? 330 : 410) * p, 170, 0.05, 0.4); }); },
    fly: function (s, p) { [0, 0.2].forEach(function (at) { s.noise(at, 0.22, 260 * p, 900 * p, 0.9, 1.1, "bandpass", 0.09); }); },
    shove: function (s, p) { s.noise(0, 0.32, 700 * p, 180, 0.7, 1, "lowpass", 0.03); s.noise(0.02, 0.26, 1500 * p, 700, 2, 0.4); },
    // ---- the swing or the shot, before it lands
    swing: function (s, p) { s.noise(0, 0.16, 600 * p, 1900 * p, 1.4, 0.9, "bandpass", 0.07); },
    fist: function (s, p) { s.noise(0, 0.11, 500 * p, 1200 * p, 1.2, 0.9, "bandpass", 0.05); },
    blade: function (s, p) { s.noise(0, 0.17, 2200 * p, 5600 * p, 2.2, 0.6, "bandpass", 0.08); },
    heavy: function (s, p) { s.noise(0, 0.24, 180 * p, 620 * p, 1, 1.5, "bandpass", 0.13); },
    claw: function (s, p) { [0, 0.05, 0.1].forEach(function (at) { s.noise(at, 0.08, 3600 * p, 1500 * p, 2, 0.45, "bandpass", 0.015); }); },
    thrown: function (s, p) { [0, 0.06, 0.12].forEach(function (at, i) { s.noise(at, 0.07, (900 + 350 * i) * p, (1300 + 350 * i) * p, 2.5, 1.1, "bandpass", 0.03); }); },
    bow: function (s, p) { s.tone(0, "triangle", 310 * p, 170 * p, 0.16, 0.5, 0.003); s.tone(0, "sawtooth", 620 * p, 330 * p, 0.05, 0.12, 0.002); s.noise(0.03, 0.15, 4800 * p, 2300, 4, 0.4, "bandpass", 0.03); },
    gun: function (s, p) { s.noise(0, 0.05, 6500, 2500, 0.5, 1.4, "lowpass"); s.noise(0.01, 0.38, 2600 * p, 160, 0.6, 1, "lowpass"); s.tone(0, "sine", 150 * p, 38, 0.2, 0.9, 0.002); },
    magic: function (s, p) { [440, 660, 990].forEach(function (f, i) { s.tone(0.03 * i, "sine", f * p, f * 1.5 * p, 0.3, 0.2, 0.08); }); s.noise(0, 0.3, 1200, 5200, 3, 0.2, "bandpass", 0.15); },
    // ---- how it landed
    miss: function (s, p) { s.noise(0, 0.24, 1100 * p, 3200 * p, 1.6, 0.6, "bandpass", 0.08); },
    press: function (s, p) { s.noise(0, 0.08, 1200 * p, 400, 1.2, 0.9); s.tone(0, "triangle", 220 * p, 120, 0.08, 0.35); },
    hit: function (s, p) { s.noise(0, 0.12, 1800 * p, 300, 0.8, 0.9); s.tone(0, "sine", 140 * p, 60, 0.14, 0.6); },
    crit: function (s, p) { s.noise(0, 0.18, 3000 * p, 500, 0.7, 1); s.tone(0, "square", 660 * p, 640 * p, 0.35, 0.12); s.tone(0, "square", 990 * p, 960 * p, 0.35, 0.08); s.tone(0, "sine", 120, 45, 0.3, 0.7); },
    steel: function (s, p) { [2130, 3390, 4810].forEach(function (f, i) { s.tone(0, "sine", f * p, f * 0.995 * p, 0.26 - 0.06 * i, 0.13 - 0.03 * i, 0.002); }); }, // over a hit made with a blade
    thud: function (s, p) { s.tone(0, "sine", 88 * p, 36, 0.28, 0.9, 0.003); s.noise(0, 0.14, 420, 90, 0.6, 0.8, "lowpass"); }, // over a hit made with something heavy
    big: function (s) { s.tone(0, "sine", 90, 35, 0.4, 0.8); s.noise(0, 0.3, 600, 80, 0.6, 0.7, "lowpass"); },
    block: function (s, p) { [520, 1370, 2240].forEach(function (f, i) { s.tone(0, "triangle", f * p, f * 0.98 * p, 0.2 - 0.04 * i, 0.32 - 0.08 * i, 0.002); }); s.noise(0, 0.04, 2600, 1200, 1.2, 0.5); },
    ko: function (s, p) { s.tone(0, "sawtooth", 180 * p, 50, 0.5, 0.28); s.noise(0, 0.45, 900, 90, 0.7, 1, "lowpass"); },
    // ---- what it left behind
    flame: function (s) { s.tone(0, "sine", 660, 990, 0.18, 0.18); s.tone(0.06, "sine", 990, 1320, 0.2, 0.12); },
    status: function (s, p) { s.tone(0, "triangle", 392 * p, 370 * p, 0.12, 0.28); s.tone(0.09, "triangle", 311 * p, 262 * p, 0.2, 0.28); },
    buff: function (s, p) { [784, 1047, 1568].forEach(function (f, i) { s.tone(0.055 * i, "triangle", f * p, f * 1.01 * p, i === 2 ? 0.34 : 0.13, 0.2, 0.006); }); s.tone(0.11, "sine", 3136 * p, 3140 * p, 0.26, 0.05, 0.01); }, // something good: a short, bright climb
    heal: function (s) { [523, 659, 784].forEach(function (f, i) { s.tone(0.08 * i, "sine", f, f, 0.34, 0.26, 0.03); }); },
    vigor: function (s) { s.tone(0, "triangle", 262, 392, 0.24, 0.3, 0.05); s.noise(0, 0.2, 700, 1800, 2, 0.14, "bandpass", 0.1); },
    // ---- the fight itself
    turn: function (s) { s.tone(0, "sine", 587, 587, 0.4, 0.24, 0.006); s.tone(0, "sine", 1621, 1615, 0.22, 0.06, 0.003); s.tone(0.12, "sine", 880, 880, 0.5, 0.22, 0.006); },
    foeturn: function (s) { [0, 0.17].forEach(function (at) { s.tone(at, "sine", 105, 58, 0.26, 0.6, 0.004); s.tone(at, "triangle", 210, 116, 0.16, 0.25, 0.004); s.noise(at, 0.05, 500, 150, 0.8, 0.4, "lowpass"); }); },
    win: function (s) { [392, 523, 659, 784].forEach(function (f, i) { var len = i === 3 ? 1.1 : 0.35; s.tone(0.15 * i, "triangle", f, f, len, 0.3, 0.012); s.tone(0.15 * i, "sine", f * 2, f * 2, len, 0.1, 0.012); }); s.tone(0.45, "triangle", 523, 523, 1.1, 0.18, 0.02); },
    lose: function (s) { [330, 311, 262, 196].forEach(function (f, i) { s.tone(0.24 * i, "triangle", f, f * 0.985, i === 3 ? 1.2 : 0.4, 0.32, 0.02); }); s.tone(0.72, "sine", 98, 92, 1.3, 0.28, 0.03); },
    undo: function (s) { s.noise(0, 0.16, 2400, 500, 2, 0.8, "bandpass", 0.06); },
    fire: function (s) { s.noise(0, 1.2, 400, 2400, 0.4, 0.7); s.noise(0, 0.8, 120, 60, 0.5, 0.6, "lowpass"); },
    rumble: function (s) { s.noise(0, 1.2, 220, 50, 0.6, 1, "lowpass"); s.tone(0, "sine", 60, 30, 1, 0.5); },
    clack: function (s, p, hard) { var v = 0.2 + 0.7 * hard; s.noise(0, 0.035, 3400, 1500, 2.2, v); s.tone(0, "triangle", 1100 - 400 * hard, 420, 0.03, 0.25 * v); },
    blip: function (s) { s.tone(0, "sine", 880, 1320, 0.12, 0.2); }
  };
  // each way of attacking: how long before it lands, and what a hit with it adds
  var WAYS = { swing: [0.1], fist: [0.07], blade: [0.11, "steel"], heavy: [0.17, "thud"], claw: [0.08], thrown: [0.16], bow: [0.16], gun: [0.07], magic: [0.2] };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // draw one sound on any audio context (the test records them this way)
  function draw(ac, out, name, t0, level, hard) {
    var g = ac.createGain(); g.gain.value = 0.4 * (LEVELS[level] || 1); g.connect(out);
    SOUNDS[name](tools(ac, g, t0), 0.94 + Math.random() * 0.12, hard === undefined ? 0.5 : hard);
  }
  function context() {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); desk = mixer(AC); }
    return AC;
  }
  // Browsers keep a page silent until it's touched, and phones silence it again
  // after a call or a spell in the background: every touch wakes it up.
  function wake() { try { if (context() && AC.state !== "running") AC.resume().catch(function () { /* not yet */ }); } catch (e) { /* no audio */ } }

  // o.at: seconds from now. o.hard: how hard a die knocks, 0 to 1
  function play(name, level, o) {
    if (!has(SOUNDS, name)) return;
    try {
      if (!context()) return;
      var go = function () { draw(AC, desk, name, AC.currentTime + 0.01 + ((o && o.at) || 0), level, o && o.hard); };
      if (AC.state === "running") { go(); return; }
      // still asleep: a sound that would come late is better not heard
      var asked = Date.now();
      AC.resume().then(function () { if (Date.now() - asked < 250) go(); }).catch(function () { /* not yet */ });
    } catch (e) { /* no audio */ }
  }

  return { names: Object.keys(SOUNDS), ways: WAYS, way: function (k) { return has(WAYS, k) ? k : "swing"; }, levels: Object.keys(LEVELS), play: play, wake: wake, context: context, draw: draw, mixer: mixer };
})();
