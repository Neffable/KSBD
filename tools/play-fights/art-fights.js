// What a subject's own art is worth in a fight: a White Hand who puts some XP into it, against the same White Hand
// who puts that XP elsewhere ("Spend it all for me") or nowhere. The computer plays everybody, and every version meets
// the same foes with the same dice. The other three heroes are the creator's Cutter, Iron Monk and Wall of Throne.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/art-fights.js /tmp/site <Tier 3-5> [fights] [difficulty]
//        ART=<any subject> (default Space). A Red subject belongs to a Red Hand, and a Red-White one to a Word-Smith.
//        ONLY=<part of a version's name>, SOLO=1 is the White Hand alone, JOBS=<n> browsers at once (default 4), SEED=<n>, HALO=<0-5> is what they carry in from the last fight
//        LIT=1 lets the big powers be used without waiting for Halo 6, to see how strong they are at worst
//        ALL=1 fills the loadout with their other spells and abilities as well, CROWD=1 makes the other three Juggernauts, who hit everybody at Close
// The White Hand has only six tenths of the Tier's XP before the choice, or there'd be nothing left to buy elsewhere.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], T = +process.argv[3] || 5, N = +process.argv[4] || 100, LVL = process.argv[5] || 'deadly', JOBS = +process.env.JOBS || 4, SEED = +process.env.SEED || 1, SOLO = !!process.env.SOLO;
const XP = [0, 12, 25, 62, 100, 150][T], CORE = Math.round(XP * 0.6), HALO = +process.env.HALO || 0, ART = process.env.ART || 'Space';
// each art: its upgrades, spells of its own, keystone and last secret, and their Tiers
const UPS = {
  Stone: { 'Up to the Knees': 2, 'It Stays Standing': 2, 'Bottomless': 3, 'Rampart': 3 },
  Steel: { 'Come Here': 2, 'On a Leash': 2, 'The Sword Has Other Ideas': 3, 'It Remembers Your Hand': 3 },
  Paper: { 'Sharp Corners': 2, 'Written Orders': 2, 'Room for Everybody': 3, 'Carbon Copy': 3 },
  Air: { 'In Your Own Voice': 2, 'It Takes You Too': 2, 'It\'s Still Burning': 3, 'Coal Dust': 3 },
  Flesh: { 'Clean Blood': 2, 'Down to the Bone': 2, 'The Wrong Way': 2, 'Iron All the Way Through': 3 },
  Mind: { 'They Can Lean on It': 2, 'A Splinter': 2, 'Which One Did You Hit?': 3, 'Sleepwalker': 3 },
  Heart: { 'Come On, Then': 2, 'It\'s Catching': 2, 'Couldn\'t Look Away': 3, 'It\'s Mutual': 3 },
  Soul: { 'Fine Print': 3, 'Fed to the Fire': 3, 'Collateral': 4, 'Light One from Another': 4 } };
const ARTS = {
  Space: { ups: { 'Open Cut': 2, 'Tied Together': 2, 'Wrong Door': 3, 'The Door Stays Open': 3 }, own: ['The Room Between', 'The Long Hall'], key: 'Here and There', last: 'There Is No Distance' },
  Self: { ups: { 'The One Who Stayed': 2, 'Water Has No Edges': 2, 'Walk Back Through Yourself': 3, 'Perfect Alignment': 3 }, own: ['The Old Argument', 'Leave It Behind'], key: 'Ten Thousand Selves', last: 'A Greater Form Still' },
  Sight: { ups: { 'Look Where I\'m Looking': 2, 'A Better Lie': 2, 'Read Ahead': 3, 'Borrowed Eyes': 3 }, own: ['The Eye Left Open', 'The Blind Room'], key: 'Eyes on Every Wall', last: 'Eyes Down' },
  Time: { ups: { 'It Hasn\'t Landed Yet': 3, 'Keep It for Later': 3, 'All at Once': 4, 'Too Late': 4 }, own: ['The Same Wound', 'Tomorrow\'s Strength'], key: 'The River\'s Bed', last: 'Between Two Seconds' },
  Stone: { ups: UPS.Stone, own: ['Ride the Ground', 'A House with No Doors'], key: 'The Field Obeys', last: 'Down Is Where I Say' },
  Steel: { ups: UPS.Steel, own: ['Drop Them', 'Chained Together'], key: 'The Armour Stands Up', last: 'Every Blade Is Water' },
  Paper: { ups: UPS.Paper, own: ['The Paper House', 'Struck Through'], key: 'The Library at War', last: 'Write One True Thing' },
  Air: { ups: UPS.Air, own: ['Updraft', 'Swallow the Fire'], key: 'Weather', last: 'No Sound at All' },
  Flesh: { ups: UPS.Flesh, own: ['One Blood', 'WITHER'], key: 'Storey High', last: 'DIE' },
  Mind: { ups: UPS.Mind, own: ['The Wrong Face', 'Never Met Them'], key: 'Come and Dream with Me', last: 'That Was Never Them' },
  Heart: { ups: UPS.Heart, own: ['Swear It', 'Every Door at Once'], key: 'The Whole Room Loves You', last: 'Nobody Wants This' },
  Soul: { ups: UPS.Soul, own: ['A Fair Offer', 'One Fire'], key: 'Out of the Body', last: 'The Bill' } }[ART], RED = ['Stone', 'Steel', 'Paper', 'Air'].includes(ART), DUO = !!UPS[ART] && !RED;
const ups = Object.keys(ARTS.ups).filter(n => ARTS.ups[n] <= T), key = ups.concat(ARTS.key), xU = ups.reduce((n, a) => n + ARTS.ups[a] + 2, 1), xK = xU + 14 + (ART === 'Space' ? 0 : 1);
let V = { none: { xp: xU }, elsewhere: { xp: xU, rest: 1 }, upgrades: { xp: xU, arts: ups } };
ups.forEach(n => { V[n] = { xp: xU, arts: [n] }; });
ARTS.own.forEach(n => { V[n] = { xp: xU + 10, arts: ups.concat(n) }; });
if (ART === 'Space') Object.assign(V, { 'Heart in Hand': { xp: 19, words: ['Flesh'], arts: ['Heart in Hand'] }, 'Flesh alone': { xp: 19, words: ['Flesh'] } });
if (ART === 'Self') Object.assign(V, { 'Yesterday\'s Sword': { xp: xU, words: ['Time'], arts: ['Yesterday\'s Sword'] }, 'Time alone': { xp: xU, words: ['Time'] } });
if (ART === 'Stone') Object.assign(V, { 'Siege Works': { xp: xU, words: ['Steel'], arts: ['Siege Works'] }, 'Steel alone': { xp: xU, words: ['Steel'] } });
if (ART === 'Paper') Object.assign(V, { 'Burning Letter': { xp: xU, words: ['Air'], arts: ['Burning Letter'] }, 'Air alone': { xp: xU, words: ['Air'] } });
if (ART === 'Flesh') Object.assign(V, { 'Get Up': { xp: xU, words: ['Soul'], arts: ['Get Up'] }, 'Soul alone': { xp: xU, words: ['Soul'] } });
if (ART === 'Air') Object.assign(V, { 'Wall of Flame': { xp: xU, words: ['Stone'], arts: ['Wall of Flame'] }, 'Stone alone': { xp: xU, words: ['Stone'] } });
if (ART === 'Stone') Object.assign(V, { 'The Drain': { xp: xU, words: ['Space'], road: 'White', arts: ['The Drain'] }, 'Space alone': { xp: xU, words: ['Space'], road: 'White' } });
if (ART === 'Flesh') Object.assign(V, { 'Grasping Hands': { xp: xU, words: ['Stone'], road: 'Red', arts: ['Grasping Hands'] }, 'Stone alone': { xp: xU, words: ['Stone'], road: 'Red' } });
if (T >= 4) Object.assign(V, { ['none, ' + xK + ' XP']: { xp: xK }, ['elsewhere, ' + xK + ' XP']: { xp: xK, rest: 1 }, keystone: { xp: xK, arts: key } });
if (T >= 5) Object.assign(V, { 'the last secret': { xp: xK, arts: key.concat(ARTS.last) }, 'the last secret, always': { xp: xK, arts: key.concat(ARTS.last), always: 1 } });
if (ART !== 'Space') delete V['the last secret, always'];
Object.keys(V).forEach(k => { if (process.env.ONLY && !process.env.ONLY.split('|').some(o => k.includes(o))) delete V[k]; });
function served(js) {
  const swap = (a, b) => { if (js.split(a).length !== 2) throw new Error('art-fights.js: play.js no longer has "' + a + '" once'); js = js.replace(a, b); };
  swap('RNG.queue.shift() : Math.random()', 'RNG.queue.shift() : window.__dice()');
  swap('G.round += 1;', "G.round += 1; if (G.round > 60) { G.over = 'stuck'; break; }");
  swap('function render() {', 'function render() { if (G && !G.over && window.__fast) return;');
  swap('if (shy.length > 1 && ', 'if (window.__always && fs.length > 1 || shy.length > 1 && ');
  if (process.env.LIT) swap('function haloLit(u, n) { return u.side === "pc" && u.halo >= n; }', 'function haloLit(u, n) { return u.side === "pc"; }');
  return js;
}
const dice = () => { let a = 1; window.__seed = x => { a = x | 0; }; window.__dice = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); if (/assets\/play\.js$/.test(p)) return s.end(served(fs.readFileSync(p, 'utf8'))); fs.createReadStream(p).pipe(s); }).listen(0, async () => {
  const b = await chromium.launch(), base = 'http://localhost:' + srv.address().port, errs = [];
  // the heroes, in ten different makes
  const c = await b.newPage(); await c.addInitScript(dice); await c.goto(base + '/rules/creator/');
  const made = await c.evaluate(({ V, T, XP, CORE, ALL, CROWD, ART, RED, DUO }) => {
    const K = KSBDCreator; Math.random = window.__dice; const out = [];
    const start = (i, name, xp) => { K.use(K.blank()); K.template(K.templates[i]); Object.assign(K.S, { name, tier: T, xpEarned: xp }); K.normalize(); };
    for (let m = 0; m < 10; m++) {
      const mates = [0, 1, 3].map((i, k) => { window.__seed(m * 100 + i); start(CROWD ? 2 : i, 'Mate ' + k, XP); if (CROWD) { K.S.discipline = 'Juggernaut'; K.S.abilities = {}; K.normalize(); } K.spend(); if (CROWD && K.disc().name !== 'Juggernaut') throw new Error('no Juggernaut'); return K.snapshot(); }), white = {};
      Object.keys(V).forEach(n => {
        const v = V[n]; window.__seed(m * 100 + 77); start(4, 'White', CORE); if (RED || DUO) { K.S.discipline = RED ? 'Red Hand' : 'Word-Smith'; K.S.abilities = {}; K.S.words = []; K.normalize(); } K.S.form = RED ? 'art:Red' : DUO ? 'art:Red-White' : 'art:White'; [ART, 'Cut', 'Bind', 'Turn', 'Shape', 'Open'].forEach(w => { if (!K.knows(w)) K.S.words.push(w); }); K.normalize();
        // the core: what "Spend it all for me" buys without the art
        const arts = K.D.art.arts, cr = K.D.art.crossings; K.D.art.arts = {}; K.D.art.crossings = []; K.spend();
        if (v.rest) { K.S.xpEarned = CORE + v.xp; K.spend(); } K.D.art.arts = arts; K.D.art.crossings = cr;
        K.S.xpEarned = XP; if (v.words) { if (ART === 'Space' || v.road) K.S.artRoads = { [v.road || 'Red-White']: { road: 'Sign a contract' } }; K.S.words.push(...v.words); }
        // the loadout: the new abilities, then the subject's spells, so that the upgrades get used
        const act = (v.arts || []).filter(a => K.artNode(a).type !== 'Upgrade'); K.S.arts = (v.arts || []).slice(); K.S.loadout = act.map(a => 'x:' + a).concat(['Cut', 'Bind', 'Open', 'Shape', 'Turn'].filter(v => ART !== 'Space' || v !== 'Shape').map(v => 's:' + v + '|' + ART), ALL ? K.S.loadout : []).filter((x, i, l) => l.indexOf(x) === i).slice(0, K.maxLoadout); K.normalize();
        const lost = (v.arts || []).filter(a => !K.S.arts.includes(a)); if (lost.length) throw new Error(n + ' lost ' + lost); white[n] = K.snapshot();
        white[n].left = K.xpLeft();
      });
      out.push({ mates, white });
    }
    return out;
  }, { V, T, XP, CORE, ART, RED, DUO, ALL: !!process.env.ALL, CROWD: !!process.env.CROWD }); await c.close();
  if (process.env.V) Object.keys(V).forEach(n => console.log(n, made[0].white[n].left, made[0].white[n].loadout.join(', ')));
  const res = {}, todo = []; Object.keys(V).forEach(n => { res[n] = []; }); for (let i = 0; i < N; i++) Object.keys(V).forEach(n => todo.push([n, i]));
  await Promise.all(Array.from({ length: JOBS }, async () => {
    const p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(dice); await p.goto(base + '/rules/play/'); await p.evaluate(() => { window.__fast = true; Math.random = window.__dice; localStorage.setItem('ksbd-play-map3d', 'off'); });
    while (todo.length) {
      const [n, i] = todo.shift(), m = made[i % 10], heroes = [m.white[n]].concat(SOLO ? [] : m.mates);
      const r = await p.evaluate(async ({ heroes, LVL, T, seed, always, HALO }) => {
        window.__always = always; window.__seed(seed); const roster = {}, party = {}; heroes.forEach((h, k) => { h.id = 'h' + k; roster[h.id] = h; party['c:' + h.id] = 'ai'; });
        localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(roster)); const K = KSBDPlay; K.ui.setup.party = party; K.ui.setup.mode = heroes.length === 1 ? 'solo' : 'party';
        const foes = K.fights.roll(LVL, { n: heroes.length, T }); K.ui.setup.fb = { foes, map: '', lvl: LVL, id: '', name: '' }; window.__seed(seed + 5); K.setup({ party, enc: 'fb', ask: false, speed: 0, halo: Object.fromEntries(Object.keys(party).map(k => [k, HALO])) });
        const t0 = Date.now(); while (!K.state().over && Date.now() - t0 < 30000) await new Promise(r => setTimeout(r, 4));
        const G = K.state(), pcs = G.units.filter(u => u.side === 'pc' && /^c:h/.test(u.key || '')); return { win: G.over === 'win', over: G.over || 'time', rounds: G.round, foes: G.units.filter(u => u.side !== 'pc').length, hp: pcs.reduce((s, u) => s + Math.max(0, u.HP) / u.maxHP, 0) / pcs.length, log: G.log.map(l => l.text || l.t || l.html || '').join('\n') };
      }, { heroes, LVL, T, HALO, seed: Math.imul(SEED * 100000 + i, 2654435761) | 0, always: !!V[n].always });
      r.i = i; r.used = (V[n].arts || []).filter(a => r.log.includes(a)); delete r.log; res[n].push(r);
    }
  }));
  console.log(ART + ', Tier ' + T + ', ' + (SOLO ? 'alone' : 'party of four') + ', ' + LVL + ', ' + N + ' fights each, Halo ' + HALO + ' to start');
  Object.keys(res).forEach(n => { const a = res[n], pc = f => Math.round(100 * a.reduce((s, r) => s + f(r), 0) / a.length), u = {}; a.forEach(r => r.used.forEach(x => { u[x] = (u[x] || 0) + 1; }));
    console.log(n.padEnd(24), String(pc(r => +r.win)).padStart(3) + '% won,', String(pc(r => r.hp)).padStart(3) + '% HP left,', (a.reduce((s, r) => s + r.rounds, 0) / a.length).toFixed(1), 'rounds', a.filter(r => !/win|lose/.test(r.over)).length || '', Object.keys(u).map(x => x + ' ' + u[x]).join(', ')); });
  errs.slice(0, 3).forEach(e => console.log('page error: ' + e)); await b.close(); srv.close(); process.exit(0);
});
