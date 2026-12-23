import * as THREE from 'three';
import { frontDeg } from '../anim/clip.js';
import { buildRig } from '../scene/rig.js';

/**
 * Sylwetka Pozycji jako rysunek: ten sam szkielet, na którym stoi scena, zrzutowany na płaszczyznę.
 * Liczona z danych, więc nie zapisuje się nigdzie: ma ją każda Pozycja, także stara, i zawsze zgadza
 * się z kątami. Okładka (`cover`) to osobna rzecz: ręczny kadr na stronę, którego nic tu nie rusza.
 */

// Bryły: [węzeł, promień w metrach]. Dwa węzły to kończyna, więcej to otoczka (klatka, brzuch).
const limbs = (s) => [
  [[`shoulder_${s}`, 0.062], [`elbow_${s}`, 0.05]],
  [[`elbow_${s}`, 0.05], [`wrist_${s}`, 0.038], [`hand_${s}`, 0.042]],
  [[`hip_${s}`, 0.1], [`knee_${s}`, 0.066]],
  [[`knee_${s}`, 0.066], [`ankle_${s}`, 0.045]],
  [[`ankle_${s}`, 0.05], [`foot_${s}`, 0.036]],
];
const SOLIDS = [
  ...limbs('left'),
  ...limbs('right'),
  [['shoulder_left', 0.07], ['shoulder_right', 0.07], ['spineB', 0.13]],
  [['spineB', 0.13], ['hip_left', 0.1], ['hip_right', 0.1]],
  [['neck', 0.055], ['head', 0.06]],
];
const HEAD = 0.135;

// Oko: z przodu, z boku i trochę z góry. Na ciało w poziomie patrzymy wyżej, inaczej ręce i nogi zlewają się w kreskę.
const AZIMUTH = 52;
const ELEVATION = { upright: 15, flat: 42 };
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const rad = THREE.MathUtils.degToRad;

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Otoczka wypukła punktów (łańcuch monotoniczny). */
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
const disc = ([x, y], r) => Array.from({ length: 14 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 7), y + r * Math.sin((i * Math.PI) / 7)]);
const path = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

function draw(pose) {
  const { position } = buildRig(pose);
  const flat = Math.abs(position.neck.y - position.pelvis.y) < 0.35;
  const spin = new THREE.Quaternion()
    .setFromAxisAngle(X, rad(flat ? ELEVATION.flat : ELEVATION.upright))
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y, rad(AZIMUTH - frontDeg(pose))));
  // Centymetry na ekranie, `y` w dół; trzecia liczba to głębokość (większa = bliżej oka).
  const at = (v) => {
    const p = v.clone().applyQuaternion(spin);
    return [p.x * 100, -p.y * 100, p.z];
  };
  const shapes = SOLIDS.map((solid) => {
    const nodes = solid.map(([node, r]) => [at(position[node]), r * 100]);
    return {
      points: hull(nodes.flatMap(([c, r]) => disc(c, r))),
      depth: nodes.reduce((sum, [c]) => sum + c[2], 0) / nodes.length,
    };
  });
  const skull = position.head.clone().lerp(position.headTop, 0.4);
  const gaze = position.gaze.clone().sub(position.head).normalize();
  const face = at(skull.clone().addScaledVector(gaze, 0.075));
  const centre = at(skull);
  shapes.push({ points: disc(centre, HEAD * 100), depth: centre[2] });
  // Szybka kasku mówi, w którą stronę patrzy głowa; od tyłu jej nie widać.
  if (face[2] - centre[2] > -0.02) shapes.push({ points: disc(face, 6.5), depth: centre[2] + 0.001, visor: true });

  const all = shapes.flatMap((s) => s.points);
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const depths = shapes.map((s) => s.depth);
  const [near, far] = [Math.max(...depths), Math.min(...depths)];
  return {
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    shapes: shapes
      .sort((a, b) => a.depth - b.depth)
      .map((s) => ({ d: path(s.points), visor: Boolean(s.visor), shade: (s.depth - far) / (near - far || 1) })),
  };
}

const cache = new WeakMap();
/** Rysunek Pozycji; pamiętany po obiekcie, bo Pozycje są niezmienne (`usePoseOf`). */
export function silhouette(pose) {
  if (!cache.has(pose)) cache.set(pose, draw(pose));
  return cache.get(pose);
}
