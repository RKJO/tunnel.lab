import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { normalizeStep, rotateAbout } from '../anim/sequence.js';
import { wrap } from '../anim/orientation.js';
import {
  stepMode, emptySequence, sequenceFromRecord, liveTouched, leaveStepValue, enterStepValue,
  stepAt, segmentsOf, groupWarnings, warningText, flyersLabel, ringRotate, stepsWord,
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

test('ruszony Tor P#2 trafia do local[1], krok przypięty; P#1 bez kopii', () => {
  const inside = enterStepValue(base, 1, [c(1), c(2)], [0, 0], () => 'p');
  const moved = { ...inside, flyers: inside.flyers.map((f, i) => (i === 1 ? { ...f, clip: c(2.5) } : f)) };
  assert.equal(liveTouched(moved), true);
  const st = leaveStepValue(moved).sequence.steps[1];
  assert.equal(st.pinned, true);
  assert.deepEqual(Object.keys(st.local), ['1']);
  assert.equal(st.local[1].waypoints[0].at.x, 2.5);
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
