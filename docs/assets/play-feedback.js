/* KSBD play app: the Feedback screen, behind a button on the title screen and one in a fight's menu.
 *
 * It posts to the Worker in relay/, which emails it on. The address it goes to is a secret of the
 * Worker's: never put it here, this file is public. Copy report is for when it can't be sent.
 * It's a dialog of its own, outside the app's root, so a fight that redraws leaves the typing alone.
 *
 * Check it with: node tools/play-fights/feedback.js <built site>
 */
window.KSBDFeedback = function (A, H) {
  "use strict";
  var TO = window.KSBD_FEEDBACK || "https://ksbd-relay.neffable.au/feedback";
  var KINDS = [["Bug", "What went wrong, and what were you doing?"], ["Balance", "What felt too strong, too weak or unfair?"], ["Idea", "What would you like to see?"]];
  var MAX_TEXT = 2000, MAX_DETAILS = 7500, LINES = 20; // the Worker turns down anything longer than its own limits
  var box = null, details = "", draft = { kind: "Bug", text: "", contact: "" };

  function plain(html) {
    var d = new DOMParser().parseFromString(html, "text/html");
    return d.body.textContent.replace(/\s+/g, " ").trim();
  }
  function heroes(us) {
    return us.filter(function (u) { return u.side === "pc" && A.HEROES[u.key]; }).map(function (u) {
      var h = A.HEROES[u.key];
      return h.name + ", " + h.disc + ", Tier " + (u.T || h.T || 1) + (u.maxHP ? ", HP " + Math.max(0, u.HP) + "/" + u.maxHP : "");
    });
  }
  // what a report says besides the player's own words. Foes are only named: a fight can hide their numbers
  function facts() {
    var G = A.state(), playing = !!G && !!G.units && A.UI.screen === "play", at = [], out = [], seen = {};
    out.push("Version: " + (A.root.dataset.version || "unknown"));
    if (G && G.units && G.units.length) {
      at = heroes(G.units);
      G.units.forEach(function (u) { if (u.side !== "pc") seen[u.name] = 1; });
      out.push((playing ? "Fight: " : "Last fight: ") + G.enc.name + ", round " + G.round + (G.over ? G.over === "win" ? ", won" : ", lost" : "") + (A.NET.guest || A.NET.host ? ", shared online" : ""));
      out.push("Heroes: " + (at.join("; ") || "none"), "Foes: " + (Object.keys(seen).join(", ") || "none"));
    } else {
      at = Object.keys(A.UI.setup.party || {}).filter(function (k) { return A.UI.setup.party[k] && A.UI.setup.party[k] !== "off" && A.HEROES[k]; }).map(function (k) { return A.HEROES[k].name + ", " + A.HEROES[k].disc + ", Tier " + (A.HEROES[k].T || 1); });
      if (at.length) out.push("Party: " + at.join("; "));
    }
    out.push("Screen: " + window.innerWidth + " x " + window.innerHeight + (document.documentElement.classList.contains("kp-plain") ? ", low graphics" : ""), "Browser: " + navigator.userAgent);
    var log = G && G.units ? A.logLines(LINES).map(plain).filter(Boolean) : [], head = out.join("\n").slice(0, 3000);
    // the newest lines matter most
    while (log.length && head.length + log.join("\n").length > MAX_DETAILS - 40) log.shift();
    return head + (log.length ? "\n\nEnd of the combat log:\n" + log.join("\n") : "");
  }
  function report() { return "KSBD " + draft.kind.toLowerCase() + "\n\n" + draft.text.trim() + (draft.contact.trim() ? "\n\nAnswer to: " + draft.contact.trim() : "") + "\n\n" + details; }

  function el(sel) { return box.querySelector(sel); }
  function say(text, bad) { var s = el(".kf-say"); s.textContent = text; s.classList.toggle("kf-bad", !!bad); }
  function hint() { el("#kf-text").placeholder = KINDS.filter(function (k) { return k[0] === draft.kind; })[0][1]; }
  function written() {
    if (draft.text.trim()) return true;
    say("Write a line or two first.", true); el("#kf-text").focus();
    return false;
  }
  function send() {
    var b = el("[data-kf=send]"), stop = new AbortController(), timer, mine = box;
    if (b.disabled || !written()) return;
    b.disabled = true; say("Sending…");
    timer = setTimeout(function () { stop.abort(); }, 15000);
    fetch(TO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: draft.kind, text: draft.text.trim(), contact: draft.contact.trim(), details: details }), signal: stop.signal })
      .then(function (r) { return r.ok ? "" : r.status === 429 ? "There have been too many reports today." : "The report couldn't be sent."; }, function () { return "The report couldn't be sent. Check your connection."; })
      .then(function (why) {
        clearTimeout(timer);
        if (!why) draft = { kind: draft.kind, text: "", contact: draft.contact };
        if (box !== mine) return; // closed while it was on its way
        b.disabled = false;
        if (why) { say(why + " You can try again, or copy it and pass it on another way.", true); return; }
        el(".kf-form").hidden = true; el(".kf-done").hidden = false; el(".kf-done button").focus();
      });
  }
  function copy() {
    if (!written()) return;
    var full = el(".kf-all"), byHand = function () {
      full.value = report(); el("details").open = true; full.focus(); full.select();
      say("This browser won't copy for you. The whole report is selected: copy it from there.", true);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(report()).then(function () { say("Copied. Paste it into a message."); }, byHand); else byHand();
  }

  function open() {
    if (box) return;
    var from = document.activeElement, was = from && from.dataset ? from.dataset.game : "", esc = A.esc, d = document.createElement("dialog");
    details = facts();
    d.className = "kg kf"; d.setAttribute("aria-labelledby", "kf-h");
    d.innerHTML = '<header class="kf-head"><h1 id="kf-h">Feedback</h1><button type="button" class="kg-round" data-kf="close" aria-label="Close" title="Close">' + H.icon(H.icons.back) + "</button></header>" +
      '<form class="kf-form" novalidate><fieldset class="kf-kinds"><legend>What kind?</legend>' + KINDS.map(function (k) { return '<label><input type="radio" name="kf-kind" value="' + k[0] + '"' + (k[0] === draft.kind ? " checked" : "") + "><span>" + k[0] + "</span></label>"; }).join("") + "</fieldset>" +
      '<label class="kf-label" for="kf-text">Your message</label><textarea id="kf-text" rows="4" maxlength="' + MAX_TEXT + '">' + esc(draft.text) + "</textarea>" +
      '<label class="kf-label" for="kf-contact">Your email, if you’d like an answer <small>(optional)</small></label><input id="kf-contact" type="text" inputmode="email" autocomplete="email" maxlength="100" value="' + esc(draft.contact) + '">' +
      '<details><summary>Also sent: your game’s details</summary><textarea class="kf-all" readonly rows="8" aria-label="Details sent with your message"></textarea></details>' +
      '<p class="kf-say" role="status"></p><div class="kf-foot"><button type="submit" class="kf-btn kf-main" data-kf="send">Send</button><button type="button" class="kf-btn" data-kf="copy">Copy report</button></div></form>' +
      '<div class="kf-done" hidden><p>Sent. Thank you!</p><button type="button" class="kf-btn kf-main" data-kf="close">Close</button></div>';
    box = d; document.body.appendChild(d);
    el(".kf-all").value = details; hint();
    // the fight's own keys (E ends the turn) stay out of it
    d.addEventListener("keydown", function (ev) { ev.stopPropagation(); });
    d.addEventListener("input", function (ev) {
      if (ev.target.name === "kf-kind") { draft.kind = ev.target.value; hint(); }
      else if (ev.target.id === "kf-text") draft.text = ev.target.value;
      else if (ev.target.id === "kf-contact") draft.contact = ev.target.value;
      if (!el("[data-kf=send]").disabled) say("");
    });
    d.addEventListener("submit", function (ev) { ev.preventDefault(); send(); });
    d.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-kf]"), k = b && b.dataset.kf;
      if (k === "close") d.close(); else if (k === "copy") copy();
    });
    d.addEventListener("close", function () {
      d.remove(); box = null;
      var b = was && A.root.querySelector('[data-game="' + was + '"]') || A.root.querySelector(".kpa-home"); if (b) b.focus();
    });
    d.showModal(); el("#kf-text").focus();
  }
  return { open: open, isOpen: function () { return !!box; } };
};
