// Scars (combat.md#scars): what each costs in a fight, taking one when a hero drops, that none comes twice, every
// Discipline forgetting each of its abilities, clearing them, and the character builder's Play tab.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/scars.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
const ATTRS = ['Might', 'Grace', 'Wits', 'Presence', 'Guile', 'Resolve'];
(async () => {
  await new Promise(r => srv.listen(0, r));
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const page = async (url, w, h, roster) => { const p = await (await b.newContext({ viewport: { width: w || 1300, height: h || 850 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(r => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); if (r) localStorage.setItem('ksbd-play-roster-v1', r); }, roster || ''); await p.goto(U + url); return p; };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };

  // ---- the builder's Play tab, and one hero of each Discipline for the fights
  const c = await page('/app/creator/', 420, 900); await c.waitForFunction(() => window.KSBDCreator);
  const table = await c.evaluate(() => KSBDCreator.D.scars); A.equal(table.length, 9);
  await c.evaluate(() => { const K = KSBDCreator; K.template(K.templates[0]); K.S.name = 'Scarred'; K.S.tab = 'play'; K.render(); K.S.play.hp = 0; K.render(); });
  const P = (v, how) => c.locator('[data-v="' + v + '"]').first()[how || 'click']();
  await P('scar'); A.equal(await c.locator('.kc-pscars button').count(), 9); await shot(c, 'builder-pick');
  await P('scarpick:1'); A.deepEqual(await c.evaluate(() => [KSBDCreator.S.play.hp, KSBDCreator.S.play.scar, KSBDCreator.S.play.scars]), [1, true, ['A lost name']]);
  A.match(await c.locator('.kc-pscarred').innerText(), /one Tier lower for Scale/); await shot(c, 'builder-carried');
  await P('newsession'); await c.evaluate(() => { KSBDCreator.S.play.hp = 0; KSBDCreator.render(); }); await P('scar'); A.equal(await c.locator('.kc-pscars button').count(), 8, 'a Scar they have is offered again');
  await P('scarclear:1'); A.equal(await c.locator('.kc-pscarred').count(), 0);
  const roster = await c.evaluate(() => {
    const K = KSBDCreator, out = {};
    K.D.paths.forEach(p => K.discsFor(p.name).forEach(d => {
      const b = K.blank(); Object.assign(b, { name: d.name, path: p.name, discipline: d.name, tier: 5, xpEarned: 500, convictions: ['I keep my word', '', ''] }); K.use(b);
      d.abilities.forEach(a => { b.abilities[a.name] = K.newAbility(); }); K.normalize(); K.S.loadout = K.autoLoadout ? K.S.loadout : [];
      const id = 'd' + Object.keys(out).length; out[id] = Object.assign(K.snapshot(), { id, name: d.name });
    }));
    return out;
  });
  A.equal(Object.keys(roster).length, 16);
  console.log('ok: the builder: pick one, carry it, clear it');

  const p = await page('/app/', 1300, 850, JSON.stringify(roster)); await p.waitForFunction(() => window.KSBDPlay);
  A.deepEqual(await p.evaluate(() => KSBDPlay._t.SCARS.map(s => [s.name.replace(/^a/, 'A'), s.clear])), table.map(s => [s.name, s.clear]), 'play.js and combat.md differ');
  A.deepEqual(await p.evaluate(() => KSBDPlay._t.SCARS[0].cost(1).match(/\d/)[0] + KSBDPlay._t.SCARS[0].cost(4).match(/\d/)[0] + KSBDPlay._t.SCARS[0].cost(5).match(/\d/)[0]), '123');

  // a fight for the Tier III Cutter with these Scars. fn gets the fight, and says what it found
  const run = (scars, fn, arg, more) => Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('stuck: ' + JSON.stringify(scars) + ' ' + fn)), 15000).unref()), p.evaluate(async ([scars, src, arg, more]) => {
    const T = KSBDPlay._t, key = more.key || Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].base === 'cutter' && KSBDPlay.heroes[k].T === 3)[0];
    if (!more.key) KSBDPlay.heroes[key].attrs = { Might: 2, Grace: 2, Wits: 2, Presence: 2, Guile: 2, Resolve: 2 };
    KSBDPlay.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: false, speed: 0, seen: {}, scars: {}, debt: {}, scarred: { [key]: scars }, ...more.setup });
    for (;;) { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); if (w && w.kind === 'act' && !g.busy) break; await new Promise(r => setTimeout(r, 10)); }
    const g = KSBDPlay.state(), u = g.turn.u, foes = g.units.filter(x => x.side === 'foe'); g.fast = true; foes.forEach(x => { x.pos = u.pos; x.maxHP = x.HP = 500; });
    const n = g.log.length, said = () => g.log.slice(n).map(e => e.html.replace(/<[^>]+>/g, '')).join('\n');
    // the end of this turn, and the start of their next one
    const next = async () => { const last = g.waiting; T.endTurn(u); T.takeTurn(u); for (;;) { const w = g.waiting; if (w && w.kind === 'act' && w.u === u && w !== last) break; await new Promise(r => setTimeout(r, 10)); } };
    return await (0, eval)('(' + src + ')')({ g, u, T, key, foes, f: foes.filter(x => x.kind !== 'mob')[0] || foes[0], said, next, arg, S: KSBDPlay.ui.setup });
  }, [scars, fn.toString(), arg, more || {}])]);
  const nums = ({ u, T, f }) => ({ Def: T.defense(u), hit: u.hit, edge: u.edge, HP: u.HP, max: u.maxHP, net: T.hitChance(u, f, 'strike', {}).net });
  const was = await run([], nums), at = async (id, o) => Object.assign({}, was, o, { _: 0 }), same = async (id, o) => A.deepEqual(Object.assign(await run([{ id }], nums), { _: 0 }), await at(id, o), id);
  await same('weapon', { edge: was.edge - 2 }); await same('leg', { Def: was.Def - 3 }); await same('eye', { hit: was.hit - 2 }); await same('vow', { hit: was.hit - 1 });
  await same('debt', { HP: was.HP - 4 }); await same('name', { net: was.net - 1 }); await same('nerve', {}); await same('weak', {});

  // no Conviction Flame
  const conv = s => run(s, async ({ u, f, T, said }) => { u.F = 0; u.roundFlags = {}; u.convOn = 'declared'; f.Def = -40; u.F = 4; await T.strike(u, f, 4, { noReact: true, noClash: true, declared: true }); return said(); });
  A.match(await conv([]), /acts on a Conviction/); const vow = await conv([{ id: 'vow' }]); A.match(vow, /rings hollow/); A.doesNotMatch(vow, /acts on a Conviction/);

  // the first Strike can't miss, and only the first
  const weak = await run([{ id: 'weak' }], async ({ u, f, T, said }) => {
    u.maxHP = u.HP = 400; u.Def = 90; const out = []; for (let i = 0; i < 3; i++) { out.push(T.hitChance(f, u, 'strike', {}).p === 100); f.F = 5; const r = await T.strike(f, u, 3, { noReact: true, noClash: true }); out.push(r.hit); } return out.concat(/known weakness/.test(said()) || said());
  });
  A.deepEqual(weak, [true, true, false, false, false, false, true]);

  // bloodied: the next turn has no actions, once a fight, and Iron Will doesn't help
  const nerve = await run([{ id: 'nerve' }], async ({ u, f, T, next }) => {
    u.perks = ['Iron Will', 'Two Moves Ahead', 'Quick Off the Mark']; u.vig = 0; const out = []; T.damage(u, u.HP - 5, f); await next(); out.push(KSBDPlay.state().turn.acts, u.F > 0, !!u.st.Stunned); await next(); out.push(KSBDPlay.state().turn.acts > 0);
    u.HP = u.maxHP; T.damage(u, u.HP - 5, f); await next(); out.push(KSBDPlay.state().turn.acts > 0); return out;
  });
  A.deepEqual(nerve, [0, true, false, true, true]);
  A.deepEqual(await run([], async ({ u, f, T, next }) => { u.vig = 0; T.damage(u, u.HP - 5, f); await next(); return KSBDPlay.state().turn.acts; }), 2);
  console.log('ok: what each costs in a fight');

  // ---- dropping: the question, the cost next fight, and no Scar twice
  const drop = (scars, pick, more) => run(scars, async ({ g, u, f, T, S, key, arg, said }) => {
    S.ask = true; u.vig = 0; T.damage(u, 900, f); const done = T.settleScars(); let m; for (;;) { m = [...document.querySelectorAll('.kp-mbox [data-mopt], .kp-mscar [data-mopt]')]; if (m.length) break; await new Promise(r => setTimeout(r, 10)); }
    const labels = m.map(e => e.innerText.split('\n')[0]); if (arg === 'look') return labels;
    m.filter(e => e.innerText.indexOf(arg) >= 0)[0].click(); await done;
    return { labels, HP: u.HP, down: u.down, once: u.once.scar, now: [T.defense(u), u.hit, u.edge, u.debt], own: S.scarred[key], used: S.scars[key], debt: S.debt[key] || 0, said: said() };
  }, pick, more);
  const d1 = await drop([{ id: 'weapon' }], 'a maimed leg'); A.equal(d1.labels.length, 9, d1.labels.join()); A.ok(!d1.labels.some(l => /weapon/.test(l)));
  A.deepEqual([d1.HP, d1.down, d1.once, d1.used, d1.now[0]], [1, false, true, 'a maimed leg', was.Def], 'its cost came before the next fight'); A.deepEqual(d1.own, [{ id: 'weapon' }, { id: 'leg' }]);
  const d2 = await drop([], 'a debt to a devil'); A.deepEqual([d2.now[3], d2.debt, d2.own], [1, 1, [{ id: 'debt' }]]);
  const d3 = await drop([], 'a forgotten technique'); A.equal(d3.own[0].of.length, 1); A.match(d3.said, new RegExp('roll for what they lose: ' + d3.own[0].of[0]));
  const d4 = await drop([], 'Fall'); A.deepEqual([d4.down, d4.own, d4.once], [true, [], undefined]);
  await drop([], 'look'); await shot(p, 'question');
  // the computer's heroes: any of them, and Undo takes a Scar back with the rest
  const ai = await run([], ({ u, f, T, S, key }) => { const seen = {}; u.ctrl = 'ai'; for (let i = 0; i < 300; i++) { S.scarred = {}; S.debt = {}; u.scarred = []; u.once.scar = false; u.vig = 0; T.damage(u, 900, f); if (u.HP !== 1) return 'fell'; seen[S.scarred[key][0].id] = 1; } return Object.keys(seen).length; });
  A.equal(ai, 9);
  const undone = await run([], ({ u, f, T, S, key }) => { const old = JSON.stringify(u.scarred); T.takeScar(u, 'debt'); const had = [S.scarred[key].length, S.debt[key]]; u.scarred = JSON.parse(old); u.once.scar = false; T.scarSync(); return had.concat(S.scarred[key] || 0, S.debt[key], S.scars[key] || 0); });
  A.deepEqual(undone, [1, 1, 0, 0, 0]);
  // no Convictions to break, nothing more to take
  A.deepEqual(await run([], ({ T, key }) => { const h = KSBDPlay.heroes[key], c = h.conv, o = []; h.conv = ''; o.push(T.scarsFor(key).some(s => s.id === 'vow')); h.conv = c; h.gave = ['Joy']; o.push(T.scarsFor(key).some(s => s.id === 'vow')); delete h.gave; o.push(T.scarsFor(key).some(s => s.id === 'vow'), T.scarsFor(key, T.SCARS.map(s => ({ id: s.id }))).length); return o; }), [false, false, true, 0]);
  console.log('ok: taking one, and what can be taken');

  // ---- forgetting: every ability of every Discipline, at Tier V
  const gone = await p.evaluate(() => {
    const T = KSBDPlay._t, S = KSBDPlay.ui.setup, bad = [], count = {}; S.wounds = {}; S.scars = {}; S.debt = {};
    const left = (u, n) => [u.has[n] && 'has', u.loadout.includes(n) && 'loadout', (u.gacts || []).includes(n) && 'gacts', (u.gints || []).some(c => c.src === n) && 'interrupt', (u.gp || []).some(c => c.src === n) && 'passive'].filter(Boolean);
    Object.keys(KSBDPlay.heroes).filter(k => KSBDPlay.heroes[k].custom).forEach(k => {
      const h = KSBDPlay.heroes[k]; S.scarred = {}; const full = T.mkHero(k, 'me'), two = T.newScar(k, 'forget').of; if (two.length !== 2 || two[0] === two[1]) bad.push(h.name + ' rolled ' + two);
      const all = new Set(); for (let i = 0; i < 400; i++) T.newScar(k, 'forget').of.forEach(n => all.add(n)); count[h.name] = all.size;
      all.forEach(n => {
        S.scarred = { [k]: [{ id: 'forget', of: [n] }] }; const u = T.mkHero(k, 'me'), l = left(u, n); if (!left(full, n).length) bad.push(h.name + ' never had ' + n); if (l.length) bad.push(h.name + ' keeps ' + n + ' as ' + l);
        const d = [full.armor - u.armor, full.maxHP - u.maxHP]; if (d.join() !== (n === 'Iron Body' ? '1,5' : n === 'Deep Root' ? '1,0' : '0,0')) bad.push(n + ' numbers ' + d);
        const others = [...all].filter(m => m !== n && left(full, m).length && !left(u, m).length); if (others.length) bad.push('without ' + n + ' they lost ' + others);
      });
    });
    S.scarred = {}; return { bad, count };
  });
  A.deepEqual(gone.bad, []); A.equal(Object.keys(gone.count).length, 16); A.ok(Object.values(gone.count).every(n => n >= 6 && n <= 8), JSON.stringify(gone.count));
  const cut = await run([{ id: 'forget', of: ['Draw and Cut'] }], ({ u, T }) => { T.render(); return [u.loadout.includes('Draw and Cut'), !!u.has['Draw and Cut'], !!document.querySelector('[data-act="Draw and Cut"]'), document.querySelector('#ksbd-play').innerText.includes('Forgotten technique')]; });
  A.deepEqual(cut, [false, false, false, true]);
  console.log('ok: every Discipline forgets each of its abilities, and nothing else');

  // ---- on the panel, and clearing them on the setup screen
  await run([{ id: 'nerve' }, { id: 'weak' }, { id: 'leg' }, { id: 'debt' }], ({ T }) => { T.render(); }, null, { setup: {} }); A.equal(await p.locator('.kp-st.kp-scar').count(), 4); await shot(p, 'panel');
  const key = await p.evaluate(() => { const s = KSBDPlay.ui.setup, k = Object.keys(s.scarred)[0]; s.debt = { [k]: 2 }; s.scars = { [k]: 'a maimed leg' }; s.qsTier = 3; KSBDPlay.ui.modal = null; KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); return k; });
  const own = () => p.evaluate(k => [(KSBDPlay.ui.setup.scarred[k] || []).map(e => e.id).join(), KSBDPlay.ui.setup.debt[k]], key), clear = id => p.locator('[data-clearscar="' + key + '"][data-id="' + id + '"]').click();
  await p.locator('.kp-scars').scrollIntoViewIfNeeded(); await shot(p, 'setup');
  await p.locator('[data-cmd=newsession]').click();
  await p.waitForTimeout(100); A.deepEqual(await own(), ['nerve,weak,leg,debt', 2]); A.equal(await p.evaluate(() => Object.keys(KSBDPlay.ui.setup.scars).length), 0);
  await clear('leg'); A.deepEqual(await own(), ['nerve,weak,debt', 2]); await clear('debt'); A.deepEqual(await own(), ['nerve,weak', 1]);
  await p.evaluate(k => { KSBDPlay._t.keepScar(k, { id: 'debt' }); KSBDPlay._t.render(); }, key); await p.locator('[data-paydebt="' + key + '"]').click(); A.deepEqual(await own(), ['nerve,weak,debt', 1]); await p.locator('[data-paydebt="' + key + '"]').click(); A.deepEqual(await own(), ['nerve,weak', 0]);
  // what's owed a devil for power has its own button, and paying everyone else clears the Scar's Debt
  const pays = () => p.locator('[data-paydebt="' + key + '"]').allInnerTexts(), pay = n => p.locator('[data-paydebt="' + key + '"]').filter({ hasText: n }).click();
  await p.evaluate(k => { const s = KSBDPlay.ui.setup; s.debt[k] = 1; s.kiss = { [k]: 1 }; KSBDPlay._t.keepScar(k, { id: 'debt' }); KSBDPlay._t.render(); }, key); A.deepEqual(await pays(), ['Pay 1', 'Pay a devil']); A.match(await p.locator('.kp-hero', { has: p.locator('[data-paydebt="' + key + '"]') }).innerText(), /Debt 2 of \d+ \(1 to a devil\)/); await shot(p, 'debts');
  await pay('Pay 1'); A.deepEqual(await own(), ['nerve,weak', 1]); A.deepEqual(await pays(), ['Pay a devil']); await pay('Pay a devil'); A.deepEqual(await own(), ['nerve,weak', 0]); A.deepEqual(await pays(), []);
  await p.reload(); await p.waitForFunction(() => window.KSBDPlay); A.deepEqual(await own(), ['nerve,weak', 0]);
  // a Scar from before they had costs is only the session's
  A.equal(await run([], ({ u }) => u.once.scar + '/' + u.scarred.length, null, { setup: { scars: { [key]: 'a hurt ally' } } }), 'true/0');
  console.log('ok: the panel, the setup screen, and old saves');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
