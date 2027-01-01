/* KSBD play mode: what the game master keeps for a campaign, and their screen.
 *
 * Loaded before play-campaign.js, which calls KSBDGm(api, C). C is what this needs of the campaign.
 *
 * The binder: campaign.pages = [{ id: "b1", k: a KIND, title, tag (a few words), text (what
 * players see once it's shown), gm (never shown), to: [pages it's linked to], at: [scenes],
 * done (a thread that's tied up), pic }]. A run has a copy, and what's changed while
 * playing goes back to the campaign too (C.savePages), so the binder outlives the run. Shown pages
 * are in run.shown as "p_" + id, with the handouts. Links work from both ends, but only one
 * page keeps each.
 * It's drawn in three places: the campaign's editor, the game master's screen, and a panel
 * over a fight (fly), which is outside #ksbd-play so that the fight's redraws leave
 * what's being typed alone.
 *
 * The game master's screen (run.gmv) is the story step with the party on top, the scene
 * on the left and the binder on the right. On a phone they are tabs (UI.gmTab).
 *
 * The recap: play-campaign.js notes what happens in run.log = [{ t, k: "scene" | "act", x, a }],
 * and draft() turns what's new since run.told into a page of session notes.
 */
window.KSBDGm = function (api, C) {
  "use strict";
  var UI = api.UI, HEROES = api.HEROES, NET = api.NET, PICS = window.KSBDPics, esc = api.esc, btn = C.btn, opt = C.opt, line = C.line;
  var KIND = { person: ["People", "person"], place: ["Places", "place"], faction: ["Factions", "faction"], thread: ["Threads", "thread"], note: ["Notes", "note"] };
  var MAXPAGES = 150, MAXBODY = 4000, MAXLINKS = 24, MAXLOG = 300;
  var B = { k: "person", id: "", q: "", edit: false, sure: "", err: "" }, late = null, fly = null;

  // ------------------------------------------------------------ pages, checked
  function body(s) { return String(s === undefined || s === null ? "" : s).replace(/[<>]/g, "").replace(/\r/g, "").slice(0, MAXBODY); }
  function cleanPages(list, scenes) {
    var ids = {}, n = 1, l = (Array.isArray(list) ? list : []).filter(C.isObj).slice(0, MAXPAGES).map(function (p, i, all) {
      var id = /^b\d{1,4}$/.test(p.id) && !ids[p.id] ? p.id : "";
      while (!id) { if (!ids["b" + n] && !all.some(function (x) { return x.id === "b" + n; })) id = "b" + n; n++; }
      ids[id] = 1;
      var o = { id: id, k: C.has(KIND, p.k) ? p.k : "note", title: line(p.title, 80), tag: line(p.tag, 120), text: body(p.text), gm: body(p.gm), to: p.to, at: p.at };
      if (p.done === true) o.done = true;
      if (PICS.ok(p.pic)) o.pic = p.pic;
      return o;
    });
    function known(x, own) { return (Array.isArray(x) ? x : []).filter(function (id, i) { return id !== own && x.indexOf(id) === i && C.has(ids, id); }).slice(0, MAXLINKS); }
    l.forEach(function (p) { p.to = known(p.to, p.id); p.at = (Array.isArray(p.at) ? p.at : []).filter(function (id, i, a) { return a.indexOf(id) === i && scenes.some(function (s) { return s.id === id; }); }).slice(0, MAXLINKS); });
    return l;
  }
  function cleanLog(l) { return (Array.isArray(l) ? l : []).filter(C.isObj).slice(-MAXLOG).map(function (e) { var o = { t: +e.t || 0, k: e.k === "scene" ? "scene" : "act", x: line(e.x, 300) }; if (/^\w{1,40}$/.test(e.a)) o.a = e.a; return o; }); }

  // ------------------------------------------------------------ the binder
  function owner() { return C.editing() || C.run(); }
  function pages() { var o = owner(); return o ? o.pages || (o.pages = []) : []; }
  function page(id) { return pages().filter(function (p) { return p.id === id; })[0]; }
  function name(p) { return p.title || "Unnamed " + KIND[p.k][1]; }
  function shown(p) { var r = !C.editing() && C.run(); return !!r && (r.shown || []).indexOf("p_" + p.id) >= 0; }
  // typing is saved once it pauses, and before the page goes away
  function save(now) { clearTimeout(late); late = null; if (now) C.savePages(); else late = setTimeout(function () { save(true); }, 350); }
  function flush() { if (late) save(true); }
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
  function linked(p) { return pages().filter(function (x) { return x !== p && (p.to.indexOf(x.id) >= 0 || x.to.indexOf(p.id) >= 0); }); }
  function names(p, text) {
    var t = p.title, i = t.length < 3 ? -1 : text.indexOf(t);
    for (; i >= 0; i = text.indexOf(t, i + 1)) if (!/[\wÀ-ɏ]/.test((text[i - 1] || " ") + (text[i + t.length] || " "))) return true;
    return false;
  }
  // the pages for a scene: those linked to it, and those it names
  function forScene(s, q) { var t = [s.title, s.text, s.gm].concat(q ? [q.title, q.text, q.gm] : []).join("\n"); return pages().filter(function (p) { return p.at.indexOf(s.id) >= 0 || names(p, t); }); }
  function link(p) { return '<button type="button" class="kpg-link" data-gm="page" data-id="' + p.id + '">' + esc(name(p)) + "</button>"; }
  function found() {
    var q = B.q.trim().toLowerCase();
    return pages().filter(function (p) { return q ? [p.title, p.tag, p.text, p.gm].join("\n").toLowerCase().indexOf(q) >= 0 : p.k === B.k; })
      .sort(function (a, b) { return B.k === "note" && !q ? +b.id.slice(1) - +a.id.slice(1) : !!a.done - !!b.done || name(a).localeCompare(name(b)); });
  }
  function listHtml() {
    var l = found();
    return (l.length ? l.map(function (p) {
      var sub = [B.q.trim() ? KIND[p.k][0] : "", p.tag, p.done ? "Tied up" : "", shown(p) ? "Shown to the players" : ""].filter(Boolean).join(" · ");
      return '<button type="button" class="kpg-it' + (p.id === B.id ? " kp-on" : "") + (p.done ? " kpg-done" : "") + '" data-gm="page" data-id="' + p.id + '"' + (p.id === B.id ? ' aria-current="true"' : "") + "><b>" + esc(name(p)) + "</b><small>" + esc(sub) + "</small></button>";
    }).join("") : '<p class="kp-hint">' + (B.q.trim() ? "Nothing matches." : { person: "Nobody yet. Add the people the players will meet.", place: "No places yet.", faction: "No factions yet.", thread: "No threads yet. A thread is a question the story still has to answer, or a promise somebody made.", note: "No notes yet." }[B.k]) + "</p>") +
      (pages().length < MAXPAGES ? "<p>" + btn('data-gm="new"', "+ New " + KIND[B.k][1]) + "</p>" : '<p class="kp-hint">The binder is full: ' + MAXPAGES + " pages.</p>");
  }
  function linksHtml(p, edit) {
    var o = owner(), at = p.at.map(function (id) { return o.scenes.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean), l = linked(p);
    function x(kind, id, nm) { return edit ? '<button type="button" class="kpg-x" data-gm="unlink" data-id="' + kind + ":" + id + '" aria-label="Unlink ' + esc(nm) + '">✕</button>' : ""; }
    return (l.length || at.length ? '<p class="kpg-links"><b>Linked:</b> ' + l.map(function (y) { return "<span>" + link(y) + x("p", y.id, name(y)) + "</span>"; }).concat(at.map(function (s) { return "<span>" + (C.editing() ? '<button type="button" class="kpg-link" data-gm="scene" data-id="' + s.id + '">' + esc(C.label(s)) + "</button>" : esc(C.label(s))) + " <small>scene</small>" + x("s", s.id, C.label(s)) + "</span>"; })).join(" ") + "</p>" : "");
  }
  function viewHtml(p) {
    var on = shown(p), run = !C.editing() && C.run(), empty = !p.text && !p.gm && !p.pic;
    return '<button type="button" class="kp-btn kp-sm kpg-back" data-gm="shut">‹ ' + KIND[B.k][0] + '</button><h3 class="kpg-h">' + esc(name(p)) + "</h3>" + (p.tag ? '<p class="kp-hint">' + esc(p.tag) + "</p>" : "") +
      (p.text || p.pic ? '<div class="kpg-see"><b>' + (on ? "The players can see this" : "The players see this once you show it") + "</b>" + (p.pic ? PICS.img(p.pic, name(p)) : "") + C.paras(p.text) + "</div>" : "") +
      (p.gm ? '<div class="kpg-gm"><b>Only you</b>' + C.paras(p.gm) + "</div>" : "") + (empty ? '<p class="kp-hint">An empty page. Tap Edit to write on it.</p>' : "") + linksHtml(p) +
      '<div class="kp-row">' + (run && (p.text || p.pic) ? btn('data-gm="' + (on ? "hide" : "show") + '" data-id="' + p.id + '"', on ? "Shown. Take it back" : "Show the players", on ? "" : "kp-main") : "") + btn('data-gm="edit" data-id="' + p.id + '"', "Edit") +
      (p.k === "thread" ? btn('data-gm="done" data-id="' + p.id + '"', p.done ? "Open it again" : "Tie it up") : "") + (p.k === "note" && p.text ? btn('data-gm="copy" data-id="' + p.id + '"', "Copy the text") : "") + "</div>" + (B.err ? '<p class="kp-hint" role="status">' + esc(B.err) + "</p>" : "");
  }
  function editHtml(p) {
    var o = owner(), l = linked(p), free = pages().filter(function (x) { return x !== p && l.indexOf(x) < 0; }), sc = o.scenes.filter(function (s) { return p.at.indexOf(s.id) < 0; });
    return '<div class="kpg-form" data-gmp="' + p.id + '"><label>Name <input type="text" maxlength="80" data-gmf="title" placeholder="Unnamed ' + KIND[p.k][1] + '" value="' + esc(p.title) + '"></label>' +
      '<div class="kpg-pair"><label>In a few words <input type="text" maxlength="120" data-gmf="tag" value="' + esc(p.tag) + '"></label><label>Kept under <select data-gmf="k">' + Object.keys(KIND).map(function (k) { return opt(k, KIND[k][0], p.k === k); }).join("") + "</select></label></div>" +
      '<label>What the players see, once you show it <textarea rows="4" maxlength="' + MAXBODY + '" data-gmf="text">' + esc(p.text) + "</textarea></label>" + picField(p.pic, 'data-gmf="pic"', 'data-gm="nopic"', name(p)) +
      '<label>Only you <textarea rows="4" maxlength="' + MAXBODY + '" data-gmf="gm">' + esc(p.gm) + "</textarea></label>" + linksHtml(p, true) +
      '<label>Link it to <select data-gmf="link">' + opt("", "Pick a page or a scene…", true) + Object.keys(KIND).map(function (k) { var g = free.filter(function (x) { return x.k === k; }); return g.length ? '<optgroup label="' + KIND[k][0] + '">' + g.map(function (x) { return opt("p:" + x.id, name(x)); }).join("") + "</optgroup>" : ""; }).join("") +
      (sc.length ? '<optgroup label="Scenes">' + sc.map(function (s) { return opt("s:" + s.id, C.label(s)); }).join("") + "</optgroup>" : "") + "</select></label>" +
      '<p class="kp-hint">A page also comes up beside any scene that has its name in the text.</p>' + (B.err ? '<p role="alert" class="kp-bad">' + esc(B.err) + "</p>" : "") +
      '<div class="kp-row">' + btn('data-gm="view"', "Done", "kp-main") + btn('data-gm="cut" data-id="' + p.id + '"', B.sure === p.id ? "Delete it for good?" : "Delete", B.sure === p.id ? "kpf-sure" : "") + "</div></div>";
  }
  function picField(pic, on, off, alt) {
    return (pic ? PICS.img(pic, alt) : "") + '<div class="kp-row"><label class="kp-btn kp-sm kpc-pick">' + (pic ? "Change the picture" : "Add a picture") + '<input type="file" accept="image/*" ' + on + "></label>" + (pic ? btn(off, "Remove the picture") : "") + "</div>";
  }
  function insides() {
    var p = page(B.id); if (!p) { B.id = ""; B.edit = false; }
    return '<div class="kpg-tabs" role="group" aria-label="The binder">' + Object.keys(KIND).map(function (k) { return '<button type="button" data-gm="kind" data-id="' + k + '" aria-pressed="' + (k === B.k && !B.q.trim()) + '"' + (k === B.k && !B.q.trim() ? ' class="kp-on"' : "") + ">" + KIND[k][0] + "</button>"; }).join("") + "</div>" +
      '<div class="kpg-bk' + (p ? " kpg-open" : "") + '"><div class="kpg-l"><input type="search" data-gmf="q" placeholder="Search the binder" aria-label="Search the binder" value="' + esc(B.q) + '"><div class="kpg-list">' + listHtml() + '</div></div><div class="kpg-p">' + (p ? B.edit ? editHtml(p) : viewHtml(p) : '<p class="kp-hint">Pick a page, or make a new one. Nobody sees any of this until you show it to them.</p>') + "</div></div>";
  }
  function binderHtml() { return '<div class="kpg-b">' + insides() + "</div>"; }
  // only the binder, so nothing else on the screen moves
  function redraw(focus) {
    Array.prototype.forEach.call(document.querySelectorAll(".kpg-b"), function (e) { e.innerHTML = insides(); });
    var f = focus && document.querySelector(".kpg-b " + focus); if (f) { f.focus({ preventScroll: true }); if (f.scrollIntoView) f.scrollIntoView({ block: "nearest" }); }
  }
  function add(k, more) {
    var o = owner(); if (!o || pages().length >= MAXPAGES) return null;
    var had = pages().map(function (p) { return p.id; });
    o.pages = cleanPages(pages().concat(Object.assign({ k: k }, more)), o.scenes);
    return o.pages.filter(function (p) { return had.indexOf(p.id) < 0; })[0];
  }
  function openPage(id) {
    var p = page(id); if (!p) return;
    B.id = id; B.edit = false; B.sure = B.err = ""; if (!B.q.trim()) B.k = p.k;
    if (UI.gmTab !== "binder" && UI.screen === "setup") { UI.gmTab = "binder"; tabs(); }
    redraw();
    var h = document.querySelector(".kpg-b .kpg-h"); if (h && h.getBoundingClientRect().top > innerHeight - 80) h.scrollIntoView({ block: "center" });
  }

  function click(what, id, b) {
    var p = page(id || B.id), sure = B.sure; B.sure = "";
    if (what === "kind") { B.k = id; B.q = B.id = B.err = ""; B.edit = false; redraw('[data-gm="kind"][data-id="' + id + '"]'); return; }
    if (what === "page") { flush(); openPage(id); return; }
    if (what === "shut") { var was = B.id; B.id = ""; redraw('[data-gm="page"][data-id="' + was + '"]'); return; }
    if (what === "new") { p = add(B.k); if (!p) return; B.id = p.id; B.q = B.err = ""; B.edit = true; save(true); redraw('[data-gmf="title"]'); return; }
    if (what === "scene") { flush(); C.openScene(id); return; }
    if (what === "fly") { UI.binder = !UI.binder; UI.tools = false; if (UI.screen === "play") api.render(); return; }
    if (what === "flyx") { UI.binder = false; flying(); return; }
    if (what === "view-on" || what === "view-off") { C.run().gmv = what === "view-on"; api.saveSetup(); api.render(); return; }
    if (what === "tab") { UI.gmTab = id; tabs(); return; }
    if (what === "jot") { jot(b); return; }
    if (what === "recap") { recap(); return; }
    if (!p) return;
    if (what === "edit") { B.edit = true; B.err = ""; redraw('[data-gmf="title"]'); return; }
    if (what === "view") { B.edit = false; B.err = ""; B.k = p.k; save(true); redraw('[data-gm="edit"]'); return; }
    if (what === "done") { if (p.done) delete p.done; else p.done = true; }
    if (what === "nopic") delete p.pic;
    if (what === "unlink") {
      var at = String(id).split(":"); p = page(B.id);
      if (at[0] === "s") p.at = p.at.filter(function (x) { return x !== at[1]; });
      else { var y = page(at[1]); p.to = p.to.filter(function (x) { return x !== at[1]; }); if (y) y.to = y.to.filter(function (x) { return x !== p.id; }); }
    }
    if (what === "cut") {
      if (sure !== p.id) { B.sure = p.id; redraw('[data-gm="cut"]'); return; }
      var o = owner(); if (shown(p)) C.show("p_" + p.id, false);
      o.pages = pages().filter(function (x) { return x !== p; }); o.pages = cleanPages(o.pages, o.scenes); B.id = ""; B.edit = false;
    }
    if (what === "show" || what === "hide") { flush(); C.show("p_" + p.id, what === "show"); api.render(); redraw('[data-gm="' + (what === "show" ? "hide" : "show") + '"]'); return; }
    if (what === "copy") {
      var t = name(p) + "\n\n" + p.text;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { B.err = "Copied."; redraw(); }, function () { B.err = "This browser won't copy it. Tap Edit, then select the text."; redraw(); });
      return;
    }
    save(true); redraw();
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-gm]"); if (b && !b.disabled) click(b.dataset.gm, b.dataset.id, b);
    else if (B.sure) { B.sure = ""; redraw(); }
  });
  function typed(ev) {
    var el = ev.target, k = el.dataset && el.dataset.gmf; if (!k) return;
    if (k === "q") { if (ev.type !== "input") return; B.q = el.value; el.closest(".kpg-l").querySelector(".kpg-list").innerHTML = listHtml(); return; }
    var box = el.closest("[data-gmp]"), p = box && page(box.dataset.gmp); if (!p) return;
    if (k === "pic") {
      if (ev.type !== "change" || !el.files[0]) return;
      PICS.add(el.files[0]).then(function (id) { p.pic = id; B.err = ""; save(true); redraw(); }, function (e) { B.err = e.message; redraw(); }); return;
    }
    if (k === "title" || k === "tag") p[k] = line(el.value, k === "title" ? 80 : 120);
    else if (k === "text" || k === "gm") p[k] = body(el.value);
    else if (ev.type !== "change") return;
    else if (k === "k") { p.k = B.k = el.value; if (p.k !== "thread") delete p.done; save(true); redraw('[data-gmf="k"]'); return; }
    else if (k === "link") { var at = el.value.split(":"), l = at[0] === "s" ? p.at : p.to; if (at[1] && l.length < MAXLINKS) l.push(at[1]); save(true); redraw('[data-gmf="link"]'); return; }
    var it = document.querySelector('.kpg-it[data-id="' + p.id + '"]'); if (it) it.firstChild.textContent = name(p);
    save(ev.type === "change");
  }
  document.addEventListener("input", typed); document.addEventListener("change", typed);

  // ------------------------------------------------------------ over a fight
  // called by every render(): the panel is there while the binder is open in a fight of the campaign's
  function flying() {
    var on = !!UI.binder && UI.screen === "play" && canFly();
    if (on === !!fly) return;
    if (fly) { flush(); fly.remove(); fly = null; return; }
    fly = document.createElement("div"); fly.className = "kpg-fly"; fly.setAttribute("role", "dialog"); fly.setAttribute("aria-label", "The binder");
    fly.innerHTML = '<div class="kpg-flyh"><b>The binder</b><button type="button" class="kp-btn kp-sm" data-gm="flyx">Close</button></div>' + sceneLinks() + binderHtml();
    document.body.appendChild(fly);
    // the fight has keys of its own
    ["keydown", "keyup", "keypress"].forEach(function (k) { fly.addEventListener(k, function (ev) { if (ev.key === "Escape" && k === "keydown") { UI.binder = false; flying(); } ev.stopPropagation(); }); });
    var f = fly.querySelector("button"); f.focus({ preventScroll: true });
  }
  // wherever the keyboard is, Escape shuts it before the fight's own menu opens
  window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && fly && !fly.contains(ev.target) && !UI.hand && !UI.modal && !UI.tools && !UI.bag) { ev.stopImmediatePropagation(); ev.preventDefault(); UI.binder = false; flying(); } }, true);
  function canFly() { var G = api.state(), r = C.run(); return !!G && !!G.camp && !!r && !r.arena && !NET.guest; }
  function sceneLinks() { var s = C.scene(), d = C.dun(), l = s ? forScene(s, d && d.q) : []; return l.length ? '<p class="kpg-links"><b>In this scene:</b> ' + l.map(link).join(" ") + "</p>" : ""; }

  // ------------------------------------------------------------ the game master's screen
  function heroHtml(k) {
    var h = HEROES[k], w = (UI.setup.wounds || {})[k] || 0, ash = (UI.setup.soul || {})[k] || 0, q = Math.floor(h.HP / 4), top = Math.max(1, h.HP - w * q - ash), hp = (UI.setup.hp || {})[k], halo = (UI.setup.halo || {})[k] || 0, debt = (UI.setup.debt || {})[k] || 0;
    if (hp > 0) top = Math.min(top, q * hp);
    var tags = [w >= 4 ? ["w", "4 Wounds: out until downtime"] : w ? ["w", w + (w > 1 ? " Wounds" : " Wound")] : null].concat(api.scarsOf(k).map(function (e) { return ["w", "Scar: " + api.scarInfo(e.id).name]; }), [debt ? ["d", "Debt " + debt + " of " + api.debtMax(k) + api.kissSays(api.kissOf(k))] : null, halo > (h.halo || 0) ? ["", "Halo " + halo] : null, (UI.setup.scars || {})[k] ? ["", "Scar used this session"] : null]).filter(Boolean);
    return '<div class="kpg-hero kp-pp-' + esc(h.base || k) + '">' + (api.crest ? '<span class="kg-face kp-pp-' + esc(h.base || k) + '">' + api.crest(k) + "</span>" : "") + "<div><b>" + esc(h.name) + '</b> <small>Tier ' + api.ROMAN[h.T || 1] + ", " + top + "/" + h.HP + ' HP</small><div class="kpg-hp"><i style="width:' + Math.round(top / h.HP * 100) + '%"></i></div><div class="kpg-tags">' +
      (tags.length ? tags.map(function (t) { return '<span class="kpg-t' + t[0] + '">' + esc(t[1]) + "</span>"; }).join("") : "<small>Unhurt</small>") + "</div></div></div>";
  }
  var TABS = [["scene", "Scene"], ["party", "Party"], ["binder", "Binder"], ["tools", "Tools"]];
  function tabs() {
    var s = document.querySelector(".kpg-screen"); if (!s) return;
    s.dataset.tab = UI.gmTab || "scene";
    s.querySelectorAll('[data-gm="tab"]').forEach(function (b) { var on = b.dataset.id === s.dataset.tab; b.classList.toggle("kp-on", on); b.setAttribute("aria-pressed", on); });
  }
  function kept(k) { return UI.kept && UI.kept[k] ? " open" : ""; }
  // parts: { place, scene (HTML), jump }, from play-campaign.js
  function screenHtml(o) {
    var t = UI.gmTab = UI.gmTab || "scene", ks = C.team();
    return '<div class="kpg-screen" data-tab="' + t + '"><div class="kpg-top"><p class="kp-hint">' + o.place + "</p>" + btn('data-gm="view-off"', "Leave the game master's screen") + "</div>" +
      '<div class="kpg-sw" role="group" aria-label="Show">' + TABS.map(function (x) { return '<button type="button" class="kp-btn' + (x[0] === t ? " kp-on" : "") + '" data-gm="tab" data-id="' + x[0] + '" aria-pressed="' + (x[0] === t) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="kpg-bar">' + C.callForm() + C.brawlForm() + '<details class="kpc-now" data-keep="jot"' + kept("jot") + '><summary>Quick note</summary><label>It goes on this session\'s page of notes <textarea rows="2" maxlength="1000" data-gmjot></textarea></label><p>' + btn('data-gm="jot"', "Note it down", "kp-main") + "</p></details>" + o.jump + api.BAG.awardBtn() + btn('data-gm="recap"', "Draft the recap") + (UI.gmSaid ? '<p class="kp-hint" role="status">' + esc(UI.gmSaid) + "</p>" : "") + "</div>" +
      '<div class="kpg-party">' + (ks.length ? ks.map(heroHtml).join("") : '<p class="kp-hint">Nobody is in the party. Pick heroes on the Party step.</p>') + "</div>" +
      '<div class="kpg-two"><section class="kpg-box kpg-scene" aria-label="The scene">' + o.scene + '</section><section class="kpg-box kpg-binder" aria-label="The binder">' + binderHtml() + "</section></div></div>";
  }
  function secret(text) { return (text ? '<div class="kpg-gm"><b>Only you</b>' + C.paras(text) + "</div>" : "") + sceneLinks(); }
  // the number of the session under way: one more than the recaps so far
  function session() { return pages().filter(function (p) { return /^Session \d+ recap/.test(p.title); }).length + 1; }
  function jot(b) {
    var a = b.closest("details").querySelector("textarea"), t = body(a.value).trim(); if (!t) { a.focus(); return; }
    var nm = "Session " + session() + " notes", p = pages().filter(function (x) { return x.k === "note" && x.title === nm; })[0] || add("note", { title: nm });
    if (!p) { UI.gmSaid = "The binder is full."; api.render(); return; }
    if ((p.gm + "\n" + t).length > MAXBODY) { UI.gmSaid = nm + " is full. Trim it, or start a new page."; api.render(); return; }
    p.gm = body((p.gm ? p.gm + "\n" : "") + t); save(true);
    UI.kept.jot = false; UI.gmSaid = "Added to " + nm + "."; B.k = "note"; B.id = p.id; B.edit = false; B.q = ""; api.render();
  }

  // ------------------------------------------------------------ the recap
  function told(k, x, a) { var r = C.run(); if (!r || r.arena || NET.guest) return; var l = r.log = r.log || [], e = { t: Date.now(), k: k, x: line(x, 300) }; if (a) e.a = a; if (k === "scene" && l.length && l[l.length - 1].k === "scene" && l[l.length - 1].x === e.x) return; l.push(e); if (l.length > MAXLOG) l.splice(0, l.length - MAXLOG); }
  function draft() {
    var r = C.run(), l = (r.log || []).filter(function (e) { return e.t > (r.told || 0); }), out = [];
    if (!l.some(function (e) { return e.k === "act"; }) && l.length < 2) return "";
    l.forEach(function (e) { if (e.k === "scene") out.push([/[.!?…]$/.test(e.x) ? e.x : e.x + "."]); else { if (!out.length) out.push([]); out[out.length - 1].push(e.x); } });
    return out.map(function (x) { return x.join(" "); }).join("\n");
  }
  function recap() {
    var r = C.run(), t = draft(), p; UI.gmSaid = "";
    if (!t) UI.gmSaid = "Nothing has happened since the last recap.";
    else {
      p = add("note", { title: "Session " + session() + " recap", text: t.length > MAXBODY ? "…" + t.slice(1 - MAXBODY) : t });
      if (!p) UI.gmSaid = "The binder is full, so there's no page for a recap.";
      else {
        r.told = Date.now(); B.k = "note"; B.id = p.id; B.q = B.err = ""; B.edit = true; UI.gmTab = "binder"; save(true);
        UI.gmSaid = "Here's a draft. Change what you like, tap Done, then show it to the players.";
      }
    }
    api.render(); var f = p && document.querySelector('.kpg-b [data-gmf="text"]'); if (f) { f.focus({ preventScroll: true }); f.closest(".kpg-box").scrollIntoView({ block: "nearest" }); }
  }

  return { cleanPages: cleanPages, cleanLog: cleanLog, binderHtml: binderHtml, screenHtml: screenHtml, secret: secret, forScene: forScene, link: link, flying: flying, canFly: canFly, told: told, picField: picField, name: name, flush: flush, draft: draft, open: function (id) { openPage(id); }, reset: function () { flush(); B.id = B.q = B.err = B.sure = ""; B.edit = false; UI.gmSaid = ""; UI.gmTab = "scene"; } };
};
