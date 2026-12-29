// The patch notes behind the button on the app's title screen, and the dot that says there are new ones.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/notes.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const DIR = path.join(__dirname, '../../patch-notes'), files = fs.readdirSync(DIR).filter(f => f !== 'README.md'), days = new Set(files.map(f => f.slice(0, 10)));
const items = files.reduce((n, f) => n + fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').filter(l => l.startsWith('- ')).length, 0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  for (const [name, o] of [['computer', { viewport: { width: 1360, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 }], ['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['sideways', { viewport: { width: 740, height: 360 } }], ['small', { viewport: { width: 320, height: 568 } }]]) {
    const p = await (await b.newContext({ ...o, reducedMotion: 'reduce' })).newPage(), btn = '.kg-minor [data-game=notes]', dot = '.kn-dot';
    p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; });
    const open = async () => { await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForSelector(btn); await p.evaluate(() => document.fonts.ready); };
    await open(); A.equal(await p.locator(dot).count(), 0, 'a new player has no news');
    // someone who played before there were patch notes
    await p.evaluate(() => { localStorage.clear(); localStorage['ksbd-play-tutorial-v1'] = '1'; }); await open(); A.equal(await p.locator(dot).count(), 1);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'menu-' + name + '.png') });
    await p.click(btn); A.equal(await p.locator('.kn-days details').count(), days.size); A.equal(await p.locator('.kn-days li').count(), items);
    A.equal(await p.locator('.kn-days details[open]').count(), 1); A.equal(await p.evaluate(() => document.activeElement.textContent), 'Patch notes');
    A(!/\*/.test(await p.locator('.kn-days').textContent()), 'a stray *');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'notes-' + name + '.png') });
    // with every day open, the list scrolls and the way back doesn't move
    await p.evaluate(() => { document.querySelectorAll('.kn-days details').forEach(d => { d.open = true; }); const d = document.querySelector('.kn-days'); d.scrollTop = d.scrollHeight; });
    const r = await p.evaluate(() => { const c = document.querySelector('.ki-card').getBoundingClientRect(), x = document.querySelector('.kn-head button').getBoundingClientRect(), d = document.querySelector('.kn-days'); return { fits: c.top >= 0 && c.bottom <= innerHeight && c.right <= innerWidth && x.top >= c.top && x.right <= c.right, scrolled: d.scrollTop > 100, wide: d.scrollWidth > d.clientWidth }; });
    A.deepEqual(r, { fits: true, scrolled: true, wide: false }, name);
    await p.click('.kn-head button'); A(await p.isVisible('.kg-items')); A.equal(await p.locator(dot).count(), 0);
    await open(); A.equal(await p.locator(dot).count(), 0, 'read once, it stays read');
    await p.evaluate(() => { localStorage['ksbd-play-notes-v1'] = '1'; }); await open(); A.equal(await p.locator(dot).count(), 1, 'a later note is news');
    await p.click(btn); await p.keyboard.press('Escape'); A(await p.isVisible('.kg-items'));
  }
  await b.close(); srv.close(); A.deepEqual(errs, []); console.log('ok: patch notes, ' + items + ' in ' + days.size + ' days');
})().catch(e => { console.error(e); process.exit(1); });
