import { test } from '@playwright/test';
import { openStudio } from './helpers.js';
import { makeTrack, makeFigure } from './api.js';

/**
 * Dane do ręcznego QA A2 (T4). NIE sprząta — uruchamiane świadomie:
 *   QA_SEED=1 npx playwright test e2e/qa-seed.spec.js
 * Tory otwarte (start ≠ koniec), Figury 1-way i 2-way za liderem.
 */
test.skip(!process.env.QA_SEED, 'tylko na żądanie (QA_SEED=1)');

test('dane QA: otwarte Tory, Figury 1-way i 2-way za liderem', async ({ page }) => {
  await openStudio(page);
  const a = await makeTrack(page, 'QA tor A (otwarty)', [[-0.8, 1.5, 0], [0, 1.5, 0.8], [0.8, 1.5, 0]]);
  const b = await makeTrack(page, 'QA tor B (otwarty)', [[0.8, 1.6, 0.3], [0, 1.8, -0.6], [-0.8, 1.6, 0.3]]);
  await makeFigure(page, 'QA A 1-way', [a], { group: 'transition' });
  await makeFigure(page, 'QA B 1-way', [b], { group: 'snake', code: 'QA-S' });
  await makeFigure(page, 'QA A 2-way za liderem', [a, a], { group: 'snake', code: 'QA-S2', dts: [0, 0.8] });
  await makeFigure(page, 'QA B 2-way', [b, b], { group: 'transition', dts: [0, 0.8] });
});
