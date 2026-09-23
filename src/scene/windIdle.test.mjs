import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windIdle } from './windIdle.js';
import { definePose, resolvePose } from '../poses/schema.js';

/*
 * Sygnatura v2: windIdle(pose, time, { nawiew, turbulencja }, seed).
 * Kotwice modelu (docs/superpowers/plans/2026-09-22-kamera-i-wiatr.md):
 * nawiew=0 => identity, turbulencja=0 => dokładnie stary model × nawiew.
 */

const pose = definePose({
  id: 'test-belly',
  category: 'belly',
  body: { pitch: 90 },
  joints: { spineLower: { arch: 10 } },
});

test('nawiew=0 oddaje pozę bez zmian — ta sama referencja, zero offsetu', () => {
  for (const turbulencja of [0, 0.5, 1]) {
    const out = windIdle(pose, 12.34, { nawiew: 0, turbulencja });
    assert.equal(out.pose, pose);
    assert.deepEqual(out.offset, [0, 0, 0]);
  }
});

test('ten sam czas i parametry dają identyczny wynik (determinizm)', () => {
  const params = { nawiew: 1.3, turbulencja: 0.7 };
  const a = windIdle(pose, 5.5, params, 2);
  const b = windIdle(pose, 5.5, params, 2);
  assert.deepEqual(a.pose, b.pose);
  assert.deepEqual(a.offset, b.offset);
});

test('turbulencja=0 odtwarza stary model: amplitudy skalują się samym nawiewem', () => {
  // Stary wzór dla belly: body.yaw = yaw0 + sin(t·0.53·2π)·2.6·amount,
  // offset.y = sin(t·0.37·2π)·0.045·amount. Liczony ręcznie, nie z modułu —
  // test ma pilnować wzoru, nie przepisywać go.
  const t = 3.21;
  const n = 1.5;
  const out = windIdle(pose, t, { nawiew: n, turbulencja: 0 });
  const yaw = pose.body.yaw + Math.sin(t * 0.53 * Math.PI * 2) * 2.6 * n;
  assert.ok(Math.abs(out.pose.body.yaw - yaw) < 1e-9, `yaw ${out.pose.body.yaw} != ${yaw}`);
  const bob = Math.sin(t * 0.37 * Math.PI * 2) * 0.045 * n;
  assert.ok(Math.abs(out.offset[1] - bob) < 1e-9, `bob ${out.offset[1]} != ${bob}`);
});

test('turbulencja=0: nadgarstki, kostki i głowa zostają jak w pozie (wolna warstwa ich nie rusza)', () => {
  const out = windIdle(pose, 7.7, { nawiew: 2, turbulencja: 0 });
  for (const side of ['left', 'right']) {
    const base = resolvePose(pose, side);
    assert.deepEqual(out.pose.joints[side].wrist, base.wrist);
    assert.deepEqual(out.pose.joints[side].ankle, base.ankle);
  }
  assert.deepEqual(out.pose.joints.head ?? {}, pose.joints.head ?? {});
});

test('turbulencja>0 dokłada trzepot końcówek i ruch głowy', () => {
  const out = windIdle(pose, 7.7, { nawiew: 1, turbulencja: 1 });
  const L = out.pose.joints.left;
  const base = resolvePose(pose, 'left');
  assert.notEqual(L.wrist.bend, base.wrist.bend);
  assert.notEqual(L.ankle.point, base.ankle.point);
  assert.ok(Math.abs((out.pose.joints.head?.pitch ?? 0)) > 0);
});

test('różne seedy dają różne wyniki w tej samej chwili (desync formacji)', () => {
  const params = { nawiew: 1, turbulencja: 0.5 };
  const a = windIdle(pose, 4.0, params, 0);
  const b = windIdle(pose, 4.0, params, 1);
  assert.notDeepEqual(a.offset, b.offset);
  assert.notEqual(a.pose.body.yaw, b.pose.body.yaw);
});

test('każda kategoria ma komplet kluczy profilu (strażnik przed undefined·x = NaN)', () => {
  // Stare kategorie (sit, dynamic — alias) i każda orientacja, także nowa `side`.
  for (const category of ['belly', 'back', 'sit', 'dynamic', 'head-up', 'head-down', 'side', 'door']) {
    const p = definePose({ id: `t-${category}`, category, joints: {} });
    const out = windIdle(p, 2.2, { nawiew: 1, turbulencja: 1 }, 3);
    assert.ok(Number.isFinite(out.pose.body.pitch), category);
    assert.ok(out.offset.every(Number.isFinite), category);
    assert.ok(Number.isFinite(out.pose.joints.left.wrist.bend), category);
    assert.ok(Number.isFinite(out.pose.joints.head.pitch), category);
  }
});

test('porywy realnie działają: turbulencja=1 daje większe maksimum odchyłki niż 0', () => {
  let max0 = 0;
  let max1 = 0;
  for (let t = 0; t < 60; t += 1 / 24) {
    const a = windIdle(pose, t, { nawiew: 1, turbulencja: 0 });
    const b = windIdle(pose, t, { nawiew: 1, turbulencja: 1 });
    max0 = Math.max(max0, Math.abs(a.pose.body.yaw - pose.body.yaw));
    max1 = Math.max(max1, Math.abs(b.pose.body.yaw - pose.body.yaw));
  }
  assert.ok(max1 > max0, `${max1} <= ${max0}`);
});

test('trzepot mieści się w zadeklarowanych granicach przy maksymalnych suwakach', () => {
  // 60 s @ 24 Hz (Nyquist dla 4.3 Hz) przy {nawiew:2, turbulencja:1} — kąty
  // trzepotu nie mogą uciec poza sensowny zakres suwaków tunable (±80°).
  for (const category of ['belly', 'head-down']) {
    const p = definePose({ id: `t-lim-${category}`, category, joints: {} });
    for (let t = 0; t < 60; t += 1 / 24) {
      const out = windIdle(p, t, { nawiew: 2, turbulencja: 1 });
      for (const side of ['left', 'right']) {
        assert.ok(Math.abs(out.pose.joints[side].wrist.bend) < 80);
        assert.ok(Math.abs(out.pose.joints[side].ankle.point) < 80);
      }
      assert.ok(Math.abs(out.pose.joints.head.pitch) < 40);
    }
  }
});

test('drgania doliczają się do pozy ROZWIĄZANEJ na strony (asymetria zostaje)', () => {
  const asym = definePose({
    id: 'test-asym',
    category: 'belly',
    body: { pitch: 90 },
    joints: { left: { shoulder: { abduct: 30 } } },
  });
  const out = windIdle(asym, 1.0, { nawiew: 1, turbulencja: 0 });
  const left = out.pose.joints.left.shoulder.abduct - resolvePose(asym, 'left').shoulder.abduct;
  const right = out.pose.joints.right.shoulder.abduct - resolvePose(asym, 'right').shoulder.abduct;
  // Delta drgań jest mała względem 30° asymetrii; sama asymetria nie znika.
  assert.ok(out.pose.joints.left.shoulder.abduct > 20);
  assert.ok(Math.abs(left) < 5 && Math.abs(right) < 5);
});

test('sit i head-up dostają ten sam profil wiatru', () => {
  const at = (category) =>
    windIdle(definePose({ id: `w-${category}`, category, joints: {} }), 3.3, { nawiew: 1, turbulencja: 1 }).offset;
  assert.deepEqual(at('sit'), at('head-up'));
});
