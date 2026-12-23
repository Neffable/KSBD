// Bundles the 3D dice (dice.ts, the parts of ClickClacks it uses, three.js and
// cannon-es) into docs/assets/play-dice.js. All of it is MIT licensed; the
// licences go at the top of the file.
// usage: cd tools/dice && npm install && npm run build
const { build } = require('esbuild'), fs = require('fs'), path = require('path');
const here = p => path.join(__dirname, p);
const licence = (name, file) => name + '\n\n' + fs.readFileSync(here(file), 'utf8').replace(/^\/\*|\*\/\s*$/g, '').replace(/^ \* ?/gm, '').trim();
build({
  entryPoints: [here('dice.ts')], outfile: here('../../docs/assets/play-dice.js'),
  bundle: true, minify: true, format: 'iife', globalName: 'KSBDDice', target: 'es2020', legalComments: 'none',
  banner: { js: '/*! Built by tools/dice/make.js: edit tools/dice/dice.ts, not this file.\n\n' + [
    licence('ClickClacks (the dice)', 'clickclacks/LICENSE'),
    licence('three.js (drawing)', 'node_modules/three/LICENSE'),
    licence('cannon-es (physics)', 'node_modules/cannon-es/LICENSE')].join('\n\n----\n\n') + '\n*/' },
}).catch(() => process.exit(1));
