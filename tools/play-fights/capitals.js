// Text the builder cuts out of a rule ("Name: once a fight, ...") starts with a capital on its card.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/capitals.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.html': 'text/html' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  for (const url of ['/app/creator/', '/rules/creator/']) {
    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.stack)); await p.goto(U + url);
    // every field that is a rule or a description, wherever it sits in the data
    const data = await p.evaluate(() => { const out = [], look = (o, at) => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { const v = o[k]; if (/^(text|mechanicText|upgrade|mastery|item|theme|flame|faith|examples)$/.test(k) && typeof v === 'string') { if (/^[a-z]/.test(v)) out.push(at + '.' + k + ': ' + v); } else look(v, at + '.' + k); }); }; const D = Object.assign({}, KSBDCreator.D); delete D.icons; look(D, ''); return out; });
    A.deepEqual(data, [], url);
    // and what is drawn: every step, every tree, every box of it
    const seen = await p.evaluate(async () => {
      const K = KSBDCreator, out = new Set(); let n = 0;
      const look = w => document.querySelectorAll('#ksbd-creator p, #ksbd-creator .kc-feat > div:last-child, #ksbd-creator .kc-card-s, #ksbd-creator .kc-bh span').forEach(e => {
        const c = e.cloneNode(true); if (e.matches('.kc-feat > div')) { const h = c.querySelector('b'); if (h) h.remove(); }
        const t = c.textContent.trim(); if (t) n++; if (/^[a-z]/.test(t)) out.add(w + ' <' + e.className + '> ' + t.slice(0, 80)); });
      K.S.tier = 5; K.S.fated = true; K.normalize();
      for (const s of [...document.querySelectorAll('.kc-step')].map(x => x.dataset.v)) { K.S.tab = s; K.render(); look(s); }
      for (const o of K.D.origins) { K.S.origin = o.name; K.S.tab = 'origin'; K.normalize(); K.render(); look(o.name); }
      for (const d of K.D.disciplines) { K.S.path = d.path; K.S.discipline = d.name; K.S.tab = 'discipline'; K.normalize(); K.render(); look(d.name); }
      for (const view of ['list', 'map']) { K.S.treeView = view; K.S.tab = 'trees'; K.render();
        for (let i = 0, m = document.querySelectorAll('.kc-titem').length; i < m; i++) { document.querySelectorAll('.kc-titem')[i].click(); look('tree ' + i);
          const cap = document.querySelector('.kc-tview [data-v$="cap"]'); if (cap) { cap.dispatchEvent(new MouseEvent('click', { bubbles: true })); look('capstone ' + i); } } }
      return { out: [...out], n };
    });
    console.log(url, seen.n, 'texts'); A.deepEqual(seen.out, [], url + '\n' + seen.out.join('\n')); A.ok(seen.n > 500);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'capitals' + url.replace(/\//g, '-') + '.png') });
  }
  // a fighter saved before this shows a capital in a fight too
  const p = await (await b.newContext()).newPage(); p.on('pageerror', e => errs.push('/app/: ' + e.stack));
  await p.addInitScript(() => { const x = [{ name: 'The Nameless Technique', text: 'once a fight, a Strike made only for killing.' }];
    localStorage.setItem('ksbd-play-roster-v1', JSON.stringify({ old: { name: 'Old', tier: 5, path: 'Edge', disc: 'Cutter', form: 'Test', formText: 'your Bladed attacks', plan: { once: x }, alts: [{ form: 'Other', formText: 'when you', plan: { once: x } }], abil: [] } })); });
  await p.goto(U + '/app/'); await p.waitForFunction(() => window.KSBDPlay);
  A.deepEqual(await p.evaluate(() => { const h = KSBDPlay.heroes['c:old'], o = h.alts[0]; return [h.formText, h.plan.once[0].text, o.formText, o.plan.once[0].text].map(t => t.slice(0, 4)); }), ['Your', 'Once', 'When', 'Once']);
  A.deepEqual(errs, []); console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
