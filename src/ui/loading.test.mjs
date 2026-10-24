import test from 'node:test';
import assert from 'node:assert/strict';
import { nextProgress, nextEpisode, onSceneryChange, sceneReady } from './loading.js';

test('pasek nie cofa się, nie wychodzi poza 100 i znosi wartości spoza skali', () => {
  assert.equal(nextProgress(0, 40), 40);
  assert.equal(nextProgress(40, 10), 40); // nowa partia plików zaczyna od zera
  assert.equal(nextProgress(40, 250), 100);
  assert.equal(nextProgress(40, NaN), 40);
  assert.equal(nextProgress(40, Infinity), 40);
});

test('gotowość: sceneria, model każdego flyera i rekord z linku', () => {
  const ok = { sceneryDone: true, flyers: 2, shown: ['a', 'b'], linkPending: false };
  assert.equal(sceneReady(ok), true);
  assert.equal(sceneReady({ ...ok, sceneryDone: false }), false); // Niebo jeszcze się wczytuje
  assert.equal(sceneReady({ ...ok, linkPending: true }), false); // rekord z linku jeszcze nie zastosowany
  assert.equal(sceneReady({ ...ok, shown: ['a'] }), false); // drugi flyer ma jeszcze protezę
  assert.equal(sceneReady({ ...ok, shown: [undefined, 'b'] }), false); // dziura w tablicy też
  assert.equal(sceneReady({ ...ok, shown: ['a', 'b', 'c'] }), true); // wpis po zmniejszonej formacji nie przeszkadza
  assert.equal(sceneReady({ ...ok, flyers: 1, shown: [] }), false);
});

test('epizody: pierwszy to start strony, kolejny zaczyna się, gdy kompletna scena przestaje taka być', () => {
  const start = { complete: false, episode: 0 };
  assert.equal(nextEpisode(start, false), start); // ta sama wartość = ten sam obiekt, React nie renderuje
  const done = nextEpisode(start, true);
  assert.deepEqual(done, { complete: true, episode: 0 });
  assert.deepEqual(nextEpisode(done, false), { complete: false, episode: 1 });
  assert.deepEqual(nextEpisode(nextEpisode(done, false), true), { complete: true, episode: 1 });
});

test('zmiana scenerii: wejście w Niebo zaczyna epizod od razu, powrót do Tunelu niczego nie zmienia', () => {
  const done = { complete: true, episode: 0, kind: 'tunnel' };
  assert.deepEqual(onSceneryChange(done, 'sky'), { complete: false, episode: 1, kind: 'sky' });
  const skyDone = { complete: true, episode: 1, kind: 'sky' };
  assert.deepEqual(onSceneryChange(skyDone, 'tunnel'), { complete: true, episode: 1, kind: 'tunnel' });
  // Niebo wczytuje się, a widz wraca do Tunelu: epizod trwa, bez nowego
  const loading = { complete: false, episode: 1, kind: 'sky' };
  assert.deepEqual(onSceneryChange(loading, 'tunnel'), { complete: false, episode: 1, kind: 'tunnel' });
  // Raport `Scene` zachowuje rodzaj scenerii
  assert.deepEqual(nextEpisode(loading, true), { complete: true, episode: 1, kind: 'sky' });
});
