import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS, followLeader, offLeaderFlyers, defineFormation, formationToJSON, trackStates } from './formation.js';

const duo = {
  id: 'duo',
  count: 2,
  flyers: [
    { clipId: 'a', offset: { x: 0, z: 0 } },
    { clipId: 'a', offset: { x: 0, z: 0 }, dt: 0.8 },
  ],
};

test('etykiety grup po polsku dla każdej grupy', () => {
  assert.deepEqual(Object.keys(FIGURE_GROUP_LABELS).sort(), [...FIGURE_GROUPS].sort());
  assert.equal(FIGURE_GROUP_LABELS.transition, 'Przejście');
});

test('Za liderem: Tor, pozycja i miejsce lidera, opóźnienia 0, Δ, 2Δ, 3Δ', () => {
  const A = { waypoints: [] };
  const B = { waypoints: [] };
  const fl = [
    { clip: A, poseId: 'p', offset: { x: 0.3, z: 0 }, dt: 0.2 },
    { clip: B, poseId: 'q', offset: { x: -0.4, z: 0 }, dt: 0 },
    { clip: B, poseId: 'q', offset: { x: 0, z: 0.4 }, dt: 0 },
    { clip: B, poseId: 'q', offset: { x: 0, z: -0.4 }, dt: 0 },
  ];
  const out = followLeader(fl, 0.8);
  assert.ok(out.every((f) => f.clip === A && f.poseId === 'p' && f.offset.x === 0.3 && f.offset.z === 0));
  assert.deepEqual(out.map((f) => f.dt), [0, 0.8, 1.6, 2.4]);
  assert.notEqual(out[1].offset, fl[0].offset); // kopia, nie wspólny obiekt
});

test('nie leci torem lidera: ten sam Tor, inne dt I inne miejsce', () => {
  const A = { waypoints: [] };
  const lead = { clip: A, offset: { x: 0, z: 0 }, dt: 0 };
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0.6, z: 0 }, dt: 0.8 }]), [1]);
  // Kontrole negatywne: to samo miejsce albo ten sam czas — leci torem lidera; inny Tor — nie dotyczy.
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0, z: 0 }, dt: 0.8 }]), []);
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0.6, z: 0 }, dt: 0 }]), []);
  assert.deepEqual(offLeaderFlyers([lead, { clip: { waypoints: [] }, offset: { x: 0.6, z: 0 }, dt: 0.8 }]), []);
  // Ten sam zapisany Tor rozpoznany po id, gdy obiekty klipów są różne (wczytane osobno).
  assert.deepEqual(
    offLeaderFlyers([lead, { clip: { waypoints: [] }, offset: { x: 0.6, z: 0 }, dt: 0.8 }], ['s1', 's1']),
    [1]
  );
});

test('stara formacja dostaje grupę free, pusty kod i dt 0', () => {
  const f = defineFormation(duo);
  assert.equal(f.group, 'free');
  assert.equal(f.code, '');
  assert.deepEqual(f.flyers.map((s) => s.dt), [0, 0.8]);
});

test('ujemne dt i nieznana grupa są odrzucone', () => {
  const bad = { ...duo, flyers: [duo.flyers[0], { ...duo.flyers[1], dt: -1 }] };
  assert.throws(() => defineFormation(bad), /dt/);
  assert.throws(() => defineFormation({ ...duo, group: 'layout' }), /layout/);
});

test('zapis niesie group, code i dt', () => {
  const json = formationToJSON(defineFormation({ ...duo, group: 'snake', code: 'S-1' }));
  assert.equal(json.group, 'snake');
  assert.equal(json.code, 'S-1');
  assert.equal(json.flyers[1].dt, 0.8);
});

test('zapis przenosi meta (pochodzenie z filmu), bez meta nie dokłada klucza', () => {
  const meta = { source: { video: 'lot.mp4', t: [1, 4] } };
  assert.deepEqual(formationToJSON(defineFormation({ ...duo, meta })).meta, meta);
  assert.equal('meta' in formationToJSON(defineFormation(duo)), false);
});

test('trackStates: zapisany, ruszony od startu, slot bez odniesienia', () => {
  const a = { clip: { id: 'a' } };
  const b = { clip: { id: 'b' } };
  // P#1 wczytany i nietknięty; P#2 ruszony od toru startowego (inny obiekt).
  assert.deepEqual(trackStates([a, b], ['tor-a', null], [a.clip], [undefined, { id: 'start' }]), [
    { id: 'tor-a', dirty: false },
    { id: null, dirty: true },
  ]);
  // Nowy slot przed efektem, który ustawia odniesienie: czysty, nie „zmiany niezapisane".
  assert.deepEqual(trackStates([a, b], [], [], []), [
    { id: null, dirty: false },
    { id: null, dirty: false },
  ]);
});

test('lista grup = enum w schema/formation.schema.json', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schema/formation.schema.json', import.meta.url)));
  assert.deepEqual(schema.properties.group.enum, FIGURE_GROUPS);
});
