/*
 * Publiczny player (strona Made4, D12): niezalogowany na app.made4.pl ogląda opublikowane loty,
 * bez edycji, z „Umów zajęcia”. Rekord zakłada i sprząta zalogowany instruktor przez API,
 * a oglądanie idzie na tej samej stronie po wyczyszczeniu ciasteczek sesji.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER, logIn } from './helpers.js';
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

  test('anonim bez linku dostaje player, nie kartę logowania', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.camstrip')).toBeVisible(FIRST_RENDER);
    await expect(page.getByText('Waypoint 1 z 3')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Umów zajęcia' })).toHaveAttribute(
      'href',
      'https://made4.pl/?utm_source=tunnel.lab&utm_medium=player#zgloszenie',
    );
  });
});
