// The character builder inside the app: opened from the title screen, it makes a
// character that is then ready to fight, without leaving /app/.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/creator.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const root = process.argv[2], shots = process.argv[3];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s);
}).listen(0);

(async () => {
  const U = 'http://localhost:' + srv.address().port, b = await chromium.launch(), errs = [];
  const run = async (tag, opts) => {
    const c = await b.newContext(opts), p = await c.newPage();
    p.on('pageerror', e => errs.push(tag + ': ' + e.stack));
    p.on('response', r => { if (r.url().startsWith(U) && r.status() >= 400) errs.push(tag + ': ' + r.status() + ' ' + r.url()); });
    const shot = n => shots ? p.screenshot({ path: path.join(shots, n + '-' + tag + '.png') }) : null;
    await p.goto(U + '/app/'); await p.waitForTimeout(800); await shot('title');
    A(await p.evaluate(() => document.querySelector('.kg-tbody').getBoundingClientRect().top <= document.querySelector('.kg-item').getBoundingClientRect().top), 'the menu is cut off at the top');
    // the last line of the title screen can still be reached
    A(await p.evaluate(() => { const t = document.querySelector('.kg-tbody'); t.scrollTop = 1e5; return document.querySelector('.kg-credit').getBoundingClientRect().bottom <= innerHeight + 1; }));
    await p.locator('.kg-item', { hasText: 'Character builder' }).click();
    await p.waitForURL(U + '/app/creator/');
    A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the builder is wider than the screen');
    A(await p.evaluate(() => [...document.querySelectorAll('.kc-step')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; })), 'a step is off the screen');
    await shot('builder');
    await p.locator('#ksbd-creator [data-act=template]').first().click();
    await p.locator('#ksbd-creator [data-act=tab][data-v=origin], #ksbd-creator .kc-step').first().click();
    const field = p.locator('#ksbd-creator [data-k=name]');
    await field.first().fill('Ama Vantablack'); await field.first().blur();
    await p.locator('#ksbd-creator [data-act=tab]', { hasText: /Trees/ }).first().click(); await shot('trees');
    // its links and share link lead to the rules pages
    const steps = p.locator('#ksbd-creator .kc-step');
    for (let i = 0; i < await steps.count(); i++) {
      await steps.nth(i).click();
      const bad = await p.evaluate(async () => { const o = []; for (const a of document.querySelectorAll('#ksbd-creator a[href], .ka-top a')) if (!(await fetch(a.href)).ok) o.push(a.href); return o; });
      A.deepEqual(bad, []);
    }
    await p.locator('.ka-top a').click(); await p.waitForURL(U + '/app/');
    await p.locator('[data-game=new]').click(); await p.locator('[data-game=tab][data-k=party]').click();
    A.match(await p.locator('.kp-setup').innerText(), /Ama Vantablack/);
    A(await p.locator('.kp-setup a[href="creator/"]').count(), 'the party screen links to the builder in the app');
    await c.close();
  };
  await run('phone', { ...devices['iPhone 13'], defaultBrowserType: undefined });
  await run('sideways', { ...devices['iPhone 13 landscape'], defaultBrowserType: undefined });
  await run('desktop', { viewport: { width: 1440, height: 900 } });
  A.deepEqual(errs, []);
  console.log('ok'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
