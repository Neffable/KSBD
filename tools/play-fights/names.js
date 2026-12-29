// The name of each action shows over whoever is doing it: once an action, before its
// dice, and inside the map. The computer's turns stop for it; yours don't.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/names.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (viewport, party, speed) => {
    const p = await (await b.newContext({ viewport })).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => {
      window.KSBD_RELAY = ''; window.seen = [];
      new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => {
        const act = n.classList && n.classList.contains('kp-fx-act'), sum = n.classList && n.classList.contains('kp-dicesum');
        if (!act && !sum) return;
        const at = Math.round(performance.now());
        if (sum) { window.seen.push({ at, dice: true }); return; }
        const e = { at, on: n.dataset.on, text: n.textContent, log: KSBDPlay.state().log.length }; window.seen.push(e);
        // measured once it has been put in place
        requestAnimationFrame(() => { const r = n.getBoundingClientRect(), t = document.querySelector('.kp-board .kp-tok[data-unit="' + e.on + '"] .kp-av'), q = t && t.getBoundingClientRect(); e.box = [r.left, r.top, r.right, r.bottom]; e.tok = q && [q.left + q.width / 2, q.top]; });
      }))).observe(document, { childList: true, subtree: true });
    });
    await p.goto(U + '/app/');
    await p.evaluate(([party, speed]) => { KSBDPlay.setup({ party, enc: 'bridge', ask: false, speed }); }, [party, speed]);
    return p;
  };
  const inside = (list, w) => list.filter(e => e.box).forEach(e => A.ok(e.box[0] >= -1 && e.box[2] <= w + 1 && e.box[1] >= 0, 'off the map: ' + JSON.stringify(e)));

  // ---- the computer's turns, foes and allies alike
  for (const [name, viewport] of [['computer', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
    const p = await open(viewport, { cutter: 'ai', monk: 'ai', angel: 'ai' }, 1);
    let shot = false;
    for (let i = 0; i < 400; i++) {
      const s = await p.evaluate(() => { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return { n: window.seen.filter(e => !e.dice).length, over: g.over, foe: !!document.querySelector('.kp-fx-act-foe') }; });
      if (SHOTS && s.foe && !shot) { shot = true; await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'name-' + name + '.png') }); await p.waitForFunction(() => document.querySelector('.kp-fx-float, .kp-dicesum'), null, { timeout: 5000 }).catch(() => {}); await p.screenshot({ path: path.join(SHOTS, 'result-' + name + '.png') }); }
      if (s.n >= 14 || s.over) break;
      await p.waitForTimeout(250);
    }
    const r = await p.evaluate(() => ({ seen: window.seen, sides: Object.fromEntries(KSBDPlay.state().units.map(u => [u.id, u.side])) })), acts = r.seen.filter(e => !e.dice);
    console.log(name + ': ' + acts.map(e => r.sides[e.on] + ' ' + e.text).join(' | '));
    A.ok(acts.some(e => r.sides[e.on] === 'foe') && acts.some(e => r.sides[e.on] === 'pc'), 'both sides are named');
    acts.slice(1).forEach((e, i) => A.ok(e.at - acts[i].at >= 550, 'too close together: ' + acts[i].text + ' then ' + e.text + ', ' + (e.at - acts[i].at) + ' ms'));
    r.seen.forEach((e, i) => { if (e.dice && i && !r.seen[i - 1].dice) A.ok(e.at - r.seen[i - 1].at >= 600, 'the dice beat the name'); });
    inside(acts, viewport.width);
    acts.filter(e => e.tok).forEach(e => A.ok(e.box[3] <= e.tok[1] + 30 || e.box[1] < 200, 'not above its token: ' + JSON.stringify(e)));
    await p.context().close();
  }

  // ---- your own: named straight away, once, with no wait
  const p = await open({ width: 1280, height: 800 }, { cutter: 'me' }, 1);
  await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 90000 });
  await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'); f.pos = u.pos; KSBDPlay._t.UI && (KSBDPlay._t.UI.sel = f.id); window.seen.length = 0; window.t0 = performance.now(); });
  await p.locator('[data-unit]').first().waitFor();
  const how = await p.evaluate(async () => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'); const n0 = g.log.length; const done = T.press(u, f, {}); await Promise.resolve(); const named = window.seen.length; await new Promise(r => setTimeout(r, 100)); const logged = g.log.length > n0; await done; return { logged, seen: window.seen.filter(e => !e.dice) }; });
  A.ok(how.logged, 'your Press waited'); A.deepEqual(how.seen.map(e => e.text), ['Press']);
  console.log('ok: your own actions are named without a wait');
  A.deepEqual(errs, []);
  await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
