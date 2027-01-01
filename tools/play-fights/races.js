// Origins (origins.md): the builder's species and make-your-own, every benefit in a fight, and characters saved before
// December 2026, when a Kind Person had more HP and Armor.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/races.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const page = async (url, w, h) => { const p = await (await b.newContext({ viewport: { width: w || 1300, height: h || 850 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); }); await p.goto(U + url); return p; };
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  // ---- the builder
  const c = await page('/app/creator/'); await c.waitForFunction(() => window.KSBDCreator);
  const O = await c.evaluate(() => KSBDCreator.D.origins), sv = O.filter(o => o.species)[0];
  A.equal(sv.name, 'Servant'); A.equal(sv.species.length, 7); A.equal(sv.bodies.length, 7);
  sv.bodies.forEach(x => A.equal(sv.species.filter(s => s.body === x.name).length, 1, x.name));
  O.forEach(o => { A.ok(!o.outside && !o.death && !o.senses, o.name); A.deepEqual(o.extras.map(e => e.name), { Angel: ['No Art', 'No Keys', 'As a foe template'] }[o.name] || ['As a foe template']); });
  const card = (act, v) => c.locator('[data-act="' + act + '"][data-v="' + v + '"]');
  const snap = () => c.evaluate(() => { const s = KSBDCreator.snapshot(); return { race: s.race, species: s.species, title: s.title, races: s.races, HP: s.HP, armor: s.armor }; });
  await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[0]); K.S.name = 'T'; K.S.tab = 'origin'; K.render(); });
  const plain = await snap(); A.deepEqual(plain.race, ['Try Again']); A.equal(plain.species, '');
  await card('origin', 'Servant').click(); A.equal(await c.locator('[data-act="people"]').count(), 8);
  for (const s of sv.species) { await card('people', s.name).click(); const n = await snap(); A.deepEqual(n, { race: [s.body], species: s.name, title: s.name, races: 1, HP: plain.HP, armor: plain.armor }, s.name); }
  await card('people', 'Xixo Vong').scrollIntoViewIfNeeded(); await shot(c, 'species');
  await card('people', 'own').click(); A.ok((await c.evaluate(() => KSBDCreator.checks().map(w => w[1]))).includes('Name your species.'));
  await c.fill('[data-k="sp-name"]', 'Lamplighter'); await c.fill('[data-k="sp-job"]', 'Keeping the lamps lit');
  await card('sp-body', 'Pounce').click(); A.equal(await c.locator('[data-act="sp-sense"]').count(), 0);
  A.deepEqual(await snap(), { race: ['Pounce'], species: 'Lamplighter', title: 'Lamplighter', races: 1, HP: plain.HP, armor: plain.armor });
  A.ok(!(await c.evaluate(() => KSBDCreator.checks().map(w => w[1]))).includes('Name your species.'));
  await card('sp-body', 'Pounce').scrollIntoViewIfNeeded(); await shot(c, 'own');
  await c.reload(); await c.waitForFunction(() => window.KSBDCreator); A.equal((await snap()).species, 'Lamplighter', 'it isn\'t kept');
  await c.evaluate(() => { KSBDCreator.S.tab = 'sheet'; KSBDCreator.render(); });
  const sheet = await c.evaluate(() => document.querySelector('.page').parentNode.textContent); ['Servant (Lamplighter)', 'Keeping the lamps lit', 'Pounce'].forEach(t => A.ok(sheet.includes(t), t));
  // builds saved before: the peoples keep their names, a broken one gets a species, and an angel keeps the free root
  const old = await c.evaluate(() => ['Goblin', 'Kind Person', 'Rootless', 'Gone', ''].map(n => { const K = KSBDCreator; K.template(K.templates[5]); const s = JSON.parse(JSON.stringify(K.S)); s.people = n; delete s.species; K.use(K.fromSaved(s)); K.normalize(); return [K.S.people, K.S.species.body]; }));
  A.deepEqual(old, [['Goblin', 'Blood in the Air'], ['Kind Person', 'Blood in the Air'], ['Rootless', 'Blood in the Air'], ['Goblin', 'Blood in the Air'], ['Goblin', 'Blood in the Air']]);
  A.deepEqual(await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[3]); const s = JSON.parse(JSON.stringify(K.S)); s.order = 'Thorn'; K.use(K.fromSaved(s)); K.normalize(); K.S.name = 'A'; return [K.snapshot().race, 'order' in K.S, K.xpLeft() >= 0]; }), [['Cracked Shell'], false, true]); // saved with an Order, gone January 2027
  // a home-made species saved with a Sense (gone January 2027) keeps its Body and loads without the Sense
  A.deepEqual(await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[5]); const s = JSON.parse(JSON.stringify(K.S)); s.people = 'own'; s.species = { name: 'Old', job: 'x', body: 'Pounce', sense: 'Gate Keeper' }; K.use(K.fromSaved(s)); K.normalize(); K.S.name = 'B'; return [K.S.species, K.snapshot().race]; }), [{ name: 'Old', job: 'x', body: 'Pounce' }, ['Pounce']]);
  const texts = {}; O.forEach(o => [o.fight].concat(o.bodies || []).filter(Boolean).forEach(x => { texts[x.name] = x.text; }));
  if (SHOTS) { const m = await page('/app/creator/', 390, 844); await m.waitForFunction(() => window.KSBDCreator); await m.evaluate(() => { const K = KSBDCreator; K.template(K.templates[5]); K.S.name = 'T'; K.S.people = 'own'; K.render(); }); await m.locator('[data-act="people"][data-v="own"]').scrollIntoViewIfNeeded(); await shot(m, 'own-phone'); }
  console.log('ok: seven species, make your own, and builds saved before');

  // ---- the fights
  const p = await page('/app/'); await p.waitForFunction(() => window.KSBDPlay);
  A.deepEqual(await p.evaluate(() => KSBDPlay._t.RACES), texts, 'play.js words them differently from origins.md');
  A.deepEqual(await p.evaluate(() => { const o = {}; ['cutter', 'monk', 'boss', 'angel', 'white', 'hunter'].forEach(k => { o[k] = KSBDPlay._t.raceOf(KSBDPlay.heroes[k])[0]; }); return o; }),
    { cutter: 'Try Again', monk: 'Try Again', boss: 'Black Flame', angel: 'Cracked Shell', white: 'Try Again', hunter: 'Blood in the Air' });
  // one hero at Tier III with only the benefit being tried, foes at Close with 500 HP
  const fight = (race, f, arg) => Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('stuck: ' + race + ' ' + f)), 15000).unref()), p.evaluate(async ([race, src, arg]) => {
    const T = KSBDPlay._t, key = Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].base === 'cutter' && KSBDPlay.heroes[k].T === 3)[0], h = KSBDPlay.heroes[key];
    h.attrs = { Might: 2, Grace: 2, Wits: 2, Presence: 2, Guile: 2, Resolve: 2 }; h.halo = 0; h.race = race ? [race] : [''];
    KSBDPlay.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: false, speed: 0, seen: {}, scars: {} });
    for (;;) { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); if (w && w.kind === 'act' && !g.busy) break; await new Promise(r => setTimeout(r, 20)); }
    const g = KSBDPlay.state(), u = g.turn.u, foes = g.units.filter(x => x.side === 'foe'); g.fast = true;
    foes.forEach(x => { x.pos = u.pos; x.maxHP = x.HP = 500; if (x.kind === 'mob') x.bodies = x.startBodies = 90; x.def = Object.assign({}, x.def, { immune: [], fx: null }); x.armor = 5; });
    u.maxHP = u.HP = 40; u.vig = 0; u.armor = 0; u.once.scar = true;
    const n = g.log.length, said = () => g.log.slice(n).map(e => e.html.replace(/<[^>]+>/g, '')).join('\n');
    return await (0, eval)('(' + src + ')')({ g, u, T, foes, f: foes.filter(x => x.kind !== 'mob')[0] || foes[0], mob: foes.filter(x => x.kind === 'mob')[0], said, arg, quiet: { noReact: true, noClash: true } });
  }, [race, f.toString(), arg])]);
  const both = async (race, f, want, plainly) => { const w = await fight(race, f), o = await fight('', f); A.deepEqual(w, want, race + ': ' + JSON.stringify(w)); A.deepEqual(o, plainly, 'without ' + race + ': ' + JSON.stringify(o)); };

  await both('Try Again', async ({ u, f, T, quiet }) => { const o = []; f.Def = 90; u.F = 9; await T.strike(u, f, 4, quiet); o.push(u.F); u.F = 9; await T.strike(u, f, 9, quiet); o.push(u.F); u.F = 9; o.push(T.wagerChoices(u, f, 3, 9, {})[0].text.split('; ')[1]); return o; },
    [9, 4, 'a miss loses half your Flame'], [8, 0, 'a miss loses all your Flame']);
  // a Strike that only counts as Declared (Then the Hammer) loses 1 Flame on a miss at most, so Try Again still loses none
  await both('Try Again', async ({ u, f, T, quiet }) => { f.Def = 90; u.F = 9; u.gdecl = { why: 'Then the Hammer' }; await T.strike(u, f, 4, quiet); return u.F; }, 9, 8);
  await both('Black Flame', async ({ u, f, T, quiet }) => { const o = []; u.Def = -40; f.F = 9; await T.strike(f, u, 2, quiet); o.push(500 - f.HP); u.Def = 90; f.F = 9; await T.strike(f, u, 2, quiet); o.push(500 - f.HP); u.Def = -40; f.pos = (u.pos + 1) % 5; f.F = 9; f.reach = 4; await T.strike(f, u, 2, quiet); o.push(500 - f.HP); return o; }, [2, 2, 2], [0, 0, 0]);
  await both('Cracked Shell', ({ u, foes, T, f }) => { const o = [], hurt = () => foes.map(x => x.kind === 'mob' ? x.bodies < 90 : 500 - x.HP); foes[foes.length - 1].pos = u.pos ? 0 : 1; T.damage(u, 25, f); o.push(hurt().slice(0, -1).every(x => x === true || x === 6), hurt().pop() || 0); const was = JSON.stringify(hurt()); T.damage(u, 2, f); o.push(JSON.stringify(hurt()) === was); u.HP = 40; T.damage(u, 25, f); o.push(JSON.stringify(hurt()) !== was); return o; },
    [true, 0, true, true], [false, 0, true, false]);
  const flesh = ({ u, f, T }) => (u.has['Still Mind'] = false) || ['Poisoned', 'Blinded', 'Bleeding', 'Weakened', 'Dazed', 'Stunned'].filter(s => { T.setStatus(u, s, 1, f); return u.st[s]; });
  A.deepEqual(await fight('Crystal Heart', flesh), ['Weakened', 'Dazed', 'Stunned']); A.equal((await fight('Black Flame', flesh)).length, 6);
  A.deepEqual(await fight('Many in One', flesh), ['Poisoned', 'Blinded', 'Bleeding', 'Weakened']); A.equal((await fight('', flesh)).length, 6);
  const why = ({ u, f, T }) => { const o = []; for (const k of ['strike', 'gambit', 'press']) o.push(T.boons(u, f, k, { preview: true }).why.length); f.HP--; for (const k of ['strike', 'gambit', 'press']) o.push(T.boons(u, f, k, { preview: true }).why.length); u.movedTurn = true; for (const k of ['strike', 'gambit', 'press']) o.push(T.boons(u, f, k, { preview: true }).why.length); const n = o[0]; return o.map(x => x - n); };
  await both('Blood in the Air', why, [0, 0, 0, 1, 1, 0, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  A.deepEqual(await fight('Pounce', why), [0, 0, 0, 0, 0, 0, 1, 1, 0]);
  await both('Too Big to Break', async ({ u, f, T }) => { const o = []; T.damage(u, 39, f); o.push(u.HP); u.HP = 40; T.damage(u, 7, f); o.push(u.HP); const at = u.pos; await T.gPush(u, f, 1); o.push(u.pos === at); u.pos = at; f.pos = at ? 0 : 1; T.pullToward(u, f); o.push(u.pos === at); return o; }, [20, 33, true, true], [1, 33, false, false]);
  await both('Long Limbs', ({ u, T }) => { const o = [T.reachOf(u, 'strike'), T.reachOf(u, 'press')]; u.armLost = true; o.push(T.reachOf(u)); u.armLost = false; u.st.Blinded = { left: 1 }; o.push(T.reachOf(u)); return o; }, [1, 1, 1, 0], [0, 0, 0, 0]);
  await both('Shed Mass', ({ u, f, T }) => { const d = T.defense(u, f); u.HP = 20; return T.defense(u, f) - d; }, 2, 0);
  const crit = async ({ u, f, T, quiet }) => { const o = []; f.edge = 0; f.pierce = 0; for (const legend of [false, true]) { u.HP = 40; u.Def = -40; f.F = 9; window.KSBD_DIE = 3; await T.strike(f, u, 3, { ...quiet, legend }); window.KSBD_DIE = 0; o.push(40 - u.HP); } return o[1] - o[0]; };
  const rolls = async n => { let top = -9; for (let i = 0; i < 6; i++) top = Math.max(top, await fight(n, crit)); return top; };
  A.equal(await rolls('Crystal Heart'), 0); A.ok(await rolls('') > 0);
  await both('Many in One', ({ u, T }) => { const o = []; for (let i = 0; i < 2; i++) { T.useInt(u); o.push(u.intReady); } T.startTurn(u); o.push(u.intReady); u.roundFlags = {}; T.spendInt(u); o.push(u.intReady); return o; }, [true, false, true, true], [false, false, true, false]);
  const seen = await fight('Many in One', ({ T }) => { T.render(); const d = document.querySelector('.kp-pass'); d.open = true; return [d.textContent, document.querySelector('.kp-r-turn').textContent]; }); A.match(seen[0], /Many in One/); A.match(seen[1], /Interrupt ×2/);
  await p.waitForTimeout(400); await shot(p, 'fight');
  console.log('ok: every benefit works in a fight');

  // ---- characters saved before
  await p.evaluate(() => {
    const mk = (o, people) => Object.assign({ name: 'Old', tier: 3, path: 'Iron', disc: 'Wall of Throne', origin: 'Servant', Def: 7, HP: 38, armor: 3, guard: 3, edge: 2, hit: 1, F: 0, halo: 1, vigmax: 9, abil: [], loadout: [], gear: 'Spear (Medium)', pathArmor: 1, leveled: 1, perks: 1, alts: [{ form: 'X', Def: 9, HP: 38, armor: 4, guard: 3, edge: 2, vigmax: 9 }], build: { people } }, o);
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ a: mk({ id: 'a' }, 'Kind Person'), b: mk({ id: 'b' }, 'Rootless'), c: mk({ id: 'c', races: 1, race: ['Too Big to Break', 'Gate Keeper'], species: 'Own' }, 'Kind Person'), d: mk({ id: 'd', origin: 'Angel' }), e: mk({ id: 'e' }) }));
  });
  await p.reload(); await p.waitForFunction(() => window.KSBDPlay);
  const read = () => p.evaluate(() => { const o = {}; Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].custom).forEach(k => { const h = KSBDPlay.heroes[k]; o[k.slice(-1)] = [h.HP, h.armor, h.vigmax, h.alts[0].HP, h.alts[0].armor, KSBDPlay._t.raceOf(h)[0] || '']; }); return o; });
  const want = { a: [32, 2, 8, 32, 3, 'Too Big to Break'], b: [38, 3, 9, 38, 4, 'Long Limbs'], c: [38, 3, 9, 38, 4, 'Too Big to Break'], d: [38, 3, 9, 38, 4, 'Cracked Shell'], e: [38, 3, 9, 38, 4, ''] };
  A.deepEqual(await read(), want); await p.evaluate(() => { KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); KSBDPlay._t.render(); }); A.deepEqual(await read(), want);
  console.log('ok: a Kind Person saved before loses the old HP and Armor once, and everyone has their benefits');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
