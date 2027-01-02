// The lesson on the Art (ART_STEPS in assets/creator-tutorial.js): opened from Tutorial and from the Art step,
// done by hand and with Pick for me, and the character already in the builder is left alone.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/art-lesson.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  await Promise.all([['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['desktop', { viewport: { width: 1440, height: 900 } }]].map(async ([tag, opts]) => {
    const c = await b.newContext(opts), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    let n = 0;
    const shot = async k => { if (shots) await p.screenshot({ path: path.join(shots, tag + '-' + String(++n).padStart(2, '0') + '-' + k + '.png') }); };
    const text = () => p.locator('.kc-coach p').innerText(), name = async () => (await p.locator('.kc-coach > small').innerText()).split(',')[0] || 'Welcome', coach = a => p.locator('.kc-coach [data-coach="' + a + '"]');
    const saved = () => p.evaluate(() => (localStorage.getItem('ksbd-creator-v1') + '|' + localStorage.getItem('ksbd-play-roster-v1')).replace(/"saved":\d+/g, ''));
    const ready = async () => !(await coach('next').getAttribute('aria-disabled'));
    const fits = async () => A.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + ': wider than the screen at ' + await name());
    const tap = w => p.click('.kc-wheel [data-v="' + w + '"]');
    // the step asks for something, and goes on once it's done
    const step = async (want, act) => { A.equal(await name(), want); await fits(); await shot(want); if (act) { A.ok(!await ready(), want + ' waits'); await act(); await shot(want + '-after'); } A.ok(await ready(), want + ' is done'); await coach('next').click(); };

    // somebody is in the builder, on the Art step: the link there opens the lesson
    await p.goto(U + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    await p.evaluate(() => { const K = KSBDCreator; Object.assign(K.S, { name: 'Old Friend', path: 'Art', discipline: 'Red Hand', words: ['Stone'], tab: 'art' }); K.render(); });
    const before = await saved(); await p.click('a[href="#tutorial-art"]'); await p.waitForSelector('.kc-coach'); await p.waitForFunction(() => KSBDCreator.S.name === 'Vey');
    await step('Welcome');
    await step('Two rings', async () => { await tap('Bind'); A.match(await text(), /Knot of Distance/); });
    await step('Subjects', async () => { await tap('Self'); A.match(await text(), /Shared Stillness/); });
    await step('First Word', async () => { await tap('Self'); await p.click('.kc-wordc [data-act=word][data-v=Self]'); A.match(await text(), /Vey knows Self/); await p.evaluate(() => { const e = document.querySelector('.kc-wordc'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 20); }); A.ok(await p.evaluate(() => { const r = document.querySelector('[data-coach=next]').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('.kc-coach'); }), 'the cards pass under the coach'); A.equal(await p.evaluate(() => KSBDCreator.xpLeft()), 24); });
    // a reload comes back to the same place
    const t = await text(); await p.reload(); await p.waitForSelector('.kc-coach'); A.equal(await text(), t); A.equal(await p.evaluate(() => KSBDCreator.S.words.join()), 'Self');
    await step('First spell', async () => { await p.click('[data-act=learnspell]'); A.match(await text(), /can cast Blade of the Self/); });
    await step('Multiply', async () => { A.match(await text(), /one more verb and one more White subject/); await tap('Bind'); A.match(await p.textContent('[data-act=learnspell]'), /Opens 1 spell$/); await p.click('[data-act=learnspell]'); await tap('Space'); A.match(await p.textContent('[data-act=learnspell]'), /Learn Space \(3 XP\)Opens 2 spells/); await p.click('[data-act=learnspell]'); A.match(await text(), /2 verbs × 2 subjects = 4 spells/); });
    await step('Colours', async () => { await tap('Stone'); A.match(await text(), /vatra/); });
    await step('Going deeper', async () => { await p.evaluate(() => [...document.querySelectorAll('.kc-an')].find(e => e.getClientRects().length && e.dataset.v === 'The One Who Stayed').click()); });
    // going back doesn't ask for a tap twice
    await coach('back').click(); await coach('back').click(); A.equal(await name(), 'Colours'); A.ok(await ready()); await coach('next').click(); A.ok(await ready()); await coach('next').click();
    await step('Workings');
    await step('Prepare', async () => { await p.locator('.kc-chips [data-act=slot]').first().click(); });
    await step('In a fight');
    await fits(); await shot('Done'); A.match(await text(), /4 Words and can cast 4 spells/); A.equal(await p.evaluate(() => localStorage.getItem('ksbd-art-tutorial-v1')), '1'); A.equal(await p.evaluate(() => sessionStorage.length), 0);
    A.equal(await saved(), before, 'their own character is untouched');
    await coach('mine').click(); await p.waitForFunction(() => window.KSBDCreator && KSBDCreator.S.name === 'Old Friend'); A.equal(await p.locator('.kc-coach').count(), 0); A.ok(await p.isVisible('.kc-wheel')); A.equal(await saved(), before);

    // from the title screen, with Pick for me where there is one; Back leaves the lesson
    await p.goto(U + '/app/'); await p.click('[data-game=learn]'); await p.locator('.ki-card .kg-item', { hasText: 'Learn the Art' }).click(); await p.waitForSelector('.kc-coach');
    await p.evaluate(() => { const q = s => document.querySelector(s); q('[data-coach=next]').click(); q('.kc-wheel [data-v=Bind]').dispatchEvent(new MouseEvent('click', { bubbles: true })); q('[data-coach=next]').click(); q('.kc-wheel [data-v=Self]').dispatchEvent(new MouseEvent('click', { bubbles: true })); q('[data-coach=next]').click();
      for (let i = 0; i < 3; i++) { for (let k = 0; k < 3; k++) q('[data-coach=pick]').click(); q('[data-coach=next]').click(); } });
    A.equal(await name(), 'Colours'); A.deepEqual(await p.evaluate(() => KSBDCreator.S.words), ['Space', 'Cut', 'Bind', 'Self']);
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.goto('about:blank'); await p.goto(U + '/app/creator/#tutorial-art'); await p.waitForSelector('.kc-coach');
    await p.evaluate(() => { const q = s => document.querySelector(s); for (let i = 0; i < 40 && !q('[data-coach=hero]'); i++) { ['.kc-wheel [data-v=Bind]', '.kc-wheel [data-v=Self]', '.kc-wheel [data-v=Stone]', '.kc-an[data-v="Blade of the Self"], .kc-an[data-v="Distance Cut"]'].forEach(s => { if (q('[data-coach=next][aria-disabled]') && !q('[data-coach=pick]') && q(s)) q(s).dispatchEvent(new MouseEvent('click', { bubbles: true })); }); if (q('[data-coach=pick]')) q('[data-coach=pick]').click(); q('[data-coach=next]').click(); } });
    await coach('hero').click(); await p.waitForFunction(() => document.querySelector('.ka-top h1').textContent === 'Make a character'); A.match(await text(), /make a character/i);
    await c.close(); console.log(tag + ' done');
  }));
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('ok: the lesson on the Art');
})().catch(e => { console.error(e); process.exit(1); });
