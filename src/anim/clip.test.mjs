/**
 * Edycje klatek, których weryfikator geometrii nie dotyka: usuwanie klatki
 * i wstawianie wzorca przy kotwicy spoza komory.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { defineClip, insertPattern, removeKey, FLIGHT_LIMIT } from './clip.js';
import { PATTERNS } from './patterns.js';

const loop = (n) =>
  defineClip({
    id: 'petla',
    closed: true,
    keys: Array.from({ length: n }, (_, i) => ({
      t: i,
      at: { x: Math.cos(i) * 0.5, y: 1.5, z: Math.sin(i) * 0.5 },
    })),
  });

test('usuniecie klatki z petli czterech zostawia petle i wlasciwe klatki', () => {
  const cut = removeKey(loop(4), 1);
  assert.equal(cut.closed, true);
  assert.deepEqual(cut.keys.map((k) => k.t), [0, 2, 3]);
});

test('petla trzech klatek po usunieciu jednej przestaje byc petla', () => {
  const cut = removeKey(loop(3), 0);
  assert.equal(cut.keys.length, 2);
  assert.equal(cut.closed, false);
});

// Kontrola negatywna: petla ponad progiem zostaje petla — inaczej regula wyzej
// przechodzilaby takze przy warunku, ktory zamyka KAZDA petle.
test('petla pieciu klatek po usunieciu jednej zostaje petla', () => {
  assert.equal(removeKey(loop(5), 2).closed, true);
});

test('ostatniej klatki nie da sie usunac', () => {
  const single = defineClip({ id: 'jedna', keys: [{ t: 0, at: { x: 0, y: 1.5, z: 0 } }] });
  assert.equal(removeKey(single, 0), single);
});

const hostAt = (x) =>
  defineClip({
    id: 'gospodarz',
    keys: [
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
  assert.ok(insertPattern(host, 0, carving).keys.length > host.keys.length);
});
