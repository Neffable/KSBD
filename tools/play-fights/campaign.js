// Campaigns: builds one on a phone by touch, then plays it through: a fight
// left half way, reloaded and won, a lost one tried again and then walked away from,
// rests, a chapter, a climb, and edits made while it's under way. One-off fights
// must keep their own party and Wounds. Then a campaign shared by two tabs.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/campaign.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); c.setDefaultTimeout(5000); c.on('page', p => p.on('pageerror', e => errs.push(e.stack))); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); return c; };
  const ctx = await phone(), p = await ctx.newPage();
  const shot = async (n, q = p) => { if (SHOTS) { await q.waitForTimeout(250); await q.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const tap = (s, q = p) => q.locator(s).first().tap(), S = (q = p) => q.evaluate(() => { const s = KSBDPlay.ui.setup; return JSON.parse(JSON.stringify({ party: s.party, wounds: s.wounds || {}, halo: s.halo || {}, scars: s.scars || {}, debt: s.debt || {}, enc: s.enc, camp: s.camp || null })); });
  const text = (q = p) => q.locator('#ksbd-play').innerText(), camp = (w, id, q = p) => tap('[data-camp="' + w + '"]' + (id ? '[data-id="' + id + '"]' : ''), q);
  const tab = (k, q = p) => tap('[data-game=tab][data-k=' + k + ']', q);
  // end the fight on screen: every foe gone, or every hero down with a Wound
  const end = (how, q = p) => q.evaluate(async how => {
    const g = KSBDPlay.state(), X = KSBDPlay._t;
    g.units.forEach(u => { if (u.side === (how === 'win' ? 'foe' : 'pc')) { if (how === 'win') { u.gone = true; u.down = true; u.HP = 0; u.bodies = 0; } else { u.down = true; u.HP = 0; if (u.kind === 'mob') u.gone = true; else { u.wounds = (u.wounds || 0) + 1; } } } });
    X.checkOver();
  }, how);
  const over = (q = p) => q.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().over);

  // one-off play first, with a Wound of its own and a built fight on the player's own map
  await p.goto(U + '/app/');
  await p.evaluate(() => {
    const M = KSBDPlay.maps, C = KSBDPlay.ui.setup; M.open({ id: 'm:abc', name: 'My yard', map: M.clean(KSBDPlay.encounters.find(e => e.id === 'alley').map) });
    localStorage['ksbd-play-fights-v1'] = JSON.stringify({ 'f:one': { id: 'f:one', name: 'Yard brawl', v: 1, at: 5, foes: [['thugs', 1], ['rog', 1]], map: 'm:abc', lvl: 'standard' } });
    localStorage['ksbd-play-v1'] = JSON.stringify(Object.assign({}, C, { party: { cutter: 'me', monk: 'me' }, wounds: { monk: 2 }, speed: 0 }));
  });
  await p.reload(); await shot('title');
  const own = await S();

  // ---- build it
  await camp('list'); await shot('empty'); await camp('new');
  await p.locator('[data-kpc=name]').fill('The Toll <b>"Road"</b>'); await p.locator('[data-kpc=about]').fill('A road, a toll,\n\nand a debt & more.');
  const body = async o => { for (const k in o) { const e = p.locator('.kpc-sc.kp-on [data-kpc=' + k + ']'); if (await e.evaluate(x => x.tagName) === 'SELECT') await e.selectOption(o[k]); else await e.fill(o[k]); } };
  await body({ title: 'At the gate', text: 'The gate is shut.\nSomeone laughs = "ha".' });
  await camp('add', 'fight'); await body({ fight: 'f:one', text: 'They want a toll.' }); await shot('edit');
  await camp('add', 'fight'); await body({ fight: 'alley', tier: '0', title: 'Round the back' });
  await camp('add', 'rest'); await camp('add', 'chapter'); await body({ title: 'The Second Night' });
  await camp('add', 'grow'); await body({ xp: '6' });
  await camp('add', 'story'); await body({ title: 'Wrong place' });
  let c = await p.evaluate(() => KSBDPlay.campaigns.all()[0]);
  A.equal(c.name, 'The Toll b"Road"/b'); A.deepEqual(c.scenes.map(s => s.t), ['story', 'fight', 'fight', 'rest', 'chapter', 'grow', 'story']);
  A.equal(c.scenes[1].fb.own.name, 'My yard'); A.equal(c.scenes[5].xp, 6);
  const last = c.scenes[6].id; await camp('up', last); await camp('down', last); await camp('up', last);
  A.equal((await p.evaluate(() => KSBDPlay.campaigns.all()[0])).scenes[5].id, last);
  await camp('cut', last); A.match(await text(), /Delete\?/); await camp('cut', last);
  c = await p.evaluate(() => KSBDPlay.campaigns.all()[0]); A.equal(c.scenes.length, 6); await shot('edited');
  // the fight's map goes, and the campaign still has it
  await p.evaluate(() => { localStorage['ksbd-play-maps-v1'] = '{}'; localStorage['ksbd-play-fights-v1'] = '{}'; });

  // ---- play it
  await p.reload(); await camp('list'); await camp('play', c.id); await shot('party');
  A.deepEqual((await S()).wounds, {}); A.match(await text(), /This party is for/);
  await tap('[data-party=monk][data-v=off]'); await tap('[data-party=angel][data-v=me]');
  await camp('next'); A.equal((await S()).camp.i, 0); await shot('story'); // from the Party tab, the scene is shown first
  A.match(await text(), /debt & more[\s\S]*At the gate[\s\S]*ha/i);
  await camp('next'); await shot('fight'); A.match(await text(), /Yard brawl/);
  await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  A.deepEqual(await p.evaluate(() => [KSBDPlay.state().camp.sid, KSBDPlay.state().enc.name, KSBDPlay.state().units.filter(u => u.side === 'pc').map(u => u.key).join()]), [c.scenes[1].id, 'Yard brawl', 'cutter,angel']);
  // left half way: the title screen, where one-off play is as it was, then back in
  await tap('[data-game=menu]'); await tap('.kg-menu [data-cmd=setup]'); await p.locator('.kg-title').waitFor();
  A.deepEqual(await S(), own); await p.reload(); A.deepEqual(await S(), own);
  await tap('[data-cmd=resume]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting);
  A.equal(await p.evaluate(() => KSBDPlay.state().camp.sid), c.scenes[1].id); A.equal((await S()).camp.i, 1);
  await end('win'); await over(); await shot('won'); A.equal((await S()).camp.i, 2); // the win counts even if the page closes now
  await p.reload(); A.deepEqual(await S(), own); await camp('list'); await camp('play', c.id); A.match(await text(), /Round the back/);
  // lost, tried again from where they were, lost again, walked away
  await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().waiting); await end('lose'); await over(); await shot('lost');
  A.deepEqual((await S()).wounds, { cutter: 1, angel: 1 });
  await tap('[data-cmd=setup]'); A.match(await text(), /Try again/); await tab('fight'); await shot('lost-setup');
  await tap('[data-cmd=start]'); await p.waitForFunction(() => KSBDPlay.state() && !KSBDPlay.state().over && KSBDPlay.state().waiting); A.deepEqual((await S()).wounds, {});
  await end('lose'); await over(); await camp('next');
  A.deepEqual([(await S()).wounds, (await S()).camp.i], [{ cutter: 1, angel: 1 }, 3]); await shot('rest'); A.match(await text(), /Mathra: 1 Wound/);
  // a long rest clears one Wound each, but doesn't bring back a hero with four
  await p.evaluate(() => { const s = KSBDPlay.ui.setup; s.wounds = { cutter: 1, angel: 2, monk: 4 }; s.halo = { cutter: 5 }; });
  await camp('next'); A.deepEqual([(await S()).wounds, (await S()).halo], [{ angel: 1, monk: 4 }, {}]); await p.evaluate(() => { KSBDPlay.ui.setup.wounds = {}; });
  await p.evaluate(() => { KSBDPlay.ui.setup.scars = { cutter: 'a lost name' }; KSBDPlay.ui.setup.scarred = { cutter: [{ id: 'name' }], monk: [{ id: 'leg' }, { id: 'eye' }] }; KSBDPlay.ui.setup.debt = { cutter: 2 }; }); await shot('chapter');
  await camp('next'); A.deepEqual((await S()).scars, {}); const marks = () => p.evaluate(() => { const o = {}, s = KSBDPlay.ui.setup.scarred; Object.keys(s).forEach(k => { o[k.replace(/\d$/, '')] = s[k].map(e => e.id).join(); }); return o; }); A.deepEqual(await marks(), { cutter: 'name', monk: 'leg,eye' }, 'a chapter keeps what they carry');
  // edited while under way: a scene goes in before the place it's at
  await tap('[data-game=camps]'); A.deepEqual(await S(), own); await shot('list'); await camp('edit', c.id); await camp('open', c.scenes[0].id); await camp('add', 'story'); await body({ title: 'Added later' });
  await camp('play', c.id); await shot('climb'); A.match(await text(), /climbs a Tier[\s\S]*goes to Tier II/); A.equal((await S()).camp.i, 6);
  await camp('next'); A.deepEqual(await marks(), { monk: 'leg,eye' }, 'one Scar clears at a climb, and two wait to be picked from'); let s = await S(); A.deepEqual([Object.keys(s.party).filter(k => s.party[k] === 'me').sort(), s.debt, s.camp.xp], [['angel2', 'cutter2'], { cutter2: 2 }, 6]);
  await shot('end'); A.match(await text(), /The end[\s\S]*1 fight won, 1 lost[\s\S]*6 XP/i);
  await camp('back'); await camp('next'); A.equal((await S()).camp.xp, 6); A.equal((await S()).party.cutter2, 'me'); // once only
  await camp('finish'); A.deepEqual(await S(), own); A.equal(await p.evaluate(() => localStorage['ksbd-play-runs-v1']), '{}');
  await camp('del', c.id); await camp('del', c.id); A.equal(await p.evaluate(() => KSBDPlay.campaigns.all().length), 0);

  // junk in storage is cleaned, not thrown at
  // rests saved before the rest rules changed: a long one stays, a short one becomes a story
  A.deepEqual(await p.evaluate(() => { localStorage['ksbd-play-campaigns-v1'] = JSON.stringify({ 'k:y': { scenes: [{ t: 'rest', long: true }, { t: 'rest', long: false, text: 'Tea' }, { t: 'rest', down: true }] } }); return KSBDPlay.campaigns.all()[0].scenes.map(s => [s.t, s.title, s.text, s.down === true]); }),
    [['rest', '', '', false], ['story', 'A short rest', 'Tea', false], ['rest', '', '', true]]);
  A.deepEqual(await p.evaluate(() => { localStorage['ksbd-play-campaigns-v1'] = JSON.stringify({ 'k:x': { scenes: [{ t: 'fight', src: 'own', fb: { foes: [['nobody', 3]] } }, { t: 'nope' }, null, { t: 'rest', text: 5 }] }, bad: 1 }); return KSBDPlay.campaigns.all()[0].scenes.map(s => [s.t, s.enc, s.text]); }), [['fight', 'alley', ''], ['rest', undefined, '5']].map(x => x.map(y => y === undefined ? undefined : y)));

  // ---- the rules page, on a wide screen
  const c2 = await b.newContext({ viewport: { width: 1280, height: 900 } }), q = await c2.newPage(); q.on('pageerror', e => errs.push(e.stack));
  await q.goto(U + '/rules/play/'); await q.locator('[data-camp=list]').click(); await q.locator('[data-camp=new]').click(); await q.locator('.kpc-sc.kp-on [data-kpc=text]').fill('Once.');
  await shot('page-edit', q); await q.locator('[data-camp=play]').click(); A.match(await text(q), /Once\./); await shot('page-play', q);
  await q.reload(); A.match(await text(q), /Once\./); // this page opens where it was
  await q.locator('[data-camp=list]').click(); await q.locator('[data-camp=out]').click(); A.match(await text(q), /2\. The fight/);

  // ---- with a friend, in two tabs
  const c3 = await phone(), H = await c3.newPage(); await H.goto(U + '/app/');
  const id = await H.evaluate(() => {
    const C = KSBDPlay.campaigns, c = C.clean({ id: 'k:net', name: 'Shared', scenes: [{ t: 'story', title: 'Opening', text: 'It "rains" = <i>hard</i>.' }, { t: 'fight', enc: 'alley' }, { t: 'grow', tier: true }] }); C.store(c);
    localStorage['ksbd-play-roster-v1'] = JSON.stringify({ zed: { name: 'Zed', disc: 'The Boss', path: 'Iron', tier: 1, Def: 8, HP: 20, armor: 1, guard: 2, edge: 3, F: 3, sig: 'x', abil: [], loadout: [] } }); KSBDPlay.ui.setup.speed = 0; return c.id;
  });
  const settle = () => H.waitForTimeout(400);
  await camp('list', '', H); await camp('play', id, H); await tab('party', H); await tap('[data-party=angel][data-v=off]', H); await tap('[data-party=white][data-v=off]', H);
  await tab('friends', H); await tap('[data-net=open]', H); const url = await H.locator('[data-net=copy]').getAttribute('data-url');
  const join = async () => { const g = await c3.newPage(); await g.goto(url); await g.locator('.kp-netname').fill('Kay'); await tap('[data-net=join]', g); await g.locator('.kpc-title').waitFor(); return g; };
  let K = await join(); await shot('guest', K); A.match(await text(K), /Shared[\s\S]*Opening[\s\S]*rains/i); A(!/Next fight/.test(await text(K)));
  await tap('[data-net=sit][data-own]', K); await settle(); await tap('[data-net=sit][data-key=cutter]', K); await settle();
  let zk = Object.keys((await S(H)).party).find(k => /-zed$/.test(k)); A(zk);
  await tab('fight', H); await camp('next', '', H); await settle(); A.match(await text(K), /Next fight/);
  await tap('[data-cmd=start]', H); await K.waitForFunction(() => KSBDPlay.state() && KSBDPlay.state().camp); await H.waitForFunction(() => KSBDPlay.state().waiting);
  await end('lose', H); await over(K); await settle(); await shot('guest-lost', K); A.equal(await K.locator('[data-camp], [data-cmd=again]').count(), 0);
  await camp('next', '', H); await settle();
  A.match(await text(K), /Everyone climbs/); await camp('next', '', H); await settle();
  A(await H.evaluate(() => Object.keys(KSBDPlay.ui.setup.party).includes('cutter2'))); await shot('guest-end', K); A.match(await text(K), /Mathra[\s\S]*Tier II[\s\S]*You/);
  // the room closes: next time, the friend's hero comes back with a new key and the same Wound
  await tab('friends', H); await tap('[data-net=close]', H); await settle(); A.equal((await S(H)).wounds[zk], 1);
  await tap('[data-game=camps]', H); await H.reload(); await camp('list', '', H); await camp('play', id, H); await tab('friends', H); await tap('[data-net=open]', H);
  const url2 = await H.locator('[data-net=copy]').getAttribute('data-url'); await K.close(); K = await c3.newPage(); await K.goto(url2); await K.locator('.kp-netname').fill('Kay'); await tap('[data-net=join]', K); await K.locator('.kpc-title').waitFor(); await tap('[data-net=sit][data-own]', K); await settle();
  s = await S(H); const z2 = Object.keys(s.party).find(k => /-zed$/.test(k) && s.party[k] === 'me'); A(z2 && z2 !== zk); A.equal(s.wounds[z2], 1, 'the Wound'); A(!(zk in s.wounds));
  await tap('[data-game=camps]', H); await settle(); A.deepEqual((await S(H)).wounds, {}); // one-off play has none of it

  A.deepEqual(errs, []); console.log('all campaign checks passed'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
