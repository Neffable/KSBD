// The storytelling tools in campaigns: the game master's notes, choices that branch,
// skill checks and fights that lead somewhere else when lost. Built and played on a
// phone, then shared, where only the friend who runs the foes sees the notes.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/story.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(5000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'story-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), camp = (w, id) => tap('[data-camp="' + w + '"]' + (id !== undefined ? '[data-id="' + id + '"]' : ''));
  const text = (q = p) => q.locator('#ksbd-play').innerText(), at = () => p.evaluate(() => { const r = KSBDPlay.ui.setup.camp, s = r.scenes[r.i]; return s ? s.title : 'end'; });
  const all = () => p.evaluate(() => KSBDPlay.campaigns.all()[0]);
  await p.goto(U + '/app/'); await p.evaluate(() => { localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { cutter: 'me', hunter: 'me' }, speed: 0 })); }); await p.reload();

  // ---- build: a choice, a check and a fight, each with ways on
  await camp('list'); await camp('new');
  const box = (k, n) => p.locator('.kpc-sc.kp-on [data-kpc="' + k + '"]' + (n !== undefined ? '[data-n="' + n + '"]' : ''));
  await box('title').fill('Crossroads'); await box('text').fill('Two roads.'); await box('gm').fill('The left road is a trap.');
  for (const [t, title] of [['check', 'Listen'], ['fight', 'Ambush'], ['story', 'Safe'], ['story', 'Captured']]) { await camp('add', t); await box('title').fill(title); }
  let c = await all(); const id = {}; c.scenes.forEach(s => { id[s.title] = s.id; });
  await camp('open', id.Listen); await box('act').selectOption('Sneak'); await box('text').fill('Voices ahead.');
  await box('end', 'ok').fill('You slip by.'); await box('endto', 'ok').selectOption(id.Safe); await box('end', 'bad').fill('A twig snaps.'); await shot('edit-check');
  await camp('open', id.Ambush); await box('fight').selectOption('alley'); await box('to').selectOption(id.Safe); await box('lose').selectOption(id.Captured);
  await camp('open', id.Safe); await box('to').selectOption('end');
  await camp('open', id.Crossroads); await camp('wayadd'); await box('way', 0).fill('Take the left road'); await camp('wayadd'); await box('way', 1).fill('Go <b>home</b>'); await box('wayto', 1).selectOption(id.Safe);
  await camp('wayadd'); await camp('wayx', 2); await shot('edit-ways');
  c = await all(); A.deepEqual(c.scenes[0].ways, [{ text: 'Take the left road', to: '' }, { text: 'Go bhome/b', to: id.Safe }]);
  A.equal(c.scenes[0].gm, 'The left road is a trap.'); A.deepEqual([c.scenes[1].act, c.scenes[1].ok.to, c.scenes[2].to, c.scenes[2].lose], ['Sneak', id.Safe, id.Safe, id.Captured]);
  // a scene that is deleted is led to no longer
  await camp('add', 'story'); await box('title').fill('Gone'); const gone = (await all()).scenes.find(s => s.title === 'Gone').id;
  await camp('open', id.Captured); await box('to').selectOption(gone); await camp('cut', gone); await camp('cut', gone); A.equal((await all()).scenes[4].to, '');

  // ---- play
  await p.reload(); await camp('list'); await camp('play'); await camp('next'); A.equal(await at(), 'Crossroads');
  await shot('ways'); A.match(await text(), /Game master's notes/); A.doesNotMatch(await text(), /is a trap/); await tap('.kpc-gm summary'); A.match(await text(), /is a trap/);
  await camp('next'); A.equal(await at(), 'Crossroads'); // a choice has to be made
  await camp('way', 2); A.equal(await at(), 'Safe'); await camp('back'); A.equal(await at(), 'Crossroads'); await camp('way', 1); A.equal(await at(), 'Listen');
  A.match(await text(), /Roll the dice/); A.equal(await p.locator('.kpc-n').innerText(), '6'); // the hunter: Sneak 3 + Grace 3
  await camp('who', 'cutter'); A.equal(await p.locator('.kpc-n').innerText(), '3'); A.match(await text(), /untrained/); await camp('more'); A.equal(await p.locator('.kpc-n').innerText(), '4'); await shot('check');
  await p.evaluate(() => { window.R0 = Math.random; Math.random = () => 0.99; }); await camp('roll'); A.match(await text(), /Success with a cost \(untrained/); await shot('rolled');
  await camp('reroll'); await camp('who', 'hunter'); await camp('roll'); A.match(await text(), /critical success[\s\S]*You slip by/i); await p.reload(); await camp('list'); await camp('play'); A.match(await text(), /You slip by/);
  await camp('next'); A.equal(await at(), 'Safe'); await camp('back'); await camp('table', 'bad'); A.match(await text(), /A twig snaps/); await camp('next'); A.equal(await at(), 'Ambush');
  const end = how => p.evaluate(how => { const g = KSBDPlay.state(); g.units.forEach(u => { if (u.side === (how === 'win' ? 'foe' : 'pc')) { u.gone = how === 'win'; u.down = true; u.HP = 0; if (u.kind === 'mob') { u.bodies = 0; u.gone = true; } } }); KSBDPlay._t.checkOver(); const w = g.waiting; if (w) w.resolve(w.kind === 'choose' ? w.ready[0] : 'end'); }, how);
  const fight = async how => { await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting); await end(how); await p.waitForFunction(() => KSBDPlay.state().over); };
  await fight('lose'); await camp('next'); A.equal(await at(), 'Captured'); await camp('back'); A.equal(await at(), 'Ambush');
  await p.evaluate(() => { KSBDPlay.ui.setup.wounds = {}; KSBDPlay._t.render(); }); await fight('win'); A.equal(await at(), 'Safe'); await tap('.kpa-sheet [data-cmd=setup]'); await camp('next'); A.equal(await at(), 'end');

  // ---- shared: the notes go to whoever runs the foes, and nobody else
  await camp('back'); await camp('back'); await camp('back'); A.equal(await at(), 'Listen'); await camp('back'); A.equal(await at(), 'Crossroads');
  await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const g = await ctx.newPage(), h = await ctx.newPage();
  for (const [q, n] of [[g, 'Ann'], [h, 'Bo']]) { await q.goto(url); await q.locator('.kp-netname').fill(n); await tap('[data-net=join]', q); await q.locator('.kpc-title').waitFor(); }
  A.match(await text(g), /Choose together[\s\S]*Take the left road/); A.doesNotMatch(await text(g), /notes/i);
  await tap('[data-net=gm]', g); await g.locator('.kpc-gm').waitFor(); await tap('.kpc-gm summary', g); A.match(await text(g), /is a trap/); await shot('gm-guest', g);
  A.equal(await h.locator('.kpc-gm').count(), 0); await p.waitForTimeout(200); A.equal(await h.evaluate(() => /is a trap/.test(document.documentElement.innerHTML)), false);
  await g.reload(); await tap('[data-net=join]', g).catch(() => {}); await g.locator('.kpc-gm').waitFor(); // back after a reload
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]').catch(() => {}); await camp('way', 1); await camp('table', 'cost'); await h.locator('text=Success with a cost').waitFor(); await shot('guest-check', h);
  A.equal(await g.locator('.kpc-gm').count(), 0); // this scene has none
  A.deepEqual(errs, []); console.log('story: all good'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
