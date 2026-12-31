// Levelling up in the character builder: what the character already had shows at full
// brightness with a lock, and only what can't be bought is grey. Runs in the ledger look,
// which shows every ability in full; creator-look.js covers the hanging flags.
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
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const storageState = { cookies: [], origins: [{ origin: U, localStorage: [{ name: 'ksbd-creator-look', value: 'ledger' }] }] };
  const run = async (tag, opts) => {
    const c = await b.newContext({ ...opts, storageState }), p = await c.newPage(); p.setDefaultTimeout(5000);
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
    const card = own.first(), tal = card.locator('.kc-talent'), had = card.locator('.kc-talent.on');
    A.match(await sec('Abilities').innerText(), /can't be bought.*A lock marks what you had before this level-up/s);
    // a template has no talents, and with no XP left neither can be bought
    A.equal(await had.count(), 0); A.equal(await tal.count(), 2);
    for (const i of [0, 1]) { A.match(await tal.nth(i).innerText(), /2 XP/); A(await bright(tal.nth(i)) < 0.5); }
    await $('[data-k=advAmount]').fill('9'); await $('[data-act=advadd]').click(); await step('Discipline');
    // with XP each is bright, and is bought and given back on its own
    A.equal(await bright(tal.nth(1)), 1); await shot('abilities', sec('Abilities'));
    const left = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('ksbd-creator-v1')); return d.abilities; });
    await card.locator('.kl-name').click(); if (!await tal.first().isVisible()) await card.locator('.kl-name').click(); A.equal(await own.count(), n, 'an owned ability stays');
    await tal.nth(1).click(); A.equal(await had.count(), 1); A.match(await $('.kc-advbar').innerText(), /7 XP to spend/);
    await tal.nth(0).click(); A.equal(await had.count(), 2); A.match(await $('.kc-advbar').innerText(), /5 XP to spend/);
    A.deepEqual(Object.values(await left())[0].talents, [0, 1]); await shot('talents', card);
    await tal.nth(0).click(); A.equal(await had.count(), 1);
    // the next level-up locks the talent they bought, and only that one
    await $('[data-act=advdone]').first().click(); await $('[data-act=advstart]').first().click(); await step('Discipline');
    A.equal(await card.locator('.kc-talent .kc-lock').count(), 1);
    if (!await tal.first().isVisible()) await card.locator('.kl-name').click();
    await tal.nth(1).click({ force: true }); A.equal(await had.count(), 1, 'a talent from before stays');
    // Attributes, actions and Merits: every dot they have is bright
    for (const [t, name] of [['Attributes', 'dots'], ['Merits', 'merits']]) {
      const s = $('.kc-step').filter({ hasText: t }); if (await s.count()) await s.first().click(); else await step(/Creed|Story|Life|Gear/);
      const o = await $('.kc-dot.on').evaluateAll(l => l.map(e => getComputedStyle(e).opacity)); A(o.length); A(o.every(x => x === '1'), name);
      A(await $('.kc-dot.kept').count(), name + ' have locks'); await shot(name, $('.kc-panel'));
    }
    await step('Martial'); A(await $('.kc-msel.fixed .kc-lock, .kc-node.fixed').count(), 'an old node shows as locked'); await shot('trees', $('.kc-msel:visible'));
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the screen');
    // GM override lifts the locks
    await step('Discipline'); await $('[data-act=override]').first().click(); A.equal(await $('.kc-lock').count(), 0);
    await c.close();
  };
  // abilities marked "(from rung 2)" can't be taken at Tier I, and go again if the Tier drops
  {
    const p = await b.newPage({ storageState }); p.on('pageerror', e => errs.push('rungs: ' + e.stack)); await p.goto(U + '/app/creator/');
    const r = await p.evaluate(() => {
      const K = KSBDCreator, B = K.blank(); B.path = 'Edge'; B.discipline = 'The Hunter'; K.use(B); K.normalize();
      const nc = K.disc().abilities.find(a => a.name === 'Snarl'), low = K.abilityBlock(nc);
      K.S.tier = 2; const ok = K.abilityBlock(nc); K.S.abilities[nc.name] = K.newAbility(); K.normalize(); const kept = !!K.S.abilities[nc.name];
      K.S.tier = 1; K.normalize(); return [low, ok, kept, !!K.S.abilities[nc.name]];
    });
    A.deepEqual(r, ['From rung 2 (Tier II).', '', true, false]); await p.close();
  }
  // a character saved when an ability came with a talent keeps what they had, for no XP
  {
    const p = await b.newPage({ storageState }); p.on('pageerror', e => errs.push('old saves: ' + e.stack)); await p.goto(U + '/app/creator/');
    const r = await p.evaluate(() => {
      const K = KSBDCreator, B = K.blank(); B.path = 'Edge'; B.discipline = 'The Hunter'; K.use(B); K.normalize();
      const full = K.xpLeft(), [x, y] = K.disc().abilities.filter(a => !K.abilityBlock(a)).map(a => a.name);
      K.S.abilities = { [x]: { talent: 1, both: false }, [y]: { talent: 0, both: true } }; K.S.adv = { base: { abilities: { [x]: { talent: 1, both: false } }, nodes: {} }, log: [] };
      K.normalize(); K.normalize(); const now = K.S.abilities, cost = full - K.xpLeft(), base = K.S.adv.base.abilities[x].talents;
      now[x].talents = []; now[x].talents.push(0); return [now[y].talents, cost, base, full - K.xpLeft()];
    });
    A.deepEqual(r, [[0, 1], 2, [1], 2]); await p.close();
  }
  // masteries: one free from Tier IV, more for 6 XP at Tier V, each needing both of its ability's talents
  {
    const p = await b.newPage({ storageState }); p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push('masteries: ' + e.stack)); await p.goto(U + '/app/creator/');
    await p.evaluate(() => {
      const K = KSBDCreator, B = K.blank(); B.path = 'Edge'; B.discipline = 'Cutter'; B.tier = 4; B.tab = 'discipline'; K.use(B); K.normalize();
      ['Draw and Cut', 'Parting Cut', 'Still Mind'].forEach(n => { K.S.abilities[n] = K.newAbility(); }); K.render();
    });
    const chip = n => p.locator('#ksbd-creator [data-act=mastery][data-v="' + n + '"]'), tal = (n, i) => p.locator('#ksbd-creator [data-act=talent][data-a="' + n + '"]').nth(i);
    const S = () => p.evaluate(() => [KSBDCreator.S.mastery, KSBDCreator.S.masteries, KSBDCreator.xpLeft()]), tier = t => p.evaluate(t => { KSBDCreator.S.xpEarned = 100; KSBDCreator.S.tier = t; KSBDCreator.render(); }, t);
    A.match(await chip('Still Mind').innerText(), /free/); await chip('Still Mind').click(); await chip('Draw and Cut').click();
    A.deepEqual(await S(), ['Draw and Cut', [], 100], 'at Tier IV the free one moves');
    await tier(5); A.match(await chip('Parting Cut').innerText(), /6 XP/);
    A.match(await chip('Parting Cut').getAttribute('data-why'), /both of the ability's talents.*free one is on Draw and Cut/);
    await tal('Parting Cut', 0).click(); A(await chip('Parting Cut').getAttribute('data-why')); await tal('Parting Cut', 1).click();
    await chip('Parting Cut').click(); A.deepEqual(await S(), ['Draw and Cut', ['Parting Cut'], 90]);
    if (shots) await p.locator('.kc-abils').screenshot({ path: path.join(shots, 'masteries.png') });
    const texts = await p.evaluate(() => KSBDCreator.disc().abilities.filter(a => ['Draw and Cut', 'Parting Cut'].includes(a.name)).every(a => document.querySelector('.kc-abils').innerText.includes('Mastery: ' + a.mastery))); A(texts);
    await tal('Parting Cut', 0).click(); A.deepEqual(await S(), ['Draw and Cut', [], 98], 'without both talents a bought mastery goes');
    await tal('Parting Cut', 0).click(); await chip('Parting Cut').click(); await tier(4); A.deepEqual((await S())[1], [], 'and below Tier V');
    await p.close();
  }
  // Still Mind's mastery: the status picked in the builder reaches play mode
  {
    const p = await b.newPage({ storageState }); p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push('still mind: ' + e.stack)); await p.goto(U + '/app/creator/');
    await p.evaluate(() => {
      const K = KSBDCreator, B = K.blank(); B.path = 'Edge'; B.discipline = 'Cutter'; B.tier = 4; B.tab = 'discipline'; B.name = 'Test'; K.use(B); K.normalize();
      K.S.abilities['Still Mind'] = K.newAbility(); K.S.mastery = 'Still Mind'; K.render();
    });
    const sel = p.locator('#ksbd-creator [data-k=mpick]'), said = () => p.evaluate(() => localStorage.getItem('ksbd-play-roster-v1').match(/this mastery \((\w+)\)/)[1]);
    A.deepEqual(await sel.locator('option').allInnerTexts(), ['Dazed', 'Pacified', 'Hatred']); A.equal(await said(), 'Dazed');
    await p.locator('#ksbd-creator [data-act=talent][data-a="Still Mind"]').nth(1).click(); await sel.selectOption('Stunned'); A.equal(await said(), 'Stunned');
    if (shots) await p.locator('.kc-abils').screenshot({ path: path.join(shots, 'still-mind.png') });
    await p.locator('#ksbd-creator [data-act=talent][data-a="Still Mind"]').nth(1).click(); A.equal(await said(), 'Dazed', 'Stunned goes with talent B');
    await p.close();
  }
  await run('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined });
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
