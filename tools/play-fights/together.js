// Shared fights, played in two tabs of one browser by tapping what's on screen:
//   node tools/play-fights/together.js <built site> [fights per map] [seed] [map ids, comma-separated]
// Through the relay instead, with each player in a browser of their own:
//   (cd relay && npx wrangler dev --port 8799 --var ORIGINS:http://localhost:8123)
//   RELAY=ws://localhost:8799 node tools/play-fights/together.js <built site> ...
// (PORT changes the site's port, to run several at once; list each in ORIGINS.)
// First a few set checks (join, whose turn, whose question, undo, leaving and
// coming back, bringing your own hero), then random fights on every map. After
// each tap has settled, the guest's copy must match the host's fight, and the
// two must never both be able to act on the same turn or question.
const { chromium } = require('playwright');
const http = require('http'), net = require('net'), fs = require('fs'), path = require('path');
const RELAY = process.env.RELAY || '';
const root = process.argv[2], PER = +(process.argv[3] || 1), SEED = +(process.argv[4] || 1), ONLY = (process.argv[5] || '').split(',').filter(Boolean);
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(RELAY ? +(process.env.PORT || 8123) : 0);
// the guest reaches the relay through here, so the checks can cut their connection
let cutOff = false; const lines = new Set();
const wire = RELAY && net.createServer(c => { if (cutOff) return c.destroy(); const r = net.connect(+new URL(RELAY).port, '127.0.0.1'); lines.add(c); c.on('close', () => { lines.delete(c); r.destroy(); }); r.on('close', () => c.destroy()); c.on('error', () => {}); r.on('error', () => {}); c.pipe(r); r.pipe(c); }).listen(0);

// what a tab shows and holds, in a form two tabs can be compared by
const view = () => {
  const g = KSBDPlay.state(), ui = KSBDPlay.ui;
  if (!g || ui.screen !== 'play') return { screen: ui.screen };
  const vis = s => [...document.querySelectorAll('#ksbd-play ' + s)].filter(e => e.offsetParent && !e.disabled).length;
  return { screen: 'play', over: g.over, busy: g.busy, turnNo: g.turnNo,
    fight: JSON.stringify({ r: g.round, o: g.over, t: g.turn && g.turn.u && g.turn.u.id, a: g.turn && g.turn.acts, w: g.waiting && [g.waiting.kind, g.waiting.u && g.waiting.u.id, (g.waiting.opts || []).map(o => o.key).join()], gm: g.gm || "", m: ui.modal ? [ui.modal.title, ui.modal.body, ui.modal.opts.map(o => [o.label, o.text])] : null, p: !!ui.pushPick,
      u: g.units.map(u => [u.id, u.name, u.pid || null, u.HP, u.bodies, u.F, u.halo, u.pos, u.acted, !!u.down, !!u.gone, Object.keys(u.st).sort()]), z: g.enc.Z.map(z => (z.feats || []).length), l: [g.log.length, (g.log[g.log.length - 1] || {}).html, g.log.reduce((n, l) => n + String(l.html).length, 0)] }),
    can: { modal: vis('.kp-mopt'), push: vis('[data-pushto]'), end: vis('[data-cmd="end"]'), pick: vis('[data-pick]'), foe: vis('[data-gmgo="end"]') } };
};
// tap something sensible at random
const tap = seed => {
  let x = window.__s = (window.__s || seed) * 48271 % 2147483647; const rnd = n => { x = window.__s = window.__s * 48271 % 2147483647; return x % n; };
  const all = s => [...document.querySelectorAll('#ksbd-play ' + s)].filter(e => e.offsetParent && !e.disabled && !e.getAttribute('aria-disabled'));
  const go = l => { if (!l.length) return null; const e = l[rnd(l.length)], d = Object.assign({}, e.dataset); e.click(); return d; };
  const g = KSBDPlay.state();
  if (all('.kp-mopt').length) return go(all('.kp-mopt.kp-main').length && rnd(3) ? all('.kp-mopt.kp-main') : all('.kp-mopt'));
  if (all('[data-pushto]').length) return go(all('[data-pushto]'));
  if (all('.kp-pending [data-go]').length) return go(all('.kp-pending [data-go]'));
  if (all('.kp-pending [data-cancel]').length) return go(all('.kp-pending [data-cancel]'));
  if (all('[data-pick]').length) return go(all('[data-pick]'));
  if (all('.kp-pending [data-gmgo]').length) return go(all('.kp-pending [data-gmgo]'));
  if (all('[data-gang]:not(.kp-on)').length && rnd(5) === 0) return go(all('[data-gang]:not(.kp-on)')); // the Boss and the crew
  if (all('[data-gmgo="end"]').length) { // running the foes
    const near = all('.kp-tg-in[data-tgt]').filter(e => !e.classList.contains('kp-on')), hit = all('.kp-tile[data-gmo]').filter(e => !/^(Guard Up|Gather|Ready)/.test(e.dataset.gmo)), mv = all('.kp-moves [data-gmgo]');
    if (rnd(15) === 0) return go(all('[data-gmgo="auto"]'));
    return go(near.length && rnd(4) === 0 ? near : hit.length && rnd(4) ? hit : mv.length && rnd(4) ? mv : rnd(3) && all('.kp-tile[data-gmo]').length ? all('.kp-tile[data-gmo]') : all('[data-gmgo="end"]'));
  }
  if (!all('[data-cmd="end"]').length) return null;
  const me = g.waiting.u, near = g.units.filter(f => f.side === 'foe' && !f.gone && !f.down && (f.kind !== 'mob' || f.bodies > 0)).sort((a, b) => g.enc.D[a.pos][me.pos] - g.enc.D[b.pos][me.pos])[0];
  if (near && KSBDPlay.ui.sel !== near.id) { const b = all('[data-tgt="' + near.id + '"]')[0]; if (b) { b.click(); return { tgt: near.id }; } }
  const tiles = all('.kp-tile[data-act]'), moves = all('[data-move]').filter(e => near && g.enc.D[+e.dataset.move][near.pos] < g.enc.D[me.pos][near.pos]);
  if (rnd(12) === 0 && all('[data-cmd="undo"]').length && !window.__undone) { window.__undone = 1; return go(all('[data-cmd="undo"]')); }
  const hit = tiles.filter(e => /^(Press|Strike)$/.test(e.dataset.act));
  window.__n = (window.__n || 0) + 1;
  if (window.__turn !== g.turnNo) { window.__turn = g.turnNo; window.__n = 0; window.__undone = 0; }
  if (window.__n > 14) return go(all('[data-cmd="end"]'));
  if (moves.length && rnd(3)) return go(moves);
  if (hit.length && rnd(4)) return go(hit);
  return go(tiles.length && rnd(6) ? tiles : all('[data-cmd="end"]'));
};

(async () => {
  const sounds = new Set(), b = await chromium.launch(), errs = [], room = async relay => { const c = await b.newContext({ viewport: { width: 1200, height: 1000 } }); c.setDefaultTimeout(RELAY ? 15000 : 5000); await c.addInitScript(u => { window.KSBD_RELAY = u; }, relay);
    await c.exposeFunction('heardSound', (guest, n) => { if (guest) sounds.add(n); });
    await c.addInitScript(() => { let v; Object.defineProperty(window, 'KSBDSound', { get: () => v, set: x => { v = x; const was = x.play; x.play = (n, l, o) => { window.heardSound(!!(window.KSBDPlay && KSBDPlay.net.guest), n); was(n, l, o); }; } }); }); return c; };
  const hostCtx = await room(RELAY), guestCtx = RELAY ? await room('ws://localhost:' + wire.address().port) : hostCtx;
  const page = async (url, ctx) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection to/.test(m.text())) errs.push(m.text()); }); await p.goto(url); return p; };
  const url = 'http://localhost:' + srv.address().port + '/rules/play/';
  let bad = 0, n = 0;
  const ok = (name, v, more) => { n++; if (v !== true) { bad++; console.log('FAIL ' + name + ': got ' + JSON.stringify(v) + (more ? ' ' + more : '')); } };
  const H = await page(url, hostCtx);
  await H.click('[data-net="open"]'); await H.waitForFunction(() => /is open/.test(document.querySelector('.kp-netroom').textContent));
  const code = await H.textContent('.kp-netcode');
  const guest = async (name) => { const p = await page(url + '?join=' + code, guestCtx); await p.fill('.kp-netname', name); await p.click('[data-net="join"]'); await p.waitForSelector('[data-net="sit"]'); return p; };
  let A = await guest('Ana');
  const settle = async () => { // both tabs quiet and alike
    let last = '';
    for (let i = 0; i < (RELAY ? 1500 : 400); i++) {
      const [h, a] = [await H.evaluate(view), await A.evaluate(view)];
      if (h.fight === a.fight && (h.over || !h.busy || h.can && h.can.modal + h.can.push + a.can.modal + a.can.push) && h.fight === last) return [h, a];
      last = h.fight; await new Promise(r => setTimeout(r, 5));
    }
    const [h, a] = [await H.evaluate(view), await A.evaluate(view)];
    errs.splice(0).forEach(e => console.log('page error: ' + e)); throw new Error('the tabs differ or never settle\n host  ' + h.fight + '\n guest ' + (a.fight || a.screen));
  };
  const start = async (enc, o) => { await H.evaluate(([enc, o]) => { const s = KSBDPlay.ui.setup; Object.assign(s, { enc, speed: 0, wounds: {}, halo: {}, scars: {} }, o || {}); KSBDPlay._t.render(); }, [enc, o]); await H.click('[data-cmd="start"]'); await A.waitForFunction(() => KSBDPlay.ui.screen === 'play'); return settle(); };
  const back = async () => { await H.evaluate(() => { KSBDPlay.ui.modal = KSBDPlay.ui.pushPick = null; document.querySelector('[data-cmd="setup"]').click(); }); await A.waitForFunction(() => KSBDPlay.ui.screen === 'together'); };

  // ---------------------------------------------------------- set checks
  await H.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me', angel: 'me', white: 'ai' }; KSBDPlay._t.render(); });
  await A.click('[data-net="sit"][data-key="monk"]'); await A.waitForSelector('[data-net="stand"][data-key="monk"]');
  let [h, a] = await start('bridge');
  ok('both may pick who goes first', h.can.pick > 0 && a.can.pick > 0);
  ok('the guest is offered only their hero and the computer\'s', await A.evaluate(() => [...new Set([...document.querySelectorAll('[data-pick]')].map(e => KSBDPlay.state().units.find(u => u.id === e.dataset.pick).key))].sort().join()) === 'monk,white');
  await A.locator('[data-pick]').first().click(); [h, a] = await settle();
  ok('the guest\'s turn is the guest\'s', a.can.end > 0 && h.can.end === 0);
  ok('the host sees who is playing', /Ana is playing/.test(await H.textContent('.kp-wait')));
  const pos0 = await A.evaluate(() => KSBDPlay.state().waiting.u.pos);
  await A.locator('[data-move]').first().click(); await settle();
  ok('a move from the guest lands', await H.evaluate(p => KSBDPlay.state().waiting.u.pos !== p, pos0));
  await A.locator('[data-cmd="undo"]').first().click(); await settle();
  ok('and Undo takes it back', await H.evaluate(p => KSBDPlay.state().waiting.u.pos === p, pos0));
  ok('Undo is not offered with nothing to take back', await A.locator('[data-cmd="undo"]').count() === 0);
  // what the page itself would refuse, the host refuses too
  const cheat = m => A.evaluate(m => KSBDPlay.net.act(m), m).then(settle);
  await cheat({ k: 'act', id: 'Strike', o: { wager: 99 }, sel: 'nobody' });
  await cheat({ k: 'move', to: 999 });
  ok('nonsense from a guest changes nothing', await H.evaluate(p => { const w = KSBDPlay.state().waiting; return w.u.pos === p && w.u.key === 'monk'; }, pos0));
  await A.locator('[data-cmd="end"]').first().click(); [h, a] = await settle();
  // an attack two players can answer: the host's Cutter borrows the White Hand's Fold Away
  await H.evaluate(() => {
    const g = KSBDPlay.state(), X = KSBDPlay._t, by = k => g.units.find(u => u.key === k), f = g.units.find(u => u.side === 'foe');
    [by('monk'), by('angel'), by('cutter')].forEach(u => { u.pos = f.pos; u.intReady = true; u.F = 6; u.HP = u.maxHP; });
    by('cutter').tpl = 'white';
    window.__w = g.waiting; f.F = 3; X.rng.queue = [0.99, 0.99, 0.99, 0.99, 0.5, 0.5]; window.__done = 0; g.waiting = null; g.busy = true;
    X.strike(f, by('monk'), 3, {}).then(() => { window.__done = 1; g.busy = false; g.waiting = window.__w; X.render(); });
  });
  [h, a] = await settle();
  const labels = p => p.evaluate(() => [...document.querySelectorAll('.kp-mopt')].map(e => e.textContent).join('|'));
  // Gub stands in The Circle, so his player is asked about the Turn first, and isn't told the wager
  ok('the Turn is asked of the one Struck, before the wager', /Stake \d/.test(await labels(A)) && !/Stake/.test(await labels(H)) && !/wagering/.test(await A.textContent('.kp-modal')), await labels(A));
  await A.locator('.kp-mopt', { hasText: "Don't turn it" }).click(); [h, a] = await settle();
  const lh = await labels(H), la = await labels(A);
  ok('each is asked about their own interrupts', /Fold Away \(/i.test(lh) && !/Fold Away \(/i.test(la) && /Clash/i.test(la) && !/Clash/i.test(lh), lh + ' // ' + la);
  await H.locator('.kp-mopt', { hasText: 'Let it happen' }).click(); [h, a] = await settle();
  ok('one pass still waits for the other', h.can.modal === 0 && a.can.modal > 0 && await H.evaluate(() => window.__done) === 0);
  ok('the host is told who is being asked', /Waiting for Ana/.test(await H.textContent('.kp-netwait')));
  await A.locator('.kp-mopt', { hasText: 'Let it happen' }).click(); await settle();
  ok('both passes let it happen', await H.evaluate(() => window.__done) === 1);
  // a push the guest aims
  await H.evaluate(() => { const g = KSBDPlay.state(), X = KSBDPlay._t, m = g.units.find(u => u.key === 'monk'), f = g.units.find(u => u.side === 'foe'); window.__p = undefined; g.waiting = null; const z = g.enc.Z.find(z => { m.pos = f.pos = z.i; m.prevPos = undefined; return X.pushChoices(f, m).length > 1; }); X.pushPick(f, m).then(c => { window.__p = c && c.c; g.waiting = window.__w; X.render(); }); });
  [h, a] = await settle();
  ok('only the pusher aims a push', a.can.push > 1 && h.can.push === 0);
  const to = await A.locator('[data-pushto]').last().getAttribute('data-pushto'); await A.locator('[data-pushto]').last().click(); await settle();
  ok('and it goes where they said', await H.evaluate(() => window.__p) === +to);
  // a question the guest answers by tapping a hex, and one by tapping a foe
  await H.evaluate(() => { const g = KSBDPlay.state(), m = g.units.find(u => u.key === 'monk'), z = g.enc.Z[m.pos].links[0]; window.__w2 = g.waiting; g.waiting = null; window.__q = undefined; KSBDPlay._t.askModal(m, 'Where to?', '', [{ label: g.enc.Z[z].name, v: z + 1, z }, { label: 'Stay here', v: 0 }]).then(v => { window.__q = v; }); });
  await settle();
  const lit = (p, s) => p.locator('.kp-board ' + s).count();
  ok('a hex to pick is lit for the one asked only', await lit(A, '.kp-zpick') === 1 && await lit(H, '.kp-zpick') === 0);
  const hex = await A.evaluate(() => { const e = document.querySelector('.kp-board .kp-zpick'); e.querySelector('.kp-hexp').dispatchEvent(new MouseEvent('click', { bubbles: true })); return +e.dataset.col; }); await settle();
  ok('and a tap on it answers', await H.evaluate(() => window.__q) === hex + 1);
  await H.evaluate(() => { const g = KSBDPlay.state(), m = g.units.find(u => u.key === 'monk'); window.__q = undefined; KSBDPlay._t.askModal(m, 'Who?', '', g.units.filter(u => u.side === 'foe').map(f => ({ label: f.name, v: f })).concat([{ label: 'Nobody', v: null }])).then(v => { window.__q = v && v.id; }); });
  await settle(); const who = await A.evaluate(() => { const e = document.querySelector('.kp-board .kp-tok.kp-tgtable'); if (e) e.click(); return e && e.dataset.unit; }); await settle();
  ok('and so does a tap on a foe', who && await H.evaluate(() => window.__q) === who);
  await H.evaluate(() => { KSBDPlay.state().waiting = window.__w2; });
  // the guest's tab goes, mid-question, and comes back
  await H.evaluate(() => { const g = KSBDPlay.state(); g.waiting = window.__w; KSBDPlay._t.render(); });
  const heroOf = () => H.evaluate(() => KSBDPlay.state().units.find(u => u.key === 'monk').pid);
  const pid = await heroOf();
  await H.evaluate(() => { const g = KSBDPlay.state(), X = KSBDPlay._t, m = g.units.find(u => u.key === 'monk'), f = g.units.find(u => u.side === 'foe'); g.waiting = null; g.busy = true; f.F = 3; m.intReady = true; m.pos = f.pos; X.rng.queue = [0.99]; X.strike(f, m, 3, {}).then(() => { g.busy = false; g.waiting = window.__w; X.render(); }); });
  await settle(); await A.goto('about:blank'); await H.waitForFunction(() => document.querySelectorAll('.kp-mopt').length > 0);
  ok('the host answers for someone who left', true);
  await A.goto(url + '?join=' + code); await A.waitForFunction(() => KSBDPlay.ui.screen === 'play'); [h, a] = await settle();
  ok('a reload gets the hero and the question back', /Stake \d/.test(await labels(A)) && !/Stake|Gub/.test(await labels(H)) && await heroOf() === pid);
  await A.locator('.kp-mopt').last().click(); [h] = await settle(); if (h.can.modal) await H.locator('.kp-mopt').last().click(); await settle(); await back();
  // your own character
  await A.evaluate(() => localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ abc: { name: 'Zed <i>', model: 'saar', title: 'Zed', path: 'Violence', disc: 'The Hunter', tier: 1, Def: 7, HP: 20, armor: 0, guard: 3, edge: 2, F: 2, abil: [], loadout: [], gear: 'Sword', form: '', sig: '', conv: 'x', plan: { actions: [] } } })));
  await A.click('[data-net="stand"][data-key="monk"]'); await H.evaluate(() => { KSBDPlay.ui.setup.party.monk = 'off'; KSBDPlay._t.render(); });
  await A.click('[data-net="sit"][data-own]'); await A.waitForSelector('[data-net="stand"]');
  await start('alley');
  ok('a guest can bring their own character', await H.evaluate(() => KSBDPlay.state().units.some(u => u.name === 'Zed ‹i›' && u.custom && u.pid !== 'host')));
  for (const t of [H, A]) ok('in the model they picked, for the ' + (t === H ? 'host' : 'guest'), await t.evaluate(() => KSBDPlay.d3.wears(KSBDPlay.state().units.find(u => u.name === 'Zed ‹i›'))[0]) === 'saar');
  ok('the host\'s saved setup leaves it out', await H.evaluate(() => !/c:p/.test(localStorage.getItem('ksbd-play-v1'))));
  if (RELAY) {
    // the host's page goes and comes back: same room, same fight, same players
    await H.reload(); await H.waitForFunction(() => KSBDPlay.ui.screen === 'play');
    await A.waitForFunction(() => /Fight resumed/.test((KSBDPlay.state() || { log: [] }).log.map(l => l.html).join())); [h, a] = await settle();
    ok('a host reload brings the room and the fight back', await H.evaluate(() => KSBDPlay.net.host && KSBDPlay.state().units.some(u => u.name === 'Zed ‹i›' && u.pid !== 'host')) && a.can.pick > 0);
    // the guest's signal drops
    const pc = () => H.evaluate(() => { const u = KSBDPlay.state().units.find(u => u.name === 'Zed ‹i›'); return KSBDPlay.net.here(u.pid); });
    cutOff = true; lines.forEach(c => c.destroy());
    await A.waitForFunction(() => /Connection lost/.test(document.querySelector('.kp-net').textContent)); await H.waitForFunction(() => /the host plays for them/.test(document.querySelector('.kp-net').textContent));
    ok('a dropped player is the host\'s to play', await pc() === false);
    ok('and the host is asked who plays them', await H.locator('[data-net="mode"]').count() === 2);
    await H.evaluate(() => { KSBDPlay.state().log.push({ k: 'info', html: 'while you were out' }); KSBDPlay._t.render(); });
    cutOff = false; await A.waitForFunction(() => !/Connection lost/.test(document.querySelector('.kp-net').textContent), null, { timeout: 30000 }); [h, a] = await settle();
    ok('and gets their hero back, and what they missed', await pc() === true && await A.evaluate(() => KSBDPlay.state().log.some(l => l.html === 'while you were out')));
    // the host steps in: plays their heroes, hands them to the computer, and gives them back
    const who = v => H.evaluate(v => { document.querySelector('[data-net="who"]').click(); document.querySelector('[data-net="mode"][data-v="' + v + '"]').click(); }, v).then(() => A.waitForSelector('[data-net="back"]')).then(settle);
    [h, a] = await who('host');
    const zed = 'KSBDPlay.state().units.find(u => u.name === "Zed ‹i›")', pickZed = '[data-pick="' + await H.evaluate(z => eval(z).id, zed) + '"]';
    ok('the host can play for someone slow', await A.locator(pickZed).count() === 0 && await H.locator(pickZed).count() > 0 && /The host is playing for you/.test(await A.textContent('.kp-net')));
    await A.click('[data-net="back"]'); await A.waitForFunction(() => !document.querySelector('[data-net="back"]')); [h, a] = await settle();
    ok('and they can take their hero back', await A.locator(pickZed).count() > 0);
    await A.locator(pickZed).first().click(); await settle();
    ok('their turn has started', await H.evaluate(z => KSBDPlay.state().waiting.u === eval(z), zed));
    [h, a] = await who('ai');
    for (const until = Date.now() + 15000; Date.now() < until && !await H.evaluate(z => { const w = KSBDPlay.state().waiting; return !!w && w.u !== eval(z) && !KSBDPlay.ui.modal; }, zed);) { // the foes may go in between, and ask about their attacks
      for (const p of [H, A]) await p.evaluate(() => { const o = [...document.querySelectorAll('.kp-mopt:not([disabled])')].pop(); if (o) o.click(); });
      await new Promise(r => setTimeout(r, 100));
    }
    await settle();
    ok('the computer finishes the turn', await H.evaluate(z => { const u = eval(z); return u.ctrl === 'ai' && u.acted === 1; }, zed));
    await A.click('[data-net="back"]'); await H.waitForFunction(z => eval(z).ctrl === 'me', zed); await settle();
    // questions run out of time
    await H.evaluate(() => { const g = KSBDPlay.state(), X = KSBDPlay._t, m = eval('KSBDPlay.state().units.find(u => u.name === "Zed ‹i›")'); KSBDPlay.ui.setup.netLimit = 1; window.__late = undefined; window.__w = g.waiting; g.waiting = null; X.askModal(m, 'Late?', 'Well?', [{ label: 'Do it', v: 1 }, { label: 'Let it happen', v: null }]).then(v => { window.__late = v; g.waiting = window.__w; X.render(); }); });
    await A.waitForFunction(() => document.querySelector('.kp-netlimit')); await H.waitForFunction(() => window.__late !== undefined); [h, a] = await settle();
    ok('a question nobody answers lets it happen', await H.evaluate(() => window.__late) === null);
    // the host's page stays shut
    const parked = H.url(); await H.goto('about:blank'); await A.waitForFunction(() => /the fight waits for them/.test(document.querySelector('.kp-net').textContent)); ok('the guest is told the host is away', true);
    await H.goto(parked); await H.waitForFunction(() => KSBDPlay.ui.screen === 'play'); await A.waitForFunction(() => !/the fight waits/.test(document.querySelector('.kp-net').textContent)); await settle();
  }
  await back();
  // handing a hero from one player to another, before and during a fight
  const give = (key, who) => H.evaluate(([key, who]) => { if (!document.querySelector('.kp-netwho')) document.querySelector('[data-net="whos"]').click(); [...document.querySelectorAll('.kp-netwho [data-net="give"][data-key="' + key + '"]')].find(e => e.textContent === who).click(); }, [key, who]);
  const unit = (p, key) => p.evaluate(k => { const u = KSBDPlay.state().units.find(u => u.key === k), me = KSBDPlay.net.me; return u.ctrl + ' ' + (u.pid && u.pid !== 'host' ? u.pid === me ? 'mine' : 'theirs' : 'host'); }, key);
  await H.evaluate(() => { const s = KSBDPlay.ui.setup; Object.keys(s.party).forEach(k => { if (/^c:/.test(k)) s.party[k] = 'off'; }); Object.assign(s.party, { cutter: 'me', monk: 'me', angel: 'me', white: 'off' }); s.netLimit = 0; KSBDPlay._t.render(); });
  await give('cutter', 'Ana'); await A.waitForSelector('[data-net="stand"][data-key="cutter"]');
  ok('the host can give a hero to a player before the fight', true);
  const C = await page(url + '?join=' + code, RELAY ? await room(RELAY) : hostCtx); await C.fill('.kp-netname', 'Ben'); await C.click('[data-net="join"]'); await C.waitForSelector('[data-net="sit"]');
  await start('bridge'); await C.click('[data-net="watch"]'); await C.waitForFunction(() => KSBDPlay.ui.screen === 'play');
  await A.locator('[data-pick]').first().click(); await settle(); // Ana's turn begins
  await give('cutter', 'Ben'); await C.waitForFunction(() => document.querySelector('[data-cmd="end"]')); 
  ok('a hero can change hands in the middle of a turn', await unit(C, 'cutter') === 'me mine' && await unit(H, 'cutter') === 'me theirs' && await H.locator('[data-cmd="end"]').count() === 0);
  await A.waitForFunction(() => KSBDPlay.ui.screen === 'together'); ok('and whoever has none left is back at the list', true);
  await give('monk', 'Ana'); await A.waitForFunction(() => KSBDPlay.ui.screen === 'play'); await settle();
  await give('foes', 'Ana'); await settle(); await C.locator('[data-cmd="end"]').first().click();
  await A.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.foe && document.querySelector('[data-pick]'); }); [h, a] = await settle();
  ok('the player running the foes picks which one goes', a.can.pick > 1 && h.can.pick === 0 && /Waiting for Ana to pick which foe/.test(await H.textContent('.kp-wait')));
  await A.locator('[data-pick]').first().click(); [h, a] = await settle();
  ok('and plays its turn', a.can.foe > 0 && h.can.foe === 0 && await A.locator('.kp-tile[data-gmo]').count() > 0);
  const f0 = await A.evaluate(() => { const w = KSBDPlay.state().waiting; return [w.u.id, w.u.pos]; });
  await cheat({ k: 'foe', key: 'Strike||nobody|', w: 99 }); await cheat({ k: 'end' });
  ok('nonsense from them changes nothing', await H.evaluate(f => { const w = KSBDPlay.state().waiting; return w.kind === 'foe' && w.u.id === f[0] && w.u.pos === f[1]; }, f0));
  if (await A.locator('.kp-moves [data-gmgo]').count()) { await A.locator('.kp-moves [data-gmgo]').first().click(); await settle(); ok('a foe goes where they send it', await H.evaluate(f => KSBDPlay.state().units.find(u => u.id === f[0]).pos !== f[1], f0)); }
  // a hero's Strike the foe could clash
  await H.evaluate(() => { const g = KSBDPlay.state(), X = KSBDPlay._t, h = g.units.find(u => u.key === 'angel'), f = g.waiting.u; window.__w = g.waiting; window.__done = 0; g.waiting = null; g.busy = true; f.kind = 'standard'; f.F = 8; f.intReady = true; h.F = 4; h.pos = f.pos; g.clashRound = null; X.rng.queue = [0]; X.strike(h, f, 2, {}).then(() => { window.__done = 1; g.busy = false; g.waiting = window.__w; X.render(); }); });
  [h, a] = await settle();
  ok('they are asked about a foe\'s interrupt', a.can.modal > 0 && h.can.modal === 0 && /Clash of wills/.test(await labels(A)), await labels(A));
  await A.locator('.kp-mopt').first().click(); await settle(); ok('and pick its wager', /Wager/.test(await labels(A)) && await labels(H) === '');
  await A.locator('.kp-mopt').last().click(); await settle(); ok('or let it happen', await H.evaluate(() => window.__done) === 1);
  // they leave in the middle of it
  await A.goto('about:blank'); await H.waitForFunction(() => /left|the host plays/.test(document.querySelector('.kp-net').textContent) && document.querySelector('[data-gmgo="end"]'), null, { timeout: 15000 });
  ok('if they leave, the host has the foes', /the foes/.test(await H.textContent('.kp-netmenu')));
  await H.click('[data-net="mode"][data-v="ai"]'); await H.waitForFunction(() => { const w = KSBDPlay.state().waiting; return !(w && (w.kind === 'foe' || w.foe)); });
  ok('or can leave them to the computer', true);
  await A.goto(url + '?join=' + code); await A.waitForFunction(() => KSBDPlay.net.on || document.querySelector('.kp-netname')); if (await A.locator('.kp-netname').count()) { await A.fill('.kp-netname', 'Ana'); await A.click('[data-net="join"]'); }
  await A.waitForFunction(() => KSBDPlay.net.on && KSBDPlay.ui.screen === 'play'); await H.waitForFunction(() => !KSBDPlay.net.gmAway());
  ok('they get the foes back when they return', await A.evaluate(() => KSBDPlay.state().gm === KSBDPlay.net.me));
  await C.evaluate(() => document.querySelector('[data-cmd="setup"]').click()); await C.close(); await settle();
  // a host or guest who sends scripts instead of names
  await H.evaluate(() => { const g = KSBDPlay.state(), u = g.units[0]; window.__was = u.name; u.name = 'x" onclick="window.__x=1'; g.units[1].name += '<img src=x onerror="window.__x=1">'; g.log.push({ k: 'info', html: '<b onclick="window.__x=1">hi</b><b>ok</b><script>window.__x=1<\/script><svg/onload=window.__x=1>' }); KSBDPlay._t.render(); });
  await A.waitForFunction(() => KSBDPlay.state().log.some(l => /ok/.test(l.html) && /&lt;b onclick/.test(l.html))); await new Promise(r => setTimeout(r, 200));
  ok('markup from the host is made harmless', await A.evaluate(() => { const r = document.querySelector('#ksbd-play'); return !window.__x && !r.querySelector('img, script, [onclick], [onload], [onerror]') && /<b>ok<\/b>/.test(KSBDPlay.state().log.at(-1).html); }));
  await H.evaluate(() => { const g = KSBDPlay.state(); g.units[0].name = window.__was; g.units[1].name = g.units[1].name.replace(/<.*/, ''); g.log.pop(); KSBDPlay._t.render(); }); await settle();
  await back(); await A.evaluate(() => { [...document.querySelectorAll('[data-net="stand"]')].forEach(e => e.click()); const g = document.querySelector('[data-net="gm"]:not([data-v])'); if (g) g.click(); });
  await A.waitForSelector('[data-net="gm"][data-v]'); ok('and can give the seat back', true);
  console.log((n - bad) + ' of ' + n + ' set checks passed');

  // ---------------------------------------------------------- random fights
  await H.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me', angel: 'me', white: 'me' }; KSBDPlay._t.render(); });
  const encs = await H.evaluate(() => KSBDPlay.encounters.filter(e => !e.built).map(e => e.id).concat('fb')).then(l => l.filter(id => !ONLY.length || ONLY.includes(id))), parties = [['cutter', 'monk', 'angel', 'white'], ['boss', 'hunter', 'angel', 'cutter']];
  let taps = [0, 0], fights = 0;
  for (let k = 0; k < PER; k++) for (const enc of encs) {
    const party = parties[(fights + SEED) % 2], mine = [party[1], party[3 * (k % 2)]];
    await A.evaluate(() => [...document.querySelectorAll('[data-net="stand"]')].forEach(e => e.click()));
    await H.evaluate(p => { KSBDPlay.ui.setup.party = Object.fromEntries(p.map(x => [x, 'me'])); KSBDPlay._t.render(); }, party);
    for (const m of mine) { await A.click('[data-net="sit"][data-key="' + m + '"]'); await A.waitForSelector('[data-net="stand"][data-key="' + m + '"]'); }
    // the computer, the guest and the host take turns running the foes
    const gm = ['', 'guest', 'host'][(fights + SEED) % 3];
    await H.evaluate(gm => { const ds = [...document.querySelectorAll('.kp-foesby [data-net="give"]')], b = ds.find(e => gm === 'guest' ? !/^(ai|host)$/.test(e.dataset.v) : e.dataset.v === (gm || 'ai')); b.click(); }, gm);
    let [h, a] = await start(enc, enc === 'fb' ? { fb: { foes: [['the-widow', 1], ['petal-knight-assassin', 1], ['priests-of-the-count', 1]], map: 'hollows', lvl: 'hard' } } : null), stuck = 0, i = 0, lastTap = null;
    for (; i < 1500 && !h.over; i++) {
      if ((h.can.end || h.can.foe) && (a.can.end || a.can.foe) || h.can.push && a.can.push) { bad++; console.log('FAIL ' + enc + ': both tabs can act'); break; }
      // now and then the computer takes over from the guest, whatever is going on, and hands back later
      if (i % 40 === 20 || i % 40 === 32) { await H.evaluate(v => { const c = s => { const e = document.querySelector(s); if (e) e.click(); }; if (!document.querySelector('.kp-netmenu')) c('[data-net="who"]'); c('[data-net="mode"][data-v="' + v + '"]'); }, i % 40 === 20 ? 'ai' : ''); await new Promise(r => setTimeout(r, 300)); }
      const g = (i + SEED) % 2, d = await [H, A][g].evaluate(tap, SEED * 101 + fights * 7 + g + 1);
      if (d) { taps[g]++; stuck = 0; lastTap = d; } else if (++stuck > 60) { bad++; console.log('FAIL ' + enc + ': nobody can act after ' + JSON.stringify(lastTap) + '\n' + h.fight); break; }
      try { [h, a] = await settle(); } catch (e) { bad++; console.log('FAIL ' + enc + ' after ' + JSON.stringify(d) + ': ' + e.message); break; }
    }
    fights++;
    if (!h.over && i >= 1500) console.log('note: ' + enc + ' was still going after 1500 taps, round ' + JSON.parse(h.fight).r);
    await back();
  }
  console.log(fights + ' shared fights: ' + taps[0] + ' taps by the host, ' + taps[1] + ' by the guest');
  [...new Set(errs)].forEach(e => { bad++; console.log('page error: ' + e); });
  if (RELAY) { // the host goes for good: the guest takes over, and the old host comes back as a player
    await A.evaluate(() => [...document.querySelectorAll('[data-net="stand"]')].forEach(e => e.click()));
    await H.evaluate(() => { const s = KSBDPlay.ui.setup; s.party = { cutter: 'me', monk: 'me', angel: 'me', white: 'ai' }; s.netLimit = 0; KSBDPlay._t.render(); }); await give('cutter', 'Me'); await A.click('[data-net="sit"][data-key="monk"]'); await A.waitForSelector('[data-net="stand"][data-key="monk"]');
    if (await A.locator('[data-net="gm"][data-v]').count() === 0) await H.click('.kp-foesby [data-v="ai"]');
    await A.click('[data-net="gm"][data-v]'); await A.waitForSelector('[data-net="gm"]:not([data-v])');
    n = 0; const was = bad; await start('bridge');
    const pids = p => p.evaluate(() => { const l = {}; KSBDPlay.state().units.filter(u => u.side === 'pc' && !u.crew).forEach(u => { l[u.key] = u.ctrl + ':' + (u.pid === KSBDPlay.net.me ? 'me' : 'other'); }); return JSON.stringify(l); });
    const handOver = async (from, to) => { const u = from.url().split('?')[0]; await from.goto('about:blank'); await to.waitForSelector('[data-net="take"]', { timeout: 20000 }); await to.click('[data-net="take"]'); await to.waitForFunction(() => window.KSBDPlay && KSBDPlay.net.host && KSBDPlay.ui.screen === 'play' && /is the host now/.test(KSBDPlay.state().log.map(l => l.html).join())); return u; };
    const u1 = await handOver(H, A);
    ok('a guest can take over a fight', await A.evaluate(() => !!KSBDPlay.state().waiting && !/join=/.test(location.href)));
    ok('and plays everyone until the old host is back', (await A.evaluate(view)).can.pick === 4);
    ok('and still has the foes', await A.evaluate(() => KSBDPlay.state().gm) === 'host');
    await H.goto(u1); await H.waitForFunction(() => window.KSBDPlay && KSBDPlay.net.guest && KSBDPlay.ui.screen === 'play'); [h, a] = await settle();
    ok('the old host comes back as a player', await pids(H) === '{"cutter":"me:me","monk":"me:other","angel":"me:me","white":"ai:other"}' && await pids(A) === '{"cutter":"me:other","monk":"me:me","angel":"me:other","white":"ai:me"}', await pids(H) + await pids(A));
    await A.reload(); await A.waitForFunction(() => window.KSBDPlay && KSBDPlay.net.host && KSBDPlay.ui.screen === 'play'); await H.waitForFunction(() => !/away/.test(document.querySelector('.kp-net').textContent)); await settle();
    ok('the new host\'s page can reload too', true);
    const u2 = await handOver(A, H); await A.goto(u2); await A.waitForFunction(() => window.KSBDPlay && KSBDPlay.net.guest && KSBDPlay.ui.screen === 'play'); await settle();
    ok('the foes stay with whoever ran them', await A.evaluate(() => KSBDPlay.state().gm === KSBDPlay.net.me));
    ok('and it can go back the other way', await pids(H) === '{"cutter":"me:me","monk":"me:other","angel":"me:me","white":"ai:me"}', await pids(H));
    for (let i = 0; i < 60; i++) { const d = await [H, A][i % 2].evaluate(tap, 5 + i); if (d) await settle(); }
    console.log((n - bad + was) + ' of ' + n + ' handover checks passed'); await back().catch(() => {});
    // closing the room ends it for everyone
    await H.click('[data-net="close"]'); await A.waitForFunction(() => /closed the room/.test(document.body.textContent)); const late = await page(url + '?join=' + code, guestCtx); await late.waitForFunction(() => /isn't open/.test(document.body.textContent) || document.querySelector('.kp-netname')); if (await late.locator('.kp-netname').count()) { await late.fill('.kp-netname', 'Late'); await late.click('[data-net="join"]'); await late.waitForFunction(() => /isn't open/.test(document.body.textContent)); }
  }
  const mute = PER ? ['step', 'press'].filter(n => !sounds.has(n)) : [];
  if (mute.length) { bad++; console.log('the guest never heard: ' + mute.join(', ')); }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
