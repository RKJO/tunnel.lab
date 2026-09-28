import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictMessage } from './conflicts.js';

const sequences = [{ id: 'moja', label: 'Speed D2W', mine: true }, { id: 'cudza', label: 'X', mine: false }];

test('Figura w Sekwencjach: nazwy własnych, liczba cudzych', () => {
  assert.equal(
    conflictMessage('figure-delete', { sequences: ['moja', 'cudza', 'ukryta'] }, { sequences }),
    'Nie można usunąć — Figura jest w Sekwencjach „Speed D2W" i w 2 cudzych Sekwencjach. Usuń najpierw jej kroki.'
  );
  assert.equal(
    conflictMessage('figure-delete', { sequences: ['cudza'] }, { sequences }),
    'Nie można usunąć — Figura jest w 1 cudzej Sekwencji. Usuń najpierw jej kroki.'
  );
});

test('zmiana liczby flyerów używanej Figury', () => {
  assert.match(
    conflictMessage('figure-count', { sequences: ['moja'] }, { sequences }),
    /^Nie zapisano — Figura jest w Sekwencjach „Speed D2W"\. Zmiana liczby flyerów/
  );
});

test('Tor w Figurach, pozycja w torach i w lokalnych wersjach kroków', () => {
  const formations = [{ id: 's1', label: 'S-1', mine: true }];
  assert.equal(conflictMessage('track-delete', { formations: ['s1'] }, { formations }), 'Nie można usunąć — Tor jest w Figurach: „S-1".');
  const tracks = [{ id: 'carving', label: 'Carving', mine: true }];
  assert.equal(
    conflictMessage('pose-delete', { clips: ['carving'], sequences: [] }, { tracks, sequences }),
    'Nie można usunąć — pozycja jest użyta w torach: „Carving".'
  );
  assert.equal(
    conflictMessage('pose-delete', { clips: [], sequences: ['moja'] }, { tracks, sequences }),
    'Nie można usunąć — pozycja jest użyta w lokalnych wersjach kroków: w Sekwencjach „Speed D2W".'
  );
});

test('Pozycja zablokowana w adminie', () => {
  assert.equal(conflictMessage('pose-delete', { locked: true }), 'Nie można usunąć — Pozycja jest zablokowana przez admina.');
});

test('druga kopia tego samego rekordu', () => {
  const records = [{ id: 'kopia-s1', label: 'S-1 (kopia)', mine: true }];
  assert.equal(conflictMessage('copy', { slug: 'kopia-s1' }, { records }), 'Masz już kopię „S-1 (kopia)" — edytuj ją zamiast robić drugą.');
});
