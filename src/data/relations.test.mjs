import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, related, usedBy, madeOf, aliveFilter, visibleRows, startPose } from './relations.js';

const wp = (...poses) => poses.map((poseId) => ({ poseId }));
const lib = {
  tracks: [
    { id: 'belly-kwadrat', waypoints: wp('belly', null, 'belly') },
    { id: 'layout', waypoints: wp('belly', 'front-layout', 'back') },
    { id: 'hd-carve', waypoints: wp('head-down') },
    { id: 'belly-wolny', waypoints: wp('belly') },
  ],
  formations: [
    { id: 'kwadrat-solo', flyers: [{ clipId: 'belly-kwadrat' }] },
    { id: 's1', flyers: [{ clipId: 'hd-carve' }, { clipId: 'hd-carve' }] },
    { id: 'layout-fig', flyers: [{ clipId: 'layout' }] },
    { id: 'sierota', flyers: [{ clipId: 'usuniety-tor' }] },
  ],
  sequences: [
    { id: 'rozgrzewka', steps: [{ figure: 'kwadrat-solo' }, { figure: 'layout-fig' }, { figure: 'kwadrat-solo' }] },
    { id: 'speed', steps: [{ figure: 's1' }] },
  ],
};
const g = buildGraph(lib);
const ids = (set) => [...set].sort();

test('Pozycja → Tory z nią (tylko jawne poseId waypointów)', () => {
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'tracks')), ['belly-kwadrat', 'belly-wolny', 'layout']);
});

test('przechodnio w górę przez trzy poziomy', () => {
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'figures')), ['kwadrat-solo', 'layout-fig']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'sequences')), ['rozgrzewka']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'head-down' }, 'sequences')), ['speed']);
});

test('przechodnio w dół: Sekwencja → Pozycje', () => {
  assert.deepEqual(ids(related(g, { level: 'sequences', id: 'rozgrzewka' }, 'poses')), ['back', 'belly', 'front-layout']);
});

test('wiele-do-wielu: Tor z trzema Pozycjami jest pod każdą z nich', () => {
  for (const pose of ['belly', 'front-layout', 'back']) {
    assert.ok(related(g, { level: 'poses', id: pose }, 'tracks').has('layout'), pose);
  }
});

test('ten sam poziom nie filtruje', () => {
  assert.equal(related(g, { level: 'tracks', id: 'layout' }, 'tracks'), null);
});

test('liczniki: duplikaty raz, nieużyty to zero, na brzegach zero', () => {
  assert.equal(madeOf(g, 'figures', 's1'), 1); // dwaj flyerzy na tym samym Torze
  assert.equal(usedBy(g, 'tracks', 'hd-carve'), 1);
  assert.equal(usedBy(g, 'figures', 'kwadrat-solo'), 1); // dwa kroki tej samej Sekwencji
  assert.equal(usedBy(g, 'tracks', 'belly-wolny'), 0);
  assert.equal(usedBy(g, 'sequences', 'speed'), 0); // nad Sekwencją nic nie ma
  assert.equal(madeOf(g, 'poses', 'belly'), 0); // pod Pozycją nic nie ma
});

test('osierocony slug nie wywraca grafu', () => {
  assert.deepEqual(ids(related(g, { level: 'figures', id: 'sierota' }, 'poses')), []);
  assert.deepEqual(ids(related(g, { level: 'tracks', id: 'usuniety-tor' }, 'figures')), ['sierota']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'nie-ma-takiej' }, 'sequences')), []);
});

test('puste listy', () => {
  assert.deepEqual(ids(related(buildGraph({}), { level: 'poses', id: 'belly' }, 'sequences')), []);
});

test('aliveFilter: filtr na usunięty rekord znika (R5)', () => {
  const lists = { poses: [{ id: 'belly' }], tracks: [], figures: [], sequences: [] };
  assert.deepEqual(aliveFilter({ level: 'poses', id: 'belly' }, lists), { level: 'poses', id: 'belly' });
  assert.equal(aliveFilter({ level: 'poses', id: 'usunieta' }, lists), null);
  assert.equal(aliveFilter(null, lists), null);
});

test('visibleRows: liczba to pokazane wiersze, nie rozmiar zbioru id (osierocony slug)', () => {
  const tracks = [{ id: 'a' }, { id: 'b' }];
  // Figura wskazuje „a" i usunięty „x": zbiór ma 2 id, ale wiersz jest jeden.
  assert.deepEqual(visibleRows(tracks, new Set(['a', 'x'])), [{ id: 'a' }]);
  assert.equal(visibleRows(tracks, null), tracks);
});

test('startPose: pierwsze jawne poseId Toru, bez niego null', () => {
  assert.equal(startPose({ waypoints: [{ t: 0 }, { t: 1, poseId: 'back' }, { t: 2, poseId: 'belly' }] }), 'back');
  assert.equal(startPose({ waypoints: [{ t: 0 }] }), null);
  assert.equal(startPose(undefined), null);
});
