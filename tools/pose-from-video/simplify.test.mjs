import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WITHIN, simplify } from './simplify.mjs';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { sitNeutral } from '../../src/poses/sit/neutral.js';
import { TUNABLE, setAngle } from '../../src/poses/tunable.js';

const poseOf = () => sitNeutral;
const ABDUCT = TUNABLE.find((c) => c.group === 'shoulder' && c.angle === 'abduct');
/** A Track read from a film: a waypoint every 0.1 s for `seconds`, placed and turned by `fly(t)`. */
const filmed = (seconds, fly) =>
  defineClip({
    id: 'tor',
    label: 'Tor',
    meta: { source: { video: 'proba' } },
    waypoints: Array.from({ length: Math.round(seconds * 10) + 1 }, (_, k) => {
      const { at, heading } = fly(k / 10);
      return { t: k / 10, at: { x: at[0], y: at[1], z: at[2] }, heading, poseId: sitNeutral.id, tune: {} };
    }),
  });
const at = (clip, t) => new THREE.Vector3().copy(sampleClip(clip, t, null, { poseOf }).at);

test('simplify: prosty lot trzyma się na dwóch, trzech punktach', () => {
  // The player sets off slowly from the first waypoint, so the third one may be needed to keep the pace.
  const { clip, off } = simplify(filmed(3, (t) => ({ at: [0.3 * t - 0.5, 1.5, 0], heading: 90 })), poseOf);
  assert.ok(clip.waypoints.length <= 3, JSON.stringify(clip.waypoints.map((w) => w.t)));
  assert.deepEqual([clip.waypoints[0].t, clip.waypoints.at(-1).t], [0, 3]);
  assert.ok(off.place <= WITHIN.place && off.turn < 1, JSON.stringify(off));
});

test('simplify: krążenie z obrotem ma kilka razy mniej punktów i nie odchodzi od pełnego Toru dalej, niż wolno', () => {
  const full = filmed(6, (t) => ({ at: [1.2 * Math.cos(1.5 * t), 1.5 + 0.4 * Math.sin(t), 1.2 * Math.sin(1.5 * t)], heading: -86 * t }));
  const { clip, off } = simplify(full, poseOf);
  assert.ok(clip.waypoints.length >= 5 && clip.waypoints.length <= 16, `${clip.waypoints.length}`);
  assert.ok(off.place <= WITHIN.place && off.turn <= WITHIN.turn, JSON.stringify(off));
  for (let t = 0; t <= 6; t += 0.1) assert.ok(at(clip, t).distanceTo(at(full, t)) <= WITHIN.place + 1e-6, `${t}`);
  assert.deepEqual(clip.meta, full.meta);
});

test('simplify: szybki obrót w miejscu zostaje, choć flyer nigdzie nie leci', () => {
  const { clip } = simplify(filmed(4, (t) => ({ at: [0, 1.5, 0], heading: t < 2 ? 0 : t > 2.6 ? 170 : ((t - 2) / 0.6) * 170 })), poseOf);
  const during = clip.waypoints.filter((w) => w.t > 1.6 && w.t < 3).length;
  assert.ok(during >= 2 && clip.waypoints.length <= 8, JSON.stringify(clip.waypoints.map((w) => w.t)));
});

test('simplify: ruch samych rąk zostaje, choć biodra stoją', () => {
  // The arms go up and come down again once in four seconds; the rest of him does not move.
  const full = filmed(4, () => ({ at: [0, 1.5, 0], heading: 0 }));
  const raise = (t) => 80 * Math.max(0, 1 - Math.abs(t - 2) / 0.5);
  const waving = defineClip({ ...full, waypoints: full.waypoints.map((w) => ({ ...w, tune: setAngle({}, ABDUCT, 'left', raise(w.t)) })) });
  const { clip, off } = simplify(waving, poseOf);
  assert.ok(clip.waypoints.some((w) => Math.abs(w.t - 2) <= 0.2), JSON.stringify(clip.waypoints.map((w) => w.t)));
  assert.ok(off.limb <= WITHIN.limb && clip.waypoints.length <= 8, JSON.stringify([off, clip.waypoints.length]));
  assert.equal(simplify(full, poseOf).clip.waypoints.length, 2);
});

test('simplify: dwa punkty nie mają czego oddać', () => {
  const two = filmed(0.1, () => ({ at: [0, 1.5, 0], heading: 0 }));
  assert.equal(simplify(two, poseOf).clip.waypoints.length, 2);
});
