/*
 * Scenariusze instruktora, mierzone na prawdziwym stosie. Konwencja jak
 * w reszcie projektu: każdy scenariusz opisuje zachowanie użytkownika,
 * a tam, gdzie się da, ma kontrolę negatywną.
 */
import { test, expect } from '@playwright/test';
import { openStudio, panelTab, showTracksOf, logIn, expandLibrary } from './helpers.js';
import { api, makeTrack, makeFigure, drop } from './api.js';

test.describe('bramka logowania', () => {
  test('anonim widzi zaproszenie do logowania, nie edytor', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Zaloguj się kontem instruktora.')).toBeVisible();
    // Kontrola negatywna: panel edytora nie ma prawa się pokazać.
    await expect(page.getByRole('heading', { name: 'Chamber' })).toHaveCount(0);
  });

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
    // Kontrola negatywna: zawartość karty „W edytorze” jest zamontowana, tylko schowana (L2).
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
   * N1 (final fix-wave, uwaga właściciela): „menu toru lotu ma być default zminimalizowane” —
   * wcześniej to działało tylko na telefonie (`matchMedia`), na desktopie pasek startował
   * rozwinięty i zabierał ~60% wysokości. Osobno od `openStudio`, który dla reszty scenariuszy
   * rozwija pasek od razu (patrz komentarz w helpers.js) — ten test łapie stan przed tym.
   */
  test('świeże studio na desktopie startuje ze zminimalizowanym paskiem toru lotu (N1)', async ({ page }) => {
    await logIn(page);
    await page.goto('/');
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.locator('.trackbar')).toHaveClass(/trackbar--min/);
    await expect(page.getByRole('button', { name: 'Rozwiń tor lotu' })).toBeVisible();
  });
});

test.describe('biblioteka na start', () => {
  /*
   * Właściciel 2026-09-29: biblioteka startuje ZWINIĘTA przy każdym ładowaniu (jak pasek „Tor
   * lotu”). Przejście z karty („Tory tej Pozycji ›”) ma ją rozwinąć — inaczej filtr ustawia się
   * na liście, której nie widać. Osobno od `openStudio`, który rozwija bibliotekę od razu.
   */
  test('biblioteka startuje zwinięta, a „Tory tej Pozycji ›” ją rozwija', async ({ page }) => {
    await logIn(page);
    const name = `E2E lib start ${Date.now()}`;
    const belly = await makeTrack(page, name, [[0, 1.2, 0]]); // stempel belly-neutral (api.js)
    try {
      await page.goto('/');
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await page.getByRole('button', { name: 'Rozwiń panel' }).click();
      const panel = page.locator('#panel');
      const head = panel.locator('#panel-tracks .libhead .sectionhead');
      await expect(head).toHaveAttribute('aria-expanded', 'false');
      // Kontrola negatywna: wiersze zamontowane, ale schowane.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toBeHidden();

      await head.click();
      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      await head.click();
      await expect(head).toHaveAttribute('aria-expanded', 'false');
      await panel.locator('#card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();
      await expect(head).toHaveAttribute('aria-expanded', 'true');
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
    // Strojenie ciała mieszka teraz w zakładce paska, nie w panelu bocznym.
    // Zakładka nazywa się „Pozycja ciała", grupa suwaków w niej — „Ciało".
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    await page.locator('.group__head', { hasText: 'Ciało' }).click();
    const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    /*
     * Licznik zmian stoi w linii „Układasz waypoint …" nad osią czasu,
     * widocznej przy każdej zakładce paska.
     */
    await expect(page.locator('.trackbar__now')).toContainText('1 zmiana');

    // Karta Pozycji mówi to samo, a zakładka ma kropkę zmian (Z3, Z6).
    await expect(page.locator('#card-pose .pill')).toHaveText('1 zmiana');
    await expect(page.locator('#panel-tab-tracks .panel__dot')).toBeVisible();

    /*
     * Cofanie siedzi w wierszu zakładek, nie w żadnej z nich — przechodzimy
     * więc na „Waypoint" i stamtąd cofamy zmianę ciała. Gdyby przycisk wrócił
     * do środka zakładki „Pozycja ciała", ten krok by go nie znalazł.
     */
    await page.getByRole('tab', { name: 'Waypoint', exact: true }).click();
    await page.getByRole('button', { name: /Cofnij/ }).click();
    await expect(page.locator('.trackbar__now')).not.toContainText('zmian');
    await expect(page.locator('#card-pose .pill')).toHaveText('bez zmian');
    await expect(page.locator('#panel-tab-tracks .panel__dot')).toHaveCount(0);
  });

  test('grupy suwaków otwierają się po jednej — otwarcie jednej zamyka drugą', async ({ page }) => {
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
    const cialo = page.locator('.group__head', { hasText: 'Ciało' });
    const tors = page.locator('.group__head', { hasText: 'Tors i głowa' });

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

  test('przy najgrubszej zakładce nagłówek, zakładki i player zostają w pasku', async ({ page }) => {
    /*
     * Wysokość paska ustala użytkownik uchwytem (residua v3, 2026-09-28) — domyślna jest niższa
     * niż treść najgrubszej zakładki, więc ta przewija się W SOBIE. Nagłówek, zakładki i player
     * mają wtedy zostać widoczne: bez nich nie ma nawigacji po czasie ani przełączenia zakładki.
     * Najgrubszy domyślny stan to „Tors i głowa" — 12 suwaków w trzech kolumnach — przy torze,
     * który ma już pełny player z osią czasu.
     */
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();

    const stopka = page.locator('.trackbar__tabcontent--cialo .panel__row');
    const przedOtwarciem = (await stopka.boundingBox()).y;

    await page.locator('.group__head', { hasText: 'Tors i głowa' }).click();

    const bar = await page.locator('.trackbar').boundingBox();
    for (const part of ['.trackbar__head', '.trackbar__tabrow', '.trackbar__player']) {
      const box = await page.locator(part).boundingBox();
      expect(box.y, part).toBeGreaterThanOrEqual(bar.y);
      expect(box.y + box.height, part).toBeLessThanOrEqual(bar.y + bar.height + 1);
    }

    /*
     * Stopka („Kopiuj wartości", „Reset", przełącznik stron) ma stać w miejscu
     * niezależnie od tego, ile suwaków pokazuje otwarta grupa — w te przyciski
     * celuje się odruchowo i nie mają uciekać spod kursora (właściciel).
     */
    expect((await stopka.boundingBox()).y).toBe(przedOtwarciem);

    // …także po rozdzieleniu stron, które zamienia jeden suwak w parę.
    await page.getByRole('button', { name: 'Obie strony razem' }).click();
    expect((await stopka.boundingBox()).y).toBe(przedOtwarciem);
  });

  test('uchwyt paska „Tor lotu” zmienia jego wysokość, także z klawiatury, i pamięta ją po przeładowaniu', async ({ page }) => {
    const bar = page.locator('.trackbar');
    const handle = page.getByRole('separator', { name: 'Wysokość paska toru lotu' });
    const before = (await bar.boundingBox()).height;
    const h = await handle.boundingBox();
    const x = h.x + h.width / 2;
    const y = h.y + h.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 80, { steps: 4 });
    await page.mouse.up();
    const dragged = (await bar.boundingBox()).height;
    expect(dragged).toBeCloseTo(before + 80, -1);

    await handle.focus();
    await page.keyboard.press('ArrowDown');
    const kept = (await bar.boundingBox()).height;
    // Kontrola negatywna: strzałka w dół obniża pasek, nie podnosi.
    expect(kept).toBeLessThan(dragged);

    await page.reload();
    await page.getByRole('button', { name: 'Rozwiń tor lotu' }).click();
    expect((await bar.boundingBox()).height).toBeCloseTo(kept, 0);
  });

  test('listwa Kamera działa też przy zwiniętym pasku', async ({ page }) => {
    /*
     * Listwa jest dzieckiem `.trackbar` POZA `.trackbar__body` — minimalizacja
     * chowa tylko `__body`, a kamera ma zostać osiągalna ZAWSZE (właściciel,
     * sesja 2026-09-22). Fold „Widok" zniknął z panelu bocznego, więc gdyby
     * listwa przepadła razem ze zwiniętym paskiem, sterowanie ujęciami nie
     * istniałoby nigdzie.
     */
    const strip = page.locator('.trackbar__camera');
    const warstwy = strip.getByRole('button', { name: /Warstwy/ });
    const sideline = strip.getByRole('radio', { name: /Sideline/ });
    await page.getByRole('button', { name: 'Zwiń tor lotu' }).click();
    await expect(page.locator('.trackbar')).toHaveClass(/trackbar--min/);
    await expect(warstwy).toBeVisible();

    /*
     * Ujęcia sędziowskie stoją ZAWSZE (przegląd 2026-09-23). Wcześniej
     * pojawiały się dopiero po włączeniu „Linii" — przełącznika, którego nazwa
     * o kamerach nie wspomina — więc najbardziej domenowa funkcja aplikacji
     * była odkrywalna wyłącznie przypadkiem.
     */
    await expect(sideline).toBeVisible();
    await expect(sideline).not.toBeChecked();

    /*
     * Warstwy są zwinięte pod jeden przycisk — pięć przełączników w rzędzie
     * nie mieści się na telefonie przy celu dotykowym 44 px. Stan niosą
     * `aria-pressed`, nie sama klasa CSS: wcześniej „włączona" istniała
     * wyłącznie jako kolor, więc czytnik ekranu nie odczytywał go wcale.
     */
    const szyba = strip.getByRole('button', { name: /Szyba/ });
    await expect(szyba).toHaveCount(0);
    await warstwy.click();
    /*
     * Domyślnie świeci się TYLKO Szyba (właściciel 2026-09-23): start ma
     * pokazywać samą komorę z flyerem zwróconym do widza, a odniesienia
     * zawodowe, uchwyty i tor dokłada się dopiero wtedy, gdy są potrzebne.
     */
    await expect(szyba).toHaveAttribute('aria-pressed', 'true');
    for (const name of [/Linie/, /Punkty/, /^Tor/, /Śledź/]) {
      await expect(strip.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    }
    await page.keyboard.press('Escape');
    await expect(szyba).toHaveCount(0);

    /*
     * Wybór ujęcia sędziowskiego SAM zapala linie (bez nich nie ma czego
     * oceniać) i gasi śledzenie — FAI 4.3 wymaga kamery statycznej. „Śledź"
     * nie jest już wyszarzonym przyciskiem, tylko zwykłą, odznaczoną warstwą.
     */
    await sideline.click();
    await expect(sideline).toBeChecked();
    await warstwy.click();
    await expect(strip.getByRole('button', { name: /Linie/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(strip.getByRole('button', { name: /Śledź/ })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');

    // Skróty 1-6 to obietnica złożona podpowiedziami przy etykietach.
    await page.keyboard.press('2');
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

  test('zapisany tor trafia na listę, drugi zapis aktualizuje zamiast dublować', async ({ page }) => {
    const name = `E2E tor ${Date.now()}`;
    await panelTab(page, 'Tory');
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
    await page.getByRole('button', { name: 'Zapisz nowy tor' }).click();

    // Zapisany tor jest od razu wczytany, a przycisk mówi, co zrobi następnym razem.
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();
    const update = page.getByRole('button', { name: `Aktualizuj „${name}”` });
    await expect(update).toBeVisible();

    // Kontrola negatywna: aktualizacja nie dokłada drugiego wiersza na liście.
    await update.click();
    await expect(update).toBeVisible();
    await expect(page.locator('.row', { hasText: name })).toHaveCount(1);

    // Sprzątanie: usunięcie znika z listy.
    await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();
    await page.getByRole('button', { name: 'Usuń teraz' }).click();
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toHaveCount(0);
  });

  test('zapisana pozycja wchodzi do katalogu i daje się usunąć', async ({ page }) => {
    const name = `E2E poza ${Date.now()}`;
    await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
    await page.getByRole('button', { name: 'Zapisz nową' }).click();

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
      await field.fill(base);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      // Wczytana własna Pozycja: „Aktualizuj” i pole nowej naraz, pole puste (A1, A8).
      await expect(page.getByRole('button', { name: `Aktualizuj „${base}”` })).toBeVisible();
      await expect(field).toHaveValue('');
      const before = (await api(page, 'GET', '/poses/')).find((p) => p.name === base);

      await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await page.locator('.group__head', { hasText: 'Ciało' }).click();
      const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
      await slider.focus();
      await page.keyboard.press('ArrowRight');
      // Ta sama nazwa małymi literami to ten sam slug: upsert nadpisałby oryginał, więc „Nadpisz” pyta (A2).
      await field.fill(base.toLowerCase());
      await expect(page.locator('#card-pose [data-save]')).toHaveText(`Nadpisz „${base}”`);
      page.once('dialog', (d) => d.dismiss());
      await page.locator('#card-pose [data-save]').click();
      await field.fill(copy);
      // Wpisana nazwa przestawia główny zapis na nową (A6).
      await expect(page.locator('#card-pose [data-save]')).toHaveText('Zapisz nową');
      await page.keyboard.press('Control+s');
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
      await page.getByLabel('Kategoria pozycji').selectOption('head-up');
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await page.getByRole('button', { name: 'Zapisz nową' }).click();
      await expect(page.getByRole('button', { name: `Aktualizuj „${name}”` })).toBeVisible();
      const rec = (await api(page, 'GET', '/poses/')).find((p) => p.name === name);
      expect([rec.kind, rec.category, rec.data.category, rec.data.orientation]).toEqual(['head-up', 'sit', 'sit', 'head-up']);
      await expect(page.getByLabel('Kategoria pozycji')).toHaveValue('head-up');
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

  test('panel stoi przez całą wysokość okna, pasek toru tylko pod sceną (L1)', async ({ page }) => {
    const vp = page.viewportSize();
    const panel = await page.locator('aside.panel').boundingBox();
    const bar = await page.locator('.trackbar').boundingBox();
    expect(panel.y).toBe(0);
    expect(panel.height).toBeGreaterThanOrEqual(vp.height - 1);
    // Kontrola negatywna: pasek toru nie wchodzi pod panel.
    expect(bar.x).toBeGreaterThanOrEqual(panel.x + panel.width - 1);
  });

  test('zwinięcie panelu zachowuje wpisaną nazwę i pamięta się po przeładowaniu (L2)', async ({ page }) => {
    await panelTab(page, 'Tory');
    const field = page.locator('input[placeholder="np. Carving dwa obroty"]');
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

  test('Ctrl+S zapisuje Tor z karty — także przy zwiniętym panelu (Z4)', async ({ page }) => {
    const name = `E2E ctrl-s ${Date.now()}`;
    try {
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await panelTab(page, 'Tory');
      const rows = page.locator('#panel-tracks .libtracks .row');
      const before = await rows.count();

      // Kontrola negatywna: pusta nazwa = wyłączony przycisk (naprawdę wyłączony,
      // nie tylko "nic nie widać się zmieniło"), Ctrl+S nic nie zapisuje.
      await expect(page.locator('#card-track [data-save]')).toBeDisabled();
      await page.keyboard.press('Control+s');
      await expect(rows).toHaveCount(before);

      await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
      await page.getByRole('button', { name: 'Zwiń panel' }).click();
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

  test('Ctrl+S we wspólnej zakładce: fokus w części wygrywa, bez fokusu decyduje dolny pasek (J6, J7)', async ({ page }) => {
    const name = `E2E ctrl-s poza ${Date.now()}`;
    const bar = page.locator('.trackbar');
    try {
      await bar.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await bar.getByRole('tab', { name: 'Tor', exact: true }).click();
      await expect(page.locator('#card-track .kbd')).toBeVisible();
      await expect(page.locator('#card-pose .kbd')).toHaveCount(0);
      await expect(page.locator('#card-track [data-save]')).toBeDisabled();
      // Fokus w polu Pozycji wygrywa z paskiem, który dalej stoi na „Tor”.
      await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
      await expect(page.locator('#card-pose .kbd')).toBeVisible();
      await page.keyboard.press('Control+s');
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
      // Zapis przemontował część Pozycji, a fokus odszedł z nią (bez `onBlur`): cel wraca
      // do paska, więc znaczek stoi znowu przy Torze.
      await expect(page.locator('#card-track .kbd')).toBeVisible();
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
      // v3: Tory stoją pod swoją Pozycją — rozwijamy Tory Neutral Back, żeby kontrola negatywna
      // niżej coś znaczyła (bez filtra Tor „back” jest na liście).
      await showTracksOf(page, 'Neutral Back');
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toBeVisible();
      // Filtr z Pozycji: od v3 z karty („Tory tej Pozycji ›”) — licznik w wierszu rozwija Tory.
      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      await panel.locator('#card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();

      await expect(panel.locator('.filterchip')).toContainText('Neutral Belly');
      await expect(panel.getByRole('tab', { name: /^Pozycje i Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.getByRole('button', { name: `E2E rel belly ${stamp}`, exact: true })).toBeVisible();
      // Kontrola negatywna: Tor bez tej Pozycji znika z listy.
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toHaveCount(0);

      await panel.getByRole('button', { name: 'Zdejmij filtr powiązań' }).click();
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
      // v3: Tory pod swoją Pozycją — Tory Neutral Belly rozwinięte, zanim chip je schowa.
      await showTracksOf(page, 'Neutral Belly');
      const chip = panel.getByRole('group', { name: 'Kategoria' }).getByRole('button', { name: 'Back', exact: true });
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      // Nagłówek mówi o filtrze; glif ▾ z `::after` nie wchodzi do nazwy dostępnej (krytyka 2026-09-28).
      await expect(panel.getByRole('button', { name: /^Biblioteka · \d+\/\d+ · Back$/ })).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      // Kontrola negatywna: Pozycja innej kategorii znika.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);

      await showTracksOf(page, 'Neutral Back');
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
   * Panel v3 (uwagi 3–4): Pozycje są statyczne, Tory nadają im dynamikę — biblioteka to jedna lista
   * Pozycji z Torami pod Pozycją, bez przełącznika „Pozycje | Tory” i bez kolumn „‹Poz Fig›”.
   */
  test.describe('Pozycje z ich Torami (v3)', () => {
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

    test('I1 (final fix-wave): klik w inną Pozycję nie chowa Torów poprzedniej z edytora — lista nie skacze pod kursorem', async ({ page }) => {
      const panel = page.locator('#panel');
      // Neutral Belly w edytorze: jej Tory rozwinięte przez `always` (p.id === poseId).
      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      const bellyTracks = panel.getByRole('group', { name: 'Tory Pozycji Neutral Belly' });
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 belly ${stamp}`, exact: true })).toBeVisible();
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toBeVisible();

      // Klik w INNĄ Pozycję (Neutral Back przejmuje edytor) — bez I1 grupa Neutral Belly traci
      // `always` i nie jest w `open`, więc znika, a wiersze pod nią (w tym Neutral Back) skaczą
      // pod kursorem o wysokość zniknięcia (do ~450 px, final review).
      await panel.getByRole('button', { name: 'Neutral Back', exact: true }).click();
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toHaveClass(/btn--on/);

      // I1: Neutral Belly zostaje rozwinięta (`flip(poseId, true)` przed `onPick`) — nic nie
      // znika NAD klikniętym wierszem.
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 belly ${stamp}`, exact: true })).toBeVisible();
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toBeVisible();
    });

    test('pod Pozycją w edytorze widać jej Tory, Tor innej Pozycji czeka na klik licznika', async ({ page }) => {
      const panel = page.locator('#panel');
      const tor = (name) => panel.getByRole('button', { name: `E2E v3 ${name} ${stamp}`, exact: true });
      // Przełącznika biblioteki i nagłówka kolumn Torów już nie ma.
      await expect(panel.locator('#lib-tab-poses, #lib-tab-tracks, #lib-poses, #lib-tracks')).toHaveCount(0);
      await expect(panel.locator('#panel-tracks .colhead')).toHaveCount(0);

      await panel.getByRole('button', { name: 'Neutral Belly', exact: true }).click();
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveClass(/btn--on/);
      // Tory Pozycji w edytorze: zawsze rozwinięte, wcięte pod jej wierszem (grupa „Tory Pozycji X”).
      const bellyTracks = panel.getByRole('group', { name: 'Tory Pozycji Neutral Belly' });
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 belly ${stamp}`, exact: true })).toBeVisible();
      await expect(bellyTracks.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: /Tor.* Pozycji Neutral Belly$/ })).toHaveCount(0);
      // Kontrola negatywna: Tor samej Neutral Back jest schowany, dopóki nie klikniesz jej licznika.
      await expect(tor('back')).toHaveCount(0);

      const toggle = panel.getByRole('button', { name: /Tor.* Pozycji Neutral Back$/ });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const backTracks = panel.getByRole('group', { name: 'Tory Pozycji Neutral Back' });
      await expect(backTracks.getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toBeVisible();
      // Tor w dwóch Pozycjach stoi pod każdą z nich.
      await expect(backTracks.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toBeVisible();
      await expect(tor('obie')).toHaveCount(2);
      // Wiersz Toru bez liczb powiązań: tylko „→” i ×.
      const row = backTracks.locator('.row', { has: page.getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true }) });
      await expect(row).toHaveCount(1);
      await expect(row.locator('.row__n')).toHaveCount(0);
      await expect(row.getByRole('button', { name: `Figura z Toru „E2E v3 back ${stamp}”` })).toBeVisible();

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(backTracks).toHaveCount(0);

      // Klik w Tor wczytuje go do aktywnego flyera (jak v2).
      await toggle.click();
      await tor('back').click();
      await expect(panel.getByRole('button', { name: `E2E v3 back ${stamp} · w edytorze` })).toBeVisible();
      await expect(panel.locator('#card-track .card__name')).toHaveText(`E2E v3 back ${stamp}`);
    });

    test('szukajka po nazwie Toru pokazuje jego Pozycję z rozwiniętym Torem', async ({ page }) => {
      const panel = page.locator('#panel');
      const search = panel.getByRole('searchbox', { name: 'Szukaj Pozycji lub Toru' });
      await search.fill(`v3 back ${stamp}`);
      await expect(panel.getByRole('button', { name: 'Neutral Back', exact: true })).toBeVisible();
      await expect(
        panel.getByRole('group', { name: 'Tory Pozycji Neutral Back' }).getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })
      ).toBeVisible();
      // Kontrola negatywna: Pozycja bez pasującej nazwy i bez pasującego Toru znika, niepasujący Tor też.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);
      await expect(panel.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toHaveCount(0);

      // Nic nie pasuje → „Wyczyść szukajkę i kategorię” wraca do pełnej listy ze zwiniętymi Torami.
      await search.fill(`nic takiego ${stamp}`);
      await panel.getByRole('button', { name: 'Wyczyść szukajkę i kategorię' }).click();
      await expect(search).toHaveValue('');
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })).toHaveCount(0);
    });

    test('filtr z Figury zostawia Pozycje jej Torów z rozwiniętymi Torami (pkt 6)', async ({ page }) => {
      await makeFigure(page, `E2E v3 fig ${stamp}`, [slugs[1]]);
      await openStudio(page); // katalog z Figurą
      const panel = page.locator('#panel');
      await panelTab(page, 'Figury');
      const fig = panel.locator('#panel-figures .row', { has: page.getByRole('button', { name: new RegExp(`E2E v3 fig ${stamp}`) }) });
      await fig.getByRole('button', { name: '1 Tor w tej Figurze' }).click();

      await expect(panel.getByRole('tab', { name: /^Pozycje i Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.locator('.filterchip')).toContainText(`E2E v3 fig ${stamp}`);
      await expect(
        panel.getByRole('group', { name: 'Tory Pozycji Neutral Back' }).getByRole('button', { name: `E2E v3 back ${stamp}`, exact: true })
      ).toBeVisible();
      // Kontrola negatywna: Pozycja spoza Torów Figury i Tor spoza Figury znikają.
      await expect(panel.getByRole('button', { name: 'Neutral Belly', exact: true })).toHaveCount(0);
      await expect(panel.getByRole('button', { name: `E2E v3 obie ${stamp}`, exact: true })).toHaveCount(0);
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

      const figura = page.locator('#panel-figures');
      await expect(figura).toBeVisible();
      await expect(figura.getByLabel('Nazwa Figury')).toHaveValue(`E2E tf ${stamp}`);
      await expect(figura.locator('.flyertracks')).toContainText(`E2E tf ${stamp}`);
      await expect(figura.locator('.panel__label').first()).toContainText('1-way');
      await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
      // „→ Figura” otwiera kartę, nie bibliotekę — ta startuje zwinięta (2026-09-29).
      await expandLibrary(page);
      await expect(figura.getByRole('button', { name: new RegExp(`E2E tf ${stamp} · w edytorze`) })).toBeVisible();
    } finally {
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label === `E2E tf ${stamp}`)) await drop(page, 'formations', f.slug);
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
      // I1: pole nazwy jest tylko dla nowego Toru (A1), więc sprawdzamy „Aktualizuj” wczytanego.
      await expect(panel.getByRole('button', { name: `Aktualizuj „E2E k1 ${stamp}”` })).toBeVisible();

      // Filtr z Pozycji: od v3 z karty („Tory tej Pozycji ›”) — licznik w wierszu rozwija Tory.
      await panelTab(page, 'Pozycje');
      await panel.locator('#card-pose').getByRole('button', { name: /^Tory tej Pozycji/ }).click();
      // Pasek na „Tor” (nie „Waypoint”) przed klikiem K1 — inaczej asercja niżej
      // niczego by nie dowodziła, gdyby pasek i tak już stał na „Waypoint” (M9).
      await page.locator('.trackbar').getByRole('tab', { name: 'Tor', exact: true }).click();
      await panel.getByRole('button', { name: '+ Nowy Tor z „Neutral Belly”' }).click();

      await expect(panel.locator('#card-track .card__name')).toHaveText('Nowy tor');
      // I1: nazwa wczytanego wcześniej Toru nie może zostać w polu — inaczej Ctrl+S
      // nadpisałby go świeżym 1-waypointowym torem zamiast zapisać nowy.
      await expect(panel.locator('#card-track input[aria-label="Nazwa toru"]')).toHaveValue('');
      await expect(panel.getByRole('button', { name: 'Zapisz nowy tor', exact: true })).toBeVisible();
      await expect(page.locator('.trackbar').getByRole('tab', { name: 'Waypoint', exact: true })).toHaveAttribute('aria-selected', 'true');
      await panelTab(page, 'Pozycje');
      await expect(panel.locator('#card-pose .card__name')).toHaveText('Neutral Belly');
    } finally {
      await drop(page, 'clips', track);
    }
  });

  test('Task 3 (uwaga właściciela): zwinięcie Biblioteki chowa jej wiersze w każdej zakładce, stan przeżywa przeładowanie', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E t3lib ${stamp}`, [[0, 1.2, 0]]);
    const fig = await makeFigure(page, `E2E t3lib fig ${stamp}`, [track]);
    const seq = (
      await api(page, 'POST', '/sequences/', {
        label: `E2E t3lib seq ${stamp}`,
        data: { id: 'nowa', count: 1, steps: [{ figure: fig }] },
        disciplines: [],
      })
    ).slug;
    try {
      await openStudio(page); // katalog z nowym Torem, Figurą i Sekwencją
      const panel = page.locator('#panel');
      const libToggle = (tabId) => panel.locator(`#panel-${tabId}`).getByRole('button', { name: /^Biblioteka/ });
      const row = (tabId) => panel.locator(`#panel-${tabId} .panel__stack .row`).first();

      // Pozycje i Tory: domyślna zakładka po `openStudio` — biblioteka rozwinięta, wiersze widać.
      await expect(libToggle('tracks')).toHaveAttribute('aria-expanded', 'true');
      await expect(row('tracks')).toBeVisible();
      await libToggle('tracks').click();
      await expect(libToggle('tracks')).toHaveAttribute('aria-expanded', 'false');
      await expect(row('tracks')).toBeHidden();

      // Przeżywa przeładowanie (`tunnel.panel`, `usePanelState`) — ta sama zakładka i tak samo zwinięta.
      await page.reload();
      await page.locator('.panel__title').waitFor({ state: 'attached' });
      await expect(libToggle('tracks')).toHaveAttribute('aria-expanded', 'false');
      await expect(row('tracks')).toBeHidden();
      await libToggle('tracks').click(); // z powrotem rozwinięta

      // Figury i Sekwencje: ten sam mechanizm — bez powtarzania przeładowania.
      for (const [tab, tabId] of [
        ['Figury', 'figures'],
        ['Sekwencje', 'sequences'],
      ]) {
        await panelTab(page, tab);
        await expect(libToggle(tabId)).toHaveAttribute('aria-expanded', 'true');
        await expect(row(tabId)).toBeVisible();
        await libToggle(tabId).click();
        await expect(libToggle(tabId)).toHaveAttribute('aria-expanded', 'false');
        await expect(row(tabId)).toBeHidden();
      }
    } finally {
      await drop(page, 'sequences', seq);
      await drop(page, 'formations', fig);
      await drop(page, 'clips', track);
    }
  });

  test('Task 3 (pkt 3): Ctrl+S zapisuje Tor z karty także przy zwiniętej karcie „W edytorze”', async ({ page }) => {
    const name = `E2E t3 card ${Date.now()}`;
    try {
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await panelTab(page, 'Tory');
      const panel = page.locator('#panel');
      const cardToggle = panel.locator('#panel-tracks').getByRole('button', { name: /^W edytorze/ });
      await expect(cardToggle).toHaveAttribute('aria-expanded', 'true');

      await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
      // Zwinięcie karty: pole i przycisk zapisu zostają zamontowane, tylko `hidden` (jak przy
      // zwiniętym panelu, Z4) — Ctrl+S dalej klika `[data-save]` w środku.
      await cardToggle.click();
      await expect(cardToggle).toHaveAttribute('aria-expanded', 'false');
      await expect(panel.locator('#card-track')).toBeHidden();

      await page.keyboard.press('Control+s');
      await cardToggle.click(); // rozwinięta z powrotem, żeby zobaczyć wynik zapisu
      await expect(panel.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();
      await expect(panel.locator('#card-track .pill')).toHaveText('bez zmian');

      await panel.getByRole('button', { name: `Usuń tor ${name}` }).click();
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

  test('telefon startuje ze sceną: pasek zwinięty, panel pod hamburgerem', async ({ page }) => {
    await openStudio(page);

    /*
     * Na 400×850 px każdy piksel oddany panelowi i paskowi jest pikselem
     * zabranym komorze, a po to instruktor otwiera tę aplikację (właściciel).
     * Start: sama scena, pasek zwinięty do nagłówka, panel schowany.
     */
    const bar = page.locator('.trackbar');
    await expect(bar).toHaveClass(/trackbar--min/);
    /*
     * Budżet 80 → 130 → 165. Najpierw doszła listwa Kamera (sesja 2026-09-22),
     * która ZOSTAJE widoczna przy `--min` — to cały jej sens, bez niej kamera
     * na telefonie siedziała za hamburgerem. Teraz (2026-09-23) jej przyciski
     * mają na telefonie 44 px zamiast 32, bo to interfejs obsługiwany kciukiem
     * na hali. Zmierzone 154 px w dwóch rzędach; świadomie płacimy 40 px za
     * cele dotykowe zgodne z HIG i za ujęcia sędziowskie dostępne od razu.
     */
    expect((await bar.boundingBox()).height).toBeLessThan(165);
    await expect(bar.locator('.trackbar__camera')).toBeVisible();
    await expect(page.locator('aside.panel')).toBeHidden();

    await page.locator('.hamburger').click();
    const panel = page.locator('aside.panel');
    await expect(panel).toBeVisible();

    const box = await panel.boundingBox();
    const barBox = await bar.boundingBox();
    expect(box.width).toBe(400);
    // Szuflada kończy się tam, gdzie zaczyna się pasek — nie nachodzi na niego.
    expect(box.y + box.height).toBeLessThanOrEqual(barBox.y + 1);

    /*
     * Kontrola negatywna: panel ma być NA scenie, nie pod nią. Stoi w DOM przed
     * `.scene-wrap`, więc bez warstwy kanwa 3D rysuje się na wierzchu i szuflada
     * otwiera się niewidocznie — wygląda jak zepsuty hamburger.
     */
    const naWierzchu = await page.evaluate(() => {
      const r = document.querySelector('aside.panel').getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + 30)?.closest('aside.panel') !== null;
    });
    expect(naWierzchu).toBe(true);
  });

  test('szuflada na telefonie ma te same zakładki (L4)', async ({ page }) => {
    await openStudio(page);
    await page.locator('.hamburger').click();
    await panelTab(page, 'Tory');
    await expect(page.locator('#panel-tracks')).toBeVisible();
    // Zwijania do paska na telefonie nie ma.
    await expect(page.getByRole('button', { name: 'Zwiń panel' })).toBeHidden();
  });
});
