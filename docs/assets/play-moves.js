/* KSBD play mode: moves a game master puts together for an enemy of their own.
 *
 * Loaded before play-monsters.js, which calls KSBDMoves(api). Every move is one of the
 * KINDS below with an answer to each of its questions, all picked from lists, so the
 * computer can always play it. A saved move is { p: kind, name, <question>: answer };
 * clean() drops anything that isn't in the lists. build() turns one into the same
 * [slot, name, text, state, note, effects] the compendium's moves have (hooks/foe_blocks.py),
 * with effects from the list in hooks/foe_said.py that play.js already runs.
 *
 * To add a passive, add a line to TRAITS. The words matter: a hidden foe's moves are
 * shown to the players by what they say (struckBy in play.js).
 */
window.KSBDMoves = function (api) {
  "use strict";
  var esc = api.esc;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function upTo(a, b, word, none) { var out = []; for (var i = a; i <= b; i++) out.push([i, i === 0 ? none || "None" : i + (word ? " " + word + (i > 1 && word !== "Flame" && word !== "damage" ? "s" : "") : "")]); return out; }
  function pct(n) { return n + "%"; }
  function and(l) { return l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0] || ""; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ------------------------------------------------------------ what can be answered
  var STAT = ["Bleeding", "Blinded", "Dazed", "Immobile", "Pacified", "Poisoned", "Prone", "Sealed", "Stunned", "Vulnerable", "Weakened"].map(function (s) { return [s, s]; });
  var ST = [["", "No status"]].concat(STAT);
  var TURNS = [[1, "Until the end of its next turn"], [2, "For 2 rounds"]];
  var REACH = [[0, "Close"], [1, "Short"], [2, "Medium"], [3, "Long"]];
  var SHOVE = [["", "Nobody moves"], ["push1", "Push one band"], ["push2", "Push two bands"], ["pull1", "Pull one band"]];
  var PIERCE = [[0, "Armor counts"], [1, "Ignores 1 Armor"], [2, "Ignores 2 Armor"], [99, "Ignores all Armor"]];
  var YES = [["", "No"], [1, "Yes"]];
  var IFS = { bloodied: "who is bloodied", ganged: "that another enemy attacked this round", "Prone|Immobile": "that is Prone or Immobile", Dazed: "that is Dazed", Poisoned: "that is Poisoned", Vulnerable: "that is Vulnerable", Weakened: "that is Weakened", Blinded: "that is Blinded", Bleeding: "that is Bleeding", Pacified: "that is Pacified", peer: "of its own Tier or higher", lit: "at Halo 3 or more", devil: "that is a devil" };
  var COND = Object.keys(IFS).map(function (k) { return [k, "Someone " + IFS[k].replace(/^that /, "who ").replace("who another", "another")]; });

  // a status as the rules' effects have it, and in words. Poison stays until it's cured
  function lasts(s) { return s === "Poisoned" || s === "Bleeding"; } // until it spends an action on it
  function st(s, turns) { return [s, lasts(s) ? 99 : +turns || 1]; }
  function stText(list, turns) { var l = list.filter(Boolean); return and(l) + (l.length === 1 && lasts(l[0]) ? "" : +turns === 2 ? " for 2 rounds" : " until the end of its next turn"); }
  function moved(x, k) { if (k === "pull1") x.pull = 1; else if (k) x.push = +k.slice(4); }
  function moveText(k, who) { return k === "pull1" ? "pulls " + who + " one band closer" : "pushes " + who + (k === "push2" ? " two bands" : " one band"); }
  function pierceText(n) { return +n === 99 ? "ignores Armor" : "ignores " + n + " Armor"; }

  // passives and interrupts: [key, group, label, text, effects, least, most, usual]. A number goes in for n
  var TRAITS = [
    ["flies", "Getting about", "It flies", "it flies.", function () { return { flies: 1 }; }],
    ["slip", "Getting about", "Moves for free", function (n) { return "once a round, move " + (n > 1 ? "two bands" : "one band") + " for free."; }, function (n) { return { slip: n }; }, 1, 2, 1, "Bands"],
    ["nodiff", "Getting about", "Ignores Difficult ground", "it ignores Difficult ground.", function () { return { noDiff: 1 }; }],
    ["leave", "Getting about", "Leaves Close for free", "leaving Close costs it nothing.", function () { return { noWithdraw: 1 }; }],
    ["hide", "Getting about", "Starts hidden", "starts the fight Concealed.", function () { return { hide: 1 }; }],
    ["smoke", "Getting about", "Slips away when bloodied", "once a fight, when bloodied, it becomes Concealed and moves one band.", function () { return { smoke: 1 }; }],
    ["steady", "Hard to kill", "Can't be moved", "it can't be pushed, pulled or made Prone.", function () { return { steady: 1, immune: ["Prone"] }; }],
    ["hide2", "Hard to kill", "Thick hide", function (n) { return "every Strike deals " + n + " less damage to it, on top of Armor. The Art doesn't."; }, function (n) { return { dr: n }; }, 1, 3, 1, "Less damage"],
    ["last", "Hard to kill", "Refuses to drop", "once a fight, when a Strike would drop it, it is left at 1 HP instead.", function () { return { last: {} }; }],
    ["halve", "Hard to kill", "Sheds a wound", "once a fight, halve the damage of one Strike against it.", function () { return { halve: 1 }; }],
    ["mirror", "Hard to kill", "Turns a miss back", "once a round, a Strike that misses it turns back on whoever made it, for half.", function () { return { mirror: 1 }; }],
    ["shake", "Hard to kill", "Shakes everything off", "it clears every status on itself at the start of each of its turns.", function () { return { clear: "all" }; }],
    ["norout", "Hard to kill", "Never routs", "it never routs.", function () { return { noRout: 1 }; }],
    ["mindless", "Hard to kill", "Mindless", "mindless; it never routs.", function () { return { mindless: 1, noRout: 1 }; }],
    ["regrow", "Hard to kill", "Grows a body back (mobs)", "once a round, at the start of its turn, it gets back one lost body.", function () { return { regrow: 1 }; }],
    ["ambush", "On the attack", "First Strike hits harder", function (n) { return "its first Strike gets +1 boon and +" + n + " damage."; }, function (n) { return { first: { boon: 1, edge: n } }; }, 1, 6, 2, "Damage"],
    ["charge", "On the attack", "Charges", function (n) { return "a Strike after a Rush deals +" + n + " damage."; }, function (n) { return { charge: { edge: n } }; }, 1, 5, 1, "Damage"],
    ["feeds", "On the attack", "Feeds on the fallen", function (n) { return "when it drops someone, it gains " + n + " Flame."; }, function (n) { return { drop: n }; }, 1, 4, 3, "Flame"],
    ["named", "On the attack", "Takes Flame each turn", function (n) { return "at the start of its turn, someone within Long loses " + n + " Flame."; }, function (n) { return { named: n }; }, 1, 3, 1, "Flame"],
    ["noload", "On the attack", "Its guns never need loading", "its guns never need loading.", function () { return { noLoad: 1 }; }],
    ["ward", "Hurts whoever is near", "Hurts anyone who comes close", function (n) { return "anyone who moves to Close with it takes " + n + " damage."; }, function (n) { return { ward: n }; }, 1, 6, 2, "Damage"],
    ["aura", "Hurts whoever is near", "Hurts anyone who stays close", function (n) { return "anyone who ends their turn at Close with it takes " + n + " damage."; }, function (n) { return { aura: { end: n, r: 0 } }; }, 1, 6, 3, "Damage"],
    ["counter", "Interrupts (one a round)", "Answers a miss", "once a round, interrupt, after someone misses it, Press them.", function () { return { counter: 1 }; }],
    ["over", "Interrupts (one a round)", "Overbears a clash", "when its Strike is clashed and it's tied or losing, it can spend its interrupt to add more Flame to its total.", function () { return { overbear: 1 }; }],
    ["bodyguard", "Interrupts (one a round)", "Steps in front of a friend", "take a Strike meant for an ally at Close.", function () { return { shield: {} }; }],
    ["halfguard", "Interrupts (one a round)", "Shares a friend's wound", "halve the damage of a Strike against an ally at Close; it takes the other half.", function () { return { shield: { half: 1 } }; }],
    ["foresee", "Interrupts (one a round)", "Calls the blow", function (n) { return "once a round, interrupt, when an ally within Short is attacked, that ally gets +" + n + " Defense against it."; }, function (n) { return { foresee: n }; }, 1, 4, 2, "Defense"],
    ["postto", "Interrupts (one a round)", "Lets nobody come close", "Press anyone who moves to Close with it.", function () { return { post: "to" }; }],
    ["postaway", "Interrupts (one a round)", "Lets nobody leave", "when someone moves away from Close with it, Press them; on a hit they stop moving.", function () { return { post: "away" }; }]
  ], BYT = {};
  TRAITS.forEach(function (t) { BYT[t[0]] = t; });

  // the kinds: q are the questions [key, label, answers, usual, when it's asked], fx the effects
  // (null until it does something) and text what it says
  var KINDS = {
    strike: { label: "What its Strikes do", name: "Cruel Blow", hint: "Something its ordinary Strikes add when they hit.",
      q: [["st", "It leaves them", ST, ""], ["turns", "For how long", TURNS, 1, function (m) { return m.st && !lasts(m.st); }], ["shove", "It moves them", SHOVE, ""], ["pierce", "Armor", PIERCE, 0], ["gain", "It gains", upTo(0, 3, "Flame", "No Flame"), 0],
        ["who", "Who else it hits, for half", [["", "Nobody"], ["burst", "Everyone at Close to the target"], ["sweep", "Every hero in its reach"], ["wave", "Every hero as far off as the target"]], ""]],
      fx: function (m) { var x = {}; if (m.st) x.hit = [st(m.st, m.turns)]; moved(x, m.shove); if (+m.pierce) x.pierce = +m.pierce; if (+m.gain) x.gain = +m.gain; if (m.who) x[m.who] = 1; return x; },
      text: function (m) {
        var hit = [], more = [];
        if (m.st) hit.push("leaves the target " + stText([m.st], m.turns));
        if (m.shove) hit.push(moveText(m.shove, "it"));
        if (+m.gain) hit.push("gives this enemy " + m.gain + " Flame");
        if (+m.pierce) more.push("a Strike that " + pierceText(m.pierce));
        if (m.who) more.push({ burst: "a Strike that also hits everyone else at Close to its target, for half (a Burst)", sweep: "a Strike that also hits every other hero in its reach, for half (a Sweep)", wave: "a Strike that also hits every other hero as far off as its target, for half (a Wave)" }[m.who]);
        return cap(more.concat(hit.length ? ["a Strike that hits " + and(hit)] : []).join(". ").replace(/\. a /g, ". A ")) + ".";
      } },
    press: { label: "What its Presses do", name: "Heavy Hand", hint: "A Press never misses, so keep these small.",
      q: [["st", "The first on each hero leaves them", ST, ""], ["gain", "The first on each hero gives it", upTo(0, 3, "more Flame", "No more Flame"), 0], ["drain", "Takes 1 Flame from them", YES, ""], ["guard", "Guard it takes off", [[0, "1, as usual"], [1, "2"], [2, "3"]], 0]],
      fx: function (m) { var x = {}; if (m.st) x.pressSt = [m.st]; if (+m.gain) x.pressGain = +m.gain; if (m.drain) x.pressDrain = 1; if (+m.guard) x.pressGuard = +m.guard; return x; },
      text: function (m) {
        var out = [];
        if (m.st) out.push("the first time it Presses each character, they're " + m.st);
        if (+m.gain) out.push("the first time it Presses each character, it gains " + m.gain + " more Flame");
        if (m.drain || +m.guard) out.push("a Press that hits " + and([m.drain && "takes 1 Flame from the target", +m.guard && "lowers the target's Guard by " + (1 + +m.guard) + " instead of 1"].filter(Boolean)));
        return cap(out.join(". ").replace(/\. (.)/g, function (a, c) { return ". " + c.toUpperCase(); })) + ".";
      } },
    vs: { label: "Better against some", name: "Smells Weakness", hint: "It does more to someone who is already in trouble.",
      q: [["if", "Against", COND, "bloodied"], ["boon", "Boons to hit", upTo(0, 2, "boon"), 1], ["edge", "More damage", upTo(0, 6), 0], ["pierce", "Armor", PIERCE.filter(function (p) { return p[0] !== 2; }), 0], ["st", "On a hit, it leaves them", ST, ""], ["drain", "On a hit, they lose", upTo(0, 3, "Flame", "No Flame"), 0]],
      fx: function (m) { var v = { "if": m["if"] }; if (+m.boon) v.boon = +m.boon; if (+m.edge) v.edge = +m.edge; if (+m.pierce) v.pierce = +m.pierce; if (m.st) v.st = [st(m.st, 1)]; if (+m.drain) v.drain = +m.drain; return Object.keys(v).length > 1 ? { vs: [v] } : {}; },
      text: function (m) {
        var out = [+m.boon && "+" + m.boon + (+m.boon > 1 ? " boons" : " boon"), +m.edge && "+" + m.edge + " damage"].filter(Boolean), more = [+m.pierce && "it " + pierceText(m.pierce), m.st && "a hit leaves them " + stText([m.st], 1), +m.drain && "a hit costs them " + m.drain + " Flame"].filter(Boolean);
        return cap((out.length ? and(out) + " " : "") + "against someone " + IFS[m["if"]] + (more.length ? "; " + and(more) : "")) + ".";
      } },
    trait: { label: "Passive or interrupt", hint: "Something about it that's always on, or that it does out of turn.",
      q: [["t", "Which", TRAITS.map(function (t) { return [t[0], t[2], t[1]]; }), "flies"], ["n", function (m) { return BYT[m.t][8]; }, function (m) { var t = BYT[m.t]; return t[5] ? upTo(t[5], t[6]) : [["", ""]]; }, function (m) { return BYT[m.t][7] || ""; }, function (m) { return !!BYT[m.t][5]; }]],
      slot: function (m) { return /^Interrupt/.test(BYT[m.t][1]) ? "Interrupt" : ""; },
      fx: function (m) { return BYT[m.t][4](+m.n); },
      text: function (m) { var t = BYT[m.t][3]; return cap(typeof t === "function" ? t(+m.n) : t); } },
    immune: { label: "Shrugs off statuses", name: "Hardened", hint: "Statuses it can never have.",
      q: [["a", "It can't be", STAT, "Poisoned"], ["b", "or", ST, ""], ["c", "or", ST, ""]],
      fx: function (m) { return { immune: uniq([m.a, m.b, m.c]) }; },
      text: function (m) { var l = uniq([m.a, m.b, m.c]); return "It can't be " + (l.length > 1 ? l.slice(0, -1).join(", ") + " or " + l[l.length - 1] : l[0]) + "."; } },
    gambit: { label: "Gambit", name: "Dirty Trick", hint: "Costs Flame and takes the place of its Strike. In the compendium one status costs about 3 Flame, two cost 4 or 5, and Stunned 5 or 6.",
      q: [["cost", "Costs", upTo(1, 8, "Flame"), 3], ["who", "Who it hits", [["", "One hero"], ["all", "Every hero at Close"]], ""], ["r", "From as far as", REACH, 1, function (m) { return !m.who; }], ["st", "It leaves them", ST, "Dazed"], ["st2", "and", ST, ""], ["turns", "For how long", TURNS, 1, function (m) { return m.st || m.st2; }],
        ["shove", "It moves them", SHOVE, "", function (m) { return !m.who; }], ["dmg", "Damage", upTo(0, 12, "damage", "No damage"), 0, function (m) { return !m.who; }], ["drain", "They lose", upTo(0, 4, "Flame", "No Flame"), 0, function (m) { return !m.who; }]],
      slot: function (m) { return "Gambit (" + m.cost + " Flame)"; },
      fx: function (m) {
        var g = { cost: +m.cost, r: +m.r }, l = uniq([m.st, m.st2]);
        if (l.length) g.st = l.map(function (s) { return st(s, m.turns); });
        if (m.who) { if (!l.length) return {}; g.r = 0; g.burst = 1; }
        else { moved(g, m.shove); if (+m.dmg) g.dmg = +m.dmg; if (+m.drain) g.drain = +m.drain; }
        return Object.keys(g).length > 2 ? { gam: [g] } : {};
      },
      text: function (m) {
        var l = uniq([m.st, m.st2]), out = [l.length && "is " + stText(l, m.turns)];
        if (m.who) return "Everyone hit at Close " + out[0] + ".";
        if (+m.dmg) out.push("takes " + m.dmg + " damage");
        if (+m.drain) out.push("loses " + m.drain + " Flame");
        if (m.shove) out.push("is " + (m.shove === "pull1" ? "pulled one band closer" : m.shove === "push2" ? "pushed two bands" : "pushed one band"));
        return "At " + REACH[+m.r][1] + ", the target " + and(out.filter(Boolean)) + ".";
      } },
    help: { label: "Helps its friends", name: "Rally", hint: "An action it takes for the enemies on its side.",
      q: [["who", "Who it helps", [["one", "One friend"], ["all", "Every friend"]], "one"], ["r", "As far as", REACH, 2], ["flame", "They gain", upTo(0, 3, "Flame", "No Flame"), 2], ["bodies", "A mob gets back", upTo(0, 3, "body", "No bodies").map(function (o) { return [o[0], String(o[1]).replace("bodys", "bodies")]; }), 0, function (m) { return +m.flame; }], ["clear", "They shake off a status", YES, ""], ["once", "How often", [["", "Every round"], [1, "Once a fight"]], ""]],
      slot: function () { return "Action"; },
      fx: function (m) { if (!+m.flame && !m.clear) return {}; var a = { r: +m.r, who: m.who === "all" ? "all" : +m.bodies ? "either" : "one" }; if (+m.flame) { a.flame = +m.flame; if (+m.bodies) a.bodies = +m.bodies; } if (m.clear) a.clear = 1; if (m.once) a.once = 1; return { acts: [a] }; },
      text: function (m) {
        var b = +m.flame && +m.bodies ? (+m.bodies > 1 ? m.bodies + " bodies" : "one body") : "", all = m.who === "all";
        return (m.once ? "Once a fight, " : "") + cap2(m.once, (all ? "every ally" : "an ally") + " within " + REACH[+m.r][1] + " " + and([+m.flame && "gains " + m.flame + " Flame", m.clear && "clears one status"].filter(Boolean)) + (b ? all ? "; a mob gets back " + b : ", or a mob gets back " + b : "")) + ".";
      } },
    lead: { label: "Leads a mob", name: "Give the Order", hint: "A mob on its side attacks again, now, on its order.",
      q: [["gain", "It also gains", upTo(0, 2, "Flame", "No Flame"), 1]],
      slot: function () { return "Action"; },
      fx: function (m) { var x = { leads: "gives the order: the legion attacks now" }; if (+m.gain) x.leadFlame = +m.gain; return x; },
      text: function (m) { return "A mob it leads makes an attack now" + (+m.gain ? ", and it gains " + m.gain + " Flame" : "") + "."; } },
    sig: { label: "Signature", name: "Everything It Has", once: true, hint: "Its biggest moment, once a fight. An elite or a Legend can use it at Halo 6; anyone can once they're bloodied.",
      q: [["when", "When", [["", "Halo 6 or bloodied"], ["bloodied", "Only when bloodied"]], ""],
        ["how", "What it is", [["strike", "One great Strike"], ["within", "Every hero near it"], ["field", "Everyone near it, friends too"], ["band", "A wave: every hero at one distance"], ["zone", "One zone, friends too"], ["self", "Something it does for itself"]], "strike"],
        ["r", "As far as", REACH, 1, area], ["dmg", "Strike damage, with all its Flame", YES, 1, area], ["st", "It leaves them", ST, "", function (m) { return m.how !== "self"; }], ["turns", "For how long", TURNS, 1, function (m) { return m.how !== "self" && m.st && !lasts(m.st); }],
        ["push", "It pushes them", [[0, "No"], [1, "One band"], [2, "Two bands"]], 0, area],
        ["arm", "Armor", [["", "Armor counts"], [1, "Ignores all Armor"]], "", great], ["big", "The Strike is", [["", "Ordinary"], ["declared", "Declared"], ["scale", "Declared, and ignores Scale"]], "", great], ["fold", "It crosses the map to them first", YES, "", great],
        ["flame", "It gains", upTo(0, 6, "Flame", "No Flame"), 0], ["clear", "It clears its statuses", YES, ""], ["hide", "It becomes Concealed", YES, ""], ["foe", "It calls for", "foes", ""], ["n", "How many bodies", upTo(4, 10), 6, function (m) { return m.foe && api.isMob(m.foe); }]],
      slot: function () { return "sig"; },
      fx: function (m) {
        var s = {}, me = {}, hit = m.st ? [st(m.st, m.turns)] : null, does = false;
        if (m.when) s.when = m.when;
        if (+m.flame) me.flame = +m.flame; if (m.clear) me.clear = 1; if (m.hide) me.hide = 1;
        if (Object.keys(me).length) { s.self = me; does = true; }
        if (m.foe) { s.spawn = [m.foe, api.isMob(m.foe) ? +m.n : 0]; does = true; }
        if (great(m)) { s.strike = {}; if (hit) s.strike.st = hit; if (m.arm) s.strike.pierce = 99; if (m.big) s.strike.declared = 1; if (m.big === "scale") s.strike.ignScale = 1; if (m.fold) s.strike.fold = 1; does = true; }
        else if (m.how !== "self" && (m.dmg || hit || +m.push)) { s.area = m.how; s.r = +m.r; if (m.dmg) s.dmg = 1; if (hit) s.st = hit; if (+m.push) s.push = +m.push; does = true; if (!m.dmg && !hit) { s.area = "within"; } }
        return does ? { sig: s } : {};
      },
      text: function (m) {
        var out = [], far = REACH[+m.r] && REACH[+m.r][1], then = [m.st && "leaves them " + stText([m.st], m.turns), +m.push && "pushes them " + (+m.push > 1 ? "two bands" : "one band")].filter(Boolean);
        var self = [+m.flame && "gains " + m.flame + " Flame", m.clear && "clears every status on itself", m.hide && "becomes Concealed"].filter(Boolean);
        if (self.length) out.push("it " + and(self));
        if (m.foe) out.push((api.isMob(m.foe) ? "a mob of " + m.n + " " : "") + api.foeName(m.foe) + " joins the fight at Close to it");
        if (great(m)) out.push((m.fold ? "it crosses to anyone on the map and makes " : "it makes ") + (m.big ? "a Declared Strike" : "a Strike") + (m.arm || m.big === "scale" ? " that ignores " + and([m.arm && "Armor", m.big === "scale" && "Scale"].filter(Boolean)) : "") + (m.st ? "; on a hit the target is " + stText([m.st], m.turns) : ""));
        else if (m.how !== "self" && (m.dmg || then.length)) out.push({ within: "it catches every hero within " + far, field: "it catches everyone within " + far + ", friend or not", band: "a Wave out to " + far + " catches every hero at one distance", zone: "it catches everyone in one zone within " + far + ", friend or not" }[!m.dmg && !m.st ? "within" : m.how] + ": " + and([m.dmg && "Strike damage at its full Flame"].filter(Boolean).concat(then.length ? ["it " + and(then)] : [])));
        return "Once a fight, " + (m.when ? "when bloodied, " : "") + out.join("; ") + ".";
      } },
    fall: { label: "When it drops", name: "Last Act", hint: "One last thing as it goes down.",
      q: [["boom", "It explodes", [["", "No"], ["edge", "For its damage bonus"], ["tier2", "For twice its Tier in damage"]], "edge"], ["r", "As far as", REACH.slice(0, 2), 0, function (m) { return m.boom; }], ["foe", "It leaves behind", "foes", ""], ["n", "How many bodies", upTo(4, 10), 4, function (m) { return m.foe && api.isMob(m.foe); }]],
      fx: function (m) { var x = {}; if (m.boom) x.boom = { dmg: m.boom, r: +m.r }; if (m.foe) x.spawn = [m.foe, api.isMob(m.foe) ? +m.n : 0]; return x; },
      text: function (m) { return "When it drops, " + and([m.boom && "it bursts: " + (m.boom === "edge" ? "damage equal to its damage bonus" : "damage equal to twice its Tier") + " to everyone " + (+m.r ? "within Short" : "at Close"), m.foe && (api.isMob(m.foe) ? "a mob of " + m.n + " " : "") + api.foeName(m.foe) + " appears where it fell"].filter(Boolean)) + "."; } },
    phase: { label: "New phase", name: "True Face", legend: true, hint: "A Legend changes when it's bloodied (phase 2) and again at a quarter of its HP (phase 3), and shakes off its statuses each time.",
      q: [["at", "Which", [[2, "Phase 2, when bloodied"], [3, "Phase 3, at a quarter HP"]], 2], ["Def", "Defense", shift(3), 0], ["guard", "Guard", shift(3), 0], ["edge", "Damage bonus", shift(4), 0], ["st", "Its Strikes leave the target", ST, ""], ["who", "Its Strikes become", [["", "No different"], ["burst", "A Burst"], ["sweep", "A Sweep"], ["wave", "A Wave"]], ""], ["pierce", "Its Strikes ignore Armor", YES, ""],
        ["heal", "It regains", [[0, "No HP"], [10, "10% of its HP"], [25, "25% of its HP"], [50, "Half of its HP"]], 0], ["clear", "It clears its statuses every turn", YES, ""], ["boom", "It explodes as it changes", YES, ""], ["foe", "It calls for", "foes", ""], ["n", "How many bodies", upTo(4, 10), 6, function (m) { return m.foe && api.isMob(m.foe); }]],
      slot: function (m) { return "phase" + m.at; },
      fx: function (m) {
        var p = {}, o = {};
        ["Def", "guard", "edge"].forEach(function (k) { if (+m[k]) p[k] = +m[k]; });
        if (m.st) p.hit = [st(m.st, 1)]; if (m.who) p[m.who] = 1; if (m.pierce) p.pierce = 99; if (+m.heal) p.healNow = +m.heal / 100; if (m.clear) p.clear = "all";
        if (m.boom) p.boomNow = { dmg: "tier2", r: 0 }; if (m.foe) p.spawnNow = [m.foe, api.isMob(m.foe) ? +m.n : 0];
        if (!Object.keys(p).length) return {};
        o[m.at] = p; return { phase: o };
      },
      // no round brackets here: play.js reads a phase's "Name (what it does)" as moves of their own
      text: function (m) {
        var n = [["Def", "Defense"], ["guard", "Guard"], ["edge", "Damage"]].filter(function (k) { return +m[k[0]]; }).map(function (k) { return k[1] + " " + (m[k[0]] > 0 ? "+" + m[k[0]] : "−" + -m[k[0]]); });
        var out = [m.boom && "it explodes: damage equal to twice its Tier to everyone at Close", +m.heal && "it regains " + (+m.heal === 50 ? "half" : pct(m.heal)) + " of its HP", m.foe && (api.isMob(m.foe) ? "a mob of " + m.n + " " : "") + api.foeName(m.foe) + " joins the fight", n.length && and(n), m.st && "a Strike that hits leaves the target " + stText([m.st], 1), m.who && "its Strikes become a " + cap(m.who), m.pierce && "its Strikes ignore Armor", m.clear && "it clears every status on itself at the start of each of its turns"].filter(Boolean);
        return cap(out.join("; ")) + ".";
      } }
  };
  function area(m) { return /^(within|field|band|zone)$/.test(m.how); }
  function great(m) { return m.how === "strike"; }
  function uniq(l) { return l.filter(function (s, i) { return s && l.indexOf(s) === i; }); }
  function cap2(no, s) { return no ? s : cap(s); }
  function shift(n) { var out = []; for (var i = -n; i <= n; i++) out.push([i, i > 0 ? "+" + i : i < 0 ? "−" + -i : "No change"]); return out; }

  // ------------------------------------------------------------ a move's record
  function val(x, m) { return typeof x === "function" ? x(m) : x; }
  function answers(q, m) { return q[2] === "foes" ? [["", "Nobody"]].concat(api.foes().map(function (k) { return [k, api.foeName(k)]; })) : val(q[2], m); }
  function clean(m) {
    if (!m || typeof m !== "object" || !has(KINDS, m.p)) return null;
    var o = { p: m.p, name: String(m.name === undefined || m.name === null ? "" : m.name).replace(/[<>]/g, "").replace(/\s+/g, " ").slice(0, 40) };
    KINDS[m.p].q.forEach(function (q) {
      var l = answers(q, o), hit = l.filter(function (a) { return String(a[0]) === String(m[q[0]]); })[0], d = val(q[3], o);
      o[q[0]] = hit ? hit[0] : l.some(function (a) { return a[0] === d; }) ? d : l[0][0];
    });
    return o;
  }
  function title(m) { return m.name.trim() || (m.p === "trait" ? BYT[m.t][2] : KINDS[m.p].name); }
  // the move as the compendium's are, or null while it does nothing. `names`: those taken already, as its once-a-round marks go by name
  function build(m, names) {
    var K = KINDS[m.p], fx = K.fx(m), n = title(m), text, i = 2;
    if (!Object.keys(fx).length) return null;
    if (names) { while (names.indexOf(n) >= 0) n = title(m) + " " + i++; names.push(n); }
    text = K.text(m);
    ["gam", "acts"].forEach(function (k) { (fx[k] || []).forEach(function (r) { r.n = n; }); });
    if (fx.sig) { fx.sig.name = n; fx.sig.text = text; }
    return [K.slot ? K.slot(m) : "", n, text, "run", "", fx];
  }

  // ------------------------------------------------------------ the form for one
  function opt(v, text, on) { return '<option value="' + esc(String(v)) + '"' + (on ? " selected" : "") + ">" + esc(text) + "</option>"; }
  function field(q, m, i) {
    if (q[4] && !q[4](m)) return "";
    var l = q[2] === "foes" ? null : answers(q, m), k = q[0], groups = [], html;
    if (!l) html = opt("", "Nobody", !m[k]) + api.byTier(api.foes(), m[k]);
    else if (l[0][2]) {
      l.forEach(function (a) { if (groups.indexOf(a[2]) < 0) groups.push(a[2]); });
      html = groups.map(function (g) { return '<optgroup label="' + esc(g) + '">' + l.filter(function (a) { return a[2] === g; }).map(function (a) { return opt(a[0], a[1], a[0] === m[k]); }).join("") + "</optgroup>"; }).join("");
    } else html = l.map(function (a) { return opt(a[0], a[1], a[0] === m[k]); }).join("");
    return "<label>" + esc(val(q[1], m)) + ' <select data-mon-made="' + k + '" data-n="' + i + '">' + html + "</select></label>";
  }
  function form(m, i) {
    var K = KINDS[m.p], b = build(m);
    return '<fieldset class="kpc-way kpo-made"><legend>' + esc(K.label) + '</legend><label>Name <input type="text" maxlength="40" data-mon-made="name" data-n="' + i + '" placeholder="' + esc(title(Object.assign({}, m, { name: "" }))) + '" value="' + esc(m.name) + '"></label><p class="kp-hint">' + esc(K.hint) + '</p><div class="kpo-grid">' +
      K.q.map(function (q) { return field(q, m, i); }).join("") + "</div>" + (b ? '<p class="kpo-says"><b>In play:</b> ' + esc(b[2]) + "</p>" : '<p class="kpf-warn">It does nothing yet, so it\'s left out. Pick something for it to do.</p>') +
      '<button type="button" class="kp-btn kp-sm" data-mon="unmake" data-id="' + i + '">Remove</button></fieldset>';
  }
  return { KINDS: KINDS, TRAITS: TRAITS, clean: clean, build: build, form: form, title: title, fresh: function (p) { return clean({ p: p }); } };
};
