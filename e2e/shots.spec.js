/*
 * Zrzuty ujęć dla właściciela (sceneria: Task 5 Niebo, Task 6 hala; awatary) — nie test, narzędzie.
 * Bez SHOTS_DIR pomijany, więc w CI nic nie robi. Użycie:
 *   API_URL=http://localhost:8001 SHOTS_DIR=/tmp/zrzuty SHOTS_TAG=hala SHOTS_HALL=wood \
 *     SHOTS_SIZES=1400x900 npx playwright test e2e/shots.spec.js
 * Formacja z różnymi modelami (awatary, 2026-10-09):
 *   SHOTS_COUNT=4 SHOTS_AVATARS=tunnel-black,tunnel-red,skydiver,mannequin  (klucze z src/scene/avatars.js)
 */
import { test } from '@playwright/test';
import { openStudio } from './helpers.js';

const OUT = process.env.SHOTS_DIR;
const TAG = process.env.SHOTS_TAG ?? 'shot';
const SIZES = (process.env.SHOTS_SIZES ?? '1400x900,1280x720').split(',').map((s) => s.split('x').map(Number));
const HALL = process.env.SHOTS_HALL ?? 'wood'; // wood | concrete | none; e2e startuje bez hali (playwright.config.js), więc domyślnie produktowe Deski
const COUNT = Number(process.env.SHOTS_COUNT ?? 1); // liczba flyerów w szyku (1–4)
const AVATARS = process.env.SHOTS_AVATARS; // np. tunnel-black,skydiver — model per flyer, bez UI (localStorage tunnel.avatars)

test('zrzuty ujęć dla właściciela', async ({ page }) => {
  test.skip(!OUT, 'tylko ręcznie, z SHOTS_DIR');
  test.setTimeout(600_000);
  if (AVATARS) {
    await page.addInitScript((list) => localStorage.setItem('tunnel.avatars', JSON.stringify(list)), AVATARS.split(','));
  }
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await openStudio(page);
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('button', { name: /^Sceneria/ }).click();
    const halls = { wood: 'Deski', concrete: 'Beton', none: 'Bez hali' };
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: halls[HALL], exact: true }).click();
    if (COUNT > 1) {
      const bar = page.locator('.trackbar');
      await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
      await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: String(COUNT), exact: true }).click();
    }
    if (process.env.SHOTS_NOSHELL) {
      // Komora bez szyby (Warstwy → Szyba): dyfuzor nad szybą ma zniknąć razem z nią.
      await page.getByRole('button', { name: /Warstwy/ }).click();
      await page.getByRole('button', { name: 'Szyba' }).click();
    }
    for (const view of ['Swobodna', 'Przód', 'Bok', 'Góra']) {
      await page.getByRole('radio', { name: view }).click();
      await page.waitForTimeout(1200);
      await page.locator('.scene-wrap').screenshot({ path: `${OUT}/${TAG}-${width}x${height}-${view}.png` });
    }
  }
});
