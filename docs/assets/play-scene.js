/* KSBD play mode: paints the ground of a battle map.
 *
 * Pure numbers in, pixels out, so it runs in a worker (play.js never waits for it) and in
 * node. The place is built as a height for every point plus a colour (ground first, then
 * things standing on it), then lit once: a low sun, the shadows it throws, dirt in the
 * corners, and whatever burns. Then it's tilted a little, so tall things show their near side.
 *
 * Lengths here are in hexes (1 = the width of a hex), whatever the size of the map.
 * paint(job) takes { zones: [{ x, y, t, prop, feats }], w, h, box: [x0, y0, x1, y1], ppu,
 * flat, look, ink } and hands back the picture in bands. box is the part to paint and ppu the pixels to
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
  var GROUND = { straw: sand, stone: function (x, y) { slabs(x, y, 0.36, 0.25); } };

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

  // ------------------------------------------------------------ painting
  function things(job) {
    var out = [];
    job.zones.forEach(function (z, i) {
      if (z.prop === "railing") out.push(barricade(z, i + 1));
      (z.feats || []).forEach(function (f) { if (f.type === "hazard" && (f.ev === "fire" || /fire/i.test(f.name))) { out.push(firepit(z)); } });
      if (job.look === "pit" && hash(i, 12) > 0.55) out.push(blood(z.x + hash(i, 1) * 0.5 - 0.25, z.y + hash(i, 2) * 0.5 - 0.2, 0.12 + hash(i, 3) * 0.13, i));
    });
    return out;
  }
  function lights(job) {
    return job.zones.filter(function (z) { return (z.feats || []).some(function (f) { return f.type === "hazard" && (f.ev === "fire" || /fire/i.test(f.name)); }); })
      .map(function (z) { return { x: z.x, y: z.y + 0.06, z: 0.3, r: 1, g: 0.47, b: 0.14, s: 1.05 }; });
  }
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
    return { near: near, cw: cw, ch: ch, lo: lo, CW: CW, ground: job.zones.map(function (z) { return GROUND[z.t] || GROUND.stone; }), past: pit(job), things: things(job), lights: lights(job) };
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
      var nr = p.near[cy * cw + cx], a = -1, b = -1, da = 1e9, db = 1e9, c, d;
      for (c = 0; c < nr.length; c++) { d = far(job, job.zones[nr[c]], wx, wy); if (d < da) { if (a >= 0 && p.ground[a] !== p.ground[nr[c]]) { b = a; db = da; } a = nr[c]; da = d; } else if (d < db && p.ground[nr[c]] !== p.ground[a]) { b = nr[c]; db = d; } }
      p.ground[a](X, Y);
      if (b >= 0 && db - da < 0.4) { // two grounds meet: the lower of them drifts over the other
        var h0 = H, r0 = R, g0 = V, b0 = B, soft0 = p.ground[a] === sand; p.ground[b](X, Y);
        var k = 0.5 - (db - da) / 0.4 * 0.5, hi = soft0 ? h0 : H, lw = soft0 ? H : h0, over = soft0 ? 1 - k : k; // over: how much of the soft one
        var t = p.ground[a] === sand || p.ground[b] === sand ? sm(-0.012, 0.012, hi + (over - 0.62) * 0.11 - lw) : over;
        if (soft0) t = 1 - t;
        H = mix(h0, H, t); R = mix(r0, R, t); V = mix(g0, V, t); B = mix(b0, B, t);
      }
      p.past(X, Y);
      hgt[i] = H; col[3 * i] = R; col[3 * i + 1] = V; col[3 * i + 2] = B;
    }
    p.things.forEach(function (t) {
      var x0 = Math.max(0, Math.floor((t.x - t.r - bx[0]) * P)), x1 = Math.min(w, Math.ceil((t.x + t.r - bx[0]) * P)), y0 = Math.max(0, Math.floor((t.y - t.r - bx[1]) * P)), y1 = Math.min(h, Math.ceil((t.y + t.r - bx[1]) * P));
      for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
        var i = y * w + x, dx = bx[0] + (x + 0.5) / P - t.x, dy = bx[1] + (y + 0.5) / P - t.y; E = 0;
        if (t.on) { set(hgt[i], col[3 * i], col[3 * i + 1], col[3 * i + 2]); t.on(dx, dy); }
        else { var z = t.at(dx, dy); if (z < 0) continue; H = t.solid ? z : Math.max(hgt[i], z); em[i] = E; }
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
      var r = 0.24 * ao + sun * 1.22, g = 0.26 * ao + sun * 1.1, b = 0.36 * ao + sun * 0.9;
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
        var tall = reach - s, face = tall > 3 && tall > hgt[i] * TILT * P * 0.25;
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
      var lv = st < 0.09 ? 0.05 : st < 0.2 ? 0.17 : st < 0.33 ? 0.31 : st < 0.47 ? 0.45 : st < 0.65 ? 0.6 : 0.82, k = lv / Math.max(0.03, lum);
      r *= k; g *= k; b *= k; var m = (r + g + b) / 3; r = m + (r - m) * 1.35; g = m + (g - m) * 1.35; b = m + (b - m) * 1.35;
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
        if (m.data.done) { delete jobs[m.data.id]; return; }
        if (!j.cv.width || j.cv.width !== m.data.w) { j.cv.width = m.data.w; j.cv.height = j.rows; }
        j.cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(m.data.px), m.data.w, m.data.h), 0, m.data.y);
      };
      worker.onerror = function () { broken = true; worker = null; made = []; if (api) api.failed(); };
    } catch (e) { broken = true; }
  }
  function layer(job, box, ppu, W, HH) {
    var cv = document.createElement("canvas"), id = next++; cv.className = "kp-scene"; cv.width = cv.height = 0; cv.setAttribute("aria-hidden", "true");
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
      return e.svgGrid || (e.svgGrid = api.mapDefs() + [["rgba(12,6,4,0.42)", 4], ["rgba(255,236,200,0.34)", 1.6]].map(function (l) {
        return '<g fill="none" stroke="' + l[0] + '" stroke-width="' + l[1] + '" stroke-linejoin="round">' + e.Z.map(function (z) { return '<polygon points="' + api.hexPts(z, 1.5) + '"/>'; }).join("") + "</g>";
      }).join(""));
    },
    can: function (e) { return !broken && !!window.Worker && !!SRC && e.map.look === "pit"; },
    // the canvases for map e. flat: turned on its side; wide: the map fills the window
    attach: function (board, e, flat, wide) {
      if (!board || !this.can(e)) return;
      boot(); if (broken) return;
      var s = made.filter(function (m) { return m.map === e.map && m.flat === flat && m.wide === wide; })[0];
      if (!s) {
        var hw = e.hw, W = (flat ? e.H : 1000) / hw, HH = (flat ? 1000 : e.H) / hw, dpr = window.devicePixelRatio || 1;
        var job = { flat: flat, look: e.map.look, ink: !!G.KSBDScene.ink, w: W, h: HH, zones: e.Z.map(function (z) { return { x: (flat ? z.cy : z.cx) / hw, y: (flat ? z.cx : z.cy) / hw, t: z.t, prop: z.prop, feats: z.feats }; }) };
        var css = board.getBoundingClientRect().width / W, fine = Math.round(Math.max(150, Math.min(wide ? 300 : 230, css * dpr * 1.3)));
        s = { map: e.map, flat: flat, wide: wide, cvs: [] };
        if (wide) s.cvs.push(layer(job, [-3.5, -3, W + 3.5, HH + 3], 90, W, HH));
        else s.cvs.push(layer(job, [0, 0, W, HH], 60, W, HH));
        s.cvs.push(layer(job, wide ? [-0.6, -0.6, W + 0.6, HH + 0.6] : [0, 0, W, HH], fine, W, HH));
        made.push(s); if (made.length > 3) made.shift();
      }
      s.cvs.slice().reverse().forEach(function (c) { board.insertBefore(c, board.firstChild); });
    }
  };
})(typeof self !== "undefined" ? self : globalThis);
