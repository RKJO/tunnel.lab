/*
 * Scenariusze instruktora, mierzone na prawdziwym stosie. Konwencja jak
 * w reszcie projektu: każdy scenariusz opisuje zachowanie użytkownika,
 * a tam, gdzie się da, ma kontrolę negatywną.
 */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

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
     * Licznik zmian jest teraz w DWÓCH miejscach naraz: w `StatusBar` panelu
     * bocznego i w nagłówku `PoseTuner` w zakładce. Sam tekst „1 zmiana" jest
     * więc niejednoznaczny — celujemy w licznik panelu, ten widoczny niezależnie
     * od wybranej zakładki.
     */
    await expect(page.locator('.status-bar__changed')).toHaveText('1 zmiana');

    /*
     * Cofanie siedzi w wierszu zakładek, nie w żadnej z nich — przechodzimy
     * więc na „Waypoint" i stamtąd cofamy zmianę ciała. Gdyby przycisk wrócił
     * do środka zakładki „Pozycja ciała", ten krok by go nie znalazł.
     */
    await page.getByRole('tab', { name: 'Waypoint', exact: true }).click();
    await page.getByRole('button', { name: /Cofnij/ }).click();
    await expect(page.locator('.status-bar__changed')).toHaveCount(0);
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

  test('pasek mieści najgrubszą zakładkę bez przewijania', async ({ page }) => {
    /*
     * Wysokość paska jest USTALONA, a treść ma się w niej zmieścić (właściciel):
     * scena pod nim nie ma skakać, a instruktor nie ma szukać suwaka scrollem.
     * Najgrubszy domyślny stan to „Tors i głowa" — 12 suwaków w trzech
     * kolumnach — przy torze, który ma już pełny player z osią czasu.
     * Ta granica regresuje po cichu przy KAŻDEJ dołożonej kontrolce, stąd test.
     */
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();

    const stopka = page.locator('.trackbar__tabcontent--cialo .panel__row');
    const przedOtwarciem = (await stopka.boundingBox()).y;

    await page.locator('.group__head', { hasText: 'Tors i głowa' }).click();

    const fits = await page
      .locator('.trackbar__tabpanel')
      .evaluate((el) => el.scrollHeight <= el.clientHeight + 1);
    expect(fits).toBe(true);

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

  test('listwa Kamera działa też przy zwiniętym pasku', async ({ page }) => {
    /*
     * Listwa jest dzieckiem `.trackbar` POZA `.trackbar__body` — minimalizacja
     * chowa tylko `__body`, a kamera ma zostać osiągalna ZAWSZE (właściciel,
     * sesja 2026-09-22). Fold „Widok" zniknął z panelu bocznego, więc gdyby
     * listwa przepadła razem ze zwiniętym paskiem, sterowanie ujęciami nie
     * istniałoby nigdzie.
     */
    const strip = page.locator('.trackbar__camera');
    await page.getByRole('button', { name: 'Zwiń tor lotu' }).click();
    await expect(page.locator('.trackbar')).toHaveClass(/trackbar--min/);
    await expect(strip.getByRole('button', { name: 'Szyba' })).toBeVisible();

    // Ujęcia sędziowskie pojawiają się dopiero z liniami — i to na listwie.
    await expect(strip.getByRole('button', { name: 'Sideline' })).toHaveCount(0);
    await strip.getByRole('button', { name: 'Linie' }).click();
    await expect(strip.getByRole('button', { name: 'Sideline' })).toBeVisible();
    await expect(strip.getByRole('button', { name: 'Centreline' })).toBeVisible();

    // Przełączenie ujęcia gasi „Śledź" — sędziowskie kamery muszą stać (FAI 4.3).
    await strip.getByRole('button', { name: 'Sideline' }).click();
    await expect(strip.getByRole('button', { name: 'Śledź' })).toBeDisabled();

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
    page.on('dialog', (d) => d.accept());
    await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toHaveCount(0);
  });

  test('zapisana pozycja wchodzi do katalogu i daje się usunąć', async ({ page }) => {
    const name = `E2E poza ${Date.now()}`;
    await page.fill('input[placeholder="np. Sit fly, Back fly, Forward"]', name);
    await page.getByRole('button', { name: 'Zapisz nową' }).click();

    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();

    page.on('dialog', (d) => d.accept());
    await page.getByRole('button', { name: `Usuń pozycję ${name}` }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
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
     * Budżet 80 → 130: do zwiniętego paska doszła listwa Kamera (sesja
     * 2026-09-22), która ZOSTAJE widoczna przy `--min` — to cały jej sens,
     * na telefonie kamera bez niej siedziała za hamburgerem. Na 400 px listwa
     * zawija się do dwóch rzędów (zmierzone 114 px całości).
     */
    expect((await bar.boundingBox()).height).toBeLessThan(130);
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
  });});
