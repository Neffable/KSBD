// Picking your character's model in the builder (modelPanel in creator.js): every picture is there, the pick is
// saved with the character, worn in fights on both maps and in the arena, and changed there without the original
// counting as changed. Nobody who hasn't picked looks any different, and the game master can still dress them.
// Friends' rooms are in together.js.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/pick-model.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const errs = [], U = () => 'http://localhost:' + srv.address().port, ID = 'testy', K = 'c:testy';
async function run(b, name, opt) {
  const { defaultBrowserType, ...o } = opt, c = await b.newContext(o), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errs.push(name + ': ' + e.stack));
  await p.addInitScript(() => { window.KSBD_RELAY = ''; });
  const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); } };
  const saved = () => p.evaluate(id => [JSON.parse(localStorage['ksbd-creator-v1']).model, JSON.parse(localStorage['ksbd-play-roster-v1'])[id].model], ID);
  const fight = async (enc = 'bridge') => {
    await p.evaluate(([k, enc]) => KSBDPlay.setup({ party: { [k]: 'me', white: 'me' }, enc, ask: false, speed: 0 }), [K, enc]); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }, null, { timeout: 60000 });
    return p.evaluate(k => KSBDPlay.state().units.filter(u => u.side === 'pc').sort((a, b) => (b.key === k) - (a.key === k)).map(u => KSBDPlay.figures.of(u)), K);
  };
  const pick = async m => { const d = p.locator('.kc-models'); if (!await d.evaluate(e => e.open)) await d.locator('summary').click(); await p.locator(`.kc-model[data-v="${m}"]`).click(); };

  // ---- the usual one, until they pick
  await p.goto(U() + '/app/creator/');
  await p.evaluate(id => { const C = KSBDCreator, s = C.blank(); s.name = 'Testy'; s.pid = id; localStorage['ksbd-creator-v1'] = JSON.stringify(s); }, ID); await p.reload();
  A.deepEqual(await saved(), ['', '']); A.match(await p.locator('.kc-models summary').innerText(), /Model: Usual/); await p.locator('.kc-models').scrollIntoViewIfNeeded(); await shot('closed');
  await p.goto(U() + '/app/'); const usual = await fight(); A(usual[0] && usual[0] !== 'seo', usual[0]);

  // ---- picked from the list, which has every model and every picture
  await p.goto(U() + '/app/creator/'); await pick('seo'); A.deepEqual(await saved(), ['seo', 'seo']); A.match(await p.locator('.kc-models summary').innerText(), /Model: Wizard/);
  A.equal(await p.locator('.kc-model[aria-pressed=true]').count(), 1); A(await p.locator('.kc-modelgrid').evaluate(e => e.scrollTop) > 0, 'the list jumped back to the top');
  const pics = await p.evaluate(async () => { const l = [...document.querySelectorAll('.kc-model img')]; l.forEach(i => { i.loading = 'eager'; }); await Promise.all(l.map(i => i.decode())); return l.length; });
  A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#ksbd-creator .kc-models, .kc-models *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < 0); }).length), 0, 'runs off the side');
  await p.locator('.kc-models').scrollIntoViewIfNeeded(); await shot('open');
  await p.reload(); A.match(await p.locator('.kc-models summary').innerText(), /Wizard/, 'forgotten');

  // ---- worn in a fight, and only by them
  await p.goto(U() + '/app/'); A.equal(pics, await p.evaluate(() => KSBDPlay.looks.ALL.length - 1)); A.deepEqual(await fight(), ['seo', usual[1]]); A.equal((await fight('champion'))[0], 'seo', 'lent Allison\'s'); await fight(); await shot('fight');
  A.equal(await p.evaluate(k => KSBDPlay.d3.wears(KSBDPlay.state().units.find(u => u.key === k))[0], K), 'seo');
  // the game master's pick wins, and so does their "Usual"
  const gm = m => p.evaluate(([k, m]) => { const u = KSBDPlay.state().units.find(u => u.key === k); KSBDPlay._t.gmTool({ op: 'look', id: u.id, m, z: 1 }); return KSBDPlay.figures.of(KSBDPlay.state().units.find(u => u.key === k)); }, [K, m]);
  A.equal(await gm('saar'), 'saar'); A.equal(await gm(''), usual[0]);

  // ---- the arena's copy wears it, and a new model on the sheet leaves the run's gains as they were
  await p.evaluate(k => { localStorage.removeItem('ksbd-play-fight-v1'); localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { [k]: 'me' }, mode: 'solo', speed: 0 })); }, K); await p.reload();
  await p.evaluate(() => document.querySelector('[data-arena=open]').click()); if (name === 'phone') await p.locator('[data-game=tab][data-k=fight]').first().click();
  await p.locator('[data-arena=start]').first().click(); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  A.match(await p.locator('.kpar-medal img').getAttribute('src'), /models\/seo\.webp/); await shot('arena');
  const two = await c.newPage(); await two.goto(U() + '/app/creator/'); await two.locator('.kc-models summary').click(); await two.locator('.kc-model[data-v=archer]').click(); await two.close();
  await p.evaluate(() => { const x = KSBDPlay.ui.setup.xp; x['c:ar-testy'] = (x['c:ar-testy'] || []).concat({ a: 'w1', n: 3, t: Date.now(), w: 'The arena, battle 1' }); KSBDPlay.render(); });
  await p.locator('[data-arena=look]').first().click(); const says = await p.locator('.kpar-keep').innerText(); A.match(says, /\+3 XP earned/); A.doesNotMatch(says, /sheet has changed/);
  await p.locator('[data-arena=keep]').first().click(); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy()); A.deepEqual(await saved(), ['archer', 'archer'], 'the copy\'s model went onto the original');
  await c.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all([run(b, 'phone', devices['iPhone 13']), run(b, 'computer', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })]);
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
