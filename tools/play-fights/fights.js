// Random AI fights with synthetic creator characters carrying many rules-read abilities.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/fights.js /tmp/site <nFights> [seed]
// Prints page errors and stuck fights; a clean run ends with the win/lose count.
// The seed fixes the dice too, so a fight plays out the same way every time. A fight is
// STUCK after 40 rounds with nobody hurt, or 400 in all. ENC=<id> keeps to one encounter,
// FROM=<i> starts at fight i (its number is all that decides it), V=1 prints a line for every fight,
// FAST=1 doesn't draw the page, which is several times quicker.
// Endless until 2026-12-29: ENC=prison seed 4 fight 135, seed 7 fight 90, seed 8 fights 74 and 209.
// A fight that hangs the page for 30 s is paused in the debugger, and its stack
// and last log lines are printed (a never-ending fight starves the page's timers).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], N = +process.argv[3] || 20; let seed = +process.argv[4] || 1;
function rnd() { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
// play.js as the page gets it: dice from window.__dice, and a stop for a fight that goes nowhere
function served(js) {
  const swap = (a, b) => { if (js.split(a).length !== 2) throw new Error('fights.js: play.js no longer has "' + a + '" once'); js = js.replace(a, b); };
  swap('RNG.queue.shift() : Math.random()', 'RNG.queue.shift() : window.__dice()');
  swap('G.round += 1;', "G.round += 1; if (G.round - (G.lastHurt || 0) > 40 || G.round > 400) { G.over = 'stuck'; break; }");
  if (process.env.FAST) swap('function render() {', 'function render() { if (G && !G.over && window.__fast) return;');
  return js;
}
function pick(a, n) { const c = a.slice(), o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return o; }
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); if (/assets\/play\.js$/.test(p)) return s.end(served(fs.readFileSync(p, 'utf8'))); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console: ' + m.text()); });
  await pg.addInitScript(() => { let a = 1; window.__seed = x => { a = x | 0; window.__fast = true; }; window.__dice = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; });
  await pg.goto('http://localhost:' + srv.address().port + '/rules/play/');
  const afx = await pg.evaluate(() => JSON.parse(document.getElementById('ksbd-play-fx').textContent));
  const hand = await pg.evaluate(() => Object.keys(KSBDPlay.heroes).length);
  const names = Object.keys(afx).filter(n => !n.includes('::') && (afx[n].s === 'full' || afx[n].s === 'part'));
  const act = names.filter(n => ['A', 'G', 'L'].includes(afx[n].t));
  const pas = names.filter(n => !['A', 'G', 'L'].includes(afx[n].t));
  const forms = Object.keys(afx).filter(n => afx[n].t === 'F');
  const encs = await pg.evaluate(() => KSBDPlay.encounters.map(e => e.id));
  const stats = { win: 0, lose: 0, stuck: 0, used: {} };
  const first = seed;
  for (let i = +process.env.FROM || 0; i < N; i++) {
    seed = Math.imul(first * 100000 + i, 2654435761) | 0;
    const roster = {}, party = {}, np = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < np; k++) {
      const T = 1 + Math.floor(rnd() * 3), id = 't' + i + '-' + k;
      const lo = pick(act, 7), ab = pick(pas, 30).concat(lo);
      roster[id] = { id, name: 'Test ' + id, tier: T, path: 'Blood', disc: 'Test', origin: 'Human', Def: 8 + Math.floor(rnd() * 3), HP: 14 + 4 * T, armor: Math.floor(rnd() * 2), guard: 3 + T, edge: T + 1, hit: 0, F: 3, halo: 0, vigmax: 2 + T, reach: rnd() < 0.2 ? 2 : 0, will: rnd() < 0.5, feintCost: 2, smashing: rnd() < 0.3, atags: pick(['Bladed', 'Unarmed', 'Bow', 'Thrown', 'Smashing'], 2), gear: 'Blade (Medium; ' + pick(['Hooked', 'Flexible', 'Pulling', 'Reach', 'Smashing'], 2).join(', ') + '), light armour.', form: pick(forms, 1)[0], abil: ab, loadout: lo, sig: 'Big Hit', sigText: 'A Strike.', sigSlot: 'Strike', plan: null };
      party['c:' + id] = 'ai';
      // half of them know their relic, and have every talent of what they carry
      if (rnd() < 0.5) {
        const say = n => ({ name: n, text: ((afx[n].tal || []).map(t => t.text)).join('. ') });
        Object.assign(roster[id], { resonant: true, noKit: rnd() < 0.5, plan: { always: ab.filter(n => !lo.includes(n)).map(say), actions: lo.map(say) } });
      }
    }
    const enc = process.env.ENC || pick(encs, 1)[0];
    const cdp = await pg.context().newCDPSession(pg); await cdp.send('Debugger.enable');
    const timer = setTimeout(async () => { cdp.on('Debugger.paused', async ev => { console.log('PAUSED', ev.callFrames.slice(0, 12).map(f => f.functionName + ':' + (f.location.lineNumber + 1)).join(' < ')); const r = await cdp.send('Debugger.evaluateOnCallFrame', { callFrameId: ev.callFrames[0].callFrameId, expression: "(function(){var G=KSBDPlay.state();return 'len '+G.log.length+' round '+G.round+'\\n'+G.log.slice(-25).map(function(l){return (l.text||l.t||l.html||'').replace(/<[^>]+>/g,'')}).join('\\n')})()" }); console.log(r.result.value); process.exit(1); }); await cdp.send('Debugger.pause'); }, 30000);
    const r = await pg.evaluate(async ({ roster, party, enc, dice }) => {
      window.__seed(dice);
      localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(roster));
      KSBDPlay.setup({ party, enc, ask: false, speed: 0 });
      const t0 = Date.now();
      while (!KSBDPlay.state().over && Date.now() - t0 < 20000) await new Promise(r => setTimeout(r, 50));
      const G = KSBDPlay.state();
      const log = G.log.map(l => (l.text || l.t || l.html || JSON.stringify(l))).join('\n');
      return { over: G.over, round: G.round, log: log.slice(-3000), full: log };
    }, { roster, party, enc, dice: seed });
    clearTimeout(timer);
    if (process.env.V) console.log(i, enc, r.over, 'round', r.round);
    if (r.over === 'win') stats.win++; else if (r.over === 'lose') stats.lose++; else { stats.stuck++; errs.push('STUCK fight ' + i + ' ' + enc + ' round ' + r.round + '\n' + r.log.slice(-1500)); }
    for (const m of r.full.matchAll(/\(([^()<>]{3,40})\)/g)) stats.used[m[1]] = (stats.used[m[1]] || 0) + 1;
    if (errs.length) { console.log('fight', i, enc, Object.keys(party)); while (errs.length) console.log(errs.shift()); }

  }
  console.log(JSON.stringify({ win: stats.win, lose: stats.lose, stuck: stats.stuck, hand }));
  console.log('distinct ability names in logs:', Object.keys(stats.used).length);
  await b.close(); srv.close();
})();
