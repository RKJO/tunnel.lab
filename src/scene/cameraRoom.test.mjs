import assert from 'node:assert/strict';
import test from 'node:test';
import { fit, inColumn, reach, ROOMS } from './cameraRoom.js';

const eye = { x: 0, y: 2.1, z: 0 };
const unit = (x, y, z) => {
  const n = Math.hypot(x, y, z);
  return { x: x / n, y: y / n, z: z / n };
};

test('w każdą stronę kamera zostaje w sali: przed ścianą i pod sufitem', () => {
  for (const room of Object.values(ROOMS)) {
    for (let a = 0; a < 360; a += 7) {
      for (const el of [-0.1, 0, 0.1, 0.4, 1]) {
        const d = unit(Math.cos(a / 57.3), el, Math.sin(a / 57.3));
        const r = reach(eye, d, room);
        const at = { x: d.x * r, y: eye.y + d.y * r, z: d.z * r };
        assert.ok(at.y <= room.y(0, 0) + 1e-6);
        if (room.radius) assert.ok(Math.hypot(at.x, at.z) <= room.radius + 1e-6);
        else assert.ok(at.x >= room.x[0] - 1e-6 && at.x <= room.x[1] + 1e-6 && at.z >= room.z[0] - 1e-6 && at.z <= room.z[1] + 1e-6);
      }
    }
  }
});

test('Góra patrzy z wnętrza komory ponad sufitem, ale tylko tamtędy', () => {
  const up = unit(0, 1, 0.002);
  assert.ok(reach(eye, up, ROOMS.event, true) > 5);
  assert.ok(reach(eye, up, ROOMS.event) < 2.3);
  assert.ok(inColumn({ x: 0, y: 7, z: 0.01 }, ROOMS.event));
  assert.ok(!inColumn({ x: 3, y: 7, z: 0 }, ROOMS.event));
});

test('kadr z Studia nad sufitem sali schodzi pod sufit, a zwykły zostaje bez zmian', () => {
  const high = fit({ x: -8, y: 9, z: 2 }, eye, ROOMS.event);
  assert.ok(high.y <= 4.31 && Math.hypot(high.x, high.z) > 8);
  const same = { x: -9, y: 2.8, z: 2.4 };
  const kept = fit(same, eye, ROOMS.event);
  for (const k of 'xyz') assert.ok(Math.abs(kept[k] - same[k]) < 1e-9);
});
