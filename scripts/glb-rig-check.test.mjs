/**
 * Pilnuje, żeby glb-rig-check.mjs dalej uznawał model z repo za zgodny
 * z retarget.js — jeśli ktoś zmieni nazwy kości w `retarget.js` albo podmieni
 * `public/models/flyer-tunnel-black.glb` na model z innym układem, ten test to pokaże
 * wcześniej niż przeglądarka.
 */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

test('model z repo przechodzi glb-rig-check (kości, hierarchia, poza zerowa)', () => {
  const run = spawnSync(process.execPath, [path.join(HERE, 'glb-rig-check.mjs')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /KOŚCI: 25\/25/);
  assert.match(run.stdout, /błąd kierunku kończyny 0,0°/);
});

test('plik bez rigu kończy się kodem 1', () => {
  // package.json nie jest GLB — skrypt ma zgłosić błąd, nie przejść po cichu.
  const run = spawnSync(process.execPath, [path.join(HERE, 'glb-rig-check.mjs'), path.join(HERE, '..', 'package.json')], {
    encoding: 'utf8',
  });
  assert.notEqual(run.status, 0);
});
