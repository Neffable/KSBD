// Pinches the board with two real touches, on phones, a tablet and the rules page.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/zoom.js /tmp/site [shots folder]
// Only the board may grow: the page's own zoom and the action tiles stay put,
// the spot between the fingers stays there, taps and redraws work zoomed in,
// and pinching back out leaves the board exactly as it was.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], shots = process.argv[3];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0;
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what); } };
const near = (a, b, by) => Math.abs(a - b) <= by;
(async () => {
  const b = await chromium.launch(), base = 'http://localhost:' + srv.address().port;
  const runs = [['phone', 'iPhone 13', '/app/'], ['sideways', 'iPhone 13 landscape', '/app/'], ['tablet', 'iPad Mini', '/app/'], ['page', 'iPhone 13', '/rules/play/']].filter(r => !process.argv[4] || r[0] === process.argv[4]);
  for (const [name, dev, url] of runs) {
    const ctx = await b.newContext(devices[dev]), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg);
    pg.on('pageerror', e => ok(false, name + ' pageerror ' + e.message));
    await pg.goto(base + url);
    await pg.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc: 'bridge', speed: 0, ask: false, gm: '' }));
    await pg.waitForFunction(() => { const g = KSBDPlay.state(); return g.waiting && !g.busy; });
    if (await pg.locator('[data-pick]').count()) await pg.locator('[data-pick]').first().tap();
    await pg.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
    await pg.locator('.kp-board').scrollIntoViewIfNeeded();
    if (name === 'page') await pg.evaluate(() => { const r = document.querySelector('.kp-board').getBoundingClientRect(); scrollBy(0, r.top - 80); });
    await pg.waitForTimeout(400);
    const look = () => pg.evaluate(() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; }, v = document.querySelector('.kpa-map') || document.querySelector('.kp-mapwrap');
      return { board: r('.kp-board'), tile: r('.kp-tile'), tok: r('.kp-tok .kp-av'), page: visualViewport.scale, fit: !!document.querySelector('.kp-zoomfit'), view: (q => ({ x: q.x, y: q.y, w: q.width, h: q.height }))(v.getBoundingClientRect()), left: v.scrollLeft, top: v.scrollTop, end: v.scrollHeight - v.clientHeight, side: v.scrollWidth - v.clientWidth };
    });
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p[0], y: p[1], id })) });
    const pinch = async (x, y, from, to, mid) => {
      const at = d => [[x - d / 2, y - d / 3], [x + d / 2, y + d / 3]];
      await touch('touchStart', [at(from)[0]]); await touch('touchStart', at(from));
      for (let i = 1; i <= 8; i++) { await touch('touchMove', at(from + (to - from) * i / 8)); if (i === 4 && mid) await mid(); }
      await touch('touchEnd', []); await pg.waitForTimeout(80);
    };
    const a = await look(), cx = Math.round(a.view.x + a.view.w * 0.55), cy = Math.round(Math.max(a.view.y, 0) + Math.min(a.view.h, 300) * 0.5);
    const spot = s => [(cx - s.board.x) / s.board.w, (cy - s.board.y) / s.board.h];
    ok(!a.fit, name + ' starts unzoomed');
    // the board is redrawn half way through, as it is on the computer's turns
    await pinch(cx, cy, 60, 130, () => pg.evaluate(() => KSBDPlay._t.render()));
    const z = await look(), k = z.board.w / a.board.w;
    if (shots) await pg.screenshot({ path: path.join(shots, name + '-zoomed.png') });
    ok(k > 1.9 && k < 2.4, name + ' board grew ' + k.toFixed(2)); ok(near(z.board.h / a.board.h, k, 0.02), name + ' keeps its shape');
    ok(near(z.tok.w / a.tok.w, k, 0.2), name + ' tokens grew ' + (z.tok.w / a.tok.w).toFixed(2));
    ok(z.page === 1, name + ' page zoom ' + z.page);
    ok(['x', 'y', 'w', 'h'].every(i => near(z.tile[i], a.tile[i], 1)), name + ' tiles moved ' + JSON.stringify([a.tile, z.tile]));
    ok(near(z.view.w, a.view.w, 1) && near(z.view.h, a.view.h, 1), name + ' the space for the board changed');
    const s0 = spot(a), s1 = spot(z);
    ok(near(s0[0], s1[0], 0.03) && near(s0[1], s1[1], 0.03), name + ' spot drifted ' + s0 + ' to ' + s1);
    // every edge can be reached, and one finger looks around
    ok(near(z.side, z.board.w - a.view.w, 25), name + ' scrolls sideways to its end: ' + z.side);
    ok(z.end >= z.board.h - a.view.h - 5, name + ' scrolls down to its end: ' + z.end);
    await pg.waitForTimeout(400);
    await touch('touchStart', [[cx, cy]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx - i * 12, cy]]); await touch('touchEnd', []);
    await pg.waitForTimeout(300);
    const p = await look(); ok(p.left > z.left + 20 || z.left >= z.side - 1, name + ' one finger pans: ' + z.left + ' to ' + p.left);
    ok(near(p.board.w, z.board.w, 1), name + ' panning keeps the zoom');
    // a redraw keeps the view
    await pg.evaluate(() => KSBDPlay._t.render()); const q = await look();
    ok(near(q.board.w, p.board.w, 1) && near(q.left, p.left, 1) && near(q.top, p.top, 1), name + ' a redraw moved the view');
    // tapping a lit zone still steps there (well inside it: browsers nudge a tap near an edge)
    const hex = await pg.evaluate(() => { const v = (document.querySelector('.kpa-map') || document.querySelector('.kp-mapwrap')).getBoundingClientRect();
      for (let y = Math.max(v.top, 60) + 6; y < Math.min(v.bottom, innerHeight) - 60; y += 9) for (let x = v.left + 6; x < v.right - 6; x += 9) { const e = document.elementFromPoint(x, y); if (e && e.classList.contains('kp-hexp') && e.closest('.kp-reach') && [[-12, 0], [12, 0], [0, -12], [0, 12]].every(d => document.elementFromPoint(x + d[0], y + d[1]) === e)) return { x, y, to: +e.closest('.kp-col').dataset.col }; } return null; });
    ok(hex, name + ' no lit zone in view');
    if (hex) { await pg.touchscreen.tap(hex.x, hex.y); await pg.waitForTimeout(200); const pos = await pg.evaluate(() => KSBDPlay.state().units.find(u => u.side === 'pc').pos); ok(pos === hex.to, name + ' tap went to ' + pos + ' not ' + hex.to); }
    // and back out, both ways
    ok((await look()).fit, name + ' has a way back'); await pg.locator('.kp-zoomfit').tap(); await pg.waitForTimeout(100);
    const f = await look(); ok(near(f.board.w, a.board.w, 1) && !f.fit, name + ' Whole map button');
    await pinch(cx, cy, 60, 120); await pinch(cx, cy, 200, 60);
    const e = await look(); ok(near(e.board.w, a.board.w, 1) && !e.fit && e.page === 1, name + ' pinched back out: ' + e.board.w + ' of ' + a.board.w);
    await pinch(cx, cy, 40, 300); const m = await look(); ok(near(m.board.w / a.board.w, 3, 0.02), name + ' stops at 3 times: ' + m.board.w / a.board.w);
    // a new fight starts with the whole map
    await pg.evaluate(() => KSBDPlay.setup({})); await pg.waitForTimeout(100); ok(!(await look()).fit, name + ' new fight still zoomed');
    console.log(name, 'done'); await ctx.close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
})();
