// The backup page: makes a character, map, built fight and fight in progress at
// one address, and carries them to another (two ports are two origins, so two
// separate storages), by file and by pasted text.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/backup.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
const serve = () => http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);
const KEYS = ['ksbd-creator-v1', 'ksbd-play-roster-v1', 'ksbd-play-maps-v1', 'ksbd-play-fights-v1', 'ksbd-play-campaigns-v1', 'ksbd-play-runs-v1', 'ksbd-play-monsters-v1', 'ksbd-play-xp-v1', 'ksbd-play-arena-v1', 'ksbd-play-v1', 'ksbd-play-fight-v3', 'ksbd-play-tutorial-v1', 'ksbd-play-smarter-v1', 'ksbd-play-hands-v1', 'ksbd-play-intro-v1', 'ksbd-play-notes-v1', 'ksbd-creator-tutorial-v1', 'ksbd-art-tutorial-v1', 'ksbd-play-name', 'ksbd-creator-look', 'ksbd-play-setup-look'];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

(async () => {
  // every key the page's scripts save is in a backup, or left out on purpose
  const src = ['creator', 'creator-look', 'play', 'play-maps', 'play-monsters', 'play-fights', 'play-items', 'play-arena', 'play-campaign', 'play-tutorial', 'play-intro', 'play-notes', 'play-setup', 'creator-tutorial', 'play-together'].map(f => fs.readFileSync(path.join(__dirname, '../../docs/assets', f + '.js'), 'utf8')).join('\n');
  const used = [...new Set(src.match(/"ksbd-[a-z-]+(?:-v\d+)?"/g).map(s => s.slice(1, -1)))].filter(k => /-v\d+$|-(name|look)$/.test(k) && !/-undo-v\d+$/.test(k) && k !== 'ksbd-play-named-v1'); // that one is a shared room's: which request from it was answered
  A.deepEqual(used.sort(), [...KEYS].sort(), 'a saved key is missing from the backup page');

  const oldSrv = serve(), newSrv = serve(), b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const OLD = 'http://localhost:' + oldSrv.address().port, NEW = 'http://localhost:' + newSrv.address().port;
  const context = async o => { const c = await b.newContext(o); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); return c; };
  const store = p => p.evaluate(ks => Object.fromEntries(ks.map(k => [k, localStorage.getItem(k)])), KEYS);
  const shot = (p, n) => shots ? p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }) : null;
  const ctx = await context({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await ctx.newPage();

  // ---- the old address, through the real pages
  for (const name of ['Second Hand', 'Ama Vantablack']) {
    await p.goto(OLD + '/rules/creator/');
    await p.evaluate(n => { const s = JSON.parse(localStorage['ksbd-creator-v1'] || 'null'); if (s) { s.name = n; s.pid = ''; localStorage['ksbd-creator-v1'] = JSON.stringify(s); } }, name);
    await p.reload();
    const field = p.locator('#ksbd-creator [data-k=name]');
    if (!await field.count()) await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Details|Finish|Story/ }).first().click();
    await field.first().fill(name); await field.first().blur();
  }
  await p.locator('#ksbd-creator input[data-act=portrait]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await p.waitForFunction(() => JSON.parse(localStorage['ksbd-creator-v1']).portrait);
  // the app may open on a title screen, with the setup in tabs behind it (PR 161)
  const setup = async tab => { for (const s of ['[data-game=new]', '[data-game=tab][data-k=' + tab + ']']) if (await p.locator(s).count()) await p.locator(s).tap(); };
  await p.goto(OLD + '/app/');
  await p.evaluate(() => {
    const M = KSBDPlay.maps, e = KSBDPlay.encounters.find(x => x.id === 'alley');
    M.open({ id: 'm:abc', name: 'Étage <b>', map: M.clean(e.map) });
    const C = KSBDPlay.campaigns; C.store(C.clean({ id: 'k:abc', name: 'Étage', scenes: [{ t: 'story' }] })); C.enter('k:abc'); C.leave(); KSBDPlay.monsters.store(KSBDPlay.monsters.clean({ id: 'mo_abc', base: 'rog', name: 'Étage' }));
    KSBDPlay.bag.give([Object.keys(KSBDPlay.heroes).find(k => /^c:/.test(k))], 4, 'Étage');
    localStorage['ksbd-play-tutorial-v1'] = '1'; localStorage['ksbd-play-smarter-v1'] = '1'; localStorage['ksbd-play-hands-v1'] = '1'; localStorage['ksbd-play-intro-v1'] = '0'; localStorage['ksbd-creator-tutorial-v1'] = '1'; localStorage['ksbd-art-tutorial-v1'] = '1'; localStorage['ksbd-play-name'] = 'Kay'; localStorage['ksbd-creator-look'] = 'ledger'; localStorage['ksbd-play-setup-look'] = 'steps'; localStorage['ksbd-play-arena-v1'] = JSON.stringify({ r1: { id: 'r1', name: 'Étage', n: 7, T: 2, at: 5 } });
    const s = JSON.parse(localStorage['ksbd-play-v1'] || '{}');
    localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: true, speed: 1 }, s, { wounds: { monk: 2 }, halo: { cutter: 4 } }));
  });
  await p.reload();
  await setup('fight'); await p.locator('[data-enc=fb]').tap();
  await p.locator('[data-kpf]', { hasText: /random|roll/i }).first().tap();
  await p.locator('[data-kpf]', { hasText: /save/i }).first().tap();
  await p.locator('[data-cmd=start]').tap();
  await p.waitForFunction(() => localStorage['ksbd-play-fight-v3']);
  await p.goto(OLD + '/app/');
  await p.locator('a[href="backup/"]').tap(); await p.waitForURL(OLD + '/app/backup/');
  const had = await store(p);
  KEYS.forEach(k => A(had[k], 'the old address has no ' + k));
  A.equal(Object.keys(JSON.parse(had['ksbd-play-roster-v1'])).length, 2);
  await shot(p, 'backup-old');
  // headless Chromium has no share sheet, so this takes the download branch
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#file').tap()]);
  const file = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'ksbd-')), dl.suggestedFilename()); await dl.saveAs(file);
  await p.locator('#copy').tap(); const text = await p.locator('#out').inputValue();
  // the share sheet, stood in for: it gets the same file
  await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.shared = await d.files[0].text(); }; });
  await p.locator('#file').tap(); await p.waitForFunction(() => window.shared);
  A.deepEqual(JSON.parse(await p.evaluate(() => window.shared)).data, JSON.parse(text).data);
  A.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).data, JSON.parse(text).data);

  // ---- an empty browser at the new address gets exactly the same
  const same = (a, z) => KEYS.forEach(k => { const v = s => { try { return JSON.parse(s); } catch (e) { return s; } }; A.deepEqual(v(z[k]), v(a[k]), k); });
  await p.goto(NEW + '/app/backup/');
  A(Object.values(await store(p)).every(v => v === null)); A(await p.locator('#save').isHidden());
  await p.locator('#pick').setInputFiles(file); await p.locator('#load').waitFor(); await shot(p, 'backup-new');
  A.equal(await p.locator('#picks input').count(), 0);
  await p.locator('#load').tap(); await p.locator('#loaded.good').waitFor();
  same(had, await store(p)); await shot(p, 'backup-loaded');
  // and the real pages there use it
  await p.goto(NEW + '/app/');
  await setup('party');
  A.match(await p.locator('.kp-setup').innerText(), /Ama Vantablack[\s\S]*Second Hand|Second Hand[\s\S]*Ama Vantablack/);
  await p.locator('[data-cmd=resume]').tap(); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().units.length);
  A.equal(await p.evaluate(() => KSBDPlay.maps.all().length), 1);
  await p.goto(NEW + '/rules/creator/'); await p.waitForFunction(() => document.querySelector('#ksbd-creator').textContent.length);
  const c = JSON.parse((await store(p))['ksbd-creator-v1']); A.equal(c.name, 'Ama Vantablack'); A.equal(c.portrait, JSON.parse(had['ksbd-creator-v1']).portrait);

  // ---- a new address already in use, by pasted text: adds up, newer wins, asks before replacing
  const c2 = await context({ viewport: { width: 1280, height: 900 } }), q = await c2.newPage();
  await q.goto(NEW + '/app/backup/');
  const ids = Object.keys(JSON.parse(had['ksbd-play-roster-v1']));
  await q.evaluate(([i, j]) => {
    localStorage['ksbd-play-roster-v1'] = JSON.stringify({ here: { name: 'Local', saved: 5 }, [i]: { name: 'Older', saved: 1 }, [j]: { name: 'Newer', saved: Date.now() + 1e6 } });
    localStorage['ksbd-creator-v1'] = JSON.stringify({ v: 1, name: 'Local' });
    localStorage['ksbd-play-v1'] = JSON.stringify({ party: {}, wounds: { cutter: 1 } });
  }, ids);
  await q.reload(); const mine = await store(q);
  const paste = async t => { if (!await q.locator('#in').isVisible()) await q.locator('summary').click(); await q.locator('#in').fill(t); await q.locator('#paste').click(); };
  for (const junk of ['', 'hello', '{"v":1,"name":"a build"}', '{"ksbdBackup":1}']) { await paste(junk); A(await q.locator('#loaded.bad').count()); A(await q.locator('#found').isHidden()); }
  await paste(text); await shot(q, 'backup-clash');
  A.deepEqual(await q.locator('#picks input').evaluateAll(l => l.map(x => x.checked)), [false, false]);
  await q.locator('#load').click(); await q.locator('#loaded.good').waitFor();
  let now = await store(q), r = JSON.parse(now['ksbd-play-roster-v1']);
  A.equal(r.here.name, 'Local'); A.notEqual(r[ids[0]].name, 'Older'); A.equal(r[ids[1]].name, 'Newer');
  A.equal(now['ksbd-creator-v1'], mine['ksbd-creator-v1']); A.equal(now['ksbd-play-v1'], mine['ksbd-play-v1']);
  A.deepEqual(JSON.parse(now['ksbd-play-fight-v3']), JSON.parse(had['ksbd-play-fight-v3']));
  await paste(text); await q.locator('#picks input').first().check(); await q.locator('#load').click(); await q.locator('#loaded.good').waitFor();
  A.equal(JSON.parse((await store(q))['ksbd-creator-v1']).name, 'Ama Vantablack');

  // ---- storage that fills up half way changes nothing
  await q.evaluate(() => { localStorage.clear(); localStorage['ksbd-play-name'] = 'Kay'; let n = 0; const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (++n === 3) throw new Error('full'); return set.call(this, k, v); }; });
  await paste(text); await q.locator('#load').click(); await q.locator('#loaded.bad').waitFor();
  now = await store(q); A.deepEqual(KEYS.filter(k => now[k] !== null), ['ksbd-play-name']);

  A.deepEqual(errs, []); console.log('all backup checks passed');
  await b.close(); oldSrv.close(); newSrv.close();
})().catch(e => { console.error(e); process.exit(1); });
