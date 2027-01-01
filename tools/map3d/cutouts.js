// The standing figures on the flat map: every model drawn once from the front and a little above, then
// inked and given a paper edge (cutouts.py), as docs/assets/models/cut/<key>.webp.
// usage: cd tools/map3d && npm install && node cutouts.js [key ...]    (needs Playwright, and Python with Pillow and SciPy)
const { build } = require('esbuild'), sharp = require('sharp'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const MODELS = path.join(__dirname, '../../docs/assets/models'), OUT = path.join(MODELS, 'cut');
const PAGE = `
import * as THREE from 'three';
import { MODELS, figure, load } from './map3d';
import { turn } from './turn';
window.keys = ['plain', ...Object.keys(MODELS)];
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe9c8', 2.4);
r.setSize(900, 900); sun.position.set(-3, 5, 6); scene.add(new THREE.HemisphereLight('#fff0dc', '#6a5560', 1.7), sun);
window.shot = async key => {
  const m = key === 'plain' ? figure({ side: 'foe', color: '#7d3226', bodies: 0, size: 1 }) : await load('data:model/gltf-binary;base64,' + await window.file(MODELS[key]), 1), box = new THREE.Box3(), at = new THREE.Vector3();
  m.rotation.y = turn(key); m.updateMatrixWorld(true); scene.add(m); box.setFromObject(m); box.getCenter(at);
  const size = box.getSize(new THREE.Vector3()), half = Math.max(size.x, size.y) / 2 * 1.3, c = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20);
  c.position.set(at.x, at.y + 2.6, at.z + 8); c.lookAt(at); r.render(scene, c); scene.remove(m);
  return r.domElement.toDataURL('image/png');
};`;
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-')), some = process.argv.slice(2);
  const out = await build({ stdin: { contents: PAGE, resolveDir: __dirname, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022' });
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.error(e));
  await p.exposeFunction('file', n => fs.readFileSync(path.join(MODELS, n)).toString('base64'));
  await p.addScriptTag({ content: out.outputFiles[0].text });
  for (const k of some.length ? some : await p.evaluate(() => window.keys)) {
    const png = Buffer.from((await p.evaluate(k => window.shot(k), k)).split(',')[1], 'base64');
    await sharp(png).trim().png().toFile(path.join(tmp, k + '.png'));
  }
  await b.close();
  fs.mkdirSync(OUT, { recursive: true });
  console.log(execFileSync('python3', [path.join(__dirname, 'cutouts.py'), tmp, OUT]).toString());
  fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.error(e); process.exit(1); });
