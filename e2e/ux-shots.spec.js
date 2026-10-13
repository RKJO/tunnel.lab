/*
 * Zrzuty trzech stref studia (biblioteka | scena z playerem | edycja) do sesji UX/UI — nie test, narzędzie.
 * Bez UX_SHOTS_DIR pomijany. Zasiewa kilka rekordów, żeby biblioteka nie była pusta, i po sobie sprząta.
 *   API_URL=http://localhost:8001 UX_SHOTS_DIR=/tmp/ux npx playwright test e2e/ux-shots.spec.js
 * Wypisuje też szerokość sceny przy 1440 i 1280 px z biblioteką rozwiniętą i zwiniętą.
 */
import { test } from '@playwright/test';
import { logIn, openStudio, panelTab, showLibrary, showTracksOf } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

const OUT = process.env.UX_SHOTS_DIR;
test.use({ viewport: { width: 1440, height: 900 } });

test('zrzuty trzech stref do sesji UX/UI', async ({ page }) => {
  test.skip(!OUT, 'tylko ręcznie, z UX_SHOTS_DIR');
  test.setTimeout(600_000);
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
  const box = (selector) => page.locator(selector).boundingBox();
  const made = { clips: [], formations: [], sequences: [] };
  try {
    await logIn(page);
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await page.waitForTimeout(4000); // scena i katalog
    // Nietknięta kolumna edycji pokazuje „Od czego zacząć" — to jest ujęcie startowe.
    await page.getByRole('region', { name: 'Od czego zacząć' }).waitFor();
    await shot('01-start');

    // Menu „Nowy" w nagłówku biblioteki (startuje zwinięta do szyny).
    await showLibrary(page);
    await page.locator('#panel .newmenu summary').click();
    await shot('01b-menu-nowy');
    await page.keyboard.press('Escape');

    const a = await makeTrack(page, 'UX Snake po okręgu', [[-0.6, 1.4, 0], [0, 1.4, 0.6], [0.6, 1.4, 0]]);
    const b = await makeTrack(page, 'UX Vertical góra-dół', [[0, 1.0, 0], [0, 2.0, 0], [0, 1.0, 0]]);
    made.clips.push(a, b);
    const f1 = await makeFigure(page, 'UX Snake solo', [a], { group: 'snake', code: 'UX-S1' });
    const f2 = await makeFigure(page, 'UX Snake 2-way', [a, a], { group: 'snake', code: 'UX-S1', dts: [0, 0.8], disciplines: ['dynamic'] });
    const f4 = await makeFigure(page, 'UX Snake 4-way', [a, a, a, a], { group: 'snake', code: 'UX-S1', dts: [0, 0.8, 1.6, 2.4], disciplines: ['dynamic', 'fs'] });
    const v2 = await makeFigure(page, 'UX Vertical 2-way', [b, b], { group: 'vertical', code: 'UX-V1', dts: [0, 0.5], disciplines: ['vfs'] });
    // Długie nazwy: karty w wąskiej kolumnie edycji zawijają je, nic nie ma wystawać.
    const lt = await makeTrack(page, 'UX Bardzo długa nazwa toru do sprawdzenia zawijania w wąskiej kolumnie', [[0, 1.2, 0], [0.5, 1.2, 0]]);
    made.clips.push(lt);
    const lf = await makeFigure(page, 'UX Bardzo długa nazwa Figury do sprawdzenia zawijania w kolumnie', [lt], { group: 'snake', code: 'UX-DLUGI-KOD-1' });
    made.formations.push(f1, f2, f4, v2, lf);
    const seq = (data, label, disciplines) => api(page, 'POST', '/sequences/', { label, data, disciplines }).then((r) => r.slug);
    made.sequences.push(
      await seq({ id: 'nowa', count: 2, steps: [{ figure: f2 }, { figure: v2 }] }, 'UX Runda 2-way', ['dynamic']),
      await seq({ id: 'nowa', count: 4, steps: [{ figure: f4 }] }, 'UX Runda 4-way', ['fs'])
    );

    // Biblioteka: każda zakładka z wczytanym rekordem.
    await openStudio(page);
    await showTracksOf(page, 'Neutral Belly');
    await page.getByRole('button', { name: 'UX Snake po okręgu', exact: true }).click();
    await page.waitForTimeout(1500);
    await shot('02-biblioteka-pozycje-i-tory');

    // Podwinięcie miednicy z boku, jeden flyer: nogi idą z miednicą, tułów zostaje.
    const legs = page.locator('#editor .group__head', { hasText: 'Biodra i nogi' });
    await legs.click();
    await page.locator('.camstrip').getByRole('radio', { name: 'Bok' }).click();
    const tuck = page.locator('#editor').getByLabel('Miednica: podwinięcie — suwak');
    for (const [value, tag] of [['0', 'zero'], ['40', 'podwiniecie'], ['-40', 'wypiecie']]) {
      await tuck.fill(value);
      await page.waitForTimeout(1200);
      await shot(`04c-miednica-${tag}`);
    }
    await tuck.fill('0');
    await legs.click();
    await page.locator('.camstrip').getByRole('radio', { name: 'Swobodna' }).click();

    const loadFigure = async () => {
      await panelTab(page, 'Figury');
      await page.locator('#panel-figures').getByRole('button', { name: /UX Snake 4-way/ }).first().click();
      await page.waitForTimeout(2500);
    };
    await loadFigure();
    await shot('03-biblioteka-figury');
    // Filtr działu pod filtrem „way": tylko Figury z wybranym działem.
    const filtrDzialu = (tab) => page.locator(`#panel-${tab}`).getByRole('group', { name: 'Filtr działu' }).getByRole('button', { name: 'Dynamic', exact: true });
    await filtrDzialu('figures').click();
    await page.waitForTimeout(400);
    await shot('03b-biblioteka-figury-filtr-dzialu');
    await filtrDzialu('figures').click();

    // Edycja: cztery zakładki kolumny (pierwszy klik w niej zwija bibliotekę do szyny).
    const editor = page.locator('#editor');
    for (const [i, tab] of ['Pozycja ciała', 'Tor', 'Waypoint', 'Szyk'].entries()) {
      await editor.getByRole('tab', { name: tab, exact: true }).click();
      if (tab === 'Pozycja ciała') await editor.locator('.group__head', { hasText: 'Ciało' }).click();
      await page.waitForTimeout(600);
      await shot(`0${4 + i}-edycja-${tab.toLowerCase().replace(/\s+/g, '-')}`);
    }
    // Karta Figury z działami wczytanej Figury (Dynamic i FS włączone).
    await editor.locator('#card-figure').screenshot({ path: `${OUT}/07c-karta-figury-dzialy.png` });

    // Krok 1 z rozwiniętą partią: w scenie stoją tylko jej czerwone uchwyty (warstwa Punkty włączona).
    await editor.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    const strip = page.locator('.camstrip');
    const punkty = async () => {
      await strip.getByRole('button', { name: /Warstwy/ }).click();
      await strip.getByRole('button', { name: /Punkty/ }).click();
      await page.keyboard.press('Escape');
    };
    await punkty();
    for (const part of ['Głowa i ramiona', 'Biodra i nogi']) {
      await editor.locator('.group__head', { hasText: part }).click();
      await page.waitForTimeout(1200);
      await shot(`04b-pozycja-ciala-${part.toLowerCase().replace(/\s+/g, '-')}-uchwyty`);
    }
    await editor.locator('.group__head', { hasText: 'Biodra i nogi' }).click();
    await punkty();

    // Długie nazwy w kartach Toru i Figury (wczytanie z biblioteki zostawia kolumnę na bieżącym kroku).
    await showLibrary(page);
    await panelTab(page, 'Figury');
    await page.locator('#panel-figures').getByRole('button', { name: /Bardzo długa nazwa Figury/ }).first().click();
    await page.waitForTimeout(1500);
    for (const tab of ['Tor', 'Szyk']) {
      await editor.getByRole('tab', { name: tab, exact: true }).click();
      await page.waitForTimeout(600);
      await shot(`07b-edycja-${tab.toLowerCase()}-dluga-nazwa`);
      const overflow = await page.locator('.editor__tabpanel').evaluate((el) => el.scrollWidth - el.clientWidth);
      console.log(`KOLUMNA ${tab}: poziome przewijanie ${overflow} px`);
    }

    // Szerokość sceny: biblioteka zwinięta (stan po edycji) i rozwinięta, przy 1440 i 1280 px.
    for (const [width, height] of [[1440, 900], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await editor.getByRole('tab', { name: 'Waypoint', exact: true }).click();
      const collapsed = (await box('.scene-wrap')).width;
      await showLibrary(page);
      const expanded = (await box('.scene-wrap')).width;
      console.log(`SCENA ${width} px: biblioteka zwinięta ${Math.round(collapsed)} px, rozwinięta ${Math.round(expanded)} px`);
    }
    await page.waitForTimeout(1500);
    await shot('09-1280x720');

    // 721–1279 px: rozwinięta biblioteka leży nad sceną, kolumna edycji zostaje w układzie.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(1500);
    await shot('10-1024x768-biblioteka');

    // Telefon: tylko podgląd — scena, listwa widoku, player.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1500);
    await shot('11-390x844');
    const phone = { scena: await box('.scene-wrap'), listwa: await box('.camstrip'), player: await box('.playerbar') };
    for (const [name, b] of Object.entries(phone)) console.log(`TELEFON ${name}: y ${Math.round(b.y)}–${Math.round(b.y + b.height)} (${Math.round(b.height)} px)`);
    await page.locator('.hamburger').click();
    await page.waitForTimeout(600);
    await shot('12-390x844-szuflada');
    await page.locator('.hamburger').click();

    // Widok Sekwencji: pola kroku w kolumnie edycji, oś całości w playerze.
    await page.setViewportSize({ width: 1440, height: 900 });
    await panelTab(page, 'Sekwencje');
    await filtrDzialu('sequences').click();
    await page.waitForTimeout(400);
    await shot('08b-biblioteka-sekwencje-filtr-dzialu');
    await filtrDzialu('sequences').click();
    await page.locator('#panel-sequences').getByRole('button', { name: /UX Runda 2-way/ }).first().click();
    await page.waitForTimeout(2500);
    await shot('08-sekwencja');
  } finally {
    for (const s of made.sequences) await drop(page, 'sequences', s);
    for (const s of made.formations) await drop(page, 'formations', s);
    for (const s of made.clips) await drop(page, 'clips', s);
  }
});
