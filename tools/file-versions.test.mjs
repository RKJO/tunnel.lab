import test from 'node:test';
import assert from 'node:assert/strict';
import { fileVersions } from './file-versions.mjs';

test('każdy plik samolotu, sal i modeli ma skrót, a różne pliki różne skróty', () => {
  const v = fileVersions();
  for (const f of ['samolot/burty.webp', 'samolot/skyvan.glb', 'hala/hala.glb', 'models/flyer-skydiver.glb']) assert.match(v[f] ?? '', /^[0-9a-f]{8}$/, f);
  assert.notEqual(v['samolot/burty.webp'], v['samolot/platy.webp']);
});
