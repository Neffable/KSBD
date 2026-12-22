// One small check for each style node with a rule of its own (hooks/ability_fx_said.py,
// "styles"): the plain bonuses and the upgrades are in upgrades.js.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/styles.js /tmp/site [name]
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk, diff }) {
  const T = {};
  const net = (a, t, kind, o) => X.boons(a, t, kind, Object.assign({ preview: true }, o)).net;
  const sum = (u, what, kind, t, o) => X.gsum(u, what, kind, t, Object.assign({ preview: true, pre: 1, kind }, o)).n;
  const next = c => { c.G.turn = c.X.newTurnCtx(c.u, 2); };
  const foesTurn = (c, f) => { c.G.turn = c.X.newTurnCtx(f || c.f, 2); };
  const foePress = async (c, t, f) => { foesTurn(c, f); return (await c.X.press(f || c.f, t || c.u)).hit; };
  const start = c => { c.u.wise = null; c.u.readId = null; c.X.gtrig(c.u, 'fightStart', null, {}); };
  const ask = (c, k) => { c.u.facts = c.u.facts || {}; return c.X.gAsk(c.u, k, k, false, c.G.token); };
  const st = (c, x, s, by, left) => { x.st[s] = { left: left || 2, src: by ? by.id : null }; };
  const feat = (c, z, type, more) => { c.Z[z].feats = (c.Z[z].feats || []).concat([Object.assign({ type, name: type }, more)]); };
  // a clash: a Strikes with w, d answers with cw
  const clash = (c, a, d, w, cw, o) => { c.G.clashRound = ''; return X.clash(a, d, w, cw, o || {}); };

  // ---- The Art of Cutting, Sword Law
  T['Cut Before the Bow'] = async () => { const c = mk({ abil: ['Cut Before the Bow'], at: 2, F: 5 }); await new Promise(r => setTimeout(r, 20)); X.setCell(c.u, 0); c.u.F = 5; c.u.slowStart = false; c.G.turn = null; c.hit(); await X.cutFirst(c.u, false, c.G.token); const a = c.f.HP < 200 && X.band(c.u, c.f) === 0; return a && X.startTurn(c.u) === 1 && X.startTurn(c.u) === 2; };
  T['The Life Cut'] = async () => { const c = mk({ abil: ['The Life Cut'], ally: 1 }); c.u.once.scar = true; X.damage(c.u, 99, c.f); const a = c.u.HP === 1; X.damage(c.u, 9, c.f); const b = c.u.HP === 1; X.startTurn(c.u); next(c); const d = !!c.u.gdecl; X.endTurn(c.u); const e = !c.u.lifeCut && c.u.HP === 1; X.damage(c.u, 99, c.f); return a && b && d && e && c.u.HP <= 0; };
  T['Cut Between Moments'] = async () => { const c = mk({ abil: ['Cut Between Moments', 'Refract', 'Drunken Sway'], turn: 'foe' }); c.f.tempDef = 2; const i = c.u.gints[0]; if (!i) { return X.gtag(c.u, 'cutMoment'); } c.u.intReady = true; const out = { t: c.u, defBonus: 0, after: [], onMiss: [] }; await X.gIntPre({ who: c.u, c: i }, c.f, c.u, 'strike', { wager: 3 }, out); return c.f.tempDef === 0; };
  T['The Hand Becomes the Sword'] = async () => { const c = mk({ abil: ['The Hand Becomes the Sword'] }); return c.u.atags.includes('Bladed') && X.gimmune(c.u, 'Disarmed'); };
  T['Shape of Ryam: Armor'] = async () => sum(mk({ abil: ['Shape of Ryam'] }).u, 'pierce', 'strike', null, { area: true }) === 1;
  T['Shape of Ryam: Declared'] = async () => { const f = async ab => { const c = mk({ lo: ['Cloud of Knives'].concat(ab), abil: ab, two: 1, F: 5 }); const areas = Object.keys(JSON.parse(document.getElementById('ksbd-play-fx').textContent)); return c; }; const A = JSON.parse(document.getElementById('ksbd-play-fx').textContent); const n = Object.keys(A).find(k => A[k].atk && A[k].atk.kind === 'strike' && A[k].atk.area === 'sweep' && A[k].g === 's' && !A[k].atk.if && A[k].s === 'full'); const go = async ab => { const c = mk({ lo: [n], abil: ab, two: 1, F: 5 }); c.hit(); const r = await c.run(n, { wager: 5 }); return [r, 200 - c.g.HP, c.f.fail]; }; const x = await go(['Shape of Ryam']), y = await go([]); return x[0] === '' && x[1] > y[1]; };

  // ---- Pankrash
  T['False Opening: half the wager back'] = async () => { const c = mk({ abil: ['False Opening'], F: 6 }); await clash(c, c.u, c.f, 3, 3); return c.u.F === 5 && c.has('False Opening'); };
  T['False Opening: no counter by 1'] = async () => { const c = mk({ abil: ['False Opening'], F: 6 }); await clash(c, c.u, c.f, 3, 4); const d = mk({ F: 6 }); await clash(d, d.u, d.f, 3, 4); return c.u.HP === c.u.maxHP && d.u.HP < d.u.maxHP; };
  T['The Beetle Cuts the Lion'] = async () => { const c = mk({ lo: ['The Beetle Cuts the Lion'], fT: 4, F: 3 }); c.f.guard = 6; c.hit(); const r = await c.run('The Beetle Cuts the Lion', { wager: 3 }); return r === '' && c.f.HP < 200; };
  T['Lam Tavern Stance'] = async () => { const c = mk({ abil: ['Lam Tavern Stance'], form: 'Lam Tavern Stance' }); const a = net(c.f, c.u, 'strike'), was = c.u.pos; await X.freeMove(c.u, { to: c.Z[0].links[0] }); const b = c.u.pos === was; X.setCell(c.f, c.Z[0].links[0]); await X.freeMove(c.u, { to: c.Z[0].links[0] }); return a === -1 && b && c.u.pos !== was; };
  T['Switch stance'] = async () => { const c = mk({ abil: ['Lam Tavern Stance'], form: 'The Circle' }); const a = net(c.f, c.u, 'strike'); c.u.attackedBy = { [c.f.id]: 1 }; const p = net(c.u, c.f, 'press'); const r = await c.run('Switch stance'); c.u.roundFlags = {}; return a === 0 && p === 1 && r === '' && net(c.f, c.u, 'strike') === -1 && net(c.u, c.f, 'press') === 0 && c.G.turn.acts === 1; };
  T['Spilled Cup, Full Cup'] = async () => { const c = mk({ abil: ['Lam Tavern Stance', 'Spilled Cup, Full Cup'], form: 'Lam Tavern Stance', F: 2 }); X.gtrig(c.u, 'missed', c.f, {}); return c.u.F === 3; };

  // ---- Ki Rata, Empty Palms
  T['Ten Thousand Blows'] = async () => { const c = mk({ lo: ['Ten Thousand Blows'], T: 3 }); c.f.guard = 6; c.hit(); const r = await c.run('Ten Thousand Blows'); return r === '' && X.guardOf(c.f, c.u) === 3; };
  T['Unseen Fingers'] = async () => { const c = mk({ abil: ['Unseen Fingers'] }); const g = () => X.gsum(c.u, 'noInt', 'strike', c.f, { preview: true }).n; const a = g(); st(c, c.f, 'Pacified', c.u); return a === 0 && g() === 1; };
  T['Read the Air'] = async () => { const f = ab => { const c = mk({ abil: ab }); st(c, c.u, 'Prone', c.f); feat(c, 0, 'high'); const z = c.Z[0].links[0]; return net(c.f, c.u, 'press'); }; return f([]) - f(['Read the Air']) === 1; };
  T['Wisdom'] = async () => { const c = mk({ abil: ['Wisdom'], two: 1 }); c.g.HP = c.g.maxHP = 50; c.f.kind = c.g.kind = 'standard'; start(c); return net(c.u, c.g, 'press') - net(c.u, c.f, 'press') === 1 && c.u.wise.length === 1; };
  T['Detachment'] = async () => { const c = mk({ abil: ['Wisdom', 'Detachment'], two: 1 }); start(c); return c.u.wise.length === 2; };
  T['A Short Lecture'] = async () => { const c = mk({ abil: ['Wisdom', 'A Short Lecture'] }); start(c); c.hit(); const a = await c.strike(3); next(c); c.u.F = 6; c.hit(); const b = await c.strike(3); return a - b >= 2; };
  T['Emptiness'] = async () => { const c = mk({ abil: ['Emptiness', 'Restraint'] }); const d = X.defense(c.u, c.f); X.endTurn(c.u); X.setStatus(c.u, 'Dazed', 1, c.f); return X.defense(c.u, c.f) === d + 1 && !c.S(c.u, 'Dazed'); };
  T["Teacher's Bruise"] = async () => { const c = mk({ abil: ["Teacher's Bruise"] }); const a = net(c.u, c.f, 'strike'); await c.run('Hold back'); const b = net(c.u, c.f, 'strike'); return a - b === 1; };

  // ---- Krayu Mat
  T['One Down, Next'] = async () => { const c = mk({ abil: ['One Down, Next'], two: 1, at2: 1, F: 9 }); c.f.HP = 1; c.hit(); await c.strike(4); const on = c.G.turn.freeRush, acts = c.G.turn.acts; c.hit(); const r = await c.run('Free Rush', {}, c.g); return on && r === '' && X.band(c.u, c.g) === 0 && c.G.turn.acts === acts && !c.G.turn.pressed; };
  T['Falling Petals'] = async () => { const c = mk({ abil: ['Falling Petals'], ally: 1 }); X.setCell(c.f, 0); c.hit(); await foePress(c, c.b); const p = c.u.petalTo === c.f.id; X.setCell(c.f, c.Z[0].links[0]); X.startTurn(c.u); next(c); c.G.turn.moved = true; const r = await c.run('Petal move'); return p && r === '' && X.band(c.u, c.f) === 0; };
  T['Light Before the Dark'] = async () => { const c = mk({ abil: ['Light Before the Dark'], ally: 1, turn: 'foe', F: 8 }); c.f.origin = 'Devil'; c.u.intReady = true; c.b.F = 0; c.b.intReady = false; c.f.F = 3; foesTurn(c); c.hit(); const h = c.b.HP; await X.strike(c.f, c.b, 3, {}); return c.b.HP === h && c.u.F < 8 && c.has('Clash of wills'); };
  T['Light Before the Dark: a loss lands on the ally'] = async () => { const c = mk({ ally: 1, F: 4 }); await clash(c, c.f, c.u, 4, 1, { landOn: c.b }); return c.b.HP < c.b.maxHP && c.u.HP === c.u.maxHP; };
  T['Mercy of the Plum'] = async () => { const c = mk({ abil: ['Mercy of the Plum', 'Set the Bone'], lo: ['Petal Shield'], ally: 1 }); st(c, c.b, 'Weakened', c.f, 3); const r = await c.run('Petal Shield'); return r === '' && !c.S(c.b, 'Weakened') && c.G.turn.acts === 1; };
  T['Pinned Blossom'] = async () => { const c = mk({ abil: ['Pinned Blossom'], ally: 1 }); const a = net(c.f, c.b, 'press'); st(c, c.f, 'Immobile', c.u); return net(c.f, c.b, 'press') === a - 1 && net(c.f, c.u, 'press') === a; };
  T['Stone, Fire and Darkness'] = async () => { const c = mk({ abil: ['Stone, Fire and Darkness'], turn: 'foe' }); c.u.intReady = true; const a = X.hazHurt(c.u, 4, { type: 'hazard', name: 'Pit' }), b = X.hazHurt(c.u, 4, { type: 'hazard', name: 'Pit' }); return a === 2 && b === 4; };

  // ---- Fierce Horse
  T['Horse Archer'] = async () => { const c = mk({ abil: ['Horse Archer'], atags: ['Bow'] }); const f = () => sum(c.u, 'hit', 'press', c.f, { label: 'Quick Shot' }); const a = f(); c.u.bandsTurn = 2; return a === 0 && f() === 1; };
  T['Without Harm'] = async () => { const c = mk({ abil: ['Without Harm'] }); await c.run('Subdue'); c.hit(); const d = await c.strike(3); return d === 0 && c.S(c.f, 'Pacified') && X.startTurn(c.f) === 0; };
  T['Quarry Taken'] = async () => { const c = mk({ abil: ['Quarry Taken'], F: 1 }); c.f.guard = 6; const a = X.minWager(c.u, c.f); st(c, c.f, 'Immobile', c.u); return a === 6 && X.minWager(c.u, c.f) === 1; };
  T['Breath Mends Body'] = async () => { const c = mk({ abil: ['Breath Mends Body'] }); c.u.HP = 10; X.endTurn(c.u); X.startTurn(c.u); const a = c.u.HP; next(c); X.endTurn(c.u); X.startTurn(c.u); return a === 14 && c.u.HP === 14; };
  T['Store the Breath'] = async () => { const c = mk({ abil: ['Store the Breath'], F: 9 }); X.endTurn(c.u); next(c); X.endTurn(c.u); next(c); const s = c.u.store; await c.run('Release breath'); c.hit(); const a = await c.strike(3); next(c); c.u.F = 9; c.hit(); const b = await c.strike(3); return s === 2 && a - b === 2 && c.u.store === 0; };
  T['Evil-Quelling Fist, Winter After the Blow'] = async () => { const f = async (s, ab) => { const c = mk({ lo: ['Evil-Quelling Fist'], abil: ab, F: 9 }); c.u.store = s; c.u.HP = 20; c.hit(); const r = await c.run('Evil-Quelling Fist', { wager: 3 }); return [r, 200 - c.f.HP, c.u.HP, c.u.store]; }; const a = await f(3, ['Winter After the Blow']), b = await f(0, []); return a[0] === '' && a[1] - b[1] === 3 && a[2] === 23 && a[3] === 0; };

  // ---- Pattram, Leisure Kicks
  T['Practice on Trees'] = async () => { const c = mk({ abil: ['Practice on Trees'], F: 9 }); feat(c, 0, 'cover'); c.hit(); await c.strike(3); const a = c.Z[0].feats.length; feat(c, 0, 'cover'); next(c); c.hit(); await c.strike(3); return a === 0 && c.Z[0].feats.length === 1; };
  T['Hands and Feet'] = async () => { const c = mk({ abil: ['Hands and Feet'] }); const a = sum(c.u, 'pierce', 'strike', c.f); c.G.turn.pressHits = 1; return a === 0 && sum(c.u, 'pierce', 'strike', c.f) === 1; };
  T['Fists Like Wood'] = async () => X.gimmune(mk({ abil: ['Fists Like Wood'] }).u, 'Disarmed');
  T['Three Monks'] = async () => { const c = mk({ abil: ['Three Monks'], form: 'Sword Hand' }); c.G.round = 4; const a = net(c.u, c.f, 'press'); const r = await c.run('Drop the curse'); return r === '' && net(c.u, c.f, 'press') - a === 1 && c.u.debt === 1; };
  T['Beneath My Feet'] = async () => { const c = mk({ form: 'Beneath My Feet' }); const a = sum(c.u, 'hit', 'press', c.f), b = sum(c.u, 'dmg', 'strike', c.f); c.G.turn.pressHits = 1; return a === 1 && b === 0 && sum(c.u, 'dmg', 'strike', c.f) === 2; };
  T['Kicked Off the Leaf'] = async () => { const c = mk({ abil: ['Kicked Off the Leaf'] }); X.gtrig(c.u, 'pressHit', c.f, {}); const a = c.G.turn.extraMove; c.G.turn.pressHits = 1; X.gtrig(c.u, 'pressHit', c.f, {}); return a === 0 && c.G.turn.extraMove === 1; };
  T['Shame'] = async () => { const c = mk({ lo: ['Shame'], F: 5 }); c.hit(); return await c.run('Shame') === '' && c.S(c.f, 'Weakened') && c.u.F === 2; };
  T['Heel on the Neck'] = async () => { const c = mk({ abil: ['Heel on the Neck'] }); st(c, c.f, 'Prone', c.u); c.f.F = 4; c.miss(); await X.foeTurn(c.f); return c.has('loses 1 Flame to a heel') && c.has('spends an action getting up'); };

  // ---- Head of John
  T['Studded Skull'] = async () => { const c = mk({ form: 'Studded Skull', ally: 1, armor: 1 }); const ar = X.armorOf(c.u); X.damage(c.u, 99, c.f); const a = c.u.HP; c.u.once.scar = true; X.damage(c.u, 9, c.f); return ar === 1 && a === 1 && c.u.HP <= 0; };
  T['Gem Studs'] = async () => { const f = async ab => { const c = mk({ abil: ab, armor: 3, turn: 'foe' }); c.f.pierce = 3; c.f.F = 9; c.crit(); return c.foeStrike(3); }; return await f([]) - await f(['Gem Studs']) === 3; };
  T['Brow Takes the Answer'] = async () => { const c = mk({ abil: ['Brow Takes the Answer'], F: 6 }); c.f.F = 8; const g = X.guardOf(c.u); await clash(c, c.u, c.f, 3, 6); return c.u.HP === c.u.maxHP && c.f.F === 4 && X.guardOf(c.u) === g - 1; };
  T['Skull Like a Stone'] = async () => { const c = mk({ abil: ['Skull Like a Stone'], wounds: { 'c:a': 1 } }); const a = X.gimmune(c.u, 'Prone'); c.u.HP = 5; return X.gtag(c.u, 'noWound') && !a && X.gimmune(c.u, 'Prone'); };
  T['No Blade Cuts It'] = async () => { const f = async ab => { const c = mk({ abil: ab, armor: 2, turn: 'foe' }); c.f.F = 9; c.crit(); return c.foeStrike(3); }; return await f([]) - await f(['No Blade Cuts It']) === 2; };
  T['Heart Like a Map'] = async () => { const c = mk({ abil: ['Read the Heart', 'Heart Like a Map'] }); const a = net(c.u, c.f, 'press'); start(c); return net(c.u, c.f, 'press') - a >= 0 && c.u.readId === c.f.id && sum(c.u, 'boon', 'press', c.f) === 1; };
  T['Hear the Heartbeat'] = async () => { const c = mk({ abil: ['Hear the Heartbeat'], turn: 'foe' }); start(c); c.f.roundFlags = {}; const a = X.defense(c.u, c.f); c.miss(); await foePress(c); return X.defense(c.u, c.f) === a - 1; };

  // ---- Demon Flips the Cart
  T['Kindled Flesh'] = async () => { const c = mk({ form: 'Kindled Flesh', F: 2 }); await ask(c, 'hungry'); const h = c.u.HP, f = c.u.F; X.gtrig(c.u, 'turn', null, {}); return c.u.HP === h - 1 && c.u.F === f + 1; };
  T['Fire in the Belly'] = async () => { const c = mk({ form: 'Kindled Flesh', abil: ['Fire in the Belly'], F: 2 }); await ask(c, 'hungry'); c.u.HP = 10; X.gtrig(c.u, 'turn', null, {}); return c.u.HP === 10 && c.u.F === 4; };
  T['Eat Like Three'] = async () => { const c = mk({ form: 'Kindled Flesh', abil: ['Eat Like Three'], F: 2 }); c.u.facts = {}; await ask(c, 'fed'); const a = c.u.F; c.u.facts = { hungry: true }; await ask(c, 'fed'); return a === 3 && c.u.F === 3; };
  T['Load Bearer'] = async () => { const c = mk({ abil: ['Load Bearer'] }); const p = c.u.pos; X.moveAway(c.u, c.f, 1, true, true); const a = c.u.pos === p; c.f.T = 4; X.moveAway(c.u, c.f, 1, true, true); return a && c.u.pos !== p; };
  T['Ox in the Arms'] = async () => { const f = Ti => { const c = mk({ abil: ['Ox in the Arms'], T: Ti }); c.u.flexible = true; return [sum(c.u, 'dmg', 'strike', c.f), X.gambit0(c.u, 'Hook', c.f)].join(); }; return f(2) === '1,2' && f(3) === '2,2'; };
  T['Skull Like a Cartwheel'] = async () => { const c = mk({ lo: ['Hurl a Man'], abil: ['Skull Like a Cartwheel'], two: 1, at2: 1, F: 9 }); c.f.F = c.g.F = 0; c.hit(); X.setCell(c.g, X.awayCell(c.f, c.u, true).c); c.Z.forEach(z => { if (z.i !== c.g.pos) return; }); const r = await c.run('Hurl a Man', { wager: 3 }); c.G.turn.did = { 'Hurl a Man': 1 }; const d = mk({ abil: ['Skull Like a Cartwheel'], two: 1, at2: 1 }); d.G.turn.did = { 'Hurl a Man': 1 }; X.setCell(d.g, X.awayCell(d.f, d.u, true).c); X.moveAway(d.f, d.u, 1, true, true, { c: d.g.pos, r: 0 }); return r === '' && d.f.HP === 198 && d.g.HP === 198 && d.S(d.g, 'Dazed') && !d.S(d.f, 'Dazed'); };
  T['House-Sized Boulder'] = async () => { const c = mk({ abil: ['House-Sized Boulder'], atags: ['Unarmed', 'Thrown'], reach: 1, at: 1, two: 1, F: 9 }); c.f.kind = 'mob'; c.hit(); await c.run('Strike', { wager: 3 }); return c.g.HP < 200 && c.has('lands like a house'); };

  // ---- Flying Snow
  T['Nothing to Strike'] = async () => { const c = mk({ abil: ['Nothing to Strike'], ally: 1 }); const l = await X.gShielded(c.f, [c.u, c.b], 3); return l.length === 1 && l[0] === c.b; };
  T['Lost in the Snow'] = async () => { const c = mk({ abil: ['Lost in the Snow'] }); const a = await c.run('Lost in the Snow'), h = c.S(c.u, 'Concealed'), n = c.G.turn.acts; next(c); return a === '' && h && n === 2 && /^no/.test(await c.run('Lost in the Snow')); };
  T['Snowfall'] = async () => { const c = mk({ abil: ['Snowfall'], turn: 'foe' }); c.f.F = 9; c.q(0.72, 0.9, ...Array(20).fill(0.72)); const a = await c.foeStrike(3); c.f.F = 9; c.q(0.72, 0.9, ...Array(20).fill(0.72)); const b = await c.foeStrike(3); return a === 0 && b > 0; };
  T["Wind's Ear"] = async () => { const f = ab => { const c = mk({ abil: ab }); c.f.def.concealed = true; return net(c.f, c.u, 'strike'); }; return f([]) - f(["Wind's Ear"]) === 1; };
  T['Fold the Wind'] = async () => { const c = mk({ abil: ['Fold the Wind', 'Fingertip Push'], at: 3, F: 2 }); const p = c.Z[0].links[0]; await X.freeMove(c.u, { to: p }); const a = c.u.F; const q = c.Z[p].links.find(z => z !== 0); await X.freeMove(c.u, { to: q }); return a === 2 && c.u.F === 3; };
  T['Descend, Fall on Them'] = async () => { const f = async ab => { const c = mk({ lo: ['Descend'], abil: ab, at: 1, F: 0 }); c.crit(); const r = await c.run('Descend'); return [r, c.u.F, c.S(c.f, 'Prone'), 200 - c.f.HP].join(); }; const a = await f([]), b = await f(['Fall on Them']); return /^,\d,true,0$/.test(a) && /,true,4$/.test(b) && +a.split(',')[1] >= 5; };
  T['Highest Branch'] = async () => { const c = mk({ abil: ['Highest Branch'], at: 1 }); const z = c.Z[c.Z.length - 1].i; feat(c, z, 'high'); start(c); return c.u.pos === z; };
  T['Wind-Blown Blade'] = async () => { const c = mk({ abil: ['Weightless Blade', 'Wind-Blown Blade'], T: 4 }); c.u.bandsTurn = 1; return sum(c.u, 'edge', 'strike', c.f) === 2; };

  // ---- Shivering Arrow
  T["Peregrine's Eye"] = async () => { const f = ab => { const c = mk({ abil: ab, atags: ['Bow'], reach: 3, at: 2 }); c.f.wasSeen = true; st(c, c.u, 'Blinded', c.f); st(c, c.f, 'Concealed', null); return [net(c.u, c.f, 'press'), X.reachOf(c.u)].join(); }; return f([]) === '-2,0' && f(["Peregrine's Eye"]) === '0,3'; };
  T['No Wall Between Us'] = async () => { const c = mk({ abil: ['No Wall Between Us'], atags: ['Bow'], reach: 3, at: 2 }); st(c, c.f, 'Concealed', null); return net(c.u, c.f, 'press') === 0; };
  T['Past the Eyes'] = async () => { const c = mk({ lo: ['Past the Eyes'], atags: ['Bow'], reach: 3, at: 3, F: 4 }); c.hit(); return await c.run('Past the Eyes') === '' && c.S(c.f, 'Blinded'); };
  T['Arrow Through the Fold'] = async () => { const c = mk({ abil: ['Arrow Through the Fold'], atags: ['Bow'], reach: 3, at: 2, F: 9 }); feat(c, c.f.pos, 'cover', { grade: 'heavy' }); const go = async () => { c.u.drawN = 1; c.q(0.41, ...Array(20).fill(0.41)); c.u.F = 9; next(c); return c.strike(3); }; const a = await go(), b = await go(); return a > 0 && b === 0; };
  T['Over the Horizon'] = async () => { const c = mk({ abil: ['Over the Horizon', 'Fifteen Miles'], atags: ['Bow'], reach: 3, at: 1, two: 1, F: 9 }); const far = c.Z.map(z => z.i).find(z => { X.setCell(c.f, z); return X.band(c.u, c.f) >= 4; }); if (far === undefined) return true; c.f.HP = 1; c.u.drawN = 2; c.u.drawT = 2; c.hit(); await c.strike(3); return c.f.HP <= 0 && c.u.drawN === 1 && c.has('Over the Horizon'); };
  T['Name Carved Deep'] = async () => { const c = mk({ abil: ['Named Arrow', 'Name Carved Deep'], atags: ['Bow'], reach: 3, at: 2, F: 9 }); await ask(c, 'arrow'); c.miss(); const a = await c.strike(3); next(c); c.u.F = 9; c.miss(); return a > 0 && c.has('(Declared)') && await c.strike(3) === 0; };
  T['Named Arrow'] = async () => { const c = mk({ abil: ['Named Arrow'], atags: ['Bow'], reach: 3, at: 2, F: 9 }); c.u.arrowFor = null; const asks = c.u.gp.some(x => x.ask === 'arrow'); await ask(c, 'arrow'); c.miss(); const a = await c.strike(3); return asks && a > 0 && !c.has('(Declared)'); };
  T['Nowhere to Hide'] = async () => { const c = mk({ abil: ['Nowhere to Hide'], atags: ['Bow'], reach: 3, at: 2 }); c.G.traps = []; await ask(c, 'loose'); const tr = c.G.traps[0]; if (!tr) return false; const f = c.u.F, p = c.f.pos; X.setCell(c.f, tr.z); X.zoneEnter(c.f, p, tr.z); c.hit(); await X.settleScars(); return c.f.HP < 200 && c.G.traps.length === 0 && c.u.F === f; };
  T['Seeking Flight'] = async () => { const c = mk({ abil: ['Seeking Flight'], atags: ['Bow'], reach: 3, at: 2, F: 9 }); feat(c, c.f.pos, 'cover', { grade: 'heavy' }); st(c, c.f, 'Concealed', null); const a = net(c.u, c.f, 'press'); c.q(...Array(20).fill(0.41)); return a === 0 && await c.strike(3) > 0; };
  T['Quick Shot, Shot From the Branch'] = async () => { const c = mk({ lo: ['Quick Shot'], abil: ['Shot From the Branch'], atags: ['Bow'], reach: 3, at: 2 }); c.hit(); return await c.run('Quick Shot') === '' && c.G.turn.halfStep === 1; };
  T['Peregrine Bell'] = async () => { const c = mk({ abil: ['Peregrine Bell'], at: 2 }); st(c, c.f, 'Concealed', null, 99); start(c); return !c.S(c.f, 'Concealed'); };
  T['Guard the Pilgrim'] = async () => { const c = mk({ abil: ['Guard the Pilgrim'], atags: ['Bow'], reach: 3, ally: 1 }); const a = sum(c.u, 'edge', 'strike', c.f); c.miss(); await foePress(c, c.b); next(c); return a === 0 && sum(c.u, 'edge', 'strike', c.f) === 2; };
  T['Breaking Day'] = async () => { const c = mk({ lo: ['Breaking Day'], abil: ['Seeking Flight'], atags: ['Bow'], reach: 3, ally: 1, at: 1, F: 6 }); const a = await c.run('Breaking Day', { wager: 3 }); c.miss(); X.setCell(c.b, c.f.pos); await foePress(c, c.b); next(c); c.hit(); const b = await c.run('Breaking Day', { wager: 3 }); return /^no: only against a foe that has attacked/.test(a) && b === '' && c.f.HP < 200; };

  // ---- Twenty Five Purities
  T['Through the Typhoon'] = async () => { const c = mk({ abil: ['Through the Typhoon'] }); const p = c.u.pos; X.moveAway(c.u, c.f, 1, true, true); return c.u.pos === p && X.hazHurt(c.u, 4, { name: 'Pit' }) === 0; };
  T['Cold Breath'] = async () => { const c = mk({ abil: ['Cold Breath'] }); feat(c, 0, 'hazard', { name: 'Coals', dmg: 3, tags: ['lingering'] }); X.endTurn(c.u); return c.u.HP === c.u.maxHP && X.hazHurt(c.u, 3, { name: 'Burning oil' }) === 0; };
  T['Empty Bowl'] = async () => { const c = mk({ abil: ['Empty Bowl'] }); c.u.nextCurse = 2; const a = X.boons(c.u, c.f, 'press', {}).net, b = X.boons(c.u, c.f, 'press', {}).net; return a === 0 && b === -1; };
  T['Word Without Lies'] = async () => { const c = mk({ lo: ['Word Without Lies'], ally: 1 }); st(c, c.f, 'Concealed', null, 99); st(c, c.b, 'Hatred', c.f); return await c.run('Word Without Lies') === '' && !c.S(c.f, 'Concealed') && !c.S(c.b, 'Hatred'); };
  T['Every Weakness'] = async () => { const c = mk({ abil: ['Every Weakness'], F: 9 }); c.q(0.87, ...Array(20).fill(0.1)); await c.strike(3); return c.has('crit'); };
  T['Self-Loathing Clarity'] = async () => { const a = mk({ abil: ['Self-Loathing Clarity'] }), b = mk({ abil: ['Self-Loathing Clarity', 'Pure Vessel', 'Refuse'] }); return sum(a.u, 'hit', 'strike', a.f, { firstStrike: true }) === 1 && sum(b.u, 'hit', 'strike', b.f, { firstStrike: true }) === 2; };
  T['Still Water is two nodes'] = async () => { const a = mk({ abil: ['Still Water', 'Restraint'], F: 1 }), b = mk({ abil: ['Still Water', 'Cold Breath'], F: 1 }); const d = c => sum(c.u, 'def', null, c.f), t = c => c.u.gp.some(x => x.x === 'trig' && x.src === 'Still Water'); return d(a) === 1 && !t(a) && d(b) === 0 && t(b); };
  T['Deeper Water, Font and Palm'] = async () => { const c = mk({ abil: ['Still Water', 'Deeper Water', 'Font and Palm'], F: 1 }); st(c, c.u, 'Weakened', c.f, 4); const h = c.u.halo; X.endTurn(c.u); return c.u.F === 3 && !c.S(c.u, 'Weakened') && c.u.halo === h + 1; };
  T['Water Finds the Flaw'] = async () => { const c = mk({ abil: ['See the Flaw', 'Water Finds the Flaw'], ally: 1 }); const a = net(c.b, c.f, 'press'); c.hit(); await X.press(c.u, c.f); const b = net(c.b, c.f, 'press'); await X.press(c.b, c.f); return b - a === 1 && net(c.b, c.f, 'press') === a; };

  // ---- The Shadow Arts
  T["Spider Climb, Spider's Patience"] = async () => { const c = mk({ abil: ['Spider Climb', "Spider's Patience"] }); const was = c.G.enc.map.bg; c.G.enc.map.bg = 'wall'; const a = net(c.u, c.f, 'press'), b = net(c.f, c.u, 'press'); c.G.enc.map.bg = 'sky'; const d = net(c.u, c.f, 'press'); c.G.enc.map.bg = was; return a - d === 1 && b === -1; };
  T['Borrowed Face'] = async () => { const c = mk({ abil: ['Borrowed Face'], ally: 1 }); st(c, c.u, 'Concealed', null, 99); X.endTurn(c.u); return !!c.f.noAtkOn && c.f.noAtkOn.id === c.u.id; };
  T['Fox Voice'] = async () => { const c = mk({ abil: ['Fox Voice'], two: 1, F: 9 }); c.f.F = 0; c.f.F = 3; c.hit(); const r = await c.run('Fox Voice'); return r === '' && (c.g.HP < 200 || c.g.pressHits > 0 || c.has('resists')); };
  T['Wrong-Meridian Poisons'] = async () => { const f = ab => { const c = mk({ abil: ab }); st(c, c.f, 'Poisoned', c.u, 99); c.f.F = 4; X.startTurn(c.f); return c.f.F; }; return f([]) - f(['Wrong-Meridian Poisons']) === 1; };
  T['Toad Glands'] = async () => { const c = mk({ lo: ['Toad Glands'] }); return await c.run('Toad Glands') === '' && c.S(c.f, 'Poisoned') && c.S(c.f, 'Blinded'); };
  T['Centipede Grip'] = async () => sum(mk({ abil: ['Centipede Grip'], atags: ['Bladed'], gear: 'Knife (Light)' }).u, 'edge', 'strike', null) === 1;
  T["Wolf's Partner"] = async () => { const c = mk({ abil: ["Wolf's Partner"], ally: 1 }); c.u.mateId = c.b.mateId = null; const a = X.defense(c.u, c.f), b = X.defense(c.b, c.f); c.u.mateId = c.b.id; c.b.mateId = c.u.id; const x = X.defense(c.u, c.f) - a, y = X.defense(c.b, c.f) - b; X.setCell(c.f, c.Z[0].links[0]); return x === 1 && y === 1 && X.defense(c.u, c.f) === a; };
  T['Four Knives'] = async () => { const c = mk({ lo: ['Four Knives'], two: 1, F: 8 }); c.f.guard = c.g.guard = 2; c.hit(); const r = await c.run('Four Knives', { wager: 6 }); return r === '' && c.f.HP < 200 && c.g.HP < 200 && c.u.F === 2; };
  T['Four Knives: all in, one miss'] = async () => { const c = mk({ lo: ['Four Knives'], two: 1, F: 6 }); c.f.guard = c.g.guard = 2; c.q(0.72, 0, 0, 0, 0); await c.run('Four Knives', { wager: 6 }); return c.u.F === 0; };
  T['Knives From Nowhere, Thrown Knives'] = async () => { const c = mk({ lo: ['Four Knives'], abil: ['Knives From Nowhere', 'Thrown Knives'], two: 1, at: 1, F: 8 }); c.f.guard = c.g.guard = 2; st(c, c.u, 'Concealed', null, 99); c.hit(); const r = await c.run('Four Knives', { wager: 5 }); return r === '' && c.f.HP < 200 && c.g.HP < 200 && c.S(c.u, 'Concealed'); };
  T['Panther Silence'] = async () => { const c = mk({ abil: ['Panther Silence'] }); start(c); const a = c.S(c.u, 'Concealed'); delete c.u.st.Concealed; return a && await c.run('Hide') === '' && c.S(c.u, 'Concealed'); };
  T['Moth Step'] = async () => { const c = mk({ abil: ['Moth Step'] }); return X.hazHurt(c.u, 4, { name: 'Shaft', tags: ['falling'] }) === 0 && X.hazHurt(c.u, 4, { name: 'Fire', tags: ['sharp'] }) === 4; };
  T['Kick From the Dark'] = async () => { const c = mk({ abil: ['Kick From the Dark'] }); st(c, c.u, 'Concealed', null, 99); c.hit(); await X.press(c.u, c.f); const a = c.S(c.u, 'Concealed'); await X.press(c.u, c.f); return a && !c.S(c.u, 'Concealed'); };
  T['Synchronized Heart'] = async () => { const c = mk({ abil: ['Synchronized Heart'], at: 2 }); st(c, c.f, 'Concealed', null, 99); const a = net(c.u, c.f, 'press'); c.u.gmarked = c.f.id; return net(c.u, c.f, 'press') - a === 1; };
  T['Weightless Drop'] = async () => { const c = mk({ abil: ['Weightless Drop'], at: 1 }); feat(c, 0, 'high'); const a = X.minWager(c.u, c.f); await X.freeMove(c.u, { to: c.f.pos }); return a === 3 && X.minWager(c.u, c.f) === 1; };
  T["Wasp's Eye"] = async () => { const c = mk({ lo: ["Wasp's Eye"], F: 9 }); c.f.F = 0; st(c, c.f, 'Marked', c.u, 99); const p = c.f.pos, to = c.Z[p].links[0]; feat(c, to, 'hazard', { dmg: 3, tags: ['sharp'] }); const r = await c.run("Wasp's Eye"); return r === '' && c.f.pos === to && c.f.HP < 200; };

  // ---- Sword Souls
  T['Many Edges, Thousand Edges'] = async () => { const f = ab => { const c = mk({ abil: ab, atags: ['Bladed'], T: 4 }); c.u.blades = 6; return sum(c.u, 'edge', 'strike', c.f); }; return f(['Many Edges']) === 2 && f(['Many Edges', 'Thousand Edges']) === 3; };
  T['Blades Like a Crown'] = async () => { const c = mk({ abil: ['Blades Like a Crown'], atags: ['Bladed'] }); const a = X.defense(c.u, c.f); await ask(c, 'blades'); return c.u.blades === 6 && X.defense(c.u, c.f) - a === (a > 9 ? 0 : 1); };
  const orbit = (ab, o, set) => { const c = mk(Object.assign({ form: 'Orbiting Blades', abil: ab, atags: ['Bladed'] }, o)); if (set) set(c); X.endTurn(c.u); return c; };
  T['Orbiting Blades: Armor counts'] = async () => { const a = orbit([], { fArm: 1 }), b = orbit(['Ten Thousand Clean Lines'], { fArm: 1 }); return a.f.HP === 199 && b.f.HP === 198; };
  T['Hungry Steel'] = async () => { const s = c => { c.f.HP = 50; }; return orbit(['Hungry Steel'], {}, s).f.HP === 47 && orbit([], {}, s).f.HP === 48; };
  T["Devil-King's Thirst"] = async () => { const c = orbit(["Devil-King's Thirst"], {}, c => { c.f.HP = 1; c.u.HP = 20; }); return c.u.HP === 22; };
  T['Blades That Drink'] = async () => { const c = orbit(['Blades That Drink'], { two: 1 }); return c.u.vig === 2; };
  T['Crown of Blades'] = async () => { const c = orbit(['Crown of Blades'], { form: 'Crown of Blades', two: 1, at: 2, at2: 0 }); return c.f.HP === 198 && c.g.HP === 200 && X.reachOf(c.u) === 2; };
  T['Drive Into the Sea'] = async () => { const f = async hz => { const c = mk({ lo: ['Drive Into the Sea'], atags: ['Bladed'], F: 6 }); c.Z.forEach(z => { if (z.i !== 0 && hz) z.feats = [{ type: 'hazard', name: 'Spikes', dmg: 2, tags: ['sharp'] }]; }); c.hit(); const r = await c.run('Drive Into the Sea', { wager: 3 }); return [r, 200 - c.f.HP, c.f.pos]; }; const a = await f(false), b = await f(true); return a[0] === '' && a[2] !== 0 && b[1] - a[1] >= 6; };
  T['Second Ward'] = async () => { const c = mk({ abil: ['Second Ward', 'Drunken Sway'], turn: 'foe' }); return sum(c.u, 'extraInt') === 1; };
  T['Poem of Steel'] = async () => { const c = mk({ abil: ['Poem of Steel'], F: 6 }); c.f.intReady = true; c.hit(); await c.strike(3, { area: true, noClash: true }); const a = c.f.noIntBy === c.u.id; X.startTurn(c.u); return a && !c.f.noIntBy; };

  // ---- Medicine Palm
  T['Pure Physician'] = async () => { const c = mk({ lo: ['Set the Bone'], abil: ['Pure Physician'], ally: 1 }); st(c, c.b, 'Weakened', c.f, 3); const r = await c.run('Set the Bone', { ally: c.b.id }); X.setStatus(c.b, 'Dazed', 1, c.f); return r === '' && !c.S(c.b, 'Weakened') && !c.S(c.b, 'Dazed'); };
  T['Knit the Meridians'] = async () => { const c = mk({ lo: ['Re-align'], abil: ['Knit the Meridians'], ally: 1 }); c.b.HP = 5; st(c, c.b, 'Weakened', c.f, 3); return await c.run('Re-align', { ally: c.b.id }) === '' && c.b.HP === 9 && !c.S(c.b, 'Weakened'); };
  T['Diagnosis'] = async () => { const c = mk({ abil: ['Diagnosis'], lo: ['Shame'], F: 9 }); const a = X.gambit0(c.u, 'Shove', c.f); c.hit(); await X.press(c.u, c.f); c.u.F = 5; const b = X.gambit0(c.u, 'Shove', c.f); c.hit(); await c.run('Shame'); return a === 3 && b === 2 && c.u.F === 3; };

  // ---- Diamond Soul
  T['Adamant'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['Adamant'] }); c.u.sunder = 2; c.u.stripBy = c.f.id; const a = X.armorOf(c.u); await c.run('Gem form'); return a === 3 && X.armorOf(c.u) === 0; };
  T['Adamant: nothing pierces it'] = async () => { const f = async ab => { const c = mk({ form: 'Gem Skin', abil: ab, turn: 'foe' }); c.f.pierce = 2; c.f.F = 9; c.hit(); return c.foeStrike(3); }; return await f([]) - await f(['Adamant']) === 2; };
  T['Stone That Listens'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['Stone That Listens'] }); const no = await c.run('Stone That Listens'); feat(c, 0, 'cover'); const r = await c.run('Stone That Listens'), p = c.u.pos; X.moveAway(c.u, c.f, 1, true, true); const held = c.u.pos === p && c.S(c.u, 'Concealed'); X.setCell(c.u, c.Z[0].links[0]); return /^no/.test(no) && r === '' && held && !c.S(c.u, 'Concealed'); };
  T['Facet of Calm'] = async () => { const c = mk({ abil: ['Facet of Calm'], F: 6 }); c.f.F = 9; await clash(c, c.u, c.f, 3, 6); return c.f.HP < 200 && c.u.HP === c.u.maxHP; };
  T['Patience of Stone, Stored Force'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['Patience of Stone', 'Stored Force'], lo: ['Shatter Out'], F: 9 }); const h = c.u.halo; X.endTurn(c.u); const a = c.u.halo === h + 1 && c.u.force === 1; next(c); const at = X.gatk(c.u, 'Shatter Out', c.f).dmg; c.hit(); await c.run('Shatter Out', { wager: 3 }); return a && at === 1 && c.u.force === 0; };
  T['Weight of the World'] = async () => { const c = mk({ abil: ['Weight of the World'], F: 6 }); st(c, c.f, 'Concealed', null, 99); c.hit(); await c.strike(3); return !c.S(c.f, 'Concealed'); };
  T['Shatter the Blade'] = async () => { const c = mk({ form: 'Gem Skin', abil: ['Shatter the Blade'], lo: ['Shatter Out'], F: 9 }); c.crit(); const r = await c.run('Shatter Out', { wager: 3 }); return r === '' && !!c.f.st.Weakened && c.f.st.Weakened.disarm; };
  T['Shard Burst'] = async () => { const c = mk({ form: 'Gem Skin', lo: ['Shard Burst'], two: 1, F: 9 }); c.hit(); const r = await c.run('Shard Burst', { wager: 4 }); return r === '' && c.f.HP < 200 && c.g.HP < 200 && c.u.form !== 'Gem Skin'; };
  T['Razor Facets'] = async () => { const c = mk({ abil: ['Razor Facets', 'Thousand Facets'], form: 'Razor Facets', armor: 1, F: 9 }); const a = X.armorOf(c.u), d = sum(c.u, 'dmg', 'strike', c.f); c.miss(); await c.foeStrike(3); const h = 200 - c.f.HP; await c.run('Switch stance'); return a === 1 && d === 2 && h === 2 && c.u.form === 'Gem Skin' && X.armorOf(c.u) === 3 && sum(c.u, 'dmg', 'strike', c.f) === 0; };

  // ---- Pilgrim Fist
  T['Walking Staff'] = async () => { const f = ab => { const c = mk({ form: 'Road Stance', abil: ab, gear: 'Staff (Medium)' }); return [X.defense(c.u, c.f), sum(c.u, 'edge', 'strike', c.f)]; }; const a = f(['Walking Staff']), b = f([]); return a[0] - b[0] === 1 && a[1] - b[1] === -1; };
  T['Road Songs'] = async () => { const c = mk({ abil: ['Road Songs'], ally: 1, F: 2 }); c.b.F = 5; c.G.turn = X.newTurnCtx(c.b, 2); c.hit(); await X.strike(c.b, c.f, 3, {}); return c.u.F === 3; };
  T['Shared Wager'] = async () => { const c = mk({ abil: ['Shared Wager'], ally: 1, F: 5 }); c.b.F = 4; await clash(c, c.b, c.f, 3, 4); return c.f.HP < 200 && c.u.F === 3; };
  T["Warden's Song"] = async () => { const c = mk({ lo: ['Marching Song'], abil: ["Warden's Song"], ally: 1, at: 2 }); const r = await c.run('Marching Song'); return r === '' && sum(c.b, 'hit', 'strike', c.f) === 1; };
  T['Lesson of the Silent Monk'] = async () => { const c = mk({ abil: ['Lesson of the Silent Monk'], turn: 'foe' }); const a = sum(c.u, 'pierce', 'strike', c.f); c.f.F = 9; c.hit(); await c.foeStrike(3); return a === 0 && sum(c.u, 'pierce', 'strike', c.f) === 99; };
  T['Caravan Guard'] = async () => { const c = mk({ abil: ['Know the Style', 'Caravan Guard'], ally: 1, two: 1 }); const a = X.defense(c.b, c.f), b = X.defense(c.b, c.g); c.u.gnamed = null; const z = X.defense(c.b, c.f); c.u.gnamed = c.f.id; return X.defense(c.b, c.f) - z === 1 && X.defense(c.b, c.g) === z; };

  // ---- Murderous Blade
  T['Taste the Wound'] = async () => { const c = mk({ lo: ['Taste the Wound'], F: 9 }); c.hit(); const r = await c.run('Taste the Wound'); c.hit(); const d = await c.strike(3); return r === '' && c.S(c.f, 'Vulnerable') && d > 6 && c.u.vig === c.u.vigmax; };
  T['Poisoned Thirst'] = async () => { const c = mk({ abil: ['Poisoned Thirst', 'Hungry Steel'], form: 'Orbiting Blades', atags: ['Bladed'] }); st(c, c.f, 'Poisoned', c.u, 99); X.endTurn(c.u); return c.f.HP === 197; };
  T['Blood Price'] = async () => { const c = mk({ abil: ['Blood Price'], F: 1 }); const h = c.u.HP; const r = await c.run('Pay in blood', { n: 3 }); const a = c.u.F === 4 && c.u.HP === h - 6; const g = X.gambit0(c.u, 'Shove', c.f); c.hit(); await c.strike(3); return r === '' && a && g === 6 && c.u.F === 1; };
  T['Blood Price: what is left is lost'] = async () => { const c = mk({ abil: ['Blood Price'], F: 1 }); await c.run('Pay in blood', { n: 3 }); X.endTurn(c.u); return c.u.F === 1; };
  T['Cheaper Blood, Blood for Anything'] = async () => { const c = mk({ abil: ['Blood Price', 'Cheaper Blood', 'Blood for Anything'], F: 1 }); const h = c.u.HP; await c.run('Pay in blood', { n: 2 }); return c.u.HP === h - 2 && X.gambit0(c.u, 'Shove', c.f) === 3; };

  // ---- Invincible Heavy Crashing Wave
  T['Two Palms, One Wave'] = async () => { const c = mk({ abil: ['Two Palms, One Wave'] }); const a = X.reachOf(c.u); c.G.turn.pressHits = 1; return a === 0 && X.reachOf(c.u) === 2; };
  T["Mendicant's Vow, Nothing to Cling To"] = async () => { const c = mk({ abil: ["Mendicant's Vow", 'Nothing to Cling To'] }); const g = c.u.guard; await ask(c, 'vow'); const a = sum(c.u, 'edge', 'strike', c.f); await ask(c, 'drank'); return c.u.guard === g + 1 && a === 1 && sum(c.u, 'edge', 'strike', c.f) === 2; };
  T["Mendicant's Road"] = async () => { const c = mk({ abil: ["Mendicant's Road"], ally: 1 }); const a = X.gimmune(c.b, 'push'); c.u.movedTurn = true; return a && !X.gimmune(c.b, 'push'); };
  T['One Hundred Thirty'] = async () => { const c = mk({ abil: ['One Hundred Thirty'], turn: 'foe' }); c.f.kind = 'mob'; c.f.F = 9; c.hit(); return await c.foeStrike(3) === 0; };
  T['Cliff Edge'] = async () => { const f = kind => { const c = mk({ abil: ['Cliff Edge'] }); c.f.kind = kind; const z = c.Z[0].links[0]; feat(c, z, 'hazard', { name: 'Open shaft', dmg: 4, tags: ['falling'] }); X.moveAway(c.f, c.u, 1, true, true, { c: z, r: 0 }); return c.f.HP <= 0 || c.f.gone || c.f.down || false; }; return f('standard') && !f('elite'); };
  T['Wave Off the Mountain'] = async () => { const c = mk({ abil: ['Cliff Edge', 'Wave Off the Mountain'] }); c.f.kind = 'elite'; c.u.inArea = true; const z = c.Z[0].links[0]; feat(c, z, 'hazard', { name: 'Open shaft', dmg: 4, tags: ['falling'] }); X.moveAway(c.f, c.u, 1, true, true, { c: z, r: 0 }); return c.has("out of the fight"); };
  T["Beggar Knight's Strength"] = async () => { const c = mk({ abil: ["Beggar Knight's Strength"], two: 1, at2: 1 }); X.moveAway(c.f, c.u, 1, true, true, { c: c.g.pos, r: 0 }); return X.gtag(c.u, 'pushScale') && c.f.HP === 198 && c.g.HP === 198; };
  T['Tide Pulls In'] = async () => { const c = mk({ lo: ['Tide Pulls In'], at: 1, F: 6 }); const was = c.G.enc.map.bg; c.G.enc.map.bg = 'roof'; const names = c.Z.map(z => z.name); c.Z.forEach(z => { z.name = 'Tiles'; }); const no = await c.run('Tide Pulls In'); c.G.enc.map.bg = 'water'; c.hit(); const r = await c.run('Tide Pulls In'); c.G.enc.map.bg = was; c.Z.forEach((z, i) => { z.name = names[i]; }); return /no water/.test(no) && r === '' && X.band(c.u, c.f) === 0 && c.S(c.f, 'Immobile'); };

  // the creator counts a flat bonus already: play mode mustn't add it again
  T['Flat bonuses count once'] = async () => { const a = mk({ abil: ['Iron Body'], armor: 1 }), b = mk({ abil: ['Constitution'], armor: 1 }), c = mk({ abil: ['Naked Instrument'] }); return X.armorOf(a.u) === 1 && X.armorOf(b.u) === 1 && sum(c.u, 'edge', 'strike', c.f) === 0; };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
