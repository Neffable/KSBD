// Bundles the 3D battle map (map3d.ts and the parts of three.js it uses) into
// docs/assets/play-map3d.js, with three.js's MIT licence at the top.
// usage: cd tools/map3d && npm install && npm run build
const { build } = require('esbuild'), fs = require('fs'), path = require('path');
const here = p => path.join(__dirname, p);
build({
  entryPoints: [here('map3d.ts')], outfile: here('../../docs/assets/play-map3d.js'),
  bundle: true, minify: true, format: 'iife', globalName: 'KSBDMap3D', target: 'es2020', legalComments: 'none',
  banner: { js: '/*! Built by tools/map3d/make.js: edit tools/map3d/map3d.ts, not this file.\n\nthree.js (drawing)\n\n' + fs.readFileSync(here('node_modules/three/LICENSE'), 'utf8').trim() + '\n*/' },
}).catch(() => process.exit(1));
