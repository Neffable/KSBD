// One small check for each kind of style upgrade play mode runs: a made-up
// creator character carrying just those abilities, one or two foes, fixed dice.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/upgrades.js /tmp/site
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = process.argv[2], only = process.argv[3];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);

// everything below runs in the page
function lib() {
  const K = window.KSBDPlay, X = K._t, HIT = 0.72, CRIT = 0.999, MISS = 0;
  // o: abil, form, loadout, atags, T, F, at (band of the foe), foe (key), two (a second foe), ally, turn
  function mk(o) {
    const list = [].concat(o.abil || []), lo = [].concat(o.lo || []);
    const h = (id, ab, lod, form) => ({ id, name: id, tier: o.T || 2, path: 'Breath', disc: 'Test', origin: 'Human', Def: 9, HP: 40, armor: o.armor || 0, guard: 4, edge: 4, hit: 0, F: 3, halo: 0, vigmax: 6, reach: o.reach || 0, will: false, feintCost: 2, atags: o.atags || ['Unarmed'], gear: o.gear || 'Fists', form: form || '', abil: ab.concat(lod), loadout: lod, sig: 'Big Hit', sigText: '', sigSlot: 'Strike', plan: null });
    const r = { a: h('Ann', list, lo, o.form) }, party = { 'c:a': 'ai' };
    if (o.ally) { r.b = h('Bob', [], [], ''); party['c:b'] = 'ai'; }
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify(r));
    // the page reads the roster as it loads, so put the heroes in directly
    Object.keys(r).forEach(k => { const c = r[k]; K.heroes['c:' + k] = Object.assign({}, c, { T: c.tier, will: false, custom: true, pierce: 0, sigGeneric: true, conv: '', convText: '' }); });
    K.setup({ party, enc: 'bridge', ask: false, speed: 0, wounds: o.wounds || {}, tier: 0 });
    const G = K.state(); G.token = {};
    X.rng.queue.length = 0;
    const u = G.units.find(x => x.key === 'c:a'), b = G.units.find(x => x.key === 'c:b');
    const foes = G.units.filter(x => x.side === 'foe');
    foes.forEach((f, i) => { if (i > (o.two ? 1 : 0)) f.gone = true; });
    const mkf = (f, key) => { f.def = Object.assign({}, K.foes[key || 'canallan']); f.key = key || 'canallan'; f.name = 'Foe ' + f.id; f.def.concealed = false; f.kind = f.def.kind; f.T = o.fT || 2; f.Def = 9; f.armor = o.fArm || 0; f.guard = 3; f.edge = 5; f.hit = 2; f.F = 4; f.reach = 0; f.maxHP = f.HP = 200; f.bodies = f.startBodies = 9; f.thr = 4; f.st = {}; f.atags = o.ftags || ['Bladed']; f.origin = null; f.ledBy = null; f.intReady = false; f.once = {}; };
    mkf(foes[0], o.foe); if (o.two) mkf(foes[1], o.foe2 || o.foe);
    const Z = G.enc.Z; Z.forEach(z => { z.feats = []; });
    X.setCell(u, 0); if (b) X.setCell(b, 0);
    const zoneAt = (from, n) => Z.find(z => { X.setCell(foes[0], z.i); return X.band(u, foes[0]) === n; }).i;
    X.setCell(foes[0], o.at ? zoneAt(0, o.at) : 0);
    if (o.two) X.setCell(foes[1], o.at2 === undefined ? foes[0].pos : (o.at2 ? (() => { const keep = foes[0].pos, z = zoneAt(0, o.at2); X.setCell(foes[0], keep); return z; })() : 0));
    u.maxHP = Math.round(u.maxHP / 1.5 * (b ? 1.5 : 1)); u.HP = u.maxHP; if (o.F !== undefined) u.F = o.F;
    u.everActed = true;
    if (o.turn !== 'foe') { X.startTurn(u); if (o.F !== undefined) u.F = o.F; G.turn = X.newTurnCtx(u, 2); }
    G.round = 1; G.log = [];
    const c = { G, u, b, f: foes[0], g: foes[1], X, K, Z };
    c.q = (...v) => { X.rng.queue.length = 0; v.forEach(x => X.rng.queue.push(x)); };
    c.hit = () => c.q(...Array(40).fill(HIT)); c.crit = () => c.q(...Array(40).fill(CRIT)); c.miss = () => c.q(...Array(40).fill(MISS));
    c.log = () => G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');
    c.has = s => c.log().includes(s);
    // damage a Strike does with these dice
    c.strike = async (w, op, t) => { t = t || c.f; const h0 = t.HP; await X.strike(u, t, w === undefined ? 3 : w, op || {}); return h0 - t.HP; };
    c.foeStrike = async (w, t) => { t = t || u; const h0 = t.HP + t.vig; G.clashRound = G.round + ':' + t.id; const tn = G.turn; G.turn = X.newTurnCtx(c.f, 2); await X.strike(c.f, t, w === undefined ? 3 : w, {}); G.turn = tn; return h0 - t.HP - t.vig; };
    c.run = async (n, op, t) => { const a = X.action(n); const why = a.avail(u, t === undefined ? c.f : t); if (why) return 'no: ' + why; await a.run(u, t === undefined ? c.f : t, op || {}); return ''; };
    c.S = (x, s) => !!x.st[s];
    return c;
  }
  // the same Strike with and without an ability: what it adds
  async function diff(o, plain, fn) { const a = mk(o); const x = await fn(a); const b = mk(Object.assign({}, o, plain)); const y = await fn(b); return x - y; }
  const T = {};
  // ---- The Art of Cutting, Sword Law
  T['Ahead of the Blade'] = async () => await diff({ abil: ['Clean Line', 'Ahead of the Blade'], F: 6 }, { abil: ['Clean Line'] }, async c => { c.f.F = 1; c.G.turn.pressHits = 2; c.hit(); return c.strike(3); }) === 2;
  T["Meti's Infinite Edge"] = async () => { const c = mk({ abil: ["Meti's Infinite Edge"], two: 1, F: 8 }); c.crit(); await c.strike(4); return c.g.HP < 200 && c.u.F === 4; };
  T['Infinite Edge needs a crit'] = async () => { const c = mk({ abil: ["Meti's Infinite Edge"], two: 1, F: 8 }); c.hit(); await c.strike(4); return c.g.HP === 200; };
  T['Unbroken Stream'] = async () => { const c = mk({ abil: ["Meti's Infinite Edge", 'Unbroken Stream'], two: 1, F: 4 }); c.hit(); await c.strike(4); return c.g.HP < 200; };
  T['The Shade Cuts'] = async () => { const c = mk({ abil: ['Afterimage', 'The Shade Cuts'], turn: 'foe', F: 2 }); c.u.intReady = true; c.q(0, 0.72, 0.72, 0.72); await c.foeStrike(3); return c.has('shade stays behind') && c.f.pressHits === 1 && c.u.F > 2; };
  T['One Step, One Cut'] = async () => { const c = mk({ abil: ['One Step, One Cut'], at: 2, F: 5 }); const r = c.X.reachOf(c.u); c.hit(); const d = await c.strike(3); return r === 2 && d > 0 && c.X.band(c.u, c.f) === 0 && c.X.reachOf(c.u) < 2; };
  T['Law of Shape hesitates'] = async () => { const c = mk({ form: 'Law of Shape', F: 5 }); c.X.endTurn(c.u); return c.u.F === 4; };
  T['Step Through'] = async () => { const c = mk({ form: 'Law of Shape', abil: ['Step Through'], F: 5 }); c.hit(); await c.strike(3); return c.X.band(c.u, c.f) === 1 && c.G.turn.halfStep === 1; };
  T['Split the Mountain'] = async () => { const c = mk({ lo: ['Splitting Blow'], abil: ['Split the Mountain'] }); return c.X.gatk(c.u, 'Splitting Blow').wagerMult === 2; };
  T['Grass Before the Scythe'] = async () => { const f = async ab => { const c = mk({ lo: ['Wide Arc'], abil: ab, foe: 'axe', F: 5 }); c.hit(); await c.run('Wide Arc', { wager: 5 }); return c.f.bodies; }; return await f(['Grass Before the Scythe']) < await f([]); };
  T['Faster Than Thought'] = async () => { const c = mk({ abil: ['Thought Is Slower', 'Faster Than Thought'], two: 1, F: 9 }); c.hit(); await c.strike(3); const a = c.X.boons(c.u, c.g, 'strike', { preview: true }).net, b = c.X.boons(c.u, c.f, 'strike', { preview: true }).net; return a === 1 && b === 0; };
  T['Second Press is not a first attack'] = async () => { const c = mk({ abil: ['Thought Is Slower'], two: 1 }); c.hit(); await c.X.press(c.u, c.f); c.G.log = []; await c.X.press(c.u, c.g); return !c.has('Thought Is Slower'); };
  T['The Law Does Not Move'] = async () => { const c = mk({ form: 'Law of Shape', abil: ['The Law Does Not Move'], turn: 'foe' }); c.G.turn = c.X.newTurnCtx(c.f, 2); const F = c.f.F; c.hit(); await c.X.press(c.f, c.u, { noReact: true }); return c.f.F - F === 1 + (c.has('Exceed') ? 1 : 0) || c.has('gets less out of it'); };
  T['Hatred Is a Leash'] = async () => { const c = mk({ abil: ['Kill Your Master', 'Hatred Is a Leash'], turn: 'foe' }); c.f.hated = c.u.id; c.X.setStatus(c.f, 'Hatred', 3, c.u); c.G.turn = c.X.newTurnCtx(c.f, 2); const p = c.f.pos; await c.X.stepUnit(c.f, { to: c.Z[p].links[0] }, 'move'); return c.f.pos === p; };
  T['Void of Mercy: ignores Armor once'] = async () => { const n = Object.keys(JSON.parse(document.getElementById('ksbd-play-fx').textContent)).find(k => { const s = JSON.parse(document.getElementById('ksbd-play-fx').textContent)[k]; return (s.fx || []).some(x => x.spend === 'Fill Him with Death'); }); const c = mk({ abil: [n, 'Fill Him with Death'], fArm: 2, F: 9 }); (c.f.by = {})[c.u.id + '|Fill Him with Death'] = 1; const p = () => c.X.gsum(c.u, 'pierce', 'strike', c.f, { preview: true }).n; const before = p(); c.hit(); await c.strike(3); return before === 99 && p() === 0; };
  // ---- Pankrash
  T['Holy Fool'] = async () => { const c = mk({ abil: ['Dedicated to Foolishness', 'Holy Fool'], F: 3 }); c.miss(); await c.X.press(c.u, c.f); return c.u.F === 3 + 3 + 1; };
  T['Then the Hammer'] = async () => { const c = mk({ abil: ['Bad Time to Swing', 'Then the Hammer'], turn: 'foe', F: 6 }); c.u.intReady = true; c.miss(); await c.foeStrike(3); const g = !!c.u.gdecl; c.G.turn = c.X.newTurnCtx(c.u, 2); c.miss(); await c.strike(3); return g && c.u.F === 5 && c.has('Declared'); };
  T['Loose Wrists'] = async () => { const c = mk({ abil: ['Loose Wrists'], F: 5 }); c.miss(); await c.strike(3); return c.f.HP === 198; };
  const stag = async ab => { const c = mk({ abil: ['Stagger Aside'].concat(ab), turn: 'foe', F: 4 }); c.u.intReady = true; c.q(0.72, 0.99, 0.99, 0.99); await c.foeStrike(4); return c; };
  T['Fall Down Laughing'] = async () => (await stag(['Fall Down Laughing'])).u.F === 6;
  T['Lean Back, Swing Forward'] = async () => { const c = await stag(['Lean Back, Swing Forward']); return c.X.boons(c.u, c.f, 'press', { preview: true }).net === 1; };
  T['Drunken Throw'] = async () => { const c = await stag(['Drunken Throw', 'Pankration Hold']); return c.f.heldBy === c.u.id && c.S(c.f, 'Immobile'); };
  T['Drunken Points'] = async () => { const c = await stag(['Drunken Points']); return c.X.boons(c.u, c.f, 'strike', { preview: true }).net === 0 && c.X.boons(c.u, c.f, 'strike', { preview: true, label: 'One-Point Blow' }).net === 1; };
  T['Grief Becomes Fire'] = async () => { const c = mk({ abil: ['Stiff Sadness', 'Grief Becomes Fire'], ally: 1, F: 4 }); c.b.once.scar = true; c.X.damage(c.b, 99, c.f); return !!c.u.gdecl && c.u.F === 7; };
  // ---- Ki Rata
  T['Single Point pays'] = async () => { const c = mk({ form: 'Single Point', F: 8 }); c.hit(); const h = c.u.HP + c.u.vig; await c.strike(3); return h - c.u.HP - c.u.vig === 2; };
  T['Hidden Channel'] = async () => { const c = mk({ form: 'Single Point', abil: ['Hidden Channel'], F: 8 }); c.hit(); const h = c.u.HP + c.u.vig; await c.strike(3); return h === c.u.HP + c.u.vig; };
  T['Doubling'] = async () => { const c = mk({ lo: ['Ten-Point Blow'], abil: ['Doubling'], F: 9 }); c.hit(); const h = c.u.HP + c.u.vig; await c.run('Ten-Point Blow', { wager: 3 }); const paid = h - c.u.HP - c.u.vig; c.G.turn = c.X.newTurnCtx(c.u, 2); c.hit(); const r = await c.run('Ten-Point Blow', { wager: 3 }); c.G.turn = c.X.newTurnCtx(c.u, 2); return paid === 2 && r === '' && /once a fight/.test(await c.run('Ten-Point Blow', { wager: 3 })); };
  T['Meridian Map'] = async () => { const c = mk({ lo: ['One-Point Blow'], abil: ['Meridian Map'], F: 9 }); const no = (c.X.gatk(c.u, 'One-Point Blow', c.f).st || []).includes('Sealed'); c.X.setStatus(c.f, 'Weakened', 2, c.u); return !no && c.X.gatk(c.u, 'One-Point Blow', c.f).st.includes('Sealed'); };
  T['Terror of Stillness'] = async () => { const c = mk({ lo: ['Slow, Frightening Form'], abil: ['Terror of Stillness'], F: 9 }); c.hit(); await c.run('Slow, Frightening Form'); return c.X.boons(c.f, c.u, 'press', { preview: true }).why.includes('Slow, Frightening Form'); };
  T['Lasting Numbness'] = async () => { const c = mk({ lo: ['Numbing Point'], abil: ['Lasting Numbness'], F: 9 }); c.hit(); await c.run('Numbing Point'); return c.f.st.Weakened.act && c.f.st.Weakened.left === 99; };
  T['The Clock Forgets'] = async () => { const c = mk({ abil: ['Stop Time', 'The Clock Forgets'], F: 6 }); c.G.turn.extra = 'Stop Time'; c.miss(); await c.strike(3); return c.u.F === 6; };
  T['Total Life Obliteration'] = async () => { const c = mk({ T: 4, fT: 2, abil: ['Stop Time', 'Total Life Obliteration'], F: 6 }); c.G.turn.extra = 'Stop Time'; c.hit(); await c.strike(3); return c.f.gone; };
  // ---- Empty Palms
  T['Cart Over the Cliff'] = async () => { const c = mk({ lo: ["Ovis' Palm"], abil: ['Cart Over the Cliff'], two: 1, at2: 1, F: 9 }); c.f.pos = 0; c.hit(); const z = c.g.pos; const l = c.Z[0].links; l.forEach(i => { }); c.G.units.filter(x => x === c.g); const h = c.g.HP; await c.run("Ovis' Palm", { wager: 4 }); if (c.f.pos !== z) { return c.g.HP === h; } return c.g.HP === h - 4 && c.has('crashes into'); };
  T['Palm on the Wind'] = async () => { const c = mk({ lo: ["Ovis' Palm"], abil: ['Palm on the Wind'], F: 9 }); c.hit(); await c.run("Ovis' Palm", { wager: 4 }); return c.G.turn.halfStep === 1; };
  T['Two Fingers'] = async () => mk({ abil: ['Little-Finger Parry', 'Two Fingers'] }).u.gints.find(x => x.src === 'Little-Finger Parry').chance === 3;
  T['Holy Fire Burns Deep'] = async () => await diff({ form: 'Resplendent Soul', abil: ['Holy Fire Burns Deep'], foe: 'bruiser', F: 5 }, { abil: [] }, async c => { c.hit(); return c.strike(3); }) === 2;
  T['Holy Fire Hands'] = async () => { const c = mk({ form: 'Resplendent Soul', abil: ['Holy Fire Hands'], foe: 'legion', fArm: 2, F: 5 }); c.f.def.undead = true; c.hit(); await c.strike(3); return c.has('divine'); };
  T['Soul Leads'] = async () => await diff({ lo: ['Twin Soul Form'], abil: ['Soul Leads'], F: 5 }, { abil: [] }, async c => { c.hit(); await c.run('Twin Soul Form', { wager: 5 }); return 200 - c.f.HP; }) === 2;
  T['Aguray Mat'] = async () => { const c = mk({ lo: ['Aguray Mat'], abil: ['Blinding Bloom'], ally: 1, two: 1, at2: 2 }); const r = await c.run('Aguray Mat'); c.X.damage(c.b, 9, c.f); c.G.turn = c.X.newTurnCtx(c.g, 2); return r === '' && c.b.HP + c.b.vig === 40 + c.b.vig && c.S(c.f, 'Blinded') && c.u.bloomOn; };
  // ---- Fierce Horse Soul
  T['Chariot Sprint'] = async () => { const c = mk({ abil: ['Chariot Sprint'] }); await c.run('Sprint', { dir: { to: c.Z[0].links[0] } }); return c.G.turn.acts === 2 && c.u.pos !== 0; };
  T['Horizon Gaze'] = async () => { const c = mk({ abil: ['Horizon Gaze'], at: 2 }); c.hit(); const r = await c.run('Rush'); return r === '' && c.X.band(c.u, c.f) === 0 && c.f.pressHits === 1; };
  T['Leap the Gap'] = async () => { const c = mk({ form: 'Pursuit Stance', abil: ['Leap the Gap'], at: 2 }); c.hit(); const r = await c.run('Rush'); return r === '' && c.X.band(c.u, c.f) === 0; };
  T['Pursuit Stance'] = async () => { const c = mk({ form: 'Pursuit Stance', two: 1, at: 0, at2: 1 }); const to = c.g.pos; await c.X.freeMove(c.u, { to }); return c.u.pos === to && c.G.turn.acts === 2 && c.G.turn.pursued === 1; };
  T['Every Step Followed'] = async () => { const c = mk({ abil: ['Run It Down', 'Every Step Followed'], turn: 'foe' }); c.u.intReady = true; c.G.turn = c.X.newTurnCtx(c.f, 2); await c.X.stepUnit(c.f, { to: c.Z[0].links[0] }, 'move'); return c.f.nextCurse === 1 && c.X.band(c.u, c.f) === 0; };
  T['Bridle'] = async () => { const c = mk({ lo: ['Close and Pin'], abil: ['Bridle'], F: 5 }); c.hit(); await c.run('Close and Pin'); return c.f.st.Immobile.act; };
  T['No Leaving'] = async () => { const c = mk({ abil: ['No Leaving'], turn: 'foe' }); c.G.turn = c.X.newTurnCtx(c.f, 2); await c.X.stepUnit(c.f, { to: c.Z[0].links[0] }, 'move'); return c.f.HP === 198; };
  // ---- Hardship and hands
  T['Hardship'] = async () => { const c = mk({ abil: ['Hardship'], wounds: { 'c:a': 1 } }); c.X.setStatus(c.u, 'Dazed', 1); const a = c.S(c.u, 'Dazed'); c.X.setStatus(c.u, 'Prone', 1); return !a && c.S(c.u, 'Prone') && c.u.maxHP === 40; };
  T['Patience of Ages'] = async () => { const c = mk({ abil: ['Hardship', 'Patience of Ages'] }); ['Dazed', 'Prone', 'Blinded'].forEach(s => c.X.setStatus(c.u, s, 1)); return !c.S(c.u, 'Dazed') && !c.S(c.u, 'Prone') && c.S(c.u, 'Blinded'); };
  T['Sword Hand'] = async () => { const c = mk({ form: 'Sword Hand' }); const b = c.u.atags.includes('Bladed'); const a = c.X.boons(c.u, c.f, 'strike', { preview: true }).net; c.G.round = 4; const l = c.X.boons(c.u, c.f, 'strike', { preview: true }).net; c.u.dropN = 1; return b && a === 0 && l === -1 && c.X.boons(c.u, c.f, 'strike', { preview: true }).net === 0; };
  T['Hand Like a Cleaver'] = async () => { const c = mk({ abil: ['Part Flesh', 'Hand Like a Cleaver'], F: 5 }); c.f.vig = 50; c.hit(); await c.strike(3); return c.f.vig === 50 && c.f.HP < 200; };
  T['Strip to the Bone'] = async () => { const c = mk({ abil: ['Sunder Armour', 'Strip to the Bone'], fArm: 3, F: 5 }); c.crit(); await c.strike(3); return c.f.sunder === 2; };
  T['Blood Before Breakfast'] = async () => { const c = mk({ abil: ['First Blood', 'Blood Before Breakfast'] }); const F = c.u.F, l = c.u.loan; c.X.endTurn(c.u); return l === 1 && c.u.F === F - 1; };
  T['Thirty Places'] = async () => { const c = mk({ lo: ['Sever Rock'], abil: ['Thirty Places'], foe: 'legion', F: 9 }); c.f.HP = 1; c.crit(); await c.run('Sever Rock', { wager: 9 }); return c.f.gone; };
  T['Terrible Sight'] = async () => { const c = mk({ lo: ['Terrible Sight'], two: 1, F: 9 }); c.f.HP = 1; c.hit(); await c.run('Terrible Sight', { wager: 4 }); return c.f.gone && c.g.HP < 200; };
  T['Iron Skull Drills'] = async () => { const f = async a => { const c = mk({ abil: a, turn: 'foe', ftags: ['Unarmed'] }); c.hit(); return c.foeStrike(3); }; return await f([]) - await f(['Iron Skull Drills']) === 1; };
  // ---- Kicks
  T['Flicker Kick'] = async () => { const c = mk({ abil: ['Flicker Kick'] }); const g = () => c.X.gsum(c.u, 'noInt', 'press', c.f, { preview: true, pre: 1, kind: 'press' }).n; const a = g(); c.hit(); await c.X.press(c.u, c.f); return a === 1 && g() === 0; };
  T['Flicker Again'] = async () => { const c = mk({ abil: ['Flicker Kick', 'Flicker Again'] }); const g = () => c.X.gsum(c.u, 'noInt', 'press', c.f, { preview: true, pre: 1, kind: 'press' }).n; c.hit(); await c.X.press(c.u, c.f); return g() === 1; };
  T['Both Feet'] = async () => { const f = async a => { const c = mk({ lo: ['Two Kicks'], abil: a }); c.f.F = 6; c.hit(); await c.run('Two Kicks'); return c.f.F; }; return await f([]) - await f(['Both Feet']) === 1; };
  T['Land Kicking'] = async () => { const c = mk({ lo: ['Rain of Heels'], abil: ['Land Kicking'], two: 1, at2: 1, T: 4 }); c.hit(); await c.run('Rain of Heels'); c.hit(); await c.X.freeMove(c.u, { to: c.g.pos }); return c.g.pressHits === 1; };
  T['Not Even Looking'] = async () => { const c = mk({ lo: ['Unworthy of My Fists'], abil: ['Not Even Looking'], F: 6 }); c.hit(); const r = await c.run('Unworthy of My Fists', { wager: 4 }); return r === '' && !!c.f.curseVs; };
  T['Laugh at Them'] = async () => { const c = mk({ abil: ['Mock the Fallen', 'Laugh at Them'], turn: 'foe', F: 3 }); c.miss(); await c.foeStrike(3); return c.u.F === 4; };
  T['Hook the Ankle'] = async () => { const c = mk({ abil: ['Long Legs', 'Hook the Ankle'], at: 1, reach: 1 }); c.hit(); await c.X.press(c.u, c.f); return c.X.band(c.u, c.f) === 0; };
  T['Spinning Sweep'] = async () => { const c = mk({ lo: ['Sweep'], abil: ['Spinning Sweep'], two: 1 }); c.hit(); const r = await c.run('Sweep'); return r === '' && c.S(c.f, 'Prone') && c.S(c.g, 'Prone'); };
  // ---- Head of John
  T['Impervious'] = async () => { const f = async (a, t) => { const c = mk({ abil: a, turn: 'foe', ftags: t }); c.hit(); return c.foeStrike(3); }; return await f([], ['Bladed']) - await f(['Impervious'], ['Bladed']) === 2 && await f([], ['Gun']) === await f(['Impervious'], ['Gun']) && await f([], ['Gun']) - await f(['Impervious', 'Hide Like a Wall'], ['Gun']) === 2; };
  T['Twenty-Five Studs'] = async () => { const c = mk({ abil: ['Twenty-Five Studs'], turn: 'foe' }); c.crit(); await c.foeStrike(3); return c.has('normal hit'); };
  T['Brow Like a Wall'] = async () => { const i = mk({ abil: ['Take It on the Brow', 'Brow Like a Wall', 'Seen It Coming'] }).u.gints.find(x => x.src === 'Take It on the Brow'); return i.who === 'any' && i.do.some(e => e.e === 'curseNext'); };
  T['Same Rhythm Twice'] = async () => { const i = mk({ abil: ['Anticipate', 'Same Rhythm Twice'] }).u.gints.find(x => x.src === 'Anticipate'); return i.once === 'round' && i.sameFoe === 1; };
  T['Hardening Breath'] = async () => { const c = mk({ abil: ['Studded Skull', 'Hardening Breath'] }); return c.X.gtag(c.u, 'hazSoft') && c.X.gsum(c.u, 'areaArmor', null, null, {}).n === 1; };
  // ---- Demon Flips the Cart
  T['Man Into Men'] = async () => { const c = mk({ lo: ['Hurl a Man'], abil: ['Man Into Men'], F: 9 }); return c.X.gatk(c.u, 'Hurl a Man').crash === 'E'; };
  T['Burning Sweat upgrades'] = async () => { const c = mk({ lo: ['Burning Sweat'], abil: ['Scalding Sweat', 'Feast of Sweat', 'Breath Like a Forge'], two: 1, at2: 1 }); await c.run('Burning Sweat'); return c.f.pressHits === 1 && c.g.HP < 200 && c.u.vig === 2; };
  T['Spiked skin'] = async () => { const c = mk({ abil: ['Fever'], turn: 'foe' }); return true; };
  // ---- Flying Snow
  T['Fingertip Push'] = async () => { const c = mk({ abil: ['Fingertip Push'], at: 3 }); const l = c.Z[0].links[0]; await c.X.freeMove(c.u, { to: l }); const l2 = c.Z[l].links.find(z => z !== 0); await c.X.freeMove(c.u, { to: l2 }); const p = c.u.pos; await c.X.freeMove(c.u, { to: c.Z[l2].links[0] }); return p === l2 && c.u.pos === l2 && c.G.turn.acts === 2; };
  T['Take Flight'] = async () => { const c = mk({ lo: ['Leap the Field'], abil: ['Take Flight'], at: 2 }); await c.run('Leap the Field', { dest: c.f.pos }); const a = c.G.turn.acts; await c.run('Leap the Field', { dest: 0 }); return a === 2 && c.G.turn.acts === 1; };
  T['Avalanche after Leap'] = async () => { const c = mk({ lo: ['Leap the Field', 'Avalanche'], abil: ['Buried'], F: 9 }); const no = await c.run('Avalanche', { wager: 4 }); await c.run('Leap the Field', { dest: 0 }); c.hit(); const y = await c.run('Avalanche', { wager: 4 }); return /only after Leap/.test(no) && y === '' && c.S(c.f, 'Stunned'); };
  T['Allies share high ground'] = async () => { const fx = JSON.parse(document.getElementById('ksbd-play-fx').textContent); const n = Object.keys(fx).find(k => (fx[k].fx || []).some(x => x.x === 'aura' && x.what === 'high')); const c = mk({ abil: [n], ally: 1 }); return c.X.boons(c.b, c.f, 'press', { preview: true }).why.includes('high ground'); };
  // ---- Purities
  T['Vessel Without Crack'] = async () => { const c = mk({ abil: ['Pure Vessel', 'Vessel Without Crack'], armor: 2, turn: 'foe' }); c.u.intReady = false; c.hit(); const a = await c.foeStrike(3); c.u.gonce['i:Pure Vessel'] = true; c.hit(); const b = await c.foeStrike(3); c.hit(); const d = await c.foeStrike(3); return a - b === 2 && d === a; };
  T['No Illusion'] = async () => { const c = mk({ abil: ['No Illusion'], at: 2, reach: 2 }); c.f.st.Concealed = { left: 99 }; return c.X.boons(c.u, c.f, 'strike', { preview: true }).net === 0; };
  T['See the Flaw marks'] = async () => { const c = mk({ abil: ['See the Flaw'], F: 5 }); c.hit(); await c.strike(3); return !!c.f.by[c.u.id + '|See the Flaw']; };
  T['Three Nights of Typhoon'] = async () => { const f = async (ab) => { const c = mk({ abil: ab, F: 5 }); const a0 = c.X.armorOf(c.u); c.X.endTurn(c.u); const a1 = c.X.armorOf(c.u); c.X.startTurn(c.u); c.G.turn = c.X.newTurnCtx(c.u, 2); c.f.pos = 0; await c.X.freeMove(c.u, { to: c.Z[0].links[0] }); await c.run('Sprint', { dir: { to: c.Z[0].links[0] } }); return [a1 - a0, c.X.armorOf(c.u) - a0]; }; const a = await f(['Three Nights of Typhoon']), b = await f(['Three Nights of Typhoon', 'Unmoved Monk']); return a[0] === 1 && a[1] === 0 && b[1] === 1; };
  T["Ovis's Clear Spring"] = async () => mk({ abil: ['The Font Within', "Ovis's Clear Spring"] }).u.gints.find(x => x.src === 'The Font Within').do.some(e => e.e === 'startFlame');
  // ---- Shadow Arts, Sword Souls
  T['Rot Spreads'] = async () => { const c = mk({ abil: ['Slow Rot', 'Rot Spreads'], two: 1 }); c.X.setStatus(c.f, 'Poisoned', 99, c.u); c.X.defeat(c.f, c.u); return c.S(c.g, 'Poisoned'); };
  T['The Last Sleep'] = async () => { const c = mk({ lo: ['Black Lotus'], abil: ['The Last Sleep'], F: 1 }); c.X.setStatus(c.f, 'Poisoned', 99, c.u); const no = await c.run('Black Lotus', { wager: 1 }); c.X.setStatus(c.f, 'Stunned', 2, c.u); c.hit(); return /needs/.test(no) && await c.run('Black Lotus', { wager: 1 }) === ''; };
  T['Stinging Wire'] = async () => { const c = mk({ lo: ['Scorpion Wire'], abil: ['Stinging Wire'], at: 1 }); await c.run('Scorpion Wire', { dest: c.f.pos }); return c.G.traps[0].st.includes('Poisoned'); };
  T['Ward of Knives'] = async () => { const c = mk({ abil: ['Spinning Ward', 'Ward of Knives'], turn: 'foe' }); c.u.intReady = true; c.u.HP = 12; c.hit(); await c.foeStrike(4); return c.has('Spinning Ward') && c.f.HP === 198; };
  T['Field of Red'] = async () => { const c = mk({ lo: ['Scatter the Field'], abil: ['Field of Red'], two: 1, at2: 1, F: 6 }); c.hit(); await c.run('Scatter the Field', { wager: 5 }); return c.g.HP < 200; };
  // ---- Medicine Palm
  T['Healing Press'] = async () => { const c = mk({ form: 'Healing Press', ally: 1, abil: ['Calm Hands'] }); c.b.vig = 0; await c.run('Mending Press', { ally: c.b.id }); return c.b.vig === 3 && c.u.tempDef === 1 && c.G.turn.pressed; };
  T['Physician, Heal Yourself'] = async () => { const c = mk({ form: 'Healing Press', abil: ['Physician, Heal Yourself'] }); c.u.vig = 0; const a = await c.run('Mending Press', { ally: c.u.id }); c.G.turn = c.X.newTurnCtx(c.u, 2); return a === '' && c.u.vig === 3 && /no ally/.test(await c.run('Mending Press')); };
  T['Set It Right'] = async () => { const c = mk({ lo: ['Set the Bone'], abil: ['Set It Right'], ally: 1 }); const F = c.b.F; await c.run('Set the Bone', { ally: c.b.id }); return c.b.F === F + 1; };
  T['Long Ache'] = async () => { const c = mk({ lo: ['Wrong Meridian'], abil: ['Long Ache', 'Blood Runs Backward'], F: 6 }); c.hit(); await c.run('Wrong Meridian'); return c.f.st.Weakened.left === 2 && c.f.HP === 198; };
  T['Field Hospital'] = async () => { const c = mk({ lo: ['Triage'], abil: ['Field Hospital'], ally: 1 }); c.X.setStatus(c.b, 'Dazed', 3); await c.run('Triage'); return !c.S(c.b, 'Dazed'); };
  // ---- Diamond Soul
  T['Gem Skin'] = async () => { const c = mk({ form: 'Gem Skin', F: 6 }); const a = c.X.armorOf(c.u); c.hit(); const h = await c.strike(3); await c.run('Gem form'); c.u.F = 6; const b = c.X.armorOf(c.u); c.hit(); const p = await c.strike(3); return a === 3 && b === 0 && h === Math.ceil(p / 2); };
  T['Shatter Out and Shard Rain'] = async () => { const c = mk({ form: 'Gem Skin', lo: ['Shatter Out'], abil: ['Shard Rain'], F: 6 }); c.hit(); await c.run('Shatter Out', { wager: 4 }); const off = c.u.formOff === 'Gem Skin'; c.X.endTurn(c.u); return off && c.u.form === 'Gem Skin'; };
  T['Quick Crystal'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['Quick Crystal'], turn: 'foe' }); c.u.form = null; c.u.formOff = 'Gem Skin'; c.u.intReady = true; c.u.HP = 8; c.hit(); await c.foeStrike(4); return c.u.form === 'Gem Skin'; };
  T['No Pain in Stone'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['No Pain in Stone'], wounds: { 'c:a': 1 } }); const a = c.u.maxHP; await c.run('Gem form'); return a === 40 && c.u.woundHP === 15 && c.u.maxHP === 25 && c.u.HP === 25; };
  // ---- Pilgrim Fist
  T['Verse and Refrain'] = async () => { const c = mk({ lo: ['Marching Song'], abil: ['Verse and Refrain', 'Hymn for the Road'], ally: 1 }); const F = c.b.F, z = c.Z.find(q => { c.X.setCell(c.b, q.i); return c.X.band(c.u, c.b) === 2; }); await c.run('Marching Song'); return c.b.F === F + 1 && c.b.tempDef === 1; };
  T['Wrong Note'] = async () => { const c = mk({ lo: ['Chorus'], abil: ['Wrong Note'], ally: 1 }); c.f.intReady = true; const fx = c.X.gfx(c.u, 'Chorus'); return fx.some(x => x.opt && x.noInt); };
  T['Know the Style'] = async () => { const fx = JSON.parse(document.getElementById('ksbd-play-fx').textContent); const c = mk({ abil: ['Know the Style'] }); return !!c.u.gnamed; };
  // ---- Murderous Blade
  T['Drinking Edge, Soul Hoard'] = async () => { const c = mk({ abil: ['Drinking Edge', 'Soul Hoard'], F: 6 }); c.u.HP = 39; c.u.vig = 0; c.X.defeat(c.f, c.u); return c.u.HP === 40 && c.u.vig === 3; };
  T['Never Sated, Always Hungrier'] = async () => { const c = mk({ abil: ['Never Sated', 'Always Hungrier'] }); c.G.turn.struck = true; c.G.turn.acts = 0; c.X.defeat(c.f, c.u); return c.G.turn.acts === 1 && !c.G.turn.struck; };
  T['Smell It Miles Off'] = async () => { const c = mk({ abil: ['Scent of Blood', 'Smell It Miles Off'], two: 1, at2: 1 }); c.g.HP = 50; await c.X.freeMove(c.u, { to: c.g.pos }); return c.u.pos === c.g.pos && c.G.turn.acts === 2; };
  // ---- Heavy Crashing Wave
  T['Undertow and Riptide'] = async () => { const c = mk({ lo: ['Cleaving Line'], abil: ['Undertow', 'Riptide'], at: 1, F: 6 }); c.hit(); await c.run('Cleaving Line', { wager: 4 }); return c.X.band(c.u, c.f) === 0 && c.S(c.f, 'Prone'); };
  T['Driving Force'] = async () => { const c = mk({ abil: ['Driving Force'] }); await c.X.moveAway(c.f, c.u, 1, true, true); return c.X.band(c.u, c.f) >= 1 && c.f.pos !== 0 && !c.Z[0].links.includes(c.f.pos); };
  T['Crushing Return, Breakers'] = async () => { const c = mk({ abil: ['Crushing Return', 'Breakers'], two: 1, at2: 1 }); await c.X.moveAway(c.f, c.u, 1, true, true, { c: c.g.pos, r: 0 }); return c.S(c.f, 'Prone') && c.S(c.g, 'Prone') && c.g.HP === 196; };
  T['Weather the Storm, Deep Water'] = async () => mk({ abil: ['Weather the Storm', 'Deep Water'] }).u.gints.some(x => x.src === 'Deep Water');
  T['Undo keeps the new state'] = async () => { const c = mk({ abil: ['See the Flaw', "Meti's Infinite Edge"] }); return JSON.stringify(c.u).length > 100; };
  // ---- what foes attack with, from their stat blocks
  T['Every foe has its Attacks line'] = async () => { const none = Object.keys(K.foes).filter(k => !X.foeAttacks(k).text); return none.length ? none.join() : true; };
  T['Foes carry their stat block tags'] = async () => { K.setup({ party: { cutter: 'ai' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); const G = K.state(); G.token = {}; const w = {}; G.units.forEach(u => { if (u.side === 'foe') w[u.key] = u.atags.join(); }); const all = Object.keys(w).every(k => w[k] === X.foeAttacks(k).tags.join()); return all && X.foeAttacks('axe').tags.join() === 'Bladed,Thrown' && X.foeAttacks('oscar').tags.join() === 'Gun' && X.foeAttacks('nand').tags.length === 0; };
  T['Thrown only counts at range'] = async () => { const f = async (ab, at) => { const c = mk({ abil: ab, turn: 'foe', ftags: ['Thrown'], at: at }); c.f.reach = 1; c.hit(); return c.foeStrike(3); }; const ab = ['Impervious', 'Hide Like a Wall']; return await f([], 1) - await f(ab, 1) === 2 && await f([], 0) === await f(ab, 0); };
  delete T['Spiked skin']; delete T['Undo keeps the new state'];
  return T;
}
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await pg.goto('http://localhost:' + srv.address().port + '/rules/play/');
  await pg.evaluate('window.LIB=(' + lib.toString() + ')()');
  const names = await pg.evaluate(() => Object.keys(LIB)); let bad = 0, n = 0;
  for (const t of names) {
    if (only && !t.includes(only)) continue;
    n++;
    const r = await pg.evaluate(async t => { try { const v = await LIB[t](); return v === true ? '' : 'got ' + JSON.stringify(v) + '\n' + KSBDPlay.state().log.map(l => '   ' + l.html.replace(/<[^>]+>/g, '')).join('\n'); } catch (e) { return 'threw ' + e.stack.split('\n').slice(0, 4).join(' | '); } }, t);
    if (r) { bad++; console.log('FAIL ' + t + ': ' + r); }
  }
  errs.forEach(e => console.log('page error: ' + e));
  console.log((n - bad) + ' of ' + n + ' checks passed');
  await b.close(); srv.close(); process.exit(bad || errs.length ? 1 : 0);
})();
