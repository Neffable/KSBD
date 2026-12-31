// What Attribute dots cost in the builder (trees.md): the new dot x 2 XP, no limit per Tier, the first level-up
// fixing which dots were free, and characters from when every dot cost 6 XP never paying more than they did.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/attribute-cost.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), errs = [], p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  p.on('pageerror', e => errs.push(e.stack)); p.setDefaultTimeout(5000);
  await p.goto('http://localhost:' + srv.address().port + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
  const shot = n => SHOTS ? p.screenshot({ path: path.join(SHOTS, n + '.png') }) : null;
  const start = (at, more, old) => p.evaluate(([at, more, old]) => {
    const K = KSBDCreator, B = K.blank(); ['Might', 'Grace', 'Wits', 'Presence', 'Guile', 'Resolve'].forEach((n, i) => { B.attributes[n] = at[i]; });
    Object.assign(B, { name: 'Dot', tab: 'attributes' }, more); if (old) { delete B.attrCost; delete B.attrOld; delete B.attrPlaced; }
    K.use(K.fromSaved(JSON.parse(JSON.stringify(B)))); K.render();
  }, [at, more || {}, old]);
  const spent = () => p.evaluate(() => { const S = KSBDCreator.S; return (S.xpEarned == null || S.xpEarned === '' ? [12, 25, 62, 100, 150][S.tier - 1] : +S.xpEarned) - KSBDCreator.xpLeft(); });
  const dot = n => p.locator('.kc-attr [aria-label="' + n + '"]'), why = n => dot(n).getAttribute('data-why'), at = n => p.evaluate(n => KSBDCreator.S.attributes[n], n);

  // making a character: the free dots cover the dearest, in whatever order they're tapped
  for (const [a, xp] of [[[3, 2, 1], 0], [[4, 1, 1], 0], [[4, 2, 1], 4], [[3, 3, 1], 6], [[5, 1, 1], 10], [[4, 4, 1], 18], [[5, 5, 5], 10 + 28 + 28]]) { await start(a.concat(1, 1, 1), { xpEarned: 500 }); A.equal(await spent(), xp, a.join()); }
  await start([3, 2, 1, 1, 1, 1]); await dot('Might 4').click(); A.equal(await spent(), 4);
  A.match(await why('Might 5'), /free Body dots are placed.*costs 10 XP and you have 8 left/); await shot('making');
  await start([4, 1, 1, 1, 1, 1], { xpEarned: 9 }); A.match(await why('Might 5'), /costs 10 XP and you have 9 left/);
  // no limit per Tier: three bought dots at Tier I, and they stay when the Tier changes
  await start([4, 3, 2, 1, 1, 1], { xpEarned: 30 }); A.equal(await spent(), 14); A.equal(await at('Grace'), 3);

  // a level-up fixes the free dots, so each new one costs the new dot x 2, also after the level-up and a save
  await start([3, 2, 1, 1, 1, 1], { xpEarned: 60 }); await p.locator('#ksbd-creator [data-act=advstart]').first().click(); await p.locator('#ksbd-creator .kc-step', { hasText: /Attributes/ }).first().click();
  await dot('Might 4').click(); A.equal(await spent(), 8); await dot('Might 5').click(); A.equal(await spent(), 18); await dot('Wits 2').click(); A.equal(await spent(), 22); await shot('level-up');
  await dot('Might 5').click(); A.equal(await spent(), 12, 'giving a new dot back'); await dot('Presence 3').click(); A.equal(await spent(), 12, 'free dots not placed yet are still free');
  await p.locator('#ksbd-creator [data-act=advdone]').first().click(); A.equal(await spent(), 12);
  await p.evaluate(() => { KSBDCreator.use(KSBDCreator.fromSaved(JSON.parse(JSON.stringify(KSBDCreator.S)))); KSBDCreator.render(); }); A.equal(await spent(), 12);
  // a template or a blank sheet starts fresh
  await p.evaluate(() => { KSBDCreator.template(KSBDCreator.templates[0]); KSBDCreator.render(); }); A.equal(await p.evaluate(() => KSBDCreator.S.attrPlaced), null);

  // characters from before: never more than 6 a dot, in or out of a level-up, and still so once saved again
  const worst = await p.evaluate(() => {
    const K = KSBDCreator, N = ['Might', 'Grace', 'Wits'], bad = []; let n = 0;
    for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let c = 1; c <= 5; c++) for (const mode of ['plain', 'respread', 'level-up']) {
      const s = JSON.parse(JSON.stringify(K.blank())), bought = Math.max(0, a + b + c - 6); if (bought > 5) continue;
      delete s.attrCost; delete s.attrOld; delete s.attrPlaced; s.tier = 5; s.xpEarned = 1000; N.forEach((k, i) => { s.attributes[k] = [a, b, c][i]; });
      if (mode === 'respread') delete s.perks;
      if (mode === 'level-up') s.adv = { base: { tier: 5, abilities: {}, nodes: {}, attributes: Object.assign({}, s.attributes, { Might: Math.max(1, a - 1) }) }, log: [] };
      K.use(K.fromSaved(s)); K.normalize(); const x = 1000 - K.xpLeft(), again = (K.use(K.fromSaved(JSON.parse(JSON.stringify(K.S)))), K.normalize(), 1000 - K.xpLeft());
      n++; if (x > 6 * bought || again !== x || N.some((k, i) => K.S.attributes[k] !== [a, b, c][i])) bad.push([a, b, c, mode, x, again]);
    }
    return { n, bad };
  });
  A.ok(worst.n > 200); A.deepEqual(worst.bad, []);
  await start([5, 1, 1, 1, 1, 1], { xpEarned: 6 }, true); A.equal(await spent(), 6); // and new dots on them cost the new price
  await start([4, 3, 1, 1, 1, 1], { xpEarned: 60, tier: 2 }, true); A.equal(await spent(), 10); await dot('Might 5').click(); A.equal(await spent(), 20);
  // moving their dots for free doesn't cost more either, and the price holds once they're done
  await p.evaluate(() => { const K = KSBDCreator, s = JSON.parse(JSON.stringify(K.blank())); delete s.perks; delete s.attrCost; delete s.attrOld; Object.assign(s, { name: 'Old', tab: 'attributes', xpEarned: 6 }); Object.assign(s.attributes, { Might: 3, Grace: 3 }); K.use(K.fromSaved(s)); K.render(); });
  await dot('Grace 1').click(); await dot('Might 5').click(); A.equal(await at('Might'), 5); A.equal(await spent(), 6); await p.locator('.kc-respread button').click(); A.equal(await spent(), 6);
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
