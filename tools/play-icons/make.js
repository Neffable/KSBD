// Makes docs/assets/play-icons.js: the drawn icons of the play app.
// usage: npm pack @iconify-json/game-icons, unpack it, then
//        node tools/play-icons/make.js <that folder>/package/icons.json
// The icons are from game-icons.net (Lorc, Delapouite and others, CC BY 3.0).
// The app's title screen carries the credit: keep it there.
const fs = require('fs'), path = require('path');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

// the emoji play.js uses for actions, the log and resources -> an icon
const EMOJI = {
  '🔥': 'flame', '✦': 'sun', '◆': 'third-eye', '🎯': 'archery-target', '⚔': 'crossed-swords', '⚠': 'hazard-sign', '✊': 'fist', '🎭': 'drama-masks', '🗡': 'katana', '🍾': 'broken-bottle',
  '🤼': 'grab', '📣': 'shouting', '💀': 'death-skull', '💥': 'spiky-explosion', '✋': 'push', '🌀': 'whirlwind', '⚖': 'scales', '🛡': 'shield', '🌸': 'lotus-flower', '⚡': 'lightning-trio',
  '💨': 'wind-slap', '🌙': 'crescent-blade', '🔪': 'sword-brandish', '🧘': 'meditation', '➰': 'bowen-knot', '🦵': 'bleeding-wound', '🌫': 'fog', '👤': 'cloak-dagger', '👥': 'two-shadows',
  '🏃': 'sprint', '⏩': 'wingfoot', '🔰': 'vibrating-shield', '⏳': 'hourglass', '🕯': 'candle-flame', '🏹': 'bow-arrow', '🤝': 'shaking-hands', '💧': 'droplets', '⛓': 'breaking-chain', '🌟': 'justice-star',
  '🔓': 'drop-weapon', '🪝': 'meat-hook', '🔼': 'feathered-wing', '🔽': 'feather', '🧲': 'magnet', '🪨': 'rock', '🪞': 'mirror-mirror', '🤲': 'healing', '📜': 'scroll-quill', '💎': 'gems', '💰': 'open-treasure-chest', '🔄': 'yin-yang', '🕊': 'dove', '🤚': 'hand',
  '🌬': 'fluffy-wing', '🩸': 'drop', '🎲': 'perspective-dice-six-faces-random', '✚': 'healing-shield', '👣': 'footsteps', '⚙': 'cog', '⏱': 'hourglass', '✨': 'sparkles', '🔊': 'speaker', '🔇': 'speaker-off',
  // what's in a bag, and the one-use items (ICON in play-items.js)
  '🎒': 'knapsack', '🔫': 'musket', '🦺': 'breastplate', '🧪': 'poison-bottle', '🍵': 'teapot-leaves', '🎇': 'powder', '💣': 'unlit-bomb', '🍶': 'sake-bottle', '🦪': 'oyster-pearl', '🎎': 'paper-crane', '🧂': 'powder-bag', '🏯': 'guarded-tower', '🩹': 'bandage-roll',
  '🏺': 'fire-bottle', '🕸': 'fishing-net', '🥚': 'big-egg', '📌': 'nails', '🍪': 'cookie', '🤬': 'folded-paper', '🔮': 'marbles', '🤐': 'bottled-shadow', '👉': 'pointing', '🪢': 'knot', '🪙': 'two-coins', '🥛': 'round-bottom-flask', '🍷': 'wine-glass', '🥃': 'brandy-bottle'
};
// scene features, swapped only inside their own chips
const FEAT = { '▄': 'kg-low-wall', '▣': 'stone-wall', '■': 'defensive-wall', '▲': 'mountaintop', '≈': 'swamp', '✕': 'spikes', '◐': 'fog', '✸': 'fire', '⤓': 'falling', '≋': 'big-wave' };
// the menus
const UI = { menu: 'hamburger-menu', back: 'kg-back', music: 'musical-notes', play: 'crossed-swords', resume: 'hourglass', learn: 'open-book', map: 'treasure-map', log: 'scroll-unfurled', gm: 'scroll-quill', notes: 'scroll-quill', feedback: 'talk', full: 'expand', leave: 'exit-door', party: 'three-friends', fight: 'battle-gear', friends: 'shaking-hands', options: 'cog', site: 'secret-book', hero: 'visored-helm', save: 'save', win: 'laurel-crown', lose: 'broken-skull', foe: 'death-skull' };
// a crest for each hero and Discipline
const HERO = { cutter: 'katana', monk: 'sake-bottle', boss: 'crown', angel: 'angel-wings', white: 'magic-palm', hunter: 'thrown-daggers' };
const DISC = { 'Belligerent Knight': 'crossed-swords', 'Wall of Throne': 'angel-wings', Juggernaut: 'mailed-fist', 'The Boss': 'crown', Cutter: 'katana', 'Shadeside Knife': 'cloak-dagger', Duellist: 'sword-clash', 'The Hunter': 'hunter-eyes',
  'Halo-Bearer': 'sun', 'Atru Mystic': 'yin-yang', 'Iron Monk': 'broken-bottle', 'The Master': 'meditation', 'White Hand': 'magic-palm', 'Red Hand': 'evil-hand', 'Word-Smith': 'scroll-quill', 'The Refined': 'gems' };
// a colour for each Discipline: the character builder and the arena's flags
const HUE = {
  'Belligerent Knight': '#6484e0', 'Wall of Throne': '#c3ecff', Juggernaut: '#5cbcf5', 'The Boss': '#93a0c4',
  Cutter: '#f04a5c', 'Shadeside Knife': '#b0709c', Duellist: '#fdc6c4', 'The Hunter': '#dc8f86',
  'Halo-Bearer': '#d4e42a', 'Atru Mystic': '#a0ffc4', 'Iron Monk': '#6fa51e', 'The Master': '#46c283',
  'White Hand': '#ecdcf4', 'Red Hand': '#cc5ca6', 'Word-Smith': '#b0a0fb', 'The Refined': '#836ef9',
};
// foes: the first pattern found at the start of a word in the name, then their role
const FOE = [
  ['king\\b|satrap|emperor|solomon', 'crown'], ['axe gang', 'battle-axe'], ['canallan|flinderfish|the god of the lake', 'fish-monster'], ['butchers?|flayer', 'meat-cleaver'], ['bound shades|puppeted|hollowed|an undying lord', 'shadow-grasp'], ['gutternight|gutlicker', 'poison-bottle'],
  ['gossip dog|old dewclaw', 'hound'], ['sweetie|incubus', 'imp-laugh'], ['bruiser|kill boss|badstar|devil|imp\\b|pit champion|blue bellied', 'devil-mask'], ['rog\\b', 'croc-jaws'], ['oscar|omun|praman|ferlinto', 'coins'], ['market cutpurses|prison of air', 'robber-mask'],
  ['chain-blade|void-drift', 'crossed-chains'], ['silver spike|gun witch|godship|krismayana|lucky felicia', 'musket'], ['black cat|androsphinx', 'lion'], ['white crest|tarry|peregrine|verdant', 'eagle-head'], ['skull-elephant|pale beast', 'elephant-head'],
  ['bone worms|swallower|puppet wasp', 'sand-snake'], ['halitoad', 'frog'], ['the widow|infinite mother', 'spider-mask'], ['gossilob|gog-agog|mimic|face door|kiine', 'duality-mask'], ['basilisk|ssyleth', 'snake'], ['monkey', 'monkey'],
  ['judge|concordant', 'scales'], ['root|petal|thorn|23 liminal', 'thorny-vine'], ['guild attack angel|10 vigilant|6 juggernaut|2 michael|herald|celestial|dragon knight|000001', 'angel-wings'], ['inquisitor|eye\\b|mind jacker', 'all-seeing-eye'], ['gun witch|blade witch|elemvy|eris', 'pointy-hat'],
  ['low-number|priest|twenty five', 'monk-face'], ['city of knives|sword|duelist', 'sword-clash'], ['mottom|incubus', 'crowned-heart'], ['mammon|clerk|hunger ledger', 'coins'], ['jagganoth|yemmod', 'horned-skull'], ['imperial|golden army|clerk|belligerent|ring of', 'visored-helm'],
  ['ssyleth|hunter school|pursuer|crimson lamb', 'hooded-assassin'], ['guild|penitent', 'brass-knuckles']];
const ROLE = { brute: 'mailed-fist', skirmisher: 'cloak-dagger', controller: 'evil-eyes', defender: 'shield', leader: 'crown', artillery: 'bow-arrow' };

// drawn here
const OWN = { 'kg-back': '<path d="M330 70 392 132 268 256 392 380 330 442 144 256z"/>',
  // light cover: the wall only comes up to the waist
  'kg-low-wall': '<path d="M20 250h140v104H20zM184 250h144v104H184zM352 250h140v104H352zM20 378h62v104H20zM106 378h138v104H106zM268 378h138v104H268zM430 378h62v104h-62z"/>' };

const names = new Set(), miss = [];
[EMOJI, FEAT, UI, HERO, DISC, ROLE].forEach(m => Object.values(m).forEach(n => names.add(n)));
FOE.forEach(f => names.add(f[1]));
const body = {};
[...names].sort().forEach(n => {
  if (OWN[n]) { body[n] = OWN[n]; return; }
  const i = src.icons[n] || src.aliases && src.aliases[n] && src.icons[src.aliases[n].parent];
  if (!i) return miss.push(n);
  body[n] = i.body.replace(/ fill="currentColor"/g, '');
});
if (miss.length) { console.error('no such icon: ' + miss.join(', ')); process.exit(1); }
const out = '/* Made by tools/play-icons/make.js: edit that, not this.\n * Icons from game-icons.net by Lorc, Delapouite and contributors, CC BY 3.0. */\nwindow.KSBDIcons = ' +
  JSON.stringify({ emoji: EMOJI, feat: FEAT, ui: UI, hero: HERO, disc: DISC, hue: HUE, foe: FOE, role: ROLE, body }, null, 1) + ';\n';
fs.writeFileSync(path.join(__dirname, '../../docs/assets/play-icons.js'), out);
console.log(names.size + ' icons, ' + Math.round(out.length / 1024) + ' KB');
