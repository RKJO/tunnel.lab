import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { bakeSequence, normalizeStep, rotateAbout } from '../anim/sequence.js';
import { wrap } from '../anim/orientation.js';
import {
  stepMode, emptySequence, sequenceFromRecord, liveTouched, leaveStepValue, enterStepValue,
  stepAt, segmentsOf, groupWarnings, warningText, flyersLabel, ringRotate, stepsWord,
  missingFigures,
} from './sequenceMode.js';

const c = (x) => defineClip({ id: 'c', waypoints: [
  { t: 0, at: { x, y: 1.5, z: 0 } }, { t: 1, at: { x, y: 1.5, z: 0.5 } }] });
const base = {
  count: 1,
  flyers: [{ poseId: 'p', clip: c(0), offset: { x: 0, z: 0 }, dt: 0 }],
  sequence: { id: null, count: 2, steps: [normalizeStep({ figure: 'A' }), normalizeStep({ figure: 'B' })] },
  open: null,
};

test('tryb: bez Sekwencji zawsze figura, z Sekwencją wg widoku, otwarty krok wygrywa', () => {
  assert.equal(stepMode({ ...base, sequence: null }, 'sequence'), 'figure');
  assert.equal(stepMode(base, 'sequence'), 'sequence');
  assert.equal(stepMode(base, 'figure'), 'figure');
  assert.equal(stepMode(enterStepValue(base, 0, [c(1)], [0], () => 'p'), 'figure'), 'step');
});

test('nowa Sekwencja bez liczby flyerów; rekord → tylko edytowane pola', () => {
  assert.deepEqual(emptySequence(), { id: null, count: null, steps: [] });
  const rec = { id: 's', label: 'L', count: 2, steps: [], mine: true, disciplines: [] };
  assert.deepEqual(sequenceFromRecord(rec), { id: 's', count: 2, steps: [] });
});

test('wejście w krok i wyjście bez zmian: edytor wraca, kroki te same (tożsamość, S7)', () => {
  const inside = enterStepValue(base, 1, [c(1), c(2)], [0, 0.8], () => 'p');
  assert.equal(inside.count, 2);
  assert.deepEqual(inside.flyers.map((f) => f.dt), [0, 0.8]);
  assert.deepEqual(inside.flyers[1].offset, { x: 0, z: 0 });
  assert.equal(liveTouched(inside), false);
  const out = leaveStepValue(inside);
  assert.equal(out.sequence.steps, base.sequence.steps);
  assert.equal(out.flyers, base.flyers);
  assert.equal(out.count, 1);
  assert.equal(out.open, null);
  assert.equal(leaveStepValue(base), base);
});

test('ruszony Tor P#2 → local dla OBU flyerów (P#1 z Torem kroku), krok przypięty', () => {
  const inside = enterStepValue(base, 1, [c(1), c(2)], [0, 0], () => 'p');
  const moved = { ...inside, flyers: inside.flyers.map((f, i) => (i === 1 ? { ...f, clip: c(2.5) } : f)) };
  assert.equal(liveTouched(moved), true);
  const st = leaveStepValue(moved).sequence.steps[1];
  assert.equal(st.pinned, true);
  assert.deepEqual(Object.keys(st.local), ['0', '1']);
  assert.equal(st.local[1].waypoints[0].at.x, 2.5);
  assert.equal(st.local[0].waypoints[0].at.x, 1);
});

test('edycja P#1 w doklejonym, obróconym kroku w lustrze nie rusza P#2 (szyk zostaje)', () => {
  const line = (id, from, to) => defineClip({ id, facing: 'fixed', waypoints: [
    { t: 0, at: { x: from[0], y: 1.5, z: from[1] }, poseId: 'hd', heading: 10 },
    { t: 2, at: { x: to[0], y: 1.5, z: to[1] }, poseId: 'hd', heading: 20 }] });
  const clips = { there: line('there', [0, 0], [0.5, 0]), far: line('far', [0.5, 0.5], [0, 0]) };
  const duo = (clipId) => ({ count: 2, flyers: [
    { clipId, offset: { x: 0, z: 0 }, dt: 0 }, { clipId, offset: { x: 0, z: 0.3 }, dt: 0 }] });
  const figs = { A: duo('there'), B: duo('far') };
  const deps = { figureOf: (s) => figs[s], clipOf: (s) => clips[s], frontOf: () => 30 };
  const seq = { id: null, count: 2, steps: [
    normalizeStep({ figure: 'A' }), normalizeStep({ figure: 'B', rotate: 90, mirror: true })] };
  const before = bakeSequence(seq, deps).stepClips[1];
  const inside = enterStepValue({ count: 2, flyers: [], sequence: seq, open: null }, 1, before, [0, 0], () => 'hd');
  const p1 = inside.flyers[0].clip;
  const last = p1.waypoints.length - 1;
  const edited = defineClip({ ...p1, waypoints: p1.waypoints.map((w, j) =>
    (j === last ? { ...w, at: { ...w.at, x: w.at.x + 0.01 } } : w)) });
  const moved = { ...inside, flyers: inside.flyers.map((f, i) => (i === 0 ? { ...f, clip: edited } : f)) };
  const after = bakeSequence(leaveStepValue(moved).sequence, deps).stepClips[1];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  before[1].waypoints.forEach((w, j) => assert.ok(dist(w.at, after[1].waypoints[j].at) < 1e-9, `P#2 wp ${j}`));
  before[0].waypoints.forEach((w, j) => {
    const d = dist(w.at, after[0].waypoints[j].at);
    assert.ok(j === last ? Math.abs(d - 0.01) < 1e-9 : d < 1e-9, `P#1 wp ${j}: ${d}`);
  });
});

test('krok zniknął w trakcie (cofnięty, usunięty) — wyjście bez wyjątku i bez lokalnej wersji', () => {
  const inside = enterStepValue(base, 1, [c(1)], [0], () => 'p');
  const shorter = {
    ...inside,
    sequence: { ...inside.sequence, steps: inside.sequence.steps.slice(0, 1) },
    flyers: [{ ...inside.flyers[0], clip: c(9) }],
  };
  const out = leaveStepValue(shorter);
  assert.equal(out.sequence.steps.length, 1);
  assert.equal(out.sequence.steps[0].local, undefined);
});

test('oś całości: dolot należy do swojego kroku, suma = całość; krok w chwili t', () => {
  const steps = [normalizeStep({ figure: 'A' }), normalizeStep({ figure: 'B', lead: 1 })];
  assert.deepEqual(segmentsOf([0, 5], steps, 9), [{ from: 0, to: 4 }, { from: 4, to: 9 }]);
  assert.equal(stepAt([0, 5], 4.5), 0);
  assert.equal(stepAt([0, 5], 5), 1);
  assert.equal(stepAt([], 3), 0);
});

test('ostrzeżenia: po (krok, rodzaj), flyerzy razem, informacja na końcu kroku', () => {
  const rows = groupWarnings([
    { kind: 'shifted', step: 1, at: 4, detail: 1 },
    { kind: 'gap', step: 1, flyer: 1, at: 4, detail: 0.5 },
    { kind: 'gap', step: 1, flyer: 0, at: 4, detail: 0.5 },
    { kind: 'late', step: 0, flyer: 1, at: 1, detail: 0.6 },
  ]);
  assert.deepEqual(rows.map((r) => [r.step, r.kind, r.flyers]), [[0, 'late', [1]], [1, 'gap', [1, 0]], [1, 'shifted', []]]);
  assert.equal(rows[2].info, true);
  assert.equal(flyersLabel([0, 1]), 'P#1, P#2');
});

test('teksty ostrzeżeń po polsku, z przecinkiem dziesiętnym', () => {
  assert.equal(warningText({ kind: 'gap', detail: 1 }), 'luka 1,00 m');
  assert.equal(warningText({ kind: 'shifted', detail: 1 }), 'przesunięty o 1,00 m');
  assert.equal(warningText({ kind: 'late', detail: 0.6 }), 'nie zdąży o 0,6 s');
  assert.equal(warningText({ kind: 'idle', detail: 0.4 }), 'przestój 0,4 s');
  assert.equal(warningText({ kind: 'orientation', detail: 'head-down → head-up' }), 'orientacja Head down → Head up');
  assert.equal(warningText({ kind: 'outside', detail: 0.12, where: 'net' }), 'poza komorą (pod siatką) o 0,12 m');
  assert.equal(warningText({ kind: 'outside', detail: 0.12, where: 'wall' }), 'poza komorą (za szybą) o 0,12 m');
  assert.equal(warningText({ kind: 'missing', detail: 's1' }), 'brak Figury „s1" albo inna liczba flyerów');
});

test('pierścień: po obrocie kierunek start→koniec wskazuje kursor (zgodnie z rotateAbout)', () => {
  const pivot = { x: 0.5, y: 1.5, z: 0 };
  const rawEnd = { x: 1.5, y: 1.5, z: 0 };
  const clip = defineClip({ id: 'r', waypoints: [{ t: 0, at: pivot, heading: 0 }, { t: 1, at: rawEnd, heading: 0 }] });
  for (const target of [{ x: 0.5, y: 1.5, z: 1 }, { x: -0.5, y: 1.5, z: 0 }, { x: 0.5, y: 1.5, z: -1 }]) {
    const deg = ringRotate(pivot, rawEnd, target);
    const end = rotateAbout(clip, pivot, deg).waypoints[1].at;
    const want = Math.atan2(target.x - pivot.x, target.z - pivot.z);
    const got = Math.atan2(end.x - pivot.x, end.z - pivot.z);
    assert.ok(Math.abs(wrap(((got - want) * 180) / Math.PI)) < 1, `obrót ${deg}°`);
  }
  assert.equal(ringRotate(pivot, rawEnd, { x: 3, y: 1.5, z: 0 }), 0);
});

test('liczba mnoga kroków: 1 krok, 2 kroki, 5 kroków, 12 kroków, 22 kroki, 25 kroków', () => {
  assert.deepEqual([1, 2, 5, 12, 22, 25].map(stepsWord), ['krok', 'kroki', 'kroków', 'kroków', 'kroki', 'kroków']);
});

test('missingFigures: brakujące Figury bez powtórzeń, inne ostrzeżenia pominięte (etap B, D10)', () => {
  assert.deepEqual(
    missingFigures([
      { kind: 'missing', step: 2, detail: 'T-HD-SV' },
      { kind: 'gap', step: 3, detail: 0.5 },
      { kind: 'missing', step: 7, detail: 'T-HD-SV' },
      { kind: 'missing', step: 3, detail: 'V-3' },
    ]),
    ['T-HD-SV', 'V-3']
  );
  assert.deepEqual(missingFigures([]), []);
});
