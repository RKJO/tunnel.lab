import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDLES, PARTS, handlesOf } from './handles.js';
import { TUNABLE_GROUPS } from '../poses/tunable.js';

test('każdy uchwyt należy do dokładnie jednej partii z trzech', () => {
  for (const [aim, , part] of HANDLES) {
    assert.equal(PARTS.filter((p) => p === part).length, 1, `${aim}: partia „${part}"`);
  }
  assert.equal(
    PARTS.reduce((n, p) => n + handlesOf(p).length, 0),
    HANDLES.length
  );
});

test('partie uchwytów to sekcje suwaków, a „Ciało" i brak rozwinięcia nie mają uchwytów', () => {
  const labels = TUNABLE_GROUPS.map((g) => g.label);
  for (const part of PARTS) assert.ok(labels.includes(part), part);
  assert.equal(handlesOf('Ciało').length, 0);
  assert.equal(handlesOf(null).length, 0);
});

test('Biodra i nogi dostają sześć uchwytów, Głowa i ramiona siedem, Tors dwa', () => {
  const aims = (part) => handlesOf(part).map(([aim]) => aim);
  assert.equal(aims('Biodra i nogi').length, 6);
  assert.ok(aims('Biodra i nogi').every((a) => /^(hip|knee|ankle)_/.test(a)));
  // Sześć uchwytów rąk plus kark (głowa).
  assert.equal(aims('Głowa i ramiona').length, 7);
  assert.ok(aims('Głowa i ramiona').every((a) => /^(shoulder|elbow|wrist)_|^neck$/.test(a)));
  assert.deepEqual(aims('Tors'), ['spineA', 'spineB']);
});
