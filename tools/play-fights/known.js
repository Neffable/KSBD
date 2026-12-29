// What the players learn about a foe whose stats are hidden: Defense narrowed by attack
// rolls, Armor by a Strike that lands, damage bonus, bonus to hit and reach by what it does.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/known.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); ctx.setDefaultTimeout(6000);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await ctx.addInitScript(() => { window.KSBD_RELAY = ''; });
  const p = await ctx.newPage(), shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'known-' + n + '.png') }); } };
  const waits = () => p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && !g.busy; });
  const setup = o => p.evaluate(o => { KSBDPlay.setup(Object.assign({ party: { cutter: 'me', monk: 'me' }, enc: 'fb', fb: { foes: [['rog', 2], ['thugs', 1]], map: 'alley', lvl: 'standard' }, ask: false, speed: 0 }, o)); }, o || {}).then(waits);
  // the acting hero attacks, with the d20 set so that the total lands `by` over (or under) its Defense
  const attack = (by, o) => p.evaluate(async ([by, o]) => {
    const t = KSBDPlay._t, g = KSBDPlay.state(), a = g.units.find(u => u.tpl === 'monk'), f = g.units.filter(u => u.key === 'rog')[(o && o.n) || 0];
    a.pos = f.pos; a.F = 9; f.HP = f.maxHP = 200; f.F = 0; Object.assign(f.st, (o && o.st) || {});
    const def = t.defense(f, a), nat = def + by - a.hit, at = g.log.length; if (nat < 1 || nat > 20) throw Error('no such roll: ' + nat);
    await t.strike(a, f, 3, { nat, noReact: true }); f.st = {}; t.render();
    return { def, base: f.Def, armor: f.armor, total: def + by, log: document.querySelector('#ksbd-play').innerHTML && g.log.slice(at).map(l => l.html).join('\n') };
  }, [by, o]);
  const card = async (key = 'rog', n = 0) => { const id = await p.evaluate(([k, n]) => { const u = KSBDPlay.state().units.filter(u => u.key === k)[n]; KSBDPlay.ui.card = { type: 'unit', id: u.id }; KSBDPlay._t.render(); return u.id; }, [key, n]); const t = await p.locator('.kp-pop').innerText().then(x => x.replace(/\s+/g, ' ')), c = {}; for (const n of ['Defense', 'Armor', 'Damage', 'Reach', 'To hit']) c[n] = '?'; for (const d of await p.locator('.kp-pop .kp-fbig > div, .kp-pop .kp-fst > div').all()) c[(await d.locator('small').textContent())] = (await d.locator('b').textContent()).replace('🛡', '') + (await d.locator('i').count() ? ' | ' + await d.locator('i').textContent() : ''); return { c, t, id }; };
  const shut = () => p.evaluate(() => { KSBDPlay.ui.card = null; KSBDPlay._t.render(); });

  await p.goto(U + '/app/'); await setup();
  A.equal(await p.evaluate(() => KSBDPlay.state().hide), true, 'hidden unless unticked');
  let k = await card(); A.deepEqual([k.c.Defense, k.c.Armor, k.c.Damage, k.c.Reach, k.c['To hit']], ['?', '?', '?', '?', '?']); A.match(k.c.Guard, /^\d/); await shot('unknown'); await shut();

  // Guard is the one number always there: on the map at every size, stats hidden or not
  const guards = () => p.evaluate(() => { const g = KSBDPlay.state(); return g.units.filter(u => u.side === 'foe').map(u => { const e = document.querySelector('.kp-board .kp-tok[data-unit="' + u.id + '"] .kp-gd'); return !!e && e.offsetWidth > 0 && e.textContent === String(KSBDPlay._t.guardOf(u)); }); });
  A.deepEqual(await guards(), [true, true, true]);

  // its HP is a bar that shrinks and changes colour, and never the number
  const seen = [];
  for (const hp of [200, 199, 101, 100, 51, 50, 26, 25, 1]) seen.push(await p.evaluate(hp => {
    const u = KSBDPlay.state().units.find(u => u.key === 'rog'), was = [u.HP, u.maxHP]; u.HP = hp; u.maxHP = 200; KSBDPlay._t.render();
    const e = document.querySelector('.kp-board .kp-tok[data-unit="' + u.id + '"]'), out = [e.querySelector('.kp-av').style.background.match(/rgb\([^)]*\)/)[0], /200/.test(e.outerHTML), e.querySelector('.kp-av').style.background.includes(Math.round(hp / 200 * 360) + 'deg')];
    [u.HP, u.maxHP] = was; return out;
  }, hp));
  A.deepEqual(seen.map(x => seen.findIndex(y => y[0] === x[0])), [0, 1, 1, 3, 3, 5, 5, 7, 7], 'full, over half, half, a quarter, an eighth');
  A.ok(seen.every(x => !x[1] && x[2]), 'the bar follows its HP, without the number: ' + JSON.stringify(seen));
  k = await card(); A.equal(k.c.HP, undefined); await shut();

  // a mob's bodies always show, as they fall: on the map, its card and the log. Its threshold doesn't, nor the maths that names it
  const mob = await p.evaluate(() => {
    const t = KSBDPlay._t, g = KSBDPlay.state(), m = g.units.find(u => u.key === 'thugs'), at = g.log.length; t.damage(m, 1, g.units.find(u => u.tpl === 'monk'), { math: ['Damage bonus'] }); t.render();
    const e = document.querySelector('.kp-board .kp-tok[data-unit="' + m.id + '"]'), l = g.log[at];
    return { n: m.bodies, of: m.startBodies, disc: e.querySelector('.kg-n').textContent, said: e.getAttribute('aria-label'), log: l.html, maths: /threshold/.test(String(l.m)) };
  });
  A.equal(mob.n, mob.of - 1); A.equal(mob.disc, String(mob.n)); A.ok(mob.said.includes(mob.n + ' bodies'), mob.said); A.match(mob.log, new RegExp('\\(' + mob.n + ' left\\)')); A.ok(mob.maths && /kp-hd/.test(mob.log), 'the maths stays veiled');
  // the total is always there, for one foe or a mob; how it becomes bodies only once its numbers aren't hidden
  const sums = await p.evaluate(() => {
    const t = KSBDPlay._t, g = KSBDPlay.state(), m = g.units.find(u => u.key === 'thugs'), was = [m.bodies, m.startBodies, m.thr], a = g.units.find(u => u.tpl === 'monk');
    const hit = (n, o, hide = true) => { m.bodies = m.startBodies = 20; m.thr = 3; g.hide = hide; const at = g.log.length; t.damage(m, n, a, o); g.hide = true; return g.log[at].html; };
    const seen = h => h.replace(/<span class="kp-hd">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '').replace(m.name + ' ', ''), out = [hit(6), hit(7, { area: true }), hit(1, { oneBody: true }), hit(6, {}, false), hit(2, {}, false)].map(seen);
    [m.bodies, m.startBodies, m.thr] = was; t.render(); return out;
  });
  A.deepEqual(sums, ['takes 6 damage and loses 2 bodies (18 left).', 'takes 7 damage and loses 3 bodies (17 left). An area takes one more.', 'loses 1 body (19 left).', 'takes 6 damage and loses 2 bodies (18 left). One for every 3 damage.', 'takes 2 damage and loses 1 body (19 left). Short of its threshold of 3, but a hit always takes one.']);
  k = await card('thugs'); A.ok(k.c.Bodies === mob.n + '/' + mob.of, k.t); A.doesNotMatch(k.t, /threshold/i); await shot('mob'); await shut();

  // a hit gives the top, a miss the bottom, the same for the other rogue
  let r = await attack(5); const D = r.base; A.equal(r.def, D, 'nothing changes its Defense here');
  k = await card(); A.equal(k.c.Defense, '<' + (D + 5)); A.equal(k.c.Armor, String(r.armor)); A.match(k.t, /damage taken/); A.match(r.log, new RegExp('data-k="&lt;' + (D + 5) + '"')); await shot('hit');
  A.equal((await card('rog', 1)).c.Defense, '<' + (D + 5)); A.equal((await card('thugs')).c.Defense, '?');
  await attack(-3); k = await card(); A.equal(k.c.Defense, (D - 2) + '–' + (D + 4)); await shot('range');
  await attack(7); await attack(-3); A.equal((await card()).c.Defense, (D - 2) + '–' + (D + 4), 'a worse roll teaches nothing');
  // Overextended (Rush, −2): the same bounds, seen from its base
  await attack(3, { st: { Overextended: { left: 1 } } }); A.equal((await card()).c.Defense, (D - 2) + '–' + (D + 2)); // total D+1 against D−2: its base is under D+3
  await p.evaluate(() => { KSBDPlay.state().units.find(u => u.key === 'rog').st.Overextended = { left: 1 }; }); A.equal((await card()).c.Defense, (D - 4) + '–' + D + ' | base ' + (D - 2) + '–' + (D + 2)); await p.evaluate(() => { KSBDPlay.state().units.find(u => u.key === 'rog').st = {}; });
  // the log shows what was known, not the number
  await shut(); const logs = await p.evaluate(() => { const d = document.createElement('div'); KSBDPlay.ui.sheet = 'log'; KSBDPlay._t.render(); return document.querySelector('#ksbd-play').innerText; });
  A.match(logs, new RegExp('vs Defense <' + (D + 5))); A.doesNotMatch(logs, new RegExp('vs Defense ' + D + '\\b(?!–)')); await shot('log'); await p.evaluate(() => { KSBDPlay.ui.sheet = null; });
  // an exact match shows the number, and then the chance to hit is plain
  r = await attack(0); k = await card(); A.equal(k.c.Defense, String(D)); A.match(r.log, new RegExp('vs Defense ' + D + '<')); await shot('exact');

  // the same for what it does
  await shut(); await p.evaluate(async () => { const t = KSBDPlay._t, g = KSBDPlay.state(), f = g.units.find(u => u.key === 'rog'), a = g.units.find(u => u.tpl === 'monk'); a.HP = a.maxHP = 200; a.gints = []; f.F = 5; await t.strike(f, a, 1, { nat: 20, noReact: true }); t.render(); });
  k = await card(); const f = await p.evaluate(() => { const u = KSBDPlay.state().units.find(u => u.key === 'rog'); return { e: u.edge, h: u.hit }; }); A.equal(k.c.Damage, '+' + f.e); A.equal(k.c['To hit'], '+' + f.h); A.match(k.c.Reach, /\+$/); A.match(k.t, /Attacks/); await shut();
  // nothing slips out of the foe's own number while it's hidden
  const kept = await p.evaluate(() => JSON.stringify(KSBDPlay.state().known)); await p.evaluate(() => { const s = KSBDPlay.state(); s.waiting.kind; window.dispatchEvent(new Event('pagehide')); });
  const saved = await p.evaluate(() => { const d = JSON.parse(localStorage['ksbd-play-fight-v3'] || 'null'); return d && typeof d.known; }); A.equal(saved, 'object');
  A.ok(kept.length > 10);

  // a clash's wagers say what the counter-Strike would deal, without giving its Armor away
  const clash = (known, armor = 2) => p.evaluate(async ([known, armor]) => {
    const t = KSBDPlay._t, g = KSBDPlay.state(), f = g.units.find(u => u.key === 'rog'), a = g.units.find(u => u.tpl === 'monk'), was = KSBDPlay.ui.setup.ask, arm = f.armor;
    KSBDPlay.ui.setup.ask = true; g.known = { rog: known }; f.armor = armor; f.F = 3; f.st = {}; f.pos = a.pos; a.F = 9; a.HP = a.maxHP = 200; a.st = {}; a.intReady = true; a.unstill = 1; g.clashRound = '';
    const until = async re => { for (let i = 0; i < 200; i++) { const m = KSBDPlay.ui.modal; if (m && re.test(m.title)) return m; await new Promise(r => setTimeout(r, 20)); } throw Error('no card like ' + re + ', but ' + (KSBDPlay.ui.modal || {}).title + ' / ' + g.log.slice(-4).map(l => l.html.replace(/<[^>]*>/g, '')).join(' / ')); };
    const pick = re => { const e = [...document.querySelectorAll('.kp-mopt')].find(e => re.test(e.textContent)); if (!e) throw Error('no choice like ' + re); e.click(); };
    const s = t.strike(f, a, 3, { nat: 20 });
    await until(/Reaction/); pick(/^Clash of wills/); await until(/^Clash of wills/);
    const body = document.querySelector('.kp-modal').textContent, rows = [...document.querySelectorAll('.kp-mopt')].map(e => e.textContent), hp = f.HP = f.maxHP = 200, top = { margin: 9 + a.T - 3 - f.T, edge: a.edge };
    window._clash = async () => { pick(/^Wager 9/); await s; const lost = hp - f.HP; KSBDPlay.ui.setup.ask = was; f.armor = arm; t.render(); return lost; };
    const m = top.margin, k = Math.floor(m / 3); // the margin is rolled: 1d6 for every 3 (never under 3: Heavy Hands), 1 for each left over
    return { body, rows, lo: 3 * k + m % 3 + top.edge, hi: 6 * k + m % 3 + top.edge };
  }, [known, armor]);
  const land = () => p.evaluate(() => window._clash());
  let q = await clash({}); A.match(q.rows.join('|'), new RegExp('Wager 9: you win and counter for ' + q.lo + '–' + q.hi + ' minus Armor')); A.match(q.body, /Armor \(not known yet\)/); await shot('clash'); let got = await land(); A.ok(got >= q.lo - 2 && got <= q.hi - 2, 'countered for ' + got);
  q = await clash({ al: 0, ah: 3 }); A.match(q.rows.join('|'), new RegExp('Wager 9: you win and counter for ' + (q.lo - 3) + '–' + q.hi + '(?!\\d| minus)')); await land();
  q = await clash({ al: 2, ah: 2 }); A.match(q.rows.join('|'), new RegExp('Wager 9: you win and counter for ' + (q.lo - 2) + '–' + (q.hi - 2) + '(?!\\d| minus)')); got = await land(); A.ok(got >= q.lo - 2 && got <= q.hi - 2, 'countered for ' + got);
  // Armor too thick for the counter doesn't show before it's known
  q = await clash({}, 50); A.match(q.rows[0], /counter for \d+–\d+ minus Armor/); await land();

  // the option turns it all off, and stays off
  await setup({ hideFoes: false }); k = await card(); A.match(k.c.Defense, /^\d+/); A.match(k.c.HP, /^\d+\/\d+/);
  await shut(); A.deepEqual(await guards(), [true, true, true]);
  A.deepEqual(errs, []); console.log('known: all good'); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
