// Ethan, 1 January 2027: no "How it opens" line on any tree, and no armour line on a style with no limit.
// Each capstone still says what it needs, and no step of the builder starts with a wall of text.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tree-opens.js /tmp/site [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [name, width, height] of [['computer', 1700, 950], ['phone', 390, 844]]) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto('http://localhost:' + srv.address().port + '/app/creator/'); await p.waitForFunction(() => window.KSBDCreator && document.querySelector('#ksbd-creator .kc-step'));
    const r = await p.evaluate(() => {
      const K = KSBDCreator, R = document.querySelector('#ksbd-creator'), out = { bad: [], long: [] };
      K.S.tab = 'trees'; K.S.tier = 5; K.render();
      const names = [...document.querySelectorAll('.kc-titem')].map(x => x.querySelector('span').textContent).filter(n => n !== K.D.meet.name); // Where Styles Meet isn't a tree
      out.trees = names.length;
      for (const view of ['map', 'list']) for (const t of names) {
        K.S.treeView = view; K.view(t); K.render();
        if (/How it opens|any armour/i.test(R.textContent)) out.bad.push(t);
        const tr = K.D.trees.find(x => x.name === t), line = [...R.querySelectorAll('.kc-needs')].some(x => /^Armour/.test(x.textContent));
        if (line !== ['None', 'Light'].includes(tr.armour)) out.bad.push('armour line: ' + t);
        if (!K.nodeGate(t, 'cap')) out.bad.push('the capstone does not say what it needs: ' + t);
      }
      K.S.treeView = 'map'; K.view('Fierce Horse Soul'); K.render();
      for (const s of [...R.querySelectorAll('.kc-step')].map(x => x.dataset.v)) {
        K.S.tab = s; K.render();
        R.querySelectorAll('.kc-panel .kc-hint, .kc-panel > p').forEach(e => { if (e.offsetParent && e.textContent.length > 300) out.long.push([s, e.textContent.length, e.textContent.slice(0, 60)]); });
      }
      K.S.tab = 'trees'; K.render(); return out;
    });
    console.log(name, r.trees, 'trees; long paragraphs:', JSON.stringify(r.long));
    A.deepEqual(r.bad, []); A.deepEqual(r.long.filter(x => x[0] === 'trees'), []);
    if (shots) { await p.screenshot({ path: path.join(shots, 'martial-' + name + '.png') }); await p.locator('.kc-how summary').click(); await p.screenshot({ path: path.join(shots, 'martial-open-' + name + '.png') }); }
    await p.close();
  }
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
