// Measures one play mode fight: all-computer fights with the quick-start heroes at the fight's Tier.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tune.js /tmp/site <encounter id> [fights per party] [pages at once]
// Prints, for each party: wins, rounds, HP left (a downed hero counts 0; losses count too), HP left in the fights won, heroes down,
// and the share of fights longer than 6 and 10 rounds. PATCH=<file.js> runs a script in the page before
// each fight, to try numbers without a rebuild (it can edit KSBDPlay.foes and KSBDPlay.encounters).
// LOG=1 prints the first fight's log. Dice are seeded, so the same build gives the same numbers.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], enc = process.argv[3], N = +process.argv[4] || 40, W = +process.argv[5] || 3, CAP = 25;
const PARTIES = [['cutter', 'monk', 'angel', 'white'], ['boss', 'hunter', 'angel', 'white'], ['cutter', 'boss', 'hunter', 'monk'], ['cutter', 'angel', 'white'], ['monk', 'hunter'], ['cutter'], ['monk']];
const patch = process.env.PATCH ? fs.readFileSync(process.env.PATCH, 'utf8') : '';
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
(async () => {
  const b = await chromium.launch(), jobs = [], out = PARTIES.map(() => []);
  PARTIES.forEach((p, k) => { for (let i = 0; i < N; i++) jobs.push([k, i]); });
  async function worker() {
    for (let j; (j = jobs.shift());) {
      const pg = await b.newPage(); await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); // one page a fight: a single page slows down over many fights
      pg.on('pageerror', e => console.log('PAGE ERROR', enc, e.message));
      await pg.addInitScript(s => { Math.random = function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, 1000 * j[0] + j[1] + 1);
      await pg.route('**/*', r => !/localhost/.test(new URL(r.request().url()).host) || ['image', 'font', 'stylesheet'].includes(r.request().resourceType()) ? r.abort() : r.continue());
      await pg.goto('http://localhost:' + srv.address().port + '/rules/play/', { waitUntil: 'domcontentloaded' });
      if (patch) await pg.evaluate(patch);
      const r = await pg.evaluate(async ({ party, enc, CAP }) => {
        // drawing the page takes most of the time and no fight reads it back
        Object.defineProperty(document.getElementById('ksbd-play'), 'innerHTML', { set() {}, get() { return ''; } });
        const T = KSBDPlay.encounters.find(e => e.id === enc).tier || 1, set = {};
        party.forEach(k => { set[T > 1 ? k + T : k] = 'ai'; });
        KSBDPlay.setup({ party: set, enc, ask: false, speed: 0, tier: 0 });
        const t0 = Date.now(), S = KSBDPlay.state;
        while (!S().over && S().round <= CAP && Date.now() - t0 < 60000) await new Promise(r => setTimeout(r, 5));
        const G = S(), pcs = G.units.filter(u => u.side === 'pc' && u.kind === 'pc');
        return { over: G.over, round: G.round, coin: !!G.coinBy, hp: pcs.reduce((s, u) => s + (u.down || u.gone ? 0 : Math.max(0, u.HP) / u.maxHP), 0) / pcs.length, down: pcs.filter(u => u.down || u.HP <= 0).length, foes: G.units.filter(u => u.side === 'foe').map(u => u.name + (u.gone ? ' gone' : u.down || u.HP <= 0 || u.bodies <= 0 ? ' down' : ' up')).join(', '), log: G.log.map(l => (l.text || l.t || l.html || '').replace(/<[^>]+>/g, '')).join('\n') };
      }, { party: PARTIES[j[0]], enc, CAP });
      await pg.close();
      if (process.env.LOG && j[0] === 0 && j[1] === 0) console.log(r.log);
      out[j[0]].push(r);
    }
  }
  await Promise.all(Array.from({ length: W }, worker));
  PARTIES.forEach((p, k) => {
    const o = out[k], pc = f => Math.round(100 * o.filter(f).length / o.length) + '%';
    console.log(p.join('+').padEnd(26), 'won', pc(r => r.over === 'win'), '| rounds', mean(o.map(r => r.round)).toFixed(1), 'max', Math.max(...o.map(r => r.round)), '| HP left', Math.round(100 * mean(o.map(r => r.hp))) + '%', '| HP left in wins', Math.round(100 * mean(o.filter(r => r.over === 'win').map(r => r.hp).concat(o.some(r => r.over === 'win') ? [] : [0]))) + '%', '| down', mean(o.map(r => r.down)).toFixed(2), '| over 6r', pc(r => r.round > 6), 'over 10r', pc(r => r.round > 10), '| unfinished', o.filter(r => !r.over).length, enc === 'prison' ? '| coin taken ' + pc(r => r.coin) : '');
  });
  await b.close(); srv.close();
})();
