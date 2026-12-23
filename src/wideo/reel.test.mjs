/** Układ rolki 9:16: gdzie leży film, a gdzie awatar; klatka po klatce to samo miejsce dla obu warstw. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { REEL, drawReel, reelBoxes } from './reel.js';

const inside = ({ x, y, w, h }) => x >= 0 && y >= 0 && x + w <= REEL.width + 1 && y + h <= REEL.height + 1;

test('reelBoxes: linia i nałożone kładą awatara dokładnie na filmie, pionowy film wypełnia rolkę', () => {
  for (const mode of ['line', 'over']) {
    const { film, avatar } = reelBoxes(mode, 9 / 16);
    assert.deepEqual(film, { x: 0, y: 0, w: 1080, h: 1920 });
    assert.deepEqual(avatar, film);
  }
  assert.deepEqual(reelBoxes('line', 16 / 9).film, { x: 0, y: 656, w: 1080, h: 608 });
});

test('reelBoxes: obok — pionowy film ma awatara po prawej, poziomy pod spodem, nic nie wystaje', () => {
  const tall = reelBoxes('side', 9 / 16);
  assert.deepEqual([tall.avatar.x - tall.film.x, tall.avatar.y - tall.film.y], [tall.film.w, 0]);
  assert.equal(tall.film.y + tall.film.h, 1380, 'podpis pod filmem, nie na jego krawędzi');
  const wide = reelBoxes('side', 16 / 9);
  assert.deepEqual([wide.avatar.x - wide.film.x, wide.avatar.y - wide.film.y], [0, wide.film.h]);
  for (const box of [tall.film, tall.avatar, wide.film, wide.avatar]) assert.ok(inside(box), JSON.stringify(box));
});

test('drawReel: linia odcina awatara tam, gdzie stoi na ekranie; podpis i znak Made4 są na klatce', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, name) => (...args) => {
      calls.push([name, ...args]);
      return name === 'measureText' ? { width: 100 } : { addColorStop() {} };
    },
    set: () => true,
  });
  drawReel(ctx, { film: 'F', avatar: 'A', mode: 'line', cut: 25, caption: 'Belly', boxes: reelBoxes('line', 9 / 16), colors: {} });
  assert.deepEqual(calls.find(([n]) => n === 'rect'), ['rect', 270, 0, 1080, 1920]);
  assert.deepEqual(calls.filter(([n]) => n === 'drawImage').map((c) => c[1]), ['F', 'A']);
  assert.deepEqual(calls.filter(([n]) => n === 'fillText').map((c) => c[1]), ['Belly', 'Made', '4']);
});
