// Solomon David's moves (legends.md) and the offer he makes in the Ring of Power: what hurts him, So Say I, his focus,
// three actions, Time Stands Still, Total Life Obliteration, then accepting, refusing and falling, and two players who disagree.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/solomon-moves.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch(), U = 'http://localhost:' + srv.address().port + '/app/', errs = [];
  const open = async o => { const c = await b.newContext(o); await c.addInitScript(() => { window.KSBD_RELAY = ''; if (!/3d/.test(location.hash)) try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); const p = await c.newPage(); p.setDefaultTimeout(15000); await p.goto(U); return p; };
  const shot = async (n, p) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } }, text = p => p.locator('#ksbd-play').innerText();

  // ---- his moves, in a fight on its own
  let p = await open({ viewport: { width: 1400, height: 900 } });
  const r = await p.evaluate(async () => {
    const K = KSBDPlay, T = K._t, out = {}, nap = n => new Promise(g => setTimeout(g, n));
    const fight = async (foe, party) => { K.setup({ party, enc: 'fb', fb: { foes: [[foe, 1]], map: '', lvl: 'deadly' }, mode: Object.keys(party).length > 1 ? 'party' : 'solo', ask: false, speed: 0, tier: 0 }); for (let i = 0; i < 200 && !K.state().waiting; i++) await nap(10); const g = K.state(); return { g, s: g.units.find(u => u.side === 'foe'), me: g.units.find(u => u.side === 'pc') }; };
    const said = g => g.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');
    let { g, s, me } = await fight('solomon-david', { cutter3: 'me' });
    out.block = [s.Def, s.guard, s.armor, s.edge, s.maxHP, s.role, !!s.holdsBack, s.T];
    // Diamond
    s.hitNow = false; T.damage(s, 50, null); out.dry = s.HP === s.maxHP; s.hitNow = true; T.damage(s, 5, me); out.wet = s.maxHP - s.HP; s.hitNow = false; s.HP = s.maxHP;
    // So Say I: the first hit in each turn
    const hit = { total: 30, def: 12, hit: true, crit: false, why: [] };
    g.turnNo = 50; out.say = (await T.gIntHit(me, s, 'strike', {}, hit, 9)).miss === true; out.again = !!((await T.gIntHit(me, s, 'strike', {}, hit, 9)) || {}).miss;
    g.turnNo = 51; s.offFocus = 1; out.broken = !!((await T.gIntHit(me, s, 'strike', {}, hit, 9)) || {}).miss; s.offFocus = 0; out.next = (await T.gIntHit(me, s, 'strike', {}, hit, 9)).miss === true;
    out.said = /It missed. So say I/.test(said(g));
    return out;
  });
  A.deepEqual(r.block, [12, 11, 5, 21, 54, 'skirmisher', false, 6]); A(r.dry && r.wet > 0, 'only a hit hurts him'); A(r.say && !r.again && !r.broken && r.next && r.said, JSON.stringify(r));
  // a whole fight by the computer: three actions, his moves, and mobs wiped out at half HP
  const l = await p.evaluate(async () => {
    const K = KSBDPlay, nap = n => new Promise(g => setTimeout(g, n)); let all = '', i = 0;
    for (; i < 12; i++) { K.setup({ party: { cutter3: 'ai', monk3: 'ai', angel3: 'ai', boss3: 'ai' }, enc: 'fb', fb: { foes: [['solomon-david', 1]], map: '', lvl: 'deadly' }, mode: 'party', ask: false, speed: 0, tier: 0 }); const g = K.state(), s = g.units.find(u => u.side === 'foe'); if (i % 2) { s.HP = Math.floor(s.maxHP / 2) + 1; g.units.forEach(u => { if (u.side === 'pc') u.HP = u.maxHP = u.maxHP * 4; }); } for (let j = 0; j < 800 && !g.over; j++) await nap(10); all += g.log.map(x => x.html.replace(/<[^>]+>/g, '')).join('\n') + '\n'; }
    return all;
  });
  ['Time Stands Still', 'Ten Thousand Blows', 'Stolen Moment', 'So say I', 'Total Life Obliteration', "concentration breaks"].forEach(n => A(l.includes(n), n + ' never came up'));
  A.match(l, /Solomon David Strikes[\s\S]{0,900}Solomon David Presses[\s\S]{0,400}Solomon David (guards up|gathers)/, 'three actions in a turn'); A(!/Error:/.test(l), 'an error in the log');

  // ---- the Ring, as the arena sets it up: answer, and what the run says after
  const ring = async (p, who, mode) => {
    await p.evaluate(async ({ who, mode }) => {
      const K = KSBDPlay, C = K.campaigns, A = C.arena; Object.assign(K.ui.setup, { party: who, mode, speed: 0, ask: false }); K.ui.screen = 'setup'; await A.start();
      const a = A.run().arena; a.n = 25; a.wave = 25; a.gates = [{ foes: [['ring-solomon', 1]], hard: false, prize: '', relics: [] }]; a.gate = 0; C.run().scenes[0].fb.foes = [['ring-solomon', 1]]; K.render();
    }, { who, mode });
    await shot('ring-' + mode, p); await p.locator('[data-cmd=start]').first().click(); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  };
  const blood = p => p.evaluate(() => { const K = KSBDPlay, g = K.state(), s = g.units.find(u => u.side === 'foe'), me = g.units.find(u => u.side === 'pc'); s.hitNow = true; K._t.damage(s, 4, me); K._t.settleScars().then(() => { K._t.checkOver(); K.render(); }); });
  const arena = p => p.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena; return [a.won, a.blood, a.over]; }), pick = (p, t) => p.locator('.kp-mblood .kp-mopt', { hasText: t }).click();
  await ring(p, { cutter: 'me' }, 'solo'); await blood(p); await p.locator('.kp-mblood').waitFor(); await shot('offer', p);
  await pick(p, 'Accept'); await p.waitForFunction(() => KSBDPlay.state().over === 'win'); A.match(await text(p), /One drop of Solomon David's blood/); await shot('accepted', p);
  await p.locator('[data-cmd=setup]').last().click(); A.deepEqual(await arena(p), [true, 'spared', true]); A.match(await text(p), /Released from the arena[\s\S]*minor sentence[\s\S]*Mathra will /); A.match(await text(p), /25 battles won, drew Solomon David's blood and walked free/); await shot('sentence', p);
  // refuse, then fall
  p = await open({ viewport: { width: 1400, height: 900 } }); await ring(p, { cutter: 'me' }, 'solo'); await blood(p); await pick(p, 'Refuse'); await p.waitForFunction(() => KSBDPlay.state().blood === 'refused'); await shot('refused', p);
  // it's still refused after the page is opened again
  await p.evaluate(() => { const g = KSBDPlay.state(), me = g.units.find(u => u.side === 'pc'); me.HP = me.maxHP = 900; me.guard = 0; g.waiting.resolve('end'); }); await p.waitForFunction(() => KSBDPlay.state().round > 1 && KSBDPlay.state().waiting); await p.waitForTimeout(500); await p.reload(); await p.waitForFunction(() => window.KSBDPlay); await p.evaluate(() => { KSBDPlay.ui.screen = 'play'; KSBDPlay.resume(); });
  await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().units.length); A.deepEqual(await p.evaluate(() => { const g = KSBDPlay.state(), s = g.units.find(u => u.side === 'foe'); return [g.blood, !!s.holdsBack, s.edge]; }), ['refused', false, 21]);
  await p.evaluate(() => { const g = KSBDPlay.state(); g.units.forEach(u => { if (u.side === 'pc') { u.HP = 0; u.down = true; u.wounds = 4; } }); KSBDPlay._t.checkOver(); KSBDPlay.render(); }); A.match(await text(p), /refused his mercy, and he crushed you/);
  await p.evaluate(() => { KSBDPlay.ui.setup.wounds = { [Object.keys(KSBDPlay.ui.setup.camp.arena.heroes)[0]]: 4 }; }); await p.locator('[data-cmd=setup]').last().click(); A.deepEqual(await arena(p), [false, 'refused', true]); A.match(await text(p), /refused his mercy/); await shot('crushed', p);
  // on a phone
  p = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }); await ring(p, { cutter: 'me', monk: 'ai' }, 'party'); await blood(p); await p.locator('.kp-mblood').waitFor(); await shot('offer-phone', p);
  A.equal(await p.locator('.kp-mblood').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight + 1 && e.scrollWidth <= e.clientWidth + 1), true, 'the offer fits a phone'); await pick(p, 'Accept'); await p.waitForFunction(() => KSBDPlay.state().over === 'win'); await p.locator('[data-cmd=setup]').last().click(); await shot('sentence-phone', p);

  // two players: each is asked in turn, and one each is settled by a coin
  const H = await open({ viewport: { width: 1200, height: 800 } });
  await H.evaluate(async () => { const K = KSBDPlay, A = K.campaigns.arena; Object.assign(K.ui.setup, { party: { cutter: 'me', monk: 'me' }, mode: 'party', speed: 0, ask: false }); K.ui.screen = 'setup'; await A.start(); });
  await H.locator('[data-game=tab][data-k=friends]').first().click(); await H.locator('[data-net=open]').first().click(); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
  const G = await H.context().newPage(); G.setDefaultTimeout(15000); await G.goto(url); await G.locator('.kp-netname').fill('Kay'); await G.locator('[data-net=join]').first().click(); await G.waitForTimeout(800); await G.locator('[data-net=sit]').first().click(); await H.waitForTimeout(600);
  await H.evaluate(() => { const K = KSBDPlay, C = K.campaigns, a = C.arena.run().arena; a.n = 25; a.wave = 25; a.votes = {}; a.vote = null; a.gates = [{ foes: [['ring-solomon', 1]], hard: false, prize: '', relics: [] }]; a.gate = 0; C.run().scenes[0].fb.foes = [['ring-solomon', 1]]; K.ui.setup.tab = 'fight'; K.render(); });
  await H.locator('[data-game=tab][data-k=fight]').first().click(); await H.locator('[data-cmd=start]').first().click(); await H.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting); await G.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over);
  await blood(H); const pages = [H, G], order = []; let words = ['Accept', 'Refuse'];
  for (const w of words) { let who; for (let i = 0; i < 100 && !who; i++) { for (const q of pages) if (!order.includes(q) && await q.locator('.kp-mblood .kp-mopt:not([disabled])', { hasText: w }).count()) who = q; if (!who) await H.waitForTimeout(100); } A(who, 'somebody is asked'); order.push(who); await pick(who, w); await H.waitForTimeout(400); }
  await H.waitForFunction(() => KSBDPlay.state().blood); A.equal(new Set(order).size, 2, 'both were asked');
  A.match(await H.evaluate(() => KSBDPlay.state().log.map(l => l.html).join('\n')), /1 to accept, 1 to refuse\. It's a tie, and a coin is flipped/);

  A.deepEqual(errs, []); console.log('all Solomon David checks passed'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
