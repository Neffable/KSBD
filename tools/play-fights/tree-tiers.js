// Every upgrade that rides inside its technique's box says its own Tier, and
// the words fit their label: in the character builder (computer and phone) and
// in the rules pages' diagrams.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tree-tiers.js /tmp/site [screenshot folder]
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
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], url = 'http://localhost:' + srv.address().port;
  let total = 0;
  for (const [name, width, height] of [['computer', 1400, 900], ['phone', 390, 844]]) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    p.on('pageerror', e => errs.push(e.stack));
    await p.goto(url + '/app/creator/');
    await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Martial/ }).first().click();
    const trees = await p.evaluate(() => [...new Set([...document.querySelectorAll('#ksbd-creator select[data-act=view-select] option')].map(e => e.value))]);
    A(trees.length > 15, 'only ' + trees.length + ' trees found');
    const pick = t => p.evaluate(t => {
      const s = document.querySelector('#ksbd-creator select[data-act=view-select]');
      s.value = t; s.dispatchEvent(new Event('change', { bubbles: true }));
    }, t);
    let n = 0;
    for (const t of trees) {
      await pick(t);
      const chips = await p.evaluate(() => [...document.querySelectorAll('.kc-mchip')].map(e => {
        e.classList.add('own');  // a learned upgrade is in bold, so it's the widest
        const r = document.createRange(); r.selectNodeContents(e);
        const a = r.getBoundingClientRect(), c = e.getBoundingClientRect();
        return { t: e.textContent, over: Math.max(a.right - c.right, c.left - a.left, a.bottom - c.bottom, c.top - a.top) };
      }));
      n += chips.length;
      for (const c of chips) { A.match(c.t, /^\+ .+\u00a0·\u00a0(I|II|III|IV|V)$/, t); A(c.over <= 0, name + ', ' + t + ': "' + c.t + '" spills ' + c.over + 'px'); }
    }
    A(n > 10, 'only ' + n + ' upgrades found'); total += n; // just that it found some: the reshaped trees fold most of theirs in
    // the picked box doesn't cover its own upgrades
    await pick('The Shadow Arts');
    await p.locator('.kc-mnode[data-v="Moth Step"]').click({ position: { x: 9, y: 9 } });
    await p.evaluate(() => document.querySelector('.kc-mnode.sel').scrollIntoView({ block: 'center', inline: 'center' }));
    const top = await p.evaluate(() => { const r = [...document.querySelectorAll('.kc-mchip')].find(e => /Stolen Weight/.test(e.textContent)).getBoundingClientRect(); return document.elementFromPoint(r.left + 20, r.top + 8).textContent; });
    A.match(top, /^\+ Stolen Weight/, name + ': the picked box covers its upgrade');
    if (shots) {
      await pick('The Shadow Arts');
      A.equal(await p.locator('.kc-mchip', { hasText: 'Stolen Weight' }).textContent(), '+ Stolen Weight\u00a0·\u00a0III');
      await p.evaluate(() => { [...document.querySelectorAll('.kc-mchip')].find(e => /Stolen Weight/.test(e.textContent)).scrollIntoView({ block: 'center', inline: 'center' }); });
      await p.screenshot({ path: path.join(shots, 'tree-tiers-' + name + '.png') });
    }
    await p.close();
  }

  // the diagrams: a label's words stay inside the dashed box drawn just before them
  const p = await b.newPage(), dir = path.join(root, 'rules/tree-diagrams');
  for (const f of fs.readdirSync(dir)) {
    await p.setContent(fs.readFileSync(path.join(dir, f), 'utf8'));
    const bad = await p.evaluate(() => [...document.querySelectorAll('rect[stroke-dasharray="3 2"]')].flatMap(r => {
      const R = r.getBBox(), out = []; let text = '', e = r.nextElementSibling;
      for (; e && e.tagName === 'text' && (e.getAttribute('font-size') === '9' || e.classList.contains('pill')); e = e.nextElementSibling) {
        const T = e.getBBox(); text += ' ' + e.textContent;
        if (T.x + T.width > R.x + R.width || T.y + T.height > R.y + R.height + 1) out.push(e.textContent + ' spills');
      }
      return /\u00a0·\u00a0[IV]+$/.test(text) ? out : out.concat(text + ' has no Tier');
    }));
    A.deepEqual(bad, [], f);
  }
  A.deepEqual(errs, []);
  console.log('ok: ' + total + ' labels'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
