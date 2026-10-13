import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNABLE_GROUPS } from './tunable.js';

const torso = TUNABLE_GROUPS.find((g) => g.label === 'Tors i głowa');

test('Tors i głowa: łuki pleców razem, skręty zwinięte na końcu', () => {
  const [folded, shown] = [torso.controls.filter((c) => c.fold), torso.controls.filter((c) => !c.fold)];
  assert.deepEqual(
    shown.slice(0, 3).map((c) => c.path),
    ['joints.spineLower.arch', 'joints.spineMid.arch', 'joints.spineUpper.arch']
  );
  assert.ok(shown.slice(0, 6).every((c) => c.group.startsWith('spine') && c.angle !== 'twist'));
  assert.deepEqual(
    folded.map((c) => c.path),
    ['joints.spineLower.twist', 'joints.spineMid.twist', 'joints.spineUpper.twist']
  );
  // Zwinięte stoją po widocznych — panel dokleja je pod przyciskiem, nie między suwakami.
  assert.deepEqual(torso.controls.slice(-3), folded);
  // Nic nie zginęło: 9 kątów pleców + 3 głowy.
  assert.equal(torso.controls.length, 12);
});
