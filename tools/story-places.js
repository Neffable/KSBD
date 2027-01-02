// Photographs the places in the ready-made stories (docs/assets/play-stories.js) from the 3D map, empty,
// for the pictures over their scenes. Run it again after changing one. It's arena-floors.js for stories.
// usage: mkdocs build -d /tmp/site && node tools/story-places.js /tmp/site [places, as gorun,block]
// It needs Playwright, and Python with Pillow. Makes docs/assets/art/stories/<place>.webp
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const R = process.argv[2], ONLY = process.argv[3], OUT = path.join(__dirname, '../docs/assets/art/stories'), T = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { let p = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(p)] || 'text/html' }); fs.createReadStream(p).pipe(s); }).listen(0);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  for (const i of ONLY ? ONLY.split(',') : ['bridge', 'gorun', 'under', 'sorting', 'vault', 'lane', 'cages', 'block', 'well', 'boiler', 'roofs', 'third', 'beasts', 'racks', 'couple', 'parting', 'mailvan', 'opera', 'engine', 'stall', 'dining']) {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
    await p.addInitScript(() => { window.KSBD_RELAY = ''; localStorage.setItem('ksbd-play-map3d', 'on'); });
    await p.goto('http://localhost:' + srv.address().port + '/app/');
    await p.evaluate(i => {
      const K = KSBDPlay, A = K.campaigns.arena, f = KSBDStories(A.draw).FLOORS[i], m = f ? A.draw(f) : K.encounters.filter(e => e.id === i)[0].map;
      Object.assign(K.ui.setup, { speed: 0, ask: false, mode: 'solo', party: { cutter: 'me' }, enc: 'fb', fb: K.fights.clean({ name: 'Floor', foes: [['rog', 1]], map: 'arena', own: { name: 'Floor', map: m }, lvl: 'standard' }) });
      K.ui.screen = 'play'; K.newGame();
    }, i);
    await p.waitForFunction(() => KSBDPlay.state() && KSBDPlay.d3.now, null, { timeout: 30000 });
    await p.evaluate(() => { KSBDPlay.state().units.forEach(u => { u.gone = true; }); KSBDPlay._t.render(); });
    await p.waitForTimeout(14000); // the ground is painted in the background, roughly and then sharp
    const drag = async (button, dx, dy) => { await p.mouse.move(600, 450); await p.mouse.down({ button }); await p.mouse.move(600 + dx, 450 + dy, { steps: 6 }); await p.mouse.up({ button }); await p.waitForTimeout(900); };
    await drag('right', 0, -130); await drag('left', 200, -120); await p.mouse.move(800, 450); await p.mouse.wheel(0, -170); await p.waitForTimeout(900);
    await p.evaluate(() => { document.querySelectorAll('.kp-dz').forEach(e => { e.className = 'kp-col kp-dz'; delete e.dataset.zs; }); KSBDPlay.d3.marks(); });
    await p.addStyleTag({ content: 'body * { visibility: hidden !important; } body canvas { visibility: visible !important; }' }); await p.waitForTimeout(700);
    const png = path.join(os.tmpdir(), 'story-' + i + '.png'); await p.screenshot({ path: png }); await p.close();
    execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").crop((60, 30, 1500, 660)).resize((1200, 525), Image.LANCZOS).save(sys.argv[2], quality=78)', png, path.join(OUT, i + '.webp')]);
    console.log(i);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
