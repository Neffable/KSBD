// The 3D dice show exactly what the fight rolled, the screen waits for them to land,
// a tap or a key puts them down at once, and a fight never needs them.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/dice.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (o, before) => {
    const c = await b.newContext(Object.assign({ viewport: { width: 1280, height: 800 } }, o)), p = await c.newPage();
    p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => {
      window.KSBD_RELAY = ''; window.throws = [];
      let lib; Object.defineProperty(window, 'KSBDDice', { get: () => lib, set: v => { const make = v.create; lib = Object.assign({}, v, { create: (...a) => { const t = make(...a), roll = t.roll; t.roll = o => { window.throws.push(o); return roll(o); }; return t; } }); }, configurable: true });
    });
    if (before) await p.addInitScript(before);
    await p.goto(U + '/app/'); return p;
  };
  const start = async (p, speed) => {
    await p.evaluate(speed => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'alley', ask: true, speed }), speed);
    await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }, null, { timeout: 60000 });
    await p.evaluate(() => { const w = KSBDPlay.state().waiting; if (w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter')); });
    await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
  };
  // a Strike straight through the engine, so the test doesn't depend on who stands where; drawn as in a turn
  const strike = (p, times = 1) => p.evaluate(times => {
    const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe' && x.kind !== 'mob') || g.units.find(x => x.side === 'foe');
    f.pos = u.pos; f.HP = f.maxHP = 500; g.busy = true; window.logAt = g.log.length; window.struck = false;
    (async () => { for (let i = 0; i < times; i++) { u.F = 6; await T.strike(u, f, 3, {}); } g.busy = false; window.struck = true; })();
  }, times);
  const ready = p => p.waitForFunction(() => window.KSBDDice && document.querySelector('.kp-dice canvas'));
  const rolling = p => p.evaluate(() => !document.querySelector('.kp-diceshield').hidden);
  const lines = p => p.evaluate(() => KSBDPlay.state().log.slice(window.logAt).filter(e => /d20 \d+/.test(e.html)).map(e => ({ nat: +/d20 (\d+)/.exec(e.html)[1], d6: ((e.m || []).map(x => /d6 \[([^\]]*)\]/.exec(x)).filter(Boolean)[0] || [, ''])[1].split(', ').filter(Boolean).map(Number) })));

  // ---- every number lands on top, on a wide map and a tall one
  let p = await open(); await start(p, 1); await ready(p);
  const bad = await p.evaluate(() => {
    const out = [], D = (sides, value) => ({ sides, value, kept: true, color: '#000000', ink: '#ffffff' }); let flat = 0, n = 0;
    for (const [w, h] of [[22, 14], [12, 17]]) for (const from of ['pc', 'foe']) for (let v = 1; v <= 20; v++) {
      const dice = [D(20, v), D(6, v % 6 + 1), D(6, (v + 2) % 6 + 1)], r = KSBDDice.read(dice, w, h, from); n++; if (!r.rolled) flat++;
      if (r.faces.join() !== dice.map(d => d.value).join()) out.push([v, r.faces]);
    }
    return { out, flat, n };
  });
  A.deepEqual(bad.out, []); A.ok(bad.flat < bad.n * 0.35, bad.flat + ' of ' + bad.n + ' throws never settled');
  console.log('ok: ' + bad.n + ' throws read right (' + bad.flat + ' leaned and would be thrown again)');

  // ---- the dice on the map are the ones in the log, and the screen waits for them
  for (let i = 0; i < 4; i++) {
    const seen = await p.evaluate(() => window.throws.length), html = await p.evaluate(() => document.querySelector('.kp-log ol').innerHTML);
    await strike(p); await p.waitForFunction(() => !document.querySelector('.kp-diceshield').hidden);
    A.equal(await p.evaluate(() => document.querySelector('.kp-log ol').innerHTML), html, 'the log gave the roll away');
    if (SHOTS && !i) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(SHOTS, 'dice-rolling.png') }); }
    await p.waitForFunction(() => document.querySelector('.kp-dicesum')); if (SHOTS && !i) await p.screenshot({ path: path.join(SHOTS, 'dice-landed.png') });
    await p.waitForFunction(() => window.struck && document.querySelector('.kp-diceshield').hidden);
    A.notEqual(await p.evaluate(() => document.querySelector('.kp-log ol').innerHTML), html);
    const l = (await lines(p))[0], t = (await p.evaluate(() => window.throws)).slice(seen);
    // a hit throws its damage dice once the d20 is down: a wager of 3 is one of them
    const hurt = await p.evaluate(() => KSBDPlay.state().log.slice(window.logAt).map(e => /Damage: 1d6 \[(\d)\]/.exec(e.html)).filter(Boolean).map(m => +m[1]));
    A.equal(t.length, 1 + hurt.length); if (hurt.length) A.deepEqual(t[1].dice.map(d => [d.sides, d.value, d.kept]), [[6, hurt[0], true]]);
    if (hurt.length) A.equal(t[1].dice[0].color, '#b3171d', 'damage dice are red');
    const d20 = t[0].dice.filter(d => d.sides === 20 && d.kept); A.deepEqual(d20.map(d => d.value), [l.nat]);
    A.deepEqual(t[0].dice.filter(d => d.sides === 6).map(d => d.value), l.d6);
  }
  console.log('ok: the dice match the log, and the log waits');

  // ---- they lie there about three seconds, the fight goes on under them, and a tap or a key clears them
  const lying = () => p.evaluate(() => !document.querySelector('.kp-dice').hidden);
  const lands = async () => { await strike(p); await p.waitForFunction(() => window.struck && document.querySelector('.kp-diceshield').hidden); };
  await lands(); await p.waitForTimeout(1900); A.ok(await lying(), 'gone too soon');
  A.equal(await p.evaluate(() => +getComputedStyle(document.querySelector('.kp-dice')).opacity), 1); A.ok(await p.evaluate(() => !document.elementFromPoint(300, 400).closest('.kp-dice, .kp-diceshield')), 'they are in the way');
  await p.waitForTimeout(1700); A.equal(await lying(), false, 'still there');
  for (const how of ['tap', 'key', 'question']) {
    await lands(); A.ok(await lying());
    if (how === 'tap') await p.mouse.click(4, 400); else if (how === 'key') await p.keyboard.press('Shift');
    else await p.evaluate(() => { KSBDPlay._t.askModal(null, 'Well?', '', [{ label: 'Yes', v: 1 }]); KSBDPlay._t.render(); });
    A.equal(await lying(), false, how + ' did not clear them');
  }
  await p.locator('.kp-mopt').last().click(); console.log('ok: they lie there, out of the way');

  // ---- a tap, and a key, put them down
  for (const how of ['tap', 'key']) {
    await strike(p); await p.waitForFunction(() => !document.querySelector('.kp-diceshield').hidden);
    if (how === 'tap') await p.mouse.click(300, 400); else await p.keyboard.press('Enter');
    A.equal(await rolling(p), false, how + ' did not skip'); const n = await p.evaluate(() => window.throws.length); await p.waitForFunction(() => window.struck);
    A.equal(await p.evaluate(() => window.throws.length), n, 'the damage dice came anyway');
  }
  // ---- off, and Instant
  const n0 = await p.evaluate(() => window.throws.length);
  await p.evaluate(() => { document.querySelector('[data-game="menu"]').click(); }); await p.click('.kg-menu [data-diceset="off"]'); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dice-menu.png') });
  A.ok(await p.locator('.kg-menu [data-diceset="off"].kp-on').count(), 'the menu closed'); await p.evaluate(() => document.querySelector('.kg-menu [data-game="menu"]').click());
  await strike(p); await p.waitForFunction(() => window.struck); A.equal(await p.evaluate(() => window.throws.length), n0);
  await p.evaluate(() => { localStorage.setItem('ksbd-play-dice', 'on'); KSBDPlay.ui.setup.speed = 0; });
  await strike(p); await p.waitForFunction(() => window.struck); A.equal(await p.evaluate(() => window.throws.length), n0); await p.context().close();
  console.log('ok: tap, key, off and Instant');

  // ---- no WebGL, no file, less movement
  p = await open({}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
  await start(p, 1); await p.waitForTimeout(500); await strike(p); await p.waitForFunction(() => window.struck); A.equal(await p.evaluate(() => window.throws.length), 0); await p.context().close();
  p = await open(); await p.route('**/play-dice.js*', r => r.abort()); await start(p, 1); await strike(p); await p.waitForFunction(() => window.struck); await p.context().close();
  p = await open({ reducedMotion: 'reduce' }); await start(p, 1); await ready(p); await strike(p); await p.waitForFunction(() => window.struck); A.ok((await p.evaluate(() => window.throws)).every(t => t.still)); await p.context().close();
  console.log('ok: no WebGL, no file, less movement');

  // ---- a phone
  p = await open({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await start(p, 1); await ready(p); await strike(p); await p.waitForFunction(() => !document.querySelector('.kp-diceshield').hidden);
  await p.waitForTimeout(350); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dice-phone-rolling.png') });
  await p.waitForFunction(() => document.querySelector('.kp-dicesum')); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'dice-phone.png') });
  const sum = await p.evaluate(() => { const r = document.querySelector('.kp-dicesum').getBoundingClientRect(), m = document.querySelector('.kpa-map').getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; });
  A.ok(sum, 'the total is off the map'); await p.context().close();

  A.deepEqual(errs, []); console.log('ok: dice'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
