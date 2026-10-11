import test from 'node:test';
import assert from 'node:assert/strict';
import { azimuthCol, cloudInstances } from './clouds.js';

test('kolumna atlasu: 0 = północ (−Z), dalej przez wschód (+X), z zawinięciem', () => {
  assert.deepEqual(
    [[0, -1000], [1000, 0], [0, 1000], [-1000, 0], [-1, -1000], [700, -700]].map(([x, z]) => azimuthCol(x, z, 8)),
    [0, 2, 4, 6, 0, 1]
  );
});

test('instancje: bok kadru skaluje się z chmurą, kolejność z pliku zostaje', () => {
  const { cloud, cell } = cloudInstances({
    atlas: { cols: 8 },
    archetypes: [{ frame: 1000 }, { frame: 600 }],
    instances: [[1, 0, 2400, 9000, 0.5], [0, 3000, 2500, 0, 1.2]],
  });
  assert.deepEqual([...cloud], [0, 2400, 9000, 300, 3000, 2500, 0, 1200]);
  assert.deepEqual([...cell], [1, 4, 0, 2]);
});
