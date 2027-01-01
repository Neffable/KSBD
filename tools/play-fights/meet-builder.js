// Where Styles Meet in the character builder and on the rules pages: greyed until both halves are known, its cost, what a
// fight gets, and characters saved while four of the abilities were still in Ki Rata's and Pilgrim Fist's trees.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/meet-builder.js /tmp/site
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2] || '/tmp/site';
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0, async () => {
  try {
    const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
    for (const width of [1300, 390]) {
      const p = await b.newPage({ viewport: { width, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
      await p.goto(U + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
      await p.evaluate(() => { const K = KSBDCreator; K.template(K.templates[0]); Object.assign(K.S, { name: 'Ryo', tier: 3, xpEarned: 62, tab: 'trees' }); K.S.nodes['Sword Law'] = ['root']; K.normalize(); K.view('Where Styles Meet'); K.render(); });
      const card = p.locator('.kc-meet .kc-node', { hasText: 'The Line Goes On' }), cls = () => card.getAttribute('class');
      A.equal(await p.locator('.kc-meet .kc-node').count(), 16); A.match(await cls(), /locked/);
      const left = () => p.evaluate(() => KSBDCreator.xpLeft());
      await p.evaluate(() => { const K = KSBDCreator; K.owned('Sword Law').push('Thought Is Slower'); K.normalize(); K.render(); });
      A.match(await cls(), /open/); const had = await left(); await card.click(); A.match(await cls(), /own/); A.equal(had - await left(), 4);
      A.ok(await p.evaluate(() => KSBDCreator.snapshot().abil.includes('The Line Goes On')));
      // forgetting a half gives back both
      await p.evaluate(() => { const K = KSBDCreator, l = K.S.nodes['Sword Law']; l.splice(l.indexOf('Thought Is Slower'), 1); K.normalize(); K.render(); });
      A.match(await cls(), /locked/); A.equal(await left(), had + 3); await p.close();
    }
    const p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    // an upgrade of a Form is part of that Form only
    const more = await p.evaluate(() => { const K = KSBDCreator; K.use(K.blank()); K.template(K.templates[1]); Object.assign(K.S, { name: 'Palms', tier: 3, xpEarned: 62, nodes: { 'Empty Palms': ['root', 'Flurry of Palms'], 'Leisure Kicks': ['root', 'Flicker Kick', 'Long Legs', 'Sure Feet', 'Two Kicks'], 'Where Styles Meet': ['Hands and Feet'] } });
      return ['Empty Palms', 'Leisure Kicks'].map(f => { K.S.form = f; K.normalize(); const s = K.snapshot(); return s.formMore.some(m => m[0] === 'Hands and Feet'); }); });
    A.deepEqual(more, [true, false]);
    // any Tier I trick: the clan's own is enough
    A.equal(await p.evaluate(() => { const K = KSBDCreator; Object.assign(K.S, { clan: 'Moth', nodes: { 'Flying Snow': ['root', 'Lost in the Snow'], 'The Shadow Arts': ['root'] } }); K.normalize(); return K.nodeGate('Where Styles Meet', 'Nobody Looks Up') + '|' + K.has('Flying Snow', 'Lost in the Snow'); }), '|true');
    // a saved pilgrim, in a level-up as well
    const old = await p.evaluate(() => { const K = KSBDCreator, PF = 'Pilgrim Fist', n = { [PF]: ['root', 'Marching Song', "Warden's Song"], 'Shivering Arrow': ['root', 'Quick Shot'] }, S = Object.assign(K.blank(), K.S, { name: 'Old', tier: 3, xpEarned: 62, form: PF, nodes: JSON.parse(JSON.stringify(n)) });
      S.adv = { base: { abilities: {}, nodes: JSON.parse(JSON.stringify(n)) } }; K.use(K.fromSaved(S)); K.normalize(); return [K.S.nodes, K.S.adv.base.nodes].map(x => [x[PF].join(), x['Where Styles Meet'].join()].join('/')); });
    A.deepEqual(old, ["root,Marching Song/Warden's Song", "root,Marching Song/Warden's Song"]);
    // the rules: every ability it needs is a link to a card that's there, and each style lists its own
    await p.goto(U + '/rules/where-styles-meet/'); const links = await p.evaluate(() => [...document.querySelectorAll('.kx-node__kind a[href*="#node-"]')].map(a => a.href));
    A.equal(await p.locator('.kx-node').count(), 16); A.ok(links.length >= 34, String(links.length));
    for (const l of new Set(links)) { const u = new URL(l), h = fs.readFileSync(path.join(root, u.pathname, 'index.html'), 'utf8'); A.ok(h.includes('id="' + u.hash.slice(1) + '"'), l); }
    for (const [s, n] of [['pilgrim-fist', 3], ['the-art-of-cutting', 3], ['ki-rata', 2]]) { await p.goto(U + '/rules/styles/' + s + '/'); A.equal(await p.locator('a[href*="where-styles-meet/#node-"]:not(.md-nav__link)').count(), n, s); }
    A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
  } catch (e) { console.error(e); process.exit(1); }
});
