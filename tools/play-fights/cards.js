// The cards you get by pointing at a hero or a hex: a hero's fits the window and keeps the long
// text folded, a click holds it open, and a hex says who stands on it.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/cards.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); });
async function run(b, name, view, url) {
  const errs = [], p = await b.newPage({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1 }); p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
  await p.goto('http://localhost:' + srv.address().port + url);
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me', boss: 'me', angel: 'me' }, enc: 'champion', ask: false, speed: 0, map: '', gm: '' }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); } };
  const show = c => p.evaluate(c => { KSBDPlay.ui.card = c; KSBDPlay._t.render(); const e = document.querySelector('.kp-pop'), r = e.getBoundingClientRect(); return { text: e.innerText.replace(/\s+/g, ' '), fits: r.top >= 0 && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth, whole: e.scrollHeight <= e.clientHeight + 1 }; }, c);
  const us = await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side === 'pc').map(u => ({ id: u.id, key: u.key, name: u.name, crew: !!u.crew })));
  for (const u of us) {
    const c = await show({ type: 'unit', id: u.id, hover: view.width > 640 }), why = name + ', ' + u.name;
    A(c.fits, why + ' runs over'); A(c.whole || view.width < 640, why + ' has to be scrolled');
    A.match(c.text, /Flame.*Defense.*Guard.*Armor.*To hit.*Damage.*Reach/, why);
    if (!u.crew) { A.match(c.text, /Halo .*Gear/, why); A.equal(await p.locator('.kp-pop .kp-scab:visible').count(), view.width > 640 ? await p.locator('.kp-pop .kp-scab').count() : 0, why); }
    if (u.key === 'cutter' || u.key === 'angel') await shot('hero-' + u.key);
  }
  const m = us.find(u => u.key === 'cutter');
  if (view.width > 640) {
    // point at the hero, then click: the card stays, with its text to open
    await p.evaluate(id => { const g = KSBDPlay.state(); KSBDPlay.ui.card = null; g.waiting.resolve(g.units.find(u => u.id === id)); }, m.id); // the first click on a hero who's ready picks them
    await p.waitForFunction(() => { const w = KSBDPlay.state().waiting; return w && w.kind === 'act'; });
    await p.locator('.kp-board .kp-tok[data-unit="' + m.id + '"]').first().hover(); await p.waitForSelector('.kp-pop.kp-hovered:not([hidden]) .kp-khow', { timeout: 5000 });
    await p.mouse.down(); await p.mouse.up(); await p.waitForSelector('.kp-pop:not(.kp-hovered):not([hidden]) .kp-kmore', { timeout: 5000 }); await p.mouse.move(5, 5); await p.waitForTimeout(700);
  } else await show({ type: 'unit', id: m.id });
  await p.locator('.kp-kmore > summary').click(); await p.waitForTimeout(100); await p.evaluate(() => KSBDPlay._t.render());
  A(await p.locator('.kp-kmore').evaluate(e => e.open), name + ': a redraw shut the text'); A.match(await p.locator('.kp-kmore').innerText(), /Signature \(Halo 6\)/); await shot('full-text');
  // someone standing on several kinds of ground at once
  await p.evaluate(id => { const g = KSBDPlay.state(), u = g.units.find(u => u.id === id); g.enc.Z[u.pos].feats = [{ type: 'hazard', name: 'Boiling oil', dmg: 2, tags: ['lingering', 'hindering'] }, { type: 'cover', grade: 'light', name: 'Crates' }]; window.__z = u.pos; }, m.id);
  const z = await show({ type: 'zone', col: await p.evaluate(() => window.__z), row: 0 });
  A.match(z.text, /Boiling oil .*Crates Light cover.*Mathra/); A(z.fits, name + ': the hex runs over'); await shot('ground');
  A.deepEqual(errs, [], name); console.log('ok ' + name); await p.close();
}
// a character from the creator, with a long stance and a great many passives, in a low window
async function own(b) {
  const errs = [], p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SHOTS ? 2 : 1 }); p.on('pageerror', e => errs.push(e.stack));
  const always = ['First Cut', 'Clean Line', 'Half-Step', 'One Cut'].concat([...Array(12)].map((_, i) => 'Borrowed Trick ' + i)).map(name => ({ name, text: 'Words about ' + name }));
  await p.addInitScript(c => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ own: c })); }, { id: 'own', name: 'Tester', title: 'Human', disc: 'Cutter', path: 'Edge', tier: 1, Def: 10, HP: 14, armor: 0, guard: 3, edge: 3, hit: 1, form: 'First Cut',
    formText: "your Strikes ignore 1 Armor. While in this Form you can't make more than one Strike a turn, even with abilities that grant extra attacks, except the extra Strikes this tree gives (Meti's Infinite Edge, Unbroken Stream).", abil: ['Draw and Cut', 'Parting Cut'], loadout: ['Draw and Cut'], atags: ['Bladed'], gear: 'Broken heirloom jian (Medium; Balanced, Piercing), no armour', halo3: 'Hair-Fine Edge: Your Strikes ignore 1 Armor.', sig: 'Final Slash', convText: 'I will master the cut', attrs: { Grace: 3, Resolve: 3 },
    plan: { actions: [{ name: 'Draw and Cut', text: 'x' }], always, watch: [{ name: 'Parting Cut', text: 'When a foe Withdraws from Close, Strike it.' }] } });
  await p.goto('http://localhost:' + srv.address().port + '/app/');
  await p.evaluate(() => KSBDPlay.setup({ party: { 'c:own': 'me' }, enc: 'champion', ask: false, speed: 0, map: '', gm: '' }));
  await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  const see = hover => p.evaluate(hover => { KSBDPlay.ui.card = { type: 'unit', id: KSBDPlay.state().units.find(u => u.side === 'pc').id, hover, full: !hover }; KSBDPlay._t.render(); const e = document.querySelector('.kp-pop'), r = e.getBoundingClientRect(); return { text: e.innerText.replace(/\s+/g, ' '), whole: e.scrollHeight <= e.clientHeight + 1, fits: r.top >= 0 && r.bottom <= innerHeight, two: document.querySelector('.kp-kform > span').offsetHeight < 45 }; }, hover);
  const c = await see(true); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'own.png') });
  A(c.whole && c.fits && c.two, 'own character: too tall'); A.match(c.text, /First Cut Your Strikes.*Draw and Cut Interrupts Parting Cut Passives Clean Line.*3 Hair-Fine Edge 6 Final Slash/); A.doesNotMatch(c.text, /Signature/);
  A.match((await see(false)).text, /Infinite Edge, Unbroken Stream.*Signature \(Halo 6\): Final Slash/);
  A.deepEqual(errs, []); console.log('ok your own character'); await p.close();
}
srv.listen(0, async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([['computer', { width: 1440, height: 850 }, '/app/'], ['phone', { width: 390, height: 800 }, '/app/'], ['rules-page', { width: 1300, height: 850 }, '/rules/play/']].map(a => run(b, ...a).catch(e => { bad = 1; console.error(a[0], e.message); })).concat(own(b).catch(e => { bad = 1; console.error('own', e.message); })));
  await b.close(); srv.close(); process.exit(bad);
});
