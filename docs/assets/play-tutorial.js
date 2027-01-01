/* KSBD play mode: the tutorial fights.
 *
 * Three lessons, each with one hero (Mathra). "Learn to fight" has one foe;
 * "Fight smarter" adds a second, with range, cover, a status, gambits and Halo;
 * "What you hold" gives her borrowed gear: two weapons, a shield, and one to throw.
 * A coach card says what to tap and why; the first turns go step by step with
 * set dice, and the rest is a normal fight. It runs on play.js through the hooks
 * in its TUT object, uses its own copy of the setup, and saves nothing but
 * "done", so your party, Wounds and any fight in progress are left alone.
 * The coach's rules words open notes (keywords.js).
 *
 * Check it with: node tools/play-fights/tutorial.js <built site>
 *           and: node tools/play-fights/smarter.js <built site>
 *           and: node tools/play-fights/hands-lesson.js <built site>
 */
(function () {
  "use strict";
  var TUT = window.KSBDPlay && window.KSBDPlay.tut;
  if (!TUT || !TUT.api) return;
  var A = TUT.api, UI = A.ui, root = A.root;

  // ------------------------------------------------------------ the fights
  // Plain foes with no moves of their own, so nothing happens that the coach
  // hasn't covered.
  var THUG = { name: "Guild thug", block: "Guild thugs", T: 1, kind: "standard", role: "brute", Def: 7, guard: 3, hit: 1, edge: 3, armor: 0, HP: 24, F: 0,
    moves: "No special moves: it Presses, and Strikes when it has the Flame." };
  A.foes.tutthug = THUG;
  // the second lesson's: a leather coat, so there's Armor to cut through at Halo 3
  A.foes.tutcoat = Object.assign({}, THUG, { armor: 1, HP: 18 });
  A.foes.tutbow = { name: "Guild crossbowman", T: 1, kind: "standard", role: "artillery", Def: 7, guard: 3, hit: 1, edge: 1, armor: 0, HP: 8, F: 0, reach: 2, fx: { rooted: true }, atk: { text: "A crossbow (Bow), out to Medium", tags: ["Bow"] },
    moves: "No special moves: it holds its spot, and Presses and Strikes from a distance." };

  // the third lesson's: near enough to throw at, and it won't come down to her
  A.foes.tutstep = Object.assign({}, A.foes.tutbow, { HP: 30 });

  // ------------------------------------------------------------ what the steps read
  var L = null, STEPS = [], FREE = 0; // the lesson that's on, its steps, and the last of them
  var game = null, at = 0, mem = {}, real = null, hold = null, speed = null;
  function G() { return A.state(); }
  function me() { return G().units.filter(function (u) { return u.side === "pc"; })[0]; }
  // the first foe, or one of a kind; still there once it's down
  function foe(k) { return G().units.filter(function (u) { return u.side === "foe" && (!k || u.key === k); })[0]; }
  function up(u) { return !!u && u.HP > 0 && !u.gone; }
  function myTurn(round) { var g = G(), w = g.waiting; return !!(w && w.kind === "act" && !g.busy && (!round || g.round === round)); }
  // the lowest number on the die that hits, once the to-hit bonus is added
  function needs(a, t) { return Math.max(1, A.defense(t, a) - (a.hit || 0)); }
  function flame(n) { return "<b>" + n + " Flame</b>"; }
  function pend(id) { return UI.pending && UI.pending.id === id; }
  function pressed(r) { return G().turn && G().turn.pressed && myTurn(r); }
  function struck(r) { return G().turn && G().turn.struck && myTurn(r); }
  var AIM = ".kp-board .kp-tok.kp-tgtable"; // who can be picked, once an action is
  var TILE = function (id) { return '.kp-tile[data-act="' + id + '"]'; };
  var END = ['[data-cmd="end"]'];
  // while a Strike is on its way at you: what a clash is, then how it went
  function clashSays(before) {
    if (UI.modal && /^Clash/.test(UI.modal.title)) return "Pick your wager. Match its total and the Strike is cancelled. Beat it and you <b>hit back</b>. Flame you wager in a clash is spent either way.";
    if (UI.modal) return before + "You can answer with a <b>Clash of wills</b>: you wager Flame against the Flame behind the Strike, and the higher wager wins.";
    return "";
  }

  // Each step: text() is what the coach says; `act`, `tries`, `move` or `end` is the
  // one thing it lets you do (`tries`: an ability you can't use yet, so the coach can
  // say why; `move`: the hex, or true for the foe's); `hi` lists what to light up (the
  // first that's on screen); done() moves on by itself. A `beat` step belongs to the
  // foes' turns: its Next button comes once the fight has stopped there (TUT.beat), and
  // `early` ones say their piece before that. The fight stops after each thing a foe
  // does; `skip` lets that many go by first, and `when` lets them all go by until it's
  // true. `pick` is the one answer (its label) an action's question may get. A step
  // with none of those has a Next button. A lesson's `wear` is what Mathra has on and
  // carries, as play-items.js dresses a hero: `off` is what's in her other hand.
  var LESSONS = {
    fight: {
      name: "Learn to fight", about: "Learn Press, Strike, Flame and Guard in one short fight: one hero, one foe, about three rounds.",
      key: "ksbd-play-tutorial-v1", hash: "#tutorial", solo: { hp: 7, flame: 0 }, shows: ["Press", "Strike"],
      enc: { id: "tutorial", name: "Tutorial: a purse in an alley", level: "Tutorial", text: "A Butchers' Guild thug steps out of a doorway in Throne and asks for your purse.",
        foes: [["tutthug", 1]], field: [],
        map: { bg: "roof", grid: [3, 2], zones: [
          { id: "stair", name: "Doorstep", t: "cobble", h: [0, 0], prop: "stair" },
          { id: "alley", name: "Alley", t: "cobble", h: [1, 0] },
          { id: "door", name: "Doorway", t: "stone", h: [2, 0], prop: "door" },
          { id: "back", name: "Back of the alley", t: "cobble", h: [0, 1], prop: "rubbish" },
          { id: "mouth", name: "Alley mouth", t: "cobble", h: [1, 1], prop: "lamp" }],
          pcs: ["stair"], foes: ["alley"] } },
      // each Strike lands just past (or short of) what it needs
      nat: function (a) { return { "pc 1": 5, "foe 1": -3 }[a.side + " " + G().round]; },
      reacts: function () { return G().round > 1; },
      won: "<b>The purse is yours.</b> Press to build Flame and wear down Guard, Strike to spend it, and keep some back to clash. That's most of every fight.",
      next: "smart",
      steps: [
        { text: function () { return "You play <b>Mathra</b>, a duellist, and a guild thug wants her purse. The coach lights up what to tap. For two rounds the dice are set, so you see each rule work." + (window.KSBDWords ? " Words with a <b>dotted line</b> under them say what they mean: tap one, or point at it." : ""); }, next: "Start" },

        { text: function () { return "<b>Read your screen.</b> The green " + (A.app && document.querySelector(".kpa-bar") ? "bar" : "ring") + " is your <b>HP</b>: at 0 you're down. The flame is your <b>Flame</b>, " + me().F + " now. It rises as you fight, and you spend it to hurt people. The two gold diamonds are your <b>actions</b> this turn."; },
          hi: [".kpa-bar .kpa-hp, .kpa-bar .kpa-res, .kpa-bar .kpa-pips", ".kp-res .kp-r-hp, .kp-res .kp-r-flame, .kp-res .kp-r-turn"] },

        { move: true, text: function () { return "<b>Move.</b> Your sword only reaches <b>Close</b>: the same hex. You get one free move a turn. Tap the thug's hex."; },
          done: function () { return A.band(me(), foe()) === 0 && myTurn(); } },

        { tries: "Strike", text: function () { return "A <b>Strike</b> is what does damage. Go on, try one: tap <b>Strike</b>."; }, hi: [TILE("Strike")] },

        { act: "Press", text: function () {
            return pend("Press") ? "The card shows what it gives you. There's no roll: a Press always hits. Tap the thug to use it."
              : "<b>Not yet.</b> A Strike needs at least as much Flame as the target's <b>Guard</b>. The thug has Guard " + A.guardOf(foe(), me()) + " and you have " + flame(me().F) + ". So <b>Press</b> first, to build Flame.";
          }, hi: [AIM, TILE("Press")], enter: function () { mem.f0 = me().F; mem.g0 = A.guardOf(foe(), me()); },
          done: function () { return pressed(); } },

        { text: function () { return "A Press does no damage. It builds you up and wears them down: you went from " + mem.f0 + " to " + flame(me().F) + ", and the thug's Guard fell from " + mem.g0 + " to <b>" + A.guardOf(foe(), me()) + "</b>. Now you can Strike."; } },

        { text: function () {
            var u = me(), f = foe(), b = f.hit || 0;
            return "A Strike has to roll. <b>Defense</b> is the total it has to reach. You roll a 20-sided die" + (u.hit ? " and add " + u.hit + " for your sword" : "") + ". The thug's Defense is " + A.defense(f, u) + ", so a roll of <b>" + needs(u, f) + " or more</b> hits: that's " + A.hitChance(u, f, "strike").p + "% of the time. " +
              (b ? "The thug adds " + b + " too" : "The thug adds nothing") + ", so to reach your Defense of " + A.defense(u, f) + " it has to roll " + needs(f, u) + " or more.";
          },
          hi: [".kpa-tgt", ".kp-tg.kp-on"] },

        { act: "Strike", text: function () {
            return pend("Strike") ? "<b>Pick a wager, then tap the thug.</b> A bigger one hits harder. All your Flame makes it a <b>Declared</b> Strike: extra damage if it hits. For most heroes a Declared miss loses the lot, but Mathra is human, and humans keep it."
              : "Your <b>wager</b> is the Flame you put behind a Strike: at least their Guard, up to all you have. If it hits, you spend it all and it becomes damage. If it misses, you lose just 1. Tap <b>Strike</b>.";
          }, hi: [AIM + ", .kp-wset", TILE("Strike")], enter: function () { mem.hp = foe().HP; mem.f0 = me().F; },
          done: function () { return struck(); } },

        { text: function () { return "<b>" + (mem.hp - foe().HP) + " damage</b>, and the thug has " + foe().HP + " of its " + foe().maxHP + " HP left. Every 3 Flame you wager rolls a <b>six-sided die</b>, and any left over adds 1 each. Then you add your <b>damage bonus</b> of " + me().edge + ", and Mathra's own tricks. Now the thug's Guard goes back to " + A.guardOf(foe(), me()) + "."; } },

        // who she is pays her back: 2 for the Creed, 1 for the Conviction, only for going all in
        { text: function () {
            var back = me().F >= mem.f0;
            return (back ? "You wagered it all, yet you have " + flame(me().F) + ". That's who Mathra is:" : "Your wager is spent, so you have " + flame(me().F) + " left. All in would have paid some back, because of who Mathra is:") +
              " her <b>Creed</b>, the philosophy she lives by, gives 2 Flame when a Declared Strike hits. Her <b>Conviction</b>, a belief she fights for, is “I will master the cut”, and acting on it gives 1, once a round. Your hero will have their own.";
          } },

        { end: true, text: function () { return "<b>Two actions a turn</b>, with one Press and one Strike at most. You've used both, so end your turn. Then the thug acts, by the same rules as you."; }, hi: END, enter: function () { mem.f1 = me().F; mem.mg = A.guardOf(me(), foe()); },
          done: function () { return !G().waiting; } },

        // the thug's turns: it stops after what it does until you tap Next
        { beat: true, text: function () { return "<b>It Presses.</b> Now it has " + flame(foe().F) + ", and <b>your</b> Guard fell from " + mem.mg + " to " + A.guardOf(me(), foe()) + ". That's enough for it to Strike."; } },

        { beat: true, text: function () { return "<b>It Strikes, and misses.</b> It wagered all its Flame, so the miss lost the lot. That's the risk of going all in." + (me().F > mem.f1 ? " Mathra gains " + flame(me().F - mem.f1) + " when a foe's attack misses her." : ""); } },

        { act: "Press", text: function () { return pend("Press") ? "Same again: tap the thug." : "<b>Round 2.</b> A new round starts once everyone has acted. You gain 1 Flame at the start of each turn, so you have " + flame(me().F) + ". Press again."; },
          hi: [AIM, TILE("Press")], done: function () { return pressed(2); } },

        { act: "Guard Up", text: function () {
            return pend("Guard Up") ? "It lasts until your next turn starts." : "You could Strike with " + flame(me().F) + ", but it wouldn't finish the thug. This time keep it: Flame defends you too. Use your second action to <b>Guard Up</b>, for +2 Defense.";
          }, hi: ["[data-go]", TILE("Guard Up")], done: function () { return G().turn && G().turn.used["Guard Up"] && myTurn(2); } },

        { end: true, text: function () { return "Your Defense is " + A.defense(me(), foe()) + " for now, and you have " + flame(me().F) + " in hand. End your turn and let it come."; }, hi: END,
          enter: function () { mem.mhp = me().HP; mem.hp = foe().HP; }, done: function () { return !G().waiting; } },

        { beat: true, early: true, skip: 1, text: function () {
            if (UI.modal) return clashSays("It Pressed, and now it Strikes. ");
            if (!hold) return "The thug's turn. It Presses first: Guard Up doesn't stop that, because a Press never rolls.";
            var hurt = mem.mhp - me().HP, back = mem.hp - foe().HP;
            var what = G().clashRound === "2:" + me().id
              ? (back > 0 ? "You won the clash and hit back for <b>" + back + " damage</b>." : hurt > 0 ? "It won the clash and hit you for " + hurt + "." : "You stopped its Strike cold.")
              : hurt > 0 ? "You let it come and took " + hurt + " damage." : "You let it come and it missed.";
            return what + " You can clash once a round, so it pays to keep some Flame back.";
          } },

        { free: true, text: function () {
            var u = me(), f = foe(), g = A.guardOf(f, u), t = G().turn;
            if (UI.modal) return "";
            if (!myTurn()) return "The thug's turn. If it Strikes, you can clash.";
            if (G().round === 3 && !t.pressed && !t.struck) return "<b>Now finish it.</b> The dice are real from here, and all of Mathra's actions are open. <b>Draw and Cut</b> is a Press and a Strike in one action, once, until you spend an action to sheathe the blade.";
            if (!t.acts) return "Both actions used. End your turn.";
            if (t.struck) return "You've used your Strike. <b>Guard Up</b> or <b>Gather</b> is a good use of what's left, then end your turn.";
            if (A.band(u, f) > 0) return "It's out of reach. Move into its hex.";
            if (u.F < g) return t.pressed ? "Guard " + g + ", and you have " + flame(u.F) + ": not enough to Strike yet. <b>Gather</b> gives 1 more." : "Guard " + g + ", and you have " + flame(u.F) + ". Press to close the gap.";
            return "Its Guard is " + g + " and you have " + flame(u.F) + ". You can Strike.";
          } }
      ]
    },

    // Halo starts at 2, still warm from the first lesson's fight, so a Feint lights it
    smart: {
      name: "Fight smarter", about: "Two foes, with range, cover, gambits and Halo.",
      key: "ksbd-play-smarter-v1", hash: "#tutorial-2", solo: { hp: 7, flame: 4 }, halo: 2, shows: ["Press", "Strike", "Guard Up"],
      enc: { id: "tutorial-2", name: "Tutorial: the thug's friend", level: "Tutorial", text: "The guild wants its purse back, and this time it brought a crossbow.",
        foes: [["tutcoat", 1], ["tutbow", 1]], field: [],
        map: { bg: "roof", grid: [4, 2], zones: [
          { id: "gate", name: "Gate", t: "cobble", h: [0, 0], prop: "door" },
          { id: "stall", name: "Market stall", t: "cobble", h: [1, 0], prop: "stall", feats: [{ type: "cover", grade: "light", name: "stall" }] },
          { id: "row", name: "Market row", t: "cobble", h: [2, 0] },
          { id: "steps", name: "Temple steps", t: "stone", h: [3, 0], prop: "stair" },
          { id: "lane", name: "Side lane", t: "cobble", h: [0, 1], prop: "rubbish" },
          { id: "cellar", name: "Open cellar", t: "stone", h: [1, 1], prop: "stair", feats: [{ type: "hazard", name: "drop", dmg: 2, tags: ["falling"] }] },
          { id: "lamp", name: "Lamp post", t: "cobble", h: [2, 1], prop: "lamp" }],
          pcs: ["gate"], foes: ["stall", "steps"] } },
      nat: function (a) { return { "pc 1": 4, "foe 1": -3, "pc 2": 4 }[a.side + " " + G().round]; },
      reacts: function () { return false; },
      won: "<b>Two against one, and you're still standing.</b> Use the ground, open them up with a gambit, and let your Halo build. Next comes what's in your hands.",
      next: "hands",
      steps: [
        { text: function () { return "Mathra again, and her <b>Halo</b> is still warm from the last fight. This time there are two of them. Going one at a time still works, but where you stand and what you do before you Strike now matter."; }, next: "Start" },

        { text: function () { return "<b>Range.</b> Each hex away is one step: <b>Close</b> is the same hex, <b>Short</b> the next one, <b>Medium</b> the one after. The thug is at Short. Your sword only reaches Close. The crossbow reaches out to Medium, so at Long you're just out of its range."; },
          hi: [".kp-board .kp-tok.kp-foe"] },

        { move: "stall", text: function () { return "<b>Cover.</b> The stall is light cover. From Short or further you're harder to hit there, and nobody can Press you at all. The thug is standing in it, so you can fight it there and be safe from the crossbow. Tap the stall."; },
          done: function () { return me().pos === L.enc.zid.stall && myTurn(); } },

        { act: "Feint", text: function () {
            return pend("Feint") ? "It has to roll to hit, unlike a Press. Tap the thug."
              : "<b>Gambits</b> are attacks that do something other than damage. Try a <b>Feint</b>. It takes the place of your Press and costs Flame: 2 for most heroes, 1 for Mathra.";
          }, hi: [AIM, TILE("Feint")], done: function () { return pressed(1); } },

        { text: function () { return "The thug is <b>Exposed</b>. That's a <b>status</b>: a condition that lasts a while. For one Strike its Guard doesn't count, so any wager will do."; } },

        { text: function () { return "Spending Flame on an attack also raises your <b>Halo</b> by 1, and it's now " + me().halo + ". At <b>3</b>, a power from your Discipline switches on. Mathra's is Hair-Fine Edge: her Strikes ignore 1 more Armor, and this thug's leather coat gives it " + thug().armor + "."; },
          hi: [".kpa-bar .kpa-res", ".kp-res .kp-r-halo"] },

        { act: "Strike", text: function () { return pend("Strike") ? "Pick a wager, then tap the thug." : "It's open, so <b>Strike</b> before it recovers."; },
          hi: [AIM + ", .kp-wset", TILE("Strike")], enter: function () { mem.hp = thug().HP; }, done: function () { return struck(1); } },

        { end: true, text: function () { return "<b>" + (mem.hp - thug().HP) + " damage.</b> The Strike used up the opening, so the thug isn't Exposed any more. That's both your actions: end your turn, and watch what the crossbowman does."; }, hi: END,
          done: function () { return !G().waiting; } },

        { beat: true, early: true, when: function () { var t = G().turn; return !!t && t.u === bow(); }, text: function () {
            return hold ? "<b>No shot.</b> The crossbowman needs Flame to Strike, and can't Press you while you're in cover, so it's stuck building Flame slowly. The thug beside you could Press, because cover does nothing at Close."
              : "Their turns. The thug goes first, then the crossbowman.";
          } },

        { act: "Press", text: function () { return pend("Press") ? "Tap the thug." : "<b>Round 2.</b> There's an open cellar next to you. You'll need 3 Flame to push the thug in, and you have " + flame(me().F) + ". <b>Press</b> the thug first."; },
          hi: [AIM, TILE("Press")], enter: function () { UI.sel = thug().id; }, done: function () { return pressed(2); } },

        { act: "Shove", push: "cellar", text: function () {
            return UI.pushPick ? "It hit. Now pick where it goes: tap the <b>open cellar</b>."
              : pend("Shove") ? "Tap the thug." : "<b>Shove</b> is the other gambit everyone has. It costs 3 Flame, takes the place of your Strike, and pushes someone one hex. Into a <b>hazard</b>, it hurts.";
          }, hi: [AIM, TILE("Shove")], enter: function () { mem.hp = thug().HP; }, done: function () { return struck(2); } },

        { end: true, text: function () { return "Down it goes: <b>" + (mem.hp - thug().HP) + " damage</b>, whatever its Armor, and it lands <b>Prone</b>. Standing up takes its move. Your Halo is " + me().halo + ", and at <b>6</b> you can use your <b>Signature</b>, the biggest thing you can do. End your turn. The dice are real from here."; }, hi: END,
          done: function () { return !G().waiting; } },

        { free: true, text: function () {
            var u = me(), t = G().turn, near = G().units.filter(function (f) { return f.side === "foe" && up(f) && A.band(u, f) === 0; })[0];
            if (UI.modal) return clashSays("A Strike is coming. ");
            if (!myTurn()) return "Their turns. If one of them Strikes, you can clash.";
            if (!t.acts) return "Both actions used. End your turn.";
            if (u.halo >= 6 && !t.struck) return "<b>Halo 6: your Signature is ready.</b> " + u.sig + " is a Strike that can't be clashed, and if it hits it's a crit. Using it puts your Halo out. You still need the Flame to get past their Guard.";
            if (t.struck) return "You've used your Strike. <b>Guard Up</b>, <b>Gather</b> or getting back behind the stall is a good end to a turn.";
            if (!near) return up(bow()) && !up(thug()) ? "Only the crossbowman is left. Get to its hex: your free move goes one hex, and <b>Sprint</b> takes an action to go one more." : "Nobody's in reach. Move next to one of them, or wait behind the stall and let them come: <b>Ready</b> Presses the first one who does.";
            var g = A.guardOf(near, u);
            if (u.halo === 5) return "Halo 5: one more attack that spends Flame and your Signature is ready. " + (u.F < g ? "Build Flame first." : "You can Strike now.");
            return u.F < g ? "Guard " + g + ", and you have " + flame(u.F) + ". Press, or Feint and Strike with whatever's left." : "Guard " + g + ", and you have " + flame(u.F) + ". You can Strike.";
          } }
      ]
    },

    hands: {
      name: "What you hold", about: "Two weapons, a shield, and a hatchet to throw.",
      key: "ksbd-play-hands-v1", hash: "#tutorial-3", solo: { hp: 7, flame: 4 }, shows: ["Press", "Strike"],
      wear: { cutter: { g: [{ k: "weapon", of: "Hatchet", n: "", i: "i1" }], aside: [], more: [{ k: "weapon", of: "Hook sword", n: "", i: "i2" }, { k: "shield", of: "Shield", n: "", i: "i3" }], off: "i2" } },
      enc: { id: "tutorial-3", name: "Tutorial: borrowed steel", level: "Tutorial", text: "Mathra's sword is at the smith's. The guild's crossbowman picks today to settle up.",
        foes: [["tutstep", 1]], field: [],
        map: { bg: "roof", grid: [3, 2], zones: [
          { id: "smith", name: "Smithy door", t: "cobble", h: [0, 0], prop: "door" },
          { id: "steps", name: "Temple steps", t: "stone", h: [1, 0], prop: "stair" },
          { id: "row", name: "Market row", t: "cobble", h: [2, 0], prop: "stall" },
          { id: "lane", name: "Side lane", t: "cobble", h: [0, 1], prop: "rubbish" },
          { id: "lamp", name: "Lamp post", t: "cobble", h: [1, 1], prop: "lamp" }],
          pcs: ["smith"], foes: ["steps"] } },
      // the foe's Strike falls one short: the shield's +1 is what stops it
      nat: function (a) { return { "pc 1": 4, "foe 1": -1 }[a.side + " " + G().round]; },
      reacts: function () { return false; },
      won: "<b>Borrowed steel did the job.</b> Your main weapon does the work, a shield always helps, and a thrown weapon is gone until you fetch it. Next, take a hero of your own into a real fight.",
      steps: [
        { text: function () { return "Mathra's sword is at the smith's, so she has borrowed a <b>hatchet</b>, a <b>hook sword</b> and a <b>shield</b>. That's one thing too many for two hands. This lesson is about what to hold, and when to change it."; }, next: "Start" },

        { text: function () { return "<b>You have two hands.</b> The hatchet is in one. It's your <b>main weapon</b>: every attack uses its damage, its reach and its tags. The hook sword is in the other. A second weapon adds nothing, unless it's <b>Paired</b>. This one is, so your attacks are <b>Hooked</b> too."; } },

        { act: "Swap hands", pick: "Shield", text: function () {
            return UI.modal ? "Pick the <b>shield</b>."
              : pend("Swap hands") ? "It costs your free move, so you can't walk this turn as well."
              : "That crossbow is about to shoot, and two blades won't stop a bolt. Use your free move to put the hook sword away and take up the shield: tap <b>Swap hands</b>.";
          }, hi: ["[data-go]", TILE("Swap hands")], enter: function () { mem.def = A.defense(me(), foe()); }, done: function () { return me().off.k === "shield" && myTurn(1); } },

        { text: function () { return "<b>A shield gives +1 Defense</b>, so yours went from " + mem.def + " to <b>" + A.defense(me(), foe()) + "</b>. It works whichever weapon you use. There are two other choices: an <b>empty hand</b> lets you use an item without spending your free move, and a <b>Two-handed</b> weapon fills both hands and hits for 1 more."; } },

        { act: "Strike", text: function () {
            return pend("Strike") ? "The card says the hatchet will be thrown. Pick a wager, then tap the crossbowman."
              : "<b>Throw it.</b> The crossbowman is at Short, and a hatchet in your hand only reaches Close. But it has the <b>Thrown</b> tag, so a Press or a Strike can send it to Short. You have " + flame(me().F) + " and their Guard is " + A.guardOf(foe(), me()) + ": tap <b>Strike</b>.";
          }, hi: [AIM + ", .kp-wset", TILE("Strike")], enter: function () { mem.hp = foe().HP; }, done: function () { return struck(1); } },

        { text: function () { return "<b>" + (mem.hp - foe().HP) + " damage.</b> A throw hits as hard as a swing. The price is the hatchet: hit or miss, it lies where your target stood, and a small mark on the map shows the spot. Until you get it back you fight with bare hands, and they only reach Close."; } },

        { act: "Gather", text: function () { return pend("Gather") ? "No target needed." : "Nobody is in reach of your fists, so use your last action to <b>Gather</b>. It gives you 1 Flame."; }, hi: ["[data-go]", TILE("Gather")],
          done: function () { return G().turn && G().turn.used.Gather && myTurn(1); } },

        { end: true, text: function () { return "Now let them shoot, and see what the shield is worth. End your turn."; }, hi: END, done: function () { return !G().waiting; } },

        { beat: true, early: true, skip: 1, text: function () {
            if (!hold) return "The crossbowman's turn. They Press first, to build Flame.";
            var d = A.defense(me(), foe());
            return "<b>Your shield stopped it.</b> The Strike came to " + (d - 1) + ", and your Defense is " + d + ". Without the shield it's " + (d - 1) + ", and that bolt hits.";
          } },

        { move: true, text: function () { return "<b>Round 2. Go and get your hatchet.</b> You pick it up for nothing by being at Close to it on your turn. Tap the crossbowman's hex."; }, done: function () { return A.band(me(), foe()) === 0 && myTurn(2); } },

        { text: function () { return "<b>The hatchet is back in your hand.</b> You got a Strike in from Short, and fetching it cost you a walk. You're also at Close now, where a crossbow can't shoot. The dice are real from here."; } },

        { free: true, text: function () {
            var u = me(), f = foe(), t = G().turn;
            if (UI.modal) return UI.modal.title === "Swap hands" ? "Pick what goes in your other hand. The hook sword makes your attacks Hooked, and the shield gives +1 Defense." : clashSays("A Strike is coming. ");
            if (!myTurn()) return "Their turn. With you this close, they have to put the crossbow down and use their fists.";
            if (!t.acts) return "Both actions used. End your turn.";
            var g = A.guardOf(f, u), can = "Guard " + g + ", and you have " + flame(u.F) + ". " + (u.F >= g ? "You can Strike." : t.pressed ? "Not enough to Strike yet: <b>Gather</b> gives 1 more." : "Press to close the gap.");
            if (A.band(u, f) > 0) return "You're not at Close. You could throw the hatchet again, or walk over and keep it in your hand.";
            if (t.struck) return "You've used your Strike. <b>Guard Up</b> or <b>Gather</b> is a good use of what's left, then end your turn.";
            if (!t.moved && !t.pressed && u.off.k === "shield") return can + " Your free move is unspent, so you could <b>Swap hands</b> back to the hook sword. Hooked lets you <b>Disarm</b> a foe, or <b>Hook</b> one to hold it in place.";
            if (!t.moved && !t.pressed && u.off.k === "weapon" && !u.lead) return can + " With two weapons in hand, you can also <b>Change main weapon</b> for free, but only at the start of your turn.";
            return can;
          } }
      ]
    }
  };
  var ORDER = Object.keys(LESSONS);
  ORDER.forEach(function (k) { A.buildMap(LESSONS[k].enc); });
  function thug() { return foe("tutcoat"); }
  function bow() { return foe("tutbow"); }
  function done(k) { try { return !!localStorage.getItem(LESSONS[k].key); } catch (e) { return false; } }
  // the question an action asks, when the step has one right answer to it
  function asking() { return guided() && !!step().pick && !!UI.modal; }
  function step() { return STEPS[at]; }
  function guided() { return at < FREE; }
  function goal() { return step().move === true ? foe().pos : L.enc.zid[step().move]; }
  function go(n) {
    at = n; mem.gone = 0;
    if (step().enter) step().enter();
    // Undo can't reach back into the lesson
    if (at === FREE) { G().hist = []; G().undo = null; }
  }

  // ------------------------------------------------------------ hooks for play.js
  // the lesson's dice: each lands just past (or short of) what it needs
  TUT.nat = function (a, t, kind) {
    if (!guided()) return 0;
    var by = kind === "press" ? undefined : L.nat(a);
    return by === undefined ? 0 : Math.max(1, Math.min(19, A.defense(t, a) + by - (a.hit || 0)));
  };
  // and so do its damage dice, so the lesson's numbers always work out
  TUT.die = function () { return guided() ? 3 : 0; };
  // the fight stops here until Next: returns what it should wait for, if anything.
  // `start`: a foe is only starting its turn, and nothing has happened yet
  TUT.beat = function (start) {
    var s = step();
    if (!guided() || start || !s.beat || s.when && !s.when() || mem.gone++ < (s.skip || 0)) return null;
    var p = new Promise(function (r) { hold = r; });
    A.render();
    return p;
  };
  function letGo() { var r = hold; hold = null; if (r) r(); }
  TUT.reacts = function () { return !guided() || L.reacts(); };
  TUT.moves = function (c) { return !guided() || !!step().move && c === goal(); };
  TUT.shows = function (id) {
    if (!guided()) return true;
    var last = STEPS.slice(0, at + 1).map(function (s) { return s.act; });
    return L.shows.indexOf(id) >= 0 || last.indexOf(id) >= 0;
  };
  TUT.before = function () {
    if (!TUT.on) return;
    if (UI.screen === "setup" || !G()) { leave(); return; }
    if (G() !== game) { game = G(); mem = {}; at = 0; hold = null; }
    if (game.over) { finish(); game.overShown = true; return; } // the coach has the last word, not the summary sheet
    while (guided() && step().done && step().done()) go(at + 1);
    // one hero: no need to ask who acts next
    var w = game.waiting;
    if (w && w.kind === "choose") Promise.resolve().then(function () { if (game.waiting === w) w.resolve(w.ready[0]); });
  };
  TUT.after = function () {
    root.classList.toggle("kp-tut", !!TUT.on);
    root.classList.toggle("kp-tut-hold", !!TUT.on && guided() && !game.over);
    root.classList.toggle("kp-tut-end", !!TUT.on && !!step().end);
    if (!TUT.on) { if (UI.screen === "setup" && !A.title) invite(); return; }
    var html = game.over ? endCard() : card();
    if (html) {
      var c = document.createElement("div");
      c.className = "kp-coach"; c.setAttribute("role", "note"); c.setAttribute("aria-label", "Coach");
      c.innerHTML = html;
      var box = root.querySelector(".kp-mbox"), main = root.querySelector(".kpa-main") || root.querySelector(".kp-mapwrap");
      if (box) box.insertBefore(c, box.firstChild); else if (main) main.parentNode.insertBefore(c, main);
      say(c.querySelector("p").textContent);
      if (window.KSBDWords) window.KSBDWords.mark(c.querySelector("p"));
    }
    light();
  };

  function card() {
    // while an action plays out, the line that asked for it stays put
    var s = step(), wait = s.act || s.tries || s.move || s.end || s.free || s.beat && !hold;
    var t = mem.line = (s.act && !myTurn() && !UI.pushPick && !asking() || s.beat && !hold && !s.early) && mem.line || s.text();
    if (!t) return "";
    return "<p>" + t + "</p>" + (s.free ? "" : '<div class="kp-coachb">' + (wait ? "" : '<button type="button" class="kp-btn kp-main kp-sm" data-coach="next">' + (s.next || "Next") + "</button>") +
      "<small>" + (at + 1) + " of " + FREE + '</small><span class="kp-sp"></span>' + (UI.modal || !myTurn() && !hold ? "" : '<button type="button" class="kp-coachx" data-coach="skip">Skip the lesson</button>') + "</div>");
  }
  function endCard() {
    var win = game.over === "win";
    return "<p>" + (win ? L.won : "<b>Mathra is down.</b> The dice were real at the end, and that happens. Nothing from this fight is kept: no Wound, no Scar.") + "</p>" +
      '<div class="kp-coachb">' + (L.next && win ? '<button type="button" class="kp-btn kp-sm kp-main" data-coach="start" data-lesson="' + L.next + '">Next: ' + LESSONS[L.next].name + "</button>" : "") +
      '<button type="button" class="kp-btn kp-sm' + (win && !L.next ? " kp-main" : "") + '" data-cmd="setup">Pick a real fight</button><button type="button" class="kp-btn kp-sm' + (win ? "" : " kp-main") + '" data-cmd="again">Play it again</button></div>';
  }
  function light() {
    if (game.over || !guided()) return;
    var s = step(), els = [];
    if (UI.modal) { if (s.pick) root.querySelectorAll("[data-mopt]").forEach(function (b) { if (UI.modal.opts[+b.dataset.mopt].label === s.pick) b.classList.add("kp-tut-hi"); }); return; }
    function hex(c) { return root.querySelector('.kp-col[data-col="' + c + '"]'); }
    if (UI.pushPick) { if (s.push) els = Array.prototype.slice.call(root.querySelectorAll('[data-col="' + L.enc.zid[s.push] + '"], [data-pushto="' + L.enc.zid[s.push] + '"]')); }
    else if (s.move && myTurn()) els = [hex(goal())];
    else if (myTurn()) (s.hi || []).some(function (q) { els = Array.prototype.filter.call(root.querySelectorAll(q), function (e) { return e.offsetParent; }); return els.length; });
    els.forEach(function (e) { if (e) e.classList.add("kp-tut-hi"); });
    // it can be below the fold on the rules page, or at the edge of the phone's map or action card
    var k = at + (UI.pending ? "p" : "");
    if (els[0] && mem.shown !== k && (!A.app || s.move || UI.pending)) { requestAnimationFrame(function () { if (!els[0].isConnected) return; mem.shown = k; els[0].scrollIntoView({ block: s.move ? "center" : "nearest" }); }); }
  }
  // read each new line out once, for screen readers
  var live = document.createElement("div"), said = "";
  live.className = "kp-tut-live"; live.setAttribute("aria-live", "polite");
  document.body.appendChild(live);
  function say(t) { if (t !== said) { said = t; live.textContent = t; } }

  // ------------------------------------------------------------ starting and leaving
  function start(k) {
    var s = UI.setup;
    L = LESSONS[k] || LESSONS.fight; STEPS = L.steps; FREE = STEPS.length - 1; TUT.enc = L.enc; TUT.wear = L.wear || null;
    if (!TUT.on) real = s;
    TUT.on = true;
    UI.setup = Object.assign({}, s, { party: { cutter: "me" }, mode: "solo", tier: 0, wounds: {}, halo: L.halo ? { cutter: L.halo } : {}, soul: {}, scars: {}, scarred: {}, seen: {}, ask: true, confirm: true,
      speed: s.speed && s.speed < 1 ? s.speed : 1, soloTune: L.solo });
    UI.screen = "play"; UI.modal = null;
    A.newGame();
    // newGame's solo note is about picking a lone hero for a real fight
    G().log = G().log.filter(function (l) { return !/Lone Hero/.test(l.html); });
    A.render();
  }
  function leave() {
    if (real) real.sound = UI.setup.sound;
    UI.setup = real || UI.setup;
    TUT.on = false; if (TUT.wear) { TUT.wear = null; A.regear(); } real = null; game = null; at = 0; hold = null;
    // a speed picked in the lesson's menu is meant for every fight
    if (speed !== null) { UI.setup.speed = speed; speed = null; A.saveSetup(); }
  }
  function finish() { try { localStorage.setItem(L.key, "1"); } catch (e) { /* no storage */ } }
  // the way in, at the top of the setup screen
  function invite() {
    var box = root.querySelector(".kp-setup");
    if (!box) return;
    var c = document.createElement("div"), todo = ORDER.filter(function (k) { return !done(k); })[0], first = todo === "fight";
    function play(k, main, text) { return ' <button type="button" class="kp-btn kp-sm' + (main ? " kp-main" : "") + '" data-coach="start" data-lesson="' + k + '">' + text + "</button>"; }
    c.className = "kp-resume kp-invite" + (todo ? "" : " kp-invite-old");
    c.innerHTML = "<span>" + (!todo ? "Need a refresher?" : "<b>" + (first ? "New here?" : "Ready for more?") + "</b> " + (first ? "" : LESSONS[todo].name + ". ") + LESSONS[todo].about) + "</span>" +
      (todo ? play(todo, true, first ? "Play the tutorial" : "Play the next tutorial") : "") +
      (first ? "" : ORDER.filter(done).map(function (k) { return play(k, false, "Replay “" + LESSONS[k].name + "”"); }).join(""));
    var res = box.querySelector(".kp-resume");
    box.insertBefore(c, res ? res.nextSibling : box.firstChild);
  }

  // ------------------------------------------------------------ keeping to the lesson
  function nudge() {
    var c = root.querySelector(".kp-coach");
    if (!c) return;
    c.classList.remove("kp-nudge"); void c.offsetWidth; c.classList.add("kp-nudge");
  }
  root.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-coach]"), sp = TUT.on && ev.target.closest("[data-speedset]");
    if (sp) speed = +sp.dataset.speedset;
    if (b) {
      ev.stopPropagation();
      if (b.dataset.coach === "start") start(b.dataset.lesson);
      else if (TUT.on && (myTurn() || hold)) { UI.pending = null; go(b.dataset.coach === "skip" ? FREE : at + 1); letGo(); A.render(); }
      return;
    }
    if (!TUT.on || !guided()) return;
    if (asking()) {
      var m = ev.target.closest("[data-mopt]");
      if (m && UI.modal.opts[+m.dataset.mopt].label !== step().pick) { ev.stopPropagation(); ev.preventDefault(); nudge(); }
    }
    if (UI.modal) return;
    var s = step(), col = ev.target.closest(".kp-board .kp-col");
    // anywhere in the lit hex is a move: its name and the foe's token too
    var to = UI.pushPick && s.push && ev.target.closest("[data-col], [data-pushto]"); // a hex, or its button under the map
    if (to) {
      if (+(to.dataset.pushto || to.dataset.col) !== L.enc.zid[s.push]) { ev.stopPropagation(); ev.preventDefault(); nudge(); }
      return;
    }
    if (s.move && myTurn() && col && +col.dataset.col === goal()) {
      if (ev.target !== col && ev.target.closest(".kp-colh, .kp-tok")) { ev.stopPropagation(); col.click(); }
      return;
    }
    var el = ev.target.closest("button");
    if (!el) return;
    var d = el.dataset;
    if (s.tries && d.act === s.tries && myTurn()) { ev.stopPropagation(); go(at + 1); A.render(); return; }
    var no = d.act ? d.act !== s.act : d.cmd === "end" ? !s.end : d.cmd === "undo";
    if (no) { ev.stopPropagation(); ev.preventDefault(); nudge(); }
  }, true);
  window.addEventListener("keydown", function (ev) {
    if (!TUT.on || !guided() || UI.modal) return;
    var k = String(ev.key).toLowerCase();
    if (k === "e" && !step().end || k === "u" || k === "z" && (ev.ctrlKey || ev.metaKey)) { ev.stopImmediatePropagation(); ev.preventDefault(); nudge(); }
  }, true);

  var asked = Object.keys(LESSONS).filter(function (k) { return location.hash === LESSONS[k].hash; })[0];
  if (asked) start(asked); else A.render();
})();
