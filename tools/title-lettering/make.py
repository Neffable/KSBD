"""Makes docs/assets/play-title.js: the lettering of the play app's title screen, as drawn shapes.
usage: pip install fonttools brotli; npm pack @fontsource/anton and unpack it, then
       python3 tools/title-lettering/make.py <that folder>/package/files/anton-latin-400-normal.woff2 [red|purple|black]
The capitals are Anton (SIL Open Font License, see docs/assets/fonts/OFL.txt), a little wider.
The 6 with an eye is our own drawing in the manner of the comic's; the comic's logo itself isn't used."""
import json, math, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
F = TTFont(sys.argv[1]); GS = F.getGlyphSet(); CM = F.getBestCmap()
def bounds(c):
    p = BoundsPen(GS); GS[CM[ord(c)]].draw(p); return p.bounds
CAP = bounds("I")[3]; S = 100 / CAP; SX = S * 1.12   # a touch wider than Anton, like the comic's
GAP = 6
def word(t, x, y=100):
    d = []
    for c in t:
        b = bounds(c); sp = SVGPathPen(GS, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
        GS[CM[ord(c)]].draw(TransformPen(sp, (SX, 0, 0, -S, x - b[0] * SX, y))); d.append(sp.getCommands())
        x += (b[2] - b[0]) * SX + GAP
    return "".join(d), x - GAP
# the 6, drawn by hand in its own space: 72 wide, from -20 to 106; a thick brush stroke leaning in to a fat round bowl
SIX = ("M44 -21 L61 -7 C49 5 40 17 36 33 C41 30 47 29 52 30 C66 33 73 46 72 66 C71 90 57 106 36 106 C13 105 0 90 1 64 C2 30 17 1 44 -21Z")
EYE = "M37 47 C49 47 57 55 56 68 C55 82 47 90 36 89 C24 88 17 80 18 67 C19 54 26 47 37 47Z"
SLIT = "M37.5 55 C41 59 40.6 77 37 82 C33.4 78 33.6 60 37.5 55Z"
def rule(x0, x1, y):
    # a ruled line with a pen's slight wobble
    n = 9; up = []; dn = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; w = .5 * math.sin(i * 2.3 + y)
        up.append("%.1f %.1f" % (x, y - 1.9 + w)); dn.append("%.1f %.1f" % (x, y + 1.9 + w * .4 + .3 * math.sin(i * 1.7)))
    return "M" + " L".join(up + dn[::-1]) + "Z"
def art(stack):
    if not stack:
        k, x = word("KILL", 0); s = x + 9; b, x = word("BILLION", s + 80 + 9); d, x = word("DEMONS", x + 25)
        return k + b + d, [(s, 0)], [rule(-9, x + 9, -11), rule(-9, x + 9, 111)], (-14, -30, x + 28, 146)
    k, x = word("KILL", 0); s = x + 9; b, x = word("BILLION", s + 80 + 9); d, x2 = word("DEMONS", 0, 0)
    # second row the same width as the first
    f = x / x2
    global S, SX, GAP
    a, c, e = S, SX, GAP; S, SX, GAP = S * f, SX * f, GAP * f; h = 100 * f
    d, _ = word("DEMONS", 0, 100 + 15 + h); S, SX, GAP = a, c, e
    return k + b + d, [(s, 0)], [rule(-9, x + 9, -11), rule(-9, x + 9, 126 + h)], (-14, -30, x + 28, 160 + h)
LOOK = {  # letters, outline, 6, 6's outline
  "red":    ("#dc3a1e", "#fff", 7, "#dc3a1e", "#fff"),
  "purple": ("#6b3a94", "#0c0709", 9, "#cc3b28", "#0c0709"),
  "black":  ("#0c0709", "#fff", 7, "#cc3b28", "#fff"),
}
def svg(look, stack):
    fill, out, w, six, sixout = LOOK[look]; L, sixes, rules, vb = art(stack); sx, sy = sixes[0]; g = 'transform="translate(%.1f %.1f) scale(1.11 1)"' % (sx, sy)
    red = "#cc3b28"
    h = '<svg class="kg-logo kg-logo-%s" viewBox="%s" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' % ("two" if stack else "one", " ".join("%.0f" % v for v in vb))
    h += '<g stroke-linejoin="round">'
    # a dark edge round everything keeps it clear of the fire
    h += '<path d="%s" fill="#0c0709" stroke="#0c0709" stroke-width="4"/>' % "".join(rules)
    h += '<path d="%s" fill="#0c0709" stroke="#0c0709" stroke-width="%d"/><path %s d="%s" stroke="#0c0709" stroke-width="%d"/>' % (L, w + 7, g, SIX, w + 7)
    h += '<path d="%s" fill="%s"/>' % ("".join(rules), red)
    h += '<path d="%s" fill="%s" stroke="%s" stroke-width="%d"/><path d="%s" fill="%s"/>' % (L, out, out, w, L, fill)
    h += '<g %s><path d="%s" fill="%s" stroke="%s" stroke-width="%d"/><path d="%s" fill="%s"/><path d="%s" fill="#fff"/><path d="%s" fill="%s"/></g>' % (g, SIX, sixout, sixout, w + 1, SIX, six, EYE, SLIT, six)
    return h + "</g></svg>"
if __name__ == "__main__":
    look = sys.argv[2] if len(sys.argv) > 2 else "red"
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "docs", "assets", "play-title.js")
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* The title screen's lettering, on one line and on two. Made by tools/title-lettering/make.py: change it there. */\n")
        f.write("window.KSBDTitle = %s;\n" % json.dumps(svg(look, False) + svg(look, True)))
