/**
 * Test that poseToJSON preserves zeros in body orientation angles.
 *
 * The distinction between poseToJSON (keeps zeros) and poseToSource (omits zeros)
 * is critical: in the database, missing key ≠ zero. This test pins that poseToJSON
 * preserves all values so the dump → import → read round-trip is lossless.
 */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';

test('poseToJSON preserves all body angle keys including zeros', () => {
  assert(POSES.length > 0, 'POSES should not be empty');

  for (const pose of POSES) {
    const json = poseToJSON(pose);
    assert(Object.hasOwn(json.body, 'pitch'), `${pose.id}: pitch missing from poseToJSON body`);
    assert(Object.hasOwn(json.body, 'roll'), `${pose.id}: roll missing from poseToJSON body`);
    assert(Object.hasOwn(json.body, 'yaw'), `${pose.id}: yaw missing from poseToJSON body`);
  }
});

test('at least one pose has zero values that poseToJSON must preserve', () => {
  // Verify the test case is real: ensure we have poses with zero body angles.
  // Every pose has roll: 0 and yaw: 0 by default; sit-neutral also has pitch: 0.
  const poseWithZeros = POSES.find(
    (p) => poseToJSON(p).body.pitch === 0 && poseToJSON(p).body.roll === 0 && poseToJSON(p).body.yaw === 0
  );
  assert(poseWithZeros, 'No pose found with zero body angles (test case is vacuous)');
});
