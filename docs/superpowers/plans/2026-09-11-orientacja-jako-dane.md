# Orientacja ciała jako dane toru — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Orientacja flyera przestaje być liczona przy renderowaniu z reguł `facing`, a staje się kątami zapisanymi w klatkach toru — widocznymi w suwakach, edytowalnymi i cofalnymi.

**Architecture:** Klatka toru dostaje `body: { pitch, yaw, roll }` — kąty względem tunelu, dziedziczone z poprzedniej klatki tak jak `poseId`. Przyciski `inface`/`outface`/`tangent` i generatory wzorców przestają być regułami renderowania i **wpisują** te kąty raz, w chwili użycia. Stare tory wypala `defineClip` przy wczytaniu.

**Tech Stack:** React 18 + Vite, three.js, Django 5 + DRF, JSON Schema generowany przez `scripts/gen-schema.mjs`.

**Spec:** `docs/superpowers/specs/2026-09-11-orientacja-jako-dane-design.md`

## Global Constraints

- Identyfikatory po angielsku, komentarze i docstringi po polsku, teksty widoczne dla użytkownika w Django jako angielskie msgid.
- `schema/*.json` są **generowane** — zmiana idzie do `scripts/gen-schema.mjs`, pliki odtwarza `npm run schema`. Nigdy ręcznie.
- Każda reguła w `scripts/verify-poses.mjs` dostaje **kontrolę negatywną**. Trzy razy 2026-09-11 okazało się, że reguła bez niej przechodzi, nie mierząc niczego.
- Front i API zostają same-origin — `django-cors-headers` nie wchodzi do projektu.
- Bramki przed każdym commitem: `cd server && .venv/bin/python manage.py test`, `npm run test:front`, `npm run verify`, `npm run build`.
- Uruchomienie lokalne: backend na **8001** (port 8000 zajmuje inny projekt), front `API_URL=http://localhost:8001 npm run dev` na 5174.

## Odstępstwo od specu: gdzie wykonuje się migracja

Spec mówi „migracja wypala obecny wygląd w kąty", ale nie rozstrzyga, gdzie się wykonuje. Wypalenie wymaga logiki orientacji z `src/anim/clip.js` — JavaScript. Przepisanie jej do migracji Django byłoby dublowaniem tej samej matematyki w dwóch językach, czyli dokładnie tą klasą błędu, którą ta zmiana usuwa.

Dlatego migracja jest **leniwa i po stronie klienta**: `defineClip` rozpoznaje tor w starym kształcie (ma `facing`, nie ma `body`), wypala kąty przy wczytaniu, a nowy kształt trafia do bazy przy najbliższym zapisie. Bez migracji Django.

Konsekwencja: `facing` **zostaje w schemacie** jako pole wejściowe zgodności wstecznej, którego nic już nie zapisuje. Usunięcie go ze schematu to osobna, późniejsza porządkowa zmiana — dopiero gdy w bazie nie będzie ani jednego toru w starym kształcie.

## Struktura plików

| plik | odpowiedzialność |
|---|---|
| `scripts/gen-schema.mjs` | kształt klatki w JSON Schema — dochodzi `body` |
| `src/anim/orientation.js` | **nowy**: rozstrzyganie orientacji klatki i rozkładanie kątów wzdłuż toru. Czyste funkcje, bez three.js w sygnaturach |
| `src/anim/clip.js` | próbkowanie toru — przestaje liczyć kurs z reguł, zaczyna czytać `body` klatki |
| `src/anim/patterns.js` | generatory wpisują kąty zamiast ustawiać `facing` |
| `src/ui/ControlPanel.jsx` | przyciski rozkładu kątów; rozdzielenie sekcji „orientacja w tunelu" i „miednica" |
| `src/poses/tunable.js` | sekcje panelu — `body` wychodzi z sekcji wspólnej z `pelvis` |
| `scripts/verify-poses.mjs` | reguły |

`src/anim/orientation.js` powstaje jako osobny plik, bo `clip.js` ma już ~830 linii i trzyma krzywą, próbkowanie, zacisk komory i edycję klatek naraz. Dokładanie do niego rozkładu kątów pogorszyłoby plik, w którym 2026-09-11 dwie próby poprawki okazały się błędne.

---

## Task 1: Schemat dopuszcza `body` na klatce

**Files:**
- Modify: `scripts/gen-schema.mjs:126-140`
- Regenerate: `schema/clip.schema.json`
- Test: `server/library/tests/test_validate.py`

**Interfaces:**
- Produces: klatka toru przyjmuje opcjonalne `body: { pitch, yaw, roll }`, wszystkie liczby

Bez tego kroku nic dalej nie zadziała: `schema/clip.schema.json:62` ma `additionalProperties: false`, więc nieznane pole `body` odrzuci i `defineClip` u klienta, i `validate_clip` na serwerze.

- [ ] **Step 1: Failujący test na serwerze**

W `server/library/tests/test_validate.py`, obok istniejącego `ValidateClipTest`:

```python
def test_klatka_przyjmuje_orientacje_ciala(self):
    data = {**CLIP_DATA, "keys": [
        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0},
         "body": {"pitch": 90, "yaw": -30, "roll": 0}}
    ]}
    validate_clip(data)  # nie rzuca

# Kontrola negatywna: additionalProperties nadal pilnuje reszty.
def test_nieznane_pole_klatki_nadal_odrzucone(self):
    data = {**CLIP_DATA, "keys": [
        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "skrzydlo": 1}
    ]}
    with self.assertRaises(ValidationError):
        validate_clip(data)
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `cd server && .venv/bin/python manage.py test library.tests.test_validate`
Expected: FAIL na pierwszym teście, komunikat o `body` jako niedozwolonym polu.

- [ ] **Step 3: Dopisać `body` do generatora**

W `scripts/gen-schema.mjs`, w obiekcie właściwości klatki (obok `facing` i `poseId`):

```js
// Orientacja ciała WZGLĘDEM TUNELU, w stopniach. Nie ma zakresu w schemacie:
// pełne ±180 pilnują suwaki, a tor zapisany skryptem ma prawo podać 540 i dostać
// ten sam obrót. Zakres w schemacie odrzucałby poprawne dane.
body: {
  type: 'object',
  additionalProperties: false,
  properties: {
    pitch: { type: 'number' },
    yaw: { type: 'number' },
    roll: { type: 'number' },
  },
},
```

- [ ] **Step 4: Odtworzyć schematy i uruchomić testy**

Run: `npm run schema && cd server && .venv/bin/python manage.py test library.tests.test_validate`
Expected: PASS oba testy. `git diff schema/` pokazuje wyłącznie dodane `body`.

- [ ] **Step 5: Commit**

```bash
git add scripts/gen-schema.mjs schema/ server/library/tests/test_validate.py
git commit -m "Klatka toru moze niesc orientacje ciala wzgledem tunelu"
```

---

## Task 2: `bodyAt` — orientacja obowiązująca na klatce

**Files:**
- Create: `src/anim/orientation.js`
- Test: `src/anim/orientation.test.mjs`

**Interfaces:**
- Produces: `bodyAt(clip, index) -> { pitch, yaw, roll } | null`

Ta sama reguła co przy `poseId` (`15bbc1f`): w danych zostają punkty zmiany, reszta dziedziczy.

- [ ] **Step 1: Failujący test**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyAt } from './orientation.js';

const clip = { keys: [
  { t: 0, at: { x: 0, y: 1, z: 0 } },
  { t: 1, at: { x: 0, y: 1, z: 0 }, body: { pitch: 90, yaw: 0, roll: 0 } },
  { t: 2, at: { x: 0, y: 1, z: 0 } },
  { t: 3, at: { x: 0, y: 1, z: 0 }, body: { pitch: -90, yaw: 0, roll: 0 } },
]};

test('orientacja obowiazuje od swojej klatki w przod', () => {
  assert.equal(bodyAt(clip, 2).pitch, 90);
  assert.equal(bodyAt(clip, 3).pitch, -90);
});

// Kontrola negatywna: dziedziczenie nie siega wstecz.
test('klatka przed pierwszym punktem zmiany nie ma orientacji', () => {
  assert.equal(bodyAt(clip, 0), null);
});
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run test:front`
Expected: FAIL, `Cannot find module './orientation.js'`.

- [ ] **Step 3: Implementacja**

```js
/**
 * Orientacja obowiązująca na klatce — własna albo odziedziczona z wcześniejszej.
 *
 * Ta sama reguła co przy `poseId`: wartość znaczy "OD tej klatki w przód", więc
 * w danych zostają wyłącznie punkty zmiany. Brak przed pierwszym punktem to brak
 * orientacji, a nie zaproszenie do sięgnięcia po cokolwiek — po takim zapasie tor
 * renderował się inaczej u autora niż u kursanta.
 */
export function bodyAt(clip, index) {
  for (let i = Math.min(index, clip.keys.length - 1); i >= 0; i -= 1) {
    if (clip.keys[i].body) return clip.keys[i].body;
  }
  return null;
}
```

- [ ] **Step 4: Uruchomić — musi przejść**

Run: `npm run test:front`

- [ ] **Step 5: Commit**

```bash
git add src/anim/orientation.js src/anim/orientation.test.mjs
git commit -m "bodyAt: orientacja obowiazuje od swojej klatki w przod"
```

---

## Task 3: Próbka toru czyta orientację z klatki

**Files:**
- Modify: `src/anim/clip.js` — `orientationAt` (~`:560`), `sampleClip` (~`:575`)
- Test: `scripts/verify-poses.mjs`

**Interfaces:**
- Consumes: `bodyAt(clip, index)` z Taska 2
- Produces: `sampleClip(...).orientation` liczone z `body` klatki, gdy klatka je ma

Krok celowo **nic nie zmienia wizualnie**: żaden tor nie ma jeszcze `body`, więc wszystko idzie starą ścieżką. Chodzi o wpięcie nowej drogi pod istniejącymi regułami.

- [ ] **Step 1: Reguła**

```js
const oriented = defineClip({
  id: 'orientowany',
  facing: 'fixed',
  keys: [
    { t: 0, at: { x: 0, y: FLIGHT_ALTITUDE, z: 0 }, body: { pitch: 90, yaw: 0, roll: 0 } },
    { t: 1, at: { x: 0.5, y: FLIGHT_ALTITUDE, z: 0 }, body: { pitch: -90, yaw: 0, roll: 0 } },
  ],
});
const axisOf = (t) => {
  const shot = sampleClip(oriented, t, POSES[0]);
  return localAxis(shot.pose).applyQuaternion(shot.orientation);
};
// Belly na starcie, back na końcu: oś ciała odwraca się o pół obrotu.
const bodyDrivesOrientation =
  THREE.MathUtils.radToDeg(axisOf(0).angleTo(axisOf(0.999))) > 150;

// Kontrola negatywna: ten sam tor BEZ `body` na klatkach stoi w miejscu.
const withoutBody = defineClip({ ...oriented, keys: oriented.keys.map(({ body: _b, ...k }) => k) });
const withoutBodyStaysPut = (() => {
  const a = sampleClip(withoutBody, 0, POSES[0]).orientation;
  const b = sampleClip(withoutBody, 0.999, POSES[0]).orientation;
  return THREE.MathUtils.radToDeg(a.angleTo(b)) < 1;
})();
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run verify`
Expected: FAIL na `bodyDrivesOrientation` — `body` klatki jest dziś ignorowane.

- [ ] **Step 3: Implementacja**

W `orientationAt`, przed dotychczasową ścieżką:

```js
// Orientacja zapisana w klatce jest MOCNIEJSZA niż cokolwiek liczonego z reguł.
// Kąty są względem tunelu, więc idą wprost do Eulera — bez kursu, bez ramy.
const carried = bodyAt(clip, index);
if (carried) {
  _euler.set(deg(carried.pitch), deg(carried.yaw), deg(carried.roll));
  return out.setFromEuler(_euler);
}
```

`orientationAt` dostaje `index` zamiast samego `key` — wołania w `sampleClip` przekazują `i` oraz `iNext`, które już tam są.

- [ ] **Step 4: Uruchomić — musi przejść**

Run: `npm run verify && npm run test:front && npm run build`

- [ ] **Step 5: Commit**

```bash
git add src/anim/clip.js scripts/verify-poses.mjs
git commit -m "Orientacja zapisana w klatce wygrywa z regulami renderowania"
```

---

## Task 4: Rozkładanie kątów wzdłuż toru

**Files:**
- Modify: `src/anim/orientation.js`
- Test: `src/anim/orientation.test.mjs`

**Interfaces:**
- Produces: `aimAtAxis(clip, { from, to, away })` i `alongPath(clip, { from, to })` — zwracają nowy `clip` z wpisanym `body` na klatkach zakresu

To jest sedno: przelot po okręgu głową do środka to **pełne 360° w `yaw` na okrążenie**, rozłożone proporcjonalnie.

- [ ] **Step 1: Failujący test**

```js
test('okrazenie glowa do srodka to pelne 360 stopni w yaw', () => {
  const circle = { closed: true, keys: [0, 1, 2, 3].map((i) => ({
    t: i,
    at: { x: Math.cos((i / 4) * 2 * Math.PI) * 0.8, y: 1.5, z: Math.sin((i / 4) * 2 * Math.PI) * 0.8 },
  })) };
  const aimed = aimAtAxis(circle, { from: 0, to: 3 });
  const yaws = aimed.keys.map((k) => k.body.yaw);
  const step = (a, b) => ((b - a + 540) % 360) - 180;
  const total = yaws.reduce((sum, y, i) => (i === 0 ? 0 : sum + step(yaws[i - 1], y)), 0)
    + step(yaws[3], yaws[0]);
  assert.ok(Math.abs(Math.abs(total) - 360) < 1, `pelne okrazenie to 360, wyszlo ${total}`);
});

// Kontrola negatywna: "do sciany" obraca w przeciwna strone niz "do srodka".
test('do sciany jest odwrotnoscia do srodka', () => {
  const circle = { closed: true, keys: [0, 1].map((i) => ({
    t: i, at: { x: i ? -0.8 : 0.8, y: 1.5, z: 0 } })) };
  const inward = aimAtAxis(circle, { from: 0, to: 1 }).keys[0].body.yaw;
  const outward = aimAtAxis(circle, { from: 0, to: 1, away: true }).keys[0].body.yaw;
  assert.ok(Math.abs(((outward - inward + 540) % 360) - 180) < 1);
});
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run test:front`

- [ ] **Step 3: Implementacja**

```js
const DEG = 180 / Math.PI;

/** Kąt do zakresu (-180, 180]. */
const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Wspólny szkielet obu rozkładów: przepisuje klatki w zakresie, zostawiając resztę.
 *
 * Podstawą jest orientacja OBOWIĄZUJĄCA na klatce, nie jej własna — klatka
 * dziedzicząca też ma dostać sensowny `pitch` i `roll`, a nie zera.
 */
function withBody(clip, from, to, compute) {
  return {
    ...clip,
    keys: clip.keys.map((key, i) => {
      if (i < from || i > to) return key;
      const base = bodyAt(clip, i) ?? { pitch: 0, yaw: 0, roll: 0 };
      return { ...key, body: compute(key, base, i) };
    }),
  };
}

/**
 * Wpisuje w klatki orientację „głową do osi tunelu" (albo od niej, gdy `away`).
 *
 * Kąt liczy się z POŁOŻENIA klatki, raz, i zostaje liczbą. Przesunięcie klatki
 * później go NIE przelicza — wpisana orientacja jest twardą daną, jak położenie.
 * Chcesz z powrotem do środka: klikasz jeszcze raz.
 *
 * `pitch` i `roll` zostają nietknięte: ta operacja rozstrzyga wyłącznie to,
 * w którą stronę flyer jest zwrócony.
 *
 * Konwencja kąta jest ta sama co w `frontAngle` (`src/anim/facing.js:71`):
 * `atan2(x, z)`, czyli zero patrzy w +Z. Inna dawałaby ciche przekręcenie
 * o 90 stopni wszędzie tam, gdzie te dwie liczby się spotykają.
 */
export function aimAtAxis(clip, { from = 0, to = clip.keys.length - 1, away = false } = {}) {
  return withBody(clip, from, to, (key, base) => {
    const { x, z } = key.at;
    // Klatka dokładnie na osi nie ma dokąd celować — zostawiamy, co było.
    if (Math.hypot(x, z) < 1e-6) return base;
    const inward = Math.atan2(-x, -z) * DEG;
    return { ...base, yaw: wrap(away ? inward + 180 : inward) };
  });
}

/**
 * To samo dla „wzdłuż toru": kąt bierze się z kierunku lotu do następnej klatki,
 * a nie z położenia względem osi.
 *
 * Bierzemy kierunek do NASTĘPNEJ klatki, nie pochodną krzywej: pochodna w punkcie
 * zwrotnym toru pionowego zanika, a cięciwa między klatkami jest określona zawsze.
 */
export function alongPath(clip, { from = 0, to = clip.keys.length - 1 } = {}) {
  return withBody(clip, from, to, (key, base, i) => {
    const next = clip.keys[i + 1] ?? (clip.closed ? clip.keys[0] : null);
    if (!next) return base;
    const dx = next.at.x - key.at.x;
    const dz = next.at.z - key.at.z;
    if (Math.hypot(dx, dz) < 1e-6) return base;
    return { ...base, yaw: wrap(Math.atan2(dx, dz) * DEG) };
  });
}
```

- [ ] **Step 4: Uruchomić — musi przejść**

Run: `npm run test:front`

- [ ] **Step 5: Commit**

```bash
git add src/anim/orientation.js src/anim/orientation.test.mjs
git commit -m "Rozkladanie katow wzdluz toru: do srodka, do sciany, wzdluz toru"
```

---

## Task 5: Generatory i przyciski wpisują kąty

**Files:**
- Modify: `src/anim/patterns.js` (`carve`, `verticalOrbit`, `line`, `turn`), `src/App.jsx`, `src/ui/ControlPanel.jsx`
- Test: `scripts/verify-poses.mjs`

**Interfaces:**
- Consumes: `aimAtAxis`, `alongPath` z Taska 4

- [ ] **Step 1: Reguły**

```js
/*
 * Suma NAJKRÓTSZYCH kroków kąta wokół zamkniętego toru. Pełne okrążenie daje 360;
 * sumowanie różnic wprost dałoby zero, bo kąty się zawijają.
 */
const step = (a, b) => ((b - a + 540) % 360) - 180;
const carried360 = (clip, axis) => {
  const angles = clip.keys.map((_, i) => bodyAt(clip, i)[axis]);
  const total = angles.reduce((sum, a, i) => (i === 0 ? 0 : sum + step(angles[i - 1], a)), 0);
  return Math.abs(Math.abs(total + step(angles[angles.length - 1], angles[0])) - 360) < 5;
};

// Carving glowa do srodka: pelne 360 w yaw na okrazenie.
const carved = PATTERNS.find((p) => p.id === 'carve').make({ facing: 'inface' });
const carveTurnsFully = carried360(carved, 'yaw');

// Orbita pionowa: pelne 360 w pitch, start i koniec na brzuchu, szczyt head-down.
const orbit = PATTERNS.find((p) => p.id === 'eagle').make({ pose: POSES[0] });
const orbitTurnsFully = carried360(orbit, 'pitch');
const orbitTopIsHeadDown = Math.abs(bodyAt(orbit, 3).pitch) > 170;

// Kontrola negatywna: linia NIE rusza orientacja — to kurs, nie obrot ciala.
const straight = PATTERNS.find((p) => p.id === 'line-forward').make({});
const lineLeavesBodyAlone = straight.keys.every((k) => !k.body);
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run verify`

- [ ] **Step 3: Implementacja**

`carve` kończy `return aimAtAxis(built, { away: facing === 'outface' })`. `verticalOrbit` wpisuje `pitch` rosnący o `way * (i / n) * 360` od `pose?.body?.pitch ?? 90`, zawijany do ±180. `line` i `turn` orientacji nie ruszają.

Przyciski w panelu wołają te same funkcje na zaznaczonym zakresie klatek, przez `editClip`, więc cofa je Ctrl+Z.

- [ ] **Step 4: Uruchomić — musi przejść**

Run: `npm run verify && npm run build`

- [ ] **Step 5: Commit**

```bash
git add src/anim/patterns.js src/App.jsx src/ui/ControlPanel.jsx scripts/verify-poses.mjs
git commit -m "Wzorce i przyciski wpisuja katy zamiast ustawiac regule zwrotu"
```

---

## Task 6: Stare tory wypalają się przy wczytaniu

**Files:**
- Modify: `src/anim/clip.js` (`defineClip`)
- Test: `scripts/verify-poses.mjs`

Patrz „Odstępstwo od specu" wyżej: migracja jest leniwa i po stronie klienta, bez migracji Django.

- [ ] **Step 1: Reguła — przed i po ta sama orientacja**

```js
/*
 * Tor w starym kształcie MUSI wyglądać tak samo po wypaleniu. To jest jedyna
 * gwarancja, że zmiana nie przepisze cudzej pracy po cichu.
 */
const AT = [0, 0.5, 1, 1.5, 2, 2.5, 3];
const legacyKeys = [0, 1, 2, 3].map((i) => ({
  t: i,
  at: {
    x: Math.cos((i / 4) * 2 * Math.PI) * 0.8,
    y: FLIGHT_ALTITUDE,
    z: Math.sin((i / 4) * 2 * Math.PI) * 0.8,
  },
}));
const legacy = { id: 'stary', closed: true, facing: 'inface', keys: legacyKeys };

/*
 * "Przed" bierzemy ze stanu SPRZED tego commita: `git show HEAD:src/anim/clip.js`
 * zapisany obok jako `clip.PRZED.mjs` i zaimportowany w tej regule. Bez porównania
 * z realnym starym kodem "wygląda tak samo" jest deklaracją, nie pomiarem.
 * Plik znika razem z Taskiem 7, gdy stare reguły przestaną istnieć.
 */
const before = AT.map((t) => sampleClipOld(defineClipOld(legacy), t, POSES[0]).orientation);
const after = AT.map((t) => sampleClip(defineClip(legacy), t, POSES[0]).orientation);
const bakeKeepsLook = before.every((q, i) => THREE.MathUtils.radToDeg(q.angleTo(after[i])) < 2);

// Kontrola negatywna: tor, ktory JUZ ma `body`, nie jest wypalany drugi raz.
const fresh = defineClip({ ...legacy, keys: legacy.keys.map((k) => ({ ...k, body: { pitch: 0, yaw: 0, roll: 0 } })) });
const bakeIsIdempotent = fresh.keys.every((k) => k.body.pitch === 0);
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run verify`

- [ ] **Step 3: Implementacja**

W `defineClip`, po walidacji: gdy tor ma `facing` i **żadna** klatka nie ma `body`, policz orientacje dotychczasową ścieżką i wpisz je w klatki. Tor w nowym kształcie przechodzi nietknięty.

- [ ] **Step 4: Uruchomić — musi przejść**

Run: `npm run verify && npm run test:front`

- [ ] **Step 5: Ręczna weryfikacja na realnym torze**

Uruchom backend i front, wczytaj `farword-backword`, obejrzyj przelot. Ma wyglądać identycznie jak przed zmianą. Zapisz go — w bazie ma się pojawić `body` na klatkach:

```bash
cd server && .venv/bin/python -c "import sqlite3,json;c=sqlite3.connect('db.sqlite3');print(json.loads(list(c.execute('select data from library_clip'))[0][0])['keys'][0])"
```

- [ ] **Step 6: Commit**

```bash
git add src/anim/clip.js scripts/verify-poses.mjs
git commit -m "Stary tor wypala sie w katy przy wczytaniu, bez zmiany wygladu"
```

---

## Task 7: Reguły renderowania znikają, panel rozdziela dwa obroty

**Files:**
- Modify: `src/anim/clip.js` (`resolveHeading`, `headingFor`, rama toru z `2085ecf`), `src/poses/tunable.js:91`, `src/ui/ControlPanel.jsx`
- Test: `scripts/verify-poses.mjs`

Dopiero teraz, gdy wszystko wpisuje kąty i stare tory się wypalają, reguły są martwe i można je usunąć. To one dawały skok 178,9° na styku dwóch trybów w jednym torze.

- [ ] **Step 1: Reguła, która dziś nie przechodzi**

```js
// Ta usterka zostala otwarta 2026-09-11: wzorzec wstawiony w tor o innym trybie
// zwrotu przewracal sylwetke na zlaczeniu. Po usunieciu regul nie ma czego stykac.
const host = PATTERNS.find((p) => p.id === 'carve').make({ facing: 'inface' });
const woven = insertPattern(host, 1, PATTERNS.find((p) => p.id === 'eagle').make({}));
// `orientationWalk` istnieje już w tym pliku od 2026-09-11 — największy skok
// orientacji między kolejnymi próbkami, w stopniach.
const weaveHasNoFlip = orientationWalk(woven, 480) < 15;
```

- [ ] **Step 2: Uruchomić — musi upaść**

Run: `npm run verify`
Expected: FAIL ze skokiem rzędu 130–180°.

- [ ] **Step 3: Usunąć reguły renderowania**

Znikają: `resolveHeading`, `headingFor` w roli renderującej, `frameQuats`, `carryAlong`, `spanOrientation` i gałęzie trybów w `sampleClip`. `heading` zostaje w zwracanej próbce jako liczba wyliczona z `body.yaw`, bo czyta ją `src/scene/`.

- [ ] **Step 4: Rozdzielić sekcje panelu**

`src/poses/tunable.js:91` ma dziś `['Ciało', ['body', 'pelvis']]` — to zlewa dwa różne obroty w jedną sekcję i jest źródłem nieporozumienia. Po zmianie orientacja w tunelu należy do **klatki toru** i idzie do sekcji toru, a `pelvis` zostaje w pozycji jako obrót ciała względem siebie.

- [ ] **Step 5: Uruchomić — musi przejść**

Run: `npm run verify && npm run test:front && npm run build && cd server && .venv/bin/python manage.py test`

- [ ] **Step 6: Ręczna weryfikacja**

Wczytaj tor, wstaw Eagle w środek, potem carving na innym fragmencie. Na żadnym złączeniu sylwetka nie ma się przewracać. Suwaki orientacji mają pokazywać liczby, które zmieniają się z klatki na klatkę.

- [ ] **Step 7: Commit**

```bash
git add src/anim/clip.js src/poses/tunable.js src/ui/ControlPanel.jsx scripts/verify-poses.mjs
git commit -m "Reguly zwrotu znikaja: orientacja jest juz tylko dana toru"
```

---

## Weryfikacja końcowa

```bash
cd server && .venv/bin/python manage.py test   # 57 + nowe walidacyjne
cd .. && npm run test:front                    # 20 + orientation
npm run verify
npm run build
```

Bramka ręczna: `farword-backword` wczytany po zmianie wygląda identycznie jak przed nią, a po zapisie niesie `body` na klatkach.

## Czego ten plan NIE robi

- Zlania `belly/back/sit/head-down-neutral` w jedną pozycję i usunięcia `body` z pozycji — osobny plan, razem z `category` i `windIdle`.
- Usunięcia `facing` ze schematu. Pole zostaje jako wejście zgodności wstecznej; wypada, gdy w bazie nie będzie torów w starym kształcie.
- Kolekcji torów i składania torów.
- Zmiany zapisu na kwaternion.
