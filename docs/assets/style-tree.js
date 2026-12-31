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

  // an ability's card, or the Form's or capstone's text in a card of its own
  function text(id) {
    var target = document.getElementById(id), card = target && target.closest(".kx-node");
    if (!target || card) return card && copy(card);
    var box = document.createElement("div");
    box.className = "kx-node kx-node--plain";
    box.appendChild(copy(target));
    var lines = id === "form-text" && target.nextElementSibling; // a Form's labelled lines
    if (lines && lines.tagName === "UL") box.appendChild(copy(lines));
    return box;
  }

  function fill(link) {
    var card = text(link.hash.slice(1));
    if (!card) return false;
    pop.textContent = "";
    pop.appendChild(card);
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
  var tall = side && side.querySelector(".ktree-map--tall"), glow = tall && tall.querySelector(".ktree-glow"), spots = tall ? [].slice.call(tall.querySelectorAll(".ktree-node")) : [];
  function each(css, f) { if (tall) tall.querySelectorAll(css).forEach(f); }
  function spot(id) { return spots.find(function (x) { return x.hash === "#" + id; }); }
  // the piece itself where the tree has its outlines, else its box
  function lit(id, name) {
    if (glow) each('[data-for="' + id + '"]', function (x) { x.classList.add(name); });
    else if (spot(id)) spot(id).classList.add(name);
  }
  function dark(name) { each("." + name, function (x) { x.classList.remove(name); }); }
  // an ability, what it needs (solid) and what it opens (dashed), with the ways between them
  function near(id) {
    ["is-near", "is-need", "is-open"].forEach(dark);
    if (!id) return;
    lit(id, "is-near");
    if (!glow) spots.forEach(function (x) {
      var it = x.hash.slice(1), needs = (x.dataset.needs || "").split(" ");
      if (it === id) needs.forEach(function (n) { if (n) lit(n, "is-need"); });
      else if (needs.indexOf(id) >= 0) lit(it, "is-open");
    });
    each('[data-from="' + id + '"]', function (x) { x.classList.add("is-open"); lit(x.dataset.to, "is-open"); });
    each('[data-to="' + id + '"]', function (x) { x.classList.add("is-need"); lit(x.dataset.from, "is-need"); });
  }
  // a tree longer than the window slides, so that what you read or pick is in sight
  function slide(ids) {
    var box = tall.parentElement, over = box.scrollHeight - box.clientHeight;
    var at = ids.map(spot).filter(Boolean).map(function (x) { return x.getBoundingClientRect(); });
    if (over < 4 || !at.length) return;
    var top = Math.min.apply(0, at.map(function (r) { return r.top; })), end = Math.max.apply(0, at.map(function (r) { return r.bottom; })), b = box.getBoundingClientRect();
    if (top >= b.top && end <= b.bottom) return;
    box.scrollTo({ top: box.scrollTop + (top + end) / 2 - b.top - box.clientHeight / 2, behavior: calm() });
  }
  var went = 0;
  function calm() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"; }
  function pick(link, step) {
    var card = cardOf(link);
    unpick();
    if (!card) return;
    card.classList.add("is-picked");
    lit(link.hash.slice(1), "is-picked");
    slide([link.hash.slice(1)]);
    went = Date.now();
    card.scrollIntoView({ block: "center", behavior: calm() });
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
      if (Date.now() - went > 1500) slide(here.ids); // not off the ability just picked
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
  /* Full screen: the large picture in a window of its own. Drag or scroll to move,
     pinch or press + and - to zoom, and pick an ability to read it beside the tree
     (under it on a phone) with what it needs and what it opens marked. */
  function full(open) {
    var box = null, stage, map, panel, z = 1, W = 0, H = 0, at = null, slide = null, moved = false, pinch = null, ours = false, tip;
    var icon = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    function whole() { return Math.min((stage.clientWidth - 24) / W, (stage.clientHeight - 24) / H); }
    // keeps what's under (x, y) where it is
    function zoom(to, x, y) {
      var s = stage.getBoundingClientRect(), r = map.getBoundingClientRect();
      if (x === undefined) { x = s.left + stage.clientWidth / 2; y = s.top + stage.clientHeight / 2; }
      var fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
      z = Math.max(Math.min(whole(), 1), Math.min(to, 2.5));
      map.style.width = W * z + "px";
      r = map.getBoundingClientRect();
      stage.scrollLeft += r.left + fx * r.width - x;
      stage.scrollTop += r.top + fy * r.height - y;
    }
    function node(id) { return map.querySelector('.ktree-node[href="#' + id + '"]'); }
    function show(id, how) {
      var n = node(id), s = stage.getBoundingClientRect(), r = n.getBoundingClientRect();
      if (how !== "smooth" || r.left < s.left || r.right > s.right || r.top < s.top || r.bottom > s.bottom)
        stage.scrollBy({ left: r.left + r.width / 2 - s.left - stage.clientWidth / 2, top: r.top + r.height / 2 - s.top - stage.clientHeight / 2, behavior: how });
    }
    function mark(id) {
      var glow = map.querySelector(".ktree-glow"), needs = {}, opens = {};
      map.querySelectorAll(".ktree-node, .ktree-glow path").forEach(function (x) { x.classList.remove("is-near", "is-need", "is-open"); x.removeAttribute("aria-current"); });
      if (!id) return;
      (node(id).dataset.needs || "").split(" ").forEach(function (n) { if (n) needs[n] = 1; });
      map.querySelectorAll(".ktree-node").forEach(function (n) {
        var it = n.hash.slice(1);
        if ((n.dataset.needs || "").split(" ").indexOf(id) >= 0) opens[it] = 1;
        n.classList.toggle("is-near", it === id);
        n.classList.toggle("is-need", !!needs[it]);
        n.classList.toggle("is-open", !!opens[it]);
      });
      node(id).setAttribute("aria-current", "true");
      if (glow) glow.querySelectorAll("path").forEach(function (p) {
        var d = p.dataset;
        p.classList.toggle("is-near", d.for === id);
        p.classList.toggle("is-need", !!needs[d.for] || d.to === id);
        p.classList.toggle("is-open", !!opens[d.for] || d.from === id);
      });
    }
    function choose(id) {
      var card = id && text(id);
      at = card ? id : null;
      mark(at);
      box.classList.toggle("has-card", !!at);
      panel.textContent = "";
      if (!at) { panel.innerHTML = '<p class="ktree-full__hint">Pick an ability to read it.</p>'; return; }
      panel.appendChild(card);
      var foot = document.createElement("p"), go = document.createElement("a"), x = document.createElement("button");
      foot.className = "ktree-pop__foot";
      go.href = "#" + at;
      go.textContent = "Show on the page";
      go.addEventListener("click", function (e) {
        var id = at;
        e.preventDefault();
        ours = false; // this step in the history becomes the ability's place on the page
        history.replaceState(null, "", "#" + id);
        box.close();
        document.getElementById(id).scrollIntoView();
      });
      x.type = "button";
      x.textContent = "Close";
      x.addEventListener("click", function () { var was = at; choose(); node(was).focus({ preventScroll: true }); });
      foot.append(go, x);
      panel.appendChild(foot);
      panel.scrollTop = 0;
      show(at, calm());
    }
    function build() {
      box = document.createElement("dialog");
      box.className = "ktree-full md-typeset";
      box.setAttribute("aria-label", document.querySelector("h1").textContent.trim() + ": the tree");
      box.innerHTML = '<div class="ktree-full__bar"><b></b><button type="button" data-do="out" title="Zoom out" aria-label="Zoom out">' + icon("M5 12h14") + '</button><button type="button" data-do="in" title="Zoom in" aria-label="Zoom in">' + icon("M5 12h14M12 5v14") +
        '</button><button type="button" data-do="fit">Whole tree</button><button type="button" data-do="close" title="Close" aria-label="Close">' + icon("M6 6l12 12M18 6L6 18") + '</button></div><div class="ktree-full__stage"><div class="ktree-full__pad"></div></div><div class="ktree-full__card" aria-live="polite"></div>';
      box.querySelector("b").textContent = document.querySelector("h1").textContent.trim();
      stage = box.querySelector(".ktree-full__stage");
      panel = box.querySelector(".ktree-full__card");
      map = document.querySelector(".ktree-map--wide").cloneNode(true);
      map.className = "ktree-map";
      W = parseFloat(map.style.getPropertyValue("--w"));
      H = parseFloat(map.style.getPropertyValue("--h"));
      map.style.aspectRatio = W + "/" + H; // its height, before the picture is in
      map.querySelector("img").loading = "eager";
      box.querySelector(".ktree-full__pad").appendChild(map);
      document.body.appendChild(box);
      box.querySelector(".ktree-full__bar").addEventListener("click", function (e) {
        var b = e.target.closest("button"), d = b && b.dataset.do;
        if (d === "in") zoom(z * 1.3);
        if (d === "out") zoom(z / 1.3);
        if (d === "fit") zoom(0);
        if (d === "close") box.close();
      });
      box.addEventListener("keydown", function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "+" || e.key === "=") zoom(z * 1.3);
        else if (e.key === "-") zoom(z / 1.3);
        else if (e.key === "0") zoom(0);
        else if (e.key === " " && e.target.closest(".ktree-node")) { e.preventDefault(); e.target.click(); }
      });
      box.addEventListener("click", function (e) {
        if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); return; } // that was a drag
        var a = e.target.closest(".ktree-node, .kx-node__to");
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        var id = a.hash.slice(1);
        choose(id === at && a.matches(".ktree-node") ? null : id);
      }, true);
      // a mouse drags the tree; a finger scrolls it by itself
      stage.addEventListener("dragstart", function (e) { e.preventDefault(); });
      stage.addEventListener("pointerdown", function (e) {
        moved = false;
        if (e.pointerType === "mouse" && e.button === 0) slide = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop };
      });
      window.addEventListener("pointermove", function (e) {
        if (!slide) return;
        if (!(e.buttons & 1)) { slide = null; box.classList.remove("is-dragged"); return; }
        var dx = e.clientX - slide.x, dy = e.clientY - slide.y;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        box.classList.add("is-dragged");
        stage.scrollLeft = slide.l - dx;
        stage.scrollTop = slide.t - dy;
      });
      window.addEventListener("pointerup", function () {
        slide = null;
        box.classList.remove("is-dragged");
        setTimeout(function () { moved = false; }); // let go outside a node, a drag ends without a click
      });
      stage.addEventListener("wheel", function (e) {
        if (!e.ctrlKey && !e.metaKey) return; // how a trackpad's pinch arrives, too
        e.preventDefault();
        zoom(z * Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) * 0.01), e.clientX, e.clientY);
      }, { passive: false });
      function two(e) {
        var a = e.touches[0], b = e.touches[1];
        return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      }
      stage.addEventListener("touchstart", function (e) { pinch = e.touches.length === 2 ? two(e) : null; }, { passive: true });
      stage.addEventListener("touchmove", function (e) {
        if (!pinch || e.touches.length !== 2) return;
        if (e.cancelable) e.preventDefault();
        var now = two(e);
        stage.scrollLeft -= now.x - pinch.x;
        stage.scrollTop -= now.y - pinch.y;
        zoom(z * now.d / pinch.d, now.x, now.y);
        pinch = now;
      }, { passive: false });
      stage.addEventListener("touchend", function () { pinch = null; });
      window.addEventListener("resize", function () { if (box.open) zoom(z); });
      box.addEventListener("close", function () {
        document.documentElement.classList.remove("ktree-open");
        if (tip) document.body.appendChild(tip);
        if (ours) { ours = false; history.back(); }
        open.focus({ preventScroll: true });
      });
      window.addEventListener("popstate", function () { if (box.open && ours) { ours = false; box.close(); } }); // the phone's Back button
    }
    open.hidden = false;
    open.addEventListener("click", function () {
      if (!box) build();
      tip = document.getElementById("kw-tip"); // only what's in the window shows over it
      if (tip) box.appendChild(tip);
      document.documentElement.classList.add("ktree-open");
      box.showModal();
      history.pushState({ ktree: 1 }, "");
      ours = true;
      choose();
      zoom(Math.max(whole(), 0.6, Math.min(1.1, (stage.clientWidth - 24) / W)));
      show("form-text", "auto");
    });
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
  var expand = document.querySelector(".ktree-expand");
  if (expand && window.HTMLDialogElement) {
    if (side) side.querySelector(".ktree-side__map").appendChild(expand); // beside the picture, and it stays when a long tree slides
    full(expand);
  }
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
