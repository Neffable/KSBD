// The arena and the player's own character: a copy goes in, a new run starts from the original again,
// and what a run gained can be saved to the original and undone. Also when the original has changed
// since, when it isn't the one open in the creator, in a run from before saving back, and with the
// same run open in two windows.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-keep.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [], ID = 'testy-belligerent-knight', K = 'c:ar-' + ID;
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); c.setDefaultTimeout(8000);
  await c.addInitScript(() => { window.KSBD_RELAY = ''; });
  c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); });
  const p = await c.newPage(), tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText();
  const shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); } };
  const idle = (q = p) => q.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 }), tab = q => tap('[data-game=tab][data-k=fight]', q);
  const get = k => p.evaluate(k => JSON.parse(localStorage[k] || '{}'), k), mine = async () => (await get('ksbd-play-roster-v1'))[ID], sheet = () => get('ksbd-creator-v1');
  const left = (k = K) => p.evaluate(k => KSBDPlay.bag.left(k), k), copyOf = () => p.evaluate(k => { const h = KSBDPlay.heroes[k]; return { T: h.T, abil: h.abil.slice().sort() }; }, K);
  const win = async () => {
    if (await p.locator('[data-arena=notrophy]').count()) await tap('[data-arena=notrophy]');
    await p.evaluate(() => { KSBDPlay.ui.setup.camp.arena.gates.forEach(g => { g.prize = 'smoke'; }); });
    await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    await p.evaluate(() => { KSBDPlay.state().units.forEach(u => { if (u.side !== 'pc') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); });
    await p.waitForFunction(() => KSBDPlay.state().over); await p.locator('[data-cmd=setup]').last().tap(); await idle();
  };
  const enter = async (q = p) => { await tab(q); await tap('[data-arena=start]', q); await idle(q); await q.locator('.kpar-track').waitFor(); };
  const quit = async (q = p) => { await tap('[data-arena=quit]', q); await tap('[data-arena=quit]', q); };
  const auto = async () => { await tap('[data-arena=auto]'); await idle(); };
  const save = async () => { await tap('[data-arena=look]'); await tap('[data-arena=keep]'); await idle(); };

  // ---- a character, made in the creator, goes in as a copy
  await p.goto(U + '/app/creator/');
  await p.evaluate(() => { const C = KSBDCreator, s = C.blank(); s.name = 'Testy'; s.pid = 'testy-belligerent-knight'; s.notes = 'my notes'; s.weapon = { name: 'Grudge', size: 'Heavy', ranged: false, tags: ['Smashing'], kinds: [], relic: false }; s.hand = { k: 'shield', name: '', size: 'Light', tags: [], kinds: [] }; s.merits.Artifact = 2; s.relicsOther = 1; s.relic.sample = C.D.relics.samples[0].name; s.relic.powers = [C.D.relics.samples[0].powers.find(x => x.tier === 1).name]; C.use(s); C.normalize(); C.render(); });
  const first = await mine(), page1 = await sheet(); A(first && first.build); A.match(first.gear, /^Grudge \(Heavy; Smashing\)/); A.deepEqual([first.off.k, first.relicsOther, first.relicPw.length], ['shield', 1, 1]);
  const plain = async () => { const h = await p.evaluate(k => { const h = KSBDPlay.heroes[k]; return [h.gear.split('),')[0], h.off.k, h.relicAt, h.relicsOther, h.relicPw.length, h.atags.join(), h.smashing]; }, K); A.deepEqual(h, ['Plain staff (Light', 'empty', '', 0, 0, '', false]); };
  await p.goto(U + '/app/'); await p.evaluate(id => { localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { ['c:' + id]: 'me' }, mode: 'solo', speed: 0 })); }, ID); await p.reload();
  await tap('[data-arena=open]'); await tab(p); A.match(await text(), /A copy of Testy goes in/); await shot('intro');
  await enter(); await plain(); A.equal(await left(), 12); A.match(await text(), /12 XP is unspent on the original's sheet/); A.equal(await p.locator('[data-arena=look]').count(), 0, 'nothing gained yet');

  // ---- a new run starts from the original, not from the last copy
  await win(); await win(); A.equal(await left(), 18); await auto(); A(await left() < 18); await quit();
  A.match(await text(), /Save to your own characters/i); await tap('[data-arena=new]'); A.match(await text(), /isn't saved to the original/); await shot('warn'); await tap('[data-arena=new]');
  await enter(); A.equal(await left(), 12, 'a fresh copy'); A.deepEqual(await mine(), first, 'the original is untouched'); A.deepEqual(await get('ksbd-play-xp-v1'), {});

  // ---- saved in the middle of a run: the original has the lot, and nothing is offered twice
  await win(); await win(); await auto(); await plain(); await tap('[data-arena=look]'); await shot('look'); A.match(await text(), /\+6 XP earned[\s\S]*New: /); await tap('[data-arena=keep]'); await idle(); await shot('saved');
  let m = await mine(), s = await sheet(), cp = await copyOf(); const woken = first.relicPw; A.deepEqual(m.abil.filter(x => !woken.includes(x)).sort(), cp.abil); await plain();
  A.equal(m.gear, first.gear, 'their own weapon is on the sheet again'); A.deepEqual([m.off.k, m.relicsOther, m.relicPw, m.build.weapon.name, m.build.merits.Artifact], ['shield', 1, woken, 'Grudge', 2]); A.equal(m.xpLeft, await left()); A.equal(m.build.xpEarned, 18); A.equal(m.build.notes, 'my notes'); A(!m.build.adv);
  A.deepEqual(s.nodes, m.build.nodes); A.equal(s.xpEarned, 18); A.equal(await p.locator('[data-arena=look]').count(), 0, 'nothing more to save'); A.match(await text(), /Testy has what the copy gained/);
  // undone, and saved again with more: four battles at 3 and a boss at 5
  await tap('[data-arena=undo]'); m = await mine(); A.deepEqual(m, first); A.deepEqual((await sheet()).nodes, page1.nodes); A.equal((await sheet()).xpEarned, page1.xpEarned); A.equal(await p.locator('[data-arena=undo]').count(), 0);
  await win(); await win(); await win(); await auto(); await tap('[data-arena=look]'); A.match(await text(), /Tier I to Tier II[\s\S]*\+17 XP/); await tap('[data-arena=keep]'); await idle(); A.equal((await mine()).tier, 2);
  // the creator opens it as it was saved, with no XP counted twice
  await p.goto(U + '/app/creator/'); A.deepEqual(await p.evaluate(() => [KSBDCreator.S.tier, KSBDCreator.S.xpEarned, KSBDCreator.S.name]), [2, 29, 'Testy']); m = await mine(); A.deepEqual(m.abil.filter(x => !woken.includes(x)).sort(), (await (async () => { await p.goto(U + '/app/'); await tap('[data-arena=open]'); await idle(); return copyOf(); })()).abil);

  // ---- XP a game master gives the original meanwhile isn't a change, and is kept
  await p.evaluate(id => KSBDPlay.bag.credit(id, 'Testy', [{ a: 'gm1', n: 3, t: Date.now(), w: 'A gift' }]), ID); await p.goto(U + '/app/creator/'); A.equal(await p.evaluate(() => KSBDCreator.S.xpEarned), 32);
  await p.goto(U + '/app/'); await tap('[data-arena=open]'); await idle(); await win(); await tap('[data-arena=look]'); A(!/only the XP/.test(await text())); await tap('[data-arena=keep]'); await idle();
  await p.goto(U + '/app/creator/'); A.equal(await p.evaluate(() => KSBDCreator.S.xpEarned), 29 + 3 + 3, 'the battle and the gift');

  // ---- changed in the creator meanwhile: only the XP crosses, and it can be taken back
  await p.evaluate(() => { KSBDCreator.S.actions.Sneak = 1; KSBDCreator.render(); }); const edited = await mine();
  await p.goto(U + '/app/'); await tap('[data-arena=open]'); await idle(); await win(); await tap('[data-arena=look]'); await shot('xp-only'); A.match(await text(), /has changed since the copy was made, so only the XP/); await tap('[data-arena=keep]'); await idle();
  A.deepEqual((await mine()).build, edited.build); A.equal(await left('c:' + ID), edited.xpLeft + 3); await tap('[data-arena=undo]'); A.equal(await left('c:' + ID), edited.xpLeft); await save();
  await p.goto(U + '/app/creator/'); A.deepEqual(await p.evaluate(() => [KSBDCreator.S.xpEarned, KSBDCreator.S.actions.Sneak]), [38, 1]);

  // ---- undoing over later work asks first; the creator can have someone else open
  await p.goto(U + '/app/'); await tap('[data-arena=open]'); await idle(); await quit(); await tap('[data-arena=new]'); await enter(); await win(); await save(); const was = await mine();
  await p.goto(U + '/app/creator/'); await p.evaluate(() => { KSBDCreator.S.actions.Sway = 1; KSBDCreator.render(); });
  await p.evaluate(() => { const C = KSBDCreator, s = C.blank(); s.name = 'Other'; C.use(s); C.normalize(); C.render(); }); const other = await sheet(); A.equal(other.name, 'Other');
  await p.goto(U + '/app/'); await tap('[data-arena=open]'); await idle(); A.match(await text(), /someone else open/); await tap('[data-arena=undo]'); await shot('undo-warn'); A.match(await text(), /loses those changes too/); A.equal((await mine()).build.actions.Sway, 1); await tap('[data-arena=undo]');
  A.equal((await mine()).build.actions.Sway, 0); A.equal((await mine()).build.xpEarned, 38); A.deepEqual(await sheet(), other, 'the other character is left alone'); A.equal(was.build.xpEarned, 41);
  await save(); A.equal((await mine()).build.xpEarned, 41); A.deepEqual(await sheet(), other);

  // ---- a run from before saving back was built still has it
  await win(); await p.evaluate(k => { const h = KSBDPlay.ui.setup.camp.arena.heroes[k]; delete h.arms; delete h.own; delete h.from; delete h.base; delete h.xpOnly; }, K);
  A.equal((await p.evaluate(k => KSBDPlay.campaigns.arena.gains(k), K)).xp, 6);
  await auto(); A.match(await p.evaluate(k => KSBDPlay.heroes[k].gear, K), /^Grudge \(Heavy/, 'and the gear it was begun with');

  // ---- the same run in two windows: the one left behind can't bring it back
  const q = await c.newPage(); await q.goto(U + '/app/'); await tap('[data-arena=open]', q); await idle(q); await quit(q); await tap('[data-arena=new]', q); await tap('[data-arena=new]', q); await enter(q);
  const saved = () => q.evaluate(() => { const r = JSON.parse(localStorage['ksbd-play-runs-v1'])['k:arena']; return [r.arena.at, r.arena.n]; }), now = await saved(); A.equal(now[1], 0);
  await win(); A.deepEqual(await saved(), now); A.match(await text(), /ended in another window/); await shot('gone'); await tap('[data-arena=leave]'); A.deepEqual(await saved(), now, 'leaving it keeps the new run');
  await p.reload(); await tap('[data-arena=open]'); await idle(); A.equal(await p.evaluate(() => KSBDPlay.ui.setup.camp.arena.n), 0);

  A.deepEqual(errs, []); console.log('all arena copy checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
