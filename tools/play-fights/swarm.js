// The solo arena's swarm fights: one a round, three or four ragged foes, and none for a party.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/swarm.js /tmp/site
//        BALANCE=<minutes> plays single battles by computer instead: swarms against the usual battles, for heroes of
//        Tiers I to III on full HP. JOBS=<n> pages at once (default 4). It prints how often the hero won without
//        a Wound, and the share of HP left. RAGGED.cost in play.js comes from these.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], MINS = +process.env.BALANCE || 0, JOBS = +process.env.JOBS || 4;
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0; const ok = (t, x, more) => { if (!x) bad++; console.log((x ? 'ok   ' : 'FAIL ') + t + (x || more === undefined ? '' : ': ' + JSON.stringify(more).slice(0, 400))); };
async function open(b, errs) {
  const c = await b.newContext(), pg = await c.newPage(); await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } });
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(u => !/localhost/.test(u.host), r => r.abort());
  await pg.goto('http://localhost:' + srv.address().port + '/app/');
  return pg;
}
// the gates of battle n for a hero of Tier T, or for a party
async function check(b) {
  const errs = [], p = await open(b, errs);
  const r = await p.evaluate(async () => {
    const K = KSBDPlay, A = K.campaigns.arena, out = { rounds: [], gates: [], party: 0, foes: [] };
    const go = async (ks, mode) => { Object.assign(K.ui.setup, { party: Object.fromEntries(ks.map(k => [k, 'ai'])), mode, ask: false, speed: 0, wounds: {} }); K.ui.screen = 'setup'; await A.start(); return A.run().arena; };
    const rag = g => g.foes.every(e => K.foes[e[0]].ragged), at = (a, n, s) => { a.n = n; a.wave = -1; if (s !== undefined) a.swarm = s; A.ready(); };
    let a = await go(['cutter'], 'solo'); const k = A.standing()[0];
    for (let i = 0; i < 40; i++) {
      a.swarm = -1; a.used = [];
      for (let r = 0; r < 5; r++) {
        K.heroes[k].T = [1, 2, 2, 3, i % 2 ? 5 : 4][r]; const got = [];
        for (let s = 0; s < 5; s++) {
          at(a, r * 5 + s); if (!a.gates.some(rag)) continue;
          got.push(s); out.gates.push({ n: a.n, T: K.heroes[k].T, first: rag(a.gates[0]), all: a.gates.every(rag), hard: a.gates.length, c: a.gates.map(g => K.fights.total(g.foes, { n: 1, T: K.heroes[k].T })), num: a.gates.map(g => g.foes.reduce((x, e) => x + e[1], 0)), shoot: a.gates.map(g => g.foes.reduce((x, e) => x + (K.foes[e[0]].role === 'artillery' ? e[1] : 0), 0)) });
        }
        out.rounds.push([r, got.join()]);
      }
    }
    // a run saved before there were swarms, three battles into its round
    out.old = []; K.heroes[k].T = 2; for (let i = 0; i < 20; i++) { a.swarm = A.clean({}).swarm; at(a, 7); out.old.push(a.swarm); }
    a.swarm = -1; at(a, 9); out.late = a.swarm;
    out.dot = K.fights.catalogue().filter(x => K.foes[x].ragged).length;
    out.foes = Object.keys(K.foes).filter(x => K.foes[x].ragged).map(x => { const f = K.foes[x], o = K.foes[f.ragged]; return f.HP > 0 && f.HP < o.HP / 3 && f.edge === 0 && f.guard < o.guard && f.guard > 0 && !f.fx && f.name.startsWith('Ragged ') && !!K.fights.moves(f); });
    a = await go(['cutter', 'monk'], 'party'); for (let i = 0; i < 40; i++) { at(a, i % 25); if (a.gates.some(g => g.foes.some(e => K.foes[e[0]].ragged))) out.party++; }
    // one played to the end
    a = await go(['boss'], 'solo'); at(a, 1, 1); K.campaigns.begin(); K.ui.screen = 'play'; K.newGame(); const G = K.state();
    out.on = G.units.filter(u => u.side === 'foe').length; const t0 = Date.now(); while (!K.state().over && Date.now() - t0 < 40000) await new Promise(r => setTimeout(r, 10));
    out.over = K.state().over;
    out.oops = K.state().log.filter(l => /Something went wrong/.test(l.html)).length; out.used = A.run().arena.used;
    return out;
  });
  ok('one swarm in every round', r.rounds.every(x => /^\d$/.test(x[1])), r.rounds.filter(x => !/^\d$/.test(x[1])));
  ok('never the boss, or the first battle of a run', r.rounds.every(x => x[1] !== '4' && !(x[0] === 0 && x[1] === '0')));
  ok('it moves about', new Set(r.rounds.map(x => x[1])).size === 4);
  ok('both gates are swarms, but for the harder one at Tier V', r.gates.every(g => g.hard === 2 && g.first && (g.all || g.T === 5)), r.gates.filter(g => !g.all || g.hard !== 2));
  r.gates.forEach(g => { if (!g.all) { g.num.pop(); g.shoot.pop(); } });
  ok('the harder one costs more', r.gates.every(g => g.c[1] > g.c[0]), r.gates.filter(g => g.c[1] <= g.c[0]));
  ok('three or four foes', r.gates.every(g => g.num.every(n => n === 3 || n === 4)), r.gates.filter(g => g.num.some(n => n < 3 || n > 4)));
  ok('not all of them shoot', r.gates.every(g => g.num.every((n, i) => g.shoot[i] < n)), r.gates.filter(g => g.num.some((n, i) => g.shoot[i] >= n)));
  ok('an older run gets one in what is left of the round', r.old.every(x => x === 7 || x === 8), r.old);
  ok('none when only the boss is left', r.late === -1, r.late);
  ok('a party never meets one', r.party === 0, r.party);
  ok('ragged foes are weak, and out of the fight builder', r.dot === 0 && r.foes.length > 30 && r.foes.every(Boolean), r.foes.length);
  ok('one is fought to the end', r.on >= 3 && !!r.over && !r.oops, r);
  ok('the usual foe counts as met lately', r.over !== 'win' || r.used.length > 0 && r.used.every(k => !/^ragged-/.test(k)), r.used);
  ok('no page errors', !errs.length, errs);
}
async function balance(b) {
  const end = Date.now() + MINS * 60000, tot = {}, errs = [];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    while (Date.now() < end) {
      const p = await open(b, errs);
      const l = await p.evaluate(async () => {
        const K = KSBDPlay, A = K.campaigns.arena, any = l => l[Math.floor(Math.random() * l.length)], out = [], T0 = Date.now();
        Object.assign(K.ui.setup, { party: { cutter: 'ai' }, mode: 'solo', ask: false, speed: 0, wounds: {} }); K.ui.screen = 'setup'; await A.start();
        const a = A.run().arena, k = A.standing()[0], jobs = [];
        for (const [T, n] of [[1, 1], [1, 3], [2, 6], [2, 8], [2, 11], [3, 13], [3, 16], [3, 21]]) for (const s of [0, 1]) {
          K.heroes[k].T = T; a.n = n; a.wave = -1; a.used = []; a.swarm = s ? n : n - n % 5 + (n % 5 === 0 ? 1 : 0); A.ready();
          a.gates.forEach((g, i) => jobs.push({ T, n, s, i, foes: g.foes, own: JSON.parse(JSON.stringify(K.campaigns.scene().fb.own)) }));
        }
        const hero = any(['cutter', 'monk', 'boss', 'angel', 'white', 'hunter']);
        for (const j of jobs) {
          K.setup({ party: { [j.T > 1 ? hero + j.T : hero]: 'ai' }, enc: 'fb', fb: { foes: j.foes, map: 'arena', own: j.own, lvl: 'standard' }, ask: false, speed: 0, hp: {}, wounds: {}, scars: {} });
          const t0 = Date.now(); while (!K.state().over && K.state().round < 30 && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 5));
          const G = K.state(), u = G.units[0]; out.push([j.T, j.n, j.i, j.s, G.over === 'win' && !u.newWounds ? 1 : 0, G.over === 'win' ? Math.max(0, u.HP) / u.maxHP : 0, G.round]); G.token = {};
        }
        return out;
      }).catch(e => { errs.push(e.message); return []; });
      l.forEach(x => { const t = tot[x.slice(0, 4)] = tot[x.slice(0, 4)] || [0, 0, 0, 0, 0]; t[0]++; t[1] += x[4]; t[2] += x[5]; t[3] += x[6]; t[4] += x[5] ** 2; });
      await p.context().close();
    }
  }));
  Object.keys(tot).sort((x, y) => { const p = x.split(',').map(Number), q = y.split(',').map(Number); return p[1] - q[1] || p[2] - q[2] || p[3] - q[3]; }).forEach(k => { const [T, n, i, s] = k.split(',').map(Number), t = tot[k], m = t[2] / t[0]; console.log(`Tier ${T}, battle ${n + 1}, ${i ? 'harder' : 'plain '} ${s ? 'SWARM' : 'usual'}  ${t[0]} fights, won clean ${Math.round(100 * t[1] / t[0])}%, HP left ${Math.round(100 * m)}% +/- ${Math.round(100 * Math.sqrt((t[4] / t[0] - m * m) / t[0]))}, ${(t[3] / t[0]).toFixed(1)} rounds`); });
  if (errs.length) console.log('!!', errs.slice(0, 3));
}
(async () => { const b = await chromium.launch(); await (MINS ? balance(b) : check(b)); await b.close(); srv.close(); process.exit(bad ? 1 : 0); })();
