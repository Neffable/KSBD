// Devil liquor and medicine (play-items.js): cups in a fight, marks and growths, what's taken from
// the bag between fights, downtime, a lost campaign fight's Wounds, and the creator's list.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/liquor.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.stack));
  const shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'liquor-' + n + '.png') }); } };
  const waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const op = m => p.evaluate(m => KSBDPlay.bag.op(m), m), pack = k => p.evaluate(k => KSBDPlay.bag.packOf(k), k);
  const give = (k, ...l) => p.evaluate(([k, l]) => { KSBDPlay.ui.setup.packs[k] = { items: l.map((of, i) => ({ id: 'i' + i, k: 'use', of, n: '' })) }; }, [k, l]);
  const setup = (o = {}) => p.evaluate(o => { KSBDPlay.ui.screen = 'setup'; Object.assign(KSBDPlay.ui.setup, { party: { cutter: 'me' } }, o); KSBDPlay._t.render(); }, o);
  const start = async (foes = [['rog', 1]]) => {
    await p.evaluate(foes => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'fb', fb: { foes, map: 'alley', lvl: 'standard' }, ask: false, speed: 0 }), foes); await waits();
    await p.evaluate(() => { const g = KSBDPlay.state(), w = g.waiting; g.units.forEach(u => { if (u.side === 'foe') { u.HP = u.maxHP = 900; u.Def = 0; u.F = 0; } }); if (w.kind === 'choose') w.resolve(w.ready[0]); }); await waits();
  };
  const unit = () => p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), t = g.turn; return { HP: u.HP, max: u.maxHP, edge: u.edge, Def: u.Def, hit: u.hit, kissed: u.kissed || 0, gold: u.gold, curse: !!u.cupCurse, bag: u.bag.map(x => x.of), acts: t && t.acts, P: t && t.pressed, S: t && t.struck, log: g.log.slice(-6).map(l => l.html).join('\n') }; });
  const act = async (i, o = {}) => { await p.evaluate(async ([i, o]) => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'); f.pos = u.pos; KSBDPlay.ui.sel = f.id; if (/^use:/.test(i)) { g.turn.moved = false; g.turn.used = {}; } if (o.F) u.F = o.F; if (o.die) { const r = Math.random; Math.random = () => (o.die - .5) / 6; await KSBDPlay._t.exec(i, {}); Math.random = r; } else await KSBDPlay._t.exec(i, { wager: o.wager }); }, [i, o]); await waits(); return unit(); };
  const can = i => p.evaluate(i => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'); return KSBDPlay._t.action(i).avail(u, f); }, i);
  await p.goto(U + '/app/'); await p.waitForFunction(() => window.KSBDPlay); await p.evaluate(() => { KSBDPlay.ui.setup.packs = {}; });
  const R0 = await p.evaluate(() => KSBDPlay.bag.limit('cutter')); A(R0 >= 1 && R0 <= 5, 'Resolve ' + R0);

  // ---- outside-only things never go into the fight; red and pale change the numbers; Undo gives a cup back
  await give('cutter', 'Blue liquor', 'Green liquor', 'Tiger and Wolf Killing Medicine', 'Red liquor', 'Pale liquor', 'Gold liquor'); await start();
  let u0 = await unit(), u; A.deepEqual(u0.bag, ['Red liquor', 'Pale liquor', 'Gold liquor']); await shot('fight');
  u = await act('use:Red liquor'); A.deepEqual([u.edge - u0.edge, u0.Def - u.Def, u.kissed, u.acts], [2, 2, 1, u0.acts]);
  await p.evaluate(() => KSBDPlay._t.undo()); u = await unit(); A.deepEqual([u.edge, u.Def, u.kissed], [u0.edge, u0.Def, 0]);
  A.match(await can('use:Pale liquor'), /not hurt/); await p.evaluate(() => { KSBDPlay.state().units.find(x => x.key === 'cutter').HP = 1; });
  const quarter = Math.floor(u0.max / 4); u = await act('use:Pale liquor', { die: 6 }); A.deepEqual([u.HP, u.hit - u0.hit, u.kissed, u.acts], [1 + quarter, 1, 2, u0.acts]); // one for the cup, one for the arm
  u = await act('use:Red liquor'); A.equal(u.kissed, 4); // a second cup leaves one more

  // ---- gold: three actions, one more Press or Strike, twice; then the crash
  const gold = async seq => { await give('cutter', 'Gold liquor'); await start(); let x = await act('use:Gold liquor'); A.deepEqual([x.acts, x.kissed], [3, 2]); for (const s of seq) { A.equal(await can(s), '', seq + ' / ' + s); x = await act(s, { F: 9, wager: 6 }); } return x; };
  u = await gold(['Press', 'Press', 'Strike']); A.deepEqual([u.acts, u.P, u.S], [0, true, true]);
  u = await gold(['Press', 'Strike', 'Strike']); A.equal(u.acts, 0);
  u = await gold(['Press', 'Press']); A.match(await can('Press'), /already used your Press/); A.equal(await can('Strike').then(x => /already/.test(x)), false);
  const next = async () => { await p.evaluate(() => { const g = KSBDPlay.state(); g.units.forEach(x => { if (x.side === 'pc') { x.HP = x.maxHP; x.Def = 99; } }); g.waiting.resolve(); }); await waits(); await p.evaluate(() => { const w = KSBDPlay.state().waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); }); await waits(); return unit(); };
  u = await next(); A.deepEqual([u.acts, u.gold], [3, 'crash']); u = await next(); A.deepEqual([u.acts, u.gold], [1, 'done']); u = await next(); A.equal(u.acts, 2);

  // ---- marks reach the pack after the fight, and more than Resolve make a growth
  const end = how => p.evaluate(how => KSBDPlay._t.gmTool({ op: 'end', how }), how).then(() => p.waitForFunction(() => KSBDPlay.state().over));
  await end('win'); let k = await pack('cutter'); A.deepEqual([k.items.length, k.marks, k.growths], R0 >= 2 ? [0, 2, 0] : [0, 0, 1]);
  await setup(); await p.evaluate(n => { Object.assign(KSBDPlay.ui.setup.packs.cutter, { marks: n, growths: 2, items: [{ id: 'ib', k: 'use', of: 'Blue liquor', n: '' }] }); }, R0);
  await p.evaluate(() => { KSBDPlay.ui.bag = 'cutter'; KSBDPlay._t.render(); }); await shot('bag'); await p.locator('[data-bag=take]').tap(); await shot('taken');
  A.match(await p.locator('.kpb').innerText(), /drinks it[\s\S]*devil owns/); k = await pack('cutter'); A.deepEqual([k.items.length, k.marks, k.growths], [0, 0, 3]);
  await p.locator('[data-bag=growth][data-n="-1"]').tap(); await p.locator('[data-bag=mark][data-n="1"]').tap(); k = await pack('cutter'); A.deepEqual([k.marks, k.growths], R0 >= 1 ? [1, 2] : [0, 3]); await p.locator('[data-bag=close]').tap();

  // ---- between fights: pale clears one Wound an adventure, the pill clears them all, downtime clears the marks
  await give('cutter', 'Pale liquor', 'Pale liquor', 'Tiger and Wolf Killing Medicine'); await setup({ wounds: { cutter: 3 }, halo: { cutter: 4 }, scars: {} });
  const w = () => p.evaluate(() => [KSBDPlay.ui.setup.wounds.cutter || 0, KSBDPlay.ui.setup.halo.cutter || 0, KSBDPlay.ui.setup.scars.cutter || '']);
  A.match(await op({ op: 'take', k: 'cutter', id: 'i0' }), /Wound closes/); A.deepEqual(await w(), [2, 4, '']); A.match(await op({ op: 'take', k: 'cutter', id: 'i1' }), /once an adventure/); A.equal((await pack('cutter')).items.length, 2);
  A.match(await op({ op: 'take', k: 'cutter', id: 'i2' }), /five days/); A.deepEqual(await w(), [0, 0, 'a heart that nearly burst']);
  await p.evaluate(() => KSBDPlay._t.restUp(false)); A((await pack('cutter')).paled); await p.evaluate(() => KSBDPlay._t.restUp(true)); k = await pack('cutter'); A.deepEqual([k.marks, k.paled, k.pilled], [0, false, false]);

  // ---- a computer's hero drinks in front of an elite, and stops short of a growth
  for (const [marks, sips] of [[0, true], [R0, false]]) {
    await give('cutter', 'Red liquor'); await p.evaluate(n => { KSBDPlay.ui.setup.packs.cutter.marks = n; KSBDPlay.setup({ party: { cutter: 'ai', monk: 'me' }, enc: 'fb', fb: { foes: [['rog', 1]], map: 'alley', lvl: 'standard' }, ask: false, speed: 0 }); }, marks); await waits();
    const got = await p.evaluate(async () => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'); f.kind = 'elite'; f.pos = u.pos; const was = g.turn; g.turn = { u, acts: 2, used: {} }; await KSBDPlay.bag.ai(u, f); g.turn = was; return !!u.red; }); A.equal(got, sips);
  }

  // ---- a campaign: medicine taken before a lost fight is tried again still counts
  await p.evaluate(() => { localStorage['ksbd-play-campaigns-v1'] = JSON.stringify({ 'k:m': { id: 'k:m', name: 'M', at: 1, scenes: [{ id: 'f1', t: 'fight', src: 'set', enc: 'alley' }, { id: 'f2', t: 'fight', src: 'set', enc: 'alley' }] } }); }); await p.reload();
  await setup({ party: { cutter: 'me', monk: 'me' } }); await p.evaluate(() => { KSBDPlay._t.saveSetup(); KSBDPlay.campaigns.open('k:m'); }); await p.locator('[data-camp=open]').first().tap(); await p.locator('[data-camp=play]').first().tap(); await p.locator('[data-game=tab][data-k=fight]').first().tap();
  await p.evaluate(() => { KSBDPlay.ui.setup.wounds = { cutter: 2 }; KSBDPlay._t.saveSetup(); }); await p.locator('[data-cmd=start]').first().tap(); await waits(); await end('lose'); await p.locator('.kpa-sheet [data-cmd=setup]').first().tap();
  A.equal(await op({ op: 'award', what: 'item', to: 'cutter', item: 'use:Pale liquor' }), ''); const id = (await pack('cutter')).items[0].id; A.match(await op({ op: 'take', k: 'cutter', id }), /Wound closes/);
  await p.locator('[data-game=tab][data-k=fight]').first().tap(); await p.locator('[data-cmd=start]').first().tap(); await waits(); A.equal(await p.evaluate(() => KSBDPlay.state().units.find(x => x.key === 'cutter').wounds), 1); A.equal((await pack('cutter')).items.length, 0);

  // ---- the creator: what can be bought, and outside-only cups don't use up the three
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.stack)); await q.goto(U + '/rules/creator/'); await q.locator('[data-act=template]').first().waitFor({ state: 'attached' });
  await q.evaluate(() => { const o = JSON.parse(localStorage['ksbd-creator-v1']); Object.assign(o, { name: 'Vo Ten', consumables: ['Herbal brew', 'Fire dust', 'Red liquor', 'Smoke pellet', 'Blue liquor'], step: 'gear' }); localStorage['ksbd-creator-v1'] = JSON.stringify(o); }); await q.reload(); await q.locator('[data-act=template]').first().waitFor({ state: 'attached' });
  A.deepEqual(await q.evaluate(() => Object.values(JSON.parse(localStorage['ksbd-play-roster-v1']))[0].kit), ['Herbal brew', 'Fire dust', 'Red liquor', 'Blue liquor']);
  A.deepEqual(errs, []); console.log('ok: cups in a fight, gold, marks and growths, medicine, downtime, a retried fight, the creator'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
