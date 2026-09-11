/**
 * Kurs na klatkach toru: dziedziczenie i rozkład wzdłuż toru.
 *
 * Bez sceny i bez three.js — to czysta arytmetyka na danych toru.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { aimAtAxis, alongPath, headingAt, wrap } from './orientation.js';

const at = { x: 0, y: 1.2, z: 0 };

test('kurs obowiazuje od swojej klatki w przod', () => {
  const clip = { keys: [{ t: 0, at }, { t: 1, at, heading: 90 }, { t: 2, at }, { t: 3, at, heading: -30 }] };
  assert.equal(headingAt(clip, 2), 90);
  assert.equal(headingAt(clip, 3), -30);
});

// Kontrola negatywna: dziedziczenie nie siega wstecz, przed pierwszym obowiazuje 0.
test('klatka przed pierwszym kursem ma zero', () => {
  assert.equal(headingAt({ keys: [{ t: 0, at }, { t: 1, at, heading: 90 }] }, 0), 0);
});

const step = (a, b) => wrap(b - a);
const circleKeys = (n, radius = 0.8) =>
  Array.from({ length: n }, (_, i) => ({
    t: i,
    at: {
      x: Math.cos((i / n) * 2 * Math.PI) * radius,
      y: 1.5,
      z: Math.sin((i / n) * 2 * Math.PI) * radius,
    },
  }));

test('okrazenie glowa do srodka to pelne 360 stopni kursu', () => {
  const circle = { closed: true, keys: circleKeys(4) };
  const hs = aimAtAxis(circle).keys.map((k) => k.heading);
  const total = hs.reduce((sum, h, i) => (i === 0 ? 0 : sum + step(hs[i - 1], h)), 0) + step(hs[3], hs[0]);
  assert.ok(Math.abs(Math.abs(total) - 360) < 1, `pelne okrazenie to 360, wyszlo ${total}`);
});

/*
 * Kierunek, nie tylko jego rozklad: z punktu (+0.8, 0) os jest w -X, a zero
 * patrzy w +Z (`frontAngle`), wiec cel to -90. Pozycja z przodem odwroconym
 * o pol obrotu (back) potrzebuje kursu obroconego o 180.
 */
test('do srodka celuje w os i odejmuje przod pozycji', () => {
  const clip = { keys: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  assert.equal(aimAtAxis(clip).keys[0].heading, -90);
  assert.equal(aimAtAxis(clip, { frontOf: () => 180 }).keys[0].heading, 90);
});

// Kontrola negatywna: "do sciany" obraca w przeciwna strone niz "do srodka".
test('do sciany jest odwrotnoscia do srodka', () => {
  const clip = { keys: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  const inward = aimAtAxis(clip).keys[0].heading;
  const outward = aimAtAxis(clip, { away: true }).keys[0].heading;
  assert.ok(Math.abs(Math.abs(step(inward, outward)) - 180) < 1);
});

test('zakres nie rusza klatek spoza siebie', () => {
  const aimed = aimAtAxis({ closed: true, keys: circleKeys(4) }, { from: 1, to: 2 });
  assert.equal(aimed.keys[0].heading, undefined);
  assert.equal(aimed.keys[3].heading, undefined);
  assert.ok(Number.isFinite(aimed.keys[1].heading) && Number.isFinite(aimed.keys[2].heading));
});

test('wzdluz toru bierze kierunek do nastepnej klatki', () => {
  const line = { keys: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] };
  assert.equal(alongPath(line).keys[0].heading, 0);
});

// Kontrola negatywna: brak nastepnej klatki nie zmysla kata.
test('ostatnia klatka toru otwartego zostaje bez wpisu', () => {
  const line = { keys: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }, { t: 1, at: { x: 0, y: 1.5, z: 1 } }] };
  assert.equal(alongPath(line).keys[1].heading, undefined);
});

test('zrodlowy tor zostaje nietkniety', () => {
  const circle = { closed: true, keys: circleKeys(4) };
  aimAtAxis(circle);
  assert.ok(circle.keys.every((k) => k.heading === undefined));
});
