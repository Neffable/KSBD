// The Shadow Arts' hidden clans, from the creator to a fight (styles.md, "Clans,
// tricks and obsession"): the sheet names one clan and its steps so far, play mode
// follows it, a trick goes stale once it's seen, and the computer can play all thirteen.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/clans.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3], TREE = 'The Shadow Arts';
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const run = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage();
    p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    const shot = n => shots ? p.screenshot({ path: path.join(shots, n + '-' + tag + '.png') }) : null;
    await p.goto(U + '/rules/creator/');
    await p.locator('#ksbd-creator [data-act=template]').first().click();
    const names = await p.evaluate(TREE => {
      const D = JSON.parse(document.getElementById('ksbd-creator-data').textContent), s = JSON.parse(localStorage['ksbd-creator-v1']);
      s.name = 'Ansa'; s.tier = 3; s.nodes = { [TREE]: ['root', 'Toad Glands', 'Coated Edge', 'Paralysing Dose', 'Scorpion Wire', "Wolf's Partner", 'Fox Whisper', 'Centipede Grip', 'Lizard Skin'] };
      s.form = TREE; s.loadout = []; s.weapon.kinds = ['Bladed']; s.tab = 'trees'; s.override = true; s.web = 1; s.clan = 'Toad';
      window.addEventListener('beforeunload', () => { localStorage['ksbd-creator-v1'] = JSON.stringify(s); }, { once: true });
      return D.trees.find(t => t.name === TREE).clans.map(c => c.name);
    }, TREE);
    A.equal(names.length, 13, 'thirteen clans in the rules');
    await p.reload(); await p.waitForTimeout(300);
    const hero = () => p.evaluate(() => Object.values(JSON.parse(localStorage['ksbd-play-roster-v1'])).find(x => x.name === 'Ansa'));
    await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Martial/ }).first().click();
    const pick = p.locator('select[data-k="clan"]');
    await pick.selectOption('Viper');
    const h = await hero(); A.equal(h.clan, 'Viper'); h.loadout = ['Paralysing Dose', 'Fox Whisper'];
    const panel = await p.locator('.kc-clan').first().innerText();
    A.match(panel, /Poisoned/); A.match(panel, /takes two actions/);
    await p.locator('.kc-clan').first().scrollIntoViewIfNeeded(); await shot('clan');
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the screen');
    await p.reload(); A.equal((await hero()).clan, 'Viper', 'the clan is kept');

    // a fight: the panel says whose tricks these are, and which are used up
    await p.goto(U + '/rules/play/');
    await p.evaluate(h => { window.K = KSBDPlay; const key = 'c:' + h.id; localStorage['ksbd-play-roster-v1'] = JSON.stringify({ [h.id]: h }); K.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); const G = K.state(); G.round = 1; window.Q = G.units.find(u => u.key === key); K._t.takeTurn(Q); }, h);
    await p.waitForTimeout(600);
    const tricks = p.locator('.kp-tricks').first(); await tricks.waitFor();
    A.match(await p.locator('.kp-clan').first().innerText(), /Viper/i);
    A.match(await tricks.innerText(), /Coated Edge ∞/); A.doesNotMatch(await tricks.innerText(), /✓/);
    A.match(await p.locator('.kp-clan').first().getAttribute('title'), /Purging your poison takes two actions/);
    await p.evaluate(async () => { const f = K.state().units.find(u => u.side === 'foe'); K._t.setCell(f, Q.pos); await (K._t.action('own:Fox Whisper') || K._t.action('Fox Whisper')).run(Q, f, {}); K._t.render(); });
    await p.waitForTimeout(300);
    A.match(await tricks.innerText(), /Fox Whisper ✓/); await tricks.scrollIntoViewIfNeeded(); await shot('tricks');

    // the computer plays every clan, at three Tiers
    if (tag === 'desktop') for (const T of [1, 3, 5]) for (const clan of names) {
      const r = await p.evaluate(async ({ h, clan, T }) => {
        localStorage['ksbd-play-roster-v1'] = JSON.stringify({ x: Object.assign({}, h, { id: 'x', name: clan, clan, tier: T }) });
        K.setup({ party: { 'c:x': 'ai', angel: 'ai' }, enc: 'bridge', ask: false, speed: 0 });
        const t0 = Date.now(); while (!K.state().over && Date.now() - t0 < 4000) await new Promise(r => setTimeout(r, 5));
        const u = K.state().units.find(x => x.key === 'c:x');
        return [!!K.state().over, u && u.clan, u && u.form];
      }, { h, clan, T });
      A.deepEqual(r, [true, clan, 'Clan Initiate'], clan + ' at Tier ' + T);
    }
    await c.close();
  };
  await run('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await run('phone', devices['iPhone 13']);
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
