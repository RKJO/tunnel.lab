/*
 * Publiczny player (strona Made4, D12): niezalogowany na app.made4.pl ogląda opublikowane loty,
 * bez edycji, z „Umów zajęcia”. Rekord zakłada i sprząta zalogowany instruktor przez API,
 * a oglądanie idzie na tej samej stronie po wyczyszczeniu ciasteczek sesji.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER, logIn, showLibrary } from './helpers.js';
import { api, makeFigure, makeTrack, drop, dropLeftovers } from './api.js';

/** Pasek ikon playera i otwieranie jego tematów po nazwie. */
const railOf = (page) => {
  const rail = page.getByRole('navigation', { name: 'Widok' });
  return { rail, open: (name) => rail.getByRole('button', { name, exact: true }).click() };
};

test.describe('publiczny player', () => {
  test.beforeEach(async ({ page }) => {
    await logIn(page);
    await dropLeftovers(page);
    await page.context().clearCookies();
  });

  test('z lang=en player mówi po angielsku i wraca na angielską stronę', async ({ page }) => {
    await logIn(page);
    const label = `Public ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}&lang=en`);
      await expect(page.locator('.viewer__title h1')).toHaveText(label, FIRST_RENDER);
      await expect(page.locator('.viewer__title span')).toHaveText('Track · Neutral Belly');
      await expect(page.getByRole('link', { name: 'Back to the library' })).toHaveAttribute('href', 'https://made4.pl/en/library/#horizontal');
      await expect(page.getByRole('link', { name: 'Book a session' })).toHaveAttribute('href', /made4\.pl\/en\/\?.*#zgloszenie$/);
      await expect(page.getByRole('navigation', { name: 'View' }).getByRole('button')).toHaveText(['Camera', 'Scenery', 'Layers', 'Avatar', 'Light', 'How it works']);
      // Przełącznik przeładowuje ten sam lot po polsku.
      await page.getByRole('link', { name: 'Polska wersja' }).click();
      await expect(page.locator('.viewer__title span')).toHaveText('Tor · Neutral Belly', FIRST_RENDER);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('anonim otwiera opublikowany Tor z linku i ogląda go w playerze dla widza', async ({ page }) => {
    await logIn(page);
    const label = `Publiczny ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);

      // Nakładka widza (makieta 25.12): nazwa Toru, jego Pozycja, powrót do biblioteki i „Umów zajęcia”.
      await expect(page.locator('.viewer__title h1')).toHaveText(label, FIRST_RENDER);
      await expect(page.locator('.viewer__title span')).toHaveText('Tor · Neutral Belly');
      await expect(page.getByRole('link', { name: 'Wróć do biblioteki' })).toHaveAttribute('href', 'https://made4.pl/biblioteka/#horizontal');
      const book = page.getByRole('link', { name: 'Umów zajęcia' });
      await expect(book).toHaveAttribute('href', `https://made4.pl/?utm_source=tunnel.lab&utm_medium=player&utm_content=${slug}#zgloszenie`);
      await expect(page.getByRole('slider', { name: 'Czas' })).toBeVisible();
      // Pasek ikon: naraz otwarty jest jeden temat, a wybór opcji go nie zamyka. Podpowiedź gaśnie po dotknięciu.
      const { rail, open } = railOf(page);
      await expect(rail.getByRole('button')).toHaveText(['Kamera', 'Sceneria', 'Warstwy', 'Awatar', 'Światło', 'Jak działa']);
      const hint = page.getByText('Przeciągnij, żeby obrócić');
      await expect(hint).toBeVisible();
      await open('Awatar');
      const avatars = page.getByRole('group', { name: 'Awatar' });
      await expect(avatars.getByRole('button')).toHaveText(['Czarny', 'Czerwony', 'Manekin']);
      await avatars.getByRole('button', { name: 'Czerwony' }).click();
      await expect(avatars.getByRole('button', { name: 'Czerwony' })).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(avatars).toHaveCount(0);
      await expect(hint).toHaveCount(0);

      // Moc światła: suwak jak w studiu, zapamiętany w `tunnel.scenery`.
      await open('Światło');
      const light = page.getByRole('slider', { name: 'Moc światła' });
      await light.fill('180');
      await expect(page.locator('.viewer__light output')).toHaveText('180%');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tunnel.scenery')).light)).toBe(1.8);
      await page.keyboard.press('Escape');

      // Warstwy jak w studiu (właściciel 28.10): Szyba włączona, Linie i Tor nie. Ujęcie sędziego zapala Linie,
      // a ich zgaszenie wraca na Swobodną.
      await open('Warstwy');
      const layers = page.getByRole('group', { name: 'Warstwy' });
      const layer = (name) => layers.getByRole('button', { name });
      await expect(layers.getByRole('button')).toHaveText(['Szyba', 'Linie', 'Strugi', 'Tor', 'Kierunek']);
      await expect(layer('Szyba')).toHaveAttribute('aria-pressed', 'true');
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'false');
      await expect(layer('Tor')).toHaveAttribute('aria-pressed', 'false');
      // Strugi powietrza: domyślnie ich nie ma, widz włącza i gasi sam.
      await expect(layer('Strugi')).toHaveAttribute('aria-pressed', 'false');
      await layer('Strugi').click();
      await expect(layer('Strugi')).toHaveAttribute('aria-pressed', 'true');
      await layer('Strugi').click();
      await expect(layer('Strugi')).toHaveAttribute('aria-pressed', 'false');
      // Plan z góry widz włącza sam; w studiu jest od razu.
      await expect(page.locator('.dirplan')).toHaveCount(0);
      await layer('Kierunek').click();
      await expect(page.locator('.dirplan figcaption')).toHaveText(/^belly/);
      await layer('Tor').click();
      await expect(layer('Tor')).toHaveAttribute('aria-pressed', 'true');
      const camera = (name) => page.getByRole('group', { name: 'Kamera' }).getByRole('button', { name });
      await open('Kamera');
      await expect(layers).toHaveCount(0);
      await camera('Sideline').click();
      await open('Warstwy');
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'true');
      await layer('Linie').click();
      await open('Kamera');
      await expect(camera('Swobodna')).toHaveAttribute('aria-pressed', 'true');
      // Linie zapalone przez ujęcie sędziego gasną po wyjściu z niego; włączone ręcznie zostają.
      await camera('Centreline').click();
      await camera('Przód').click();
      await open('Warstwy');
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'false');
      await layer('Linie').click();
      await open('Kamera');
      await camera('Centreline').click();
      await camera('Swobodna').click();
      await open('Warstwy');
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'true');
      await layer('Szyba').click();
      await expect(layer('Szyba')).toHaveAttribute('aria-pressed', 'false');

      // Kontrola negatywna: żadnej listwy studia, edycji, eksportu ani biblioteki.
      await expect(page.locator('.camstrip')).toHaveCount(0);
      await expect(page.locator('.editor__head')).toHaveCount(0);
      await expect(page.locator('#panel')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Eksport wideo' })).toHaveCount(0);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('„Jak działa” prowadzi po częściach tunelu, a w Niebie znika to, co jest przy komorze', async ({ page }) => {
    await logIn(page);
    const slug = await makeTrack(page, `Przekrój ${Date.now()}`, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);
      const { rail, open } = railOf(page);
      await expect(rail).toBeVisible(FIRST_RENDER);

      // Sceneria: sale wokół komory i Niebo. Przekrój to osobny widok „Jak działa tunel” z numerami części (właściciel 28.10).
      await open('Sceneria');
      const scenery = page.getByRole('group', { name: 'Sceneria' });
      await expect(scenery.getByRole('button')).toHaveText(['Tunel', 'Studio', 'Zawody', 'Niebo']);
      await open('Jak działa');
      await expect(page.locator('.scene-wrap')).toHaveAttribute('data-hall', 'section');
      await expect(page.getByRole('heading', { name: 'Jak działa tunel' })).toBeVisible();
      // Objaśnienie się nie zapamiętuje: po powrocie na stronę widz ma lot.
      expect(await page.evaluate(() => localStorage.getItem('tunnel.scenery') ?? '')).not.toContain('section');
      // Numer na przekroju i strzałki na karcie to jeden wybór; za szóstą częścią jest znów pierwsza.
      const part = page.getByRole('region', { name: 'Obieg powietrza' });
      await expect(part.getByRole('heading')).toHaveText('1. Komora lotu');
      await page.locator('.viewer__pin', { hasText: '4' }).click();
      await expect(part.getByRole('heading')).toHaveText('4. Wentylatory');
      await part.getByRole('button', { name: 'Poprzednia część' }).click();
      await expect(page.locator('.viewer__pin', { hasText: '3' })).toHaveAttribute('aria-pressed', 'true');
      for (let i = 0; i < 4; i += 1) await part.getByRole('button', { name: 'Następna część' }).click();
      await expect(part.getByText('1 z 6')).toBeVisible();
      await page.getByRole('button', { name: 'Wróć do lotu' }).click();
      await expect(page.locator('.scene-wrap')).toHaveAttribute('data-hall', 'lobby');
      await open('Sceneria');
      await expect(scenery.getByRole('button', { name: 'Tunel' })).toHaveAttribute('aria-pressed', 'true');

      // Na niebie zawsze Skydiver — wyboru awatara nie ma; komory też nie, więc ani sędziów, ani Szyby i Linii.
      // Tor zostaje (właściciel 28.10).
      await scenery.getByRole('button', { name: 'Niebo' }).click();
      await expect(rail.getByRole('button', { name: 'Awatar' })).toHaveCount(0);
      await open('Kamera');
      await expect(page.getByRole('group', { name: 'Kamera' }).getByRole('button')).toHaveText(['Swobodna', 'Przód', 'Bok', 'Góra']);
      await open('Warstwy');
      await expect(page.getByRole('group', { name: 'Warstwy' }).getByRole('button')).toHaveText(['Tor']);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('anonim z linku do Toru przełącza się między Pozycją a jej Torami', async ({ page }) => {
    await logIn(page);
    const stamp = Date.now();
    // Oba Tory zaczynają się od Neutral Belly (stempel `makeTrack`), więc to jeden temat.
    const slugs = [
      await makeTrack(page, `Temat A ${stamp}`, [[0, 1.2, 0], [0.4, 1.4, 0.2]]),
      await makeTrack(page, `Temat B ${stamp}`, [[0, 1.2, 0], [0.3, 1.3, 0.1]]),
    ];
    for (const slug of slugs) await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slugs[0]}`);
      const title = page.locator('.viewer__title h1');
      await expect(title).toHaveText(`Temat A ${stamp}`, FIRST_RENDER);
      const topic = page.getByRole('region', { name: 'Pozycja i jej tory' });
      const tracks = page.getByRole('button', { name: /^Tory/ });
      await tracks.click();
      await expect(topic.getByRole('button')).toHaveText(['Neutral Belly pozycja', `Temat A ${stamp}`, `Temat B ${stamp}`]);
      await topic.getByRole('button', { name: `Temat B ${stamp}` }).click();
      await expect(title).toHaveText(`Temat B ${stamp}`);
      await expect(topic).toHaveCount(0); // wybór z listy ją zamyka
      await tracks.click();
      // Sama Pozycja: bez osi czasu, podpis z kategorią.
      await topic.getByRole('button', { name: /^Neutral Belly/ }).click();
      await expect(title).toHaveText('Neutral Belly');
      await expect(page.locator('.viewer__title span')).toHaveText('Pozycja · Belly');
      await expect(page.getByRole('slider', { name: 'Czas' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Warstwy' }).click();
      await expect(page.getByRole('group', { name: 'Warstwy' }).getByRole('button')).toHaveText(['Szyba', 'Linie', 'Strugi']);
    } finally {
      await logIn(page);
      for (const slug of slugs) await drop(page, 'clips', slug);
    }
  });

  test('telefon: rząd opcji jest niski, nad paskiem, i naraz tylko jeden', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logIn(page);
    const label = `Telefon ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);
      await expect(page.locator('.viewer__title h1')).toHaveText(label, FIRST_RENDER);
      const topic = page.getByRole('region', { name: 'Pozycja i jej tory' });
      await page.getByRole('button', { name: /^Tory/ }).click();
      await expect(topic).toBeVisible();
      for (const name of ['Kamera', 'Warstwy', 'Awatar']) {
        await page.getByRole('button', { name, exact: true }).click();
        await expect(page.locator('.viewer__list, .viewer__tray')).toHaveCount(1);
        const tray = await page.getByRole('group', { name }).boundingBox();
        const rail = await page.getByRole('navigation', { name: 'Widok' }).boundingBox();
        // Flyer jest w górnych 70% okna; dawna karta „Widok” zaczynała się w jego połowie.
        expect(tray.y).toBeGreaterThan(844 * 0.7);
        expect(tray.y + tray.height).toBeLessThan(rail.y);
        expect(tray.x + tray.width).toBeLessThanOrEqual(390);
      }
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('zalogowany z linku ze strony (player=1) widzi player oglądającego, a studio ma „Wyloguj”', async ({ page }) => {
    await logIn(page);
    const label = `Ze strony ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    // Szkic na tej samej Pozycji: zalogowany w widoku widza go nie widzi, jak klient.
    const draft = await makeTrack(page, `Szkic ${label}`, [[0, 1.2, 0], [0.3, 1.3, 0.1]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.goto(`/?track=${slug}&player=1`);
      await expect(page.locator('.viewer__title h1')).toHaveText(label, FIRST_RENDER);
      await page.getByRole('button', { name: /^Tory/ }).click();
      const topic = page.getByRole('region', { name: 'Pozycja i jej tory' });
      await expect(topic.getByRole('button')).toHaveText(['Neutral Belly pozycja', label]);
      await expect(page.locator('.camstrip')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Wyloguj' })).toHaveCount(0);
      // Ten sam instruktor bez `player=1`: studio, a w nagłówku panelu wylogowanie.
      await page.goto('/');
      await expect(page.locator('.camstrip')).toBeVisible(FIRST_RENDER);
      await showLibrary(page);
      await page.getByRole('button', { name: 'Wyloguj' }).click();
      await expect(page).toHaveURL(/\/login\//);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
      await drop(page, 'clips', draft);
    }
  });

  test('sam adres i link donikąd dają player z całą Biblioteką, a wybór zmienia adres', async ({ page }) => {
    await page.goto('/');
    const title = page.locator('.viewer__title h1');
    await expect(title).toHaveText('Neutral Belly', FIRST_RENDER);
    await expect(page.locator('.camstrip, .panel, .playerbar')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Umów' })).toHaveAttribute(
      'href',
      'https://made4.pl/?utm_source=tunnel.lab&utm_medium=player&utm_content=belly-neutral#zgloszenie',
    );
    await expect(page.getByText('Tego lotu już tu nie ma')).toHaveCount(0);

    await page.goto('/?track=nie-ma-takiego');
    await expect(page.getByRole('status').filter({ hasText: 'Tego lotu już tu nie ma' })).toBeVisible(FIRST_RENDER);
    await page.getByRole('button', { name: /^Biblioteka/ }).click();
    const list = page.getByRole('region', { name: 'Biblioteka' });
    await expect(list.getByRole('link', { name: 'Zaloguj się' })).toHaveAttribute('href', '/login/');
    await list.getByRole('button', { name: 'Neutral Back pozycja' }).click();
    await expect(title).toHaveText('Neutral Back');
    await expect(page).toHaveURL(/\?pose=back-neutral$/);
    await expect(page).toHaveTitle('Neutral Back · Made4');
  });

  test('Tor z Pozycją, której gość nie widzi, nie leci w złej sylwetce', async ({ page }) => {
    await logIn(page);
    const slug = await makeTrack(page, `Ukryta ${Date.now()}`, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      // Serwer takiego Toru już nie opublikuje, ale na produkcji są starsze niż ta zasada.
      await page.route('**/api/poses/', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: (await response.json()).filter((p) => p.slug !== 'belly-neutral') });
      });
      await page.goto(`/?track=${slug}`);
      await expect(page.getByRole('status').filter({ hasText: 'Tego lotu już tu nie ma' })).toBeVisible(FIRST_RENDER);
      await expect(page.locator('.viewer__title span')).toHaveText(/^Pozycja/);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('Figura i Sekwencja z linku grają w tym samym playerze', async ({ page }) => {
    await logIn(page);
    const stamp = Date.now();
    const track = await makeTrack(page, `Tor F ${stamp}`, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    const figure = await makeFigure(page, `Figura ${stamp}`, [track, track]);
    const data = { id: 'nowa', count: 2, steps: [{ figure }, { figure, mirror: true }] };
    const { slug: sequence } = await api(page, 'POST', '/sequences/', { label: `Sekwencja ${stamp}`, data, disciplines: [] });
    await api(page, 'PATCH', `/sequences/${sequence}/`, { published: true });
    try {
      await page.context().clearCookies();
      const title = page.locator('.viewer__title');
      await page.goto(`/?sequence=${sequence}`);
      await expect(title).toHaveText(`Sekwencja ${stamp}Sekwencja`, FIRST_RENDER);
      await expect(page.locator('.crumbs, .camstrip, .playerbar')).toHaveCount(0);
      await expect(page.getByRole('slider', { name: 'Czas' })).toHaveCount(1);
      await page.getByRole('button', { name: /^Biblioteka/ }).click();
      await page.getByRole('region', { name: 'Biblioteka' }).getByRole('button', { name: `Figura ${stamp} figura` }).click();
      await expect(page).toHaveURL(new RegExp(`\\?figure=${figure}$`));
      await expect(title).toHaveText(`Figura ${stamp}Figura`, FIRST_RENDER);
      await expect(page.getByRole('slider', { name: 'Czas' })).toHaveCount(1);
      // Z Figury do Pozycji: strona się przeładowuje, a Biblioteka zostaje.
      await page.getByRole('button', { name: /^Biblioteka/ }).click();
      await page.getByRole('region', { name: 'Biblioteka' }).getByRole('button', { name: 'Neutral Back pozycja' }).click();
      await expect(title).toHaveText(/^Neutral Back/, FIRST_RENDER);
      await expect(page.getByRole('button', { name: /^Biblioteka/ })).toBeVisible();
    } finally {
      await logIn(page);
      await drop(page, 'sequences', sequence);
      await drop(page, 'formations', figure);
      await drop(page, 'clips', track);
    }
  });

  /*
   * Ekran wczytywania (index.html → SceneLoader): od pierwszego rysunku do chwili, gdy dojdzie model flyera,
   * widz widzi sam ekran — nie czarną stronę ani protezę nad siatką. Model (.glb) wstrzymany w drodze.
   */
  test('ekran wczytywania stoi na całym oknie, dopóki nie dojdzie model flyera, i potem znika', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await page.route(/\.glb(\?|$)/, async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await page.goto('/');
      const loader = page.locator('.loader:not(.loader--out)');
      await expect(loader).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toBeVisible();
      // Studio już stoi pod ekranem (przejął go React), a scena nadal jest zakryta, bo model jeszcze nie doszedł.
      await expect(page.locator('.viewer__title')).toBeAttached(FIRST_RENDER);
      await page.waitForTimeout(1500);
      await expect(loader).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję tunel…' })).toBeVisible();
      const { width, height } = page.viewportSize();
      expect(await loader.boundingBox()).toMatchObject({ x: 0, y: 0, width, height });
    } finally {
      release();
    }
    await expect(page.locator('.loader:not(.loader--out)')).toHaveCount(0, FIRST_RENDER);
    // Odsłonięty ekran nie zasłania ani nie przechwytuje myszy: przycisk listwy da się kliknąć.
    await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toHaveCount(0);
    await railOf(page).open('Kamera');
    await page.getByRole('group', { name: 'Kamera' }).getByRole('button', { name: 'Bok' }).click();
    await expect(page.getByRole('group', { name: 'Kamera' }).getByRole('button', { name: 'Bok' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('przeglądarka bez grafiki 3D dostaje wyjaśnienie i drogę do biblioteki, a nie czarną stronę', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : original.call(this, type, ...rest);
      };
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Ta przeglądarka nie pokaże lotu w 3D' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Wróć do biblioteki' })).toHaveAttribute('href', /made4\.pl\/biblioteka/);
    await expect(page.locator('.loader:not(.loader--out)')).toHaveCount(0);
  });
});
