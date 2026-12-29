// Comic speech in the app: a foe speaks as the fight opens and when first bloodied, a Signature is shouted,
// lines in a campaign get bubbles in the speaker's colour, and the rules page keeps plain words. Bubbles stay
// on the map, clear of the fighters, and their tails find whoever is speaking.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/speech.js /tmp/site [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const R = process.argv[2], SHOTS = process.argv[3], TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'text/html' }); s.end(fs.readFileSync(p)); }).listen(0);
const L = h => { const f = i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
const contrast = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
const TEXT = 'Rain hammers the wards.\nThe guard: "Gate\'s shut. Come back when it\'s *somebody else\'s* shift."\nSolomon David: “Begin.”\nMammon: "Who knocks?"\nJadis: "I have seen this."\nGog-Agog: "Your pal!"\n10 Vigilant Gaze: "Evil!"\nShe says: "No," and leaves.\nNote: this is not speech.';

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), U = 'http://localhost:' + srv.address().port, errs = [];
  const open = async (o, where = '/app/', map = 'off') => {
    const c = await b.newContext(o), p = await c.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.stack));
    await p.addInitScript(m => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', m); localStorage.setItem('ksbd-play-map3d-touch', m); localStorage.setItem('ksbd-play-dice', 'off');
      window.spills = s => { const r = s.getBoundingClientRect(), g = document.createRange(); return [...s.childNodes].filter(x => x.tagName !== 'svg').some(x => { g.selectNodeContents(x); const q = g.getBoundingClientRect(); return q.left < r.left + 4 || q.right > r.right - 4; }); }; }, map);
    await p.goto(U + where); await p.waitForFunction(() => window.KSBDPlay); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(350); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const fight = (p, enc, speed = 1) => p.evaluate(([enc, speed]) => { KSBDPlay.setup({ party: { cutter: 'me', monk: 'me' }, enc, ask: false, speed }); }, [enc, speed]);
  const mine = p => p.waitForFunction(() => { const g = KSBDPlay.state(), w = g && g.waiting; if (w && w.kind === 'choose') w.resolve(w.ready.find(u => u.tpl === 'cutter') || w.ready[0]); return w && w.kind === 'act' && !g.busy; });
  // the bubble over a fighter: its words, and what's wrong with where it is
  const LOOK = who => {
    const u = KSBDPlay.state() && KSBDPlay.state().units.find(x => x.name === who), el = u && document.querySelector('.kp-fx-say[data-on="' + u.id + '"]'); if (!el) return null;
    const s = el.querySelector('ksbd-say'), r = s.getBoundingClientRect(), av = [...document.querySelectorAll('.kp-board .kp-tok[data-unit]')].map(t => ({ id: t.dataset.unit, r: t.querySelector(KSBDPlay.d3.now ? '.kp-tag3' : '.kp-av').getBoundingClientRect() })), own0 = av.find(a => a.id === u.id).r, m = new DOMMatrix(getComputedStyle(document.querySelector('.kp-board .kp-tok[data-unit="' + u.id + '"]')).transform), own = { left: own0.left - m.e, top: own0.top - m.f, width: own0.width }, bad = []; // where a slide ends
    if (r.left < 0 || r.right > innerWidth || r.top < 0) bad.push('off the screen');
    const tip = [r.left + s.tip[0], r.top + s.tip[1]]; if (Math.abs(tip[0] - (own.left + own.width / 2)) > 12) bad.push('the tail points elsewhere: ' + tip + ' for ' + own.left);
    if (r.bottom > own.top + 2 && r.top > 120) bad.push('over the speaker'); if (!s.querySelector('svg path')) bad.push('no outline');
    if (window.spills(s)) bad.push('words stick out');
    return { text: s.textContent, shout: s.hasAttribute('shout'), voice: s.getAttribute('voice'), font: getComputedStyle(s).fontFamily, bad };
  }, look = (p, who) => p.evaluate(LOOK, who);
  // read in the same moment it's found: on a busy machine it can be gone by the next look
  const seen = async (p, who) => (await p.waitForFunction(LOOK, who)).jsonValue();

  const wide = { viewport: { width: 1440, height: 900 } }, phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const KING = 'King of the Broken Bridge';
  await Promise.all([
    ...[['computer', wide, 'off'], ['3d', wide, 'on'], ['phone', phone, 'off']].map(async ([n, o, map]) => {
      const p = await open(o, '/app/', map); await fight(p, 'bridge');
      let s = await seen(p, KING); A.deepEqual([s.text, s.shout, s.voice, s.bad], ['My bridge. My toll.', false, 'plain', []], n + JSON.stringify(s)); A.match(s.font, /^Shantell/); await shot(p, n + '-opens');
      await mine(p); await p.waitForFunction(() => !document.querySelector('.kp-fx-say'));
      // hurt past half: once only
      const hurt = () => p.evaluate(k => { const g = KSBDPlay.state(), f = g.units.find(u => u.name === k); f.HP = f.maxHP; KSBDPlay._t.damage(f, Math.ceil(f.maxHP / 2) + (f.armor || 0), g.units[0], {}); return [f.HP, f.maxHP]; }, KING);
      await hurt(); s = await seen(p, KING); A.deepEqual([s.text, s.bad], ['The toll just doubled!', []], n + JSON.stringify(s)); await shot(p, n + '-bloodied');
      await p.waitForFunction(() => !document.querySelector('.kp-fx-say')); await hurt(); await p.waitForTimeout(400); A.equal(await look(p, KING), null, n + ': said twice');
      // your Signature, shouted; anything else has the plain tag
      await p.evaluate(k => { const g = KSBDPlay.state(), u = g.units.find(x => x.tpl === 'cutter'), f = g.units.find(x => x.name === k); f.HP = f.maxHP; f.guard = 0; u.pos = f.pos; u.halo = 6; u.F = 6; KSBDPlay._t.render(); }, KING); await p.waitForTimeout(600);
      p.evaluate(k => { const g = KSBDPlay.state(), T = KSBDPlay._t; T.exec('Signature', g.units.find(x => x.tpl === 'cutter'), g.units.find(x => x.name === k), { wager: 3 }); }, KING).catch(() => {});
      s = await seen(p, 'Mathra'); A.deepEqual([s.text, s.shout, s.bad], ['Final Slash!', true, []], n + JSON.stringify(s)); await shot(p, n + '-signature'); await p.context().close();
    }),
    (async () => { // no speed, no show: nothing is drawn, and the tutorial has its own coach
      const p = await open(wide); await fight(p, 'bridge', 0); await mine(p); await p.waitForTimeout(800); A.equal(await p.locator('.kp-fx-say').count(), 0); await p.context().close();
    })(),
    ...[['wide', wide], ['phone', phone]].map(async ([n, o]) => {
      const p = await open(o), errsHere = await p.evaluate(TEXT => { const C = KSBDPlay.campaigns; KSBDPlay.ui.setup.party = { cutter: 'me' }; C.store(C.clean({ id: 'k:m', name: 'Speech', scenes: [{ t: 'story', title: 'At the gate', text: TEXT }] })); }, TEXT);
      await p.locator('[data-camp=list]').first().click(); await p.locator('[data-camp=play]').first().click(); const tab = p.locator('[data-game=tab][data-k=fight]'); if (await tab.count()) await tab.first().click();
      await p.waitForSelector('.ks-line svg');
      const l = await p.evaluate(() => [...document.querySelectorAll('.ks-line')].map(e => { const s = e.querySelector('ksbd-say'), r = s.getBoundingClientRect(); return { who: e.querySelector('b').textContent, text: s.textContent, voice: s.getAttribute('voice'), lean: [...s.querySelectorAll('i')].map(i => i.textContent).join(), color: getComputedStyle(s).color, paper: s.querySelector('path:last-child').getAttribute('fill'), out: r.right > innerWidth || window.spills(s) }; }));
      A.deepEqual(l.map(x => [x.who, x.voice, x.out]), [['The guard', 'plain', false], ['Solomon David', 'solomon', false], ['Mammon', 'mammon', false], ['Jadis', 'jadis', false], ['Gog-Agog', 'gog', false], ['10 Vigilant Gaze', 'gaze', false]]);
      A.deepEqual([l[0].text, l[0].lean], ["Gate's shut. Come back when it's somebody else's shift.", "somebody else's"]);
      l.forEach(x => { const h = '#' + x.color.match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join(''); A.ok(contrast(h, x.paper) >= 4.5, x.who + ' is hard to read: ' + contrast(h, x.paper).toFixed(1)); });
      A.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.kpc-prose p:not(.ks-line)')].map(e => e.textContent)), ['Rain hammers the wards.', 'She says: "No," and leaves.', 'Note: this is not speech.']);
      await shot(p, 'scene-' + n); await p.context().close();
    }),
    (async () => { // the rules page: the same words, plain
      const p = await open(wide, '/rules/play/'); await p.evaluate(TEXT => { const C = KSBDPlay.campaigns; C.store(C.clean({ id: 'k:m', name: 'Speech', scenes: [{ t: 'story', title: 'x', text: TEXT }] })); }, TEXT);
      await p.locator('[data-camp=list]').first().click(); await p.locator('[data-camp=play]').first().click(); await p.waitForSelector('.kpc-prose'); A.equal(await p.locator('ksbd-say').count(), 0); A.match(await p.textContent('.kpc-prose'), /The guard: "Gate/); await p.context().close();
    })(),
    (async () => { // every line belongs to a foe the game has, and isn't too long to take in
      const p = await open(wide); const r = await p.evaluate(() => { const T = KSBDSpeech.taunts, names = Object.values(KSBDPlay.foes).map(f => f.name); return [Object.keys(T).filter(k => !names.includes(k)), Object.values(T).flat().filter(t => t.length > 60)]; });
      A.deepEqual(r, [[], []]); await p.context().close();
    })()
  ]);
  A.deepEqual(errs, []); await b.close(); srv.close(); console.log('all speech checks passed');
})().catch(e => { console.error(e); process.exit(1); });
