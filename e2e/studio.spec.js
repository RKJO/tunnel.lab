/*
 * Scenariusze instruktora, mierzone na prawdziwym stosie. Konwencja jak
 * w reszcie projektu: każdy scenariusz opisuje zachowanie użytkownika,
 * a tam, gdzie się da, ma kontrolę negatywną.
 */
import { test, expect } from '@playwright/test';
import { FIRST_RENDER, openStudio, openView, pickView, panelTab, showLibrary, logIn, openSave, saved, sceneRevealed, expandTree } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';
import { snakeLine } from '../src/anim/reference.js';

test.describe('bramka logowania', () => {
  // Anonim nie widzi już karty logowania, tylko publiczny player — e2e/viewer.spec.js.

  test('logowanie hasłem wpuszcza do studia z katalogiem pozycji', async ({ page }) => {
    await openStudio(page);
    for (const name of ['Neutral Back', 'Neutral Belly', 'Neutral Head Down']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
  });

  /*
   * Panel v3, uwaga 2: świeże studio (nic w `tunnel.panel`) startuje ZWINIĘTE —
   * osobno od `openStudio`, który dla reszty scenariuszy rozwija panel od razu
   * (patrz komentarz w helpers.js), żeby ten jeden test złapał stan przed tym
   * rozwinięciem.
   */
  test('świeże studio na desktopie startuje ze zwiniętym panelem (uwaga 2)', async ({ page }) => {
    await logIn(page);
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.locator('aside.panel')).toHaveClass(/panel--collapsed/);
    await expect(page.getByRole('button', { name: 'Rozwiń panel' })).toBeVisible();
    // Kontrola negatywna: zawartość panelu jest zamontowana, tylko schowana (L2).
    await expect(page.locator('.panel__title')).toBeHidden();
  });

  /*
   * I2 (final review): v2 pisał `collapsed:false` pod `tunnel.panel` na KAŻDYM pierwszym
   * montowaniu, więc np. u właściciela ten zapis nie był wyborem. Panel v3 czyta nowy klucz
   * (`tunnel.panel.v3`, `usePanelState.PANEL_KEY`) i w ogóle nie zagląda do starego — więc stary
   * `collapsed:false` nie ma prawa odblokować panelu.
   */
  test('I2: stary zapis `tunnel.panel` (v2, collapsed:false bez wyboru) nie odblokowuje panelu w v3', async ({ page }) => {
    await logIn(page);
    await page.addInitScript(() => localStorage.setItem('tunnel.panel', JSON.stringify({ collapsed: false })));
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.locator('aside.panel')).toHaveClass(/panel--collapsed/);
  });

  /*
   * Układ 2026-10-12: edycja wyszła z paska pod sceną do kolumny po prawej. Pasek startował
   * zwinięty (N1), bo zabierał scenie wysokość; kolumna jej nie zabiera, więc startuje ROZWINIĘTA —
   * od niej zaczyna się praca. Bez `openStudio`: ten test łapie stan świeżego studia.
   */
  test('świeże studio na desktopie startuje z rozwiniętą kolumną edycji i playerem pod sceną', async ({ page }) => {
    await logIn(page);
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.locator('#editor')).not.toHaveClass(/editor--collapsed/);
    await expect(page.getByRole('button', { name: 'Zwiń edycję' })).toBeVisible();
    // Praca zaczyna się od „Pozycja ciała", nie od „Waypoint".
    await expect(page.getByRole('tab', { name: 'Pozycja ciała', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Waypoint', exact: true })).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator('.playerbar')).toBeVisible();
  });
});

test.describe('biblioteka na start', () => {
  /*
   * Lista biblioteki jest zawsze rozwinięta (właściciel 2026-10-26; nagłówek „Biblioteka · n” nie jest już
   * przyciskiem) — zwija się cały panel, »/«. Przejście z karty („Tory tej Pozycji ›”) ma panel rozwinąć —
   * inaczej filtr ustawia się na liście, której nie widać. Osobno od `openStudio`.
   */
  test('biblioteka jest rozwinięta od razu po rozwinięciu panelu, a „Tory tej Pozycji ›” rozwija panel', async ({ page }) => {
    await logIn(page);
    const name = `E2E lib start ${Date.now()}`;
    const belly = await makeTrack(page, name, [[0, 1.2, 0]]); // stempel belly-neutral (api.js)
    try {
      await page.goto('/');
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await page.getByRole('button', { name: 'Rozwiń panel' }).click();
      const panel = page.locator('#panel');
      // Nagłówek to etykieta, nie przycisk; wiersze widać od razu.
      await expect(panel.locator('#panel-tracks .libhead')).toContainText(/^Biblioteka · \d+/);
      await expect(panel.locator('#panel-tracks .libhead').getByRole('button')).toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toBeVisible();

      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      // Panel zwinięty ręcznie do szyny; link z karty Pozycji w kolumnie edycji ma go rozwinąć z powrotem.
      await page.getByRole('button', { name: 'Zwiń panel' }).click();
      await expect(page.locator('aside.panel')).toHaveClass(/panel--collapsed/);
      await openSave(page);
      await page.locator('#editor #card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();
      await expect(page.locator('aside.panel')).not.toHaveClass(/panel--collapsed/);
      await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();
    } finally {
      await drop(page, 'clips', belly);
    }
  });
});

test.describe('studio', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('klik pozycji w katalogu podświetla ją i pokazuje jej cue-y', async ({ page }) => {
    await page.getByRole('button', { name: 'Neutral Head Down', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Neutral Head Down', exact: true })).toHaveClass(/btn--on/);
    // Kontrola negatywna: poprzednia pozycja gaśnie.
    await expect(page.getByRole('button', { name: 'Neutral Belly', exact: true })).not.toHaveClass(/btn--on/);
  });

  test('suwak strojenia liczy zmiany, Cofnij je zdejmuje', async ({ page }) => {
    // Strojenie ciała mieszka w zakładce kolumny edycji, nie w panelu bocznym.
    // Zakładka nazywa się „Pozycja ciała", grupa suwaków w niej — „Ciało".
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await page.locator('.group__head', { hasText: 'Ciało' }).click();
    const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    /*
     * Licznik zmian stoi w linii „Układasz waypoint …" w playerze pod sceną,
     * widocznej przy każdej zakładce kolumny edycji.
     */
    await expect(page.locator('.playerbar__now')).toContainText('1 zmiana');

    // Karta Pozycji (na górze tego kroku) mówi to samo, a zakładka biblioteki ma kropkę zmian (Z3, Z6).
    // Suwak zwinął bibliotekę.
    await expect(page.locator('#card-pose .pill')).toHaveText('1 zmiana');
    await showLibrary(page);
    await expect(page.locator('#panel-tab-tracks .panel__dot')).toBeVisible();

    /*
     * Cofanie siedzi nad zakładkami, nie w żadnej z nich — przechodzimy
     * więc na „Waypoint" i stamtąd cofamy zmianę ciała. Gdyby przycisk wrócił
     * do środka zakładki „Pozycja ciała", ten krok by go nie znalazł.
     */
    await page.getByRole('tab', { name: 'Waypoint', exact: true }).click();
    await page.getByRole('button', { name: /Cofnij/ }).click();
    await expect(page.locator('.playerbar__now')).not.toContainText('zmian');
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await expect(page.locator('#card-pose .pill')).toHaveText('bez zmian');
    await expect(page.locator('#panel-tab-tracks .panel__dot')).toHaveCount(0);
  });

  /*
   * Właściciel 2026-10-13: klik w Pozycję z biblioteki ma dać Pozycję taką, jaka jest zapisana —
   * także ponowny klik tej samej, gdy w międzyczasie ją przestrojono i nie zapisano.
   */
  test('ponowny klik w tę samą Pozycję zdejmuje niezapisane strojenie, Cofnij je przywraca', async ({ page }) => {
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await page.locator('.group__head', { hasText: 'Ciało' }).click();
    await page.getByLabel('Pochylenie przód-tył (X) — suwak').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.playerbar__now')).toContainText('1 zmiana');

    await showLibrary(page); // suwak zwinął bibliotekę
    await page.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
    await expect(page.locator('.playerbar__now')).not.toContainText('zmian');
    await expect(page.locator('#card-pose .pill')).toHaveText('bez zmian');

    await page.getByRole('button', { name: /Cofnij/ }).click();
    await expect(page.locator('.playerbar__now')).toContainText('1 zmiana');
  });

  /*
   * Właściciel 2026-10-13: partie to Ciało, Tors, Głowa i ramiona, Biodra i nogi; plecy to trzy kolumny
   * (łuk, skręty, skłony) po trzy kręgi, wszystko otwarte — bez zwiniętej listy.
   */
  test('Tors: łuk, skręty i skłony pleców otwarte, każdy w kolumnie po trzy kręgi', async ({ page }) => {
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await page.locator('.group__head', { hasText: /^Tors$/ }).click();
    for (const axis of ['łuk', 'skręt', 'skłon w bok']) {
      for (const vertebra of ['Góra pleców', 'Środek pleców', 'Dół pleców']) {
        await expect(page.getByLabel(new RegExp(`^${vertebra}: ${axis}.* — suwak$`))).toBeVisible();
      }
    }
    await expect(page.getByRole('button', { name: /Skręty pleców/ })).toHaveCount(0);
    // Przed kręgami stoi kolumna ruchów całego tułowia (łuk, skręt, skłon rozkładane na miednicę i kręgi).
    await expect(page.locator('.tuner__colname')).toHaveText(['Cały tułów', 'Łuk pleców', 'Skręty pleców', 'Skłony w bok']);
    await expect(page.getByLabel('Tułów: zgięcie ↔ łuk — suwak')).toBeVisible();
    await expect(page.getByRole('button', { name: 'A · lędźwie i miednica' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('grupy suwaków otwierają się po jednej — otwarcie jednej zamyka drugą', async ({ page }) => {
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    const cialo = page.locator('.group__head', { hasText: 'Ciało' });
    const tors = page.locator('.group__head', { hasText: /^Tors$/ });

    await cialo.click();
    await expect(cialo).toHaveAttribute('aria-expanded', 'true');

    // Właściwa rzecz: druga grupa wypycha pierwszą, zamiast otworzyć się obok.
    await tors.click();
    await expect(tors).toHaveAttribute('aria-expanded', 'true');
    await expect(cialo).toHaveAttribute('aria-expanded', 'false');

    // …a klik w otwartą zwija ją z powrotem do stanu startowego.
    await tors.click();
    await expect(tors).toHaveAttribute('aria-expanded', 'false');
  });

  test('uchwyty w scenie stoją tylko dla rozwiniętej partii kroku Pozycja ciała', async ({ page }) => {
    /*
     * Scena nie ma DOM-u uchwytów, więc `PoseHandles` zapisuje na płótnie `data-handles` — celowane stawy
     * uchwytów, które naprawdę stoją (brak atrybutu = żadnych). Właściciel 2026-10-12: rozwinięta partia
     * pokazuje w scenie tylko swoje punkty.
     */
    const canvas = page.locator('.scene-canvas canvas');
    const stand = async () => (await canvas.getAttribute('data-handles'))?.split(' ').sort();
    const sides = (joints) => joints.flatMap((j) => [`${j}_left`, `${j}_right`]).sort();
    const head = (name) => page.locator('.group__head', { hasText: name });
    const strip = page.locator('.camstrip');
    const punkty = strip.getByRole('button', { name: /Punkty/ });

    await openView(page);
    await punkty.click();
    await expect(punkty).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');

    // Krok 1, nic nie rozwinięte: warstwa włączona, a uchwytów nie ma.
    await expect(page.getByRole('tab', { name: 'Pozycja ciała', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect.poll(stand).toBeUndefined();

    await head('Biodra i nogi').click();
    await expect.poll(stand).toEqual(sides(['hip', 'knee', 'ankle']));

    // Partie się wymieniają: „Głowa i ramiona" zamykają „Biodra i nogi", w scenie zostają ręce i kark.
    await head('Głowa i ramiona').click();
    await expect.poll(stand).toEqual([...sides(['shoulder', 'elbow', 'wrist']), 'neck'].sort());

    await head('Tors').click();
    await expect.poll(stand).toEqual(['spineA', 'spineB']);

    // „Ciało" to ułożenie całej pozycji, nie kończyny: żadnych uchwytów, za to osie X/Y/Z suwaków.
    await head('Ciało').click();
    await expect(page.locator('.tuner__colname')).toHaveText(['Oś X', 'Oś Y', 'Oś Z']);
    const osie = page.getByRole('checkbox', { name: /^Osie w scenie/ });
    await expect(osie).toBeChecked();
    await expect.poll(stand).toBeUndefined();
    await expect(canvas).toHaveAttribute('data-axes', 'xyz');
    // Przełącznik przy „Ciele" gasi osie i zapala je z powrotem (właściciel 2026-10-13).
    await osie.uncheck();
    await expect(canvas).not.toHaveAttribute('data-axes');
    await osie.check();
    await expect(canvas).toHaveAttribute('data-axes', 'xyz');

    // Rozwinięta partia poza krokiem Pozycja ciała też nie pokazuje uchwytów; wraca razem z krokiem.
    await head('Biodra i nogi').click();
    await expect(canvas).not.toHaveAttribute('data-axes');
    await expect.poll(stand).toEqual(sides(['hip', 'knee', 'ankle']));
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await expect.poll(stand).toBeUndefined();
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await expect.poll(stand).toEqual(sides(['hip', 'knee', 'ankle']));

    // Warstwa „Punkty" gasi je także przy rozwiniętej partii.
    await openView(page);
    await punkty.click();
    await page.keyboard.press('Escape');
    await expect.poll(stand).toBeUndefined();
  });

  test('pasek edycji: wysokość z treści (otwarta partia bez przewijania), uchwyt ją zmienia i pamięta, dwuklik wraca', async ({ page }) => {
    /*
     * Pasek edycji pod sceną (właściciel 2026-10-26, po próbie kolumny z boku): domyślnie tak wysoki, jak jego
     * treść, a suwaki otwartej partii leżą na scenie i nie zmieniają jego wysokości (sesja 10) — a uchwyt na górnej
     * krawędzi podnosi go albo obniża; wysokość pamięta się w przeglądarce, dwuklik wraca do wysokości
     * z treści. Nagłówek, zakładki i stopka („Kopiuj wartości", „Reset", strony) zostają w pasku.
     */
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    const editor = page.locator('#editor');
    const scene = page.locator('.scene-wrap');

    const bar = await editor.boundingBox();
    await page.locator('.group__head', { hasText: /^Tors$/ }).click();
    await expect(page.locator('.sliders')).toBeVisible();
    expect(await editor.boundingBox()).toEqual(bar);
    const scroll = await page.locator('.editor__tabpanel').evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(scroll).toBeLessThanOrEqual(1);
    for (const part of ['.editor__head', '.editor__tabs', '.pose-tuner__foot']) {
      const box = await page.locator(part).boundingBox();
      expect(box.y, part).toBeGreaterThanOrEqual(bar.y);
      expect(box.y + box.height, part).toBeLessThanOrEqual(bar.y + bar.height + 1);
    }
    // Kontrola negatywna: pasek nie zjadł sceny.
    const sceneBefore = (await scene.boundingBox()).height;
    expect(sceneBefore).toBeGreaterThan(100);

    // Uchwyt: 80 px w górę = pasek wyższy o 80, scena niższa o 80. React rysuje wysokość dopiero po zdarzeniu ruchu
    // (na obciążonym komputerze prawie sekundę później), więc pomiar czeka na nią, a nie bierze jej od razu.
    const height = async (el) => (await el.boundingBox())?.height;
    const grip = page.getByRole('separator', { name: 'Wysokość paska edycji' });
    const g = await grip.boundingBox();
    const [gx, gy] = [g.x + g.width / 2, g.y + g.height / 2];
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.mouse.move(gx, gy - 80, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => height(editor)).toBeCloseTo(bar.height + 80, -1);
    await expect.poll(() => height(scene)).toBeCloseTo(sceneBefore - 80, -1);

    // Wysokość pamięta się po przeładowaniu (partia już nie jest otwarta, a pasek i tak trzyma swoje).
    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect.poll(() => height(editor)).toBeCloseTo(bar.height + 80, -1);

    // Dwuklik w uchwyt: z powrotem wysokość z treści.
    await grip.dblclick();
    await expect.poll(() => height(editor)).toBeCloseTo(bar.height, -1);
  });

  test('pasek edycji zwija się do nagłówka, oddaje scenie wysokość i pamięta wybór po przeładowaniu', async ({ page }) => {
    const scene = page.locator('.scene-wrap');
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await page.locator('.group__head', { hasText: /^Tors$/ }).click();
    const before = (await scene.boundingBox()).height;
    await page.getByRole('button', { name: 'Zwiń edycję' }).click();
    const expand = page.getByRole('button', { name: 'Rozwiń edycję' });
    // Jeden przycisk na oba stany: fokus zostaje na nim, nie ucieka do <body>.
    await expect(expand).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Waypoint', exact: true })).toBeHidden();
    expect((await page.locator('#editor').boundingBox()).height).toBeLessThan(70);
    expect((await scene.boundingBox()).height).toBeGreaterThan(before + 80);
    // Kontrola negatywna: player i listwa widoku nie należą do paska edycji — zostają.
    await expect(page.getByRole('button', { name: 'Dodaj waypoint' })).toBeVisible();
    await expect(page.locator('.camstrip').getByRole('button', { name: /^Widok/ })).toBeVisible();

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(expand).toBeVisible();
    await expand.click();
    await expect(page.getByRole('tab', { name: 'Waypoint', exact: true })).toBeVisible();
  });

  /*
   * Właściciel 14.10: biblioteka zostaje, jak ją zostawiono — ani edycja w pasku, ani gest w scenie jej nie zwijają
   * (12.10 zwijały), także na tablecie, gdzie leży nad sceną. Zwija się ręcznie, »/«.
   */
  test('biblioteka zostaje przy edycji i geście w scenie, także na tablecie', async ({ page }) => {
    const panel = page.locator('aside.panel');
    // Suwak „W bok" stoi w kroku Waypoint, a studio startuje w „Pozycja ciała" (partie zwinięte, bez suwaków).
    await page.getByRole('tab', { name: 'Waypoint', exact: true }).click();
    await page.getByRole('slider', { name: /^W bok/ }).click();
    await expect(panel).not.toHaveClass(/panel--collapsed/);

    // Uchwyt w scenie, ujęcie z góry: jedyny waypoint toru stoi na osi komory, czyli na środku kadru.
    const strip = page.locator('.camstrip');
    await openView(page);
    await strip.getByRole('button', { name: /^Tor/ }).click();
    await pickView(page, 'Góra');
    await page.waitForTimeout(2500); // dojazd kamery
    const canvas = await page.locator('.scene-wrap').boundingBox();
    const x = canvas.x + canvas.width / 2;
    const y = canvas.y + canvas.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 15, y + 5, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(panel).not.toHaveClass(/panel--collapsed/);

    // Tablet: rozwinięta biblioteka leży nad sceną i lewą częścią paska — fokus zamiast kliku w zasłonięty suwak.
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.getByRole('slider', { name: /^W bok/ }).focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    await expect(panel).not.toHaveClass(/panel--collapsed/);
  });

  /*
   * Wiatr (właściciel 14.10): w nagłówku paska, z włącznikiem; turbulencji nie ma. Scena nie ma DOM-u, więc
   * sprawdzamy stan przełącznika i napis przycisku — ruch w scenie ocenia oko.
   */
  test('wiatr w nagłówku paska: włącznik, nawiew i bezwładność, bez turbulencji', async ({ page }) => {
    const wind = page.locator('#editor .editor__head').getByRole('button', { name: /^Wiatr/ });
    await expect(wind).toHaveText(/wył\./);
    await wind.click();
    const on = page.getByRole('button', { name: 'Włączony' });
    await expect(on).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('slider', { name: /Turbulencja/ })).toHaveCount(0);
    await on.click();
    await expect(on).toHaveAttribute('aria-pressed', 'true');
    await expect(wind).toHaveText(/35%/);
    await on.click();
    await expect(wind).toHaveText(/wył\./);
    // Ruszenie suwaka włącza wiatr.
    await page.getByRole('slider', { name: /^Nawiew/ }).fill('80');
    await expect(on).toHaveAttribute('aria-pressed', 'true');
    await expect(wind).toHaveText(/80%/);
    await page.getByRole('slider', { name: /^Bezwładność/ }).fill('0');
    await expect(page.getByRole('group', { name: 'Wiatr' }).locator('output').last()).toHaveText('0%');
    // Wiatru nie ma już w kroku Pozycja ciała.
    await page.locator('.group__head', { hasText: 'Ciało' }).click();
    await expect(page.locator('.pose-tuner').getByText('Nawiew')).toHaveCount(0);
  });

  test('przeciąganie punktu waypointu zależy od widoku: Góra po komorze, Przód i Bok tylko wysokość, Swobodna tylko zaznacza', async ({ page }) => {
    // Cztery widoki po ~30 s klików i dojazdów kamery; na runnerze CI klik to ~2 s, a bieg 38378164642
    // padł dwa razy na limicie 120 s w trzecim widoku, choć dwa wcześniejsze biegi przeszły.
    test.slow();
    /*
     * Cel kamery stoi w (0; 2,2; 0), więc waypoint ustawiony suwakami w tym miejscu leży w każdym widoku
     * dokładnie na środku płótna — tam chwytamy punkt. Suwaki w kroku Waypoint działają w każdym widoku;
     * służą tu i do ustawienia punktu, i do odczytu, co przeciągnięcie zrobiło.
     */
    await openStudio(page);
    const editor = page.locator('#editor');
    await editor.getByRole('tab', { name: 'Waypoint', exact: true }).click();
    const suwak = {
      x: editor.getByRole('slider', { name: /^W bok/ }),
      z: editor.getByRole('slider', { name: /^Przód \/ tył/ }),
      y: editor.getByRole('slider', { name: /^Wysokość/ }),
    };
    // `fill` odrzuca wartości spoza siatki kroku suwaka ("Malformed value"); przypisanie `value` zaokrągla do niej.
    const wpisz = (loc, v) =>
      loc.evaluate((el, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, v);
    const ustaw = async () => {
      await wpisz(suwak.x, '0');
      await wpisz(suwak.z, '0');
      await wpisz(suwak.y, '2.2');
    };
    const odczyt = async () => ({
      x: Number(await suwak.x.inputValue()),
      z: Number(await suwak.z.inputValue()),
      y: Number(await suwak.y.inputValue()),
    });
    const strip = page.locator('.camstrip');
    await openView(page);
    await strip.getByRole('button', { name: /^Tor/ }).click();
    await page.keyboard.press('Escape');
    // Widok i punkt ustawiony na środku płótna; zwraca stan przed przeciągnięciem.
    const przygotuj = async (widok) => {
      await ustaw();
      await pickView(page, widok);
      await page.waitForTimeout(2500); // dojazd kamery
      return odczyt();
    };
    const przeciagnij = async (dx, dy) => {
      const b = await page.locator('.scene-wrap').boundingBox(); // środek kadru, nie płótna: to wychodzi pod górny rząd
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
      return odczyt();
    };
    const start = await przygotuj('Cała komora'); // tu waypoint z 2,2 m stoi na środku kadru
    expect(start.x).toBeCloseTo(0, 1);
    expect(start.z).toBeCloseTo(0, 1);
    expect(start.y).toBeCloseTo(2.2, 1);

    // Swobodna, Cała komora i ujęcia sędziowskie: punkt tylko zaznacza, nie przesuwa.
    expect(await przeciagnij(70, 50)).toEqual(start);

    // Góra: po płaszczyźnie poziomej — „W bok" i „Przód / tył" się zmieniają, wysokość stoi.
    await przygotuj('Góra');
    const gora = await przeciagnij(70, 50);
    expect(gora.x).not.toBe(start.x);
    expect(gora.z).not.toBe(start.z);
    expect(gora.y).toBe(start.y);

    // Przód i Bok: tylko wysokość, także przy ruchu myszy w poziomie.
    for (const widok of ['Przód', 'Bok']) {
      await przygotuj(widok);
      const po = await przeciagnij(40, -60);
      expect(po.y, widok).toBeGreaterThan(start.y);
      expect(po.x, widok).toBe(start.x);
      expect(po.z, widok).toBe(start.z);
    }
  });

  test('listwa Kamera działa też przy zwiniętej kolumnie edycji', async ({ page }) => {
    /*
     * Listwa stoi nad sceną, poza kolumną edycji — kamera ma zostać osiągalna
     * ZAWSZE (właściciel, sesja 2026-09-22). Fold „Widok" zniknął z panelu
     * bocznego, więc gdyby listwa przepadła razem ze zwiniętą kolumną,
     * sterowanie ujęciami nie istniałoby nigdzie.
     */
    const strip = page.locator('.camstrip');
    const widok = strip.getByRole('button', { name: /^Widok/ });
    const sideline = strip.getByRole('radio', { name: /Sideline/ });
    await page.getByRole('button', { name: 'Zwiń edycję' }).click();
    await expect(page.locator('#editor')).toHaveClass(/editor--collapsed/);
    await expect(widok).toBeVisible();
    await expect(strip.getByRole('button', { name: /Szyba/ })).toHaveCount(0);
    await openView(page);

    /*
     * Ujęcia sędziowskie stoją ZAWSZE (przegląd 2026-09-23). Wcześniej
     * pojawiały się dopiero po włączeniu „Linii" — przełącznika, którego nazwa
     * o kamerach nie wspomina — więc najbardziej domenowa funkcja aplikacji
     * była odkrywalna wyłącznie przypadkiem.
     */
    await expect(sideline).toBeVisible();
    await expect(sideline).not.toBeChecked();

    /*
     * Warstwy stoją w tym samym menu „Widok" co kamery (sesja 9). Stan niosą
     * `aria-pressed`, nie sama klasa CSS: wcześniej „włączona" istniała
     * wyłącznie jako kolor, więc czytnik ekranu nie odczytywał go wcale.
     */
    const szyba = strip.getByRole('button', { name: /Szyba/ });
    /*
     * Domyślnie świeci się TYLKO Szyba (właściciel 2026-09-23): start ma
     * pokazywać samą komorę z flyerem zwróconym do widza, a odniesienia
     * zawodowe, uchwyty i tor dokłada się dopiero wtedy, gdy są potrzebne.
     */
    await expect(szyba).toHaveAttribute('aria-pressed', 'true');
    for (const name of [/Linie/, /Punkty/, /^Tor/, /Śledź/]) {
      await expect(strip.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    }
    await page.keyboard.press('Shift+Digit1');
    await expect(szyba).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Shift+Digit1');
    await expect(szyba).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(szyba).toHaveCount(0);
    await openView(page);

    /*
     * Wybór ujęcia sędziowskiego SAM zapala linie (bez nich nie ma czego
     * oceniać) i gasi śledzenie — FAI 4.3 wymaga kamery statycznej. „Śledź"
     * nie jest już wyszarzonym przyciskiem, tylko zwykłą, odznaczoną warstwą.
     */
    await sideline.click();
    await expect(sideline).toBeChecked();
    await expect(strip.getByRole('button', { name: /Linie/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(strip.getByRole('button', { name: /Śledź/ })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');

    // Skróty 1-6 to obietnica złożona podpowiedziami przy etykietach.
    await page.keyboard.press('2');
    await openView(page);
    await expect(strip.getByRole('radio', { name: /Przód/ })).toBeChecked();
    await expect(sideline).not.toBeChecked();

    // Kontrola negatywna: w panelu bocznym nie ma już foldu „Widok".
    await expect(page.locator('aside.panel').getByText('Widok', { exact: true })).toHaveCount(0);
  });

  test('wzorzec Carving stawia 12 waypointów i daje się odtworzyć', async ({ page }) => {
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    // 12 zmierzonych waypointów na obrót — przyciski waypointów 1..12.
    await expect(page.getByRole('button', { name: '12', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
    await page.getByRole('button', { name: 'Pauza' }).click();
    await expect(page.getByRole('button', { name: 'Odtwórz' })).toBeVisible();
  });

  test('wzorcowa linia Snake\'a: szeroko, węziej aż do busta i z powrotem do lotu; przy innym Torze jej nie ma', async ({ page }) => {
    const line = snakeLine(1);
    const points = Array.from({ length: 31 }, (_, k) => line.at((k / 30) * line.length)).map(({ x, z }) => [x, 1.6, z]);
    const waypoints = points.map(([x, y, z], i) => ({ t: i * 0.2, at: { x, y, z }, ...(i === 0 ? { poseId: 'head-down-neutral' } : {}) }));
    const label = `E2E snake ${Date.now()}`;
    const { slug: snake } = await api(page, 'POST', '/clips/', { label, data: { id: 'nowy', label, closed: false, facing: 'outface', waypoints } });
    const circle = await makeTrack(page, `E2E krąg ${Date.now()}`, points.slice(0, 12).map((_, k) => [Math.cos(k / 2), 1.6, Math.sin(k / 2)]), 0.3);
    const tor = page.getByRole('tab', { name: 'Tor', exact: true });
    const button = page.getByRole('button', { name: 'Wzorcowa linia Snake’a' });
    try {
      await page.goto(`/?track=${circle}`);
      await tor.click(FIRST_RENDER);
      await expect(page.getByRole('button', { name: 'Pętla' })).toBeVisible();
      await expect(button).toHaveCount(0);

      await page.goto(`/?track=${snake}`);
      await tor.click(FIRST_RENDER);
      await button.click();
      const card = page.getByRole('group', { name: 'Wzorcowa linia' });
      await expect(card.getByRole('status')).toHaveText(/^Wzorzec: [\d,]+ m, [\d,]+ s\. Lot \(cienka linia\): [\d,]+ m, [\d,]+ s\.$/);
      await expect(card).toContainText('Całe ciało przechodzi każdą linię');
      // Suwak liczy się od lotu, więc tam i z powrotem daje to samo.
      const wide = await card.getByRole('status').textContent();
      await card.getByLabel('Szerokość linii').fill('0.4');
      await expect(card).toContainText(/(Bust|Na styk).*Sideline, róg/);
      await card.getByLabel('Szerokość linii').fill('1');
      await expect(card.getByRole('status')).toHaveText(wide);

      await card.getByRole('button', { name: 'Wróć do lotu' }).click();
      await expect(button).toBeVisible();
      await expect(page.getByText('Układasz waypoint 1 z 31')).toBeVisible();
    } finally {
      await drop(page, 'clips', snake);
      await drop(page, 'clips', circle);
    }
  });

  test('zapisany tor trafia na listę, drugi zapis aktualizuje zamiast dublować', async ({ page }) => {
    const name = `E2E tor ${Date.now()}`;
    await panelTab(page, 'Tory');
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await openSave(page);
    await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
    await page.getByRole('button', { name: 'Zapisz nowy tor' }).click();

    // Zapisany tor jest od razu wczytany, a przycisk w karcie mówi, co zrobi następnym razem.
    await showLibrary(page);
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();
    await saved(page, name);
    await openSave(page);
    const update = page.getByRole('button', { name: `Aktualizuj „${name}”` });
    await expect(update).toBeVisible();

    // Kontrola negatywna: aktualizacja nie dokłada drugiego wiersza na liście.
    await update.click();
    await saved(page, name);
    await expect(page.locator('.row', { hasText: name })).toHaveCount(1);

    // Sprzątanie: usunięcie znika z listy.
    await showLibrary(page);
    await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    await page.getByRole('button', { name: 'Usuń teraz' }).click();
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toHaveCount(0);
  });

  test('zapisana pozycja wchodzi do katalogu i daje się usunąć', async ({ page }) => {
    const name = `E2E poza ${Date.now()}`;
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await openSave(page);
    await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
    await page.getByRole('button', { name: 'Zapisz nową' }).click();

    await showLibrary(page);
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();

    // Kontrola negatywna: „Anuluj” w modalu niczego nie kasuje.
    await page.getByRole('button', { name: `Usuń pozycję ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Anuluj' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();

    // „Cofnij”: wiersz znika od razu, a wraca, zanim DELETE poszedł na serwer.
    await page.getByRole('button', { name: `Usuń pozycję ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    await page.locator('.undo').getByRole('button', { name: 'Cofnij' }).click();
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();

    await page.getByRole('button', { name: `Usuń pozycję ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/poses/'));
    await page.getByRole('button', { name: 'Usuń teraz' }).click();
    expect((await gone).status()).toBe(204);
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  });

  test('„Zapisz nową” na bazie Pozycji z bazy tworzy nową, oryginał bez zmian (A1, A6)', async ({ page }) => {
    const base = `E2E baza ${Date.now()}`;
    const copy = `${base} kopia`;
    const field = page.locator('input[placeholder="np. Sit fly, Back fly, Forward"]');
    try {
      await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await field.fill(base);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      // Wczytana własna Pozycja: „Aktualizuj” i pole nowej naraz, pole puste (A1, A8).
      await saved(page, base);
      await openSave(page);
      await expect(page.getByRole('button', { name: `Aktualizuj „${base}”` })).toBeVisible();
      await expect(field).toHaveValue('');
      const before = (await api(page, 'GET', '/poses/')).find((p) => p.name === base);

      await page.locator('.group__head', { hasText: 'Ciało' }).click();
      const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
      await slider.focus();
      await page.keyboard.press('ArrowRight');
      // Ta sama nazwa małymi literami to ten sam slug: upsert nadpisałby oryginał, więc „Nadpisz” pyta (A2).
      await openSave(page);
      await field.fill(base.toLowerCase());
      await expect(page.locator('#card-pose [data-save]')).toHaveText(`Nadpisz „${base}”`);
      page.once('dialog', (d) => d.dismiss());
      await page.locator('#card-pose [data-save]').click();
      await field.fill(copy);
      // Wpisana nazwa przestawia główny zapis na nową (A6).
      await expect(page.locator('#card-pose [data-save]')).toHaveText('Zapisz nową');
      await page.keyboard.press('Control+s');
      await saved(page, copy);
      await openSave(page);
      await expect(page.getByRole('button', { name: `Aktualizuj „${copy}”` })).toBeVisible();

      // Kontrola negatywna: oryginał na serwerze bez zmian.
      const after = (await api(page, 'GET', '/poses/')).find((p) => p.name === base);
      expect(after.data).toEqual(before.data);
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name.startsWith(base))) await drop(page, 'poses', p.slug);
    }
  });

  test('nowa Pozycja z kategorią „Head up” ma w API kind head-up, category sit i data.orientation head-up (KT5, KT8, Task 12)', async ({ page }) => {
    const name = `E2E kategoria ${Date.now()}`;
    try {
      await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await page.getByLabel('Kategoria pozycji').selectOption('head-up');
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      await saved(page, name);
      await openSave(page);
      await expect(page.getByRole('button', { name: `Aktualizuj „${name}”` })).toBeVisible();
      const rec = (await api(page, 'GET', '/poses/')).find((p) => p.name === name);
      expect([rec.kind, rec.category, rec.data.category, rec.data.orientation]).toEqual(['head-up', 'sit', 'sit', 'head-up']);
      await expect(page.getByLabel('Kategoria pozycji')).toHaveValue('head-up');
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name === name)) await drop(page, 'poses', p.slug);
    }
  });

  /*
   * Właściciel 2026-10-13: Pozycje w kategorii da się ułożyć w bibliotece, a ułożenie ma zostać w bazie.
   * Kategoria „Door" ma jedną Pozycję z katalogu — dokładamy dwie własne i przestawiamy drugą nad pierwszą.
   */
  test('Kolejność Pozycji w kategorii: ◀ przestawia kafel, zapis w bazie przeżywa przeładowanie', async ({ page }) => {
    const stamp = Date.now();
    const [a, b] = [`E2E kolejność A ${stamp}`, `E2E kolejność B ${stamp}`];
    try {
      const door = await api(page, 'GET', '/poses/door-neutral/');
      for (const name of [a, b]) {
        await api(page, 'POST', '/poses/', { name, kind: 'door', category: door.category, data: door.data });
      }
      await page.reload();
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await showLibrary(page);

      // Grupa, w której stoją moje Pozycje (kategoria „Door"). Katalog po przeładowaniu dochodzi z API
      // i na obciążonej maszynie potrafi przyjść po kilku sekundach (jak pierwsze wyrenderowanie studia) —
      // czekamy na wiersz, zanim policzymy (lista jest zawsze rozwinięta, nic jej nie otwiera „po drodze").
      const group = page.locator('.libgroup').filter({ has: page.locator('.row__name', { hasText: a }) });
      await expect(group.locator('.row__name', { hasText: a })).toBeVisible(FIRST_RENDER);
      const mine = async () => (await group.locator('.row__name').allTextContents()).filter((n) => n.startsWith('E2E kolejność'));
      expect(await mine()).toEqual([a, b]);

      // Kontrola negatywna: bez trybu „Kolejność" nie ma przycisków przesuwania.
      await expect(group.getByRole('button', { name: `Przesuń ${b} wcześniej` })).toHaveCount(0);
      await group.getByRole('button', { name: 'Kolejność', exact: true }).click();
      const up = group.getByRole('button', { name: `Przesuń ${b} wcześniej` });
      await up.click();
      await expect.poll(mine).toEqual([b, a]);

      // W bazie: ułożone Pozycje mają kolejne numery, a Pozycja B stoi przed A.
      const stored = Object.fromEntries((await api(page, 'GET', '/poses/')).map((p) => [p.name, p.order]));
      expect(stored[b]).toBeGreaterThan(0);
      expect(stored[b]).toBeLessThan(stored[a]);

      await page.reload();
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await showLibrary(page);
      // Po przeładowaniu katalog znów dochodzi z API — ten sam zapas czasu co wyżej.
      await expect.poll(mine, FIRST_RENDER).toEqual([b, a]);
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name.startsWith('E2E kolejność'))) await drop(page, 'poses', p.slug);
    }
  });

  test('podwinięcie miednicy: suwak w partii „Biodra i nogi”, zapisana Pozycja niesie kąt (walidacja serwera)', async ({ page }) => {
    const name = `E2E miednica ${Date.now()}`;
    try {
      await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await page.locator('.group__head', { hasText: 'Biodra i nogi' }).click();
      const slider = page.getByLabel('Miednica: podwinięcie — suwak');
      await slider.focus();
      for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
      const tuck = Number(await slider.inputValue());
      expect(tuck).toBeGreaterThan(0);
      await openSave(page);
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      await saved(page, name);
      await openSave(page);
      await expect(page.getByRole('button', { name: `Aktualizuj „${name}”` })).toBeVisible();
      const rec = (await api(page, 'GET', '/poses/')).find((p) => p.name === name);
      expect(rec.data.joints.pelvis.tuck).toBe(tuck);
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name === name)) await drop(page, 'poses', p.slug);
    }
  });

  test('fokus z klawiatury jest widoczny na przyciskach panelu', async ({ page }) => {
    const btn = page.getByRole('button', { name: 'Neutral Belly', exact: true });
    await btn.focus();
    // :focus-visible zapala się przy fokusie z klawiatury — obwódka musi być realna.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(() =>
      getComputedStyle(document.activeElement).outlineStyle,
    );
    expect(outline).toBe('solid');
  });

  test('układ: panel na całą wysokość okna, obok niego od góry listwa widoku, scena, player i pasek edycji (L1)', async ({ page }) => {
    const vp = page.viewportSize();
    const box = (selector) => page.locator(selector).boundingBox();
    const panel = await box('aside.panel');
    expect(panel.y).toBe(0);
    expect(panel.height).toBeGreaterThanOrEqual(vp.height - 1);
    expect(panel.x).toBe(0);

    const strip = await box('.camstrip');
    const scene = await box('.scene-wrap');
    const player = await box('.playerbar');
    const editor = await box('#editor');
    // Kontrola negatywna: nic ze środka nie wchodzi pod panel ani poza okno.
    for (const part of [strip, scene, player, editor]) {
      expect(part.x).toBeGreaterThanOrEqual(panel.x + panel.width - 1);
      expect(part.x + part.width).toBeLessThanOrEqual(vp.width + 1);
    }
    expect(strip.y + strip.height).toBeLessThanOrEqual(scene.y + 1);
    expect(scene.y + scene.height).toBeLessThanOrEqual(player.y + 1);
    expect(player.y + player.height).toBeLessThanOrEqual(editor.y + 1);
    expect(editor.y + editor.height).toBeLessThanOrEqual(vp.height + 1);
    // Przy 1280 px, z rozwiniętym panelem, scena ma jeszcze ok. 600 px szerokości.
    expect(scene.width).toBeGreaterThan(590);
  });

  test('zwinięcie panelu zachowuje wpisaną frazę i pamięta się po przeładowaniu (L2)', async ({ page }) => {
    await panelTab(page, 'Tory');
    // Panel to sama biblioteka — wpisać da się w niej szukajkę (nazwy zapisu stoją w kolumnie edycji).
    const field = page.getByRole('searchbox', { name: 'Szukaj Pozycji lub Toru' });
    await field.fill('E2E w trakcie pisania');
    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await expect(field).toBeHidden();
    expect((await page.locator('aside.panel').boundingBox()).width).toBeLessThan(60);
    await page.locator('.panel__rail').getByRole('button', { name: /^Pozycje i Tory/ }).click();
    await expect(field).toHaveValue('E2E w trakcie pisania');

    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.getByRole('button', { name: 'Rozwiń panel' })).toBeVisible();
  });

  test('Ctrl+S zapisuje Tor z karty w kolumnie edycji — także przy zwiniętym panelu (Z4)', async ({ page }) => {
    const name = `E2E ctrl-s ${Date.now()}`;
    try {
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await panelTab(page, 'Tory');
      const rows = page.locator('#panel-tracks .row');
      const before = await rows.count();

      // Kontrola negatywna: pusta nazwa = wyłączony przycisk (naprawdę wyłączony,
      // nie tylko "nic nie widać się zmieniło"), Ctrl+S nic nie zapisuje.
      await expect(page.locator('#card-track [data-save]')).toBeDisabled();
      await page.keyboard.press('Control+s');
      await expect(rows).toHaveCount(before);

      // Bibliotekę obok sceny zwijamy ręcznie — edycja już jej nie zwija (właściciel 14.10).
      await openSave(page);
      await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
      await page.getByRole('button', { name: 'Zwiń panel' }).click();
      await expect(page.locator('aside.panel')).toHaveClass(/panel--collapsed/);
      await page.keyboard.press('Control+s');
      await page.getByRole('button', { name: 'Rozwiń panel' }).click();
      await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();
      await expect(page.locator('#card-track .pill')).toHaveText('bez zmian');

      await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
      await page.getByRole('button', { name: 'Usuń teraz' }).click();
      await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toHaveCount(0);
    } finally {
      // Siatka bezpieczeństwa: jeśli asercja wyżej padnie przed „Usuń tor”, zapisany
      // przez Ctrl+S Tor zostałby na serwerze na stałe (M9, final review).
      const clips = await api(page, 'GET', '/clips/');
      for (const c of clips.filter((r) => r.label === name)) await drop(page, 'clips', c.slug);
    }
  });

  test('Ctrl+S zapisuje kartę kroku kolumny edycji: znaczek skrótu stoi przy tej, którą widać (J6, J7)', async ({ page }) => {
    const name = `E2E ctrl-s poza ${Date.now()}`;
    const bar = page.locator('#editor');
    try {
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await openSave(page);
      await expect(page.locator('#card-track .kbd')).toBeVisible();
      await expect(page.locator('#card-pose .kbd')).toHaveCount(0);
      await expect(page.locator('#card-track [data-save]')).toBeDisabled();
      // Kontrola negatywna: z kroku Tor Ctrl+S nie zapisuje Pozycji, choć jej karta czeka schowana.
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.keyboard.press('Control+s');
      await showLibrary(page);
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
      // Karta Pozycji dostaje skrót, gdy kolumna wróci do jej kroku — wpisana nazwa przeżyła zmianę kroku.
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await expect(bar.getByLabel('Nazwa pozycji')).toHaveValue(name);
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await page.keyboard.press('Control+s');
      await showLibrary(page);
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
      // Zapis przemontował kartę Pozycji, a znaczek dalej stoi przy niej (krok się nie zmienił).
      await openSave(page);
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
    } finally {
      const poses = await api(page, 'GET', '/poses/');
      for (const p of poses.filter((r) => r.name === name)) await drop(page, 'poses', p.slug);
    }
  });

  test('filtr powiązań: Pozycja zostawia w Torach tylko swoje Tory, × go zdejmuje (R2, R3)', async ({ page }) => {
    const stamp = Date.now();
    const belly = await makeTrack(page, `E2E rel belly ${stamp}`, [[0, 1.2, 0]]); // stempel belly-neutral (api.js)
    const back = (
      await api(page, 'POST', '/clips/', {
        label: `E2E rel back ${stamp}`,
        data: {
          id: 'nowy',
          label: `E2E rel back ${stamp}`,
          closed: false,
          facing: 'fixed',
          waypoints: [{ t: 0, at: { x: 0, y: 1.2, z: 0 }, poseId: 'back-neutral' }],
        },
      })
    ).slug;
    try {
      await openStudio(page);
      const panel = page.locator('#panel');
      // Kontrola negatywna: bez filtra Tor „back” jest na liście.
      await panelTab(page, 'Tory');
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toBeVisible();
      await panelTab(page, 'Pozycje');
      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      await page.locator('#editor').getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await page.locator('#editor #card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();

      await expect(panel.locator('.filterchip')).toContainText('Neutral Belly');
      await expect(panel.getByRole('tab', { name: /^Pozycje i Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.getByRole('button', { name: `E2E rel belly ${stamp}`, exact: true })).toBeVisible();
      // Kontrola negatywna: Tor bez tej Pozycji znika z listy.
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toHaveCount(0);

      await panel.getByRole('button', { name: 'Zdejmij filtr powiązań' }).click();
      await expandTree(page); // kategorie schowane filtrem wracają zwinięte
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toBeVisible();
    } finally {
      await drop(page, 'clips', belly);
      await drop(page, 'clips', back);
    }
  });

  test('chip kategorii zostawia Pozycje i Tory tej kategorii, drugi klik zdejmuje (F1, F2)', async ({ page }) => {
    const stamp = Date.now();
    const belly = await makeTrack(page, `E2E chip belly ${stamp}`, [[0, 1.2, 0]]); // stempel belly-neutral
    const back = (
      await api(page, 'POST', '/clips/', {
        label: `E2E chip back ${stamp}`,
        data: {
          id: 'nowy',
          label: `E2E chip back ${stamp}`,
          closed: false,
          facing: 'fixed',
          waypoints: [{ t: 0, at: { x: 0, y: 1.2, z: 0 }, poseId: 'back-neutral' }],
        },
      })
    ).slug;
    try {
      await openStudio(page);
      const panel = page.locator('#panel');
      await panelTab(page, 'Pozycje');
      const chip = panel.getByRole('group', { name: 'Kategoria' }).getByRole('button', { name: 'Back', exact: true });
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      // Nagłówek mówi o filtrze; glif ▾ z `::after` nie wchodzi do nazwy dostępnej (krytyka 2026-09-28).
      await expect(panel.locator('#panel-tracks').getByText(/^Biblioteka · \d+\/\d+ · Back$/)).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      // Kontrola negatywna: Pozycja innej kategorii znika.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);

      // Chip jest wspólny dla Pozycji i Torów.
      await panelTab(page, 'Tory');
      await expect(panel.getByRole('button', { name: `E2E chip back ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: `E2E chip belly ${stamp}`, exact: true })).toHaveCount(0);

      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'false');
      await expect(panel.getByRole('button', { name: `E2E chip belly ${stamp}`, exact: true })).toBeVisible();
    } finally {
      await drop(page, 'clips', belly);
      await drop(page, 'clips', back);
    }
  });

  /*
   * Biblioteka jako drzewo (docs/biblioteka): gałąź na kategorię, w niej Tory i Pozycje (kafle z sylwetką).
   */
  test.describe('biblioteka: Pozycje i Tory w jednym drzewie', () => {
    let stamp;
    let slugs = [];
    // Tor z waypointami w podanych Pozycjach (pierwsza to stempel).
    const trackIn = async (page, label, poses) =>
      (
        await api(page, 'POST', '/clips/', {
          label,
          data: {
            id: 'nowy',
            label,
            closed: false,
            facing: 'fixed',
            waypoints: poses.map((poseId, i) => ({ t: i, at: { x: 0.3 * i, y: 1.2, z: 0 }, poseId })),
          },
        })
      ).slug;

    test.beforeEach(async ({ page }) => {
      stamp = Date.now();
      slugs = [
        await trackIn(page, `E2E v3 belly ${stamp}`, ['belly-neutral']),
        await trackIn(page, `E2E v3 back ${stamp}`, ['back-neutral']),
        await trackIn(page, `E2E v3 obie ${stamp}`, ['back-neutral', 'belly-neutral']),
      ];
      await openStudio(page); // katalog z nowymi Torami
    });

    test.afterEach(async ({ page }) => {
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label === `E2E v3 fig ${stamp}`)) await drop(page, 'formations', f.slug);
      for (const slug of slugs) await drop(page, 'clips', slug);
    });

    test('kafel Pozycji ma sylwetkę, a licznik prowadzi do jej Torów', async ({ page }) => {
      const panel = page.locator('#panel');
      const tor = (name) => panel.getByRole('button', { name: `E2E v3 ${name} ${stamp}`, exact: true });
      await panelTab(page, 'Pozycje');
      const tile = panel.locator('#panel-tracks .row', { has: page.getByRole('button', { name: 'Back Layout', exact: true }) });
      await expect(tile.locator('svg.silhouette path').first()).toBeAttached();
      // Tory stoją w tym samym drzewie, pod kategorią swojej pierwszej Pozycji.
      await expect(panel.getByRole('group', { name: 'Tory Back' }).getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('group', { name: 'Tory Belly' }).getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toHaveCount(0);

      await panel.getByRole('button', { name: /Tor.* Pozycji Neutral Back$/ }).click();
      await expect(panel.getByRole('tab', { name: /^Pozycje i Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.locator('.filterchip')).toContainText('Neutral Back');
      await expect(tor('back')).toBeVisible();
      await expect(tor('obie')).toBeVisible();
      await expect(tor('belly')).toHaveCount(0);
      // Z Pozycji zostaje ta kliknięta, a nagłówek mówi o filtrze i go zdejmuje.
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Back Layout', exact: true })).toHaveCount(0);
      await expect(panel.locator('#panel-tracks .libhead')).toContainText('Z tą Pozycją');
      // Pasek sylwetek: tyle, ile różnych Pozycji ma Tor.
      const row = panel.locator('#panel-tracks .row', { has: page.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true }) });
      await expect(row.locator('.row__strip svg')).toHaveCount(2);
      await expect(row.getByRole('button', { name: `Figura z Toru „E2E v3 obie ${stamp}”` })).toBeVisible();

      await tor('back').click();
      await expect(panel.getByRole('button', { name: `E2E v3 back ${stamp} · w edytorze` })).toBeVisible();
      await page.locator('#editor').getByRole('tab', { name: 'Tor', exact: true }).click();
      await expect(page.locator('#card-track .card__name')).toHaveText(`E2E v3 back ${stamp}`);
    });

    test('drzewo startuje z jedną otwartą gałęzią, a szukajka rozwija trafienia', async ({ page }) => {
      await page.reload();
      await sceneRevealed(page);
      await showLibrary(page);
      const panel = page.locator('#panel');
      const back = panel.getByRole('button', { name: 'Neutral Back', exact: true });
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toBeVisible();
      await expect(back).toBeHidden();

      await panel.getByRole('searchbox', { name: 'Szukaj Pozycji lub Toru' }).fill('neutral back');
      await expect(back).toBeVisible();
    });

    test('szukajka Torów szuka po nazwie Toru, a pusta lista ma „Wyczyść”', async ({ page }) => {
      const panel = page.locator('#panel');
      await panelTab(page, 'Tory');
      const search = panel.getByRole('searchbox', { name: 'Szukaj Pozycji lub Toru' });
      await search.fill(`v3 back ${stamp}`);
      await expect(panel.getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toHaveCount(0);

      await search.fill(`nic takiego ${stamp}`);
      await panel.getByRole('button', { name: 'Wyczyść szukajkę i kategorię' }).click();
      await expect(search).toHaveValue('');
      // Gałęzie, które szukajka schowała, wracają zwinięte.
      await expandTree(page);
      await expect(panel.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toBeVisible();
    });

    test('filtr z Figury zostawia jej Tory, a w Pozycjach ich Pozycje', async ({ page }) => {
      await makeFigure(page, `E2E v3 fig ${stamp}`, [slugs[1]]);
      await openStudio(page); // katalog z Figurą
      const panel = page.locator('#panel');
      await panelTab(page, 'Figury');
      const fig = panel.locator('#panel-figures .row', { has: page.getByRole('button', { name: new RegExp(`E2E v3 fig ${stamp}`) }) });
      await fig.getByRole('button', { name: '1 Tor w tej Figurze' }).click();

      await expect(panel.getByRole('tab', { name: /^Pozycje i Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.locator('.filterchip')).toContainText(`E2E v3 fig ${stamp}`);
      await expect(panel.getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toHaveCount(0);
      await panelTab(page, 'Pozycje');
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);
    });

    test('„Pokaż na stronie”: ukryte Pozycje Toru zaznaczasz sam, a cofnięcie chowa tylko Tor', async ({ page }) => {
      const back = await api(page, 'GET', '/poses/back-neutral/');
      const hidden = (await api(page, 'POST', '/poses/', { name: `E2E v3 ukryta ${stamp}`, kind: back.kind, category: back.category, data: back.data })).slug;
      const label = `E2E v3 strona ${stamp}`;
      slugs.push(await trackIn(page, label, ['back-neutral', hidden]));
      const published = async () => [
        (await api(page, 'GET', `/clips/${slugs.at(-1)}/`)).published,
        (await api(page, 'GET', `/poses/${hidden}/`)).published,
      ];
      try {
        await openStudio(page);
        const row = page.locator('#panel-tracks .row', { has: page.getByRole('button', { name: new RegExp(`^${label}`) }) });
        const load = async () => {
          await panelTab(page, 'Tory');
          await row.getByRole('button', { name: new RegExp(`^${label}`) }).click();
          await page.locator('#editor').getByRole('tab', { name: 'Tor', exact: true }).click();
          await openSave(page);
        };
        const card = page.locator('#card-track');
        const show = card.getByRole('checkbox', { name: 'Pokaż na stronie' });
        const update = card.getByRole('button', { name: `Aktualizuj „${label}”` });

        // Kontrola negatywna: zapis bez ruszania pola niczego nie publikuje.
        await load();
        await expect(show).not.toBeChecked();
        await update.click();
        await expect(card).toBeHidden();
        expect(await published()).toEqual([false, false]);

        // Ukryta Pozycja jest wypisana i niezaznaczona; bez niej zapis czeka. Zamknięcie okienka gubi wybór.
        await openSave(page);
        await show.check();
        const pose = card.getByRole('checkbox', { name: `E2E v3 ukryta ${stamp}` });
        await expect(pose).not.toBeChecked();
        await expect(update).toBeDisabled();
        await page.keyboard.press('Escape');
        await openSave(page);
        await expect(show).not.toBeChecked();
        await show.check();
        await pose.check();
        await update.click();
        await expect(card).toBeHidden();
        await expect.poll(published).toEqual([true, true]);
        await showLibrary(page);
        await expect(row.getByRole('img', { name: 'Widoczne na stronie' })).toBeVisible();

        // Cofnięcie chowa Tor, a Pozycja zostaje widoczna.
        await openSave(page);
        await expect(show).toBeChecked();
        await show.uncheck();
        await update.click();
        await expect.poll(published).toEqual([false, true]);
      } finally {
        await drop(page, 'clips', slugs.pop());
        await drop(page, 'poses', hidden);
      }
    });

    test('klatkę Toru przeciągasz na osi: czas się zmienia, jedno Cofnij wraca, strzałki robią to samo', async ({ page }) => {
      await panelTab(page, 'Tory');
      await page.locator('#panel').getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true }).click();
      const frame = page.locator('.track-timeline__tick').nth(1);
      const time = async () => Number((await frame.getAttribute('title')).match(/w ([\d.]+) s/)[1]);
      await expect(frame.locator('svg.silhouette')).toBeVisible();
      expect(await time()).toBe(1);

      const box = await frame.boundingBox();
      await page.mouse.move(box.x + 18, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + 60, box.y + 20, { steps: 4 });
      await page.mouse.move(box.x + 118, box.y + 20, { steps: 4 });
      await page.mouse.up();
      await expect.poll(time).toBeGreaterThan(1.1);
      await expect(frame).toHaveClass(/is-active/);
      await page.getByRole('button', { name: /Cofnij/ }).click();
      await expect.poll(time).toBe(1);

      await frame.focus();
      await page.keyboard.press('Shift+ArrowRight');
      await expect.poll(time).toBe(1.5);
      await page.keyboard.press('ArrowLeft');
      await expect.poll(time).toBe(1.4);
    });
  });

  test('„→ Figura” robi z Toru Figurę 1-way, którą da się zapisać (K2)', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E tf ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    try {
      await openStudio(page);
      await panelTab(page, 'Tory');
      const row = page.locator('#panel-tracks .row', { has: page.getByRole('button', { name: `E2E tf ${stamp}`, exact: true }) });
      await row.getByRole('button', { name: /^Figura z Toru/ }).click();

      // Karta Figury stoi w kroku „Szyk” kolumny edycji — „→ Figura” prowadzi do niej.
      const bar = page.locator('#editor');
      await expect(bar.getByRole('tab', { name: 'Szyk', exact: true })).toHaveAttribute('aria-selected', 'true');
      const figura = bar.locator('#card-figure');
      await openSave(page);
      await expect(figura).toBeVisible();
      await expect(figura.getByLabel('Nazwa Figury')).toHaveValue(`E2E tf ${stamp}`);
      await expect(figura.locator('.flyertracks')).toContainText(`E2E tf ${stamp}`);
      await expect(bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '1', exact: true })).toHaveClass(/btn--on/);
      await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
      // Zapisana Figura stoi na liście w bibliotece, którą dotknięcie kolumny edycji zwinęło do szyny.
      await showLibrary(page);
      await expect(page.locator('#panel-figures').getByRole('button', { name: new RegExp(`E2E tf ${stamp} · w edytorze`) })).toBeVisible();
    } finally {
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label === `E2E tf ${stamp}`)) await drop(page, 'formations', f.slug);
      await drop(page, 'clips', track);
    }
  });

  test('dział Figury z karty wraca po przeładowaniu; filtr działu w Figurach i Sekwencjach pokazuje rekordy z nim i chowa pozostałe', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E dz ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    const bez = await makeFigure(page, `E2E dz bez ${stamp}`, [track]);
    const seqData = { id: 'nowa', count: 1, steps: [{ figure: bez }] };
    const seqDyn = (await api(page, 'POST', '/sequences/', { label: `E2E dz seq ${stamp}`, data: seqData, disciplines: ['dynamic'] })).slug;
    const seqBez = (await api(page, 'POST', '/sequences/', { label: `E2E dz seq bez ${stamp}`, data: seqData, disciplines: [] })).slug;
    try {
      await openStudio(page);
      await panelTab(page, 'Tory');
      const row = page.locator('#panel-tracks .row', { has: page.getByRole('button', { name: `E2E dz ${stamp}`, exact: true }) });
      await row.getByRole('button', { name: /^Figura z Toru/ }).click();
      const bar = page.locator('#editor');
      const figura = bar.locator('#card-figure');
      const dzial = (nazwa) => figura.getByRole('group', { name: 'Działy Figury' }).getByRole('button', { name: nazwa, exact: true });
      // Nowa Figura startuje bez działów; zaznaczamy Dynamic i zapisujemy.
      await openSave(page);
      await expect(dzial('Dynamic')).toHaveAttribute('aria-pressed', 'false');
      await dzial('Dynamic').click();
      await expect(dzial('Dynamic')).toHaveAttribute('aria-pressed', 'true');
      await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
      const zapisana = async (nazwa) => (await api(page, 'GET', '/formations/')).find((f) => f.label === nazwa)?.disciplines;
      await expect.poll(() => zapisana(`E2E dz ${stamp}`)).toEqual(['dynamic']);

      // Po przeładowaniu wczytana Figura niesie dział w karcie; Figura bez działu go nie ma (kontrola negatywna).
      await page.reload();
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await panelTab(page, 'Figury');
      const lista = page.locator('#panel-figures');
      await lista.getByRole('button', { name: new RegExp(`^E2E dz ${stamp} `) }).click();
      await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
      await openSave(page);
      await expect(dzial('Dynamic')).toHaveAttribute('aria-pressed', 'true');
      await panelTab(page, 'Figury');
      await lista.getByRole('button', { name: new RegExp(`^E2E dz bez ${stamp} `) }).click();
      await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
      await openSave(page);
      await expect(dzial('Dynamic')).toHaveAttribute('aria-pressed', 'false');

      // Dział nad zakładkami: z Dynamic zostaje zapisana, z „Wszystko” obie. Jeden wybór dla Figur i Sekwencji.
      await panelTab(page, 'Figury');
      const wybor = (nazwa) => page.locator('#panel').getByRole('group', { name: 'Dział', exact: true }).getByRole('button', { name: nazwa, exact: true });
      const wiersz = (tab, nazwa) => page.locator(`#panel-${tab} .row__main`, { hasText: nazwa });
      await wybor('Dynamic').click();
      await expect(wybor('Dynamic')).toHaveAttribute('aria-pressed', 'true');
      await expect(wiersz('figures', `E2E dz ${stamp}`)).toHaveCount(1);
      await expect(wiersz('figures', `E2E dz bez ${stamp}`)).toHaveCount(0);
      await wybor('Wszystko').click();
      await expect(wiersz('figures', `E2E dz bez ${stamp}`)).toHaveCount(1);

      // To samo w Sekwencjach.
      await panelTab(page, 'Sekwencje');
      await expect(wiersz('sequences', `E2E dz seq bez ${stamp}`)).toHaveCount(1);
      await wybor('Dynamic').click();
      await expect(wiersz('sequences', `E2E dz seq ${stamp}`)).toHaveCount(1);
      await expect(wiersz('sequences', `E2E dz seq bez ${stamp}`)).toHaveCount(0);
      await wybor('Wszystko').click();
    } finally {
      // Sekwencje przed Figurami (Figura w Sekwencji nie daje się usunąć), Figury przed Torem.
      await drop(page, 'sequences', seqDyn);
      await drop(page, 'sequences', seqBez);
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label.startsWith('E2E dz ') && r.label.endsWith(String(stamp)))) await drop(page, 'formations', f.slug);
      await drop(page, 'clips', track);
    }
  });

  test('„+ Nowy Tor z Pozycją” daje flyerowi nowy Tor w tej Pozycji (K1)', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E k1 ${stamp}`, [[0, 1.2, 0]]); // żeby Neutral Belly była „w n Torach"
    try {
      await openStudio(page);
      const panel = page.locator('#panel');

      // I1 (final review): wczytujemy Tor po drodze — bez tego pole nazwy w karcie
      // startuje puste niezależnie od naprawy, więc regresja przeszłaby niezauważona.
      await panelTab(page, 'Tory');
      await page.getByRole('button', { name: `E2E k1 ${stamp}`, exact: true }).click();
      // I1: pole nazwy jest tylko dla nowego Toru (A1), więc sprawdzamy „Aktualizuj” wczytanego — w karcie Toru kolumny edycji.
      await page.locator('#editor').getByRole('tab', { name: 'Tor', exact: true }).click();
      await openSave(page);
      await expect(page.locator('#card-track').getByRole('button', { name: `Aktualizuj „E2E k1 ${stamp}”` })).toBeVisible();

      // Filtr z Pozycji: od v3 z karty („Tory tej Pozycji ›”), od układu 2026-10-12 w kolumnie edycji.
      await panelTab(page, 'Pozycje');
      await page.locator('#editor').getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await page.locator('#editor #card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();
      // Kolumna edycji na „Tor” (nie „Waypoint”) przed klikiem K1 — inaczej asercja niżej
      // niczego by nie dowodziła, gdyby i tak już stała na „Waypoint” (M9).
      await page.locator('#editor').getByRole('tab', { name: 'Tor', exact: true }).click();
      await showLibrary(page);
      await panel.getByRole('button', { name: '+ Nowy Tor z „Neutral Belly”' }).click();

      await expect(page.locator('#editor').getByRole('tab', { name: 'Waypoint', exact: true })).toHaveAttribute('aria-selected', 'true');
      // Karty stoją w swoich krokach kolumny edycji: najpierw Tor, potem Pozycja.
      await page.locator('#editor').getByRole('tab', { name: 'Tor', exact: true }).click();
      await expect(page.locator('#card-track .card__name')).toHaveText('Nowy tor');
      // I1: nazwa wczytanego wcześniej Toru nie może zostać w polu — inaczej Ctrl+S
      // nadpisałby go świeżym 1-waypointowym torem zamiast zapisać nowy.
      await expect(page.locator('#card-track input[aria-label="Nazwa toru"]')).toHaveValue('');
      await openSave(page);
      await expect(page.locator('#card-track').getByRole('button', { name: 'Zapisz nowy tor', exact: true })).toBeVisible();
      await page.locator('#editor').getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await expect(page.locator('#card-pose .card__name')).toHaveText('Neutral Belly');
    } finally {
      await drop(page, 'clips', track);
    }
  });

  test('„Nowy” w bibliotece: cztery wybory z opisem; Pozycja i Figura prowadzą do swojego kroku z fokusem w nazwie, Escape i wybór zamykają menu', async ({ page }) => {
    const bar = page.locator('#editor');
    const menu = page.locator('#panel .newmenu');
    const choices = menu.getByRole('button');
    // Ciało ruszone przed wyborem: „Pozycja” go nie resetuje.
    await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await bar.locator('.group__head', { hasText: 'Ciało' }).click();
    const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(bar.locator('#card-pose .pill')).not.toHaveText('bez zmian');

    await showLibrary(page);
    await expect(choices).toHaveCount(0); // zamknięte menu nie pokazuje wyborów
    await menu.locator('summary').click();
    await expect(choices).toHaveCount(4);
    for (const [i, [name, hint]] of [
      ['Pozycja', 'Ułóż ciało. Bez ruchu i bez czasu.'],
      ['Tor', 'Poprowadź Pozycję po komorze przez waypointy.'],
      ['Figura', 'Ustaw 1, 2 albo 4 flyerów na Torach.'],
      ['Sekwencja', 'Złóż rundę z Figur.'],
    ].entries()) {
      await expect(choices.nth(i)).toContainText(name);
      await expect(choices.nth(i)).toContainText(hint);
    }
    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open', '');
    await expect(menu.locator('summary')).toBeFocused();

    // Pozycja: krok „Pozycja ciała”, fokus w polu nazwy, ciało nietknięte — okienko „Zapisz” otwiera się samo.
    await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
    await expect(bar.locator('#card-track')).toBeHidden();
    await showLibrary(page);
    await menu.locator('summary').click();
    await menu.getByRole('button', { name: /^Pozycja/ }).click();
    await expect(menu).not.toHaveAttribute('open', '');
    await expect(bar.getByRole('tab', { name: 'Pozycja ciała', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(bar.getByLabel('Nazwa pozycji')).toBeFocused();
    await expect(bar.locator('#card-pose .pill')).not.toHaveText('bez zmian');

    // Figura: krok „Szyk”, karta „niezapisana”, fokus w nazwie Figury.
    await showLibrary(page);
    await menu.locator('summary').click();
    await menu.getByRole('button', { name: /^Figura/ }).click();
    await expect(menu).not.toHaveAttribute('open', '');
    await expect(bar.getByRole('tab', { name: 'Szyk', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(bar.locator('#card-figure .pill')).toHaveText('niezapisana');
    await expect(bar.getByLabel('Nazwa Figury')).toBeFocused();

    // Tor: jak „+ Nowy Tor z Pozycją”, potem krok „Tor”.
    await showLibrary(page);
    await menu.locator('summary').click();
    await menu.getByRole('button', { name: /^Tor/ }).click();
    await expect(bar.getByRole('tab', { name: 'Tor', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(bar.locator('#card-track .card__name')).toHaveText('Nowy tor');

    // Sekwencja: otwiera nową, pustą (widok Sekwencji w kolumnie edycji).
    await showLibrary(page);
    await menu.locator('summary').click();
    await menu.getByRole('button', { name: /^Sekwencja/ }).click();
    await expect(page.locator('.editor__title')).toHaveText('Sekwencja');
    await expect(bar.locator('#card-sequence')).toBeVisible();
  });

  test('Szyk → Kask: Czarny zmienia Cookie na Sky i pamięta to po przeładowaniu, Manekin kasku nie ma', async ({ page }) => {
    const bar = page.locator('#editor');
    const kask = bar.getByRole('group', { name: 'Kask', exact: true });
    const awatar = bar.getByRole('group', { name: 'Awatar', exact: true });
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await awatar.getByRole('button', { name: 'Czarny', exact: true }).click();
    await expect(kask.getByRole('button', { name: 'Cookie', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await kask.getByRole('button', { name: 'Sky', exact: true }).click();
    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await expect(kask.getByRole('button', { name: 'Sky', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await awatar.getByRole('button', { name: 'Manekin', exact: true }).click();
    await expect(kask).toHaveCount(0);
  });

  test('górny rząd: rekord kroku, jego stan i „Zapisz” z dwiema drogami; Ctrl+S bez nazwy prowadzi do jej pola', async ({ page }) => {
    const name = `E2E nagłówek ${Date.now()}`;
    const bar = page.locator('#editor');
    const head = page.locator('.recordbar');
    const save = head.getByRole('button', { name: 'Zapisz', exact: true });
    try {
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await expect(head).toContainText(/Pozycja.*bez zmian/);
      await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
      await expect(head).toContainText('Nowa Figura');
      await bar.getByRole('tab', { name: 'Waypoint', exact: true }).click();
      await expect(head).toContainText('Nowy tor');

      // Brak nazwy: Ctrl+S przechodzi do karty Toru i daje fokus w jej polu zamiast nic nie robić.
      await page.keyboard.press('Control+s');
      await expect(bar.getByRole('tab', { name: 'Tor', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(bar.getByLabel('Nazwa toru')).toBeFocused();

      // Dopóki nic nie ruszono — bez ostrzeżenia, po zmianie toru — „Niezapisane zmiany”.
      await expect(save).not.toHaveAttribute('title', /Niezapisane/);
      await bar.getByRole('button', { name: 'Carving', exact: true }).click();
      await expect(save).toHaveAttribute('title', /Niezapisane zmiany/);

      // Zapis z okienka: nowy rekord wchodzi do górnego rzędu, okienko się zamyka.
      await openSave(page);
      await bar.getByLabel('Nazwa toru').fill(name);
      await bar.getByRole('button', { name: 'Zapisz nowy tor' }).click();
      await saved(page, name);
      await expect(head).toContainText('bez zmian');
      await expect(save).not.toHaveAttribute('title', /Niezapisane/);
      const tracks = (await api(page, 'GET', '/clips/')).filter((r) => r.label === name);
      expect(tracks).toHaveLength(1);
    } finally {
      const clips = await api(page, 'GET', '/clips/');
      for (const c of clips.filter((r) => r.label === name)) await drop(page, 'clips', c.slug);
    }
  });

  test('karta Toru stoi też przy Waypoincie, a schowana w innym kroku zachowuje wpisaną nazwę; Ctrl+S z Waypointu i zamkniętego okienka zapisuje Tor', async ({ page }) => {
    const name = `E2E t3 card ${Date.now()}`;
    const bar = page.locator('#editor');
    try {
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await panelTab(page, 'Tory');
      await openSave(page);
      await expect(page.locator('#card-track')).toBeVisible();

      await openSave(page);
      await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
      // Zmiana kroku chowa kartę (`hidden`), ale jej pole zostaje zamontowane (jak przy zwiniętym panelu, Z4).
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await openSave(page);
      await expect(page.locator('#card-track')).toBeHidden();
      await bar.getByRole('tab', { name: 'Waypoint', exact: true }).click();
      await openSave(page);
      await expect(page.locator('#card-track')).toBeVisible();
      await expect(page.locator('input[placeholder="np. Carving dwa obroty"]')).toHaveValue(name);

      // Zapis z zamkniętego okienka: karta niewidoczna, ale zamontowana.
      await page.keyboard.press('Escape');
      await expect(page.locator('#savemenu')).toBeHidden();
      await page.keyboard.press('Control+s');
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click(); // z powrotem, żeby zobaczyć wynik zapisu
      await expect(page.locator('#card-track .pill')).toHaveText('bez zmian');
      await expect(page.locator('#card-track .card__name')).toHaveText(name);
      await showLibrary(page);
      await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();

      await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
      await page.getByRole('button', { name: 'Usuń teraz' }).click();
    } finally {
      const clips = await api(page, 'GET', '/clips/');
      for (const c of clips.filter((r) => r.label === name)) await drop(page, 'clips', c.slug);
    }
  });
});

test.describe('telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('telefon to podgląd jak w publicznym playerze: scena na całe okno, pasek ikon i zwijana Biblioteka', async ({ page }) => {
    await openStudio(page);
    const vp = page.viewportSize();
    // Dawna listwa i panel playera zabierały dół ekranu — nie ma ich wcale, scena ma całe okno.
    await expect(page.locator('.camstrip, .playerbar, .bottombar')).toHaveCount(0);
    expect(await page.locator('.scene-wrap').boundingBox()).toEqual({ x: 0, y: 0, width: vp.width, height: vp.height });
    const rail = page.getByRole('navigation', { name: 'Widok' });
    await expect(rail.getByRole('button')).toHaveText(['Biblioteka', 'Kamera', 'Sceneria', 'Warstwy', 'Awatar', 'Światło']);

    // Kontrola negatywna: żadnej edycji, a z publicznego playera nie ma „Umów”.
    await expect(page.locator('#editor, .newmenu, .viewer__book')).toHaveCount(0);
    await expect(page.locator('#card-pose, #card-track, #card-figure, #card-sequence')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Cofnij/ })).toHaveCount(0);

    const sheet = page.locator('aside.panel');
    const library = rail.getByRole('button', { name: 'Biblioteka' });
    await expect(sheet).toBeHidden();
    await library.click();
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveCSS('transform', 'none'); // koniec wjazdu
    // Biblioteka dostaje ponad połowę okna, stoi na scenie i kończy się nad paskiem.
    const box = await sheet.boundingBox();
    expect(box.height).toBeGreaterThan(vp.height * 0.6);
    expect(box.y + box.height).toBeLessThanOrEqual((await rail.boundingBox()).y);
    const onTop = await page.evaluate(() => {
      const r = document.querySelector('aside.panel').getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height - 20)?.closest('aside.panel') !== null;
    });
    expect(onTop).toBe(true);
    await expect(sheet.getByRole('button', { name: /Nowy Tor z/ })).toHaveCount(0);

    // Zwijanie: strzałka, pociągnięcie nagłówka, scena, ta sama ikona. Lista wraca tam, gdzie była.
    const body = page.locator('.panel__body');
    await body.evaluate((el) => (el.scrollTop = 200));
    await page.getByRole('button', { name: 'Zwiń Bibliotekę' }).click();
    await expect(sheet).toBeHidden();
    await library.click();
    await expect(sheet).toHaveCSS('transform', 'none');
    expect(await body.evaluate((el) => el.scrollTop)).toBe(200);
    await page.mouse.move(box.x + 60, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 120);
    await page.mouse.up();
    await expect(sheet).toBeHidden();
    await library.click();
    await expect(sheet).toBeVisible();
    await page.mouse.click(vp.width - 30, 80);
    await expect(sheet).toBeHidden();
    await library.click();
    await expect(sheet).toBeVisible();
    // Naraz jedno: rząd opcji zwija Bibliotekę i na odwrót.
    await rail.getByRole('button', { name: 'Kamera' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('group', { name: 'Kamera' })).toBeVisible();
    await library.click();
    await expect(page.getByRole('group', { name: 'Kamera' })).toHaveCount(0);
  });

  test('Biblioteka na telefonie: wybór pokazuje lot i zwija arkusz, Pozycja nie zmienia Toru (L4)', async ({ page }) => {
    await logIn(page);
    const name = `E2E telefon ${Date.now()}`;
    const track = await makeTrack(page, name, [[0, 1.2, 0], [0.5, 1.2, 0]]); // stempel belly-neutral (api.js)
    const figure = `${name} para`;
    const formation = await makeFigure(page, figure, [track, track]);
    try {
      await openStudio(page);
      const library = page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Biblioteka' });
      const title = page.locator('.viewer__title h1');
      const sheet = page.locator('aside.panel');
      await library.click();
      await panelTab(page, 'Figury');
      await sheet.getByRole('button', { name: new RegExp(`${figure}`) }).first().click();
      await expect(sheet).toBeHidden();
      await expect(title).toHaveText(figure);

      // Tor po Figurze: sam, a nie w miejscu jednego z jej flyerów.
      await library.click();
      await panelTab(page, 'Tory');
      await sheet.locator('#panel-tracks .row__main', { hasText: name }).click(); // w Figurze ma dopisek „w edytorze”
      await expect(sheet).toBeHidden();
      await expect(title).toHaveText(name);
      await page.getByRole('button', { name: 'Odtwórz' }).click();
      await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
      await page.getByRole('button', { name: 'Tempo 1×' }).click();
      await expect(page.getByRole('button', { name: 'Tempo 0.5×' })).toHaveText('0,5×');

      // Pozycja to sama Pozycja: bez osi czasu i bez odtwarzania.
      await library.click();
      await sheet.getByRole('button', { name: 'Neutral Back', exact: true }).click();
      await expect(title).toHaveText('Neutral Back');
      await expect(page.locator('.viewer__clock')).toHaveCount(0);
    } finally {
      await drop(page, 'formations', formation);
      await drop(page, 'clips', track);
    }
  });

  test('plan biblioteki: brak ma numer K i opis, znika po zapisaniu Figury z tym kodem, a „Do zrobienia” chowa całość', async ({ page }) => {
    await logIn(page);
    await openStudio(page);
    await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Biblioteka' }).click();
    await panelTab(page, 'Figury');
    const panel = page.locator('#panel-figures');
    await panel.getByLabel('Szukaj Figury').fill('V-3');
    const row = panel.locator('.todo', { hasText: 'Classic' });
    await expect(row.filter({ hasNotText: 'Crossing' })).toHaveCount(3); // Solo, 2-way, 4-way
    await row.first().locator('summary').click();
    await expect(row.first().locator('.todo__body')).toContainText('HD → HD');
    // Numer z planu prowadzi do jednego wiersza.
    const id = await row.first().locator('.row__id').textContent();
    await panel.getByLabel('Szukaj Figury').fill(id);
    await expect(panel.locator('.todo')).toHaveCount(1);
    const track = await makeTrack(page, `E2E plan ${Date.now()}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    const figure = await makeFigure(page, `E2E classic ${Date.now()}`, [track], { group: 'vertical', code: 'V-3' });
    try {
      await page.reload();
      await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Biblioteka' }).click(FIRST_RENDER);
      await panelTab(page, 'Figury');
      await panel.getByLabel('Szukaj Figury').fill(id);
      await expect(panel.locator('.todo')).toHaveCount(0);
      await panel.getByLabel('Szukaj Figury').fill('V-3');
      await expect(row.first()).toBeVisible();
      await page.getByRole('button', { name: /^Do zrobienia/ }).click();
      await expect(panel.locator('.todo')).toHaveCount(0);
    } finally {
      await drop(page, 'formations', figure);
      await drop(page, 'clips', track);
    }
  });

  test('szkic na telefonie: ID w wierszu i u góry, zatwierdzenie, szerokość linii Snake\'a', async ({ page }) => {
    await logIn(page);
    const label = `E2E snake ${Date.now()}`;
    const line = snakeLine(1);
    const waypoints = Array.from({ length: 31 }, (_, k) => line.at((k / 30) * line.length)).map(({ x, z }, i) => ({
      t: i * 0.2, at: { x, y: 1.6, z }, ...(i === 0 ? { poseId: 'head-down-neutral' } : {}),
    }));
    const { slug, number } = await api(page, 'POST', '/clips/', { label, data: { id: 'nowy', label, closed: false, facing: 'outface', waypoints } });
    try {
      await openStudio(page);
      const library = page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Biblioteka' });
      await library.click();
      const row = page.locator('#panel-tracks .row', { hasText: label });
      await expect(row).toContainText(`T${number}`);
      // Szukanie po ID prowadzi do jednego rekordu.
      await page.getByLabel('Szukaj Pozycji lub Toru').fill(`t${number}`);
      await expect(page.locator('#panel-tracks .row')).toHaveCount(1);
      await row.locator('.row__main').click();
      await expect(page.getByRole('button', { name: `Kopiuj ID T${number}` })).toHaveText(`T${number}`);

      await page.getByRole('button', { name: 'Ocena: do przejrzenia' }).click();
      const verdict = page.getByRole('group', { name: 'Ocena' });
      await verdict.getByRole('button', { name: 'Zatwierdź' }).click();
      await expect(verdict.getByRole('button', { name: 'Zatwierdź' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Ocena: zatwierdzone' })).toBeVisible();
      const saved = await api(page, 'GET', `/clips/${slug}/`);
      expect([Boolean(saved.approved), saved.published]).toEqual([true, false]);

      await page.getByRole('button', { name: 'Linia', exact: true }).click();
      const tray = page.getByRole('group', { name: 'Szerokość linii' });
      await tray.getByRole('button', { name: 'Przy szybie' }).click();
      await expect(tray.locator('output')).toHaveText('100%');
      await expect(page.locator('.corner')).toHaveText(['1', '2', '3', '4']);
      await tray.getByRole('button', { name: 'Ciasno, bez busta' }).click();
      await expect(tray.locator('output')).not.toHaveText('100%');
      await expect(tray).toContainText('Całe ciało przechodzi każdą linię');
      await tray.getByLabel('Szerokość linii').fill('40');
      await expect(tray).toContainText(/(Bust|Na styk).*Sideline, róg/);
      await tray.getByRole('button', { name: 'Lot', exact: true }).click();
      await expect(page.locator('.corner')).toHaveCount(0);
      // Oglądanie linii nie rusza zapisanego szkicu.
      const after = await api(page, 'GET', `/clips/${slug}/`);
      expect([after.data, after.approved]).toEqual([saved.data, saved.approved]);
      await library.click();
      await expect(row.getByRole('img', { name: 'zatwierdzony' })).toBeVisible();
    } finally {
      await drop(page, 'clips', slug);
    }
  });

  test('telefon: przegląd od uwagi przez zdjęcie do publikacji', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await logIn(page);
    const label = `Przegląd ${Date.now()}`;
    const slug = await makeTrack(page, label, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    const track = () => api(page, 'GET', `/clips/${slug}/`);
    const [pose] = (await track()).data.waypoints.map((w) => w.poseId);
    const before = (await api(page, 'GET', `/poses/${pose}/`)).published;
    try {
      await openStudio(page);
      const library = page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Biblioteka' });
      const row = page.locator('#panel-tracks .row', { hasText: label });
      const filter = page.getByRole('group', { name: 'Przegląd' });
      await library.click();
      await filter.getByRole('button', { name: /^Do przejrzenia/ }).click();
      await row.locator('.row__main').click();

      await page.getByRole('button', { name: 'Ocena: do przejrzenia' }).click();
      const verdict = page.getByRole('group', { name: 'Ocena' });
      await verdict.getByRole('button', { name: 'Do poprawy' }).click();
      await expect(page.getByRole('button', { name: 'Ocena: do poprawy' })).toBeVisible();
      // Uwaga pamięta moment, na który ustawiono suwak; niezapisana treść przeżywa zamknięcie panelu.
      const notes = page.getByRole('region', { name: 'Uwagi' });
      await page.getByRole('slider', { name: 'Czas' }).fill('0.5');
      await notes.getByLabel('Co poprawić').fill('Nogi za nisko');
      await page.keyboard.press('Escape');
      await expect(notes).toHaveCount(0);
      await page.getByRole('button', { name: 'Ocena: do poprawy' }).click();
      await verdict.getByRole('button', { name: 'Do poprawy' }).click();
      await expect(notes.getByLabel('Co poprawić')).toHaveValue('Nogi za nisko');
      await notes.getByRole('button', { name: 'Zapisz uwagę' }).click();
      await expect(notes.getByRole('button', { name: 'Pokaż moment 0:00,5' })).toBeVisible();
      await expect(notes.getByLabel('Co poprawić')).toHaveValue('');
      const saved = (await api(page, 'GET', '/notes/')).filter((n) => n.slug === slug);
      expect(saved.map((n) => [n.t, n.text, Boolean(n.done)])).toEqual([[0.5, 'Nogi za nisko', false]]);
      await library.click();
      await expect(row).toHaveCount(0);
      await filter.getByRole('button', { name: /^Do poprawy/ }).click();
      await row.locator('.row__main').click();

      await page.getByRole('button', { name: 'Ocena: do poprawy' }).click();
      await verdict.getByRole('button', { name: 'Zatwierdź' }).click();
      await expect(page.getByRole('button', { name: 'Ocena: zatwierdzone' })).toBeVisible();
      expect((await api(page, 'GET', '/notes/')).find((n) => n.slug === slug).done).toBeTruthy(); // dobry nie czeka na poprawki

      // Rolka z rozpiski: przypięty lot widać w niej razem z oceną.
      await verdict.getByRole('button', { name: 'Rolka' }).click();
      const reels = page.getByRole('region', { name: 'Rolki' });
      const reel = reels.getByRole('button', { name: /^13\./ });
      await reel.click();
      await expect(reel).toHaveAttribute('aria-pressed', 'true');
      const { flights } = (await api(page, 'GET', '/reels/')).find((r) => r.number === 13);
      expect(flights.find((f) => f.slug === slug).state).toBe('approved');
      await page.getByRole('button', { name: 'Ocena: zatwierdzone' }).click();

      // Na czas zdjęcia nakładka schodzi z kadru, a potem wraca z wynikiem.
      await verdict.getByRole('button', { name: 'Zdjęcie' }).click();
      await expect(page.getByRole('navigation', { name: 'Widok' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Zrób zdjęcie' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Okładka zapisana' })).toBeVisible();
      expect((await track()).cover).toBeTruthy();

      // Publikacja wymienia ukryte Pozycje i dopiero po zgodzie je pokazuje.
      if (before) await api(page, 'PATCH', `/poses/${pose}/`, { published: false });
      await page.reload();
      await library.click();
      await row.locator('.row__main').click();
      await page.getByRole('button', { name: 'Ocena: zatwierdzone' }).click();
      const asked = page.waitForEvent('dialog');
      const click = verdict.getByRole('button', { name: 'Na stronie' }).click();
      const dialog = await asked;
      expect(dialog.message()).toContain('• Pozycja ');
      await dialog.accept();
      await click;
      await expect(page.getByRole('button', { name: 'Ocena: na stronie' })).toBeVisible();
      expect([(await track()).published, (await api(page, 'GET', `/poses/${pose}/`)).published]).toEqual([true, true]);
    } finally {
      await drop(page, 'clips', slug);
      await api(page, 'PATCH', `/poses/${pose}/`, { published: before });
    }
  });
});

test('„Kierunek”: plan z góry przy playerze mówi, gdzie flyer ma klatkę; wyłączony zostaje wyłączony', async ({ page }) => {
  await openStudio(page);
  // Bez Toru nie ma dokąd lecieć: ani planu, ani przycisku.
  await expect(page.locator('.dirplan')).toHaveCount(0);
  const slug = await makeTrack(page, `E2E kierunek ${Date.now()}`, [[1.2, 1.6, 0], [0.8, 1.6, 0.8], [0, 1.6, 1.2]]);
  try {
    await page.goto(`/?track=${slug}`);
    await expect(page.locator('.dirplan figcaption')).toHaveText(/^belly, /, FIRST_RENDER);
    const button = page.getByRole('button', { name: 'Kierunek', exact: true });
    await button.click();
    await expect(page.locator('.dirplan')).toHaveCount(0);
    await page.reload();
    await expect(button).toHaveAttribute('aria-pressed', 'false', FIRST_RENDER);
    await expect(page.locator('.dirplan')).toHaveCount(0);
    await button.click();
    await expect(page.locator('.dirplan')).toBeVisible();
  } finally {
    await drop(page, 'clips', slug);
  }
});

test.describe('okładka rekordu (strona Made4, Task 12)', () => {
  test('autor ustawia kadr z widoku jako okładkę Toru', async ({ page }) => {
    await openStudio(page);
    const slug = await makeTrack(page, `Okładka ${Date.now()}`, [[0, 1.2, 0], [0.4, 1.4, 0.2], [-0.3, 1.3, 0.1]]);
    try {
      await page.goto(`/?track=${slug}`);
      await expect(page.getByText('Waypoint 1 z 3')).toBeVisible(FIRST_RENDER);
      // Tryb „Okładka”: ramka 4:5 na scenie, suwaki schowane; Esc wychodzi bez zapisu i suwaki wracają.
      const frame = page.locator('.scene-cover');
      const sliders = page.getByRole('region', { name: 'Suwaki: Tors' });
      await page.getByRole('button', { name: 'Tors', exact: true }).click();
      await page.getByRole('button', { name: 'Okładka', exact: true }).click();
      await expect(frame).toBeVisible();
      await expect(sliders).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(frame).toHaveCount(0);
      await expect(sliders).toBeVisible();
      await page.getByRole('button', { name: 'Okładka', exact: true }).click();
      await page.getByRole('button', { name: 'Zapisz okładkę' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Okładka zapisana' })).toBeVisible();
      await expect(frame).toHaveCount(0);
      const clip = await api(page, 'GET', `/clips/${slug}/`);
      expect(clip.cover).toMatch(/^\/media\/covers\/.+\.webp$/);
      // Zawsze 600×750, niezależnie od okna i DPR.
      const size = await page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }, clip.cover);
      expect(size).toEqual([600, 750]);
    } finally {
      await drop(page, 'clips', slug);
    }
  });
});

test('zdjęcie na voucher: kadr do druku, bez uchwytów, trafia do galerii', async ({ page }) => {
  // Przycisk ma tylko ten, kto wystawia vouchery, a konto testowe nie ma roli.
  await page.route('**/api/me/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), role: 'vouchers' } });
  });
  await openStudio(page);
  // Zapis i podpis źródeł sprawdza serwer (test_voucher_zdjecia.py); tu wystarczy, co wysyła Laboratorium.
  let sent = null;
  await page.route('**/api/voucher-photos/', (route) => {
    sent = route.request().postDataBuffer().toString('latin1');
    return route.fulfill({ status: 201, json: { id: 1, name: 'Lot' } });
  });
  const canvas = page.locator('.scene-canvas canvas');
  const size = () => canvas.evaluate((c) => [c.width, c.height]);
  const mode = page.getByRole('button', { name: 'Zdjęcie na voucher', exact: true });
  // Suwaki leżą na scenie, więc na czas zdjęcia znikają. Escape kończy tylko zdjęcie, a suwaki wracają.
  const part = page.getByRole('button', { name: 'Tors', exact: true });
  const sliders = page.getByRole('region', { name: 'Suwaki: Tors' });
  await part.click();
  await mode.click();
  await expect(sliders).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await expect(sliders).toBeVisible();
  await mode.click();
  await part.click(); // partia z paska wychodzi ze zdjęcia prosto do suwaków
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await expect(sliders).toBeVisible();
  await mode.click();
  // Zdjęcie to duże płótno: na CI jedna klatka i zapis trwają dłużej niż domyślne 5 s.
  const SLOW = { timeout: 30_000 };
  await expect.poll(size, SLOW).toEqual([1360, 1700]);
  await page.getByRole('button', { name: 'Kwadratowe', exact: true }).click();
  await expect.poll(size, SLOW).toEqual([1600, 1600]);
  await page.getByLabel('Nazwa zdjęcia').fill('Lot');
  await page.getByRole('button', { name: 'Zapisz zdjęcie' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zapisane w galerii' })).toBeVisible(SLOW);
  expect(sent).toMatch(/name="name"\r\n\r\nLot\r\n/);
  expect(sent).toMatch(/name="scenery"\r\n\r\ntunnel\r\n/);
  expect(sent).toContain('image/jpeg');
  // Escape oddaje płótnu rozmiar okna.
  await page.keyboard.press('Escape');
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(size, SLOW).not.toEqual([1600, 1600]);
});
