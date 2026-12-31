import { expect, test } from '@playwright/test';
import { api, drop } from './api.js';
import { ADMIN, logIn } from './helpers.js';

/** Paczka od Claude na telefonie: plik, podgląd, zapis i link do rekordu. Wgrywa tylko administrator. */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('„Wgraj szkice”: podgląd niczego nie zapisuje, potem Tor i Figura są w bibliotece', async ({ page }) => {
  await logIn(page, ADMIN);
  const stamp = Date.now();
  const label = `E2E paczka ${stamp}`;
  const waypoints = [0, 1].map((t) => ({ t, at: { x: 0, y: 1.5, z: t / 2 }, poseId: 'belly-neutral' }));
  const pack = [
    { id: `f-${stamp}`, label: `${label} figura`, count: 1, group: 'skill', flyers: [{ clipId: `t-${stamp}`, offset: { x: 0, z: 0 } }] },
    { id: `t-${stamp}`, label, waypoints },
  ];
  const file = (name, json) => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof json === 'string' ? json : JSON.stringify(json)) });
  const mine = async () => (await api(page, 'GET', '/clips/')).filter((c) => c.label === label);
  let saved = [];
  try {
    await page.goto('/start/');
    await page.getByRole('link', { name: /Szkice i uwagi/ }).click();
    const pick = page.getByLabel('Wybierz plik');
    await pick.setInputFiles(file('zly.json', '{"ucięty'));
    await expect(page.getByRole('alert')).toContainText('nie jest plik JSON');
    await pick.setInputFiles(file('paczka.json', pack));
    await expect(page.getByRole('heading', { name: 'Dojdzie: 2' })).toBeVisible();
    expect(await mine()).toHaveLength(0);
    await page.getByRole('button', { name: 'Wgraj', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dodane: 2' })).toBeVisible();
    saved = await mine();
    expect(saved.map((c) => [c.draft, c.published])).toEqual([[true, false]]);
    const row = page.locator('li', { hasText: `T${saved[0].number}` });
    await expect(row.getByRole('link', { name: 'otwórz' })).toHaveAttribute('href', new RegExp(`\\?track=${saved[0].slug}$`));
  } finally {
    const figure = (await api(page, 'GET', '/formations/')).find((f) => f.label === `${label} figura`);
    if (figure) await drop(page, 'formations', figure.slug);
    for (const { slug } of saved) await drop(page, 'clips', slug);
  }
});
