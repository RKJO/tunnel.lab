/*
 * Zakładka „Wideo" (analiza wideo, Task 5b): szkic z `tools/pose-from-video/draft.mjs` obok suwaków.
 * Bez filmu — cudzych nagrań nie ma w repo, a lista różnic i przyjęcie zależą tylko od analizy
 * (czas filmu 0 s trafia w odcinek, który się od zera zaczyna).
 */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

const analysis = {
  id: 'tor-wideo-e2e',
  waypoints: [
    {
      t: 0,
      at: { x: 0, y: 1.5, z: 0 },
      poseId: 'back-neutral',
      tune: { joints: { left: { knee: { bend: 120 } }, right: { elbow: { bend: 10 } } } },
    },
  ],
  meta: { source: { t: [0, 10] }, confidence: { knee_left: 0.9, elbow_right: 0.2 } },
};

test('szkic z filmu: pewne kąty idą do suwaków jednym krokiem cofnięcia, niepewne zostają', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="application/json"]').setInputFiles({
    name: 'tor-wideo-e2e.clips.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([analysis])),
  });

  const row = (label) => page.locator('.diff__row:not(.diff__head)', { hasText: label });
  await expect(page.getByRole('status').filter({ hasText: 'Wzorzec: Neutral Back' })).toBeVisible();
  await expect(row('Kolana').getByRole('checkbox')).toBeChecked();
  // Kontrola negatywna: pewność 0,2 — wiersz jest, ale odznaczony i nie pójdzie do suwaków.
  await expect(row('Łokcie').getByRole('checkbox')).not.toBeChecked();

  await page.getByRole('button', { name: 'Przyjmij do suwaków' }).click();
  await expect(row('Kolana')).toHaveCount(0);
  await expect(row('Łokcie')).toHaveCount(1);

  // Drugie przyjęcie zaraz po pierwszym to osobny krok cofnięcia, nie sklejony z poprzednim.
  await row('Łokcie').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Przyjmij do suwaków' }).click();
  await expect(row('Łokcie')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(row('Łokcie')).toHaveCount(1);
  await expect(row('Kolana')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(row('Kolana')).toHaveCount(1);
});

test('plik, który nie jest analizą, daje czytelny komunikat zamiast listy', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="application/json"]').setInputFiles({
    name: 'zly.json',
    mimeType: 'application/json',
    buffer: Buffer.from('nie json'),
  });
  await expect(page.getByRole('alert')).toHaveText('To nie jest plik JSON z draft.mjs.');
  await expect(page.locator('.diff')).toHaveCount(0);
});
