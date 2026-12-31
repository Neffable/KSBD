// What a game master keeps and uses (docs/assets/play-gm.js, play-story-map.js, play-pics.js): the
// binder in the editor, on their screen and over a fight; the story map, dragged about; pictures; the
// recap; and what friends, a campaign file and a backup get of it all.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/binder.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'binder-'));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const context = async o => { const c = await b.newContext(o); c.setDefaultTimeout(6000); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await c.addInitScript(() => { window.KSBD_RELAY = ''; try { localStorage['ksbd-play-map3d'] = 'off'; } catch (e) { /* a blank page */ } }); return c; };
  const ctx = await context({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), p = await ctx.newPage();
  const shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(700); await q.screenshot({ path: path.join(SHOTS, 'gm-' + n + '.png') }); } };
  const click = (s, q = p) => q.locator(s).first().click(), gm = (w, id, q = p) => click('[data-gm="' + w + '"]' + (id ? '[data-id="' + id + '"]' : ''), q), camp = (w, id, q = p) => click('[data-camp="' + w + '"]' + (id ? '[data-id="' + id + '"]' : ''), q);
  const text = (s = '#ksbd-play', q = p) => q.locator(s).first().innerText(), kept = () => p.evaluate(() => KSBDPlay.campaigns.byId('k:toll')), run = () => p.evaluate(() => KSBDPlay.ui.setup.camp);
  const write = (k, v, q = p) => q.locator('[data-gmf="' + k + '"]').fill(v), saved = () => p.waitForTimeout(450);
  const waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && (g.waiting || g.over) && !g.busy; });
  await p.goto(U + '/app/');
  // a noisy picture, so that it has to be made smaller
  const pic = path.join(dir, 'gate.png'); fs.writeFileSync(pic, Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 2400; c.height = 1500; const d = x.createImageData(2400, 1500); let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = s * 48271 % 2147483647; d.data[i] = 90 + s % 60; d.data[i + 1] = 40 + s % 50; d.data[i + 2] = 30; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1]; }), 'base64'));
  await p.evaluate(() => {
    const s = KSBDPlay.ui.setup, C = KSBDPlay.campaigns; s.speed = 0; s.party = { cutter: 'me', monk: 'me' };
    C.store(C.clean({ id: 'k:toll', name: 'The Toll Road', scenes: [
      { id: 'gate', t: 'story', title: 'At the gate', text: 'Rain.', gm: 'Mother Tarn told him to.', ways: [{ text: 'Pay the toll', to: 'pay' }, { text: 'Climb' }], cards: [{ title: 'A letter', text: 'Hold them.' }] },
      { id: 'wall', t: 'check', title: 'The wall', act: 'Sneak' }, { id: 'pay', t: 'story', title: 'Counting House' }, { id: 'yard', t: 'fight', title: 'In the yard', enc: 'alley' }, { id: 'inn', t: 'rest' }] }));
    C.open('k:toll');
  });

  // ---- the story map: arrows say what play does, cards move, and a dot dropped on a card leads there
  const at = async s => { const r = await p.locator(s).first().boundingBox(); return [r.x + r.width / 2, r.y + Math.min(r.height / 2, 14)]; };
  const drag = async (from, to) => { const [a, c] = [await at(from), typeof to === 'string' ? await at(to) : to]; await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 4 }); await p.mouse.move(...c, { steps: 4 }); await p.mouse.up(); };
  const rows = id => p.evaluate(id => { const c = KSBDPlay.campaigns.byId('k:toll'); return KSBDPlay.campaigns.map.rows(c, c.scenes.find(s => s.id === id)).map(r => r.to); }, id);
  A.deepEqual(await rows('gate'), ['pay', 'wall']); A.deepEqual(await rows('wall'), ['pay', 'pay', 'pay']); A.deepEqual(await rows('yard'), ['inn', '']); A.deepEqual(await rows('inn'), ['end']);
  A.equal(await p.locator('.kps-svg .kps-e').count(), 2 + 3 + 1 + 1 + 1); await shot('map');
  // the arrows start at the dots
  A.ok(await p.evaluate(() => [...document.querySelectorAll('.kps-svg .kps-e')].every(e => { const m = e.getPointAtLength(0).matrixTransform(e.getScreenCTM()); return [...document.querySelectorAll('.kps-r i')].some(i => { const r = i.getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - m.x, r.y + r.height / 2 - m.y) < 4; }); })), 'an arrow is off its dot');
  await drag('[data-kps=wall] [data-kpsport="end:bad"]', '[data-kps=yard]'); A.deepEqual(await rows('wall'), ['pay', 'pay', 'yard']);
  // the end is off the edge, so the map has to move along
  await p.setViewportSize({ width: 1000, height: 900 }); { const e = await p.locator('.kps-view').boundingBox(); await p.evaluate(() => { document.querySelector('.kps-view').scrollLeft = 300; }); const f = await at('[data-kps=yard] [data-kpsport="lose"]'); await p.mouse.move(...f); await p.mouse.down(); await p.mouse.move(e.x + e.width - 10, f[1], { steps: 6 }); await p.waitForTimeout(1500); await p.mouse.move(...await at('[data-kps=end]'), { steps: 4 }); await p.mouse.up(); await p.setViewportSize({ width: 1440, height: 900 }); } await shot('map-dragged'); A.equal((await kept()).scenes[3].lose, 'end');
  A.equal((await kept()).scenes[0].px, undefined); await p.evaluate(() => { document.querySelector('.kps-view').scrollLeft = 0; }); const was = await at('[data-kps=pay]');
  await drag('[data-kps=pay] .kps-h', [was[0] + 40, was[1] + 260]); const now = await at('[data-kps=pay]'); await shot('map-moved'); A.ok(Math.abs(now[0] - was[0] - 40) < 5 && Math.abs(now[1] - was[1] - 260) < 5, 'the card goes where it was put: ' + [was, now]);
  A.equal(await p.locator('.kps-side .kpc-sc').count(), 0, 'a drag is not a tap'); const c1 = await kept(); A.ok(c1.scenes.every(s => s.px >= 0 && s.py >= 0));
  await click('[data-kps=pay] .kps-h'); A.match(await p.locator('.kps-side [data-kpc=title]').inputValue(), /Counting/);
  await p.locator('.kps-side [data-kpc=title]').fill('The Counting House'); A.match(await text('[data-kps=pay]'), /The Counting House/);
  await camp('add', 'story'); const added = (await kept()).scenes.find(s => !['gate', 'wall', 'pay', 'yard', 'inn'].includes(s.id)); A.ok(await p.locator('[data-kps="' + added.id + '"].kp-on').isVisible());
  // none of the cards lies on another
  A.equal(await p.evaluate(() => { const l = [...document.querySelectorAll('.kps-c')].map(e => e.getBoundingClientRect()); return l.some((a, i) => l.some((c, k) => k > i && a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom)); }), false);
  await shot('map-open'); await camp('cut', added.id); await camp('cut', added.id); await camp('tidy'); A.equal((await kept()).scenes[0].px, undefined);
  await camp('view', 'list'); A.equal(await p.locator('.kpc-list > li').count(), 5); await camp('view', 'map');
  await p.setViewportSize({ width: 800, height: 900 }); await p.locator('.kpc-list').waitFor(); A.equal(await p.locator('.kps').count(), 0); await p.setViewportSize({ width: 1440, height: 900 }); await p.locator('.kps').waitFor();

  // ---- the binder, written in the editor
  await camp('view', 'binder'); await gm('new'); await write('title', 'Mother <b>Tarn'); await write('tag', 'Runs the toll'); await write('text', 'A coat of sewn coins.'); await write('gm', 'She sold their names.');
  await p.locator('[data-gmf=pic]').setInputFiles(pic); await p.locator('.kpg-form img.kpc-pic').waitFor(); await gm('view'); await shot('binder');
  await p.locator('[data-gm=edit]').click(); await write('title', 'Mother Tarn'); await gm('view');
  await gm('kind', 'thread'); await gm('new'); await write('title', 'Who sold our names?'); await p.locator('[data-gmf=link]').selectOption('p:b1'); await p.locator('[data-gmf=link]').selectOption('s:pay'); await shot('binder-edit'); await gm('view');
  let c = await kept(); A.deepEqual(c.pages.map(x => [x.id, x.k, x.title, x.to, x.at]), [['b1', 'person', 'Mother Tarn', [], []], ['b2', 'thread', 'Who sold our names?', ['b1'], ['pay']]]); A.match(c.pages[0].pic, /^i\w+$/);
  A.ok(!JSON.stringify(c).includes('data:image'), 'pictures stay out of localStorage'); A.ok((await p.evaluate(id => KSBDPics.get(id), c.pages[0].pic)).length < 420000);
  await gm('page', 'b1'); A.match(await text('.kpg-p'), /Who sold our names\?/, 'a link works from both ends');
  await gm('page', 'b2'); await gm('done'); A.match(await text('.kpg-list'), /Tied up/); await gm('done');
  await p.locator('[data-gmf=q]').fill('coins'); A.match(await text('.kpg-list'), /Mother Tarn/); A.doesNotMatch(await text('.kpg-list'), /Who sold/); await p.locator('[data-gmf=q]').fill('');
  // a picture on a handout
  await camp('view', 'list'); await camp('open', 'gate'); await p.locator('[data-kpc=cardpic]').setInputFiles(pic); await p.locator('.kpc-way img.kpc-pic').waitFor(); A.match((await kept()).scenes[0].cards[0].pic, /^i\w+$/);

  // ---- played on the game master's screen
  await camp('play', 'k:toll'); await click('[data-game=tab][data-k=fight]'); A.equal(await p.locator('.kpg-b').count(), 0, 'not shown until asked for');
  await p.evaluate(() => { const s = KSBDPlay.ui.setup; s.wounds = { monk: 1 }; s.debt = { cutter: 2 }; s.scarred = { cutter: [{ id: 'eye' }] }; });
  await gm('view-on'); A.match(await text('.kpg-party'), /Mathra[\s\S]*Scar: [\s\S]*Debt 2 of 4[\s\S]*Gub[\s\S]*1 Wound/);
  A.match(await text('.kpg-scene'), /told him to[\s\S]*In this scene:\s*Mother Tarn[\s\S]*Pay the toll\s*The Counting House[\s\S]*Climb\s*The wall/); await gm('page', 'b1'); await shot('screen');
  await gm('show', 'b1'); A.deepEqual((await run()).shown, ['p_b1']); A.match(await text('.kpg-scene'), /sewn coins/); A.equal(await p.locator('.kpg-scene .kpc-shown img').count(), 1);
  await click('summary:has-text("Quick note")'); await p.locator('[data-gmjot]').fill('They like Pell.'); await gm('jot'); await click('summary:has-text("Quick note")'); await p.locator('[data-gmjot]').fill('And his dog.'); await gm('jot');
  c = await kept(); A.deepEqual([c.pages[2].title, c.pages[2].gm], ['Session 1 notes', 'They like Pell.\nAnd his dog.'], 'notes made while playing are in the campaign');
  await p.evaluate(() => { KSBDPlay.ui.setup.wounds = {}; KSBDPlay.ui.setup.scarred = {}; }); await camp('way', '2'); await camp('table', 'bad'); await camp('next');
  await click('[data-cmd=start]'); await waits();
  // over a fight: what's being typed stays put while the fight redraws
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.gm = 'fly'; document.body.append(b); b.click(); b.remove(); }); await p.locator('.kpg-fly').waitFor();
  await gm('kind', 'person'); await gm('page', 'b1'); await gm('edit'); await write('gm', 'She is in the crowd.'); await p.evaluate(() => { KSBDPlay._t.render(); });
  A.equal(await p.evaluate(() => document.activeElement.dataset.gmf), 'gm'); await p.keyboard.type(' End'); const r0 = await p.evaluate(() => KSBDPlay.state().turnNo); await p.keyboard.press('e'); A.equal(await p.evaluate(() => KSBDPlay.state().turnNo), r0);
  await saved(); A.equal((await kept()).pages[0].gm, 'She is in the crowd. Ende'); await gm('view'); await shot('fight');
  await gm('hide', 'b1'); await gm('show', 'b1'); A.match(await text('.kp-hands'), /sewn coins/); await camp('handx'); await p.keyboard.press('Escape'); A.equal(await p.locator('.kpg-fly').count(), 0, JSON.stringify(await p.evaluate(() => { const u = KSBDPlay.ui; return [u.hand, !!u.modal, u.tools, u.binder, document.activeElement.outerHTML.slice(0, 90)]; })));
  await p.evaluate(() => { const g = KSBDPlay.state(); g.units.forEach(u => { if (u.side === 'foe') { u.gone = u.down = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }); await p.waitForFunction(() => KSBDPlay.state().over); await click('[data-cmd=setup]');

  // ---- the recap, and what's new since
  await gm('recap'); const draft = await p.locator('.kpg-b [data-gmf=text]').inputValue();
  A.match(draft, /^At the gate\. They were shown Mother Tarn\. They chose this: Climb\.\nThe wall\. .+ tried to use Sneak\. It goes wrong\.\nIn the yard\. They were shown Mother Tarn\. They won the fight \(.+\) in 1 round\.\nLong rest\.$/, draft); await shot('recap');
  await gm('view'); await gm('recap'); A.match(await text('.kpg-bar'), /Nothing has happened/); await camp('next'); await gm('recap'); A.match(await p.locator('.kpg-b [data-gmf=title]').inputValue(), /Session 2 recap/);
  A.equal(await p.locator('.kpg-b [data-gmf=text]').inputValue(), 'They took a long rest.');
  // starting over keeps the binder, and shows nobody anything
  await p.reload(); await p.evaluate(() => KSBDPlay.campaigns.open()); await camp('restart', 'k:toll'); await camp('restart', 'k:toll'); await camp('play', 'k:toll'); A.equal((await run()).pages.length, 5); A.deepEqual((await run()).shown || [], []);

  // ---- a friend sees what they're shown, picture and all, and never the rest
  await p.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me' }; KSBDPlay._t.render(); }); await click('[data-game=tab][data-k=friends]'); await click('[data-net=open]'); const url = await p.locator('[data-net=copy]').getAttribute('data-url');
  const g = await ctx.newPage(); await g.goto(url); await g.locator('.kp-netname').fill('Ana'); await click('[data-net=join]', g); await g.locator('.kpc-title').waitFor();
  await g.waitForFunction(() => /At the gate/.test(document.body.innerText)); await click('[data-game=tab][data-k=fight]'); await gm('view-on'); await gm('page', 'b1'); await gm('show', 'b1'); await g.locator('.kpc-shown img.kpc-pic').waitFor(); await shot('friend', g);
  A.match(await text('#ksbd-play', g), /sewn coins/); A.doesNotMatch(await g.content(), /in the crowd/);
  const lent = await p.evaluate(() => JSON.stringify(KSBDPlay.campaigns.lent(KSBDPlay.ui.setup.camp))); A.match(lent, /sewn coins/); A.doesNotMatch(lent, /in the crowd|Who sold our|like Pell/);
  await gm('hide', 'b1'); await g.waitForFunction(() => !/sewn coins/.test(document.body.innerText)); await g.close();

  // ---- the file has the binder and the pictures, but not this table's notes
  await p.goto(U + '/app/'); await p.evaluate(() => KSBDPlay.campaigns.open());
  const dl = p.waitForEvent('download'); await camp('file', 'k:toll'); const file = path.join(dir, 'c.json'); await (await dl).saveAs(file); const f = JSON.parse(fs.readFileSync(file)); A.deepEqual(f.campaign.pages.map(x => x.id), ['b1', 'b2']); A.equal(Object.keys(f.pics).length, 2);
  const ctx2 = await context({ ...devices['iPhone 13'], defaultBrowserType: undefined }), q = await ctx2.newPage(); await q.goto(U + '/app/'); await q.evaluate(() => KSBDPlay.campaigns.open()); await q.locator('[data-campfile]').setInputFiles(file); await q.waitForFunction(() => /Added The Toll Road/.test(document.body.innerText));
  // ---- and on a phone
  await camp('edit', '', q); A.equal(await q.locator('.kps').count(), 0); await camp('view', 'binder', q); await gm('page', 'b1', q); await q.locator('.kpg-see img.kpc-pic').waitFor(); A.equal(await q.locator('.kpg-l').isVisible(), false); await shot('phone-page', q); await gm('shut', '', q); A.equal(await q.locator('.kpg-l').isVisible(), true);
  await q.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me' }; }); await camp('play', '', q); await click('[data-game=tab][data-k=fight]', q); await gm('view-on', '', q);
  for (const t of ['scene', 'party', 'binder', 'tools']) { await gm('tab', t, q); await shot('phone-' + t, q); A.deepEqual(await q.evaluate(() => ['.kpg-scene', '.kpg-party', '.kpg-binder', '.kpg-bar > details'].map(s => !!document.querySelector(s).offsetParent)), ['scene', 'party', 'binder', 'tools'].map(x => x === t), t); A.ok(await q.evaluate(() => [...document.querySelectorAll('.kpg-screen *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)), t + ' runs off the side'); }

  // ---- a backup carries the pictures to another browser
  await p.goto(U + '/app/backup/'); await p.waitForFunction(() => /2 pictures/.test(document.querySelector('#here').textContent)); const dl2 = p.waitForEvent('download'); await p.click('#file'); const bk = path.join(dir, 'b.json'); await (await dl2).saveAs(bk);
  const ctx3 = await context({}), z = await ctx3.newPage(); await z.goto(U + '/app/backup/'); await z.locator('#pick').setInputFiles(bk); await z.click('#load'); await z.waitForFunction(() => /2 pictures/.test(document.querySelector('#here').textContent));
  await z.goto(U + '/app/'); A.ok(await z.evaluate(async () => (await KSBDPics.get(KSBDPlay.campaigns.byId('k:toll').pages[0].pic)).startsWith('data:image/jpeg')));
  A.deepEqual(errs, []); console.log('binder: all good'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
