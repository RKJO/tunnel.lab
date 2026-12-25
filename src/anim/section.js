import * as THREE from 'three';
import { FLIGHT_LIMIT, MIN_STEP, clampToChamber, clipDuration, poseIdAt } from './clip.js';
import { headingAt, wrap } from './orientation.js';
import { readAngle } from '../poses/tunable.js';
import { deg } from '../poses/schema.js';

/**
 * Edycja kilku waypointów Toru naraz: odcinka albo pojedynczych numerów (`indices`, rosnąco).
 *
 * Zmieniają się TYLKO zaznaczone. Pozycja i kurs obowiązują „od waypointu w przód", więc sama zmiana na odcinku
 * ruszałaby też resztę Toru; `onlyOn` wpisuje wtedy waypointom za nim wprost to, co dziedziczyły przed zmianą.
 *
 * Każda funkcja oddaje NOWY klip (albo ten sam, gdy nie ma czego zmienić) — na tym stoi historia cofania.
 */

/** Zaznaczenie jako ciągłe odcinki `[od, do]`. */
export function runsOf(indices) {
  const runs = [];
  for (const i of indices) {
    if (runs.at(-1)?.[1] === i - 1) runs.at(-1)[1] = i;
    else runs.push([i, i]);
  }
  return runs;
}

/** Co obowiązuje na waypoincie: Pozycja, strojenie i kurs, własne albo odziedziczone. */
const stateAt = (clip, i) => ({ poseId: null, tune: null, ...poseIdAt(clip, i), heading: headingAt(clip, i) });

/**
 * Wpisuje waypointom to, co ma na nich obowiązywać (`want[i]`, `null` = zostaw), ale tylko tam, gdzie nie wychodzi
 * to już z dziedziczenia: w danych mają zostać punkty zmiany, nie powtórzenia.
 */
function settle(clip, want) {
  const waypoints = [...clip.waypoints];
  const next = { ...clip, waypoints };
  want.forEach((w, i) => {
    if (!w) return;
    const is = stateAt(next, i);
    if (w.poseId && (w.poseId !== is.poseId || w.tune !== is.tune)) {
      const { tune: _tune, ...rest } = waypoints[i];
      // Bez strojenia trzeba wpisać Pozycję, inaczej waypoint wziąłby strojenie z poprzednich.
      const pose = w.poseId === is.poseId && w.tune ? {} : { poseId: w.poseId };
      waypoints[i] = { ...rest, ...pose, ...(w.tune ? { tune: w.tune } : {}) };
    }
    if (w.heading !== is.heading) waypoints[i] = { ...waypoints[i], heading: w.heading };
  });
  return next;
}

/** `change(clip)` na zaznaczonych; reszta Toru wygląda jak przed zmianą. Liczba waypointów zostaje. */
export function onlyOn(clip, indices, change) {
  const next = change(clip);
  if (next === clip) return clip;
  const chosen = new Set(indices);
  return settle(next, clip.waypoints.map((_, i) => (chosen.has(i) ? null : stateAt(clip, i))));
}

/** Usuwa zaznaczone. Wszystkich nie da się usunąć — flyer musi gdzieś być. */
export function removeWaypoints(clip, indices) {
  const gone = new Set(indices);
  const left = clip.waypoints.flatMap((_, i) => (gone.has(i) ? [] : [i]));
  if (left.length === 0 || left.length === clip.waypoints.length) return clip;
  const waypoints = left.map((i) => clip.waypoints[i]);
  // Pętla poniżej trzech waypointów przestaje być pętlą.
  return settle({ ...clip, closed: clip.closed && waypoints.length >= 3, waypoints }, left.map((i) => stateAt(clip, i)));
}

/**
 * Gdzie wolno stać waypointowi: granica jego sylwetki, a dla tego, który już stoi dalej (szkic z filmu zaczyna się
 * w drzwiach) — miejsce, które ma. Inaczej pierwszy ruch suwaka przestawiłby go, choć nikt o to nie prosił.
 */
function roomAt(at, limit, origin) {
  return {
    radius: Math.max(limit.radius, Math.hypot(at.x + origin.x, at.z + origin.z)),
    minY: Math.min(limit.minY, at.y),
    maxY: Math.max(limit.maxY, at.y),
  };
}

const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });

/**
 * Przesuwa zaznaczone razem, o tyle samo: kształt odcinka zostaje. Przy szybie staje cała grupa, zamiast rozjechać
 * się o to, że każda sylwetka ma inną granicę.
 */
export function moveWaypoints(clip, indices, delta, limitOf = () => FLIGHT_LIMIT, origin = ZERO) {
  const rooms = indices.map((i) => ({ at: clip.waypoints[i].at, ...roomAt(clip.waypoints[i].at, limitOf(clip, i), origin) }));
  const y = Math.max(
    Math.max(...rooms.map((r) => r.minY - r.at.y)),
    Math.min(Math.min(...rooms.map((r) => r.maxY - r.at.y)), delta.y)
  );
  // Przesunięcie ma trafić w krąg KAŻDEGO waypointu: dociągane do nich po kolei, aż pasuje do wszystkich.
  let { x, z } = delta;
  for (let pass = 0, fits = false; pass < 60 && !fits; pass += 1) {
    fits = true;
    for (const { at, radius } of rooms) {
      const [px, pz] = [at.x + origin.x, at.z + origin.z];
      const r = Math.hypot(px + x, pz + z);
      if (r <= radius + 1e-9) continue;
      fits = false;
      x = ((px + x) * radius) / r - px;
      z = ((pz + z) * radius) / r - pz;
    }
  }
  const chosen = new Set(indices);
  return {
    ...clip,
    waypoints: clip.waypoints.map((k, i) => (chosen.has(i) ? { ...k, at: { x: k.at.x + x, y: k.at.y + y, z: k.at.z + z } } : k)),
  };
}

const tenth = (v) => Math.round(v * 10) / 10;

/** Obraca zaznaczone o tyle samo stopni wokół osi tunelu. */
export function turnWaypoints(clip, indices, degrees) {
  const chosen = new Set(indices);
  return onlyOn(clip, indices, (c) => ({
    ...c,
    waypoints: c.waypoints.map((k, i) => (chosen.has(i) ? { ...k, heading: tenth(wrap(headingAt(clip, i) + degrees)) } : k)),
  }));
}

/**
 * Przesuwa zaznaczone w czasie razem, z zaciskiem między sąsiadami spoza zaznaczenia (jak `setWaypointTime`).
 * Pierwszy waypoint jest początkiem Toru, więc stoi.
 */
export function shiftWaypointTimes(clip, indices, seconds) {
  const w = clip.waypoints;
  const moving = new Set(indices.filter((i) => i > 0));
  let [lo, hi] = [-Infinity, Infinity];
  for (const i of moving) {
    if (!moving.has(i - 1)) lo = Math.max(lo, w[i - 1].t + MIN_STEP - w[i].t);
    if (w[i + 1] && !moving.has(i + 1)) hi = Math.min(hi, w[i + 1].t - MIN_STEP - w[i].t);
  }
  // Sąsiad bliżej niż odstęp: w tę stronę nie ma dokąd ruszyć, ale w drugą dalej wolno.
  const by = Math.round(Math.min(Math.max(hi, 0), Math.max(Math.min(lo, 0), seconds)) * 100) / 100;
  if (moving.size === 0 || by === 0) return clip;
  return { ...clip, waypoints: w.map((k, i) => (moving.has(i) ? { ...k, t: Math.round((k.t + by) * 100) / 100 } : k)) };
}

/* --- Wygładzanie --- */

/** Co wygładzać: miejsce w komorze (z tempem lotu), obrót całego ciała, stawy. */
export const SMOOTH_PARTS = ['place', 'turn', 'joints'];

/**
 * Układ równań wygładzania dla podanych czasów: `solve(values)` oddaje wartości z wygładzonymi `free`, reszta stoi.
 *
 * To splajn wygładzający: każdy punkt trzyma się swojego miejsca (waga: ile czasu na niego przypada), a zmiana
 * prędkości kosztuje. Przy tym koszcie ruch o okresie `seconds` traci połowę wysokości, dwa razy krótszy prawie
 * znika, dwa razy dłuższy prawie zostaje — liczy się czas, a nie to, jak gęsto stoją waypointy. Jednostajny lot
 * i jednostajny obrót zostają co do joty. `linked(i)`: czy waypointy i−1, i, i+1 to jeden ruch.
 */
function smoother(t, free, seconds, linked = () => true) {
  const row = new Map(free.map((i, k) => [i, k]));
  const size = free.length;
  const stiff = (seconds / (2 * Math.PI)) ** 4;
  const hold = free.map((i) => (t[i + 1] - t[i - 1]) / 2);
  const m = free.map((_, k) => {
    const line = new Float64Array(size);
    line[k] = hold[k];
    return line;
  });
  const bends = [];
  for (let i = 1; i < t.length - 1; i += 1) {
    const three = [i - 1, i, i + 1];
    if (!linked(i) || !three.some((j) => row.has(j))) continue;
    const [a, b] = [t[i] - t[i - 1], t[i + 1] - t[i]];
    const w = [1 / a, -1 / a - 1 / b, 1 / b];
    const cost = (2 * stiff) / (a + b);
    bends.push({ three, w, cost });
    three.forEach((p, k) => {
      if (!row.has(p)) return;
      three.forEach((q, l) => {
        if (row.has(q)) m[row.get(p)][row.get(q)] += cost * w[k] * w[l];
      });
    });
  }
  // Każde równanie łączy najwyżej dwóch sąsiadów w każdą stronę, więc eliminacja nie wychodzi poza to pasmo.
  const band = (k) => Math.min(size - 1, k + 2);
  for (let p = 0; p < size; p += 1) {
    for (let r = p + 1; r <= band(p); r += 1) {
      const f = m[r][p] / m[p][p];
      for (let c = p; c <= band(p); c += 1) m[r][c] -= f * m[p][c];
      m[r][p] = f;
    }
  }
  return (values) => {
    const x = free.map((i, k) => hold[k] * values[i]);
    for (const { three, w, cost } of bends) {
      const fixed = three.reduce((sum, q, l) => (row.has(q) ? sum : sum + w[l] * values[q]), 0);
      three.forEach((p, k) => {
        if (row.has(p)) x[row.get(p)] -= cost * w[k] * fixed;
      });
    }
    for (let p = 0; p < size; p += 1) for (let r = p + 1; r <= band(p); r += 1) x[r] -= m[r][p] * x[p];
    for (let p = size - 1; p >= 0; p -= 1) {
      for (let c = p + 1; c <= band(p); c += 1) x[p] -= m[p][c] * x[c];
      x[p] /= m[p][p];
    }
    const out = [...values];
    free.forEach((i, k) => {
      out[i] = x[k];
    });
    return out;
  };
}

const UP = new THREE.Vector3(0, 1, 0);
const bodyOf = ({ pitch, yaw, roll }) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(pitch), deg(yaw), deg(roll)));
const courseOf = (degrees) => new THREE.Quaternion().setFromAxisAngle(UP, deg(degrees));

/** Obrót z `from` do `to` jako wektor (oś razy kąt), najkrótszą drogą. Równe pół obrotu: w tę stronę, w którą kręci player. */
function spinBetween(from, to) {
  const q = to.clone().multiply(from.clone().invert());
  const sign = q.w < -1e-9 || (Math.abs(q.w) <= 1e-9 && q.y < 0) ? -1 : 1;
  const v = new THREE.Vector3(q.x, q.y, q.z).multiplyScalar(sign);
  const s = v.length();
  return s < 1e-12 ? v.set(0, 0, 0) : v.multiplyScalar((2 * Math.atan2(s, sign * q.w)) / s);
}
const turnBy = (v) => {
  const angle = v.length();
  return angle < 1e-12 ? new THREE.Quaternion() : new THREE.Quaternion().setFromAxisAngle(v.clone().divideScalar(angle), angle);
};

/**
 * Wygładzone orientacje całego ciała. Kursu i kątów ciała nie da się wygładzać osobno: u flyera głową w dół ten sam
 * obrót raz siedzi w kursie, raz w pochyleniu, i obie liczby skaczą, choć ciało obraca się równo. Dlatego idzie
 * orientacja złożona, rozwinięta na sumę małych obrotów — jednostajny obrót, także pełne 360°, jest wtedy prostą.
 * Obroty wokół różnych osi nie dodają się dokładnie, stąd kilka przejść, każde od wyniku poprzedniego: przy łagodnym
 * wygładzaniu 3–10, przy najmocniejszym do 40.
 */
function smoothTurns(turns, free, solve) {
  const now = [...turns];
  for (let pass = 0, furthest = Infinity; pass < 40 && furthest > deg(0.05); pass += 1) {
    const sums = [new THREE.Vector3()];
    for (let i = 1; i < now.length; i += 1) sums.push(spinBetween(now[i - 1], now[i]).add(sums[i - 1]));
    const wish = sums.map((v, i) => spinBetween(now[i], turns[i]).add(v));
    const [x, y, z] = ['x', 'y', 'z'].map((axis) => solve(wish.map((v) => v[axis])));
    furthest = 0;
    for (const i of free) {
      const step = new THREE.Vector3(x[i], y[i], z[i]).sub(sums[i]);
      furthest = Math.max(furthest, step.length());
      now[i] = turnBy(step).multiply(now[i]);
    }
  }
  return now;
}

const SIDES = ['left', 'right'];

/** Kąty stawów wpisane w strojenie: `[strona albo null, staw, kąt]`. */
const anglesIn = (joints, side = null) =>
  Object.entries(joints ?? {}).flatMap(([group, angles]) =>
    SIDES.includes(group) ? anglesIn(angles, group) : Object.keys(angles).map((angle) => [side, group, angle])
  );

/**
 * Wygładza zaznaczone waypointy: znikają drgania i zygzaki krótsze niż `seconds`, dłuższe ruchy zostają.
 *
 * Reszta Toru stoi, a razem z nią pierwszy i ostatni waypoint; odcinek wpada w sąsiadów bez kantu, bo liczą się
 * razem z nim. Obrót i stawy nie przechodzą przez zmianę Pozycji: przejście zostaje takie, jakie ułożyłeś.
 * Nikt nie wychodzi za granicę swojej sylwetki dalej, niż już stał.
 *
 * `parts`: co wygładzać (`SMOOTH_PARTS`); `poseOf(clip, i)` i `limitOf(clip, i)` jak w `App`.
 */
export function smoothWaypoints(clip, indices, seconds, { parts = SMOOTH_PARTS, poseOf, limitOf = () => FLIGHT_LIMIT, origin = ZERO } = {}) {
  const n = clip.waypoints.length;
  // Pętla wraca na pierwszy waypoint, więc on jest jej początkiem i końcem.
  const chain = clip.closed ? [...clip.waypoints, { ...clip.waypoints[0], t: clip.waypoints[0].t + clipDuration(clip) }] : clip.waypoints;
  const t = chain.map((k) => k.t);
  const inside = (i) => i > 0 && i < chain.length - 1;
  const free = indices.filter(inside);
  if (!(seconds > 0) || free.length === 0) return clip;

  const states = chain.map((_, i) => stateAt(clip, i % n));
  const poses = chain.map((_, i) => poseOf?.(clip, i % n) ?? null);
  const steady = (i) => inside(i) && Boolean(poses[i]) && states[i - 1].poseId === states[i].poseId && states[i].poseId === states[i + 1].poseId;
  const flown = free.filter(steady);
  const solve = flown.length ? smoother(t, flown, seconds, steady) : null;

  if (solve && parts.includes('turn')) {
    const bodies = poses.map((p) => bodyOf(p?.body ?? { pitch: 0, yaw: 0, roll: 0 }));
    const turns = chain.map((_, i) => courseOf(states[i].heading).multiply(bodies[i]));
    const smooth = smoothTurns(turns, flown, solve);
    for (const i of flown) {
      // W kurs idzie tyle zmiany, ile jest jej wokół pionu; ciału zostaje przechył, a gdy go nie ma, stoi nietknięte.
      const change = smooth[i].clone().multiply(turns[i].clone().invert());
      const heading = tenth(wrap(states[i].heading + THREE.MathUtils.radToDeg(2 * Math.atan2(change.y, change.w))));
      const body = courseOf(-heading).multiply(smooth[i]);
      states[i] = { ...states[i], heading };
      if (body.angleTo(bodies[i]) < deg(0.2)) continue;
      const { x, y, z } = new THREE.Euler().setFromQuaternion(body);
      const [pitch, yaw, roll] = [x, y, z].map((v) => tenth(THREE.MathUtils.radToDeg(v)));
      states[i].tune = { ...states[i].tune, body: { pitch, yaw, roll } };
    }
  }

  if (solve && parts.includes('joints')) {
    for (const [a, b] of runsOf(flown)) {
      const from = steady(a - 1) ? a - 2 : a - 1;
      const near = Array.from({ length: (steady(b + 1) ? b + 2 : b + 1) - from + 1 }, (_, k) => from + k);
      const paths = [...new Map(near.flatMap((i) => anglesIn(poses[i].joints)).map((path) => [path.join('.'), path])).values()];
      const valueAt = ([side, group, angle], i) => (poses[i] ? readAngle(poses[i], { group, angle }, side) : 0);
      const moving = paths.filter((path) => near.some((i) => valueAt(path, i) !== valueAt(path, from)));
      if (moving.length === 0) continue;
      const smooth = moving.map((path) => solve(poses.map((_, i) => valueAt(path, i))));
      for (let i = a; i <= b; i += 1) {
        const joints = structuredClone(states[i].tune?.joints ?? {});
        // `null` po stronie to „strony równe": wraca wpisane liczbami, bo wygładzona różnica stron potrzebuje tej gałęzi.
        const even = paths.filter(([side]) => side && joints[side] === null);
        const put = ([side, group, angle], value) => {
          const place = side ? (joints[side] ??= {}) : joints;
          place[group] = { ...place[group], [angle]: tenth(value) };
        };
        even.forEach((path) => put(path, valueAt(path, i)));
        moving.forEach((path, k) => put(path, smooth[k][i]));
        states[i] = { ...states[i], tune: { ...states[i].tune, joints } };
      }
    }
  }

  const shaped = settle(clip, clip.waypoints.map((_, i) => states[i]));
  if (!parts.includes('place')) return shaped;

  const place = smoother(t, free, seconds);
  const [x, y, z] = ['x', 'y', 'z'].map((axis) => place(chain.map((k) => k.at[axis])));
  const mm = (v) => Math.round(v * 1000) / 1000;
  return {
    ...shaped,
    waypoints: shaped.waypoints.map((k, i) => {
      if (!free.includes(i)) return k;
      const at = clampToChamber({ x: x[i], y: y[i], z: z[i] }, roomAt(k.at, limitOf(shaped, i), origin), null, origin);
      return { ...k, at: { x: mm(at.x), y: mm(at.y), z: mm(at.z) } };
    }),
  };
}
