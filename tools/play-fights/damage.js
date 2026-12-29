// Damage dice: a Strike rolls 1d6 for every 3 Flame wagered, and each Flame left over adds 1.
// The previews show the least and the most, foes roll the same way, and an area rolls once.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/damage.js /tmp/site [name]
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk: make }) {
  const T = {};
  const eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  const mk = o => { window.KSBD_DIE = 0; return make(o); };
  // the dice a fight will roll: a d20 that hits (no crit), then these d6s
  const face = v => (v - 0.5) / 6;
  const dice = (c, ...d6) => c.q(0.72, ...d6.map(face), ...Array(20).fill(0.72));
  const edge = 4, foeEdge = 5; // what mk() gives them
  const damage = c => c.G.log.map(l => l.html.replace(/<[^>]+>/g, '')).filter(l => /^Damage: /.test(l));

  T['1d6 for every 3 Flame, and 1 for each left over'] = async () => {
    const want = { 1: 1, 2: 2, 3: 5, 4: 6, 5: 7, 6: 7, 7: 8, 8: 9, 9: 8, 10: 9 }, out = {}; // the dice are 5, 2 and 1
    for (let w = 1; w <= 10; w++) { const c = mk({ F: 11 }); c.f.guard = 0; dice(c, 5, 2, 1); out[w] = await c.strike(w) - edge; }
    return eq(out, want);
  };
  T['Real dice stay between the least and the most, and average out'] = async () => {
    const c = mk({ F: 10 }); c.f.guard = 0; const seen = []; c.q();
    for (let i = 0; i < 400; i++) { c.f.HP = 200; c.u.F = 10; const n = await c.strike(8, { auto: true }); seen.push(n - edge); }
    const lo = Math.min(...seen), hi = Math.max(...seen), mean = seen.reduce((a, b) => a + b) / seen.length;
    return lo >= 4 && hi <= 16 && hi - lo >= 8 && mean > 8 && mean < 11 || [lo, hi, mean]; // 2d6 + 2, and a crit adds 2
  };
  T['The card shows the dice, the least and the most'] = async () => {
    const c = mk({ F: 9 }), r = X.wagerChoices(c.u, c.f, 1, 8).map(x => [x.v, x.lo, x.hi, x.text.split(' damage')[0]]);
    return eq([r[0], r[2], r[5], r[7]], [[8, 8, 18, 'Rolls 2d6 + 2: 8–18'], [6, 6, 16, 'Rolls 2d6: 6–16'], [3, 5, 10, 'Rolls 1d6: 5–10'], [1, 5, 5, '5']]);
  };
  T['A Strike never lands outside what its card said'] = async () => {
    const out = [];
    for (let w = 1; w <= 9; w++) for (const v of [1, 6]) { const c = mk({ F: 9, fArm: 2 }); c.G.hide = false; c.f.guard = 0; const card = X.wagerChoices(c.u, c.f, w, w)[0]; dice(c, v, v, v); const n = await c.strike(w); if (n !== Math.max(0, v === 1 ? card.lo : card.hi)) out.push([w, v, n, card.lo, card.hi]); }
    return eq(out, []);
  };
  T['The log says what was rolled, and the maths behind it'] = async () => {
    const c = mk({ F: 9 }); dice(c, 4, 2); await c.strike(8); const m = [].concat(...c.G.log.map(l => l.m || []));
    return eq([damage(c), m.filter(x => /^Wager/.test(x))], [['Damage: 2d6 + 2 [4, 2] = 8.'], ['Wager 8 Flame: 2d6 + 2 [4, 2] = 8']]);
  };
  T['No dice under 3 Flame, and nothing rolled on a miss'] = async () => {
    const c = mk({ F: 9 }); c.f.guard = 0; dice(c); await c.strike(2); const a = damage(c).length; c.miss(); await c.strike(6); return eq([a, damage(c).length], [0, 0]);
  };
  T['A wager counted twice rolls twice the dice'] = async () => {
    const c = mk({ F: 9 }); dice(c, 1, 2, 3, 4); return eq([await c.strike(6, { doubleWager: true }) - edge, damage(c)], [10, ['Damage: 4d6 [1, 2, 3, 4] = 10.']]);
  };
  T['Foes roll the same way'] = async () => { const c = mk({}); c.f.F = 9; dice(c, 6, 1); return eq(await c.foeStrike(7) - foeEdge, 8); };
  T['Half damage halves the total'] = async () => { const c = mk({ F: 9 }); dice(c, 6, 5); return eq(await c.strike(6, { half: true }), 8); }; // 11 + 4, half
  T['A mob compares the whole total with its threshold'] = async () => {
    const c = mk({ F: 9, foe: 'axe' }); c.f.kind = 'mob'; c.f.bodies = 9; c.f.thr = 4; dice(c, 5, 3); await c.strike(6); return eq(9 - c.f.bodies, 3); // 8 + 4 = 12
  };
  T['An area rolls once for everyone'] = async () => {
    const c = mk({ F: 9, two: 1 }); dice(c, 6, 1); const a = await c.strike(6, { area: true, label: 'Sweep' }), b = await c.strike(6, { area: true, noPay: true, label: 'Sweep' }, c.g);
    return eq([a, b, damage(c).length], [11, 11, 2]);
  };
  T['A second area rolls again'] = async () => {
    const c = mk({ F: 9 }); const go = async (...d) => { c.u.F = 9; dice(c, ...d); return c.strike(6, { area: true, label: 'Sweep' }); }; return eq([await go(6, 6), await go(1, 1)], [16, 6]);
  };
  T['A foe\'s area rolls once'] = async () => {
    const c = mk({ ally: 1, two: 1 }); c.u.HP = c.b.HP = c.u.maxHP = c.b.maxHP = 99; c.u.vig = c.b.vig = 0; c.f.intReady = false; c.q(); const hp = () => [99 - c.u.HP, 99 - c.b.HP];
    for (let i = 0; i < 30; i++) { c.u.HP = c.b.HP = 99; await X.foeAreaHit(c.f, [c.u, c.b], 9, { dmg: 1 }, 'The test'); const [a, b] = hp(); if (a && b && a !== b) return [a, b]; }
    return true;
  };
  T['A clash counters with the margin, rolled'] = async () => {
    const f = async (cw, ...d) => { const c = mk({ F: 9 }); c.G.clashRound = ''; c.q(...d.map(face)); const h = c.f.HP; await X.clash(c.f, c.u, 3, cw, {}); return h - c.f.HP - edge; };
    return eq([await f(5), await f(6, 6), await f(8, 2)], [2, 6, 4]); // by 2: 2; by 3: 1d6; by 5: 1d6 + 2
  };
  T['A clash goes to the higher wager, whatever the Tiers'] = async () => {
    const f = async (T, fT, w, cw) => { const c = mk({ F: 9, T, fT }); c.G.clashRound = ''; c.f.F = 9; await X.clash(c.f, c.u, w, cw, {}); return (/Clash of wills\. .*? (\d+) against .*? (\d+)\./.exec(c.G.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n')) || []).slice(1).join() + (X.clashForBid(c.f, c.u, { wager: 4 })); };
    return eq([await f(1, 5, 3, 3), await f(5, 1, 3, 4)], ['3,35', '3,45']);
  };
  T['A Strike that wins a clash rolls its damage'] = async () => {
    const c = mk({ F: 9 }); c.G.clashRound = ''; c.q(face(6), face(6)); const h = c.f.HP; await X.clash(c.u, c.f, 6, 1, {}); return eq([h - c.f.HP - edge, damage(c)], [12, ['Damage: 2d6 [6, 6] = 12.']]);
  };
  // the log's lines from "from" on
  const says = (c, from) => c.G.log.slice(from).map(l => l.html.replace(/<[^>]+>/g, ''));
  T['The log names the damage bonus, so a foe\'s Strike adds up'] = async () => {
    const c = mk({}), f = c.f; // a Butchers' Guild legion: 1d6 + 2 [1], and 15 damage
    Object.assign(f, { edge: 10, F: 5 }); c.u.vig = 0; dice(c, 1); const from = c.G.log.length, n = await c.foeStrike(5), l = says(c, from);
    const m = [].concat(...c.G.log.map(x => x.m || [])).filter(x => /^Damage bonus/.test(x));
    return eq([n, l.filter(x => /^Damage|bonus/.test(x)), m], [15, ['Damage: 1d6 + 2 [1] = 3.', 'Damage bonus +10, Declared +2'], ['Damage bonus +10']]);
  };
  T['Under 3 Flame the log names the Flame too'] = async () => {
    const c = mk({}); c.f.F = 9; c.u.guard = 0; c.u.vig = 0; dice(c); const from = c.G.log.length, n = await c.foeStrike(2);
    return eq([n, says(c, from).filter(x => /bonus/.test(x))], [7, ['Flame wagered +2, damage bonus +5']]);
  };
  T['A hero\'s Strike names it as well'] = async () => {
    const c = mk({ F: 9 }); dice(c, 4); const from = c.G.log.length, n = await c.strike(3); return eq([n, says(c, from).filter(x => /bonus/.test(x))], [8, ['Damage bonus +4']]);
  };
  T['A foe\'s area says how each hit adds up'] = async () => {
    const c = mk({ armor: 2 }); c.u.HP = c.u.maxHP = 99; c.u.vig = 0; c.u.Def = 1; c.f.intReady = false; dice(c, 6);
    const from = c.G.log.length; c.q(face(6), ...Array(20).fill(0.72)); await X.foeAreaHit(c.f, [c.u], 5, { dmg: 1 }, 'The test'); const l = says(c, from).filter(x => /bonus/.test(x));
    return eq([99 - c.u.HP, l], [11, ['Flame 1d6 + 2 [6] = 8, damage bonus +5, Armor −2']]);
  };
  T['A counter-Strike says how it adds up'] = async () => {
    const c = mk({ F: 9 }); c.G.hide = false; c.G.clashRound = ''; const from = c.G.log.length, h = c.f.HP; c.q(face(2)); await X.clash(c.f, c.u, 3, 8, {});
    return eq([h - c.f.HP, says(c, from).filter(x => /bonus|Counter-Strike:/.test(x))], [8, ['Counter-Strike: 1d6 + 2 [2] = 4.', 'Damage bonus +4']]);
  };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
