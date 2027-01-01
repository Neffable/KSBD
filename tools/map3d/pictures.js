// A small picture of each model, for the pickers in the enemy builder, the fight builder and
// the game master's tools, and for tokens on the flat map: docs/assets/models/<key>.webp.
// usage: cd tools/map3d && npm install && node pictures.js [key ...]    (needs Playwright)
const { build } = require('esbuild'), sharp = require('sharp'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const MODELS = path.join(__dirname, '../../docs/assets/models');
const PAGE = `
import * as THREE from 'three';
import { MODELS, figure, load } from './map3d';
import { turn } from './turn';
window.keys = ['plain', ...Object.keys(MODELS)]; // "plain" is the carved figure anyone without a model has
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe9c8', 2.4);
r.setSize(384, 384); sun.position.set(-3, 5, 6); scene.add(new THREE.HemisphereLight('#fff0dc', '#6a5560', 1.7), sun);
window.shot = async key => {
  const m = key === 'plain' ? figure({ side: 'foe', color: '#7d3226', bodies: 0, size: 1 }) : await load('data:model/gltf-binary;base64,' + await window.file(MODELS[key]), 1), box = new THREE.Box3(), at = new THREE.Vector3();
  m.rotation.y = turn(key); m.updateMatrixWorld(true); scene.add(m); box.setFromObject(m); box.getCenter(at);
  const size = box.getSize(new THREE.Vector3()), half = Math.max(size.x, size.y) / 2 * 1.04, c = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20);
  c.position.set(at.x, at.y + 1, at.z + 8); c.lookAt(at); r.render(scene, c); scene.remove(m);
  return r.domElement.toDataURL('image/png');
};`;
(async () => {
  const out = await build({ stdin: { contents: PAGE, resolveDir: __dirname, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022' });
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.error(e));
  await p.exposeFunction('file', n => fs.readFileSync(path.join(MODELS, n)).toString('base64'));
  await p.addScriptTag({ content: out.outputFiles[0].text });
  const some = process.argv.slice(2);
  for (const k of some.length ? some : await p.evaluate(() => window.keys)) {
    const png = Buffer.from((await p.evaluate(k => window.shot(k), k)).split(',')[1], 'base64'), to = path.join(MODELS, k + '.webp');
    await sharp(png).resize(192, 192).webp({ quality: 82 }).toFile(to); console.log(k, fs.statSync(to).size + ' bytes');
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
