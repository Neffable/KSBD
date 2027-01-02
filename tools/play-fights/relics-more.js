// The second thirty relics (relic-catalogue.md, from "Hammers, axes and hooks" on): a check for each power
// with something new behind it, and one that uses every active and gambit of theirs and of the ten after
// them, which have their own checks in relics-ten.js.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/relics-more.js /tmp/site [name]
function tests({ X, mk, diff }) {
  const T = {};
  const is = (r, want) => JSON.stringify(r) === JSON.stringify(want) || r;
  const net = (a, t, kind, o) => X.boons(a, t, kind, Object.assign({ preview: true }, o)).net;
  const sum = (u, what, kind, t, o) => X.gsum(u, what, kind, t, Object.assign({ preview: true, pre: 1, kind }, o)).n;
  const next = c => { c.G.turn = c.X.newTurnCtx(c.u, 2); };
  const press = async (c, t) => { c.hit(); await X.press(c.u, t || c.f, {}); };
  const shade = c => c.K.state().units.filter(x => x.summon && X.alive(x))[0];

  // ---- hammers, axes and hooks
  T['Hold the Blow: a charge a Press, three at most, +1 damage each, spent by the next Strike'] = async () => {
    const c = mk({ abil: ['Hold the Blow'], F: 9 }), p = mk({ F: 9 }), out = [];
    p.hit(); const plain = await p.strike(3);
    c.hit(); for (let i = 0; i < 4; i++) { await press(c); out.push(c.u.charge); }
    c.f.pressHits = 0; c.hit(); out.push(await c.strike(3) - plain, c.u.charge); c.hit(); out.push(await c.strike(3) - plain);
    return is(out, [1, 2, 3, 3, 3, 0, 0]);
  };
  T['Hold the Blow: a Strike that misses spends them too'] = async () => { const c = mk({ abil: ['Hold the Blow'], F: 9 }); await press(c); c.miss(); await c.strike(3); return is(c.u.charge, 0); };
  T['Ground Slam: the charges count against everyone in it'] = async () => {
    const f = async n => { const c = mk({ abil: ['Hold the Blow'], lo: ['Ground Slam'], two: 1, F: 9 }); c.f.HP = c.g.HP = 200; c.u.charge = n; c.hit(); await c.run('Ground Slam', { wager: 4 }); return [200 - c.f.HP, 200 - c.g.HP, c.u.charge]; };
    const a = await f(2), b = await f(0); return is([a[0] - b[0], a[1] - b[1], a[2]], [2, 2, 0]);
  };
  T['Full to Bursting: only at three charges'] = async () => {
    const f = async (n, resonant) => { const c = mk({ abil: ['Hold the Blow', 'Full to Bursting'], resonant, F: 9 }); c.u.charge = n; c.hit(); await c.strike(3); return [c.S(c.f, 'Prone'), X.band(c.u, c.f)]; };
    return is([await f(2), await f(3), await f(3, 1)], [[false, 0], [true, 0], [true, 1]]);
  };
  T['Wider Than the Door and Flat of the Fist: Shove costs 1 less and hurts'] = async () => {
    const c = mk({ abil: ['Wider Than the Door', 'Flat of the Fist'], F: 5 }), h = c.f.HP; c.hit(); const r = await c.run('Shove'); return is([r, c.u.F, h - c.f.HP, X.band(c.u, c.f)], ['', 3, 2, 1]);
  };
  T['Aftershock, once a round'] = async () => { const c = mk({ abil: ['Aftershock'], two: 1, F: 9 }), h = c.g.HP; c.hit(); await c.strike(3); await c.strike(3); return is(h - c.g.HP, 2); };
  T['Every Gate at Once'] = async () => { const c = mk({ lo: ['Every Gate at Once'], two: 1, F: 9 }); c.hit(); const r = await c.run('Every Gate at Once', { wager: 5 }); return is([r, c.S(c.f, 'Prone'), c.S(c.g, 'Prone'), X.band(c.u, c.g)], ['', true, true, 1]); };
  T['Carry It Through'] = async () => { const c = mk({ abil: ['Carry It Through'], two: 1, F: 9 }), h = c.g.HP; c.f.HP = 1; c.hit(); await c.strike(3); return is([X.alive(c.f), h - c.g.HP], [false, 2]); };
  T['Struck Like a Bell: once on each foe'] = async () => { const c = mk({ abil: ['Struck Like a Bell'], two: 1 }); await press(c); await press(c); await press(c, c.g); return is([c.f.nextCurse, c.g.nextCurse], [1, 1]); };
  T['Loosen the Clapper'] = async () => { const c = mk({ abil: ['Loosen the Clapper'], F: 5 }); c.hit(); await c.run('Shove'); return is(c.S(c.f, 'Prone'), true); };
  T['Toll for Everyone'] = async () => { const c = mk({ lo: ['Toll for Everyone'], resonant: 1 }); c.f.F = 3; c.f.intReady = true; const r = await c.run('Toll for Everyone'); return is([r, c.f.nextCurse, c.f.intReady, c.f.F], ['', 1, false, 2]); };
  T['Good Arm: Medium'] = async () => is(X.reachOf(mk({ abil: ['Good Arm'] }).u, 'strike'), 2);
  T['One Each: the second foe, for half'] = async () => { const c = mk({ lo: ['One Each'], two: 1, F: 9 }), h = c.g.HP; c.hit(); const r = await c.run('One Each', { wager: 6 }); return is([r, c.f.HP < c.g.HP, c.g.HP < h, c.has('head')], ['', true, true, false]); };
  T['Good Rope: a Hook from Short brings it in'] = async () => {
    const f = async abil => { const c = mk({ abil, at: 1, F: 5 }); c.u.hooked = true; c.hit(); const r = await c.run('Hook'); return [r, X.band(c.u, c.f), c.S(c.f, 'Immobile')]; };
    return is([await f([]), await f(['Good Rope'])], [['no: out of reach', 1, false], ['', 0, true]]);
  };
  T['The One That Got Away: 2 Armor, or all of it'] = async () => is([0, 1].map(resonant => X.gatk(mk({ lo: ['The One That Got Away'], resonant }).u, 'The One That Got Away').pierce), [2, 'all']);

  // ---- bows
  const bow = o => { const c = mk(Object.assign({ atags: ['Bow'], at: 1, F: 9 }, o)); c.u.reach = 2; c.u.atags = ['Bow']; c.u.ranged = true; return c; };
  T['Steady Hum: Aim keeps the free move'] = async () => {
    const f = async abil => { const c = bow({ abil }); const r = await c.run('Aim', {}, null); return [r, !!c.G.turn.moved]; };
    return is([await f([]), await f(['Steady Hum'])], [['', true], ['', false]]);
  };
  T['Off the Path: once a fight'] = async () => { const c = bow({ abil: ['Off the Path'] }), out = []; for (let i = 0; i < 2; i++) { next(c); await c.run('Aim', {}, null); out.push(c.S(c.u, 'Concealed')); delete c.u.st.Concealed; } return is(out, [true, false]); };
  T['Loose at the Sky'] = async () => { const c = bow({ lo: ['Loose at the Sky'], two: 1, resonant: 1 }), h = c.g.HP; const r = await c.run('Loose at the Sky'); return is([r, h - c.g.HP, c.S(c.f, 'Blinded')], ['', 4, true]); };
  T['The Last Note: any distance, and it can\'t miss'] = async () => { const c = bow({ lo: ['The Last Note'], at: 3 }), h = c.f.HP; c.miss(); const r = await c.run('The Last Note', { wager: 5 }); return is([r, c.f.HP < h], ['', true]); };
  T['Meant for Gates: once a round'] = async () => { const c = bow({ abil: ['Meant for Gates'] }); c.hit(); await c.strike(3); const a = X.band(c.u, c.f); await c.strike(3); return is([a, X.band(c.u, c.f)], [2, 2]); };
  T['Through All of Them: pushes only if it knows you'] = async () => is([0, 1].map(resonant => X.gatk(mk({ lo: ['Through All of Them'], resonant }).u, 'Through All of Them').push || 0), [0, 1]);
  T['The String Bites: bloodied before the Strike'] = async () => { const c = mk({ abil: ['The String Bites'], F: 9 }); c.hit(); await c.strike(3); const a = c.S(c.f, 'Poisoned'); c.f.HP = Math.floor(c.f.maxHP / 2); await c.strike(3); return is([a, c.S(c.f, 'Poisoned')], [false, true]); };
  T['Let It Aim: 1 Debt, or none'] = async () => { const f = async resonant => { const c = mk({ lo: ['Let It Aim'], resonant, F: 9 }), h = c.f.HP; c.miss(); await c.run('Let It Aim', { wager: 4 }); return [c.f.HP < h, c.u.debt || 0]; }; return is([await f(0), await f(1)], [[true, 1], [true, 0]]); };
  T['Off the Bow'] = async () => { const c = mk({ lo: ['Off the Bow'] }); const r = await c.run('Off the Bow'), s = shade(c); return is([r, c.u.debt, /bowstring devil/.test(s.name), s.until], ['', 1, true, 2]); };

  // ---- fists and claws
  T['Cold Hands: once on each foe'] = async () => { const c = mk({ abil: ['Cold Hands'] }); c.f.F = 5; await press(c); await press(c); return is(c.f.F, 4); };
  T['Black Ice'] = async () => { const c = mk({ lo: ['Black Ice'], at: 1 }); const r = await c.run('Black Ice', { dest: c.f.pos }); return is([r, c.S(c.f, 'Prone'), c.Z[c.f.pos].feats.map(x => x.type)], ['', true, ['difficult']]); };
  T['The Long Night'] = async () => { const c = mk({ lo: ['The Long Night'], at: 2 }), h = c.f.HP; const r = await c.run('The Long Night'); return is([r, h - c.f.HP, c.S(c.f, 'Immobile')], ['', 4, true]); };
  T['Hands Up'] = async () => { const c = mk({ abil: ['Hands Up'] }), a = net(c.u, c.f, 'strike'); await c.run('Guard Up'); return is(net(c.u, c.f, 'strike') - a, 1); };
  T['The Fifteenth Round'] = async () => { const c = mk({ abil: ['The Fifteenth Round'], resonant: 1 }), f = () => [sum(c.u, 'edge', 'strike', c.f), sum(c.u, 'def', null, c.f)], a = f(); c.u.HP = 2; return is([a, f()], [[0, 0], [1, 1]]); };
  T['Load-Bearing'] = async () => { const c = mk({ abil: ['Load-Bearing'] }), d = X.defOf ? X.defOf(c.u, c.f) : 0, a = X.gpushImmune ? X.gpushImmune(c.u, c.f) : false; await c.run('Guard Up'); return is([c.u.tempDef, c.has('Load-Bearing'), a], [1, true, false]); };
  T['Shrug: the Tier, or twice it'] = async () => { const f = async resonant => { const c = mk({ lo: ['Shrug'], resonant }), h = c.f.HP; await c.run('Shrug'); return [h - c.f.HP, c.S(c.f, 'Prone')]; }; return is([await f(0), await f(1)], [[2, true], [4, true]]); };
  T['Tooth and Nail, and Lick Your Wounds'] = async () => {
    const c = mk({ abil: ['Tooth and Nail', 'Lick Your Wounds'], F: 9 }); c.u.HP = 20; c.hit(); await c.strike(3); const a = c.u.HP; await press(c); const b = c.S(c.f, 'Bleeding'); await c.strike(3); await c.strike(3);
    X.clearStatus(c.f, 'Bleeding'); await press(c); return is([a, b, c.u.HP, c.S(c.f, 'Bleeding')], [20, true, 22, false]);
  };
  T['Long Arm of the Temple'] = async () => { const u = mk({ abil: ['Long Arm of the Temple'] }).u; return is([X.reachOf(u, 'press'), X.reachOf(u, 'strike')], [1, 0]); };

  // ---- armour and shields
  T['Deep Breath'] = async () => { const c = mk({ abil: ['Deep Breath'] }); c.u.vig = 0; await c.run('Guard Up'); return is(c.u.vig, 2); };
  T['It Had a Heart'] = async () => { const c = mk({ lo: ['It Had a Heart'] }); c.u.vig = 0; const r = await c.run('It Had a Heart'); return is([r, c.u.vig], ['', 4]); };
  T['The God Turns Over: until the end of your next turn'] = async () => {
    const c = mk({ lo: ['The God Turns Over'] }), h = c.u.HP; const r = await c.run('The God Turns Over'); c.hit(); const a = await c.foeStrike(5); X.endTurn(c.u); const b = await c.foeStrike(5);
    X.startTurn(c.u); next(c); X.endTurn(c.u); const d = await c.foeStrike(5); return is([r, a, b, d > 0], ['', 0, 0, true]);
  };
  T['One for Arrows, One for Knives: the first hit each round'] = async () => { const c = mk({ abil: ['One for Arrows, One for Knives'] }); c.u.vig = 0; c.hit(); const a = await c.foeStrike(5), b = await c.foeStrike(5); return is(b - a, 1); };
  T['Work With the Current'] = async () => { const c = mk({ abil: ['Work With the Current'], at: 2 }), z = c.Z[c.u.pos].links[0]; const r = await c.run('Sprint', { dir: { to: z } }); return is([r, c.u.tempDef], ['', 1]); };
  T['High Water: +1, or +2'] = async () => is([0, 1].map(resonant => { const c = mk({ abil: ['High Water'], resonant }), a = sum(c.u, 'edge', 'strike', c.f); c.u.bandsTurn = 2; return [a, sum(c.u, 'edge', 'strike', c.f)]; }), [[0, 1], [0, 2]]);
  T['It Flinches: only while bloodied'] = async () => { const c = mk({ abil: ['It Flinches'], turn: 'foe' }), a = net(c.f, c.u, 'strike'); c.u.HP = 2; return is(net(c.f, c.u, 'strike') - a, -1); };
  T['It Remembers Faces'] = async () => { const c = mk({ abil: ['It Remembers Faces'], turn: 'foe' }), h = c.f.HP; X.damage(c.u, 25, c.f); return is(h - c.f.HP, 2); };
  T['Water off a Devil\'s Back'] = async () => { const f = async (abil) => { const c = mk({ abil }); c.u.vig = 0; c.f.hated = c.u.id; X.setStatus(c.f, 'Hatred', 9, c.u); c.hit(); return c.foeStrike(5); }; return is(await f([]) - await f(["Water off a Devil's Back"]), 1); };
  T['It Gets Up: a Debt, and the coat stays'] = async () => { const c = mk({ lo: ['It Gets Up'] }); await c.run('It Gets Up'); const s = shade(c); return is([c.u.debt, /coat/.test(s.name), s.until], [1, true, 0]); };
  T['Both of You'] = async () => { const c = mk({ lo: ['Both of You'] }); const r = await c.run('Both of You'); return is([r, c.G.extraTurn === c.u.id, c.G.turn.acts], ['', true, 2]); };
  T['Caught in the Spokes'] = async () => { const c = mk({ abil: ['Caught in the Spokes'] }); c.miss(); await c.foeStrike(1); const a = c.f.nextCurse; await c.foeStrike(1); return is([a, c.f.nextCurse], [1, 0]); };
  T['Circle the Wagons: you and an ally, from range'] = async () => { const c = mk({ abil: ['Circle the Wagons'], ally: 1, at: 1 }), f = x => sum(x, 'def', null, c.f), a = [f(c.u), f(c.b)]; X.setCell(c.f, c.u.pos); return is([a, [f(c.u), f(c.b)]], [[1, 1], [0, 0]]); };

  // ---- someone inside
  T['She Has Notes'] = async () => { const c = mk({ abil: ['She Has Notes'], F: 9 }); c.miss(); await c.strike(2); return is(c.u.strikeUp, 'She Has Notes'); };
  T['Borrow the Servants, and Better Terms'] = async () => {
    const f = async (abil, resonant) => { const c = mk({ abil, lo: ['Borrow the Servants'], resonant }); await c.run('Borrow the Servants'); const s = shade(c); return [c.u.debt || 0, c.u.kiss || 0, s.bodies, s.until]; };
    return is([await f([]), await f(['Better Terms']), await f(['Better Terms'], 1)], [[1, 0, 2, 2], [1, 0, 2, 0], [0, 0, 2, 0]]);
  };
  T['Borrow the Servants: they Press on your turn'] = async () => { const c = mk({ lo: ['Borrow the Servants'] }), g = c.f.pressHits || 0; await c.run('Borrow the Servants'); c.hit(); await X.summonTurns(c.u); return is([c.f.pressHits - g, c.has('sinks')], [1, false]); };
  T['Let Her Talk: a Debt, but not to a devil'] = async () => { const c = mk({ lo: ['Let Her Talk'], two: 1, at: 2, F: 9 }), h = c.g.HP; c.hit(); const r = await c.run('Let Her Talk', { wager: 5 }); return is([r, c.u.debt, c.u.kiss || 0, c.g.HP < h], ['', 1, 0, true]); };
  T['What She Wanted All Along'] = async () => { const c = mk({ lo: ['What She Wanted All Along'] }), f = () => [sum(c.u, 'edge', 'strike', c.f), net(c.u, c.f, 'press')], a = f(); await c.run('What She Wanted All Along'); const b = f(); return is([b[0] - a[0], b[1] - a[1], c.u.debt], [2, 1, 1]); };
  T['Turned to Stone: light Cover and a boon'] = async () => { const c = mk({ abil: ['Turned to Stone'], F: 9 }); c.f.HP = 1; c.hit(); await c.strike(3); const q = c.Z[c.f.pos].feats; return is([q.map(x => [x.type, x.grade]), c.u.strikeUp], [[['cover', 'light']], 'Turned to Stone']); };
  T['It Sulks: bites only when you had a foe and did nothing'] = async () => {
    const f = async (at, hit) => { const c = mk({ abil: ['It Sulks'], at, F: 9 }); c.u.vig = 0; const h = c.u.HP; if (hit) { c.hit(); c.G.turn.pressed = true; } X.endTurn(c.u); return h - c.u.HP; };
    return is([await f(0), await f(0, 1), await f(2)], [2, 0, 0]);
  };
  T['Gallery'] = async () => { const c = mk({ lo: ['Gallery'], at: 1 }), h = c.f.HP; await c.run('Gallery'); return is([h - c.f.HP, c.S(c.f, 'Immobile')], [2, true]); };
  T['Deploy, and The Reserves'] = async () => { const f = async (abil, resonant) => { const c = mk({ abil, lo: ['Deploy'], resonant }); await c.run('Deploy'); next(c); const r = await c.run('Deploy'); return [r, shade(c).bodies]; }; return is([await f([]), await f(['The Reserves']), await f(['The Reserves'], 1)], [['no: once a fight', 1], ['no: once a fight', 2], ['no: once a fight', 3]]); };
  T['Elbows In: only with your Guard Up'] = async () => { const c = mk({ abil: ['Elbows In'] }), a = net(c.f, c.u, 'strike'); await c.run('Guard Up'); return is(net(c.f, c.u, 'strike') - a, -1); };
  T['Breathe From the Belly'] = async () => { const c = mk({ abil: ['Breathe From the Belly'], F: 1 }); c.u.vig = 0; await c.run('Gather'); return is([c.u.F, c.u.vig], [2, 2]); };
  T['Pick Your Feet Up: one free Sprint a fight'] = async () => { const c = mk({ abil: ['Pick Your Feet Up'], at: 2 }), out = []; for (let i = 0; i < 2; i++) { next(c); await c.run('Sprint', { dir: { to: c.Z[c.u.pos].links[0] } }); out.push(c.G.turn.acts); } return is(out, [2, 1]); };
  T['Again: two Presses'] = async () => { const c = mk({ lo: ['Again'] }), g = c.f.pressHits || 0; c.hit(); const r = await c.run('Again'); return is([r, c.f.pressHits - g], ['', 2]); };
  T["She Doesn't Like You"] = async () => { const c = mk({ abil: ["She Doesn't Like You"] }), h = c.f.HP; await press(c); await press(c); return is(h - c.f.HP, 2); };
  T['Ring the Tag, and Stay, Girl'] = async () => { const f = async abil => { const c = mk({ abil, lo: ['Ring the Tag'], F: 5 }); await c.run('Ring the Tag'); const s = shade(c); return [/hound/.test(s.name), s.until, c.u.F]; }; return is([await f([]), await f(['Stay, Girl'])], [[true, 2, 2], [true, 0, 2]]); };

  // ---- charms
  T['Already Running: the first turn only'] = async () => { const c = mk({ abil: ['Already Running'] }), a = X.gmatch(c.u, 'freeMove', null, null, {}).length; X.endTurn(c.u); X.startTurn(c.u); next(c); return is([a, X.gmatch(c.u, 'freeMove', null, null, {}).length], [1, 0]); };
  T['They Know That Drum'] = async () => { const c = mk({ abil: ['They Know That Drum'], two: 1 }); return is([c.f.nextCurse, c.g.nextCurse], [1, 1]); };
  T['Sound the Charge'] = async () => { const c = mk({ lo: ['Sound the Charge'], ally: 1, F: 2 }); c.b.F = 0; await c.run('Sound the Charge'); return is([c.u.F, c.b.F], [3, 1]); };
  T['Let It Breathe Out'] = async () => { const c = mk({ lo: ['Let It Breathe Out'], at: 3 }), h = c.f.HP; await c.run('Let It Breathe Out'); return is([h - c.f.HP, c.S(c.f, 'Prone')], [6, true]); };
  T['Every Face Lies, and The Wrong One'] = async () => { const f = async abil => { const c = mk({ abil, F: 6 }); c.hit(); await c.run('Feint'); return [c.u.F, c.S(c.u, 'Concealed')]; }, a = await f([]), b = await f(['Every Face Lies', 'The Wrong One']); return is([b[0] - a[0], a[1], b[1]], [1, false, true]); };
  T['Put Them Over There, and And Stay There'] = async () => { const c = mk({ abil: ['Put Them Over There', 'And Stay There'], F: 6 }); c.hit(); await c.run('Shove'); return is([X.band(c.u, c.f), c.u.tempDef], [2, 1]); };
  T['The Whole Winter'] = async () => { const c = mk({ lo: ['The Whole Winter'], resonant: 1 }); await c.run('The Whole Winter', { dest: c.u.pos }); return is([c.Z[c.u.pos].feats.map(x => x.type), c.S(c.u, 'Concealed')], [['conceal'], true]); };
  T['Turn and Turn About: once a fight'] = async () => { const c = mk({ abil: ['Turn and Turn About'], F: 8 }); c.miss(); await c.strike(8); const a = c.u.F; await c.strike(8); return is([a, c.has('Turn and Turn About'), c.u.F < a], [8, true, true]); };
  T['Back One Spoke'] = async () => { const c = mk({ lo: ['Back One Spoke'] }); c.u.HP = 3; X.setStatus(c.u, 'Dazed', 1, c.f); X.setStatus(c.u, 'Blinded', 1, c.f); const r = await c.run('Back One Spoke'); return is([r, c.u.HP === c.u.maxHP, c.S(c.u, 'Dazed'), c.S(c.u, 'Blinded')], ['', true, false, false]); };

  // ---- all of them: every active and gambit runs, whole, and every Tier I power is either for outside fights or works here
  const NEW = () => { const r = window.KSBDPlay.bag.D.relics, i = r.findIndex(x => x.name === "A gatebreaker's fist"); return r.slice(i); };
  T['Forty later relics, and the arena can offer each of them to somebody who fights that way'] = async () => {
    const K = window.KSBDPlay, B = K.bag, D = NEW(), R = 'ksbd-play-roster-v1', was = localStorage[R], r = {};
    [['Sword (Medium; Chopping)', 'Bladed'], ['Bare hands (Light; Worn)', 'Unarmed'], ['Bow (Light, ranged)', 'Bow'], ['Mace (Medium; Smashing)', ''], ['Pistol (Light, ranged; Gun)', '']].forEach(([gear, kind], i) => { const k = kind ? [kind] : []; r['o' + i] = { name: 'O' + i, path: 'Breath', disc: 'Test', perks: 1, pathGuard: 1, silk: 1, races: 1, keyless: 1, tier: 2, Def: 8, HP: 16, guard: 3, edge: 4, hit: 1, F: 3, feintCost: 2, reach: kind === 'Bow' || i === 4 ? 2 : 0, gear: gear + ', no armour.', form: '', sig: 'x', abil: [], loadout: [], atags: k, kinds: k, hands: 1, off: { k: 'empty' } }; });
    localStorage[R] = JSON.stringify(r); K.setup({ party: { 'c:o0': 'ai', 'c:o1': 'ai', 'c:o2': 'ai', 'c:o3': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); B.regear();
    const who = x => Object.keys(r).filter(k => B.suits('c:' + k, x, 4)).join(), none = D.filter(x => !who(x.name)).map(x => x.name), out = [D.length, none, who('A mace with a dead sorcerer in it'), who('A puresilver pistol'), who('A poacher\'s horn bow'), who('A mason\'s stone gauntlets')];
    localStorage[R] = was; return is(out, [40, [], 'o3', 'o4', 'o2', 'o1']);
  };
  T['Every active and gambit of theirs can be used'] = async () => {
    const out = [];
    for (const r of NEW()) for (const p of r.powers) {
      if (!/Active|Gambit|Legend/.test(p.type)) continue;
      const c = mk({ lo: [p.name], F: 9, two: 1, at: r.gear.ranged || /Rush/.test(p.text) ? 1 : 0, T: 4, resonant: 1 }); if (r.gear.ranged) c.u.reach = 2;
      if (/Sprint and Strike/.test(p.text)) X.setCell(c.f, c.Z[c.u.pos].links[0]);
      if (/bloodied foe/.test(p.text)) c.f.HP = 5;
      if (/your rival/.test(p.text)) c.u.rival = c.f.id;
      if (/every splinter/.test(p.text)) c.f.splint = { [c.u.id]: 2 };
      if (/regain all your HP/.test(p.text)) c.u.HP = 5;
      c.hit(); const why = await c.run(p.name, { wager: 6, dest: c.f.pos }); if (why || c.has("doesn't run")) out.push(r.name + ': ' + p.name + ': ' + why);
    }
    return is(out, []);
  };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
