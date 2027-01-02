// Questions in a fight: answered by tapping a fighter or a hex on the map, with the box dragged about or folded
// away, on the 3D map, the flat map, a phone and the rules page. (together.js has a shared fight's.)
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/ask.js /tmp/site [screenshot folder]   (ONLY=3d|flat|phone|page)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const phone = Object.assign({}, devices['iPhone 14']); delete phone.defaultBrowserType;
const kinds = [['3d', { viewport: { width: 1440, height: 900 } }, 'on', '/app/'], ['flat', { viewport: { width: 1440, height: 900 } }, 'off', '/app/'], ['phone', phone, 'off', '/app/'], ['page', { viewport: { width: 1200, height: 1000 } }, 'off', '/rules/play/']];

async function run(b, [name, opt, d3, url]) {
  const p = await (await b.newContext(opt)).newPage(), errs = [], touch = name === 'phone';
  p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(d => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', d); }, d3);
  await p.goto('http://localhost:' + srv.address().port + url);
  const ok = (c, m, x) => A.ok(c, name + ': ' + m + (x === undefined ? '' : ' ' + JSON.stringify(x)));
  const tap = async q => { ok(q, 'nowhere to tap'); if (touch) await p.touchscreen.tap(...q); else await p.mouse.click(...q); await p.waitForTimeout(80); };
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); };
  const settle = () => p.waitForTimeout(name === '3d' ? 900 : 450);
  // a point on the map where the pointer really lands on the fighter or the hex
  const spot = (kind, id) => p.evaluate(([kind, id]) => {
    const e = document.querySelector(kind === 'on' ? '.kp-board .kp-tok[data-unit="' + id + '"] :is(.kp-body3, .kp-av)' : '.kp-board .kp-col[data-col="' + id + '"] .kp-hexp'), r = e.getBoundingClientRect(), n = 14, at = [];
    for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) at.push([i / n, j / n]);
    at.sort((a, b) => Math.hypot(a[0] - .5, a[1] - .5) - Math.hypot(b[0] - .5, b[1] - .5));
    for (const [i, j] of at) { const x = r.left + r.width * i, y = r.top + r.height * j, h = document.elementFromPoint(x, y); if (h && (kind === 'on' ? (h.closest('.kp-tok') || { dataset: {} }).dataset.unit === id : h === e)) return [x, y]; }
    return null;
  }, [kind, id]);
  // (once it has finished popping up, which a busy computer can take a while over)
  const box = () => p.evaluate(async () => { await Promise.all(document.querySelector('.kp-askbox').getAnimations().map(a => a.finished.catch(() => 0))); const r = document.querySelector('.kp-askbox').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
  const open = () => p.evaluate(() => !!KSBDPlay.ui.modal);
  // ask it outright, on the hero's turn, as an ability would
  const ask = kind => p.evaluate(kind => {
    const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), Z = g.enc.Z; window.GOT = undefined;
    const near = g.enc.D[u.pos].map((d, i) => d === 1 ? i : -1).filter(i => i >= 0), foes = g.units.filter(x => x.side === 'foe');
    const opts = kind === 'zone' ? near.map(z => ({ label: Z[z].name, text: 'One band away', v: z + 1, z })).concat([{ label: 'Stay here', v: 0 }])
      : kind === 'foe' ? foes.map(f => ({ label: f.name, v: f })).concat([{ label: 'Leave it', v: null }])
      : kind === 'two' ? foes.map(f => ({ label: 'Strike ' + f.name, v: f })).concat(foes.map(f => ({ label: 'Bite ' + f.name, v: f }))) : [{ label: 'Yes', v: 1 }, { label: 'No', v: 0 }];
    KSBDPlay._t.askModal(u, 'A question', 'Which?', opts, kind === 'zone' ? 'kp-mgrid' : '').then(v => { window.GOT = v && v.id || v; });
    return { near, foes: foes.map(f => f.id) };
  }, kind);

  // ---- the Duellist's Challenge, before the first round: tap the second foe
  await p.evaluate(() => { const h = KSBDPlay.heroes.cutter; h.custom = true; h.disc = 'Duellist'; KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: true, speed: 0, hideFoes: false }); });
  await p.waitForFunction(() => KSBDPlay.ui.modal && KSBDPlay.ui.modal.title === 'Challenge', null, { timeout: 30000 });
  if (name === '3d') await p.waitForFunction(() => KSBDPlay.d3.now); await p.waitForTimeout(name === '3d' ? 1500 : 700);
  await shot('challenge');
  const second = await p.evaluate(() => KSBDPlay.ui.modal.opts[1].v.id);
  ok(await p.locator('.kp-board .kp-tok.kp-tgtable').count() === 2, 'both foes are lit');
  if (name !== '3d') ok(/255, 106, 72|224, 100, 74/.test(await p.evaluate(() => getComputedStyle(document.querySelector('.kp-board .kp-tgtable .kp-cb') || document.querySelector('.kp-board .kp-tgtable .kp-av')).boxShadow)), 'and it shows');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.kp-asking')).backgroundColor) === 'rgba(0, 0, 0, 0)', 'the screen is not darkened');
  await tap(await spot('on', second));
  ok(await p.evaluate(id => JSON.stringify(KSBDPlay.state().units.find(u => u.key === 'cutter').duel) === JSON.stringify([id]), second), 'the foe tapped is Challenged');
  await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter')); return w && w.kind === 'act' && !KSBDPlay.state().busy; }, null, { timeout: 30000 }); await settle();

  // ---- a hex; what isn't lit does nothing, and neither do the panel's buttons
  let q = await ask('zone'); await settle(); await shot('zone');
  ok(await p.locator('.kp-board .kp-zpick').count() === q.near.length && await p.locator('.kp-board .kp-reach').count() === 0, 'only the hexes to pick are lit');
  let r = await box(); ok(r.x >= 0 && r.y >= 0 && r.r <= r.vw && r.b <= r.vh, 'the box is on the screen', r);
  await p.evaluate(() => { document.querySelector('[data-cmd="end"], [data-act]').click(); }); ok(await open(), 'the panel waits');
  let at = null, z; for (z of q.near) if ((at = await spot('z', z))) break;
  await tap(at); ok(!await open() && await p.evaluate(() => GOT) === z + 1, 'the hex tapped is the answer', [z, await p.evaluate(() => GOT)]);

  // ---- fighters, and the numbers and buttons still answer
  q = await ask('foe'); await settle(); await tap(await spot('on', q.foes[0])); ok(await p.evaluate(() => GOT) === q.foes[0], 'the foe tapped is the answer');
  await ask('foe'); await p.locator('.kp-askbox [data-mopt="2"]').click(); ok(await p.evaluate(() => GOT) === null, 'the box still answers');
  if (!touch) { await ask('foe'); await p.keyboard.press('2'); ok(await p.evaluate(() => GOT) === q.foes[1], 'and so does the keyboard'); }
  // two answers about one foe: only the box can say which
  await ask('two'); await settle(); ok(await p.locator('.kp-board .kp-tgtable').count() === 0, 'nobody is lit'); await tap(await spot('on', q.foes[0])); ok(await open(), 'a tap says nothing'); await p.locator('.kp-askbox [data-mopt="0"]').click();
  // pointing at a choice shows it
  if (!touch) { await ask('foe'); await settle(); await p.locator('.kp-askbox [data-mopt="1"]').hover(); ok(await p.evaluate(() => document.querySelector('.kp-board .kp-askhot').dataset.unit) === q.foes[1], 'the choice shows on the map'); const s = await spot('on', q.foes[0]); await p.mouse.move(...s); ok(await p.evaluate(() => document.querySelector('.kp-askbox .kp-askhot').dataset.mopt) === '0', 'and the other way round'); await p.keyboard.press('1'); }

  // ---- the box: dragged, kept there for the next one, never off the screen, folded, put back
  await ask('yes'); await settle(); r = await box(); ok(await p.locator('.kp-askhow').count() === 0, 'nothing to tap for a yes or no');
  const drag = async (dx, dy) => {
    const g = await p.evaluate(() => { const r = document.querySelector('.kp-askh h3').getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; });
    if (touch) { const c = await p.context().newCDPSession(p), t = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await t('touchStart', ...g); await t('touchMove', g[0] + dx / 2, g[1] + dy / 2); await t('touchMove', g[0] + dx, g[1] + dy); await t('touchEnd'); }
    else { await p.mouse.move(...g); await p.mouse.down(); await p.mouse.move(g[0] + dx / 2, g[1] + dy / 2); await p.mouse.move(g[0] + dx, g[1] + dy); await p.mouse.up(); }
    await p.waitForTimeout(80);
  };
  const dy = r.y > 300 ? -200 : 200; await drag(0, dy); let m = await box(); ok(Math.abs(m.y - r.y - dy) < 25 || touch && m.y < r.y - 100, 'it goes where it is dragged', [r, m]); await shot('moved');
  await p.locator('.kp-askbox [data-mopt="0"]').click(); await ask('yes'); await settle(); let n = await box(); ok(Math.abs(n.y - m.y) < 3 && Math.abs(n.x - m.x) < 3, 'the next one opens there', [m, n]);
  ok(await p.evaluate(() => !!localStorage.getItem('ksbd-play-ask')), 'and it is kept');
  await drag(-3000, -3000); n = await box(); ok(n.x >= 0 && n.y >= 0, 'not off the screen', n); await drag(3000, 3000); n = await box(); ok(n.r <= n.vw && n.b <= n.vh, 'nor off the other side', n);
  await p.locator('[data-askfold]').click(); await p.waitForTimeout(80); m = await box(); ok(m.h < 80 && await open(), 'folded', m); await p.locator('[data-askfold]').click(); await p.waitForTimeout(80); ok((await box()).h > m.h + 40, 'and back');
  if (!touch) { await p.locator('.kp-askh h3').dblclick(); await p.waitForTimeout(80); ok(await p.evaluate(() => !localStorage.getItem('ksbd-play-ask')), 'a double-click puts it back'); }
  await p.locator('.kp-askbox [data-mopt="0"]').click(); ok(!await open(), 'answered');
  A.deepEqual(errs, [], name); console.log('ok: ' + name); await p.context().close();
}
(async () => {
  const b = await chromium.launch(), only = process.env.ONLY; let bad = 0;
  await Promise.all(kinds.filter(k => !only || k[0] === only).map(k => run(b, k).catch(e => { bad++; console.log('FAIL ' + k[0] + ': ' + e.stack.split('\n').slice(0, 6).join('\n')); })));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
