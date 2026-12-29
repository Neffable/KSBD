// Nothing jumps when an ability is picked: the app's side panel, the phone's row of
// abilities and the builder's list of trees stay where they were scrolled to.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/steady.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (url, width, height) => { const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; }); await p.goto(U + url); return p; };
  const fight = async (width, height) => {
    const p = await open('/app/', width, height);
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'fb', fb: { foes: [['rog', 2]], map: 'alley', lvl: 'standard' }, ask: true, speed: 0 }));
    await turn(p); return p;
  };
  const turn = async p => { await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }); await p.evaluate(() => { const w = KSBDPlay.state().waiting; if (w.kind === 'choose') w.resolve(w.ready[0]); }); await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; }); await p.waitForTimeout(60); };
  const get = (p, s, k) => p.evaluate(([s, k]) => document.querySelector(s)[k], [s, k]);
  const set = (p, s, k, v) => p.evaluate(([s, k, v]) => { document.querySelector(s)[k] = v; return document.querySelector(s)[k]; }, [s, k, v]);
  const click = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, s);

  // ---- a computer: every ability, from a scrolled panel
  for (const [w, h] of [[1440, 800], [1100, 650]]) {
    const p = await fight(w, h), acts = await p.evaluate(() => [...new Set([...document.querySelectorAll('.kpa-side .kp-tile[data-act]')].map(e => e.dataset.act))]);
    A.ok(acts.length > 5);
    for (const a of acts) {
      const top = await set(p, '.kpa-side', 'scrollTop', 120); A.equal(top, 120);
      if (SHOTS && a === acts[0]) await p.screenshot({ path: path.join(SHOTS, 'steady-' + w + '-before.png') });
      const me = await p.evaluate(() => document.querySelector('.kpa-side .kp-me').getBoundingClientRect().top);
      await click(p, '.kpa-side .kp-tile[data-act="' + a + '"]');
      const r = await p.evaluate(() => { const s = document.querySelector('.kpa-side'), c = s.querySelector('.kp-pending'), q = s.getBoundingClientRect(), k = c && c.getBoundingClientRect(); return { top: s.scrollTop, max: s.scrollHeight - s.clientHeight, me: s.querySelector('.kp-me').getBoundingClientRect().top, card: !!c, seen: !k || k.top >= q.top - 1 && (k.bottom <= q.bottom + 1 || k.top <= q.top + 1) }; });
      A.ok(r.card, a + ' opened no card'); A.ok(r.seen, a + ': its card is out of view');
      if (r.top !== Math.min(120, r.max)) A.ok(r.top > 120, a + ': the panel jumped up to ' + r.top); else if (r.max >= 120) A.ok(Math.abs(r.me - me) < 2, a + ': the hero moved');
      if (SHOTS && a === acts[0]) await p.screenshot({ path: path.join(SHOTS, 'steady-' + w + '-after.png') });
      await click(p, '.kpa-side [data-cancel]'); A.equal(await get(p, '.kpa-side', 'scrollTop'), 120, a + ': Back lost the place');
    }
    // scrolled further down, the card is still brought into view, and Back returns
    const deep = await set(p, '.kpa-side', 'scrollTop', 420); await click(p, '.kpa-side .kp-tile[data-act]');
    A.ok(await p.evaluate(() => document.querySelector('.kpa-side .kp-pending h4').getBoundingClientRect().top >= document.querySelector('.kpa-side').getBoundingClientRect().top - 1));
    await click(p, '.kpa-side [data-cancel]'); A.equal(await get(p, '.kpa-side', 'scrollTop'), deep);
    // the next hero's turn starts at the top
    const who = await p.evaluate(() => KSBDPlay.state().waiting.u.id); await set(p, '.kpa-side', 'scrollTop', 120); await click(p, '[data-cmd=end]');
    await p.waitForFunction(id => { const w = KSBDPlay.state().waiting, o = [...document.querySelectorAll('.kp-mbox [data-mopt]')].pop(); if (o) { o.click(); return false; } return w && (w.kind === 'choose' || w.u && w.u.id !== id); }, who, { timeout: 8000 }); await turn(p);
    A.equal(await get(p, '.kpa-side', 'scrollTop'), 0); await p.close();
  }

  // ---- a phone: the row of abilities, scrolled sideways
  const m = await fight(390, 800); const left = await set(m, '.kpa-acts', 'scrollLeft', 200); A.equal(left, 200);
  await click(m, '.kpa-acts .kp-tile:nth-child(5)'); A.ok(await m.locator('.kpa-pend').count()); A.equal(await get(m, '.kpa-acts', 'scrollLeft'), 200);
  await click(m, '.kpa-pend [data-cancel]'); A.equal(await get(m, '.kpa-acts', 'scrollLeft'), 200); await m.close();

  // ---- the character builder: the list of trees
  const c = await open('/app/creator/', 1440, 800); await click(c, '.kc-steps [data-v=trees]');
  A.equal(await set(c, '.kc-tlist', 'scrollTop', 100), 100); await click(c, '.kc-mnode'); A.equal(await get(c, '.kc-tlist', 'scrollTop'), 100);

  A.deepEqual(errs, []); console.log('ok: nothing jumps'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
