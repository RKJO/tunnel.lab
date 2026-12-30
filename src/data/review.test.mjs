import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph } from './relations.js';
import { hiddenParts, reviewState, reviewed, shownUsers } from './review.js';

const make = (published) => ({
  poses: [{ id: 'belly', published }, { id: 'back', published: true }, { id: 'lokalna', published }],
  tracks: [{ id: 'tor', published, waypoints: [{ poseId: 'belly' }, { poseId: 'back' }] }],
  figures: [{ id: 'fig', published, flyers: [{ clipId: 'tor' }] }],
  sequences: [{ id: 'sek', published, steps: [{ figure: 'fig', local: { 0: { waypoints: [{ poseId: 'lokalna' }, {}] } } }] }],
});
const graphOf = (l) => buildGraph({ tracks: l.tracks, formations: l.figures, sequences: l.sequences });
const ids = (rows) => rows.map((r) => r.record.id);

test('stan: do poprawy wygrywa z publikacją, publikacja z zatwierdzeniem', () => {
  assert.equal(reviewState({}), 'todo');
  assert.equal(reviewState({ approved: true }), 'approved');
  assert.equal(reviewState({ approved: true, published: true }), 'public');
  assert.equal(reviewState({ needsFix: true, published: true }), 'fix');
});

test('filtr: opublikowany do poprawy jest w obu grupach, szkic z własną kopią nie dubluje się', () => {
  const list = [
    { id: 'a', label: 'A', needsFix: true, published: true },
    { id: 's', label: 'S', draft: true, approved: true },
    { id: 'k', label: 'S', approved: true },
    { id: 'z', label: 'Z', draft: true, approved: true },
    { id: 'n', label: 'N' },
  ];
  const of = (state) => reviewed(list, state).map((r) => r.id);
  assert.deepEqual([of('todo'), of('fix'), of('approved'), of('public')], [['n'], ['a'], ['k', 'z'], ['a']]);
});

test('publikacja: ukryte części od Pozycji w górę, z Pozycjami kroku; widoczne pominięte', () => {
  const l = make(false);
  assert.deepEqual(ids(hiddenParts(graphOf(l), l, 'sequences', 'sek')), ['belly', 'lokalna', 'tor', 'fig']);
  assert.deepEqual(ids(hiddenParts(graphOf(l), l, 'tracks', 'tor')), ['belly']);
  assert.deepEqual(hiddenParts(graphOf(l), l, 'poses', 'belly'), []);
});

test('ukrycie: znika wszystko, co z rekordu korzysta i jest widoczne', () => {
  const l = make(true);
  assert.deepEqual(ids(shownUsers(graphOf(l), l, 'poses', 'belly')), ['tor', 'fig', 'sek']);
  l.figures[0].published = false;
  assert.deepEqual(ids(shownUsers(graphOf(l), l, 'poses', 'belly')), ['tor']);
  assert.deepEqual(shownUsers(graphOf(l), l, 'sequences', 'sek'), []);
});
