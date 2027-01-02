// The Bag button in the middle of a fight (lookHtml in play-items.js): what it shows, that nothing can be changed
// there, keys and Escape, the end of the fight, a friend's own hero only, and the phone's bar.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/bag-look.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch(), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async o => { const c = await b.newContext(o); c.setDefaultTimeout(8000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); return c; };
  const waits = p => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  const mine = async p => { await waits(p); if (await p.evaluate(() => KSBDPlay.state().waiting.kind === 'choose')) await p.locator('[data-pick]').first().click(); await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; }); };
  const box = p => p.locator('.kpb-bag .kp-mbox').innerText();
  const pack = p => p.evaluate(() => JSON.stringify(KSBDPlay.ui.setup.packs));
  for (const [name, o] of [['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['wide', { viewport: { width: 1440, height: 900 } }]]) {
    const c = await open(o), p = await c.newPage(), shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'bag-look-' + name + '-' + n + '.png') }); } };
    await p.goto(U + '/app/'); await p.locator('[data-game=new]').first().waitFor({ state: 'attached' }); await p.evaluate(() => document.querySelector('[data-game=new]').click());
    await p.evaluate(() => {
      const X = KSBDPlay, B = X.bag; Object.assign(X.ui.setup, { party: { cutter: 'me' }, enc: 'fb', fb: { foes: [['rog', 1]], map: 'alley', lvl: 'standard' }, speed: 0, ask: false });
      for (const item of ['use:Fire dust', 'use:Paper talisman', 'use:Thunder egg', 'use:Smoke pellet', "use:Pilgrim's wraps", 'relic:An iron begging bowl', 'weapon:Greatsword', 'thing']) B.op({ op: 'award', what: 'item', to: 'cutter', item, spell: B.spells[0].name, n2: item === 'thing' ? 'A rusted key' : '' });
      const t = B.packOf('cutter').items.find(i => i.of === 'An iron begging bowl'); B.op({ op: 'on', k: 'cutter', id: t.id }); B.op({ op: 'wake', k: 'cutter', id: t.id, n: 'Nothing in the Bowl' }); X._t.render();
    });
    await p.locator('[data-cmd=start]').first().click(); await mine(p);
    const was = await pack(p); await p.evaluate(() => { KSBDPlay.state().units.find(u => u.key === 'cutter').bag[0].used = true; KSBDPlay._t.render(); });
    await p.locator('[data-bag=look]').first().click(); await shot('open'); const t = await box(p), spell = await p.evaluate(() => KSBDPlay.bag.spells[0].text.slice(0, 30));
    for (const w of [/Fire dust\s+Uncommon\s+Used/, /2 of 3 left/i, /Left in the bag[\s\S]*Smoke pellet/i, /For between fights[\s\S]*Pilgrim's wraps/i, /In the other hand/, /Nothing in the Bowl \(Passive\): /, /Greatsword/, /A rusted key/]) A.match(t, w);
    A.ok(t.includes(spell), 'a talisman says what its spell does');
    A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.kpb-bag button, .kpb-bag select, .kpb-bag input')].map(e => e.dataset.bag)), ['close']); // nothing to change
    await p.keyboard.press('1'); await p.keyboard.press('e'); A.equal(await p.evaluate(() => KSBDPlay.ui.pending), null); // the fight's keys wait
    await p.keyboard.press('Escape'); A.deepEqual(await p.evaluate(() => [!!document.querySelector('.kpb-bag'), !!document.querySelector('.kg-menu'), document.activeElement.dataset.bag]), [false, false, 'look']); A.equal(await pack(p), was);
    if (name === 'phone') { // the bar has room for it, with a long name too
      for (const width of [320, 375]) { await p.setViewportSize({ width, height: 660 }); await p.evaluate(() => { KSBDPlay.state().units.find(u => u.key === 'cutter').name = 'Mathra of the Long Road'; KSBDPlay._t.render(); });
        const r = await p.evaluate(() => [...document.querySelectorAll('.kpa-bar .kg-vitals > button')].map(e => { const q = e.getBoundingClientRect(); return [q.left, q.right]; })); A.equal(r.length, 2); A.ok(r[0][1] <= r[1][0] && r[1][1] <= width, width + ': ' + JSON.stringify(r)); await shot(width); }
    }
    // open when the fight ends: it shuts, and doesn't turn into the one that changes gear
    await p.locator('[data-bag=look]').first().click(); await p.evaluate(() => KSBDPlay._t.gmTool({ op: 'end', how: 'win' })); await p.waitForFunction(() => KSBDPlay.state().over); await p.evaluate(() => KSBDPlay._t.render());
    A.equal(await p.locator('.kpb-bag, [data-bag=look]').count(), 0); await c.close();
  }
  // ---- a friend looks in their own hero's bag, and only there
  const c = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage();
  await p.goto(U + '/app/'); await p.locator('[data-game=new]').first().waitFor({ state: 'attached' }); await p.evaluate(() => document.querySelector('[data-game=new]').click()); await p.evaluate(() => { Object.assign(KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'me' }, enc: 'alley', speed: 0 }); KSBDPlay._t.saveSetup(); KSBDPlay._t.render(); });
  await p.locator('[data-game=tab][data-k=friends]').click(); await p.locator('[data-net=open]').click(); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const g = await c.newPage(); await g.goto(url); await g.locator('.kp-netname').fill('Ann'); await g.locator('[data-net=join]').click(); await g.locator('[data-net=sit][data-key=monk]').click(); await g.locator('text=Yours: give back').waitFor();
  await p.evaluate(() => { KSBDPlay.bag.op({ op: 'award', what: 'item', to: 'monk', item: 'use:Smoke pellet' }); KSBDPlay._t.render(); });
  await p.bringToFront(); await p.locator('[data-game=tab][data-k=fight]').click(); await p.locator('[data-cmd=start]').first().click(); await g.locator('.kpa-map').waitFor();
  const has = k => g.evaluate(k => KSBDPlay.bag.lookBtn(KSBDPlay.state().units.find(u => u.key === k && !u.crew)) !== '', k);
  A.deepEqual([await has('monk'), await has('cutter')], [true, false]);
  await g.bringToFront(); await g.evaluate(() => KSBDPlay.bag.click({ bag: 'look', k: 'monk' })); A.match(await box(g), /Smoke pellet/); await g.evaluate(() => KSBDPlay.bag.click({ bag: 'look', k: 'cutter' })); A.equal(await g.locator('.kpb-bag').count(), 0);
  A.deepEqual(errs, []); console.log('ok: the bag in a fight, to look at'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
