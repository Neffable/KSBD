// What you hold (equipment.md#what-you-hold): the other hand's shield, second weapon or held relic, swapping it in a
// fight, items for free with a hand empty, losing the weapon, and characters saved while Shield and Paired were tags.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/hands.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, B = K.bag, D = B.D, R = 'ksbd-play-roster-v1';
  const eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  // a saved character as the app takes it in, dressed in a pack
  const sheet = (o, pack) => {
    localStorage[R] = JSON.stringify({ old: Object.assign({ name: 'Old', path: 'Breath', disc: 'Test', perks: 1, pathGuard: 1, silk: 1, races: 1, keyless: 1, tier: 2, Def: 8, HP: 16, guard: 3, edge: 4, hit: 1, F: 3, feintCost: 2, gear: 'Sword (Medium; Chopping), no armour.', form: '', sig: 'x', abil: [], loadout: [], atags: ['Bladed'], kinds: ['Bladed'], hands: 1, off: { k: 'empty' } }, o) });
    K.ui.setup.packs = pack ? { 'c:old': pack } : {}; K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); B.regear(); K.newGame();
    const g = K.state(); g.token = {}; const u = g.units.find(x => x.key === 'c:old'), f = g.units.find(x => x.side === 'foe'); g.turn = X.newTurnCtx(u, 2); K.ui.packs = null;
    return { u, f, g, h: K.heroes['c:old'], swap: async id => { g.turn.moved = false; const w = X.action('Swap hands').avail(u) || (X.action('Swap hands').show(u) ? '' : 'hidden'); if (!w) await X.action('Swap hands').run(u, f, { hold: id }); return w; } };
  };
  const now = u => [u.Def, u.edge, u.hit, u.feintCost, (u.atags || []).join('+'), !!u.hooked, u.pierce || 0, u.off.k];
  const HOOK = { k: 'weapon', name: 'Hook sword', size: 'Light', tags: ['Hooked', 'Balanced', 'Piercing', 'Thrown'], kinds: ['Bladed'] };
  const it = (id, k, of) => ({ id, k, of, n: '' });
  const LAMP = D.relics.find(r => r.gear.slot === 'held' && r.powers.some(p => p.tier === 1 && p.type === 'Passive')) || D.relics.find(r => r.gear.slot === 'held');

  T['Every relic has a slot: seven held, the mirror a shield'] = () => eq([D.relics.filter(r => r.gear.slot === 'held').length, D.relics.filter(r => r.gear.slot === 'shield').map(r => r.name).length, D.relics.filter(r => r.gear.shield || r.gear.pair).length], [6, 1, 2]);
  T['A shield: +1 Defense, and the free move puts it away and takes it up'] = async () => {
    const c = sheet({ Def: 9, off: { k: 'shield', name: 'Buckler' } }), a = now(c.u), w = [await c.swap('none')], b = now(c.u); const m = c.g.turn.moved; w.push(await c.swap('own')); const d = now(c.u); c.g.turn.moved = true; const no = X.action('Swap hands').avail(c.u);
    return eq([a, w, b, m, d, no], [[9, 4, 1, 2, 'Bladed', false, 0, 'shield'], ['', ''], [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], true, [9, 4, 1, 2, 'Bladed', false, 0, 'shield'], 'uses your free move, already spent']);
  };
  T['A second weapon: its tags on every attack, and only while it is there'] = async () => {
    const c = sheet({ off: HOOK, feintCost: 1, pierce: 1, atags: ['Bladed', 'Thrown'] }), a = now(c.u); await c.swap('none'); const b = now(c.u); await c.swap('own');
    return eq([a, b, now(c.u)], [[8, 4, 1, 1, 'Bladed+Thrown', true, 1, 'weapon'], [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], [8, 4, 1, 1, 'Bladed+Thrown', true, 1, 'weapon']]);
  };
  T['Disarmed: the shield stays, and a second weapon is what you fight with'] = async () => {
    const f = o => { const c = sheet(o), a = now(c.u); X.setStatus(c.u, 'Disarmed', 9, c.f); const b = now(c.u); X.clearStatus(c.u, 'Disarmed'); return [b, JSON.stringify(now(c.u)) === JSON.stringify(a)]; };
    return eq([f({ Def: 9, off: { k: 'shield' } }), f({ off: HOOK, feintCost: 1, pierce: 1, atags: ['Bladed', 'Thrown'] })], [[[9, 3, 2, 2, 'Unarmed', false, 0, 'shield'], true], [[8, 3, 2, 1, 'Bladed+Thrown', true, 1, 'weapon'], true]]);
  };
  T['Disarmed, then a swap: nothing is counted twice'] = async () => {
    const c = sheet({ off: HOOK, feintCost: 1, pierce: 1, atags: ['Bladed', 'Thrown'] }), a = now(c.u); X.setStatus(c.u, 'Disarmed', 9, c.f); await c.swap('none'); const b = now(c.u); await c.swap('own'); const d = now(c.u); await c.swap('none'); X.clearStatus(c.u, 'Disarmed'); const e = now(c.u); await c.swap('own');
    return eq([b, d, e, JSON.stringify(now(c.u)) === JSON.stringify(a)], [[8, 3, 2, 2, 'Unarmed', false, 0, 'empty'], [8, 3, 2, 1, 'Bladed+Thrown', true, 1, 'weapon'], [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], true]);
  };
  T['Items: free with an empty hand, the free move or an action without, thrown ones an action either way'] = async () => {
    const f = async (off, of, moved) => { const c = sheet({ off }); c.u.bag = [it('i1', 'use', of)]; c.g.turn.moved = !!moved; const a = X.action('use:' + of), w = a.avail(c.u, c.f), n = c.g.turn.acts; if (!w) await a.run(c.u, c.f, { dest: c.u.pos }); return [w, n - c.g.turn.acts, c.g.turn.moved && !moved]; };
    return eq([await f({ k: 'empty' }, 'Breath pearl'), await f({ k: 'empty' }, 'Breath pearl', 1), await f({ k: 'shield' }, 'Breath pearl'), await f({ k: 'shield' }, 'Breath pearl', 1), await f({ k: 'empty' }, 'Bottled furnace')], [['', 0, false], ['', 0, false], ['', 0, true], ['', 1, false], ['', 1, false]]);
  };
  T['Items: two hands on the weapon cost the free move, until it is gone'] = async () => {
    const c = sheet({ gear: 'Greatsword (Heavy; Two-handed), no armour.', off: { k: 'full' } }), h = () => { c.u.bag = [it('i1', 'use', 'Breath pearl')]; return X.handFree(c.u); }, a = h(); X.setStatus(c.u, 'Disarmed', 9, c.f); return eq([a, h()], [false, true]);
  };
  T['A held relic: its powers sleep while it is put away'] = async () => {
    const id = n => X.afx && X.afx(n + ' (relic)') ? n + ' (relic)' : n, gift = LAMP.powers.filter(p => p.tier === 1 && !p.needs.length).map(p => p.name), pack = { items: [it('i1', 'relic', LAMP.name)], on: ['i1'], off: 'i1', woke: { i1: gift.slice(0, 1) } };
    const c = sheet({ off: { k: 'empty' } }, pack), a = [c.u.off.k, c.u.sleepy || null, c.h.off.pw.length]; await c.swap('none'); const b = [c.u.off.k, (c.u.sleepy || []).length, (c.u.sleepy || []).some(n => n.replace(' (relic)', '') === gift[0])]; await c.swap('i1');
    return eq([a, b, c.u.sleepy || null], [['relic', null, 2], ['empty', 2, true], null]);
  };
  T['A held relic beside a Two-handed weapon: taking it up puts the weapon away'] = async () => {
    const c = sheet({ gear: 'Greatsword (Heavy; Two-handed), no armour.', edge: 6, hit: 0, off: { k: 'full' } }, { items: [it('i1', 'relic', LAMP.name)], on: ['i1'], woke: { i1: [] } }), a = now(c.u), s = (c.u.sleepy || []).length > 0; await c.swap('i1'); const b = now(c.u), z = c.u.sleepy || null; await c.swap('full'); const d = now(c.u), again = [await c.swap('i1')]; c.g.turn.moved = false; await X.action('Take up your weapon').run(c.u);
    return eq([a, s, b, z, JSON.stringify(d) === JSON.stringify(a), JSON.stringify(now(c.u)) === JSON.stringify(a)], [[8, 6, 0, 2, 'Bladed', false, 0, 'full'], true, [8, 3, 2, 2, 'Unarmed', false, 0, 'relic'], null, true, true]);
  };
  T['Road Stance: +1 Defense only without a shield'] = async () => { const f = k => { const c = mk({ abil: ['Walking Staff', 'Road Stance'], form: 'Road Stance' }); c.u.off = { k, tags: [], kinds: [] }; return X.defense(c.u); }; return eq(f('empty') - f('shield'), 1); };
  T['The bag: a shield, a second weapon, and a new main weapon'] = async () => {
    const k = 'c:old', c = sheet({}, { items: [it('i1', 'shield', 'Shield'), it('i2', 'weapon', 'Hook sword'), it('i3', 'weapon', 'Greatsword')] }), st = () => { const h = K.heroes[k]; return [h.Def, h.edge, h.off.k, h.offs.length]; }, out = [st()]; K.ui.screen = 'setup';
    for (const m of [['hand', 'i1'], ['hand', 'i2'], ['on', 'i3'], ['hand', 'i1'], ['off', 'i3'], ['hand', 'none'], ['hand', 'i1'], ['drop', 'i1']]) { const w = B.op({ op: m[0], k, id: m[1] }); out.push(w ? w : st()); }
    return eq(out, [[8, 4, 'empty', 3], [9, 4, 'shield', 3], [8, 4, 'weapon', 3], [8, 6, 'full', 2], 'Both hands are on a Two-handed weapon.', [8, 4, 'weapon', 3], [8, 4, 'empty', 3], [9, 4, 'shield', 3], [8, 4, 'empty', 2]]);
  };
  T['A pack from before: renamed weapons, and the shield that came with one'] = () => { const p = B.cleanPack({ items: [it('i1', 'weapon', 'Spear and shield'), it('i2', 'weapon', 'Pair of hook swords')], on: ['i1'] }), q = B.cleanPack(p); return eq([p.items.map(x => [x.k, x.of]), p.off, JSON.stringify(p) === JSON.stringify(q)], [[['weapon', "Soldier's spear"], ['weapon', 'Hook sword'], ['shield', 'Shield']], 'i1s', true]); };
  T['A sheet from before: Shield and Paired become things you hold'] = () => {
    const f = (gear, o) => { const c = sheet(Object.assign({ gear, hands: 0, off: undefined, kinds: undefined }, o)); return [c.h.gear, c.u.Def, c.u.edge, c.u.off.k]; };
    return eq([f('Spear (Medium; Shield, Piercing), no armour.'), f('Claws (Light; Worn, Paired), no armour.'), f('Maul (Heavy; Two-handed), no armour.'), f('Sword (Medium), no armour.', { relic: LAMP.name, relicAt: 'worn' })],
      [['Spear (Medium; Piercing), no armour.', 8, 5, 'shield'], ['Claws (Light; Worn), no armour.', 8, 4, 'weapon'], ['Maul (Heavy; Two-handed), no armour.', 8, 4, 'full'], ['Sword (Medium), no armour.', 8, 4, 'relic']]);
  };
  T['Relic weapons that fill both hands'] = () => { const f = n => { const c = sheet({}, { items: [it('i1', 'relic', n)], on: ['i1'], woke: { i1: [] } }); return [c.u.off.k, c.u.Def]; }; return eq(D.relics.filter(r => r.gear.shield || r.gear.pair).map(r => f(r.name)), [['shield', 9], ['weapon', 8]]); };
  T['Changing Form with something else in hand keeps the sums right'] = async () => {
    const alt = (form, Def) => ({ form, Def, HP: 16, armor: 0, guard: 3, edge: 4, vigmax: 4, atags: ['Bladed'] }), c = sheet({ Def: 9, off: { k: 'shield' }, form: 'First Cut', abil: [], alts: [alt('First Cut', 9), alt('Law of Shape', 9)] }); await c.swap('none'); const a = c.u.Def; await X.changeForm(c.u, 'Law of Shape'); const b = [c.u.Def, c.u.off.k]; await c.swap('own'); return eq([a, b, c.u.Def], [8, [8, 'empty'], 9]);
  };
  return T;
}
require('./bench.js')(tests, process.argv[2] || '/tmp/site', process.argv[3]);
