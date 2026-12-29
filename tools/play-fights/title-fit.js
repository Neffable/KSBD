// The app's title screen fits its window whole, with no scrolling and no name cut off, at many sizes.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/title-fit.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const SIZES = [[2560, 1300], [2107, 1212], [1920, 950], [1440, 780], [1366, 650], [1280, 713], [1240, 713], [1204, 692], [1100, 600], [1024, 560], [1720, 605], [1000, 520], [768, 1024], [820, 1180], [844, 390], [740, 360], [667, 375], [430, 932], [390, 844], [390, 664], [375, 667], [360, 640], [320, 568]];
const bad_ = e => e.actual ? e.actual.join("\n") : e.stack;
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), p = await (await b.newContext({ reducedMotion: 'reduce' })).newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForSelector('.kg-items .kg-item'); await p.evaluate(() => document.fonts.ready);
  for (const more of [false, true]) {
    // a saved fight adds a Continue button
    if (more) await p.evaluate(() => { const i = document.querySelector('.kg-items .kg-item'), c = i.cloneNode(true); i.classList.remove('kg-main'); c.classList.add('kg-main'); c.querySelector('b').textContent = 'Continue'; c.querySelector('small').textContent = 'The Long Road to the Red City, round 12'; i.before(c); });
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60);
      const r = await p.evaluate(() => { const t = document.querySelector('.kg-tbody'), out = [], W = innerWidth, H = innerHeight;
        if (t.scrollHeight > t.clientHeight + 1) out.push('scrolls by ' + (t.scrollHeight - t.clientHeight));
        t.querySelectorAll('h1 svg, .kg-item, .kg-round, .kg-notes, .kg-credit').forEach(e => { const q = e.getBoundingClientRect(); if (q.left < -1 || q.right > W + 1 || q.top < -1 || q.bottom > H + 1) out.push('off the screen: ' + e.textContent.slice(0, 20)); });
        t.querySelectorAll('.kg-item').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push('spills: ' + e.textContent.slice(0, 20)); });
        if ([...t.querySelectorAll('h1 svg')].filter(e => e.getClientRects().length).length !== 1) out.push('the title should show once');
        return out; });
      if (r.length) bad.push(w + 'x' + h + (more ? ' with Continue' : '') + ': ' + r.join('; '));
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'fit-' + w + 'x' + h + (more ? '-c' : '') + '.png') });
    }
  }
  await b.close(); srv.close(); A.deepEqual(bad, []); console.log('ok: the title fits');
})().catch(e => { console.error(bad_(e)); process.exit(1); });
