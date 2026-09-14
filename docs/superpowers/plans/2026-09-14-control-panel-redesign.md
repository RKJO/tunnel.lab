# Przeprojektowanie panelu sterowania — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przenieść „Tor lotu" z panelu bocznego do osobnego, pełnoszerokościowego paska na dole ekranu (numerowane klatki, zsynchronizowane ze sceną 3D), uprościć panel boczny do Formacja/Pozycja ciała/Pozycja/Odtwarzanie/Widok, dodać sticky `StatusBar` i `QuickNav` do orientacji.

**Architecture:** Czysta reorganizacja UI istniejącej logiki — zero zmian w kształcie stanu `App.jsx`. Nowy `TrackBar` (pełnoszerokościowy, `flex:none` wiersz pod `.workarea`) renderuje istniejące `AnimationSection` (okrojony o suwak czasu) i `FlightPathSection` (okrojony o płaską listę numerów klatek) plus nowy `TrackTimeline` (numerowane znaczniki + suwak czasu, przejęte z `AnimationSection`). `ControlPanel` traci sekcję „Tor lotu" i odtwarzacz z „Odtwarzania", zyskuje sticky `StatusBar` i `QuickNav`. `.app` zmienia się z overlay (`.panel` na `position:absolute` nad pełnoekranowym Canvasem) na prawdziwy flex-column layout (`.workarea` = wiersz panel+scena, `.trackbar` = wiersz pod spodem) — jedyny sposób, żeby panel boczny NIGDY nie chował się pod paskiem toru (wymóg właściciela), zamiast dzielić z nim tę samą warstwę nakładania.

**Tech Stack:** React 18, `@react-three/fiber` + `@react-three/drei` (już zależności), Vite, testy przez `node --test` (NIE Vitest — `npm run test:front`), ESLint.

**Spec:** `docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md`

## Global Constraints

- Zero zmian w kształcie stanu `App.jsx` (`edit`/`useHistory`) — jedyny nowy stan lokalny to `minimized` w `TrackBar.jsx` (`useState`, nie w historii).
- Testy przez wbudowany `node --test` (`npm run test:front` = `node --test 'scripts/**/*.test.mjs' 'src/**/*.test.mjs'`) — **nie Vitest**, mimo że wcześniejsze notatki sesji o tym wspominały; to była pomyłka, poprawiona tutaj.
- Nowe testy jednostkowe TYLKO dla czystej logiki (`src/ui/trackTimeline.js`) — zgodnie z istniejącą konwencją projektu, komponenty React (`PoseTuner.jsx`, `FlightPathSection.jsx`, `ControlPanel.jsx` itd.) nie mają dziś testów `.test.mjs`; nie zaczynamy tego wzorca teraz, tylko na jednym module, który już z natury jest czystą funkcją.
- Styl: polskie komentarze wyjaśniające WHY (nie WHAT), zgodnie z resztą pliku — patrz istniejące komentarze w `ControlPanel.jsx`/`App.jsx` jako wzorzec.
- Po każdym zadaniu: `npm run build && npm run lint` muszą przechodzić bez nowych błędów/ostrzeżeń.
- Commit po każdym zadaniu, osobno.

---

### Task 1: `computeTrackTicks` — czysta logika pozycjonowania znaczników na timeline

**Files:**
- Create: `src/ui/trackTimeline.js`
- Test: `src/ui/trackTimeline.test.mjs`

**Interfaces:**
- Produces: `computeTrackTicks(clip) -> { ticks: [{index, pct, hasTune, label}], dense: boolean, duration: number }`, `DENSE_THRESHOLD = 20` (const). `clip` ma kształt `{ keys: [{t, tune}] }` (patrz `src/anim/clip.js`).

- [ ] **Step 1: Write the failing test**

```js
// src/ui/trackTimeline.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTrackTicks, DENSE_THRESHOLD } from './trackTimeline.js';

function keyAt(t, extra = {}) {
  return { t, at: { x: 0, y: 1, z: 0 }, ...extra };
}

test('positions ticks proportionally across the clip duration', () => {
  const clip = { keys: [keyAt(0), keyAt(1), keyAt(4)] };
  const { ticks, dense, duration } = computeTrackTicks(clip);
  assert.equal(duration, 4);
  assert.equal(dense, false);
  assert.deepEqual(ticks.map((t) => t.pct), [0, 25, 100]);
  assert.deepEqual(ticks.map((t) => t.label), ['1', '2', '3']);
});

test('flags dense mode above the threshold', () => {
  const keys = Array.from({ length: DENSE_THRESHOLD + 1 }, (_, i) => keyAt(i));
  const clip = { keys };
  const { dense, ticks } = computeTrackTicks(clip);
  assert.equal(dense, true);
  assert.equal(ticks.length, DENSE_THRESHOLD + 1);
});

test('marks ticks that carry their own tune', () => {
  const clip = { keys: [keyAt(0), keyAt(1, { tune: { body: { pitch: 10 } } })] };
  const { ticks } = computeTrackTicks(clip);
  assert.equal(ticks[0].hasTune, false);
  assert.equal(ticks[1].hasTune, true);
});

test('single keyframe does not divide by zero', () => {
  const clip = { keys: [keyAt(2)] };
  const { ticks, dense } = computeTrackTicks(clip);
  assert.equal(dense, false);
  assert.equal(ticks[0].pct, 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test src/ui/trackTimeline.test.mjs`
Expected: FAIL — `Cannot find module './trackTimeline.js'`

- [ ] **Step 3: Write minimal implementation**

```js
// src/ui/trackTimeline.js

/**
 * Powyżej tylu klatek pojedyncze numerowane znaczniki na timeline zlewałyby
 * się w nieklikalną kreskę (zmierzone: wzorce w FlightPathSection potrafią
 * wstawić kilkadziesiąt klatek na raz, np. "Krąg"). Powyżej progu TrackTimeline
 * pokazuje tylko pasek gęstości + rozwijaną listę zamiast pojedynczych znaczników.
 */
export const DENSE_THRESHOLD = 20;

/** Pozycje znaczników klatek na timeline, jako procent szerokości toru. */
export function computeTrackTicks(clip) {
  const keys = clip.keys;
  const start = keys[0].t;
  // `|| 1` chroni przed dzieleniem przez zero przy jednej klatce — TrackBar
  // i tak nie renderuje wtedy timeline'u (patrz `clipDuration(clip) <= 0`),
  // ale funkcja ma zostać bezpieczna sama w sobie.
  const duration = keys[keys.length - 1].t - start || 1;
  const dense = keys.length > DENSE_THRESHOLD;
  const ticks = keys.map((k, i) => ({
    index: i,
    pct: ((k.t - start) / duration) * 100,
    hasTune: Boolean(k.tune),
    label: String(i + 1),
  }));
  return { ticks, dense, duration };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test src/ui/trackTimeline.test.mjs`
Expected: PASS (4/4)

- [ ] **Step 5: Commit**

```bash
git add src/ui/trackTimeline.js src/ui/trackTimeline.test.mjs
git commit -m "feat: pozycjonowanie znaczników klatek na timeline toru lotu"
```

---

### Task 2: `TrackTimeline.jsx` — numerowane znaczniki + suwak czasu

**Files:**
- Create: `src/ui/TrackTimeline.jsx`

**Interfaces:**
- Consumes: `computeTrackTicks(clip)` z Task 1 (`{ticks, dense}`); `clipDuration(clip)` z `src/anim/clip.js` (już istnieje, używana dziś w `AnimationSection.jsx`); `player` = obiekt z `useClipPlayer()` (`{time: {current}, seek(t)}`, patrz `src/ui/useClipPlayer.js`).
- Produces: `<TrackTimeline clip selectedKey onSelect player />` — `onSelect(index)` woła się przy kliknięciu znacznika/wiersza listy.

- [ ] **Step 1: Create the component**

```jsx
// src/ui/TrackTimeline.jsx
import { useEffect, useRef } from 'react';
import { clipDuration } from '../anim/clip.js';
import { computeTrackTicks } from './trackTimeline.js';

/**
 * Suwak czasu z numerowanymi klatkami — połączenie dawnego suwaka "Czas"
 * z `AnimationSection` i płaskiej listy numerów z `FlightPathSection`.
 * Kliknięcie numeru ZAZNACZA klatkę (jak dawna lista); przeciągnięcie suwaka
 * MIĘDZY numerami tylko podgląda interpolację w scenie, bez zmiany zaznaczenia
 * — to jest dokładnie rozróżnienie, o które prosił właściciel przy przeglądzie
 * makiety (docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md).
 *
 * Czas w REFIE, nie w stanie Reacta — ten sam powód co w `AnimationSection`:
 * 60 Hz re-render całego panelu przy odtwarzaniu byłby zbyt drogi.
 */
export function TrackTimeline({ clip, selectedKey, onSelect, player }) {
  const scrub = useRef();
  const duration = clipDuration(clip);
  const start = clip.keys[0].t;
  const { ticks, dense } = computeTrackTicks(clip);

  useEffect(() => {
    let id;
    const tick = () => {
      if (scrub.current && document.activeElement !== scrub.current) {
        scrub.current.value = player.time.current - start;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, start]);

  const selectTick = (index) => {
    onSelect(index);
    player.seek(clip.keys[index].t);
  };

  return (
    <div className="track-timeline">
      <div className="track-timeline__track">
        {dense ? (
          <div className="track-timeline__density" />
        ) : (
          <div className="track-timeline__ticks">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`track-timeline__tick ${t.index === selectedKey ? 'is-active' : ''}`}
                style={{ left: `${t.pct}%` }}
                onClick={() => selectTick(t.index)}
                title={`Klatka ${t.label} w ${clip.keys[t.index].t.toFixed(1)} s${t.hasTune ? ' · ułożona' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        <input
          ref={scrub}
          type="range"
          min="0"
          max={duration}
          step="0.01"
          defaultValue="0"
          onChange={(e) => player.seek(start + parseFloat(e.target.value))}
        />
      </div>

      {dense && (
        <details className="fold">
          <summary className="fold__head">
            Lista klatek (dokładny numer, do zakresów wzorca)
          </summary>
          <div className="panel__stack track-timeline__list">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`btn ${t.index === selectedKey ? 'btn--on' : ''}`}
                onClick={() => selectTick(t.index)}
              >
                {t.label} · {clip.keys[t.index].t.toFixed(1)} s
                {t.hasTune ? ' · ułożona' : ''}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
```

`skipped:` osobny wskaźnik "trzymany playhead" podczas przeciągania (jak przy uchwytach w scenie) — dodać, jeśli w praktyce brak takiej informacji zwrotnej przeszkadza.

- [ ] **Step 2: Verify it builds (no consumer yet, just syntax/import check)**

Run: `npx eslint src/ui/TrackTimeline.jsx`
Expected: no errors (unused-vars, undefined refs)

- [ ] **Step 3: Commit**

```bash
git add src/ui/TrackTimeline.jsx
git commit -m "feat: komponent TrackTimeline — numerowane klatki + suwak czasu"
```

---

### Task 3: Okroić `AnimationSection.jsx` — suwak czasu przenosi się do `TrackTimeline`

**Files:**
- Modify: `src/ui/AnimationSection.jsx` (cały plik, 91 → ~45 linii)

**Interfaces:**
- Produces: `<AnimationSection clip player />` — bez zmian w sygnaturze, tylko usunięty wewnętrzny suwak "Czas" i martwa gałąź `duration <= 0` (odtąd nieosiągalna: `TrackBar`, Task 5, renderuje ten komponent wyłącznie gdy `clipDuration(clip) > 0`).

- [ ] **Step 1: Replace the file content**

```jsx
// src/ui/AnimationSection.jsx
/**
 * Play/Pauza/Pętla/Tempo. Suwak czasu i numerowane klatki żyją teraz w
 * `TrackTimeline` — `TrackBar` renderuje ten komponent tylko gdy
 * `clipDuration(clip) > 0`, więc gałąź "jedna klatka" stąd zniknęła jako
 * nieosiągalna (patrz `TrackBar.jsx`).
 */
export function AnimationSection({ clip, player }) {
  const start = clip.keys[0].t;

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Sterowanie</h3>

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={player.toggle}>
          {player.playing ? 'Pauza' : 'Odtwórz'}
        </button>
        <button
          type="button"
          className={`btn btn--sm ${player.loop ? 'btn--on' : ''}`}
          onClick={() => player.setLoop(!player.loop)}
        >
          W kółko
        </button>
        <button type="button" className="btn btn--sm" onClick={() => player.seek(start)}>
          Od początku
        </button>
      </div>

      <label className="tuner__row">
        <span className="tuner__name">
          Tempo <em>{player.speed.toFixed(2)}&times;</em>
        </span>
        <input
          type="range"
          min="0.1"
          max="3"
          step="0.05"
          value={player.speed}
          onChange={(e) => player.setSpeed(parseFloat(e.target.value))}
        />
      </label>
    </div>
  );
}
```

- [ ] **Step 2: Lint check**

Run: `npx eslint src/ui/AnimationSection.jsx`
Expected: no errors (upewnij się, że nie zostało nieużywanego importu `useEffect`/`useRef`/`clipDuration`)

- [ ] **Step 3: Commit**

```bash
git add src/ui/AnimationSection.jsx
git commit -m "refactor: AnimationSection traci suwak czasu (przeszedł do TrackTimeline)"
```

---

### Task 4: Usunąć płaską listę numerów klatek z `FlightPathSection.jsx`

**Files:**
- Modify: `src/ui/FlightPathSection.jsx:243-266`

**Interfaces:**
- Nie zmienia się żaden prop komponentu — usuwany blok był jedynym miejscem używającym renderu `clip.keys.map` do przycisków wyboru klatki; `TrackTimeline` (Task 2) przejmuje tę funkcję.

- [ ] **Step 1: Remove the block**

Usuń dokładnie ten fragment (komentarz + `<div className="panel__row">`) z `FlightPathSection.jsx`:

```jsx
      {/*
        Kropka mówi, że klatka jest UŁOŻONA — ma własne strojenie. Bez tego lista
        numerów wygląda identycznie niezależnie od tego, ile pracy w niej siedzi,
        a klatka bez strojenia znaczy "tu ciało wygląda jak poza bazowa", nie
        "tu nic nie zmieniam".
      */}
      <div className="panel__row">
        {clip.keys.map((k, i) => (
          <button
            key={i}
            type="button"
            className={`btn btn--sm ${i === selectedKey ? 'btn--on' : ''}`}
            onClick={() => onSelect(i)}
            title={[
              `Klatka w ${k.t.toFixed(1)} s`,
              k.poseId ?? `jak poprzednia: ${poseIdAt(clip, i)?.poseId ?? 'brak'}`,
              k.tune ? 'ułożona' : 'sylwetka bazowa',
            ].join(' · ')}
          >
            {i + 1}
            {k.tune ? <span aria-hidden="true"> &bull;</span> : null}
          </button>
        ))}
      </div>

```

(zostaw sąsiadujący `<div className="panel__row">` z „Dodaj klatkę"/„Usuń klatkę" — to inny blok, tuż pod usuwanym).

- [ ] **Step 2: Verify `poseIdAt` import is still used**

Run: `grep -n "poseIdAt" src/ui/FlightPathSection.jsx`
Expected: co najmniej jedno wystąpienie poza importem — `const effective = poseIdAt(clip, selectedKey);` (linia ~48). Import zostaje.

- [ ] **Step 3: Lint check**

Run: `npx eslint src/ui/FlightPathSection.jsx`
Expected: no errors

- [ ] **Step 4: Commit**

```bash
git add src/ui/FlightPathSection.jsx
git commit -m "refactor: usunięcie płaskiej listy numerów klatek z FlightPathSection (przeszła do TrackTimeline)"
```

---

### Task 5: `TrackBar.jsx` — pełnoszerokościowy pasek toru

**Files:**
- Create: `src/ui/TrackBar.jsx`

**Interfaces:**
- Consumes: `clipDuration` (`src/anim/clip.js`), `TrackTimeline` (Task 2), `AnimationSection` (Task 3), `FlightPathSection` (Task 4).
- Produces: `<TrackBar clip selectedKey onSelect onMove onAdd onRemove onLoopToggle keyHeading keyHeadingOwn onKeyHeadingChange onOrientationSpread currentPoseName onKeyPoseAssign onKeyPoseClear patterns onPatternInsert patternMode onPatternModeChange patternKeys onPatternKeysChange onKeySpread onKeySpreadForward trackSize onTrackScale patternPeriod onPatternPeriodChange limit keyLimit player tunedKeyNumber />` — **te same nazwy propów co `FlightPathSection`** (przekazywane dalej przez `{...props}`), plus `tunedKeyNumber` na podsumowanie w nagłówku.

- [ ] **Step 1: Create the component**

```jsx
// src/ui/TrackBar.jsx
import { useState } from 'react';
import { clipDuration } from '../anim/clip.js';
import { TrackTimeline } from './TrackTimeline.jsx';
import { AnimationSection } from './AnimationSection.jsx';
import { FlightPathSection } from './FlightPathSection.jsx';

/**
 * Tor lotu jako pasek na całą szerokość ekranu, POD panelem bocznym i sceną
 * (`.workarea`), nie w panelu — patrz decyzja #3,
 * docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md.
 *
 * Znika całkiem przy 1 klatce (nie ma czego planować) — ten sam warunek co
 * dawniej w `AnimationSection` (`clipDuration(clip) <= 0`), tylko przeniesiony
 * na cały pasek. Inaczej zawsze widoczny, z opcjonalną minimalizacją do
 * samego nagłówka (przycisk, nie wymóg — startuje rozwinięty).
 *
 * Props to dokładnie te same nazwy co `FlightPathSection` oczekuje — `{...props}`
 * przechodzi bez przemianowania. `tunedKeyNumber` dochodzi tylko na potrzeby
 * podsumowania w nagłówku paska.
 */
export function TrackBar(props) {
  const [minimized, setMinimized] = useState(false);
  const { clip, selectedKey, player, tunedKeyNumber } = props;
  const duration = clipDuration(clip);
  if (duration <= 0) return null;

  const time = clip.keys[selectedKey]?.t ?? 0;

  return (
    <div className={`trackbar ${minimized ? 'trackbar--min' : ''}`}>
      <div className="trackbar__head">
        <h2 className="trackbar__title">Tor lotu</h2>
        <span className="trackbar__summary">
          klatka {tunedKeyNumber}/{clip.keys.length} · {time.toFixed(1)} s / {duration.toFixed(1)} s
        </span>
        <button type="button" className="btn btn--sm" onClick={() => setMinimized((m) => !m)}>
          {minimized ? 'Rozwiń' : 'Minimalizuj'}
        </button>
      </div>

      <div className="trackbar__body">
        <TrackTimeline clip={clip} selectedKey={selectedKey} onSelect={props.onSelect} player={player} />
        <AnimationSection clip={clip} player={player} />
        <FlightPathSection {...props} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Lint check**

Run: `npx eslint src/ui/TrackBar.jsx`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add src/ui/TrackBar.jsx
git commit -m "feat: TrackBar — tor lotu jako pasek na pełną szerokość ekranu"
```

---

### Task 6: `StatusBar.jsx` — sticky wskaźnik orientacji

**Files:**
- Create: `src/ui/StatusBar.jsx`

**Interfaces:**
- Produces: `<StatusBar activeFlyer allFlyers formationCount flyerColors tunedKeyNumber keyCount changed />` — wszystkie propy już dziś istnieją i są przekazywane do `ControlPanel` z `App.jsx` (zero nowych propów w `App.jsx`).

- [ ] **Step 1: Create the component**

```jsx
// src/ui/StatusBar.jsx

/**
 * Sticky pasek pod nagłówkiem, zawsze widoczny mimo scrolla panelu.
 * Zastępuje dawną linijkę "Edytujesz: Flyer X" (`ControlPanel.jsx`, dziś
 * znikała przy scrollu i pokazywała tylko flyera, nie klatkę ani zmiany).
 */
export function StatusBar({
  activeFlyer,
  allFlyers,
  formationCount,
  flyerColors,
  tunedKeyNumber,
  keyCount,
  changed,
}) {
  const multi = formationCount > 1;
  return (
    <div className="status-bar">
      {multi && !allFlyers && (
        <span
          className="status-bar__dot"
          style={{ background: flyerColors[activeFlyer % flyerColors.length] }}
        />
      )}
      <span className="status-bar__label">
        {multi
          ? allFlyers
            ? 'Wszyscy naraz'
            : `Flyer ${activeFlyer + 1}`
          : `Klatka ${tunedKeyNumber}/${keyCount}`}
      </span>
      <span className="status-bar__meta">
        {multi && `klatka ${tunedKeyNumber}/${keyCount} · `}
        {changed > 0 ? <span className="status-bar__changed">{changed} zmian</span> : 'bez zmian'}
      </span>
    </div>
  );
}
```

- [ ] **Step 2: Lint check**

Run: `npx eslint src/ui/StatusBar.jsx`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add src/ui/StatusBar.jsx
git commit -m "feat: StatusBar — sticky wskaźnik flyera/klatki/zmian"
```

---

### Task 7: `QuickNav.jsx` + `Fold` dostaje `id`

**Files:**
- Create: `src/ui/QuickNav.jsx`
- Modify: `src/ui/ControlPanel.jsx` (funkcja `Fold`, linie 18-25 dzisiejszego pliku)

**Interfaces:**
- Produces: `<QuickNav />` (bez propów — operuje na DOM przez `id`), `Fold({ id, title, open, children })` (dodany `id`, forwardowany na `<details>`).

- [ ] **Step 1: Create QuickNav**

```jsx
// src/ui/QuickNav.jsx

/**
 * Skróty do sekcji panelu. "Tor lotu" nie ma tu kotwicy — TrackBar jest
 * zawsze widoczny na dole ekranu, nie trzeba do niego przewijać.
 */
const TARGETS = [
  ['section-cialo', 'Pozycja ciała'],
  ['section-pozycja', 'Pozycja'],
  ['section-gra', 'Odtwarzanie'],
];

export function QuickNav() {
  const jump = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="panel__row">
      {TARGETS.map(([id, label]) => (
        <button key={id} type="button" className="btn btn--sm" onClick={() => jump(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Give `Fold` an `id` prop**

W `src/ui/ControlPanel.jsx`, zamień:

```jsx
function Fold({ title, open = false, children }) {
  return (
    <details className="fold" open={open}>
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}
```

na:

```jsx
function Fold({ id, title, open = false, children }) {
  return (
    <details id={id} className="fold" open={open}>
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}
```

- [ ] **Step 3: Lint check**

Run: `npx eslint src/ui/QuickNav.jsx src/ui/ControlPanel.jsx`
Expected: no errors (`ControlPanel.jsx` jeszcze nie używa nowego `id` na `<Fold>` — to Task 8)

- [ ] **Step 4: Commit**

```bash
git add src/ui/QuickNav.jsx src/ui/ControlPanel.jsx
git commit -m "feat: QuickNav + Fold przyjmuje id do kotwiczenia"
```

---

### Task 8: Przepisać `ControlPanel.jsx`

**Files:**
- Modify: `src/ui/ControlPanel.jsx` (cały plik — importy, sygnatura, `return`)

**Interfaces:**
- Consumes: `StatusBar` (Task 6), `QuickNav` (Task 7).
- Produces: `<ControlPanel ...>` — sygnatura traci propy używane wyłącznie przez `FlightPathSection`/`AnimationSection` (lista niżej), zachowuje resztę bez zmian nazw.

**Propy USUWANE z sygnatury** (przechodzą teraz do `TrackBar` w `App.jsx`, Task 9): `clip, selectedKey, onKeySelect, onKeyMove, onKeyAdd, onKeyRemove, onLoopToggle, keyHeading, keyHeadingOwn, onKeyHeadingChange, onOrientationSpread, currentPoseName, onKeyPoseAssign, onKeyPoseClear, patterns, onPatternInsert, patternMode, onPatternModeChange, patternKeys, onPatternKeysChange, onKeySpread, onKeySpreadForward, trackSize, onTrackScale, patternPeriod, onPatternPeriodChange, limit, keyLimit, player`.

**Propy ZACHOWANE** (bez zmian nazw): `pose, poses, poseId, onPoseChange, onPoseDelete, onPoseSave, view, onViewChange, follow, onFollowToggle, showShell, onShellToggle, showCompetition, onCompetitionToggle, handles, onHandlesToggle, showPath, onPathToggle, tunedKeyNumber, keyCount, tracks, onTrackSave, onTrackLoad, onTrackDelete, loadedTrackId, wind, onWindChange, changed, symmetric, onSymmetryToggle, allFlyers, onAllFlyersToggle, onAlignSides, onParamChange, onResetPose, onUndo, onRedo, canUndo, canRedo, formationCounts, formationCount, onFormationCountChange, flyerColors, activeFlyer, onFlyerSelect, flyerOffset, onFlyerOffsetChange, formations, canSaveFormation, onFormationSave, onFormationLoad, onFormationDelete`.

- [ ] **Step 1: Replace the whole file**

```jsx
// src/ui/ControlPanel.jsx
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { CHAMBER } from '../scene/dimensions.js';
import { PoseTuner } from './PoseTuner.jsx';
import { SavePose } from './SavePose.jsx';
import { SavedTracks } from './SavedTracks.jsx';
import { SavedFormations } from './SavedFormations.jsx';
import { StatusBar } from './StatusBar.jsx';
import { QuickNav } from './QuickNav.jsx';
import { confirmDelete } from './confirmDelete.js';

/**
 * Sekcja zwijana.
 *
 * `<details>` zamiast stanu w Reakcie: przeglądarka pamięta otwarcie sama,
 * klawiatura działa bez naszej pomocy, a zwinięta sekcja w ogóle nie renderuje
 * dzieci — przy 27 suwakach to widać. `id` daje `QuickNav` cel do przewinięcia.
 */
function Fold({ id, title, open = false, children }) {
  return (
    <details id={id} className="fold" open={open}>
      <summary className="fold__head">{title}</summary>
      {children}
    </details>
  );
}

/**
 * Panel sterowania. Cue'y pozycji są tu celowo widoczne obok modelu — to jest
 * ten sam tekst, którym mówisz na briefingu, i docelowo pochodzi z
 * 04-Knowledge/positions/ w vaulcie.
 *
 * Tor lotu NIE jest tu renderowany — to osobny, pełnoszerokościowy `TrackBar`
 * pod całym `.workarea` (patrz `App.jsx`), bo strojenie klatek wymaga więcej
 * miejsca niż daje 300px panelu, zwłaszcza przy torach z wieloma klatkami
 * (docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md).
 */
export function ControlPanel({
  pose,
  poses,
  poseId,
  onPoseChange,
  onPoseDelete,
  onPoseSave,
  view,
  onViewChange,
  follow,
  onFollowToggle,
  showShell,
  onShellToggle,
  showCompetition,
  onCompetitionToggle,
  handles,
  onHandlesToggle,
  showPath,
  onPathToggle,
  tunedKeyNumber,
  keyCount,
  tracks,
  onTrackSave,
  onTrackLoad,
  onTrackDelete,
  loadedTrackId,
  wind,
  onWindChange,
  changed,
  symmetric,
  onSymmetryToggle,
  allFlyers,
  onAllFlyersToggle,
  onAlignSides,
  onParamChange,
  onResetPose,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  formationCounts,
  formationCount,
  onFormationCountChange,
  flyerColors,
  activeFlyer,
  onFlyerSelect,
  flyerOffset,
  onFlyerOffsetChange,
  formations,
  canSaveFormation,
  onFormationSave,
  onFormationLoad,
  onFormationDelete,
}) {
  return (
    <aside className="panel">
      <header className="panel__head">
        <p className="panel__eyebrow">tunnel.lab</p>
        <h1 className="panel__title">Chamber</h1>
        <p className="panel__dims">
          Komora &#8960; {(CHAMBER.radius * 2).toFixed(2)} m &middot; średnica 1:1, rysowana do{' '}
          {CHAMBER.height} m
        </p>
      </header>

      <StatusBar
        activeFlyer={activeFlyer}
        allFlyers={allFlyers}
        formationCount={formationCount}
        flyerColors={flyerColors}
        tunedKeyNumber={tunedKeyNumber}
        keyCount={keyCount}
        changed={changed}
      />
      <QuickNav />

      <Fold id="section-formacja" title="Formacja" open={formationCount === 1}>
        <div className="panel__row">
          {formationCounts.map((n) => (
            <button
              key={n}
              type="button"
              className={`btn btn--sm ${n === formationCount ? 'btn--on' : ''}`}
              onClick={() => onFormationCountChange(n)}
            >
              {n}
            </button>
          ))}
        </div>

        {formationCount > 1 && (
          <>
            <h3 className="panel__label panel__label--sub">Flyer</h3>
            <div className="panel__row">
              {Array.from({ length: formationCount }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`btn btn--sm ${i === activeFlyer ? 'btn--on' : ''}`}
                  onClick={() => onFlyerSelect(i)}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: '0.6em',
                      height: '0.6em',
                      borderRadius: '50%',
                      marginRight: '0.4em',
                      background: flyerColors[i % flyerColors.length],
                    }}
                  />
                  {i + 1}
                </button>
              ))}
              <button
                type="button"
                className={`btn btn--sm ${allFlyers ? 'btn--on' : ''}`}
                onClick={onAllFlyersToggle}
                title="Katalog, suwaki i chwytanie w scenie ustawiają tę samą pozę na wszystkich flyerach naraz"
              >
                Wszyscy naraz
              </button>
            </div>

            <h3 className="panel__label panel__label--sub">Miejsce w szyku</h3>
            <label className="tuner__row">
              <span className="tuner__name">Bok (x)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.x}
                onChange={(e) =>
                  onFlyerOffsetChange({ ...flyerOffset, x: parseFloat(e.target.value) || 0 })
                }
              />
            </label>
            <label className="tuner__row">
              <span className="tuner__name">Głąb (z)</span>
              <input
                type="number"
                step="0.05"
                className="input"
                value={flyerOffset.z}
                onChange={(e) =>
                  onFlyerOffsetChange({ ...flyerOffset, z: parseFloat(e.target.value) || 0 })
                }
              />
            </label>
          </>
        )}

        <SavedFormations
          formations={formations}
          canSave={canSaveFormation}
          onSave={onFormationSave}
          onLoad={onFormationLoad}
          onDelete={onFormationDelete}
        />
      </Fold>

      <Fold id="section-cialo" title="Pozycja ciała" open>
        <PoseTuner
          pose={pose}
          changed={changed}
          tunedKeyNumber={tunedKeyNumber}
          keyCount={keyCount}
          symmetric={symmetric}
          onSymmetryToggle={onSymmetryToggle}
          onAlignSides={onAlignSides}
          onChange={onParamChange}
          onReset={onResetPose}
          onUndo={onUndo}
          onRedo={onRedo}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      </Fold>

      <Fold id="section-pozycja" title="Pozycja" open>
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

        <SavePose
          key={[pose.id, pose.custom, pose.name, pose.category].join('|')}
          pose={pose}
          poses={poses}
          onSave={onPoseSave}
        />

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
      </Fold>

      <Fold id="section-gra" title="Odtwarzanie" open>
        <SavedTracks
          tracks={tracks}
          loadedTrackId={loadedTrackId}
          onSave={onTrackSave}
          onLoad={onTrackLoad}
          onDelete={onTrackDelete}
        />
      </Fold>

      <Fold title="Widok">
        <div className="panel__row">
          {Object.entries(VIEWS).map(([key, v]) => (
            <button
              key={key}
              type="button"
              className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
              onClick={() => onViewChange(key)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`btn btn--sm ${showCompetition ? 'btn--on' : ''}`}
          onClick={onCompetitionToggle}
          title="Sidelines, Centreline i Ringi — odniesienia, względem których reguły FAI definiują figury Dynamic"
        >
          {showCompetition ? 'Ukryj linie' : 'Pokaż linie'}
        </button>

        {showCompetition && (
          <div className="panel__row">
            {Object.entries(JUDGE_VIEWS).map(([key, v]) => (
              <button
                key={key}
                type="button"
                className={`btn btn--sm ${key === view ? 'btn--on' : ''}`}
                onClick={() => onViewChange(key)}
                title="Kamera na wysokości Ringu, wzdłuż linii — tak jak patrzy sędzia (FAI 4.3)"
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="panel__row">
          <button
            type="button"
            className={`btn btn--sm ${showShell ? 'btn--on' : ''}`}
            onClick={onShellToggle}
            title="Szyba, pierścienie, słupki i drzwi"
          >
            {showShell ? 'Ukryj szybę' : 'Pokaż szybę'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${handles ? 'btn--on' : ''}`}
            onClick={onHandlesToggle}
            title="Czerwone punkty na końcach kończyn — złap i przeciągnij"
          >
            {handles ? 'Ukryj uchwyty' : 'Pokaż uchwyty'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${showPath ? 'btn--on' : ''}`}
            onClick={onPathToggle}
            title="Linia toru, kropki klatek i pin wysokości"
          >
            {showPath ? 'Ukryj tor' : 'Pokaż tor'}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${follow ? 'btn--on' : ''}`}
            onClick={onFollowToggle}
            disabled={view !== 'free'}
            title="Kamera jedzie za flyerem. Ujęcia sędziowskie muszą stać (FAI 4.3), więc działa tylko w widoku swobodnym."
          >
            Śledź flyera
          </button>
        </div>

        <h3 className="panel__label panel__label--sub">Wiatr</h3>
        <label className="tuner__row">
          <span className="tuner__name">
            Drgania w wietrze <em>{Math.round(wind * 100)}%</em>
          </span>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={wind}
            onChange={(e) => onWindChange(parseFloat(e.target.value))}
          />
        </label>
        <p className="panel__note">
          Drgania to mikrokorekty ciała, nie przelot. Zero = model stoi spokojnie.
          Działają też w locie — bez nich carving wygląda jak jazda po szynie.
        </p>
      </Fold>

      <p className="panel__hint">
        Czerwone punkty na kończynach ustawiają pozę, żółte na torze przesuwają
        klatkę &mdash; kulka nad klatką zmienia jej wysokość. Poza uchwytami:
        przeciąganie obraca scenę, scroll przybliża.
      </p>
    </aside>
  );
}
```

- [ ] **Step 2: Lint check**

Run: `npx eslint src/ui/ControlPanel.jsx`
Expected: no errors — w szczególności brak `no-unused-vars` (upewnij się, że żaden usunięty prop nie został przypadkiem gdzieś jeszcze odwołany)

- [ ] **Step 3: Commit**

```bash
git add src/ui/ControlPanel.jsx
git commit -m "refactor: ControlPanel bez Toru lotu, z StatusBar/QuickNav, Formacja zwija się po konfiguracji"
```

---

### Task 9: `App.jsx` — `.workarea`, `.scene-wrap`, renderowanie `TrackBar`

**Files:**
- Modify: `src/App.jsx:723-899` (cały `return` w `Studio`)

**Interfaces:**
- Consumes: `TrackBar` (Task 5).

- [ ] **Step 1: Add the import**

W `src/App.jsx`, obok `import { ControlPanel } from './ui/ControlPanel.jsx';` dodaj:

```jsx
import { TrackBar } from './ui/TrackBar.jsx';
```

- [ ] **Step 2: Replace the `return` block**

Zamień CAŁY blok `return (...)` funkcji `Studio` (dzisiejsze linie 723-899) na:

```jsx
  return (
    <div className="app">
      <div className="workarea">
        <div className="scene-wrap">
          <Canvas
            shadows
            // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
            // widocznego zysku.
            dpr={[1, 2]}
            camera={{ position: VIEWS.free.position, fov: 50, near: 0.1, far: 100 }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <Scene
              flyers={flyersView}
              activeFlyer={activeFlyer}
              onFlyerSelect={setActiveFlyer}
              selectedByFlyer={selectedByFlyer}
              onKeySelect={selectKeyFor}
              onKeyMove={moveKeyFor}
              onAim={aimParamFor}
              view={view}
              showShell={showShell}
              showCompetition={showCompetition}
              wind={wind}
              player={player}
              follow={follow}
              handles={handles}
              showPath={showPath}
              onGestureStart={edit.beginGesture}
              onGestureEnd={edit.endGesture}
            />
          </Canvas>
        </div>

        <ControlPanel
          pose={tuningPose}
          poses={catalogue}
          poseId={base.id}
          onPoseChange={choosePose}
          onPoseDelete={removePose}
          onPoseSave={savePose}
          view={view}
          onViewChange={changeView}
          follow={follow}
          onFollowToggle={() => setFollow((v) => !v)}
          showShell={showShell}
          onShellToggle={() => setShowShell((v) => !v)}
          showCompetition={showCompetition}
          onCompetitionToggle={toggleCompetition}
          handles={handles}
          onHandlesToggle={() => setHandles((v) => !v)}
          showPath={showPath}
          onPathToggle={() => setShowPath((v) => !v)}
          wind={wind}
          onWindChange={setWind}
          tunedKeyNumber={selectedKey + 1}
          keyCount={clip.keys.length}
          tracks={tracks}
          onTrackSave={saveTrack}
          onTrackLoad={loadTrack}
          loadedTrackId={loadedTrackIds[activeFlyer]}
          onTrackDelete={library.removeTrack}
          changed={changed}
          symmetric={symmetric}
          onSymmetryToggle={toggleSymmetry}
          allFlyers={allFlyers}
          onAllFlyersToggle={toggleAllFlyers}
          onAlignSides={alignSides}
          onParamChange={setParam}
          onResetPose={resetPose}
          onUndo={edit.undo}
          onRedo={edit.redo}
          canUndo={edit.canUndo}
          canRedo={edit.canRedo}
          formationCounts={FORMATION_COUNTS}
          formationCount={count}
          onFormationCountChange={setFormationCount}
          flyerColors={FLYER_COLORS}
          activeFlyer={activeFlyer}
          onFlyerSelect={setActiveFlyer}
          flyerOffset={flyers[activeFlyer].offset}
          onFlyerOffsetChange={(offset) => setFlyerOffset(activeFlyer, offset)}
          formations={library.formations}
          canSaveFormation={canSaveFormation}
          onFormationSave={saveFormation}
          onFormationLoad={loadFormation}
          onFormationDelete={library.removeFormation}
        />
      </div>

      {/* role="alert": bannery mają być zaanonsowane przez czytnik ekranu od razu. */}
      {library.pending && (
        <div className="warning" role="alert">
          <p>
            {library.retryFailed
              ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
              : `Poprzedni zapis „${library.pending.name}” nie doszedł do serwera.`}
          </p>
          <button className="btn btn--sm" onClick={library.retryPoseSave}>
            Ponów zapis
          </button>
        </div>
      )}

      {library.pendingTrack && (
        <div className="warning" role="alert">
          <p>
            {library.retryTrackFailed
              ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
              : `Poprzedni zapis toru „${library.pendingTrack.label}” nie doszedł do serwera.`}
          </p>
          <button className="btn btn--sm" onClick={library.retryTrackSave}>
            Ponów zapis
          </button>
        </div>
      )}

      {library.pendingFormation && (
        <div className="warning" role="alert">
          <p>
            {library.retryFormationFailed
              ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
              : `Poprzedni zapis formacji „${library.pendingFormation.label}” nie doszedł do serwera.`}
          </p>
          <button className="btn btn--sm" onClick={library.retryFormationSave}>
            Ponów zapis
          </button>
        </div>
      )}

      {library.deleteFailed && (
        <div className="warning" role="alert">
          <p>{library.deleteFailed}</p>
          <button className="btn btn--sm" onClick={library.dismissDeleteFailed}>
            Zamknij
          </button>
        </div>
      )}

      {library.deleteBlockedBy && (
        <div className="warning" role="alert">
          <p>
            Nie można usunąć — pozycja jest użyta w torach: {library.deleteBlockedBy.join(', ')}.
          </p>
          <button className="btn btn--sm" onClick={library.dismissDeleteBlocked}>
            Zamknij
          </button>
        </div>
      )}

      <TrackBar
        clip={clip}
        selectedKey={selectedKey}
        onSelect={selectKey}
        onMove={moveSelected}
        onAdd={addKey}
        onRemove={dropKey}
        onLoopToggle={toggleLoop}
        keyHeading={headingAt(clip, selectedKey)}
        keyHeadingOwn={Number.isFinite(activeKey?.heading)}
        onKeyHeadingChange={changeKeyHeading}
        onOrientationSpread={spreadOrientation}
        patterns={PATTERNS}
        onPatternInsert={applyPattern}
        patternMode={patternMode}
        onPatternModeChange={setPatternMode}
        patternKeys={patternKeys}
        onPatternKeysChange={setPatternKeys}
        onKeySpread={spreadKeyToAll}
        onKeySpreadForward={spreadKeyForward}
        tunedKeyNumber={selectedKey + 1}
        trackSize={clipSize(clip)}
        onTrackScale={scaleTrack}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={setPatternPeriod}
        limit={limit}
        keyLimit={selectedLimit}
        player={player}
        currentPoseName={base.name ?? base.id}
        onKeyPoseAssign={assignPose}
        onKeyPoseClear={clearPose}
      />
    </div>
  );
```

- [ ] **Step 3: Lint check**

Run: `npx eslint src/App.jsx`
Expected: no errors — sprawdź w szczególności, że żadna zmienna liczona wyżej w komponencie (`clipSize`, `selectedLimit`, `base`, `assignPose`, `clearPose` itd.) nie została przypadkiem uznana za nieużywaną gdzie indziej

- [ ] **Step 4: Commit**

```bash
git add src/App.jsx
git commit -m "refactor: App.jsx renderuje .workarea + TrackBar zamiast overlay panelu nad Canvasem"
```

---

### Task 10: CSS w `tokens.css`

**Files:**
- Modify: `src/styles/tokens.css` (`.app`, `.panel`, mobile media query) + nowe bloki (`.workarea`, `.scene-wrap`, `.status-bar`, `.trackbar`, `.track-timeline`)

- [ ] **Step 1: `.app` staje się flex-column**

Zamień:

```css
.app {
  position: relative;
  width: 100%;
  height: 100%;
}
```

na:

```css
.app {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* Wiersz panel + scena, nad paskiem toru. Osobny od `.app`, żeby `.trackbar`
   mógł być zwykłym wierszem POD nim, a nie kolejnym dzieckiem overlay-a. */
.workarea {
  flex: 1;
  min-height: 0;
  display: flex;
}

.scene-wrap {
  flex: 1;
  min-width: 0;
}
```

- [ ] **Step 2: `.panel` przestaje być overlay-em**

Zamień:

```css
.panel {
  position: absolute;
  top: 0;
  left: 0;
  width: 300px;
  height: 100%;
  padding: 24px 20px;
  background: color-mix(in srgb, var(--bg-mid) 92%, transparent);
  backdrop-filter: blur(12px);
  border-right: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 22px;
}
```

na:

```css
/* Był `position: absolute` nad pełnoekranowym Canvasem — teraz prawdziwy
   wiersz flex w `.workarea`, żeby NIGDY nie chował się pod `.trackbar` pod
   spodem (dzielą wysokość ekranu, nie warstwę nakładania). */
.panel {
  width: 300px;
  flex: none;
  padding: 24px 20px;
  background: color-mix(in srgb, var(--bg-mid) 92%, transparent);
  backdrop-filter: blur(12px);
  border-right: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 22px;
}
```

- [ ] **Step 3: Przywrócić `position: absolute` na telefonie**

W bloku `@media (max-width: 720px)`, zamień:

```css
  .panel {
    top: auto;
    bottom: 0;
    width: 100%;
    height: auto;
    max-height: 48%;
    border-right: none;
    border-top: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
    padding: 16px;
    gap: 16px;
  }
```

na:

```css
  .panel {
    position: absolute;
    top: auto;
    left: 0;
    bottom: 0;
    width: 100%;
    height: auto;
    max-height: 48%;
    border-right: none;
    border-top: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
    padding: 16px;
    gap: 16px;
  }
```

(Znana, świadomie nierozwiązana w tej sesji rzecz: `.trackbar` na telefonie nie ma własnej mobilnej reguły, więc może się wizualnie nałożyć z tą pływającą szufladą panelu — decyzja #9 w spec-u, telefon jest drugorzędny. Sprawdzić w Task 12, osobna poprawka jeśli źle wygląda.)

- [ ] **Step 4: Nowe bloki CSS — dodać na końcu pliku, przed `@media (max-width: 720px)`**

```css
/* --- Status bar --- */

.status-bar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 -20px 4px;
  padding: 10px 20px;
  background: color-mix(in srgb, var(--bg-mid) 97%, transparent);
  backdrop-filter: blur(6px);
  border-top: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  font-size: 13px;
}

.status-bar__dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}

.status-bar__label {
  font-weight: 500;
}

.status-bar__meta {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
}

.status-bar__changed {
  color: var(--warn);
}

/* --- Tor lotu: pasek na całą szerokość ekranu, pod .workarea --- */

.trackbar {
  flex: none;
  background: color-mix(in srgb, var(--bg-mid) 96%, transparent);
  border-top: 1px solid color-mix(in srgb, var(--suit) 12%, transparent);
  padding: 14px 24px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.trackbar__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.trackbar__title {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 700;
}

.trackbar__summary {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--muted);
}

.trackbar__head .btn {
  margin-left: auto;
}

.trackbar--min .trackbar__body {
  display: none;
}

.trackbar__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 1040px;
}

/* --- Timeline z numerowanymi klatkami (TrackTimeline) --- */

.track-timeline__track {
  position: relative;
  padding-top: 22px;
}

.track-timeline__ticks {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 18px;
}

/* ponytail: procent liczony od 0-100% szerokości toru, bez uwzględnienia
   wcięcia gałki suwaka na krańcach — przy skrajnych klatkach znaczek bywa o
   kilka px obok gałki. Poprawić, jeśli w praktyce przeszkadza (wymagałoby
   mierzenia szerokości gałki w JS). */
.track-timeline__tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid var(--bg-mid);
  background: var(--muted);
  color: var(--bg-deep);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}

.track-timeline__tick.is-active {
  background: var(--air);
}

.track-timeline__density {
  position: absolute;
  top: 6px;
  left: 0;
  right: 0;
  height: 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--suit) 20%, transparent);
}

.track-timeline__list {
  margin-top: 10px;
}
```

- [ ] **Step 5: Wizualna weryfikacja składni CSS**

Run: `npm run build`
Expected: build przechodzi (Vite/PostCSS złapie błąd składni CSS, jeśli jakiś jest)

- [ ] **Step 6: Commit**

```bash
git add src/styles/tokens.css
git commit -m "style: .workarea/.trackbar/.status-bar/.track-timeline, .panel przestaje być overlay-em"
```

---

### Task 11: Numerowane znaczniki klatek w scenie 3D

**Files:**
- Modify: `src/scene/FlightPath.jsx`

**Interfaces:**
- Consumes: `DENSE_THRESHOLD` z `src/ui/trackTimeline.js` (Task 1).

- [ ] **Step 1: Import `Html` i `DENSE_THRESHOLD`**

Zamień:

```jsx
import { Line } from '@react-three/drei';
import { clipCurve } from '../anim/clip.js';
```

na:

```jsx
import { Line, Html } from '@react-three/drei';
import { clipCurve } from '../anim/clip.js';
import { DENSE_THRESHOLD } from '../ui/trackTimeline.js';
```

- [ ] **Step 2: Owinąć każdą klatkę w `<group>` i dodać numer**

Zamień blok renderujący kropki klatek:

```jsx
      {clip.keys.map((k, i) => (
        <mesh
          key={i}
          position={[k.at.x, k.at.y, k.at.z]}
          renderOrder={10}
          onPointerDown={(e) => {
            if (!editable) return;
            if (i !== selected) {
              e.stopPropagation();
              onSelect?.(i);
              return;
            }
            begin(e, 'plane');
          }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <sphereGeometry args={[i === selected ? 0.08 : 0.05, 16, 12]} />
          <meshBasicMaterial
            color={held === 'plane' && i === selected ? '#F5C518' : '#EF3B24'}
            transparent
            opacity={i === selected ? 0.95 : 0.5}
            depthTest={false}
          />
        </mesh>
      ))}
```

na:

```jsx
      {/*
        Numer nad kropką — instruktor klika w konkretną klatkę na scenie i widzi
        ten sam numer co na pasku toru na dole ekranu (`TrackTimeline`), jedno
        wspólne `selected`/`onSelect` steruje podświetleniem w obu miejscach.
        Chowa się przy gęstych torach (wzorce), tak jak numerowane znaczniki na
        timeline — więcej niż `DENSE_THRESHOLD` numerów w scenie byłoby czytelnym
        chaosem, nie pomocą.
      */}
      {clip.keys.map((k, i) => (
        <group key={i} position={[k.at.x, k.at.y, k.at.z]}>
          <mesh
            renderOrder={10}
            onPointerDown={(e) => {
              if (!editable) return;
              if (i !== selected) {
                e.stopPropagation();
                onSelect?.(i);
                return;
              }
              begin(e, 'plane');
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <sphereGeometry args={[i === selected ? 0.08 : 0.05, 16, 12]} />
            <meshBasicMaterial
              color={held === 'plane' && i === selected ? '#F5C518' : '#EF3B24'}
              transparent
              opacity={i === selected ? 0.95 : 0.5}
              depthTest={false}
            />
          </mesh>
          {clip.keys.length <= DENSE_THRESHOLD && (
            <Html center distanceFactor={10} style={{ pointerEvents: 'none' }}>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  fontSize: 10,
                  fontWeight: 700,
                  color: i === selected ? '#0a0908' : '#f3ece3',
                  background: i === selected ? '#EF3B24' : 'transparent',
                  padding: i === selected ? '1px 4px' : 0,
                  borderRadius: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                {i + 1}
              </span>
            </Html>
          )}
        </group>
      ))}
```

- [ ] **Step 3: Lint check**

Run: `npx eslint src/scene/FlightPath.jsx`
Expected: no errors

- [ ] **Step 4: Commit**

```bash
git add src/scene/FlightPath.jsx
git commit -m "feat: numerowane znaczniki klatek w scenie, zsynchronizowane z TrackTimeline"
```

---

### Task 12: Pełna weryfikacja, ręczne QA, handoff

**Files:**
- Modify: `docs/handoff.md`

- [ ] **Step 1: Automatyczna weryfikacja**

Run:
```bash
npm run build
npm run lint
npm run test:front
npm run verify
```
Expected: wszystkie cztery przechodzą bez błędów (dziś: 54/54 `test:front` — po tej zmianie oczekiwane 58/58, +4 nowe testy z Task 1, zero usuniętych).

- [ ] **Step 2: Ręczne QA w przeglądarce (`/browse`, desktop)**

Uruchom `./dev.sh` (backend :8000 + front :5174), zaloguj się, i sprawdź:
- Panel boczny nigdy nie chowa się pod paskiem toru przy różnych wysokościach okna.
- Pasek toru znika całkiem, gdy tor ma 1 klatkę (`Dodaj klatkę` w Tor lotu → pasek pojawia się; `Usuń klatkę` z powrotem do 1 → znika).
- Minimalizacja paska toru działa (przycisk, nie zamiast rozwinięcia startowego).
- Kliknięcie numerowanego znacznika w scenie 3D zaznacza tę samą klatkę na pasku toru i odwrotnie.
- Wstawienie wzorca z >20 klatkami (np. "Krąg" z dużym `patternKeys`) przełącza timeline na pasek gęstości + rozwijaną listę; numerki w scenie znikają.
- `QuickNav` (Pozycja ciała / Pozycja / Odtwarzanie) przewija i rozwija właściwą sekcję.
- `StatusBar` aktualizuje się przy zmianie aktywnego flyera i przy zaznaczaniu klatki.
- Formacja zwija się sama po wybraniu 2/4, zostaje rozwinięta przy 1.
- Szybki przegląd na wąskim oknie (mobile) — nie musi być idealne (decyzja #9), ale nie może być gorzej niż totalnie nieużywalne; jeśli pasek toru nachodzi brzydko na mobilną szufladę panelu, zanotować to w handoffie jako otwarty punkt, NIE naprawiać w tej sesji.

- [ ] **Step 3: Zaktualizować `docs/handoff.md`**

Dodać nową sekcję sesji na górze pliku (nad `## Ostatnia sesja: 2026-09-14 — wielu flyerów...`), opisującą: co zrobione (przeprojektowanie panelu, link do spec-a i planu, kluczowe decyzje), co otwarte (mobilne nałożenie `.trackbar`/`.panel`, jeśli zaobserwowane w Step 2), i że zasada „plan mode + 10 pytań" + „push + handoff" została zachowana.

- [ ] **Step 4: Commit i push**

```bash
git add docs/handoff.md
git commit -m "docs: handoff po przeprojektowaniu panelu sterowania"
git push
```

## Self-Review Notes

- **Pokrycie spec-a**: decyzja #1 (zero zmian stanu) → Global Constraints + brak nowego `useState`/`useHistory` poza `minimized`; #3 (TrackBar, numerki, próg gęstości, minimalizacja, chowanie przy 1 klatce) → Tasks 1-5, 9, 11; #4 (foldy nadal wielootwarte) → bez zmian w `Fold`, tylko `id` dochodzi (Task 7); #5 (Formacja zwija się) → Task 8 Step 1 (`open={formationCount === 1}`); #6 (Widok zwykły fold) → Task 8 Step 1 (bez `open`, jak dziś); #7 (StatusBar) → Task 6; #8 (nowe interakcje OK) → cały plan; #9 (mobile) → Task 10 Step 3 + Task 12 Step 2; #10 (weryfikacja) → Task 12; #11 (PoseTuner nieokrojony) → Task 8 nie rusza `PoseTuner.jsx` w ogóle.
- **Typy/nazwy propów sprawdzone krzyżowo**: `TrackBar`/`FlightPathSection` dzielą dokładnie te same nazwy (`onSelect`, `onMove`, `onAdd`, `onRemove`, …) — sprawdzone przeciw oryginalnemu wywołaniu `<FlightPathSection>` w dzisiejszym `ControlPanel.jsx`, nie zgadywane.
- **Brak placeholderów**: każdy krok ma pełny kod, żadnego "dodaj obsługę błędów" bez treści.
