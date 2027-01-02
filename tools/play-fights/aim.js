// Pick an action, then tap who or where it's for: foes, allies and zones, with the wager
// set beforehand, on the 3D map, the flat map, a phone and the rules page.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/aim.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const phone = Object.assign({}, devices['iPhone 14']); delete phone.defaultBrowserType;
const kinds = [['3d', { viewport: { width: 1440, height: 900 } }, 'on', '/app/'], ['flat', { viewport: { width: 1440, height: 900 } }, 'off', '/app/'], ['phone', phone, 'off', '/app/'], ['page', { viewport: { width: 1200, height: 1400 } }, 'off', '/rules/play/']];

async function run(b, [name, opt, d3, url]) {
  const p = await (await b.newContext(opt)).newPage(), errs = [], touch = name === 'phone';
  p.on('pageerror', e => errs.push(e.stack));
  await p.addInitScript(d => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', d); }, d3);
  await p.goto('http://localhost:' + srv.address().port + url);
  const hit = async (x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
  const press = async l => { if (touch) await l.tap(); else await l.click(); };
  // a fight with `who` acting, foes put where `at` says: 0 beside them, 1 a band off
  const start = async (who, flame, at, extra) => {
    await p.evaluate(([who, extra]) => { KSBDPlay.setup(Object.assign({ party: Object.assign({ monk: 'me' }, { [who]: 'me' }), enc: 'bridge', ask: false, speed: 0, confirm: true, hideFoes: false }, extra)); }, [who, extra || {}]);
    await p.waitForFunction(who => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === who) || w.ready[0]); return w && w.kind === 'act' && !g.busy; }, who, { timeout: 60000 });
    await p.evaluate(([flame, at]) => {
      const g = KSBDPlay.state(), u = g.waiting.u, D = g.enc.D, fs = g.units.filter(x => x.side === 'foe'); u.F = flame; u.HP = u.maxHP = 90; u.hit = 60;
      const mid = g.enc.Z.findIndex(z => z.name === 'Mid deck' || z.name === 'Killing floor'), used = {}; g.units.forEach(x => { if (x.side === 'pc') x.pos = mid; });
      fs.forEach((f, i) => { const d = at[i] === undefined ? 3 : at[i]; f.HP = f.maxHP = 200; if (f.kind === 'mob') { f.bodies = f.startBodies = 9; } f.intReady = false; const z = D[mid].findIndex((n, j) => n === d && !used[j]); if (d) used[z] = 1; f.pos = z; });
      window.F = fs; KSBDPlay.ui.sel = fs[0].id; KSBDPlay._t.render();
    }, [flame, at]);
    if (name === '3d') { await p.waitForFunction(() => KSBDPlay.d3.now); await p.waitForTimeout(700); }
  };
  const tile = id => p.locator('.kp-tile[data-act="' + id + '"]').first();
  const st = () => p.evaluate(() => { const g = KSBDPlay.state(), t = g.turn, u = t && t.u, ui = KSBDPlay.ui; return { F: u && u.F, pos: u && u.pos, struck: !!(t && t.struck), pressed: !!(t && t.pressed), acts: t && t.acts, pend: ui.pending && ui.pending.id, wager: ui.pending && ui.pending.wager, sel: ui.sel, foes: F.map(f => f.id), log: g.log.slice(-6).map(l => l.html.replace(/<[^>]+>/g, '')).join(' | ') }; });
  const still = () => p.waitForFunction(() => !KSBDPlay.state().busy).then(() => p.waitForTimeout(name === '3d' ? 500 : 120));
  // tap a token where the pointer really lands on it
  const tok = async id => {
    const at = () => p.evaluate(id => { const r = document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"] :is(.kp-body3, .kp-av)').getBoundingClientRect(); for (const [fx, fy] of [[.5, .5], [.5, .3], [.3, .5], [.7, .5], [.5, .8], [.2, .2], [.8, .2]]) { const x = r.left + r.width * fx, y = r.top + r.height * fy, e = document.elementFromPoint(x, y), t = e && e.closest('[data-unit]'); if (t && t.dataset.unit === id) return [x, y]; } return null; }, id);
    let q = await at();
    if (!q && name !== '3d') { await p.evaluate(id => document.querySelector('.kp-board .kp-tok[data-unit="' + id + '"]').scrollIntoView({ block: innerWidth < 600 ? 'nearest' : 'center', inline: 'nearest' }), id); q = await at(); }
    A.ok(q, name + ': nowhere to tap ' + id); await hit(...q); await still();
  };
  const ground = async c => {
    if (name === 'page') await p.locator('.kp-board').scrollIntoViewIfNeeded();
    const q = await p.evaluate(c => { const h = document.querySelector('.kp-board .kp-col[data-col="' + c + '"] .kp-hexp'), r = h.getBoundingClientRect(); const at = []; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) at.push([i / 12, j / 12]); at.sort((a, b) => Math.hypot(a[0] - .5, a[1] - .5) - Math.hypot(b[0] - .5, b[1] - .5)); for (const [i, j] of at) { const x = r.left + r.width * i, y = r.top + r.height * j; if (document.elementFromPoint(x, y) === h) return [x, y]; } return null; }, c);
    A.ok(q, name + ': no bare ground in ' + c); await hit(...q); await still();
  };
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '-' + n + '.png') }); };
  const ok = (c, m, s) => A.ok(c, name + ': ' + m + ' ' + JSON.stringify(s));
  let s;

  // ---- a Strike goes in on the foe you tap, with the wager you set
  await start('cutter', 7, [0, 0]); await press(tile('Strike')); s = await st(); ok(s.pend === 'Strike' && s.wager === 3 && !s.struck, 'it opens at the least that will do', s);
  await shot('strike');
  ok(await p.evaluate(() => [...document.querySelectorAll('.kp-aimline')].some(e => e.offsetParent)), 'the card says to tap a foe', s);
  if (url === '/app/' && !touch) ok(await p.evaluate(() => { const r = document.querySelector('.kpa-aim').getBoundingClientRect(); return !!document.elementFromPoint(r.left + 20, r.top + 10).closest('.kpa-aim'); }), 'and so does the map', s);
  if (touch) ok(await p.evaluate(() => { const r = document.querySelector('.kp-wset').getBoundingClientRect(), c = document.querySelector('.kpa-pend').getBoundingClientRect(); return r.bottom <= c.bottom; }), 'the amounts show without scrolling', s);
  await press(p.locator('.kp-wset [data-wset="4"]')); s = await st(); ok(!s.struck && s.wager === 4, 'an amount only sets it', s);
  await tok(s.foes[1]); s = await st(); ok(s.struck && !s.pend && s.sel === s.foes[1] && /wager(ing|s)? 4|4 Flame/i.test(s.log), 'the Strike', s);

  // ---- Wide Arc asks for no one: it marks everyone at Close, no one a band off, and hits them all
  const arm = (key, n, on) => p.evaluate(([key, n, on]) => { const h = KSBDPlay.heroes[key]; h.custom = on; if (on) { h.loadout.push(n); h.atags = ['Bladed']; } else { h.loadout.pop(); delete h.atags; } }, [key, n, on]); // Wide Arc needs a blade
  const wide = async (n, flame) => {
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'hollows' })); await arm('cutter', n, true);
    await start('cutter', flame, [0, 0, 1], { party: { cutter: 'me', monk: 'me' }, enc: 'hollows' }); await arm('cutter', n, false);
    await p.evaluate(() => { const u = KSBDPlay.state().waiting.u; u.reach = 1; KSBDPlay.ui.sel = F[2].id; KSBDPlay._t.render(); });
  };
  const marks = () => p.evaluate(() => F.slice(0, 3).map(f => ((document.querySelector('.kp-board .kp-tok[data-unit="' + f.id + '"] .kp-utag') || {}).textContent || '')));
  const lit = () => p.evaluate(() => F.slice(0, 3).map(f => !!document.querySelector('.kp-board .kp-tok.kp-tgtable[data-unit="' + f.id + '"]')));
  const rolled = n => p.evaluate(n => { const l = KSBDPlay.state().log.map(x => x.html.replace(/<[^>]+>/g, '')); return F.slice(0, 3).map(f => l.filter(x => x.includes('uses ' + n + ' on ' + f.name + ',')).length); }, n);
  await wide('Wide Arc', 7); await press(tile('Wide Arc')); await p.waitForTimeout(200); await shot('sweep');
  let m = await marks(); ok(/%/.test(m[0]) && /%/.test(m[1]) && !m[2], 'who a sweep will hit', m);
  A.deepEqual(await lit(), [true, true, false], name + ': lit');
  ok(/on both foes/.test(await p.locator('.kp-pending [data-go]').first().textContent()), 'the button is for everyone'); s = await st(); ok(s.sel !== s.foes[2], 'not the one a band off', s);
  // the card counts the half, for the one with the lowest Guard: a mob takes twice what the elite does
  const says = async i => { await p.evaluate(i => { F.forEach((f, j) => { f.guard = j === i ? 1 : 3; }); KSBDPlay._t.render(); }, i); return +(await p.locator('.kp-wset [data-wset="6"] small').first().evaluate(e => e.textContent)).replace(/^.*–|[^\d]+$/g, '').trim(); };
  const mob = await says(0), one = await says(1); ok(one === Math.ceil(mob / 2) || mob - one > 4, 'half to one foe, full to a mob', [one, mob]);
  await tok(s.foes[2]); s = await st(); ok(!s.struck && s.pend === 'Wide Arc', 'not by a tap on one it misses', s);
  await press(p.locator('.kp-wset [data-wset="4"]')); await tok(s.foes[0]); s = await st(); ok(s.struck && !s.pend, 'a tap on any of them goes', s);
  A.deepEqual(await rolled('Wide Arc'), [1, 1, 0], name + ': it goes for both, and only them');
  await wide('Wide Arc', 7); await press(tile('Wide Arc')); await press(p.locator('.kp-pending [data-go]').first()); await still(); A.deepEqual(await rolled('Wide Arc'), [1, 1, 0], name + ': and so does the button');
  // a Press at everyone, and a gambit whose one roll is for everyone
  await wide('Rain of Heels', 2); await press(tile('Rain of Heels')); m = await marks(); ok(m[0] === 'caught' && m[1] === 'caught' && !m[2], 'a Press at everyone', m);
  await press(p.locator('.kp-pending [data-go]').first()); await still(); s = await st(); ok(s.pressed && s.F >= 4, 'Presses', s);
  await wide('Dazzle', 3); await press(tile('Dazzle')); m = await marks(); ok(m.filter(x => /%/.test(x)).length === 1 && m.filter(x => x === 'caught').length === 1, 'a gambit at everyone', m); await shot('dazzle');
  ok(/One roll/.test(await p.locator('.kp-pending').textContent()), 'says it rolls once');
  // a wave still asks: you choose which band
  await wide('Cleaving Line', 7); await press(tile('Cleaving Line')); ok(/a lit foe/.test(await p.locator('.kp-aimline').first().textContent()), 'a wave still asks');

  // ---- a plain action too, and the targeted foe being out of reach doesn't grey it out
  await start('cutter', 2, [2, 0]); ok(!await tile('Press').getAttribute('aria-disabled'), 'Press is open'); await press(tile('Press')); s = await st(); ok(s.pend === 'Press' && !s.pressed && s.sel === s.foes[1], 'it aims', s);
  await tok(s.foes[0]); s = await st(); ok(!s.pressed && s.pend === 'Press', 'not on one out of reach', s);
  const was = s.pos; await tok(s.foes[1]); s = await st(); ok(s.pressed && s.pos === was, 'the Press', s);

  // ---- a tap that would change the wager only shows the new one
  await start('cutter', 7, [0, 0]); await p.evaluate(() => { F[1].guard = 6; KSBDPlay._t.render(); }); await press(tile('Strike')); await press(p.locator('.kp-wset [data-wset="3"]'));
  s = await st(); await tok(s.foes[1]); s = await st(); ok(!s.struck && s.wager === 6 && s.sel === s.foes[1], 'it asks for 6', s); ok(/now 6/.test(await p.locator('.kp-aimnote').first().textContent()), 'and says so', s);
  await tok(s.foes[1]); s = await st(); ok(s.struck, 'then it goes', s);

  // ---- the ground under a lone lit foe is the foe; the rest of the map doesn't walk you off
  await start('cutter', 7, [1], { party: { cutter: 'me' }, mode: 'solo' }); await p.evaluate(() => { const u = KSBDPlay.state().waiting.u; u.reach = 1; KSBDPlay._t.render(); });
  await press(tile('Strike')); s = await st(); ok(await p.locator('.kp-col.kp-reach').count() === 0, 'zones to walk to are put away', s);
  const fz = await p.evaluate(() => F[0].pos), pos = s.pos; await ground(fz); s = await st(); ok(s.struck && s.pos === pos, 'the ground', s);
  if (!touch) { await start('cutter', 7, [0, 0]); await press(tile('Strike')); await p.keyboard.press('Escape'); s = await st(); ok(!s.pend && await p.locator('.kp-col.kp-reach').count() > 0, 'Esc puts it away', s); }

  // ---- with the preview turned off it still asks who
  await start('cutter', 2, [0, 0], { confirm: false }); await press(tile('Press')); s = await st(); ok(!s.pressed && s.pend === 'Press', 'it asks who', s); await tok(s.foes[1]); ok((await st()).pressed, 'then Presses');
  await start('cutter', 2, [0, 0], { confirm: false }); await press(tile('Gather')); await still(); s = await st(); ok(s.F === 3 && !s.pend, 'Gather needs no one', s);

  // ---- an ally
  await start('cutter', 5, [2, 2]); await p.evaluate(() => KSBDPlay._t.render());
  await p.evaluate(() => { const h = KSBDPlay.heroes.monk; h.custom = true; h.loadout.push('Mirage'); }); // a hero of your own, with Mirage, which hides an ally
  await start('monk', 5, [2, 2], { party: { cutter: 'me', monk: 'me' } });
  await p.evaluate(() => { const h = KSBDPlay.heroes.monk; h.custom = false; h.loadout.pop(); });
  s = await st(); const pal = await p.evaluate(() => { const g = KSBDPlay.state(), x = g.units.find(u => u.key === 'cutter'); return x.id; });
  await press(tile('Mirage')); await shot('ally'); ok(await p.locator('.kp-board .kp-tok.kp-pc.kp-tgtable').count() > 0, 'allies light up', s); await tok(pal); s = await st();
  ok(!s.pend && await p.evaluate(id => KSBDPlay.state().units.find(u => u.id === id).st.Concealed, pal), 'the ally', s);

  // ---- a zone
  await start('white', 5, [2, 2]); await p.evaluate(() => { const u = KSBDPlay.state().waiting.u; u.will = 2; KSBDPlay._t.render(); });
  await press(tile('Divided Self')); s = await st(); ok(s.pend === 'Divided Self', 'it asks where', s); await shot('zone');
  const z = await p.evaluate(() => +[...document.querySelectorAll('.kp-col.kp-zpick')].find(e => !e.querySelector('.kp-tok') && (r => innerWidth > 600 || r.top > 110 && r.bottom < document.querySelector('.kpa-pend').getBoundingClientRect().top + 20)(e.getBoundingClientRect()) && KSBDPlay.state().enc.D[KSBDPlay.state().waiting.u.pos][+e.dataset.col] === 1).dataset.col);
  await ground(z); s = await st(); ok(!s.pend && s.pos === z, 'the zone ' + z, s);

  // ---- Perfect Counter: no foe to pick, only how much Flame
  await start('cutter', 7, [1, 0]); await p.evaluate(() => { const u = KSBDPlay.state().waiting.u; u.sig = 'Perfect Counter'; u.halo = 6; KSBDPlay._t.render(); });
  await press(tile('Signature')); await press(p.locator('.kp-pending [data-wset="4"]').first()); await shot('counter');
  await press(p.locator('.kp-pending [data-go]').first()); await still();
  s = await p.evaluate(() => { const u = KSBDPlay.state().units.find(x => x.key === 'cutter'); return { F: u.F, w: u.counterW, chip: /Perfect Counter 4/.test(document.body.textContent), log: /by hand/.test(KSBDPlay.state().log.map(l => l.html).join()) }; });
  ok(s.F === 3 && s.w === 4 && s.chip && !s.log, 'the wager you chose', s);

  // ---- running the foes: the same
  if (!touch) {
    await p.evaluate(() => { KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'bridge', ask: false, speed: 0, confirm: true, gm: 'host' }); });
    const foe = await p.evaluate(async () => { const g = KSBDPlay.state(); for (let i = 0; i < 400; i++) { const w = g.waiting; if (w && w.kind === 'foe') { break; } if (w && w.kind === 'choose') w.resolve(w.ready[0]); else if (w && w.kind === 'act') { const e = document.querySelector('[data-cmd="end"]'); if (e) e.click(); } await new Promise(r => setTimeout(r, 25)); } return g.waiting && g.waiting.kind; });
    A.equal(foe, 'foe', name + ': no one to run');
    await still(); const t = p.locator('.kp-tile[data-gmo]:not([aria-disabled])').filter({ hasText: /Press/ }).first();
    if (await t.count()) { await t.click(); await shot('gm'); const id = await p.evaluate(() => (document.querySelector('.kp-board .kp-tok.kp-tgtable') || { dataset: {} }).dataset.unit); ok(id, 'heroes light up'); await tok(id); ok(await p.evaluate(() => { const t = KSBDPlay.state().turn; return !KSBDPlay.ui.gm && (!t || t.pressed || t.acts < 2); }), 'the foe acts on the one tapped'); console.log('  ' + name + ': foes too'); }
  }
  A.deepEqual(errs, [], name); console.log('ok: ' + name); await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), only = process.env.ONLY; let bad = 0;
  await Promise.all(kinds.filter(k => !only || k[0] === only).map(k => run(b, k).catch(e => { bad++; console.log('FAIL ' + k[0] + ': ' + e.stack.split('\n').slice(0, 9).join('\n')); })));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
