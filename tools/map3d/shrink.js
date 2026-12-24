// Makes a model small enough for a phone: far fewer triangles, one picture for its colours,
// feet on the ground. The original stays out of the repository.
// usage: cd tools/map3d && npm install && node shrink.js "in.glb" ../../docs/assets/models/name.glb [triangles] [picture size]
const { NodeIO, PropertyType } = require('@gltf-transform/core'), { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { weld, simplify, prune, dedup, quantize, textureCompress } = require('@gltf-transform/functions'), sharp = require('sharp'), fs = require('fs');
const [from, to, tris = 14000, size = 1024] = process.argv.slice(2);
(async () => {
  const { MeshoptSimplifier, MeshoptDecoder } = await import('meshoptimizer');
  await Promise.all([MeshoptSimplifier.ready, MeshoptDecoder.ready]);
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(from), root = doc.getRoot();
  const count = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0);
  const was = count();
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
