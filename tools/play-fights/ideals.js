// Ideals and Burdens in the builder (beyond-combat.md): an old character's Convictions carried over,
// Burdens taken off the action dice, the limits, and what a fight gets.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/ideals.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), errs = [];
  for (const [w, h, name] of [[1300, 900, 'desk'], [390, 844, 'phone']]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
    p.on('pageerror', e => errs.push(e.stack)); p.setDefaultTimeout(5000);
    await p.goto('http://localhost:' + srv.address().port + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const S = () => p.evaluate(() => JSON.parse(JSON.stringify(KSBDCreator.S)));
    // saved before January 2027: three Convictions, a Creed and the Fated with an heirloom Form
    const load = more => p.evaluate(more => { const K = KSBDCreator, s = JSON.parse(JSON.stringify(K.blank())); delete s.ideals; delete s.burdens; delete s.newIdeals; delete s.oldFated;
      K.use(K.fromSaved(Object.assign(s, { name: 'Old hand', tier: 3, xpEarned: 62, tab: 'life' }, more))); K.normalize(); K.S.tab = 'life'; K.render(); return 62 - K.xpLeft(); }, more);
    const nodes = { 'Empty Palms': ['root'] }, plain = await load({ nodes });
    A.equal(await p.locator('.kc-respread').count(), 0, 'nothing to say to a character who believed in nothing');
    A.equal(await load({ nodes, convictions: ['Never kneel', '', 'My crew'], creed: 'Royalty', fated: true, destiny: 'win', heirloom: 'Empty Palms' }), plain, 'an heirloom costs what any Form does'); A.ok(plain > 0);
    let s = await S(); A.deepEqual(s.ideals, ['Never kneel', '', 'My crew']); for (const k of ['convictions', 'creed', 'fated', 'destiny', 'heirloom']) A.ok(!(k in s), k);
    A.match(await p.locator('.kc-respread').innerText(), /Convictions are Ideals now[^]*the Fated/i);
    await p.locator('[data-act="newideals"]').click(); A.equal(await p.locator('.kc-respread').count(), 0);
    await p.evaluate(() => { const K = KSBDCreator; K.use(K.fromSaved(JSON.parse(JSON.stringify(K.S)))); K.normalize(); K.render(); }); A.equal(await p.locator('.kc-respread').count(), 0, 'the note came back');

    // writing them, and the note that one is missing
    await p.locator('input[data-k="ideal"][data-i="1"]').fill('I drew second'); A.equal((await S()).ideals[1], 'I drew second');
    A.equal((await p.evaluate(() => KSBDCreator.snapshot())).ideals, 'Never kneel · I drew second · My crew');

    // Burdens: only actions with dots, never the same one twice, never three on one, never below 1 die
    await p.evaluate(() => { const K = KSBDCreator; K.D.actions.forEach(a => { K.S.actions[a.name] = 0; }); K.S.actions.Force = 2; K.S.actions.Make = 1; K.S.actions.Sway = 1; K.S.attributes.Might = 1; K.render(); });
    const on = (i, j) => p.locator('select[data-k="burden-on"][data-i="' + i + '"][data-j="' + j + '"]'), opts = l => l.locator('option').allInnerTexts();
    const dice = async () => { await p.evaluate(() => { KSBDCreator.S.tab = 'attributes'; KSBDCreator.render(); }); const t = await p.locator('#ksbd-creator').textContent(); await p.evaluate(() => { KSBDCreator.S.tab = 'life'; KSBDCreator.render(); }); return t; };
    A.doesNotMatch(await dice(), /\(Burden/);
    for (let i = 0; i < 3; i++) await p.locator('[data-act="burdenadd"]').click();
    A.equal(await p.locator('[data-act="burdenadd"]').count(), 0, 'a fourth Burden');
    A.deepEqual((await opts(on(0, 0))).slice(1).sort(), ['Force', 'Make', 'Sway']);
    await p.locator('input[data-k="burden"][data-i="0"]').fill('A broken arm'); await on(0, 0).selectOption('Force'); A.ok(!(await opts(on(0, 1))).includes('Force'));
    await on(0, 1).selectOption('Make'); await on(1, 0).selectOption('Force'); A.ok(!(await opts(on(2, 0))).includes('Force'), 'three on one action');
    if (SHOTS) { await p.locator('.kc-burden').last().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, name + '-life.png') }); }
    const d = await dice(); A.match(d, /1 die \(Burden −2\)/); A.match(d, /\(Burden −1\)/);
    A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' scrolls sideways');
    await p.locator('[data-act="burdenoff"]').first().click(); s = await S(); A.equal(s.burdens.length, 2); A.deepEqual(s.burdens[0].on, ['Force', '']);

    // a broken save doesn't break the builder
    await p.evaluate(() => { const K = KSBDCreator; K.S.ideals = 'x'; K.S.burdens = [null, { on: ['Nonsense', 'Force'] }, { t: 5, on: 'x' }]; K.normalize(); K.render(); });
    s = await S(); A.deepEqual(s.ideals, ['', '', '']); A.deepEqual(s.burdens, [{ t: '', on: ['', 'Force'] }, { t: '5', on: ['', ''] }]);

    // giving up Joy costs 1 starting Flame, once
    const F = gave => p.evaluate(gave => { const K = KSBDCreator, T = 'Twenty Five Purities Path', ns = K.D.trees.find(t => t.name === T).nodes.filter(n => n.branch < 2).map(n => n.name); K.S.tier = 5; K.S.xpEarned = 300; K.S.override = true; K.S.nodes = { [T]: ['root'].concat(ns) }; K.S.gave = { eye1: gave }; K.normalize(); return K.snapshot(); }, gave);
    const before = await F('Sleep'), joy = await F('Joy'); A.deepEqual(joy.gave, ['Joy']); A.equal(joy.F, before.F - 1);
    // and a character put on the play list before then pays it in the fight, once
    const old = Object.assign({}, joy, { F: joy.F + 1, id: 'old' }), now = Object.assign({}, joy, { id: 'now', name: 'New hand' }); delete old.joy;
    await p.evaluate(r => { localStorage['ksbd-play-roster-v1'] = r; }, JSON.stringify({ old, now }));
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay);
    A.deepEqual(await p.evaluate(() => ['Old hand', 'New hand'].map(n => Object.values(KSBDPlay.heroes).find(h => h.name === n).F)), [joy.F, joy.F], 'Joy is paid once');
    console.log('ok: ' + name);
  }
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
