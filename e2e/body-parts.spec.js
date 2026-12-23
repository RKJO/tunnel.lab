/** Suwaki partii ciała leżą na scenie Laboratorium, a scena się od nich nie kurczy (sesja 10). */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

const sliders = (page) => page.locator('.sliders');
const head = (page, group) => page.locator('.group__head', { hasText: new RegExp(`^${group}$`) });

test('klawiatura: wszystkie 33 suwaki, scena stoi, Escape oddaje fokus partii', async ({ page }) => {
  await openStudio(page);
  const scene = page.locator('.scene-wrap');
  const before = await scene.boundingBox();
  const names = new Set();
  for (const group of ['Ciało', 'Tors', 'Głowa i ramiona', 'Biodra i nogi']) {
    await head(page, group).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: `Suwaki: ${group}` })).toBeFocused();
    expect(await scene.boundingBox()).toEqual(before);
    for (const name of await sliders(page).locator('input[type=range]').evaluateAll((all) => all.map((i) => i.ariaLabel))) names.add(name);
    await page.keyboard.press('Escape');
    await expect(sliders(page)).toHaveCount(0);
    await expect(head(page, group)).toBeFocused();
  }
  // 33 kąty i trzy ruchy całego tułowia.
  expect(names.size).toBe(36);
});

test('suwaki zostają przy zwiniętej edycji, a znikają w innym kroku', async ({ page }) => {
  await openStudio(page);
  await head(page, 'Tors').click();
  await page.getByRole('tab', { name: 'Tor', exact: true }).click();
  await expect(sliders(page)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
  await expect(sliders(page)).toBeVisible();
  await expect(sliders(page)).not.toBeFocused();
  await page.getByRole('button', { name: 'Zwiń edycję' }).click();
  await sliders(page).locator('input').first().focus();
  await page.keyboard.press('Escape');
  await expect(sliders(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rozwiń edycję' })).toBeFocused();
});
