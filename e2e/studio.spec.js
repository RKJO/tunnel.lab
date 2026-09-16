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
    await page.getByText('Ciało', { exact: true }).click();
    const slider = page.getByLabel('Pochylenie przód-tył (X) — suwak');
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    // `.status-bar__changed` — pasek stanu jest sticky i jedyny, do którego celujemy;
    // ten sam tekst powtarza się też w etykiecie strojenia klatki.
    const statusChanged = page.locator('.status-bar__changed');
    await expect(statusChanged).toHaveText(/1 zmiana/);

    await page.getByRole('button', { name: /Cofnij/ }).click();
    await expect(statusChanged).toHaveCount(0);
  });

  test('wzorzec Carving stawia 12 klatek i daje się odtworzyć', async ({ page }) => {
    // "Konfigurator toru" startuje zwinięty (`<details>`) — trzeba go rozwinąć.
    await page.getByText('Konfigurator toru', { exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    // 12 zmierzonych klatek na obrót — przyciski klatek 1..12.
    await expect(page.getByRole('button', { name: '12', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
    await page.getByRole('button', { name: 'Pauza' }).click();
    await expect(page.getByRole('button', { name: 'Odtwórz' })).toBeVisible();
  });

  test('zapisany tor trafia na listę, drugi zapis aktualizuje zamiast dublować', async ({ page }) => {
    const name = `E2E tor ${Date.now()}`;
    // "Konfigurator toru" startuje zwinięty (`<details>`) — trzeba go rozwinąć.
    await page.getByText('Konfigurator toru', { exact: true }).click();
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

  test('panel staje się dolną szufladą i nie zjada całego ekranu', async ({ page }) => {
    await openStudio(page);
    const panel = await page.locator('aside.panel').boundingBox();
    // Szuflada siedzi w dolnej połowie; scena 3D dostaje górę ekranu.
    expect(panel.y).toBeGreaterThan(850 / 2);
    expect(panel.width).toBe(400);
  });
});
