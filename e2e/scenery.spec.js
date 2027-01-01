import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { openStudio, openView, pickView } from './helpers.js';

/*
 * Kolor pasa w prawym górnym rogu płótna: tło nad komorą, poza nią, okruszkami (lewa góra)
 * i paskiem (dół). Zrzut elementu dekodujemy w przeglądarce — bez zależności od dekodera PNG,
 * a zrzut łapie to, co widać na ekranie, niezależnie od `preserveDrawingBuffer`.
 */
async function cornerBand(page, yFrac = 0.1) {
  const png = await page.locator('.scene-wrap').screenshot();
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

// Sceneria (właściciel 2026-10-09, lista 2026-10-27): przycisk z bieżącą scenerią rozwija w linii listwy
// Tunel · Przekrój · Niebo. Testowe `none` (sama komora) jest poza listą — powrót z Nieba montuje halę.
const sceneryButton = (page) => page.getByRole('button', { name: /^Sceneria/ });
async function pickScenery(page, label) {
  if (await sceneryButton(page).count()) await sceneryButton(page).click(); // telefon i widz: lista na listwie
  await openView(page); // Laboratorium: menu „Widok"
  await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: label, exact: true }).click();
  if (await page.locator('#viewmenu').count()) await page.keyboard.press('Escape');
}

test.describe('sceneria', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('Niebo zamiast komory, przyciski komory wyłączone; komora wraca (statyczna Pozycja)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    expect(await sceneryOf(page)).toBe('tunnel');
    expect(await lum(page)).toBeLessThan(40);

    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await skyReady(page);
    await openView(page);
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Centreline' })).toBeDisabled();
    await expect(page.locator('.camstrip__status')).toContainText('nie ma komory');
    await openView(page);
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Linie' })).toBeDisabled();

    await pickScenery(page, 'Studio'); // ciemna pustka: jasny róg kadru znaczyłby, że Niebo zostało
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(60);
    await openView(page);
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('Światło w liście Sceneria rozjaśnia halę i przetrwa przeładowanie', async ({ page }) => {
    // Tło nad komorą jest stałym kolorem, więc mierzymy podłogę hali (dół kadru) — ją światła rozjaśniają.
    await pickScenery(page, 'Tunel');
    await expect.poll(() => hallOf(page)).toBe('lobby');
    // Suwak siedzi w rozwiniętej liście Sceneria (chip zamyka listę, suwak nie).
    const slider = page.getByRole('slider', { name: /Światło/ });
    await openView(page);
    // 25 % → 250 % to dziesięciokrotna moc świateł; podłoga w kadrze jest ciemna (kilka–kilkadziesiąt), więc próg
    // względny, nie bezwzględny.
    const floor = async () => (await cornerBand(page, 0.9)).lum;
    await slider.fill('25');
    await expect(page.locator('.camlight output')).toHaveText('25%');
    await page.waitForTimeout(1000);
    const dim = await floor();
    await slider.fill('250');
    await expect(page.locator('.camlight output')).toHaveText('250%');
    await expect.poll(floor, LUM_POLL).toBeGreaterThan(dim * 2 + 3);

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await openView(page);
    await expect(slider).toHaveValue('250');
    // W Niebie suwak znika (światło Nieba to preset), po powrocie do Tunelu wraca z wartością.
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Niebo', exact: true }).click();
    await openView(page);
    await expect(slider).toHaveCount(0);
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Tunel', exact: true }).click();
    await openView(page);
    await expect(slider).toHaveValue('250');
  });

  test('Niebo bez presetów i Tempa; przetrwa przeładowanie, a obraz zmienia się z wysokością', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Tor wczytany i pauza: wysokość to funkcja czasu playera, więc kadr stoi (bez Toru spada zegar ścienny).
    const groundShot = async () => {
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await skyReady(page);
      await pickView(page, 'Góra');
      await page.waitForTimeout(2500); // dojazd kamery
      return page.locator('.scene-wrap').screenshot();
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
    await openView(page);
    await expect(page.getByRole('button', { name: 'Niebo' })).toHaveAttribute('aria-pressed', 'true');
    const low = await groundShot();
    expect(await meanDiff(page, high, low)).toBeGreaterThan(4);
    expect(errors).toEqual([]);
  });

  test('Góra w Niebie patrzy na ziemię: z boku niebieskie niebo, z góry zielone pola', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await pickScenery(page, 'Niebo');
    await pickView(page, 'Bok');
    await skyReady(page);
    const side = await cornerBand(page);
    await pickView(page, 'Góra');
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
    const shot = () => page.locator('.scene-wrap').screenshot();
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
    // Teren przychodzi z opóźnieniem — napis ma czas się pokazać, a przełączenie scenerii wypada w trakcie wczytywania.
    await page.route(/terrain\.json/, async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.continue();
    });
    const loading = page.getByRole('status').filter({ hasText: 'Wczytuję niebo…' });
    // Kontrola negatywna: w Tunelu napisu nie ma.
    await expect(loading).toHaveCount(0);

    await pickScenery(page, 'Niebo');
    await expect(loading).toBeVisible();

    // Zmiana scenerii w trakcie wczytywania: napis znika od razu i nie wraca.
    await pickScenery(page, 'Tunel');
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect(loading).toHaveCount(0);

    // Drugi raz do końca: napis, potem gotowe Niebo bez napisu.
    await pickScenery(page, 'Niebo');
    await expect(loading).toBeVisible();
    await skyReady(page);
    await expect(loading).toHaveCount(0);
    await expect(page.locator('.loader:not(.loader--out)')).toHaveCount(0);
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
    await pickScenery(page, 'Studio');
    await expect.poll(() => lum(page), LUM_POLL).toBeLessThan(60);
  });

  test('Samolot w Niebie: domyślnie go nie ma, przycisk puszcza ujęcie, „Pomiń” oddaje zwykły kadr, a brak pliku samolotu nie psuje Nieba', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tunnel.scenery', '{"hall":"none"}'));
    await openStudio(page);
    const camera = () => page.evaluate(() => window.tunnelCamera());
    await pickScenery(page, 'Niebo');
    const skip = page.getByRole('button', { name: 'Pomiń' });
    await skyReady(page);
    await expect(skip).toBeHidden();
    await pickScenery(page, 'Samolot');
    await expect(skip).toBeVisible({ timeout: 90_000 });
    // Kamera jest daleko, przy nadlatującym samolocie.
    const far = await camera();
    expect(Math.hypot(...far.position)).toBeGreaterThan(20);
    await skip.click();
    await expect(skip).toBeHidden();
    await expect.poll(async () => Math.hypot(...(await camera()).position)).toBeLessThan(12);

    await pickScenery(page, 'Tunel');
    await page.addInitScript(() => localStorage.setItem('tunnel.scenery', '{"hall":"none","plane":true}'));
    await page.route('**/samolot/skyvan.glb*', (route) => route.abort());
    await openStudio(page);
    await pickScenery(page, 'Niebo');
    await skyReady(page);
    await expect(skip).toBeHidden();
  });

  test('Niebo po każdej sali ma obraz: sala nie zostawia swojego czarnego tła', async ({ page }) => {
    for (const hall of ['Studio', 'Zawody', 'Tunel']) {
      await pickScenery(page, hall);
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toHaveCount(0, { timeout: 60_000 });
      await pickScenery(page, 'Niebo');
      await skyReady(page);
    }
  });

  // Porównanie na obrazie pomniejszonym do 32 pól: kamera po Niebie staje do 2 cm od celu, a tu chodzi o światło.
  test('Studio i Tunel po Niebie mają to samo światło co za pierwszym razem: odbicia nie przechodzą między sceneriami', async ({ page }) => {
    const lit = async (label) => {
      await pickScenery(page, label);
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toHaveCount(0, { timeout: 60_000 });
      await page.waitForTimeout(2500);
      const png = (await page.locator('.scene-canvas canvas').screenshot()).toString('base64');
      return page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 8;
        c.height = 4;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, 8, 4);
        return [...ctx.getImageData(0, 0, 8, 4).data];
      }, png);
    };
    const first = { Studio: await lit('Studio'), Tunel: await lit('Tunel') };
    for (const label of ['Studio', 'Tunel']) {
      await lit('Niebo');
      const again = await lit(label);
      const diff = again.reduce((sum, v, i) => sum + Math.abs(v - first[label][i]), 0) / again.length;
      expect(diff, label).toBeLessThan(0.7);
    }
  });

  test('ujęcie sędziowskie → Niebo: kamera wraca na Swobodną, skrót 5 nic nie robi', async ({ page }) => {
    await pickView(page, 'Sideline');
    await pickScenery(page, 'Niebo');
    await openView(page);
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    await page.keyboard.press('5');
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    // Ujęcia zwykłe działają dalej — Góra to ziemia pod flyerem (D5).
    await page.keyboard.press('4');
    await expect(page.getByRole('radio', { name: 'Góra' })).toBeChecked();
  });

  /*
   * Strażnik sali: wszystkie ujęcia Tunelu bez błędów, a pas pomiaru widzi jasną salę, nie samo czarne tło. Wygląd oceniają
   * zrzuty dla właściciela, nie ten test. Scenariusze startują bez hali (playwright.config.js:
   * koszt klatki na programowym WebGL), więc testy hali włączają ją same.
   */
  test('hala: wszystkie ujęcia Tunelu bez błędów, a sala jest w kadrze', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await pickScenery(page, 'Tunel');
    await expect.poll(() => hallOf(page)).toBe('lobby');
    for (const view of ['Swobodna', 'Przód', 'Bok', 'Góra']) {
      await pickView(page, view);
    }
    await pickView(page, 'Swobodna');
    await expect.poll(() => lum(page), LUM_POLL).toBeGreaterThan(50);
    expect(errors).toEqual([]);
  });

  test('hala: Tunel / Przekrój na liście Sceneria, wybór przetrwa przeładowanie; Niebo w tej samej liście', async ({ page }) => {
    // Start bez hali to stan wstrzyknięty przez e2e; produktowy domyślny Tunel sprawdza sky.test.mjs.
    expect(await hallOf(page)).toBe('none');
    await pickScenery(page, 'Tunel');
    await expect.poll(() => hallOf(page)).toBe('lobby');
    await pickScenery(page, 'Przekrój');
    await expect.poll(() => hallOf(page)).toBe('section');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await openView(page);
    await expect(page.getByRole('button', { name: 'Przekrój' })).toHaveAttribute('aria-pressed', 'true');
    expect(await hallOf(page)).toBe('section');

    await pickScenery(page, 'Niebo');
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await openView(page);
    await expect(page.getByRole('button', { name: 'Niebo' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('Tunel, Studio, Zawody: wczytują się bez błędów, a światło Studia działa z każdej strony', async ({ page }) => {
    test.slow();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ready = () => expect(page.locator('.loader:not(.loader--out)')).toHaveCount(0, { timeout: 60_000 });
    for (const [label, hall] of [['Tunel', 'lobby'], ['Zawody', 'event'], ['Studio', 'studio']]) {
      await pickScenery(page, label);
      await expect.poll(() => hallOf(page)).toBe(hall);
      await ready();
    }
    // Wszystkie strony na zero: podłoga pustki (dół kadru) gaśnie; jedna strona ją rozjaśnia.
    await openView(page);
    const sides = page.getByRole('group', { name: 'Światło z każdej strony' });
    for (const side of ['Przód', 'Prawo', 'Tył', 'Lewo', 'Góra', 'Dół']) await sides.getByRole('slider', { name: side }).fill('0');
    await page.waitForTimeout(1000);
    const dark = (await cornerBand(page, 0.95)).lum;
    await sides.getByRole('slider', { name: 'Góra' }).fill('200');
    await expect.poll(async () => (await cornerBand(page, 0.95)).lum, LUM_POLL).toBeGreaterThan(dark + 3);

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await openView(page);
    await expect(sides.getByRole('slider', { name: 'Góra' })).toHaveValue('200');
    await expect(sides.getByRole('slider', { name: 'Lewo' })).toHaveValue('0');
    // W Tunelu suwaków stron nie ma.
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Tunel', exact: true }).click();
    await openView(page);
    await expect(sides).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Chmury w Niebie: przełącznik zmienia stan i przetrwa przeładowanie; w Tunelu go nie ma', async ({ page }) => {
    const group = page.getByRole('group', { name: 'Sceneria' });
    const toggle = group.getByRole('button', { name: 'Chmury', exact: true });
    const cloudsOf = () => page.locator('.scene-wrap').getAttribute('data-clouds');
    // Tunel: lista bez przełącznika, scena bez podpisu źródeł danych.
    await openView(page);
    await expect(toggle).toHaveCount(0);
    await expect(page.locator('.scene-credit')).toHaveCount(0);
    await group.getByRole('button', { name: 'Niebo', exact: true }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    // Niebo pokazuje cudze dane (satelita, ortofoto, model terenu) — licencje wymagają podpisu przy obrazie.
    await expect(page.locator('.scene-credit')).toContainText('EOX');

    // Niebo: domyślnie włączone; klik przełącza, a lista zostaje otwarta (jak chipy Warstw).
    await openView(page);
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
    await openView(page);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    // Z powrotem w Tunelu przełącznika nie ma (wybór hali zwija listę).
    await group.getByRole('button', { name: 'Tunel', exact: true }).click();
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await openView(page);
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

  test('palce ustawiają kamerę, a zmiana scenerii jej nie rusza; „Swobodna” wraca do całego tunelu', async ({ page }) => {
    await openStudio(page);
    const camera = () => page.evaluate(() => window.tunnelCamera());
    const away = (c) => Math.hypot(...c.position.map((v, i) => v - c.target[i]));
    const near = (a, b) => Math.max(...a.position.map((v, i) => Math.abs(v - b.position[i])), Math.abs(a.fov - b.fov));
    const settle = async () => {
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toHaveCount(0, { timeout: 60_000 });
      await page.waitForTimeout(2000);
      return camera();
    };
    // Na telefonie lista po wyborze zostaje otwarta.
    const choose = async (list, name) => {
      const options = page.getByRole('group', { name: list });
      if (!(await options.count())) await page.locator('.viewer__rail').getByRole('button', { name: list }).click();
      await options.getByRole('button', { name, exact: true }).click();
    };
    const start = await settle();
    expect(away(start)).toBeGreaterThan(10); // cały tunel, nie flyer z bliska

    const cdp = await page.context().newCDPSession(page);
    const drag = async (from, to) => {
      const send = (type, points) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
      await send('touchStart', from);
      for (let k = 1; k <= 6; k++) {
        await send('touchMove', from.map((p, i) => p.map((v, j) => v + ((to[i][j] - v) * k) / 6)));
        await page.waitForTimeout(40);
      }
      await send('touchEnd', []);
      return settle();
    };
    const turned = await drag([[200, 350]], [[300, 380]]);
    expect(near(start, turned)).toBeGreaterThan(1);
    const mine = await drag([[160, 350], [240, 350]], [[120, 350], [280, 350]]);
    expect(away(mine)).toBeLessThan(away(turned) * 0.8);

    // Studio, a potem reszta: kadr zostaje, także po Przekroju, który na swój czas pokazuje cały obieg.
    for (const label of ['Studio', 'Niebo', 'Zawody', 'Tunel']) {
      await choose('Sceneria', label);
      expect(near(mine, await settle()), label).toBeLessThan(0.05);
    }
    await choose('Sceneria', 'Przekrój');
    expect(away(await settle())).toBeGreaterThan(30);
    await page.getByRole('button', { name: 'Wróć do lotu' }).click();
    expect(near(mine, await settle()), 'po Przekroju').toBeLessThan(0.05);

    await choose('Kamera', 'Swobodna');
    expect(near(start, await settle()), 'Swobodna').toBeLessThan(0.05);
  });

  test('w Zawodach kamera nisko zostaje w sali, a wysoko może odjechać i widać salę z góry', async ({ page }) => {
    await openStudio(page);
    await page.locator('.viewer__rail').getByRole('button', { name: 'Sceneria' }).click();
    await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: 'Zawody', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toHaveCount(0, { timeout: 60_000 });
    const at = async (position) => {
      await page.evaluate((v) => window.tunnelCamera({ position: v }), position);
      await page.waitForTimeout(2500);
      return (await page.evaluate(() => window.tunnelCamera())).position;
    };
    // Za ekranem i za oknem: kamera staje przy ścianie, a patrzy z tej samej strony.
    const behind = await at([-18, 1.6, 1]);
    expect(behind[0]).toBeGreaterThan(-12.5);
    expect(behind[0]).toBeLessThan(-11);
    expect((await at([4, 1.6, -15]))[2]).toBeGreaterThan(-9.3);
    // Ponad ścianami jest wolno: dach się otwiera, więc w kadrze jest jasna podłoga, a nie wierzch sufitu.
    expect((await at([-18, 12, 5]))[1]).toBeGreaterThan(11.9);
    expect((await cornerBand(page, 0.55)).lum).toBeGreaterThan(40);
    expect((await at([-9, -3, 3]))[1]).toBeGreaterThan(0.1);
  });
});
