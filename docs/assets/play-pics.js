/* KSBD play mode: pictures for handouts and binder pages.
 *
 * A picture is made smaller when it's added and kept in this browser's IndexedDB
 * ("ksbd-pictures"), since localStorage would soon be full: { id, url, at }, with url a
 * data URL. Campaigns hold only its id. A campaign file and a backup (overrides/backup.html)
 * carry the pictures along. Friends are sent the ones they are shown, which
 * are only held while the page is open.
 */
window.KSBDPics = (function () {
  "use strict";
  var ID = /^i\w{4,30}$/, URLS = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/, MAX = 420000, SIDE = 1400, DAY = 864e5;
  var held = {}, drawn = {}, asked = {}, gone = {}, opened = null;
  function ok(id) { return typeof id === "string" && ID.test(id) ? id : ""; }
  function fine(url) { return typeof url === "string" && url.length <= MAX && URLS.test(url); }
  function db() {
    return opened || (opened = new Promise(function (yes, no) {
      var q; try { q = indexedDB.open("ksbd-pictures", 1); } catch (e) { no(e); return; }
      q.onupgradeneeded = function () { q.result.createObjectStore("pics", { keyPath: "id" }); };
      q.onsuccess = function () { yes(q.result); }; q.onerror = q.onblocked = function () { opened = null; no(q.error); };
    }));
  }
  function ask(mode, fn) {
    return db().then(function (d) { return new Promise(function (yes, no) {
      var t = d.transaction("pics", mode), q = fn(t.objectStore("pics"));
      t.oncomplete = function () { yes(q && q.result); }; t.onerror = t.onabort = function () { no(t.error); };
    }); });
  }
  function get(id) { return held[id] ? Promise.resolve(held[id]) : ask("readonly", function (s) { return s.get(id); }).then(function (r) { return r && fine(r.url) ? r.url : ""; }, function () { return ""; }); }
  function put(id, url) { return ok(id) && fine(url) ? ask("readwrite", function (s) { return s.put({ id: id, url: url, at: Date.now() }); }).then(function () { hold(id, url); return id; }) : Promise.reject(new Error("not a picture")); }
  // a short address for the page: the picture itself would be in every redraw
  function hold(id, url) {
    if (!ok(id) || !fine(url)) return;
    held[id] = url; delete gone[id];
    if (!drawn[id]) try {
      var raw = atob(url.slice(url.indexOf(",") + 1)), a = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i);
      drawn[id] = URL.createObjectURL(new Blob([a], { type: url.slice(5, url.indexOf(";")) }));
    } catch (e) { drawn[id] = url; }
    fill(id);
  }
  function fill(id) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-pic="' + id + '"]'), function (e) { e.outerHTML = img(id, e.dataset.alt); });
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
  function img(id, alt) {
    if (!ok(id)) return "";
    var a = ' data-pic="' + id + '" data-alt="' + esc(alt || "") + '"';
    if (drawn[id]) return '<img class="kpc-pic"' + a + ' src="' + drawn[id] + '" alt="' + esc(alt || "A picture") + '">';
    if (!asked[id]) { asked[id] = 1; get(id).then(function (u) { delete asked[id]; if (u) hold(id, u); else { gone[id] = 1; fill(id); } }); }
    return '<p class="kpc-pic kpc-nopic"' + a + ">" + (gone[id] ? "This picture isn't on this device." : "Loading the picture…") + "</p>";
  }
  function newId() { return "i" + Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  // a file from the player: smaller and smaller until it's light enough to keep and send
  function add(file) {
    return new Promise(function (yes, no) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error("That file isn't a picture this browser can open.")); };
      im.onload = function () {
        URL.revokeObjectURL(u);
        var w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = Math.min(1, SIDE / Math.max(w, h)), url = "";
        for (var n = 0; n < 9 && !fine(url); n++, k *= 0.8) {
          var c = document.createElement("canvas"), x = c.getContext("2d"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); // see-through parts would turn black
          url = c.toDataURL("image/jpeg", 0.84);
        }
        if (!fine(url)) { no(new Error("That picture couldn't be made small enough.")); return; }
        put(newId(), url).then(yes, function () { no(new Error("Couldn't save the picture: this browser's storage is full or turned off.")); });
      };
      im.src = u;
    });
  }
  // several at once, for a campaign file: { id: url }
  function many(ids) { var o = {}; return Promise.all(ids.map(function (id) { return get(id).then(function (u) { if (u) o[id] = u; }); })).then(function () { return o; }); }
  function putMany(o) { return Promise.all(Object.keys(o || {}).filter(function (id) { return ok(id) && fine(o[id]); }).map(function (id) { return put(id, o[id]); })); }
  // the ids named anywhere in a campaign or a run
  function named(x) { var l = String(typeof x === "string" ? x : JSON.stringify(x) || "").match(/"pic":"i\w{4,30}"/g) || []; return l.map(function (s) { return s.slice(7, -1); }).filter(function (id, i, all) { return all.indexOf(id) === i; }); }
  // pictures nothing uses any more. A new one gets a day, in case it's in a page not saved yet
  function sweep(text) {
    var use = named(text);
    return ask("readonly", function (s) { return s.getAll(); }).then(function (l) {
      var old = (l || []).filter(function (r) { return use.indexOf(r.id) < 0 && Date.now() - r.at > DAY; });
      return old.length ? ask("readwrite", function (s) { old.forEach(function (r) { s.delete(r.id); }); }) : null;
    }).catch(function () { /* no storage */ });
  }
  return { ok: ok, get: get, put: put, hold: hold, held: function () { return held; }, img: img, add: add, many: many, putMany: putMany, named: named, sweep: sweep };
})();
