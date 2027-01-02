// A tap on a Hunter's beast or a Boss's crew turns the controls to them, wherever on the picture it lands.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/minions.js /tmp/site [screenshot folder]   (ONLY=3d|flat|phone|phone3d|page)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
const phone = Object.assign({}, devices['iPhone 14']); delete phone.defaultBrowserType;
const wide = { viewport: { width: 1440, height: 900 } };
const kinds = [['3d', wide, 'on', '/app/'], ['flat', wide, 'off', '/app/'], ['phone', phone, 'off', '/app/'], ['phone3d', phone, 'on', '/app/'], ['page', { viewport: { width: 1200, height: 1400 } }, 'off', '/rules/play/']];
async function run(b, [name, opt, d3, url]) {
  const p = await (await b.newContext(opt)).newPage(), three = d3 === 'on', touch = /phone/.test(name); p.errs = []; p.on('pageerror', e => p.errs.push(e.stack));
  await p.addInitScript(d => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', d); }, d3);
  await p.goto('http://localhost:' + srv.address().port + url);
  const calm = async () => { await p.waitForFunction(() => !KSBDPlay.state().busy); await p.waitForTimeout(three ? 600 : 150); };
  const start = async key => {
    await p.evaluate(key => KSBDPlay.setup({ party: { [key]: 'me', cutter: 'me' }, mode: 'party', enc: 'bridge', ask: false, speed: 0, confirm: true, hideFoes: false }), key);
    await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && g.waiting && g.waiting.kind === 'choose'; }, null, { timeout: 60000 });
    if (three && touch && !await p.evaluate(() => KSBDPlay.d3.now)) await p.locator('[data-d3="on"]').tap();
    if (three) await p.waitForFunction(() => KSBDPlay.d3.now, null, { timeout: 60000 }); await p.waitForTimeout(three ? 1500 : 200);
  };
  const st = () => p.evaluate(() => { const g = KSBDPlay.state(), t = g.turn || {}, h = g.units.find(x => x.pet), pick = s => [...document.querySelectorAll(s)];
    return { kind: g.waiting && g.waiting.kind, who: t.u && (t.u.crew ? 'crew' : t.u.key), pos: t.u && t.u.pos, moved: !!t.moved, acts: t.acts, pressed: (t.used || {})['Beast Press'], pet: h && h.pet.c, hunter: h && h.pos, on: pick('[data-petto="pet"][aria-pressed="true"]').length > 0, tiles: [...new Set(pick('.kp-tile[data-act]').map(e => e.dataset.act))], lit: pick('.kp-board .kp-col.kp-zpick').map(e => +e.dataset.col), walk: pick('.kp-board .kp-col.kp-reach').length }; });
  const tapAt = async q => { if (touch) await p.touchscreen.tap(...q); else await p.mouse.click(...q); await calm(); };
  // every spot of a token's picture that would answer, by how far from the middle it is
  const spot = async (sel, fx, fy) => {
    if (!three) await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center', inline: 'center' }), sel);
    return p.evaluate(([s, fx, fy]) => { const r = document.querySelector(s + ' :is(.kp-body3, .kp-av)').getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, [sel, fx, fy]);
  };
  const tap = async (sel, fx = .5, fy = .6) => tapAt(await spot(sel, fx, fy));
  const crewId = () => p.evaluate(() => KSBDPlay.state().units.find(x => x.crew).id), tok = id => '.kp-board .kp-tok[data-unit="' + id + '"]', PET = '.kp-board .kp-pet';
  const ok = (c, m, s) => A.ok(c, name + ': ' + m + ' ' + JSON.stringify(s));
  let s;

  // ---- choosing who goes: the beast starts its Hunter's turn
  await start('hunter'); const hid = await p.evaluate(() => KSBDPlay.state().units.find(x => x.pet).id);
  await tap(PET); s = await st(); ok(s.kind === 'act' && s.who === 'hunter' && s.on, 'the beast first', s);
  ok(s.tiles.length && s.tiles.every(t => /Beast|Bring It Down|Drive the Prey|Harry/.test(t)) && !s.walk && s.lit.length, 'only what the beast does', s);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'beast-' + name + '.png') });

  // ---- a lit hex sends it, and its Hunter stays
  const from = s.hunter, was = s.pet, to = s.lit[0];
  if (three) await p.evaluate(z => document.querySelector('.kp-board .kp-col[data-col="' + z + '"] .kp-hexp').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 1, clientY: 1 })), to);
  else await p.evaluate(z => document.querySelector('.kp-board .kp-col[data-col="' + z + '"] .kp-hexp').dispatchEvent(new MouseEvent('click', { bubbles: true })), to);
  await calm(); s = await st(); ok(s.pet === to && s.hunter === from && s.on && !s.lit.length && !s.moved && s.acts === 2, 'it runs', s);
  await p.evaluate(() => document.querySelector('[data-cmd="undo"]').click()); await calm(); s = await st(); ok(s.pet === was && s.lit.length, 'Undo', s);

  // ---- its Press on a foe beside it, then back to the Hunter, who can still walk
  await p.evaluate(() => { const g = KSBDPlay.state(), u = g.units.find(x => x.pet), f = g.units.find(x => x.side === 'foe' && x.kind !== 'mob'); f.HP = f.maxHP = 200; u.pet.c = f.pos; KSBDPlay._t.render(); }); await calm();
  await p.evaluate(() => document.querySelector('.kp-tile[data-act="Beast Press"]').click()); await calm(); await p.evaluate(() => { const g = KSBDPlay.state(); document.querySelector('.kp-board .kp-tok.kp-tgtable').click(); }); await calm();
  s = await st(); ok(s.pressed && s.acts === 1 && s.on, 'Beast Press', s);
  await tap(tok(hid)); s = await st(); ok(!s.on && s.walk && s.tiles.includes('Strike') && !s.lit.length, 'back to the Hunter', s);
  await p.locator('[data-petto="pet"]:visible').first().click(); await calm(); s = await st(); ok(s.on, 'the button does the same', s);

  // ---- the crew, first while choosing and then from the Boss, out to the edges of the group and on its name
  await start('boss'); await tap(tok(await crewId())); s = await st(); ok(s.kind === 'act' && s.who === 'crew', 'the crew first', s);
  if (three) {
    const id = await crewId(), boss = await p.evaluate(() => KSBDPlay.state().turn.lead);
    // alone in their hexes, so nobody stands in front
    await p.evaluate(() => { const g = KSBDPlay.state(); g.units.find(x => x.crew).pos = 3; g.units.filter(x => x.side === 'pc' && !x.crew).forEach(x => { x.pos = 0; }); KSBDPlay._t.render(); }); await calm();
    for (const [fx, fy] of [[-.35, .7], [1.35, .7], [.5, .5]]) {
      await p.evaluate(b => document.querySelector('[data-gang="' + b + '"]').click(), boss); await calm(); s = await st(); ok(s.who === 'boss', 'the Boss again', s);
      await tap(tok(id), fx, fy); s = await st(); ok(s.who === 'crew' && !s.moved, 'the crew at ' + fx, s);
    }
    await p.evaluate(b => document.querySelector('[data-gang="' + b + '"]').click(), boss); await calm();
    await tapAt(await p.evaluate(q => { const r = document.querySelector(q + ' .kp-tn').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, tok(id))); s = await st(); ok(s.who === 'crew', 'its name', s);
  }
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'crew-' + name + '.png') });
  A.deepEqual(p.errs, [], name); console.log('ok: ' + name); await p.context().close();
}
(async () => {
  const b = await chromium.launch(), only = process.env.ONLY; let bad = 0;
  await Promise.all(kinds.filter(k => !only || k[0] === only).map(k => run(b, k).catch(e => { bad++; console.log('FAIL ' + k[0] + ': ' + e.stack.split('\n').slice(0, 8).join('\n')); })));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
