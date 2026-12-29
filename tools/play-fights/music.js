// The menu's, the arena's and the tutorial's music: the pieces join without a seam (the loop too), the right track plays
// for the run, the boss and the end of it, and its volume and the sound switch are obeyed.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/music.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], OUT = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch(), errs = [], got = [];
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  p.on('pageerror', e => errs.push(e.stack)); p.on('request', q => { if (/\.mp3$/.test(q.url())) got.push(path.basename(q.url())); });
  await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-dice', 'off'); });
  await p.goto('http://localhost:' + srv.address().port + '/app/');
  const st = () => p.evaluate(() => KSBDMusic.state());

  // ---- where one piece hands over to the next, both hold the same music at the same moment
  const joins = await p.evaluate(async () => {
    const M = KSBDMusic, out = [], ac = new OfflineAudioContext(1, 1, 44100);
    const load = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return ac.decodeAudioData(await r.arrayBuffer()); };
    for (const name of Object.keys(M.tracks)) {
      const T = M.tracks[name], all = [];
      for (let i = 0; i <= T.n; i++) all.push(await load(M.url(name, i)));
      const fade = Math.round(0.1 * 44100), shift = Math.round(T.len * 44100);
      for (let i = 0; i <= T.n; i++) { // the last is out of the loop piece and into 01
        const a = all[i].getChannelData(0), c = all[i === T.n ? 1 : i + 1].getChannelData(0);
        let ac2 = 0, aa = 0, cc = 0; for (let k = fade; k < 2 * fade; k++) { const x = a[shift + k], y = c[k]; ac2 += x * y; aa += x * x; cc += y * y; }
        out.push({ join: name + ' ' + i, intoLoop: i === T.n - 1, same: ac2 / Math.sqrt(aa * cc), secs: all[i].duration });
      }
    }
    return out;
  });
  const worst = joins.filter(j => !j.intoLoop).reduce((m, j) => j.same < m.same ? j : m);
  console.log(joins.length + ' joins, the least alike: ' + worst.join + ' ' + worst.same.toFixed(4) + '; into the loop: ' + joins.filter(j => j.intoLoop).map(j => j.same.toFixed(2)));
  // into the loop piece the opening is already coming in under the ending, so that one may differ a little
  joins.forEach(j => A.ok(j.same > (j.intoLoop ? 0.85 : 0.97), JSON.stringify(j)));
  got.length = 0;

  // ---- a run
  const tap = async s => { await p.locator(s).first().tap(); };
  A.equal((await st()).want, 'sanctuary', 'the title screen has its own');
  // it plays from the first tap on, wherever that lands, and its volume opens under the note
  await tap('[data-game=music]'); await p.waitForFunction(() => KSBDSound.context().state === 'running' && KSBDMusic.state().played > 0, null, { timeout: 10000 });
  const fits = () => p.evaluate(() => [...document.querySelectorAll('.kg-music [data-musicset]')].map(x => x.getBoundingClientRect()).every(r => r.width && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight));
  A.equal(await p.locator('.kg-music [data-musicset]').count(), 4); A.ok(await fits());
  if (OUT) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, 'title-music.png') }); }
  await tap('.kg-music [data-musicset=off]'); A.equal((await st()).now, null);
  await tap('.kg-music [data-musicset=quiet]'); A.deepEqual([(await st()).now, (await st()).level], ['sanctuary', 'quiet']);
  await tap('[data-game=sound]'); A.equal((await st()).now, null, 'the sound switch silences it'); await tap('[data-game=sound]');
  await tap('.kg-music [data-musicset=normal]'); await tap('[data-game=music]'); A.equal(await p.locator('.kg-music').count(), 0);
  // the other menus carry it on without starting it again
  await p.waitForFunction(() => KSBDMusic.state().played > 0, null, { timeout: 10000 }); const menus = () => got.filter(x => x === 'sanctuary-00.mp3').length, once = menus();
  for (const s of ['[data-camp=list]', '[data-mapset=build]', '[data-mon=open]', '[data-game=new]']) {
    await tap(s); A.equal((await st()).now, 'sanctuary', s); await p.evaluate(() => { KSBDPlay.ui.screen = 'title'; KSBDPlay._t.render(); });
  }
  await tap('[data-arena=open]'); A.equal((await st()).now, 'sanctuary'); A.equal(menus(), once); got.length = 0;
  await p.locator('[data-game=tab][data-k=fight]').tap(); await tap('[data-arena=start]');
  await p.waitForFunction(() => KSBDMusic.state().now === 'juggernaut', null, { timeout: 60000 });
  await p.waitForFunction(() => KSBDMusic.state().played > 0, null, { timeout: 10000 });
  A.equal(got[0], 'juggernaut-00.mp3');
  await p.waitForFunction(() => !document.querySelector('[data-cmd=start]').disabled, null, { timeout: 60000 });
  await tap('[data-cmd=start]'); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting; }, null, { timeout: 60000 });
  A.equal((await st()).now, 'juggernaut'); A.equal(got.filter(x => x === 'juggernaut-00.mp3').length, 1, 'it went on, it did not start again');
  // the next piece is fetched while the first still plays
  await p.waitForFunction(() => KSBDMusic.state().played > 1, null, { timeout: 25000 }); A.equal(got[1], 'juggernaut-01.mp3');

  const set = f => p.evaluate(f + '; KSBDPlay._t.render(); KSBDMusic.state().want');
  A.equal(await set('KSBDPlay.ui.setup.camp.arena.n = 4'), 'goliath', 'the boss');
  await p.waitForFunction(() => KSBDMusic.state().played > 0); A.ok(got.includes('goliath-00.mp3'));

  // ---- the menu
  await p.evaluate(() => { const g = KSBDPlay.state(); KSBDPlay.ui.modal = null; }); await tap('[data-game=menu]');
  if (OUT) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'music-menu.png') }); }
  await tap('[data-musicset=quiet]'); A.deepEqual([(await st()).level, (await st()).now], ['quiet', 'goliath']);
  await tap('[data-musicset=off]'); A.equal((await st()).now, null);
  await tap('[data-musicset=loud]'); A.deepEqual([(await st()).level, (await st()).now], ['loud', 'goliath']);
  await tap('[data-soundset=off]'); A.equal((await st()).now, null, 'the sound switch silences it');
  await tap('[data-musicset=normal]'); A.equal((await st()).now, 'goliath'); A.equal(await p.evaluate(() => KSBDPlay.ui.setup.sound), true);
  A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-music')), 'normal');

  // ---- out of sight it plays on, with over a minute queued in case the browser slows the page's timers
  const hide = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const first = got.filter(x => x === 'goliath-00.mp3').length;
  await hide(true); A.equal((await st()).now, 'goliath');
  await p.waitForFunction(() => KSBDMusic.state().ahead > 75, null, { timeout: 20000 });
  // the timers stop altogether: a piece ending still queues the next
  const n = (await st()).played; await p.evaluate(() => { window._st = window.setTimeout; window.setTimeout = () => 0; });
  for (const end = Date.now() + 40000; Date.now() < end && (await st()).played <= n;) await new Promise(r => setTimeout(r, 500));
  A.ok((await st()).played > n, 'it queues on without timers'); A.ok((await st()).ahead > 60);
  await p.evaluate(() => { window.setTimeout = window._st; });
  // a track that changes while you're away changes there
  A.equal(await set('KSBDPlay.state().over = "win"'), 'juggernaut'); A.equal((await st()).now, 'juggernaut');
  A.equal(await set('KSBDPlay.state().over = null'), 'goliath');
  await hide(false); A.equal((await st()).now, 'goliath'); A.equal(got.filter(x => x === 'goliath-00.mp3').length, first + 1, 'coming back does not start it again');
  // a phone silenced the page: coming back wakes it
  await p.evaluate(() => KSBDSound.context().suspend()); await hide(true); await hide(false);
  await p.waitForFunction(() => KSBDSound.context().state === 'running', null, { timeout: 5000 });

  // ---- the boss falls, then the run ends
  A.equal(await set('KSBDPlay.state().over = "win"'), 'juggernaut');
  A.equal(await set('KSBDPlay.ui.setup.camp.arena.over = true'), null, 'the run is over');

  // ---- the tutorial has its own, quieter at every volume, and it stops when you leave
  const arenaLoud = await p.evaluate(() => { KSBDPlay.ui.setup.camp.arena.over = false; KSBDPlay._t.render(); return KSBDMusic.state().loud; });
  A.ok(arenaLoud > 0);
  await p.reload(); await p.evaluate(() => { localStorage.clear(); }); await p.reload();
  got.length = 0; await tap('[data-game=learn]'); A.equal((await st()).want, 'sanctuary'); await tap('[data-coach=start]');
  await p.waitForFunction(() => KSBDMusic.state().now === 'beyond-these-walls' && KSBDMusic.state().played > 0, null, { timeout: 10000 });
  got.splice(0, got.indexOf('beyond-these-walls-00.mp3')); A.equal(got[0], 'beyond-these-walls-00.mp3'); A.equal((await st()).loud, arenaLoud / 2);
  await p.locator('[data-coach=next]').first().tap(); A.equal(got.filter(x => x === got[0]).length, 1, 'the next step does not start it again');
  await tap('[data-game=menu]');
  if (OUT) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'tutorial-menu.png') }); }
  await tap('[data-musicset=loud]'); A.deepEqual([(await st()).now, (await st()).loud], ['beyond-these-walls', 0.25]);
  await tap('[data-musicset=off]'); A.equal((await st()).now, null);
  await tap('[data-musicset=normal]'); A.equal((await st()).now, 'beyond-these-walls');
  await tap('.kg-menu [data-cmd=setup]'); A.equal((await st()).want, 'sanctuary', 'leaving the tutorial brings back the menu\'s');

  // ---- no music, and no volume for it, in any other fight
  await p.reload(); await p.evaluate(() => { localStorage.clear(); }); await p.reload();
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'bridge', ask: false, speed: 1 }));
  await tap('[data-game=menu]'); A.equal(await p.locator('[data-musicset]').count(), 0); A.equal((await st()).want, null);
  A.deepEqual(errs, []);
  await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
