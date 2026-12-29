// The sounds of a fight: each one is made without crackling, each thing that happens
// asks for the right one, and the volume, the switch, Undo and Instant speed are obeyed.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/sounds.js /tmp/site [folder for a recording and screenshots]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], OUT = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const wav = (d, rate) => { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)); return b; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (url, viewport) => {
    const p = await (await b.newContext({ viewport })).newPage(); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); localStorage.setItem('ksbd-play-dice', 'off'); });
    await p.goto(U + url);
    await p.evaluate(() => { const S = window.KSBDSound, was = S.play; window.heard = []; S.play = (n, v, o) => { window.heard.push([n, v, (o && o.at) || 0]); was(n, v, o); }; });
    return p;
  };
  const p = await open('/app/', { width: 1280, height: 800 });

  // ---- every sound, drawn on its own: heard, and never clipped even at Loud
  const rec = await p.evaluate(async () => {
    const S = window.KSBDSound, out = [];
    for (const n of S.names) {
      const one = async lvl => { const ac = new OfflineAudioContext(1, 44100 * 2.5, 44100); S.draw(ac, S.mixer(ac), n, 0.02, lvl); return (await ac.startRendering()).getChannelData(0); };
      const d = await one('normal'), peak = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      let end = d.length; while (end && Math.abs(d[end - 1]) < 0.002) end--;
      let rms = 0; for (let i = 0; i + 2205 < d.length; i += 1100) { let q = 0; for (let j = i; j < i + 2205; j++) q += d[j] * d[j]; rms = Math.max(rms, Math.sqrt(q / 2205)); }
      out.push({ n, rms, peak: peak(d), loud: peak(await one('loud')), quiet: peak(await one('quiet')), secs: end / 44100, d: Array.from(d.slice(0, end + 2000)) });
    }
    return out;
  });
  rec.forEach(r => console.log(r.n.padEnd(9), 'level', r.rms.toFixed(3), 'peak', r.peak.toFixed(2), 'quiet', r.quiet.toFixed(2), 'loud', r.loud.toFixed(2), r.secs.toFixed(2) + ' s'));
  rec.forEach(r => { A.ok(r.rms > 0.007 && r.loud < 1 && r.quiet < r.loud && r.secs < 2.4, r.n); });
  if (OUT) { let all = []; rec.forEach(r => { all = all.concat(r.d, Array(22050).fill(0)); }); fs.writeFileSync(path.join(OUT, 'sounds.wav'), wav(all, 44100)); }

  // ---- a fight between computers, at Normal: whatever happens is heard
  const fight = (o) => p.evaluate(o => { window.heard.length = 0; KSBDPlay.setup(Object.assign({ party: { cutter: 'me', angel: 'me' }, enc: 'bridge', ask: false, speed: 1 }, o)); }, o);
  await fight({});
  await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 90000 });
  await p.waitForTimeout(100);
  // ---- Undo is one sound, not the move or the wound backwards
  const un = await p.evaluate(async () => {
    const T = KSBDPlay._t, g = KSBDPlay.state(), u = g.turn.u, from = u.pos, rest = () => new Promise(r => setTimeout(r, 400));
    document.querySelector('.kp-board .kp-col.kp-reach').click(); await rest();
    const moved = u.pos !== from; window.heard.length = 0; T.undo(); T.render(); await rest();
    return { moved, back: u.pos === from, heard: window.heard.map(h => h[0]) };
  });
  A.deepEqual(un, { moved: true, back: true, heard: ['undo'] });

  const does = (what, arg) => p.evaluate(async ([what, arg]) => {
    const g = KSBDPlay.state(), T = KSBDPlay._t, pc = g.units.find(u => u.key === 'cutter'), f = g.units.find(u => u.side === 'foe' && u.kind !== 'mob' && !u.down);
    pc.HP = pc.maxHP; T.render(); await new Promise(r => setTimeout(r, 30)); window.heard.length = 0;
    await new Function('g', 'T', 'pc', 'f', 'arg', 'return (async()=>{' + what + '})()')(g, T, pc, f, arg);
    T.render(); await new Promise(r => setTimeout(r, 30));
    return window.heard.map(h => h[0]);
  }, [what, arg]);
  A.deepEqual(await does('T.render()'), [], 'a redraw alone makes no sound');
  A.ok((await does('T.setCell(pc, pc.pos ? pc.pos - 1 : 1)')).includes('step'));
  A.ok((await does('pc.alt = 1')).includes('fly'));
  A.ok((await does('delete pc.alt')).includes('fly'));
  A.ok((await does('T.setCell(f, f.pos ? f.pos - 1 : 1); f.fx = { kind: "push", at: Date.now() }')).includes('shove'));
  A.ok((await does('pc.HP = 3; T.render(); await new Promise(r => setTimeout(r, 30)); T.heal(pc, 2)')).includes('heal'));
  A.ok((await does('pc.vig = (pc.vig || 0) + 2')).includes('vigor'));
  A.ok((await does('T.setStatus(f, "Dazed", 1, pc)')).includes('status'));
  const good = await does('T.setStatus(pc, "Concealed", 1, pc)'); A.ok(good.includes('buff') && !good.includes('status'), 'Concealed: ' + good);
  A.ok((await does('pc.st = {}; T.render(); window.heard.length = 0; pc.st.Guarded = { left: 99 }')).includes('buff'));
  A.ok(!(await does('f.st.Guarded = { left: 99 }')).includes('buff'), "a foe's good luck isn't yours");
  A.deepEqual(await does('pc.st = {}; pc.mind = "Dazed"; T.setStatus(pc, "Dazed", 1, f); pc.mind = ""'), ['buff'], 'Still Mind');
  A.ok((await does('T.damage(f, 0, pc)')).includes('block'));
  // each kind of weapon, and it's heard before the blow
  for (const [tags, way] of [[['Bladed'], 'blade'], [['Smashing'], 'heavy'], [['Unarmed'], 'fist'], [['Bow'], 'bow'], [['Gun'], 'gun'], [[], 'blade' /* Mathra's jian, from the words on the sheet */]]) {
    const h = await does('const was = pc.atags; pc.atags = arg; f.pos = pc.pos; f.HP = f.maxHP; T.render(); window.heard.length = 0; await T.press(pc, f, {}); pc.atags = was', tags);
    A.ok(h.includes(way) && h.includes('press') && h.indexOf(way) < h.indexOf('press'), way + ': ' + h);
  }
  console.log('ok: moves, blows, healing and statuses');

  // ---- the menu's volume, kept after a reload; Off is off
  await p.evaluate(() => KSBDPlay._t.render());
  await p.locator('[data-game=menu]').first().click();
  for (const v of ['quiet', 'loud']) { await p.evaluate(() => { window.heard.length = 0; }); await p.locator('[data-soundset=' + v + ']').click(); A.deepEqual(await p.evaluate(() => window.heard[0].slice(0, 2)), ['hit', v]); A.equal(await p.locator('[data-soundset=' + v + ']').getAttribute('aria-pressed'), 'true'); }
  if (OUT) await p.screenshot({ path: path.join(OUT, 'menu.png') });
  await p.locator('[data-soundset=off]').click();
  A.deepEqual(await does('T.setCell(pc, pc.pos ? pc.pos - 1 : 1)'), [], 'Off is off');
  await p.reload(); A.equal(await p.evaluate(() => KSBDPlay.ui.setup.sound), false); A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-volume')), 'loud');
  await p.context().close();

  // ---- whole fights with the computer: turns, then the end
  const q = await open('/app/', { width: 1280, height: 800 });
  await q.evaluate(() => KSBDPlay.setup({ party: { cutter: 'ai', monk: 'ai', angel: 'ai', white: 'ai' }, enc: 'bridge', ask: false, speed: 40 }));
  await q.waitForFunction(() => { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return g.over && window.heard.some(h => h[0] === 'win' || h[0] === 'lose'); }, null, { timeout: 120000, polling: 50 });
  const count = await q.evaluate(() => { const o = {}; window.heard.forEach(h => { o[h[0]] = (o[h[0]] || 0) + 1; }); return o; });
  console.log('a whole fight:', JSON.stringify(count));
  ['step', 'press', 'hit', 'blade', 'fist', 'turn', 'foeturn'].forEach(n => A.ok(count[n], 'no ' + n)); A.equal((count.win || 0) + (count.lose || 0), 1);
  // Instant is silent
  await q.evaluate(() => { window.heard.length = 0; KSBDPlay.setup({ party: { cutter: 'ai', monk: 'ai' }, enc: 'bridge', ask: false, speed: 0 }); });
  await q.waitForFunction(() => { const g = KSBDPlay.state(), w = g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return g.over; }, null, { timeout: 60000, polling: 20 });
  A.deepEqual(await q.evaluate(() => window.heard), [], 'Instant is silent');

  // ---- the rules page has the same sounds, and its own switch
  const s = await open('/rules/play/', { width: 1280, height: 800 });
  A.ok(await s.evaluate(() => !!window.KSBDSound && KSBDSound.names.length > 20));
  await s.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'bridge', ask: false, speed: 1 }));
  await s.locator('.kp-snd').first().click(); A.equal(await s.evaluate(() => KSBDPlay.ui.setup.sound), false);
  // ---- the menu still fits a phone on its side
  const t = await open('/app/', { width: 740, height: 360 });
  await t.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'bridge', ask: false, speed: 1 }));
  await t.locator('[data-game=menu]').first().click();
  A.ok(await t.evaluate(() => { const r = document.querySelector('.kg-menu .kg-mbox').getBoundingClientRect(), m = document.querySelector('.kg-menu .kg-mbox'); return r.top >= 0 && (r.bottom <= innerHeight || getComputedStyle(m.parentNode).overflowY === 'auto'); }), 'the menu runs off a phone on its side');
  if (OUT) await t.screenshot({ path: path.join(OUT, 'menu-phone.png') });
  A.deepEqual(errs, []);
  await b.close(); srv.close(); console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
