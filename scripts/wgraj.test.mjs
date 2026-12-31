import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { filesOf, itemsOf, lineOf } from './wgraj.mjs';

test('rekordy z pliku: lista, jeden rekord, obiekt z listami; bez kamery filmu', () => {
  const clip = { id: 'v-1', label: 'V-1', waypoints: [] };
  assert.deepEqual(itemsOf([{ ...clip, eye: { keys: [] } }]), [clip]);
  assert.deepEqual(itemsOf(clip), [clip]);
  assert.deepEqual(itemsOf({ clips: [clip], figures: [{ flyers: [] }], nazwa: 'x' }), [clip, { flyers: [] }]);
});

test('z katalogu idą tylko pliki szkiców, nie punkty ciała obok nich', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wgraj-'));
  mkdirSync(join(dir, 'a'));
  for (const f of ['a/x.clips.json', 'x.poses.json', 'manikin.keypoints.json', 'x.fits.json']) writeFileSync(join(dir, f), '[]');
  assert.deepEqual(filesOf([dir]).map((f) => basename(f)), ['x.clips.json', 'x.poses.json']);
});

test('wynik po ludzku, z numerem i powodem', () => {
  assert.equal(lineOf({ kind: 'clip', name: 'V-1', what: 'new', why: '', number: 'T44' }), 'nowe: Tor „V-1” (T44)');
  assert.equal(lineOf({ kind: 'figure', name: 'V-1', what: 'skipped', why: 'nie ma Toru „v”', number: null }), 'NIE WESZŁO: Figura „V-1”: nie ma Toru „v”');
});
