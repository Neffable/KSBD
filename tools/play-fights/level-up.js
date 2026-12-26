// Levelling up in the character builder: what the character already had shows at full
// brightness with a lock, and only what can't be bought is grey.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/level-up.js /tmp/site [screenshot folder]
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

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const run = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage(); p.setDefaultTimeout(5000);
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    const $ = s => p.locator('#ksbd-creator ' + s), step = t => $('.kc-step').filter({ hasText: t }).first().click();
    const shot = async (n, l) => { if (!shots) return; await p.addStyleTag({ content: '.ka-top, .kc-flash { visibility: hidden }' }); await l.first().screenshot({ path: path.join(shots, n + '-' + tag + '.png') }); };
    const sec = t => $('.kc-sec').filter({ has: p.locator('h3', { hasText: t }) }).first();
    // how bright a control really is, with every parent's fading counted
    const bright = l => l.evaluate(e => { let o = 1; for (; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; });
    await p.goto(U + '/app/creator/'); await $('[data-act=template]').first().click();
    await step('Discipline');
    A.equal(await $('.kc-lock').count(), 0, 'no locks outside level-up');
    await $('[data-act=advstart]').first().click(); await step('Discipline');
    // no XP to spend yet: owned is bright and locked, the rest is grey
    const own = $('.kc-abil.on'), n = await own.count(); A(n > 0);
    for (let i = 0; i < n; i++) {
      A.equal(await bright(own.nth(i)), 1); A.equal(await own.nth(i).locator('.kc-abil-h .kc-lock').count(), 1);
    }
    const card = own.first(), other = card.locator('.kc-talent:not(.on)'), both = card.locator('[data-act=both]');
    A.match(await sec('Abilities').innerText(), /can't be bought.*A lock marks what you had before this level-up/s);
    const poor = await both.getAttribute('aria-disabled');
    if (poor) { A(await bright(other) < 0.5); A(await bright(both) < 0.5); }
    await $('[data-k=advAmount]').fill('9'); await $('[data-act=advadd]').click(); await step('Discipline');
    // with XP: the second talent is bright, says how to buy it, and can be bought and given back
    A.equal(await bright(other), 1); A.equal(await bright(both), 1); await shot('abilities', sec('Abilities'));
    const first = await card.locator('.kc-talent.on').innerText();
    await other.click({ force: true }); A.match(await p.locator('.kc-flash').textContent(), /Also learn talent/);
    await card.locator('.kc-abil-h').click({ force: true }); A.equal(await own.count(), n, 'an owned ability stays');
    await both.click(); A.equal(await card.locator('.kc-talent.on').count(), 2);
    for (const i of [0, 1]) { await card.locator('.kc-talent').nth(i).click({ force: true }); A.equal(await card.locator('.kc-talent.on').count(), 2, 'the talents can\'t be swapped'); }
    await both.click(); A.equal(await card.locator('.kc-talent.on').innerText(), first);
    // Attributes, actions and Merits: every dot they have is bright
    for (const [t, name] of [['Attributes', 'dots'], ['Merits', 'merits']]) {
      const s = $('.kc-step').filter({ hasText: t }); if (await s.count()) await s.first().click(); else await step(/Creed|Story|Life|Gear/);
      const o = await $('.kc-dot.on').evaluateAll(l => l.map(e => getComputedStyle(e).opacity)); A(o.length); A(o.every(x => x === '1'), name);
      A(await $('.kc-dot.kept').count(), name + ' have locks'); await shot(name, $('.kc-panel'));
    }
    await step('Trees'); A(await $('.kc-msel.fixed .kc-lock, .kc-node.fixed').count(), 'an old node shows as locked'); await shot('trees', $('.kc-msel:visible'));
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the screen');
    // GM override lifts the locks
    await step('Discipline'); await $('[data-act=override]').first().click(); A.equal(await $('.kc-lock').count(), 0);
    await c.close();
  };
  // abilities marked "(from rung 2)" can't be taken at Tier I, and go again if the Tier drops
  {
    const p = await b.newPage(); p.on('pageerror', e => errs.push('rungs: ' + e.stack)); await p.goto(U + '/app/creator/');
    const r = await p.evaluate(() => {
      const K = KSBDCreator, B = K.blank(); B.path = 'Edge'; B.discipline = 'Duellist'; K.use(B); K.normalize();
      const nc = K.disc().abilities.find(a => a.name === 'Next Challenger'), low = K.abilityBlock(nc);
      K.S.tier = 2; const ok = K.abilityBlock(nc); K.S.abilities[nc.name] = { talent: 0, both: false }; K.normalize(); const kept = !!K.S.abilities[nc.name];
      K.S.tier = 1; K.normalize(); return [low, ok, kept, !!K.S.abilities[nc.name]];
    });
    A.deepEqual(r, ['From rung 2 (Tier II).', '', true, false]); await p.close();
  }
  await run('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined });
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
