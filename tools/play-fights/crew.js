// The Boss's crew and Lieutenant: tapped on the map and moved during the Boss's own turn.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/crew.js /tmp/site [screenshot folder]   (ONLY=3d|flat|phone|page|room)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
const phone = Object.assign({}, devices['iPhone 14']); delete phone.defaultBrowserType;
const wide = { viewport: { width: 1440, height: 900 } };
const kinds = [['3d', wide, 'on', '/app/'], ['flat', wide, 'off', '/app/'], ['phone', phone, 'off', '/app/'], ['page', { viewport: { width: 1200, height: 1400 } }, 'off', '/rules/play/']];
const open = async (b, opt, d3) => { const p = await (await b.newContext(opt)).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.stack)); await p.addInitScript(d => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', d); }, d3); return p; };
const st = p => p.evaluate(() => { const g = KSBDPlay.state(), t = g.turn || {}, u = t.u || {}, one = x => x && { id: x.id, F: x.F, pos: x.pos, HP: x.HP, bodies: x.bodies, acted: x.acted, ctrl: x.ctrl, purse: x.purse };
  return { who: u.crew ? 'crew' : u.lieut ? 'lieut' : u.crewId ? 'boss' : u.key, wait: g.waiting && g.waiting.kind, waits: g.waiting && g.waiting.u && g.waiting.u.id === u.id, acts: t.acts, moved: t.moved, pressed: t.pressed, struck: t.struck, no: t.no, tno: g.turnNo, boss: one(g.units.find(x => x.crewId)), crew: one(g.units.find(x => x.crew)), lieut: one(g.units.find(x => x.lieut)), foe: one(window.F && F[0]), round: g.round, side: g.side, log: g.log.slice(-6).map(l => l.html.replace(/<[^>]*>/g, '')).join(' | ') }; });
// a Boss's turn, with one foe in the same hex; lieut: with a Lieutenant too
const start = async (p, lieut, more) => {
  await p.evaluate(([lieut, more]) => { const v = KSBDPlay.heroes.boss, abil = v.abil.concat('Lieutenant'), k = lieut ? 'c:b' : 'boss';
    if (lieut) { const c = Object.assign({}, v, { id: 'b', name: 'Vorga', atags: ['Unarmed', 'Smashing'], sigSlot: 'Action', abil, plan: { always: abil.filter(n => !v.loadout.includes(n)).map(name => ({ name, text: '' })), actions: v.loadout.map(name => ({ name, text: '' })) } }); delete c.base; localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ b: c })); }
    KSBDPlay.setup(Object.assign({ party: { [k]: 'me' }, mode: 'solo', enc: 'bridge', ask: false, speed: 0, confirm: true, hideFoes: false }, more)); }, [lieut, more || {}]);
  await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.crewId) || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  await p.evaluate(() => { const g = KSBDPlay.state(), D = g.enc.D, mid = g.enc.Z.findIndex(z => z.name === 'Mid deck'), far = D[mid].findIndex(n => n >= 2); window.F = g.units.filter(x => x.side === 'foe');
    g.units.forEach(x => { if (x.side === 'pc') x.pos = mid; }); F.forEach((f, i) => { f.HP = f.maxHP = 200; if (f.kind === 'mob') f.bodies = f.startBodies = 30; f.intReady = false; f.pos = i ? far : mid; }); KSBDPlay.ui.sel = F[0].id; KSBDPlay._t.render(); });
};
async function run(b, [name, opt, d3, url]) {
  const p = await open(b, opt, d3), touch = name === 'phone', ok = (c, m, s) => A.ok(c, name + ': ' + m + ' ' + JSON.stringify(s));
  await p.goto('http://localhost:' + srv.address().port + url);
  const go = async lieut => { await start(p, lieut); if (name === '3d') { await p.waitForFunction(() => KSBDPlay.d3.now); await p.waitForTimeout(700); } };
  const press = async l => { if (touch) await l.tap(); else await l.click(); await p.waitForFunction(() => !KSBDPlay.state().busy); await p.waitForTimeout(name === '3d' ? 500 : 120); };
  const tile = id => p.locator('.kp-tile[data-act="' + id + '"]').first(), end = () => p.locator('[data-cmd="end"]:visible').first();
  const tok = async id => {
    const at = () => p.evaluate(id => { const r = document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] :is(.kp-body3, .kp-av)').getBoundingClientRect(); for (const [fx, fy] of [[.5, .5], [.5, .3], [.3, .5], [.7, .5], [.5, .8], [.2, .2], [.8, .2]]) { const x = r.left + r.width * fx, y = r.top + r.height * fy, e = document.elementFromPoint(x, y), t = e && e.closest('.kp-tok'); if (t && t.dataset.unit === id) return [x, y]; } return null; }, id);
    let q = await at();
    if (!q && name !== '3d') { await p.evaluate(id => document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"]').scrollIntoView({ block: innerWidth < 600 ? 'nearest' : 'center', inline: 'nearest' }), id); q = await at(); }
    A.ok(q, name + ': nowhere to tap ' + id); if (touch) await p.touchscreen.tap(...q); else await p.mouse.click(...q);
    await p.waitForFunction(() => !KSBDPlay.state().busy); await p.waitForTimeout(name === '3d' ? 500 : 120);
  };
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); };
  let s;

  // ---- tap the crew, move it, attack with it, and go back to the Boss, whose turn is as it was
  await go(false); s = await st(p); ok(s.who === 'boss' && s.acts === 2, 'the Boss is up', s); await shot('boss');
  await tok(s.crew.id); s = await st(p); ok(s.who === 'crew' && s.waits && s.acts === 2 && !s.moved && s.no === s.tno, 'a tap on the crew', s); await shot('crew');
  const from = s.crew.pos, bossAt = s.boss.pos;
  await press(tile('Crew Press')); await tok(s.foe.id); s = await st(p); ok(s.pressed && s.acts === 1 && s.boss.pos === bossAt, 'its Press', s);
  await tok(s.boss.id); s = await st(p); ok(s.who === 'boss' && s.acts === 2 && !s.pressed && !s.moved, 'back to the Boss, nothing spent', s);
  await press(tile('Press')); await tok(s.foe.id); s = await st(p); ok(s.pressed && s.acts === 1, 'the Boss Presses', s);
  await tok(s.crew.id); s = await st(p); ok(s.who === 'crew' && s.acts === 1 && s.pressed, 'the crew has what it had left', s);

  // ---- Undo reaches back across them
  const undo = async () => { await p.evaluate(() => document.querySelector('[data-cmd="undo"]').click()); await p.waitForTimeout(150); return st(p); };
  s = await undo(); ok(s.who === 'boss' && s.waits && s.acts === 2 && !s.pressed, 'Undo takes back the Boss\'s Press', s);
  s = await undo(); ok(s.who === 'crew' && s.waits && s.acts === 2 && !s.pressed, 'and then the crew\'s', s);

  // ---- a tap on a lit zone moves the crew, not the Boss
  await go(false); s = await st(p); await tok(s.crew.id); await p.evaluate(() => { F.forEach(f => { f.pos = F[1].pos; }); KSBDPlay._t.render(); });
  const z = await p.evaluate(() => { const e = [...document.querySelectorAll('.kp-board .kp-col.kp-reach')].find(e => !e.querySelector('.kp-tok')); return +e.dataset.col; });
  await p.evaluate(z => document.querySelector('.kp-board .kp-col[data-col="' + z + '"]').click(), z); await p.waitForTimeout(name === '3d' ? 700 : 200);
  s = await st(p); ok(s.crew.pos === z && s.boss.pos === from && s.moved, 'the crew walks', s);

  // ---- it does nothing by itself, and End turn says so once
  await go(false); s = await st(p); const f0 = await p.evaluate(() => F.map(f => [f.HP, f.bodies, f.F]).join());
  await press(end()); s = await st(p); ok(s.who === 'boss' && s.wait === 'act', 'End turn waits', s);
  ok(/crew hasn't acted yet/.test(await p.locator('.kp-gangask:visible').first().textContent()) && /End anyway/.test(await end().textContent()), 'and says why', s); await shot('remind');
  await p.evaluate(() => { const g = KSBDPlay.state(); window.saw = []; const l = g.log.push.bind(g.log); g.log.push = x => { window.saw.push(x.html); return l(x); }; });
  await press(end()); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g.over || g.round > 1 || g.side === 'foe'; }, null, { timeout: 60000 });
  s = await p.evaluate(() => ({ said: window.saw.map(h => h.replace(/<[^>]*>/g, '')) })); ok(!s.said.some(l => /crew (piles|Press|Strike|moves|sprints)/i.test(l)), 'the crew stood still', s);

  // ---- once it has done something there's no reminder, and one End turn ends them all
  await go(false); s = await st(p); await tok(s.crew.id); await press(tile('Crew Press')); await tok(s.foe.id); await press(end());
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g.over || !(g.waiting && g.turn && g.turn.gang && g.round === 1); }, null, { timeout: 60000 });

  // ---- the crew gone in the middle of its turn: back to the Boss
  await go(false); s = await st(p); await tok(s.crew.id); await p.evaluate(() => { const g = KSBDPlay.state(), c = g.units.find(x => x.crew); c.bodies = 1; c.st.Bleeding = { left: 9 }; c.thr = 1; KSBDPlay._t.render(); });
  await press(tile('Crew Press')); await tok(s.foe.id); s = await st(p); ok(s.who === 'boss' && s.waits && s.acts === 2, 'the crew bled out', s);

  // ---- the Lieutenant: one action, with the Boss's Flame
  await go(true); s = await st(p);
  if (s.lieut) {
    ok(s.lieut.F === 0, 'it holds no Flame until you turn to it', s);
    await tok(s.lieut.id); s = await st(p); ok(s.who === 'lieut' && s.acts === 1 && s.lieut.F === s.boss.F, 'the Lieutenant', s); await shot('lieutenant');
    const F0 = s.boss.F; await press(tile('Press')); await tok(s.foe.id); s = await st(p); ok(s.pressed && s.acts === 0 && s.boss.F > F0, 'its Press feeds the Boss', s);
    const F1 = s.boss.F; await press(p.locator('[data-gang="' + s.boss.id + '"]:visible').first()); s = await st(p); ok(s.who === 'boss' && s.boss.F === F1 && s.lieut.F === 0, 'the buttons do the same', s);
  } else A.fail(name + ': no Lieutenant');
  A.deepEqual(p.errs, [], name); console.log('ok: ' + name); await p.context().close();
}
// a friend plays the Boss in a room, leaves in the middle, and the computer finishes the crew's turn
async function room(b) {
  const ctx = await b.newContext(wide), mk = async () => { const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.stack)); await p.addInitScript(() => { if (location.href === 'about:blank') return; window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); }); return p; }, url = 'http://localhost:' + srv.address().port + '/rules/play/';
  const H = await mk(); await H.goto(url); await H.evaluate(() => { Object.assign(KSBDPlay.ui.setup, { party: { boss: 'me', cutter: 'me' }, enc: 'bridge', speed: 0, ask: false, mode: 'party' }); KSBDPlay._t.render(); });
  await H.click('[data-net="open"]'); const code = await H.textContent('.kp-netcode');
  const G = await mk(); await G.goto(url + '?join=' + code); await G.waitForFunction(() => KSBDPlay.net.on || document.querySelector('.kp-netname')); if (await G.locator('.kp-netname').count()) { await G.fill('.kp-netname', 'Ana'); await G.click('[data-net="join"]'); }
  await G.click('[data-net="sit"][data-key="boss"]'); await G.waitForSelector('[data-net="stand"][data-key="boss"]'); await H.bringToFront(); await H.click('[data-cmd="start"]');
  await H.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'boss')); return w && w.kind === 'act' && w.u.key === 'boss'; }); await G.waitForSelector('[data-gang]');
  A.equal(await H.locator('[data-gang]').count(), 0, 'the host can\'t move them');
  const id = await H.evaluate(() => KSBDPlay.state().units.find(u => u.crew).id);
  await G.evaluate(id => document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"]').click(), id); await H.waitForFunction(() => KSBDPlay.state().turn.u.crew); await G.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.crew; });
  const was = await H.evaluate(() => KSBDPlay.state().turn.u.pos); await G.locator('.kp-moves [data-move]').first().click(); await H.waitForFunction(w => KSBDPlay.state().turn.u.pos !== w, was);
  await G.waitForFunction(() => KSBDPlay.state().waiting && KSBDPlay.state().turn.moved);
  const bossId = await H.evaluate(() => KSBDPlay.state().turn.lead); await G.locator('[data-gang="' + bossId + '"]').first().click(); await H.waitForFunction(() => KSBDPlay.state().turn.u.key === 'boss');
  await G.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.u && w.u.key === 'boss'; }); await G.evaluate(id => document.querySelector('[data-gang="' + id + '"]').click(), id); await H.waitForFunction(() => KSBDPlay.state().turn.u.crew);
  await G.goto('about:blank'); await H.waitForFunction(() => document.querySelector('.kp-netmenu [data-net="mode"][data-v="ai"]'), null, { timeout: 15000 }); await H.click('.kp-netmenu [data-net="mode"][data-v="ai"]');
  await H.waitForFunction(() => { const g = KSBDPlay.state(); return g.over || !(g.turn && g.turn.gang); }, null, { timeout: 60000 });
  A.deepEqual(H.errs.concat(G.errs), []); console.log('ok: room'); await ctx.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), only = process.env.ONLY; let bad = 0;
  const bang = n => e => { bad++; console.log('FAIL ' + n + ': ' + e.stack.split('\n').slice(0, 8).join('\n')); };
  await Promise.all(kinds.filter(k => !only || k[0] === only).map(k => run(b, k).catch(bang(k[0]))));
  if (!only || only === 'room') await room(b).catch(bang('room'));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
