// The arena's guilders and its shop: what a battle pays, more for a quick one, a boss and the harder gate; a purse and a
// chest as prizes; buying, being short, a full bag, a reload; selling; an item bought goes into the next fight; and a friend
// buys for the hero they play and nobody else.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-shop.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = async o => { const c = await b.newContext(o); c.setDefaultTimeout(10000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); }); return c; };
  const phone = () => ctx({ ...devices['iPhone 13'], defaultBrowserType: undefined }), wide = () => ctx({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const shot = async (n, q) => { if (SHOTS) { await q.waitForTimeout(400); await q.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const press = (s, q) => q.locator(s).first().click(), text = q => q.locator('#ksbd-play').innerText(), idle = q => q.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  const arena = q => q.evaluate(() => JSON.parse(JSON.stringify(KSBDPlay.ui.setup.camp.arena))), bag = (q, k) => q.evaluate(k => KSBDPlay.bag.packOf(k).items.map(x => x.of), k);
  const gear = (q, k) => q.evaluate(k => KSBDPlay.heroes[k].gear, k), begin = async (q, who, mode, arms) => {
    await q.evaluate(({ who, mode }) => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = mode; u.party = who; }, { who, mode });
    await press('[data-arena=open]', q); await press('[data-game=tab][data-k=fight]', q); A.match(await text(q), /Every battle pays guilders[\s\S]*One plain light weapon each/i); A.equal(await q.locator('.kpar-arms select').count(), Object.keys(who).length);
    if (arms) { await q.locator('.kpar-arms select').first().selectOption(arms); await q.locator('.kpar-arms').scrollIntoViewIfNeeded(); await shot('arms-' + mode, q); } await press('[data-arena=start]', q); await idle(q); await q.locator('.kpar-gates').waitFor();
  };
  // win the battle in this many rounds, through a gate with this prize
  const win = async (q, round, prize, hard) => {
    await q.evaluate(([p, h]) => { const a = KSBDPlay.ui.setup.camp.arena, g = a.gates[a.gate]; g.prize = p || ''; g.hard = !!h; }, [prize, hard]);
    await press('[data-cmd=start]', q); await q.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    await q.evaluate(r => { const g = KSBDPlay.state(); g.round = r; g.units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }, round);
    await q.waitForFunction(() => KSBDPlay.state().over); await shot('won-' + round, q); const said = await text(q); await q.locator('[data-cmd=setup]').last().click(); await idle(q); return said;
  };

  // ---- alone
  const c = await phone(), p = await c.newPage(); await p.goto(U + '/app/'); await begin(p, { cutter: 'me' }, 'solo', 'rings');
  const K = Object.keys((await arena(p)).heroes)[0], purse = async () => (await arena(p)).purse[K] || 0;
  // one plain light weapon, the one picked, and it lasts: through a reload, spending XP and climbing a Tier
  const plain = /^Plain throwing blades \(Light, ranged\)/; A.match(await gear(p, K), plain); A.equal(await p.evaluate(k => KSBDPlay.heroes[k].reach, K), 2); await p.reload(); await press('[data-arena=open]', p); await idle(p); A.match(await gear(p, K), plain);
  A.deepEqual(await p.evaluate(k => { const x = KSBDPlay.campaigns.arena, a = JSON.parse(JSON.stringify(x.run().arena)), f = v => { a.heroes[k].arms = v; return x.clean(a).heroes[k].arms; }; return [f('gun'), f('constructor'), f(3)]; }, K), ['gun', undefined, undefined]);
  await p.evaluate(async k => { const x = KSBDPlay.campaigns.arena; KSBDPlay.bag.give([k], 9, 'x'); await x.spendFor([k]); x.run().arena.heroes[k].up = true; await x.climb(); }, K); A.match(await gear(p, K), plain); A.equal(await p.evaluate(k => KSBDPlay.heroes[k].T, K), 2); A.equal(await p.evaluate(k => KSBDPlay.ui.setup.camp.arena.heroes[k].build.weapon.name, K), 'Broken heirloom jian');
  A.equal(await purse(), 0); await press('[data-arena=shop]', p); await p.locator('.kpar-shop').waitFor(); A.equal(await p.locator('.kpar-shelf [data-arena=buy]:not([disabled])').count(), 0, 'nothing without guilders');
  const shelf = await p.evaluate(() => KSBDPlay.campaigns.arena.shelf()); A(shelf.length >= 15); A(shelf.every(x => x.cost > 0 && x.says)); A(!shelf.some(x => /Breath pearl|Paper martyr/.test(x.name)), 'rare ones are not for sale'); A(shelf.some(x => x.id === 'knot') && !shelf.some(x => x.id === 'word'), 'nothing that needs an ally, alone');
  A.equal(await p.locator('.kpar-shelf > li').count(), shelf.length); await p.keyboard.press('Escape'); A.equal(await p.locator('.kpar-shop').count(), 0);
  A.match(await win(p, 3), /\+19 guilders each, 9 of them for winning in 3 rounds/); A.equal(await purse(), 19); A.match(await text(p), /\+19 guilders each/); await shot('phone-gates', p);
  await win(p, 6); A.equal(await purse(), 29, 'no bonus from the sixth round'); await win(p, 9, 'purse'); A.equal(await purse(), 59); A.match(await text(p), /Your prize: 20 guilders\./);
  await win(p, 6, 'chest', true); A.equal(await purse(), 119, 'the harder gate pays more, and the chest 45');
  // buying
  await press('[data-arena=shop]', p); await shot('phone-shop', p); A(await p.evaluate(() => { const m = document.querySelector('.kpar-shop .kp-mbox'); return m.scrollWidth <= m.clientWidth; }), 'fits a phone');
  const net = shelf.find(x => x.id === 'net'); await press('[data-arena=buy][data-id=net]', p); A.equal(await purse(), 119 - net.cost); A.deepEqual(await bag(p, K), ["Heaven-fisher's net"]); A.match(await p.locator('.kpar-shelf').innerText(), /1 in the bag/);
  A.equal(await p.evaluate(() => document.activeElement.dataset.id), 'net', 'still on the same button');
  await p.evaluate(k => { KSBDPlay.ui.setup.camp.arena.purse[k] = 21; }, K); await press('[data-arena=buy][data-id=hook]', p);
  A(await p.locator('[data-arena=buy][data-id=dust]').isDisabled()); A.match(await p.locator('[data-arena=buy][data-id=dust]').innerText(), /4 short/); A.match(await p.evaluate(k => KSBDPlay.campaigns.arena.buy(k, 'dust'), K), /4 short/); A.equal(await purse(), 11);
  await press('[data-arena=shopshut]', p); await p.reload(); await press('[data-arena=open]', p); await idle(p); A.equal(await purse(), 11, 'kept over a reload');
  // a boss, with its trophy, and the item in hand
  await press('[data-cmd=start]', p); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting); A(await p.evaluate(() => KSBDPlay.state().units.find(u => u.side === 'pc').bag.some(x => x.of === "Heaven-fisher's net")), 'it goes into the fight');
  await p.evaluate(() => { const g = KSBDPlay.state(); g.round = 6; g.units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }); await p.locator('[data-cmd=setup]').last().click(); await idle(p);
  A.equal(await purse(), 31, 'a boss pays 20');
  // weapons go into a hand at once, relics are dear and only ones that help
  await p.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena; a.trophy = []; a.took = []; }); await p.evaluate(k => { KSBDPlay.ui.setup.camp.arena.purse[k] = 260; }, K); await press('[data-arena=shop]', p); await press('[data-arena=shoptab][data-id=arms]', p);
  const hero = () => p.evaluate(k => { const h = KSBDPlay.heroes[k]; return { gear: h.gear, off: h.off.k, name: h.off.name, Def: h.Def }; }, K), h0 = await hero();
  A.equal(await p.locator('.kpar-shelf > li').count(), await p.evaluate(() => KSBDPlay.bag.D.weapons.length + 1)); await press('[data-arena=buy][data-id="w:Hatchet"]', p); A.equal(await purse(), 230); A.equal((await hero()).gear, h0.gear, 'only bought');
  await press('[data-arena=hold][data-v=on]', p); A.match((await hero()).gear, /^Hatchet \(Medium; Chopping, Thrown\)/); await shot('phone-arms', p);
  await press('[data-arena=buy][data-id="w:Shield"]', p); await press('li:has([data-id="w:Shield"]) [data-arena=hold][data-v=hand]', p); const h1 = await hero(); A.equal(h1.off, 'shield'); await press('li:has([data-id="w:Shield"]) [data-arena=hold][data-v=empty]', p); A.deepEqual([(await hero()).off, (await hero()).Def], ['empty', h1.Def - 1]);
  await press('li:has([data-id="w:Hatchet"]) [data-arena=hold][data-v=off]', p); A.equal((await hero()).gear, h0.gear); A.equal(await purse(), 200);
  await press('[data-arena=shoptab][data-id=relics]', p); const rs = await p.evaluate(k => KSBDPlay.campaigns.arena.wares(k, 'relics'), K); A(rs.length > 5 && rs.every(r => r.wake && r.text && (r.cost === 150 || r.cost === 225)), JSON.stringify(rs)); await shot('phone-relics', p);
  A(!rs.some(r => /contract pen|crown of grave-iron|veil of the Eye|Peregrine bell/.test(r.name)), 'none that never help here'); const cheap = rs.find(r => r.cost === 150);
  await press('[data-arena=buy][data-id="' + 'r:' + cheap.name + '"]', p); A.equal(await purse(), 50); const got = (await p.evaluate(k => KSBDPlay.campaigns.arena.wares(k, 'relics'), K)).find(r => r.name === cheap.name); A.deepEqual([got.has, got.on], [true, true], 'attuned at once'); A.match(await p.locator('.kpar-shelf > li').first().innerText(), /Attuned/);
  A.match(await p.evaluate(([k, n]) => KSBDPlay.campaigns.arena.buy(k, 'r:' + n), [K, cheap.name]), /already/); A.equal(await purse(), 50); await press('[data-arena=shoptab][data-id=use]', p); await press('[data-arena=shopshut]', p);
  // selling: half the price, a second tap for anything but a one-use item, and never the plain weapon
  const Q = f => p.evaluate(f, K), sells = () => Q(k => KSBDPlay.campaigns.arena.sellList(k));
  await Q(k => { KSBDPlay.bag.prize(k, "Smoke pellet"); KSBDPlay.bag.prize(k, "Smoke pellet"); KSBDPlay.bag.prize(k, "Paper martyr"); KSBDPlay.bag.prize(k, "Blade poison"); KSBDPlay.ui.setup.camp.arena.purse[k] = 0; });
  await press('[data-arena=shop]', p); await press('[data-arena=shoptab][data-id=sell]', p); const l0 = await sells(), by = n => l0.find(x => x.name === n), at = n => '[data-arena=sell][data-id="' + by(n).id + '"]';
  A.deepEqual(['Hatchet', 'Shield', 'Smoke pellet', 'Paper martyr', 'Blade poison', "Heaven-fisher's net", cheap.name].map(n => by(n).pays), [15, 15, 5, 15, 6, 10, 75]); A.equal(by('Smoke pellet').n, 2); A(!l0.some(x => /Plain/.test(x.name))); await shot('phone-sell', p); A(await p.evaluate(() => { const m = document.querySelector('.kpar-shop .kp-mbox'); return m.scrollWidth <= m.clientWidth; }), 'the Sell tab fits a phone');
  await press(at('Smoke pellet'), p); A.equal(await purse(), 5); A.equal((await sells()).find(x => x.name === 'Smoke pellet').n, 1); A.equal(await p.evaluate(() => document.activeElement.dataset.arena), 'sell', 'on to the next of them');
  // a weapon in hand asks first, and the plain one comes back
  await Q(k => { const it = KSBDPlay.bag.packOf(k).items.find(x => x.of === 'Hatchet'); KSBDPlay.bag.op({ op: 'on', k, id: it.id }); }); A.match((await hero()).gear, /^Hatchet/); const n0 = await purse();
  await press(at('Hatchet'), p); A.equal(await purse(), n0, 'not yet'); A.match(await p.locator(at('Hatchet')).innerText(), /Sure/); await shot('phone-sell-sure', p); await press('[data-arena=shoptab][data-id=sell]', p); A.match(await p.locator(at('Hatchet')).innerText(), /Sell/, 'something else takes the question back');
  await press(at('Hatchet'), p); await press(at('Hatchet'), p); A.equal(await purse(), n0 + 15); A.match((await hero()).gear, plain); A.match(await p.locator('.kpar-said').innerText(), /Sold: Hatchet, for 15/);
  // a relic gives back the XP in it, and can be bought again
  const xp = await p.evaluate(([k, n]) => { const B = KSBDPlay.bag, it = B.packOf(k).items.find(x => x.of === n), r = B.D.relics.find(x => x.name === n); B.give([k], 50, 'x'); const was = B.left(k); r.powers.forEach(q => B.op({ op: 'wake', k, id: it.id, n: q.name })); return { was, now: B.left(k), sunk: B.sunk(k) }; }, [K, cheap.name]); A(xp.now < xp.was && xp.sunk > 0, JSON.stringify(xp));
  A.equal(await p.evaluate(([k, id]) => KSBDPlay.campaigns.arena.sell(k, id), [K, by(cheap.name).id]), ''); A.deepEqual(await Q(k => [KSBDPlay.bag.left(k), KSBDPlay.bag.sunk(k)]), [xp.was, 0]); A.equal(await purse(), n0 + 90); A.match(await p.evaluate(([k, id]) => KSBDPlay.campaigns.arena.sell(k, id), [K, by(cheap.name).id]), /no longer/); A((await p.evaluate(k => KSBDPlay.campaigns.arena.wares(k, 'relics'), K)).some(r => r.name === cheap.name && !r.has));
  await p.evaluate(k => { const x = KSBDPlay.campaigns.arena; x.sellList(k).forEach(l => { for (let i = 0; i < l.n; i++) { const it = x.sellList(k).find(y => y.name === l.name); x.sell(k, it.id); } }); }, K); await press('[data-arena=shoptab][data-id=sell]', p); A.match(await p.locator('.kpar-shop').innerText(), /nothing to sell yet/); await press('[data-arena=shopshut]', p);
  // what a saved run says is checked
  A.deepEqual(await p.evaluate(k => { const x = KSBDPlay.campaigns.arena, a = JSON.parse(JSON.stringify(x.run().arena)); a.purse = { [k]: -5, nobody: 9 }; return x.clean(a).purse; }, K), {});
  // the prizes turn up
  const seen = await p.evaluate(() => { const x = KSBDPlay.campaigns.arena, a = x.run().arena, o = {}; a.trophy = []; a.took = []; for (let i = 0; i < 120; i++) { a.n = 6; a.wave = -1; x.ready(); a.gates.forEach(g => { o[g.prize] = (o[g.prize] || 0) + 1; }); } return o; }); A(seen.purse > 3 && seen.chest > 10, JSON.stringify(seen));
  // over: the shop is shut
  await p.evaluate(() => { const u = KSBDPlay.ui; u.screen = 'setup'; }); await press('[data-arena=quit]', p); await press('[data-arena=quit]', p); A.equal(await p.locator('[data-arena=shop]').count(), 0); A.match(await p.evaluate(k => KSBDPlay.campaigns.arena.buy(k, 'net'), K), /shut/);

  // ---- a party on a computer
  const c1 = await wide(), W = await c1.newPage(); await W.goto(U + '/app/'); await begin(W, { cutter: 'me', monk: 'me', angel: 'ai', white: 'ai' }, 'party'); await win(W, 3); await win(W, 2, 'purse');
  const ks = Object.keys((await arena(W)).heroes); A.equal(ks.length, 4); A.deepEqual(await W.evaluate(ks => ks.map(k => KSBDPlay.heroes[k].gear.split(' (Light')[0]), ks), ['Plain blade', 'Bare hands', 'Plain blade', await W.evaluate(k => ({ blade: 'Plain blade', staff: 'Plain staff', hands: 'Bare hands' })[KSBDPlay.ui.setup.camp.arena.heroes[k].arms], ks[3])]); A(await W.evaluate(() => KSBDPlay.campaigns.arena.shelf().some(x => x.id === 'word' && x.cost === 10)), 'a party can buy it'); const pw = (await arena(W)).purse; ks.forEach(k => A.equal(pw[k], 19 + 22 + 20)); await shot('wide-gates', W);
  await press('.kpar-do [data-arena=shop]', W); await press('[data-arena=shopfor][data-id="' + ks[1] + '"]', W); await press('[data-arena=buy][data-id=brew]', W); await shot('wide-shop', W);
  A.deepEqual(await bag(W, ks[1]), ['Herbal brew']); A.deepEqual(await bag(W, ks[0]), []); A.deepEqual([(await arena(W)).purse[ks[0]], (await arena(W)).purse[ks[1]]], [61, 49]); await W.evaluate(k => { KSBDPlay.ui.setup.camp.arena.purse[k] = 200; }, ks[1]); await press('[data-arena=shoptab][data-id=arms]', W); await shot('wide-arms', W); await press('[data-arena=shoptab][data-id=relics]', W); await shot('wide-relics', W); await W.evaluate(k => { KSBDPlay.bag.prize(k, 'Hatchet', 'weapon'); KSBDPlay.bag.prize(k, 'Shield', 'shield'); KSBDPlay.bag.prize(k, 'Fire dust'); const a = KSBDPlay.campaigns.arena; a.run().arena.purse[k] = 200; a.buy(k, a.wares(k, 'relics').find(x => !x.has && x.cost === 150).id); }, ks[1]); await press('[data-arena=shoptab][data-id=sell]', W); await shot('wide-sell', W); await press('[data-arena=shopshut]', W);

  // ---- a friend
  const c2 = await phone(), H = await c2.newPage(); await H.goto(U + '/app/'); await begin(H, { cutter: 'me', monk: 'ai' }, 'party'); await H.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena; Object.keys(a.heroes).forEach(k => { a.purse[k] = 50; }); });
  await press('[data-game=tab][data-k=friends]', H); await press('[data-net=open]', H); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
  const G = await c2.newPage(); await G.goto(url); await G.locator('.kp-netname').fill('Kay'); await press('[data-net=join]', G); await G.waitForTimeout(800); A.equal(await G.locator('[data-arena=shop]').count(), 0, 'nobody to buy for yet');
  await press('[data-net=sit]', G); await H.waitForTimeout(500); await press('[data-game=tab][data-k=fight]', H);
  const seat = await H.evaluate(() => Object.keys(KSBDPlay.ui.setup.camp.arena.heroes).find(k => KSBDPlay.net.seat(k) !== KSBDPlay.net.HOST)), mine = Object.keys((await arena(H)).heroes).find(k => k !== seat);
  // the friend looks through their hero in the builder, and it comes back armed the same
  const armed = await gear(H, seat); A.match(armed, /^(Plain|Bare) /); await press('[data-arena=mine]', G); await G.locator('iframe.kp-arshow').waitFor(); await G.frameLocator('iframe.kp-arframe').locator('.ka-top a').first().click(); await G.locator('iframe.kp-arshow').waitFor({ state: 'detached' }); await H.waitForTimeout(600); A.equal(await gear(H, seat), armed); A.equal(await gear(G, seat), armed);
  A.equal(await H.locator('.kpar-flag [data-arena=shop]').count(), 1, 'the host buys for their own'); await press('[data-arena=shop]', G); await shot('friend-shop', G); await press('[data-arena=buy][data-id=salts]', G); await H.waitForTimeout(600);
  A.deepEqual([(await arena(H)).purse[seat], (await arena(H)).purse[mine]], [35, 50]); A.deepEqual(await bag(H, seat), ['Devil-sneeze salts']); A.match(await G.locator('.kpar-shop').innerText(), /35 guilders[\s\S]*1 in the bag/);
  await G.evaluate(k => KSBDPlay.net.arena({ op: 'buy', key: k, item: 'net' }), mine); await H.waitForTimeout(500); A.equal((await arena(H)).purse[mine], 50, 'not for somebody else');
  await H.evaluate(k => { KSBDPlay.ui.setup.camp.arena.purse[k] = 230; KSBDPlay.campaigns.arena.buy(k, 'dust'); KSBDPlay.net.changed(); }, seat); await H.waitForTimeout(500);
  await press('[data-arena=shoptab][data-id=arms]', G); await press('[data-arena=buy][data-id="w:Halberd"]', G); await G.locator('[data-arena=hold][data-v=on]').waitFor(); await press('[data-arena=hold][data-v=on]', G); await H.waitForTimeout(500); A.match(await H.evaluate(k => KSBDPlay.heroes[k].gear, seat), /^Halberd/); await shot('friend-arms', G);
  await press('[data-arena=shoptab][data-id=relics]', G); const rid = await G.locator('[data-arena=buy]:not([disabled])').first().getAttribute('data-id'); await press('[data-arena=buy]:not([disabled])', G); await H.waitForTimeout(600); A((await bag(H, seat)).includes(rid.slice(2))); A.equal((await arena(H)).purse[seat], 30); A.match(await G.locator('.kpar-shelf > li').first().innerText(), /Attuned|In the bag/);
  A(!(await H.evaluate(k => KSBDPlay.campaigns.arena.wares(k, 'relics').map(r => r.id), mine)).includes(rid), 'one of each in a party');
  await press('[data-arena=shoptab][data-id=use]', G); await press('[data-arena=buy][data-id=dust]', G); await H.waitForTimeout(500); A.equal((await arena(H)).purse[seat], 15);
  // and sells for their own hero only
  await press('[data-arena=shoptab][data-id=sell]', G); await press('li:has-text("Fire dust") [data-arena=sell]', G); await H.waitForTimeout(500); A.equal((await arena(H)).purse[seat], 22); A.match(await G.locator('.kpar-shop').innerText(), /22 guilders/);
  const hid = await H.evaluate(k => { KSBDPlay.bag.prize(k, 'Fire dust'); return KSBDPlay.bag.packOf(k).items.find(x => x.of === 'Fire dust').id; }, mine); await G.evaluate(([k, item]) => KSBDPlay.net.arena({ op: 'sell', key: k, item }), [mine, hid]); await H.waitForTimeout(500); A((await bag(H, mine)).includes('Fire dust'), 'not for somebody else');
  // the host opens the gate while the friend is in the shop
  await press('[data-arena=count]', H);
  await press('[data-cmd=start]', H); await G.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over); A.equal(await G.locator('.kpar-shop').count(), 0);
  A.deepEqual(errs, []); console.log('all shop checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
