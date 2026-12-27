/**
 * Kilka waypointów naraz: zaznaczanie odcinka, wspólne przesuwanie, czas, Pozycja, usuwanie i wygładzanie.
 * Dane: Tor z ośmiu waypointów z zygzakiem w bok, żeby było co wygładzać.
 */
import { test, expect } from '@playwright/test';
import { api, drop, makeTrack } from './api.js';
import { openStudio, panelTab } from './helpers.js';

const NAME = `E2E odcinek ${Date.now()}`;
const ZIGZAG = [0, 0.2, -0.2, 0.2, -0.2, 0.2, -0.2, 0];
let slug;

/** Otwiera Tor w zakładce „Waypoint" i oddaje to, czym scenariusze sterują. */
async function openTrack(page) {
  await openStudio(page);
  slug = await makeTrack(page, NAME, ZIGZAG.map((x, i) => [x, 1.5 + i * 0.1, 0]), 0.5);
  await page.reload();
  await panelTab(page, 'Tory');
  await page.locator('#panel').getByRole('button', { name: NAME, exact: true }).click();
  const editor = page.locator('#editor');
  await editor.getByRole('tab', { name: 'Waypoint', exact: true }).click();
  const tick = (n) => page.locator('.track-timeline__tick').nth(n - 1);
  const slider = (name) => editor.getByRole('slider', { name });
  return {
    editor,
    tick,
    slider,
    now: page.locator('.playerbar__now'),
    undo: () => page.getByRole('button', { name: /Cofnij/ }).click(),
    // Przypisanie `value` zaokrągla do kroku suwaka; `fill` odrzuca wartości spoza niego.
    set: (loc, v) =>
      loc.evaluate((el, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, String(v)),
    // Zwykły klik na osi, więc odczyt gasi zaznaczenie kilku.
    read: async (n, name) => {
      await tick(n).click();
      return Number(await slider(name).inputValue());
    },
    time: async (n) => Number((await tick(n).getAttribute('title')).match(/w ([\d.]+) s/)[1]),
  };
}

test.afterEach(async ({ page }) => {
  if (slug) await drop(page, 'clips', slug);
  slug = null;
});

test('odcinek: Shift i Ctrl na osi, wspólne przesunięcie i czas, usunięcie; każde Cofnij wraca jednym krokiem', async ({ page }) => {
  const { editor, tick, slider, now, undo, set, read, time } = await openTrack(page);

  await tick(3).click();
  await tick(6).click({ modifiers: ['Shift'] });
  await expect(now).toContainText('waypointy 3–6 (4 z 8)');
  await tick(5).click({ modifiers: ['ControlOrMeta'] });
  await expect(now).toContainText('waypointy 3–4, 6 (3 z 8)');
  await editor.getByLabel('Zaznacz do waypointu').selectOption('8');
  await expect(now).toContainText('waypointy 3–8 (6 z 8)');
  await expect(page.locator('.track-timeline__tick[aria-pressed="true"]')).toHaveCount(6);
  await tick(5).click();
  await expect(now).toContainText('Układasz waypoint 5 z 8');

  // Wysokość rusza cały odcinek o tyle samo, sąsiad stoi.
  await tick(3).click();
  await tick(5).click({ modifiers: ['Shift'] });
  await set(slider(/^Wysokość/), 2);
  expect(await read(3, /^Wysokość/)).toBeCloseTo(2, 2);
  expect(await read(5, /^Wysokość/)).toBeCloseTo(2.2, 2);
  expect(await read(6, /^Wysokość/)).toBeCloseTo(2, 2);
  await undo();
  expect(await read(3, /^Wysokość/)).toBeCloseTo(1.7, 2);
  expect(await read(5, /^Wysokość/)).toBeCloseTo(1.9, 2);

  // Kurs dodaje się do każdego; waypoint za odcinkiem, który go dziedziczył, zostaje przy swoim.
  await tick(3).click();
  await tick(5).click({ modifiers: ['Shift'] });
  await set(slider('Obrót w tunelu (kurs) — suwak'), 60);
  expect(await read(5, 'Obrót w tunelu (kurs) — suwak')).toBe(60);
  expect(await read(6, 'Obrót w tunelu (kurs) — suwak')).toBe(0);
  await undo();

  // Klatka przeciągnięta na osi zabiera ze sobą cały odcinek, a zaznaczenie przeżywa gest.
  await tick(3).click();
  await tick(4).click({ modifiers: ['Shift'] });
  const box = await tick(4).boundingBox();
  await page.mouse.move(box.x + 18, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 3 });
  await page.mouse.move(box.x + 48, box.y + 20, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => time(3)).toBeGreaterThan(1.05);
  expect((await time(4)) - (await time(3))).toBeCloseTo(0.5, 2);
  expect(await time(5)).toBe(2);
  await expect(now).toContainText('waypointy 3–4 (2 z 8)');
  await undo();
  await expect.poll(() => time(3)).toBe(1);

  // Usuwanie: klawiszem na osi i przyciskiem; wszystkich naraz się nie da.
  await tick(3).click();
  await tick(5).click({ modifiers: ['Shift'] });
  await tick(5).press('Delete');
  await expect(page.locator('.track-timeline__tick')).toHaveCount(5);
  await expect(now).toContainText('Układasz waypoint 2 z 5');
  await undo();
  await expect(page.locator('.track-timeline__tick')).toHaveCount(8);
  await editor.getByRole('button', { name: 'Cały tor', exact: true }).click();
  await expect(editor.getByRole('button', { name: /^Usuń 8/ })).toBeDisabled();
  await editor.getByLabel('Zaznacz od waypointu').selectOption('6');
  await editor.getByRole('button', { name: 'Usuń 3 waypointy' }).click();
  await expect(page.locator('.track-timeline__tick')).toHaveCount(5);
});

test('Pozycja z katalogu i kąt ciała na odcinku: tylko na zaznaczonych, reszta Toru zostaje', async ({ page }) => {
  const { editor, tick } = await openTrack(page);
  const label = editor.getByText(/^Pozycja waypointu|^Pozycja zaznaczonych/);
  await tick(3).click();
  await tick(5).click({ modifiers: ['Shift'] });
  await panelTab(page, 'Pozycje');
  await page.locator('#panel').getByRole('button', { name: 'Neutral Back', exact: true }).click();
  await expect(label).toHaveText('Pozycja zaznaczonych: back-neutral');
  for (const [n, pose] of [[2, 'belly-neutral'], [5, 'back-neutral'], [6, 'belly-neutral'], [8, 'belly-neutral']]) {
    await tick(n).click();
    await expect(label).toContainText(pose);
  }

  // Kolana 90° na odcinku: ten sam kąt na wszystkich, a sąsiad bez zmian.
  await tick(3).click();
  await tick(5).click({ modifiers: ['Shift'] });
  await editor.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
  await editor.getByRole('button', { name: 'Biodra i nogi' }).click();
  const knees = page.locator('#sliders').getByRole('spinbutton', { name: 'Kolana — wartość' });
  const before = await knees.inputValue();
  await knees.fill('90');
  for (const n of [4, 5]) {
    await tick(n).click();
    await expect(knees).toHaveValue('90');
  }
  await tick(6).click();
  await expect(knees).not.toHaveValue('90');
  await page.getByRole('button', { name: /Cofnij/ }).click();
  await tick(4).click();
  await expect(knees).toHaveValue(before);
});

test('wygładzanie: zygzak odcinka znika na żywo, suwak na zero i Cofnij oddają Tor sprzed zmiany', async ({ page }) => {
  const { editor, tick, slider, undo, set, read } = await openTrack(page);
  const smooth = slider(/^Wygładź/);
  // Suwak zaokrągla do swojej siatki, licząc od granicy sylwetki, więc porównanie co do centymetra.
  const side = async () => {
    const out = [];
    for (const n of [2, 3, 4, 5, 6, 7]) out.push(await read(n, /^W bok/));
    return out;
  };
  const asBefore = async () => (await side()).forEach((x, i) => expect(Math.abs(x - ZIGZAG[i + 1]), `waypoint ${i + 2}`).toBeLessThan(0.01));
  await asBefore();

  await tick(1).click();
  await expect(smooth).toBeDisabled(); // sam początek Toru stoi, więc nie ma czego wygładzać
  await tick(3).click();
  await tick(6).click({ modifiers: ['Shift'] });
  await set(smooth, 3);
  await expect(editor.getByText('3,0 s')).toBeVisible();
  await set(smooth, 0);
  await asBefore();

  await tick(3).click();
  await tick(6).click({ modifiers: ['Shift'] });
  // Prawdziwy gest, puszczony poza suwakiem: jedno Cofnij ma wrócić przed cały ruch, choć trwał dłużej niż okno sklejania.
  const box = await smooth.boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(600);
  await page.mouse.move(box.x + box.width + 40, box.y - 120, { steps: 4 });
  await page.mouse.up();
  await expect(smooth).toHaveValue('3');
  const now = await side();
  expect(Math.abs(now[0] - ZIGZAG[1])).toBeLessThan(0.01); // niezaznaczone stoją
  expect(Math.abs(now[5] - ZIGZAG[6])).toBeLessThan(0.01);
  // Z 20 cm; skrajne dociągają do niezaznaczonych sąsiadów, więc zostaje im najwięcej.
  for (const x of now.slice(1, 5)) expect(Math.abs(x)).toBeLessThan(0.13);
  await undo();
  await asBefore();

  // Tor po wygładzeniu przechodzi walidację serwera i wraca z biblioteki taki sam.
  await editor.getByRole('button', { name: 'Cały tor', exact: true }).click();
  await set(smooth, 3);
  await page.keyboard.press('ControlOrMeta+s');
  await expect
    .poll(async () => Math.max(...(await api(page, 'GET', `/clips/${slug}/`)).data.waypoints.slice(1, 7).map((k) => Math.abs(k.at.x))))
    .toBeLessThan(0.1);
});
