/* KSBD play app: the patch notes behind the title screen's button.
 *
 * The notes are one small file per change in patch-notes/, put in the page by
 * hooks/patch_notes.py. play-game.js draws this over the Wheel. A dot on the
 * button means notes have come since they were last opened here.
 *
 * Check it with: node tools/play-fights/notes.js <built site>
 */
window.KSBDNotes = function (H) {
  "use strict";
  var KEY = "ksbd-play-notes-v1", src = document.getElementById("ksbd-play-notes"), DAYS = src ? JSON.parse(src.textContent) : [];
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  // how many notes there are, and how many there were when they were last opened
  var count = DAYS.reduce(function (n, d) { return d.s.reduce(function (m, s) { return m + s[1].length; }, n); }, 0);
  function seen() { try { return localStorage.getItem(KEY); } catch (e) { return String(count); } }
  function keep() { try { localStorage.setItem(KEY, String(count)); } catch (e) { /* no storage */ } }
  function date(d) { var p = d.split("-"); return +p[2] + " " + MONTHS[p[1] - 1] + " " + p[0]; }
  return {
    any: count > 0,
    // to someone who has never played, all of it is new, so none of it is news
    isNew: function (fresh) { if (fresh && seen() === null) keep(); return count > +(seen() || 0); },
    open: keep,
    html: function () {
      return '<header class="kn-head"><h1 tabindex="-1">Patch notes</h1><button type="button" class="kg-round" data-game="notes" aria-label="Back to the menu" title="Back to the menu">' + H.icon(H.icons.back) + '</button></header><div class="kn-days" tabindex="0" role="region" aria-label="Changes by day">' +
        DAYS.map(function (d, i) {
          return "<details" + (i ? "" : " open") + "><summary>" + date(d.d) + "</summary>" + d.s.map(function (s) {
            return "<h2>" + s[0] + "</h2><ul>" + s[1].map(function (t) { return "<li>" + t + "</li>"; }).join("") + "</ul>";
          }).join("") + "</details>";
        }).join("") + "</div>";
    }
  };
};
