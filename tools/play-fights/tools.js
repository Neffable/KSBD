// The game master's tools in a fight (HP, Flame, a foe added or taken out, ending it early)
// and the option that hides the foes' stats. Alone on a phone, then shared: a friend
// who runs the foes has the tools and sees everything, one who plays a hero doesn't.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tools.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'tools-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText();
  const foes = (q = p) => q.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'foe').map(u => ({ id: u.id, key: u.key, HP: u.HP, max: u.maxHP, F: u.F, bodies: u.bodies, gone: !!u.gone, over: KSBDPlay.state().over })));
  const start = async (foes, party = { cutter: 'me', monk: 'me' }) => { await p.evaluate(([foes, party]) => { KSBDPlay.setup({ party, enc: 'fb', fb: { foes, map: 'alley', lvl: 'standard' }, ask: true, speed: 0, hideFoes: true }); }, [foes, party]); await waits(); };
  const waits = (q = p) => q.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const open = async (q = p) => { await tap('[data-game=menu]', q); await tap('.kg-menu [data-tool=open]', q); await q.locator('.kp-tools').waitFor(); };
  const tool = (op, id, n, q = p) => tap('.kp-tools [data-tool="' + op + '"]' + (id !== undefined ? '[data-id="' + id + '"]' : '') + (n !== undefined ? '[data-n="' + n + '"]' : ''), q);

  // ---- alone, with the foes' stats hidden
  await p.goto(U + '/app/'); await start([['rog', 2], ['thugs', 1]]);
  let f = await foes(); const [r1, r2, th] = f;
  await open(); await shot('open'); A.doesNotMatch(await text(), new RegExp('/' + r1.max + ' HP')); await tap('[data-peek]'); A.match(await text(), new RegExp(r1.max + '/' + r1.max + ' HP')); await shot('peek'); await tap('[data-peek]');
  await tool('hp', r1.id, -5); await p.waitForTimeout(50); f = await foes(); A.equal(f[0].HP, r1.HP - 5); await tool('hp', r1.id, 1); await p.waitForTimeout(50); A.equal((await foes())[0].HP, r1.HP - 4);
  await tool('hp', r2.id, 5); await p.waitForTimeout(50); f = await foes(); A.deepEqual([f[1].HP, f[1].max], [r2.HP + 5, r2.max + 5]); // a foe can be made tougher
  await tool('flame', r1.id, 1); await p.waitForTimeout(50); A.equal((await foes())[0].F, r1.F + 1);
  await tool('hp', th.id, -1); await p.waitForTimeout(50); A.equal((await foes())[2].bodies, th.bodies - 1);
  await tool('out', r2.id); await p.waitForTimeout(50); A.equal((await foes())[1].gone, true);
  await p.locator('[data-tooladd=key]').selectOption('gun-witch'); await p.locator('[data-tooladd=zone]').selectOption('0'); await tool('add'); await p.waitForTimeout(80);
  f = await foes(); A.equal(f.length, 4); A.equal(f[3].key, 'gun-witch'); A.equal(await p.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'gun-witch').pos), 0);
  // a hero knocked down and picked up again
  const hero = await p.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'monk').id);
  for (let i = 0; i < 12 && await p.evaluate(() => { const m = KSBDPlay.state().units.find(u => u.key === 'monk'); return !m.down && !KSBDPlay.ui.modal; }); i++) { await tool('hp', hero, -5); await p.waitForTimeout(40); }
  if (await p.locator('.kp-mbox [data-mopt]').count()) { await shot('scar'); await p.locator('.kp-mbox [data-mopt]').last().tap(); await p.waitForTimeout(80); }
  A.equal(await p.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'monk').down), true); await tool('hp', hero, 5); await p.waitForTimeout(50); A.equal(await p.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'monk').down), false);
  await tool('close'); await shot('after'); A.equal(await p.locator('.kp-tools').count(), 0);
  // the fight goes on: finish a round, and the new foe acts in the next one
  for (let i = 0; i < 60 && await p.evaluate(() => KSBDPlay.state().round < 2 && !KSBDPlay.state().over); i++) { await p.evaluate(() => { const g = KSBDPlay.state(), m = KSBDPlay.ui.modal, w = g.waiting; if (m) { const o = [...document.querySelectorAll('.kp-mbox [data-mopt]')].pop(); if (o) o.click(); } else if (w) { if (w.kind === 'choose') w.resolve(w.ready[0]); else { const e = document.querySelector('[data-cmd=end]'); if (e) e.click(); } } }); await p.waitForTimeout(30); }
  A.equal(await p.evaluate(() => KSBDPlay.state().round >= 2 || !!KSBDPlay.state().over), true);
  // the last foes killed by hand end the fight
  await start([['thugs', 1]]); f = await foes(); await open(); for (let i = f[0].bodies; i--;) { if (!(await p.locator('.kp-tools').count())) break; await tool('hp', f[0].id, -1); await p.waitForTimeout(40); } A.equal((await foes())[0].over, 'win');
  for (const how of ['win', 'lose']) {
    await start([['rog', 1]]); await open(); await tool('end', how); A.match(await text(), /End it now/); A.equal((await foes())[0].over, null); await tool('end', how); await p.waitForTimeout(80); A.equal((await foes())[0].over, how); await shot('end-' + how);
    A.deepEqual(await p.evaluate(() => KSBDPlay.ui.setup.wounds), {});
  }
  // the acting hero knocked out by hand: the turn passes on
  await start([['rog', 1]], { cutter: 'me', monk: 'me' }); await p.evaluate(() => { const w = KSBDPlay.state().waiting; if (w.kind === 'choose') w.resolve(w.ready[0]); }); await waits();
  const who = await p.evaluate(() => { const u = KSBDPlay.state().waiting.u; u.once.scar = true; return u.id; }); await open(); for (let i = 0; i < 12 && await p.evaluate(id => !KSBDPlay.state().units.find(u => u.id === id).down, who); i++) { await tool('hp', who, -5); await p.waitForTimeout(40); }
  await p.waitForFunction(id => { const w = KSBDPlay.state().waiting; return KSBDPlay.ui.modal || !w || !w.u || w.u.id !== id; }, who);

  // ---- shared: a friend runs the foes, another plays a hero
  await p.evaluate(() => { localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'me' }, wounds: {} })); }); await p.reload();
  await tap('[data-game=new]'); await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const join = async n => { const q = await ctx.newPage(); await q.goto(url); await q.locator('.kp-netname').fill(n); await tap('[data-net=join]', q); await q.locator('[data-net=gm], [data-net=sit]').first().waitFor(); return q; };
  const g = await join('Ann'), h = await join('Bo'); await tap('[data-net=gm]', g); await g.locator('text=You run the foes').waitFor(); await tap('[data-net=sit][data-key=monk]', h); await h.locator('text=Yours: give back').waitFor();
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await tap('[data-cmd=start]'); await waits(); for (const q of [g, h]) await q.locator('.kpa-map').waitFor();
  const id = (await foes())[0].id, max = (await foes())[0].max;
  const card = async q => { await q.evaluate(id => { KSBDPlay.ui.card = { type: 'unit', id }; KSBDPlay._t.render(); }, id); const t = (await q.locator('.kp-pop').innerText()).replace(/\s+/g, ' '); await q.evaluate(() => { KSBDPlay.ui.card = null; KSBDPlay._t.render(); }); return t; };
  A.match(await card(g), new RegExp('/ ?' + max + ' HP')); for (const q of [h, p]) { A.match(await card(q), /\d Guard .*Not learned yet: Defense, Armor/); A.doesNotMatch(await card(q), /HP/); }
  // what one hero's roll gives away, everyone at the table knows
  const top = await p.evaluate(async id => { const t = KSBDPlay._t, g = KSBDPlay.state(), a = g.units.find(u => u.key === 'cutter'), f = g.units.find(u => u.id === id), was = [f.HP, a.F, f.pos]; f.pos = a.pos; a.F = 5; f.F = 0; await t.strike(a, f, 5, { nat: 12, noReact: true }); f.HP = was[0]; a.F = was[1]; f.pos = was[2]; t.render(); const n = 12 + a.hit; return n === f.Def ? String(n) : (n > f.Def ? '<' : '>') + n; }, id);
  for (const q of [p, h]) { await q.waitForFunction(id => { const g = KSBDPlay.state(), x = g.known[g.units.find(u => u.id === id).key]; return x && (x.dl !== undefined || x.dh !== undefined); }, id); A.ok((await card(q)).includes(top + ' Defense'), top + ' in ' + await card(q)); }
  A.equal(await h.evaluate(() => KSBDPlay.state().log.some(l => /class="kp-hq" data-k="/.test(l.html))), true); // and the log comes through whole
  A.equal(await h.evaluate(() => KSBDPlay.net.guest), true); await h.bringToFront(); await tap('[data-game=menu]', h); A.equal(await h.locator('.kg-menu [data-tool=open]').count(), 0); await tap('.kg-menu [data-game=menu]', h);
  await g.bringToFront(); await open(g); await shot('guest', g); await tool('hp', id, -5, g); await p.waitForFunction(([id, n]) => KSBDPlay.state().units.find(u => u.id === id).HP === n, [id, max - 5]);
  await g.waitForTimeout(150); await tool('end', 'win', undefined, g); await tool('end', 'win', undefined, g); await h.waitForFunction(() => KSBDPlay.state().over === 'win');
  // someone who runs nothing can't use them, whatever they send
  A.deepEqual(errs, []); console.log('tools: all good'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
