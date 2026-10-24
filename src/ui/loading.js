/**
 * Ekran wczytywania playera — czysta logika (wygląd: `index.html`, komponent: `SceneLoader.jsx`).
 *
 * Od pierwszego rysunku strony do chwili, gdy scena jest kompletna, widz widzi sam ten ekran: ani czarnej
 * strony, ani protezy flyera (`FlyerProxy`), ani gołego tła zastępczego Nieba. To samo dzieje się później,
 * ilekroć scena przestaje być kompletna (Niebo dociąga teren, dochodzi flyer z niewczytanym modelem).
 */

/** Ile klatek R3F musi się narysować po tym, jak wszystko jest gotowe — kompilacja shaderów i pierwszy rysunek idą pod ekranem. */
export const SETTLE_FRAMES = 2;

/**
 * Pasek w jednym epizodzie nie cofa się: drei liczy postęp od zera przy każdej nowej partii plików, więc surowa
 * wartość spada, gdy dochodzą kolejne pliki. Wartość spoza skali (NaN przy pustej partii) zostawia pasek, gdzie był.
 */
export function nextProgress(peak, raw) {
  return Number.isFinite(raw) ? Math.max(peak, Math.min(100, raw)) : peak;
}

/**
 * Czy scena ma wszystko, co ma pokazać: sceneria (`sceneryDone`), prawdziwy model KAŻDEGO flyera (`shown[i]` =
 * ostatni wczytany awatar flyera i, zob. `Scene.jsx`) i — przy linku do rekordu — zastosowany rekord.
 * Zmiana awatara nie psuje gotowości: poprzedni model stoi na scenie, dopóki nowy się wczytuje.
 */
export function sceneReady({ sceneryDone, flyers, shown, linkPending }) {
  if (!sceneryDone || linkPending) return false;
  for (let i = 0; i < flyers; i++) if (!shown[i]) return false;
  return true;
}

/**
 * Epizod wczytywania: pierwszy (0) to start strony i zakrywa całe okno, każdy następny zaczyna się, gdy
 * kompletna dotąd scena przestaje taka być, i zakrywa tylko scenę.
 */
export function nextEpisode(prev, complete) {
  if (prev.complete === complete) return prev;
  return { ...prev, complete, episode: prev.episode + (complete ? 0 : 1) };
}

/**
 * Zmiana scenerii w trakcie pracy: wejście w Niebo zaczyna epizod od razu, w tym samym renderze (`Stage`) —
 * nie dopiero, gdy `Scene` w pierwszej klatce zgłosi brak, bo ta klatka miałaby już samo tło zastępcze.
 * Powrót do Tunelu niczego nie zmienia: komora jest gotowa od razu.
 */
export function onSceneryChange(prev, kind) {
  return { ...nextEpisode(prev, prev.complete && kind !== 'sky'), kind };
}

/** Zdejmuje ekran ze statycznego HTML-a (`#boot` w `index.html`) — przejmuje go `SceneLoader` albo karta błędu. */
export const dropBoot = () => document.getElementById('boot')?.remove();
