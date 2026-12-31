// The abilities on Where Styles Meet (docs/rules/where-styles-meet.md), one check or more each. The four that came
// from Ki Rata and Pilgrim Fist keep theirs in upgrades.js and styles.js.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/styles-meet.js /tmp/site [part of a name]
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {};
  const next = c => { c.G.turn = X.newTurnCtx(c.u, 2); };
  const std = c => { [c.f, c.g].forEach(f => { if (f) f.kind = 'standard'; }); return c; };
  const blade = o => std(mk(Object.assign({ atags: ['Bladed'], gear: 'Sword (Medium)', F: 9, T: 3 }, o)));
  // ---- the Form some of them need
  T['Off without their Form, on in it'] = async () => {
    const on = (n, form, o) => { const c = mk(Object.assign({ form, abil: [n], atags: ['Bladed', 'Unarmed'] }, o)); return +!!c.u.has[n]; };
    const by = { 'Two Mouths': 'Cursed Flesh', 'A Cart Full of People': 'Rising Tide', 'Dark Cloud': 'Rising Tide', 'Hands and Feet': 'Aligned Meridians', 'No Space That Is Not a Sword': 'Answering Blade', 'Cease to Be a Hand': 'Sword Hand', 'Nobody Looks Up': 'Light Body', 'Not Worth a Fist': 'Beneath My Feet' };
    const r = Object.keys(by).map(n => [on(n, by[n]), on(n, 'Law of Shape')].join(''));
    const any = ['The Line Goes On', 'Pale Bolt', 'Flawless', 'Drive-By', 'Ringside Lessons'].map(n => [on(n, 'Law of Shape', { atags: ['Bladed', 'Gun'] }), on(n, 'Single Point', { atags: ['Unarmed', 'Bladed', 'Gun'] })].join(''));
    return r.every(x => x === '10') && any.slice(0, 4).every(x => x === '11') || [r, any];
  };
  // ---- The Line
  T['The Line Goes On: a foe drops, and its stacks go to another at Close'] = async () => {
    const f = async (abil, o, hp) => { const c = blade(Object.assign({ abil: ['Clean Line'].concat(abil), two: 1 }, o)); c.u.line = { id: c.f.id, n: 4 }; c.f.HP = hp || 1; c.hit(); await c.strike(3); return c.u.line ? (c.u.line.id === c.g.id ? 'g' : 'f') + c.u.line.n : '-'; };
    const r = [await f(['The Line Goes On']), await f([]), await f(['The Line Goes On'], { at2: 1 }), await f(['The Line Goes On'], {}, 90)];
    return r.join() === 'g4,-,-,-' || r;
  };
  T['The Line Goes On: the next Strike has them'] = async () => { const f = async abil => { const c = blade({ abil: ['Clean Line'].concat(abil), two: 1 }); c.u.line = { id: c.f.id, n: 4 }; c.f.HP = 1; c.hit(); await c.strike(3); next(c); c.u.F = 9; c.hit(); return c.strike(3, {}, c.g); }; return await f(['The Line Goes On']) - await f([]) === 4; };
  T['Pale Bolt: 2 stacks for a block, and they last beside The Line on someone else'] = async () => {
    const f = async (abil, how) => { const c = std(mk({ form: 'Studded Skull', turn: 'foe', F: 6, T: 3, fT: 3, two: 1, atags: ['Bladed', 'Unarmed'], abil: ['Clean Line', 'Take It on the Brow'].concat(abil) })); c.u.line = { id: c.g.id, n: 1 }; c.u.intReady = true; c.f.F = 9; c.q(...Array(40).fill(how)); await c.foeStrike(3); return [X.stacksOn(c.u, c.f), X.stacksOn(c.u, c.g)].join('/'); };
    const r = [await f(['Pale Bolt'], 0.5), await f([], 0.5)]; return r.join() === '2/1,0/1' || r;
  };
  T['Pale Bolt: spent like The Line, and lost when you Press someone else'] = async () => {
    const c = blade({ abil: ['Clean Line', 'Pale Bolt'], two: 1 }), b = blade({ abil: ['Clean Line'], two: 1 });
    c.u.bolt = { [c.f.id]: 2 }; c.hit(); const d = await c.strike(3); b.hit(); const e = await b.strike(3); const left = X.stacksOn(c.u, c.f);
    c.u.bolt = { [c.f.id]: 2 }; next(c); await X.press(c.u, c.f); const both = X.stacksOn(c.u, c.f); await X.press(c.u, c.g); return d - e === 2 && left === 0 && both === 3 && X.stacksOn(c.u, c.f) === 0 && X.stacksOn(c.u, c.g) === 1 || [d - e, left, both];
  };
  T['Dark Cloud: the stacks run through the wave into its last foe'] = async () => {
    const f = async (abil, line) => { const c = blade({ form: 'Rising Tide', abil: ['Clean Line', 'Breaking Wave'].concat(abil), two: 1 }); c.u.drunk = 3; if (line) c.u.line = { id: c.f.id, n: 4 }; c.hit(); await c.strike(6); return 200 - c.g.HP; };
    const r = [await f(['Dark Cloud'], 1), await f([], 1), await f(['Dark Cloud'], 0)]; return r[0] - r[1] === 4 && r[1] === r[2] && r[1] > 0 || r;
  };
  // ---- Leisure Kicks and the guns
  const sleeve = o => { const c = std(mk(Object.assign({ form: 'Beneath My Feet', T: 3, F: 9, atags: ['Gun'], reach: 2, gear: 'Pistol (Light, ranged; Gun)' }, o, { abil: ['Not Worth a Fist'].concat((o || {}).abil || []) }))); c.u.contempt = 1; c.f.HP = 90; return c; };
  T['Not Worth a Fist: kicks with the gun in hand, and the killing blow reaches Short'] = async () => {
    const near = sleeve(), far = sleeve({ at: 1 }), out = sleeve({ at: 2 }), why = c => X.action('Killing blow').avail(c.u, c.f), a = [near.u.atags.join(), why(near), why(far), !!why(out), !!X.action('Strike').avail(far.u, far.f)];
    far.hit(); const r = await far.run('Killing blow', { wager: 3 }); const shot = 90 - far.f.HP, empty = why(far), tags = far.u.atags.join();
    return JSON.stringify(a) === '["Unarmed","","",true,true]' && r === '' && shot > 0 && !!empty && tags === 'Unarmed' || [a, r, shot, empty, tags];
  };
  T['Not Worth a Fist: an empty gun is a hand again, until it is loaded'] = async () => { const c = sleeve({ at: 1 }); c.hit(); await c.run('Killing blow', { wager: 3 }); const e = !!c.u.unloaded; next(c); c.u.contempt = 1; c.f.HP = 90; const no = !!X.action('Killing blow').avail(c.u, c.f), l = await c.run('Load'); return e && no && l === '' && !X.action('Killing blow').avail(c.u, c.f) || [e, no, l]; };
  T['Drive-By: a foe you rode past, from two bands on'] = async () => {
    const f = async (abil, n, o) => {
      const c = std(mk(Object.assign({ abil: ['Ride Through'].concat(abil), form: 'Two Bodies, One Road', atags: ['Gun'], gear: 'Pistol (Light, ranged; Gun)', reach: 1, F: 9 }, o))), Z = c.Z;
      // a road of three zones in a row, the foe in the middle one
let a, mid, b; Z.some(z => z.links.some(p => z.links.some(q => p !== q && !Z[p].links.includes(q) && (a = p, mid = z.i, b = q, true))));
      X.setCell(c.u, a); X.setCell(c.f, mid); if (n > 0) await X.stepUnit(c.u, { to: mid }, 'slip'); if (n > 1) await X.stepUnit(c.u, { to: b }, 'slip');
      c.hit(); const cur = 0, h = c.f.HP; await c.strike(3); return [X.band(c.u, c.f), h - c.f.HP, c.has('Drive-By')].join('/');
    };
    const r = [await f(['Drive-By'], 2), await f([], 2), await f(['Drive-By'], 0)]; return /true$/.test(r[0]) && /false$/.test(r[1]) && /false$/.test(r[2]) || r;
  };
  // ---- waves, palms, blades and hands
  T['A Cart Full of People: a thrown thing starts the wave, a bow does not'] = async () => {
    const f = async (abil, tag) => { const c = std(mk({ form: 'Rising Tide', abil: ['One Finger', 'Breaking Wave'].concat(abil), T: 3, F: 9, two: 1, at: 1, atags: [tag || 'Unarmed'], reach: tag === 'Bow' ? 3 : 0 })); c.u.drunk = 3; c.hit(); await c.strike(6); return 200 - c.g.HP; };
    const r = [await f(['A Cart Full of People']), await f([]), await f(['A Cart Full of People'], 'Bow')]; return r[0] > 0 && r[1] === 0 && r[2] === 0 || r;
  };
  T['Hands and Feet: two Presses, one more palm'] = async () => { const f = async (abil, n) => { const c = std(mk({ form: 'Aligned Meridians', abil: ['Flurry of Palms'].concat(abil), T: 3, F: 9 })); for (let i = 0; i < n; i++) { c.hit(); await X.press(c.u, c.f); } return X.airPalms(c.u); }; const r = [await f(['Hands and Feet'], 2), await f(['Hands and Feet'], 1), await f([], 2)]; return r.join() === '2,1,1' || r; };
  T['No Space That Is Not a Sword: orbit damage to everyone an area hits'] = async () => {
    const f = async (abil, sealed) => { const c = blade({ form: 'Answering Blade', lo: ['Wide Arc'], abil: ['Hungry Steel'].concat(abil), two: 1 }); if (sealed) c.u.st.Sealed = { left: 2 }; c.hit(); const r = await c.run('Wide Arc', { wager: 5 }); return r || [200 - c.f.HP, 200 - c.g.HP]; };
    const a = await f(['No Space That Is Not a Sword']), b = await f([]), s = await f(['No Space That Is Not a Sword'], 1), t = await f([], 1); return a[0] - b[0] > 0 && a[1] - b[1] > 0 && s.join() === t.join() || [a, b, s, t];
  };
  T['Cease to Be a Hand: the second Strike of a turn is free, and as strong'] = async () => {
    const f = async (abil, n) => { const c = std(mk({ form: 'Sword Hand', might: 4, abil, T: 3, F: 9 })), out = []; for (let i = 0; i < n; i++) { c.u.F = 9; c.hit(); out.push(await c.strike(3)); } return [c.u.breath].concat(out); };
    const a = await f(['Cease to Be a Hand'], 3), b = await f([], 3); return a[0] === b[0] + 1 && a[1] === a[2] && a[2] === b[2] || [a, b];
  };
  T['Cease to Be a Hand: with one breath, both Strikes have the damage'] = async () => { const f = async abil => { const c = std(mk({ form: 'Sword Hand', might: 1, abil, T: 3, F: 9 })), out = []; for (let i = 0; i < 2; i++) { c.u.F = 9; c.hit(); out.push(await c.strike(3)); } return out; }; const a = await f(['Cease to Be a Hand']), b = await f([]); return a[0] === a[1] && b[1] < b[0] || [a, b]; };
  T['Two Mouths: the beast heals Tier more with its bonded weapon'] = async () => {
    const f = async (abil, iron) => { const c = std(mk({ abil: ['Cursed Flesh'].concat(abil), form: 'Cursed Flesh', gear: 'Sword (Medium)', atags: ['Bladed'], F: 6, T: 3 })); await X.beastChange(c.u); c.u.iron = iron; c.u.HP = 10; X.defeat(c.f, c.u); return c.u.HP; };
    const r = [await f(['Two Mouths'], true), await f([], true), await f(['Two Mouths'], false)]; return r[0] - r[1] === 3 && r[2] === r[1] || r;
  };
  T['Flawless: a hit that takes no HP costs them 2 Guard, once a round'] = async () => {
    const f = async (abil, vig) => { const c = std(mk({ abil, turn: 'foe', F: 3 })), g0 = X.guardOf(c.f, c.u); c.u.vig = c.u.vigmax = vig; c.u.maxHP = c.u.HP = 90; for (let i = 0; i < 2; i++) { c.f.F = 9; c.hit(); await c.foeStrike(3); } return g0 - X.guardOf(c.f, c.u) + ':' + c.f.pressHits; };
    const r = [await f(['Flawless'], 60), await f([], 60), await f(['Flawless'], 0)]; return /:2$/.test(r[0]) && /:0$/.test(r[1]) && /:0$/.test(r[2]) || r;
  };
  T['Nobody Looks Up: a crash while Concealed needs no Guard, and a wager under it crashes by itself'] = async () => {
    const f = async (abil, hid, w) => { const c = std(mk({ form: 'Light Body', abil, F: 9 })); c.u.drift = 2; if (hid) c.u.st.Concealed = { left: 2 }; const min = X.minWager(c.u, c.f); c.hit(); await c.strike(w || min); return [min, !!c.u.solid].join('/'); };
    const N = ['Nobody Looks Up'], r = [await f(N, true), await f([], true), await f(N, false), await f(N, true, 5)]; return r.join() === '1/true,3/false,3/false,1/false' || r;
  };
  return T;
}
require('./bench.js')(tests, process.argv[2] || '/tmp/site', process.argv[3]);
