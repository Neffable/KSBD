// The app keeps its files on the device (docs/app/sw.js): it opens with no connection, a new version shows at once
// on a good connection and one visit late on a bad one, and a page never opens with half of another version.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/keep.js /tmp/site
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let ver = 1, slow = 0, dead = false, broken = '', log = [];
// a second "version" of the site: another name on the page, and play-app.css under another ?v=
const page = s => (ver === 1 ? s : s.replace('<title>', '<title>v' + ver + ' ').replace(/(play-app\.css\?v=)\w+/, '$1new' + ver));
const srv = http.createServer((q, s) => {
  const u = q.url; log.push(u);
  if (dead) return q.socket.destroy();
  if (broken && u.includes(broken)) { s.writeHead(500); return s.end(); }
  let p = path.join(R, decodeURIComponent(u.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  const html = p.endsWith('.html'), body = html ? page(fs.readFileSync(p, 'utf8')) : fs.readFileSync(p);
  setTimeout(() => { s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(body); }, html ? slow : 0);
}).listen(0, async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  try {
    const c = await b.newContext(); await c.addInitScript(() => { window.KSBD_RELAY = ''; window.KSBD_KEEP = true; });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.stack));
    const go = async (at = '/app/') => { await p.goto(U + at, { waitUntil: 'load' }); return p.title(); };
    const kept = () => p.evaluate(async () => (await (await caches.open('ksbd-app-1')).keys()).map(r => r.url.replace(location.origin, '')));
    const until = async (fn, why) => { for (let i = 0; i < 100; i++) { if (await p.evaluate(fn)) return; await p.waitForTimeout(100); } throw new Error(why); };
    const css = () => p.evaluate(() => document.querySelector('link[href*="play-app.css"]').href.split('=')[1]);
    const menu = () => p.locator('.kg-title').waitFor({ timeout: 10000 });

    await go(); await menu(); await p.evaluate(() => { localStorage.setItem('ksbd-play-name', 'Kay'); });
    await until(async () => navigator.serviceWorker.controller && !!await caches.match(location.origin + '/app/'), 'the first visit keeps nothing');
    let k = await kept(); A(k.some(u => /play\.js\?v=/.test(u)) && k.some(u => /play\.css\?v=/.test(u)), 'the scripts are not kept');
    A(!k.some(u => /play-(dice|map3d)\.js/.test(u)), 'the 3D files are fetched before anyone wants them');

    // the next visit asks only for the page
    log = []; await go(); await menu(); await p.waitForTimeout(300);
    A.deepEqual(log.filter(u => /\?v=/.test(u)), [], 'a kept file is fetched again');

    // a fight, so the dice are kept too; then no connection at all
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'alley', ask: true, speed: 1 }));
    await until(() => !!window.KSBDDice, 'no dice');
    await until(async () => (await (await caches.open('ksbd-app-1')).keys()).some(r => /play-dice/.test(r.url)), 'the dice are not kept');
    dead = true; await go(); await menu(); dead = false;

    // a new version, on a good connection: at once
    ver = 2; A.match(await go(), /^v2 /, 'a new version is not shown'); await menu(); A.equal(await css(), 'new2');
    await until(async () => (await (await caches.match(location.origin + '/app/')).text()).includes('<title>v2 '), 'the new version is not kept');
    k = await kept(); A.deepEqual(k.filter(u => /play-app\.css/.test(u)), k.filter(u => /new2$/.test(u)), 'an old file is left behind: ' + k.filter(u => /play-app/.test(u)));

    // on a bad one: the kept page after a second, whole, and the new one next time
    ver = 3; slow = 2500; const t = Date.now(); A.match(await go(), /^v2 /); A(Date.now() - t < 2400, 'it waited for the slow page'); await menu(); A.equal(await css(), 'new2');
    await until(async () => (await (await caches.match(location.origin + '/app/')).text()).includes('<title>v3 '), 'the new version is not kept for next time');
    A.match(await go(), /^v3 /, 'and the visit after has it');

    // a file of the newest version can't be had: the last whole one stays
    ver = 4; broken = 'new4'; await go(); await p.waitForTimeout(3200);
    A.match(await p.evaluate(async () => (await (await caches.match(location.origin + '/app/')).text()).match(/<title>.*/)[0]), /v3 /, 'half a version was kept');
    ver = 3; slow = 0; broken = '';

    // the character builder is a page of the app; the rest of the site isn't looked after
    await go('/app/creator/'); await until(async () => !!await caches.match(location.origin + '/app/creator/'), 'the builder is not kept');
    dead = true; await go('/app/creator/'); A(await p.locator('.ka-top').count(), 'the builder does not open offline'); dead = false;
    A.equal(await p.evaluate(() => localStorage.getItem('ksbd-play-name')), 'Kay', 'saves are untouched');
    await go('/rules/'); A(!(await kept()).some(u => u === '/rules/'));

    // a local preview keeps nothing
    const d = await b.newContext(), q = await d.newPage(); await q.goto(U + '/app/'); await q.waitForTimeout(500);
    A.equal(await q.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    A.deepEqual(errs, []); console.log('keep: ok');
  } catch (e) { console.error(e); process.exitCode = 1; }
  await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections();
});
