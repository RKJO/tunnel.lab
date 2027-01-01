/*
 * Rysowanie na zatrzymanej klatce lotu: telefon (palec, dwa palce, rysik), Laboratorium (mysz, skróty) i gość, który nie widzi nic.
 * Kreski są na płótnie, więc scenariusze czytają je z serwera i z paska narzędzi.
 */
import { expect, test } from '@playwright/test';
import { api, drop, dropLeftovers, makeTrack } from './api.js';
import { FIRST_RENDER, logIn, openStudio, sceneRevealed } from './helpers.js';

const SHOTS = process.env.SHOTS;
const shoot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
const keep = (page) => page.getByRole('button', { name: 'Zachowaj' }).click();
const drawingsOf = (page, slug) => api(page, 'GET', `/drawings/clips/${slug}/`);
/** Flyer wisi w miejscu: jego miednica jest zawsze w tym samym punkcie ekranu. */
const hover = (page) => makeTrack(page, `Rysunki ${Date.now()}`, [[0, 1.5, 0], [0, 1.5, 0.01]], 2);
/** Środek miednicy na ekranie, z kamery sceny. */
async function pelvis(page) {
  const { position, target, fov } = await page.evaluate(() => window.tunnelCamera());
  const box = await page.locator('.scene-canvas canvas').boundingBox();
  const [dx, dy, dz] = [0, 1, 2].map((i) => target[i] - position[i]);
  const far = Math.hypot(dx, dy, dz);
  const up = (1.5 - target[1]) * (Math.hypot(dx, dz) / far);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 - (up / (far * Math.tan((fov * Math.PI) / 360))) * (box.height / 2) };
}

test.beforeEach(async ({ page }) => {
  await logIn(page);
  await dropLeftovers(page);
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('palec rysuje, dwa palce obracają, zachowany rysunek zostaje, a lot na nim staje', async ({ page }) => {
    const slug = await hover(page);
    try {
      await page.goto(`/?track=${slug}`);
      await sceneRevealed(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      const stroke = async (from, to) => {
        await touch('touchStart', from);
        for (let i = 1; i <= 6; i++) await touch('touchMove', [0, 1].map((k) => from[k] + ((to[k] - from[k]) * i) / 6));
        await touch('touchEnd');
      };
      await page.waitForTimeout(1500); // przejazd kamery na kadr startowy
      await page.getByRole('button', { name: 'Rysuj', exact: true }).click();
      const rail = page.getByRole('navigation', { name: 'Rysowanie' });
      await expect(rail.getByRole('button')).toHaveText(['Strzałka', 'Obrót', 'Pisak', 'Kolor', 'Cofnij', 'Gotowe']);
      await page.waitForTimeout(1500); // podjazd do flyera
      const at = await pelvis(page);

      await stroke([at.x, at.y], [at.x + 90, at.y - 90]);
      await expect(page.getByRole('button', { name: /^Rysunek 1.*niezachowany/ })).toBeVisible();
      expect(await drawingsOf(page, slug)).toEqual([]);
      await keep(page);
      await expect.poll(async () => (await drawingsOf(page, slug)).map((d) => d.items.length)).toEqual([1]);
      const [first] = await drawingsOf(page, slug);
      expect(first.items[0]).toMatchObject({ type: 'arrow', flyer: 0 });
      expect(first.items[0].part).not.toBeNull();

      // Podpis zapisuje się po wyjściu z pola.
      await page.getByRole('textbox', { name: 'Podpis' }).fill('biodra');
      await page.getByRole('textbox', { name: 'Podpis' }).blur();
      await expect.poll(async () => (await drawingsOf(page, slug))[0].items[0].label).toBe('biodra');
      await shoot(page, 'telefon-strzalka');

      // Drugi palec przerywa kreskę i obraca: kamera się rusza, rysunków nie przybywa.
      const before = await page.evaluate(() => window.tunnelCamera());
      await touch('touchStart', [120, 250]);
      await touch('touchMove', [135, 250]);
      await touch('touchStart', [135, 250], [230, 250]);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [135 + i * 14, 250], [230 + i * 14, 250]);
      await touch('touchEnd');
      await expect.poll(async () => (await page.evaluate(() => window.tunnelCamera())).position).not.toEqual(before.position);
      expect((await drawingsOf(page, slug))[0].items).toHaveLength(1);
      await shoot(page, 'telefon-obrot-kamery');
      await page.getByRole('button', { name: 'Wróć do ujęcia' }).click();
      await expect(page.getByRole('button', { name: 'Wróć do ujęcia' })).toHaveCount(0);

      // Cofa podpis, zachowanie i samą strzałkę.
      for (let i = 0; i < 3; i++) await rail.getByRole('button', { name: 'Cofnij' }).click();
      await expect.poll(() => drawingsOf(page, slug)).toEqual([]);
      await expect(page.getByRole('button', { name: /^Rysunek/ })).toHaveCount(0);

      // Rysunek w pierwszej sekundzie: lot staje na nim sam.
      await page.getByRole('slider', { name: 'Czas' }).fill('1');
      await rail.getByRole('button', { name: 'Pisak' }).click();
      await stroke([100, 300], [300, 330]);
      await keep(page);
      await expect.poll(async () => (await drawingsOf(page, slug)).map((d) => [d.t, d.items[0].type])).toEqual([[1, 'pen']]);
      await rail.getByRole('button', { name: 'Gotowe' }).click();
      await page.getByRole('slider', { name: 'Czas' }).fill('0');
      await page.getByRole('button', { name: 'Odtwórz' }).click();
      const pin = page.getByRole('button', { name: /^Rysunek 1/ });
      await expect(pin).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
      await page.waitForTimeout(800);
      await expect(page.getByRole('slider', { name: 'Czas' })).toHaveValue('1');
      await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
      await shoot(page, 'telefon-postoj');

      // Poziomo narzędzia mieszczą się obok osi czasu.
      await page.getByRole('button', { name: 'Pauza' }).click();
      await page.setViewportSize({ width: 700, height: 360 });
      await page.getByRole('button', { name: 'Rysuj', exact: true }).click();
      await page.waitForTimeout(600);
      for (const button of await rail.getByRole('button').all()) await expect(button).toBeInViewport();
      await expect(page.getByRole('button', { name: 'Wyczyść' })).toBeInViewport();
      await shoot(page, 'telefon-poziomo');

      // Po powrocie do lotu zostaje zachowany, a narysowany na chwilę znika.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('slider', { name: 'Czas' }).fill('0.4');
      await page.waitForTimeout(300);
      await stroke([100, 300], [300, 330]);
      await expect(page.getByRole('button', { name: /^Rysunek/ })).toHaveCount(2);
      await page.reload();
      await expect(page.getByRole('button', { name: /^Rysunek 1, 0:01,0$/ })).toBeVisible(FIRST_RENDER);
      await expect(page.getByRole('button', { name: /^Rysunek/ })).toHaveCount(1);
    } finally {
      await drop(page, 'clips', slug);
    }
  });
});

test('Laboratorium: mysz rysuje, prawy przycisk obraca, skróty dotyczą rysunku', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const slug = await hover(page);
  try {
    await openStudio(page);
    await page.goto(`/?track=${slug}`);
    await sceneRevealed(page);
    await page.waitForTimeout(1500);
    await page.locator('.camstrip').getByRole('button', { name: 'Rysuj' }).click();
    const rail = page.getByRole('navigation', { name: 'Rysowanie' });
    await expect(rail).toBeVisible();
    await page.waitForTimeout(1500); // podjazd do flyera
    const drag = async (from, to, button = 'left') => {
      await page.mouse.move(...from);
      await page.mouse.down({ button });
      await page.mouse.move(...to, { steps: 8 });
      await page.mouse.up({ button });
    };
    const box = await page.locator('.scene-wrap').boundingBox();
    const [cx, cy] = [box.x + box.width / 2, box.y + box.height * 0.3];
    await drag([cx - 120, cy], [cx - 40, cy - 40]);
    await keep(page);
    await expect.poll(async () => (await drawingsOf(page, slug))[0]?.items.length).toBe(1);

    const camera = () => page.evaluate(() => window.tunnelCamera().position);
    const was = await camera();
    await drag([cx, cy], [cx + 120, cy], 'right');
    await expect.poll(camera).not.toEqual(was);
    expect((await drawingsOf(page, slug))[0].items).toHaveLength(1);

    await page.keyboard.press('p');
    await expect(rail.getByRole('button', { name: 'Pisak' })).toHaveAttribute('aria-pressed', 'true');
    await drag([cx - 60, cy - 30], [cx + 60, cy - 30]);
    await expect.poll(async () => (await drawingsOf(page, slug))[0].items.map((i) => i.type)).toEqual(['arrow', 'pen']);
    await shoot(page, 'lab');
    await page.keyboard.press('Delete');
    await expect.poll(async () => (await drawingsOf(page, slug))[0].items.map((i) => i.type)).toEqual(['arrow']);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await drawingsOf(page, slug))[0].items.length).toBe(2);
    await page.keyboard.press('Escape');
    await expect(rail).toHaveCount(0);
  } finally {
    await drop(page, 'clips', slug);
  }
});

test.describe('tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test('po dotknięciu rysikiem palec obraca, a rysik rysuje', async ({ page }) => {
    const slug = await hover(page);
    try {
      await page.goto(`/?track=${slug}`);
      await sceneRevealed(page);
      await page.waitForTimeout(1500);
      await page.locator('.camstrip').getByRole('button', { name: 'Rysuj' }).click();
      await page.waitForTimeout(1500);
      const box = await page.locator('.scene-wrap').boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + 160];
      const cdp = await page.context().newCDPSession(page);
      const pen = (type, px, py, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons, clickCount: 1, pointerType: 'pen' });
      await pen('mousePressed', x - 90, y, 1);
      for (let i = 1; i <= 6; i++) await pen('mouseMoved', x - 90 + i * 15, y + i * 6, 1);
      await pen('mouseReleased', x, y + 36, 0);
      await keep(page);
      await expect.poll(async () => (await drawingsOf(page, slug))[0]?.items.length).toBe(1);
      const camera = () => page.evaluate(() => window.tunnelCamera().position);
      const was = await camera();
      const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([tx, ty], id) => ({ x: tx, y: ty, id })) });
      await touch('touchStart', [x, y]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [x + i * 15, y]);
      await touch('touchEnd');
      await expect.poll(camera).not.toEqual(was);
      expect((await drawingsOf(page, slug))[0].items).toHaveLength(1);
      await shoot(page, 'tablet');
    } finally {
      await drop(page, 'clips', slug);
    }
  });
});

test('gość nie ma ani przycisku, ani rysunków', async ({ page }) => {
  const slug = await hover(page);
  const item = { type: 'arrow', color: '#f5c518', flyer: 0, part: null, k: 0, a: [0, 1, 0], m: [0, 1.5, 0], b: [0, 2, 0] };
  try {
    await api(page, 'PATCH', `/clips/${slug}/`, { published: true });
    await api(page, 'PUT', `/drawings/clips/${slug}/`, { t: 1, camera: { position: [0, 2, 6], target: [0, 1, 0], fov: 50, aspect: 1 }, items: [item] });
    await page.context().clearCookies();
    const asked = [];
    page.on('request', (r) => r.url().includes('/drawings/') && asked.push(r.url()));
    await page.goto(`/?track=${slug}`);
    await sceneRevealed(page);
    await expect(page.getByRole('slider', { name: 'Czas' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rysuj|Rysunek|Rysunki/ })).toHaveCount(0);
    await expect(page.locator('.scene-ink')).toHaveCount(0);
    expect(asked).toEqual([]);
  } finally {
    await logIn(page);
    await drop(page, 'clips', slug);
  }
});
