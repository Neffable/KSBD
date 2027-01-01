// The character builder inside the app: opened from the title screen, it makes a
// character that is then ready to fight, without leaving /app/.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/creator.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const run = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage();
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    p.on('response', r => { if (r.url().startsWith(U) && r.status() >= 400) errs.push(tag + ': ' + r.status() + ' ' + r.url()); });
    const shot = n => shots ? p.screenshot({ path: path.join(shots, n + '-' + tag + '.png') }) : null;
    await p.goto(U + '/app/'); await p.waitForTimeout(800); await shot('title');
    A(await p.evaluate(() => document.querySelector('.kg-tbody').getBoundingClientRect().top <= document.querySelector('.kg-item').getBoundingClientRect().top), 'the menu is cut off at the top');
    // the last line of the title screen can still be reached
    A(await p.evaluate(() => { const t = document.querySelector('.kg-tbody'); t.scrollTop = 1e5; return document.querySelector('.kg-credit').getBoundingClientRect().bottom <= innerHeight + 1; }));
    await p.locator('.kg-item', { hasText: 'Character builder' }).click();
    await p.waitForURL(U + '/app/creator/');
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the builder is wider than the screen');
    A(await p.evaluate(() => [...document.querySelectorAll('.kc-step')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; })), 'a step is off the screen');
    await shot('builder');
    // a new character starts with every Attribute at 1 and 3 dots a group to place; a build saved before Attributes existed stays at 2
    const dots = () => p.evaluate(() => [...document.querySelectorAll('.kc-attr .kc-dots')].map(d => d.querySelectorAll('.on').length));
    const step = () => p.locator('#ksbd-creator .kc-step', { hasText: /Attributes|Actions/ }).first().click();
    await step(); A.deepEqual(await dots(), [1, 1, 1, 1, 1, 1]);
    const count = () => p.evaluate(() => document.querySelector('#ksbd-creator .kc-panel').textContent.match(/\d \/ 3 ?dots/g).map(t => t[0]).join());
    A.equal(await count(), '0,0'); await shot('attributes');
    for (const n of ['Might 3', 'Grace 2']) await p.locator('.kc-attr [aria-label="' + n + '"]').click();
    A.deepEqual(await dots(), [3, 2, 1, 1, 1, 1]);
    A.equal(await count(), '3,0');
    const fresh = await p.evaluate(() => { const o = {}; for (const k of Object.keys(localStorage)) o[k] = localStorage[k]; return o; });
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) { let s; try { s = JSON.parse(localStorage[k]); } catch (e) { continue; } if (s && s.v === 1 && s.attributes) { delete s.attributes; localStorage[k] = JSON.stringify(s); } } });
    await p.reload(); await step(); A.deepEqual(await dots(), [2, 2, 2, 2, 2, 2]);
    await p.evaluate(o => { for (const k in o) localStorage[k] = o[k]; }, fresh); await p.reload(); await step(); A.deepEqual(await dots(), [3, 2, 1, 1, 1, 1]);
    await p.locator('#ksbd-creator .kc-step').first().click();
    await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.locator('#ksbd-creator [data-act=tab][data-v=origin], #ksbd-creator .kc-step').first().click();
    const field = p.locator('#ksbd-creator [data-k=name]');
    await field.first().fill('Ama Vantablack'); await field.first().blur();
    await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Martial/ }).first().click(); await shot('trees');
    // its links and share link lead to the rules pages
    const steps = p.locator('#ksbd-creator .kc-step');
    for (let i = 0; i < await steps.count(); i++) {
      await steps.nth(i).click();
      const bad = await p.evaluate(async () => { const o = []; for (const a of document.querySelectorAll('#ksbd-creator a[href], .ka-top a')) if (!(await fetch(a.href)).ok) o.push(a.href); return o; });
      A.deepEqual(bad, []);
    }
    await p.locator('.ka-top a').click(); await p.waitForURL(U + '/app/');
    await p.locator('[data-game=new]').click(); await p.locator('[data-game=tab][data-k=party]').click();
    A.match(await p.locator('.kp-setup').innerText(), /Ama Vantablack/);
    A(await p.locator('.kp-setup a[href="creator/"]').count(), 'the party screen links to the builder in the app');
    await c.close();
  };
  await run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined });
  await run('sideways', { ...devices['iPhone 13 landscape'], defaultBrowserType: undefined });
  await run('desktop', { viewport: { width: 1440, height: 900 } });
  // characters saved while Fierce Horse Soul was a full style (it's a companion art now): they keep
  // what still exists, get the XP of the rest back, and need another style's Form
  const FHS = 'Fierce Horse Soul', FIVE = 'Five Elements Internal Technique';
  // Five Elements, the circle: what a new character can learn, in which order, and what comes free
  const circle = async () => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('circle: ' + e.stack));
    await p.goto(U + '/rules/creator/');
    const out = await p.evaluate(() => {
      const K = KSBDCreator, F = 'Five Elements Internal Technique', E = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'], own = () => K.S.nodes[F].slice();
      const fresh = (T, nodes, more) => { K.use(K.fromSaved(Object.assign(K.blank(), { tier: T, xpEarned: 200, nodes: { [F]: nodes } }, more))); K.render(); };
      const press = id => { K.view(F); K.S.tab = 'trees'; K.S.treeView = 'list'; K.render(); document.querySelector('#ksbd-creator .kc-node[data-v="' + id + '"]').click(); };
      const open = () => E.filter(e => !K.has(F, 'Answer in ' + e) && !K.nodeGate(F, 'Answer in ' + e)), o = {};
      const old = K.blank(); delete old.circle; old.nodes = { [F]: ['root', 'Answer in Wood', 'Answer in Metal'] }; K.use(K.fromSaved(old)); K.view(F); K.S.tab = 'trees'; K.render();
      o.told = K.S.newCircle && /circle now/.test(document.querySelector('.kc-respread').textContent); o.kept = own();
      fresh(5, ['root']); const start = K.xpLeft() + 3; o.starts = open().length;
      press('Answer in Wood'); o.second = open(); const before = K.xpLeft();
      press('Answer in Fire'); o.pair = K.has(F, 'One Feeds the Other'); o.free = before - K.xpLeft() - 3;
      K.owned(F).splice(K.owned(F).indexOf('Answer in Fire'), 1); K.render(); o.notYet = K.nodeGate(F, 'Answer in Earth'); press('Answer in Fire');
      ['Earth', 'Metal', 'Water'].forEach(e => press('Answer in ' + e)); o.closed = K.has(F, 'Each Feeds the Next'); o.cap = K.nodeGate(F, 'cap'); press('cap'); o.xp = start - K.xpLeft();
      ['Shelter of the Branches', 'Fire Finds Fuel', 'The Mountain Leans', 'Filed to an Edge', 'Water Takes Any Shape'].forEach(press); const whole = start - K.xpLeft();
      fresh(5, ['root', 'Answer in Wood', 'Answer in Fire', 'Answer in Earth', 'cap']); press('Answer in Fire'); o.forgot = own();
      fresh(2, ['root'].concat(E.map(e => 'Answer in ' + e))); o.wait = K.has(F, 'Each Feeds the Next'); K.S.tier = 3; K.render(); o.later = K.has(F, 'Each Feeds the Next'); o.whole = whole;
      fresh(1, ['root'].concat(E.map(e => 'Answer in ' + e))); press('Answer in Wood'); press('One Feeds the Other'); o.stays = own();
      return o;
    });
    await c.close(); return out;
  };
  const oldSave = async (nodes, form, loadout, more) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('old save: ' + e.stack));
    await p.goto(U + '/rules/creator/'); await p.locator('#ksbd-creator [data-act=template]').first().click();
    const key = await p.evaluate(([nodes, form, loadout, more]) => {
      const key = Object.keys(localStorage).find(k => { try { return JSON.parse(localStorage[k]).nodes; } catch (e) { return 0; } }), s = JSON.parse(localStorage[key]);
      Object.assign(s, { name: 'Old Hand', tier: 5, nodes, form, loadout: loadout || [] }, more);
      window.addEventListener('beforeunload', () => localStorage.setItem(key, JSON.stringify(s)));
      return key;
    }, [nodes, form, loadout, more]);
    await p.reload(); await p.waitForTimeout(300);
    await p.locator('#ksbd-creator .kc-step').nth(1).click(); // any press saves the build as the page now reads it
    const out = await p.evaluate(key => { const s = JSON.parse(localStorage[key]), h = Object.values(JSON.parse(localStorage['ksbd-play-roster-v1'] || '{}')).find(x => x.name === 'Old Hand'); return { xpLeft: h && h.xpLeft, nodes: s.nodes, form: s.form, loadout: s.loadout, newRoads: s.newRoads, newWeb: s.newWeb, newRings: s.newRings, newSea: s.newSea, newPoint: s.newPoint, newWings: s.newWings, newMoon: s.newMoon, newFire: s.newFire, newWall: s.newWall, newHeart: s.newHeart, newFlake: s.newFlake, newOak: s.newOak, newSpiral: s.newSpiral, newBow: s.newBow, newEight: s.newEight, oldFist: s.oldFist, newRain: s.newRain, newStairs: s.newStairs, newPalms: s.newPalms, newShard: s.newShard, newPlant: s.newPlant, newEyes: s.newEyes, gave: s.gave, gaveNote: s.gaveNote, newSwings: s.newSwings, newCuts: s.newCuts, play: h && { edge: h.edge, form: h.form, clan: h.clan, abil: h.abil, actions: h.plan.actions.map(x => x.name) } }; }, key);
    await c.close(); return out;
  };
  const full = ['root', 'Chariot Sprint', 'Never Tires', 'Run It Down', 'Herd Sense', 'Close and Pin', 'Without Harm', 'Quelling Finger', 'Quarry Taken', 'Constitution', 'Hardship', 'Store the Breath', 'Evil-Quelling Fist', 'cap'];
  const kept = ['root', 'Unlimited Chariot', 'Run It Down', 'Close and Pin', 'Without Harm', 'Hardship', 'Store the Breath', 'Evil-Quelling Fist', 'cap'];
  let old = await oldSave({ [FHS]: full, 'Sword Law': ['root', 'Naked Instrument'] }, FHS, ['t:' + FHS + ':Close and Pin', 't:' + FHS + ':cap'], { chains: undefined });
  A.deepEqual(old.nodes[FHS], kept); A.equal(old.form, 'Sword Law'); A.deepEqual(old.loadout, []);
  A.equal(old.play.form, 'Law of Shape'); ['Close and Pin', 'Evil-Quelling Fist', 'The Ten-Thousand-Year Evil-Quelling Fist'].forEach(n => A(old.play.actions.includes(n), n + ' is ready without a loadout slot'));
  // the three chains (31 December 2026): a hunter who opened the Fist the old way keeps it, and still has it next time; a new one needs a whole chain
  const HALF = ['root', 'Unlimited Chariot', 'Run It Down', 'Store the Breath', 'Hardship', 'Evil-Quelling Fist'];
  old = await oldSave({ [FHS]: HALF, 'Sword Law': ['root'] }, 'Sword Law', [], { chains: undefined }); A.deepEqual(old.nodes[FHS], HALF); A.equal(old.oldFist, true);
  old = await oldSave({ [FHS]: HALF, 'Sword Law': ['root'] }, 'Sword Law', [], { oldFist: true }); A.deepEqual(old.nodes[FHS], HALF);
  A.deepEqual((await oldSave({ [FHS]: HALF, 'Sword Law': ['root'] }, 'Sword Law')).nodes[FHS], HALF.slice(0, 5));
  old = await oldSave({ [FHS]: ['root', 'Store the Breath', 'Hardship', 'Breath Mends Body', 'Evil-Quelling Fist', 'cap'], 'Sword Law': ['root'] }, 'Sword Law'); A.equal(old.nodes[FHS].length, 6); A.equal(old.oldFist, false);
  // the gate (31 December 2026): Every Step Followed is Stand in the Gate now, and Blood Bridle Reversal alone opens the Fist
  old = await oldSave({ [FHS]: ['root', 'Unlimited Chariot', 'Run It Down', 'Every Step Followed', 'Evil-Quelling Fist', 'cap'], 'Sword Law': ['root'] }, 'Sword Law'); A.deepEqual(old.nodes[FHS], ['root', 'Unlimited Chariot', 'Run It Down', 'Stand in the Gate', 'Evil-Quelling Fist', 'cap']);
  const BB = ['root', 'Close and Pin', 'Without Harm', 'Blood Bridle Reversal', 'Shut the Gate', 'Evil-Quelling Fist', 'cap'];
  old = await oldSave({ [FHS]: BB, 'Sword Law': ['root'] }, 'Sword Law'); A.deepEqual(old.nodes[FHS], BB);
  old = await oldSave({ [FHS]: full }, FHS, [], { chains: undefined }); // the only style they had
  A.deepEqual(old.nodes, { [FHS]: kept }); A.equal(old.form, '');
  old = await oldSave({ [FIVE]: ['root', 'Answer in Wood'], [FHS]: full, 'Sword Law': ['root'] }, 'Sword Law', [], { circle: 0 }); // one companion art each
  A.deepEqual(old.nodes, { [FIVE]: ['root'], 'Sword Law': ['root'] });
  // Five Elements became a circle (30 December 2026): the practice stays, the rest comes back as XP, and it's said once
  const cp = await circle();
  A.deepEqual(cp, { told: true, kept: ['root'], starts: 5, second: ['Fire'], pair: true, free: 0, notYet: 'Needs Answer in Fire.', closed: true, cap: '', xp: 25, forgot: ['root', 'Answer in Wood'],
    wait: false, later: true, whole: 45, stays: ['root', 'Answer in Fire', 'Answer in Earth', 'Answer in Metal', 'Answer in Water', 'One Feeds the Other'] }, JSON.stringify(cp));
  // a weapon has one kind (1 January 2027): picking one clears the other, in either hand, and an old save with two keeps one
  const kinds = async () => {
    const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage(); p.on('pageerror', e => errs.push('kinds: ' + e.stack));
    await p.goto(U + '/app/creator/');
    const out = await p.evaluate(() => {
      const K = KSBDCreator, W = 'Pattram Sword Hand', use = (w, more) => { K.use(K.fromSaved(Object.assign(K.blank(), { tab: 'gear' }, more, { weapon: Object.assign(K.blank().weapon, w) }))); K.render(); return K.S.weapon.kinds.join(); };
      const press = (act, v) => { document.querySelector('#ksbd-creator [data-act=' + act + '][data-v=' + v + ']').click(); return [...document.querySelectorAll('#ksbd-creator [data-act=' + act + '].on')].map(e => e.dataset.v).join(); }, two = ['Bladed', 'Unarmed'];
      const o = { saved: [use({ name: 'Devil claws', kinds: two }), use({ name: 'Fists', kinds: two }), use({ name: 'Heirloom sword', kinds: two }), use({ name: 'Mercy', kinds: two }), use({ name: 'Mercy', kinds: two }, { form: W, nodes: { [W]: ['root'] } })] };
      o.pattram = K.S.form === W && /Unarmed, Bladed/.test(document.querySelector('#ksbd-creator .kc-panel').textContent); // their Form still makes it both
      use({}); o.main = ['Bladed', 'Unarmed', 'Bow', 'Bow', 'Bladed'].map(v => press('wkind', v));
      document.querySelector('#ksbd-creator [data-act=hand][data-v=weapon]').click(); o.off = ['Bow', 'Bladed', 'Unarmed'].map(v => press('hkind', v));
      const share = () => /Bladed, Unarmed/.test(document.querySelector('#ksbd-creator .kc-panel').textContent), alone = share(); press('htag', 'Paired'); o.both = [alone, share()]; // a second weapon shares its tags only if it's Paired
      return o;
    });
    if (shots) { await p.locator('#ksbd-creator [data-act=wkind]').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(shots, 'kinds.png') }); }
    await c.close(); return out;
  };
  const kd = await kinds();
  A.deepEqual(kd, { saved: ['Unarmed', 'Unarmed', 'Bladed', 'Bladed', 'Unarmed'], pattram: true, main: ['Bladed', 'Unarmed', 'Bow', '', 'Bladed'], off: ['Bow', 'Bladed', 'Unarmed'], both: [false, true] }, JSON.stringify(kd));
  // Krayu Mat became a way out of the armour (31 December 2026): the Form and what another tree needs stay, the rest comes back as XP, once
  const KM = 'Krayu Mat', ANGEL = { origin: 'Angel' };
  // until January 2027 the style had a longer name
  { const WAS = 'Krayu Mat and Aguray Mat', o = await oldSave({ [WAS]: ['root', 'Petal Shield', 'First Feather'] }, WAS, [WAS + '::Petal Shield'], { ...ANGEL, wings: 1 });
    A.deepEqual(o.nodes, { [KM]: ['root', 'Petal Shield', 'First Feather'] }); A.equal(o.play.form, 'Resplendent Soul'); }
  old = await oldSave({ [KM]: ['root', 'Law in the Bones', 'Doom Is Near', 'Carried Out of It', 'Soul for Tinder', 'First Feather'], 'Ki Rata': ['root'] }, KM, ['t:' + KM + ':Soul for Tinder'], { origin: 'Angel', wings: undefined });
  A.deepEqual(old.nodes[KM], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newWings, true); A.equal(old.play.form, 'Resplendent Soul');
  old = await oldSave({ [KM]: ['root'] }, KM, [], { origin: 'Angel', wings: undefined }); A.equal(old.newWings, false);
  const FLY = ['root', 'First Feather', 'Twin Soul Form', 'Burst the Seams', 'Descend Like Judgment', 'Long Feathers', 'The Wing Closes', 'Eyes in the Wings', 'Soul for Tinder', 'Petal Shield', 'Pyre', 'The Holy Plum Blossom', 'cap'];
  old = await oldSave({ [KM]: FLY }, KM, [], ANGEL); A.deepEqual(old.nodes[KM], FLY); A.equal(old.newWings, false); // four wings and the flower open the capstone
  // two of its upgrades went on 1 January 2027: everything else stays, and their XP comes back
  { const was = await oldSave({ [KM]: FLY.concat('Both Souls Strike', 'Nothing Left but Fire', 'Stiff Sadness') }, KM, [], ANGEL); A.deepEqual(was.nodes[KM], FLY); A.equal(was.xpLeft, old.xpLeft); A(Number.isFinite(was.xpLeft)); }
  old = await oldSave({ [KM]: FLY.filter(n => n !== 'Pyre') }, KM, [], ANGEL); A(!old.nodes[KM].includes('The Holy Plum Blossom') && !old.nodes[KM].includes('cap'), 'two petals open no flower, and four wings no capstone: ' + old.nodes[KM]);
  old = await oldSave({ [KM]: ['root', 'Descend Like Judgment', 'Burst the Seams', 'Six Wings'] }, KM, [], ANGEL); A.deepEqual(old.nodes[KM], ['root']); // no stage can be skipped
  // Leisure Kicks as a staircase of thirty (1 January 2027): the Form stays and the rest comes back once
  const LK = 'Leisure Kicks', CLIMB = ['root', 'Is That All?', 'Fine Silk', 'Too Angry to Aim', 'Mock the Fallen', 'Kick Their Pride', 'Pour Another', 'Den of Sin', 'You Started This', "Don't Touch the Silk", 'Shame', 'cap'];
  old = await oldSave({ [LK]: ['root', 'Flicker Kick', 'Two Kicks', 'Hands in Sleeves', 'Shame'] }, LK, ['t:' + LK + ':Two Kicks'], { stairs: 1 });
  A.deepEqual(old.nodes[LK], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newStairs, true); A.equal(old.play.form, 'Beneath My Feet');
  old = await oldSave({ [LK]: ['root'] }, LK, [], { stairs: undefined }); A.equal(old.newStairs, false);
  old = await oldSave({ [LK]: CLIMB }, LK); A.deepEqual(old.nodes[LK], CLIMB); A.equal(old.newStairs, false); // one colour all the way, and Shame alone opens the door
  A.deepEqual((await oldSave({ [LK]: CLIMB.filter(n => n !== 'Shame').concat('Rain of Heels') }, LK)).nodes[LK], CLIMB.filter(n => n !== 'Shame' && n !== 'cap').concat('Rain of Heels')); // Rain of Heels doesn't
  const ZIG = ['root', 'Flicker Kick', 'Walk In Slowly', 'Fine Silk', 'Too Angry to Aim', 'Two Kicks', 'Sweep', 'Kick Their Pride', 'Pour Another']; A.deepEqual((await oldSave({ [LK]: ZIG }, LK)).nodes[LK], ZIG);
  A.deepEqual((await oldSave({ [LK]: ['root', 'Flicker Kick', 'Long Legs', 'Too Angry to Aim'] }, LK)).nodes[LK], ['root', 'Flicker Kick', 'Long Legs']); // never over three
  const HC = 'Howl of the Cursed';
  // Empty Palms as one open hand (31 December 2026): the Form stays
  const EP = 'Empty Palms', GATHER = ['root', 'Flurry of Palms', 'Wisdom', 'No Wasted Palm', 'Restraint', 'Nothing in the Hand', 'Emptiness', 'A Third Palm', 'Turn the Point', 'Every Palm Lands', 'No Sky for the Wicked', 'A Palm for Everyone', 'Too Many to Count', 'Empty Palm Vanquishes the Wicked', 'cap'];
  old = await oldSave({ [EP]: ['root', 'Wisdom', 'Two Fingers', 'The Great Palm', "Ovis' Palm"] }, EP, ['t:' + EP + ":Ovis' Palm"], { palms: undefined });
  A.deepEqual(old.nodes[EP], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newPalms, true); A.equal(old.play.form, 'Aligned Meridians');
  old = await oldSave({ [EP]: ['root', 'Wisdom', 'Restraint'], 'Twenty Five Purities Path': ['root', 'Still Water'] }, EP, [], { palms: undefined }); A.deepEqual(old.nodes[EP], ['root']);
  old = await oldSave({ [EP]: ['root'] }, EP, [], { palms: undefined }); A.equal(old.newPalms, false);
  old = await oldSave({ [EP]: GATHER }, EP); A.deepEqual(old.nodes[EP], GATHER); A.equal(old.newPalms, false); // up the middle and ring fingers
  A.deepEqual((await oldSave({ [EP]: ['root', 'Flurry of Palms', 'Bell Across the Yard', 'No Wasted Palm', 'Every Palm Lands', 'The Great Palm'] }, EP)).nodes[EP], ['root', 'Flurry of Palms', 'Bell Across the Yard', 'No Wasted Palm', 'Every Palm Lands']); // the thumb grows from Made for Monsters
  A.deepEqual((await oldSave({ [EP]: ['root', 'Bell Across the Yard', 'No Wasted Palm', 'Wisdom'] }, EP)).nodes[EP], ['root']); // the wrist goes round, but only from the Form
  old = await oldSave({ [EP]: ['root', 'Push of Air', 'Bell Across the Yard', 'Thirty Paces'] }, EP, [], { palms: 2 }); A.deepEqual(old.nodes[EP], ['root', 'Flurry of Palms', 'Bell Across the Yard', 'Thirty Paces']); // the flurry came with the Form for an evening
  old = await oldSave({ [EP]: ['root', 'Flurry of Palms', 'Wisdom', 'Little-Finger Parry', 'Knees and Jabs', 'Two Fingers', 'Answering Knee', 'Restraint', 'A Short Lecture'] }, EP);
  A.deepEqual(old.nodes[EP], ['root', 'Flurry of Palms', 'Wisdom', 'Little-Finger Parry', 'Dismissing Flick', 'Two Fingers', 'Repel the Unclean', 'Restraint', 'Nothing in the Hand']); // two new names, and one that gave its place away
  // Rider of the Endless Path as a road like an 8, and Shivering Arrow as a bow (31 December 2026): an old rider or archer keeps the Form
  // and what another tree needs, and gets the rest back, once
  const RI = 'Rider of the Endless Path', SA = 'Shivering Arrow';
  old = await oldSave({ [RI]: ['root', 'Between You and the Blade', 'Feed and Oil', 'Patch It Up', 'Stubborn Thing', 'Get Up, Old Friend', 'No Fare, No Toll', 'Couched Blow', 'Ram'] }, RI, ['t:' + RI + ':Ram'], { eight: undefined });
  A.deepEqual(old.nodes[RI], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newEight, true); A.equal(old.play.form, 'Two Bodies, One Road');
  old = await oldSave({ [RI]: ['root'] }, RI, [], { eight: undefined }); A.equal(old.newEight, false);
  const LOOPS = ['root', 'Couched Blow', 'Full Tilt', 'Lance Through Plate', 'Off the Edge of the Map', 'Any Road Will Do', 'Ram', 'Ride Them Under', 'Nothing Kills It', 'cap']; // straight on, across a lane, and in from the other side
  old = await oldSave({ [RI]: LOOPS }, RI, ['t:' + RI + ':Ram']); A.deepEqual(old.nodes[RI], LOOPS); A.deepEqual(old.loadout, ['t:' + RI + ':Ram']); A.equal(old.newEight, false);
  A.deepEqual((await oldSave({ [RI]: ['root', 'Couched Blow', 'Full Tilt', 'Lance Through Plate', 'Run Them Down', 'Off the Edge of the Map', 'cap'] }, RI)).nodes[RI].includes('cap'), false); // one gold from each loop
  old = await oldSave({ [SA]: ['root', 'Hold the Draw', 'Breath Held Long', 'Through Stone', 'Pin'] }, SA, ['t:' + SA + ':Pin'], { bow: undefined });
  A.deepEqual(old.nodes[SA], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newBow, true); A.equal(old.play.form, 'Drawn Breath');
  const STRINGS = ['root', 'Hold the Draw', "Peregrine's Eye", 'Pin', 'Through Stone', 'Blown Aside', "Tyrant's Bane", 'Over the Horizon', 'Seeking Flight', 'cap'];
  old = await oldSave({ [SA]: STRINGS }, SA); A.deepEqual(old.nodes[SA], STRINGS); A.equal(old.newBow, false);
  A.deepEqual((await oldSave({ [SA]: ['root', 'Hold the Draw', 'Quick Shot', 'Pin', 'Through Stone'] }, SA)).nodes[SA], ['root', 'Hold the Draw', 'Quick Shot']); // both hands, or the string stays where it is
  // Pilgrim Fist's roads (30 December 2026): an old pilgrim keeps the Form and what another tree needs, and picks their road again, once
  const PF = 'Pilgrim Fist', KEPT = ['t:' + PF + ':Marching Song', 't:' + PF + ':Chorus'];
  old = await oldSave({ [PF]: ['root', 'Marching Song', 'Steady Beat', 'Off the Beat', 'Chorus', 'Friend in Every Inn', 'Seen That Before', 'Get Back Up', 'Last One Standing'] }, PF, KEPT, { roads: undefined });
  A.deepEqual(old.nodes[PF], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newRoads, true); A.equal(old.play.form, 'Road Stance');
  old = await oldSave({ [PF]: ['root', 'Marching Song', 'Warden\'s Song'], [SA]: ['root', 'Quick Shot', 'Thorned Arrow', 'Pin'] }, PF, [], { bow: undefined }); // an old archer who sings keeps what the song needs
  A.deepEqual(old.nodes, { [PF]: ['root', 'Marching Song'], [SA]: ['root', 'Quick Shot'], 'Where Styles Meet': ['Warden\'s Song'] }); A.equal(old.newBow, true);
  old = await oldSave({ [PF]: ['root'] }, PF, [], { roads: undefined }); A.equal(old.newRoads, false); // nothing to say
  old = await oldSave({ [PF]: ['root', 'Marching Song', 'Road Songs', 'Steady Beat', 'Song of Winning', 'Chorus', 'cap'] }, PF, KEPT); // one keystone opens the capstone
  A.equal(old.nodes[PF].length, 7); A.deepEqual(old.loadout, KEPT); A.equal(old.newRoads, false);
  A.deepEqual((await oldSave({ [PF]: ['root', 'Seen That Before', 'Chorus'] }, PF)).nodes[PF], ['root']); // no road leads there
  // Pankrash's rings (the same day): an old fighter keeps the Form and what another tree needs, and the rest comes back as XP, once
  const PC = 'Pankrash Circle Fighting';
  old = await oldSave({ [PC]: ['root', 'Pankration Hold', 'Ringside Crowd', 'Throw Out of the Ring', 'Planted Feet', 'Lam Tavern Stance'] }, PC + '::Lam Tavern Stance', ['t:' + PC + ':Pankration Hold', 't:' + PC + ':Throw Out of the Ring'], { rings: undefined });
  A.deepEqual(old.nodes[PC], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newRings, true); A.equal(old.play.form, 'The Circle');
  old = await oldSave({ [PF]: ['root', 'Thank You for the Lesson', 'Studied Many Masters', 'Ringside Lessons'], [PC]: ['root', 'Pankration Hold', 'Ringside Crowd'] }, PC, [], { rings: undefined });
  A.deepEqual(old.nodes, { [PF]: ['root', 'Thank You for the Lesson', 'Studied Many Masters'], [PC]: ['root', 'Come and Try'], 'Where Styles Meet': ['Ringside Lessons'] }); // and what needs both has a page of its own now
  old = await oldSave({ [PC]: ['root'] }, PC, [], { rings: undefined }); A.equal(old.newRings, false);
  const RINGED = ['root', 'Planted Feet', 'Come and Try', 'Heavier Than It Looks', 'Empty the Hand', 'Take Root', 'Meant for Them', 'The Unmoved', 'Everything Comes Round', 'cap'];
  A.deepEqual((await oldSave({ [PC]: RINGED }, PC)).nodes[PC], RINGED); // two on each ring, all the way in
  A.deepEqual((await oldSave({ [PC]: ['root', 'Planted Feet', 'Heavier Than It Looks', 'Take Root'] }, PC)).nodes[PC], ['root', 'Planted Feet']); // one isn't enough
  // since 31 December 2026 a node has to touch one you know: an island far from the rest goes, and what's joined up stays
  old = await oldSave({ [PC]: ['root', 'Drag Them In', 'Pankration Hold', 'Bear Hug', 'Heavier Than It Looks', 'Take Root', 'The Unmoved'] }, PC, [], { touch: undefined });
  A.deepEqual(old.nodes[PC], ['root', 'Drag Them In', 'Pankration Hold', 'Bear Hug']); A.equal(old.newRings, true);
  old = await oldSave({ [PC]: ['root', 'Drag Them In', 'Empty the Hand', 'Caught Mid-Swing', 'Nothing Is Too Big'] }, PC, [], { touch: undefined });
  A.equal(old.nodes[PC].length, 5); A.equal(old.newRings, false);
  // Crashing Wave's currents (31 December 2026): an old beggar keeps the Form, and the rest comes back as XP, once
  const CW = 'Invincible Heavy Crashing Wave', FLOW = ['root', 'Whatever\'s to Hand', 'Old Friend, the Jug', 'One Hundred Thirty', 'Wave Off the Mountain', 'cap'];
  old = await oldSave({ [CW]: ['root', 'High Tide', 'Undertow', 'Riptide', 'Kin Kiran\'s Fall', 'Begging Bowl'] }, CW, ['t:' + CW + ':Begging Bowl'], { sea: undefined });
  A.deepEqual(old.nodes[CW], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newSea, true); A.equal(old.play.form, 'Rising Tide');
  old = await oldSave({ [CW]: ['root'] }, CW, [], { sea: undefined }); A.equal(old.newSea, false);
  old = await oldSave({ [CW]: FLOW }, CW); A.deepEqual(old.nodes[CW], FLOW); A.equal(old.newSea, false); // one current all the way down, and one keystone opens the capstone
  A.deepEqual((await oldSave({ [CW]: ['root', 'Undertow', 'Cliff Edge', 'Many Against One', 'Heavy Crash'] }, CW)).nodes[CW], ['root', 'Undertow', 'Cliff Edge', 'Heavy Crash']); // nothing flows into Many Against One here
  // Ki Rata's point (31 December 2026): the same, and two side by side open the one between them
  const KI = 'Ki Rata', DOWN = ['root', 'Count the Points', 'One-Point Blow', 'Breathing Method', 'Coil Away', 'Pin-Prick', 'Two-Point Blow', 'Stolen Moment', 'Eight Points', 'Ten Thousand Blows', 'Ten-Point Blow', 'cap'];
  old = await oldSave({ [KI]: ['root', 'One-Point Blow', 'Two-Point Blow', 'Four Points', 'Ten-Point Blow', 'Doubling'] }, KI, ['t:' + KI + ':Ten-Point Blow'], { point: undefined });
  A.deepEqual(old.nodes[KI], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newPoint, true); A.equal(old.play.form, 'Single Point');
  old = await oldSave({ [KI]: ['root'] }, KI, [], { point: undefined }); A.equal(old.newPoint, false);
  old = await oldSave({ [KI]: DOWN }, KI, ['t:' + KI + ':Ten-Point Blow'], { point: 1 }); A.deepEqual(old.nodes[KI], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newPoint, true); // and again when it grew to 30 abilities
  old = await oldSave({ [KI]: DOWN }, KI); A.deepEqual(old.nodes[KI], DOWN); A.equal(old.newPoint, false); // four, three, two and one, and one keystone opens the capstone
  A.deepEqual((await oldSave({ [KI]: ['root', 'Count the Points', 'Breathing Method', 'Pin-Prick', 'Two-Point Blow'] }, KI)).nodes[KI], ['root', 'Count the Points', 'Breathing Method']); // not side by side
  // Howl of the Cursed as a moon (31 December 2026): the same, and each ability opens the ones it's joined to
  const ACROSS = ['root', 'Bad Blood', 'The Howl', 'The Bite', 'Eyes Stay Yours', 'Old Fear', 'Hackles Up', 'The Pack', 'It Knows My Name', 'cap'];
  old = await oldSave({ [HC]: ['root', 'Claws Come Out', 'Feed', 'Maul', 'Bigger Than the Door', 'Half-Changed'] }, HC, ['t:' + HC + ':Maul'], { moon: undefined });
  A.deepEqual(old.nodes[HC], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newMoon, true); A.equal(old.play.form, 'Cursed Flesh');
  old = await oldSave({ [HC]: ['root'] }, HC, [], { moon: undefined }); A.equal(old.newMoon, false);
  old = await oldSave({ [HC]: ACROSS }, HC); A.deepEqual(old.nodes[HC], ACROSS); A.equal(old.newMoon, false); // two keystones open the capstone
  // Vertigo Bullet as a spiral (31 December 2026): the same. A ricochet opens an ability on the next groove, and one keystone opens the capstone
  const VBT = 'Vertigo Bullet', OUT = ['root', 'Round the Corner', "Juggler's Hands", 'Both Barrels', 'Point of Contact', 'cap'];
  old = await oldSave({ [VBT]: ['root', 'Long Barrel', 'Call the Shot', 'Say It and Fire', 'Fire Without Looking'] }, VBT, ['t:' + VBT + ':Fire Without Looking'], { spiral: undefined });
  A.deepEqual(old.nodes[VBT], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newSpiral, true); A.equal(old.play.form, 'Barrel to the Chest');
  old = await oldSave({ [VBT]: ['root'] }, VBT, [], { spiral: undefined }); A.equal(old.newSpiral, false);
  old = await oldSave({ [VBT]: OUT }, VBT); A.deepEqual(old.nodes[VBT].slice().sort(), OUT.slice().sort()); A.equal(old.newSpiral, false);
  A.deepEqual((await oldSave({ [HC]: ['root', 'Bad Blood', 'Pounce', 'Maul'] }, HC)).nodes[HC], ['root', 'Bad Blood']); // not joined
  // Flying Snow's snowflake (the same day): the Form stays, and so does what another tree needs
  const FS = 'Flying Snow', ARMS = ['root', 'Fingertip Push', 'High Ground Always', 'Leap the Field', 'Flight', 'Weightless Blade', 'Snow Settles', 'Light Again', 'cap'];
  old = await oldSave({ [FS]: ['root', 'On One Leaf', 'Snow Veil', 'Drift Aside', 'Hailstone', 'Descend'] }, FS, ['t:' + FS + ':Descend'], { flake: undefined });
  A.deepEqual(old.nodes[FS], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newFlake, true); A.equal(old.play.form, 'Light Body');
  old = await oldSave({ [FS]: ['root'] }, FS, [], { flake: undefined }); A.equal(old.newFlake, false);
  old = await oldSave({ [FS]: ARMS }, FS); A.deepEqual(old.nodes[FS], ARMS); A.equal(old.newFlake, false); // one whole arm, across the ring, and out to the next tip
  A.deepEqual((await oldSave({ [FS]: ['root', 'High Ground Always', 'Weightless Blade', 'Snow Settles', 'Descend'] }, FS)).nodes[FS], ['root', 'Descend']); // two on the ring can't hold each other up
  A.deepEqual((await oldSave({ [FS]: ['root', 'Descend', 'Fall on Them', "Wind's Ear", 'Weightless Blade', 'Flight'] }, FS)).nodes[FS], ['root', 'Descend', 'Fall on Them', "Wind's Ear", 'Weightless Blade']); // right round the ring, but no tip without its arm
  // Head of John as a cracking wall (31 December 2026, and with 31 abilities from 1 January 2027): the same, and Impervious stays for whoever needs it in Diamond Soul
  const JN = 'Head of John', CRACKS = ['root', 'Headbutt', 'Stone Brow', 'Skull Bell', 'Flat Against the Studs', 'Forehead Beam', 'No Blade Cuts It', 'cap'];
  old = await oldSave({ [JN]: ['root', 'Headbutt', 'Break the Wall', 'Crack Bone'] }, JN, ['t:' + JN + ':Headbutt'], { wall: 1 });
  A.deepEqual(old.nodes[JN], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newWall, true); A.equal(old.play.form, 'Studded Skull');
  old = await oldSave({ [JN]: ['root'] }, JN, [], { wall: undefined }); A.equal(old.newWall, false);
  old = await oldSave({ [JN]: CRACKS }, JN); A.deepEqual(old.nodes[JN], CRACKS); A.equal(old.newWall, false); // two keystones open the capstone
  A.deepEqual((await oldSave({ [JN]: ['root', 'Headbutt', 'Callused Scalp', 'Skull Charge', 'Flat Against the Studs'] }, JN)).nodes[JN], ['root', 'Headbutt', 'Skull Charge']); // no crack between them
  // Demon Flips the Cart as a climbing fire (31 December 2026, and with 31 abilities from 1 January 2027): the same
  const DF = 'Demon Flips the Cart', BLAZE = ['root', 'By the Belt', 'Eat Like Three', 'Ox in the Arms', 'Man Into Men', 'Dead Men and Horses', 'Throw the Ship', 'Shoulder It', 'cap'];
  old = await oldSave({ [DF]: ['root', 'One Finger', 'Pick Up the Wall', 'House-Sized Boulder', 'Burning Sweat'] }, DF, ['t:' + DF + ':Burning Sweat'], { fire: 1 });
  A.deepEqual(old.nodes[DF], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newFire, true); A.equal(old.play.form, 'Kindled Flesh');
  old = await oldSave({ [DF]: ['root'] }, DF, [], { fire: undefined }); A.equal(old.newFire, false);
  old = await oldSave({ [DF]: BLAZE }, DF); A.deepEqual(old.nodes[DF], BLAZE); A.equal(old.newFire, false); // two keystones open the capstone
  A.deepEqual((await oldSave({ [DF]: ['root', 'Steaming Body', 'Hurl a Man', 'Hot to Touch', 'Dead Men and Horses'] }, DF)).nodes[DF], ['root', 'Steaming Body', 'Hot to Touch']); // no tips touch
  // Murderous Blade as a heart (31 December 2026, and with 31 abilities from 1 January 2027): the same
  const MB = 'Murderous Blade', THROUGH = ['root', 'Blood Price', 'Red Mouth', 'Bargain in Red', 'Drink the Dying', 'Feed the Blade', 'Drink Them Instead', 'Feed Now', 'Thirsting Steel', 'Fading Flame', 'cap'];
  old = await oldSave({ [MB]: ['root', 'Taste', 'Soul Draw', 'Deep Cut', 'Bloodhound'] }, MB, ['t:' + MB + ':Deep Cut'], { heart: 1 });
  A.deepEqual(old.nodes[MB], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newHeart, true); A.equal(old.play.form, 'Drinking Edge');
  old = await oldSave({ [MB]: ['root'] }, MB, [], { heart: undefined }); A.equal(old.newHeart, false);
  old = await oldSave({ [MB]: THROUGH }, MB); A.deepEqual(old.nodes[MB], THROUGH); A.equal(old.newHeart, false); // two keystones open the capstone
  A.deepEqual((await oldSave({ [MB]: ['root', 'Starve the Blade', 'Taste', 'Red Mouth', 'Frenzy'] }, MB)).nodes[MB], ['root', 'Starve the Blade', 'Red Mouth']); // no vein between them
  // Sword Souls as a rain of swords (31 December 2026): the Form stays. Each sword opens the two below it
  const SS = 'Sword Souls', FALL = ['root', 'Spinning Ward', 'Quick Whistle', 'Red God', 'Drive Into the Sea', 'Blades in Orbit', 'Woven Steel', 'Turn All Edges', 'Crushing Weight', 'cap'];
  old = await oldSave({ [SS]: ['root', 'Quick Whistle', 'A Lifted Hand', 'Ride the Blade', 'Drive Into the Sea'] }, SS + '::Ride the Blade', ['t:' + SS + ':Drive Into the Sea'], { rain: undefined });
  A.deepEqual(old.nodes[SS], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newRain, true); A.equal(old.play.form, 'Answering Blade');
  old = await oldSave({ [SS]: ['root', 'Death Poetry', 'Scatter the Field', 'Hungry Steel'], [MB]: ['root', 'Taste', 'Blades That Drink'] }, SS, [], { rain: undefined, heart: undefined });
  A.deepEqual(old.nodes, { [SS]: ['root'], [MB]: ['root'] }); A.equal(old.newRain, true); // Blades That Drink needed Scatter the Field until the heart
  old = await oldSave({ [SS]: ['root'] }, SS, [], { rain: undefined }); A.equal(old.newRain, false);
  old = await oldSave({ [SS]: FALL }, SS); A.deepEqual(old.nodes[SS], FALL); A.equal(old.newRain, false); // two great swords open the capstone
  A.deepEqual((await oldSave({ [SS]: ['root', 'Death Poetry', 'Red God', 'Many Edges'] }, SS)).nodes[SS], ['root', 'Death Poetry']); // not below it
  // Diamond Soul as one stone (31 December 2026, and with 32 abilities from 1 January 2027): the same, and a facet opens those it touches, beside it too
  const DS = 'Diamond Soul', UPWARD = ['root', 'Hardness', 'Clear Stone', 'Thirty Thousand Years', 'A Wall of Gems', 'Cast the Stone', 'Unbreakable', 'One Stone', 'cap'];
  old = await oldSave({ [DS]: ['root', 'Facets', 'Hardness', 'Thrown Skin', 'Lend the Skin', 'Wide Wall'] }, DS, ['t:' + DS + ':Lend the Skin'], { shard: undefined });
  A.deepEqual(old.nodes[DS], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newShard, true); A.equal(old.play.form, 'Gem Skin');
  old = await oldSave({ [DS]: ['root', 'Facets', 'Thrown Skin'], [JN]: ['root', 'Take It on the Brow', 'Gem Studs'] }, JN, [], { shard: undefined, wall: undefined });
  A.deepEqual(old.nodes[DS], ['root']); A.deepEqual(old.nodes[JN], ['root']); A.equal(old.newShard, true); // Gem Studs needed Facets until the wall
  old = await oldSave({ [DS]: ['root', 'Facets', 'Hardness', 'Thirty Thousand Years'] }, DS, [], { shard: 1 }); A.deepEqual(old.nodes[DS], ['root']); A.equal(old.newShard, true); // the 19 facets it was for a day
  old = await oldSave({ [DS]: ['root'] }, DS, [], { shard: undefined }); A.equal(old.newShard, false);
  old = await oldSave({ [DS]: UPWARD }, DS); A.deepEqual(old.nodes[DS], UPWARD); A.equal(old.newShard, false); // up, sideways twice, and two keystones open the capstone
  A.deepEqual((await oldSave({ [DS]: ['root', 'Turn the Word', 'Heavy as Stone', 'Thirty Thousand Years', 'Adamant'] }, DS)).nodes[DS], ['root', 'Turn the Word']); // three that only touch each other
  A.deepEqual((await oldSave({ [DS]: ['root', 'Thrown Skin', 'Glittering Guard', 'Grow a Layer', 'Your Skin for Theirs', 'Cut From One Stone'] }, DS)).nodes[DS], ['root', 'Thrown Skin', 'Glittering Guard', 'Grow a Layer', 'Your Skin for Theirs']); // a label needs the facet it sits on
  // Pattram Sword Hand's oak (the same day): the Form stays. Murderous Blade needed First Blood until it became a heart, so both start over
  const PS = 'Pattram Sword Hand', LIMBS = ['root', 'First Blood', 'A Few Serious Blows', 'Kill to Rest', 'Terrible Sight', 'Train Until You Vomit', 'Last Strength', 'Three Monks', 'Two Blows, One Breath', 'cap'];
  old = await oldSave({ [PS]: ['root', 'First Blood', 'Blood Before Breakfast', 'Part Flesh', 'Disarming Chop'] }, PS, ['t:' + PS + ':Disarming Chop'], { oak: undefined });
  A.deepEqual(old.nodes[PS], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newOak, true); A.equal(old.play.form, 'Sword Hand');
  old = await oldSave({ [PS]: ['root', 'First Blood', 'Part Flesh'], 'Murderous Blade': ['root', 'Scent of Blood', "Killer's Appetite"] }, PS, [], { oak: undefined, heart: undefined });
  A.deepEqual(old.nodes[PS], ['root']); A.deepEqual(old.nodes[MB], ['root']); A.equal(old.newOak, true); A.equal(old.newHeart, true);
  old = await oldSave({ [PS]: ['root'] }, PS, [], { oak: undefined }); A.equal(old.newOak, false);
  old = await oldSave({ [PS]: LIMBS }, PS); A.deepEqual(old.nodes[PS], LIMBS); A.equal(old.newOak, false); // two limbs, a twig up to a third, and two keystones
  A.deepEqual((await oldSave({ [PS]: ['root', 'Low Oak Opening', "Killer's Stare", 'Exhausted Killer', 'Bare-Skin Killer'] }, PS)).nodes[PS], ['root', 'Low Oak Opening', "Killer's Stare", 'Exhausted Killer']); // a twig up, but not across
  // Medicine Palm as one plant (31 December 2026): the same, and what another tree needs is Walk On
  const MP = 'Medicine Palm', STEMS = ['root', 'Set the Bone', 'Triage', 'Two Hands', 'Last Press', 'Still the Heart', 'cap'];
  old = await oldSave({ [MP]: ['root', 'Set the Bone', "Doctor's Eye", 'Set It Right', 'Two Hands', 'Re-align'] }, MP, ['t:' + MP + ':Set the Bone', 't:' + MP + ':Re-align'], { plant: undefined });
  A.deepEqual(old.nodes[MP], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newPlant, true); A.equal(old.play.form, 'Healing Press');
  old = await oldSave({ [MP]: ['root', 'Walk On', 'Wrong Meridian'], 'Pilgrim Fist': ['root', 'Walking Staff', 'Heal on the Road', 'Road Doctor'] }, 'Pilgrim Fist', [], { plant: undefined });
  A.deepEqual(old.nodes[MP], ['root', 'Walk On']); A.deepEqual(old.nodes['Where Styles Meet'], ['Road Doctor'], 'the road doctor stays'); A.equal(old.newPlant, true);
  old = await oldSave({ [MP]: ['root'] }, MP, [], { plant: undefined }); A.equal(old.newPlant, false);
  old = await oldSave({ [MP]: STEMS }, MP); A.deepEqual(old.nodes[MP], STEMS); A.equal(old.newPlant, false); // one leaf opens both flowers, and two flowers the great one
  A.deepEqual((await oldSave({ [MP]: ['root', 'Cripple the Arm', 'No Going Back', 'Bare the Nerve', 'Unclench the Fist'] }, MP)).nodes[MP], ['root', 'Cripple the Arm', 'No Going Back', 'Bare the Nerve']); // the roots never reach the leaves
  // Twenty Five Purities as eyes within eyes (31 December 2026): the same, and what they gave up counts for the eyes, in order
  const TP = 'Twenty Five Purities Path', LOOKS = ['root', 'Look Harder', 'See the Flaw', 'Strike the Imperfection', 'Silent Rebuke', 'Every Weakness', 'Self-Loathing Clarity', 'Pure Vessel', 'Twenty Five Cuts', 'Refuse', 'cap'];
  old = await oldSave({ [TP]: ['root', 'Skin Turns Blades', 'Nothing Got In', 'Pure Vessel', 'Refuse', 'cap'] }, TP, ['t:' + TP + ':Pure Vessel'], { eyes: undefined, gave: { 'Refuse': 'Fear', 'Pure Vessel': 'Something else', cap: 'A hand' }, gaveNote: { 'Pure Vessel': 'Music' } });
  A.deepEqual(old.nodes[TP], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newEyes, true); A.equal(old.play.form, 'First Purity');
  A.deepEqual([old.gave, old.gaveNote], [{ eye1: 'Something else', eye2: 'Fear', cap: 'A hand' }, { eye1: 'Music' }]);
  old = await oldSave({ [TP]: ['root', 'Skin Turns Blades', 'Unclouded'], [JN]: ['root', 'Take It on the Brow', 'Twenty-Five Studs'] }, JN, [], { eyes: undefined, wall: undefined });
  A.deepEqual(old.nodes[TP], ['root']); A.deepEqual(old.nodes[JN], ['root']); A.equal(old.newEyes, true); // Twenty-Five Studs needed Skin Turns Blades until the wall
  old = await oldSave({ [TP]: ['root'] }, TP, [], { eyes: undefined }); A.equal(old.newEyes, false);
  old = await oldSave({ [TP]: LOOKS }, TP); A.deepEqual(old.nodes[TP], LOOKS); A.equal(old.newEyes, false); // two in each eye, and three keystones
  A.deepEqual((await oldSave({ [TP]: ['root', 'Look Harder', 'Self-Loathing Clarity'] }, TP)).nodes[TP], ['root', 'Look Harder']); // one isn't enough to look deeper
  // Sword Law as swings (31 December 2026; six of them since the same evening): the same, and what another tree needs is Naked Instrument
  const SL = 'Sword Law', AHEAD = ['root', 'Wide Arc', 'Break the Ground', 'They Shoot Their Friends', 'Cleaving Line', 'Take Its Skull', 'God of Shapes', 'It Does What It Was Made For', 'cap'];
  old = await oldSave({ [SL]: ['root', 'Naked Instrument', 'Iron Wrist', 'Splitting Blow', 'Split the Mountain'] }, SL, ['t:' + SL + ':Splitting Blow'], { swings: undefined });
  A.deepEqual(old.nodes[SL], ['root']); A.deepEqual(old.loadout, []); A.equal(old.newSwings, true); A.equal(old.play.form, 'Law of Shape');
  // The Art of Cutting as crossing cuts (31 December 2026): the same, and nobody else needs any of it. Divide the Many is Steady Grip now
  const AC = 'The Art of Cutting', CUTS = ['root', 'Clean Line', 'Edge of Intent', 'All or Nothing', 'Through the Guard', 'Guard Means Nothing', 'Steady Grip', 'Ahead of the Blade', 'The Life Cut', "Meti's Infinite Edge"];
  old = await oldSave({ [AC]: ['root', 'Clean Line', 'Through the Guard', 'Divide the Many', "Ryam's Lesson"], [SL]: ['root', 'Naked Instrument'] }, AC, ['t:' + AC + ':Through the Guard'], { cuts: undefined });
  A.deepEqual(old.nodes[AC], ['root']); A.deepEqual(old.loadout, []); A.equal(old.play.form, 'First Cut'); A.deepEqual(old.nodes[SL], ['root', 'Naked Instrument']);
  old = await oldSave({ [AC]: ['root'] }, AC, [], { cuts: undefined });
  old = await oldSave({ [AC]: ['root', 'Clean Line', 'Half-Step'] }, AC, [], { cuts: 1 }); A.deepEqual(old.nodes[AC], ['root']); // from the few hours with six abilities joined
  A.deepEqual((await oldSave({ [AC]: ['root', 'Clean Line', 'Half-Step', 'Blade at Rest', "Ryam's Lesson", 'Return to the Scabbard', 'Guard Means Nothing'] }, AC)).nodes[AC].includes('Guard Means Nothing'), false); // an upgrade needs what it improves
  A.deepEqual((await oldSave({ [AC]: CUTS.concat('Unbroken Stream') }, AC)).nodes[AC], CUTS); // removed later that day
  old = await oldSave({ [AC]: CUTS }, AC); A.deepEqual(old.nodes[AC], CUTS);
  A.deepEqual((await oldSave({ [AC]: ['root', 'Clean Line', 'Edge of Intent', 'Afterimage'] }, AC)).nodes[AC], ['root', 'Clean Line', 'Edge of Intent']); // a cut only goes down to the row below
  old = await oldSave({ [SL]: ['root', 'Naked Instrument', 'Let Us Cut God', 'Splitting Blow'] }, SL, [], { swings: 1 }); A.deepEqual(old.nodes[SL], ['root']); A.equal(old.newSwings, true); // from the four swings
  old = await oldSave({ [SL]: ['root'] }, SL, [], { swings: undefined }); A.equal(old.newSwings, false);
  old = await oldSave({ [SL]: AHEAD }, SL); A.deepEqual(old.nodes[SL], AHEAD); A.equal(old.newSwings, false); // a step forward each time, then along the last swing to a second keystone
  // a step went straight up a column for a few hours: whoever learned it that way keeps it all, as long as what opened it is there
  const COL = ['root', 'Naked Instrument', 'Let Us Cut God', 'Hungry for Blood', 'Splitting Blow', 'Split the Mountain', 'It Does What It Was Made For'];
  old = await oldSave({ [SL]: COL }, SL, [], { swings: 2 }); A.deepEqual(old.nodes[SL], COL); A.equal(old.newSwings, false);
  old = await oldSave({ [SL]: COL }, SL, [], { oldSwings: true }); A.deepEqual(old.nodes[SL], COL);
  old = await oldSave({ [SL]: COL.filter(n => n !== 'Let Us Cut God') }, SL, [], { oldSwings: true }); A.deepEqual(old.nodes[SL], COL.slice(0, 2));
  old = await oldSave({ [SL]: COL }, SL); A.deepEqual(old.nodes[SL], COL.slice(0, 2)); // a new fighter follows the zigzag
  A.deepEqual((await oldSave({ [SL]: AHEAD.map(n => n === 'It Does What It Was Made For' ? 'The Hand Becomes the Sword' : n) }, SL)).nodes[SL], AHEAD); // the keystone it had for a day is this one now
  A.deepEqual((await oldSave({ [SL]: ['root', 'Naked Instrument', 'Crowd Is a Wall', 'Break the Ground'] }, SL)).nodes[SL], ['root', 'Naked Instrument', 'Crowd Is a Wall']); // never back along a swing
  A.deepEqual((await oldSave({ [SL]: ['root', 'Thought Is Slower', 'Weight of the Blade', 'Hatred Is a Leash', 'Soaked with Death', 'Half a Breath', 'Fill Him with Death', 'It Does What It Was Made For', 'cap'] }, SL)).nodes[SL], ['root', 'Thought Is Slower', 'Weight of the Blade', 'Hatred Is a Leash', 'Soaked with Death', 'Half a Breath', 'It Does What It Was Made For']); // a keystone the tree has dropped: its XP comes back, and the capstone waits for the other
  // The Hand Kills and Strength Is My God: a point of damage each, from the ability beside them only
  const HAND = ['root', 'Thought Is Slower', 'Weight of the Blade', 'Kill Your Master', 'The Hand Kills'], GOD = ['root', 'Wide Arc', 'Break the Ground', 'They Shoot Their Friends', 'Wheel of Steel', 'Strength Is My God'], edge = async l => { const o = await oldSave({ [SL]: l }, SL); A.deepEqual(o.nodes[SL], l); return o.play.edge; };
  const bareEdge = await edge(['root']); A.deepEqual([await edge(HAND) - bareEdge, await edge(HAND.slice(0, -1)) - bareEdge, await edge(GOD) - bareEdge, await edge(HAND.concat(GOD.slice(1))) - bareEdge], [1, 0, 1, 2]);
  A.equal(await edge(HAND.concat(GOD.slice(1), 'Hatred Is a Leash', 'Soaked with Death', 'No Hesitation', 'Man and Sword', 'Cleaving Line', 'Take Its Skull', 'Grass Before the Scythe', 'I Will Kill Him Too')) - bareEdge, 4);
  A.deepEqual((await oldSave({ [SL]: ['root', 'Thought Is Slower', 'Weight of the Blade', 'The Hand Kills'] }, SL)).nodes[SL], ['root', 'Thought Is Slower', 'Weight of the Blade']);
  A.deepEqual((await oldSave({ [SL]: ['root', 'Step Through', 'Break the Ground'] }, SL)).nodes[SL], ['root', 'Cut Through', 'Break the Ground']); // renamed the same day
  // the Words of the Art a character knows reach play mode with them (Hardness, Re-align)
  { const c = await b.newContext(), p = await c.newPage(); await p.goto(U + '/rules/creator/'); await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.evaluate(() => { KSBDCreator.S.name = 'Word Knower'; }); await p.locator('#ksbd-creator .kc-step').nth(1).click();
    await p.evaluate(() => { const r = JSON.parse(localStorage['ksbd-play-roster-v1']); Object.values(r).forEach(h => { if (!Array.isArray(h.words)) throw Error('the creator sends no words'); h.words = ['Stone']; }); localStorage['ksbd-play-roster-v1'] = JSON.stringify(r); });
    await p.goto(U + '/rules/play/'); A.deepEqual(await p.evaluate(() => Object.values(KSBDPlay.heroes).filter(h => h.custom).map(h => h.words)), [['Stone']]); await c.close(); }
  // The Shadow Arts as a web (the same day): an old thief keeps the Form, gets the rest back once and picks a clan again
  const SH = 'The Shadow Arts', WEB = { web: 1 };
  old = await oldSave({ [SH]: ['root', 'Coated Edge', 'Two Venoms', 'Moth Step', 'Four Knives'] }, SH, ['t:' + SH + ':Four Knives'], { web: undefined, clan: 'Moth' });
  A.deepEqual(old.nodes[SH], ['root', 'Moth Step']); A.deepEqual(old.loadout, []); A.equal(old.newWeb, true); A.equal(old.play.form, 'Clan Initiate'); A.equal(old.play.clan, 'Moth');
  old = await oldSave({ [SH]: ['root', 'Bat Glide', 'Moth Step', 'Stone Beetle Skin'] }, SH, [], Object.assign({ clan: 'Moth' }, WEB)); // a web saved since is left alone, and is still there after a reload
  A.deepEqual(old.nodes[SH].sort(), ['Bat Glide', 'Moth Step', 'root']); A.equal(old.newWeb, false);
  old = await oldSave({ [SH]: ['root', 'Bat Glide', 'Moth Step', 'Scorpion Wire'] }, SH, [], Object.assign({ clan: 'Moth' }, WEB)); // Scorpion isn't next door
  A.deepEqual(old.nodes[SH].sort(), ['Bat Glide', 'Moth Step', 'root']);
  // abilities the rules have dropped: another takes each one's place at no cost, with the free talent it had
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('dropped: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const got = await p.evaluate(() => {
      const K = KSBDCreator, B = Object.assign(K.blank(), { name: 'Old Duellist', tier: 2, xpEarned: 12, path: 'Edge', discipline: 'Duellist', loadout: ['d:Measure'] });
      B.abilities = { Parry: { talents: [] }, Measure: { talent: 1, both: true }, Salute: { talents: [0] } };
      K.use(B); K.normalize(); K.S.tab = 'discipline'; K.render();
      const press = n => document.querySelector('#ksbd-creator [data-act="ability"][data-v="' + n + '"]').click(), left = () => K.xpLeft(), lost = () => K.S.lost.map(l => l.n).join();
      const out = [Object.keys(K.S.abilities).join(), lost(), left(), K.S.loadout.length, /Measure and Salute are gone from the rules/.test(document.querySelector('#ksbd-creator').textContent)];
      press('Lunge'); out.push(lost(), !!K.S.abilities.Lunge.gift, left()); press('Lunge'); out.push(lost()); press('Lunge'); press('Footwork'); out.push(lost(), !!K.S.abilities.Lunge.gift, !!K.S.abilities.Footwork.gift, left());
      return out;
    });
    A.deepEqual(got, ['Parry', 'Measure,Salute', 12, 0, true, 'Salute', true, 12, 'Measure,Salute', '', true, false, 12]); await c.close();
  }
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('dropped: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const got = await p.evaluate(() => {
      const K = KSBDCreator, B = Object.assign(K.blank(), { name: 'Old Knife', tier: 2, xpEarned: 12, path: 'Edge', discipline: 'Shadeside Knife', loadout: ['d:Backstab', 'd:Fade'] });
      B.abilities = { Backstab: { talents: [] }, Fade: { talents: [1] }, 'Whisper Network': { talents: [] } };
      K.use(B); K.normalize(); return [Object.keys(K.S.abilities).join(), K.S.lost.map(l => l.n).join(), K.xpLeft(), K.S.loadout.join()];
    });
    A.deepEqual(got, ['Backstab', 'Fade,Whisper Network', 12, 'd:Backstab']); await c.close();
  }
  // a Key's rank is the Tier for everyone but angels, who can't wield one; a Key they already had is kept but does nothing
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('key: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const got = await p.evaluate(() => {
      const K = KSBDCreator, el = () => document.querySelector('#ksbd-creator'), sw = () => el().querySelector('[data-act="key"]'), out = [];
      const show = (origin, has) => { const B = Object.assign(K.blank(), { name: 'Bearer', tier: 3, origin }); B.key.has = has; K.use(B); K.normalize(); K.S.tab = 'gear'; K.render(); };
      show('Human', true); out.push(/Key rank III:/.test(el().textContent)); show('Devil', true); out.push(/Key rank III:/.test(el().textContent));
      show('Angel', true); out.push(/This one does nothing/.test(el().textContent), /Key rank III:/.test(el().textContent)); sw().click(); out.push(K.S.key.has, !!sw(), /Angels can't wield a Key/.test(el().textContent));
      return out;
    });
    A.deepEqual(got, [true, true, true, false, false, false, true]); await c.close();
  }
  // Open Wound took Belligerent Oath's place: a Knight from before has it instead, with the talents and mastery in the same places
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('oath: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const got = await p.evaluate(() => {
      const K = KSBDCreator, B = Object.assign(K.blank(), { name: 'Old Knight', tier: 4, xpEarned: 40, path: 'Iron', discipline: 'Belligerent Knight', mastery: 'Belligerent Oath', loadout: ['d:Roar', 'd:Belligerent Oath'] });
      B.abilities = { 'Belligerent Oath': { talents: [1] }, Roar: { talents: [0] } };
      K.use(K.fromSaved(B)); K.normalize(); return [Object.keys(K.S.abilities).sort().join(), K.S.abilities['Open Wound'].talents.join(), K.S.mastery, K.S.loadout.join(), K.S.lost.length];
    });
    A.deepEqual(got, ['Open Wound,Roar', '1', 'Open Wound', 'd:Roar,d:Open Wound', 0]); await c.close();
  }
  // Sworn Ground took Oath of Service's place, and the character from before a level-up has it too
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('ground: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const got = await p.evaluate(() => {
      const K = KSBDCreator, B = Object.assign(K.blank(), { name: 'Old Wall', tier: 4, xpEarned: 40, path: 'Iron', discipline: 'Wall of Throne', mastery: 'Oath of Service' });
      B.abilities = { 'Oath of Service': { talents: [1] }, Judgment: { talents: [0] } };
      K.use(K.fromSaved(B)); K.S.adv = Object.assign({}, K.S.adv, { base: { abilities: { 'Oath of Service': { talents: [0] } } } }); K.normalize();
      return [Object.keys(K.S.abilities).sort().join(), K.S.abilities['Sworn Ground'].talents.join(), K.S.mastery, Object.keys(K.S.adv.base.abilities).join(), K.S.lost.length];
    });
    A.deepEqual(got, ['Judgment,Sworn Ground', '1', 'Sworn Ground', 'Sworn Ground', 0]); await c.close();
  }
  // a Hunter from when the Shadow School was their clan: the Form stays free, Hamstring has a new name
  {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
    p.on('pageerror', e => errs.push('hunter: ' + e.stack)); await p.goto(U + '/rules/creator/'); await p.waitForFunction(() => window.KSBDCreator);
    const old = await p.evaluate(() => {
      const B = Object.assign(KSBDCreator.blank(), { name: 'Old Hunter', tier: 2, xpEarned: 12, path: 'Edge', discipline: 'The Hunter', loadout: ['d:Hamstring'], clan: 'Moth', nodes: { 'The Shadow Arts': ['root'] } });
      B.abilities = { Hamstring: { talents: [0] }, 'Second School': { talents: [] }, Track: { talents: [] }, 'Prepared Ground': { talents: [0] }, 'Deep Mark': { talents: [1] }, 'Next Trail': { talents: [] } }; delete B.formGift; return B;
    });
    const see = async build => { await p.evaluate(s => { localStorage.setItem('ksbd-creator-v1', JSON.stringify(s)); }, build); await p.reload(); await p.waitForFunction(() => window.KSBDCreator); return p.evaluate(() => { const S = KSBDCreator.S; return [Object.keys(S.abilities).join(), S.abilities['Bring It Down'].talents.join(), S.lost.map(l => l.n).join(), S.loadout.join(), S.clan, S.formGift, KSBDCreator.xpLeft()]; }); };
    const was = await see(old), now = await see(Object.assign({}, old, { formGift: '' }));
    A.deepEqual(was, ['Bring It Down,Pack Tactics', '0', 'Second School,Track,Prepared Ground,Next Trail', 'd:Bring It Down', 'Moth', 'The Shadow Arts', now[6] + 3]); await c.close();
  }
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
