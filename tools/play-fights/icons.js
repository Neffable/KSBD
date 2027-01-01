// A player's own icon (docs/assets/hero-icon.js): a picture uploaded and fitted in the builder, or a crest, kept with
// the character, shown in fights, the arena and the bag, left out of share links, and sent to everyone in a shared
// fight, those who come late or come back too. What isn't a small JPEG never reaches the page, and the host can hide one.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/icons.js /tmp/site [screenshot folder]
// Through the relay, with each player in a browser of their own (see together.js):
//   (cd relay && npx wrangler dev --port 8799 --var ORIGINS:http://localhost:8123), then RELAY=ws://localhost:8799 in front
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], RELAY = process.env.RELAY || '', TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(RELAY ? +(process.env.PORT || 8123) : 0);
const errs = [], U = () => 'http://localhost:' + srv.address().port, ID = 'testy', K = 'c:testy', JPEG = /^data:image\/jpeg;base64,/;
const watch = (p, name) => { p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(name + ': ' + e.stack)); };
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
// a wide photo: red on the left, a face in the middle, blue on the right
const photo = (p, type, w = 4032, h = 3024) => p.evaluate(([type, w, h]) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h;
  g.fillStyle = '#c02818'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#1838c0'; g.fillRect(w / 2, 0, w / 2, h);
  g.fillStyle = '#f0c890'; g.beginPath(); g.arc(w / 2, h / 2, h / 4, 0, 7); g.fill(); g.fillStyle = '#201010'; [-1, 1].forEach(s => { g.beginPath(); g.arc(w / 2 + s * h / 10, h / 2 - h / 16, h / 30, 0, 7); g.fill(); });
  return c.toDataURL(type).split(',')[1];
}, [type, w, h]).then(b => Buffer.from(b, 'base64'));
// the colour in the middle of an icon, and its size
const look = (p, v) => p.evaluate(async v => { const i = new Image(); i.src = v; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { w: c.width, h: c.height, mid: [...g.getImageData(c.width / 2, c.height / 2, 1, 1).data].slice(0, 3), left: [...g.getImageData(6, c.height / 2, 1, 1).data].slice(0, 3) }; }, v);
const is = (c, r, g, b) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) < 60;
const fight = async (p, party, enc = 'bridge') => { await p.evaluate(([party, enc]) => KSBDPlay.setup({ party, enc, ask: false, speed: 0 }), [party, enc]); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; }, null, { timeout: 60000 }); };
const shown = (p, s) => p.locator(s).first().waitFor({ state: 'attached', timeout: 20000 }).catch(() => {}).then(() => p.evaluate(s => Promise.all([...document.querySelectorAll(s)].map(i => i.decode().then(() => i.naturalWidth === 192 && i.getBoundingClientRect().width > 10, () => false))), s));
const all = (l, why) => { A(l.length, why + ': none there'); A(l.every(Boolean), why + ': not drawn'); };

async function run(b, name, opt) {
  const { defaultBrowserType, ...o } = opt, c = await b.newContext(o), p = await c.newPage(); watch(p, name);
  await p.addInitScript(() => { window.KSBD_RELAY = ''; });
  const saved = () => p.evaluate(id => { const c = JSON.parse(localStorage['ksbd-creator-v1']), r = JSON.parse(localStorage['ksbd-play-roster-v1'])[id]; return [c.icon, r.icon]; }, ID);
  const icon = () => p.locator('.kc-icon b').innerText(), send = (n, t, buffer) => p.locator('[data-act=iconfile]').setInputFiles({ name: n, mimeType: t, buffer }), upload = (...a) => send(...a).then(() => p.locator('dialog[open]').waitFor());
  await p.goto(U() + '/app/creator/');
  await p.evaluate(id => { const s = KSBDCreator.blank(); s.name = 'Testy'; s.pid = id; localStorage['ksbd-creator-v1'] = JSON.stringify(s); }, ID); await p.reload();
  A.deepEqual(await saved(), ['', '']); A.equal(await icon(), 'Icon: Usual'); await p.locator('.kc-icon').scrollIntoViewIfNeeded(); await shot(p, name + '-1-builder');

  // ---- not pictures
  await send('a.jpg', 'image/jpeg', Buffer.from('hello')); await p.locator('.kc-icon [role=alert]').waitFor(); A.match(await p.locator('.kc-icon [role=alert]').innerText(), /isn't a picture/);
  await send('a.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')); await p.waitForTimeout(200); A.equal(await p.locator('dialog').count(), 0, 'took a drawing with code in it'); A.deepEqual(await saved(), ['', '']);

  // ---- fitted, and called off
  const big = await photo(p, 'image/jpeg'); await upload('IMG_0001.JPG', 'image/jpeg', big); await p.locator('dialog[open]').waitFor(); await shot(p, name + '-2-fit');
  const edge = await p.evaluate(() => { const d = document.querySelector('.kc-crop').getBoundingClientRect(), b = document.querySelector('.kc-crop-box').getBoundingClientRect(); return [d.left >= 0 && d.right <= innerWidth && d.top >= 0 && d.bottom <= innerHeight, b.width, b.height]; }); A(edge[0], 'the window runs off the screen'); A(Math.abs(edge[1] - edge[2]) < 1);
  await p.locator('[data-crop=no]').click(); await p.locator('dialog').waitFor({ state: 'detached' }); A.deepEqual(await saved(), ['', '']);

  // ---- as it opens: the middle. Then dragged right until the left edge shows, and zoomed
  await upload('IMG_0001.JPG', 'image/jpeg', big); await p.locator('[data-crop=yes]').click(); await p.waitForFunction(() => /Your picture/.test(document.querySelector('.kc-icon b').textContent)); let v = await saved();
  A.match(v[0], JPEG); A.equal(v[0], v[1]); A(v[0].length < 24000, 'too big: ' + v[0].length); let l = await look(p, v[0]); A.equal(l.w, 192); A.equal(l.h, 192); A(is(l.mid, 240, 200, 144), 'middle ' + l.mid); A(is(l.left, 192, 40, 24));
  await upload('IMG_0001.JPG', 'image/jpeg', big); const box = await p.locator('.kc-crop-box').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await p.locator('.kc-crop-zoom input').fill('40'); for (let i = 0; i < 3; i++) { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + box.width * 0.45, y, { steps: 4 }); await p.mouse.up(); } await shot(p, name + '-3-moved'); await p.locator('[data-crop=yes]').click(); await p.locator('dialog').waitFor({ state: 'detached' });
  l = await look(p, (await saved())[0]); A(is(l.mid, 192, 40, 24), 'dragged: ' + l.mid);
  // two fingers apart zoom in, about the spot between them
  await upload('IMG_0001.JPG', 'image/jpeg', big); await p.evaluate(() => {
    const b = document.querySelector('.kc-crop-box'), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, f = (t, id, dx) => b.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x + dx, clientY: y, bubbles: true }));
    f('pointerdown', 11, -20); f('pointerdown', 12, 20); f('pointermove', 11, -80); f('pointermove', 12, 80); f('pointerup', 11, -80); f('pointerup', 12, 80); });
  A(+await p.locator('.kc-crop-zoom input').inputValue() > 40, 'pinching did nothing'); await p.locator('[data-crop=yes]').click(); await p.locator('dialog').waitFor({ state: 'detached' });
  l = await look(p, (await saved())[0]); A(is(l.mid, 240, 200, 144) && is(l.left, 240, 200, 144), 'pinched: ' + l.mid + ' ' + l.left);
  // see-through and small, and the portrait
  await upload('b.png', 'image/png', await photo(p, 'image/png', 90, 60)); await p.locator('[data-crop=yes]').click(); await p.locator('dialog').waitFor({ state: 'detached' }); l = await look(p, (await saved())[0]); A.equal(l.w, 192);
  await p.locator('[data-act=portrait]').setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: big }); await p.locator('[data-act=iconport]').click(); await p.locator('[data-crop=yes]').click(); await p.locator('dialog').waitFor({ state: 'detached' });
  await p.locator('.kc-icon').scrollIntoViewIfNeeded(); await shot(p, name + '-4-chosen'); await p.reload(); A.equal(await icon(), 'Icon: Your picture', 'forgotten'); v = await saved();
  A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.kc-icon, .kc-icon *, .kc-crests')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < 0); }).length), 0, 'runs off the side');
  // a share link leaves it out
  await p.evaluate(() => document.querySelector('.kc-step[data-v=sheet], [data-act=tab][data-v=sheet]').click()); await p.locator('[data-act=share]').first().click(); await p.waitForFunction(() => { const i = document.querySelector('.kc-share input'); return i && i.value; }); const url = await p.locator('.kc-share input').inputValue(); A(/#b=/.test(url) && url.length < v[0].length / 2, 'the link holds the picture: ' + url.length);
  await p.evaluate(() => document.querySelector('[data-act=tab][data-v=origin]').click()); await p.locator('.kc-icon').waitFor();

  // ---- in a fight: both looks of the flat map, the cards, and nobody else
  await p.goto(U() + '/app/'); await p.evaluate(() => { localStorage['ksbd-play-map3d'] = 'off'; KSBDPlay.figures.set(true); }); await fight(p, { [K]: 'me', white: 'me' });
  all(await shown(p, '.kp-board .kp-cpown img'), 'on the flat map'); A.equal(await p.locator('.kp-board .kp-cpown').count(), 1); all(await shown(p, '#ksbd-play .kp-ppa img.kp-ownpic'), 'on the cards'); await shot(p, name + '-5-fight');
  await p.evaluate(() => { KSBDPlay.figures.set(false); KSBDPlay._t.render(); }); all(await shown(p, '.kp-board .kp-avi img.kp-ownpic'), 'in a round icon'); await shot(p, name + '-6-round');
  // the game master's model comes first, and its "Usual" gives the icon back
  const gm = m => p.evaluate(([k, m]) => { const u = KSBDPlay.state().units.find(u => u.key === k); KSBDPlay._t.gmTool({ op: 'look', id: u.id, m, z: 1 }); KSBDPlay._t.render(); return document.querySelectorAll('.kp-board img.kp-ownpic').length; }, [K, m]);
  A.equal(await gm('saar'), 0); A.equal(await gm(''), 1);
  // the setup list and the arena
  await p.evaluate(k => { KSBDPlay.figures.set(true); localStorage.removeItem('ksbd-play-fight-v1'); localStorage.removeItem('ksbd-play-fight-v3'); localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: { [k]: 'me' }, mode: 'solo', speed: 0 })); }, K); await p.reload();
  await p.evaluate(() => document.querySelector('[data-arena=open]').click()); all(await shown(p, '#ksbd-play .kg-team img.kp-ownpic'), 'the party list'); await shot(p, name + '-7-party'); if (name === 'phone') await p.locator('[data-game=tab][data-k=fight]').first().click();
  await p.locator('[data-arena=start]').first().click(); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 }); all(await shown(p, '.kpar-medal img.kp-ownpic'), 'the arena'); await shot(p, name + '-8-arena');
  // saving a run's gains to the sheet leaves its picture as it was
  await p.evaluate(() => { const x = KSBDPlay.ui.setup.xp; x['c:ar-testy'] = (x['c:ar-testy'] || []).concat({ a: 'w1', n: 3, t: Date.now(), w: 'The arena, battle 1' }); KSBDPlay.render(); });
  await p.locator('[data-arena=look]').first().click(); await p.locator('[data-arena=keep]').first().click(); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy()); A.deepEqual(await saved(), v, 'saving back lost the picture');

  // ---- a crest, and back to usual
  await p.goto(U() + '/app/creator/'); await p.locator('.kc-crests summary').click(); A(await p.locator('.kc-crests button').count() > 40); await p.locator('.kc-crests button[data-v=snake]').click(); A.deepEqual(await saved(), ['snake', 'snake']); await p.locator('.kc-icon').scrollIntoViewIfNeeded(); await shot(p, name + '-9-crest');
  await p.goto(U() + '/app/'); await fight(p, { [K]: 'me', white: 'me' }); A.equal(await p.locator('.kp-board .kp-pc .kp-cp use').getAttribute('href'), '#kg-snake');
  await p.goto(U() + '/app/creator/'); await p.locator('.kc-icon [data-act=icon]').click(); A.deepEqual(await saved(), ['', '']);
  // only small JPEGs count
  A.deepEqual(await p.evaluate(() => { const ok = KSBDIcon.clean, bomb = btoa('\xff\xd8\xff\xc0\x00\x11\x08\xff\xff\xff\xff\x03' + '\x01\x11'.repeat(20)); return ['https://example.com/a.jpg', 'data:image/svg+xml;base64,PHN2Zy8+', 'data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,' + bomb, 'x" onerror="alert(1)', '__proto__', 'constructor', 'data:image/jpeg;base64,' + 'A'.repeat(30000), 7, null, { a: 1 }].map(ok).filter(Boolean); }), []);
  // the rules page's builder has no crests, but takes a picture
  await p.goto(U() + '/rules/creator/'); await upload('a.jpg', 'image/jpeg', big); await p.locator('[data-crop=yes]').click(); await p.locator('dialog').waitFor({ state: 'detached' }); A.equal(await icon(), 'Icon: Your picture'); A.equal(await p.locator('.kc-crests').count(), 0); await p.locator('.kc-icon').scrollIntoViewIfNeeded(); await shot(p, name + '-10-rules');
  await c.close(); return v[1];
}

// three players: the host, a friend who brings a picture, and one who comes late
async function room(b) {
  const one = RELAY ? null : await b.newContext({ viewport: { width: 1300, height: 850 } }), ctx = async o => one || b.newContext(o);
  const open = async (name, o) => { const p = await (await ctx(o)).newPage(); watch(p, name); await p.addInitScript(r => { window.KSBD_RELAY = r; localStorage['ksbd-play-map3d'] = 'off'; }, RELAY); return p; };
  const phone = (({ defaultBrowserType, ...o }) => o)(devices['iPhone 13']), wide = { viewport: { width: 1300, height: 850 } };
  const H = await open('host', wide), Ana = await open('Ana', phone);
  await Ana.goto(U() + '/app/'); const pic = 'data:image/jpeg;base64,' + await Ana.evaluate(() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 192; g.fillStyle = '#20a040'; g.fillRect(0, 0, 192, 192); g.fillStyle = '#fff'; g.fillRect(70, 30, 50, 130); return c.toDataURL('image/jpeg').split(',')[1]; });
  const sheet = (name, icon) => ({ name, icon, build: { icon }, title: name, path: 'Edge', disc: 'The Hunter', tier: 1, Def: 7, HP: 20, armor: 0, guard: 3, edge: 2, F: 2, abil: [], loadout: [], gear: 'Sword', form: '', sig: '', plan: { actions: [] } });
  await Ana.evaluate(l => { localStorage['ksbd-play-roster-v1'] = JSON.stringify(l); }, { zed: sheet('Zed', pic), bad: sheet('Bad', 'https://example.com/x.jpg" onerror="window.__bad=1') });
  await H.goto(U() + '/app/'); await H.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me' }; KSBDPlay.ui.setup.enc = 'alley'; KSBDPlay.ui.setup.speed = 0; KSBDPlay.ui.screen = 'setup'; KSBDPlay._t.render(); document.querySelector('[data-net=open]').click(); });
  const code = await H.waitForFunction(() => { const c = document.querySelector('.kp-netcode'); return c && /is open/.test(c.parentNode.textContent) && c.textContent; }).then(h => h.jsonValue());
  const join = async (p, name) => { await p.goto(U() + '/app/?join=' + code); await p.fill('.kp-netname', name); await p.click('[data-net=join]'); await p.waitForSelector('[data-net=sit]'); };
  await join(Ana, 'Ana'); A.deepEqual(await shown(Ana, '.kp-netcard img'), [true]); // hers, in her own list
  await Ana.click('[data-net=sit][data-key="c:zed"]'); await Ana.click('[data-net=sit][data-key="c:bad"]'); await Ana.waitForFunction(() => document.querySelectorAll('[data-net=stand]').length === 2); await shot(Ana, 'room-1-friend');
  await shot(H, 'room-0-host'); all(await shown(H, '.kg-team img.kp-ownpic'), "on the host's party list"); 
  await H.evaluate(() => { const t = document.querySelector('[data-game=tab][data-k=friends], [data-game=tab][data-k=together]'); if (t) t.click(); }); await H.waitForSelector('[data-net=pic]'); A.equal(await H.locator('[data-net=pic]').count(), 1, 'a bad one was taken for a picture'); await shot(H, 'room-2-host');
  await H.evaluate(() => document.querySelector('[data-cmd=start]').click());
  const ready = p => p.waitForFunction(() => { const g = KSBDPlay.state(); return KSBDPlay.ui.screen === 'play' && g && g.units.length && document.querySelector('.kp-board'); }); for (const p of [H, Ana]) await ready(p);
  const n = p => p.evaluate(() => document.querySelectorAll('#ksbd-play .kp-board .kp-cpown img').length), until = (p, k) => p.waitForFunction(k => document.querySelectorAll('#ksbd-play .kp-board .kp-cpown img').length === k, k);
  for (const p of [H, Ana]) { await until(p, 1); all(await shown(p, '.kp-board .kp-cpown img'), 'in the shared fight'); }
  // late, and only watching
  const Bo = await open('Bo', wide); await join(Bo, 'Bo'); await shot(Bo, 'room-3-late'); await Bo.click('[data-net=watch]'); await ready(Bo); await until(Bo, 1); all(await shown(Bo, '.kp-board .kp-cpown img'), 'for one who came late'); await shot(Bo, 'room-4-late-fight');
  // gone and back: the friend, then the host
  await Ana.reload(); await ready(Ana); await until(Ana, 1); await shot(Ana, 'room-5-back');
  if (RELAY) { await H.reload(); await ready(H); await until(H, 1); await Bo.waitForTimeout(500); for (const p of [Ana, Bo]) { await ready(p); await until(p, 1); } }
  // hidden by the host, for everybody and for those who come back, then shown again
  await H.evaluate(() => { document.querySelector('[data-net=whos]').click(); }); await shot(H, 'room-6-who'); A.match(await H.locator('[data-net=pic]').innerText(), /Hide/); await H.click('[data-net=pic]');
  for (const p of [H, Ana, Bo]) await until(p, 0); if (RELAY) A(!(await Bo.evaluate(() => JSON.stringify(KSBDPlay.heroes || '') + document.body.innerHTML)).includes(pic)); /* tabs share their saved characters */ await Bo.reload(); await Bo.waitForFunction(() => document.querySelector('[data-net=watch]') || KSBDPlay.ui.screen === 'play'); if (await Bo.locator('[data-net=watch]').count()) await Bo.click('[data-net=watch]'); await ready(Bo); A.equal(await n(Bo), 0);
  if (RELAY) { await H.reload(); await ready(H); A.equal(await n(H), 0, 'a reload showed it again'); await H.evaluate(() => { if (!document.querySelector('[data-net=pic]')) document.querySelector('[data-net=whos]').click(); }); }
  await H.click('[data-net=pic]'); for (const p of [H, Ana, Bo]) await until(p, 1);
  for (const p of [H, Ana, Bo]) A.equal(await p.evaluate(() => window.__bad), undefined);
  for (const p of [H, Ana, Bo]) await p.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), only = (process.env.ONLY || 'phone,computer,room').split(','), on = (n, f) => only.includes(n) ? f().then(() => console.log(n + ' ok')) : null;
  await Promise.all([on('phone', () => run(b, 'phone', devices['iPhone 13'])), on('computer', () => run(b, 'computer', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })), on('room', () => room(b))]);
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e, errs); process.exit(1); });
