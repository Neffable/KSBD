// Does any arena floor favour heroes who fight up close, or those who shoot? The computer plays the same fights on every
// floor: a pair of melee heroes and a pair of ranged ones, at Tiers I to III, against foes rolled for them as the arena does.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/floor-balance.js /tmp/site [fights per floor and pair, default 60]
//        JOBS=<pages at once, default 4>
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = process.argv[2], N = +process.argv[3] || 60, JOBS = +process.env.JOBS || 4;
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
const TEAMS = { melee: ['cutter', 'monk'], ranged: ['hunter', 'white'] };
(async () => {
  const b = await chromium.launch(), todo = [], got = {}; for (let n = 0; n < N; n += 6) for (let f = 0; f < 13; f++) for (const t in TEAMS) todo.push([f, t, n]);
  const errs = [];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    const p = await b.newPage(); await p.route(u => !/localhost/.test(u.host), r => r.abort()); p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
    await p.goto('http://localhost:' + srv.address().port + '/app/');
    while (todo.length) {
      const [f, t, n] = todo.shift();
      const r = await p.evaluate(async ({ f, n, team }) => {
        const K = KSBDPlay, out = [], real = Math.random; let s = 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
        for (let i = n; i < n + 6; i++) { // one fight with every way the floor can be
          const T = (i / 6 | 0) % 3, keys = team.map(k => k + (T ? T + 1 : '')).filter(k => K.heroes[k]); s = 7919 * i + 13; Math.random = rnd;
          const B = [2.6, 3, 3.4][i % 3], foes = K.fights.roll('standard', { p: { n: 2, T: T + 1 }, B, skip: [], start: [], mix: true, last: '', cap: 3 });
          const party = {}; keys.forEach(k => { party[k] = 'ai'; });
          Object.assign(K.ui.setup, { party, wounds: {}, hp: {}, mode: 'party', ask: false, speed: 0, enc: 'fb', fb: K.fights.clean({ name: 'F', foes, map: 'arena', own: { name: 'F', map: K.campaigns.arena.floor(f, i % 6) }, lvl: 'standard' }) });
          K.ui.screen = 'play'; K.newGame(); const t0 = Date.now(); while (!K.state().over && K.state().round < 40 && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 4));
          const G = K.state(), us = G.units.filter(u => u.side === 'pc' && !u.crew); out.push({ i, n: keys.length, over: G.over || 'stuck', rounds: G.round, hp: us.reduce((a, u) => a + (u.down ? 0 : Math.max(0, u.HP) / u.maxHP), 0) / us.length, foes: foes.join(' ') });
        }
        Math.random = real; return out;
      }, { f, n, team: TEAMS[t] }).catch(e => { errs.push(e.message); return []; });
      (got[f + t] = got[f + t] || []).push(...r);
    }
  }));
  const pc = l => Math.round(100 * l.filter(x => x.over === 'win').length / l.length), hp = l => Math.round(100 * l.reduce((a, x) => a + x.hp, 0) / l.length), rd = l => (l.reduce((a, x) => a + x.rounds, 0) / l.length).toFixed(1), all = {};
  for (let f = 0; f < 13; f++) { console.log(String(f).padStart(2), Object.keys(TEAMS).map(t => { const l = got[f + t] || []; (all[t] = all[t] || []).push(...l); return t + ' wins ' + pc(l) + '% HP ' + hp(l) + '% rounds ' + rd(l) + (l.some(x => x.over === 'stuck') ? ' STUCK ' + l.filter(x => x.over === 'stuck').map(x => x.i) : ''); }).join(' | ')); }
  console.log('all', Object.keys(TEAMS).map(t => t + ' ' + pc(all[t]) + '% HP ' + hp(all[t]) + '% of ' + all[t].length).join(' | ')); if (errs.length) console.log([...new Set(errs)].slice(0, 5));
  await b.close(); srv.close(); process.exit(0);
})();
