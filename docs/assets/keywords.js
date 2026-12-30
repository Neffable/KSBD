// Says what a game word does when it's pointed at: Sealed, Burst, Vigor, "at Short"...
// Used by the rules pages and both copies of the character creator. The meanings come from
// the rules' own tables (hooks/keywords.py). A mouse opens a note by pointing, a keyboard by
// tabbing to the word (in the creator), a finger by tapping it. A word on a button is opened
// by holding a finger on it, because a tap presses the button.
// Test: tools/play-fights/keywords.js
(function () {
  "use strict";
  var src = document.getElementById("ksbd-keywords"); if (!src) return;
  var LIST = JSON.parse(src.textContent), BY = {}, all = [], near = [];
  LIST.forEach(function (k) { k.w.forEach(function (w) { BY[w] = k; (k.k === "distance" ? near : all).push(w); }); });
  function longest(a, b) { return b.length - a.length; }
  // Close, Short and the rest are everyday words, so they count only after "at", "within"...
  var FIND = new RegExp("(^|[^\\w-])(?:((?:at|to|from|beyond|past|within|reach|reaches|reached|or) )(" + near.sort(longest).join("|") + ")|(" + all.sort(longest).join("|") + "))(?![\\w-])", "g");
  // "Glittering Guard", "Scatter the Field" and "Guard Up" are names, not the words in them. A status is always itself.
  var OPENS = /(?:^|[^\w'’-])([A-Z][\w'’-]*) (?:the )?$/, PLAIN = /^(?:Its|Your|A|An|Each|Every|No|While|At|In|As|If|When|Max)$/;
  function named(k, before, after) {
    if (k.k === "distance") return /^ (?!Strikes?\b|Press)[A-Z]/.test(after);
    if (k.k === "status" || k.n === "Declared") return false;
    var m = OPENS.exec(before);
    return !!(m && !PLAIN.test(m[1])) || /^ [A-Z][a-z]/.test(after);
  }

  var LEAVE = "a, b, strong, em, i, h1, h2, h3, h4, h5, h6, th, code, pre, svg, script, style, textarea, select, summary, .kw, .kc-sheet, .kc-type, .kx-need, .kc-mapin, .kc-steps, .headerlink, .admonition-title";
  var BLOCK = "p, li, td, dd, button, div", CREATOR = document.getElementById("ksbd-creator");

  // underline each word once in every paragraph, table cell or button under `el`
  function mark(el) {
    if (!el.isConnected || el.closest(LEAVE)) return;
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : n.matches(LEAVE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    } });
    var texts = [], n; while ((n = walk.nextNode())) texts.push(n);
    var block = null, seen = {};
    texts.forEach(function (t) {
      var s = t.data, at = 0, m, frag = null, b = t.parentNode.closest(BLOCK);
      if (b !== block) { block = b; seen = {}; }
      FIND.lastIndex = 0;
      while ((m = FIND.exec(s))) {
        var w = m[3] || m[4], k = BY[w], from = m.index + m[0].length - w.length, to = from + w.length;
        if (seen[k.n] || named(k, s.slice(0, from), s.slice(to))) continue;
        seen[k.n] = 1; frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(s.slice(at, from)));
        var e = document.createElement("key-word"); e.className = "kw"; // not a span: styles for the spans around it would catch it
        e.textContent = w; e.setAttribute("data-kw", w);
        if (CREATOR && !t.parentNode.closest("button, label")) e.tabIndex = 0;
        frag.appendChild(e); at = to;
      }
      if (frag) { frag.appendChild(document.createTextNode(s.slice(at))); t.parentNode.replaceChild(frag, t); }
    });
  }

  // ------------------------------------------------------------ the note
  var tip = document.createElement("div"), on = null, was = null, hold = null, held = false, touch = false, tabbed = false;
  tip.className = "kw-tip"; tip.id = "kw-tip"; tip.hidden = true; tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  function line(cls, text) { var p = document.createElement("p"); p.className = cls; p.textContent = text; tip.appendChild(p); }
  function show(el) {
    if (on === el) return;
    hide();
    var k = BY[el.getAttribute("data-kw")]; on = el;
    tip.textContent = ""; line("kw-tip-n", k.n); line("", k.t); if (k.l) line("kw-tip-l", k.l);
    el.setAttribute("aria-describedby", "kw-tip"); el.classList.add("on");
    // the browser's own note for the button it's on would cover this one
    was = el.closest("[title]"); if (was) { was = [was, was.title]; was[0].removeAttribute("title"); }
    tip.hidden = false;
    var r = el.getClientRects()[0] || el.getBoundingClientRect(), W = document.documentElement.clientWidth, w = tip.offsetWidth, h = tip.offsetHeight;
    var top = r.top - h - 8; if (top < 8) top = Math.min(window.innerHeight - h - 8, r.bottom + 8);
    tip.style.left = Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = top + "px";
  }
  function hide() {
    clearTimeout(hold);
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
