// Low graphics: fights open on the drawn map without 3D dice and nothing moves by itself, the map and the dice keep
// their own switches, going back to full brings back what was there; and a slow device's 3D picture gets coarser, and stays so.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/low.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async o => { const c = await b.newContext(o || { viewport: { width: 1366, height: 768 } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto('http://localhost:' + srv.address().port + '/app/'); return p; };
  const fight = async p => { await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'alley', ask: true, speed: 1, map: '', gm: '' })); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }, null, { timeout: 60000 }); };
  const now3 = (p, on) => p.waitForFunction(on => !!KSBDPlay.d3.now === on, on, { timeout: 30000 });
  const pick = async (p, sel) => { await p.locator('[data-game="menu"]').first().click(); await p.locator('.kg-menu ' + sel).click(); A(await p.locator('.kg-menu').count(), 'the menu closed'); await p.locator('.kg-menu [data-game="menu"]').first().click(); };
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const moving = p => p.evaluate(() => document.getAnimations().filter(a => a.effect.getComputedTiming().iterations === Infinity && a.playState === 'running').map(a => a.animationName));
  try {
    const p = await open(); await fight(p); await now3(p, true); await p.evaluate(() => KSBDPlay.d3.view().loaded()); await shot(p, 'full-3d');
    // low, in the middle of a fight
    await pick(p, '[data-lowset=on]'); await now3(p, false); A(await p.locator('.kp-msvg, .kp-ground').count(), 'no drawn map'); await p.waitForTimeout(400);
    A.deepEqual(await moving(p), [], 'something still moves by itself'); await shot(p, 'low-flat');
    // each switch still works, and is remembered
    await p.locator('[data-d3=on]').click(); await now3(p, true); await p.evaluate(() => KSBDPlay.d3.view().loaded()); await p.waitForTimeout(700); await shot(p, 'low-3d');
    const attrs = await p.evaluate(() => KSBDPlay.d3.view().canvas.getContext('webgl2').getContextAttributes().antialias); A.equal(attrs, false, 'edges are smoothed');
    await p.reload(); await fight(p); await now3(p, true); A(await p.evaluate(() => document.documentElement.classList.contains('kp-plain')), 'forgotten');
    await p.locator('[data-d3=flat]').click(); await now3(p, false);
    A.equal(await p.locator('[data-diceset=on][aria-pressed=true]').count(), 0);
    // full again: as it was before
    await pick(p, '[data-lowset=off]'); await now3(p, true); A.equal(await p.evaluate(() => KSBDPlay.d3.view().canvas.getContext('webgl2').getContextAttributes().antialias), true);
    // over and over, and no picture is left behind
    for (let i = 0; i < 4; i++) { await pick(p, '[data-lowset=on]'); await now3(p, false); await pick(p, '[data-lowset=off]'); await now3(p, true); }
    A.equal(await p.locator('.kp-board canvas').count(), 1); A.equal(await p.evaluate(() => KSBDPlay.d3.view().canvas.getContext('webgl2').isContextLost()), false);

    // a slow device: frames 60 ms apart on an ordinary screen, then 400 ms apart
    for (const ms of [60, 400]) {
      const q = await open(); await q.addInitScript(ms => { let t = 0; const raf = window.requestAnimationFrame.bind(window); performance.now = (o => () => o() + t)(performance.now.bind(performance)); window.requestAnimationFrame = fn => raf(x => { t += window.lag ? ms : 0; fn(x); }); }, ms);
      await q.reload(); await fight(q); await now3(q, true); await q.evaluate(() => KSBDPlay.d3.view().loaded());
      const spin = () => q.evaluate(async ms => { const v = KSBDPlay.d3.view(); window.lag = true; v.around({ x: 400, y: 300 }, 1, 1, 0, (ms + 200) * 25); while (v.info().moving) await new Promise(r => setTimeout(r, 20)); window.lag = false; return v.info().sharp; }, ms);
      const s = await spin(); A(s < 1 && s >= 0.6, ms + ' ms frames leave it at ' + s);
      await spin(); const s2 = await spin(); A(s2 >= 0.6, 'too coarse: ' + s2); await shot(q, 'coarse-' + ms);
      await q.reload(); await fight(q); await now3(q, true); A.equal(await q.evaluate(() => KSBDPlay.d3.view().info().sharp), s2, 'forgotten by the next visit');
      await q.evaluate(() => { const v = JSON.parse(localStorage['ksbd-play-sharp']); v.at -= 8 * 864e5; localStorage['ksbd-play-sharp'] = JSON.stringify(v); });
      await q.reload(); await fight(q); await now3(q, true); A.equal(await q.evaluate(() => KSBDPlay.d3.view().info().sharp), 1, 'a week later it tries again'); await q.context().close();
    }
    A.deepEqual(errs, []); console.log('low: ok');
  } catch (e) { console.error(e, errs); process.exitCode = 1; }
  await b.close(); srv.close();
})();
