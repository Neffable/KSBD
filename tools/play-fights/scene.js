// The inked maps (docs/assets/play-scene.js): every map and arena floor is painted, a redraw
// keeps the painting, a fire that breaks out changes it, and without a worker the old drawing is there.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/scene.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const ENCS = ['alley', 'bridge', 'hollows', 'praman', 'oscar', 'nightout', 'pearl', 'prison', 'pursuers', 'hell71'];

async function open(b, o, init) {
  const errs = [], p = await b.newPage(Object.assign({ deviceScaleFactor: 1 }, o)); p.on('pageerror', e => errs.push(e.stack)); p.errs = errs;
  await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); if (init) await p.addInitScript(init);
  await p.goto('http://localhost:' + srv.address().port + '/app/'); return p;
}
const start = async (p, enc) => { await p.evaluate(enc => KSBDPlay.setup({ party: { cutter: 'me' }, enc, ask: false, speed: 0, map: '' }), enc); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }); };
// painted down to the last corner, in many colours
const painted = p => p.waitForFunction(() => { const cs = [...document.querySelectorAll('.kp-board .kp-ground')]; return cs.length === 2 && cs.every(c => c.width && c.getContext('2d').getImageData(c.width - 1, c.height - 1, 1, 1).data[3] === 255); }, null, { timeout: 40000 });
const look = p => p.evaluate(() => { const c = [...document.querySelectorAll('.kp-board .kp-ground')].pop(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); let sum = 0; for (let i = 0; i < d.length; i += 4 * 997) { s.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); sum = (sum * 31 + d[i] + d[i + 1]) % 1e9; } return { colours: s.size, sum }; });

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all([[1440, 850], [390, 800]].map(async ([w, h]) => {
    const p = await open(b, { viewport: { width: w, height: h } });
    for (const enc of ENCS) {
      await start(p, enc); await painted(p); const v = await look(p); A.ok(v.colours > 12, enc + ' at ' + w + ': only ' + v.colours + ' colours');
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, enc + '-' + w + '.png') }); }
      // a redraw puts the same painting back
      A.deepEqual(await p.evaluate(() => { const c = document.querySelector('.kp-ground'); KSBDPlay._t.render(); return [document.querySelector('.kp-ground') === c, document.querySelectorAll('.kp-ground').length]; }), [true, 2], enc + ' at ' + w + ': painted again on a redraw');
    }
    // the bins catch fire in round 4
    await start(p, 'alley'); await painted(p); const was = await look(p);
    await p.evaluate(() => { KSBDPlay.state().round = 4; KSBDPlay._t.render(); });
    A.ok(await p.locator('.kp-ground').count() === 4, 'the old painting stays until the new one is done'); await painted(p); A.notEqual((await look(p)).sum, was.sum, 'the fire is not painted');
    await p.evaluate(() => { KSBDPlay.state().round = 1; KSBDPlay._t.render(); }); A.equal((await look(p)).sum, was.sum, 'and back');
    A.deepEqual(p.errs, []); await p.close();
  }));
  // no worker: the drawing it had before
  const q = await open(b, { viewport: { width: 1200, height: 800 } }, () => { delete window.Worker; }); await start(q, 'bridge');
  A.equal(await q.locator('.kp-ground').count(), 0); A.ok(await q.locator('.kp-msvg polygon[fill^="url"]').count() > 10, 'nothing drawn without a worker'); A.deepEqual(q.errs, []);
  // one that fails to load
  const f = await open(b, { viewport: { width: 1200, height: 800 } }, () => { const W = window.Worker; window.Worker = function () { return new W('/nothing-here.js'); }; }); await start(f, 'bridge');
  await f.locator('.kp-msvg polygon[fill^="url"]').first().waitFor({ state: 'attached' }); A.deepEqual(f.errs, []);
  await b.close(); srv.close(); console.log('scene: ok');
})().catch(e => { console.error(e); process.exit(1); });
