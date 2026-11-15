import test from 'node:test';
import assert from 'node:assert/strict';
import { filmPoint } from './filmPoint.js';

const film = { videoWidth: 1920, videoHeight: 1080 };

test('film wypełnia okno: klik skaluje się do pikseli filmu', () => {
  const box = { ...film, clientWidth: 960, clientHeight: 540 };
  assert.deepEqual(filmPoint({ x: 0, y: 0 }, box), { x: 0, y: 0 });
  assert.deepEqual(filmPoint({ x: 480, y: 270 }, box), { x: 960, y: 540 });
  assert.deepEqual(filmPoint({ x: 960, y: 540 }, box), { x: 1920, y: 1080 });
});

test('film poziomy w wyższym oknie: pasy nad i pod filmem', () => {
  // 1920×1080 w oknie 960×740: film ma 960×540, pasy po 100 px.
  const box = { ...film, clientWidth: 960, clientHeight: 740 };
  assert.deepEqual(filmPoint({ x: 240, y: 100 }, box), { x: 480, y: 0 });
  assert.deepEqual(filmPoint({ x: 240, y: 370 }, box), { x: 480, y: 540 });
  assert.equal(filmPoint({ x: 240, y: 99 }, box), null);
  assert.equal(filmPoint({ x: 240, y: 641 }, box), null);
});

test('film pionowy w poziomym oknie: pasy po bokach', () => {
  // Rolka 1080×1920 w oknie 1000×480: film ma 270×480, pasy po 365 px.
  const box = { videoWidth: 1080, videoHeight: 1920, clientWidth: 1000, clientHeight: 480 };
  assert.deepEqual(filmPoint({ x: 500, y: 240 }, box), { x: 540, y: 960 });
  assert.deepEqual(filmPoint({ x: 365, y: 0 }, box), { x: 0, y: 0 });
  assert.equal(filmPoint({ x: 364, y: 240 }, box), null);
  assert.equal(filmPoint({ x: 636, y: 240 }, box), null);
});

test('film bez rozmiaru (jeszcze się nie wczytał): nic', () => {
  assert.equal(filmPoint({ x: 10, y: 10 }, { videoWidth: 0, videoHeight: 0, clientWidth: 960, clientHeight: 540 }), null);
  assert.equal(filmPoint({ x: 10, y: 10 }, { ...film, clientWidth: 0, clientHeight: 0 }), null);
});
