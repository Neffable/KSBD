// Makes a model small enough for a phone: far fewer triangles, one picture for its colours,
// feet on the ground. The original stays out of the repository.
// usage: cd tools/map3d && npm install && node shrink.js "in.glb" ../../docs/assets/models/name.glb [triangles] [picture size] [which figure] [degrees]
// A file with several figures that don't touch gives one of them a run: 1 is the furthest left (lowest x), then 2...
// One that faces sideways is turned that many degrees to its right (our left), to face +z like the rest; give 0 for which figure.
const { NodeIO, PropertyType } = require('@gltf-transform/core'), { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { weld, simplify, prune, dedup, quantize, textureCompress } = require('@gltf-transform/functions'), sharp = require('sharp'), fs = require('fs');
const [from, to, tris = 14000, size = 1024, which, turned] = process.argv.slice(2);

// keeps one figure: the loose pieces are found by the points their triangles share, small ones go with the nearest big one
function pick(prim, n) {
  const at = prim.getAttribute('POSITION'), index = prim.getIndices().getArray(), up = new Int32Array(at.getCount()).map((_, i) => i), same = new Map(), e = [];
  const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const xz = new Float32Array(up.length * 2);
  for (let i = 0; i < up.length; i++) { at.getElement(i, e); xz[i * 2] = e[0]; xz[i * 2 + 1] = e[2]; const k = e.join(); if (same.has(k)) up[top(i)] = top(same.get(k)); else same.set(k, i); }
  for (let t = 0; t < index.length; t += 3) { up[top(index[t])] = top(index[t + 1]); up[top(index[t + 2])] = top(index[t + 1]); }
  const parts = new Map();
  for (let t = 0; t < index.length; t += 3) { const k = top(index[t]), p = parts.get(k) || { n: 0, x: 0, z: 0, k }; p.n++; p.x += xz[index[t] * 2]; p.z += xz[index[t] * 2 + 1]; parts.set(k, p); }
  const all = [...parts.values()]; all.forEach(p => { p.x /= p.n; p.z /= p.n; });
  const big = all.filter(p => p.n > index.length / 3 * 0.1).sort((a, b) => a.x - b.x);
  if (!big[n - 1]) throw new Error('only ' + big.length + ' separate figures');
  const near = p => big.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
  const mine = new Set(all.filter(p => (big.includes(p) ? p : near(p)) === big[n - 1]).map(p => p.k));
  prim.getIndices().setArray(index.filter((_, i) => mine.has(top(index[i - i % 3]))));
  console.log('figure ' + n + ' of ' + big.length);
}
(async () => {
  const { MeshoptSimplifier, MeshoptDecoder } = await import('meshoptimizer');
  await Promise.all([MeshoptSimplifier.ready, MeshoptDecoder.ready]);
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(from), root = doc.getRoot();
  const count = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0);
  const was = count();
  if (+which) root.listMeshes().forEach(m => m.listPrimitives().forEach(p => pick(p, +which)));
  if (+turned) { // round a new node over everything
    const a = -turned * Math.PI / 360, over = doc.createNode('turned').setRotation([0, Math.sin(a), 0, Math.cos(a)]);
    root.listScenes().forEach(sc => { sc.listChildren().forEach(n => { over.addChild(n); }); sc.addChild(over); });
  }
  // the map draws flat colours with ink round them, so only the colours are kept
  root.listMaterials().forEach(m => { m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null); m.listExtensions().forEach(e => m.setExtension(e.extensionName, null)); });
  root.listMeshes().forEach(m => m.listPrimitives().forEach(p => p.setAttribute('TANGENT', null)));
  await doc.transform(weld());
  // in steps, as one great leap leaves holes
  for (let k = 0; k < 4 && count() > tris * 1.05; k++) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(tris / count(), 0.08), error: k ? 0.02 : 0.005 }));
  await doc.transform(prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.MATERIAL] }), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+size, +size], quality: 82 }), quantize());
  root.listExtensionsUsed().filter(e => /FB_ngon|volume|meshopt/.test(e.extensionName)).forEach(e => e.dispose());
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(to, doc);
  const mb = f => (fs.statSync(f).size / 1e6).toFixed(2) + ' MB';
  console.log(Math.round(was) + ' triangles, ' + mb(from) + ' -> ' + Math.round(count()) + ' triangles, ' + mb(to));
})().catch(e => { console.error(e); process.exit(1); });
