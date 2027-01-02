// Battles in 3D (D3 in play.js, tools/map3d): every fight, arena floor and home-made map opens in 3D
// on a computer and draws something in every hex that has something in it; the board's hexes and tokens sit where the picture shows them however it's turned, taps, drags and pinches do what they should,
// the switch is remembered, a .glb loads, and without WebGL or the file the flat map is there.
// Phones and tablets open on the drawn map, with a button for it.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/map3d.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// a box as a .glb: 2 wide, 4 tall, 1 deep, standing off to one side
function glb() {
  const pos = [], idx = []; for (let i = 0; i < 8; i++) pos.push(5 + (i & 1) * 2, 3 + (i >> 1 & 1) * 4, (i >> 2) - 7);
  for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) idx.push(f[0], f[2], f[1], f[0], f[3], f[2]);
  const bin = Buffer.concat([Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Uint16Array(idx).buffer)]);
  let j = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.6, 0.3, 1] } }],
    buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 96 }, { buffer: 0, byteOffset: 96, byteLength: 72 }], accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [5, 3, -7], max: [7, 7, -6] }, { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' }] });
  while (j.length % 4) j += ' ';
  const h = Buffer.alloc(20), c = Buffer.alloc(8); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); c.writeUInt32LE(bin.length, 0); c.write('BIN\0', 4);
  return Buffer.concat([h, Buffer.from(j), c, bin]);
}
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; if (u === '/box.glb') { s.writeHead(200); return s.end(glb()); } let p = path.join(R, decodeURIComponent(u)); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);

async function open(b, o, init) {
  const errs = [], p = await b.newPage(o); p.on('pageerror', e => errs.push(e.stack)); p.errs = errs;
  await p.addInitScript(() => { window.KSBD_RELAY = ''; performance.setResourceTimingBufferSize(5000); /* the picker's pictures alone fill the usual 250 */ }); if (init) await p.addInitScript(init);
  await p.goto('http://localhost:' + srv.address().port + '/app/'); return p;
}
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
const start = async (p, enc = 'champion') => {
  await p.evaluate(enc => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc, ask: false, speed: 0, map: '', gm: '' }), enc);
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  if (await p.locator('[data-pick]').count()) await p.locator('[data-pick]').first().click();
  await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
};
const in3d = p => p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 30000 });
const calm = async p => { await p.evaluate(() => KSBDPlay.d3.view().loaded()); /* a model that comes late moves the names */ await p.waitForFunction(() => !KSBDPlay.d3.view().info().moving); await p.waitForTimeout(60); };
const cam = p => p.evaluate(() => KSBDPlay.d3.view().goal());
const pos = p => p.evaluate(() => KSBDPlay.state().waiting.u.pos);
// every hex in sight is tapped where it's drawn, and every badge is over its fighter's head
const lined = (p, why, least = 12) => p.evaluate(() => {
  const v = KSBDPlay.d3.view(), o = v.canvas.getBoundingClientRect(), g = KSBDPlay.state(), bad = []; let seen = 0;
  g.enc.Z.forEach(z => { const h = v.hex(z.i), x = o.left + h.reduce((a, q) => a + q.x, 0) / 6, y = o.top + h.reduce((a, q) => a + q.y, 0) / 6, e = document.elementsFromPoint(x, y).find(q => q.classList.contains('kp-hexp')); if (x < 5 || y < 60 || x > innerWidth - 5 || y > innerHeight - 5) return; if (e) { seen++; if (+e.closest('.kp-col').dataset.col !== z.i) bad.push(z.name + ' is ' + e.closest('.kp-col').dataset.col); } });
  g.units.filter(u => !u.gone).forEach(u => { const at = v.unit(u.id), a = document.querySelector('.kp-board .kp-tok[data-unit="' + u.id + '"]').getBoundingClientRect(); if (Math.abs((a.left + a.right) / 2 - o.left - at.head.x) > 2 || a.top - o.top > at.head.y || a.bottom - o.top < at.feet.y) bad.push(u.name + ' is out of place'); });
  return { seen, bad };
}).then(r => { A.deepEqual(r.bad, [], why); A(r.seen > least, why + ': only ' + r.seen + ' hexes in sight'); });
// a spot on a lit (or unlit) hex with nothing over it
const hex = (p, lit) => p.evaluate(lit => {
  for (const z of KSBDPlay.state().enc.Z) {
    const h = KSBDPlay.d3.view().hex(z.i), o = KSBDPlay.d3.view().canvas.getBoundingClientRect(), mx = h.reduce((a, q) => a + q.x, 0) / 6, my = h.reduce((a, q) => a + q.y, 0) / 6;
    for (const [i, k] of [[0, 0], [0, 0.5], [1, 0.5], [2, 0.5], [3, 0.5], [4, 0.5], [5, 0.5]]) { const x = o.left + mx + (h[i].x - mx) * k, y = o.top + my + (h[i].y - my) * k, e = document.elementFromPoint(x, y), c = e && e.classList.contains('kp-hexp') && e.closest('.kp-col'); if (c && +c.dataset.col === z.i && c.classList.contains('kp-reach') === lit) return { x, y, i: z.i }; }
  }
}, lit);

// a fighter is picked up by their body and follows the pointer: let go over a dark hex they go back, over a lit one they move there
async function carried(p, go, drop, least) {
  const from = await pos(p), grab = () => p.evaluate(() => { const t = document.querySelector('.kp-tok.kp-drag .kp-body3').getBoundingClientRect(); return [(t.left + t.right) / 2, (t.top + t.bottom) / 2]; });
  const feet = () => p.evaluate(() => { const v = KSBDPlay.d3.view(), o = v.canvas.getBoundingClientRect(), f = v.unit(KSBDPlay.state().waiting.u.id).feet; return [o.left + f.x, o.top + f.y]; });
  for (const lit of [false, true]) {
    const c = await cam(p), h = await hex(p, lit), home = await feet(); await go(await grab(), [h.x, h.y]); await p.waitForTimeout(150);
    const f = await feet(); A(Math.hypot(f[0] - h.x, f[1] - h.y) < 30, 'the model is not under the pointer: ' + f + ' / ' + h.x + ',' + h.y); A.deepEqual(await cam(p), c, 'the map moved instead'); A.equal(await p.locator('.kp-dropover').count(), lit ? 1 : 0);
    await shot(p, 'carried-' + (await p.evaluate(() => innerWidth)) + lit); await drop();
    if (lit) await p.waitForFunction(i => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.pos === i; }, h.i); else { await p.waitForTimeout(400); await calm(p); A.equal(await pos(p), from); const g = await feet(); A(Math.hypot(g[0] - home[0], g[1] - home[1]) < 2, 'not back in their hex'); }
    await calm(p); await lined(p, 'after a drop', least);
  }
}

async function desk(b) {
  const p = await open(b, { viewport: { width: 1440, height: 850 } });
  A.equal(await p.evaluate(() => !!window.KSBDMap3D), false, 'the 3D file is fetched before a fight');
  await start(p); await in3d(p); await calm(p); await lined(p, 'at the start'); await shot(p, 'desk');
  A.equal(await p.locator('.kp-ground').count(), 0, 'the drawn map is under the 3D one');
  // turned by the button, a key and the right mouse button
  let c = await cam(p); await p.locator('[data-d3=right]').click(); await calm(p); A(Math.abs((await cam(p)).yaw - c.yaw) > 0.4); await lined(p, 'turned');
  await p.keyboard.press('q'); await calm(p); A(Math.abs((await cam(p)).yaw - c.yaw) < 0.01, 'and back');
  const was = await pos(p); c = await cam(p);
  await p.mouse.move(600, 420); await p.mouse.down({ button: 'right' }); await p.mouse.move(400, 380, { steps: 5 }); await p.mouse.up({ button: 'right' }); await calm(p);
  let n = await cam(p); A(Math.abs(n.yaw - c.yaw) > 0.8 && n.pitch !== c.pitch, 'the right button turns it'); await lined(p, 'turned by hand'); await shot(p, 'desk-turned');
  // moved: what was under the mouse is still under it
  let h = await hex(p, true); await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + 90, h.y + 40, { steps: 5 }); await p.mouse.up(); await calm(p);
  A.equal(await p.evaluate(([x, y]) => +document.elementsFromPoint(x, y).find(e => e.classList.contains('kp-hexp')).closest('.kp-col').dataset.col, [h.x + 90, h.y + 40]), h.i, 'the ground moves with the mouse'); A.equal(await pos(p), was, 'a drag is not a step');
  c = await cam(p); await p.mouse.wheel(0, -200); await calm(p); A((await cam(p)).dist < c.dist - 0.5, 'the wheel zooms'); A.equal(await pos(p), was);
  await p.locator('[data-d3=back]').click(); await calm(p); await lined(p, 'back at the fight');
  // an unlit hex opens its card, a lit one is a step
  h = await hex(p, false); await p.mouse.click(h.x, h.y); A(await p.locator('.kp-pop').isVisible(), 'no card'); await p.keyboard.press('Escape'); await p.mouse.click(h.x, h.y);
  h = await hex(p, true); await p.mouse.click(h.x, h.y); await p.waitForFunction(i => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.pos === i; }, h.i); await calm(p); await lined(p, 'after a step');
  // the switch, both ways, remembered
  await p.locator('[data-d3=flat]').click(); await p.locator('.kp-msvg').waitFor(); A.equal(await p.evaluate(() => KSBDPlay.d3.now), false); await start(p); await p.waitForTimeout(300); A.equal(await p.evaluate(() => KSBDPlay.d3.now), false, 'flat is remembered');
  const zf = await p.locator('.kp-zoomfit').boundingBox(), sw = await p.locator('.kp-3dbar').boundingBox(); A(sw.y >= zf.y + zf.height, 'the switch covers Zoom in');
  await p.locator('[data-d3=on]').click(); await in3d(p); await calm(p); await lined(p, 'back in 3D');
  // drag the hero to a lit hex
  await carried(p, async (a, b) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 6 }); }, () => p.mouse.up());
  A.equal(await p.locator('.kp-board .kp-av').count(), 0, 'a round icon is on the map'); A(await p.locator('.kp-board .kp-tok .kp-tn').count() >= 3, 'names');
  // a crowd in one hex on the block, one of them up in the air, one down
  await p.evaluate(() => { const g = KSBDPlay.state(), at = g.enc.Z.find(z => /^Block/.test(z.name)).i; g.units.forEach((u, i) => { u.pos = at; if (i === 1) u.alt = 2; }); KSBDPlay._t.render(); }); await calm(p); await lined(p, 'in a crowd'); await shot(p, 'desk-crowd');
  A(await p.evaluate(() => { const v = KSBDPlay.d3.view(), g = KSBDPlay.state(), y = g.units.map(u => v.unit(u.id).at); return y.every(q => q[1] > 0.1) && y[1][1] > y[0][1] + 1 && new Set(y.map(q => q[0].toFixed(2) + q[2].toFixed(2))).size === y.length; }), 'they stand apart, on the block, and the flyer over them');
  // Mathra's and Gub's own models stand there, and they're only fetched here
  await p.waitForFunction(() => performance.getEntriesByType('resource').filter(r => /\.glb/.test(r.name)).length > 2); A.equal((await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /commander\.glb/.test(r.name) && r.transferSize > 1e5).length)), 1, 'no model');
  A.equal((await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /jagganoth\.glb/.test(r.name) && r.transferSize > 1e5).length)), 1, "no foe's model");
  // and nobody else's
  A.equal((await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.glb/.test(r.name)).length)), 3, 'a model nobody here wears was fetched');
  // the scene costs little to draw
  const i = await p.evaluate(() => { KSBDPlay.d3.view().draw(); return new Promise(r => setTimeout(() => r(KSBDPlay.d3.view().info()), 300)); }); A(i.calls < 120 && i.triangles < 150000, JSON.stringify(i)); A.equal(i.moving, false, 'it draws while nothing moves');
  // a model takes a stand-in's place, resized and on the ground
  const m = await p.evaluate(async () => { const v = KSBDMap3D.create({ models: { nobody: '/missing.glb', hero: '/box.glb' }, onLost() {}, onFrame() {} }); document.body.appendChild(v.canvas); v.size(300, 300); v.setPlace({ key: 'x', w: 3, h: 3, bg: 'water', pit: false, own: false, grid: [1, 1], odd: 0, walls: [], zones: [{ i: 0, x: 1, z: 1, t: 'stone', name: 'Broken pillar', prop: '', high: false }] }); v.setLive([{ i: 0, prop: '', feats: [] }]); v.setUnits([{ id: 'a', zone: 0, side: 'pc', up: 0, color: '#fff', size: 1, bodies: 0, down: false, looks: ['nobody', 'hero'], ring: '' }], 0); await v.loaded(); await v.loaded();
    v.look({ x: 1, z: 1, dist: 6, yaw: 0, pitch: 0.6 }, 0); await new Promise(r => setTimeout(r, 300)); const at = v.unit('a'), c = document.createElement('canvas'); c.width = c.height = 300; v.draw(); await new Promise(r => requestAnimationFrame(() => { c.getContext('2d').drawImage(v.canvas, 0, 0, 300, 300); r(); })); const d = c.getContext('2d').getImageData(Math.round(at.chest.x), Math.round(at.chest.y), 1, 1).data; v.canvas.remove(); return [...d]; });
  A(m[1] > m[0] && m[1] > m[2], 'the model is not there: ' + m);
  A.deepEqual(p.errs, []); await p.close();
}

// a computer with a touch screen: fingers work there too
async function touch(b) {
  const p = await open(b, { viewport: { width: 390, height: 800 }, hasTouch: true }, () => { const m = window.matchMedia; window.matchMedia = q => (/pointer: fine/.test(q) ? { matches: true } : m.call(window, q)); }), t = await p.context().newCDPSession(p);
  const send = (type, pts) => t.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await start(p); await in3d(p); await calm(p); await lined(p, 'touch'); await shot(p, 'touch');
  const was = await pos(p), before = await cam(p); let h = await hex(p, true);
  await send('touchStart', [[h.x, h.y]]); for (let k = 1; k < 6; k++) await send('touchMove', [[h.x + 10 * k, h.y - 12 * k]]); await send('touchEnd', []); await calm(p);
  A.notDeepEqual(await cam(p), before, 'a finger moves it'); A.equal(await pos(p), was, 'and is not a step'); await lined(p, 'touch, moved');
  const c = await cam(p); await send('touchStart', [[150, 330], [250, 330]]); for (let k = 1; k < 9; k++) { const a = k * 0.07, r = 50 + k * 5; await send('touchMove', [[200 - Math.cos(a) * r, 330 - Math.sin(a) * r], [200 + Math.cos(a) * r, 330 + Math.sin(a) * r]]); } await send('touchEnd', []); await calm(p);
  const n = await cam(p); A(n.dist < c.dist * 0.75, 'a pinch zooms'); A(Math.abs(n.yaw - c.yaw) > 0.4, 'a twist turns'); A.equal(await p.evaluate(() => visualViewport.scale), 1, 'the page zoomed'); await shot(p, 'touch-twisted');
  A.equal(await pos(p), was); await p.locator('[data-d3=back]').tap(); await calm(p); await p.waitForTimeout(100);
  h = await hex(p, true); await p.touchscreen.tap(h.x, h.y); await p.waitForFunction(i => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.pos === i; }, h.i); await calm(p); await lined(p, 'touch, after a step');
  if (await p.locator('[data-d3=back]').count()) { await p.locator('[data-d3=back]').tap(); await calm(p); }
  await start(p); await in3d(p); await calm(p); let last;
  await carried(p, async (a, b) => { await send('touchStart', [a]); for (let k = 1; k < 7; k++) await send('touchMove', [last = [a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6]]); }, () => send('touchEnd', []));
  A.deepEqual(p.errs, []); await p.close();
}

// phones and tablets open on the drawn map and fetch nothing of the 3D one until its button is pressed, even where a
// mouse's choice was kept; then fingers work it, the choice is remembered, and Flat map goes back
async function phone(b) {
  for (const [n, o] of [['phone', devices['iPhone 13']], ['phone on its side', devices['iPhone 13 landscape']], ['tablet', devices['iPad Pro 11 landscape']]]) {
    const { defaultBrowserType, ...set } = o, p = await open(b, set, () => { try { localStorage.setItem('ksbd-play-map3d', 'on'); } catch (e) { /* none */ } }), t = await p.context().newCDPSession(p);
    const send = (type, pts) => t.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await start(p); await p.locator('.kp-msvg').waitFor(); A.deepEqual(await p.evaluate(() => [KSBDPlay.d3.now, !!window.KSBDMap3D]), [false, false], n); A(await p.locator('.kp-board .kp-tok .kp-av').count() >= 3, n + ': the tokens'); await shot(p, n + '-flat');
    A.equal(await p.locator('[data-d3]').count(), 1, n + ': one button'); await p.locator('[data-d3=on]').tap(); await in3d(p); await p.evaluate(() => KSBDPlay.d3.view().loaded()); await calm(p); await lined(p, n, 3); await shot(p, n);
    // the buttons keep to the map, and nobody's name is off it
    const out = await p.evaluate(() => { const m = document.querySelector('.kpa-map').getBoundingClientRect(), bad = []; document.querySelectorAll('.kp-3dbar button').forEach(q => { const r = q.getBoundingClientRect(); if (r.left < m.left || r.right > m.right + 1 || r.top < m.top || r.bottom > m.bottom || r.height < 30) bad.push(q.textContent); }); return bad; }); A.deepEqual(out, [], n + ': buttons');
    // one finger moves it, two pinch and twist it, a tap on a lit hex is a step, and the hero can be dragged to one
    const was = await pos(p), m = await p.evaluate(() => { const r = document.querySelector('.kpa-map').getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; });
    let c = await cam(p), h = await hex(p, true); await send('touchStart', [[h.x, h.y]]); for (let k = 1; k < 6; k++) await send('touchMove', [[h.x + 8 * k, h.y + 5 * k]]); await send('touchEnd', []); await calm(p); A.notDeepEqual(await cam(p), c, n + ': a finger moves it');
    c = await cam(p); const two = (r, a) => [[m[0] - Math.cos(a) * r, m[1] - Math.sin(a) * r], [m[0] + Math.cos(a) * r, m[1] + Math.sin(a) * r]];
    await send('touchStart', two(40, 0)); for (let k = 1; k < 8; k++) await send('touchMove', two(40 + k * 4, k * 0.07)); await send('touchEnd', []); await calm(p);
    const q = await cam(p); A(q.dist < c.dist * 0.8 && Math.abs(q.yaw - c.yaw) > 0.3, n + ': a pinch zooms and a twist turns'); A.equal(await p.evaluate(() => visualViewport.scale), 1, n + ': the page zoomed'); A.equal(await pos(p), was, n + ': not a step');
    await p.locator('[data-d3=back]').tap(); await calm(p); await p.waitForTimeout(100);
    h = await hex(p, true); await p.touchscreen.tap(h.x, h.y); await p.waitForFunction(i => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.pos === i; }, h.i); await calm(p);
    await start(p); await in3d(p); await calm(p); let last;
    await carried(p, async (a, z) => { await send('touchStart', [a]); for (let k = 1; k < 7; k++) await send('touchMove', [last = [a[0] + (z[0] - a[0]) * k / 6, a[1] + (z[1] - a[1]) * k / 6]]); }, () => send('touchEnd', []), 3);
    // an app left in the background loses its picture: the drawn map is there, then the 3D one again
    await p.evaluate(() => KSBDPlay.d3.view().canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await p.waitForFunction(() => !KSBDPlay.d3.now); await p.locator('.kp-msvg').waitFor(); await in3d(p); await p.evaluate(() => KSBDPlay.d3.view().loaded()); await calm(p); await lined(p, n + ', made again', 3); await shot(p, n + '-again');
    await p.locator('[data-d3=flat]').tap(); await p.locator('.kp-msvg').waitFor(); await start(p); A.equal(await p.evaluate(() => KSBDPlay.d3.now), false, n + ': flat is remembered');
    A.deepEqual(p.errs, []); await p.close();
  }
}

// a whole fight played by the computer in 3D, with attacks, falls and dice
async function fight(b) {
  const p = await open(b, { viewport: { width: 1000, height: 700 } });
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'ai', monk: 'ai', white: 'ai' }, enc: 'champion', ask: false, speed: 3, map: '' })); await in3d(p);
  await p.waitForFunction(() => KSBDPlay.state().round > 1, null, { timeout: 50000 }); await shot(p, 'fight');
  await p.evaluate(() => { KSBDPlay.ui.setup.speed = 0; }); await p.waitForFunction(() => KSBDPlay.state().over, null, { timeout: 50000 }); A.deepEqual(p.errs, []); await p.close();
}

// every map there is, turned to all four sides: nothing breaks, the hexes line up, and it stays cheap to draw
async function every(b) {
  const p = await open(b, { viewport: { width: 1200, height: 800 } }), last = async () => { A.deepEqual(p.errs, []); };
  const ids = await p.evaluate(() => {
    const P = KSBDPlay, add = (id, map) => { const e = P.maps.withMap(P.encounters.find(x => x.id === 'bridge'), id, { name: id, map: P.maps.clean(map) }); e.id = id; P.encounters.push(e); }, ids = P.encounters.map(e => e.id);
    for (let i = 0; i < P.campaigns.arena.floors.length; i++) { add('floor' + i, P.campaigns.arena.floor(i)); ids.push('floor' + i); }
    // a map with every prop, ground and danger of the map builder on it, and walls between hexes
    const props = ['stair', 'rubbish', 'lamp', 'edge', 'booth', 'railing', 'door', 'hooks', 'stall', 'crowd', 'tree', 'tent', 'shrine', 'hand', 'face', 'smoke'], ground = ['cobble', 'plank', 'tile', 'stone', 'straw', 'mud', 'ash', 'blood', 'roof'];
    for (const bg of ['wall', 'roof', 'water', 'sky', 'mist']) {
      const zones = []; for (let n = 0; n < 24; n++) if (n !== 16) zones.push(Object.assign({ id: 'h' + n, name: '', h: [n % 6, n / 6 | 0], t: ({ 17: 'water', 18: 'void', 19: 'mist' })[n] || ground[n % 9] }, n < 16 ? { prop: props[n] } : n === 22 ? { feats: [{ type: 'hazard', name: 'Fire', dmg: 2 }] } : n === 23 ? { feats: [{ type: 'high', name: 'High ground' }] } : {}));
      add('own-' + bg, { bg, grid: [6, 4], zones, pcs: ['h6', 'h12'], foes: ['h10', 'h11'], cut: [['h7', 'h8'], ['h8', 'h14']] }); ids.push('own-' + bg);
    }
    return ids;
  });
  A(ids.length >= 20, 'only ' + ids.length + ' maps');
  for (const id of ids) {
    await p.evaluate(enc => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc, ask: false, speed: 0, map: '', gm: '' }), id); await in3d(p); await calm(p);
    // it opens with everyone clear of the panels
    const under = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), top = q('.kpa-main').top, right = q('.kpa-side').left, log = document.querySelector('.kpa-log') && q('.kpa-log'), out = []; document.querySelectorAll('.kp-board .kp-tok').forEach(t => { const r = t.querySelector('.kp-body3').getBoundingClientRect(); if (r.top < top - 3 || r.right > right + 3 || r.left < -3 || r.bottom > innerHeight + 3 || log && r.left < log.right - 3 && r.bottom > log.top + 3) out.push(t.dataset.unit); }); return out; });
    A.deepEqual(under, [], id + ' opens with someone under a panel');
    for (const yaw of [0, 1.6, 3.1, 4.7]) {
      await p.evaluate(yaw => { const v = KSBDPlay.d3.view(), g = v.goal(); v.look(Object.assign({}, g, { yaw }), 0); }, yaw); await calm(p); await lined(p, id + ' turned ' + yaw, 4);
    }
    const i = await p.evaluate(() => { KSBDPlay.d3.view().draw(); return new Promise(r => setTimeout(() => r(KSBDPlay.d3.view().info()), 150)); }); A(i.calls < 130 && i.triangles < 180000, id + ' costs too much: ' + JSON.stringify(i)); await last();
  }
  await p.close();
}

// long names in a crowd: each is shown whole, and none lies over another
async function names(b) {
  for (const o of [{ viewport: { width: 1440, height: 850 } }, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }]) {
    const p = await open(b, o, () => { localStorage.setItem('ksbd-play-map3d-touch', 'on'); });
    const long = ['penitent-labour-brigade', 'judge-of-the-heretic-s-court', 'twenty-five-purities-monk', 'night-district-pit-champion', 'eye-revealed-acolytes', 'kiine-shapeshifter'];
    await p.evaluate(f => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me', white: 'me' }, enc: 'fb', fb: { foes: f, map: 'champion', lvl: 'standard' }, ask: false, speed: 0, map: '' }), long.map(k => [k, 1])); await in3d(p); await calm(p);
    const bad = await p.evaluate(() => {
      const all = [...document.querySelectorAll('.kp-board .kp-tag3')].map(t => { const g = document.createRange(), n = t.querySelector('.kp-tn'); g.selectNodeContents(n); return { n, name: KSBDPlay.state().units.find(u => u.id === t.closest('.kp-tok').dataset.unit).name, lines: [...g.getClientRects()].filter(r => r.width) }; }), out = [];
      all.forEach((a, i) => {
        if (!a.n.textContent.startsWith(a.name) || a.n.scrollWidth > a.n.clientWidth + 1 || a.n.scrollHeight > a.n.clientHeight + 2 || getComputedStyle(a.n).webkitLineClamp !== 'none') out.push('cut: ' + a.name);
        all.slice(i + 1).forEach(c => { if (a.lines.some(r => c.lines.some(q => r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 2 && r.bottom > q.top + 2))) out.push(a.name + ' over ' + c.name); });
      });
      return out.concat(all.length === 9 ? [] : ['only ' + all.length + ' names']);
    });
    A.deepEqual(bad, []); await shot(p, 'names-' + o.viewport.width); A.deepEqual(p.errs, []); await p.close();
  }
}

// up to six in one hex, mobs and a Legend among them: nobody's base lies on another's, and all of them are in the hex
async function crowds(b) {
  const p = await open(b, { viewport: { width: 1200, height: 800 } });
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me', white: 'me' }, enc: 'fb', fb: { foes: [['jagganoth', 1], ['the-widow', 1], ['bone-worms', 1], ['penitent-labour-brigade', 1], ['oscar', 1]], map: 'champion', lvl: 'standard' }, ask: false, speed: 0, map: '' })); await in3d(p); await calm(p);
  const alone = {};
  for (const [n, crowd] of [[1, ['cutter']], [2, ['cutter', 'bone-worms']], [2, ['jagganoth', 'the-widow']], [3, ['bone-worms', 'penitent-labour-brigade', 'oscar']], [3, ['cutter', 'jagganoth', 'the-widow']], [4, ['cutter', 'monk', 'bone-worms', 'oscar']], [5, ['jagganoth', 'the-widow', 'bone-worms', 'penitent-labour-brigade', 'oscar']], [6, ['cutter', 'monk', 'white', 'bone-worms', 'the-widow', 'oscar']]]) {
    const got = await p.evaluate(crowd => {
      const g = KSBDPlay.state(), z = g.enc.Z.findIndex(o => o.name === 'Sand C2'), here = g.units.filter(u => crowd.includes(u.key)); if (z < 0 || here.length !== crowd.length) return 'who? ' + here.length;
      g.units.forEach(u => { u.pos = here.includes(u) ? z : g.enc.Z.length - 1; }); KSBDPlay.d3.attach();
      const v = KSBDPlay.d3.view(), m = v.middle(z); return here.map(u => { const a = v.unit(u.id, true), mob = u.kind === 'mob'; return { name: u.name, x: a.at[0] - m[0], z: a.at[2] - m[2], r: 0.17 * (mob ? 1.5 : 1) * a.tall / (mob ? 0.36 : 0.55) }; });
    }, crowd);
    A(Array.isArray(got), got); A.equal(got.length, n);
    got.forEach((a, i) => { A(Math.hypot(a.x, a.z) + a.r < 0.53, n + ' in a hex: ' + a.name + ' stands over the edge'); got.slice(i + 1).forEach(c => A(Math.hypot(a.x - c.x, a.z - c.z) > (a.r + c.r) * 0.97, n + ' in a hex: ' + a.name + ' and ' + c.name + ' overlap')); });
    const me = got.find(a => a.name === 'Mathra'); if (me) alone[n] = me.r;
  }
  A(alone[1] > alone[2] && alone[2] > alone[4] && alone[6] > alone[1] * 0.4, 'sizes: ' + JSON.stringify(alone)); A.deepEqual(p.errs, []); await p.close();
}

// a Hunter's beast is a hound of its own on the map, in 3D and drawn: it follows u.pet, its blows are seen to come from it, and a tap on it is a tap on its hex
async function beast(b) {
  const p = await open(b, { viewport: { width: 1440, height: 850 } });
  await p.evaluate(() => KSBDPlay.setup({ party: { hunter: 'me', cutter: 'ai' }, enc: 'champion', ask: false, speed: 0, map: '', gm: '' }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }); if (await p.locator('[data-pick]').count()) await p.locator('[data-pick]').first().click();
  await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; }); await in3d(p); await p.evaluate(() => KSBDPlay.d3.view().loaded()); await calm(p); await lined(p, 'with a beast');
  A.equal(await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /hound\.glb/.test(r.name) && r.transferSize > 1e5).length), 1, 'no hound');
  const stands = () => p.evaluate(() => {
    const g = KSBDPlay.state(), u = g.units.find(x => x.pet), v = KSBDPlay.d3.view(), id = 'pet:' + u.id, at = v.unit(id), m = v.middle(u.pet.c), all = document.querySelectorAll('.kp-pet'), r = all[0].getBoundingClientRect(), o = v.canvas.getBoundingClientRect();
    return { n: all.length, hex: +all[0].closest('.kp-col').dataset.col === u.pet.c, off: Math.hypot(at.at[0] - m[0], at.at[2] - m[2]) < 0.5, over: Math.abs((r.left + r.right) / 2 - o.left - at.head.x) < 2 && r.top - o.top < at.head.y, apart: g.units.every(x => { const a = v.unit(x.id); return !a || Math.hypot(a.at[0] - at.at[0], a.at[2] - at.at[2]) > 0.2; }) };
  }), good = { n: 1, hex: true, off: true, over: true, apart: true };
  A.deepEqual(await stands(), good, 'beside its Hunter');
  await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.pet), f = g.units.find(x => x.side === 'foe'); u.pet.c = f.pos; u.F = 6; KSBDPlay._t.render(); }); await calm(p); A.deepEqual(await stands(), good, 'beside a foe'); await shot(p, 'beast');
  // its Strike: with the action aimed, a tap on the hound is a tap on the only foe there
  await p.evaluate(() => { KSBDPlay.ui.setup.speed = 1; });
  await p.evaluate(() => { const o = new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('kp-fx-line')) (window.lines = window.lines || []).push([parseFloat(n.style.left), parseFloat(n.style.top)]); }))); o.observe(document.body, { childList: true, subtree: true }); });
  const from = await p.evaluate(() => { const u = KSBDPlay.state().units.find(x => x.pet), a = KSBDPlay.d3.spot('pet:' + u.id); return [a.x, a.y]; });
  await p.locator('[data-act="Beast Strike"]').first().click(); await p.locator('.kp-pet .kp-body3').click();
  const go = p.locator('[data-go], .kpa-pend button', { hasText: /Strike|Go|Do it|Confirm/ }).first(); if (await go.count()) await go.click();
  await p.waitForFunction(() => window.lines && window.lines.length, null, { timeout: 10000 }); const l = (await p.evaluate(() => window.lines))[0]; A(Math.hypot(l[0] - from[0], l[1] - from[1]) < 40, 'the blow comes from ' + l + ', the beast is at ' + from);
  await p.locator('[data-d3=flat]').click(); await p.locator('.kp-msvg').waitFor(); A(await p.evaluate(() => { const i = document.querySelector('.kp-pet img'); return i.decode().then(() => i.naturalWidth > 0); }), 'its picture on the drawn map'); await shot(p, 'beast-flat');
  A.deepEqual(p.errs, []); await p.close();
}

async function without(b) {
  const q = await open(b, { viewport: { width: 1200, height: 800 } }, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k) { return /webgl/.test(k) ? null : g.apply(this, arguments); }; });
  await start(q); await q.waitForFunction(() => !KSBDPlay.d3.can(KSBDPlay.state().enc)); await q.locator('.kp-msvg').waitFor(); A.equal(await q.locator('.kp-3dbar').count(), 0, 'no WebGL'); A.deepEqual(q.errs, []); await q.close();
  // the file doesn't come: the drawn map stays, and the button tries again
  const f = await open(b, { viewport: { width: 1200, height: 800 } }); await f.route('**/play-map3d.js*', r => r.abort());
  await start(f); await f.locator('[data-d3=on]', { hasText: 'Try again' }).waitFor(); await f.locator('.kp-msvg').waitFor(); await f.unroute('**/play-map3d.js*'); await f.locator('[data-d3=on]').click(); await in3d(f); A.deepEqual(f.errs, []); await f.close();
  // the graphics card gives out in the middle of a fight: it comes back twice, then only when asked
  const l = await open(b, { viewport: { width: 1200, height: 800 } }); await start(l);
  for (let k = 0; k < 3; k++) { await in3d(l); await calm(l); await l.evaluate(() => KSBDPlay.d3.view().canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await l.waitForFunction(() => !KSBDPlay.d3.now); await l.locator('.kp-msvg').waitFor(); }
  await l.waitForTimeout(900); A.equal(await l.evaluate(() => KSBDPlay.d3.now), false, 'it keeps trying'); await l.locator('[data-d3=on]').click(); await in3d(l); await calm(l); await lined(l, 'asked for again'); A.deepEqual(l.errs, []); await l.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), only = process.env.ONLY;
  const r = await Promise.allSettled(Object.entries({ desk, touch, phone, fight, every, names, crowds, beast, without }).filter(([k]) => !only || only === k).map(([k, f]) => f(b).catch(e => { throw new Error(k + ': ' + e.stack); })));
  await b.close(); srv.close(); const bad = r.filter(x => x.reason); bad.forEach(x => console.error(x.reason.message)); if (bad.length) process.exit(1); console.log('map3d: ok');
})();
