// What you hold (equipment.md#what-you-hold): the other hand's shield, second weapon or held relic, swapping it in a
// fight, items for free with a hand empty, losing the weapon, and characters saved while Shield and Paired were tags.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/hands.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, B = K.bag, D = B.D, R = 'ksbd-play-roster-v1';
  const eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  // a saved character as the app takes it in, dressed in a pack
  const sheet = (o, pack) => {
    localStorage[R] = JSON.stringify({ old: Object.assign({ name: 'Old', path: 'Breath', disc: 'Test', perks: 1, pathGuard: 1, silk: 1, races: 1, keyless: 1, tier: 2, Def: 8, HP: 16, guard: 3, edge: 4, hit: 1, F: 3, feintCost: 2, gear: 'Sword (Medium; Chopping), no armour.', form: '', sig: 'x', abil: [], loadout: [], atags: ['Bladed'], kinds: ['Bladed'], hands: 2, off: { k: 'empty' } }, o) });
    K.ui.setup.packs = pack ? { 'c:old': pack } : {}; K.setup({ party: { 'c:old': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); B.regear(); K.newGame();
    const g = K.state(); g.token = {}; const u = g.units.find(x => x.key === 'c:old'), f = g.units.find(x => x.side === 'foe'); g.turn = X.newTurnCtx(u, 2); K.ui.packs = null;
    return { u, f, g, h: K.heroes['c:old'], swap: async id => { g.turn.moved = false; const w = X.action('Swap hands').avail(u) || (X.action('Swap hands').show(u) ? '' : 'hidden'); if (!w) await X.action('Swap hands').run(u, f, { hold: id }); return w; } };
  };
  const now = u => [u.Def, u.edge, u.hit, u.feintCost, (u.atags || []).join('+'), !!u.hooked, u.pierce || 0, u.off.k];
  const HOOK = { k: 'weapon', name: 'Hook sword', size: 'Light', tags: ['Paired', 'Hooked', 'Balanced', 'Piercing', 'Thrown'], kinds: ['Bladed'] };
  const it = (id, k, of) => ({ id, k, of, n: '' });
  const LAMP = D.relics.find(r => r.gear.slot === 'held' && r.powers.some(p => p.tier === 1 && p.type === 'Passive')) || D.relics.find(r => r.gear.slot === 'held');

  T['Every relic has a slot: eight held, the mirror and the cartwheel shields'] = () => eq([D.relics.filter(r => r.gear.slot === 'held').length, D.relics.filter(r => r.gear.slot === 'shield').map(r => r.name).length, D.relics.filter(r => r.gear.shield || r.gear.pair).length], [8, 2, 7]);
  T['A shield: +1 Defense, and the free move puts it away and takes it up'] = async () => {
    const c = sheet({ Def: 9, off: { k: 'shield', name: 'Buckler' } }), a = now(c.u), w = [await c.swap('none')], b = now(c.u); const m = c.g.turn.moved; w.push(await c.swap('own')); const d = now(c.u); c.g.turn.moved = true; const no = X.action('Swap hands').avail(c.u);
    return eq([a, w, b, m, d, no], [[9, 4, 1, 2, 'Bladed', false, 0, 'shield'], ['', ''], [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], true, [9, 4, 1, 2, 'Bladed', false, 0, 'shield'], 'uses your free move, already spent']);
  };
  T['A Paired second weapon: its tags on every attack, and only while it is there'] = async () => {
    const c = sheet({ off: HOOK, feintCost: 1, pierce: 1, atags: ['Bladed', 'Thrown'] }), a = now(c.u); await c.swap('none'); const b = now(c.u); await c.swap('own');
    return eq([a, b, now(c.u)], [[8, 4, 1, 1, 'Bladed+Thrown', true, 1, 'weapon'], [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], [8, 4, 1, 1, 'Bladed+Thrown', true, 1, 'weapon']]);
  };
  const PLAIN = { k: 'weapon', name: 'Mace', size: 'Heavy', tags: ['Smashing', 'Piercing'], kinds: [] }, lead = async c => { const a = X.action('Change main weapon'), w = a.show(c.u) ? a.avail(c.u) : 'hidden'; if (!w) await a.run(c.u); return w; };
  T['A second weapon that is not Paired adds nothing'] = () => { const c = sheet({ off: PLAIN }); return eq([now(c.u), !!c.u.smashing], [[8, 4, 1, 2, 'Bladed', false, 0, 'weapon'], false]); };
  T['Change main weapon: free, its size and tags, and back again'] = async () => {
    const c = sheet({ off: PLAIN }), a = now(c.u), w = [await lead(c)], b = now(c.u), s = c.u.smashing, spent = [c.g.turn.acts, c.g.turn.moved]; w.push(await lead(c));
    return eq([w, b, s, spent, JSON.stringify(now(c.u)) === JSON.stringify(a), !!c.u.smashing], [['', ''], [8, 5, 0, 2, 'Smashing', false, 1, 'weapon'], true, [2, false], true, false]);
  };
  T['Leading with the second one: the first adds its tags only if it is Paired'] = async () => {
    const f = async gear => { const c = sheet({ gear, off: PLAIN, pierce: 0, hooked: true }); await lead(c); return [c.u.atags.join('+'), !!c.u.hooked]; };
    return eq([await f('Hook sword (Medium; Hooked), no armour.'), await f('Hook sword (Medium; Hooked, Paired), no armour.')], [['Smashing', false], ['Smashing+Bladed', true]]);
  };
  T['Only at the start of your turn, and only with two weapons'] = async () => {
    const c = sheet({ off: PLAIN }); c.g.turn.moved = true; const a = await lead(c); c.g.turn.moved = false; c.g.turn.acts = 1; const b = await lead(c), d = sheet({ off: { k: 'shield' } });
    return eq([a, b, await lead(d)], ['only at the start of your turn', 'only at the start of your turn', 'hidden']);
  };
  T['Leading with the second one: Disarmed, a new Form and a swap keep the sums right'] = async () => {
    const c = sheet({ off: PLAIN }), a = now(c.u); await lead(c); const b = now(c.u); X.setStatus(c.u, 'Disarmed', 9, c.f); const d = now(c.u), no = [await lead(c), await c.swap('none')]; X.clearStatus(c.u, 'Disarmed'); const e = now(c.u); await c.swap('none'); const z = now(c.u); await c.swap('own');
    return eq([JSON.stringify(d) === JSON.stringify(a), no, JSON.stringify(e) === JSON.stringify(b), z, JSON.stringify(now(c.u)) === JSON.stringify(a)], [true, ['get your weapon back first', 'get your weapon back first'], true, [8, 4, 1, 2, 'Bladed', false, 0, 'empty'], true]);
  };
  const RW = n => D.relics.find(r => r.name === n), JIAN = RW('A plain jian with a long name'), gift = r => r.powers.filter(p => p.tier === 1 && !p.needs.length)[0].name, nid = n => X.afx(n + ' (relic)') ? n + ' (relic)' : n;
  T['A relic weapon in the other hand: attuned, its powers work, +1 damage only as the main one'] = async () => {
    const g = gift(JIAN), c = sheet({}, { items: [it('i1', 'relic', JIAN.name)], on: ['i1'], off: 'i1', woke: { i1: [g] } }), h = [c.h.gear, c.h.abil.some(a => a.replace(' (relic)', '') === g), c.u.off.pw.length], a = now(c.u), out = [h, a, await lead(c), now(c.u)];
    const asleep = () => (c.u.sleepy || []).some(n => n.replace(' (relic)', '') === g), z = [asleep()]; await c.swap('none'); z.push(asleep()); await c.swap('i1'); z.push(asleep());
    return eq(out.concat([z]), [['Sword (Medium; Chopping), no armour.', true, 2], [8, 4, 1, 2, 'Bladed', false, 0, 'weapon'], '', [8, 5, 1, 1, 'Bladed', false, 0, 'weapon'], [false, true, false]]);
  };
  T['A relic weapon as the main one: +1 damage and its powers, and both go when Disarmed'] = () => {
    const c = sheet({}, { items: [it('i1', 'relic', JIAN.name)], on: ['i1'], woke: { i1: [gift(JIAN)] } }), a = now(c.u); X.setStatus(c.u, 'Disarmed', 9, c.f); const off = X.armGone(c.u, c.h.mainPw[0]), b = now(c.u); X.clearStatus(c.u, 'Disarmed'); return eq([a, off, b, X.armGone(c.u, c.h.mainPw[0])], [[8, 5, 1, 1, 'Bladed', false, 0, 'empty'], true, [8, 3, 2, 2, 'Unarmed', false, 0, 'empty'], false]);
  };
  T['The bag: a relic weapon goes in either hand, and comes out of it'] = () => {
    const k = 'c:old', c = sheet({}, { items: [it('i1', 'relic', JIAN.name), it('i2', 'weapon', 'Greatsword'), it('i3', 'relic', 'A puresilver pistol')], woke: {} }), st = () => { const h = K.heroes[k], p = B.packOf(k); return [h.gear.split(' (')[0], h.edge, h.off.k, p.on.join(), p.off]; }, out = []; K.ui.screen = 'setup';
    for (const m of [['hand', 'i1'], ['on', 'i1'], ['off', 'i1'], ['hand', 'i3'], ['hand', 'i1'], ['hand', 'none'], ['on', 'i2'], ['hand', 'i1']]) out.push(B.op({ op: m[0], k, id: m[1] }) || st());
    return eq(out, [['Sword', 4, 'weapon', 'i1', 'i1'], [JIAN.name, 5, 'empty', 'i1', 'none'], ['Sword', 4, 'empty', '', 'none'], 'Two weapons have to be both melee, or both ranged.', ['Sword', 4, 'weapon', 'i1', 'i1'], ['Sword', 4, 'empty', '', 'none'], ['Greatsword', 6, 'full', 'i2', 'none'], 'Both hands are on their main weapon.']);
  };
  T['Two guns: the second one shoots as far as its own size, and still not at Close'] = async () => {
    const c = sheet({ gear: 'Pistol (Light, ranged; Gun), no armour.', atags: ['Gun'], kinds: [], reach: 2, hit: 2, edge: 4, off: { k: 'weapon', name: 'Rifle', size: 'Medium', tags: ['Gun'], kinds: [] } }), a = [X.reachOf(c.u), X.shotOnly(c.u), c.u.edge]; await lead(c); return eq([a, X.reachOf(c.u), X.shotOnly(c.u), c.u.edge], [[2, true, 4], 3, true, 5]);
  };
  T['Saved on the day every second weapon counted: its tags come out again'] = () => { const o = { hands: 1, off: Object.assign({}, HOOK, { tags: ['Hooked', 'Balanced', 'Piercing', 'Thrown'] }), feintCost: 1, pierce: 1, atags: ['Bladed', 'Thrown'] }; return eq(now(sheet(o).u), [8, 4, 1, 2, 'Bladed', false, 0, 'weapon']); };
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
    const f = (gear, o) => { const c = sheet(Object.assign({ gear, hands: 0, off: undefined, kinds: undefined }, o)); return [c.h.gear, c.u.Def, c.u.edge, c.u.off.k + (c.h.off.tags || []).join()]; };
    return eq([f('Spear (Medium; Shield, Piercing), no armour.'), f('Claws (Light; Worn, Paired), no armour.'), f('Maul (Heavy; Two-handed), no armour.'), f('Sword (Medium), no armour.', { relic: LAMP.name, relicAt: 'worn' })],
      [['Spear (Medium; Piercing), no armour.', 8, 5, 'shield'], ['Claws (Light; Worn), no armour.', 8, 4, 'weaponPaired'], ['Maul (Heavy; Two-handed), no armour.', 8, 4, 'full'], ['Sword (Medium), no armour.', 8, 4, 'relic']]);
  };
  T['Relic weapons that fill both hands'] = () => { const f = n => { const c = sheet({}, { items: [it('i1', 'relic', n)], on: ['i1'], woke: { i1: [] } }); return [c.u.off.k, c.u.Def]; }; return eq(D.relics.filter(r => r.gear.shield || r.gear.pair).map(r => f(r.name)), [['shield', 9], ['weapon', 8], ['weapon', 8], ['weapon', 8], ['weapon', 8], ['weapon', 8], ['weapon', 8]]); };
  T['Changing Form with something else in hand keeps the sums right'] = async () => {
    const alt = (form, Def) => ({ form, Def, HP: 16, armor: 0, guard: 3, edge: 4, vigmax: 4, atags: ['Bladed'] }), c = sheet({ Def: 9, off: { k: 'shield' }, form: 'First Cut', abil: [], alts: [alt('First Cut', 9), alt('Law of Shape', 9)] }); await c.swap('none'); const a = c.u.Def; await X.changeForm(c.u, 'Law of Shape'); const b = [c.u.Def, c.u.off.k]; await c.swap('own'); return eq([a, b, c.u.Def], [8, [8, 'empty'], 9]);
  };
  return T;
}
require('./bench.js')(tests, process.argv[2] || '/tmp/site', process.argv[3]);
