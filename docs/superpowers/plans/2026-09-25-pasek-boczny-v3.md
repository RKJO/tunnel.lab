# Pasek boczny v3 — plan (uwagi właściciela po QA v2, 2026-09-25)

> Właściciel: „popraw od razu bez makiety i push”. Bez makiety i osobnego specu; ten plan jest
> wymaganiami. Spec bazowy: `docs/superpowers/specs/2026-09-25-pasek-boczny-v2-design.md` (v2),
> który ten plan zmienia tylko w punktach niżej.

**Uwagi właściciela (dosłownie):** „1. tunel powinien być oddalony dalej i niżej, żeby mieścił
się w ekranie 2. default menu ma być zminimalizowane. nie wiem czy potrzebne jest wybieranie
pomiędzy pozycjami i torami, tory są zawsze do pozycji, więc dla danej pozycji powinniśmy widzieć
chyba tylko tory które są z nią powiązane i ‹PozFig› nie wiem czy jest potrzebne w torach.
pozycje są pozycjami statycznymi, dla nich są tory które nadają im dynamiki. w figury [Body
Flight (Static), Dynamic, FS, VFS] to raczej niepotrzebne, będzie miało sens w sekwencjach”.

## Global Constraints

- Tylko desktop; telefon (≤720 px) zostaje przy szufladzie spod ☰; istniejące e2e telefonu
  przechodzą.
- Bez zmian serwera, `schema/*.json`, `definePose`, `src/poses/**`. Bez nowych zależności. Style
  tylko w `src/styles/tokens.css`.
- Tekst UI po polsku; poziomy wielką literą: Pozycja, Tor, Figura, Sekwencja.
- Lint: `react-hooks/refs` i `react-hooks/set-state-in-effect` bez nowych naruszeń i ostrzeżeń,
  bez nowych `eslint-disable`. Świadome uproszczenia: komentarz `ponytail:` z sufitem i drogą.
- Zostaje z v2: karta „W edytorze” z Pozycją u góry i Torem pod nią; `SaveActions`
  („Aktualizuj „X”” przypięte do wczytanego rekordu, „Zapisz nową”, „Nadpisz” po slugu); cel
  Ctrl+S (fokus `{part,key}`, dolny pasek); chipy kategorii; Figury i Sekwencje z v2.
- Commity po polsku, prefiks „Panel v3:”, kończone
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`.
- Polecenia: `npm run lint`, `npm run test:front`, `npm run build`, `npx playwright test`
  (serwery 8000/5174 podnosi albo reużywa `playwright.config.js`; limit testu 120 s).

---

### Task 1: Kamera, panel zwinięty domyślnie, Figura bez dyscyplin

**Model:** sonnet

**Files (orientacyjnie):** `src/scene/CameraRig.jsx` (i/lub stałe widoków kamery),
`src/ui/usePanelState.js` (+ test), `src/ui/SavedFormations.jsx`, `src/ui/ControlPanel.jsx`
(prop `disciplines` dla Figury), `src/App.jsx` (`saveFormation`), `e2e/helpers.js`,
`e2e/*.spec.js`.

1. **Kamera (uwaga 1).** Domyślny widok sceny (ten, w którym studio startuje) oddalony i
   obniżony tak, żeby cały tunel (komora z szybą, od podłogi/siatki po sufit) mieścił się w
   kadrze przy 1400×900 i 1280×720 z panelem zwiniętym. Zmieniasz tylko wartości domyślnego
   widoku (pozycja/cel/FOV), nie mechanikę kamery ani inne widoki (np. sędziowski). Sprawdź
   zrzutami Playwrighta przed/po (scratchpad) — w raporcie podaj stare i nowe wartości.
2. **Panel domyślnie zwinięty (uwaga 2).** Gdy w `localStorage` nie ma `tunnel.panel` albo jest
   śmieciowy, `normalizePanel` daje `collapsed: true` (reszta domyślnych bez zmian). Zapisany
   stan użytkownika (także v1/v2 z `collapsed: false`) wczytuje się bez zmian. Zaktualizuj test
   `normalizePanel`. e2e, które zakładają rozwinięty panel, dostają rozwinięcie w pomocniku
   (np. `panelTab`/`openStudio` klika „Rozwiń panel”, gdy panel jest zwinięty) — scenariusze
   testów bez zmian. Dodaj jedną asercję e2e: świeże studio na desktopie startuje ze zwiniętym
   panelem.
3. **Figura bez dyscyplin (uwaga 5).** Z karty Figury znika grupa chipów „Dyscypliny Figury” i
   stan `disc`; `saveFormation` przestaje wysyłać `disciplines` (serwer przy braku klucza
   zostawia to, co było — nic nie czyści). Sekwencja zostaje z „Dyscypliny Sekwencji” bez zmian.
   Usuń nieużywane już propsy/importy. e2e `sequence.spec.js` T3: kroki z „Dyscypliny Figury”
   usunięte; test dalej sprawdza kod, grupę i opóźnienie P#2 po przeładowaniu. Serwer i pole
   `Figure.disciplines` zostają (decyzja kontrolera: bez migracji w tym PR).

### Task 2: Pozycje z ich Torami, bez przełącznika biblioteki

**Model:** opus

**Files (orientacyjnie):** `src/ui/ControlPanel.jsx`, `src/ui/PoseLibrary.jsx`,
`src/ui/SavedTracks.jsx`, `src/ui/Relations.jsx`, `src/ui/usePanelState.js` (+ test),
`src/styles/tokens.css`, `e2e/helpers.js`, `e2e/studio.spec.js`, `e2e/sequence.spec.js`.

Uwagi 3 i 4. Pozycje są statyczne, Tory nadają im dynamikę — biblioteka wspólnej zakładki to
jedna lista Pozycji z Torami pod Pozycją:

1. **Znika przełącznik „Pozycje | Tory”** (`#lib-tab-*`, `lib` w stanie panelu przestaje sterować
   widokiem; stary zapis `tunnel.panel` z `lib` dalej się wczytuje bez błędu).
2. **Jedna biblioteka:** szukajka, chipy kategorii, grupy po kategorii — jak Pozycje w v2.
   Wiersz Pozycji: nazwa, liczba jej Torów, × (własne). Klik w nazwę Pozycji ustawia ją na
   zaznaczonym waypoincie (jak v2).
3. **Tory pod Pozycją:** pod wierszem Pozycji w edytorze (`btn--on`) Tory powiązane z tą
   Pozycją są zawsze rozwinięte. Każda inna Pozycja z Torami ma przycisk z liczbą Torów, który
   rozwija/zwija jej Tory (`aria-expanded`, nazwa dostępna ze słowami, np. „3 Tory Pozycji X”).
   Tor, którego waypointy używają kilku Pozycji, pojawia się pod każdą z nich. Wiersz Toru:
   wcięty, nazwa (+ „ · w edytorze” jako `.sr-only`, gdy wczytany u aktywnego flyera; kropki
   flyerów jak v2), „→” (Figura z Toru, jak v2), × (własne). **Bez kolumn „‹Poz Fig›”** i bez
   nagłówka kolumn nad Torami. Klik w Tor wczytuje go do aktywnego flyera (jak v2).
4. **Szukajka** szuka w nazwach Pozycji i Torów: Pozycja zostaje, gdy pasuje jej nazwa albo
   nazwa któregoś jej Toru; wtedy pasujące Tory są rozwinięte. Chip kategorii filtruje Pozycje
   (Tory idą za swoją Pozycją). Pusty stan i „wyczyść” jak v2 (`NoMatch`).
5. **„+ Nowy Tor z „X””** zostaje w części Tor karty (albo nad listą, jak v2) — bez zmian
   zachowania K1.
6. **Filtr powiązań** (klik w licznik Figury/Sekwencji prowadzący do poziomu Tory/Pozycje)
   dalej działa: filtr na poziomie Torów zawęża listę do Pozycji tych Torów i rozwija te Tory.
   Stan panelu: poziom `tracks` z v2 prowadzi do wspólnej zakładki.
7. **Stare selektory e2e** `#lib-tracks`, `#lib-poses`, `#lib-tab-*` i pomocnik
   `panelTab(page, 'Tory')` przepisz na nowy układ; scenariusze (co test udowadnia) bez zmian.
   Nowe e2e: pod Pozycją w edytorze widać jej Tor; Tor innej Pozycji jest ukryty do kliknięcia
   licznika; szukajka po nazwie Toru pokazuje jego Pozycję z rozwiniętym Torem.
8. Usuń martwy kod i CSS po przełączniku i kolumnach Torów.

### Task 3: Zwijana biblioteka i zwijana ramka zapisu w każdej zakładce

**Model:** sonnet

**Uwaga właściciela (dosłownie):** „ostatnie uwagi biblioteka w każdej zakładce powinna być
zwijana a tory super że są pokazane ale moim zdaniem powinna być [dla] ramki zapisu również
opcja do zwinięcia”.

**Files (orientacyjnie):** `src/ui/ControlPanel.jsx`, `src/ui/Relations.jsx` (`LibraryHead`),
`src/ui/usePanelState.js` (+ test), `src/styles/tokens.css`, `e2e/studio.spec.js`,
`e2e/sequence.spec.js`.

1. W każdej zakładce panelu („Pozycje i Tory”, Figury, Sekwencje) dwie sekcje dostają
   zwijanie: karta „W edytorze” (ramka zapisu) i „Biblioteka”. Nagłówek sekcji zostaje widoczny
   i jest przyciskiem z `aria-expanded` (nazwa dostępna zawiera nazwę sekcji, np. „Biblioteka”,
   „W edytorze”); treść zwiniętej sekcji ma `hidden`. Mała strzałka ▸/▾ jak przy Torach
   (CSS `::after`, bez tekstu w nazwie).
2. Domyślnie obie rozwinięte. Stan per zakładka i sekcja pamiętany w `tunnel.panel`
   (`normalizePanel`: stare zapisy v1/v2/v3 wczytują się bez zmian, brak/śmieci → rozwinięte).
3. Zwinięta karta nie blokuje zapisu: Ctrl+S dalej klika `[data-save]` celu (jak przy
   zwiniętym panelu). Kropki niezapisanych zmian przy zakładkach bez zmian.
4. Tory pod Pozycjami (Task 2) bez zmian. Zwinięcie biblioteki nie gubi stanu rozwinięć Torów
   ani szukajki (komponenty zostają zamontowane).
5. e2e: w każdej zakładce zwinięcie biblioteki chowa wiersze, a stan przeżywa przeładowanie;
   zwinięta karta — Ctrl+S dalej zapisuje (jeden test). Istniejące scenariusze bez zmian.
