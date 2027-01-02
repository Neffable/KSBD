// The Classic Arena: only legal new Tier I characters go in. The ready-made heroes pass; characters with too much XP, the
// wrong Tier, override, a Key or something left to pick don't, each with its section in red; one can be built or mended on the
// spot without changing the original; and a run starts from 12 XP, with the rest back on the sheet when its gains are saved.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-classic.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); c.setDefaultTimeout(8000);
  await c.addInitScript(() => { window.KSBD_RELAY = ''; });
  c.on('page', p => { p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load|ERR_/.test(m.text())) errs.push(m.text()); }); });
  const p = await c.newPage(), tap = s => p.locator(s).first().tap(), text = () => p.locator('#ksbd-play').innerText();
  const shot = async (n, full) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }); } };
  const idle = async () => { await p.waitForTimeout(60); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 }); };
  const get = k => p.evaluate(k => JSON.parse(localStorage[k] || '{}'), k), roster = () => get('ksbd-play-roster-v1');
  const looked = k => p.evaluate(k => { const r = KSBDPlay.campaigns.arena.looked(k); return r && { f: r.faults.map(f => f.step + '/' + f.sec), t: r.faults.map(f => f.text).join(' '), n: r.notes.join(' ') }; }, k);
  const inB = p.frameLocator('.kp-arframe'), card = n => p.locator('.ks-hero', { hasText: n }).first(), fix = n => p.locator('.ks-fix', { hasText: n }), put = async (n, v) => { await card(n).locator('.ks-hit').tap(); if (v === 'ai') await p.locator('.ks-slot', { hasText: n }).locator('[data-v=ai]').tap(); await idle(); };
  const go = () => p.locator('[data-campgo]');

  // ---- characters made in the creator: [id, what's done to one of the templates]
  await p.goto(U + '/app/creator/');
  await p.evaluate(() => {
    const C = KSBDCreator, mk = (pid, name, t, fn) => { C.template(C.templates[t]); const s = C.S; s.pid = pid; s.name = name; if (fn) fn(s); C.render(); };
    const many = s => { const tr = C.D.trees.find(x => s.nodes[x.name]); tr.nodes.forEach(n => { if (!C.nodeGate(tr.name, n.name) && !C.has(tr.name, n.name)) s.nodes[tr.name].push(n.name); }); };
    mk('good', 'Goodie', 0);
    mk('rich', 'Richie', 0, s => { s.xpEarned = 20; });
    mk('over', 'Overdone', 1, many);
    mk('high', 'Highborn', 0, s => { s.tier = 3; C.normalize(); many(s); });
    mk('gm', 'Gemma', 1, s => { s.override = true; C.render(); C.disc().abilities.forEach(a => { s.abilities[a.name] = { talents: [] }; }); s.key.has = true; s.burdens = [{ t: 'A limp', on: ['', ''] }]; });
    mk('half', 'Halfway', 2, s => { s.abilities = {}; s.attributes.Might = 1; s.nodes = {}; s.ideals = ['', '', '']; });
    mk('mage', 'Magus', 4, s => { s.implement = ''; });
    mk('last', 'Zed', 3);
  });
  const before = await roster(); A.equal(Object.keys(before).length, 8);

  // ---- the mode, and what it says about each
  await p.goto(U + '/app/'); await p.evaluate(() => { localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, KSBDPlay.ui.setup, { party: {}, mode: 'party', speed: 0 })); }); await p.reload();
  await tap('[data-arena=open]'); A.equal(await p.locator('.kpar-check').count(), 0, 'the open arena checks nobody'); await tap('[data-arena=mode][data-id="1"]'); await idle();
  for (const k of ['cutter', 'monk', 'boss', 'angel', 'white', 'hunter', 'c:good', 'c:last']) { const q = await looked(k); A.deepEqual(q.f, [], k + ' is legal: ' + q.t); };
  A.deepEqual((await looked('c:rich')).f, []); A.match((await looked('c:rich')).n, /other 8 stays on the sheet/);
  const o = await looked('c:over'); A.deepEqual(o.f, ['Martial/']); A.match(o.t, /costs \d+ XP, and a new one has 12\. Give back \d+ XP/);
  const h = await looked('c:high'); A(h.f.includes('Origin/Tier') && h.f.includes('Martial/'), h.f.join()); A.match(h.t, /Tier III character/); A.match(h.t, /Not open to a new Tier I/);
  const g = await looked('c:gm'); ['Gear/Key', 'Life/Burdens'].forEach(x => A(g.f.includes(x), g.f.join())); A.match(g.t, /costs \d+ XP/);
  const ha = await looked('c:half'); ['Discipline/Abilities', 'Attributes/Body', 'Martial/'].forEach(x => A(ha.f.includes(x), ha.f.join())); A.match(ha.n, /never uses it: Ideals/);
  A.deepEqual((await looked('c:mage')).f, ['Art/Implement']);
  await shot('list', true);

  // ---- start is shut until everyone is legal
  await put('Goodie', 'me'); A.match(await go().innerText(), /Enter the arena/); await put('Gemma', 'ai'); A.match(await go().innerText(), /Not legal yet/);
  A(await fix('Gemma').locator('.kpar-bad li button').count() >= 3); A.match(await p.locator('.ks-slot', { hasText: 'Gemma' }).innerText(), /Not allowed/); A.match(await p.locator('.ks-slot', { hasText: 'Goodie' }).innerText(), /Legal/); A.match(await card('Highborn').innerText(), /Not allowed in yet/); await fix('Gemma').locator('.kpar-bad').scrollIntoViewIfNeeded(); await shot('refused');
  await p.evaluate(() => KSBDPlay.campaigns.arena.start()); await idle(); A(!(await p.evaluate(() => !!KSBDPlay.ui.setup.camp)), 'not through the back door either');
  await tap('[data-game=tab][data-k=fight]'); A.match(await text(), /Gemma can't go in yet/); await shot('arena-tab'); await go().tap(); A(await fix('Gemma').isVisible());

  // ---- mending a copy: the section is red, and the original never changes
  await fix('Gemma').locator('.kpar-bad li button', { hasText: 'Key' }).tap(); await idle();
  A.match(await inB.locator('.kc-sec.kc-bad').first().innerText(), /Key[\s\S]*A Key comes from the story/i); A(await inB.locator('.kc-step.kc-bad').count() >= 3); await inB.locator('.kc-sec.kc-bad').first().scrollIntoViewIfNeeded(); await shot('mend-key');
  await inB.locator('.ka-top').first().evaluate(() => window.scrollTo(0, 0)); await shot('mend-top');
  await inB.locator('[data-act=arenatrim]').tap(); A.equal(await inB.locator('.kc-sec.kc-bad').count(), 0); A.match(await inB.locator('.kc-newbar').textContent(), /Give back \d+ XP/);
  for (let i = 0; i < 9 && await inB.locator('.kc-newbar.kc-bad').count(); i++) await p.evaluate(() => { const f = document.querySelector('.kp-arframe').contentWindow, d = f.document; if (!d.querySelector('.kc-step.on[data-v=discipline]')) d.querySelector('.kc-step[data-v=discipline]').click(); const t = [...d.querySelectorAll('.kl-tile.on')].pop(); t.click(); d.querySelector('.kl-take.on').click(); });
  A.match(await inB.locator('.kc-newbar').innerText(), /legal new Tier I/i); await shot('mended'); await inB.locator('[data-act=arenadone]').tap(); await idle();
  let r = await roster(), id = Object.keys(r).find(x => !before[x]); A(id); A.equal(r[id].name, 'Gemma (new)'); A.deepEqual(r.gm, before.gm, 'the original is as it was'); A.equal(r[id].build.override, false);
  A.deepEqual(await p.evaluate(() => Object.keys(KSBDPlay.ui.setup.party).filter(k => KSBDPlay.ui.setup.party[k] !== 'off').sort()), ['c:good', 'c:' + id].sort()); A.match(await go().innerText(), /Enter the arena/);
  // looked at and not touched: no copy. Changed again: the same one
  await card('Richie').locator('[data-arena=mend]').tap(); await idle(); await inB.locator('[data-act=arenadone]').tap(); await idle(); A.equal(Object.keys(await roster()).length, 9);
  await card('Gemma (new)').locator('[data-arena=mend]').tap(); await idle(); await inB.locator('[data-k=name]').fill('Gem'); await inB.locator('[data-act=arenadone]').tap(); await idle(); r = await roster(); A.equal(Object.keys(r).length, 9); A.equal(r[id].name, 'Gem');

  // ---- a new one, built on the spot: blank is red, unnamed is kept as a draft, and a template with a name will do
  await p.evaluate(() => { KSBDPlay.ui.setup.party = {}; KSBDPlay.ui.setup.mode = 'solo'; KSBDPlay.render && KSBDPlay.render(); });
  await tap('[data-arena=make]'); await idle(); A.match(await inB.locator('.kc-newbar').innerText(), /things to fix/); A.equal(await inB.locator('[data-act=tier]').count(), 1); await shot('blank');
  await inB.locator('[data-act=template]').nth(1).tap(); A.match(await inB.locator('.kc-sec.kc-bad').innerText(), /Give your character a name/); await inB.locator('.ka-top a').tap(); await idle(); A.match(await text(), /Go on with the new character/); A.equal(Object.keys(await roster()).length, 9);
  await tap('[data-arena=make]'); await idle(); await inB.locator('[data-k=name]').fill('Newt'); A.equal(await inB.locator('.kc-bad').count(), 0); await inB.locator('[data-act=arenadone]').tap(); await idle(); A.equal(Object.keys(await roster()).length, 10); A.match(await card('Newt').getAttribute('class'), /ks-in/); A.match(await text(), /Build a new character/);

  // ---- the run: 12 XP whatever the sheet has, and the rest is still there when the gains are saved
  await put('Richie', 'me'); await go().tap(); await idle(); await p.locator('.kpar-track').waitFor(); A.match(await text(), /Classic Arena/); await shot('run');
  const K = 'c:ar-rich', hero = () => p.evaluate(k => { const q = KSBDPlay.ui.setup.camp.arena.heroes[k]; return [q.build.xpEarned, q.base, q.spare, KSBDPlay.bag.left(k)]; }, K);
  const spent = 12 - (await hero())[3]; A.deepEqual((await hero()).slice(0, 3), [12, 20, 8]);
  await p.evaluate(() => { KSBDPlay.ui.setup.camp.arena.gates.forEach(x => { x.prize = 'smoke'; }); }); await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  await p.evaluate(() => { KSBDPlay.state().units.forEach(u => { if (u.side !== 'pc') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); }); await p.waitForFunction(() => KSBDPlay.state().over); await p.locator('[data-cmd=setup]').last().tap(); await idle();
  await p.reload(); await tap('[data-arena=open]'); await idle(); A.deepEqual((await hero()).slice(0, 3), [12, 20, 8], 'kept');
  await tap('[data-arena=look]'); A.match(await text(), /\+3 XP earned/); await tap('[data-arena=keep]'); await idle(); r = await roster(); A.equal(r.rich.build.xpEarned, 23); A.equal(r.rich.xpLeft, 23 - spent); A.equal(await p.locator('[data-arena=look]').count(), 0);
  await tap('[data-arena=undo]'); A.deepEqual((await roster()).rich, before.rich);
  await tap('[data-arena=quit]'); await tap('[data-arena=quit]'); A.match(await text(), /Classic/); await tap('[data-arena=new]'); if (await p.locator('[data-arena=new]').count()) await tap('[data-arena=new]');
  A.equal(await p.locator('[data-arena=mode][data-id="1"]').getAttribute('aria-pressed'), 'true');
  // the open arena still takes anyone, with all their XP
  await tap('[data-arena=mode][data-id=""]'); await put('Highborn', 'me'); await go().tap(); await idle(); await p.locator('.kpar-track').waitFor(); A.equal(await p.evaluate(() => KSBDPlay.heroes['c:ar-high'].T), 3); A.doesNotMatch(await text(), /Classic Arena/);

  // ---- on a computer
  const w = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(); w.setDefaultTimeout(8000); w.on('pageerror', e => errs.push(e.stack)); await w.addInitScript(() => { window.KSBD_RELAY = ''; });
  const all = await c.storageState(); await w.goto(U + '/app/'); await w.evaluate(l => { l.forEach(x => { localStorage[x.name] = x.value; }); delete localStorage['ksbd-play-runs-v1']; const s = JSON.parse(localStorage['ksbd-play-v1']); s.camp = null; s.arenaClassic = true; s.mode = 'party'; s.party = { cutter: 'me', 'c:gm': 'ai', 'c:half': 'ai' }; localStorage['ksbd-play-v1'] = JSON.stringify(s); }, all.origins[0].localStorage); await w.reload();
  const still = async () => { await w.waitForTimeout(80); await w.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 }); if (SHOTS) await w.waitForTimeout(300); };
  await w.locator('[data-arena=open]').click(); await still(); A.equal(await w.locator('.kpar-bad ul').count(), 2); A.match(await w.locator('[data-campgo]').innerText(), /2 heroes aren't legal/); if (SHOTS) await w.screenshot({ path: path.join(SHOTS, 'wide-list.png') });
  await w.locator('[data-arena=mend][data-id="c:gm"][data-tab=discipline]').click(); await still(); A(await w.frameLocator('.kp-arframe').locator('.kc-newbar li').first().isVisible()); if (SHOTS) await w.screenshot({ path: path.join(SHOTS, 'wide-mend.png') });
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
