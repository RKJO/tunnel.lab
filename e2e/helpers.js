/**
 * Wspólne kroki scenariuszy: logowanie hasłem przez formularz Django
 * i wejście do studia z wczytanym katalogiem.
 *
 * Konto bierze się z env (E2E_USER/E2E_PASS) — testy nie zakładają go same,
 * bo dostęp do bazy ma tylko backend. Przygotowanie:
 *   python manage.py shell -c "from django.contrib.auth.models import User;
 *     u,_ = User.objects.get_or_create(username='demo');
 *     u.set_password('demo-haslo-123'); u.save()"
 */
import { expect } from '@playwright/test';

export const USER = process.env.E2E_USER ?? 'demo';
export const PASS = process.env.E2E_PASS ?? 'demo-haslo-123';

/*
 * Pierwsze wyrenderowanie studia zaraz po `page.goto`: na runnerze CI (2 vCPU, programowy WebGL) trwa
 * dłużej niż domyślne 5 s `expect` — bieg po PR #36 padł tak na linku `?track=` dwa razy z rzędu.
 * `openStudio` czeka przez `waitFor` (limit testu); scenariusze, które wchodzą bez niego, biorą to.
 */
export const FIRST_RENDER = { timeout: 30_000 };

/**
 * Ekran wczytywania zdjęty (`#boot` z index.html, potem `SceneLoader`): scena jest kompletna i odsłonięta.
 * `loader--out` to ekran już odsłonięty (zanik, potem `visibility: hidden`), więc liczy się każdy inny. Ekran
 * przechwytuje mysz, dopóki trwa, a zrzut płótna złapałby jego, nie scenę — scenariusze, które czytają piksele
 * albo klikają współrzędnymi zaraz po wejściu, czekają tu (`openStudio` robi to za nie).
 */
export async function sceneRevealed(page) {
  await expect(page.locator('.loader:not(.loader--out)')).toHaveCount(0, FIRST_RENDER);
  // Koniec zaniku (250 ms): ekran ma `visibility: hidden`, więc zrzut nie złapie półprzezroczystej zasłony.
  await expect(page.locator('.loader')).toBeHidden();
}

/**
 * Menu „Widok" (Kamera, Sędzia, Sceneria, Warstwy) otwarte. Tylko Laboratorium: telefon i widz mają te przyciski
 * wprost na listwie, więc tam nie ma czego otwierać. Zamyka je Escape albo klik poza menu.
 */
export async function openView(page) {
  const button = page.locator('.camstrip').getByRole('button', { name: /^Widok/ });
  if ((await button.count()) && !(await page.locator('#viewmenu').isVisible())) await button.click();
}

/** Ujęcie z menu „Widok"; menu się zamyka, bo zasłania róg sceny (zrzuty i klik we współrzędne). */
export async function pickView(page, name) {
  await openView(page);
  await page.getByRole('radio', { name }).click();
  await expect(page.getByRole('radio', { name })).toBeChecked();
  if (await page.locator('#viewmenu').count()) await page.keyboard.press('Escape');
}

/** Okienko „Zapisz" z górnego rzędu: karty Pozycji, Toru i Figury (dwie drogi: zmiany albo nowa). Udany zapis je zamyka. */
export async function openSave(page) {
  if (!(await page.locator('#savemenu').isVisible())) await page.locator('.recordbar').getByRole('button', { name: 'Zapisz', exact: true }).click();
}

/** Po zapisie: okienko zamknięte, a górny rząd pokazuje zapisany rekord. */
export async function saved(page, name) {
  await expect(page.locator('#savemenu')).toBeHidden();
  await expect(page.locator('.recordbar')).toContainText(name);
}

export async function logIn(page) {
  await page.goto('/login/?next=/');
  // Z żywą sesją `/login/` przekierowuje prosto do studia (`redirect_authenticated_user`) — formularza nie ma.
  if (new URL(page.url()).pathname !== '/login/') return;
  await page.fill('input[name=username]', USER);
  await page.fill('input[name=password]', PASS);
  await page.click('button[type=submit], input[type=submit]');
}

/**
 * Studio uznajemy za gotowe, gdy panel i katalog pozycji są w drzewie.
 *
 * Selektory CSS i `attached`, nie `getByRole`: na telefonie panel startuje
 * schowany pod hamburgerem (`display: none`), a to wycina go z drzewa
 * DOSTĘPNOŚCI — `getByRole` nie znajdzie go nawet jako „attached", bo dla
 * czytnika ekranu tego elementu po prostu nie ma. Chodzi tu tylko o to, że
 * aplikacja wstała i katalog się wczytał; widoczność sprawdzają same
 * scenariusze, każdy dla swojego ekranu.
 */
export async function openStudio(page) {
  await logIn(page);
  await page.goto('/');
  await sceneRevealed(page);
  await page.locator('.panel__title').waitFor({ state: 'attached' });
  await page.locator('#panel .panel__stack .row__main').first().waitFor({ state: 'attached' });
  /*
   * ...oraz gdy katalog z API jest już ZASTOSOWANY, nie tylko odebrany
   * (`waitForResponse` nie gwarantuje commita Reacta). Przycisk „Usuń
   * pozycję" renderuje się wyłącznie dla póz z bazy (`custom`), więc jego
   * obecność znaczy, że `setCustom` przeszło i podmiana katalogu — z jej
   * re-renderami — jest za nami. Bez tego test potrafił wpisać nazwę do
   * pola, które podmiana zaraz wyrzucała (flake „zapisana pozycja...",
   * handoff 2026-09-22). Setup e2e zawsze importuje katalog (FK-check
   * odrzuca zapis toru bez niego — README), więc marker jest gwarantowany.
   */
  await page
    .locator('#panel .panel__stack button[aria-label^="Usuń pozycję"]')
    .first()
    .waitFor({ state: 'attached' });
  /*
   * Panel v3 (uwaga 2): świeże studio startuje ze ZWINIĘTYM panelem. Scenariusze
   * pisane pod v2 zakładają rozwinięty panel od razu po `openStudio` — rozwijamy
   * go tu jeden raz, więc same scenariusze zostają bez zmian. Na telefonie
   * przycisk „Rozwiń panel” w ogóle nie istnieje w drzewie dostępności
   * (`.panel__rail` ma `display: none` niezależnie od zwinięcia), więc
   * `isVisible()` tam zawsze da `false`.
   */
  // Kolumna edycji startuje rozwinięta (układ 2026-10-12) — jej nie trzeba ruszać.
  await showLibrary(page);
}

/**
 * Panel boczny rozwinięty. Od 14.10 edycja go nie zwija (tylko ręcznie »/«), więc przy rozwiniętym nic
 * nie robi; zostaje dla scenariuszy, które same zwijają panel (`panelTab` i `showTracksOf` rozwijają go
 * same). Lista biblioteki pod nagłówkiem nie ma już własnego zwijania (2026-10-26).
 */
export async function showLibrary(page) {
  const expand = page.getByRole('button', { name: 'Rozwiń panel' });
  if (await expand.isVisible()) await expand.click();
}

/**
 * Tory Pozycji we wspólnej zakładce (panel v3, uwagi 3–4): jedna lista Pozycji, Tory pod swoją
 * Pozycją. Pozycja spoza edytora trzyma je zwinięte pod licznikiem („n Tory Pozycji X”) —
 * rozwijamy go, gdy jest zwinięty. Pozycja w edytorze (Tory zawsze rozwinięte, bez przełącznika)
 * albo bez Torów nie ma czego rozwijać.
 */
// M2 (final review): nazwa Pozycji trafia do RegExp bez ucieczki — znak specjalny (np. `(` w
// „Neutral Head Up (sit)") łamie wzorzec po cichu i rozwinięcie się nie dzieje.
const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function showTracksOf(page, pose) {
  await showLibrary(page);
  const panel = page.locator('#panel');
  await panel.locator('#panel-tab-tracks').click();
  const toggle = panel.getByRole('button', { name: new RegExp(` Pozycji ${reEscape(pose)}$`) });
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

/**
 * Zakładka panelu bocznego (v2: „Pozycje i Tory”, Figury, Sekwencje). „Pozycje” i „Tory” to ta
 * sama wspólna zakładka; „Tory” rozwija dodatkowo Tory Neutral Belly — ten stempel dają Torom
 * `makeTrack` (api.js), a Tor zapisany w studiu stoi pod Pozycją w edytorze, zawsze rozwiniętą.
 * Zasięg `#panel` odcina zakładki kolumny edycji („Tor”, „Pozycja ciała”).
 */
export async function panelTab(page, name) {
  await showLibrary(page);
  const panel = page.locator('#panel');
  if (name === 'Tory') return showTracksOf(page, 'Neutral Belly');
  if (name === 'Pozycje') return panel.locator('#panel-tab-tracks').click();
  await panel.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}
