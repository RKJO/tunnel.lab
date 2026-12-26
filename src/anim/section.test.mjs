/** Edycja kilku waypointów naraz: usuwanie, przesuwanie, obrót, czas i wygładzanie odcinka. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { defineClip, poseIdAt, sampleClip, FLIGHT_LIMIT } from './clip.js';
import { headingAt, wrap } from './orientation.js';
import { applyOverrides, readAngle } from '../poses/tunable.js';
import { definePose } from '../poses/schema.js';
import {
  runsOf,
  onlyOn,
  removeWaypoints,
  moveWaypoints,
  turnWaypoints,
  shiftWaypointTimes,
  smoothWaypoints,
} from './section.js';

const POSES = Object.fromEntries(
  [
    { id: 'belly', orientation: 'belly', body: { pitch: 90 } },
    { id: 'back', orientation: 'back', body: { pitch: -90 } },
    { id: 'hd', orientation: 'head-down', body: { pitch: 180 }, joints: { left: { knee: { bend: 40 }, elbow: { bend: 25 } }, right: { knee: { bend: 40 } } } },
  ].map((p) => [p.id, definePose({ name: p.id, ...p })])
);
const poseOf = (clip, i) => {
  const at = poseIdAt(clip, i);
  return at ? applyOverrides(POSES[at.poseId], at.tune) : null;
};
const range = (n) => Array.from({ length: n }, (_, i) => i);
const track = (n, waypoint, more = {}) =>
  defineClip({ id: 'tor', waypoints: range(n).map((i) => ({ t: i, at: { x: 0, y: 1.5, z: 0 }, ...waypoint(i) })), ...more });
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a}, miało być ${b} ± ${eps}`);

test('zaznaczenie jako ciągłe odcinki', () => {
  assert.deepEqual(runsOf([4, 5, 6, 9]), [[4, 6], [9, 9]]);
});

const loop = (n) => track(n, (i) => ({ at: { x: Math.cos(i) * 0.5, y: 1.5, z: Math.sin(i) * 0.5 } }), { closed: true });

test('usunięcie waypointów z pętli: od trzech w górę zostaje pętlą', () => {
  const cut = removeWaypoints(loop(5), [1, 3]);
  assert.equal(cut.closed, true);
  assert.deepEqual(cut.waypoints.map((k) => k.t), [0, 2, 4]);
  assert.equal(removeWaypoints(loop(3), [0]).closed, false);
});

test('wszystkich waypointów nie da się usunąć', () => {
  const one = track(1, () => ({}));
  assert.equal(removeWaypoints(one, [0]), one);
  const three = loop(3);
  assert.equal(removeWaypoints(three, [0, 1, 2]), three);
});

test('po usunięciu odcinka reszta Toru wygląda jak przedtem, choć dziedziczyła po usuniętych', () => {
  const tune = { joints: { knee: { bend: 30 } } };
  const clip = track(6, (i) => ({ 0: { poseId: 'belly', heading: 10 }, 2: { poseId: 'back', tune, heading: 90 } })[i] ?? {});
  const cut = removeWaypoints(clip, [1, 2, 3]);
  assert.deepEqual(cut.waypoints.map((k) => k.t), [0, 4, 5]);
  assert.deepEqual(cut.waypoints[1], { ...clip.waypoints[4], poseId: 'back', tune, heading: 90 });
  assert.equal(cut.waypoints[2], clip.waypoints[5], 'dalej dziedziczenie wystarcza');
  // Nic nie przepadło z usuniętymi: Tor zostaje bez dopisków.
  assert.equal(removeWaypoints(clip, [4]).waypoints[4], clip.waypoints[5]);
});

test('przesunięcie odcinka: wszystkie o tyle samo, przy szybie staje cała grupa', () => {
  const clip = track(4, (i) => ({ at: { x: 0.2 * i, y: 1.5 + 0.1 * i, z: 0 } }));
  const moved = moveWaypoints(clip, [1, 2], { x: 0.1, y: 0.2, z: -0.3 });
  near(moved.waypoints[1].at.x, 0.3, 1e-9, 'x');
  near(moved.waypoints[2].at.y, 1.9, 1e-9, 'y');
  near(moved.waypoints[2].at.z, -0.3, 1e-9, 'z');
  assert.equal(moved.waypoints[3], clip.waypoints[3]);

  const wall = moveWaypoints(clip, [1, 2], { x: 9, y: 9, z: 0 }).waypoints;
  near(wall[2].at.x, FLIGHT_LIMIT.radius, 1e-6, 'dalszy waypoint przy szybie');
  near(wall[2].at.x - wall[1].at.x, 0.2, 1e-6, 'odstęp w bok');
  near(wall[2].at.y - wall[1].at.y, 0.1, 1e-9, 'odstęp w pionie');
  near(wall[2].at.y, FLIGHT_LIMIT.maxY, 1e-9, 'pułap');
});

test('waypoint, który już stoi poza granicą sylwetki, nie przeskakuje przy przesuwaniu grupy', () => {
  const far = FLIGHT_LIMIT.radius + 0.3;
  const clip = track(2, (i) => ({ at: { x: i ? far : 0, y: 1.5, z: 0 } }));
  near(moveWaypoints(clip, [0, 1], { x: 0, y: 0.1, z: 0 }).waypoints[1].at.x, far, 1e-9, 'sama wysokość');
  near(moveWaypoints(clip, [0, 1], { x: 0.2, y: 0, z: 0 }).waypoints[0].at.x, 0, 1e-9, 'dalej od osi nie wolno');
  near(moveWaypoints(clip, [0, 1], { x: -0.2, y: 0, z: 0 }).waypoints[1].at.x, far - 0.2, 1e-9, 'do środka wolno');
});

test('obrót odcinka: o tyle samo od tego, co obowiązywało; waypoint za nim zostaje przy swoim kursie', () => {
  const clip = track(5, (i) => (i === 1 ? { heading: 170 } : {}));
  const turned = turnWaypoints(clip, [1, 2], 30);
  assert.deepEqual(range(5).map((i) => headingAt(turned, i)), [0, -160, -160, 170, 170]);
  assert.equal(turned.waypoints[4], clip.waypoints[4]);
});

test('zmiana tylko na zaznaczonych: Pozycja nie leje się dalej', () => {
  const clip = track(5, (i) => (i === 0 ? { poseId: 'belly' } : {}));
  const next = onlyOn(clip, [1, 2], (c) => ({ ...c, waypoints: c.waypoints.map((k, i) => (i === 1 ? { ...k, poseId: 'back' } : k)) }));
  assert.deepEqual(range(5).map((i) => poseIdAt(next, i).poseId), ['belly', 'back', 'back', 'belly', 'belly']);
  assert.equal(onlyOn(clip, [1], (c) => c), clip);
});

test('czas odcinka: razem, z zaciskiem między sąsiadami; pierwszy waypoint stoi', () => {
  const clip = track(5, () => ({}));
  const times = (c) => c.waypoints.map((k) => k.t);
  assert.deepEqual(times(shiftWaypointTimes(clip, [1, 2], 0.256)), [0, 1.26, 2.26, 3, 4]);
  assert.deepEqual(times(shiftWaypointTimes(clip, [1, 2], 5)), [0, 1.9, 2.9, 3, 4]);
  assert.deepEqual(times(shiftWaypointTimes(clip, [1, 3], -5)), [0, 0.1, 2, 2.1, 4]);
  assert.deepEqual(times(shiftWaypointTimes(clip, [0, 3, 4], 2)), [0, 1, 2, 5, 6]);
  assert.equal(shiftWaypointTimes(clip, [0], 1), clip);
  // Szkic z filmu ma waypointy co 0,1 s: w tę stronę nie ma dokąd ruszyć.
  const dense = track(3, (i) => ({ t: i * 0.1 }));
  assert.equal(shiftWaypointTimes(dense, [1], -1), dense);
});

/* --- Wygładzanie --- */

const all = (clip) => range(clip.waypoints.length);

test('jednostajny lot zostaje, jak był, także przy nierównych odstępach czasu', () => {
  const times = [0, 0.1, 0.5, 0.6, 1.4, 2];
  const clip = track(6, (i) => ({ t: times[i], at: { x: times[i] * 0.4 - 0.4, y: 1 + times[i] * 0.5, z: 0 } }));
  smoothWaypoints(clip, all(clip), 3).waypoints.forEach((k, i) => {
    for (const axis of ['x', 'y', 'z']) near(k.at[axis], clip.waypoints[i].at[axis], 1e-3, `waypoint ${i + 1} ${axis}`);
  });
});

test('zygzak krótszy niż podany czas znika, dłuższy ruch zostaje, a niezaznaczone i końce stoją', () => {
  // Fala 4 s i 30 cm, na niej drgania co 0,2 s po 5 cm w obie strony.
  const wave = (t) => 0.3 * Math.sin((2 * Math.PI * t) / 4);
  const clip = track(41, (i) => ({ t: i * 0.2, at: { x: wave(i * 0.2) + (i % 2 ? 0.05 : -0.05), y: 1.5, z: 0 } }));
  const chosen = range(21).map((i) => i + 10);
  const smooth = smoothWaypoints(clip, chosen, 1.2);
  for (const i of range(41)) {
    if (chosen.includes(i)) continue;
    assert.equal(smooth.waypoints[i], clip.waypoints[i], `niezaznaczony ${i + 1}`);
  }
  // Na skrajach odcinek dociąga do niezaznaczonych, które dalej drgają: liczy się środek.
  for (const i of chosen.slice(3, -3)) near(smooth.waypoints[i].at.x, wave(i * 0.2), 0.02, `waypoint ${i + 1}`);
  const whole = smoothWaypoints(clip, all(clip), 1.2);
  assert.equal(whole.waypoints[0], clip.waypoints[0]);
  assert.equal(whole.waypoints[40], clip.waypoints[40]);
});

test('mocniejsze wygładzanie prostuje odcinek, zero oddaje ten sam Tor', () => {
  const clip = track(9, (i) => ({ t: i * 0.3, at: { x: i === 4 ? 0.6 : 0, y: 1.5, z: 0 } }));
  const bump = (seconds) => smoothWaypoints(clip, [3, 4, 5], seconds).waypoints[4].at.x;
  assert.ok(bump(0.8) > bump(1.6) && bump(1.6) > bump(3), `${bump(0.8)} > ${bump(1.6)} > ${bump(3)}`);
  near(bump(3), 0, 0.06, 'z 60 cm zostaje najwyżej dziesiąta część');
  assert.equal(smoothWaypoints(clip, [3, 4, 5], 0), clip);
  assert.equal(smoothWaypoints(clip, [0, 8], 2), clip, 'sam początek i koniec nie mają czego wygładzać');
});

test('nikt nie wychodzi za granicę swojej sylwetki, a stojący dalej zostaje najdalej tam, gdzie był', () => {
  const r = FLIGHT_LIMIT.radius;
  const clip = track(7, (i) => ({ t: i * 0.3, at: { x: i === 3 ? r - 0.1 : r + 0.2, y: 1.5, z: 0 } }));
  const smooth = smoothWaypoints(clip, all(clip), 3).waypoints;
  // Bez granicy środkowy wszedłby między sąsiadów, czyli za nią.
  near(smooth[3].at.x, r, 1e-3, 'dołek wypełnia się do granicy');
  assert.ok(smooth[2].at.x > r + 0.1, 'sąsiada za granicą nic do niej nie ściąga');
  assert.ok(smooth[2].at.x <= r + 0.2 + 1e-9);
});

test('pełny obrót zostaje pełnym obrotem, tylko równym', () => {
  // 360° w 3 s, co 0,25 s, z drganiami po 12° w obie strony (kontrola: bez wygładzania krok skacze o 24°).
  const clip = track(13, (i) => ({ t: i * 0.25, heading: wrap(i * 30 + (i % 12 === 0 ? 0 : i % 2 ? 12 : -12)), ...(i ? {} : { poseId: 'belly' }) }));
  const smooth = smoothWaypoints(clip, all(clip), 1.5, { poseOf });
  const steps = range(12).map((i) => wrap(headingAt(smooth, i + 1) - headingAt(smooth, i)));
  near(steps.reduce((a, b) => a + b, 0), 360, 0.5, 'razem');
  steps.forEach((s, i) => near(s, 30, 6, `krok ${i + 1}`));
  // Sam kurs: ciało i stawy ręcznego Toru zostają nietknięte, w danych nie przybywa powtórzeń Pozycji.
  assert.ok(smooth.waypoints.slice(1).every((k) => !k.tune && !k.poseId));
});

test('głową w dół kurs i pochylenie skaczą, a ciało obraca się równo: orientacja zostaje', () => {
  // Równy przewrót przez pion, zapisany jak w szkicu z filmu: przed pionem kurs 0, za nim ten sam obrót jako kurs 180 i przechył.
  const clip = track(
    9,
    (i) => {
      const pitch = 140 + i * 10;
      const body = pitch > 180 ? { pitch: 180 - pitch, yaw: 0, roll: 180 } : { pitch, yaw: 0, roll: 0 };
      return { t: i * 0.2, poseId: 'hd', heading: pitch > 180 ? 180 : 0, tune: { body } };
    },
    { meta: { source: { t: [0, 2] } } }
  );
  // Kontrola: sąsiednie waypointy w danych dzieli 180° kursu, choć ciało obraca się między nimi o 10°.
  near(THREE.MathUtils.radToDeg(orientationAt(clip, 5).angleTo(orientationAt(clip, 4))), 10, 0.1, 'krok ciała');
  const smooth = smoothWaypoints(clip, all(clip), 2, { poseOf });
  for (const i of all(clip)) near(THREE.MathUtils.radToDeg(orientationAt(smooth, i).angleTo(orientationAt(clip, i))), 0, 0.5, `waypoint ${i + 1}`);
});

const orientationAt = (c, i) => {
  const { pitch, yaw, roll } = poseOf(c, i).body;
  return new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(...[pitch, yaw, roll].map(THREE.MathUtils.degToRad)))
    .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(headingAt(c, i))));
};

test('duże obroty wokół różnych osi: po wygładzeniu ciało obraca się równo, bez szarpnięć', () => {
  // Salto po 50° na krok, a na nim skoki kursu i przechyłu po 40°, jak w szkicu z filmu przy szybkim obrocie.
  const clip = track(
    11,
    (i) => ({
      t: i * 0.2,
      poseId: 'hd',
      heading: i === 0 || i === 10 ? 0 : i % 2 ? 40 : -40,
      tune: { body: { pitch: 120 + i * 50, yaw: 0, roll: ((i % 3) - 1) * 40 } },
    }),
    { meta: { source: { t: [0, 2] } } }
  );
  /** Największa zmiana obrotu z kroku na krok, w stopniach. */
  const jerk = (c) => {
    const steps = range(10).map((i) => {
      const q = orientationAt(c, i + 1).multiply(orientationAt(c, i).invert());
      const v = new THREE.Vector3(q.x, q.y, q.z).multiplyScalar(Math.sign(q.w) || 1);
      return v.setLength(THREE.MathUtils.radToDeg(2 * Math.asin(Math.min(1, v.length()))));
    });
    return Math.max(...steps.slice(1).map((s, i) => s.distanceTo(steps[i])));
  };
  assert.ok(jerk(clip) > 100, `kontrola: przed wygładzeniem ${jerk(clip).toFixed(0)}°`);
  const smooth = smoothWaypoints(clip, all(clip), 2.5, { poseOf });
  assert.ok(jerk(smooth) < 15, `po wygładzeniu ${jerk(smooth).toFixed(0)}°`);
});

test('pochylenie ciała: wygładzone trafia w kąty ciała, nie w kurs, a Pozycja dalej jest wpisana raz', () => {
  const clip = track(9, (i) => ({ t: i * 0.2, tune: { body: { pitch: i % 2 ? 110 : 70 } }, ...(i ? {} : { poseId: 'belly' }) }));
  const smooth = smoothWaypoints(clip, all(clip), 1.5, { poseOf });
  for (const i of [3, 4, 5]) near(poseOf(smooth, i).body.pitch, 90, 8, `pochylenie, waypoint ${i + 1}`);
  for (const i of all(clip)) near(headingAt(smooth, i), 0, 0.2, `kurs, waypoint ${i + 1}`);
  assert.ok(smooth.waypoints.slice(1).every((k) => !k.poseId));
});

test('jeden źle odczytany obrót wraca między sąsiadów', () => {
  const clip = track(9, (i) => ({ t: i * 0.2, poseId: 'hd', heading: i === 4 ? 140 : i * 5, tune: { body: { pitch: 175 } } }), {
    meta: { source: { t: [0, 2] } },
  });
  const angle = (c, t) => sampleClip(c, t, null, { poseOf }).orientation.angleTo(sampleClip(clip, 0.6, null, { poseOf }).orientation);
  assert.ok(angle(clip, 0.8) > 2, 'kontrola: odczyt odstaje o ponad 115°');
  const smooth = smoothWaypoints(clip, [2, 3, 4, 5, 6], 2.5, { poseOf });
  assert.ok(angle(smooth, 0.8) < 0.5, `po wygładzeniu ${THREE.MathUtils.radToDeg(angle(smooth, 0.8)).toFixed(0)}°`);
});

test('stawy: drgania znikają tylko tam, gdzie są; zmiana Pozycji zostaje taka, jaka była', () => {
  const clip = track(10, (i) => ({
    t: i * 0.2,
    poseId: i < 7 ? 'hd' : 'belly',
    tune: { joints: { left: { knee: { bend: i % 2 ? 60 : 20 } }, elbow: { bend: 15 } } },
  }));
  const smooth = smoothWaypoints(clip, all(clip), 1, { poseOf, parts: ['joints'] });
  const knee = { group: 'knee', angle: 'bend' };
  for (const i of [2, 3, 4]) near(readAngle(poseOf(smooth, i), knee, 'left'), 40, 8, `kolano, waypoint ${i + 1}`);
  // Prawe kolano i łokcie nie drgały, więc ich zapis się nie zmienia.
  assert.deepEqual(smooth.waypoints[3].tune.joints.elbow, { bend: 15 });
  assert.equal(smooth.waypoints[3].tune.joints.right, undefined);
  // 7 i 8 to przejście z jednej Pozycji w drugą.
  for (const i of [0, 6, 7, 9]) assert.equal(smooth.waypoints[i], clip.waypoints[i], `waypoint ${i + 1}`);
  assert.ok(smooth.waypoints.every((k, i) => k.at.x === clip.waypoints[i].at.x));
});

test('stawy: waypoint z wyrównanymi stronami dostaje wygładzoną stronę bez powrotu do Pozycji wyjściowej', () => {
  // `null` zdjął z Pozycji kolana 40° i lewy łokieć 25° (obie strony równe 0), u sąsiadów lewe kolano jest zgięte.
  const clip = track(5, (i) => ({
    t: i * 0.3,
    poseId: 'hd',
    tune: {
      joints:
        i === 2
          ? { knee: { bend: 0 }, left: null, right: null }
          : { left: { knee: { bend: 30 }, elbow: { bend: 0 } }, right: { knee: { bend: 0 } } },
    },
  }));
  const smooth = smoothWaypoints(clip, [2], 1, { poseOf, parts: ['joints'] });
  const at = (side) => readAngle(poseOf(smooth, 2), { group: 'knee', angle: 'bend' }, side);
  assert.ok(at('left') > 5 && at('left') < 30, `lewe ${at('left')}`);
  assert.equal(at('right'), 0);
  assert.equal(readAngle(poseOf(smooth, 2), { group: 'elbow', angle: 'bend' }, 'left'), 0, 'łokieć nie wraca do 25° z Pozycji');
});

test('pętla: ostatnie waypointy wygładzają się razem z pierwszym, który stoi', () => {
  const clip = track(12, (i) => ({ t: i * 0.5, at: { x: Math.cos((i * Math.PI) / 6), y: i === 11 ? 1.9 : 1.5, z: Math.sin((i * Math.PI) / 6) } }), { closed: true });
  const smooth = smoothWaypoints(clip, [10, 11], 3).waypoints;
  assert.ok(smooth[11].at.y < 1.65, `ostatni wraca do sąsiadów: ${smooth[11].at.y}`);
  assert.equal(smooth[0], clip.waypoints[0]);
});
