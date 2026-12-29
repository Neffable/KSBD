"""Makes docs/assets/play-title.js: the lettering of the play app's title screen, as drawn shapes.
usage: pip install fonttools brotli; npm pack @fontsource/anton and unpack it, then
       python3 tools/title-lettering/make.py <that folder>/package/files/anton-latin-400-normal.woff2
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
GOLD = [(0, "#fff2cf"), (.45, "#e9b75c"), (1, "#a34a22")]
EMBER = [(0, "#ff9a4a"), (.4, "#d8401d"), (1, "#7a160c")]
DARK, SOOT = "#2a0d08", "#0c0709"
def grad(id, stops, y0, y1):
    return '<linearGradient id="%s" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="%d" y2="%d">' % (id, y0, y1) + "".join('<stop offset="%s" stop-color="%s"/>' % s for s in stops) + "</linearGradient>"
def svg(stack):
    L, sixes, rules, vb = art(stack); sx, sy = sixes[0]; g = 'transform="translate(%.1f %.1f) scale(1.11 1)"' % (sx, sy)
    n = "two" if stack else "one"; h = '<svg class="kg-logo kg-logo-%s" viewBox="%s" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' % (n, " ".join("%.0f" % v for v in vb))
    # painted like the Wheel and the buttons: gold letters, an ember 6; two lines get the gold twice over
    end = vb[1] + vb[3] - 30; gold = GOLD
    if stack: gold = [(round(o * .38, 2), c) for o, c in GOLD] + [(round(.4 + o * .6, 2), c) for o, c in GOLD]
    h += "<defs>" + grad("kgt-g-" + n, gold, 0, end if stack else 100) + grad("kgt-e-" + n, EMBER, -20, 106)
    # a lit upper edge, as if they were raised
    h += ('<filter id="kgt-b-%s" x="-5%%" y="-10%%" width="110%%" height="120%%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.6"/><feSpecularLighting surfaceScale="3" specularConstant=".55" specularExponent="45" lighting-color="#ffe9b8" result="l"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting>'
          '<feComposite in="l" in2="SourceAlpha" operator="in"/><feComposite in="SourceGraphic" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/></filter></defs>') % n
    r = "".join(rules); lit = 'filter="url(#kgt-b-%s)"' % n
    h += '<g stroke-linejoin="round">'
    # a dark edge round everything keeps it clear of the fire
    h += '<path d="%s" fill="%s" stroke="%s" stroke-width="4"/><path d="%s" fill="%s" stroke="%s" stroke-width="14"/><path %s d="%s" stroke="%s" stroke-width="14"/>' % (r, SOOT, SOOT, L, SOOT, SOOT, g, SIX, SOOT)
    h += '<path d="%s" fill="#d9a94e"/><path d="%s" fill="%s" stroke="%s" stroke-width="3"/><path d="%s" fill="url(#kgt-g-%s)" %s/>' % (r, L, DARK, DARK, L, n, lit)
    h += '<g %s><path d="%s" fill="%s" stroke="%s" stroke-width="5"/><path d="%s" fill="url(#kgt-e-%s)" %s/><path d="%s" fill="#fff2cf"/><path d="%s" fill="#4a0f08"/></g>' % (g, SIX, DARK, DARK, SIX, n, lit, EYE, SLIT)
    return h + "</g></svg>"
if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "docs", "assets", "play-title.js")
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* The title screen's lettering, on one line and on two. Made by tools/title-lettering/make.py: change it there. */\n")
        f.write("window.KSBDTitle = %s;\n" % json.dumps(svg(False) + svg(True)))
