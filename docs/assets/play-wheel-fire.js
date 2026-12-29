/* The title screen's Wheel, seen face on, painted with light: real-looking fire, and stone and
 * cities lit by it. play-wheel.js uses this where the device has a graphics chip, and its own
 * inked drawing where it doesn't.
 *
 * How: town() draws the stonework once, flat, as a colour picture and a height picture. BAKE
 * lights it once (light from Throne and from the fires, with shadows). Every frame, SCENE looks
 * the finished stone up, turns it and burns the fire around it, and GLOW and FINISH let the
 * bright parts bleed into the dark. Only SCENE is heavy, and it reads its noise from a picture. */
window.KSBDWheelFire = (function () {
  "use strict";
  var TAU = Math.PI * 2, SPOKES = 14, SPAN = 1.12; // the stone's picture reaches this far from the hub
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

  // ---- the stonework, from straight above: colour in one picture; height (red), lamps (green) and
  // "there's stone here" (blue) in the other
  function town(size) {
    function pic() { var c = document.createElement("canvas"); c.width = c.height = size; var x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, size, size); x.translate(size / 2, size / 2); x.scale(size / 2 / SPAN, size / 2 / SPAN); return x; }
    var C = pic(), H = pic(), n = 0;
    function r(a, b) { return a + (b - a) * rnd(++n); }
    function hgt(h, lamp) { return "rgb(" + Math.round(h * 255) + "," + Math.round((lamp || 0) * 255) + ",255)"; }
    function both(f) { f(C); f(H); }
    function fill(c, h, lamp) { C.fillStyle = c; H.fillStyle = hgt(h, lamp); C.fill(); H.fill(); }
    function box(x, y, w, d, c, h, lamp) { both(function (g) { g.beginPath(); g.rect(x - w / 2, y - d / 2, w, d); }); fill(c, h, lamp); }
    function disc(x, y, q, c, h, lamp) { both(function (g) { g.beginPath(); g.arc(x, y, q, 0, TAU); }); fill(c, h, lamp); }
    function hoop(a, b, c, h, lamp) { both(function (g) { g.beginPath(); g.arc(0, 0, b, 0, TAU); g.arc(0, 0, a, 0, TAU, true); }); fill(c, h, lamp); }
    function turned(a, f) { both(function (g) { g.save(); g.rotate(a); }); f(); both(function (g) { g.restore(); }); }
    function shade(l, k) { // pale stone, dark stone, verdigris or old brass
      var b = [[150, 138, 122], [92, 82, 78], [62, 122, 124], [150, 108, 58]][k]; return "rgb(" + b.map(function (v) { return Math.round(v * l); }).join(",") + ")";
    }
    function pick() { var q = r(0, 1); return q < 0.42 ? 0 : q < 0.62 ? 1 : q < 0.93 ? 2 : 3; }
    function dome(x, y, q, h) { for (var i = 0; i < 9; i++) { var k = i / 9; disc(x, y, q * Math.sqrt(1 - k * k), shade(0.75 + k * 0.35, 2), h * (0.55 + 0.45 * k)); } disc(x, y, q * 0.13, shade(1.1, 3), h, 0.9); }
    function lamps(x, y, w, d, h, many) { for (var i = 0; i < many; i++) box(x + r(-0.45, 0.45) * w, y + r(-0.45, 0.45) * d, 0.0022, 0.0022, "#ffd48a", h, r(0.5, 1)); }
    // a building: a wall, a roof set back on it, sometimes a tower on that
    function house(x, y, w, d, h) {
      var k = pick(), l = r(0.7, 1.1); box(x, y, w, d, shade(l * 0.8, k), h * 0.72); box(x, y, w * 0.8, d * 0.8, shade(l, k), h);
      if (r(0, 1) < 0.3) box(x + r(-0.15, 0.15) * w, y + r(-0.15, 0.15) * d, w * 0.34, d * 0.34, shade(l * 1.15, 3), Math.min(1, h * 1.45));
      lamps(x, y, w, d, h * 0.8, 2);
    }

    // the rim: three steps of stone, blocks along both edges, and a road between them
    hoop(0.868, 1.0, "#3a302d", 0.12); hoop(0.88, 0.988, "#5a4b43", 0.2); hoop(0.906, 0.962, "#40352f", 0.13);
    for (var i = 0; i < 280; i++) turned(i / 280 * TAU, function () {
      box(0.976, 0, 0.018, 0.0165, shade(r(0.55, 0.9), 0), r(0.3, 0.42)); if (i % 4 === 0) box(0.976, 0, 0.011, 0.012, shade(0.9, 3), 0.62, 0.15);
      box(0.893, 0, 0.016, 0.0145, shade(r(0.5, 0.85), i % 5 ? 0 : 2), r(0.26, 0.4));
      box(0.934, 0.011, 0.05, 0.0014, "#1c1614", 0.06);
      if (i % 2) box(0.934, 0, 0.003, 0.003, "#ffcf7a", 0.14, 1);
    });
    hoop(0.9075, 0.9095, "#c89248", 0.24, 0.12); hoop(0.9585, 0.9605, "#c89248", 0.24, 0.12);
    // an eye between each pair of spokes, watching outwards
    for (i = 0; i < SPOKES; i++) turned((i + 0.5) / SPOKES * TAU, function () {
      disc(0.934, 0, 0.047, "#2a211e", 0.34); disc(0.934, 0, 0.043, shade(1.05, 3), 0.44); disc(0.934, 0, 0.035, "#241c1a", 0.3);
      both(function (g) { g.beginPath(); g.ellipse(0.934, 0, 0.017, 0.032, 0, 0, TAU); }); fill("#0f5a58", 0.36, 0.2);
      disc(0.934, 0, 0.0125, "#8ff5e2", 0.42, 1); disc(0.934, 0, 0.005, "#06201f", 0.3);
      for (var j = 0; j < 8; j++) { var a = j / 8 * TAU; disc(0.934 + Math.cos(a) * 0.039, Math.sin(a) * 0.039, 0.0027, "#ffe0a0", 0.5, 0.5); }
      for (j = -1; j < 2; j += 2) { house(0.934, j * 0.078, 0.034, 0.034, 0.55); house(0.934, j * 0.125, 0.026, 0.03, 0.42); }
    });

    // the spokes: a long slab, a channel of fire down it, and a city packed along both sides
    for (var s = 0; s < SPOKES; s++) turned(s / SPOKES * TAU, function () {
      function wide(u) { return 0.026 + 0.03 * Math.max(0, Math.min(1, (u - 0.13) / 0.5)); }
      [[1, "#2b2321", 0.12], [0.93, "#4a3f39", 0.18]].forEach(function (c) { both(function (g) { g.beginPath(); g.moveTo(0.1, -wide(0.1) * c[0]); g.lineTo(0.63, -wide(0.63) * c[0]); g.lineTo(1.02, -wide(1) * c[0]); g.lineTo(1.075, 0); g.lineTo(1.02, wide(1) * c[0]); g.lineTo(0.63, wide(0.63) * c[0]); g.lineTo(0.1, wide(0.1) * c[0]); g.closePath(); }); fill(c[1], c[2]); });
      box(0.56, 0, 0.9, 0.0085, "#2a2220", 0.1); box(0.56, 0, 0.88, 0.0022, "#ff9a3c", 0.09, 0.75); for (var u = 0.2; u < 1; u += 0.037) box(u, 0, 0.004, 0.0085, shade(0.8, 0), 0.2);
      for (var side = -1; side < 2; side += 2) for (u = 0.18; u < 0.995;) {
        var len = r(0.008, 0.021), room = wide(u) * 0.9 - 0.0065, row = room > 0.034 ? 3 : room > 0.018 ? 2 : 1, rise = 0.32 + 0.3 * Math.sin((u + s * 0.13) * 9) * r(0.4, 1);
        for (var j = 0; j < row; j++) { var d = room / row; house(u + len / 2, side * (0.0065 + d * (j + 0.5)), len * 0.93, d * r(0.82, 0.98), Math.max(0.24, Math.min(0.8, rise + r(-0.12, 0.2)))); }
        u += len;
      }
      // landmarks: a great dome, and towers on square feet
      var at = 0.36 + r(0, 0.12); disc(at, 0, 0.034, "#3a302c", 0.3); disc(at, 0, 0.031, shade(0.8, 0), 0.42); dome(at, 0, 0.024, 0.88);
      at = 0.6 + r(0, 0.1); box(at, 0, 0.06, 0.06, shade(0.6, 0), 0.4); box(at, 0, 0.047, 0.047, shade(0.8, 0), 0.6); box(at, 0, 0.031, 0.031, shade(1, 2), 0.8); box(at, 0, 0.015, 0.015, shade(1.1, 3), 1, 0.5);
      if (s % 2) dome(0.79, 0, 0.021, 0.8); else { box(0.79, 0, 0.045, 0.04, shade(0.75, 1), 0.5); disc(0.79, 0, 0.014, shade(1, 3), 0.85, 0.2); }
      both(function (g) { g.beginPath(); g.moveTo(1.066, 0); g.lineTo(1.018, 0.03); g.lineTo(1.03, 0); g.lineTo(1.018, -0.03); g.closePath(); }); fill(shade(1, 3), 0.5);
    });

    // Throne: rings of city climbing to a crown, with the Flame at the middle of it
    disc(0, 0, 0.158, "#231c1b", 0.2);
    [[0.147, 0.02, 60, 0.36], [0.121, 0.022, 46, 0.5], [0.094, 0.022, 34, 0.64], [0.068, 0.02, 24, 0.78]].forEach(function (q, k) {
      hoop(q[0] - q[1] * 0.62, q[0] + q[1] * 0.62, "#1b4644", q[3] - 0.12); hoop(q[0] + q[1] * 0.5, q[0] + q[1] * 0.6, "#c89a54", q[3], 0.2);
      for (var i = 0; i < q[2]; i++) turned((i + k * 0.4) / q[2] * TAU, function () { var w = q[0] * TAU / q[2]; box(q[0], 0, q[1] * 0.7, w * 0.7, shade(r(0.7, 1.15), i % 4 ? 2 : 0), q[3] + r(-0.06, 0.12)); lamps(q[0], 0, q[1] * 0.7, w * 0.7, q[3], 2); });
    });
    for (i = 0; i < 7; i++) turned(i / 7 * TAU, function () { dome(0.108, 0, 0.0125, 0.98); });
    hoop(0.04, 0.054, shade(1.15, 3), 1, 0.25); disc(0, 0, 0.04, "#fff4d8", 0.5, 1);
    return [C.canvas, H.canvas];
  }

  // four sorts of cloudy noise, one in each channel, that join up at the edges
  function noise(size) {
    var out = new Uint8Array(size * size * 4);
    for (var c = 0; c < 4; c++) {
      var sum = new Float32Array(size * size), lo = 9, hi = -9, x, y, i;
      for (var o = 0, f = c < 2 ? 4 : 8, amp = 1; o < 5 && f < size; o++, f *= 2, amp *= 0.55) {
        var g = []; for (i = 0; i < f * f; i++) g.push(rnd(i * 1.37 + o * 911 + c * 5077));
        for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
          var u = x / size * f, v = y / size * f, iu = Math.floor(u), iv = Math.floor(v), a = u - iu, b = v - iv, ju = (iu + 1) % f, jv = (iv + 1) % f;
          a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
          sum[y * size + x] += amp * ((g[iv * f + iu] * (1 - a) + g[iv * f + ju] * a) * (1 - b) + (g[jv * f + iu] * (1 - a) + g[jv * f + ju] * a) * b);
        }
      }
      for (i = 0; i < sum.length; i++) { lo = Math.min(lo, sum[i]); hi = Math.max(hi, sum[i]); }
      for (i = 0; i < sum.length; i++) out[i * 4 + c] = (sum[i] - lo) / (hi - lo) * 255;
    }
    return out;
  }

  var VERT = "attribute vec2 p; varying vec2 q; void main(){ q = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  var HEAD = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 q;\n#define TAU 6.2831853\n";

  // the stone, lit once: cold light from Throne, warm light from the fires beside it, and shadows
  var BAKE = HEAD + "uniform sampler2D col, hgt, noi; uniform float px;" +
    "float h(vec2 u){ return texture2D(hgt, u).r; }" +
    "void main(){ vec2 p = (q - .5) * 2. * " + SPAN.toFixed(2) + "; float r = length(p); vec4 g = texture2D(hgt, q); vec3 c = pow(texture2D(col, q).rgb, vec3(2.));" +
    " vec2 e = vec2(px, 0.); vec3 n = normalize(vec3(h(q - e) - h(q + e), h(q - e.yx) - h(q + e.yx), px * 46.));" +
    " vec4 z = texture2D(noi, p * 3.1), z2 = texture2D(noi, p * 9.7); c *= .55 + .55 * z.b + .5 * z2.a;" +
    " vec2 out2 = p / max(r, .001), in2 = -out2; float sh = 1., ao = 0.;" +
    " for (int i = 1; i < 22; i++) { float f = float(i); vec2 u = q + in2 * px * f * 1.15; sh = min(sh, 1. - smoothstep(0., .1, h(u) - g.r - f * .0165)); }" +
    " for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, k = px * (2. + float(i) * .9); ao += max(0., h(q + vec2(cos(a), sin(a)) * k) - g.r - .02); }" +
    " ao = 1. / (1. + ao * .9);" +
    " vec3 L = normalize(vec3(in2, .55)); float cold = max(0., dot(n, L)) * sh * 1.35 / (.35 + r * r * 1.5);" +
    // the fire beside a spoke lies across it, the rim's lies outwards and inwards
    " float s = TAU / 14., a = atan(p.y, p.x), m = (fract(a / s + .5) - .5) * s, v = r * sin(m), mid = a - m; vec2 across = vec2(-sin(mid), cos(mid)) * sign(v);" +
    " float rim = smoothstep(.82, .87, r); vec2 w = mix(across, out2 * sign(r - .934), rim); float near = mix(smoothstep(.0, .055, abs(v)), smoothstep(.0, .062, abs(r - .934)), rim) * smoothstep(.13, .3, r);" +
    " float warm = max(0., dot(n, normalize(vec3(w, .28)))) * (.25 + 1.5 * near) * smoothstep(.12, .3, r);" +
    " vec3 o = c * (vec3(.05, .042, .05) * ao + cold * vec3(.86, 1., 1.) * 1.05 * mix(.6, 1., ao) + warm * vec3(1.9, .62, .2) * mix(.5, 1., ao));" +
    " o += pow(c, vec3(.5)) * g.g * vec3(1.25, .95, .6); o = mix(o, vec3(1., .3, .05) * .5 * near * near, .16 * near);" +
    " gl_FragColor = vec4(sqrt(o / (1. + o)), g.b); }";

  var SCENE = HEAD + "uniform sampler2D noi, stone; uniform vec2 res, mid; uniform float R, up, roll, t, turn, edge, beams;" +
    "vec3 heat(float x){ x = max(x, 0.); return vec3(1.9 * x, .74 * x * x, .2 * x * x * x * x) * 1.15; }" +
    // the fire where a flat sheet of it, at height h, meets the eye's line. hollow: over the stone, only its edges burn
    "vec3 fire(vec2 p, float hollow, float k){ float r = length(p), a0 = atan(p.y, p.x) - turn; if (r > 1.75 || r < .05) return vec3(0.);" +
    " float lag = texture2D(noi, vec2(a0 / TAU * 5. + k, r * .9 - t * .035)).r - .5, a = a0 + lag * .055 * smoothstep(.2, 1., r) + max(0., r - 1.) * .32, f = a / TAU;" +
    " float n1 = texture2D(noi, vec2(f * 9. + k, r * 1.1 - t * .085)).g, n2 = texture2D(noi, vec2(f * 22. - k + lag * .2, r * 2.7 - t * .21)).b, n3 = texture2D(noi, vec2(f * 47. + n1 * .25, r * 6. - t * .37)).a;" +
    " float n = n1 * .5 + n2 * .34 + n3 * .22, lick = pow(n1 * .55 + n2 * .5, 2.2) * 1.5;" +
    // the rim: tongues outwards, a lower burn inwards
    " float d = r - .934, o = d > 0. ? (d - .05) / (.04 + .3 * lick) : (-d - .052) / (.02 + .085 * lick);" +
    " float body = 1. - clamp(o, 0., 1.); float rim = body * body * (.3 + 1.25 * n) * step(-.2, d); rim *= mix(1., smoothstep(.028, .062, abs(d)), hollow);" +
    // the spokes: the same along their sides, streaming out into a long point
    " float s = TAU / 14., id = floor(a / s + .5), m = a - id * s, u = r * cos(m), v = abs(r * sin(m)), y = r * sin(m);" +
    " float s1 = texture2D(noi, vec2(u * .8 - t * .1 + id * .37, y * 2.4 + id * .21 + k)).g, s2 = texture2D(noi, vec2(u * 2.3 - t * .27 + id * .13, y * 6. + k + s1 * .3)).b, s3 = texture2D(noi, vec2(u * 5. - t * .45 + id * .7, y * 13. + s2 * .2)).a;" +
    " float sn = s1 * .5 + s2 * .34 + s3 * .22, w = .026 + .03 * clamp((u - .13) / .5, 0., 1.), far = clamp((u - 1.02) / (.3 + .16 * s1), 0., 1.); w *= 1. - far; float tongue = (.012 + .085 * pow(s1 * .55 + s2 * .5, 2.) * 1.5) * (1. - far * .75);" +
    " float sb = 1. - clamp((v - w * .9) / tongue, 0., 1.); float spoke = sb * sb * (.3 + 1.2 * sn) * smoothstep(.1, .2, u) * (1. - far * far) * smoothstep(1., .92, far); spoke *= smoothstep(.5, .38, abs(m) / s); float on = smoothstep(.075, .05, abs(d)); rim *= 1. - hollow * smoothstep(w + .014, w, v) * step(u, 1.07); spoke *= 1. - hollow * on; spoke *= mix(1., max(smoothstep(w * .45, w * .98, v), smoothstep(1.03, 1.08, u)), hollow);" +
    " vec3 c = heat(rim * 1.02) + mix(heat(spoke * .98), vec3(.22, .95, .88) * spoke * 1.25, smoothstep(.38, .95, far));" +
    // Throne's own light: a white and teal corona
    " float cr = (r - .15) / (.03 + .13 * pow(n1 * .6 + n2 * .5, 2.)); float co = (1. - clamp(cr, 0., 1.)); c += co * co * (.35 + n) * vec3(.62, .95, 1.) * mix(1., smoothstep(.13, .16, r), hollow);" +
    " return c; }" +
    "float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }" +
    "float stars(vec2 p, float c){ vec2 g = p * c, i = floor(g), f = fract(g) - .5; float z = hash(i); vec2 o = vec2(hash(i + 3.1), hash(i + 7.7)) - .5; float d = length(f - o * .7); return step(.9, z) * smoothstep(.09, 0., d) * (.35 + .65 * hash(i + 1.3)) * (.75 + .25 * sin(t * 1.5 + z * 90.)); }" +
    "vec3 hue(float x){ return x < .3 ? vec3(.12, .8, .7) : x < .48 ? vec3(.2, .75, .85) : x < .62 ? vec3(.85, .2, .75) : x < .74 ? vec3(.5, .28, .95) : x < .86 ? vec3(.8, .85, .25) : vec3(1., .6, .35); }" +
    "vec3 streak(float a, float d, float c, float s){ float g = a / TAU * c, i = floor(g), f = fract(g) - .5, z = hash(vec2(i, s)); float w = .5 * c / TAU / max(d, .05) / R; float l = smoothstep(w * 1.5 + .012, w * .5, abs(f - (hash(vec2(i, s + 4.)) - .5) * .6)); float run = fract(d * .35 - t * (.05 + .1 * z) + z * 7.); return hue(hash(vec2(i, s + 2.))) * l * step(.42, z) * (.12 + .5 * hash(vec2(i, s + 9.)) + 1.1 * smoothstep(.6, .85, run) * smoothstep(1., .9, run)); }" +
    "void main(){ vec2 s = (gl_FragCoord.xy - vec2(mid.x, res.y - mid.y)) / R, bg = (gl_FragCoord.xy - .5 * res) / res.y; float cr = cos(roll), sr = sin(roll); s = vec2(s.x * cr - s.y * sr, s.x * sr + s.y * cr);" +
    // the dark behind it
    " float n = texture2D(noi, bg * .55 + vec2(t * .0013, 0.)).r, n2 = texture2D(noi, bg * 1.3 - vec2(0., t * .002)).g, d = length(s);" +
    " vec3 c = vec3(.004, .003, .005) + vec3(.13, .028, .014) * pow(n, 2.) * n2 * 1.5 * exp(-d * .35) + vec3(.006, .045, .05) * pow(1. - n, 2.5) * n2 * 1.5;" +
    " c += vec3(.95, .9, .82) * (stars(bg + 3., 26.) * .8 + stars(bg + 9., 52.) * .5) * (1. - .8 * edge);" +
    // light thrown out of it, in the colours of its worlds
    " vec2 l = vec2(s.x - clamp(s.x, -1., 1.) * .62 * edge, s.y); float la = atan(l.y, l.x), ld = length(l);" +
    " c += (streak(la, ld, 190., 1.) + streak(la + .3, ld, 330., 2.) * .8 + streak(la + 1.1, ld, 80., 3.)) * beams * smoothstep(.04, .5, ld);" +
    " if (edge > 0.) { c += edge * vec3(.003, .055, .055) * (texture2D(noi, s * .22 + 3.).r * exp(-pow(abs(d - 1.1), 2.) * 1.5)) * 1.6; }" +
    // the Wheel
    " float body = 1. - edge; if (body > 0.) { float se = sin(up), ce = cos(up); vec3 O = vec3(0., se, ce) * 4.2, D = normalize(vec3(0., -se, -ce) * 4.2 + vec3(s.x, 0., 0.) + s.y * vec3(0., ce, -se)); float dy = min(D.y, -.02);" +
    "  vec2 P0 = (O + D * (-O.y / dy)).xz, Pa = (O + D * ((.045 - O.y) / dy)).xz, Pb = (O + D * ((-.05 - O.y) / dy)).xz;" +
    "  vec3 w = fire(Pb, 0., .31);" +
    "  float ct = cos(turn), st = sin(turn); vec2 P = vec2(P0.x * ct + P0.y * st, -P0.x * st + P0.y * ct); vec4 g = texture2D(stone, P / " + (2 * SPAN).toFixed(2) + " + .5); g.a *= step(max(abs(P.x), abs(P.y)), " + (SPAN - 0.02).toFixed(2) + ");" +
    "  vec3 lit = g.rgb * g.rgb; lit = lit / max(vec3(.02), 1.02 - lit); lit *= .9 + .25 * texture2D(noi, P * .7 + vec2(t * .09, -t * .07)).g; w = mix(w, lit * 1.5, g.a);" +
    "  w += fire(Pa, 1., .77) * .6;" +
    "  float r0 = length(P0); w += vec3(.5, .1, .02) * (.13 * exp(-pow((r0 - .97) * 5., 2.)) + .05 * exp(-r0 * 1.4)) + vec3(.5, .78, .85) * .3 * exp(-r0 * 7.);" +
    // the Flame in the middle: a point of light from above, a pillar from the side
    "  float fl = exp(-dot(P0, P0) * 700.) * 2.6 + exp(-r0 * 26.) * .9; w += vec3(1., .86, .62) * fl;" +
    "  float hy = s.y / max(ce, .05); if (s.y > 0.) { float bw = .035 + hy * .1, bx = s.x / bw, bn = texture2D(noi, vec2(bx * .22, hy * .25 - t * .16)).b; w += ce * exp(-bx * bx) * (.35 + bn) * mix(vec3(1.3, 1.1, .8), vec3(.85, .2, .08), smoothstep(0., .5, hy)) * exp(-hy * .9); }" +
    "  c = c * (1. - clamp(g.a, 0., 1.) * body) + w * body; }" +
    // edge-on, all that's left of it: a line in a flame
    " if (edge > 0.) { float x = abs(s.x), f = texture2D(noi, vec2(s.x * .7 - t * .05, s.y * 3. + t * .1)).g - .5, y = abs(s.y) * (1. + f * .5); vec3 e = vec3(0.); float w1 = .05 * exp(-x * x * 1.1) + .008, w2 = .032 * exp(-x * x * 5.) + .001, w3 = .026 * exp(-x * x * 12.);" +
    "  e += vec3(1.5, .2, .05) * exp(-y / w1) * exp(-x * .5) + vec3(1.7, .7, .15) * exp(-y * y / (w2 * w2)) * exp(-x * x * 3.) + vec3(1.8, 1.6, 1.1) * exp(-y * y / (w3 * w3 + 1e-6)) * exp(-x * x * 9.);" +
    "  e += vec3(1.8, 1.65, 1.5) * exp(-pow(s.y * R * .75, 2.)) + vec3(.3) * exp(-pow(s.x * R * .9, 2.)); e += vec3(.4, .1, .03) * exp(-y * 5.) * exp(-x * x * 1.6); c += e * edge; }" +
    " gl_FragColor = vec4(sqrt(c / (1. + c * .55)) * .8, 1.); }";

  var GLOW = HEAD + "uniform sampler2D pic; uniform vec2 dir; uniform float cut; void main(){ vec3 c = vec3(0.); float k = 0.; for (int i = -7; i <= 7; i++) { float f = float(i), w = exp(-f * f * .045); vec3 s = texture2D(pic, q + dir * f).rgb; c += max(s * s - cut, 0.) * w; k += w; } gl_FragColor = vec4(sqrt(c / k), 1.); }";
  var FINISH = HEAD + "uniform sampler2D pic, small, wide; uniform float grain; float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }" +
    "void main(){ vec3 c = texture2D(pic, q).rgb, a = texture2D(small, q).rgb, b = texture2D(wide, q).rgb; c = c * c + a * a * .42 + b * b * .5; float y = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(y), c, 1.22), 0.) * 1.45; c = c * (1. + c * .16) / (1. + c * .62); c = pow(c, vec3(.56)); c = mix(c, c * c * (3. - 2. * c), .45); c += (hash(gl_FragCoord.xy) - .5) * .014; gl_FragColor = vec4(c, 1.); }";

  /* Sets the painting up on a canvas. Returns null where there's no graphics chip to do it.
   * draw(o): the same measures as play-wheel.js's own draw, in canvas pixels. */
  function create(cv, big) {
    var opt = { alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: !window.KSBD_WHEEL_ANY, powerPreference: "low-power" };
    var gl = cv.getContext("webgl", opt), dead = false, who; if (!gl) return null;
    // a "graphics chip" acted out by the processor is far too slow for this, and browsers don't always own up to it
    who = gl.getExtension("WEBGL_debug_renderer_info"); who = String(gl.getParameter(who ? who.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (!window.KSBD_WHEEL_ANY && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who)) { who = gl.getExtension("WEBGL_lose_context"); if (who) who.loseContext(); return null; }
    function prog(src) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]].forEach(function (s) { var h = gl.createShader(s[0]); gl.shaderSource(h, s[1]); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error("wheel: " + gl.getShaderInfoLog(h)); gl.attachShader(p, h); });
      gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("wheel: " + gl.getProgramInfoLog(p));
      var at = {}; return { p: p, at: function (n) { return n in at ? at[n] : at[n] = gl.getUniformLocation(p, n); } };
    }
    function tex(src, w, h, wrap, mips) {
      var x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
      if (src && src.nodeName) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src || null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mips && src) gl.generateMipmap(gl.TEXTURE_2D);
      return x;
    }
    function target(w, h, mips) { var x = tex(null, w, h, false, mips), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x: x, f: f, w: w, h: h }; }
    function drop(o) { if (o) { gl.deleteTexture(o.x); gl.deleteFramebuffer(o.f); } }
    function pass(pr, to, set) { // set: [name, value] with a texture as { x }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : cv.width, to ? to.h : cv.height); gl.useProgram(pr.p); var unit = 0;
      Object.keys(set).forEach(function (k) { var v = set[k], at = pr.at(k); if (v.x) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.x); gl.uniform1i(at, unit++); } else if (v.length) gl.uniform2f(at, v[0], v[1]); else gl.uniform1f(at, v); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    try {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      var scene = prog(SCENE), glow = prog(GLOW), finish = prog(FINISH), size = Math.min(big ? 2048 : 1024, gl.getParameter(gl.MAX_TEXTURE_SIZE));
      var noi = { x: tex(noise(256), 256, 256, true, false) }, flat = town(size), a = { x: tex(flat[0]) }, b = { x: tex(flat[1]) }, stone = target(size, size, true), bake = prog(BAKE);
      pass(bake, stone, { col: a, hgt: b, noi: noi, px: 1 / size }); gl.bindTexture(gl.TEXTURE_2D, stone.x); gl.generateMipmap(gl.TEXTURE_2D);
      gl.deleteTexture(a.x); gl.deleteTexture(b.x); gl.deleteProgram(bake.p);
    } catch (e) { if (window.KSBD_WHEEL_ANY) throw e; return null; }
    var pic, s1, s2, w1, w2;
    cv.addEventListener("webglcontextlost", function () { dead = true; });
    return {
      dead: function () { return dead; },
      free: function () { var x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); },
      draw: function (o) {
        var W = cv.width, H = cv.height;
        if (!pic || pic.w !== W || pic.h !== H) {
          [pic, s1, s2, w1, w2].forEach(drop); var a = Math.max(8, W >> 2), b = Math.max(8, H >> 2), c = Math.max(4, W >> 4), d = Math.max(4, H >> 4);
          pic = target(W, H); s1 = target(a, b); s2 = target(a, b); w1 = target(c, d); w2 = target(c, d);
        }
        pass(scene, pic, { noi: noi, stone: stone, res: [W, H], mid: [o.x * W, o.y * H], R: o.size, up: o.up * Math.PI / 180, roll: o.roll * Math.PI / 180, t: o.t, turn: o.turn, edge: o.edge, beams: 0.05 + 0.5 * o.edge });
        pass(glow, s1, { pic: pic, dir: [1.2 / s1.w, 0], cut: 0.3 }); pass(glow, s2, { pic: s1, dir: [0, 1.2 / s1.h], cut: 0 });
        pass(glow, w1, { pic: s2, dir: [1.3 / w1.w, 0], cut: 0 }); pass(glow, w2, { pic: w1, dir: [0, 1.3 / w1.h], cut: 0 });
        pass(finish, null, { pic: pic, small: s2, wide: w2 });
      }
    };
  }
  return { create: create };
})();
