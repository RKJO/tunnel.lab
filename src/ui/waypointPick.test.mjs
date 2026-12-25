import test from 'node:test';
import assert from 'node:assert/strict';
import { howOf, pickWith, rangesLabel, span } from './waypointPick.js';

test('zwykły klik wybiera jeden, Shift bierze odcinek od wybranego w obie strony', () => {
  assert.deepEqual(pickWith([2, 3, 4], 2, 7, null), { list: [7], at: 7 });
  assert.deepEqual(pickWith([4], 4, 7, 'range'), { list: [4, 5, 6, 7], at: 4 });
  // Drugi Shift+klik liczy się od tego samego waypointu, nie od końca poprzedniego odcinka.
  assert.deepEqual(pickWith([4, 5, 6, 7], 4, 2, 'range'), { list: [2, 3, 4], at: 4 });
});

test('Ctrl dokłada i zdejmuje pojedyncze; ostatniego nie zdejmie, a po zdjęciu wybranego wybrany jest najbliższy', () => {
  assert.deepEqual(pickWith([4], 4, 1, 'toggle'), { list: [1, 4], at: 1 });
  assert.deepEqual(pickWith([1, 4, 9], 1, 9, 'toggle'), { list: [1, 4], at: 1 });
  assert.deepEqual(pickWith([1, 4, 9], 9, 9, 'toggle'), { list: [1, 4], at: 4 });
  assert.deepEqual(pickWith([4], 4, 4, 'toggle'), { list: [4], at: 4 });
});

test('klawisz przy kliknięciu: Ctrl na Windows, ⌘ na Macu', () => {
  assert.equal(howOf({ shiftKey: true, ctrlKey: true }), 'range');
  assert.equal(howOf({ ctrlKey: true }), 'toggle');
  assert.equal(howOf({ metaKey: true }), 'toggle');
  assert.equal(howOf({}), null);
});

test('napis zaznaczenia: odcinki i pojedyncze, numery od 1', () => {
  assert.equal(rangesLabel([4, 5, 6, 9]), '5–7, 10');
  assert.equal(rangesLabel(span(2, 2)), '3');
});
