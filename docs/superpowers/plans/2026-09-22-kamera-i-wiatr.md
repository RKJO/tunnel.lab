# Pasek Kamera + wiatr v2 + bezwładność — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (A) przenieść całą zawartość foldu „Widok" (bez suwaka wiatru) z panelu bocznego do wąskiej, ZAWSZE widocznej listwy „Kamera" doczepionej do górnej krawędzi paska toru; (B) wiatr v2 — dwa globalne suwaki Nawiew/Turbulencja, trzepot luźnych kończyn (nadgarstki/kostki/głowa), porywy, desynchronizacja formacji, czas drgań podążający za playerem (pauza = stopklatka, tempo skaluje drgania); (C) suwak Bezwładność — sprężynowo-tłumiony podążacz 2. rzędu za pozycją z toru, wynoszący flyera SZEROKO na zakrętach.

**Architecture:** Nowy `src/ui/CameraStrip.jsx` renderowany w `TrackBar` jako bezpośrednie dziecko `.trackbar`, między `.trackbar__head` a `.trackbar__body` — przeżywa minimalizację (`.trackbar--min` chowa tylko `__body`), więc kamera jest osiągalna zawsze. Dostaje zgrupowany props `cameraProps` (dzisiejszy `viewProps` minus wiatr). Skalar `wind` w `App.jsx` staje się obiektem `windState = { nawiew, turbulencja, bezwladnosc }` w jednym `useState`, POZA historią undo (jak dziś); suwaki lądują w nowym `src/ui/WindSection.jsx` pod PoseTunerem w zakładce „Pozycja ciała" (wiatr jest globalny, nie per poza). `src/scene/windIdle.js` ewoluuje w miejscu: wolna warstwa = dzisiejsze 6 sinusów × nawiew × obwiednia porywów; szybka warstwa (trzepot wrist/ankle/head — grupy JUŻ istnieją w schemacie stawów, zero zmian w rigu) × nawiew × turbulencja; desync przez przesunięcie czasu o `seed·7.31 s`. Zegar drgań bez nowego stanu: `tw = windFollowsTrack ? player.time.current : clock.elapsedTime` — `player.time` to ref, który już zamarza na pauzie i skaluje się z tempem. Bezwładność to czysty moduł `src/anim/inertia.js` (sprężyna 2. rzędu z pędem — filtr 1. rzędu ścinałby zakręty DO ŚRODKA, a ma wynosić NA ZEWNĄTRZ), stan per flyer w `useRef` w `Flyer.jsx`, aplikowany na `flight.at` PRZED offsetem drgań; orientacja bez opóźnienia, kamera follow śledzi pozycję autorską.

**Tech Stack:** React 18, @react-three/fiber + @react-three/drei, Vite; testy czystej logiki przez `node --test` (`npm run test:front`, NIE Vitest); e2e Playwright (`e2e/studio.spec.js`); `npm run verify` (scripts/verify-poses.mjs) musi przechodzić.

## Ustalenia z właścicielem (sesja 2026-09-22, 2 rundy pytań)

1. Nazwa listwy: **Kamera**. Umiejscowienie: cienka listwa nad paskiem toru, widoczna ZAWSZE — także przy zwiniętym pasku.
2. Zawartość: cały fold „Widok" bez suwaka wiatru (presety, sędziowskie, Linie/Szyba/Uchwyty/Tor, Śledź); fold znika z panelu bocznego.
3. Nazwy przycisków: krótkie etykiety + stan `btn--on` zamiast par „Pokaż/Ukryj". Presety **Swobodna / Przód / Bok / Góra** (rodzaj zgodny z „Kamera"), sędziowskie **Sideline / Centreline** (terminy FAI, bez zmian).
4. Sterowanie wiatrem: zakładka „Pozycja ciała", suwaki **Nawiew + Turbulencja + Bezwładność** (bezwładność — notatka właściciela: wynoszenie na zakrętach jako dodatkowy suwak).
5. Realizm: drganie zależne od pozycji ciała (powierzchnia wystawiona na strugę od dołu; luźne końcówki trzepoczą mocniej), **desync flyerów**, **drganie skaluje się z tempem playera**, **pauza zatrzymuje drganie**; bez wczytanego toru model dalej „żyje" na zegarze ściennym. `FlyerProxy` zostaje bez wiatru.

## Global Constraints

- Komentarze po polsku, wyjaśniające WHY (wzorzec: `ControlPanel.jsx` / `windIdle.js`).
- Po każdym zadaniu `npm run build && npm run lint` zielone; commit per zadanie.
- Testy jednostkowe TYLKO dla czystych modułów (`windIdle.js`, `inertia.js`) — komponenty React bez testów jednostkowych (konwencja repo).
- `windState` poza `useHistory`; zero zmian w kształcie stanu edycji.
- Reguła uchwytów zostaje: `still = !player.playing && windState.nawiew === 0` (`Scene.jsx`).
- `.trackbar` ma USTALONĄ wysokość — podnoszenie podłogi 455 px wyłącznie procedurą z `docs/handoff.md` (zmierzyć `scrollHeight`, podnieść podłogę, nie ruszać asercji testu).
- Kotwice modelu: `nawiew=0` ⇒ identity (ta sama referencja pozy) niezależnie od turbulencji — warunek strojenia kątów; `turbulencja=0` ⇒ dokładnie dzisiejszy model przeskalowany nawiewem; `bezwladnosc=0` ⇒ bajpas, bit-w-bit dzisiejsze zachowanie.
- `OrbitControls` zostaje `makeDefault` (`FlightPath.jsx` i `PoseHandles.jsx` czytają `useThree(s => s.controls)`).

## Decyzje projektowe

- **DOM listwy:** `.trackbar__camera` (flex, `flex-wrap`, gap 8px) → `span.trackbar__camera-name` „Kamera" · `div.trackbar__camera-views` (`role="group"`, presety + warunkowo sędziowskie) · `div.trackbar__camera-toggles` (`role="group"`, `margin-left:auto`). Reflow, nie rezerwacja miejsca dla przycisków sędziowskich: pojawiają się inline za presetami (feedback kliknięcia „Linie"), a przełączniki są zakotwiczone do prawej, więc nie skaczą. `title` przeniesione verbatim ze starego foldu; „Śledź" `disabled` gdy `view !== 'free'`.
- **Wysokości:** desktop — podłoga 455 px rośnie do zmierzonej wartości; telefon 400 px — listwa zawija się do ≤2 rzędów, budżet e2e zwiniętego paska rośnie z 80 px do zmierzonej wartości ŚWIADOMIE (sens zmiany: kamera dostępna zawsze, a na telefonie panel siedzi za hamburgerem, więc tam ta zmiana znaczy najwięcej).
- **Model v2 (formuły):** desync `t = time + seed·7.31` (niewspółmierne z okresami F); obwiednia porywów `env = 1 + 0.6·turb·wave(t,0.11,seed·0.17)·wave(t,0.047)`; wolna warstwa × `A = nawiew·env`; szybka × `AF = nawiew·turb·env` na `FF = [2.3, 3.1, 3.7, 4.3]` Hz; nowe wpisy `jitterSide`: `wrist.bend/deviate`, `ankle.point/roll`, grupa `head.pitch/turn/tilt` (niesided; szyja+głowa dzielą się przez `weight` w JOINT_TREE); nowe klucze `PROFILE` (stopnie, strojone okiem): belly `{wristJit:6, ankleJit:4, headJit:2}`, back `{6,5,2.5}`, sit `{5,7,3}` (nogi w strudze), head-down `{7,6,3.5}` (ręce przy siatce, najszybsze powietrze), door `{1,0.5,0.5}`; `dynamic` dalej spada na belly. Szybki bob offsetu `wave(t,FF[1],0.53)·0.012·AF`. Ekspozycja na strugę zostaje STATYCZNA per kategoria — kategoria już koduje klasę orientacji, dynamiczna ekspozycja z kwaternionu złamałaby czystą funkcję za marginalny zysk.
- **Bezwładność:** `src/anim/inertia.js` — `springParams(s)` → null przy s≤0, inaczej `{ omega: 14−9s, zeta: 1.0−0.45s }` (s=1: ω=5 rad/s, ζ=0.55 — przestrzelenie ~13% korekty, wynoszenie szeroko); `inertiaStep(state, target, dt, strength)` semi-implicit Euler, substep 1/120 s, dt przycięte do 0.25 s, `a = ω²(target−pos) − 2ζω·vel`; `SNAP_DISTANCE = 0.6 m` = teleport; `snapInertia(state, target)` primuje stan. Snap gdy: nieprimowany, skok > SNAP_DISTANCE, player nie gra, s≤0.
- **Strażnik offline:** `windIdleExtremes` w `verify-poses.mjs` woła nową sygnaturę z najgorszym `{nawiew:2, turbulencja:1}`, krok próbkowania 1/12 → **1/24 s** (Nyquist dla 4.3 Hz); asercje bez zmian (`maxRadius < CHAMBER.radius`, `minY > 0`). Bezwładność bez gwardii offline — podąża za pozycjami autorskimi już przyciętymi, przestrzelenie ograniczone matematycznie; granicę przybija test jednostkowy.
- **Zegar:** `Scene` liczy `windFollowsTrack = flyers.some(f => clipDuration(f.clip) > 0)` GLOBALNIE — stopklatka mrozi całą formację razem. Jedyna nieciągłość: dodanie drugiego waypointu przełącza zegar (jednorazowy przeskok fazy przy akcji edycyjnej — akceptowalne).

---

### Task 0: Plan w repo

**Files:** Create: `docs/superpowers/plans/2026-09-22-kamera-i-wiatr.md` (ten plik).

- [ ] Commit.

### Task 1: CameraStrip — pasek „Kamera", fold „Widok" kurczy się do „Wiatr"

**Files:** Create: `src/ui/CameraStrip.jsx`. Modify: `src/ui/TrackBar.jsx`, `src/ui/ControlPanel.jsx`, `src/App.jsx`, `src/scene/CameraRig.jsx` (label 'Swobodny'→'Swobodna'), `src/styles/tokens.css`, `e2e/studio.spec.js`.

- [ ] `CameraStrip.jsx` wg decyzji projektowych (importuje `VIEWS`/`JUDGE_VIEWS` z `../scene/CameraRig.jsx`).
- [ ] `TrackBar.jsx`: props `cameraProps`, `<CameraStrip {...cameraProps} />` między `__head` a `__body` (komentarz WHY: dziecko `.trackbar`, nie `__body` — ma przeżyć `--min`).
- [ ] `App.jsx`: `viewProps` → `cameraProps` bez wiatru, idzie do `TrackBar`; `ControlPanel` dostaje tymczasowo `wind`/`onWindChange` wprost.
- [ ] `ControlPanel.jsx`: fold „Widok" → fold „Wiatr" (sam suwak + notka); destrukturyzacja odchudzona.
- [ ] CSS `.trackbar__camera*`; zmierzone podłogi wysokości (procedura handoff).
- [ ] E2e: budżet telefonu z komentarzem-uzasadnieniem; asercja `.trackbar__camera` widoczny przy `--min`; klik „Linie" → „Sideline"/„Centreline" widoczne; fold „Widok" nie istnieje.
- [ ] `npm run build && npm run lint && npm run test:front && npx playwright test`; commit.

### Task 2: windState — skalar staje się obiektem, suwaki w zakładce „Pozycja ciała"

**Files:** Create: `src/ui/WindSection.jsx`, `src/scene/windIdle.test.mjs`. Modify: `src/App.jsx`, `src/ui/TrackBar.jsx`, `src/ui/ControlPanel.jsx`, `src/scene/Scene.jsx`, `src/scene/Flyer.jsx`, `src/scene/windIdle.js` (sama sygnatura), `scripts/verify-poses.mjs` (call site), `src/styles/tokens.css`.

- [ ] Testy first: nowa sygnatura `windIdle(pose, t, {nawiew, turbulencja}, seed)`; `nawiew=0` → identity (ta sama referencja, offset `[0,0,0]`) niezależnie od turbulencji; determinizm; `{nawiew:n, turbulencja:0}` ≡ dawne `amount=n`.
- [ ] `windIdle.js` przyjmuje obiekt (turbulencja/seed przewleczone, jeszcze nieużyte).
- [ ] `App.jsx`: `windState` + `patchWind`; Scene i TrackBar dostają obiekt; fold „Wiatr" znika z ControlPanel.
- [ ] `WindSection.jsx` POD `<PoseTuner>` w zakładce `cialo`: klasa `trackbar__wind` (NIE `panel__row` — lokator stopki e2e celuje w pierwszy `.panel__row` zakładki), suwaki Nawiew 0–2 (krok 0.05, %), Turbulencja 0–1, notka „wiatr jest globalny".
- [ ] `Scene.jsx`: `still = !player.playing && wind.nawiew === 0`; `Flyer.jsx`: warunek delty orientacji `wind.nawiew > 0`.
- [ ] `verify-poses.mjs`: call site; `npm run verify` zielone. Ponowny pomiar podłogi wysokości.
- [ ] build+lint+testy+e2e; commit.

### Task 3: Wiatr v2 — trzepot, porywy, profile, desync (TDD)

**Files:** Modify: `src/scene/windIdle.js`, `src/scene/windIdle.test.mjs`, `scripts/verify-poses.mjs` (krok 1/24 s), `src/scene/Scene.jsx` + `src/scene/Flyer.jsx` (props `seed={i}`).

- [ ] Testy first: (a) `turbulencja=0` zostawia wrist/ankle/head równe pozie rozwiązanej; (b) `turbulencja>0` je rusza; (c) różne `seed` przy tym samym `t` → różne wyniki; (d) komplet kluczy PROFILE w każdej kategorii (strażnik przed `undefined·x = NaN`); (e) 60 s × 24 Hz przy `{2,1}`: amplitudy trzepotu w granicach zakresów `tunable`; (f) max odchyłka przy `turbulencja=1` > max przy `0` (obwiednia realnie działa).
- [ ] Implementacja formuł z decyzji projektowych; disclaimer nagłówkowy zaktualizowany, filozofia bez zmian.
- [ ] `seed={i}` z `Scene` do `Flyer` → `windIdle(..., seed)`.
- [ ] `verify-poses.mjs` krok 1/24 s z komentarzem (Nyquist); jak ekstremum pęknie — przyciąć profile trzepotu, nie asercję.
- [ ] QA w przeglądarce: belly vs head-down różnią się charakterem; formacja 4 bez lockstepu; turbulencja zmienia nerwowość, nie skalę dryfu.
- [ ] build+lint+testy; commit.

### Task 4: Zegar drgań podąża za playerem

**Files:** Modify: `src/scene/Scene.jsx`, `src/scene/Flyer.jsx`.

- [ ] `Scene.jsx`: `windFollowsTrack` (globalnie, komentarz WHY); `player` + `windFollowsTrack` do Flyera.
- [ ] `Flyer.jsx`: `const tw = windFollowsTrack ? player.time.current : state.clock.elapsedTime;` (komentarz WHY: pauza=stopklatka, tempo skaluje, scrub deterministyczny, edytor poz żyje; ref = zero re-renderów).
- [ ] QA: pauza przy nawiewie = pełna stopklatka; tempo 0.25× spowalnia drgania; jeden waypoint + nawiew = model żyje.
- [ ] build+lint+testy+e2e; commit.

### Task 5: `inertia.js` — czysty moduł sprężyny (TDD)

**Files:** Create: `src/anim/inertia.js`, `src/anim/inertia.test.mjs`.

- [ ] Testy first: (a) `springParams(0)` → null; (b) zbieżność: stały cel, 3 s @ 1/60 → w ε=1 mm od celu; (c) przestrzelenie istnieje (>0) i ≤15% skoku 0.5 m przy s=1; (d) **test zakrętu**: cel po okręgu R=1 m, ω=1.5 rad/s — po ustaleniu średni promień podążacza > R (szeroko NA ZEWNĄTRZ; 1. rząd dałby < R); (e) `dt=0.25` stabilne (substepping); (f) skok > `SNAP_DISTANCE` → teleport, `vel=0`; (g) `snapInertia` primuje.
- [ ] Implementacja wg decyzji projektowych; komentarze WHY (czemu 2. rząd, czemu ζ<1, czemu substep).
- [ ] build+lint+`npm run test:front`; commit.

### Task 6: Bezwładność w scenie + suwak

**Files:** Modify: `src/scene/Flyer.jsx`, `src/ui/WindSection.jsx` (suwak Bezwładność 0–1), `src/styles/tokens.css` (ew. korekta podłogi).

- [ ] `Flyer.jsx`: `useRef` stanu inercji; po `sample()`: gdy `wind.bezwladnosc > 0 && playing` → `inertiaStep`, inaczej `snapInertia` (scrub, stop, pętla-wrap przez SNAP_DISTANCE); pozycja rigu = stan inercji + offset drgań (komentarz WHY o kolejności inercja→drgania). Orientacja nietknięta.
- [ ] Suwak „Bezwładność" dołącza do `WindSection` (dopiero teraz — pojawia się, gdy działa).
- [ ] QA: Carving z 0 vs 1 — tor szerszy na łukach, bez gumowania po scrubie/pauzie/pętli; uchwyty przy stojącym modelu trafiają w sylwetkę.
- [ ] build+lint+testy+e2e; commit.

### Task 7: Dokumentacja

**Files:** Modify: `README.md` („Dwie warstwy ruchu" → trzy; diagram panelu bez WIDOK; diagram paska ze stripem; mapa plików), `docs/handoff.md` (wpis końca sesji: podłogi wysokości, kształt `windState`, zegar drgań, snap bezwładności).

- [ ] build+lint; commit + push.

## Verification

- **Jednostkowe** (`npm run test:front`): `windIdle.test.mjs` (identity/determinizm/slow-only/desync/profile-komplet/granice/obwiednia), `inertia.test.mjs` (bajpas/zbieżność/przestrzelenie/zakręt/stabilność/snap).
- **Offline**: `npm run verify` — ekstremum `{nawiew:2, turbulencja:1}` @ 24 Hz: `maxRadius < 2.1336`, `minY > 0`.
- **E2e**: zaktualizowane budżety wysokości (tabpanel + telefon, z uzasadnieniem), asercje widoczności stripa przy `--min` i Sideline/Centreline po „Linie", brak foldu „Widok"; istniejące testy zakładek/stopki/playera bez zmian logiki.
- **Ręczne QA**: minimalizacja paska → kamera dostępna, ujęcia płynne; telefon 400×850 start zwinięty, strip ≤2 rzędy; nawiew 0 → drag uchwytów działa; formacja 4 zdesynchronizowana; pauza = stopklatka, tempo skaluje drgania; bezwładność — łuki szersze, scrub bez gumowania; kategoria `dynamic` bez NaN.
