/*
 * Eksport wideo (spec 2026-10-02-eksport-wideo-design.md): podgląd kadru, powrót sceny po
 * zamknięciu, telefon bez eksportu. Render i plik — `eksport wideo — render` niżej (Task 4).
 */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

/** Bufor płótna sceny i jego rozmiar w CSS — podgląd kadru zmienia pierwsze, nigdy drugie. */
const canvasOf = (page) =>
  page
    .locator('.scene-wrap canvas')
    .evaluate((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
const bufferSize = async (page) => {
  const c = await canvasOf(page);
  return `${c.w}x${c.h}`;
};
/** Po zamknięciu bufor znów odpowiada elementowi (Playwright: DPR 1; ±1 px na zaokrąglenie R3F). */
const restored = async (page) => {
  const c = await canvasOf(page);
  return Math.abs(c.w - c.cw) <= 1 && Math.abs(c.h - c.ch) <= 1;
};

test.describe('eksport wideo — podgląd kadru', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('jeden waypoint: przycisk nieaktywny; drugi waypoint go włącza', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Eksport wideo' });
    await expect(button).toBeDisabled();
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await expect(button).toBeEnabled();
  });

  test('otwarte okno: bufor płótna w rozmiarze filmu, także po zmianie okna; Zamknij przywraca scenę', async ({ page }) => {
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await expect(dialog.getByRole('radio', { name: /Pion/ })).toBeChecked();
    await expect.poll(() => bufferSize(page)).toBe('1080x1920');

    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await expect.poll(() => bufferSize(page)).toBe('1920x1080');

    // Review Focus: R3F przy zmianie okna ustawia płótno po swojemu — kadr filmu ma wrócić.
    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(() => bufferSize(page)).toBe('1920x1080');

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => restored(page)).toBe(true);
  });
});

test.describe('eksport wideo — telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('listwa Kamera bez przycisku eksportu (D12)', async ({ page }) => {
    await openStudio(page);
    await expect(page.getByRole('radiogroup', { name: 'Ujęcia kamery' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Eksport wideo' })).toBeHidden();
  });
});
