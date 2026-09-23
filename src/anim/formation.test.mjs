import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defineFormation, formationToJSON, FIGURE_GROUPS } from './formation.js';

const duo = {
  id: 'duo',
  count: 2,
  flyers: [
    { clipId: 'a', offset: { x: 0, z: 0 } },
    { clipId: 'a', offset: { x: 0, z: 0 }, dt: 0.8 },
  ],
};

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

test('lista grup = enum w schema/formation.schema.json', () => {
  const schema = JSON.parse(readFileSync(new URL('../../schema/formation.schema.json', import.meta.url)));
  assert.deepEqual(schema.properties.group.enum, FIGURE_GROUPS);
});
