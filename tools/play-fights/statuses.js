// The Status row in a fight's side panel: pointing at a status says what it does, who it
// comes from and how long it lasts; tabbing to it or tapping it does the same.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/statuses.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async o => {
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay, null, { timeout: 15000 });
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0 }));
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter') || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
    return p;
  };
  const give = (p, st) => p.evaluate(st => { const g = KSBDPlay.state(), u = g.turn.u, f = g.units.find(x => x.side === 'foe'); u.st = {}; Object.keys(st).forEach(k => { u.st[k] = { left: st[k], src: f.id }; }); u.hated = f.id; u.since = [['status', 'Hatred', 0, ''], ['status', 'Dazed', 0, '']]; g.turn.seen = g.logN; KSBDPlay._t.render(); return f.name; }, st);
  const tip = p => p.evaluate(() => { const t = document.querySelector('.kp-tip'), r = t.getBoundingClientRect(); return t.hidden ? null : { text: t.innerText.replace(/\s+/g, ' ').trim(), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  const chip = (p, s) => p.locator('.kp-stt[data-st="' + s + '"]').first();

  let p = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const foe = await give(p, { Hatred: 1, Dazed: 2, Overextended: 99, Poisoned: 99 });
  await chip(p, 'Hatred').hover(); let t = await tip(p);
  A.ok(t && t.in); A.match(t.text, /^Hatred .*against anyone but the one you hate take a curse/i); A.ok(t.text.includes('You hate ' + foe + '.'), t.text); A.match(t.text, /Lasts until the end of this turn\.$/);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'hatred.png') });
  await chip(p, 'Dazed').hover(); t = await tip(p); A.match(t.text, /^Dazed .*one action.*until the end of your next turn\.$/i);
  await chip(p, 'Overextended').hover(); t = await tip(p); A.match(t.text, /−2 Defense.*Lasts until your next turn\.$/);
  await p.mouse.move(900, 300); A.equal(await tip(p), null, 'the note stays after the mouse has left');
  A.match(await p.evaluate(() => document.querySelector('.kp-recap').innerText), new RegExp("you're Dazed; you have Hatred of " + foe));
  await p.keyboard.press('Tab'); await chip(p, 'Poisoned').focus(); A.match((await tip(p)).text, /Purge/);
  // every status a fight can give has words of its own
  const all = ['Read the Line', 'Bleeding', 'Blinded', 'Concealed', 'Dazed', 'Disarmed', 'Exposed', 'Overextended', 'Guarded', 'Ready', 'Hatred', 'Immobile', 'Knotted', 'Pacified', 'Poisoned', 'Prone', 'Sealed', 'Stunned', 'Vulnerable', 'Weakened', 'Marked'];
  await give(p, Object.fromEntries(all.map(s => [s, 1])));
  for (const s of all) { await chip(p, s).hover(); t = await tip(p); A.ok(t && t.in && t.text.length > s.length + 30 && /\byour?\b/i.test(t.text), s + ': ' + JSON.stringify(t)); }
  console.log('ok: pointing at a status says what it does');

  // Read the Line shows on the foe that was Pressed, in the target's row, until the Strike
  const row = await p.evaluate(async () => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, f = g.units.find(x => x.side === 'foe'), out = []; u.st = {}; u.has['Read the Line'] = 1; u.pos = f.pos; u.F = 9; g.waiting.t = f.id;
    const see = () => { T.render(); const e = [...document.querySelectorAll('.kp-tgtst .kp-st')].find(x => /Read the Line/.test(x.textContent)); out.push(e ? e.title : ''); };
    see(); await T.press(u, f); see(); await T.strike(u, f, 4, {}); see(); return out; });
  A.equal(row[0], ''); A.match(row[1], /their next Strike against it gets \+2 to hit; lasts until the end of this turn \(from Mathra\)/); A.equal(row[2], '');
  console.log('ok: Read the Line is on the foe until the Strike');

  // Still Mind: no question about the status you're immune to, one about the others, and its name over your head either way
  const over = () => p.evaluate(() => [...document.querySelectorAll('.kp-fx-act')].map(e => e.textContent).join()), modal = p.locator('.kp-modal');
  await p.evaluate(() => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u; KSBDPlay.ui.setup.speed = 1; KSBDPlay.ui.setup.ask = true; u.st = {}; u.roundFlags = {}; u.has['Still Mind'] = 1; u.once.ironWill = true; u.mind = 'Dazed'; T.setStatus(u, 'Dazed', 1, g.units.find(x => x.side === 'foe')); T.settleScars(); T.render(); });
  A.equal(await over(), 'Still Mind'); A.equal(await modal.count(), 0, 'asked about the status they are immune to');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'still-mind-immune.png') });
  await p.waitForTimeout(1800); A.equal(await over(), 'Still Mind', 'it goes too soon'); await p.waitForTimeout(1500); A.equal(await over(), '');
  await p.evaluate(() => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u; T.setStatus(u, 'Pacified', 1, g.units.find(x => x.side === 'foe')); T.settleScars(); });
  await modal.waitFor(); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'still-mind-ask.png') });
  await modal.locator('button', { hasText: 'Ignore Pacified' }).click(); await p.waitForTimeout(100); A.equal(await over(), 'Still Mind');
  A.equal(await p.evaluate(() => !!KSBDPlay.state().turn.u.st.Pacified), false);
  console.log("ok: Still Mind asks, except about the status you're immune to, and shows its name");

  // a tablet has no mouse
  p = await open({ viewport: { width: 1180, height: 820 }, hasTouch: true }); await give(p, { Hatred: 1 });
  await chip(p, 'Hatred').tap(); A.match((await tip(p)).text, /^Hatred/i); await chip(p, 'Hatred').tap(); A.equal(await tip(p), null);
  console.log('ok: a tap does the same');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
