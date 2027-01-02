// The guided character lesson (assets/creator-tutorial.js): opened from Tutorial on
// the app's title screen, it makes a finished character for every Discipline, keeps
// or drops them, and leaves the character already in the builder alone until then.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/creator-tutorial.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    p.on('response', r => { if (r.url().startsWith(U) && r.status() >= 400) errs.push(tag + ': ' + r.status() + ' ' + r.url()); });
    return p;
  };
  const coach = (p, a) => p.locator('.kc-coach [data-coach="' + a + '"]');
  // opening the builder stamps the time again, and drops a tree with nothing in it
  const saved = p => p.evaluate(() => (localStorage.getItem('ksbd-creator-v1') + '|' + localStorage.getItem('ksbd-play-roster-v1')).replace(/"saved":\d+/g, '').replace(/,"Where Styles Meet":\[\]/g, ''));

  // ---------------------------------------------- from the title screen, by hand, on three screens
  const run = async (tag, opts) => {
    const p = await open(tag, opts), names = [];
    let n = 0; const shot = async k => { if (shots) await p.screenshot({ path: path.join(shots, tag + '-' + String(++n).padStart(2, '0') + '-' + k + '.png') }); };
    // someone is in the builder already
    await p.goto(U + '/app/creator/'); await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.locator('#ksbd-creator [data-k=name]').fill('Old Friend');
    const before = await saved(p); A.match(before, /Old Friend/);

    await p.goto(U + '/app/'); await p.waitForTimeout(500);
    await p.locator('.kg-item', { hasText: 'Tutorial' }).click();
    await p.locator('[data-intro=skip]').click(); // past the introduction, to the list of lessons
    A.deepEqual(await p.locator('.ki-card .kg-item b').allInnerTexts(), ['Introduction', 'Learn to fight', 'Fight smarter', 'What you hold', 'Make a character', 'Learn the Art']); await shot('choice');
    await p.locator('.ki-card [data-game=learn]').click(); A(await p.locator('.kg-item', { hasText: 'Arena' }).count(), 'Main menu goes back');
    await p.locator('.kg-item', { hasText: 'Tutorial' }).click();
    await p.locator('.kg-item', { hasText: 'Make a character' }).click(); await p.waitForURL(/creator\/#tutorial/);

    for (let i = 0; i < 40; i++) {
      const name = await coach(p, 'keep').count() ? 'Done' : (await p.locator('.kc-coach > small').textContent()).split(',')[0];
      const secs = await p.evaluate(() => [...document.querySelectorAll('.kc-panel > .kc-sec')].filter(x => x.offsetParent).map(x => x.querySelector('h3').textContent));
      A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wider than the screen at ' + name);
      if (n < 3 || name === 'Done') A.equal(await p.evaluate(() => scrollY), 0);
      if (await coach(p, 'keep').count()) break;
      if (i === 0) { A.deepEqual(secs, []); await shot('welcome'); await coach(p, 'next').click(); continue; }
      A(secs.length || await p.locator('.kc-trees').isVisible(), 'something to choose at step ' + i);
      // Next waits for what the step needs
      if (await coach(p, 'next').getAttribute('aria-disabled')) {
        const was = await p.locator('.kc-coach p').innerText(); await coach(p, 'next').click({ force: true }); A.equal(await p.locator('.kc-coach p').innerText(), was);
      }
      await shot('before');
      const t = await p.locator('.kc-coach p').innerText();
      if (/one big belief/.test(t)) { await p.locator('[data-k=conv]').first().fill('Never kneel'); await coach(p, 'pick').click(); A.equal(await p.locator('[data-k=conv]').first().inputValue(), 'Never kneel'); }
      else if (/Give them a name/.test(t)) { await p.locator('[data-k=name]').fill('Ama Vantablack'); A(!await coach(p, 'next').getAttribute('aria-disabled'), 'typing a name is enough'); }
      else if (/friends, money/.test(t)) for (const d of [1, 2]) await p.locator('[aria-label="Artifact ' + d + '"]').click();
      else if (/Path|How do they fight/.test(t)) await p.locator('.kc-card', { hasText: 'Edge' }).first().click();
      else await coach(p, 'pick').click();
      names.push((await p.locator('.kc-coach > small').innerText()));
      if (/^(Style|Spend)/.test(names[names.length - 1])) { // room to read the tree between the coach and the card about the node
        await p.locator('.kc-map').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollTo(0, document.querySelector('.kc-map').getBoundingClientRect().top + scrollY - 110));
        A(await p.evaluate(() => { const c = document.querySelector('.kc-coach').getBoundingClientRect(), n = document.querySelector('[data-coach=next]').getBoundingClientRect(); return n.top >= 40 && (innerWidth > 1000 || c.bottom < 120); }), 'Next is in reach and the tree is not covered');
        await shot('tree');
      }
      await shot('after');
      if (i === 6) { // a reload, or a look at the title screen, comes back to the same place
        await p.goto(U + '/app/'); await p.goto(U + '/app/creator/#tutorial'); A.equal(await p.locator('.kc-coach p').innerText(), t); A.equal(await coach(p, 'restart').count(), 1);
      }
      A(await p.evaluate(() => new Set([...document.querySelectorAll('.kc-coachb button')].map(x => Math.round(x.getBoundingClientRect().top))).size === 1 || !!document.querySelector('[data-coach=restart]')), 'the buttons fit on one line at ' + name);
      A.equal(await saved(p), before, 'nothing saved during the lesson');
      A(!await coach(p, 'next').getAttribute('aria-disabled'), 'done with ' + t.slice(0, 30));
      await coach(p, 'next').click();
    }
    A(names.some(x => /^Relic/.test(x)), 'a relic gets its own step'); A(names.some(x => /^Other hand/.test(x)), 'so does the other hand');
    const last = names[names.length - 1].match(/(\d+) of (\d+)/); A.equal(last[1], last[2], 'the count adds up: ' + names.join(' | '));
    A.match(await p.locator('.kc-coach p').innerText(), /Meet Ama Vantablack.*Old Friend can still fight/s); await shot('done');
    if (tag !== 'phone') { const [d] = await Promise.all([p.waitForEvent('download'), coach(p, 'save').click()]); A.equal(d.suggestedFilename(), 'Old-Friend.json'); A.equal(JSON.parse(fs.readFileSync(await d.path())).name, 'Old Friend'); }
    A.equal(await saved(p), before);
    await coach(p, 'keep').click();
    A.match(await p.locator('.kc-coach p').innerText(), /is saved/); await shot('kept');
    A(await p.locator('.kc-steps').isVisible() && await p.locator('.kc-toolbar').isVisible(), 'the whole builder is back');
    A.match(await saved(p), /Ama Vantablack.*\|.*Old Friend.*Ama Vantablack/s);
    A.equal(await p.evaluate(() => sessionStorage.length), 0);
    await p.reload(); A.equal(await p.locator('.kc-coach').count(), 0); A.equal(await p.locator('.kl-who small').first().innerText(), 'Ama Vantablack');
    // the other lesson is the battle, and the title screen is the main menu after it
    await p.goto(U + '/app/'); await p.locator('.kg-item', { hasText: 'Tutorial' }).click(); await p.locator('.kg-item', { hasText: 'Learn to fight' }).click();
    await p.locator('.kp-coach').waitFor(); A(await p.evaluate(() => KSBDPlay.tut.on));
    await p.context().close(); console.log(tag, names.length, 'steps');
  };
  await Promise.all([
    run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }),
    run('sideways', { ...devices['iPhone 13 landscape'], defaultBrowserType: undefined }),
    run('desktop', { viewport: { width: 1440, height: 900 } })
  ]);

  // ---------------------------------------------- Pick for me, for every Origin and Discipline
  const p = await open('all', { viewport: { width: 1000, height: 900 } });
  await p.goto(U + '/app/creator/#tutorial');
  const all = await p.evaluate(() => {
    const D = KSBDCreator.D, bad = [], tap = a => { const e = document.querySelector('.kc-coach [data-coach="' + a + '"]'); if (e) e.click(); return !!e; };
    let made = 0, xp = 0;
    D.origins.forEach(o => D.disciplines.forEach(d => {
      if (KSBDCreator.pathBlock(d.path) || o.name === 'Angel' && d.path === 'Art') return;
      const who = o.name + ' ' + d.name;
      while (tap('back')); tap('next');
      KSBDCreator.use(KSBDCreator.blank());
      Object.assign(KSBDCreator.S, { tab: 'origin', origin: o.name }); KSBDCreator.render(); tap('next');
      Object.assign(KSBDCreator.S, { path: d.path, discipline: d.name, abilities: {} }); KSBDCreator.render(); tap('next'); tap('next');
      for (let i = 0; i < 30 && !document.querySelector('[data-coach=keep]'); i++) { tap('pick'); if (document.querySelector('[data-coach=next][aria-disabled]')) { bad.push(who + ' stuck: ' + document.querySelector('.kc-coach p').textContent); break; } tap('next'); }
      const S = KSBDCreator.S; made++; xp = Math.max(xp, KSBDCreator.xpLeft());
      if (S.discipline !== d.name || S.origin !== o.name) bad.push(who + ' became ' + S.origin + ' ' + S.discipline);
      KSBDCreator.checks().forEach(w => { if (!/^[12] XP left/.test(w[1])) bad.push(who + ': ' + w[1]); });
    }));
    return { made, xp, bad };
  });
  A.deepEqual(all.bad, []); console.log(all.made, 'characters made by Pick for me, at most', all.xp, 'XP over');
  // changing Path late on stops at the first thing that undid, not at the end
  A.match(await p.evaluate(() => {
    const q = s => document.querySelector(s), text = () => q('.kc-coach p').textContent;
    while (!/How do they fight/.test(text())) q('[data-coach=back]').click();
    [...document.querySelectorAll('.kc-card')].find(c => /^Iron/.test(c.textContent)).click();
    for (let i = 0; i < 40 && !q('[data-coach=next][aria-disabled]'); i++) q('[data-coach=next]').click();
    const t = text(); while (q('[data-coach=back]')) q('[data-coach=back]').click(); return t;
  }), /Choose 2 abilities/);
  // ---------------------------------------------- Pick for me never spends XP they don't have
  await p.evaluate(() => localStorage.setItem('ksbd-creator-look', 'ledger')); // the look with every talent on screen at once
  const broke = await p.evaluate(() => {
    const K = KSBDCreator, q = s => document.querySelector(s), tap = a => q('.kc-coach [data-coach="' + a + '"]').click(), name = () => q('.kc-coach > small').textContent.split(',')[0], text = () => q('.kc-coach p').textContent, out = {};
    const all = (act, max) => { for (let i = 0; i < max; i++) { const e = [...document.querySelectorAll('[data-act=' + act + '][aria-pressed=false]')].find(x => x.offsetParent && x.getAttribute('aria-disabled') !== 'true'); if (!e) return; e.click(); } };
    const start = origin => { while (q('[data-coach=back]')) tap('back'); K.use(K.blank()); tap('next'); Object.assign(K.S, { origin }); K.render(); tap('next'); Object.assign(K.S, { path: 'Iron', discipline: K.discsFor('Iron')[0].name, abilities: {} }); K.render(); tap('next'); tap('next'); };
    // every XP on a third ability and talents, then on to Style
    start('Human'); all('ability', 3); all('talent', 9); out.before = K.xpLeft();
    while (name() !== 'Style') { tap('pick'); tap('next'); }
    out.at = K.xpLeft(); out.pick = !!q('[data-coach=pick]'); out.text = text(); out.stuck = !!q('[data-coach=next][aria-disabled]');
    tap('free'); out.back = name();
    [...document.querySelectorAll('[data-act=talent][aria-pressed=true]')][0].click();
    while (name() !== 'Style') tap('next');
    tap('pick'); out.forms = K.forms().length; out.after = K.xpLeft(); tap('next'); tap('pick'); out.end = K.xpLeft();
    // an Angel's first Form is free: with nothing left, picking an Origin again can't make it cost 3
    start('Angel'); all('ability', 3); all('talent', 9);
    while (name() !== 'Spend XP') { tap('pick'); tap('next'); }
    K.S.xpEarned = K.xpLeft() < 0 ? 0 : 12 - K.xpLeft(); K.render(); out.angel = K.xpLeft(); while (name() !== 'Origin') tap('back');
    out.low = 0; for (let i = 0; i < 30; i++) { tap('pick'); out.low = Math.min(out.low, K.xpLeft()); }
    while (q('[data-coach=back]')) tap('back'); K.use(K.blank()); K.render();
    return out;
  });
  A(broke.before >= 0 && broke.before < 3, 'all spent: ' + broke.before); A.equal(broke.at, broke.before); A(!broke.pick && broke.stuck, 'nothing to pick'); A.match(broke.text, /Not enough XP/);
  A.equal(broke.back, 'Abilities'); A.equal(broke.forms, 1); A(broke.after >= 0 && broke.end >= 0, 'still in the black'); A.equal(broke.angel, 0); A.equal(broke.low, 0);
  // throwing them away takes two taps and saves nothing
  A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-roster-v1')), null);
  await p.evaluate(() => { for (let i = 0; i < 40 && !document.querySelector('[data-coach=keep]'); i++) { const k = document.querySelector('[data-coach=pick]'); if (k) k.click(); document.querySelector('[data-coach=next]').click(); } });
  await coach(p, 'drop').click(); A.match(await coach(p, 'drop').innerText(), /again/); await coach(p, 'drop').click(); await p.waitForURL(U + '/app/');
  A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-roster-v1')), null);
  // without #tutorial it's the plain builder, and the rules page has no lesson at all
  for (const u of ['/app/creator/', '/rules/creator/']) { await p.goto(U + u); A.equal(await p.locator('.kc-coach').count(), 0); A(await p.locator('.kc-steps').isVisible()); }
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
