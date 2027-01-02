// Height: going up and down, range, falling, and all-AI fights with fliers in them.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/height.js /tmp/site [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], shots = process.argv[3];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0;
const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n + (v ? '' : ' ' + JSON.stringify(x === undefined ? v : x))); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), base = 'http://localhost:' + srv.address().port, errs = [];
  const pg = await b.newPage({ viewport: { width: 1400, height: 900 } });
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/40[34]/.test(m.text())) errs.push(m.text()); });
  await pg.goto(base + '/rules/play/');
  const r = await pg.evaluate(async () => {
    const P = window.KSBDPlay, t = P._t, o = {};
    P.setup({ party: { angel: 'ai', cutter: 'ai' }, enc: 'bridge', ask: false, speed: 0 });
    const G = P.state(); G.token = {}; await new Promise(z => setTimeout(z, 50));
    const a = G.units.find(u => u.tpl === 'angel'), c = G.units.find(u => u.tpl === 'cutter'), f = G.units.find(u => u.side === 'foe' && u.kind !== 'mob');
    const turn = (u) => { G.over = null; G.units.forEach(x => { x.st = {}; delete x.alt; x.HP = x.maxHP; x.F = 0; }); G.turn = t.newTurnCtx(u, 2); };
    const safe = G.enc.Z.filter(z => !z.feats.length && z.links.length).map(z => z.i);
    a.pos = f.pos = c.pos = safe[0]; a.form = 'Resplendent Soul'; a.shown = 0;
    turn(a); o.noFly = t.liftInfo(a, 1), o.flies0 = t.flies(a), o.cutter = t.flies(c);
    o.showCut = t.action('Fly up').show(c);
    a.shown = 1; turn(a); o.flies1 = t.flies(a);
    o.first = await t.lift(a, 1); o.band1 = t.band(a, f); o.moved = G.turn.moved; o.acts1 = G.turn.acts;
    o.second = await t.lift(a, 1); o.band2 = t.band(a, f); o.acts2 = G.turn.acts; o.third = t.liftInfo(a, 1).why;
    // across and up: the larger counts
    const link = G.enc.Z[safe[0]].links[0]; f.pos = link; o.diag = t.band(a, f); a.alt = 1; o.diag1 = t.band(a, f); f.pos = safe[0];
    // high ground, and a swoop that keeps it
    turn(a); a.alt = 1; o.boon = t.boons(a, f, 'strike', { preview: true }).why; o.boonBack = t.boons(f, a, 'strike', { preview: true }).why;
    a.F = 9; f.HP = f.maxHP = 99; await t.strike(a, f, 5, {}); o.swoop = [a.alt || 0, G.log.some(l => /swoops down/.test(l.html)), G.log.filter(l => /high ground/.test(l.html)).length > 0]; o.noUp = t.liftInfo(a, 1).why;
    // falls
    const drop = async (n, st) => { turn(a); a.alt = n; t.setStatus(a, st, 1, f); return [a.alt || 0, a.maxHP - a.HP, !!a.st.Prone]; };
    a.perks = []; // no Iron Will to shrug the first one off
    a.vig = 0; o.prone = await drop(1, 'Prone'); o.stun = await drop(2, 'Stunned');
    turn(a); a.alt = 2; a.shown = 0; t.fallCheck(); o.fold = [a.alt || 0, a.maxHP - a.HP]; a.shown = 1;
    // out of a sword's reach, until it swoops onto a readied Press
    turn(c); a.alt = 0; f.def = Object.assign({}, f.def, { fx: Object.assign({}, f.def.fx, { flies: 1 }) }); f.alt = 2; c.F = 4;
    P.ui.sel = f.id; o.reachUp = t.action('Strike').avail(c, f);
    await t.action('Ready').run(c, f, {}); G.turn = t.newTurnCtx(f, 2); await t.press(f, c); o.ready = [f.alt || 0, G.log.some(l => /was ready for/.test(l.html))]; G.turn = t.newTurnCtx(c, 2);
    // hazards don't touch someone in the air
    turn(a); const hz = G.enc.Z.find(z => z.feats.some(q => q.type === 'hazard')); if (hz) { a.pos = hz.i; a.alt = 1; t.endTurn(a); o.haz = a.maxHP - a.HP; }
    // a foe that flies and shoots stays down, whoever runs it; one that was up in an old save comes down
    const reach = f.reach; f.alt = 0; f.reach = 2; G.turn = t.newTurnCtx(f, 2); o.shootUp = [t.liftInfo(f, 1).why, t.gmChoices(f, G.turn, null, () => false).opts.filter(x => x.id === 'Fly up').every(x => x.off)];
    await t.aiLevel(f, a); o.shootUp.push(f.alt || 0); f.alt = 1; G.turn = t.newTurnCtx(f, 2); await t.aiLevel(f, a); o.shootUp.push(f.alt || 0); f.reach = reach;
    // GM-run foe choices
    G.turn = t.newTurnCtx(f, 2); f.alt = 1; a.pos = safe[0]; a.alt = 0; f.st = {}; o.gm = t.gmChoices(f, G.turn, null, () => false).opts.filter(x => /Fly/.test(x.id)).map(x => [x.id, x.off]);
    // newer pieces: a trap on the ground, a savage miss, a step out of nowhere, a head's bite
    const pin = x => ({ by: c.id, z: link, name: 'Test trap', st: ['Immobile'], dmg: 0, hold: true });
    turn(a); f.pos = link; f.alt = 1; G.traps = [pin()]; t.zoneEnter(f, safe[0], link); o.trapAir = [!!f.st.Immobile, G.traps.length];
    delete f.alt; t.zoneEnter(f, safe[0], link); o.trapGround = [!!f.st.Immobile, G.traps.length]; G.traps = []; f.st = {};
    const claw = async up => { turn(c); G.units.forEach(x => { if (x !== c && x !== a) x.pos = link; }); c.pos = a.pos = safe[0]; a.alt = up; c.swings = [{ hit: false, at: [f.id], savage: true }]; await t.claws(c); return [a.maxHP - a.HP > 0 || false, c.maxHP - c.HP > 0]; };
    o.clawUp = await claw(1); o.clawDown = await claw(0);
    turn(c); f.pos = link; f.alt = 2; f.HP = f.maxHP = 200; c.pos = safe[0]; c.F = 6; const was = c.has['The Thirteenth School']; c.has['The Thirteenth School'] = 1;
    await t.action('The Thirteenth School').run(c, f, {}); o.school = [c.pos === link, c.alt, t.band(c, f)]; if (!was) delete c.has['The Thirteenth School'];
    t.fallCheck(); o.schoolFell = [c.alt || 0, !!c.st.Prone];
    const bite = async up => { turn(a); G.turn = null; c.custom = true; c.st = {}; c.down = true; c.form = 'Studded Skull'; c.HP = 0; c.ctrl = 'ai'; c.pos = f.pos = link; f.alt = up; G.units.forEach(x => { if (x !== c && x !== f) x.pos = safe[0]; }); const n = G.log.length; await t.headsAct(G.token); c.down = false; return JSON.stringify(G.log.slice(n)).includes('Teeth') || f.HP < f.maxHP; };
    o.just = (c.down = true, t.justHead(Object.assign(c, { form: 'Studded Skull', custom: true }))); c.down = false;
    o.biteUp = await bite(1); f.HP = f.maxHP; o.biteDown = await bite(0);
    G.turn = null; return o;
  });
  ok('no wings showing: no flying, and never for Mathra', !r.flies0 && !r.cutter && !r.showCut && r.flies1);
  ok('one up is Short, for the free move', r.first && r.band1 === 1 && r.moved && r.acts1 === 2, r);
  ok('two up is Medium, for a Sprint', r.second && r.band2 === 2 && r.acts2 === 1, r);
  ok('then the movement is spent', /Sprint/.test(r.third), r.third);
  ok('diagonal range is the larger', r.diag === 2 && r.diag1 === 1, [r.diag, r.diag1]);
  ok('high ground from above, not from below', r.boon.includes('high ground') && !r.boonBack.includes('high ground'), [r.boon, r.boonBack]);
  ok('a swoop lands, with the high ground', r.swoop.every((v, i) => i ? v : v === 0), r.swoop); ok('no going up after an attack', /attacked/.test(r.noUp), r.noUp);
  ok('Prone: falls 1, 2 damage', '' + r.prone === '0,2,true', r.prone); ok('Stunned: falls 2, 4 damage', '' + r.stun === '0,4,true', r.stun);
  ok('folding the wings in the air: falls', '' + r.fold === '0,4', r.fold);
  ok('a sword can\'t reach up', r.reachUp === 'out of reach', r.reachUp);
  ok('a swoop meets a readied Press', '' + r.ready === '0,true', r.ready);
  ok('hazards don\'t reach the air', !r.haz, r.haz); ok('a foe you run can go up and down', r.gm.length === 2, r.gm);
  ok('a foe that shoots stays on the ground', /shoot/.test(r.shootUp[0]) && r.shootUp[1] && r.shootUp[2] === 0 && r.shootUp[3] === 0, r.shootUp);
  ok('a trap on the ground: not for someone overhead', '' + r.trapAir === 'false,1' && '' + r.trapGround === 'true,0', [r.trapAir, r.trapGround]);
  ok('a savage miss can\'t catch a friend overhead', '' + r.clawUp === 'false,true' && '' + r.clawDown === 'true,false', [r.clawUp, r.clawDown]);
  ok('The Thirteenth School beside a flyer, then the drop', '' + r.school === 'true,2,0' && '' + r.schoolFell === '0,true', [r.school, r.schoolFell]);
  ok('a head on the ground can\'t bite a flyer', r.just && !r.biteUp && r.biteDown, [r.just, r.biteUp, r.biteDown]);
  ok('Extreme +n', await pg.evaluate(() => { const P = window.KSBDPlay; return [3, 4, 5, 7].map(P._t.bandName).join() === 'Long,Extreme,Extreme +1,Extreme +3'; }));

  // all-AI fights: the angel, and every foe turned into a flier, so that both sides meet height
  await Promise.all([['heroes only', false], ['flying foes', true]].map(async ([name, wingFoes]) => {
    const fp = await b.newPage(); fp.on('pageerror', e => errs.push(e.message)); fp.on('console', m => { if (m.type() === 'error' && !/40[34]/.test(m.text())) errs.push(m.text()); });
    await fp.goto(base + '/rules/play/');
    const x = await fp.evaluate(async (wingFoes) => {
      const P = window.KSBDPlay, out = { n: 0, win: 0, rounds: 0, stuck: 0, up: 0, swoop: 0, fell: 0 };
      for (const enc of ['alley', 'bridge', 'hollows', 'praman', 'oscar']) for (let i = 0; i < 6; i++) {
        P.setup({ party: { angel: 'ai', cutter: 'ai', monk: 'ai', white: 'ai' }, enc, ask: false, speed: 0 });
        const G = P.state();
        if (wingFoes) G.units.forEach(u => { if (u.side === 'foe') u.def = Object.assign({}, u.def, { fx: Object.assign({}, u.def.fx, { flies: 1 }) }); });
        const end = Date.now() + 8000; while (!G.over && G.round < 40 && Date.now() < end) await new Promise(z => setTimeout(z, 5));
        const h = G.log.map(l => l.html).join('\n'), c = re => (h.match(re) || []).length;
        out.n++; if (!G.over) { out.stuck++; out.last = [enc, G.round, h.replace(/<[^>]*>/g, '').slice(-900)]; } out.win += G.over === 'win'; out.rounds += G.round;
        out.up += c(/flies up/g); out.swoop += c(/swoops down/g); out.fell += c(/<b>falls/g); G.token = {};
      }
      return out;
    }, wingFoes);
    ok('AI fights end: ' + name + ' ' + JSON.stringify(x), !x.stuck, x.last);
  }));
  if (shots) for (const [n, vp] of [['computer', { width: 1400, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const s = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
    s.on('pageerror', e => errs.push(e.message));
    await s.goto(base + '/app/');
    await s.evaluate(async () => { const P = window.KSBDPlay; P.setup({ party: { angel: 'me', cutter: 'me' }, enc: 'bridge', ask: false, speed: 0 }); await new Promise(z => setTimeout(z, 400)); });
    await s.evaluate(() => { const b = [...document.querySelectorAll('[data-pick],[data-unit]')].find(e => /Ithiel|angel/i.test(e.textContent + (e.getAttribute('aria-label') || ''))); if (b) b.click(); });
    await s.waitForTimeout(500);
    await s.evaluate(() => { const G = window.KSBDPlay.state(), a = G.units.find(u => u.tpl === 'angel'); a.shown = 1; const f = G.units.find(u => u.side === 'foe'); f.def = Object.assign({}, f.def, { fx: Object.assign({}, f.def.fx, { flies: 1 }) }); f.alt = 2; window.KSBDPlay._t.render(); });
    ok(n + ': Fly up is on the bar', await s.locator('[data-act="Fly up"]').first().isVisible());
    await s.locator('[data-act="Fly up"]').first().click(); await s.waitForTimeout(1500);
    ok(n + ': one tap flies, and the badge says Short', (await s.locator('.kp-pc .kp-wings').first().textContent()) === 'Short');
    await s.screenshot({ path: path.join(shots, n + '.png') });
    await s.evaluate(() => { window.KSBDPlay._t.undo(); window.KSBDPlay._t.render(); }); await s.waitForTimeout(300);
    ok(n + ': Undo brings them down', await s.locator('.kp-pc .kp-wings').count() === 0); await s.close();
  }
  ok('no page errors', !errs.length, errs.slice(0, 5));
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
