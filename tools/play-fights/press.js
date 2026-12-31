// A Press needs no roll: what it gives, and who gets the extra Flame. And what weapon sizes and armour give.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/press.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {};
  const eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  // Flame gained by each of n Presses
  const gains = async (c, n, o) => { const out = []; for (let i = 0; i < n; i++) { const F = c.u.F; await X.press(c.u, c.f, o); out.push(c.u.F - F); } return out; };
  T['Always hits: 2 Flame, Guard down 1, no dice'] = async () => { const c = mk({ F: 0 }); c.f.Def = 99; c.miss(); const g = await gains(c, 1); return eq([g, c.f.pressHits, X.rng.queue.length, c.has('miss')], [[2], 1, 40, false]); };
  T['Curses and boons change nothing'] = async () => { const f = async st => { const c = mk({ F: 0 }); if (st) X.setStatus(c.u, st, 2, c.f); return (await gains(c, 1))[0]; }; return eq([await f('Prone'), await f('Blinded'), await f('')], [2, 2, 2]); };
  T['A Press leaves Aim for the Strike'] = async () => { const c = mk({ F: 3, at: 1, atags: ['Bow'] }); c.u.reach = 1; c.f.Def = 15; const p = () => X.hitChance(c.u, c.f, 'strike', {}).p, a = p(); c.u.roundFlags = { aim: true }; const b = p(); await X.press(c.u, c.f); const d = p(); await c.strike(2); return b > a && d === b && p() === a || [a, b, d, p()]; };
  // ---- cover stops a Press from Short or further
  const cov = (c, t, grade) => { c.Z[t.pos].feats = [{ type: 'cover', name: 'Crates', grade: grade || 'light' }]; };
  T['Cover: no Press from range, light or heavy'] = async () => { const f = async (at, grade) => { const c = mk({ F: 0, at }); c.u.reach = 3; if (grade) cov(c, c.f, grade); const r = await c.run('Press'); return [r, c.u.F, c.f.pressHits]; }; const no = ["no: it's in cover: Press it from Close", 0, 0]; return eq([await f(1, 'light'), await f(2, 'heavy'), await f(2), await f(0, 'heavy')], [no, no, ['', 2, 1], ['', 2, 1]]); };
  T['Cover: a foe at range can\'t Press a hero, and a Strike still can'] = async () => { const c = mk({ F: 0, at: 2 }); c.f.reach = 3; cov(c, c.u); const F = c.f.F; const r = await X.press(c.f, c.u); c.f.F = 6; c.hit(); return eq([r.hit, c.f.F - 6 === 0 || c.f.F, c.u.pressHits || 0, await c.foeStrike(6) > 0], [false, true, 0, true]); };
  T['Cover: Rush still Presses, at Close'] = async () => { const c = mk({ F: 0, at: 1 }); cov(c, c.f); return eq([await c.run('Rush'), c.u.F], ['', 3]); };
  T['Cover: Flexible gets past it, but not past full cover'] = async () => { const f = async grade => { const c = mk({ F: 0, at: 1 }); c.u.reach = 1; c.u.flexible = true; cov(c, c.f, grade); return (await c.run('Press')) === ''; }; return eq([await f('heavy'), await f('full')], [true, false]); };
  T['Cover: Push of Air Presses past it, Strike-only abilities don\'t'] = async () => { const f = async (ab, o) => { const c = mk(Object.assign({ F: 0, at: 1, abil: ab }, o)); c.u.reach = 1; c.u.lit = true; cov(c, c.f, 'heavy'); return (await c.run('Press')) === ''; }; return eq([await f(['Push of Air']), await f(['Tear Down the House']), await f([])], [true, false, false]); };
  T['Cover: Seeking Flight gets past even full cover'] = async () => { const f = async ab => { const c = mk({ F: 0, at: 2, abil: ab, atags: ['Bow'], reach: 3 }); cov(c, c.f, 'full'); return (await c.run('Press')) === ''; }; return eq([await f(['Seeking Flight']), await f([])], [true, false]); };
  T['Cover: a readied Press waits'] = async () => { const c = mk({ F: 0, at: 1 }); c.u.reach = 1; cov(c, c.f); c.u.readyOn = c.f.id; await X.fireReady(c.f); const a = [c.u.F, c.u.readyOn === c.f.id]; c.Z[c.f.pos].feats = []; await X.fireReady(c.f); return eq([a, c.u.F], [[0, true], 2]); };
  T['Paper Wall turns a Press from range aside'] = async () => { const f = async at => { const c = mk({ turn: 'foe', at, abil: ['Paper Wall'], relic: 'A fan of red paper', resonant: true }); c.u.intReady = true; c.f.reach = 3; const F = c.f.F; const n = c.u.gints.filter(x => x.src === 'Paper Wall').length; return [n, X.gIntOpts('attacked', c.f, c.u, 'press', {}).length]; }; return eq([await f(2), await f(0)], [[1, 1], [1, 0]]); };
  T['Computer: an archer foe goes for the hero in the open'] = async () => { const c = mk({ turn: 'foe', ally: 1, at: 2 }); c.f.reach = 3; c.f.F = 0; cov(c, c.u); const z = c.Z.find(z => z.i !== c.u.pos && X.dist(z.i, c.f.pos) === 2); X.setCell(c.b, z.i); return eq(X.foePlan(c.f, 2, null, null, false).t.id === c.b.id, true); };
  T['Rush: 1 more Flame'] = async () => { const c = mk({ F: 0, at: 1 }); const r = await c.run('Rush'); return eq([r, c.u.F, X.band(c.u, c.f), c.S(c.u, 'Overextended')], ['', 3, 0, true]); };
  T['Light weapon: nothing extra on a Press'] = async () => { const f = async gear => gains(mk({ F: 0, gear }), 2); return eq([await f('Knife (Light; Thrown, Concealable), no armour.'), await f('Broadsword (Medium; Balanced, Chopping), no armour.')], [[2, 2], [2, 2]]); };
  T['Paired: 2 more Flame, once a fight'] = async () => { const c = mk({ F: 0 }); c.u.pairedArm = true; return eq(await gains(c, 2), [4, 2]); };
  T['Edge Path: nothing extra on a bloodied foe'] = async () => { const f = async (path, hp) => { const c = mk({ F: 0 }); c.u.path = path; c.f.HP = hp; return (await gains(c, 1))[0]; }; return eq([await f('Edge', 50), await f('Edge', 200), await f('Breath', 50)], [2, 2, 2]); };
  // a foe Strikes the hero twice in a round, then once in the next: Flame gained by the hero after each
  const struck = async (path, hits, ally) => { const c = mk({ F: 0, ally }), out = []; c.u.path = path; const t = ally ? c.b : c.u; for (let i = 0; i < 3; i++) { if (i === 2) c.u.roundFlags = {}; const F = c.u.F; t.HP = t.maxHP; c.f.F = 6; if (hits) c.hit(); else c.miss(); await c.foeStrike(6, t); out.push(c.u.F - F); } return out; };
  T['Opening: Edge gains 1 Flame on a miss, once a round'] = async () => eq([await struck('Edge', false), await struck('Edge', true), await struck('Iron', false)], [[1, 0, 1], [0, 0, 0], [0, 0, 0]]);
  T['Opening: a miss on an ally counts'] = async () => eq([await struck('Edge', false, true), await struck('Edge', true, true), await struck('Iron', false, true)], [[1, 0, 1], [0, 0, 0], [0, 0, 0]]);
  // the foe is a band away from a Blinded hero, then at Close
  T['Opening: Blinded, only a foe at Close counts'] = async () => { const f = async at => { const c = mk({ F: 0, ally: true, at }); c.u.path = 'Edge'; c.f.reach = 3; X.setStatus(c.u, 'Blinded', 2, c.f); c.f.F = 6; c.miss(); await c.foeStrike(6, c.b); return c.u.F; }; return eq([await f(1), await f(0)], [0, 1]); };
  T['Opening: a foe\'s gambit that misses counts, a hero\'s miss doesn\'t'] = async () => { const c = mk({ F: 0, ally: true }); c.u.path = 'Edge'; c.f.F = 6; c.miss(); await X.gambit(c.f, c.b, 2, 'Test', async () => {}, {}); const a = c.u.F; c.u.roundFlags = {}; c.b.F = 6; c.miss(); await X.strike(c.b, c.f, 6, {}); return eq([a, c.u.F], [1, 1]); };
  T['Heroics: Iron gains 1 Flame on a hit, once a round'] = async () => eq([await struck('Iron', true), await struck('Art', true)], [[1, 0, 1], [0, 0, 0]]);
  T['Heroics: a hit on an ally doesn\'t count'] = async () => eq(await struck('Iron', true, true), [0, 0, 0]);
  T['Steady Breath: Breath gains 1 Flame when Pressed, once a round'] = async () => { const f = async path => { const c = mk({ F: 0 }), out = []; c.u.path = path; for (let i = 0; i < 3; i++) { if (i === 2) c.u.roundFlags = {}; const F = c.u.F; await X.press(c.f, c.u); out.push(c.u.F - F); } return out; }; return eq([await f('Breath'), await f('Edge')], [[1, 0, 1], [0, 0, 0]]); };
  // numbers saved by the creator before Breath had +1 Guard get it here, in every Form, and only once
  T['A Breath character saved before the change gets its Guard'] = async () => {
    const R = 'ksbd-play-roster-v1', was = localStorage[R], f = (path, pathGuard) => {
      localStorage[R] = JSON.stringify({ old: { name: 'Old', path, disc: 'Iron Monk', tier: 1, Def: 8, HP: 16, armor: 0, guard: 3, edge: 1, pathGuard, form: 'A', alts: [{ form: 'A', guard: 3 }, { form: 'B', guard: 2 }], sig: 'x', abil: [] } });
      for (let i = 0; i < 2; i++) K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 });
      const u = K.state().units.find(x => x.key === 'c:old'); return [u.guard].concat(K.heroes['c:old'].alts.map(x => x.guard));
    };
    try { return eq([f('Breath'), f('Breath', 1), f('Iron')], [[4, 4, 3], [3, 3, 2], [3, 3, 2]]); } finally { if (was === undefined) delete localStorage[R]; else localStorage[R] = was; }
  };
  // and numbers saved when Iron gave 2 Armor lose 1, in every Form and in none, and only once
  T['An Iron character saved before the change has 1 less Armor'] = async () => {
    const R = 'ksbd-play-roster-v1', was = localStorage[R], f = (path, pathArmor) => {
      localStorage[R] = JSON.stringify({ old: { name: 'Old', path, disc: 'Juggernaut', tier: 1, Def: 6, HP: 20, armor: 4, guard: 3, edge: 1, pathGuard: 1, pathArmor, form: 'A', alts: [{ form: 'A', armor: 4 }, { form: 'B', armor: 3 }], none: { armor: 2 }, sig: 'x', abil: [] } });
      for (let i = 0; i < 2; i++) K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 });
      const u = K.state().units.find(x => x.key === 'c:old'), h = K.heroes['c:old']; return [u.armor].concat(h.alts.map(x => x.armor), h.none.armor);
    };
    try { return eq([f('Iron'), f('Iron', 1), f('Edge')], [[3, 3, 2, 1], [4, 4, 3, 2], [4, 4, 3, 2]]); } finally { if (was === undefined) delete localStorage[R]; else localStorage[R] = was; }
  };
  // numbers saved when Pure Vessel gave +1 Armor at all times lose it in First Purity, where play mode adds 2 while unmarked
  T['A reader saved before the change loses Pure Vessel\'s flat Armor'] = async () => {
    const R = 'ksbd-play-roster-v1', was = localStorage[R], f = (vesselArmor, abil) => {
      localStorage[R] = JSON.stringify({ old: { name: 'Old', path: 'Edge', disc: 'Cutter', tier: 5, Def: 10, HP: 30, armor: 2, guard: 5, edge: 5, pathGuard: 1, pathArmor: 1, pathEdge: 1, vesselArmor, form: 'First Purity', alts: [{ form: 'First Purity', armor: 2 }, { form: 'B', armor: 1 }], none: { armor: 0 }, sig: 'x', abil } });
      for (let i = 0; i < 2; i++) K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 });
      const u = K.state().units.find(x => x.key === 'c:old'), h = K.heroes['c:old']; return [u.armor].concat(h.alts.map(x => x.armor), h.none.armor);
    };
    try { return eq([f(undefined, ['Pure Vessel']), f(1, ['Pure Vessel']), f(undefined, [])], [[1, 1, 1, 0], [2, 2, 1, 0], [2, 2, 1, 0]]); } finally { if (was === undefined) delete localStorage[R]; else localStorage[R] = was; }
  };
  // numbers saved when Edge gave a flat +1 damage get the rest of their Tier, in every Form and in none, and only once
  T['An Edge character saved before the change gets +Tier damage'] = async () => {
    const R = 'ksbd-play-roster-v1', was = localStorage[R], f = (path, tier, pathEdge) => {
      localStorage[R] = JSON.stringify({ old: { name: 'Old', path, disc: 'Cutter', tier, Def: 10, HP: 30, armor: 0, guard: 5, edge: 5, pathGuard: 1, pathArmor: 1, pathEdge, form: 'A', alts: [{ form: 'A', edge: 5 }, { form: 'B', edge: 6 }], none: { edge: 4 }, sig: 'x', abil: [] } });
      for (let i = 0; i < 2; i++) K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 });
      const u = K.state().units.find(x => x.key === 'c:old'), h = K.heroes['c:old']; return [u.edge].concat(h.alts.map(x => x.edge), h.none.edge);
    };
    try { return eq([f('Edge', 3), f('Edge', 1), f('Edge', 3, 1), f('Iron', 3)], [[7, 7, 8, 6], [5, 5, 6, 4], [5, 5, 6, 4], [5, 5, 6, 4]]); } finally { if (was === undefined) delete localStorage[R]; else localStorage[R] = was; }
  };
  T['A mob loses a body to the first Press each round'] = async () => { const c = mk({ F: 0, foe: 'axe' }), n = c.f.bodies, out = []; for (let i = 0; i < 3; i++) { if (i === 2) c.G.round++; await X.press(c.u, c.f); out.push(n - c.f.bodies); } return eq(out, [1, 1, 2]); };
  T['Weapon sizes: to hit, damage, and no Defense lost'] = async () => { const z = JSON.parse(document.getElementById('ksbd-play-items').textContent).sizes; return eq(z.map(s => [s.name, s.hit, s.edge]), [['Light', 2, 0], ['Medium', 1, 1], ['Heavy', 0, 2]]); };
  T['Worn armour adds to Armor, with no limit'] = async () => { const z = JSON.parse(document.getElementById('ksbd-play-items').textContent).armour, f = n => { const c = mk({}); c.u.armor = n; return X.armorOf(c.u); }; return eq([z.map(a => [a.name, a.armor]), f(4), f(6)], [[['None', 0], ['Light', 1], ['Heavy', 2]], 4, 6]); };
  T['Foes have the HP their stat block prints'] = async () => { const c = mk({}); K.setup({ party: { cutter: 'ai', monk: 'ai', angel: 'ai', white: 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); const l = K.state().units.filter(u => u.side === 'foe' && u.kind !== 'mob' && u.kind !== 'Legend'); return l.length > 0 && l.every(u => u.maxHP === K.foes[u.key].HP) || l.map(u => [u.name, K.foes[u.key].HP, u.maxHP]); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
