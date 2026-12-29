/* The title screen's Wheel, seen face on: a wheel of nothing but flame. play-wheel.js uses this
 * where the device has a graphics chip, and its own inked drawing where it doesn't.
 *
 * SCENE burns the fire in two sheets, one a little nearer than the other, which gives it depth.
 * GLOW and FINISH then let the bright parts bleed into the dark. The fire reads its noise from a
 * small picture made once, so it stays cheap. */
window.KSBDWheelFire = (function () {
  "use strict";
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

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

  var SCENE = HEAD + "uniform sampler2D noi; uniform vec2 res, mid; uniform float R, up, roll, t, turn, edge, beams;" +
    "vec3 heat(float x){ x = max(x, 0.); return vec3(1.9 * x, .74 * x * x, .2 * x * x * x * x) * 1.15; }" +
    // threads of brighter flame: the crests of the noise
    "float thread(float n){ return pow(1. - abs(n * 2. - 1.), 5.); }" +
    // the fire on one flat sheet, at p; k sets the two sheets apart
    "vec3 fire(vec2 p, float k){ float r = length(p), a0 = atan(p.y, p.x) - turn; if (r > 1.75) return vec3(0.);" +
    " float lag = texture2D(noi, vec2(a0 / TAU * 5. + k, r * .9 - t * .035)).r - .5, a = a0 + lag * .075 * smoothstep(.15, 1., r) + max(0., r - 1.) * .4, f = a / TAU;" +
    " float n1 = texture2D(noi, vec2(f * 9. + k, r * 1.1 - t * .085)).g, n2 = texture2D(noi, vec2(f * 22. - k + lag * .2, r * 2.7 - t * .21)).b, n3 = texture2D(noi, vec2(f * 47. + n1 * .25, r * 6. - t * .37)).a;" +
    " float n = n1 * .5 + n2 * .34 + n3 * .22, lick = pow(n1 * .55 + n2 * .5, 2.2) * 1.5;" +
    // the rim: it runs round and round, with tongues outwards and a lower burn inwards
    " float d = r - .93 + lag * .03, g1 = texture2D(noi, vec2(f * 7. + t * .045 + k, d * 2.6 + lag * .4)).g, g2 = texture2D(noi, vec2(f * 17. + t * .085 - k, d * 6.5 + g1 * .5)).b, run = g1 * .55 + g2 * .5;" +
    " float o = d > 0. ? (d - .012) / (.05 + .33 * lick) : (-d - .012) / (.035 + .12 * lick), body = 1. - clamp(o, 0., 1.), core = exp(-d * d * 1100.);" +
    " float rim = body * body * (.12 + .92 * n) + core * (.02 + .62 * run * run + .42 * thread(g2));" +
    // the spokes: they stream from the hub, through the rim, into a long point
    " float s = TAU / 14., id = floor(a / s + .5), m = a - id * s, u = r * cos(m), y = r * sin(m) + (texture2D(noi, vec2(u * 1.1 - t * .13 + id * .29, id * .173)).r - .5) * .035 * smoothstep(.15, .6, u), v = abs(y);" +
    " float s1 = texture2D(noi, vec2(u * .8 - t * .1 + id * .37, y * 2.4 + id * .21 + k)).g, s2 = texture2D(noi, vec2(u * 2.3 - t * .27 + id * .13, y * 6. + k + s1 * .3)).b, s3 = texture2D(noi, vec2(u * 5. - t * .45 + id * .7, y * 13. + s2 * .2)).a;" +
    " float sn = s1 * .5 + s2 * .34 + s3 * .22, far = clamp((u - 1.) / (.32 + .2 * s1), 0., 1.), w = (.008 + .02 * clamp((u - .1) / .6, 0., 1.)) * (1. - far); float tongue = (.014 + .15 * pow(s1 * .55 + s2 * .5, 2.) * 1.6 * smoothstep(.05, .5, u)) * (1. + .5 * far) * (1. - far * far * .8);" +
    " float sb = 1. - clamp((v - w * .4) / tongue, 0., 1.), sc = exp(-v * v / (w * w + 1e-5) * .8), last = smoothstep(.06, .16, u) * (1. - far * far) * smoothstep(1., .9, far);" +
    " float spoke = (sb * sb * (.12 + .95 * sn) + sc * (.02 + .5 * s2 * s2 + .42 * thread(s2) + .25 * s3 * s3)) * last * smoothstep(.5, .36, abs(m) / s);" +
    " float x = max(rim, spoke) + .35 * min(rim, spoke); float tip = smoothstep(.3, .95, far) * step(rim, spoke);" +
    " vec3 c = mix(heat(x), vec3(.2, .95, .88) * x * 1.25, tip);" +
    // the hub: a small sun, its surface boiling, in a white and teal corona
    " float cr = (r - .085) / (.04 + .2 * pow(n1 * .6 + n2 * .5, 2.)), co = 1. - clamp(cr, 0., 1.); vec2 h = p * 2.2; float b1 = texture2D(noi, h + vec2(t * .03, -t * .02)).g, b2 = texture2D(noi, h * 2.7 - vec2(t * .05, t * .03) + b1 * .4).a, sun = smoothstep(.1, .075, r);" +
    " c = mix(c, vec3(1.6, .95, .36) * (.25 + .7 * b1 * b1 + .8 * thread(b2) + .9 * exp(-r * r * 500.)), sun); c += co * co * (.3 + n) * vec3(.6, .85, .85) * (1. - sun * .8);" +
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
    "  vec2 P0 = (O + D * (-O.y / dy)).xz, Pa = (O + D * ((.018 - O.y) / dy)).xz, Pb = (O + D * ((-.018 - O.y) / dy)).xz;" +
    "  vec3 w = fire(Pb, .31);" +
    "  w = w * .64 + fire(Pa, .77) * .56;" +
    "  float r0 = length(P0); w += vec3(.5, .1, .02) * (.13 * exp(-pow((r0 - .97) * 5., 2.)) + .06 * exp(-r0 * 1.4)) + vec3(.7, .7, .62) * .3 * exp(-r0 * 7.);" +
    // the Flame in the middle: a point of light from above, a pillar from the side
    "  float fl = exp(-r0 * 22.) * .5; w += vec3(1., .86, .62) * fl;" +
    "  float hy = s.y / max(ce, .05); if (s.y > 0.) { float bw = .035 + hy * .1, bx = s.x / bw, bn = texture2D(noi, vec2(bx * .22, hy * .25 - t * .16)).b; w += ce * exp(-bx * bx) * (.35 + bn) * mix(vec3(1.3, 1.1, .8), vec3(.85, .2, .08), smoothstep(0., .5, hy)) * exp(-hy * .9); }" +
    "  c = c * (1. - .75 * body * clamp(w.r, 0., 1.)) + w * body; }" +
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
  function create(cv) {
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
    function tex(src, w, h, wrap) {
      var x = gl.createTexture(), to = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, to); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, to);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return x;
    }
    function target(w, h) { var x = tex(null, w, h, false), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x: x, f: f, w: w, h: h }; }
    function drop(o) { if (o) { gl.deleteTexture(o.x); gl.deleteFramebuffer(o.f); } }
    function pass(pr, to, set) { // set: [name, value] with a texture as { x }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : cv.width, to ? to.h : cv.height); gl.useProgram(pr.p); var unit = 0;
      Object.keys(set).forEach(function (k) { var v = set[k], at = pr.at(k); if (v.x) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.x); gl.uniform1i(at, unit++); } else if (v.length) gl.uniform2f(at, v[0], v[1]); else gl.uniform1f(at, v); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    try {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      var scene = prog(SCENE), glow = prog(GLOW), finish = prog(FINISH);
      var noi = { x: tex(noise(256), 256, 256, true) };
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
        pass(scene, pic, { noi: noi, res: [W, H], mid: [o.x * W, o.y * H], R: o.size, up: o.up * Math.PI / 180, roll: o.roll * Math.PI / 180, t: o.t, turn: o.turn, edge: o.edge, beams: 0.05 + 0.5 * o.edge });
        pass(glow, s1, { pic: pic, dir: [1.2 / s1.w, 0], cut: 0.3 }); pass(glow, s2, { pic: s1, dir: [0, 1.2 / s1.h], cut: 0 });
        pass(glow, w1, { pic: s2, dir: [1.3 / w1.w, 0], cut: 0 }); pass(glow, w2, { pic: w1, dir: [0, 1.3 / w1.h], cut: 0 });
        pass(finish, null, { pic: pic, small: s2, wide: w2 });
      }
    };
  }
  return { create: create };
})();
