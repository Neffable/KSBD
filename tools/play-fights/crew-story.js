// The story for a crew (docs/assets/play-crew-story.js), played from its card to its end by tapping: by crews of two,
// three and four on one screen, on a phone and a computer, winning and losing, and by three people in a shared room.
// Fights are ended at once (story-runs.js plays them properly). solo-story.js checks that no scene is lost.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/crew-story.js /tmp/site [folder for screenshots]
//        ONLY=<part of a run's name> plays just that one
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], SHOTS = process.argv[3], T = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0; const ok = (x, t) => { if (!x) { bad++; console.log('FAIL  ' + t); } else console.log('ok    ' + t); };
const V = { ok: 0.99, cost: 0.75, bad: 0.1 }, WORDS = /game master|[*{}@]|undefined|\bnull\b/i;
async function context(b, size) { const c = await b.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1 }); await c.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); }); return c; }
async function page(c, url, errs) { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() === 404) errs.push('404 ' + r.url()); }); await p.goto('http://localhost:' + srv.address().port + url); return p; }
const look = () => { const C = KSBDPlay.campaigns, r = C.run(), s = C.scene(), m = s && r.maps && r.maps[s.id], q = m && s.rooms.find(x => x.id === m.at), e = document.querySelector('.kpt'); return { id: s ? s.id : 'end', room: q && q.id, lost: !!(r.snap && r.snap.lost), wide: document.documentElement.scrollWidth > innerWidth + 1, text: e ? e.innerText : '', wounds: Object.values(KSBDPlay.ui.setup.wounds || {}) }; };
// end the fight that's on, without playing it
const finish = win => { const G = KSBDPlay.state(), X = KSBDPlay._t; G.units.filter(u => u.side === (win ? 'foe' : 'pc')).forEach(u => { u.HP = 0; u.bodies = 0; u.down = true; if (!win) u.wounds = (u.wounds || 0) + 1; }); G.token = {}; X.checkOver(win ? undefined : 'lose'); return !!KSBDPlay.state().over; };
const dice = (p, v) => p.evaluate(v => { Math.__r = Math.__r || Math.random; Math.random = v === null ? Math.__r : () => v; }, v);
// one step by whoever holds the page. o.pick (place, n): which of n ways, o.each (i): what hero i does with the envelope
async function step(p, st, key, o, errs) {
  const tap = s => p.locator(s + ':visible').first().click(), n = s => p.locator(s + ':visible').count();
  if (o.powers && await n('[data-camp="use"]')) { const j = await p.locator('[data-camp="use"]:visible').first().getAttribute('data-job'); o.used = (o.used || []).concat(j); await tap('[data-camp="use"]'); return ok(await p.evaluate(j => !!KSBDPlay.campaigns.run().used[j] && !document.querySelector('[data-camp="use"][data-job="' + j + '"]'), j), o.name + ': ' + j + ' at ' + key); }
  if (await n('[data-cmd="start"]')) {
    if (st.lost && o.giveUp) return tap('.kpc-nav [data-camp="next"], .kpc-nav [data-camp="round"]');
    await tap('[data-cmd="start"]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().units.length);
    const win = !o.lose(key); if (!await p.evaluate(finish, win)) return errs.push('the fight at ' + key + ' did not end');
    return p.evaluate(win => document.querySelector(win ? '[data-cmd="setup"]' : '[data-camp="next"], [data-camp="round"]').click(), win);
  }
  if (key === 'jobs' && !o.shared) { o.shared = true; await p.locator('.kpt-job').first().locator('button').last().click(); return ok(await p.evaluate(() => { const r = KSBDPlay.campaigns.run(), ks = Object.keys(KSBDPlay.ui.setup.party); return r.job.face === ks[ks.length - 1]; }), o.name + ': the last hero is the Face now'); }
  if (await n('[data-camp="pick"]')) { o.n = o.n || {}; const at = o.n[key] = (o.n[key] || 0) + 1; return p.locator('[data-camp="pick"]:visible').nth(key === 'dining' ? o.each(at - 1) : (o.secrets + at - 1) % 2).click(); }
  if (await n('[data-camp="sit"]')) return tap('[data-camp="sit"]');
  if (await n('[data-camp="named"]')) return tap('[data-camp="named"]');
  if (await n('[data-camp="gift"]')) return tap('[data-camp="gift"]');
  const ways = await n('[data-camp="way"]'); if (ways) return p.locator('[data-camp="way"]:visible').nth(o.pick(key, ways)).click();
  if (await n('[data-camp="roll"]')) { await dice(p, V[o.rolls]); await tap('[data-camp="roll"]'); return dice(p, null); }
  if (await n('[data-camp="take"]')) return tap('[data-camp="take"]');
  if (await n('button.kpd-new')) return tap('button.kpd-new');
  if (st.room) { const out = await p.evaluate(() => { const s = KSBDPlay.campaigns.scene(), m = KSBDPlay.campaigns.run().maps[s.id], q = s.rooms.find(x => x.out); return q.id !== m.at && q.id; }); if (out) return tap('button[data-camp="room"][data-id="' + out + '"]'); }
  return tap('[data-campgo]');
}
async function alone(b, name, size, o) {
  o.name = name; const errs = [], c = await context(b, size), p = await page(c, '/app/', errs), seen = [];
  await p.evaluate(() => { KSBDPlay.ui.setup.speed = 0; KSBDPlay.campaigns.open(); });
  const card = p.locator('.kpt-card', { hasText: 'The Long Way Round' }); ok(/2 to 4 new heroes[\s\S]*earn 15 each[\s\S]*3 hours[\s\S]*No game master/.test(await card.innerText()), name + ': the card says who it is for');
  if (o.shots) await p.screenshot({ path: path.join(SHOTS, o.shots + '-list.png') });
  await card.locator('[data-camp="play"]').click();
  ok(await p.locator('.kg-tabs button').count() === 4, name + ': there is a Friends step');
  await p.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me' }; KSBDPlay.render(); }); ok(/at least two/.test(await p.locator('[data-campgo]').innerText()), name + ': one hero is not enough');
  await p.evaluate(ks => { KSBDPlay.ui.setup.party = Object.fromEntries(ks.map(k => [k.replace('!', ''), k[0] === '!' ? 'ai' : 'me'])); KSBDPlay.campaigns.keep(); KSBDPlay.render(); }, o.crew);
  await p.locator('.kg-tabs [data-k="fight"]:visible').first().click();
  let end = false, was = '', stuck = 0, words = 0;
  for (let n = 0; n < 300 && !end; n++) {
    const st = await p.evaluate(look), key = st.id + (st.room ? '_' + st.room : '');
    if (seen[seen.length - 1] !== key) { seen.push(key); words += st.text.split(/\s+/).length; if (o.shots) await p.screenshot({ path: path.join(SHOTS, o.shots + '-' + String(seen.length).padStart(2, '0') + '-' + key + '.png') }); }
    if (st.wide) errs.push('too wide at ' + key); const m = st.text.match(new RegExp('.{0,40}(' + WORDS.source + ').{0,20}', 'i')); if (m) errs.push('at ' + key + ': ' + m[0]);
    if (st.wounds.some(w => w > 2) && !st.lost) errs.push('more than 2 Wounds at ' + key);
    const sig = key + st.lost + st.text; stuck = sig === was ? stuck + 1 : 0; was = sig; if (stuck > 4) { errs.push('stuck at ' + key); break; }
    if (st.id === 'end') { end = true; break; }
    await step(p, st, key, o, errs);
  }
  ok(end, name + ': reaches the end, ' + seen.length + ' places, about ' + words + ' words'); ok(!errs.length, name + ': nothing went wrong ' + [...new Set(errs)].slice(0, 6).join(' | '));
  const r = await p.evaluate(() => { const r = KSBDPlay.campaigns.run(); return { xp: r.xp, marks: r.marks, by: Object.values(r.gifts.lost.by), came: document.querySelectorAll('.kpt-came li').length, bones: JSON.stringify(KSBDPlay.ui.setup.packs || {}).split("Liar's knucklebone").length - 1, party: Object.keys(KSBDPlay.ui.setup.party).length, real: r.roll, each: Object.values(r.each.dining || {}), secrets: Object.values(r.dealt || {}), named: r.named && r.named.k, rooms: Object.keys(((r.maps || {}).cars || {}).res || {}), heard: r.heard }; });
  const people = o.crew.filter(k => k[0] !== '!').length;
  ok(r.xp >= 14, name + ': ' + r.xp + ' XP each'); ok(r.came > 4, name + ': the last page says what came of it (' + r.marks.join(' ') + ')');
  ok(r.by.length === o.crew.length && new Set(r.by).size === r.by.length, name + ': a different relic each (' + r.by.join(', ') + ')');
  ok(r.secrets.length === people && new Set(r.secrets).size === people, name + ': a different secret each (' + r.secrets.join(', ') + ')');
  const own = { roofed: 'r4', mailed: 'r12', ticketed: 'r15' }, way = Object.keys(own).find(k => r.marks.includes(k)); ok(r.rooms.includes(own[way]) && Object.values(own).filter(x => r.rooms.includes(x)).length === 1, name + ': ' + way + ', so only those carriages (' + r.rooms.join(' ') + ')');
  if (o.powers) ok(['face', 'hands', 'eyes', 'muscle'].filter(j => o.used.includes(j)).length >= 3, name + ': jobs did what only they can: ' + o.used.join(' '));
  ok(r.each.length === people, name + ': everybody but the computer had tea'); ok(r.bones === r.each.filter(x => x > 1).length, name + ': ' + r.bones + ' envelopes opened');
  if (o.ending) ok(r.marks.includes(o.ending), name + ': the ending chosen is the one that came');
  if (o.shots) await p.screenshot({ path: path.join(SHOTS, o.shots + '-end.png') });
  await p.locator('[data-campgo]:visible').first().click(); ok(await p.evaluate(() => KSBDPlay.ui.screen === 'campaigns' && !KSBDPlay.campaigns.run()), name + ': finished, back at the list');
  if (r.named) ok(await p.evaluate(k => (KSBDPlay.ui.setup.scarred[k] || []).some(e => e.id === 'name'), r.named), name + ': and the lost name stays with them');
  await c.close(); return seen;
}
// three people in a room: the host and two friends, each with a hero, and one the computer plays
async function together(b) {
  const errs = [], c = await context(b, { width: 1200, height: 900 }), H = await page(c, '/app/', errs), name = 'together';
  await H.evaluate(() => { KSBDPlay.ui.setup.speed = 0; KSBDPlay.campaigns.open(); });
  await H.locator('.kpt-card', { hasText: 'The Long Way Round' }).locator('[data-camp="play"]').click();
  await H.evaluate(() => { KSBDPlay.ui.setup.party = { cutter: 'me', monk: 'me', boss: 'me', white: 'ai' }; KSBDPlay.campaigns.keep(); KSBDPlay.render(); });
  await H.locator('.kg-tabs [data-k="friends"]:visible').first().click(); await H.locator('[data-net="open"]:visible').click(); await H.waitForSelector('.kp-netcode');
  const code = (await H.locator('.kp-netcode').first().textContent()).trim();
  const join = async (who, hero) => { const p = await page(c, '/app/?join=' + code, errs); await p.fill('.kp-netname', who); await p.click('[data-net="join"]'); await p.locator('[data-net="sit"][data-key="' + hero + '"]').click(); await p.waitForSelector('[data-net="stand"][data-key="' + hero + '"]'); return p; };
  const A = await join('Ana', 'monk'), B = await join('Bo', 'boss');
  await H.locator('.kg-tabs [data-k="fight"]:visible').first().click();
  const at = id => H.waitForFunction(id => (KSBDPlay.campaigns.scene() || { id: 'end' }).id === id, id, { timeout: 8000 }), sees = (p, t) => p.waitForFunction(t => new RegExp(t, 'i').test((document.querySelector('.kpt') || { innerText: '' }).innerText), t, { timeout: 8000 }).then(() => true, () => false);
  const jump = async id => { await H.evaluate(id => { const C = KSBDPlay.campaigns, r = C.run(); r.i = r.scenes.findIndex(s => s.id === id); r.votes = {}; delete r.roll; KSBDPlay.campaigns.keep(); KSBDPlay.render(); }, id); await at(id); };
  ok(await sees(A, 'Four bowls') && await sees(A, 'I want you to rob that'), name + ': friends read the story'); ok(await A.locator('.kpt-art img').count() > 0, name + ': and see its picture'); ok(await A.locator('[data-net="gm"]').count() === 0, name + ': nobody is offered the foes');
  // votes: two to one
  await H.locator('[data-camp="way"]').nth(0).click(); ok(await sees(A, 'Still to vote'), name + ': a vote is under way'); await A.locator('[data-camp="way"]').nth(1).click(); await B.waitForFunction(() => /Ana/.test(document.querySelector('.kpc-ways').innerText));
  if (SHOTS) await B.screenshot({ path: path.join(SHOTS, 'together-vote.png') });
  await B.locator('[data-camp="way"]').nth(1).click(); await at('plan'); ok(await sees(B, '2 to 1'), name + ': the most votes win, and everybody is told');
  ok(await H.evaluate(() => !(KSBDPlay.campaigns.run().marks || []).includes('four')), name + ': the way that lost left nothing');
  // jobs: a friend takes one
  await jump('jobs'); await A.locator('[data-job="face"][data-id="monk"]').click(); await H.waitForFunction(() => KSBDPlay.campaigns.run().job && KSBDPlay.campaigns.run().job.face === 'monk'); ok(true, name + ': a friend can take a job'); ok(await A.locator('[data-job="face"][data-id="boss"]').isDisabled(), name + ': but only for their own hero');
  // a secret each: a friend reads only their own, and the rest hear it if they tell
  await jump('why'); await A.waitForSelector('[data-camp="sit"]'); await A.locator('[data-camp="sit"]').click(); if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'together-secret.png') }); await A.locator('[data-camp="pick"]').nth(1).click();
  await B.locator('[data-camp="sit"]').click(); await B.locator('[data-camp="pick"]').nth(0).click(); await H.locator('[data-camp="sit"]').click(); await H.locator('[data-camp="pick"]').nth(0).click(); await H.locator('[data-campgo]:visible').click(); await at('board');
  ok(await H.evaluate(() => { const h = KSBDPlay.campaigns.run().heard; return h.length === 1 && /^Gub: /.test(h[0]); }), name + ': the one who told is heard, and nobody else'); ok(await sees(B, 'Gub') && await B.locator('.kpt-news').count() === 1, name + ': by their friends too');
  // everybody rolls their own
  await jump('jump'); await A.waitForSelector('[data-camp="mine"]'); ok(await A.locator('[data-camp="mine"]').count() === 1, name + ': a friend rolls only for their own hero'); await A.locator('[data-camp="mine"]').click(); await B.locator('[data-camp="mine"]').click();
  await H.waitForFunction(() => { const q = KSBDPlay.campaigns.run().roll; return q && q.all && q.all.monk && q.all.boss && !q.end; }); await H.locator('[data-campgo]:visible').click(); ok(await sees(B, 'Success|It goes wrong'), name + ': the host rolls for the rest, and friends see how it went');
  // one friend's own check
  await jump('mail'); await H.locator('[data-camp="who"][data-id="boss"]').click(); await B.waitForSelector('[data-camp="roll"]'); ok(await A.locator('[data-camp="roll"]').count() === 0, name + ': only whoever tries it can roll'); await B.locator('[data-camp="roll"]').click(); ok(await sees(A, 'Vorga tried it'), name + ': a friend rolls their own check');
  // the carriages: they vote on which, and a job can put a bad roll right
  await H.evaluate(() => { KSBDPlay.campaigns.run().marks.push('roofed'); }); await jump('cars'); await A.waitForSelector('button.kpd-new'); ok(await A.locator('button.kpd-new').count() === 2, name + ': friends can tap a carriage'); await A.locator('button[data-id="r2"]').click(); await B.locator('button[data-id="r2"]').click(); await H.waitForFunction(() => document.querySelectorAll('.kpd-by').length === 2);
  if (SHOTS) await B.screenshot({ path: path.join(SHOTS, 'together-rooms.png') });
  await H.locator('button[data-id="r3"]').click(); ok(await sees(B, 'belongs to the Black Cat') && await sees(A, '2 to 1'), name + ': and the most votes win');
  await H.evaluate(() => { const C = KSBDPlay.campaigns, r = C.run(); r.job = Object.assign(r.job || {}, { hands: 'boss', muscle: 'monk' }); r.used = {}; r.roll = { id: 'cars_r2', who: 'boss', plus: 0, end: 'bad', dice: [2, 1] }; C.keep(); KSBDPlay.render(); }); await B.waitForSelector('[data-camp="use"]'); ok(await A.locator('[data-camp="use"]').count() === 0, name + ': only the Hands can put it right'); await B.locator('[data-camp="use"]').click(); ok(await sees(A, 'put right'), name + ': and then it only cost them');
  // the tea
  await jump('dining'); await A.waitForSelector('[data-camp="sit"]'); ok(await A.locator('[data-camp="sit"]').count() === 1, name + ': one seat for each'); await A.locator('[data-camp="sit"]').click();
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'together-tea.png') });
  await A.locator('[data-camp="pick"]').nth(2).click(); ok(await sees(B, 'Gub has been in'), name + ': the rest only hear that they have been in'); ok(!/sold|the plan/i.test(await B.locator('.kpt').innerText()), name + ': not what was said');
  await H.locator('[data-campgo]:visible').click(); ok(await H.evaluate(() => KSBDPlay.campaigns.scene().id === 'dining'), name + ': the story waits for everybody');
  await B.locator('[data-camp="sit"]').click(); await B.locator('[data-camp="pick"]').nth(0).click(); await H.locator('[data-camp="sit"]').click(); await H.locator('[data-camp="pick"]').nth(0).click(); await H.locator('[data-campgo]:visible').click(); await at('after');
  // relics, and who it was
  await jump('lost'); await A.waitForSelector('[data-camp="gift"][data-who="monk"]'); await A.locator('[data-camp="gift"]').first().click(); ok(await sees(B, 'Gub has this one'), name + ': a friend takes a relic');
  await H.evaluate(() => { const C = KSBDPlay.campaigns, r = C.run(); r.i = r.scenes.findIndex(s => s.id === 'boys'); C.keep(); KSBDPlay.render(); }); await H.locator('[data-cmd="start"]:visible').first().click(); await A.waitForFunction(() => KSBDPlay.ui.screen === 'play', null, { timeout: 15000 }); ok(true, name + ': a fight begins for everybody');
  await H.evaluate(finish, true); await H.evaluate(() => document.querySelector('[data-cmd="setup"]').click()); await at('fire'); ok(await sees(B, 'may I thank Gub'), name + ': and then everybody hears who it was');
  ok(await H.evaluate(() => JSON.stringify(KSBDPlay.ui.setup.packs || {}).includes("Liar's knucklebone")), name + ': what was in the envelope is in their bag');
  await jump('who'); await B.waitForSelector('[data-camp="named"]'); ok(await B.locator('[data-camp="named"]').count() === 1, name + ': only you can give up your own name'); await B.locator('[data-camp="named"]').click(); await at('stay'); ok(await sees(A, 'Somebody'), name + ': and then nobody can think who it was'); ok(await B.waitForFunction(() => { const o = JSON.parse(localStorage.getItem('ksbd-play-v1') || '{}'); return ((o.scarred || {}).boss || []).some(e => e.id === 'name'); }, null, { timeout: 5000 }).then(() => true, () => false), name + ': the lost name goes home with them');
  ok(!errs.length, name + ': nothing went wrong ' + [...new Set(errs)].slice(0, 6).join(' | ')); await c.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), PHONE = { width: 390, height: 844 }, WIDE = { width: 1440, height: 900 }, END = { free: 0, stay: 1, deal: 2 };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const runs = [
    ['four on a phone, all goes well', PHONE, { crew: ['cutter', 'monk', 'boss', 'angel'], rolls: 'ok', lose: () => false, each: () => 0, pick: (k, n) => k === 'throttle' ? END.free : 0, ending: 'freed', secrets: 1, powers: true, shots: SHOTS && 'phone' }],
    ['two, all goes badly, and lost fights are let go', WIDE, { crew: ['hunter', 'white'], rolls: 'bad', lose: () => true, giveUp: true, each: i => 2 - i, pick: (k, n) => k === 'throttle' ? END.free : n - 1, ending: 'freed', secrets: 0, shots: SHOTS && 'wide' }],
    ['three, a cost for everything, and one is the computer', WIDE, { crew: ['monk', 'hunter', '!white'], rolls: 'cost', lose: k => k === 'hal', each: () => 1, pick: (k, n) => k === 'throttle' ? END.stay : k === 'board' ? 2 : 0, ending: 'stays', secrets: 1, shots: SHOTS && 'three' }],
    ['four, thrown off and bought out', PHONE, { crew: ['boss', 'angel', 'white', '!cutter'], rolls: 'bad', lose: () => false, each: i => i ? 0 : 2, pick: (k, n) => k === 'throttle' ? END.deal : k === 'board' ? 1 : k === 'engine' ? 1 : 0, ending: 'deal', secrets: 0, powers: true, shots: SHOTS && 'deal' }]
  ].filter(r => !process.env.ONLY || r[0].includes(process.env.ONLY));
  const all = []; for (let i = 0; i < runs.length; i += 2) (await Promise.all(runs.slice(i, i + 2).map(r => alone(b, ...r)))).forEach(s => all.push(...s));
  if (!process.env.ONLY) { const p = await page(await context(b, WIDE), '/app/', []), never = await p.evaluate(() => KSBDPlay.campaigns.byId('k:story_train').scenes.map(s => s.id)).then(l => l.filter(k => !all.some(x => x.split('_r')[0] === k))); console.log('      never met: ' + (never.join(', ') || 'none')); ok(never.length < 6, 'the runs between them meet nearly every scene'); }
  if (!process.env.ONLY || 'together'.includes(process.env.ONLY)) await together(b);
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
