import * as THREE from 'three';

/**
 * Rysunek na zatrzymanej klatce lotu: strzałka, obrót i linia od ręki (`DrawingLayer`, `server/library/drawings.py`).
 *
 * Punkty nie są zapisane w tunelu, tylko względem miejsca na ciele (`part` i `k`: ułamek drogi od stawu do stawu),
 * w osiach sylwetki. Poprawiony lot zabiera więc strzałkę ze sobą. `part: null` = zaczęta obok ciała: stoi w tunelu.
 */

/** Części ciała, których łapie się rysunek: od stawu do stawu (`NODE_BONES`), z grubością w metrach. */
const LIMBS = {
  hand: ['dłoń', 'prawa', 'lewa', 'wrist', 'hand', 0.1],
  forearm: ['przedramię', 'prawe', 'lewe', 'elbow', 'wrist', 0.1],
  arm: ['ramię', 'prawe', 'lewe', 'shoulder', 'elbow', 0.11],
  foot: ['stopa', 'prawa', 'lewa', 'ankle', 'foot', 0.12],
  shin: ['goleń', 'prawa', 'lewa', 'knee', 'ankle', 0.13],
  thigh: ['udo', 'prawe', 'lewe', 'hip', 'knee', 0.16],
};
export const PARTS = {
  head: { label: 'głowa', from: 'neck', to: 'headTop', r: 0.2 },
  torso: { label: 'tułów', from: 'spineB', to: 'neck', r: 0.29 },
  pelvis: { label: 'biodra', from: 'pelvis', to: 'spineB', r: 0.27 },
  ...Object.fromEntries(
    Object.entries(LIMBS).flatMap(([key, [name, right, left, from, to, r]]) => [
      [`${key}_right`, { label: `${right} ${name}`, from: `${from}_right`, to: `${to}_right`, r }],
      [`${key}_left`, { label: `${left} ${name}`, from: `${from}_left`, to: `${to}_left`, r }],
    ])
  ),
};

/** Tak blisko (s) zegara leży rysunek, żeby był „na tej klatce”. Mniej niż klatka filmu 25/s. */
export const NEAR = 0.035;
export const MAX_PEN_POINTS = 600;

const v3 = (a) => new THREE.Vector3(...a);
const round = (v) => v.toArray().map((n) => Math.round(n * 1e4) / 1e4);

/** Rysunek na tej klatce albo `undefined`. */
export const drawingAt = (drawings, t) => drawings.find((d) => Math.abs(d.t - t) < NEAR);

/**
 * Układ, w którym zapisany jest element: punkt na ciele, oś tej części i osie sylwetki.
 * `frame` = `{ at(staw) → Vector3 | null, q }` flyera w tej klatce. `null`, gdy model się jeszcze wczytuje.
 */
export function baseOf({ part, k = 0 }, frame) {
  if (!part) return { o: new THREE.Vector3(), q: new THREE.Quaternion(), axis: null };
  const def = PARTS[part];
  const from = def && frame?.at(def.from);
  const to = from && frame.at(def.to);
  if (!to) return null;
  return { o: from.clone().lerp(to, k), q: frame.q, axis: to.clone().sub(from).normalize() };
}

export const toWorld = (base, p) => v3(p).applyQuaternion(base.q).add(base.o);
export const toLocal = (base, v) => round(v.clone().sub(base.o).applyQuaternion(base.q.clone().invert()));

/** `dir` bez składowej wzdłuż osi, jako kierunek. */
export function across(dir, axis) {
  const u = dir.clone().addScaledVector(axis, -dir.dot(axis));
  return u.lengthSq() > 1e-8 ? u.normalize() : new THREE.Vector3(axis.y, axis.z, axis.x).cross(axis).normalize();
}

/** Każdy element to łamana w tunelu: tak samo się rysuje, trafia palcem i odsłania. */
export function pointsOf(item, base) {
  if (item.type === 'pen') return item.pts.map((p) => toWorld(base, p));
  if (item.type === 'arrow') {
    const [a, m, b] = [item.a, item.m, item.b].map((p) => toWorld(base, p));
    // Łuk przechodzi PRZEZ środkowy uchwyt, a nie obok niego.
    const c = m.multiplyScalar(2).sub(a.clone().add(b).multiplyScalar(0.5));
    return new THREE.QuadraticBezierCurve3(a, c, b).getPoints(28);
  }
  const u = across(v3(item.u).applyQuaternion(base.q), base.axis);
  const w = base.axis.clone().cross(u);
  const r = PARTS[item.part].r + 0.05;
  const n = Math.max(6, Math.round(Math.abs(item.deg) / 6));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = THREE.MathUtils.degToRad((i / n - 0.5) * item.deg);
    return base.o.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r);
  });
}

/** Uchwyty zaznaczonego elementu: `[nazwa, punkt w tunelu]`. */
export function handlesOf(item, base) {
  if (item.type === 'arrow') return ['a', 'm', 'b'].map((key) => [key, toWorld(base, item[key])]);
  if (item.type === 'turn') return [['end', pointsOf(item, base).at(-1)]];
  return [];
}

/** Kąt obrotu co 5°, od 15° do 330° w każdą stronę. */
export function snapDeg(deg) {
  const d = THREE.MathUtils.clamp(Math.round(deg / 5) * 5, -330, 330);
  return Math.abs(d) < 15 ? (d < 0 ? -15 : 15) : d;
}

/** Przesunięcie uchwytu strzałki; środek jedzie o połowę, żeby łuk został łukiem. */
export function moveHandle(item, key, base, to) {
  const was = toWorld(base, item[key]);
  const next = { ...item, [key]: toLocal(base, to) };
  if (key !== 'm') next.m = toLocal(base, toWorld(base, item.m).addScaledVector(to.clone().sub(was), 0.5));
  return next;
}

/** Kadr rysunku na tym ekranie: węższy (telefon) niż przy rysowaniu (tablet) staje dalej, żeby nic nie wypadło. */
export function shotFor({ position, target, fov, aspect }, now) {
  const at = v3(target);
  const back = v3(position).sub(at);
  const far = Math.min(26, back.length() * Math.max(1, aspect / now));
  return { position: at.clone().add(back.setLength(far)).toArray(), target: [...target], fov };
}

/** O ile stopni kamera patrzy inaczej niż w zapisanym kadrze. */
export function turnedAway(camera, position, target) {
  const a = v3(camera.position).sub(v3(camera.target));
  return THREE.MathUtils.radToDeg(a.angleTo(position.clone().sub(target)));
}

/** Kadr kamery zapisywany razem z rysunkiem. */
export function cameraShot(camera, controls) {
  const r = (v) => Math.round(v * 1e3) / 1e3;
  return { position: camera.position.toArray().map(r), target: controls.target.toArray().map(r), fov: r(camera.fov), aspect: r(camera.aspect) };
}
