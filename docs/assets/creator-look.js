/* KSBD character builder: how it looks inside the fight app.
 *
 * Every Path has a colour and every Discipline a shade of it. The builder is
 * drawn in one of two looks, picked in the settings at the top right and kept
 * on the device:
 *   flags   Paths are flags you open, abilities are icons, and the one you
 *           pick opens large beside them (the default)
 *   ledger  all sixteen Disciplines in a grid, and each ability is a row
 *
 * creator.js calls it through LOOK: aside() wraps the character panel,
 * discipline() draws the Discipline step, act() handles this file's own
 * buttons and after() runs once the page is drawn. The rules page's builder
 * doesn't load it. Styles: creator-look.css. Crests: play-icons.js.
 * Check it with: node tools/play-fights/creator-look.js <built site>
 */
window.KSBDLook = function (K) {
  "use strict";
  // Checked against the dark page (4.6:1 or better) and for the common kinds of colour
  // blindness. Kept clear of gold (XP), teal (actives) and orange-red (interrupts).
  // The four in a Path also differ in lightness, and a colour never stands alone: there's always a crest and a name.
  var PATHS = { Iron: ["#91c8f8", "shield"], Edge: ["#f0447c", "crescent-blade"], Breath: ["#b4e46a", "lotus-flower"], Art: ["#ad86fa", "third-eye"] };
  var DISCS = {
    "Belligerent Knight": "#6484e0", "Wall of Throne": "#c3ecff", "Juggernaut": "#5cbcf5", "The Boss": "#93a0c4",
    "Cutter": "#f04a5c", "Shadeside Knife": "#b0709c", "Duellist": "#fdc6c4", "The Hunter": "#dc8f86",
    "Halo-Bearer": "#d4e42a", "Atru Mystic": "#a0ffc4", "Iron Monk": "#6fa51e", "The Master": "#46c283",
    "White Hand": "#ecdcf4", "Red Hand": "#cc5ca6", "Word-Smith": "#b0a0fb", "The Refined": "#836ef9"
  };
  var LOOKS = [["flags", "Hanging flags", "Abilities are icons. Pick one to read it large."], ["ledger", "Ledger", "Every ability on its own row, for comparing."]];
  var KEY = "ksbd-creator-look", IC = window.KSBDIcons || { body: {}, disc: {} }, D = K.D, esc = K.esc, root = K.root;
  var open = "", menu = false;

  function now() { var v = null; try { v = localStorage.getItem(KEY); } catch (e) { /* no storage */ } return v === "ledger" ? v : "flags"; }
  function pathHue(p) { return (PATHS[p] || ["#d4a84a"])[0]; }
  function hue(d) { return DISCS[d.name] || pathHue(d.path); }
  function kg(n) { return '<svg class="kl-i" viewBox="0 0 512 512" aria-hidden="true">' + (IC.body[n] || "") + "</svg>"; }
  function crest(d) { return kg(IC.disc[d.name]); }
  function icon(a) { return '<svg class="kl-i" viewBox="0 0 512 512" aria-hidden="true"><use href="' + D.icons.url + "#" + (D.icons.abilities[a.name] || D.icons.types[a.type]) + '"></use></svg>'; }
  // level-up mode: Path and Discipline can't change, so there's nothing to choose from
  function fixed() { return !!K.lockedWhy("core"); }
  function choosing() { return K.S.tab === "discipline" && !fixed() && !K.lesson.on; }
  function wide() { return window.matchMedia("(min-width: 60em)").matches; }

  // ------------------------------------------------------------ the character panel
  function numbers(p) {
    return [[p.hp, "HP"], [p.defense, "Def"]].concat(p.armor ? [[p.armor, "Armor"]] : p.edge ? [["+" + p.edge, "Dmg"]] : p.guard ? [["+" + p.guard, "Guard"]] : [["d6", "Will"]])
      .map(function (x) { return "<span><b>" + esc(x[0]) + "</b> " + x[1] + "</span>"; }).join("");
  }
  function discButton(x, more) {
    var on = K.S.discipline === x.name, why = on ? "" : K.pathBlock(x.path);
    return '<button type="button" class="kl-disc' + (on ? " on" : "") + K.dim(why) + '" style="--kl-d:' + hue(x) + '" aria-pressed="' + on + '"' + K.attrs("discipline", x.name) + K.blocked(why, x.plays) + ">" + crest(x) + "<b>" + esc(x.name) + "</b>" + (more || "") + "</button>";
  }
  function aside(rest) {
    var S = K.S, d = K.disc(), body = rest.slice(rest.indexOf('<div class="kc-tiles">')); // our own crest and name go on top
    var who = '<div class="kl-who">' + crest(d) + "<div>" + (now() === "ledger"
      ? '<div class="kc-cname">' + esc(S.name || "Unnamed") + "</div><small>" + esc(d.path + " · " + d.name) + "</small>"
      : "<small>" + esc(S.name || "Unnamed") + '</small><div class="kc-cname">' + esc(d.name) + "</div><small>" + esc(d.path) + " Path</small>") +
      "<small>" + esc(S.origin) + " · Tier " + K.roman[S.tier] + ", " + esc(K.tiers[S.tier]) + "</small></div></div>";
    var note = K.arena ? '<p class="kc-hint">A lock marks what you had before the last battle. Your own sheet only changes if you save this to it from the arena.</p>' : "";
    if (!choosing()) return '<div class="kl-panel">' + who + body + note + "</div>";
    if (now() === "ledger") return '<div class="kl-panel"><div class="kl-grid">' + D.paths.map(function (p) {
      return '<div class="kl-row" style="--kl-p:' + pathHue(p.name) + '"><h3>' + esc(p.name) + "</h3><span>" + numbers(p) + "</span><div>" + K.discsFor(p.name).map(function (x) { return discButton(x); }).join("") + "</div></div>";
    }).join("") + "</div>" + body + "</div>";
    return '<div class="kl-flags">' + D.paths.map(function (p) {
      var on = p.name === S.path, why = on ? "" : K.pathBlock(p.name), st = ' style="--kl-p:' + pathHue(p.name) + '"', mark = kg((PATHS[p.name] || [])[1]);
      return '<button type="button" class="kl-flag' + (on ? " on" : "") + K.dim(why) + '"' + st + ' aria-pressed="' + on + '"' + K.attrs("path", p.name) + K.blocked(why, p.plays) + ">" + mark + "<b>" + esc(p.name) + '</b><span class="kl-nums">' + numbers(p) + "</span>" +
        '<span class="kl-hints">' + K.discsFor(p.name).map(function (x) { return '<i style="color:' + hue(x) + '">' + crest(x) + "</i>"; }).join("") + "</span></button>" +
        (on ? '<div class="kl-open"' + st + ">" + mark + "<h3>" + esc(p.name) + "</h3><p>" + esc(p.plays) + "</p>" + K.discsFor(p.name).map(function (x) { return discButton(x); }).join("") + body + "</div>" : "");
    }).join("") + "</div>";
  }

  // ------------------------------------------------------------ the Discipline step
  function trait(kind, x, up, cls) {
    return '<div class="kl-trait' + (cls || "") + '"><small>' + esc(kind + (x.slot ? " · " + x.slot : "")) + "</small><b>" + esc(x.name) + "</b><p>" + esc(x.text.charAt(0).toUpperCase() + x.text.slice(1).replace(/([^.!?)])$/, "$1.")) + "</p>" + (up ? '<p class="kc-up">' + esc(up) + "</p>" : "") + "</div>";
  }
  function traits(d) {
    var S = K.S, p = K.path();
    return '<div class="kl-traits">' + trait(p.name + " Path", { name: p.mechanic, text: p.mechanicText }, "", " kl-ofpath") + (d.rider ? trait("Path", d.rider) : "") +
      trait("Core trait", d.core, S.tier >= 2 && d.core.upgrade ? "Rung 2: " + d.core.upgrade : "") + d.extras.map(function (e) { return trait("Trait", e); }).join("") +
      trait("Halo " + K.haloAt(d) + "+", d.halo, S.tier >= 3 && d.halo.upgrade ? "Rung 3: " + d.halo.upgrade : "") + trait("Signature", d.signature) + "</div>";
  }
  function has(a) { return K.S.abilities[a.name]; }
  function paid() { return K.taken().length >= K.free(); }
  function tags(a) { return K.typeBadge(a.type + (a.cost ? " " + a.cost + " Flame" : "")) + K.slotBadge(a) + (a.rung > 1 ? '<span class="kc-type">Rung ' + a.rung + "</span>" : ""); }
  function take(a, words) {
    var mine = has(a), why = K.abilityBlock(a), cost = paid() ? "3 XP" : "free";
    return '<button type="button" class="kl-take' + (mine ? " on" : "") + K.dim(why, mine) + '" aria-pressed="' + !!mine + '"' + K.attrs("ability", a.name) + K.blocked(why) + (words ? "" : ' aria-label="' + esc(a.name + (mine ? ", learned" : ", " + cost)) + '"') + ">" +
      (words ? mine ? why ? K.lockMark(why) + "Learned" : "Learned. Tap to give it back" : why ? "Can't learn it yet" : "Learn it" + (paid() ? " for 3 XP" : ", free") : mine ? "✓" : cost) + "</button>";
  }
  function state(a) { return (has(a) ? " on" : "") + K.dim(K.abilityBlock(a), has(a)); }
  function current(d) {
    var list = d.abilities, a = list.filter(function (x) { return x.name === open; })[0];
    return a || list.filter(function (x) { return !has(x) && !K.abilityBlock(x); })[0] || list.filter(has)[0] || list[0];
  }
  function tile(a, cur) {
    var m = has(a), why = K.abilityBlock(a);
    return '<button type="button" class="kl-tile' + state(a) + (a === cur ? " sel" : "") + '"' + K.attrs("peek", a.name) + (a === cur ? ' aria-current="true"' : "") + ">" + icon(a) + "<b>" + esc(a.name) + "</b><small>" + esc(a.type) + '</small><span class="kl-pips" aria-hidden="true">' +
      a.talents.map(function (t, i) { return "<i" + (m && m.talents.indexOf(i) >= 0 ? ' class="on"' : "") + ">" + "AB"[i] + "</i>"; }).join("") + '</span><span class="kl-mark">' + (m ? K.lockMark(why) + "✓" : paid() ? "3 XP" : "free") + "</span></button>";
  }
  function reader(a) {
    return '<div class="kl-read' + (has(a) ? " on" : "") + '"><header>' + icon(a) + "<h4>" + esc(a.name) + "</h4><div>" + tags(a) + "</div></header><p>" + esc(a.text) + "</p>" + take(a, true) + (K.abilityBlock(a) && !has(a) ? '<p class="kl-why">' + esc(K.abilityBlock(a)) + "</p>" : "") +
      '<h5>Talents</h5><div class="kc-talents">' + K.abilityExtras(a) + "</div>" + (has(a) && K.S.tier >= 4 ? "" : '<h5>Mastery, from Tier IV</h5><p class="kc-hint">' + esc(a.mastery) + "</p>") + "</div>";
  }
  function row(a, cur) {
    return '<div class="kc-abil' + state(a) + (a === cur ? " kl-openrow" : "") + '"><div class="kc-abil-h"><button type="button" class="kl-name"' + K.attrs("peek", a.name) + ">" + icon(a) + "<span><b>" + (has(a) ? K.lockMark(K.abilityBlock(a)) : "") + esc(a.name) + "</b><span>" + tags(a) + "</span></span></button>" + take(a) +
      '</div><p class="kc-abil-t">' + esc(a.text) + '</p><div class="kc-talents">' + K.abilityExtras(a) + "</div></div>";
  }
  function section(cls, title, meta, body) { return '<section class="kc-sec ' + cls + '"><header><h3>' + esc(title) + "</h3>" + (meta ? '<span class="kc-meta">' + meta + "</span>" : "") + "</header>" + body + "</section>"; }
  // plain: the Path and Discipline sections as creator.js draws them, for the guided lesson
  function discipline(plain) {
    var d = K.disc(), cur = current(d), n = K.taken().length, left = K.free() - n, rules = '<p class="kc-hint">' + K.abilityRules() + "</p>";
    var meta = n + " taken · " + (left > 0 ? left + " more free" : "the next costs 3 XP");
    var trs = section("kl-has", "What every " + d.name.replace(/^The /, "") + " has", esc(d.plays), traits(d));
    if (now() === "ledger") return (K.lesson.on ? plain : trs) + section("kl-ledger", "Abilities", meta, rules + '<div class="kl-lhead" aria-hidden="true"><span>Ability</span><span>What it does</span><div><span>Talent A</span><span>Talent B</span></div></div><div class="kc-abils">' + d.abilities.map(function (a) { return row(a, cur); }).join("") + "</div>");
    return (K.lesson.on ? plain : "") + section("kl-pick", "Abilities", meta, '<div class="kl-tiles">' + d.abilities.map(function (a) { return tile(a, cur); }).join("") + "</div>" + reader(cur) + rules) + (K.lesson.on ? "" : trs);
  }

  // ------------------------------------------------------------ this file's own buttons
  function act(a, v) {
    if (a !== "peek") return false;
    // a ledger row shows everything on a wide screen, so there its name takes the ability
    if (now() === "ledger" && wide()) {
      var b = [].filter.call(root.querySelectorAll('.kl-take[data-act="ability"]'), function (x) { return x.getAttribute("data-v") === v; })[0];
      if (b) b.click();
      return false;
    }
    open = now() === "ledger" && open === v ? "" : v;
    return true;
  }

  // ------------------------------------------------------------ the top bar and its settings
  var top = document.querySelector(".ka-top"), bar = document.createElement("div");
  bar.className = "kl-bar";
  bar.innerHTML = (K.arena ? '<button type="button" class="kl-spend">Spend it for me</button>' : "") + '<span class="kl-xp"></span><button type="button" class="kl-gear" aria-label="Settings" title="Settings" aria-expanded="false" aria-controls="kl-menu">' + kg("cog") + "</button>";
  var pop = document.createElement("div");
  pop.className = "kl-menu"; pop.id = "kl-menu"; pop.hidden = true; pop.setAttribute("role", "group"); pop.setAttribute("aria-label", "Builder settings");
  if (top) { top.appendChild(bar); top.appendChild(pop); }
  var gear = bar.querySelector(".kl-gear");
  function settings() {
    pop.innerHTML = "<h2>Builder look</h2>" + LOOKS.map(function (l) {
      var on = l[0] === now();
      return '<button type="button" data-look="' + l[0] + '" aria-pressed="' + on + '"><i class="kl-mini kl-mini-' + l[0] + '" aria-hidden="true">' + "<u></u>".repeat(l[0] === "flags" ? 10 : 6) + "</i><span><b>" + l[1] + "</b>" + l[2] + "</span></button>";
    }).join("") + "<p>Kept on this device.</p>";
  }
  function show(on) { menu = on; if (on) settings(); pop.hidden = !on; gear.setAttribute("aria-expanded", on); }
  gear.addEventListener("click", function () { show(!menu); if (menu) pop.querySelector('[aria-pressed="true"]').focus(); });
  pop.addEventListener("click", function (e) {
    var b = e.target.closest("[data-look]"); if (!b) return;
    try { localStorage.setItem(KEY, b.dataset.look); } catch (x) { /* private mode: nothing to keep it in */ }
    show(false); K.render(); gear.focus();
  });
  document.addEventListener("click", function (e) { if (menu && !pop.contains(e.target) && !gear.contains(e.target)) show(false); });
  document.addEventListener("keydown", function (e) { if (menu && e.key === "Escape") { show(false); gear.focus(); } });
  // another window or the arena's frame picked the other look
  window.addEventListener("storage", function (e) { if (e.key === KEY) K.render(); });
  if (K.arena) bar.querySelector(".kl-spend").addEventListener("click", K.arenaSpend);

  function after() {
    var S = K.S, d = K.disc(), n = K.xpLeft(), look = now(), at = look === "ledger" ? "ledger" : "flags";
    root.style.setProperty("--kl-p", pathHue(d.path)); root.style.setProperty("--kl-d", hue(d));
    root.classList.add("kl");
    root.classList.toggle("kl-flagged", at === "flags"); root.classList.toggle("kl-ledgered", at === "ledger");
    root.classList.toggle("kl-choosing", choosing()); root.classList.toggle("kl-ondisc", S.tab === "discipline");
    // each Path and Discipline card in the lesson wears its own colour
    [].forEach.call(root.querySelectorAll('.kc-card[data-act="path"], .kc-card[data-act="discipline"]'), function (c) {
      var v = c.getAttribute("data-v"), isPath = c.getAttribute("data-act") === "path";
      c.style.setProperty("--kc-accent", isPath ? pathHue(v) : DISCS[v]); c.classList.add("kl-card");
      c.insertAdjacentHTML("afterbegin", isPath ? kg((PATHS[v] || [])[1]) : kg(IC.disc[v]));
    });
    bar.querySelector(".kl-xp").innerHTML = "<b>" + Math.abs(n) + "</b> XP" + (n < 0 ? " over" : "<span> to spend</span>");
    bar.classList.toggle("kl-over", n < 0);
    bar.hidden = K.lesson.on; if (K.lesson.on) show(false);
  }

  return { now: now, aside: aside, discipline: discipline, act: act, after: after };
};
