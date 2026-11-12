import test from 'node:test';
import assert from 'node:assert/strict';
import { definePose } from './schema.js';
import { confidenceKey, poseDiff } from './diff.js';

const base = definePose({ id: 'b', name: 'B', orientation: 'back', joints: { knee: { bend: 40 }, elbow: { bend: 50 } } });

test('poseDiffSortsByMagnitude: największa różnica pierwsza, strona i pewność przy wierszu', () => {
  const pose = definePose({ ...base, joints: { knee: { bend: 40 }, elbow: { bend: 50 }, left: { knee: { bend: 70 } }, right: { elbow: { bend: 40 } } } });
  const rows = poseDiff(base, pose, { confidence: { knee_left: 0.8 } });
  assert.deepEqual(rows.map((r) => [r.control.path, r.side, r.delta, r.value]), [
    ['joints.knee.bend', 'left', 30, 70],
    ['joints.elbow.bend', 'right', -10, 40],
  ]);
  assert.equal(rows[0].label, 'Kolana');
  assert.equal(rows[0].confidence, 0.8);
  assert.equal(rows[1].confidence, null);
});

test('poseDiffSkipsBelowOneDegree i nie porównuje orientacji ciała', () => {
  const pose = definePose({ ...base, body: { pitch: 30 }, joints: { knee: { bend: 40.6 }, elbow: { bend: 50 } } });
  assert.deepEqual(poseDiff(base, pose), []);
});

test('confidenceKey: staw ze stroną, trzy odcinki kręgosłupa jako jeden klucz', () => {
  assert.equal(confidenceKey('knee', 'left'), 'knee_left');
  assert.equal(confidenceKey('spineMid', null), 'spine');
  assert.equal(confidenceKey('head', null), 'head');
});
