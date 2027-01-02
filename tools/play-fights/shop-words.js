// The notes over the words in the arena's shop, the bags and the trophies (gear() in keywords.js, wordNotes() in play.js):
// every tag, size, kind and colour opens one by pointing, and by a tap on a phone, without buying anything; a weapon's
// Medium is its size and its Flame a tag; and the tags the app's fights don't run say so, as the arena does.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/shop-words.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const run = async (name, o) => {
    const c = await b.newContext(o); c.setDefaultTimeout(10000); await c.addInitScript(() => { window.KSBD_RELAY = ''; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack));
    const shot = async n => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, 'shop-words-' + name + '-' + n + '.png') }); } };
    const press = s => p.locator(s).first().click(), phone = name === 'phone', tip = () => p.locator('#kw-tip').innerText(), shut = () => p.locator('#kw-tip').isHidden();
    const open = async l => { await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(120); /* scrolling shuts a note */ if (phone) await l.tap(); else await l.hover(); await p.locator('#kw-tip').waitFor(); return tip(); };
    const li = n => p.locator('.kpar-shelf > li', { has: p.locator('b', { hasText: new RegExp(n) }) }).first(), kw = (n, w) => li(n).locator('.kw[data-kw="' + w + '"]');
    await p.goto(U + '/app/'); await p.evaluate(() => { const u = KSBDPlay.ui.setup; u.speed = 0; u.mode = 'solo'; u.party = { cutter: 'me' }; });
    await press('[data-arena=open]'); await press('[data-game=tab][data-k=fight]'); await press('[data-arena=start]'); await p.waitForFunction(() => !KSBDPlay.campaigns.arena.busy(), null, { timeout: 40000 });
    const K = await p.evaluate(() => { const a = KSBDPlay.ui.setup.camp.arena, k = Object.keys(a.heroes)[0]; a.purse = { [k]: 999 }; return k; }), purse = () => p.evaluate(k => KSBDPlay.ui.setup.camp.arena.purse[k], K);
    await press('[data-arena=shop]'); await shot('use'); await press('[data-arena=shoptab][data-id=arms]');
    // every weapon: its size, tags, kind and colour are all marked
    const miss = await p.evaluate(() => { const lis = [...document.querySelectorAll('.kpar-shelf > li')]; return KSBDPlay.bag.D.weapons.flatMap((w, i) => { const has = [...lis[i].querySelectorAll('.kw')].map(e => e.textContent); return [w.size, w.ranged && 'ranged', ...w.tags, ...w.kinds].filter(x => x && !has.includes(x)).concat(has.some(x => /^(Un)?[Cc]ommon$/.test(x)) ? [] : ['colour']).map(x => w.name + ': ' + x); }); }); A.deepEqual(miss, []);
    A.match(await open(kw('Knife', 'Thrown')), /^Thrown\s+Melee that can also be thrown to Short/); await shot('thrown'); A.equal(await purse(), 999, 'nothing bought');
    if (phone) { await kw('Knife', 'Thrown').tap(); A(await shut(), 'a second tap shuts it'); }
    const idle = /nothing in the app's fights yet/; A.match(await open(kw('Knife', 'Concealable')), idle); await shot('concealable'); A.match(await open(kw('Iron-shod gauntlets', 'Worn')), idle); A.match(await open(kw('Iron-shod gauntlets', 'Smashing')), /Sweep gambit/);
    A.match(await open(kw('Knife', 'Uncommon')), /How special an item is/); A.match(await open(kw('Whip', 'Pulling')), /still reaches only Close/);
    const fire = await p.evaluate(() => KSBDPlay.bag.D.weapons.find(w => w.tags.includes('Flame')).name), mid = await p.evaluate(() => KSBDPlay.bag.D.weapons.find(w => w.size === 'Medium').name);
    A.match(await open(kw('^\\s*' + fire, 'Flame')), /reaches only Short/, 'the tag, not the Flame you spend'); A.match(await open(kw('^\\s*' + mid, 'Medium')), /\+1 to hit and \+1 damage/, 'a size, not a distance');
    // what's said to do nothing is what the arena won't sell for that reason
    A.deepEqual(await p.evaluate(() => { const l = JSON.parse(document.getElementById('ksbd-keywords').textContent).filter(k => k.c === 'gear' && k.l === 'A weapon tag.'), w = { tags: [], kinds: [], ranged: true }, said = l.filter(k => /does nothing/.test(k.a || '')).map(k => k.n), sold = l.filter(k => /does nothing/.test(KSBDPlay.bag.tagWhy(w, k.n))).map(k => k.n); return [said, l.length]; }), [await p.evaluate(() => ['Chopping', 'Concealable', 'Defensive', 'Worn'].filter(t => /does nothing/.test(KSBDPlay.bag.tagWhy({ tags: [], kinds: [], ranged: true }, t)))), 17]);
    A(await p.evaluate(() => { const m = document.querySelector('.kpar-shop .kp-mbox'); return m.scrollWidth <= m.clientWidth; }), 'the shop still fits');
    // buying still works, and the words are marked once after the shop is drawn again
    await press('[data-arena=buy][data-id="w:Knife"]'); A(await shut(), 'the note goes when the shop is drawn again'); A((await purse()) < 999); A.equal(await kw('Knife', 'Thrown').count(), 1); await press('[data-arena=hold][data-v=on]');
    for (const t of ['relics', 'sell']) { await press('[data-arena=shoptab][data-id=' + t + ']'); await shot(t); if (t === 'relics') { A.match(await open(p.locator('.kpar-shelf p .kw[data-kw="Defensive"], .kpar-shelf p .kw[data-kw="Chopping"]').first()), idle, 'a relic\'s tags too'); A.equal(await p.locator('.kpar-shelf .kw', { hasText: /^Heavy$/ }).count(), 0, 'not heavy armour'); } if (process.env.LIST) console.log(t, await p.evaluate(() => [...document.querySelectorAll('.kpar-shop .kw')].map(e => e.textContent + ' <' + e.parentNode.textContent.slice(0, 90) + '>').join('\n'))); }
    A.match(await open(kw('Knife', 'Thrown')), /Melee that can/); await press('[data-arena=shoptab][data-id=use]'); if (process.env.LIST) console.log('use', await p.evaluate(() => [...document.querySelectorAll('.kpar-shop .kw')].map(e => e.textContent + ' <' + e.parentNode.textContent.slice(0, 120) + '>').join('\n')));
    await press('[data-arena=shopshut]'); A(await shut());
    // the trophies
    await p.evaluate(() => { const x = KSBDPlay.campaigns.arena, a = x.run().arena; a.trophy = KSBDPlay.bag.offer([Object.keys(a.heroes)[0]], true); a.took = []; KSBDPlay._t.render(); });
    A.match(await open(p.locator('.kpar-relic .kpr-word .kw').first()), /^(Epic|Legendary)/); await shot('trophies');
    await p.evaluate(() => { KSBDPlay.ui.setup.camp.arena.trophy = []; KSBDPlay._t.render(); });
    // the bag, between battles and in one
    await p.evaluate(k => KSBDPlay.bag.click({ bag: 'open', k }), K); A.match(await open(p.locator('.kpb-slot .kw[data-kw="Concealable"]').first()), idle); await shot('bag'); A.match(await open(p.locator('.kpb-item .kw[data-kw="Thrown"]').first()), /Melee that can/); await press('[data-bag=close]');
    await p.evaluate(k => { KSBDPlay.bag.prize(k, 'Whip', 'weapon'); KSBDPlay.bag.prize(k, 'Hook sword', 'weapon'); }, K); const wield = n => p.evaluate(([k, n]) => { const it = KSBDPlay.bag.packOf(k).items.find(x => x.of === n); KSBDPlay.bag.op({ op: 'on', k, id: it.id }); }, [K, n]);
    await wield(phone ? 'Whip' : 'Hook sword'); await press('[data-cmd=start]'); await p.waitForFunction(() => { const g = KSBDPlay.state(); return g && !g.over && g.waiting; });
    // what the notes say of the app's fights is so. Once one of these fails, the app has caught up with the rules: take its line out of IN_APP in hooks/keywords.py
    const u = await p.evaluate(() => { const u = KSBDPlay.state().units.find(u => u.side === 'pc' && !u.crew); return { reach: u.reach, pull: u.pulling, hook: u.hooked }; }); if (phone) A.deepEqual(u, { reach: 0, pull: true, hook: false }); else { A.equal(u.hook, true); A.match(await p.locator('[data-act="Hook"]').first().innerText(), /\b3\b/); }
    await p.evaluate(k => KSBDPlay.bag.click({ bag: 'look', k }), K); /* its button hides while the first dice roll */ await open(p.locator('.kpb-bag .kw').first()); await shot('bag-fight'); await p.keyboard.press('Escape'); A(await shut());
    await c.close();
  };
  await Promise.all([run('wide', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined })]);
  A.deepEqual(errs, []); console.log('ok: the words in the shop, the bags and the trophies'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
