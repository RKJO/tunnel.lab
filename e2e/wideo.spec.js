/*
 * Aplikacja „Wideo” (`npm run wideo`, `vite.wideo.config.js` na 127.0.0.1:5190): link albo plik → odcinki → szkic.
 * Pomocnik (`tools/pose-from-video/studio.mjs`) i katalog Pozycji z produkcji udawane przez `page.route`: prawdziwy
 * pobiera film z sieci i liczy minutami; jego własne zasady (skąd wolno pytać, jaki adres) sprawdza `studio.test.mjs`.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER } from './helpers.js';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';

const APP = 'http://127.0.0.1:5190/wideo.html';
// Katalog jak z `/api/poses/` produkcji.
const records = POSES.map((p) => ({ slug: p.id, name: p.name, data: poseToJSON(p) }));

async function fakeHelper(page) {
  const calls = { link: null, upload: null, draft: null };
  let state = { state: 'download' };
  // Szkic liczony z tego, co strona przysłała: Pozycja odcinka z kolanem 120°, Tor z lotem w bok. Pozycje
  // odcinków pomocnik bierze z katalogu sam.
  const drafted = ({ segments, poses = segments.map((s) => records.find((r) => r.slug === s.label).data) }) => ({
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
  await page.route('**/local/video/health', (route) => route.fulfill({ json: { sam: false, key: false, api: null } }));
  await page.route('**/local/video/poses', (route) => route.fulfill({ json: records }));
  await page.route('**/local/video/films**', async (route) => {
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
  });
  await page.goto(APP);
  return calls;
}

// Szuflada kolejki: na komputerze startuje otwarta, a każdy dodany film ją zamyka.
const queue = (page) => page.getByRole('button', { name: /^Kolejka/ });
const tag = (page) => page.locator('.filmpane__tag');

test('link do filmu: pobranie, odcinek z Pozycją, szkic jako Pozycje i jako Tor', async ({ page }) => {
  const calls = await fakeHelper(page);
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'true');
  // Brak SAM i klucza: aplikacja mówi, czego nie zrobi.
  await expect(page.getByText('Szkice nie będą wgrywane: brak klucza WIDEO_API_TOKEN.')).toBeVisible();

  // Profil zamiast filmu: odmowa pomocnika trafia na pasek, nic się nie pobiera.
  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/ktos/');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Wklej link do jednego filmu.');
  await expect(page.locator('.filmpane')).toHaveCount(0);

  await queue(page).click();
  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/p/DfTest/');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Pobieram film' })).toBeVisible();
  await expect(page.locator('.filmpane video')).toHaveAttribute('src', '/nie-ma-takiego-filmu.mp4');
  expect(calls.link).toBe('https://www.instagram.com/p/DfTest/');
  // Bez szkicu nie ma sceny: film zajmuje całe okno.
  await expect(page.locator('canvas')).toHaveCount(0);

  // Odcinek zaczęty i niezakończony nie daje się policzyć.
  const make = page.getByRole('button', { name: 'Zrób szkic' });
  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await expect(make).toBeDisabled();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('3');
  await page.getByLabel('Odcinek 1: Pozycja').selectOption('back-neutral');
  await make.click();
  await expect(page.getByRole('status').filter({ hasText: 'Wykrywam sylwetkę w zaznaczonych odcinkach: 50 %.' })).toBeVisible();

  // Pierwsza scena na programowym WebGL zajmuje stronę na kilka sekund.
  await expect(tag(page)).toHaveText('Awatar · szkic z filmu', FIRST_RENDER);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(calls.draft.segments).toEqual([{ from: 0, to: 3, label: 'back-neutral' }]);
  expect(calls.draft.poses).toBeUndefined();

  // Tor leci obok filmu; bez kamery filmu nie ma czego nakładać.
  await page.getByRole('group', { name: 'Szkic jako' }).getByRole('button', { name: 'Tor' }).click();
  await expect(tag(page)).toHaveText('Awatar · Tor z filmu');
  await expect(page.getByRole('button', { name: 'Nałóż film' })).toHaveCount(0);
  await page.getByRole('group', { name: 'Szkic jako' }).getByRole('button', { name: 'Pozycje' }).click();
  await expect(tag(page)).toHaveText('Awatar · szkic z filmu');
});

test('film z dysku: do pomocnika idzie dopiero przy szkicu', async ({ page }) => {
  const calls = await fakeHelper(page);
  await page.locator('input[type=file][accept^="video"]').setInputFiles({ name: 'mój lot.mp4', mimeType: 'video/mp4', buffer: Buffer.from('to nie film') });
  await expect(page.locator('.filmpane video')).toHaveCount(1);
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'false');
  expect(calls.upload).toBeNull();

  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('2.5');
  await page.getByRole('button', { name: 'Zrób szkic' }).click();
  await expect(tag(page)).toHaveText('Awatar · szkic z filmu', FIRST_RENDER);
  expect(calls.upload).toBe('mój lot.mp4');
  expect(calls.draft.segments).toEqual([{ from: 0, to: 2.5, label: POSES[0].id }]);
});

test('katalog Pozycji: kopia offline i wbudowany pokazane w nagłówku', async ({ page }) => {
  await fakeHelper(page);
  await expect(page.getByText('Pozycje z kopii offline')).toHaveCount(0);
  await expect(page.getByText('Pozycje wbudowane')).toHaveCount(0);
  await page.route('**/local/video/poses', (route) => route.fulfill({ json: records, headers: { 'X-Wideo-Stale': '1' } }));
  await page.reload();
  await expect(page.getByText('Pozycje z kopii offline')).toBeVisible();
  await page.route('**/local/video/poses', (route) => route.fulfill({ status: 502, json: { error: 'brak połączenia' } }));
  await page.reload();
  await expect(page.getByText('Pozycje wbudowane')).toBeVisible();
});
