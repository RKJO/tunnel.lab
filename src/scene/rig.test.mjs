import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRig } from './rig.js';
import { JOINT_GROUPS } from '../poses/joints.js';
import { POSES } from '../poses/index.js';

/*
 * Kąty lokalne miednicy (`local` w joints.js) ruszają miednicę razem z nogami, a tułów
 * zostaje w miejscu. Zero każdego z nich to postawa anatomiczna, więc zapisane Pozycje,
 * które ich nie mają, muszą dawać dokładnie ten sam rig co przed ich dodaniem.
 */

const pose = (pelvis) => ({
  id: 'test',
  name: 'test',
  orientation: 'belly',
  body: { pitch: 0, roll: 0, yaw: 0 },
  joints: { pelvis },
});

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const sameQuat = (p, q) => near(p.x, q.x) && near(p.y, q.y) && near(p.z, q.z) && near(p.w, q.w);

test('kąty lokalne miednicy to podwinięcie, unoszenie biodra i skręt', () => {
  assert.deepEqual(JOINT_GROUPS.pelvis.local, ['tuck', 'hike', 'spin']);
  const known = JOINT_GROUPS.pelvis.rot.map(([a]) => a);
  for (const a of JOINT_GROUPS.pelvis.local) assert.ok(known.includes(a), a);
});

for (const angle of JOINT_GROUPS.pelvis.local) {
  test(`pelvis.${angle}: nogi idą z miednicą, tułów zostaje`, () => {
    const zero = buildRig(pose({}));
    const moved = buildRig(pose({ [angle]: 20 }));

    // Tułów: kręgosłup, głowa i barki nie drgną.
    for (const j of ['spineA', 'spineB', 'spineC', 'neck', 'head', 'shoulder_left', 'wrist_right']) {
      assert.ok(sameQuat(zero.quaternion[j], moved.quaternion[j]), `${j} obrót`);
      assert.ok(zero.position[j].distanceTo(moved.position[j]) < 1e-9, `${j} pozycja`);
    }
    // Nogi: biodro albo kolano się przesuwa (przy skręcie wokół pionu biodra zmieniają X/Z).
    const legMoved = ['hip_left', 'knee_left', 'ankle_right'].some(
      (j) => zero.position[j].distanceTo(moved.position[j]) > 1e-3
    );
    assert.ok(legMoved, 'nogi mają się ruszyć');
  });
}

test('unoszenie biodra: dodatnie = prawe biodro w górę', () => {
  const rig = buildRig(pose({ hike: 20 }));
  assert.ok(rig.position.hip_right.y > rig.position.hip_left.y);
});

test('skręt miednicy: dodatnie = w lewo (prawe biodro idzie do przodu)', () => {
  const rig = buildRig(pose({ spin: 30 }));
  // +Z to przód postaci; przy skręcie w lewo prawe biodro (−X) wychodzi w +Z.
  assert.ok(rig.position.hip_right.z > rig.position.hip_left.z);
});

test('pozycje z katalogu nie mają kątów lokalnych miednicy poza podwinięciem — rig bez zmian', () => {
  for (const p of POSES) {
    const pelvis = p.joints?.pelvis ?? {};
    assert.equal(pelvis.hike ?? 0, 0, p.id);
    assert.equal(pelvis.spin ?? 0, 0, p.id);
    // Kąt nieznany = zero, więc rig z jawnie wpisanym zerem jest identyczny.
    const a = buildRig(p);
    const b = buildRig({ ...p, joints: { ...p.joints, pelvis: { ...pelvis, hike: 0, spin: 0 } } });
    for (const j of Object.keys(a.quaternion)) {
      assert.ok(sameQuat(a.quaternion[j], b.quaternion[j]), `${p.id} ${j}`);
    }
  }
});
