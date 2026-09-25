# Pasek boczny — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pasek boczny z czterema zakładkami w kolejności budowania (Pozycje → Tory → Figury →
Sekwencje): zapis na górze każdej, biblioteka pod spodem, filtr powiązań, zwijanie i pełna
wysokość okna. Szyk (liczba flyerów, miejsce, opóźnienie, „Za liderem”) trafia do dolnego paska.

**Architecture:**
- **Powiązania** liczy czysty moduł `src/data/relations.js` z list bibliotek, które front już
  ma (bez zmian API).
- **Stan panelu** (zakładka, zwinięcie) trzyma hook `usePanelState` w `App`, bo `App` przełącza
  zakładki (Z5). Stan pamiętany jest w `localStorage` przez istniejące `read`/`write`.
- **Filtr powiązań** żyje w `ControlPanel`.
- **Pełna wysokość na desktopie to sam CSS:** siatka na `.app` i `display: contents` na
  `.workarea` od 721 px. Telefon zostaje przy dzisiejszej szufladzie.

**Tech Stack:** React 18 + Vite, CSS w `src/styles/tokens.css`, testy jednostkowe
`node --test` (`*.test.mjs`), e2e Playwright, ESLint 9 z `eslint-plugin-react-hooks` 7.

**Spec:** `docs/superpowers/specs/2026-09-24-pasek-boczny-design.md` (wymagania L, Z, R, K, B, X).
Makieta: https://claude.ai/artifact/E4TNjKodPC7KSTTmgMoVLr (wersja 4). Makieta jest wskazówką
układu. Klas i wyglądu nie przenosimy 1:1: projekt ma własne klasy (`.btn`, `.row`,
`.panel__label`…), których używamy dalej.

## Global Constraints

- **Tylko desktop.** Telefon (≤720 px) zostaje przy szufladzie spod ☰. Nic nie projektujemy
  pod telefon, a istniejące e2e telefonu mają przechodzić (spec L4).
- **Bez zmian API, bez migracji,** bez nowych zależności. Style tylko w `src/styles/tokens.css`
  (bez Tailwinda i shadcn).
- **Etykiety i role, po których szuka e2e, zostają bez zmian,** chyba że task mówi inaczej:
  - „Liczba flyerów”, „Opóźnienie (s)”, „Nazwa Figury”, „Kod Figury”, „Grupa Figury”,
    „Dyscypliny Figury”, „Zapisz Figurę”, „Nazwa Sekwencji”, „Zapisz Sekwencję”;
  - „Nowa sekwencja”, „Zapisz nowy tor”, „Zapisz nową”;
  - placeholdery `np. Carving dwa obroty` i `np. Sit fly, Back fly, Forward`;
  - `Usuń tor …`, `Usuń pozycję …`, `Usuń Figurę …`, „ · w edytorze” w nazwie wiersza;
  - klasy `.panel__stack`, `.row`, `.row__main`, `btn--on`, `aside#panel.panel`,
    `.panel__title` („Chamber”).
- **Tekst UI po polsku,** nazwy poziomów wielką literą: Pozycja, Tor, Figura, Sekwencja.
- **Lint:** `react-hooks/refs` (czytanie `ref.current` w renderze) i
  `react-hooks/set-state-in-effect` to błędy. Jedyny wyjątek w planie to `trackStates` w
  Tasku 4, z `eslint-disable-next-line` i uzasadnieniem.
- **Świadome uproszczenia** oznaczamy komentarzem `ponytail:` z sufitem i drogą rozbudowy.
- **Commity po polsku,** kończone linią
  `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`.
- **Polecenia:**
  - `npm run lint`;
  - `npm run test:front`, a pojedynczy plik przez `node --test <plik>`;
  - `npx playwright test <plik>` (serwery 8000/5174 podnosi albo reużywa
    `playwright.config.js`);
  - `npm run build`.

## Review Focus

1. **Ctrl+S na wyłączonym przycisku** (pusta nazwa, Figura bez zapisanych Torów): nic się nie
   zapisuje, a przeglądarka nie otwiera „Zapisz stronę”. Test w Tasku 4.
2. **Ctrl+S przy zwiniętym panelu** zapisuje tak samo jak przy rozwiniętym (Z4). Test w Tasku 4.
3. **Filtr na rekord, który właśnie usunięto** znika, a listy wracają do pełnych (R5). Test
   jednostkowy `aliveFilter` w Tasku 5.
4. **Figura wskazująca usunięty Tor (osierocony slug):** liczba na zakładce równa się liczbie
   pokazanych wierszy, a nie rozmiarowi zbioru id. Test jednostkowy `visibleRows` w Tasku 5.
5. **Telefon:** szuflada spod ☰ otwiera się, a zakładki w niej działają (L4). Test e2e w
   Tasku 3.

---

### Task 1: Graf powiązań `relations.js`

Spełnia R1: czyste funkcje, bez Reacta.

**Files:**
- Create: `src/data/relations.js`
- Test: `src/data/relations.test.mjs`

**Interfaces:**
- Consumes: rekordy bibliotek w kształcie z `src/data/repo.js`:
  - Tor `{ id, waypoints: [{ poseId? }] }`;
  - Figura `{ id, flyers: [{ clipId }] }`;
  - Sekwencja `{ id, steps: [{ figure }] }`.
- Produces:
  - `LEVELS = ['poses', 'tracks', 'figures', 'sequences']`
  - `buildGraph({ tracks?, formations?, sequences? }) → { down, up }`
  - `related(graph, { level, id }, toLevel) → Set<string> | null` (`null` dla tego samego poziomu)
  - `usedBy(graph, level, id) → number` (ilu rekordów poziomu wyżej używa)
  - `madeOf(graph, level, id) → number` (z ilu rekordów poziomu niżej się składa)

- [ ] **Step 1: Napisz test**

`src/data/relations.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, related, usedBy, madeOf } from './relations.js';

const wp = (...poses) => poses.map((poseId) => ({ poseId }));
const lib = {
  tracks: [
    { id: 'belly-kwadrat', waypoints: wp('belly', null, 'belly') },
    { id: 'layout', waypoints: wp('belly', 'front-layout', 'back') },
    { id: 'hd-carve', waypoints: wp('head-down') },
    { id: 'belly-wolny', waypoints: wp('belly') },
  ],
  formations: [
    { id: 'kwadrat-solo', flyers: [{ clipId: 'belly-kwadrat' }] },
    { id: 's1', flyers: [{ clipId: 'hd-carve' }, { clipId: 'hd-carve' }] },
    { id: 'layout-fig', flyers: [{ clipId: 'layout' }] },
    { id: 'sierota', flyers: [{ clipId: 'usuniety-tor' }] },
  ],
  sequences: [
    { id: 'rozgrzewka', steps: [{ figure: 'kwadrat-solo' }, { figure: 'layout-fig' }, { figure: 'kwadrat-solo' }] },
    { id: 'speed', steps: [{ figure: 's1' }] },
  ],
};
const g = buildGraph(lib);
const ids = (set) => [...set].sort();

test('Pozycja → Tory z nią (tylko jawne poseId waypointów)', () => {
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'tracks')), ['belly-kwadrat', 'belly-wolny', 'layout']);
});

test('przechodnio w górę przez trzy poziomy', () => {
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'figures')), ['kwadrat-solo', 'layout-fig']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'belly' }, 'sequences')), ['rozgrzewka']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'head-down' }, 'sequences')), ['speed']);
});

test('przechodnio w dół: Sekwencja → Pozycje', () => {
  assert.deepEqual(ids(related(g, { level: 'sequences', id: 'rozgrzewka' }, 'poses')), ['back', 'belly', 'front-layout']);
});

test('wiele-do-wielu: Tor z trzema Pozycjami jest pod każdą z nich', () => {
  for (const pose of ['belly', 'front-layout', 'back']) {
    assert.ok(related(g, { level: 'poses', id: pose }, 'tracks').has('layout'), pose);
  }
});

test('ten sam poziom nie filtruje', () => {
  assert.equal(related(g, { level: 'tracks', id: 'layout' }, 'tracks'), null);
});

test('liczniki: duplikaty raz, nieużyty to zero, na brzegach zero', () => {
  assert.equal(madeOf(g, 'figures', 's1'), 1); // dwaj flyerzy na tym samym Torze
  assert.equal(usedBy(g, 'tracks', 'hd-carve'), 1);
  assert.equal(usedBy(g, 'figures', 'kwadrat-solo'), 1); // dwa kroki tej samej Sekwencji
  assert.equal(usedBy(g, 'tracks', 'belly-wolny'), 0);
  assert.equal(usedBy(g, 'sequences', 'speed'), 0); // nad Sekwencją nic nie ma
  assert.equal(madeOf(g, 'poses', 'belly'), 0); // pod Pozycją nic nie ma
});

test('osierocony slug nie wywraca grafu', () => {
  assert.deepEqual(ids(related(g, { level: 'figures', id: 'sierota' }, 'poses')), []);
  assert.deepEqual(ids(related(g, { level: 'tracks', id: 'usuniety-tor' }, 'figures')), ['sierota']);
  assert.deepEqual(ids(related(g, { level: 'poses', id: 'nie-ma-takiej' }, 'sequences')), []);
});

test('puste listy', () => {
  assert.deepEqual(ids(related(buildGraph({}), { level: 'poses', id: 'belly' }, 'sequences')), []);
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/data/relations.test.mjs`
Expected: FAIL, `Cannot find module '.../src/data/relations.js'`

- [ ] **Step 3: Implementacja**

`src/data/relations.js`:

```js
/**
 * Powiązania biblioteki (spec 2026-09-24-pasek-boczny, R1): Pozycja ← Tor ← Figura ← Sekwencja.
 *
 * Wszystko wiele-do-wielu (Tor używa kilku Pozycji, Pozycja jest w wielu Torach), więc
 * graf, nie drzewo. Liczony z danych, które front i tak ma — listy z API niosą pełne
 * `data`. Poziomy nazywają się jak zakładki panelu bocznego.
 *
 * ponytail: lokalne wersje kroków (`steps[].local`) nie tworzą powiązań — to warianty
 * kroku, nie rekordy biblioteki. Dołożyć, gdy zabraknie.
 */
export const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];

const EMPTY = new Set();

function invert(down) {
  const up = new Map();
  for (const [parent, kids] of down) {
    for (const kid of kids) {
      if (!up.has(kid)) up.set(kid, new Set());
      up.get(kid).add(parent);
    }
  }
  return up;
}

/**
 * `down[poziom]`: id → Set id poziomu niżej („z czego jest").
 * `up[poziom]`: id → Set id poziomu wyżej („kto tego używa").
 * Tor → Pozycje tylko przez JAWNE `poseId` — waypoint bez niego dziedziczy, a zapis
 * toru i tak stempluje pozycję na pierwszym (`repo.saveTrack`).
 */
export function buildGraph({ tracks = [], formations = [], sequences = [] }) {
  const down = {
    tracks: new Map(tracks.map((t) => [t.id, new Set(t.waypoints.map((w) => w.poseId).filter(Boolean))])),
    figures: new Map(formations.map((f) => [f.id, new Set(f.flyers.map((s) => s.clipId))])),
    sequences: new Map(sequences.map((s) => [s.id, new Set(s.steps.map((st) => st.figure))])),
  };
  return { down, up: { poses: invert(down.tracks), tracks: invert(down.figures), figures: invert(down.sequences) } };
}

function step(map, ids) {
  const out = new Set();
  for (const id of ids) for (const k of map.get(id) ?? EMPTY) out.add(k);
  return out;
}

/** Id poziomu `to` powiązane z rekordem `from = { level, id }`, przechodnio w górę albo w dół. */
export function related(graph, from, to) {
  const a = LEVELS.indexOf(from.level);
  const b = LEVELS.indexOf(to);
  if (a === b) return null;
  let ids = new Set([from.id]);
  if (b > a) for (let i = a; i < b; i++) ids = step(graph.up[LEVELS[i]], ids);
  else for (let i = a; i > b; i--) ids = step(graph.down[LEVELS[i]], ids);
  return ids;
}

/** Ilu rekordów poziomu wyżej używa tego rekordu (0 → „nieużyty"). */
export const usedBy = (graph, level, id) => graph.up[level]?.get(id)?.size ?? 0;

/** Z ilu rekordów poziomu niżej ten rekord się składa. */
export const madeOf = (graph, level, id) => graph.down[level]?.get(id)?.size ?? 0;
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `node --test src/data/relations.test.mjs && npm run lint`
Expected: 8 testów PASS, lint bez błędów.

- [ ] **Step 5: Commit**

```bash
git add src/data/relations.js src/data/relations.test.mjs
git commit -m "Panel: graf powiązań Pozycja ← Tor ← Figura ← Sekwencja (R1)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Zakładka „Szyk” i przełącznik flyera w dolnym pasku

Spełnia B1 i B2. Po tym Tasku panel nadal ma stare sekcje, ale bez edycji szyku.

**Files:**
- Create: `src/ui/SzykTab.jsx`
- Modify: `src/ui/TrackBar.jsx` (import, `TABS`, propsy, nagłówek, treść zakładki)
- Modify: `src/ui/ControlPanel.jsx` (sekcja „Figura” traci szyk)
- Modify: `src/App.jsx` (`formationProps`, nowe `szykProps` i `flyerSwitch`)
- Modify: `src/styles/tokens.css` (`.trackbar__head .btn`, nowe klasy)
- Test: `e2e/sequence.spec.js` (test „kod, grupa, dyscyplina i opóźnienie P#2…”)

**Interfaces:**
- Produces:
  - `SzykTab({ formationCounts, formationCount, onFormationCountChange, activeFlyer, flyerOffset, onFlyerOffsetChange, flyerDt, onFlyerDtChange, onFollowLeader, offLeader, locked })`;
  - `FlyerSwitch({ count, activeFlyer, allFlyers, colors, onSelect, onAllToggle })` z grupą
    `role="group" aria-label="Flyer"` i przyciskami „P#1”…„P#n” oraz „Wszyscy naraz”;
  - `TrackBar` dostaje propsy `szykProps` i `flyerSwitch` (`null` = ukryty).

- [ ] **Step 1: Przepisz test e2e na nowe miejsce szyku (ma paść)**

W `e2e/sequence.spec.js`, w teście `'kod, grupa, dyscyplina i opóźnienie P#2 wracają po przeładowaniu (T3)'`,
zastąp wszystko od `const figura = page.locator('#section-formacja');` do końca testu tym kodem:

```js
    const bar = page.locator('.trackbar');
    await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
    await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true }).click();
    const flyer = bar.getByRole('group', { name: 'Flyer', exact: true });
    await page.getByRole('button', { name: trackName, exact: true }).click(); // Tor dla P#1
    await flyer.getByRole('button', { name: 'P#2', exact: true }).click();
    await page.getByRole('button', { name: trackName, exact: true }).click(); // ten sam Tor dla P#2
    await bar.getByLabel('Opóźnienie (s)').fill('0.8');
    const figura = page.locator('#section-formacja');
    await figura.getByLabel('Nazwa Figury').fill(`E2E figura ${stamp}`);
    await figura.getByLabel('Kod Figury').fill(`E2E-${stamp}`);
    await figura.getByLabel('Grupa Figury').selectOption('snake');
    await figura.getByRole('group', { name: 'Dyscypliny Figury' }).getByRole('button', { name: 'Dynamic' }).click();
    await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
    await expect(figura.getByRole('button', { name: new RegExp(`E2E-${stamp}`) })).toBeVisible();

    await openStudio(page);
    const f2 = page.locator('#section-formacja');
    await f2.getByRole('button', { name: new RegExp(`E2E-${stamp}`) }).click();
    await expect(f2.getByLabel('Kod Figury')).toHaveValue(`E2E-${stamp}`);
    await expect(f2.getByLabel('Grupa Figury')).toHaveValue('snake');
    await expect(
      f2.getByRole('group', { name: 'Dyscypliny Figury' }).getByRole('button', { name: 'Dynamic' })
    ).toHaveAttribute('aria-pressed', 'true');
    const bar2 = page.locator('.trackbar');
    await bar2.getByRole('tab', { name: 'Szyk', exact: true }).click();
    const flyer2 = bar2.getByRole('group', { name: 'Flyer', exact: true });
    await flyer2.getByRole('button', { name: 'P#2', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0.8');
    // Kontrola negatywna: P#1 ma swoje opóźnienie, nie P#2.
    await flyer2.getByRole('button', { name: 'P#1', exact: true }).click();
    await expect(bar2.getByLabel('Opóźnienie (s)')).toHaveValue('0');
  });
```

Run: `npx playwright test e2e/sequence.spec.js -g "opóźnienie P#2"`
Expected: FAIL, bo nie ma zakładki `Szyk` w `.trackbar`.

- [ ] **Step 2: `src/ui/SzykTab.jsx`**

```jsx
import { useState } from 'react';

/**
 * Zakładka „Szyk" dolnego paska (spec 2026-09-24-pasek-boczny, B1): liczba flyerów,
 * miejsce w szyku i opóźnienie aktywnego flyera, „Za liderem". Przeniesione 1:1
 * z panelu bocznego — edycja mieszka w pasku, panel zostaje od zapisu i biblioteki.
 * Etykiety i role grup są te same co w panelu, więc lokatory e2e dalej je znajdują.
 */
export function SzykTab({
  formationCounts,
  formationCount,
  onFormationCountChange,
  activeFlyer,
  flyerOffset,
  onFlyerOffsetChange,
  flyerDt,
  onFlyerDtChange,
  onFollowLeader,
  offLeader = [],
  locked = false,
}) {
  // Odstęp „Za liderem" — ustawienie akcji, nie dana Figury (dane to `dt` flyerów).
  const [leaderDelta, setLeaderDelta] = useState(0.8);

  return (
    <>
      <div className="panel__section">
        {locked && (
          <p className="panel__note panel__note--lock">
            Otwarty jest krok Sekwencji. Liczba flyerów, rozstaw i opóźnienia należą do Figury — zmienisz je po
            powrocie do Sekwencji.
          </p>
        )}
        <h3 className="panel__label panel__label--sub">Liczba flyerów</h3>
        <div className="panel__row" role="group" aria-label="Liczba flyerów">
          {formationCounts.map((n) => (
            <button
              key={n}
              type="button"
              className={`btn btn--sm ${n === formationCount ? 'btn--on' : ''}`}
              disabled={locked}
              onClick={() => onFormationCountChange(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {formationCount > 1 ? (
        <>
          <div className="panel__section">
            <h3 className="panel__label panel__label--sub">Miejsce w szyku · P#{activeFlyer + 1}</h3>
            <label className="tuner__row">
              <span className="tuner__name">Bok (x)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.x}
                disabled={locked}
                onChange={(e) => onFlyerOffsetChange({ ...flyerOffset, x: parseFloat(e.target.value) || 0 })}
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Głąb (z)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.z}
                disabled={locked}
                onChange={(e) => onFlyerOffsetChange({ ...flyerOffset, z: parseFloat(e.target.value) || 0 })}
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Opóźnienie (s)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                className="input"
                value={flyerDt}
                disabled={locked}
                onChange={(e) => onFlyerDtChange(parseFloat(e.target.value) || 0)}
              />
            </label>
          </div>

          <div className="panel__section">
            <div className="panel__row leader">
              <button
                type="button"
                className="btn btn--sm btn--fit"
                disabled={locked}
                onClick={() => onFollowLeader(leaderDelta)}
                title="Wszyscy na Torze lidera, w jego miejscu w szyku, z opóźnieniami 0, Δ, 2Δ…"
              >
                Za liderem
              </button>
              <label className="leader__delta">
                co
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  className="input input--num"
                  aria-label="Odstęp między flyerami (s)"
                  value={leaderDelta}
                  onChange={(e) => setLeaderDelta(Math.max(0, parseFloat(e.target.value) || 0))}
                />
                s
              </label>
            </div>
            {offLeader.map((i) => (
              <p key={i} className="panel__note panel__note--warn">
                P#{i + 1} nie leci torem lidera — ten sam Tor co P#1, ale inne opóźnienie i inne miejsce w szyku.
                „Za liderem” wyrówna miejsce.
              </p>
            ))}
          </div>
        </>
      ) : (
        <p className="panel__note">Jeden flyer. Miejsce w szyku i opóźnienia pojawią się przy 2 i 4.</p>
      )}
    </>
  );
}

/**
 * Przełącznik flyera w nagłówku dolnego paska (B2): widoczny przy >1 flyerze,
 * niezależnie od zakładki i od zwinięcia panelu bocznego. Semantyka jak dawniej
 * w panelu: podświetlony aktywny flyer, „Wszyscy naraz" to osobny przełącznik.
 */
export function FlyerSwitch({ count, activeFlyer, allFlyers, colors, onSelect, onAllToggle }) {
  if (count < 2) return null;
  return (
    <div className="flyerswitch" role="group" aria-label="Flyer">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`btn btn--sm ${i === activeFlyer ? 'btn--on' : ''}`}
          aria-pressed={i === activeFlyer}
          onClick={() => onSelect(i)}
        >
          <span className="flyerswitch__dot" style={{ background: colors[i % colors.length] }} aria-hidden="true" />
          P#{i + 1}
        </button>
      ))}
      <button
        type="button"
        className={`btn btn--sm ${allFlyers ? 'btn--on' : ''}`}
        aria-pressed={allFlyers}
        onClick={onAllToggle}
        title="Katalog, suwaki i chwytanie w scenie ustawiają tę samą pozę na wszystkich flyerach naraz"
      >
        Wszyscy naraz
      </button>
    </div>
  );
}
```

- [ ] **Step 3: `TrackBar.jsx`: zakładka i przełącznik**

1. Import pod `import { SequenceBar, SequenceSummary } from './SequenceBar.jsx';`:
   ```js
   import { SzykTab, FlyerSwitch } from './SzykTab.jsx';
   ```
2. W komentarzu nad `TABS` dopisz linię po „Waypoint — …”:
   ```
    *   Szyk          — liczba flyerów, miejsce w szyku, opóźnienia, „Za liderem" (pasek-boczny, B1)
   ```
   Tablica:
   ```js
   const TABS = [
     ['cialo', 'Pozycja ciała'],
     ['tor', 'Tor'],
     ['waypoint', 'Waypoint'],
     ['szyk', 'Szyk'],
   ];
   ```
3. W destrukturyzacji propsów, pod `sequenceBar = null,`:
   ```js
     // Zakładka „Szyk" i przełącznik flyera w nagłówku (pasek-boczny, B1–B2).
     szykProps,
     flyerSwitch = null,
   ```
4. W `.trackbar__head`, między zamknięciem `{sequenceBar ? (...) : (...)}` a przyciskiem
   `trackbar__toggle`:
   ```jsx
        {!sequenceBar && flyerSwitch && <FlyerSwitch {...flyerSwitch} />}
   ```
5. W `.trackbar__tabcontent`, pod blokiem `{tab === 'waypoint' && (...)}`:
   ```jsx
              {tab === 'szyk' && <SzykTab {...szykProps} />}
   ```

- [ ] **Step 4: `ControlPanel.jsx`: sekcja „Figura” bez szyku**

1. Import: `import { useEffect, useRef } from 'react';` (bez `useState`).
2. W `formationProps` destrukturyzacji zostaw tylko:
   - `tunedWaypointNumber, waypointCount, changed, allFlyers, formationCount, flyerColors,`
     `activeFlyer` (nadal potrzebne `StatusBar`, znikną w Tasku 3);
   - `locked = false, disciplines = [], onFormationCopy, addToSequence = null, formations,`
     `canSaveFormation, loadedFormationId, onFormationSave, onFormationLoad, onFormationDelete`.

   Usuń: `formationCounts, onFormationCountChange, onFlyerSelect, flyerOffset,`
   `onFlyerOffsetChange, flyerDt, onFlyerDtChange, onFollowLeader, offLeader,`
   `onAllFlyersToggle`.
3. Usuń `const [leaderDelta, setLeaderDelta] = useState(0.8);` i jego komentarz.
4. Wnętrze `<Fold id="section-formacja" …>` zastąp:
   ```jsx
        {locked && (
          <p className="panel__note panel__note--lock">
            Otwarty jest krok Sekwencji — Figury nie zapisujesz z kroku. Szyk i opóźnienia są w dolnym pasku,
            zakładka „Szyk”.
          </p>
        )}
        <SavedFormations
          formations={formations}
          disciplines={disciplines}
          canSave={canSaveFormation}
          locked={locked}
          loadedFormationId={loadedFormationId}
          onSave={onFormationSave}
          onLoad={onFormationLoad}
          onDelete={onFormationDelete}
          onCopy={onFormationCopy}
          addToSequence={addToSequence}
        />
   ```

- [ ] **Step 5: `App.jsx`: propsy szyku**

W `formationProps` usuń klucze: `formationCounts, onFormationCountChange, onFlyerSelect,`
`flyerOffset, onFlyerOffsetChange, flyerDt, onFlyerDtChange, onFollowLeader, offLeader,`
`onAllFlyersToggle`. Pod `formationProps` dodaj:

```js
  // Szyk i przełącznik flyera mieszkają w dolnym pasku (pasek-boczny, B1–B2).
  const szykProps = {
    formationCounts: FORMATION_COUNTS,
    formationCount: count,
    onFormationCountChange: setFormationCount,
    activeFlyer,
    flyerOffset: flyers[activeFlyer].offset,
    onFlyerOffsetChange: (offset) => setFlyerOffset(activeFlyer, offset),
    flyerDt: flyers[activeFlyer].dt ?? 0,
    onFlyerDtChange: (dt) => setFlyerDt(activeFlyer, dt),
    onFollowLeader: followLeaderAction,
    offLeader: offLeaderFlyers(flyers, trackIds),
    locked: mode === 'step',
  };
  const flyerSwitch = {
    count,
    activeFlyer,
    allFlyers,
    colors: FLYER_COLORS,
    onSelect: setActiveFlyer,
    onAllToggle: toggleAllFlyers,
  };
```

W `<TrackBar …>`, pod `sequenceBar={sequenceBar}`:

```jsx
        szykProps={szykProps}
        flyerSwitch={flyerSwitch}
```

- [ ] **Step 6: CSS**

1. W `src/styles/tokens.css` reguła `.trackbar__head .btn { margin-left: auto; flex: none; }`
   rozepchnęłaby każdy przycisk przełącznika flyera. Zawęź ją:
   ```css
   .trackbar__head .trackbar__toggle {
     margin-left: auto;
     flex: none;
   }
   ```
2. Dopisz pod regułą `.trackbar__toggle`:
   ```css
   /* Przełącznik flyera w nagłówku paska (pasek-boczny, B2). */
   .flyerswitch {
     display: flex;
     flex-wrap: wrap;
     align-items: center;
     gap: 4px;
   }

   .flyerswitch__dot {
     display: inline-block;
     width: 0.6em;
     height: 0.6em;
     border-radius: 50%;
     margin-right: 0.4em;
   }

   /* Zakładka „Szyk": liczba flyerów, miejsce w szyku i „Za liderem" obok siebie. */
   .trackbar__tabcontent--szyk {
     display: grid;
     grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
     gap: 12px 28px;
     align-content: start;
   }
   ```

- [ ] **Step 7: Testy**

Run: `npm run lint && npm run test:front && npx playwright test e2e/sequence.spec.js e2e/studio.spec.js`
Expected:
- lint czysty;
- testy jednostkowe PASS;
- e2e PASS, w tym przepisany test z kroku 1.

- [ ] **Step 8: Commit**

```bash
git add src/ui/SzykTab.jsx src/ui/TrackBar.jsx src/ui/ControlPanel.jsx src/App.jsx src/styles/tokens.css e2e/sequence.spec.js
git commit -m "Panel: szyk i przełącznik flyera w dolnym pasku, zakładka „Szyk” (B1, B2)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Szkielet panelu — zakładki, zwijanie, pełna wysokość

Spełnia L1–L4, Z1, Z2, Z5 (Sekwencje i „+ Dodaj Figurę”) i X1–X3.

**Files:**
- Create: `src/ui/usePanelState.js`
- Modify (przepisany): `src/ui/ControlPanel.jsx`
- Delete: `src/ui/StatusBar.jsx`, `src/ui/QuickNav.jsx`
- Modify: `src/App.jsx` (`usePanelState`, `newSequence`, `openSequence`, `showFigureLibrary`,
  `formationProps`, `<ControlPanel>`)
- Modify: `src/styles/tokens.css` (panel, układ desktopu, telefon, usunięte `.fold`/`.status-bar`)
- Modify: `e2e/helpers.js` (`panelTab`)
- Test: `e2e/studio.spec.js`, `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `read`, `write` z `src/data/store.js`.
- Produces:
  - `PANEL_TABS = [['poses','Pozycje'], ['tracks','Tory'], ['figures','Figury'], ['sequences','Sekwencje']]`
    i `usePanelState() → { tab, collapsed, setTab(id), setCollapsed(bool) }` (klucz
    `localStorage` `tunnel.panel`);
  - `ControlPanel({ open, tab, onTabChange, collapsed, onCollapsedChange, dirty, poseProps, trackProps, formationProps, sequenceProps })`;
  - zakładki `#panel-tab-<id>` (`role="tab"`), panele `#panel-<id>` (`role="tabpanel"`,
    `hidden`), pasek zwinięty `.panel__rail`, przyciski „Zwiń panel” i „Rozwiń panel”;
  - `panelTab(page, name)` w `e2e/helpers.js`.

- [ ] **Step 1: Pomocnik e2e i testy nowego układu (mają paść)**

W `e2e/helpers.js`, na końcu pliku:

```js
/**
 * Zakładka panelu bocznego (Pozycje / Tory / Figury / Sekwencje). Nazwa dostępna niesie
 * też licznik rekordów („Tory 5"), stąd dopasowanie początku, a zasięg `#panel` odcina
 * zakładki dolnego paska („Tor", „Pozycja ciała").
 */
export async function panelTab(page, name) {
  await page.locator('#panel').getByRole('tab', { name: new RegExp(`^${name}`) }).click();
}
```

W `e2e/studio.spec.js`:
- zmień import na `import { openStudio, panelTab } from './helpers.js';`;
- w `test.describe('studio', …)` dopisz dwa testy;
- w `test.describe('telefon', …)` dopisz trzeci.

```js
  test('panel stoi przez całą wysokość okna, pasek toru tylko pod sceną (L1)', async ({ page }) => {
    const vp = page.viewportSize();
    const panel = await page.locator('aside.panel').boundingBox();
    const bar = await page.locator('.trackbar').boundingBox();
    expect(panel.y).toBe(0);
    expect(panel.height).toBeGreaterThanOrEqual(vp.height - 1);
    // Kontrola negatywna: pasek toru nie wchodzi pod panel.
    expect(bar.x).toBeGreaterThanOrEqual(panel.x + panel.width - 1);
  });

  test('zwinięcie panelu zachowuje wpisaną nazwę i pamięta się po przeładowaniu (L2)', async ({ page }) => {
    await panelTab(page, 'Tory');
    const field = page.locator('input[placeholder="np. Carving dwa obroty"]');
    await field.fill('E2E w trakcie pisania');
    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await expect(field).toBeHidden();
    expect((await page.locator('aside.panel').boundingBox()).width).toBeLessThan(60);
    await page.locator('.panel__rail').getByRole('button', { name: /^Tory/ }).click();
    await expect(field).toHaveValue('E2E w trakcie pisania');

    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.getByRole('button', { name: 'Rozwiń panel' })).toBeVisible();
  });
```

W `test.describe('telefon', …)`:

```js
  test('szuflada na telefonie ma te same zakładki (L4)', async ({ page }) => {
    await openStudio(page);
    await page.locator('.hamburger').click();
    await panelTab(page, 'Tory');
    await expect(page.locator('#panel-tracks')).toBeVisible();
    // Zwijania do paska na telefonie nie ma.
    await expect(page.getByRole('button', { name: 'Zwiń panel' })).toBeHidden();
  });
```

Run: `npx playwright test e2e/studio.spec.js -g "L1|L2|L4"`
Expected: FAIL, bo nie ma zakładek panelu ani przycisku „Zwiń panel”.

- [ ] **Step 2: `src/ui/usePanelState.js`**

```js
import { useEffect, useState } from 'react';
import { read, write } from '../data/store.js';

/** Zakładki panelu bocznego w kolejności budowania (pasek-boczny, Z1). Id = poziom w `relations.js`. */
export const PANEL_TABS = [
  ['poses', 'Pozycje'],
  ['tracks', 'Tory'],
  ['figures', 'Figury'],
  ['sequences', 'Sekwencje'],
];

const KEY = 'tunnel.panel';

/**
 * Otwarta zakładka i zwinięcie panelu, pamiętane w przeglądarce (L2). Stan w `App`,
 * nie w panelu: otwarcie Sekwencji czy „+ Dodaj Figurę" przełączają zakładkę (Z5).
 * Pusty albo zepsuty zapis daje domyślne: rozwinięty panel na Pozycjach.
 */
export function usePanelState() {
  const [state, setState] = useState(() => {
    const saved = read(KEY, null);
    return {
      tab: PANEL_TABS.some(([id]) => id === saved?.tab) ? saved.tab : 'poses',
      collapsed: saved?.collapsed === true,
    };
  });
  useEffect(() => {
    write(KEY, state);
  }, [state]);
  return {
    tab: state.tab,
    collapsed: state.collapsed,
    setTab: (tab) => setState((s) => (s.tab === tab ? s : { ...s, tab })),
    setCollapsed: (collapsed) => setState((s) => (s.collapsed === collapsed ? s : { ...s, collapsed })),
  };
}
```

- [ ] **Step 3: `src/ui/ControlPanel.jsx` (cały plik)**

```jsx
import { CHAMBER } from '../scene/dimensions.js';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { SequenceEditor } from './SequenceEditor.jsx';
import { SavedSequences } from './SavedSequences.jsx';
import { confirmDelete } from './confirmDelete.js';
import { PANEL_TABS } from './usePanelState.js';

/** Kropka „niezapisane zmiany" przy zakładce (Z6) — `role="img"`, żeby czytnik przeczytał etykietę. */
const Dot = () => <span className="panel__dot" role="img" aria-label="niezapisane zmiany" />;

/**
 * Panel boczny = dodawanie i zapis czterech poziomów w kolejności budowania
 * (docs/superpowers/specs/2026-09-24-pasek-boczny-design.md): Pozycje → Tory →
 * Figury → Sekwencje. Edycja mieszka w dolnym pasku (`TrackBar`, także „Szyk"),
 * tu jest to, co masz w edytorze, zapis i biblioteka.
 *
 * Wszystkie cztery zakładki są zamontowane naraz (`hidden`, Z2), a zwinięcie to
 * klasa CSS (L2): wpisana nazwa przeżywa i przełączenie zakładki, i zwinięcie.
 * Na telefonie (≤720 px) panel to szuflada spod hamburgera, jak wcześniej — tam
 * `open` przełącza klasę, a zwijania do paska nie ma (CSS).
 */
export function ControlPanel({
  open,
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  dirty = {},
  poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave },
  trackProps: { tracks, onTrackSave, onTrackLoad, onTrackDelete, loadedTrackId, newOnly = false },
  formationProps: {
    locked = false,
    disciplines = [],
    onFormationCopy,
    addToSequence = null,
    formations,
    canSaveFormation,
    loadedFormationId,
    onFormationSave,
    onFormationLoad,
    onFormationDelete,
  },
  sequenceProps,
}) {
  const counts = {
    poses: poses.length,
    tracks: tracks.length,
    figures: formations.length,
    sequences: sequenceProps.saved.sequences.length,
  };
  const panelFor = (id) => ({
    role: 'tabpanel',
    id: `panel-${id}`,
    'aria-labelledby': `panel-tab-${id}`,
    className: 'panel__tabpanel',
    hidden: tab !== id,
  });

  return (
    <aside id="panel" className={`panel ${open ? 'panel--open' : ''} ${collapsed ? 'panel--collapsed' : ''}`}>
      <nav className="panel__rail" aria-label="Panel zwinięty">
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => onCollapsedChange(false)}
          aria-label="Rozwiń panel"
          title="Rozwiń panel"
        >
          &raquo;
        </button>
        {PANEL_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`panel__railtab ${tab === id ? 'panel__railtab--on' : ''}`}
            onClick={() => {
              onTabChange(id);
              onCollapsedChange(false);
            }}
          >
            {label}
            {dirty[id] && <Dot />}
          </button>
        ))}
      </nav>

      <div className="panel__full">
        <header className="panel__head">
          <div>
            <p className="panel__eyebrow">tunnel.lab</p>
            <h1 className="panel__title">
              Chamber <span className="panel__dims">&#8960; {(CHAMBER.radius * 2).toFixed(2)} m</span>
            </h1>
          </div>
          <button
            type="button"
            className="btn btn--icon panel__collapse"
            onClick={() => onCollapsedChange(true)}
            aria-label="Zwiń panel"
            title="Zwiń panel"
          >
            &laquo;
          </button>
        </header>

        <div className="panel__tabs" role="tablist" aria-label="Poziom">
          {PANEL_TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`panel-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              className={`panel__tab ${tab === id ? 'panel__tab--on' : ''}`}
              onClick={() => onTabChange(id)}
            >
              <span>{label}</span>
              <span className="panel__tabcount">
                {counts[id]}
                {dirty[id] && <Dot />}
              </span>
            </button>
          ))}
        </div>

        <div className="panel__body">
          <section {...panelFor('poses')}>
            {/*
              Klucz BEZ `pose.custom` — celowo. Jedyne przejście, w którym różni
              się tylko `custom`, to dolot katalogu z API podmieniający ten sam
              rekord na jego bazową kopię: remount w tym momencie zjadał tekst
              wpisywany w pierwszej sekundzie po starcie (i był źródłem flake'a
              e2e „zapisana pozycja..." — patrz handoff 2026-09-22).
            */}
            <SavePose key={[pose.id, pose.name, pose.category].join('|')} pose={pose} poses={poses} onSave={onPoseSave} />
            {pose.cues.length > 0 && (
              <div className="panel__section">
                <h3 className="panel__label panel__label--sub">Cue&rsquo;y</h3>
                <ul className="cues">
                  {pose.cues.map((cue) => (
                    <li key={cue}>{cue}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="panel__stack">
              {poses.map((p) => (
                <div key={p.id} className="row">
                  <button
                    type="button"
                    className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                    onClick={() => onPoseChange(p.id)}
                  >
                    {p.name}
                  </button>
                  {p.custom && (
                    <button
                      type="button"
                      className="btn btn--icon"
                      title="Usuń pozycję"
                      aria-label={`Usuń pozycję ${p.name}`}
                      onClick={() => confirmDelete(`pozycję "${p.name}"`) && onPoseDelete(p.id)}
                    >
                      &times;
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section {...panelFor('tracks')}>
            <SavedTracks
              tracks={tracks}
              loadedTrackId={loadedTrackId}
              onSave={onTrackSave}
              onLoad={onTrackLoad}
              onDelete={onTrackDelete}
              newOnly={newOnly}
            />
          </section>

          <section {...panelFor('figures')}>
            {locked && (
              <p className="panel__note panel__note--lock">
                Otwarty jest krok Sekwencji — Figury nie zapisujesz z kroku. Szyk i opóźnienia są w dolnym pasku,
                zakładka „Szyk”.
              </p>
            )}
            <SavedFormations
              formations={formations}
              disciplines={disciplines}
              canSave={canSaveFormation}
              locked={locked}
              loadedFormationId={loadedFormationId}
              onSave={onFormationSave}
              onLoad={onFormationLoad}
              onDelete={onFormationDelete}
              onCopy={onFormationCopy}
              addToSequence={addToSequence}
            />
          </section>

          <section {...panelFor('sequences')}>
            <SequenceEditor key={sequenceProps.editorKey} {...sequenceProps.editor} />
            <SavedSequences {...sequenceProps.saved} />
          </section>

          <p className="panel__hint">
            Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają waypoint &mdash; kulka nad
            waypointem zmienia jego wysokość. Poza uchwytami: przeciąganie obraca scenę, scroll przybliża.
          </p>
        </div>
      </div>
    </aside>
  );
}
```

- [ ] **Step 4: Usuń `StatusBar.jsx` i `QuickNav.jsx`**

```bash
git rm src/ui/StatusBar.jsx src/ui/QuickNav.jsx
grep -rn "StatusBar\|QuickNav" src   # oczekiwane: brak trafień
```

- [ ] **Step 5: `App.jsx`**

1. Import pod `import { Breadcrumbs } from './ui/Breadcrumbs.jsx';`:
   ```js
   import { usePanelState } from './ui/usePanelState.js';
   ```
2. Pod `const [panelOpen, setPanelOpen] = useState(false);`:
   ```js
   // Zakładka i zwinięcie panelu bocznego (pasek-boczny, L2/Z5) — tu, bo przełączają je też akcje edytora.
   const panel = usePanelState();
   ```
3. W `newSequence` i `openSequence`, zaraz po linii `if (!discardOk(…)) return;`:
   ```js
       panel.setTab('sequences');
   ```
4. `showFigureLibrary` (dziś szuka `#section-formacja`) zastąp:
   ```js
     const showFigureLibrary = () => panel.setTab('figures');
   ```
5. Z `formationProps` usuń klucze: `tunedWaypointNumber, waypointCount, changed, allFlyers,`
   `formationCount, flyerColors, activeFlyer`. Zostają: `locked, disciplines,`
   `onFormationCopy, addToSequence, formations, canSaveFormation, loadedFormationId,`
   `onFormationSave, onFormationLoad, onFormationDelete`.
6. `<ControlPanel …>`:
   ```jsx
        <ControlPanel
          open={panelOpen}
          tab={panel.tab}
          onTabChange={panel.setTab}
          collapsed={panel.collapsed}
          onCollapsedChange={panel.setCollapsed}
          dirty={{ poses: changed > 0, sequences: dirtySequence }}
          poseProps={poseProps}
          trackProps={trackProps}
          formationProps={formationProps}
          sequenceProps={sequenceProps}
        />
   ```

- [ ] **Step 6: CSS**

W `src/styles/tokens.css`:

1. **Blok `.panel`** (sekcja „--- Panel ---”) zastąp:
   ```css
   /* Panel boczny: nagłówek i zakładki stoją, przewija się tylko treść zakładki
      (`.panel__body`). Na desktopie siatka `.app` daje mu pełną wysokość okna (L1). */
   .panel {
     width: 300px;
     flex: none;
     min-height: 0;
     display: flex;
     flex-direction: column;
     background: color-mix(in srgb, var(--bg-mid) 92%, transparent);
     backdrop-filter: blur(12px);
     border-right: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
   }

   .panel__full {
     flex: 1;
     min-height: 0;
     display: flex;
     flex-direction: column;
   }

   .panel__head {
     display: flex;
     align-items: center;
     justify-content: space-between;
     gap: 10px;
     padding: 16px 16px 12px 20px;
   }
   ```
2. **`.panel__title`** zmień na `font-size: 20px; line-height: 1.1;` (reszta bez zmian).
   **`.panel__dims`** zastąp:
   ```css
   .panel__dims {
     font-family: var(--font-mono);
     font-size: 11px;
     font-weight: 400;
     color: var(--muted);
     margin-left: 6px;
   }
   ```
3. **Dopisz** pod `.panel__dims`:
   ```css
   /* Zakładki poziomów (Z1): Pozycje → Tory → Figury → Sekwencje. */
   .panel__tabs {
     display: grid;
     grid-template-columns: repeat(4, 1fr);
     padding: 0 12px;
     border-bottom: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
   }

   .panel__tab {
     display: grid;
     justify-items: center;
     gap: 2px;
     padding: 9px 2px 10px;
     margin-bottom: -1px;
     background: none;
     border: 0;
     border-bottom: 2px solid transparent;
     color: var(--muted);
     font: inherit;
     font-size: 12.5px;
     cursor: pointer;
   }

   .panel__tab:hover,
   .panel__tab--on {
     color: var(--suit);
   }

   .panel__tab--on {
     border-bottom-color: var(--air);
   }

   .panel__tabcount {
     display: inline-flex;
     align-items: center;
     gap: 4px;
     font-family: var(--font-mono);
     font-size: 10px;
   }

   /* Kropka niezapisanych zmian (Z6) — przy zakładce i w zwiniętym pasku. */
   .panel__dot {
     display: inline-block;
     width: 6px;
     height: 6px;
     border-radius: 50%;
     background: var(--warn);
   }

   .panel__body {
     flex: 1;
     min-height: 0;
     overflow-y: auto;
     padding: 14px 16px 18px 20px;
     display: flex;
     flex-direction: column;
     gap: 18px;
   }

   .panel__tabpanel {
     display: flex;
     flex-direction: column;
     gap: 18px;
     flex-shrink: 0;
   }

   /* `display: flex` wyżej wygrałby z samym atrybutem `hidden` (Z2). */
   .panel__tabpanel[hidden] {
     display: none;
   }

   /* Zwinięty panel (L2): wąski pasek z czterema pionowymi zakładkami. Tylko desktop —
      na telefonie panel i tak jest szufladą. Zawartość zostaje zamontowana. */
   .panel__rail {
     display: none;
   }

   @media (min-width: 721px) {
     .panel--collapsed {
       width: 46px;
     }

     .panel--collapsed .panel__full {
       display: none;
     }

     .panel--collapsed .panel__rail {
       display: flex;
       flex-direction: column;
       align-items: center;
       gap: 6px;
       padding: 14px 0;
     }
   }

   .panel__railtab {
     position: relative;
     width: 34px;
     padding: 12px 0;
     writing-mode: vertical-rl;
     transform: rotate(180deg);
     background: none;
     border: 1px solid transparent;
     border-radius: 9px;
     color: var(--muted);
     font: inherit;
     font-size: 12px;
     cursor: pointer;
   }

   .panel__railtab:hover,
   .panel__railtab--on {
     color: var(--suit);
   }

   .panel__railtab--on {
     border-color: color-mix(in srgb, var(--suit) 18%, transparent);
   }

   .panel__railtab .panel__dot {
     position: absolute;
     right: 6px;
     bottom: 6px;
   }

   /* Pełna wysokość panelu na desktopie (L1): `.workarea` znika z układu, `.app` jest
      siatką — panel w lewej kolumnie przez oba wiersze, scena i pasek toru w prawej.
      Banery (`.warning`) są `position: absolute`, więc siatka ich nie układa.
      Telefon (≤720 px) zostaje przy układzie kolumnowym z szufladą w `.workarea`. */
   @media (min-width: 721px) {
     .app {
       display: grid;
       grid-template-columns: auto minmax(0, 1fr);
       grid-template-rows: minmax(240px, 1fr) auto;
     }

     .workarea {
       display: contents;
     }

     .panel {
       grid-column: 1;
       grid-row: 1 / -1;
     }

     .scene-wrap {
       grid-column: 2;
       grid-row: 1;
       min-height: 0;
     }

     .trackbar {
       grid-column: 2;
       grid-row: 2;
     }
   }
   ```
4. **Usuń** bloki (poza panelem nikt ich nie używa):
   - `.fold > .panel__section > .panel__label--sub:first-child` z komentarzem nad nim;
   - wszystkie reguły `.fold`, `.fold__head…`, `.fold[open]…` z komentarzem „Sekcja
     zwijana najwyzszego poziomu…”;
   - sekcję `/* --- Status bar --- */` ze wszystkimi `.status-bar…`.

   Sprawdzenie: `grep -n "fold\|status-bar" src/styles/tokens.css` nie zwraca nic.
5. **Telefon**, w pierwszym `@media (max-width: 720px)`:
   - w regule `.panel { position: absolute; … }` zmień `padding: 16px; gap: 16px;` na
     `padding: 0; gap: 0;`;
   - usuń regułę `.panel__title { font-size: 22px; }`;
   - dopisz:
     ```css
       /* Zwijanie do paska jest tylko na desktopie (L2, L4). */
       .panel__collapse {
         display: none;
       }
     ```

- [ ] **Step 7: Przestaw istniejące e2e na zakładki**

1. **`e2e/studio.spec.js`**, test `'suwak strojenia liczy zmiany, Cofnij je zdejmuje'`:
   - zastąp komentarz nad pierwszym `expect` i oba `expect` na `.status-bar__changed`;
   - licznik stoi teraz w linii „Układasz waypoint …” nad osią czasu, widocznej przy każdej
     zakładce paska:
   ```js
    await expect(page.locator('.trackbar__now')).toContainText('1 zmiana');
   ```
   oraz (po Cofnij):
   ```js
    await expect(page.locator('.trackbar__now')).not.toContainText('zmian');
   ```
2. **`e2e/studio.spec.js`**, test `'zapisany tor trafia na listę…'`: pierwsza linia po
   `const name = …`:
   ```js
    await panelTab(page, 'Tory');
   ```
3. **`e2e/sequence.spec.js`**: import `import { openStudio, panelTab } from './helpers.js';`.
   Potem:
   - **Test „…opóźnienie P#2…”:**
     - przed pierwszym `page.getByRole('button', { name: trackName, exact: true }).click();`
       dopisz `await panelTab(page, 'Tory');`;
     - obie linie `page.locator('#section-formacja')` zamień na
       `page.locator('#panel-figures')`;
     - przed każdą z nich dopisz `await panelTab(page, 'Figury');`.
   - **`compose`:**
     ```js
     async function compose(page) {
       await panelTab(page, 'Sekwencje');
       await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
       await page.getByRole('button', { name: '+ Dodaj Figurę' }).click(); // Z5: przełącza na Figury
       await page.getByRole('button', { name: `Dodaj E2E FA ${stamp} do Sekwencji` }).click();
       await page.getByRole('button', { name: `Dodaj E2E FB ${stamp} do Sekwencji` }).click();
       await panelTab(page, 'Sekwencje');
       return page.getByRole('list', { name: 'Kroki sekwencji' });
     }
     ```
   - **Test „doklejony krok…”:**
     - przed pierwszym `Nowa sekwencja` dopisz `await panelTab(page, 'Sekwencje');`;
     - przed `Usuń Figurę E2E FA` dopisz `await panelTab(page, 'Figury');`.
   - **Test „Ctrl+Z przez wejście w krok 2-way…”:**
     ```js
    await openStudio(page); // katalog z Figurą 2-way
    await panelTab(page, 'Sekwencje');
    await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
    await page.getByRole('button', { name: '+ Dodaj Figurę' }).click();
    await page.getByRole('button', { name: `Dodaj E2E F2 ${stamp} do Sekwencji` }).click();
    await page.getByRole('button', { name: '✎ Otwórz', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Gdzie jesteś' })).toContainText('1.');
    await page.keyboard.press('Control+z'); // edytor wraca do 1-way sprzed wejścia
    await expect(page.locator('.trackbar__title')).toHaveText('Sekwencja');

    await panelTab(page, 'Figury');
    const figura = page.locator('#panel-figures');
    await figura.getByLabel('Nazwa Figury').fill(`E2E F1 ${stamp}`);
    const saveFigure = figura.getByRole('button', { name: 'Zapisz Figurę', exact: true });
    // Kontrola negatywna: bez wczytanego Toru Figury nie ma z czego zapisać.
    await expect(saveFigure).toBeDisabled();
    await panelTab(page, 'Tory');
    await page.getByRole('button', { name: `E2E A ${stamp}`, exact: true }).click();
    await expect(saveFigure).toBeEnabled();
     ```

- [ ] **Step 8: Testy**

Run: `npm run lint && npm run test:front && npx playwright test && npm run build`
Expected:
- lint czysty, jednostkowe PASS, build OK;
- całe e2e PASS, w tym L1, L2, L4 i telefon „startuje ze sceną…”.

- [ ] **Step 9: Commit**

```bash
git add -A src/ui/ControlPanel.jsx src/ui/usePanelState.js src/App.jsx src/styles/tokens.css e2e/helpers.js e2e/studio.spec.js e2e/sequence.spec.js
git commit -m "Panel: zakładki Pozycje → Tory → Figury → Sekwencje, zwijanie, pełna wysokość (L1–L4, Z1, Z2, Z5, X)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Karty „W edytorze”, szukajki, Ctrl+S i kropki zmian

Spełnia Z3, Z4, Z5 („Zapisz w Torach ›”) i Z6.

**Files:**
- Create: `src/ui/PoseLibrary.jsx`
- Modify (przepisane): `src/ui/SavePose.jsx`, `src/ui/SavedTracks.jsx`, `src/ui/SavedFormations.jsx`
- Modify: `src/ui/SequenceEditor.jsx` (klasa `card`, `data-save`)
- Modify: `src/ui/ControlPanel.jsx` (zakładka Pozycje, nowe propsy, Ctrl+S)
- Modify: `src/anim/formation.js` (`trackStates`)
- Modify: `src/App.jsx` (`trackState`, propsy kart, `dirty.tracks`)
- Modify: `src/styles/tokens.css`
- Test: `src/anim/formation.test.mjs`, `e2e/studio.spec.js`

**Interfaces:**
- Consumes: `ControlPanel`, `PANEL_TABS` i `panel.setTab` (Task 3).
- Produces:
  - `trackStates(flyers, trackIds, saved, start) → [{ id: string|null, dirty: boolean }]`
    w `src/anim/formation.js`;
  - `SavePose({ pose, poses, onSave, changed, where })`;
  - `PoseLibrary({ poses, poseId, onPick, onDelete })`;
  - `SavedTracks({ …dotychczasowe, flyerLabel, status: 'new'|'dirty'|'clean', trackIds })`;
  - `SavedFormations({ …dotychczasowe, count, flyerTracks: [{ label, dirty }], colors, onGoTrack(i), onGoSzyk() })`,
    a `addToSequence` dostaje pola `where` i `onBack`;
  - główny przycisk zapisu każdej karty ma atrybut `data-save`.

- [ ] **Step 1: Test `trackStates` (ma paść)**

Dopisz do `src/anim/formation.test.mjs` (i `trackStates` do importu z `./formation.js`):

```js
test('trackStates: zapisany, ruszony od startu, slot bez odniesienia', () => {
  const a = { clip: { id: 'a' } };
  const b = { clip: { id: 'b' } };
  // P#1 wczytany i nietknięty; P#2 ruszony od toru startowego (inny obiekt).
  assert.deepEqual(trackStates([a, b], ['tor-a', null], [a.clip], [undefined, { id: 'start' }]), [
    { id: 'tor-a', dirty: false },
    { id: null, dirty: true },
  ]);
  // Nowy slot przed efektem, który ustawia odniesienie: czysty, nie „zmiany niezapisane".
  assert.deepEqual(trackStates([a, b], [], [], []), [
    { id: null, dirty: false },
    { id: null, dirty: false },
  ]);
});
```

Run: `node --test src/anim/formation.test.mjs`
Expected: FAIL, `trackStates is not a function` (albo błąd importu).

- [ ] **Step 2: `trackStates` w `src/anim/formation.js`**

Pod `offLeaderFlyers`:

```js
/**
 * Stan Toru każdego flyera dla kart panelu (pasek-boczny, Z3/Z6): id zapisanego rekordu
 * (albo `null`) i czy edytor odszedł od odniesienia — tego samego, którego pilnuje
 * `beforeunload` w `App` (zapisany tor, a przed zapisem tor startowy). Slot bez
 * odniesienia (świeży flyer, zanim efekt je ustawi) liczy się jako czysty.
 */
export function trackStates(flyers, trackIds, saved, start) {
  return flyers.map((f, i) => {
    const ref = saved[i] ?? start[i];
    return { id: trackIds[i] ?? null, dirty: ref !== undefined && f.clip !== ref };
  });
}
```

Run: `node --test src/anim/formation.test.mjs`
Expected: PASS.

- [ ] **Step 3: Testy e2e kart i Ctrl+S (mają paść)**

W `e2e/studio.spec.js`, w teście `'suwak strojenia liczy zmiany, Cofnij je zdejmuje'` pod
`await expect(page.locator('.trackbar__now')).toContainText('1 zmiana');` dopisz:

```js
    // Karta Pozycji mówi to samo, a zakładka ma kropkę zmian (Z3, Z6).
    await expect(page.locator('#panel-poses .pill')).toHaveText('1 zmiana');
    await expect(page.locator('#panel-tab-poses .panel__dot')).toBeVisible();
```

a na końcu testu:

```js
    await expect(page.locator('#panel-poses .pill')).toHaveText('bez zmian');
    await expect(page.locator('#panel-tab-poses .panel__dot')).toHaveCount(0);
```

W `test.describe('studio', …)` dopisz:

```js
  test('Ctrl+S zapisuje Tor z karty — także przy zwiniętym panelu (Z4)', async ({ page }) => {
    const name = `E2E ctrl-s ${Date.now()}`;
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await panelTab(page, 'Tory');
    const rows = page.locator('#panel-tracks .row');
    const before = await rows.count();

    // Kontrola negatywna: pusta nazwa = wyłączony przycisk, Ctrl+S nic nie zapisuje.
    await page.keyboard.press('Control+s');
    await expect(rows).toHaveCount(before);

    await page.fill('input[placeholder="np. Carving dwa obroty"]', name);
    await page.getByRole('button', { name: 'Zwiń panel' }).click();
    await page.keyboard.press('Control+s');
    await page.getByRole('button', { name: 'Rozwiń panel' }).click();
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toBeVisible();
    await expect(page.locator('#panel-tracks .pill')).toHaveText('bez zmian');

    page.on('dialog', (d) => d.accept());
    await page.getByRole('button', { name: `Usuń tor ${name}` }).click();
    await expect(page.getByRole('button', { name: `${name} · w edytorze` })).toHaveCount(0);
  });
```

Run: `npx playwright test e2e/studio.spec.js -g "Ctrl\\+S|suwak strojenia"`
Expected: FAIL, bo nie ma `.pill` ani Ctrl+S.

- [ ] **Step 4: `src/ui/SavePose.jsx` (cały plik)**

```jsx
import { useState } from 'react';
import { CATEGORIES } from '../poses/schema.js';
import { saveMode } from '../data/saveMode.js';
import { exportPoseSource } from '../poses/store.js';
import { changesLabel } from './PoseTuner.jsx';

/**
 * Karta „W edytorze" zakładki Pozycje (pasek-boczny, Z3): pozycja zaznaczonego
 * waypointu, ile kątów w niej ruszono, nazwa, kategoria i zapis.
 *
 * Zapis idzie do bazy; "Eksportuj plik" daje gotową treść do wklejenia
 * w poses/<kategoria>/ — dopiero tam pozycja staje się wersjonowana w repo.
 */
export function SavePose({ pose, poses, onSave, changed = 0, where = '' }) {
  /*
   * Wybranie pozycji z katalogu wypełnia pole jej nazwą, więc poprawienie
   * istniejącej pozycji jest domyślnym zachowaniem, a nie przypadkiem trafionym
   * przez wpisanie tej samej nazwy. Reset idzie przez `key` na komponencie
   * (id, nazwa, kategoria) — suwaki tych pól nie ruszają, więc wpisany tekst
   * nie jest zjadany, a pierwszy render nie pokazuje nazwy poprzedniej pozycji.
   */
  const [name, setName] = useState(pose.custom ? pose.name : '');
  const [category, setCategory] = useState(pose.category);
  const [exported, setExported] = useState(false);
  // Jak w SavedTracks: zapis w toku blokuje przycisk przed podwójnym POST-em.
  const [saving, setSaving] = useState(false);

  /*
   * Zapis jest upsertem po nazwie (patrz `saveMode`), więc przycisk musi
   * powiedzieć, czy aktualizuje oglądaną pozycję, czy nadpisze inną.
   */
  const loadedId = pose.custom ? pose.id : null;
  const mode = name.trim() ? saveMode(name, poses, loadedId) : 'new';
  const hit = poses.find((p) => p.mine !== false && (p.name ?? '').trim() === name.trim());
  const LABEL = {
    new: 'Zapisz nową',
    update: 'Aktualizuj',
    overwrite: `Nadpisz „${hit?.name ?? ''}”`,
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać pozycję „${hit.name}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed, category);
    } catch {
      // Baner z kopią awaryjną ustawia `savePose` w App — tu wystarczy nie
      // przepuścić nieobsłużonej obietnicy, tak jak w zapisie toru.
    } finally {
      setSaving(false);
    }
  };

  const exportFile = async () => {
    const text = exportPoseSource(pose);
    try {
      await navigator.clipboard.writeText(text);
      setExported('ok');
    } catch {
      console.log(text);
      setExported('fail');
    }
    setTimeout(() => setExported(false), 1600);
  };

  return (
    <section className="panel__section card" aria-label="Pozycja w edytorze">
      <p className="panel__label">W edytorze{where ? ` · ${where}` : ''}</p>
      <div className="card__title">
        <p className="card__name">{pose.name ?? pose.id}</p>
        <span className={`pill ${changed ? 'pill--dirty' : ''}`}>{changed ? changesLabel(changed) : 'bez zmian'}</span>
      </div>

      <input
        type="text"
        className="input"
        placeholder="np. Sit fly, Back fly, Forward"
        aria-label="Nazwa pozycji"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />

      <div className="panel__row" role="group" aria-label="Kategoria">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            className={`btn btn--sm ${c === category ? 'btn--on' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="panel__row">
        <button
          type="button"
          data-save
          className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
          onClick={save}
          disabled={!name.trim() || saving}
          title={mode === 'overwrite' ? 'Nazwa należy do innej zapisanej pozycji — zapis ją nadpisze' : undefined}
        >
          {saving ? 'Zapisywanie…' : LABEL[mode]}
        </button>
        <button type="button" className="btn btn--sm" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>

      {pose.cues.length > 0 && (
        <details className="card__more">
          <summary className="panel__label">Cue&rsquo;y · {pose.cues.length}</summary>
          <ul className="cues">
            {pose.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
```

- [ ] **Step 5: `src/ui/PoseLibrary.jsx`**

```jsx
import { useState } from 'react';
import { confirmDelete } from './confirmDelete.js';

/**
 * Biblioteka zakładki Pozycje (pasek-boczny, Z3): szukajka i katalog. Klik ustawia
 * pozycję na zaznaczonym waypoincie — jak dotąd, to nadal główny ruch przy układaniu toru.
 */
export function PoseLibrary({ poses, poseId, onPick, onDelete }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? poses.filter((p) => (p.name ?? p.id).toLowerCase().includes(q)) : poses;

  return (
    <section className="panel__section" aria-label="Biblioteka pozycji">
      <p className="panel__label">Biblioteka · {poses.length}</p>
      <input
        type="search"
        className="input"
        placeholder="Szukaj pozycji"
        aria-label="Szukaj pozycji"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="panel__stack">
        {shown.map((p) => (
          <div key={p.id} className="row">
            <button
              type="button"
              className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
              onClick={() => onPick(p.id)}
            >
              {p.name}
            </button>
            {p.custom && (
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń pozycję"
                aria-label={`Usuń pozycję ${p.name}`}
                onClick={() => confirmDelete(`pozycję "${p.name}"`) && onDelete(p.id)}
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="panel__note">Klik ustawia pozycję na zaznaczonym waypoincie.</p>
    </section>
  );
}
```

- [ ] **Step 6: `src/ui/SavedTracks.jsx` (cały plik)**

```jsx
import { useState } from 'react';
import { saveMode, slugTaken } from '../data/saveMode.js';
import { confirmDelete } from './confirmDelete.js';

const STATUS = { new: 'niezapisany', dirty: 'zmiany niezapisane', clean: 'bez zmian' };

/**
 * Zakładka Tory (pasek-boczny, Z3): na górze Tor aktywnego flyera i jego zapis,
 * pod spodem biblioteka. Wczytanie wchodzi w historię edycji, więc Ctrl+Z wraca
 * do toru sprzed kliknięcia.
 */
export function SavedTracks({
  tracks,
  loadedTrackId,
  onSave,
  onLoad,
  onDelete,
  newOnly = false,
  flyerLabel = null,
  status = 'new',
  trackIds = [],
}) {
  const [name, setName] = useState('');
  // Zapis w toku blokuje przycisk: drugi klik przed odpowiedzią serwera
  // wysyłał drugi POST na ten sam slug.
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');

  /*
   * Serwer robi upsert po nazwie, więc to ona decyduje, czy zapis nadpisze
   * istniejący tor. Nazwy nie czyścimy po zapisie: zapisany tor jest od tej
   * chwili wczytany, więc kolejne kliknięcie to aktualizacja.
   */
  // W kroku Sekwencji oryginału nie ruszamy (S3, spec Sekwencji ustalenie 10): tylko nowa nazwa.
  const mode = newOnly ? 'new' : name.trim() ? saveMode(name, tracks, loadedTrackId) : 'new';
  // Po kluczu serwera, nie po dosłownej nazwie: „tor a" trafia w slug „Tor A" i upsert nadpisałby oryginał.
  const taken = newOnly && Boolean(name.trim()) && slugTaken(name, tracks);
  const hit = tracks.find((t) => t.mine !== false && (t.label ?? '').trim() === name.trim());
  const LABEL = {
    new: newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };
  const loaded = tracks.find((t) => t.id === loadedTrackId);
  const q = query.trim().toLowerCase();
  const shown = q ? tracks.filter((t) => (t.label ?? '').toLowerCase().includes(q)) : tracks;
  // Przy formacji: którzy flyerzy mają ten Tor w edytorze (Z3).
  const holders = (id) => (trackIds.length > 1 ? trackIds.flatMap((x, i) => (x === id ? [`P#${i + 1}`] : [])) : []);

  // Wczytanie wypełnia pole nazwą toru — inaczej domyślnym zachowaniem był duplikat.
  const load = (t) => {
    onLoad(t);
    setName(t.label);
  };

  // Czekamy na zapis, zanim cokolwiek zmienimy: `onSave` rzuca przy nieudanym
  // zapisie (banner w App.jsx go pokazuje), a czyste pole przy fiasku
  // czytałoby się jak sukces, którego nie było.
  const save = async () => {
    const trimmed = name.trim();
    // `taken` też tu: Enter w polu omija wyłączony przycisk, a upsert po nazwie nadpisałby oryginał.
    if (!trimmed || saving || taken) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać tor „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
    } catch {
      // Błąd już trafił do bannera przez stan w App.jsx — tu nic więcej
      // nie robimy, tylko zostawiamy wpisaną nazwę do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="panel__section card" aria-label="Tor w edytorze">
        <p className="panel__label">W edytorze · {flyerLabel ? `Tor flyera ${flyerLabel}` : 'Tor'}</p>
        <div className="card__title">
          <p className="card__name">{loaded?.label ?? 'Nowy tor'}</p>
          <span className={`pill ${status === 'clean' ? '' : 'pill--dirty'}`}>{STATUS[status]}</span>
        </div>
        <input
          type="text"
          className="input"
          placeholder="np. Carving dwa obroty"
          aria-label="Nazwa toru"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <div className="panel__row">
          <button
            type="button"
            data-save
            className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
            onClick={save}
            disabled={!name.trim() || saving || taken}
            title={mode === 'overwrite' ? 'Nazwa należy do innego zapisanego toru — zapis go nadpisze' : undefined}
          >
            {saving ? 'Zapisywanie…' : LABEL[mode]}
          </button>
        </div>
        {newOnly && (
          <p className="panel__note">
            W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.
            {taken ? ' Ta nazwa jest zajęta.' : ''}
          </p>
        )}
      </section>

      <section className="panel__section" aria-label="Biblioteka torów">
        <p className="panel__label">Biblioteka · {tracks.length}</p>
        {tracks.length > 0 && (
          <input
            type="search"
            className="input"
            placeholder="Szukaj toru"
            aria-label="Szukaj toru"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <div className="panel__stack">
          {shown.map((t) => (
            <div key={t.id} className="row">
              <button type="button" className="btn row__main" onClick={() => load(t)}>
                {t.label}
                {t.id === loadedTrackId ? ' · w edytorze' : ''}
                {holders(t.id).length > 0 && <span className="row__meta">{holders(t.id).join(', ')}</span>}
              </button>
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń tor"
                aria-label={`Usuń tor ${t.label}`}
                onClick={() => confirmDelete(`tor "${t.label}"`) && onDelete(t.id)}
              >
                &times;
              </button>
            </div>
          ))}
        </div>
        {tracks.length === 0 && <p className="panel__note">Brak zapisanych torów.</p>}
      </section>
    </>
  );
}
```

- [ ] **Step 7: `src/ui/SavedFormations.jsx` (cały plik)**

```jsx
import { useState } from 'react';
import { saveMode } from '../data/saveMode.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { confirmDelete } from './confirmDelete.js';

const COUNTS = ['all', 1, 2, 4];

/**
 * Zakładka Figury (pasek-boczny, Z3; w kodzie: formacje). Na górze Figura w edytorze:
 * Tory flyerów z ich stanem, nazwa, kod, grupa, dyscypliny i zapis. Pod spodem
 * biblioteka z filtrami grupy i liczby flyerów, `{n}-way` w wierszu, „Kopiuj" przy
 * cudzych, × tylko przy własnych. Trafienie nazwy liczy się wyłącznie wśród WŁASNYCH
 * (`mine !== false`) — cudzej Figury nie aktualizujesz, tylko kopiujesz (spec Sekwencji,
 * ustalenie 8). „+" wstawia Figurę jako krok otwartej Sekwencji, po zaznaczonym kroku.
 */
export function SavedFormations({
  formations,
  disciplines = [],
  canSave,
  locked = false,
  loadedFormationId,
  onSave,
  onLoad,
  onDelete,
  onCopy,
  addToSequence = null,
  count = 1,
  flyerTracks = [],
  colors = [],
  onGoTrack,
  onGoSzyk,
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [group, setGroup] = useState('free');
  const [disc, setDisc] = useState([]);
  const [saving, setSaving] = useState(false);
  const [groupFilter, setGroupFilter] = useState('all');
  const [countFilter, setCountFilter] = useState('all');

  const trimmed = name.trim();
  const mode = trimmed ? saveMode(name, formations, loadedFormationId) : 'new';
  const hit = formations.find((f) => f.mine !== false && (f.label ?? '').trim() === trimmed);
  const loaded = formations.find((f) => f.id === loadedFormationId);
  const LABEL = {
    // NIE „Zapisz nową…" — podciąg „Zapisz nową" to przycisk zapisu POZYCJI (e2e szuka po podciągu).
    // Wczytana cudza Figura zapisuje się jako własna (spec Sekwencji, ustalenie 19).
    new: loaded?.mine === false ? 'Zapisz jako moją Figurę' : 'Zapisz Figurę',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };

  const shown = formations.filter(
    (f) => (groupFilter === 'all' || f.group === groupFilter) && (countFilter === 'all' || f.count === countFilter)
  );

  // Wczytanie wypełnia wszystkie pola rekordu — inaczej zapis tuż po nim gubiłby kod,
  // grupę i dyscypliny (E5: to samo, co naprawia `useLibrary.saveFormation`).
  const load = (f) => {
    onLoad(f);
    setName(f.label);
    setCode(f.code ?? '');
    setGroup(f.group ?? 'free');
    setDisc(f.disciplines ?? []);
  };
  const toggleDisc = (slug) => setDisc((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

  const save = async () => {
    if (!trimmed || saving || !canSave || locked) return;
    if (
      mode === 'overwrite' &&
      !window.confirm(`Nadpisać Figurę „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave({ name: trimmed, code: code.trim(), group, disciplines: disc });
    } catch {
      // Błąd (także 409 przy zmianie liczby flyerów) trafia do bannera w App.jsx — pola zostają do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="panel__section card" aria-label="Figura w edytorze">
        <p className="panel__label">W edytorze · {count}-way</p>
        <div className="card__title">
          <p className="card__name">
            {loaded ? (loaded.code ? `${loaded.code} · ${loaded.label}` : loaded.label) : 'Nowa Figura'}
          </p>
          {/* ponytail: bez „zmiany niezapisane" — zmian szyku nikt dziś nie śledzi (spec Z6). */}
          <span className="pill">{loaded ? 'z biblioteki' : 'niezapisana'}</span>
        </div>
        {locked ? (
          <p className="panel__note panel__note--lock">Otwarty jest krok Sekwencji — Figury nie zapisujesz z kroku.</p>
        ) : (
          <ul className="flyertracks" aria-label="Tory flyerów">
            {flyerTracks.map((t, i) => (
              <li key={i} className="flyertracks__row">
                <span className="flyertracks__dot" style={{ background: colors[i % colors.length] }} aria-hidden="true" />
                <span className="flyertracks__p">P#{i + 1}</span>
                <span className={`flyertracks__name ${t.label ? '' : 'flyertracks__name--none'}`}>
                  {t.label ?? 'tor niezapisany'}
                </span>
                {t.label ? (
                  <span className="flyertracks__state">{t.dirty ? 'zmiany' : 'zapisany'}</span>
                ) : (
                  <button type="button" className="linkbtn" onClick={() => onGoTrack(i)}>
                    Zapisz w Torach ›
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <input
          type="text"
          className="input"
          placeholder="np. Diament czwórkowy"
          aria-label="Nazwa Figury"
          value={name}
          disabled={locked}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <div className="grid2">
          <input
            type="text"
            className="input"
            placeholder="Kod, np. S-1"
            aria-label="Kod Figury"
            value={code}
            disabled={locked}
            onChange={(e) => setCode(e.target.value)}
          />
          <select
            className="input"
            aria-label="Grupa Figury"
            value={group}
            disabled={locked}
            onChange={(e) => setGroup(e.target.value)}
          >
            {FIGURE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {FIGURE_GROUP_LABELS[g]}
              </option>
            ))}
          </select>
        </div>
        <div className="chips" role="group" aria-label="Dyscypliny Figury">
          {disciplines.map((d) => (
            <button
              key={d.slug}
              type="button"
              className={`chip ${disc.includes(d.slug) ? 'chip--on' : ''}`}
              aria-pressed={disc.includes(d.slug)}
              disabled={locked}
              onClick={() => toggleDisc(d.slug)}
            >
              {d.name}
            </button>
          ))}
        </div>

        <div className="panel__row">
          <button
            type="button"
            data-save
            className={`btn btn--sm ${mode === 'overwrite' ? 'btn--warn' : ''}`}
            onClick={save}
            disabled={!trimmed || saving || !canSave || locked}
            title={
              locked
                ? 'Figury nie zapisujesz z kroku Sekwencji — wróć do Sekwencji'
                : !canSave
                  ? 'Zapisz najpierw tor każdego flyera — Figura spina zapisane tory.'
                  : mode === 'overwrite'
                    ? 'Nazwa należy do innej Twojej Figury — zapis ją nadpisze'
                    : undefined
            }
          >
            {saving ? 'Zapisywanie…' : LABEL[mode]}
          </button>
        </div>
        {!canSave && !locked && (
          <p className="panel__note">Figura spina zapisane Tory — zapisz najpierw tor każdego flyera.</p>
        )}
        <p className="panel__note">
          Szyk i opóźnienia ustawiasz w dolnym pasku, zakładka{' '}
          <button type="button" className="linkbtn" onClick={onGoSzyk}>
            Szyk
          </button>
          .
        </p>
      </section>

      <section className="panel__section" aria-label="Biblioteka Figur">
        {addToSequence && (
          <div className="strip">
            <span>„+” wstawia {addToSequence.where}</span>
            <button type="button" className="linkbtn" onClick={addToSequence.onBack}>
              Sekwencja ›
            </button>
          </div>
        )}
        <p className="panel__label">Biblioteka · {formations.length}</p>
        <div className="chips" role="group" aria-label="Filtr grupy">
          {['all', ...FIGURE_GROUPS].map((g) => (
            <button
              key={g}
              type="button"
              className={`chip ${groupFilter === g ? 'chip--on' : ''}`}
              aria-pressed={groupFilter === g}
              onClick={() => setGroupFilter(g)}
            >
              {g === 'all' ? 'Wszystkie' : FIGURE_GROUP_LABELS[g]}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Filtr liczby flyerów">
          {COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              className={`chip ${countFilter === c ? 'chip--on' : ''}`}
              aria-pressed={countFilter === c}
              onClick={() => setCountFilter(c)}
            >
              {c === 'all' ? 'Wszystkie' : `${c}-way`}
            </button>
          ))}
        </div>

        {shown.length > 0 && (
          <div className="panel__stack">
            {shown.map((f) => (
              <div key={f.id} className="row">
                <button type="button" className="btn row__main figrow" onClick={() => load(f)}>
                  <span className="figrow__label">
                    {f.code ? `${f.code} · ${f.label}` : f.label}
                    {f.id === loadedFormationId ? ' · w edytorze' : ''}
                  </span>
                  <span className="figrow__meta">
                    {f.count}-way · {FIGURE_GROUP_LABELS[f.group] ?? f.group}
                    {f.mine === false ? ' · katalog' : ''}
                  </span>
                </button>
                {addToSequence && (
                  <button
                    type="button"
                    className="btn btn--icon"
                    aria-label={`Dodaj ${f.label} do Sekwencji`}
                    title={addToSequence.titleFor(f)}
                    disabled={!addToSequence.canAdd(f)}
                    onClick={() => addToSequence.onAdd(f)}
                  >
                    +
                  </button>
                )}
                {f.mine === false ? (
                  <button type="button" className="btn btn--sm btn--fit" onClick={() => onCopy(f.id)}>
                    Kopiuj
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--icon"
                    title="Usuń Figurę"
                    aria-label={`Usuń Figurę ${f.label}`}
                    onClick={() => confirmDelete(`Figurę "${f.label}"`) && onDelete(f.id)}
                  >
                    &times;
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
```

- [ ] **Step 8: `SequenceEditor.jsx`**

1. Oba korzenie komponentu (`<div className="panel__section">` w gałęzi `!sequence` i
   `<div className="panel__section seq">`) dostają klasę `card`: `"panel__section card"` i
   `"panel__section seq card"`.
2. Przycisk zapisu (ten z `onClick={save}`) dostaje atrybut `data-save`.

- [ ] **Step 9: `ControlPanel.jsx`: karta Pozycji, propsy, Ctrl+S**

1. Importy:
   ```js
   import { useEffect } from 'react';
   import { PoseLibrary } from './PoseLibrary.jsx';
   ```
   Usuń import `confirmDelete` (używa go teraz `PoseLibrary`).
2. Destrukturyzacja:
   - `poseProps: { pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave, changed = 0, where = '' }`;
   - do `trackProps` dopisz `flyerLabel = null, status = 'new', trackIds = []`;
   - do `formationProps` dopisz `count = 1, flyerTracks = [], colors = [], onGoTrack, onGoSzyk`.
3. Pod `panelFor` dopisz:
   ```js
     // Z4: Ctrl+S (⌘S) = główny przycisk zapisu otwartej zakładki, z jego strażnikami
     // (wyłączony przycisk nie reaguje na `click()`, nadpisanie dalej pyta). Działa też przy
     // zwiniętym panelu — karta jest zamontowana. `preventDefault` zawsze: bez tego
     // przeglądarka otwiera „Zapisz stronę".
     useEffect(() => {
       const onKeyDown = (e) => {
         if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
         e.preventDefault();
         document.querySelector(`#panel-${tab} [data-save]`)?.click();
       };
       window.addEventListener('keydown', onKeyDown);
       return () => window.removeEventListener('keydown', onKeyDown);
     }, [tab]);
   ```
4. Wnętrze `<section {...panelFor('poses')}>` zastąp:
   ```jsx
            {/* Klucz BEZ `pose.custom` — patrz historia pliku (flake „zapisana pozycja…", handoff 2026-09-22). */}
            <SavePose
              key={[pose.id, pose.name, pose.category].join('|')}
              pose={pose}
              poses={poses}
              onSave={onPoseSave}
              changed={changed}
              where={where}
            />
            <PoseLibrary poses={poses} poseId={poseId} onPick={onPoseChange} onDelete={onPoseDelete} />
   ```
5. `<SavedTracks …>` dostaje `flyerLabel={flyerLabel} status={status} trackIds={trackIds}`.
6. W `<section {...panelFor('figures')}>` usuń akapit `locked &&` (notka jest teraz w karcie
   Figury), a `<SavedFormations …>` dostaje
   `count={count} flyerTracks={flyerTracks} colors={colors} onGoTrack={onGoTrack} onGoSzyk={onGoSzyk}`.

- [ ] **Step 10: `App.jsx`**

1. Import: dopisz `trackStates` do `import { followLeader, offLeaderFlyers } from './anim/formation.js';`.
2. Nad `const poseProps = …` dopisz:
   ```js
     // Stan Toru każdego flyera dla kart panelu i kropki zmian (pasek-boczny, Z3/Z6).
     // eslint-disable-next-line react-hooks/refs -- odniesienia zmieniają się tylko razem z `flyers` (historia) albo `loadedTrackIds` (stan), więc render po nich i tak następuje; brak odniesienia liczy się jako czysty
     const trackState = trackStates(flyers, trackIds, savedClipByFlyer.current, startClipByFlyer.current);
     const trackStatus = (s) => (s.id == null ? 'new' : s.dirty ? 'dirty' : 'clean');
   ```
3. `poseProps` dostaje:
   ```js
     changed,
     where: `${count > 1 ? `P#${activeFlyer + 1} · ` : ''}waypoint ${selectedWaypoint + 1}`,
   ```
4. `trackProps` dostaje:
   ```js
     flyerLabel: count > 1 ? `P#${activeFlyer + 1}` : null,
     status: trackStatus(trackState[activeFlyer]),
     trackIds,
   ```
5. `formationProps` dostaje:
   ```js
     count,
     colors: FLYER_COLORS,
     flyerTracks: trackState.map((s) => ({ label: tracks.find((t) => t.id === s.id)?.label ?? null, dirty: s.dirty })),
     // „Zapisz w Torach ›" (Z5): zakładka Tory z tym flyerem aktywnym.
     onGoTrack: (i) => {
       setActiveFlyer(i);
       setAllFlyers(false);
       panel.setTab('tracks');
     },
     onGoSzyk: () => setTab('szyk'),
   ```
   W obiekcie `addToSequence` (obok `canAdd`, `titleFor`, `onAdd`) dopisz:
   ```js
             where: sequence.steps.length ? `po kroku ${sel + 1} w „${seqName}”` : `jako pierwszy krok „${seqName}”`,
             onBack: () => panel.setTab('sequences'),
   ```
   `seqName` jest zdefiniowane wyżej (`const seqName = seqRecord?.label ?? 'nowa';`). Jeśli
   `formationProps` stoi nad nim, przenieś definicję `seqName` nad `formationProps`.
6. `dirty` w `<ControlPanel>`:
   ```jsx
          dirty={{
            poses: changed > 0,
            // W otwartym kroku flyerzy są kroku — jego zmiany pokazuje kropka Sekwencji (Z6).
            tracks: mode !== 'step' && trackState.some((s) => s.dirty),
            sequences: dirtySequence,
          }}
   ```

- [ ] **Step 11: CSS**

Dopisz w `src/styles/tokens.css` pod blokiem `.panel__railtab .panel__dot`:

```css
/* Karta „W edytorze" na górze każdej zakładki panelu (pasek-boczny, Z3). */
.card {
  padding: 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--suit) 4%, var(--bg-mid));
  border: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
}

.card__title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.card__name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 15px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.card__more > summary {
  cursor: pointer;
}

.pill {
  flex: none;
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--suit) 18%, transparent);
  color: var(--muted);
  white-space: nowrap;
}

.pill--dirty {
  border-color: color-mix(in srgb, var(--warn) 55%, transparent);
  color: var(--warn);
}

.linkbtn {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: var(--air);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.flyertracks {
  list-style: none;
  display: grid;
  gap: 5px;
}

.flyertracks__row {
  display: grid;
  grid-template-columns: auto auto 1fr auto;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.flyertracks__dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.flyertracks__p,
.flyertracks__state {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
}

.flyertracks__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flyertracks__name--none {
  color: var(--warn);
}

/* Pasek „+ wstawia po kroku k" nad biblioteką Figur, gdy Sekwencja jest otwarta. */
.strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px dashed color-mix(in srgb, var(--air) 55%, transparent);
  font-size: 12px;
}

.strip .linkbtn {
  white-space: nowrap;
}

.row__meta {
  margin-left: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--muted);
}
```

- [ ] **Step 12: Testy**

Run: `npm run lint && npm run test:front && npx playwright test && npm run build`
Expected: wszystko PASS, w tym „Ctrl+S zapisuje Tor…” i rozszerzony test suwaka.

- [ ] **Step 13: Commit**

```bash
git add src/ui/SavePose.jsx src/ui/PoseLibrary.jsx src/ui/SavedTracks.jsx src/ui/SavedFormations.jsx src/ui/SequenceEditor.jsx src/ui/ControlPanel.jsx src/anim/formation.js src/anim/formation.test.mjs src/App.jsx src/styles/tokens.css e2e/studio.spec.js
git commit -m "Panel: karty „W edytorze”, szukajki, Ctrl+S i kropki zmian (Z3–Z6)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Linki i filtr powiązań

Spełnia R2–R6 i link „Tory tej Pozycji” z Z3.

**Files:**
- Modify: `src/data/relations.js`, `src/data/relations.test.mjs` (`aliveFilter`, `visibleRows`)
- Create: `src/ui/Relations.jsx` (`RelLinks`, `LibraryHead`, `FilterChip`)
- Modify: `src/ui/ControlPanel.jsx` (filtr, graf, liczby, `rel` dla list)
- Modify: `src/ui/PoseLibrary.jsx`, `src/ui/SavedTracks.jsx`, `src/ui/SavedFormations.jsx`,
  `src/ui/SavedSequences.jsx`, `src/ui/SavePose.jsx`
- Modify: `src/styles/tokens.css`
- Test: `e2e/studio.spec.js`

**Interfaces:**
- Consumes: `buildGraph`, `related`, `usedBy`, `madeOf`, `LEVELS` (Task 1) i `PANEL_TABS`
  (Task 3).
- Produces:
  - `aliveFilter(filter, lists) → filter | null`;
  - `visibleRows(list, visible) → list`;
  - `RelLinks({ graph, level, id, onGo(level, id, toLevel) })`;
  - `LibraryHead({ total, shown, source, onClear })`;
  - `FilterChip({ level, name, onClear })`;
  - każda lista biblioteki dostaje wymagany prop
    `rel = { visible: Set|null, source: id|null, links(id) → JSX, head(total, shown) → JSX }`;
  - `SavePose` dostaje `tracksCount`, `onShowTracks`;
  - wewnętrzna funkcja `ControlPanel`: `go(level, id, toLevel)`, a stan `filter`
    (`{ level, id } | null`) Task 6 czyta przez `filter`.

- [ ] **Step 1: Testy `aliveFilter` i `visibleRows` (mają paść)**

Dopisz do `src/data/relations.test.mjs` (i obie funkcje do importu):

```js
test('aliveFilter: filtr na usunięty rekord znika (R5)', () => {
  const lists = { poses: [{ id: 'belly' }], tracks: [], figures: [], sequences: [] };
  assert.deepEqual(aliveFilter({ level: 'poses', id: 'belly' }, lists), { level: 'poses', id: 'belly' });
  assert.equal(aliveFilter({ level: 'poses', id: 'usunieta' }, lists), null);
  assert.equal(aliveFilter(null, lists), null);
});

test('visibleRows: liczba to pokazane wiersze, nie rozmiar zbioru id (osierocony slug)', () => {
  const tracks = [{ id: 'a' }, { id: 'b' }];
  // Figura wskazuje „a" i usunięty „x": zbiór ma 2 id, ale wiersz jest jeden.
  assert.deepEqual(visibleRows(tracks, new Set(['a', 'x'])), [{ id: 'a' }]);
  assert.equal(visibleRows(tracks, null), tracks);
});
```

Run: `node --test src/data/relations.test.mjs`
Expected: FAIL, `aliveFilter is not a function`.

- [ ] **Step 2: Implementacja w `src/data/relations.js`**

Dopisz na końcu:

```js
/** Filtr powiązań `{ level, id }` na rekord, którego już nie ma w bibliotece, znika (R5). */
export const aliveFilter = (filter, lists) =>
  filter && lists[filter.level]?.some((r) => r.id === filter.id) ? filter : null;

/**
 * Rekordy listy widoczne pod filtrem (`visible` = Set id albo `null` — bez filtra).
 * Liczby na zakładkach liczą TE wiersze, nie rozmiar zbioru: Figura wskazująca usunięty
 * Tor daje id, którego na liście nie ma.
 */
export const visibleRows = (list, visible) => (visible ? list.filter((r) => visible.has(r.id)) : list);
```

Run: `node --test src/data/relations.test.mjs`
Expected: PASS (10 testów).

- [ ] **Step 3: Test e2e filtra (ma paść)**

W `e2e/studio.spec.js` import `import { api, makeTrack, drop } from './api.js';`, a w
`test.describe('studio', …)`:

```js
  test('filtr powiązań: Pozycja zostawia w Torach tylko swoje Tory, × go zdejmuje (R2, R3)', async ({ page }) => {
    const stamp = Date.now();
    const belly = await makeTrack(page, `E2E rel belly ${stamp}`, [[0, 1.2, 0]]); // stempel belly-neutral (api.js)
    const back = (
      await api(page, 'POST', '/clips/', {
        label: `E2E rel back ${stamp}`,
        data: {
          id: 'nowy',
          label: `E2E rel back ${stamp}`,
          closed: false,
          facing: 'fixed',
          waypoints: [{ t: 0, at: { x: 0, y: 1.2, z: 0 }, poseId: 'back-neutral' }],
        },
      })
    ).slug;
    try {
      await openStudio(page);
      const panel = page.locator('#panel');
      await panelTab(page, 'Pozycje');
      const row = panel.locator('.row', { has: page.getByRole('button', { name: 'Neutral Belly', exact: true }) });
      await row.getByRole('button', { name: /^w \d+ Tor/ }).click();

      await expect(panel.locator('.filterchip')).toContainText('Neutral Belly');
      await expect(panel.getByRole('tab', { name: /^Tory/ })).toHaveAttribute('aria-selected', 'true');
      await expect(panel.getByRole('button', { name: `E2E rel belly ${stamp}`, exact: true })).toBeVisible();
      // Kontrola negatywna: Tor bez tej Pozycji znika z listy.
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toHaveCount(0);

      await panel.getByRole('button', { name: 'Zdejmij filtr powiązań' }).click();
      await expect(panel.getByRole('button', { name: `E2E rel back ${stamp}`, exact: true })).toBeVisible();
    } finally {
      await drop(page, 'clips', belly);
      await drop(page, 'clips', back);
    }
  });
```

Run: `npx playwright test e2e/studio.spec.js -g "filtr powiązań"`
Expected: FAIL, bo nie ma linku „w n Torach”.

- [ ] **Step 4: `src/ui/Relations.jsx`**

```jsx
import { LEVELS, usedBy, madeOf } from '../data/relations.js';

// [1, 2–4, 5+] — „w 1 Torze / w 2 Torach", „‹ 1 Pozycja / 3 Pozycje / 5 Pozycji" (jak `stepsWord`).
const plural = (n, [one, few, many]) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

const DOWN = {
  tracks: ['Pozycja', 'Pozycje', 'Pozycji'],
  figures: ['Tor', 'Tory', 'Torów'],
  sequences: ['Figura', 'Figury', 'Figur'],
};
const UP = {
  poses: ['Torze', 'Torach', 'Torach'],
  tracks: ['Figurze', 'Figurach', 'Figurach'],
  figures: ['Sekwencji', 'Sekwencjach', 'Sekwencjach'],
};
const UNUSED = { poses: 'nieużyta', tracks: 'nieużyty', figures: 'nieużyta' };
const LEVEL_NAME = { poses: 'Pozycja', tracks: 'Tor', figures: 'Figura', sequences: 'Sekwencja' };
const WITH = { poses: 'Z tą Pozycją', tracks: 'Z tym Torem', figures: 'Z tą Figurą', sequences: 'Z tą Sekwencją' };

/**
 * Linki pod wierszem biblioteki (pasek-boczny, R2): w dół „‹ n …" (z czego to jest),
 * w górę „w n … ›" (kto tego używa). Klik ustawia filtr na ten rekord i przełącza
 * zakładkę w stronę linku — nie zmienia edytora (R4).
 */
export function RelLinks({ graph, level, id, onGo }) {
  const at = LEVELS.indexOf(level);
  const down = DOWN[level] ? madeOf(graph, level, id) : 0;
  const up = UP[level] ? usedBy(graph, level, id) : 0;
  return (
    <div className="rel">
      {down > 0 && (
        <button type="button" onClick={() => onGo(level, id, LEVELS[at - 1])} title="Pokaż, z czego to jest">
          ‹ {down} {plural(down, DOWN[level])}
        </button>
      )}
      {UP[level] &&
        (up > 0 ? (
          <button type="button" onClick={() => onGo(level, id, LEVELS[at + 1])} title="Pokaż, co tego używa">
            w {up} {plural(up, UP[level])} ›
          </button>
        ) : (
          <span className="rel__none">{UNUSED[level]}</span>
        ))}
    </div>
  );
}

/** Nagłówek biblioteki: liczba rekordów albo „Z tą Pozycją · n" z „pokaż wszystkie" (R3). */
export function LibraryHead({ total, shown, source = null, onClear }) {
  return (
    <div className="libhead">
      <p className="panel__label">{source ? `${WITH[source]} · ${shown}` : `Biblioteka · ${total}`}</p>
      {source && (
        <button type="button" className="linkbtn libhead__clear" onClick={onClear}>
          pokaż wszystkie
        </button>
      )}
    </div>
  );
}

/** Filtr powiązań nad zakładkami (R3): poziom, nazwa, ×. */
export function FilterChip({ level, name, onClear }) {
  return (
    <div className="filterchip" role="status">
      <span className="filterchip__level">{LEVEL_NAME[level]}</span>
      <span className="filterchip__name">{name}</span>
      <button
        type="button"
        className="filterchip__x"
        onClick={onClear}
        aria-label="Zdejmij filtr powiązań"
        title="Zdejmij filtr powiązań"
      >
        &times;
      </button>
    </div>
  );
}
```

- [ ] **Step 5: `ControlPanel.jsx`: filtr i `rel`**

1. Importy:
   ```js
   import { useEffect, useMemo, useState } from 'react';
   import { buildGraph, related, usedBy, aliveFilter, visibleRows } from '../data/relations.js';
   import { RelLinks, LibraryHead, FilterChip } from './Relations.jsx';
   ```
2. Nad komponentem:
   ```js
   // Nazwa rekordu w filtrze (R3), po poziomie.
   const NAME = {
     poses: (r) => r.name,
     tracks: (r) => r.label,
     figures: (r) => (r.code ? `${r.code} · ${r.label}` : r.label),
     sequences: (r) => r.label,
   };
   ```
3. Obiekt `counts` zastąp:
   ```js
     const sequences = sequenceProps.saved.sequences;
     const lists = { poses, tracks, figures: formations, sequences };
     const graph = useMemo(() => buildGraph({ tracks, formations, sequences }), [tracks, formations, sequences]);
     // Filtr powiązań (R3, R5): stan panelu — nie historia, nie localStorage; na usunięty rekord sam znika.
     const [rawFilter, setFilter] = useState(null);
     const filter = aliveFilter(rawFilter, lists);
     const go = (level, id, to) => {
       setFilter({ level, id });
       onTabChange(to);
     };
     const relFor = (level) => {
       const visible = filter ? related(graph, filter, level) : null;
       return {
         visible,
         source: filter?.level === level ? filter.id : null,
         links: (id) => <RelLinks graph={graph} level={level} id={id} onGo={go} />,
         head: (total, shown) => (
           <LibraryHead total={total} shown={shown} source={visible ? filter.level : null} onClear={() => setFilter(null)} />
         ),
       };
     };
     const rel = Object.fromEntries(PANEL_TABS.map(([id]) => [id, relFor(id)]));
     const counts = Object.fromEntries(PANEL_TABS.map(([id]) => [id, visibleRows(lists[id], rel[id].visible).length]));
     const filterSource = filter && lists[filter.level].find((r) => r.id === filter.id);
   ```
   Zmienna `sequences` przesłania teraz nazwę tylko wewnątrz komponentu. `SavedSequences`
   dalej dostaje `{...sequenceProps.saved}`.
4. Między `</header>` a `<div className="panel__tabs" …>`:
   ```jsx
        {filter && (
          <FilterChip level={filter.level} name={NAME[filter.level](filterSource)} onClear={() => setFilter(null)} />
        )}
   ```
5. Zakładka: klasa
   `className={`panel__tab ${tab === id ? 'panel__tab--on' : ''} ${rel[id].visible ? 'panel__tab--filtered' : ''}`}`.
6. Propsy list:
   - `<PoseLibrary … rel={rel.poses} />`;
   - `<SavedTracks … rel={rel.tracks} />`;
   - `<SavedFormations … rel={rel.figures} />`;
   - `<SavedSequences {...sequenceProps.saved} rel={rel.sequences} />`;
   - `<SavePose … tracksCount={usedBy(graph, 'poses', pose.id)} onShowTracks={() => go('poses', pose.id, 'tracks')} />`.

- [ ] **Step 6: Listy z `rel`**

Wzór wiersza (ten sam we wszystkich czterech listach): główny przycisk i linki w
`.row__body`, reszta przycisków za nim. Przykład w `PoseLibrary.jsx`:

- sygnatura `export function PoseLibrary({ poses, poseId, onPick, onDelete, rel })`;
- import `import { visibleRows } from '../data/relations.js';`.

```jsx
  const inFilter = visibleRows(poses, rel.visible);
  const shown = q ? inFilter.filter((p) => (p.name ?? p.id).toLowerCase().includes(q)) : inFilter;
```

nagłówek `<p className="panel__label">Biblioteka · {poses.length}</p>` zastąp
`{rel.head(poses.length, inFilter.length)}`, a wiersz:

```jsx
          <div key={p.id} className={`row ${rel.source === p.id ? 'row--source' : ''}`}>
            <div className="row__body">
              <button
                type="button"
                className={`btn row__main ${p.id === poseId ? 'btn--on' : ''}`}
                onClick={() => onPick(p.id)}
              >
                {p.name}
              </button>
              {rel.links(p.id)}
            </div>
            {p.custom && (
              <button
                type="button"
                className="btn btn--icon"
                title="Usuń pozycję"
                aria-label={`Usuń pozycję ${p.name}`}
                onClick={() => confirmDelete(`pozycję "${p.name}"`) && onDelete(p.id)}
              >
                &times;
              </button>
            )}
          </div>
```

Tak samo w pozostałych listach:
- **`SavedTracks.jsx`:**
  - prop `rel`;
  - `const inFilter = visibleRows(tracks, rel.visible);`, a `shown` liczone z `inFilter`;
  - `{rel.head(tracks.length, inFilter.length)}` w miejsce `<p className="panel__label">Biblioteka · …</p>`;
  - wiersz z `row--source`, `.row__body` i `{rel.links(t.id)}`.
- **`SavedFormations.jsx`:**
  - prop `rel`;
  - `shown` =
    `visibleRows(formations, rel.visible).filter((f) => (groupFilter === 'all' || f.group === groupFilter) && (countFilter === 'all' || f.count === countFilter))`
    (R6: AND);
  - nagłówek `{rel.head(formations.length, visibleRows(formations, rel.visible).length)}`;
  - wiersz z `row--source`, `.row__body` (w nim `figrow` i `{rel.links(f.id)}`).
- **`SavedSequences.jsx`:**
  - sygnatura `SavedSequences({ sequences, loadedId = null, onOpen, onDelete, onCopy, rel })`;
  - `const shown = visibleRows(sequences, rel.visible);`;
  - puste `sequences` zostawia „Brak zapisanych Sekwencji.”;
  - nad listą `{rel.head(sequences.length, shown.length)}`;
  - pusta lista pod filtrem pokazuje
    `<p className="panel__note">Ta rzecz nie jest jeszcze w żadnej Sekwencji.</p>`;
  - wiersze z `row--source`, `.row__body` i `{rel.links(s.id)}`.

W każdym z tych plików dopisz `import { visibleRows } from '../data/relations.js';`.

- [ ] **Step 7: `SavePose.jsx`: link „Tory tej Pozycji”**

Sygnatura: `export function SavePose({ pose, poses, onSave, changed = 0, where = '', tracksCount = 0, onShowTracks })`.
Nad blokiem `pose.cues.length > 0`:

```jsx
      {tracksCount > 0 ? (
        <button type="button" className="linkbtn" onClick={onShowTracks}>
          Tory tej Pozycji ({tracksCount}) ›
        </button>
      ) : (
        <p className="panel__note">Ta Pozycja nie jest jeszcze w żadnym Torze.</p>
      )}
```

- [ ] **Step 8: CSS**

Dopisz pod `.row__meta`:

```css
/* Wiersz biblioteki z linkami powiązań pod głównym przyciskiem (pasek-boczny, R2). */
.row__body {
  flex: 1;
  min-width: 0;
  display: grid;
}

.row > .btn--icon,
.row > .btn--fit {
  align-self: flex-start;
}

.row--source .row__main {
  box-shadow: inset 2px 0 0 var(--air);
}

.rel {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 2px 12px 4px;
}

.rel button {
  background: none;
  border: 0;
  padding: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--muted);
  text-decoration: underline dotted;
  text-underline-offset: 3px;
  cursor: pointer;
}

.rel button:hover,
.rel button:focus-visible {
  color: var(--suit);
}

.rel__none {
  font-family: var(--font-mono);
  font-size: 10px;
  color: color-mix(in srgb, var(--warn) 70%, var(--muted));
}

/* Filtr powiązań nad zakładkami (R3). */
.filterchip {
  margin: 0 14px 10px 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 6px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--air) 12%, var(--bg-mid));
  border: 1px solid color-mix(in srgb, var(--air) 45%, transparent);
  font-size: 12px;
}

.filterchip__level {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--air);
}

.filterchip__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.filterchip__x {
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 15px;
  cursor: pointer;
}

.filterchip__x:hover {
  color: var(--suit);
}

.panel__tab--filtered .panel__tabcount {
  color: var(--air);
}

.libhead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.libhead__clear {
  font-family: var(--font-mono);
  font-size: 10px;
  white-space: nowrap;
}
```

- [ ] **Step 9: Testy**

Run: `npm run lint && npm run test:front && npx playwright test && npm run build`
Expected: wszystko PASS, w tym „filtr powiązań…”. Istniejące testy dalej znajdują
`… · w edytorze`, `Usuń …` i `Dodaj … do Sekwencji`, bo linki powiązań są osobnymi
przyciskami poza `row__main`.

- [ ] **Step 10: Commit**

```bash
git add src/data/relations.js src/data/relations.test.mjs src/ui/Relations.jsx src/ui/ControlPanel.jsx src/ui/PoseLibrary.jsx src/ui/SavedTracks.jsx src/ui/SavedFormations.jsx src/ui/SavedSequences.jsx src/ui/SavePose.jsx src/styles/tokens.css e2e/studio.spec.js
git commit -m "Panel: linki i filtr powiązań między poziomami (R2–R6)

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Kontekst steruje — „+ Nowy Tor z Pozycją” i „→ Figura”, handoff

Spełnia K1 i K2 oraz zamyka plan wpisem do handoffu.

**Files:**
- Modify: `src/App.jsx` (`flyerIn`, `newTrackInPose`, `trackToFigure`, `figureDraft`, propsy)
- Modify: `src/ui/ControlPanel.jsx`, `src/ui/SavedTracks.jsx`, `src/ui/SavedFormations.jsx`
- Test: `e2e/studio.spec.js`
- Modify: `docs/handoff.md`

**Interfaces:**
- Consumes:
  - `filter` i `NAME` w `ControlPanel` (Task 5), `panel.setTab` (Task 3);
  - `loadFormation(saved)` i `leaveStep()` (zwraca stan po wyjściu z kroku) z `App.jsx`.
- Produces:
  - w `trackProps`: `onNewTrackIn(poseId)` i `onToFigure(trackRecord)`;
  - w `formationProps`: `draftName`, `draftKey`;
  - `SavedTracks` dostaje propsy `newTrackIn = { id, name } | null`, `onNewTrackIn`,
    `onToFigure`;
  - `SavedFormations` dostaje `initialName`.

- [ ] **Step 1: Testy e2e (mają paść)**

W `e2e/studio.spec.js` import `import { api, makeTrack, drop } from './api.js';` (jeśli jeszcze
go nie ma). W `test.describe('studio', …)`:

```js
  test('„→ Figura” robi z Toru Figurę 1-way, którą da się zapisać (K2)', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E tf ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    try {
      await openStudio(page);
      await panelTab(page, 'Tory');
      const row = page.locator('#panel-tracks .row', { has: page.getByRole('button', { name: `E2E tf ${stamp}`, exact: true }) });
      await row.getByRole('button', { name: '→ Figura' }).click();

      const figura = page.locator('#panel-figures');
      await expect(figura).toBeVisible();
      await expect(figura.getByLabel('Nazwa Figury')).toHaveValue(`E2E tf ${stamp}`);
      await expect(figura.locator('.flyertracks')).toContainText(`E2E tf ${stamp}`);
      await expect(figura.locator('.panel__label').first()).toContainText('1-way');
      await figura.getByRole('button', { name: 'Zapisz Figurę', exact: true }).click();
      await expect(figura.getByRole('button', { name: new RegExp(`E2E tf ${stamp} · w edytorze`) })).toBeVisible();
    } finally {
      const figs = await api(page, 'GET', '/formations/');
      for (const f of figs.filter((r) => r.label === `E2E tf ${stamp}`)) await drop(page, 'formations', f.slug);
      await drop(page, 'clips', track);
    }
  });

  test('„+ Nowy Tor z Pozycją” daje flyerowi nowy Tor w tej Pozycji (K1)', async ({ page }) => {
    const stamp = Date.now();
    const track = await makeTrack(page, `E2E k1 ${stamp}`, [[0, 1.2, 0]]); // żeby Neutral Belly była „w n Torach"
    try {
      await openStudio(page);
      const panel = page.locator('#panel');
      await panelTab(page, 'Pozycje');
      const row = panel.locator('.row', { has: page.getByRole('button', { name: 'Neutral Belly', exact: true }) });
      await row.getByRole('button', { name: /^w \d+ Tor/ }).click();
      await panel.getByRole('button', { name: '+ Nowy Tor z „Neutral Belly”' }).click();

      await expect(panel.locator('#panel-tracks .card__name')).toHaveText('Nowy tor');
      await expect(page.locator('.trackbar').getByRole('tab', { name: 'Waypoint', exact: true })).toHaveAttribute('aria-selected', 'true');
      await panelTab(page, 'Pozycje');
      await expect(panel.locator('#panel-poses .card__name')).toHaveText('Neutral Belly');
    } finally {
      await drop(page, 'clips', track);
    }
  });
```

Run: `npx playwright test e2e/studio.spec.js -g "K1|K2"`
Expected: FAIL, bo nie ma przycisków „→ Figura” ani „+ Nowy Tor z …”.

- [ ] **Step 2: `App.jsx`: `flyerIn` zamiast `DEFAULT_FLYER`**

Całe `const DEFAULT_FLYER = (offset) => { … };` (z komentarzem w środku) zastąp:

```js
/**
 * Flyer ze świeżym Torem: jeden waypoint w podanej Pozycji, twarzą jak przy wejściu.
 * Door stoi na siatce — biodro na `flightLimit(pose).minY`, czyli dokładnie tam, gdzie
 * najniższy punkt pozy (stopy) dotyka y=0. Pozycje lotne zostają na wysokości
 * `emptyClip` (`FLIGHT_ORIGIN.y`).
 */
const flyerIn = (pose, offset) => {
  const clip = emptyClip();
  const at =
    orientationOf(pose) === 'door'
      ? { ...clip.waypoints[0].at, y: flightLimit(pose).minY }
      : clip.waypoints[0].at;
  const heading = entryHeading(pose, at, offset);
  const grounded = { ...clip, waypoints: [{ ...clip.waypoints[0], at }] };
  return { poseId: pose.id, clip: setWaypointHeading(grounded, 0, heading), offset, dt: 0 };
};

const DEFAULT_FLYER = (offset) => flyerIn(DEFAULT_POSE, offset);
```

`DEFAULT_POSE` to door, więc `DEFAULT_FLYER` działa jak dotąd. Sprawdzenie: istniejące e2e
startu edytora przechodzą bez zmian.

- [ ] **Step 3: `App.jsx`: akcje K1 i K2**

1. Pod `const [savingLocal, setSavingLocal] = useState(false);`:
   ```js
     // Nazwa podpowiadana nowej Figurze po „→ Figura" (K2); `n` przemontowuje formularz Figury.
     const [figureDraft, setFigureDraft] = useState({ name: '', n: 0 });
   ```
2. Pod `loadFormation`:
   ```js
     /**
      * „+ Nowy Tor z Pozycją" (K1): aktywny flyer dostaje świeży Tor z jednym waypointem
      * w tej Pozycji (stempel `poseId` na pierwszym, jak przy zapisie). Zmienia się tylko
      * jego slot; jedna zmiana w historii, więc Ctrl+Z wraca — jak przy wczytaniu Toru.
      */
     const newTrackInPose = (id) => {
       const target = edit.value.open ? 0 : activeFlyer;
       const left = leaveStep();
       const p = catalogue.find((c) => c.id === id) ?? DEFAULT_POSE;
       const fresh = flyerIn(p, left.flyers[target].offset);
       edit.commit((v) => ({
         ...v,
         flyers: v.flyers.map((f, i) =>
           i === target ? { ...f, poseId: p.id, clip: setWaypointPose(fresh.clip, 0, p.id) } : f
         ),
       }));
       setLoadedTrackIds((arr) => resize(arr, left.count, null).map((v, i) => (i === target ? null : v)));
       setSelectedByFlyerRaw((arr) => arr.map((v, i) => (i === target ? 0 : v)));
       setTab('waypoint');
       setSeqView('figure');
       player.seek(0);
     };

     /**
      * „→ Figura" (K2): nowa Figura 1-way z tego Toru — dokładnie wczytanie Figury, której
      * jedynym flyerem jest ten Tor (bez id, więc zapis to nowy rekord). Podpowiada nazwę.
      */
     const trackToFigure = (rec) => {
       loadFormation({ id: null, count: 1, flyers: [{ clipId: rec.id, offset: FORMATION_PRESETS[1][0], dt: 0 }] });
       setFigureDraft((d) => ({ name: rec.label, n: d.n + 1 }));
       panel.setTab('figures');
     };
   ```
3. `trackProps` dostaje `onNewTrackIn: newTrackInPose, onToFigure: trackToFigure`.
4. `formationProps` dostaje `draftName: figureDraft.name, draftKey: figureDraft.n`.

- [ ] **Step 4: `ControlPanel.jsx`**

1. Destrukturyzacja:
   - do `trackProps` dopisz `onNewTrackIn, onToFigure`;
   - do `formationProps` dopisz `draftName = '', draftKey = 0`.
2. `<SavedTracks …>` dostaje:
   ```jsx
                newTrackIn={filter?.level === 'poses' ? { id: filter.id, name: NAME.poses(filterSource) } : null}
                onNewTrackIn={onNewTrackIn}
                onToFigure={onToFigure}
   ```
3. `<SavedFormations …>` dostaje `key={draftKey} initialName={draftName}`. Podpowiedź po
   „→ Figura” przemontowuje formularz, a filtry grupy i n-way wracają przy tym do
   „Wszystkie”.

- [ ] **Step 5: `SavedTracks.jsx`**

1. Sygnatura: dopisz `newTrackIn = null, onNewTrackIn, onToFigure`.
2. W karcie, w `.panel__row` za przyciskiem `data-save`:
   ```jsx
            {loaded && status === 'clean' && !newOnly && (
              <button type="button" className="btn btn--sm" onClick={() => onToFigure(loaded)} title="Nowa Figura 1-way z tego Toru">
                → Figura
              </button>
            )}
   ```
3. W bibliotece, zaraz pod `{rel.head(…)}`:
   ```jsx
          {newTrackIn && (
            <button type="button" className="btn btn--sm" onClick={() => onNewTrackIn(newTrackIn.id)}>
              + Nowy Tor z „{newTrackIn.name}”
            </button>
          )}
   ```
4. W wierszu, między `</div>` od `.row__body` a przyciskiem ×:
   ```jsx
                <button
                  type="button"
                  className="btn btn--sm btn--fit"
                  onClick={() => onToFigure(t)}
                  title="Nowa Figura 1-way z tego Toru"
                >
                  → Figura
                </button>
   ```

- [ ] **Step 6: `SavedFormations.jsx`**

Sygnatura: dopisz `initialName = ''`. Stan nazwy: `const [name, setName] = useState(initialName);`.

- [ ] **Step 7: Testy**

Run: `npm run lint && npm run test:front && npx playwright test && npm run build`
Expected: wszystko PASS, w tym K1 i K2.

- [ ] **Step 8: Handoff**

W `docs/handoff.md`, w sekcji „Sesja 2026-09-24: Sekwencja A2 — UI — DO KONTYNUACJI”:
- nad akapitem „**Start następnej sesji…**” dopisz poniższy blok;
- punkt „**Plan sesji…**” zostaje: scalenie #10 i wdrożenie obejmują teraz też panel.

```markdown
**Pasek boczny (ta sama gałąź, wchodzi do PR #10):** spec
`docs/superpowers/specs/2026-09-24-pasek-boczny-design.md`, plan
`docs/superpowers/plans/2026-09-24-pasek-boczny.md`, Taski 1–6 zrobione. Zakładki Pozycje →
Tory → Figury → Sekwencje, karta „W edytorze” z zapisem, filtr powiązań, „+ Nowy Tor z
Pozycją”, „→ Figura”, zwijanie, pełna wysokość; szyk w dolnym pasku („Szyk”). Ręczne QA
panelu (obok 5 punktów A2):
1. Belly → „w n Torach ›” → Tory tylko z Belly → „w n Figurach ›” → Figury z tymi Torami; ×.
2. „+ Nowy Tor z Pozycją”, ułożenie 2–3 waypointów, zapis Ctrl+S; „→ Figura”, zapis Figury.
3. Zwinięcie «, praca na scenie, » — wpisana nazwa została; odświeżenie pamięta zwinięcie.
4. Figura 2-way: Szyk w dolnym pasku, przełącznik P#1/P#2 w nagłówku paska, „Zapisz w Torach ›”.
5. Otwarta Sekwencja: „+ Dodaj Figurę” przełącza na Figury, pasek „„+” wstawia po kroku k”.
Znane: Ctrl+Z po „→ Figura” cofa edytor, ale nie `loadedTrackIds` (poza historią, jak przy
wczytaniu Figury) — karta Toru może wtedy pokazać „zmiany niezapisane”.
```

- [ ] **Step 9: Commit**

```bash
git add src/App.jsx src/ui/ControlPanel.jsx src/ui/SavedTracks.jsx src/ui/SavedFormations.jsx e2e/studio.spec.js docs/handoff.md
git commit -m "Panel: „+ Nowy Tor z Pozycją” i „→ Figura” (K1, K2), handoff

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```
