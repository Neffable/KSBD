/* KSBD play mode: paints the ground of a battle map.
 *
 * Pure numbers in, pixels out, so it runs in a worker (play.js never waits for it) and in
 * node. The place is built as a height for every point plus a colour (ground first, then
 * things standing on it), then lit once: a low sun, the shadows it throws, dirt in the
 * corners, and whatever burns. Then it's tilted a little, so tall things show their near side.
 *
 * Lengths here are in hexes (1 = the width of a hex), whatever the size of the map.
 * paint(job) takes { zones: [{ x, y, t, prop, feats }], w, h, box: [x0, y0, x1, y1], ppu,
 * flat, look, bg, walls, ink } and hands back the picture in bands. box is the part to paint and ppu the pixels to
 * a hex. flat means flat-topped hexes (phones).
 */
(function (G) {
  "use strict";
  var TILT = 0.5; // how much of its height a thing shows on its near side

  // ------------------------------------------------------------ noise
  // two tiles, made once: soft noise, and cells (distance to the edge between two, and which)
  var S = 512, M = S - 1, soft, cellD, cellI;
  function rnd(n) { n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d); n = Math.imul(n ^ n >>> 12, 0x297a2d39); return ((n ^ n >>> 15) >>> 0) / 4294967296; }
  function hash(a, b) { return rnd(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ 0x5bd1e995); }
  function tiles() {
    if (soft) return;
    soft = new Float32Array(S * S); cellD = new Float32Array(S * S); cellI = new Float32Array(S * S);
    var x, y, o;
    for (o = 0; o < 6; o++) {
      var n = 8 << o, st = S / n, amp = Math.pow(0.55, o) * 0.47;
      for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
        var gx = x / st, gy = y / st, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, m = n - 1;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        var a = hash(ix + o * 99, iy), b = hash((ix + 1 & m) + o * 99, iy), c = hash(ix + o * 99, iy + 1 & m), d = hash((ix + 1 & m) + o * 99, iy + 1 & m);
        soft[y * S + x] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
      }
    }
    var N = 16, sz = S / N;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      var f1 = 1e9, f2 = 1e9, id = 0, cx = Math.floor(x / sz), cy = Math.floor(y / sz);
      for (var j = -1; j < 2; j++) for (var i = -1; i < 2; i++) {
        var qx = cx + i, qy = cy + j, wx = qx & N - 1, wy = qy & N - 1;
        var px = (qx + 0.15 + 0.7 * hash(wx, wy + 500)) * sz - x, py = (qy + 0.15 + 0.7 * hash(wx + 500, wy)) * sz - y, dd = Math.sqrt(px * px + py * py);
        if (dd < f1) { f2 = f1; f1 = dd; id = hash(wx, wy); } else if (dd < f2) f2 = dd;
      }
      cellD[y * S + x] = (f2 - f1) / sz; cellI[y * S + x] = id;
    }
  }
  // soft noise from 0 to 1; f = how many lumps to a hex
  function noise(x, y, f) {
    x = x * f * 64 + 7000; y = y * f * 64 + 7000;
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, r = (iy & M) * S, s = (iy + 1 & M) * S, c = ix & M, d = ix + 1 & M;
    var a = soft[r + c], b = soft[r + d], e = soft[s + c], g = soft[s + d];
    return a + (b - a) * fx + (e - a) * fy + (a - b - e + g) * fx * fy;
  }
  var cd = 0, ci = 0;
  function cells(x, y, f) {
    x = x * f * 32 + 7000; y = y * f * 32 + 7000;
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, r = (iy & M) * S, s = (iy + 1 & M) * S, c = ix & M, d = ix + 1 & M;
    var a = cellD[r + c], b = cellD[r + d], e = cellD[s + c], g = cellD[s + d];
    cd = a + (b - a) * fx + (e - a) * fy + (a - b - e + g) * fx * fy; ci = cellI[r + c];
  }
  function sm(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function mix(a, b, t) { return a + (b - a) * t; }

  // ------------------------------------------------------------ grounds
  // each sets the height and colour of one point: H, R, V, B
  var H = 0, R = 0, V = 0, B = 0, INK = 0;
  function set(h, r, g, b) { H = h; R = r; V = g; B = b; }
  function tint(r, g, b, t) { R += (r - R) * t; V += (g - V) * t; B += (b - B) * t; }
  function sand(x, y) {
    var big = noise(x, y, 0.35), mid = noise(x + 9, y, 1.7), fine = noise(x, y + 5, 14);
    // drifts, the marks of a rake dragged round, and feet
    var drift = Math.sin((x * 0.5 + y * 1.1 + noise(x, y, 0.8) * 2.2) * 26) * 0.5 + 0.5, raked = sm(0.46, 0.62, noise(x + 31, y + 4, 0.55));
    if (INK) { fine = 0.5; drift *= 0.45; mid = 0.5 + (mid - 0.5) * 0.4; big = 0.5 + (big - 0.5) * 0.4; } // broad, quiet shapes
    set(mid * 0.035 + fine * 0.006 + drift * raked * 0.007, 0.50 + big * 0.12, 0.365 + big * 0.10, 0.225 + big * 0.075);
    var k = 0.68 + mid * 0.32 + (fine - 0.5) * 0.25; R *= k; V *= k; B *= k;
    var damp = sm(0.52, 0.7, noise(x + 50, y + 20, 0.6)); tint(0.27, 0.185, 0.12, damp * 0.6);
    cells(x + 3, y, 3.2); // feet: shallow dents
    if (ci > 0.62) { var p = sm(0.35, 0.75, cd); H -= p * 0.014; }
    cells(x + y * 0.31, y - x * 0.23, 7.3); if (ci > 0.9 && cd > 0.45 && noise(x + 3, y + 60, 0.9) > 0.55) { H += (cd - 0.45) * 0.05; tint(0.38, 0.34, 0.3, 0.8); } // pebbles
  }
  function slabs(x, y, w, h) {
    var wx = x + (noise(x, y, 0.8) - 0.5) * 0.05, wy = y + (noise(x + 8, y, 0.8) - 0.5) * 0.05;
    var row = Math.floor(wy / h), u = wx / w + (row & 1) * 0.5 + hash(row, 3) * 0.3, col = Math.floor(u), fu = (u - col) * w, fv = wy - row * h;
    var e = Math.min(fu, w - fu, fv, h - fv), id = hash(col, row), worn = noise(x, y, 3.2), big = noise(x, y, 0.5);
    var top = sm(0.004, 0.028 + worn * 0.02, e), k = 0.72 + id * 0.3 + (worn - 0.5) * 0.45 + (noise(x, y, 13) - 0.5) * 0.22;
    set(top * (0.04 + id * 0.012) + worn * 0.012, 0.385 * k, 0.345 * k, 0.31 * k);
    tint(0.36, 0.27, 0.17, sm(0.45, 0.75, big) * 0.55); // sand blown over it
    tint(0.11, 0.085, 0.07, (1 - top) * 0.75);
    cells(x + worn * 0.12, y + big * 0.3, 1.1); if (cd < 0.022 && id > 0.55) { H -= 0.012; tint(0.1, 0.08, 0.07, 0.6); } // cracks
  }
  function stone(x, y) { slabs(x, y, 0.36, 0.25); }
  function cobble(x, y) {
    var wx = x + (noise(x, y, 1) - 0.5) * 0.12, wy = y + (noise(x + 4, y, 1) - 0.5) * 0.12, big = noise(x, y, 0.45);
    cells(wx, wy * 1.25, 6.2); var top = sm(0.05, 0.42, cd), k = 0.62 + ci * 0.34 + (noise(x, y, 7) - 0.5) * 0.2;
    set(top * 0.034 + noise(x, y, 1.2) * 0.02, 0.37 * k, 0.335 * k, 0.33 * k);
    tint(0.34, 0.27, 0.2, ci > 0.8 ? 0.45 : 0); tint(0.09, 0.075, 0.08, (1 - top) * 0.8); tint(0.16, 0.13, 0.12, sm(0.5, 0.72, big) * 0.45);
  }
  function boards(x, y, wid, len, r, g, b) {
    var row = Math.floor(y / wid), fy = y / wid - row, u = x / len + hash(row, 1) * 7, col = Math.floor(u), fx = u - col, id = hash(col, row + 40);
    var e = Math.min(fy * wid, (1 - fy) * wid, fx * len, (1 - fx) * len), top = sm(0.002, 0.013, e), g1 = noise(x * 0.18 + id * 9, y * 2.4, 5), k = 0.62 + id * 0.36 + (g1 - 0.5) * 0.7;
    set(top * 0.024 + g1 * 0.004 + id * 0.005, r * k, g * k, b * k); tint(0.05, 0.035, 0.03, (1 - top) * 0.85);
    var nx = Math.min(fx, 1 - fx) * len; if (Math.abs(nx - 0.035) < 0.008 && Math.abs(Math.abs(fy - 0.5) - 0.25) * wid < 0.008) set(H + 0.004, 0.09, 0.08, 0.08);
  }
  function plankG(x, y) { boards(x, y, 0.115, 1.35, 0.42, 0.28, 0.17); }
  function tileG(x, y) {
    var u = x / 0.25, v = y / 0.25, cx = Math.floor(u), cy = Math.floor(v), e = Math.min(u - cx, 1 - u + cx, v - cy, 1 - v + cy) * 0.25, top = sm(0.002, 0.011, e), dark = (cx + cy) & 1, k = 0.85 + hash(cx, cy) * 0.22 + (noise(x, y, 3) - 0.5) * 0.25;
    if (dark) set(0, 0.27 * k, 0.17 * k, 0.15 * k); else set(0, 0.44 * k, 0.37 * k, 0.29 * k);
    H = top * 0.012 + (hash(cx + 9, cy) > 0.93 ? -0.012 : 0); tint(0.09, 0.07, 0.06, (1 - top) * 0.8);
  }
  function bloodG(x, y) {
    tileG(x, y); var k = noise(x * 0.7, y, 1.1) + (noise(x, y, 4) - 0.5) * 0.18, t = sm(0.41, 0.45, k);
    if (t > 0) { tint(0.36, 0.03, 0.025, t * 0.93); H = mix(H, 0.004, t); if (k > 0.55 && k < 0.565 || k > 0.64 && k < 0.65) tint(0.75, 0.16, 0.12, 0.9); }
  }
  function straw(x, y) {
    boards(x, y, 0.15, 1.2, 0.33, 0.22, 0.14); var th = noise(x, y, 1.3), i, a, u, v;
    for (i = 0; i < 4; i++) { // stalks lying every way
      a = i * 0.83 + 0.3; u = x * Math.cos(a) + y * Math.sin(a) + i * 7; v = -x * Math.sin(a) + y * Math.cos(a);
      var c = Math.floor(v * 24), q = Math.floor(u * 3.2 + hash(c, i) * 5); if (hash(c, q + i * 50) < sm(0.38, 0.66, th) * 0.6) { var f = Math.abs((v * 24 - c) - 0.5); if (f < 0.33) { var k = 0.7 + hash(q, c) * 0.5; set(0.03 + i * 0.006 - f * 0.01, 0.5 * k, 0.385 * k, 0.215 * k); } }
    }
  }
  function mud(x, y) {
    var big = noise(x, y, 0.8), mid = noise(x + 5, y, 3), wet = sm(0.43, 0.38, big);
    set(big * 0.09 + mid * 0.03, 0.2 + mid * 0.1, 0.15 + mid * 0.075, 0.115 + mid * 0.055);
    if (wet > 0) { H = mix(H, 0.052, wet); tint(0.13, 0.135, 0.15, wet * 0.8); if (wet > 0.9 && noise(x, y * 2.5, 3) > 0.66) tint(0.36, 0.37, 0.4, 0.5); }
  }
  function ash(x, y) {
    var big = noise(x, y, 0.5), mid = noise(x + 9, y, 1.8); if (INK) mid = 0.5 + (mid - 0.5) * 0.5;
    set(mid * 0.05, 0.40 + big * 0.1, 0.375 + big * 0.09, 0.36 + big * 0.08); var k = 0.72 + mid * 0.3; R *= k; V *= k; B *= k;
    cells(x + y * 0.3, y, 1.3); if (cd < 0.016 && noise(x, y, 0.7) > 0.5) { H -= 0.014; tint(0.12, 0.1, 0.1, 0.8); }
    cells(x, y + x * 0.2, 7); if (ci > 0.88 && cd > 0.4) { H += (cd - 0.4) * 0.07; tint(0.3, 0.28, 0.29, 0.9); }
  }
  function slag(x, y) { // metal still running: bright where it moves, with a dark skin broken into plates
    cells(x + (noise(x, y, 1.1) - 0.5) * 0.3, y * 1.3 + (noise(x + 7, y, 1.1) - 0.5) * 0.3, 3.4); var skin = sm(0.1, 0.24, cd) * sm(0.25, 0.5, ci + noise(x, y, 0.9) * 0.4), k = 0.7 + noise(x, y, 5) * 0.5;
    set(-0.05 + skin * 0.02, mix(1.9, 0.2 * k, skin), mix(0.72, 0.09 * k, skin), mix(0.12, 0.07 * k, skin)); E = (1 - skin) * 0.55;
  }
  function water(x, y) {
    var a = noise(x, y, 0.9), w = Math.sin((y * 1.0 + (noise(x, y, 1.1) - 0.5) * 0.7 + x * 0.12) * 30), d = noise(x + 30, y + 8, 0.4);
    set(WET, 0.05 + d * 0.05, 0.14 + d * 0.09, 0.17 + d * 0.09); H += w * 0.004;
    var c = sm(0.86, 0.97, w) * sm(0.45, 0.62, noise(x * 0.6, y * 2, 1.6)); if (c > 0) tint(0.42, 0.62, 0.62, c * 0.75);
    if (a > 0.6) tint(0.03, 0.1, 0.14, 0.4);
  }
  function roofG(x, y) {
    var ry = y / 0.13, row = Math.floor(ry), f = ry - row, u = x / 0.12 + (row & 1) * 0.5, c = Math.floor(u), e = Math.abs(u - c - 0.5) * 2, lip = f > 0.62 + (1 - e * e) * 0.3, k = 0.6 + hash(c, row) * 0.4;
    set(lip ? 0.004 : 0.018 + f * 0.035 - e * e * 0.012, 0.36 * k, 0.165 * k, 0.125 * k); if (lip || e > 0.93) tint(0.06, 0.03, 0.03, 0.8);
  }
  // a long way down: banks of cloud, or fog
  function clouds(x, y, a, b) {
    var n = noise(x, y * 1.7, 0.45) + (noise(x + 3, y * 1.6, 1.5) - 0.5) * 0.35, t = sm(0.38, 0.62, n);
    set(DEEP + (INK ? 0 : n * 0.1), mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)); E = SELF;
  }
  function sky(x, y) { clouds(x, y, [0.12, 0.09, 0.16], [0.36, 0.235, 0.27]); }
  function mist(x, y) { clouds(x, y, [0.25, 0.245, 0.28], [0.5, 0.48, 0.49]); }
  var SELF = 1 / 8192; // marks a point that needs no light (a power of two, so it survives being stored)
  var WET = -0.1, DEEP = -0.42;
  var GROUND = { straw: straw, stone: stone, cobble: cobble, plank: plankG, tile: tileG, blood: bloodG, mud: mud, ash: ash, slag: slag, water: water, roof: roofG, void: sky, mist: mist };
  function isLow(t) { return t === "water" || t === "void" || t === "mist"; }
  // the ground of a zone, on this map
  function groundOf(job, z) {
    if (job.look === "pit") { if (z.t === "straw") return sand; if (z.t === "blood") return function (x, y) { sand(x, y); var k = noise(x, y, 1.3) + (noise(x, y, 5) - 0.5) * 0.2; tint(0.2, 0.035, 0.03, sm(0.4, 0.46, k) * 0.8); }; }
    if (z.t === "void" && job.bg === "mist") return mist;
    if (z.t === "void" && job.bg !== "sky") return function (x, y) { clouds(x, y, [0.035, 0.03, 0.05], [0.1, 0.075, 0.12]); };
    return GROUND[z.t] || stone;
  }

  // ------------------------------------------------------------ things
  // A thing is { x, y, r: how far it reaches, at(dx, dy): its height there, or -1 }. at() may set
  // the colour; solid things replace the ground, the rest are laid on it.
  function plank(dx, dy, len, wid, ang, z, seed) {
    var c = Math.cos(ang), s = Math.sin(ang), u = dx * c + dy * s, v = -dx * s + dy * c;
    if (Math.abs(u) > len / 2 - noise(v * 4, seed, 3) * 0.03 || Math.abs(v) > wid / 2) return -1;
    var g = noise(u * 0.35 + seed, v * 5, 5), k = 0.65 + g * 0.65 + hash(seed * 7, 2) * 0.15;
    set(0, 0.33 * k, 0.215 * k, 0.125 * k);
    return z + (1 - Math.pow(2 * v / wid, 4)) * 0.02;
  }
  function pick(list, dx, dy) { // the tallest of several parts, with its colour
    var best = -1, r = 0, g = 0, b = 0;
    for (var i = 0; i < list.length; i++) { var h = list[i](dx, dy); if (h > best) { best = h; r = R; g = V; b = B; } }
    if (best >= 0) set(best, r, g, b);
    return best;
  }
  function barricade(z, seed) {
    var parts = [], i;
    for (i = 0; i < 4; i++) (function (i) { parts.push(function (dx, dy) { return plank(dx + (hash(seed, i) - 0.5) * 0.06, dy + (i - 1.5) * 0.055, 0.66, 0.05, (hash(seed, i + 9) - 0.5) * 0.12, 0.13 + (i & 1) * 0.04, seed + i); }); })(i);
    // sharpened stakes leaning out, and iron
    for (i = 0; i < 6; i++) (function (i) {
      parts.push(function (dx, dy) {
        var u = dx + 0.29 - i * 0.115 + dy * (hash(seed, i + 20) - 0.5) * 0.5, v = dy + 0.02; if (Math.abs(v) > 0.17) return -1;
        var w = 0.021 * Math.min(1, (0.17 - Math.abs(v)) / 0.06); if (Math.abs(u) > w) return -1;
        var k = 0.7 + noise(u * 3, v, 6) * 0.6; set(0, 0.40 * k, 0.28 * k, 0.17 * k); if (Math.abs(v) > 0.13) tint(0.62, 0.5, 0.35, 0.6);
        return 0.21 + 0.02 * Math.sqrt(Math.max(0, 1 - u * u / (w * w)));
      });
    })(i);
    return { x: z.x, y: z.y + 0.33, r: 0.42, at: function (dx, dy) { return pick(parts, dx, dy); } };
  }
  function firepit(z) {
    return { x: z.x, y: z.y + 0.06, r: 0.42, solid: 1, at: function (dx, dy) {
      var d = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx) / Math.PI * 7 + 7, n = Math.floor(a), f = a - n;
      if (d > 0.40) return -1;
      if (d > 0.275) { // a ring of blocks
        var e = Math.min(f, 1 - f) * 0.15, q = Math.min(e, d - 0.275, 0.40 - d), k = 0.55 + hash(n, 4) * 0.35 + (noise(dx, dy, 5) - 0.5) * 0.5;
        set(0, 0.36 * k, 0.32 * k, 0.29 * k); tint(0.05, 0.04, 0.035, sm(0.34, 0.27, d) * 0.7); if (q < 0.008) tint(0.05, 0.04, 0.03, 0.8);
        return 0.035 + sm(0, 0.03, q) * 0.075 + hash(n, 8) * 0.012;
      }
      cells(dx + z.x, dy + z.y, 8.5); // coals in the bottom, brightest in the gaps
      var heat = sm(0.29, 0.05, d) * (0.55 + noise(dx + z.x, dy, 2.5) * 0.9), gap = 1 - sm(0.02, 0.3, cd);
      set(0, 0.07, 0.05, 0.045); glow(heat * (0.25 + gap * 1.5 + (ci > 0.6 ? 0.5 : 0)));
      return 0.004 + sm(0, 0.4, cd) * 0.03;
    } };
  }
  // light the point gives off itself
  var E = 0; function glow(v) { E = v; }

  function decal(x, y, r, fn) { return { x: x, y: y, r: r, on: fn }; }
  function blood(x, y, r, seed) {
    return decal(x, y, r * 1.5, function (dx, dy) {
      var a = Math.atan2(dy, dx), d = Math.sqrt(dx * dx + dy * dy) / r, k = d + (noise(Math.cos(a) * 0.6 + seed, Math.sin(a) * 0.6, 0.9) - 0.5) * 0.9 + (noise(dx + seed, dy + seed, 4) - 0.5) * 0.9;
      cells(dx + seed, dy, 11); var t = Math.max(sm(0.75, 0.55, k), ci > 0.8 ? sm(0.35, 0.6, cd) * sm(1.45, 0.9, d) : 0); if (t > 0) { tint(0.21, 0.045, 0.03, t * (0.6 + 0.3 * sm(0.3, 0.62, k))); H -= t * 0.004; }
    });
  }

  // ------------------------------------------------------------ places
  // what lies past the hexes. out(x, y) says how far outside the playing ground a point is.
  function box(x, y, w, h, r) {
    var qx = Math.abs(x - w / 2) - w / 2 + r, qy = Math.abs(y - h / 2) - h / 2 + r, ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    return Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - r;
  }
  var WALL = 0.5, ROBES = [[0.36, 0.13, 0.09], [0.31, 0.24, 0.14], [0.17, 0.21, 0.24], [0.25, 0.19, 0.25], [0.42, 0.33, 0.2], [0.2, 0.17, 0.15], [0.45, 0.4, 0.33]];
  // an arena: a wall round the sand, and the crowd above it. gates: where the wall opens
  function pit(job) {
    var w = job.w, h = job.h, gates = job.zones.filter(function (z) { return z.prop === "door"; });
    return function (x, y) {
      var d = box(x, y, w, h, 0.7) - 0.13;
      if (y > h / 2) d -= WALL * TILT * Math.min(1, Math.max(0, (y - h * 0.7) / (h * 0.25))); // the near wall stands back, so it hides no ground
      if (d < 0) { var foot = sm(-0.22, 0, d); if (foot > 0) { tint(0.2, 0.14, 0.09, foot * 0.55); H += foot * 0.03; } return; }
      for (var i = 0; i < gates.length; i++) { // a black mouth with an iron grate across it
        var g = gates[i], side = job.flat ? Math.abs(x - g.x) : Math.abs(y - g.y), out = job.flat ? (g.y > h / 2) === (y > h / 2) : (g.x > w / 2) === (x > w / 2);
        if (!out || side > 0.36 || d > 0.62) continue;
        if (side > 0.29) { var j = 0.75 + noise(x, y, 4) * 0.5; set(WALL + 0.1, 0.47 * j, 0.41 * j, 0.34 * j); return; }
        var v = job.flat ? x : y, bar = Math.abs(((v * 11) % 1 + 1) % 1 - 0.5);
        if (d < 0.06 && bar < 0.17 || d > 0.02 && d < 0.045) { set(0.2, 0.17, 0.155, 0.15); return; }
        slabs(x, y, 0.3, 0.2); tint(0.01, 0.008, 0.008, sm(0.05, 0.4, d) * 0.97); H = 0; return;
      }
      if (d < 0.26) { // the wall: worn coping, red hangings on its face
        slabs(x + 4, y + 4, 0.42, 0.26); R *= 1.18; V *= 1.12; B *= 1.02; H = WALL + H * 0.7;
        if (d < 0.05) {
          var hang = Math.abs(((x / 1.3) % 1 + 1) % 1 - 0.5) * 1.3;
          if (y < h / 2 && hang < 0.13) { if (hang > 0.105) set(H, 0.62, 0.43, 0.16); else set(H, 0.46, 0.075, 0.05); }
          else { R *= 0.8; V *= 0.78; B *= 0.78; }
        }
        return;
      }
      var tier = Math.floor((d - 0.26) / 0.34), f = (d - 0.26) / 0.34 - tier, base = WALL - 0.06 + tier * 0.17, k = 0.6 + noise(x, y, 4) * 0.5;
      set(base, 0.23 * k, 0.19 * k, 0.165 * k); if (f < 0.12) { R *= 1.3; V *= 1.25; B *= 1.2; }
      // someone on nearly every seat
      var cs = 0.17, ix = Math.floor(x / cs), iy = Math.floor(y / cs), top = -1, cr = 0, cg = 0, cb = 0;
      for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) {
        var p = ix + a, q = iy + b, id = hash(p, q); if (id > 0.8) continue;
        var px = (p + 0.25 + 0.5 * hash(p + 77, q)) * cs - x, py = (q + 0.25 + 0.5 * hash(p, q + 77)) * cs - y, s = 0.8 + 0.4 * hash(p + 5, q + 5);
        var bd = (px * px / 0.0056 + py * py / 0.003) / (s * s), hd = (px * px + py * py) / (0.00125 * s * s), z;
        if (hd < 1) { z = base + 0.17 + 0.045 * Math.sqrt(1 - hd); if (z > top) { top = z; var sk = hash(q, p); cr = mix(0.2, 0.5, sk); cg = mix(0.13, 0.35, sk); cb = mix(0.1, 0.25, sk); } }
        else if (bd < 1) { z = base + 0.13 * Math.sqrt(1 - bd * 0.7); if (z > top) { top = z; var rb = ROBES[Math.floor(id * 8.7)]; cr = rb[0]; cg = rb[1]; cb = rb[2]; } }
      }
      if (top > 0) set(top, cr * 0.8, cg * 0.8, cb * 0.8);
      var dark = 1 - 0.8 * sm(0.4, 2.2, d); R *= dark; V *= dark; B *= dark;
    };
  }

  // ------------------------------------------------------------ what's round a map
  // The light: what comes from everywhere, then the sun or the moon.
  var MOOD = { wall: [0.27, 0.25, 0.3, 1.02, 0.9, 0.74], roof: [0.26, 0.29, 0.42, 0.72, 0.78, 0.95], water: [0.27, 0.3, 0.38, 1.0, 0.95, 0.88], sky: [0.3, 0.25, 0.36, 1.25, 0.98, 0.74], mist: [0.34, 0.34, 0.4, 0.85, 0.83, 0.86] };
  // how far a point is outside a hex (below 0: inside)
  function hexOut(flat, dx, dy) { dx = Math.abs(dx); dy = Math.abs(dy); if (flat) { var t = dx; dx = dy; dy = t; } return Math.max(dx, dx * 0.5 + dy * 0.8660254) - 0.5; }
  function near6(job, z) { return job.zones.filter(function (o) { var d = (o.x - z.x) * (o.x - z.x) + (o.y - z.y) * (o.y - z.y); return d > 0.1 && d < 1.3; }); }
  // which way is out: 0 if the zone is well inside, else the unit way to the open side. ok(o): counts as ground
  function outward(job, z, ok) {
    var x = 0, y = 0, n = near6(job, z).filter(ok || function () { return true; });
    if (n.length > 5) return null;
    n.forEach(function (o) { x -= o.x - z.x; y -= o.y - z.y; });
    var l = Math.sqrt(x * x + y * y); return l < 0.3 ? null : [x / l, y / l];
  }
  function cardinal(o) { return o && (Math.abs(o[0]) > Math.abs(o[1]) * 0.9 ? [o[0] > 0 ? 1 : -1, 0] : [0, o[1] > 0 ? 1 : -1]); }
  // everything but an arena: walls, houses, open water or a drop past the last hexes
  function round(job) {
    var dry = job.zones.filter(function (z) { return !isLow(z.t); }), open = job.bg === "sky" || job.bg === "mist", wet = job.bg === "water", ship = dry.filter(function (z) { return z.t === "plank"; }).length > dry.length / 2, roofed = job.bg === "roof", Q = 16;
    // how far outside the hexes a point is, on a coarse grid
    var x0 = job.box[0] - 1, y0 = job.box[1] - 2, nw = Math.ceil((job.box[2] + 1 - x0) * Q) + 2, nh = Math.ceil((job.box[3] + 2 - y0) * Q) + 2, all = new Float32Array(nw * nh), land = new Float32Array(nw * nh);
    for (var j = 0; j < nh; j++) for (var i = 0; i < nw; i++) {
      var a = 9, b = 9; job.zones.forEach(function (z) { var d = hexOut(job.flat, z.x - x0 - i / Q, z.y - y0 - j / Q); if (d < a) a = d; if (!isLow(z.t) && d < b) b = d; });
      all[j * nw + i] = a; land[j * nw + i] = b;
    }
    close(all, nw, nh, 0.9 * Q, Q); if (job.bg === "sky") close(land, nw, nh, 0.5 * Q, Q); if (open) depth(land, nw, nh, Q);
    // but a hole in the middle of a map stays shut
    if (!open && !wet) holes(job).forEach(function (o) { for (var j = 0; j < nh; j++) for (var i = 0; i < nw; i++) { var d = -hexOut(job.flat, o.x - x0 - i / Q, o.y - y0 - j / Q); if (d > 0 && d > all[j * nw + i]) all[j * nw + i] = d; } });
    var outs = job.zones.map(function (z) { return wet && z.prop === "railing" ? outward(job, z, function (o) { return !isLow(o.t); }) : null; });
    function at(g, x, y) {
      x = (x - x0) * Q; y = (y - y0) * Q; x = x < 0 ? 0 : x > nw - 2 ? nw - 2 : x; y = y < 0 ? 0 : y > nh - 2 ? nh - 2 : y;
      var ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, o = iy * nw + ix; return (g[o] * (1 - fx) + g[o + 1] * fx) * (1 - fy) + (g[o + nw] * (1 - fx) + g[o + nw + 1] * fx) * fy;
    }
    var doors = job.zones.filter(function (z) { return z.prop === "door"; }).map(function (z) { return { z: z, out: cardinal(outward(job, z)) }; }).filter(function (d) { return d.out; });
    return function (x, y, own) {
      var z = job.zones[own], d = at(all, x, y), dk;
      if (open) { // the edge of a deck, or of broken ground
        var g = at(land, x, y) + (noise(x, y, 2.2) - 0.5) * (job.bg === "mist" ? 0.3 : 0.02);
        if (isLow(z.t) ? g > 0.0 : g > 0.05) { E = 0; if (job.bg === "sky") sky(x, y); else mist(x, y); dk = 1 - 0.55 * sm(0.4, 3, d); R *= dk; V *= dk; B *= dk; return; }
        if (isLow(z.t)) { E = 0; groundOf(job, job.zones[nearest(dry, job, x, y)])(x, y); }
        if (g > -0.045 && job.bg === "sky" && ship) { var k = 0.8 + noise(x, y, 4) * 0.4; set(0.11, 0.5 * k, 0.33 * k, 0.16 * k); }
        else if (g > -0.06) tint(0.12, 0.1, 0.1, sm(-0.06, 0.02, g) * 0.5);
        return;
      }
      var ot = outs[own]; if (ot && (job.flat ? (x - z.x) * ot[0] : (y - z.y) * ot[1]) > 0.29) { E = 0; water(x, y); return; }
      if (d < 0.02) return;
      // off the end of the map: a road or a deck runs on, and a bank is land all the way
      var dx = x - z.x, dy = y - z.y, side = (job.flat ? Math.abs(dy) : Math.abs(dx)) > 0.3 && (wet && z.t !== "plank" || (job.flat ? Math.abs(dx) : Math.abs(dy)) < (wet ? 0.6 : 0.4));
      dk = 1 - 0.72 * sm(0.3, 2.6, d);
      if (isLow(z.t) || wet && !(side && (job.flat ? dy : dx) * ((job.flat ? z.y - job.h / 2 : z.x - job.w / 2)) > 0) || roofed && side && z.t === "cobble" && z.prop !== "door") { // more of the same, going dark
        if (wet && !isLow(z.t)) { E = 0; water(x, y); }
        R *= dk; V *= dk; B *= dk; return;
      }
      if (wet) { R *= dk; V *= dk; B *= dk; return; }
      // a wall. One on the near side stands back, so it hides no ground
      var tall = roofed ? 0.72 : WALL, e = Math.min(d, at(all, x, y - tall * TILT * 0.5), at(all, x, y - tall * TILT)) - 0.1;
      if (e < 0) { tint(0.12, 0.09, 0.08, sm(-0.12, 0, e) * 0.6); return; }
      for (var i = 0; i < doors.length; i++) {
        var o = doors[i].out, p = doors[i].z, ax = x - p.x, ay = y - p.y;
        if (Math.abs(o[1]) > 0.8 && o[1] < 0) { // on the far wall: a door in its face
          if (Math.abs(ax) < 0.2 && ay < 0 && ay > -1 && e < 0.05) { var jamb = Math.abs(ax) > 0.155; k = 0.8 + noise(x * 5, 1, 3) * 0.4; if (jamb) set(tall, 0.5 * k, 0.42 * k, 0.33 * k); else set(tall, 0.4 * k, 0.2 * k, 0.1 * k); return; }
          continue;
        }
        var along = ax * o[0] + ay * o[1], off = Math.abs(-ax * o[1] + ay * o[0]); if (along < 0 || along > 1.5 || off > 0.27) continue;
        if (off > 0.2) { k = 0.8 + noise(x, y, 4) * 0.4; set(tall + 0.05, 0.42 * k, 0.33 * k, 0.24 * k); return; }
        k = 1 - sm(0, 0.45, e) * 0.97; R *= k; V *= k; B *= k; return;
      }
      if (roofed) {
        if (e < 0.05 && at(all, x, y + 0.25) < 0.02) { // the front of a house: plaster, beams, some windows lit
          var u = x / 0.62, c = Math.floor(u), f = Math.abs(u - c - 0.5) * 0.62, lit = hash(c, 5) > 0.45; k = 0.75 + hash(c, 2) * 0.3;
          set(tall - 0.06, 0.42 * k, 0.33 * k, 0.25 * k); if (f < 0.075) { set(tall - 0.06, lit ? 1.7 : 0.1, lit ? 1.05 : 0.11, lit ? 0.35 : 0.15); if (f > 0.055 || f < 0.007) set(tall - 0.06, 0.12, 0.08, 0.06); } else if (f > 0.27) set(tall - 0.06, 0.16, 0.1, 0.07);
          return;
        }
        roofG(x, y); H += tall + Math.min(e, 0.7) * 0.25; dk = 0.8 - 0.55 * sm(0.4, 2.4, e); R *= dk; V *= dk; B *= dk; return;
      }
      if (e < 0.2) { slabs(x + 4, y + 4, 0.42, 0.26); R *= 1.05; V *= 0.98; B *= 0.94; H = tall + H * 0.6; if (e < 0.05) { R *= 0.95; V *= 0.88; B *= 0.84; } return; }
      k = 0.1 * (1 - 0.6 * sm(0.2, 1.4, e)); set(tall - 0.05, k * 1.1, k * 0.85, k * 0.85); // the dark above the next room
    };
  }
  // fills the notches between hexes, so a wall runs straight along them: grown by r, then shrunk by it
  function close(g, w, h, r, Q) {
    var d = new Float32Array(g.length), i, x, y; for (i = 0; i < g.length; i++) d[i] = g[i] * Q > r ? 0 : 1e6;
    function low(i, j, c) { if (d[j] + c < d[i]) d[i] = d[j] + c; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; low(i, i - 1, 1); low(i, i - w, 1); low(i, i - w - 1, 1.414); low(i, i - w + 1, 1.414); }
    for (y = h - 2; y > 0; y--) for (x = w - 2; x > 0; x--) { i = y * w + x; low(i, i + 1, 1); low(i, i + w, 1); low(i, i + w + 1, 1.414); low(i, i + w - 1, 1.414); }
    for (i = 0; i < g.length; i++) if (g[i] > -0.05 && g[i] * Q <= r) g[i] = Math.min(g[i], (r - d[i]) / Q);
  }
  // makes g say how deep inside the edge a point is, not how deep inside its own hex
  function depth(g, w, h, Q) {
    var d = new Float32Array(g.length), i, x, y; for (i = 0; i < g.length; i++) d[i] = g[i] > 0.03 ? 0 : 1e6;
    function low(i, j, c) { if (d[j] + c < d[i]) d[i] = d[j] + c; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; low(i, i - 1, 1); low(i, i - w, 1); low(i, i - w - 1, 1.414); low(i, i - w + 1, 1.414); }
    for (y = h - 2; y > 0; y--) for (x = w - 2; x > 0; x--) { i = y * w + x; low(i, i + 1, 1); low(i, i + w, 1); low(i, i + w + 1, 1.414); low(i, i + w - 1, 1.414); }
    for (i = 0; i < g.length; i++) if (d[i] > 0) g[i] = 0.03 - d[i] / Q;
  }
  // hexes with nothing in them that have a zone on nearly every side
  function holes(job) {
    var out = [], hh = 2 / Math.sqrt(3), g = job.grid; if (!g) return out;
    for (var r = 0; r < g[1]; r++) for (var c = 0; c < g[0]; c++) { var u = c + 0.5 + ((r + (job.odd || 0)) % 2) * 0.5, v = hh * (0.5 + 0.75 * r), z = job.flat ? { x: v, y: u } : { x: u, y: v }; if (!job.zones.some(function (o) { return Math.abs(o.x - z.x) + Math.abs(o.y - z.y) < 0.1; }) && near6(job, z).length > 4) out.push(z); }
    return out;
  }
  function nearest(list, job, x, y) { var b = 1e9, n = 0; list.forEach(function (z) { var d = (z.x - x) * (z.x - x) + (z.y - y) * (z.y - y); if (d < b) { b = d; n = job.zones.indexOf(z); } }); return n; }

  // ------------------------------------------------------------ the things of each map
  function wood(k) { set(0, 0.42 * k, 0.27 * k, 0.15 * k); }
  function rock(k) { set(0, 0.42 * k, 0.385 * k, 0.35 * k); }
  // a block: w wide, d deep, h tall. skin(u, v, top) colours it, u and v from its middle
  function block(x, y, w, d, h, ang, skin) {
    var c = Math.cos(ang || 0), s = Math.sin(ang || 0);
    return { x: x, y: y, r: Math.sqrt(w * w + d * d) / 2 + 0.02, at: function (dx, dy) {
      var u = dx * c + dy * s, v = -dx * s + dy * c; if (Math.abs(u) > w / 2 || Math.abs(v) > d / 2) return -1;
      var add = skin(u, v, Math.min(w / 2 - Math.abs(u), d / 2 - Math.abs(v))); return h + (add || 0);
    } };
  }
  function crate(x, y, s, ang, seed) {
    return block(x, y, s, s, s * 0.95, ang, function (u, v, e) { var k = 0.75 + noise(u * 0.4 + seed, v * 3, 6) * 0.5; wood(k); if (e < s * 0.13) wood(k * 1.35); else if (Math.abs(Math.abs(u) - Math.abs(v)) < s * 0.07) wood(k * 1.25); else { R *= 0.7; V *= 0.7; B *= 0.7; return -0.012; } });
  }
  function barrel(x, y, r, h) {
    return { x: x, y: y, r: r + 0.01, at: function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy) / r; if (d > 1) return -1; var k = 0.75 + noise(dx * 3, dy * 0.4 + x, 6) * 0.5; wood(k); if (d > 0.82) { set(0, 0.25, 0.23, 0.23); return h; } return h - 0.02; } };
  }
  function sack(x, y, r, c) { return { x: x, y: y, r: r * 1.3, at: function (dx, dy) { var d = dx * dx / 1.5 + dy * dy; if (d > r * r) return -1; var k = 0.7 + noise(dx + x, dy, 5) * 0.6; set(0, c[0] * k, c[1] * k, c[2] * k); return Math.sqrt(r * r - d) * 1.15; } }; }
  function stones(x, y, r, n, seed, c) { // loose rocks
    var out = []; for (var i = 0; i < n; i++) { var a = hash(seed, i) * 6.3, q = Math.sqrt(hash(seed + 1, i)) * r, s = 0.035 + hash(seed, i + 40) * 0.06; out.push(boulder(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8, s, seed + i, c)); } return out;
  }
  function boulder(x, y, s, seed, c) {
    return { x: x, y: y, r: s * 1.25, at: function (dx, dy) {
      var a = Math.atan2(dy, dx), f = Math.floor(a / 6.2832 * 6 + hash(seed, 3)), d = Math.sqrt(dx * dx + dy * dy) / (s * (0.85 + 0.3 * hash(seed, f + 9))); if (d > 1) return -1;
      var k = 0.7 + hash(seed, f) * 0.45; c = c || [0.42, 0.385, 0.35]; set(0, c[0] * k, c[1] * k, c[2] * k); return s * (d < 0.55 ? 1.0 : 1.0 - (d - 0.55) * 1.5);
    } };
  }
  function stall(z, x, y, seed) { // a table of goods under a striped awning
    var c = [[0.55, 0.1, 0.07], [0.1, 0.3, 0.34], [0.6, 0.38, 0.08], [0.32, 0.12, 0.3]][seed % 4];
    return [block(x, y + 0.07, 0.44, 0.15, 0.1, 0, function (u, v) { wood(0.8 + noise(u, v * 4, 5) * 0.5); cells(u + x, v + y, 14); if (cd > 0.18) { set(0, 0.25 + ci * 0.5, 0.2 + hash(ci * 99, 1) * 0.35, 0.1 + hash(ci * 99, 2) * 0.2); return cd * 0.04; } }),
      block(x, y - 0.06, 0.52, 0.17, 0.33, 0, function (u, v) { var st = (Math.floor(u / 0.065 + 40)) & 1; if (st) set(0, c[0], c[1], c[2]); else set(0, 0.72, 0.64, 0.5); return -(v + 0.085) * 0.55 + (Math.abs((u / 0.065 % 1 + 1) % 1 - 0.5)) * -0.012; })];
  }
  function hut(x, y, w, d, h, r, g, b) { // a small house with a ridged roof
    return { x: x, y: y, r: Math.max(w, d) * 0.8, at: function (dx, dy) {
      if (Math.abs(dx) > w / 2 || Math.abs(dy) > d / 2) return -1; var u = Math.floor((dx + 9) / 0.055), q = ((dx + 9) / 0.055) % 1, k = 0.75 + hash(u, 3) * 0.4; 
      if (dy > d / 2 - 0.02) { set(0, 0.36 * k, 0.24 * k, 0.15 * k); if (Math.abs(dx) < w * 0.2) set(0, 0.05, 0.04, 0.04); return h; }
      set(0, r * k, g * k, b * k); if (q < 0.12) { R *= 0.3; V *= 0.3; B *= 0.3; } if (Math.abs(dy) < 0.018) set(0, 0.5, 0.35, 0.2); return h + (1 - Math.abs(dy) / (d / 2)) * 0.16;
    } };
  }
  function steps(x, y, w, d, n, h, way) { // stairs, climbing the way given
    var side = Math.abs(way[0]) > Math.abs(way[1]);
    return block(x, y, side ? d : w, side ? w : d, 0, 0, function (u, v) { var t = side ? u * (way[0] > 0 ? 1 : -1) : v * (way[1] > 0 ? 1 : -1), i = Math.min(n - 1, Math.floor((t / d + 0.5) * n)), f = (t / d + 0.5) * n - i; rock(0.75 + hash(i, x * 9) * 0.25 + (noise(u + x, v, 5) - 0.5) * 0.4); if (f < 0.16) rock(0.28); else if (f < 0.35) rock(1.25); return (i + 1) * h / n; });
  }
  function people(z, n, seed) { // a crowd round the edge of a hex
    var out = []; for (var i = 0; i < n; i++) (function (i) {
      var a = i / n * 6.283 + hash(seed, i) * 0.5, q = 0.36 + hash(seed, i + 30) * 0.08; if (Math.sin(a) < -0.55) return;
      var rb = ROBES[Math.floor(hash(seed, i + 60) * 6.99)], sk = 0.55 + hash(seed, i + 90) * 0.6;
      out.push({ x: z.x + Math.cos(a) * q, y: z.y + Math.sin(a) * q, r: 0.08, at: function (dx, dy) { var hd = (dx * dx + dy * dy) / 0.0011, bd = dx * dx / 0.0052 + dy * dy / 0.0026; if (hd < 1) { set(0, 0.48 * sk, 0.32 * sk, 0.22 * sk); return 0.19 + 0.04 * Math.sqrt(1 - hd); } if (bd > 1) return -1; set(0, rb[0] * 1.2, rb[1] * 1.2, rb[2] * 1.2); return 0.15 * Math.sqrt(1 - bd * 0.7); } });
    })(i); return out;
  }
  function pillar(z, x, y, r, h) {
    return [{ x: x, y: y, r: r * 1.5, at: function (dx, dy) {
      var d = Math.sqrt(dx * dx + dy * dy), a = Math.atan2(dy, dx), k = 0.85 + (noise(dx + x, dy + y, 4) - 0.5) * 0.6;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < r * 1.3 && d > r) { rock(k * 0.85); return 0.06; } if (d > r) return -1;
      rock(k * 1.12); var fl = Math.abs(((a / 6.2832 * 14 + 14) % 1) - 0.5); if (d > r * 0.86 && fl < 0.2) return -1; return h - 0.16 * noise(dx * 2 + x, dy * 2, 3) - (dx + dy) * 0.25;
    } }].concat(stones(x + 0.1, y + 0.2, 0.22, 5, Math.round(x * 31 + y * 7)));
  }
  function raised(job, z, h, roofy) { // the whole hex stands higher
    return { x: z.x, y: z.y, r: 0.6, solid: 1, at: function (dx, dy) { var e = -hexOut(job.flat, dx, dy) - 0.05; if (e < 0) return -1; if (roofy) { roofG(z.x + dx, z.y + dy); return h + H; } slabs(z.x + dx, z.y + dy, 0.33, 0.24); if (e < 0.04) { R *= 1.25; V *= 1.22; B *= 1.18; } return h + H * 0.5; } };
  }
  function run(x, y, way, len, th, h, skin) { return block(x, y, len, th, h, Math.atan2(way[0], -way[1]), skin); } // a length across `way`
  function rail(z, out) { // along the open side of a hex
    var c = [z.x + out[0] * 0.4, z.y + out[1] * 0.4], l = [];
    if (Math.abs(out[1]) > 0.5) out = [0, out[1] > 0 ? 1 : -1], c = [z.x, z.y + out[1] * 0.25]; else out = [out[0] > 0 ? 1 : -1, 0], c = [z.x + out[0] * 0.25, z.y];
    for (var i = -2; i <= 2; i++) l.push(block(c[0] - out[1] * i * 0.235, c[1] + out[0] * i * 0.235, 0.05, 0.05, 0.2, 0, function (u, v, e) { wood(e < 0.012 ? 0.6 : 1.1); }));
    l.push(run(c[0], c[1], out, 1, 0.026, 0.16, function (u) { wood(0.95 + noise(u, 3, 3) * 0.4); })); return l;
  }
  function spikes(z) {
    var out = []; [[0, -0.2], [-0.2, -0.14], [0.21, -0.12], [-0.31, 0.02], [-0.1, -0.02], [0.11, 0], [0.32, 0.03], [-0.21, 0.15], [0.01, 0.17], [0.22, 0.17], [-0.09, 0.32], [0.12, 0.32]].forEach(function (q, i) { out.push({ x: z.x + q[0], y: z.y + 0.07 + q[1], w: 0.09, tall: 0.24, face: function (u, v) { var w = 0.034 * (1 - v / (0.18 + hash(i, 2) * 0.05)); if (Math.abs(u) > w) return false; var k = u < 0 ? 1.35 : 0.75; if (v > 0.13 && hash(i, 3) > 0.45) set(0, 0.5 * k, 0.07 * k, 0.05 * k); else set(0, 0.5 * k, 0.48 * k, 0.5 * k); return true; } }); });
    out.unshift(decal(z.x, z.y + 0.05, 0.46, function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy); if (d < 0.43 - noise(dx, dy, 3) * 0.08) { tint(0.07, 0.05, 0.05, 0.7); H = 0.002; } })); return out;
  }
  function charred(z, seed) { return decal(z.x, z.y + 0.05, 0.52, function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy) + (noise(dx + z.x, dy + z.y, 2.5) - 0.5) * 0.35, t = sm(0.42, 0.25, d); tint(0.045, 0.035, 0.035, t * 0.85); cells(dx + z.x, dy + z.y, 9); if (t > 0.4 && cd < 0.12 && ci > 0.35) glow(0.8 * t); }); }

  // ---- things that stand up flat, like scenery on a stage: face(u, v) is true where there is
  // some of it, u across from its foot and v up, and sets its colour
  function flame(x, y, w, h, seed) {
    return { x: x, y: y, w: w, tall: h, lit: 1, face: function (u, v) {
      // three tongues, each drawn out to a point
      var best = 9; for (var k = 0; k < 3; k++) { var hk = h * [1, 0.62, 0.72][k], t = v / hk; if (t > 1) continue; var c = [0, -0.27, 0.25][k] * w + Math.sin(t * 4.5 + seed + k * 2) * 0.09 * w * t, wide = w * [0.42, 0.3, 0.32][k] * Math.pow(1 - t, 1.1) * (0.6 + 1.9 * Math.min(t, 0.25)) + 0.001; best = Math.min(best, Math.abs(u - c) / wide); }
      if (best > 1) return false; var up = v / h; if (best < 0.42 - up * 0.4) set(0, 2.2, 1.5, 0.45); else if (best < 0.74 - up * 0.35) set(0, 1.9, 0.62, 0.08); else set(0, 1.15, 0.17, 0.05); return true;
    } };
  }
  function lamp(x, y) {
    return { x: x, y: y, w: 0.16, tall: 0.5, lit: 0.5, face: function (u, v) {
      var a = Math.abs(u); if (v < 0.04) { set(0, 0.12, 0.11, 0.12); return a < 0.045; } if (v < 0.36) { set(0, 0.14, 0.13, 0.14); return a < 0.011; }
      if (v < 0.375 || v > 0.455 && v < 0.5 - a) { set(0, 0.12, 0.11, 0.12); return a < 0.055; } if (v > 0.455 || a > 0.045) return false; if (a > 0.036 || a < 0.004) set(0, 0.12, 0.1, 0.1); else set(0, 2.4, 1.8, 0.8); return true;
    } };
  }
  function tree(x, y, seed) {
    var segs = []; (function grow(x, y, a, l, w, d) { var X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; segs.push([x, y, X, Y, w]); if (d) { grow(X, Y, a + 0.35 + hash(seed, segs.length) * 0.4, l * 0.72, w * 0.62, d - 1); grow(X, Y, a - 0.3 - hash(seed + 1, segs.length) * 0.45, l * 0.75, w * 0.62, d - 1); } })(0, 0, 1.57 + (hash(seed, 77) - 0.5) * 0.3, 0.2, 0.03, 4);
    return { x: x, y: y, w: 0.72, tall: 0.62, face: function (u, v) {
      for (var i = 0; i < segs.length; i++) { var s = segs[i], ax = s[2] - s[0], ay = s[3] - s[1], t = ((u - s[0]) * ax + (v - s[1]) * ay) / (ax * ax + ay * ay); t = t < 0 ? 0 : t > 1 ? 1 : t; var qx = u - s[0] - ax * t, qy = v - s[1] - ay * t, w = s[4] * (1 - t * 0.35); if (qx * qx + qy * qy < w * w * 0.8) { var k = qx < 0 ? 1.3 : 0.7; set(0, 0.24 * k, 0.17 * k, 0.16 * k); return true; } }
      // the leaves are blades
      cells(u + seed, v, 15); if (v > 0.3 && ci > 0.72 && cd > 0.5) { set(0, 0.62, 0.6, 0.58); return true; } return false;
    } };
  }
  function carcass(x, y, seed) {
    return { x: x, y: y, w: 0.2, tall: 0.5, face: function (u, v) {
      if (v > 0.42) { set(0, 0.2, 0.19, 0.2); return Math.abs(u) < 0.007; } if (v < 0.1) return false; var t = (v - 0.1) / 0.32, w = 0.035 + 0.045 * Math.sin(Math.min(1, t * 1.15) * 3.14); if (Math.abs(u) > w) return false;
      var rib = Math.abs(((v * 38) % 1) - 0.5); if (Math.abs(u) < w * 0.45 && t > 0.2 && t < 0.75) { if (rib < 0.2) set(0, 0.72, 0.6, 0.5); else set(0, 0.22, 0.03, 0.03); } else { var k = u < 0 ? 1.15 : 0.8; set(0, 0.55 * k, 0.16 * k, 0.13 * k); if (noise(u + seed, v, 5) > 0.6) set(0, 0.68 * k, 0.5 * k, 0.4 * k); } return true;
    } };
  }
  function arch(x, y) { // a door that stands by itself, with light in it
    return { x: x, y: y, w: 0.5, tall: 0.62, lit: 0.4, face: function (u, v) { var a = Math.abs(u), top = v > 0.38 ? Math.sqrt(a * a + (v - 0.38) * (v - 0.38)) : a; if (top > 0.235) return false; if (top > 0.165) { rock(0.8 + hash(Math.floor(v * 14), u > 0 ? 1 : 2) * 0.4); return true; } var g = 1.0 - top * 2.4 + noise(u, v, 2.5) * 0.4; set(0, 1.5 * g, 1.05 * g, 0.42 * g); return true; } };
  }
  function hand(x, y) { // a dead god's fingers
    return { x: x, y: y, w: 0.76, tall: 0.7, face: function (u, v) { for (var i = 0; i < 4; i++) { var c = -0.25 + i * 0.165 + v * (i - 1.5) * 0.05, h = [0.5, 0.66, 0.62, 0.46][i], q = Math.abs(u - c), w = 0.07; if (v > h - w) { var e = v - h + w; if (q * q + e * e > w * w) continue; } else if (q > w) continue; var k = (u - c < -0.01 ? 1.15 : 0.72) + (noise(u, v, 4) - 0.5) * 0.3, j = Math.abs((v / h * 3) % 1 - 0.5); if (j > 0.46 && v < h * 0.9) k = 0.3; set(0, 0.5 * k, 0.45 * k, 0.42 * k); return true; } return false; } };
  }
  function finger(x, y) { // one of them, as wide as a tower
    return { x: x, y: y, w: 0.5, tall: 0.95, face: function (u, v) {
      u -= Math.sin(v * 2.2) * 0.07; var w = 0.17 - v * 0.03 + 0.014 * Math.sin(v * 15), top = 0.92 - w, e = v - top, a = Math.abs(u); if (e > 0 ? u * u + e * e > w * w : a > w) return false;
      var k = (u < -0.02 ? 1.15 : 0.85) * (0.85 + noise(u * 2 + x, v + y, 5) * 0.35), nail = u * u / 0.0062 + (v - 0.77) * (v - 0.77) / 0.011; rock(k);
      if (nail < 1) rock(k * 1.35); else if (nail < 1.3 || [0.25, 0.28, 0.53, 0.56].some(function (q) { return Math.abs(v - q - u * u * 1.5) < 0.006; })) rock(0.3); return true;
    } };
  }
  function shrine(x, y) {
    return { x: x, y: y, w: 0.6, tall: 0.6, lit: 0.25, face: function (u, v) {
      var a = Math.abs(u); if (v < 0.09) { rock(v > 0.045 ? 1.1 : 0.8); return a < (v > 0.045 ? 0.24 : 0.29); } if (v < 0.36) { if (a > 0.15 && a < 0.19) { set(0, 0.6, 0.1, 0.06); return true; } if (a < 0.055 && v < 0.24) { set(0, 0.75, 0.55, 0.2); return true; } if (a < 0.15) { set(0, 0.08, 0.05, 0.06); return true; } return false; }
      var t = (v - 0.36) / 0.2, w = 0.3 * (1 - t) + 0.04 + t * t * 0.05; if (t > 1 || a > w) return false; set(0, 0.5, 0.1, 0.07); if (((u * 22 + 40) % 1) < 0.18) set(0, 0.25, 0.04, 0.04); if (t < 0.1) set(0, 0.75, 0.52, 0.18); return true;
    } };
  }
  function tent(x, y, seed) {
    var c = [[0.55, 0.42, 0.27], [0.42, 0.2, 0.14], [0.3, 0.33, 0.3]][seed % 3];
    return { x: x, y: y, w: 0.6, tall: 0.42, face: function (u, v) { var a = Math.abs(u), w = 0.28 * (1 - v / 0.36) + 0.012; if (v > 0.36) { wood(0.6); return a < 0.008; } if (a > w) return false; if (a < w * 0.3 && v < 0.26) { set(0, 0.06, 0.04, 0.04); return true; } var k = u < 0 ? 1.12 : 0.7; if (noise(u * 0.5 + seed, v * 0.6, 6) > 0.62) k *= 0.7; set(0, c[0] * k, c[1] * k, c[2] * k); return true; } };
  }
  function banner(x, y, seed) { // a pole with a long cloth on it
    var c = ROBES[[0, 2, 4, 3][seed % 4]], c2 = [0.62, 0.43, 0.16];
    return { x: x, y: y, w: 0.24, tall: 0.62, face: function (u, v) {
      if (Math.abs(u + 0.085) < 0.012) { wood(0.8); return true; } if (v > 0.57 && v < 0.59 && u > -0.11 && u < 0.11) { wood(0.9); return true; }
      if (u < -0.07 || u > 0.1 || v > 0.57 || v < 0.17 + Math.abs(u - 0.015) * 0.7) return false;
      var e = Math.min(u + 0.07, 0.1 - u), k = 1.25 + Math.sin(u * 40 + v * 9 + seed) * 0.2, q = e < 0.016 || Math.abs(Math.hypot(u - 0.015, v - 0.42) - 0.035) < 0.011 ? c2 : c; set(0, q[0] * k, q[1] * k, q[2] * k); return true;
    } };
  }
  // a rough triangle of shade behind a standing thing, so it sits on the ground
  function shade(x, y, r) { return decal(x + r * 0.5, y + r * 0.35, r * 1.2, function (dx, dy) { var d = dx * dx / (r * r) + dy * dy / (r * r * 0.22); if (d < 1) { var k = 0.42 + 0.5 * sm(0.6, 1, d); R *= k; V *= k; B *= k; } }); }

  function burning(z) { return (z.feats || []).some(function (f) { return f.type === "hazard" && (f.ev === "fire" || /fire|burn/i.test(f.name)); }); }
  function things(job) {
    var out = []; function add(l) { out = out.concat(l); }
    function stand(c, r) { out.push(shade(c.x, c.y, r)); out.push(c); }
    job.zones.forEach(function (z, i) {
      var fs = z.feats || [], p = z.prop, n = z.name || "", x = z.x, y = z.y, seed = i + 1, fire = burning(z), pit = job.look === "pit";
      function f(t) { return fs.filter(function (q) { return q.type === t; })[0]; }
      if (pit && !isLow(z.t) && hash(i, 12) > 0.55) out.push(blood(x + hash(i, 1) * 0.5 - 0.25, y + hash(i, 2) * 0.5 - 0.2, 0.12 + hash(i, 3) * 0.13, i));
      if (isLow(z.t)) { if (p === "face") add(godFace(z)); return; }
      var fell = fs.some(function (q) { return q.ev === "collapse"; }), high = f("high"), cov = f("cover");
      var out0 = outward(job, z, function (o) { return !isLow(o.t); }), used = true;
      if (z.t === "roof" && high) add([raised(job, z, 0.2, true)]);
      else if (high && p === "stair" && (pit || job.own)) { add([raised(job, z, 0.13)]); p = ""; }
      else if (high && p !== "stair" && p !== "hand") add([raised(job, z, 0.1)]);
      if (fell) { add(stones(x, y + 0.1, 0.36, 6, seed)); for (var k = 0; k < 7; k++) (function (k) { var a = hash(seed, k) * 3.1, bx = (hash(seed, k + 9) - 0.5) * 0.6, by = (hash(seed, k + 19) - 0.5) * 0.5 + 0.08; out.push({ x: x + bx, y: y + by, r: 0.24, at: function (dx, dy) { return plank(dx, dy, 0.4, 0.055, a, 0.03 + k * 0.012, seed + k); } }); })(k); if (p === "booth") p = ""; }
      if (fire && !(pit || /pit/i.test(n) || job.own && !cov && !p)) { // something here has caught
        out.push(charred(z, seed));
        [[-0.3, 0.12], [0.02, 0.3], [0.31, 0.1], [-0.17, 0.33], [0.2, 0.3], [-0.34, -0.08]].forEach(function (q, k) { out.push(flame(x + q[0], y + q[1], 0.25 + hash(seed, k) * 0.09, 0.3 + hash(seed, k + 5) * 0.16, seed * 3 + k)); });
        if (p === "stall" || p === "rubbish") p = "";
      } else if (fire) out.push(firepit(z));
      if (f("hazard") && !fire && !fell) { var hz = f("hazard"); if (/spike/i.test(hz.name)) add(spikes(z)); else if (/oil/i.test(hz.name)) out.push(decal(x, y + 0.05, 0.48, function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy) + (noise(dx + x, dy + y, 2) - 0.5) * 0.25; if (d < 0.36) { set(0.002, 0.05, 0.04, 0.03); if (noise(dx + x, dy * 2, 3) > 0.62) set(0.002, 0.45, 0.33, 0.15); } })); }
      if (p === "railing") add(pit || !out0 ? [barricade(z, seed)] : rail(z, out0));
      else if (p === "stall") { if (/table|bar|block|floor/i.test(n)) add(tables(z, seed)); else if (/cart/i.test(n)) add([crate(x - 0.3, y + 0.2, 0.15, 0.2, seed), block(x + 0.2, y + 0.24, 0.4, 0.2, 0.14, 0.1, function (u, v, e) { wood(e < 0.02 ? 1.2 : 0.8 + noise(u, v * 4, 5) * 0.4); if (e > 0.03) { set(0, 0.5, 0.42, 0.3); return noise(u + x, v, 6) * 0.1; } }), barrel(x + 0.08, y + 0.36, 0.05, 0.08), barrel(x + 0.33, y + 0.36, 0.05, 0.08)]); else if (/bin|crate/i.test(n)) add([crate(x + 0.26, y + 0.2, 0.2, 0.15, seed), crate(x + 0.08, y + 0.32, 0.14, -0.3, seed + 1), barrel(x - 0.28, y + 0.22, 0.085, 0.2)]); else add(stall(z, x + 0.18, y + 0.26, seed)); }
      else if (p === "booth") add([hut(x + 0.24, y + 0.14, 0.38, 0.32, 0.26, 0.5, 0.13, 0.09)]);
      else if (p === "rubbish") { if (/cairn|stone|broken/i.test(n)) add(stones(x + 0.16, y + 0.24, 0.17, 8, seed)); else if (/rubble/i.test(n) || f("difficult") && pit) add(stones(x, y + 0.08, 0.4, 13, seed)); else if (/barrel/i.test(n)) add([barrel(x + 0.28, y + 0.12, 0.09, 0.2), barrel(x + 0.17, y + 0.28, 0.09, 0.2), barrel(x - 0.27, y + 0.24, 0.09, 0.2)]); else add([crate(x + 0.29, y + 0.12, 0.19, 0.2, seed), crate(x + 0.13, y + 0.29, 0.15, -0.4, seed + 3), sack(x - 0.2, y + 0.3, 0.07, [0.45, 0.36, 0.24]), sack(x - 0.32, y + 0.2, 0.075, [0.28, 0.3, 0.22]), sack(x + 0.32, y + 0.3, 0.06, [0.45, 0.36, 0.24])]); }
      else if (p === "stair") { add([steps(x, y - 0.27, 0.5, 0.3, 5, 0.24, [0, -1])]); }
      else if (p === "lamp") stand(lamp(x + 0.33, y + 0.17), 0.07);
      else if (p === "crowd") add(people(z, 11, seed));
      else if (p === "hooks") { out.push({ x: x, y: y + 0.02, w: 0.96, tall: 0.55, face: function (u, v) { var a = Math.abs(u); if (v > 0.47 && v < 0.5 && a < 0.47 || a > 0.44 && a < 0.465 && v < 0.52) { set(0, 0.25, 0.23, 0.24); return true; } return false; } }); [-0.33, 0.33].forEach(function (q, k) { stand(carcass(x + q, y + 0.04 + k * 0.1, seed + k), 0.09); }); }
      else if (p === "tree") { stand(tree(x - 0.24, y + 0.16, seed), 0.14); stand(tree(x + 0.25, y + 0.27, seed + 5), 0.14); }
      else if (p === "tent") { stand(tent(x + 0.21, y + 0.27, seed), 0.24); stand(tent(x - 0.29, y + 0.12, seed + 1), 0.22); }
      else if (p === "shrine") stand(shrine(x + 0.2, y + 0.28), 0.24);
      else if (p === "hand" && /finger/i.test(n)) stand(finger(x + 0.05, y - 0.02), 0.24);
      else if (p === "hand") stand(hand(x + 0.06, y + 0.05), 0.3);
      else if (p === "face") add(pillar(z, x + 0.24, y + 0.2, 0.12, 0.5));
      else if (p === "edge") { if (out0) { var e0 = Math.abs(out0[0]) > Math.abs(out0[1]) ? [out0[0] > 0 ? 1 : -1, 0] : [0, out0[1] > 0 ? 1 : -1]; for (var q = -1; q < 2; q++) add([barrel(x + e0[0] * 0.38 - e0[1] * q * 0.3, y + e0[1] * 0.38 + e0[0] * q * 0.26, 0.035, 0.15)]); } }
      else if (p === "door") { if (alone(job, z)) stand(arch(x + 0.24, y + 0.14), 0.2); }
      else if (p === "smoke") { if (z.t === "plank") out.push({ x: x + 0.28, y: y + 0.16, r: 0.15, at: function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy); if (d > 0.13) return -1; if (d < 0.085) { set(0, 0.03, 0.025, 0.03); return 0.3; } var k = 0.8 + noise(dx, dy, 5) * 0.4; set(0, 0.5 * k, 0.34 * k, 0.13 * k); return 0.42; } }); else if (z.t === "straw" && !pit) add([barrel(x + 0.3, y + 0.2, 0.05, 0.16), sack(x + 0.16, y + 0.31, 0.09, [0.45, 0.1, 0.12]), sack(x - 0.28, y + 0.24, 0.1, [0.3, 0.1, 0.3])]); }
      else used = false;
      if (used || fire) return;
      // cover and rough ground with no drawing of its own
      if (cov) {
        if (/fountain/i.test(n)) add(fountain(x + 0.17, y + 0.2, 0.25));
        else if (/banner/i.test(n)) [[-0.3, 0.16], [0.02, 0.27], [0.32, 0.18]].forEach(function (q, k) { stand(banner(x + q[0], y + q[1], seed + k), 0.09); });
        else if (/hand|palm|wrist|knuckle/i.test(n)) add([boulder(x + 0.22, y + 0.2, 0.19, seed, [0.5, 0.45, 0.42]), boulder(x - 0.28, y + 0.2, 0.13, seed + 4, [0.5, 0.45, 0.42])]);
        else if (/wall/i.test(n)) add([block(x + 0.02, y + 0.27, 0.8, 0.1, 0.22, 0, function (u, v) { slabs(u + x, v * 0.5 + y, 0.16, 0.2); H = 0; return -0.1 * noise(u + x, 1, 2.4); })]);
        else if (cov.grade === "heavy" || /rack|counter|bench/i.test(n)) add([block(x, y + 0.29, 0.62, 0.13, 0.27, 0, function (u, v, e) { wood(e < 0.02 ? 1.2 : 0.7); if (e > 0.02) { cells(u + x, v + y, 12); set(0, 0.12 + ci * 0.25, 0.14 + ci * 0.1, 0.1); return cd * 0.05; } }), crate(x - 0.35, y + 0.1, 0.14, 0.2, seed)]);
        else if (z.t === "plank") add([block(x - 0.3, y + 0.16, 0.16, 0.26, 0.14, 0, function (u, v, e) { set(0, 0.5, 0.09, 0.08); if (e < 0.02) wood(1); }), block(x + 0.3, y + 0.16, 0.16, 0.26, 0.14, 0, function (u, v, e) { set(0, 0.5, 0.09, 0.08); if (e < 0.02) wood(1); })]);
        else add([crate(x + 0.26, y + 0.2, 0.19, 0.12, seed), crate(x + 0.1, y + 0.31, 0.14, -0.35, seed + 2)]);
      }
      else if (/fountain/i.test(n)) add(fountain(x + 0.22, y + 0.2, 0.2));
      else if (f("difficult") && !fell && !/maze/i.test(f("difficult").name) && z.t !== "blood" && z.t !== "mud") add(stones(x, y + 0.08, 0.4, 11, seed));
    });
    (job.walls || []).forEach(function (w) { // walls a player put between two hexes
      var a = job.zones[w[0]], b = job.zones[w[1]]; if (!a || !b) return;
      out.push(run((a.x + b.x) / 2, (a.y + b.y) / 2, [b.x - a.x, b.y - a.y], 0.64, 0.09, 0.24, function (u, v, e) { rock(e < 0.012 ? 0.5 : 0.95 + (hash(Math.floor(u / 0.16), 3) - 0.5) * 0.5); }));
    });
    return out;
  }
  function tables(z, seed) {
    var l = [], c = [0.1, 0.27, 0.17];
    [[0.27, 0.2], [-0.29, 0.22]].forEach(function (q, k) { l.push({ x: z.x + q[0], y: z.y + q[1], r: 0.16, at: function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy * 1.3); if (d > 0.13) return -1; if (d > 0.11) { wood(1.2); return 0.13; } if (/block/i.test(z.name)) { wood(0.9); if (noise(dx + 2, dy, 4) > 0.5) tint(0.4, 0.04, 0.03, 0.8); } else set(0, c[0], c[1], c[2]); cells(dx, dy + k, 16); if (ci > 0.75 && cd > 0.3) { set(0, 0.8, 0.72, 0.5); return 0.14; } return 0.125; } }); });
    return l;
  }
  function fountain(x, y, r) {
    return [{ x: x, y: y, r: r * 1.05, solid: 1, at: function (dx, dy) { var d = Math.sqrt(dx * dx + dy * dy) / r; if (d > 1) return -1; if (d > 0.8) { rock(0.95 + hash(Math.floor(Math.atan2(dy, dx) * 3), 2) * 0.3); return 0.13; } if (d < 0.2) { rock(1.15); return 0.34 - d * 0.3; } var w = Math.sin(d * 34); set(0, 0.08, 0.3, 0.36); if (w > 0.75) set(0, 0.5, 0.72, 0.72); return 0.07; } }];
  }
  function godFace(z) { // a great stone face, looking up out of the dark
    return [{ x: z.x, y: z.y + 0.05, r: 0.5, base: 0, solid: 1, at: function (dx, dy) {
      var d = dx * dx / 0.13 + dy * dy / 0.2; if (d > 1) return -1; var h = Math.sqrt(1 - d) * 0.2, k = 0.62 + (noise(dx + z.x, dy, 4) - 0.5) * 0.3, ex = Math.abs(dx) - 0.14, eye = ex * ex / 0.006 + (dy + 0.07) * (dy + 0.07) / 0.0012, nose = Math.abs(dx) < 0.035 + (dy + 0.06) * 0.12 && dy > -0.08 && dy < 0.12, mouth = dx * dx / 0.016 + (dy - 0.21) * (dy - 0.21) / 0.0009;
      rock(k); if (nose) h += 0.05; if (eye < 1) { h -= 0.05; rock(0.2); } else if (eye < 1.7) h += 0.02; if (mouth < 1) { h -= 0.05; rock(0.2); } return h * 0.6;
    } }];
  }
  // a door with no wall to be in
  function alone(job, z) { return !outward(job, z) || (job.bg === "mist" || job.bg === "sky") && z.t !== "plank"; }
  function lights(job) {
    var out = [];
    job.zones.forEach(function (z) {
      if (burning(z)) out.push({ x: z.x, y: z.y + 0.06, z: 0.3, r: 1, g: 0.47, b: 0.14, s: 1.05 });
      if (z.t === "slag") out.push({ x: z.x, y: z.y, z: 0.25, r: 1, g: 0.45, b: 0.12, s: 0.7 });
      if (z.prop === "lamp") out.push({ x: z.x + 0.33, y: z.y + 0.2, z: 0.42, r: 1, g: 0.68, b: 0.3, s: 0.8 });
      if (z.prop === "door" && alone(job, z)) out.push({ x: z.x + 0.24, y: z.y + 0.2, z: 0.3, r: 1, g: 0.72, b: 0.32, s: 0.6 });
    });
    return out;
  }
  // stands a thing up on the finished picture
  function card(c, px, lit, zb, kb, fb, w, h, P, bx) {
    var x0 = Math.max(0, Math.floor((c.x - c.w / 2 - bx[0]) * P)), x1 = Math.min(w, Math.ceil((c.x + c.w / 2 - bx[0]) * P)), foot = Math.round((c.y - bx[1]) * P), y0 = Math.max(0, foot - Math.ceil(c.tall * P)), y1 = Math.min(h, foot);
    if (y0 >= y1 || x0 >= x1) return;
    var o = (Math.min(h - 1, foot + 2) * w + Math.min(w - 1, Math.max(0, Math.round((c.x - bx[0]) * P)))) * 3, lr = Math.max(0.55, Math.min(1.6, lit[o])), lg = Math.max(0.55, Math.min(1.5, lit[o + 1])), lb = Math.max(0.55, Math.min(1.4, lit[o + 2]));
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
      if (!c.face((x + 0.5) / P + bx[0] - c.x, (foot - y - 0.5) / P)) continue;
      var i = y * w + x, j = i * 4, own = Math.max(R, V) > 1; // bright paint is its own light
      px[j] = 255 * tone(own ? R : R * lr); px[j + 1] = 255 * tone(own ? V : V * lg); px[j + 2] = 255 * tone(own ? B : B * lb);
      if (zb) { zb[i] = 2 + c.y * 0.3 + (own ? 0 : (R + V + B) * 0.05); kb[i] = own ? 2 : 1; fb[i] = 0; }
    }
  }

  // ------------------------------------------------------------ painting
  function blur(a, w, h, r) { // a box blur both ways, twice
    var t = new Float32Array(a.length), n = 2 * r + 1, x, y, s, i;
    for (var k = 0; k < 2; k++) {
      for (y = 0; y < h; y++) { s = 0; for (i = -r; i <= r; i++) s += a[y * w + Math.min(w - 1, Math.max(0, i))]; for (x = 0; x < w; x++) { t[y * w + x] = s / n; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
      for (x = 0; x < w; x++) { s = 0; for (i = -r; i <= r; i++) s += t[Math.min(h - 1, Math.max(0, i)) * w + x]; for (y = 0; y < h; y++) { a[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    }
    return a;
  }
  // everything about a job that its bands share
  function plan(job) {
    tiles(); INK = job.ink ? 1 : 0;
    // which zones a point could be in: the nearest centres, for each small square
    var bx = job.box, CW = 12, lo = [Math.floor(bx[0]) - 2, Math.floor(bx[1]) - 2], cw = (Math.ceil(bx[2]) + 2 - lo[0]) * CW, ch = (Math.ceil(bx[3]) + 2 - lo[1]) * CW, near = [];
    for (var y = 0; y < ch; y++) for (var x = 0; x < cw; x++) {
      var ux = lo[0] + (x + 0.5) / CW, uy = lo[1] + (y + 0.5) / CW, ds = job.zones.map(function (z, i) { return [far(job, z, ux, uy), i]; }).sort(function (a, b) { return a[0] - b[0]; });
      near.push(ds.filter(function (d) { return d[0] < ds[0][0] + 0.75; }).slice(0, 5).map(function (d) { return d[1]; }));
    }
    var th = things(job);
    return { near: near, cw: cw, ch: ch, lo: lo, CW: CW, ground: job.zones.map(function (z) { return groundOf(job, z); }), past: job.look === "pit" ? pit(job) : job.bare ? function () {} : round(job), things: th.filter(function (t) { return !t.face; }), cards: th.filter(function (t) { return t.face; }).sort(function (a, b) { return a.y - b.y; }), lights: lights(job), mood: MOOD[job.bg] || MOOD.wall };
  }
  // how far a point is from a zone. A gate's paving runs on out to its wall
  function far(job, z, x, y) {
    var dx = z.x - x, dy = z.y - y;
    if (z.prop === "door") { if (job.flat ? (dy > 0) === (z.y < job.h / 2) : false) dy *= 0.2; else if (!job.flat && (dx > 0) === (z.x < job.w / 2)) dx *= 0.2; }
    return Math.sqrt(dx * dx + dy * dy);
  }
  // paints job.box a band at a time, so a big map never needs much memory; done(px, w, h, y) gets each
  function paint(job, done) {
    var p = plan(job), P = job.ppu, bx = job.box, rows = Math.round((bx[3] - bx[1]) * P), w = Math.round((bx[2] - bx[0]) * P), step = Math.ceil(2.4 * P);
    for (var y = 0; y < rows; y += step) { var h = Math.min(step, rows - y); done(band(job, p, w, y, h), w, h, y); }
  }
  function band(job, p, w, top, rows) {
    // what stands above the band throws shadows into it, and what stands below leans up into it
    var P = job.ppu, lead = Math.ceil(0.9 * P), dn = Math.ceil(0.85 * P), bx = [job.box[0], job.box[1] + (top - lead) / P], h = lead + rows + dn, n = w * h, x, y, i;
    var hgt = new Float32Array(n), col = new Float32Array(n * 3), em = new Float32Array(n), cw = p.cw, ch = p.ch, lo = p.lo, CW = p.CW;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var X = bx[0] + (x + 0.5) / P, Y = bx[1] + (y + 0.5) / P, wx = X + (noise(X, Y, 1.4) - 0.5) * 0.3, wy = Y + (noise(X + 20, Y, 1.4) - 0.5) * 0.3;
      i = y * w + x;
      var cx = Math.floor((wx - lo[0]) * CW), cy = Math.floor((wy - lo[1]) * CW);
      cx = cx < 0 ? 0 : cx >= cw ? cw - 1 : cx; cy = cy < 0 ? 0 : cy >= ch ? ch - 1 : cy;
      E = 0; var nr = p.near[cy * cw + cx], a = -1, b = -1, da = 1e9, db = 1e9, c, d;
      for (c = 0; c < nr.length; c++) { d = far(job, job.zones[nr[c]], wx, wy); if (d < da) { if (a >= 0 && p.ground[a] !== p.ground[nr[c]]) { b = a; db = da; } a = nr[c]; da = d; } else if (d < db && p.ground[nr[c]] !== p.ground[a]) { b = nr[c]; db = d; } }
      p.ground[a](X, Y);
      if (b >= 0 && (isLow(job.zones[a].t) !== isLow(job.zones[b].t))) b = -1; // a bank or a cliff is a clean edge
      if (b >= 0 && db - da < (p.ground[a] === sand || p.ground[b] === sand ? 0.4 : 0.1)) { // two grounds meet: the lower of them drifts over the other
        var h0 = H, r0 = R, g0 = V, b0 = B, soft0 = p.ground[a] === sand; p.ground[b](X, Y);
        var k = 0.5 - (db - da) / 0.4 * 0.5, hi = soft0 ? h0 : H, lw = soft0 ? H : h0, over = soft0 ? 1 - k : k, sf = soft0 || p.ground[b] === sand; // over: how much of the soft one
        var t = soft0 !== (p.ground[b] === sand) ? sm(-0.012, 0.012, hi + (over - 0.62) * 0.11 - lw) : sm(0.42, 0.5, 0.5 - (db - da) * 1.0 + (noise(X, Y, 5) - 0.5) * 0.06) * 0.5;
        if (soft0 && sf && p.ground[b] !== sand) t = 1 - t;
        H = mix(h0, H, t); R = mix(r0, R, t); V = mix(g0, V, t); B = mix(b0, B, t);
      }
      p.past(X, Y, a);
      em[i] = E; hgt[i] = H; col[3 * i] = R; col[3 * i + 1] = V; col[3 * i + 2] = B;
    }
    p.things.forEach(function (t) {
      var x0 = Math.max(0, Math.floor((t.x - t.r - bx[0]) * P)), x1 = Math.min(w, Math.ceil((t.x + t.r - bx[0]) * P)), y0 = Math.max(0, Math.floor((t.y - t.r - bx[1]) * P)), y1 = Math.min(h, Math.ceil((t.y + t.r - bx[1]) * P));
      for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
        var i = y * w + x, dx = bx[0] + (x + 0.5) / P - t.x, dy = bx[1] + (y + 0.5) / P - t.y; E = 0;
        if (t.on) { set(hgt[i], col[3 * i], col[3 * i + 1], col[3 * i + 2]); t.on(dx, dy); }
        else { var z = t.at(dx, dy); if (z < 0) continue; H = t.solid ? z : Math.max(hgt[i], z + (t.base || 0)); em[i] = E; }
        hgt[i] = H; col[3 * i] = R; col[3 * i + 1] = V; col[3 * i + 2] = B;
      }
    });
    // the shadow each point stands in: the sun comes low from the upper left
    var sx = 0.55, slope = 1.05 / P, shade = new Float32Array(n), sh = new Float32Array(hgt);
    for (y = 1; y < h; y++) for (x = 1; x < w; x++) {
      i = y * w + x; var up = (sh[i - w] * (1 - sx) + sh[i - w - 1] * sx) - slope;
      if (up > sh[i]) { shade[i] = Math.min(1, (up - hgt[i]) * 28); sh[i] = up; }
    }
    // corners and hollows: how far a point lies under what's round it, at a quarter size
    var qw = Math.ceil(w / 4), qh = Math.ceil(h / 4), low = new Float32Array(qw * qh);
    for (y = 0; y < qh; y++) for (x = 0; x < qw; x++) low[y * qw + x] = hgt[Math.min(h - 1, y * 4) * w + Math.min(w - 1, x * 4)];
    blur(low, qw, qh, Math.max(1, Math.round(P * 0.05 / 4)));
    var L = p.lights, lit = new Float32Array(n * 3), key = new Float32Array(n);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var nx = (hgt[y * w + Math.max(0, x - 1)] - hgt[y * w + Math.min(w - 1, x + 1)]) * P * 0.5, ny = (hgt[Math.max(0, y - 1) * w + x] - hgt[Math.min(h - 1, y + 1) * w + x]) * P * 0.5;
      nx = nx > 2 ? 2 : nx < -2 ? -2 : nx; ny = ny > 2 ? 2 : ny < -2 ? -2 : ny;
      var len = 1 / Math.sqrt(1 + nx * nx + ny * ny), sun = Math.max(0, (-0.42 * nx - 0.52 * ny + 0.74) * len) * (1 - shade[i] * 0.86);
      var qx = Math.min(qw - 1.001, x / 4), qy = Math.min(qh - 1.001, y / 4), jx = qx | 0, jy = qy | 0, u = qx - jx, v = qy - jy, o = jy * qw + jx;
      var ar = low[o] * (1 - u) * (1 - v) + low[o + 1 < low.length ? o + 1 : o] * u * (1 - v) + (low[o + qw] || 0) * (1 - u) * v + (low[o + qw + 1] || 0) * u * v;
      var ao = 1 / (1 + Math.max(0, ar - hgt[i]) * 9);
      var m0 = p.mood, r = m0[0] * ao + sun * m0[3], g = m0[1] * ao + sun * m0[4], b = m0[2] * ao + sun * m0[5];
      if (em[i] === SELF) { lit[3 * i] = lit[3 * i + 1] = lit[3 * i + 2] = key[i] = 1; em[i] = 0; continue; } // sky lights itself
      for (var l = 0; l < L.length; l++) {
        var q = L[l], lx = q.x - bx[0] - x / P, ly = q.y - bx[1] - y / P, lz = q.z - hgt[i] * 0.5, d2 = lx * lx + ly * ly + lz * lz; if (d2 > 5) continue;
        var il = 1 / Math.sqrt(d2), f = Math.max(0, (nx * lx + ny * ly + lz) * il * len * 0.8 + 0.2) * q.s * Math.max(0, 1 - d2 / 5) / (0.22 + d2 * 1.6);
        r += f * q.r; g += f * q.g; b += f * q.b;
      }
      key[i] = sun; lit[3 * i] = r; lit[3 * i + 1] = g; lit[3 * i + 2] = b;
    }
    // tilt it: from the near edge back, each point is drawn as far up as it's tall, and
    // what that covers is its near side
    var px = new Uint8ClampedArray(n * 4), zb = job.ink ? new Float32Array(n) : null, kb = job.ink ? new Float32Array(n) : null, fb = job.ink ? new Uint8Array(n) : null;
    for (x = 0; x < w; x++) {
      var reach = h;
      for (y = h - 1; y >= 0; y--) {
        i = y * w + x; var s = Math.max(0, Math.round(y - hgt[i] * TILT * P)); if (s >= reach) continue;
        var tall = reach - s, face = tall > 3 && y < h - 1 && hgt[i] - hgt[i + w] > 0.02;
        for (var t = s; t < reach; t++) {
          var j = (t * w + x) * 4, cr = col[3 * i], cg = col[3 * i + 1], cb = col[3 * i + 2], lr = lit[3 * i], lg = lit[3 * i + 1], lb = lit[3 * i + 2], e = em[i];
          if (face && t > s + 1) {
            var dn = (t - s) / tall, FX = bx[0] + x / P, stain = 0.6 + noise(FX, (t - s) / P * 1.4 + y / P, 3) * 0.75, sd = (0.62 - dn * 0.34) * stain;
            // the light on a near side: the sky, and any fire in front of it
            lr = 0.62 * sd; lg = 0.6 * sd; lb = 0.66 * sd; e = 0;
            for (l = 0; l < L.length; l++) { q = L[l]; lx = q.x - FX; ly = q.y - bx[1] - y / P; if (ly < 0) continue; d2 = lx * lx + ly * ly + 0.05; if (d2 > 5) continue; f = ly / Math.sqrt(d2) * q.s * (1 - d2 / 5) / (0.22 + d2 * 1.6) * stain; lr += f * q.r; lg += f * q.g; lb += f * q.b; }
          }
          if (job.ink) { zb[t * w + x] = hgt[i]; kb[t * w + x] = (lr + lg + lb) / 3; fb[t * w + x] = face && t > s + 1 ? 1 : 0; }
          cr *= lr; cg *= lg; cb *= lb;
          if (e) { cr += e * 1.5; cg += e * e * 0.55 + e * 0.18; cb += e * e * 0.1; }
          // a curve that lifts the middle and keeps fire from burning out
          px[j] = 255 * tone(cr); px[j + 1] = 255 * tone(cg); px[j + 2] = 255 * tone(cb); px[j + 3] = 255;
        }
        reach = s;
      }
      for (t = reach - 1; t >= 0; t--) { j = (t * w + x) * 4; px[j + 3] = 255; }
    }
    p.cards.forEach(function (c) { card(c, px, lit, zb, kb, fb, w, h, P, bx); });
    if (job.ink) inked(px, w, h, P, zb, kb, fb, bx);
    return px.subarray(lead * w * 4, (lead + rows) * w * 4);
  }
  function tone(v) { v = v < 0 ? 0 : v; v = v * (1 + v * 0.35) / (1 + v * 0.95); return Math.pow(v, 0.80); }

  // the comic's look: flat steps of colour, black where one thing stands before another,
  // and strokes of the pen in the shadows
  function inked(px, w, h, P, zb, kb, fb, bx) {
    var src = new Uint8ClampedArray(px), line = Math.max(1, Math.round(P * 0.009)), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var i = y * w + x, j = i * 4, X = bx[0] + x / P, Y = bx[1] + y / P;
      var r = src[j], g = src[j + 1], b = src[j + 2], lum = (r * 0.3 + g * 0.55 + b * 0.15) / 255, st = lum + (noise(X, Y, 3) - 0.5) * 0.05;
      if (kb[i] === 2) st = lum;
      var lv = kb[i] === 2 ? Math.max(0.03, lum) : st < 0.09 ? 0.05 : st < 0.2 ? 0.17 : st < 0.33 ? 0.31 : st < 0.47 ? 0.45 : st < 0.65 ? 0.6 : 0.82, k = lv / Math.max(0.03, lum);
      r *= k; g *= k; b *= k; var m = (r + g + b) / 3; r = m + (r - m) * 1.18; g = m + (g - m) * 1.18; b = m + (b - m) * 1.18;
      var x2 = Math.min(w - 1, x + line), y2 = Math.min(h - 1, y + line), z = zb[i], jump = Math.max(Math.abs(z - zb[y * w + x2]), Math.abs(z - zb[y2 * w + x]), Math.abs(z - zb[y2 * w + x2]));
      var ink = sm(0.022, 0.04, jump) + (fb[i] !== fb[y2 * w + x] ? 1 : 0);
      if (kb[i] < 0.42 && lum < 0.4) { var hs = Math.abs(((X * 0.9 + Y) * 21 + noise(X, Y, 1.5) * 1.2) % 1); ink = Math.max(ink, sm(0.3, 0.2, hs) * 0.75 * sm(0.42, 0.25, kb[i])); }
      if (ink > 0) { ink = ink > 1 ? 1 : ink; r += (14 - r) * ink; g += (9 - g) * ink; b += (10 - b) * ink; }
      px[j] = r; px[j + 1] = g; px[j + 2] = b;
    }
  }

  // ------------------------------------------------------------ in a worker, or the page
  if (typeof module !== "undefined") module.exports = paint;
  if (typeof document === "undefined") {
    if (typeof postMessage === "function") G.onmessage = function (m) {
      paint(m.data, function (px, w, h, y) { var a = px.slice(); G.postMessage({ id: m.data.id, px: a.buffer, w: w, h: h, y: y }, [a.buffer]); });
      G.postMessage({ id: m.data.id, done: true });
    };
    return;
  }

  // The page's side. A map gets two canvases: the whole place and what lies round it, small
  // and quick, then the hexes themselves, sharp, as they're ready. The canvases outlive the
  // redraws of the page: attach() puts them back under the new board.
  var SRC = document.currentScript && document.currentScript.src, worker = null, broken = false, jobs = {}, made = [], next = 1;
  function boot() {
    if (worker || broken) return;
    try {
      worker = new Worker(SRC);
      worker.onmessage = function (m) {
        var j = jobs[m.data.id]; if (!j) return;
        if (m.data.done) { if (j.set && j.set.from) { j.set.from.cvs.forEach(function (c) { c.remove(); }); j.set.from = null; } delete jobs[m.data.id]; if (j.done) j.done(j.cv); return; }
        if (!j.cv.width || j.cv.width !== m.data.w) { j.cv.width = m.data.w; j.cv.height = j.rows; }
        j.cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(m.data.px), m.data.w, m.data.h), 0, m.data.y);
      };
      worker.onerror = function () { broken = true; worker = null; made = []; if (api) api.failed(); };
    } catch (e) { broken = true; }
  }
  function layer(job, box, ppu, W, HH) {
    var cv = document.createElement("canvas"), id = next++; cv.className = "kp-ground"; cv.width = cv.height = 0; cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "left:" + box[0] / W * 100 + "%;top:" + box[1] / HH * 100 + "%;width:" + (box[2] - box[0]) / W * 100 + "%;height:" + (box[3] - box[1]) / HH * 100 + "%";
    jobs[id] = { cv: cv, rows: Math.round((box[3] - box[1]) * ppu) };
    worker.postMessage(Object.assign({}, job, { id: id, box: box, ppu: ppu }));
    return cv;
  }
  var api = null;
  G.KSBDScene = {
    start: function (a) { api = a; },
    // the lines between the hexes, over the paint
    grid: function (e) {
      return e.svgGrid || (e.svgGrid = api.mapDefs() + [["rgba(12,6,4,0.42)", 4], ["rgba(255,236,200,0.42)", 1.7]].map(function (l) {
        return '<g fill="none" stroke="' + l[0] + '" stroke-width="' + l[1] + '" stroke-linejoin="round">' + e.Z.map(function (z) { return '<polygon points="' + api.hexPts(z, 1.5) + '"/>'; }).join("") + "</g>";
      }).join(""));
    },
    // only the ground of map e, with nothing standing on it, `past` hexes further than its edge: the 3D map lays it on its floor
    floor: function (e, past, ppu, done) {
      if (!this.can(e)) return;
      boot(); if (broken) return;
      var W = 1000 / e.hw, HH = e.H / e.hw, id = next, dry = e.Z.filter(function (z) { return !isLow(z.t); }); // its pools and drops are cut out there
      layer({ flat: false, look: e.map.look, ink: 1, bg: e.map.bg || "wall", grid: e.map.grid, odd: e.map.odd || 0, own: true, bare: true, walls: [], w: W, h: HH, zones: (dry.length ? dry : e.Z).map(function (z) { return { x: z.cx / e.hw, y: z.cy / e.hw, t: z.t, name: "", prop: "", feats: [] }; }) }, [-past, -past, W + past, HH + past], ppu, W, HH);
      jobs[id].done = done;
    },
    // the whole of map e as it stands when a fight begins, for the pictures on the screens before one
    // (play-setup.js). `past` is how many hexes of what lies round it come along; done gets the canvas
    picture: function (e, past, ppu, done) {
      if (!this.can(e)) return false;
      boot(); if (broken) return false;
      var hw = e.hw, W = 1000 / hw, HH = e.H / hw, id = next;
      layer({ flat: false, look: e.map.look, ink: 1, bg: e.map.bg || "wall", grid: e.map.grid, odd: e.map.odd || 0, own: !!e.map.own, walls: e.map.own ? (e.map.cut || []).map(function (c) { return c.map(function (z) { return e.zid[z]; }); }) : [], w: W, h: HH, zones: e.Z.map(function (z) {
        var now = (z.feats || []).filter(function (f) { return !f.from; }).map(function (f) { return { type: f.type, name: f.name, grade: f.grade, ev: f.ev }; }); // no fire that only breaks out later
        return { x: z.cx / hw, y: z.cy / hw, t: z.t, name: z.name, prop: z.propIf && !now.some(function (f) { return f.type === z.propIf; }) ? "" : z.prop, feats: now };
      }) }, [-past, -past, W + past, HH + past], ppu, W, HH);
      jobs[id].done = done; return true;
    },
    // a square of water, sky or mist, `size` hexes a side, for what lies under the 3D map
    patch: function (t, size, ppu, done) {
      boot(); if (broken) return;
      var id = next, z = { x: size / 2, y: size / 2, t: t === "sky" ? "void" : t, name: "", prop: "", feats: [] };
      layer({ flat: false, ink: 1, bg: t === "sky" ? "sky" : "wall", grid: [1, 1], odd: 0, own: true, bare: true, walls: [], w: size, h: size, zones: [z] }, [0, 0, size, size], ppu, size, size);
      jobs[id].done = done;
    },
    can: function (e) { return !broken && !!window.Worker && !!SRC && !!e.Z; },
    // the canvases for map e. flat: turned on its side; wide: the map fills the window
    attach: function (board, e, flat, wide, feats) {
      if (!board || !this.can(e)) return;
      boot(); if (broken) return;
      // what's there now: a fire that breaks out or a booth that comes down is painted anew
      var now = e.Z.map(function (z) { return feats(z.i).map(function (f) { return { type: f.type, name: f.name, grade: f.grade, ev: f.ev }; }); }), key = JSON.stringify(now), map = JSON.stringify(e.map), mine = made.filter(function (m) { return m.map === map && m.flat === flat && m.wide === wide; });
      var s = mine.filter(function (m) { return m.key === key; })[0], old = s ? s.from : mine[mine.length - 1];
      if (!s) {
        var hw = e.hw, W = (flat ? e.H : 1000) / hw, HH = (flat ? 1000 : e.H) / hw, dpr = window.devicePixelRatio || 1;
        var job = { flat: flat, look: e.map.look, ink: 1, bg: e.map.bg || "wall", grid: e.map.grid, odd: e.map.odd || 0, own: !!e.map.own, walls: e.map.own ? (e.map.cut || []).map(function (c) { return c.map(function (id) { return e.zid[id]; }); }) : [], w: W, h: HH, zones: e.Z.map(function (z) { return { x: (flat ? z.cy : z.cx) / hw, y: (flat ? z.cx : z.cy) / hw, t: z.t, name: z.name, prop: z.propIf && !now[z.i].some(function (f) { return f.type === z.propIf; }) ? "" : z.prop, feats: now[z.i] }; }) };
        var css = board.getBoundingClientRect().width / W, fine = Math.round(Math.max(150, Math.min(wide ? 300 : 230, css * dpr * 1.3)));
        s = { map: map, flat: flat, wide: wide, key: key, cvs: [], from: old };
        var mx = Math.max(3.5, W * 0.8), my = Math.max(3, HH * 0.9); // as far as the window can see past the map
        if (wide) s.cvs.push(layer(job, [-mx, -my, W + mx, HH + my], Math.min(90, Math.sqrt(1.6e6 / (W + 2 * mx) / (HH + 2 * my))), W, HH));
        else s.cvs.push(layer(job, [0, 0, W, HH], 60, W, HH));
        s.cvs.push(layer(job, wide ? [-0.6, -0.6, W + 0.6, HH + 0.6] : [0, 0, W, HH], fine, W, HH));
        s.last = jobs[next - 1]; s.last.set = s; made.push(s); if (made.length > 3) made.shift();
      }
      var all = (s.from ? s.from.cvs : []).concat(s.cvs), there = board.querySelectorAll(".kp-ground");
      if (all.length === there.length && all.every(function (c, i) { return there[i] === c; })) return; // still there from the last time
      there.forEach(function (c) { c.remove(); });
      all.reverse().forEach(function (c) { board.insertBefore(c, board.firstChild); });
    }
  };
})(typeof self !== "undefined" ? self : globalThis);
