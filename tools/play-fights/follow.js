// Following a fight: on a phone you and your target are in sight as your turn opens and
// what you can use comes first; crowds stay a readable size; a line says what was done to
// you since your last turn; whoever is attacked is marked before the dice, which say what
// they had to reach unless that's hidden.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/follow.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async opt => { const o = { ...opt }; delete o.defaultBrowserType; const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); await p.goto('http://localhost:' + srv.address().port + '/app/'); return p; };
  const start = async (p, enc, speed = 0, party = { cutter: 'me', monk: 'me' }) => {
    await p.evaluate(([party, enc, speed]) => KSBDPlay.setup({ party, enc, ask: false, speed }), [party, enc, speed]);
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter') || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  };
  const seen = p => p.evaluate(() => {
    const m = document.querySelector('.kpa-map').getBoundingClientRect(), low = (document.querySelector('.kpa-pend, .kpa-told') || document.querySelector('.kpa-bar')).getBoundingClientRect().top, g = KSBDPlay.state(), foot = Math.min(m.bottom, low);
    const ok = id => { const r = document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] .kp-av').getBoundingClientRect(); return r.top >= m.top - 2 && r.bottom <= foot + 2 && r.left >= m.left - 2 && r.right <= m.right + 2; };
    return { me: ok(g.turn.u.id), target: ok(KSBDPlay.ui.sel) };
  });

  // ---- a phone: you and your target, in every fight, and what you can use first
  let p = await open(devices['iPhone 14']);
  for (const enc of ['alley', 'bridge', 'hollows', 'praman', 'oscar', 'nightout', 'pearl', 'prison', 'pursuers']) {
    await start(p, enc); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'phone-' + enc + '.png') });
    A.deepEqual(await seen(p), { me: true, target: true }, enc + ': out of sight');
    const off = await p.evaluate(() => [...document.querySelectorAll('.kpa-acts .kp-tile')].map(e => e.classList.contains('kp-off')));
    A.deepEqual(off, off.slice().sort((a, b) => a - b), enc + ': a dimmed action comes before one you can use'); A.ok(!off[0]);
    // with an action's card open over the map
    await p.locator('.kpa-acts .kp-tile').first().click(); A.ok((await seen(p)).me, enc + ': the card hides you'); await p.locator('.kpa-pend [data-cancel]').first().click();
  }
  console.log('ok: you, your target and your usable actions are in sight');

  // ---- crowds
  await start(p, 'bridge', 0, { cutter: 'me', monk: 'me', angel: 'me' });
  for (const n of [2, 3, 4, 5]) {
    const r = await p.evaluate(n => {
      const g = KSBDPlay.state(), at = g.enc.Z.findIndex(z => z.name === 'Mid deck'); g.units.forEach((u, i) => { u.pos = i < n ? at : g.units[0].pos === at && i >= n ? 0 : u.pos; }); KSBDPlay._t.render();
      const dz = document.querySelector('.kp-dz[data-col="' + at + '"]'), h = dz.getBoundingClientRect(), t = [...dz.querySelectorAll('.kp-tok .kp-av')].map(e => e.getBoundingClientRect());
      return { n: t.length, w: Math.min(...t.map(q => q.width)), scale: h.width / dz.offsetWidth, in: t.every(q => q.left >= h.left - 1 && q.right <= h.right + 1 && q.top >= h.top - 1 && q.bottom <= h.bottom + 1), apart: t.every((q, i) => t.every((o, j) => i === j || Math.hypot(q.left - o.left, q.top - o.top) >= q.width * 0.98)) };
    }, n);
    A.equal(r.n, n); A.ok(r.w / r.scale >= 25, n + ' in a zone are ' + r.w + ' px'); A.ok(r.in && r.apart, JSON.stringify(r));
  }
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'crowd.png') });
  console.log('ok: a crowd stays readable');

  // ---- since your last turn
  await start(p, 'bridge');
  const said = await p.evaluate(async () => {
    const g = KSBDPlay.state(), u = g.turn.u, f = g.units.find(x => x.side === 'foe'), T = KSBDPlay._t; u.HP = u.maxHP = 60;
    u.since = [['hurt', 'Axe Gang', 5, 'foe'], ['miss', 'Canallan', 0, 'foe'], ['hurt', 'Axe Gang', 4, 'foe'], ['miss', 'Canallan', 0, 'foe'], ['hurt', '', 2, ''], ['fell', '<i>Toll</i>', 0, 'foe']]; g.turn.seen = g.logN; T.render();
    const a = document.querySelector('.kpa-told').innerText; g.logN++; T.render(); const b = document.querySelectorAll('.kpa-told').length; u.since = []; g.turn.seen = g.logN; g.round = 2; T.render();
    return { a, b, c: document.querySelector('.kpa-told').innerText };
  });
  A.equal(said.a.trim(), 'Since your last turn: Axe Gang hit you for 9; you took 2 damage; Canallan missed you twice; <i>Toll</i> was beaten.');
  A.ok(!said.b, 'it stays after you act'); A.equal(said.c.trim(), 'Since your last turn: nobody touched you.');
  // kept by the fight itself, for the one who was hurt, and gone once their turn ends
  const kept = await p.evaluate(async () => {
    const g = KSBDPlay.state(), T = KSBDPlay._t, me = g.turn.u, pal = g.units.find(x => x.key === 'monk'), f = g.units.find(x => x.side === 'foe'); pal.HP = pal.maxHP = 99; pal.since = []; f.pos = pal.pos;
    g.busy = true; for (let i = 0; i < 6; i++) { f.F = 5; await T.strike(f, pal, 2, { noReact: true }); } g.busy = false;
    return { pal: pal.since.map(e => e[0]), me: (me.since || []).length, name: pal.since.every(e => e[1] === f.name) };
  });
  A.ok(kept.pal.length >= 6 && kept.pal.every(k => ['hurt', 'none', 'miss'].includes(k)) && kept.name && !kept.me, JSON.stringify(kept));
  await p.context().close(); console.log('ok: what was done to you is told');

  // ---- who's attacked is marked before the dice, and the dice say what they had to reach
  for (const [name, opt] of [['phone', devices['iPhone 14']], ['computer', { viewport: { width: 1280, height: 800 } }]]) {
    p = await open(opt); await start(p, 'bridge', 1); await p.waitForFunction(() => window.KSBDDice && document.querySelector('.kp-dice canvas'));
    for (const foe of [true, false]) {
      await p.evaluate(foe => {
        const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, f = g.units.find(x => x.side === 'foe'), d = g.enc.Z; f.pos = g.enc.zid ? f.pos : f.pos; u.HP = u.maxHP = f.HP = f.maxHP = 300; g.known = {}; T.render();
        window.order = []; window.done = false; window.vs = null;
        window.eye = window.eye || new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { const c = n.classList; if (!c) return; if (c.contains('kp-fx-ring')) window.order.push('ring'); if (c.contains('kp-dicesum')) { window.order.push('dice'); window.vs = window.vs || n.innerText.replace(/\s+/g, ' '); /* the attack's; a hit's damage comes after */ } })));
        window.eye.disconnect(); window.eye.observe(document.body, { childList: true, subtree: true });
        g.busy = true; const a = foe ? f : u, t = foe ? u : f; a.F = 6; window.want = [a.id, t.id, KSBDPlay.state().log.length];
        T.strike(a, t, 3, { noReact: true }).then(() => { g.busy = false; window.done = true; });
      }, foe);
      await p.waitForSelector('.kp-fx-ring:not([hidden])', { state: 'attached' });
      await p.waitForFunction(() => !document.querySelector('.kp-board .kp-tok[data-unit="' + window.want[1] + '"]').getAnimations({ subtree: true }).some(a => isFinite(a.effect.getComputedTiming().endTime) && a.playState === 'running') && !document.querySelector('.kp-mapwrap').getAnimations().length); // it and the map have stopped sliding or shaking
      const off = await p.evaluate(() => { const r = document.querySelector('.kp-fx-ring').getBoundingClientRect(), t = document.querySelector('.kp-board .kp-tok[data-unit="' + window.want[1] + '"] .kp-av').getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - t.left - t.width / 2, r.top + r.height / 2 - t.top - t.height / 2); });
      A.ok(off < 4, name + ': the ring is ' + off + ' px off'); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'aim-' + name + (foe ? '-foe' : '') + '.png') });
      await p.waitForFunction(() => window.done && window.vs, null, { timeout: 15000 });
      const o = await p.evaluate(() => ({ order: window.order, vs: window.vs, log: KSBDPlay.state().log.slice(window.want[2]).map(e => e.html).find(h => /vs Defense/.test(h)), known: KSBDPlay.state().known }));
      A.equal(o.order[0], 'ring', name + ': ' + o.order); A.match(o.vs, /(Hit|Miss|Crit)/);
      if (foe) A.match(o.vs, /^\d+ vs Defense \d+ (Hit|Miss|Crit)/); else { const k = Object.values(o.known)[0] || {}; A.equal(/vs Defense/.test(o.vs), k.dl !== undefined && k.dl === k.dh, 'a hidden Defense shows: ' + o.vs + JSON.stringify(o.known)); }
      await p.waitForFunction(() => !document.querySelector('.kp-fx-ring'), null, { timeout: 6000 });
    }
    await p.context().close();
  }
  console.log('ok: the target is marked, then the dice say why');
  // ---- the side panel leaves enemies and the ground to the map: point at either, or hold a finger on it
  for (const flat of [true, false]) {
    p = await open({ viewport: { width: 1440, height: 810 } });
    if (!flat) { await p.context().addInitScript(() => localStorage.removeItem('ksbd-play-map3d')); await p.reload(); }
    await start(p, 'bridge'); if (!flat) await p.waitForSelector('.kp-3d', { timeout: 30000 }); await p.waitForTimeout(500);
    A.equal(await p.locator('.kpa-side .kp-scene, .kpa-side .kp-card').count(), 0);
    // a spot where the top thing is the bare ground of a zone with cover, one of open ground, and one on a foe
    const at = await p.evaluate(() => {
      const Z = KSBDPlay.state().enc.Z, out = {}, r = document.querySelector('.kpa-side').getBoundingClientRect().left;
      for (let y = 100; y < innerHeight - 60; y += 7) for (let x = 20; x < r - 20; x += 7) {
        const e = document.elementFromPoint(x, y); if (!e || !e.closest('.kp-board')) continue; const t = e.closest('.kp-tok.kp-foe'), z = e.closest('.kp-dz');
        if (t && !out.foe) out.foe = [x, y, KSBDPlay.state().units.find(u => u.id === t.dataset.unit).name];
        if (e.classList.contains('kp-hexp')) { const f = Z[+z.dataset.col].feats; if (f.length && !out.ground) out.ground = [x, y, f[0].name]; if (!f.length && !out.bare) out.bare = [x, y]; }
      }
      return out;
    });
    const pop = p.locator('.kp-pop:not([hidden])');
    await p.mouse.move(at.foe[0], at.foe[1]); await pop.waitFor({ timeout: 3000 }); A.ok((await pop.innerText()).includes(at.foe[2]) && /Its moves show here/.test(await pop.innerText()));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'point-foe-' + (flat ? 'flat' : '3d') + '.png') });
    await p.mouse.move(at.ground[0], at.ground[1]); await p.waitForFunction(n => { const e = document.querySelector('.kp-pop'); return !e.hidden && e.innerText.includes(n); }, at.ground[2], { timeout: 3000 });
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'point-ground-' + (flat ? 'flat' : '3d') + '.png') });
    A.ok(await p.evaluate(() => document.querySelector('.kp-pop').getBoundingClientRect().top >= document.querySelector('.kpa-top').getBoundingClientRect().bottom), 'the card runs off the top');
    await p.waitForTimeout(700); A.equal(await pop.count(), 1, 'it flickers'); A.ok(await p.evaluate(([x, y]) => !document.elementFromPoint(x, y).closest('.kp-pop'), at.ground));
    await p.mouse.move(at.bare[0], at.bare[1]); await p.waitForTimeout(700); A.equal(await pop.count(), 0, 'open ground has a card'); await p.context().close();
  }
  p = await open(devices['iPhone 14']); await start(p, 'bridge');
  const spot = await p.evaluate(() => { const m = document.querySelector('.kpa-map').getBoundingClientRect(), Z = KSBDPlay.state().enc.Z; for (let y = m.top + 10; y < m.bottom - 10; y += 5) for (let x = 10; x < 380; x += 5) { const e = document.elementFromPoint(x, y); if (e && e.classList.contains('kp-hexp')) { const f = Z[+e.closest('.kp-dz').dataset.col].feats; if (f.length) return [x, y, f[0].name]; } } });
  const cdp = await p.context().newCDPSession(p), pos = () => p.evaluate(() => KSBDPlay.state().turn.u.pos), was = await pos();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: spot[0], y: spot[1] }] }); await p.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(200);
  A.ok((await p.locator('.kp-pop:not([hidden])').innerText()).includes(spot[2])); A.equal(await pos(), was, 'holding a finger on the ground went there');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'hold-ground-phone.png') }); await p.context().close();
  console.log('ok: point at an enemy or the ground');

  // ---- your own Defense, Guard and Armor, and what has moved them
  for (const [name, opt, at] of [['computer', { viewport: { width: 1440, height: 810 } }, '.kpa-side .kp-r-tough'], ['phone', devices['iPhone 14'], '.kpa-bar .kpa-tough']]) {
    p = await open(opt); await start(p, 'bridge');
    const r = await p.evaluate(at => {
      const g = KSBDPlay.state(), u = g.turn.u, T = KSBDPlay._t, say = () => { T.render(); const e = document.querySelector(at); return { text: e.innerText.replace(/\s+/g, ' '), bad: e.querySelectorAll('.kp-bad').length }; };
      const plain = say(); u.pressHits = 1; u.st.Overextended = { left: 1 }; const low = say(); return { plain, low, def: u.Def + u.defBonus, guard: u.guard, armor: u.armor + u.armorBonus };
    }, at);
    for (const [k, n] of [['Def(?:ense)?', r.def], ['Guard', r.guard], ['Armor', r.armor]]) A.match(r.plain.text, new RegExp(k + ' ' + n + '\\b', 'i'), name);
    A.equal(r.plain.bad, 0); A.match(r.low.text, new RegExp('Def(?:ense)? ' + (r.def - 2) + '\\b.*Guard ' + (r.guard - 1) + '\\b', 'i')); A.equal(r.low.bad, 2, name);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'tough-' + name + '.png') }); await p.context().close();
  }
  console.log('ok: your own numbers');

  // ---- in 3D, words on the ground never print over a name or each other
  p = await open({ viewport: { width: 1440, height: 810 } }); await p.context().addInitScript(() => localStorage.removeItem('ksbd-play-map3d')); await p.reload();
  await start(p, 'bridge'); await p.waitForSelector('.kp-3d', { timeout: 30000 });
  await p.evaluate(() => { const g = KSBDPlay.state(); g.units.find(x => x.side === 'foe').pos = g.turn.u.pos; KSBDPlay._t.render(); });
  await p.waitForFunction(() => !KSBDPlay.d3.view().info().moving); await p.waitForTimeout(400);
  const over = await p.evaluate(() => {
    const box = s => [...document.querySelectorAll('.kp-board ' + s)].filter(e => getComputedStyle(e).visibility !== 'hidden' && !e.closest('.kp-dz:hover')).map(e => [e.innerText, e.getBoundingClientRect()]).filter(q => q[1].width);
    const tags = box('.kp-tag3'), words = box('.kp-dz > :is(.kp-mv, .kp-shade, .kp-colh)'), out = [], hit = (a, b) => a.left < b.right - 3 && a.right > b.left + 3 && a.top < b.bottom - 3 && a.bottom > b.top + 3;
    words.forEach((w, i) => tags.concat(words.slice(i + 1)).forEach(o => { if (hit(w[1], o[1])) out.push(w[0] + ' / ' + o[0]); })); return { out, n: words.length };
  });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'words-3d.png') });
  A.deepEqual(over.out, []); A.ok(over.n > 2, 'all the words went'); await p.context().close();
  console.log('ok: words on the map keep clear');
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
