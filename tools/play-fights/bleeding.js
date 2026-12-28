// Bleeding (combat.md): 1 damage for each action spent and each interrupt used, once it's finished.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/bleeding.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, left = u => u.HP + u.vig, cut = (c, x, n) => X.setStatus(x, 'Bleeding', n || 1, x === c.u ? c.f : c.u);
  // take an action the way a tap does
  const act = async (c, id) => { c.u.ctrl = 'me'; c.G.waiting = { kind: 'act', u: c.u, t: c.f.id, resolve() {} }; c.G.busy = false; const h = left(c.u); await X.exec(id, {}); return h - left(c.u); };
  T['An action costs 1, through Armor'] = async () => { const c = mk({ armor: 5 }); cut(c, c.u); const a = await act(c, 'Guard Up'), b = await act(c, 'Gather'); return a === 1 && b === 1 && c.G.turn.acts === 0 || [a, b]; };
  T['Nothing without Bleeding'] = async () => await act(mk({}), 'Guard Up') === 0;
  T['The free move is free, a Withdraw is not'] = async () => {
    const go = async at => { const c = mk({ at }); cut(c, c.u); c.u.ctrl = 'me'; const h = left(c.u); await X.freeMove(c.u, { to: c.Z[c.u.pos].links[0] }); await X.bleedNow(); return h - left(c.u); };
    const a = await go(2), b = await go(0); return a === 0 && b === 1 || [a, b];
  };
  T['Actions spent before the wound do not count'] = async () => { const c = mk({}); c.G.turn.acts--; cut(c, c.u); const h = left(c.u); await X.bleedNow(); return left(c.u) === h; };
  T['An extra action is no way out'] = async () => { const c = mk({}); cut(c, c.u); await act(c, 'Guard Up'); const h = left(c.u); c.G.turn.acts++; c.G.turn.paid++; await X.bleedNow(); c.G.turn.acts--; await X.bleedNow(); return h - left(c.u) === 1; };
  T['An interrupt costs 1, once the attack is over'] = async () => { const c = mk({ turn: 'foe' }); c.G.turn = X.newTurnCtx(c.f, 2); cut(c, c.u); c.u.intReady = true; const h = left(c.u); X.useInt(c.u); const mid = h - left(c.u); await X.bleedNow(); return mid === 0 && h - left(c.u) === 1; };
  T["A foe's interrupt costs 1"] = async () => { const f = async on => { const c = mk({ F: 9, }); if (on) cut(c, c.f, 3); const h = c.f.HP; X.useInt(c.f); await X.bleedNow(); return h - c.f.HP; }; return await f(1) === 1 && await f(0) === 0; };
  const foeGo = async (c, hp) => { c.f.F = 0; c.u.intReady = false; if (hp) c.f.HP = hp; cut(c, c.f); c.miss(); const h = c.f.HP; await X.foeTurn(c.f); return h - c.f.HP; };
  T['A healthy foe fights on, and pays'] = async () => { const c = mk({ turn: 'foe' }), n = await foeGo(c); return n === 2 && c.has('Strikes') && c.S(c.f, 'Bleeding') || n; };
  T['A foe about to drop binds the wound first'] = async () => { const c = mk({ turn: 'foe' }), n = await foeGo(c, 1); return n === 0 && !c.S(c.f, 'Bleeding') && c.has('Presses') || [n, c.f.st]; };
  T['A mob binds its wounds, then makes its attack'] = async () => { const c = mk({ turn: 'foe', foe: 'axe' }); cut(c, c.f); c.u.intReady = false; c.f.F = 0; const b = c.f.bodies; await X.foeTurn(c.f); return c.f.bodies === b && !c.S(c.f, 'Bleeding') && c.has('Press') || [b, c.f.bodies]; };
  T['A Dazed mob attacks and loses a body'] = async () => { const c = mk({ turn: 'foe', foe: 'axe' }); cut(c, c.f); X.setStatus(c.f, 'Dazed', 1, c.u); c.u.intReady = false; c.f.F = 0; const b = c.f.bodies; await X.foeTurn(c.f); return b - c.f.bodies === 1 && c.S(c.f, 'Bleeding') || [b, c.f.bodies]; };
  T['Binding the wound costs no damage, but an action'] = async () => { const c = mk({}); cut(c, c.u); const a = await act(c, 'Guard Up'), b = await act(c, 'Bind wound'); return a === 1 && b === 0 && c.G.turn.acts === 0 && !c.S(c.u, 'Bleeding') || [a, b]; };
  T["The computer's hero binds it before it kills them"] = async () => { const c = mk({ F: 3 }); cut(c, c.u); c.u.HP = 1; c.u.vig = 0; c.miss(); await X.aiHeroTurn(c.u); return c.u.HP === 1 && !c.S(c.u, 'Bleeding') && c.G.turn.acts === 0 || [c.u.HP, c.G.turn.acts]; };
  T['It lasts until then'] = async () => { const c = mk({ turn: 'foe' }); cut(c, c.u); for (let i = 0; i < 4; i++) { X.startTurn(c.u); c.G.turn = X.newTurnCtx(c.u, 2); X.endTurn(c.u); } return c.S(c.u, 'Bleeding'); };
  T['The game master sees Bind wound'] = async () => { const c = mk({ turn: 'foe' }); c.G.turn = X.newTurnCtx(c.f, 2); const has = () => X.gmChoices(c.f, c.G.turn, null, () => false).opts.find(o => o.id === 'Bind wound'); const no = has(); cut(c, c.f); has().run(); return !no && !c.S(c.f, 'Bleeding') && c.G.turn.acts === 1; };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
