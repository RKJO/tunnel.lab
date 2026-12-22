import { test, expect } from '@playwright/test';
import { openStudio, panelTab, openSave } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

test.describe('Generator rund (etap B)', () => {
  let stamp;
  let track = null;
  let figures = [];

  test.beforeEach(async ({ page }) => {
    await openStudio(page);
    stamp = Date.now();
    track = await makeTrack(page, `E2E G ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    figures = [
      await makeFigure(page, `E2E ENT ${stamp}`, [track, track], { group: 'entry', code: 'ENT' }),
      // Kod wpisany „po ludzku” — generator ma go rozpoznać jako S-1 (D9, Review Focus 2).
      await makeFigure(page, `E2E S1 ${stamp}`, [track, track], { group: 'snake', code: 's1' }),
    ];
    await openStudio(page); // katalog z nowymi rekordami
  });

  test.afterEach(async ({ page }) => {
    const seqs = await api(page, 'GET', '/sequences/');
    for (const s of seqs.filter((r) => r.label.includes(String(stamp)))) await drop(page, 'sequences', s.slug);
    for (const f of figures) await drop(page, 'formations', f);
    if (track) await drop(page, 'clips', track);
    track = null;
  });

  const generator = async (page) => {
    await panelTab(page, 'Sekwencje');
    const gen = page.getByRole('region', { name: 'Generator rund' });
    await gen.getByRole('button', { name: 'Generator rund' }).click(); // startuje zwinięty (D12)
    return gen;
  };

  test('ręczna trójka → 17 kroków, runda 2 w lustrze, brakujące „?” blokują zapis (D10–D13)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const gen = await generator(page);
    await gen.getByLabel('Snake').selectOption('S-1');
    await gen.getByLabel('Vertical').selectOption('V-3');
    await gen.getByLabel('Mixer').selectOption('M-5');
    // CI: świeża baza — z 7 Figur tej trójki są tylko dwie z tego testu.
    await expect(gen).toContainText('W bibliotece 2 z 7 Figur 2-way');
    await gen.getByRole('button', { name: 'Ułóż Sekwencję' }).click();

    const steps = page.getByRole('list', { name: 'Kroki sekwencji' }).getByRole('listitem');
    await expect(steps).toHaveCount(17);
    await expect(steps.nth(0)).toContainText(`E2E ENT ${stamp}`);
    await expect(steps.nth(1)).toContainText(`E2E S1 ${stamp}`);
    await expect(steps.nth(2)).toContainText('? T-HD-SV');
    await expect(steps.nth(2)).toContainText('Przejście HD Snake → Vertical');
    for (const k of [6, 7, 8, 9, 10]) await expect(steps.nth(k).getByTitle('w lustrze')).toBeVisible();
    await expect(steps.nth(11).getByTitle('w lustrze')).toHaveCount(0);

    const name = page.getByLabel('Nazwa Sekwencji');
    await expect(name).toHaveValue('Speed D2W: S-1 / V-3 / M-5');
    await expect(page.locator('#card-sequence').getByRole('button', { name: 'Zapisz Sekwencję', exact: true })).toBeDisabled();
    await expect(page.locator('#card-sequence')).toContainText('Zapis po uzupełnieniu Figur: T-HD-SV');

    // Review Focus 3: Enter w polu nazwy omija przycisk — nic nie może pójść na serwer.
    await name.fill(`E2E gen ${stamp}`);
    await name.press('Enter');
    const saved = await api(page, 'GET', '/sequences/');
    expect(saved.filter((s) => s.label.includes(String(stamp)))).toEqual([]);

    // Review Focus 4: zaznaczenie brakującego kroku nie wywraca sceny.
    await steps.nth(2).getByRole('button').click();
    expect(errors).toEqual([]);
  });

  test('losowanie: N rund, „Losuj” ustawia rundę 1, klik w rundę ustawia trójkę (D8, D12)', async ({ page }) => {
    const gen = await generator(page);
    await gen.getByLabel('Liczba rund').fill('3');
    await gen.getByRole('button', { name: /Losuj/ }).click();
    const rounds = gen.getByRole('list', { name: 'Wylosowane rundy' }).getByRole('listitem');
    await expect(rounds).toHaveCount(3);
    const codes = async (k) => (await rounds.nth(k).innerText()).match(/S-\d · V-\d · M-\d/)[0].split(' · ');
    const [s1] = await codes(0);
    await expect(gen.getByLabel('Snake')).toHaveValue(s1);
    const [s, v, m] = await codes(1);
    await rounds.nth(1).getByRole('button').click();
    await expect(gen.getByLabel('Snake')).toHaveValue(s);
    await expect(gen.getByLabel('Vertical')).toHaveValue(v);
    await expect(gen.getByLabel('Mixer')).toHaveValue(m);
  });
});

test.describe('Formularz Figury — kody (etap B, D15)', () => {
  test('kod z tabeli ustawia grupę, nieznany jej nie rusza', async ({ page }) => {
    await openStudio(page);
    // Karta Figury stoi w kroku „Szyk” kolumny edycji.
    await page.locator('#editor').getByRole('tab', { name: 'Szyk', exact: true }).click();
    const figura = page.locator('#card-figure');
    await openSave(page);
    await figura.getByLabel('Kod Figury').fill('T-HD-SV');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('transition');
    await figura.getByLabel('Kod Figury').fill('EXIT-HU');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('exit');
    await figura.getByLabel('Kod Figury').fill('moja-figura');
    await expect(figura.getByLabel('Grupa Figury')).toHaveValue('exit');
  });
});
