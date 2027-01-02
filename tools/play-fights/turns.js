// The app says whose turn it is in large words across the map, and End turn sits at
// the top right on a computer (and by your thumb on a phone).
// usage: mkdocs build -d /tmp/site && node tools/play-fights/turns.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (width, height, setup) => {
    const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => {
      window.KSBD_RELAY = ''; window.seen = [];
      const up = () => { const e = document.querySelector('.kg-turn'); return e && !e.hidden ? e.querySelector('b').textContent : ''; };
      let was = '';
      new MutationObserver(l => {
        const now = up(); if (now && now !== was) { const n = document.querySelector('.kg-turn'), t = n.querySelector('b'); window.seen.push({ turn: now, box: [n.offsetLeft + t.offsetLeft, n.offsetLeft + t.offsetLeft + Math.max(t.offsetWidth, t.scrollWidth)] }); } was = now;
        l.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('kp-fx-act')) window.seen.push({ act: n.textContent, over: up() }); }));
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    });
    await p.goto('http://localhost:' + srv.address().port + '/app/');
    await p.evaluate(s => KSBDPlay.setup(Object.assign({ enc: 'bridge', ask: false, speed: 1 }, s)), setup);
    return p;
  };
  const mine = p => p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose' && !w.foe) w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  const box = (p, s) => p.locator(s).evaluateAll(l => l.filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));

  // the computer's turns: the words come first, and are gone before the action is named
  const watch = async (name, w, h) => {
    const p = await open(w, h, { party: { cutter: 'ai', monk: 'ai' } });
    let shot = false;
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return g.over || window.seen.filter(e => e.turn).length >= 6; }, null, { timeout: 60000, polling: 100 });
    if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'turn-' + name + '.png') }); }
    const s = await p.evaluate(() => ({ seen: window.seen, log: KSBDPlay.state().log.filter(l => l.cls === 'turn').map(l => l.html.replace(/<[^>]*>/g, '')), right: document.querySelector('.kpa-side') ? document.querySelector('.kpa-side').getBoundingClientRect().left : innerWidth }));
    const turns = s.seen.filter(e => e.turn);
    console.log(name + ': ' + s.seen.map(e => e.turn || e.act).join(' | '));
    A.ok(s.seen.some(e => e.act)); s.seen.filter(e => e.act).forEach(e => A.equal(e.over, '', 'the words cover ' + e.act));
    turns.forEach(e => A.ok(e.box[0] >= 0 && e.box[1] <= s.right + 1, 'cut off: ' + JSON.stringify(e)));
    A.deepEqual(turns.map(e => e.turn.replace('’', "'")), s.log.filter(t => /'s turn/.test(t)).slice(0, turns.length).map(t => t.replace(/ turn.*/, ' turn')), 'each turn is announced once');
    await p.context().close();
  };

  const yours = async () => {
    for (const [w, h] of [[2576, 912], [1280, 720], [1000, 650]]) {
      const p = await open(w, h, { party: { cutter: 'me', monk: 'me', angel: 'me', white: 'me' } }); await mine(p);
      await p.waitForFunction(() => window.seen.some(e => e.turn));
      const [e, ...more] = await box(p, '[data-cmd="end"]'); A.equal(more.length, 0, 'one End turn');
      A.ok(e.r <= w && e.r > w - 30 && e.t >= 0 && e.b < 80, 'not top right at ' + w + ': ' + JSON.stringify(e));
      // the words don't take clicks: an action goes through them, and clears them
      A.equal(await p.evaluate(() => { const n = document.querySelector('.kg-turn'), gone = n.hidden; n.hidden = false; const r = n.getBoundingClientRect(), x = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); n.hidden = gone; return !!(x && x.closest('.kpa-map')); }), true, 'the words are in the way');
      const id = await p.evaluate(() => KSBDPlay.state().waiting.u.id);
      await p.evaluate(() => { const g = KSBDPlay.state(), T = KSBDPlay._t; T.press(g.waiting.u, g.units.find(u => u.side === 'foe'), {}); });
      A.equal(await p.locator('.kg-turn:not([hidden])').count(), 0, 'still up while you act');
      await p.waitForTimeout(300);
      // Undo beside it, both still inside the header
      await p.evaluate(() => { const g = KSBDPlay.state(); g.turn.moved = false; }); const z = p.locator('.kpa-side [data-move]').first();
      if (await z.count()) { await z.click(); await mine(p); const u = (await box(p, '[data-cmd="undo"]'))[0], e2 = (await box(p, '[data-cmd="end"]'))[0]; A.ok(u && u.r <= e2.l && u.t < 60 && e2.r <= w, 'Undo is not beside it'); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'end-' + w + '.png') }); }
      await p.locator('[data-cmd="end"]').click(); await p.waitForFunction(id => { const t = KSBDPlay.state().turn; return !t || t.u.id !== id; }, id);
      await p.context().close();
    }
    const p = await open(390, 844, { party: { cutter: 'me' } }); await mine(p);
    A.ok((await box(p, '[data-cmd="end"]'))[0].t > 600, 'phones keep it at the bottom'); await p.context().close();
    // no waits, no words
    const q = await open(1280, 720, { party: { cutter: 'me' }, speed: 0 }); await mine(q); await q.waitForTimeout(100);
    A.equal(await q.evaluate(() => window.seen.filter(e => e.turn).length), 0); await q.context().close();
  };
  await Promise.all([watch('computer', 1280, 800), watch('phone', 390, 844), yours()]);
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
