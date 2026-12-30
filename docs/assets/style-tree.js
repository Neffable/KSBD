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
  document.querySelectorAll(".ktree-map .ktree-node").forEach(function (link) {
    link.setAttribute("role", "button");
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("keydown", function (e) {
      if (e.key === " ") { e.preventDefault(); link.click(); }
    });
    link.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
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
