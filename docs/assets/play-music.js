// The menu's, the arena's and the tutorial's music, for play.js, which says which track to play and how loud.
// Each track is cut into short pieces (tools/music/cut.py) that are fetched as they're
// needed and played back to back, for ever: a whole one, unpacked, is more memory than
// a phone will spare. Every piece runs on a little under the next, and one fades into
// the other there, so the joins can't be heard. Test: tools/play-fights/music.js
// The tracks are all by Scott Buckley, CC BY 4.0. The credit on the title screen must stay.
window.KSBDMusic = (function () {
  "use strict";
  // what the app's menus play, and its character builder (creator-music.js)
  var MENU = "sanctuary", BUILDER = "sanctuary";
  // n pieces of len seconds. After the last comes "loop": the first with the ending still ringing over it
  // gain: how loud a track is beside the others. The menu's and the tutorial's are there to be read over
  var TRACKS = { juggernaut: { n: 14, len: 15.08793, gain: 1 }, goliath: { n: 25, len: 14.882, gain: 1 }, "beyond-these-walls": { n: 27, len: 15.07593, gain: 0.5 },
    sanctuary: { n: 16, len: 15.00312, gain: 0.5 } };
  var LEVELS = { quiet: 0.1, normal: 0.25, loud: 0.5 }, JOIN = 0.1, FADE = 1.6, AHEAD = 8, AWAY = 75;
  var me = document.currentScript, home = me ? me.src.replace(/play-music\.js.*$/, "music/") : "music/";
  var now = null, level = "normal", ctx = null;

  function url(name, i) { var n = TRACKS[name].n; return home + name + "-" + (i && i % n === 0 ? "loop" : ("0" + i % n).slice(-2)) + ".mp3"; }

  // pieces are put in the queue a few seconds before they're due, or over a minute before
  // while the page is out of sight, where a browser may run its timers only once a minute
  function feed(v) {
    if (v !== now || v.busy) return;
    clearTimeout(v.timer);
    var len = TRACKS[v.name].len;
    if (v.next - ctx.currentTime > (document.hidden ? AWAY : AHEAD)) { v.timer = setTimeout(function () { feed(v); }, 1000); return; }
    v.busy = true;
    fetch(url(v.name, v.i)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      // the callback form too, for older iPhones
      .then(function (b) { return new Promise(function (ok, no) { var p = ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }); })
      .then(function (buf) {
        v.busy = false; v.tries = 0;
        if (v !== now) return;
        // a slow connection leaves a gap, and the music goes on from there
        var at = Math.max(v.next, ctx.currentTime + 0.05), s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buf; s.connect(g); g.connect(v.out);
        g.gain.setValueAtTime(v.i ? 0 : 1, at);
        if (v.i) { g.gain.setValueAtTime(0, at + JOIN); g.gain.linearRampToValueAtTime(1, at + 2 * JOIN); }
        g.gain.setValueAtTime(1, at + len + JOIN); g.gain.linearRampToValueAtTime(0, at + len + 2 * JOIN);
        var off = v.skip; v.skip = 0; at -= off; // off: how far in it starts, carrying on from another page
        s.start(at + off, off); s.stop(at + len + 3 * JOIN);
        v.live.push(s); s.onended = function () { v.live.splice(v.live.indexOf(s), 1); g.disconnect(); feed(v); };
        v.next = at + len; v.i++; v.played++;
        feed(v);
      })
      .catch(function () { v.busy = false; if (v === now && ++v.tries < 6) v.timer = setTimeout(function () { feed(v); }, 2000 * v.tries); });
  }
  function loud(name) { return LEVELS[level] * TRACKS[name].gain; }
  // the title screen and the character builder are two pages: a track both play goes on from where it was
  var KEPT = "ksbd-play-music-at";
  function carried(name) {
    try {
      var k = JSON.parse(sessionStorage.getItem(KEPT) || "null"); sessionStorage.removeItem(KEPT);
      return k && k.name === name && k.page !== location.pathname && Date.now() - k.when < 15000 && k.at > 0 ? k.at : 0;
    } catch (e) { return 0; }
  }
  window.addEventListener("pagehide", function () {
    try {
      if (!now || !now.played || ctx.state !== "running") { sessionStorage.removeItem(KEPT); return; }
      var T = TRACKS[now.name], at = now.i * T.len - (now.next - ctx.currentTime);
      sessionStorage.setItem(KEPT, JSON.stringify({ name: now.name, at: at < 0 ? 0 : at % (T.n * T.len), page: location.pathname, when: Date.now() }));
    } catch (e) { /* no storage */ }
  });
  function begin(name) {
    var out = ctx.createGain(), t = ctx.currentTime;
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(loud(name), t + 0.3);
    out.connect(ctx.destination);
    var was = carried(name), len = TRACKS[name].len;
    now = { name: name, out: out, i: Math.floor(was / len), skip: was % len, next: t + 0.1, live: [], busy: false, tries: 0, played: 0 };
    feed(now);
  }
  function end(fade) {
    var v = now; if (!v) return;
    now = null; clearTimeout(v.timer);
    var t = ctx.currentTime, g = v.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(0.0001, t + fade);
    v.live.forEach(function (s) { try { s.stop(t + fade); } catch (e) { /* it hadn't started */ } });
    setTimeout(function () { v.out.disconnect(); }, fade * 1000 + 200);
  }

  var want = null;
  // name: a track, or null for silence. Asking again for what's playing changes nothing
  function play(name, lvl, ac) {
    if (!Object.prototype.hasOwnProperty.call(TRACKS, name || "")) name = null;
    if (!name && !now) { want = null; return; }
    if (name === want && lvl === level) return;
    try {
      if (!ctx) ctx = ac(); // the same one as the sounds, which every touch wakes
      if (!ctx) return;
      if (lvl && lvl !== level && LEVELS[lvl]) {
        level = lvl;
        if (now) { var g = now.out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(loud(now.name), t + 0.2); }
      }
      if (name === want) return;
      want = name; end(FADE);
      if (name) begin(name);
    } catch (e) { /* no audio */ }
  }
  // It plays on in another tab or behind another window, so the queue is filled as the page goes
  // out of sight. A phone may silence the page all the same, so coming back wakes it.
  document.addEventListener("visibilitychange", function () {
    if (!now) return;
    if (!document.hidden && ctx.state !== "running") try { ctx.resume().catch(function () { /* the next touch will */ }); } catch (e) { /* no audio */ }
    feed(now);
  });

  return { menu: MENU, builder: BUILDER, play: play, levels: Object.keys(LEVELS), tracks: TRACKS, url: url, state: function () { return { want: want, now: now && now.name, level: level, loud: now ? loud(now.name) : 0, i: now ? now.i : 0, played: now ? now.played : 0, ahead: now ? now.next - ctx.currentTime : 0 }; } };
})();
