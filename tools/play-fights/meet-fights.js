// What an ability from Where Styles Meet is worth in a fight: a fighter who knows both halves and buys it, against the
// same fighter who puts that XP elsewhere ("Spend it all for me", which may go deeper into either style) or keeps it.
// The computer plays everybody, and every version meets the same foes with the same dice. The other three heroes are
// the creator's Cutter, Iron Monk and Wall of Throne.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/meet-fights.js /tmp/site <Tier 3-5> [fights] [difficulty]
//        ONLY=<part of an ability's name>|<another>, SOLO=1 is the fighter alone, JOBS=<n> browsers at once (default 4), SEED=<n>, LOG=1 prints each ability's first fight
// "seen" is how many fights said the ability's name in the log.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], T = +process.argv[3] || 3, N = +process.argv[4] || 100, SOLO = !!process.env.SOLO, LVL = process.argv[5] || 'deadly', JOBS = +process.env.JOBS || 4, SEED = +process.env.SEED || 1;
const XP = [0, 12, 25, 62, 100, 150][T];
const SWORD = { name: 'Sword', size: 'Medium', tags: ['Balanced'], kinds: ['Bladed'] }, FISTS = { name: 'Fists', size: 'Light', tags: [], kinds: ['Unarmed'] }, GUN = { name: 'Pistol', size: 'Light', tags: ['Gun'], ranged: true, kinds: [] };
// who carries it: the style whose Form they stand in, their Discipline, their weapon, and another weapon if they'd only hold that one with the ability (nobody kicks with a gun in hand without it)
const WHO = {
  'The Line Goes On': ['Sword Law', 'Cutter', SWORD], 'Pale Bolt': ['Head of John', 'Cutter', SWORD], 'Two Mouths': ['Howl of the Cursed', 'Cutter', SWORD],
  'Not Worth a Fist': ['Leisure Kicks', 'Iron Monk', FISTS, GUN], 'Drive-By': ['Vertigo Bullet', 'Duellist', GUN], 'A Cart Full of People': ['Invincible Heavy Crashing Wave', 'Iron Monk', FISTS],
  Flawless: ['Diamond Soul', 'Belligerent Knight', FISTS], 'Dark Cloud': ['Invincible Heavy Crashing Wave', 'Cutter', SWORD], 'Hands and Feet': ['Empty Palms', 'Iron Monk', FISTS],
  'No Space That Is Not a Sword': ['Sword Souls', 'Cutter', SWORD], 'Cease to Be a Hand': ['Pattram Sword Hand', 'Iron Monk', FISTS], 'Nobody Looks Up': ['Flying Snow', 'Shadeside Knife', FISTS] };
const NAMES = Object.keys(WHO).filter(n => !process.env.ONLY || process.env.ONLY.split('|').some(o => n.includes(o)));
function served(js) {
  const swap = (a, b) => { if (js.split(a).length !== 2) throw new Error('meet-fights.js: play.js no longer has "' + a + '" once'); js = js.replace(a, b); };
  swap('RNG.queue.shift() : Math.random()', 'RNG.queue.shift() : window.__dice()');
  swap('G.round += 1;', "G.round += 1; if (G.round > 60) { G.over = 'stuck'; break; }");
  swap('function render() {', 'function render() { if (G && !G.over && window.__fast) return;');
  return js;
}
const dice = () => { let a = 1; window.__seed = x => { a = x | 0; }; window.__dice = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); if (/assets\/play\.js$/.test(p)) return s.end(served(fs.readFileSync(p, 'utf8'))); fs.createReadStream(p).pipe(s); }).listen(0, async () => {
  const b = await chromium.launch(), base = 'http://localhost:' + srv.address().port, errs = [];
  // the heroes, in ten different makes
  const c = await b.newPage(); await c.addInitScript(dice); await c.goto(base + '/rules/creator/');
  const made = await c.evaluate(({ WHO, NAMES, T, XP }) => {
    const K = KSBDCreator, MEET = K.D.meet, ALL = MEET.nodes; Math.random = window.__dice; const out = [];
    const start = (i, name, xp) => { K.use(K.blank()); K.template(K.templates[i]); Object.assign(K.S, { name, tier: T, xpEarned: xp }); K.normalize(); };
    // the shortest way to an ability in its tree
    const reach = (t, id) => {
      const go = left => { if (K.has(t, id)) return true; if (!K.nodeGate(t, id)) { K.owned(t).push(id); return true; } if (!left) return false;
        const top = K.tree(t).nodes.find(n => n.name === id).tier;
        for (const n of K.tree(t).nodes) if (n.tier <= top && !K.has(t, n.name) && !K.nodeGate(t, n.name)) { K.owned(t).push(n.name); if (go(left - 1)) return true; K.owned(t).splice(K.owned(t).indexOf(n.name), 1); }
        return false; };
      for (let d = 0; d < 6; d++) if (go(d)) return; throw new Error('no way to ' + id);
    };
    for (let m = 0; m < 10; m++) {
      const mates = [0, 1, 3].map((i, k) => { window.__seed(m * 100 + i); start(i, 'Mate ' + k, XP); MEET.nodes = []; K.spend(); MEET.nodes = ALL; return K.snapshot(); }), made = {};
      NAMES.forEach(n => {
        const [form, disc, weapon, only] = WHO[n], hold = w => Object.assign({}, K.S.weapon, { ranged: false }, w, { tags: w.tags.slice(), kinds: w.kinds.slice() }), x = ALL.find(q => q.name === n), cost = x.tier + 2, act = [];
        window.__seed(m * 100 + 77); start(0, 'Two Styles', XP - cost); const S = K.S, d = K.D.disciplines.find(q => q.name === disc);
        Object.assign(S, { attributes: Object.assign({}, K.templates[d.path === 'Edge' ? 0 : 1].attributes), path: d.path, discipline: disc, abilities: {}, nodes: {}, armour: 'None', weapon: hold(weapon) }); if (x.styles.includes('The Shadow Arts')) S.clan = 'Moth';
        x.styles.slice().sort((a, b) => (b === form) - (a === form)).forEach(t => { K.owned(t).push('root'); K.normalize(); });
        x.needs.forEach(g => { const a = g[0]; if (a.trick) return; reach(a.t, a.n); act.push('t:' + a.t + ':' + a.n); });
        S.form = form; K.normalize(); if (K.xpLeft() < 0) throw new Error(n + ' costs too much: ' + K.xpLeft());
        const pack = () => { const can = K.loadout().map(q => q.id); S.loadout = act.filter(a => can.includes(a)).concat(can.filter(a => !act.includes(a))).slice(0, K.maxLoadout); S.form = form; K.normalize(); return K.snapshot(); };
        MEET.nodes = []; K.spend(); const none = pack(); let base = none; if (only) { S.weapon = hold(only); base = pack(); S.weapon = hold(weapon); pack(); }
        S.xpEarned = XP; K.spend(); const rest = pack(); MEET.nodes = ALL;
        // the core, with the ability in place of what else that XP bought
        const own = Object.assign({}, base), abil = none.abil.concat(n);
        own.abil = abil; if (x.upgrades) own.formMore = own.formMore.concat([[n, x.text]]);
        ['actions', 'watch', 'opening', 'once', 'always', 'bloodied'].forEach(k => { own.plan = Object.assign({}, own.plan, { [k]: own.plan[k].slice() }); }); if (!x.upgrades) own.plan.always.push({ name: n, sub: '', text: x.text });
        made[n] = { keep: none, rest, own };
      });
      out.push({ mates, made });
    }
    return out;
  }, { WHO, NAMES, T, XP }); await c.close();
  if (process.env.V) NAMES.forEach(n => ['own', 'rest'].forEach(k => console.log(n, k, made[0].made[n][k].form, made[0].made[n][k].abil.join(', '))));
  const res = {}, todo = []; NAMES.forEach(n => { res[n] = { own: [], rest: [], keep: [] }; }); for (let i = 0; i < N; i++) NAMES.forEach(n => ['own', 'rest', 'keep'].forEach(k => todo.push([n, k, i])));
  await Promise.all(Array.from({ length: JOBS }, async () => {
    const p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(dice); await p.goto(base + '/rules/play/'); await p.evaluate(() => { window.__fast = true; Math.random = window.__dice; localStorage.setItem('ksbd-play-map3d', 'off'); });
    while (todo.length) {
      const [n, k, i] = todo.shift(), m = made[i % 10], heroes = [m.made[n][k]].concat(SOLO ? [] : m.mates);
      const r = await p.evaluate(async ({ heroes, LVL, T, seed, n, LOG }) => {
        window.__seed(seed); const roster = {}, party = {}; heroes.forEach((h, k) => { h.id = 'h' + k; roster[h.id] = h; party['c:' + h.id] = 'ai'; });
        localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(roster)); const K = KSBDPlay; K.ui.setup.party = party; K.ui.setup.mode = heroes.length === 1 ? 'solo' : 'party';
        const foes = K.fights.roll(LVL, { n: heroes.length, T }); K.ui.setup.fb = { foes, map: '', lvl: LVL, id: '', name: '' }; window.__seed(seed + 5); K.setup({ party, enc: 'fb', ask: false, speed: 0 });
        const t0 = Date.now(); while (!K.state().over && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 4));
        const G = K.state(), pcs = G.units.filter(u => u.side === 'pc' && /^c:h/.test(u.key || '')); return { win: G.over === 'win', over: G.over || 'time', rounds: G.round, hp: pcs.reduce((s, u) => s + Math.max(0, u.HP) / u.maxHP, 0) / pcs.length, seen: G.log.some(l => l.html.includes(n)), log: LOG ? G.log.map(l => l.html.replace(/<[^>]+>/g, '')) : null };
      }, { heroes, LVL, T, n, LOG: !!process.env.LOG && k === 'own' && !i, seed: Math.imul(SEED * 100000 + i, 2654435761) | 0 });
      if (r.log) console.log('---- ' + n + '\n' + r.log.join('\n')); delete r.log;
      res[n][k].push(r);
    }
  }));
  console.log('Tier ' + T + ', ' + (SOLO ? 'alone' : 'party of four') + ', ' + LVL + ', ' + N + ' fights each: won, HP left, rounds');
  const show = a => { const pc = f => Math.round(100 * a.reduce((s, r) => s + f(r), 0) / a.length), bad = a.filter(r => !/win|lose/.test(r.over)).length; return String(pc(r => +r.win)).padStart(4) + ' ' + String(pc(r => r.hp)).padStart(3) + ' ' + (a.reduce((s, r) => s + r.rounds, 0) / a.length).toFixed(1) + (bad ? ' (' + bad + ' stuck)' : ''); };
  console.log(''.padEnd(30), 'with it'.padEnd(14), 'XP elsewhere'.padEnd(14), 'XP kept'.padEnd(14), 'seen');
  NAMES.forEach(n => console.log(n.padEnd(30), show(res[n].own).padEnd(14), show(res[n].rest).padEnd(14), show(res[n].keep).padEnd(14), Math.round(100 * res[n].own.filter(r => r.seen).length / N) + '%'));
  errs.slice(0, 3).forEach(e => console.log('page error: ' + e)); await b.close(); srv.close(); process.exit(0);
});
