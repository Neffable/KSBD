// The bench the fixed-dice checks share (upgrades.js, relics.js): one page, a
// made-up creator character carrying just the abilities under test, one or two
// foes, and the dice of your choice. Each check is a function that returns true.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
module.exports = function (tests, root, only) {
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);

(async () => {
  const b = await chromium.launch(), pg = await b.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await pg.goto('http://localhost:' + srv.address().port + '/rules/play/');
  // every damage die comes up 3, so 3 Flame is 3 damage and the checks can count on it (damage.js turns this off)
  await pg.evaluate(() => { window.KSBD_DIE = 3; });
  await pg.evaluate('window.LIB=(' + tests.toString() + ')((' + kit.toString() + ')())');
  const names = await pg.evaluate(() => Object.keys(LIB)); let bad = 0, n = 0;
  for (const t of names) {
    if (only && !t.includes(only)) continue;
    n++;
    const r = await pg.evaluate(async t => { try { const v = await LIB[t](); return v === true ? '' : 'got ' + JSON.stringify(v) + '\n' + KSBDPlay.state().log.map(l => '   ' + l.html.replace(/<[^>]+>/g, '')).join('\n'); } catch (e) { return 'threw ' + e.stack.split('\n').slice(0, 4).join(' | '); } }, t);
    if (r) { bad++; console.log('FAIL ' + t + ': ' + r); }
  }
  errs.forEach(e => console.log('page error: ' + e));
  console.log((n - bad) + ' of ' + n + ' checks passed');
  await b.close(); srv.close(); process.exit(bad || errs.length ? 1 : 0);
})();
};

// everything below runs in the page
function kit() {
  const K = window.KSBDPlay, X = K._t, HIT = 0.72, CRIT = 0.999, MISS = 0;
  // o: abil, form, loadout, atags, T, F, at (band of the foe), foe (key), two (a second foe), ally, turn,
  // clan (the Shadow Arts), burden (dots of wealth), gave (what Twenty Five Purities took), wealth (dots of Resources), might (dots), relic, resonant, noKit, old (saved while keystones added to the Form), forms (root Forms it knows), alts (the Forms it can change to, with their numbers), tal: { ability: [talent or mastery texts it has] },
  // plan: the list of the creator's turn plan the passives arrive in ("once", "opening")
  const GREW = { "Sword Hand": [3, "Carved Edge"], "Two-Point Blow": [3, "Across a Crowded Room"], "Conservation of Life": [3, "Your Own Life Too"], "Twin Soul Form": [3, "Both Souls Strike"], "Soul for Tinder": [3, "Nothing Left but Fire"], "A Few Serious Blows": [3, "One for Each of You"], "Part Flesh": [2, "To the Bone"], "Long Legs": [2, "Longer Than They Look"], "Is That All?": [2, "Kick Their Pride"], "Headbutt": [2, "Through the Temple Wall"], "Callused Scalp": [3, "Swords Break on It"], "One Finger": [2, "Clear Across the Square"], "Hot to Touch": [3, "Burned Knuckles"], "High Ground Always": [3, "Straight Down"], "Descend": [2, "Where the Snow Is Thin"], "Quick Shot": [2, "Already Drawn"], "Peregrine's Eye": [2, "The Falcon Stoops"], "Spinning Ward": [2, "Answered in Steel"], "Ride the Blade": [3, "Above Them All"], "Set the Bone": [3, "Every Bone"], "Cripple the Arm": [3, "And the Leg"], "Lend the Skin": [4, "Thrown Like a Cloak"], "Glittering Guard": [3, "A Wall of Gems"], "Blood Price": [2, "Cheap Blood"], "Red Mouth": [3, "Drink Past Full"], "The Bite": [3, "Worry the Wound"], "Pistol-Whip": [2, "Ringing Ears"], "Turn Them Round": [2, "Off Their Feet"], "Sick to the Stomach": [3, "It Spreads"], "Ram": [3, "Two at Once"], "Nothing Got In": [2, "Too Small to Count"], "They See It Too": [3, "Both Sides of the Glass"], "Moth Step": [2, "Fall Like a Lamp"], "Wasp's Brand": [2, "Two in the Nest"], "Panther Silence": [2, "Gone Again"], "Fox Whisper": [2, "Come Closer"]};
  function mk(o) {
    const list = [].concat(o.abil || []), lo = [].concat(o.lo || []);
    // what used to come free at a later Tier is an ability of its own now: whoever is that Tier has bought it, unless a test says `bare`
    if (!o.bare) {
      list.concat(lo, o.form || []).forEach(n => { const g = (GREW[n] || []); if ((o.T || 2) >= g[0] && !list.includes(g[1])) list.push(g[1]); });
      if (o.form === 'Clan Initiate') ['The Habit Deepens', 'Nothing Else Left'].forEach((n, i) => { if ((o.T || 2) >= 3 + 2 * i) list.push(n); });
    }
    const h = (id, ab, lod, form) => ({ id, perks: 1, name: id, tier: o.T || 2, path: 'Breath', pathGuard: 1, disc: o.disc || 'Test', origin: 'Human', race: o.race || [], races: 1, keyless: o.old ? 0 : 1, Def: 9, HP: 40, armor: o.armor || 0, guard: 4, edge: 4, hit: 0, F: 3, halo: 0, vigmax: 6, reach: o.reach || 0, will: false, feintCost: 2, atags: o.atags || ['Unarmed'], gear: o.gear || 'Fists', form: form || '', forms: o.forms || [], alts: id === 'Ann' ? o.alts || [] : [], none: id === 'Ann' ? o.none || null : null, abil: ab.concat(lod), loadout: lod, sig: 'Big Hit', sigText: '', sigSlot: 'Strike', plan: null, attrs: o.might ? { Might: o.might } : {} });
    const plan = o.tal || o.plan ? { [o.plan || 'always']: list.map(name => ({ name, text: ((o.tal || {})[name] || []).join('. ') })), actions: lo.map(name => ({ name, text: ((o.tal || {})[name] || []).join('. ') })) } : null;
    const r = { a: Object.assign(h('Ann', list, lo, o.form), { burden: o.burden || 0, wealth: o.wealth || 0, gave: o.gave || [], clan: o.clan || '', words: o.words || [], relic: o.relic || '', resonant: !!o.resonant, noKit: !!o.noKit, plan }) }, party = { 'c:a': 'ai' };
    if (o.ally) { r.b = h('Bob', [], [], ''); party['c:b'] = 'ai'; }
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(r));
    // the page reads the roster as it loads, so put the heroes in directly
    Object.keys(r).forEach(k => { const c = r[k]; K.heroes['c:' + k] = Object.assign({}, c, { T: c.tier, will: false, custom: true, pierce: 0, sigGeneric: true, conv: '', convText: '' }); });
    K.setup({ party, enc: 'bridge', ask: false, speed: 0, wounds: o.wounds || {}, tier: 0, soloTune: { hp: 0, flame: 2 } });
    const G = K.state(); G.token = {};
    X.rng.queue.length = 0;
    const u = G.units.find(x => x.key === 'c:a'), b = G.units.find(x => x.key === 'c:b');
    const foes = G.units.filter(x => x.side === 'foe');
    foes.forEach((f, i) => { if (i > (o.two ? 1 : 0)) f.gone = true; });
    const mkf = (f, key) => { f.def = Object.assign({}, K.foes[key || 'canallan']); f.key = key || 'canallan'; f.name = 'Foe ' + f.id; f.def.concealed = false; f.kind = f.def.kind; f.T = o.fT || 2; f.Def = 9; f.armor = o.fArm || 0; f.guard = 3; f.edge = 5; f.hit = 2; f.F = 4; f.reach = 0; f.maxHP = f.HP = 200; f.bodies = f.startBodies = 9; f.thr = 4; f.st = {}; f.atags = o.ftags || ['Bladed']; f.origin = null; f.ledBy = null; f.intReady = false; f.once = {}; };
    mkf(foes[0], o.foe); if (o.two) mkf(foes[1], o.foe2 || o.foe);
    const Z = G.enc.Z; Z.forEach(z => { z.feats = []; });
    X.setCell(u, 0); if (b) X.setCell(b, 0);
    const zoneAt = (from, n) => Z.find(z => { X.setCell(foes[0], z.i); return X.band(u, foes[0]) === n; }).i;
    X.setCell(foes[0], o.at ? zoneAt(0, o.at) : 0);
    if (o.two) X.setCell(foes[1], o.at2 === undefined ? foes[0].pos : (o.at2 ? (() => { const keep = foes[0].pos, z = zoneAt(0, o.at2); X.setCell(foes[0], keep); return z; })() : 0));
    if (o.F !== undefined) u.F = o.F;
    u.everActed = true;
    if (o.turn !== 'foe') { X.startTurn(u); if (o.F !== undefined) u.F = o.F; G.turn = X.newTurnCtx(u, 2); }
    G.round = 1; G.log = [];
    const c = { G, u, b, f: foes[0], g: foes[1], X, K, Z };
    c.q = (...v) => { X.rng.queue.length = 0; v.forEach(x => X.rng.queue.push(x)); };
    c.hit = () => c.q(...Array(40).fill(HIT)); c.crit = () => c.q(...Array(40).fill(CRIT)); c.miss = () => c.q(...Array(40).fill(MISS));
    c.log = () => G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');
    c.has = s => c.log().includes(s);
    // damage a Strike does with these dice
    c.strike = async (w, op, t) => { t = t || c.f; const h0 = t.HP; await X.strike(u, t, w === undefined ? 3 : w, op || {}); return h0 - t.HP; };
    c.foeStrike = async (w, t) => { t = t || u; const h0 = t.HP + t.vig; G.clashRound = G.round + ':' + t.id; const tn = G.turn; G.turn = X.newTurnCtx(c.f, 2); await X.strike(c.f, t, w === undefined ? 3 : w, {}); G.turn = tn; return h0 - t.HP - t.vig; };
    c.run = async (n, op, t) => { const a = X.action('own:' + n) || X.action(n); const why = a.avail(u, t === undefined ? c.f : t); if (why) return 'no: ' + why; await a.run(u, t === undefined ? c.f : t, op || {}); return ''; };
    c.S = (x, s) => !!x.st[s];
    return c;
  }
  // the same Strike with and without an ability: what it adds
  async function diff(o, plain, fn) { const a = mk(o); const x = await fn(a); const b = mk(Object.assign({}, o, plain)); const y = await fn(b); return x - y; }
  return { K, X, mk, diff, HIT, CRIT, MISS };
}
