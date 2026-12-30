// The app's Feedback screen and the part of the relay Worker that emails it.
// usage: mkdocs build -d /tmp/site && (cd relay && npm install) && node tools/play-fights/feedback.js /tmp/site [folder with the Worker, or relay/] [screenshot folder]
// Runs the Worker with wrangler dev, which writes its emails to files and sends nothing.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert'), { spawn } = require('child_process');
const R = process.argv[2], RELAY = path.resolve(process.argv[3] || path.join(__dirname, '../../relay')), SHOTS = process.argv[4], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); });
const TO = 'someone@example.com', kids = [];
let out = '';
const wait = async (f, why) => { for (let i = 0; i < 300; i++) { const r = await f(); if (r) return r; await new Promise(ok => setTimeout(ok, 100)); } throw new Error(why + '\n' + out); };
// a Worker of its own, with nothing kept from the last run
async function worker(port, origin, vars) {
  const keep = fs.mkdtempSync('/tmp/ksbd-relay-');
  const k = spawn(path.join(RELAY, 'node_modules/.bin/wrangler'), ['dev', '--port', port, '--inspector-port', port + 1000, '--persist-to', keep, '--show-interactive-dev-session=false', '--var', 'ORIGINS:' + origin, ...vars.flatMap(v => ['--var', v])], { cwd: RELAY, detached: true, env: { ...process.env, NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false' } });
  kids.push(k); k.stdout.on('data', d => { out += d; }); k.stderr.on('data', d => { out += d; });
  const at = 'http://localhost:' + port;
  await wait(() => fetch(at).then(r => r.ok, () => false), 'the Worker did not start');
  return at + '/feedback';
}
const stop = () => { kids.forEach(k => { try { process.kill(-k.pid); } catch (e) { /* gone */ } }); srv.close(); };
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const O = 'http://localhost:' + srv.address().port;
  const [W, off] = await Promise.all([worker(8931, O, ['FEEDBACK_TO:' + TO]), worker(8932, O, [])]);
  const mails = () => [...out.matchAll(/Text: (\S+\.txt)/g)].map(m => fs.readFileSync(m[1], 'utf8'));

  // ---- the Worker by itself
  const post = (at, b, h) => fetch(at, { method: 'POST', headers: { Origin: O, 'Content-Type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) });
  const good = { kind: 'Bug', text: 'It broke', contact: '', details: 'x' };
  A.match(await (await fetch(W)).text(), /is ready/); A.match(await (await fetch(off)).text(), /isn't set up/);
  A.equal((await post(off, good)).status, 503);
  A.equal((await post(W, good, { Origin: 'https://elsewhere.example' })).status, 403);
  for (const b of ['{', 'null', '[]', { ...good, kind: 'Spam' }, { ...good, text: ' ' }, { ...good, text: 'a'.repeat(2001) }, { ...good, text: 5 }, { ...good, contact: undefined }, { ...good, details: 'a'.repeat(8001) }]) A.equal((await post(W, b)).status, 400, JSON.stringify(b).slice(0, 50));
  A.equal((await post(W, 'a'.repeat(40001))).status, 413);
  A.equal((await fetch(W, { method: 'PUT', headers: { Origin: O } })).status, 405);
  A.equal(mails().length, 0, 'none of those is an email');

  // ---- the app
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  let n = 0;
  for (const [name, o] of [['computer', { viewport: { width: 1360, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 }], ['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }], ['sideways', { viewport: { width: 740, height: 360 } }], ['small', { viewport: { width: 320, height: 568 } }]]) {
    const c = await b.newContext({ ...o, reducedMotion: 'reduce' }), p = await c.newPage();
    p.on('pageerror', e => errs.push(e.stack)); await p.addInitScript(u => { window.KSBD_RELAY = ''; window.KSBD_FEEDBACK = window.KSBD_FEEDBACK || u; }, W);
    const shot = async s => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, s + '-' + name + '.png') }); };
    const fits = async () => A(await p.evaluate(() => { const d = document.querySelector('.kf'), r = d.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && d.scrollWidth <= d.clientWidth; }), 'the screen fits: ' + name);
    await p.goto(O + '/app/'); await p.waitForSelector('.kg-items'); await p.evaluate(() => document.fonts.ready);
    await shot('title');
    await p.click('[data-game=feedback]'); await fits(); await shot('form');
    A.match(await p.inputValue('.kf-all'), /^Version: \d{4}-\d\d-\d\d \w+\nParty: \w+.*Tier \d/);
    // nothing is sent empty
    await p.click('[data-kf=send]'); A.match(await p.textContent('.kf-say'), /Write a line/); A.equal(mails().length, n);
    await p.keyboard.press('Escape'); await p.waitForSelector('.kf', { state: 'detached' });
    A.equal(await p.evaluate(() => document.activeElement.dataset.game), 'feedback');

    // from a fight: typing its keys (E ends the turn, 1 picks an action) does nothing to it
    await p.evaluate(() => KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc: 'alley', ask: true, speed: 0, dice3d: false }));
    await p.evaluate(() => { const G = KSBDPlay.state(); G.hide = true; });
    await p.click('.kpa-top .kpa-home'); await shot('menu');
    await p.click('.kg-menu [data-game=feedback]'); A.equal(await p.locator('.kg-menu').count(), 0);
    const turn = () => p.evaluate(() => { const G = KSBDPlay.state(); return [G.round, G.turn && G.turn.u && G.turn.u.name, G.log.length, KSBDPlay.ui.pending].join(); }), was = await turn();
    await p.click('.kf-kinds label:nth-of-type(2)'); await p.keyboard.press('e'); await p.keyboard.press('1');
    await p.fill('#kf-text', 'Too strong\r\nBcc: everyone@example.com <b>&'); await p.fill('#kf-contact', 'kay@example.com');
    // the fight redraws under it, and the typing stays
    await p.evaluate(() => KSBDPlay._t.render()); A.match(await p.inputValue('#kf-text'), /^Too strong/); A.equal(await turn(), was);
    const det = await p.inputValue('.kf-all'); A.match(det, /Fight: .+, round 1\nHeroes: Mathra, Cutter, Tier \d, HP \d+\/\d+; Gub/); A.match(det, /End of the combat log:\n./); A(!/<|undefined|NaN|\[object/.test(det), det);
    A(!/Foes:.*\d+\/\d+/.test(det), 'a hidden HP');
    await p.click('.kf summary'); await shot('details'); await fits(); await p.click('.kf summary');
    await p.click('[data-kf=send]'); await p.waitForSelector('.kf-done:not([hidden])'); await shot('sent');
    n++; await wait(() => mails().length === n, 'no email');
    A.equal(mails()[n - 1], 'Too strong\nBcc: everyone@example.com <b>&\n\nAnswer to: kay@example.com\n\n' + det.trim() + '\n');
  A.match(out, new RegExp('To: ' + TO)); A.match(out, /Subject: KSBD balance: Too strong Bcc: everyone@example\.com <b>&\n/);
    await p.click('.kf-done button'); await p.waitForSelector('.kf', { state: 'detached' });

    // when it can't be sent, the words stay and can be copied
    await c.setOffline(true); await p.keyboard.press('Escape'); await p.click('.kg-menu [data-game=feedback]');
    A.equal(await p.inputValue('#kf-text'), '', 'a sent report is not sent twice'); await p.fill('#kf-text', 'Hello');
    await p.click('[data-kf=send]'); await p.waitForSelector('.kf-bad'); A.match(await p.textContent('.kf-say'), /couldn't be sent/); await fits(); await shot('unsent');
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.copied = t; return Promise.resolve(); } } }); });
    await p.click('[data-kf=copy]'); A.match(await p.textContent('.kf-say'), /Copied/); A.match(await p.evaluate(() => window.copied), /^KSBD balance\n\nHello\n\nAnswer to: kay@example.com\n\nVersion: /);
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
    await p.click('[data-kf=copy]'); A.match(await p.evaluate(() => getSelection().toString() || document.activeElement.value), /Hello/);
    await c.close();
  }
  await b.close();

  // ---- ten a day from one place, and never the address in an answer
  let last; for (let i = n; i < 10; i++) { last = await post(W, good); A.equal(last.status, 200, i + ''); A(!(await last.text()).includes(TO)); }
  A.equal((await post(W, good)).status, 429); A.equal(mails().length, 10);
  A(!fs.readdirSync(R + '/assets').some(f => /^play.*js$/.test(f) && fs.readFileSync(path.join(R, 'assets', f), 'utf8').match(/feedback@/i)), 'an address in the app');
  stop(); A.deepEqual(errs, []); console.log('ok: feedback');
})().catch(e => { stop(); console.error(e); process.exit(1); });
process.on('exit', stop);
