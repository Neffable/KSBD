// What the Twenty Five Purities cost, from the creator to a fight (styles.md,
// "What it costs"): a master chooses what each keystone took, the sheet and play
// mode follow it, and play mode asks how clearly they look at the start of a turn.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/purities.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3], TREE = 'Twenty Five Purities Path';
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
    // a master of the path, saved before two old nodes became one
    await p.evaluate(TREE => {
      const D = JSON.parse(document.getElementById('ksbd-creator-data').textContent), s = JSON.parse(localStorage['ksbd-creator-v1']);
      s.name = 'Ama Vantablack'; s.tier = 5; s.nodes = { [TREE]: ['root'].concat(D.trees.find(t => t.name === TREE).nodes.map(n => n.name), 'Bare Feet on Stone', 'Cold Breath', 'Unbent', 'No Illusion', 'Perfect Will', 'Guardian of the Font', 'Water Finds the Flaw') };
      s.form = TREE; s.loadout = []; s.weapon.kinds = ['Unarmed']; s.weapon.name = 'Bare hands'; s.tab = 'trees'; s.override = true; delete s.gave;
      window.addEventListener('beforeunload', () => { localStorage['ksbd-creator-v1'] = JSON.stringify(s); }, { once: true });
    }, TREE);
    await p.reload(); await p.waitForTimeout(300);
    const saved = () => p.evaluate(() => JSON.parse(localStorage['ksbd-creator-v1']));
    const hero = () => p.evaluate(() => Object.values(JSON.parse(localStorage['ksbd-play-roster-v1'])).find(x => x.name === 'Ama Vantablack'));
    await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Trees/ }).first().click();
    const own = (await saved()).nodes[TREE]; A.equal(new Set(own).size, own.length, 'nobody owns a node twice');
    A(!own.some(n => /^(Unbent|No Illusion|Perfect Will|Guardian of the Font|Water Finds the Flaw)$/.test(n)), 'nodes that are gone became others');
    A.equal((await hero()).vesselArmor, 1); A.equal((await hero()).armor, 1, 'the Form gives 1 Armor, and Pure Vessel\'s comes in the fight');
    const pick = id => p.locator('.kc-gave select[data-i="' + id + '"]');
    A.equal(await p.locator('.kc-gave select').count(), 4, 'one choice for each keystone');
    A.deepEqual((await hero()).gave, []);
    const hp = (await hero()).HP;
    await pick('Pure Vessel').selectOption('Sleep');
    A.deepEqual(await pick('Refuse').locator('option').allInnerTexts(), ['Choose…', 'Food', 'Comfort', 'Fear', 'Joy', 'Something else'], 'nothing can be given up twice');
    await pick('Refuse').selectOption('Fear');
    await pick('Twenty Five Cuts').selectOption('Something else');
    await p.locator('.kc-gave input[data-i="Twenty Five Cuts"]').fill('Music');
    // the capstone takes a piece of the body
    if (await p.locator('.kc-mnode.cap').count()) await p.locator('.kc-mnode.cap').click();
    await p.locator('[data-act=node][data-v=cap]:visible').first().click();
    A.deepEqual(await pick('cap').locator('option').allInnerTexts(), ['Choose…', 'An eye', 'A hand', 'A foot', 'Your voice']);
    await pick('cap').selectOption('A hand');
    const h = await hero();
    A.deepEqual(h.gave.slice().sort(), ['A hand', 'Fear', 'Sleep', 'Something else']); A.equal(h.HP, hp - 5, 'the capstone takes Tier from maximum HP');
    await p.locator('.kc-gave').scrollIntoViewIfNeeded(); await shot('gave');
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the screen');
    A.match(await p.evaluate(() => { document.querySelectorAll('#ksbd-creator [data-act=tab]').forEach(t => { if (/Sheet/.test(t.textContent)) t.click(); }); return document.querySelector('#ksbd-creator').textContent; }), /Twenty Five Purities has cost you/, 'one keystone is still to choose');
    await p.reload(); A.equal((await saved()).gaveNote['Twenty Five Cuts'], 'Music', 'the choices are kept');

    // a fight: how clearly do they look?
    await p.goto(U + '/rules/play/');
    await p.evaluate(id => { window.K = KSBDPlay; const key = 'c:' + id; K.setup({ party: { [key]: 'me' }, enc: 'bridge', ask: true, speed: 0, wounds: { [key]: 2 }, tier: 0 }); const G = K.state(); G.round = 1; window.Q = G.units.find(u => u.key === key); K._t.takeTurn(Q); }, h.id);
    const box = p.locator('.kp-modal'); await box.waitFor();
    A.match(await box.innerText(), /how clearly/i); A.match(await box.innerText(), /Clarity 3[\s\S]*\+6 damage[\s\S]*17\+[\s\S]*3 HP[\s\S]*Clarity 1/); A.doesNotMatch(await box.innerText(), /Clarity 0/, "no keystone lowers the eye any further"); await shot('eye');
    await box.locator('button', { hasText: 'Clarity 2' }).click();
    A.equal(await p.evaluate(() => K._t.clarityOf(Q)), 2);
    A.match(await p.locator('.kp-stance').first().innerText(), /First Purity: Clarity 2[\s\S]*\+4 damage/); await shot('turn');
    // a night without sleep heals no Wound; downtime does
    A.deepEqual(await p.evaluate(() => { const s = () => Object.values(K._t.wounds()).join(); const a = []; K._t.restUp(false); a.push(s()); K._t.restUp(true); a.push(s()); return a; }), ['2', '']);
    await c.close();
  };
  await run('desktop', { viewport: { width: 1440, height: 900 } });
  await run('phone', devices['iPhone 13']);
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
