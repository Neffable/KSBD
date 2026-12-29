// All-AI fights from the fight builder.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/builder.js /tmp/site foes [n]
//          every compendium foe in a fight of its own, n times: page errors, fights that never end
//          SQUAD=1 gives it company, so its moves get used; ONLY=<id,id> picks foes; LOG=<file> keeps the logs
//        node tools/play-fights/builder.js /tmp/site random <easy|standard|hard|deadly> <party tier 1-3> <party size 1-4> [n]
//          n rolled fights: share won, rounds, HP left
// Each fight runs in a fresh page. JOBS=<n> sets how many run at once (default 4).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], mode = process.argv[3] || 'foes', JOBS = +process.env.JOBS || 4, CAP = 25;
const PARTIES = [['cutter', 'monk', 'angel', 'white'], ['cutter', 'hunter', 'boss', 'angel'], ['monk', 'white', 'hunter', 'cutter'], ['boss', 'angel', 'white', 'hunter'], ['cutter', 'monk', 'boss', 'white']];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);

async function run(b, job) {
  const pg = await b.newPage(), errs = []; await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } });
  pg.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' ')));
  pg.on('console', m => { if (m.type() === 'error' && !/404|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  // nothing leaves this computer, and a rolled fight doesn't need pictures or styles either
  await pg.route('**/*', r => !/localhost/.test(new URL(r.request().url()).host) || !job.name && ['image', 'font', 'stylesheet'].includes(r.request().resourceType()) ? r.abort() : r.continue());
  await pg.goto('http://localhost:' + srv.address().port + (job.name ? '/app/' : '/rules/play/'), { waitUntil: job.name ? 'load' : 'domcontentloaded' });
  const work = pg.evaluate(async ({ job, CAP }) => {
    const K = KSBDPlay, party = {};
    // rolled fights only count wins: drawing the page takes most of the time, and nothing reads it back
    if (!job.name) Object.defineProperty(document.getElementById('ksbd-play'), 'innerHTML', { set() {}, get() { return ''; } });
    Object.keys(K.heroes).forEach(k => { party[k] = 'off'; });
    job.party.forEach(k => { const id = job.T > 1 ? k + job.T : k; if (!K.heroes[id]) throw new Error('no hero ' + id); party[id] = 'ai'; });
    K.ui.setup.party = party;
    const maps = K.encounters.map(e => e.id);
    const foes = job.foes || K.fights.roll(job.lvl);
    const map = job.map || maps[Math.floor(Math.random() * maps.length)];
    K.setup({ party, enc: 'fb', fb: { foes, map, lvl: job.lvl || 'standard' }, ask: false, speed: 0 });
    // two sides that never close in would go on for ever without giving this page a turn: end the game from inside
    const rnd = Math.random; Math.random = () => { const g = K.state(); if (g && g.round > CAP) g.token = {}; return rnd(); };
    const t0 = Date.now();
    while (!K.state().over && K.state().round <= CAP && Date.now() - t0 < 40000) await new Promise(r => setTimeout(r, job.name ? 20 : 5));
    const G = K.state(), hs = G.units.filter(u => u.side === 'pc' && !u.crew);
    const res = { over: G.over, round: G.round, foes: foes.map(f => f.join(' x')).join(', '), map, pts: K.fights.total(foes, { n: job.party.length, T: job.T }), hp: hs.reduce((s, u) => s + Math.max(0, u.HP), 0) / hs.reduce((s, u) => s + u.maxHP, 0), down: hs.filter(u => u.down || u.gone).length,
      log: G.log.map(l => l.html.replace(/<[^>]+>/g, '')) };
    G.token = {};
    return res;
  }, { job, CAP });
  let timer; const late = new Promise(r => { timer = setTimeout(() => r({ over: null, round: -1, foes: JSON.stringify(job.foes), log: ['the page hung'] }), 60000); });
  const r = await Promise.race([work.catch(e => ({ over: null, round: -2, foes: JSON.stringify(job.foes), log: [e.message] })), late]);
  clearTimeout(timer);
  r.errs = errs.concat(r.log.filter(l => /Something went wrong/.test(l)));
  pg.close().catch(() => {});
  return r;
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let jobs = [];
  if (mode === 'foes') {
    const pg = await b.newPage(); await pg.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); await pg.goto('http://localhost:' + srv.address().port + '/app/');
    const foes = await pg.evaluate(() => KSBDPlay.fights.catalogue().map(k => [k, KSBDPlay.foes[k].T, KSBDPlay.foes[k].kind])); await pg.close();
    const only = process.env.ONLY && process.env.ONLY.split(',');
    for (let i = 0; i < (+process.argv[4] || 1); i++) foes.filter(f => !only || only.includes(f[0])).forEach(([k, T, kind], j) => jobs.push({ foes: process.env.SQUAD ? [[k, 2], ['thugs', 1], ['canallan', 1]] : kind === 'mob' ? [[k, 1], ['thugs', 1]] : [[k, 1]], T: Math.min(3, T), party: PARTIES[(i + j) % 5], name: k }));
  } else {
    const [, , , , lvl, T, n, N] = process.argv;
    for (let i = 0; i < (+N || 40); i++) jobs.push({ lvl, T: +T, party: PARTIES[i % 5].slice(0, +n) });
  }
  const out = []; let at = 0;
  await Promise.all(Array.from({ length: JOBS }, async () => { while (at < jobs.length) { const j = jobs[at++]; const r = await run(b, j); r.name = j.name; out.push(r); if (r.errs.length || !r.over) console.log('!!', r.name || '', r.foes, r.map, 'round', r.round, r.over || 'STUCK', r.errs.slice(0, 2).join(' | '), r.over ? '' : '\n   ' + r.log.slice(-14).join('\n   ')); if (process.env.LOG) fs.appendFileSync(process.env.LOG, '\n=== ' + (r.name || r.foes) + ' ' + r.over + '\n' + r.log.join('\n') + '\n'); } }));
  if (mode === 'foes' || process.env.V) out.forEach(r => console.log((r.name || r.foes).padEnd(34), r.map, r.over, 'r' + r.round, 'hp ' + Math.round(r.hp * 100) + '%'));
  const won = out.filter(r => r.over === 'win');
  console.log(JSON.stringify({ mode: process.argv.slice(3).join(' '), fights: out.length, won: Math.round(won.length / out.length * 100) + '%', rounds: +(out.reduce((s, r) => s + r.round, 0) / out.length).toFixed(1), long: out.filter(r => r.round > 6).length, hpLeftWhenWon: Math.round(won.reduce((s, r) => s + r.hp, 0) / Math.max(1, won.length) * 100) + '%', points: +(out.reduce((s, r) => s + (r.pts || 0), 0) / out.length).toFixed(1), stuck: out.filter(r => !r.over).length, errors: out.filter(r => r.errs.length).length }));
  await b.close(); srv.close(); process.exit(0);
})();
