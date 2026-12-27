// Makes docs/assets/ability-icons.svg: one drawn icon per Discipline ability, for
// the cards on rules/disciplines.md (hooks/discipline_page.py).
// Which ability gets which icon is in hooks/ability_icons.json. An ability that
// isn't there shows its type's icon, so a new or renamed one never breaks the page.
// usage: npm pack @iconify-json/game-icons, unpack it, then
//        node tools/play-icons/abilities.js <that folder>/package/icons.json
// The icons are from game-icons.net (Lorc, Delapouite and others, CC BY 3.0).
// The Disciplines page carries the credit: keep it there.
const fs = require('fs'), path = require('path');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const map = JSON.parse(fs.readFileSync(path.join(__dirname, '../../hooks/ability_icons.json'), 'utf8'));
const names = [...new Set(['flame', ...Object.values(map.types), ...Object.values(map.abilities)])].sort();
const miss = names.filter(n => !src.icons[n]);
if (miss.length) { console.error('no such icon: ' + miss.join(', ')); process.exit(1); }
const out = '<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Made by tools/play-icons/abilities.js: edit that, not this. Icons from game-icons.net by Lorc, Delapouite and contributors, CC BY 3.0. -->\n' +
  names.map(n => `<symbol id="${n}" viewBox="0 0 512 512">${src.icons[n].body}</symbol>`).join('\n') + '\n</svg>\n';
fs.writeFileSync(path.join(__dirname, '../../docs/assets/ability-icons.svg'), out);
console.log(names.length + ' icons, ' + Math.round(out.length / 1024) + ' KB');
