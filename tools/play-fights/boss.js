// Measures what the Boss's Lieutenant is worth: the same all-computer fights with the same creator-style
// Boss, once with each of the abilities below in the last Discipline slot.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/boss.js /tmp/site <Tier 1-3> [fights each] [encounter ids, comma separated]
// Prints wins, HP left (a downed hero counts 0) and rounds. Dice are seeded per fight, so runs repeat.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], T = +process.argv[3] || 1, N = +process.argv[4] || 30, W = +process.env.W || 4, CAP = 25;
const ENC = (process.argv[5] || { 1: 'hollows,praman', 2: 'oscar,pearl', 3: 'hell71' }[T]).split(',');
const PARTIES = [['hunter', 'angel', 'white'], ['cutter', 'hunter', 'monk']];
const form = 'It fights in a Form from a tree you know', two = 'It can use two of your abilities', both = 'You have two Lieutenants; the second takes only one turn a round';
// name: [abilities added, their talents, options]
const KITS = {
  'no fifth ability': [[], {}],
  'Hands Off My Crew': [['Hands Off My Crew'], {}],
  "You'll Pay for That": [["You'll Pay for That"], {}],
  Swarm: [['Swarm'], {}],
  Lieutenant: [['Lieutenant'], {}],
  'Lieutenant, one turn': [['Lieutenant'], {}, { turns: 1 }],
  'Lieutenant + Form': [['Lieutenant'], { Lieutenant: [form] }],
  'Lieutenant + abilities': [['Lieutenant'], { Lieutenant: [two] }],
  'two Lieutenants': [['Lieutenant'], { Lieutenant: [form, two, both] }]
};
const only = process.env.KITS ? process.env.KITS.split(',') : Object.keys(KITS);
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
(async () => {
  const b = await chromium.launch(), jobs = [], out = {};
  ENC.forEach((e, x) => only.forEach(k => PARTIES.forEach((p, y) => { for (let i = 0; i < N / PARTIES.length; i++) jobs.push([e, k, p, 7919 * x + 1000 * y + i + 1]); })));
  async function worker() {
    for (let j; (j = jobs.shift());) {
      const [enc, kit, mates, seed] = j, pg = await b.newPage(); await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); // one page a fight: a single page slows down over many fights
      pg.on('pageerror', e => console.log('PAGE ERROR', enc, kit, e.message));
      await pg.addInitScript(s => { Math.random = function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, seed);
      await pg.route('**/*', r => ['image', 'font', 'stylesheet'].includes(r.request().resourceType()) ? r.abort() : r.continue());
      await pg.goto('http://localhost:' + srv.address().port + '/rules/play/', { waitUntil: 'domcontentloaded' });
      const r = await pg.evaluate(async ({ enc, mates, T, CAP, kit }) => {
        Object.defineProperty(document.getElementById('ksbd-play'), 'innerHTML', { set() {}, get() { return ''; } });
        const up = k => T > 1 ? k + T : k, v = KSBDPlay.heroes[up('boss')], c = Object.assign({}, v, { id: 'b', name: 'Vorga', tier: T, atags: ['Smashing'], sigSlot: 'Action', plan: null });
        const abil = v.abil.filter(n => n !== 'Swarm').concat(kit[0]);
        c.abil = abil; c.plan = { always: abil.filter(n => !v.loadout.includes(n)).map(name => ({ name, text: (kit[1][name] || []).join('. ') })), actions: v.loadout.map(name => ({ name, text: '' })) };
        delete c.base;
        localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ b: c }));
        const set = { 'c:b': 'ai' }; mates.forEach(k => { set[up(k)] = 'ai'; });
        KSBDPlay.setup({ party: set, enc, ask: false, speed: 0, tier: 0, lieutTune: kit[2] || null });
        const t0 = Date.now(), S = KSBDPlay.state;
        while (!S().over && S().round <= CAP && Date.now() - t0 < 60000) await new Promise(r => setTimeout(r, 5));
        const G = S(), pcs = G.units.filter(u => u.side === 'pc' && u.kind === 'pc');
        const stat = G.units.filter(u => u.lieut).map(u => G.stats[u.id] || { dealt: 0, taken: 0 });
        return { over: G.over, round: G.round, hp: pcs.reduce((s, u) => s + (u.down || u.gone ? 0 : Math.max(0, u.HP) / u.maxHP), 0) / pcs.length, dealt: stat.reduce((s, x) => s + x.dealt, 0), taken: stat.reduce((s, x) => s + x.taken, 0), log: G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n') };
      }, { enc, mates, T, CAP, kit: KITS[kit] });
      await pg.close();
      if (process.env.LOG && !out.logged && kit === only[0]) { out.logged = 1; console.log(r.log); }
      (out[enc + '|' + kit] = out[enc + '|' + kit] || []).push(r);
    }
  }
  await Promise.all(Array.from({ length: W }, worker));
  ENC.forEach(e => only.forEach(k => {
    const o = out[e + '|' + k];
    console.log(('T' + T + ' ' + e).padEnd(12), k.padEnd(24), 'won', (Math.round(100 * o.filter(r => r.over === 'win').length / o.length) + '%').padStart(4), '| HP left', (Math.round(100 * mean(o.map(r => r.hp))) + '%').padStart(4), '| rounds', mean(o.map(r => r.round)).toFixed(1), '| Lieutenant dealt', mean(o.map(r => r.dealt)).toFixed(0), 'took', mean(o.map(r => r.taken)).toFixed(0), o.some(r => !r.over) ? '| unfinished ' + o.filter(r => !r.over).length : '');
  }));
  await b.close(); srv.close();
})();
