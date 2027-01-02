// The introduction behind Tutorial on the app's title screen, and the list of lessons it ends on.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/intro.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const SIZES = { wide: [1440, 900], pad: [768, 1024], phone: [390, 844], small: [320, 568], sideways: [844, 390] };
(async () => {
  const U = 'http://localhost:' + srv.address().port + '/app/', errs = [], b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all(Object.entries(SIZES).map(async ([size, [width, height]]) => {
    const c = await b.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), p = await c.newPage(); let n = 0;
    p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(size + ' ' + e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; });
    const tap = s => p.click('.kg-title ' + s), title = () => p.textContent('.ki-card h1'), key = k => p.evaluate(k => localStorage.getItem(k), k);
    const main = () => p.evaluate(() => [...document.querySelectorAll('.ki-card .kg-main')].map(e => e.querySelector('b').textContent).join()), ticks = () => p.locator('.ki-done').count();
    // nothing sticks out sideways or spills, and every button can be reached
    const look = async () => { n++;
      A.deepEqual(await p.evaluate(() => { const w = document.querySelector('.ki-wrap'), out = []; if (w.scrollWidth > w.clientWidth + 1) out.push('scrolls sideways');
        w.querySelectorAll('button, a, .ki-two > div').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) out.push('spills: ' + e.textContent); e.scrollIntoView({ block: 'nearest' }); const q = e.getBoundingClientRect(); if (q.left < 0 || q.right > innerWidth || q.top < -1 || q.bottom > innerHeight + 1) out.push('out of reach: ' + e.textContent); });
        w.scrollTop = 0; return out; }), [], size + ' screen ' + n);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, size + '-' + String(n).padStart(2, '0') + '.png') }); };
    await p.goto(U); await p.waitForSelector('.kg-items .kg-item');
    A.match(await p.textContent('.kg-items .kg-main'), /two minutes/); await tap('[data-game=learn]');
    A.equal(await title(), 'Welcome to Throne'); A.equal(await p.evaluate(() => document.activeElement.tagName), 'H1'); await look();
    // every way past the gate, with each result
    await tap('[data-intro=next]'); await look();
    for (const [k, count] of [[0, 4], [1, 3], [2, 5]]) {
      for (const [die, head] of [[6, 'A 6: you do it'], [5, 'A 5: you do it, at a cost'], [3, 'A 3: it goes wrong']]) {
        await p.evaluate(d => { Math.random = () => (d - 0.5) / 6; }, die); await tap('[data-intro=way][data-k="' + k + '"]');
        A.equal(await title(), head); A.equal(await p.locator('.ki-dice span').count(), count); if (!k && die === 5) await look();
        await tap('[data-intro=back]');
      }
    }
    await tap('[data-intro=way]'); await tap('[data-intro=again]'); await tap('[data-intro=next]'); await look();
    A.ok(await p.isDisabled('[data-intro=strike]')); await tap('[data-intro=press]'); await look(); await tap('[data-intro=strike]'); await look();
    await tap('[data-intro=next]'); await look(); A.equal(await key('ksbd-play-intro-v1'), null);
    await tap('[data-intro=next]'); await look(); A.equal(await key('ksbd-play-intro-v1'), '1'); A.equal(await ticks(), 1); A.equal(await main(), 'Learn to fight');
    // back to the menu, and in again: straight to the list
    await tap('[data-game=learn]'); A.ok(await p.isVisible('.kg-items')); await tap('[data-game=learn]'); A.equal(await title(), 'Tutorials');
    await p.evaluate(() => { localStorage['ksbd-play-tutorial-v1'] = '1'; }); await p.reload(); await tap('[data-game=learn]'); A.equal(await main(), 'Fight smarter'); A.equal(await ticks(), 2); await look();
    await p.evaluate(() => { localStorage['ksbd-play-smarter-v1'] = '1'; }); await p.reload(); await tap('[data-game=learn]'); A.equal(await main(), 'What you hold'); A.equal(await ticks(), 3);
    await p.evaluate(() => { localStorage['ksbd-play-hands-v1'] = '1'; }); await p.reload(); await tap('[data-game=learn]'); A.equal(await main(), 'Make a character'); A.equal(await ticks(), 4);
    // the character lesson ticks itself off at its last step
    await tap('a.kg-item'); await p.waitForSelector('.kc-coach'); A.equal(await key('ksbd-creator-tutorial-v1'), null);
    await p.evaluate(() => { for (let i = 0; i < 60 && !document.querySelector('[data-coach=keep]'); i++) for (const a of ['pick', 'next']) { const e = document.querySelector('.kc-coach [data-coach=' + a + ']'); if (e) e.click(); } });
    A.equal(await key('ksbd-creator-tutorial-v1'), '1');
    await p.goto(U); await tap('[data-game=learn]'); A.equal(await ticks(), 5); A.equal(await main(), 'Learn the Art'); await look();
    await p.evaluate(() => { localStorage['ksbd-art-tutorial-v1'] = '1'; }); await p.reload(); await tap('[data-game=learn]'); A.equal(await ticks(), 6); A.equal(await main(), '');
    // going over it again and leaving early keeps the tick
    await tap('[data-intro=start]'); await tap('[data-intro=skip]'); A.equal(await ticks(), 6);
    // skipped at once: no tick, but it isn't shown again unasked
    await p.evaluate(() => localStorage.clear()); await p.reload(); await tap('[data-game=learn]'); await tap('[data-intro=skip]'); A.equal(await ticks(), 0); A.equal(await main(), 'Learn to fight');
    await tap('[data-coach=start]:not([data-lesson])'); await p.waitForSelector('.kp-coach'); await p.reload(); await tap('[data-game=learn]'); A.equal(await title(), 'Tutorials');
    await c.close();
  }));
  await b.close(); srv.close(); A.deepEqual(errs, []); console.log('ok: the introduction');
})().catch(e => { console.error(e); process.exit(1); });
