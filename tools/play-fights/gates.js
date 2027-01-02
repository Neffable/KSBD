// The arena's gates, prizes, trophies, votes and last bout: a solo run picks the harder gate, gets each kind of
// prize, takes a relic from a boss, meets Solomon David after round 5, draws blood, refuses his offer, beats him, and
// fights on (solomon-moves.js has the other endings). Then XP put into a relic comes back to the original, and a friend votes and ties are settled by a coin.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/gates.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); c.setDefaultTimeout(10000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); }); return c; };
  const shot = async (n, q) => { if (SHOTS) { await q.waitForTimeout(300); await q.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); } };
  const tap = (s, q) => q.locator(s).first().tap(), text = q => q.locator('#ksbd-play').innerText(), idle = q => q.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  const arena = q => q.evaluate(() => JSON.parse(JSON.stringify(KSBDPlay.ui.setup.camp.arena))), key = q => q.evaluate(() => Object.keys(KSBDPlay.ui.setup.camp.arena.heroes)[0]);
  const begin = async (q, who, mode) => {
    await q.evaluate(({ who, mode }) => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = mode; u.party = who; }, { who, mode });
    await tap('[data-arena=open]', q); await tap('[data-game=tab][data-k=fight]', q); await shot('intro', q); await tap('[data-arena=start]', q); await idle(q); await q.locator('.kpar-gates').waitFor();
  };
  const win = async (q, hp) => {
    await tap('[data-cmd=start]', q); await q.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    await q.evaluate(hp => { KSBDPlay.state().units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } else if (hp) u.HP = Math.max(1, Math.round(u.maxHP * hp)); }); KSBDPlay._t.checkOver(); }, hp);
    await q.waitForFunction(() => KSBDPlay.state().over); await q.locator('[data-cmd=setup]').last().tap(); await idle(q);
  };
  const prize = (q, p) => q.evaluate(p => { const a = KSBDPlay.ui.setup.camp.arena; a.gates[a.gate].prize = p; }, p);
  const S = q => q.evaluate(() => { const s = KSBDPlay.ui.setup; return JSON.parse(JSON.stringify({ hp: s.hp || {}, wounds: s.wounds || {}, packs: s.packs || {}, foes: s.fb.foes })); });

  // ---- solo: two gates, and the harder one costs more
  const c = await phone(), p = await c.newPage(); await p.goto(U + '/app/'); await begin(p, { cutter: 'me' }, 'solo');
  const K = await key(p); let s, a = await arena(p); A.equal(a.gates.length, 2); A.deepEqual([a.gate, a.gates[0].hard, a.gates[1].hard], [0, false, true]);
  A.deepEqual((await S(p)).foes, a.gates[0].foes); await shot('gates', p);
  await tap('[data-arena=gate][data-id="1"]', p); A.equal((await arena(p)).gate, 1); A.deepEqual((await S(p)).foes, a.gates[1].foes, 'the fight is the one picked');
  await p.reload(); await tap('[data-arena=open]', p); await idle(p); A.equal((await arena(p)).gate, 1, 'kept over a reload'); A.deepEqual((await arena(p)).gates, a.gates);
  A(await p.evaluate(() => { const x = KSBDPlay.campaigns.arena, F = KSBDPlay.fights; return [1, 4].every(n => { const q = { n, T: 2 }; let ok = 0; for (let i = 0; i < 10; i++) if (F.total(x.wave(6, [], q, '', 1).foes, q) > F.total(x.wave(6, [], q, '').foes, q)) ok++; return ok >= 8; }); }), 'the harder gate is harder');
  // each prize
  const left = () => p.evaluate(k => KSBDPlay.bag.left(k), K);
  await prize(p, 'xp3'); let had = await left(); await win(p, 0.3); A.equal(await left(), had + 6, 'double XP'); A.equal((await S(p)).hp[K], 2);
  await prize(p, 'brew'); await p.evaluate(() => KSBDPlay.campaigns.arena.pick(0)); await tap('[data-game=tab][data-k=party]', p); await tap('[data-game=tab][data-k=fight]', p); await prize(p, 'brew'); await win(p); s = await S(p); A.equal(s.packs[K].items.filter(x => x.of === 'Herbal brew').length, 1); A.match(await text(p), /Your prize: Herbal brew/); await shot('prize', p);
  await prize(p, 'rest'); await win(p, 0.2); A.deepEqual((await S(p)).hp, {}, 'full HP');
  await p.evaluate(k => { KSBDPlay.ui.setup.wounds[k] = 2; }, K); await prize(p, 'wound'); await win(p); A.equal((await S(p)).wounds[K], 1);
  // the boss has one gate, and leaves a trophy that has to be dealt with first
  a = await arena(p); A.equal(a.gates.length, 1); A.equal(await p.locator('[data-arena=gate]').count(), 0); const shown = a.gates[0].relics; A.equal(shown.length, 2); A((await text(p)).includes(shown[0]), 'the gate names its relics'); await shot('boss-gate', p); await win(p);
  a = await arena(p); A.equal(a.trophy.length, 2, 'one of two alone'); A.deepEqual([...a.trophy].sort(), [...shown].sort(), 'what the gate showed'); A(await p.locator('[data-arena=wait]').first().isDisabled()); await shot('trophy', p);
  const want = a.trophy[0]; await tap('[data-arena=trophy][data-n="' + want.replace(/"/g, '\\"') + '"]', p); s = await S(p); const it = s.packs[K].items.find(x => x.of === want);
  A(it && s.packs[K].on.includes(it.id) && s.packs[K].woke[it.id].length === 1, 'attuned, with a power awake'); A.match(await text(p), /attunes to it/); A.equal((await arena(p)).trophy.length, 0); await shot('after-trophy', p);
  // every relic it could offer wakes with a power that helps that hero in a fight, alone or in a party
  const offers = await p.evaluate(k => { const B = KSBDPlay.bag, of = n => { const o = {}; B.D.relics.forEach(r => { if (!B.suits(k, r.name, n)) return; const ks = Array(n).fill(k), t = B.trophy(r.name, ks); o[r.name] = t.wakes[0]; }); return o; }; return { solo: of(1), party: of(4) }; }, K);
  A(Object.keys(offers.solo).length > 5, 'enough to choose from'); A(Object.keys(offers.party).length > Object.keys(offers.solo).length);
  ['solo', 'party'].forEach(m => { Object.values(offers[m]).forEach(w => A(!/out of a fight|contract|devils|Poisoned/i.test(w.text), m + ': ' + w.name)); ['A contract pen', 'A crown of grave-iron', 'A veil of the Eye Revealed', 'A Peregrine bell'].forEach(n => A(!offers[m][n], n)); });
  A(!offers.solo["A boss's signet ring"]); A.equal(offers.party["A boss's signet ring"].name, 'My People');
  // great relics are rare before the first boss and likelier after each one, Solomon David leaves them first, and two are always offered
  const odds = await p.evaluate(k => { const B = KSBDPlay.bag, A = KSBDPlay.campaigns.arena, big = B.D.relics.filter(r => r.rating > 2).map(r => r.name); return [4, 14, 24, 25].map(n => { let g = 0, few = 0; for (let i = 0; i < 300; i++) { const l = B.offer([k], A.greatOdds({ n })); if (l.length !== 2) few++; g += l.filter(x => big.includes(x)).length; } return { chance: A.greatOdds({ n }), got: g / 600, few }; }); }, K);
  A.deepEqual(odds.map(o => +o.chance.toFixed(2)), [0.05, 0.25, 0.45, 1]); odds.forEach(o => { A.equal(o.few, 0); A(Math.abs(o.got - o.chance) < 0.1, JSON.stringify(o)); });
  // a run saved with a relic that's no longer offered isn't stuck on it
  A.equal(await p.evaluate(() => { const C = KSBDPlay.campaigns.arena, a = C.run().arena; a.trophy = ['A contract pen']; C.setupHtml(); return a.trophy.length; }), 0);
  A(await p.evaluate(k => KSBDPlay.heroes[k].wearing.length > 0, K));
  // XP put into a relic stays with the original when the gains are saved
  A.equal(await p.evaluate(k => { const B = KSBDPlay.bag, was = B.sunk(k); B.give([k], -4, 'Awakened A Thing, relic'); return B.sunk(k) - was; }, K), 4);

  // ---- the last bout
  await p.evaluate(() => { const r = KSBDPlay.ui.setup.camp.arena; r.n = 24; r.wave = 24; r.gates = [{ foes: r.gates[0].foes, hard: false, prize: '' }]; r.gate = 0; }); await win(p);
  a = await arena(p); A.equal(a.n, 25); await tap('[data-arena=notrophy]', p); A.match(await text(p), /The Ring of Power[\s\S]*Draw one drop of his blood/); A.equal(a.gates[0].foes[0][0], 'ring-solomon'); await shot('ring', p);
  await tap('[data-cmd=start]', p); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting); await shot('ring-fight', p);
  A.equal(await p.evaluate(() => KSBDMusic.state().want), 'goliath');
  A(await p.evaluate(() => { const u = KSBDPlay.state().units.find(x => x.side === 'foe'); return /solomon-david\.webp$/.test(KSBDPlay.looks.worn(u.name, u.key)); }), 'he wears his own model');
  // one drop: nothing but a hit hurts him, the first HP he loses stops the fight, and he can't be hurt while he speaks
  const sol = f => p.evaluate(f);
  const f = await sol(() => { const K = KSBDPlay, g = K.state(), u = g.units.find(x => x.side === 'foe'), me = g.units.find(x => x.side === 'pc'), full = u.HP; K._t.damage(u, 20, me); const dry = u.HP === full; u.hitNow = true; K._t.damage(u, 999, me); const hp = u.HP; K._t.damage(u, 20, me, { past: true }); window.__ask = K._t.settleScars(); return { dry, hp, same: u.HP === hp, half: u.maxHP / 2, edge: u.edge, over: g.over }; });
  A(f.dry && f.same && f.hp > f.half && f.hp < f.half * 2, JSON.stringify(f)); A.equal(f.edge, 4); A.equal(f.over, null);
  await p.locator('.kp-mblood').waitFor(); await p.waitForTimeout(500); await shot('offer', p); A.match(await text(p), /magnificent[\s\S]*minor sentences[\s\S]*Accept his offer[\s\S]*Refuse/i);
  await p.locator('.kp-mblood .kp-mopt', { hasText: 'Refuse' }).tap(); await p.waitForFunction(() => KSBDPlay.state().blood === 'refused'); await p.waitForTimeout(1200); await shot('refused', p);
  A.deepEqual(await sol(() => { const u = KSBDPlay.state().units.find(x => x.side === 'foe'); return [u.edge, u.HP === u.maxHP, !!u.holdsBack, KSBDPlay.state().over]; }), [21, true, false, null]);
  // beating him then wins the run, and it can go on
  await sol(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.side === 'foe'); u.HP = 0; u.down = true; KSBDPlay._t.checkOver(); }); A.match(await text(p), /You beat Solomon David at his full strength after/); await shot('ring-won', p);
  await p.locator('[data-cmd=setup]').last().tap(); await idle(p); a = await arena(p); A.deepEqual([a.n, a.won, a.blood, a.over], [25, true, 'beat', false]); A.match(await text(p), /You've won/); A.equal(a.trophy.length, 2); await shot('won', p);
  // fight on, then stop
  await tap('[data-arena=notrophy]', p); A.match(await text(p), /Round 6, battle 1/i); await win(p); A.equal((await arena(p)).n, 26); A(!/You've won\./.test(await text(p)));
  await tap('[data-arena=quit]', p); await tap('[data-arena=quit]', p); A.match(await text(p), /You won the Ring of Power/); A.match(await text(p), /26 battles won, beat Solomon David at full strength, fell in round 6|26 battles won, beat Solomon David at full strength/); await shot('over', p);
  // the reserved foes are in no list
  A(await p.evaluate(() => !KSBDPlay.fights.catalogue || !KSBDPlay.fights.catalogue().some(k => /^ring-solomon/.test(k))));

  // ---- friends vote
  const c2 = await phone(), H = await c2.newPage(); await H.goto(U + '/app/'); await begin(H, { cutter: 'me', monk: 'ai' }, 'party');
  await tap('[data-game=tab][data-k=friends]', H); await tap('[data-net=open]', H); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
  const G = await c2.newPage(); await G.goto(url); await G.locator('.kp-netname').fill('Kay'); await tap('[data-net=join]', G); await G.waitForTimeout(800);
  A.equal(await G.locator('[data-arena=vote]').count(), 0, 'only those who play a hero vote'); await tap('[data-net=sit]', G); await H.waitForTimeout(500); await tap('[data-game=tab][data-k=fight]', H);
  A.match(await text(G), /Vote for a gate/i); A(await H.locator('[data-arena=wait]').first().isDisabled());
  await tap('[data-arena=vote][data-id="1"]', G); await H.waitForTimeout(500); A.match(await text(H), /Votes: Kay/); A.equal(await G.locator('.kpar-floor').innerText(), await H.locator('.kpar-floor').innerText(), 'a friend sees the same floor, changed the same way'); A.equal(await G.locator('.kpar-floor svg').innerHTML(), await H.locator('.kpar-floor svg').innerHTML()); await shot('vote-host', H); await shot('vote-guest', G);
  await tap('[data-arena=vote][data-id="1"]', H); await H.waitForTimeout(500); a = await arena(H); A.deepEqual([a.gate, a.vote], [1, { c: [0, 2], coin: false }]); A.match(await text(H), /2 to 0 for the right gate/); A.match(await text(G), /2 to 0 for the right gate/);
  await tap('[data-cmd=start]', H); await H.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over); await G.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over);
  await H.evaluate(() => { KSBDPlay.state().units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }); await H.locator('[data-cmd=setup]').last().tap(); await idle(H); await H.waitForTimeout(500);
  // one each: the coin decides, and it can land either way
  await tap('[data-arena=vote][data-id="0"]', H); await tap('[data-arena=vote][data-id="1"]', G); await H.waitForTimeout(500); A.deepEqual((await arena(H)).vote, { c: [1, 1], coin: true }); A.match(await text(G), /tied, 1 to 1\. A coin is flipped/); await shot('coin', G);
  const lands = await H.evaluate(() => { const x = KSBDPlay.campaigns.arena, a = x.run().arena, out = [0, 0]; for (let i = 0; i < 40; i++) { a.vote = null; a.votes = {}; x.count(); out[a.gate]++; } return out; }); A(lands[0] > 4 && lands[1] > 4, 'a fair coin: ' + lands);

  // ---- a party's relics: one each, all different, and nobody is left without
  const held = await H.evaluate(() => { const B = KSBDPlay.bag, A = KSBDPlay.campaigns.arena, ks = A.standing(); for (let i = 0; i < 60; i++) { const l = B.offer(ks); if (l.length !== ks.length || new Set(l).size !== l.length || B.fits(ks, l, ks.length) !== ks.length) return l; } return ''; }); A.equal(held, '');
  // the friend plays Mathra or Gub: find whose is whose, then offer one relic only the monk can use and one both can
  const both = await H.evaluate(() => { const B = KSBDPlay.bag, A = KSBDPlay.campaigns.arena, a = A.run().arena, ks = A.standing(), all = B.D.relics.map(r => r.name), can = n => ks.filter(k => B.suits(k, n, 2)); const any = all.find(n => can(n).length === 2), one = all.find(n => can(n).length === 1), only = can(one)[0], other = ks.find(k => k !== only); a.trophy = [any, one]; a.took = []; KSBDPlay.campaigns.arena.setupHtml(); return { any, one, only, other, bad: A.trophy(only, any), left: a.trophy.length }; });
  A.deepEqual([both.bad, both.left], [false, 2], 'a pick that strands someone is held back');
  const seat = await H.evaluate(ks => ks.find(k => KSBDPlay.net.seat(k) !== KSBDPlay.net.HOST), [both.only, both.other]), hers = seat === both.only ? both.one : both.any, his = seat === both.only ? both.any : both.one, him = seat === both.only ? both.other : both.only;
  await H.evaluate(l => { const a = KSBDPlay.ui.setup.camp.arena, g = a.gates[a.gate]; a.trophy = []; g.prize = 'relic'; g.relics = l; }, [both.any, both.one]); await win(H); await H.waitForTimeout(600);
  a = await arena(H); A.deepEqual([...a.trophy].sort(), [both.any, both.one].sort());
  await shot('relics-host', H); await shot('relics-guest', G); A.equal(await G.locator('[data-arena=trophy]:not([data-id="' + seat + '"])').count(), 0, 'only for their own hero');
  await G.locator('[data-arena=trophy][data-n="' + hers.replace(/"/g, '\\"') + '"]').tap(); await H.waitForTimeout(600); a = await arena(H); A.deepEqual([a.trophy, a.took], [[his], [seat]]);
  await H.locator('[data-arena=trophy][data-id="' + him + '"]').tap(); a = await arena(H); A.deepEqual([a.trophy, a.took], [[], []]); s = await S(H); A(s.packs[seat].items.some(x => x.of === hers) && s.packs[him].items.some(x => x.of === his));
  // the bag opens from the flags
  A.equal(await H.locator('.kpar-flag [data-bag=open]').count(), 2); await tap('.kpar-flag [data-bag=open]', H); await H.locator('[data-bag=close]').waitFor(); await shot('bag', H); await tap('[data-bag=close]', H);

  A.deepEqual(errs, []); console.log('all gate checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
