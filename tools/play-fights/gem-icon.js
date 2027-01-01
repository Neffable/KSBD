// A cut diamond shows on whoever has a gem skin on, their own or a lent one: on their piece (3D, flat and on
// a phone), and on their portrait. It goes as soon as the skin is off.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/gem-icon.js /tmp/site [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || (p.endsWith('.html') ? 'text/html' : 'application/octet-stream') }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  for (const [tag, o, map3d] of [['3d', { viewport: { width: 1440, height: 900 } }, 'on'], ['flat', { viewport: { width: 1440, height: 900 } }, 'off'], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'off']]) {
    const c = await b.newContext(Object.assign({ deviceScaleFactor: SHOTS ? 2 : 1 }, o)), p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(v => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', v); }, map3d);
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay);
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc: 'bridge', ask: false, speed: 0, map: '', gm: '' }));
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
    if (map3d === 'on') await p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 30000 });
    const seen = on => p.evaluate(on => {
      const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, m = g.units.find(x => x.side === 'pc' && x !== u);
      u.form = on ? 'Gem Skin' : null; u.gp = (u.gp || []).filter(x => x.k !== 'patience').concat(on ? [{ x: 'tag', k: 'patience', src: 'Patience of Stone' }] : []); u.stoneN = 2; m.lent = on === 2 ? { by: u.id, hard: true, a: 1, n: 1 } : on ? { by: u.id, hard: false, a: 1, n: 1 } : undefined; T.render();
      const has = (x, e) => e ? e.querySelectorAll('.kp-gem').length : 'none', tok = x => document.querySelector('.kp-board .kp-tok[data-unit="' + x.id + '"]');
      const vis = [...document.querySelectorAll('.kp-board .kp-gem')].every(e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8; });
      return [has(u, tok(u)), has(m, tok(m)), document.querySelectorAll('.kp-medal .kp-gem, .kpa-barrow .kp-gem').length, vis, g.units.filter(x => x.side === 'foe').some(x => has(x, tok(x)) > 0), document.documentElement.scrollWidth <= innerWidth];
    }, on);
    A.deepEqual(await seen(0), [0, 0, 0, true, false, true], tag + ', off');
    A.deepEqual(await seen(1), [1, 0, 1, true, false, true], tag + ', their own, and a lent one let go');
    A.deepEqual(await seen(2), [1, 1, 1, true, false, true], tag + ', lent too');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(SHOTS, 'gem-' + tag + '.png') }); }
    A.deepEqual(await seen(0), [0, 0, 0, true, false, true], tag + ', off again');
    await c.close(); console.log('ok: ' + tag);
  }
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.log(e.message, e.actual); process.exit(1); });
