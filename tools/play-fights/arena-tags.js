// Changing a weapon's tags in the arena: the builder's Gear step shows what the hero has in hand there, sells tags for
// guilders, and the change goes into the fights, lasts for the run, and never reaches the character's own sheet.
// Alone on a phone, then with a friend who pays for the hero they play.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-tags.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = async o => { const c = await b.newContext(o); c.setDefaultTimeout(10000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); }); return c; };
  const phone = () => ctx({ ...devices['iPhone 13'], defaultBrowserType: undefined }), press = (s, q) => q.locator(s).first().click(), idle = q => q.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  const shot = async (n, q) => { if (SHOTS) { await q.waitForTimeout(400); await q.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const begin = async (q, who, mode, arms) => {
    await q.evaluate(({ who, mode, arms }) => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = mode; u.party = who; u.arenaArms = arms; }, { who, mode, arms });
    await press('[data-arena=open]', q); await press('[data-game=tab][data-k=fight]', q); await press('[data-arena=start]', q); await idle(q); await q.locator('.kpar-gates').waitFor();
  };
  const F = q => q.frameLocator('iframe.kp-arframe'), chip = (q, t, id) => F(q).locator('[data-act=runtag][data-v="' + (id || 'plain') + '|' + t + '"]'), pay = q => F(q).locator('[data-act=runpay]'), back = async q => { await F(q).locator('.ka-top a').first().click(); await q.locator('iframe.kp-arshow').waitFor({ state: 'detached' }); };
  const gearStep = async (q, what) => { await press('[data-arena=' + (what || 'spend') + ']', q); await q.locator('iframe.kp-arshow').waitFor(); await F(q).locator('[data-act=tab][data-v=gear]').first().click(); await F(q).getByText('In hand in the arena').waitFor(); };
  const hero = (q, k) => q.evaluate(k => { const h = KSBDPlay.heroes[k]; return { gear: h.gear.split(')')[0] + ')', edge: h.edge, hit: h.hit, pierce: h.pierce || 0, atags: h.atags.join(), off: h.off.k, reach: h.reach, feint: h.feintCost }; }, k);
  const purse = (q, k, n) => q.evaluate(([k, n]) => { const a = KSBDPlay.ui.setup.camp.arena; if (n !== undefined) a.purse[k] = n; return a.purse[k] || 0; }, [k, n]), buy = (q, k, n) => q.evaluate(([k, n]) => KSBDPlay.campaigns.arena.buy(k, 'w:' + n), [k, n]), op = (q, m) => q.evaluate(m => KSBDPlay.bag.op(m), m);

  async function alone() {
    const c = await phone(), p = await c.newPage(); await p.goto(U + '/app/'); await begin(p, { cutter: 'me' }, 'solo', { cutter: 'blade' });
    const K = await p.evaluate(() => Object.keys(KSBDPlay.ui.setup.camp.arena.heroes)[0]), h0 = await hero(p, K), sheet = () => p.evaluate(k => JSON.stringify(KSBDPlay.ui.setup.camp.arena.heroes[k].build.weapon), K), own = await sheet();
    A.equal(h0.gear, 'Plain blade (Light)'); A.match(own, /heirloom/);
    // only what's in hand shows, and armour
    await gearStep(p); const t = await F(p).locator('.kc-panel').first().innerText(); A.match(t, /Plain blade/); A.match(t, /0 guilders/i); A.match(t, /Armour/i); A.equal(await F(p).locator('[data-k=wname],[data-k=hname],[data-act=sample],[data-act=hand],[data-act=wkind]').count(), 0, 'their own gear is out of the way');
    // no guilders, no tag
    await chip(p, 'Piercing').click(); A(await pay(p).isDisabled()); A.match(await F(p).locator('.kc-panel').first().innerText(), /10 guilders short/); A.match(await p.evaluate(k => KSBDPlay.campaigns.arena.retag(k, 'plain', ['Piercing']), K), /10 guilders short/); await shot('short', p);
    await F(p).locator('[data-act=runback]').click(); A.equal(await pay(p).count(), 0); await back(p); A.deepEqual(await hero(p, K), h0);
    // two tags for 20
    await purse(p, K, 45); await gearStep(p); await chip(p, 'Piercing').click(); await chip(p, 'Two-handed').click(); A.equal(await chip(p, 'Balanced').getAttribute('aria-disabled'), 'true', 'two at most');
    A.match(await pay(p).innerText(), /Pay 20/); await shot('draft', p); A.deepEqual(await hero(p, K), h0, 'nothing until paid'); await pay(p).click(); await p.waitForTimeout(200);
    let h = await hero(p, K); A.deepEqual([h.gear, h.edge, h.pierce, h.off, h.atags], ['Plain blade (Light; Piercing, Two-handed)', h0.edge + 1, 1, 'full', 'Bladed']); A.equal(await purse(p, K), 25); A.match(await F(p).locator('.kc-panel').first().innerText(), /25 guilders/); A.equal(await pay(p).count(), 0); await shot('paid', p);
    A(await F(p).locator('body').evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'fits a phone');
    const side = () => F(p).locator('.kc-aside').first().evaluate(e => e.textContent.replace(/\s+/g, ' ')); A.match(await side(), new RegExp('\\+' + (h0.edge + 1) + ' ?Damage'), 'the numbers beside it are the ones in the run'); A.doesNotMatch(await side(), /relic/, 'nothing to do on a step that is not there');
    // off for nothing, and changes that aren't allowed
    await chip(p, 'Two-handed').click(); A.match(await pay(p).innerText(), /free/); await pay(p).click(); await p.waitForTimeout(200); h = await hero(p, K); A.deepEqual([h.gear, h.edge, h.off], ['Plain blade (Light; Piercing)', h0.edge, 'empty']); A.equal(await purse(p, K), 25);
    const no = (id, l) => p.evaluate(([k, id, l]) => KSBDPlay.campaigns.arena.retag(k, id, l), [K, id, l]);
    for (const [l, why] of [[['Gun'], /made as one/], [['Scattershot'], /ranged/], [['Defensive'], /nothing in the app/], [['Nonsense'], /two tags|no such/], [['Piercing', 'Hooked', 'Balanced'], /two tags/], ['Piercing', /two tags/], [null, /two tags/]]) A.match(await no('plain', l), why);
    A.match(await no('i123', ['Hooked']), /in hand/); A.equal(await purse(p, K), 25); await back(p);
    // lasts: a reload, XP spent, a Tier climbed
    await p.reload(); await press('[data-arena=open]', p); await idle(p); A.equal((await hero(p, K)).gear, 'Plain blade (Light; Piercing)');
    await p.evaluate(async k => { const x = KSBDPlay.campaigns.arena; KSBDPlay.bag.give([k], 9, 'x'); await x.spendFor([k]); x.run().arena.heroes[k].up = true; await x.climb(); }, K); A.equal((await hero(p, K)).gear, 'Plain blade (Light; Piercing)');
    // a bought one has its own tags, and the plain one keeps its own for later
    await purse(p, K, 200); await buy(p, K, 'Hatchet'); await buy(p, K, 'Hook sword'); const ids = await p.evaluate(k => KSBDPlay.bag.packOf(k).items.map(x => x.id), K); await op(p, { op: 'on', k: K, id: ids[0] }); await op(p, { op: 'hand', k: K, id: ids[1] }); A.equal(await purse(p, K), 145);
    await gearStep(p); A.match(await F(p).locator('.kc-panel').first().innerText(), /Main weapon[\s\S]*Hatchet[\s\S]*Other hand[\s\S]*Hook sword/i); A.equal(await chip(p, 'Two-handed', ids[1]).count(), 0, 'not in the other hand'); A.equal(await chip(p, 'Gun', ids[0]).count(), 0);
    await chip(p, 'Chopping', ids[0]).click(); await chip(p, 'Balanced', ids[0]).click(); await pay(p).click(); await chip(p, 'Hooked', ids[1]).click(); await chip(p, 'Piercing', ids[1]).click(); await shot('two-weapons', p); await pay(p).click(); await p.waitForTimeout(200);
    h = await hero(p, K); A.deepEqual([h.gear, h.off, h.pierce, h.feint], ['Hatchet (Medium; Thrown, Balanced)', 'weapon', 1, 1]); A.equal(await purse(p, K), 125); await back(p);
    // into the fight
    await press('[data-cmd=start]', p); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    const u = await p.evaluate(() => { const u = KSBDPlay.state().units.find(u => u.side === 'pc'); return [u.pierce, u.feintCost, u.atags.join(), u.off.tags.join()]; }); A.deepEqual(u, [1, 1, 'Bladed,Thrown', 'Paired,Piercing']); A.match(await no(ids[0], ['Hooked']), /now/, 'not during a fight');
    await p.evaluate(() => { const g = KSBDPlay.state(); g.units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }); await p.locator('[data-cmd=setup]').last().click(); await idle(p);
    await op(p, { op: 'off', k: K, id: ids[0] }); A.equal((await hero(p, K)).gear, 'Plain blade (Light; Piercing)'); A.equal(await sheet(), own, 'their own sheet is as it was');
    // the next run starts plain
    await press('[data-arena=quit]', p); await press('[data-arena=quit]', p); await press('[data-arena=new]', p); if (await p.locator('[data-arena=new]').count()) await press('[data-arena=new]', p);
    await press('[data-game=tab][data-k=fight]', p); await press('[data-arena=start]', p); await idle(p); await p.locator('.kpar-gates').waitFor(); A.equal((await hero(p, K)).gear, 'Plain blade (Light)'); await c.close();
  }
  async function friend() {
    const c = await phone(), H = await c.newPage(); await H.goto(U + '/app/'); await begin(H, { cutter: 'me', monk: 'ai' }, 'party', { cutter: 'blade', monk: 'bow' });
    await press('[data-game=tab][data-k=friends]', H); await press('[data-net=open]', H); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
    const G = await c.newPage(); await G.goto(url); await G.locator('.kp-netname').fill('Kay'); await press('[data-net=join]', G); await press('[data-net=sit]', G); await H.waitForTimeout(500); await press('[data-game=tab][data-k=fight]', H);
    const [seat, mine] = await H.evaluate(() => { const l = Object.keys(KSBDPlay.ui.setup.camp.arena.heroes), s = l.find(k => KSBDPlay.net.seat(k) !== KSBDPlay.net.HOST); return [s, l.find(k => k !== s)]; });
    await H.evaluate(l => { l.forEach(k => { KSBDPlay.ui.setup.camp.arena.purse[k] = 30; }); KSBDPlay.net.changed(); }, [seat, mine]); await G.waitForTimeout(500);
    const was = await hero(H, seat); await gearStep(G, 'mine'); await chip(G, 'Piercing').click(); await pay(G).click(); await F(G).getByText('20 guilders', { exact: true }).waitFor(); await shot('friend', G);
    const on = [await hero(H, seat), await hero(G, seat)]; A.deepEqual(on[0], on[1]); A.match(on[0].gear, /; Piercing\)$/); A.equal(on[0].pierce, 1); A.notEqual(on[0].gear, was.gear); A.deepEqual([await purse(H, seat), await purse(H, mine)], [20, 30]);
    await G.evaluate(k => KSBDPlay.net.arena({ op: 'tags', key: k, id: 'plain', tags: ['Piercing'] }), mine); await G.evaluate(k => KSBDPlay.net.arena({ op: 'tags', key: k, id: 'plain', tags: { length: 1 } }), seat); await H.waitForTimeout(500); A.equal(await purse(H, mine), 30, 'not for somebody else'); A.equal((await hero(H, seat)).gear, on[0].gear);
    await back(G); await H.waitForTimeout(600); A.deepEqual(await hero(H, seat), on[0], 'still there once the builder is shut'); A.deepEqual(await hero(G, seat), on[0]); await c.close();
  }
  const r = await Promise.allSettled([alone(), friend()]); await b.close(); srv.close();
  r.forEach((x, i) => console.log(['alone', 'with a friend'][i], x.status === 'fulfilled' ? 'ok' : x.reason.stack)); if (errs.length) console.log(errs); process.exit(errs.length || r.some(x => x.status !== 'fulfilled') ? 1 : 0);
})();
