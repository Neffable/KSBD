// Stand-ins for everything on a battle map but the fighters: what's round it, what the
// ground is cut from, and the things on it. A .glb in MODELS (map3d.ts) takes the place of a
// pillar or a barricade. Drawn from the same words as the flat map (things() in play-scene.js):
// a zone's ground, its prop, what's in it now, and for some its name.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRIGHT, HEX, Shape, hash, shade, steps } from './shape';

export type Zone = { i: number; x: number; z: number; t: string; name: string; prop: string; high: boolean };
/** walls: pairs of zones with a wall between them. */
export type Place = { key: string; w: number; h: number; bg: string; pit: boolean; own: boolean; grid: [number, number]; odd: number; zones: Zone[]; walls: [number, number][] };
/** What's in a zone at this moment: fires start and booths come down in the middle of a fight. */
export type Live = { i: number; prop: string; feats: { type: string; name: string; grade?: string; ev?: string }[] };
export type Kind = 'pillar' | 'barricade' | 'block' | '';

const BLOCK = 0.2, WALL = 0.46, OUT = 0.13, WET = -0.1;
export const isLow = (t: string) => t === 'water' || t === 'void' || t === 'mist';
/** An arena's own scenery, which whoever stands there leaves room for. */
export const kindOf = (p: Place, z: Zone): Kind => (!p.pit ? '' : z.prop === 'face' ? 'pillar' : z.prop === 'railing' ? 'barricade' : z.prop === 'stair' ? 'block' : '');
const raised = (p: Place, z: Zone) => (isLow(z.t) ? 0 : z.prop === 'stair' && (p.pit || z.high) ? BLOCK : !z.high || z.prop === 'hand' ? 0 : z.t === 'roof' ? 0.34 : 0.14);
/** How high a hex's top is, where it lights up and is tapped. */
export const topOf = raised;
/** How high whoever is in it stands: in the water, or below the edge of a drop. */
export const footOf = (p: Place, z: Zone) => (z.t === 'water' ? WET - 0.12 : isLow(z.t) ? -0.3 : raised(p, z));

const SIDES = [[1, 0], [0.5, 0.8660254], [-0.5, 0.8660254], [-1, 0], [-0.5, -0.8660254], [0.5, -0.8660254]] as const;
const HH = 2 / Math.sqrt(3);
const open = (p: Place) => p.bg === 'sky' || p.bg === 'mist' || p.bg === 'water';
function finder(p: Place) {
  const m = new Map<string, Zone>(), k = (x: number, z: number) => Math.round(x * 2) + ',' + Math.round((z / HH / 0.75) * 2);
  p.zones.forEach(z => m.set(k(z.x, z.z), z));
  return (x: number, z: number) => m.get(k(x, z));
}
/** The empty hexes inside the map's grid. */
export function gaps(p: Place) {
  const at = finder(p), out: { x: number; z: number }[] = [];
  for (let r = 0; r < p.grid[1]; r++) for (let c = 0; c < p.grid[0]; c++) {
    const x = c + 0.5 + ((r + p.odd) % 2) * 0.5, z = HH * (0.5 + 0.75 * r);
    if (!at(x, z)) out.push({ x, z });
  }
  return out;
}
/** Which way is out of the map from here: none if there's ground nearly all round. */
function outward(p: Place, z: Zone, at: (x: number, z: number) => Zone | undefined): [number, number] | null {
  let x = 0, y = 0, n = 0;
  SIDES.forEach(([a, b]) => { const o = at(z.x + a, z.z + b); if (o && !isLow(o.t)) { x -= a; y -= b; n++; } });
  const l = Math.hypot(x, y);
  return n > 5 || l < 0.3 ? null : [x / l, y / l];
}

// ------------------------------------------------------------ what the ground is cut from
const EARTH: Record<string, string> = { plank: '#6b4629', roof: '#4a3a34', ash: '#5b5555', slag: '#3a2620', cobble: '#6a625b', stone: '#7b6f62', tile: '#6f655c', mud: '#4d4036', straw: '#7a6238', blood: '#6b4038' };
/** The sides of the ground: a deck's hull or broken rock where there's a drop, and the banks of a pool. */
export function cuts(p: Place): THREE.Group {
  const s = new Shape(), at = finder(p), bare = open(p);
  p.zones.forEach(z => {
    if (isLow(z.t)) {
      if (bare) return;
      SIDES.forEach(([a, b], k) => { // the bank, going dark
        const o = at(z.x + a, z.z + b); if (o && isLow(o.t) && (o.t === 'water') === (z.t === 'water')) return;
        const turn = Math.atan2(a, b), n = z.t === 'water' ? 1 : 5;
        for (let q = 0; q < n; q++) s.add(new THREE.BoxGeometry(HEX * 1.02, 0.34, 0.03), shade('#6e6054', (0.85 + hash(z.i, k) * 0.2) * Math.pow(0.55, q)), z.x + a * 0.51, -0.18 - q * 0.34, z.z + b * 0.51, [0, turn, 0]);
      });
      return;
    }
    const c = EARTH[z.t] || '#6a625b', j = 0.85 + hash(z.i, 3) * 0.25;
    if (bare) {
      const deck = z.t === 'plank', deep = p.bg === 'water' ? 0.5 : deck ? 0.34 : 0.3;
      s.add(new THREE.CylinderGeometry(HEX, HEX * (deck ? 0.97 : 0.93), deep, 6), shade(c, j), z.x, -0.035 - deep / 2, z.z);
      if (p.bg !== 'water') { // it narrows to a keel, or to a root of rock
        const l = deck ? 0.3 : 0.35 + hash(z.i, 5) * 0.8;
        s.add(new THREE.CylinderGeometry(HEX * (deck ? 0.95 : 0.9), HEX * (deck ? 0.6 : 0.12), l, deck ? 6 : 7), shade(c, j * 0.62), z.x, -0.04 - deep - l / 2, z.z);
      }
      if (p.bg === 'sky') SIDES.forEach(([a, b]) => { // a low rim along the drop
        const o = at(z.x + a, z.z + b); if (o && !isLow(o.t)) return;
        s.box(HEX * 1.04, 0.05, 0.05, shade(deck ? '#a8703a' : '#b3a48e', j), z.x + a * 0.485, topOf(p, z) - 0.005, z.z + b * 0.485, [0, Math.atan2(a, b), 0]);
      });
    }
    const top = topOf(p, z);
    if (top) { // a raised hex; its top is painted like the rest of the ground
      s.add(new THREE.CylinderGeometry(HEX * 0.97, HEX * 0.99, top - 0.02, 6), shade(z.t === 'roof' ? '#5a4238' : z.t === 'plank' ? '#7d5533' : '#8f7f6c', j), z.x, (top - 0.02) / 2 - 0.002, z.z);
      if (z.prop === 'stair') [-1, 1].forEach(q => { s.box(0.12, top * 0.62, 0.34, '#a08f79', z.x + q * 0.52, 0, z.z); s.box(0.12, top * 0.3, 0.38, '#93826d', z.x + q * 0.62, 0, z.z); });
    }
  });
  return s.mesh();
}

// ------------------------------------------------------------ stand-ins: the things on it
function pillar(s: Shape, x: number, z: number, seed: number) {
  const st = (k: number) => shade('#a2917c', 0.8 + hash(seed, k) * 0.35);
  s.box(0.4, 0.09, 0.4, st(0), x, 0, z);
  const tall = 2 + Math.floor(hash(seed, 7) * 2);
  for (let k = 0; k < tall; k++) s.add(new THREE.CylinderGeometry(0.135, 0.145, 0.25, 9), st(k + 1), x + (hash(seed, k + 20) - 0.5) * 0.025, 0.09 + 0.125 + k * 0.25, z, [0, k, 0]);
  s.add(new THREE.CylinderGeometry(0.07, 0.135, 0.12, 7), st(5), x + 0.015, 0.09 + tall * 0.25 + 0.05, z, [0, 0, 0.2]);
  for (let k = 0; k < 3; k++) s.add(new THREE.DodecahedronGeometry(0.04 + hash(seed, k + 30) * 0.03), st(k + 9), x + Math.cos(k * 2.3 + seed) * 0.27, 0.03, z + Math.sin(k * 2.3 + seed) * 0.27);
}
function barricade(s: Shape, x: number, z: number, turn: number, seed: number) {
  const wood = (k: number) => shade('#8a6038', 0.7 + hash(seed, k) * 0.5), c = Math.cos(turn), n = Math.sin(turn);
  const at = (u: number, v: number) => [x + u * c + v * n, z - u * n + v * c] as const;
  for (let k = 0; k < 3; k++) { const p = at(0, 0); s.add(new THREE.BoxGeometry(0.72, 0.065, 0.035), wood(k), p[0], 0.08 + k * 0.085, p[1], [0, turn, (hash(seed, k + 9) - 0.5) * 0.12]); }
  for (let k = 0; k < 6; k++) {
    const p = at(-0.3 + k * 0.12, 0.05);
    s.add(new THREE.CylinderGeometry(0.004, 0.022, 0.4, 5), wood(k + 20), p[0], 0.17, p[1], [0.55, turn, (hash(seed, k + 30) - 0.5) * 0.3]);
  }
}

const WOOD = '#8a6038', DARKWOOD = '#5a3d26', ROCK = '#9a8b78', IRON = '#4d4744', GOLD = '#d2a245';
const CLOTHS = ['#8c1c14', '#2f6b73', '#b57a1f', '#6a2f62', '#5d7a3a'];
type Bits = { s: Shape; bright: Shape; flat: Shape; lamps: THREE.Vector3[]; smoke: THREE.Vector3[]; panes: { x: number; y: number; z: number; turn: number }[] };

function crate(s: Shape, x: number, z: number, a: number, turn: number, seed: number) {
  const c = shade(WOOD, 0.75 + hash(seed, 1) * 0.4);
  s.box(a, a, a, c, x, 0, z, [0, turn, 0]);
  [0.06, 0.8].forEach(y => s.box(a * 1.07, a * 0.13, a * 1.07, shade(WOOD, 1.15), x, a * y, z, [0, turn, 0]));
}
function barrel(s: Shape, x: number, z: number, r: number, h: number, seed = 0, y = 0) {
  s.add(new THREE.LatheGeometry([[0, 0], [r * 0.8, 0], [r, h * 0.5], [r * 0.8, h], [0, h]].map(q => new THREE.Vector2(q[0], q[1])), 10), shade(WOOD, 0.8 + hash(seed, 4) * 0.3), x, y, z);
  [0.2, 0.72].forEach(k => s.add(new THREE.CylinderGeometry(r * 0.985, r * 0.985, h * 0.08, 10), IRON, x, y + h * (k + 0.04), z));
}
function rocks(s: Shape, x: number, z: number, r: number, n: number, seed: number, big = 0.06, color = ROCK) {
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i) * 6.283, q = Math.sqrt(hash(seed + 1, i)) * r, k = big * (0.5 + hash(seed, i + 40) * 0.8);
    s.add(new THREE.DodecahedronGeometry(k), shade(color, 0.75 + hash(seed, i + 9) * 0.4), x + Math.cos(a) * q, k * 0.55, z + Math.sin(a) * q, [a, q * 9, 0]);
  }
}
function flames(b: Bits, x: number, z: number, tall: number, seed: number, y = 0) {
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + seed, h = tall * [1, 0.68, 0.76][k]!, r = tall * 0.2, X = x + (k ? Math.cos(a) * r * 0.9 : 0), Z = z + (k ? Math.sin(a) * r * 0.9 : 0);
    b.bright.add(new THREE.ConeGeometry(r, h, 6), k ? '#e8561a' : '#ff8a26', X, y + h / 2, Z, [hash(seed, k) * 0.3 - 0.15, a, hash(seed, k + 5) * 0.3 - 0.15]);
    b.bright.add(new THREE.ConeGeometry(r * 0.6, h * 0.6, 6), '#ffd257', X * 0.98 + x * 0.02, y + h * 0.3, Z + r * 0.5);
  }
}
function disc(b: Bits, x: number, z: number, r: number, color: string, y = 0.004, n = 14, seed = 1) { // a stain on the ground, uneven at the edge
  const o = new THREE.Shape();
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, q = r * (0.78 + hash(seed, k) * 0.3); if (k) o.lineTo(Math.cos(a) * q, Math.sin(a) * q); else o.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  b.flat.add(new THREE.ShapeGeometry(o).rotateX(-Math.PI / 2), color, x, y, z);
}
function post(s: Shape, x: number, z: number, h: number, r: number, color: string | THREE.Color, y = 0) { s.add(new THREE.CylinderGeometry(r, r * 1.1, h, 7), color, x, y + h / 2, z); }
function bar(s: Shape, a: THREE.Vector3, b: THREE.Vector3, r: number, color: string | THREE.Color) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.75, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  s.add(g, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
function lantern(b: Bits, x: number, y: number, z: number) {
  b.bright.add(new THREE.CylinderGeometry(0.04, 0.03, 0.08, 6), '#ffd98a', x, y, z);
  b.s.add(new THREE.ConeGeometry(0.062, 0.05, 6), '#2b2625', x, y + 0.065, z).add(new THREE.CylinderGeometry(0.036, 0.036, 0.015, 6), '#2b2625', x, y - 0.045, z);
  b.lamps.push(new THREE.Vector3(x, y, z));
}
function stall(b: Bits, x: number, z: number, seed: number) {
  const s = b.s, c = CLOTHS[seed % CLOTHS.length]!;
  s.box(0.56, 0.17, 0.18, shade(WOOD, 0.9), x, 0, z);
  for (let k = 0; k < 9; k++) s.add(new THREE.IcosahedronGeometry(0.03, 0), shade(CLOTHS[Math.floor(hash(seed, k) * 5)]!, 1.35), x - 0.22 + (k % 5) * 0.11, 0.19, z + (k < 5 ? 0.04 : -0.03));
  [-0.27, 0.27].forEach(q => { post(s, x + q, z + 0.1, 0.44, 0.012, DARKWOOD); post(s, x + q, z - 0.12, 0.54, 0.012, DARKWOOD); });
  for (let k = 0; k < 6; k++) s.add(new THREE.BoxGeometry(0.105, 0.014, 0.31), k % 2 ? '#e2d3b2' : c, x - 0.2625 + k * 0.105, 0.5, z, [0.4, 0, 0]);
}
function table(s: Shape, x: number, z: number, color: string, seed: number) {
  post(s, x, z, 0.17, 0.03, DARKWOOD);
  s.add(new THREE.CylinderGeometry(0.145, 0.145, 0.025, 14), WOOD, x, 0.18, z).add(new THREE.CylinderGeometry(0.125, 0.125, 0.012, 14), color, x, 0.196, z);
  for (let k = 0; k < 4; k++) s.box(0.028, 0.02, 0.028, k % 2 ? '#f0e4c8' : '#d2a245', x + (hash(seed, k) - 0.5) * 0.16, 0.2, z + (hash(seed, k + 5) - 0.5) * 0.16, [0, k, 0]);
}
function hut(b: Bits, x: number, z: number, w: number, d: number, h: number, roof: string) {
  b.s.box(w, h, d, '#8d6c49', x, 0, z); b.s.box(w * 0.42, h * 0.38, 0.012, '#1d1410', x, h * 0.38, z + d / 2);
  [-1, 1].forEach(e => b.s.box(0.03, h, 0.03, DARKWOOD, x + (e * w) / 2, 0, z + d / 2));
  gable(b.s, x, h, z, w * 1.16, d * 1.2, 0.17, roof, 0);
}
/** A ridged roof: w along the ridge, d across it. */
function gable(s: Shape, x: number, y: number, z: number, w: number, d: number, h: number, color: string | THREE.Color, turn: number) {
  const o = new THREE.Shape(); o.moveTo(-d / 2, 0); o.lineTo(0, h); o.lineTo(d / 2, 0); o.closePath();
  s.add(new THREE.ExtrudeGeometry(o, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2), color, x, y, z, [0, turn, 0]);
}
function flight(s: Shape, x: number, z: number, w: number, d: number, h: number, turn: number) { // steps, climbing along +z before the turn
  const n = 5, g = (k: number) => ((k + 0.5) / n - 0.5) * d;
  for (let k = 0; k < n; k++) s.box(w, (h * (k + 1)) / n, d / n, shade(ROCK, 0.8 + hash(k, 3) * 0.3), x + Math.sin(turn) * g(k), 0, z + Math.cos(turn) * g(k), [0, turn, 0]);
}
function tree(s: Shape, x: number, z: number, seed: number) {
  let n = 0;
  const grow = (a: THREE.Vector3, yaw: number, lean: number, l: number, r: number, deep: number) => {
    const b = a.clone().add(new THREE.Vector3(Math.sin(lean) * Math.cos(yaw) * l, Math.cos(lean) * l, Math.sin(lean) * Math.sin(yaw) * l));
    bar(s, a, b, r, '#4b3b35'); n++;
    if (deep) for (let k = 0; k < 3 - (deep % 2); k++) grow(b, yaw + k * 2.2 + hash(seed, n) * 1.2, lean * 0.4 + 0.45 + hash(seed, n + 30) * 0.3, l * 0.7, r * 0.66, deep - 1);
    else for (let k = 0; k < 2; k++) s.add(new THREE.ConeGeometry(0.022, 0.1, 3), '#c9c4bd', b.x + (hash(seed, n + k) - 0.5) * 0.06, b.y + 0.02, b.z, [hash(n, k) * 6, hash(n, k + 4) * 6, 0]); // its leaves are blades
  };
  grow(new THREE.Vector3(x, 0, z), seed, 0.08, 0.3, 0.035, 3);
}
function person(s: Shape, x: number, z: number, seed: number) {
  const c = shade(ROBES[Math.floor(hash(seed, 1) * ROBES.length)]!, 1.15), k = 0.9 + hash(seed, 2) * 0.35;
  s.add(new THREE.CylinderGeometry(0.03 * k, 0.07 * k, 0.24 * k, 7), c, x, 0.12 * k, z).add(new THREE.IcosahedronGeometry(0.042 * k, 1), shade('#c39a78', 0.7 + hash(seed, 3) * 0.5), x, 0.28 * k, z);
}
function carcass(s: Shape, x: number, y: number, z: number, seed: number) {
  post(s, x, z, 0.08, 0.005, IRON, y - 0.08);
  s.add(new THREE.SphereGeometry(0.07, 8, 7).scale(0.85, 2, 0.6), shade('#a5473a', 0.85 + hash(seed, 1) * 0.3), x, y - 0.2, z);
  for (let k = 0; k < 3; k++) s.box(0.075, 0.012, 0.012, '#e0c6ae', x, y - 0.26 + k * 0.045, z + 0.043);
}
function fountain(b: Bits, x: number, z: number, r: number) {
  b.s.add(new THREE.LatheGeometry([[r, 0], [r, 0.15], [r * 0.84, 0.15], [r * 0.84, 0.05], [0, 0.05]].map(q => new THREE.Vector2(q[0], q[1])), 12), ROCK, x, 0, z);
  b.flat.add(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.01, 12), '#2f7f88', x, 0.11, z).add(new THREE.TorusGeometry(r * 0.55, 0.008, 4, 16).rotateX(Math.PI / 2), '#9fd2d0', x, 0.118, z);
  post(b.s, x, z, 0.32, r * 0.13, shade(ROCK, 1.1)); b.s.add(new THREE.CylinderGeometry(r * 0.42, r * 0.12, 0.05, 10), ROCK, x, 0.33, z);
}
function godFace(s: Shape, x: number, y: number, z: number) {
  const c = '#8d8075';
  s.add(new THREE.SphereGeometry(0.42, 16, 10).scale(0.85, 0.42, 1.08), c, x, y, z);
  s.add(new THREE.ConeGeometry(0.06, 0.26, 5).rotateX(-Math.PI / 2).scale(1, 0.8, 1), shade(c, 1.12), x, y + 0.19, z + 0.03);
  [-1, 1].forEach(e => { s.add(new THREE.SphereGeometry(0.062, 8, 6).scale(1.3, 0.4, 0.7), '#1b1517', x + e * 0.14, y + 0.165, z - 0.1); s.box(0.15, 0.03, 0.035, shade(c, 1.1), x + e * 0.14, y + 0.17, z - 0.17, [0, -e * 0.15, 0]); });
  s.add(new THREE.SphereGeometry(0.1, 8, 6).scale(1.2, 0.35, 0.4), '#1b1517', x, y + 0.13, z + 0.26);
}
function shrine(b: Bits, x: number, z: number) {
  const s = b.s; s.box(0.5, 0.05, 0.4, ROCK, x, 0, z); s.box(0.42, 0.05, 0.32, shade(ROCK, 1.15), x, 0.05, z);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(q => post(s, x + q[0]! * 0.15, z + q[1]! * 0.1, 0.3, 0.018, '#a5281c', 0.1));
  [[0.36, 0.13, 0.4], [0.24, 0.13, 0.52]].forEach(q => s.add(new THREE.ConeGeometry(q[0], q[1], 4).rotateY(Math.PI / 4), '#93261b', x, q[2]! + 0.06, z));
  s.add(new THREE.SphereGeometry(0.05, 8, 6), GOLD, x, 0.17, z).add(new THREE.SphereGeometry(0.032, 8, 6), GOLD, x, 0.24, z);
  b.lamps.push(new THREE.Vector3(x, 0.2, z + 0.1));
}
function rail(s: Shape, x: number, z: number, a: number, b: number, y: number) { // along one side of a hex
  const cx = x + a * 0.45, cz = z + b * 0.45, tx = -b, tz = a;
  [-0.26, 0, 0.26].forEach(q => post(s, cx + tx * q, cz + tz * q, 0.24, 0.02, DARKWOOD, y));
  [0.1, 0.22].forEach(h => s.box(HEX, 0.028, 0.03, shade(WOOD, 1.05), cx, y + h, cz, [0, Math.atan2(a, b), 0]));
}
/** A door with no wall to be in: a stone arch with light in it. */
function arch(b: Bits, x: number, z: number, turn: number) {
  const c = Math.cos(turn), n = Math.sin(turn);
  [-1, 1].forEach(e => { b.s.box(0.09, 0.56, 0.11, ROCK, x + e * 0.2 * c, 0, z - e * 0.2 * n, [0, turn, 0]); });
  b.s.box(0.58, 0.1, 0.14, shade(ROCK, 1.12), x, 0.56, z, [0, turn, 0]);
  b.bright.box(0.31, 0.56, 0.02, '#c98d3e', x, 0, z, [0, turn, 0]);
  b.lamps.push(new THREE.Vector3(x, 0.3, z));
}

/** Everything that stands on the hexes, as it is now. `own` has models that take a stand-in's place. */
export function props(p: Place, live: Live[], own: Map<string, THREE.Group>, glow: THREE.Texture): THREE.Group {
  const b: Bits = { s: new Shape(), bright: new Shape(), flat: new Shape(), lamps: [], smoke: [], panes: [] }, s = b.s, out = new THREE.Group(), at = finder(p);
  live.forEach(l => {
    const z = p.zones.find(q => q.i === l.i)!, { x, z: y, name: n, t } = z, seed = z.i + 1, f = (k: string) => l.feats.find(q => q.type === k), kind = kindOf(p, z);
    const ax = x - p.w / 2, ay = y - p.h / 2, al = Math.hypot(ax, ay), ux = al < 0.3 ? 0 : ax / al, uy = al < 0.3 ? 0 : ay / al;
    if (isLow(t)) { if (z.prop === 'face') godFace(s, x, -0.55, y); return; }
    const burning = l.feats.some(q => q.type === 'hazard' && (q.ev === 'fire' || /fire|burn/i.test(q.name))), fell = l.feats.some(q => q.ev === 'collapse'), cover = f('cover'), hazard = f('hazard'), rough = f('difficult'), top = topOf(p, z);
    // sides with no ground past them, for whatever stands along an edge
    const edges = SIDES.filter(([a, c]) => { const o = at(x + a, y + c); return !o || isLow(o.t); }), way = outward(p, z, at) || [0, -1];
    const drops = SIDES.filter(([a, c]) => { const o = at(x + a, y + c); return o && isLow(o.t); }), brink = drops.length ? drops : edges; // bollards only along the drop, if there is one
    let prop = l.prop, used = true;
    if (l.feats.some(q => q.ev === 'smoke' || (q.type === 'conceal' && /smoke|steam|fog/i.test(q.name)))) b.smoke.push(new THREE.Vector3(x, top + 0.2, y));
    if (fell) {
      rocks(s, x, y, 0.4, 6, seed);
      for (let k = 0; k < 7; k++) s.box(0.4, 0.022, 0.06, shade(WOOD, 0.7 + hash(seed, k) * 0.5), x + (hash(seed, k + 9) - 0.5) * 0.6, 0.01 + k * 0.012, y + (hash(seed, k + 19) - 0.5) * 0.6, [0, hash(seed, k) * 3.1, (hash(seed, k + 3) - 0.5) * 0.3]);
    }
    if (burning) {
      const pit = p.pit || /pit/i.test(n) || (p.own && !cover && !prop);
      disc(b, x, y, pit ? 0.3 : 0.5, '#1c1210', 0.004, 14, seed);
      if (pit) { for (let k = 0; k < 11; k++) s.add(new THREE.DodecahedronGeometry(0.055), shade(ROCK, 0.7 + hash(seed, k) * 0.4), x + Math.cos(k * 0.571) * 0.31, 0.03, y + Math.sin(k * 0.571) * 0.31, [k, k, 0]); flames(b, x, y, 0.3, seed); flames(b, x + 0.12, y - 0.08, 0.2, seed + 2); }
      else [[-0.34, 0.1], [0.05, 0.36], [0.35, 0.08], [-0.2, -0.32], [0.22, -0.3], [-0.36, -0.14]].forEach((q, k) => flames(b, x + q[0]!, y + q[1]!, 0.26 + hash(seed, k) * 0.14, seed * 3 + k));
      b.lamps.push(new THREE.Vector3(x, 0.2, y), new THREE.Vector3(x + 0.15, 0.3, y - 0.1));
      if (prop === 'stall' || prop === 'rubbish') prop = '';
    } else if (hazard && !fell) {
      if (/spike/i.test(hazard.name)) for (let k = 0; k < 19; k++) { const r = k < 7 ? 0.17 : 0.37, a = k < 7 ? (k / 6) * 6.283 : (k / 12) * 6.283; s.add(new THREE.ConeGeometry(0.028, 0.24, 6), '#a9a29c', x + (k ? Math.cos(a) * r : 0), 0.12, y + (k ? Math.sin(a) * r : 0), [(hash(seed, k) - 0.5) * 0.4, 0, (hash(seed, k + 20) - 0.5) * 0.4]); }
      else if (/oil/i.test(hazard.name)) { disc(b, x, y, 0.44, '#120d0b', 0.004, 14, seed); disc(b, x + 0.08, y - 0.06, 0.2, '#4a3520', 0.006, 10, seed + 1); }
    }
    const model = kind && own.get(kind);
    if (model) { const c = model.clone(); c.position.set(x + ux * 0.26, 0, y + uy * 0.26); c.rotation.y = Math.atan2(ux, uy); out.add(c); }
    else if (kind === 'pillar') pillar(s, x + ux * 0.24, y + uy * 0.24, seed);
    else if (kind === 'barricade') barricade(s, x - ux * 0.3, y - uy * 0.3, Math.atan2(-ux, -uy), seed);
    else if (kind === 'block') { /* the raised hex itself */ }
    else if (prop === 'railing') { if (edges.length) edges.forEach(e => rail(s, x, y, e[0], e[1], top)); else barricade(s, x, y - 0.3, 0, seed); }
    else if (prop === 'edge') brink.forEach(([a, c]) => [-0.17, 0.17].forEach(q => { const X = x + a * 0.43 - c * q, Z = y + c * 0.43 + a * q; post(s, X, Z, 0.17, 0.035, shade(ROCK, 0.8), top); s.add(new THREE.SphereGeometry(0.042, 8, 6), ROCK, X, top + 0.18, Z); }));
    else if (prop === 'stall') {
      if (/table|bar\b|block|floor/i.test(n)) { const c = /block/i.test(n) ? '#8c2a1e' : '#1f5a3f'; table(s, x + 0.3, y - 0.2, c, seed); table(s, x - 0.3, y + 0.16, c, seed + 1); }
      else if (/cart/i.test(n)) { s.box(0.5, 0.05, 0.28, WOOD, x, 0.12, y - 0.3); [-1, 1].forEach(e => { s.box(0.5, 0.1, 0.02, DARKWOOD, x, 0.17, y - 0.3 + e * 0.14); [-0.15, 0.15].forEach(q => s.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12).rotateX(Math.PI / 2), DARKWOOD, x + q, 0.1, y - 0.3 + e * 0.17)); }); s.box(0.36, 0.13, 0.2, '#c9b48a', x, 0.17, y - 0.3); }
      else if (/bin|crate/i.test(n)) { crate(s, x + 0.26, y - 0.26, 0.24, 0.2, seed); crate(s, x + 0.02, y - 0.35, 0.18, -0.4, seed + 3); barrel(s, x - 0.27, y - 0.27, 0.1, 0.26, seed); }
      else stall(b, x, y - 0.3, seed);
    } else if (prop === 'booth') { if (/table/i.test(n)) { table(s, x + 0.28, y - 0.2, '#6b5838', seed); table(s, x - 0.28, y - 0.24, '#6b5838', seed + 1); } else hut(b, x + 0.02, y - 0.3, 0.42, 0.28, 0.4, '#8c2a1c'); }
    else if (prop === 'rubbish') {
      if (/cairn|stone|broken/i.test(n)) { for (let k = 0; k < 5; k++) s.add(new THREE.DodecahedronGeometry(0.13 - k * 0.02), shade(ROCK, 0.8 + hash(seed, k) * 0.35), x + 0.26, 0.08 + k * 0.12, y - 0.24, [k, k * 2, 0]); rocks(s, x + 0.2, y - 0.2, 0.24, 5, seed); }
      else if (/rubble/i.test(n) || (rough && p.pit)) rocks(s, x, y, 0.42, 16, seed, 0.07);
      else if (/barrel/i.test(n)) { barrel(s, x + 0.3, y - 0.2, 0.1, 0.27, seed); barrel(s, x + 0.08, y - 0.33, 0.1, 0.27, seed + 1); barrel(s, x - 0.3, y - 0.2, 0.1, 0.27, seed + 2); }
      else { crate(s, x + 0.27, y - 0.22, 0.24, 0.3, seed); crate(s, x + 0.03, y - 0.35, 0.18, -0.2, seed + 1); s.add(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.85, 1), '#6f6a4a', x - 0.26, 0.07, y - 0.26); }
    } else if (prop === 'stair') { if (!top) flight(s, x + way[0] * 0.28, y + way[1] * 0.28, 0.46, 0.34, 0.34, Math.atan2(way[0], way[1])); }
    else if (prop === 'lamp') {
      if (/fire/i.test(n)) { rocks(s, x + 0.26, y - 0.22, 0.1, 5, seed); flames(b, x + 0.26, y - 0.22, 0.2, seed); b.lamps.push(new THREE.Vector3(x + 0.26, 0.15, y - 0.22)); }
      else if (/bell/i.test(n)) { [-0.15, 0.15].forEach(q => post(s, x + q, y - 0.3, 0.62, 0.02, DARKWOOD)); s.box(0.4, 0.035, 0.05, '#93261b', x, 0.62, y - 0.3); s.add(new THREE.LatheGeometry([[0, 0.2], [0.05, 0.19], [0.065, 0.08], [0.1, 0]].map(q => new THREE.Vector2(q[0], q[1])), 12), GOLD, x, 0.4, y - 0.3); }
      else if (/stage/i.test(n)) [-0.3, 0, 0.3].forEach(q => lantern(b, x + q, top + 0.09, y + 0.38 - Math.abs(q) * 0.5));
      else { post(s, x + 0.33, y - 0.2, 0.72, 0.016, '#2b2625', top); lantern(b, x + 0.33, top + 0.77, y - 0.2); }
    } else if (prop === 'crowd') for (let k = 0; k < 13; k++) { const a = (k / 13) * 6.283 + hash(seed, k) * 0.3, r = 0.37 + hash(seed, k + 30) * 0.09; person(s, x + Math.cos(a) * r, y + Math.sin(a) * r, seed * 20 + k); }
    else if (prop === 'hooks') { [-0.4, 0.4].forEach(q => post(s, x + q, y - 0.28, 0.66, 0.016, IRON)); s.box(0.86, 0.025, 0.025, IRON, x, 0.64, y - 0.28); [-0.27, 0, 0.27].forEach((q, k) => carcass(s, x + q, 0.64, y - 0.28, seed + k)); }
    else if (prop === 'tree') { tree(s, x - 0.27, y - 0.24, seed); tree(s, x + 0.3, y - 0.12, seed + 5); }
    else if (prop === 'tent') [[0.24, -0.26, 0], [-0.3, -0.12, 0.6]].forEach((q, k) => { gable(s, x + q[0]!, 0, y + q[1]!, 0.34, 0.4, 0.36, ['#a88a5c', '#7d4334', '#6d7568'][(seed + k) % 3]!, q[2]! + Math.PI / 2); s.add(new THREE.ConeGeometry(0.07, 0.22, 3), '#1b1413', x + q[0]! + Math.sin(q[2]!) * 0.165, 0.1, y + q[1]! + Math.cos(q[2]!) * 0.165, [0, q[2]!, 0]); });
    else if (prop === 'shrine') shrine(b, x, y - 0.28);
    else if (prop === 'hand' && /finger/i.test(n)) { // one finger, as wide as a tower, a little bent
      [[0, 0.16, 0.34], [0.03, 0.46, 0.28], [0.1, 0.74, 0.2]].forEach((q, k) => s.add(new THREE.CapsuleGeometry(0.17 - k * 0.015, q[2]!, 5, 12), shade('#a3978c', 0.9 + k * 0.07), x, q[1]! + 0.06, y - 0.26 + q[0]!, [k * 0.17, 0, 0]));
      s.add(new THREE.SphereGeometry(0.1, 10, 8).scale(0.95, 1.3, 0.35), '#cfc3b2', x, 0.86, y - 0.01, [0.25, 0, 0]);
    } else if (prop === 'hand') { for (let k = 0; k < 4; k++) s.add(new THREE.CapsuleGeometry(0.075, [0.34, 0.5, 0.46, 0.28][k]!, 4, 10), shade('#a3978c', 0.92 + k * 0.05), x - 0.27 + k * 0.18, [0.2, 0.28, 0.26, 0.16][k]!, y - 0.3, [-0.18, 0, 0.12 - k * 0.08]); s.add(new THREE.CapsuleGeometry(0.075, 0.2, 4, 10), '#94887e', x - 0.42, 0.1, y - 0.02, [0, 0, 0.5]); }
    else if (prop === 'face') pillar(s, x + ux * 0.26, y + uy * 0.26, seed);
    else if (prop === 'door') { if (!gateSide(p, z, way)) arch(b, x + way[0] * 0.33, y + way[1] * 0.33, Math.atan2(way[0], way[1])); }
    else if (prop === 'smoke') {
      if (t === 'plank') { s.add(new THREE.LatheGeometry([[0.13, 0], [0.13, 0.46], [0.155, 0.46], [0.155, 0.52], [0.1, 0.52], [0.1, 0.4], [0, 0.4]].map(q => new THREE.Vector2(q[0], q[1])), 12), '#b07a35', x + 0.26, 0, y - 0.22); b.smoke.push(new THREE.Vector3(x + 0.2, 0.55, y - 0.2)); }
      else if (/curtain|booth|silk/i.test(n)) curtains(s, x, y, seed);
      else if (!p.pit) { [[-0.28, 0.2], [0.3, 0.14], [-0.2, -0.3]].forEach((q, k) => s.add(new THREE.SphereGeometry(0.11, 9, 6).scale(1.1, 0.45, 1), CLOTHS[(seed + k) % 5]!, x + q[0]!, 0.045, y + q[1]!)); s.add(new THREE.LatheGeometry([[0.06, 0], [0.075, 0.07], [0.02, 0.13], [0.015, 0.26], [0.035, 0.29], [0, 0.29]].map(q => new THREE.Vector2(q[0], q[1])), 9), GOLD, x + 0.22, 0, y - 0.28); b.smoke.push(new THREE.Vector3(x + 0.2, 0.35, y - 0.26)); }
    } else used = false;
    if (t === 'slag') b.lamps.push(new THREE.Vector3(x, 0.08, y));
    if (/maze/i.test(rough?.name || '')) [0, 2, 4].forEach(k => { if (hash(seed, k) > 0.55) return; const [a, c] = SIDES[(k + seed) % 6]!; b.panes.push({ x: x + a * 0.47, y: top, z: y + c * 0.47, turn: Math.atan2(a, c) }); });
    if (used || burning) return;
    if (/curtain/i.test(f('conceal')?.name || '')) curtains(s, x, y, seed);
    else if (cover) {
      if (/fountain/i.test(n)) fountain(b, x, y - 0.24, 0.24);
      else if (/banner/i.test(n)) [-0.3, 0, 0.3].forEach((q, k) => { const Z = y - 0.34 + Math.abs(q) * 0.3, c = CLOTHS[(seed + k) % 5]!; post(s, x + q, Z, 0.78, 0.013, DARKWOOD, top); s.box(0.2, 0.014, 0.014, DARKWOOD, x + q, top + 0.74, Z + 0.015); s.box(0.17, 0.46, 0.012, c, x + q, top + 0.28, Z + 0.02); s.box(0.07, 0.07, 0.016, GOLD, x + q, top + 0.5, Z + 0.021, [0, 0, 0.785]); });
      else if (/hand|palm|wrist|knuckle/i.test(n)) { s.add(new THREE.SphereGeometry(0.2, 9, 7), '#a3978c', x + 0.24, 0.08, y - 0.22); s.add(new THREE.SphereGeometry(0.14, 9, 7), '#94887e', x - 0.24, 0.05, y - 0.26); }
      else if (/wall/i.test(n)) for (let k = 0; k < 5; k++) s.box(0.16, 0.18 + hash(seed, k) * 0.12, 0.1, shade(ROCK, 0.8 + hash(seed, k + 7) * 0.3), x - 0.33 + k * 0.165, 0, y - 0.3);
      else if (cover.grade === 'heavy' || /rack|counter|bench/i.test(n)) { s.box(0.62, 0.34, 0.15, DARKWOOD, x, 0, y - 0.32); [0.05, 0.19].forEach((h, r) => { for (let k = 0; k < 5; k++) s.box(0.09, 0.1, 0.02, CLOTHS[(k + r + seed) % 5]!, x - 0.23 + k * 0.115, h, y - 0.24); }); crate(s, x - 0.38, y - 0.08, 0.17, 0.2, seed); }
      else if (t === 'plank' || /box|booth/i.test(n)) [-0.32, 0.32].forEach(q => { s.box(0.15, 0.1, 0.3, '#8c1c14', x + q, top, y - 0.08); s.box(0.045, 0.27, 0.32, shade(WOOD, 0.8), x + q * 1.22, top, y - 0.08); });
      else { crate(s, x + 0.26, y - 0.24, 0.24, 0.12, seed); crate(s, x + 0.03, y - 0.35, 0.17, -0.35, seed + 2); }
    } else if (/fountain/i.test(n)) fountain(b, x, y - 0.24, 0.22);
    else if (rough && !fell && !/maze/i.test(rough.name) && t !== 'blood' && t !== 'mud') rocks(s, x, y, 0.42, 12, seed);
  });
  p.walls.forEach(([a, c]) => { // walls a player put between two hexes
    const u = p.zones.find(z => z.i === a), v = p.zones.find(z => z.i === c); if (!u || !v) return;
    s.box(HEX * 1.08, 0.36, 0.09, '#94846f', (u.x + v.x) / 2, 0, (u.z + v.z) / 2, [0, Math.atan2(v.x - u.x, v.z - u.z), 0]).box(HEX * 1.1, 0.04, 0.13, '#b9a78c', (u.x + v.x) / 2, 0.36, (u.z + v.z) / 2, [0, Math.atan2(v.x - u.x, v.z - u.z), 0]);
  });
  out.add(s.mesh(), b.flat.mesh(null), b.bright.mesh(null, BRIGHT));
  if (b.panes.length) {
    const g = mergeGeometries(b.panes.map(q => new THREE.BoxGeometry(HEX * 0.98, 0.6, 0.015).rotateY(q.turn).translate(q.x, q.y + 0.3, q.z)));
    out.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#bfe6ee', transparent: true, opacity: 0.2, depthWrite: false })));
  }
  light(out, b.lamps, glow, '#ff9a3c', 0.95, true);
  b.smoke.forEach((v, i) => { const puffs: THREE.Vector3[] = []; for (let k = 0; k < 7; k++) puffs.push(new THREE.Vector3(v.x + (hash(i, k) - 0.5) * 0.75, v.y + hash(i, k + 9) * 0.5, v.z + (hash(i, k + 19) - 0.5) * 0.75)); light(out, puffs, glow, '#d9d2cb', 0.95, false); });
  return out;
}
function curtains(s: Shape, x: number, z: number, seed: number) {
  const c = CLOTHS[(seed % 2) * 3]!;
  [-0.44, 0.44].forEach(q => post(s, x + q, z - 0.3, 0.66, 0.014, GOLD)); s.box(0.92, 0.022, 0.022, GOLD, x, 0.65, z - 0.3);
  for (let k = 0; k < 11; k++) { if (k === 5) continue; s.add(new THREE.CylinderGeometry(0.03, 0.042, 0.6, 6), shade(c, 0.85 + (k % 2) * 0.35), x - 0.4 + k * 0.08, 0.34, z - 0.3); }
}
function light(to: THREE.Group, at: THREE.Vector3[], glow: THREE.Texture, color: string, size: number, add: boolean) {
  if (!at.length) return;
  const m = new THREE.SpriteMaterial({ map: glow, color, depthWrite: false, transparent: true, opacity: add ? 1 : 0.75, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  at.forEach(v => { const g = new THREE.Sprite(m); g.position.copy(v); g.scale.setScalar(size); g.renderOrder = 6; to.add(g); });
}

// ------------------------------------------------------------ stand-ins: what's round it
/** The side of the map a door zone opens through, as [nx, nz], or null if it has no wall to be in. */
function gateSide(p: Place, z: Zone, way: readonly [number, number]): [number, number] | null {
  if (open(p)) return null;
  const all: [number, number, number][] = [[-1, 0, z.x], [1, 0, p.w - z.x], [0, -1, z.z], [0, 1, p.h - z.z]];
  const best = all.filter(q => q[2] < 1.1 && (q[0] * way[0] + q[1] * way[1] > 0.3 || q[2] < 0.7)).sort((a, b) => b[0] * way[0] + b[1] * way[1] - (a[0] * way[0] + a[1] * way[1]))[0];
  return best ? [best[0], best[1]] : null;
}
export function surround(p: Place, glow: THREE.Texture, foot: Shape): Wall[] {
  if (p.pit) return arena(p, glow, foot);
  if (open(p)) return [];
  return p.bg === 'roof' ? street(p, glow, foot) : room(p, glow, foot);
}
type Side = { nx: number; nz: number; s: Shape; bright: Shape; lamps: THREE.Vector3[]; long: number; doors: number[]; at: (u: number, out: number) => [number, number]; turn: number };
/** The four sides of a rectangle round the map. u runs along a side from its middle, out away from it. */
function four(p: Place, gap: number): Side[] {
  const mx = p.w / 2, mz = p.h / 2, find = finder(p), doors = p.zones.filter(z => z.prop === 'door' && !isLow(z.t)).map(z => ({ z, side: gateSide(p, z, outward(p, z, find) || [0, -1]) }));
  return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(q => {
    const nx = q[0]!, nz = q[1]!, half = (nx ? mx : mz) + gap;
    return { nx, nz, s: new Shape(), bright: new Shape(), lamps: [], long: (nx ? p.h : p.w) + 2 * gap, turn: Math.atan2(nx, nz),
      at: (u, out) => [mx + nx * (half + out) + (nx ? 0 : u), mz + nz * (half + out) + (nx ? u : 0)],
      doors: doors.filter(d => d.side && d.side[0] === nx && d.side[1] === nz).map(d => (nx ? d.z.z - mz : d.z.x - mx)) };
  });
}
function finish(sides: Side[], glow: THREE.Texture): Wall[] {
  return sides.map(q => { const group = q.s.mesh(); if (!q.bright.empty) group.add(q.bright.mesh(null, BRIGHT)); light(group, q.lamps, glow, '#ff9a3c', 0.6, true); return { nx: q.nx, nz: q.nz, group }; });
}
/** Indoors: stone walls, doors in them, a torch here and there. */
function room(p: Place, glow: THREE.Texture, foot: Shape): Wall[] {
  const TALL = 0.74, sides = four(p, 0.12), wood = p.zones.filter(z => z.t === 'plank').length > p.zones.length / 2;
  sides.forEach((q, i) => {
    const n = Math.round(q.long / 0.42), w = q.long / n, clear = (u: number) => q.doors.every(d => Math.abs(d - u) > 0.24 + w / 2);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) * w - q.long / 2, [x, z] = q.at(u, 0.1);
      foot.box(q.nx ? 0.2 : w, 0.3, q.nx ? w : 0.2, shade('#6b5d51', 0.85 + hash(k, i) * 0.2), x, -0.32, z);
      if (!clear(u)) continue;
      for (let r = 0; r < 3; r++) q.s.box(w * 1.02, TALL / 3, 0.2, shade(wood ? '#7b5a3c' : '#87786a', 0.74 + hash(k * 3 + r, i) * 0.28), x, (r * TALL) / 3, z, [0, q.turn, 0]);
      if (k % 5 === 2) { const [tx, tz] = q.at(u, -0.04); q.s.box(0.03, 0.12, 0.03, IRON, tx, 0.36, tz); q.bright.add(new THREE.ConeGeometry(0.035, 0.12, 6), '#ffb347', tx, 0.54, tz); const [lx, lz] = q.at(u, -0.2); q.lamps.push(new THREE.Vector3(lx, 0.55, lz)); }
    }
    q.doors.forEach(d => {
      const t = [0, q.turn, 0] as [number, number, number], e = 0.21 + w / 4 + 0.02;
      const put = (u: number, o: number, y: number, a: number, h: number, dd: number, c: string | THREE.Color) => { const [X, Z] = q.at(d + u, 0.1 + o); q.s.box(a, h, dd, c, X, y, Z, t); };
      put(0, 0, TALL * 0.86, e * 2 + 0.3, TALL * 0.16, 0.24, '#a08f79');
      [-1, 1].forEach(m => put(m * (e + 0.06), 0, 0, 0.2, TALL * 0.88, 0.24, '#a08f79'));
      put(0, 0, 0, e * 2, TALL * 0.86, 0.06, '#6d4527'); [0.14, 0.46].forEach(h => put(0, -0.035, h, e * 1.9, 0.035, 0.02, IRON)); put(e * 0.7, -0.05, 0.32, 0.03, 0.03, 0.03, GOLD);
    });
    const [cx, cz] = q.at(0, 0.1); q.s.box(q.long + 0.4, 0.05, 0.27, wood ? '#a67a4c' : '#b3a189', cx, TALL, cz, [0, q.turn, 0]);
  });
  gaps(p).forEach(g => solid(foot, g.x, g.z)); // an empty hex is a heap of old stone nobody can stand on
  return finish(sides, glow);
}
function solid(s: Shape, x: number, z: number) { for (let k = 0; k < 3; k++) s.add(new THREE.CylinderGeometry(HEX * (0.95 - k * 0.17), HEX * (0.97 - k * 0.17), 0.09, 6), shade('#5b5048', 1 - k * 0.1), x, 0.045 + k * 0.09, z); }
/** Out in the city at night: a row of houses along each side, some of their windows lit. */
function street(p: Place, glow: THREE.Texture, foot: Shape): Wall[] {
  const sides = four(p, 0.1), find = finder(p);
  const house = (s: Shape, bright: Shape, x: number, z: number, w: number, d: number, h: number, turn: number, seed: number, door: boolean) => { // its front looks along -z before the turn
    const c = Math.cos(turn), n = Math.sin(turn), t = [0, turn, 0] as [number, number, number], put = (to: Shape, u: number, y: number, o: number, a: number, b: number, e: number, col: string | THREE.Color) => to.box(a, b, e, col, x + u * c + o * n, y, z - u * n + o * c, t);
    put(s, 0, 0, 0, w, h, d, shade(['#8a705a', '#77685e', '#95795a', '#6f5f63'][seed % 4]!, 0.85 + hash(seed, 1) * 0.25));
    [-1, 0, 1].forEach(e => { if (e || !door) put(s, (e * (w - 0.05)) / 2, 0, -d / 2, 0.05, h, 0.03, DARKWOOD); }); [0, 0.5, 0.97].forEach(e => { if (e || !door) put(s, 0, h * e, -d / 2, w, 0.045, 0.03, DARKWOOD); });
    [-0.25, 0.25].forEach((e, k) => [0.18, 0.64].forEach((y, r) => { if (door && !r) return; const lit = hash(seed, k * 2 + r + 5) > 0.5; put(lit ? bright : s, e * w, h * y, -d / 2 - 0.006, w * 0.2, h * 0.22, 0.02, lit ? '#ffc765' : '#241c1f'); }));
    if (door) { put(s, 0, 0, -d / 2 - 0.01, 0.34, 0.5, 0.05, '#4a2f1d'); put(bright, 0, 0.5, -d / 2 - 0.02, 0.3, 0.05, 0.03, '#ffc765'); [-1, 1].forEach(e => put(s, e * 0.2, 0, -d / 2 - 0.02, 0.05, 0.56, 0.06, '#a08f79')); }
    gable(s, x, h, z, w * 1.05, d * 1.12, 0.3 + hash(seed, 9) * 0.15, shade(['#5b3a33', '#474049', '#634535'][seed % 3]!, 0.9), turn);
  };
  sides.forEach((q, i) => {
    const D = 0.8, turn = q.turn, half = q.long / 2;
    // where a road runs off the map there's no house
    const roads = p.zones.filter(z => z.t === 'cobble' && z.prop !== 'door' && (q.nx ? Math.abs(z.x - (q.nx > 0 ? p.w : 0)) < 1.05 : false) && /road|street|mouth|alley/i.test(z.name) && !find(z.x + q.nx, z.z)).map(z => z.z - p.h / 2);
    let u = -half - (q.nx ? 0 : D), k = 0;
    const end = -u, stops = q.doors.slice().sort((a, b) => a - b);
    while (u < end - 0.2) {
      const next = stops.find(d => d > u + 0.05 && d - 0.42 < u + 1.25);
      let w = next === undefined ? Math.min(0.85 + hash(k, i) * 0.45, end - u) : next - 0.45 - u > 0.3 ? next - 0.45 - u : 0.9;
      const door = next !== undefined && next - 0.45 - u <= 0.3;
      if (door) w = Math.max(0.6, 2 * (next! - u));
      if (end - u - w < 0.3) w = end - u;
      const c = u + w / 2, h = 0.8 + hash(k, i + 7) * 0.4, [x, z] = q.at(c, D / 2);
      if (door || !roads.some(r => Math.abs(r - c) < w / 2 + 0.05)) house(q.s, q.bright, x, z, w * 0.98, D, h, turn, k * 5 + i * 31 + 3, door);
      if (door) stops.splice(stops.indexOf(next!), 1);
      u += w; k++;
    }
    const [fx, fz] = q.at(0, 0.06); foot.box(q.nx ? 0.12 : q.long, 0.3, q.nx ? q.long : 0.12, '#5a5049', fx, -0.32, fz);
  });
  gaps(p).forEach((g, k) => { const s = foot; s.box(0.7, 0.22, 0.6, '#6b594b', g.x, 0, g.z); s.box(0.72, 0.03, 0.62, DARKWOOD, g.x, 0.2, g.z); for (let q = 0; q < 4; q++) [-1, 1].forEach(e => s.box(0.78, 0.03, 0.11, shade(k % 2 ? '#5b3a33' : '#474049', 0.8 + q * 0.12), g.x, 0.24 + q * 0.055, g.z + e * (0.34 - q * 0.09), [e * 0.5, 0, 0])); });
  return finish(sides, glow);
}

export type Wall = { nx: number; nz: number; group: THREE.Group };
const ROBES = ['#6b2a1e', '#5d4a2b', '#33424a', '#4b394d', '#7d6440', '#3d332e', '#877a66'];
/** The wall round the sand and the crowd above it, in four sides, so the one the camera looks over can be left out. */
function arena(p: Place, glow: THREE.Texture, foot: Shape): Wall[] {
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([nx, nz]) => ({ nx: nx!, nz: nz!, s: new Shape(), seats: [] as THREE.Matrix4[], robes: [] as THREE.Color[], lamps: [] as THREE.Vector3[] }));
  const gates = p.zones.filter(z => z.prop === 'door').map(z => ({ z: z.z, east: z.x > p.w / 2 }));
  // walk round a rounded rectangle `out` past the hexes, a step at a time
  const round = (out: number, step: number, fn: (x: number, z: number, nx: number, nz: number, k: number, long: number) => void) => {
    const r = 0.7 + out, x0 = -out, x1 = p.w + out, z0 = -out, z1 = p.h + out, lx = x1 - x0 - 2 * r, lz = z1 - z0 - 2 * r, arc = (Math.PI / 2) * r;
    const runs = [
      [lx, (t: number) => [x0 + r + t, z0, 0, -1]], [arc, (t: number) => bend(x1 - r, z0 + r, -Math.PI / 2 + t / r)],
      [lz, (t: number) => [x1, z0 + r + t, 1, 0]], [arc, (t: number) => bend(x1 - r, z1 - r, t / r)],
      [lx, (t: number) => [x1 - r - t, z1, 0, 1]], [arc, (t: number) => bend(x0 + r, z1 - r, Math.PI / 2 + t / r)],
      [lz, (t: number) => [x0, z1 - r - t, -1, 0]], [arc, (t: number) => bend(x0 + r, z0 + r, Math.PI + t / r)],
    ] as const;
    function bend(cx: number, cz: number, a: number) { return [cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]; }
    let k = 0;
    runs.forEach(([len, at]) => { const n = Math.max(1, Math.round(len / step)), w = len / n; for (let i = 0; i < n; i++) { const q = at((i + 0.5) * w); fn(q[0]!, q[1]!, q[2]!, q[3]!, k++, w); } });
  };
  const side = (nx: number, nz: number) => sides.reduce((a, b) => (b.nx * nx + b.nz * nz > a.nx * nx + a.nz * nz + 1e-6 ? b : a));
  const gate = (x: number, z: number, nx: number) => gates.some(g => Math.abs(nx) > 0.9 && g.east === x > p.w / 2 && Math.abs(g.z - z) < 0.36);
  const face = (nx: number, nz: number) => Math.atan2(nx, nz);
  for (let row = 0; row < 2; row++) round(OUT + 0.1, row ? 0.31 : 0.36, (x, z, nx, nz, k, w) => {
    if (!gate(x, z, nx)) side(nx, nz).s.box(w * 1.04, WALL / 2, 0.2, shade('#9c8a75', 0.72 + hash(k, row) * 0.3), x, (row * WALL) / 2, z, [0, face(nx, nz), 0]);
  });
  round(OUT + 0.1, 0.5, (x, z, nx, nz, k, w) => {
    const s = side(nx, nz).s, a = face(nx, nz);
    s.box(w * 1.06, 0.045, 0.27, shade('#c1ad8f', 0.85 + hash(k, 5) * 0.2), x, WALL, z, [0, a, 0]);
    if (k % 3 === 1 && !gate(x, z, nx)) { // hangings down the inside
      const ix = x - nx * 0.112, iz = z - nz * 0.112;
      s.box(0.24, 0.34, 0.012, '#c89a3c', ix, 0.12, iz, [0, a, 0]); s.box(0.2, 0.33, 0.02, '#8c1c14', ix, 0.13, iz, [0, a, 0]);
    }
  });
  // the edge of the floor, which stays when the wall over it is left out
  round(OUT + 0.08, 0.42, (x, z, nx, nz, k, w) => foot.box(w * 1.05, 0.38, 0.24, shade('#7d6d5c', 0.8 + hash(k, 8) * 0.25), x, -0.34, z, [0, face(nx, nz), 0]));
  gates.forEach(g => {
    const q = side(g.east ? 1 : -1, 0), n = g.east ? 1 : -1, x = g.east ? p.w + OUT + 0.1 : -OUT - 0.1;
    q.s.box(0.02, WALL, 0.72, '#080506', x + n * 0.09, 0, g.z);
    [-1, 1].forEach(e => q.s.box(0.3, WALL + 0.14, 0.12, '#b09c80', x, 0, g.z + e * 0.38));
    q.s.box(0.32, 0.12, 0.92, '#c1ad8f', x, WALL + 0.02, g.z);
    for (let k = -3; k < 4; k++) q.s.box(0.022, WALL, 0.022, '#4d4744', x - n * 0.05, 0, g.z + k * 0.09);
    q.s.box(0.026, 0.026, 0.64, '#4d4744', x - n * 0.05, 0.24, g.z);
    [-1, 1].forEach(e => { q.s.add(new THREE.CylinderGeometry(0.05, 0.02, 0.07, 7), '#4d4744', x - n * 0.05, WALL + 0.19, g.z + e * 0.38); q.lamps.push(new THREE.Vector3(x - n * 0.05, WALL + 0.29, g.z + e * 0.38)); });
  });
  for (let tier = 0; tier < 4; tier++) {
    const out = OUT + 0.4 + tier * 0.36, y = WALL - 0.06 + tier * 0.19, dim = 1 - tier * 0.2;
    round(out, 0.6, (x, z, nx, nz, k, w) => side(nx, nz).s.box(w * 1.08, 0.14, 0.38, shade('#5a4c42', dim * (0.85 + hash(k, tier) * 0.2)), x, y - 0.12, z, [0, face(nx, nz), 0]));
    round(out, 0.19, (x, z, nx, nz, k) => {
      if (hash(k, tier + 40) > 0.84) return;
      const q = side(nx, nz), j = (hash(k, tier + 50) - 0.5) * 0.12, s = 0.85 + hash(k, tier + 60) * 0.35;
      q.seats.push(new THREE.Matrix4().compose(new THREE.Vector3(x + nx * j, y + 0.02, z + nz * j), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(k, tier) * 6), new THREE.Vector3(s, s, s)));
      q.robes.push(shade(ROBES[Math.floor(hash(k, tier + 70) * ROBES.length)]!, dim * 0.9));
    });
  }
  const body = new THREE.CylinderGeometry(0.03, 0.075, 0.17, 6).translate(0, 0.085, 0), head = new THREE.IcosahedronGeometry(0.042, 1).translate(0, 0.2, 0);
  [body, head].forEach(g => g.deleteAttribute('uv'));
  const person = mergeGeometries([body.toNonIndexed(), head.index ? head.toNonIndexed() : head]), cloth = new THREE.MeshToonMaterial({ gradientMap: steps });
  const flame = new THREE.ConeGeometry(0.035, 0.13, 6), hot = new THREE.MeshBasicMaterial({ color: '#ffb347' });
  const light = new THREE.SpriteMaterial({ map: glow, color: '#ff9a3c', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  return sides.map(q => {
    const group = q.s.mesh(), crowd = new THREE.InstancedMesh(person, cloth, q.seats.length);
    q.seats.forEach((m, i) => { crowd.setMatrixAt(i, m); crowd.setColorAt(i, q.robes[i]!); });
    group.add(crowd);
    q.lamps.forEach(v => {
      const f = new THREE.Mesh(flame, hot), g = new THREE.Sprite(light);
      f.position.copy(v); g.position.copy(v); g.scale.setScalar(0.9);
      group.add(f, g);
    });
    return { nx: q.nx, nz: q.nz, group };
  });
}

