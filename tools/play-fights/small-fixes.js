// Small things players tripped over (found in a check of the whole app, January 2027): the log says that
// a won clash means no roll to hit; and friends online see how rare each thing the party found is.
// usage: mkdocs build -q -d /tmp/site && node tools/play-fights/small-fixes.js /tmp/site
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert'), R = process.argv[2];
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errs = []; p.setDefaultTimeout(15000);
  p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'off'); });
  await p.goto('http://localhost:' + srv.address().port + '/app/');
  const turn = () => p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.key === 'cutter')); return w && w.kind === 'act' && !g.busy; });
  await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'ai' }, enc: 'bridge', ask: true, speed: 0, hideFoes: false })); await turn();

  // the clash, lost by whoever answered
  const said = await p.evaluate(async () => { const g = KSBDPlay.state(), u = g.waiting.u, f = g.units.find(x => x.side === 'foe' && x.kind !== 'mob'); u.F = 8; f.F = 2; await KSBDPlay._t.clash(u, f, 8, 2, {}); return g.log.slice(-9).map(l => l.html.replace(/<[^>]+>/g, '')).join('\n'); });
  A.match(said, /wins the clash 8 to 2, so the Strike lands with no roll to hit/);

  // what a friend is sent, and what their screen makes of it
  const html = await p.evaluate(() => { const B = KSBDPlay.bag, c = KSBDPlay.campaigns; return c.bagHtml(['Knife (weapon)', 'Gun <b>', 'A letter', 'x'], false, [1, 4, -1, 'constructor']); });
  A.match(html, /kpr-1"><b class="kpr-name">Knife[\s\S]*Uncommon/); A.match(html, /kpr-4[\s\S]*Gun &lt;b&gt;[\s\S]*Legendary/); A.match(html, /<li>A letter<\/li><li>x<\/li>/);
  A.deepEqual(errs, []); console.log('small fixes: all right'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
