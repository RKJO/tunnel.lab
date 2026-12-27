import test from 'node:test';
import assert from 'node:assert/strict';
import { definePose } from '../poses/schema.js';
import { readAnalysis, sameFlight, segmentsOf, spanAt, trackOf } from './videoSync.js';

const catalog = new Map(
  ['back-neutral', 'back-up'].map((id) => [id, definePose({ id, name: id, orientation: 'back', joints: { knee: { bend: 40 } } })])
);
const poseOf = (id) => catalog.get(id) ?? null;
const at = { x: 0, y: 1.6, z: 0 };
const clip = {
  id: 'tor-wideo-abc',
  waypoints: [
    { t: 0, at, poseId: 'back-neutral', tune: { joints: { left: { knee: { bend: 60 } } } } },
    { t: 0.5, at, poseId: 'back-neutral' },
    { t: 1, at, poseId: 'back-up' },
  ],
  meta: { source: { t: [7, 8.5] }, confidence: { knee_left: 0.8 } },
};

test('poseAtTimePicksLastWaypoint: czas filmu = początek odcinka + czas waypointu', () => {
  const spans = readAnalysis([clip], poseOf);
  assert.equal(spanAt(spans, 7.2).pose.joints.left.knee.bend, 60);
  assert.equal(spanAt(spans, 7.6).label, 'back-neutral');
  assert.equal(spanAt(spans, 8.4).label, 'back-up');
  assert.equal(spanAt(spans, 7.2).confidence.knee_left, 0.8);
});

test('trackOf: Tor z analizy leci od początku swojego odcinka filmu; szkice Pozycji Toru nie mają', () => {
  assert.equal(trackOf([clip]).offset, 7);
  assert.equal(trackOf(clip).clip.waypoints.length, 3);
  assert.equal(trackOf([{ id: 'back-up-wideo-abc', joints: {} }]), null);
});

test('sameFlight: ten sam odcinek tego samego filmu, także po poprawkach w edytorze', () => {
  const of = (video, from) => ({ meta: { source: { video, t: [from, from + 3] } } });
  assert.equal(sameFlight(of('lot.mp4', 7), { ...of('lot.mp4', 7), waypoints: [] }), true);
  assert.equal(sameFlight(of('lot.mp4', 7), of('lot.mp4', 20)), false);
  assert.equal(sameFlight(of('lot.mp4', 7), of('inny.mp4', 7)), false);
  // Ręczne Tory nie mają filmu: dwa takie to nie ten sam lot.
  assert.equal(sameFlight({}, {}), false);
});

test('trackOf: kamera filmu idzie obok Toru, nie w nim; szkic bez niej ma null', () => {
  const eye = { aspect: 1.778, keys: [{ t: 0, shot: 0, at: [4, 1.5, 0], turn: [0, 0, 0, 1], fov: 50 }] };
  const track = trackOf([{ ...clip, eye }]);
  assert.deepEqual(track.eye, eye);
  assert.equal(track.clip.eye, undefined);
  assert.equal(trackOf(clip).eye, null);
  assert.equal(trackOf({ ...clip, eye: { aspect: 1, keys: [] } }).eye, null);
});

test('poza odcinkami analizy nie ma pozy (przed pierwszym i po ostatnim)', () => {
  const spans = readAnalysis(clip, poseOf);
  assert.equal(spanAt(spans, 6.9), null);
  assert.equal(spanAt(spans, 9), null);
});

test('szkice Pozycji: odcinek z meta.source.t, wzorzec z etykiety', () => {
  const pose = { id: 'back-up-wideo-abc', name: 'Back Up (wideo)', orientation: 'back', body: {}, joints: {}, meta: { source: { t: [18, 29], label: 'back-up' }, confidence: {} } };
  const span = spanAt(readAnalysis([pose], poseOf), 20);
  assert.equal(span.pose.id, 'back-up-wideo-abc');
  assert.equal(span.base.id, 'back-up');
});

test('brak Pozycji wzorca w bibliotece to czytelny błąd', () => {
  assert.throws(() => readAnalysis({ ...clip, waypoints: [{ t: 0, at, poseId: 'sit-x' }] }, poseOf), /nie ma Pozycji „sit-x”/);
});

test('plik bez analizy, kilka Torów, mieszanka albo szkic bez etykiety — czytelne odmowy', () => {
  assert.throws(() => readAnalysis(null, poseOf), /nie jest analiza z draft/);
  assert.throws(() => readAnalysis([null], poseOf), /nie jest analiza z draft/);
  assert.throws(() => readAnalysis([clip, clip], poseOf), /jeden Tor/);
  const pose = { id: 'p', name: 'P', orientation: 'back', body: {}, joints: {}, meta: { source: { t: [0, 1] } } };
  assert.throws(() => readAnalysis([pose, clip], poseOf), /jeden Tor albo same Pozycje/);
  assert.throws(() => readAnalysis([pose], poseOf), /nie ma etykiety odcinka/);
});

test('segmentsOf: Tor z filmu tnie się na odcinki tam, gdzie zmienia się Pozycja, każdy od zera i ze swoimi sekundami filmu', () => {
  const longer = { ...clip, waypoints: [...clip.waypoints, { t: 1.5, at, poseId: 'back-up' }, { t: 2, at, poseId: 'back-neutral' }] };
  const pieces = segmentsOf(longer);
  assert.deepEqual(pieces.map((p) => p.waypoints.map((w) => [w.t, w.poseId])), [
    [[0, 'back-neutral'], [0.5, 'back-neutral'], [1, 'back-up']],
    [[0, 'back-up'], [0.5, 'back-up'], [1, 'back-neutral']],
    [[0, 'back-neutral']],
  ]);
  assert.deepEqual(pieces.map((p) => p.meta.source.t), [[7, 8], [8, 9], [9, 9]]);
  assert.deepEqual(pieces.map((p) => p.meta.source.labels), [['back-neutral'], ['back-up'], ['back-neutral']]);
  assert.deepEqual(pieces[0].waypoints[0].tune, clip.waypoints[0].tune, 'a waypoint keeps its own angles');
  assert.equal(new Set(pieces.map((p) => p.id)).size, 3);
});
