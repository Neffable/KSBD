// The flat map and the 3D one are the same way round, so switching between them in the app
// doesn't turn the fight: phones of two heights, one on its side, and an upright tablet.
// The rules page, which has no 3D, still lays its map on its side on a phone.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/same-way.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], base = 'http://localhost:' + srv.address().port;
  const open = async (dev, viewport, url) => {
    const o = { ...devices[dev], deviceScaleFactor: 1 }; delete o.defaultBrowserType; if (viewport) o.viewport = viewport;
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto(base + url);
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0 }));
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
    return p;
  };
  // where the map's right and its near edge point on the screen
  const flat = p => p.evaluate(() => {
    const Z = KSBDPlay.state().enc.Z, by = k => Z.slice().sort((a, b) => a[k] - b[k]), at = z => { const q = document.querySelector('.kp-dz[data-col="' + z.i + '"]').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; };
    const go = k => { const s = by(k), a = at(s[0]), z = at(s[s.length - 1]); return [z[0] - a[0], z[1] - a[1]]; };
    return { right: go('cx'), near: go('cy') };
  });
  const upright = (d, what) => { A.ok(d.right[0] > Math.abs(d.right[1]) * 1.5, what + ': the map is turned ' + d.right); A.ok(d.near[1] > 0, what + ': the map is flipped'); };
  for (const [name, dev, vp] of [['phone', 'iPhone 14'], ['tall phone', 'iPhone 14', { width: 390, height: 844 }], ['phone on its side', 'iPhone 14 landscape'], ['tablet', 'iPad Mini']]) {
    const p = await open(dev, vp, '/app/'), shot = n => SHOTS && p.screenshot({ path: path.join(SHOTS, 'same-way-' + name.replace(/ /g, '-') + '-' + n + '.png') });
    upright(await flat(p), name + ', flat'); await shot('flat');
    await p.locator('[data-d3=on]').tap(); await p.waitForSelector('.kpa-map.kp-in3d', { timeout: 60000 });
    A.equal(await p.evaluate(() => KSBDPlay.d3.view().goal().yaw), 0, name + ': 3D opens turned'); if (SHOTS) await p.waitForTimeout(3000); await shot('3d');
    await p.locator('[data-d3]:has-text("Flat map")').tap(); await p.waitForSelector('.kpa-map:not(.kp-in3d)'); upright(await flat(p), name + ', flat again');
    console.log('ok:', name); await p.context().close();
  }
  const p = await open('iPhone 14', null, '/rules/play/'); A.ok(await p.locator('.kp-board.kp-port').count(), 'the rules page turns its map on a phone');
  A.deepEqual(errs, []); console.log('all ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
