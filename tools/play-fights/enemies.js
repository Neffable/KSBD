// The enemy builder (docs/assets/play-monsters.js, play-moves.js) and picking models (LOOKS in
// play.js): an enemy is built from nothing by tapping, wears its model in 3D and on the flat map,
// and is changed in the middle of a fight; then every answer to every question of every kind of
// move is played in fights the computer runs, and each kind is seen to do what it says.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/enemies.js /tmp/site [screenshot folder]      ONLY=tap,looks,moves,does to pick
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], ONLY = (process.env.ONLY || 'tap,looks,moves,does').split(',');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const errs = [];
async function open(b, o) {
  const p = await b.newPage(o); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; performance.setResourceTimingBufferSize(5000); /* the picker's pictures alone fill the usual 250 */ });
  await p.goto('http://localhost:' + srv.address().port + '/app/'); return p;
}
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, 'enemies-' + n + '.png') }); } };
const waits = p => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; }, null, { timeout: 30000 });
const foe = p => p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(u => u.side === 'foe'); return { key: u.key, dress: u.dress, tags: u.atags, name: u.name, T: u.T, list: u.def.list.map(m => m[1]) }; });

// built from nothing on a phone
async function tap(b) {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'], p = await open(b, phone), t = s => p.locator(s).first().tap(), rec = () => p.evaluate(() => KSBDPlay.monsters.all()[0]);
  const wide = async () => A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.kpo-page *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.width && r.left < 0; }).map(e => e.outerHTML.slice(0, 90))), [], 'runs off the side');
  await shot(p, 'title'); await t('.kg-item[data-mon=open]'); await shot(p, 'list'); await t('[data-mon=blank]');
  await p.locator('[data-mon-f=name]').fill('The Brass Judge'); await p.locator('[data-mon-f=T]').selectOption('2'); await p.locator('[data-mon-f=kind]').selectOption('elite'); await p.locator('[data-mon-f=role]').selectOption('controller'); await p.locator('[data-mon-f=kin]').selectOption('devil');
  let m = await rec(); A.deepEqual([m.base, m.T, m.kind, m.kin, m.HP, m.Def, m.guard, m.hit, m.edge, m.F], ['', 2, 'elite', 'devil', 27, 8, 5, 2, 7, 2]); // foes.md, "Building a foe"
  // saved before the blocks printed everything: each keeps the numbers it fought with, and reading it again adds nothing
  A.deepEqual(await p.evaluate(() => [undefined, 2, 3, 4, 5].map(v => { const C = KSBDPlay.monsters.clean, o = { v, id: 'mo_old', base: '', name: 'Old', T: 3, HP: 20, thr: 5, bodies: 6, hit: 1, edge: 4, F: 2, made: [{ p: 'fall', foe: 'thugs', n: 5 }] }, f = k => { const x = C(C({ ...o, per: 1, kind: k })); return k === 'mob' ? [x.bodies, x.made[0].n] : [x.HP, x.hit, x.edge, x.F]; }; return [...f('standard'), ...f('mob')]; })), [[30, 3, 10, 2, 8, 6], [20, 3, 10, 2, 8, 6], [20, 1, 1, 2, 6, 5], [20, 1, 10, 1, 6, 5], [20, 1, 7, 2, 6, 5]]);
  // the foes written out in play.js have the numbers their blocks print
  A.deepEqual(await p.evaluate(() => { const F = KSBDPlay.foes, B = JSON.parse(document.getElementById('ksbd-play-blocks').textContent), out = []; Object.keys(F).forEach(k => { const b = B[F[k].block || F[k].name]; if (b && F[k].hand) ['T', 'Def', 'guard', 'hit', 'edge', 'armor', 'HP', 'HPper', 'thr', 'bodies'].forEach(n => { if (F[k][n] !== b[n]) out.push([k, n, F[k][n], b[n]]); }); }); return out; }), []);
  A.match(await p.locator('[data-mon-sum]').innerText(), /costs .* points?/); await p.locator('[data-mon-f=HP]').fill('39'); A.match(await p.locator('[data-mon-sum]').innerText(), /HP \+12/);
  await t('[data-look=mon][data-look-m=jagganoth]'); await t('[data-look=mon][data-look-z="1.3"]'); A.deepEqual((await rec()).look, { m: 'jagganoth', z: 1.3 });
  A.equal(await p.evaluate(async () => { const l = [...document.querySelectorAll('.kp-look img')]; l.forEach(i => { i.loading = 'eager'; }); await Promise.all(l.map(i => i.decode())); return l.filter(i => i.naturalWidth > 100).length; }), await p.evaluate(() => KSBDPlay.looks.ALL.filter(a => a[0]).length), 'a picture is missing');
  await wide(); await p.evaluate(() => document.querySelector('.kpa-scroll').scrollTo(0, 0)); await shot(p, 'top');
  await p.locator('[data-mon-atk]').fill('A brass gavel'); A.equal(await p.evaluate(() => document.activeElement.dataset.monAtk !== undefined), true); await t('[data-mon=tag][data-id=Smashing]'); await t('[data-mon=tag][data-id=Bladed]'); A.deepEqual((await rec()).atk, { t: 'A brass gavel', g: ['Smashing'] });
  await t('[data-mon=make][data-id=gambit]'); await p.locator('[data-mon-made=name]').fill('Objection'); await p.locator('[data-mon-made=st]').selectOption('Stunned'); await p.locator('[data-mon-made=cost]').selectOption('5');
  A.match(await p.locator('.kpo-says').innerText(), /At Short, the target is Stunned until the end of its next turn\./); await p.locator('.kpo-made').first().scrollIntoViewIfNeeded(); await shot(p, 'move');
  // nothing to do yet: it says so, and stays out of the fight
  await t('[data-mon=make][data-id=strike]'); A.match(await p.locator('.kpo-made').nth(1).innerText(), /does nothing yet/); A.equal(await p.evaluate(() => KSBDPlay.foes[KSBDPlay.monsters.all()[0].id].list.length), 1);
  await p.locator('.kpo-made').nth(1).locator('[data-mon-made=shove]').selectOption('push1'); await t('[data-mon=make][data-id=sig]'); A.equal(await p.locator('[data-mon=make][data-id=sig]').isDisabled(), true); A.equal(await p.locator('[data-mon=make][data-id=phase]').count(), 0, 'only a Legend has phases');
  await wide(); await p.reload(); m = await rec(); A.deepEqual(m.made.map(x => x.p), ['gambit', 'strike', 'sig']); A.equal(m.made[0].st, 'Stunned');
  // into a fight, where its token has the model's picture
  await p.evaluate(id => { KSBDPlay.ui.setup.fb = { foes: [], map: 'alley', lvl: 'standard' }; KSBDPlay.monsters.open(id); }, m.id); await t('[data-mon=use]'); A.match(await p.locator('.ks-rows').innerText(), /The Brass Judge/); await shot(p, 'fight');
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, ask: true, speed: 0, hideFoes: false })); await waits(p);
  const f = await foe(p); A.equal(f.key, m.id); A.deepEqual(f.tags, ['Smashing']); A.deepEqual(f.list, ['Objection', 'Cruel Blow', 'Everything It Has']); A.equal(await p.locator('.kp-board .kp-cf[src*=jagganoth]').count(), 1); await shot(p, 'token');
  // what someone wrote into a saved one is cut down to what the lists have
  const bad = await p.evaluate(() => { const c = KSBDPlay.monsters.clean; return [c({ id: 'mo_a', base: 'nope' }), c({ id: 'mo_a' }), c({ id: 'mo_a', base: '', kin: 'constructor', look: { m: '__proto__', z: 9 }, atk: { t: '<b>(x);', g: ['Bow', 'x'] }, kind: 'standard', made: [{ p: 'constructor' }, { p: 'phase' }, { p: 'gambit', cost: 99, st: 'Dead' }, { p: 'sig', foe: 'solomon-david' }, { p: 'sig' }, null, 3] })]; });
  A.deepEqual(bad.slice(0, 2), [null, null]); A.deepEqual([bad[2].kin, bad[2].look, bad[2].atk, bad[2].made.map(x => x.p), bad[2].made[0].cost, bad[2].made[0].st, bad[2].made[1].foe], ['', undefined, { t: 'bx', g: ['Bow'] }, ['gambit', 'sig'], 3, 'Dazed', '']);
  await p.close();
}

// models: on an enemy, on a ready-made foe in a built fight, and in the middle of one
async function looks(b) {
  const p = await open(b, { viewport: { width: 1280, height: 800 } }), calm = () => p.waitForFunction(() => !KSBDPlay.d3.view().info().moving);
  const src = fs.readFileSync(path.join(__dirname, '../map3d/map3d.ts'), 'utf8'), have = [.../const MODELS[^{]*\{([^}]*)\}/.exec(src)[1].matchAll(/'?([\w-]+)'?: '/g)].map(x => x[1]).sort();
  A.deepEqual(await p.evaluate(() => KSBDPlay.looks.ALL.map(a => a[0]).filter(k => k && k !== 'plain').sort()), have, 'the picker and MODELS in map3d.ts differ');
  have.forEach(k => A(fs.existsSync(path.join(R, 'assets/models/' + k + '.webp')), 'no picture of ' + k + ': run tools/map3d/pictures.js'));
  const got = () => p.evaluate(() => performance.getEntriesByType('resource').map(r => (/models\/([\w-]+)\.glb/.exec(r.name) || [])[1]).filter(Boolean).sort());
  await p.evaluate(() => { Object.assign(KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'ai' }, enc: 'fb', fb: { foes: [['rog', 2], ['axe', 1]], map: 'bridge', lvl: 'standard' } }); KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); });
  await p.locator('[data-game=tab][data-k=fight]').click(); await p.locator('.ks-row [data-ks=info][data-k=rog]').click(); await p.locator('[data-kpfopen=mrog] summary').click(); await p.locator('[data-look=fb][data-id=rog][data-look-m=saar]').click(); await shot(p, 'built');
  A.match(await p.locator('[data-kpfopen=mrog] summary').innerText(), /Red Tusked Saar/); await p.keyboard.press('Escape'); await p.locator('[data-kpf=save]').click(); A.deepEqual(await p.evaluate(() => KSBDPlay.fights.saved()[0].looks), { rog: { m: 'saar', z: 1 } });
  await p.evaluate(() => KSBDPlay.setup({ ask: false, speed: 0, gm: '', hideFoes: false })); await waits(p); if (await p.locator('[data-pick]').count()) await p.locator('[data-pick]').first().click();
  await p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 30000 }); await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => /saar\.glb/.test(r.name))); await calm(); A.deepEqual(await got(), ['commander', 'ironbrawler', 'saar']); await shot(p, '3d');
  // in the fight: one of them, then all like it, then a hero; the round goes on and Undo keeps the model
  await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
  const h = await p.evaluate(() => { const g = KSBDPlay.state(), w = document.querySelector('.kp-col.kp-reach'); const u = g.waiting.u; w.querySelector('.kp-hexp').dispatchEvent(new MouseEvent('click', { bubbles: true })); return u.id; }); await p.waitForTimeout(200);
  const undo = await p.evaluate(() => KSBDPlay._t.canUndo());
  const id = await p.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'rog').id), of = () => p.evaluate(() => KSBDPlay.state().units.map(u => (u.dress || {}).m || ''));
  await p.locator('[data-game=menu]').click(); await p.locator('.kg-menu [data-tool=open]').click(); await p.locator(`[data-keep="look-${id}"] summary`).click(); await p.locator(`[data-look=u][data-id=${id}][data-look-m=pursuer]`).click(); await shot(p, 'tools');
  A.equal((await of()).filter(x => x === 'pursuer').length, 1); await p.locator(`[data-tool=lookall][data-id=${id}]`).click(); A.equal((await of()).filter(x => x === 'pursuer').length, 2);
  await p.locator(`[data-keep="look-${h}"] summary`).click(); await p.locator(`[data-look=u][data-id=${h}][data-look-m=meng]`).click(); await p.locator('.kp-tools [data-tool=close]').click();
  if (undo) { A.equal(await p.evaluate(() => KSBDPlay._t.canUndo()), true, 'a new model took Undo away'); await p.keyboard.press('u'); await p.waitForTimeout(100); } A.equal((await of()).filter(x => x).length, 3, 'Undo took the models back');
  await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => /meng\.glb/.test(r.name))); await calm(); await p.waitForTimeout(400); await calm(); await shot(p, '3d-after'); A.deepEqual(await got(), ['commander', 'ironbrawler', 'meng', 'ringdancer', 'saar']);
  A.deepEqual(await p.evaluate(() => { const g = KSBDPlay.saved(); return g.units.filter(u => u.dress).length; }), 3, 'not in the saved fight'); await p.evaluate(() => KSBDPlay.resume(KSBDPlay.saved())); await waits(p); A.equal((await of()).filter(x => x).length, 3);
  // a mob in a model, a carved figure and a giant
  await p.evaluate(() => { const g = KSBDPlay.state(), f = g.units.filter(u => u.side === 'foe'); f[0].dress = { m: 'gun-witch', z: 1.7 }; f[1].dress = { m: 'plain', z: 1 }; const a = KSBDPlay._t.gmTool; return a({ op: 'add', key: 'thugs', zone: f[2].pos }); });
  await p.evaluate(() => { const g = KSBDPlay.state(), t = g.units.find(u => u.key === 'thugs'); return KSBDPlay._t.gmTool({ op: 'look', id: t.id, m: 'saar', z: 1 }); }); await p.waitForTimeout(500); await calm(); await shot(p, 'mob');
  const i = await p.evaluate(() => KSBDPlay.d3.view().info()); A(i.triangles < 400000, JSON.stringify(i)); await p.close();
}

// every answer to every question, on an enemy the computer plays to the end of a fight
async function moves(b, part, of) {
  const p = await open(b, { viewport: { width: 1000, height: 700 } });
  const list = await p.evaluate(() => {
    const V = KSBDPlay.monsters.moves, out = [], some = { gambit: {}, strike: { st: 'Dazed' }, press: { st: 'Dazed' }, phase: { edge: 1 }, sig: {} };
    Object.keys(V.KINDS).forEach(k => {
      const add = o => { const m = V.clean(Object.assign({ p: k }, some[k], o)), b = V.build(m); if (b && !out.some(x => JSON.stringify(x) === JSON.stringify(m))) out.push(m); };
      if (k === 'trait') { V.TRAITS.forEach(t => { add({ t: t[0] }); if (t[5]) add({ t: t[0], n: t[6] }); }); return; }
      const how = k === 'sig' ? ['strike', 'within', 'field', 'band', 'zone', 'self'] : [undefined];
      how.forEach(h => V.KINDS[k].q.forEach(q => (q[2] === 'foes' ? [['thugs'], ['rog']] : typeof q[2] === 'function' ? [] : q[2]).forEach(a => add(Object.assign(h ? { how: h } : {}, { [q[0]]: a[0] })))));
    });
    return out;
  });
  const uses = new Set(list.map(m => m.p)); A.equal(uses.size, await p.evaluate(() => Object.keys(KSBDPlay.monsters.moves.KINDS).length), 'a kind that never does anything');
  // no two Signatures, and phases only on Legends
  const sigs = list.filter(m => m.p === 'sig'), ph = list.filter(m => m.p === 'phase'), rest = list.filter(m => m.p !== 'sig' && m.p !== 'phase'), foes = [];
  while (sigs.length || rest.length || ph.length) { const made = [...sigs.splice(0, 1), ...rest.splice(0, 4)]; if (ph.length) { made.push({ ...ph.shift(), at: 2 }); if (ph.length) made.push({ ...ph.shift(), at: 3 }); } foes.push({ v: 2, base: '', T: 2, F: 4, HP: 34, HPper: 14, kind: made.some(m => m.p === 'phase') ? 'Legend' : foes.length % 3 ? 'elite' : 'standard', made }); }
  const fails = [], seen = new Set(); let n = 0;
  for (let i = part; i < foes.length; i += of) {
    const rs = [{ id: 'mo_e0', ...foes[i] }];
    const r = await p.evaluate(async rs => {
      const M = KSBDPlay.monsters, errs = [], h = e => errs.push(String(e.reason && e.reason.stack || e.message)), ce = console.error; rs.forEach(r => M.store(M.clean(r))); addEventListener('unhandledrejection', h); console.error = e => { errs.push(String(e && e.stack || e)); };
      KSBDPlay.setup({ party: { cutter: 'ai', monk: 'ai', reader: 'ai', angel: 'ai' }, enc: 'fb', fb: { foes: rs.map(r => [r.id, 1]).concat([['thugs', 1]]), map: 'bridge', lvl: 'standard' }, ask: false, speed: 0, hideFoes: true });
      const t = Date.now(); while (!KSBDPlay.state().over && Date.now() - t < 25000) await new Promise(r => setTimeout(r, 10)); removeEventListener('unhandledrejection', h); console.error = ce;
      const g = KSBDPlay.state(); return { over: g.over, round: g.round, errs, shown: Object.keys((g.shown || {}).mo_e0 || {}), log: g.log.map(l => String(l.t || l.text || l.html || '')).filter(l => /went wrong|undefined|NaN|\[object/.test(l)) };
    }, rs); n++; r.shown.forEach(s => seen.add(s));
    if (!r.over || r.errs.length || r.log.length) fails.push([rs[0].kind, rs[0].made, r]);
  }
  A.deepEqual(fails, []); await p.close(); return { n, moves: list.length, seen: [...seen] };
}

// each kind does what its words say
async function does(b) {
  const p = await open(b, { viewport: { width: 1000, height: 700 } });
  const at = async (made, more, run) => p.evaluate(async ([made, more, run]) => {
    const M = KSBDPlay.monsters, T = KSBDPlay._t; M.store(M.clean({ v: 5, id: 'mo_d', base: '', T: 2, kind: 'elite', HP: 60, F: 9, made: [].concat(made), ...more }));
    KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'fb', fb: { foes: [['mo_d', 1], ['thugs', 1]], map: 'bridge', lvl: 'standard' }, ask: false, speed: 0, hideFoes: false, gm: 'x' });
    while (!KSBDPlay.state().waiting) await new Promise(r => setTimeout(r, 5));
    const g = KSBDPlay.state(), f = g.units.find(u => u.key === 'mo_d'), h = g.units.filter(u => u.side === 'pc'), t = h[0], mob = g.units.find(u => u.key === 'thugs'); g.units.forEach(u => { u.pos = f.pos; }); h.forEach(u => { u.HP = u.maxHP = 200; u.Def = 1; u.armor = 0; u.F = 6; u.intReady = false; u.once.ironWill = true; }); f.F = 9;
    return new Function('f', 't', 'h', 'mob', 'T', 'g', 'return (async () => {' + run + '})()')(f, t, h, mob, T, g);
  }, [made, more || {}, run]);
  const hitTill = 'for (let i = 0; i < 12 && !(%); i++) { f.F = 9; f.once = {}; f.roundFlags = {}; await T.strike(f, t, 5, {}); }';
  A.equal(await at({ p: 'strike', st: 'Dazed' }, {}, hitTill.replace('%', 't.st.Dazed') + 'return !!t.st.Dazed'), true, 'Strike');
  A.deepEqual(await at({ p: 'press', st: 'Weakened', drain: 1, guard: 1 }, {}, 'await T.press(f, t); return [!!t.st.Weakened, t.F, t.pressHits]'), [true, 5, 2], 'Press');
  A.deepEqual(await at([{ p: 'immune', a: 'Stunned' }, { p: 'trait', t: 'flies' }], {}, 'T.setStatus(f, "Stunned", 1, t); return [!!f.st.Stunned, T.flies(f)]'), [false, true], 'passives');
  A.equal(await at({ p: 'vs', if: 'bloodied', edge: 6, boon: 2 }, {}, 't.HP = 60; const b = T.boons(f, t, "strike", {}); return JSON.stringify(b).includes("smells blood")'), true, 'against');
  const kinds = await at([{ p: 'gambit', name: 'Trip', cost: 1, st: 'Prone', r: 0 }, { p: 'help', flame: 2, who: 'all' }, { p: 'lead', gain: 1 }], {}, 'mob.F = 0; f.acted = 0; const tt = T.newTurnCtx(f, 2); g.turn = tt; return T.gmChoices(f, tt, null, () => false).opts.map(o => o.label || o.id)');
  A(kinds.includes('Trip'), 'gambit: ' + kinds); A(kinds.includes('Rally'), 'help: ' + kinds); A(kinds.some(k => /^Send /.test(k)), 'lead: ' + kinds);
  A.deepEqual(await at({ p: 'sig', how: 'within', r: 1, dmg: '', st: 'Immobile', foe: 'rog', flame: 3 }, {}, 'f.F = 1; f.HP = 10; await T.foeSignature(f, t); return [h.every(u => !!u.st.Immobile), g.units.some(u => u.key === "rog"), f.F]'), [true, true, 4], 'Signature');
  A.deepEqual(await at({ p: 'fall', boom: 'tier2', foe: 'thugs', n: 4 }, {}, 'const n = g.units.length; T.damage(f, 999, t); return [t.HP < 200, g.units.length - n]'), [true, 1], 'fall');
  A.deepEqual(await at([{ p: 'phase', at: 2, guard: 2, edge: -1, st: 'Poisoned' }, { p: 'phase', at: 3, heal: 0, boom: 1 }], { kind: 'Legend', HPper: 40 }, 'const g0 = f.guard, e = f.edge; T.damage(f, Math.ceil(f.maxHP * 0.6), t); await T.settleScars(); const a = [f.phase, f.guard - g0, f.edge - e]; const hp = t.HP; T.damage(f, Math.ceil(f.maxHP * 0.2), t); await T.settleScars(); return a.concat(f.phase, t.HP < hp)'), [2, 2, -1, 3, true], 'phases');
  await p.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), out = [], t = Date.now();
  if (ONLY.includes('tap')) await tap(b); if (ONLY.includes('looks')) await looks(b); if (ONLY.includes('does')) await does(b);
  if (ONLY.includes('moves')) { const r = await Promise.all([0, 1, 2].map(i => { return moves(b, i, 3); })); out.push(r[0].moves + ' moves in ' + r.reduce((n, x) => n + x.n, 0) + ' fights, ' + new Set(r.flatMap(x => x.seen)).size + ' names seen in play'); }
  A.deepEqual(errs, []); console.log('ok: ' + ONLY.join(', ') + (out.length ? '; ' + out : '') + ' (' + Math.round((Date.now() - t) / 1000) + ' s)'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
