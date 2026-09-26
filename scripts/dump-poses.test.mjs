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
import { CATEGORIES, ORIENTATIONS, poseToJSON } from '../src/poses/schema.js';

test('poseToJSON preserves all body angle keys including zeros', () => {
  assert(POSES.length > 0, 'POSES should not be empty');

  for (const pose of POSES) {
    const json = poseToJSON(pose);
    assert(Object.hasOwn(json.body, 'pitch'), `${pose.id}: pitch missing from poseToJSON body`);
    assert(Object.hasOwn(json.body, 'roll'), `${pose.id}: roll missing from poseToJSON body`);
    assert(Object.hasOwn(json.body, 'yaw'), `${pose.id}: yaw missing from poseToJSON body`);
  }
});

test('poseToJSON carries the pose angles, not zeros', () => {
  // Assert against the pose's own literal, not against poseToJSON itself: a
  // poseToJSON that zeroed every body angle would pass a self-derived check.
  const belly = POSES.find((p) => p.id === 'belly-neutral');
  assert.equal(belly.body.pitch, 90, 'fixture: belly-neutral lies at pitch 90');
  assert.equal(poseToJSON(belly).body.pitch, 90);
  const sit = POSES.find((p) => p.id === 'sit-neutral');
  assert.equal(poseToJSON(sit).body.pitch, 0, 'zero must survive as zero, not vanish');
});

test('zrzut niesie orientację i category ze starej listy (Task 12, rollback)', () => {
  for (const pose of POSES) {
    const json = poseToJSON(pose);
    assert(ORIENTATIONS.includes(json.orientation), `${pose.id}: orientation ${json.orientation}`);
    assert(CATEGORIES.includes(json.category), `${pose.id}: category ${json.category}`);
  }
});
