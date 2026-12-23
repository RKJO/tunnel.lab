import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POSES } from '../poses/index.js';
import { silhouette } from './silhouette.js';

const byId = (id) => POSES.find((p) => p.id === id);
const ratio = ({ box }) => (box[2] - box[0]) / (box[3] - box[1]);

test('sylwetka: belly leży, stand stoi, każda Pozycja katalogu ma rysunek bez NaN', () => {
  assert.ok(ratio(silhouette(byId('belly-neutral'))) > 1.2);
  assert.ok(ratio(silhouette(byId('head-up-stand'))) < 0.6);
  for (const p of POSES) assert.ok(silhouette(p).shapes.every((s) => s.d.length > 20 && !s.d.includes('NaN')), p.id);
});

test('sylwetka: liczona raz na Pozycję, a głowa w dole jest pod nogami', () => {
  const down = byId('head-down-neutral');
  assert.equal(silhouette(down), silhouette(down));
  const visorY = Number(silhouette(down).shapes.find((s) => s.visor).d.match(/ (-?[\d.]+)/)[1]);
  const [, top, , bottom] = silhouette(down).box;
  assert.ok(visorY > (top + bottom) / 2);
});
