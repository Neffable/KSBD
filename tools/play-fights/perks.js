// Attribute perks (characters.md#attributes): all twelve in a fight, the quick-start heroes' numbers against
// the builder's, characters saved when Attributes moved numbers, and the one free move of their dots.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/perks.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
const ATTRS = ['Might', 'Grace', 'Wits', 'Presence', 'Guile', 'Resolve'];
(async () => {
  await new Promise(r => srv.listen(0, r));
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const page = async (url, w, h) => { const p = await (await b.newContext({ viewport: { width: w || 1300, height: h || 850 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); }); await p.goto(U + url); return p; };

  // ---- the builder
  const c = await page('/app/creator/'); await c.waitForFunction(() => window.KSBDCreator);
  const made = await c.evaluate(() => KSBDCreator.templates.map(t => { KSBDCreator.template(t); KSBDCreator.S.name = 'T'; const s = KSBDCreator.snapshot(); return { disc: s.disc, Def: s.Def, HP: s.HP, armor: s.armor, guard: s.guard, edge: s.edge, F: s.F, halo: s.halo, vigmax: s.vigmax, feintCost: s.feintCost, attrs: s.attrs, left: KSBDCreator.meritFree() - KSBDCreator.meritPoints(), always: s.plan.always.concat(s.plan.opening, s.plan.once).map(x => x.name) }; }));
  const table = await c.evaluate(() => KSBDCreator.D.attributes.map(a => [a.name, a.perks.map(p => [p.name, p.text])]));
  A.ok(made.every(m => m.left === 0), 'a template has Merit points over');
  await c.evaluate(() => { KSBDCreator.S.tab = 'attributes'; KSBDCreator.render(); });
  A.equal(await c.locator('.kc-attr-e').count(), 12); A.equal(await c.locator('.kc-attr-e.on').count(), 2);
  if (SHOTS) await c.screenshot({ path: path.join(SHOTS, 'builder.png') });
  // a build from before: Presence's Merit point and the bought dot stay, the numbers go, and the dots move once
  const old = await c.evaluate(() => {
    const K = KSBDCreator; K.template(K.templates[1]); const s = JSON.parse(JSON.stringify(K.S)); s.name = 'Old Gub'; s.merits = { Allies: 2, Contacts: 2 }; s.attributes.Might = 4; s.xpEarned = 40; delete s.perks; delete s.respread;
    s.adv = { base: { tier: 1, abilities: {}, nodes: {}, mastery: '', attributes: Object.assign({}, s.attributes), actions: {}, merits: {} }, log: [] };
    K.use(K.fromSaved(s)); K.S.tab = 'attributes'; K.render(); return { story: K.S.meritStory, free: K.S.respread, over: K.meritPoints() - K.meritFree() };
  });
  A.deepEqual(old, { story: 1, free: true, over: 0 });
  if (SHOTS) await c.screenshot({ path: path.join(SHOTS, 'respread.png') });
  const done = c.locator('.kc-respread button'), dot = n => c.locator('.kc-attr [aria-label="' + n + '"]');
  await dot('Might 4').click(); await done.click({ force: true }); A.equal(await c.evaluate(() => KSBDCreator.S.respread), true, 'it closed with a dot still to place');
  await dot('Resolve 3').click(); await done.click(); A.equal(await c.evaluate(() => KSBDCreator.S.respread), false);
  A.equal(await c.locator('.kc-respread').count(), 0); await dot('Resolve 3').click({ force: true });
  A.deepEqual(await c.evaluate(() => KSBDCreator.S.attributes), { Might: 3, Grace: 2, Wits: 1, Presence: 3, Guile: 1, Resolve: 3 });
  A.equal(await c.evaluate(() => KSBDCreator.fromSaved(JSON.parse(JSON.stringify(KSBDCreator.S))).respread), false, 'it opened again after saving');
  console.log('ok: the builder shows them, and old builds move their dots once');

  // ---- the fights
  const p = await page('/app/'); await p.waitForFunction(() => window.KSBDPlay);
  A.deepEqual(await p.evaluate(() => Object.keys(KSBDPlay._t.PERKS).map(a => [a, KSBDPlay._t.PERKS[a]])), table, 'play.js words them differently from characters.md');
  const quick = await p.evaluate(() => { const o = {}; Object.keys(KSBDPlay.heroes).forEach(k => { const h = KSBDPlay.heroes[k]; if (!h.custom) o[k] = JSON.parse(JSON.stringify(h)); }); return o; });
  const base = Object.values(quick).filter(h => !h.base); A.equal(base.length, 6);
  base.forEach(h => { const m = made.filter(x => x.disc === h.disc)[0]; ['Def', 'HP', 'armor', 'guard', 'F', 'halo', 'vigmax'].forEach(k => A.equal(h[k], m[k], h.name + ' ' + k)); A.equal(h.feintCost || 2, m.feintCost, h.name + ' Feint'); A.deepEqual(h.attrs, m.attrs, h.name); });
  Object.values(quick).forEach(h => { A.equal(h.vigmax, Math.floor(h.HP / 4), h.name + h.T + ' vigor'); A.equal(h.F, (h.T || 1) - 1, h.name + h.T + ' Flame'); });

  // a fight with one hero at Tier III who has only the perk being tried
  const fight = (perks, f, more, arg) => Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('stuck: ' + JSON.stringify(perks) + ' ' + f)), 15000).unref()), run(perks, f, more, arg)]);
  const run = (perks, f, more, arg) => p.evaluate(async ([attrs, src, more, arg]) => {
    const T = KSBDPlay._t;
    const key = Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].base === 'cutter' && KSBDPlay.heroes[k].T === 3)[0], h = KSBDPlay.heroes[key];
    h.attrs = Object.assign({ Might: 2, Grace: 2, Wits: 2, Presence: 2, Guile: 2, Resolve: 2 }, attrs); h.halo = h.attrs.Presence >= 3 ? 1 : 0;
    KSBDPlay.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: false, speed: 0, seen: {}, scars: {}, ...more });
    for (;;) { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); if (w && w.kind === 'act' && !g.busy) break; await new Promise(r => setTimeout(r, 20)); }
    const g = KSBDPlay.state(), u = g.turn.u, foes = g.units.filter(x => x.side === 'foe'); g.fast = true; foes.forEach(x => { x.pos = u.pos; x.maxHP = x.HP = 500; if (x.kind === 'mob') x.bodies = x.startBodies = 90; x.def = Object.assign({}, x.def, { immune: [], fx: null }); });
    const n = g.log.length, said = () => g.log.slice(n).map(e => e.html.replace(/<[^>]+>/g, '')).join('\n');
    return await (0, eval)('(' + src + ')')({ g, u, T, foes, f: foes.filter(x => x.kind !== 'mob')[0] || foes[0], said, arg });
  }, [perks, f.toString(), more || {}, arg]);

  const might = await fight({ Might: 5 }, ({ u, f, T }) => { const r = [], v = []; for (let i = 0; i < 4000; i++) { const b = T.rollFlame(7, u); r.push(b.n); v.push(b); } return { avg: r.reduce((a, b) => a + b) / r.length, min: Math.min(...r), est: T.flameEst(7, '', u), lo: T.flameEst(7, 'lo', u), extra: v.every(b => b.rolls.length === 2 + b.rolls.filter(x => x === 6).length), none: Math.min(...Array.from({ length: 300 }, () => T.rollFlame(7, f).n)), says: v.filter(b => b.rolls[0] === 1)[0].says }; });
  A.ok(Math.abs(might.avg - 10.6) < 0.25, 'average ' + might.avg); A.equal(might.min, 7); A.equal(might.lo, 7); A.equal(might.est, 11); A.ok(might.extra); A.ok(might.none < 7); A.match(might.says, /^1→3/);
  const m3 = await fight({ Might: 4 }, ({ u, T }) => { const v = Array.from({ length: 500 }, () => T.rollFlame(6, u)); return [Math.min(...v.map(b => b.n)), Math.max(...v.map(b => b.rolls.length))]; }); A.deepEqual(m3, [6, 2]);

  const grace = await fight({ Grace: 5 }, async ({ u, f, T, said }) => {
    f.Def = 90; u.F = 9; await T.strike(u, f, 3, { noReact: true, noClash: true }); u.F = 9; await T.strike(u, f, 3, { noReact: true, noClash: true });
    const again = said().split('steadies').length - 1; f.F = 9; f.edge = 9; u.armor = 0; u.Def = -40; u.maxHP = u.HP = 300; u.vig = 0; window.KSBD_DIE = 4;
    const hurt = []; for (let i = 0; i < 2; i++) { const was = u.HP + u.vig; f.F = 9; await T.strike(f, u, 6, { noReact: true, noClash: true, legend: false }); hurt.push(was - u.HP - u.vig); } window.KSBD_DIE = 0; return { again, hurt, said: said() };
  });
  A.equal(grace.again, 1, grace.said); A.ok(grace.hurt[0] <= Math.ceil((grace.hurt[1] + 3) / 2) && grace.hurt[0] >= Math.floor((grace.hurt[1] - 3) / 2), grace.hurt.join() + grace.said); A.equal(grace.said.split('rolls with the blow').length, 2);

  const acts = async (at, more) => fight(at, async ({ g, u, T }) => { const one = g.turn.acts; let last = g.waiting; T.endTurn(u); const seen = []; for (let i = 0; i < 2; i++) { u.ctrl = 'me'; const p = T.takeTurn(u); for (;;) { const w = g.waiting; if (w && w.kind === 'act' && w.u === u && w !== last) break; await new Promise(r => setTimeout(r, 10)); } last = g.waiting; seen.push(g.turn.acts); g.waiting.resolve(); await p; } return [one].concat(seen); }, more);
  A.deepEqual(await acts({ Wits: 2 }), [2, 2, 2]); A.deepEqual(await acts({ Wits: 4 }), [3, 2, 2]); A.deepEqual(await acts({ Wits: 5 }), [3, 3, 2]);

  const halo = at => fight(at, ({ u, T }) => { const h = u.halo; u.halo = 7; u.sigDrop = { to: 0 }; T.dropHalo(u); return [h, u.halo]; });
  A.deepEqual(await halo({}), [0, 0]); A.deepEqual(await halo({ Presence: 3 }), [1, 0]); A.deepEqual(await halo({ Presence: 5 }), [1, 3]);

  const guile = await fight({ Guile: 5 }, async ({ u, f, T }) => {
    f.Def = 90; const r = [], g = async () => { u.F = 9; return (await T.gambit(u, f, 2, 'Feint', () => {}, { label: 'Feint', noReact: true })).hit; }, s = async () => { u.F = 9; return (await T.strike(u, f, 3, { noReact: true, noClash: true })).hit; };
    r.push(T.hitChance(u, f, 'strike', {}).p, T.hitChance(u, f, 'gambit', { label: 'Feint' }).p, await g(), await g(), await s(), await s(), T.hitChance(u, f, 'strike', {}).p < 10); return r;
  });
  A.deepEqual(guile, [100, 100, true, false, true, false, true]);

  const iron = await fight({ Resolve: 3 }, ({ u, f, T }) => { const S = s => !!u.st[s], o = []; T.setStatus(u, 'Blinded', 1, null); o.push(S('Blinded')); T.clearStatus(u, 'Blinded'); T.setStatus(u, 'Weakened', 1, f); o.push(S('Weakened')); T.setStatus(u, 'Vulnerable', 1, f); o.push(S('Vulnerable')); return o; });
  A.deepEqual(iron, [true, false, true]);
  const yet = scar => fight({ Resolve: 5 }, async ({ g, u, f, T, arg }) => {
    u.once.scar = arg; u.HP = 5; u.vig = 0; T.damage(u, 50, f); const o = [u.HP]; T.damage(u, 50, f); o.push(u.HP, u.down);
    const last = g.waiting; T.endTurn(u); const p = T.takeTurn(u); for (;;) { const w = g.waiting; if (w && w.kind === 'act' && w.u === u && w !== last) break; await new Promise(r => setTimeout(r, 10)); }
    T.damage(u, 50, f); o.push(u.HP); g.waiting.resolve(); if (!arg) { for (;;) { const m = document.querySelector('.kp-mscar [data-mopt], .kp-mbox [data-mopt]'); if (m) { m.click(); break; } await new Promise(r => setTimeout(r, 10)); } } await p; o.push(u.down, u.HP); return o;
  }, {}, scar);
  A.deepEqual(await yet(true), [1, 1, false, 1, true, 0]); A.deepEqual(await yet(false), [1, 1, false, 1, false, 1]);
  console.log('ok: all twelve work in a fight');

  // ---- the panel, and who has them
  const seen = await fight({ Might: 5, Resolve: 3 }, ({ u, T }) => { u.once.ironWill = true; T.render(); const d = document.querySelector('.kp-pass'); d.open = true; return [...d.querySelectorAll('.kp-note')].map(e => e.textContent + (e.classList.contains('kp-poff') ? '*' : '')); });
  ['Heavy Hands', 'Something Breaks', 'Iron Will*'].forEach(n => A.ok(seen.includes(n), n + ' isn\'t in ' + seen)); A.ok(!seen.includes('Not Yet'));
  if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, 'fight.png') }); }

  // ---- characters saved before: the numbers come out, however often they're read
  const saved = await p.evaluate(() => {
    const mk = o => Object.assign({ name: 'Old', tier: 1, path: 'Iron', disc: 'Wall of Throne', Def: 7, HP: 21, armor: 3, guard: 3, edge: 2, hit: 1, F: 0, halo: 1, vigmax: 3, feintCost: 1, debtMax: 3, abil: [], loadout: [], gear: 'Spear (Medium)', pathArmor: 1, leveled: 1, attrs: { Might: 3, Grace: 3, Wits: 1, Presence: 3, Guile: 3, Resolve: 1 }, alts: [{ form: 'X', Def: 9, HP: 21, armor: 3, guard: 3, edge: 2, vigmax: 3 }] }, o);
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ a: mk({ id: 'a' }), b: mk({ id: 'b', perks: 1 }), c: mk({ id: 'c', perks: 1, halo: 3 }), d: mk({ id: 'd', perks: 1, halo: 3, guard: 4 }), e: mk({ id: 'e', perks: 2, halo: 3 }) })); return 1;
  });
  await p.reload(); await p.waitForFunction(() => window.KSBDPlay);
  const read = () => p.evaluate(() => { const o = {}; Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].custom).forEach(k => { const h = KSBDPlay.heroes[k]; o[k.slice(-1)] = [h.Def, h.HP, h.F, h.halo, h.vigmax, h.feintCost, h.alts[0].Def, h.alts[0].HP]; }); return o; });
  A.equal(saved, 1); A.deepEqual(await read(), Object.assign({ a: [6, 20, 0, 1, 5, 2, 8, 20], b: [7, 21, 0, 1, 3, 1, 9, 21] }, Object.fromEntries([['c', 1], ['d', 3], ['e', 3]].map(([k, halo]) => [k, [7, 21, 0, halo, 3, 1, 9, 21]]))));
  await p.evaluate(() => { KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); KSBDPlay._t.render(); }); A.deepEqual((await read()).a, [6, 20, 0, 1, 5, 2, 8, 20]);
  console.log('ok: characters saved before lose the old numbers and keep their dots');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
