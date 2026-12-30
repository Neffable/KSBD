// Terrain on the battle map: each type has its own icon, cover and hazards carry their number,
// and a hex's card says what its own terrain does and nothing about the other types.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/terrain.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); });
const WANT = [
  [{ type: 'cover', grade: 'light', name: 'Crates' }, 'kg-low-wall', '+1', 'Light cover: Crates | +1 Defense against attacks from Short or further | No Press from Short or further'],
  [{ type: 'cover', grade: 'heavy', name: 'Broken pillar' }, 'stone-wall', '+2', 'Heavy cover: Broken pillar | +2 Defense against attacks from Short or further | No Press from Short or further'],
  [{ type: 'cover', grade: 'full', name: 'Gatehouse' }, 'defensive-wall', 'Full', 'Full cover: Gatehouse | Safe from attacks from Short or further'],
  [{ type: 'high', name: 'Ledge' }, 'mountaintop', '', 'High ground: Ledge | +1 boon on attacks against anyone not on high ground'],
  [{ type: 'difficult', name: 'Rubble' }, 'swamp', '', 'Difficult: Rubble | [Move] Step in: your move | [Move + Sprint] Step out: your move and your Sprint'],
  [{ type: 'conceal', name: 'Smoke' }, 'fog', '', "Concealment: Smoke | Hide An action, and you're Concealed until you attack. Just standing here does nothing."],
  [{ type: 'hazard', name: 'Spikes', dmg: 3 }, 'spikes', '−3', 'Hazard (Sharp): Spikes | −3 HP when pushed in'],
  [{ type: 'hazard', name: 'Long drop', dmg: 4, tags: ['falling'] }, 'falling', '−4', 'Hazard (Falling): Long drop | −4 HP when pushed in, and you land Prone'],
  [{ type: 'hazard', name: 'Boiling oil', dmg: 2, tags: ['lingering', 'hindering'] }, 'fire big-wave', '−2', 'Hazard (Lingering, Hindering): Boiling oil | −2 HP when pushed in | −2 HP when you end your turn here | [Move + Sprint] Step out: your move and your Sprint']
];

async function run(b, name, view, map3d) {
  const errs = [], p = await b.newPage({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1 }); p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(m => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', m); }, map3d);
  await p.goto('http://localhost:' + srv.address().port + '/app/');
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me' }, enc: 'champion', ask: false, speed: 0, map: '', gm: '' }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  if (map3d === 'on') { await p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 40000 }); await p.waitForFunction(() => !KSBDPlay.d3.view().info().moving); }
  const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); } };
  await p.waitForTimeout(SHOTS ? 4000 : 300); await shot('as-it-is');
  const n = await p.evaluate(fs => { const Z = KSBDPlay.state().enc.Z; Z.forEach((z, i) => { z.feats = fs[i] ? [fs[i]] : []; }); KSBDPlay._t.render(); return Z.length; }, WANT.map(w => w[0]));
  await p.waitForTimeout(300);
  for (let i = 0; i < Math.min(n, WANT.length); i++) {
    const [f, icon, mark, card] = WANT[i], why = name + ', ' + f.name;
    const got = await p.evaluate(i => { const c = document.querySelector('.kp-board .kp-dz[data-col="' + i + '"] .kp-feat'); return { icons: [...c.querySelectorAll('use')].map(u => u.getAttribute('href').replace(/^#(kg-)?/, '')).join(' '), mark: c.textContent.trim(), w: c.getBoundingClientRect().width }; }, i);
    A.equal(got.icons, icon, why); A.equal(got.mark, mark, why); A(got.w > 5, why + ': not to be seen');
    await p.evaluate(i => document.querySelector('.kp-board .kp-dz[data-col="' + i + '"] .kp-colh').click(), i);
    await p.waitForSelector('.kp-pop:not([hidden]) li');
    const got2 = await p.evaluate(() => { const t = e => { const i = e.querySelector('[aria-label]'); return (i ? '[' + i.getAttribute('aria-label') + '] ' : e.querySelector('b').textContent + ' ') + e.querySelector('small').textContent; }; return [document.querySelector('.kp-pop .kp-fb > small').textContent, ...[...document.querySelectorAll('.kp-pop .kp-fbig > div')].map(t)].join(' | '); });
    A.equal(got2, card, why);
    A(await p.evaluate(() => { const e = document.querySelector('.kp-pop'), r = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth && r.bottom <= innerHeight && r.right <= innerWidth; }), why + ': the card runs over');
    if ([1, 4, 8].includes(i)) await shot('card-' + f.type);
    await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('.kp-pop').hidden = true; });
  }
  await p.evaluate(() => KSBDPlay._t.render()); await shot('every-type');
  A.deepEqual(errs, [], name); console.log('ok ' + name + ', ' + Math.min(n, WANT.length) + ' kinds'); await p.close();
}
srv.listen(0, async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let bad = 0;
  await Promise.all([['3d', { width: 1440, height: 850 }, 'on'], ['flat', { width: 1440, height: 850 }, 'off'], ['phone', { width: 390, height: 800 }, 'off']].map(a => run(b, ...a).catch(e => { bad = 1; console.error(e.message); })));
  await b.close(); srv.close(); process.exit(bad);
});
