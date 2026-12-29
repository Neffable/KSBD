// The game master's word goes: moving anyone, statuses and the ground in a fight, a roll
// called for at any time, and a fight on the spot that ends back in the scene it began in.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/override.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'over-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText(), run = () => p.evaluate(() => KSBDPlay.ui.setup.camp);
  const waits = (q = p) => q.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; }), pause = () => p.waitForTimeout(70);
  const unit = k => p.evaluate(k => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === k); return { id: u.id, pos: u.pos, st: u.st, heldBy: u.heldBy, holding: u.holding, moved: !!u.movedTurn }; }, k);
  const tools = async (q = p) => { await tap('[data-game=menu]', q); await tap('.kg-menu [data-tool=open]', q); await q.locator('.kp-tools').waitFor(); };
  const more = async (id, q = p) => { if (!(await q.locator('[data-keep="more-' + id + '"]').evaluate(e => e.open))) await tap('[data-keep="more-' + id + '"] summary', q); };
  const wide = async (sel, q = p) => A.deepEqual(await q.evaluate(sel => [...document.querySelectorAll(sel + ' *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.outerHTML.slice(0, 80)), sel), [], 'runs off the side');

  // ---- anything in a fight, alone
  await p.goto(U + '/app/'); await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'fb', fb: { foes: [['rog', 1], ['thugs', 1]], map: 'alley', lvl: 'standard' }, ask: true, speed: 0 })); await waits();
  let r = await unit('rog'), c = await unit('cutter'); const n = await p.evaluate(() => KSBDPlay.state().enc.Z.length);
  // a held hero is let go when they're moved
  await p.evaluate(([r, c]) => { const g = KSBDPlay.state(), a = g.units.find(u => u.id === r), t = g.units.find(u => u.id === c); t.heldBy = r; a.holding = c; t.st.Immobile = { left: 99, src: r }; KSBDPlay._t.render(); }, [r.id, c.id]);
  await tools(); await more(c.id); const to = c.pos === 0 ? 1 : 0; await p.locator('[data-tooladd="mv' + c.id + '"]').selectOption(String(to)); await tap('[data-tool=move][data-id="' + c.id + '"]'); await pause(); c = await unit('cutter'); r = await unit('rog');
  A.deepEqual([c.pos, c.heldBy, c.st.Immobile, c.moved, r.holding], [to, null, undefined, false, null]);
  A.equal(await p.locator('[data-keep="more-' + c.id + '"]').evaluate(e => e.open), true); // it stays open for the next change
  await more(r.id); const st = v => p.locator('[data-tooladd="st' + r.id + '"]').selectOption(v), add = async () => { await tap('[data-tool=st][data-id="' + r.id + '"]'); await pause(); };
  await st('Stunned'); await add(); await st('Prone|'); await add(); r = await unit('rog'); A.deepEqual([r.st.Stunned.left, r.st.Prone.left], [1, 99]); await wide('.kp-tools'); await shot('status');
  await tap('[data-tool=unst][data-id="' + r.id + '"][data-n=Stunned]'); await pause(); A.deepEqual(Object.keys((await unit('rog')).st), ['Prone']);
  const m = await unit('thugs'); await more(m.id); await p.locator('[data-tooladd="st' + m.id + '"]').selectOption('Exposed'); await tap('[data-tool=st][data-id="' + m.id + '"]'); await pause(); A.deepEqual((await unit('thugs')).st, {});
  // the ground
  const feats = z => p.evaluate(z => KSBDPlay.state().enc.Z[z].feats.map(f => f.name), z), z = n - 1, was = await feats(z);
  await tap('[data-keep=ground] summary'); await p.locator('[data-tooladd=gz]').selectOption(String(z)); await p.locator('[data-tooladd=gf]').selectOption({ label: 'Fire' }); await tap('[data-tool=feat]'); await pause(); A.deepEqual(await feats(z), was.concat('Fire')); await shot('ground');
  await tap('[data-tool=unfeat][data-name=Fire]'); await pause(); A.deepEqual(await feats(z), was);
  // nonsense from a page that isn't ours
  await p.evaluate(async id => { const t = KSBDPlay._t.gmTool; for (const m of [{ op: 'st', id, s: '__proto__' }, { op: 'st', id, s: 'Hatred' }, { op: 'move', id, zone: 99 }, { op: 'move', id, zone: 'x' }, { op: 'feat', zone: -1, n: 0 }, { op: 'feat', zone: 0, n: 'push' }, { op: 'unst', id, s: 'constructor' }, { op: 'unfeat', zone: 0, n: 44 }]) await t(m); }, r.id); A.deepEqual(Object.keys((await unit('rog')).st), ['Prone']);
  // a roll in a fight that's in no campaign
  await tap('.kp-tools [data-keep=call] summary'); await p.locator('[data-gmform=who]').selectOption('monk'); await p.locator('[data-gmform=act]').selectOption('Force'); await wide('.kp-tools'); await tap('[data-camp=call-ask]'); await p.locator('.kpc-call').waitFor(); A.match(await p.locator('.kpc-call').innerText(), /Force with Might/); A.equal(await p.locator('.kpc-n').innerText(), '6');
  await tap('[data-camp=call-more]'); await tap('[data-camp=call-more]'); await tap('[data-camp=call-less]'); A.equal(await p.locator('.kpc-n').innerText(), '7'); await shot('ask'); await tap('[data-camp=call-roll]'); A.equal(await p.locator('.kpc-dice i').count(), 7); await shot('rolled');
  A.match(await p.evaluate(() => KSBDPlay.state().log.map(l => l.html).join()), /Force with Might, rolls (\d, ){6}\d/); await tap('[data-camp=call-shut]'); A.equal(await p.locator('.kpc-call').count(), 0);
  // the fight goes on, and is saved with all of it
  await p.reload(); A.equal(await p.evaluate(id => { KSBDPlay.resume(KSBDPlay.saved()); const u = KSBDPlay.state().units.find(x => x.id === id); return u.st.Prone.left; }, r.id), 99);

  // ---- in a campaign, with a player and a friend who runs the foes
  await p.evaluate(() => { const C = KSBDPlay.campaigns; localStorage.removeItem('ksbd-play-fight-v3'); localStorage['ksbd-play-fights-v1'] = JSON.stringify({ 'f:bar': { id: 'f:bar', name: 'Bar brawl', at: 1, foes: [['thugs', 1]], map: 'alley', lvl: 'easy' } });
    C.store(C.clean({ id: 'k:o', name: 'Off', scenes: [{ id: 'one', t: 'story', title: 'The bar', text: 'Smoke.', cards: [{ title: 'Note', text: 'Run.' }] }, { id: 'two', t: 'fight', title: 'Later', enc: 'bridge' }] })); KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me' }; KSBDPlay.ui.setup.speed = 0; C.open('k:o'); });
  await tap('[data-camp=play]'); await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const join = async w => { const q = await ctx.newPage(); await q.goto(url); await q.locator('.kp-netname').fill(w); await tap('[data-net=join]', q); await q.locator('.kpc-title').waitFor(); return q; };
  const f = await join('Bo'), g = await join('Ann'); await tap('[data-net=sit][data-key=monk]', f); await f.locator('text=Yours: give back').waitFor(); await tap('[data-net=gm]', g); await g.locator('text=You run the foes').waitFor(); A.equal(await f.locator('[data-keep=call]').count(), 0);
  // the friend calls for it, the player rolls, everyone sees it
  await tap('[data-keep=call] summary', g); await g.locator('[data-gmform=who]').selectOption('monk'); await g.locator('[data-gmform=act]').selectOption('Endure'); await tap('[data-camp=call-ask]', g);
  await f.locator('.kpc-call').waitFor(); A.equal(await f.locator('[data-camp=call-more]').count(), 0); await f.evaluate(() => KSBDPlay.net.call({ op: 'table', n: KSBDPlay.ui.call.n, end: 'ok' })); await f.waitForTimeout(200); A.equal(await p.evaluate(() => KSBDPlay.ui.call.end), ''); // a player can't pick the result
  await shot('player', f); await tap('[data-camp=call-roll]', f); for (const q of [f, g]) await q.locator('.kpc-dice').waitFor(); await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await p.locator('.kpc-dice').waitFor(); await tap('[data-camp=call-shut]');
  // a hero who isn't theirs
  await tap('[data-keep=call] summary'); await p.locator('[data-gmform=who]').selectOption('cutter'); await tap('[data-camp=call-ask]'); await f.locator('text=Waiting for them to roll').waitFor(); await f.evaluate(() => KSBDPlay.net.call({ op: 'roll', n: KSBDPlay.ui.call.n })); await f.waitForTimeout(200); A.equal(await p.evaluate(() => KSBDPlay.ui.call.end), ''); await tap('[data-camp=call-shut]');

  // ---- a fight on the spot: lost, tried again, won, and back
  await tap('[data-keep=brawl] summary'); await p.locator('[data-gmform=fight]').selectOption('f:bar'); await wide('.kpc'); await p.locator('[data-camp=brawl]').scrollIntoViewIfNeeded(); await shot('brawl'); await tap('[data-camp=brawl]'); A.match(await text(), /A fight breaks out/); await f.locator('text=A fight breaks out').waitFor(); await shot('ready');
  await tap('[data-camp=calm]'); A.match(await text(), /The bar/); A.equal((await run()).side, undefined); await tap('[data-keep=brawl] summary'); await tap('[data-camp=brawl]');
  const end = async how => { await waits(); await tools(); for (let i = 2; i--;) await tap('.kp-tools [data-tool=end][data-id=' + how + ']'); await p.waitForFunction(() => KSBDPlay.state().over); };
  await tap('[data-cmd=start]'); await waits(); await g.locator('.kpa-map').waitFor();
  // the friend who runs the foes moves one, and the page keeps the menus open
  const foe = await unit('thugs'), z2 = foe.pos ? 0 : 1; await tools(g); await more(foe.id, g); await g.locator('[data-tooladd="mv' + foe.id + '"]').selectOption(String(z2)); await tap('[data-tool=move][data-id="' + foe.id + '"]', g); await p.waitForFunction(([id, z]) => KSBDPlay.state().units.find(u => u.id === id).pos === z, [foe.id, z2]); await g.waitForTimeout(200); A.equal(await g.locator('[data-keep="more-' + foe.id + '"]').evaluate(e => e.open), true);
  await p.reload(); await p.evaluate(() => 0); if (!(await p.evaluate(() => KSBDPlay.ui.screen === 'play'))) await p.evaluate(() => KSBDPlay.resume(KSBDPlay.saved())); A.equal(await p.evaluate(() => KSBDPlay.state().camp && KSBDPlay.state().camp.sid), 'one_side'); // a reload finds its way back
  await end('lose'); await tap('.kpa-sheet [data-cmd=again]'); await end('lose'); await tap('.kpa-sheet [data-cmd=setup]'); await tap('[data-game=tab][data-k=fight]'); A.match(await text(), /lost this fight/); await tap('[data-cmd=start]'); await end('win'); await tap('.kpa-sheet [data-cmd=setup]');
  A.match(await text(), /The bar/); let q = await run(); A.deepEqual([q.i, q.side, q.snap, q.extra, q.res], [0, undefined, undefined, 1, {}]);
  // in front of a fight scene, that scene is still to come; and going on after a loss
  await tap('[data-campgo]'); A.equal((await run()).i, 1); await tap('[data-keep=brawl] summary'); await p.locator('[data-gmform=fight]').selectOption('alley'); await tap('[data-camp=brawl]'); await tap('[data-cmd=start]'); await end('lose'); await tap('.kpa-sheet [data-camp=next]'); q = await run(); A.deepEqual([q.i, q.side, q.snap], [1, undefined, undefined]); A.match(await text(), /Later/); A.equal(await p.evaluate(() => KSBDPlay.ui.setup.enc), 'bridge');
  A.deepEqual(errs, []); console.log('ok: moved, statuses, ground, rolls, fights on the spot'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
