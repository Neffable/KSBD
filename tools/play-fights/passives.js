// The side panel's "In play" row and its passives: what a hero has built up (The Line, and
// against whom), and what they have that no button shows, each with a note to point at or tap.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/passives.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (o, who, custom) => {
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
    // saved as the creator saves one
    if (custom) await p.addInitScript(([id, c]) => { localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ [id]: c })); }, [who.slice(2), Object.assign({ id: who.slice(2) }, custom)]);
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay, null, { timeout: 15000 });
    await p.evaluate(([who, custom]) => {
      KSBDPlay.setup({ party: { [who]: 'me' }, enc: 'bridge', ask: false, speed: 0 });
    }, [who, custom]);
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
    return p;
  };
  const tip = p => p.evaluate(() => { const t = document.querySelector('.kp-tip'), r = t.getBoundingClientRect(); return t.hidden ? null : { text: t.innerText.replace(/\s+/g, ' ').trim(), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  const now = p => p.evaluate(() => [...document.querySelectorAll('.kp-r-now .kp-note')].map(e => e.textContent));
  const pass = p => p.evaluate(() => [...document.querySelectorAll('.kp-pass .kp-note')].map(e => e.textContent));
  const note = (p, t) => p.locator('.kp-note', { hasText: t }).first();

  let p = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }, 'cutter'), t;
  A.deepEqual(await now(p), ['The Line 0']); await note(p, 'The Line 0').hover(); t = await tip(p); A.ok(t.in); A.match(t.text, /Press a foe to gain a stack/);
  const foe = await p.evaluate(async () => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, f = g.units.find(x => x.side === 'foe'); u.pos = f.pos; await T.press(u, f); await T.press(u, f); u.nextBoon = 1; u.nextBoonWhy = 'the crowd'; T.render(); return f.name; });
  A.deepEqual(await now(p), ['The Line 2: ' + foe, 'Next attack +1 boon']);
  A.equal(await p.locator('.kp-pass[open]').count(), 0); await p.locator('.kp-pass summary').click();
  await note(p, 'The Line 2').hover(); t = await tip(p); A.ok(t.in); A.ok(t.text.includes('next Bladed Strike against ' + foe + ' deals +2 damage'), t.text);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'the-line.png') });
  await p.mouse.move(700, 300); A.equal(await tip(p), null);
  // on the map it stands on the foe, not on Mathra, and in the target's row and card. Pressing another moves it, a Strike spends it
  const line = () => p.evaluate(() => { const g = KSBDPlay.state(), on = {}; g.units.forEach(u => { const e = document.querySelector('.kp-tok[data-unit="' + u.id + '"] .kp-sts'), m = e && /The Line \d+/.exec(e.textContent); if (m) on[u.name] = m[0]; }); return on; });
  A.deepEqual(await line(), { [foe]: 'The Line 2' });
  A.match(await p.evaluate(() => [...document.querySelectorAll('.kp-tg.kp-on .kp-tgline')].map(e => e.textContent + ': ' + e.title).join()), /The Line 2: Mathra's next Bladed Strike against it deals \+2 damage/);
  const fid = await p.evaluate(() => KSBDPlay.state().units.find(x => x.side === 'foe').id);
  await p.locator('.kp-tok[data-unit="' + fid + '"]').hover(); await p.waitForFunction(() => /The Line 2\s+Mathra's next Bladed Strike/.test((document.querySelector('.kp-scst') || {}).textContent || ''), null, { timeout: 5000 });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'the-line-on-the-foe.png') });
  await p.mouse.move(700, 20);
  const next = await p.evaluate(async () => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, f = g.units.filter(x => x.side === 'foe')[1]; await T.press(u, f); T.render(); return f.name; });
  A.deepEqual(await line(), { [next]: 'The Line 1' });
  A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.kp-tg .kp-tgline')].map(e => [e.parentNode.dataset.tgt === KSBDPlay.state().units.filter(x => x.side === 'foe')[1].id, e.textContent])), [[true, 'The Line 1']]); // whoever is targeted
  // the Strike adds it to the damage and spends it (a foe with bodies to spare, so it isn't gone just because the foe is)
  const dealt = await p.evaluate(async () => { const g = KSBDPlay.state(), T = KSBDPlay._t, u = g.turn.u, f = g.units.filter(x => x.side === 'foe')[1], n = g.log.length; f.bodies = f.startBodies = 40; f.Def = -20; u.F = 9; await T.strike(u, f, 4, {}); T.render(); return g.log.slice(n).map(e => e.html).join(' | '); });
  A.match(dealt, /The Line \+1/);
  A.deepEqual(await line(), {}); A.ok((await now(p)).includes('The Line 0'));
  A.deepEqual(await pass(p), ['One Cut', 'Clean Line', 'Edge of Intent', 'Half-Step', 'Try Again', 'Own Mind', 'Steady Hand', 'Iron Will', 'Hair-Fine Edge', 'Parting Cut']);
  await note(p, 'Half-Step').hover(); A.match((await tip(p)).text, /After a Press, move one band for free/);
  await note(p, 'Hair-Fine Edge').hover(); A.match((await tip(p)).text, /ignore 1 Armor\. Off until Halo 3\./);
  await p.evaluate(() => { KSBDPlay.state().turn.u.halo = 3; KSBDPlay._t.render(); }); await p.mouse.move(700, 300); await note(p, 'Hair-Fine Edge').hover(); A.ok(!/Off until/.test((await tip(p)).text));
  // opening it lasts through the fight's redraws
  await p.evaluate(() => KSBDPlay._t.render()); A.equal(await p.locator('.kp-pass[open]').count(), 1);
  await p.locator('.kp-pass summary').click(); await p.waitForTimeout(50); await p.evaluate(() => KSBDPlay._t.render()); A.equal(await p.locator('.kp-pass[open]').count(), 0);
  console.log('ok: The Line, its foe and the passives are on the panel');

  // every quick-start hero, at every Tier: nothing with a button, everything with words
  const keys = await p.evaluate(() => Object.keys(KSBDPlay.heroes).filter(k => !KSBDPlay.heroes[k].custom));
  const one = async k => {
    const q = await open({ viewport: { width: 1440, height: 900 } }, k);
    const r = await q.evaluate(() => ({ on: [...document.querySelectorAll('.kp-pass .kp-note')].map(e => [e.textContent, e.dataset.note.length]), tiles: [...document.querySelectorAll('.kp-tile .kp-tl')].map(e => e.textContent), bad: [...document.querySelectorAll('.kp-r-now .kp-note')].filter(e => !e.dataset.note).length }));
    A.ok(r.on.length, k); A.equal(r.bad, 0); r.on.forEach(([n, l]) => { A.ok(l > 10, k + ' ' + n + ' has no words'); A.ok(!r.tiles.includes(n), k + ' ' + n + ' has a button too'); });
    console.log('  ' + k + ': ' + r.on.map(x => x[0]).join(', ')); await q.context().close();
  };
  await Promise.all([0, 1, 2, 3].map(async i => { for (let j = i; j < keys.length; j += 4) await one(keys[j]); }));
  console.log('ok: so are every quick-start hero\'s');

  // your own character: from the plan the creator saved
  const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(n => ({ name: 'Gift ' + n, text: 'It does ' + n + ' <b>& more</b>' }));
  p = await open({ viewport: { width: 1180, height: 820 }, hasTouch: true }, 'c:test', { name: 'Tester', disc: 'Cutter', path: 'Edge', tier: 1, Def: 11, HP: 13, armor: 0, guard: 3, edge: 3, hit: 1, form: 'First Cut', abil: ['Draw and Cut', 'Parting Cut'], loadout: ['Draw and Cut'], atags: ['Bladed'], gear: 'Sword (Medium)', halo3: 'Hair-Fine Edge: your Strikes ignore 1 Armor.', sig: 'Final Slash', plan: { actions: [{ name: 'Draw and Cut', text: 'x' }], always: many, watch: [{ name: 'Parting Cut', text: 'When a foe Withdraws from Close, Strike it.' }], once: [{ name: 'Draw and Cut', text: '', ref: true }] } });
  A.equal(await p.locator('.kp-pass[open]').count(), 0); await p.locator('.kp-pass summary').tap();
  A.deepEqual(await pass(p), many.map(x => x.name).concat('Hair-Fine Edge', 'Parting Cut'));
  await note(p, 'Gift B').tap(); A.match((await tip(p)).text, /^Gift B It does B <b>& more<\/b>\.$/i); await note(p, 'Gift B').tap(); A.equal(await tip(p), null);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'own-character.png') });
  console.log('ok: your own character\'s are too, and a tap opens a note');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
