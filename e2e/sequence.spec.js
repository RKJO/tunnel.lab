import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';
import { api, makeTrack, drop } from './api.js';

test.describe('Figura', () => {
  test('kod, grupa, dyscyplina i opóźnienie P#2 wracają po przeładowaniu (T3)', async ({ page }) => {
    await openStudio(page);
    const stamp = Date.now();
    const trackName = `E2E tor F ${stamp}`;
    const track = await makeTrack(page, trackName, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    await openStudio(page); // katalog z nowym Torem

    const figura = page.locator('#section-formacja');
    await figura.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true }).click();
    await page.getByRole('button', { name: trackName, exact: true }).click(); // Tor dla P#1
    await figura.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '2', exact: true }).click();
    await page.getByRole('button', { name: trackName, exact: true }).click(); // ten sam Tor dla P#2
    await figura.getByLabel('Opóźnienie (s)').fill('0.8');
    await figura.getByLabel('Nazwa Figury').fill(`E2E figura ${stamp}`);
    await figura.getByLabel('Kod Figury').fill(`E2E-${stamp}`);
    await figura.getByLabel('Grupa Figury').selectOption('snake');
    await figura.getByRole('group', { name: 'Dyscypliny Figury' }).getByRole('button', { name: 'Dynamic' }).click();
    await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
    await expect(figura.getByRole('button', { name: new RegExp(`E2E-${stamp}`) })).toBeVisible();

    await openStudio(page);
    const f2 = page.locator('#section-formacja');
    await f2.getByRole('button', { name: new RegExp(`E2E-${stamp}`) }).click();
    await expect(f2.getByLabel('Kod Figury')).toHaveValue(`E2E-${stamp}`);
    await expect(f2.getByLabel('Grupa Figury')).toHaveValue('snake');
    await expect(
      f2.getByRole('group', { name: 'Dyscypliny Figury' }).getByRole('button', { name: 'Dynamic' })
    ).toHaveAttribute('aria-pressed', 'true');
    await f2.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '2', exact: true }).click();
    await expect(f2.getByLabel('Opóźnienie (s)')).toHaveValue('0.8');
    // Kontrola negatywna: P#1 ma swoje opóźnienie, nie P#2.
    await f2.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '1', exact: true }).click();
    await expect(f2.getByLabel('Opóźnienie (s)')).toHaveValue('0');

    const figs = await api(page, 'GET', '/formations/');
    for (const f of figs.filter((r) => r.label === `E2E figura ${stamp}`)) await drop(page, 'formations', f.slug);
    await drop(page, 'clips', track);
  });
});
