/* KSBD play app: comic speech.
 *
 * <ksbd-say voice="solomon" shout>...</ksbd-say> is a speech bubble that inks its own outline to
 * fit its words, and inks it again when they change size. As in the comic, ordinary people all
 * speak in black, and only the powerful have a colour. A shout is larger, in a spiky bubble.
 *
 * It's used for a Signature's name and foes' taunts in a fight (drawName and SAY in play.js),
 * for lines written as   The guard: "Gate's shut."   in a campaign (paras in play-campaign.js),
 * and in the introduction. Nothing else on the page uses this lettering.
 *
 * Check it with: node tools/play-fights/speech.js <built site>
 */
window.KSBDSpeech = (function () {
  "use strict";
  var PAPER = "#efdfbd";
  // the bubble's edge and paper. The words' colour is in play-speech.css
  var VOICES = { plain: ["#141414", PAPER], solomon: ["#640494", PAPER], gog: ["#4cb42c", PAPER], jadis: ["#0484ac", PAPER], gaze: ["#fc5424", PAPER], mammon: ["#fc8c34", "#0c0806"] };
  var WHO = [[/^solomon david\b/i, "solomon"], [/^gog-agog\b/i, "gog"], [/^jadis\b/i, "jadis"], [/^(10 )?vigilant gaze\b/i, "gaze"], [/^(6 )?juggernaut star\b/i, "juggernaut"], [/^mammon\b/i, "mammon"]];
  function voice(name) { var w = WHO.filter(function (x) { return x[0].test(String(name).trim()); })[0]; return w ? w[1] : "plain"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // the outline: points round a soft box, one of them pulled out to `tip`, where the tail ends
  function outline(w, h, tip, spiky, s) {
    var N = spiky ? Math.max(22, Math.round((w + h) / 13)) : 64, P = [], out = [], best = 0, bd = 9;
    var seed = s, to = Math.atan2((tip[1] - h / 2) / h, (tip[0] - w / 2) / w);
    function r() { return (s = (s * 137 + 59) % 9973) / 9973; }
    for (var i = 0; i < N; i++) {
      var a = i / N * 2 * Math.PI, c = Math.cos(a), q = Math.sin(a), k = spiky ? 6 : 3.2;
      var m = Math.pow(Math.pow(Math.abs(c), k) + Math.pow(Math.abs(q), k), -1 / k);
      var g = spiky ? (i % 2 ? -2 - r() * 2 : 7 + r() * 6) : Math.sin(a * 3 + seed) * 1.1 + Math.sin(a * 5 + seed * 2) * 0.7;
      P.push([w / 2 + c * (m * w / 2 + g), h / 2 + q * (m * h / 2 + g)]);
      var d = Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to)));
      if (d < bd) { bd = d; best = i; }
    }
    P.forEach(function (p, j) {
      var d = Math.min((j - best + N) % N, (best - j + N) % N);
      if (!d) out.push(tip); else if (d >= (spiky ? 1 : 2)) out.push(p);
    });
    return "M" + out.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z";
  }
  function ink(el) {
    var w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    var v = VOICES[el.getAttribute("voice")] || VOICES.plain, spiky = el.hasAttribute("shout"), t = el.textContent, s = 7;
    for (var i = 0; i < t.length; i++) s = (s * 31 + t.charCodeAt(i)) % 9973;
    // the tail points to the speaker's name, above on the left, unless it's told where to
    var d = outline(w, h, el.tip || [Math.min(16, w / 5), spiky ? -10 : -9], spiky, s), join = spiky ? "miter" : "round", was = el.querySelector("svg");
    if (was) was.remove();
    el.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true" focusable="false" width="' + w + '" height="' + h + '">' +
      // a black edge would be lost on a dark page without a rim of paper round it
      (v === VOICES.plain ? '<path d="' + d + '" fill="none" stroke="' + v[1] + '" stroke-width="6" stroke-linejoin="' + join + '"/>' : "") +
      '<path d="' + d + '" fill="' + v[1] + '" stroke="' + v[0] + '" stroke-width="2.4" stroke-linejoin="' + join + '"/></svg>');
  }
  var watch = window.ResizeObserver && new ResizeObserver(function (l) { l.forEach(function (e) { ink(e.target); }); });
  if (window.customElements && !customElements.get("ksbd-say")) {
    var Say = function () { return Reflect.construct(HTMLElement, [], Say); };
    Say.prototype = Object.create(HTMLElement.prototype, { constructor: { value: Say } });
    Say.prototype.connectedCallback = function () { if (watch) watch.observe(this); else ink(this); };
    Say.prototype.disconnectedCallback = function () { if (watch) watch.unobserve(this); };
    customElements.define("ksbd-say", Say);
  }

  // *a word* is leant on
  function words(t) { return esc(t).replace(/\*([^*]+)\*/g, "<i>$1</i>"); }
  // Two angels are harsh as well: 6 Juggernaut Star always, in black, as no page we have shows
  // their colour; 10 Vigilant Gaze when shouting
  function harsh(v, text) { return v === "juggernaut" || v === "gaze" && /!\*?$/.test(text); }
  function html(name, text, shout) {
    var v = voice(name);
    return '<ksbd-say voice="' + v + '"' + (shout || harsh(v, text) ? " shout" : "") + ">" + words(text) + "</ksbd-say>";
  }
  // a line of a scene, if it's all something somebody says:   Name: "Words"
  var LINE = /^\s*([^\s"“”:][^"“”:]{0,47}):\s*["“]([^"“”]+)["”]\s*$/;
  function line(t) {
    var m = LINE.exec(t);
    return m && '<p class="ks-line"><b>' + esc(m[1].trim()) + "</b> " + html(m[1], m[2].trim()) + "</p>";
  }

  // What foes say: as the fight opens, and when they're first bloodied. The one who matters
  // most speaks; a foe that isn't here says nothing, and nor does one renamed by its maker.
  var TAUNTS = {
    "King of the Broken Bridge": ["My bridge. My *toll.*", "The toll just *doubled!*"],
    "Ossun Vell": ["You smell *frightened.* Good.", "That is going on your *account!*"],
    "Kesh": ["Look *up* when I'm biting you!", "I used to be *TALL!*"],
    "Oscar": ["Nothing *personal.* Well. A little.", "We can still talk about this!"],
    "Omun Vash": ["Let's keep this *professional.*", "They told me you'd be *easy.*"],
    "KILL BOSS": ["Who's first? I bill by the *head.*", "This is coming out of somebody's *pay!*"],
    "Praman Nand": ["Burn, and be *grateful* for the light.", "Ha! At last, some *heat!*"],
    "Sweetie Pie": ["Come here, sweet thing.", "Oh, you'll be *sorry* for that."],
    "Devil gang bruiser": ["Empty your pockets. Then your *teeth.*", "That *hurt!*"],
    "City of Knives duelist": ["Choose where you'd like the *first* one.", "Better. Again."],
    "The Widow": ["Mind the threads, dears.", "My *children* will want a word."],
    "Old Dewclaw": ["I was killing before your *city* had a name.", "Ah. That one again."],
    "Infinite Mother": ["Hush now. It's *late.*", "I have been so very *patient.*"],
    "Night District pit champion": ["The crowd paid to see you *fall.*", "Hear that? They *like* you."],
    "Verdant riddle-keeper": ["What has two legs, and soon *none?*", "Wrong answer."],
    "Gilded devil broker": ["Everything has a *price.* Yours is low.", "Let us *renegotiate.*"],
    "An Ebon devil": ["Say my name, and be *unmade.*", "You *dare!*"],
    "Judge of the Heretic's Court": ["The verdict came *first.* Kneel for the rest.", "Contempt. *Contempt!*"],
    "Belligerent Knight master": ["Hit me. Go on. *Properly.*", "*There* it is!"],
    "Belligerent Knight": ["Hit me as hard as you *can!*", "Good! *Again!*"],
    "Guardant Dragon knight": ["None pass.", "I said *none.*"],
    "Low-number priest": ["Every cut is a *prayer.*", "Yes. *Yes.* Louder."],
    "Gun Witch": ["I brought one for *each* of you.", "Reloading. Don't go *anywhere.*"],
    "Ring of Power champion": ["The emperor is *watching.* Make it good.", "Finally. A *fight.*"],
    "Imperial satrap": ["You stand on the emperor's stone.", "You will *answer* for that."],
    "Golden Army warlord": ["Do try to die in *order.*", "Hold the line! *Hold it!*"],
    "23 Liminal Blossom": ["Repent. I will not ask *twice.*", "Unrepentant, then."],
    "10 Vigilant Gaze": ["Evil! I have *seen* you!", "Evil will be *crushed!*"],
    "6 Juggernaut Star": ["Stand *down!*", "You will be *broken!*"],
    "2 Michael": ["Go home, child.", "I have stood here *longer* than your kind."],
    "Layla Brimstone": ["Oh good. I was getting *bored.*", "Now I'm *awake.*"],
    "Elemvy Guile": ["You've been in my web since *breakfast.*", "Mind the *silk!*"],
    "Yemmod the Defiler": ["I put out *suns.* What are you?", "Small, *spiteful* thing!"],
    "Mottom": ["Look at you. So *young.*", "My *face!* You touched my *face!*"],
    "Mammon": ["Hush. I am *counting.*", "Now I must start *again!*"],
    "Incubus": ["Sweet of you to *visit.*", "Oh, I *felt* that one."],
    "Solomon David": ["Begin.", "Good. *Again.*"],
    "Jagganoth": ["All things *end.* I am how.", "*More!*"],
    "Gog-Agog": ["It's your *pal!*", "Ooh! Got any more like *that?*"],
    "Thorn Knight captain": ["Lay down your arms. I'll wait.", "So be it."],
    "Giant for hire": ["Sorry. They paid for the whole *day.*", "Oh no. Oh no, I'm *tipping*."],
    "Demi-imp": ["Down *here,* you great lump!", "I used to be *HUGE!*"],
    "Rootless wanderer": ["You have it. I don't know *what.* But you have it.", "Not this one. Not *yet.*"],
    "Lucky Felicia": ["Nothing in my contract about a *fair* fight.", "Right. Where's the *window?*"],
    "Monkey": ["Is anybody from the Knights *watching?*", "Tell them about *this* bit!"],
    "Ferlinto Queziz": ["I've already written how you *lose.*", "*Stop the press!*"],
    "An Undying Lord": ["We were *kings.* All of us.", "Court is in *session.*"],
    "The Lady of Itching Snow": ["Sit. Be *still.*", "You are disturbing the *snow.*"],
    "Guild thug": ["You picked the wrong *street.*", "Lucky shot!"]
  };
  function taunt(name, n) { var t = TAUNTS.hasOwnProperty(name) && TAUNTS[name]; return t ? t[n] : ""; }
  // the lettering is small: have it here before the first bubble needs it
  function warm() { if (document.fonts) ["500 15px Shantell", "700 15px Shantell", "italic 700 15px Shantell"].forEach(function (f) { document.fonts.load(f).catch(function () { /* the next font does */ }); }); }
  return { html: html, line: line, ink: ink, voice: voice, taunt: taunt, taunts: TAUNTS, warm: warm };
})();
