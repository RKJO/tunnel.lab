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

test('Miednica i nogi oraz Ramiona dostają po sześć uchwytów, Tors i głowa trzy', () => {
  const aims = (part) => handlesOf(part).map(([aim]) => aim);
  assert.equal(aims('Miednica i nogi').length, 6);
  assert.ok(aims('Miednica i nogi').every((a) => /^(hip|knee|ankle)_/.test(a)));
  assert.equal(aims('Ramiona').length, 6);
  assert.ok(aims('Ramiona').every((a) => /^(shoulder|elbow|wrist)_/.test(a)));
  assert.deepEqual(aims('Tors i głowa'), ['neck', 'spineA', 'spineB']);
});
