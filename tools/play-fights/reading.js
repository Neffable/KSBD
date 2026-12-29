// While it isn't your turn, your abilities stay on the screen to read: nothing in them can
// be used, and the foes' moves don't take away what you were reading or your place in it.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/reading.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (width, height, party, url) => {
    const p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto('http://localhost:' + srv.address().port + (url || '/app/'));
    await p.evaluate(party => KSBDPlay.setup({ party, enc: 'fb', fb: { foes: [['rog', 3]], map: 'alley', lvl: 'standard' }, ask: false, speed: 2 }), party);
    // whoever only ends their turns would soon be dead
    await p.waitForFunction(() => KSBDPlay.state()); await p.evaluate(() => KSBDPlay.state().units.forEach(u => { if (u.side === 'pc') u.HP = u.maxHP = 900; }));
    return p;
  };
  const mine = p => p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  const foes = p => p.waitForFunction(() => { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); else if (w && w.kind === 'act') { const e = document.querySelector('[data-cmd=end]'); if (e) e.click(); } return !g.waiting && g.turn && g.turn.u.side === 'foe'; }, null, { timeout: 60000 });
  const names = (p, k) => p.evaluate(k => [...document.querySelectorAll('.kpa-side .kp-tile[data-' + k + ']')].map(e => e.dataset[k]).sort(), k);

  // ---- a computer, one hero
  const one = async () => { const p = await open(1440, 800, { cutter: 'me' }); await mine(p);
  const acts = await names(p, 'act'); A.ok(acts.length > 5); await foes(p);
  A.deepEqual(await names(p, 'read'), acts, 'the same abilities stay up'); A.equal((await names(p, 'act')).length, 0, 'and none can be used');
  A.match(await p.textContent('.kpa-side .kp-readnow'), /is acting/); A.equal(await p.locator('.kpa-side .kp-spent').count(), 0);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'reading.png') });
  // drawing it changes nothing in the fight
  A.ok(await p.evaluate(() => { const s = () => { const g = KSBDPlay.state(); return JSON.stringify([g.turnNo, g.turn, g.units].map(x => JSON.stringify(x, (k, v) => k === 'def' ? undefined : v && v.id && k === 'u' ? v.id : v))); }, a = s(); KSBDPlay._t.render(); KSBDPlay._t.render(); return a === s(); }), 'reading changed the fight');
  // the hover card survives the foes' moves
  const at = await p.evaluate(() => { const e = document.querySelector('.kpa-side .kp-tile[data-read="Strike"]'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await p.mouse.move(...at); await p.waitForFunction(() => { const e = document.querySelector('.kp-tip'); return e && !e.hidden; });
  A.ok(await p.evaluate(() => { KSBDPlay._t.render(); const e = document.querySelector('.kp-tip'); return !e.hidden && /Strike/.test(e.textContent); }), 'a redraw took the card away');
  // a tap opens it to read; it's still open when the turn comes round, and Back gives the actions
  A.ok(await p.evaluate(() => { const s = () => { const g = KSBDPlay.state(); return JSON.stringify([g.turnNo, g.units.map(u => [u.F, u.pos, u.HP])]); }, a = s(); document.querySelector('.kpa-side [data-read="Strike"]').click(); return a === s(); }), 'a tap did something');
  A.equal(await p.locator('.kpa-side .kp-pending').count(), 1); A.equal(await p.locator('.kpa-side [data-go]').count(), 0);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'reading-card.png') });
  await mine(p); A.equal(await p.locator('.kpa-side .kp-pending').count(), 1, 'your turn closed what you were reading');
  await p.click('.kpa-side [data-read=""]'); A.equal(await p.locator('.kpa-side .kp-pending').count(), 0); A.ok((await names(p, 'act')).length > 5);
  // the place it was scrolled to while waiting is kept when the turn comes round
  await foes(p); await p.evaluate(() => { document.querySelector('.kpa-side').scrollTop = 150; KSBDPlay._t.render(); }); await mine(p);
  A.equal(await p.evaluate(() => document.querySelector('.kpa-side').scrollTop), 150, 'lost the place');
  // the stances can be read too
  await foes(p); await p.evaluate(() => document.querySelector('[data-readst="open"]').click()); A.equal(await p.locator('.kp-stbox').count(), 1);
  A.equal(await p.locator('.kp-stbox [data-stance]:not([disabled])').count(), 0); await p.evaluate(() => document.querySelector('.kp-stbox [data-readst="close"]').click()); A.equal(await p.locator('.kp-stbox').count(), 0);
  await p.context().close();

  };

  // ---- two heroes: a portrait shows the other's
  const two = async () => { const p = await open(1440, 800, { cutter: 'me', angel: 'me' }); await mine(p); await foes(p);
  const me = () => p.textContent('.kpa-side .kp-me b'), a = await me();
  await p.evaluate(a => { const g = KSBDPlay.state(), u = g.units.find(u => u.side === 'pc' && !u.crew && u.name !== a); document.querySelector('.kpa-side .kp-pp[data-unit="' + u.id + '"]').click(); }, a);
  A.notEqual(await me(), a); await p.context().close(); };

  // ---- the computer plays everyone: nothing of yours to read
  const none = async () => { const p = await open(1440, 800, { cutter: 'ai' }); await p.waitForFunction(() => KSBDPlay.state().turn); A.equal(await p.locator('[data-read]').count(), 0); await p.context().close(); };

  // ---- a phone: a button on the bar
  const phone = async () => { const p = await open(390, 800, { cutter: 'me' }); await mine(p); await foes(p); await p.evaluate(() => document.querySelector('.kpa-wait [data-sheet]').click());
  await p.waitForTimeout(400); A.equal(await p.evaluate(() => { KSBDPlay._t.render(); return getComputedStyle(document.querySelector('.kpa-sheet')).animationName; }), 'none', 'the sheet slides up again on every redraw');
  A.ok(await p.locator('.kpa-sheetb .kp-tile[data-read]').count() > 5); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'reading-phone.png') }); await p.context().close(); };

  const quick = async () => { const p = await open(1100, 650, { cutter: 'me' }); const l = await p.evaluate(() => Object.keys(KSBDPlay.heroes).filter(k => (KSBDPlay.heroes[k].T || 1) === 1 && !/^c:/.test(k))); await p.context().close(); A.ok(l.length >= 6); return l; };
  // ---- every quick-start hero draws for reading
  const every = async () => { for (const k of await quick()) { const p = await open(1100, 650, { [k]: 'me' }); await mine(p); await foes(p); A.ok((await names(p, 'read')).length > 4, k); await p.context().close(); } };
  await Promise.all([one().then(two), every(), none().then(phone)]);
  A.deepEqual(errs, []); console.log('ok: your abilities stay up between turns'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
