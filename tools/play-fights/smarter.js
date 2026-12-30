// Plays the second lesson, "Fight smarter", through its coach by tapping what it lights up:
// range, cover, a Feint, Halo 3, a Shove into the cellar, then on to the end.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/smarter.js /tmp/site [shots folder]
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
    const tap = l => touch ? l.tap() : l.click();
    const st = () => pg.evaluate(() => { const g = KSBDPlay.state(), u = k => g.units.find(x => x.key === k), m = u('cutter'), t = u('tutcoat'), w = u('tutbow'); return { round: g.round, over: g.over, act: !!g.waiting && !g.busy && g.waiting.kind === 'act', modal: !!KSBDPlay.ui.modal, push: !!KSBDPlay.ui.pushPick, me: [m.pos, m.F, m.halo, m.HP], thug: [t.pos, t.HP, Object.keys(t.st)], bow: [w.pos, w.F] }; });
    await pg.goto(U + (where === 'page' ? '/rules/play/' : '/app/') + '#tutorial-2'); await pg.waitForSelector('.kp-coach'); await pg.evaluate(() => { KSBDPlay.ui.setup.speed = 5; });
    const said = [], at = {}; let n = 0;
    for (const t0 = Date.now(); Date.now() - t0 < 45000;) {
      const s = await st(), t = await pg.locator('.kp-coach p').first().innerText();
      if (t && said[said.length - 1] !== t) { said.push(t); at[t.slice(0, 12)] = await st(); if (SHOTS && wager === 'first') { await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, where + '-' + String(++n).padStart(2, '0') + '.png') }); } }
      if (await pg.evaluate(() => !document.getElementById('ksbd-play').classList.contains('kp-tut-hold'))) break; // the free part
      const next = pg.locator('[data-coach="next"]'), hi = pg.locator('.kp-tut-hi');
      if (await next.count()) { if (await pg.locator('.kp-coach p').first().innerText() === t) await tap(next); continue; } // only once it's been read
      if (s.push) {
        // only the cellar will do
        const other = pg.locator('[data-pushto]:not(.kp-tut-hi)').first(); await tap(other); ok((await st()).push, name + ' pushed the wrong way');
        await tap(pg.locator('[data-pushto].kp-tut-hi')); continue;
      }
      if (s.act && await hi.count()) {
        if (await pg.locator('.kp-tut-hi.kp-wset').count()) await tap(pg.locator('.kp-wset [data-wset]')[wager]());
        await tap(hi.first()).catch(async e => { if ((await st()).act) throw e; }); continue;
      }
      await pg.waitForTimeout(50);
    }
    const all = said.join('\n'), when = k => at[Object.keys(at).find(x => x.startsWith(k))] || {};
    if (name === 'app/first') console.log(all);
    for (const w of [/crossbow reaches out to Medium, so at Long/, /light cover/, /Feint/, /thug is Exposed/, /it's now 3/, /Hair-Fine Edge/, /No shot/, /2 damage, whatever its Armor/, /lands Prone/, /Signature/]) ok(w.test(all), name + ' says ' + w);
    ok(!/NaN|undefined|-\d/.test(all), name + ' text');
    const z = await pg.evaluate(() => KSBDPlay.state().enc.zid);
    ok(when('The thug is ').thug && when('The thug is ').thug[2].includes('Exposed'), name + ' the Feint lands');
    ok(when('Spending Fla').me && when('Spending Fla').me[2] === 3, name + ' Halo 3');
    ok(when('No shot').bow && when('No shot').bow[0] === z.steps && when('No shot').me[0] === z.stall && when('No shot').me[3] === 21, name + ' the crossbowman stays put and can\'t hurt her: ' + JSON.stringify(when('No shot')));
    ok(when('Down it goes').thug && when('Down it goes').thug[0] === z.cellar && when('Down it goes').thug[2].includes('Prone'), name + ' the thug is in the cellar');
    ok(when('Down it goes').me && when('Down it goes').me[2] === 5, name + ' Halo 5');
    // play on until it ends, with the dice real
    for (let i = 0; i < 300 && !(await st()).over; i++) {
      const s = await st();
      if (s.modal || s.push) { await pg.locator('.kp-mopt').first().click(); continue; }
      if (!s.act) { await pg.waitForTimeout(50); continue; }
      ok(!/NaN|undefined/.test(await pg.locator('.kp-coach p').first().innerText()), name + ' free text');
      const did = await pg.evaluate(() => { const o = [...document.querySelectorAll('.kp-tile[data-act]')].filter(x => !x.getAttribute('aria-disabled')).map(x => x.dataset.act), g = KSBDPlay.state();
        const a = ['Signature', 'Strike', 'Press', 'Guard Up', 'Gather'].find(x => o.includes(x)), near = g.units.some(f => f.side === 'foe' && f.HP > 0 && !f.gone && f.pos === g.waiting.u.pos);
        if (!near) { const f = g.units.find(f => f.side === 'foe' && f.HP > 0 && !f.gone), c = [...document.querySelectorAll('.kp-col.kp-reach')].find(x => g.enc.D[+x.dataset.col][f.pos] < g.enc.D[g.waiting.u.pos][f.pos]); if (c) { c.click(); return 'move'; } }
        return a || ''; });
      if (did === 'move') { await pg.waitForTimeout(60); continue; }
      if (!did) { await pg.locator('[data-cmd="end"]').first().click(); continue; }
      await pg.locator('.kp-tile[data-act="' + did + '"]').first().click(); await pg.locator('[data-go]').first().click(); await pg.waitForTimeout(30);
    }
    const s = await st(); ok(s.over, name + ' ends'); console.log(name, s.over, 'round', s.round);
    ok(await pg.evaluate(() => localStorage.getItem('ksbd-play-smarter-v1')) === '1', name + ' is ticked off');
    ok(await pg.evaluate(() => localStorage.getItem('ksbd-play-tutorial-v1')) === null, name + ' leaves the first lesson alone');
    await pg.locator('.kp-coach [data-cmd="setup"]').click(); ok(await pg.evaluate(() => !KSBDPlay.tut.on && !KSBDPlay.ui.setup.halo), name + ' setup is back');
    await pg.context().close();
  };
  // the coach's words open notes: by pointing, and with a finger
  const notes = async () => {
    for (const [o, touch] of [[phone, true], [desk, false]]) {
      const p = await (await b.newContext(o)).newPage(); await p.goto(U + '/app/#tutorial-2'); await p.waitForSelector('.kp-coach .kw'); await p.waitForTimeout(1500);
      const w = p.locator('.kp-coach .kw[data-kw="Halo"]'); if (touch) await w.tap(); else await w.hover();
      const t = await p.evaluate(() => { const e = document.querySelector('.kw-tip'), r = e.getBoundingClientRect(); return !e.hidden && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.innerText; });
      ok(/How brightly your power/.test(t), 'the note on Halo: ' + t); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'note-' + (touch ? 'phone' : 'desk') + '.png') });
      if (touch) { await w.tap(); ok(await p.evaluate(() => document.querySelector('.kw-tip').hidden), 'a second tap shuts the note'); }
      await p.locator('[data-coach="next"]').click(); ok(await p.evaluate(() => document.querySelector('.kw-tip').hidden), 'the note goes with its card'); await p.context().close();
    }
  };
  await Promise.all([play('app', 'first'), play('app', 'last'), play('page', 'first'), play('desk', 'last'), notes()].map(x => x.catch(e => ok(false, e.message))));
  console.log(bad ? bad + ' failed' : 'all good'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
