/*
 * Zakładka „Wideo" (analiza wideo, Task 5b): szkic z `tools/pose-from-video/draft.mjs` obok suwaków.
 * Bez filmu — cudzych nagrań nie ma w repo, a lista różnic i przyjęcie zależą tylko od analizy
 * (czas filmu 0 s trafia w odcinek, który się od zera zaczyna). Odtwarzanie sprawdza własny film
 * testowy `fixtures/lot.webm` (4 s planszy testowej z ffmpeg, VP8: gra też w Chromium bez H.264).
 */
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { openStudio, openView, panelTab } from './helpers.js';
import { api, drop } from './api.js';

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

test('wczytany szkic od razu zostaje w bazie, na półce „Szkice z filmu”, i drugi raz się nie dubluje', async ({ page }) => {
  // Własny lot: serwer poznaje ten sam szkic po waypointach, a `analysis` wczytuje też scenariusz wyżej.
  const flight = { ...analysis, label: 'Szkic e2e z półki', waypoints: [{ ...analysis.waypoints[0], at: { x: 0.3, y: 1.5, z: 0 } }] };
  // Konto testowe to superuser, a ten scenariusz ogląda bibliotekę oczami zwykłego instruktora.
  await page.route('**/api/me/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), role: 'instructor' } });
  });
  const file = { name: 'szkic-polka.clips.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([flight])) };
  await openStudio(page);
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  const input = page.locator('input[type=file][accept^="application/json"]');
  for (let k = 0; k < 2; k++) {
    await input.setInputFiles(file);
    await expect(page.getByRole('status').filter({ hasText: 'Szkic jest w bazie: Tory, „Szkice z filmu”, „Szkic e2e z półki”.' })).toBeVisible();
  }
  // Po ponownym wejściu szkic czeka w bibliotece, choć nikt nie kliknął „Zapisz”.
  await openStudio(page);
  await panelTab(page, 'Tory');
  const shelf = page.locator('#panel').getByRole('group', { name: 'Szkice z filmu' });
  await expect(shelf.getByRole('button', { name: 'Szkic e2e z półki', exact: true })).toHaveCount(1);
  // Cudzy rekord: instruktor nie ma go jak usunąć, a poprawiony zapisze jako własny Tor.
  await expect(shelf.getByRole('button', { name: 'Usuń tor Szkic e2e z półki' })).toHaveCount(0);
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

test('studio nie robi szkiców z filmu: bez pola linku i bez „Zrób szkic” (robi to `npm run wideo`)', async ({ page }) => {
  await openStudio(page);
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="video"]').setInputFiles(fileURLToPath(new URL('./fixtures/lot.webm', import.meta.url)));
  await expect(page.locator('.filmpane video')).toHaveCount(1);
  await expect(page.getByLabel('Link do filmu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Zrób szkic' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Początek odcinka' })).toHaveCount(0);
});

test('Tor z filmu: przyciski odtwarzania studia puszczają film, a film i Tor idą jednym zegarem', async ({ page }) => {
  // Tor zaczyna się w 1. sekundzie filmu: punkt 1 to chwila 1 s, punkt 2 to chwila 3 s.
  const flight = {
    id: 'tor-wideo-zegar',
    waypoints: [
      { t: 0, at: { x: 0, y: 1.5, z: 0 }, poseId: 'back-neutral', heading: 0 },
      { t: 2, at: { x: 0.8, y: 2.4, z: 0 }, poseId: 'back-neutral', heading: 90 },
    ],
    meta: { source: { video: 'lot.webm', t: [1, 3] }, confidence: {} },
  };
  await openStudio(page);
  await page.getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="video"]').setInputFiles(fileURLToPath(new URL('./fixtures/lot.webm', import.meta.url)));
  await page.locator('input[type=file][accept^="application/json"]').setInputFiles({
    name: 'tor-wideo-zegar.clips.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([flight])),
  });
  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · Tor z filmu');
  await expect(page.getByRole('button', { name: 'Nałóż film' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Przenieś Tor do edycji' }).click();

  const film = page.locator('.filmpane video');
  const filmTime = () => film.evaluate((v) => v.currentTime);
  const bar = page.locator('.transport');
  // Kontrola negatywna: zanim cokolwiek kliknięto, film stoi.
  expect(await film.evaluate((v) => v.paused)).toBe(true);

  await bar.getByRole('button', { name: 'Odtwórz' }).click();
  await expect.poll(filmTime).toBeGreaterThan(0.3);
  await expect(bar.getByRole('button', { name: 'Pauza' })).toBeVisible();

  // Pauza na samym filmie zatrzymuje też odtwarzanie w studiu: przycisk wraca do „Odtwórz”.
  await film.evaluate((v) => v.pause());
  await expect(bar.getByRole('button', { name: 'Odtwórz' })).toBeVisible();

  // Zegar studia przestawiony przyciskami studia ciągnie film za sobą.
  await bar.getByRole('button', { name: 'Od początku' }).click();
  await expect.poll(filmTime).toBeCloseTo(1, 1);
  await page.getByRole('button', { name: 'Następny waypoint' }).click();
  await expect.poll(filmTime).toBeCloseTo(3, 1);

  // Tempo studia jest tempem filmu.
  await bar.getByLabel('Tempo').fill('0.5');
  await expect.poll(() => film.evaluate((v) => v.playbackRate)).toBe(0.5);

  // Poprawka w edytorze leci obok filmu zamiast szkicu z pliku; bez niej wraca szkic.
  await page.getByRole('button', { name: 'Usuń waypoint' }).click();
  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · Tor z filmu po poprawkach');
  await page.getByRole('button', { name: /Cofnij/ }).click();
  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · Tor z filmu');
});

test('Tor z filmu z kamerą filmu: studio patrzy przez nią i przeskakuje na cięciu razem z filmem', async ({ page }) => {
  // Dwa ujęcia: do 2. sekundy filmu kamera stoi z boku, potem film tnie na kamerę z drugiej strony, patrzącą w górę.
  const flight = {
    id: 'tor-wideo-kamera',
    waypoints: [
      { t: 0, at: { x: 0, y: 1.5, z: 0 }, poseId: 'back-neutral', heading: 0 },
      { t: 3, at: { x: 0, y: 2.5, z: 0 }, poseId: 'back-neutral', heading: 0 },
    ],
    meta: { source: { t: [0, 3] }, confidence: {} },
    eye: {
      aspect: 1.778,
      keys: [
        { t: 0, shot: 0, at: [0, 1.5, 4], turn: [0, 0, 0, 1], fov: 50 },
        { t: 2, shot: 1, at: [0, 0.5, -3], turn: [0.2588, 0, 0, 0.9659], fov: 50 },
      ],
    },
  };
  await openStudio(page);
  await page.getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="video"]').setInputFiles(fileURLToPath(new URL('./fixtures/lot.webm', import.meta.url)));
  // Kontrola negatywna: bez Toru z kamerą filmu studio stoi w swoim kadrze zakładki, nie w kamerze filmu.
  const eyeAt = () => page.evaluate(() => window.tunnelCamera().position);
  expect(await eyeAt()).not.toEqual([0, 1.5, 4]);
  await page.locator('input[type=file][accept^="application/json"]').setInputFiles({
    name: 'tor-wideo-kamera.clips.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([flight])),
  });
  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · Tor z filmu, kamera filmu');
  await expect.poll(eyeAt).toEqual([0, 1.5, 4]);

  // Film nałożony na scenę: przełącznik jest tylko przy Torze z kamerą filmu.
  const overlay = page.getByRole('button', { name: 'Nałóż film' });
  await expect(overlay).toHaveAttribute('aria-pressed', 'false');
  await overlay.click();
  await expect(overlay).toHaveAttribute('aria-pressed', 'true');

  // Film na 2,5 s: drugie ujęcie, bez przejazdu między kamerami.
  await page.locator('.filmpane video').evaluate((v) => new Promise((done) => { v.onseeked = done; v.currentTime = 2.5; }));
  await expect.poll(eyeAt).toEqual([0, 0.5, -3]);
  // Tor przeniesiony do edycji leci wysoko, ale dopóki film jest otwarty, studio patrzy jego kamerą. Bez filmu
  // wysoki Tor staje w „Całej komorze”, a powrót do filmu wraca do kamery filmu.
  await page.getByRole('button', { name: 'Przenieś Tor do edycji' }).click();
  await openView(page);
  await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Tor', exact: true }).click();
  await openView(page);
  await expect(page.getByRole('radio', { name: 'Cała komora' })).toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await expect.poll(eyeAt).toEqual([0, 0.5, -3]);
  // Inne ujęcie z listwy „Kamera” oddaje kamerę studiu.
  await openView(page);
  await page.getByRole('radio', { name: 'Góra' }).click();
  await expect.poll(async () => (await eyeAt())[1]).toBeGreaterThan(5);
});

test.describe('zapis lotu z filmu', () => {
  let name = null;
  // Sprzątanie od Sekwencji w dół: ona spina Figury, a Figury Tory.
  test.afterEach(async ({ page }) => {
    if (!name) return;
    for (const [kind, match] of [['sequences', (l) => l === name], ['formations', (l) => l.startsWith(name)], ['clips', (l) => l.startsWith(name)]]) {
      for (const r of await api(page, 'GET', `/${kind}/`)) if (match(r.label)) await drop(page, kind, r.slug);
    }
    name = null;
  });

  test('jako Sekwencja: krok na każdy odcinek filmu, każdy z Figurą i Torem', async ({ page }) => {
    const at = { x: 0, y: 1.6, z: 0 };
    const flight = {
      id: 'tor-wideo-zapis',
      label: 'Tor z filmu zapis',
      waypoints: [
        { t: 0, at, poseId: 'back-neutral', heading: 0 },
        { t: 1, at: { ...at, x: 0.4 }, poseId: 'back-neutral', heading: 20 },
        { t: 2, at, poseId: 'back-up', heading: 40 },
        { t: 3, at: { ...at, y: 2 }, poseId: 'back-up', heading: 60 },
      ],
      meta: { source: { t: [5, 8] }, confidence: {} },
    };
    await openStudio(page);
    await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
    await page.locator('input[type=file][accept^="application/json"]').setInputFiles({
      name: 'tor-wideo-zapis.clips.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify([flight])),
    });
    const group = page.getByRole('group', { name: 'Zapisz lot z filmu' });
    name = `E2E film ${Date.now()}`;
    await group.getByLabel('Nazwa zapisu z filmu').fill(name);
    await group.getByRole('button', { name: 'Sekwencję', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Zapisano Sekwencję' })).toContainText(`„${name}”: 2 kroki`);

    const sequence = (await api(page, 'GET', '/sequences/')).find((r) => r.label === name);
    const figures = (await api(page, 'GET', '/formations/')).filter((r) => r.label.startsWith(`${name} · `));
    const clips = (await api(page, 'GET', '/clips/')).filter((r) => r.label.startsWith(`${name} · `));
    expect(sequence.data.steps.map((s) => s.figure)).toEqual(figures.sort((a, b) => a.label.localeCompare(b.label)).map((f) => f.slug));
    // Pierwszy krok kończy się pierwszym punktem drugiego: kroki łączą się tak jak na filmie.
    expect(clips.map((c) => c.data.waypoints.length).sort()).toEqual([2, 3]);
    // Każdy odcinek zaczyna się od zera i pamięta swoje sekundy filmu.
    expect(clips.map((c) => c.data.waypoints[0].t)).toEqual([0, 0]);
    expect(clips.map((c) => c.data.meta.source.t).sort()).toEqual([[5, 7], [7, 8]]);
    expect([sequence, ...figures, ...clips].every((r) => r.published === false)).toBe(true);
  });
});
