// A campaign that goes off script (docs/assets/play-campaign.js): jumping to any scene,
// handouts shown in the middle of a scene or a fight, and a campaign sent as a file with
// its map and monsters to someone who has neither.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/offscript.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-'));
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); c.setDefaultTimeout(6000); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); return c; };
  const ctx = await phone(), p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'off-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText(), box = k => p.locator('.kpc-sc.kp-on [data-kpc="' + k + '"]').last();
  const run = () => p.evaluate(() => KSBDPlay.ui.setup.camp), waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const wide = async (q = p) => A.equal(await q.evaluate(() => [...document.querySelectorAll('.kpc *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), true, 'runs off the side');

  // ---- built: a fight on a map and with a monster of their own, and handouts by tapping
  await p.goto(U + '/app/');
  await p.evaluate(() => {
    KSBDPlay.ui.setup.speed = 0; KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me' };
    const M = KSBDPlay.maps, X = KSBDPlay.monsters, C = KSBDPlay.campaigns; M.open({ id: 'm:abc', name: 'My cellar', map: M.clean(KSBDPlay.encounters.find(e => e.id === 'alley').map) });
    M.store({ id: 'm:abc', name: 'My cellar', map: M.clean(KSBDPlay.encounters.find(e => e.id === 'alley').map) }); X.store(X.clean({ id: 'mo_abc', base: 'rog', name: 'Cellar beast', own: [{ name: 'Howl', text: 'Loud.' }] }));
    localStorage['ksbd-play-fights-v1'] = JSON.stringify({ 'f:abc': { id: 'f:abc', name: 'Cellar fight', at: 1, foes: [['mo_abc', 2]], map: 'm:abc', lvl: 'standard' } });
    C.store(C.clean({ id: 'k:abc', name: 'The Cellar', scenes: [{ id: 'one', t: 'story', title: 'Street', text: 'Rain.', gm: 'Slow.' }, { id: 'two', t: 'fight', title: 'Cellar', src: 'own', fb: { id: 'f:abc', foes: [['mo_abc', 2]], map: 'm:abc' } }, { id: 'three', t: 'story', title: 'Temple' }, { id: 'four', t: 'dungeon', title: 'Vault', rooms: [{ x: 2, y: 5, title: 'Door', cards: [{ title: 'Carving', text: 'Turn back.' }] }] }] }));
    C.open('k:abc');
  });
  await tap('[data-camp=open][data-id=one]'); await tap('[data-camp=cardadd]'); await box('cardt').fill('A wet letter'); await box('cardx').fill('Meet me <b>below</b>.\nAlone.'); await tap('[data-camp=cardadd]'); await box('cardt').fill('Oops'); await tap('[data-camp=cardadd]'); await tap('.kpc-sc.kp-on [data-camp=cardcut][data-id="scene:2"]'); await wide(); await shot('edit');
  await tap('[data-camp=open][data-id=two]'); await tap('[data-camp=cardadd]'); await box('cardt').fill('Its collar'); await box('cardx').fill('It belongs to the priest.');
  let c = await p.evaluate(() => KSBDPlay.campaigns.byId('k:abc')); A.deepEqual(c.scenes[0].cards, [{ id: 'h1', title: 'A wet letter', text: 'Meet me bbelow/b.\nAlone.' }, { id: 'h2', title: 'Oops', text: '' }]);

  // ---- played: a handout shown and taken back, and scenes out of order
  await tap('[data-camp=play]'); await tap('[data-game=tab][data-k=fight]'); A.doesNotMatch(await text(), /wet letter/);
  await tap('.kpc-gm summary'); await shot('notes'); await tap('[data-camp=show][data-id=one_h1]'); await p.locator('.kpc-shown').waitFor(); A.match(await p.locator('.kpc-shown').innerText(), /below/); await tap('[data-camp=show][data-id=one_h2]'); await tap('[data-camp=hide][data-id=one_h2]'); A.deepEqual((await run()).shown, ['one_h1']);
  await tap('.kpc-jump summary'); await wide(); await p.locator('.kpc-jump').scrollIntoViewIfNeeded(); await shot('jump'); await tap('[data-camp=jump][data-id=four]'); let r = await run(); A.deepEqual([r.i, r.trail], [3, ['one']]); A.match(await text(), /Earlier handouts \(1\)/);
  A.equal(await p.locator('.kpc-shown:visible').count(), 0); await tap('[data-camp=show]'); A.match(await p.locator('.kpc-shown').first().innerText(), /Turn back/);
  await tap('[data-camp=back]'); A.equal((await run()).i, 0); await tap('.kpc-jump summary'); await tap('[data-camp=jump][data-id=end]'); A.equal((await run()).i, 4); await tap('.kpc-jump summary'); await tap('[data-camp=jump][data-id=two]'); A.equal((await run()).i, 1);

  // ---- a friend joins, another runs the foes: what they're shown, before and in the fight
  await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const join = async n => { const q = await ctx.newPage(); await q.goto(url); await q.locator('.kp-netname').fill(n); await tap('[data-net=join]', q); await q.locator('.kpc-title').waitFor(); return q; };
  const f = await join('Bo'), g = await join('Ann'); await tap('[data-net=sit][data-key=monk]', f); await f.locator('text=Yours: give back').waitFor(); await tap('[data-net=gm]', g); await g.locator('text=You run the foes').waitFor();
  A.match(await text(f), /Earlier handouts \(2\)/); A.doesNotMatch(await text(f), /collar/); await tap('.kpc-gm summary', g); A.match(await text(g), /Its collar/);
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await tap('.kpc-jump summary'); await tap('[data-camp=jump][data-id=one]'); await f.locator('text=Street').waitFor(); await tap('[data-camp=show][data-id=one_h2]'); await f.locator('.kpc-shown >> text=Oops').waitFor(); // the page changes for a friend though nothing else did
  await tap('.kpc-jump summary'); await tap('[data-camp=jump][data-id=two]'); await tap('[data-cmd=start]'); await waits(); for (const q of [f, g]) { await q.locator('.kpa-map').waitFor(); A.equal(await q.locator('.kp-hands').count(), 0); }
  await tap('[data-game=menu]', g); await tap('.kg-menu [data-tool=open]', g); if (!(await g.locator('.kp-tools [data-camp=show]').isVisible())) await tap('.kp-tools .kpc-gm summary', g); await shot('tools', g); await tap('.kp-tools [data-camp=show]', g);
  for (const q of [p, f, g]) { await q.bringToFront(); await q.locator('.kp-hands').waitFor(); A.match(await q.locator('.kp-hands').innerText(), /belongs to the priest/); } await shot('fight', f);
  await tap('[data-camp=handx]', f); A.equal(await f.locator('.kp-hands').count(), 0); await tap('[data-game=menu]', f); await tap('.kg-menu [data-camp=hands]', f); A.equal(await f.locator('.kp-hands .kpc-shown').count(), 4);
  // only whoever runs the foes may: a player's page asking changes nothing
  await f.evaluate(() => KSBDPlay.net.show('two_h1', false)); await p.waitForTimeout(300); A.equal((await run()).shown.length, 4); await f.close();
  await tap('[data-camp=handx]', p); 
  await p.reload(); await p.evaluate(() => { KSBDPlay.campaigns.enter('k:abc'); }); A.equal((await run()).shown.length, 4); await g.close();

  // ---- as a file, to a device with nothing on it
  await p.evaluate(() => KSBDPlay.campaigns.open()); await p.evaluate(() => { navigator.canShare = undefined; }); await wide(); await shot('list');
  const [dl] = await Promise.all([p.waitForEvent('download'), tap('[data-camp=file][data-id="k:abc"]')]); A.equal(dl.suggestedFilename(), 'The-Cellar.ksbd.json'); const file = path.join(dir, 'c.json'); await dl.saveAs(file); A.doesNotMatch(fs.readFileSync(file, 'utf8'), /"shown"|"party"|"trail"/);
  const c2 = await phone(), q = await c2.newPage(); await q.goto(U + '/app/'); A.equal(await q.evaluate(() => 'mo_abc' in KSBDPlay.foes), false); await q.evaluate(() => KSBDPlay.campaigns.open());
  const pick = async (name, body) => { const fp = path.join(dir, name); if (body !== undefined) fs.writeFileSync(fp, body); await q.locator('[data-campfile]').setInputFiles(fp); await q.locator('.kpc [role=status]').first().waitFor(); await q.waitForTimeout(80); return q.locator('.kpc [role=status]').first().innerText(); };
  A.match(await pick('c.json'), /Added The Cellar/); A.match(await pick('c.json'), /\(copy\)/); await shot('opened', q);
  for (const [n, x, m] of [['a', 'hello', /isn't a campaign/], ['b', '{"ksbdBackup":1,"data":{}}', /backup/], ['d', '{"ksbdCampaign":2,"campaign":{"scenes":[]}}', /newer/], ['e', '{"ksbdCampaign":1,"campaign":{"scenes":[7,null]}}', /no scenes/], ['f', 'null', /isn't a campaign/], ['g', '{"ksbdCampaign":1,"campaign":{"id":"__proto__","name":"<img src=x>","scenes":[{"t":"story","title":"<script>","cards":[{"id":"h1"},{"id":"h1","title":"<i>"},5]}]}}', /Added/]]) A.match(await pick(n, x), m);
  const cs = await q.evaluate(() => KSBDPlay.campaigns.all()); A.equal(cs.length, 3); A.doesNotMatch(JSON.stringify(cs), /<img|<script|<i>/); A.deepEqual(cs[0].scenes[0].cards.map(x => x.id), ['h1', 'h2']);
  // played there, on its map with its monster, then kept with their own fights
  const got = cs.find(x => x.name === 'The Cellar'); await q.evaluate(id => { KSBDPlay.ui.setup.speed = 0; KSBDPlay.campaigns.enter(id); KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); }, got.id); await tap('[data-game=tab][data-k=fight]', q); await tap('.kpc-jump summary', q); await tap('[data-camp=jump][data-id=two]', q); await tap('[data-cmd=start]', q); await q.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  A.deepEqual(await q.evaluate(() => [KSBDPlay.state().units.find(u => u.side === 'foe').name.replace(/ \w$/, ''), KSBDPlay.monsters.all().length]), ['Cellar beast', 0]);
  await q.reload(); await q.evaluate(id => KSBDPlay.campaigns.open(id), got.id); await tap('[data-camp=open][data-id=two]', q); await tap('[data-camp=adopt]', q); A.equal(await q.locator('[data-camp=adopt]').count(), 0);
  A.deepEqual(await q.evaluate(() => [KSBDPlay.monsters.all().map(m => m.name), KSBDPlay.maps.all().map(m => m.name), JSON.parse(localStorage['ksbd-play-fights-v1'])['f:abc'].name]), [['Cellar beast'], ['My cellar'], 'Cellar fight']);
  A.deepEqual(errs, []); console.log('ok: jumped, handouts shown and taken back, shared as a file'); fs.rmSync(dir, { recursive: true }); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
