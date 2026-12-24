// What every shape on the 3D map is made of: flat toon colours with an ink outline.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A hex is 1 wide; this is from its middle to a corner. */
export const HEX = 1 / Math.sqrt(3);
export function hash(a: number, b: number) {
  let n = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ 0x5bd1e995;
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
export const corners = (r: number) => [0, 1, 2, 3, 4, 5].map(k => [Math.sin((k * Math.PI) / 3) * r, -Math.cos((k * Math.PI) / 3) * r] as const);

// ------------------------------------------------------------ the inked look
// flat steps of light, and a black shell a little bigger than each shape for its outline
export const steps = new THREE.DataTexture(new Uint8Array([70, 70, 150, 215, 255]), 5, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;
export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
const shell = (wide: number) => {
  const m = new THREE.MeshBasicMaterial({ color: '#0c0809', side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${wide.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + wide;
  return m;
};
export const INK = shell(0.009), FINE = shell(0.006);

/** For what gives its own light: flames, windows. */
export const BRIGHT = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Shapes gathered into one mesh, each part with its own colour. */
export class Shape {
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
  get empty() { return !this.parts.length; }
  mesh(ink: THREE.Material | null = INK, skin: THREE.Material = toon) {
    const g = new THREE.Group();
    if (!this.parts.length) return g;
    const all = mergeGeometries(this.parts), m = new THREE.Mesh(all, skin);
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
export const shade = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);

