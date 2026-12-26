// The Hide action, and Concealed counting from Short.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/hide.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  const net = (a, t) => X.boons(a, t, 'strike', { preview: true }).net;
  const smoke = (c, z) => { c.Z[z].feats = [{ type: 'conceal', name: 'Smoke' }]; };
  const hideWhy = c => X.action('Hide').avail(c.u, c.f);
  const far = o => { const c = mk(Object.assign({ at: 1 }, o)); smoke(c, 0); return c; };
  T['Hide: only in a zone with Concealment'] = async () => { const c = mk({ at: 1 }), listed = X.action('Hide').show(c.u); const no = await c.run('Hide'); smoke(c, c.f.pos); const other = [X.action('Hide').show(c.u), await c.run('Hide')]; smoke(c, 0); return eq([listed, no !== '', other[0], other[1] !== '', await c.run('Hide'), c.S(c.u, 'Concealed'), c.G.turn.acts], [false, true, true, true, '', true, 1]); };
  T['Hide: an action, and not twice'] = async () => { const c = far(); c.G.turn.acts = 0; const none = hideWhy(c); c.G.turn.acts = 2; await c.run('Hide'); const on = hideWhy(c); c.u.st = {}; return eq([none !== '', on, hideWhy(c) !== ''], [true, 'already Concealed', true]); };
  T['Hide: a foe at Close does not stop it'] = async () => { const c = mk({}); smoke(c, 0); return eq([await c.run('Hide'), net(c.f, c.u)], ['', 0]); };
  T['Concealed: a curse from Short, Medium and further, none at Close'] = async () => { const f = at => { const c = mk({ at }); const n = net(c.f, c.u); c.u.st.Concealed = { left: 99 }; return net(c.f, c.u) - n; }; return eq([f(0), f(1), f(2), f(3)], [0, -1, -1, -1]); };
  T['Standing in Concealment does nothing without Hiding'] = async () => { const f = at => { const c = mk({ at }); const n = net(c.f, c.u); smoke(c, 0); const s = net(c.f, c.u) - n; c.u.st.Concealed = { left: 99 }; return [s, net(c.f, c.u) - n]; }; return eq([f(1), f(2), f(3)], [[0, -1], [0, -1], [0, -1]]); };
  T['Concealed lasts when you leave, and ends when you attack'] = async () => { const c = far({ reach: 1 }); await c.run('Hide'); X.setCell(c.u, c.f.pos); X.endTurn(c.u); X.startTurn(c.u); c.G.turn = X.newTurnCtx(c.u, 2); const still = c.S(c.u, 'Concealed'); await c.run('Press'); return eq([still, c.S(c.u, 'Concealed')], [true, false]); };
  T['Only Shadows counts for Hide'] = async () => { const c = far({ abil: ['Only Shadows'] }), d = X.defense(c.u, c.f); await c.run('Hide'); return X.defense(c.u, c.f) - d === 1; };
  T['Lizard clan, Tier III: a curse at Close too, and only one from Short'] = async () => { const f = at => { const c = mk({ at, form: 'Clan Initiate', clan: 'Lizard', T: 3 }); c.u.st = {}; const n = net(c.f, c.u); c.u.st.Concealed = { left: 99 }; return net(c.f, c.u) - n; }; return eq([f(0), f(1)], [-1, -1]); };
  T['A shade rider can Hide anywhere, and only them'] = async () => { const f = async kind => { const c = mk({ at: 1, form: 'Endless Road', abil: ['Any Road Will Do'] }); c.u.mount = { up: true, HP: 5, maxHP: 5, kind }; const n = net(c.f, c.u), s = X.action('Hide').show(c.u); return [s, await c.run('Hide'), net(c.f, c.u) - n]; }; const a = await f('shade'), b = await f('beast'); return eq([a, b[0], b[1] !== '', b[2]], [[true, '', -1], false, true, 0]); };
  T['Clear the Air: foes there stop being Concealed'] = async () => { const c = mk({ lo: ['Clear the Air'], at: 1, F: 9 }); smoke(c, c.f.pos); c.f.st.Concealed = { left: 99 }; const r = await c.run('Clear the Air', { dest: c.f.pos }); return eq([r, c.S(c.f, 'Concealed'), c.Z[c.f.pos].feats.length], ['', false, 0]); };
  T['Faceless Helm and Lamp in the Dark see a Concealed foe at Short, not at Medium'] = async () => { const f = (ab, at) => { const c = mk({ abil: ab, at, reach: 2, ally: 1 }), n = [net(c.u, c.f), net(c.b, c.f)]; c.f.st.Concealed = { left: 99 }; return [net(c.u, c.f) - n[0], net(c.b, c.f) - n[1]]; }; return eq([f([], 1), f(['Faceless Helm'], 1), f(['Faceless Helm'], 2), f(['Lamp in the Dark'], 1), f(['Lamp in the Dark'], 2)], [[-1, -1], [0, -1], [-1, -1], [0, 0], [-1, -1]]); };
  T['Shifting Plates: starts Concealed, and is read from the new text'] = async () => { const f = Object.values(K.foes).find(x => /Shifting Plates/.test(JSON.stringify(x))); return !!f && /"hide":1/.test(JSON.stringify(f)); };
  const foeAt = (o, z) => { const c = mk(Object.assign({ turn: 'foe', at: 2 }, o)); if (z !== false) smoke(c, c.f.pos); return c; };
  T["Whoever runs the foes can Hide one"] = async () => { const f = z => { const c = foeAt({}, z); c.G.turn = X.newTurnCtx(c.f, 2); const l = X.gmChoices(c.f, c.G.turn, null, () => false).opts; return l.some(o => o.id === 'Hide'); }; return eq([f(), f(false)], [true, false]); };
  T['The computer hides a foe it leaves standing in smoke'] = async () => { const f = async (reach, z) => { const c = foeAt({ reach, foe: 'canallan' }, z); c.f.st.Immobile = { left: 9 }; await X.foeTurn(c.f); return c.has('hides (Smoke)'); }; return eq([await f(2), await f(0), await f(2, false)], [true, false, false]); };
  T["The computer hides a hero with nothing better to do"] = async () => { const f = async reach => { const c = far({ at: 3 }); c.f.reach = reach; c.u.st.Immobile = { left: 9 }; await X.aiHeroTurn(c.u); return c.has('hides (Smoke)'); }; return eq([await f(3), await f(0)], [true, false]); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
