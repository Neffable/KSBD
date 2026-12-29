// The app redraws only what changed (PATCH in play.js). After a run of random taps the screen has to be
// just what drawing all of it afresh gives: the same page, with everything in the same place.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/patch.js /tmp/site
// ONLY=phone runs one kind of screen, SEEDS=1,2,3 picks the fights
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = process.argv[2], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const SCREENS = { wide: [1366, 768, 'flat'], three: [1366, 768, 'on'], small: [900, 600, 'flat'], phone: [390, 800, 'flat'], side: [800, 390, 'flat'] };
const PARTIES = [{ cutter: 'me', monk: 'me' }, { cutter: 'me', monk: 'ai' }];
const TAPS = 36, EVERY = 4;

// in the page: tap something at random, as someone playing might
const tap = () => {
  const vis = q => [...document.querySelectorAll('#ksbd-play ' + q)].filter(e => e.offsetParent && !e.disabled && e.getAttribute('aria-disabled') !== 'true'), any = l => l[Math.floor(Math.random() * l.length)];
  const g = KSBDPlay.state(), ask = vis('.kp-mopt, [data-pushto]'), roll = Math.random(); let e;
  if (ask.length) e = any(ask);
  else if (g.waiting && g.waiting.kind === 'choose') { g.waiting.resolve(any(g.waiting.ready)); return 'choose'; }
  else if (vis('.kp-pending .kp-main, .kpa-pend .kp-main').length && roll < 0.6) e = any(vis('.kp-pending .kp-main, .kpa-pend .kp-main'));
  else e = any(roll < 0.45 ? vis('.kp-tile[data-act]') : roll < 0.55 ? vis('[data-tgt], [data-sheet]') : roll < 0.65 ? vis('[data-cmd=log], [data-cmd=help], [data-game=menu], .kpa-sheet [data-sheet]') : roll < 0.75 ? vis('[data-move], [data-stance], [data-zoomfit], [data-pick]') : roll < 0.85 ? vis('[data-cancel], [data-sheet=""], .kpa-sheet button') : roll < 0.93 ? vis('[data-cmd=undo]') : vis('[data-cmd=end]'));
  if (!e || /setup|again/.test(e.dataset.cmd || '') || e.closest('.kg-menu') && e.dataset.game !== 'menu') return '';
  const name = JSON.stringify({ ...e.dataset }); e.click(); return name;
};
// in the page: what is on the screen, without what is only passing
const look = () => {
  document.getAnimations().forEach(a => { if (a.effect && isFinite(a.effect.getComputedTiming().endTime)) a.finish(); });
  const root = document.getElementById('ksbd-play'), c = root.firstChild.cloneNode(true), out = [];
  c.querySelectorAll('.kp-3dbar, .kp-zoomfit').forEach(e => e.remove());
  const PASS = /^(kp-fx-.*|kp-hit.*|kp-under|kg-new|kp-shake|kp-evflash|kp-nudge)$/;
  (function walk(e, d) {
    if (e.nodeType === 3) { if (e.nodeValue.trim()) out.push(' '.repeat(d) + e.nodeValue.trim()); return; }
    if (e.nodeType !== 1) return;
    out.push(' '.repeat(d) + '<' + e.tagName + [...e.attributes].filter(a => a.name !== 'style' && a.name !== 'points' && (e.tagName !== 'CANVAS' || a.name === 'class')).map(a => a.name + '=' + (a.name === 'class' ? a.value.split(/\s+/).filter(x => x && !PASS.test(x)).sort().join(' ') : a.value)).sort().map(x => ' ' + x).join(''));
    e.childNodes.forEach(n => walk(n, d + 1));
  })(c, 0);
  const at = [...root.querySelectorAll('.kp-dz, .kp-tok, .kp-av, .kp-tile, .kp-modal, .kp-mbox, .kpa-log, .kp-log li:last-child, .kpa-side, .kpa-bar, .kpa-pend, .kpa-sheetb, .kp-zoomfit, .kp-3dbar, .kpa-top, .kp-order')].map(e => { const r = e.getBoundingClientRect(); return { n: e.tagName + '.' + String(e.className).split(' ').filter(c => !PASS.test(c)).slice(0, 2).join('.') + ' ' + (e.dataset.unit || e.dataset.col || e.dataset.act || ''), r: [r.left, r.top, r.width, r.height].map(x => Math.round(x * 10) / 10) }; });
  return { out, at };
};
(async () => {
  const b = await chromium.launch(), bad = [], errs = []; let checks = 0;
  const run = async (kind, seed) => {
    const [width, height, map] = SCREENS[kind], ctx = await b.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), p = await ctx.newPage(), did = [];
    p.on('pageerror', e => errs.push(kind + ' ' + seed + ' ' + e.stack));
    await p.addInitScript(([seed, map]) => { window.KSBD_RELAY = ''; localStorage['ksbd-play-map3d'] = localStorage['ksbd-play-map3d-touch'] = map; let s = seed * 7919 + 1; Math.random = () => { s = s * 16807 % 2147483647; return s / 2147483647; }; }, [seed, map]);
    await p.goto('http://localhost:' + srv.address().port + '/app/');
    await p.evaluate(party => KSBDPlay.setup({ party, enc: 'alley', ask: true, speed: 0, map: '', gm: '' }), PARTIES[seed % PARTIES.length]);
    if (map === 'on') { await p.waitForFunction(() => KSBDPlay.d3.now === true, null, { timeout: 30000 }); await p.evaluate(() => KSBDPlay.d3.view().loaded()); }
    const ready = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return !g || g.over || g.waiting && !g.busy || document.querySelector('#ksbd-play .kp-mopt, #ksbd-play [data-pushto]'); }, null, { timeout: 20000 });
    for (let i = 1; i <= TAPS; i++) {
      await ready(); if (await p.evaluate(() => !KSBDPlay.state() || !!KSBDPlay.state().over)) break;
      did.push(await p.evaluate(tap)); await ready();
      if (i % EVERY) continue;
      await p.waitForTimeout(map === 'on' ? 250 : 60);
      const r = await p.evaluate(look => { const f = eval(look); KSBDPlay._t.render(); const a = f(); window.KSBD_REDRAW = true; KSBDPlay._t.render(); window.KSBD_REDRAW = false; return new Promise(done => setTimeout(() => { const b = f(); done({ a, b }); }, 0)); }, '(' + look + ')');
      checks++;
      const { a, b: c } = r, n = c.out.findIndex((x, i) => x !== a.out[i]);
      if (n >= 0 || a.out.length !== c.out.length) { const k = n < 0 ? c.out.length : n; bad.push(kind + ' ' + seed + ' tap ' + i + ' ' + did.slice(-EVERY).join(' ') + '\n   kept:  ' + a.out.slice(Math.max(0, k - 1), k + 3).join(' | ') + '\n   fresh: ' + c.out.slice(Math.max(0, k - 1), k + 3).join(' | ')); }
      else { const m = c.at.map((x, i) => i).filter(i => { const x = c.at[i], y = a.at[i]; return !y || x.n !== y.n || x.r.some((v, j) => Math.abs(v - y.r[j]) > 1.5); }); if (m.length) bad.push(kind + ' ' + seed + ' tap ' + i + ' ' + did.slice(-EVERY).join(' ') + m.slice(0, 3).map(i => '\n   moved: ' + JSON.stringify(a.at[i]) + ' fresh ' + JSON.stringify(c.at[i])).join('') + ' (' + m.length + ')'); }
    }
    await ctx.close();
  };
  const jobs = []; (process.env.SEEDS || '1,2,3,4').split(',').forEach(s => Object.keys(SCREENS).filter(k => !process.env.ONLY || k === process.env.ONLY).forEach(k => jobs.push([k, +s])));
  await Promise.all([0, 1, 2, 3].map(async () => { let j; while ((j = jobs.shift())) await run(...j).catch(e => errs.push(j.join(' ') + ' ' + e.stack)); }));
  // what the mouse is over stays put, so no move of it says so again: its card has to come back by itself, or still come
  if (!process.env.ONLY || process.env.ONLY === 'wide') {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(); p.on('pageerror', e => errs.push('hover ' + e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage['ksbd-play-map3d'] = 'flat'; }); await p.goto('http://localhost:' + srv.address().port + '/app/');
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'alley', ask: true, speed: 0, map: '', gm: '' }));
    await p.waitForFunction(() => { const w = KSBDPlay.state() && KSBDPlay.state().waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !KSBDPlay.state().busy; });
    for (const wait of [0, 500]) {
      await p.mouse.move(5, 400); await p.waitForFunction(() => document.querySelector('.kp-tip').hidden);
      await p.locator('.kpa-side .kp-tile[data-act="Strike"]').hover(); await p.waitForTimeout(wait); await p.evaluate(() => KSBDPlay._t.render()); await p.waitForTimeout(500);
      checks++; if (await p.evaluate(() => { const t = document.querySelector('.kp-tip'); return t.hidden || !/Strike/.test(t.textContent); })) bad.push('hover: a redraw ' + wait + ' ms in took the card away');
    }
  }
  await b.close(); srv.close();
  if (bad.length || errs.length || !checks) { console.log(bad.slice(0, 12).join('\n') + '\n' + errs.slice(0, 5).join('\n')); console.log(bad.length + ' of ' + checks + ' looks differ, ' + errs.length + ' errors'); process.exit(1); }
  console.log('patch: ok, ' + checks + ' looks the same');
})();
