/* Martial style pages: picking a node in the tree diagram opens its text beside
   it. The links come from hooks/style_pages.py and point at the node's card
   further down the page, which is where the text is copied from. Without the
   popover API the links simply jump there. */
(function () {
  "use strict";
  // a tree with a shape of its own has two pictures, one of them hidden
  var maps = document.querySelectorAll(".ktree-map"), map = maps[0];
  if (!map || !HTMLElement.prototype.showPopover) return;

  var pop = document.createElement("div");
  pop.className = "ktree-pop md-typeset";
  pop.popover = "auto"; // closes on Escape and on a click anywhere else
  pop.tabIndex = -1;
  pop.setAttribute("role", "dialog");
  document.body.appendChild(pop);

  var current = null;   // the link whose text is showing
  var pressed = null;   // the link that was showing when the pointer went down
  var width = 0, slid = 0; // page width and sideways scroll when it opened

  function copy(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll(".headerlink").forEach(function (x) { x.remove(); });
    c.removeAttribute("id");
    c.querySelectorAll("[id]").forEach(function (x) { x.removeAttribute("id"); });
    return c;
  }

  function fill(link) {
    var target = document.getElementById(link.hash.slice(1));
    if (!target) return false;
    var card = target.closest(".kx-node");
    pop.textContent = "";
    if (card) {
      pop.appendChild(copy(card));
    } else {
      var box = document.createElement("div");
      box.className = "kx-node kx-node--plain";
      box.appendChild(copy(target));
      pop.appendChild(box);
    }
    var foot = document.createElement("p");
    foot.className = "ktree-pop__foot";
    var go = document.createElement("a");
    go.href = link.hash;
    go.textContent = "Show on the page";
    go.addEventListener("click", function () { pop.hidePopover(); });
    var close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.addEventListener("click", function () { pop.hidePopover(); });
    foot.append(go, close);
    pop.appendChild(foot);
    pop.setAttribute("aria-label", link.getAttribute("aria-label"));
    return true;
  }

  /* In the empty margin right of the tree if the screen is wide enough, so it
     covers nothing. Else under the node, else over it: never on the nodes
     beside it, which are the ones you'd pick next. */
  function place(link) {
    pop.style.maxWidth = "";
    var n = link.getBoundingClientRect(), m = map.getBoundingClientRect(), gap = 8, edge = 10;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var head = document.querySelector(".md-header");
    var top = (head ? head.getBoundingClientRect().bottom : 0) + edge;
    var side = Math.max(m.right, map.closest("article").getBoundingClientRect().right) + 2 * gap;
    var room = vw - edge - side;
    if (room >= 260) pop.style.maxWidth = room + "px";
    var w = pop.offsetWidth, h = pop.offsetHeight, x, y;
    if (room >= 260) { x = side; y = n.top; }
    else { x = n.left; y = n.bottom + gap + h <= vh - edge || n.top - gap - h < top ? n.bottom + gap : n.top - gap - h; }
    x = Math.max(edge, Math.min(x, vw - edge - w));
    y = Math.max(top, Math.min(y, vh - edge - h));
    pop.style.left = x + window.scrollX + "px";
    pop.style.top = y + window.scrollY + "px";
    width = vw;
    slid = map.parentElement.scrollLeft;
  }

  pop.addEventListener("toggle", function (e) {
    if (e.newState === "closed" && current && !pop.matches(":popover-open")) {
      current.removeAttribute("aria-expanded");
      current = null;
    }
  });
  maps.forEach(function (m) {
    m.addEventListener("pointerdown", function (e) {
      var link = e.target.closest(".ktree-node");
      pressed = link && link === current ? link : null;
    }, true);
  });
  /* Beside the text (.ktree-side on a wide screen) the tree is a map of the page:
     picking a node goes to its card and marks both, and pointing at a card
     marks its node. No popup, since the card is already there to read. */
  var side = document.querySelector(".ktree-side"), wide = window.matchMedia("(min-width: 76.25em)");
  function beside() { return !!side && wide.matches; }
  function cardOf(link) { var t = document.getElementById(link.hash.slice(1)); return t && (t.closest(".kx-node") || t); }
  var links = document.querySelectorAll(".ktree-map .ktree-node");
  function roles() {
    links.forEach(function (link) {
      if (beside()) { link.removeAttribute("role"); link.removeAttribute("aria-haspopup"); }
      else { link.setAttribute("role", "button"); link.setAttribute("aria-haspopup", "dialog"); }
    });
  }
  function unpick() {
    document.querySelectorAll(".is-picked").forEach(function (x) { x.classList.remove("is-picked"); });
  }
  var glow = side && side.querySelector(".ktree-glow");
  function each(css, f) { if (glow) glow.querySelectorAll(css).forEach(f); }
  function lit(id, name) { each('[data-for="' + id + '"]', function (x) { x.classList.add(name); }); }
  function dark(name) { each("." + name, function (x) { x.classList.remove(name); }); }
  // an ability, what it needs (solid) and what it opens (dashed), with the ways between them
  function near(id) {
    ["is-near", "is-need", "is-open"].forEach(dark);
    if (!id) return;
    lit(id, "is-near");
    each('[data-from="' + id + '"]', function (x) { x.classList.add("is-open"); lit(x.dataset.to, "is-open"); });
    each('[data-to="' + id + '"]', function (x) { x.classList.add("is-need"); lit(x.dataset.from, "is-need"); });
  }
  function pick(link, step) {
    var card = cardOf(link);
    unpick();
    if (!card) return;
    card.classList.add("is-picked");
    lit(link.hash.slice(1), "is-picked");
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    history[step ? "pushState" : "replaceState"](null, "", link.hash); // Back returns from a "Needs" link
  }
  // The row of the tree you're reading glows: the last heading above the middle of the window
  function follow() {
    var parts = [], waiting = false, now = null;
    side.querySelectorAll("h2").forEach(function (h) {
      if (h.closest(".ktree-side__map")) return;
      var ids = [], el = h;
      while ((el = el.nextElementSibling) && el.tagName !== "H2") {
        if (/^(form|capstone)-text$/.test(el.id)) ids.push(el.id);
        el.querySelectorAll(".kx-node h3").forEach(function (x) { ids.push(x.id); });
      }
      parts.push({ head: h, ids: ids });
    });
    function look() {
      waiting = false;
      if (!beside()) return;
      var root = document.documentElement, here = parts[0];
      parts.forEach(function (p) { if (p.head.getBoundingClientRect().top < innerHeight * 0.45) here = p; });
      if (innerHeight + scrollY >= root.scrollHeight - 4) here = parts[parts.length - 1];
      if (here === now) return;
      now = here;
      dark("is-row");
      here.ids.forEach(function (id) { lit(id, "is-row"); });
    }
    function soon() { if (!waiting) { waiting = true; requestAnimationFrame(look); } }
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    look();
  }
  // The bar over the text: the site's menu, and the list of styles
  function hop() {
    var menu = document.querySelector(".kx-hop__menu"), all = document.querySelector(".kx-hop__all");
    if (menu) menu.addEventListener("click", function () {
      var open = document.documentElement.classList.toggle("kx-menu");
      menu.setAttribute("aria-expanded", String(open));
      window.dispatchEvent(new Event("resize")); // the theme measures the menu's height
    });
    document.addEventListener("click", function (e) { if (!all.contains(e.target)) all.open = false; });
    all.addEventListener("keydown", function (e) { if (e.key === "Escape" && all.open) { all.open = false; all.querySelector("summary").focus(); } });
    all.addEventListener("toggle", function () { var on = all.querySelector("[aria-current]"); if (all.open && on) on.parentNode.scrollTop = on.offsetTop - 80; });
  }
  // in the popup, what an ability needs opens that one's popup
  pop.addEventListener("click", function (e) {
    var a = e.target.closest(".kx-node__to");
    var to = a && [].find.call(links, function (x) { return x.hash === a.hash && x.offsetParent; });
    if (to) { e.preventDefault(); to.click(); }
  });
  roles();
  if (side) {
    wide.addEventListener("change", function () { unpick(); if (pop.matches(":popover-open")) pop.hidePopover(); roles(); });
    links.forEach(function (link) {
      var card = cardOf(link);
      if (!card) return;
      var id = link.hash.slice(1);
      [card, link].forEach(function (el) {
        ["pointerenter", "focusin"].forEach(function (on) { el.addEventListener(on, function () { if (beside()) near(id); }); });
        ["pointerleave", "focusout"].forEach(function (off) { el.addEventListener(off, function () { near(); }); });
      });
    });
    side.querySelectorAll(".kx-node__to").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (!beside() || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        near();
        pick(a, true);
      });
    });
    follow();
  }
  hop();
  links.forEach(function (link) {
    link.addEventListener("keydown", function (e) {
      if (e.key === " ") { e.preventDefault(); link.click(); }
    });
    link.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (beside()) { pick(link); return; }
      var again = pressed === link;
      pressed = null;
      if (again) { if (pop.matches(":popover-open")) pop.hidePopover(); return; }
      if (pop.matches(":popover-open")) pop.hidePopover();
      if (current) current.removeAttribute("aria-expanded");
      if (!fill(link)) { location.hash = link.hash; return; }
      current = link;
      map = link.closest(".ktree-map");
      link.setAttribute("aria-expanded", "true");
      pop.showPopover();
      place(link);
      pop.focus({ preventScroll: true }); // Escape then returns to the node
    });
  });
  // Close when the popup would be left pointing at nothing: the page changes
  // width (not height, which a phone's address bar changes), or the tree slides.
  function hideIf(moved) { if (moved && pop.matches(":popover-open")) pop.hidePopover(); }
  window.addEventListener("resize", function () { hideIf(document.documentElement.clientWidth !== width); });
  map.parentElement.addEventListener("scroll", function () { hideIf(Math.abs(map.parentElement.scrollLeft - slid) > 40); });
})();
