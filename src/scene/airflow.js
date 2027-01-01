import * as THREE from 'three';
import { poseRig, makeRigBuffer } from './rig.js';

/**
 * Powietrze opływające flyera: krótkie smugi dymu. Przybliżenie, nie symulacja przepływu (CFD).
 *
 * Smuga to droga cząstki od jej startu przez ułożenia ciała z kolejnych chwil, więc zależy tylko od czasu:
 * przewijanie, pauza i eksport filmu dają ten sam obraz. Układ jedzie z ciałem (początek w biodrach).
 */

const DT = 1 / 120;
const LOW = -1.5; // start pod biodrami; pod siatką ucina shader
export const HIGH = 2.6;
const MARGIN = 0.045; // grubość kombinezonu i różnice między awatarami ponad promień kapsuły
const REACH = 0.22;
const RELAX = 0.28; // po ilu metrach odgięta struga wraca do pionu
export const INNER = 1.2; // promień strug liczonych wokół ciała; dalej powietrze leci prosto

const BONES = [
  ['pelvis', 'spineB', 0.18], ['spineB', 'spineC', 0.2], ['spineC', 'neck', 0.18],
  ['shoulder_left', 'shoulder_right', 0.085], ['hip_left', 'hip_right', 0.11], ['head', 'headTop', 0.12],
  ...['left', 'right'].flatMap((s) => [
    [`shoulder_${s}`, `elbow_${s}`, 0.06], [`elbow_${s}`, `wrist_${s}`, 0.085], [`wrist_${s}`, `hand_${s}`, 0.095],
    [`hip_${s}`, `knee_${s}`, 0.09], [`knee_${s}`, `ankle_${s}`, 0.065], [`ankle_${s}`, `foot_${s}`, 0.08],
  ]),
];

const rig = makeRigBuffer();
const A = new THREE.Vector3();
const B = new THREE.Vector3();

/** Ciało w jednej chwili: kapsuły `[a, b-a, 1/|b-a|², r]` i zakres wysokości, w którym działa. */
export function bodyOf(pose, orientation) {
  poseRig(pose, rig);
  const c = new Float64Array(BONES.length * 8);
  let lo = 9, hi = -9;
  BONES.forEach(([a, b, r], i) => {
    A.copy(rig.position[a]).applyQuaternion(orientation);
    B.copy(rig.position[b]).applyQuaternion(orientation);
    lo = Math.min(lo, A.y - r, B.y - r);
    hi = Math.max(hi, A.y + r, B.y + r);
    B.sub(A);
    c.set([A.x, A.y, A.z, B.x, B.y, B.z, 1 / (B.lengthSq() || 1), r], i * 8);
  });
  return { c, lo: lo - MARGIN - REACH, hi: hi + MARGIN + REACH };
}

const N = [0, 0, 0];
/** Odległość od ciała; kierunek na zewnątrz w `N` (gładko uśredniony, gdy `k` > 0). */
function distance({ c }, x, y, z, k) {
  let min = 1e9, nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < c.length; i += 8) {
    const px = x - c[i], py = y - c[i + 1], pz = z - c[i + 2];
    const t = Math.min(1, Math.max(0, (px * c[i + 3] + py * c[i + 4] + pz * c[i + 5]) * c[i + 6]));
    const ex = px - t * c[i + 3], ey = py - t * c[i + 4], ez = pz - t * c[i + 5];
    const L = Math.hypot(ex, ey, ez) || 1e-9, d = L - c[i + 7];
    const f = k ? Math.exp(-d / k) / L : 1 / L;
    if (k) { nx += ex * f; ny += ey * f; nz += ez * f; }
    else if (d < min) { nx = ex * f; ny = ey * f; nz = ez * f; }
    if (d < min) min = d;
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  N[0] = nx / l; N[1] = ny / l; N[2] = nz / l;
  return min;
}

/**
 * Jeden krok cząstki `p = [x, y, z, zakręt, ślad, vx, vz]`: zakręt = jak mocno ciało odgina tu strugę (0–1), ślad = jak blisko
 * ciała przeszła. Odgięta struga zachowuje kierunek, w który ciało ją odrzuciło (flyera znosi w przeciwną stronę),
 * i prostuje się dopiero wyżej.
 */
function step(body, p, h) {
  let [x, y, z] = p;
  const keep = 1 - h / RELAX;
  let vx = p[5] * keep, vz = p[6] * keep, vy = Math.sqrt(Math.max(0, 1 - vx * vx - vz * vz)), s = 0;
  const near = y > body.lo && y < body.hi;
  // Daleko od ciała struga leci prosto: bez liczenia kapsuł.
  if (!near && vx * vx + vz * vz < 1e-5) return [x, y + h, z, p[3] * 0.75, p[4], 0, 0];
  if (near) {
    s = Math.max(0, 1 - Math.max(distance(body, x, y, z, 0.04) - MARGIN, 0) / REACH);
    const into = -(vx * N[0] + vy * N[1] + vz * N[2]);
    if (s > 0 && into > 0) {
      const w = s * s * into;
      vx += w * N[0]; vy += w * N[1]; vz += w * N[2];
    }
  }
  const l = Math.hypot(vx, vy, vz);
  // Punkt spiętrzenia: struga trafia prosto w ciało i staje. Popycha ją kierunek powierzchni, a na płaskiej jej stały, mały zapas.
  if (l > 0.05) { vx /= l; vy /= l; vz /= l; }
  x += vx * h; y += vy * h; z += vz * h;
  if (near) {
    for (let k = 0; k < 3; k++) {
      const e = MARGIN - distance(body, x, y, z, 0);
      if (e <= 0) break;
      x += e * N[0]; y += e * N[1]; z += e * N[2];
    }
  }
  const bend = Math.min(1, Math.hypot(x - p[0], z - p[2]) / h);
  const turn = p[3] + (Math.min(1, bend * s * 1.6) - p[3]) * 0.25;
  return [x, y, z, turn, Math.max(p[4], turn, s * 0.6), vx, vz];
}

export const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * `bodyAt(t)` -> `bodyOf(...)` dla chwili `t`. Pamięć dopisuje tylko brakujące kroki, a wynik jest taki sam jak od zera.
 * Po skoku czasu albo zmianie ciała dym liczy się od nowa; `budget` (ms) rozkłada to na kilka klatek, a nad zaległymi smugami
 * nie czeka, tylko ich nie rysuje. Eksport daje `Infinity`, więc ma zawsze komplet.
 * `smoke(t, emit, budget)` woła `emit(punkty, wiek, część)` dla każdej smugi: punkty ostatnich `trail` kroków.
 */
export function createSmoke(bodyAt, { speed, trail, period, spacing }) {
  const h = speed * DT;
  const life = Math.ceil((HIGH - LOW) / h) + trail;
  const seeds = [];
  for (let x = -INNER; x <= INNER; x += spacing) {
    for (let z = -INNER; z <= INNER; z += spacing) {
      if (Math.hypot(x, z) > INNER) continue;
      const i = seeds.length;
      seeds.push([x + (hash(i) - 0.5) * spacing * 0.8, z + (hash(i + 999) - 0.5) * spacing * 0.8, Math.floor(hash(i + 77) * period)]);
    }
  }
  // Losowa kolejność: gdy brakuje czasu, dym rzednie równo, a nie z jednej strony.
  seeds.sort((a, b) => hash(a[0] * 91 + a[1]) - hash(b[0] * 91 + b[1]));
  const bodies = new Map();
  let paths = new Map();
  let home = new Map(); // smugi z początku pętli: po zawróceniu czasu są gotowe
  let last = Infinity;
  const body = (k) => {
    let b = bodies.get(k);
    if (!b) bodies.set(k, (b = bodyAt(k * DT)));
    return b;
  };
  return {
    capacity: seeds.length * Math.ceil(life / period + 1),
    smoke(t, emit, budget = Infinity) {
      const now = Math.floor(t / DT + 1e-6);
      const end = performance.now() + budget;
      const alive = new Map();
      seeds.forEach(([sx, sz, phase], i) => {
        for (let b = now - ((((now - phase) % period) + period) % period); b > now - life; b -= period) {
          const id = b * 1000 + i;
          const s = paths.get(id) ?? home.get(id) ?? [[sx, LOW, sz, 0, 0, 0, 0]];
          alive.set(id, s);
          if (s.length <= now - b && performance.now() > end) continue;
          while (s.length <= now - b) s.push(step(body(b + s.length), s[s.length - 1], h));
          if (s[Math.max(0, now - b - trail)][1] < HIGH) emit(s, Math.max(0, now - b - trail), now - b);
        }
      });
      paths = alive;
      if (now < last) home = alive;
      last = now;
      for (const k of bodies.keys()) if (k < now - life || k > now + life) bodies.delete(k);
    },
  };
}
