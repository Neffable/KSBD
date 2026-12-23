// Someone runs the foes, alone in one browser, by tapping what's on screen:
//   node tools/play-fights/gm.js <built site> [compendium|interrupts|<encounter ids>] [seed]
// Plays whole fights with the computer on the heroes and random taps on the
// foes' turns. No fight may stall, throw, or let a foe spend more than its turn
// holds. "compendium" puts every compendium foe in a fight of its own;
// "interrupts" gives each foe with an interrupt some company, so it gets asked.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], WHAT = process.argv[3] || '', SEED = +(process.argv[4] || 1);
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.css') ? 'text/css' : p.endsWith('.js') ? 'text/javascript' : p.endsWith('.svg') ? 'image/svg+xml' : 'text/html' }); fs.createReadStream(p).pipe(s); });

// runs in the page: plays one fight to its end
const play = async ([setup, seed]) => {
  let x = seed; const rnd = n => { x = x * 48271 % 2147483647; return x % n; };
  const P = window.KSBDPlay, used = {}, bad = [];
  P.setup(Object.assign({ party: { cutter: 'ai', monk: 'ai', angel: 'ai', white: 'ai' }, mode: 'party', map: '', tier: 0, gm: 'host', speed: 0, ask: false, confirm: true }, setup));
  const g = P.state(), all = s => [...document.querySelectorAll('#ksbd-play ' + s)].filter(e => e.offsetParent && !e.disabled && !e.getAttribute('aria-disabled'));
  const go = l => { const e = l[rnd(l.length)]; e.click(); return e; };
  let idle = 0, taps = 0, turn = 0, here = 0, last = '', stall = 0;
  while (!g.over && idle < 4000) {
    await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    const w = g.waiting, m = P.ui.modal;
    if (g.round > 25) return { round: g.round, taps, used, bad, long: true };
    if (!w && !m && !P.ui.pushPick) { idle++; if (idle % 200 === 0) await new Promise(r => setTimeout(r, 5)); continue; }
    idle = 0; taps++;
    if (m) { if (!all('.kp-mopt').length) { bad.push('a question with no answers: ' + m.title); break; }
      const f = g.units.find(u => u.id === m.who[0]), k = '[' + (f.side === 'foe' ? '' : 'hero: ') + m.title + ']'; used[k] = (used[k] || 0) + 1;
      if (m.who.some(id => (g.units.find(u => u.id === id) || {}).side !== f.side)) bad.push('one question to both sides: ' + m.title);
      const yes = all('.kp-mopt.kp-main'); go(yes.length && rnd(4) ? yes : all('.kp-mopt')); continue; }
    if (P.ui.pushPick) { const k = P.ui.pushPick.go ? '[slip away]' : 'push'; used[k] = (used[k] || 0) + 1; go(all('[data-pushto]')); continue; }
    if (w.kind === 'choose') { if (!w.foe) { bad.push('asked to pick a hero'); break; } used.pick = (used.pick || 0) + 1; go(all('[data-pick]')); continue; }
    if (w.kind !== 'foe') { bad.push('waiting for ' + w.kind); break; }
    const t = g.turn;
    if (t.acts < 0) { bad.push(w.u.name + ' has ' + t.acts + ' actions'); break; }
    if (w.u.F < 0) { bad.push(w.u.name + ' has ' + w.u.F + ' Flame'); break; }
    if (g.turnNo !== turn) { turn = g.turnNo; here = 0; }
    const now = JSON.stringify([t, w.u.pos, P.ui.sel, P.ui.gm, g.log.length], (k, v) => k === 'u' ? undefined : v);
    if (now === last) { if (++stall > 30) { bad.push(w.u.name + ' is stuck: ' + JSON.stringify(w.opts.map(o => o.key))); break; } } else { stall = 0; last = now; }
    if (++here > 40) { bad.push(w.u.name + "'s turn never ends"); break; }
    const card = all('.kp-pending [data-gmgo]');
    if (card.length) { const o = w.opts.find(q => q.key === P.ui.gm), k = o.id === 'gambit' || o.id === 'act' ? o.n : o.id; used[k] = (used[k] || 0) + 1; go(card); continue; }
    const tiles = all('.kp-tile[data-gmo]'), hit = tiles.filter(e => !/^(Guard Up|Gather|Ready)\|/.test(e.dataset.gmo)), moves = all('.kp-moves [data-gmgo]'), tg = all('[data-tgt]').filter(e => e.dataset.tgt !== P.ui.sel);
    const r = rnd(20);
    if (r === 0) { used.auto = (used.auto || 0) + 1; go(all('[data-gmgo="auto"]')); }
    else if (r === 1) go(all('.kp-endrow [data-gmgo="end"], .kpa-actrow [data-gmgo="end"], .kpa-topend [data-gmgo="end"]'));
    else if (r < 5 && tg.length) go(tg);
    else if (r < 9 && moves.length) { used.move = (used.move || 0) + 1; go(moves); }
    else if (r === 9 && moves.length && all('.kp-col.kp-reach').length) { used.map = (used.map || 0) + 1; const z = go(all('.kp-col.kp-reach')); }
    else if (hit.length) go(hit);
    else if (tiles.length) go(tiles);
    else go(all('.kp-endrow [data-gmgo="end"], .kpa-actrow [data-gmgo="end"], .kpa-topend [data-gmgo="end"]'));
  }
  return { over: g.over, round: g.round, taps, used, bad, idle, log: bad.length || !g.over ? g.log.slice(-6).map(l => l.html.replace(/<[^>]*>/g, '')) : [] };
};

(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), url = 'http://localhost:' + srv.address().port + '/rules/play/';
  const fresh = async () => { const p = await b.newPage({ viewport: { width: 1200, height: 1000 } }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) p.errs.push(m.text()); }); await p.goto(url); await p.waitForFunction(() => window.KSBDPlay); return p; };
  const p0 = await fresh(), info = await p0.evaluate(() => ({ encs: KSBDPlay.encounters.map(e => e.id), foes: Object.keys(KSBDPlay.foes).filter(k => KSBDPlay.foes[k].list).map(k => [k, KSBDPlay.foes[k].T, KSBDPlay.foes[k].kind, KSBDPlay.foes[k].overbear || ['shield', 'foresee', 'smoke', 'counter', 'post'].some(x => (KSBDPlay.foes[k].fx || {})[x])]) }));
  await p0.close();
  const jobs = WHAT === 'interrupts' ? info.foes.filter(f => f[3]).map(([k, T]) => ({ name: k, setup: { enc: 'fb', fb: { name: k, foes: [[k, 1]].concat(info.foes.filter(f => f[0] !== k && f[1] === T && f[2] === 'standard').slice(0, 2).map(f => [f[0], 1])), map: info.encs[0], lvl: 'standard' } } }))
    : WHAT === 'compendium' ? info.foes.map(([k, T, kind]) => ({ name: k, setup: { enc: 'fb', qsTier: Math.min(3, T), party: T >= 2 ? { ['cutter' + Math.min(3, T)]: 'ai' } : undefined, fb: { name: k, foes: [[k, kind === 'Legend' || kind === 'elite' ? 1 : 2]], map: info.encs[0], lvl: 'standard' } } }))
    : (WHAT ? WHAT.split(',') : info.encs).map(id => ({ name: id, setup: { enc: id } }));
  const used = {}; let bad = 0, long = 0, n = 0, next = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (next < jobs.length) {
      const j = jobs[next++], p = await fresh();
      if (!j.setup.party || Object.keys(j.setup.party).some(k => /\d/.test(k))) delete j.setup.party;
      let r; try { r = await Promise.race([p.evaluate(play, [j.setup, SEED * 7919 + n + 1]), new Promise((_, f) => setTimeout(() => f(new Error('took over 4 minutes')), 240000))]); } catch (e) { r = { bad: [e.message], used: {} }; }
      n++;
      Object.keys(r.used).forEach(k => { used[k] = (used[k] || 0) + r.used[k]; });
      if (r.long) long++;
      else if (!r.over && !r.bad.length) r.bad.push('stalled');
      r.bad.concat(p.errs).forEach(e => { bad++; console.log('FAIL ' + j.name + ': ' + e + (r.log ? '\n   ' + r.log.join('\n   ') : '')); });
      await p.close();
    }
  }));
  console.log(n + ' fights, ' + bad + ' problems' + (long ? ', ' + long + ' stopped after 25 rounds' : ''));
  console.log('moves used: ' + Object.keys(used).sort((a, c) => used[c] - used[a]).map(k => k + ' ' + used[k]).join(', '));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
