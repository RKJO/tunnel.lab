import test from 'node:test';
import assert from 'node:assert/strict';
import { saveFilmFlight } from './filmSave.js';

const at = { x: 0, y: 1.6, z: 0 };
const clip = {
  id: 'tor-wideo',
  waypoints: [
    { t: 0, at, poseId: 'back-neutral' },
    { t: 1, at, poseId: 'back-up' },
    { t: 2, at, poseId: 'back-up' },
  ],
};

function fakeSavers({ failAt = Infinity } = {}) {
  const calls = [];
  const save = (kind) => async (args) => {
    if (calls.length === failAt) throw new Error('HTTP 500');
    calls.push({ kind, ...args });
    return `${kind}-${calls.length}`;
  };
  return { calls, saveTrack: save('track'), saveFormation: save('figure'), saveSequence: save('sequence') };
}

test('track: one Track save', async () => {
  const s = fakeSavers();
  const { text, saved } = await saveFilmFlight('track', clip, 'Lot', s);
  assert.deepEqual(s.calls.map((c) => [c.kind, c.name]), [['track', 'Lot']]);
  assert.equal(text, 'Zapisano Tor „Lot”.');
  assert.deepEqual(saved, [{ kind: 'track', id: 'track-1', label: 'Lot' }]);
});

test('figure: the Track first, then a one-flyer Figure on it, with meta', async () => {
  const s = fakeSavers();
  await saveFilmFlight('figure', clip, 'Lot', { ...s, meta: { film: 'x' } });
  assert.deepEqual(s.calls.map((c) => c.kind), ['track', 'figure']);
  assert.equal(s.calls[1].count, 1);
  assert.equal(s.calls[1].flyers[0].clipId, 'track-1');
  assert.deepEqual(s.calls[1].meta, { film: 'x' });
});

test('sequence: a Track and a Figure per segment in film order, then the Sequence', async () => {
  const s = fakeSavers();
  const { text } = await saveFilmFlight('sequence', clip, 'Lot', { ...s, poseName: (id) => id.toUpperCase() });
  assert.deepEqual(s.calls.map((c) => [c.kind, c.name]), [
    ['track', 'Lot · 1. BACK-NEUTRAL'],
    ['figure', 'Lot · 1. BACK-NEUTRAL'],
    ['track', 'Lot · 2. BACK-UP'],
    ['figure', 'Lot · 2. BACK-UP'],
    ['sequence', 'Lot'],
  ]);
  assert.deepEqual(s.calls[4].steps, [{ figure: 'figure-2' }, { figure: 'figure-4' }]);
  assert.equal(text, 'Zapisano Sekwencję „Lot”: 2 kroki, każdy z Figurą i Torem.');
});

test('a failed second save stops and reports what went up', async () => {
  const s = fakeSavers({ failAt: 1 });
  const err = await saveFilmFlight('figure', clip, 'Lot', s).catch((e) => e);
  assert.equal(err.message, 'HTTP 500');
  assert.deepEqual(err.saved, [{ kind: 'track', id: 'track-1', label: 'Lot' }]);
});
