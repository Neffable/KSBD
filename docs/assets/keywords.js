// Says what a game word does when it's pointed at: Sealed, Burst, Vigor, "at Short"...
// Used by the rules pages, both copies of the character creator, and the tutorials in play mode. The meanings come from
// the rules themselves (hooks/keywords.py). A martial style's own word, such as Drift, is
// looked for only where that style is on show: the pages say so with data-kwin, or with their
// title. Flame, Press and the like are underlined once a page. A mouse opens a note by pointing, a keyboard by
// tabbing to the word (in the creator), a finger by tapping it. A word on a button is opened
// by holding a finger on it, because a tap presses the button.
// Test: tools/play-fights/keywords.js
(function () {
  "use strict";
  var src = document.getElementById("ksbd-keywords"); if (!src) return;
  var LIST = JSON.parse(src.textContent), BY = {}, GEAR = {}, all = [], near = [];
  LIST.forEach(function (k, i) {
    k.i = i;
    if (k.c === "gear") { GEAR[k.w[0]] = k; return; } // only on a weapon's line: see gear()
    k.w.forEach(function (w) { if (!BY[w]) { BY[w] = []; (k.k === "distance" ? near : all).push(w); } BY[w].push(k); });
  });
  function longest(a, b) { return b.length - a.length; }
  // Close, Short and the rest are everyday words, so they count only after "at", "within"...
  var FIND = new RegExp("(^|[^\\w-])(?:((?:at|to|from|beyond|past|within|reach|reaches|reached|or) )(" + near.sort(longest).join("|") + ")|(" + all.sort(longest).join("|") + "))(?![\\w-])", "g");
  // "Glittering Guard", "Scatter the Field" and "Guard Up" are names, not the words in them. A status is always itself.
  var OPENS = /(?:^|[^\w'’-])([A-Z][\w'’-]*) (?:the )?$/, PLAIN = /^(?:Its|Your|A|An|Each|Every|No|While|At|In|As|If|When|Max)$/;
  function known(w) { return BY[w] && !BY[w][0].in && BY[w][0].k !== "distance"; } // "Unarmed Strikes" are two words, not a name
  function named(k, w, before, after) {
    if (k.k === "distance") return /^ (?!Strikes?\b|Press)[A-Z]/.test(after);
    if (k.k === "status" || k.n === "Declared") return false;
    if (/^[a-z]/.test(w)) return false;
    if (w === "Thrown" && /^ to /.test(after)) return true; // "Thrown to Short" says what's done with it
    var m = OPENS.exec(before), n = /^ ([A-Z][a-z][\w-]*)/.exec(after);
    return !!(m && !PLAIN.test(m[1]) && !known(m[1])) || !!(n && !known(n[1]));
  }
  // which meaning a word has here: on a badge what the badge says, then the style's own, then everyone's
  function meaning(w, badge, scope) {
    var l = BY[w], i;
    if (badge) for (i = 0; i < l.length; i++) if (l[i].c === badge) return l[i];
    for (i = 0; i < l.length; i++) if (l[i].in && l[i].in === scope) return l[i];
    for (i = 0; i < l.length; i++) if (!l[i].in && !l[i].c) return l[i];
    return null;
  }
  function visible(el) { return el.getClientRects().length > 0; }

  // a coach puts the word it is teaching in bold, so there it counts
  var LEAVE = "a, b:not(.kc-coach b, .kp-coach b, .ki-card b), strong, em, i, h1, h2, h3, h4, h5, h6, th, code, pre, svg, script, style, textarea, select, summary, .kw, .kc-sheet, .kc-mapin, .kc-steps, .kc-btn, .kc-switch, .kc-node-n, .kc-node-u, .headerlink, .admonition-title";
  var BLOCK = "p, ul, ol, td, dd, button, div", CREATOR = document.getElementById("ksbd-creator");

  // underline each word once in every paragraph, list, table cell or button under `el`
  function mark(el) {
    if (!el.isConnected || el.closest(LEAVE)) return;
    var title = document.querySelector("h1"), page = !CREATOR && title ? title.textContent.trim() : "", once = {}; // a style's own page is headed with its name
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : n.matches(LEAVE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    } });
    var texts = [], n; while ((n = walk.nextNode())) texts.push(n);
    var block = null, seen = {};
    texts.forEach(function (t) {
      var s = t.data, at = 0, m, frag = null, q = t.parentNode, b = q.closest(BLOCK), home = CREATOR && q.closest("[data-kwin]"), where = home ? home.getAttribute("data-kwin") : page;
      var badge = q.closest(".kc-type, .kc-keytag") ? "type" : q.closest(".kc-slotb") ? "slot" : q.closest(".kx-need") ? "need" : "";
      if (b !== block) { block = b; seen = {}; }
      FIND.lastIndex = 0;
      while ((m = FIND.exec(s))) {
        var w = m[3] || m[4], k = meaning(w, badge, where), from = m.index + m[0].length - w.length, to = from + w.length;
        if (!k || seen[k.i] || !badge && named(k, w, s.slice(0, from), s.slice(to))) continue;
        if (k.one) {
          if (once[k.i] || !visible(q)) continue;
          var there = document.querySelectorAll('.kw[data-ki="' + k.i + '"]'), j = 0;
          while (j < there.length && !visible(there[j])) j++;
          once[k.i] = 1; if (j < there.length) continue;
        }
        seen[k.i] = 1; frag = frag || document.createDocumentFragment();
        if (from > at) frag.appendChild(document.createTextNode(s.slice(at, from)));
        var e = wrap(w, k);
        if (CREATOR && !t.parentNode.closest("button, label")) e.tabIndex = 0;
        frag.appendChild(e); at = to;
      }
      if (frag) { if (at < s.length) frag.appendChild(document.createTextNode(s.slice(at))); t.parentNode.replaceChild(frag, t); }
    });
  }

  // A weapon's line in the app's shop and bags, "Medium, ranged. +1 to hit... Gun, Flame", and an item's colour:
  // there Medium is a size and Flame a tag, whatever they are in a sentence. Each word once
  var LABEL = new RegExp("(^|[^\\w-])(" + Object.keys(GEAR).sort(longest).join("|") + ")(?![\\w-]| armour)", "g");
  function gear(el) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = [], seen = {}, n; while ((n = walk.nextNode())) texts.push(n);
    texts.forEach(function (t) {
      if (t.parentNode.closest(".kw")) return;
      var s = t.data, at = 0, m, frag = document.createDocumentFragment(); LABEL.lastIndex = 0;
      while ((m = LABEL.exec(s))) {
        var w = m[2], from = m.index + m[1].length, k = GEAR[w]; if (seen[w]) continue; seen[w] = 1;
        frag.appendChild(document.createTextNode(s.slice(at, from))); frag.appendChild(wrap(w, k)); at = from + w.length;
      }
      if (at) { frag.appendChild(document.createTextNode(s.slice(at))); t.parentNode.replaceChild(frag, t); }
    });
  }
  function wrap(w, k) {
    var e = document.createElement("key-word"); e.className = "kw"; // not a span: styles for the spans around it would catch it
    e.textContent = w; e.setAttribute("data-kw", w); e.setAttribute("data-ki", k.i); return e;
  }

  // ------------------------------------------------------------ the note
  var tip = document.createElement("div"), on = null, was = null, hold = null, held = false, touch = false, tabbed = false;
  tip.className = "kw-tip"; tip.id = "kw-tip"; tip.hidden = true; tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  function line(cls, text) { var p = document.createElement("p"); p.className = cls; p.textContent = text; tip.appendChild(p); }
  function show(el) {
    if (on === el) return;
    hide();
    var k = LIST[+el.getAttribute("data-ki")]; on = el;
    tip.textContent = ""; line("kw-tip-n", k.n); line("", k.t); if (k.a) line("kw-tip-a", k.a); if (k.l) line("kw-tip-l", k.l);
    el.setAttribute("aria-describedby", "kw-tip"); el.classList.add("on");
    // the browser's own note for the button it's on would cover this one
    was = el.closest("[title]"); if (was) { was = [was, was.title]; was[0].removeAttribute("title"); }
    tip.hidden = false; gone.observe(document.body, { childList: true, subtree: true });
    var r = el.getClientRects()[0] || el.getBoundingClientRect(), W = document.documentElement.clientWidth, w = tip.offsetWidth, h = tip.offsetHeight;
    var top = r.top - h - 8; if (top < 8) top = Math.min(window.innerHeight - h - 8, r.bottom + 8);
    tip.style.left = Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = top + "px";
  }
  // the page was drawn again under it
  var gone = new MutationObserver(function () { if (on && !on.isConnected) hide(); });
  function hide() {
    clearTimeout(hold); gone.disconnect();
    if (!on) return;
    on.removeAttribute("aria-describedby"); on.classList.remove("on");
    if (was) was[0].title = was[1];
    on = was = null; tip.hidden = true;
  }
  function word(ev) { return ev.target.closest ? ev.target.closest(".kw") : null; }
  document.addEventListener("pointerover", function (ev) { var el = word(ev); if (el && ev.pointerType !== "touch") show(el); });
  document.addEventListener("pointerout", function (ev) { if (ev.pointerType !== "touch" && word(ev)) hide(); });
  document.addEventListener("pointerdown", function (ev) {
    var el = word(ev); touch = ev.pointerType === "touch"; held = tabbed = false;
    if (touch && on && el !== on) hide();
    if (touch && el && el.closest("button, label")) hold = setTimeout(function () { held = true; show(el); }, 450);
  }, true);
  ["pointerup", "pointercancel"].forEach(function (t) { document.addEventListener(t, function () { clearTimeout(hold); }, true); });
  document.addEventListener("contextmenu", function (ev) { if (touch && word(ev)) ev.preventDefault(); });
  document.addEventListener("click", function (ev) {
    if (held) { held = false; ev.preventDefault(); ev.stopPropagation(); return; } // the finger was held to read, not to press
    var el = word(ev); if (!el || !touch || el.closest("button, label")) return;
    if (on === el) hide(); else show(el);
  }, true);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") hide(); else if (ev.key === "Tab") tabbed = true; }, true);
  document.addEventListener("focusin", function (ev) { var el = word(ev); if (el && tabbed) show(el); });
  document.addEventListener("focusout", function (ev) { if (word(ev) && tabbed) hide(); });
  window.addEventListener("scroll", hide, { passive: true, capture: true });
  window.addEventListener("resize", hide);

  // ------------------------------------------------------------ where the words are
  // play mode asks for its notes itself, card by card
  if (document.getElementById("ksbd-play")) { window.KSBDWords = { mark: function (el) { if (on && !on.isConnected) hide(); mark(el); }, gear: gear }; return; }
  if (!CREATOR) { var page = document.querySelector(".md-content"); if (page) mark(page); return; }
  mark(CREATOR);
  // the creator draws its panels again after every choice
  var watch = new MutationObserver(function (list) {
    if (on && !on.isConnected) hide();
    list.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) mark(n); }); });
    watch.takeRecords(); // the underlines just added
  });
  watch.observe(CREATOR, { childList: true, subtree: true });
})();
