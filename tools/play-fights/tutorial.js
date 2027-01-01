// Plays the tutorial fight through its coach, by tapping what it lights up.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tutorial.js /tmp/site [shots folder]
// Tries each choice the lesson offers (both wagers, clash or not) on the phone
// app and the rules page, checks what the coach says against the fight, that
// other taps are refused, and that the party and a saved fight are untouched.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], shots = process.argv[3];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0;
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what); } };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), base = 'http://localhost:' + srv.address().port;
  const runs = [];
  for (const where of ['app', 'page']) for (const wager of ['first', 'last']) for (const clash of ['win', 'tie', 'lose', 'no']) runs.push({ where, wager, clash });
  runs.push({ where: 'desk', wager: 'first', clash: 'win' }, { where: 'desk', wager: 'last', clash: 'no' }); // the app on a computer, where the fight is in 3D
  // one page per run, four at a time
  const play = async run => {
    const name = Object.values(run).join('/');
    const ctx = await b.newContext(run.where === 'app' ? devices['iPhone 13'] : { viewport: { width: 1280, height: 900 } });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(15000);
    pg.on('pageerror', e => ok(false, name + ' pageerror ' + e.stack));
    const tap = async l => run.where === 'app' ? l.tap() : l.click();
    const st = () => pg.evaluate(() => { const g = KSBDPlay.state(), m = g.units.find(u => u.side === 'pc'), f = g.units.find(u => u.side === 'foe'); return { round: g.round, side: g.side, over: g.over, waiting: g.waiting && !g.busy && g.waiting.kind, modal: KSBDPlay.ui.modal && KSBDPlay.ui.modal.title, me: { F: m.F, HP: m.HP, pos: m.pos }, foe: { F: f.F, HP: f.HP, pos: f.pos } }; });
    let shot = 0; const snap = async () => { if (shots && run.wager === 'first' && run.clash === 'win') await pg.screenshot({ path: path.join(shots, run.where + '-' + String(++shot).padStart(2, '0') + '.png') }); };
    // a real fight waits to be resumed, and the party has a Wound
    await pg.goto(base + (run.where !== 'page' ? '/app/' : '/rules/play/'));
    await pg.evaluate(() => { localStorage.setItem('ksbd-play-fight-v3', JSON.stringify({ enc: 'bridge', round: 2, units: [] })); localStorage.setItem('ksbd-play-v1', JSON.stringify({ party: { monk: 'me', angel: 'ai' }, enc: 'praman', wounds: { cutter: 2 }, halo: { cutter: 4 }, scars: { cutter: 'a lost name' }, ask: true, speed: 1 })); });
    await pg.reload();
    const kept = () => pg.evaluate(() => localStorage.getItem('ksbd-play-fight-v3') + localStorage.getItem('ksbd-play-v1'));
    const before = await kept();
    await snap(); if (run.where !== 'page') { await tap(pg.locator('[data-game="learn"]')); await tap(pg.locator('[data-intro="skip"]')); } // past the introduction, to the list of lessons
    await tap(pg.locator('[data-coach="start"]').first());
    if (!shots || run !== runs[0]) await pg.evaluate(() => { KSBDPlay.ui.setup.speed = 5; });
    const coach = pg.locator('.kp-coach'), said = [];
    let tried = 0, refused = 0, holds = 0;
    for (const t0 = Date.now(); Date.now() - t0 < 45000;) {
      await coach.waitFor().catch(() => {});
      let s = await st();
      if (s.over) break;
      // read the coach and the fight at the same moment, and only once it's settled
      const next = pg.locator('[data-coach="next"]'), held = !s.modal && !s.waiting && s.side === 'foe' && await next.count() > 0;
      if (!s.modal && !s.waiting && !held) { await pg.waitForTimeout(40); continue; }
      if (held) s = await st(); // it may have only just stopped
      const t = await coach.first().locator('p').innerText();
      if (/lost the lot/.test(t)) ok(s.foe.F === 0 && s.me.HP === 21, name + ' foe spent its Flame: ' + JSON.stringify(s));
      if (t && said[said.length - 1] !== t) { said.push(t); await pg.waitForTimeout(run.where === 'app' && shots ? 500 : 60); await snap(); }
      if (s.modal) {
        if (/^Reaction/.test(s.modal)) await tap(pg.locator('.kp-mopt').filter({ hasText: run.clash === 'no' ? 'Let it happen' : 'Clash' }).first());
        else if (/^Clash/.test(s.modal)) await tap(pg.locator('.kp-mopt').filter({ hasText: { win: 'you win and counter', tie: 'a tie', lose: 'you lose' }[run.clash] }).first());
        else await tap(pg.locator('.kp-mopt').first());
        continue;
      }
      const hi = pg.locator('.kp-tut-hi');
      if (held) {
        // the thug waits for the tap: nothing in the fight changes until then
        const s1 = JSON.stringify(await st()); await pg.waitForTimeout(150); ok(JSON.stringify(await st()) === s1, name + ' the thug went on without a tap'); holds++;
        await tap(next); continue;
      }
      if (await next.count()) {
        // nothing else gets through while the coach is talking
        const end = pg.locator('[data-cmd="end"]').first();
        if (await end.count()) { await end.click({ force: true }); await pg.keyboard.press('e'); const s2 = await st(); ok(s2.waiting === 'act' && s2.round === s.round, name + ' End turn got through'); refused++; }
        await tap(next); continue;
      }
      if (await hi.count()) {
        await pg.waitForTimeout(20);
        // set the wager first, then tap the thug with it
        if (await pg.locator('.kp-tut-hi.kp-wset').count()) await tap(pg.locator('.kp-wset [data-wset]')[run.wager]());
        const target = hi.first();
        // the Strike it has you try before you can: the tile is greyed out, and the coach says why
        if (/^A Strike is what/.test(t)) { await target.dispatchEvent('click'); tried++; continue; }
        await tap(target).catch(async e => { if ((await st()).waiting) throw e; }); continue;
      }
      if (/dice are real/.test(t)) { ok(await pg.locator('.kp-tile').count() > 6, name + ' tiles open up'); break; }
      await pg.waitForTimeout(80);
    }
    if (run.where === 'desk') ok(await pg.evaluate(() => KSBDPlay.d3.now), name + ' is in 3D');
    const s = await st();
    ok(s.round === 3 && !s.over, name + ' reaches round 3: ' + JSON.stringify(s));
    ok(tried === 1, name + ' tries a Strike too soon: ' + tried);
    ok(await pg.evaluate(() => !document.querySelector('.kp-coach button .kw')), name + ' notes stay off the buttons');
    ok(refused > 3, name + ' tried to break out');
    ok(holds === 3, name + ' stops three times on the thug\'s turns: ' + holds);
    const all = said.join('\n');
    for (const w of ['HP', 'Defense', 'damage bonus', 'actions', 'wager', 'Creed', 'Conviction', 'Declared']) ok(all.includes(w), name + ' explains ' + w);
    ok(/has Guard 3 and you have 1 Flame/.test(all) && /from 1 to 3 Flame/.test(all) && /from 3 to 2/.test(all), name + ' Press numbers');
    // the hit chance: the roll it names, the bonus and the percentage have to agree
    const odds = /add (\d+) for your sword\. The thug's Defense is (\d+), so a roll of (\d+) or more hits: that's (\d+)%.*The thug adds (\d+) too, so to reach your Defense of (\d+) it has to roll (\d+) or more/.exec(all);
    ok(odds, name + ' says how a Strike hits');
    if (odds) { const [add, def, roll, pc, fadd, mydef, froll] = odds.slice(1).map(Number); ok(roll + add === def && pc === (21 - roll) * 5 && froll + fadd === mydef, name + ' hit chance sums: ' + odds[0]); }
    // and the Flame has to add up from the Strike to the start of round 2
    ok(run.wager === 'last' ? /so you have 1 Flame left/.test(all) : /You wagered it all, yet you have 3 Flame/.test(all), name + ' Flame after the Strike');
    ok(/Mathra gains 1 Flame when a foe's attack misses/.test(all) && all.includes('so you have ' + (run.wager === 'last' ? 3 : 5) + ' Flame. Press again'), name + ' Flame into round 2');
    ok(/wagered all its Flame, so the miss lost the lot/.test(all), name + ' round 1');
    const want = { win: /hit back for \d+ damage/, tie: /stopped its Strike cold/, lose: /It won the clash and hit you/, no: /You let it come/ }[run.clash];
    ok(want.test(all), name + ' clash result: ' + said[said.length - 2]);
    ok(!/NaN|undefined|-\d/.test(all), name + ' text');
    if (run === runs[0]) console.log(all);
    ok(await pg.locator('[data-cmd="undo"]').count() === 0, name + ' undo into the lesson');
    // the free part: play on until it ends, clashing when asked
    for (let i = 0; i < 200 && !(await st()).over; i++) {
      const s = await st();
      if (s.modal) { await pg.locator('.kp-mopt').first().click(); continue; }
      if (s.waiting !== 'act') { await pg.waitForTimeout(60); continue; }
      const act = await pg.evaluate(() => { const o = [...document.querySelectorAll('.kp-tile')].filter(x => !x.getAttribute('aria-disabled')).map(x => x.dataset.act); return ['Strike', 'Press', 'Guard Up', 'Gather'].find(x => o.includes(x)); });
      if (!act) { await pg.locator('[data-cmd="end"]').first().click(); continue; }
      await pg.locator('.kp-tile[data-act="' + act + '"]').click();
      await pg.locator('[data-go]').first().click();
      await pg.waitForTimeout(30);
    }
    const o = await st(); ok(o.over, name + ' ends'); run.end = o.over + ' r' + o.round;
    await pg.waitForTimeout(500); await snap();
    ok(await kept() === before, name + ' left the setup and the saved fight alone');
    await tap(pg.locator('.kp-coach [data-cmd="setup"]'));
    // the app offers it on its title screen, the rules page at the top of the setup
    if (run.where !== 'page') { await tap(pg.locator('[data-game="title"]')); await tap(pg.locator('[data-game="learn"]')); ok(await pg.locator('.kg-title [data-coach="start"]').count() === 3, name + ' offers a replay'); }
    else ok(await pg.locator('.kp-invite [data-coach="start"]').count() === 2, name + ' offers a replay');
    ok(await pg.evaluate(() => KSBDPlay.ui.setup.enc === 'praman' && KSBDPlay.ui.setup.party.monk === 'me' && !KSBDPlay.tut.on), name + ' setup is back');
    ok(await kept() === before, name + ' setup after leaving'); await snap();
    console.log(name, run.end);
    await ctx.close();
  };
  const queue = runs.slice();
  await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) { const r = queue.shift(); await play(r).catch(e => ok(false, Object.values(r).join('/') + ' ' + e.message)); } }));
  // the #tutorial link starts it, and Skip opens everything up at once
  const pg = await (await b.newContext(devices['iPhone 13'])).newPage();
  await pg.goto(base + '/app/#tutorial');
  await pg.locator('[data-coach="next"]').tap(); await pg.locator('[data-coach="skip"]').tap();
  ok(await pg.locator('.kp-tile').count() > 6, 'skip opens the tiles');
  ok(await pg.evaluate(() => KSBDPlay.tut.on && !document.querySelector('.kp-tut-hi') && KSBDPlay.saved() === null), 'skip leaves the lesson');
  await pg.locator('.kp-col.kp-reach .kp-colh, .kp-col.kp-reach').first().evaluate(e => e.closest('.kp-col').click()); await pg.locator('[data-cmd="undo"]').first().tap();
  ok(await pg.evaluate(() => /Took back/.test(KSBDPlay.state().log.slice(-1)[0].html)), 'undo works after a skip');
  console.log(bad ? bad + ' failed' : 'all good');
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
