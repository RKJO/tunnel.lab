# Handoff — stan przekazania między sesjami

Aktualizowany na koniec każdej sesji. Nowa sesja zaczyna od przeczytania
tego pliku i `docs/plan.md`.

## Ostatnia sesja: 2026-09-14 — wielu flyerów (konfiguracje 1 / 2 / 4)

**Zrobione:**
- Plan mode + 10 pytań do właściciela (zapisane w
  `.claude/plans/eager-stirring-sutherland.md` po stronie asystenta) —
  decyzje: silnik-only na ten etap, nowy rekord `Formation` spinający
  istniejące `Clip`y po slugu, wspólny zegar dla całej formacji, gotowe
  presety rozstawu (side-by-side / diament), zaznaczanie flyera klikiem
  w scenie + zakładką, jeden wspólny stos undo, tory i uchwyty wszystkich
  flyerów widoczne naraz, pełny model Mixamo dla każdego (bez protezy jako
  optymalizacji na ten etap), wspólna biblioteka pozycji/torów, sztywno
  1 / 2 / 4.
- Mid-session research na życzenie właściciela: reguły FAI Dynamic 2W/4W +
  dive poole AXIS Flight School (FS, VFS) — potwierdzone, że przecinanie się
  torów lotu to standardowy, nazwany element wszystkich trzech dyscyplin
  (Dynamic V-6/V-8 „Crossing", bloki FS/VFS z przejściem „Inter") — silnik
  świadomie nie ma logiki antykolizyjnej. Po jednej przykładowej formacji
  z każdej pary dyscyplina×konfiguracja wybrane jako materiał pod przyszłe
  dane demo (FS: Gears / Diamond→Bunyip, Dynamic: V-8 Crossing Layout D2W/D4W,
  VFS: HU-2 Grip / Satellite) — nie wdrożone jako treść, tylko zanotowane.
- Implementacja: `src/anim/clip.js` (zacisk do komory świadomy przesunięcia
  flyera w formacji — `clampToChamber` I `outwardAngle`, nie tylko pierwsza),
  `src/scene/formations.js` (nowy — presety 1/2/4), `src/scene/Scene.jsx`
  (N flyerów naraz: własny cache próbki, wspólny zegar z niezależną długością
  klipu, klik-w-sylwetkę, kolory torów), `src/App.jsx` (stan `{count, flyers}`
  pod jedną historią, uogólnione funkcje edycji, zapis/wczytanie formacji),
  `src/ui/ControlPanel.jsx` + nowy `SavedFormations.jsx` (sekcja „Formacja":
  przełącznik liczby, zakładki flyerów, offset, zapis/wczytanie), backend
  `Formation` (model/serializer/view/schema/migracja) analogicznie do `Clip`.
- Testy: rozszerzony `clip.test.mjs` (zacisk z przesunięciem), nowe testy
  Django dla `Formation` (walidacja, model, API) — **wszystko zielone**:
  54/54 vitest, 75/75 Django, eslint czysty, `npm run build` przechodzi,
  `scripts/verify-poses.mjs` (bramka jakości domeny) przechodzi bez regresji.
- Doprecyzowanie po pierwszym przejściu, na życzenie właściciela:
  - **Domyślny kurs formacji** — 2-way startuje twarzą w twarz, 4-way (diament)
    każdy twarzą do środka. Liczone `headingTo` (ta sama funkcja co tryb
    „inface"), nie nowa logika kierunkowa (`App.jsx`, `DEFAULT_FLYER`).
  - **Rozstaw w presetach przeliczony z realnej geometrii**, nie zgadywany:
    zmierzony zasięg domyślnej pozy „Neutral Belly" w kierunku, w którym patrzy
    (dłonie przed twarzą — 0,819 m, `supportAt`/`frontAngle`), więc dwaj
    zwróceni do siebie flyerzy stykają się dłońmi w połowie drogi, nie nakładają
    się ciałami (`src/scene/formations.js`). Właściciel: „mogę się tylko łapać
    rękami, ale nie nakładać się".
  - **„Wszyscy naraz"** — nowy przycisk w sekcji Formacja: przy włączeniu
    katalog pozycji, suwaki strojenia i chwytanie kończyny w scenie wchodzą na
    WSZYSTKICH flyerów jednym gestem (jeden krok Ctrl+Z), każdy na swojej
    aktualnie zaznaczonej klatce. Tor, klatki i kurs (`heading`) zostają per
    flyer — to jest właśnie „przekręcić o tyle samo stopni, nie ustawić
    identycznie w świecie", bo poza ciała i kurs to w danych dwie osobne,
    niezależnie składane rzeczy (`sampleClip`). Rekomendacja przekazana
    właścicielowi: najpierw wspólna baza pozy (włączone), potem doprecyzowanie
    per flyer (wyłączone) — już wspierane, bez trzeciego trybu.
  - Restyling: `showCompetition` („Pokaż linie") był jedynym surowym
    checkboxem w panelu — zamieniony na ten sam przycisk co reszta
    (`btn btn--sm`), martwe `.check`/`.check input` usunięte z CSS.
  - `dev.sh` (root repo) — jeden skrypt odpalający backend (:8000) i front
    (:5174) razem, opcjonalnie z przełączeniem brancha (`./dev.sh <branch>`).
- Zcommitowane i wypchnięte na `main`.

**Otwarte:**
- **Ręczne QA w przeglądarce nie zrobione w tej sesji** — automat pokrywa
  logikę, nie wygląd/uczucie: presety rozstawu 1/2/4 na oko (nowy, większy
  rozstaw), domyślny kurs (twarzą do siebie/środka), klik-w-sylwetkę, FPS przy
  4 pełnych modelach naraz, przeciąganie offsetu do ściany, kamera `follow`
  przy zmianie aktywnego flyera, przycisk „Wszyscy naraz" (katalog/suwaki/
  scena), zapis→przeładowanie→wczytanie formacji. Zrobić przed pokazaniem
  etapu jako gotowego.
- **Panel sterowania (`ControlPanel.jsx`) wymaga osobnego zadania projektowego**
  — właściciel zauważył to sam po dodaniu sekcji Formacja: robi się za
  trudny/złożony. Cel od właściciela na tamtą sesję: panel ma być
  **łatwiejszy w sterowaniu i bardziej orientacyjny** — instruktor ma od razu
  wiedzieć, gdzie jest i co zrobi dany element, bez szukania. Pomysł do
  rozważenia na starcie tamtej sesji: dodatkowy wysuwany panel (bottom sheet)
  wyjeżdżający z dołu ekranu, żeby odciążyć główny panel boczny. To wymaga
  **osobnej sesji plan mode + 10 pytań** (architektura + UX, nie tylko kod) —
  świadomie NIE rozwiązywane teraz, żeby nie robić tego pod presją końca
  sesji.
- **`follow` przy N flyerach to decyzja asystenta, nie właściciela** —
  przyjęte: kamera śledzi aktywnego flyera i przeskakuje razem z zaznaczeniem.
  Jeśli w praktyce lepsze byłoby śledzenie ustalonego flyera niezależnie od
  edycji, to osobna decyzja do podjęcia z właścicielem.
- Uproszczenie: zapis formacji nad istniejącą nazwą zawsze pokazuje
  „Nadpisz" (z potwierdzeniem), nie ma śledzenia „już wczytanej" formacji
  jak przy torach („Aktualizuj"). Dołożyć, jeśli będzie przeszkadzać.
- E2E (Playwright) nie uruchomione — brak `E2E_USER`/`E2E_PASS` i Chromium
  w środowisku, w którym pracował ten etap.
- Notatki w Obsidianie właściciela (Projects / Indoor Skydiving) wciąż
  niedostępne — jeśli coś z nich ma wejść do planu, właściciel wklei je
  w rozmowie.
- Nazwy źródeł do researchu treści spisane ze słuchu („Leo Volkov",
  „Art of Flying") — potwierdzić pisownię przy pierwszym researchu.

## Następna sesja

Dwie równoległe, ale ODDZIELNE sesje do zaplanowania (nie łączyć w jedną):

1. **Ręczne QA** tego etapu multi-flyer (lista wyżej), zanim uzna się
   „wielu flyerów" za zamknięte.
2. **Przeprojektowanie panelu sterowania** — osobne zadanie architektoniczne
   i UX, start od plan mode + 10 pytań. Cel: **łatwiejsze sterowanie i lepsza
   orientacja** — instruktor ma wiedzieć, gdzie jest i co robi dany element,
   bez szukania. Punkt wyjścia od właściciela: wysuwany panel (bottom sheet)
   z dołu ekranu na dodatkowe kontrolki, żeby odciążyć panel boczny — do
   zweryfikowania, czy to najlepszy kierunek, nie do wdrożenia z góry
   przyjętego jako gotowa decyzja.

Potem kolejny punkt planu — do wyboru z właścicielem: dokończenie
„cztery działy jako dane" (jeśli jeszcze otwarte) albo „otoczenie i scenerie"
(`docs/plan.md`, część 1, punkty 1 i 3). Równolegle można kontynuować
**research awatarów** i wypełnianie katalogu pozycjami/figurami (bez kodu).

Zasady pracy (ustalone przez właściciela, obowiązują każdą sesję):
1. Start etapu: plan mode + **10 pytań** do właściciela przed implementacją.
2. Koniec sesji: **push** + aktualizacja tego handoffu.
