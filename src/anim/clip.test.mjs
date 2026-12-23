/**
 * Edycje waypointów, których weryfikator geometrii nie dotyka: usuwanie waypointu
 * i wstawianie wzorca przy kotwicy spoza komory.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { defineClip, insertPattern, removeWaypoint, moveWaypoint, clampToChamber, FLIGHT_LIMIT, timeNearPoint, clipToJSON, setWaypointTime } from './clip.js';
import { PATTERNS } from './patterns.js';

const loop = (n) =>
  defineClip({
    id: 'petla',
    closed: true,
    waypoints: Array.from({ length: n }, (_, i) => ({
      t: i,
      at: { x: Math.cos(i) * 0.5, y: 1.5, z: Math.sin(i) * 0.5 },
    })),
  });

test('usuniecie waypointu z petli czterech zostawia petle i wlasciwe waypointy', () => {
  const cut = removeWaypoint(loop(4), 1);
  assert.equal(cut.closed, true);
  assert.deepEqual(cut.waypoints.map((k) => k.t), [0, 2, 3]);
});

test('petla trzech waypointów po usunieciu jednej przestaje byc petla', () => {
  const cut = removeWaypoint(loop(3), 0);
  assert.equal(cut.waypoints.length, 2);
  assert.equal(cut.closed, false);
});

// Kontrola negatywna: petla ponad progiem zostaje petla — inaczej regula wyzej
// przechodzilaby takze przy warunku, ktory zamyka KAZDA petle.
test('petla pieciu waypointów po usunieciu jednej zostaje petla', () => {
  assert.equal(removeWaypoint(loop(5), 2).closed, true);
});

test('ostatniego waypointu nie da sie usunac', () => {
  const single = defineClip({ id: 'jedna', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] });
  assert.equal(removeWaypoint(single, 0), single);
});

const hostAt = (x) =>
  defineClip({
    id: 'gospodarz',
    waypoints: [
      { t: 0, at: { x, y: 1.5, z: 0 } },
      { t: 1, at: { x: 0, y: 1.5, z: 0.2 } },
    ],
  });
const carving = PATTERNS.find((p) => p.id === 'carve').make({ facing: 'inface' });

test('wzorzec przy kotwicy poza komora nie jest wstawiany', () => {
  const host = hostAt(FLIGHT_LIMIT.radius * 2);
  assert.equal(insertPattern(host, 0, carving), host);
});

// Kontrola negatywna: ta sama kotwica wewnatrz komory — wzorzec wchodzi.
test('wzorzec przy kotwicy w komorze jest wstawiany', () => {
  const host = hostAt(0);
  assert.ok(insertPattern(host, 0, carving).waypoints.length > host.waypoints.length);
});

/*
 * Formacja przesuwa flyera od osi tunelu (`origin`), ale `at` na waypointach
 * zostaje LOKALNY wzgledem tego przesuniecia — patrz komentarz w clip.js.
 * Zacisk musi wiec liczyc PRAWDZIWA pozycje (`at + origin`), nie odleglosc od
 * samego origin, inaczej flyer przesuniety na bok przelecialby przez szybe,
 * mimo ze jego WLASNY promien od origin wciaz miescilby sie w limicie.
 */
test('domyslny origin nie zmienia zacisku — solo zostaje bitowo identyczne', () => {
  const at = { x: 9, y: 1.5, z: 9 };
  assert.deepEqual(clampToChamber(at, FLIGHT_LIMIT), clampToChamber(at, FLIGHT_LIMIT, null, { x: 0, z: 0 }));
});

test('zacisk z origin liczy promien od PRAWDZIWEJ pozycji, nie od origin', () => {
  const origin = { x: 0.45, z: 0 };
  // Lokalnie 0,9 m — legalne dla samego flyera (promien limitu to 2,1336 m
  // w FLIGHT_LIMIT), ale PRAWDZIWA pozycja w komorze to 0,9 + 0,45 = 1,35 m,
  // czyli za blisko szyby przy zaciesnionym limicie ponizej.
  const tight = { ...FLIGHT_LIMIT, radius: 1.19 };
  const clamped = clampToChamber({ x: 0.9, y: 1.5, z: 0 }, tight, null, origin);
  const worldR = Math.hypot(clamped.x + origin.x, clamped.z + origin.z);
  assert.ok(worldR <= tight.radius + 1e-9, `promien od osi (${worldR}) przekracza limit (${tight.radius})`);
});

test('moveWaypoint z origin nie pozwala wypchnac flyera formacji przez sciane', () => {
  const clip = defineClip({ id: 'formacja', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] });
  const tight = { ...FLIGHT_LIMIT, radius: 1.19 };
  const origin = { x: 0.45, z: 0 };
  const moved = moveWaypoint(clip, 0, { x: 0.9, y: 1.5, z: 0 }, tight, null, origin);
  const worldR = Math.hypot(moved.waypoints[0].at.x + origin.x, moved.waypoints[0].at.z + origin.z);
  assert.ok(worldR <= tight.radius + 1e-9);
});

test('moveWaypoint bez origin zostaje bitowo identyczne z wywolaniem sprzed formacji', () => {
  const clip = defineClip({ id: 'solo', waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] });
  const at = { x: 0.9, y: 1.5, z: 0.2 };
  assert.deepEqual(moveWaypoint(clip, 0, at, FLIGHT_LIMIT, null), moveWaypoint(clip, 0, at, FLIGHT_LIMIT, null, { x: 0, z: 0 }));
});

test('czas najbliżej punktu: rzut na przęsło, liniowo w czasie', () => {
  const c = defineClip({ id: 'n', waypoints: [
    { t: 0, at: { x: 0, y: 1, z: 0 } },
    { t: 2, at: { x: 2, y: 1, z: 0 } },
    { t: 3, at: { x: 2, y: 1, z: 1 } },
  ] });
  assert.ok(Math.abs(timeNearPoint(c, { x: 1.5, y: 1, z: 0.2 }) - 1.5) < 1e-9);
  assert.ok(Math.abs(timeNearPoint(c, { x: 2.1, y: 1, z: 0.5 }) - 2.5) < 1e-9);
  assert.equal(timeNearPoint(c, { x: -5, y: 1, z: 0 }), 0);
  const one = defineClip({ id: 'j', waypoints: [{ t: 4, at: { x: 0, y: 1, z: 0 } }] });
  assert.equal(timeNearPoint(one, { x: 9, y: 9, z: 9 }), 4);
});

test('clipToJSON przenosi meta szkicu z filmu, bez meta nie dopisuje pola', () => {
  const meta = { source: { video: 'youtube:W_gkJxJ_eFM' } };
  const clip = defineClip({ id: 'c', waypoints: [{ t: 0, at: { x: 0, y: 1, z: 0 } }], meta });
  assert.deepEqual(clipToJSON(clip).meta, meta);
  assert.equal('meta' in clipToJSON(defineClip({ id: 'c', waypoints: [{ t: 0, at: { x: 0, y: 1, z: 0 } }] })), false);
});

test('ta sama Pozycja inaczej nastrojona (Tor z filmu): ciało obraca się najkrótszą drogą, stawy idą równo', async () => {
  const THREE = await import('three');
  const { sampleClip } = await import('./clip.js');
  const { definePose } = await import('../poses/schema.js');
  const { TUNABLE, readAngle } = await import('../poses/tunable.js');
  const pose = (body, bend) => definePose({ id: 'hd', name: 'HD', orientation: 'head-down', body, joints: { knee: { bend } } });
  // Two waypoints of the whole-chamber reel, 0.1 s apart: a body head down, turned 33° between them.
  const [a, b] = [pose({ pitch: 123, yaw: -6, roll: 10 }, 20), pose({ pitch: 140, yaw: -3, roll: 10 }, 60)];
  const at = { x: 0, y: 2, z: 0 };
  const waypoints = [{ t: 0, at, poseId: 'hd', heading: -46, tune: {} }, { t: 0.1, at, poseId: 'hd', heading: -72, tune: {} }];
  const clip = defineClip({ id: 'film', facing: 'fixed', waypoints, meta: { source: { t: [7, 7.1] } } });
  const poseOf = (c, k) => (k === 0 ? a : b);
  const qs = Array.from({ length: 101 }, (_, k) => sampleClip(clip, k / 1000, null, { poseOf }).orientation.clone());
  const travelled = qs.slice(1).reduce((sum, q, k) => sum + q.angleTo(qs[k]), 0);
  const straight = qs[0].angleTo(qs[100]);
  assert.ok(travelled < straight * 1.01, `turned ${THREE.MathUtils.radToDeg(travelled).toFixed(0)}° on the way, the ends are ${THREE.MathUtils.radToDeg(straight).toFixed(0)}° apart`);
  const knee = TUNABLE.find((c) => c.path === 'joints.knee.bend');
  const quarter = sampleClip(clip, 0.025, null, { poseOf }).pose;
  assert.ok(Math.abs(readAngle(quarter, knee, 'left') - 30) < 0.5, `a quarter of the way the knee is at ${readAngle(quarter, knee, 'left')}°, not eased`);
  // A hand-made Track (no film in its meta) plays as before: eased at both ends.
  const handMade = sampleClip(defineClip({ id: 'hand', facing: 'fixed', waypoints }), 0.025, null, { poseOf }).pose;
  assert.ok(Math.abs(readAngle(handMade, knee, 'left') - 26.25) < 0.5, `hand-made: ${readAngle(handMade, knee, 'left')}°`);
});

test('setWaypointTime: zacisk między sąsiadami, ostatnia wydłuża Tor, pierwsza stoi', () => {
  const clip = { waypoints: [{ t: 0 }, { t: 1 }, { t: 2 }] };
  const times = (c) => c.waypoints.map((k) => k.t);
  assert.deepEqual(times(setWaypointTime(clip, 1, 1.4567)), [0, 1.46, 2]);
  assert.deepEqual(times(setWaypointTime(clip, 1, 9)), [0, 1.9, 2]);
  assert.deepEqual(times(setWaypointTime(clip, 1, -3)), [0, 0.1, 2]);
  assert.deepEqual(times(setWaypointTime(clip, 2, 7)), [0, 1, 7]);
  assert.equal(setWaypointTime(clip, 0, 1), clip);
  assert.equal(setWaypointTime(clip, 1, 1), clip);
  const dense = { waypoints: [{ t: 0 }, { t: 0.08 }, { t: 0.15 }] };
  assert.equal(setWaypointTime(dense, 1, 0.1), dense);
});
