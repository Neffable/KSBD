// Implements, where a second colour comes from, a vatra's second Will and Taboo, and Turn Back the Hour:
// the character builder first, then the app's fights with fixed dice.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/art-lore.js /tmp/site [part of a check's name]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], only = process.argv[3];
function builder() {
  const K = KSBDCreator, T = {};
  const mk = (disc, o) => { const B = K.blank(); Object.assign(B, { name: 'Vey', tier: 3, xpEarned: 60, origin: 'Human', people: '', path: 'Art', discipline: disc }, o || {}); K.use(B); K.normalize(); return K.S; };
  const xp = f => { const a = K.xpLeft(); f(); K.normalize(); return a - K.xpLeft(); };
  T['the page has four implements and three roads'] = () => K.D.art.implements.map(x => x.name).join() === 'Bell,Charm,Mirror,Sword' && K.D.art.roads.map(r => r.name + ' ' + r.xp).join() === 'Sign a contract 0,Eat devil flesh 0,Learn it the hard way 6' || K.D.art.roads;
  T['a second colour needs a road first'] = () => { const S = mk('White Hand', { words: ['Self'] }); const w = K.wordGate('Stone'), h = K.wordGate('Space'); S.artRoads.Red = { road: 'Sign a contract' }; return /First pick where your Red Art/.test(w) && !h && !K.wordGate('Stone') || [w, h, K.wordGate('Stone')]; };
  T['a contract is free, the hard way is 6 XP, the next Word of that colour is 3'] = () => {
    const f = r => { const S = mk('White Hand', { words: ['Self'] }); S.artRoads.Red = { road: r }; return [xp(() => S.words.push('Stone')), xp(() => S.words.push('Steel'))]; };
    const r = [f('Sign a contract'), f('Eat devil flesh'), f('Learn it the hard way')].join(); return r === '0,3,0,3,6,3' || r;
  };
  T['a devil pays 3 XP and needs no road'] = () => { const S = mk('White Hand', { origin: 'Devil', words: ['Self'] }); const w = K.wordGate('Stone'), c = xp(() => S.words.push('Stone')); return !w && c === 3 || [w, c]; };
  T['a vatra saved before the roads keeps the 3 XP they paid'] = () => { const S = JSON.parse(JSON.stringify(mk('White Hand', { words: ['Self'] }))); S.words = ['Self', 'Stone']; delete S.artRoads; delete S.implement; K.use(K.fromSaved(S)); K.normalize(); const c = 60 - K.xpLeft(); return K.knows('Stone') && c === 3 && !!K.S.artRoads.Red.old && !K.S.oldVatra || [K.S.words, c, K.S.artRoads]; };
  T['Turn Back the Hour needs Unmake, Time and a Red subject, all deepened'] = () => {
    const w = K.D.art.workings.find(x => /Turn Back/.test(x.name)); const f = (deep, arts) => { const S = mk('White Hand', { tier: 5, xpEarned: 150, words: ['Time', 'Unmake', 'Stone', 'Cut'], deep, arts: arts || [], artRoads: { Red: { road: 'Sign a contract' } } }); S.workings = [w.name]; K.normalize(); return K.S.workings.length; };
    // Time and Stone have arts of their own: the first ability of each counts as deepening it
    const own = ["It Hasn't Landed Yet"], both = own.concat('It Stays Standing'), r = [f(['Unmake'], both), f(['Unmake'], own), f([], both)];
    return r.join() === '1,0,0' || [w, r];
  };
  T['the implement and the words reach the app'] = () => { mk('White Hand', { words: ['Self'], implement: 'Bell' }); K.render(); const s = K.snapshot(); return s.implement === 'Bell' && !s.keyed && s.will || [s.implement, s.keyed, s.will]; };
  T['the ready-made Art character has an implement'] = () => K.templates.filter(t => t.path === 'Art').every(t => { K.use(K.blank()); K.template(t); K.normalize(); return !!K.S.implement; });
  T['nothing on the page says "Will die"'] = () => { mk('White Hand', { words: ['Self'] }); K.render(); return !/Will die/.test(document.body.innerHTML); };
  return T;
}
function fights() {
  const K = KSBDPlay, X = K._t, T = {};
  // o: disc, implement, keyed, words, armed, abil, foe
  const mk = o => {
    const h = { id: 'a', name: 'Ann', perks: 1, tier: 3, T: 3, path: 'Art', pathGuard: 0, disc: o.disc || 'White Hand', origin: 'Human', race: [], races: 1, keyless: 1, Def: 9, HP: 40, armor: 0, guard: 3, edge: 0, hit: 0, F: 6, halo: 0, vigmax: 6, reach: 0, will: true, implement: o.implement === undefined ? 'Bell' : o.implement, keyed: !!o.keyed, words: o.words || ['Self'], form: '', formText: '', formMore: [], abil: o.abil || [], loadout: o.lo || [], atags: o.atags || [], gear: o.gear || 'Unarmed', sig: '', custom: true, pierce: 0, sigGeneric: true, conv: '', convText: '', plan: o.plan || null };
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ a: Object.assign({ tier: 3 }, h) })); K.heroes['c:a'] = h; K.setup({ party: { 'c:a': 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0, soloTune: { hp: 0, flame: 2 } });
    const G = K.state(); G.token = {}; X.rng.queue.length = 0; const u = G.units.find(x => x.key === 'c:a'), f = G.units.filter(x => x.side === 'foe');
    f.forEach((x, i) => { if (i) x.gone = true; }); Object.assign(f[0], { HP: 200, maxHP: 200, Def: 9, armor: 0, F: 4, bodies: 1 });
    G.enc.Z.forEach(z => { z.feats = []; }); X.setCell(u, 0); X.setCell(f[0], 0); X.startTurn(u); u.F = 9; G.turn = X.newTurnCtx(u, 2); G.round = 1; G.log = [];
    return { G, u, f: f[0], log: () => G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n'), dice: () => { X.rng.queue.length = 0; for (let i = 0; i < 60; i++) X.rng.queue.push(0.72); } };
  };
  const net = c => X.boons(c.u, c.f, 'strike', { preview: true, gname: 'Blink Strike' });
  T['a vatra has two Will, spent one at a time, and both rise'] = async () => { const c = mk({ words: ['Self', 'Stone'] }); c.u.will = 4; c.u.will2 = 3; const a = X.spendWill(c.u), b = [c.u.will, c.u.will2].join(), d = X.spendWill(c.u); const e = [c.u.will, c.u.will2].join(); X.startTurn(c.u); const g = [c.u.will, c.u.will2].join(); return a === 4 && b === '3,1' && d === 3 && e === '1,1' && g === '2,2' || [a, b, d, e, g]; };
  T['one colour, or a third, adds none'] = async () => { const a = mk({ words: ['Self', 'Space'] }).u, b = mk({ words: ['Self', 'Stone', 'Mind'] }).u; return !a.will2 && !!b.will2 && b.will3 === undefined; };
  T['Taboo: the first time both colours are used, once a fight'] = async () => {
    const c = mk({ words: ['Self', 'Stone'] }), F = c.f.F; X.usedColour(c.u, 'Blink Strike'); const a = c.f.F; X.usedColour(c.u, 'Stone Fist'); const b = c.f.F; X.usedColour(c.u, 'Blink Strike'); X.usedColour(c.u, 'Stone Fist');
    return a === F && b === F + 2 && c.f.F === b && /Taboo/.test(c.log()) || [F, a, b, c.f.F];
  };
  T['Taboo comes from really using them'] = async () => {
    const c = mk({ words: ['Self', 'Stone'], lo: ['Blink Strike', 'Stone Fist'] }), r = [];
    for (const n of ['Blink Strike', 'Stone Fist']) { const a = X.action('own:' + n) ? 'own:' + n : n; c.G.turn = X.newTurnCtx(c.u, 2); c.G.token = null; c.u.F = 9; c.dice(); r.push(X.action(a).avail(c.u, c.f)); await X.aiDo(c.u, a, c.f, { wager: 3 }); }
    return /Taboo, once a fight/.test(c.log()) || [r, c.log()];
  };
  T['only a vatra has a Taboo'] = async () => { const c = mk({}); X.usedColour(c.u, 'Blink Strike'); X.usedColour(c.u, 'Stone Fist'); return !/Taboo/.test(c.log()); };
  T['Disarmed without a weapon: the implement goes, with a curse and no Will'] = async () => {
    const c = mk({}); c.u.will = 4; const a = net(c).net; X.disarm(c.u, c.f); const b = net(c).net, w = c.u.will, s = X.spendWill(c.u); X.startTurn(c.u); const m = X.action('weapon') || X.actionById('weapon');
    return b === a - 1 && w === 0 && s === 0 && !!c.u.st.Disarmed && /loses their implement/.test(c.log()) || [a, b, w, s, c.log()];
  };
  T['getting it back gives the Will back'] = async () => { const c = mk({}); c.u.will = 4; X.disarm(c.u, c.f); const none = c.u.will; X.clearStatus(c.u, 'Disarmed'); return none === 0 && c.u.will === 4 || [none, c.u.will]; };
  T['with a weapon in hand, the weapon goes first'] = async () => { const c = mk({ gear: 'Sword (Medium)', atags: ['Bladed'] }); c.u.will = 3; X.disarm(c.u, c.f); return !!c.u.st.Disarmed && c.u.will === 3 && !/implement/.test(c.log()) || [c.u.will, c.log()]; };
  T['a sword that is both goes at once'] = async () => { const c = mk({ implement: 'Sword', gear: 'Sword (Medium)', atags: ['Bladed'] }); c.u.will = 3; X.disarm(c.u, c.f); return c.u.will === 0 || c.u.will; };
  T['a Key holder needs none'] = async () => { const c = mk({ keyed: true }); c.u.will = 3; X.disarm(c.u, c.f); return !c.u.st.Disarmed && c.u.will === 3; };
  T['words saved as "Will die" still give their talents'] = async () => { const old = 'Once a fight, a Word that uses your Will die doesn\'t lower it', h = X.plainWords({ text: old, more: 'The die then drops to 1, as when you spend it.' }); return h.text === 'Once a fight, a Word that uses your Will doesn\'t lower it' && /^Your Will then/.test(h.more) || h; };
  return T;
}
(async () => {
  const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
  const b = await chromium.launch(); let n = 0, bad = 0;
  for (const [where, tests] of [['/rules/creator/', builder], ['/rules/play/', fights]]) {
    const p = await b.newPage(); p.on('pageerror', e => { bad++; console.log('page error: ' + e.message); });
    await p.goto('http://localhost:' + srv.address().port + where); await p.evaluate(() => { window.KSBD_DIE = 3; }); await p.evaluate('window.LIB=(' + tests + ')()');
    for (const t of await p.evaluate(() => Object.keys(LIB))) {
      if (only && !t.includes(only)) continue; n++;
      const r = await p.evaluate(async t => { try { const v = await LIB[t](); return v === true ? '' : 'got ' + JSON.stringify(v); } catch (e) { return 'threw ' + e.stack.split('\n').slice(0, 3).join(' | '); } }, t);
      if (r) { bad++; console.log('FAIL ' + t + ': ' + r); }
    }
    await p.close();
  }
  console.log((n - bad) + ' of ' + n + ' checks passed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
