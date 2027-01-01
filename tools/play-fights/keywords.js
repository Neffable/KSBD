// Game words that say what they do: pointing at Sealed, Burst, Vigor, Drift... in the character
// creator and on the rules pages opens a note. Tab and a tap do the same; on a button it's a
// held finger, because a tap presses the button.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/keywords.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const open = async (o, url) => { const p = await (await b.newContext(o)).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(url + ': ' + e.stack)); await p.goto(U + url); return p; };
  const tip = p => p.evaluate(() => { const t = document.querySelector('.kw-tip'), r = t.getBoundingClientRect(); return t.hidden ? null : { text: t.innerText.replace(/\s+/g, ' ').trim(), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  const shot = (p, n) => SHOTS ? p.screenshot({ path: path.join(SHOTS, n + '.png') }) : null;
  const go = (p, disc, abil) => p.evaluate(([d, a]) => { const K = KSBDCreator; K.S.path = K.D.disciplines.find(x => x.name === d).path; K.S.discipline = d; K.S.abilities = {}; K.S.tab = 'discipline'; K.normalize(); K.render(); const t = [...document.querySelectorAll('.kl-tile, .kl-name')].find(x => x.dataset.v === a); if (t) t.click(); }, [disc, abil]);
  const SEALED = /^Sealed .*interrupts.*Art.*spells.*Lasts until the end of the target's next turn/;
  // scrolling closes a note, so the page is still before the mouse moves
  const point = async (p, w) => { await w.evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); await w.hover(); };
  const wide = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }, phone = { ...devices['iPhone 13'], defaultBrowserType: undefined };

  for (const url of ['/app/creator/', '/rules/creator/']) {
    const p = await open(wide, url); await go(p, 'Word-Smith', 'SILENCE');
    const w = p.locator('#ksbd-creator p .kw[data-kw=Sealed]').first(); await point(p, w); let t = await tip(p);
    A.ok(t && t.in, url); A.match(t.text, SEALED); await shot(p, 'sealed' + url.replace(/\//g, '-'));
    await p.mouse.move(2, 2); A.equal(await tip(p), null, 'the note stays after the mouse has left');
    // a talent that can't be bought yet can still be read, and doesn't show two notes at once
    const k = p.locator('.kc-talent:not([aria-pressed]) .kw').first(), btn = k.locator('xpath=ancestor::button'); await point(p, k);
    A.ok((await tip(p)).in); A.equal(await btn.getAttribute('title'), null); await p.mouse.move(2, 2); A.match(await btn.getAttribute('title'), /^Learn .* first\.$/);
    await btn.click({ force: true }); A.deepEqual(await p.evaluate(() => Object.keys(KSBDCreator.S.abilities)), [], 'a talent was taken without its ability'); await p.mouse.move(2, 2);
    // the keyboard
    await w.evaluate(e => { const x = document.createElement('button'); x.id = 'x'; e.before(x); x.focus(); }); await p.keyboard.press('Tab');
    A.match((await tip(p)).text, SEALED); await p.keyboard.press('Escape'); A.equal(await tip(p), null);
    // every step draws with its words underlined, never twice in one paragraph, never inside a name or on the printed sheet
    const bad = await p.evaluate(() => { const K = KSBDCreator, L = JSON.parse(document.getElementById('ksbd-keywords').textContent), out = []; let n = 0; const steps = [...document.querySelectorAll('.kc-step')].map(x => x.dataset.v);
      return (async () => { for (const s of steps) { K.S.tab = s; K.render(); await new Promise(r => setTimeout(r));
        document.querySelectorAll('#ksbd-creator .kw').forEach(e => { n++; if (e.closest('b, h3, h4, .kc-sheet') || e.querySelector('.kw')) out.push(s + ': ' + e.parentElement.textContent); });
        const one = {}; document.querySelectorAll('#ksbd-creator .kw').forEach(e => { if (/^(Press|Strike|Flame|Tier|Band)$/.test(L[+e.dataset.ki].n) && e.getClientRects().length) one[e.dataset.ki] = (one[e.dataset.ki] || 0) + 1; });
        Object.keys(one).forEach(i => { if (one[i] > 1) out.push(s + ': ' + L[i].n + ' is underlined ' + one[i] + ' times'); });
        document.querySelectorAll('#ksbd-creator p').forEach(q => { const l = [...q.querySelectorAll('.kw')].map(e => e.dataset.ki); if (new Set(l).size !== l.length) out.push(s + ' twice: ' + q.textContent); }); }
        return { out, n }; })(); });
    // a marked word looks like the sentence it's in, in every tree's boxes too
    const odd = await p.evaluate(() => { const K = KSBDCreator, out = new Set(), look = () => document.querySelectorAll('#ksbd-creator .kw').forEach(e => { const a = getComputedStyle(e), q = e.parentElement, b = getComputedStyle(q);
      if (a.display !== 'inline' && q.childNodes.length > 1 || a.opacity !== '1' || ['fontSize', 'fontWeight', 'textTransform', 'letterSpacing', 'color'].some(k => a[k] !== b[k]) || /flex|grid/.test(b.display) && q.childNodes.length > 1) out.add(q.className + ': ' + q.textContent); });
      return (async () => { for (const s of [...document.querySelectorAll('.kc-step')].map(x => x.dataset.v)) { K.S.tab = s; K.render(); await 0; look(); }
        K.S.tab = 'trees'; K.render(); for (let i = 0, n = document.querySelectorAll('.kc-titem').length; i < n; i++) { document.querySelectorAll('.kc-titem')[i].click(); await 0; look(); } return [...out]; })(); });
    // a style's own words mean what that style says, on its tree, on the card beside it and on the badges
    const own = async (tree, word, re, where) => { await p.evaluate(t => { const K = KSBDCreator; K.S.treeView = 'list'; K.S.tab = 'trees'; K.render(); [...document.querySelectorAll('.kc-titem')].find(x => x.textContent.includes(t)).click(); document.querySelectorAll('.kc-tview details').forEach(d => { d.open = true; }); }, tree);
      const w = p.locator((where || '.kc-tview') + ' .kw[data-kw="' + word + '"]:visible').first(); await point(p, w); const t = await tip(p); A.ok(t && t.in, tree + ': ' + word); A.match(t.text, re, tree); await p.mouse.move(2, 2); };
    for (const [tree, word, re, where] of [['Flying Snow', 'Drift', /^Drift You gain 1 for each band you move/], ['Crashing Wave', 'Depth', /^Depth .*sunk/], ['Crashing Wave', 'Baggage', /^Baggage .*own/], ['Pilgrim Fist', 'Miles', /^Mile Moving a band/], ['Leisure Kicks', 'Contempt', /^Contempt Starts at 0/],
      ['Demon Flips', 'Fuel', /^Fuel .*belly/], ['Art of Cutting', 'The Line', /^The Line .*stack/], ['Pattram', 'breath', /^Breath .*Might/], ['Fierce Horse', 'breath', /^Stored breath .*Quarry/], ['Pattram', 'winded', /^Winded /], ['Howl', 'Hide', /^Hide The beast has a Hide/],
      ['Howl', 'Passive', /^Passive .*always on/, '.kc-type'], ['Pankrash', 'Strike', /^Turn slot: Strike /, '.kc-slotb'], ['Art of Cutting', 'Bladed', /^Bladed An edge.*attack tag/, '.kx-need']]) {
      await own(tree, word, re, where); }
    await p.evaluate(() => { KSBDCreator.S.treeView = 'map'; KSBDCreator.render(); });
    if (url === '/app/creator/') { await own('Flying Snow', 'Drift', /^Drift You gain 1 for each band/); await shot(p, 'drift'); }
    // every word players asked about has a note
    const list = 'Drift,Depth,Miles,Contempt,Fuel,Baggage,Ideal,Burden,The Line,breaths,winded,Bladed,Unarmed,Blunt,Pulling,Point-Blank,Withdraw,Sprint,Rush,Ready,Guard Up,gambit,Form,capstone,mastery,Signature,loadout,rung,cover,high ground,Difficult ground,hazard,Concealment,Press,Strike,Flame,Tier'.split(',');
    A.deepEqual(await p.evaluate(l => { const all = JSON.parse(document.getElementById('ksbd-keywords').textContent).flatMap(k => k.w); return l.filter(w => !all.includes(w)); }, list), []);
    A.equal(odd.join('\n'), '', 'a word is styled apart from its sentence');
    A.deepEqual(bad.out, []); A.ok(bad.n > 20, 'only ' + bad.n + ' words');
    console.log('ok: ' + url + ' says what Sealed does, by mouse and by keyboard');
  }

  let p = await open(phone, '/app/creator/'); await go(p, 'Word-Smith', 'SILENCE');
  const w = p.locator('#ksbd-creator p .kw[data-kw=Sealed]').first(); await w.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await w.tap(); let t = await tip(p);
  A.ok(t && t.in); A.match(t.text, SEALED); await shot(p, 'sealed-phone'); await w.tap(); A.equal(await tip(p), null);
  await p.locator('.kl-take').first().tap(); const k = p.locator('.kl-read .kc-talent[aria-pressed] .kw').first(); await k.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  const had = () => p.evaluate(() => KSBDCreator.S.abilities.SILENCE.talents.length), r = await k.boundingBox(), at = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [at]); await p.waitForTimeout(600); A.ok((await tip(p)).in, 'holding a finger on a talent\'s word'); await touch('touchEnd', []); await p.waitForTimeout(100); A.equal(await had(), 0, 'reading a talent took it');
  await p.touchscreen.tap(5, 300); await k.tap(); A.equal(await had(), 1, 'a tap still takes the talent');
  console.log('ok: a phone reads a word by tapping it, and on a button by holding it');

  for (const url of ['/rules/disciplines/word-smith/', '/rules/styles/medicine-palm/', '/rules/compendium/legends/', '/rules/combat/']) {
    p = await open(wide, url); const w = p.locator('.md-content .kw:is([data-kw=Sealed], [data-kw=Dazed]):visible').first();
    await point(p, w); A.match((await tip(p)).text, /Sealed|Dazed/, url); A.ok((await tip(p)).in);
    if (url.includes('medicine')) await shot(p, 'sealed-rules');
    A.equal(await p.locator('.md-content :is(a, h1, h2, h3, strong, em) .kw').count(), 0);
  }
  // a style's own page knows whose words they are, and a page underlines a basic once
  for (const [url, word, re] of [['/rules/styles/flying-snow/', 'Drift', /^Drift You gain 1 for each band/], ['/rules/styles/demon-flips-the-cart/', 'Fuel', /^Fuel .*belly/], ['/rules/combat/', 'Withdraw', /^Withdraw If a foe/]]) {
    p = await open(wide, url); await point(p, p.locator('.md-content .kw[data-kw="' + word + '"]:visible').first()); A.match((await tip(p)).text, re, url); await shot(p, 'page' + url.replace(/\//g, '-'));
    const n = await p.evaluate(() => { const L = JSON.parse(document.getElementById('ksbd-keywords').textContent), o = {}; document.querySelectorAll('.kw').forEach(e => { const k = L[+e.dataset.ki]; if (k.one) o[k.n] = (o[k.n] || 0) + 1; }); return o; });
    A.ok(n.Strike === 1 && Object.values(n).every(x => x === 1), url + ' underlines a basic more than once: ' + JSON.stringify(n));
  }
  p = await open(wide, '/lore/cosmology/'); A.equal(await p.locator('.kw').count(), 0);
  console.log('ok: the rules pages do too, and the lore pages are left alone');

  // in a fight, an ability's card says what the statuses in it do
  p = await open(wide, '/app/'); await p.waitForFunction(() => window.KSBDPlay, null, { timeout: 15000 });
  await p.evaluate(() => { localStorage.setItem('ksbd-play-map3d', 'off'); KSBDPlay.setup({ party: { monk: 'me' }, enc: 'bridge', ask: false, speed: 0 }); });
  await p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready[0]); return w && w.kind === 'act' && !g.busy; }, null, { timeout: 60000 });
  await p.locator('.kp-tile[data-act=Feint]').first().hover(); await p.locator('.kp-tip:not([hidden])').waitFor();
  A.match(await p.locator('.kp-tip .kp-word').first().innerText(), /^Exposed: the next Strike against it/); await shot(p, 'fight');
  console.log('ok: an ability\'s card in a fight explains its statuses');
  A.deepEqual(errs, []); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
