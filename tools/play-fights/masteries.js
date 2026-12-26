// Is mastering everything too strong? All-computer fights at Tier V, one hero from each Path, 150 XP each.
// Every party fights twice: "nodes" spends 54 XP on more tree nodes or Words, "masteries" spends the same XP
// on all twelve talents and five bought masteries. Everything else about the heroes is the same.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/masteries.js /tmp/site [parties] [hard|deadly] [first seed]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], N = +process.argv[3] || 40, LVL = process.argv[4] || 'deadly', FIRST = +process.argv[5] || 1, JOBS = +process.env.JOBS || 4, CAP = 25;
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
const DICE = s => { Math.random = function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
async function open(b, seed, where) {
  const c = await b.newContext(), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } }); await p.addInitScript(DICE, seed);
  await p.route('**/*', r => !/localhost/.test(new URL(r.request().url()).host) || ['image', 'font', 'stylesheet'].includes(r.request().resourceType()) ? r.abort() : r.continue());
  await p.goto('http://localhost:' + srv.address().port + where, { waitUntil: 'domcontentloaded' }); return { c, p, errs };
}
(async () => {
  const b = await chromium.launch(), res = { nodes: [], masteries: [] }, discs = {}, bad = [];
  // the heroes: { nodes: roster, masteries: roster } for one party
  const make = p => p.evaluate(() => {
    const K = KSBDCreator, out = { nodes: {}, masteries: {} };
    ['Iron', 'Edge', 'Breath', 'Art'].forEach((pn, i) => {
      const d = K.pick(K.discsFor(pn)), t = K.pick(K.templates.filter(t => t.path === pn)), B = K.blank(), picks = [];
      Object.assign(B, { name: pn + ' hero', tier: 5, xpEarned: 150, origin: t.origin, people: t.people || '', order: t.order || '', path: pn, discipline: d.name, armour: t.armour, creed: t.creed, clan: t.clan || '', attributes: Object.assign({}, t.attributes), words: (t.words || []).slice() });
      B.weapon = Object.assign(K.blank().weapon, t.weapon, { tags: t.weapon.tags.slice(), kinds: (t.weapon.kinds || K.guessKinds(t.weapon)).slice() });
      Object.keys(t.nodes).forEach(n => { B.nodes[n] = t.nodes[n].slice(); });
      K.use(B); K.normalize();
      K.shuffle(K.disc().abilities).slice(0, 6).forEach(a => { K.S.abilities[a.name] = K.newAbility(); picks.push(a); });
      K.S.mastery = picks[0].name; K.normalize();
      // one purchase at a time down to `left` XP: their own tree or Words first, then deepened Words, then another style
      const words = () => K.D.art.verbs.concat(K.D.art.subjects.filter(x => x.colour === K.homeColour())).map(x => x.name);
      const grow = left => { for (let n = 0; n < 80; n++) {
        const buys = [], art = pn === 'Art', far = K.xpLeft() - left, was = JSON.stringify(K.S);
        Object.keys(K.S.nodes).forEach(T => K.tree(T).nodes.map(x => x.name).concat('cap').forEach(id => { if (!K.has(T, id) && !K.nodeGate(T, id)) buys.push(() => K.owned(T).push(id)); }));
        if (art) words().forEach(w => { if (!K.knows(w) && !K.wordGate(w)) buys.push(() => K.S.words.push(w)); else if (K.knows(w) && K.S.deep.indexOf(w) < 0) buys.push(() => K.S.deep.push(w)); });
        const fits = list => K.shuffle(list).some(f => { f(); K.normalize(); const used = far - (K.xpLeft() - left); if (used > 0 && used <= far) return true; K.use(JSON.parse(was)); K.normalize(); return false; });
        if (far < 3 || !(fits(buys) || fits(K.D.trees.filter(T => T.kind === 'style' && !K.S.nodes[T.name] && !K.treeBlock(T) && !K.nodeGate(T.name, 'root') && T.name !== 'Twenty Five Purities Path').map(T => () => K.owned(T.name).push('root'))))) break;
      } };
      grow(54); const mid = JSON.stringify(K.S);
      const keep = arm => { K.normalize(); K.autoLoadout(); K.render(); const r = JSON.parse(localStorage.getItem('ksbd-play-roster-v1')); out[arm]['t' + i] = Object.assign(Object.values(r).sort((a, b) => b.saved - a.saved).find(x => x.name === pn + ' hero' && x.disc === d.name), { id: 't' + i }); out[arm]['t' + i].left = K.xpLeft(); localStorage.removeItem('ksbd-play-roster-v1'); };
      grow(0); keep('nodes');
      K.use(JSON.parse(mid)); picks.forEach((a, j) => { K.S.abilities[a.name].talents = [0, 1]; if (j) K.S.masteries.push(a.name); }); K.normalize();
      if (K.S.masteries.length !== 5) throw new Error('masteries lost'); keep('masteries');
    });
    return out;
  });
  const fight = (p, roster) => p.evaluate(async ({ roster, LVL, CAP }) => {
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(roster));
    Object.defineProperty(document.getElementById('ksbd-play'), 'innerHTML', { set() {}, get() { return ''; } });
    const K = KSBDPlay, party = {}; Object.keys(roster).forEach(k => { party['c:' + k] = 'ai'; });
    K.ui.setup.party = party; K.setup({ party, enc: K.encounters[0].id, ask: false, speed: 0 }); K.state().token = {};
    const foes = K.fights.roll(LVL), maps = K.encounters.map(e => e.id), map = maps[Math.floor(Math.random() * maps.length)];
    K.setup({ party, enc: 'fb', fb: { foes, map, lvl: LVL }, ask: false, speed: 0 });
    const rnd = Math.random; Math.random = () => { const g = K.state(); if (g && g.round > CAP) g.token = {}; return rnd(); };
    const t0 = Date.now(); while (!K.state().over && K.state().round <= CAP && Date.now() - t0 < 40000) await new Promise(r => setTimeout(r, 5));
    const G = K.state(), hs = G.units.filter(u => u.side === 'pc' && !u.crew && u.kind === 'pc'); G.token = {};
    return { over: G.over, round: G.round, n: hs.length, hp: hs.reduce((s, u) => s + (u.down ? 0 : Math.max(0, u.HP)), 0) / hs.reduce((s, u) => s + u.maxHP, 0), foes: foes.map(f => f.join(' x')).join(', ') };
  }, { roster, LVL, CAP });
  let at = 0; const left = { nodes: [], masteries: [] };
  await Promise.all(Array.from({ length: JOBS }, async () => {
    while (at < N) {
      const seed = FIRST + at++, m = await open(b, seed, '/rules/creator/'), party = await make(m.p); bad.push(...m.errs); await m.c.close();
      const got = {};
      for (const arm of Object.keys(res)) {
        Object.values(party[arm]).forEach(h => left[arm].push(h.left));
        const f = await open(b, seed, '/rules/play/'); got[arm] = await Promise.race([fight(f.p, party[arm]), new Promise(r => setTimeout(() => r({ over: null, round: -1, hp: 0 }), 60000))]); bad.push(...f.errs); f.c.close().catch(() => {});
      }
      if (process.env.V) console.log(seed, got.nodes.foes, JSON.stringify(got));
      for (const arm of Object.keys(res)) res[arm].push(got[arm]);
      Object.values(party.nodes).forEach(h => { const d = discs[h.disc] = discs[h.disc] || [0, 0, 0]; d[0]++; if (got.nodes.over === 'win') d[1]++; if (got.masteries.over === 'win') d[2]++; });
    }
  }));
  const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  for (const arm of Object.keys(res)) { const r = res[arm], w = r.filter(x => x.over === 'win'); console.log(arm.padEnd(10), LVL, r.length, 'fights, won', Math.round(100 * w.length / r.length) + '%', 'HP left when won', Math.round(100 * mean(w.map(x => x.hp))) + '%', 'rounds', mean(r.map(x => x.round)).toFixed(1), 'unfinished', r.filter(x => !x.over).length, 'XP unspent', mean(left[arm]).toFixed(1)); }
  Object.keys(discs).sort().forEach(d => console.log(' ', d.padEnd(20), discs[d][0], 'fights: nodes', Math.round(100 * discs[d][1] / discs[d][0]) + '%', 'masteries', Math.round(100 * discs[d][2] / discs[d][0]) + '%'));
  if (bad.length) console.log('page errors', bad.length, bad.slice(0, 3)); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
