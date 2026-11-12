/*
 * Zakładka „Wideo" (analiza wideo, Task 5b): szkic z `tools/pose-from-video/draft.mjs` obok suwaków.
 * Bez filmu — cudzych nagrań nie ma w repo, a lista różnic i przyjęcie zależą tylko od analizy
 * (czas filmu 0 s trafia w odcinek, który się od zera zaczyna). Odtwarzanie sprawdza własny film
 * testowy `fixtures/lot.webm` (4 s planszy testowej z ffmpeg, VP8: gra też w Chromium bez H.264).
 */
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';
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

/*
 * Pomocnik lokalny (`tools/pose-from-video/studio.mjs`, tylko serwer deweloperski): link albo plik → odcinki →
 * szkic. Tu udawany przez `page.route`, bo prawdziwy pobiera film z sieci i liczy minutami; jego własne
 * zasady (skąd wolno pytać, jaki adres) sprawdza `studio.test.mjs`.
 */
function fakeHelper(page) {
  const calls = { link: null, upload: null, draft: null };
  let state = { state: 'download' };
  // Szkic liczony z tego, co studio przysłało: Pozycja odcinka z kolanem 120°, Tor z łokciem 10° i lotem w bok.
  const drafted = ({ segments, poses }) => ({
    n: 1,
    poses: [
      {
        ...poses[0],
        id: `${poses[0].id}-wideo-e2e`,
        joints: { ...poses[0].joints, left: { ...poses[0].joints.left, knee: { bend: 120 } } },
        meta: { source: { t: [segments[0].from, segments[0].to], label: poses[0].id }, confidence: { knee_left: 0.9 } },
      },
    ],
    clip: {
      id: 'tor-wideo-e2e',
      waypoints: [
        { t: 0, at: { x: 0, y: 1.5, z: 0 }, poseId: poses[0].id, heading: 0, tune: { joints: { right: { elbow: { bend: 10 } } } } },
        { t: 3, at: { x: 0.8, y: 2.4, z: 0 }, poseId: poses[0].id, heading: 90, tune: { joints: { right: { elbow: { bend: 10 } } } } },
      ],
      meta: { source: { t: [segments[0].from, segments[0].to] }, confidence: { elbow_right: 0.9 } },
    },
  });
  return page
    .route('**/local/video/films**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/draft')) {
        calls.draft = request.postDataJSON();
        state = { state: 'detect', progress: 0.5 };
        await route.fulfill({ status: 202, json: state });
        state = { state: 'drafted', draft: drafted(calls.draft) };
      } else if (request.method() === 'POST') {
        calls.link = request.postDataJSON().url;
        const refused = !calls.link.includes('/p/');
        await route.fulfill(refused ? { status: 400, json: { error: 'Wklej link do jednego filmu.' } } : { status: 201, json: { id: 'abc' } });
      } else if (request.method() === 'PUT') {
        calls.upload = new URL(request.url()).searchParams.get('name');
        await route.fulfill({ status: 201, json: { id: 'abc' } });
      } else {
        await route.fulfill({ json: state });
        if (state.state === 'download') state = { state: 'film', film: '/nie-ma-takiego-filmu.mp4', name: 'DfTest' };
      }
    })
    .then(() => calls);
}

const row = (page, label) => page.locator('.diff__row:not(.diff__head)', { hasText: label });

test('link do filmu: pobranie, odcinek z Pozycją, szkic jako Pozycje i jako Tor', async ({ page }) => {
  const calls = await fakeHelper(page);
  await openStudio(page);
  await page.getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();

  // Profil zamiast filmu: odmowa pomocnika trafia do zakładki, nic się nie pobiera.
  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/ktos/');
  await page.getByRole('button', { name: 'Pobierz', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Wklej link do jednego filmu.');
  await expect(page.locator('.filmpane')).toHaveCount(0);

  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/p/DfTest/');
  await page.getByRole('button', { name: 'Pobierz', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Pobieram film' })).toBeVisible();
  await expect(page.locator('.filmpane video')).toHaveAttribute('src', '/nie-ma-takiego-filmu.mp4');
  expect(calls.link).toBe('https://www.instagram.com/p/DfTest/');

  // Odcinek zaczęty i niezakończony nie daje się policzyć; Pozycja to ta otwarta w studiu.
  const make = page.getByRole('button', { name: 'Zrób szkic' });
  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await expect(make).toBeDisabled();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('3');
  await expect(page.getByLabel('Odcinek 1: Pozycja')).toHaveValue('back-neutral');
  await make.click();
  await expect(page.getByRole('status').filter({ hasText: 'Wykrywam sylwetkę w zaznaczonych odcinkach: 50 %.' })).toBeVisible();

  await expect(page.getByRole('status').filter({ hasText: 'Wzorzec: Neutral Back, odcinek 0–3 s filmu.' })).toBeVisible();
  expect(calls.draft.segments).toEqual([{ from: 0, to: 3, label: 'back-neutral' }]);
  expect(calls.draft.poses.map((p) => p.id)).toEqual(['back-neutral']);
  await expect(row(page, 'Kolana').getByRole('checkbox')).toBeChecked();
  await expect(row(page, 'Łokcie')).toHaveCount(0);

  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · szkic z filmu');
  await page.getByRole('group', { name: 'Szkic jako' }).getByRole('button', { name: 'Tor' }).click();
  await expect(row(page, 'Łokcie')).toHaveCount(1);
  await expect(row(page, 'Kolana')).toHaveCount(0);

  // Tor leci obok filmu jako podgląd; do edytora trafia dopiero na życzenie i jednym krokiem cofnięcia.
  await expect(page.locator('.filmpane__tag')).toHaveText('Awatar · Tor z filmu');
  await expect(page.getByText('Układasz waypoint 1 z 1')).toBeVisible();
  await page.getByRole('button', { name: 'Przenieś Tor do edycji' }).click();
  await expect(page.getByText('Układasz waypoint 1 z 2')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(page.getByText('Układasz waypoint 1 z 1')).toBeVisible();
});

test('film z dysku: do pomocnika idzie dopiero przy szkicu', async ({ page }) => {
  const calls = await fakeHelper(page);
  await openStudio(page);
  await page.getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await page.getByRole('tab', { name: 'Wideo', exact: true }).click();
  await page.locator('input[type=file][accept^="video"]').setInputFiles({ name: 'mój lot.mp4', mimeType: 'video/mp4', buffer: Buffer.from('to nie film') });
  await expect(page.locator('.filmpane video')).toHaveCount(1);
  expect(calls.upload).toBeNull();

  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('2.5');
  await page.getByRole('button', { name: 'Zrób szkic' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Wzorzec: Neutral Back, odcinek 0–2,5 s filmu.' })).toBeVisible();
  expect(calls.upload).toBe('mój lot.mp4');
  await expect(row(page, 'Kolana').getByRole('checkbox')).toBeChecked();
});

test('Tor z filmu: przyciski odtwarzania studia puszczają film, a film i Tor idą jednym zegarem', async ({ page }) => {
  // Tor zaczyna się w 1. sekundzie filmu: punkt 1 to chwila 1 s, punkt 2 to chwila 3 s.
  const flight = {
    id: 'tor-wideo-zegar',
    waypoints: [
      { t: 0, at: { x: 0, y: 1.5, z: 0 }, poseId: 'back-neutral', heading: 0 },
      { t: 2, at: { x: 0.8, y: 2.4, z: 0 }, poseId: 'back-neutral', heading: 90 },
    ],
    meta: { source: { t: [1, 3] }, confidence: {} },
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
  // Inne ujęcie z listwy „Kamera” oddaje kamerę studiu.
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
