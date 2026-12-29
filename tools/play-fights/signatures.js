// Every Discipline's Signature says what it does, then what it costs in Halo: when you point at its
// tile, when you tap it on a phone, and when you read it while it isn't your turn.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/signatures.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); });
// the sixteen, from the rules page
const plain = t => t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*/g, '').trim();
const SIGS = fs.readFileSync(path.join(__dirname, '../../docs/rules/disciplines.md'), 'utf8').split('\n').map(l => /^- \*\*Signature, \*(.+?)\*\*\* · (\w+): (.*)/.exec(l)).filter(Boolean).map(m => ({ sig: m[1], slot: m[2], text: plain(m[3]) }));
const roster = {};
SIGS.forEach((s, i) => { roster['s' + i] = { name: 'Hero' + i, tier: 1, path: 'Edge', disc: 'Test', origin: 'Human', Def: 9, HP: 40, armor: 0, guard: 2, edge: 1, hit: 0, F: 3, halo: 0, vigmax: 2, reach: 0, will: false, feintCost: 2, atags: ['Unarmed'], gear: 'Fists', form: '', forms: [], abil: [], loadout: [], sig: s.sig, sigText: s.text, sigSlot: s.slot, plan: null }; });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async o => {
    const p = await (await b.newContext(Object.assign({ deviceScaleFactor: 2 }, o))).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(r => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); localStorage.setItem('ksbd-play-roster-v1', r); }, JSON.stringify(roster));
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay); return p;
  };
  const turn = async (p, i, halo) => {
    await p.evaluate(i => KSBDPlay.setup({ party: { ['c:s' + i]: 'me' }, enc: 'bridge', ask: false, speed: 0 }), i);
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 30000 });
    await p.evaluate(h => { KSBDPlay.state().turn.u.halo = h; KSBDPlay._t.render(); }, halo);
  };
  const squash = t => t.replace(/\s+/g, ' ').trim();
  // the rules' words, or play mode's own shorter ones; either way more than the Halo line
  const check = (s, got, to, where) => {
    got = squash(got); const line = 'Needs Halo 6. Using it drops Halo to ' + to + '.';
    A.ok(got.includes(line), where + ' ' + s.sig + ' has no Halo line: ' + got);
    A.ok(got.includes(s.text.slice(0, 20)), where + ' ' + s.sig + " doesn't say what it does: " + got);
    if (!got.includes(s.text)) differ.add(s.sig + '\n    rules: ' + s.text + '\n    app:   ' + got);
  }, differ = new Set();
  const tile = '[data-act="Signature"]';
  const computer = async () => {
    const p = await open({ viewport: { width: 1440, height: 900 } });
    for (let i = 0; i < SIGS.length; i++) {
      await turn(p, i, i === 0 ? 10 : 6); const t = p.locator('.kpa-side .kp-tile' + tile); await t.scrollIntoViewIfNeeded(); await p.mouse.move(5, 5); await t.hover({ force: true });
      await p.waitForFunction(n => { const e = document.querySelector('.kp-tip'); return e && !e.hidden && e.textContent.includes(n); }, SIGS[i].sig);
      check(SIGS[i], await p.locator('.kp-tip').innerText(), i === 0 ? 5 : 0, 'hover');
      const r = await p.locator('.kp-tip').boundingBox(); A.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 1440 && r.y + r.height <= 900, SIGS[i].sig + "'s card runs off the screen");
      if (SHOTS && SIGS[i].sig === 'Final Slash') await p.screenshot({ path: path.join(SHOTS, 'signature-hover.png') });
    }
  };
  const phone = async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    for (let i = 0; i < SIGS.length; i++) {
      await turn(p, i, 6); const t = p.locator('.kp-tile' + tile + ':visible').first();
      if (!await t.count()) throw new Error('no Signature tile on the phone: ' + await p.evaluate(() => document.body.innerText.slice(0, 800)));
      await t.scrollIntoViewIfNeeded(); await t.tap({ force: true }); const c = p.locator('.kp-pending:visible').first(); await c.waitFor({ timeout: 5000 });
      check(SIGS[i], await c.innerText(), 0, 'phone');
      if (SHOTS && SIGS[i].sig === 'Final Slash') { await c.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, 'signature-phone.png') }); }
    }
  };
  // while someone else is acting
  const reading = async () => {
    const p = await open({ viewport: { width: 1440, height: 900 } }), i = SIGS.findIndex(s => s.sig === 'Final Slash'); await turn(p, i, 6);
    await p.evaluate(() => { const g = KSBDPlay.state(), u = g.turn.u; g.waiting = null; g.turn = Object.assign({}, g.turn, { u: g.units.find(x => x.side === 'foe') }); g.lastMine = u.id; KSBDPlay._t.render(); });
    const t = p.locator('[data-read="Signature"]').first(); await t.scrollIntoViewIfNeeded(); await t.click(); check(SIGS[i], await p.locator('.kp-pending').innerText(), 0, 'reading');
  };
  A.equal(SIGS.length, 16); const all = await Promise.allSettled([computer(), phone(), reading()]);
  all.forEach(r => { if (r.reason) { console.log(r.reason.stack); process.exitCode = 1; } });
  if (errs.length) { console.log(errs); process.exitCode = 1; }
  if (differ.size) console.log('worded differently from the rules (not an error):\n  ' + [...differ].join('\n  '));
  if (!process.exitCode) console.log('ok: all ' + SIGS.length + ' Signatures say what they do, on a computer and a phone');
  await b.close(); srv.close();
})().catch(e => { console.log(e); process.exit(1); });
