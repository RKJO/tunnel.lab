import test from 'node:test';
import assert from 'node:assert/strict';
import { FPS, frameTimes, exportFileName } from './videoExport.js';

test('plan klatek: od startu do końca, stały krok 1/30 s', () => {
  const t = frameTimes({ start: 0, duration: 1 });
  assert.equal(t.length, 31);
  assert.equal(t[0], 0);
  assert.equal(t[30], 1);
  for (let k = 1; k < t.length; k++) assert.ok(Math.abs(t[k] - t[k - 1] - 1 / FPS) < 1e-12);
});

test('plan klatek: Figura z dt startuje później — pierwsza = start, ostatnia = koniec', () => {
  const t = frameTimes({ start: 0.5, duration: 4.8 });
  assert.equal(t.length, 145);
  assert.equal(t[0], 0.5);
  assert.equal(t.at(-1), 5.3);
});

test('plan klatek: tempo 0,5× podwaja liczbę klatek (film dwa razy dłuższy)', () => {
  const t = frameTimes({ start: 0, duration: 1, speed: 0.5 });
  assert.equal(t.length, 61);
  assert.equal(t[1], 1 / 60);
  assert.equal(t.at(-1), 1);
});

test('plan klatek: długość spoza siatki domyka się klatką końcową, bez dubla', () => {
  const t = frameTimes({ start: 0, duration: 1.01 });
  assert.equal(t.length, 32);
  assert.equal(t.at(-2), 1);
  assert.equal(t.at(-1), 1.01);
  // 8,3 s / (1/30) = 249,00000000000003 — bez epsilonu byłoby 251 klatek z dwiema na końcu.
  const u = frameTimes({ start: 0, duration: 8.3 });
  assert.equal(u.length, 250);
  assert.notEqual(u.at(-1), u.at(-2));
});

test('plan klatek: nic się nie rusza albo tempo 0 → pusty plan', () => {
  assert.deepEqual(frameTimes({ start: 0, duration: 0 }), []);
  assert.deepEqual(frameTimes({ start: 0, duration: 2, speed: 0 }), []);
});

test('nazwa pliku: rodzaj, format, data z zerami wiodącymi', () => {
  const at = new Date(2026, 9, 2, 14, 5);
  assert.equal(exportFileName('sekwencja', 'pion', at), 'tunnel-lab-sekwencja-9x16-20261002-1405.mp4');
  assert.equal(exportFileName('tor', 'poziom', new Date(2026, 0, 9, 7, 3)), 'tunnel-lab-tor-16x9-20260109-0703.mp4');
});
