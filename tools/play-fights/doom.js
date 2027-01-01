// The arena's Doom: Ki Rata and two colours of the Art each add 5% to it after a won battle, another Form adds nothing,
// it's rolled once as each battle starts, and on that number or less an extra elite joins and it goes back to 0.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/doom.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || (p.endsWith('.html') ? 'text/html' : 'application/octet-stream') }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (o, party, mode) => {
    const c = await b.newContext(o); c.setDefaultTimeout(15000); await c.addInitScript(() => { window.KSBD_RELAY = ''; try { localStorage.setItem('ksbd-play-map3d', 'off'); } catch (e) { /* none */ } });
    await c.route(u => !/localhost/.test(u.host), r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + '/app/');
    await p.evaluate(({ party, mode }) => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = mode; u.party = party; }, { party, mode });
    await p.locator('[data-arena=open]').first().click(); await p.evaluate(() => KSBDPlay.campaigns.arena.start()); await p.evaluate(() => { KSBDPlay.ui.screen = 'setup'; }); return p;
  };
  const arena = q => q.evaluate(() => JSON.parse(JSON.stringify(KSBDPlay.ui.setup.camp.arena)));
  const doom = (q, n) => q.evaluate(n => { KSBDPlay.ui.setup.camp.arena.doom = n; KSBDPlay.render(); }, n);
  const text = q => q.locator('#ksbd-play').innerText(), shot = async (n, q) => { if (SHOTS) { await q.waitForTimeout(400); await q.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  // start the next battle with the dice set to d, and with the first hero's Form changed for it
  const fight = (q, d, form) => q.evaluate(async ({ d, form }) => {
    const K = KSBDPlay, C = K.campaigns, r = Math.random; if (d) Math.random = () => (d - 0.5) / 100;
    C.begin(); Math.random = r; K.ui.screen = 'play';
    const k = C.arena.standing()[0], h = K.heroes[k], was = h.form; if (form) h.form = form; K.newGame(); h.form = was;
    return { foes: K.state().units.filter(u => u.side === 'foe').map(u => u.kind + ' ' + u.key), log: K.state().log.map(l => l.html || l.t || l.text || JSON.stringify(l)).join('\n'), ki: K.state().units.map(u => u.once && u.once.ki) };
  }, { d, form });
  const win = async (q, taboo) => { await q.evaluate(t => { const K = KSBDPlay; if (t) K.state().units[0].once.taboo = true; K.state().units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); K._t.checkOver(); K.ui.screen = 'setup'; }, taboo); await q.evaluate(() => KSBDPlay.campaigns.arena.climb()); await q.evaluate(() => { KSBDPlay.ui.setup.camp.arena.trophy = []; KSBDPlay.render(); }); };

  const p = await open({ viewport: { width: 1440, height: 900 } }, { cutter: 'me' }, 'solo');
  A(!/Doom/.test(await text(p)), 'not shown to a party that can\'t bring it on');
  let f = await fight(p); A.equal(f.ki[0], undefined); A(!/Doom/.test(f.log), 'nothing is rolled at 0'); await win(p); A.equal((await arena(p)).doom, 0, 'another Form adds nothing');
  // Ki Rata, twice: the second time the GM has already had its Doom for the session
  f = await fight(p, 0, 'Single Point'); A.equal(f.ki[0], 1, 'Ki Rata was used'); await win(p); let a = await arena(p); A.equal(a.doom, 5); A.match(await text(p), /Doom rises by 5%/); A.match(await text(p), /Doom 5%/);
  f = await fight(p, 6, 'Single Point'); A.match(f.log, /Doom 5%: the dice come up 6\. Nobody else comes/); A.equal(f.ki[0], 1, 'seen again in the same session'); await win(p); a = await arena(p); A.equal(a.doom, 10); A.equal(a.hunt, null);
  await doom(p, 35); await shot('doom-computer', p);
  // it comes up: an elite on top of the gate's foes, once, however often the battle is started
  a = await arena(p); f = await fight(p, 35); let now = await arena(p);
  A.equal(now.hunt.of, 35); A.equal(now.hunt.d, 35); A(now.hunt.key); A.equal(now.doom, 0); A(f.foes.includes('elite ' + now.hunt.key)); A.match(f.log, /joins the fight, and Doom goes back to 0%/);
  A.equal(f.foes.length, a.gates[a.gate].foes.reduce((s, e) => s + e[1], 0) + 1 + 0, 'one more than the gate shows');
  const again = await fight(p, 99); A.deepEqual(again.foes, f.foes, 'not rolled again');
  await win(p, true); a = await arena(p); A.equal(a.last.hunter, true); A.equal(a.doom, 5, 'two colours of the Art'); A.match(await text(p), /15 of them for the elite that Doom sent/); A.equal(a.last.coin, 10 + a.last.fast + 15 + (a.last.boss ? 10 : 0), 'the bounty');
  // both at once
  await doom(p, 0); await fight(p, 0, 'Single Point'); await win(p, true); A.equal((await arena(p)).doom, 10);
  // kept over a reload
  await doom(p, 45); await p.evaluate(() => { KSBDPlay.campaigns.arena.pick(0); }); await p.reload(); await p.locator('[data-arena=open]').first().click(); A.equal((await arena(p)).doom, 45);
  // never in the Ring of Power
  A.deepEqual(await p.evaluate(() => { const C = KSBDPlay.campaigns, a = C.run().arena; a.n = 25; a.wave = -1; a.doom = 100; C.arena.ready(); C.begin(); return [a.hunt, a.doom, C.scene().fb.foes.length]; }), [null, 100, 1]);
  // friends in the room see it too
  A.deepEqual(await p.evaluate(() => { const X = KSBDPlay.campaigns.arena, o = { trophies: [], friends: {}, gates: [], heroes: {} }; return [30, 0, -1].map(n => /Doom (\d+)%/.exec(X.guestReady(Object.assign({ doom: n }, o))) || []).map(m => m[1] || ''); }), ['30', '0', '']);
  // every Tier has elites to send, all of that Tier (Tier I has three, so forget who was met lately)
  const kinds = await p.evaluate(() => { const C = KSBDPlay.campaigns, a = C.run().arena, F = KSBDPlay.foes || {}, out = {}; a.n = 7; const k = C.arena.standing()[0], h = KSBDPlay.heroes[k], was = h.T; for (let T = 1; T < 6; T++) { h.T = T; out[T] = {}; for (let i = 0; i < 60; i++) { a.wave = -1; a.hunt = null; C.arena.ready(); a.used = []; a.doom = 100; C.begin(); out[T][a.hunt.key] = (F[a.hunt.key] || {}).T; } } h.T = was; return out; });
  if (process.env.V) console.log(JSON.stringify(kinds)); Object.keys(kinds).forEach(T => { const l = Object.keys(kinds[T]); A(l.length > 1 && !l.includes(''), 'Tier ' + T); Object.values(kinds[T]).forEach(t => A.equal(t, +T)); });

  // the words as a battle starts, and a phone
  const q = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }, { monk: 'me', cutter: 'ai' }, 'party'); await doom(q, 25); await q.locator('.kpar-doom').waitFor(); A.equal(await q.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false); await q.locator('.kpar-doom').scrollIntoViewIfNeeded(); await shot('doom-phone', q);
  for (const [w, d] of [[q, 9], [p, 9]]) {
    if (w === p) { await p.evaluate(() => { const C = KSBDPlay.campaigns, a = C.run().arena; a.n = 7; a.wave = -1; a.hunt = null; a.doom = 25; C.arena.ready(); }); }
    await w.evaluate(() => { KSBDPlay.ui.setup.speed = 1; }); fight(w, d).catch(() => {}); await w.locator('.kg-banner:not([hidden])', { hasText: 'joins the fight' }).waitFor(); A.match(await w.locator('.kg-banner').innerText(), /Doom 25% · the dice come up 9/i); await shot(w === p ? 'roll-computer' : 'roll-phone', w);
  }
  A.deepEqual(errs, []); console.log('all Doom checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
