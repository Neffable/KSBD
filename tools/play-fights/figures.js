// The flat map's standing figures: who is cut out as what, crowds, hex names only when they're asked for,
// taps, and the setting that goes back to round icons.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/figures.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async opt => { const o = { ...opt }; delete o.defaultBrowserType; const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack)); p.on('response', r => { if (r.status() === 404) errs.push('missing: ' + r.url()); }); await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); }); await p.goto('http://localhost:' + srv.address().port + '/app/'); return p; };
  const start = async (p, enc, party = { cutter: 'me', monk: 'me' }) => {
    await p.evaluate(([party, enc]) => KSBDPlay.setup({ party, enc, ask: false, speed: 0 }), [party, enc]);
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter') || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  };
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const names = p => p.evaluate(() => [...document.querySelectorAll('.kp-board .kp-zn')].filter(e => e.getClientRects().length).map(e => e.textContent));
  const phone = async () => {
    const p = await open(devices['iPhone 14']); await start(p, 'bridge');
    // every picture named is there, and everyone who can be met has a figure or a crest
    const lost = await p.evaluate(async () => {
      const F = KSBDPlay.figures, keys = [...new Set([...KSBDPlay.looks.ALL.map(a => a[0]).filter(Boolean), ...Object.values(F.LEND), ...Object.values(F.DISC)])];
      return (await Promise.all(keys.map(async k => (await fetch(KSBDPlay.looks.base + 'models/cut/' + k + '.webp')).ok ? '' : k))).concat(Object.keys(F.LEND).filter(k => k !== 'lieut' && !KSBDPlay.foes[k])).filter(Boolean);
    });
    A.deepEqual(lost, []);
    A.deepEqual(await p.evaluate(() => KSBDPlay.state().units.map(u => KSBDPlay.figures.of(u))), ['mathra', 'frog', 'golden-army-warlord', 'saar'].filter((x, i) => i < 4));
    A.equal(await p.locator('.kp-tok.kp-foe:has(.kp-cbd) .kp-cf').count(), 4, 'a figure for each body'); A.equal(await p.locator('.kp-board .kp-facepic, .kp-board .kg-crest').count(), 0);
    await shot(p, 'phone');
    // names: none, then on the hex you tapped, then where you could go
    A.deepEqual(await names(p), []);
    A(await p.locator('.kp-board .kp-feat').first().isVisible(), 'the cover marks went too');
    await p.locator('.kpa-acts .kp-tile', { hasText: 'Sprint' }).first().click();
    A.deepEqual((await names(p)).sort(), await p.evaluate(() => [...document.querySelectorAll('.kp-dz.kp-reach')].filter(z => !z.querySelector('.kp-tok')).map(z => z.querySelector('.kp-zn').textContent).sort())); A((await names(p)).length > 2);
    await shot(p, 'phone-sprint'); await p.locator('[data-cancel]').first().click(); A.deepEqual(await names(p), []);
    const far = await p.evaluate(() => { const v = document.querySelector('.kpa-map').getBoundingClientRect(); for (const h of document.querySelectorAll('.kp-dz:not(.kp-reach) .kp-hexp')) { if (h.closest('.kp-dz').querySelector('.kp-tok')) continue; const r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.6; if (x > v.left && x < v.right && y > v.top && y < v.bottom && document.elementFromPoint(x, y) === h) return { x, y, n: h.closest('.kp-dz').querySelector('.kp-zn').textContent }; } });
    await p.touchscreen.tap(far.x, far.y); await p.waitForTimeout(300); A.deepEqual(await names(p), [far.n]); await shot(p, 'phone-tapped');
    // a Boss's crew are Gang Brawlers, and a hero with no model of their own goes by the Form they were made with
    await p.evaluate(() => { const h = KSBDPlay.heroes.white; h.was = [h.name, h.form]; h.name = 'Nobody'; h.form = 'Beneath My Feet'; }); await start(p, 'bridge', { cutter: 'me', boss: 'me', white: 'me' });
    A.deepEqual(await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'pc').map(u => KSBDPlay.figures.of(u))), ['mathra', 'vorga', 'gang-brawler', 'leisure-kick-monk']);
    await p.evaluate(() => { const h = KSBDPlay.heroes.white; [h.name, h.form] = h.was; });
    // a tap on the figure itself, above its base, picks who it is
    await start(p, 'bridge'); await p.evaluate(() => { KSBDPlay.ui.sel = null; KSBDPlay._t.render(); });
    const king = await p.locator('.kp-tok.kp-foe .kp-cf').first().boundingBox(); await p.touchscreen.tap(king.x + king.width / 2, king.y + king.height * 0.4);
    A.equal(await p.evaluate(() => KSBDPlay.state().units.find(u => u.id === KSBDPlay.ui.sel)?.key), 'king');
    // crowds: every base in its hex, and nobody's numbers on another's
    for (const n of [2, 3, 4, 6]) {
      await start(p, 'bridge', { cutter: 'me', monk: 'me', angel: 'me', white: 'me' });
      const r = await p.evaluate(n => {
        const g = KSBDPlay.state(), at = g.enc.Z.findIndex(z => z.name === 'Mid deck'), rest = g.units.slice(n); g.units.forEach((u, i) => { u.pos = i < n ? at : 0; }); KSBDPlay._t.render();
        const dz = document.querySelector('.kp-dz[data-col="' + at + '"]'), h = dz.getBoundingClientRect(), t = [...dz.querySelectorAll('.kp-cb')].map(e => e.getBoundingClientRect());
        return { n: t.length, in: t.every(q => q.left >= h.left - 1 && q.right <= h.right + 1 && q.top >= h.top && q.bottom <= h.bottom + 1), w: Math.min(...t.map(q => q.width)) };
      }, n);
      A.equal(r.n, n); A(r.in && r.w > 18, JSON.stringify(r)); await shot(p, 'phone-crowd-' + n);
    }
    // back to round icons, in the middle of a fight, and it's remembered
    await start(p, 'bridge'); const pick = async v => { await p.locator('[data-game="menu"]').first().click(); await p.locator('.kg-menu [data-figset=' + v + ']').click(); await shot(p, 'menu-' + v); await p.locator('.kg-menu [data-game="menu"]').first().click(); };
    await pick('off'); A.equal(await p.locator('.kp-cut, .kp-cf').count(), 0); A(await p.locator('.kp-board .kg-crest').count() >= 4); A((await names(p)).length > 10); await shot(p, 'icons');
    await p.reload(); await start(p, 'bridge'); A.equal(await p.locator('.kp-cf').count(), 0, 'forgotten');
    await pick('on'); A(await p.locator('.kp-cf').count() >= 7); A.deepEqual(await names(p), []);
  };
  const computer = async () => {
    const p = await open({ viewport: { width: 1440, height: 900 } });
    for (const enc of ['bridge', 'hollows', 'nightout', 'pearl', 'prison', 'pursuers']) { await start(p, enc, { cutter: 'me', monk: 'me', boss: 'me', hunter: 'me' }); await p.mouse.move(700, 20); await p.waitForTimeout(300); A.deepEqual(await names(p), [], enc); await shot(p, 'computer-' + enc); }
    await start(p, 'bridge'); const h = await p.locator('.kp-dz:not(:has(.kp-tok)) .kp-hexp').nth(5).boundingBox(); await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2); A.equal((await names(p)).length, 1, 'pointed at');
    // fallen, in the air, a crest on paper, and a picked model and size
    await p.evaluate(() => { const g = KSBDPlay.state(), [a, c, d, e] = g.units; c.down = true; c.HP = 0; e.key = 'mimic-room'; e.def = { name: 'Mimic room', role: 'controller' }; d.dress = { m: 'frog', z: 1.7 }; KSBDPlay._t.render(); });
    A.equal(await p.locator('.kp-cp svg').count(), 4); A.equal(await p.locator('.kp-foe img.kp-cf[src$="cut/frog.webp"]').count(), 1); await shot(p, 'computer-odd');
    await p.evaluate(() => localStorage.setItem('ksbd-play-map3d', 'on')); await start(p, 'bridge'); await p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 30000 }); A.equal(await p.locator('.kp-cut, .kp-cf').count(), 0, 'figures in 3D');
  };
  try { await Promise.all([phone(), computer()]); A.deepEqual(errs, []); console.log('figures: ok'); } catch (e) { console.error(e, errs); process.exitCode = 1; }
  await b.close(); srv.close();
})();
