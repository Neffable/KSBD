// Origins (origins.md): the builder's species and make-your-own, no bonus from any of them in a fight (gone January 2027),
// and characters saved with the old rules, or before December 2026, when a Kind Person had more HP and Armor.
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
  A.equal(sv.name, 'Servant'); A.equal(sv.species.length, 7);
  O.forEach(o => { ['fight', 'outside', 'death', 'orders', 'bodies', 'senses'].forEach(k => A.ok(!(k in o), o.name + ' ' + k)); A.deepEqual(o.extras.map(e => e.name), (o.name === 'Angel' ? ['No Art', 'No Keys'] : []).concat('As a foe template')); });
  const card = (act, v) => c.locator('[data-act="' + act + '"][data-v="' + v + '"]');
  const snap = () => c.evaluate(() => { const s = KSBDCreator.snapshot(); delete s.build; delete s.saved; return s; });
  await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[0]); K.S.name = 'T'; K.S.tab = 'origin'; K.render(); });
  const plain = await snap(), as = (origin, species) => Object.assign({}, plain, { origin, species, title: species || origin });
  for (const o of ['Human', 'Devil']) { await card('origin', o).click(); A.deepEqual(await snap(), as(o, '')); }
  await shot(c, 'devil');
  await card('origin', 'Servant').click(); A.equal(await c.locator('[data-act="people"]').count(), 8);
  for (const s of sv.species) { await card('people', s.name).click(); A.deepEqual(await snap(), as('Servant', s.name)); }
  await card('people', 'Xixo Vong').scrollIntoViewIfNeeded(); await shot(c, 'species');
  await card('people', 'own').click(); A.ok((await c.evaluate(() => KSBDCreator.checks().map(w => w[1]))).includes('Name your species.'));
  await c.fill('[data-k="sp-name"]', 'Lamplighter'); await c.fill('[data-k="sp-job"]', 'Keeping the lamps lit');
  A.equal(await c.locator('[data-act="sp-body"], [data-act="sp-sense"]').count(), 0);
  A.deepEqual(await snap(), as('Servant', 'Lamplighter'));
  A.ok(!(await c.evaluate(() => KSBDCreator.checks().map(w => w[1]))).includes('Name your species.')); await shot(c, 'own');
  await c.reload(); await c.waitForFunction(() => window.KSBDCreator); A.equal((await snap()).species, 'Lamplighter', 'it isn\'t kept');
  await c.evaluate(() => { KSBDCreator.S.tab = 'sheet'; KSBDCreator.render(); });
  const sheet = await c.evaluate(() => document.querySelector('.page').parentNode.textContent); ['Servant (Lamplighter)', 'Keeping the lamps lit'].forEach(t => A.ok(sheet.includes(t), t)); A.ok(!/Outside fights|undefined/.test(sheet));
  // builds saved before: the peoples keep their names, a broken one gets a species, and what's gone from the rules is left out
  const old = await c.evaluate(() => ['Goblin', 'Kind Person', 'Rootless', 'Gone', ''].map(n => { const K = KSBDCreator; K.template(K.templates[5]); const s = JSON.parse(JSON.stringify(K.S)); s.people = n; delete s.species; K.use(K.fromSaved(s)); K.normalize(); return K.S.people; }));
  A.deepEqual(old, ['Goblin', 'Kind Person', 'Rootless', 'Goblin', 'Goblin']);
  A.deepEqual(await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[3]); const s = JSON.parse(JSON.stringify(K.S)); s.order = 'Thorn'; K.use(K.fromSaved(s)); K.normalize(); return ['order' in K.S, K.xpLeft() >= 0]; }), [false, true]);
  A.deepEqual(await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[5]); const s = JSON.parse(JSON.stringify(K.S)); s.people = 'own'; s.species = { name: 'Old', job: 'x', body: 'Pounce', sense: 'Gate Keeper' }; K.use(K.fromSaved(s)); K.normalize(); return K.S.species; }), { name: 'Old', job: 'x' });
  console.log('ok: seven species, make your own, and builds saved before');

  // ---- the fights: one hero at Tier III saved with an old benefit, foes at Close with 500 HP
  const p = await page('/app/'); await p.waitForFunction(() => window.KSBDPlay);
  const fight = (origin, race) => Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('stuck: ' + origin)), 15000).unref()), p.evaluate(async ([origin, race]) => {
    const T = KSBDPlay._t, key = Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].base === 'cutter' && KSBDPlay.heroes[k].T === 3)[0], h = KSBDPlay.heroes[key];
    h.attrs = { Might: 2, Grace: 2, Wits: 2, Presence: 2, Guile: 2, Resolve: 2 }; h.halo = 0; h.origin = origin; h.race = race;
    KSBDPlay.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: false, speed: 0, seen: {}, scars: {} });
    for (;;) { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); if (w && w.kind === 'act' && !g.busy) break; await new Promise(r => setTimeout(r, 20)); }
    const g = KSBDPlay.state(), u = g.turn.u, foes = g.units.filter(x => x.side === 'foe'), f = foes.filter(x => x.kind !== 'mob')[0], quiet = { noReact: true, noClash: true }, o = {}; g.fast = true;
    foes.forEach(x => { x.pos = u.pos; x.maxHP = x.HP = 500; if (x.kind === 'mob') x.bodies = x.startBodies = 90; x.def = Object.assign({}, x.def, { immune: [], fx: null }); x.armor = 5; });
    u.maxHP = u.HP = 40; u.vig = 0; u.armor = 0; u.once.scar = true; u.has['Still Mind'] = false;
    T.render(); o.shown = /Try Again|Black Flame|Cracked Shell/.test((document.querySelector('.kp-pass') || {}).textContent || '');
    f.Def = 90; u.F = 9; await T.strike(u, f, 4, quiet); o.miss = u.F; u.F = 9; await T.strike(u, f, 9, quiet); o.declared = u.F;
    u.Def = -40; f.F = 9; await T.strike(f, u, 2, quiet); o.burned = 500 - f.HP; u.HP = 40; T.damage(u, 25, f); o.burst = 500 - f.HP; o.took = 40 - u.HP;
    o.st = ['Poisoned', 'Blinded', 'Bleeding', 'Dazed', 'Stunned'].filter(s => { T.setStatus(u, s, 1, f); return u.st[s]; }).length;
    return o;
  }, [origin, race])]);
  for (const [o, r] of [['Human', ['Try Again']], ['Devil', ['Black Flame', 'Nothing Under the Mask']], ['Angel', ['Cracked Shell', 'Cannot Lie']], ['Servant', ['Too Big to Break', 'Gate Keeper']], ['Servant', undefined]])
    A.deepEqual(await fight(o, r), { shown: false, miss: 8, declared: 0, burned: 0, burst: 0, took: 25, st: 5 }, o);
  console.log('ok: no Origin changes a fight');

  // ---- characters saved before
  await p.evaluate(() => {
    const mk = (o, people) => Object.assign({ name: 'Old', tier: 3, path: 'Iron', disc: 'Wall of Throne', origin: 'Servant', Def: 7, HP: 38, armor: 3, guard: 3, edge: 2, hit: 1, F: 0, halo: 1, vigmax: 9, abil: [], loadout: [], gear: 'Spear (Medium)', pathArmor: 1, leveled: 1, perks: 1, alts: [{ form: 'X', Def: 9, HP: 38, armor: 4, guard: 3, edge: 2, vigmax: 9 }], build: { people } }, o);
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ a: mk({ id: 'a' }, 'Kind Person'), b: mk({ id: 'b' }, 'Rootless'), c: mk({ id: 'c', races: 1, race: ['Too Big to Break', 'Gate Keeper'], species: 'Own' }, 'Kind Person'), d: mk({ id: 'd', origin: 'Angel' }), e: mk({ id: 'e' }) }));
  });
  await p.reload(); await p.waitForFunction(() => window.KSBDPlay);
  const read = () => p.evaluate(() => { const o = {}; Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].custom).forEach(k => { const h = KSBDPlay.heroes[k]; o[k.slice(-1)] = [h.HP, h.armor, h.vigmax, h.alts[0].HP, h.alts[0].armor]; }); return o; });
  const want = { a: [32, 2, 8, 32, 3], b: [38, 3, 9, 38, 4], c: [38, 3, 9, 38, 4], d: [38, 3, 9, 38, 4], e: [38, 3, 9, 38, 4] };
  A.deepEqual(await read(), want); await p.evaluate(() => { KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); KSBDPlay._t.render(); }); A.deepEqual(await read(), want);
  console.log('ok: a Kind Person saved before loses the old HP and Armor once');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
