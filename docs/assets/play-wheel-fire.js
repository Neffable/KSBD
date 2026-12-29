/* The title screen's Wheel, seen face on: flame, painted as if with a brush. play-wheel.js uses
 * this where the device has a graphics chip, and its own inked drawing where it doesn't.
 *
 * Every part is a shape filled with long strokes: noise stretched along the way the flame runs and split
 * into locks, each lit along one side (lock), all coloured from one palette (paint). licks() adds the
 * curling tongues along the edges. BRUSH then smooths each small patch to its calmest quarter,
 * which is what makes it look laid on, and GLOW and FINISH let the bright parts bleed a little. */
window.KSBDWheelFire = (function () {
  "use strict";
  function rnd(n) { var s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

  // four sorts of cloudy noise, one in each channel, that join up at the edges
  function noise(size) {
    var out = new Uint8Array(size * size * 4);
    for (var c = 0; c < 4; c++) {
      var sum = new Float32Array(size * size), lo = 9, hi = -9, x, y, i;
      for (var o = 0, f = c < 2 ? 4 : 8, amp = 1; o < [2, 2, 4, 6][c] && f < size; o++, f *= 2, amp *= 0.55) {
        var g = []; for (i = 0; i < f * f; i++) g.push(rnd(i * 1.37 + o * 911 + c * 5077));
        for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
          var u = x / size * f, v = y / size * f, iu = Math.floor(u), iv = Math.floor(v), a = u - iu, b = v - iv, ju = (iu + 1) % f, jv = (iv + 1) % f;
          a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10);
          sum[y * size + x] += amp * ((g[iv * f + iu] * (1 - a) + g[iv * f + ju] * a) * (1 - b) + (g[jv * f + iu] * (1 - a) + g[jv * f + ju] * a) * b);
        }
      }
      for (i = 0; i < sum.length; i++) { lo = Math.min(lo, sum[i]); hi = Math.max(hi, sum[i]); }
      for (i = 0; i < sum.length; i++) out[i * 4 + c] = (sum[i] - lo) / (hi - lo) * 255;
    }
    return out;
  }

  var VERT = "attribute vec2 p; varying vec2 q; void main(){ q = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  var HEAD = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 q;\n#define TAU 6.2831853\n#define UNDER .34\n";

  var SCENE = HEAD + "uniform sampler2D noi; uniform vec2 res, mid; uniform float R, up, roll, t, turn, edge, beams, cam, fly;" +
    "float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }" +
    // the noise again, without the creases a stretched picture shows
    "vec4 soft(vec2 p){ p = p * 512. - .5; vec2 i = floor(p), f = p - i; return texture2D(noi, (i + f * f * (3. - 2. * f) + .5) / 512.); }" +
    // one lock of flame across its width: lit along one side, rolling over to a dark seam. aa: how soft the seam is
    "float lock(float p, float aa){ float f = fract(p); return smoothstep(0., .22 + aa, f) * (1. - .85 * pow(f, 2.6)) * smoothstep(1., 1. - aa, f); }" +
    "float hash1(float n){ return fract(sin(n * 91.345) * 4378.545); }" +
    // from the shadows to the hottest: umber, rust, orange, gold, straw, cream
    "vec3 paint(float x){ x = clamp(x, 0., 1.); vec3 c = mix(vec3(.2, .035, .01), vec3(.68, .16, .025), smoothstep(0., .22, x)); c = mix(c, vec3(.94, .36, .05), smoothstep(.2, .42, x)); c = mix(c, vec3(1., .6, .13), smoothstep(.42, .62, x)); c = mix(c, vec3(1., .82, .36), smoothstep(.62, .8, x)); return mix(c, vec3(1., .97, .8), smoothstep(.8, 1., x)); }" +
    // tongues along an edge: x along it (n cells to the whole), h away from it, len their height. Gives how
    // much of one is here, and how far up it
    "vec3 licks(float x, float h, float n, float cell, float len, float seed){ if (h < -.03 || h > len * 1.65) return vec3(0.); vec3 o = vec3(0.); float i0 = floor(x);" +
    " for (int j = -3; j < 2; j++) { float i = i0 + float(j), id = mod(i, n) + seed, z = hash1(id), ph = t * (.1 + .08 * hash1(id + 3.)) + z * 9., gen = floor(ph), life = fract(ph); z = hash1(id + gen * 17.);" +
    "  if (z < .3) continue; float L = len * (.5 + 1.1 * pow(hash1(id + gen * 5.), 1.6)) * pow(sin(life * 3.1416), .7), k = clamp(h / max(L, .001), 0., 1.);" +
    "  float mid = i + .3 + .4 * hash1(id + gen * 3.) + (k * k * .75 + .3 * sin(k * 5.5 - t * 1.3 + z * 20.) * k) * min(L / cell, 1.7) * (.7 + z); float w = (.012 + .012 * z) / cell * (pow(1. - k, .7) * (.75 + .35 * sin(k * 7. + z * 30.)) + .7 * pow(1. - k, 5.));" +
    "  float m = smoothstep(w, w * .7, abs(x - mid)) * smoothstep(1., .6, k); if (m > o.x) o = vec3(m, k, abs(x - mid) / w); }" +
    " return o; }" +
    // lays colour c over what's there
    "void lay(inout vec4 o, vec3 c, float a){ o = vec4(mix(o.rgb, c, a), max(o.a, a)); }" +
    // how far round a tube of flame a point on it is: -1 to 1 over the top, and on to 3 underneath
    "float wrap(float side, float high){ side = clamp(side, -1., 1.); return high >= 0. ? side : (side < 0. ? -1. : 1.) * (2. - abs(side)); }" +
    // spoke number id, and the spike of fire past its end, as the look D through O passes it: u along it, y0 off to its side
    "void spoke(inout vec4 o, vec3 O, vec3 D, float id, float lit){ float an = turn + id * TAU / 12.; vec3 A = vec3(cos(an), 0., sin(an)), S = vec3(-A.z, 0., A.x); float b = dot(D, A), q1 = max(1. - b * b, .01), u = (dot(A, O) - b * dot(D, O)) / q1; if (u < .05 || u > 1.17) return;" +
    " vec3 N = cross(D, A) / sqrt(q1); float y0 = dot(O, N), SN = dot(S, N), mid = smoothstep(.12, .4, u) * smoothstep(.95, .6, u); if (abs(y0) > .4) return; id = mod(id, 12.);" +
    // the spike: hot where it leaves the rim, red and flickering at its tip
    " if (u > .93) { float ln = .19 + .02 * sin(t * 1.7 + id * 2.4), th = clamp((u - .95) / ln, 0., 1.), tw = .036 * pow(1. - th, 1.15) * (1. + .25 * sin(th * 9. - t * 2.6 + id));" +
    "  float ty = y0 - .03 * th * th * sin(id * 2.7 + t * .5) - .009 * th * sin(th * 8. - t * 2.2 + id * 1.9), y2 = ty / max(tw, .002), a2 = clamp(3. / (max(tw, .004) * R), .02, .4);" +
    "  vec4 g3 = soft(vec2(u * 1.3 - t * .09 + id * .37, ty * 3. + id * .23)); float b3 = lock(y2 * 1.1 + (g3.r - .5) * 2.6, a2);" +
    "  lay(o, paint(.84 - .5 * th + (b3 - .55) * .36 + (g3.g - .5) * .4 - .16 * y2 * y2), smoothstep(.0025, -.0025, abs(ty) - tw) * step(th, .999)); }" +
    // broad and white-hot at the hub, thin and rusty at the rim
    " if (u < .95) { float y = y0 + SN * (texture2D(noi, vec2(u * .8 - t * .05, id * .173)).r - .5) * .075 * mid * smoothstep(.5, .36, abs(atan(y0, u)) / TAU * 12.), sg = y < 0. ? 1. : 0.; float n0 = texture2D(noi, vec2(u * 1.5 - t * .07 + id * .29, sg * .37 + id * .41)).g;" +
    "  float w = mix(.043, .017, smoothstep(.35, .82, u)) + .012 * smoothstep(.18, .32, u) * mid + ((n0 - .45) * .058 + (texture2D(noi, vec2(u * 2.6 - t * .14 + id * .3, sg * .4)).b - .5) * .017) * mid; float e = abs(y) - w;" +
    "  vec3 l = licks((u + t * .012) / .13, e, 97., .13, .135 * mid + .001, id * 7. + sg * 50.); lay(o, paint(.86 - .45 * l.y - .18 * u - .34 * l.z * l.z), l.x * .95); if (e > .0025) return;" +
    // where the look meets its round side
    "  float back = sqrt(max(w * w - y * y, 0.)) / sqrt(q1), high = (y * N.y - D.y * back) / w, y1 = wrap((y * SN - dot(D, S) * back) / max(w, .004), high); u = clamp(u - b * back, .05, .95); y = y1 * w;" +
    "  float aa = clamp(3. / (w * R), .02, .4); vec4 g1 = soft(vec2(u * .55 - t * .045 + id * .37, id * .21 + y * 1.3)), g2 = soft(vec2(u * 1.4 - t * .08 + id * .13, y * 3. + id * .57));" +
    "  float ph = y1 * 1.5 + (g1.r - .5) * 3.8 + (g2.g - .5) * 1.5 + (g2.b - .5) * .45 * smoothstep(.15, .5, u), big1 = lock(ph, aa), fine = lock(ph * 2.7 + (g2.r - .5) * 1.6, aa * 1.6), hair = texture2D(noi, vec2(u * 1.1 - t * .06 + id * .3, ph * .42 + id * .11)).a, who = hash1(floor(ph) + id * 9.);" +
    "  float x = .69 - .34 * smoothstep(.13, .82, u) + (big1 - .55) * .42 + (fine - .5) * .1 + (hair - .5) * .26 + (who - .5) * .26 + (g1.g - .5) * .5 - .2 * smoothstep(-.012, 0., e) + .12 * smoothstep(.7, 0., abs(y1)) - UNDER * smoothstep(.45, -.7, high);" +
    "  vec3 c = paint(x); c = mix(c, vec3(.66, .72, .6), lit * .6 * smoothstep(.4, .75, u) * smoothstep(.55, .95, big1) * smoothstep(.4, .7, g2.r)); c = mix(c, vec3(.6, .12, .06), .3 * (1. - big1) * smoothstep(.25, .6, u)); lay(o, c, smoothstep(.0025, -.0025, e)); } }" +
    // the Wheel where the look D meets its plane at p. The rim and spokes are round, the hub a thick disc. deep: 0 when
    // it's seen dead on and none of that shows. lit: how much the cold light from above catches it here
    "vec4 wheel(vec2 p, vec3 D, float deep, float lit){ float r = length(p), a = atan(p.y, p.x) - turn, f = a / TAU; vec4 o = vec4(0.); if (r > 1.3 + 2. * deep) return o; vec3 O = vec3(p.x, 0., p.y);" +
    " vec4 big = texture2D(noi, vec2(f * 5., r * .8 - t * .02));" +
    " float s = TAU / 12., id = floor(a / s + .5), m = a - id * s, u = r * cos(m), y = r * sin(m);" +
    // where the look passes closest to the rim's middle, X: d beyond or inside it, off how far away
    " vec3 X = O; vec2 n = p / max(r, .001); for (int i = 0; i < 6; i++) { X = O + D * dot(vec3(n.x, 0., n.y) * .93 - O, D); n = normalize(X.xz + 1e-5); } float d = length(X.xz) - .93, off = length(vec2(d, X.y)); f = (atan(n.y, n.x) - turn) / TAU;" +
    // a warm smudge under everything, like rubbed pigment
    " float sm = max(exp(-off * 13.), exp(-abs(y) * 18.) * smoothstep(1.02, .9, u)); sm = max(sm, exp(-max(r - .12, 0.) * 12.));" +
    " o = vec4(vec3(.46, .125, .02) * sm * (.2 + 1.5 * big.g * big.g + .4 * big.b), sm * .8);" +
    // smoke-dark tongues behind the bright ones
    " float in1 = d < 0. ? 1. : 0.; { vec3 l = licks(f * 26. + t * .02 + .4, off - .042, 26., TAU * .93 / 26., mix(.19, .1, in1), 400. + in1 * 60.); lay(o, mix(vec3(.36, .1, .025), vec3(.12, .045, .03), l.y), l.x * .7); }" +
    // the spokes: with depth, the neighbours can lean into view too, so those are painted from the farthest to the nearest
    " if (deep <= 0.) spoke(o, O, D, id, lit); else { vec3 z = vec3(sin(turn + (id - 1.) * s), sin(turn + id * s), sin(turn + (id + 1.) * s)), k = vec3(-1., 0., 1.); if (z.x > z.y) { z = z.yxz; k = k.yxz; } if (z.y > z.z) { z = z.xzy; k = k.xzy; } if (z.x > z.y) { z = z.yxz; k = k.yxz; }" +
    "  spoke(o, O, D, id + k.x, lit); spoke(o, O, D, id + k.y, lit); spoke(o, O, D, id + k.z, lit); }" +
    // the rim: a thick rope of flame, its strands winding round it
    " { float n0 = texture2D(noi, vec2(f * 9. + t * .012, in1 * .43)).g, w = .05 + (n0 - .45) * .026 + (texture2D(noi, vec2(f * 18. + t * .03, in1 * .43 + .2)).b - .5) * .011, e = off - w;" +
    "  vec3 l = licks(f * 40. + t * .03, e, 40., TAU * .93 / 40., mix(.13, .075, in1), 200. + in1 * 60.); lay(o, paint(mix(.68, .86, in1) - .45 * l.y - .34 * l.z * l.z), l.x * .95);" +
    "  if (e < .0025) { float bt = dot(D, vec3(-n.y, 0., n.x)); vec3 H = X - D * sqrt(max(w * w - off * off, 0.)) / sqrt(max(1. - bt * bt, .15)); float high = H.y / w, k = wrap((length(H.xz) - .93) / w, high); f = (atan(H.z, H.x) - turn) / TAU; d = k * w;" +
    "  float aa = clamp(3. / (w * R), .02, .4); vec4 g1 = soft(vec2(f * 5. + t * .01, d * 1.2)), g2 = soft(vec2(f * 13. + t * .02, d * 2.6 + .3));" +
    "  float ph = k * 1.25 + f * 48. + (g1.r - .5) * 3.8 + (g2.g - .5) * 1.6 + (g2.b - .5) * .4 + t * .02, big1 = lock(ph, aa), fine = lock(ph * 3. + (g2.r - .5) * 2., aa * 1.6), hair = texture2D(noi, vec2(f * 12. + t * .02, ph * .5)).a, who = hash1(mod(floor(ph - t * .02), 48.));" +
    "  float x = .43 - .15 * clamp(k, -1., 1.) + (big1 - .55) * .42 + (fine - .5) * .1 + (hair - .5) * .26 + (who - .5) * .26 + (g1.g - .5) * .5 - .2 * smoothstep(.75, 1., k) + .3 * (1. - .8 * deep) * smoothstep(-.4, -.85, k) * smoothstep(-1.1 - deep, -.9 - deep, k) - .2 * deep * smoothstep(.3, -.9, H.z) - UNDER * smoothstep(.45, -.7, high);" +
    "  vec3 c = paint(x); float up1 = smoothstep(-.3, .5, k); c = mix(c, vec3(.55, .13, .07), .35 * (1. - big1) * up1); c = mix(c, mix(vec3(.5, .56, .47), vec3(.74, .86, .76), hair), lit * .85 * smoothstep(.5, .95, big1) * smoothstep(.42, .66, g2.r) * up1); c = mix(c, vec3(.62, .45, .44), .5 * lit * smoothstep(.75, 1., k)); lay(o, c, smoothstep(.0025, -.0025, e)); } }" +
    // what's further off is dimmer
    " o.rgb *= mix(vec3(1.), vec3(.86, .62, .42), deep * smoothstep(.2, -1., p.y));" +
    // the hub's side, in slices from the bottom up, then its top
    " if (deep > 0.) for (int i = 0; i < 6; i++) { float h = float(i) / 6.; vec2 g = p + D.xz / D.y * (h * 2. - 1.) * .06; lay(o, paint(.42 + .4 * h + .25 * (texture2D(noi, vec2(atan(g.y, g.x) / TAU * 6., h * .15)).b - .5)), smoothstep(.172, .16, length(g))); }" +
    " p += D.xz / D.y * .06; r = length(p); a = atan(p.y, p.x) - turn; f = a / TAU;" +
    // the hub: a medallion with a flower on it, nearly lost in its own light
    " float hb = r + (texture2D(noi, vec2(f * 4., t * .03)).g - .5) * .03; lay(o, mix(paint(.95), paint(.78), smoothstep(.13, .19, hb)), smoothstep(.185, .135, hb));" +
    " if (r < .125) { float c8 = abs(cos(a * 4.)), c16 = abs(sin(a * 4.)), x = .82, e1 = .03 + .052 * pow(c8, .65), e2 = .03 + .05 * pow(c16, .8); float ln = smoothstep(.004, .001, abs(r - .112)) + .6 * smoothstep(.003, .001, abs(r - .099));" +
    "  x -= .1 * smoothstep(.1, .095, r); x += .13 * smoothstep(e2 + .002, e2 - .004, r) * smoothstep(.0, .06, r); ln += .7 * smoothstep(.0035, .001, abs(r - e2)) * step(e1, r); x += .1 * smoothstep(e1 + .002, e1 - .004, r) * smoothstep(.01, .075, r); ln += smoothstep(.0038, .001, abs(r - e1)) + .55 * smoothstep(.12, .03, c16) * step(r, e1) * step(.024, r);" +
    "  ln += smoothstep(.004, .001, abs(r - .02)); x += (texture2D(noi, p * 2.4).b - .5) * .12; lay(o, paint(x - .42 * clamp(ln, 0., 1.)), smoothstep(.125, .118, r)); }" +
    " return o; }" +
    "float stars(vec2 p, float c){ vec2 g = p * c, i = floor(g), f = fract(g) - .5; float z = hash(i); vec2 o = vec2(hash(i + 3.1), hash(i + 7.7)) - .5; float d = length(f - o * .7); return step(.9, z) * smoothstep(.09, 0., d) * (.35 + .65 * hash(i + 1.3)) * (.75 + .25 * sin(t * 1.5 + z * 90.)); }" +
    // a flat place for each direction, as on the six faces of a box
    "vec2 sky(vec3 v){ vec3 a = abs(v); return a.y > a.x && a.y > a.z ? v.xz / a.y + 3. : a.z > a.x ? v.xy / a.z + vec2(6., v.z > 0. ? 3. : 9.) : v.zy / a.x + vec2(12., v.x > 0. ? 3. : 9.); }" +
    "vec3 hue(float x){ return x < .3 ? vec3(.12, .8, .7) : x < .48 ? vec3(.2, .75, .85) : x < .62 ? vec3(.85, .2, .75) : x < .74 ? vec3(.5, .28, .95) : x < .86 ? vec3(.8, .85, .25) : vec3(1., .6, .35); }" +
    "vec3 streak(float a, float d, float c, float s){ float g = a / TAU * c, i = floor(g), f = fract(g) - .5, z = hash(vec2(i, s)); float w = .5 * c / TAU / max(d, .05) / R; float l = smoothstep(w * 1.5 + .012, w * .5, abs(f - (hash(vec2(i, s + 4.)) - .5) * .6)); float run = fract(d * .35 - t * (.05 + .1 * z) + z * 7.); return hue(hash(vec2(i, s + 2.))) * l * step(.42, z) * (.12 + .5 * hash(vec2(i, s + 9.)) + 1.1 * smoothstep(.6, .85, run) * smoothstep(1., .9, run)); }" +
    "void main(){ vec2 s = (gl_FragCoord.xy - vec2(mid.x, res.y - mid.y)) / R; float cr = cos(roll), sr = sin(roll); s = vec2(s.x * cr - s.y * sr, s.x * sr + s.y * cr);" +
    // the camera: cam away from the Wheel, up from its plane, looking at its middle. The Wheel and the sky stay where they are
    " float se = sin(up), ce = cos(up); vec3 O = vec3(0., se, ce) * cam, D = normalize(vec3(0., -se, -ce) * cam + vec3(s.x, 0., 0.) + s.y * vec3(0., ce, -se));" +
    // the dark behind it
    " vec3 v = D * D; float n = dot(v, vec3(texture2D(noi, D.zy * .9).r, texture2D(noi, D.xz * .9 + t * .0013).r, texture2D(noi, D.xy * .9 + .4).r)), n2 = dot(v, vec3(texture2D(noi, D.zy * 2.1).g, texture2D(noi, D.xz * 2.1 - t * .002).g, texture2D(noi, D.xy * 2.1 + .4).g)), d = length(s);" +
    " vec3 c = vec3(.012, .009, .011) + vec3(.075, .022, .01) * n * n2 * exp(-d * .5) + vec3(.004, .03, .032) * pow(1. - n, 2.) * n2 * (1. + 3. * fly) + vec3(.1, .012, .05) * smoothstep(.5, .9, n) * n2 * fly;" +
    " c += vec3(.8, .72, .6) * stars(sky(D), 44.) * (.3 + 1.3 * fly) * (1. - edge * .6);" +
    // and some nearer sparks, on a great ball around the Wheel, that slide past the stars as the camera moves
    " if (fly > 0.) { float od = dot(O, D); vec3 b = O + D * (sqrt(max(od * od - dot(O, O) + 30., 0.)) - od); c += vec3(1., .5, .2) * stars(sky(b) + 7., 13.) * 1.5 * fly; }" +
    // light thrown out of it, in the colours of its worlds
    " vec2 l = vec2(s.x - clamp(s.x, -1., 1.) * .62 * edge, s.y); float la = atan(l.y, l.x), ld = length(l);" +
    " c += (streak(la, ld, 190., 1.) + streak(la + .3, ld, 330., 2.) * .8 + streak(la + 1.1, ld, 80., 3.)) * beams * smoothstep(.04, .5, ld);" +
    " if (edge > 0.) { c += edge * vec3(.003, .055, .055) * (texture2D(noi, s * .22 + 3.).r * exp(-pow(abs(d - 1.1), 2.) * 1.5)) * 1.6; }" +
    // the Wheel
    " float body = 1. - edge; if (body > 0.) { float dy = min(D.y, -.02);" +
    "  vec2 P = (O + D * (-O.y / dy)).xz; float deep = smoothstep(1.57, 1.2, up); vec4 w = wheel(P, normalize(mix(vec3(0., -1., 0.), vec3(D.x, dy, D.z), deep)), deep, smoothstep(-.5, 1.1, s.y)); w.rgb += vec3(.5, .3, .1) * .55 * exp(-length(P) * 6.);" +
    // the Flame in the middle, a pillar when it's seen from the side
    "  float hy = s.y / max(ce, .05); if (s.y > 0.) { float bw = .035 + hy * .1, bx = s.x / bw, bn = texture2D(noi, vec2(bx * .22, hy * .25 - t * .16)).b; w.rgb += .6 * ce * exp(-bx * bx) * (.2 + bn) * mix(vec3(1.3, 1.1, .8), vec3(.85, .2, .08), smoothstep(0., .5, hy)) * exp(-hy * .9); }" +
    "  c = mix(c, c * (1. - w.a) + w.rgb, body); }" +
    // edge-on, all that's left of it: a line in a flame
    " if (edge > 0.) { float x = abs(s.x), f = texture2D(noi, vec2(s.x * .7 - t * .05, s.y * 3. + t * .1)).g - .5, y = abs(s.y) * (1. + f * .5); vec3 e = vec3(0.); float w1 = .05 * exp(-x * x * 1.1) + .008, w2 = .032 * exp(-x * x * 5.) + .001, w3 = .026 * exp(-x * x * 12.);" +
    "  e += vec3(1.5, .2, .05) * exp(-y / w1) * exp(-x * .5) + vec3(1.7, .7, .15) * exp(-y * y / (w2 * w2)) * exp(-x * x * 3.) + vec3(1.8, 1.6, 1.1) * exp(-y * y / (w3 * w3 + 1e-6)) * exp(-x * x * 9.);" +
    "  e += vec3(1.8, 1.65, 1.5) * exp(-pow(s.y * R * .75, 2.)) + vec3(.3) * exp(-pow(s.x * R * .9, 2.)); e += vec3(.4, .1, .03) * exp(-y * 5.) * exp(-x * x * 1.6); c += (1. - exp(-e * 1.3)) * edge; }" +
    " gl_FragColor = vec4(c, 1.); }";

  var GLOW = HEAD + "uniform sampler2D pic; uniform vec2 dir; uniform float cut; void main(){ vec3 c = vec3(0.); float k = 0.; for (int i = -7; i <= 7; i++) { float f = float(i), w = exp(-f * f * .045); vec3 s = texture2D(pic, q + dir * f).rgb; c += max(s * s - cut, 0.) * w; k += w; } gl_FragColor = vec4(sqrt(c / k), 1.); }";
  // each point leans towards whichever quarter around it varies least: flat dabs with firm edges
  var BRUSH = HEAD + "uniform sampler2D pic; uniform vec2 px; void main(){ vec3 sum = vec3(0.); float all = 0.;" +
    " for (int k = 0; k < 4; k++) { vec2 g = vec2(k == 0 || k == 2 ? 1. : -1., k < 2 ? 1. : -1.); vec3 m = vec3(0.), q2 = vec3(0.);" +
    "  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) { vec3 c = texture2D(pic, q + g * vec2(float(i), float(j)) * px).rgb; m += c; q2 += c * c; }" +
    "  m /= 9.; q2 = abs(q2 / 9. - m * m); float v = 1. / (.0008 + q2.r + q2.g + q2.b); v *= v; sum += m * v; all += v; }" +
    " gl_FragColor = vec4(sum / all, 1.); }";
  var FINISH = HEAD + "uniform sampler2D pic, small, wide, noi; uniform vec2 px; float lum(vec2 u){ return dot(texture2D(pic, u).rgb, vec3(.35, .5, .15)); } void main(){ vec3 c= texture2D(pic, q).rgb; float up = lum(q + px * vec2(-1., 1.)) - lum(q + px * vec2(1., -1.)); c *= 1. - clamp(up, -.35, .35) * .55; c += max(-up, 0.) * vec3(.2, .17, .12); vec3 a = texture2D(small, q).rgb, b = texture2D(wide, q).rgb; c = 1. - (1. - c) * (1. - a * a * .16) * (1. - b * b * .3);" +
    // the tooth of the canvas
    " vec2 u = gl_FragCoord.xy / 256.; c *= .955 + .09 * texture2D(noi, u * 3.3).a; gl_FragColor = vec4(c, 1.); }";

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
      var scene = prog(SCENE), glow = prog(GLOW), finish = prog(FINISH), brush = prog(BRUSH);
      var noi = { x: tex(noise(512), 512, 512, true) };
    } catch (e) { if (window.KSBD_WHEEL_ANY) throw e; return null; }
    var pic, dab, s1, s2, w1, w2;
    cv.addEventListener("webglcontextlost", function () { dead = true; });
    return {
      dead: function () { return dead; },
      free: function () { var x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); },
      draw: function (o) {
        var W = cv.width, H = cv.height;
        if (!pic || pic.w !== W || pic.h !== H) {
          [pic, dab, s1, s2, w1, w2].forEach(drop); var a = Math.max(8, W >> 2), b = Math.max(8, H >> 2), c = Math.max(4, W >> 4), d = Math.max(4, H >> 4);
          pic = target(W, H); dab = target(W, H); s1 = target(a, b); s2 = target(a, b); w1 = target(c, d); w2 = target(c, d);
        }
        pass(scene, pic, { noi: noi, res: [W, H], mid: [o.x * W, o.y * H], R: o.size, up: o.up * Math.PI / 180, roll: o.roll * Math.PI / 180, t: o.t, turn: o.turn, edge: o.edge, cam: o.cam, fly: o.fly, beams: 0.012 + 0.5 * o.edge });
        pass(brush, dab, { pic: pic, px: [o.dab / W, o.dab / H] });
        pass(glow, s1, { pic: dab, dir: [1.2 / s1.w, 0], cut: 0.3 }); pass(glow, s2, { pic: s1, dir: [0, 1.2 / s1.h], cut: 0 });
        pass(glow, w1, { pic: s2, dir: [1.3 / w1.w, 0], cut: 0 }); pass(glow, w2, { pic: w1, dir: [0, 1.3 / w1.h], cut: 0 });
        pass(finish, null, { noi: noi, px: [o.dab / W, o.dab / H], pic: dab, small: s2, wide: w2 });
      }
    };
  }
  return { create: create };
})();
