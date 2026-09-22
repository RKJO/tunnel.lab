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
