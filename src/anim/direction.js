import * as THREE from 'three';
import { makeRigBuffer, poseRig } from '../scene/rig.js';
import { clipDuration, sampleClip } from './clip.js';
import { t } from '../i18n.js';

/**
 * Gdzie flyer jest i gdzie ma klatkę, chwila po chwili: plan z góry przy playerze (`DirectionPlan`)
 * i sprawdzanie szkiców z filmu (`tools/pose-from-video/facing.mjs`) liczą to jedną miarą.
 */

/** Od tylu (z 1) klatka patrzy wyraźnie na oś tunelu albo na szybę; mniej to lot bokiem. */
export const CLEAR = 0.4;
/** Ile (z 1) długości tułowia stoi w pionie: mniej znaczy, że flyer leży. */
export const STANDS = 0.5;

const _q = new THREE.Quaternion();

/** Jedna chwila lotu: środek tułowia, jego długość (biodra → szyja) i kierunek klatki, wektory jednostkowe w tunelu. */
export function rowOf(t, middle, length, chest) {
  const radius = Math.hypot(middle.x, middle.z);
  const level = Math.hypot(chest.x, chest.z);
  return {
    t, x: middle.x, y: middle.y, z: middle.z, radius,
    inface: radius * level > 1e-6 ? -(middle.x * chest.x + middle.z * chest.z) / (radius * level) : 0,
    up: length.y, belly: -chest.y, way: Math.atan2(chest.x, chest.z), axis: Math.atan2(length.x, length.z),
  };
}

/**
 * Co `step` sekund Toru wiersz: gdzie jest środek tułowia i jak daleko od osi (w carvingu głowa leci bliżej niż
 * biodra), gdzie patrzy klatka (`inface`: 1 = prosto na oś, -1 = na szybę), jak bardzo flyer stoi (`up`: 1 = head up,
 * -1 = head down), jak bardzo klatka patrzy w siatkę (`belly`) oraz kierunki na planie z góry, w radianach od +Z do +X:
 * klatki (`way`) i głowy (`axis`). `poseOf(clip, i)` jak w `sampleClip`.
 */
export function rowsOf(clip, poseOf, step = 0.05) {
  const rig = makeRigBuffer();
  const [middle, length, chest] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const rows = [];
  const start = clip.waypoints[0].t;
  for (let t = start; t <= start + clipDuration(clip) + 1e-9; t += step) {
    const { pose, orientation, at } = sampleClip(clip, t, null, { poseOf });
    if (!pose) return [];
    poseRig(pose, rig, { applyBodyOrientation: false });
    length.copy(rig.position.neck).applyQuaternion(orientation);
    middle.copy(length).multiplyScalar(0.5).add(at);
    chest.set(0, 0, 1).applyQuaternion(_q.copy(orientation).multiply(rig.quaternion.spineC));
    rows.push(rowOf(t, middle, length.normalize(), chest));
  }
  return rows;
}

const STAYS = 0.6; // sekund w każdą stronę: przejście między head down i head up przez plecy trwa krócej
const NEAR = 0.35; // metrów od osi: bliżej „do środka” i „do szyby” nic nie znaczą

/**
 * To samo z tym, co pokazuje strzałka na planie: `arrow` (kierunek, radiany jak `way`), `reach` (ile z 1 leży w poziomie)
 * i `face`: „in” = do osi, „out” = do szyby, „side” = bokiem, `null` tuż przy osi.
 *
 * Stojącego (head up, head down) pokazuje klatka, leżącego głowa: na brzuchu i na plecach klatka patrzy w siatkę albo
 * w sufit. Leżenie krótsze niż `STAYS` to obrót przez plecy, nie lot na plecach, i strzałka zostaje przy klatce.
 */
export function arrowsOf(rows, step = 0.05) {
  const span = Math.round(STAYS / step);
  const lay = [0];
  for (const r of rows) lay.push(lay.at(-1) + (Math.abs(r.up) < STANDS ? 1 : 0));
  return rows.map((r, k) => {
    const [from, to] = [Math.max(0, k - span), Math.min(rows.length, k + span + 1)];
    const lying = (lay[to] - lay[from]) / (to - from) > 0.5;
    const arrow = lying ? r.axis : r.way;
    const inward = r.radius < NEAR ? null : -(r.x * Math.sin(arrow) + r.z * Math.cos(arrow)) / r.radius;
    const face = inward === null ? null : inward >= CLEAR ? 'in' : inward <= -CLEAR ? 'out' : 'side';
    return { ...r, lying, arrow, reach: Math.sqrt(Math.max(0, 1 - (lying ? r.up : r.belly) ** 2)), face };
  });
}

const STANDING = { in: 'inface', out: 'outface', side: t('bokiem') };
const HEAD = { in: t('do środka'), out: t('do szyby'), side: t('bokiem') };

/** Podpis pod planem: „HD inface”, „HU outface”, a dla leżącego dokąd leży głową: „belly, do środka”. Tuż przy osi samo „HD” albo „belly”. */
export function faceText({ up, belly, lying, face }) {
  if (lying) return [belly >= STANDS ? 'belly' : belly <= -STANDS ? 'back' : 'side', HEAD[face]].filter(Boolean).join(', ');
  const stands = up >= STANDS ? 'HU' : up <= -STANDS ? 'HD' : '';
  return [stands, STANDING[face]].filter(Boolean).join(' ');
}
