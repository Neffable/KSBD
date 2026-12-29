// The hero panel: a portrait ringed with health, Flame and Halo gauges, tokens for what's left of
// the turn, one row of statuses and counters, and the picked target's numbers on its own button.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/hero-panel.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (who, o, url) => {
    const p = await (await b.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }, o))).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
    await p.goto('http://localhost:' + srv.address().port + (url || '/app/')); await p.waitForFunction(() => window.KSBDPlay, null, { timeout: 15000 });
    await p.evaluate(who => KSBDPlay.setup({ party: Object.fromEntries(who.map(k => [k, 'me'])), enc: 'bridge', ask: false, speed: 0 }), who);
    await p.waitForFunction(k => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === k) || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, who[0], { timeout: 60000 });
    if (o && o.isMobile) await p.evaluate(() => { KSBDPlay.ui.sheet = 'turn'; KSBDPlay._t.render(); });
    return p;
  };
  // (the diamonds are turned squares, whose corners count as spilling)
  // words cut off or spilling out, anywhere but the tiles and the names that are meant to shorten
  const spills = p => p.evaluate(() => [...document.querySelectorAll('.kp-panel .kp-medal *, .kp-panel .kp-r-tough, .kp-panel .kp-r-turn *, .kp-panel .kp-chips > *, .kp-panel .kp-party *, .kp-panel .kp-tgts *')].filter(e => !e.classList.contains('kp-toki')).filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 2 || e.getBoundingClientRect().right > e.closest('.kp-panel').getBoundingClientRect().right + 1).map(e => e.className + ': ' + e.textContent));
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const busy = p => p.evaluate(() => {
    const g = KSBDPlay.state(), u = g.turn.u, f = g.units.find(x => x.side === 'foe');
    u.HP = Math.floor(u.maxHP * 0.4); u.vig = 3; u.F = 6; u.halo = 4; g.turn.acts = 1; g.turn.pressed = true; u.pos = f.pos; u.line = { id: f.id, n: 3 }; u.nextBoon = 1; u.nextBoonWhy = 'the crowd';
    u.st.Bleeding = { src: f.id, left: 99 }; u.st.Hatred = { src: f.id, left: 2 }; u.hated = f.id; f.st.Dazed = { src: u.id, left: 2 }; g.waiting.t = KSBDPlay.ui.sel = f.id; KSBDPlay._t.render(); return f.name;
  });
  const said = p => p.evaluate(() => { const q = s => [...document.querySelectorAll('.kp-panel ' + s)], t = e => e.innerText.replace(/\s+/g, ' ').trim(); return { strip: q('.kp-pp').map(t), hp: t(q('.kp-r-hp')[0]), flame: q('.kp-r-flame i.kp-on').length, halo: q('.kp-r-halo i.kp-on').length, note: t(q('.kp-medn')[0]), lit: q('.kp-tok1.kp-lit').map(t), out: q('.kp-tok1:not(.kp-lit)').map(t), acts: q('.kp-toki .kp-pipa').length, chips: q('.kp-chips .kp-slot, .kp-chips .kp-st').filter(e => !e.closest('.kp-pass')).map(t), recap: q('.kp-recap').length, on: q('.kp-tg.kp-on').map(t), tgt: q('.kp-tgtst').map(t) }; });

  // alone, untouched: no row of portraits, no line that says nothing happened
  let p = await open(['cutter']), s = await p.evaluate(() => { const g = KSBDPlay.state(); g.round = 2; g.turn.u.since = []; KSBDPlay._t.render(); }).then(() => said(p));
  A.deepEqual(s.strip, []); A.equal(s.recap, 0); A.equal(s.acts, 2); A.deepEqual(s.lit, ['Actions', 'Move', 'Press', 'Strike', 'Interrupt']); A.deepEqual(s.chips, ['The Line 0']); A.match(s.note, /at 6 Halo/); A.deepEqual(await spills(p), []);
  await shot(p, 'alone');
  // "?" says what the colors and keys mean, by button and by key
  A.equal(await p.locator('.kp-legend').count(), 0); await p.locator('.kp-help').click(); A.equal(await p.locator('.kp-lgl').count(), 5); A.ok(await p.locator('.kp-keys').isVisible()); await p.keyboard.press('?'); A.equal(await p.locator('.kp-legend').count(), 0);
  // the stance is cut to two lines; tapping it opens the whole of it
  await p.locator('.kp-stance').first().click(); A.ok(await p.locator('.kp-stbox .kp-stnow').isVisible()); await p.context().close();
  console.log('ok: a quiet turn');

  for (const [n, o] of [['computer', {}], ['phone', { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true }]]) {
    p = await open(['cutter', 'monk', 'white', 'angel'], o); const foe = await busy(p); s = await said(p);
    A.equal(s.strip.length, 4); A.equal(s.strip.filter(x => /Acting$/.test(x)).length, 1); A.match(s.hp, /^\d+\/\d+ \+3$/); A.equal(s.flame, 6); A.equal(s.halo, 4); A.match(s.note, /^Halo active/);
    A.equal(s.acts, 1); A.deepEqual(s.out, ['Press']); A.deepEqual(s.chips, ['Bloodied', 'Bleeding', 'Hatred: ' + foe, 'The Line 3: ' + foe, 'Next attack +1 boon']);
    A.equal(s.on.length, 1); A.ok(s.on[0].startsWith(foe + ' Close, in reach') && /Flame \d+ · Guard \d+/.test(s.on[0]) && s.on[0].endsWith('The Line 3'), s.on[0]); A.deepEqual(s.tgt, ['On ' + foe + ': Dazed']); A.deepEqual(await spills(p), [], n);
    await shot(p, 'busy-' + n); await p.context().close();
  }
  console.log('ok: a busy turn, on a computer and a phone');

  // every quick-start hero fits, with nothing blank; and the rules page, which has no icons
  const keys = await (async () => { const q = await open(['cutter']), k = await q.evaluate(() => Object.keys(KSBDPlay.heroes).filter(k => !KSBDPlay.heroes[k].custom)); await q.context().close(); return k; })();
  await Promise.all([0, 1, 2, 3].map(async i => { for (let j = i; j < keys.length; j += 4) { const q = await open([keys[j]]); A.deepEqual(await spills(q), [], keys[j] + ', ' + await q.evaluate(() => KSBDPlay.state().turn.acts) + ' actions'); A.equal(await q.locator('.kp-r-tough strong').evaluateAll(e => e.filter(x => !x.textContent).length), 0); await q.context().close(); } }));
  p = await open(['cutter', 'monk'], {}, '/rules/play/'); await busy(p); A.deepEqual(await spills(p), []); A.ok(!/undefined/.test(await p.locator('.kp-panel').first().innerText())); await shot(p, 'rules-page'); if (SHOTS) await p.locator('.kp-panel').first().screenshot({ path: path.join(SHOTS, 'rules-page.png') });
  console.log('ok: every hero, and the rules page');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
