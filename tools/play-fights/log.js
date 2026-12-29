// The combat log on the map's bottom left corner (computers), minimizing it, and a
// solo hero whose turn starts without "Who acts next?".
// usage: mkdocs build -d /tmp/site && node tools/play-fights/log.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (width, height, party, enc = 'alley') => {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto('http://localhost:' + srv.address().port + '/app/');
    await p.evaluate(([party, enc]) => KSBDPlay.setup({ party, enc, ask: false, speed: 0 }), [party, enc]); await ready(p); return p;
  };
  const ready = p => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.over || g.waiting && !g.busy); });
  const shot = (p, n) => SHOTS && p.screenshot({ path: path.join(SHOTS, n + '.png') });
  const kind = p => p.evaluate(() => KSBDPlay.state().waiting.kind);
  const box = (p, s) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, s);

  // ---- computers: in the corner, over the map, and minimized until it's opened again
  for (const [w, h] of [[1920, 1000], [1440, 800], [1000, 650]]) {
    const p = await open(w, h, { cutter: 'me' });
    A.equal(await kind(p), 'act', 'solo: asked who acts next');
    A.equal(await p.locator('.kp-log').count(), 1); A.equal(await p.locator('.kpa-side .kp-log').count(), 0);
    const m = await box(p, '.kpa-map'), l = await box(p, '.kpa-log');
    A.ok(l.l - m.l < 20 && m.b - l.b < 20 && l.r < m.l + m.w * 0.6 && l.t > m.t + m.h * 0.6, 'not in the bottom left corner: ' + JSON.stringify([m, l]));
    // turn after turn, it goes straight to the hero, and Undo still takes back End turn
    for (let i = 0; i < 3 && !await p.evaluate(() => KSBDPlay.state().over); i++) {
      if (i) { A.equal(await p.evaluate(() => { document.querySelector('[data-cmd=undo]').click(); return KSBDPlay.state().round; }), 1); await ready(p); }
      const r = await p.evaluate(() => { KSBDPlay.state().units.forEach(u => { if (u.side === 'pc') { u.HP = u.maxHP; u.Def = 99; } }); return KSBDPlay.state().round; });
      await p.click('[data-cmd=end]');
      await p.waitForFunction(r => { const g = KSBDPlay.state(), o = [...document.querySelectorAll('.kp-mbox [data-mopt]')].pop(); if (o) { o.click(); return false; } return g.round > r && g.waiting && !g.busy; }, r);
      A.equal(await kind(p), 'act');
    }
    A.ok(await p.evaluate(() => { const o = document.querySelector('.kpa-log ol'); return o.scrollHeight - o.clientHeight - o.scrollTop < 10; }), 'the newest line is out of view');
    await shot(p, 'log-open-' + w);
    await p.click('.kpa-log [data-cmd=log]'); const s = await box(p, '.kpa-log');
    A.ok(s.h < 50 && s.w < 220, 'still big: ' + JSON.stringify(s)); A.ok(m.b - s.b < 20); await shot(p, 'log-min-' + w);
    await p.reload(); await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'alley', ask: false, speed: 0 })); await ready(p);
    A.equal(await p.locator('.kpa-log.kp-closed').count(), 1, 'forgot it was minimized');
    await p.click('.kpa-log [data-cmd=log]'); A.equal(await p.locator('.kpa-log.kp-closed').count(), 0); await p.context().close();
  }

  // ---- open, it never covers a character, wherever they stand
  for (const [w, h] of [[1920, 1000], [1440, 800], [1100, 700]]) for (const enc of ['alley', 'bridge', 'hollows', 'praman', 'oscar', 'nightout', 'pearl', 'prison']) {
    const p = await open(w, h, { cutter: 'me' }, enc), n = await p.evaluate(() => KSBDPlay.state().enc.Z.length), hid = [];
    for (let i = 0; i < n; i++) {
      await p.evaluate(i => { KSBDPlay.state().units.forEach(u => { if (u.side === 'pc') u.pos = i; }); document.querySelector('.kp-tok').click(); }, i);
      await p.waitForFunction(() => !KSBDPlay.d3.now || !KSBDPlay.d3.view().info().moving);
      const c = await p.evaluate(() => { const a = document.querySelector('.kp-board .kp-tok[data-unit="' + KSBDPlay.state().units.find(u => u.side === 'pc').id + '"] :is(.kp-av, .kp-body3)').getBoundingClientRect(), l = document.querySelector('.kpa-log').getBoundingClientRect(); return a.left < l.right - 2 && a.bottom > l.top + 4; });
      if (c) hid.push(i);
    }
    A.deepEqual(hid, [], enc + ' at ' + w + ': the log covers someone'); await p.context().close();
  }

  // ---- zoomed in, the bottom left of the map scrolls clear of the log
  const z = await open(1440, 800, { cutter: 'me' }, 'pursuers');
  await z.evaluate(() => { localStorage.setItem('ksbd-play-map3d', 'off'); KSBDPlay._t.render(); }); await z.locator('.kp-msvg').waitFor(); // the flat map scrolls, the 3D one has a camera
  A.ok(await z.evaluate(() => { const v = document.querySelector('.kpa-map'); v.scrollTop = v.scrollHeight; v.scrollLeft = 0; return document.querySelector('.kp-board').getBoundingClientRect().bottom <= document.querySelector('.kpa-log').getBoundingClientRect().top + 2; }), 'the log hides the last row'); await z.context().close();

  // ---- a party is still asked; Seo alone keeps Imperceptible Speed, once a round, and can undo it
  const q = await open(1440, 800, { cutter: 'me', monk: 'me' }); A.equal(await kind(q), 'choose'); await q.context().close();
  const o = await open(1440, 800, { white: 'me' }), at = () => o.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'white'); return [u.pos, g.turn.acts, g.turn.moved, document.querySelectorAll('[data-speed]').length]; });
  const was = await at(); A.ok(was[3] > 0, 'no Imperceptible Speed'); await o.click('[data-speed]'); await ready(o);
  const now = await at(); A.notEqual(now[0], was[0]); A.deepEqual(now.slice(1), [3, false, 0]); // three actions: Quick Off the Mark
  await o.click('[data-cmd=undo]'); A.deepEqual(await at(), was); await o.context().close();

  // ---- a phone has no log on the screen; the menu opens all of it
  const m = await open(390, 800, { cutter: 'me' }); A.equal(await kind(m), 'act'); await m.evaluate(() => { localStorage.setItem('ksbd-play-log', 'min'); });
  A.equal(await m.locator('.kp-log, .kpa-told, .kpa-top [data-sheet=log]').count(), 0, 'a log on the phone'); await m.click('.kpa-top [data-game=menu]'); await m.locator('[data-sheet=log]', { hasText: 'Combat log' }).click(); A.ok((await box(m, '.kpa-sheet .kp-log ol')).h > 20); A.equal(await m.locator('.kpa-sheet [data-cmd=log]').count(), 0); await shot(m, 'log-phone');

  A.deepEqual(errs, []); console.log('ok: the log and solo turns'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
