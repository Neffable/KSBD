// The burning Wheel behind the app's title screen: it turns, it waits on its side,
// with no message, until a press tips it over, and it holds still with motion off or on Low graphics.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/wheel.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const U = 'http://localhost:' + srv.address().port + '/app/', errs = [], free = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), strict = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const open = async (b, o, low) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(low => { window.KSBD_RELAY = ''; if (low) localStorage.setItem('ksbd-play-low', 'on'); }, low); p.setDefaultTimeout(8000); await p.goto(U, { waitUntil: 'commit' });
    // Playwright's own look at a page counts as a press to the browser, so these look through the debugger
    const cdp = await c.newCDPSession(p); p.see = async e => (await cdp.send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
    return p; };
  const pic = p => p.see("document.querySelector('.kg-wheel').toDataURL()"), moves = async p => { const a = await pic(p); await p.waitForTimeout(500); return a !== await pic(p); };
  const shot = (p, n) => SHOTS && p.screenshot({ path: path.join(SHOTS, 'wheel-' + n + '.png') });
  const W = { viewport: { width: 1440, height: 900 } }, M = { viewport: { width: 390, height: 844 } };
  await Promise.all([
    (async () => { // a press opens it, and the menu can be used at once
      for (const [n, o] of [['wide', W], ['phone', M]]) {
        const p = await open(strict, o); while (!await p.see("!!document.querySelector('.kg-begin')")) await new Promise(r => setTimeout(r, 30));
        A.equal(await p.see("document.querySelector('.kg-begin').textContent + getComputedStyle(document.querySelector('.kg-items')).visibility"), 'hidden', 'no menu and no message yet'); A.ok(await moves(p)); await p.waitForTimeout(3000); A.ok(await p.see("!!document.querySelector('.kg-gate')"), 'it goes on waiting'); await shot(p, n + '-side');
        await p.mouse.click(60, 400); await p.waitForSelector('.kg-title:not(.kg-gate)'); await p.waitForTimeout(900); await shot(p, n + '-tipping'); await p.waitForTimeout(2600); await shot(p, n + '-open'); A.ok(await moves(p));
        await p.click('[data-game=learn]'); await p.click('[data-intro=skip]'); A.ok(await p.locator('[data-coach=start]').count()); A.equal(await p.locator('.kg-wheel').count(), 1);
      }
    })(),
    (async () => { const p = await open(free, W); await p.waitForTimeout(3300); A.ok(await moves(p), 'it turns'); })(),
    (async () => { const p = await open(strict, { ...W, reducedMotion: 'reduce' }); await p.waitForTimeout(1500); A.ok(!await moves(p), 'motion off: the side view holds still'); await p.mouse.click(60, 400); await p.waitForTimeout(700); await shot(p, 'still'); A.ok(!await moves(p), 'motion off: the Wheel holds still'); })(),
    (async () => { const p = await open(free, W, true); await p.waitForTimeout(2200); A.ok(await p.evaluate(() => document.documentElement.classList.contains('kp-plain')), 'Low graphics is on'); A.ok(!await moves(p), 'Low graphics: it holds still'); })()
  ]);
  // the painted Wheel, on a graphics chip made of software: it compiles, turns, and keeps its one canvas through a redraw
  const chip = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  { const c = await chip.newContext({ viewport: { width: 640, height: 480 } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; window.KSBD_WHEEL_ANY = 1; }); await p.goto(U); await p.waitForTimeout(4500);
    const has = () => p.evaluate(() => { const w = document.querySelectorAll('.kg-wheel'); return w.length === 1 && !!w[0].getContext('webgl') && !w[0].getContext('webgl').getError(); }); A.ok(await has(), 'painted');
    await p.evaluate(() => { window.was = document.querySelector('.kg-wheel'); }); await p.click('[data-game=learn]'); A.ok(await has()); A.ok(await p.evaluate(() => window.was === document.querySelector('.kg-wheel')), 'one canvas'); await shot(p, 'painted');
    await p.evaluate(() => window.was.getContext('webgl').getExtension('WEBGL_lose_context').loseContext()); await p.waitForTimeout(1200); A.ok(await p.evaluate(() => !!document.querySelector('.kg-wheel').getContext('2d')), 'a lost chip: inked instead'); }
  await chip.close();
  A.deepEqual(errs, []); console.log('ok: the Wheel'); await free.close(); await strict.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
