/* KSBD: a player's own icon for their character, in the builder and in fights.
 *
 * An icon is "" (the usual one), the name of a crest in play-icons.js, or the player's own
 * picture, as a small square JPEG in a data URL. The builder makes the picture with crop():
 * whatever is opened is drawn again at SIDE pixels, so what's kept is always small and holds
 * nothing but the picture (no place or camera details from the photo). Only that exact shape
 * counts as a picture: a build file, a backup or another player's browser could hold anything.
 */
window.KSBDIcon = (function () {
  "use strict";
  var SIDE = 192, MAX = 24000, URLS = /^data:image\/jpeg;base64,([A-Za-z0-9+\/]+=*)$/, IC = window.KSBDIcons;
  var good = {}, drawn = {};
  // width and height as the JPEG itself says, so a tiny file can't unpack into a huge picture
  function size(b) {
    var i = 2, m, c = function (n) { return b.charCodeAt(n); };
    if (c(0) !== 0xff || c(1) !== 0xd8) return null;
    while (i + 9 < b.length && c(i) === 0xff) {
      m = c(i + 1);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [c(i + 7) * 256 + c(i + 8), c(i + 5) * 256 + c(i + 6)];
      i += 2 + c(i + 2) * 256 + c(i + 3);
    }
    return null;
  }
  function picture(v) {
    if (typeof v !== "string" || v.length > MAX || v.slice(0, 5) !== "data:") return false;
    if (good[v] === undefined) {
      var m = URLS.exec(v), s = null;
      try { s = m && size(atob(m[1])); } catch (e) { /* not base64 after all */ }
      good[v] = !!s && s[0] > 0 && s[1] > 0 && s[0] <= 512 && s[1] <= 512;
    }
    return good[v];
  }
  function crest(v) { return typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v) && (!IC || Object.prototype.hasOwnProperty.call(IC.body, v)); }
  function clean(v) { return picture(v) || crest(v) ? v : ""; }
  // a short address for the page: the picture itself would be in every redraw
  function src(v) {
    if (!picture(v)) return "";
    if (!drawn[v]) {
      var raw = atob(URLS.exec(v)[1]), a = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i);
      drawn[v] = URL.createObjectURL(new Blob([a], { type: "image/jpeg" }));
    }
    return drawn[v];
  }
  function img(v, cls) { var s = src(v); return s ? '<img class="' + cls + '" src="' + s + '" alt="" draggable="false">' : ""; }
  // the crests on offer: every one a hero or a foe has
  function crests() {
    if (!IC) return [];
    return Object.values(IC.hero).concat(Object.values(IC.disc), Object.values(IC.role), IC.foe.map(function (f) { return f[1]; })).filter(function (n, i, all) { return IC.body[n] && all.indexOf(n) === i; });
  }

  // ------------------------------------------------------------ cutting a picture to a circle
  // im: a loaded image; side: how many of its pixels the square takes; x, y: the square's corner
  function cut(im, x, y, side) {
    // halved step by step: one big step from a phone's photo would come out jagged
    var from = im, w = side, c, g;
    for (var n = side; ; n = w) {
      w = n / 2 > SIDE * 1.2 ? Math.min(2048, Math.round(n / 2)) : SIDE;
      c = document.createElement("canvas"); c.width = c.height = w; g = c.getContext("2d");
      g.fillStyle = "#1d1714"; g.fillRect(0, 0, w, w); // see-through parts
      g.imageSmoothingQuality = "high";
      if (from === im) g.drawImage(im, x, y, side, side, 0, 0, w, w); else g.drawImage(from, 0, 0, w, w);
      from = c;
      if (w === SIDE) break;
    }
    for (var q = 0.88, url = ""; q > 0.2; q -= 0.12) { url = c.toDataURL("image/jpeg", q); if (picture(url)) return url; }
    return "";
  }
  function load(what) {
    return new Promise(function (yes, no) {
      var bad = function () { no(new Error("That file isn't a picture this browser can open. Try a JPEG or a PNG.")); };
      if (typeof what !== "string" && /svg/i.test(what.type + what.name)) { bad(); return; }
      var im = new Image(), u = typeof what === "string" ? what : URL.createObjectURL(what);
      im.onload = function () { if (im.naturalWidth && im.naturalHeight) yes(im); else bad(); };
      im.onerror = bad; im.src = u;
    });
  }
  // what: a file, or a data URL. Gives the new icon, or "" if they thought better of it
  function crop(what) {
    return load(what).then(function (im) {
      return new Promise(function (yes, no) {
        var W = im.naturalWidth, H = im.naturalHeight, least = Math.min(W, H), cx = W / 2, cy = H / 2, zoom = 1, top = Math.max(1.5, Math.min(8, least / 48)), fingers = {}, apart = 0, done = "";
        var d = document.createElement("dialog");
        d.className = "kc-crop"; d.setAttribute("aria-labelledby", "kc-crop-h");
        d.innerHTML = '<h2 id="kc-crop-h">Fit it in the circle</h2><div class="kc-crop-box" tabindex="0" role="group" aria-label="Your picture. The arrow keys move it."><i></i></div>' +
          '<label class="kc-crop-zoom"><span>Zoom</span><input type="range" min="0" max="100" value="0"></label><p>Drag to move it. Pinch, or use the slider, to zoom.</p>' +
          '<div class="kc-crop-go"><button type="button" data-crop="no">Cancel</button><button type="button" class="primary" data-crop="yes">Use it</button></div>';
        var box = d.querySelector(".kc-crop-box"), range = d.querySelector("input");
        im.alt = ""; im.draggable = false; box.insertBefore(im, box.firstChild);
        function side() { return least / zoom; } // of the square, in the picture's own pixels
        function per() { return side() / box.clientWidth; }
        function show() {
          var s = side(), k = 1 / per();
          cx = Math.max(s / 2, Math.min(W - s / 2, cx)); cy = Math.max(s / 2, Math.min(H - s / 2, cy));
          im.style.width = W * k + "px"; im.style.height = H * k + "px";
          im.style.transform = "translate(" + -(cx - s / 2) * k + "px," + -(cy - s / 2) * k + "px)";
        }
        // x, y: the spot that stays put, measured from the middle of the box
        function zoomTo(z, x, y) {
          var was = per(); zoom = Math.max(1, Math.min(top, z));
          cx += (x || 0) * (was - per()); cy += (y || 0) * (was - per());
          range.value = Math.round(Math.log(zoom) / Math.log(top) * 100); show();
        }
        function mid() {
          var l = Object.keys(fingers).map(function (k) { return fingers[k]; }), r = box.getBoundingClientRect(), a = l[0], b = l[1] || a;
          return { x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
        }
        box.addEventListener("pointerdown", function (e) {
          if (Object.keys(fingers).length > 1) return;
          fingers[e.pointerId] = { x: e.clientX, y: e.clientY }; apart = mid().gap;
          try { box.setPointerCapture(e.pointerId); } catch (x) { /* it's gone already */ }
        });
        box.addEventListener("pointermove", function (e) {
          if (!fingers[e.pointerId]) return;
          var was = mid(); fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
          var now = mid(); cx -= (now.x - was.x) * per(); cy -= (now.y - was.y) * per();
          if (apart && now.gap) { zoomTo(zoom * now.gap / apart, now.x, now.y); apart = now.gap; } else show();
        });
        ["pointerup", "pointercancel"].forEach(function (n) { box.addEventListener(n, function (e) { delete fingers[e.pointerId]; apart = 0; }); });
        box.addEventListener("wheel", function (e) { e.preventDefault(); var r = box.getBoundingClientRect(); zoomTo(zoom * Math.exp(-e.deltaY / 400), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); }, { passive: false });
        box.addEventListener("keydown", function (e) {
          var v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!v) return;
          e.preventDefault(); cx -= v[0] * side() / 30; cy -= v[1] * side() / 30; show();
        });
        range.addEventListener("input", function () { zoomTo(Math.pow(top, range.value / 100)); });
        function resized() { show(); }
        window.addEventListener("resize", resized);
        d.addEventListener("click", function (e) {
          var b = e.target.closest("[data-crop]"); if (!b) return;
          if (b.dataset.crop === "yes") {
            try { done = cut(im, cx - side() / 2, cy - side() / 2, side()); } catch (x) { done = ""; }
            if (!done) done = null;
          }
          d.close();
        });
        d.addEventListener("close", function () {
          window.removeEventListener("resize", resized); d.remove();
          if (im.src.slice(0, 5) === "blob:") URL.revokeObjectURL(im.src);
          if (done === null) no(new Error("That picture couldn't be made into an icon. Try another.")); else yes(done);
        });
        document.body.appendChild(d); d.showModal(); show();
      });
    });
  }
  return { clean: clean, picture: picture, crest: crest, src: src, img: img, crests: crests, crop: crop };
})();
