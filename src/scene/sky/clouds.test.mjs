import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { azimuthCol, cloudInstances } from './clouds.js';

test('kolumna atlasu: 0 = północ (−Z), dalej przez wschód (+X), z zawinięciem', () => {
  assert.deepEqual(
    [[0, -1000], [1000, 0], [0, 1000], [-1000, 0], [-1, -1000], [700, -700]].map(([x, z]) => azimuthCol(x, z, 8)),
    [0, 2, 4, 6, 0, 1]
  );
});

const FIELD = {
  atlas: { cols: 8 },
  archetypes: [{ frame: 1000 }, { frame: 600 }],
  near: [{ frame: 1100, at: [10, 2450, 2990] }],
  instances: [[1, 0, 2400, 9000, 0.5], [0, 0, 2500, 3000, 1.2, 0]],
};

test('instancje: bok kadru skaluje się z chmurą, kolejność z pliku zostaje', () => {
  const { cloud, cell } = cloudInstances(FIELD, false);
  assert.deepEqual([...cloud], [0, 2400, 9000, 300, 0, 2500, 3000, 1200]);
  assert.deepEqual([...cell], [1, 4, 8, 0, 4, 8]);
});

test('bliska chmura: własna tekstura za archetypami, jedna kolumna, własny kadr i środek', () => {
  const { cloud, cell } = cloudInstances(FIELD, true);
  assert.deepEqual([...cloud].slice(4), [10, 2450, 2990, 1320]);
  assert.deepEqual([...cell], [1, 4, 8, 2, 0, 1]);
});

test('spakowane pole: słoneczny dzień (few) to podzbiór pola w tej samej kolejności, z własną maską cieni', () => {
  const dir = new URL('../../../public/sky/podhale/clouds/', import.meta.url);
  const field = JSON.parse(readFileSync(new URL('field.json', dir)));
  const all = field.instances.map(String);
  const at = field.few.instances.map((p) => all.indexOf(String(p)));
  assert.ok(at.length > 0 && at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1])));
  assert.ok(existsSync(new URL(field.few.shadow, dir)));
});
