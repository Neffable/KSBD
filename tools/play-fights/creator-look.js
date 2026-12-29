// The app's character builder in its two looks: hanging flags (the default) and the
// ledger, picked in the settings at the top right.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/creator-look.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const SIZES = [['wide', { viewport: { width: 2560, height: 1222 } }], ['laptop', { viewport: { width: 1440, height: 800 } }], ['small', { viewport: { width: 1000, height: 760 } }], ['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }]];
  await Promise.all(SIZES.map(async ([tag, opts]) => {
    const c = await b.newContext({ ...opts, ...(shots ? { deviceScaleFactor: 2 } : {}) }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    const $ = s => p.locator('#ksbd-creator ' + s), phone = tag === 'phone';
    const S = () => p.evaluate(() => { const s = KSBDCreator.S; return { path: s.path, disc: s.discipline, abil: Object.keys(s.abilities), left: KSBDCreator.xpLeft() }; });
    const cls = () => p.locator('#ksbd-creator').getAttribute('class');
    const pick = async l => { await p.locator('.kl-gear').click(); await p.locator('[data-look=' + l + ']').click(); A(await p.locator('.kl-menu').isHidden()); };
    const shot = n => shots ? p.screenshot({ path: path.join(shots, n + '-' + tag + '.png'), fullPage: phone }) : null;
    // nothing pokes out of the window, no name is cut, and no picture is empty
    const fits = async what => {
      const bad = await p.evaluate(() => {
        const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('page wider than the window');
        document.querySelectorAll('.kl-tile b, .kl-disc b, .kl-flag > b, .kl-name b, .kl-take, .kc-cname, .kc-step-l').forEach(e => {
          const r = e.getBoundingClientRect(); if (!r.width || r.width < 2) return;
          if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push('too wide: ' + e.textContent);
          if (r.right > innerWidth + 1 || r.left < -1) out.push('off the side: ' + e.textContent);
        });
        // a take button never lies over the tags beside it
        document.querySelectorAll('.kc-abil-h').forEach(h => { const t = h.querySelector('.kl-take').getBoundingClientRect(); h.querySelectorAll('.kc-type, .kc-slotb').forEach(x => { const r = x.getBoundingClientRect(); if (r.right > t.left && r.left < t.right && r.bottom > t.top && r.top < t.bottom) out.push('overlap: ' + h.textContent); }); });
        document.querySelectorAll('.kl-i').forEach(e => { if (!e.innerHTML) out.push('empty icon in ' + e.parentElement.textContent); });
        return out;
      });
      A.deepEqual(bad, [], tag + ' ' + what);
    };
    await p.goto(U + '/app/creator/'); A.match(await cls(), /kl-flagged/, 'flags are the default');

    // flags: open another Path, pick a Discipline, read an ability, learn it, give it back
    await $('.kc-step[data-v=discipline]').click();
    await $('.kl-flag[data-v=Breath]').click(); A.equal((await S()).path, 'Breath');
    A.equal(await $('.kl-open .kl-disc').count(), 4);
    await $('.kl-disc[data-v="Iron Monk"]').click(); A.equal((await S()).disc, 'Iron Monk');
    await $('.kl-tile[data-v="Iron Body"]').click(); A.deepEqual((await S()).abil, [], 'opening an ability doesn\'t take it');
    A.equal(await $('.kl-read h4').innerText().then(t => t.toLowerCase()), 'iron body');
    await $('.kl-read .kl-take').click(); A.deepEqual((await S()).abil, ['Iron Body']); A(await $('.kl-tile.on.sel').count());
    await $('.kl-read .kl-take').click(); A.deepEqual((await S()).abil, []); await $('.kl-read .kl-take').click();
    const x = (await S()).left; await $('.kl-read .kc-talent').first().click(); A.equal((await S()).left, x - 2);
    A.equal(await $('.kl-tile.on .kl-pips .on').count(), 1); A.match(await p.locator('.kl-xp').innerText(), new RegExp('^' + (x - 2) + ' XP'));
    await shot('flags');
    // every Discipline: its own colour, crest and names that fit
    const list = await p.evaluate(() => KSBDCreator.D.disciplines.map(d => [d.path, d.name])), seen = new Set(); A.equal(list.length, 16);
    const go = d => p.evaluate(([a, n]) => { const K = KSBDCreator; K.S.path = a; K.S.discipline = n; K.S.abilities = {}; K.normalize(); K.render(); }, d);
    const kept = await p.evaluate(() => JSON.stringify(KSBDCreator.S.abilities));
    for (const d of list) {
      await go(d); await fits('flags ' + d[1]);
      const hue = await p.evaluate(() => document.getElementById('ksbd-creator').style.getPropertyValue('--kl-d')); A(!seen.has(hue), d[1] + ' has its own colour'); seen.add(hue);
    }

    // the settings: the ledger is kept, and picks from any Path in one tap
    await pick('ledger'); A.match(await cls(), /kl-ledgered/); await p.reload(); A.match(await cls(), /kl-ledgered/, 'the choice is kept');
    for (const d of list) { await go(d); await fits('ledger ' + d[1]); }
    A.equal(await $('.kl-grid .kl-disc').count(), 16);
    await $('.kl-disc[data-v=Cutter]').click(); A.deepEqual([(await S()).path, (await S()).disc], ['Edge', 'Cutter']);
    const row = $('.kc-abil').filter({ hasText: 'Parting Cut' });
    await row.locator('.kl-name').click();
    if (tag === 'phone') { A.deepEqual((await S()).abil, [], 'on a phone the name opens the row'); A(await row.locator('.kc-abil-t').isVisible()); await row.locator('.kl-take').click(); }
    A.deepEqual((await S()).abil, ['Parting Cut']); await shot('ledger');
    await row.locator('.kl-take').click(); A.deepEqual((await S()).abil, []);
    for (const t of ['origin', 'attributes', 'trees', 'gear', 'sheet']) { await $('.kc-step[data-v=' + t + ']').click(); await fits('ledger ' + t); }
    await pick('flags'); A.match(await cls(), /kl-flagged/);
    for (const t of ['origin', 'attributes', 'trees', 'gear', 'sheet']) { await $('.kc-step[data-v=' + t + ']').click(); await fits('flags ' + t); }
    await p.locator('.kl-gear').click(); await p.keyboard.press('Escape'); A(await p.locator('.kl-menu').isHidden(), 'Escape closes the settings');

    // levelling up: Path and Discipline are fixed, so the flag shows the character instead
    await $('.kc-step[data-v=discipline]').click(); await $('[data-act=advstart]').first().click(); await $('.kc-step[data-v=discipline]').click();
    A.equal(await $('.kl-flag').count(), 0); A.equal(await $('.kl-who').count(), 1); await fits('level-up'); await shot('level-up');
    // the lesson has its own bar, so the settings stay out of it
    await p.goto('about:blank'); await p.goto(U + '/app/creator/#tutorial'); await $('.kc-coachb').first().waitFor(); A(await p.locator('.kl-bar').isHidden());

    // the rules page keeps its own plain look
    await p.goto(U + '/rules/creator/'); await $('.kc-step').first().waitFor(); A.equal(await p.locator('.kl, .kl-gear').count(), 0); A(kept);
    await c.close();
  }));
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
