# Sekwencja — etap A — Implementation Plan (v2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ułożyć, odtworzyć i zapisać Sekwencję Figur (np. Speed Routine D2W) dla 1/2/4 flyerów, z położeniem kroku (doklejanie / 📍 / obrót / dolot), lustrem i lokalną wersją kroku.

**Architecture:** Backend Django dostaje `Discipline`, rozszerzoną `Formation` (= Figura w UI: `group`, `code`, `dt`, dyscypliny), nową `Sequence`, strażników usuwania i „kopiuj do siebie". Frontend „wypieka" Sekwencję do jednego zwykłego Toru na flyera (`bakeSequence` w `src/anim/sequence.js`), więc `Scene` odtwarza ją bez zmian w silniku. Operacje na krokach są czystymi funkcjami (`src/anim/sequenceSteps.js`) z testami `node --test`; UI tylko je woła.

**Tech Stack:** Django 5.2 + DRF + jsonschema (server/), React 18 + three.js + @react-three/fiber (src/), `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md` (v2) · katalog treści: `docs/katalog-figur.md`

## Co się zmieniło w v2 (i dlaczego)

- **Przegląd wieloagentowy** planu v1: 6 recenzentów, 2 próbne wykonania w worktree,
  sceptyk na każde znalezisko, krytyk kompletności — 140 potwierdzonych znalezisk
  (6 blokujących). Wszystkie wpisane do specu v2, tego planu i katalogu.
- **Trzy wdrożenia zamiast dwóch:** A1 (backend + dane + player, niewidoczne), A2 (UI),
  B (zapis `orientation`). Ryzykowne zmiany w `App.jsx` nie lecą razem z migracjami.
- **A1 jest już napisane i sprawdzone** — powstało jako próba planu w worktree
  i zostało scalone na `claude/sekwencja` (4 commity, niżej; bez pushu do `main`). Plan v1 miał błędy, które wychodziły
  dopiero przy uruchomieniu, więc kod A1 powstał w worktree i przeszedł testy zanim
  trafił do planu. Zadania 1–6 opisują ten kod i mówią, jak go zweryfikować.
- **A2 czeka na makietę.** Kod UI z v1 był najbardziej wadliwy (4 z 6 blokerów), a spec
  wymaga makiety przed kodem. A2 ma tu **wiążące wymagania** z przeglądu; szczegółowy
  plan A2 powstaje po akceptacji makiety (Task 7).

## Global Constraints

- Migracje wstecznie zgodne: rollback = ponowne odpalenie poprzedniego zielonego pipeline'u (stary kod na NOWYM schemacie). **Nowa kolumna NOT NULL na istniejącej tabeli = `db_default`** (Django `default` działa tylko w Pythonie). M2M do tabel, których stary kod nie zna = `db_constraint=False`. Żadnej migracji kasującej lub zmieniającej nazwę kolumny/tabeli.
- Tabela `library_formation` i klasa `Formation` zostają; „Figura" to nazwa w UI i dokumentach.
- **Źródłem prawdy jest `data`.** Kolumny-kopie (`orientation`, `group`, `code`, `count`) są `editable=False`, zapisywane przy każdym `save()` (także upsercie — `Record.derived`), a twarda walidacja czyta `data`.
- Orientacje: `belly | back | head-up | head-down | side | door`; alias odczytu `sit → head-up`, `dynamic → belly`.
- Grupy Figur: `snake | vertical | mixer | transition | entry | exit | random | block | skill | free`; stary rekord bez `group` = `free`.
- `count` Figury i Sekwencji: `1 | 2 | 4`. `dt`, `lead` ≥ 0 (s).
- Krok Sekwencji: `{ figure, mirror, pinned, rotate /* ° */, lead /* s */, local? }`. Kolejność w playerze: `local` przypięty → jak zapisano; `local` odpięty → doklejenie bez obrotu; inaczej lustro → doklejenie → obrót wokół startu → dolot. `rotate` w konwencji kursu (`atan2(x, z)`, `+` = przeciwnie do wskazówek zegara z góry).
- Dodanie kroku z Figurą z grupy snake/vertical/mixer/exit → `pinned: true` (w `addStep`, nie przy odczycie).
- Progi `GAP_METERS = 0.3`, `MIN_ARM = 0.05` — stałe z `ponytail:` do strojenia na pierwszych nagranych Figurach.
- Każdy task zostawia zielone: `npm run test:front`, `npm run lint`, `npm run lint:server`, `cd server && .venv/bin/python manage.py test`.
- Komentarze i teksty UI po polsku, w stylu otaczającego kodu.

## Review Focus

1. Rollback A1: stary kod robi INSERT/DELETE Pozycji i Figur na nowym schemacie (Task 2 — `test_migration_0006`, sprawdzony mutacją).
2. Edycja waypointów kroku Sekwencji nie zmienia Toru w bibliotece; „Aktualizuj/Nadpisz" oryginału zablokowane w trybie kroku (Task 3 serwer; A2 przepływ + e2e).
3. Sekwencja wskazuje Figurę/Tor, którego nie ma, albo ma zły `local` — ostrzeżenie `missing` / odrzucenie rekordu przy wczytaniu, nigdy biały ekran (Task 5, Task 6).
4. Przypięty krok z luką nie ucina poprzedniego kroku; tor bez jawnego kursu nie dziedziczy kursu poprzedniego kroku (Task 6, sprawdzone mutacją).
5. Sekwencja o innej liczbie flyerów niż edytor / usunięty krok przy otwartym kroku — bez crasha (A2, wymagania S1–S3, C1).

---

# A1 — backend, dane, player (niewidoczne dla użytkownika)

Kod A1 na `claude/sekwencja` (commity od `5cee16a`, scalone w `4a76790`):

| commit | zawartość | Task |
|---|---|---|
| `4a4c7df` | Orientacja pozy: odczyt z aliasem sit→head-up, wiatr po orientacji | 1 |
| `0e56c14` | Serwer: dyscypliny, pola Figury, Sekwencja, strażnicy usuwania, kopia do siebie | 2–4 |
| `b2e3920` | CI: front dopiero po migracji, smoke /api/disciplines/ | 2 |
| `40c7a3d` | Player Sekwencji, operacje na krokach i warstwa danych | 5–6 |

Stan po scaleniu: serwer **150/150** testów (w tym 117 `library`), front **133/133**, `eslint` i `ruff` czyste,
`makemigrations --check` bez zmian, `vite build` OK.

### Task 1: Orientacja — tolerancyjny odczyt

**Files:** `src/poses/schema.js`, `src/poses/schema.test.mjs` (nowy), `src/scene/windIdle.js`, `src/scene/windIdle.test.mjs`, `scripts/gen-schema.mjs`, `schema/pose.schema.json` (regenerowany).

**Interfaces — Produces:** `ORIENTATIONS: string[]`, `orientationOf(pose): string`; `definePose()` zwraca pozę z polem `orientation`.

- [ ] **Step 1: Przejrzyj commit `4a4c7df`.** Co ma być:
  - `definePose` nie wymaga już `category`; wymaga orientacji (z `orientation` albo aliasu `category`); `category`, jeśli jest, musi być ze starej listy albo z `ORIENTATIONS` (tyle przyjmuje schemat backendu).
  - `windIdle` dobiera profil po `orientationOf`; klucz `sit` → `'head-up'`.
  - Schemat pozy: `category` przyjmuje sumę starej listy i orientacji (rollback z B), `orientation` opcjonalne. `CATEGORIES` zostaje (SavePose do wdrożenia B).
- [ ] **Step 2: Weryfikacja:** `node --test src/poses/schema.test.mjs src/scene/windIdle.test.mjs` → 18 pass; `npm run schema && git diff --exit-code schema/` (schemat świeży); `npm run verify`.

### Task 2: Serwer — dyscypliny, pola Figury, rollback, CI

**Files:** `server/library/models.py`, `validate.py`, `serializers.py`, `views.py`, `admin.py`, `server/config/urls.py`, `server/library/migrations/0006_discipline_figure_sequence.py`, `schema/formation.schema.json`, `.github/workflows/ci.yml`; testy `test_migration_0006.py`, `test_api_disciplines.py`, `test_api_formations.py`, `test_models.py`.

**Interfaces — Produces:** `Discipline(slug, name, order)`; `Formation.group/code/count/disciplines`; `Pose.orientation`; `Record.derived`; `sequences_using(slug)`; API `GET /api/disciplines/`; `mine: bool` w odpowiedziach Pose/Clip/Formation/Sequence; `disciplines: [slug]` w Formation/Sequence.

- [ ] **Step 1: Przejrzyj model i migrację** (commit `0e56c14`). Co ma być:
  - kolumny-kopie z `default` + `db_default` + `editable=False`; M2M `db_constraint=False` z komentarzem `ponytail:`;
  - `Record.save()` dopisuje `derived` do `update_fields` (upsert w API aktualizuje kopie);
  - jedna migracja 0006 (Discipline, pola Figury, `Pose.orientation`, Sequence) + `RunPython(seed)`: 4 dyscypliny i kolumny-kopie istniejących rekordów, `data` nieruszane;
  - bez aliasu `/api/figures/` (nikt go nie woła).
- [ ] **Step 2: Przejrzyj CI** (commit `b2e3920`): rsync frontu i strony przeniesiony PO „Migracje, statyki, restart"; w „Sprawdzenie po wdrożeniu" `curl … /api/disciplines/ | grep -q '"vfs"'`.
- [ ] **Step 3: Weryfikacja:** `cd server && .venv/bin/python manage.py test library.tests.test_migration_0006 library.tests.test_api_disciplines library.tests.test_api_formations library.tests.test_models` → OK; `.venv/bin/python manage.py makemigrations --check --dry-run` → „No changes detected".
- [ ] **Step 4: Mutacje (dowód, że testy pilnują):** usuń `db_default='free', ` z migracji 0006 → `test_migration_0006` pada; `derived = ()` w Formation → `test_upsert_updates_copied_columns` pada; `prefetch = ()` w FormationViewSet → test liczby zapytań pada; M2M bez `db_constraint=False` w migracji → DELETE starego kodu pada IntegrityError. Po każdej mutacji przywróć plik.

### Task 3: Serwer — Sekwencja i strażnicy

**Files:** jak Task 2 + `schema/sequence.schema.json`, `server/library/tests/test_api_sequences.py`.

**Interfaces — Produces:** `/api/sequences/` CRUD; `data = {id, label, count, steps: [{figure, mirror?, pinned?, rotate?, lead?, local?: {[flyer]: ClipData}}]}`; 409 `{"sequences": [...]}` przy DELETE Figury użytej w Sekwencji i przy nadpisaniu jej innym `count`; 409 `{"clips": [...], "sequences": [...]}` przy DELETE Pozycji (także z lokalnej wersji kroku); 409 `{"formations": [...]}` przy DELETE Toru użytego w Figurze.

- [ ] **Step 1: Przejrzyj** `SequenceSerializer.validate`: `count` Figur z `data__count` (nie z kolumny); `local`: numer flyera `< count`, kształt przez `validate_clip`, rosnące `t`, znane `poseId`. `FormationSerializer.validate`: 409 (`Conflict`) przy zmianie `count` Figury używanej w Sekwencji. `views.py`: wspólny `LibraryViewSet` (prefetch, published dla anonima, autor przy zapisie), strażnicy `destroy` w Pose/Clip/Formation.
- [ ] **Step 2: Weryfikacja:** `manage.py test library.tests.test_api_sequences` → OK (kroki z polami, brak Figury, zły count, count z `data` przy starej kolumnie, puste kroki i ujemny `lead`, `local` nie rusza Toru, złe `local` ×4, strażnicy ×4, własność ×3).

### Task 4: Serwer — „Kopiuj do siebie"

**Files:** `server/library/views.py` (`CopyMixin`), `server/library/tests/test_api_copy.py`.

**Interfaces — Produces:** `POST /api/{poses,clips,formations,sequences}/<slug>/copy/` → 201 (rekord kopii, `mine: true`, `published: false`, dyscypliny skopiowane); 400 dla własnego; 409 `{"slug"}` przy drugiej kopii; 403 dla anonima.

- [ ] **Step 1: Weryfikacja:** `manage.py test library.tests.test_api_copy` → OK (5 testów, w tym kopia Pozycji z `orientation`).
- [ ] **Step 2: Całość serwera:** `cd server && .venv/bin/python manage.py test` → 117+ OK; `npm run lint:server` czysto.

### Task 5: Front — dane Figury, Sekwencji, dyscyplin i kopii

**Files:** `src/anim/formation.js` (+ test), `src/data/repo.js` (+ testy `?53`–`?56`), `src/data/saveMode.js` (+ test), `src/anim/sequence.js` (część: `defineSequence`, `normalizeStep`, `sequenceToJSON`).

**Interfaces — Produces:**
- `FIGURE_GROUPS`; `defineFormation` → `{…, group, code, flyers: [{clipId, offset, dt}]}`; `formationToJSON` z `group`, `code`, `dt`.
- `repo`: `listPoses`/`listClips` dopisują `mine`; `listFormations`/`listSequences` dopisują `mine` i `disciplines`; `saveFormation({ name, count, flyers, group, code, disciplines })`; `listDisciplines()`; `saveSequence({ name, count, steps, disciplines }) → { sequences, id }`; `removeSequence(id)`; `copyRecord(kind, id) → slug` (`kind ∈ poses|clips|formations|sequences`, unieważnia cache).
- `saveMode` liczy trafienie tylko wśród własnych rekordów (`mine !== false`).
- `defineSequence` odrzuca krok bez `figure`, zły `count`, ujemny `lead`, `local` spoza `count` i `local`, którego `defineClip` nie przyjmie (zły rekord wypada przy wczytaniu listy, nie wywraca sceny).

- [ ] **Step 1: Weryfikacja:** `node --test src/anim/formation.test.mjs src/data/repo.test.mjs src/data/saveMode.test.mjs` → pass.

### Task 6: Player Sekwencji i operacje na krokach

**Files:** `src/anim/sequence.js`, `src/anim/sequence.test.mjs` (30 testów), `src/anim/sequenceSteps.js`, `src/anim/sequenceSteps.test.mjs` (6 testów), `src/anim/clip.js` (strażnik postoju w `positionAt`).

**Interfaces — Produces:**
- `mirrorPoint`, `mirrorClip(clip, frontOf)`, `rotateAbout(clip, pivot, deg)`, `throughCenter(pivot, rawEnd) → deg | null`, `figureDuration`, `figureOrientation`, `GAP_METERS`.
- `bakeSequence({ count, steps }, { figureOf, clipOf, orientationAt, frontOf }) → { flyers: [{ clip, offset }], starts, placements: ({ pivot, rawEnd } | null)[], stepClips: (Clip[] | null)[], duration, warnings }`. `clipOf` ma oddawać Tory po `bakeOrientation`.
- `Warning = { kind: 'missing'|'gap'|'orientation'|'late'|'idle'|'shifted'|'outside', step, flyer?, at, detail?, where? }` — `shifted` to informacja; `outside.where ∈ 'wall'|'net'`.
- `sequenceSteps`: `addStep(steps, figure, group)`, `removeStep`, `moveStep`, `toggleMirror`, `repeatWithMirror(steps, groupOf)`, `revertStep`, `localJSON(clip)`, `withLocal(steps, k, clips)`, `applyToRepeats(steps, k, frontOf)`.

Poprawki względem v1 (każda z testem): kurs na waypoincie 0 jawny przed transformacją (`prepare`); luka nie ucina poprzedniego kroku; `missing` wskazuje miejsce swojego kroku; orientacja per flyer, nieznana przerywa sprawdzanie; `outside` także pod siatką; `throughCenter` = `null` dla pętli i startu przy osi; przestój naprawdę stoi (`positionAt`); odpięta lokalna wersja dokleja się; lustro sprawdzane względem toru (`alongPath`) i inface; ×3 odwraca znak `rotate` w rundzie 2 i gubi tam `local`; „Zastosuj do powtórzeń" kopiuje doklejane (niepięte) i odbija dla innego `mirror`.

- [ ] **Step 1: Weryfikacja:** `node --test src/anim/sequence.test.mjs src/anim/sequenceSteps.test.mjs` → 36 pass.
- [ ] **Step 2: Mutacje:** w `bakeSequence` zamień `if (gap <= GAP_METERS)` na `if (true)` → test „przypięty krok… NIE ucina poprzedniego" pada; w `prepare` usuń jawny kurs → test „tor bez jawnego kursu…" pada; cofnij strażnika w `positionAt` → test przestoju pada.
- [ ] **Step 3: Całość:** `npm run test:front` → 133+ pass; `npm run lint`; `npx vite build`.

### Task A1-deploy: Wdrożenie A1

- [ ] **Step 1:** Scal `claude/sekwencja` do `main` (po decyzji właściciela), push, zielone CI — w tym `backend-postgres` (te same testy rollbacku na Postgresie).
- [ ] **Step 2:** Po wdrożeniu: CI sam sprawdza `/api/disciplines/`; ręcznie — hash bundla, stary UI zapisuje i wczytuje Pozycję, Tor i Figurę (front A1 nie pokazuje nic nowego).
- [ ] **Step 3:** Handoff: ograniczenia okna rollbacku A1 (stary front przy nadpisaniu Figury gubi `dt/group/code`; usunięcie konta z Sekwencjami z admina wymaga ręcznego sprzątnięcia Sekwencji).

---

# A2 — UI (plan szczegółowy po makiecie)

### Task 7: Makieta z właścicielem (bramka przed kodem UI)

- [x] **Step 1:** Klikalna makieta (artefakt HTML), desktop i telefon 400 px, na danych Speed Routine D2W (17 kroków, kilka ostrzeżeń i informacji): panel Sekwencji (lista z numerami, zaznaczony krok z polami: ⇋ lustro, 📍, obrót + „Przez środek"/„Odwróć", dolot, ✎ Otwórz; ×3; zapis; „Zamknij"), pasek pod sceną w trybie Sekwencji (oś całości z podziałem na kroki, odtwarzanie), okruszki na scenie, pierścień obrotu, stan „krok otwarty" (co zablokowane), edytor Figury z „Za liderem", filtrami i kopiowaniem.
- [x] **Step 2:** Iteracje z właścicielem do akceptacji; decyzje zapisane w specu (sekcja UI).
- [x] **Step 3:** Szczegółowy plan A2 (`docs/superpowers/plans/…-sekwencja-etap-a2.md`) — **musi pokryć wszystkie wymagania niżej**, każde z testem albo krokiem QA.

Plan A2 zaimplementowany w całości (Taski 1–9): `docs/superpowers/plans/2026-09-24-sekwencja-etap-a2.md`.

### Wymagania A2 z przeglądu (wiążące)

**Stan i historia (`App.jsx`)**
- S1. Otwarty krok trzymany **w wartości historii**: `{ count, flyers, sequence, open: { k, base } | null }` — `base` = Tory kroku w chwili otwarcia (zamiast refa). Wejście w krok to jeden commit (`open` + Tory z `baked.stepClips[k]`); undo cofa tryb razem z danymi. `liveTouched = open && flyers.some((f, i) => f.clip !== open.base[i])` — bez czytania refów w renderze.
- S2. Jedna funkcja `leaveStep()` (zapis lokalnej wersji przez `withLocal` + `open: null`) wołana przy KAŻDYM wyjściu z kroku: okruszek, zaznaczenie innego kroku, klik w ostrzeżenie, ✎ na innym kroku, `openSequence`, `newSequence`, zapis Sekwencji, wczytanie Toru/Figury z biblioteki, zmiana liczby flyerów.
- S3. W trybie kroku zablokowane: ↑↓×, „×3" (z podpowiedzią „Wróć do Sekwencji…"), rozstaw/opóźnienie/liczba flyerów; Tor zapisuje się tylko pod NOWĄ nazwą; Figura wcale. Wejście w krok zeruje `loadedTrackIds` i `loadedFormationId` (edytor nie udaje rekordu z biblioteki).
- S4. `baked` liczone PO definicji `poseOf`: `orientationAt`/`frontOf` przez `poseOf` (pozycje z bazy i strojenie), `clipOf` = Tor po `bakeOrientation`; podmiana na żywe Tory tylko gdy widać Sekwencję.
- S5. „Zastosuj do powtórzeń", „Przywróć oryginał", „×3" — wyłącznie przez funkcje z `sequenceSteps.js`, z tym samym `frontOf` co `bakeSequence`.
- S6. `setFormationCount` zeruje `loadedFormationId` (zapis pod starą nazwą → „Nadpisz" z potwierdzeniem, nie ciche „Aktualizuj").
- S7. Niezapisana Sekwencja w ostrzeżeniu `beforeunload` (tożsamość tablicy kroków względem ostatnio zapisanej).

**Scena**
- C1. W widoku Sekwencji: `onFlyerSelect` = noop, klik w tor przewija czas po torze wypieczonym, `activeFlyer` przycięty do liczby flyerów Sekwencji, `pathEditable={false}` — sama linia, bez uchwytów waypointów.
- C2. `FlightPath`: `getPoints(Math.min((n - 1) * SEGMENTS_PER_SPAN, 2000))`.
- C3. `dt` przy odtwarzaniu Figury (`sampleFlyer` i start zegara) **i** przy wyborze waypointu: `seekWaypoint(i, k)` dodaje `dt`; `TrackTimeline` dostaje `dt` (`start = waypoints[0].t + dt`), bez podwójnego `seek` w `selectTick`.
- C4. Pierścień obrotu: niewidzialna siatka chwytu (`torus 0.35 × 0.1`), `onPointerCancel`, `depthTest: false` / `renderOrder`; brak pierścienia przy kroku przypiętym i z `local`.

**Pasek i okruszki**
- P1. Tryb Sekwencji w `TrackBar`: `span = { duration: baked.duration, starts: baked.starts }` — oś całości ze znacznikami kroków, odtwarzanie i przewijanie, zakładki Toru schowane, nagłówek „Sekwencja · krok k/n · t / T".
- P2. Okruszki: `.scene-wrap { position: relative }`; na telefonie `left: 54px` (obok hamburgera); długa etykieta z wielokropkiem; okruszek „Figura" w widoku Sekwencji; „w lustrze" przy kroku odbitym. Style w `src/styles/tokens.css`.

**Panel**
- E1. `SequenceEditor`: numery kroków; zaznaczenie `btn--on` idzie za krokiem przy ↑↓×; klik w krok = zaznacz (+ przewiń), „✎ Otwórz" / dwuklik = wejdź; ↑ wyłączone na pierwszym, ↓ na ostatnim; ostrzeżenia grupowane po (krok, rodzaj) z listą flyerów, `shifted` jako informacja (bez `btn--warn`), klik = zaznacz krok + przewiń do `at`; „Przez środek" wyłączone, gdy `throughCenter` = `null`; pole „Obrót kroku (°)" z opisem znaku.
- E2. Zapis Sekwencji jak `SavedTracks`: `saveMode(name, mine, sequence.id)`, Zapisz / Aktualizuj / Nadpisz + `confirm`; `onOpen` ustawia nazwę i dyscypliny z rekordu, „Nowa" je czyści; `saving` blokuje przycisk; błąd do banera.
- E3. `SavedFormations`: kod, grupa, dyscypliny, filtr grupy **i** filtr liczby flyerów (domyślnie wszystkie), `{count}-way` w wierszu, „Kopiuj" dla cudzych, × tylko dla własnych; `hit` w `SavedFormations`, `SavedTracks`, `SavePose` z filtrem `mine !== false`.
- E4. Akcja „Za liderem" (spec, ustalenie 12) + ostrzeżenie „P#N nie leci torem lidera", gdy ten sam Tor, różne `dt` i różne przesunięcie.
- E5. `useLibrary.saveFormation(args)` przekazuje obiekt w całości (nie gubi `group/code/disciplines`); `listDisciplines` i `listSequences` ładowane osobno od rdzenia biblioteki (awaria nowego endpointu nie kasuje katalogu); settery `setCustom`/`setTracks`/`setFormations`/`setSequences`; `saveTrack` odświeża nietknięte kopie tego samego Toru u innych flyerów.
- E6. 409 z serwera jako baner: Figura w Sekwencjach (nazwy własnych, liczba cudzych), Pozycja w lokalnych wersjach, Tor w Figurach, „Masz już kopię".

**Z makiety (spec, ustalenia 13–19, 2026-09-24)**
- M1. Pola zaznaczonego kroku w `TrackBar` (tryb Sekwencji), nie w `SequenceEditor` — E1 dotyczy listy i ostrzeżeń, pola kroku idą do paska.
- M2. Telefon: zaznaczenie kroku zamyka szufladę panelu.
- M3. Otwarty krok: przełącznik flyera w okruszkach + klik we flyera w scenie (poza widokiem Sekwencji, gdzie C1 zostaje).
- M4. `repeatWithMirror(steps, groupOf, frontOf)` odbija `local` w rundzie 2 (jak `applyToRepeats`); „×3" wyłączone, gdy Sekwencja ma krok w lustrze.
- M5. Liczba flyerów nowej Sekwencji z pierwszej dodanej Figury.

**Testy A2**
- T1. e2e `sequence.spec.js`: dwie Figury przez API; doklejony krok → informacja „przesunięty o 1,00 m"; 📍 → „luka 1,00 m"; zapis na listę; odtworzenie całości; `page.on('pageerror')` pusty; lokatory zawężone (`getByRole('list', { name: 'Kroki sekwencji' })`, `exact`).
- T2. e2e Review Focus 2: „✎ Otwórz" → przesunięcie waypointu → powrót → Tor w bibliotece (`GET /api/clips/<slug>/`) bez zmian, krok ma „✎ zmieniony tutaj".
- T3. e2e metadane Figury (kod, grupa, dyscyplina, `dt`) wracają po przeładowaniu.
- T4. Ręczne QA na danych testowych z helpera e2e (otwarte Tory, start ≠ koniec; Figura 2-way za liderem): Sekwencja 2-way w edytorze 1-way i klik w P#2 (także ze „Śledź"); usunięcie kroku przy otwartym kroku; Ctrl+Z przez wejście w krok; telefon 400 px: okruszki, pierścień palcem.

---

# B — zapis `orientation` (po A1; niezależne od A2)

### Task 12: Orientacja zamiast kategorii przy zapisie — wymagania

- `SavePose`: przełącznik po `ORIENTATIONS` z etykietami (Belly, Back, Head up, Head down, Side, Door); `poseToJSON` i `store.js` wypisują `orientation`; pozycje w `src/poses/*/neutral.js` → `orientation`.
- Serwer: `PoseSerializer.Meta.extra_kwargs = {"category": {"required": False}}`; w `Pose.clean` kolumna i `data.category` dalej wypełniane wartością zgodną ze starą listą (`head-up → sit`, `side → belly`), żeby rollback do A1/A2 zapisał każdą pozę; `data.orientation` zapisywane.
- `import_poses.py`: `item.get("category", "")` + test importu zrzutu bez `category`.
- Migracja danych: `data.orientation` dla pozycji bez niego; **przed migracją** przejrzeć pozycje, których `category` nie pasuje do ciała (np. `hu-inface` z `category: belly`).
- Schemat: `orientation` wymagane, `category` opcjonalne.
- Testy API z `force_login`; linie ≤ 100 znaków (ruff).

---

## Etap C może ruszyć teraz

Pozycje, Tory i Figury 1-way da się nagrywać w obecnym UI, równolegle z A1/A2
(`docs/katalog-figur.md`, zasada: Tory Dynamic przy przesunięciu 0). Od puli
Intermediate D2W.

## Handoff

Po A1, A2 i B — wpisy do `docs/handoff.md`: co wdrożone, ograniczenia okna rollbacku,
progi do strojenia (`GAP_METERS`, `MIN_ARM`) i lustro na pierwszej nagranej Figurze S-1,
następny krok (etap C, potem etap B — pula i generator).
