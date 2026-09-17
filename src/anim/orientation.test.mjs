/**
 * Kurs na waypointach toru: dziedziczenie i rozkład wzdłuż toru.
 *
 * Bez sceny i bez three.js — to czysta arytmetyka na danych toru.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { aimAtAxis, alongPath, headingAt, wrap } from './orientation.js';

const at = { x: 0, y: 1.2, z: 0 };

test('kurs obowiazuje od swojego waypointu w przod', () => {
  const clip = { waypoints: [{ t: 0, at }, { t: 1, at, heading: 90 }, { t: 2, at }, { t: 3, at, heading: -30 }] };
  assert.equal(headingAt(clip, 2), 90);
  assert.equal(headingAt(clip, 3), -30);
});

// Kontrola negatywna: dziedziczenie nie siega wstecz, przed pierwszym obowiazuje 0.
test('waypoint przed pierwszym kursem ma zero', () => {
  assert.equal(headingAt({ waypoints: [{ t: 0, at }, { t: 1, at, heading: 90 }] }, 0), 0);
});

const step = (a, b) => wrap(b - a);
const circleWaypoints = (n, radius = 0.8) =>
  Array.from({ length: n }, (_, i) => ({
    t: i,
    at: {
      x: Math.cos((i / n) * 2 * Math.PI) * radius,
      y: 1.5,
      z: Math.sin((i / n) * 2 * Math.PI) * radius,
    },
  }));

test('okrazenie glowa do srodka to pelne 360 stopni kursu', () => {
  const circle = { closed: true, waypoints: circleWaypoints(4) };
  const hs = aimAtAxis(circle).waypoints.map((k) => k.heading);
  const total = hs.reduce((sum, h, i) => (i === 0 ? 0 : sum + step(hs[i - 1], h)), 0) + step(hs[3], hs[0]);
  assert.ok(Math.abs(Math.abs(total) - 360) < 1, `pelne okrazenie to 360, wyszlo ${total}`);
});

/*
 * Kierunek, nie tylko jego rozklad: z punktu (+0.8, 0) os jest w -X, a zero
 * patrzy w +Z (`frontAngle`), wiec cel to -90. Pozycja z przodem odwroconym
 * o pol obrotu (back) potrzebuje kursu obroconego o 180.
 */
test('do srodka celuje w os i odejmuje przod pozycji', () => {
  const clip = { waypoints: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  assert.equal(aimAtAxis(clip).waypoints[0].heading, -90);
  assert.equal(aimAtAxis(clip, { frontOf: () => 180 }).waypoints[0].heading, 90);
});

// Kontrola negatywna: "do sciany" obraca w przeciwna strone niz "do srodka".
test('do sciany jest odwrotnoscia do srodka', () => {
  const clip = { waypoints: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  const inward = aimAtAxis(clip).waypoints[0].heading;
  const outward = aimAtAxis(clip, { away: true }).waypoints[0].heading;
  assert.ok(Math.abs(Math.abs(step(inward, outward)) - 180) < 1);
});

test('zakres nie rusza waypointów spoza siebie', () => {
  const aimed = aimAtAxis({ closed: true, waypoints: circleWaypoints(4) }, { from: 1, to: 2 });
  assert.equal(aimed.waypoints[0].heading, undefined);
  assert.equal(aimed.waypoints[3].heading, undefined);
  assert.ok(Number.isFinite(aimed.waypoints[1].heading) && Number.isFinite(aimed.waypoints[2].heading));
});

test('wzdluz toru bierze kierunek do nastepnego waypointu', () => {
  const line = { waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] };
  assert.equal(alongPath(line).waypoints[0].heading, 0);
});

// Kontrola negatywna: brak nastepnego waypointu nie zmysla kata.
test('ostatni waypoint toru otwartego zostaje bez wpisu', () => {
  const line = { waypoints: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] };
  assert.equal(alongPath(line).waypoints[1].heading, undefined);
});

test('zrodlowy tor zostaje nietkniety', () => {
  const circle = { closed: true, waypoints: circleWaypoints(4) };
  aimAtAxis(circle);
  assert.ok(circle.waypoints.every((k) => k.heading === undefined));
});
