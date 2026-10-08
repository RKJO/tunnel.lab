import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

/*
 * Kolor pasa w prawym górnym rogu płótna: tło nad komorą, poza nią, okruszkami (lewa góra)
 * i paskiem (dół). Zrzut elementu dekodujemy w przeglądarce — bez zależności od dekodera PNG,
 * a zrzut łapie to, co widać na ekranie, niezależnie od `preserveDrawingBuffer`.
 */
async function cornerBand(page, yFrac = 0.1) {
  const png = await page.locator('.scene-wrap canvas').screenshot();
  return page.evaluate(async ({ b64, yFrac }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const x0 = Math.floor(img.width * 0.75);
    const w = Math.floor(img.width * 0.23);
    const px = ctx.getImageData(x0, Math.floor(img.height * yFrac), w, 1).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < px.length; i += 4) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
    }
    const n = px.length / 4;
    return { r: r / n, g: g / n, b: b / n, lum: (r + g + b) / (3 * n) };
  }, { b64: png.toString('base64'), yFrac });
}

const sceneryOf = (page) => page.locator('.scene-wrap').getAttribute('data-scenery');
const hallOf = (page) => page.locator('.scene-wrap').getAttribute('data-hall');
const lum = async (page) => (await cornerBand(page)).lum;
// Zrzut płótna na programowym WebGL trwa 1,5–3 s (z halą 7 s), na runnerze CI dłużej — domyślne
// 5 s na JEDEN odczyt predykatu nie wystarczało.
const LUM_POLL = { timeout: 20_000 };

test.describe('sceneria', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('Niebo zamiast komory, przyciski komory wyłączone; Tunel wraca (statyczna Pozycja)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    expect(await sceneryOf(page)).toBe('tunnel');
    expect(await lum(page)).toBeLessThan(40);

    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Centreline' })).toBeDisabled();
    await expect(page.locator('.trackbar__camera-status')).toContainText('nie ma komory');
    await page.getByRole('button', { name: /Warstwy/ }).click();
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Linie' })).toBeDisabled();

    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(40);
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('preset zmienia niebo; preset i Tempo przetrwają przeładowanie', async ({ page }) => {
    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    const noon = await cornerBand(page);

    await page.getByRole('combobox', { name: 'Ustawienie nieba' }).selectOption('sunset');
    await expect
      .poll(async () => {
        const s = await cornerBand(page);
        return Math.abs(s.r - noon.r) + Math.abs(s.g - noon.g) + Math.abs(s.b - noon.b);
      })
      .toBeGreaterThan(30);
    await page.getByRole('slider', { name: /Tempo/ }).fill('40');
    await expect(page.locator('.camsky__tempo output')).toHaveText('40%');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.getByRole('button', { name: 'Niebo' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Ustawienie nieba' })).toHaveValue('sunset');
    await expect(page.getByRole('slider', { name: /Tempo/ })).toHaveValue('40');
  });

  test('Góra w Niebie patrzy na ziemię: z boku niebieskie niebo, z góry zielone pola', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('button', { name: 'Niebo' }).click();
    await page.getByRole('radio', { name: 'Bok' }).click();
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    const side = await cornerBand(page);
    await page.getByRole('radio', { name: 'Góra' }).click();
    // Z góry pas w rogu leży na ziemi (pola ~60 m w dole): wyraźnie zieleńszy niż niebo z boku.
    // Względnie, nie progiem bezwzględnym — odcień nieba zależy od strojenia presetu.
    await expect
      .poll(async () => { const s = await cornerBand(page); return s.g - s.b - (side.g - side.b); })
      .toBeGreaterThan(10);
    expect(errors).toEqual([]);
  });

  test('chmury płyną przy odtwarzaniu, a pauza je zatrzymuje (D8)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('button', { name: 'Niebo' }).click();
    await page.getByRole('slider', { name: /Tempo/ }).fill('100');
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    const shot = () => page.locator('.scene-wrap canvas').screenshot();
    // Pauza: dwa zrzuty w odstępie są identyczne — nic nie płynie z zegara ściennego.
    const a = await shot();
    await page.waitForTimeout(400);
    expect((await shot()).equals(a)).toBe(true);
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await page.waitForTimeout(600);
    expect((await shot()).equals(a)).toBe(false);
    expect(errors).toEqual([]);
  });

  test('eksport w Niebie daje MP4', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('button', { name: 'Niebo' }).click();
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await dialog.getByRole('button', { name: 'Renderuj' }).click();
    const link = dialog.getByRole('link', { name: 'Pobierz MP4' });
    const alert = dialog.getByRole('alert');
    await expect(link.or(alert)).toBeVisible({ timeout: 90_000 });
    if (await alert.isVisible()) {
      test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
    }
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const bytes = await readFile(await download.path());
    expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(errors).toEqual([]);
  });

  test('Niebo nie wczytało się (stara karta po wdrożeniu): studio żyje, tło w kolorze nieba', async ({ page }) => {
    // Po wdrożeniu stary plik `SkyScenery-<hash>.js` znika z serwera (rsync --delete).
    await page.route(/SkyScenery/, (route) => route.abort());
    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    await expect(page.locator('.panel__title')).toBeAttached();
    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(40);
  });

  test('ujęcie sędziowskie → Niebo: kamera wraca na Swobodną, skrót 5 nic nie robi', async ({ page }) => {
    await page.getByRole('radio', { name: 'Sideline' }).click();
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeChecked();
    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    await page.keyboard.press('5');
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    // Ujęcia zwykłe działają dalej — Góra to ziemia pod flyerem (D5).
    await page.keyboard.press('4');
    await expect(page.getByRole('radio', { name: 'Góra' })).toBeChecked();
  });

  /*
   * Strażnik hali (Task 6): wszystkie ujęcia Tunelu bez błędów, a pas pomiaru nad halą
   * zostaje ciemny — panele świetlne i sufit nie mogą w niego wejść. Wygląd hali oceniają
   * zrzuty dla właściciela, nie ten test. Scenariusze startują bez hali (playwright.config.js:
   * koszt klatki na programowym WebGL), więc testy hali włączają ją same.
   */
  test('hala: wszystkie ujęcia Tunelu bez błędów, tło nad halą zostaje ciemne', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('combobox', { name: 'Hala' }).selectOption('wood');
    await expect.poll(() => hallOf(page)).toBe('wood');
    for (const view of ['Swobodna', 'Przód', 'Bok', 'Góra']) {
      await page.getByRole('radio', { name: view }).click();
      await expect(page.getByRole('radio', { name: view })).toBeChecked();
    }
    await page.getByRole('radio', { name: 'Swobodna' }).click();
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(50);
    expect(errors).toEqual([]);
  });

  test('hala: Deski / Beton / Bez hali na listwie, wybór przetrwa przeładowanie; w Niebie bez wyboru', async ({ page }) => {
    const hall = page.getByRole('combobox', { name: 'Hala' });
    // Start bez hali to stan wstrzyknięty przez e2e; produktowe domyślne Deski sprawdza sky.test.mjs.
    await expect(hall).toHaveValue('none');
    expect(await hallOf(page)).toBe('none');
    await hall.selectOption('wood');
    await expect.poll(() => hallOf(page)).toBe('wood');
    await hall.selectOption('concrete');
    await expect.poll(() => hallOf(page)).toBe('concrete');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.getByRole('combobox', { name: 'Hala' })).toHaveValue('concrete');
    expect(await hallOf(page)).toBe('concrete');

    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect(page.getByRole('combobox', { name: 'Hala' })).toHaveCount(0);
  });
});

test.describe('sceneria — telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('Niebo działa na telefonie (D11)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openStudio(page);
    await page.getByRole('button', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    expect(errors).toEqual([]);
  });
});

/*
 * Niebo SCHOWANE na produkcji (właściciel 2026-10-08: odrzucony szkic nie ma być widoczny do czasu
 * realistycznej wersji). Bez flagi `tunnel.sky` nie ma przycisku, a zapisane Niebo wraca do Tunelu, żeby
 * nikt nie został bez drogi powrotu. Reszta testów Nieba dostaje flagę ze `storageState` w playwright.config.js.
 */
test.describe('Niebo schowane bez flagi tunnel.sky', () => {
  test.use({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:5174',
          localStorage: [{ name: 'tunnel.scenery', value: '{"kind":"sky","hall":"none"}' }],
        },
      ],
    },
  });

  test('przycisku Niebo nie ma, zapisane Niebo wraca do Tunelu', async ({ page }) => {
    await openStudio(page);
    await expect(page.getByRole('button', { name: 'Niebo' })).toHaveCount(0);
    expect(await sceneryOf(page)).toBe('tunnel');
    await expect(page.getByRole('combobox', { name: 'Hala' })).toBeVisible();
  });
});
