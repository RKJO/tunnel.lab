import test from 'node:test';
import assert from 'node:assert/strict';
import { dragModeFor } from './pathDrag.js';

test('z góry waypoint idzie po płaszczyźnie, z przodu i z boku tylko wysokość', () => {
  assert.equal(dragModeFor('top'), 'plane');
  assert.equal(dragModeFor('front'), 'vertical');
  assert.equal(dragModeFor('side'), 'vertical');
});

test('Swobodna i ujęcia sędziowskie tylko zaznaczają waypoint', () => {
  for (const v of ['free', 'sideline', 'centreline', undefined]) assert.equal(dragModeFor(v), null, String(v));
});
