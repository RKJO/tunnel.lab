import test from 'node:test';
import assert from 'node:assert/strict';
import { definePose, orientationOf, ORIENTATIONS } from './schema.js';

const base = { id: 'p', name: 'P', body: { pitch: 0, roll: 0, yaw: 0 }, joints: {} };

test('stara kategoria sit czyta się jako head-up', () => {
  assert.equal(orientationOf({ category: 'sit' }), 'head-up');
  assert.equal(definePose({ ...base, category: 'sit' }).orientation, 'head-up');
});

test('dynamic to dyscyplina, nie orientacja — czyta się jako belly', () => {
  assert.equal(orientationOf({ category: 'dynamic' }), 'belly');
});

test('nowe pole orientation wygrywa z category', () => {
  assert.equal(orientationOf({ orientation: 'head-down', category: 'sit' }), 'head-down');
  assert.equal(definePose({ ...base, orientation: 'side' }).orientation, 'side');
});

test('poza bez category i orientation jest odrzucona', () => {
  assert.throws(() => definePose(base), /orientation/);
});

test('nieznana orientacja i nieznana kategoria są odrzucone', () => {
  assert.throws(() => definePose({ ...base, orientation: 'layout' }), /layout/);
  assert.throws(() => definePose({ ...base, category: 'layout', orientation: 'back' }), /kategoria/);
});

test('kategoria z nowej listy (zapis z wdrożenia B po rollbacku) przechodzi', () => {
  assert.equal(definePose({ ...base, category: 'side' }).orientation, 'side');
});

test('lista orientacji jak w specu', () => {
  assert.deepEqual(ORIENTATIONS, ['belly', 'back', 'head-up', 'head-down', 'side', 'door']);
});
