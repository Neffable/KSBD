// The arena between battles, as it looks: at every width nothing spills sideways, the whole screen shows without
// scrolling on a computer, each foe has a picture or a crest, and the run's screens (gates, a boss, a trophy,
// Solomon David, the win) all fit. The rules page shows the same screen without the drawn icons.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/arena-look.js /tmp/site [solo|party|rules] [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], WHO = process.argv[3] || 'party', SHOTS = process.argv[4], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const SIZES = { wide: [2560, 1115], short: [2578, 916], desk: [1920, 900], low: [1920, 760], laptop: [1366, 768], tablet: [820, 1180], phone: [390, 844], small: [320, 640] };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], p = await b.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() === 404 && /assets/.test(r.url())) errs.push('missing ' + r.url()); });
  await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
  const rules = WHO === 'rules', cl = s => p.locator(s).first().click(), idle = () => p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
  await p.goto('http://localhost:' + srv.address().port + (rules ? '/rules/play/' : '/app/')); await p.waitForFunction(() => window.KSBDPlay);
  await p.evaluate(solo => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = solo ? 'solo' : 'party'; u.party = solo ? { cutter: 'me' } : { cutter: 'me', monk: 'me', white: 'ai', angel: 'ai' }; }, WHO === 'solo');
  await cl('[data-arena=open]'); if (!rules) await cl('[data-game=tab][data-k=fight]');
  await cl('[data-arena=start]'); await idle(); await p.locator('.kpar-gates').waitFor();
  const check = async n => {
    for (const k in SIZES) {
      const [w, h] = SIZES[k]; await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      if (rules) await p.locator('.kpar-run').scrollIntoViewIfNeeded(); else await p.evaluate(() => { document.querySelector('.kpa-scroll').scrollTop = 0; });
      const r = await p.evaluate(() => {
        const run = document.querySelector('.kpar-run'), box = run.getBoundingClientRect(), scr = document.querySelector('.kpa-scroll');
        const out = [...run.querySelectorAll('*')].filter(e => { const c = e.getBoundingClientRect(); return c.width && !e.closest('.kpar-pic, .kpar-bars') && !(e.closest('.kpar-sill') && e.closest('.kpar-sill').scrollHeight > e.closest('.kpar-sill').clientHeight + 1 && !e.matches('.kpar-sill')) && (c.right > box.right + 1 || c.left < box.left - 1 || c.bottom > box.bottom + 1); }).map(e => e.className || e.tagName);
        const cut = [...run.querySelectorAll('.kp-btn, .kpar-who > b, .kpar-foe > b, .kpar-stats, .kpar-relic, .kpar-sill')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30) + ' ' + e.scrollWidth + '>' + e.clientWidth);
        return { out, cut, page: document.documentElement.scrollWidth - innerWidth, over: scr ? scr.scrollHeight - scr.clientHeight : 0,
          parts: ['.kpar-head', '.kpar-flag > :last-child', '.kpar-sill, .kpar-relic > :last-child', '.kpar-more'].map(s => Math.round(Math.max(0, ...[...run.querySelectorAll(s)].map(e => e.getBoundingClientRect().bottom - box.top)))).join(' ') + ' of ' + (scr ? scr.clientHeight : 0) };
      });
      if (r.out.length || r.cut.length || !rules && r.page > 0) errs.push(n + ' at ' + k + ': ' + JSON.stringify(r));
      if (!rules && w > 1000 && r.over > 1) errs.push(n + ' fits the window at ' + k + ', over by ' + r.over + ' (head, heroes, gates, more end at ' + r.parts + ')');
      if (!rules && w > 2000 && n === 'relics') A.equal(await p.evaluate(() => [...document.querySelectorAll('.kpar-sill')].filter(e => e.scrollHeight > e.clientHeight + 1).length), 0, 'every relic is in sight at ' + k);
      if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, WHO + '-' + n + '-' + k + '.png') }); }
    }
    await p.setViewportSize({ width: 1366, height: 768 });
  };
  const win = async hp => {
    await cl('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    await p.evaluate(hp => { let i = 0; KSBDPlay.state().units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } else if (hp) u.HP = Math.max(1, Math.round(u.maxHP * [0.3, 0.6, 0.9, 0.45][i++ % 4])); }); KSBDPlay._t.checkOver(); }, hp);
    await p.waitForFunction(() => KSBDPlay.state().over); await p.locator('[data-cmd=setup]').last().click(); await idle();
  };
  const to = n => p.evaluate(n => { const a = KSBDPlay.ui.setup.camp.arena; a.n = a.wave = n; }, n), none = async () => { if (await p.locator('[data-arena=notrophy]').count()) { await cl('[data-arena=notrophy]'); await idle(); } };

  if (rules) { A.equal(await p.locator('.kpar-stats small').first().innerText(), 'Defense'); await check('gates'); }
  else {
    await to(7); await win(true); await check('gates');
    // the longest screen there is: a relic for each hero behind both gates
    await p.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena; window.KEEP = JSON.stringify(a.gates); a.gates.forEach(g => { g.prize = 'relic'; g.relics = ['A gourd that is never empty', 'A Shadeside needle', 'A stick of white chalk', 'An iron feather nail'].slice(0, Math.max(2, Object.keys(a.heroes).length)); }); }); await cl('.kpar-gate[data-id="0"]'); await check('relics');
    await p.evaluate(() => { KSBDPlay.ui.setup.camp.arena.gates = JSON.parse(window.KEEP); }); await cl('.kpar-gate[data-id="0"]');
    A.equal(await p.locator('.kpar-foe').count(), await p.locator('.kpar-foe .kpar-pic :is(img, .kg-i)').count(), 'every foe is drawn');
    // the medal says what the next battle starts with
    const said = await p.locator('.kpar-medal em').allInnerTexts();
    await cl('.kpar-gate[data-id="1"]'); A.equal(await p.locator('.kpar-gate.kpar-on.kpar-up[data-id="1"]').count(), 1, 'its bars go up');
    await cl('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting);
    A.deepEqual(await p.evaluate(() => KSBDPlay.state().units.filter(u => u.side !== 'foe' && u.key in KSBDPlay.ui.setup.camp.arena.heroes).map(u => u.HP + '/' + u.maxHP)), said, 'HP');
    await p.evaluate(() => { KSBDPlay.state().units.forEach(u => { if (u.side === 'foe') { u.down = u.gone = true; u.HP = u.bodies = 0; } }); KSBDPlay._t.checkOver(); });
    await p.waitForFunction(() => KSBDPlay.state().over); await p.locator('[data-cmd=setup]').last().click(); await idle();
    await none(); // a relic can be the prize
    await p.evaluate(() => { const s = KSBDPlay.ui.setup, k = Object.keys(s.camp.arena.heroes); s.wounds = s.wounds || {}; if (k[1]) s.wounds[k[0]] = 4; s.wounds[k[1] || k[0]] = 2; }); await cl('[data-arena=quit]');
    await check('boss'); await p.evaluate(() => { KSBDPlay.ui.setup.wounds = {}; });
    await win(); await check('trophy'); await none();
    await to(24); await win(); await none(); await check('ring'); await win(); await check('won');
  }
  A.deepEqual(errs, []); console.log('ok', WHO); await b.close(); srv.close();
})().catch(e => { console.error(WHO, e.message, JSON.stringify(e.actual)); process.exit(1); });
