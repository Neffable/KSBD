// Moving around the battle map with a mouse: scroll or Zoom in, then drag.
// A click still steps, a hero still drags to a lit zone, and a drag never does either.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/map-drag.js /tmp/site [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

async function run(b, url, enc) {
  const app = url === '/app/', errs = [], p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } });
  p.on('pageerror', e => errs.push(e.stack));
  await p.goto('http://localhost:' + srv.address().port + url);
  await p.evaluate(enc => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc, speed: 0, ask: false, gm: '' }), enc);
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g.waiting && !g.busy; });
  if (await p.locator('[data-pick]').count()) await p.locator('[data-pick]').first().click();
  await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
  await p.locator('.kp-board').evaluate(e => e.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  const V = '(document.querySelector(".kpa-map") || document.querySelector(".kp-mapwrap"))';
  const at = () => p.evaluate(V + '; (v => [v.scrollLeft, v.scrollTop])(' + V + ')');
  const set = (x, y) => p.evaluate('(v => { v.scrollLeft = ' + x + '; v.scrollTop = ' + y + '; })(' + V + ')');
  const wide = () => p.evaluate(() => document.querySelector('.kp-board').getBoundingClientRect().width);
  const hero = () => p.evaluate(() => KSBDPlay.state().waiting.u.pos);
  const near = (a, b, why) => a.forEach((n, i) => A(Math.abs(n - b[i]) < 2, why + ': ' + a + ' not ' + b));
  // a point in view on a hex, lit or not, with nothing else around it
  const hex = lit => p.evaluate(([V, lit]) => {
    const r = eval(V).getBoundingClientRect(), ok = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.classList.contains('kp-hexp') && !!e.closest('.kp-reach') === lit ? e : null; };
    for (let y = Math.max(r.top, 0) + 120; y < Math.min(r.bottom, innerHeight) - 90; y += 8) for (let x = r.left + 120; x < r.right - 120; x += 8) {
      const e = ok(x, y); if (e && [[-10, 0], [10, 0], [0, -10], [0, 10]].every(d => ok(x + d[0], y + d[1]) === e)) return [x, y, +e.closest('.kp-col').dataset.col];
    }
  }, [V, lit]);
  const drag = async ([x, y], dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 5 }); };
  const mid = await p.evaluate(V + '; (r => [r.left + r.width / 2, (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2])(' + V + '.getBoundingClientRect())');

  // zoom in: the button on any map in the app, the wheel there too, Ctrl and wheel on the page
  // (the app's map opens zoomed in far enough to fill the window)
  if (app && await p.locator('.kp-zoomfit', { hasText: 'Whole map' }).count()) await p.locator('.kp-zoomfit').click();
  const w0 = await wide(); await p.mouse.move(...mid);
  if (app && enc === 'bridge') {
    await p.locator('.kp-zoomfit', { hasText: 'Zoom in' }).click(); A(await wide() > w0 * 1.1, 'Zoom in');
    await p.locator('.kp-zoomfit', { hasText: 'Whole map' }).click(); A(Math.abs(await wide() - w0) < 2, 'Whole map');
    await p.mouse.move(...mid); await p.mouse.wheel(0, -4); await p.waitForTimeout(60); A(await wide() > w0 * 1.01, 'a slow scroll zooms too');
  }
  if (!app) {
    const y = await p.evaluate(() => scrollY); await p.mouse.wheel(0, 40);
    await p.waitForFunction(y => scrollY !== y, y, { timeout: 5000 }); // the page scrolls, and the map stays as it was
    await p.waitForTimeout(300); A(Math.abs(await wide() - w0) < 1, 'plain scrolling zoomed the page\'s map');
    await p.keyboard.down('Control');
  }
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(60); }
  if (!app) await p.keyboard.up('Control');
  A(await wide() > w0 * 1.3, 'the wheel zooms');

  // drag the map, from bare hexes and from a lit one, without stepping there
  const home = await hero();
  for (const lit of [false, true]) {
    await set(150, 60); let h = await hex(lit);
    if (!h) { await set(60, 100); h = await hex(lit); }
    A(h, 'no hex to drag, lit ' + lit); const from = await at();
    await drag(h, -40, 30); near(await at(), [from[0] + 40, from[1] - 30], 'dragged');
    if (shots && lit) await p.screenshot({ path: path.join(shots, 'map-drag-' + (app ? enc : 'page') + '.png') });
    // a redraw half way (the computer's turn) keeps the drag going
    await p.evaluate(() => KSBDPlay._t.render()); await p.mouse.move(h[0] - 20, h[1] + 10); near(await at(), [from[0] + 20, from[1] - 10], 'after a redraw');
    // back where it began, over the same hex: still a drag, not a click
    await p.mouse.move(h[0], h[1]); await p.mouse.up(); near(await at(), from, 'back'); await p.waitForTimeout(80);
    A.equal(await hero(), home, 'a drag stepped'); A.equal(await p.locator('.kp-panning').count(), 0);
    await p.mouse.move(h[0] + 60, h[1] + 20); near(await at(), from, 'letting go ends it');
  }
  // dragging the hero moves the hero, not the map
  await p.evaluate(() => KSBDPlay._t.render());
  const tok = () => p.evaluate(() => { const u = KSBDPlay.state().waiting.u, e = document.querySelector('.kp-board .kp-tok.kp-drag[data-unit="' + u.id + '"] .kp-av'); e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const t = await tok(), to = await hex(true), there = await at(); A(to, 'no lit hex');
  await drag(t, to[0] - t[0], to[1] - t[1]); near(await at(), there, 'the map moved with the hero');
  await p.mouse.up(); await p.waitForTimeout(150); A.equal(await hero(), to[2], 'the hero should have moved');
  // and a plain click on a lit zone still steps
  await p.evaluate(() => KSBDPlay._t.render()); await tok(); const c = await hex(true);
  if (c) { await p.mouse.click(c[0], c[1]); await p.waitForTimeout(150); A.equal(await hero(), c[2], 'a click should step'); }
  A.deepEqual(errs, []); console.log(url, enc, 'ok', c ? '' : '(no second step to click)'); await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ignoreDefaultArgs: ['--hide-scrollbars'] });
  await Promise.all([run(b, '/app/', 'bridge'), run(b, '/app/', 'pursuers'), run(b, '/rules/play/', 'bridge')]);
  await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
