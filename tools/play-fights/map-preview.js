// The map builder's Preview in 3D: it shows the map as drawn so far, turns, zooms and moves by mouse, key and
// finger, goes back to the same tool and undo steps, shows later changes, leaves fights alone, and says so when 3D can't load.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/map-preview.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
const errs = [];
async function open(b, o, init) {
  const p = await b.newPage(o); p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(() => { window.KSBD_RELAY = ''; }); if (init) await p.addInitScript(init);
  await p.goto('http://localhost:' + srv.address().port + '/app/'); return p;
}
const edit = (p, id) => p.evaluate(id => { const M = KSBDPlay.maps; M.open({ id: 'm:' + id, name: 'My ' + id, map: M.clean(KSBDPlay.encounters.find(e => e.id === id).map) }); }, id);
const calm = async p => { await p.waitForFunction(() => { const v = KSBDPlay.d3.view(); return v && v.canvas.isConnected && !v.info().moving; }, null, { timeout: 60000 }); };
const cam = p => p.evaluate(() => KSBDPlay.d3.view().goal());
// every hex's middle, in the picture's own pixels
const seen = p => p.evaluate(() => { const v = KSBDPlay.d3.view(), c = v.canvas.getBoundingClientRect(), M = KSBDPlay.maps.all()[0].map; return { w: c.width, h: c.height, at: M.zones.map((z, i) => { const h = v.hex(i); return [h.reduce((a, q) => a + q.x, 0) / 6, h.reduce((a, q) => a + q.y, 0) / 6]; }) }; });
const whole = async p => { const s = await seen(p); s.at.forEach(([x, y]) => A(x > 0 && y > 40 && x < s.w && y < s.h, 'a hex is out of sight: ' + x + ',' + y)); return s; };

async function desk(b) {
  const p = await open(b, { viewport: { width: 1440, height: 850 } });
  await edit(p, 'prison'); await shot(p, 'desk-editor');
  const r = await p.locator('[data-do=look]').boundingBox(); A(r.y + r.height < 850, 'the button is off the screen');
  await p.locator('[data-tab=terrain]').click(); await p.locator('[data-do=look]').click(); await calm(p); await p.waitForTimeout(2500); await shot(p, 'desk-3d');
  await whole(p);
  const n = await p.evaluate(() => { const M = KSBDPlay.maps.all()[0].map; return M.pcs.concat(M.foes).every(id => !!KSBDPlay.d3.view().unit('start-' + id)); }); A(n, 'a start has no piece');
  let c = await cam(p); await p.locator('[data-turn="1"]').click(); await calm(p); A(Math.abs((await cam(p)).yaw - c.yaw) > 0.4);
  await p.keyboard.press('q'); await calm(p); A(Math.abs((await cam(p)).yaw - c.yaw) < 0.01);
  await p.mouse.move(700, 450); await p.mouse.wheel(0, -300); await calm(p); A((await cam(p)).dist < c.dist, 'the wheel zooms');
  const a = await cam(p); await p.mouse.down(); await p.mouse.move(600, 420, { steps: 4 }); await p.mouse.up(); await calm(p); const d = await cam(p); A(d.x > a.x && Math.abs(d.yaw - a.yaw) < 1e-6, 'a drag moves it');
  await p.mouse.down({ button: 'right' }); await p.mouse.move(700, 420, { steps: 4 }); await p.mouse.up({ button: 'right' }); await calm(p); A(Math.abs((await cam(p)).yaw - d.yaw) > 0.3, 'the right button turns it');
  await p.locator('[data-do=whole]').click(); await p.waitForTimeout(500); await calm(p); await whole(p);
  await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(300); await calm(p); await whole(p); await p.setViewportSize({ width: 1440, height: 850 }); await p.waitForTimeout(300);
  // back at the same tool; a change shows the next time
  await p.keyboard.press('Escape'); A(await p.locator('.kpm-board').isVisible()); A.equal(await p.locator('[data-tab=terrain].kp-on').count(), 1, 'the tool in hand is kept');
  await p.locator('[data-tab=ground]').click(); await p.locator('[data-tool=erase]').click();
  const zs = await p.evaluate(() => KSBDPlay.maps.all()[0].map.zones.map(z => z.h)); const cell = h => p.locator(`.kpm-cell[data-c="${h[0]}"][data-r="${h[1]}"]`);
  await cell(zs[0]).click(); await p.locator('[data-do=look]').click(); await calm(p); A.equal((await whole(p)).at.length, zs.length - 1);
  await p.locator('[data-do=draw]').click(); await p.locator('[data-do=undo]').click(); A.equal(await p.evaluate(() => KSBDPlay.maps.all()[0].map.zones.length), zs.length, 'undo still works');
  // the biggest map, with a hazard that starts later, a wall, and no starts yet
  await p.evaluate(() => { const M = KSBDPlay.maps, z = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) z.push({ id: 'h' + c + '_' + r, auto: 1, t: r === 4 ? 'water' : 'cobble', h: [c, r] }); z[22].feats = [{ type: 'hazard', name: 'Fire', dmg: 2, ev: 'fire', from: 3 }]; M.open({ id: 'm:big', name: 'Big', map: M.clean({ bg: 'sky', grid: [10, 8], zones: z, pcs: [], foes: [], cut: [['h3_1', 'h4_1']] }) }); });
  await shot(p, 'desk-editor-big');
  await p.locator('[data-do=look]').click(); await calm(p); await p.waitForTimeout(2500); await shot(p, 'desk-big'); await whole(p); A.match(await p.locator('.kpm-3dkey').innerText(), /Later hazards/);
  // no hexes, nothing to look at
  await p.locator('[data-do=draw]').click(); await p.evaluate(() => { const M = KSBDPlay.maps; M.open({ id: 'm:none', name: 'None', map: M.clean({ bg: 'wall', grid: [3, 3], zones: [{ id: 'a', t: 'stone', h: [0, 0] }] }) }); });
  await p.locator('[data-tool=erase]').click(); await cell([0, 0]).click(); A(await p.locator('[data-do=look]').isDisabled()); await p.locator('[data-do=undo]').click(); A(await p.locator('[data-do=look]').isEnabled());
  // a fight on the map that was just looked at has its own fighters and no pieces left over
  await edit(p, 'prison'); await p.locator('[data-do=look]').click(); await calm(p); await p.locator('[data-do=draw]').click(); await p.locator('[data-do=use]').click();
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc: 'prison', ask: false, speed: 0, map: 'm:prison', gm: '' }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy && KSBDPlay.d3.now; }, null, { timeout: 60000 }); await p.waitForTimeout(1500); await calm(p); await shot(p, 'desk-fight');
  const f = await p.evaluate(() => { const v = KSBDPlay.d3.view(), g = KSBDPlay.state(), o = v.canvas.getBoundingClientRect(); return { own: g.enc.map.own, all: g.units.filter(u => !u.gone).every(u => v.unit(u.id)), left: g.enc.map.pcs.concat(g.enc.map.foes).filter(id => v.unit('start-' + id)).length, tag: [...document.querySelectorAll('.kp-board .kp-tok[data-unit]')].every(t => { const r = t.getBoundingClientRect(), at = v.unit(t.dataset.unit); return Math.abs((r.left + r.right) / 2 - o.left - at.head.x) < 2; }) }; });
  A.deepEqual(f, { own: 1, all: true, left: 0, tag: true });
  await p.close();
}

async function phone(b) {
  const x = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await x.newPage(); p.on('pageerror', e => errs.push(e.stack));
  await p.goto('http://localhost:' + srv.address().port + '/app/'); await edit(p, 'alley');
  await p.locator('[data-do=look]').scrollIntoViewIfNeeded(); await shot(p, 'phone-editor');
  const top = await p.evaluate(() => document.querySelector('.kpa-scroll').scrollTop);
  await p.locator('[data-do=look]').tap(); await calm(p); await p.waitForTimeout(2500); await shot(p, 'phone-3d'); await whole(p);
  const s = await x.newCDPSession(p), t = (type, ps) => s.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map((q, id) => ({ x: q[0], y: q[1], id })) });
  const a = await cam(p); await t('touchStart', [[200, 400]]); for (let i = 1; i < 6; i++) await t('touchMove', [[200, 400 - i * 15]]); await t('touchEnd', []); await calm(p);
  const c = await cam(p); A(Math.hypot(c.x - a.x, c.z - a.z) > 0.3 && Math.abs(c.dist - a.dist) < 1e-6, 'a finger moves it');
  await t('touchStart', [[180, 400]]); await t('touchStart', [[180, 400], [220, 400]]); for (let i = 1; i < 6; i++) await t('touchMove', [[180 - i * 10, 400 - i * 6], [220 + i * 10, 400 + i * 6]]); await t('touchEnd', []); await calm(p);
  const d = await cam(p); A(d.dist < c.dist * 0.7 && Math.abs(d.yaw - c.yaw) > 0.2, 'two pinch and twist it');
  // losing the picture, as phones do in the background, brings it back
  await p.evaluate(() => KSBDPlay.d3.view().canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))); await p.waitForTimeout(600); await calm(p); await whole(p);
  await p.locator('[data-do=draw]').tap(); A(Math.abs(await p.evaluate(() => document.querySelector('.kpa-scroll').scrollTop) - top) < 3, 'back where the page was');
  // looking didn't turn 3D on for a phone's fights
  A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-map3d-touch')), null);
  await x.close();
}

async function without(b) {
  let p = await open(b, {}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k) { return /webgl/.test(k) ? null : g.apply(this, arguments); }; });
  await edit(p, 'alley'); await p.locator('[data-do=look]').click(); await p.waitForFunction(() => /can't show/.test(document.querySelector('.kpm-3dsay').textContent)); await p.locator('[data-do=draw]').click(); A.equal(await p.locator('[data-do=look]').count(), 0); await p.close();
  p = await open(b, {}); let shut = true; await p.route('**/play-map3d*.js*', r => shut ? r.abort() : r.continue());
  await edit(p, 'alley'); await p.locator('[data-do=look]').click(); await p.locator('[data-do=again]').waitFor(); shut = false; await p.locator('[data-do=again]').click(); await calm(p); await whole(p); await p.close();
  // the rules page has no 3D, so no button
  p = await b.newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.goto('http://localhost:' + srv.address().port + '/rules/play/'); await edit(p, 'alley'); A.equal(await p.locator('[data-do=look]').count(), 0); await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await desk(b); console.log('computer: passed'); await phone(b); console.log('phone: passed'); await without(b); console.log('without 3D: passed');
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('all map preview checks passed');
})().catch(e => { console.error(e, errs); process.exit(1); });
