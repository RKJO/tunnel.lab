import test from 'node:test';
import assert from 'node:assert/strict';
import { noteLine, notesOf, sayTime } from './notes.js';

test('moment lotu: dziesiąte sekundy, zaokrąglenie przechodzi na minutę', () => {
  assert.deepEqual([0, 3.2, 63.24, 59.97, -0.01].map(sayTime), ['0:00,0', '0:03,2', '1:03,2', '1:00,0', '0:00,0']);
});

test('uwagi rekordu: otwarte przed załatwionymi, według momentu', () => {
  const n = (id, t, done, slug = 'a') => ({ id, kind: 'clips', slug, t, done });
  const list = [n(1, 5, null), n(2, 1, '2026-12-31'), n(3, 2, null), n(4, 0, null, 'b'), n(5, null, null)];
  assert.deepEqual(notesOf(list, 'clips', 'a').map((x) => x.id), [5, 3, 1, 2]);
});

test('linia do rozmowy niesie numer uwagi, rekord i moment', () => {
  const note = { id: 12, number: 'T57', kind: 'clips', name: 'Snake', t: 3.2, view: 'Centreline', text: 'nogi za nisko' };
  assert.equal(noteLine(note), '#12 T57 Tor „Snake” 0:03,2 (Centreline): nogi za nisko');
  assert.equal(noteLine({ ...note, kind: 'poses', number: 'P3', t: null, view: '' }), '#12 P3 Pozycja „Snake”: nogi za nisko');
});
