import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { definePose } from '../../src/poses/schema.js';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { draftClip, draftPose, medianTree, mergeLabels, parseSegments, samLoners, upsideDown } from './draft.mjs';

const base = definePose({
  id: 'back-neutral',
  name: 'Neutral Back',
  orientation: 'back',
  body: { pitch: -90 },
  joints: { knee: { bend: 40 } },
});
const knee = (bend, t) => ({ t, tune: { joints: { left: { knee: { bend } } } }, confidence: { knee_left: 0.5 + t / 10 }, seen: { knee_left: 1 }, residualPx: t });
const poseOf = () => base;

test('medianTree bierze medianę każdego liścia', () => {
  const trees = [{ a: { b: 1, c: 5 } }, { a: { b: 3 } }, { a: { b: 2, c: 7 } }];
  assert.deepEqual(medianTree(trees), { a: { b: 2, c: 6 } });
});

test('draftPoseIsMedian: mediana tune po klatkach segmentu, nowy slug i źródło w meta', () => {
  const frames = [knee(-10 + 40, 1), knee(-20 + 40, 2), knee(-30 + 40, 3), knee(0, 9)];
  const pose = draftPose({ frames, segment: { from: 0, to: 5, label: 'back-neutral' }, base, id: 'abc' });
  assert.equal(pose.joints.left.knee.bend, 20);
  assert.equal(pose.id, 'back-neutral-wideo-abc');
  assert.equal(pose.name, 'Neutral Back (wideo abc)');
  assert.deepEqual(pose.meta.source, { video: 'youtube:abc', t: [0, 5], label: 'back-neutral', frames: 3 });
  assert.deepEqual(pose.meta.confidence, { knee_left: 0.7 });
  assert.deepEqual(pose.meta.unseen, []);
  assert.equal(pose.meta.residual_px, 2);
});

test('draftClipWaypointsEverySecond: waypoint co `every` s od początku pierwszego segmentu, poseId z etykiety', () => {
  const frames = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4.5, 5].map((t) => knee(30, t + 10));
  const segments = [{ from: 10, to: 13, label: 'back-neutral' }, { from: 14, to: 15, label: 'back-up' }];
  const clip = draftClip({ frames, segments, every: 1, id: 'abc', poseOf });
  assert.deepEqual(clip.waypoints.map((w) => w.t), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(clip.waypoints.map((w) => w.poseId), [...Array(4).fill('back-neutral'), 'back-up', 'back-up']);
  // A surely seen frame outweighs the catalog pose (40°) twenty to one.
  assert.ok(Math.abs(clip.waypoints[0].tune.joints.left.knee.bend - 30) < 1);
  assert.equal(clip.id, 'tor-wideo-abc');
});

test('draftValidates: szkice przechodzą definePose i defineClip', () => {
  const frames = [knee(30, 1), knee(35, 1.5), knee(32, 2)];
  definePose(draftPose({ frames, segment: { from: 1, to: 2, label: 'back-neutral' }, base, id: 'abc' }));
  defineClip(draftClip({ frames, segments: [{ from: 1, to: 2, label: 'back-neutral' }], every: 0.5, id: 'abc', poseOf }));
});

test('parseSegments czyta „7-17:back-neutral,18-29:back-up”', () => {
  assert.deepEqual(parseSegments('7-17:back-neutral,18.5-29:back-up'), [
    { from: 7, to: 17, label: 'back-neutral' },
    { from: 18.5, to: 29, label: 'back-up' },
  ]);
  // Marked in the studio in any order, drafted in film order.
  assert.deepEqual(parseSegments('20-30:back-up,5-12:back-neutral').map((s) => s.from), [5, 20]);
});

test('bramka pewności: staw poniżej progu zostaje z katalogu i trafia do meta.unseen', () => {
  const frame = (t) => ({
    t,
    tune: { joints: { left: { knee: { bend: 70 } }, right: { elbow: { bend: 10 } } } },
    confidence: { knee_left: 0.3, elbow_right: 0.8 },
    residualPx: 5,
  });
  const pose = draftPose({ frames: [frame(1), frame(2)], segment: { from: 0, to: 5, label: 'back-neutral' }, base, id: 'abc' });
  assert.equal(pose.joints.knee.bend, 40);
  assert.equal(pose.joints.left?.knee, undefined);
  assert.equal(pose.joints.right.elbow.bend, 10);
  assert.deepEqual(pose.meta.unseen, ['knee_left']);
});

test('Tor idzie za klatkami: staw widziany pewnie rusza się jak na filmie, widziany słabo trzyma się katalogu', () => {
  const frame = (t, bend) => ({
    t,
    tune: { joints: { left: { knee: { bend } }, right: { knee: { bend } } } },
    seen: { knee_left: 0.9, knee_right: 0.1 },
    confidence: {},
    residualPx: 5,
  });
  const frames = [0, 0.1, 0.2, 0.3, 0.4].map((t, k) => frame(t, 40 + 10 * k));
  const clip = defineClip(draftClip({ frames, segments: [{ from: 0, to: 0.4, label: 'back-neutral' }], every: 0.1, id: 'abc', poseOf }));
  const bends = (side) => clip.waypoints.map((w) => w.tune.joints?.[side]?.knee?.bend ?? 40);
  // The knee goes from 40° to 80° in the film: followed within a few degrees, a little short at the ends.
  bends('left').forEach((v, k) => assert.ok(Math.abs(v - (40 + 10 * k)) < 6, `${k}: ${v}`));
  // Hardly seen, the other knee leans towards the frames but stays near the catalog's 40°.
  assert.ok(bends('right').at(-1) > 41 && bends('right').at(-1) < 52, `${bends('right')}`);
});

test('zmiana poniżej 3° nie trafia do szkicu Pozycji', () => {
  const frame = (t, knee, confidence) => ({
    t,
    tune: { joints: { left: { knee: { bend: knee } }, right: { knee: { bend: 42 } } } },
    confidence: { knee_left: confidence, knee_right: 0.9 },
    residualPx: 5,
  });
  // Lewe kolano: 70° wobec 40° w katalogu, pewne w dwóch klatkach z trzech. Prawe: 42°, czyli szum.
  const frames = [frame(0, 70, 0.8), frame(1, 70, 0.2), frame(2, 70, 0.8)];
  const segment = { from: 0, to: 2, label: 'back-neutral' };
  const pose = draftPose({ frames, segment, base, id: 'abc' });
  assert.equal(pose.joints.left.knee.bend, 70);
  assert.equal(pose.joints.right?.knee, undefined);
  assert.deepEqual(pose.meta.unseen, []);
});

test('kąt pominięty przez fit (ruch < 0,5°) liczy się jako wartość wzorca, nie znika z mediany', () => {
  const moved = (t) => ({ t, tune: { joints: { left: { knee: { bend: 70 } } } }, confidence: { knee_left: 0.9 }, residualPx: 5 });
  const still = (t) => ({ t, tune: {}, confidence: { knee_left: 0.9 }, residualPx: 5 });
  const frames = [moved(1), moved(2), still(3), still(4), still(5)];
  const pose = draftPose({ frames, segment: { from: 0, to: 9, label: 'back-neutral' }, base, id: 'abc' });
  assert.equal(pose.joints.left?.knee?.bend ?? pose.joints.knee.bend, 40);
});

test('odcinki stykające się granicą nie dają dwóch waypointów w tej samej chwili', () => {
  const frames = [7, 7.5, 8, 8.5, 9].map((t) => knee(30, t));
  const clip = draftClip({ frames, segments: [{ from: 7, to: 8, label: 'back-neutral' }, { from: 8, to: 9, label: 'back-up' }], every: 0.5, id: 'abc', poseOf });
  const ts = clip.waypoints.map((w) => w.t);
  assert.deepEqual(ts, [...new Set(ts)]);
  defineClip(clip);
});

test('odcinki nachodzące na siebie: każdy liczy Tor z własnych dopasowań, wspólny czas zostaje przy pierwszym', () => {
  const fitted = (bend, label) => [5, 5.5, 6].map((t) => ({ ...knee(bend, t), label }));
  const segments = [{ from: 5, to: 6, label: 'back-neutral' }, { from: 5.5, to: 6, label: 'back-up' }];
  const clip = draftClip({ frames: [...fitted(30, 'back-neutral'), ...fitted(80, 'back-up')], segments, every: 0.5, id: 'abc', poseOf });
  // The first segment's own fits (30°), not the second label's (80°), on all three instants.
  assert.deepEqual(clip.waypoints.map((w) => [w.t, w.poseId]), [[0, 'back-neutral'], [0.5, 'back-neutral'], [1, 'back-neutral']]);
  clip.waypoints.forEach((w) => assert.ok(Math.abs(w.tune.joints.left.knee.bend - 30) < 1, `${w.tune.joints.left.knee.bend}`));
});

test('klatki z miejscem i obrotem (flightPath) dają waypointom położenie w komorze, kurs i pochylenie', () => {
  const up = new THREE.Vector3(0, 1, 0);
  const placed = (t, x, heading, lean = 0) => ({
    ...knee(30, t),
    at: new THREE.Vector3(x, 2, 0),
    turn: new THREE.Quaternion()
      .setFromAxisAngle(up, (heading * Math.PI) / 180)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (lean * Math.PI) / 180)),
  });
  const frames = [placed(0, 0.4, 30), placed(0.5, 0.6, 60, 40), placed(1, 5, 90)];
  const clip = defineClip(draftClip({ frames, segments: [{ from: 0, to: 1, label: 'back-neutral' }], every: 0.5, id: 'abc', poseOf: () => base }));
  assert.deepEqual(clip.waypoints.map((w) => [w.at.x, w.at.y, w.heading]).slice(0, 2), [[0.4, 2, 30], [0.6, 2, 60]]);
  // A lean lands in the waypoint's own body angles; without it the catalog pose's stay.
  assert.deepEqual(clip.waypoints.map((w) => w.tune.body?.pitch), [undefined, -50, undefined]);
  // Five metres from the axis is outside the glass: the waypoint stays where the silhouette still fits.
  const far = clip.waypoints[2].at;
  assert.ok(far.x > 0.9 && far.x < 2.13 && far.z === 0, JSON.stringify(far));
});

test('punkt Toru odtwarza w playerze obrót z filmu: kurs i pochylenie składają się w ten sam obrót', () => {
  const about = (x, y, z, degrees) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), (degrees * Math.PI) / 180);
  const turn = about(0, 1, 0, 70).multiply(about(1, 0, 0, 40)).multiply(about(0, 0, 1, -25));
  const frames = [{ ...knee(30, 0), at: new THREE.Vector3(0.2, 2, 0.1), turn }];
  const clip = defineClip(draftClip({ frames, segments: [{ from: 0, to: 0, label: 'back-neutral' }], every: 0.5, id: 'abc', poseOf: () => base }));
  const flown = sampleClip(clip, 0, null, { poseOf: (c, i) => applyOverrides(base, c.waypoints[i].tune) });
  const want = turn.clone().multiply(about(1, 0, 0, base.body.pitch));
  // Heading and body angles are stored to a whole degree.
  assert.ok((flown.orientation.angleTo(want) * 180) / Math.PI < 2, `${(flown.orientation.angleTo(want) * 180) / Math.PI}°`);
  assert.deepEqual([flown.at.x, flown.at.y, flown.at.z], [0.2, 2, 0.1]);
});

test('mergeLabels: dwa odcinki tej samej Pozycji dają jedną Pozycję', () => {
  assert.deepEqual(mergeLabels(parseSegments('7-17:back-neutral,18-29:back-up,40-45:back-neutral')), [
    { from: 7, to: 45, label: 'back-neutral' },
    { from: 18, to: 29, label: 'back-up' },
  ]);
});

test('dziura w wykrywaniu: Tor nie dostaje tam punktów, a punkt stoi tylko tam, gdzie jest klatka', () => {
  // Frames every 0.1 s, none between 0.3 s and 0.9 s (the flyer against the ceiling lights).
  const place = (t) => ({ ...knee(30, t), at: new THREE.Vector3(t, 1.5, 0), turn: new THREE.Quaternion() });
  const frames = [0, 0.1, 0.2, 0.3, 0.9, 1].map(place);
  const clip = draftClip({ frames, segments: [{ from: 0, to: 1, label: 'back-neutral' }], every: 0.1, id: 'abc', poseOf });
  assert.deepEqual(clip.waypoints.map((w) => w.t), [0, 0.1, 0.2, 0.3, 0.9, 1]);
  // Each waypoint lies where its own frame was, so the player crosses the hole at the flyer's own speed.
  clip.waypoints.forEach((w) => assert.ok(Math.abs(w.at.x - w.t) < 0.02, `t ${w.t}: x ${w.at.x}`));
  const mid = sampleClip(defineClip(clip), 0.6, null, { poseOf: () => base });
  assert.ok(mid.at.x > 0.4 && mid.at.x < 0.8, `in the hole the flyer is on its way: x ${mid.at.x}`);
});

test('upsideDown: szkielet detektora odwrócony wobec kręgosłupa SAM wypada, przy niepewnym obrazie nie', () => {
  // Shoulders 100 px above the hips in the picture: the detector drew the flyer head up.
  const kps = Array.from({ length: 26 }, () => [0, 0, 0]);
  for (const [i, x, y] of [[5, 90, 100], [6, 110, 100], [11, 90, 200], [12, 110, 200]]) kps[i] = [x, y, 0.9];
  const spine = (neck) => [[0, 0, 0], [0.1, 0.1, 0], neck];
  assert.equal(upsideDown(kps, spine([0, -0.5, 0])), true, 'SAM saw the neck below the pelvis: head down');
  assert.equal(upsideDown(kps, spine([0, 0.5, 0])), false, 'SAM saw it head up too');
  assert.equal(upsideDown(kps, spine([0, -0.1, -0.5])), false, 'SAM\'s spine runs along the view: no way up to tell');
  assert.equal(upsideDown(kps, undefined), false, 'no SAM for this frame');
  kps[5] = [90, 100, 0.1];
  assert.equal(upsideDown(kps, spine([0, -0.5, 0])), false, 'a shoulder unseen');
});

test('samLoners: pojedyncza klatka SAM z tułowiem odwróconym wobec obu sąsiadów wypada, prawdziwy obrót zostaje', () => {
  const frame = (i, side) => ({ i, t: i / 10, spine: [[0, 0, 0], [0, 0.5, 0]], side });
  const [ahead, round] = [[0.2, 0, 0.05], [-0.2, 0, -0.05]];
  assert.deepEqual([...samLoners([frame(0, ahead), frame(1, ahead), frame(2, round), frame(3, ahead)])], [2]);
  assert.deepEqual([...samLoners([frame(0, ahead), frame(1, ahead), frame(2, round), frame(3, round)])], [], 'turned and stayed');
});
