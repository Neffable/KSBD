// Measures the last bout of an arena run: heroes the computer plays, rested, against Solomon David in the Ring of
// Power (legends.md, and "Solomon David" in play.js). Counts who draws the drop of blood, and who wins once they refuse him.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/solomon.js /tmp/site [fights each: 16]
// Each hero comes as they would after 25 battles: XP earned and spent a Tier at a time, five trophies, a better weapon from the shop.
//   XP=85,105 (85 is the plain gates all the way, Tier III; 105 makes Tier IV)  SIZE=1,4  HEROES=cutter,monk (who fights alone)  FULL=1: no holding back, from the start  LOG=1: print one fight  WHY=1: how each drop was drawn
// Dice are seeded per fight, so runs repeat.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], N = +process.argv[3] || 16, W = +process.env.W || 4, XPS = (process.env.XP || '85').split(','), SIZES = (process.env.SIZE || '1,4').split(',').map(Number);
const ALL = ['cutter', 'monk', 'boss', 'angel', 'white', 'hunter'], ONE = (process.env.HEROES || ALL.join(',')).split(',');
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
const pct = (l, f) => (Math.round(100 * l.filter(f).length / (l.length || 1)) + '%').padStart(4), mean = l => l.length ? (l.reduce((x, y) => x + y, 0) / l.length).toFixed(2) : '-';
(async () => {
  const b = await chromium.launch(), jobs = [], out = {}; let logged = !process.env.LOG;
  XPS.forEach(xp => SIZES.forEach(n => {
    for (let i = 0; i < N * (n > 1 ? 2 : 1); i++) (n > 1 ? [0] : ONE).forEach((h, x) => {
      const ks = n > 1 ? Array.from({ length: n }, (_, j) => ALL[(i + j) % 6]) : [h];
      jobs.push({ row: xp + ' XP' + (n > 1 ? ' party of ' + n : ' ' + h), party: ks, xp: +xp, seed: 7919 * xp + 131 * n + 17 * i + 1009 * x + 1 });
    });
  }));
  await Promise.all(Array.from({ length: W }, async () => {
    for (let j; (j = jobs.shift());) {
      const pg = await b.newPage(); pg.on('pageerror', e => console.log('PAGE ERROR', j.row, e.message));
      await pg.addInitScript(s => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } Math.random = function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, j.seed);
      await pg.route('**/*', r => ['image', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue());
      await pg.goto('http://localhost:' + srv.address().port + '/app/', { waitUntil: 'domcontentloaded' });
      const r = await Promise.race([new Promise(g => setTimeout(() => g(null), 45000)), pg.evaluate(async ({ party, full, xp }) => {
        const K = KSBDPlay, C = K.campaigns, A = C.arena, set = {}; party.forEach(k => { set[k] = 'ai'; });
        Object.assign(K.ui.setup, { party: set, mode: party.length > 1 ? 'party' : 'solo', defy: true, ask: false, speed: 0, wounds: {}, halo: {} });
        K.ui.screen = 'setup'; await A.start();
        const a = A.run().arena, ks = A.standing(), L = [0, 25, 62, 100];
        for (const at of L.filter(x => x < xp).slice(1).concat(xp)) {
          const n = at - (a.heroes[ks[0]].earned || 0); K.bag.give(ks, n, 'The arena');
          ks.forEach(k => { a.heroes[k].earned = at; if (L.includes(at)) a.heroes[k].up = true; });
          await A.climb(); await A.spendFor(ks);
        }
        for (let i = 0; i < 5; i++) { a.trophy = K.bag.offer(ks, A.greatOdds({ n: i * 5 + 4 })); a.took = []; for (let more = true; more && a.trophy.length;) more = a.trophy.some(t => ks.some(k => A.trophy(k, t))); a.trophy = []; }
        ks.forEach(k => {
          const g = K.heroes[k], own = (g.kinds || [])[0]; if (K.bag.packOf(k).items.some(it => it.k === 'weapon')) return;
          a.purse = a.purse || {}; a.purse[k] = 200;
          const w = K.bag.D.weapons.filter(w => !!w.ranged === !!g.ranged && (own ? w.kinds.includes(own) : !w.kinds.length)).map(w => ({ w, n: K.bag.numbers(w) })).sort((x, y) => y.n.edge - x.n.edge || y.n.hit - x.n.hit)[0];
          if (w && !A.buy(k, 'w:' + w.w.name)) K.bag.op({ op: 'on', k, id: K.bag.packOf(k).items.find(it => it.k === 'weapon').id });
        });
        a.n = 25; a.won = false; a.wave = 25; a.gates = [{ foes: [['ring-solomon', 1]], hard: false, prize: '' }]; a.gate = 0; C.run().scenes[0].fb.foes = [['ring-solomon', 1]];
        C.begin(); K.ui.screen = 'play'; K.newGame();
        const S = K.state, sol = S().units.find(u => u.side === 'foe'), t0 = Date.now(); let bled;
        if (full) { sol.holdsBack = false; sol.edge = sol.def.edge; }
        while (!S().over && S().round <= 25 && Date.now() - t0 < 30000) { await new Promise(r => setTimeout(r, 4)); }
        const G = S(), m = G.moments.find(x => /a drop of Solomon/.test(x.text)); bled = m ? m.r : 0;
        return { over: G.over || '', round: G.round, bled, hp: sol.HP / sol.maxHP, phase: sol.phase, T: Math.max(...G.units.filter(u => u.side === 'pc').map(u => u.T)), log: G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n') };
      }, { party: j.party, xp: j.xp, full: !!process.env.FULL })]);
      if (!r) { console.log('STUCK', j.row, j.party.join(' '), 'seed', j.seed); pg.close().catch(() => {}); continue; }
      await pg.close();
      if (!logged) { logged = true; console.log(r.log); }
      if (process.env.WHY) { const l = r.log.split('\n'), i = l.findIndex(x => /One drop of blood/.test(x)); console.log(j.row + ' ## ' + (i < 0 ? 'no blood' : l.slice(Math.max(0, i - 7), i).map(x => x.slice(0, 190)).join('\n     '))); }
      (out[j.row] = out[j.row] || []).push(r);
    }
  }));
  Object.keys(out).sort().forEach(k => { const o = out[k], bl = o.filter(r => r.bled);
    console.log(k.padEnd(18), 'Tier ' + mean(o.map(r => r.T)).slice(0, 1), 'drew blood', process.env.FULL ? '-' : pct(o, r => r.bled), 'in round', mean(bl.map(r => r.bled)), '| beat him', pct(o, r => r.over === 'win'), '| lost in round', mean(o.filter(r => r.over === 'lose').map(r => r.round)), '| his HP left', Math.round(100 * mean(o.map(r => r.hp))) + '%', o.some(r => !r.over) ? '| unfinished ' + o.filter(r => !r.over).length : ''); });
  await b.close(); srv.close(); process.exit(0);
})();
