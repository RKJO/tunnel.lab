import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { END, EXIT, airDrift, bellyToWind, cameraAt, exitTables, flyerAt, planeAt, rateOf, shadeAt, worldAt } from './skok.js';
import { RIDE_STEP, derivatives, rideTables, SKYVAN } from './samolotRuch.js';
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

test('przejście ze skoku do Toru jest płynne dla każdego ułożenia: bez przewrotu i z prędkością Toru na styku', () => {
  const axis = (x, y, z, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), THREE.MathUtils.degToRad(deg));
  const dt = 1 / 60;
  for (const pitch of [90, -90, 180, 0]) {
    for (const heading of [0, 90, 180, 270]) {
      const start = { ...end, heading, orientation: axis(0, 1, 0, heading).multiply(axis(1, 0, 0, pitch)), rate: { move: [1.5, 0, 0.5], turn: [0, 1.2, 0] } };
      let prev = null;
      let last = null;
      for (let k = Math.ceil((EXIT + 0.1) / dt); k * dt < END; k++) {
        const now = flyerAt(k * dt, t, start);
        if (prev) last = { angle: now.orientation.angleTo(prev.orientation) / dt, ...rateOf(prev, now, dt) };
        if (last) assert.ok(last.angle < THREE.MathUtils.degToRad(230), `${pitch}/${heading} T=${(k * dt).toFixed(2)}: ${THREE.MathUtils.radToDeg(last.angle).toFixed(0)} stopni/s`);
        prev = now;
      }
      assert.ok(Math.hypot(last.move[0] - 1.5, last.move[2] - 0.5) < 0.15, 'prędkość na styku');
      assert.ok(Math.abs(last.turn[1] - 1.2) < 0.15, `obrót na styku ${last.turn[1]}`);
    }
  }
});

test('kołysanie Skyvana: samolot jest stateczny, w spokojnym powietrzu leci równo, a po wyjściu skoczka opuszcza nos i wraca', () => {
  const d = derivatives();
  const shortPeriod = Math.sqrt(d.Mq * d.Zw - SKYVAN.speed * d.Mw);
  assert.ok(shortPeriod > 1.5 && shortPeriod < 3, `krótkookresowe ${shortPeriod}`);
  assert.ok(d.Nv > 0 && d.Lp < 0);
  const calm = rideTables(EXIT, 30, { gust: 0 });
  const deg = (v) => THREE.MathUtils.radToDeg(v);
  assert.ok(Math.abs(calm.pitch[Math.round(5 / RIDE_STEP)]) < 1e-9);
  const low = Math.min(...calm.pitch.map(deg));
  assert.ok(low < -1 && low > -4, `nos ${low}`);
  assert.ok(Math.abs(deg(calm.pitch.at(-1))) < 1);
  const air = rideTables(EXIT, END);
  assert.ok(Math.max(...air.roll.map((v) => Math.abs(deg(v)))) < 3);
  assert.ok(Math.max(...air.up.map(Math.abs)) < 0.6);
});

test('w spadaniu kamera leci gładko: od sekundy po wyjściu nie drży', () => {
  const look = (T) => {
    const c = shot(T, 0.56);
    return c.target.clone().sub(c.position).normalize();
  };
  for (let T = EXIT + 1.2; T < END - 0.2; T += 1 / 60) {
    const mean = new THREE.Vector3();
    for (let k = -6; k <= 6; k++) mean.add(look(T + k / 60));
    const off = THREE.MathUtils.radToDeg(look(T).angleTo(mean.normalize()));
    assert.ok(off < 0.12, `T=${T.toFixed(2)}: ${off.toFixed(3)} stopnia`);
  }
});

test('powietrze mija samolot do tyłu, a po wyjściu płynie w górę', () => {
  const v = (T) => {
    const [a, b] = [airDrift(T, t, {}), airDrift(T + 0.01, t, {})];
    return [(b.f - a.f) / 0.01, (b.u - a.u) / 0.01];
  };
  const [f, u] = v(2);
  assert.ok(Math.abs(f + SKYVAN.speed) < 0.5 && Math.abs(u) < 1e-6, `${f} ${u}`);
  const [f2, u2] = v(EXIT + 3);
  assert.ok(u2 > 20 && f2 < 0 && f2 > -30, `${f2} ${u2}`);
});
