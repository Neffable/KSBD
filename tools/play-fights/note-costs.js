// The notes on the hero panel say what an interrupt costs that hero now (talents and masteries counted), and mark passives.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/note-costs.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (who, custom) => {
    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
    if (custom) await p.addInitScript(([id, c]) => localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ [id]: c })), [who.slice(2), Object.assign({ id: who.slice(2) }, custom)]);
    await p.goto('http://localhost:' + srv.address().port + '/app/'); await p.waitForFunction(() => window.KSBDPlay, null, { timeout: 15000 });
    await p.evaluate(who => KSBDPlay.setup({ party: { [who]: 'me' }, enc: 'bridge', ask: false, speed: 0 }), who);
    await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
    return p;
  };
  const notes = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.kp-pass .kp-note')].map(e => [e.textContent, [e.dataset.cost, e.dataset.note]])));
  const hero = (disc, watch) => ({ name: 'Tester', disc, path: 'Edge', tier: 2, Def: 11, HP: 20, armor: 0, guard: 3, edge: 3, hit: 1, form: '', noForm: true, abil: watch.map(x => x[0]), loadout: [], atags: ['Bladed'], gear: 'Sword (Medium)', halo3: 'Hair-Fine Edge: your Strikes ignore 1 Armor.', sig: 'Perfect Counter', plan: { actions: [], always: [{ name: 'Gift', text: 'It gives.' }], watch: watch.map(([name, text]) => ({ name, text })) } });
  const P = 'After an attack against you is rolled, add +2 to your Defense against it.';
  const cost = async (disc, name, text) => { const p = await open('c:test', hero(disc, [[name, text]])), n = await notes(p); return { p, c: n[name][0], all: n }; };

  await Promise.all([
    (async () => {
      const { p, c, all } = await cost('Duellist', 'Parry', P); A.equal(c, 'Interrupt · 2 Flame'); A.equal(all.Gift[0], 'Passive');
      await p.locator('.kp-pass summary').click(); await p.locator('.kp-note', { hasText: 'Parry' }).hover();
      const t = await p.evaluate(() => { const e = document.querySelector('.kp-tip'), r = e.getBoundingClientRect(); return { s: e.innerText.replace(/\s+/g, ' '), in: !e.hidden && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
      A.ok(t.in); A.match(t.s, /^Parry Interrupt · 2 Flame After an attack/i);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'parry-note.png'), clip: { x: 840, y: 0, width: 600, height: 620 } });
    })(),
    (async () => { A.equal((await cost('Duellist', 'Parry', P + ' Parry costs 1 Flame.')).c, 'Interrupt · 1 Flame'); })(),
    (async () => { // the mastery: free of the interrupt until it's been used this round
      const { p, c } = await cost('Duellist', 'Parry', P + " Parry costs 1 Flame. Mastery: Once a round it doesn't use your interrupt."); A.equal(c, "Doesn't use your interrupt this time · 1 Flame");
      await p.evaluate(() => { KSBDPlay.state().turn.u.roundFlags['fi:Parry'] = true; KSBDPlay._t.render(); }); A.equal((await notes(p)).Parry[0], 'Interrupt · 1 Flame');
    })(),
    (async () => { A.equal((await cost('Cutter', 'Parting Cut', 'When a foe Withdraws from Close, Strike it.')).c, 'Interrupt · the Flame you wager'); })(),
    (async () => { A.equal((await cost('Juggernaut', 'Brace', 'Stay put. Brace costs no Flame.')).c, 'Interrupt'); })(),
    (async () => { A.equal((await cost('Duellist', 'Like Water', 'When attacked, spend your Will.')).c, 'Interrupt · your Will'); })()
  ]);
  console.log('ok: your own characters\' interrupts say what they cost');

  // quick-start heroes: what the note says agrees with the words written for them, which it takes the cost out of
  const q = await open('cutter'), keys = await q.evaluate(() => Object.keys(KSBDPlay.heroes).filter(k => !KSBDPlay.heroes[k].custom));
  const one = async k => {
    const p = await open(k), n = await notes(p), ints = Object.keys(n).filter(x => n[x][0] !== 'Passive');
    Object.keys(n).forEach(x => { A.ok(n[x][0], k + ' ' + x); A.ok(!/^Interrupt[,.]|undefined|NaN/.test(n[x].join(' ')), k + ' ' + x + ': ' + n[x]); });
    console.log('  ' + k + ': ' + (ints.map(x => x + ' (' + n[x][0] + ')').join(', ') || 'no interrupts')); await p.context().close();
  };
  await Promise.all([0, 1, 2, 3].map(async i => { for (let j = i; j < keys.length; j += 4) await one(keys[j]); }));
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('ok: so do the quick-start heroes\'');
})().catch(e => { console.error(e); process.exit(1); });
