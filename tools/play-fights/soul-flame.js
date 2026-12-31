// What a style's own flame costs in the builder (styles.md#soul-flame): once, on the Form, by Origin,
// and nothing more for characters who already knew the style.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/soul-flame.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], PALMS = 'Empty Palms', CARTS = 'Demon Flips the Cart';
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), errs = [], p = await (await b.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  p.on('pageerror', e => errs.push(e.stack)); p.setDefaultTimeout(5000);
  await p.goto('http://localhost:' + srv.address().port + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
  // a character with these nodes: what they've spent, and what they still know. old: saved before the change
  const make = (origin, nodes, old, more) => p.evaluate(([origin, nodes, old, more]) => {
    const K = KSBDCreator, s = Object.assign(JSON.parse(JSON.stringify(K.blank())), { name: 'Flame', origin, nodes, tier: 3, xpEarned: 100, tab: 'trees' }, more);
    if (old) { delete s.flameCost; delete s.flameOld; }
    K.use(K.fromSaved(s)); K.normalize(); K.view(Object.keys(nodes)[0]); K.render();
    const spent = s.xpEarned - K.xpLeft(), kept = JSON.stringify(K.S.nodes);
    K.use(K.fromSaved(JSON.parse(JSON.stringify(K.S)))); K.normalize(); K.render();
    return { spent, again: s.xpEarned - K.xpLeft(), kept, same: kept === JSON.stringify(K.S.nodes) };
  }, [origin, nodes, old, more || {}]);
  const spent = async (...a) => { const r = await make(...a); A.equal(r.again, r.spent, 'the same once saved again'); A.ok(r.same); return r.spent; };
  const base = await spent('Angel', { [PALMS]: ['root', 'Flurry of Palms'], 'Leisure Kicks': ['root'] }); // one Form free, one at 3, and a Tier I node

  A.equal(base, 6);
  for (const [o, x] of [['Servant', 1], ['Human', 2], ['Devil', 4]]) {
    A.equal(await spent(o, { [PALMS]: ['root'] }), 3 + x, o);
    A.equal(await spent(o, { [PALMS]: ['root', 'Flurry of Palms'] }), 6 + x, o + ' pays it once');
    A.equal(await spent(o, { 'Leisure Kicks': ['root'] }), 3, o + ' in a style without a flame');
    A.equal(await spent(o, { [PALMS]: ['root'] }, true), 3, o + ' who already knew it');
    A.equal(await spent(o, { [PALMS]: ['root', 'Flurry of Palms'] }, true), 6, o + ' who already knew more of it');
    A.equal(await spent(o, { [PALMS]: ['root'] }, false, { fated: true, heirloom: PALMS }), 0, o + ' with it as an heirloom');
  }
  A.equal(await spent('Human', { [CARTS]: ['root'] }), 5); A.equal(await spent('Devil', { [CARTS]: ['root'] }), 3); A.equal(await spent('Human', { [CARTS]: ['root'] }, true), 3);
  for (const o of ['Angel', 'Servant']) A.equal((await make(o, { [CARTS]: ['root'] })).kept, '{}', o + " can't learn it");
  // one old style doesn't cover the other
  await make('Human', { [PALMS]: ['root'] }, true); A.equal(await p.evaluate(c => { KSBDCreator.owned(c).push('root'); return 100 - KSBDCreator.xpLeft(); }, CARTS), 8);

  // the page says so before you buy, and says why you can't
  const see = async (o, t, xp) => { await make(o, {}, false, { xpEarned: xp }); await p.evaluate(t => { KSBDCreator.S.tab = 'trees'; KSBDCreator.view(t); KSBDCreator.render(); }, t); return p.locator('.kc-tview').innerText(); };
  A.match(await see('Devil', PALMS, 12), /hot black flame isn't this style's, so its Form costs you 7 XP, 4 more than usual/); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'devil-palms.png') });
  A.match(await see('Human', CARTS, 12), /costs you 5 XP, 2 more/); A.ok(!/costs you/.test(await see('Devil', CARTS, 12))); A.ok(!/costs you/.test(await see('Angel', PALMS, 12)));
  A.equal(await p.evaluate(t => { KSBDCreator.S.origin = 'Devil'; KSBDCreator.S.xpEarned = 6; const no = KSBDCreator.canPay(t, 'root'); KSBDCreator.S.xpEarned = 7; return no + ' ' + KSBDCreator.canPay(t, 'root'); }, PALMS), 'false true');
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
