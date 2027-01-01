// The arena's floors (FLOORS in docs/assets/play-arena.js), as drawn and with every shift: each has room, clear starts
// the same distance apart, no hazard anybody must cross, and two ways between the sides, so no one hex can block it.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/floors.js /tmp/site    (V=1 prints every floor)
const { chromium } = require('playwright'), A = require('assert').strict, http = require('http'), fs = require('fs'), path = require('path'), root = process.argv[2];
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.route(u => !/localhost/.test(u.host), r => r.abort());
  await p.goto('http://localhost:' + srv.address().port + '/app/');
  const all = await p.evaluate(() => KSBDPlay.campaigns.arena.floors.map((f, i) => ({ name: f.name, words: f.shifts.map(s => s[0]), starts: f.starts, maps: [0, ...f.shifts.keys()].map((_, n) => n).map(n => KSBDPlay.campaigns.arena.floor(i, n)) })));
  await b.close(); srv.close();
  const bad = []; let looked = 0;
  A.equal(all.length, 13);
  all.forEach(f => {
    A.equal(f.maps.length, f.words.length + 1); A.ok(f.words.length >= 5, f.name + ': a round of five battles needs five shifts');
    const seen = new Set(f.maps.map(m => JSON.stringify([m.zones, m.cut]))); if (seen.size !== f.maps.length) bad.push(f.name + ': two shifts come to the same floor');
    f.maps.forEach((m, n) => {
      looked++;
      const say = s => bad.push(f.name + ', ' + (n ? f.words[n - 1] : 'as drawn') + ': ' + s), at = {}; m.zones.forEach(z => { at[z.h] = z; });
      const cut = new Set((m.cut || []).flatMap(c => [c.join(), c[1] + ',' + c[0]])), hz = z => (z.feats || []).some(q => q.type === 'hazard'), rough = z => (z.feats || []).some(q => q.type === 'difficult');
      const near = z => { const [c, r] = z.h, o = r % 2 ? 0 : -1; return [[c - 1, r], [c + 1, r], [c + o, r - 1], [c + o + 1, r - 1], [c + o, r + 1], [c + o + 1, r + 1]].map(q => at[q]).filter(q => q && !cut.has(z.id + ',' + q.id)); };
      const walk = (from, no) => { const d = { [from.id]: 0 }, q = [from]; while (q.length) { const z = q.shift(); near(z).forEach(x => { if (d[x.id] === undefined && !no(x)) { d[x.id] = d[z.id] + 1; q.push(x); } }); } return d; };
      const by = id => m.zones.find(z => z.id === id), P = m.pcs.map(by), Q = m.foes.map(by), safe = m.zones.filter(z => !hz(z));
      if (new Set(m.pcs.concat(m.foes)).size < P.length + Q.length || P.length < 4 || Q.length < 4) say('starts: ' + m.pcs + ' / ' + m.foes);
      P.concat(Q).forEach(z => { if (hz(z) || rough(z)) say('a start is in ' + z.name); });
      const gaps = P.map(z => { const d = walk(z, () => false); return Q.map(q => d[q.id]); }), mean = gaps.flat().reduce((a, c) => a + c) / 16;
      if (gaps[0][0] < 4 || gaps[0][0] > 5) say('the first two are ' + gaps[0][0] + ' apart');
      const shot = Math.min(...P.map(z => { const d = walk(z, () => false); return Math.min(...Q.map(q => d[q.id])); }));
      const foot = Math.min(...P.map(z => { const d = walk(z, hz); return Math.min(...Q.map(q => d[q.id] === undefined ? 99 : d[q.id])); }));
      const open = walk(P[0], hz), lost = safe.filter(z => open[z.id] === undefined); if (lost.length) say('cut off: ' + lost.map(z => z.name));
      safe.forEach(x => { const ok = P.some(a => { if (a === x) return false; const d = walk(a, z => hz(z) || z === x); return Q.some(q => d[q.id] !== undefined); }); if (!ok) say('only one way, through ' + x.name); });
      if (safe.length < 19) say('only ' + safe.length + ' safe hexes');
      if (foot - shot > 1) say('shooters are ' + shot + ' apart, but walkers ' + foot);
      if (process.env.V) console.log(f.name.padEnd(22), n, 'safe', safe.length, 'apart', shot, 'on foot', foot, 'first', gaps[0][0], 'mean', mean.toFixed(1), 'cover', safe.filter(z => (z.feats || []).some(q => q.type === 'cover')).length, 'rough', safe.filter(rough).length, n ? f.words[n - 1] : '');
      if (foot < 2 || foot > 5) say(foot + ' apart');
    });
  });
  console.log(bad.join('\n') || 'ok: ' + all.length + ' floors, ' + looked + ' ways'); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
