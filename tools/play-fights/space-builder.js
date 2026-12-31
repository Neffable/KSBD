// The art of Space in the character builder: prices, what opens what, the old deepening paid back,
// the picture on a computer and a phone, and that what they buy reaches the app's fights.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/space-builder.js /tmp/site [part of a check's name]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], only = process.argv[3];
function builder() {
  const K = KSBDCreator, T = {};
  const mk = o => { const B = K.blank(); Object.assign(B, { name: 'Vey', tier: 5, xpEarned: 200, origin: 'Human', people: '', path: 'Art', discipline: 'White Hand', words: ['Space', 'Cut', 'Bind', 'Turn', 'Open'] }, o || {}); K.use(B); K.normalize(); return K.S; };
  const cost = f => { const a = K.xpLeft(); f(); K.normalize(); return a - K.xpLeft(); };
  T['eight abilities and two crossings, 46 XP with Space itself'] = () => { const n = K.D.art.arts.Space, c = K.D.art.crossings; const x = n.reduce((s, q) => s + q.xp, 3); return n.length === 8 && c.length === 2 && x === 46 || [n.length, c.length, x]; };
  T['an upgrade needs its spell, its Tier and the XP'] = () => {
    mk({ words: ['Space', 'Bind'] }); const a = K.artGate('Open Cut'); mk({ tier: 1 }); const b = K.artGate('Open Cut'); mk({ xpEarned: 12 }); const c = K.artGate('Open Cut'); mk(); return /Learn Cut first/.test(a) && /Tier II/.test(b) && /XP/.test(c) && !K.artGate('Open Cut') || [a, b, c]; };
  T['the keystone needs one from each half, and the last secret the keystone'] = () => {
    const S = mk(); S.arts = ['Wrong Door', 'The Door Stays Open']; const a = K.artGate('Here and There'); S.arts = ['Wrong Door', 'Open Cut']; const b = K.artGate('Here and There'), c = K.artGate('There Is No Distance'); S.arts.push('Here and There'); return /Needs Open Cut or Tied Together/.test(a) && !b && /Needs Here and There/.test(c) && !K.artGate('There Is No Distance') || [a, b, c]; };
  T['prices, and giving one up takes what leans on it'] = () => {
    const S = mk(); const c = ['Wrong Door', 'Open Cut', 'Here and There', 'There Is No Distance'].map(n => cost(() => S.arts.push(n))).join(); S.arts.splice(1, 1); K.normalize(); return c === '5,4,8,7' && S.arts.join() === 'Wrong Door' || [c, S.arts]; };
  T['crossings need all three Words'] = () => { mk(); const a = K.artGate('The Long Look'); mk({ words: ['Space', 'Open', 'Sight'] }); const b = K.artGate('The Long Look'), c = K.artGate('Heart in Hand'); return /Sight/.test(a) && !b && /Cut and Flesh/.test(c) || [a, b, c]; };
  T['a deepened Space is paid back, others stay'] = () => {
    const o = JSON.parse(JSON.stringify(mk())); const clean = K.xpLeft(); o.deep = ['Space', 'Cut']; delete o.arts; K.use(K.fromSaved(o)); K.normalize(); return K.S.deep.join() === 'Cut' && K.xpLeft() === clean - 3 && K.checks().some(w => /Space has an art of its own/.test(w[1])) || [K.S.deep, K.xpLeft(), clean]; };
  T['they reach the app: names, loadout and the words of an upgrade'] = () => {
    const S = mk({ form: 'art:White' }); S.arts = ['Open Cut', 'Wrong Door', 'Here and There']; S.loadout = ['s:Cut|Space', 'x:Here and There']; K.normalize(); const s = K.snapshot();
    const cut = s.plan.actions.find(x => x.name === 'Distance Cut'), aside = s.plan.watch.find(x => x.name === 'Fold Aside'); return s.loadout.join() === 'Distance Cut,Here and There' && ['Open Cut', 'Wrong Door'].every(n => s.abil.includes(n)) && /Open Cut:/.test(cut.text) && /Wrong Door:/.test(aside.text) || [s.loadout, s.abil, cut, aside]; };
  T['a crossing is a question mark until both subjects are known'] = () => { mk(); K.S.tab = 'art'; K.render(); const q = () => [...document.querySelectorAll('.kc-art.wide .kc-an')].filter(b => b.querySelector('b').textContent === '?').length; const a = q(); mk({ words: ['Space', 'Sight'] }); K.S.tab = 'art'; K.render(); return a === 2 && q() === 1 || [a, q()]; };
  T['every ability of Space has a place in both pictures'] = () => { mk({ words: ['Space', 'Sight', 'Flesh'], artRoads: { 'Red-White': { road: 'Sign a contract' } } }); K.S.tab = 'art'; K.render(); const all = K.D.art.arts.Space.concat(K.D.art.crossings).map(x => x.name); return ['wide', 'tall'].every(w => { const h = [...document.querySelectorAll('.kc-art.' + w + ' .kc-an b')].map(b => b.textContent); return h.length === 17 && all.every(n => h.includes(n)); }); };
  T['tapping one shows it, and Learn buys it'] = () => {
    mk(); K.S.tab = 'art'; K.render(); [...document.querySelectorAll('.kc-art.wide .kc-an')].find(b => /Wrong Door/.test(b.textContent)).click(); const t = document.querySelector('.kc-artd').textContent; document.querySelector('.kc-artd [data-act="artbuy"]').click(); return /teleport the attacker/.test(t) && K.S.arts.includes('Wrong Door') || [t, K.S.arts]; };
  return T;
}
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0, async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 900 } }), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const url = 'http://localhost:' + srv.address().port + '/rules/creator/'; await pg.goto(url);
  await pg.evaluate('window.LIB=(' + builder.toString() + ')()');
  let bad = 0, n = 0;
  for (const t of await pg.evaluate(() => Object.keys(LIB))) { if (only && !t.includes(only)) continue; n++; const r = await pg.evaluate(async t => { try { const v = await LIB[t](); return v === true ? '' : JSON.stringify(v); } catch (e) { return 'threw ' + e.stack; } }, t); if (r) { bad++; console.log('FAIL ' + t + ': ' + r); } }
  // which picture shows, that no name runs out of its box, and that the page doesn't scroll sideways
  for (const [w, want] of [[1280, 'wide'], [390, 'tall']]) {
    n++; await pg.setViewportSize({ width: w, height: 900 }); await pg.evaluate(() => { const K = KSBDCreator, B = K.blank(); Object.assign(B, { name: 'Vey', tier: 5, xpEarned: 200, path: 'Art', discipline: 'White Hand', words: ['Space', 'Cut', 'Bind', 'Turn', 'Open', 'Sight', 'Flesh'], arts: ['Open Cut', 'Wrong Door', 'Here and There'], artRoads: { 'Red-White': { road: 'Sign a contract' } } }); K.use(B); K.normalize(); K.S.tab = 'art'; K.artPick('Heart in Hand'); K.render(); });
    const r = await pg.evaluate(() => { const v = [...document.querySelectorAll('.kc-art')].filter(e => e.offsetWidth); return { shown: v.map(e => e.className).join(), out: [...v[0].querySelectorAll('.kc-an')].filter(b => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), side: document.documentElement.scrollWidth - innerWidth }; });
    if (r.shown !== 'kc-art ' + want || r.out.length || r.side > 0) { bad++; console.log('FAIL the picture at ' + w + ' px: ' + JSON.stringify(r)); }
    if (process.env.SHOTS) await (await pg.$$('.kc-sec')).reduce(async (p, s) => { await p; if (/^The art of Space/.test(await s.textContent())) await s.screenshot({ path: process.env.SHOTS + '/builder-' + w + '.png' }); }, null);
  }
  errs.forEach(e => console.log('page error: ' + e)); console.log((n - bad) + ' of ' + n + ' checks passed');
  await b.close(); srv.close(); process.exit(bad || errs.length ? 1 : 0);
});
