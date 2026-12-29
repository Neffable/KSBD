// The app's battle map on a computer: it fills the window under the bar, the log and
// the hero's panel, and whoever acts, their target and their steps stay clear of those.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/full-map.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const ENCS = ['alley', 'bridge', 'hollows', 'praman', 'oscar', 'nightout', 'pearl', 'prison', 'pursuers'];

async function size(b, w, h) {
  const errs = [], p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1 }); p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); await p.goto('http://localhost:' + srv.address().port + '/app/');
  const start = async (enc, speed = 0) => {
    await p.evaluate(([enc, speed]) => KSBDPlay.setup({ party: { cutter: 'me' }, enc, ask: false, speed }), [enc, speed]);
    await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && g.waiting.kind === 'act' && !g.busy; });
  };
  // what's clear of the panels, and which of these are out of it
  const look = () => p.evaluate(() => {
    const q = s => document.querySelector(s), box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const top = box(q('.kpa-main')).t, right = box(q('.kpa-side')).l, log = q('.kpa-log') && box(q('.kpa-log')), g = KSBDPlay.state();
    const hid = e => { const r = box(e), out = Math.max(top - r.t, r.r - right, -r.l, r.b - innerHeight); return out > 3 || log && r.l < log.r - 3 && r.b > log.t + 3; };
    const tok = u => q('.kp-board .kp-tok[data-unit="' + u.id + '"] .kp-av'), pc = g.units.find(u => u.side === 'pc');
    return { map: box(q('.kpa-map')), board: box(q('.kp-board')), clear: { w: right, h: innerHeight - top }, hero: hid(tok(pc)),
      foes: g.units.filter(u => u.side === 'foe' && tok(u) && hid(tok(u))).map(u => u.name), panel: box(q('.kpa-side')), btn: q('.kp-zoomfit') && box(q('.kp-zoomfit')),
      zones: g.enc.Z.length, hex: box(q('.kp-dz')).w, hexes: [...document.querySelectorAll('.kp-dz')].filter(z => { const r = box(z), o = { x: (r.l + r.r) / 2, y: (r.t + r.b) / 2 }; return o.y < top || o.x > right || o.y > innerHeight || o.x < 0; }).length };
  });
  for (const enc of ENCS) {
    const at = enc + ' at ' + w; await start(enc); let v = await look();
    A.deepEqual([v.map.l, v.map.t, v.map.w, v.map.h].map(Math.round), [0, 0, w, h], at + ': the map is not the whole window');
    A.ok(!v.hero, at + ': the hero opens hidden');
    const lost = v.foes;
    A.ok(v.btn.r <= v.panel.l, at + ': the zoom button is under the panel');
    // there is ground in every corner that no panel covers
    A.ok(await p.evaluate(() => { const l = document.querySelector('.kpa-map .kp-ground').getBoundingClientRect(); return l.left <= 0 && l.top <= 0 && l.right >= innerWidth && l.bottom >= innerHeight; }), at + ': bare corners');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, enc + '-' + w + '.png') });
    // wherever they end up, the hero comes into the clear
    for (let i = 0; i < v.zones; i++) {
      await p.evaluate(i => { const u = KSBDPlay.state().units.find(u => u.side === 'pc'); u.pos = i; KSBDPlay._t.render(); }, i);
      A.ok(!(await look()).hero, at + ': hidden in zone ' + i);
    }
    // each target in turn, picked with the panel
    for (const t of await p.locator('.kpa-side [data-tgt]').all()) {
      const id = await t.getAttribute('data-tgt'); await t.click();
      A.ok(await p.evaluate(id => { const r = document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] .kp-av').getBoundingClientRect(), s = document.querySelector('.kpa-side').getBoundingClientRect(); return r.left >= -3 && r.right <= s.left + 3 && r.top >= document.querySelector('.kpa-main').getBoundingClientRect().top - 3 && r.bottom <= innerHeight + 3; }, id), at + ': the target is hidden');
    }
    // the whole map, clear of the panels
    if (await p.locator('.kp-zoomfit', { hasText: 'Whole map' }).count()) await p.locator('.kp-zoomfit').click();
    v = await look(); A.equal(v.hexes, 0, at + ': the whole map is not in view'); A.ok(v.board.w <= v.clear.w && v.board.h <= v.clear.h);
    // everyone was in sight at the start, unless that would make the hexes too small to tap (autoZoom)
    A.ok(!lost.length || v.hex < 106, at + ': opened with ' + lost + ' out of sight');
  }
  // opening and shutting the log leaves the board its size, and a redraw leaves it where it was dragged
  await start('bridge'); const a = await look(); await p.click('.kpa-log [data-cmd=log]'); const c = await look();
  A.ok(Math.abs(a.board.w - c.board.w) < 3, 'the log resized the board ' + a.board.w + ' to ' + c.board.w); await p.click('.kpa-log [data-cmd=log]');
  const spot = await p.evaluate(() => { const v = document.querySelector('.kpa-map'); v.scrollTop = 7; v.scrollLeft = 3; const was = [v.scrollTop, v.scrollLeft]; KSBDPlay._t.render(); const n = document.querySelector('.kpa-map'); return [was, [n.scrollTop, n.scrollLeft]]; });
  A.deepEqual(spot[0], spot[1], 'a redraw moved the map');
  // resized to a phone and back: no padding is left behind
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(250); A.equal(await p.evaluate(() => document.querySelector('.kpa-map').style.padding), '');
  A.ok(await p.evaluate(() => { const b = document.querySelector('.kp-board').getBoundingClientRect(); return [...document.querySelectorAll('.kp-ground')].every(c => c.getBoundingClientRect().left >= b.left - 2); }), 'phones draw only the board');
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); A.ok(!(await look()).hero);
  A.deepEqual(errs, []); await p.close(); console.log(w + 'x' + h, 'ok');
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all([[2576, 912], [1920, 1000], [1280, 720], [1000, 650]].map(s => size(b, ...s)));
  await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
