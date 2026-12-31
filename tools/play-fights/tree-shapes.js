// The trees are each drawn in a shape of their own (hooks/tree_shapes.py): cuts that cross, rings, a
// road, currents, a point, a moon, a spiral, six swings, a rain of swords, an oak, a staircase, open hands, an eye... Every node is there, can be picked and learned, no words are cut, no two nodes
// overlap and the picture fits the page, on a wide screen, a laptop, a tablet and phones.
// Then the same pictures on the rules pages.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/tree-shapes.js /tmp/site [screenshot folder]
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
const TREES = { 'The Art of Cutting': ['Clean Line', 'Edge of Intent', 'All or Nothing', 'Through the Guard', 'Guard Means Nothing', 'Steady Grip'], 'Pankrash Circle Fighting': ['Planted Feet', 'Come and Try', 'Heavier Than It Looks'], 'Pilgrim Fist': ['Walking Staff', 'Heal on the Road', 'Pilgrim\'s Feet'] };
// Three trees are learned by tapping; the rest are only looked at.
// which picture each window gets, for those three and then the rest: w wide, t tall
const SIZES = [['wide', 2560, 1222, 'wwww'], ['laptop', 1440, 860, 'wwww'], ['tablet', 768, 1024, 'twtt'], ['phone', 390, 844, 'tttt'], ['small phone', 360, 700, 'tttt']];

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  let n = 0; const faults = [];
  await Promise.all(SIZES.map(async ([tag, width, height, kinds]) => {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: shots ? 2 : 1 }); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack)); p.on('response', r => { if (r.status() >= 400 && /tree/.test(r.url())) errs.push(tag + ': no ' + r.url()); });
    await p.goto(U + '/app/creator/'); await p.locator('.kc-step[data-v=trees]').click(); await p.evaluate(() => document.fonts.ready);
    const names = Object.keys(TREES).concat(await p.evaluate(() => KSBDCreator.D.trees.map(t => t.name)).then(a => a.filter(t => !TREES[t])));
    for (const t of names) {
      const where = tag + ', ' + t;
      await p.evaluate(t => {
        const K = KSBDCreator; K.S.tier = 3; K.S.xpEarned = 90; K.S.armour = 'None'; K.S.nodes = {}; K.S.nodes[t] = ['root']; K.render();
        const s = document.querySelector('#ksbd-creator select[data-act=view-select]'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true }));
      }, t);
      A.equal(await p.locator('.kc-map.shape').count(), 1, where + ': no picture');
      if (t !== 'Five Elements Internal Technique' && !(['Diamond Soul', 'Medicine Palm', 'Twenty Five Purities Path'].includes(t) && tag === 'tablet')) A.equal(await p.locator('.kc-map.shape.tall').count(), kinds[Math.min(names.indexOf(t), 3)] === 't' ? 1 : 0, where + ': the other picture');
      // learn a line of nodes by tapping them, as a player would
      for (const k of TREES[t] || []) {
        await p.evaluate(k => document.querySelector('.kc-map [data-v="' + k + '"]').scrollIntoView({ block: 'center' }), k);
        await p.locator('.kc-map button[data-v="' + k + '"]').click(t.startsWith('Pankrash') ? {} : { position: { x: 9, y: 9 } });  // not on an upgrade inside it
        A.equal(await p.locator('.kc-map button.sel').getAttribute('data-v'), k, where);
        await p.locator('.kc-msel:visible .kc-btn.primary').click().catch(async e => { throw Error(where + ', ' + k + ': ' + e.message +  + await p.locator('.kc-msel').allInnerTexts()); });
      }
      if (TREES[t]) A.deepEqual(await p.evaluate(t => KSBDCreator.S.nodes[t], t), ['root', ...TREES[t]], where);
      if (t.startsWith('Pankrash')) A.equal(await p.locator('.kc-map .wg.own:not([data-v=root])').count(), TREES[t].length, where + ': the learned wedges aren\'t lit');
      else if (TREES[t]) A(await p.locator('.kc-medges path.lit').count() >= TREES[t].length - 1, where + ': the learned path isn\'t lit');
      const bad = await p.evaluate(t => {
        const out = [], m = document.querySelector('.kc-map'), M = m.getBoundingClientRect(), T = KSBDCreator.D.trees.find(x => x.name === t), disc = m.classList.contains('disc');
        const all = [...m.querySelectorAll('.kc-mnode, .kc-mchip')], want = T.nodes.map(n => n.name).concat('root', 'cap');
        if (all.map(e => e.dataset.v).sort().join() !== want.sort().join()) out.push('not the tree\'s nodes');
        if (document.documentElement.scrollWidth > innerWidth) out.push('page wider than the window');
        const R = all.map(e => [e.dataset.v, e.getBoundingClientRect(), e]);
        R.forEach(([k, r, e], i) => {
          if (r.left < M.left - 1 || r.right > M.right + 1 || r.top < M.top || r.bottom > M.bottom) out.push('off the picture: ' + k);
          const w = document.createRange(); w.selectNodeContents(e.querySelector('b') || e); const q = w.getBoundingClientRect(), chips = e.classList.contains('kc-mnode') ? R.filter(x => !x[2].classList.contains('pill') && T.layout.chips[x[0]] && T.layout.chips[x[0]][4] === k) : [];
          const foot = Math.min(r.bottom, ...chips.map(x => x[1].top)) + .5;
          if (q.width && (q.left < r.left || q.right > r.right || q.bottom > foot || q.top < r.top - .5)) out.push('words spill: ' + k + ' ' + (q.bottom - foot).toFixed(1));
          // a label beside what it improves keeps off every name
          if (q.width && e.classList.contains('kc-mnode')) R.filter(x => x[2].classList.contains('pill')).forEach(([k2, s]) => { if (Math.min(q.right, s.right) - Math.max(q.left, s.left) > 2 && Math.min(q.bottom, s.bottom) - Math.max(q.top, s.top) > 2) out.push('the label ' + k2 + ' covers the name ' + k); });
          if (e.classList.contains('kc-mnode')) R.slice(i + 1).filter(x => x[2].classList.contains('kc-mnode')).forEach(([k2, s]) => {
            const over = disc ? (r.width + s.width) / 2 - Math.hypot(r.x + r.width / 2 - s.x - s.width / 2, r.y + r.height / 2 - s.y - s.height / 2) : Math.min(Math.min(r.right, s.right) - Math.max(r.left, s.left), Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top));
            if (over > 0) out.push('overlap: ' + k + ' and ' + k2);
          });
        });
        // no line runs behind a node it doesn't belong to
        const L = m.classList.contains('tall') ? T.tall : T.layout, at = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        if (!disc) L.edges.forEach(e => {
          at.setAttribute('d', e[4]); const hit = {}, len = at.getTotalLength();
          for (let i = 0; i < len; i += 4) { const q = at.getPointAtLength(i); for (const k in L.boxes) { const x = L.boxes[k]; if (k !== e[0] && k !== e[1] && q.x > x[0] + 1 && q.x < x[0] + x[2] - 1 && q.y > x[1] + 1 && q.y < x[1] + x[3] - 1) hit[k] = 1; } }
          Object.keys(hit).forEach(k => out.push('the line from ' + e[0] + ' to ' + e[1] + ' runs behind ' + k));
        });
        return out;
      }, t);
      bad.forEach(x => faults.push(where + ': ' + x)); n++;
      if (shots) { const css = await p.addStyleTag({ content: '.ka-top, .kc-mwrap .kc-msel { visibility: hidden }' }); await p.locator('.kc-map').screenshot({ path: path.join(shots, (tag + '-' + t).toLowerCase().replace(/[^a-z]+/g, '-') + '.png') }); await css.evaluate(e => e.remove()); }
    }
    // the picture changes when the window does
    if (tag === 'wide') { await p.setViewportSize({ width: 390, height: 844 }); await p.locator('.kc-map.shape.tall').waitFor(); await p.setViewportSize({ width, height }); await p.locator('.kc-map.shape:not(.tall)').waitFor(); }
    // the rules page: one picture showing, it fits, and tapping a node reads it out
    await p.goto(U + '/rules/styles/the-art-of-cutting/'); const map = p.locator('.ktree-map:visible'); A.equal(await map.count(), 1);
    await map.scrollIntoViewIfNeeded(); A(await map.evaluate(e => e.scrollWidth <= e.parentElement.clientWidth + 1 && e.querySelector('img').complete), tag);
    await map.locator('[href="#node-afterimage"]').click({ position: { x: 5, y: 5 } }); A.match(await p.locator(width >= 1220 ? '.kx-node.is-picked' : '.ktree-pop').innerText(), /leave a shade/); await p.keyboard.press('Escape');
    // beside the text, every other tree fits the window whole, and the two long ones slide to what's picked
    if (width >= 1220) for (const [s, node, long] of [['the-art-of-cutting', 'imperceptible', 0], ['krayu-mat-and-aguray-mat', 'six-wings', 0], ['pilgrim-fist', 'chorus', 1], ['twenty-five-purities-path', 'both-sides-of-the-glass', 1]]) {
      await p.goto(U + '/rules/styles/' + s + '/'); await p.evaluate(id => document.querySelector('.ktree-map--tall [href="#node-' + id + '"]').click(), node); await p.waitForTimeout(1500);
      const o = await p.evaluate(() => { const f = document.querySelector('.ktree-side .ktree-fit'), b = f.getBoundingClientRect(), n = f.querySelector('.ktree-map--tall .is-picked').getBoundingClientRect(), c = document.querySelector('.kx-node.is-picked').getBoundingClientRect(); return { long: f.scrollHeight > f.clientHeight + 4, seen: n.top >= b.top - 1 && n.bottom <= Math.min(b.bottom, innerHeight) + 1, card: c.top < innerHeight && c.bottom > 0, row: f.querySelectorAll('.ktree-map--tall .is-row').length > 0 }; });
      A.deepEqual(o, { long: !!long, seen: true, card: true, row: true }, tag + ' ' + s);
    }
    // Sword Law's page: on a computer the whole tree stays in view, and picking a node goes to its card; on a smaller screen it opens the popup
    await p.goto(U + '/rules/styles/sword-law/'); const law = p.locator('.ktree-map:visible'), node = law.locator('[href="#node-splitting-blow"]'); A.equal(await law.count(), 1); await law.scrollIntoViewIfNeeded();
    if (width >= 1220) {
      await node.click(); await p.waitForTimeout(900);
      const at = await p.evaluate(() => { const c = document.querySelector('.kx-node.is-picked'), r = c.getBoundingClientRect(), t = [...document.querySelectorAll('.ktree-map')].find(m => m.offsetWidth).getBoundingClientRect(); return { name: c.querySelector('h3').textContent, seen: r.top > 0 && r.bottom < innerHeight, tree: t.top > 0 && t.bottom <= innerHeight, beside: t.right < r.left, pop: !!document.querySelector('.ktree-pop:popover-open') }; });
      A.match(at.name, /Splitting Blow/); A.deepEqual([at.seen, at.tree, at.beside, at.pop], [true, true, true, false], tag + ' ' + JSON.stringify(at));
      // the tree needs no scrolling, the row being read glows, and a card lights up what it needs and opens
      const glow = c => p.evaluate(c => [...document.querySelectorAll('.ktree-glow [data-for].' + c)].map(x => x.dataset.for.replace('node-', '')).sort().join(), c), card = p.locator('.kx-node', { has: p.locator('#node-splitting-blow') });
      A.ok(await p.evaluate(() => { const m = document.querySelector('.ktree-side__map'); return m.scrollHeight <= m.clientHeight + 1 && document.documentElement.scrollWidth <= innerWidth; }), tag + ' the tree scrolls');
      A.equal(await glow('is-row'), 'blade-without-fear,cleaving-line,man-and-sword,no-hesitation,soaked-with-death,splitting-blow', tag);
      await card.hover(); A.deepEqual([await glow('is-near'), await glow('is-need'), await glow('is-open')], ['splitting-blow', 'blade-without-fear,the-law-does-not-move', 'break-the-answer,soaked-with-death'], tag);
      await card.locator('.kx-node__to').first().click(); await p.waitForTimeout(900); A.match(await p.locator('.kx-node.is-picked h3').innerText(), /The Law Does Not Move/i); A.match(p.url(), /#node-the-law-does-not-move$/);
      // the menu folds away and comes back, and the bar goes to the other styles
      const menu = p.locator('.md-sidebar--primary'); A.equal(await menu.isVisible(), false); await p.click('.kx-hop__menu'); A.equal(await menu.isVisible(), true); A.ok((await p.locator('.md-sidebar--primary .md-sidebar__scrollwrap').boundingBox()).height > 200, tag + ' menu height'); await p.click('.kx-hop__menu'); A.equal(await menu.isVisible(), false);
      await p.click('.kx-hop__all summary'); A.equal(await p.locator('.kx-hop__all nav a').count(), 25); await p.keyboard.press('Escape'); A.equal(await p.locator('.kx-hop__all nav').isVisible(), false);
      await p.click('.kx-hop__step >> nth=1'); A.match(p.url(), /pankrash-circle-fighting/);
    } else { await node.click(); A.match(await p.locator('.ktree-pop').innerText(), /wager counted twice/); await p.click('.ktree-pop .kx-node__to >> nth=0'); A.match(await p.locator('.ktree-pop').innerText(), /The Law Does Not Move/i); await p.keyboard.press('Escape'); }
    if (shots) for (const s of ['the-art-of-cutting', 'pankrash-circle-fighting', 'pilgrim-fist', 'empty-palms']) { await p.goto(U + '/rules/styles/' + s + '/'); const m = p.locator('.ktree-map:visible'); await m.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await m.screenshot({ path: path.join(shots, 'rules-' + tag.replace(' ', '-') + '-' + s.split('-').pop() + '.png') }); }
    await p.close();
  }));
  if (faults.length) console.error(faults.join('\n')); A.equal(faults.length, 0, faults.length + ' faults'); A.deepEqual(errs, []); console.log('ok: ' + n + ' pictures'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
