import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, definePose, legacyCategory, orientationOf, ORIENTATIONS, poseToJSON } from './schema.js';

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

test('legacyCategory: orientacja na starej liście CATEGORIES (lustro serwera)', () => {
  assert.equal(legacyCategory('head-up'), 'sit');
  assert.equal(legacyCategory('side'), 'belly');
  for (const o of ['belly', 'back', 'head-down', 'door']) assert.equal(legacyCategory(o), o);
  // Stary kod po rollbacku zna tylko starą listę — każda orientacja musi na nią trafić.
  for (const o of ORIENTATIONS) assert.ok(CATEGORIES.includes(legacyCategory(o)), o);
});

test('poseToJSON zapisuje orientation, a category jako lustro (Task 12)', () => {
  const pick = ({ orientation, category }) => ({ orientation, category });
  assert.deepEqual(pick(poseToJSON(definePose({ ...base, category: 'sit' }))), {
    orientation: 'head-up',
    category: 'sit',
  });
  assert.deepEqual(pick(poseToJSON(definePose({ ...base, orientation: 'side' }))), {
    orientation: 'side',
    category: 'belly',
  });
});

test('meta szkicu z filmu przechodzi przez definePose i poseToJSON; zły staw dalej odpada', () => {
  const meta = { source: { video: 'youtube:W_gkJxJ_eFM', t: [4, 45] }, confidence: { knee_left: 0.8 } };
  const saved = poseToJSON(definePose({ ...base, orientation: 'back', meta }));
  assert.deepEqual(saved.meta, meta);
  assert.notEqual(saved.meta, meta); // kopia, nie referencja
  assert.equal('meta' in poseToJSON(definePose({ ...base, orientation: 'back' })), false);
  assert.throws(() => definePose({ ...base, orientation: 'back', meta, joints: { skrzydlo: { bend: 1 } } }));
});
