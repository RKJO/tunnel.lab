import assert from 'node:assert/strict';
import test from 'node:test';
import { roofOpen, ROOMS, settle } from './cameraRoom.js';

const eye = { x: 0, y: 2.1, z: 0 };
const room = ROOMS.event;
const inside = (p) => p.x >= room.x[0] - 1e-6 && p.x <= room.x[1] + 1e-6 && p.z >= room.z[0] - 1e-6 && p.z <= room.z[1] + 1e-6;
const at = (deg, far, el) => ({
  x: eye.x + Math.cos(deg / 57.2958) * Math.cos(el) * far,
  y: eye.y + Math.sin(el) * far,
  z: eye.z + Math.sin(deg / 57.2958) * Math.cos(el) * far,
});

test('nisko kamera zostaje w sali, a poza nią jest zawsze ponad ścianami', () => {
  for (let deg = 0; deg < 360; deg += 7) {
    for (const el of [-0.1, 0, 0.1, 0.4, 1]) {
      for (const state of [{}, { out: true }, { pulled: true }]) {
        const p = settle(at(deg, 22, el), eye, room, state);
        assert.ok(inside(p) || p.y > 5.5, JSON.stringify({ deg, el, state, p }));
      }
    }
  }
});

test('oddalanie przy ścianie unosi kamerę, aż wyjedzie nad salę', () => {
  let p = at(165, 11.3, 0.06);
  let out = false;
  let high = p.y;
  for (let i = 0; i < 60; i++) {
    const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
    p = settle({ x: eye.x + d.x * 1.04, y: eye.y + d.y * 1.04, z: eye.z + d.z * 1.04 }, eye, room, { out, pulled: true });
    ({ out } = p);
    assert.ok(p.y >= high - 1e-9 && p.y - high < 1.2, 'bez skoku');
    high = p.y;
  }
  assert.ok(out && Math.hypot(p.x, p.z) > 20);
});

test('obrót przy ścianie tylko skraca odległość, wysokość patrzenia zostaje', () => {
  const p = settle(at(90, 11.3, 0.06), eye, room);
  assert.ok(Math.hypot(p.x, p.z) < 11.21 && Math.abs(Math.atan2(p.y - eye.y, Math.hypot(p.x, p.z)) - 0.06) < 1e-9);
});

test('dach otwiera się nad sufitem i nie mruga na progu', () => {
  assert.ok(!roofOpen({ x: 0, y: 4.2, z: 0 }, room, false));
  assert.ok(roofOpen({ x: 0, y: 4.2, z: 0 }, room, true));
  assert.ok(roofOpen({ x: 0, y: 7, z: 0 }, room, false));
});
