// XP, bags and loot (play-items.js): the award panel, XP reaching the character creator, gear and
// relics that change a hero, one-use items in a fight, a campaign's treasure, and a friend's bag.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/bags.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const at0 = {};
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errs.push(m.text()); }); }); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = at0.p = await ctx.newPage(), shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, 'bags-' + n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), text = (q = p) => q.locator('#ksbd-play').innerText();
  const waits = (q = p) => q.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  const op = (m, q = p) => q.evaluate(m => KSBDPlay.bag.op(m), m), hero = k => p.evaluate(k => { const h = KSBDPlay.heroes[k]; return { edge: h.edge, guard: h.guard, Def: h.Def, hit: h.hit, HP: h.HP, F: h.F, reach: h.reach, armor: h.armor, gear: h.gear, load: h.loadout, abil: h.abil, slow: !!h.slow, pierce: h.pierce }; }, k);
  const pack = k => p.evaluate(k => KSBDPlay.bag.packOf(k), k), left = k => p.evaluate(k => KSBDPlay.bag.left(k), k);
  const start = async (party, foes = [['rog', 1]]) => { await p.evaluate(([party, foes]) => { KSBDPlay.setup({ party, enc: 'fb', fb: { foes, map: 'alley', lvl: 'standard' }, ask: false, speed: 0, wounds: {}, halo: {} }); }, [party, foes]); await waits(); };
  const setup = async () => { await p.evaluate(() => { KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); }); };
  const S = () => p.evaluate(() => JSON.parse(localStorage['ksbd-play-v1']));

  // ---- a character made in the creator, saved when a sheet still had one-use items: they're gone, and it starts with none
  await p.goto(U + '/rules/creator/'); await p.locator('[data-act=template]').first().waitFor({ state: 'attached' });
  await p.evaluate(() => { const o = JSON.parse(localStorage['ksbd-creator-v1']); Object.assign(o, { name: 'Vo Ten', consumables: ['Herbal brew', 'Fire dust'] }); localStorage['ksbd-creator-v1'] = JSON.stringify(o); }); await p.reload();
  const made = await p.evaluate(() => { const r = JSON.parse(localStorage['ksbd-play-roster-v1']); return Object.values(r)[0]; }), id = made.id, key = 'c:' + id; A.equal(made.kit, undefined); A.equal(made.noKit, true); A.equal(await p.evaluate(() => JSON.parse(localStorage['ksbd-creator-v1']).consumables), undefined);

  // ---- XP and items from the award panel
  await p.goto(U + '/app/'); await tap('[data-game=new]');
  await p.evaluate(k => { Object.assign(KSBDPlay.ui.setup, { party: { [k]: 'me', cutter: 'me' }, speed: 0 }); KSBDPlay._t.render(); }, key); await shot('party');
  await tap('[data-bag=award]'); await p.locator('[data-bagin=n]').fill('5'); await p.locator('[data-bagin=why]').fill('Beat the rog'); await shot('award'); await tap('[data-bag=give]'); A.match(await text(), /Everyone gets 5 XP/);
  A.equal(await left(key), made.xpLeft + 5); A.equal(await left('cutter'), 5);
  await tap('[data-bag=what][data-n=item]'); await p.locator('[data-bagin=to]').selectOption('cutter'); await p.locator('[data-bagin=item]').selectOption('relic:A puresilver pistol'); await p.locator('[data-bagin=n2]').fill('Sorrow'); await shot('award-item'); await tap('[data-bag=give]');
  await p.locator('[data-bagin=item]').selectOption('weapon:Greatsword'); await tap('[data-bag=give]'); await tap('[data-bag=close]');
  A.deepEqual((await pack('cutter')).items.map(x => [x.k, x.of, x.n]), [['relic', 'A puresilver pistol', 'Sorrow'], ['weapon', 'Greatsword', '']]);
  // the creator takes the XP, once
  const q = await ctx.newPage(); await q.goto(U + '/rules/creator/'); const cr = () => q.evaluate(() => { const o = JSON.parse(localStorage['ksbd-creator-v1']); return [o.xpEarned, o.xpGot.length]; });
  await q.locator('text=got 5 XP in play mode').waitFor(); await shot('creator', q); const got = await cr(); A.equal(got[1], 1); await q.reload(); A.deepEqual(await cr(), got); A.equal(await q.locator('text=got 5 XP in play mode').count(), 0);
  const now = await q.evaluate(id => JSON.parse(localStorage['ksbd-play-roster-v1'])[id], id); A.equal(now.xpLeft, made.xpLeft + 5); await q.close();
  await p.bringToFront(); await setup(); A.equal(await left(key), made.xpLeft + 5); // not counted twice

  // ---- gear changes the numbers, and back
  const base = await hero('cutter'), at = (await pack('cutter')).items;
  await tap('[data-bag=open][data-k=cutter]'); await shot('bag'); await tap('[data-bag=on][data-id="' + at[1].id + '"]'); let h = await hero('cutter');
  A.deepEqual([h.edge - base.edge, h.Def - base.Def], [2, 0]); A.equal(h.hit, base.hit - 1); A.match(h.gear, /^Greatsword \(Heavy/); // Medium to Heavy, and two hands
  // the relic takes the same hand; its first Tier I power is free, the next costs XP
  await tap('[data-bag=on][data-id="' + at[0].id + '"]'); h = await hero('cutter'); A.equal(h.reach, 2); A.equal(h.hit, base.hit + 1); A.match(h.gear, /^Sorrow \(Light, ranged; .*Gun/); A.equal(h.edge, base.edge - 1 + 1 + 1); A.deepEqual((await pack('cutter')).on, [at[0].id]);
  const ones = await p.evaluate(() => KSBDPlay.bag.D.relics.find(r => r.name === 'A puresilver pistol').powers.filter(x => x.tier === 1 && !x.needs.length).map(x => x.name));
  await shot('relic'); await tap('[data-bag=wake][data-n="' + ones[0] + '"]'); A.equal(await left('cutter'), 5); await tap('[data-bag=wake][data-n="' + ones[1] + '"]'); A.equal(await left('cutter'), 2); await shot('relic-awake');
  A.match(await op({ op: 'wake', k: 'cutter', id: at[0].id, n: (await p.evaluate(() => KSBDPlay.bag.D.relics.find(r => r.name === 'A puresilver pistol').powers.find(x => x.tier === 2).name)) }), /Needs Tier II/);
  await op({ op: 'sleep', k: 'cutter', id: at[0].id, n: ones[1] }); A.equal(await left('cutter'), 5); await tap('[data-bag=close]');
  // every relic on every hero: nothing breaks, taking it off puts everything back, and a second relic costs a Flame
  const bad = await p.evaluate(key => {
    const X = KSBDPlay, B = X.bag, out = [], P = X.ui.setup.packs, keep = JSON.stringify(P), pick = h => JSON.stringify(Object.assign({}, h, { from: 0 }));
    for (const k of [key, ...Object.keys(X.base).filter(k => !/^c:/.test(k))]) for (const r of B.D.relics) {
      const w = { g: [{ k: 'relic', of: r.name, n: '', pw: r.powers.map(x => x.name) }], aside: [] }, h = B.dress(X.base[k], w), z = pick(X.base[k]);
      for (const f of ['edge', 'guard', 'Def', 'HP', 'F', 'hit', 'reach', 'armor', 'vigmax']) if (!Number.isFinite(h[f]) || h[f] < 0) out.push([k, r.name, f, h[f]]);
      if (h.loadout.length > Math.max(6, X.base[k].loadout.length) || !r.gear) out.push([k, r.name, 'loadout']);
      if (h.F !== X.base[k].F) out.push([k, r.name, 'the first relic is free']);
      const two = B.dress(X.base[k], { g: w.g.concat({ k: 'relic', of: r.name === 'The Holy Ledger' ? 'A contract pen' : 'The Holy Ledger', n: '', pw: [] }), aside: [] }); if (two.F !== Math.max(0, h.F - 1)) out.push([k, r.name, 'second relic', two.F]);
      if (pick(X.base[k]) !== z) out.push([k, r.name, 'changed the hero underneath']);
    }
    return out;
  }, key); A.deepEqual(bad, []);

  // three attuned relics at most: the hero's own counts unless it's put away, wonders and weapons don't, and a saved hero over the limit keeps them all
  const three = await p.evaluate(key => {
    const X = KSBDPlay, B = X.bag, P = X.ui.setup.packs, was = JSON.stringify(P), D = B.D.relics, by = s => D.filter(r => r.gear.slot === s).map(r => r.name), W = by('worn'), G = by('weapon'), b = X.base.cutter, kept = Object.assign({}, b), out = {};
    const set = (names, on, more) => { Object.assign(b, { relic: '', relicAt: '', relicsOther: 0 }, more); P.cutter = { items: names.map((n, i) => ({ id: 'ir' + i, k: n === 'Greatsword' ? 'weapon' : 'relic', of: n, n: '' })), on: on.map(i => 'ir' + i) }; };
    const go = (op, i) => B.op({ op, k: 'cutter', id: 'ir' + i }), on = () => B.packOf('cutter').on.length;
    set([...W.slice(0, 4), G[0], G[1]], []); out.first = [0, 1, 2].map(i => go('on', i)); out.fourth = go('on', 3); out.on = on(); out.swap = [go('off', 0), go('on', 4), go('on', 5), on()];
    set([...W.slice(0, 5)], [0, 1, 2, 3]); X.ui.bag = 'cutter'; X._t.render(); out.old = [on(), go('on', 4), on(), document.querySelector('.kpb').innerText.match(/Attuned to \d of \d relics/)[0]]; X.ui.bag = null; out.fewer = [go('off', 0), go('off', 1), go('on', 4), on()];
    set(W.slice(0, 2), [], { relicAt: 'worn', relicsOther: 1 }); out.sheet = [go('on', 0), go('on', 1), on()];
    set([...W.slice(0, 3), 'Greatsword'], [], { relicAt: 'weapon' }); out.away = [go('on', 3), go('on', 0), go('on', 1), go('on', 2), on(), go('off', 3), go('drop', 3), B.packOf('cutter').items.length];
    set([], [], { relicAt: 'worn', relicsOther: 2 }); const t = D.find(r => r.gear.slot === 'worn' && B.suits('cutter', r.name)); out.trophy = [B.takeTrophy('cutter', t.name), on()];
    Object.assign(b, kept); X.ui.setup.packs = JSON.parse(was); B.regear(); X._t.saveSetup(); X._t.render(); return out;
  }, key);
  A.deepEqual(three.first, ['', '', '']); A.match(three.fourth, /more than three relics/); A.equal(three.on, 3); A.deepEqual(three.swap, ['', '', '', 3]);
  A.equal(three.old[0], 4); A.match(three.old[1], /more than three/); A.deepEqual(three.old.slice(2), [4, 'Attuned to 4 of 3 relics']); A.deepEqual(three.fewer, ['', '', '', 3]);
  A.equal(three.sheet[0], ''); A.match(three.sheet[1], /lists 1 other relic they/); A.equal(three.sheet[2], 1);
  A.deepEqual(three.away.slice(0, 5), ['', '', '', '', 4]); A.match(three.away[5], /takes up their own relic/); A.match(three.away[6], /takes up their own relic/); A.equal(three.away[7], 4); A.deepEqual(three.trophy, ['bag', 0]);
  // the creator: two others beside your own, and a character saved with more keeps them until they lower it
  const c = await ctx.newPage(); await c.goto(U + '/rules/creator/'); const sheet0 = await c.evaluate(() => localStorage['ksbd-creator-v1']);
  const others = async (n, type) => {
    await c.evaluate(([s, n]) => { const o = JSON.parse(s); o.merits = Object.assign({}, o.merits, { Artifact: 2 }); o.relicsOther = n; localStorage['ksbd-creator-v1'] = JSON.stringify(o); }, [sheet0, n]); await c.reload();
    await c.evaluate(() => document.querySelector('[data-act=tab][data-v=gear]').click()); await c.locator('[data-k=relicsOther]').first().waitFor({ state: 'attached' }); await c.evaluate(v => { const e = document.querySelector('[data-k=relicsOther]'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, type);
    return c.evaluate(() => JSON.parse(localStorage['ksbd-creator-v1']).relicsOther);
  };
  A.equal(await others(0, 4), 2); A.equal(await others(4, 5), 4); A.equal(await others(4, 3), 3);
  await c.evaluate(s => { localStorage['ksbd-creator-v1'] = s; }, sheet0); await c.close(); await p.bringToFront();

  // ---- the bag's three places for the next fight: a fourth item waits, and there's no Bring button until one is left behind
  const three0 = await p.evaluate(() => { const P = KSBDPlay.ui.setup.packs, was = JSON.stringify(P); P.cutter = { items: ['Blade poison', 'Thunder egg', 'Fire dust', 'Bottled silence', "Pilgrim's wraps"].map((of, i) => ({ id: 'iu' + i, k: 'use', of, n: '' })) }; KSBDPlay.ui.bag = 'cutter'; KSBDPlay._t.render(); return was; });
  const going = () => p.evaluate(() => [...document.querySelectorAll('.kpb-going > *')].map(x => x.matches('.kpb-empty') ? '' : x.querySelector('b').textContent)), says = i => p.evaluate(i => { const e = document.querySelector('.kpb-acts [data-bag=stay][data-id="iu' + i + '"]'); return e && e.textContent; }, i);
  A.deepEqual(await going(), ['Blade poison', 'Thunder egg', 'Fire dust']); A.equal(await says(3), null); A.equal(await says(0), 'Leave in the bag'); A.equal(await says(4), null);
  await tap('[data-bag=stay][data-id=iu0]'); A.deepEqual(await going(), ['Thunder egg', 'Fire dust', 'Bottled silence']); A.equal(await says(0), null); await tap('[data-bag=stay][data-id=iu3]'); A.deepEqual(await going(), ['Thunder egg', 'Fire dust', '']); A.equal(await says(0), 'Bring to the fight');
  await tap('[data-bag=stay][data-id=iu0]'); A.deepEqual(await going(), ['Blade poison', 'Thunder egg', 'Fire dust']); await shot('places');
  await tap('[data-bag=drop][data-id=iu1]'); A.equal((await pack('cutter')).items.length, 5); await tap('[data-bag=drop][data-id=iu1]'); A.equal((await pack('cutter')).items.length, 4); // thrown away at the second tap
  // the arena has no party's list, so nothing can be given to it there
  const list = () => p.evaluate(() => [...document.querySelectorAll('.kpb-give option')].some(o => o.value === 'party')), camp = c => p.evaluate(c => { const X = KSBDPlay, was = X.ui.setup.camp; X.ui.setup.camp = c; const h = X.bag.html(); X.ui.setup.camp = was; return /value="party"/.test(h); }, c);
  A.equal(await list(), false); A.equal(await camp({ bag: [] }), true); A.equal(await camp({ bag: [], arena: { heroes: {} } }), false);
  await p.evaluate(w => { KSBDPlay.ui.setup.packs = JSON.parse(w); KSBDPlay.ui.bag = null; KSBDPlay.bag.regear(); KSBDPlay._t.saveSetup(); KSBDPlay._t.render(); }, three0);

  // ---- into a fight: the relic is on, its power has a tile or works by itself, and the items have tiles
  for (const it of ['Blade poison', 'Smoke pellet', 'Wine of Lam', 'Black powder charge']) await op({ op: 'award', what: 'item', to: 'cutter', item: 'use:' + it });
  A.equal(await p.evaluate(() => KSBDPlay.bag.packOf('cutter').items.filter(x => x.k === 'use').length), 4);
  await start({ cutter: 'me' }, [['rog', 1], ['thugs', 1]]);
  const unit = () => p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'); return { bag: u.bag, wear: u.wear, F: u.F, st: Object.keys(u.st), vig: u.vig, coated: u.coated, curse: u.cupCurse, traps: g.traps, gp: u.gp.length, acts: g.turn && g.turn.acts, log: g.log.slice(-8).map(l => l.html).join('\n') }; });
  if (await p.evaluate(() => KSBDPlay.state().waiting.kind === 'choose')) { await p.evaluate(() => { const w = KSBDPlay.state().waiting; w.resolve(w.ready[0]); }); await waits(); }
  let u = await unit(); A.deepEqual(u.bag.map(x => x.of), ['Blade poison', 'Smoke pellet', 'Wine of Lam']); A.equal(u.wear.g[0].of, 'A puresilver pistol'); A(u.gp > 0);
  A.equal(await p.evaluate(() => { const g = KSBDPlay.state(); return KSBDPlay._t.action('use:Black powder charge').show(g.units[0]); }), false); // left behind: only three go in
  const act = async (i, o) => { await p.evaluate(([i, o]) => { const t = KSBDPlay.state().turn; t.moved = false; t.used = {}; return KSBDPlay._t.exec(i, o); }, [i, o]); await waits(); return unit(); };
  await shot('fight'); u = await act('use:Blade poison'); A.equal(u.coated, true); u = await act('use:Smoke pellet'); A(u.st.includes('Concealed')); const F0 = u.F; u = await act('use:Wine of Lam'); A.equal(u.F, F0 + 2); A.equal(u.curse, true); A.equal(u.acts, 2);
  A(u.bag.every(x => x.used)); await p.evaluate(() => KSBDPlay._t.undo()); u = await unit(); A.equal(u.bag[2].used, undefined); A.equal(u.F, F0); // Undo gives it back
  // something handed over in the middle of a fight is ready at once
  A.equal(await op({ op: 'award', what: 'item', to: 'cutter', item: 'use:Herbal brew' }), ''); u = await unit(); A.equal(u.bag[3].of, 'Herbal brew');
  await p.evaluate(() => { const g = KSBDPlay.state(); g.units.find(x => x.key === 'cutter').vig = 0; }); u = await act('use:Herbal brew'); A(u.vig > 0 || /drinks/.test(u.log));
  A.match(await op({ op: 'drop', k: 'cutter', id: at[1].id }), /between fights/);
  // the award button is in the game master's tools
  await tap('[data-game=menu]'); await tap('.kg-menu [data-tool=open]'); await tap('.kp-tools [data-bag=award]'); await p.locator('.kpb').waitFor(); await shot('award-fight'); await tap('[data-bag=close]');
  // the fight survives a reload with what they wore, and what was used is gone afterwards
  await p.reload(); await tap('[data-cmd=resume]'); await waits(); A.match((await hero('cutter')).gear, /^Sorrow/);
  await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.key === 'cutter'); u.bag.forEach(x => { x.used = x.of !== 'Wine of Lam'; }); KSBDPlay._t.gmTool({ op: 'end', how: 'win' }); }); await p.waitForFunction(() => KSBDPlay.state().over);
  A.deepEqual((await pack('cutter')).items.filter(x => x.k === 'use').map(x => x.of), ['Wine of Lam', 'Black powder charge', 'Herbal brew']); // the fight went back to the start of the turn, with no room for the brew

  // ---- thrown things, and a charge set as a trap
  const blast = async (item, i, zone) => {
    await p.evaluate(() => { KSBDPlay.ui.setup.packs = {}; }); await setup(); await op({ op: 'award', what: 'item', to: 'cutter', item: 'use:' + item }); await start({ cutter: 'me', monk: 'ai' }, [['rog', 2]]);
    return p.evaluate(async ([i, zone]) => { const g = KSBDPlay.state(), w = g.waiting; if (w.kind === 'choose') { w.resolve(w.ready.find(x => (x.u || x).key === 'cutter') || w.ready[0]); await new Promise(r => setTimeout(r, 60)); } const u = g.units.find(x => x.key === 'cutter'), fs = g.units.filter(x => x.side === 'foe'), z = g.enc.Z[u.pos].links[0]; fs.forEach(f => { f.pos = zone === 'far' ? g.enc.Z.findIndex((q, n) => n !== z && n !== u.pos && g.enc.Z[z].links.includes(n)) : z; f.HP = f.maxHP = 50; f.armor = 0; }); g.enc.Z[z].feats = [{ type: 'cover', name: 'Crates', grade: 'light' }]; await KSBDPlay._t.exec(i, { dest: z }); const mid = [fs.map(f => 50 - f.HP), (g.traps || []).length]; if (zone === 'far') { const from = fs[0].pos; fs[0].pos = z; KSBDPlay._t.zoneEnter(fs[0], from, z); } return { hurt: fs.map(f => 50 - f.HP), st: fs.map(f => Object.keys(f.st)), feats: g.enc.Z[z].feats.length, traps: (g.traps || []).length, mid }; }, [i, zone]);
  };
  let r = await blast('Fire dust', 'use:Fire dust'); A.deepEqual(r.hurt, [2, 2]); A(r.st.every(x => x.includes('Blinded')));
  r = await blast('Black powder charge', 'use:Black powder charge'); A.deepEqual([r.hurt, r.feats], [[4, 4], 0]);
  r = await blast('Black powder charge', 'use:Black powder trap', 'far'); A.deepEqual([r.mid, r.hurt, r.traps, r.feats], [[[0, 0], 1], [4, 0], 0, 0]);
  // every spell a talisman can hold has a tile that runs, for a hero without the Art
  const sp = await p.evaluate(async () => {
    const X = KSBDPlay, out = []; X.ui.setup.packs = {};
    for (const s of X.bag.spells) {
      X.setup({ party: { cutter: 'me' }, enc: 'fb', fb: { foes: [['rog', 1], ['thugs', 1]], map: 'alley', lvl: 'standard' }, ask: false, speed: 0 }); await new Promise(r => setTimeout(r, 25));
      let g = X.state(), w = g.waiting; if (w && w.kind === 'choose') { w.resolve(w.ready[0]); await new Promise(r => setTimeout(r, 25)); }
      const u = g.units.find(x => x.key === 'cutter'), f = g.units.find(x => x.side === 'foe'), a = X._t.action('use:Paper talisman:' + s.name); u.bag = [{ id: 'i1', of: 'Paper talisman', n: '', spell: s.name }]; u.F = 10; f.pos = g.enc.Z[u.pos].links[0]; X.ui.sel = f.id;
      if (!a.show(u)) { out.push([s.name, 'no tile']); continue; } let why = a.avail(u, f); if (why) { f.pos = u.pos; why = a.avail(u, f); } if (why) { out.push([s.name, why]); continue; }
      X._t.exec(a.id, {}); for (let i = 0; i < 20 && (g.busy || X.ui.modal || X.ui.pushPick); i++) { await new Promise(r => setTimeout(r, 15)); const m = document.querySelector('.kp-mbox [data-mopt]:not([disabled]), [data-pushto]'); if (m) m.click(); }
      if (!u.bag[0].used || g.log.some(l => /^Error/.test(l.html))) out.push([s.name, 'did not run', g.log.slice(-1)[0].html]);
    } return [X.bag.spells.length, out];
  }); A(sp[0] > 10); A.deepEqual(sp[1].filter(x => !/nothing to shape|no ally|no fallen|cover|water/.test(x[1])), []);

  // ---- a character from the creator starts with no one-use items, even one added to play mode when sheets had them
  await p.evaluate(k => { KSBDPlay.ui.setup.packs = {}; KSBDPlay._t.saveSetup(); const id = k.slice(2), r = JSON.parse(localStorage['ksbd-play-roster-v1']); Object.assign(r[id], { kit: ['Herbal brew', 'Fire dust'], noKit: false }); localStorage['ksbd-play-roster-v1'] = JSON.stringify(r); }, key); await p.reload();
  await setup(); await start({ [key]: 'me' }); A.deepEqual(await p.evaluate(() => { const u = KSBDPlay.state().units[0]; return [u.bag, u.noKit]; }), [[], true]);
  await p.evaluate(() => KSBDPlay._t.gmTool({ op: 'end', how: 'win' })); await p.waitForFunction(() => KSBDPlay.state().over); await setup();

  // ---- a campaign: loot in a room, handed out, used up, and put back when a lost fight is tried again
  await p.evaluate(() => { KSBDPlay.ui.setup.packs = { cutter: { items: [{ id: 'iown', k: 'weapon', of: 'Greatsword', n: '' }], on: ['iown'] } }; KSBDPlay._t.saveSetup();
    localStorage['ksbd-play-campaigns-v1'] = JSON.stringify({ 'k:loot': { id: 'k:loot', name: 'Loot', at: 1, scenes: [{ id: 'd1', t: 'dungeon', title: 'Vault', rooms: [{ id: 'r1', x: 0, y: 0, title: 'Door', find: 'A brass key', xp: 4, loot: [{ k: 'relic', of: 'Thorn-plate' }, { k: 'use', of: 'Herbal brew' }, { k: 'relic', of: 'Nonsense' }] }] }, { id: 'f1', t: 'fight', src: 'set', enc: 'alley' }, { id: 'g1', t: 'grow', tier: true, xp: 3 }] } }); });
  await p.reload(); await p.evaluate(() => { Object.assign(KSBDPlay.ui.setup, { party: { cutter: 'me', monk: 'me' } }); KSBDPlay._t.saveSetup(); KSBDPlay.campaigns.open('k:loot'); }); await tap('[data-camp=open]'); await p.locator('[data-kpc=loot]').scrollIntoViewIfNeeded(); await shot('builder');
  await p.locator('[data-kpc=loot]').selectOption('weapon:Crossbow'); A.equal(await p.locator('.kpb-loot').count(), 3); await tap('[data-camp=play]'); await tap('[data-game=tab][data-k=fight]');
  A.deepEqual((await pack('cutter')).items, []); // the campaign starts with its own bags
  await tap('[data-camp=take]'); await p.evaluate(() => { document.querySelector('.kpc-bag').open = true; }); await shot('found'); A.match(await text(), /A brass key[\s\S]*Thorn-plate \(relic\)[\s\S]*Herbal brew \(one use\)[\s\S]*Crossbow \(weapon\)/); A.equal(await left('monk'), 4);
  for (const n of [3, 2, 1, 0]) { await p.evaluate(() => { document.querySelector('.kpc-bag').open = true; }); await p.locator('[data-bagin=found][data-id="' + n + '"]').selectOption(n === 2 ? 'monk' : 'cutter'); }
  let cp = await pack('cutter'); A.deepEqual(cp.items.map(x => x.of || x.n), ['Crossbow', 'Thorn-plate', 'A brass key']); await op({ op: 'on', k: 'cutter', id: cp.items[1].id }); A.doesNotMatch((await hero('cutter')).gear, /Thorn-plate/); // the Art of Cutting's Form allows light armour at most (styles.md#armour-in-a-form)
  await op({ op: 'on', k: 'cutter', id: cp.items[0].id }); A.match((await hero('cutter')).gear, /Crossbow/); await op({ op: 'off', k: 'cutter', id: cp.items[0].id });
  await op({ op: 'give', k: 'cutter', id: cp.items[2].id, to: 'party' }); await op({ op: 'give', k: 'cutter', id: cp.items[0].id, to: 'monk' }); A.equal((await pack('monk')).items.length, 2);
  await tap('[data-camp=next]'); const fight = async (how, use) => { await tap('[data-cmd=start]'); await waits(); await p.evaluate(([how, use]) => { if (use) KSBDPlay.state().units.find(x => x.key === 'monk').bag[0].used = true; KSBDPlay._t.gmTool({ op: 'end', how }); }, [how, use]); await p.waitForFunction(() => KSBDPlay.state().over); };
  await fight('lose', true); A.equal((await pack('monk')).items.length, 1); await tap('.kpa-sheet [data-cmd=setup]'); await tap('[data-game=tab][data-k=fight]');
  await op({ op: 'award', what: 'item', to: 'monk', item: 'use:Smoke pellet' }); await tap('[data-cmd=start]'); await waits(); A.deepEqual((await pack('monk')).items.map(x => x.of).sort(), ['Crossbow', 'Herbal brew', 'Smoke pellet']); // back, and the new one kept
  await p.evaluate(() => KSBDPlay._t.gmTool({ op: 'end', how: 'win' })); await p.waitForFunction(() => KSBDPlay.state().over); await tap('.kpa-sheet [data-cmd=setup]'); await tap('[data-camp=next]');
  const up = await S(); A.deepEqual(Object.keys(up.packs).sort(), ['cutter2', 'monk2']); A.equal(await left('monk2'), 7); A.equal(up.camp.xp, 7); A.deepEqual((await pack('cutter2')).items.map(x => x.of), ['Thorn-plate']);
  await p.reload(); A.deepEqual((await pack('cutter')).items.map(x => x.of), ['Greatsword']); // the one-off bags are as they were

  // ---- a friend plays a hero: their bag, a trade, and XP that reaches their own creator
  await p.evaluate(() => { const s = KSBDPlay.ui.setup; s.packs = {}; s.xp = {}; s.party = { cutter: 'me', monk: 'me' }; KSBDPlay._t.saveSetup(); }); await p.reload(); await tap('[data-game=new]'); await tap('[data-game=tab][data-k=friends]'); await tap('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const g = await ctx.newPage(); await g.goto(url); await g.locator('.kp-netname').fill('Ann'); await tap('[data-net=join]', g); await tap('[data-net=sit][data-key=monk]', g); await g.locator('text=Yours: give back').waitFor();
  await tap('[data-net=sit][data-own]', g); await g.locator('[data-net=stand]').nth(1).waitFor(); const gk = await p.evaluate(() => Object.keys(KSBDPlay.ui.setup.party).find(k => /^c:p/.test(k) && KSBDPlay.ui.setup.party[k] === 'me'));
  const before = await p.evaluate(id => (JSON.parse(localStorage['ksbd-play-xp-v1'])[id] || { list: [] }).list.length, id);
  await op({ op: 'award', what: 'item', to: 'monk', item: 'relic:An iron begging bowl' }); await op({ op: 'award', what: 'xp', to: 'all', n: 3 }); await p.evaluate(() => KSBDPlay._t.render());
  await g.locator('[data-bag=open][data-k=monk]:has-text("3 XP")').waitFor(); await tap('[data-bag=open][data-k=monk]', g); await tap('[data-bag=on]', g); await g.locator('[data-bag=off]').waitFor(); await tap('[data-bag=wake]', g); await g.locator('[data-bag=sleep]').waitFor(); await shot('guest-bag', g);
  A.equal((await pack('monk')).on.length, 1); A.equal(await op({ op: 'on', k: 'cutter', id: 'x' }), "That's no longer in the bag.");
  await g.evaluate(() => KSBDPlay.net.bag({ op: 'award', what: 'xp', to: 'all', n: 50 })); await p.waitForTimeout(150); A.equal(await left('cutter'), 3); // only who runs the foes can award
  await g.waitForFunction(([id, n]) => (JSON.parse(localStorage['ksbd-play-xp-v1'])[id] || { list: [] }).list.length > n, [id, before]); A.equal(await left(gk), (await p.evaluate(k => KSBDPlay.base[k].xpLeft, gk)) + 3);
  await p.bringToFront(); await tap('[data-game=tab][data-k=fight]'); await p.evaluate(() => { KSBDPlay.ui.setup.enc = 'alley'; KSBDPlay._t.render(); }); await tap('[data-cmd=start]'); await waits(); await g.locator('.kpa-map').waitFor();
  A.match(await g.evaluate(() => KSBDPlay.heroes.monk.gear), /begging bowl/);
  A.deepEqual(errs, []); console.log('ok: awards, creator XP, bags, relics, one-use items, talismans, campaign loot, a friend\'s bag'); await b.close(); srv.close();
})().catch(async e => { console.error(e); const pg = at0.p; if (pg) { console.error(await pg.evaluate(() => { const g = window.KSBDPlay && KSBDPlay.state(), m = KSBDPlay.ui.modal; return JSON.stringify([KSBDPlay.ui.screen, m && [m.title, m.body], g && [g.over, g.busy, g.waiting && g.waiting.kind, g.log.slice(-4).map(l => l.html)]]); }).catch(String)); if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'bags-failed.png') }).catch(() => 0); } process.exit(1); });
