// Makes the built site's own scripts and styles smaller, in place: comments and spaces go, and names
// inside functions get short. The published site only (.github/workflows/pages.yml); docs/ is never touched.
// usage: cd tools/shrink-site && npm ci && node shrink.js ../../site
const { buildSync } = require('esbuild'), fs = require('fs'), path = require('path');
const dir = path.join(path.resolve(process.argv[2]), 'assets');
// the 3D files are built small already
const files = fs.readdirSync(dir).filter(f => /\.(js|css)$/.test(f) && !/^play-(dice|map3d)\.js$/.test(f)).map(f => path.join(dir, f)), size = () => files.reduce((n, f) => n + fs.statSync(f).size, 0);
const was = size();
// everything is read and made before the first file is written, so a mistake leaves the site whole.
// `target`: nothing is rewritten into newer words than an older phone knows
const { outputFiles } = buildSync({ entryPoints: files, outdir: dir, minify: true, bundle: false, write: false, charset: 'utf8', legalComments: 'inline', target: 'es2020', logLevel: 'error', logLimit: 5 });
if (outputFiles.length !== files.length) throw new Error('some files are missing');
outputFiles.forEach(o => fs.writeFileSync(o.path, o.contents));
console.log(files.length + ' files, ' + (was / 1e6).toFixed(2) + ' MB -> ' + (size() / 1e6).toFixed(2) + ' MB');
