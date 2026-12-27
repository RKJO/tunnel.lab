/*
 * Aplikacja „Wideo” (`npm run wideo`, `vite.wideo.config.js` na 127.0.0.1:5190): link albo plik → odcinki → szkic,
 * kolejka w szufladzie, wskazanie flyera na filmie.
 * Pomocnik (`tools/pose-from-video/studio.mjs`) i katalog Pozycji z produkcji udawane przez `page.route`: prawdziwy
 * pobiera film z sieci i liczy minutami; jego własne zasady (skąd wolno pytać, jaki adres) sprawdza `studio.test.mjs`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { FIRST_RENDER } from './helpers.js';
import { POSES } from '../src/poses/index.js';
import { poseToJSON } from '../src/poses/schema.js';

// Inny port, gdy 5190 zajmuje druga kopia repo (`WIDEO_URL=http://127.0.0.1:5191/wideo.html`).
const APP = process.env.WIDEO_URL ?? 'http://127.0.0.1:5190/wideo.html';
// Katalog jak z `/api/poses/` produkcji.
const records = POSES.map((p) => ({ slug: p.id, name: p.name, data: poseToJSON(p) }));

// Szkic liczony z odcinków zlecenia: Pozycja odcinka z kolanem 120°, Tor z lotem w bok. Pozycje odcinków
// pomocnik bierze z katalogu sam.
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

/**
 * Udawany pomocnik. `films` to jego zlecenia (test może je zmieniać w trakcie, jak pomocnik liczący w tle);
 * lista oddaje szkic jako `{ kind, n }`, pytanie o jeden film cały. Sam z siebie kończy pobieranie i szkic
 * szybki: każdy z tych stanów oddaje w dwóch listach z rzędu, więc strona, która pyta co sekundę, pokazuje go
 * co najmniej sekundę. `frames` to klatki `keypoints.json` każdego zlecenia, `poses` odpowiedź z katalogiem Pozycji.
 */
async function fakeHelper(page, { films = [], frames = [], key = false, poses = (route) => route.fulfill({ json: records }) } = {}) {
  const calls = { link: null, upload: null, draft: null, send: null, cancel: [], move: [] };
  const served = new Map(); // id → ile list oddało jego stan przejściowy
  const brief = ({ draft, ...job }) => ({ ...job, draft: draft && { kind: draft.kind, n: draft.n } });
  await page.route('**/local/video/health', (route) => route.fulfill({ json: { sam: false, key, api: key ? 'https://app.made4.pl' : null } }));
  await page.route('**/local/video/poses', poses);
  await page.route('**/keypoints.json', (route) => route.fulfill({ json: { frames } }));
  await page.route('**/local/video/films**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const [id, action] = url.pathname.split('/').slice(4);
    const job = films.find((f) => f.id === id);
    const method = request.method();
    if (action === 'draft') {
      calls.draft = request.postDataJSON();
      Object.assign(job, calls.draft, { state: 'detect', progress: 0.5, position: 0, draft: null });
      await route.fulfill({ status: 202, json: brief(job) });
    } else if (action === 'upload') {
      // Jak pomocnik po udanym wgraniu Sekwencji z jednym odcinkiem: Tor, Figura, Sekwencja.
      calls.send = request.postDataJSON();
      const name = calls.send.name || job.name;
      const step = `${name} · 1. ${job.segments[0].label}`;
      Object.assign(job, {
        upload: { ...calls.send, state: 'uploaded', text: `Zapisano Sekwencję „${name}”: 1 krok, każdy z Figurą i Torem.` },
        sent: [{ kind: 'track', slug: 't', label: step }, { kind: 'figure', slug: 'f', label: step }, { kind: 'sequence', slug: 's', label: name }],
      });
      await route.fulfill({ json: job });
    } else if (action === 'move') {
      calls.move.push([id, request.postDataJSON().index]);
      await route.fulfill({ json: brief(job) });
    } else if (method === 'DELETE') {
      calls.cancel.push(id);
      await route.fulfill({ json: brief(Object.assign(job, { state: 'cancelled', position: -1 })) });
    } else if (method === 'POST') {
      calls.asked = request.postDataJSON();
      calls.link = calls.asked.url;
      const refused = !calls.link.includes('/p/');
      if (!refused) films.push({ id: 'abc', position: -1, state: 'download' });
      await route.fulfill(refused ? { status: 400, json: { error: 'Wklej link do jednego filmu.' } } : { status: 201, json: { id: 'abc' } });
    } else if (method === 'PUT') {
      calls.upload = url.searchParams.get('name');
      films.push({ id: 'abc', position: -1, state: 'film', film: '/nie-ma-takiego-filmu.mp4', name: 'plik' });
      await route.fulfill({ status: 201, json: { id: 'abc' } });
    } else if (id) {
      await route.fulfill({ json: job });
    } else {
      await route.fulfill({ json: films.map(brief) });
      for (const f of films.filter((f) => ['download', 'detect'].includes(f.state))) {
        served.set(f.id, (served.get(f.id) ?? 0) + 1);
        if (served.get(f.id) < 2) continue;
        served.delete(f.id);
        if (f.state === 'download') Object.assign(f, { state: 'film', film: '/nie-ma-takiego-filmu.mp4', name: 'DfTest' });
        else Object.assign(f, { state: 'drafted', position: -1, draft: { kind: 'quick', ...drafted(f) } });
      }
    }
  });
  await page.goto(APP);
  return calls;
}

// Szuflada kolejki: na komputerze startuje otwarta, a film postawiony na scenie ją zamyka.
const queue = (page) => page.getByRole('button', { name: /^Kolejka/ });
const drawer = (page) => page.getByRole('complementary', { name: 'Kolejka' });
const tag = (page) => page.locator('.filmpane__tag');
const view = (page, name) => page.getByRole('group', { name: 'Porównanie' }).getByRole('button', { name });
const status = (page, text) => page.getByRole('status').filter({ hasText: text });
const lot = fileURLToPath(new URL('./fixtures/lot.webm', import.meta.url));

test('link do filmu: pobranie, odcinek z Pozycją, szkic jako Pozycje i jako Tor', async ({ page }) => {
  const calls = await fakeHelper(page);
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'true');
  // Brak SAM i klucza: aplikacja mówi, czego nie zrobi.
  await expect(page.getByText('Szkice nie będą wgrywane: brak klucza WIDEO_API_TOKEN.')).toBeVisible();

  // Profil zamiast filmu: odmowa pomocnika zostaje w szufladzie pod linkiem, nic się nie pobiera.
  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/ktos/');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(drawer(page).getByRole('alert')).toHaveText('Wklej link do jednego filmu.');
  await expect(page.locator('.filmpane')).toHaveCount(0);
  await expect(queue(page)).toHaveText('Kolejka · 0');

  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/p/DfTest/');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(status(page, 'Pobieranie filmu')).toBeVisible();
  await expect(page.locator('.filmpane video')).toHaveAttribute('src', '/nie-ma-takiego-filmu.mp4');
  await expect(queue(page)).toHaveText('Kolejka · 1');
  expect(calls.link).toBe('https://www.instagram.com/p/DfTest/');
  // Bez szkicu nie ma sceny: film zajmuje całe okno.
  await expect(page.locator('.scene-canvas')).toHaveCount(0);

  // Odcinek zaczęty i niezakończony nie daje się policzyć.
  const make = page.getByRole('button', { name: 'Zrób szkic' });
  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await expect(make).toBeDisabled();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('3');
  await page.getByLabel('Odcinek 1: Pozycja').selectOption('back-neutral');
  await make.click();
  await expect(status(page, 'Szkic szybki · wykrywanie sylwetki · 50 %')).toBeVisible();
  // Liczący się film stoi też na przycisku zamkniętej kolejki.
  await expect(queue(page)).toContainText('DfTest · 50 %');

  // Pierwsza scena na programowym WebGL zajmuje stronę na kilka sekund.
  await expect(tag(page)).toHaveText('Awatar · Tor z filmu', FIRST_RENDER);
  await expect(page.locator('.scene-canvas')).toHaveCount(1);
  // Bez wskazanego flyera i z krokiem domyślnym; Pozycji strona nie wysyła.
  expect(calls.draft).toEqual({ segments: [{ from: 0, to: 3, label: 'back-neutral' }], focus: null, every: null, upload: { as: 'track', name: '' } });
  // Bez SAM pomocnik kończy na szkicu szybkim.
  await expect(page.locator('.wapp__draft')).toHaveText('szkic szybki');

  // Tor leci obok filmu; bez kamery filmu awatar stałby gdzie indziej niż flyer, więc nie ma czego nakładać.
  await expect(view(page, 'Obok')).toHaveAttribute('aria-pressed', 'true');
  await expect(view(page, 'Linia')).toBeDisabled();
  await expect(view(page, 'Nałożone')).toBeDisabled();
  await page.getByRole('group', { name: 'Szkic jako' }).getByRole('button', { name: 'Pozycje' }).click();
  await expect(tag(page)).toHaveText('Awatar · szkic z filmu');
  await page.getByRole('group', { name: 'Szkic jako' }).getByRole('button', { name: 'Tor' }).click();
  await expect(tag(page)).toHaveText('Awatar · Tor z filmu');
});

test('film z dysku: do pomocnika idzie dopiero przy szkicu', async ({ page }) => {
  const calls = await fakeHelper(page);
  await page.locator('input[type=file][accept^="video"]').setInputFiles({ name: 'mój lot.mp4', mimeType: 'video/mp4', buffer: Buffer.from('to nie film') });
  await expect(page.locator('.filmpane video')).toHaveCount(1);
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(status(page, 'Film gotowy · zaznacz odcinki')).toBeVisible();
  expect(calls.upload).toBeNull();

  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('2.5');
  await page.getByRole('button', { name: 'Zrób szkic' }).click();
  await expect(tag(page)).toHaveText('Awatar · Tor z filmu', FIRST_RENDER);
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

test('strona otwarta ponownie: szkic czeka na katalog Pozycji z produkcji', async ({ page }) => {
  // Pozycja, której nie ma w katalogu wbudowanym. Produkcja odpowiada wolniej niż pomocnik z listą zleceń,
  // więc szkic jest pod ręką, zanim strona zna Pozycję, od której go liczono.
  const own = { slug: 'tylko-z-produkcji', name: 'Tylko z produkcji', data: { ...records[0].data, id: 'tylko-z-produkcji', name: 'Tylko z produkcji' } };
  const segments = [{ from: 7, to: 17, label: own.slug }];
  const films = [{ id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film: '/nie-ma-takiego-filmu.mp4', segments, draft: { kind: 'accurate', ...drafted({ segments, poses: [own.data] }) } }];
  await fakeHelper(page, {
    films,
    poses: async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.fulfill({ json: [...records, own] });
    },
  });
  // Szkic staje na scenie (film stoi przed odcinkiem, więc awatar jest poza nim), bez błędu o brakującej Pozycji.
  await expect(page.locator('.scene-canvas')).toHaveCount(1, FIRST_RENDER);
  await expect(page.locator('.wapp__draft')).toHaveText('szkic dokładny');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Odcinek 1: Pozycja')).toHaveValue(own.slug);
});

test('kolejka: szkic szybki, potem dokładny; strona otwarta ponownie pokazuje tę samą kolejkę', async ({ page }) => {
  // Powiadomienia przeglądarki: udawane, żeby dało się na nie pozwolić i policzyć wysłane.
  await page.addInitScript(() => {
    window.__notes = [];
    window.Notification = class {
      static permission = 'default';
      static requestPermission = async () => (window.Notification.permission = 'granted');
      constructor(title, { body }) {
        window.__notes.push(`${title}: ${body}`);
      }
    };
  });
  const segments = [{ from: 7, to: 17, label: 'back-neutral' }];
  const films = [
    { id: 'aaa', position: 0, state: 'body3d', progress: 0.41, eta: 2100, name: 'RealFly back fly', film: '/nie-ma-takiego-filmu.mp4', segments, focus: { t: 7.3, x: 640, y: 360 }, every: 3, draft: { kind: 'quick', ...drafted({ segments }) } },
    { id: 'bbb', position: 1, state: 'queued', progress: 0, eta: null, name: 'Head-down AXIS', film: '/drugi.mp4', segments },
    { id: 'ccc', position: 2, state: 'queued', progress: 0, eta: null, name: 'Belly 4-way', film: '/trzeci.mp4', segments },
  ];
  const calls = await fakeHelper(page, { films });
  const row = (name) => drawer(page).getByRole('listitem').filter({ hasText: name });
  const whole = async () => {
    await expect(queue(page)).toHaveText(/Kolejka · 3.*RealFly back fly · 41 % · ~35 min/, FIRST_RENDER);
    await expect(drawer(page)).toContainText('3 filmy · 1 się liczy');
    await expect(row('RealFly back fly')).toContainText('Szkic dokładny · SAM 3D Body · 41 %');
    await expect(row('RealFly back fly')).toContainText('zostało ok. 35 min · szkic szybki, dokładny w toku');
    await expect(row('Head-down AXIS')).toContainText('Czeka · następny w kolejce');
    await expect(row('Belly 4-way')).toContainText('Czeka · 3. w kolejce');
    // Liczące się zlecenie wraca na scenę ze swoim szkicem i ustawieniami.
    await expect(page.locator('.scene-canvas')).toHaveCount(1, FIRST_RENDER);
    await expect(page.locator('.wapp__draft')).toHaveText('szkic szybki, dokładny w toku');
    await expect(page.getByLabel('Odcinek 1: początek w sekundach')).toHaveValue('7');
    await expect(page.getByLabel('Szybciej: SAM co trzecią klatkę')).toBeChecked();
    await expect(status(page, 'Flyer wskazany w 7,3 s filmu. Szkic śledzi tego flyera.')).toHaveCount(1);
  };
  await whole();
  await page.reload();
  await whole();

  // Kolejność czekających (pomocnik liczy miejsca od następnego) i anulowanie.
  await expect(row('Head-down AXIS').getByRole('button', { name: 'Wyżej: Head-down AXIS' })).toBeDisabled();
  await expect(row('Belly 4-way').getByRole('button', { name: 'Niżej: Belly 4-way' })).toBeDisabled();
  await row('Head-down AXIS').getByRole('button', { name: 'Niżej: Head-down AXIS' }).click();
  await row('Belly 4-way').getByRole('button', { name: 'Wyżej: Belly 4-way' }).click();
  await expect.poll(() => calls.move).toEqual([['bbb', 1], ['ccc', 0]]);
  await row('Belly 4-way').getByRole('button', { name: 'Anuluj: Belly 4-way' }).click();
  await expect(row('Belly 4-way')).toContainText('Anulowany');
  expect(calls.cancel).toEqual(['ccc']);

  // Koniec zlecenia bez zgody na powiadomienia: tylko stan w kolejce.
  Object.assign(films[1], { state: 'error', position: -1, error: 'W odcinku 7–17 s nie widać sylwetki.' });
  await expect(row('Head-down AXIS')).toContainText('Nie udało się');
  await expect(row('Head-down AXIS')).toContainText('Przesuń odcinek na osi czasu i kliknij „Zrób szkic”.');
  await expect(row('Head-down AXIS')).toContainText('W odcinku 7–17 s nie widać sylwetki.');
  expect(await page.evaluate(() => window.__notes)).toEqual([]);

  // Szkic dokładny podmienia szybki sam; po zgodzie koniec zgłasza też przeglądarka.
  await drawer(page).getByRole('button', { name: 'Powiadom mnie, gdy szkic będzie gotowy' }).click();
  Object.assign(films[0], { state: 'drafted', position: -1, progress: 0, eta: null, draft: { kind: 'accurate', ...drafted({ segments }), n: 2 } });
  await expect(row('RealFly back fly')).toContainText('Gotowy · szkic dokładny');
  await expect(row('RealFly back fly')).not.toContainText('dokładny w toku');
  await expect(page.locator('.wapp__draft')).toHaveText('szkic dokładny');
  await expect(queue(page)).toHaveText('Kolejka · 3');
  await expect.poll(() => page.evaluate(() => window.__notes)).toEqual(['Szkic gotowy: RealFly back fly']);

  // Inne zlecenie z kolejki staje na scenie ze swoimi ustawieniami.
  await row('Head-down AXIS').getByRole('button', { name: 'Head-down AXIS', exact: true }).click();
  await expect(queue(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.filmpane video')).toHaveAttribute('src', '/drugi.mp4');
  await expect(page.getByRole('alert')).toHaveText('W odcinku 7–17 s nie widać sylwetki. Przesuń odcinek na osi czasu i kliknij „Zrób szkic”.');
  await expect(page.getByLabel('Szybciej: SAM co trzecią klatkę')).not.toBeChecked();
});

test('wskazanie flyera: klik na zatrzymanym filmie idzie do pomocnika w pikselach filmu', async ({ page }) => {
  // Klatka `keypoints.json` z chwili 0: 17 pewnie widzianych punktów, czyli 12 kości sylwetki.
  const kps = Array.from({ length: 26 }, (_, k) => [40 + 10 * k, 30 + 6 * k, k < 17 ? 0.9 : 0.1]);
  const calls = await fakeHelper(page, { frames: [{ i: 0, t: 0, kps, persons: [] }, { i: 3, t: 0.1, kps: null, persons: [] }] });
  await page.locator('input[type=file][accept^="video"]').setInputFiles(lot);
  const film = page.locator('.filmpane video');
  await expect.poll(() => film.evaluate((v) => v.videoWidth)).toBeGreaterThan(0);
  const { w, h } = await film.evaluate((v) => ({ w: v.videoWidth, h: v.videoHeight }));
  await page.getByRole('button', { name: 'Początek odcinka' }).click();
  await page.getByLabel('Odcinek 1: koniec w sekundach').fill('3');

  // Esc wychodzi z trybu bez wskazania.
  const point = page.getByRole('button', { name: 'Wskaż flyera' });
  await point.click();
  await expect(point).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(point).toHaveAttribute('aria-pressed', 'false');

  // Klik w ćwierci szerokości i połowie wysokości kadru; film jest wpisany w okno, więc obok niego są pasy.
  await point.click();
  const box = await film.boundingBox();
  const scale = Math.min(box.width / w, box.height / h);
  const left = box.x + (box.width - w * scale) / 2;
  await page.mouse.click(left + (w * scale) / 4, box.y + box.height / 2);
  await expect(point).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.flyerpick__mark')).toBeVisible();
  await expect(status(page, 'Kliknij „Zrób szkic”, żeby szkic śledził tego flyera.')).toBeVisible();

  await page.getByRole('button', { name: 'Zrób szkic' }).click();
  await expect(tag(page)).toHaveText('Awatar · Tor z filmu', FIRST_RENDER);
  expect(calls.upload).toBe('lot.webm');
  expect(calls.draft.focus.t).toBe(0);
  expect(Math.abs(calls.draft.focus.x - w / 4)).toBeLessThanOrEqual(1);
  expect(Math.abs(calls.draft.focus.y - h / 2)).toBeLessThanOrEqual(1);
  // Szkic gotowy: na filmie stoi sylwetka osoby, którą śledzi.
  await expect(page.locator('.flyerpick line')).toHaveCount(12);
  await expect(status(page, 'Szkic śledzi tego flyera.')).toBeVisible();
});

test('oś czasu: klatki filmu, przeciągane końce odcinka, najsłabszy staw; nieudane zlecenie idzie ponownie', async ({ page }) => {
  const segments = [{ from: 0.2, to: 3.2, label: 'back-neutral' }];
  const sure = [0.2, 1.7, 3.2].map((t) => ({ t, joint: 'shoulder_left', sure: t > 1 ? 0.8 : 0.35 }));
  const film = '/e2e/fixtures/lot.webm';
  const films = [
    { id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film, segments, draft: { kind: 'accurate', ...drafted({ segments }), sure } },
    { id: 'bbb', position: -1, state: 'error', progress: 0, eta: null, name: 'Drugi', film, segments, error: 'Tryb dokładny się nie udał (kod 1).' },
    { id: 'ccc', position: -1, state: 'error', progress: 0, eta: null, name: 'Bez pliku', error: 'Nie udało się pobrać filmu.' },
  ];
  const calls = await fakeHelper(page, { films });
  const row = (name) => drawer(page).getByRole('listitem').filter({ hasText: name });
  await expect(row('Bez pliku')).toContainText('Sprawdź link albo dodaj film z pliku.', FIRST_RENDER);
  await expect(row('Bez pliku').getByRole('button', { name: /Ponów/ })).toHaveCount(0);
  await row('Drugi').getByRole('button', { name: 'Ponów: Drugi' }).click();
  await expect.poll(() => calls.draft?.segments).toEqual(segments);
  await page.getByRole('button', { name: 'Zamknij kolejkę' }).click();

  // Zmiana chwili filmu zmienia podpis: najpierw słaby bark, dalej pewny.
  const clock = page.locator('.wapp__clock');
  await expect(clock).toContainText('lewy bark 0,35', FIRST_RENDER);
  await expect(page.locator('.wapp__sure--low')).toHaveCount(1);
  await page.locator('.filmpane video').evaluate((el) => (el.currentTime = 1.7));
  await expect(clock).toContainText('lewy bark 0,80');
  // Klatki: pasek nie jest pusty na obu końcach.
  const drawn = (x) => page.locator('.wapp__axis canvas').evaluate((c, at) => c.getContext('2d').getImageData(Math.floor(c.width * at), 40, 1, 1).data[3], x);
  await expect.poll(() => drawn(0.02)).toBe(255);
  await expect.poll(() => drawn(0.98)).toBe(255);

  // Koniec odcinka myszą na 2 s (połowa czterosekundowego filmu), początek strzałką.
  const from = page.getByRole('slider', { name: 'Odcinek 1: początek' });
  const axis = await page.locator('.wapp__axis canvas').boundingBox();
  const y = axis.y + axis.height / 2;
  await page.mouse.move(axis.x + axis.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(axis.x + axis.width * 0.5, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByLabel('Odcinek 1: koniec w sekundach')).toHaveValue(/^(1\.9|2|2\.1)$/);
  await from.press('ArrowRight');
  await expect(page.getByLabel('Odcinek 1: początek w sekundach')).toHaveValue('0.3');
  await expect.poll(() => page.locator('.filmpane video').evaluate((el) => el.currentTime)).toBeCloseTo(0.3, 1);
});

test('porównanie: linia przeciągana myszą i strzałkami, obok, nałożone', async ({ page }) => {
  const segments = [{ from: 0.2, to: 3.2, label: 'back-neutral' }];
  const draft = drafted({ segments });
  draft.clip.eye = { aspect: 1.5, keys: [{ t: 0, shot: 0, at: [4, 1.5, 0], turn: [0, 0.7071, 0, 0.7071], fov: 40 }] };
  const films = [{ id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film: '/e2e/fixtures/lot.webm', segments, draft: { kind: 'accurate', ...draft } }];
  await fakeHelper(page, { films });
  const canvas = page.locator('.scene-canvas');
  const video = page.locator('.filmpane video');
  const line = page.getByRole('slider', { name: 'Linia między filmem a awatarem' });
  await expect(view(page, 'Linia')).toHaveAttribute('aria-pressed', 'true', FIRST_RENDER);
  await expect(line).toHaveValue('50');
  await page.getByRole('button', { name: 'Zamknij kolejkę' }).click(); // na starcie szuflada przykrywa kadr
  // Awatar leży na filmie: to samo miejsce, a widać go tylko na prawo od linii.
  const film = await video.boundingBox();
  expect(await canvas.boundingBox()).toEqual(film);
  await expect(canvas).toHaveCSS('clip-path', 'inset(0px 0px 0px 50%)');
  // Film stał przed szkicem: przechodzi na jego początek.
  await expect.poll(() => video.evaluate((el) => el.currentTime)).toBeCloseTo(0.2, 1);

  const y = film.y + film.height / 2;
  await page.mouse.move(film.x + film.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(film.x + film.width / 4, y, { steps: 3 });
  await page.mouse.up();
  await expect(line).toHaveValue(/^2[45]$/);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect(line).toHaveValue('1');
  await expect(canvas).toHaveCSS('clip-path', 'inset(0px 0px 0px 1%)');

  await view(page, 'Nałożone').click();
  await expect(line).toHaveCount(0);
  await expect(canvas).toHaveCSS('mix-blend-mode', 'screen');
  expect(await canvas.boundingBox()).toEqual(await video.boundingBox());

  await view(page, 'Obok').click();
  await expect(tag(page)).toBeVisible();
  const left = await page.locator('.filmpane').boundingBox();
  await expect.poll(async () => (await canvas.boundingBox()).x).toBeGreaterThanOrEqual(left.x + left.width - 1);
});

test('wgrywanie: wybór „Sekwencja” idzie ze szkicem, „Wgraj teraz” pokazuje rekordy wgrane na produkcję', async ({ page }) => {
  const segments = [{ from: 7, to: 17, label: 'back-neutral' }];
  const films = [{ id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film: '/nie-ma-takiego-filmu.mp4', segments, draft: { kind: 'quick', ...drafted({ segments }) } }];
  const calls = await fakeHelper(page, { films, key: true });
  // Szuflada kolejki startuje otwarta i zasłania pas ustawień.
  await queue(page).click();
  const as = page.getByLabel('Po policzeniu wgraj jako');
  await expect(as).toHaveValue('track');
  await as.selectOption('sequence');
  await page.getByLabel('Nazwa w bibliotece').fill('Mój lot');

  await page.getByRole('button', { name: 'Zrób szkic' }).click();
  await expect.poll(() => calls.draft?.upload).toEqual({ as: 'sequence', name: 'Mój lot' });
  // Szkic szybki wraca sam (udawany pomocnik); „Wgraj teraz” wysyła go od razu.
  await page.getByRole('button', { name: 'Wgraj teraz' }).click();
  expect(calls.send).toEqual({ as: 'sequence', name: 'Mój lot' });
  await expect(status(page, 'Zapisano Sekwencję „Mój lot”: 1 krok, każdy z Figurą i Torem. Nieopublikowane: publikujesz w studiu.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Wgrane rekordy' }).getByRole('listitem')).toHaveText([
    'Tor „Mój lot · 1. back-neutral”',
    'Figura „Mój lot · 1. back-neutral”',
    'Sekwencja „Mój lot”',
  ]);
});

test('wgrywanie bez klucza: kontrolki wyłączone, jedno zdanie dlaczego', async ({ page }) => {
  const segments = [{ from: 7, to: 17, label: 'back-neutral' }];
  const films = [{ id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film: '/nie-ma-takiego-filmu.mp4', segments, draft: { kind: 'quick', ...drafted({ segments }) } }];
  await fakeHelper(page, { films });
  await expect(page.getByText('Bez klucza WIDEO_API_TOKEN szkic zostaje na tym komputerze.')).toBeVisible();
  await expect(page.getByLabel('Po policzeniu wgraj jako')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Wgraj teraz' })).toBeDisabled();
});

test('rolka 9:16: podpis, nagranie z ekranu porównania, plik MP4; nic nie wychodzi z komputera', async ({ page }) => {
  // Kroje pisma strona bierze z Google jak dotąd; poza tym nic nie pyta obcych adresów.
  const outside = [];
  page.on('request', (r) => !/^(blob:|data:|https:\/\/fonts\.)/.test(r.url()) && new URL(r.url()).host !== new URL(APP).host && outside.push(r.url()));
  const segments = [{ from: 0.2, to: 0.7, label: 'back-neutral' }];
  const draft = drafted({ segments });
  draft.clip.waypoints[1].t = 0.5;
  const films = [{ id: 'aaa', position: -1, state: 'drafted', progress: 0, eta: null, name: 'Lot', film: '/e2e/fixtures/lot.webm', segments, draft: { kind: 'accurate', ...draft } }];
  await fakeHelper(page, { films });
  const open = page.getByRole('button', { name: 'Rolka 9:16' });
  await expect(open).toBeDisabled(FIRST_RENDER); // szkic bez kamery filmu
  draft.clip.eye = { aspect: 1.5, keys: [{ t: 0, shot: 0, at: [4, 1.5, 0], turn: [0, 0.7071, 0, 0.7071], fov: 40 }] };
  await page.reload();
  await expect(open).toBeEnabled(FIRST_RENDER);
  await page.getByRole('button', { name: 'Zamknij kolejkę' }).click();
  const canvas = page.locator('.scene-canvas canvas');
  const size = () => canvas.evaluate((c) => [c.width, c.height]);
  const before = await size();

  // Esc przerywa nagranie, płótno wraca do rozmiaru okna.
  const dialog = page.getByRole('dialog', { name: 'Rolka 9:16' });
  await open.click();
  await expect(dialog.getByLabel('Podpis')).toHaveValue(POSES.find((p) => p.id === 'back-neutral').name);
  await dialog.getByRole('button', { name: 'Nagraj' }).click();
  // Rozgrzewka rysuje 30 klatek jednym ciągiem: na programowym WebGL odczyt płótna czeka na nią kilkanaście sekund.
  await expect.poll(size, { timeout: 60_000 }).toEqual([1080, 720]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(size).toEqual(before);

  await open.click();
  await dialog.getByLabel('Podpis').fill('Pierwszy back');
  await dialog.getByRole('button', { name: 'Nagraj' }).click();
  const save = dialog.getByRole('link', { name: 'Zapisz MP4' });
  await expect(dialog.getByText('Twarze i logo FlySpot z filmu zostają na rolce.')).toBeVisible();
  // Szkic dokładny gotowy w trakcie nagrywania czeka na jego koniec: nie przerywa rolki.
  Object.assign(films[0].draft, { n: 2, name: 'dokładniejszy' });
  await expect(save.or(dialog.getByRole('alert'))).toBeVisible({ timeout: 120_000 });
  expect(outside).toEqual([]);
  if (await dialog.getByRole('alert').isVisible()) {
    // Chromium Playwrighta bywa bez H.264, jak w export.spec.js.
    await expect(dialog.getByRole('alert')).toContainText('H.264');
    test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
  }
  const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(file.suggestedFilename()).toMatch(/^tunnel-lab-rolka-9x16-\d{8}-\d{4}\.mp4$/);
  expect(readFileSync(await file.path()).includes('avc1')).toBe(true);
  await expect.poll(() => dialog.getByLabel('Podgląd rolki').evaluate((v) => [v.videoWidth, v.videoHeight])).toEqual([1080, 1920]);
});

test('wycinek długiego filmu: od, do i dwa widoki idą z linkiem, po dodaniu pola wracają do pustych', async ({ page }) => {
  const calls = await fakeHelper(page);
  await page.getByLabel('Link do filmu').fill('https://www.instagram.com/p/DfZawody/');
  await page.getByLabel('Wycinek od').fill('3:56:10');
  await page.getByLabel('Wycinek do').fill('3:56:38');
  await page.getByLabel('Dwa widoki obok siebie').check();
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect.poll(() => calls.asked).toEqual({ url: 'https://www.instagram.com/p/DfZawody/', from: '3:56:10', to: '3:56:38', split: true });
  await queue(page).click();
  await expect(page.getByLabel('Wycinek od')).toHaveValue('');
  await expect(page.getByLabel('Dwa widoki obok siebie')).not.toBeChecked();
});
