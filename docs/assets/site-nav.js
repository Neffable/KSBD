/* The bottom bar and full-screen page lists on phones and tablets
   (overrides/partials/phone-nav.html). An open list is a step in the browser's
   history, so the phone's Back button goes up a list, then closes it. */
(function () {
  "use strict";
  var root = document.documentElement;
  var sheet = document.getElementById("kx-sheet");
  var bar = document.getElementById("kx-bar");
  if (!sheet || !bar) return;
  var small = window.matchMedia("(max-width: 76.2344em)");
  var behind = document.querySelectorAll(".md-header, .md-container");
  var opener = null;
  var current = null;

  function list(id) {
    return id ? sheet.querySelector('[data-list="' + id + '"]') : null;
  }

  function show(id) {
    var el = small.matches ? list(id) : null;
    if (!el) id = null;
    if (id === current) return;
    var was = current;
    current = id;
    sheet.querySelectorAll("[data-list]").forEach(function (l) { l.hidden = l !== el; });
    sheet.hidden = !el;
    root.classList.toggle("kx-listing", !!el);
    behind.forEach(function (b) { b.inert = !!el; });
    bar.querySelectorAll("[data-open]").forEach(function (b) {
      b.setAttribute("aria-expanded", String(!!id && top(id) === b.dataset.open));
    });
    if (el) {
      root.classList.remove("kx-away");
      sheet.setAttribute("aria-labelledby", el.getAttribute("aria-labelledby"));
      el.querySelector("h2").focus({ preventScroll: true });
    } else if (was && opener) {
      opener.focus({ preventScroll: true });
      opener = null;
    }
  }

  // which bar button a list belongs to: "lore-9" is under Lore, "dev" under Rules
  function top(id) {
    var first = id.split("-")[0];
    return first === "dev" ? "rules" : first;
  }

  function depth() { return (history.state && history.state.kxDepth) || 0; }

  function open(id) {
    history.pushState({ kxList: id, kxDepth: depth() + 1 }, "");
    show(id);
  }

  function close() {
    var n = depth();
    if (n) history.go(-n); // popstate closes it
    else show(null);
  }

  window.addEventListener("popstate", function (e) {
    show((e.state && e.state.kxList) || null);
  });
  // back from a page picked in a list: the list is still where it was
  if (history.state && history.state.kxList) show(history.state.kxList);
  small.addEventListener("change", function () {
    if (!small.matches && current) close();
  });

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!small.matches || !e.target.closest) return;
    var hit = e.target.closest("[data-open], [data-back], [data-close]");
    if (hit && hit.dataset.open && list(hit.dataset.open)) {
      e.preventDefault();
      var id = hit.dataset.open;
      if (id === current) return close();
      if (!current) opener = hit;
      return open(id);
    }
    if (hit && sheet.contains(hit)) {
      if ("close" in hit.dataset) return close();
      if (depth() > 1) return history.back();
      return open(hit.dataset.back);
    }
    var link = e.target.closest('#kx-sheet [data-list="toc"] a');
    if (link) {
      // the list's own history step becomes the page again, then the heading's
      e.preventDefault();
      opener = null;
      history.replaceState(null, "");
      show(null);
      location.hash = link.getAttribute("href");
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && current) { e.preventDefault(); close(); }
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#kx-bar label")) {
      e.preventDefault();
      e.target.click();
    }
  });

  // Search opens over the page, so an open list closes first
  document.getElementById("__search").addEventListener("change", function (e) {
    if (e.target.checked && current) {
      opener = null;
      history.replaceState(null, "");
      show(null);
    }
  });

  // Down the page hides the bar, up brings it back, and so does the page's end
  var last = window.scrollY;
  window.addEventListener("scroll", function () {
    if (current) return;
    var y = Math.max(0, window.scrollY);
    var end = root.scrollHeight - window.innerHeight - y < 40;
    if (y < 60 || end) root.classList.remove("kx-away");
    else if (Math.abs(y - last) < 8) return;
    else root.classList.toggle("kx-away", y > last);
    last = y;
  }, { passive: true });
})();
