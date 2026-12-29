// Monsters of your own (docs/assets/play-monsters.js): one is made on a phone by tapping,
// then every foe in the compendium is used as a base and every move that can be borrowed
// is borrowed and played in a real fight.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/monsters.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'monsters-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), rec = () => p.evaluate(() => KSBDPlay.monsters.all()[0]);
  const waits = (q = p) => q.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const wide = async () => A.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.kpo-page *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), true, 'runs off the side');

  // ---- made by tapping
  await p.goto(U + '/app/'); await tap('[data-game=new]'); await tap('[data-game=tab][data-k=fight]'); await tap('[data-enc=fb]');
  await tap('[data-mon=open]'); await shot('list'); await wide();
  await p.locator('[data-mon-base]').selectOption('rog'); await tap('[data-mon=new]');
  let m = await rec(); const base = await p.evaluate(() => { const f = KSBDPlay.foes.rog; return { T: f.T, HP: f.HP, Def: f.Def, guard: f.guard, hand: !!f.hand, n: f.list.filter(x => x[1]).length }; });
  A.deepEqual([m.base, m.T, m.HP, m.Def, m.guard], ['rog', base.T, base.HP, base.Def, base.guard]);
  await p.locator('[data-mon-f=name]').fill('Gate <b>Warden'); await p.locator('[data-mon-f=T]').selectOption('3'); m = await rec();
  A.equal(m.name, 'Gate bWarden'); A.equal(m.T, 3); A.equal(m.HP > base.HP, true); A.equal(m.Def, base.Def);
  await p.locator('[data-mon-f=kind]').selectOption('mob'); m = await rec(); A.equal(m.HP, undefined); A.deepEqual([m.thr, m.bodies], [5, 6]);
  await p.locator('[data-mon-f=kind]').selectOption('standard'); await p.locator('[data-mon-f=role]').selectOption('brute'); await tap('[data-mon=usual]'); m = await rec(); A.deepEqual([m.Def, m.guard, m.hit, m.edge, m.armor, m.HP, m.F], [6, 5, 3, 11, 0, 35, 2]); // foes.md, "Building a foe"
  await p.locator('[data-mon-f=HP]').fill('40'); await p.locator('[data-mon-f=HP]').blur(); A.equal((await rec()).HP, 40);
  const lender = await p.evaluate(() => { const F = KSBDPlay.foes; return Object.keys(F).find(k => F[k].fx && F[k].fx.hits && F[k].kind === 'elite'); }) || 'gun-witch';
  await p.locator('[data-mon-from]').selectOption(lender); await tap('[data-mon=add]:not([disabled])'); A.equal((await rec()).add.length, 1);
  await tap('[data-mon=own]'); await p.locator('[data-mon-own=name]').fill('Ring the bell'); await p.locator('[data-mon-own=text]').fill('Every door on the map shuts.');
  await wide(); await p.evaluate(() => document.querySelector('.kpa-scroll').scrollTo(0, 0)); await shot('edit'); await p.evaluate(() => document.querySelector('[data-mon=own]').scrollIntoView({ block: 'end' })); await shot('moves');
  // kept over a reload, put in a fight, and its own move run by hand
  await p.reload(); m = await rec(); A.equal(m.own[0].name, 'Ring the bell'); await p.evaluate(() => { KSBDPlay.ui.setup.fb = { foes: [], map: 'alley', lvl: 'standard' }; }); await p.evaluate(id => KSBDPlay.monsters.open(id), m.id);
  await tap('[data-mon=use]'); A.match(await p.locator('#ksbd-play').innerText(), /Gate bWarden/); await shot('fight');
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, ask: true, speed: 0, hideFoes: true })); await waits();
  const u = await p.evaluate(() => { const u = KSBDPlay.state().units.find(u => u.side === 'foe'); return { id: u.id, key: u.key, HP: u.maxHP, name: u.name }; }); A.equal(u.key, m.id); A.equal(u.HP >= 40, true); A.match(u.name, /Gate bWarden/);
  await tap('[data-game=menu]'); await tap('.kg-menu [data-tool=open]'); await shot('tools'); await tap('[data-tool=say]'); await tap('.kp-tools [data-tool=close]');
  A.match(await p.evaluate(() => KSBDPlay.state().log.map(l => JSON.stringify(l)).join()), /Ring the bell.*Every door/); A.equal(await p.evaluate(k => !!KSBDPlay.state().shown[k]['Ring the bell'], u.key), true);
  // deleted while a fight with it is saved: the fight still opens, and it's gone from the list
  await p.evaluate(() => { KSBDPlay.ui.setup.speed = 0; }); await p.reload(); await p.evaluate(() => localStorage.setItem('ksbd-play-monsters-v1', '{}')); await p.reload();
  A.equal(await p.evaluate(id => { const s = KSBDPlay.saved(); if (!s) return 'no saved fight'; KSBDPlay.resume(s); const u = KSBDPlay.state().units.find(u => u.side === 'foe'); return u.key === id && u.def.lent === true; }, m.id), true); await waits();
  A.equal(await p.evaluate(() => KSBDPlay.monsters.all().length), 0);
  // a record someone tampered with is refused or cut down
  const bad = await p.evaluate(() => { const c = KSBDPlay.monsters.clean; return [c({ id: 'mo_a', base: '__proto__' }), c({ id: 'x', base: 'rog' }), c({ id: 'mo_a', base: 'nand' }), c({ id: 'mo_a', base: 'rog', HP: 1e9, T: 99, add: [['rog', 'nope'], ['constructor', 'x']], own: [{ name: '<img src=x onerror=1>', text: {} }], kind: 'constructor', x: 1 })]; });
  A.deepEqual(bad.slice(0, 3), [null, null, null]); A.equal(bad[3].HP, 300); A.equal(bad[3].T, 5); A.deepEqual(bad[3].add, []); A.doesNotMatch(bad[3].own[0].name, /</); A.equal('x' in bad[3], false);

  // saved before the stat blocks printed their full HP: it keeps the HP it fought with, and only goes up once
  A.deepEqual(await p.evaluate(() => { const c = KSBDPlay.monsters.clean, a = c({ id: 'mo_a', base: 'rog', HP: 14 }), l = c({ id: 'mo_b', base: '', kind: 'Legend', T: 3, HPper: 11 }), n = c({ id: 'mo_c', base: 'rog' }); return [a.HP, c(c(a)).HP, l.HPper, n.HP, KSBDPlay.foes.rog.HP]; }), [21, 21, 17, 21, 21]);

  // ---- shared: a friend who has never seen the monster
  await p.evaluate(() => { const M = KSBDPlay.monsters, m = M.clean({ id: 'mo_shared', base: 'rog', name: 'Shared one', own: [{ name: 'Howl', text: 'Loud.' }], look: { m: 'saar', z: 1.3 }, made: [{ p: 'gambit', name: 'Trip', st: 'Prone' }] }); M.store(m); localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'me' }, wounds: {}, enc: 'fb', fb: { foes: [['mo_shared', 1]], map: 'alley', lvl: 'standard' } })); }); await p.reload();
  await tap('[data-game=new]'); await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const c2 = await ctx.newPage(); await c2.goto(url); await c2.evaluate(() => { delete KSBDPlay.foes.mo_shared; }); await c2.locator('.kp-netname').fill('Bo'); await tap('[data-net=join]', c2); await tap('[data-net=sit][data-key=monk]', c2); await c2.locator('text=Yours: give back').waitFor();
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await tap('[data-cmd=start]'); await waits(); await c2.locator('.kpa-map').waitFor();
  A.equal(await c2.evaluate(() => KSBDPlay.foes.mo_shared.lent && KSBDPlay.state().units.find(u => u.side === 'foe').def.name), 'Shared one'); A.deepEqual(await c2.evaluate(() => { const d = KSBDPlay.foes.mo_shared; return [d.dress, d.fx.gam[0].n]; }), [{ m: 'saar', z: 1.3 }, 'Trip']); await p.evaluate(() => KSBDPlay._t.gmTool({ op: 'look', id: KSBDPlay.state().units[0].id, m: 'meng', z: 1 })); await c2.waitForFunction(() => (KSBDPlay.state().units[0].dress || {}).m === 'meng'); await c2.close();

  // ---- every base, and every move that can be lent, in fights the computer plays
  const q = await ctx.newPage(); await q.goto(U + '/app/');
  const all = await q.evaluate(() => { const F = KSBDPlay.foes, M = KSBDPlay.monsters, ks = Object.keys(F).filter(M.canStart), lend = [];
    ks.forEach(k => F[k].list.forEach(m => { if (M.clean({ id: 'mo_t', base: k, add: [[k, m[1]]] }).add.length) lend.push([k, m[1]]); })); return { ks, lend }; });
  let n = 0; const fails = [];
  const fight = async (rs) => { const r = await q.evaluate(async rs => { const M = KSBDPlay.monsters; rs.forEach(r => M.store(M.clean(r))); const errs = []; const h = e => errs.push(String(e.reason || e.message)); addEventListener('unhandledrejection', h);
      KSBDPlay.setup({ party: { cutter: 'ai', monk: 'ai', reader: 'ai' }, enc: 'fb', fb: { foes: rs.map(r => [r.id, 1]), map: 'bridge', lvl: 'standard' }, ask: false, speed: 0, hideFoes: false });
      const t = Date.now(); while (!KSBDPlay.state().over && Date.now() - t < 20000) await new Promise(r => setTimeout(r, 10)); removeEventListener('unhandledrejection', h); return { over: KSBDPlay.state().over, round: KSBDPlay.state().round, errs, n: KSBDPlay.state().units.filter(u => u.def && u.def.own).length }; }, rs); n++; if (!r.over || r.errs.length || r.n < rs.length) fails.push([rs.map(x => [x.base, x.add]), r]); };
  for (let i = 0; i < all.ks.length; i += 2) await fight(all.ks.slice(i, i + 2).map((k, j) => ({ id: 'mo_b' + j, base: k })));
  for (let i = 0; i < all.lend.length; i += 6) await fight([0, 1].map(j => ({ v: 5, id: 'mo_l' + j, base: j ? 'rog' : 'thugs', kind: 'standard', T: 2, HP: 40, F: 3, add: all.lend.slice(i + j * 3, i + j * 3 + 3) })));
  A.deepEqual(fails, []); A.deepEqual(errs, []);
  console.log('ok: made by tapping, kept, shared, deleted; ' + all.ks.length + ' bases and ' + all.lend.length + ' borrowed moves in ' + n + ' fights'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
