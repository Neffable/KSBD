// What a weapon's tags do in a fight (equipment.md#weapon-tags): Hooked, Pulling, Defensive, Chopping and Worn;
// the smallest wager first on a Strike's card; and foes that can't see a wager (Hidden Reserve).
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/weapon-tags.js /tmp/site
function tests({ K, X, mk }) {
  const T = {}, R = 'ksbd-play-roster-v1', eq = (a, b) => JSON.stringify(a) === JSON.stringify(b) || a;
  const sheet = (tags, off, more) => {
    localStorage[R] = JSON.stringify({ old: Object.assign({ name: 'Old', path: 'Breath', disc: 'Test', perks: 1, pathGuard: 1, silk: 1, races: 1, keyless: 1, tier: 2, Def: 8, HP: 30, guard: 3, edge: 4, hit: 1, F: 8, feintCost: 2, gear: 'Sword (Medium; ' + tags + '), no armour.', atags: ['Bladed'], form: '', abil: [], loadout: [], hands: 2, off }, more) });
    K.ui.setup.packs = {}; K.setup({ party: { 'c:old': 'me' }, enc: 'bridge', ask: false, speed: 0, tier: 0 }); K.bag.regear(); K.newGame();
    const g = K.state(); g.token = {}; const u = g.units.find(x => x.key === 'c:old'), f = g.units.find(x => x.side === 'foe' && x.kind !== 'mob'); g.turn = X.newTurnCtx(u, 2); g.waiting = null; g.busy = false;
    g.units.forEach(x => { if (x !== u) x.pos = 0; }); f.HP = f.maxHP = 99; f.pos = u.pos; u.F = 8; return { u, f, g };
  };
  const at = (c, n) => { const z = c.g.enc.Z.findIndex((_, i) => X.dist(c.u.pos, i) === n); c.f.pos = z; }, A = X.action, log = g => g.log.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');

  T['Hooked: Hook costs 2, and 3 when it is only Flexible'] = () => eq(['Hooked', 'Flexible', 'Hooked, Flexible'].map(t => { const c = sheet(t); return A('Hook').cost(c.u); }), [2, 3, 2]);
  T['Pulling: a melee one reaches Short, for attacks and for Pull'] = () => {
    const l = ['Pulling', 'Balanced'].map(t => { const c = sheet(t); at(c, 1); return [X.reachOf(c.u), A('Strike').avail(c.u, c.f), t === 'Pulling' ? A('Pull').avail(c.u, c.f) : '']; });
    return eq(l, [[1, '', ''], [0, 'out of reach', '']]);
  };
  T['Pulling: no reach without the weapon'] = () => { const c = sheet('Pulling'); X.setStatus(c.u, 'Disarmed', 9, c.f); const a = X.reachOf(c.u); X.clearStatus(c.u, 'Disarmed'); return eq([a, X.reachOf(c.u)], [0, 1]); };
  T['Defensive: Guard Up gives 3, and 2 without it'] = async () => {
    const l = []; for (const t of ['Defensive', 'Balanced']) { const c = sheet(t), d = X.defense(c.u); await A('Guard Up').run(c.u); l.push(X.defense(c.u) - d, /\+3 Defense until their next turn \(Defensive\)/.test(log(c.g))); } return eq(l, [3, true, 2, false]);
  };
  const PAIR = { k: 'weapon', name: 'Fan', size: 'Light', tags: ['Paired', 'Defensive'], kinds: [] };
  T['Defensive and Chopping from the other hand, only if it is Paired'] = () => eq([['Paired', 'Defensive'], ['Paired', 'Chopping'], ['Defensive', 'Chopping']].map(tags => { const c = sheet('Balanced', Object.assign({}, PAIR, { tags })); return [!!c.u.defensive, !!c.u.chopping]; }), [[true, false], [false, true], [false, false]]);
  // the same Strike with and without: 1 more damage, 2 less Defense
  const cut = async (chop, tags, gear) => {
    const c = sheet(tags || 'Chopping'), d = X.defense(c.u), hp = c.f.HP; c.f.armor = 0; c.f.intReady = false; c.g.waiting = { kind: 'act', u: c.u, resolve() {} }; K.ui.sel = c.f.id;
    X.rng.queue = [0.7, 0.3, 0.3, 0.3]; await X.exec('Strike', { wager: 6, chop }); X.rng.queue = []; return [hp - c.f.HP, d - X.defense(c.u), !!c.u.chopNow];
  };
  T['Chopping: +1 damage and Overextended, when asked for'] = async () => { const a = await cut(false), b = await cut(true), c = await cut(true, 'Balanced'); return eq([a[0] > 0, b[0] - a[0], a[1], b[1], c[0] - a[0], c[1], b[2]], [true, 1, 0, 2, 0, 0, false]); };
  T['Worn: switching to it is free, even after the free move; to anything else is not'] = async () => {
    const W = tags => ({ k: 'weapon', name: 'Claws', size: 'Light', tags, kinds: [] }), out = [];
    for (const t of [['Worn'], ['Piercing']]) { const c = sheet('Balanced', W(t)), s = A('Swap hands'); await s.run(c.u, c.f, { hold: 'none' }); c.g.turn.moved = true; const no = s.avail(c.u); c.g.turn.moved = false; await s.run(c.u, c.f, { hold: 'own' }); out.push([no, c.u.off.k, !!c.g.turn.moved]); }
    return eq(out, [['', 'weapon', false], ['uses your free move, already spent', 'weapon', true]]);
  };
  // the card: the least that will do, more once picked
  T['The card starts at the smallest wager, and an amount you pick stays'] = () => {
    const c = sheet('Chopping'); c.g.waiting = { kind: 'act', u: c.u, resolve() {} }; K.ui.screen = 'play'; K.ui.sel = c.f.id; c.f.guard = 4; X.render();
    const q = s => document.querySelector('#ksbd-play ' + s); q('[data-act="Strike"]').click(); const a = K.ui.pending.wager, box = !!q('[data-opt="chop"]'); q('.kp-wset [data-wset="7"]').click(); X.render(); const b = K.ui.pending.wager; K.ui.pending = null; X.render();
    return eq([a, box, b], [4, true, 7]);
  };
  // Hidden Reserve: a foe clashes only when its Flame can match all of theirs
  T['Hidden Reserve: a foe that can not match all your Flame keeps its own'] = async () => {
    const out = [];
    for (const [F, tag] of [[3, 1], [9, 1], [3, 0]]) {
      let n = 0; for (let i = 0; i < 12; i++) { const c = sheet('Balanced', null, { abil: tag ? ['Hidden Reserve'] : [], disc: 'Duellist' }); if (tag && !X.gtag(c.u, 'hiddenWager')) return 'no hidden wager'; c.u.F = 8; c.f.F = F; c.f.intReady = true; c.f.HP = 99; await X.strike(c.u, c.f, 8, {}); if (/wins the clash|clash/i.test(log(c.g))) n++; }
      out.push(n > 0);
    }
    return eq(out, [false, true, false]);
  };
  return T;
}
require('./bench.js')(tests, process.argv[2] || '/tmp/site', process.argv[3]);
