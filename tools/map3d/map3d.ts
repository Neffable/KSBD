// The battle map in 3D. make.js bundles this file into docs/assets/play-map3d.js,
// which play.js (the D3 object) loads the first time a map is shown this way.
//
// It only draws. play.js says where everyone stands and which hexes are lit, and lays
// the names, health rings and tap targets over the picture, asking here where each hex
// and fighter is on the screen. Nothing is drawn while nothing changes, which is what
// keeps a phone cool.
//
// Lengths are in hexes (1 = the width of a hex): x runs along the map, z down it, y up.
// Every shape here is a stand-in: a .glb listed in MODELS takes its place.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FINE, HEX, INK, Shape, corners, hash, shade, steps } from './shape';
import { type Live, type Place, type Wall, type Zone, cuts, footOf, isLow, kindOf, props, surround, topOf } from './scenery';

export type Unit = {
  id: string; zone: number; side: 'pc' | 'foe'; up: number; color: string; size: number; bodies: number; down: boolean;
  /** models to look for, best first */
  looks: string[]; ring: string;
  /** a Hunter's beast: low, and nobody turns to face it */
  pet?: boolean;
};
/** `soft`: a thin, faint line, for steps you could take. */
export type Mark = { zone: number; fill: string; line: string; soft?: boolean };
export type Rect = { left: number; top: number; right: number; bottom: number };
export type Cam = { x: number; z: number; dist: number; yaw: number; pitch: number };
type P2 = { x: number; y: number };

/** Models by name: a hero's first name, a hero's or foe's key, "hero", "foe" or "crowd of foes". Files sit in docs/assets/models.
 *  A game master can pick any of them for anyone: add a new one to LOOKS in play.js, and its picture with pictures.js. */
export const MODELS: Record<string, string> = { allison: 'allison.glb', jagganoth: 'jagganoth.glb', 'gun-witch': 'gunwitch.glb', 'eris-lo-kai': 'erislokai.glb', meng: 'meng.glb', saar: 'saar.glb', pursuer: 'ringdancer.glb', archer: 'archer.glb', 'belligerent-knight': 'knight.glb', 'penitent-labour-brigade': 'penitent.glb', wardevil: 'minotaur.glb', flayer: 'flayer.glb', 'an-ebon-devil': 'ebondevil.glb', 'elemvy-guile': 'elemvy.glb', 'old-dewclaw': 'werewolf.glb', 'unbound-devil': 'unbound.glb', legion: 'butcher.glb', bruiser: 'bruiser.glb', 'night-district-pit-champion': 'pitchampion.glb', 'city-of-knives-duelist': 'duelist.glb', 'judge-of-the-heretic-s-court': 'demonlady.glb', frog: 'frog.glb', 'a-demiurge-s-herald': 'candles.glb', 'sword-law-initiates': 'swordlaw.glb', 'twenty-five-purities-monk': 'puritymonk.glb', 'golden-army-warlord': 'warlord.glb', 'blade-witch': 'bladewitch.glb', 'inquisitor-of-the-eye': 'inquisitor.glb', 'ssyleth-assassin': 'ssyleth.glb', 'crimson-lamb-mercenaries': 'crimsonlamb.glb', '6-juggernaut-star': 'thorn.glb', 'armour-bound-devil': 'darkknight.glb', 'black-cat-mercenary': 'cat.glb', 'bone-worms': 'centipede2.glb', 'centipede-stump': 'centipede.glb', 'basilisk-of-sanctum': 'snake.glb', shades: 'headless.glb', 'the-widow': 'widow.glb', 'puppet-wasp-hive': 'bughunter.glb', 'hunter-school-killer': 'redassassin.glb', 'gilded-devil-broker': 'gambler.glb', 'peregrine-knight': 'robotmonk.glb', mathra: 'commander.glb', 'hunger-ledger-enforcer': 'crow.glb', 'clerk-knight': 'sorceress.glb', 'kiine-shapeshifter': 'elfassassin.glb', 'petal-knight-assassin': 'ghostmonk.glb', 'guardant-dragon-knight': 'squire.glb', 'eye-revealed-acolytes': 'eyepriest.glb', oscar: 'gangster.glb', hound: 'hound.glb', 'solomon-david': 'solomondavid.glb', 'the-god-of-the-lake': 'lakegod.glb', 'rootless-wanderer': 'rootless.glb', 'the-lady-of-itching-snow': 'itchingsnow.glb', 'an-undying-lord': 'undyinglord.glb', vorga: 'boss.glb', 'gang-brawler': 'gangbrawler.glb', nix: 'crazyassassin.glb', 'leisure-kick-monk': 'leisuremonk.glb', 'layla-brimstone': 'riflewitch.glb', '23-liminal-blossom': 'demoness.glb', 'root-knight': 'treeknight.glb', seo: 'wizard.glb', 'belligerent-knight-master': 'royalknight.glb', gub: 'ironbrawler.glb', 'ferlinto-queziz': 'goldmask.glb', ithiel: 'thornknight.glb', 'gog-agog': 'weddingscythe.glb', '000001': 'darksorcerer.glb', '10-vigilant-gaze': 'hammerangel.glb', 'giant-for-hire': 'giant.glb' };
/** Models are as tall as each other, sword and all: one with a sword in the air is made this much bigger, a very wide one smaller. */
export const GROWN: Record<string, number> = { saar: 1.14, 'penitent-labour-brigade': 1.2, bruiser: 1.15, 'city-of-knives-duelist': 1.1, frog: 0.82, 'golden-army-warlord': 1.1, 'ssyleth-assassin': 0.85, 'armour-bound-devil': 1.12, 'basilisk-of-sanctum': 0.72, shades: 1.1, 'the-widow': 0.92, 'puppet-wasp-hive': 1.06, 'hunter-school-killer': 1.1, 'clerk-knight': 1.14, 'solomon-david': 1.16, 'petal-knight-assassin': 1.12, oscar: 1.1, hound: 0.8, 'the-god-of-the-lake': 0.8, 'the-lady-of-itching-snow': 1.12, 'layla-brimstone': 1.12, '23-liminal-blossom': 1.08, seo: 1.12, 'gog-agog': 1.14, '000001': 1.16, '10-vigilant-gaze': 1.08 };

const FOV = 28, STOREY = 0.55, TALL = 0.52, ROOMY = 1.22, LIFT = 0.1, MOB = 1.5;
/** How big two in a hex may be, then three, and so on; alone it's ROOMY. */
const SHARED = [1.1, 0.98, 0.88, 0.8, 0.74];
const PITCH = [0.5, 1.45] as const, DIST = [4, 34] as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// ------------------------------------------------------------ stand-ins: the fighters
/** A carved piece: a base in its side's colour, and whoever stands on it. It looks along +z. */
export function figure(u: Unit): THREE.Group {
  const s = new Shape(), pc = u.side === 'pc', base = BASES[u.side], main = u.color, dark = shade(main, 0.6), pale = pc ? '#ecd9b8' : '#cdb7a0', metal = '#c9ccd2';
  if (u.pet) { // a hound
    const coat = '#2c2626';
    s.add(new THREE.CylinderGeometry(0.155, 0.17, 0.035, 22), base, 0, 0.0175, 0);
    s.box(0.09, 0.1, 0.27, coat, 0, 0.18, -0.02);
    s.box(0.07, 0.08, 0.15, coat, 0, 0.29, 0.15, [0.2, 0, 0]);
    [-1, 1].forEach(e => {
      [-0.12, 0.09].forEach(z => s.box(0.03, 0.16, 0.035, coat, e * 0.032, 0.035, z));
      s.add(new THREE.ConeGeometry(0.018, 0.07, 4), coat, e * 0.024, 0.39, 0.11);
    });
    s.box(0.02, 0.02, 0.14, coat, 0, 0.26, -0.21, [-0.5, 0, 0]);
    return s.mesh(FINE);
  }
  if (u.bodies > 0) { // a mob: as many as it has bodies, up to nine
    s.add(new THREE.CylinderGeometry(0.24, 0.255, 0.03, 22), base, 0, 0.015, 0);
    const n = Math.min(9, u.bodies);
    for (let i = 0; i < n; i++) {
      const ring = n < 2 ? 0 : i < 6 ? 0.18 : 0.07, a = i < 6 ? (i / Math.min(6, n)) * 6.283 : (i / 3) * 6.283 + 0.5, x = Math.sin(a) * ring, z = Math.cos(a) * ring, k = 0.8 + hash(i, 3) * 0.4;
      s.add(new THREE.CylinderGeometry(0.028, 0.058, 0.2, 7), shade(main, k), x, 0.13, z);
      s.add(new THREE.IcosahedronGeometry(0.04, 1), pale, x, 0.265, z);
      s.add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), '#6d5138', x + 0.055, 0.18, z + 0.02, [0.12, 0, -0.1]);
    }
    return s.mesh(FINE);
  }
  s.add(new THREE.CylinderGeometry(0.155, 0.17, 0.035, 22), base, 0, 0.0175, 0);
  const robe = [[0.115, 0.035], [0.1, 0.1], [0.072, 0.2], [0.066, 0.24], [0.088, 0.33], [0.07, 0.375], [0.03, 0.395]].map(q => new THREE.Vector2(q[0], q[1]));
  s.add(new THREE.LatheGeometry(robe, 12), main);
  s.add(new THREE.CylinderGeometry(0.073, 0.076, 0.03, 12), pc ? '#e3b64f' : '#40302a', 0, 0.23, 0);
  s.box(0.05, 0.17, 0.012, pc ? '#e3b64f' : '#40302a', 0, 0.06, 0.088, [-0.28, 0, 0]);
  s.add(new THREE.IcosahedronGeometry(0.056, 2), pale, 0, 0.445, 0.004);
  [-1, 1].forEach(e => {
    s.add(new THREE.SphereGeometry(0.038, 8, 6), dark, e * 0.088, 0.345, 0);
    s.add(new THREE.CylinderGeometry(0.022, 0.028, 0.15, 7), main, e * 0.107, 0.285, 0.035, [-0.55, 0, e * 0.12]);
    s.add(new THREE.SphereGeometry(0.025, 7, 5), pale, e * 0.115, 0.225, 0.08);
  });
  if (pc) { // hair in a knot, and a sword held out ahead
    s.add(new THREE.SphereGeometry(0.061, 10, 7, 0, 6.3, 0, 1.45), '#2b201d', 0, 0.45, -0.006, [-0.35, 0, 0]);
    s.add(new THREE.SphereGeometry(0.024, 7, 5), '#2b201d', 0, 0.515, -0.03);
    s.add(new THREE.BoxGeometry(0.014, 0.036, 0.34), metal, 0.115, 0.31, 0.21, [-0.45, 0, 0]);
    s.add(new THREE.BoxGeometry(0.06, 0.014, 0.02), '#e3b64f', 0.115, 0.236, 0.068, [-0.45, 0, 0]);
  } else { // a hood and a spear; horns on the big ones
    s.add(new THREE.ConeGeometry(0.074, 0.13, 9), dark, 0, 0.485, -0.012, [-0.18, 0, 0]);
    s.add(new THREE.CylinderGeometry(0.009, 0.009, 0.62, 5), '#6d5138', 0.125, 0.32, 0.085, [0.1, 0, 0]);
    s.add(new THREE.ConeGeometry(0.024, 0.09, 5), metal, 0.125, 0.67, 0.12, [0.1, 0, 0]);
    if (u.size > 1.1) [-1, 1].forEach(e => s.add(new THREE.ConeGeometry(0.02, 0.13, 6), '#e2cfae', e * 0.065, 0.53, 0, [0, 0, -e * 0.55]));
  }
  return s.mesh(FINE);
}

// ------------------------------------------------------------ models
/** Loads a .glb and stands it on the ground, `tall` high, in the flat colours and ink of the rest. A rig keeps the pose it was saved in. */
export async function load(url: string, tall: number): Promise<THREE.Group> {
  const { scene } = await new GLTFLoader().loadAsync(url), out = new THREE.Group(), found: THREE.Mesh[] = [], box = new THREE.Box3(), at = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); });
  const made = found.map(o => {
    const n = o.geometry.getAttribute('position').count, xyz = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, at).applyMatrix4(o.matrixWorld); box.expandByPoint(at); at.toArray(xyz, i * 3); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(xyz, 3));
    if (o.geometry.index) g.setIndex(o.geometry.index);
    ['uv', 'color'].forEach(k => { const a = o.geometry.getAttribute(k); if (a) g.setAttribute(k, a); });
    if (o.geometry.hasAttribute('normal') && !(o instanceof THREE.SkinnedMesh)) g.setAttribute('normal', o.geometry.getAttribute('normal').clone()).attributes.normal!.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(o.matrixWorld));
    else g.computeVertexNormals();
    o.geometry.groups.forEach(q => g.addGroup(q.start, q.count, q.materialIndex));
    return g;
  });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), k = tall / Math.max(1e-6, size.y);
  made.forEach((g, i) => {
    g.translate(-mid.x, -box.min.y, -mid.z).scale(k, k, k);
    const was = found[i]!.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
    const flat = (m: THREE.MeshStandardMaterial) => new THREE.MeshToonMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, gradientMap: steps, side: m.side, emissive: m.map ? '#fff' : '#000', emissiveMap: m.map, emissiveIntensity: 0.45 /* painted clothes are dark, and small from up here */, transparent: m.transparent, alphaTest: m.alphaTest });
    const m = new THREE.Mesh(g, Array.isArray(was) ? was.map(flat) : flat(was)), line = new THREE.BufferGeometry().setAttribute('position', g.getAttribute('position'));
    if (g.index) line.setIndex(g.index);
    const w = mergeVertices(line, 1e-4);
    w.computeVertexNormals();
    m.castShadow = m.receiveShadow = true;
    out.add(m, new THREE.Mesh(w, FINE));
  });
  return out;
}
const BASES = { pc: '#2f8f9c', foe: '#a3301f' };

type Piece = { unit: Unit; size: number; look: string; node: THREE.Group; ring: THREE.Mesh; stand: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; start: number; ms: number; face: number; faceFrom: number; hop: number; held?: THREE.Vector3; lunge?: { x: number; z: number; start: number; ms: number; shake: boolean } };

export type Options = { models?: Record<string, string>; base?: string; onLost: () => void; onFrame: (camera: boolean) => void;
  /** Low graphics: no ink, shadows or smoothed edges, and no sharper than the screen's own size. */
  plain?: boolean;
  /** How sharp this device could keep up with last time, and who to tell when that changes. */
  sharp?: number; onSharp?: (sharp: number) => void;
};
/** The coarsest picture a slow device gets, in dots to a pixel of the page. */
const COARSE = 0.6;

export function create({ models = MODELS, base = '', onLost, onFrame, plain = false, sharp: known = 2, onSharp }: Options) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !plain, powerPreference: 'low-power' });
  const small = Math.min(screen.width, screen.height) < 600;
  let sharp = Math.min(devicePixelRatio, plain ? 1 : 2, Math.max(COARSE, known)), last = 0, slow = 0, running = false;
  INK.visible = FINE.visible = !plain;
  renderer.setPixelRatio(sharp);
  renderer.shadowMap.enabled = !plain;
  renderer.shadowMap.autoUpdate = false;
  canvas.setAttribute('aria-hidden', 'true');
  let lost = false;
  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (lost) return; lost = true; cancelAnimationFrame(raf); onLost(); });

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 110);
  scene.background = new THREE.Color('#0c090a');
  const sky = new THREE.HemisphereLight('#fff0dc', '#6a5560', 1.5);
  scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffe9c8', 2.4);
  sun.castShadow = !plain;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // a soft round light, for lamps. Made of numbers, not on a canvas: Safari hides who you are by changing a canvas's
  // pixels a little when they're read, which shows as coloured specks where they're nearly clear
  const R = 32, soft = new Uint8Array(4 * R * 2 * R * 2).fill(255);
  for (let i = 0; i < 4 * R * R; i++) {
    const d = Math.hypot((i % (2 * R)) + 0.5 - R, Math.floor(i / (2 * R)) + 0.5 - R), t = clamp((d - 2) / (R - 2), 0, 1);
    soft[i * 4 + 3] = Math.round(255 * (t < 0.35 ? 0.8 - (0.58 * t) / 0.35 : (0.22 * (1 - t)) / 0.65));
  }
  const glow = new THREE.DataTexture(soft, 2 * R, 2 * R);
  glow.magFilter = THREE.LinearFilter; glow.minFilter = THREE.LinearMipmapLinearFilter; glow.generateMipmaps = true; glow.needsUpdate = true;

  const made = new Map<string, THREE.Group>();
  // a model is fetched the first time someone who wears it is on the map; until it's here they're a stand-in
  const asked = new Map<string, Promise<void>>(), broken = new Set<string>();
  let units: Unit[] = [];
  function wear(u: Unit) {
    const k = u.looks.find(x => Object.hasOwn(models, x) && !broken.has(x));
    if (!k || asked.has(k)) return;
    asked.set(k, load(base + models[k], TALL * (GROWN[k] || 1)).then(g => void made.set(k, g), e => { broken.add(k); console.warn('3D map: could not load ' + k, e); }).then(() => { if (!lost && place) setUnits(units, 0); }));
  }
  /** When every model asked for so far is here. */
  const loaded = async () => { await Promise.all(asked.values()); };

  let place: Place | null = null, ground: THREE.Group | null = null, round: Wall[] = [], floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  const pieces = new Map<string, Piece>(), leaving: { node: THREE.Object3D; start: number; ms: number }[] = [];
  let w = 1, h = 1, raf = 0;
  const cam: Cam = { x: 0, z: 0, dist: 12, yaw: 0, pitch: 0.95 };
  let glide: { from: Cam; to: Cam; start: number; ms: number } | null = null;

  // ---------------------------------------------------------- hexes that light up
  const hexShape = () => { const s = new THREE.Shape(); corners(HEX * 0.97).forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); s.closePath(); return s; };
  const band = (a: number, b: number) => { const s = new THREE.Shape(), o = new THREE.Path(); corners(HEX * a).forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); corners(HEX * b).forEach(([x, z], i) => (i ? o.lineTo(x, z) : o.moveTo(x, z))); s.closePath(); o.closePath(); s.holes.push(o); return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2); };
  const fillG = new THREE.ShapeGeometry(hexShape()).rotateX(Math.PI / 2), lineG = band(0.96, 0.895), thinG = band(0.955, 0.925), gridG = band(1, 0.982), ringG = new THREE.RingGeometry(0.2, 0.235, 32).rotateX(-Math.PI / 2);
  const paints = new Map<string, THREE.MeshBasicMaterial>();
  const paint = (color: string, opacity: number, over = 1) => {
    const key = color + opacity;
    let m = paints.get(key);
    if (!m) paints.set(key, (m = new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -over, polygonOffsetUnits: -over })));
    return m;
  };
  const lit = new THREE.Group();
  scene.add(lit);
  const zone = (i: number) => place!.zones.find(z => z.i === i)!;

  function clear(o: THREE.Object3D) {
    scene.remove(o);
    o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); });
  }
  /** Which way a hex's pillar or barricade stands from its middle: outward, so whoever is there faces the fight. */
  const away = (p: Place, z: Zone) => { const x = z.x - p.w / 2, y = z.z - p.h / 2, l = Math.hypot(x, y); return l < 0.3 ? [0, 0] : [x / l, y / l]; };
  const MARGIN = 0.35; // the painted ground reaches this far past the hexes
  const flatHex = (r: number, x: number, y: number, z: number) => new THREE.CircleGeometry(HEX * r, 6, Math.PI / 2).rotateX(-Math.PI / 2).translate(x, y, z);
  /** Where there's ground: everywhere but the drops and pools or, out in the open, only the hexes. */
  function groundMask(p: Place) {
    const k = 80, c = document.createElement('canvas'), g = c.getContext('2d')!, bare = p.bg === 'sky' || p.bg === 'mist' || p.bg === 'water';
    c.width = Math.round((p.w + 2 * MARGIN) * k); c.height = Math.round((p.h + 2 * MARGIN) * k);
    const hex = (z: Zone, r: number) => { g.beginPath(); corners(HEX * r).forEach(([x, y]) => g.lineTo((z.x + x + MARGIN) * k, (z.z + y + MARGIN) * k)); g.fill(); };
    if (bare) p.zones.forEach(z => { if (!isLow(z.t)) hex(z, 1.005); });
    else { g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-out'; p.zones.forEach(z => { if (isLow(z.t)) hex(z, 1.01); }); }
    return new THREE.CanvasTexture(c);
  }
  // cut a flat material to the mask
  function cut<T extends THREE.Material>(m: T, mask: THREE.Texture): T {
    m.onBeforeCompile = q => {
      q.uniforms.cutTo = { value: mask };
      q.vertexShader = 'varying vec2 vCut;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = uv;');
      q.fragmentShader = 'varying vec2 vCut;\nuniform sampler2D cutTo;\n' + q.fragmentShader.replace('void main() {', 'void main() {\nif (texture2D(cutTo, vCut).a < 0.5) discard;');
    };
    m.customProgramCacheKey = () => 'cut' + m.type;
    return m;
  }
  /** What lies under and past the hexes: a river, clouds, or the pools and drops in a floor. */
  const BELOW: Record<string, number> = { water: -0.1, sky: -4.5, mist: -1.8 };
  const patches: Record<string, THREE.MeshBasicMaterial> = {};
  const patch = (k: string) => patches[k] || (patches[k] = new THREE.MeshBasicMaterial({ vertexColors: true, color: { water: '#23535c', sky: '#4d3a4b', mist: '#6f6c74' }[k] || '#0a080c' }));
  function setPatch(k: string, pic: HTMLCanvasElement) {
    const t = new THREE.CanvasTexture(pic), m = patch(k);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4;
    m.map?.dispose(); m.map = t; m.color.set('#fff'); m.needsUpdate = true;
    draw();
  }
  const PATCH = 14; // how much ground one picture of water or cloud covers
  function spread(g: THREE.BufferGeometry, dim: (x: number, z: number) => number) {
    const at = g.getAttribute('position'), uv = new Float32Array(at.count * 2), c = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i); uv[i * 2] = x / PATCH; uv[i * 2 + 1] = -z / PATCH; c.fill(dim(x, z), i * 3, i * 3 + 3); }
    return g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)).setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  function below(p: Place, g: THREE.Group) {
    if (BELOW[p.bg]) {
      const y = BELOW[p.bg]!, r = Math.hypot(p.w, p.h) / 2;
      g.add(new THREE.Mesh(spread(new THREE.PlaneGeometry(80, 80, 60, 60).rotateX(-Math.PI / 2).translate(p.w / 2, y, p.h / 2), (x, z) => 1 - 0.8 * clamp((Math.hypot(x - p.w / 2, z - p.h / 2) - r - (p.bg === 'water' ? 0.5 : 3)) / 9, 0, 1)), patch(p.bg)));
      return;
    }
    (['water', 'mist', 'void'] as const).forEach(t => {
      const zs = p.zones.filter(z => z.t === t); if (!zs.length) return;
      g.add(new THREE.Mesh(spread(mergeGeometries(zs.map(z => flatHex(1.04, z.x, t === 'water' ? -0.1 : t === 'mist' ? -0.5 : -1.65, z.z))), () => 1), patch(t)));
    });
  }
  const MOODS: Record<string, [string, string, number, string, number, string]> = {
    wall: ['#fff0dc', '#6a5560', 1.5, '#ffe9c8', 2.4, '#0c090a'], roof: ['#cdd4f4', '#4d4a62', 1.5, '#d3dcff', 1.9, '#090a10'], water: ['#eef1f5', '#5f6670', 1.5, '#fff1dc', 2.3, '#050c0e'],
    sky: ['#ffe6cc', '#5f4a6c', 1.5, '#ffd9a6', 2.5, '#0d0a10'], mist: ['#ebe9ef', '#6d6a74', 1.5, '#f4f1ea', 1.9, '#18171a'],
  };
  let things: THREE.Group | null = null, now = '';
  function setPlace(p: Place) {
    if (place && place.key === p.key) return;
    if (ground) clear(ground);
    if (things) { clear(things); things = null; }
    now = '';
    pieces.forEach(q => drop(q)); pieces.clear();
    lit.clear();
    place = p;
    const g = (ground = new THREE.Group()), s = new Shape(), W = p.w + 2 * MARGIN, H = p.h + 2 * MARGIN, mask = groundMask(p), mood = MOODS[p.bg] || MOODS.wall!;
    sky.color.set(mood[0]); sky.groundColor.set(mood[1]); sky.intensity = mood[2]; sun.color.set(mood[3]); sun.intensity = mood[4]; (scene.background as THREE.Color).set(mood[5]);
    // the ground and the tops of the raised hexes, one picture over all of it
    const flats = [new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(p.w / 2, 0, p.h / 2)];
    p.zones.forEach(z => { if (topOf(p, z)) flats.push(flatHex(0.97, z.x, topOf(p, z), z.z)); });
    const top = mergeGeometries(flats), at = top.getAttribute('position'), uv = top.getAttribute('uv');
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + MARGIN) / W, 1 - (at.getZ(i) + MARGIN) / H);
    floor?.material.map?.dispose();
    floor = new THREE.Mesh(top, cut(new THREE.MeshBasicMaterial({ color: p.pit ? '#a8845a' : '#6f6459' }), mask));
    const dusk = new THREE.Mesh(top, cut(new THREE.ShadowMaterial({ color: '#1a0c08', opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), mask));
    dusk.receiveShadow = true; dusk.renderOrder = 1;
    g.add(floor, dusk, cuts(p));
    below(p, g);
    ([['#1a0c06', 0.5, 1], ['#ffecc8', 0.3, 0.985]] as const).forEach(([color, opacity, k]) => {
      const lines = new THREE.Mesh(mergeGeometries(p.zones.map(z => gridG.clone().scale(k, 1, k).translate(z.x, topOf(p, z) + 0.003, z.z))), paint(color, opacity));
      lines.renderOrder = 2; g.add(lines);
    });
    round = surround(p, glow, s);
    if (!s.empty) g.add(s.mesh());
    round.forEach(q => g.add(q.group));
    scene.add(g);
    const r = Math.hypot(p.w, p.h) / 2 + 1.2, c = sun.shadow.camera;
    sun.target.position.set(p.w / 2, 0, p.h / 2);
    sun.position.set(p.w / 2 - 5, 9, p.h / 2 - 4).sub(sun.target.position).multiplyScalar(Math.max(1, r / 6)).add(sun.target.position);
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 24 + 2 * r;
    c.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    draw();
  }
  /** What's on the hexes now. */
  function setLive(live: Live[]) {
    const k = JSON.stringify(live);
    if (!place || k === now) return;
    now = k;
    if (things) clear(things);
    things = props(place, live, made, glow);
    scene.add(things);
    renderer.shadowMap.needsUpdate = true;
    draw();
  }
  function setFloor(pic: HTMLCanvasElement) { // the painted ground
    if (!floor) return;
    const t = new THREE.CanvasTexture(pic);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    floor.material.map?.dispose(); floor.material.map = t; floor.material.color.set('#fff'); floor.material.needsUpdate = true;
    draw();
  }
  function setMarks(marks: Mark[]) {
    lit.clear();
    marks.forEach(m => {
      const z = zone(m.zone), y = topOf(place!, z) + 0.006;
      const put = (g: THREE.BufferGeometry, mat: THREE.Material, order: number) => { const o = new THREE.Mesh(g, mat); o.position.set(z.x, y, z.z); o.renderOrder = order; lit.add(o); };
      if (m.fill) put(fillG, paint(m.fill, m.soft ? 0.13 : 0.26, 2), 3);
      if (m.line) put(m.soft ? thinG : lineG, paint(m.line, m.soft ? 0.68 : 0.95, 3), 4);
    });
    draw();
  }

  // ---------------------------------------------------------- who stands where
  /** A mob in a model is up to three of them, fewer as it falls. */
  const crew = (u: Unit) => (u.bodies ? Math.min(3, Math.ceil(u.bodies / 2)) : 0);
  const lookOf = (u: Unit) => { const k = u.looks.find(x => made.has(x)); return k ? 'model:' + k + u.side + crew(u) : [u.side, u.color, Math.min(9, u.bodies), u.size > 1.1].join(); };
  function drop(p: Piece) { scene.remove(p.node, p.ring, p.stand); if (!p.look.startsWith('model:')) clear(p.node); }
  /** Where everyone stands and how big. Those who share a hex stand round its edge, their bases apart, and only as big as that allows. */
  function spots(list: Unit[]) {
    const out = new Map<string, { at: THREE.Vector3; size: number }>(), by = new Map<number, Unit[]>();
    list.forEach(u => by.set(u.zone, (by.get(u.zone) || []).concat(u)));
    by.forEach((us, i) => {
      const z = zone(i), [ax, az] = away(place!, z) as [number, number], kind = kindOf(place!, z), full = kind === 'pillar' ? -0.14 : kind === 'barricade' ? 0.12 : 0, n = us.length;
      const put = (u: Unit, x: number, y: number, k: number) => out.set(u.id, { at: new THREE.Vector3(z.x + ax * full + x, footOf(place!, z) + u.up * STOREY, z.z + az * full + y), size: u.size * k });
      if (n < 2) return put(us[0]!, 0, 0, ROOMY);
      // heroes to the left of the hex and foes to the right, as they came in
      us.sort((a, b) => (a.side === b.side ? 0 : a.side === 'pc' ? -1 : 1));
      const room = full ? 0.44 : 0.5, base = (u: Unit, k: number) => 0.17 * u.size * k * (u.bodies ? MOB : 1);
      // the turn from each to the next, round the hex, that keeps their bases apart
      const turns = (k: number) => us.map((u, q) => {
        const o = us[(q + 1) % n]!, a = base(u, k), b = base(o, k), p = room - a, d = room - b;
        return p <= 0 || d <= 0 ? 9 : Math.acos(clamp((p * p + d * d - (a + b) ** 2) / (2 * p * d), -1, 1)) + (p + d < a + b ? 9 : 0);
      });
      const sum = (t: number[]) => t.reduce((a, b) => a + b, 0);
      let k = SHARED[Math.min(n, SHARED.length + 1) - 2]!;
      while (k > 0.5 && sum(turns(k)) > 6.284) k -= 0.02;
      const t = turns(k), spare = 6.283 - sum(t), step = t.map(a => (spare > 0 ? a + spare / n : (a * 6.283) / sum(t)));
      const angles = us.map((_, q) => sum(step.slice(0, q))), pcs = us.filter(u => u.side === 'pc').length;
      // heroes round the left, foes round the right. In a hex of one side the tallest stands at the back, a mob in front
      const height = (u: Unit) => u.size * (u.bodies || u.pet ? 0.5 : 1), tall = us.reduce((b, u, q) => (height(u) > height(us[b]!) + 0.01 ? q : b), 0);
      const from = pcs && pcs < n ? Math.PI - angles[pcs - 1]! / 2 : n > 2 ? -Math.PI / 2 - angles[tall]! : Math.PI;
      us.forEach((u, q) => { const d = Math.max(0.12, room - base(u, k)), a = from + angles[q]!; put(u, Math.cos(a) * d, Math.sin(a) * d, k); });
    });
    return out;
  }
  const baseG = new THREE.CylinderGeometry(0.155, 0.17, 0.035, 22), baseM = { pc: new THREE.MeshToonMaterial({ color: BASES.pc, gradientMap: steps }), foe: new THREE.MeshToonMaterial({ color: BASES.foe, gradientMap: steps }) };
  const standG = new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0), standM = new THREE.MeshBasicMaterial({ color: '#d9ecff', transparent: true, opacity: 0.55 });
  function setUnits(list: Unit[], ms: number) {
    units = list; list.forEach(wear);
    const at = spots(list), now = performance.now(), seen = new Set(list.map(u => u.id));
    pieces.forEach((p, id) => {
      if (seen.has(id)) return;
      pieces.delete(id); scene.remove(p.ring, p.stand);
      if (ms) leaving.push({ node: p.node, start: now, ms: Math.max(350, ms) }); else drop(p);
    });
    list.forEach(u => {
      const { at: to, size } = at.get(u.id)!, look = lookOf(u);
      let p = pieces.get(u.id);
      if (!p || p.look !== look) {
        const old = p;
        if (old) drop(old);
        const model = u.looks.map(k => made.get(k)).find(Boolean), node = new THREE.Group();
        if (model) { // on the same base as the stand-ins, in its side's colour
          const base = new THREE.Mesh(baseG, baseM[u.side]), n = crew(u);
          base.position.y = 0.0175; base.castShadow = base.receiveShadow = true;
          if (n) base.scale.set(MOB, 0.85, MOB);
          node.add(base);
          for (let i = 0; i < Math.max(1, n); i++) {
            const m = model.clone(), a = (i / n) * 6.283 + 0.6;
            m.position.set(n > 1 ? Math.sin(a) * 0.15 : 0, 0.035, n > 1 ? Math.cos(a) * 0.15 : 0);
            if (n) m.scale.setScalar(0.62);
            node.add(m);
          }
        } else node.add(figure(u));
        const ring = new THREE.Mesh(ringG, paint('#fff', 1)), stand = new THREE.Mesh(standG, standM);
        scene.add(node, ring, stand);
        const face = old ? old.face : u.side === 'pc' ? Math.PI / 2 : -Math.PI / 2;
        p = { unit: u, size: 1, look, node, ring, stand, from: old ? old.from : to.clone(), to: old ? old.to : to.clone(), start: 0, ms: 0, face, faceFrom: face, hop: 0 };
        pieces.set(u.id, p);
      }
      if (p.to.distanceToSquared(to) > 1e-6) {
        p.from = p.node.position.clone(); p.to = to; p.start = now; p.ms = ms; p.hop = p.unit.zone !== u.zone ? 0.16 : 0;
      }
      p.unit = u;
      p.size = size; p.node.scale.setScalar(size);
      p.ring.visible = !!u.ring;
      if (u.ring) { p.ring.material = paint(u.ring, 0.95, 4); p.ring.scale.setScalar(u.bodies ? size * MOB * 0.86 : size); }
    });
    // everyone turns to the nearest enemy
    pieces.forEach(p => {
      let best = Infinity, face = p.face;
      pieces.forEach(o => { const d = o.to.distanceToSquared(p.to); if (o.unit.side !== p.unit.side && !o.unit.down && !o.unit.pet && d < best && d > 1e-4) { best = d; face = Math.atan2(o.to.x - p.to.x, o.to.z - p.to.z); } });
      if (Math.abs(face - p.face) > 0.01) { p.faceFrom = p.node.rotation.y; p.face = face; if (!p.ms || now - p.start > p.ms) { p.from = p.to.clone(); p.start = now; p.ms = ms; p.hop = 0; } }
    });
    renderer.shadowMap.needsUpdate = true;
    draw();
  }
  /** Someone is picked up and follows a spot of the screen; with no spot they're put down and go back to their hex. */
  function carry(id: string, at: P2 | null, ms: number) {
    const p = pieces.get(id); if (!p) return;
    if (at) {
      aim(cam);
      const g = under(at.x, at.y); if (!g || !place) return;
      const x = clamp(g.x, 0, place.w), z = clamp(g.z, 0, place.h), low = place.zones.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
      p.held = new THREE.Vector3(x, topOf(place, low), z);
    } else if (p.held) { p.from = p.node.position.clone(); p.faceFrom = p.node.rotation.y; p.held = undefined; p.start = performance.now(); p.ms = ms; p.hop = 0; }
    renderer.shadowMap.needsUpdate = true;
    draw();
  }
  /** An attack: one fighter lunges at another, who rocks back if it lands. */
  function strike(from: string, to: string, hit: boolean, ms: number) {
    const a = pieces.get(from), b = pieces.get(to);
    if (!a || !b || a === b || !ms) return;
    const x = b.to.x - a.to.x, z = b.to.z - a.to.z, l = Math.hypot(x, z) || 1, now = performance.now(), reach = Math.min(0.3, l * 0.4);
    a.lunge = { x: (x / l) * reach, z: (z / l) * reach, start: now, ms, shake: false };
    if (hit) b.lunge = { x: (x / l) * 0.09, z: (z / l) * 0.09, start: now + ms * 0.35, ms: ms * 0.8, shake: true };
    draw();
  }
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  /** Puts everyone where they are at this moment; true while someone is still moving. */
  function pose(now: number) {
    let busy = false;
    pieces.forEach(p => {
      const t = p.ms ? clamp((now - p.start) / p.ms, 0, 1) : 1, k = ease(t), n = p.node;
      if (t < 1) busy = true;
      n.position.lerpVectors(p.from, p.to, k);
      n.position.y += Math.sin(Math.PI * t) * p.hop;
      const d = Math.atan2(Math.sin(p.face - p.faceFrom), Math.cos(p.face - p.faceFrom));
      n.rotation.set(0, p.faceFrom + d * k, 0);
      if (p.held) n.position.set(p.held.x, p.held.y + LIFT, p.held.z);
      p.ring.position.set(n.position.x, (p.held ? p.held.y : p.to.y) + 0.012, n.position.z);
      const z = zone(p.unit.zone), low = footOf(place!, z);
      p.stand.visible = p.unit.up > 0;
      if (p.stand.visible) { p.stand.position.set(n.position.x, low, n.position.z); p.stand.scale.y = Math.max(0.01, n.position.y - low); }
      if (p.unit.down) { n.rotation.x = -Math.PI / 2; n.position.y += 0.09 * p.size; }
      const l = p.lunge;
      if (l && now >= l.start) {
        const q = (now - l.start) / l.ms;
        if (q >= 1) delete p.lunge;
        else { const a = Math.sin(Math.PI * Math.min(1, q * 1.15)) * (l.shake ? Math.cos(q * 14) : 1); n.position.x += l.x * a; n.position.z += l.z * a; }
      }
      if (p.lunge) busy = true;
      if (t >= 1) p.faceFrom = p.face;
    });
    for (let i = leaving.length - 1; i >= 0; i--) {
      const q = leaving[i]!, t = (now - q.start) / q.ms;
      if (t >= 1) { scene.remove(q.node); leaving.splice(i, 1); renderer.shadowMap.needsUpdate = true; continue; }
      q.node.rotation.x = -Math.min(1, t * 1.8) * (Math.PI / 2);
      if (t > 0.6) q.node.scale.setScalar(Math.max(0.01, (1 - t) / 0.4));
      busy = true;
    }
    return busy;
  }

  // ---------------------------------------------------------- the camera
  const eye = new THREE.Vector3();
  function aim(c: Cam) {
    camera.position.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist);
    camera.lookAt(c.x, 0, c.z);
    camera.updateMatrixWorld();
    round.forEach(q => { q.group.visible = q.nx * Math.sin(c.yaw) + q.nz * Math.cos(c.yaw) < 0.35; });
  }
  const v = new THREE.Vector3(), ray = new THREE.Raycaster(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const project = (x: number, y: number, z: number): P2 => { v.set(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; };
  function under(px: number, py: number) {
    ray.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, 1 - (py / h) * 2), camera);
    return ray.ray.intersectPlane(flat, eye) ? { x: eye.x, z: eye.z } : null;
  }
  const tidy = (c: Cam): Cam => ({ x: clamp(c.x, 0, place?.w ?? 0), z: clamp(c.z, 0, place?.h ?? 0), dist: clamp(c.dist, DIST[0], DIST[1]), yaw: c.yaw, pitch: clamp(c.pitch, PITCH[0], PITCH[1]) });
  /** Slides a camera over the ground so what's at one spot of the screen comes to another. */
  function slide(c: Cam, from: P2, to: P2): Cam {
    aim(c);
    const a = under(from.x, from.y), b = under(to.x, to.y);
    return a && b ? { ...c, x: c.x + a.x - b.x, z: c.z + a.z - b.z } : c;
  }
  function look(to: Cam, ms: number) {
    to = tidy(to);
    if (ms) glide = { from: { ...cam }, to, start: performance.now(), ms };
    else { glide = null; Object.assign(cam, to); }
    moved = true;
    draw();
  }
  const goal = (): Cam => ({ ...(glide ? glide.to : cam) });
  /** The nearest camera that has all of these points (on or above the ground) inside a part of the screen. */
  function fit(points: [number, number, number][], r: Rect, c: Cam, near: number = DIST[0]): Cam {
    const mid = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
    let lo = near, hi: number = DIST[1], best: Cam = c;
    for (let n = 0; n < 14; n++) {
      let q: Cam = { ...c, dist: n ? (lo + hi) / 2 : hi }, l = 0, t = 0, R = 0, b = 0;
      for (let k = 0; k < 4; k++) {
        aim(q);
        const ps = points.map(p => project(...p));
        l = Math.min(...ps.map(p => p.x)); R = Math.max(...ps.map(p => p.x)); t = Math.min(...ps.map(p => p.y)); b = Math.max(...ps.map(p => p.y));
        q = slide(q, { x: (l + R) / 2, y: (t + b) / 2 }, mid);
      }
      if (R - l <= r.right - r.left && b - t <= r.bottom - r.top) { hi = q.dist; best = q; } else if (n) lo = q.dist; else { best = q; break; }
    }
    aim(cam);
    return best;
  }

  // ---------------------------------------------------------- drawing
  let moved = true, walking = false;
  function draw() { if (!raf && !lost) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    if (!place || !canvas.isConnected || lost) return;
    const now = performance.now(), gap = now - last;
    last = now;
    // a device that can't keep up while things move gets a coarser picture
    // (a long gap counts only between frames that follow one another: otherwise nothing was moving)
    if (gap < (running ? 1500 : 250)) slow = gap > 45 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 12 && sharp > COARSE) { slow = 0; sharp = Math.max(COARSE, sharp * 0.75); renderer.setPixelRatio(sharp); onSharp?.(sharp); }
    if (glide) {
      const t = clamp((now - glide.start) / glide.ms, 0, 1), k = ease(t), a = glide.from, b = glide.to;
      (['x', 'z', 'dist', 'yaw', 'pitch'] as const).forEach(n => { cam[n] = a[n] + (b[n] - a[n]) * k; });
      if (t >= 1) glide = null;
      moved = true;
    }
    aim(cam);
    const busy = pose(now);
    if (busy || walking) renderer.shadowMap.needsUpdate = true; // and once more when they've stopped
    walking = busy;
    renderer.render(scene, camera);
    onFrame(moved);
    moved = false;
    running = busy || !!glide;
    if (running) raf = requestAnimationFrame(tick);
  }

  return {
    canvas, loaded, setPlace, setLive, setPatch, setFloor, setMarks, setUnits, carry, strike, look, goal, fit, draw,
    size(W: number, H: number) {
      if (W === w && H === h) return;
      // a panel opened or closed: hexes stay as large as they were
      if (W === w && h > 1) { const c = tidy({ ...goal(), dist: goal().dist * H / h }); glide = null; Object.assign(cam, c); }
      w = Math.max(1, W); h = Math.max(1, H);
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      moved = true; draw();
    },
    /** Lets go of the graphics chip: this picture won't be drawn again. */
    end() { lost = true; cancelAnimationFrame(raf); canvas.remove(); renderer.dispose(); renderer.forceContextLoss(); },
    /** What was under one spot of the screen moves to another. */
    drag(from: P2, to: P2) { look(slide(goal(), from, to), 0); },
    /** Closer (k > 1) or further, and round (turn, in radians), keeping what's at a spot of the screen there. */
    around(at: P2, k: number, turn: number, tilt = 0, ms = 0) {
      const c = goal(); aim(c);
      const a = under(at.x, at.y), n = tidy({ ...c, dist: c.dist / k, yaw: c.yaw + turn, pitch: c.pitch + tilt }); aim(n);
      const b = under(at.x, at.y); aim(cam);
      look(a && b ? { ...n, x: n.x + a.x - b.x, z: n.z + a.z - b.z } : n, ms);
    },
    /** Works out where things will be once everything has stopped moving, calls fn, and puts it all back. */
    rest<T>(fn: () => T): T {
      aim(goal());
      const out = fn();
      aim(cam);
      return out;
    },
    /** A hex's corners on the screen. */
    hex(i: number): P2[] { const z = zone(i), y = topOf(place!, z); return corners(HEX * 0.97).map(([x, d]) => project(z.x + x, y, z.z + d)); },
    middle(i: number): [number, number, number] { const z = zone(i); return [z.x, topOf(place!, z), z.z]; },
    /** A fighter on the screen: feet, chest and the top of the head, and how far off they are. `end`: where they're going rather than where they are. */
    unit(id: string, end = false) {
      const p = pieces.get(id); if (!p) return null;
      const o = end ? p.to : p.node.position, tall = (p.unit.down ? 0.2 : p.unit.bodies ? 0.36 : p.unit.pet ? 0.45 : TALL + 0.03) * p.size;
      const at = { feet: project(o.x, o.y, o.z), chest: project(o.x, o.y + tall * 0.6, o.z), head: project(o.x, o.y + tall, o.z), far: 0, at: [o.x, o.y, o.z] as [number, number, number], tall };
      at.far = camera.position.distanceTo(eye.set(o.x, o.y, o.z));
      return at;
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, moving: !!raf, sharp }),
  };
}
