import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from './clip.js';
import { mirrorClip, normalizeStep } from './sequence.js';
import {
  addStep, removeStep, moveStep, toggleMirror, repeatWithMirror, revertStep, withLocal, applyToRepeats,
} from './sequenceSteps.js';

const s = (figure, extra = {}) => normalizeStep({ figure, ...extra });
const GROUPS = { entry: 'entry', exit: 'exit', 'S-1': 'snake', 'T': 'transition', 'V-3': 'vertical' };
const groupOf = (f) => GROUPS[f] ?? 'free';
const clip = (x) => defineClip({ id: 'c', waypoints: [
  { t: 0, at: { x, y: 1.5, z: 0 }, heading: 10 }, { t: 1, at: { x, y: 1.5, z: 0.4 }, heading: 20 }] });

test('dodaj: pełny krok, figury z linii przypięte, przejścia doklejane', () => {
  assert.deepEqual(addStep([], 'a')[0], s('a'));
  assert.equal(addStep([], 'S-1', 'snake')[0].pinned, true);
  assert.equal(addStep([], 'T', 'transition')[0].pinned, false);
  assert.equal(addStep([], 'x', 'exit')[0].pinned, true);
});

test('usuń, przesuń (poza zakresem bez zmian), lustro', () => {
  const steps = [s('a'), s('b')];
  assert.deepEqual(moveStep(steps, 1, -1), [s('b'), s('a')]);
  assert.equal(moveStep(steps, 0, -1), steps);
  assert.deepEqual(toggleMirror(steps, 1)[1], s('b', { mirror: true }));
  assert.deepEqual(removeStep(steps, 0), [s('b')]);
});

test('×3 z lustrem: runda 2 odbita w całości, obrót ze zmianą znaku, wejście i wyjście raz', () => {
  const round = [s('entry'), s('S-1', { pinned: true }), s('T', { rotate: 30 }), s('V-3'), s('exit')];
  const out = repeatWithMirror(round, groupOf);
  assert.deepEqual(out.map((st) => st.figure), [
    'entry', 'S-1', 'T', 'V-3', 'S-1', 'T', 'V-3', 'S-1', 'T', 'V-3', 'exit']);
  assert.deepEqual(out.map((st) => st.mirror), [
    false, false, false, false, true, true, true, false, false, false, false]);
  assert.equal(out[5].rotate, -30);
  assert.equal(out[8].rotate, 30);
  assert.equal(out[4].pinned, true);
});

test('×3: odbita kopia gubi lokalną wersję, zwykłe kopie ją zachowują', () => {
  const local = { 0: { waypoints: [] } };
  const out = repeatWithMirror([s('S-1', { local, pinned: true })], groupOf);
  assert.ok(out[0].local && out[2].local);
  assert.equal(out[1].local, undefined);
});

test('lokalna wersja: przypięta, bez id i label; przywrócenie ją zdejmuje', () => {
  const steps = withLocal([s('a'), s('b')], 1, [clip(0.2)]);
  assert.equal(steps[1].pinned, true);
  assert.equal(steps[1].local[0].id, undefined);
  assert.equal(steps[1].local[0].waypoints[0].at.x, 0.2);
  assert.equal(steps[0], steps[0]); // pozostałe kroki — ta sama tożsamość
  const back = revertStep(steps, 1);
  assert.equal(back[1].local, undefined);
  assert.equal(back[1].pinned, false);
});

test('zastosuj do powtórzeń: te same Figury dostają kopię doklejaną, lustrzane — odbitą', () => {
  const steps = withLocal([s('S-1'), s('T'), s('S-1', { mirror: true }), s('S-1')], 0, [clip(0.2)]);
  const out = applyToRepeats(steps, 0, () => 30);
  assert.equal(out[1], steps[1]); // inna Figura nietknięta
  assert.deepEqual(out[3].local, steps[0].local);
  assert.equal(out[3].pinned, false);
  const want = mirrorClip(defineClip({ id: 'x', ...steps[0].local[0] }), () => 30);
  assert.deepEqual(out[2].local[0].waypoints[1].at, want.waypoints[1].at);
  assert.equal(out[2].local[0].waypoints[1].heading, want.waypoints[1].heading);
  assert.equal(out[0].pinned, true); // źródło zostaje przypięte
});
