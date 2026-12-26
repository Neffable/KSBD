// Feint takes the Press, Exposed lasts a round, and Feint Master.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/feint.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  const FM = { A: "Your Strikes against a foe you've Exposed get +1 boon", B: "The first time you Feint each foe in a fight, it's also Dazed", M: "A foe you Feint can't use interrupts until the Exposed condition clears" };
  const fm = (which, o) => mk(Object.assign({ abil: ['Feint Master'], F: 8, tal: { 'Feint Master': which.split('').map(k => FM[k]) } }, o));
  const feint = c => { c.hit(); return c.run('Feint'); };
  const why = (c, id) => X.action(id).avail(c.u, c.f);
  const turn = (c, u, during) => { const was = c.G.turn; X.startTurn(u); c.G.turn = X.newTurnCtx(u, 2); if (during) during(); X.endTurn(u); c.G.turn = null; return was; };
  T['Feint, then Strike under Guard in the same turn'] = async () => { const c = mk({ F: 3 }); c.f.guard = 9; const no = why(c, 'Strike'); const r = await feint(c), left = [c.u.F, c.G.turn.pressed, c.G.turn.struck, c.S(c.f, 'Exposed')]; const hp = c.f.HP; c.hit(); const s = await c.run('Strike', { wager: 1 }); return no !== '' && eq([r, left, s, c.f.HP < hp, c.S(c.f, 'Exposed')], ['', [1, true, false, true], '', true, false]); };
  T['One Press or one Feint a turn'] = async () => { const f = async (a, b) => { const c = mk({ F: 6 }); c.hit(); await c.run(a); c.G.turn.acts = 2; return why(c, b); }; return eq([await f('Press', 'Feint'), await f('Feint', 'Press'), await f('Feint', 'Rush') !== ''], ['already used your Press this turn', 'already used your Press this turn', true]); };
  T['A Strike first still leaves room for a Feint'] = async () => { const c = mk({ F: 9 }); c.hit(); await c.run('Strike', { wager: 4 }); return why(c, 'Feint') || true; };
  T['A miss costs the Feint and 1 more Flame'] = async () => { const c = mk({ F: 5 }); c.miss(); await c.run('Feint'); return eq([c.u.F, c.S(c.f, 'Exposed')], [2, false]); };
  T["Exposed outlasts the foe's own turns, and ends as your next turn starts"] = async () => { const c = mk({ F: 5 }); await feint(c); X.endTurn(c.u); const out = [c.S(c.f, 'Exposed')]; for (let i = 0; i < 2; i++) { turn(c, c.f); out.push(c.S(c.f, 'Exposed')); } X.startTurn(c.u); out.push(c.S(c.f, 'Exposed')); return eq(out, [true, true, true, false]); };
  T["Caused on someone else's turn: to the end of your next turn"] = async () => { const c = mk({ turn: 'foe' }); X.setStatus(c.f, 'Exposed', 1, c.u); let mid; turn(c, c.u, () => { mid = c.S(c.f, 'Exposed'); }); return eq([mid, c.S(c.f, 'Exposed')], [true, false]); };
  T["A longer Exposed keeps its own length"] = async () => { const c = mk({}); X.setStatus(c.f, 'Exposed', 2, c.u); X.startTurn(c.u); return c.S(c.f, 'Exposed'); };
  T['Talent A: a boon on your Strikes, not an ally\'s'] = async () => { const c = fm('A', { ally: true }), p = u => X.hitChance(u, c.f, 'strike', {}).p; c.f.Def = 15; const a = p(c.u), b0 = p(c.b); await feint(c); const mine = p(c.u) > a, ally = p(c.b) === b0; c.f.st = {}; X.setStatus(c.f, 'Exposed', 1, c.b); return eq([mine, ally, p(c.u) === a], [true, true, true]); };
  T['Talent B: Dazed the first time for each foe'] = async () => { const c = fm('B', { two: 1 }), f = async x => { x.st = {}; c.G.turn.pressed = false; c.G.turn.acts = 2; c.u.F = 8; c.hit(); await c.run('Feint', {}, x); return [c.S(x, 'Exposed'), c.S(x, 'Dazed')]; }; return eq([await f(c.f), await f(c.f), await f(c.g)], [[true, true], [true, false], [true, true]]); };
  T['Mastery: no interrupts until Exposed clears'] = async () => { const c = fm('M'), can = () => X.canAnswer(c.f); c.f.intReady = true; const out = [can()]; await feint(c); out.push(can()); X.endTurn(c.u); turn(c, c.f); c.f.intReady = true; out.push(can()); X.startTurn(c.u); out.push(can()); return eq(out, [true, false, false, true]); };
  T['Mastery: the Strike that uses the opening is covered to its end'] = async () => { const c = fm('M'); c.f.intReady = true; await feint(c); let seen; const w = X.canAnswer; c.hit(); const o = { onHit: () => { seen = [c.S(c.f, 'Exposed'), w(c.f)]; } }; await X.strike(c.u, c.f, 3, o); return eq([seen, w(c.f)], [[false, false], true]); };
  T['Mastery: an Exposed from someone else gives nothing'] = async () => { const c = fm('M'); c.f.intReady = true; await feint(c); X.setStatus(c.f, 'Exposed', 1, c.u); return X.canAnswer(c.f); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
