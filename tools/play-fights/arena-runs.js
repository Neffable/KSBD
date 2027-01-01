// The arena, played by the computer from start to fall: how far a party or a solo hero gets.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-runs.js /tmp/site <party size 1-4> [runs]
//        size 1 is a solo run. MAXN=<battles> stops a run that goes on (default 40), JOBS=<n> runs at once
//        (default 4), HERO=<key> fixes the solo hero, V=1 prints every battle.
//        GATE=easy|hard|any picks the gates (default easy), STOP=1 ends a run once Solomon David has bled.
//        KI=1 counts every battle as one where somebody used Ki Rata, so Doom climbs. DOOMAT=<battle, from 0> makes
//        sure that an extra elite comes in that battle.
//        SHOP=1 spends every hero's guilders before each battle, on what the computer knows how to use, up to three to carry.
//        SHOP=2 saves up for relics instead, great ones first, and buys nothing else.
//        SHOP=3 buys the biggest weapon of the kind the hero walked in with first, then as SHOP=1.
//        ATTUNE=1 attunes to every relic that isn't a weapon, at 1 starting Flame each after the first.
// Every hero takes a trophy. XP is spent by "Spend it all for me" after every battle. Each run has its own browser storage.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], SIZE = +process.argv[3] || 4, RUNS = +process.argv[4] || 12, JOBS = +process.env.JOBS || 4, MAXN = +process.env.MAXN || 40;
const PARTIES = [['cutter', 'monk', 'angel', 'white'], ['cutter', 'hunter', 'boss', 'angel'], ['monk', 'white', 'hunter', 'cutter'], ['boss', 'angel', 'white', 'hunter'], ['cutter', 'monk', 'boss', 'white']];
const ONE = ['cutter', 'monk', 'boss', 'angel', 'white', 'hunter'];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
async function run(b, i) {
  const c = await b.newContext(), pg = await c.newPage(), errs = []; await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } });
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/404|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await pg.route(u => !/localhost/.test(u.host), r => r.abort());
  await pg.goto('http://localhost:' + srv.address().port + '/app/');
  const heroes = SIZE === 1 ? [process.env.HERO || ONE[i % 6]] : PARTIES[i % 5].slice(0, SIZE);
  const r = await pg.evaluate(async ({ heroes, MAXN, GATE, STOP, ATTUNE, SHOP, KI, DOOMAT }) => {
    let bought = 0, relics = 0, weapons = 0;
    const K = KSBDPlay, C = K.campaigns, A = C.arena, party = {}, log = [], nap = ms => new Promise(r => setTimeout(r, ms));
    heroes.forEach(k => { party[k] = 'ai'; });
    Object.assign(K.ui.setup, { party, mode: heroes.length === 1 ? 'solo' : 'party', ask: false, speed: 0, wounds: {}, halo: {} });
    K.ui.screen = 'setup'; await A.start(); // the title screen always leaves a run
    if (!A.run()) return { log, err: 'the run did not start' };
    while (A.run() && !A.run().arena.over && A.run().arena.n < MAXN) {
      const a = A.run().arena, s = C.scene();
      if (a.wave !== a.n || !s) return { log, err: 'no wave for battle ' + a.n };
      for (let more = true; more && a.trophy.length;) more = a.trophy.some(t => A.standing().some(k => A.trophy(k, t)));
      if (ATTUNE) A.standing().forEach(k => { const p = K.bag.packOf(k); p.items.forEach(it => { if (it.k === 'relic' && !p.on.includes(it.id) && !(K.bag.D.relics.find(r => r.name === it.of).gear || {}).size) K.bag.op({ op: 'on', k, id: it.id }); }); });
      if (a.gates.length > 1 && (GATE === 'hard' || GATE === 'any' && Math.random() < 0.5)) A.pick(1);
      if (SHOP === 2) A.standing().forEach(k => { const r = A.wares(k, 'relics').filter(x => !x.has && x.cost <= A.purseOf(k)).pop(); if (r && !A.buy(k, r.id)) { relics++; log.push({ n: a.n, k, relic: r.name }); } });
      if (SHOP === 3) A.standing().forEach(k => {
        const g = K.heroes[k], own = (g.kinds || [])[0]; if (K.bag.packOf(k).items.some(it => it.k === 'weapon')) return;
        const w = K.bag.D.weapons.filter(w => !!w.ranged === !!g.ranged && (own ? w.kinds.includes(own) : !w.kinds.length)).map(w => ({ w, n: K.bag.numbers(w) })).sort((x, y) => y.n.edge - x.n.edge || y.n.hit - x.n.hit)[0];
        if (!w || A.buy(k, 'w:' + w.w.name)) return;
        K.bag.op({ op: 'on', k, id: K.bag.packOf(k).items.find(it => it.k === 'weapon').id }); weapons++; log.push({ n: a.n, k, weapon: w.w.name });
      });
      if (SHOP === 1 || SHOP === 3) A.standing().forEach(k => {
        const has = () => K.bag.packOf(k).items.filter(it => it.k === 'use').map(it => it.of), sell = A.shelf();
        ["Pilgrim's wraps", 'Herbal brew', 'Blade poison', "Liar's knucklebone", 'Black powder charge', 'Fire dust', "Heaven-fisher's net", 'Bottled furnace'].forEach(n => {
          const wraps = n === "Pilgrim's wraps", l = has(); if (l.includes(n) || wraps && !(K.ui.setup.hp || {})[k] || !wraps && l.filter(x => x !== "Pilgrim's wraps").length >= 3) return;
          if (!A.buy(k, sell.find(x => x.name === n).id)) bought++;
        });
      });
      // pilgrim's wraps, for whoever is hurt
      A.standing().forEach(k => { const w = K.bag.packOf(k).items.find(x => x.of === "Pilgrim's wraps"); if (w && (K.ui.setup.hp || {})[k]) K.bag.op({ op: 'take', k, id: w.id }); });
      const ring = A.ringNow(a), s2 = C.scene();
      const foes = K.fights.names(s2.fb.foes), p = { n: A.standing().length, T: Math.max(...A.standing().map(k => K.heroes[k].T)) }, hp = A.standing().map(k => (K.ui.setup.hp || {})[k] || 4).join('');
      const pts = K.fights.total(s2.fb.foes, p), want = A.budget(a.n, p), n = a.n;
      if (n === DOOMAT) a.doom = 100;
      C.begin(); K.ui.screen = 'play'; K.newGame(); if (KI) K.state().units[0].once.ki = 1;
      const t0 = Date.now(); let stuck = false;
      while (!K.state().over) { await nap(10); if (K.state().round > 40 || Date.now() - t0 > 60000) { stuck = true; break; } }
      const G = K.state();
      log.push({ n, ring, sent: a.hunt && a.hunt.key || G.doom && G.doom.name || '', prize: a.gates[a.gate].prize, T: p.T, foes, pts, want: +want.toFixed(1), hp, up: p.n, over: G.over || 'STUCK', rounds: G.round, lost: G.units.reduce((s, u) => s + (u.newWounds || 0), 0) });
      if (stuck) return { log, err: 'stuck' };
      K.ui.screen = 'setup';
      if (STOP && A.run().arena.won) break;
      if (!A.run().arena.over) { await A.climb(); await A.spendFor(A.standing()); }
    }
    return { log, blood: A.run().arena.won, won: A.run().arena.n, bought, relics, weapons, purse: A.run().arena.purse, T: Math.max(...Object.keys(A.run().arena.heroes).map(k => K.heroes[k].T)), left: Object.keys(A.run().arena.heroes).map(k => K.bag.left(k)) };
  }, { heroes, MAXN, GATE: process.env.GATE || 'easy', STOP: !!process.env.STOP, SHOP: +process.env.SHOP || 0, ATTUNE: !!process.env.ATTUNE, KI: !!process.env.KI, DOOMAT: +(process.env.DOOMAT || -1) }).catch(e => ({ log: [], err: e.message }));
  await c.close().catch(() => {});
  return Object.assign(r, { heroes: heroes.join(' '), errs });
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), out = []; let at = 0;
  await Promise.all(Array.from({ length: JOBS }, async () => { while (at < RUNS) { const r = await run(b, at++); out.push(r); if (process.env.V) { console.log('--', r.heroes, r.won, 'left', r.left, 'bought', r.bought, 'purse', JSON.stringify(r.purse)); r.log.forEach(l => console.log('  ', JSON.stringify(l))); } if (r.err || r.errs.length) console.log('!!', r.heroes, r.err, r.errs.slice(0, 3), JSON.stringify(r.log.slice(-1))); } }));
  const won = out.map(r => r.won || 0).sort((x, y) => x - y), by = {};
  out.forEach(r => r.log.filter(l => !l.ring && !l.relic && !l.weapon).forEach(l => { const k = l.n; by[k] = by[k] || [0, 0, 0]; by[k][0]++; if (l.over === 'win') by[k][1]++; by[k][2] += l.rounds; }));
  console.log(Object.keys(by).map(k => 'R' + (Math.floor(k / 5) + 1) + '.' + (k % 5 + 1) + ' ' + by[k][1] + '/' + by[k][0] + ' r' + (by[k][2] / by[k][0]).toFixed(1)).join('  '));
  const sent = out.flatMap(r => r.log.filter(l => l.sent)); console.log('Doom sent ' + sent.length + ' elites in ' + RUNS + ' runs: ' + sent.filter(l => l.over === 'win').length + ' of those battles won, ' + (sent.reduce((s, l) => s + l.lost, 0) / (sent.length || 1)).toFixed(1) + ' Wounds each');
  console.log(JSON.stringify({ size: SIZE, runs: RUNS, weapons: out.reduce((n, r) => n + (r.weapons || 0), 0) / RUNS, relics: out.reduce((n, r) => n + (r.relics || 0), 0) / RUNS, median: won[won.length >> 1], won, firstBoss: Math.round(won.filter(x => x >= 5).length / RUNS * 100) + '%', ring: out.filter(r => r.blood).length + '/' + out.filter(r => r.log.some(l => l.ring)).length, secondBoss: Math.round(won.filter(x => x >= 10).length / RUNS * 100) + '%', thirdBoss: Math.round(won.filter(x => x >= 15).length / RUNS * 100) + '%' }));
  await b.close(); srv.close(); process.exit(0);
})();
