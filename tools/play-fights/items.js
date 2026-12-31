// One-use items (play-items.js; equipment.md, Consumables): what using one costs, each of the
// December 2026 items in a fight, pilgrim's wraps between the arena's battles, and the prizes.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/items.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.stack));
  const shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'items-' + n + '.png') }); } };
  const waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const start = async (items, foes = [['rog', 1]], party = { cutter: 'me' }) => {
    await p.evaluate(([items, foes, party]) => {
      // a shield in the other hand, so that items cost something (hands.js checks the empty one)
      KSBDPlay.ui.setup.packs = { cutter: { items: items.map((of, i) => ({ id: 'i' + i, k: 'use', of, n: '' })).concat({ id: 'is', k: 'shield', of: 'Shield', n: '' }), off: 'is' } }; KSBDPlay.bag.regear();
      KSBDPlay.setup({ party, enc: 'fb', fb: { foes, map: 'alley', lvl: 'standard' }, ask: false, speed: 0 });
    }, [items, foes, party]); await waits();
    await p.evaluate(() => { const g = KSBDPlay.state(), w = g.waiting; if (w.kind === 'choose') w.resolve(w.ready.find(x => (x.u || x).key === 'cutter') || w.ready[0]); }); await waits();
    await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'); g.units.forEach(f => { if (f.side === 'foe') { f.HP = f.maxHP = 500; f.Def = 0; f.armor = 0; f.F = 0; f.pos = g.enc.Z[u.pos].links[0]; KSBDPlay.ui.sel = f.id; } }); g.enc.Z.forEach(z => { z.feats = []; }); u.pos0 = u.pos; });
  };
  const S = () => p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.filter(x => x.side === 'foe'), t = g.turn; return { HP: u.HP, max: u.maxHP, pos: u.pos, was: u.pos0, st: Object.keys(u.st), pearl: u.pearl, martyr: u.martyr, liar: u.liar, bag: u.bag, acts: t.acts, moved: t.moved, foe: f.map(x => ({ pos: x.pos, st: Object.keys(x.st) })), here: g.enc.Z[u.pos].feats, near: g.enc.Z[g.enc.Z[u.pos0].links[0]].feats, nearId: g.enc.Z[u.pos0].links[0], log: g.log.slice(-6).map(l => l.html).join('\n') }; });
  const act = async (i, o = {}) => { await p.evaluate(([i, o]) => { window.__x = KSBDPlay._t.exec(i, o); }, [i, o]); for (let n = 0; n < 60; n++) { const st = await p.evaluate(() => { const m = document.querySelector('[data-pushto]'); if (KSBDPlay.ui.pushPick) { const q = KSBDPlay.ui.pushPick; q.resolve(q.opts[0]); } return !KSBDPlay.state().busy; }); if (st) break; await p.waitForTimeout(20); } return S(); };
  const can = i => p.evaluate(i => { const g = KSBDPlay.state(); return KSBDPlay._t.action(i).avail(g.units.find(x => x.key === 'cutter'), g.units.find(x => x.side === 'foe')); }, i);
  const word = i => p.evaluate(i => { const e = document.querySelector('[data-act="' + CSS.escape(i) + '"] .kp-sl, [data-id="' + CSS.escape(i) + '"] .kp-sl'); return e && e.textContent; }, i);
  await p.goto(U + '/app/'); await p.waitForFunction(() => window.KSBDPlay);

  // ---- the cost: the free move first, then an action; one a turn; what's thrown is an action
  await start(['Breath pearl', 'Paper martyr', 'Thunder egg']); await shot('fight'); let s0 = await S(), u = await act('use:Breath pearl');
  A.deepEqual([u.moved, u.acts, u.pearl], [true, s0.acts, 'Breath pearl']); A.equal(await can('use:Paper martyr'), 'one item a turn'); A.equal(await can('use:Thunder egg'), 'one item a turn');
  await p.evaluate(() => { KSBDPlay.state().turn.used = {}; }); u = await act('use:Paper martyr'); A.deepEqual([u.acts, u.martyr], [s0.acts - 1, 'Paper martyr']); await shot('ready');
  await p.evaluate(() => KSBDPlay._t.undo()); u = await S(); A.deepEqual([u.acts, u.martyr || null, !!u.bag[1].used], [s0.acts, null, false]);

  // ---- the pearl keeps them at 1 HP, once
  let r = await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), out = []; u.vig = 0; u.once.scar = true; KSBDPlay._t.damage(u, 999, g.units.find(x => x.side === 'foe')); out.push(u.HP, u.pearl, !!u.down); return out; }); A.deepEqual(r, [1, null, false]);

  // ---- the martyr takes the next Strike that hits, and only that one
  await start(['Paper martyr']); u = await act('use:Paper martyr'); r = await p.evaluate(async () => {
    const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'), out = []; f.pos = u.pos; u.Def = -50; u.HP = u.maxHP = 200; u.vig = 0; u.intReady = false; u.ctrl = 'ai';
    for (let i = 0; i < 2; i++) { f.F = 5; const was = u.HP; await KSBDPlay._t.strike(f, u, 5, {}); out.push([was - u.HP > 0, u.martyr]); } return out; }); A.deepEqual(r, [[false, null], [true, null]]);

  // ---- the knucklebone: two d20s, the better one, once
  await start(["Liar's knucklebone"]); await act("use:Liar's knucklebone"); r = await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'), q = Math.random, l = [2 / 20, 17 / 20, 5 / 20]; let i = 0; Math.random = () => (l[i++] === undefined ? .5 : l[i - 1]) + .01; const a = KSBDPlay._t.rollAttack(u, f, 'strike', {}), c = KSBDPlay._t.rollAttack(u, f, 'strike', {}); Math.random = q; return [a.nat, c.nat, u.liar]; }); A.deepEqual(r, [18, 6, null]);

  // ---- salts: a Stunned hero uses the free move and gets both actions back; a Dazed one gets one
  for (const [st, began] of [['Stunned', 0], ['Dazed', 1]]) {
    await start(['Devil-sneeze salts']); A.match(await can('use:Devil-sneeze salts'), /nobody/); await p.evaluate(([st, n]) => { const g = KSBDPlay.state(), t = g.turn; g.units.find(x => x.key === 'cutter').st[st] = { left: 2 }; t.acts = t.paid = t.began = n; }, [st, began]);
    u = await act('use:Devil-sneeze salts'); A.deepEqual([u.acts, u.moved, u.st.includes(st)], [2, true, false], st);
  }

  // ---- the skyhook leaves Close without a Withdraw; the fortress is heavy cover
  await start(["Thief's skyhook", 'Pocket fortress']); await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'); g.units.find(x => x.side === 'foe').pos = u.pos; }); s0 = await S();
  u = await act("use:Thief's skyhook", { dest: s0.nearId }); A.deepEqual([u.pos, u.acts, u.moved], [s0.nearId, s0.acts, true]);
  await p.evaluate(() => { KSBDPlay.state().turn.used = {}; }); u = await act('use:Pocket fortress'); A.deepEqual(u.here.map(f => [f.type, f.grade]), [['cover', 'heavy']]); A.match(await can('use:Pocket fortress'), /used up/);

  // ---- thrown things
  await start(['Bottled furnace']); s0 = await S(); u = await act('use:Bottled furnace', { dest: s0.nearId }); A.deepEqual([u.near.map(f => [f.type, f.dmg, f.tags[0]]), u.acts, u.moved], [[['hazard', 2, 'lingering']], s0.acts - 1, false]);
  await start(["Heaven-fisher's net"]); u = await act("use:Heaven-fisher's net"); A.deepEqual([u.foe[0].st, u.acts], [['Immobile'], s0.acts - 1]);
  await start(['Thunder egg'], [['rog', 1], ['rog', 1]]); u = await act('use:Thunder egg', { dest: s0.nearId }); A(u.foe.every(f => f.pos !== s0.nearId), 'pushed'); A.equal(u.pos, u.was); await shot('egg');
  await start(['Thunder egg']); await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'); g.units.find(x => x.side === 'foe').pos = u.pos; }); u = await act('use:Thunder egg', { dest: u.was }); A.notEqual(u.foe[0].pos, u.pos); // at your own feet

  // ---- the January 2027 items
  const see = fn => p.evaluate(fn);
  await start(['Grudge nail', 'Bell-metal biscuit']); u = await act('use:Grudge nail'); r = await see(async () => {
    const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'), out = [u.nail]; f.pos = u.pos; f.Def = -50; f.intReady = false; g.log.length = 0; u.F = 20; await KSBDPlay._t.strike(u, f, 5, {}); out.push(u.nail, /Grudge nail \+3/.test(JSON.stringify(g.log))); return out; }); A.deepEqual(r, ['Grudge nail', null, true]);
  await see(() => { KSBDPlay.state().turn.used = {}; }); await act('use:Bell-metal biscuit'); A.equal(await see(() => KSBDPlay.state().units.find(x => x.key === 'cutter').armorBonus), 2);
  await start(['Unforgivable word']); u = await act('use:Unforgivable word'); A.deepEqual([u.foe[0].st, u.acts, u.moved], [['Hatred'], s0.acts, true]); A(await see(() => { const g = KSBDPlay.state(); return g.units.find(x => x.side === 'foe').hated === g.units.find(x => x.key === 'cutter').id; })); A.match(await can('use:Unforgivable word'), /used up|one item/);
  await start(["Widow's marbles"], [['rog', 1], ['rog', 1]]); u = await act("use:Widow's marbles", { dest: s0.nearId }); A(u.foe.every(f => f.st.includes('Prone')), 'Prone'); A.equal(u.acts, s0.acts - 1);
  await start(['Bottled silence']); u = await act('use:Bottled silence'); A.deepEqual([u.foe[0].st, u.acts, u.moved], [['Sealed'], s0.acts - 1, false]);
  await start(['Tattletale powder']); await see(() => { KSBDPlay.state().units.find(x => x.side === 'foe').st.Concealed = { left: 99 }; }); u = await act('use:Tattletale powder'); A.deepEqual(u.foe[0].st, ['Vulnerable']);
  await start(['Tattletale powder']); await see(() => { const f = KSBDPlay.state().units.find(x => x.side === 'foe'); f.def = Object.assign({}, f.def, { invisible: true }); }); A.equal(await can('use:Tattletale powder'), ''); await act('use:Tattletale powder'); A(await see(() => { const g = KSBDPlay.state(); return g.units.find(x => x.side === 'foe').lit > g.round; }), 'an invisible foe is seen');
  await start(['Hungry knot'], [['rog', 1], ['rog', 1]]); u = await act('use:Hungry knot', { dest: s0.pos }); A(u.foe.every(f => f.pos === u.pos), 'pulled in'); A.equal(u.pos, u.was); await shot('knot');
  await start(["Undertaker's refund"], [['rog', 1]], { cutter: 'me', monk: 'ai' }); A.match(await can("use:Undertaker's refund"), /no fallen ally/);
  const mk = await see(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'), m = g.units.find(x => x.key === 'monk'); m.pos = u.pos; m.HP = 0; m.down = true; u.F = 0; return m.id; });
  await act("use:Undertaker's refund", { ally: mk }); r = await see(() => { const m = KSBDPlay.state().units.find(x => x.key === 'monk'); return [m.down, m.HP === Math.ceil(m.maxHP / 4), KSBDPlay.state().units.find(x => x.key === 'cutter').F]; }); A.deepEqual(r, [false, true, 0]);

  // ---- a wonder can be handed out, and sits in the bag with its catch
  r = await see(() => { KSBDPlay.ui.screen = 'setup'; KSBDPlay.ui.setup.party = { cutter: 'me' }; const e = KSBDPlay.bag.op({ op: 'award', what: 'item', to: 'cutter', item: 'wonder:Vault in an egg', n2: '' }), k = KSBDPlay.bag.packOf('cutter').items.map(x => x.k + ':' + x.of); KSBDPlay.ui.bag = 'cutter'; KSBDPlay._t.render(); const t = document.querySelector('.kpb').textContent; return [e, k.includes('wonder:Vault in an egg'), /The catch: Nothing alive/.test(t)]; }); A.deepEqual(r, ['', true, true]); await shot('wonder'); await see(() => { KSBDPlay.ui.bag = null; });

  // ---- the computer's heroes use them, one a turn, and nothing breaks
  r = await p.evaluate(async () => {
    const X = KSBDPlay, out = [], names = X.bag.D.use.filter(x => !x.out && x.name !== 'Paper talisman').map(x => x.name);
    for (const k of ['cutter', 'white', 'hunter'].filter(k => X.heroes[k])) for (const hp of [1, 9]) for (const same of [true, false]) {
      X.setup({ party: { [k]: 'ai', monk: 'me' }, enc: 'fb', fb: { foes: [['rog', 1], ['thugs', 1]], map: 'alley', lvl: 'standard' }, ask: false, speed: 0 }); for (let i = 0; i < 100 && !(X.state().waiting && !X.state().busy); i++) await new Promise(r => setTimeout(r, 15));
      const g = X.state(), u = g.units.find(x => x.key === k), f = g.units.find(x => x.side === 'foe'), was = g.turn; u.bag = names.map((of, i) => ({ id: 'i' + i, of, n: '' })); u.HP = Math.min(u.maxHP, hp); f.kind = 'elite'; f.pos = same ? u.pos : g.enc.Z[u.pos].links[0]; g.turn = { u, acts: 2, paid: 2, began: 2, used: {} };
      try { await X.bag.ai(u, f); } catch (e) { out.push([k, hp, same, e.message]); } g.turn = was; const n = u.bag.filter(x => x.used).length; if (n > 1) out.push([k, n]); if (hp === 1 && !n) out.push([k, 'kept them all']);
    } return out; }); A.deepEqual(r, []);

  // ---- between the arena's battles: wraps add to the short rest, once, and not past the Wounds
  await p.evaluate(() => { const Y = KSBDPlay.ui.setup; KSBDPlay.ui.screen = 'setup'; Object.assign(Y, { party: { cutter: 'me' }, wounds: {}, hp: {} }); Y.packs = { cutter: { items: ['a', 'b', 'c'].map(i => ({ id: 'i' + i, k: 'use', of: "Pilgrim's wraps", n: '' })) } }; KSBDPlay._t.render(); });
  const op = m => p.evaluate(m => KSBDPlay.bag.op(m), m), pack = () => p.evaluate(() => KSBDPlay.bag.packOf('cutter'));
  A.match(await op({ op: 'take', k: 'cutter', id: 'ia' }), /no HP to get back/); A.equal((await pack()).items.length, 3);
  await p.evaluate(() => { KSBDPlay.ui.setup.hp = { cutter: 2 }; KSBDPlay.ui.setup.wounds = { cutter: 2 }; }); A.match(await op({ op: 'take', k: 'cutter', id: 'ia' }), /Wounds allow/);
  await p.evaluate(() => { KSBDPlay.ui.setup.wounds = {}; }); A.match(await op({ op: 'take', k: 'cutter', id: 'ia' }), /heals [2-7] HP/); let k = await pack(); A(k.mend >= 2 && k.mend <= 7); A.equal(k.items.length, 2);
  A.match(await op({ op: 'take', k: 'cutter', id: 'ib' }), /since the last fight/); A.equal((await pack()).items.length, 2);
  await p.evaluate(() => { KSBDPlay.ui.bag = 'cutter'; KSBDPlay._t.render(); }); await shot('bag'); await p.evaluate(() => { KSBDPlay.ui.bag = null; });
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'fb', fb: { foes: [['rog', 1]], map: 'alley', lvl: 'standard' }, ask: false, speed: 0 })); await waits(); u = await p.evaluate(() => { const u = KSBDPlay.state().units.find(x => x.key === 'cutter'); return [u.HP, u.maxHP]; }); A.equal(u[0], Math.floor(u[1] / 4) * 2 + k.mend);
  await p.evaluate(() => KSBDPlay._t.gmTool({ op: 'end', how: 'win' })); await p.waitForFunction(() => KSBDPlay.state().over); A.equal((await pack()).mend, 0);

  // ---- the creator lists what can be bought, and not the rare ones
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push(e.stack)); await q.goto(U + '/rules/creator/'); await q.locator('[data-act=template]').first().waitFor({ state: 'attached' });
  await q.evaluate(() => { const o = JSON.parse(localStorage['ksbd-creator-v1']); Object.assign(o, { name: 'Vo Ten', tab: 'gear', consumables: ["Liar's knucklebone", "Pilgrim's wraps"] }); localStorage['ksbd-creator-v1'] = JSON.stringify(o); }); await q.reload(); await q.locator('[data-act=cons]').first().waitFor({ state: 'attached' });
  const t = await q.evaluate(() => [...document.querySelectorAll('[data-act=cons]')].map(e => e.dataset.v || e.textContent).join('\n')); A.match(t, /Thunder egg/); A.doesNotMatch(t, /Breath pearl|Paper martyr/);
  A.match(t, /Hungry knot/); A.match(t, /Obedient rope/); A.doesNotMatch(t, /refund/);
  // ---- one dot of Artifact: a wonder from the list, or their own
  await q.evaluate(() => { const o = JSON.parse(localStorage['ksbd-creator-v1']); o.merits = Object.assign({}, o.merits, { Artifact: 1 }); o.relicName = ''; localStorage['ksbd-creator-v1'] = JSON.stringify(o); }); await q.reload(); await q.locator('select[data-act=wonder]').first().selectOption('Jealous lamp');
  A.match(await q.locator('body').textContent(), /The catch: Two people can't share it/); A.equal(await q.locator('[data-k=relicName]').first().inputValue(), 'Jealous lamp'); if (SHOTS) { await q.locator('select[data-act=wonder]').first().scrollIntoViewIfNeeded(); await q.screenshot({ path: path.join(SHOTS, 'items-creator.png') }); }
  A.deepEqual(errs, []); console.log('ok: costs, every new item, the computer, wraps in the arena, the creator'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
