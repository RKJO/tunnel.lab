import test from 'node:test';
import assert from 'node:assert/strict';
import { viewerAvatar } from './avatars.js';

const tunnel = { kind: 'tunnel', hall: 'wood' };

test('publiczny player: w tunelu Czarny, Czerwony albo Manekin, reszta wraca do Czarnego', () => {
  assert.equal(viewerAvatar('tunnel-red', tunnel), 'tunnel-red');
  assert.equal(viewerAvatar('mannequin', tunnel), 'mannequin');
  assert.equal(viewerAvatar('skydiver-f', tunnel), 'tunnel-black');
});

test('publiczny player: na niebie zawsze Skydiver', () => {
  assert.equal(viewerAvatar('tunnel-red', { kind: 'sky' }), 'skydiver');
});
