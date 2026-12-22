// One small check for each relic power, Discipline ability, spell and talent
// play mode runs from the rules (the style upgrades are in upgrades.js).
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/relics.js /tmp/site [name]
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ X, mk, diff }) {
  const T = {};
  const net = (a, t, kind, o) => X.boons(a, t, kind, Object.assign({ preview: true }, o)).net;
  const sum = (u, what, kind, t, o) => X.gsum(u, what, kind, t, Object.assign({ preview: true, pre: 1, kind }, o)).n;
  const int = (c, n) => c.u.gints.find(x => x.src === n);
  const spell = (n, o) => mk(Object.assign({ lo: [n], F: 9 }, o));
  const next = c => { c.G.turn = c.X.newTurnCtx(c.u, 2); };
  const foeTurnNow = (c, f) => { c.G.turn = c.X.newTurnCtx(f || c.f, 2); };
  // a foe's Press on someone, on its turn: did it hit?
  const foePress = async (c, t, f) => { foeTurnNow(c, f); return (await c.X.press(f || c.f, t || c.u)).hit; };

  // ---- Disciplines: Knight of Blood
  T['Bloody Charge'] = async () => { const c = mk({ lo: ['Bloody Charge'], at: 1, F: 8 }); c.hit(); const r = await c.run('Bloody Charge'); return r === '' && c.X.band(c.u, c.f) === 0 && c.has('Guard is now 2') && c.f.HP < 200 && c.G.turn.struck; };
  T['Bloody Charge: one extra band'] = async () => { const c = mk({ lo: ['Bloody Charge'], at: 2, F: 8, tal: { 'Bloody Charge': ['The Rush moves one extra band'] } }); c.hit(); const r = await c.run('Bloody Charge'); return r === '' && c.X.band(c.u, c.f) === 0; };
  T['Shrug It Off'] = async () => { const c = mk({ abil: ['Shrug It Off'] }); c.X.setStatus(c.u, 'Weakened', 3, c.f); c.X.startTurn(c.u); const a = !c.S(c.u, 'Weakened'); c.X.setStatus(c.u, 'Weakened', 3, c.f); c.X.startTurn(c.u); return a && c.S(c.u, 'Weakened'); };
  T['Shrug It Off: twice, with Flame'] = async () => { const c = mk({ abil: ['Shrug It Off'], F: 3, tal: { 'Shrug It Off': ['Use it twice a fight', 'Gain 1 Flame each time you use it'] } }); for (let i = 0; i < 2; i++) { c.X.setStatus(c.u, 'Weakened', 3, c.f); c.X.startTurn(c.u); } return !c.S(c.u, 'Weakened') && c.has('Shrug It Off') && c.u.F >= 5; };
  T['Grit Teeth: more Flame, less damage'] = async () => { const f = async tal => { const c = mk({ abil: ['Grit Teeth'], turn: 'foe', tal: { 'Grit Teeth': tal } }); c.u.intReady = true; c.hit(); const d = await c.foeStrike(4); return [d, c.u.F]; }; const a = await f([]), b = await f(['You also gain 1 Flame', 'Reduce the damage by your Tier + 2 instead']); return a[0] - b[0] === 2 && b[1] - a[1] === 1; };
  T['Belligerent Oath: Vulnerable'] = async () => { const c = mk({ lo: ['Belligerent Oath'], tal: { 'Belligerent Oath': ['The named foe is also Vulnerable while the oath lasts'] } }); const r = await c.run('Belligerent Oath'); return r === '' && c.S(c.f, 'Vulnerable'); };
  T["Knight's Fury: a Strike after"] = async () => { const c = mk({ lo: ["Knight's Fury"], F: 6, tal: { "Knight's Fury": ['After the two Presses, make a Strike as part of the same action'] } }); c.hit(); const r = await c.run("Knight's Fury"); return r === '' && c.has('Guard is now 1') && c.f.HP < 200; };
  // ---- Holy Fist
  T['Oath of Service'] = async () => { const c = mk({ abil: ['Oath of Service', 'Plant the Staff'], ally: 1, turn: 'foe', tal: { 'Oath of Service': ['Named allies also gain +1 Defense'] } }); return c.u.oath === c.b.id && c.X.defense(c.b, c.f) === c.b.Def + 1; };
  T['Recite the Law'] = async () => { const c = mk({ lo: ['Recite the Law'], two: 1 }); const r = await c.run('Recite the Law'); return r === '' && [c.f, c.g].every(f => f.guilty || f.nextCurse === 1); };
  T['Recite the Law: both'] = async () => { const c = mk({ lo: ['Recite the Law'], fT: 1, tal: { 'Recite the Law': ['Foes of a lower Tier have no choice: they become both'] } }); await c.run('Recite the Law'); return c.f.guilty && c.f.nextCurse === 1; };
  T['Arrest'] = async () => { const c = mk({ lo: ['Arrest'], F: 6, tal: { Arrest: ['Arrest costs 2 Flame against Guilty foes'] } }); c.f.guilty = true; c.hit(); const r = await c.run('Arrest'); return r === '' && c.u.F === 4 && c.S(c.f, 'Immobile'); };
  T['Judgment'] = async () => { const f = async tal => { const c = mk({ lo: ['Judgment'], F: 6, tal: { Judgment: tal } }); c.f.guilty = true; c.hit(); const r = await c.run('Judgment', { wager: 4 }); return [r, 200 - c.f.HP, c.f.F]; }; const a = await f([]), b = await f(['It also adds your Tier to the damage', 'The foe also loses all its Flame']); return a[0] === '' && b[1] - a[1] === 2 && b[2] === 0 && a[2] > 0; };
  T['Shield Wall: armor too'] = async () => { const c = mk({ lo: ['Shield Wall'], ally: 1, tal: { 'Shield Wall': ['They also gain +1 Armor'] } }); const a = c.X.armorOf(c.b), d = c.X.defense(c.b, c.f); const r = await c.run('Shield Wall'); return r === '' && c.X.armorOf(c.b) === a + 1 && c.X.defense(c.b, c.f) > d; };
  // ---- Mountain
  T['Battering Ram'] = async () => { const c = mk({ abil: ['Battering Ram'] }); const z = c.Z[0]; const to = z.links[0]; c.Z[to].feats = [{ type: 'difficult', name: 'Rubble' }, { type: 'cover', name: 'Carts' }]; c.X.setCell(c.f, to); await c.X.stepUnit(c.u, { to }, 'move'); return c.u.pos === to && !c.Z[to].feats.some(f => f.type === 'cover'); };
  T['Trample'] = async () => { const c = mk({ lo: ['Trample'], at: 1, two: 1 }); const r = await c.run('Trample'); return r === '' && c.X.band(c.u, c.f) === 0 && c.f.HP === 198 && c.g.HP === 198; };
  T['Trample: Prone, twice the Tier, Flame'] = async () => { const c = mk({ lo: ['Trample'], at: 1, two: 1, F: 2, tal: { Trample: ['Each foe you pass is also knocked Prone', 'Gain 1 Flame for each foe you pass', 'Each foe takes twice your Tier instead'] } }); await c.run('Trample'); return c.f.HP === 196 && c.S(c.g, 'Prone') && c.u.F === 4; };
  T['Brace'] = async () => { const c = mk({ abil: ['Brace'] }); return !!int(c, 'Brace') && int(c, 'Brace').on === 'pushed'; };
  T['Wrecking Ball'] = async () => { const c = mk({ lo: ['Wrecking Ball'], two: 1, F: 6 }); c.g.guard = 6; c.f.guard = 3; c.hit(); const r = await c.run('Wrecking Ball', { wager: 4 }); return r === '' && c.f.HP < 200 && c.g.HP === 200; };
  T['Momentum: Tier in Edge, one band'] = async () => { const c = mk({ T: 4, abil: ['Momentum'], tal: { Momentum: ['The bonus is your Tier in Edge instead of +2', 'Moving one band is enough to trigger it'] } }); const a = sum(c.u, 'edge', 'strike', c.f); c.u.bandsTurn = 1; return a === 0 && sum(c.u, 'edge', 'strike', c.f) === 4; };
  // ---- Boss
  T['Meat Shield'] = async () => { const c = mk({ abil: ['Meat Shield'], turn: 'foe' }); return int(c, 'Meat Shield').do[0].e === 'lackey'; };
  T['Turf'] = async () => { const c = mk({ abil: ['Turf'] }); const a = net(c.u, c.f, 'press'); c.u.facts = { turf: true }; return net(c.u, c.f, 'press') - a === 1; };
  // ---- Sword
  T['Through Many'] = async () => { const c = mk({ lo: ['Through Many'], at: 1, two: 1, F: 8 }); c.hit(); const r = await c.run('Through Many', { wager: 6 }); return r === '' && c.f.HP === c.g.HP && c.f.HP === 200 - Math.ceil((6 + 4) / 2) || c.f.HP + ' ' + c.g.HP; };
  T['Edge Sense'] = async () => { const c = mk({ abil: ['Edge Sense'] }); const a = c.X.defense(c.u, c.f); c.f.atags = ['Unarmed']; return a - c.X.defense(c.u, c.f) === 1; };
  T['Draw and Cut: no cap'] = async () => mk({ abil: ['Draw and Cut'], tal: { 'Draw and Cut': ['Remove the cap on the wager'] } }).X.gtag(mk({ abil: ['Draw and Cut'], tal: { 'Draw and Cut': ['Remove the cap on the wager'] } }).u, 'drawFree');
  T['Cut the Arrow: 3-6'] = async () => int(mk({ abil: ['Cut the Arrow'], tal: { 'Cut the Arrow': ['It works on a roll of 3–6'] } }), 'Cut the Arrow').chance === 3;
  // ---- Knife
  T['Mark the Throat'] = async () => { const c = mk({ abil: ['Mark the Throat'], F: 5 }); c.u.st.Concealed = { left: 99 }; c.q(0.87, 0.5, 0.5, 0.5); await c.strike(3); return c.has('crit') || c.has('Crit') || c.has('CRIT'); };
  T['Many Knives'] = async () => { const c = mk({ lo: ['Many Knives'], at: 1, two: 1 }); c.hit(); const r = await c.run('Many Knives'); return r === '' && c.f.pressHits === 1 && c.g.pressHits === 1; };
  T['Many Knives: more Flame, a Strike'] = async () => { const c = mk({ lo: ['Many Knives'], at: 1, two: 1, F: 3, tal: { 'Many Knives': ['Each hit gives 1 more Flame', 'Then make a Strike against one of them as part of the same action'] } }); c.hit(); await c.run('Many Knives'); return c.G.turn.struck && (c.f.HP < 200 || c.g.HP < 200); };
  T['Unseen Blade'] = async () => { const c = mk({ abil: ['Unseen Blade'], F: 5 }); c.u.st.Concealed = { left: 99 }; c.u.firstStrike = true; return sum(c.u, 'ignGuard', 'strike', c.f, { firstStrike: true, label: 'Strike' }) === 1; };
  T['Backstab: stays Concealed'] = async () => { const c = mk({ lo: ['Backstab'], F: 6, tal: { Backstab: ['You stay Concealed after the Strike'] } }); c.u.st.Concealed = { left: 99 }; c.hit(); const r = await c.run('Backstab', { wager: 4 }); return r === '' && c.f.HP < 200 && c.S(c.u, 'Concealed'); };
  T['Fade: free once a round'] = async () => { const c = mk({ lo: ['Fade'], tal: { Fade: ['Once a round it costs no action', 'You also gain 1 Flame'] }, F: 2 }); const r = await c.run('Fade'); return r === '' && c.G.turn.acts === 2 && c.u.F === 3 && c.S(c.u, 'Concealed'); };
  // ---- Duelist
  T['Measure'] = async () => { const c = mk({ lo: ['Measure'], F: 2, at: 2 }); const r = await c.run('Measure'); return r === '' && c.u.F === 4 && c.has('Guard'); };
  T['Measure: boon, no action'] = async () => { const c = mk({ lo: ['Measure'], F: 2, tal: { Measure: ['You also get +1 boon on your next attack against it', 'Once a fight it costs no action'] } }); const a = net(c.u, c.f, 'press'); await c.run('Measure'); const b = net(c.u, c.f, 'press'); c.hit(); await c.X.press(c.u, c.f); return b - a === 1 && c.G.turn.acts === 2 && net(c.u, c.f, 'press') === a; };
  T['Hidden Reserve'] = async () => { const c = mk({ abil: ['Hidden Reserve'] }); return c.X.gtag(c.u, 'hiddenWager'); };
  T['Parry: Tier, Flame on a miss'] = async () => { const c = mk({ T: 4, abil: ['Parry'], turn: 'foe', F: 2, tal: { Parry: ['Add your Tier instead of 3', 'Gain 1 Flame if the attack misses'] } }); const i = int(c, 'Parry'); return i.do[0].n === 'T' && i.miss.some(x => x.e === 'flame'); };
  T['Second Intention: again'] = async () => { const c = mk({ abil: ['Second Intention'], F: 9, tal: { 'Second Intention': ['Once a fight, make another Strike right away after a miss'] } }); c.q(0, 0.72, 0.72, 0.72, 0.72, 0.72); await c.strike(4); return c.f.HP < 200; };
  // ---- Hunter
  T['Hamstring'] = async () => { const c = mk({ lo: ['Hamstring'], F: 5 }); const no = (c.u.quarry = null, await c.run('Hamstring')); c.u.quarry = c.f.id; c.hit(); const r = await c.run('Hamstring'); return no !== '' && r === '' && c.S(c.f, 'Immobile') && c.S(c.f, 'Exposed') && c.u.F === 3; };
  T['Killing Ground'] = async () => { const c = mk({ abil: ['Killing Ground'] }); return c.u.gp.some(x => x.what === 'ask' && x.ask === 'ambush'); };
  // ---- Lantern
  T['Burn Bright'] = async () => { const f = async a => { const c = mk({ abil: a, F: 6 }); c.hit(); await c.strike(3); return c.u.halo; }; return await f(['Burn Bright']) - await f([]) === 1; };
  T['Blaze of Glory'] = async () => { const f = async a => { const c = mk({ abil: a, F: 2, wounds: {} }); c.u.HP = 5; c.u.halo = 0; await c.run('Kindle'); return c.u.halo; }; return await f(['Blaze of Glory', 'Kindle']) === 2 * await f(['Kindle']) || 'x'; };
  // ---- Priest
  T['Hold Both'] = async () => { const c = mk({ abil: ['Hold Both'], F: 5 }); c.q(0, 0.72, 0.72, 0.72); await c.strike(4); return c.f.HP < 200; };
  T['Sanctuary'] = async () => { const c = mk({ lo: ['Sanctuary'], ally: 1 }); const a = net(c.b, c.f, 'press'), x = net(c.f, c.b, 'press'); const r = await c.run('Sanctuary'); const up = net(c.b, c.f, 'press') - a, dn = net(c.f, c.b, 'press') - x; c.X.startTurn(c.u); return r === '' && up === 1 && dn === -1 && net(c.b, c.f, 'press') === a; };
  T['Sanctuary: longer'] = async () => { const c = mk({ lo: ['Sanctuary'], ally: 1, tal: { Sanctuary: ['It lasts until the end of the following round'] } }); const a = net(c.b, c.f, 'press'); await c.run('Sanctuary'); c.X.startTurn(c.u); return net(c.b, c.f, 'press') === a + 1; };
  T['Litany: 2 Flame'] = async () => { const c = mk({ lo: ['Litany'], ally: 1, tal: { Litany: ['Allies gain 2 Flame instead'] } }); const F = c.b.F; const r = await c.run('Litany'); return r === '' && c.b.F === F + 2; };
  T['Contradiction: twice a round'] = async () => { const c = mk({ abil: ['Contradiction'], turn: 'foe', tal: { Contradiction: ['The foe also loses 1 Flame', 'Use it twice a round'] } }); c.u.intReady = true; c.q(0.72, 0, 0, 0); const F = c.f.F; await c.foeStrike(3); const one = c.has('Contradiction'); return one && c.u.intReady && c.f.F <= F - 1; };
  // ---- Drunken Master / Fist
  T['Mockery'] = async () => { const c = mk({ lo: ['Mockery'], two: 1, F: 5, tal: { Mockery: ['It affects every foe at Close'] } }); c.hit(); const r = await c.run('Mockery'); return r === '' && c.S(c.f, 'Hatred') && c.S(c.g, 'Hatred'); };
  T['Bottle to the Head: thrown, Stunned'] = async () => { const c = mk({ lo: ['Bottle to the Head'], at: 1, tal: { 'Bottle to the Head': ['You can throw it at a foe within Short', 'The target is Stunned instead of Dazed'] } }); c.hit(); const r = await c.run('Bottle to the Head'); return r === '' && c.S(c.f, 'Stunned') && !c.S(c.f, 'Dazed'); };
  T['Hundred Fists: four'] = async () => { const c = mk({ lo: ['Hundred Fists'], tal: { 'Hundred Fists': ['Make four Presses'] } }); c.f.guard = 9; c.hit(); const r = await c.run('Hundred Fists'); return r === '' && c.f.pressHits === 4; };
  T['Humble'] = async () => { const c = mk({ abil: ['Humble'], fT: 4 }); const a = sum(c.u, 'ignGuard', 'strike', c.f), s = sum(c.u, 'ignScale', 'press', c.f); const F = (c.hit(), await c.strike(3)); return a === 1 && s === 1 && F > 0 && sum(c.u, 'ignGuard', 'strike', c.f) === 0; };
  T['Raining Wine: allies gain Flame'] = async () => { const c = mk({ lo: ['Raining Wine'], ally: 1, tal: { 'Raining Wine': ['Allies in the area gain 1 Flame instead of being hurt', 'It deals twice your Tier'] } }); const F = c.b.F; const r = await c.run('Raining Wine'); return r === '' && c.b.F === F + 1 && c.f.HP === 196; };
  // ---- Master
  T['Lesson by Pain'] = async () => { const c = mk({ lo: ['Lesson by Pain'], ally: 1 }); const F = c.b.F; c.hit(); const r = await c.run('Lesson by Pain'); return r === '' && c.b.F === F + 2 && c.u.student === c.b.id; };
  T['Dragon Swallows the Mountain'] = async () => { const c = mk({ lo: ['Dragon Swallows the Mountain'] }); const r = await c.run('Dragon Swallows the Mountain'); return r === '' && c.u.gp.some(x => x.x === 'absorb' && x.left === 1); };
  // ---- Time and space
  T['Blink Strike: back again'] = async () => { const c = mk({ lo: ['Blink Strike'], at: 1, F: 6, tal: { 'Blink Strike': ['Afterwards, teleport back to where you started'] } }); c.u.HP = 5; c.hit(); const r = await c.run('Blink Strike', { wager: 4 }); return r === '' && c.f.HP < 200 && c.u.pos === 0; };
  T['Slow Time'] = async () => { const c = mk({ lo: ['Slow Time'], at: 1, F: 6 }); c.f.intReady = true; c.hit(); const r = await c.run('Slow Time'); return r === '' && c.S(c.f, 'Dazed') && !c.f.intReady && c.u.F === 3; };
  T['Haste'] = async () => { const c = mk({ lo: ['Haste'], ally: 1 }); c.hit(); const r = await c.run('Haste', { ally: c.b.id }); return r === '' && c.has('an action') && (c.f.pressHits > 0 || c.f.HP < 200) && c.G.turn.u === c.u; };
  T['Haste: two allies for your Will'] = async () => { const c = mk({ lo: ['Haste'], ally: 1 }); c.u.will = 4; c.hit(); const r = await c.run('Haste', { ally: c.b.id, spendWill: true }); return r === '' && c.u.will === 1; };
  T['Pocket of Now'] = async () => { const c = mk({ lo: ['Pocket of Now'], at: 1, F: 8 }); c.f.F = 0; const r = await c.run('Pocket of Now'); return r === '' && c.S(c.f, 'Stunned'); };
  // ---- Smith and Word
  T['Shape Weapon'] = async () => { const c = mk({ abil: ['Shape Weapon'] }); return sum(c.u, 'edge', 'strike', c.f) === 1; };
  T['Ringing Voice'] = async () => { const c = mk({ abil: ['Ringing Voice'], lo: ['BREAK'], at: 3 }); c.hit(); return await c.run('BREAK') === ''; };
  T['Echo'] = async () => { const c = mk({ abil: ['Echo'], lo: ['BURN'], at: 1 }); c.miss(); const r = await c.run('BURN'); return r === '' && c.f.HP === 198 && !c.S(c.f, 'Poisoned'); };
  T['BREAK'] = async () => { const c = mk({ lo: ['BREAK'] }); c.hit(); const r = await c.run('BREAK'); return r === '' && c.S(c.f, 'Weakened') || c.log(); };
  T['BURN'] = async () => { const c = mk({ lo: ['BURN'], at: 1, two: 1 }); c.hit(); const r = await c.run('BURN'); return r === '' && c.f.HP === 198 && c.S(c.f, 'Poisoned') && c.S(c.g, 'Poisoned'); };
  T['Command Presence'] = async () => { const c = mk({ abil: ['Command Presence'] }); return c.X.gsum(c.u, 'clashBoon', null, null, { preview: true }).n === 1; };
  T['Hoarse'] = async () => { const c = mk({ abil: ['Hoarse'], lo: ['BURN'], at: 1 }); c.X.setStatus(c.u, 'Sealed', 9, c.f); c.hit(); const a = await c.run('BURN'); next(c); const b = await c.run('BURN'); return a === '' && /Sealed/.test(b); };
  // ---- Mind and contracts
  T['Bend the Mind'] = async () => { const c = mk({ lo: ['Bend the Mind'], two: 1, F: 5 }); c.hit(); const r = await c.run('Bend the Mind'); return r === '' && c.S(c.f, 'Hatred') && c.f.hated === c.g.id; };
  T['Bend the Mind: both'] = async () => { const c = mk({ lo: ['Bend the Mind'], two: 1, F: 5, tal: { 'Bend the Mind': ['The target gains Hatred and is Pacified'] } }); c.hit(); await c.run('Bend the Mind'); return c.S(c.f, 'Hatred') && c.S(c.f, 'Pacified'); };
  T['Contract'] = async () => { const c = mk({ lo: ['Contract'], F: 5 }); const r = await c.run('Contract'); c.miss(); await c.foeStrike(3); return r === '' && c.S(c.f, 'Exposed') && c.has('Debt'); };
  T['Lovely Lie: Dazed'] = async () => int(mk({ abil: ['Lovely Lie'], tal: { 'Lovely Lie': ['The attacker is also Dazed'] } }), 'Lovely Lie').do.some(e => e.e === 'stSrc' && e.st[0] === 'Dazed');

  // ---- what the creator sends along
  T['A once-a-fight passive arrives from the creator'] = async () => { const c = mk({ abil: ['Heads and Heads'], plan: 'once', F: 5 }); c.q(0, 0.72, 0.72, 0.72); await c.strike(4); return c.f.HP < 200; };
  T['... and from a build saved before it sent them'] = async () => { const c = mk({ abil: ['Heads and Heads'], plan: 'lost', F: 5 }); c.q(0, 0.72, 0.72, 0.72); await c.strike(4); return c.f.HP < 200; };
  T['A talent play mode can\'t run goes to By hand'] = async () => mk({ abil: ['Oath of Service'], tal: { 'Oath of Service': ['Name two allies'] } }).u.byhand.includes('Oath of Service (talent)');

  T['No charge out of deep mud, unless nothing slows you'] = async () => { const f = async ab => { const c = mk({ abil: ab, at: 1 }); c.Z[0].feats = [{ type: 'difficult', name: 'Mud' }]; c.hit(); return c.run('Rush'); }; return /Difficult/.test(await f([])) && await f(['Battering Ram']) === ''; };

  T["A given action can't give another"] = async () => { const c = mk({ lo: ['Haste'], ally: 1 }); c.b.gacts = ['Haste']; c.b.loadout = ['Haste']; c.hit(); const r = await c.run('Haste', { ally: c.b.id }); return r === '' && c.log().split('an action now').length <= 3 && !c.has('Bob gives'); };

  // ---- spells
  T['Greater Form'] = async () => { const c = spell('Greater Form'); const d = c.X.defense(c.u, c.f); c.u.will = 4; const r = await c.run('Greater Form', { spendWill: true }); const up = c.X.defense(c.u, c.f) - d; c.X.startTurn(c.u); return r === '' && up === 1 && c.u.vig >= 4 && c.X.defense(c.u, c.f) === d; };
  T['Step Between'] = async () => { const c = spell('Step Between', { at: 2 }); const r = await c.run('Step Between', { dest: c.f.pos }); return r === '' && c.u.pos === c.f.pos; };
  T['Step Between: with an ally'] = async () => { const c = spell('Step Between', { at: 3, ally: 1 }); c.u.will = 3; c.b.HP = 3; const r = await c.run('Step Between', { dest: c.f.pos, spendWill: true, ally: c.b.id }); return r === '' && c.u.pos === c.f.pos && c.b.pos === c.f.pos; };
  T['No One There'] = async () => { const c = spell('No One There'); const r = await c.run('No One There'); const F = c.u.F; const g = c.u.vanishTill; c.hit(); return r === '' && g && F === 5; };
  T['Knot of Distance'] = async () => { const c = spell('Knot of Distance'); c.hit(); const r = await c.run('Knot of Distance'); return r === '' && c.S(c.f, 'Immobile') && c.u.F === 6; };
  T['Fold'] = async () => { const c = spell('Fold', { at: 2 }); c.f.F = 0; const z = c.f.pos; const r = await c.run('Fold', { ally: c.u.id }); return r === '' && c.u.pos === z && c.f.pos === 0; };
  T['Doorway'] = async () => { const c = spell('Doorway', { at: 2, ally: 1 }); const r = await c.run('Doorway', { dest: c.f.pos }); return r === '' && c.u.pos === c.f.pos && c.b.pos === c.f.pos; };
  T['Seen and Struck'] = async () => { const c = spell('Seen and Struck', { at: 3 }); c.f.st.Concealed = { left: 99 }; c.hit(); const r = await c.run('Seen and Struck', { wager: 4 }); return r === '' && c.f.HP < 200; };
  T['Read the Weave'] = async () => { const c = spell('Read the Weave', { ally: 1 }); const a = net(c.b, c.f, 'press'); const r = await c.run('Read the Weave'); const up = net(c.b, c.f, 'press') - a; c.hit(); await c.X.press(c.u, c.f); return r === '' && up === 1 && net(c.b, c.f, 'press') === a; };
  T["Moment's Edge"] = async () => { const c = spell("Moment's Edge"); c.u.will = 3; c.hit(); const r = await c.run("Moment's Edge", { wager: 4, spendWill: true }); return r === '' && c.u.F === 5 && c.has('Declared') && c.f.HP < 200; };
  T['Held Instant'] = async () => { const c = spell('Held Instant', { at: 1 }); c.f.intReady = true; c.hit(); const r = await c.run('Held Instant'); return r === '' && c.S(c.f, 'Dazed') && !c.f.intReady; };
  T['Quicken'] = async () => { const c = spell('Quicken', { ally: 1 }); c.hit(); const r = await c.run('Quicken', { ally: c.b.id }); return r === '' && c.has('an action'); };
  T['Animate Blade'] = async () => { const c = spell('Animate Blade', { at: 2 }); c.hit(); const r = await c.run('Animate Blade', { wager: 4 }); return r === '' && c.f.HP < 200 && c.has('Animate Blade'); };
  T['Iron Fetters'] = async () => { const c = spell('Iron Fetters', { fArm: 2 }); c.hit(); const r = await c.run('Iron Fetters'); return r === '' && c.S(c.f, 'Immobile') && c.f.nextCurse === 1; };
  T['Iron Fetters: no armour, no curse'] = async () => { const c = spell('Iron Fetters'); c.hit(); await c.run('Iron Fetters'); return c.S(c.f, 'Immobile') && !c.f.nextCurse; };
  T['Arm the Hand'] = async () => { const c = spell('Arm the Hand', { ally: 1 }); const r = await c.run('Arm the Hand', { ally: c.b.id }); return r === '' && sum(c.b, 'edge', 'strike', c.f) === 1; };
  T['Open the Shell'] = async () => { const c = spell('Open the Shell', { fArm: 3, ally: 1 }); c.hit(); const r = await c.run('Open the Shell'); c.b.F = 9; c.hit(); const h = c.f.HP; await c.X.strike(c.b, c.f, 3, {}); const a = h - c.f.HP; c.hit(); const h2 = c.f.HP; await c.X.strike(c.b, c.f, 3, {}); return r === '' && a - (h2 - c.f.HP) === 3; };
  T['Iron to Dust'] = async () => { const c = spell('Iron to Dust', { fArm: 3 }); c.hit(); const r = await c.run('Iron to Dust'); return r === '' && c.X.armorOf(c.f) === 0 && c.S(c.f, 'Weakened') && c.u.F === 5; };
  T['Razor Paper'] = async () => { const c = spell('Razor Paper', { two: 1 }); c.hit(); const r = await c.run('Razor Paper', { wager: 4 }); return r === '' && c.f.HP < 198 && c.g.HP === 198; };
  T['Paper Shackles'] = async () => { const c = spell('Paper Shackles'); c.hit(); const r = await c.run('Paper Shackles'); return r === '' && c.S(c.f, 'Immobile') && c.f.nextCurse === 1; };
  T['Paper Screen'] = async () => { const f = async lo => { const c = mk({ lo, turn: 'foe' }); c.u.intReady = true; c.u.will = 3; c.hit(); return c.foeStrike(4); }; return await f([]) - await f(['Paper Screen']) >= 1; };
  T['Fold Soldiers'] = async () => { const c = spell('Fold Soldiers'); const r = await c.run('Fold Soldiers'); const s = c.K.state().units.find(x => x.summon === 'paper'); return r === '' && !!s && s.bodies === 2; };
  T['Paper Bird'] = async () => { const c = spell('Paper Bird', { at: 2 }); const r = await c.run('Paper Bird', { dest: c.f.pos }); return r === '' && c.u.pos === c.f.pos; };
  T['Unfolding'] = async () => { const c = spell('Unfolding', { two: 1, at2: 1 }); c.u.will = 3; c.hit(); const r = await c.run('Unfolding'); return r === '' && c.f.HP === 195 && c.g.HP === 195; };
  T['Ignite the Air'] = async () => { const c = spell('Ignite the Air', { at: 1, two: 1 }); c.hit(); const r = await c.run('Ignite the Air', { wager: 4 }); return r === '' && c.f.HP < 198 && c.g.HP === 198; };
  T['Smoke and Dust'] = async () => { const c = spell('Smoke and Dust', { at: 1 }); c.u.will = 3; c.hit(); const r = await c.run('Smoke and Dust', { dest: c.f.pos, spendWill: true }); return r === '' && c.Z[c.f.pos].feats.some(f => f.type === 'conceal') && c.S(c.f, 'Blinded'); };
  T['Clear the Air'] = async () => { const c = spell('Clear the Air', { ally: 1 }); c.Z[0].feats = [{ type: 'conceal', name: 'Smoke' }]; c.X.setStatus(c.b, 'Blinded', 9, c.f); const r = await c.run('Clear the Air', { dest: 0 }); return r === '' && !c.Z[0].feats.some(f => f.type === 'conceal') && !c.S(c.b, 'Blinded'); };
  T['PERISH'] = async () => { const c = spell('PERISH'); c.hit(); const r = await c.run('PERISH', { wager: 4 }); return r === '' && c.f.HP < 200 && c.X.band(c.u, c.f) === 1; };
  T['Read the Body'] = async () => { const c = spell('Read the Body', { fArm: 2, ally: 1 }); const r = await c.run('Read the Body'); const f = async () => { c.b.F = 9; c.hit(); const h = c.f.HP; await c.X.strike(c.b, c.f, 3, {}); return h - c.f.HP; }; const a = await f(); c.X.startTurn(c.u); return r === '' && a - await f() === 1; };
  T['Mind Spike'] = async () => { const c = spell('Mind Spike'); c.f.F = 0; c.f.intReady = true; c.hit(); const r = await c.run('Mind Spike', { wager: 4 }); return r === '' && !c.f.intReady && c.f.HP < 200; };
  T['Phantasm'] = async () => { const c = spell('Phantasm', { at: 1 }); const a = net(c.f, c.u, 'press'); c.hit(); const r = await c.run('Phantasm', { dest: c.f.pos }); return r === '' && net(c.f, c.u, 'press') === a - 1; };
  T['Open Mind'] = async () => { const c = spell('Open Mind', { ally: 1 }); const F = c.b.F; c.X.setStatus(c.b, 'Pacified', 9, c.f); const r = await c.run('Open Mind'); return r === '' && c.b.F === F + 1 && !c.S(c.b, 'Pacified'); };
  T['House of Mirrors'] = async () => { const c = spell('House of Mirrors', { two: 1 }); const F = c.f.F; c.hit(); const r = await c.run('House of Mirrors'); return r === '' && c.f.F === F - 1 && c.X.gtag(c.f, 'mirror') && c.X.gtag(c.g, 'mirror'); };
  T['Dread Word'] = async () => { const c = spell('Dread Word', { at: 1, reach: 1 }); c.hit(); const r = await c.run('Dread Word', { wager: 4 }); foeTurnNow(c); const p = c.f.pos; await c.X.stepUnit(c.f, { to: c.u.pos }, 'move'); return r === '' && c.f.pos === p; };
  T['Lovely and Terrible'] = async () => { const c = mk({ lo: ['Lovely and Terrible'], turn: 'foe' }); c.u.intReady = true; c.u.will = 6; c.q(0.45, 0, 0, 0); await c.foeStrike(3); return c.has('Lovely and Terrible') && !!c.f.noAtkOn; };
  T['Name Your Price'] = async () => { const c = spell('Name Your Price', { at: 1 }); const r = await c.run('Name Your Price'); return r === '' && c.f.gp.some(x => x.x === 'feintLess'); };
  T['Break the Spirit'] = async () => { const c = spell('Break the Spirit', { two: 1, F: 9 }); c.f.F = 0; c.g.T = 4; c.crit(); const r = await c.run('Break the Spirit'); return r === '' && !!c.f.cowed && c.S(c.g, 'Pacified'); };
  T['Burn the Atum'] = async () => { const c = spell('Burn the Atum', { fArm: 3 }); c.f.halo = 3; c.u.will = 2; c.hit(); const r = await c.run('Burn the Atum', { wager: 4 }); return r === '' && c.f.halo < 3 && c.f.HP <= 192; };
  T['Binding Terms'] = async () => { const c = spell('Binding Terms'); c.u.will = 3; c.hit(); const r = await c.run('Binding Terms'); const h = c.f.HP; c.miss(); await c.foeStrike(3); return r === '' && c.f.HP === h - 5; };
  T['Unbind'] = async () => { const c = spell('Unbind', { foe: 'canallan' }); c.hit(); const r = await c.run('Unbind'); return r === '' && c.S(c.f, 'Stunned') && c.f.F === 0; };

  // ---- relics
  T['Iron Will'] = async () => { const c = mk({ abil: ['Iron Will'] }); c.X.setStatus(c.u, 'Stunned', 2, c.f); const a = c.X.startTurn(c.u); return a === 2 && !c.S(c.u, 'Stunned'); };
  T['Deathless Hour'] = async () => { const i = int(mk({ abil: ['Not Yet', 'Deathless Hour'], resonant: 1 }), 'Not Yet'); return i.times === 2 && i.do.some(e => e.e === 'vigor2') && !int(mk({ abil: ['Not Yet', 'Deathless Hour'] }), 'Not Yet').do.some(e => e.e === 'vigor2'); };
  T['Iron Stride'] = async () => { const c = mk({ lo: ['Iron Stride'], at: 1 }); c.hit(); const r = await c.run('Iron Stride'); return r === '' && c.S(c.f, 'Prone') && !c.S(c.u, 'Overextended'); };
  T['Reach of Armies'] = async () => { const f = async a => { const c = mk({ abil: a, fT: 4 }); c.f.Def = 7; c.q(0.87, 0.5, 0.3); const F = c.u.F; await c.X.press(c.u, c.f); return c.u.F - F; }; return await f(['Reach of Armies']) > await f([]); };
  T['Plant the Standard'] = async () => { const c = mk({ lo: ['Plant the Standard'], ally: 1 }); const d = c.X.defense(c.b, c.f), e = c.X.defense(c.u, c.f); const r = await c.run('Plant the Standard'); const ok = c.X.defense(c.b, c.f) === d + 1 && c.X.defense(c.u, c.f) === e + 1 && c.X.gimmune(c.b, 'push'); const l = c.Z[0].links[0]; next(c); await c.X.freeMove(c.u, { to: l }); return r === '' && ok && c.u.pos === 0 && !c.u.planted && c.X.defense(c.b, c.f) === d; };
  T['Charge of the Host'] = async () => { const c = mk({ lo: ['Charge of the Host'], at: 2 }); c.hit(); const r = await c.run('Charge of the Host'); return r === '' && c.X.band(c.u, c.f) === 0 && !c.S(c.u, 'Overextended'); };
  T['Marked for Conquest'] = async () => { const f = async (a, res) => { const c = mk({ abil: a, ally: 1, fT: 4, resonant: res }); c.b.F = 9; c.b.guard = 4; c.hit(); const h = c.f.HP; await c.X.strike(c.b, c.f, 7, {}); return h - c.f.HP; }; const z = await f([]); return await f(['Marked for Conquest']) - z === 1 && await f(['Marked for Conquest'], 1) - z === 2; };
  T['The Host Returns'] = async () => { const c = mk({ lo: ['The Host Returns'], ally: 1, fT: 4 }); const r = await c.run('The Host Returns'); return r === '' && sum(c.b, 'ignScale', 'press', c.f) === 1; };
  T['Rooted in the Gate'] = async () => { const c = mk({ abil: ['Rooted in the Gate'] }); const a = c.X.gimmune(c.u, 'push'); c.u.st.Overextended = { left: 9 }; return a && !c.X.gimmune(c.u, 'push'); };
  T['Gatekeeper'] = async () => { const c = mk({ lo: ['Gatekeeper'], at: 1 }); const r = await c.run('Gatekeeper'); foeTurnNow(c); await c.X.stepUnit(c.f, { to: 0 }, 'move'); return r === '' && c.f.nextCurse === 1; };
  T['The Gate Holds'] = async () => int(mk({ abil: ['Take the Blow', 'The Gate Holds'] }), 'Take the Blow').do.some(e => e.e === 'half');
  T['Wall of the Throne'] = async () => { const c = mk({ lo: ['Wall of the Throne'], ally: 1 }); const r = await c.run('Wall of the Throne'); c.f.F = 0; c.u.F = 1; c.b.HP = 3; c.hit(); await c.X.foeTurn(c.f); return r === '' && c.b.HP === 3; };
  T['Collect'] = async () => { const c = mk({ abil: ['Collect'], lo: ['Point and Order'], ally: 1 }); c.b.F = 6; c.hit(); const a = await c.run('Point and Order', { ally: c.b.id }); next(c); const h = c.f.HP; c.hit(); const b = await c.run('Point and Order', { ally: c.b.id }); return a === '' && b === '' && c.f.HP < h && c.has('collects'); };
  T["Heir's Grip"] = async () => { const c = mk({ abil: ["Heir's Grip"], F: 4, resonant: 1 }); const o = { wager: 4 }; const a = net(c.u, c.f, 'strike', o); const p = sum(c.u, 'pierce', 'strike', c.f, { declared: true }); return a === 1 && p === 1 && net(c.u, c.f, 'strike', { wager: 2 }) === 0; };
  T['Maybe Cut'] = async () => { const c = mk({ lo: ['Maybe Cut'], F: 6 }); c.hit(); const r = await c.run('Maybe Cut', { wager: 4 }); return r === '' && (c.S(c.f, 'Exposed') || c.f.HP === 200 - 2 * 8 || c.f.HP); };
  T["Owner's Will"] = async () => { const c = mk({ abil: ["Owner's Will"] }); return sum(c.u, 'clash', null, c.f, { clasher: true }) >= 0 && c.u.gp.some(x => x.x === 'clash' && x.n === 'T'); };
  T['The Cut That Might Be'] = async () => { const c = mk({ lo: ['The Cut That Might Be'], F: 4, fArm: 3 }); c.miss(); const r = await c.run('The Cut That Might Be', { wager: 4 }); return r === '' && c.f.HP === 200 - Math.floor((4 + 4 + 2) / 2) || c.f.HP; };
  T['Known Weight'] = async () => { const c = mk({ abil: ['Known Weight'], F: 2 }); c.miss(); await c.X.press(c.u, c.f); return c.u.F === 4; };
  T['Every Cut Remembered'] = async () => int(mk({ abil: ['Answer the Challenge', 'Every Cut Remembered'] }), 'Answer the Challenge').onHit.some(e => e.st[0] === 'Exposed');
  T['Famous Edge'] = async () => { const f = async use => { const c = mk({ lo: ['Famous Edge'], F: 6 }); if (use) { const r = await c.run('Famous Edge'); if (r) return r; next(c); } c.hit(); return [await c.strike(3), c.S(c.f, 'Hatred')]; }; const a = await f(1), b = await f(0); return a[0] - b[0] === 2 && a[1]; };
  T['Quick from the Coat'] = async () => { const c = mk({ abil: ['Quick from the Coat'] }); c.f.everActed = false; const a = net(c.u, c.f, 'press'); c.f.everActed = true; return a - net(c.u, c.f, 'press') === 1; };
  T['Unbinding Shot'] = async () => { const c = mk({ lo: ['Unbinding Shot'], F: 5 }); c.f.def.devil = true; c.hit(); const r = await c.run('Unbinding Shot'); return r === '' && c.S(c.f, 'Exposed') && c.S(c.f, 'Sealed'); };
  T['Blessed Volley'] = async () => { const c = mk({ lo: ['Blessed Volley'], F: 6, at: 2, two: 1 }); c.g.def.devil = true; c.hit(); const r = await c.run('Blessed Volley', { wager: 4 }); return r === '' && 200 - c.f.HP === Math.ceil((200 - c.g.HP) / 2) || [c.f.HP, c.g.HP, r]; };
  T['Blessed Volley: Long when resonant'] = async () => { const c = mk({ lo: ['Blessed Volley'], F: 6, at: 3, resonant: 1 }); c.hit(); return await c.run('Blessed Volley', { wager: 4 }) === ''; };
  T['Thirsty Point'] = async () => { const c = mk({ abil: ['Thirsty Point'], F: 6 }); c.hit(); await c.strike(3); return c.S(c.f, 'Poisoned'); };
  T['Debt in the Blood'] = async () => { const f = async res => { const c = mk({ lo: ['Debt in the Blood'], F: 5, resonant: res }); c.hit(); const r = await c.run('Debt in the Blood'); return r === '' && c.S(c.f, 'Poisoned') && c.S(c.f, 'Vulnerable') ? (c.u.debt || 0) : r; }; return await f(0) === 1 && await f(1) === 0; };
  T['Burns Devils'] = async () => { const c = mk({ abil: ['Burns Devils'], turn: 'foe' }); c.f.def.devil = true; foeTurnNow(c); c.X.endTurn(c.f); return c.f.HP === 199; };
  T['Brighter Than It Should Be'] = async () => { const a = mk({ abil: ['Kindled', 'Brighter Than It Should Be'], resonant: 1 }), b = mk({ abil: ['Kindled'] }); return a.u.halo === 3 && a.u.F - b.u.F === 1; };
  T['Heads and Heads'] = async () => { const c = mk({ abil: ['Heads and Heads'], F: 5 }); c.q(0, 0.72, 0.72, 0.72); await c.strike(4); return c.f.HP < 200; };
  T['Spent and Kept'] = async () => { const c = mk({ abil: ['Spent and Kept'], F: 5 }); c.miss(); await c.strike(5); return c.u.F === 5; };
  T['True and Not'] = async () => { const c = mk({ lo: ['True and Not'], at: 2 }); const r = await c.run('True and Not'); return r === '' && c.S(c.f, 'Exposed') && c.S(c.f, 'Concealed'); };
  T['Nothing in the Bowl'] = async () => { const c = mk({ abil: ['Nothing in the Bowl'], noKit: 1 }), b = mk({ abil: ['Nothing in the Bowl'] }); return c.X.defense(c.u, c.f) - b.X.defense(b.u, b.f) === 1; };
  T['Nothing to Take'] = async () => { const c = mk({ abil: ['Nothing to Take'] }); return c.X.gimmune(c.u, 'Disarmed') && c.X.gsum(c.u, 'gambitCost', null, c.f, { preview: true }).n === 1; };
  T['First Lesson'] = async () => { const c = mk({ abil: ['First Lesson'], ally: 1 }); const F = c.b.F; c.miss(); await c.X.press(c.b, c.f); const g = c.b.F - F; const c2 = mk({ ally: 1 }); const F2 = c2.b.F; c2.miss(); await c2.X.press(c2.b, c2.f); return g - (c2.b.F - F2) === 1; };
  T["Show, Don't Tell"] = async () => { const c = mk({ lo: ["Show, Don't Tell"], ally: 1 }); const a = net(c.b, c.f, 'press'); c.hit(); const r = await c.run("Show, Don't Tell"); return r === '' && net(c.b, c.f, 'press') - a === 2; };
  T['A Hundred Notches'] = async () => { const c = mk({ abil: ['A Hundred Notches'], ally: 1, F: 1 }); c.b.F = 6; c.crit(); await c.X.strike(c.b, c.f, 4, {}); return c.u.F === 3; };
  T['The Last Lesson'] = async () => { const c = mk({ lo: ['The Last Lesson', 'Iron Stride'], ally: 1 }); const r = await c.run('The Last Lesson'); return r === '' && c.b.gacts.includes('Iron Stride'); };
  T['What the Glass Sees'] = async () => { const f = a => { const c = mk({ abil: a, at: 2, reach: 2 }); c.f.st.Concealed = { left: 99 }; return net(c.u, c.f, 'strike'); }; return f(['What the Glass Sees']) > f([]); };
  T['Turn It Back'] = async () => { const c = mk({ abil: ['Turn It Back'], lo: ['Turn It Back'], at: 1, turn: 'foe' }); c.f.reach = 2; c.u.intReady = true; c.q(0.45, 0.99, 0.99, 0); const h = c.f.HP; await c.foeStrike(4); return c.has('Turn It Back') && c.f.HP < h; };
  T['Both Faces'] = async () => { const c = mk({ abil: ['Both Faces'], lo: ['Turn It Back'], turn: 'foe' }); return !int(c, 'Turn It Back').tag; };
  T['Paper Edge'] = async () => { const c = mk({ abil: ['Paper Edge'] }); return c.X.reachOf(c.u, 'strike') === 1 && c.X.reachOf(c.u, 'press') === 0; };
  T['Red Origami'] = async () => { const fx = JSON.parse(document.getElementById('ksbd-play-fx').textContent); const n = Object.keys(fx).find(k => fx[k].col === 'Red' && fx[k].c >= 3 && fx[k].fx); const c = mk({ abil: ['Red Origami'], lo: [n] }); const a = X.action('own:' + n) || X.action(n); return (typeof a.cost === 'function' ? a.cost(c.u) : a.cost) === fx[n].c - 1 || n; };
  T['The World Is Paper'] = async () => { const c = mk({ lo: ['The World Is Paper'], two: 1 }); const r = await c.run('The World Is Paper'); return r === '' && c.f.pos !== 0 && c.S(c.f, 'Immobile') && c.S(c.g, 'Immobile'); };
  T['The Road Never Ends'] = async () => { const c = mk({ abil: ['The Road Never Ends'] }); await c.X.freeMove(c.u, { to: c.Z[0].links[0] }); return c.G.turn.acts === 2 && c.u.pos !== 0; };
  T['The Bell Tolls'] = async () => { const c = mk({ lo: ['The Bell Tolls'], F: 5 }); c.f.def.devil = true; c.hit(); const r = await c.run('The Bell Tolls'); return r === '' && c.S(c.f, 'Stunned'); };
  T['The Task'] = async () => { const c = mk({ abil: ['The Task'] }); const a = net(c.u, c.f, 'press'); c.u.facts = { geas: true }; return net(c.u, c.f, 'press') - a === 1; };
  T['Through, Not Around'] = async () => { const c = mk({ lo: ['Through, Not Around'], at: 2, two: 1, at2: 0 }); c.hit(); const r = await c.run('Through, Not Around'); return r === '' && c.X.band(c.u, c.f) === 0; };
  T['Oath Over Pain'] = async () => { const c = mk({ abil: ['Oath Over Pain'] }); const a = c.X.armorOf(c.u); c.u.HP = 5; return c.X.armorOf(c.u) - a === 1; };
  T['Nothing Else Matters'] = async () => { const c = mk({ lo: ['Nothing Else Matters'] }); c.u.facts = { geas: true }; const r = await c.run('Nothing Else Matters'); return r === '' && sum(c.u, 'ignGuard', 'strike', c.f) === 1; };
  T['Am-Ayr'] = async () => { const c = mk({ lo: ['Am-Ayr'] }); const r = await c.run('Am-Ayr'); c.X.damage(c.u, 99, c.f); await c.X.settleScars(); return r === '' && !c.u.down && c.G.turn.acts === 2; };
  T['Never Empty'] = async () => { const f = async res => { const c = mk({ abil: ['Never Empty'], F: 2, resonant: res }); const r = await c.run('Never Empty'); return r === '' && c.u.F === 3 && c.G.turn.acts === 2 ? (c.u.nextCurse || 0) : r; }; return await f(0) === 1 && await f(1) === 0; };
  T['Holy Drunkard'] = async () => { const c = mk({ abil: ['Never Empty', 'Holy Drunkard'] }); const a = net(c.f, c.u, 'strike'); await c.run('Never Empty'); return net(c.f, c.u, 'strike') - a === -1; };
  T['Nothing to Cling To (gourd)'] = async () => { const c = mk({ abil: ['Nothing to Cling To'], relic: 'A gourd that is never empty', F: 3 }); const a = c.X.defense(c.u, c.f); c.u.F = 0; return c.X.defense(c.u, c.f) - a === 2; };
  T['Seek Heaven Through Violence'] = async () => { const c = mk({ lo: ['Seek Heaven Through Violence'], F: 0 }); c.f.guard = 6; c.hit(); const r = await c.run('Seek Heaven Through Violence'); return r === '' && c.f.HP < 200; };
  T['Breath-Forged'] = async () => { const f = async a => { const c = mk({ abil: a, turn: 'foe' }); c.f.def.devil = true; c.hit(); return c.foeStrike(4); }; return await f([]) - await f(['Breath-Forged']) === 2; };
  T['Faceless Helm'] = async () => { const c = mk({ abil: ['Faceless Helm'] }); c.X.setStatus(c.u, 'Blinded', 2, c.f); return !c.S(c.u, 'Blinded'); };
  T['Puresilver Skin'] = async () => { const c = mk({ abil: ['Breath-Forged', 'Puresilver Skin'], fArm: 3 }); const a = sum(c.u, 'pierce', 'strike', c.f); c.f.def.devil = true; return a === 0 && sum(c.u, 'pierce', 'strike', c.f) >= 3; };
  T['Steed of Glass and Fire'] = async () => { const c = mk({ lo: ['Steed of Glass and Fire'], at: 3 }); c.hit(); const r = await c.run('Steed of Glass and Fire'); return r === '' && c.X.band(c.u, c.f) === 0 && !c.S(c.u, 'Overextended'); };
  T['Sterile Ground'] = async () => { const c = mk({ lo: ['Sterile Ground'], two: 1, at2: 1 }); c.g.def.devil = true; const r = await c.run('Sterile Ground'); return r === '' && c.S(c.f, 'Sealed') && c.S(c.g, 'Sealed') && c.f.HP === 200 && c.g.HP === 196; };
  T['Old Law'] = async () => { const c = mk({ abil: ['Old Law'], ally: 1 }); const a = net(c.f, c.b, 'press'); c.b.nAtk = 1; return a - net(c.f, c.b, 'press') === -1; };
  T['Wheel of Light'] = async () => { const c = mk({ lo: ['Wheel of Light'], ally: 1 }); const F = c.b.F; const r = await c.run('Wheel of Light'); return r === '' && c.S(c.f, 'Pacified') && c.b.F === F + 1; };
  T['Preserve the Works'] = async () => { const c = mk({ abil: ['Preserve the Works'], ally: 1 }); const to = c.Z[0].links[0]; c.Z[to].feats = [{ type: 'hazard', name: 'Fire', dmg: 3 }]; const h = c.u.HP + c.u.vig; await c.X.stepUnit(c.u, { to }, 'move'); return c.u.HP + c.u.vig === h; };
  T['Glorify, Not Covet'] = async () => { const c = mk({ abil: ['Glorify, Not Covet'], turn: 'foe', F: 1 }); c.X.setStatus(c.f, 'Pacified', 9, c.u); c.miss(); await c.foeStrike(3); return c.u.F === 3; };
  T['Compound Interest'] = async () => { const f = async a => { const c = mk({ abil: ['Balance the Books'].concat(a), turn: 'foe', F: 6 }); c.hit(); await c.foeStrike(3); next(c); c.X.setStatus(c.f, 'Exposed', 2, c.u); c.hit(); return c.strike(3); }; return await f(['Compound Interest']) - await f([]) === 2; };
  T['Foreclose'] = async () => { const c = mk({ lo: ['Foreclose'], turn: 'foe', F: 6 }); const no = c.X.action('Foreclose').avail; c.hit(); await c.foeStrike(3); await c.foeStrike(3); next(c); c.u.F = 6; c.hit(); const r = await c.run('Foreclose', { wager: 3 }); const c2 = mk({ F: 6 }); c2.hit(); return r === '' && 200 - c.f.HP - await c2.strike(3) === 4 && !!no; };
  T['The Books Must Balance'] = async () => { const c = mk({ abil: ['The Books Must Balance'], turn: 'foe' }); c.u.HP = 3; c.u.vig = 0; c.hit(); await c.foeStrike(5); return c.f.HP <= 190; };
  T['Write It Off'] = async () => { const c = mk({ lo: ['Write It Off'], at: 2 }); const r = await c.run('Write It Off'); const d = mk({ lo: ['Write It Off'], fT: 3 }); return r === '' && c.f.F === 0 && c.S(c.f, 'Weakened') && /Tier or lower/.test(await d.run('Write It Off')); };
  T['Stoke'] = async () => { const c = mk({ abil: ['Stoke'], F: 1 }); const r = await c.run('Gather'); return r === '' && c.u.F === 3; };
  T['Bank the Fire'] = async () => { const f = a => { const c = mk({ abil: a, F: 9 }); c.u.halo = 0; c.X.addFlame(c.u, 3); c.X.endTurn(c.u); return c.u.halo; }; return f(['Bank the Fire']) > f([]); };
  T['Loosen a Needle'] = async () => { const c = mk({ lo: ['Loosen a Needle'], F: 1, two: 1, at2: 1 }); c.hit(); const r = await c.run('Loosen a Needle'); return r === '' && c.u.F >= 1 && c.f.HP < 200 && c.g.HP < 200 && c.u.debt === 1; };
  T['Coil'] = async () => { const c = mk({ lo: ['Coil'], turn: 'foe', F: 0, at: 1 }); c.u.intReady = true; foeTurnNow(c); const p = c.f.pos; c.hit(); await c.X.stepUnit(c.f, { to: 0 }, 'move'); return c.f.pos === p && c.has('Coil') && c.S(c.f, 'Immobile'); };
  T['Pull Every Needle'] = async () => { const c = mk({ abil: ['Pull Every Needle'], lo: ['Loosen a Needle'], resonant: 1 }); c.hit(); const a = await c.run('Loosen a Needle'); next(c); c.hit(); const b = await c.run('Loosen a Needle'); return a === '' && b === '' && c.u.debt === 1; };
  T['Uphold the Dragon'] = async () => { const c = mk({ lo: ['Uphold the Dragon'], F: 8 }); c.X.setStatus(c.f, 'Vulnerable', 3, c.u); c.hit(); const r = await c.run('Uphold the Dragon', { wager: 4 }); return r === '' && c.has('Declared'); };
  T['Command the Dead'] = async () => { const c = mk({ lo: ['Command the Dead'] }); const r = await c.run('Command the Dead'); return r === '' && c.K.state().units.some(x => x.summon === 'shade'); };
  T['Court of Bones'] = async () => { const c = mk({ abil: ['Court of Bones'], ally: 1 }); c.b.once.scar = true; c.b.F = 6; c.hit(); c.X.damage(c.b, 99, c.f); await c.X.settleScars(); return c.has('one more action') && c.b.down; };
  T['The Dead Remember'] = async () => { const c = mk({ lo: ['The Dead Remember'], at: 3 }); const r = await c.run('The Dead Remember'); return r === '' && c.f.HP === 196 && c.S(c.f, 'Immobile'); };
  T['Infinite Repose'] = async () => { const c = mk({ lo: ['Infinite Repose'], resonant: 1 }); const r = await c.run('Infinite Repose'); return r === '' && c.S(c.f, 'Stunned') && c.S(c.f, 'Sealed'); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
