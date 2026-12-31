// The art of Space and its two crossings (art.md#the-art-of-space): the app's fights with fixed dice.
// The character builder's side is in space-builder.js.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/space.js /tmp/site [part of a check's name]
require('./bench.js')(function (L) {
  const { mk, K, X } = L, T = {};
  const W = (o) => { const c = mk(Object.assign({ T: 5, F: 9, disc: 'White Hand', words: ['Space', 'Sight', 'Flesh'] }, o)); c.u.will = o.will === undefined ? 4 : o.will; c.u.halo = 6; c.far = n => c.Z.find(z => X.dist(0, z.i) === n).i; c.G.noDist = null; return c; };
  // what a modal asks, answered by a function that picks one of its options
  // Open Cut
  T['Open Cut: a hit closes the gap for you and an ally at Close to you'] = async () => {
    const c = W({ lo: ['Distance Cut'], abil: ['Open Cut'], at: 2, ally: 1 }); c.hit(); const e = await c.run('Distance Cut', { wager: 4 });
    return !e && X.band(c.u, c.f) === 0 && X.band(c.b, c.f) === 0 && X.band(c.f, c.b) === 0 || [e, X.band(c.u, c.f), X.band(c.b, c.f)]; };
  T['Open Cut: an ally further off isn\'t in it, and the gap opens at your next turn'] = async () => {
    const c = W({ lo: ['Distance Cut'], abil: ['Open Cut'], at: 2, ally: 1 }); X.setCell(c.b, c.f.pos === c.far(1) ? 0 : c.Z.find(z => z.i !== c.f.pos && X.dist(z.i, c.f.pos) >= 1 && X.dist(z.i, 0) >= 1).i);
    c.hit(); await c.run('Distance Cut', { wager: 4 }); const b1 = X.band(c.b, c.f); X.endTurn(c.u); await X.takeTurnStart(c.u); return b1 > 0 && X.band(c.u, c.f) === 2 || [b1, X.band(c.u, c.f)]; };
  T['Open Cut: nothing on a miss, and nothing without it'] = async () => {
    const c = W({ lo: ['Distance Cut'], abil: ['Open Cut'], at: 2 }); c.miss(); await c.run('Distance Cut', { wager: 4 }); const a = X.band(c.u, c.f);
    const d = W({ lo: ['Distance Cut'], at: 2 }); d.hit(); await d.run('Distance Cut', { wager: 4 }); return a === 2 && X.band(d.u, d.f) === 2 || [a, X.band(d.u, d.f)]; };
  // Tied Together
  T['Tied Together: what pushes one brings the other, and the second can\'t walk off'] = async () => {
    const c = W({ lo: ['Knot of Distance'], abil: ['Tied Together'], at: 1, two: 1 }); c.hit(); const e = await c.run('Knot of Distance');
    const tied = X.tiedMate(c.f) === c.g, z0 = c.f.pos; delete c.f.st.Immobile; X.moveAway(c.f, c.u, 1, true, true); const same = c.f.pos === c.g.pos && c.f.pos !== z0;
    const tn = c.G.turn; c.G.turn = X.newTurnCtx(c.g, 2); const away = c.Z[c.g.pos].links.find(z => X.dist(z, c.f.pos) === 1), w = await X.stepUnit(c.g, { to: away }, 'move'); c.G.turn = tn;
    return !e && tied && same && !w || [e, tied, same, w]; };
  T['Tied Together: a roll that only beats the first ties nobody'] = async () => {
    const c = W({ lo: ['Knot of Distance'], abil: ['Tied Together'], at: 1, two: 1 }); c.g.Def = 60; c.hit(); await c.run('Knot of Distance'); return !X.tiedMate(c.f) && c.S(c.f, 'Knotted') || c.log(); };
  T['Tied Together: over when the knot is'] = async () => {
    const c = W({ lo: ['Knot of Distance'], abil: ['Tied Together'], at: 1, two: 1 }); c.hit(); await c.run('Knot of Distance'); delete c.f.st.Knotted; return !X.tiedMate(c.g); };
  // Wrong Door
  T['Wrong Door: a foe that misses is sent off instead'] = async () => {
    const c = W({ abil: ['Fold Aside', 'Wrong Door'], turn: 'foe' }); c.u.intReady = true; const u0 = c.u.pos; c.miss(); await c.foeStrike(3);
    return c.has('Wrong Door') && c.f.pos !== u0 && c.u.pos === u0 || [c.f.pos, c.u.pos, c.log()]; };
  T['Wrong Door: a hit folds you away as before'] = async () => {
    const c = W({ abil: ['Fold Aside', 'Wrong Door'], turn: 'foe' }); c.u.intReady = true; c.u.HP = 200; c.crit(); await c.foeStrike(3); return !c.has('Wrong Door') && c.u.pos !== c.f.pos || [c.f.pos, c.u.pos, c.log()]; };
  // The Door Stays Open
  T['The Door Stays Open: one step either way, foes too, and closing it'] = async () => {
    const c = W({ lo: ['Doorway'], abil: ['The Door Stays Open'], at: 2 }); const z = c.f.pos, e = await c.run('Doorway', { dest: z }); const there = X.links(0).includes(z) && X.links(z).includes(0);
    const tn = c.G.turn; c.G.turn = X.newTurnCtx(c.f, 2); const w = await X.stepUnit(c.f, { to: 0 }, 'slip'); c.G.turn = tn; const thru = w && c.f.pos === 0;
    await X.action('Close the doorway').run(c.u); return !e && c.u.pos === z && there && thru && !X.links(0).includes(z) || [e, there, thru, c.log()]; };
  T['The Door Stays Open: nobody is pushed through it'] = async () => {
    const c = W({ lo: ['Doorway'], abil: ['The Door Stays Open'], at: 2 }); const z = c.f.pos; await c.run('Doorway', { dest: z }); X.moveAway(c.f, c.u, 1, true, true); return c.f.pos !== 0; };
  // The Room Between
  T['The Room Between: nothing finds them, and they step out beside you'] = async () => {
    const c = W({ lo: ['The Room Between'], ally: 1 }); const e = await c.run('The Room Between'); const inn = !X.alive(c.b) && X.enemies(c.f).length === 1;
    X.setCell(c.u, c.far(2)); await X.action('Open the room').run(c.u); return !e && inn && X.alive(c.b) && c.b.pos === c.u.pos && /once/.test(await c.run('The Room Between')) || [e, inn, c.log()]; };
  T['The Room Between: takes somebody defeated, and lets them out if you fall'] = async () => {
    const c = W({ lo: ['The Room Between'], ally: 1 }); c.b.down = true; c.b.HP = 0; const e = await c.run('The Room Between'); const inn = c.b.inRoom === c.u.id; c.u.down = true; X.spaceCheck(); return !e && inn && !c.b.inRoom || [e, inn]; };
  // The Long Hall
  T['The Long Hall: one band further both ways, Difficult to leave, and only one'] = async () => {
    const c = W({ lo: ['The Long Hall'], at: 1, two: 1 }); const z = c.f.pos, F = c.u.F, e = await c.run('The Long Hall', { dest: z });
    const r = [X.band(c.u, c.f), X.band(c.f, c.u), X.band(c.f, c.g), !!X.feat(z, 0, 'difficult', c.f), F - c.u.F]; c.G.turn.acts = 2; await c.run('The Long Hall', { dest: 0 });
    r.push(!!X.feat(z, 0, 'difficult', c.f), X.band(c.u, c.f)); return !e && r.join() === '2,2,0,true,2,false,2' || [e, r]; };
  // Here and There
  T['Here and There: near to both, one swap, one again'] = async () => {
    const c = W({ lo: ['Here and There'], at: 3 }); const e = await c.run('Here and There', { dest: c.f.pos }); const b = X.band(c.u, c.f), h = c.u.pos;
    await X.action('The other you').run(c.u); const s = c.u.pos !== h; await X.action('Be in one place').run(c.u); return !e && b === 0 && s && c.u.pos2 === undefined || [e, b, s]; };
  T['Here and There: a hit on one is a hit on the only you there is'] = async () => {
    const c = W({ lo: ['Here and There'], at: 3 }); await c.run('Here and There', { dest: c.f.pos }); c.hit(); const d = await c.foeStrike(4); return d > 0 && c.G.units.filter(x => x.key === 'c:a').length === 1 || d; };
  T['Here and There and There Is No Distance need Halo 6'] = async () => { const c = W({ lo: ['Here and There', 'There Is No Distance'], at: 1 }); c.u.halo = 5; const a = await c.run('Here and There'), b = await c.run('There Is No Distance'); return a === 'no: needs Halo 6' && b === a || [a, b]; };
  // There Is No Distance
  T['There Is No Distance: all at Close, no way out, no cover'] = async () => {
    const c = W({ lo: ['There Is No Distance'], at: 3, two: 1, at2: 2 }); c.Z[0].feats = [{ type: 'cover', name: 'Wall', grade: 'full' }]; const p = [c.f.pos, c.g.pos], e = await c.run('There Is No Distance');
    const close = [X.band(c.u, c.f), X.band(c.u, c.g), X.band(c.f, c.g)].join() === '0,0,0', stuck = !!X.canMove(c.f) && !!X.canMove(c.f, true), bare = !X.feat(0, 0, 'cover', c.u);
    c.u.down = true; X.spaceCheck(); return !e && close && stuck && bare && c.f.pos === p[0] && c.g.pos === p[1] && !!X.feat(0, 0, 'cover', c.u) || [e, close, stuck, bare]; };
  T['There Is No Distance: at your next turn foes are put far off, but not one above you'] = async () => {
    const c = W({ T: 5, lo: ['There Is No Distance'], at: 1, two: 1, fT: 5 }); c.g.T = 6; c.f.reach = c.g.reach = 0; await c.run('There Is No Distance'); X.endTurn(c.u); await X.takeTurnStart(c.u);
    return !c.G.noDist && X.band(c.u, c.f) >= 2 && X.band(c.u, c.g) <= 1 || [X.band(c.u, c.f), X.band(c.u, c.g), c.log()]; };
  // The Long Look
  T['The Long Look: Space spells reach it anywhere, others don\'t'] = async () => {
    const c = W({ lo: ['The Long Look', 'Distance Cut', 'Knot of Distance', 'Annihilation'], at: 2 }); await c.run('The Long Look'); const z = c.Z.map(z => z.i).sort((a, b) => X.dist(0, b) - X.dist(0, a))[0]; X.setCell(c.f, z); c.G.turn = X.newTurnCtx(c.u, 2);
    const far = X.dist(0, z), a = X.action('own:Knot of Distance') || X.action('Knot of Distance'), w = a.avail(c.u, c.f), s = X.action('Strike').avail(c.u, c.f); c.hit(); const e = await c.run('Distance Cut', { wager: 4 });
    return far >= 3 && !w && !!s && !e || [far, w, s, e]; };
  T['The Long Look: a look at one foe isn\'t a look at another'] = async () => { const c = W({ lo: ['The Long Look', 'Knot of Distance'], at: 3, two: 1 }); await c.run('The Long Look'); const a = X.action('own:Knot of Distance') || X.action('Knot of Distance'); return !a.avail(c.u, c.f) && !!a.avail(c.u, c.g); };
  // Heart in Hand
  T['Heart in Hand: ignores Armor at Long, and squeezes once when it attacks'] = async () => {
    const c = W({ lo: ['Heart in Hand'], at: 3, fArm: 20, T: 3 }); c.hit(); const h0 = c.f.HP, e = await c.run('Heart in Hand', { wager: 4 }); const d = h0 - c.f.HP; X.setCell(c.f, c.u.pos); c.f.HP = 7; const h1 = c.f.HP; c.miss(); await c.foeStrike(3); const sq = h1 - c.f.HP;
    return !e && d > 0 && sq === 7 && c.u.will === 1 || [e, d, sq, c.log()]; };
  T['Heart in Hand: the computer keeps a good Will unless it finishes the foe, and one squeeze is all'] = async () => {
    const c = W({ lo: ['Heart in Hand'], at: 1, T: 3 }); c.f.inHand = { by: c.u.id }; c.f.HP = 30; c.miss(); await c.foeStrike(3); const a = c.f.HP; c.f.inHand = { by: c.u.id }; c.u.will = 1; await c.foeStrike(3); const b = c.f.HP; await c.foeStrike(3); return a === 30 && b === 26 && c.f.HP === 26 || [a, b, c.f.HP]; };
  T['Heart in Hand: counts as using both colours'] = async () => { const c = W({ lo: ['Heart in Hand'], at: 1 }); c.u.will2 = 1; const F = c.f.F; X.usedColour(c.u, 'Heart in Hand'); return c.f.F === Math.min(10, F + 2) && c.has('two colours') || c.f.F; };
  // the computer plays every one of them to the end
  T['the computer finishes fights with the whole art'] = async () => { let n = 0; for (let i = 0; i < 6; i++) { const c = W({ T: 5, will: 3, ally: 1, two: 1, at: 2, foe: ['canallan', 'archer'][i % 2], lo: ['Distance Cut', 'Knot of Distance', 'Doorway', 'Heart in Hand', 'The Long Hall', 'Here and There', 'There Is No Distance', 'The Long Look', 'The Room Between'], abil: ['Fold Aside', 'Wrong Door', 'Open Cut', 'Tied Together', 'The Door Stays Open'] });
    c.u.halo = 6; c.G.round = 0; c.G.turn = null; X.rng.queue.length = 0; c.G.units.forEach(u => { u.ctrl = 'ai'; }); await X.runGame(); if (c.G.over) n++; } return n === 6 || n; };
  return T;
}, process.argv[2], process.argv[3]);
