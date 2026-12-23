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

export type Zone = { i: number; x: number; z: number; kind: 'pillar' | 'barricade' | 'block' | 'gate' | '' };
export type Place = { key: string; w: number; h: number; zones: Zone[] };
export type Unit = {
  id: string; zone: number; side: 'pc' | 'foe'; up: number; color: string; size: number; bodies: number; down: boolean;
  /** models to look for, best first */
  looks: string[]; ring: string;
};
export type Mark = { zone: number; fill: string; line: string };
export type Rect = { left: number; top: number; right: number; bottom: number };
export type Cam = { x: number; z: number; dist: number; yaw: number; pitch: number };
type P2 = { x: number; y: number };

/** Models by name: a hero's first name, a hero's or foe's key, "hero", "foe", "crowd of foes", "pillar" or "barricade". Files sit in docs/assets/models. */
const MODELS: Record<string, string> = { allison: 'allison.glb', jagganoth: 'jagganoth.glb' };

const FOV = 28, HEX = 1 / Math.sqrt(3), BLOCK = 0.2, STOREY = 0.55, TALL = 0.52, ROOMY = 1.22, WALL = 0.46, OUT = 0.13, LIFT = 0.1;
const PITCH = [0.5, 1.45] as const, DIST = [4, 24] as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function hash(a: number, b: number) {
  let n = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ 0x5bd1e995;
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
const corners = (r: number) => [0, 1, 2, 3, 4, 5].map(k => [Math.sin((k * Math.PI) / 3) * r, -Math.cos((k * Math.PI) / 3) * r] as const);

// ------------------------------------------------------------ the inked look
// flat steps of light, and a black shell a little bigger than each shape for its outline
const steps = new THREE.DataTexture(new Uint8Array([70, 70, 150, 215, 255]), 5, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;
const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
const shell = (wide: number) => {
  const m = new THREE.MeshBasicMaterial({ color: '#0c0809', side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${wide.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + wide;
  return m;
};
const INK = shell(0.009), FINE = shell(0.006);

/** Shapes gathered into one mesh, each part with its own colour. */
class Shape {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string | THREE.Color, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0]) {
    const q = g.index ? g.toNonIndexed() : g.clone();
    q.deleteAttribute('uv');
    q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(color), n = q.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(q);
    g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, color: string | THREE.Color, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0]) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, turn);
  }
  mesh(ink: THREE.Material | null = INK) {
    const g = new THREE.Group();
    if (!this.parts.length) return g;
    const all = mergeGeometries(this.parts), m = new THREE.Mesh(all, toon);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    if (ink) {
      // corners share one normal, so the outline doesn't split there
      const s = all.clone();
      s.deleteAttribute('normal'); s.deleteAttribute('color');
      const w = mergeVertices(s, 1e-4);
      w.computeVertexNormals();
      g.add(new THREE.Mesh(w, ink));
    }
    return g;
  }
}
const shade = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);

// ------------------------------------------------------------ stand-ins: the place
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
function block(s: Shape, x: number, z: number) {
  s.add(new THREE.CylinderGeometry(HEX * 0.95, HEX * 0.98, BLOCK - 0.05, 6), '#8f7f6c', x, (BLOCK - 0.05) / 2, z);
  s.add(new THREE.CylinderGeometry(HEX * 0.9, HEX * 0.9, 0.05, 6), '#c0ad90', x, BLOCK - 0.025, z);
  [-1, 1].forEach(q => { s.box(0.12, BLOCK * 0.62, 0.34, '#a08f79', x + q * 0.52, 0, z); s.box(0.12, BLOCK * 0.3, 0.38, '#93826d', x + q * 0.62, 0, z); });
}

type Wall = { nx: number; nz: number; group: THREE.Group };
const ROBES = ['#6b2a1e', '#5d4a2b', '#33424a', '#4b394d', '#7d6440', '#3d332e', '#877a66'];
/** The wall round the sand and the crowd above it, in four sides, so the one the camera looks over can be left out. */
function walls(p: Place, glow: THREE.Texture, foot: Shape): Wall[] {
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([nx, nz]) => ({ nx: nx!, nz: nz!, s: new Shape(), seats: [] as THREE.Matrix4[], robes: [] as THREE.Color[], lamps: [] as THREE.Vector3[] }));
  const gates = p.zones.filter(z => z.kind === 'gate').map(z => ({ z: z.z, east: z.x > p.w / 2 }));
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

// ------------------------------------------------------------ stand-ins: the fighters
/** A carved piece: a base in its side's colour, and whoever stands on it. It looks along +z. */
function figure(u: Unit): THREE.Group {
  const s = new Shape(), pc = u.side === 'pc', base = BASES[u.side], main = u.color, dark = shade(main, 0.6), pale = pc ? '#ecd9b8' : '#cdb7a0', metal = '#c9ccd2';
  if (u.bodies > 0) { // a mob: as many as it has bodies, up to nine
    s.add(new THREE.CylinderGeometry(0.27, 0.29, 0.03, 22), base, 0, 0.015, 0);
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
async function load(url: string, tall: number): Promise<THREE.Group> {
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

export type Options = { models?: Record<string, string>; base?: string; onLost: () => void; onFrame: (camera: boolean) => void };

export function create({ models = MODELS, base = '', onLost, onFrame }: Options) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  const small = Math.min(screen.width, screen.height) < 600;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  canvas.setAttribute('aria-hidden', 'true');
  let lost = false;
  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost = true; cancelAnimationFrame(raf); onLost(); });

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  scene.background = new THREE.Color('#0c090a');
  scene.add(new THREE.HemisphereLight('#fff0dc', '#6a5560', 1.5));
  const sun = new THREE.DirectionalLight('#ffe9c8', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // a soft round light, for lamps
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const ctx = dot.getContext('2d')!, fall = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  fall.addColorStop(0, 'rgba(255,255,255,.8)'); fall.addColorStop(0.35, 'rgba(255,255,255,.22)'); fall.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fall; ctx.fillRect(0, 0, 64, 64);
  const glow = new THREE.CanvasTexture(dot);

  const made = new Map<string, THREE.Group>();
  const ready = Promise.all(Object.keys(models).map(k => load(base + models[k], k === 'pillar' ? 0.8 : k === 'barricade' ? 0.36 : TALL).then(g => void made.set(k, g), e => console.warn('3D map: could not load ' + k, e))));

  let place: Place | null = null, ground: THREE.Group | null = null, round: Wall[] = [], floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  const pieces = new Map<string, Piece>(), leaving: { node: THREE.Object3D; start: number; ms: number }[] = [];
  let w = 1, h = 1, raf = 0;
  const cam: Cam = { x: 0, z: 0, dist: 12, yaw: 0, pitch: 0.95 };
  let glide: { from: Cam; to: Cam; start: number; ms: number } | null = null;

  // ---------------------------------------------------------- hexes that light up
  const hexShape = () => { const s = new THREE.Shape(); corners(HEX * 0.97).forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); s.closePath(); return s; };
  const band = (a: number, b: number) => { const s = new THREE.Shape(), o = new THREE.Path(); corners(HEX * a).forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); corners(HEX * b).forEach(([x, z], i) => (i ? o.lineTo(x, z) : o.moveTo(x, z))); s.closePath(); o.closePath(); s.holes.push(o); return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2); };
  const fillG = new THREE.ShapeGeometry(hexShape()).rotateX(Math.PI / 2), lineG = band(0.96, 0.895), gridG = band(1, 0.982), ringG = new THREE.RingGeometry(0.2, 0.235, 32).rotateX(-Math.PI / 2);
  const paints = new Map<string, THREE.MeshBasicMaterial>();
  const paint = (color: string, opacity: number, over = 1) => {
    const key = color + opacity;
    let m = paints.get(key);
    if (!m) paints.set(key, (m = new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -over, polygonOffsetUnits: -over })));
    return m;
  };
  const lit = new THREE.Group();
  scene.add(lit);
  const topOf = (z: Zone) => (z.kind === 'block' ? BLOCK : 0);
  const zone = (i: number) => place!.zones.find(z => z.i === i)!;

  function clear(o: THREE.Object3D) {
    scene.remove(o);
    o.traverse(m => { if (m instanceof THREE.Mesh) m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); });
  }
  /** Which way a hex's pillar or barricade stands from its middle: outward, so whoever is there faces the fight. */
  const away = (p: Place, z: Zone) => { const x = z.x - p.w / 2, y = z.z - p.h / 2, l = Math.hypot(x, y); return l < 0.3 ? [0, 0] : [x / l, y / l]; };
  function setPlace(p: Place) {
    if (place && place.key === p.key) return;
    if (ground) clear(ground);
    pieces.forEach(q => drop(q)); pieces.clear();
    lit.clear();
    place = p;
    const g = (ground = new THREE.Group()), s = new Shape(), m = 0.35;
    floor = new THREE.Mesh(new THREE.PlaneGeometry(p.w + 2 * m, p.h + 2 * m).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a8845a' }));
    floor.position.set(p.w / 2, 0, p.h / 2);
    const dusk = new THREE.Mesh(floor.geometry, new THREE.ShadowMaterial({ color: '#1a0c08', opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    dusk.position.copy(floor.position); dusk.receiveShadow = true; dusk.renderOrder = 1;
    g.add(floor, dusk);
    p.zones.forEach(z => {
      const [ax, az] = away(p, z) as [number, number], model = made.get(z.kind);
      if (model) { const c = model.clone(); c.position.set(z.x + ax * 0.26, 0, z.z + az * 0.26); c.rotation.y = Math.atan2(ax, az); g.add(c); }
      else if (z.kind === 'pillar') pillar(s, z.x + ax * 0.24, z.z + az * 0.24, z.i + 1);
      else if (z.kind === 'barricade') barricade(s, z.x - ax * 0.3, z.z - az * 0.3, Math.atan2(-ax, -az), z.i + 1);
      else if (z.kind === 'block') block(s, z.x, z.z);
    });
    ([['#1a0c06', 0.5, 1], ['#ffecc8', 0.3, 0.985]] as const).forEach(([color, opacity, k]) => {
      const lines = new THREE.Mesh(mergeGeometries(p.zones.map(z => gridG.clone().scale(k, 1, k).translate(z.x, topOf(z) + 0.003, z.z))), paint(color, opacity));
      lines.renderOrder = 2; g.add(lines);
    });
    round = walls(p, glow, s);
    g.add(s.mesh());
    round.forEach(q => g.add(q.group));
    scene.add(g);
    const r = Math.hypot(p.w, p.h) / 2 + 1.2, c = sun.shadow.camera;
    sun.target.position.set(p.w / 2, 0, p.h / 2);
    sun.position.set(p.w / 2 - 5, 9, p.h / 2 - 4);
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 24;
    c.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    draw();
  }
  function setFloor(pic: HTMLCanvasElement) { // the painted ground, 0.35 past the hexes all round
    if (!floor) return;
    const t = new THREE.CanvasTexture(pic);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    floor.material.map?.dispose(); floor.material.map = t; floor.material.color.set('#fff'); floor.material.needsUpdate = true;
    draw();
  }
  function setMarks(marks: Mark[]) {
    lit.clear();
    marks.forEach(m => {
      const z = zone(m.zone), y = topOf(z) + 0.006;
      const put = (g: THREE.BufferGeometry, mat: THREE.Material, order: number) => { const o = new THREE.Mesh(g, mat); o.position.set(z.x, y, z.z); o.renderOrder = order; lit.add(o); };
      if (m.fill) put(fillG, paint(m.fill, 0.26, 2), 3);
      if (m.line) put(lineG, paint(m.line, 0.95, 3), 4);
    });
    draw();
  }

  // ---------------------------------------------------------- who stands where
  const lookOf = (u: Unit) => { const k = u.looks.find(x => made.has(x)); return k ? 'model:' + k + u.side : [u.side, u.color, Math.min(9, u.bodies), u.size > 1.1].join(); };
  function drop(p: Piece) { scene.remove(p.node, p.ring, p.stand); if (!p.look.startsWith('model:')) clear(p.node); }
  function spots(list: Unit[]) {
    const out = new Map<string, THREE.Vector3>(), by = new Map<number, Unit[]>();
    list.forEach(u => by.set(u.zone, (by.get(u.zone) || []).concat(u)));
    by.forEach((us, i) => {
      const z = zone(i), [ax, az] = away(place!, z) as [number, number], full = z.kind === 'pillar' ? -0.14 : z.kind === 'barricade' ? 0.12 : 0, n = us.length;
      // heroes to the left of the hex and foes to the right, as they came in
      us.sort((a, b) => (a.side === b.side ? 0 : a.side === 'pc' ? -1 : 1));
      us.forEach((u, k) => {
        const r = n < 2 ? 0 : n < 4 ? 0.22 : 0.29, a = Math.PI + ((k + 0.5) / n - 0.5) * 2 * Math.PI + (n > 1 && us[0]!.side === us[n - 1]!.side ? 0.5 : 0);
        // round the hex from its left side: k = 0 is upper left
        out.set(u.id, new THREE.Vector3(z.x + ax * full + (n === 2 ? (k ? r : -r) : Math.cos(a) * r), topOf(z) + u.up * STOREY, z.z + az * full + (n === 2 ? 0 : Math.sin(a) * r)));
      });
    });
    return out;
  }
  const baseG = new THREE.CylinderGeometry(0.155, 0.17, 0.035, 22), baseM = { pc: new THREE.MeshToonMaterial({ color: BASES.pc, gradientMap: steps }), foe: new THREE.MeshToonMaterial({ color: BASES.foe, gradientMap: steps }) };
  const standG = new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0), standM = new THREE.MeshBasicMaterial({ color: '#d9ecff', transparent: true, opacity: 0.55 });
  function setUnits(list: Unit[], ms: number) {
    const at = spots(list), now = performance.now(), seen = new Set(list.map(u => u.id));
    pieces.forEach((p, id) => {
      if (seen.has(id)) return;
      pieces.delete(id); scene.remove(p.ring, p.stand);
      if (ms) leaving.push({ node: p.node, start: now, ms: Math.max(350, ms) }); else drop(p);
    });
    list.forEach(u => {
      const to = at.get(u.id)!, look = lookOf(u);
      let p = pieces.get(u.id);
      if (!p || p.look !== look) {
        const old = p;
        if (old) drop(old);
        const model = u.looks.map(k => made.get(k)).find(Boolean), node = new THREE.Group();
        if (model) { // on the same base as the stand-ins, in its side's colour
          const m = model.clone(), base = new THREE.Mesh(baseG, baseM[u.side]);
          m.position.y = 0.035; base.position.y = 0.0175; base.castShadow = base.receiveShadow = true;
          node.add(base, m);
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
      const size = u.size * (list.filter(o => o.zone === u.zone).length < 4 ? ROOMY : 1); // smaller when a hex fills up
      p.size = size; p.node.scale.setScalar(size);
      p.ring.visible = !!u.ring;
      if (u.ring) { p.ring.material = paint(u.ring, 0.95, 4); p.ring.scale.setScalar(u.bodies ? size * 1.45 : size); }
    });
    // everyone turns to the nearest enemy
    pieces.forEach(p => {
      let best = Infinity, face = p.face;
      pieces.forEach(o => { const d = o.to.distanceToSquared(p.to); if (o.unit.side !== p.unit.side && !o.unit.down && d < best && d > 1e-4) { best = d; face = Math.atan2(o.to.x - p.to.x, o.to.z - p.to.z); } });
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
      p.held = new THREE.Vector3(x, topOf(low), z);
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
      const z = zone(p.unit.zone), low = topOf(z);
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
    const now = performance.now();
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
    if (busy || glide) raf = requestAnimationFrame(tick);
  }

  return {
    canvas, ready, setPlace, setFloor, setMarks, setUnits, carry, strike, look, goal, fit, draw,
    size(W: number, H: number) {
      if (W === w && H === h) return;
      // a panel opened or closed: hexes stay as large as they were
      if (W === w && h > 1) { const c = tidy({ ...goal(), dist: goal().dist * H / h }); glide = null; Object.assign(cam, c); }
      w = Math.max(1, W); h = Math.max(1, H);
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      moved = true; draw();
    },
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
    hex(i: number): P2[] { const z = zone(i), y = topOf(z); return corners(HEX * 0.97).map(([x, d]) => project(z.x + x, y, z.z + d)); },
    middle(i: number): [number, number, number] { const z = zone(i); return [z.x, topOf(z), z.z]; },
    /** A fighter on the screen: feet, chest and the top of the head, and how far off they are. `end`: where they're going rather than where they are. */
    unit(id: string, end = false) {
      const p = pieces.get(id); if (!p) return null;
      const o = end ? p.to : p.node.position, tall = (p.unit.down ? 0.2 : p.unit.bodies ? 0.36 : TALL + 0.03) * p.size;
      const at = { feet: project(o.x, o.y, o.z), chest: project(o.x, o.y + tall * 0.6, o.z), head: project(o.x, o.y + tall, o.z), far: 0, at: [o.x, o.y, o.z] as [number, number, number], tall };
      at.far = camera.position.distanceTo(eye.set(o.x, o.y, o.z));
      return at;
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, moving: !!raf }),
  };
}
