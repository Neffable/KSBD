// The arena: runs one on a phone by touch, from the title screen to the last hero's fall. Between
// battles it checks the short rest, XP spent by hand and by the computer, the long rest and climb
// after the boss, reloading, and that one-off play and the player's own sheets stay as they were.
// Then a solo run, the player's own hero, the rules page, and a friend in the room who spends
// their own XP.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const watch = c => { c.setDefaultTimeout(8000); c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); }); return c; };
  const phone = async () => { const c = watch(await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined })); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); return c; };
  const shot = async (n, q) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const tap = (s, q) => q.locator(s).first().tap(), text = q => q.locator('#ksbd-play').innerText();
  const S = q => q.evaluate(() => { const s = KSBDPlay.ui.setup; return JSON.parse(JSON.stringify({ party: s.party, mode: s.mode, wounds: s.wounds || {}, hp: s.hp || {}, xp: s.xp || {}, halo: s.halo || {}, camp: s.camp || null })); });
  const arena = async q => (await S(q)).camp.arena, idle = q => q.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  // no prize that would change the numbers below, and no trophy (gates.js has those)
  const calm = q => q.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena; a.gates.forEach(g => { g.prize = 'smoke'; }); });
  const plain = async q => { if (await q.locator('[data-arena=notrophy]').count()) await tap('[data-arena=notrophy]', q); if (await q.locator('[data-arena=count]').count()) await tap('[data-arena=count]', q); await calm(q); };
  const fight = async q => { await plain(q); await tap('[data-cmd=start]', q); await q.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting); };
  // end the battle on screen: hp sets what the heroes have left of their bars, wounds what they took
  const end = (q, how, o = {}) => q.evaluate(({ how, o }) => {
    const g = KSBDPlay.state();
    g.units.forEach(u => {
      if (u.side === 'pc' && how === 'win') { if (o.hp) u.HP = Math.max(1, Math.round(u.maxHP * o.hp)); if (o.wounds) u.wounds = (u.wounds || 0) + o.wounds; }
      if (u.side === (how === 'win' ? 'foe' : 'pc')) { u.down = true; u.HP = 0; if (how === 'win') { u.gone = true; u.bodies = 0; } else if (u.kind !== 'mob' && !u.summon) u.wounds = 4; }
    });
    KSBDPlay._t.checkOver();
  }, { how, o });
  const done = q => q.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().over);
  const go = async (q, how, o) => { await fight(q); await end(q, how, o); await done(q); };
  const next = async q => { await q.locator('[data-cmd=setup]').last().tap(); await idle(q); };
  const frame = q => q.frameLocator('iframe.kp-arframe');

  // ---- a party, on a phone, with one-off play already under way
  const ctx = await phone(), p = await ctx.newPage(); await p.goto(U + '/app/');
  await p.evaluate(() => { localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'ai' }, wounds: { monk: 2 }, xp: { cutter: [] }, speed: 0 })); });
  await p.reload(); const own = await S(p); await shot('title', p);
  await tap('[data-arena=open]', p); A.match(await text(p), /The arena/); await shot('party', p);
  await tap('[data-game=tab][data-k=fight]', p); A.match(await text(p), /Every fifth battle is a boss/); await shot('intro', p);
  await tap('[data-arena=start]', p); await idle(p); await p.locator('.kpar-track').waitFor();
  let s = await S(p), a = s.camp.arena, ks = Object.keys(a.heroes);
  A.equal(ks.length, 2); A(ks.every(k => /^c:ar-/.test(k))); A.deepEqual([s.wounds, s.hp, a.n, a.wave], [{}, {}, 0, 0]); await shot('start', p);
  const [K1, K2] = ks, floor = async () => (await S(p)).camp.scenes[0].fb.own.name, one = await floor(), shifts = new Set(), same = async () => {
    A.equal(await floor(), one, 'one floor a round');
    const c = await p.evaluate(() => { const C = KSBDPlay.campaigns, a = C.run().arena, n = C.arena.shiftOf(a); return { n, is: JSON.stringify(C.run().scenes[0].fb.own.map), want: JSON.stringify(C.arena.floor(a.floor, n)) }; });
    A.ok(c.is === c.want, 'the fight is on the floor as it has shifted'); A.ok(!shifts.has(c.n), 'no shift comes twice in a round'); shifts.add(c.n);
  };

  // ---- battle one: hurt, so the short rest matters
  await go(p, 'win', { hp: 0.3 }); await shot('won', p); A.equal(await p.locator('[data-cmd=again]').count(), 0, 'no second tries');
  s = await S(p); A.equal(s.camp.arena.n, 1); if (process.env.V) console.log(s.hp, s.wounds, await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'pc').map(u => [u.key, u.HP, u.maxHP, u.woundHP, u.ashes, u.wounds, u.down])));
  A.deepEqual([s.hp[K1], s.hp[K2]], [2, 2], 'HP to the next quarter');
  await next(p); A.match(await text(p), /Battle won[\s\S]*3 XP each[\s\S]*short rest/i); await shot('between', p);
  // XP spent by hand, in the builder over the screen
  const left = () => p.evaluate(k => KSBDPlay.bag.left(k), K1), was = await left(); A.equal(was, 3, 'XP for a battle');
  await tap('[data-arena=spend][data-id="' + K1 + '"]', p); await p.locator('iframe.kp-arshow').waitFor(); await shot('spend', p);
  A(await frame(p).locator('body').innerText());
  await p.evaluate(() => window.KSBDArenaLink.close()); await p.locator('iframe.kp-arshow').waitFor({ state: 'detached' });
  // the next battle starts from that HP
  await fight(p); A.deepEqual(await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'pc' && !u.summon).map(u => Math.round(u.HP / u.maxHP * 4))), [2, 2]);
  // left half way: the title screen has one-off play as it was, and the battle is still there
  await tap('[data-game=menu]', p); await tap('.kg-menu [data-cmd=setup]', p); await p.locator('.kg-title').waitFor(); A.deepEqual(await S(p), own);
  await p.reload(); A.match(await text(p), /Round 1, battle 2 of 5/); await tap('[data-arena=open]', p); await idle(p); await p.locator('[data-cmd=resume]').last().tap(); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  await end(p, 'win', { wounds: 1 }); await done(p); await p.reload(); A.deepEqual(await S(p), own); // closed before resting: the win still counts
  await tap('[data-arena=open]', p); await idle(p); s = await S(p); A.equal(s.camp.arena.n, 2); await same(); A.deepEqual([s.wounds[K1], s.wounds[K2]], [1, 1]);
  A((s.hp[K1] || 4) <= 3, 'never past the Wounds');
  // the rest of the round, with the computer spending
  await go(p, 'win'); await next(p); await same(); const had = await left();
  await tap('[data-arena=spend][data-id="' + K1 + '"]', p); await p.locator('iframe.kp-arshow').waitFor(); await frame(p).getByRole('button', { name: 'Spend it for me' }).tap(); await frame(p).locator('.ka-top a').tap();
  await p.locator('iframe.kp-arshow').waitFor({ state: 'detached' }); A(await left() < had, 'bought in the builder'); const now = await left();
  await tap('[data-game=menu]', p).catch(() => {}); await p.reload(); await tap('[data-arena=open]', p); await idle(p); A.equal(await left(), now, 'what was bought is kept');
  await go(p, 'win'); await next(p);
  const abil = q => q.evaluate(k => { const h = KSBDPlay.heroes[k]; return [h.T, (h.abil || []).length]; }, K1), before = await abil(p); A.equal(before[0], 1, 'Tier II waits for the boss'); A.match(await text(p), /Tier II in 1 XP/);
  await tap('[data-arena=auto]', p); await idle(p); await shot('spent', p); A(await left() < 8, 'nothing was bought'); const after = await abil(p);
  A(after[1] >= before[1]);
  A.match(await text(p), /Face the boss/); await shot('boss', p);
  await same();
  await p.evaluate(k => { KSBDPlay.ui.setup.scarred = { [k]: [{ id: 'debt' }, { id: 'leg' }] }; KSBDPlay.ui.setup.debt = { [k]: 1 }; }, K1);
  await go(p, 'win', { hp: 0.2 }); await next(p); await shot('round2', p); s = await S(p); A.deepEqual(await p.evaluate(k => [KSBDPlay.ui.setup.scarred, KSBDPlay.ui.setup.debt[k]], K1), [{}, 0], 'Scars clear after the boss'); A.notEqual(await floor(), one, 'a new floor after the boss');
  A.deepEqual([s.camp.arena.n, s.hp, s.wounds], [5, {}, {}], 'a long rest'); A.equal((await abil(p))[0], 2, 'Tier II'); A.match(await text(p), /5 XP each[\s\S]*long rest/i); A.match(await text(p), /Everyone climbs to Tier II\.[\s\S]*Tier III in \d+ XP/);
  // harder than round one
  A(await p.evaluate(() => { const x = KSBDPlay.campaigns.arena, q = { n: 4, T: 2 }; return [0, 1, 2, 3, 4].every(i => [1, 2, 3, 4, 5, 6, 7].every(r => x.budget(r * 5 + i, q) > x.budget(r * 5 - 5 + i, q))); }), 'each round is harder');
  // a lone hero meets single foes and mobs, never the same twice running, and a pair in the fourth battle
  const seen = await p.evaluate(() => {
    const x = KSBDPlay.campaigns.arena, F = KSBDPlay.fights, out = [];
    for (let i = 0; i < 40; i++) { let last = ''; out.push([0, 1, 2, 3].map(n => last = F.lineup(x.wave(n, [], { n: 1, T: 1 }, last).foes))); }
    return out;
  });
  A(seen.every(r => r[0] !== r[1] && r[1] !== r[2]), 'the same wave twice'); ['mob1', 'standard1'].forEach(k => A(seen.some(r => r[0] === k), 'no ' + k));
  A(seen.filter(r => /,/.test(r[3])).length > 25, 'pairs in the fourth battle');
  // one hero falls for good, then the other
  await p.evaluate(k => { KSBDPlay.ui.setup.wounds[k] = 4; }, K2); await p.evaluate(() => KSBDPlay.campaigns.arena.standing()).then(l => A.deepEqual(l, [K1]));
  await fight(p); A.deepEqual(await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'pc' && !u.summon).map(u => u.key)), [K1]);
  await end(p, 'lose'); await done(p); await shot('lost', p); await next(p); await shot('over', p);
  A.match(await text(p), /The run is over[\s\S]*5 battles[\s\S]*round 2/); A((await arena(p)).over);
  A.equal(await p.evaluate(() => Object.values(JSON.parse(localStorage['ksbd-play-arena-v1']))[0].n), 5);
  await tap('[data-arena=leave]', p); await p.locator('.kg-title').waitFor(); A.deepEqual(await S(p), own); A.match(await p.locator('[data-arena=open]').textContent(), /Best: 5 battles won/); // phones hide the small print under the menu's names
  A.equal(await p.evaluate(() => localStorage['ksbd-play-runs-v1']), '{}'); A.equal(await p.evaluate(() => Object.keys(KSBDPlay.heroes).filter(k => /^c:ar-/.test(k)).length), 0);

  // ---- solo
  await tap('[data-arena=open]', p); await tap('[data-playmode=solo]', p); const own1 = await S(p); await shot('solo-party', p); await tap('[data-game=tab][data-k=fight]', p); await tap('[data-arena=start]', p); await idle(p); await p.locator('.kpar-track').waitFor();
  s = await S(p); A.equal(s.mode, 'solo'); A.equal(Object.keys(s.camp.arena.heroes).length, 1); await fight(p); await shot('solo', p);
  A(await p.evaluate(() => KSBDPlay.state().solo), 'Lone Hero rules'); await end(p, 'win'); await done(p); await next(p); A.equal((await arena(p)).n, 1);
  await tap('[data-arena=quit]', p); A.match(await text(p), /for good/); await tap('[data-arena=quit]', p); A((await arena(p)).over);
  await tap('[data-arena=leave]', p); A.deepEqual(await S(p), own1);

  // ---- the player's own hero: a copy goes in, and their sheet stays as it was
  const c2 = watch(await b.newContext({ viewport: { width: 1280, height: 900 } })), q = await c2.newPage(); await q.goto(U + '/app/creator/');
  await q.waitForFunction(() => document.querySelector('#ksbd-creator button'));
  A.equal(await q.evaluate(() => localStorage['ksbd-play-roster-v1'] || ''), '');
  // the hero is made from a run's copy, so the test doesn't walk the whole builder
  await q.goto(U + '/rules/play/'); await q.evaluate(() => { const u = KSBDPlay.ui.setup; u.speed = 0; u.party = { cutter: 'me' }; });
  await q.locator('[data-arena=open]').click(); await shot('page-intro', q); await q.locator('[data-arena=start]').click(); await idle(q); await q.locator('.kpar-track').waitFor(); await shot('page', q);
  const mine = await q.evaluate(() => {
    const h = Object.values(KSBDPlay.ui.setup.camp.arena.heroes)[0], r = { zed: Object.assign({}, h.snap, { name: 'Zed "the" Own', build: Object.assign({}, h.build, { name: 'Zed "the" Own' }) }) };
    localStorage['ksbd-play-roster-v1'] = JSON.stringify(r); return localStorage['ksbd-play-roster-v1'];
  });
  await q.reload(); await q.locator('.kpar-track').waitFor(); // this page opens where it was
  await q.locator('[data-arena=quit]').click(); await q.locator('[data-arena=quit]').click(); await q.locator('[data-arena=new]').click();
  await q.evaluate(() => { KSBDPlay.ui.setup.party = {}; }); await q.locator('[data-party="c:zed"][data-v=me]').click(); await q.locator('[data-arena=start]').click(); await idle(q); await q.locator('.kpar-track').waitFor(); await calm(q);
  A.match(await text(q), /Zed "the" Own/); await q.locator('[data-cmd=start]').click(); await q.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting); await shot('page-fight', q);
  await end(q, 'win'); await done(q); await q.locator('[data-cmd=setup]').first().click(); await idle(q); await q.locator('[data-arena=spend]').click(); await q.locator('iframe.kp-arshow').waitFor(); await shot('page-spend', q);
  await q.evaluate(() => window.KSBDArenaLink.close());
  A.equal(await q.evaluate(() => localStorage['ksbd-play-roster-v1']), mine, 'their own sheet'); A.equal(await q.evaluate(() => localStorage['ksbd-play-xp-v1'] || '{}'), '{}');
  // an old save the arena can't level says what to do
  await q.locator('[data-arena=quit]').click(); await q.locator('[data-arena=quit]').click(); await q.locator('[data-arena=new]').click(); A.match(await text(q), /isn't saved to the original/); await q.locator('[data-arena=new]').click();
  await q.evaluate(() => { const r = JSON.parse(localStorage['ksbd-play-roster-v1']); delete r.zed.build; localStorage['ksbd-play-roster-v1'] = JSON.stringify(r); }); await q.reload(); await q.locator('[data-arena=open]').click();
  await q.evaluate(() => { KSBDPlay.ui.setup.party = {}; }); await q.locator('[data-party="c:zed"][data-v=me]').click(); A.match(await text(q), /Open them once/); A(await q.locator('[data-arena=start]').isDisabled());

  // ---- with a friend, in two tabs
  const c3 = await phone(), H = await c3.newPage(); await H.goto(U + '/app/'); await H.evaluate(() => { const u = KSBDPlay.ui.setup; u.speed = 0; u.party = { cutter: 'me', monk: 'ai' }; });
  await tap('[data-arena=open]', H); await tap('[data-game=tab][data-k=fight]', H); await tap('[data-arena=start]', H); await idle(H); await H.locator('.kpar-track').waitFor();
  await tap('[data-game=tab][data-k=friends]', H); await tap('[data-net=open]', H); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
  const G = await c3.newPage(); await G.goto(url); await G.locator('.kp-netname').fill('Kay'); await tap('[data-net=join]', G); await G.waitForTimeout(800); await shot('guest', G);
  A.match(await text(G), /Round 1, battle 1/); A.equal(await G.locator('[data-net=sit][data-own], [data-arena]').count(), 0);
  const seat = await G.locator('[data-net=sit]').last().getAttribute('data-key'); await tap('[data-net=sit][data-key="' + seat + '"]', G); await H.waitForTimeout(400);
  await tap('[data-game=tab][data-k=fight]', H); await plain(H); await tap('[data-cmd=start]', H); await G.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().units.some(u => /^c:ar-/.test(u.key))); await H.waitForFunction(() => KSBDPlay.state().waiting || KSBDPlay.state().round);
  const hums = q => q.evaluate(() => KSBDMusic.state().want); A.deepEqual([await hums(H), await hums(G)], ['juggernaut', 'juggernaut'], 'a friend hears the music in a battle'); await end(H, 'win'); await done(G); await next(H); await H.waitForTimeout(400); A.match(await text(G), /Round 1, battle 2/); A.equal(await hums(G), 'juggernaut', 'and between them'); await shot('guest-after', G);
  // the friend spends for the hero they play, and only that one; the host sees how they're getting on
  const K = seat, L = q => q.evaluate(k => KSBDPlay.bag.left(k), K), gframe = G.frameLocator('iframe.kp-arframe'), shown = q => q.locator('iframe.kp-arshow').waitFor(), gone = q => q.locator('iframe.kp-arshow').waitFor({ state: 'detached' });
  A.equal(await L(H), 3); A.equal(await G.locator('[data-arena=mine]').count(), 1); A.equal(await H.locator('[data-arena=spend][data-id="' + K + '"]').count(), 0);
  A.match(await text(H), /Kay: not ready yet[\s\S]*Waiting for the votes/i); await plain(H); A.match(await text(H), /Open the gate anyway/i); await shot('host-waiting', H);
  await tap('[data-arena=mine]', G); await shown(G); await H.waitForTimeout(300); A.match(await text(H), /Kay: choosing upgrades/); await shot('guest-spend', G);
  await gframe.getByRole('button', { name: 'Spend it for me' }).tap(); await gframe.locator('.ka-top a').tap(); await gone(G); await H.waitForTimeout(500);
  A(await L(H) < 3, 'the host has what they bought'); A.equal(await L(G), await L(H)); const kept = await L(H);
  // the computer spends only for the host's own
  const other = Object.keys((await arena(H)).heroes).find(k => k !== K); await tap('[data-arena=auto]', H); await idle(H); A(await H.evaluate(k => KSBDPlay.bag.left(k), other) < 3); A.equal(await L(H), kept);
  await plain(H); await tap('[data-arena=ready]', G); await H.waitForTimeout(400); A.match(await text(H), /Kay: ready/); A(!/anyway/i.test(await H.locator('[data-cmd=start]').first().innerText())); await shot('host-ready', H); await shot('guest-ready', G);
  await tap('[data-arena=unready]', G); await H.waitForTimeout(400); A.match(await text(H), /Kay: not ready yet/);
  // the gate opens while they're choosing: their builder closes, and the XP is still there. Ready doesn't carry over.
  await tap('[data-arena=mine]', G); await shown(G); await plain(H); await tap('[data-cmd=start]', H); await gone(G); await G.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over);
  await end(H, 'win'); await done(G); await next(H); await H.waitForTimeout(400); A.equal(await L(H), kept + 3); A.match(await text(G), /nothing was bought/); A.match(await text(H), /Kay: not ready yet/);
  // a hero that isn't theirs, or a made-up one, changes nothing
  const snap = JSON.stringify((await arena(H)).heroes); await G.evaluate(k => { KSBDPlay.net.arena({ op: 'put', key: k, n: 2, hero: { build: {}, snap: { tier: 5 } } }); KSBDPlay.net.arena({ op: 'get', key: k }); }, other);
  await G.evaluate(k => KSBDPlay.net.arena({ op: 'put', key: k, n: 2, hero: { build: {}, snap: { tier: 5 } } }), K); await H.waitForTimeout(500); A.equal(JSON.stringify((await arena(H)).heroes), snap); A.equal(await G.locator('iframe.kp-arshow').count(), 0);
  // they give the hero back, or leave: the host spends for them again
  await tap('[data-net=stand]', G); await H.waitForTimeout(400); A.equal(await H.locator('[data-arena=spend]').count(), 2); A(!/Your friends/i.test(await text(H)));

  A.deepEqual(errs, []); console.log('all arena checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
