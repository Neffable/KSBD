// The three looks of the screens before a fight (docs/assets/play-setup.js): the setting, each look at
// computer and phone sizes, picking heroes, foes and maps in each, and the arena's party screen.
// usage: node tools/play-fights/setup-looks.js <built site> [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const [site, shots] = process.argv.slice(2), T = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
if (shots) fs.mkdirSync(shots, { recursive: true });
const srv = http.createServer((q, s) => { let p = path.join(site, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const SIZES = { wide: { viewport: { width: 2560, height: 906 } }, laptop: { viewport: { width: 1440, height: 900 } }, tablet: { viewport: { width: 820, height: 1180 } }, phone: { ...devices['iPhone 13'], defaultBrowserType: undefined } };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port + '/app/', errs = [];
  // goes off the side, or a name cut short
  const over = p => p.evaluate(() => [...document.querySelectorAll('.ks *, .ks-foot *, .ks-steps *, .ks-about *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg, .ks-pic, .ks-map') && (r.right > innerWidth + 1 || r.left < -1 || e.matches('h3, h4') && e.scrollWidth > e.clientWidth + 2); }).map(e => e.className + ': ' + e.textContent.slice(0, 30)));
  const click = (p, s) => p.locator(s).first().click({ timeout: 8000 });
  const picked = async p => Object.fromEntries(Object.entries((await setup(p)).party).filter(e => e[1] !== 'off')), setup = p => p.evaluate(() => JSON.parse(JSON.stringify(KSBDPlay.ui.setup)));
  await Promise.all(Object.keys(SIZES).map(async size => {
    const c = await b.newContext(SIZES[size]), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(size + ' ' + e.stack));
    const shot = n => shots ? p.screenshot({ path: path.join(shots, size + '-' + n + '.png') }) : null, tab = async k => { if (k !== 'board' && await p.locator('.ks-drawer').count()) await click(p, '.ks-drawer [data-k=board]'); if (await p.locator('.ks-look-board .kg-sec:not([hidden])').count() && /party|fight|map/.test(k)) await click(p, '.kg-sec:not([hidden]) [data-k=board]'); await click(p, '[data-game=tab][data-k=' + k + ']'); };
    await p.goto(U); await click(p, '[data-game=new]');
    A(await p.locator('.ks-look-steps').count(), 'three steps to begin with');
    for (const look of ['steps', 'faces', 'board']) {
      // the setting, and it's remembered
      await tab('options'); await click(p, '[data-setupset=' + look + ']'); A(await p.locator('.ks-look-' + look + ' .kg-sec-options').isVisible(), 'the options stay open');
      A.equal(await p.evaluate(() => localStorage['ksbd-play-setup-look']), look);
      await p.reload(); await click(p, '[data-game=new]'); A(await p.locator('.ks-look-' + look).count(), look + ' after a reload');
      await p.evaluate(() => { Object.assign(KSBDPlay.ui.setup, { party: {}, mode: 'party', enc: 'bridge', map: '', fb: { foes: [], map: 'bridge', lvl: 'standard' } }); KSBDPlay._t.render(); });
      const go = p.locator('.ks-foot [data-cmd=start]'); A(await go.isDisabled()); A.match(await go.innerText(), /pick a hero first/i);
      // heroes
      await tab('party'); for (const k of ['cutter', 'white', 'angel', 'boss']) await click(p, '.ks-hero [data-party=' + k + '][data-v=me]');
      A.deepEqual(await picked(p), { cutter: 'me', white: 'me', angel: 'me', boss: 'me' }); A(await p.locator('.ks-hero [data-party=monk]').isDisabled(), 'four is the most');
      await click(p, '.ks-hero [data-party=boss][data-v=off]');
      if (look === 'faces' && size === 'phone') { await click(p, '.ks-tap[data-k=angel]'); await shot('faces-about'); await click(p, '.ks-about [data-party=angel][data-v=ai]'); await click(p, '.ks-about .ks-x'); }
      else await click(p, '[data-party=angel][data-v=ai]');
      A.deepEqual(await picked(p), { cutter: 'me', white: 'me', angel: 'ai' }); A.deepEqual(await over(p), []); await shot(look + '-party');
      // a ready-made fight, then one of their own
      await tab('fight'); await click(p, '[data-enc=alley].ks-enc'); A.equal((await setup(p)).enc, 'alley'); A.match(await p.locator('.ks-foot').innerText(), /easy/i); A.deepEqual(await over(p), []); await shot(look + '-ready');
      await tab('map');
      A.equal(await p.locator('.ks-mc').count(), 1, "a ready-made fight has its own map, and the player's"); A.deepEqual(await over(p), []);
      await tab('fight');
      await click(p, '[data-enc=fb]'); A(await go.isDisabled()); A.match(await go.innerText(), /add a foe first/i);
      await p.locator('[data-kpffind=q]').fill('war dev'); await p.waitForFunction(() => document.querySelectorAll('.ks-foe').length < 5); A.equal(await p.evaluate(() => document.activeElement.dataset.kpffind), 'q', 'typing keeps its place');
      await click(p, '.ks-foe [data-kpf=more][data-k=wardevil]'); await click(p, '.ks-foe [data-kpf=more][data-k=wardevil]'); A.deepEqual((await setup(p)).fb.foes, [['wardevil', 2]]);
      await p.locator('[data-kpffind=q]').fill(''); A(await go.isEnabled()); A.deepEqual(await over(p), []); await shot(look + '-foes');
      // the stat block and the model, in the card about a foe
      await click(p, '.ks-foe [data-ks=info][data-k=wardevil]'); A.match(await p.locator('.ks-about').innerText(), /Defense \d+/); await click(p, '[data-kpfopen=mwardevil] summary'); await click(p, '.ks-about [data-look=fb][data-look-m=saar]'); A.equal((await setup(p)).fb.looks.wardevil.m, 'saar'); A.deepEqual(await over(p), []); await shot(look + '-about');
      await p.keyboard.press('Escape'); A.equal(await p.locator('.ks-about').count(), 0);
      // aiming for a level and rolling
      if (look === 'board' && size !== 'wide' && size !== 'laptop') await tab('board');
      await click(p, '[data-kpf=lvl][data-k=hard]'); await click(p, '[data-kpf=roll]'); A.equal((await setup(p)).fb.lvl, 'hard'); A((await setup(p)).fb.foes.length); A.deepEqual(await over(p), []);
      // maps, painted
      await tab('map'); await click(p, '.ks-mc[data-k=oscar]'); A.equal((await setup(p)).fb.map, 'oscar'); A.match(await p.locator('.ks-foot').innerText() + await p.locator('.ks-sum').textContent(), /airship deck/i);
      await p.waitForFunction(() => document.querySelectorAll('.ks-mc .ks-inked').length === 10, null, { timeout: 40000 }); A.deepEqual(await over(p), []); await shot(look + '-map');
      if (look === 'board') { await tab('board'); A.deepEqual(await over(p), []); await shot('board'); }
      await tab('friends'); A(await p.locator('.kg-sec-friends').isVisible()); A.deepEqual(await over(p), []);
      // the arena has the same party screen, its rules in place of the foes, and no map
      await p.evaluate(() => { KSBDPlay.ui.setup.party.angel = 'ai'; KSBDPlay.ui.setup.arenaClassic = false; }); await click(p, '[data-game=title]'); await click(p, '[data-arena=open]');
      A(await p.locator('.ks-look-' + look).count(), 'the arena too'); A.equal(await p.locator('.kg-tabs, [data-game=tab][data-k=map], [data-qstier], .ks-foe, .ks-meter').count(), 0); A.equal(await p.locator('.ks-drawer').count(), 0); A.deepEqual(await over(p), []);
      const enter = p.locator('.ks-foot [data-arena=start]'); A.match(await enter.innerText(), /enter the arena/i); A(await enter.isEnabled());
      await tab('party'); await click(p, '.ks-hero [data-party=boss][data-v=me]'); A.deepEqual(await picked(p), { cutter: 'me', white: 'me', angel: 'ai', boss: 'me' }); await click(p, '.ks-hero [data-party=boss][data-v=off]');
      await tab(look === 'board' ? 'board' : 'fight'); A.match(await p.locator('.ks-arena').innerText(), /Every fifth battle is a boss[\s\S]*What they walk in with/i); A.equal(await p.locator('.ks-arena select').count(), 3); A.deepEqual(await over(p), []); await shot(look + '-arena');
      if (look !== 'board') await tab('party'); await click(p, '[data-arena=mode][data-id="1"]'); await p.waitForFunction(() => document.querySelectorAll('.ks-mark.ks-legal, .ks-st .ks-legal').length === 3, null, { timeout: 40000 }); A(await enter.isEnabled()); A.deepEqual(await over(p), []); await shot(look + '-classic');
      await click(p, '[data-arena=mode][data-id=""]'); await click(p, '[data-game=title]'); await click(p, '[data-game=new]');
    }
    // back to an ordinary fight, with its foes and map as they were
    await p.evaluate(() => { KSBDPlay.ui.setup.party.angel = 'me'; }); await click(p, '[data-cmd=start]'); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.units.filter(u => u.side === 'pc' && !u.crew).length === 3; }); A.equal(await p.evaluate(() => KSBDPlay.state().enc.mapId), 'oscar');
    await c.close(); console.log(size, 'ok');
  }));
  await b.close(); srv.close(); A.deepEqual(errs, []); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
