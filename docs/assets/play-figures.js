// Standing figures on the flat map: everyone is a paper cut-out of their 3D model on a base in their
// side's colour, and a hex says its name only when it's asked (play-figures.css). The pictures are
// made by tools/map3d/cutouts.js. "Round icons" in the settings goes back to crests and named hexes.
(function () {
  "use strict";
  // Who stands in for someone with no model of their own, until they have one. Anybody not here and
  // not in LOOKS (a bird flock, a talking door) is their crest on a paper standee.
  var LEND = {
    king: "golden-army-warlord", axe: "saar", canallan: "old-dewclaw", pushers: "hunger-ledger-enforcer", dog: "hound", sister: "kiine-shapeshifter", badstar: "city-of-knives-duelist", thugs: "guardant-dragon-knight",
    imp: "an-ebon-devil", cutpurses: "saar", vash: "gilded-devil-broker", killboss: "blade-witch", ambush: "elemvy-guile", priest: "pursuer", nand: "a-demiurge-s-herald", puppet: "shades",
    "silver-spike-rail-crew": "penitent-labour-brigade", "white-crest-clutch": "peregrine-knight", "dead-letter-carrier": "hunger-ledger-enforcer", "patkun-sharper": "gilded-devil-broker", halitoad: "frog",
    "fragrant-flower-guard": "belligerent-knight", "infinite-mother": "the-widow", "holy-ledger-auditors": "clerk-knight", "mind-jacker": "petal-knight-assassin", swallower: "unbound-devil", "pale-cacodaemon-gang": "unbound-devil",
    "court-bailiffs": "eye-revealed-acolytes", "concordant-harmony-patrol": "belligerent-knight", "guild-attack-angel": "6-juggernaut-star", "low-number-priest": "twenty-five-purities-monk",
    "imperial-legion": "golden-army-warlord", "ring-of-power-champion": "night-district-pit-champion", "star-emperor-s-emissary": "a-demiurge-s-herald", "celestial-guard": "golden-army-warlord", "celestial-bowmen": "archer",
    "golden-army-gun-line": "gun-witch", "hollowed-key-bearer": "shades", "10-vigilant-gaze": "6-juggernaut-star", "2-michael": "6-juggernaut-star", "kierinsaval-of-the-golden-feather": "inquisitor-of-the-eye",
    krismayana: "archer", mottom: "judge-of-the-heretic-s-court", incubus: "kiine-shapeshifter", "priests-of-the-count": "eye-revealed-acolytes", tutthug: "night-district-pit-champion", tutcoat: "belligerent-knight", tutbow: "archer", lieut: "city-of-knives-duelist"
  };
  // a hero goes by their Discipline
  var DISC = {
    "Belligerent Knight": "belligerent-knight", "Wall of Throne": "6-juggernaut-star", Juggernaut: "penitent-labour-brigade", "The Boss": "vorga", Cutter: "sword-law-initiates", "Shadeside Knife": "nix", Duellist: "inquisitor-of-the-eye", "The Hunter": "archer",
    "Halo-Bearer": "pursuer", "Atru Mystic": "clerk-knight", "Iron Monk": "frog", "The Master": "twenty-five-purities-monk", "White Hand": "seo", "Red Hand": "flayer", "Word-Smith": "eye-revealed-acolytes", "The Refined": "allison"
  };
  // where a mob's bodies stand on their base, back to front: across and up, in parts of the base's width
  var CROWD = [[], [[0, 0]], [[-0.24, 0.05], [0.24, 0]], [[0, 0.16], [-0.36, 0.02], [0.36, 0]], [[0, 0.24], [-0.38, 0.1], [0.38, 0.1], [0, -0.04]], [[-0.22, 0.26], [0.24, 0.26], [-0.42, 0.06], [0.42, 0.06], [0, -0.04]], [[-0.24, 0.28], [0.24, 0.28], [-0.46, 0.13], [0.46, 0.13], [-0.2, -0.04], [0.22, -0.04]]];

  // A: { esc, base (the assets folder), known(key), wears(u): model keys, best first, dress(u), crest(u), own(u): a hero's own icon or "", changed() }
  window.KSBDFigures = function (A) {
    var KEY = "ksbd-play-figures", self = { on: true, LEND: LEND, DISC: DISC, own: A.own };
    try { self.on = localStorage.getItem(KEY) !== "icons"; } catch (e) { /* no storage */ }
    self.set = function (on) {
      if (on === self.on) return;
      self.on = on;
      try { localStorage.setItem(KEY, on ? "figures" : "icons"); } catch (e) { /* no storage */ }
      A.changed();
    };
    self.row = function () {
      return '<div class="kp-row kp-speed"><span>Flat map</span>' + [["on", "Figures", "Standing figures, and a hex's name only when you ask for it"], ["off", "Round icons", "A round icon for everyone, and a name on every hex"]].map(function (o) {
        var is = self.on === (o[0] === "on");
        return '<button type="button" class="kp-btn kp-sm' + (is ? " kp-on" : "") + '" aria-pressed="' + is + '" data-figset="' + o[0] + '" title="' + A.esc(o[2]) + '">' + o[1] + "</button>";
      }).join("") + "</div>";
    };
    // the model someone is cut out as, or "" for their crest
    self.of = function (u) {
      return A.wears(u).concat(LEND[u.tpl] || "", LEND[u.key] || "", u.side === "pc" && !u.crew ? DISC[u.disc] || "" : "").filter(function (k) { return k && A.known(k); })[0] || "";
    };
    self.img = function (key, style) { return '<img class="kp-cf" src="' + A.esc(A.base + "models/cut/" + key + ".webp") + '" alt="" draggable="false"' + (style ? ' style="' + style + '"' : "") + ">"; };
    self.html = function (u) {
      var own = A.own(u), key = self.of(u), n = u.kind === "mob" ? Math.max(1, Math.min(6, u.bodies)) : 1, size = (A.dress(u) || { z: 1 }).z * (u.kind === "Legend" ? 1.3 : u.kind === "elite" ? 1.12 : u.crew ? 0.85 : 1);
      function one(at, i) {
        var style = "--x:" + at[0] + ";--y:" + at[1] + ";--k:" + (size * (n > 1 ? 0.68 : 1)).toFixed(2) + ((u.side === "foe") !== (n > 1 && i % 2 === 1) ? ";--f:-1" : "");
        return own ? '<span class="kp-cf kp-cp' + (/^<img/.test(own) ? " kp-cpown" : "") + '" style="' + style + '">' + own + "</span>" : key ? self.img(key, style) : '<span class="kp-cf kp-cp" style="' + style + '">' + A.crest(u) + "</span>";
      }
      return '<span class="kp-cb"></span><span class="kp-cs">' + CROWD[n].map(one).join("") + "</span>";
    };
    return self;
  };
})();
