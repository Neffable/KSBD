// Dungeons in a campaign (docs/assets/play-campaign.js): one is built on a phone by tapping,
// then played room by room, alone and with a friend who must only see what's uncovered.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/dungeon.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'dungeon-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText();
  const sc = () => p.evaluate(() => KSBDPlay.campaigns.all()[0].scenes.find(s => s.t === 'dungeon')), run = () => p.evaluate(() => KSBDPlay.ui.setup.camp);
  const map = () => p.evaluate(() => { const r = KSBDPlay.ui.setup.camp; return r.maps[r.scenes[r.i].id]; });
  const waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const field = k => p.locator('[data-kpr] [data-kpc=' + k + ']');
  const room = n => tap('[data-camp=room][aria-label^="' + n + '"]');
  const wide = async () => A.equal(await p.evaluate(() => [...document.querySelectorAll('.kpc *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), true, 'runs off the side');
  const fight = async how => { await tap('[data-cmd=start]'); await waits(); await tap('[data-game=menu]'); await tap('.kg-menu [data-tool=open]'); for (let i = 2; i--;) await tap('.kp-tools [data-tool=end][data-id=' + how + ']'); await p.waitForFunction(() => KSBDPlay.state().over); };
  const sheet = async s => { await tap('.kpa-sheet ' + s); };

  // ---- built by tapping: way in (2,5); hall above it with a fight and treasure; a trapped door east of the hall; a hidden vault west; a way out north
  await p.goto(U + '/app/'); await p.evaluate(() => { KSBDPlay.ui.setup.speed = 0; KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me' }; KSBDPlay.campaigns.open(); });
  await tap('[data-camp=new]'); await tap('[data-camp=add][data-id=dungeon]'); await tap('[data-camp=add][data-id=story]'); await tap('[data-camp=add][data-id=story]');
  let s = await sc(); A.equal(s.rooms.length, 1); await tap('[data-camp=open][data-id="' + s.id + '"]');
  await tap('[data-camp=radd][data-id="2,4"]'); await field('title').fill('Bone hall'); await field('has').selectOption('fight'); await field('find').fill('A silver key'); await field('xp').fill('2');
  await tap('[data-camp=radd][data-id="3,4"]'); await field('title').fill('Trapped door'); await field('has').selectOption('check'); await p.locator('[data-kpr] [data-kpc=end][data-n=bad]').fill('Darts fly.');
  await tap('[data-camp=ropen][data-id=r2]'); await tap('[data-camp=radd][data-id="1,4"]'); await field('title').fill('Secret vault'); await field('secret').check(); await field('heal').fill('1'); await field('gm').fill('Behind the skulls.');
  await tap('[data-camp=ropen][data-id=r2]'); await tap('[data-camp=radd][data-id="2,3"]'); await field('title').fill('Back stairs'); await field('out').check();
  const ends = await p.evaluate(() => KSBDPlay.campaigns.all()[0].scenes.map(s => s.id)); await field('to').selectOption(ends[3]);
  await tap('[data-camp=radd][data-id="3,3"]'); await field('title').fill('Dead end'); await p.locator('[data-kpr] [data-kpc=door][data-n=West]').uncheck(); // only reached from the trapped door
  s = await sc(); A.equal(s.rooms.length, 6); A.equal(s.rooms.find(r => r.title === 'Back stairs').e, false); A.deepEqual([s.rooms[1].find, s.rooms[1].xp, s.rooms[1].has], ['A silver key', 2, 'fight']); A.equal(s.rooms[3].secret, true);
  await tap('[data-camp=radd][data-id="4,4"]'); await tap('[data-camp=rcut]'); await tap('[data-camp=rcut]'); A.equal((await sc()).rooms.length, 6);
  await wide(); await p.locator('.kpd-edit').scrollIntoViewIfNeeded(); await shot('builder'); await p.locator('[data-kpr] [data-kpc=has]').scrollIntoViewIfNeeded(); await shot('room');

  // ---- played
  const id = await p.evaluate(() => KSBDPlay.campaigns.all()[0].id); await tap('[data-camp=play]');
  await tap('[data-game=tab][data-k=fight]'); await tap('[data-campgo]'); let t = await text();
  A.match(t, /The way in/); A.doesNotMatch(t, /Bone hall|Secret vault|Trapped|Back stairs/); A.equal(await p.locator('.kpd-r').count(), 2); await shot('start');
  await tap('[data-campgo]'); A.equal((await run()).i, 1); // it points at the map and doesn't skip the dungeon
  await room('Unexplored'); t = await text(); A.match(t, /Bone hall/); A.doesNotMatch(t, /silver key|Trapped/); A.equal(await p.locator('.kpd-new').count(), 2); A.equal(await p.locator('button.kpd-new').count(), 0); await shot('fight'); // the fight bars the way on
  // lost: fall back, come again and win
  await fight('lose'); await sheet('[data-camp=next]'); A.equal((await map()).at, 'r1'); A.equal((await map()).res.r2, undefined); A.equal((await run()).snap, undefined); A.equal((await run()).i, 1);
  await room('Bone hall'); await fight('lose'); await sheet('[data-cmd=setup]'); await tap('[data-game=tab][data-k=fight]'); A.match(await text(), /lost this fight/); await fight('win'); await sheet('[data-cmd=setup]');
  t = await text(); A.equal((await map()).res.r2, 'win'); A.match(t, /won the fight here/); A.match(t, /silver key/); await shot('treasure');
  await tap('[data-camp=take]'); let r = await run(); A.deepEqual([r.bag, r.xp], [['A silver key'], 2]); A.equal(await p.locator('[data-camp=take]').count(), 0);
  // the hidden vault
  A.doesNotMatch(await text(), /Secret vault/); await tap('.kpc-gm summary'); await tap('[data-camp=uncover]'); A.equal(await p.locator('.kpd-new').count(), 3); await p.evaluate(() => { KSBDPlay.ui.setup.wounds = { monk: 2 }; });
  await tap('[data-camp=room][data-id=r4]'); await tap('[data-camp=take]'); A.equal((await run()).xp, 2); A.equal(await p.evaluate(() => KSBDPlay.ui.setup.wounds.monk), 1); await room('Bone hall');
  // the check, kept after a reload and once left
  await tap('[data-camp=room][data-id=r3]'); A.equal(await p.locator('button.kpd-new').count(), 1); await shot('check'); await tap('[data-camp=table][data-id=bad]'); A.match(await text(), /Darts fly/); A.equal(await p.locator('button.kpd-new').count(), 2);
  await room('Bone hall'); A.equal((await map()).res.r3, 'bad'); await p.reload(); await p.evaluate(id => { KSBDPlay.campaigns.enter(id); KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); }, id); await tap('[data-game=tab][data-k=fight]');
  A.equal((await map()).at, 'r2'); await room('Trapped door'); A.match(await text(), /Darts fly/); await tap('[data-camp=room][data-id=r6]'); A.match(await text(), /Dead end/); await room('Bone hall');
  await tap('[data-camp=room][data-id=r5]'); A.match(await text(), /way out/); await wide(); await shot('out'); await tap('[data-campgo]'); A.equal((await run()).i, 3); A.match(await text(), /has found \(1\)/);
  // back again, it's as it was left; the list is crossed off by hand
  await tap('[data-camp=back]'); A.equal((await map()).at, 'r5'); await p.evaluate(() => { document.querySelector('.kpc-bag').open = true; }); await tap('[data-camp=spent]'); A.deepEqual((await run()).bag, []);
  // tampered with
  const bad = await p.evaluate(id => { const C = KSBDPlay.campaigns, r = C.cleanRun({ id, scenes: [{ id: 'd', t: 'dungeon', rooms: [{ id: '__proto__', x: 99, y: -4, title: '<b>x', has: 'constructor' }, { x: 4, y: 0 }, null, 7] }], maps: { d: { at: 'zz', seen: ['r1', 'r1', 'q'], res: { r1: 'x', __proto__: 'win' } } }, bag: ['<i>a', {}] }); return { rooms: r.scenes[0].rooms, m: r.maps.d, bag: r.bag }; }, id);
  A.equal(bad.rooms.length, 1); A.deepEqual([bad.rooms[0].id, bad.rooms[0].x, bad.rooms[0].y, bad.rooms[0].has], ['r1', 4, 0, '']); A.deepEqual(bad.m, { seen: ['r1'], took: [], open: [], res: {}, at: 'r1', was: 'r1' }); A.doesNotMatch(bad.rooms[0].title + bad.bag.join(), /</);

  // ---- with a friend, who sees only what's uncovered, in the page and in what is sent
  await p.evaluate(id => { const C = KSBDPlay.campaigns; C.leave(); const o = JSON.parse(localStorage['ksbd-play-runs-v1']); delete o[id]; localStorage['ksbd-play-runs-v1'] = JSON.stringify(o); C.enter(id); KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); }, id); await tap('[data-game=tab][data-k=fight]'); await tap('[data-campgo]');
  await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url'); const q = await ctx.newPage();
  await q.addInitScript(() => { window.SENT = ''; const add = BroadcastChannel.prototype.addEventListener; const d = Object.getOwnPropertyDescriptor(BroadcastChannel.prototype, 'onmessage'); Object.defineProperty(BroadcastChannel.prototype, 'onmessage', { set(f) { d.set.call(this, e => { window.SENT += JSON.stringify(e.data); return f(e); }); }, get: d.get }); BroadcastChannel.prototype.addEventListener = function (t, f, o) { return add.call(this, t, e => { window.SENT += JSON.stringify(e.data); return f(e); }, o); }; });
  await q.goto(url); await q.locator('.kp-netname').fill('Bo'); await tap('[data-net=join]', q); await q.locator('.kpd').waitFor(); await tap('[data-net=sit][data-key=monk]', q); await q.locator('text=Yours: give back').waitFor();
  t = await text(q); A.match(t, /The way in/); A.doesNotMatch(t, /Bone hall/); A.equal(await q.locator('.kpd-r').count(), 2); A.equal(await q.locator('button.kpd-r').count(), 0); await shot('friend', q);
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await room('Unexplored'); await q.locator('text=Bone hall').first().waitFor(); await tap('[data-camp=pass]'); await q.locator('text=/Treasure: A silver key/').waitFor(); await tap('[data-camp=take]'); await q.locator('text=/has found \\(1\\)/').waitFor();
  const sent = await q.evaluate(() => window.SENT); A.equal(sent.length > 500, true, 'nothing recorded'); A.match(sent, /Bone hall/); A.doesNotMatch(sent, /Secret vault|Behind the skulls|Back stairs|Trapped door|Dead end/); await shot('friend2', q);
  A.deepEqual(errs, []); console.log('ok: built, fought, checked, looted, left, shared'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
