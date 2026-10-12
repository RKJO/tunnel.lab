/*
 * Zrzuty panelu bocznego i dolnego paska do sesji UX/UI (plan, pkt 8) — nie test, narzędzie.
 * Bez UX_SHOTS_DIR pomijany. Zasiewa kilka rekordów, żeby biblioteka nie była pusta, i po sobie sprząta.
 *   API_URL=http://localhost:8001 UX_SHOTS_DIR=/tmp/ux npx playwright test e2e/ux-shots.spec.js
 */
import { test } from '@playwright/test';
import { logIn, openStudio, panelTab } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

const OUT = process.env.UX_SHOTS_DIR;
test.use({ viewport: { width: 1440, height: 900 } });

test('zrzuty panelu i paska do sesji UX/UI', async ({ page }) => {
  test.skip(!OUT, 'tylko ręcznie, z UX_SHOTS_DIR');
  test.setTimeout(600_000);
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
  const made = { clips: [], formations: [], sequences: [] };
  try {
    await logIn(page);
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await page.waitForTimeout(4000); // scena i katalog
    await shot('01-start');

    const a = await makeTrack(page, 'UX Snake po okręgu', [[-0.6, 1.4, 0], [0, 1.4, 0.6], [0.6, 1.4, 0]]);
    const b = await makeTrack(page, 'UX Vertical góra-dół', [[0, 1.0, 0], [0, 2.0, 0], [0, 1.0, 0]]);
    made.clips.push(a, b);
    const f1 = await makeFigure(page, 'UX Snake solo', [a], { group: 'snake', code: 'UX-S1' });
    const f2 = await makeFigure(page, 'UX Snake 2-way', [a, a], { group: 'snake', code: 'UX-S1', dts: [0, 0.8] });
    const f4 = await makeFigure(page, 'UX Snake 4-way', [a, a, a, a], { group: 'snake', code: 'UX-S1', dts: [0, 0.8, 1.6, 2.4] });
    const v2 = await makeFigure(page, 'UX Vertical 2-way', [b, b], { group: 'vertical', code: 'UX-V1', dts: [0, 0.5] });
    made.formations.push(f1, f2, f4, v2);
    const seq = (data, label) => api(page, 'POST', '/sequences/', { label, data, disciplines: [] }).then((r) => r.slug);
    made.sequences.push(
      await seq({ id: 'nowa', count: 2, steps: [{ figure: f2 }, { figure: v2 }] }, 'UX Runda 2-way'),
      await seq({ id: 'nowa', count: 4, steps: [{ figure: f4 }] }, 'UX Runda 4-way')
    );

    await openStudio(page);
    await page.waitForTimeout(1500);
    await shot('02-pozycje-i-tory');

    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: /UX Snake 4-way/ }).first().click();
    await page.waitForTimeout(2500);
    await shot('03-figury-4way');

    const bar = page.locator('.trackbar');
    for (const [i, tab] of ['Pozycja ciała', 'Tor', 'Waypoint', 'Szyk'].entries()) {
      await bar.getByRole('tab', { name: tab, exact: true }).click();
      await page.waitForTimeout(600);
      await shot(`0${5 + i}-pasek-${tab.toLowerCase().replace(/\s+/g, '-')}`);
    }

    await panelTab(page, 'Sekwencje');
    await page.locator('#panel-sequences').getByRole('button', { name: /UX Runda 2-way/ }).first().click();
    await page.waitForTimeout(2500);
    await shot('04-sekwencje');

    await page.getByRole('button', { name: /^Sceneria/ }).first().click();
    await page.waitForTimeout(600);
    await shot('09-listwa-sceneria');
    await page.keyboard.press('Escape');

    // Sama scena, wysoki kadr — tło makiet: Figura 4-way w locie, panel i pasek zwinięte.
    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: /UX Snake 4-way/ }).first().click();
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await page.getByRole('button', { name: 'Zwiń tor lotu' }).click();
    await page.setViewportSize({ width: 1100, height: 1300 });
    for (const i of [1, 2, 3]) {
      await page.waitForTimeout(1100);
      await page.locator('canvas').first().screenshot({ path: `${OUT}/scena-${i}.png` });
    }
  } finally {
    for (const s of made.sequences) await drop(page, 'sequences', s);
    for (const s of made.formations) await drop(page, 'formations', s);
    for (const s of made.clips) await drop(page, 'clips', s);
  }
});
