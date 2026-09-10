import * as THREE from 'three';
import { jointRotation } from './rig.js';
import { JOINT_GROUPS, JOINTS, JOINT_TIPS } from '../poses/joints.js';
import { TUNABLE } from '../poses/tunable.js';

/**
 * Solver chwytania kończyny: "ustaw kąty tego stawu tak, żeby kończyna
 * celowała TAM".
 *
 * Dlaczego numerycznie, a nie wzorem: każdy staw ma własną kolejność obrotów
 * (ramię to Y-Z-Y, biodro X-Z-Y), a kręgosłup i głowa rozkładają jeden komplet
 * kątów na kilka kości. Wzór odwrotny byłby inny dla każdego przypadku — pięć
 * okazji do pomyłki i nic, co dałoby się sprawdzić wspólnym testem. Zamiast
 * tego liczymy W PRZÓD tą samą funkcją, której używa scena (`jointRotation`),
 * i dobieramy kąty metodą Levenberga-Marquardta. Około 0,03 ms na ruch myszy.
 *
 * Trzy własności, które są tu ważne:
 *  - wynik to KĄTY, te same, które pokazują suwaki — chwytanie i suwaki
 *    sterują jedną wartością, nie dwiema równoległymi,
 *  - start z bieżących kątów, więc skręt kończyny zostaje tam, gdzie był,
 *    a ruch jest ciągły,
 *  - kąty są przycinane do zakresów suwaków, więc chwytanie nie potrafi
 *    zrobić pozy, której nie da się potem poprawić suwakiem.
 */

/** Zakresy z tunable.js, żeby chwytanie i suwaki miały te same granice. */
const RANGE = {};
for (const c of TUNABLE) {
  if (!c.group) continue;
  (RANGE[c.group] ??= {})[c.angle] = [c.min, c.max];
}

const NODES = [...JOINTS, ...JOINT_TIPS];

/** Pierwsze dziecko o niezerowym przesunięciu — miednica ma kręgosłup w tym
 *  samym punkcie, więc "pierwsze" dałoby wektor zerowy. */
function primaryChild(name) {
  return NODES.find(
    (j) => j.parent === name && (j.offset[0] || j.offset[1] || j.offset[2])
  );
}

/**
 * Dziecko w stronę punktu uchwytu.
 *
 * Gdy `stopAt` nazywa bezpośrednie dziecko, łańcuch ma iść WŁAŚNIE w nie — także
 * wtedy, gdy jego przesunięcie w rigu jest zerowe. Inaczej uchwyt miednicy
 * (`pelvis` -> `spineA`, przesunięcie [0,0,0]) skręcałby w biodro i nigdy nie
 * trafiał w punkt, który się trzyma. Zerowe przesunięcie nie znaczy "brak
 * kości": na modelu Hips->Spine to realne ~0,10 m i `modelChain` je podstawia.
 */
function childToward(name, stopAt) {
  if (stopAt) {
    const direct = NODES.find((j) => j.parent === name && j.name === stopAt);
    if (direct) return direct;
  }
  return primaryChild(name);
}

/**
 * Łańcuch ogniw od stawu do końca kończyny, w układzie rodzica tego stawu.
 *
 * Zwykła kończyna to jedno ogniwo. Kręgosłup i głowa dzielą jeden komplet
 * kątów na kilka kości z wagami — i wtedy koniec łańcucha NIE jest obrotem
 * złożonym przyłożonym do jednego wektora, bo między kośćmi są przesunięcia.
 * Dlatego solver idzie po pozycjach, ogniwo po ogniwie, dokładnie tak jak rig.
 */
export function chainFor(jointName, stopAt = null) {
  const start = JOINTS.find((j) => j.name === jointName);
  if (!start?.group) return null;

  const links = [];
  let node = start;

  for (let guard = 0; guard < 8; guard++) {
    const child = childToward(node.name, stopAt);
    if (!child) break;

    links.push({
      // `from` pozwala wołającemu podmienić przesunięcie na zmierzone
      // na modelu — patrz `modelChain` w PoseHandles.jsx.
      from: node.name,
      weight: node.weight ?? 1,
      side: node.side,
      offset: new THREE.Vector3(child.offset[0] * child.sign, child.offset[1], child.offset[2]),
    });

    // Koniec łańcucha: doszliśmy do punktu uchwytu albo dziecko czyta już inne
    // kąty. `stopAt` pozwala uchwytowi siedzieć w środku łańcucha — klatka
    // piersiowa jest lepszą dźwignią do wyginania pleców niż nasada szyi.
    if (child.name === stopAt || child.group !== node.group) break;
    node = child;
  }

  return links.length ? links : null;
}

const scratch = {
  q: new THREE.Quaternion(),
  acc: new THREE.Quaternion(),
  v: new THREE.Vector3(),
  pos: new THREE.Vector3(),
};

/** Kierunek końca łańcucha dla zadanych kątów, w układzie rodzica. */
function directionFor(group, angles, chain, out) {
  scratch.acc.identity();
  scratch.pos.set(0, 0, 0);

  for (const link of chain) {
    jointRotation(group, angles, link.weight, link.side, scratch.q);
    scratch.acc.multiply(scratch.q);
    scratch.pos.add(scratch.v.copy(link.offset).applyQuaternion(scratch.acc));
  }

  return out.copy(scratch.pos).normalize();
}

/** Kwadrat odległości kierunków odpowiadający mniej więcej 0,5 stopnia. */
const TOLERANCE = 8e-5;

/**
 * Dobiera kąty tak, żeby koniec łańcucha celował w `target` (w układzie
 * rodzica). Zwraca nowy obiekt kątów; nie mutuje wejścia.
 */
export function aimJoint({ group, angles, jointName, chain, target, steps = 24 }) {
  const links = chain ?? chainFor(jointName);
  const def = JOINT_GROUPS[group];
  if (!links || !def) return angles;

  const names = def.rot.map(([angle]) => angle);
  const goal = target.clone().normalize();
  const start = names.map((n) => angles[n] ?? 0);

  // Najpierw próba z bieżących kątów. Jeśli wystarcza, bierzemy ją — przy
  // przeciąganiu myszą to trzyma ciągłość ruchu i zostawia skręt tam, gdzie
  // był. Skok do innego, równie dobrego rozwiązania wyglądałby jak usterka.
  let best = descend(group, names, start, links, goal, steps);

  // Każdy z tych układów kątów ma osobliwości (ramię Y-Z-Y przy odwiedzeniu
  // zero, biodro X-Z-Y przy nodze prosto w przód). Start w osobliwości albo po
  // złej stronie lokalnego minimum zatrzymuje iterację, więc gdy wynik jest
  // słaby, dokładamy zgrubny skan siatki — to samo liczenie w przód, 64
  // obliczenia dla stawu o trzech kątach.
  if (best.err > TOLERANCE) {
    for (const seed of coarseScan(group, names, links, goal)) {
      const scanned = descend(group, names, seed, links, goal, steps);
      if (scanned.err < best.err) best = scanned;
      if (best.err <= TOLERANCE) break;
    }
  }

  const out = { ...angles };
  names.forEach((n, i) => {
    out[n] = Math.round(best.x[i] * 10) / 10;
  });
  return out;
}

/**
 * Kilka najlepszych punktów startowych z rzadkiej siatki kątów.
 *
 * Zwracamy trzy, a nie jeden: najlepszy punkt siatki bywa po złej stronie
 * lokalnego minimum, a wtedy iteracja z niego zjeżdża w to samo miejsce.
 */
function coarseScan(group, names, chain, goal, keep = 3) {
  const grids = names.map((n) => {
    const [min, max] = RANGE[group]?.[n] ?? [-180, 180];
    return [0, 1, 2, 3].map((i) => min + ((max - min) * i) / 3);
  });

  const dir = new THREE.Vector3();
  const found = [];

  const walk = (depth, values) => {
    if (depth === names.length) {
      directionFor(group, asAngles(names, values), chain, dir);
      found.push({ values: values.slice(), err: dir.distanceToSquared(goal) });
      return;
    }
    for (const v of grids[depth]) walk(depth + 1, [...values, v]);
  };
  walk(0, []);

  found.sort((a, b) => a.err - b.err);
  return found.slice(0, keep).map((f) => f.values);
}

/** Levenberg-Marquardt: krok przyjmujemy tylko wtedy, gdy zmniejsza błąd. */
function descend(group, names, seed, chain, goal, steps) {
  const x = seed.slice();
  const current = new THREE.Vector3();
  const probe = new THREE.Vector3();
  const residual = new THREE.Vector3();
  const trial = new THREE.Vector3();
  const h = 0.5; // stopnie, do różnic skończonych

  let lambda = 1e-3;
  directionFor(group, asAngles(names, x), chain, current);
  let err = current.distanceToSquared(goal);

  for (let iter = 0; iter < steps && err > 1e-10; iter++) {
    residual.subVectors(current, goal);

    // Jakobian 3 x n, liczony różnicami skończonymi.
    const J = [];
    for (let i = 0; i < x.length; i++) {
      const bumped = x.slice();
      bumped[i] += h;
      directionFor(group, asAngles(names, bumped), chain, probe);
      J.push([(probe.x - current.x) / h, (probe.y - current.y) / h, (probe.z - current.z) / h]);
    }

    const delta = solveNormalEquations(J, residual, lambda);
    if (!delta) break;

    const next = x.map((v, i) => {
      const [min, max] = RANGE[group]?.[names[i]] ?? [-180, 180];
      return Math.min(max, Math.max(min, v - delta[i]));
    });

    directionFor(group, asAngles(names, next), chain, trial);
    const nextErr = trial.distanceToSquared(goal);

    if (nextErr < err) {
      const moved = next.reduce((s, v, i) => s + Math.abs(v - x[i]), 0);
      x.splice(0, x.length, ...next);
      current.copy(trial);
      err = nextErr;
      lambda = Math.max(lambda / 3, 1e-9);
      // Przycięcie do zakresu potrafi zatrzymać krok — kończyna dobiła do
      // granicy suwaka i dalsze kręcenie nic nie da.
      if (moved < 1e-4) break;
    } else {
      lambda *= 5;
      if (lambda > 1e6) break;
    }
  }

  return { x, err };
}

function asAngles(names, values) {
  const o = {};
  names.forEach((n, i) => {
    o[n] = values[i];
  });
  return o;
}

/**
 * Rozwiązuje (JᵀJ + λI) d = Jᵀ r dla n = 1..3, eliminacją Gaussa.
 * Tłumienie λ trzyma krok skończony, gdy staw jest w konfiguracji, w której
 * dwa kąty robią to samo.
 */
function solveNormalEquations(J, r, damping) {
  const n = J.length;
  const A = [];
  const b = [];

  for (let i = 0; i < n; i++) {
    b.push(J[i][0] * r.x + J[i][1] * r.y + J[i][2] * r.z);
    A.push([]);
    for (let k = 0; k < n; k++) {
      const dot = J[i][0] * J[k][0] + J[i][1] * J[k][1] + J[i][2] * J[k][2];
      A[i].push(i === k ? dot + damping : dot);
    }
  }

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-12) return null;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    for (let row = col + 1; row < n; row++) {
      const f = A[row][col] / A[col][col];
      for (let k = col; k < n; k++) A[row][k] -= f * A[col][k];
      b[row] -= f * b[col];
    }
  }

  const d = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < n; k++) sum -= A[row][k] * d[k];
    d[row] = sum / A[row][row];
  }
  return d;
}
