/* KSBD play mode: a campaign's scenes as a map, in its editor on a computer.
 *
 * Loaded before play-campaign.js, which calls KSBDStoryMap(C). Every scene is a card, with a line for
 * each way it can go (rows) and an arrow to where that leads. Cards are dragged about, and
 * dragging a line's dot onto another card makes it lead there. A scene keeps its place as
 * px and py. Until one is moved they're laid out from left to right in the order they're reached.
 * What a scene leads to when nothing is picked is the next one in the list, as when it's played.
 */
window.KSBDStoryMap = function (C) {
  "use strict";
  var esc = C.esc, W = 196, HEAD = 52, ROW = 24, GAPX = 74, GAPY = 26, PAD = 24, FAR = 12000;
  var hold = null, stop = false, at = { x: 0, y: 0, side: 0, open: "" };

  // ---- where a scene can go: [{ key, text, to (an id, "end", or "" for nowhere of its own), tone }]
  function rows(c, s) {
    var i = c.scenes.indexOf(s), next = c.scenes[i + 1] ? c.scenes[i + 1].id : "end", then = s.to || next, out;
    if (s.t === "story" && s.ways.length) return s.ways.map(function (w, n) { return { key: "way:" + n, text: w.text || "Choice " + (n + 1), to: w.to || then }; });
    if (s.t === "check") return [["ok", "Success", "good"], ["cost", "With a cost", ""], ["bad", "It goes wrong", "bad"]].map(function (k) { return { key: "end:" + k[0], text: k[1], to: s[k[0]].to || then, tone: k[2] }; });
    if (s.t === "fight") return [{ key: "to", text: "They win", to: then, tone: "good" }, { key: "lose", text: s.lose ? "They lose" : "They lose: the same", to: s.lose, tone: "bad" }];
    if (s.t === "dungeon") {
      out = s.rooms.filter(function (q) { return q.out; }).map(function (q) { return { key: "room:" + q.id, text: "Out by " + C.label(q), to: q.to || next }; });
      return out.concat({ key: "to", text: out.length ? "Skipped" : "Then", to: then });
    }
    return [{ key: "to", text: "Then", to: then }];
  }
  function lead(s, key, to) {
    var k = key.split(":");
    if (k[0] === "way" && s.ways[+k[1]]) s.ways[+k[1]].to = to;
    else if (k[0] === "end" && s[k[1]]) s[k[1]].to = to;
    else if (k[0] === "room") s.rooms.forEach(function (q) { if (q.id === k[1]) q.to = to; });
    else if (key === "to" || key === "lose") s[key] = to;
  }
  function tall(c, s) { return HEAD + rows(c, s).length * ROW + 6; }

  // ---- where the cards are: { id: [x, y] }, with "end" too
  function places(c) {
    var o = {}, reach = {}, set = c.scenes.filter(function (s) { return s.px !== undefined; });
    if (!set.length) {
      var cols = [], out = {}, busy = {}, deep = {};
      // a column is the longest way there, so that arrows run to the right. A way back to where it came from doesn't count
      (function walk(s) {
        reach[s.id] = busy[s.id] = 1; out[s.id] = [];
        rows(c, s).forEach(function (r) { var t = byId(c, r.to); if (!t || busy[t.id]) return; out[s.id].push(t.id); if (!reach[t.id]) walk(t); });
        delete busy[s.id];
      })(c.scenes[0] || { id: "", t: "" });
      if (c.scenes[0]) deep[c.scenes[0].id] = 0;
      for (var g0 = 0, more = true; more && g0 <= c.scenes.length; g0++) { more = false; Object.keys(out).forEach(function (id) { out[id].forEach(function (t) { if (deep[id] !== undefined && !(deep[t] > deep[id])) { deep[t] = deep[id] + 1; more = true; } }); }); }
      c.scenes.forEach(function (s) { if (deep[s.id] !== undefined) (cols[deep[s.id]] = cols[deep[s.id]] || []).push(s); });
      var low = PAD;
      cols.forEach(function (l, x) { var y = PAD; l.forEach(function (s) { o[s.id] = [PAD + x * (W + GAPX), y]; y += tall(c, s) + GAPY; }); });
      apart(c, cols, o);
      c.scenes.forEach(function (s) { if (o[s.id]) low = Math.max(low, o[s.id][1] + tall(c, s) + GAPY); });
      var n = 0; // the ones nothing leads to go underneath
      c.scenes.forEach(function (s) { if (!o[s.id]) o[s.id] = [PAD + n++ * (W + GAPX), low + 20]; });
    } else {
      set.forEach(function (s) { o[s.id] = [s.px, s.py]; });
      c.scenes.forEach(function (s) {
        if (o[s.id]) return;
        var from = c.scenes.filter(function (q) { return o[q.id] && rows(c, q).some(function (r) { return r.to === s.id; }); })[0], x = from ? o[from.id][0] + W + GAPX : PAD, y = from ? o[from.id][1] : PAD, h = tall(c, s);
        function hit() { return c.scenes.filter(function (q) { var p = o[q.id]; return p && p[0] < x + W + 10 && p[0] + W + 10 > x && p[1] < y + h + 10 && p[1] + tall(c, q) + 10 > y; })[0]; }
        for (var k = hit(), g = 0; k && g < 99; k = hit(), g++) y = o[k.id][1] + tall(c, k) + GAPY;
        o[s.id] = [x, y];
      });
    }
    var right = 0, ys = []; c.scenes.forEach(function (s) { right = Math.max(right, o[s.id][0]); if (rows(c, s).some(function (r) { return r.to === "end"; })) ys.push(o[s.id][1]); });
    o.end = [right + W + GAPX, ys.length ? ys.reduce(function (a, b) { return a + b; }, 0) / ys.length : PAD];
    return o;
  }
  // moves the cards up and down in their columns until as few arrows as can be run behind a card on
  // their way to another. Each card in turn takes the best height for it, a few times over
  var laid = { key: "", ys: null };
  function apart(c, cols, o) {
    var es = [], at = {}, h = {}, key = JSON.stringify(cols.map(function (l) { return l.map(function (s) { return [s.id, rows(c, s).map(function (r) { return r.to; })]; }); }));
    if (key !== laid.key) {
      cols.forEach(function (l, x) { l.forEach(function (s) { at[s.id] = x; h[s.id] = tall(c, s); }); });
      cols.forEach(function (l) { l.forEach(function (s) { rows(c, s).forEach(function (r, i) { if (at[r.to] > at[s.id]) es.push([s.id, r.to, HEAD + ROW * (i + 0.5)]); }); }); });
      var hides = function (e, s) { // does this arrow run behind this card?
        var a = o[e[0]], b = o[e[1]], q = o[s.id], x0 = a[0] + W, y0 = a[1] + e[2], x1 = b[0] - 5, y1 = b[1] + 20;
        for (var i = 0; i <= 6; i++) { // the curve is steepest in the middle and flat at its ends
          var x = q[0] + W * i / 6, lo = 0, hi = 1, t, d = Math.max(28, (b[0] - x0) / 2), xa = x0 + d, xb = b[0] - d;
          for (var k = 0; k < 12; k++) { t = (lo + hi) / 2; var u = 1 - t; if (u * u * u * x0 + 3 * u * u * t * xa + 3 * u * t * t * xb + t * t * t * x1 < x) lo = t; else hi = t; }
          var y = y0 + (y1 - y0) * t * t * (3 - 2 * t); if (y > q[1] - 8 && y < q[1] + h[s.id] + 8) return true;
        }
        return false;
      };
      var all = [].concat.apply([], cols), most = Math.max.apply(null, cols.map(function (l) { return l.reduce(function (n, s) { return n + h[s.id] + GAPY; }, 0); })) + 260;
      var cost = function (s) {
        var x = at[s.id], y = o[s.id][1], n = y * 0.05;
        if (cols[x].some(function (q) { return q !== s && o[q.id][1] < y + h[s.id] + GAPY && o[q.id][1] + h[q.id] + GAPY > y; })) return Infinity;
        es.forEach(function (e) {
          var a = at[e[0]], b = at[e[1]];
          if (e[0] === s.id || e[1] === s.id) { n += Math.abs(o[e[0]][1] + e[2] - o[e[1]][1] - 20) * 0.3; for (var i = a + 1; i < b; i++) cols[i].forEach(function (q) { if (hides(e, q)) n += 400; }); }
          else if (a < x && b > x && hides(e, s)) n += 400;
        });
        return n;
      };
      for (var pass = 0, moved = true; moved && pass < 5; pass++) {
        moved = false;
        all.forEach(function (s) {
          var was = o[s.id][1], best = was, low = cost(s);
          for (var y = PAD; y <= most; y += 28) { o[s.id][1] = y; var n = cost(s); if (n < low - 0.01) { low = n; best = y; } }
          o[s.id][1] = best; if (best !== was) moved = true;
        });
      }
      laid = { key: key, ys: all.map(function (s) { return [s.id, o[s.id][1]]; }) };
    }
    laid.ys.forEach(function (e) { o[e[0]][1] = e[1]; });
  }
  function byId(c, id) { return c.scenes.filter(function (s) { return s.id === id; })[0]; }
  function em(n) { return n / 16 + "rem"; }
  function unit() { return parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1; }

  function curve(x, y, a, b) {
    var back = a < x + 20, d = back ? 60 + Math.abs(b - y) / 6 : Math.max(28, (a - x) / 2), dip = back && Math.abs(b - y) < 60 ? 70 : 0;
    return "M" + x + " " + y + "C" + (x + d) + " " + (y + dip) + " " + (a - d) + " " + (b + dip) + " " + (a - 5) + " " + b;
  }
  function lines(c, o) {
    return '<defs><marker id="kps-a" viewBox="0 0 8 8" refX="5" refY="4" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker></defs>' + c.scenes.map(function (s) {
      return rows(c, s).map(function (r, i) {
        var t = r.to && o[r.to]; if (!t) return "";
        return '<path class="kps-e' + (r.tone ? " kps-" + r.tone : "") + (s.id === at.open || r.to === at.open ? " kps-lit" : "") + '" marker-end="url(#kps-a)" d="' + curve(o[s.id][0] + W, o[s.id][1] + HEAD + ROW * (i + 0.5), t[0], t[1] + 20) + '"/>';
      }).join("");
    }).join("");
  }
  function size(c, o) { var w = o.end[0] + 130, h = 0; c.scenes.forEach(function (s) { h = Math.max(h, o[s.id][1] + tall(c, s)); }); return [w + PAD, Math.max(h, o.end[1] + 50) + 60]; }
  // side: the open scene's fields. here: the id of the scene the party is in
  function html(c, open, side, here) {
    at.open = open;
    var o = places(c), z = size(c, o), led = { end: 1 }; if (c.scenes[0]) led[c.scenes[0].id] = 1;
    c.scenes.forEach(function (s) { rows(c, s).forEach(function (r) { if (r.to) led[r.to] = 1; }); });
    return '<div class="kps' + (side ? "" : " kps-all") + '"><div class="kps-view" tabindex="-1"><div class="kps-in" style="width:' + em(z[0]) + ";height:" + em(z[1]) + '"><svg class="kps-svg" style="width:' + em(z[0]) + ";height:" + em(z[1]) + '" viewBox="0 0 ' + z[0] + " " + z[1] + '" aria-hidden="true">' + lines(c, o) + "</svg>" +
      c.scenes.map(function (s, i) {
        var nm = esc(C.label(s));
        return '<div class="kps-c kps-t-' + s.t + (s.id === open ? " kp-on" : "") + '" data-kps="' + s.id + '" style="left:' + em(o[s.id][0]) + ";top:" + em(o[s.id][1]) + '"><button type="button" class="kps-h" data-camp="open" data-id="' + s.id + '" aria-expanded="' + (s.id === open) + '"><small>' + (i + 1) + ". " + C.KINDS[s.t] + (s.id === here ? " · the party is here" : led[s.id] ? "" : " · nothing leads here") + "</small><b>" + nm + "</b></button>" +
          rows(c, s).map(function (r) { return '<div class="kps-r' + (r.tone ? " kps-" + r.tone : "") + '"><span>' + esc(r.text) + '</span><i data-kpsport="' + esc(r.key) + '" title="Drag to the scene this leads to"></i></div>'; }).join("") + "</div>";
      }).join("") + '<div class="kps-c kps-end" data-kps="end" style="left:' + em(o.end[0]) + ";top:" + em(o.end[1]) + '"><b>The end</b></div></div></div>' +
      '<div class="kps-side">' + (side || '<p class="kp-hint">Pick a card to change that scene. Drag a card to move it. To say where a scene leads, drag the dot beside one of its lines onto another card.</p>') + "</div></div>";
  }
  // around a redraw of the page: the map stays where it was scrolled to
  function keep(root) { var v = root.querySelector(".kps-view"), s = root.querySelector(".kps-side"); if (v) { at.x = v.scrollLeft; at.y = v.scrollTop; at.side = s.scrollTop; at.was = at.open; } }
  function put(root) { var v = root.querySelector(".kps-view"), s = root.querySelector(".kps-side"); if (v) { v.scrollLeft = at.x; v.scrollTop = at.y; if (at.was === at.open) s.scrollTop = at.side; else if (at.open) show(root, at.open); } }
  function show(root, id) { var e = root.querySelector('[data-kps="' + id + '"]'); if (e) e.scrollIntoView({ block: "nearest", inline: "nearest" }); }

  // ---- dragging
  function spot(ev, box) { var r = box.getBoundingClientRect(), u = unit(); return [(ev.clientX - r.left) / u, (ev.clientY - r.top) / u]; }
  document.addEventListener("pointerdown", function (ev) {
    var v = ev.target.closest && ev.target.closest(".kps-view"), c = C.editing(); stop = false;
    if (!v || !c || ev.button > 0) return;
    var box = v.querySelector(".kps-in"), card = ev.target.closest("[data-kps]"), port = ev.target.closest("[data-kpsport]"), s = card && byId(c, card.dataset.kps), p = spot(ev, box);
    if (!card) { if (ev.pointerType === "mouse") hold = { pan: v, x: ev.clientX, y: ev.clientY, l: v.scrollLeft, t: v.scrollTop }; return; }
    if (!s) return;
    var o = places(c);
    hold = { box: box, c: c, s: s, o: o, id: ev.pointerId, from: p, moved: false };
    if (port) { hold.port = port.dataset.kpsport; hold.svg = box.querySelector("svg"); var i = rows(c, s).map(function (r) { return r.key; }).indexOf(hold.port); hold.a = [o[s.id][0] + W, o[s.id][1] + HEAD + ROW * (i + 0.5)]; ev.preventDefault(); }
    else { hold.card = card; hold.was = o[s.id].slice(); }
  });
  function over(ev) { var e = document.elementFromPoint(ev.clientX, ev.clientY); e = e && e.closest(".kps-c"); return e && e.dataset.kps !== hold.s.id ? e : null; }
  function lit(e) { document.querySelectorAll(".kps-c.kps-drop").forEach(function (x) { if (x !== e) x.classList.remove("kps-drop"); }); if (e) e.classList.add("kps-drop"); }
  // near the edge the map moves along under what's being dragged
  function creep() {
    var h = hold; if (!h || !h.moved || !h.last) return;
    var v = h.box.parentNode, r = v.getBoundingClientRect(), x = h.last.clientX, y = h.last.clientY, l = v.scrollLeft, t = v.scrollTop, z = 45;
    v.scrollLeft += x > r.right - z ? 11 : x < r.left + z ? -11 : 0; v.scrollTop += y > r.bottom - z ? 11 : y < r.top + z ? -11 : 0;
    if (v.scrollLeft !== l || v.scrollTop !== t) moved(h.last);
    requestAnimationFrame(creep);
  }
  document.addEventListener("pointermove", moved);
  function moved(ev) {
    if (!hold) return;
    if (hold.pan) { hold.pan.scrollLeft = hold.l - (ev.clientX - hold.x); hold.pan.scrollTop = hold.t - (ev.clientY - hold.y); return; }
    if (ev.pointerId !== hold.id) return;
    var p = spot(ev, hold.box), dx = p[0] - hold.from[0], dy = p[1] - hold.from[1];
    if (!hold.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    hold.last = ev; if (!hold.moved) { hold.moved = true; requestAnimationFrame(creep); }
    if (hold.port) {
      var l = hold.svg.querySelector(".kps-new"); if (!l) { l = document.createElementNS("http://www.w3.org/2000/svg", "path"); l.setAttribute("class", "kps-e kps-new"); hold.svg.appendChild(l); }
      l.setAttribute("d", "M" + hold.a[0] + " " + hold.a[1] + "L" + p[0] + " " + p[1]); lit(over(ev)); return;
    }
    hold.o[hold.s.id] = [clamp(hold.was[0] + dx), clamp(hold.was[1] + dy)];
    hold.card.style.left = em(hold.o[hold.s.id][0]); hold.card.style.top = em(hold.o[hold.s.id][1]); hold.card.classList.add("kps-move");
    hold.box.querySelector("svg").innerHTML = lines(hold.c, hold.o);
  }
  function clamp(n) { return Math.max(4, Math.min(FAR, Math.round(n))); }
  function end(ev) {
    var h = hold; if (!h) return;
    if (h.pan) { hold = null; return; }
    if (ev.pointerId !== h.id) return;
    var on = h.port && h.moved && ev.type === "pointerup" ? over(ev) : null; hold = null; lit(null);
    if (!h.moved) return;
    stop = true; setTimeout(function () { stop = false; }, 0); // the click that follows a drag
    if (ev.type !== "pointerup") { C.draw(); return; }
    if (h.port) { if (on) { lead(h.s, h.port, on.dataset.kps); C.store(h.c); } C.draw(); return; }
    // the others stay where they are now, too
    h.c.scenes.forEach(function (s) { s.px = clamp(h.o[s.id][0]); s.py = clamp(h.o[s.id][1]); });
    C.store(h.c); C.draw();
  }
  document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
  document.addEventListener("click", function (ev) { if (stop && ev.target.closest && ev.target.closest(".kps-view")) { ev.stopPropagation(); ev.preventDefault(); } stop = false; }, true);
  function tidy(c) { c.scenes.forEach(function (s) { delete s.px; delete s.py; }); at.x = at.y = 0; }
  return { html: html, keep: keep, put: put, show: show, tidy: tidy, rows: rows, places: places, reset: function () { at = { x: 0, y: 0, side: 0, open: "" }; } };
};
