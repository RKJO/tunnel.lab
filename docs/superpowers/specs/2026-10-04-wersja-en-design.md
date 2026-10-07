# Wersja EN aplikacji: przełącznik PL / EN w studiu

**Data:** 2026-10-04 · **Status:** do przeglądu właściciela (spec pisany bez niego — decyzje niżej są
domyślne) · **Gałąź:** `claude/wersja-en` · **Plan:** `docs/superpowers/plans/2026-10-04-wersja-en.md`

PRODUCT.md: „Odbiorcy spoza Polski — docelowo instruktorzy i widzowie anglojęzyczni (potwierdzone
2026-09-28): angielski będzie potrzebny w adminie i w aplikacji”. Admin ma już PL / EN (gettext,
handoff 2026-09-27). Ten spec dotyczy **studia** (`src/`) — interfejsu, w którym instruktor układa
Pozycje, Tory, Figury i Sekwencje, i który widz ogląda na telefonie.

## Cel

Instruktor albo widz z zagranicy otwiera studio i widzi je po angielsku — od pierwszego wejścia, bez
szukania przełącznika. Rafał dalej pracuje po polsku. Treść biblioteki (nazwy Pozycji, Torów,
Figur) zostaje taka, jak ją nazwał autor.

## Co mówi kod (rozeznanie 2026-10-04)

1. **Teksty UI są wpisane wprost w JSX i w kilku modułach `.js`** — ok. 540 linii z polskim tekstem
   (licząc tylko te z polskimi znakami, bez komentarzy) w 76 plikach; najwięcej: `TrackBar.jsx` 37,
   `PoseTuner.jsx` 31, `poses/tunable.js` 31, `WaypointTab.jsx` 27, `App.jsx` 27, `SequenceBar.jsx`
   25, `CameraStrip.jsx` 24, `SequenceEditor.jsx` 22. Do tego teksty bez polskich znaków („Zapisz”,
   „Nowa”) — realnie ~800–1000 napisów.
2. **Słowniki z bazy są już po angielsku:** kategorie Pozycji (Belly, Back, Head up, Head down,
   Door), dyscypliny (Body Flight (Static), Dynamic, FS, VFS), pule („D2W & D4W”), nazwy Figur FAI
   (`CODES` w `src/anim/pool.js`). Po polsku są tylko nazwy przejść/wejścia/wyjścia w `CODES` (etap B,
   D17).
3. **Liczby z przecinkiem dziesiętnym** w 5 plikach (`toFixed(…).replace('.', ',')`) i jedna polska
   liczba mnoga (`stepsWord` w `src/ui/sequenceMode.js`).
4. **Komunikaty składane na froncie** — konflikty usuwania (`src/ui/conflicts.js`), ostrzeżenia
   playera (`warningText`), potwierdzenia (`confirmDelete.js`, `window.confirm` w `App.jsx`).
   Komunikaty z serwera (błędy walidacji DRF) trafiają do UI rzadko i są techniczne.
5. **Bez biblioteki i18n** w `package.json`; PRODUCT.md: „bez nowych zależności bez potrzeby”.
6. **e2e szukają elementów po polskich nazwach** (`getByRole('button', { name: 'Zapisz Sekwencję' })`
   itd.). Playwright domyślnie udaje przeglądarkę `en-US`.
7. **`React.memo`** tylko w `src/scene/Chamber.jsx` (bez tekstów) — przełączenie języka może po prostu
   przerenderować drzewo od korzenia.
8. Strona logowania `/login/` i bramka `LoginGate.jsx` — pierwsza to szablon Django, druga to React.

## Decyzje domyślne (do potwierdzenia przez właściciela)

1. **Własny mały moduł `src/i18n.js`, bez zależności.** `t('Zapisz Sekwencję')` — kluczem jest
   **polski tekst** (jak gettext), słownik `src/i18n/en.js` mapuje go na angielski; brak wpisu →
   polski tekst (nic nie znika). Wstawki: `t('Klatka {k} z {n}', { k, n })`. *Dlaczego:* jedna para
   języków nie uzasadnia `react-i18next` (kontekst, przestrzenie nazw, nowa zależność); polski klucz
   zostawia kod czytelnym dla właściciela i nie psuje e2e po polsku; brak wpisu widać od razu
   (polskie słowo w angielskim UI), a test strażnik (D9) i tak go łapie.
2. **Pierwsze wejście: język przeglądarki** — `navigator.languages` zaczyna się od `pl` → PL,
   wszystko inne → EN. Wybór z przełącznika zapamiętany w `localStorage` (`tunnel-lab:lang`) i ma
   pierwszeństwo. *Dlaczego:* widz z zagranicy nie szuka przełącznika; Rafał ma polską przeglądarkę.
3. **Przełącznik „PL · EN” w nagłówku panelu** (obok „tunnel.lab / Chamber”), na desktopie i na
   telefonie — oglądanie też jest dla obcokrajowców. Zmiana przerenderowuje studio od korzenia, bez
   przeładowania strony i bez utraty niezapisanej pracy.
4. **Liczba mnoga i liczby przez moduł:** `plural(n, { one, few, many })` (EN: `one`/`many`),
   `num(x, digits)` — przecinek w PL, kropka w EN. Zastępują `stepsWord` i `.replace('.', ',')`.
5. **Terminologia EN z PRODUCT.md:** Pozycja → Pose, Tor → Track, Waypoint, Figura → Figure,
   Sekwencja → Sequence, Dyscyplina → Discipline, Kategoria Pozycji → Pose kind. Nazwy pozycji
   tunelowych i Figur FAI bez zmian. Przejścia z `CODES` dostają nazwy EN („Transition HD Snake →
   Vertical”, „Entry”, „Exit HD”).
6. **Treść biblioteki nie jest tłumaczona** — nazwy rekordów są takie, jak je wpisał autor.
   *Dlaczego:* tłumaczenie treści to osobne pola w bazie i formularze; dziś nazwy Pozycji i tak są
   angielskie.
7. **Poza zakresem tej wersji: serwer.** `/login/` (szablon Django) zostaje po polsku, komunikaty
   API też. *Dlaczego:* strona logowania nie zna wyboru ze studia (`localStorage`); zrobi to drugi
   krok (ciasteczko `django_language` ze ścieżką `/` zamiast `/admin/`, wspólne dla admina, logowania
   i studia).
8. **Etapami, obszar po obszarze, zawsze działająca aplikacja.** Najpierw moduł i przełącznik (EN
   jeszcze puste — wszystko po polsku), potem obszary panelu (Pozycje, Tor, Figury, Sekwencje,
   Kamera i eksport, komunikaty). Każdy etap zostawia zielone testy; nieprzetłumaczony tekst w EN
   jest po polsku, a nie pusty.
9. **Test strażnik:** `src/i18n.test.mjs` przegląda `src/**` i sprawdza, że każdy literał w
   `t('…')` ma wpis w `en.js`, a `en.js` nie ma wpisów, których nikt nie woła. Drugi test pilnuje,
   że w plikach z listy „przetłumaczone” nie ma polskich liter w literałach poza `t()` i komentarzami.
10. **e2e zostają po polsku:** `playwright.config.js` dostaje `locale: 'pl-PL'` (inaczej D2 przełączy
    wszystkie istniejące testy na EN). Jeden nowy test: przełącznik na EN → kilka etykiet po angielsku,
    wybór przeżywa przeładowanie.
11. **Teksty EN pisze Claude, Rafał przegląda** — po każdym etapie lista nowych wpisów `en.js`
    w PR; terminologia instruktorska (FAI, IBA) z angielskich regulaminów, nie tłumaczona dosłownie.

## Zakres

- `src/i18n.js` (`t`, `plural`, `num`, `getLang`, `setLang`), `src/i18n/en.js`, przełącznik w
  nagłówku.
- Przejście wszystkich tekstów studia przez `t()` (76 plików, etapami).
- `locale: 'pl-PL'` w `playwright.config.js`, test strażnik, jeden e2e EN.

## Poza zakresem

- Serwer: `/login/`, komunikaty API, wspólne ciasteczko języka (drugi krok, D7).
- Tłumaczenie treści biblioteki (D6), trzeci język, adresy `/en/…`.
- Admin — ma już PL / EN.

## Ryzyka

- **Skala:** ~1000 napisów w 76 plikach; każdy etap dotyka wielu plików naraz — konflikty z
  równoległą pracą. Etapy krótkie, scalane od razu; start dopiero po scaleniu stosu PR #11–#14.
- **Teksty sklejane z kawałków** („W bibliotece {n} z {m} Figur {count}-way — brakuje: …”) trzeba
  przepisać na jedno zdanie z wstawkami, inaczej szyk angielski się rozjedzie.
- **Teksty w atrybutach** (`title`, `aria-label`, `placeholder`) też idą przez `t()` — e2e szukają po
  `aria-label`, więc PL musi zostać bajt w bajt (test strażnik porównuje klucz z dotychczasowym
  tekstem tylko pośrednio — zielone e2e po polsku są tu dowodem).
