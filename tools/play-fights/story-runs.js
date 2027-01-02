// Every fight in the ready-made stories (docs/assets/play-stories.js), played by the computer with each quick-start
// hero on their own: how often they win, in how many rounds, and with how much HP left.
// A story for a crew is played by crews of 2, 3 and 4 of them, a different mix each time: 12 times as many of each.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/story-runs.js /tmp/site [times each, default 4]
//        ONLY=foreclose,stairs picks fights (a dungeon's are <scene>_<room>), JOBS=<n> browsers at once (default 3),
//        HERO=monk,white picks heroes, CREW=2,4 picks crews, STORY=k:story_train picks a story,
//        MARKS=kesh,tubes plays them as if those choices had been made,
//        SPEED=1 plays at the normal speed and says how many seconds each takes, TIER=2 plays the same heroes a Tier up. The computer plays worse than most people do.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], TIMES = +process.argv[3] || 4, JOBS = +process.env.JOBS || 3, ONLY = (process.env.ONLY || '').split(',').filter(Boolean), HEROES = (process.env.HERO || 'cutter,monk,boss,angel,white,hunter').split(',');
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
async function play(b, jobs, out) {
  const pg = await b.newPage();
  pg.on('pageerror', e => console.log('!! ' + e.message));
  await pg.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
  await pg.route(u => !/localhost/.test(u.host), r => r.abort());
  await pg.goto('http://localhost:' + srv.address().port + '/app/');
  for (let j; (j = jobs.shift());) out.push(Object.assign(j, await pg.evaluate(async ({ story, i, room, hero, crew, T, SPEED, MARKS }) => {
    const K = KSBDPlay, C = K.campaigns, nap = ms => new Promise(r => setTimeout(r, ms));
    C.leave(); localStorage.removeItem('ksbd-play-runs-v1'); C.enter(story);
    const ks = (crew || [hero]).map(h => T > 1 ? Object.keys(K.heroes).find(x => K.heroes[x].base === h && K.heroes[x].T === T) : h), r = C.run();
    Object.assign(K.ui.setup, { party: Object.fromEntries(ks.map(k => [k, 'ai'])), ask: false, speed: SPEED, wounds: {}, halo: {} }); r.i = i;
    r.marks = MARKS;
    if (room) r.maps = { [r.scenes[i].id]: { at: room, was: 'r1', seen: [room], res: {} } };
    C.begin(); K.ui.screen = 'play'; K.newGame();
    const t0 = Date.now(); while (!K.state().over && K.state().round < 40 && Date.now() - t0 < (SPEED ? 300000 : 60000)) await nap(5);
    const G = K.state(), us = G.units.filter(x => x.side === 'pc' && !x.crew && !x.summon), sum = f => us.reduce((n, u) => n + f(u), 0); K.ui.screen = 'setup';
    return { over: G.over || 'stuck', rounds: G.round, secs: (Date.now() - t0) / 1000, left: sum(u => Math.max(0, u.HP)) / sum(u => u.maxHP), down: us.filter(u => u.down).length, foes: G.enc.name, level: G.enc.level };
  }, j)));
  await pg.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), pg = await b.newPage(); await pg.goto('http://localhost:' + srv.address().port + '/app/');
  const fights = await pg.evaluate(() => { const C = KSBDPlay.campaigns, out = []; KSBDStories(C.arena.draw).list.forEach(s => C.byId(s.id).scenes.forEach((x, i) => { if (x.t === 'fight') out.push({ story: s.id, crew: !!s.crew, i, name: x.id }); (x.rooms || []).forEach(q => { if (q.has === 'fight') out.push({ story: s.id, crew: !!s.crew, i, room: q.id, name: x.id + '_' + q.id }); }); })); return out; });
  await pg.close();
  const jobs = [], out = [], base = { T: +process.env.TIER || 1, SPEED: +process.env.SPEED || 0, MARKS: (process.env.MARKS || '').split(',').filter(Boolean) }, SIZES = (process.env.CREW || '2,3,4').split(',').map(Number);
  const mixes = n => { const l = []; const add = (from, had) => { if (had.length === n) return l.push(had); for (let i = from; i < HEROES.length; i++) add(i + 1, had.concat(HEROES[i])); }; add(0, []); return l; };
  const picked = fights.filter(f => (!ONLY.length || ONLY.includes(f.name)) && (!process.env.STORY || f.story === process.env.STORY));
  picked.forEach(f => { if (f.crew) SIZES.forEach(n => { const m = mixes(n); for (let t = 0; t < TIMES * 12; t++) jobs.push(Object.assign({}, base, f, { hero: n, crew: m[t * 7 % m.length] })); }); else for (let n = 0; n < TIMES; n++) HEROES.forEach(hero => jobs.push(Object.assign({}, base, f, { hero }))); });
  await Promise.all(Array.from({ length: JOBS }, () => play(b, jobs, out)));
  const pct = l => Math.round(l.filter(x => x.over === 'win').length / l.length * 100) + '%', avg = (l, f) => (l.reduce((s, x) => s + f(x), 0) / (l.length || 1));
  picked.forEach(f => (f.crew ? SIZES : ['']).forEach(size => { const l = out.filter(x => x.name === f.name && x.story === f.story && (!size || x.hero === size)); if (l.length) console.log(((size ? size + ' ' : '') + f.name + '              ').slice(0, 14), (l[0].level + '        ').slice(0, 12), pct(l).padStart(4), 'rounds ' + avg(l, x => x.rounds).toFixed(1), process.env.SPEED ? Math.round(avg(l, x => x.secs)) + ' s' : '', 'HP left ' + Math.round(avg(l.filter(x => x.over === 'win'), x => x.left) * 100) + '%', size ? 'fallen ' + avg(l, x => x.down).toFixed(1) : ' ' + HEROES.map(h => h + ' ' + pct(l.filter(x => x.hero === h))).join(', '), l.some(x => x.over === 'stuck') ? 'STUCK' : ''); }));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
