import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { fitsClose, labFrame } from './labFrame.js';

test('kadr Laboratorium: cel kamery w środku wolnego miejsca, a pełny kadr ma jego wysokość', () => {
  const size = { width: 1440, height: 900 };
  const free = { left: 46, top: 52, width: 1394, height: 540 };
  const { zoom, x, y } = labFrame(free, size);
  const camera = new THREE.PerspectiveCamera(50, size.width / size.height, 0.1, 100);
  camera.position.set(0, 2, 10);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  camera.zoom = zoom;
  camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  const px = (...at) => {
    const p = new THREE.Vector3(...at).project(camera);
    return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height];
  };
  const [cx, cy] = px(0, 2, 0);
  assert.ok(Math.abs(cx - 743) < 0.01 && Math.abs(cy - 322) < 0.01, `${cx}, ${cy}`);
  const half = 10 * Math.tan(THREE.MathUtils.degToRad(25));
  assert.ok(Math.abs(px(0, 2 + half, 0)[1] - free.top) < 0.01);
  assert.ok(Math.abs(px(0, 2 - half, 0)[1] - (free.top + free.height)) < 0.01);
});

test('bliski kadr: jeden flyer nisko; kilku flyerów albo wysoki Tor to cała komora', () => {
  const clip = (...ys) => ({ waypoints: ys.map((y) => ({ at: { x: 0, y, z: 0 } })) });
  assert.equal(fitsClose(1, clip(0.9)), true);
  assert.equal(fitsClose(1, clip(1.5, 1.5)), true);
  assert.equal(fitsClose(1, clip(0.9, 3)), false);
  assert.equal(fitsClose(2, clip(0.9)), false);
});
