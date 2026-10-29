/*
 * Publiczny player (strona Made4, D12): niezalogowany na app.made4.pl ogląda opublikowane loty,
 * bez edycji, z „Umów zajęcia”. Rekord zakłada i sprząta zalogowany instruktor przez API,
 * a oglądanie idzie na tej samej stronie po wyczyszczeniu ciasteczek sesji.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER, logIn, showLibrary } from './helpers.js';
import { api, makeTrack, drop } from './api.js';

test.describe('publiczny player', () => {
  test('anonim otwiera opublikowany Tor z linku i ogląda go w playerze dla widza', async ({ page }) => {
    await logIn(page);
    const label = `Publiczny ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);

      // Nakładka widza (makieta 25.10): nazwa Toru, jego Pozycja, powrót do biblioteki i „Umów zajęcia”.
      const panel = page.locator('.viewer__panel');
      await expect(panel.locator('.viewer__title h1')).toHaveText(label, FIRST_RENDER);
      await expect(panel.locator('.viewer__title span')).toHaveText('Tor · Neutral Belly');
      await expect(page.getByRole('link', { name: 'Biblioteka' })).toHaveAttribute('href', 'https://made4.pl/biblioteka/#horizontal');
      const book = page.getByRole('link', { name: 'Umów zajęcia' });
      await expect(book).toHaveAttribute('href', `https://made4.pl/?utm_source=tunnel.lab&utm_medium=player&utm_content=${slug}#zgloszenie`);
      await expect(page.getByRole('slider', { name: 'Czas' })).toBeVisible();
      await expect(page.getByRole('group', { name: 'Awatar' }).getByRole('button')).toHaveText(['Czarny', 'Czerwony', 'Manekin']);

      // Warstwy jak w studiu (właściciel 28.10): Szyba włączona, Linie i Tor nie. Ujęcie sędziego zapala Linie,
      // a ich zgaszenie wraca na Swobodną.
      const layers = page.getByRole('group', { name: 'Warstwy' });
      const layer = (name) => layers.getByRole('button', { name });
      await expect(layers.getByRole('button')).toHaveText(['Szyba', 'Linie', 'Tor']);
      await expect(layer('Szyba')).toHaveAttribute('aria-pressed', 'true');
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'false');
      await expect(layer('Tor')).toHaveAttribute('aria-pressed', 'false');
      await layer('Tor').click();
      await expect(layer('Tor')).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('group', { name: 'Sędzia' }).getByRole('button', { name: 'Sideline' }).click();
      await expect(layer('Linie')).toHaveAttribute('aria-pressed', 'true');
      await layer('Linie').click();
      await expect(page.getByRole('group', { name: 'Kamera' }).getByRole('button', { name: 'Swobodna' })).toHaveAttribute('aria-pressed', 'true');
      await layer('Szyba').click();
      await expect(layer('Szyba')).toHaveAttribute('aria-pressed', 'false');

      // Sceneria: Tunel i Niebo. Przekrój to osobny widok „Jak działa tunel” z numerami części (właściciel 28.10).
      const scenery = page.getByRole('group', { name: 'Sceneria' });
      await expect(scenery.getByRole('button')).toHaveText(['Tunel', 'Niebo']);
      await page.getByRole('button', { name: /Jak działa tunel/ }).click();
      await expect(page.locator('.scene-wrap')).toHaveAttribute('data-hall', 'section');
      await expect(page.getByRole('heading', { name: 'Jak działa tunel' })).toBeVisible();
      // Objaśnienie się nie zapamiętuje: po powrocie na stronę widz ma lot.
      expect(await page.evaluate(() => localStorage.getItem('tunnel.scenery') ?? '')).not.toContain('section');
      const parts = page.getByRole('region', { name: 'Obieg powietrza' });
      await expect(parts.getByRole('button')).toHaveCount(6);
      // Numer na przekroju i wiersz listy to jeden wybór.
      await page.locator('.viewer__pin', { hasText: '4' }).click();
      await expect(parts.getByRole('button', { name: /Wentylatory/ })).toHaveAttribute('aria-current', 'true');
      await parts.getByRole('button', { name: /Dyfuzor/ }).click();
      await expect(page.locator('.viewer__pin', { hasText: '2' })).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Wróć do lotu' }).click();
      await expect(page.locator('.scene-wrap')).toHaveAttribute('data-hall', 'wood');
      await expect(scenery.getByRole('button', { name: 'Tunel' })).toHaveAttribute('aria-pressed', 'true');

      // Na niebie zawsze Skydiver — wyboru awatara nie ma; komory też nie, więc ani sędziów, ani Szyby i Linii.
      // Tor zostaje (właściciel 28.10).
      await scenery.getByRole('button', { name: 'Niebo' }).click();
      await expect(page.getByRole('group', { name: 'Awatar' })).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Sędzia' })).toHaveCount(0);
      await expect(layers.getByRole('button')).toHaveText(['Tor']);
      await expect(layer('Tor')).toHaveAttribute('aria-pressed', 'true');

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
      const title = page.locator('.viewer__panel .viewer__title h1');
      await expect(title).toHaveText(`Temat A ${stamp}`, FIRST_RENDER);
      const topic = page.getByRole('region', { name: 'Pozycja i jej tory' });
      await expect(topic.getByRole('button')).toHaveText(['Neutral Belly pozycja', `Temat A ${stamp}`, `Temat B ${stamp}`]);
      await topic.getByRole('button', { name: `Temat B ${stamp}` }).click();
      await expect(title).toHaveText(`Temat B ${stamp}`);
      // Sama Pozycja: bez osi czasu, podpis z kategorią.
      await topic.getByRole('button', { name: /^Neutral Belly/ }).click();
      await expect(title).toHaveText('Neutral Belly');
      await expect(page.locator('.viewer__panel .viewer__title span')).toHaveText('Pozycja · Belly');
      await expect(page.getByRole('slider', { name: 'Czas' })).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Warstwy' }).getByRole('button')).toHaveText(['Szyba', 'Linie']);
    } finally {
      await logIn(page);
      for (const slug of slugs) await drop(page, 'clips', slug);
    }
  });

  test('telefon: „Tory” i „Widok” rozwijają się z jednego paska', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logIn(page);
    const label = `Telefon ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);
      await expect(page.locator('.viewer__top .viewer__title h1')).toHaveText(label, FIRST_RENDER);
      const topic = page.getByRole('region', { name: 'Pozycja i jej tory' });
      await expect(topic).toBeHidden();
      await page.getByRole('button', { name: /^Tory/ }).click();
      await expect(topic).toBeVisible();
      await page.getByRole('button', { name: /^Widok/ }).click();
      await expect(topic).toBeHidden();
      await expect(page.getByRole('group', { name: 'Kamera' })).toBeVisible();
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
      await expect(page.locator('.viewer__panel .viewer__title h1')).toHaveText(label, FIRST_RENDER);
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

  test('anonim bez linku dostaje player, nie kartę logowania', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.camstrip')).toBeVisible(FIRST_RENDER);
    await expect(page.getByText('Waypoint 1 z 3')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Umów zajęcia' })).toHaveAttribute(
      'href',
      'https://made4.pl/?utm_source=tunnel.lab&utm_medium=player#zgloszenie',
    );
  });

  /*
   * Ekran wczytywania (index.html → SceneLoader): od pierwszego rysunku do chwili, gdy dojdzie model flyera,
   * widz widzi sam ekran — nie czarną stronę ani protezę nad siatką. Model (.glb) wstrzymany w drodze.
   */
  test('ekran wczytywania stoi na całym oknie, dopóki nie dojdzie model flyera, i potem znika', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    await page.route(/\.glb$/, async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await page.goto('/');
      const loader = page.locator('.loader:not(.loader--out)');
      await expect(loader).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Wczytuję' })).toBeVisible();
      // Studio już stoi pod ekranem (przejął go React), a scena nadal jest zakryta, bo model jeszcze nie doszedł.
      await expect(page.locator('.camstrip')).toBeAttached(FIRST_RENDER);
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
    await page.getByRole('radio', { name: 'Bok' }).click();
    await expect(page.getByRole('radio', { name: 'Bok' })).toBeChecked();
  });
});
