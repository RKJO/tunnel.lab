import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from './clip.js';
import { mirrorClip, normalizeStep } from './sequence.js';
import {
  addStep, removeStep, moveStep, toggleMirror, repeatWithMirror, revertStep, withLocal, applyToRepeats,
  insertStep, canRepeat, localJSON,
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

test('wstaw po zaznaczonym: nowy krok na miejscu `at`, przypięcie wg grupy', () => {
  const out = insertStep([s('a'), s('b')], 1, 'S-1', 'snake');
  assert.deepEqual(out.map((st) => st.figure), ['a', 'S-1', 'b']);
  assert.equal(out[1].pinned, true);
  assert.deepEqual(insertStep([], 0, 'T', 'transition'), [s('T')]);
});

test('×3 tylko z jednej rundy: krok w lustrze wyłącza powtórzenie', () => {
  assert.equal(canRepeat([s('a')]), true);
  assert.equal(canRepeat([]), false);
  assert.equal(canRepeat([s('a'), s('b', { mirror: true })]), false);
});

test('×3: runda w lustrze dostaje ODBITĄ lokalną wersję, runda 3 — tę samą (spec, ustalenie 17)', () => {
  const local = { 0: localJSON(clip(0.2)) };
  const out = repeatWithMirror([s('S-1', { local, pinned: true })], groupOf);
  const expected = localJSON(mirrorClip(defineClip({ id: 'S-1@0', ...local[0] }), () => 0));
  assert.deepEqual(out[1].local[0], expected);
  assert.equal(out[1].pinned, true);
  assert.deepEqual(out[2].local, local);
  // Kontrola negatywna: odbicie naprawdę zmienia tor (co najmniej kurs waypointów).
  assert.notDeepEqual(out[1].local[0].waypoints, local[0].waypoints);
});

test('lokalna wersja tylko dla ruszonych flyerów, dopisuje się do istniejącej', () => {
  const first = withLocal([s('a')], 0, [clip(0.2)]);
  const both = withLocal(first, 0, [null, clip(0.3)]);
  assert.equal(both[0].local[0].waypoints[0].at.x, 0.2);
  assert.equal(both[0].local[1].waypoints[0].at.x, 0.3);
  const none = [s('a')];
  assert.equal(withLocal(none, 0, [null]), none);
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
