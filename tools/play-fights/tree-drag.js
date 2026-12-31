// The tree map in the character builder: dragging an empty part moves around it,
// and picking a node leaves it where it was.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tree-drag.js /tmp/site [screenshot folder]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  // Playwright hides scroll bars unless told not to; the test needs them
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ignoreDefaultArgs: ['--hide-scrollbars'] }), errs = [];
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on('pageerror', e => errs.push(e.stack));
  await p.goto('http://localhost:' + srv.address().port + '/app/creator/');
  await p.locator('#ksbd-creator [data-act=template]').first().click();
  await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Martial/ }).first().click();
  // a tree bigger than its box. Trees with a picture are always shown whole (tree-shapes.js), so this
  // is what one would look like without: a new tree, before it has a picture
  await p.evaluate(() => { const t = KSBDCreator.D.trees.find(t => t.name === 'Sword Law'); t.tall = null; t.layout.h = 1600; const s = document.querySelector('#ksbd-creator select[data-act=view-select]'); s.value = 'Sword Law'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const at = () => p.evaluate(() => { const m = document.querySelector('.kc-map'); return [m.scrollLeft, m.scrollTop]; });
  const set = (x, y) => p.evaluate(([x, y]) => { const m = document.querySelector('.kc-map'); m.scrollLeft = x; m.scrollTop = y; }, [x, y]);
  // a point in view that is (or isn't) on a node
  const point = node => p.evaluate(node => {
    const m = document.querySelector('.kc-map'), r = m.getBoundingClientRect();
    for (let y = r.top + 150; y < Math.min(r.top + m.clientHeight, innerHeight) - 20; y += 7) for (let x = r.left + 150; x < r.left + m.clientWidth - 20; x += 7) {
      const e = document.elementFromPoint(x, y);
      if (e && m.contains(e) && !!e.closest('.kc-mnode') === node && !e.closest('.kc-mchip')) return [x, y];
    }
  }, node);
  const drag = async ([x, y], dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 5 }); };
  await p.locator('.kc-map').scrollIntoViewIfNeeded();
  await p.evaluate(() => document.querySelector('.kc-map').scrollIntoView({ block: 'center' }));
  A(await p.locator('.kc-map.pan').count(), 'this tree should be bigger than its box');

  await set(60, 60); const from = await at();
  await drag(await point(false), -50, -40);
  A.deepEqual(await at(), [from[0] + 50, from[1] + 40]);
  A(await p.locator('.kc-map.panning').count()); if (shots) await p.screenshot({ path: path.join(shots, 'tree-drag.png') });
  await p.mouse.up(); const left = await at();
  await p.mouse.move(300, 300); A.deepEqual(await at(), left, 'letting go ends the drag');
  A.equal(await p.locator('.kc-map.panning').count(), 0);
  // the drag carries on outside the map
  await set(60, 60); const q = await point(false); await drag(q, 0, -q[1] + 2); A((await at())[1] > 60); await p.mouse.up();

  // picking a node doesn't move the tree, and dragging from one doesn't either
  await set(60, 60); const spot = await at(), n = await point(true);
  await p.mouse.click(...n); A.deepEqual(await at(), spot, 'the tree jumped when a node was picked');
  await drag(n, -50, -40); await p.mouse.up(); A.deepEqual(await at(), spot);

  // the scroll bar still works as a scroll bar
  const bar = await p.evaluate(() => { const m = document.querySelector('.kc-map'), r = m.getBoundingClientRect(); return m.offsetWidth - m.clientWidth > 4 ? [r.right - 5, r.top + 100] : null; });
  A(bar, 'no scroll bar to test'); await p.mouse.move(...bar); await p.mouse.down(); A.equal(await p.locator('.kc-map.panning').count(), 0); await p.mouse.up();

  // Fit to screen has nothing to drag
  await p.locator('#ksbd-creator [data-act=mapfit]').click(); A.equal(await p.locator('.kc-map.pan').count(), 0);
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
