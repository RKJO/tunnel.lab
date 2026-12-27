/** Klik w część ciała na scenie Laboratorium: jej suwaki, podjazd kamery i powrót (sesja 10). */
import { test, expect } from '@playwright/test';
import { openStudio, pickView } from './helpers.js';

const sliders = (page) => page.locator('.sliders');
const back = (page) => page.getByRole('button', { name: 'Poprzedni widok' });
const camera = (page) => page.evaluate(() => window.tunnelCamera());
const distance = (a, b) => Math.hypot(...a.position.map((v, i) => v - b.position[i]));

/** Punkt sceny: ułamki jej wysokości od środka, bo sylwetkę skaluje wysokość okna. Startowa Pozycja stoi. */
async function spot(page, [dx, dy]) {
  const { x, y, width, height } = await page.locator('.scene-wrap').boundingBox();
  return [x + width / 2 + dx * height, y + height / 2 + dy * height];
}
const HEAD = [0, -0.38];
const ELBOW = [-0.1, -0.12];

/** Kamera stanęła: dwa odczyty z rzędu takie same. */
async function settled(page) {
  let last;
  await expect
    .poll(async () => {
      const now = JSON.stringify(await camera(page));
      const same = now === last;
      last = now;
      return same;
    }, { intervals: [400], timeout: 30_000 }) // tłumienie kamery liczy się w klatkach, a CI rysuje je wolno
    .toBe(true);
  return camera(page);
}

async function openCollapsed(page) {
  await openStudio(page);
  await page.getByRole('button', { name: 'Zwiń panel' }).click();
  return settled(page);
}

test('łokieć: klik, suwak, cofnij i ponów; scena bez zmian, kamera podjeżdża i wraca', async ({ page }) => {
  const start = await openCollapsed(page);
  const box = await page.locator('.scene-wrap').boundingBox();
  await page.mouse.click(...(await spot(page, ELBOW)));
  await expect(page.locator('.scene-canvas canvas')).toHaveAttribute('data-part', 'elbow');
  await expect(page.getByRole('region', { name: 'Suwaki: Łokcie' })).toBeFocused();
  expect(await page.locator('.scene-wrap').boundingBox()).toEqual(box);
  await expect(sliders(page).locator('input[type=range]')).toHaveCount(1);
  await expect(sliders(page)).toContainText('norma −5…150°');

  const slider = sliders(page).getByRole('slider', { name: 'Łokcie — suwak' });
  const before = await slider.inputValue();
  await slider.fill('90');
  await page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(slider).toHaveValue(before);
  await page.getByRole('button', { name: 'Ponów' }).click();
  await expect(slider).toHaveValue('90');

  expect(distance(await settled(page), start)).toBeGreaterThan(1);
  await back(page).click();
  await expect(back(page)).toHaveCount(0);
  await expect(sliders(page)).toBeFocused();
  await page.mouse.click(box.x + 30, box.y + box.height - 60); // samo kliknięcie w tło nie zatrzymuje powrotu
  expect(distance(await settled(page), start)).toBeLessThan(0.1);
  await sliders(page).getByRole('button', { name: 'Cała partia' }).click();
  await expect(sliders(page).locator('input[type=range]')).toHaveCount(12);
  await expect(sliders(page)).toBeFocused();
});

test('przeciągnięcie po ciele obraca scenę i niczego nie zaznacza, także gdy wraca w to samo miejsce', async ({ page }) => {
  await openCollapsed(page);
  const [x, y] = await spot(page, HEAD);
  for (const end of [x + 120, x]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 6 });
    await page.mouse.move(end, y, { steps: 6 });
    await page.mouse.up();
    await expect(sliders(page)).toHaveCount(0);
    await expect(page.locator('.scene-canvas canvas')).not.toHaveAttribute('data-part');
  }
});

test('ręczny obrót w czasie podjazdu wygrywa i nikt go nie cofa', async ({ page }) => {
  await openCollapsed(page);
  const [x, y] = await spot(page, HEAD);
  await page.mouse.click(x, y);
  await page.mouse.move(x - 200, y + 200);
  await page.mouse.down();
  await page.mouse.move(x - 320, y + 200, { steps: 6 });
  await page.mouse.up();
  const mine = await settled(page);
  await sliders(page).getByRole('slider').first().fill('20');
  await page.keyboard.press('Escape');
  await expect(sliders(page)).toHaveCount(0);
  expect(distance(await settled(page), mine)).toBeLessThan(0.05);
  await expect(back(page)).toBeVisible();
});

test('ujęcie z listwy kończy podjazd', async ({ page }) => {
  await openCollapsed(page);
  await page.mouse.click(...(await spot(page, HEAD)));
  await expect(back(page)).toBeVisible();
  await pickView(page, 'Bok');
  await expect(back(page)).toHaveCount(0);
  expect((await settled(page)).position[0]).toBeCloseTo(6, 0);
});

for (const mode of ['Zdjęcie na voucher', 'Okładka'])
  test(`${mode} zostawia podjechany kadr, bez kropek i przycisku powrotu`, async ({ page }) => {
    await page.route('**/api/me/', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), role: 'vouchers' } });
    });
    await openCollapsed(page);
    await page.mouse.click(...(await spot(page, HEAD)));
    await expect(back(page)).toBeVisible();
    const canvas = page.locator('.scene-canvas canvas');
    await expect(canvas).toHaveAttribute('data-part', 'head');
    const close = await settled(page);
    const button = page.getByRole('button', { name: mode, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(back(page)).toHaveCount(0);
    await expect(canvas).not.toHaveAttribute('data-part');
    expect(distance(await settled(page), close)).toBeLessThan(0.05);
    await page.mouse.click(...(await spot(page, [0, 0])));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Suwaki: Głowa', exact: true })).toBeVisible(); // klik w kadr nic nie wybrał
    expect(distance(await settled(page), close)).toBeLessThan(0.05);
  });

test('kamera sędziego stoi, a klik otwiera same suwaki', async ({ page }) => {
  await openCollapsed(page);
  await pickView(page, 'Sideline');
  const judge = await settled(page);
  for (const dy of [0, -0.04, 0.04, -0.08, 0.08]) {
    await page.mouse.click(...(await spot(page, [0, dy])));
    if (await sliders(page).count()) break;
  }
  await expect(sliders(page)).toBeVisible();
  await expect(back(page)).toHaveCount(0);
  expect(distance(await settled(page), judge)).toBeLessThan(0.05);
});

test.describe('tablet', () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  test('dotknięcie łokcia otwiera jego suwak', async ({ page }) => {
    await openCollapsed(page);
    await page.touchscreen.tap(...(await spot(page, ELBOW)));
    await expect(page.getByRole('region', { name: 'Suwaki: Łokcie' })).toBeVisible();
  });
});
