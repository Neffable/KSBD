// The ready-made stories (docs/assets/play-stories.js): every place a scene leads exists and can be reached, nothing
// is lost when one is cleaned, and each is played from its card to its end by tapping, several ways: on a phone and a
// computer, winning and losing. Fights are ended at once (story-runs.js plays them properly).
// usage: mkdocs build -d /tmp/site && node tools/play-fights/solo-story.js /tmp/site [folder for screenshots]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], SHOTS = process.argv[3], T = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
let bad = 0; const ok = (x, t) => { if (!x) { bad++; console.log('FAIL  ' + t); } else console.log('ok    ' + t); };
async function open(b, size, errs) {
  const c = await b.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() === 404) errs.push('404 ' + r.url()); });
  await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
  await p.goto('http://localhost:' + srv.address().port + '/app/'); return p;
}
// one way through: pick (i, n) chooses between n things, rolls is how checks go, lose(id) says which fights are lost
async function play(b, name, size, o) {
  const errs = [], p = await open(b, size, errs), seen = [], tap = s => p.locator(s + ':visible').first().click();
  await p.evaluate(r => { KSBDPlay.ui.setup.speed = 0; window.__rolls = r; }, o.rolls);
  await p.evaluate(() => KSBDPlay.campaigns.open());
  if (o.shots) await p.screenshot({ path: path.join(SHOTS, o.shots + '-list.png') });
  await tap('.kpt-card [data-camp="play"]');
  ok(await p.locator('.kg-tabs button').count() === 3 && await p.locator('[data-playmode]').count() === 0, name + ': no friends and no party to pick, only a hero');
  await p.evaluate(k => { const s = KSBDPlay.ui.setup; s.party = { [k]: 'me' }; KSBDPlay.campaigns.keep(); KSBDPlay.render(); }, o.hero);
  await tap('.kg-tabs [data-k="fight"]');
  let n = 0, end = false, was = '', stuck = 0;
  while (n++ < 260 && !end) {
    const st = await p.evaluate(() => { const C = KSBDPlay.campaigns, r = C.run(), s = C.scene(), m = s && r.maps && r.maps[s.id], q = m && s.rooms.find(x => x.id === m.at); return { id: s ? s.id : 'end', room: q && q.id, screen: KSBDPlay.ui.screen, lost: !!(r.snap && r.snap.lost), wounds: Object.values(KSBDPlay.ui.setup.wounds || {}), wide: document.documentElement.scrollWidth > innerWidth + 1, gm: /game master|the party|each hero|[*{}]/i.test(document.querySelector('.kpt') ? document.querySelector('.kpt').innerText : '') ? document.querySelector('.kpt').innerText.match(/.{0,40}(game master|the party|each hero|[*{}]).{0,20}/i)[0] : '' }; });
    const key = st.id + (st.room ? '_' + st.room : ''); if (seen[seen.length - 1] !== key) { seen.push(key); if (o.shots && st.screen === 'setup') await p.screenshot({ path: path.join(SHOTS, o.shots + '-' + String(seen.length).padStart(2, '0') + '-' + key + '.png') }); }
    if (st.wide) errs.push('too wide at ' + key); if (st.gm) errs.push('at ' + key + ': ' + st.gm);
    const sig = JSON.stringify(st) + await p.evaluate(() => document.querySelector('.kpt') ? document.querySelector('.kpt').innerText.length : 0); stuck = sig === was ? stuck + 1 : 0; was = sig; if (stuck > 4) { errs.push('stuck at ' + key); break; }
    if (st.id === 'end') { end = true; break; }
    if (await p.locator('[data-cmd="start"]:visible').count()) {
      if (st.lost && o.giveUp) { await tap('.kpc-nav [data-camp="next"], .kpc-nav [data-camp="round"]'); continue; }
      await tap('[data-cmd="start"]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().units.length);
      const win = !o.lose(key);
      await p.evaluate(win => { const G = KSBDPlay.state(), X = KSBDPlay._t; G.units.filter(u => u.side === (win ? 'foe' : 'pc')).forEach(u => { u.HP = 0; u.bodies = 0; u.down = true; if (!win) u.wounds = (u.wounds || 0) + 1; }); G.token = {}; X.checkOver(win ? undefined : 'lose'); }, win);
      if (!await p.evaluate(() => !!KSBDPlay.state().over)) { errs.push('the fight at ' + key + ' did not end'); break; }
      if (win) await p.evaluate(() => { const b = document.querySelector('.kp-over [data-cmd="setup"], [data-cmd="setup"]'); b.click(); });
      else await p.evaluate(() => { const b = document.querySelector('[data-camp="next"], [data-camp="round"]'); b.click(); });
      continue;
    }
    if (await p.locator('[data-camp="gift"]:visible').count()) { await tap('[data-camp="gift"]'); ok(await p.evaluate(() => Object.values(KSBDPlay.ui.setup.packs || {}).some(q => JSON.stringify(q).includes('relic'))), name + ': the relic is in the bag'); continue; }
    const ways = await p.locator('[data-camp="way"]:visible').count(); if (ways) { await p.locator('[data-camp="way"]:visible').nth(o.pick(key, ways)).click(); continue; }
    if (await p.locator('[data-camp="roll"]:visible').count()) { await p.evaluate(v => { Math.__r = Math.random; Math.random = () => v; }, { ok: 0.99, cost: 0.75, bad: 0.1 }[o.rolls]); await tap('[data-camp="roll"]'); await p.evaluate(() => { Math.random = Math.__r; }); continue; }
    if (await p.locator('[data-camp="take"]:visible').count()) { await tap('[data-camp="take"]'); continue; }
    if (await p.locator('button.kpd-new:visible').count()) { await tap('button.kpd-new'); continue; }
    if (st.room) { const out = await p.evaluate(() => { const s = KSBDPlay.campaigns.scene(), m = KSBDPlay.campaigns.run().maps[s.id]; const q = s.rooms.find(x => x.out); return q.id !== m.at && q.id; }); if (out) { await tap('button[data-camp="room"][data-id="' + out + '"]'); continue; } }
    await tap('[data-campgo]');
  }
  ok(end, name + ': reaches the end, ' + seen.length + ' places'); ok(!errs.length, name + ': nothing went wrong' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 6).join(' | ') : ''));
  const xp = await p.evaluate(() => KSBDPlay.campaigns.run().xp); ok(xp === 13, name + ': 13 XP earned (' + xp + ')');
  const words = await p.evaluate(({ seen, rolls }) => { const c = KSBDPlay.campaigns.byId('k:story_letter'); let n = 0; new Set(seen).forEach(k => { const i = k.match(/^(.*)_(r\d+)$/), s = c.scenes.find(x => x.id === (i ? i[1] : k)), q = i ? s.rooms.find(x => x.id === i[2]) : s; if (q) n += (q.text + ' ' + (q.act ? q[rolls].text : '') + ' ' + (q.ways || []).map(w => w.text).join(' ')).split(/\s+/).length; }); return n; }, { seen, rolls: o.rolls });
  console.log('      ' + words + ' words to read, ' + seen.filter(k => o.fights.includes(k)).length + ' fights');
  const came = await p.evaluate(() => [KSBDPlay.campaigns.run().marks.join(' '), document.querySelectorAll('.kpt-came li').length]); ok(came[1] === came[0].split(' ').length && came[1] > 4, name + ': the last page says what came of it (' + came[0] + ')');
  if (o.shots) await p.screenshot({ path: path.join(SHOTS, o.shots + '-end.png') });
  await tap('[data-campgo]'); ok(await p.evaluate(() => KSBDPlay.ui.screen === 'campaigns' && !KSBDPlay.campaigns.run()), name + ': finished, back at the list');
  await p.context().close(); return seen;
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), PHONE = { width: 390, height: 844 }, WIDE = { width: 1440, height: 900 };
  const errs = [], p = await open(b, WIDE, errs);
  const d = await p.evaluate(() => KSBDStories(KSBDPlay.campaigns.arena.draw).list.map(s => {
    const c = KSBDPlay.campaigns.byId(s.id), ids = s.scenes.map(x => x.id), lost = [], reach = {}, q = [ids[0]], fights = [];
    s.scenes.forEach((x, i) => {
      const t = c.scenes[i], to = [x.to, x.lose].concat((x.ways || []).map(w => w.to), ['ok', 'cost', 'bad'].map(k => x[k] && x[k].to)).filter(Boolean);
      to.forEach(k => { if (k !== 'end' && !ids.includes(k)) lost.push(x.id + ' leads to ' + k); });
      const same = (a, e, w) => { if (a.text !== e.text || a.title !== e.title || (e.src || '') !== (a.src || '') || e.fb && JSON.stringify(a.fb.foes) !== JSON.stringify(e.fb.foes)) lost.push(w + ' changed when cleaned'); if (/—|–/.test(JSON.stringify(e))) lost.push(w + ' has a long dash'); if (e.has === 'fight' || e.t === 'fight') fights.push(w); ['ok', 'cost', 'bad'].forEach(k => { if (e[k] && e[k].text !== a[k].text) lost.push(w + ' ' + k); }); };
      if (t && (t.helps || []).length !== (x.helps || []).length) lost.push(x.id + ' lost helps');
      if (!t || t.id !== x.id) lost.push(x.id + ' is gone'); else { same(t, x, x.id); (x.rooms || []).forEach((r, j) => { same(t.rooms[j], r, x.id + '_' + r.id); if ((r.loot || []).length !== t.rooms[j].loot.length) lost.push(r.id + ' loot'); }); }
      if (!x.to && !(x.ways || []).length && x.t !== 'check') lost.push(x.id + ' leads nowhere of its own');
    });
    const set = [], used = [], walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k === 'set') set.push(...[].concat(o[k])); else if (k === 'if') used.push(...o[k].split(/[|+]/)); else if (k !== 'fb' && k !== 'mons') walk(o[k]); }); else if (typeof o === 'string') (o.match(/\{[\w!|+]+\}/g) || []).forEach(m => used.push(...m.slice(1, -1).split(/[|+]/))); }; walk(s.scenes); walk(s.secrets || {}); set.push(...Object.keys(s.secrets || {}));
    used.map(k => k.replace('!', '')).forEach(k => { if (!set.includes(k) && !['human', 'devil', 'angel', 'servant', 'goblin'].includes(k)) lost.push('nothing leaves the mark ' + k); }); set.filter(k => !(s.secrets || {})[k]).forEach(k => { if (!(s.says || {})[k] || !s.says[k][1]) lost.push('no last word for ' + k); });
    if (JSON.stringify(c.secrets || {}) !== JSON.stringify(s.secrets || {}) && Object.keys(s.secrets || {}).some(k => ['text', 'tell', 'tea', 'then'].some(f => c.secrets[k][f] !== s.secrets[k][f]) || c.secrets[k].ways.some((w, i) => w.text !== s.secrets[k].ways[i].text || w.heard !== s.secrets[k].ways[i].heard))) lost.push('secrets changed when cleaned');
    if (JSON.stringify(c.says) !== JSON.stringify(s.says)) lost.push('says changed when cleaned');
    while (q.length) { const k = q.shift(), x = s.scenes.find(y => y.id === k); if (!x || reach[x.id]) continue; reach[x.id] = 1; [x.to, x.lose].concat((x.ways || []).map(w => w.to), ['ok', 'cost', 'bad'].map(k => x[k] && x[k].to)).filter(Boolean).forEach(k => q.push(k)); }
    return { id: s.id, lost, fights, alone: ids.filter(k => !reach[k]) };
  }));
  d.forEach(x => { ok(!x.lost.length, x.id + ': whole ' + x.lost.join(', ')); ok(!x.alone.length, x.id + ': every scene can be reached ' + x.alone.join(', ')); });
  await p.evaluate(() => KSBDPlay.campaigns.open()); ok(/Tier I, new hero[\s\S]*No extra XP needed, and you earn 13 along/.test(await p.locator('.kpt-card').first().innerText()), 'the card says who it is for');
  // a copy can be made and changed; the story itself is still there
  await p.evaluate(() => KSBDPlay.campaigns.open()); await p.locator('[data-camp="copy"]').first().click();
  ok(await p.evaluate(() => KSBDPlay.campaigns.all().length === 1 && /my copy/.test(KSBDPlay.campaigns.all()[0].name)), 'a copy opens in the builder'); ok(!errs.length, 'no errors ' + errs.join(' | '));
  // foes keep up with a hero of a higher Tier
  const up = await p.evaluate(() => { const K = KSBDPlay, C = K.campaigns; C.leave(); return [1, 3].map(T => { localStorage.removeItem('ksbd-play-runs-v1'); C.enter('k:story_letter'); const k = Object.keys(K.heroes).find(x => (K.heroes[x].base || x) === 'monk' && K.heroes[x].T === T) || 'monk', r = C.run(); K.ui.setup.party = { [k]: 'me' }; r.i = r.scenes.findIndex(s => s.id === 'foreclose'); C.begin(); K.ui.screen = 'play'; K.newGame(); const f = K.state().units.find(u => u.side === 'foe'); K.ui.screen = 'setup'; C.leave(); return [f.name, f.T, f.maxHP]; }); });
  ok(up[0][1] === 1 && up[1][1] === 3 && up[1][2] > up[0][2], 'foes rise with the hero: ' + JSON.stringify(up)); await p.context().close();
  const fights = d[0].fights, all = [];
  const runs = [
    ['phone, all goes well', PHONE, { hero: 'cutter', rolls: 'ok', lose: () => false, pick: (k, n) => k === 'after' ? 2 : k === 'home' ? n - 1 : 0, shots: SHOTS && 'phone' }],
    ['computer, all goes badly, and lost fights are let go', WIDE, { hero: 'boss', rolls: 'bad', lose: () => true, giveUp: true, pick: (k, n) => n - 1, shots: SHOTS && 'wide' }],
    ['computer, a cost for everything', WIDE, { hero: 'hunter', rolls: 'cost', lose: k => k === 'foreclose', pick: (k, n) => ['vellx', 'cry', 'stalls'].includes(k) ? 0 : Math.min(1, n - 1) }],
    ['phone, a fight with the king', PHONE, { hero: 'angel', rolls: 'bad', lose: () => false, pick: (k, n) => k === 'bridge' ? 1 : k === 'plan' ? 0 : k === 'lane' ? 1 : 0 }]
  ];
  const res = await Promise.all(runs.map(r => play(b, r[0], r[1], Object.assign({ fights }, r[2])))); res.forEach(s => all.push(...s));
  const never = fights.filter(f => !all.includes(f)); ok(!never.length, 'every fight was met in one run or another ' + never.join(', '));
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
