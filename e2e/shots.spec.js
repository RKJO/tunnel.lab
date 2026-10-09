/*
 * Zrzuty ujęć dla właściciela (sceneria: Task 5 Niebo, Task 6 hala) — nie test, narzędzie.
 * Bez SHOTS_DIR pomijany, więc w CI nic nie robi. Użycie:
 *   API_URL=http://localhost:8001 SHOTS_DIR=/tmp/zrzuty SHOTS_TAG=hala SHOTS_HALL=wood \
 *     SHOTS_SIZES=1400x900 npx playwright test e2e/shots.spec.js
 */
import { test } from '@playwright/test';
import { openStudio } from './helpers.js';

const OUT = process.env.SHOTS_DIR;
const TAG = process.env.SHOTS_TAG ?? 'shot';
const SIZES = (process.env.SHOTS_SIZES ?? '1400x900,1280x720').split(',').map((s) => s.split('x').map(Number));
const HALL = process.env.SHOTS_HALL ?? 'wood'; // wood | concrete | none; e2e startuje bez hali (playwright.config.js), więc domyślnie produktowe Deski

test('zrzuty ujęć dla właściciela', async ({ page }) => {
  test.skip(!OUT, 'tylko ręcznie, z SHOTS_DIR');
  test.setTimeout(600_000);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await openStudio(page);
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('combobox', { name: 'Hala' }).selectOption(HALL);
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
