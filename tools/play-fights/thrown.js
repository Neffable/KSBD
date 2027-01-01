// Thrown weapons (equipment.md#throwing-a-weapon): reach, losing the weapon and picking it up,
// two weapons, what can't be thrown, a weapon that comes back, and what the computer does.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/thrown.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  const AXE = 'Hatchet (Medium; Chopping, Thrown), no armour.', KNIVES = 'Throwing knives (Light; Thrown), light armour.';
  const axe = o => { const c = mk(Object.assign({ gear: AXE, atags: ['Bladed', 'Thrown'], at: 1, F: 9 }, o)); c.u.ctrl = 'me'; return c; };
  const knives = o => axe(Object.assign({ gear: KNIVES }, o)), back = o => axe(Object.assign({ abil: ['Shape Weapon'], disc: 'Red Hand', tal: { 'Shape Weapon': ['It ignores 1 Armor, and returns to you when thrown'] } }, o));
  T['Reaches Short and no further, and an ordinary axe does not'] = () => { const f = o => X.reachOf(axe(o).u); return eq([f({}), f({ gear: KNIVES }), f({ gear: 'Axe (Medium; Chopping)', atags: ['Bladed'] })], [1, 1, 0]); };
  T['The same damage thrown as at Close'] = async () => { const f = async (mkr, at) => { const c = mkr({ at }); c.hit(); return c.strike(3); }; return eq([await f(axe, 0) - await f(axe, 1), await f(knives, 0) - await f(knives, 1)], [0, 0]); };
  T['A thrown Strike leaves it where the target stood, hit or miss'] = async () => { const f = async m => { const c = axe(); c[m](); const e = c.u.edge, w = await c.run('Strike', { wager: 4 }); return [w, c.u.flung && c.u.flung.c === c.f.pos, c.u.atags.join(), X.reachOf(c.u), e - c.u.edge]; }; return eq([await f('hit'), await f('miss')], [['', true, 'Unarmed', 0, 1], ['', true, 'Unarmed', 0, 1]]); };
  T['A thrown Press too, and then the Strike is out of reach'] = async () => { const c = axe(); return eq([await c.run('Press'), !!c.u.flung, await c.run('Strike', { wager: 4 })], ['', true, 'no: out of reach']); };
  T['At Close nothing is thrown'] = async () => { const c = axe({ at: 0 }); c.hit(); await c.run('Press'); await c.run('Strike', { wager: 4 }); return eq([c.u.flung || null, c.u.atags.join()], [null, 'Bladed,Thrown']); };
  T['Shape Weapon, mastered: it returns'] = async () => { const c = back(); c.hit(); return eq([await c.run('Press'), await c.run('Strike', { wager: 4 }), c.u.flung || null, X.reachOf(c.u)], ['', '', null, 1]); };
  T['Picked up for nothing at Close, on your own turn'] = async () => { const c = axe(), e = c.u.edge; await c.run('Press'); X.setCell(c.u, c.f.pos); const tn = c.G.turn; c.G.turn = X.newTurnCtx(c.f, 2); X.pickUp(c.u); const no = !!c.u.flung; c.G.turn = tn; const acts = tn.acts; X.pickUp(c.u); return eq([no, !!c.u.flung, c.u.edge === e, c.u.atags.join(), tn.acts === acts, c.has('picks up Hatchet')], [true, false, true, 'Bladed,Thrown', true, true]); };
  T['Walking there picks it up'] = async () => { const c = axe(); await c.run('Press'); await X.freeMove(c.u, { to: c.f.pos }); return eq([!!c.u.flung, c.u.pos === c.f.pos], [false, true]); };
  T['It cannot be knocked out of an empty hand'] = async () => { const c = axe(); const a = X.hasWeapon(c.u); await c.run('Press'); return eq([a, X.hasWeapon(c.u)], [true, false]); };
  T['Gambits need it in your hand'] = async () => { const c = axe(); return eq([await c.run('Feint'), await c.run('Shove')], ['no: out of reach', 'no: out of reach']); };
  T['Two Thrown weapons: the other hand goes first, then the main one, and both come back'] = async () => {
    const c = axe(), h = K.heroes['c:a'], off = { k: 'weapon', id: 'own', name: 'Knife', size: 'Light', tags: ['Paired', 'Thrown'], kinds: ['Bladed'], pw: [] };
    h.offs = [{ k: 'empty', id: 'none', tags: [], kinds: [] }, off]; h.off = off; X.hold(c.u, off);
    const o = []; c.hit(); await c.run('Press'); o.push(!!c.u.flungOff, !!c.u.flung, c.u.off.k, X.reachOf(c.u)); await c.run('Strike', { wager: 4 }); o.push(!!c.u.flung, X.reachOf(c.u)); X.setCell(c.u, c.f.pos); X.pickUp(c.u); o.push(c.u.off.k, !!c.u.flung, !!c.u.flungOff, c.u.atags.join());
    return eq(o, [true, false, 'empty', 1, true, 0, 'weapon', false, false, 'Bladed,Thrown']);
  };
  T['A second Thrown weapon that is not Paired: thrown only as the main one, and it is the main one again'] = async () => {
    const c = mk({ gear: 'Sword (Medium), no armour.', atags: ['Bladed'], at: 1, F: 9 }), h = K.heroes['c:a'], off = { k: 'weapon', id: 'own', name: 'Knife', size: 'Light', tags: ['Thrown'], kinds: ['Bladed'], pw: [] }; c.u.ctrl = 'me';
    h.offs = [{ k: 'empty', id: 'none', tags: [], kinds: [] }, off]; h.off = off; X.hold(c.u, off); c.hit(); const e = c.u.edge, o = [X.reachOf(c.u), await c.run('Change main weapon'), X.reachOf(c.u), e - c.u.edge]; await c.run('Press'); o.push(!!c.u.flungOff, !!c.u.flung, c.u.edge === e, X.reachOf(c.u)); X.setCell(c.u, c.f.pos); X.pickUp(c.u); o.push(c.u.off.k, !!c.u.lead, e - c.u.edge);
    return eq(o, [0, '', 1, 1, true, false, true, 0, 'weapon', true, 1]);
  };
  T['Nobody throws their only weapon as an answer, unless it comes back'] = () => { const f = m => { const c = m({ turn: 'foe' }); c.G.turn = X.newTurnCtx(c.f, 2); return X.counterReach(c.u, c.f); }; return eq([f(axe), f(back)], [false, true]); };
  T['A readied Press is thrown'] = async () => { const c = axe({ F: 0 }); c.u.readyOn = c.f.id; c.G.turn = X.newTurnCtx(c.f, 2); await X.fireReady(c.f); return eq([c.u.F, !!c.u.flung], [2, true]); };
  T['Its numbers come back with it'] = async () => { const c = axe(), e = c.u.edge; await c.run('Press'); const g = c.u.flung.c; X.armsSync(c.u); X.setCell(c.u, g); X.pickUp(c.u); return eq(c.u.edge, e); };
  // ---- the computer's heroes
  T['Computer: keeps its only weapon in hand, and throws it when it is stuck'] = async () => { const c = axe(); c.u.ctrl = 'ai'; const r = X.reachOf(c.u); X.setStatus(c.u, 'Immobile', 2, c.f); c.hit(); await X.aiHeroTurn(c.u); return eq([r, !!c.u.flung, c.f.HP < 200], [0, true, true]); };
  T['Computer: with a weapon that comes back it fights from Short'] = async () => { const c = back(); c.u.ctrl = 'ai'; c.hit(); await X.aiHeroTurn(c.u); return eq([X.band(c.u, c.f), c.f.HP < 200], [1, true]); };
  return T;
}
require('./bench.js')(tests, process.argv[2] || '/tmp/site', process.argv[3]);
