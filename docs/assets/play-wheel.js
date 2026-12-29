/* The burning Wheel of Creation behind the app's title screen (play-game.js starts it).
 *
 * One drawing, seen from any height: `up` is how far the eye is above the Wheel, 90 looking
 * straight down on it, about 30 leaning as if you stood outside it, 0 edge-on, where all
 * that's left is a white line in a flame with the light of every world streaming off it.
 * Everything is drawn by code on one canvas: flat colours and ink lines, no blurs, so it is
 * cheap; a slow device gets a coarser canvas, and a still picture if it asks for one.
 * Seen face on, a device with a graphics chip gets the painted one in play-wheel-fire.js instead. */
window.KSBDWheel = (function () {
  "use strict";
  var TAU = Math.PI * 2, SPOKES = 14, TURN = 150; // seconds for one turn
  var INK = "#1c0608";
  // the same "random" numbers every time, so a redraw never jumps
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  // what stands on the spokes: [spoke, distance from the hub, off to the side, length, width, height, kind]
  var TOWN = [];
  for (var s = 0; s < SPOKES; s++) for (var i = 0; i < 6; i++) {
    var q = s * 31 + i * 7, u = 0.33 + i * 0.096 + rnd(q) * 0.03;
    if (rnd(q + 1) < 0.1) continue;
    TOWN.push([s, u, (rnd(q + 2) - 0.5) * 0.03, 0.026 + rnd(q + 3) * 0.026, 0.02 + rnd(q + 4) * 0.018, 0.03 + Math.pow(rnd(q + 5), 2) * 0.1, rnd(q + 6) < 0.24 ? 1 : 0]);
  }
  var RAYS = [], HUES = ["#2fb9a4", "#35c7c9", "#c93fb4", "#8d4fe0", "#c9cf45", "#e39a63", "#e2543c", "#58c98a"];
  for (i = 0; i < 420; i++) RAYS.push({ a: rnd(i + 0.3) * TAU, c: HUES[Math.floor(rnd(i + 500) * HUES.length)], w: rnd(i + 900) < 0.1 ? 2.2 : 0.8, o: 0.3 + rnd(i + 1300) * 0.6, v: 0.12 + rnd(i + 1700) * 0.3, p: rnd(i + 2100) });

  // o: { up, roll (degrees), x, y (centre, 0 to 1), size (radius in px), glow (0 to 1), t (seconds) }
  function draw(cx, w, h, o) {
    var R = o.size, e = o.up * Math.PI / 180, se = Math.sin(e), ce = Math.cos(e), ro = (o.roll || 0) * Math.PI / 180, cr = Math.cos(ro), sr = Math.sin(ro);
    var X0 = o.x * w, Y0 = o.y * h, t = o.t, turn = t / TURN * TAU, edge = 1 - smooth(1, 15, o.up), P = 0.2, ox = 0, oy = 0;
    // a point on or over the Wheel (z towards you, y up) to the screen
    function at(x, y, z) {
      var k = R / (1 - (z * ce + y * se) * P), a = x * k, b = (z * se - y * ce) * k;
      ox = X0 + a * cr - b * sr; oy = Y0 + a * sr + b * cr;
    }
    function polar(a, r, y) { at(Math.cos(a) * r, y || 0, Math.sin(a) * r); }
    function move() { cx.moveTo(ox, oy); }
    function line() { cx.lineTo(ox, oy); }
    function curve(a, r, a2, r2, y) { polar(a, r, y); var x = ox, z = oy; polar(a2, r2, y); cx.quadraticCurveTo(x, z, ox, oy); }
    function glow(x, y, r, stops) { var g = cx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(function (c) { g.addColorStop(c[0], c[1]); }); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); }
    function squashed(rx, ry, stops) { cx.save(); cx.translate(X0, Y0); cx.rotate(ro); cx.scale(1, ry / rx); var x = X0, y = Y0; X0 = Y0 = 0; glow(0, 0, rx, stops); X0 = x; Y0 = y; cx.restore(); }

    // tongues of fire along a circle: side 1 licks outwards, -1 inwards, all trailing the turn
    function licks(r, side, n, len, y, from) {
      var d = TAU / n, a = turn + (from || 0);
      polar(a, r, y); move();
      for (var i = 0; i < n; i++, a += d) {
        var z = rnd(i + r * 77 + side), big = z > 0.8 ? 1.9 : 1, l = side * len * (0.35 + z * 0.75) * big * (0.78 + 0.22 * Math.sin(t * (2 + z * 3) + i * 2.4));
        curve(a + d * 0.75, r + l * 0.25, a - d * (0.5 + z * 0.9 * big), r + l, y);
        curve(a + d * 0.62, r + l * 0.45, a + d, r, y);
      }
    }

    cx.lineJoin = "round";
    // ---- the light streaming off it: bright edge-on, a breath of it from anywhere else
    var beams = mix(o.rays == null ? 0.16 : o.rays, 1, edge), far = Math.sqrt(w * w + h * h);
    if (edge > 0.01) [[-0.62, -0.1], [0.6, 0.16], [-0.4, 0.62], [0.42, -0.6]].forEach(function (b, i) {
      cx.globalAlpha = edge * 0.5; glow(X0 + b[0] * h, Y0 + b[1] * h, h * 0.48, [[0, i % 2 ? "rgba(22,104,92,.75)" : "rgba(20,88,96,.75)"], [1, "rgba(10,40,48,0)"]]);
    });
    if (beams > 0.01) RAYS.forEach(function (r) {
      var c = Math.cos(r.a), n = Math.sin(r.a), rx = R * 0.92 * Math.abs(c), ry = R * mix(Math.max(0.1, se * 0.9), 0.1, edge), k = rx + ry * Math.abs(n), px = c * k, py = n * ry * 1.05;
      var dx = c * mix(1, 0.85, edge), dy = n, x1 = X0 + px * cr - py * sr, y1 = Y0 + px * sr + py * cr, vx = dx * cr - dy * sr, vy = dx * sr + dy * cr;
      cx.strokeStyle = r.c; cx.lineWidth = r.w * Math.max(1, R / 600); cx.globalAlpha = beams * r.o * 0.55;
      cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x1 + vx * far, y1 + vy * far); cx.stroke();
      var m = ((t * r.v * 0.6 + r.p) % 1) * far * 0.9; // a brighter length of it, on its way out
      cx.globalAlpha = beams * r.o; cx.beginPath(); cx.moveTo(x1 + vx * m, y1 + vy * m); cx.lineTo(x1 + vx * (m + far * 0.1), y1 + vy * (m + far * 0.1)); cx.stroke();
    });
    cx.globalAlpha = 1;

    var lw = Math.max(0.7, R * 0.0032), body = smooth(0, 9, o.up);
    if (body > 0) {
      cx.globalAlpha = body;
      squashed(R * 1.5, R * 1.5 * Math.max(se, 0.14), [[0, "rgba(255,120,50,.34)"], [0.55, "rgba(190,50,24,.26)"], [0.72, "rgba(170,40,20,.2)"], [1, "rgba(90,16,8,0)"]]);
      var D = 0.15 * smooth(88, 55, o.up) * smooth(0, 26, o.up); // the rim's depth
      cx.strokeStyle = INK; cx.lineWidth = lw;

      // the rim's wall, hanging under it: the far side's inner face, then the near side's outer one
      function wall(r, a0, a1, deep, c1, c2) {
        var n = 46, i, a;
        cx.beginPath();
        for (i = 0; i <= n; i++) { polar(mix(a0, a1, i / n), r, 0); if (i) line(); else move(); }
        for (i = n; i >= 0; i--) {
          a = mix(a0, a1, i / n); var z = rnd(i + deep * 100), b = deep * (0.95 + z * 0.4 + 0.08 * Math.sin(t * 3 + i * 1.9));
          polar(a, r, -deep * 0.8); line();
            if (i) { polar(a - (a1 - a0) / n * 0.8, r, -deep * 0.85); var x = ox, y = oy; polar(a - (a1 - a0) / n * 0.3, r, -b); cx.quadraticCurveTo(x, y, ox, oy); }
        }
        cx.closePath();
        polar((a0 + a1) / 2, r, 0); var y0 = oy; polar((a0 + a1) / 2, r, -deep); var g = cx.createLinearGradient(0, Y0 - R * se, 0, Math.max(y0, oy) + 1); g.addColorStop(0, c1); g.addColorStop(1, c2); cx.fillStyle = g; cx.fill(); cx.stroke();
      }
      if (D > 0.004) {
        wall(0.88, Math.PI, TAU, D * 0.6, "#4d120c", "#6e1c10");
        wall(1.0, 0, Math.PI, D, "#a82a16", "#c93a1c");
        // an eye on the wall between each pair of spokes
        for (s = 0; s < SPOKES; s++) {
          var a = (turn + (s + 0.5) / SPOKES * TAU) % TAU; if (a > Math.PI - 0.08 || a < 0.08) continue;
          [[0.036, INK], [0.029, "#d9552c"], [0.021, "#123a42"], [0.009, "#7fd6cf"]].forEach(function (c) {
            cx.beginPath(); for (var j = 0; j < 14; j++) { var b = j / 14 * TAU; polar(a + Math.cos(b) * c[0], 1.0, -D * 0.47 + Math.sin(b) * c[0] * 1.05); if (j) line(); else move(); } cx.closePath(); cx.fillStyle = c[1]; cx.fill();
          });
          cx.beginPath(); [0, 1, 2, 3].forEach(function (j) { var b = j * TAU / 4 + TAU / 8; polar(a + Math.cos(b) * 0.03, 1.0, -D * 0.47 + Math.sin(b) * 0.032); move(); polar(a + Math.cos(b) * 0.056, 1.0, -D * 0.47 + Math.sin(b) * 0.058); line(); });
          cx.lineWidth = R * 0.011; cx.stroke(); cx.lineWidth = lw;
        }
      }
      // the rim: a red ring of fire, an orange one in it, a pale road along the middle
      [["#c4351a", 1.0, 0.875, 0.075, 60], ["#ee7431", 0.985, 0.893, 0.03, 84], ["#f8b06a", 0.957, 0.918, 0.014, 90]].forEach(function (c, i) {
        cx.beginPath(); licks(c[1], 1, c[4], c[3], 0); cx.closePath(); licks(c[2], -1, c[4] - 14, c[3], 0, 0.4); cx.closePath();
        cx.fillStyle = c[0]; cx.fill("evenodd"); if (!i) cx.stroke();
      });

      // the spokes, the far ones first
      var order = []; for (s = 0; s < SPOKES; s++) order.push(turn + s / SPOKES * TAU);
      order.sort(function (a, b) { return Math.sin(a) - Math.sin(b); });
      order.forEach(function (a) {
        var id = Math.round(((a - turn) / TAU) * SPOKES), ca = Math.cos(a), sa = Math.sin(a), sway = Math.sin(t * 1.3 + id * 2) * 0.012;
        function on(u, v) { at(ca * u - sa * v, 0, sa * u + ca * v); }
        function bend(u, v, u2, v2) { on(u, v); var x = ox, y = oy; on(u2, v2); cx.quadraticCurveTo(x, y, ox, oy); }
        [[1, 0.052, 1.27, 0.05], [0, 0.031, 1.15, 0.02]].forEach(function (c) {
          var n = 11, end = c[2] + 0.03 * Math.sin(t * 2.1 + id * 1.7), g;
          function wide(u) { return c[1] * (0.42 + 0.75 * smooth(0.1, 0.75, u)); }
          function side(sg) { // along one edge, out from the hub (sg 1) or back in (-1)
            for (var j = 0; j < n; j++) {
              var k = sg > 0 ? j : n - 1 - j, u0 = 0.14 + k * 0.086, u1 = u0 + 0.086, z = rnd(k + id * 17 + sg * 5 + c[0]), l = c[3] * (0.3 + z) * (0.75 + 0.25 * Math.sin(t * (2.5 + z * 3) + k * 2 + id));
              if (sg > 0) { bend(u0 + 0.05, wide(u0), u1 + 0.05 + z * 0.03, wide(u1) + l); bend(u1 + 0.01, wide(u1) + l * 0.3, u1, wide(u1)); }
              else { bend(u1 + 0.01, -wide(u1) - l * 0.3, u1 + 0.05 + z * 0.03, -wide(u1) - l); bend(u0 + 0.05, -wide(u0), u0, -wide(u0)); }
            }
          }
          cx.beginPath(); on(0.1, 0); move(); side(1); bend(1.13, wide(1) * 0.9, end, sway); bend(1.13, -wide(1) * 0.9, 1.086, -wide(1)); side(-1); cx.closePath();
          on(0.1, 0); var x = ox, y = oy; on(end, 0); g = cx.createLinearGradient(x, y, ox, oy);
          if (c[0]) [[0, "#e6fbff"], [0.1, "#a5dfe6"], [0.17, "#ef7a3a"], [0.66, "#dd4a20"], [0.84, "#d8321c"], [0.9, "#d98270"], [0.95, "#7fd8d0"], [1, "#c4fff4"]].forEach(function (q) { g.addColorStop(q[0], q[1]); });
          else [[0, "#fff"], [0.14, "#ffe9c4"], [0.3, "#f9b777"], [0.8, "#f08a48"], [0.93, "#f4603a"], [1, "#f6a08a"]].forEach(function (q) { g.addColorStop(q[0], q[1]); });
          cx.fillStyle = g; cx.fill(); if (c[0]) cx.stroke();
        });
      });

      // the towns on them, and Throne in the middle, from the back to the front
      function face(ps, c) { cx.beginPath(); ps.forEach(function (p, i) { at(p[0], p[1], p[2]); if (i) line(); else move(); }); cx.closePath(); cx.fillStyle = c; cx.fill(); cx.stroke(); }
      cx.lineWidth = lw * 0.8;
      var towns = TOWN.map(function (b) { var a = turn + b[0] / SPOKES * TAU; return { b: b, a: a, z: Math.sin(a) * b[1] }; }).sort(function (a, b) { return a.z - b.z; }), done = false;
      towns.forEach(function (n) {
        if (n.z > 0 && !done) { done = true; throne(); cx.strokeStyle = INK; cx.lineWidth = lw * 0.8; }
        var b = n.b, ca = Math.cos(n.a), sa = Math.sin(n.a), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) { var u = b[1] + k[0] * b[3] / 2, v = b[2] + k[1] * b[4] / 2; return [ca * u - sa * v, sa * u + ca * v]; }), H = b[5];
        if (b[6]) { // a dome
          var mx = ca * b[1] - sa * b[2], mz = sa * b[1] + ca * b[2], r = b[3] * 0.62; at(mx, 0, mz); var x = ox, y = oy; at(mx, r, mz); var up = Math.sqrt((ox - x) * (ox - x) + (oy - y) * (oy - y)), rr = r * R;
          cx.beginPath(); cx.ellipse(x, y, rr, Math.max(up, rr * se), ro, Math.PI, TAU); cx.ellipse(x, y, rr, rr * se, ro, 0, Math.PI); cx.closePath(); cx.fillStyle = "#3d8b95"; cx.fill(); cx.stroke();
          cx.beginPath(); cx.ellipse(x - rr * 0.3, y - up * 0.45, rr * 0.22, rr * 0.16, ro - 0.5, 0, TAU); cx.fillStyle = "#9adbd8"; cx.fill(); return;
        }
        for (var k = 0; k < 4; k++) { // only the walls that face you
          var p = c[k], q = c[(k + 1) % 4], nz = -(q[0] - p[0]), nx = q[1] - p[1]; if (nz <= 0) continue;
          face([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], H, q[1]], [p[0], H, p[1]]], nx > 0 ? "#1b4a57" : "#2b6b78");
        }
        face(c.map(function (p) { return [p[0], H, p[1]]; }), "#59aeb3");
      });
      if (!done) throne();
    }
    function ring(r, y, c, ink) { cx.beginPath(); for (var j = 0; j < 40; j++) { polar(j / 40 * TAU, r, y); if (j) line(); else move(); } cx.closePath(); cx.fillStyle = c; cx.fill(); if (ink) cx.stroke(); }
    function throne() {
      cx.beginPath(); licks(0.17, 1, 34, 0.11, 0.004); cx.closePath(); cx.fillStyle = "#bfeef0"; cx.fill();
      cx.beginPath(); licks(0.15, 1, 30, 0.06, 0.004, 1); cx.closePath(); cx.fillStyle = "#fff"; cx.fill();
      cx.strokeStyle = "#04191c"; cx.lineWidth = lw * 1.2;
      ring(0.128, 0, "#0c3a3b", 1); ring(0.128, 0.03, "#1f7f73", 1); ring(0.098, 0.03, "#0e4a48", 1); ring(0.076, 0.05, "#2a9a86", 1); ring(0.045, 0.05, "#5c1c10", 1);
      for (var j = 0; j < 14; j++) { polar(turn + j / 14 * TAU, 0.113, 0.03); cx.fillStyle = "#8ff0d8"; cx.beginPath(); cx.arc(ox, oy, R * 0.0055, 0, TAU); cx.fill(); }
      // the axle: the Flame Immortal, rising out of it
      var tall = ce * (o.axle == null ? 1 : o.axle);
      cx.globalCompositeOperation = "lighter";
      if (tall > 0.05) {
        var L = 1.5, a0 = cx.globalAlpha; at(0, 0.05, 0); var x0 = ox, y0 = oy; at(0, 0.05 + L, 0); var g = cx.createLinearGradient(x0, y0, ox, oy);
        [[0, "rgba(255,250,235,.95)"], [0.1, "rgba(255,196,150,.75)"], [0.35, "rgba(226,84,50,.5)"], [1, "rgba(150,26,16,.12)"]].forEach(function (c) { g.addColorStop(c[0], c[1]); });
        cx.fillStyle = g; cx.globalAlpha = a0 * Math.min(1, tall * 1.2);
        for (j = 0; j < 9; j++) { // long flat streaks, each swaying a little
          var m = (j - 4) / 4, wb = 0.008, wt = 0.03 + rnd(j + 40) * 0.035, sw = Math.sin(t * (0.5 + rnd(j) * 0.7) + j * 2) * 0.012;
          cx.beginPath(); at(m * 0.026 - wb, 0.05, 0); move(); at(m * 0.026 + wb, 0.05, 0); line(); at(m * 0.24 + sw + wt, L, 0); line(); at(m * 0.24 + sw - wt, L, 0); line(); cx.closePath(); cx.fill();
        }
        cx.globalAlpha = a0;
      }
      at(0, 0.05, 0); glow(ox, oy, R * (0.24 + 0.015 * Math.sin(t * 2.3)), [[0, "rgba(255,250,230,.95)"], [0.12, "rgba(255,226,170,.6)"], [0.4, "rgba(150,220,225,.16)"], [1, "rgba(60,120,140,0)"]]);
      cx.globalCompositeOperation = "source-over";
      if (tall > 0.05) { // rings of white smoke around its foot
        cx.strokeStyle = "rgba(245,250,250,.75)"; cx.lineCap = "round";
        for (j = 0; j < 3; j++) { var rr = 0.05 + j * 0.022, st = t * (0.5 - j * 0.12) + j * 2; cx.lineWidth = R * (0.007 - j * 0.0012); cx.beginPath(); for (var k = 0; k <= 16; k++) { polar(st + k / 16 * 4.2, rr, 0.1 + j * 0.075); if (k) line(); else move(); } cx.stroke(); }
        cx.lineCap = "butt";
      }
    }

    // ---- edge-on: a white line in a flame
    if (edge > 0.01) {
      cx.globalAlpha = edge; cx.globalCompositeOperation = "lighter";
      var b = 1 + 0.03 * Math.sin(t * 1.9);
      squashed(R * 1.7, R * 0.075 * b, [[0, "rgba(255,90,30,1)"], [0.45, "rgba(236,50,22,.85)"], [0.8, "rgba(200,30,16,.4)"], [1, "rgba(120,10,8,0)"]]);
      squashed(R * 0.8, R * 0.13 * b, [[0, "rgba(255,160,60,.95)"], [0.5, "rgba(250,100,30,.5)"], [1, "rgba(200,40,16,0)"]]);
      squashed(R * 0.42, R * 0.085 * b, [[0, "rgba(255,255,240,1)"], [0.4, "rgba(255,226,130,.85)"], [1, "rgba(255,150,40,0)"]]);
      cx.globalCompositeOperation = "source-over";
      cx.strokeStyle = "#fffdf4"; cx.lineWidth = Math.max(1.4, R * 0.007); cx.beginPath(); cx.moveTo(X0 - cr * far, Y0 - sr * far); cx.lineTo(X0 + cr * far, Y0 + sr * far); cx.stroke();
      cx.strokeStyle = "rgba(255,255,255,.4)"; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(X0 + sr * far, Y0 - cr * far); cx.lineTo(X0 - sr * far, Y0 + cr * far); cx.stroke();
    }
    cx.globalAlpha = 1;
  }

  // where the Wheel sits behind the menu, in a window w by h
  function place(view, w, h) {
    var tall = h > w, face = view === "face";
    return face ? { up: 90, x: 0.5, y: tall ? 0.38 : 0.5, size: tall ? w * 0.52 : Math.min(h * 0.43, w * 0.36) }
      : { up: tall ? 40 : 30, x: 0.5, y: tall ? 0.42 : 0.6, size: tall ? Math.max(w * 0.98, h * 0.42) : Math.max(w * 0.4, h * 0.62) };
  }
  /* Draws the Wheel on `cv` for as long as it's on the page. o: view "tilt" or "face",
   * still (one picture, no movement), side (hold edge-on until open() is called),
   * tipped (when it started to tip over from edge-on, if a redraw has to carry that on).
   * open() tips it over from edge-on to its place. */
  function start(cv, o) {
    var art = fire(cv, o), cx, me; if (art) cv = kept.cv;
    cx = art ? null : cv.getContext("2d"); me = cv.wheelRun = (cv.wheelRun || 0) + 1;
    var from = o.tipped && !o.still && performance.now() - o.tipped < OPEN ? o.tipped : null, last = 0, sharp = 1, slow = 0, seen = 0, size = "";
    if (!art && !cx) return null;
    function frame(now) {
      var w = cv.clientWidth, h = cv.clientHeight, k = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1.7e6 / Math.max(1, w * h))) * sharp, p, to, wide;
      if (!w || !h) return;
      if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
      if (cx) { cx.setTransform(k, 0, 0, k, 0, 0); cx.clearRect(0, 0, w, h); }
      to = place(o.view, w, h); p = o.side ? 0 : from === null ? 1 : smooth(0, OPEN, now - from); wide = Math.max(w, h);
      if (p >= 1) from = null;
      var at = { up: to.up * p, roll: 82 * (1 - smooth(0, 0.8, p)), x: 0.5, y: mix(0.5, to.y, p), size: mix(wide * 0.5, to.size, p), t: o.still ? 7 : now / 1000 };
      if (cx) return draw(cx, w, h, at);
      at.size *= k; at.edge = 1 - smooth(1, 15, at.up); at.turn = at.t / TURN * TAU; at.t %= 3600; art.draw(at);
    }
    function step(now) {
      if (cv.wheelRun !== me) return;
      if (!cv.isConnected) { if (art) setTimeout(function () { if (kept && kept.cv === cv && !cv.isConnected) { kept = null; art.free(); } }, 5000); return; }
      if (art && art.dead()) { kept = null; noFire = true; var c = cv.cloneNode(); cv.replaceWith(c); start(c, o); return; } // the graphics chip gave up: ink it
      if (o.still) { // redrawn only when the window changes
        if (size !== cv.clientWidth + "x" + cv.clientHeight) { size = cv.clientWidth + "x" + cv.clientHeight; frame(now); }
        setTimeout(function () { requestAnimationFrame(step); }, 400); return;
      }
      requestAnimationFrame(step);
      if (now - last < 30) return; // about 30 frames a second is plenty
      // a device that can't keep up gets a coarser picture, then a still one
      if (last && now - last < 1000) { slow += now - last; if (++seen === 30) { if (slow / seen > 62) { if (sharp > 0.5) sharp -= 0.25; else if (from === null && !o.side) o.still = true; } slow = seen = 0; } }
      last = now; frame(now);
    }
    frame(performance.now()); // at once: the menu is redrawn whole at each press, and mustn't blink
    requestAnimationFrame(step);
    return { open: function () { if (!o.side) return; o.side = false; size = ""; if (!o.still) from = performance.now(); }, canvas: cv };
  }
  var OPEN = 2600;
  // The painted Wheel (play-wheel-fire.js) keeps one canvas, moved into each redraw of the menu, since
  // setting it up takes a moment. It's let go a few seconds after the title screen is left.
  var kept = null, noFire = false;
  function fire(cv, o) {
    if (o.view !== "face" || noFire || !window.KSBDWheelFire) return null;
    if (!kept) {
      var c = cv.cloneNode(), art = KSBDWheelFire.create(c, Math.max(window.innerWidth, window.innerHeight) * (window.devicePixelRatio || 1) > 1300);
      if (!art) { noFire = true; return null; }
      kept = { cv: c, art: art };
    }
    cv.replaceWith(kept.cv); return kept.art;
  }
  return { draw: draw, start: start };
})();
