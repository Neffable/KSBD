// The 3D dice play mode throws across the map. make.js bundles this file into
// docs/assets/play-dice.js, which play.js loads when a fight starts.
//
// The dice themselves (their shapes, faces and numbers) are ClickClacks', and so
// is the way a throw is made: real physics decides how the dice tumble, and then
// the numbers are turned round the die so the face that ends up on top is the one
// the game already rolled. Nothing here ever decides a result.
import { Body, Box, ContactMaterial, ConvexPolyhedron, GSSolver, Material, Plane, Vec3, World } from 'cannon-es';
import * as THREE from 'three';
import { disposeGroup } from './clickclacks/web/dice-demo/d10';
import { createDie, dieModel, modelNumberingOrientation } from './clickclacks/web/dice-demo/dice-models';
import { PresentationAssets } from './clickclacks/web/dice-demo/presentation-assets';
import type { DiceConfig } from './clickclacks/web/dice-demo/model';

export type Die = {
  sides: 6 | 20;
  value: number;
  color: string;
  ink: string;
  /** false for a die that was rolled and didn't count: it goes dark when it lands */
  kept: boolean;
};
export type Rect = { left: number; top: number; width: number; height: number };
type Throw = { dice: Die[]; rect: Rect; from: 'pc' | 'foe'; ms: number; still?: boolean };
type Spot = { x: number; y: number; r: number };
/** When a die knocks on the floor: how far through the throw (0 to 1) and how hard (0 to 1). */
type Knock = { at: number; hard: number };

// A d20 is one unit from its middle to a corner; the models are made 1.25 units big.
const SCALE = { 6: 0.64, 20: 0.8 };
const STEP = 1 / 120;
const FOV = 32;
const config = (sides: 6 | 20): DiceConfig => ({ kind: 'dice', sides, count: 1 });

// The page's own Math.random belongs to the fight (tests seed it), so throws have their own.
let seed = (Date.now() ^ (performance.now() * 1000)) >>> 0;
function random() {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let x = seed;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
}
const between = (a: number, b: number) => a + random() * (b - a);

const shapes = new Map<number, Box | ConvexPolyhedron>();
function shapeOf(sides: 6 | 20) {
  let shape = shapes.get(sides);
  if (shape) return shape;
  const s = SCALE[sides];
  if (sides === 6) {
    const half = (1.25 / Math.sqrt(3)) * s;
    shape = new Box(new Vec3(half, half, half));
  } else {
    const { vertices, faces } = dieModel(config(sides));
    shape = new ConvexPolyhedron({
      vertices: vertices.map(p => new Vec3(p.x * s, p.y * s, p.z * s)),
      faces: faces.map(f => f.points.map(p => vertices.findIndex(v => v.distanceToSquared(p) < 1e-10))),
    });
  }
  shapes.set(sides, shape);
  return shape;
}

/** How the numbers sit on a die lying as `rest`, so its value is on top and as near upright as the face allows. */
function numbers(rest: THREE.Quaternion, d: Die) {
  const first = modelNumberingOrientation(rest, d.value, 0, config(d.sides));
  const face = dieModel(config(d.sides)).faces.find(f => f.value === d.value)!;
  const head = face.points[0]!.clone().sub(face.centroid), axis = face.normal.clone().applyQuaternion(first);
  let best = first, high = Infinity;
  for (let k = 0; k < face.points.length; k++) {
    const q = new THREE.Quaternion().setFromAxisAngle(axis, (k * 2 * Math.PI) / face.points.length).multiply(first);
    const z = head.clone().applyQuaternion(q).applyQuaternion(rest).z;
    if (z < high - 1e-6) { high = z; best = q; }
  }
  return best;
}

type Path = { frames: Float32Array; count: number; turn: THREE.Quaternion[] };

/** One throw over a floor w by h units. Null if a die came to rest leaning on something. */
function simulate(dice: Die[], w: number, h: number, from: 'pc' | 'foe'): Path | null {
  const world = new World({ gravity: new Vec3(0, -42, 0) });
  (world.solver as GSSolver).iterations = 14;
  const die = new Material('die'), table = new Material('table');
  world.addContactMaterial(new ContactMaterial(die, table, { friction: 0.34, restitution: 0.4 }));
  world.addContactMaterial(new ContactMaterial(die, die, { friction: 0.12, restitution: 0.45 }));
  // The heroes throw from the left (from the bottom of a tall map) and foes from the other side.
  w -= 0.9; h -= 0.9; // seen from above, a tall die reaches further out than its foot
  const tall = h > w, sign = from === 'pc' ? 1 : -1;
  const long = tall ? h : w, across = tall ? w : h;
  // (along, side) on the map: along points the way the dice are thrown
  const at = (along: number, y: number, side: number) => (tall ? new Vec3(side, y, -along * sign) : new Vec3(along * sign, y, side));
  const wall = (normal: Vec3, point: Vec3, group = 1) => {
    const b = new Body({ mass: 0, material: table, shape: new Plane(), collisionFilterGroup: group });
    b.quaternion.setFromVectors(new Vec3(0, 0, 1), normal);
    b.position.copy(point);
    world.addBody(b);
  };
  wall(new Vec3(0, 1, 0), new Vec3(0, 0, 0));
  wall(at(-1, 0, 0), at(long / 2, 0, 0));
  wall(at(0, 0, 1), at(0, 0, -across / 2));
  wall(at(0, 0, -1), at(0, 0, across / 2));
  wall(at(1, 0, 0), at(-long / 2, 0, 0), 2); // the side they come in from, solid once they're in

  const perRow = Math.max(1, Math.min(4, Math.floor((across - 1) / 2.1)));
  const aim = between(-0.12, 0.12) * across;
  const bodies = dice.map((d, i) => {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, dice.length - row * perRow);
    const side = ((i % perRow) - (inRow - 1) / 2) * 2.1 + between(-0.1, 0.1);
    const body = new Body({
      mass: d.sides === 20 ? 1 : 0.6, material: die, shape: shapeOf(d.sides),
      position: at(-long / 2 - 1.3 - row * 2.1, between(1.6, 2.6), Math.max(-across / 2 + 1.1, Math.min(across / 2 - 1.1, side + aim))),
      collisionFilterMask: 1, linearDamping: 0.3, angularDamping: 0.3,
    });
    body.quaternion.setFromEuler(between(0, 6.28), between(0, 6.28), between(0, 6.28));
    body.velocity.copy(at(long * between(0.95, 1.25) + row * 2, between(0, 3), -aim * between(0.4, 1.4) + between(-1.5, 1.5)));
    // rolling the way it flies, with some wobble
    const spin = between(14, 22);
    body.angularVelocity.set((tall ? -sign : 0) * spin + between(-7, 7), between(-7, 7), (tall ? 0 : -sign) * spin + between(-7, 7));
    world.addBody(body);
    return body;
  });

  const out: number[] = [];
  const keep = () => bodies.forEach(b => out.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w));
  keep();
  let quiet = 0;
  for (let n = 1; n <= 480 && quiet < 14; n++) {
    bodies.forEach(b => {
      const along = (tall ? -b.position.z : b.position.x) * sign;
      if (b.collisionFilterMask === 1 && along > -long / 2 + 1.05) b.collisionFilterMask = 3;
    });
    world.step(STEP);
    if (n % 2 === 0) keep();
    quiet = bodies.every(b => b.collisionFilterMask === 3 && b.velocity.lengthSquared() + b.angularVelocity.lengthSquared() < 0.09) ? quiet + 1 : 0;
  }
  if (quiet < 14) return null;
  const stride = dice.length * 7;
  let count = out.length / stride;
  // drop the end of the recording, where nothing moves any more
  const last = (count - 1) * stride;
  while (count > 2) {
    const f = (count - 2) * stride;
    let moved = 0;
    for (let k = 0; k < stride; k++) moved = Math.max(moved, Math.abs(out[f + k]! - out[last + k]!));
    if (moved > 0.02) break;
    count--;
  }
  const turn: THREE.Quaternion[] = [], up = new THREE.Vector3();
  for (let i = 0; i < dice.length; i++) {
    const q = new THREE.Quaternion().fromArray(out, (count - 1) * stride + i * 7 + 3).normalize();
    const top = Math.max(...dieModel(config(dice[i]!.sides)).faces.map(f => up.copy(f.normal).applyQuaternion(q).y));
    if (top < 0.985) return null;
    turn.push(numbers(q, dice[i]!));
  }
  return { frames: Float32Array.from(out.slice(0, count * stride)), count, turn };
}

/** The bounces: where a die was falling and then wasn't. */
function knocks(p: Path, dice: number): Knock[] {
  const out: Knock[] = [], y = (f: number, d: number) => p.frames[(f * dice + d) * 7 + 1]!;
  for (let d = 0; d < dice; d++) {
    let last = -9;
    for (let f = 1; f < p.count - 1; f++) {
      const before = (y(f, d) - y(f - 1, d)) * 60, after = (y(f + 1, d) - y(f, d)) * 60;
      if (before < -1.5 && after - before > 2 && f - last > 5) { out.push({ at: f / p.count, hard: Math.min(1, -before / 14) }); last = f; }
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 14);
}

/** Dice already lying on the map, for people who ask for less movement and for a throw that never settled. */
function laid(dice: Die[], w: number, h: number): Path {
  const perRow = Math.max(1, Math.min(dice.length, Math.floor((w - 1) / 2.2))), rows = Math.ceil(dice.length / perRow);
  const out: number[] = [], turn: THREE.Quaternion[] = [];
  dice.forEach((d, i) => {
    const model = dieModel(config(d.sides)), row = Math.floor(i / perRow), inRow = Math.min(perRow, dice.length - row * perRow);
    const face = model.faces[0]!;
    const q = new THREE.Quaternion().setFromUnitVectors(face.normal, new THREE.Vector3(0, 1, 0));
    const low = -Math.min(...model.vertices.map(v => v.clone().applyQuaternion(q).y)) * SCALE[d.sides];
    out.push((i % perRow - (inRow - 1) / 2) * 2.2, low, Math.max(-h / 2 + 1, Math.min(h / 2 - 1, (row - (rows - 1) / 2) * 2.2)), q.x, q.y, q.z, q.w);
    turn.push(numbers(q, d));
  });
  return { frames: Float32Array.from(out), count: 1, turn };
}

/** For the test: throw some dice and read the numbers off the faces that end up on top. */
export function read(dice: Die[], w: number, h: number, from: 'pc' | 'foe') {
  const path = simulate(dice, w, h, from), lies = path ?? laid(dice, w, h), v = new THREE.Vector3();
  return { rolled: !!path, seconds: lies.count / 60, faces: dice.map((d, i) => {
    const q = new THREE.Quaternion().fromArray(lies.frames, (lies.count - 1) * dice.length * 7 + i * 7 + 3).normalize().multiply(lies.turn[i]!);
    return [...dieModel(config(d.sides)).faces].sort((a, b) => v.copy(b.normal).applyQuaternion(q).y - v.copy(a.normal).applyQuaternion(q).y)[0]!.value;
  }) };
}

export function create(host: HTMLElement, onLost: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor('#000000', 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); stop(); onLost(); });

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  camera.up.set(0, 0, -1);
  scene.add(new THREE.HemisphereLight('#ecf6ff', '#535756', 2.2));
  for (const [color, power, x, y, z] of [['#fff0d8', 3.2, -3, 6, 3], ['#80b5c5', 1.6, 4, 3, -4]] as const) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const assets = new PresentationAssets();
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ctx = shade.getContext('2d')!, fall = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  fall.addColorStop(0, 'rgba(0,0,0,.75)');
  fall.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, 64, 64);
  const shadeMap = new THREE.CanvasTexture(shade), shadeShape = new THREE.PlaneGeometry(1, 1);

  let group: THREE.Group | null = null, frame = 0, hurry = () => {};
  function stop() {
    cancelAnimationFrame(frame);
    if (group) { scene.remove(group); disposeGroup(group); group = null; }
  }
  function build(d: Die) {
    const mesh = createDie({ color: d.color, ink: d.ink, pattern: 'solid' }, config(d.sides), 0, assets);
    mesh.scale.setScalar(SCALE[d.sides]);
    return mesh;
  }

  return {
    /** Draw the pictures a throw needs ahead of time, so the first one doesn't stutter. */
    warm(styles: Pick<Die, 'sides' | 'color' | 'ink'>[]) {
      const ready = new THREE.Group();
      styles.forEach(s => ready.add(build({ ...s, value: 1, kept: true })));
      scene.add(ready);
      renderer.compile(scene, camera);
      ready.traverse(o => { if (o instanceof THREE.Mesh) renderer.initTexture((o.material as THREE.MeshStandardMaterial).map!); });
      scene.remove(ready);
      disposeGroup(ready);
    },
    /** Throw the dice. Returns where each one will lie, in pixels on the page, and when they knock. */
    roll({ dice, rect, from, ms, still }: Throw): { spots: Spot[]; knocks: Knock[] } {
      stop();
      const unit = Math.max(29, Math.min(44, Math.min(rect.width, rect.height) * 0.09)) * Math.min(1, Math.sqrt(6 / dice.length)); // pixels to a unit: a big handful is made of smaller dice
      const w = rect.width / unit, h = rect.height / unit;
      let path: Path | null = null;
      for (let tries = 0; !still && !path && tries < 5; tries++) path = simulate(dice, w, h, from);
      const p = path ?? laid(dice, w, h);

      Object.assign(canvas.style, { left: rect.left + 'px', top: rect.top + 'px' });
      renderer.setSize(rect.width, rect.height);
      camera.aspect = w / h;
      camera.position.set(0, h / 2 / Math.tan((FOV * Math.PI) / 360), 0);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      const g = (group = new THREE.Group());
      const meshes = dice.map(build), shadows = dice.map(() => {
        const s = new THREE.Mesh(shadeShape, new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false }));
        s.rotation.x = -Math.PI / 2;
        g.add(s);
        return s;
      });
      meshes.forEach(m => g.add(m));
      scene.add(g);

      const a = new THREE.Quaternion(), b = new THREE.Quaternion(), stride = dice.length * 7, f = p.frames;
      const pose = (t: number) => {
        const at = t * (p.count - 1), i0 = Math.floor(at), i1 = Math.min(p.count - 1, i0 + 1), k = at - i0;
        meshes.forEach((m, i) => {
          const x = i0 * stride + i * 7, y = i1 * stride + i * 7;
          m.position.set(f[x]! + (f[y]! - f[x]!) * k, f[x + 1]! + (f[y + 1]! - f[x + 1]!) * k, f[x + 2]! + (f[y + 2]! - f[x + 2]!) * k);
          a.fromArray(f, x + 3).normalize();
          b.fromArray(f, y + 3).normalize();
          m.quaternion.copy(a).slerp(b, k).multiply(p.turn[i]!);
          const up = Math.max(0, m.position.y - 0.7), s = shadows[i]!, size = SCALE[dice[i]!.sides] * 3.6;
          s.position.set(m.position.x + 0.12 + up * 0.4, 0.01, m.position.z + 0.16 + up * 0.3);
          s.scale.setScalar(size * (1 + up * 0.25));
          (s.material as THREE.MeshBasicMaterial).opacity = 0.9 / (1 + up * 0.7);
        });
      };
      let start = performance.now();
      hurry = () => { if (group === g) { start = -Infinity; cancelAnimationFrame(frame); tick(); } };
      const tick = () => {
        if (group !== g) return;
        const t = p.count < 2 ? 1 : Math.min(1, (performance.now() - start) / ms);
        pose(t);
        if (t >= 1) meshes.forEach((m, i) => {
          if (!dice[i]!.kept) m.traverse(o => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setScalar(0.3); });
        });
        renderer.render(scene, camera);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      pose(1);
      const spots = meshes.map((m, i) => {
        const v = m.position.clone().project(camera), size = SCALE[dice[i]!.sides] * 1.25 * unit;
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, r: size };
      });
      tick();
      return { spots, knocks: knocks(p, dice.length) };
    },
    /** Put the dice where they'll end up, without the rest of the roll. */
    finish() { hurry(); },
    clear() { stop(); renderer.clear(); },
  };
}
