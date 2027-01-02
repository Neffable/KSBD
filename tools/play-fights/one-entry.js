// A character keeps one entry in play mode's list while its name is typed and its
// Discipline changes, and the clean-up for lists filled before that only removes
// what is ticked and confirmed.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/one-entry.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);
const R = 'ksbd-play-roster-v1', C = 'ksbd-creator-v1', FULL = 'A guy in a trench coat';

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async opts => { const p = await (await b.newContext(opts || {})).newPage(); p.on('pageerror', e => errs.push(e.stack)); await p.goto(U + '/app/creator/'); await p.waitForSelector('[data-k=name]'); return p; };
  const list = p => p.evaluate(R => JSON.parse(localStorage[R] || '{}'), R), names = async p => Object.values(await list(p)).map(c => c.name).sort();
  const act = (p, a, v) => p.locator('#ksbd-creator [data-act=' + a + ']' + (v ? '[data-v="' + v + '"]' : '')).first().click();
  const type = async (p, s) => { await act(p, 'tab', 'origin'); await p.locator('[data-k=name]').fill(''); await p.locator('[data-k=name]').pressSequentially(s); };
  const other = async p => { await act(p, 'tab', 'discipline'); await p.locator('#ksbd-creator [data-act=discipline][aria-pressed=false], #ksbd-creator [data-act=discipline]:not(.on)').first().click(); };

  // typing, renaming, a new Discipline and a reload: one entry throughout
  let p = await open(); await type(p, FULL);
  let r = await list(p), id = Object.keys(r)[0]; A.deepEqual(await names(p), [FULL]);
  const disc = r[id].disc; await other(p); r = await list(p); A.deepEqual(Object.keys(r), [id]); A.notEqual(r[id].disc, disc);
  await p.reload(); await type(p, 'Ama'); A.deepEqual(Object.keys(await list(p)), [id]); A.deepEqual(await names(p), ['Ama']);
  // starting over makes somebody new and leaves the last one alone, even with the same name on the way
  await act(p, 'tab', 'sheet'); await act(p, 'reset'); await act(p, 'reset'); await type(p, 'Amara'); A.deepEqual(await names(p), ['Ama', 'Amara']);
  // rolling again and again leaves one roll; a roll somebody has changed stays
  await act(p, 'tab', 'origin'); for (let i = 0; i < 4; i++) await act(p, 'random'); A.equal((await names(p)).length, 3);
  await type(p, 'Kept'); await act(p, 'random'); A.equal((await names(p)).length, 4); A((await names(p)).includes('Kept'));
  // a build file comes back to its own entry, and to a new one if that entry is somebody else by now
  const build = await p.evaluate(C => JSON.parse(localStorage[C]), C), n = Object.keys(await list(p)).length;
  const load = b => p.locator('#ksbd-creator input[type=file][accept*=json]').first().setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
  await act(p, 'tab', 'sheet'); await load(build); await p.waitForTimeout(300); A.equal(Object.keys(await list(p)).length, n);
  await type(p, 'Someone Else'); await act(p, 'tab', 'sheet'); await load(build); await p.waitForTimeout(300);
  A((await names(p)).includes('Someone Else')); A((await names(p)).includes(build.name)); A.equal(Object.keys(await list(p)).length, n + 1);

  // a list like the ones the old creator left: an entry for every letter, a typo, and three Disciplines
  for (const [tag, opts] of [['computer', { viewport: { width: 1400, height: 900 } }], ['phone', devices['iPhone 13']]]) {
    p = await open(opts); await type(p, FULL);
    await p.evaluate(([R, C, FULL]) => {
      const one = Object.values(JSON.parse(localStorage[R]))[0], slug = c => (c.name + '-' + c.disc).toLowerCase().replace(/[^a-z0-9]+/g, '-'), out = {}; let t = Date.now() - 1e6;
      const add = (name, more, born) => { const c = JSON.parse(JSON.stringify(Object.assign({}, one, { name }, more))); c.build = Object.assign(c.build, { name }, more && more.disc ? { discipline: more.disc, path: 'Edge', origin: more.origin } : {}); delete c.build.pid; if (born) c.born = c.build.born = born; c.id = slug(c); c.saved = t += 100; out[c.id] = c; };
      add('A gu', { disc: 'Hunter', origin: 'Human' }, 77); // somebody else's name, begun at another time
      for (let i = 1; i <= FULL.length; i++) { if (i === 19) add('A guy in a trench g'); add(FULL.slice(0, i)); }
      for (const d of ['Cutter', 'Duellist']) add(FULL, { disc: d, origin: 'Angel' });
      add('Zed', {}, 99); add('A guy in'); // letters deleted later: not a reason to give up the full name
      localStorage[R] = JSON.stringify(out);
      const s = JSON.parse(localStorage[C]), last = out[slug({ name: FULL, disc: 'Duellist' })]; localStorage[C] = JSON.stringify(Object.assign(s, last.build, { pid: undefined }));
    }, [R, C, FULL]);
    // the sheet open in the creator finds its old entry again
    const before = Object.keys(await list(p)).length; await p.reload(); await p.waitForSelector('[data-k=name]'); A.equal(Object.keys(await list(p)).length, before);
    A.equal((await p.evaluate(C => JSON.parse(localStorage[C]).pid, C)), 'a-guy-in-a-trench-coat-duellist');
    await p.goto(U + '/app/'); await p.locator('[data-game=new]').click(); await p.locator('[data-game=tab][data-k=party]').click();
    const had = await list(p); await p.locator('[data-tidy=open]').scrollIntoViewIfNeeded(); if (shots) await p.screenshot({ path: path.join(shots, 'list-' + tag + '.png') });
    await p.locator('[data-tidy=open]').click(); A.deepEqual(await list(p), had, 'opening it removes nothing');
    const ticked = await p.evaluate(() => [...document.querySelectorAll('[data-tidypick]')].filter(x => x.checked).map(x => x.dataset.tidypick));
    await p.locator('.kp-tidy').scrollIntoViewIfNeeded(); if (shots) await p.screenshot({ path: path.join(shots, 'pick-' + tag + '.png') });
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the screen');
    const left = Object.keys(had).filter(i => !ticked.includes(i)).map(i => had[i]); console.log(tag, 'ticked', ticked.length, 'left', left.map(c => c.name + '/' + c.disc).join(', '));
    A.equal(left.filter(c => c.name === FULL).length, 3); A(left.some(c => c.name === 'Zed')); A(ticked.some(i => had[i].name === 'A guy in a trench g'));
    A(left.every(c => [FULL, 'Zed', 'A guy in'].includes(c.name) || c.born === 77)); A(left.some(c => c.born === 77));
    await p.locator('[data-tidy=close]').click(); A.deepEqual(await list(p), had, 'keeping them all removes nothing');
    await p.locator('[data-tidy=open]').click(); const spare = p.locator('[data-tidypick]:checked').first(), sid = await spare.getAttribute('data-tidypick'); await spare.uncheck();
    await p.locator('[data-tidy=go]').click(); A.deepEqual(Object.keys(await list(p)).sort(), Object.keys(had).filter(i => i === sid || !ticked.includes(i)).sort());
    if (shots) await p.screenshot({ path: path.join(shots, 'done-' + tag + '.png') });
    await p.locator('[data-tidy=back]').click(); A.deepEqual(await list(p), had, 'put back as they were');
    // one that's in the party starts unticked
    await p.locator('.ks-slot .ks-x').first().click(); await p.locator('[data-party="c:' + ticked[0] + '"][data-v=me]').click(); await p.locator('[data-tidy=open]').click(); A.equal(await p.locator('[data-tidypick="' + ticked[0] + '"]').isChecked(), false);
    await p.context().close();
  }
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
