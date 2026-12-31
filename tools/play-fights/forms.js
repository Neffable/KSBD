// Changing Form in the middle of a fight, from the creator to the button
// (styles.md#change-form). A character who knows every style is built in the
// creator, copied to play mode, and changed through every Form in turn: in each
// one they must be exactly who they'd be if they had started the fight in it.
// Then the button itself, on a desktop and a phone, with Undo.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/forms.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  // a hero from the first template, who also knows these trees (all of them: every node)
  const build = async (p, trees, form, armour) => {
    await p.goto(U + '/rules/creator/');
    await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.evaluate(([trees, form, armour]) => {
      const D = JSON.parse(document.getElementById('ksbd-creator-data').textContent), key = Object.keys(localStorage).find(k => { try { return JSON.parse(localStorage[k]).nodes; } catch (e) { return 0; } }), s = JSON.parse(localStorage[key]);
      s.name = 'Ama Vantablack'; s.tier = 5; s.gm = true; s.nodes = {};
      D.trees.forEach(t => { if (t.kind === 'style' ? !trees || trees.includes(t.name) : t.kind === 'companion' && !trees) s.nodes[t.name] = ['root'].concat(t.nodes.map(n => n.name), 'cap'); });
      s.form = form; s.loadout = []; s.weapon.kinds = ['Unarmed']; s.weapon.name = 'Bare hands'; s.armour = armour || 'None';
      window.addEventListener('beforeunload', () => localStorage.setItem(key, JSON.stringify(s))); // after the page's own last save
    }, [trees, form, armour]);
    await p.reload(); await p.waitForTimeout(300);
    return p.evaluate(() => { const r = JSON.parse(localStorage['ksbd-play-roster-v1'] || '{}'), c = Object.values(r).find(x => x.name === 'Ama Vantablack'); return c && { id: c.id, form: c.form, forms: c.alts.map(a => a.form), size: JSON.stringify(c).length, burden: c.burden }; });
  };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.stack));
  const who = await build(p, null, 'Sword Law');
  A(who && who.form === 'Law of Shape', 'the character reached play mode'); A(who.forms.length > 23, 'with every Form: ' + who.forms.length);
  A.equal(who.burden, 2, 'Burden is their dots of Resources and Artifact (the template has Artifact 2)');
  await p.goto(U + '/rules/play/');
  const bad = await p.evaluate(async id => {
    const K = KSBDPlay, X = K._t, key = 'c:' + id, h = K.heroes[key], out = [], home = h.form;
    const start = () => { K.setup({ party: { [key]: 'ai' }, enc: 'bridge', ask: false, speed: 0, wounds: {}, seen: { [key]: 1 }, tier: 0 }); const G = K.state(); G.token = {}; G.round = 1; const u = G.units.find(x => x.key === key); G.turn = X.newTurnCtx(u, 2); return u; };
    // who they are in a Form: the numbers, everything always on, every interrupt
    const seen = u => JSON.stringify({ form: u.form, Def: u.Def, armor: u.armor, guard: u.guard - (u.vowOn ? 1 : 0), edge: u.edge, maxHP: u.maxHP, vigmax: u.vigmax, has: Object.keys(u.has).filter(k => k !== home && k !== u.form).sort(), gp: u.gp.map(c => c.src + JSON.stringify(Object.assign({}, c, { src: 0 }))).sort(), gints: u.gints.map(c => c.src).sort(), riders: Object.keys(u.riders).sort(), tags: u.atags.slice().sort(), gacts: u.gacts.slice().sort() });
    // the same character, saved with another Form as the one they start in
    const fresh = {}, RK = 'ksbd-play-roster-v1', kept = localStorage[RK];
    for (const a of h.alts) {
      const r = JSON.parse(kept), c = r[id], x = c.alts.find(q => q.form === a.form);
      r[id] = Object.assign({}, c, x, { plan: Object.assign({}, c.plan, x.plan || {}), alts: [] });
      localStorage[RK] = JSON.stringify(r); fresh[a.form] = seen(start());
    }
    localStorage[RK] = kept;
    const u = start(); let s = 7, none = ''; const F = h.alts.map(a => a.form);
    const walk = F.concat(Array.from({ length: 80 }, () => F[(s = (s * 1103515245 + 12345) & 0x7fffffff) % F.length]));
    for (const f of walk) {
      if (f === (u.form || u.formOff)) continue;
      const from = u.form || 'none', F0 = u.F, hp = u.HP; await X.changeForm(u, f);
      if (u.HP > hp) out.push(from + ' > ' + f + ': healed ' + (u.HP - hp));
      if (u.F > F0) out.push(from + ' > ' + f + ': gained Flame');
      const now = seen(u);
      if (now !== fresh[f]) { const a = JSON.parse(now), c = JSON.parse(fresh[f]); out.push(from + ' > ' + f + ': ' + Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(c[k])).map(k => k + ' ' + (Array.isArray(a[k]) ? 'extra ' + a[k].filter(x => !c[k].includes(x)) + ' missing ' + c[k].filter(x => !a[k].includes(x)) : a[k] + ' for ' + c[k])).join('; ').slice(0, 300)); }
      // drop it (styles.md#drop-form): the same person in no Form, whichever one they came from
      if (walk.indexOf(f) % 2 && f !== walk[0]) continue;
      const F1 = u.F, hp1 = u.HP; await X.changeForm(u, 'No Form'); const bare = seen(u), q = JSON.parse(bare);
      none = none || bare; if (bare !== none) out.push(f + ' > none: differs from the first drop');
      if (u.form || u.F > F1 || u.HP > hp1 || ['Def', 'guard', 'edge', 'armor', 'vigmax'].some(k => q[k] !== h.none[k])) out.push(f + ' > none: ' + bare.slice(0, 120) + ' for ' + JSON.stringify(h.none).slice(0, 120));
    }
    if (!none) out.push('never dropped a Form');
    return out;
  }, who.id);
  A.deepEqual([...new Set(bad)], []);
  // Demon Flips the Cart's fire stays lit in every other Form: its strength (the best of the styles' damage, 3 at
  // least with the fists, less what a Form like Road Stance takes off), and its hunger. Ki Rata shuts out the strength.
  // Damage on the card that only a blade gets (Sword Law's Form) is lost by these fists, so it comes off the 3.
  const fire = await p.evaluate(async id => {
    const K = KSBDPlay, X = K._t, key = 'c:' + id, h = K.heroes[key], out = [];
    K.setup({ party: { [key]: 'ai' }, enc: 'bridge', ask: false, speed: 0, wounds: {}, seen: { [key]: 1 }, tier: 0 });
    const G = K.state(); G.token = {}; G.round = 1; const u = G.units.find(x => x.key === key); G.turn = X.newTurnCtx(u, 2);
    const edge = () => X.gsum(u, 'edge', 'strike', null, {}).n;
    for (const f of h.alts.map(a => a.form).filter(f => f !== 'Kindled Flesh')) {
      await X.changeForm(u, 'Kindled Flesh'); X.setFire(u, true); u.fuel = 3; await X.changeForm(u, f); u.atags = ['Unarmed'];
      const lost = u.gp.reduce((n, c) => c.x === 'edge' && c.inNumbers && [].concat(c.tag || []).includes('Bladed') ? n + (+c.n || 0) : n, 0);
      const on = edge(); await X.burnFuel(u); const fuel = u.fuel; u.lit = false; const off = edge();
      if (fuel !== 2 || (f === 'Single Point' ? on !== off : on < Math.min(3 - lost, off + 3) || on < off || on > off + 3)) out.push([f, off, on, fuel].join(' '));
    }
    return out;
  }, who.id);
  A.deepEqual(fire, [], 'the fire in other Forms: ' + fire.join('; '));
  console.log('every Form matches a fresh start in it (' + who.forms.length + ' Forms, ' + Math.round(who.size / 1024) + ' KB)');
  await ctx.close();

  // ---- armour in a Form (styles.md#armour-in-a-form): Sword Law allows any, Pankrash light, Ki Rata none
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.on('pageerror', e => errs.push('armour: ' + e.stack));
    const key = 'ksbd-creator-v1', three = ['Ki Rata', 'Pankrash Circle Fighting', 'Sword Law'];
    const wear = async (armour, override) => {
      await p.evaluate(([key, armour, override]) => { const s = JSON.parse(localStorage[key]); s.armour = armour; s.override = !!override; window.addEventListener('beforeunload', () => localStorage.setItem(key, JSON.stringify(s))); }, [key, armour, override]);
      await p.reload(); await p.waitForTimeout(300); return p.evaluate(key => JSON.parse(localStorage[key]).form, key);
    };
    const id = (await build(p, three, 'Ki Rata')).id;
    A.equal(await wear('None'), 'Ki Rata');
    A.notEqual(await wear('Light'), 'Ki Rata', 'no Ki Rata in light armour'); A.equal(await wear('Heavy'), 'Sword Law', 'only Sword Law in plate');
    if (shots) await p.screenshot({ path: path.join(shots, 'armour-creator.png') });
    A.equal(await wear('None'), 'Ki Rata', 'the stance they picked comes back with the armour off');
    A.equal(await wear('Heavy', true), 'Ki Rata', 'the GM override lifts the limit'); A.equal(await wear('Heavy'), 'Sword Law');
    // play mode: the other two are listed, say why, and can't be picked
    await p.goto(U + '/app/'); await p.evaluate(id => KSBDPlay.setup({ party: { ['c:' + id]: 'me' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }), id);
    await p.locator('.kp-stance').first().click();
    A.equal(await p.locator('.kp-stbox [data-form]:not([disabled])').count(), 0); A.match(await p.locator('.kp-stbox').innerText(), /it doesn.t allow heavy armour/);
    if (shots) await p.screenshot({ path: path.join(shots, 'armour-play.png') });
    A.deepEqual(await p.evaluate(() => { const w = KSBDPlay._t.armWhy, l = ['', 'light armour', 'heavy armour']; return ['Single Point', 'The Circle', 'Law of Shape'].map(f => l.map(g => +!w(f, g)).join('')); }), ['100', '110', '111']);
    await c.close(); console.log('armour limits hold in the creator and in play');
  }

  // the button
  const run = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    const shot = async n => { if (shots) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(shots, 'form-' + n + '-' + tag + '.png') }); } };
    const who = await build(p, ['Ki Rata', 'Head of John', 'Diamond Soul'], 'Ki Rata');
    A.deepEqual(who.forms, ['Single Point', 'Studded Skull', 'Gem Skin']);
    await p.goto(U + '/app/');
    await p.evaluate(id => KSBDPlay.setup({ party: { ['c:' + id]: 'me' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }), who.id);
    const me = () => p.evaluate(() => { const u = KSBDPlay.state().units.find(x => x.side === 'pc'); return { form: u.form, armor: KSBDPlay._t.armorOf(u), exposed: !!u.st.Exposed, acts: (KSBDPlay.state().turn || {}).acts, hurt: u.maxHP - u.HP, prone: !!u.st.Prone }; });
    const tile = p.locator('.kp-stance').first(), says = () => tile.innerText();
    // alone in the party, so nobody asks who acts next
    await tile.waitFor({ timeout: 8000 }); const a = await me(); A.equal(a.form, 'Single Point');
    // the wide button names the stance and what it does; the list has the others, and none of them is an action tile
    A(/Single Point/.test(await says()) && (await says()).length > 60, await says()); A.equal(await p.locator('[data-act="Change Form"]').count(), 0);
    const box = await tile.boundingBox(), par = await tile.evaluate(e => e.parentNode.clientWidth); A(box.width > par * (await tile.evaluate(e => !!e.closest('.kpa-picks')) ? 0.38 : 0.85), 'wide: ' + box.width + ' of ' + par); // on phones the target is beside it
    await p.mouse.move(5, 5); await shot('turn'); await tile.click(); await shot('pick');
    A.deepEqual(await p.locator('.kp-stbox [data-form]').evaluateAll(l => l.map(e => e.dataset.form)), ['Studded Skull', 'Gem Skin']);
    await p.locator('[data-stance=close]').click(); A.equal((await me()).acts, 2, 'looking is free'); await p.keyboard.press('s');
    await p.locator('.kp-stbox [data-form="Studded Skull"]').click(); // off the map: resting on a hero opens their card
    await p.mouse.move(5, 5); await p.waitForTimeout(400);
    const n = await me(); A.equal(n.form, 'Studded Skull'); A.deepEqual([n.hurt, n.prone], [0, false], 'changing Form is not a fall'); A(n.armor === a.armor && n.acts === 1, JSON.stringify([a, n]));
    // they know all of Ki Rata, so Monk's Silence holds the focus that leaving would break
    A(await p.evaluate(() => KSBDPlay.state().log.some(l => /changing Form, but keeps their focus/.test(l.html)))); await shot('changed');
    A(/Studded Skull/.test(await says()));
    // once a turn: the list still opens, to read, but nothing on it can be picked
    await tile.click(); A.equal(await p.locator('.kp-stbox [data-form]:not([disabled])').count(), 0); A(/already changed/.test(await p.locator('.kp-stbox').innerText())); await p.keyboard.press('Escape'); A.equal(await p.locator('.kp-stbox').count(), 0);
    await p.keyboard.press('u'); await p.waitForTimeout(400); A.deepEqual(await me(), a);
    // drop it, for free, from the top of the list, and take another up
    await tile.click(); await shot('drop'); await p.locator('[data-stance=drop]').click(); await p.mouse.move(5, 5); await p.waitForTimeout(300);
    const o = await me(); A(!o.form && o.acts === 2, JSON.stringify(o)); A(/No Form/.test(await says()), await says()); await shot('none');
    await tile.click(); A.equal(await p.locator('[data-stance=drop]').count(), 0); A.deepEqual(await p.locator('.kp-stbox [data-form]').evaluateAll(l => l.map(e => e.dataset.form)), ['Single Point', 'Studded Skull', 'Gem Skin']); await shot('back');
    await p.keyboard.press('Escape'); await p.keyboard.press('u'); await p.waitForTimeout(400); A.deepEqual(await me(), a);
    // Gem Skin goes away and comes back from the same list, for free
    await tile.click(); await p.locator('.kp-stbox [data-form="Gem Skin"]').click(); await p.mouse.move(5, 5); await p.waitForTimeout(300); await tile.click(); await p.locator('[data-stance=gem]').click(); await p.mouse.move(5, 5); await p.waitForTimeout(300);
    const g = await me(); A(!g.form && g.acts === 1, JSON.stringify(g)); A(/Gem Skin \(off\)/.test(await says()), await says());
    // a fight saved while the Form's name stood in for their height: HP and vigor were saved as null
    const old = await p.evaluate(() => {
      const K = KSBDPlay, d = K.saved(), c = d.units.find(x => x.side === 'pc'); delete c.inForm; c.alt = c.form = 'Gem Skin'; c.HP = c.vig = null; K.state().token = {};
      K.resume(d); const u = K.state().units.find(x => x.side === 'pc'); return [u.HP === u.maxHP, u.vig, u.alt === undefined, u.inForm, K._t.heroNow(u).form];
    });
    A.deepEqual(old, [true, 0, true, 'Gem Skin', 'Gem Skin']);
    // no stance takes a loadout slot in the creator
    A.equal(await p.evaluate(() => Object.values(JSON.parse(localStorage['ksbd-play-roster-v1'])).some(c => c.loadout.some(n => c.alts.map(x => x.form).includes(n)))), false);
    await c.close();
  };
  await run('desktop', { viewport: { width: 1440, height: 900 } });
  await run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined });
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
