// The Art step's wheel: tapping a verb and a subject, buying and giving up Words, the other views, the search,
// the keyboard, and that the page stays short and fits every screen.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/art-wheel.js /tmp/site [folder for screenshots]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], shots = process.argv[3], TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
srv.listen(0, async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1400, height: 900 } }), errs = [], url = 'http://localhost:' + srv.address().port; let n = 0, bad = 0;
  pg.on('pageerror', e => errs.push(e.message)); await pg.goto(url + '/app/creator/'); await pg.waitForFunction(() => window.KSBDCreator);
  const ok = (name, got) => { n++; if (got !== true) { bad++; console.log('FAIL ' + name + ': ' + JSON.stringify(got)); } };
  const make = (o, view) => pg.evaluate(([o, view]) => { const K = KSBDCreator, B = K.blank(); Object.assign(B, { name: 'Vey', tier: 2, xpEarned: 25, origin: 'Human', path: 'Art', discipline: 'Word-Smith', words: ['Flesh', 'Mind'] }, o); K.use(B); K.normalize(); K.S.tab = 'art'; K.artView(view || 'wheel', 'Flesh'); K.render(); }, [o || {}, view]);
  const tap = w => pg.click('.kc-wheel [data-v="' + w + '"]'), text = s => pg.textContent(s), words = () => pg.evaluate(() => KSBDCreator.S.words.join()), xp = () => pg.evaluate(() => KSBDCreator.xpLeft());
  const card = () => text('.kc-artside .kc-artd'), says = w => pg.evaluate(w => document.querySelector('.kc-wheel [data-v="' + w + '"]').parentNode.querySelector('.s').textContent, w);

  await make(); await tap('Turn'); ok('the pair shows its spell in the middle and on the card', /Turn \+ Flesh/.test(await text('.kc-wheel .mid')) && /Iron\s*Skin/.test(await text('.kc-wheel .mid')) && /Iron Skin/.test(await card()) || await card());
  ok('the Word-Smith still has a free verb at Tier II, and the page says so', await says('Turn') === 'free pick' && /free verb to pick/.test(await text('.kc-panel')) || await says('Turn'));
  let a = await xp(); await pg.click('[data-act=learnspell]'); ok('Learn on the spell buys the missing Word, free here', /Turn/.test(await words()) && await xp() === a && await says('Shape') === '3 XP' && !/free verb to pick/.test(await text('.kc-panel')) || [await words(), a, await xp(), await says('Shape')]);
  await tap('Mind'); ok('a second tap changes one half of the pair', /Mirror Image/.test(await card()) || await card());
  await pg.click('.kc-wordc [data-act=word][data-v=Mind]'); ok('Forget gives a subject up', !/Mind/.test(await words()) || await words());
  await make(); await tap('Cut'); ok('a verb that came free has nothing to forget', await pg.$$eval('[data-act=word][data-v=Cut]', l => l.length) === 0);
  await make({ tier: 4, xpEarned: 60 }); await tap('Cut'); await pg.click('[data-act=deep][data-v=Cut]'); ok('a verb can be deepened', await says('Cut') === '✓ deepened' || await says('Cut'));
  await make(); await tap('Stone'); await pg.click('.kc-wordc [data-act=word][data-v=Stone]').catch(() => 0);
  ok('a second colour needs to come from somewhere first', await says('Stone') === '2nd colour' && !/Stone/.test(await words()) || await words());
  await pg.click('[data-act=artroad][data-v="Red|Sign a contract"]'); await tap('Cut'); await pg.click('[data-act=learnspell]'); ok('and then it can be learned', /Stone/.test(await words()) || await words());
  await make(); await pg.fill('[data-spellq]', 'mirror'); ok('typing finds spells in place of the wheel', await pg.evaluate(() => !document.querySelector('.kc-wheel').getClientRects().length && [...document.querySelectorAll('.kc-sfind-row')].filter(r => !r.hidden).length > 0 && document.activeElement.type === 'search'));
  await pg.click('.kc-sfind-row:not([hidden]) [data-act=spellgo][data-v="Turn|Mind"]'); ok('a found spell opens on the wheel', /Mirror Image/.test(await card()) && await pg.isVisible('.kc-wheel'));
  await pg.focus('.kc-wheel [data-v="Bind"]'); await pg.keyboard.press('Enter'); ok('the wheel works from the keyboard and keeps its place', /Lull/.test(await card()) && await pg.evaluate(() => document.activeElement.getAttribute('data-v') === 'Bind') || await card());
  await pg.click('[data-act=artview][data-v=deep] >> nth=0'); await pg.click('.kc-art.wide [data-v="Phantasm"]'); await pg.click('.kc-artside [data-act=learnspell]'); ok('a subject\'s art can teach its spells too', /Shape/.test(await words()) || await words());
  await pg.click('[data-act=artview][data-v=workings]'); await pg.click('[data-act=worksel][data-v="Glamour"]'); await pg.click('[data-act=working][data-v="Glamour"]'); ok('workings are learned on their card', await pg.evaluate(() => KSBDCreator.S.workings.join()) === 'Glamour');
  await make({ path: 'Edge', discipline: 'Duellist', words: [] }); ok('anyone else opens the Art first', await pg.$('.kc-wheel') === null && !!(await pg.$('[data-act=artopen]'))); await pg.click('[data-act=artopen]'); ok('and then gets the wheel', !!(await pg.$('.kc-wheel')));
  await make(); await pg.click('[data-act=advstart]'); await tap('Mind'); ok('levelling up, what they had is locked', await pg.getAttribute('[data-act=word][data-v=Mind]', 'aria-disabled') === 'true');

  // every pair: the spell's name stays inside the middle; every screen: short, and nothing sideways
  for (const w of [1400, 390]) { await pg.setViewportSize({ width: w, height: 900 }); await make({ tier: 5, xpEarned: 200 });
    ok('all 72 names fit the middle at ' + w, await pg.evaluate(() => { const out = []; KSBDCreator.D.art.verbs.forEach(v => KSBDCreator.D.art.subjects.forEach(s => { [v, s].forEach(x => document.querySelector('.kc-wheel [data-v="' + x.name + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); const h = document.querySelector('.kc-wheel .hub').getBoundingClientRect(), r = h.width / 2, cx = h.x + r, cy = h.y + r; [...document.querySelectorAll('.kc-wheel .mid text')].forEach(t => { const q = t.getBoundingClientRect(); if ([[q.left, q.top], [q.right, q.top], [q.left, q.bottom], [q.right, q.bottom]].some(p => Math.hypot(p[0] - cx, p[1] - cy) > r + 3)) out.push(v.name + ' ' + s.name + ': ' + t.textContent); }); })); return !out.length || out; })); }
  for (const [u, w, h, most] of [['/app/creator/', 2560, 1300, 2300], ['/app/creator/', 1366, 768, 2000], ['/app/creator/', 820, 1100, 2700], ['/app/creator/', 390, 844, 2900], ['/rules/creator/', 1440, 900, 2900], ['/rules/creator/', 390, 844, 4200]]) {
    await pg.setViewportSize({ width: w, height: h }); await pg.goto(url + u); await pg.waitForFunction(() => window.KSBDCreator);
    for (const v of ['wheel', 'deep', 'workings']) { await make({}, v); await pg.waitForTimeout(150); const r = await pg.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth - innerWidth]); ok(u + ' ' + v + ' at ' + w, r[0] <= most && r[1] <= 0 || r); if (shots) await pg.screenshot({ path: shots + '/art-' + (u[1] === 'a' ? 'app' : 'rules') + '-' + v + '-' + w + '.png' }); } }
  ok('no errors', !errs.length || errs); console.log((n - bad) + ' of ' + n + ' checks passed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
});
