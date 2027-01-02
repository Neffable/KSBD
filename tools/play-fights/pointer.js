// The mouse pointer over a foe says what the picked ability costs there, in Flame.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/pointer.js /tmp/site [screenshot folder]   (ONLY=3d|flat|page)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const kinds = [['3d', 1440, 900, 'on', '/app/'], ['flat', 1440, 900, 'off', '/app/'], ['page', 1200, 1400, 'off', '/rules/play/']];

async function run(b, [name, width, height, d3, url]) {
  const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(d => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', d); }, d3);
  await p.goto('http://localhost:' + srv.address().port + url);
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0, confirm: true, hideFoes: false }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter') || w.ready[0]); return w && w.kind === 'act' && w.u.key === 'cutter' && !g.busy; }, null, { timeout: 60000 });
  // two foes beside the Cutter, neither a mob; the rest far off
  const ids = await p.evaluate(() => {
    const g = KSBDPlay.state(), u = g.waiting.u, mid = g.enc.Z.findIndex(z => z.name === 'Mid deck'), far = g.enc.D[mid].indexOf(Math.max(...g.enc.D[mid])), fs = g.units.filter(x => x.side === 'foe');
    u.F = 10; u.hit = 60; u.HP = u.maxHP = 90; g.units.forEach(x => { x.pos = x.side === 'pc' ? mid : far; });
    fs.sort((a, b) => (a.kind === 'mob') - (b.kind === 'mob')); fs.slice(0, 2).forEach(f => { f.pos = mid; }); fs.forEach(f => { f.HP = f.maxHP = 200; f.intReady = false; });
    KSBDPlay.ui.sel = fs[0].id; KSBDPlay._t.render(); return fs.map(f => f.id);
  });
  if (name === '3d') await p.waitForFunction(() => KSBDPlay.d3.now); await p.waitForTimeout(name === '3d' ? 1500 : 600);
  const ok = (c, m, x) => A.ok(c, name + ': ' + m + (x === undefined ? '' : ' ' + JSON.stringify(x)));
  const spot = id => p.evaluate(id => { const e = document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] :is(.kp-body3, .kp-av)'); if (!document.querySelector('#ksbd-play[data-app]')) e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = r.left + r.width * ((i * 5) % 12) / 12, y = r.top + r.height * ((j * 5) % 12) / 12, h = document.elementFromPoint(x, y), t = h && h.closest('.kp-tok'); if (t && t.dataset.unit === id) return [x, y]; } return null; }, id);
  const over = async id => { const q = await spot(id); ok(q, 'nowhere to point at ' + id); await p.mouse.move(q[0] - 2, q[1]); await p.mouse.move(...q); await p.waitForTimeout(60); return q; };
  // the price on the pointer where the mouse is, or 0
  const says = q => p.evaluate(q => { const c = getComputedStyle(document.elementFromPoint(...q)).cursor, m = /^url\("?data:image\/svg\+xml,(.*?)"?\)/.exec(c), t = m && />\u2212(\d+)</.exec(decodeURIComponent(m[1])); return t ? +t[1] : 0; }, q);
  const pick = id => p.evaluate(id => { const c = document.querySelector('.kp-pending [data-cancel]'); if (c) c.click(); document.querySelector('.kp-tile[data-act="' + id + '"]').click(); }, id), set = n => p.evaluate(n => document.querySelector('.kp-wset [data-wset="' + n + '"]').click(), n), F = () => p.evaluate(() => KSBDPlay.state().turn.u.F);

  let q = await over(ids[0]); ok(!await says(q), 'nothing picked, nothing to pay');
  await pick('Press'); q = await over(ids[0]); ok(!await says(q), 'a Press is free');
  await pick('Feint'); q = await over(ids[0]); const feint = await says(q); ok(feint > 0 && feint < 4, 'a Feint', feint);
  await pick('Strike'); q = await over(ids[0]); ok(await says(q) === 3, 'the least that will do', await says(q)); await set(10); ok(await says(q) === 10, 'all in', await says(q));
  const wide = await p.evaluate(async q => { const u = /url\("(.*?)"\)/.exec(getComputedStyle(document.elementFromPoint(...q)).cursor)[1], i = new Image(); i.src = u; await i.decode(); window.PIC = u; return i.naturalWidth; }, q); ok(wide > 30 && wide <= 128, 'the browser can draw it', wide);
  if (SHOTS) { // a screenshot leaves the pointer out, so its picture is put where it would be
    await p.evaluate(([x, y]) => { const i = new Image(); i.id = 'pic'; i.src = PIC; i.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;left:' + (x - 2) + 'px;top:' + (y - 2) + 'px'; document.body.append(i); }, q);
    await p.waitForTimeout(100); await p.screenshot({ path: path.join(SHOTS, name + '-pointer.png') }); await p.evaluate(() => document.getElementById('pic').remove());
  }
  await set(4); ok(await says(q) === 4, 'an amount changes it without moving the mouse', await says(q));
  await p.evaluate(id => { KSBDPlay.state().units.find(u => u.id === id).guard = 6; KSBDPlay._t.render(); }, ids[1]);
  const q2 = await over(ids[1]), dear = await says(q2); ok(dear > 4, 'a foe with more Guard costs more', dear);
  q = await over(ids[0]); const was = await F(), n = await says(q); ok(n === 4, 'back on the first', n);
  await p.mouse.click(...q); await p.waitForFunction(() => { const g = KSBDPlay.state(); return !g.busy && g.turn.struck; });
  ok(was - await F() === n, 'and the hit costs what it said', [was, await F(), n]); await p.waitForTimeout(200); ok(!await says(q), 'gone afterwards');

  // ---- Wide Arc hits them both, so it has one price over either: what the lowest Guard asks
  await p.evaluate(async () => {
    const h = KSBDPlay.heroes.cutter, o = { party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0, confirm: true, hideFoes: false }; KSBDPlay.setup(o);
    h.custom = true; h.loadout.push('Wide Arc'); h.atags = ['Bladed']; KSBDPlay.setup(o);
    for (let i = 0; i < 400; i++) { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter')); if (w && w.kind === 'act' && !g.busy) break; await new Promise(r => setTimeout(r, 25)); }
    h.custom = false; h.loadout.pop(); delete h.atags;
    const g = KSBDPlay.state(), u = g.waiting.u, mid = g.enc.Z.findIndex(z => z.name === 'Mid deck'); u.F = 5; u.hit = 60; u.HP = u.maxHP = 90;
    window.W = g.units.filter(x => x.side === 'foe'); g.units.forEach(x => { x.pos = mid; }); W.forEach((f, i) => { f.HP = f.maxHP = 200; f.intReady = false; f.guard = i ? 9 : 3; }); KSBDPlay._t.render();
  });
  if (name === '3d') await p.waitForTimeout(1500);
  const wd = await p.evaluate(() => W.map(f => f.id)); await pick('Wide Arc'); await set(3);
  for (const id of wd) { q = await over(id); ok(await says(q) === 3, 'one price for a sweep', [id, await says(q)]); }
  await p.mouse.click(...q); await p.waitForFunction(() => { const g = KSBDPlay.state(); return !g.busy && g.turn.struck; }); ok(await F() === 2, 'and it pays that', await F());

  // ---- running the foes: the same, over a hero
  if (name === 'flat') {
    await p.evaluate(async () => {
      KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0, confirm: true, gm: 'host' });
      for (let i = 0; i < 400; i++) { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'foe') break; g.units.forEach(x => { if (x.side === 'foe') { x.F = 6; x.reach = 4; } }); if (w && w.kind === 'choose') w.resolve(w.ready[0]); else if (w && w.kind === 'act') { const e = document.querySelector('[data-cmd="end"]'); if (e) e.click(); } await new Promise(r => setTimeout(r, 25)); }
    });
    await p.waitForTimeout(400);
    const o = await p.evaluate(() => { const w = KSBDPlay.state().waiting, o = w.opts.find(o => o.min !== undefined && !o.off && o.t); if (!o) return null; KSBDPlay.ui.sel = o.t; KSBDPlay._t.render(); [...document.querySelectorAll('[data-gmo]')].find(e => e.dataset.gmo === o.key).click(); return { t: o.t, max: o.max, min: o.min }; });
    ok(o, 'a foe can Strike'); q = await over(o.t); ok(await says(q) === o.max, 'a foe all in', [await says(q), o]);
    await p.evaluate(n => document.querySelector('[data-gmw="' + n + '"]').click(), o.min); ok(await says(q) === o.min, 'and its smallest', [await says(q), o]);
  }
  A.deepEqual(errs, [], name); console.log('ok: ' + name); await p.context().close();
}
(async () => {
  const b = await chromium.launch(), only = process.env.ONLY; let bad = 0;
  for (const k of kinds.filter(k => !only || k[0] === only)) await run(b, k).catch(e => { bad++; console.log('FAIL ' + k[0] + ': ' + e.stack.split('\n').slice(0, 7).join('\n')); });
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
