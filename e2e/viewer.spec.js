/*
 * Publiczny player (strona Made4, D12): niezalogowany na app.made4.pl ogląda opublikowane loty,
 * bez edycji, z „Umów zajęcia”. Rekord zakłada i sprząta zalogowany instruktor przez API,
 * a oglądanie idzie na tej samej stronie po wyczyszczeniu ciasteczek sesji.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER, expandLibrary, logIn, showTracksOf } from './helpers.js';
import { api, makeTrack, drop } from './api.js';

test.describe('publiczny player', () => {
  test('anonim otwiera opublikowany Tor z linku i ogląda go bez edycji', async ({ page }) => {
    await logIn(page);
    const label = `Publiczny ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    try {
      await page.context().clearCookies();
      await page.goto(`/?track=${slug}`);

      // Link otworzył właśnie ten Tor: player liczy jego trzy waypointy (tor startowy ma inny licznik).
      await expect(page.getByText('Waypoint 1 z 3')).toBeVisible(FIRST_RENDER);
      const book = page.getByRole('link', { name: 'Umów zajęcia' });
      await expect(book).toHaveAttribute('href', `https://made4.pl/?utm_source=tunnel.lab&utm_medium=player&utm_content=${slug}#zgloszenie`);
      await expect(page.getByRole('link', { name: 'Zaloguj się' })).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Awatar' })).toBeVisible();

      // Kontrola negatywna: żadnej edycji, eksportu ani akcji na rekordach.
      await expect(page.locator('.editor__head')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Eksport wideo' })).toHaveCount(0);
      await expect(page.locator('#panel button[aria-label^="Usuń"]')).toHaveCount(0);
      await expect(page.locator('#panel button[aria-label^="Kopiuj"]')).toHaveCount(0);
    } finally {
      await logIn(page);
      await drop(page, 'clips', slug);
    }
  });

  test('anonim z linku do Toru widzi w bibliotece tylko jego Pozycję i jej Tory', async ({ page }) => {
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
      await expect(page.getByText('Waypoint 1 z 2')).toBeVisible(FIRST_RENDER);
      const panel = page.locator('#panel');
      await expandLibrary(page);
      await showTracksOf(page, 'Neutral Belly');
      // Sama zakładka „Pozycje i Tory”, w niej jedna grupa z jedną Pozycją i Tory, między którymi się przełącza.
      await expect(panel.getByRole('tab')).toHaveCount(1);
      await expect(panel.locator('.libgroup')).toHaveCount(1);
      await expect(panel.getByText(`Temat B ${stamp}`)).toBeVisible();
      await panel.getByText(`Temat B ${stamp}`).click();
      await expect(page.getByText('Waypoint 1 z 2')).toBeVisible();
    } finally {
      await logIn(page);
      for (const slug of slugs) await drop(page, 'clips', slug);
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
