/* KSBD character builder: the guided lesson.
 *
 * A coach card takes a new player through a Tier I character one choice at a
 * time. Each step shows only the part of the builder it's about, says what the
 * choice does, and can pick for them. It runs on creator.js through
 * window.KSBDCreator, on a sheet of its own: the character already in the
 * builder is untouched until the player taps Keep at the end.
 *
 * Opened at app/creator/#tutorial, from Tutorial on the app's title screen.
 * Check it with: node tools/play-fights/creator-tutorial.js <built site>
 */
(function () {
  "use strict";
  var C = window.KSBDCreator;
  if (!C || location.hash !== "#tutorial") return;
  var root = C.root, D = C.D;
  // the lesson so far, for a reload or a trip to the title screen; gone when the app closes
  var HELD = "ksbd-creator-lesson";
  var mine = null, at = 0, resumed = false, kept = false;

  // ------------------------------------------------------------ picking for them
  // The quick-start template nearest to what they've chosen: its choices are
  // known to work together.
  function guide() {
    var T = C.templates, S = C.S;
    return T.filter(function (t) { return t.discipline === S.discipline; })[0] || T.filter(function (t) { return t.path === S.path; })[0] || T[0];
  }
  function starterStyle() {
    var names = [];
    [guide()].concat(C.templates).forEach(function (t) { names = names.concat(Object.keys(t.nodes)); });
    return names.filter(function (n) { return !C.treeBlock(C.tree(n)) && (C.has(n, "root") || !C.nodeGate(n, "root")); })[0] || "";
  }
  // no Form yet, and too little XP left for one: everything went on extras in earlier steps
  function formShort() { var st = starterStyle(); return !C.forms().length && !!st && !C.canPay(st, "root"); }
  // the first step where XP was spent on extras
  function spentAt() {
    var S = C.S, on = {
      Abilities: C.extraAbilities() || C.abilities().some(function (a) { return S.abilities[a.name].talents.length; }),
      Body: C.groupDots("Body") > C.groupMax, Spirit: C.groupDots("Spirit") > C.groupMax,
      Actions: C.actionsBought(), Specialties: C.specsBought()
    };
    for (var i = 0; i < STEPS.length; i++) if (on[STEPS[i].name]) return i;
    return -1;
  }
  // an Origin can change what a style costs (an Angel's first Form is free): only the ones they can still pay for
  function originFits(o) {
    var S = C.S, was = S.origin;
    S.origin = o.name;
    var ok = C.xpLeft() >= 0;
    S.origin = was;
    return ok;
  }
  function placed(g) { return C.groupDots(g) - D.attributes.filter(function (a) { return a.group === g; }).length; }
  function toPlace(g) { return Math.max(0, C.groupMax - C.groupDots(g)); }
  function pickAttributes(g) {
    var S = C.S, want = guide().attributes, names = D.attributes.filter(function (a) { return a.group === g; }).map(function (a) { return a.name; });
    if (!placed(g)) names.forEach(function (n) { S.attributes[n] = want[n]; });
    // some dots are down already: top up toward the template's spread
    while (toPlace(g)) names.slice().sort(function (a, b) { return (want[b] - S.attributes[b]) - (want[a] - S.attributes[a]); }).slice(0, 1).forEach(function (n) { S.attributes[n]++; });
  }
  function pickActions() {
    var S = C.S, want = guide().actions, left = C.actionsFree() - C.actionsUsed();
    var order = Object.keys(want).concat(C.shuffle(D.actions.map(function (a) { return a.name; })));
    order.forEach(function (n) { while (left > 0 && (S.actions[n] || 0) < (want[n] || C.actionTop)) { S.actions[n] = (S.actions[n] || 0) + 1; left--; } });
  }
  function pickNodes() {
    var S = C.S, n = 0;
    if (S.path === "Art") {
      var ok = function (w) { return !C.knows(w) && !C.wordGate(w); };
      var words = (guide().discipline === S.discipline ? guide().words || [] : []).concat(C.shuffle(D.art.verbs.map(function (v) { return v.name; })))
        .concat(D.art.subjects.filter(function (x) { return x.colour === C.homeColour(); }).map(function (x) { return x.name; }));
      while (n++ < 12) { var w = words.filter(ok)[0]; if (!w) break; S.words.push(w); C.normalize(); }
      // Word-Smiths run out of Words at Tier I: the rest buys one more ability
      if (C.xpLeft() >= 3) C.disc().abilities.filter(function (a) { return !S.abilities[a.name] && !C.abilityBlock(a); }).slice(0, 1).forEach(function (a) { S.abilities[a.name] = C.newAbility(); });
      return;
    }
    var mineT = C.forms()[0].split("::")[0], plan = guide().nodes[mineT] || [];
    while (n++ < 12) {
      var open = plan.concat(C.tree(mineT).nodes.map(function (x) { return x.name; })).filter(function (id) { return !C.has(mineT, id) && !C.nodeGate(mineT, id) && C.canPay(mineT, id); });
      if (!open.length) break;
      C.owned(mineT).push(open[0]);
    }
  }
  function pickRelic() {
    var S = C.S;
    if (!C.relicMaterial()) S.relic.sample = C.pick(D.relics.samples.filter(function (r) { return r.rating <= C.artifact(); })).name;
    C.normalize();
    if (!C.relicOwned().length) { var p = C.relicPowers().filter(function (q) { return q.tier === 1 && !C.relicGate(q); })[0]; if (p && p.custom == null) S.relic.powers.push(p.name); }
  }

  // ------------------------------------------------------------ the lesson
  function plural(n, w, ws) { return n + " " + (n === 1 ? w : ws || w + "s"); }
  function bothHands() { return C.S.weapon.tags.indexOf("Two-handed") >= 0; }
  function isArt() { return C.S.path === "Art"; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // Each step: `tab` and `show` are the builder step and the sections of it on
  // screen (none: the whole step); text() is what the coach says; need() is what
  // has to be done before Next, or ""; more() is what could still be done, for a
  // step that can be skipped; pick() fills in what's missing; `nums` shows the
  // character's numbers on a phone too; when() leaves a step out.
  var STEPS = [
    { tab: "origin", show: [], name: "Welcome", next: "Start", text: function () {
        return "<b>Let's make a character.</b> We'll take it one choice at a time: who they are, how they fight, what they believe and what they carry. There are no wrong answers. If you're stuck, tap <b>Pick for me</b>, and you can always go back.";
      } },

    { tab: "origin", show: ["Origin"], name: "Origin", text: function () {
        var o = C.origin(), more = o.species ? " Servants also pick a <b>species</b>, or make their own." : o.orders ? " Angels also pick an <b>order</b>." : "";
        return "<b>What are they?</b> Tap a card, then read what's under it: they have a gift that's always on <b>in fights</b>, most have one <b>outside them</b> too, and their <b>Nature</b> is the flaw that gets them into trouble." + more;
      }, pick: function () { var o = C.pick(D.origins.filter(originFits)); if (!o) return; C.S.origin = o.name; if (o.species) C.S.people = C.pick(o.species).name; if (o.orders) C.S.order = C.pick(o.orders).name; } },

    { tab: "discipline", show: ["Path"], name: "Path", nums: true, text: function () {
        return "<b>How do they fight?</b> Iron holds the line, Edge kills fast, Breath recovers and outlasts, and Art casts spells. <b>Defense</b> is the total a foe has to reach to hit you, and <b>HP</b> is how much you can take. The Art has the most to read, so it's a harder first pick.";
      }, pick: function () { setPath(C.pick(D.paths.filter(function (p) { return !C.pathBlock(p.name) && p.name !== "Art"; })).name); } },

    { tab: "discipline", show: ["Discipline"], name: "Discipline", text: function () {
        return "<b>Their Discipline</b> is their job in a fight. Pick the one that sounds like fun. Its <b>core trait</b> works from the start. The Halo and Signature powers switch on later in a fight, as you spend Flame, the fuel for your attacks.";
      }, pick: function () { setDiscipline(guide().discipline); } },

    { tab: "discipline", show: ["Abilities"], name: "Abilities", text: function () {
        return "<b>Choose " + plural(C.freeAbilities(), "ability", "abilities") + ".</b> " + (C.look() === "flags" ? "Tap one to read it, then tap <b>Learn it</b>" : "Tap a name to take it") + ". Under each are two talents, small extras that cost " + C.talentCost + " XP apiece. You can leave them for later. The tag says when you use it: a <b>Strike</b> or <b>Action</b> on your turn, an <b>Interrupt</b> on someone else's, and a <b>Passive</b> is always on.";
      }, need: function () { var n = C.freeAbilities() - C.abilities().length; return n > 0 ? "Pick " + n + (C.abilities().length ? " more" : "") : ""; },
      pick: function () {
        guide().abilities.concat(C.shuffle(C.disc().abilities.map(function (a) { return a.name; }))).forEach(function (n) {
          if (C.abilities().length < C.freeAbilities() && !C.S.abilities[n] && C.disc().abilities.some(function (a) { return a.name === n && !C.abilityBlock(a); })) C.S.abilities[n] = C.newAbility();
        });
      } },

    attributes("Body", "<b>Their body.</b> Place 3 dots. Outside a fight you roll a die for each dot. In a fight, <b>3 dots in one gives you a perk</b>: with <b>Might</b> you hit harder, with <b>Grace</b> your first miss gets a second try, and with <b>Wits</b> you start fast. At 5 dots there’s a second perk, from Tier III."),
    attributes("Spirit", "<b>Their spirit.</b> 3 more dots. At 3 dots, <b>Presence</b> starts your fights with your Halo already lit, <b>Guile</b> makes sure your first trick on each foe works, and <b>Resolve</b> shrugs off the first status a foe puts on you."),

    { tab: "attributes", show: ["Actions"], name: "Actions", text: function () {
        return "<b>What are they good at outside a fight?</b> Place " + C.actionsFree() + " dots, up to " + C.actionTop + " in one. To try something risky you roll a die for each dot here, plus one for each dot in the Attribute that fits. The best die counts, and a 6 is a clean success.";
      }, need: function () { var n = C.actionsFree() - C.actionsUsed(); return n > 0 ? plural(n, "dot") + " to place" : ""; }, pick: pickActions },

    { tab: "attributes", show: ["Specialties"], name: "Specialties", text: function () {
        return "<b>Two things they do best.</b> Pick an action, then write a few words of your own, like <i>Sway: haggling</i> or <i>Sneak: rooftops</i>. You roll one more die whenever it fits.";
      }, more: function () { return C.specMax() > C.specCount(); },
      pick: function () {
        var S = C.S, all = guide().specialties.concat([["Sense", "reading lies"], ["Travel", "rooftops"], ["Sway", "haggling"]]);
        for (var i = 0; i < C.specMax(); i++) if (!S.specialties[i] || !S.specialties[i].t.trim()) {
          var q = all.filter(function (x) { return !S.specialties.some(function (y) { return y && y.t === x[1]; }); })[0];
          S.specialties[i] = { a: q[0], t: q[1] };
        }
      } },

    { tab: "trees", name: "Style", when: function () { return !isArt(); }, enter: function () { C.view(C.forms().length ? C.forms()[0].split("::")[0] : starterStyle()); },
      text: function () {
        var st = starterStyle();
        if (formShort()) return "<b>Not enough XP for a style.</b> A Form costs 3 XP and you have " + Math.max(0, C.xpLeft()) + " left. Tap <b>Free up XP</b> to go back to the extras you bought, and take something off.";
        return "<b>A martial style.</b> Each style is a tree, and the box at the top is its <b>Form</b>: the way you stand, and a bonus that's on all fight. Look through the styles, then tap <b>Learn it</b>." + (st ? " <b>" + esc(st) + "</b> is a good first one for you." : "");
      }, need: function () { return C.forms().length ? "" : "Learn a Form"; },
      pick: function () { if (C.forms().length || formShort()) return; var st = starterStyle(), g = guide(); C.owned(st).push("root"); C.view(st); if (g.clan && g.nodes[st] && !C.S.clan) C.S.clan = g.clan; } },

    { tab: "trees", name: "Spend XP", when: function () { return !isArt(); }, enter: function () { C.view(C.forms()[0].split("::")[0]); },
      text: function () {
        return "<b>Now grow the tree.</b> You have <b>" + C.xpLeft() + " XP</b> left. Tap a box to read it, then learn it. Boxes at your Tier cost 3 XP, and some need the one above them first. An <b>Active</b> or <b>Gambit</b> gives you something new to do, and a <b>Passive</b> just works.";
      }, more: function () { return C.xpLeft() >= 3; }, pick: pickNodes },

    { tab: "art", show: ["Subjects"], name: "Subject", when: isArt, text: function () {
        return "<b>The Art</b> is made of Words. A <b>subject</b> is what your magic works on. Your first one in " + esc(C.homeColour()) + ", your Discipline's colour, is free. Pick one from that list. It also gives you your <b>Form</b>, a bonus that's on all fight.";
      }, need: function () { return C.artColours().length ? "" : "Pick a subject"; },
      pick: function () { if (C.artColours().length) return; C.S.words.push(C.shuffle((guide().words || []).concat(D.art.subjects.map(function (x) { return x.name; }))).filter(function (w) { return D.art.subjects.some(function (x) { return x.name === w && x.colour === C.homeColour(); }) && !C.wordGate(w); })[0]); } },

    { tab: "art", show: ["Verbs", "Subjects", "Your spells"], name: "Spend XP", when: isArt, text: function () {
        return "<b>Now the verbs:</b> what your magic does. Every verb you know works with every subject you know, and each pair is a spell. You have <b>" + C.xpLeft() + " XP</b> left and most Words cost 3. Two or three verbs is a good start. Your spells are listed at the bottom.";
      }, more: function () { return C.xpLeft() >= 3; }, pick: pickNodes },

    { tab: "art", show: ["Implement"], name: "Implement", when: isArt, text: function () {
        return "<b>What do they cast through?</b> An <b>implement</b> is the thing a sorcerer focuses their will with. It's free, and it never needs a spare hand. Each has a small gift outside fights. If they lose it in a fight, their magic suffers until they get it back.";
      }, need: function () { return C.S.implement ? "" : "Pick an implement"; }, pick: function () { if (!C.S.implement) C.S.implement = C.pick(D.art.implements).name; } },

    { tab: "life", show: ["Convictions"], name: "Convictions", text: function () {
        return "<b>What would they fight for?</b> Write one big belief and two smaller ones: a person, a place or a promise. Acting on one in a fight gives you 1 Flame, and it's hard to talk you out of them.";
      }, more: function () { return C.S.convictions.some(function (c) { return !c.trim(); }); },
      pick: function () { var cs = C.shuffle(C.convictions); C.S.convictions = C.S.convictions.map(function (c) { return c.trim() ? c : cs.filter(function (x) { return C.S.convictions.indexOf(x) < 0; }).pop(); }).map(function (c, i, all) { return all.indexOf(c) === i ? c : cs[i]; }); } },

    { tab: "life", show: ["Creed"], name: "Creed", text: function () {
        return "<b>Their Creed</b> is the philosophy they live by. <b>XP</b> is what earns you more of it, so pick something you'd enjoy doing at the table. <b>Fight</b> is a small bonus in every fight.";
      }, need: function () { return C.S.creed ? "" : "Pick a Creed"; }, pick: function () { C.S.creed = guide().creed; } },

    { tab: "life", show: ["Merits"], name: "Merits", text: function () {
        return "<b>Who and what can they call on?</b> Spend " + plural(C.meritFree(), "point") + " on friends, money and favours. When one helps, add its dots to your roll. <b>Artifact</b> is different: at 2 dots you own a relic, a magic item with powers of its own.";
      }, more: function () { return C.meritPoints() < C.meritFree(); },
      pick: function () {
        var S = C.S, g = guide().merits, names = Object.keys(g).concat(C.shuffle(["Allies", "Contacts", "Resources", "Influence"])).filter(function (m) { return m !== "Artifact"; });
        for (var i = 0; C.meritPoints() < C.meritFree() && i < 30; i++) { var m = names[i % names.length]; if ((S.merits[m] || 0) < 2) S.merits[m] = (S.merits[m] || 0) + 1; }
      } },

    { tab: "gear", show: ["Weapon"], name: "Weapon", text: function () {
        return "<b>Their weapon.</b> Start from a sample, or name your own. <b>Damage</b> is what it adds to every hit: heavier hits harder, lighter hits more often. Then give it up to two <b>tags</b>, and set its <b>kind</b>, since some styles only work with a blade, a bow or bare hands.";
      }, more: function () { return !C.S.weapon.name && !C.S.weapon.tags.length; },
      pick: function () { var w = guide().weapon; C.S.weapon = Object.assign(C.blank().weapon, w, { tags: w.tags.slice(), kinds: (w.kinds || C.guessKinds(w)).slice() }); } },

    { tab: "gear", show: ["Your other hand"], name: "Other hand", nums: true, text: function () {
        var w = C.S.weapon, two = bothHands();
        return (two ? "<b>Both hands are full.</b> Their weapon is <b>Two-handed</b>, so it hits for 1 more and leaves no room for anything else. There's nothing to choose here."
          : "<b>What's in their other hand?</b> Their weapon fills one. A <b>shield</b> gives +1 Defense. A <b>second weapon</b> adds its tags to every attack, but only if it's <b>Paired</b>. An <b>empty</b> hand lets them use an item without spending their free move." + (C.artifact() >= 2 ? " A relic that's held goes here too." : "") + " They can swap in a fight, for that free move.") +
          (w.tags.indexOf("Thrown") >= 0 ? " Their weapon is <b>Thrown</b>, so it can hit someone at Short. Then it's gone until they walk over and pick it up." : "");
      }, pick: function () { var w = C.S.weapon; if (!bothHands() && C.S.hand.k === "empty" && !w.ranged && w.kinds.indexOf("Unarmed") < 0) C.S.hand.k = "shield"; } },

    { tab: "gear", show: ["Armour"], name: "Armour", nums: true, text: function () {
        return "<b>Their armour.</b> It adds to <b>Armor</b>, which comes off the damage of every hit you take. Light costs you nothing. Heavy is stronger, but you can't Sprint, and you're bad at sneaking, swimming and climbing." + (C.forms().length ? " Your stance has a say too: " + esc(C.formName(C.forms()[0])) + " allows " + C.armourLimit(C.forms()[0]) + "." : "");
      }, pick: function () {
        var want = guide().armour === "Heavy" ? ["Heavy", "Light", "None"] : ["Light", "None"], f = C.forms();
        C.S.armour = want.filter(function (w) { return !f.length || f.some(function (x) { return C.formFits(x, w); }); })[0];
      } },

    { tab: "gear", show: ["Relic"], name: "Relic", when: function () { return C.artifact() >= 2; }, text: function () {
        return "<b>Their relic.</b> Choose one from the list under <b>Powers</b>. Its first Tier I power is a gift, so take one now for free. The others cost XP, and you can wake them later.";
      }, more: function () { return !C.relicMaterial() || !C.relicOwned().length; }, pick: pickRelic },

    { tab: "gear", show: ["Consumables"], name: "Supplies", text: function () {
        return "<b>Up to three things to use up.</b> Each works once, and you can buy more between fights. You can skip this and come back to it.";
      }, more: function () { return !C.S.consumables.length; },
      pick: function () { C.shuffle(D.equipment.consumables.filter(function (c) { return !c.rare && c.slot !== "Outside a fight"; })).forEach(function (c) { if (C.S.consumables.length < 3 && C.S.consumables.indexOf(c.name) < 0) C.S.consumables.push(c.name); }); } },

    { tab: "loadout", show: ["Stances", "Active abilities", "Your turn at a glance"], name: "Loadout", enter: function () { if (!C.S.loadout.length) C.autoLoadout(); }, text: function () {
        var n = C.loadout().length;
        return "<b>What they bring to a fight.</b> You can ready " + C.maxLoadout + " active abilities at once. " +
          (n > C.maxLoadout ? "You have " + n + ", so choose. You can change them between fights." : n ? "All of yours fit, so they're in. You'll have to choose once you know more." : "You have none yet, since everything you took is always ready.") +
          (C.forms().length > 1 ? " Pick the stance they start in too." : "") + " <b>Your turn at a glance</b> sorts it all by when you use it.";
      }, pick: function () { C.loadout().forEach(function (c) { if (C.S.loadout.length < C.maxLoadout && C.S.loadout.indexOf(c.id) < 0) C.S.loadout.push(c.id); }); },
      more: function () { return C.S.loadout.length < Math.min(C.maxLoadout, C.loadout().length); } },

    { tab: "origin", show: ["Name", "Look and story"], name: "Name", text: function () {
        return "<b>Last, who are they?</b> Give them a name. How they look and where they come from can wait, but now you know what they do, it's a good time to guess.";
      }, need: function () { return C.S.name.trim() ? "" : "Give them a name"; }, pick: function () { if (!C.S.name.trim()) C.S.name = C.randomName(); } },

    { tab: "sheet", show: [], name: "Done", nums: true, text: function () {
        var S = C.S, left = C.checks().filter(function (w) { return w[0] === "todo"; }).map(function (w) { return w[1].replace(/\.$/, ""); });
        return "<b>Meet " + esc(S.name) + "</b>, " + (/^[AEIOU]/i.test(S.origin === "Servant" ? C.speciesName() : S.origin) ? "an " : "a ") + esc(S.origin === "Servant" ? C.speciesName() : S.origin) + " " + esc(S.discipline.replace(/^The /, "")) + ". Their sheet is below." +
          (left.length ? " Still open, for whenever you like: " + esc(left.join("; ").replace(/^./, function (c) { return c.toLowerCase(); })) + "." : "") +
          (mine && mine.name ? " The builder holds one character at a time, so keeping " + esc(S.name) + " takes " + esc(mine.name) + " off it. " + esc(mine.name) + " can still fight, but download them first if you want to change them later." : "");
      }, end: true }
  ];
  function attributes(g, text) {
    return { tab: "attributes", show: [g], name: g, nums: true, text: function () { return text; }, pick: function () { pickAttributes(g); },
      need: function () { return toPlace(g) ? plural(toPlace(g), "dot") + " to place" : ""; } };
  }
  function setPath(p) { if (C.S.path !== p) { C.S.path = p; setDiscipline(C.discsFor(p)[0].name); } }
  function setDiscipline(d) { if (C.S.discipline !== d) { C.S.discipline = d; C.S.abilities = {}; C.S.mastery = ""; C.S.masteries = []; } }

  function used() { return STEPS.filter(function (s) { return !s.when || s.when(); }); }
  function step() { return STEPS[at]; }
  // the next step from here that this character needs
  function move(by) {
    var i = at + by;
    while (STEPS[i] && STEPS[i].when && !STEPS[i].when()) i += by;
    if (STEPS[i]) go(i);
  }
  function go(i) {
    // changing your mind early on can undo what a later step needs: stop at the first gap
    for (var k = 0; k < i; k++) if ((!STEPS[k].when || STEPS[k].when()) && STEPS[k].need && STEPS[k].need()) { i = k; break; }
    at = i; C.S.tab = step().tab;
    if (step().enter) step().enter();
    // the app's list of lessons (play-intro.js) ticks this one off
    if (step().end) try { localStorage.setItem("ksbd-creator-tutorial-v1", "1"); } catch (e) { /* no storage */ }
    C.render();
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ the coach card
  var box = document.createElement("div");
  box.className = "kc-coach"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Coach");
  box.innerHTML = '<small></small><p aria-live="polite"></p><div class="kc-coachb"></div>';
  function btn(act, label, cls) { return '<button type="button" class="kc-btn' + (cls || "") + '" data-coach="' + act + '">' + label + "</button>"; }
  // on a phone only the buttons stay put as you scroll (creator-tutorial.css); this is how far the words above them go
  function tuck() { box.style.setProperty("--kc-words", Math.max(0, box.lastChild.offsetTop - 6) + "px"); }
  window.addEventListener("resize", tuck);
  function draw() {
    var k = box.firstChild, p = k.nextSibling, b = box.lastChild, s = step(), had = document.activeElement && box.contains(document.activeElement) && document.activeElement.dataset.coach, t, h;
    if (kept) {
      t = "<b>" + esc(C.S.name) + " is saved.</b> They're in the party list when you start a fight. This is the full builder: everything you just did is in the steps above, along with what the lesson left out.";
      h = '<a class="kc-btn primary" href="../">Title screen</a><a class="kc-btn" href="../#tutorial">Learn to fight</a><span class="kc-coachs"></span>' + btn("close", "Stay here");
    } else {
      var need = s.need ? s.need() : "", more = !need && s.more && s.more();
      t = s.text();
      h = (at ? btn("back", "Back") : "") +
        (s.end ? (mine && mine.name ? btn("save", "Download " + esc(mine.name)) : "") + btn("drop", "Throw away") + '<span class="kc-coachs"></span>' + btn("keep", "Keep " + esc(C.S.name), " primary")
          : (s.name === "Style" && formShort() ? (spentAt() < 0 ? "" : btn("free", "Free up XP")) : s.pick ? btn("pick", "Pick for me") : "") + (resumed ? btn("restart", "Start over") : "") +
            '<span class="kc-coachs"></span><button type="button" class="kc-btn primary" data-coach="next"' + (need ? ' aria-disabled="true"' : "") + ">" + (need ? esc(need) : s.next || (more ? "Skip" : "Next")) + "</button>");
    }
    var no = used().indexOf(step()), of = used().length - 2;
    k.textContent = kept || !no || no > of ? "" : step().name + ", " + no + " of " + of;
    if (p.innerHTML !== t) p.innerHTML = t;
    b.innerHTML = h;
    tuck();
    if (had) { var f = b.querySelector('[data-coach="' + had + '"]') || b.querySelector(".primary"); if (f) f.focus({ preventScroll: true }); }
  }
  // after each draw of the builder
  C.lesson.after = function (full) {
    root.classList.toggle("kc-learn", !kept);
    root.classList.toggle("kc-learn-start", !kept && !at);
    root.classList.toggle("kc-learn-nums", !kept && !!step().nums);
    if (full && !kept) {
      // only this step's part of the page
      Array.prototype.forEach.call(root.querySelectorAll(".kc-panel > .kc-sec"), function (x) {
        var h = x.querySelector("h3");
        x.hidden = !!step().show && step().show.indexOf(h ? h.textContent : "") < 0;
      });
    }
    if (!kept) try { sessionStorage.setItem(HELD, JSON.stringify({ at: at, build: C.S })); } catch (e) { /* no storage, or a big portrait */ }
    draw();
  };

  function forget() { try { sessionStorage.removeItem(HELD); } catch (e) { /* no storage */ } }
  function fresh() { C.use(C.blank()); resumed = false; }
  function leave() {
    C.lesson.on = false; forget();
    history.replaceState(null, "", location.pathname + location.search); // a reload is the plain builder again
  }
  box.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-coach]");
    if (!b) return;
    var a = b.dataset.coach;
    if (b.getAttribute("aria-disabled") === "true") { box.classList.remove("kc-nudge"); void box.offsetWidth; box.classList.add("kc-nudge"); return; }
    if (a === "next" || a === "back") { resumed = false; move(a === "next" ? 1 : -1); }
    else if (a === "pick") { step().pick(); C.render(); }
    else if (a === "free") go(spentAt());
    else if (a === "restart") { fresh(); go(0); }
    else if (a === "save") C.exportBuild(mine);
    else if (a === "keep") { leave(); kept = true; C.render(); window.scrollTo(0, 0); }
    else if (a === "drop") {
      if (b.dataset.sure) { leave(); C.use(mine); location.href = "../"; }
      else { b.dataset.sure = "1"; b.textContent = "Tap again to throw away"; }
    }
    else if (a === "close") { C.lesson.after = null; box.remove(); }
  });

  // ------------------------------------------------------------ starting
  mine = C.S;
  C.lesson.on = true;
  var held = null;
  try { held = JSON.parse(sessionStorage.getItem(HELD)); } catch (e) { /* no storage */ }
  if (held && held.build && held.build.v === 1 && STEPS[held.at] && held.at) { C.use(C.fromSaved(held.build)); C.normalize(); resumed = true; }
  else { held = null; fresh(); }
  var ui = root.querySelector(".kc-ui"), head = document.querySelector(".ka-top h1");
  ui.insertBefore(box, ui.firstChild);
  if (head) head.textContent = "Make a character";
  go(held ? held.at : 0);
})();
