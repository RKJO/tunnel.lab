import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { END, EXIT, bellyToWind, cameraAt, exitTables, flyerAt, planeAt, shadeAt, worldAt } from './skok.js';
import { bellyNeutral } from '../poses/belly/neutral.js';

const t = exitTables(200 / 3.6);
const end = {
  at: { x: 0, y: 1.5, z: 0 },
  heading: 0,
  orientation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2),
  pose: bellyNeutral,
};
const frame = { position: new THREE.Vector3(1.84, 1.7, 1.84), target: new THREE.Vector3(0, 1.5, 0), fov: 60 };
const shot = (T, aspect = 1.6) =>
  cameraAt(T, frame, new THREE.Vector3(0, 1.5, 0), aspect, { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 0 });

test('na końcu ujęcia kamera i flyer są dokładnie tam, gdzie zaczyna się Tor', () => {
  const c = shot(END);
  assert.ok(c.position.distanceTo(frame.position) < 1e-6);
  assert.ok(c.target.distanceTo(frame.target) < 1e-6);
  assert.ok(Math.abs(c.fov - 60) < 1e-6);
  assert.equal(flyerAt(END, t, end), end);
  const w = worldAt(END, t);
  assert.ok(Math.abs(w.above) + Math.abs(w.x) + Math.abs(w.z) < 1e-6);
});

test('nic nie przeskakuje: między klatkami 1/60 s flyer, samolot, świat i kamera ruszają się płynnie', () => {
  const plane = { position: new THREE.Vector3() };
  let prev = null;
  for (let T = 0; T <= END + 0.02; T += 1 / 60) {
    const f = flyerAt(T, t, end);
    const now = { hips: new THREE.Vector3(f.at.x, f.at.y, f.at.z), q: f.orientation.clone(), knee: f.pose.joints.left?.knee?.bend ?? f.pose.joints.knee?.bend, plane: planeAt(T, t, plane).position.clone(), world: worldAt(T, t).above, cam: shot(Math.min(T, END)).position.clone() };
    if (prev) {
      assert.ok(now.hips.distanceTo(prev.hips) < 0.02, `biodra ${T}`);
      assert.ok(now.q.angleTo(prev.q) < 0.06, `obrót ${T}: ${now.q.angleTo(prev.q)}`);
      assert.ok(Math.abs(now.world - prev.world) < 1.1, `świat ${T}`);
      assert.ok(now.cam.distanceTo(prev.cam) < 1.1, `kamera ${T}`);
      if (T < EXIT + 2) assert.ok(now.plane.distanceTo(prev.plane) < 0.6, `samolot ${T}`);
    }
    prev = now;
  }
});

test('Skydiver stoi w bramie przodem do lotu, a kończy brzuchem w dół', () => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(bellyToWind(0, -170, 0, new THREE.Quaternion()));
  assert.ok(up.y > 0.999);
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(bellyToWind(90, 0, 0, new THREE.Quaternion()));
  assert.ok(front.y < -0.999);
});

test('samolot ucieka w górę i do przodu, a słońce wchodzi na Skydivera dopiero po wyjściu', () => {
  assert.ok(t.up[200] > 15 && t.up[200] < 21 && t.fwd[200] > 9 && t.fwd[200] < 15);
  assert.equal(shadeAt(EXIT - 1, t).sun, 0);
  assert.equal(shadeAt(EXIT + 1.5, t).sun, 1);
});

test('kamera nie wjeżdża w samolot', () => {
  const plane = { position: new THREE.Vector3() };
  for (let T = 0; T < EXIT + 3; T += 0.05) {
    for (const aspect of [0.5, 1.6]) {
      const c = shot(T, aspect).position.sub(new THREE.Vector3(0, 1.5, 0)).sub(planeAt(T, t, plane).position);
      // układ samolotu: x ku dziobowi, z ku prawej burcie
      const a = (-100 * Math.PI) / 180;
      const x = c.x * Math.cos(a) + c.z * Math.sin(a);
      const z = -c.x * Math.sin(a) + c.z * Math.cos(a);
      const inHull = x > -3.8 && x < 7.6 && Math.abs(z) < 1.3 && c.y > Math.max(-0.2, (-x - 0.65) * 0.36 - 0.2) && c.y < 2.6;
      const inWing = x > 1.2 && x < 3.3 && c.y > 2 && c.y < 2.9;
      const inTail = x < -3.2 && x > -4.8 && Math.abs(z) < 2.8 && c.y > 1 && c.y < 3.7;
      assert.ok(!inHull && !inWing && !inTail, `T=${T.toFixed(2)} aspekt ${aspect}: ${x.toFixed(1)} ${c.y.toFixed(1)} ${z.toFixed(1)}`);
    }
  }
});
