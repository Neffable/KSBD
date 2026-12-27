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
  // the foe misses the Duellist: how much HP the answer cost it
  const missed = async (c, f, w) => { f = f || c.f; const h = f.HP; await foeTurn(c, f, async () => { f.F = 6; c.G.clashRound = c.G.round + ':' + c.u.id; c.q(0, ...Array(30).fill(0.72)); await X.strike(f, c.u, w || 3, {}); }); return h - f.HP; };

  T['Challenge: asked who, and +1 Defense against that foe only'] = async () => { const c = duel({ two: 1 }), d = [X.defense(c.u, c.f), X.defense(c.u, c.g), X.defense(c.u)]; const asked = await start(c, [c.g.name]); return eq([asked, X.defense(c.u, c.f) - d[0], X.defense(c.u, c.g) - d[1], X.defense(c.u) - d[2]], [['Challenge'], 0, 1, 0]); };
  T['Challenge: one foe needs no question, and the computer picks the biggest'] = async () => { const a = duel({}), asked = await start(a, ['x']); const b = duel({ two: 1 }); b.g.kind = 'elite'; await start(b); return eq([asked, X.challenged(a.u, a.f), b.u.duel], [[], true, [b.g.id]]); };
  T['Challenge: nobody else has it'] = async () => { const c = duel({ disc: 'Cutter' }); await X.gBefore(c.G.token); return !c.u.duel && !c.has('Challenges'); };
  T['Challenge: named before the first round'] = async () => { const c = duel({}); await X.gBefore(c.G.token); return X.challenged(c.u, c.f) && c.has('Challenges'); };
  T['Riposte: a miss is answered, once a round, without the interrupt'] = async () => { const c = duel({ F: 9 }); await start(c); c.u.intReady = true; const a = await missed(c), left = c.u.intReady; c.u.F = 9; const b = await missed(c); c.u.roundFlags = {}; const d = await missed(c); return eq([a > 0, left, b, d > 0], [true, true, 0, true]); };
  T['Riposte: needs Halo 3, the challenged foe, its Guard in Flame, and reach'] = async () => {
    const f = async (o, fn) => { const c = duel(Object.assign({ F: 9 }, o)); await start(c); if (fn) fn(c); return await missed(c) > 0; };
    return eq([await f({}), await f({ halo: 2 }), await f({}, c => { c.u.duel = []; }), await f({ F: 2 }), await f({ at: 1 }, c => { c.f.reach = 1; })], [true, false, false, false, false]);
  };
  T['Riposte: a hit is not answered'] = async () => { const c = duel({ F: 9 }); await start(c); const h = c.f.HP; c.hit(); await c.foeStrike(3); return h === c.f.HP && !c.u.roundFlags.riposte; };
  T['Riposte: the player picks the wager, and can keep it for later'] = async () => { const c = duel({ F: 6 }); await start(c); let a = answers(c, ['Let it go', 'Wager 3']); const x = await missed(c), F0 = c.u.F, y = await missed(c); const asked = a.stop(); return eq([x, F0, y > 0, c.u.F, asked], [0, 6, true, 3, ['Riposte', 'Riposte']]); };
  T['Riposte: a gambit that misses, and an area'] = async () => { const a = duel({ F: 9 }); await start(a); const h = a.f.HP; await foeTurn(a, a.f, async () => { a.q(0, ...Array(30).fill(0.72)); await X.gambit(a.f, a.u, 1, 'Shove', async () => {}, {}); }); const b = duel({ F: 9 }); await start(b); const g = b.f.HP; await foeTurn(b, b.f, async () => { b.q(0, ...Array(30).fill(0.72)); await X.foeAreaHit(b.f, [b.u], 0, { dmg: 1 }, 'The burst'); }); return eq([h > a.f.HP, g > b.f.HP], [true, true]); };
  T['Riposte: after a Parry turns the hit into a miss'] = async () => { const c = duel({ F: 9, abil: ['Parry'] }); await start(c); c.u.intReady = true; const tot = 15 + c.f.hit; c.u.Def += tot - X.defense(c.u, c.f); const h = c.f.HP; c.hit(); await c.foeStrike(4); return c.has('Parry') && h > c.f.HP; };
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
