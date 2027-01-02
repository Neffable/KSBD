// How special an item is (equipment.md#item-colours): every item's rank, a relic's stones and glow as its powers wake,
// a great relic turning red, and the colours in the bag, in a fight, in the arena's shop, prizes and trophies, and in the builder.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/item-colours.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch(), U = 'http://localhost:' + srv.address().port, errs = [], GREAT = 'A Universal War standard', BOWL = 'An iron begging bowl';
  await Promise.all([['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['wide', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]].map(async ([name, o]) => {
    const open = async () => { const c = await b.newContext(o); c.setDefaultTimeout(15000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack)); return p; };
    let p = await open();
    const shot = async n => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); } }, press = s => p.locator(s).first().click();
    const fits = s => p.evaluate(s => { const m = document.querySelector(s); return m.scrollWidth <= m.clientWidth; }, s);
    await p.goto(U + '/app/'); await p.locator('[data-game=new]').first().waitFor({ state: 'attached' });
    // ---- the ranks, and the arena's own list of rare items agrees with the rules'
    const ranks = await p.evaluate(() => { const B = KSBDPlay.bag, D = B.D, f = (k, l) => Object.fromEntries(l.map(x => [x.name, B.rankOf({ k, of: x.name })])); return { use: f('use', D.use), arm: D.weapons.map(w => [B.rankOf({ k: 'weapon', of: w.name }), w.tags.length]), bare: B.rankOf({ k: 'weapon', of: D.weapons[0].name, tags: [] }), armour: f('armour', D.armour), relic: D.relics.map(r => [B.rankOf({ k: 'relic', of: r.name }), r.rating]), wonder: f('wonder', D.wonders), shield: B.rankOf({ k: 'shield', of: 'Shield' }), thing: B.rankOf({ k: 'thing', of: '', n: 'A key' }) }; });
    for (const n of ['Breath pearl', 'Paper martyr', "Undertaker's refund", 'Gold liquor']) A.equal(ranks.use[n], 2, n);
    for (const n of ['Fire dust', 'Herbal brew', 'Paper talisman']) A.equal(ranks.use[n], 1, n);
    A(ranks.arm.every(([r, t]) => r === (t ? 1 : 0))); A.equal(ranks.bare, 0); A(Object.values(ranks.armour).every(r => r === 0)); A(Object.values(ranks.wonder).every(r => r === 2)); A(ranks.relic.every(([r, n]) => r === (n > 2 ? 4 : 3))); A.deepEqual([ranks.shield, ranks.thing], [1, -1]);
    // ---- the bag: a relic asleep, partly awake and fully awake; a great one turns red
    await p.evaluate(() => document.querySelector('[data-game=new]').click());
    await p.evaluate(([G, W]) => {
      const X = KSBDPlay, B = X.bag; Object.assign(X.ui.setup, { party: { cutter: 'me' }, enc: 'fb', fb: { foes: [['rog', 1]], map: 'alley', lvl: 'standard' }, speed: 0, ask: false });
      B.give(['cutter'], 300, 'x');
      for (const item of ['use:Fire dust', 'use:Breath pearl', 'relic:' + W, 'relic:' + G, 'relic:A halo-glass lantern', 'weapon:Greatsword', 'shield:Shield', 'armour:Light', 'wonder:Compass of the nearest door', 'thing']) B.op({ op: 'award', what: 'item', to: 'cutter', item, n2: item === 'thing' ? 'A rusted key' : '' });
    }, [GREAT, BOWL]);
    const look = of => p.evaluate(of => { const B = KSBDPlay.bag, it = B.packOf('cutter').items.find(i => i.of === of), q = B.rarity(it, 'cutter'); return { n: q.n, on: q.on, got: q.gems.filter(Boolean).length, all: q.gems.length, box: B.rarBox(q).trim(), glow: B.rarGlow(q) }; }, of);
    const op = (o, of, n) => p.evaluate(([o, of, n]) => { const B = KSBDPlay.bag, it = B.packOf('cutter').items.find(i => i.of === of); return B.op({ op: o, k: 'cutter', id: it.id, n }); }, [o, of, n]);
    const powers = of => p.evaluate(of => KSBDPlay.bag.D.relics.find(r => r.name === of).powers, of);
    A.equal((await look(GREAT)).box, 'kpr kpr-4 kpr-dull'); A.equal((await look(BOWL)).box, 'kpr kpr-3 kpr-dull');
    const T = t => p.evaluate(t => { KSBDPlay.base.cutter.T = KSBDPlay.heroes.cutter.T = t; }, t);
    await T(5); await op('on', GREAT); await op('on', BOWL);
    const gp = await powers(GREAT); let last = 0;
    for (const q of gp.filter(x => x.type !== 'Legend')) { await op('wake', GREAT, q.name); const l = await look(GREAT); A.equal(l.n, 4); A.equal(l.got, last + 1, q.name); A.match(l.box, /kpr-lit/); last = l.got; }
    await op('wake', GREAT, gp.find(x => x.type === 'Legend').name); let l = await look(GREAT); A.deepEqual([l.n, l.got, l.box], [5, l.all, 'kpr kpr-5 kpr-full']);
    await T(1); A.equal((await look(GREAT)).n, 4, 'not at a Tier where the legend power sleeps'); await T(5);
    await op('wake', BOWL, (await powers(BOWL)).find(x => x.tier === 1).name); l = await look(BOWL); A.equal(l.got, 1); A.match(l.glow, /--lit:0\.\d/);
    await p.evaluate(() => { KSBDPlay._t.render(); KSBDPlay.bag.click({ bag: 'open', k: 'cutter' }); });
    const box = () => p.locator('.kpb-bag .kp-mbox').innerText(); let t = await box();
    for (const w of [/Ultimate/, /Every power awake/, /1 of \d powers awake/, /No power awake/, /Epic/, /Rare/, /Uncommon/, /Common/]) A.match(t, w);
    A.equal(await p.locator('.kpb-item:has-text("A rusted key") .kpr-word').count(), 0); A(await fits('.kpb-bag .kp-mbox')); await shot('bag');
    await p.locator('.kpb-item.kpr-5').evaluate(e => e.scrollIntoView({ block: 'start' })); await shot('bag-relics');
    await p.locator('.kpb-item.kpr-3.kpr-dull').evaluate(e => e.scrollIntoView({ block: 'center' })); await shot('bag-asleep');
    const edge = await p.locator('.kpb-item.kpr-5').evaluate(e => getComputedStyle(e).borderTopColor); A.equal(edge, 'rgb(255, 91, 77)');
    await op('off', GREAT); A.equal((await look(GREAT)).box, 'kpr kpr-5 kpr-dull', 'put away, it keeps its colour but stops glowing'); await op('on', GREAT);
    await p.evaluate(() => KSBDPlay.bag.click({ bag: 'award' })); await press('[data-bag=what][data-n=item]'); await p.locator('[data-bagin=item]').selectOption('relic:' + GREAT); A.match(await p.locator('.kpb .kp-mbox').innerText(), /Legendary/); await p.keyboard.press('Escape');
    // ---- in a fight
    await press('[data-cmd=start]'); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }); await p.evaluate(() => KSBDPlay.bag.click({ bag: 'look', k: 'cutter' })); t = await box(); A.match(t, /Ultimate/); A.match(t, /Every power awake/); await shot('fight');
    // ---- the arena
    await p.context().close(); p = await open(); await p.goto(U + '/app/');
    await p.evaluate(() => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = 'solo'; u.party = { cutter: 'me' }; }); await p.evaluate(() => document.querySelector('[data-arena=open]').click()); await press('[data-game=tab][data-k=fight]'); await press('[data-arena=start]'); await p.locator('.kpar-gates').waitFor(); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy());
    const K = await p.evaluate(([G, W]) => { const a = KSBDPlay.ui.setup.camp.arena, k = Object.keys(a.heroes)[0]; a.gates[0].prize = 'pearl'; a.gates[1].prize = 'relic'; a.gates[1].relics = KSBDPlay.bag.offer([k], true); a.purse[k] = 400; KSBDPlay._t.render(); return k; }, [GREAT, BOWL]);
    A.match(await p.locator('.kpar-prize .kpr-2').first().innerText(), /Breath pearl\s+Rare/); A((await p.locator('.kpar-says .kpr').count()) >= 1); await shot('gates');
    await press('[data-arena=shop]'); A.equal(await p.locator('.kpar-shelf > li:not(.kpr-1)').count(), 0, 'the shop sells nothing rare'); await shot('shop'); A(await fits('.kpar-shop .kp-mbox'));
    await press('[data-arena=shoptab][data-id=arms]'); A.equal(await p.locator('.kpar-shelf > li.kpr').count(), await p.evaluate(() => KSBDPlay.bag.D.weapons.length + 1)); await press('[data-arena=shoptab][data-id=relics]'); A((await p.locator('.kpar-shelf > li.kpr-3').count()) > 0 && (await p.locator('.kpar-shelf > li.kpr-4').count()) > 0); await shot('shop-relics');
    await press('.kpar-shelf > li.kpr-3 [data-arena=buy]'); A.match(await p.locator('.kpar-shelf > li.kpr-lit').first().innerText(), /Epic[\s\S]*1 of \d powers awake/); await press('[data-arena=shoptab][data-id=sell]'); A.match(await p.locator('.kpar-shelf').innerText(), /Epic[\s\S]*1 of \d powers awake/); A(await fits('.kpar-shop .kp-mbox')); await shot('sell'); await press('[data-arena=shopshut]');
    await p.evaluate(k => { const a = KSBDPlay.ui.setup.camp.arena; a.trophy = KSBDPlay.bag.offer([k], true); a.took = []; KSBDPlay._t.render(); }, K); A.equal(await p.locator('.kpar-relic.kpr').count(), 2); await shot('trophies');
    // ---- the builder, and a relic that's on the hero's own sheet
    await p.context().close(); p = await open(); await p.goto(U + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    await p.evaluate(n => { const C = KSBDCreator, s = C.blank(), r = C.D.relics.samples.find(x => x.name === n); s.name = 'Testy'; s.tier = 4; s.xpEarned = 200; s.merits.Artifact = 3; s.weapon = { name: 'Old standard', size: 'Medium', ranged: false, tags: ['Piercing'], kinds: ['Bladed'], relic: true }; s.relic.sample = n; s.relic.powers = r.powers.filter(x => x.tier < 5).map(x => x.name); s.step = 'gear'; C.use(s); C.normalize(); C.render(); }, GREAT);
    const snap = await p.evaluate(() => { const s = KSBDCreator.snapshot(); return [s.relicRank, s.relicAll, s.relicPw.length]; }); A.deepEqual(snap, [5, 8, 7]);
    if (!(await p.locator('.kc-rar').count())) await p.locator('button:has-text("Gear")').first().evaluate(e => e.click());
    A.match(await p.locator('.kc-rar').innerText(), /Ultimate\s*7 of 8 powers awake/); await p.locator('.kc-rar').evaluate(e => e.scrollIntoView({ block: 'center' })); await shot('builder');
    await p.goto(U + '/app/'); await p.waitForFunction(() => window.KSBDPlay && Object.keys(KSBDPlay.base).some(k => KSBDPlay.base[k].name === 'Testy'));
    await p.evaluate(() => document.querySelector('[data-game=new]').click()); await p.evaluate(() => KSBDPlay.bag.click({ bag: 'open', k: Object.keys(KSBDPlay.base).find(k => KSBDPlay.base[k].name === 'Testy') }));
    A.match(await p.locator('.kpb-slot.kpr-5.kpr-lit').innerText(), /Ultimate[\s\S]*Old standard/); A.equal(await p.locator('.kpb-slot:has-text("No armour") .kpr-word').count(), 0); await shot('own-relic');
    await p.context().close();
  }));
  A.deepEqual(errs, []); console.log('ok: item colours'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
