/*
 * Eksport wideo (spec 2026-10-02-eksport-wideo-design.md): podgląd kadru, powrót sceny po
 * zamknięciu, telefon bez eksportu. Render i plik — `eksport wideo — render` niżej (Task 4).
 */
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { openStudio, openView } from './helpers.js';

/** Bufor płótna sceny i jego rozmiar w CSS — podgląd kadru zmienia pierwsze, nigdy drugie. */
const canvasOf = (page) =>
  page
    .locator('.scene-canvas canvas')
    .evaluate((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
const bufferSize = async (page) => {
  const c = await canvasOf(page);
  return `${c.w}x${c.h}`;
};
/** Po zamknięciu bufor znów odpowiada elementowi (Playwright: DPR 1, w lekkim trybie 0,5; ±1 px na zaokrąglenie R3F). */
/*
 * Odczyt płótna czeka na wolny wątek główny, a przy buforze 1080×1920 na programowym WebGL jedna
 * klatka trwa sekundy (na runnerze CI 2 vCPU więcej) — domyślne 5 s `expect.poll` liczy się na
 * JEDEN odczyt predykatu i padało z „Timeout exceeded while waiting on the predicate” (CI po #17).
 */
const SLOW_POLL = { timeout: 30_000 };
const restored = async (page) => {
  const c = await canvasOf(page);
  const dpr = await page.evaluate(() => (localStorage.getItem('tunnel.render') === 'lite' ? 0.5 : 1));
  return Math.abs(c.w - c.cw * dpr) <= 1 && Math.abs(c.h - c.ch * dpr) <= 1;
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
    await expect.poll(() => bufferSize(page), SLOW_POLL).toBe('1080x1920');

    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await expect.poll(() => bufferSize(page), SLOW_POLL).toBe('1920x1080');

    // Review Focus: R3F przy zmianie okna ustawia płótno po swojemu — kadr filmu ma wrócić.
    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(() => bufferSize(page), SLOW_POLL).toBe('1920x1080');

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => restored(page), SLOW_POLL).toBe(true);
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

test.describe('eksport wideo — render', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('render 16:9 w trakcie odtwarzania daje MP4 z H.264; skróty zablokowane; potem pauza', async ({ page }) => {
    // Render 1920×1080 na programowym WebGL (z halą) to sekundy na klatkę; runner CI ma 2 vCPU.
    test.setTimeout(300_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    // Review Focus: render startuje też z odtwarzania — film od początku, player po nim stoi.
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await dialog.getByRole('button', { name: 'Renderuj' }).click();
    // Review Focus: cyfra w trakcie renderu nie przełącza ujęcia (słuchacz w fazie przechwytywania).
    await page.keyboard.press('2');

    const link = dialog.getByRole('link', { name: 'Pobierz MP4' });
    const alert = dialog.getByRole('alert');
    await expect(link.or(alert)).toBeVisible({ timeout: 90_000 });
    if (await alert.isVisible()) {
      // Chromium Playwrighta bywa bez H.264 — wtedy sprawdzamy komunikat (D3) i kończymy.
      await expect(alert).toContainText('H.264');
      test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
    }
    await openView(page);
    await expect(page.getByRole('radio', { name: /Swobodna/ })).toBeChecked();
    await page.keyboard.press('Escape');

    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/^tunnel-lab-tor-16x9-\d{8}-\d{4}\.mp4$/);
    const bytes = await readFile(await download.path());
    expect(bytes.length).toBeGreaterThan(1000);
    expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(bytes.includes('moov')).toBe(true);
    expect(bytes.includes('avc1')).toBe(true);

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect(page.getByRole('button', { name: 'Odtwórz' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Przerwij i Esc: z powrotem ustawienia bez pliku, scena wraca, odtwarzanie żyje', async ({ page }) => {
    test.setTimeout(300_000);
    // Carving (4 s, 121 klatek + rozgrzewka) — render trwa dość długo, żeby zdążyć go przerwać.
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    const renderButton = dialog.getByRole('button', { name: 'Renderuj' });
    const stopButton = dialog.getByRole('button', { name: 'Przerwij' });

    // Dłuższy z dwóch eksportów; po przerwaniu wybór zostaje.
    await expect(dialog.getByRole('radio', { name: 'Szybki' })).toBeChecked();
    await dialog.getByRole('radio', { name: 'Jak z filmu' }).click();
    await renderButton.click();
    // Bez H.264 render kończy się komunikatem, zanim da się go przerwać — reszta testu i tak obowiązuje.
    if (await stopButton.isVisible()) await stopButton.click();
    // Przerwanie zauważa dopiero następny krok renderu — przy 1080×1920 na CI to więcej niż 5 s.
    await expect(renderButton).toBeEnabled(SLOW_POLL);
    await expect(dialog.getByRole('link', { name: 'Pobierz MP4' })).toHaveCount(0);
    await expect(dialog.getByRole('radio', { name: 'Jak z filmu' })).toBeChecked();

    // Review Focus: Esc w trakcie renderu przerywa (słuchacz w fazie przechwytywania), okno zostaje.
    await renderButton.click();
    await page.keyboard.press('Escape');
    await expect(renderButton).toBeEnabled(SLOW_POLL);
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect.poll(() => restored(page), SLOW_POLL).toBe(true);
    // `frameloop` wrócił na 'always': odtwarzanie przesuwa suwak czasu — czyta `player.time`, który
    // rośnie tylko w `useFrame` sceny (nagłówek kolumny edycji pokazuje czas waypointu, nie playera).
    const scrubber = page.locator('.track-timeline input[type="range"]');
    const before = await scrubber.inputValue();
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(scrubber).not.toHaveValue(before);
  });
});
