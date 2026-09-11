# Kurs na torze, ułożenie w pozycji + poprawki z przeglądu — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Klatka toru niesie wyłącznie kurs (`heading`), ułożenie ciała należy do pozycji; do tego potwierdzone poprawki z przeglądu frontu i backendu.

**Architecture:** `świat = Ry(kurs) · Euler_XYZ(body pozycji)` — wzór starego trybu `fixed`. Kurs dziedziczy się po klatkach jak `poseId`. Generatory i przyciski wpisują kurs raz (odejmując przód pozycji), stare tory z regułą `facing` wypalają się w kurs przy wczytaniu. Przegląd 2026-09-11: 4 recenzentów (React, Django+bezpieczeństwo, ciche błędy, testy) + audyt nadmiaru.

**Tech Stack:** React 18 + Vite + three.js (r3f), Django 5 + DRF, JSON Schema z `scripts/gen-schema.mjs`.

**Spec:** `docs/superpowers/specs/2026-09-11-kurs-na-torze-ulozenie-w-pozycji-design.md`

## Global Constraints

- Identyfikatory po angielsku, komentarze po polsku.
- `schema/*.json` generowane — zmiana w `scripts/gen-schema.mjs`, potem `npm run schema`.
- Każda reguła w `scripts/verify-poses.mjs` ma kontrolę negatywną i jest sprawdzona mutacją.
- Front i API same-origin — bez `django-cors-headers`.
- Bramki przed każdym commitem: `cd server && .venv/bin/python manage.py test`, `npm run test:front`, `npm run verify`, `npm run build`.
- Kolejność Eulera dla `body` pozycji: `XYZ` (jak `rig.js`).

---

## Część A — kurs na torze

### Task 1: `headingAt` i rozkład kursu z przodem pozycji

**Files:** Modify `src/anim/orientation.js`; Test `src/anim/orientation.test.mjs`

**Interfaces — Produces:**
- `headingAt(clip, index) -> number` — kurs obowiązujący na klatce (własny albo z wcześniejszej), `0` przed pierwszym.
- `aimAtAxis(clip, { from, to, away, frontOf }) -> clip` — wpisuje `heading = cel − frontOf(clip, i)`.
- `alongPath(clip, { from, to, frontOf }) -> clip` — to samo z kierunkiem do następnej klatki.
- `frontOf(clip, i) -> stopnie` dostarcza wołający (z `poseOf` i `frontAngle`); domyślnie `() => 0`. Dzięki temu `orientation.js` zostaje bez three.js.
- `wrap(deg) -> deg` w zakresie [-180, 180).

- [ ] Step 1: testy (zastępują testy `bodyAt` i dotychczasowe rozkładu):

```js
test('kurs obowiazuje od swojej klatki w przod', () => {
  const clip = { keys: [{ t: 0, at }, { t: 1, at, heading: 90 }, { t: 2, at }] };
  assert.equal(headingAt(clip, 2), 90);
});
// Kontrola negatywna: dziedziczenie nie siega wstecz, przed pierwszym obowiazuje 0.
test('klatka przed pierwszym kursem ma zero', () => {
  assert.equal(headingAt({ keys: [{ t: 0, at }, { t: 1, at, heading: 90 }] }, 0), 0);
});
test('do srodka odejmuje przod pozycji', () => {
  const clip = { keys: [{ t: 0, at: { x: 0.8, y: 1.5, z: 0 } }] };
  assert.equal(aimAtAxis(clip, {}).keys[0].heading, -90);
  // Pozycja z przodem odwroconym o pol obrotu (back) potrzebuje kursu obroconego o 180.
  assert.equal(aimAtAxis(clip, { frontOf: () => 180 }).keys[0].heading, 90);
});
```
Przenieść na `heading`: pełne 360 na okrążeniu, do ściany = odwrotność, zakres nie rusza reszty, źródło nietknięte, wzdłuż toru +Z = 0, ostatnia klatka toru otwartego zostaje bez wpisu.

- [ ] Step 2: `npm run test:front` — FAIL.
- [ ] Step 3: implementacja:

```js
export function headingAt(clip, index) {
  for (let i = Math.min(index, clip.keys.length - 1); i >= 0; i -= 1) {
    if (Number.isFinite(clip.keys[i].heading)) return clip.keys[i].heading;
  }
  return 0;
}
function withHeading(clip, from, to, compute) {
  return { ...clip, keys: clip.keys.map((key, i) => {
    if (i < from || i > to) return key;
    const h = compute(key, i);
    return h === null ? key : { ...key, heading: wrap(h) };
  }) };
}
export function aimAtAxis(clip, { from = 0, to = clip.keys.length - 1, away = false, frontOf = () => 0 } = {}) {
  return withHeading(clip, from, to, (key, i) => {
    const { x, z } = key.at;
    if (Math.hypot(x, z) < 1e-6) return null;
    return Math.atan2(-x, -z) * DEG + (away ? 180 : 0) - frontOf(clip, i);
  });
}
export function alongPath(clip, { from = 0, to = clip.keys.length - 1, frontOf = () => 0 } = {}) {
  return withHeading(clip, from, to, (key, i) => {
    const next = clip.keys[i + 1] ?? (clip.closed ? clip.keys[0] : null);
    if (!next) return null;
    const dx = next.at.x - key.at.x;
    const dz = next.at.z - key.at.z;
    if (Math.hypot(dx, dz) < 1e-6) return null;
    return Math.atan2(dx, dz) * DEG - frontOf(clip, i);
  });
}
```
`bodyAt` zostaje do Taska 5 (używa go jeszcze `clip.js`).

- [ ] Step 4: `npm run test:front` — PASS. Step 5: commit „Kurs klatki dziedziczy sie jak poseId, rozklad odejmuje przod pozycji".

### Task 2: przełączenie modelu — rysowanie, zacisk, wzorce, wstawianie, nadanie pozycji, wypalanie

Jedno zadanie, bo każda połowa osobno zostawia bramki na czerwono (reguły mierzą rysowanie, rysowanie czyta dane, dane wpisują wzorce i wypalanie).

**Files:** `src/anim/clip.js`, `src/anim/patterns.js`, `src/App.jsx`, `src/ui/ControlPanel.jsx`, `src/data/repo.js`, `src/data/repo.test.mjs`, `scripts/verify-poses.mjs`

**Interfaces — Consumes:** Task 1. **Produces:** `frontDeg(pose) -> stopnie` (eksport z `clip.js`, `0` gdy `frontAngle` nie ma kierunku), `setKeyHeading(clip, index, value) -> clip`, `setKeyPoseTurned(clip, index, poseId, poseOf) -> clip` (wersja kursowa), `isLegacy(clip) -> bool`, `bakeOrientation(clip, poseOf) -> clip` (wersja kursowa).

- [ ] Step 1: reguły w weryfikatorze (przepisać istniejące z `body` na `heading`):
  - 28b: tor `fixed` z `heading: 0` → `heading: 180` obraca oś ciała > 150°; kontrola: bez `heading` stoi (< 1°).
  - 28c: kurs z klatki rysuje się jak kurs w starym `fixed` — `sampleClip` vs `sampleClipOld` z tym samym `heading` h ∈ {0, 40, 130, -75} dla każdej z czterech pozycji, < 0,01°; kontrola: inny kurs daje > 50°.
  - carving/turn: `carried360` na `headingAt`; Eagle: klatki nie niosą `body`, kurs tylko na klatce 0; linia: żadna klatka nie niesie `heading`.
  - „Głową do osi" we wszystkich kategoriach: `carve({ pose })` dla każdej z POSES, oś ciała celuje w oś (< 0,02); kontrola: `aimAtAxis` bez `frontOf` chybia dla back (> 0,5).
  - back na carvingu: `inherited` z kursem tylko na klatce 0; reguły twarzy, celu i przypięcia bez zmian.
  - zacisk: `clampTwin` na `heading` zamiast `body.yaw`.
  - wstawianie: `weaveCarriesFacing` → wstawione klatki NIE niosą `facing`; nowe: Eagle wstawiony w carving niesie swój kurs na pierwszej wstawionej klatce, a pierwsza klatka gospodarza za wstawką zachowuje swój kurs (kontrola: bez przypięcia ją traci — mutacja).
  - nowe tory bez reguły: `emptyClip().facing === 'fixed'`, każdy `PATTERNS[].make(options)` ma `facing === 'fixed'`; kontrola: tor z `inface` → `isLegacy === true`.
  - wypalanie: stary `inface` → kurs zgodny z `sampleClipOld` na klatkach i między (< 0,01°); po wypaleniu `facing === 'fixed'` i brak `facing` na klatkach; kontrola: drugie wypalenie zwraca ten sam obiekt.
- [ ] Step 2: `npm run verify` — FAIL na nowych/przepisanych.
- [ ] Step 3: `clip.js`:
  - `defineClip`: domyślne `facing: 'fixed'` (każdy zapisany tor niesie `facing` jawnie — `clipToJSON` — więc dane w bazie się nie zmieniają).
  - `sampleClip` (orientacja):
    ```js
    const changes = poseB && poseA !== poseB;
    const shift = changes ? frontDeg(poseA) - frontDeg(poseB) : 0;
    const hA = headingAt(clip, i);
    const hEnd = headingAt(clip, iNext) - shift;
    heading = hA + (shortestArc(hA, hEnd) - hA) * frac;
    _euler.set(deg(poseA.body.pitch), deg(poseA.body.yaw), deg(poseA.body.roll));
    orientation.setFromEuler(_euler).premultiply(_spin.setFromAxisAngle(_up, deg(heading)));
    if (changes) {
      blend = frac * frac * (3 - 2 * frac);
      orientation.multiply(_turnPart.identity().slerp(poseTurn(poseA, poseB, _turn), blend));
      blended = blendPoses(poseA, poseB, blend);
    }
    ```
    Tor na przęśle jedzie z orientacją pozycji A, więc koniec przęsła cofamy o przesunięcie przodu: `Ry(hB − Δ)·E(A)·T = Ry(hB)·E(B)` — dokładnie zapisana klatka.
  - `poseTurn` i `frontDeg` na `Euler_XYZ`; usunąć `quatFromBody`, `_bodyEuler`, `bodyFromQuat`, `setKeyBody`.
  - `outwardAngle`: `azimuth - headingAt(clip, index)`.
  - `insertPattern`: nie kopiuje `facing`; jeśli wzorzec niesie jakikolwiek `heading`, pierwsza wstawiona klatka dostaje `headingAt(made, 1)`, dalsze swój własny, a pierwsza klatka gospodarza za wstawką (bez własnego) — `headingAt(clip, index + 1)` sprzed wstawienia.
  - `setKeyPoseTurned`: na klatce zmiany i klatkach zasięgu z własnym kursem `heading = wrap(headingAt(clip, i) + frontDeg(from) − frontDeg(to))`; klatka za zasięgiem bez własnego kursu dostaje `headingAt(clip, end)` sprzed zmiany.
  - `isLegacy(clip)` = `facing` ∈ {inface, outface, tangent} na torze lub na klatce. `bakeOrientation`: tor nie-stary zwraca bez zmian (oprócz asekuracji niżej); stary — każda klatka z pozycją dostaje `heading = headingFor(clip, key, key.at, key.t, pose)`, `facing` znika z klatek, tor dostaje `facing: 'fixed'`. Asekuracja: klatka z `body.yaw` bez `heading` → `heading = body.yaw`, `body` usunięte.
  - `setKeyHeading(clip, index, value)`: `{ ...k, heading: value }` na klatce `index`.
- [ ] Step 4: `patterns.js`: carve → `aimAtAxis(built, { away: facing === 'outface', frontOf: () => frontDeg(pose) })` (tangent → `alongPath`), bez zasiewu pitchu; Eagle → `heading: wrap(kurs płaszczyzny − frontDeg(pose))` na klatce 0; Turn → `heading` co krok; żadne `defineClip` wzorca nie dostaje `facing` (parametr zostaje dla `radiusForFacing`).
- [ ] Step 5: `App.jsx`: `frontOf = (c, i) => frontDeg(poseOf(c, i) ?? pose)`; przyciski rozkładu z `frontOf`; `changeKeyHeading` → `setKeyHeading(c, selectedKey, value)`; propsy `keyHeading`/`keyHeadingOwn`; zapis toru bez `body` (`repo.js` bez parametru `body`, dwa testy stempla orientacji usunięte).
- [ ] Step 6: `ControlPanel.jsx`: zamiast trzech suwaków jeden `Row` na `{ path: 'heading', label: 'Kurs w tunelu', min: -180, max: 180 }` z `pose={{ heading: keyHeading }}`.
- [ ] Step 7: bramki — PASS; mutacje: `hEnd` bez `shift`, `insertPattern` bez przypięcia, carve bez `frontOf`. Commit „Tor niesie kurs, pozycja ulozenie".

### Task 3: schemat bez `body` na klatce

**Files:** `scripts/gen-schema.mjs`, `schema/`, `server/library/tests/test_validate.py`

- [ ] Step 1: test `test_klatka_przyjmuje_orientacje_ciala` zamienić na: klatka z `heading` przyjęta, klatka z `body` → `ValidationError`.
- [ ] Step 2: FAIL. Step 3: usunąć blok `body` z właściwości klatki w generatorze, `npm run schema`. Step 4: bramki PASS. Commit.

### Task 4: panel — „Ciało" wraca do pozycji, miednica znika

**Files:** `src/poses/tunable.js`, `src/scene/handles.js`, `scripts/verify-poses.mjs`

- [ ] Step 1: reguły: pierwsza sekcja `TUNABLE_GROUPS` to „Ciało" z dokładnie `body.pitch/yaw/roll`, każda ±180; w `TUNABLE` brak kontrolek `pelvis`; w `HANDLES` brak `pelvis`. Kontrola: sekcja „Ciało" nie jest pusta i nie zawiera stawów.
- [ ] Step 2: FAIL. Step 3: `SECTIONS = [['Ciało', ['body']], ['Tors i głowa', …], …]` z `group === 'body' ? BODY_TUNABLE : anglesOf(group)`; usunąć wpisy `pelvis.*` z `META`; usunąć `['pelvis', 'spineA']` i `MODEL_ONLY_HANDLES` z `handles.js` (wraz z użyciami). Step 4: PASS. Commit.

### Task 5: sprzątanie

**Files:** `src/anim/clip.js`, `src/anim/orientation.js`, `src/anim/orientation.test.mjs`

- [ ] Usunąć `orientationAt`, `frameQuats`, `carryAlong`, `_frameQuats`, `FRAME_SEGMENTS` i ich scratche (wypalanie liczy tylko `headingFor`), `bodyAt` z testami; `shortestArc` liczy deltę przez `wrap`. Bramki, commit.

### Task 6: realny tor

- [ ] Skrypt w scratchpadzie: `farword-backword` z bazy, stary kod (`clip.PRZED.mjs`) vs wypalony nowy, 601 próbek, oczekiwane 0°.

---

## Część B — poprawki z przeglądu

### Task 7: backend

**Files:** `server/config/wsgi.py`, `server/config/asgi.py`, `server/config/urls.py`, `server/accounts/views.py`, `server/library/admin.py`, `server/library/management/commands/import_poses.py`, testy w `server/*/tests/`.

- [ ] Testy: PATCH cudzej pozycji i cudzego toru → 403 i dane bez zmian; anonim nie zapisze toru; obcy nie usunie toru; 11. nieudane logowanie z tego samego IP → 429 (pierwsze 10 → 200 z błędem formularza); poprawne logowanie zeruje licznik; `import_poses --author nieistniejacy` → `CommandError`.
- [ ] `wsgi.py`/`asgi.py`: `os.environ.setdefault("DEBUG", "0")` przed ustawieniami — wejście produkcyjne domyślnie bez DEBUG, więc strażnik `SECRET_KEY` odpala; `manage.py` (dev, testy) bez zmian.
- [ ] `ThrottledLoginView(LoginView)` w `accounts/views.py`: licznik nieudanych prób w cache per IP, 10 na 15 minut, potem 429; udane logowanie zeruje. `ponytail:` LocMemCache jest per proces — przy wielu workerach limit mnoży się przez ich liczbę; wspólny cache, gdy to zacznie mieć znaczenie.
- [ ] `admin.py`: `list_select_related = ("author",)`. `import_poses`: `User.DoesNotExist` → `CommandError`.

### Task 8: ciche błędy na froncie

**Files:** `src/data/repo.js`, `src/App.jsx`, `src/ui/ControlPanel.jsx`, `src/ui/PoseTuner.jsx`, `src/scene/Flyer.jsx`

- [ ] `listPoses`/`listClips`: odrzucony rekord → `console.error` z id i błędem (zamiast cichego zniknięcia).
- [ ] `Flyer.jsx`: `useFrame` bez pozy (`!flight.pose`) wychodzi przed `windIdle`/retargetem — zostaje ostatnia klatka zamiast wyjątku zabijającego pętlę renderowania.
- [ ] Usuwanie pozycji i toru: `try/catch`; błąd inny niż 409 → komunikat w banerze.
- [ ] `SavePose.save`: `async` + `try/catch` jak w `SavedTracks`.
- [ ] `App.jsx`: catch ładowania katalogu robi `console.error(err)` przed `onAuthProblem`.
- [ ] Schowek (`PoseTuner` i eksport w `ControlPanel`): przy błędzie napis „Nie skopiowano — w konsoli" zamiast „Skopiowane".
- [ ] `isRetryable`: błąd spoza `ApiError` → `console.error` przed potraktowaniem jako ponawialny.

### Task 9: React

- [ ] Ostrzeżenie przed zamknięciem karty: „nietknięty" = `clip === initialClip.current` (referencja stanu startowego), a nie liczba klatek.
- [ ] `FlightPath.jsx`: `useEffect(() => () => onGestureEnd?.(), [onGestureEnd])`, jak w `PoseHandles`.
- [ ] `<SavePose key={pose.id} …>` zamiast efektu synchronizującego stan z propsów.
- [ ] `Chamber` w `React.memo`.
- [ ] `retarget.js` `applyPoseToBones`: bufory (`targets`, kwaterniony) per `bones` w `WeakMap`, bez alokacji co klatkę.
- [ ] Dostępność: osobne `aria-label` na suwaku i polu liczbowym w `Row`; `aria-label` z nazwą na krzyżykach usuwania pozycji i toru.

### Task 10: luki w testach

- [ ] `src/anim/clip.test.mjs`: `removeKey` (pętla 4 → 3 zostaje pętlą, 3 → 2 przestaje, 1 klatka bez zmian; kontrola: 5 → 4 zostaje pętlą); `insertPattern` z kotwicą poza komorą zwraca tor bez zmian.
- [ ] `repo.test.mjs`: `retryPendingClip` (sukces czyści kopię, porażka ją zostawia); `removeTrack` (tor znika z listy).
- [ ] `scripts/dump-poses.test.mjs`: asercja na wartości z literału pozycji (`pitch: 90`), nie z wyniku `poseToJSON`.

## Czego nie robimy (z przeglądu)

- `windIdle` alokujący co klatkę — większa przebudowa, pewność średnia; osobno.
- `maxItems` dla klatek toru — decyzja produktowa.
- Pełny skan torów przy kasowaniu pozycji — świadomy dług (`ponytail:` w kodzie).
- `update_fields` w serializerach — kolizja mało realna przy jednym właścicielu rekordu.
- Testy `useHistory` — wymagają wydzielenia predykatu albo harnessu React; osobno.

## Zakończenie

Po wszystkich zadaniach: bramki, merge `dziedziczenie-pozycji` → `main`, bramki na wyniku merge, push `main` (polecenie użytkownika: „po poprawkach dograj wszystko do main i zakończ na dziś").
