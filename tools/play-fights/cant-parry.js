// You can't parry a lie (combat.md): sorcery can't be clashed or parried, on either side, except by sorcerers
// and by the few abilities that name it.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/cant-parry.js /tmp/site [part of a check's name]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], only = process.argv[3];
function fights() {
  const K = KSBDPlay, X = K._t, T = {};
  // o: disc, path, abil, tals, foe (a compendium key: "nand" fights with fire, "canallan" doesn't), F
  const mk = o => {
    const h = { id: 'a', name: 'Ann', perks: 1, tier: 3, T: 3, path: o.path || 'Edge', pathGuard: 0, disc: o.disc || 'Duellist', origin: 'Human', race: [], races: 1, keyless: 1, Def: 9, HP: 60, armor: 0, guard: 3, edge: 0, hit: 0, F: 9, halo: 0, vigmax: 6, reach: 0, will: o.path === 'Art', implement: 'Bell', words: ['Self'], form: o.form || '', formText: '', formMore: [], abil: o.abil || [], loadout: o.abil || [], up: o.up || {}, ups: o.up || {}, atags: ['Bladed'], gear: 'Sword (Medium)', sig: o.sig || '', custom: true, pierce: 0, sigSlot: o.sig ? 'Strike' : '', conv: '', convText: '', plan: null };
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ a: h })); K.heroes['c:a'] = h; K.setup({ party: { 'c:a': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0, soloTune: { hp: 0, flame: 2 } });
    const G = K.state(); G.token = {}; X.rng.queue.length = 0; const u = G.units.find(x => x.key === 'c:a'), f = G.units.filter(x => x.side === 'foe');
    f.forEach((x, i) => { if (i) x.gone = true; }); Object.assign(f[0], { key: o.foe || 'canallan', kind: 'elite', T: 3, HP: 200, maxHP: 200, Def: 9, armor: 0, F: 9, bodies: 1, intReady: true });
    G.enc.Z.forEach(z => { z.feats = []; }); X.setCell(u, 0); X.setCell(f[0], 0); X.startTurn(u); u.F = 9; u.intReady = true; G.turn = X.newTurnCtx(f[0], 2); G.round = 1; G.log = [];
    const c = { G, u, f: f[0], log: () => G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n'), dice: n => { X.rng.queue.length = 0; for (let i = 0; i < 80; i++) X.rng.queue.push(n || 0.72); } };
    c.opts = (kind, x) => X.reactionOptions(c.f, c.u, kind || 'strike', Object.assign({ wager: 4 }, x)).map(q => q.id === 'gint' ? q.c.src : q.id);
    return c;
  };
  const MAGE = 'nand', BLADE = 'canallan';
  T['a fighter can clash a blade, not black flame'] = async () => { const a = mk({ foe: BLADE }).opts(), b = mk({ foe: MAGE }).opts(); return a.includes('clash') && !b.includes('clash') || [a, b]; };
  T['the Art Path can still clash it'] = async () => { const a = mk({ foe: MAGE, path: 'Art', disc: 'White Hand' }).opts(); return a.includes('clash') || a; };
  T['a fighter who learned the Art as well can\'t'] = async () => { const a = mk({ foe: MAGE, abil: ['Fold Aside'] }).opts(); return !a.includes('clash') || a; };
  T['foes can\'t clash a hero\'s spell, only their sword'] = async () => { const c = mk({ path: 'Art', disc: 'White Hand', abil: ['Blink Strike'] }), m = o => X.foeMayClash(c.u, c.f, 'strike', o); return m({ wager: 3 }) && !m({ wager: 3, gname: 'Blink Strike' }) && !m({ wager: 3, label: 'Blink Strike' }) && !m({ wager: 3, art: true }) || [m({}), m({ gname: 'Blink Strike' })]; };
  T['an enemy sorcerer can'] = async () => { const c = mk({ foe: MAGE, path: 'Art', disc: 'White Hand', abil: ['Blink Strike'] }); return X.foeMayClash(c.u, c.f, 'strike', { wager: 3, gname: 'Blink Strike' }); };
  T['a Word-Smith\'s Signature is sorcery, a Cutter\'s isn\'t'] = async () => { const a = mk({ path: 'Art', disc: 'Word-Smith', sig: 'The Great Word' }), b = mk({ disc: 'Cutter', sig: 'Something' }); return X.sorceryBy(a.u, 'strike', { label: 'The Great Word' }) && !X.sorceryBy(a.u, 'strike', { label: 'Strike' }) && !X.sorceryBy(b.u, 'strike', { label: 'Something' }); };
  T['which interrupts work on it'] = async () => {
    const c = mk({}), is = n => { const u = mk({ abil: [n] }).u, g = (u.gints || []).find(x => x.src === n); return g ? X.onSorcery(g) : 'none'; };
    const no = ['Parry', 'Swat Flies', 'Contradiction', 'Drunken Stagger', 'Turn the Point', 'Hold!', 'Turn All Edges', 'Gone by Morning', 'Outside the Moment', 'Cut the Arrow'].map(n => [n, is(n)]).filter(x => x[1] !== false);
    const yes = ['Cut the Spell', 'Turn the Word', 'Grit Teeth', 'Slip Away', 'Fold Aside', 'Lovely Lie', 'Foreseen', 'Every Step Followed'].map(n => [n, is(n)]).filter(x => x[1] !== true);
    return !!c && !no.length && !yes.length || [no, yes];
  };
  T['Cut the Spell answers sorcery aimed at you'] = async () => { const a = mk({ foe: MAGE, abil: ['Cut the Spell'] }).opts(), b = mk({ foe: BLADE, abil: ['Cut the Spell'] }).opts(), g = mk({ foe: MAGE, abil: ['Cut the Spell'] }).opts('gambit', { move: 'Black Magic', spell: 3 }); return a.includes('Cut the Spell') && !b.includes('Cut the Spell') && g.includes('Cut the Spell') || [a, b, g]; };
  T['Cut the Spell really stops it'] = async () => { const c = mk({ foe: MAGE, abil: ['Cut the Spell'] }); c.dice(); c.f.F = 5; const r = await X.reactions(c.f, c.u, 'strike', { wager: 5 }); return r.clashDone && c.u.HP === c.u.maxHP && /Clash of wills/.test(c.log()) || [r, c.log()]; };
  T['Rooted Mountain stops a shove, not a spell'] = async () => { const f = async n => { const c = mk({ disc: 'The Master', path: 'Breath' }); c.u.halo = 3; c.dice(0.95); let hit = 0; await X.gambit(c.f, c.u, 3, n, () => { hit = 1; }); return hit; }; const r = [await f('Shove'), await f('Black Magic')]; return r.join() === '0,1' || r; };
  T['Perfect Counter doesn\'t answer it'] = async () => { const f = async foe => { const c = mk({ foe }); c.u.counterW = 4; c.dice(); return (await X.reactions(c.f, c.u, 'strike', { wager: 3 })).miss; }; const r = [await f(BLADE), await f(MAGE)]; return r[0] === true && !r[1] || r; };
  T['the log says so, once a fight'] = async () => { const c = mk({ foe: MAGE }); await X.reactions(c.f, c.u, 'strike', { wager: 3 }); await X.reactions(c.f, c.u, 'strike', { wager: 3 }); return (c.log().match(/is sorcery/g) || []).length === 1 || c.log(); };
  T['a Press is never sorcery'] = async () => { const c = mk({ foe: MAGE }); return !X.sorceryBy(c.f, 'press', {}); };
  return T;
}
(async () => {
  const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage(); let n = 0, bad = 0;
  p.on('pageerror', e => { bad++; console.log('page error: ' + e.message); });
  await p.goto('http://localhost:' + srv.address().port + '/rules/play/'); await p.evaluate(() => { window.KSBD_DIE = 3; }); await p.evaluate('window.LIB=(' + fights + ')()');
  for (const t of await p.evaluate(() => Object.keys(LIB))) {
    if (only && !t.includes(only)) continue; n++;
    const r = await p.evaluate(async t => { try { const v = await LIB[t](); return v === true ? '' : 'got ' + JSON.stringify(v); } catch (e) { return 'threw ' + e.stack.split('\n').slice(0, 3).join(' | '); } }, t);
    if (r) { bad++; console.log('FAIL ' + t + ': ' + r.slice(0, 900)); }
  }
  console.log((n - bad) + ' of ' + n + ' checks passed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
