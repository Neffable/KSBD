// Plays the third lesson, "What you hold", through its coach by tapping what it lights up: two hands, a swap to the
// shield, a thrown hatchet, the shield stopping a Strike by one, and picking the hatchet up. Then on to the end.
// Also: the borrowed gear is gone afterwards, and the lesson ignores what Mathra has in her own bag.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/hands-lesson.js /tmp/site [shots folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0;
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what); } };
(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const phone = { ...devices['iPhone 13'], defaultBrowserType: undefined }, desk = { viewport: { width: 1280, height: 900 } };
  const play = async (where, wager) => {
    const name = where + '/' + wager, touch = where === 'app', pg = await (await b.newContext(touch ? phone : desk)).newPage();
    pg.setDefaultTimeout(15000); pg.on('pageerror', e => ok(false, name + ' ' + e.stack));
    const tap = l => touch ? l.tap() : l.click(), line = () => pg.locator('.kp-coach p').first().innerText();
    const st = () => pg.evaluate(() => { const g = KSBDPlay.state(), m = g.units.find(u => u.side === 'pc'), f = g.units.find(u => u.side === 'foe'), q = KSBDPlay.ui.modal; return { round: g.round, over: g.over, act: !!g.waiting && !g.busy && g.waiting.kind === 'act', modal: q && q.title, pos: m.pos, F: m.F, HP: m.HP, max: m.maxHP, Def: m.Def, off: m.off.k, tags: (m.atags || []).join(), hooked: !!m.hooked, flung: m.flung ? m.flung.c : null, moved: !!(g.turn && g.turn.moved), foe: [f.pos, f.HP, f.F] }; });
    // Mathra has a greatsword in her own bag: the lesson lends her its own things all the same
    const page = U + (where === 'page' ? '/rules/play/' : '/app/');
    await pg.goto(page); await pg.evaluate(() => { const K = KSBDPlay; K.ui.setup.packs = { cutter: { items: [{ id: 'i1', k: 'weapon', of: 'Greatsword', n: '' }], on: ['i1'] } }; K.bag.regear(); localStorage.setItem('ksbd-play-v1', JSON.stringify(K.ui.setup)); });
    const gear = () => pg.evaluate(() => KSBDPlay.heroes.cutter.gear), own = await gear(), kept = await pg.evaluate(() => localStorage.getItem('ksbd-play-v1')); ok(/^Greatsword/.test(own), name + ' her own gear: ' + own);
    await pg.goto(U + '/404'); await pg.goto(page + '#tutorial-3'); await pg.waitForSelector('.kp-coach'); await pg.evaluate(() => { KSBDPlay.ui.setup.speed = 5; });
    ok(/^Hatchet/.test(await gear()), name + ' has the hatchet'); const first = await st(); ok(first.off === 'weapon' && first.hooked, name + ' the hook sword is Paired: ' + JSON.stringify(first));
    const said = [], at = {}; let n = 0;
    for (const t0 = Date.now(); Date.now() - t0 < 45000;) {
      const s = await st(), t = await line();
      if (t && said[said.length - 1] !== t) { said.push(t); at[t.slice(0, 12)] = await st(); if (SHOTS && wager === 'first') { await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, where + '-' + String(++n).padStart(2, '0') + '.png') }); } }
      if (await pg.evaluate(() => !document.getElementById('ksbd-play').classList.contains('kp-tut-hold'))) break; // the free part
      const next = pg.locator('[data-coach="next"]'), hi = pg.locator('.kp-tut-hi');
      if (await next.count()) { if (await line() === t) await tap(next); continue; }
      if (s.modal === 'Swap hands') {
        // only the shield will do; Back is fine, and nothing is spent
        if (!at.wrong) { at.wrong = 1; for (const o of ['Nothing', 'Back']) await tap(pg.locator('[data-mopt]', { hasText: o })); const w = await st(); ok(w.modal === 'Swap hands' && w.off === 'weapon' && !w.moved, name + ' took another answer'); }
        ok(await hi.count() === 1 && /Shield/.test(await hi.innerText()), name + ' the shield is lit'); await tap(pg.locator('[data-mopt]', { hasText: 'Shield' })); continue;
      }
      if (s.act && await hi.count()) {
        if (await pg.locator('.kp-tut-hi.kp-wset').count()) await tap(pg.locator('.kp-wset [data-wset]')[wager]());
        await tap(hi.first()).catch(async e => { if ((await st()).act) throw e; }); continue;
      }
      await pg.waitForTimeout(50);
    }
    const all = said.join('\n'), when = k => at[Object.keys(at).find(x => x.startsWith(k))] || {};
    if (name === 'app/first') console.log(all);
    for (const w of [/main weapon/, /Paired/, /from 10 to 11/, /Two-handed/, /Thrown/, /damage\. A throw/, /Gather/, /Your shield stopped it/, /back in your hand/]) ok(w.test(all), name + ' says ' + w);
    ok(!/NaN|undefined|-\d/.test(all), name + ' text');
    const sh = when('A shield giv'), th = said.findIndex(x => /damage\. A throw/.test(x)), thrown = at[said[th].slice(0, 12)], stop = when('Your shield'), back = when('The hatchet ');
    ok(sh.off === 'shield' && !sh.hooked && sh.Def === first.Def + 1, name + ' the shield is up: ' + JSON.stringify(sh));
    ok(thrown.flung === thrown.foe[0] && thrown.tags === 'Unarmed' && thrown.foe[1] === 30 - parseInt(said[th]), name + ' thrown: ' + JSON.stringify(thrown));
    ok(stop.HP === stop.max && stop.flung !== null, name + ' the Strike misses: ' + JSON.stringify(stop));
    // the coach's sum is the fight's: one short of her Defense
    const log = await pg.evaluate(() => KSBDPlay.state().log.map(l => l.html.replace(/<[^>]*>/g, '')).join('\n')), d = said.join('\n').match(/came to (\d+), and your Defense is (\d+)/);
    ok(d && +d[1] === +d[2] - 1 && new RegExp('\\b' + d[1] + '\\b[^\\n]*\\b' + d[2] + '\\b').test(log), name + ' the sum, in the log: ' + (d && d[0]) + '\n' + log);
    ok(back.flung === null && back.tags !== 'Unarmed' && back.round === 2 && back.foe[1] > 0, name + ' picked up: ' + JSON.stringify(back));
    // play on until it ends: in round 3 she swaps back to the hook sword, as the coach suggests
    let swapped = false;
    for (let i = 0; i < 300 && !(await st()).over; i++) {
      const s = await st();
      if (s.modal) { await pg.locator('.kp-mopt').first().click(); continue; }
      if (!s.act) { await pg.waitForTimeout(50); continue; }
      const t = await line(); ok(t && !/NaN|undefined/.test(t), name + ' free text');
      if (/Swap hands/.test(t) && !swapped) {
        swapped = true; await pg.locator('.kp-tile[data-act="Swap hands"]').click(); await pg.locator('[data-go]').first().click(); await pg.locator('[data-mopt]', { hasText: 'Hook sword' }).click(); await pg.waitForTimeout(60);
        const w = await st(); ok(w.off === 'weapon' && w.hooked && w.Def === first.Def, name + ' the hook sword is back: ' + JSON.stringify(w)); ok(await pg.locator('.kp-tile[data-act="Hook"]').count() === 1, name + ' Hook is there'); continue;
      }
      const did = await pg.evaluate(() => { const o = [...document.querySelectorAll('.kp-tile[data-act]')].filter(x => !x.getAttribute('aria-disabled')).map(x => x.dataset.act); return ['Strike', 'Press', 'Guard Up', 'Gather'].find(x => o.includes(x)) || ''; });
      if (!did) { await pg.locator('[data-cmd="end"]').first().click(); continue; }
      await pg.locator('.kp-tile[data-act="' + did + '"]').first().click(); await pg.locator('[data-go]').first().click(); await pg.waitForTimeout(30);
    }
    const s = await st(); ok(s.over, name + ' ends'); console.log(name, s.over, 'round', s.round, swapped ? 'swapped back' : '');
    ok(await pg.evaluate(() => localStorage.getItem('ksbd-play-hands-v1')) === '1' && await pg.evaluate(() => localStorage.getItem('ksbd-play-smarter-v1')) === null, name + ' only this one is ticked off');
    ok(await pg.evaluate(() => localStorage.getItem('ksbd-play-v1')) === kept, name + ' nothing saved');
    if (SHOTS && wager === 'first') await pg.screenshot({ path: path.join(SHOTS, where + '-end.png') });
    await pg.locator('.kp-coach [data-cmd="setup"]').click(); ok(await pg.evaluate(() => !KSBDPlay.tut.on) && await gear() === own, name + ' her own gear is back: ' + await gear());
    if (where === 'page') { const q = await pg.locator('.kp-invite').innerText(); ok(/Play the tutorial/.test(q), name + ' invites to the first lesson: ' + q); await pg.evaluate(() => { localStorage['ksbd-play-tutorial-v1'] = localStorage['ksbd-play-smarter-v1'] = '1'; localStorage.removeItem('ksbd-play-hands-v1'); }); await pg.goto(U + '/404'); await pg.goto(page); await pg.waitForSelector('.kp-invite'); ok(/Ready for more\? What you hold/.test(await pg.locator('.kp-invite').innerText()), name + ' then to this one'); }
    await pg.context().close();
  };
  await Promise.all([play('app', 'first'), play('app', 'last'), play('page', 'first'), play('desk', 'last')].map(x => x.catch(e => ok(false, e.stack))));
  console.log(bad ? bad + ' failed' : 'all good'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
