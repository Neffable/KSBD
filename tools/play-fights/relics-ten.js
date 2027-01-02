// The ten relics of January 2027 that came after the sixty (relic-catalogue.md): the feuding knives, the scythe,
// the gardener's crook, the staff, the gun, the crossbow of day and night, the splinter claws, the maybe-gauntlets,
// the sash and the walking chair. relics-more.js checks that all their actives run and that the arena can offer them.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/relics-ten.js /tmp/site [name]
function tests({ X, mk }) {
  const T = {};
  const is = (r, want) => JSON.stringify(r) === JSON.stringify(want) || r;
  const sum = (u, what, kind, t) => X.gsum(u, what, kind, t, { preview: true, pre: 1, kind }).n;
  const mine = c => { c.G.turn = c.X.newTurnCtx(c.u, 2); };
  const theirs = (c, f) => { c.G.turn = c.X.newTurnCtx(f || c.f, 2); };
  const press = async (c, t) => { c.hit(); await X.press(c.u, t || c.f, {}); };
  const strike = async (c, t) => { c.hit(); return c.strike(3, {}, t); };
  const over = c => { mine(c); X.endTurn(c.u); };
  const ends = (c, f) => { theirs(c, f); const h = (f || c.f).HP; X.endTurn(f || c.f); return h - (f || c.f).HP; };
  const beds = c => c.Z.filter(z => (z.feats || []).some(q => q.garden)).length;

  // ---- two knives that hate each other (T2)
  T['Pick a Side: the first foe hit, +1 against it, and a new one when it falls'] = async () => {
    const c = mk({ abil: ['Pick a Side'], two: 1, F: 9 }), e = f => sum(c.u, 'edge', 'strike', f), out = [e(c.f)];
    await strike(c); out.push(e(c.f), e(c.g)); await strike(c, c.g); out.push(c.u.rival === c.f.id);
    c.f.HP = 1; await strike(c); out.push(X.alive(c.f)); await strike(c, c.g); out.push(c.u.rival === c.g.id);
    return is(out, [0, 1, 0, true, false, true]);
  };
  T['Come Back Here: only the rival, from Long, for 2 x Tier'] = async () => {
    const c = mk({ abil: ['Pick a Side'], lo: ['Come Back Here'], at: 3 }), no = await c.run('Come Back Here'), h = c.f.HP; c.u.rival = c.f.id;
    return is([no, await c.run('Come Back Here'), X.band(c.u, c.f), h - c.f.HP], ['no: only your rival', '', 0, 4]);
  };
  T['Share It: half each, and only with a rival standing'] = async () => {
    const f = async rival => { const c = mk({ abil: ['Pick a Side', 'Share It'], two: 1, turn: 'foe' }), h = c.g.HP; c.f.F = 6; if (rival) c.u.rival = c.g.id; c.hit(); const d = await c.foeStrike(6); return [d, h - c.g.HP]; };
    const a = await f(0), b = await f(1); return is([a[1], b[0] === Math.ceil(a[0] / 2), b[1] === Math.floor(a[0] / 2), b[1] > 0], [0, true, true, true]);
  };
  T['Nobody Else: a curse against your friends, and +1 Defense, or +2'] = async () => {
    const f = resonant => { const c = mk({ abil: ['Nobody Else'], ally: 1, resonant }), n = t => X.boons(c.f, t, 'strike', { preview: true }).net, a = [n(c.u), n(c.b)]; c.u.rival = c.f.id; return [n(c.u) - a[0], n(c.b) - a[1], sum(c.u, 'def', null, c.f)]; };
    return is([f(0), f(1)], [[0, -1, 1], [0, -1, 2]]);
  };
  T['Settle It: from anywhere, and it hurts you too'] = async () => { const c = mk({ lo: ['Settle It'], at: 3, F: 9, T: 4 }), h = c.f.HP, m = c.u.HP; c.u.rival = c.f.id; c.miss(); const r = await c.run('Settle It', { wager: 1 }); return is([r, m - c.u.HP, h - c.f.HP >= 12], ['', 4, true]); };

  // ---- a scythe with two seasons
  T['Growing and Cutting: +1 Defense, then +1 damage after a miss, until one hits'] = async () => {
    const c = mk({ abil: ['Growing and Cutting'], F: 9 }), f = () => [sum(c.u, 'def', null, c.f), sum(c.u, 'edge', 'strike', c.f)], out = [f()];
    theirs(c); c.f.F = 5; c.miss(); await c.foeStrike(3); out.push(f()); mine(c); c.miss(); await c.strike(3); out.push(f()); await strike(c); out.push(f());
    return is(out, [[1, 0], [0, 1], [0, 1], [1, 0]]);
  };
  T['Whet the Blade: +2 on the next Strike'] = async () => { const f = async abil => { const c = mk({ abil, F: 9 }); await c.run('Guard Up'); return strike(c); }; return is(await f(['Whet the Blade']) - await f([]), 2); };
  T['Deep Roots and Long Winter: only while it grows'] = async () => { const c = mk({ abil: ['Deep Roots', 'Long Winter'] }), f = () => { return [X.gpushImmune(c.u, c.f), X.armorOf(c.u)]; }, a = f(); c.u.cutting = true; const b = f(); return is([a[0], b[0], a[1] - b[1]], [true, false, 1]); };
  T['Gleaning: a Strike with the scythe ready to cut, once a fight or twice'] = async () => {
    const f = async (cut, resonant) => { const c = mk({ abil: ['Growing and Cutting', 'Gleaning'], resonant, F: 9 }); c.u.HP = 10; for (let i = 0; i < 3; i++) { c.u.cutting = cut; await strike(c); } return c.u.HP - 10; };
    return is([await f(false), await f(true), await f(true, 1)], [0, 4, 8]);
  };
  T['Every Season at Once: both, and it stays'] = async () => { const c = mk({ abil: ['Growing and Cutting'], lo: ['Every Season at Once'], F: 9 }), h = c.f.HP; await c.run('Every Season at Once'); const d = h - c.f.HP; await strike(c); return is([d, sum(c.u, 'def', null, c.f), sum(c.u, 'edge', 'strike', c.f)], [4, 1, 1]); };

  // ---- a dead gardener's crook
  T['Where You Stood: it hurts a foe that ends its turn there, three hexes at most'] = async () => {
    const c = mk({ abil: ['Where You Stood'] }); over(c); const a = ends(c), away = mk({ abil: ['Where You Stood'], at: 1 }); over(away); const b = ends(away), out = [a, b];
    for (let i = 1; i < 5; i++) { X.setCell(away.u, away.Z[i].i); over(away); } out.push(beds(away), away.u.garden.length); return is(out, [1, 0, 3, 3]);
  };
  T['Mind the Beds: slow for foes, not for you'] = async () => { const f = abil => { const c = mk({ abil }); over(c); return [...[c.f, c.u].map(x => (c.Z[x.pos].feats || []).some(q => q.type === 'difficult' && !(q.immune || []).includes(x.key)))]; }; return is([f(['Where You Stood']), f(['Where You Stood', 'Mind the Beds'])], [[false, false], [true, false]]); };
  T["It Won't Stay Put: a hex toward the nearest foe each turn"] = async () => { const c = mk({ abil: ['Where You Stood', "It Won't Stay Put"], at: 2 }); over(c); X.startTurn(c.u); const a = beds(c); over(c); X.startTurn(c.u); return is([a, c.u.garden.includes(c.f.pos)], [2, true]); };
  T['Everything in Flower and Her Last Garden'] = async () => { const c = mk({ abil: ['Where You Stood', 'Her Last Garden'], lo: ['Everything in Flower'], at: 1 }), h = c.f.HP; const r = await c.run('Everything in Flower'); return is([r, h - c.f.HP, c.S(c.f, 'Prone'), ends(c)], ['', 4, true, 3]); };
  T["A World's Worth stays as big as it grew"] = async () => { const c = mk({ abil: ['Where You Stood'], lo: ["A World's Worth"], at: 2 }), h = c.f.HP; await c.run("A World's Worth"); const n = beds(c); over(c); return is([h - c.f.HP, c.S(c.f, 'Immobile'), n > 6, beds(c) === n], [6, true, true, true]); };

  // ---- a staff with a word in its mouth
  T['Say the Word: twice the Tier, then it goes flying'] = async () => { const c = mk({ abil: ['Say the Word'], turn: 'foe' }), h = c.f.HP; c.f.F = 6; c.hit(); const d = await c.foeStrike(6); return is([h - c.f.HP, d > 0, X.band(c.u, c.f)], [4, true, 1]); };
  T["Say the Word can stop an attack for good"] = async () => { const c = mk({ abil: ['Say the Word'], turn: 'foe' }); c.f.HP = 2; c.f.F = 6; c.hit(); return is([await c.foeStrike(6), X.alive(c.f)], [0, false]); };
  T['Another Word: Gather brings it back'] = async () => {
    const f = async abil => { const c = mk({ abil, turn: 'foe', two: 1 }), h = c.g.HP; c.f.F = 6; c.hit(); await c.foeStrike(3); mine(c); await c.run('Gather', {}, null); X.startTurn(c.u); X.setCell(c.f, c.u.pos); c.u.intReady = true; const h2 = c.f.HP; c.f.F = 6; c.hit(); await c.foeStrike(3); return h2 - c.f.HP; };
    return is([await f(['Say the Word']), await f(['Say the Word', 'Another Word'])], [0, 4]);
  };

  // ---- a gun that changes people
  T['A Little Off the Top: 2 less damage from it, for good'] = async () => {
    const f = async go => { const c = mk({ abil: ['A Little Off the Top'], F: 9 }); if (go) await strike(c); theirs(c); c.f.F = 6; c.hit(); return c.foeStrike(6); };
    return is(await f(0) - await f(1), 2);
  };
  T['Hold This Pose and Unfinished Work'] = async () => { const c = mk({ abil: ['Hold This Pose', 'Unfinished Work'] }), f = () => [sum(c.u, 'edge', 'strike', c.f), sum(c.u, 'pierce', 'strike', c.f)], a = f(); c.f.changed = 'hooves'; return is([a, f()], [[0, 0], [2, 2]]); };
  T["Who's Next?: only from a changed foe, and it hurts if it knows you"] = async () => { const f = async (was, resonant) => { const c = mk({ abil: ["Who's Next?"], two: 1, resonant, F: 9 }), h = c.g.HP; c.f.HP = 1; if (was) c.f.changed = 'hooves'; await strike(c); return [!!c.g.changed, h - c.g.HP]; }; return is([await f(0, 1), await f(1, 0), await f(1, 1)], [[false, 0], [true, 0], [true, 2]]); };
  T['Goose: out, or 3 x Tier for anything bigger'] = async () => {
    const f = async fT => { const c = mk({ lo: ['Goose'], two: 1, fT, F: 9 }); c.f.HP = c.f.maxHP = 200; c.hit(); const r = await c.run('Goose', { wager: 9 }); return [r, X.alive(c.f), !!c.f.changed, c.has('goose')]; };
    const a = await f(2), b = await f(3); return is([a, b], [['', false, true, true], ['', true, true, true]]);
  };

  // ---- a crossbow of day and night
  T['Day, Then Night: a Press and a Strike, and both go off'] = async () => {
    const c = mk({ abil: ['Day, Then Night'], F: 9 }), h = c.f.HP, plain = await strike(mk({ F: 9 })); await press(c); const a = JSON.stringify(c.f.marks), d = await strike(c); return is([a, d - plain, c.f.marks], ['{"day":1}', 2, null]);
  };
  T['Day, Then Night: two Strikes only leave the one mark'] = async () => { const c = mk({ abil: ['Day, Then Night'], F: 9 }); await strike(c); await strike(c); return is(JSON.stringify(c.f.marks), '{"night":1}'); };
  T['Pick Your Bolt: an Aim leaves both marks at once'] = async () => {
    const f = async abil => { const c = mk({ abil, at: 1, F: 9 }); c.u.reach = 2; c.u.ranged = true; c.u.atags = ['Bow']; await c.run('Aim', {}, null); await strike(c); return c.f.marks; };
    return is([await f(['Day, Then Night']), await f(['Day, Then Night', 'Pick Your Bolt'])], [{ night: 1 }, null]);
  };
  T['Eclipse: everyone at Close to it'] = async () => { const c = mk({ abil: ['Day, Then Night', 'Eclipse'], two: 1, resonant: 1, F: 9 }), h = c.g.HP; await press(c); c.f.F = 4; await strike(c); return is([h - c.g.HP, c.f.F], [2, 3]); };

  // ---- a pair of splinter claws
  T['They Still Shed: the third one sets them off'] = async () => { const c = mk({ abil: ['They Still Shed'], F: 9 }), n = () => (c.f.splint || {})[c.u.id] || 0, h = c.f.HP, out = []; await press(c); out.push(n()); await press(c); out.push(n(), h - c.f.HP); await press(c); out.push(n(), h - c.f.HP); return is(out, [1, 2, 0, 0, 2]); };
  T['Work Deeper: once a round, when it moves itself'] = async () => { const c = mk({ abil: ['They Still Shed', 'Work Deeper'] }), h = c.f.HP; c.f.splint = { [c.u.id]: 1 }; theirs(c); const go = async () => { const z = c.Z[c.f.pos].links[0]; await X.stepUnit(c.f, { to: z }); return h - c.f.HP; }; return is([await go(), await go()], [2, 2]); };
  T['Dig In, then All of Them, Now'] = async () => { const c = mk({ lo: ['Dig In', 'All of Them, Now'], two: 1, F: 9 }), no = await c.run('All of Them, Now'), h = c.f.HP; mine(c); c.hit(); const w = await c.run('Dig In'); if (w) return w; const d = h - c.f.HP; c.g.splint = { [c.u.id]: 1 }; const g = c.g.HP; mine(c); await c.run('All of Them, Now'); return is([no, d, h - c.f.HP - d, g - c.g.HP, c.f.splint], ['no: no splinter in a foe within Medium', 0, 4, 2, {}]); };

  // ---- a pair of maybe-gauntlets
  T['Somebody Got Hit: the same roll on someone it does hit, once a fight or once a round'] = async () => {
    const f = async abil => { const c = mk({ abil, two: 1, F: 20 }), h = c.g.HP; c.f.Def = 30; c.hit(); await c.strike(4); const a = h - c.g.HP; c.g.HP = h; c.hit(); await c.strike(4); const b = h - c.g.HP; c.g.HP = h; c.u.roundFlags = {}; c.hit(); await c.strike(4); return [a > 0, b > 0, h > c.g.HP, c.f.HP === c.f.maxHP]; };
    return is([await f(['Somebody Got Hit']), await f(['Somebody Got Hit', 'Still Not Certain'])], [[true, false, false, true], [true, false, true, true]]);
  };
  T['Somebody Got Hit does nothing when the roll hits nobody'] = async () => { const c = mk({ abil: ['Somebody Got Hit'], two: 1, F: 9 }), h = c.g.HP; c.miss(); await c.strike(3); return is([h - c.g.HP, c.has('all along')], [0, false]); };

  // ---- a sash of bad luck
  const hitMe = async c => { theirs(c); c.f.F = 6; c.hit(); return c.foeStrike(6); };
  T['Not Today: half now, and half at the end of your next turn'] = async () => { const d = await hitMe(mk({})), c = mk({ abil: ['Not Today'] }); c.u.HP = 20; const a = await hitMe(c), h = c.u.HP; over(c); return is([a === Math.ceil(d / 2), h - c.u.HP === Math.floor(d / 2), c.u.luck], [true, true, null]); };
  T['Not Today: the next foe hit takes it, and you never do'] = async () => {
    const c = mk({ abil: ['Not Today', 'It Runs in the Family'], resonant: 1, F: 9 }); await hitMe(c); const k = c.u.luck.n, plain = await strike(mk({ F: 9 })), h = c.u.HP; mine(c); const d = await strike(c); over(c);
    return is([d - plain === k, c.u.HP === h, c.f.nextCurse], [true, true, 1]);
  };
  T['It Runs in the Family: twice a fight'] = async () => { const f = async abil => { const c = mk({ abil }); await hitMe(c); c.u.luck = null; c.u.intReady = true; c.u.HP = 40; await hitMe(c); return !!c.u.luck; }; return is([await f(['Not Today']), await f(['Not Today', 'It Runs in the Family'])], [false, true]); };

  // ---- a judge's walking chair
  T['It Kneels for You: one free Sprint a fight, and +1 Defense at Close'] = async () => {
    const c = mk({ abil: ['It Kneels for You'], at: 1 }), far = sum(c.u, 'def', null, c.f), out = [far]; X.setCell(c.f, c.u.pos); out.push(sum(c.u, 'def', null, c.f));
    for (let i = 0; i < 2; i++) { mine(c); await c.run('Sprint', { dir: { to: c.Z[c.u.pos].links[0] } }); out.push(c.G.turn.acts); } return is(out, [0, 1, 2, 1]);
  };
  T['Any Stair in Throne: never Prone'] = async () => { const c = mk({ abil: ['Any Stair in Throne'] }); X.setStatus(c.u, 'Prone', 1, c.f); return is(c.S(c.u, 'Prone'), false); };
  T['Longer Legs: a step after a hit, once a round'] = async () => { const c = mk({ abil: ['Longer Legs'], F: 9 }); await strike(c); const a = c.G.turn.extraMove; await strike(c); return is([a, c.G.turn.extraMove], [1, 1]); };
  T['Court Is in Session: and high ground afterwards'] = async () => { const c = mk({ lo: ['Court Is in Session'] }), h = c.f.HP; await c.run('Court Is in Session'); const n = X.boons(c.u, c.f, 'strike', { preview: true }); return is([h - c.f.HP, c.S(c.f, 'Prone'), n.why.includes('high ground')], [6, true, true]); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
