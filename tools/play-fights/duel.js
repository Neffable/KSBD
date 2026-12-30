// The Duellist's Challenge, Riposte, Next Challenger and Footwork's mastery.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/duel.js /tmp/site
// everything in tests() runs in the page; bench.js has mk() and the rest
function tests({ K, X, mk }) {
  const T = {}, eq = (got, want) => JSON.stringify(got) === JSON.stringify(want) || got;
  const NC = { A: 'You can move one band toward the new foe at once', B: 'Your first attack against the new foe gets +1 boon', M: 'You Challenge two foes at the start of a fight' };
  const FOLLOW = 'Once a round, when your challenged foe moves, you can move one band too';
  const duel = o => { o = Object.assign({ disc: 'Duellist', F: 6 }, o); const c = mk(Object.assign({}, o, o.nc === undefined ? {} : { abil: ['Next Challenger'], tal: { 'Next Challenger': o.nc.split('').map(k => NC[k]) } })); c.u.halo = o.halo === undefined ? 3 : o.halo; return c; };
  const start = async (c, picks) => { const ask = answers(c, picks || []); await X.duelStart(c.u, !!picks, c.G.token); return ask.stop(); };
  // plays the hero as a person would: answers each question with the next pick (a label, or the start of one)
  const answers = (c, picks) => {
    const ui = K.ui, asked = []; let on = true;
    c.u.ctrl = picks.length ? 'me' : 'ai'; ui.setup.ask = picks.length > 0;
    (async () => { while (on) { await new Promise(r => setTimeout(r, 2)); const m = on && ui.modal; if (!m) continue; const p = picks.shift(); asked.push(m.title); const o = m.opts.find(x => x.label.startsWith(p)) || m.opts[m.opts.length - 1]; m.resolve(o.v); } })();
    return { asked, stop: () => { on = false; ui.setup.ask = false; return asked; } };
  };
  const foeTurn = async (c, f, fn) => { const was = c.G.turn; c.G.turn = X.newTurnCtx(f, 2); await fn(); c.G.turn = was; };
  // the foe Strikes the Duellist and hits or misses: how much HP the answer cost it
  const struck = async (c, d, f, w) => { f = f || c.f; const h = f.HP; await foeTurn(c, f, async () => { f.F = 6; c.G.clashRound = c.G.round + ':' + c.u.id; c.q(d, ...Array(30).fill(0.72)); await X.strike(f, c.u, w || 3, {}); }); return h - f.HP; };
  const missed = (c, f) => struck(c, 0, f), bonus = c => Math.max(1, c.u.edge - c.f.armor);

  T['Challenge: asked who, and +1 Defense against that foe only'] = async () => { const c = duel({ two: 1 }), d = [X.defense(c.u, c.f), X.defense(c.u, c.g), X.defense(c.u)]; const asked = await start(c, [c.g.name]); return eq([asked, X.defense(c.u, c.f) - d[0], X.defense(c.u, c.g) - d[1], X.defense(c.u) - d[2]], [['Challenge'], 0, 1, 0]); };
  T['Challenge: one foe needs no question, and the computer picks the biggest'] = async () => { const a = duel({}), asked = await start(a, ['x']); const b = duel({ two: 1 }); b.g.kind = 'elite'; await start(b); return eq([asked, X.challenged(a.u, a.f), b.u.duel], [[], true, [b.g.id]]); };
  T['Challenge: nobody else has it'] = async () => { const c = duel({ disc: 'Cutter' }); await X.gBefore(c.G.token); return !c.u.duel && !c.has('Challenges'); };
  T['Challenge: named before the first round'] = async () => { const c = duel({}); await X.gBefore(c.G.token); return X.challenged(c.u, c.f) && c.has('Challenges'); };
  T['Challenge: +1 damage on Strikes against that foe only'] = async () => { const f = async (named, press) => { const c = duel({ two: 1, F: 9 }); c.u.duel = named(c); const h = c.f.HP; c.hit(); if (press) await X.press(c.u, c.f); else await X.strike(c.u, c.f, 3, {}); return h - c.f.HP; }; const none = await f(() => []); return eq([none > 0, await f(c => [c.f.id]) - none, await f(c => [c.g.id]) - none, await f(c => [c.f.id], 1)], [true, 1, 0, 0]); };
  T['Riposte: a miss or a hit costs the foe the damage bonus, less its Armor'] = async () => { const f = async (d, arm) => { const c = duel({ F: 5 }); await start(c); c.f.armor = arm; c.u.intReady = true; const x = await struck(c, d); return [x - bonus(c), c.u.F, c.u.intReady, c.has('Ripostes')]; }; const want = [0, 5, true, true]; const hit = await f(0.72, 0); return eq([await f(0, 0), [hit[0], hit[2], hit[3]], await f(0, 1), await f(0, 9)], [want, [0, true, true], want, want]); };
  T['Riposte: once a round, and never asked about'] = async () => { const c = duel({ F: 6 }); await start(c); const a = answers(c, ['x']), x = await missed(c), y = await missed(c); c.u.roundFlags = {}; const z = await missed(c); return eq([x > 0, y, z > 0, a.stop()], [true, 0, true, []]); };
  T['Riposte: needs Halo 3, the challenged foe and reach, and no Flame'] = async () => {
    const f = async (o, fn) => { const c = duel(Object.assign({ F: 9 }, o)); await start(c); if (fn) fn(c); return await missed(c) > 0; };
    return eq([await f({}), await f({ halo: 2 }), await f({}, c => { c.u.duel = []; }), await f({ F: 0 }), await f({ at: 1 }, c => { c.f.reach = 1; })], [true, false, false, true, false]);
  };
  T['Riposte: an area that deals damage, but no Press, gambit or shout'] = async () => {
    const f = async (d, fn) => { const c = duel({ F: 9 }); await start(c); c.f.F = 6; const h = c.f.HP; await foeTurn(c, c.f, async () => { c.q(d, ...Array(30).fill(0.72)); await fn(c); }); return [h - c.f.HP, bonus(c)]; };
    const press = c => X.press(c.f, c.u), gam = c => X.gambit(c.f, c.u, 1, 'Shove', async () => {}, {}), area = c => X.foeAreaHit(c.f, [c.u], 3, { dmg: 1 }, 'The burst').then(() => X.duelDue()), daze = c => X.foeAreaHit(c.f, [c.u], 3, { st: ['Dazed'] }, 'The shout').then(() => X.duelDue());
    const none = []; for (const [d, fn] of [[0.72, press], [0, gam], [0.72, gam], [0, daze], [0.72, daze]]) none.push((await f(d, fn))[0]);
    const hits = [await f(0, area), await f(0.72, area)];
    return eq([none, hits.map(x => x[0] - x[1])], [[0, 0, 0, 0, 0], [0, 0]]);
  };
  T['Riposte: after a clash that cancels the Strike'] = async () => { const c = duel({ F: 9 }); await start(c); const h = c.f.HP; await foeTurn(c, c.f, async () => { c.f.F = 6; c.u.intReady = true; const a = answers(c, ['Clash', 'Wager 3']); c.hit(); await X.strike(c.f, c.u, 3, {}); a.stop(); }); return c.has('Clash of wills') && c.has('Ripostes') && h > c.f.HP || c.G.log.map(l => l.html); };
  T['Riposte: a Duellist the hit puts down gives none'] = async () => { const c = duel({ F: 1 }); await start(c); c.u.HP = 1; c.u.vig = 0; c.u.once.scar = true; return eq([await struck(c, 0.72), c.has('Ripostes')], [0, false]); };
  T['Riposte: a Press before the Strike does not use it up'] = async () => { const c = duel({ F: 9 }); await start(c); const h = c.f.HP; await foeTurn(c, c.f, () => X.press(c.f, c.u)); const p = h - c.f.HP; return eq([p, await missed(c) - bonus(c)], [0, 0]); };
  T['Riposte: a saved character shows the new wording'] = async () => {
    const f = old => { const c = duel({}), key = 'ksbd-play-roster-v1', all = JSON.parse(localStorage.getItem(key)); all.a.halo3 = 'Riposte: ' + old; localStorage.setItem(key, JSON.stringify(all)); K.newGame(); c.G.token = {}; return K.heroes['c:a'].halo3; };
    const now = 'Riposte: Once a round, when your challenged foe Strikes you from within your reach, hit or miss, it takes damage equal to your damage bonus, minus its Armor (at least 1). You don\'t roll, and it costs no Flame and no interrupt.';
    return eq([f('Once a round, when your challenged foe misses you, Strike it (no interrupt used).'), f('Once a round, when your challenged foe attacks you from within your reach, hit or miss, it takes damage equal to your damage bonus, minus its Armor (at least 1). You don\'t roll, and it costs no Flame and no interrupt.'), f(now.slice(9))], [now, now, now]);
  };
  T['No Next Challenger: the Challenge ends with the foe'] = async () => { const c = duel({ two: 1 }); await start(c); X.defeat(X.challenged(c.u, c.f) ? c.f : c.g, c.u); await X.duelDue(); return eq(c.u.duel, []); };
  T['Next Challenger: another at once, whoever dropped the first'] = async () => { const c = duel({ nc: '', two: 1 }); await start(c); const a = X.challenged(c.u, c.f) ? c.f : c.g, b = a === c.f ? c.g : c.f; X.defeat(a, null); await X.duelDue(); return eq(c.u.duel, [b.id]); };
  T['Next Challenger: inside the blow that drops it'] = async () => { const c = duel({ nc: '', two: 1, F: 9 }); await start(c); const a = X.challenged(c.u, c.f) ? c.f : c.g, b = a === c.f ? c.g : c.f; a.HP = 1; c.hit(); await X.strike(c.u, a, 5, {}); return eq(c.u.duel, [b.id]); };
  T['Next Challenger, Talent A: a band toward the new foe, no action or free move'] = async () => { const c = duel({ nc: 'A', two: 1, at2: 2 }); c.g.name = 'Far'; c.u.duel = [c.f.id]; const acts = c.G.turn.acts; X.defeat(c.f, c.u); const a = answers(c, ['Move']); await X.duelDue(); return eq([a.stop(), X.band(c.u, c.g), c.G.turn.acts === acts, !!c.G.turn.moved], [['Next Challenger'], 1, true, false]); };
  T['Next Challenger, Talent B: a boon on the first attack only'] = async () => { const c = duel({ nc: 'B', two: 1, F: 9 }), n = () => X.boons(c.u, c.g, 'strike', { preview: true }).net; c.u.duel = [c.f.id]; const z = n(); X.defeat(c.f, c.u); await X.duelDue(); const a = n() - z; c.hit(); await X.strike(c.u, c.g, 3, {}); return eq([a, n() - z], [1, 0]); };
  T['Next Challenger, mastered: two at the start'] = async () => { const c = duel({ nc: 'M', two: 1 }); await start(c); return eq([c.u.duel.length, X.challenged(c.u, c.f), X.challenged(c.u, c.g)], [2, true, true]); };
  T["Footwork's mastery: one band when the challenged foe moves, once a round"] = async () => {
    const f = async (named, picks) => { const c = duel({ abil: ['Footwork'], tal: { Footwork: [FOLLOW] } }); if (named) await start(c); const home = c.f.pos, to = c.Z[home].links[0]; const a = answers(c, picks || []); await foeTurn(c, c.f, async () => { await X.stepUnit(c.f, { to }, 'move', true); }); const at = X.band(c.u, c.f); await foeTurn(c, c.f, async () => { await X.stepUnit(c.f, { to: home }, 'move', true); }); return [at, X.band(c.u, c.f), a.stop().length]; };
    return eq([await f(true), await f(false), await f(true, ['Stay', 'Stay'])], [[0, 1, 0], [1, 0, 0], [1, 0, 2]]);
  };
  T['The foe shows who Challenged it'] = async () => { const c = duel({}); await start(c); X.render(); return /Challenged/.test([...document.querySelectorAll('.kp-st')].map(e => e.textContent).join()); };
  return T;
}
require('./bench.js')(tests, process.argv[2], process.argv[3]);
