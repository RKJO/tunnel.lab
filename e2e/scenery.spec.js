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
/*
 * Realistyczne Niebo (spec 2026-10-10) dociąga teren i tekstury (~6 MB) i wgrywa je na programowym WebGL przez
 * kilka–kilkanaście sekund; do tego czasu tło ma jednolity kolor horyzontu. Gotowe Niebo poznajemy po błękicie:
 * pas u góry kadru ma niebieski wyraźnie nad czerwonym (horyzont zastępczy: różnica ~20, Tunel: ~0).
 */
const SKY_POLL = { timeout: 60_000 };
const blue = async (page) => { const s = await cornerBand(page); return s.b - s.r; };
const skyReady = (page) => expect.poll(() => blue(page), SKY_POLL).toBeGreaterThan(40);
// Średnia różnica dwóch zrzutów płótna (0–255 na kanał), liczona w przeglądarce jak `cornerBand`.
async function meanDiff(page, a, b) {
  return page.evaluate(async (pngs) => {
    const px = [];
    for (const b64 of pngs) {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      px.push(ctx.getImageData(0, 0, c.width, c.height).data);
    }
    let sum = 0;
    for (let i = 0; i < px[0].length; i++) sum += Math.abs(px[0][i] - px[1][i]);
    return sum / px[0].length;
  }, [a.toString('base64'), b.toString('base64')]);
}

// Sceneria (właściciel 2026-10-09): przycisk z bieżącą scenerią rozwija w linii listwy
// Deski · Beton · Bez hali · Niebo.
const sceneryButton = (page) => page.getByRole('button', { name: /^Sceneria/ });
async function pickScenery(page, label) {
  await sceneryButton(page).click();
  await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: label, exact: true }).click();
}

test.describe('sceneria', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('Niebo zamiast komory, przyciski komory wyłączone; Tunel wraca (statyczna Pozycja)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    expect(await sceneryOf(page)).toBe('tunnel');
    expect(await lum(page)).toBeLessThan(40);

    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await skyReady(page);
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Centreline' })).toBeDisabled();
    await expect(page.locator('.camstrip__status')).toContainText('nie ma komory');
    await page.getByRole('button', { name: /Warstwy/ }).click();
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Linie' })).toBeDisabled();

    await pickScenery(page, 'Bez hali');
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(40);
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('Światło w liście Sceneria rozjaśnia halę i przetrwa przeładowanie', async ({ page }) => {
    // Tło nad komorą jest stałym kolorem, więc mierzymy podłogę hali (dół kadru) — ją światła rozjaśniają.
    await pickScenery(page, 'Deski');
    await expect.poll(() => hallOf(page)).toBe('wood');
    // Suwak siedzi w rozwiniętej liście Sceneria (chip zamyka listę, suwak nie).
    const slider = page.getByRole('slider', { name: /Światło/ });
    await sceneryButton(page).click();
    // 50 % → 200 % to czterokrotna moc świateł; podłoga w kadrze jest ciemna (kilka–kilkadziesiąt), więc próg
    // względny, nie bezwzględny.
    const floor = async () => (await cornerBand(page, 0.9)).lum;
    await slider.fill('50');
    await expect(page.locator('.camlight output')).toHaveText('50%');
    await page.waitForTimeout(1000);
    const dim = await floor();
    await slider.fill('200');
    await expect(page.locator('.camlight output')).toHaveText('200%');
    await expect.poll(floor, LUM_POLL).toBeGreaterThan(dim * 2 + 3);

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await sceneryButton(page).click();
    await expect(slider).toHaveValue('200');
    // W Niebie suwak znika (światło Nieba to preset), po powrocie do Tunelu wraca z wartością.
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Niebo', exact: true }).click();
    await sceneryButton(page).click();
    await expect(slider).toHaveCount(0);
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Deski', exact: true }).click();
    await sceneryButton(page).click();
    await expect(slider).toHaveValue('200');
  });

  test('Niebo bez presetów i Tempa; przetrwa przeładowanie, a obraz zmienia się z wysokością', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Tor wczytany i pauza: wysokość to funkcja czasu playera, więc kadr stoi (bez Toru spada zegar ścienny).
    const groundShot = async () => {
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await skyReady(page);
      await page.getByRole('radio', { name: 'Góra' }).click();
      await page.waitForTimeout(2500); // dojazd kamery
      return page.locator('.scene-wrap canvas').screenshot();
    };
    await pickScenery(page, 'Niebo');
    // Jedno wypalone słońce, prawdziwe tempo spadania (decyzja 3 specu) — dawnych ustawień nie ma.
    await expect(page.getByRole('combobox', { name: 'Ustawienie nieba' })).toHaveCount(0);
    await expect(page.getByRole('slider', { name: /Tempo/ })).toHaveCount(0);
    const high = await groundShot(); // start skoku: 4000 m n.p.m.

    // Wysokość startu dla narzędzi (`SKY_ALT_KEY` w sky.js): z 1200 m ta sama ziemia jest 7× bliżej.
    await page.evaluate(() => localStorage.setItem('tunnel.sky.alt', '1200'));
    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(sceneryButton(page)).toContainText('Niebo');
    const low = await groundShot();
    expect(await meanDiff(page, high, low)).toBeGreaterThan(4);
    expect(errors).toEqual([]);
  });

  test('Góra w Niebie patrzy na ziemię: z boku niebieskie niebo, z góry zielone pola', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await pickScenery(page, 'Niebo');
    await page.getByRole('radio', { name: 'Bok' }).click();
    await skyReady(page);
    const side = await cornerBand(page);
    await page.getByRole('radio', { name: 'Góra' }).click();
    // Z góry pas w rogu leży na ziemi (Podhale 3 km w dole): wyraźnie zieleńszy niż niebo z boku.
    // Względnie, nie progiem bezwzględnym — odcień zależy od strojenia barwy terenu.
    await expect
      .poll(async () => { const s = await cornerBand(page); return s.g - s.b - (side.g - side.b); }, LUM_POLL)
      .toBeGreaterThan(10);
    expect(errors).toEqual([]);
  });

  test('świat spada przy odtwarzaniu, a pauza go zatrzymuje (D8)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await pickScenery(page, 'Niebo');
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await skyReady(page);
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
    // Lokalnie ~60 s; runner CI (programowy WebGL, 2 vCPU) jest ~2× wolniejszy i 120 s nie starczało (PR #25).
    test.slow();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await pickScenery(page, 'Niebo');
    // Film ma iść przez oba przebiegi rysowania (tło i flyerzy), nie przez tło zastępcze sprzed wczytania.
    await skyReady(page);
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await dialog.getByRole('button', { name: 'Renderuj' }).click();
    const link = dialog.getByRole('link', { name: 'Pobierz MP4' });
    const alert = dialog.getByRole('alert');
    await expect(link.or(alert)).toBeVisible({ timeout: 240_000 });
    if (await alert.isVisible()) {
      test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
    }
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const bytes = await readFile(await download.path());
    expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(errors).toEqual([]);
  });

  test('Niebo: „Wczytuję niebo…” stoi na scenie, dopóki się wczytuje, i znika; nie zostaje po zmianie scenerii', async ({ page }) => {
    // Teren czeka na bramkę, nie na stały czas: stałe 4 s mijało, zanim test wszedł w Niebo drugi raz
    // (obciążona maszyna), a wczytany teren siedzi w pamięci — wtedy drugi raz bez napisu.
    let puszcz;
    const bramka = new Promise((r) => (puszcz = r));
    await page.route(/terrain\.json/, async (route) => {
      await bramka;
      await route.continue();
    });
    const loading = page.getByRole('status').filter({ hasText: 'Wczytuję niebo…' });
    // Kontrola negatywna: w Tunelu napisu nie ma.
    await expect(loading).toHaveCount(0);

    await pickScenery(page, 'Niebo');
    await expect(loading).toBeVisible();
    // Do wczytania Nieba na scenie stoi dotychczasowy Tunel (bez hali: ciemno), nie płaski kolor horyzontu (jasno).
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(40);

    // Zmiana scenerii w trakcie wczytywania: napis znika od razu i nie wraca.
    await pickScenery(page, 'Bez hali');
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect(loading).toHaveCount(0);

    // Drugi raz do końca: napis, potem gotowe Niebo bez napisu.
    await pickScenery(page, 'Niebo');
    await expect(loading).toBeVisible();
    puszcz();
    await skyReady(page);
    await expect(loading).toHaveCount(0);
    await expect(page.locator('.scene-loading')).toBeEmpty();
  });

  test('Niebo nie wczytało się (stara karta po wdrożeniu): studio żyje, tło w kolorze horyzontu', async ({ page }) => {
    // Po wdrożeniu stary plik `SkyScenery-<hash>.js` znika z serwera (rsync --delete).
    await page.route(/SkyScenery/, (route) => route.abort());
    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(80);
    // Granica błędów Nieba zdejmuje napis wczytywania.
    await expect(page.getByRole('status').filter({ hasText: 'Wczytuję niebo…' })).toHaveCount(0);
    await expect(page.locator('.panel__title')).toBeAttached();
    await pickScenery(page, 'Bez hali');
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(40);
  });

  test('ujęcie sędziowskie → Niebo: kamera wraca na Swobodną, skrót 5 nic nie robi', async ({ page }) => {
    await page.getByRole('radio', { name: 'Sideline' }).click();
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeChecked();
    await pickScenery(page, 'Niebo');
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
    await pickScenery(page, 'Deski');
    await expect.poll(() => hallOf(page)).toBe('wood');
    for (const view of ['Swobodna', 'Przód', 'Bok', 'Góra']) {
      await page.getByRole('radio', { name: view }).click();
      await expect(page.getByRole('radio', { name: view })).toBeChecked();
    }
    await page.getByRole('radio', { name: 'Swobodna' }).click();
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(50);
    expect(errors).toEqual([]);
  });

  test('hala: Deski / Beton / Bez hali na liście Sceneria, wybór przetrwa przeładowanie; Niebo w tej samej liście', async ({ page }) => {
    // Start bez hali to stan wstrzyknięty przez e2e; produktowe domyślne Deski sprawdza sky.test.mjs.
    await expect(sceneryButton(page)).toContainText('Bez hali');
    expect(await hallOf(page)).toBe('none');
    await pickScenery(page, 'Deski');
    await expect.poll(() => hallOf(page)).toBe('wood');
    await expect(page.getByRole('group', { name: 'Sceneria' })).toHaveCount(0); // wybór zwija listę
    await pickScenery(page, 'Beton');
    await expect.poll(() => hallOf(page)).toBe('concrete');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(sceneryButton(page)).toContainText('Beton');
    expect(await hallOf(page)).toBe('concrete');

    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect(sceneryButton(page)).toContainText('Niebo');
  });

  test('Chmury w Niebie: przełącznik zmienia stan i przetrwa przeładowanie; w Tunelu go nie ma', async ({ page }) => {
    const group = page.getByRole('group', { name: 'Sceneria' });
    const toggle = group.getByRole('button', { name: 'Chmury', exact: true });
    const cloudsOf = () => page.locator('.scene-wrap').getAttribute('data-clouds');
    // Tunel: lista bez przełącznika, scena bez podpisu źródeł danych.
    await sceneryButton(page).click();
    await expect(toggle).toHaveCount(0);
    await expect(page.locator('.scene-credit')).toHaveCount(0);
    await group.getByRole('button', { name: 'Niebo', exact: true }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    // Niebo pokazuje cudze dane (satelita, ortofoto, model terenu) — licencje wymagają podpisu przy obrazie.
    await expect(page.locator('.scene-credit')).toContainText('EOX');

    // Niebo: domyślnie włączone; klik przełącza, a lista zostaje otwarta (jak chipy Warstw).
    await sceneryButton(page).click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await cloudsOf()).toBe('true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(cloudsOf).toBe('false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(cloudsOf).toBe('true');
    await toggle.click();
    await expect.poll(cloudsOf).toBe('false');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    expect(await cloudsOf()).toBe('false');
    await sceneryButton(page).click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    // Z powrotem w Tunelu przełącznika nie ma (wybór hali zwija listę).
    await group.getByRole('button', { name: 'Deski', exact: true }).click();
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await sceneryButton(page).click();
    await expect(toggle).toHaveCount(0);
  });
});

test.describe('sceneria — telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('Niebo działa na telefonie (D11)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openStudio(page);
    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect(page.locator('.scene-credit')).toBeVisible();
    await skyReady(page);
    expect(errors).toEqual([]);
  });
});
