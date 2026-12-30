import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAMBER, DOOR } from '../../src/scene/dimensions.js';
import { behindGlass } from './draft.mjs';
import { begins, ends, inside, steps } from './entrance.mjs';

/** A trunk `deep` metres inside the glass, `past` degrees round the axis from the door. */
const body = (deep, past = 0) => {
  const [a, r] = [DOOR.angle + (past * Math.PI) / 180, CHAMBER.radius - deep];
  const points = Array(26).fill(null);
  for (const i of [5, 6, 11, 12]) points[i] = [r * Math.cos(a), 1, r * Math.sin(a), 0.9];
  return points;
};
const every = (from, to, of) => Array.from({ length: Math.round((to - from) / 0.08) + 1 }, (_, k) => ({ t: from + 0.08 * k, points: of(from + 0.08 * k) }));

test('he has left the doorway when he goes in and does not come back', () => {
  assert.ok(Math.abs(inside(body(0.4)) - 0.4) < 1e-9);
  assert.equal(inside(null), null);
  const frames = [
    ...every(0, 1, () => body(-0.1)),
    ...every(1.08, 1.4, () => body(0.8)), // leans in, or is misread there
    ...every(1.48, 2.5, () => body(-0.1)),
    ...every(2.58, 6, (t) => body(Math.min(2, (t - 2.5) * 2))),
  ];
  const [left] = steps(frames, [{ from: 0.5, to: 6 }]);
  assert.ok(left > 2.7 && left < 2.9, `${left}`);
  assert.deepEqual(steps(frames, [{ from: 20, to: 25 }]), [null]);
});

test('an entrance begins in the doorway and ends past the turn, where the Snake patterns begin', () => {
  const frames = [
    { t: -0.1, points: null },
    ...every(0, 0.4, (t) => body(-0.7 + 2 * t)),
    ...every(0.48, 2, (t) => body(0.7, t < 1.2 ? (t - 0.4) * 100 : 80 - (t - 1.2) * 60)),
  ];
  assert.ok(Math.abs(begins(frames) - 0.24) < 0.05);
  assert.ok(Math.abs(ends(frames) - 1.4) < 0.1, `${ends(frames)}`);
});

test('a draft may stand in the doorway, and nowhere else behind the glass', () => {
  const at = (deg) => ({ x: 2.4 * Math.cos(DOOR.angle + deg), y: 1, z: 2.4 * Math.sin(DOOR.angle + deg) });
  const limit = { radius: 1.9, minY: 0, maxY: 9 };
  const far = (p) => Math.hypot(p.x, p.z);
  assert.ok(Math.abs(far(behindGlass(at(0), limit, true)) - 2.4) < 1e-9);
  for (const [place, door] of [[at(0), false], [at(0.4), true], [at(Math.PI), true]]) assert.ok(Math.abs(far(behindGlass(place, limit, door)) - 1.9) < 1e-9);
});
