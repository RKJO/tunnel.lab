# Sekwencja — etap A2 (UI) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Instruktor składa, odtwarza, poprawia i zapisuje Sekwencję Figur (np. Speed Routine D2W) w UI — z edytorem Figury (`dt`, „Za liderem", kod, grupa, dyscypliny), widokiem całości z paskiem kroków, pierścieniem obrotu, okruszkami i lokalną wersją kroku.

**Architecture:** Stan Sekwencji wchodzi do wartości historii `useHistory` w `App.jsx` (`{ count, flyers, sequence, open }`), więc Ctrl+Z cofa dane i tryb naraz. Logika wejścia/wyjścia z kroku, grupowanie ostrzeżeń, podział osi i obrót z pierścienia są czystymi funkcjami w `src/ui/sequenceMode.js` (testy `node --test`); operacje na krokach — w `src/anim/sequenceSteps.js` (A1). Widok całości to `bakeSequence` (A1) → zwykłe Tory w `Scene`, bez zmian w silniku odtwarzania poza `dt`. UI: nowe komponenty `SequenceEditor`, `SavedSequences`, `SequenceBar`, `Breadcrumbs`, `StepRotateRing`; zmiany w `ControlPanel`, `TrackBar`, `SavedFormations`, `Scene`, `FlightPath`.

**Tech Stack:** React 18 + three.js + @react-three/fiber + drei (src/), `node --test`, Playwright (e2e/), Django 5.2 + DRF (server/, bez zmian w A2).

**Spec:** `docs/superpowers/specs/2026-09-23-sekwencja-figury-design.md` (ustalenia 1–19, w tym „Decyzje z makiety (2026-09-24)") · wymagania: `docs/superpowers/plans/2026-09-23-sekwencja-etap-a.md`, sekcja „Wymagania A2" (S1–S7, C1–C4, P1–P2, E1–E6, M1–M5, T1–T4) · makieta: https://claude.ai/artifact/JusGnx5sW3QspDPn4V7j93

## Global Constraints

- Każdy task zostawia zielone: `npm run test:front`, `npm run lint`, `npm run lint:server`, `cd server && .venv/bin/python manage.py test`; taski z e2e — także `npm run test:e2e` (wymaga przygotowania z README: konto `demo`, `npm run dump`, `import_poses`).
- Komentarze i teksty UI po polsku, w stylu otaczającego kodu (komentarz mówi „dlaczego", nie „co"). Uproszczenia ze świadomym sufitem oznaczać `ponytail:`.
- „Figura" w UI i w tekstach; w kodzie zostaje `formation`/`Formation` (tabela `library_formation`, klasa, moduł `formation.js`).
- Style tylko w `src/styles/tokens.css`, przez zmienne (`--air`, `--warn`, `--suit`, `--muted`, `--bg-mid`, `--bg-deep`, `--font-mono`, `--font-display`). Telefon = `@media (max-width: 720px)` (jedyny breakpoint).
- Żadnych nowych zależności npm.
- Krok Sekwencji: `{ figure, mirror, pinned, rotate /* ° */, lead /* s */, local? }`; `rotate` w konwencji kursu `atan2(x, z)`, `+` = przeciwnie do wskazówek zegara z góry.
- Liczba flyerów: `1 | 2 | 4`. `dt`, `lead` ≥ 0 (s). Próg `GAP_METERS = 0.3` z A1 bez zmian.
- Zapis rekordu: `saveMode(name, records, loadedId)` liczy trafienie tylko wśród własnych (`mine !== false`); „Nadpisz" zawsze z `window.confirm` i `btn--warn`.
- E2E tworzą dane przez API (`e2e/api.js`) i sprzątają po sobie (kolejność usuwania: Sekwencje → Figury → Tory, inaczej 409).
- Commit po każdym tasku, wiadomość po polsku, z linią `Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>`. Gałąź `claude/sekwencja`, bez pushu do `main`.

## Review Focus

1. **Ctrl+Z przez wejście w krok i wyjście z niego.** Cofnięcie po „✎ Otwórz" wraca do widoku Sekwencji i edytora sprzed wejścia; cofnięcie po powrocie z ruszonym waypointem zdejmuje lokalną wersję. Po cofnięciu WEJŚCIA `loadedTrackIds` zostają puste (`ponytail:` w `leaveStep`) — zapis Figury wymaga wtedy ponownego wczytania Torów. Test: Task 2 (tożsamość kroków po wejściu i wyjściu bez zmian), QA T4.
2. **Sekwencja o innej liczbie flyerów niż edytor** (2-way w edytorze 1-way; „Śledź" na P#2). Scena przycina `activeFlyer` do liczby flyerów, które rysuje; widok Sekwencji nie zmienia `activeFlyer` edytora. Test: Task 7 (`sceneActive`), QA T4.
3. **Figura zniknęła albo zmieniła liczbę flyerów po złożeniu Sekwencji** (`missing` z A1). Wiersz kroku pokazuje „?" i ostrzeżenie „brak Figury…", „✎ Otwórz" i pierścień są niedostępne, scena rysuje resztę — nigdy biały ekran. Test: Task 2 (`warningText` dla `missing`), Task 6 (lista z `figureOf → null`).
4. **Dolot i przestój na osi całości.** Segment kroku zawiera jego dolot, suma segmentów = całość, klik w segment przewija na start kroku (po dolocie). Test: Task 2 (`segmentsOf`, `stepAt`).
5. **Pierścień przeciągany palcem albo przerwany gestem systemowym.** Jedno przeciągnięcie = jeden krok Ctrl+Z, `onPointerCancel` zamyka gest (inaczej kolejne edycje skleiłyby się w jeden krok). Test: Task 2 (`ringRotate` zgodny z `rotateAbout`), Task 7 (gest przez `beginGesture`/`endGesture`), QA T4 na telefonie.

## Mapa plików

| Plik | Odpowiedzialność | Task |
|---|---|---|
| `src/anim/sequenceSteps.js` (+test) | `insertStep`, `canRepeat`, `withLocal` per flyer, `repeatWithMirror` z odbitym `local` (M4) | 1 |
| `src/anim/formation.js` (+test) | `FIGURE_GROUP_LABELS`, `followLeader`, `offLeaderFlyers` (E4) | 1 |
| `src/anim/clip.js` (+test) | `timeNearPoint` (klik w tor, C1) | 1 |
| `src/ui/sequenceMode.js` (+test, nowy) | tryb, wejście/wyjście z kroku (S1, S2), `stepAt`, `segmentsOf`, ostrzeżenia (E1), `ringRotate` (C4) | 2 |
| `src/ui/conflicts.js` (+test, nowy) | 409 jako zdanie (E6) | 2 |
| `src/scene/clock.js` (+test, nowy) | granice zegara z `dt` (C3) | 3 |
| `src/scene/Scene.jsx` | `dt` przy próbkowaniu, zegar; tryb Sekwencji (C1), pierścień | 3, 7 |
| `src/scene/FlightPath.jsx` | limit punktów (C2), `handles`, `onLinePick` | 3, 7 |
| `src/ui/TrackTimeline.jsx`, `AnimationSection.jsx`, `TrackBar.jsx` | `dt` (C3); tryb Sekwencji w pasku (P1, M1) | 3, 7 |
| `src/ui/useLibrary.js` | Sekwencje, dyscypliny, kopie, 409, settery (E5, E6) | 4 |
| `src/ui/SavedFormations.jsx`, `SavedTracks.jsx`, `SavePose.jsx`, `ControlPanel.jsx`, `QuickNav.jsx` | edytor Figury (E3, E4), `mine` w trafieniu, blokady trybu kroku (S3) | 5, 6, 8 |
| `src/ui/SequenceEditor.jsx`, `SavedSequences.jsx` (nowe) | panel Sekwencji (E1, E2) | 6 |
| `src/ui/SequenceBar.jsx` (nowy) | pola kroku (M1), oś całości (P1), podsumowanie | 7, 8 |
| `src/ui/Breadcrumbs.jsx` (nowy) | okruszki (P2), przełącznik flyera (M3) | 7 |
| `src/scene/StepRotateRing.jsx` (nowy) | pierścień obrotu (C4) | 7 |
| `src/App.jsx` | stan i przepływ: `dt`, Sekwencja w historii, tryby, `leaveStep` (S1–S7, M2, M5) | 3–8 |
| `src/styles/tokens.css` | style nowych elementów | 5–7 |
| `e2e/api.js`, `e2e/sequence.spec.js`, `e2e/qa-seed.spec.js` (nowe) | dane testowe przez API, T1–T3, dane do QA T4 | 5–9 |

## Wspólny model stanu (czytają go Taski 2–8)

```js
// Wartość historii (useHistory) w App.jsx:
{
  count: 1 | 2 | 4,                                   // flyerzy w EDYTORZE
  flyers: [{ poseId, clip, offset: { x, z }, dt }],   // dt: s, start flyera względem Figury (Task 3)
  sequence: null | { id: string | null, count: 1 | 2 | 4 | null, steps: Step[] },   // Task 6
  open: null | { k, base: Clip[], prev: { count, flyers } },                        // Task 6/8 (S1)
}
// Poza historią (nawigacja, nie edycja):
seqView: 'sequence' | 'figure'            // co widać, gdy Sekwencja jest otwarta
seqSel: number                            // zaznaczony krok
seqSaved: Step[] | null                   // tablica kroków ostatnio zapisana/wczytana (S7: tożsamość)
returnIds: null | { tracks, formation }   // loadedTrackIds/loadedFormationId sprzed wejścia w krok (Task 8)
// Tryb: stepMode(value, seqView) → 'step' | 'sequence' | 'figure'
```

---

### Task 1: Czyste funkcje kroków, Figury i Toru

**Files:**
- Modify: `src/anim/sequenceSteps.js`, `src/anim/formation.js`, `src/anim/clip.js`
- Test: `src/anim/sequenceSteps.test.mjs`, `src/anim/formation.test.mjs`, `src/anim/clip.test.mjs`

**Interfaces:**
- Consumes (A1): `normalizeStep`, `mirrorClip(clip, frontOf(idx))` z `sequence.js`; `defineClip`, `clipToJSON`, `clipDuration` z `clip.js`.
- Produces:
  - `insertStep(steps, at, figure, group = 'free') → Step[]` — nowy krok na indeksie `at`, przypięty dla snake/vertical/mixer/exit.
  - `canRepeat(steps) → boolean` — `steps.length > 0` i żaden krok nie ma `mirror`.
  - `withLocal(steps, k, clips)` — `clips[i]` może być `null` (flyer nieruszony); nowe wpisy dopisują się do istniejącego `local`; same `null` → te same kroki (tożsamość).
  - `repeatWithMirror(steps, groupOf, frontOf = () => 0)` — runda 2 dostaje ODBITY `local` (M4), runda 3 — ten sam.
  - `FIGURE_GROUP_LABELS: Record<group, string>`.
  - `followLeader(flyers, delta) → flyers` — Tor, `poseId` i `offset` lidera, `dt = i·Δ`.
  - `offLeaderFlyers(flyers, trackIds = []) → number[]` — indeksy flyerów na Torze lidera z innym `dt` I innym `offset`.
  - `timeNearPoint(clip, point) → number` — czas (s, w skali `t` Toru) najbliżej punktu.

- [x] **Step 1: Testy operacji na krokach (failing)**

W `src/anim/sequenceSteps.test.mjs` ZASTĄP istniejący import z `./sequenceSteps.js` poniższym i ZASTĄP test „×3: odbita kopia gubi lokalną wersję, zwykłe kopie ją zachowują" czterema testami niżej:

```js
import {
  addStep, removeStep, moveStep, toggleMirror, repeatWithMirror, revertStep, withLocal, applyToRepeats,
  insertStep, canRepeat, localJSON,
} from './sequenceSteps.js';
```

```js
test('wstaw po zaznaczonym: nowy krok na miejscu `at`, przypięcie wg grupy', () => {
  const out = insertStep([s('a'), s('b')], 1, 'S-1', 'snake');
  assert.deepEqual(out.map((st) => st.figure), ['a', 'S-1', 'b']);
  assert.equal(out[1].pinned, true);
  assert.deepEqual(insertStep([], 0, 'T', 'transition'), [s('T')]);
});

test('×3 tylko z jednej rundy: krok w lustrze wyłącza powtórzenie', () => {
  assert.equal(canRepeat([s('a')]), true);
  assert.equal(canRepeat([]), false);
  assert.equal(canRepeat([s('a'), s('b', { mirror: true })]), false);
});

test('×3: runda w lustrze dostaje ODBITĄ lokalną wersję, runda 3 — tę samą (spec, ustalenie 17)', () => {
  const local = { 0: localJSON(clip(0.2)) };
  const out = repeatWithMirror([s('S-1', { local, pinned: true })], groupOf);
  const expected = localJSON(mirrorClip(defineClip({ id: 'S-1@0', ...local[0] }), () => 0));
  assert.deepEqual(out[1].local[0], expected);
  assert.equal(out[1].pinned, true);
  assert.deepEqual(out[2].local, local);
  // Kontrola negatywna: odbicie naprawdę zmienia tor (co najmniej kurs waypointów).
  assert.notDeepEqual(out[1].local[0].waypoints, local[0].waypoints);
});

test('lokalna wersja tylko dla ruszonych flyerów, dopisuje się do istniejącej', () => {
  const first = withLocal([s('a')], 0, [clip(0.2)]);
  const both = withLocal(first, 0, [null, clip(0.3)]);
  assert.equal(both[0].local[0].waypoints[0].at.x, 0.2);
  assert.equal(both[0].local[1].waypoints[0].at.x, 0.3);
  const none = [s('a')];
  assert.equal(withLocal(none, 0, [null]), none);
});
```

- [x] **Step 2: Uruchom — ma paść**

Run: `node --test src/anim/sequenceSteps.test.mjs`
Expected: FAIL — SyntaxError: brak eksportu `insertStep` z `./sequenceSteps.js`.

- [x] **Step 3: Implementacja w `src/anim/sequenceSteps.js`**

Pod `addStep` dopisz:

```js
/** Krok wstawiony po zaznaczonym (makieta 2026-09-24): `at` = indeks nowego kroku. */
export const insertStep = (steps, at, figure, group = 'free') => [
  ...steps.slice(0, at),
  ...addStep([], figure, group),
  ...steps.slice(at),
];

/** „×3" robi się z jednej rundy — krok w lustrze znaczy, że powtórzenia już są (spec, ustalenie 17). */
export const canRepeat = (steps) => steps.length > 0 && !steps.some((st) => st.mirror);

/** Lokalna wersja kroku odbita względem Sideline — wspólne dla ×3 i „Zastosuj do powtórzeń". */
function mirrorLocal(local, figure, frontOf) {
  return Object.fromEntries(
    Object.entries(local).map(([fi, c]) => {
      const clip = defineClip({ id: `${figure}@${fi}`, ...c });
      return [fi, localJSON(mirrorClip(clip, (w) => frontOf(clip, w)))];
    })
  );
}
```

Zastąp `repeatWithMirror` razem z komentarzem nad nią:

```js
/**
 * Speed Routine: środek ×3, runda 2 w lustrze w całości (FAI A1 „right in the
 * second Snake"). Wejście i wyjście zostają raz, na brzegach.
 * Odbita kopia: obrót ze zmienionym znakiem (lustro odwraca kierunek obrotu)
 * i ODBITA lokalna wersja — ta sama reguła co „Zastosuj do powtórzeń" (spec,
 * ustalenie 17), więc poprawka z rundy 1 leci też w rundzie 2.
 */
export function repeatWithMirror(steps, groupOf, frontOf = () => 0) {
  const edge = (g) => g === 'entry' || g === 'exit';
  const head = steps.filter((st) => groupOf(st.figure) === 'entry');
  const tail = steps.filter((st) => groupOf(st.figure) === 'exit');
  const body = steps.filter((st) => !edge(groupOf(st.figure)));
  const flip = body.map((st) => ({
    ...st,
    mirror: !st.mirror,
    rotate: -(st.rotate ?? 0),
    ...(st.local ? { local: mirrorLocal(st.local, st.figure, frontOf) } : {}),
  }));
  return [...head, ...body, ...flip, ...body.map((st) => ({ ...st })), ...tail];
}
```

Zastąp `withLocal`:

```js
/**
 * Lokalna wersja kroku z Torów edytora — przypięta, bo miejsce ustaliła ręka.
 * `clips[i] === null` = flyer nieruszony: nie dostaje kopii (spec, ustalenie 10:
 * `local[flyer]`), a wcześniejsze kopie innych flyerów zostają.
 */
export function withLocal(steps, k, clips) {
  const fresh = Object.fromEntries(clips.flatMap((c, i) => (c ? [[i, localJSON(c)]] : [])));
  if (Object.keys(fresh).length === 0) return steps;
  return steps.map((st, i) => (i === k ? { ...st, pinned: true, local: { ...st.local, ...fresh } } : st));
}
```

W `applyToRepeats` zastąp całe wyrażenie `const local = Object.fromEntries(...)` jedną linią:

```js
    const local = flip ? mirrorLocal(src.local, st.figure, frontOf) : src.local;
```

- [x] **Step 4: Testy Figury (failing)** — w `src/anim/formation.test.mjs` ZASTĄP istniejący import z `./formation.js` poniższym (nie dopisuj drugiej linii — zdublowany `FIGURE_GROUPS` to SyntaxError) i dopisz testy:

```js
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS, followLeader, offLeaderFlyers } from './formation.js';

test('etykiety grup po polsku dla każdej grupy', () => {
  assert.deepEqual(Object.keys(FIGURE_GROUP_LABELS).sort(), [...FIGURE_GROUPS].sort());
  assert.equal(FIGURE_GROUP_LABELS.transition, 'Przejście');
});

test('Za liderem: Tor, pozycja i miejsce lidera, opóźnienia 0, Δ, 2Δ, 3Δ', () => {
  const A = { waypoints: [] };
  const B = { waypoints: [] };
  const fl = [
    { clip: A, poseId: 'p', offset: { x: 0.3, z: 0 }, dt: 0.2 },
    { clip: B, poseId: 'q', offset: { x: -0.4, z: 0 }, dt: 0 },
    { clip: B, poseId: 'q', offset: { x: 0, z: 0.4 }, dt: 0 },
    { clip: B, poseId: 'q', offset: { x: 0, z: -0.4 }, dt: 0 },
  ];
  const out = followLeader(fl, 0.8);
  assert.ok(out.every((f) => f.clip === A && f.poseId === 'p' && f.offset.x === 0.3 && f.offset.z === 0));
  assert.deepEqual(out.map((f) => f.dt), [0, 0.8, 1.6, 2.4]);
  assert.notEqual(out[1].offset, fl[0].offset); // kopia, nie wspólny obiekt
});

test('nie leci torem lidera: ten sam Tor, inne dt I inne miejsce', () => {
  const A = { waypoints: [] };
  const lead = { clip: A, offset: { x: 0, z: 0 }, dt: 0 };
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0.6, z: 0 }, dt: 0.8 }]), [1]);
  // Kontrole negatywne: to samo miejsce albo ten sam czas — leci torem lidera; inny Tor — nie dotyczy.
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0, z: 0 }, dt: 0.8 }]), []);
  assert.deepEqual(offLeaderFlyers([lead, { clip: A, offset: { x: 0.6, z: 0 }, dt: 0 }]), []);
  assert.deepEqual(offLeaderFlyers([lead, { clip: { waypoints: [] }, offset: { x: 0.6, z: 0 }, dt: 0.8 }]), []);
  // Ten sam zapisany Tor rozpoznany po id, gdy obiekty klipów są różne (wczytane osobno).
  assert.deepEqual(
    offLeaderFlyers([lead, { clip: { waypoints: [] }, offset: { x: 0.6, z: 0 }, dt: 0.8 }], ['s1', 's1']),
    [1]
  );
});
```

- [x] **Step 5: Implementacja w `src/anim/formation.js`** — pod `FIGURE_GROUPS`:

```js
/** Nazwy grup w UI (Figury) — klucze te same co `FIGURE_GROUPS`, test pilnuje. */
export const FIGURE_GROUP_LABELS = {
  snake: 'Snake', vertical: 'Vertical', mixer: 'Mixer', transition: 'Przejście', entry: 'Wejście',
  exit: 'Wyjście', random: 'Random', block: 'Block', skill: 'Skill', free: 'Dowolna',
};
```

Na końcu pliku:

```js
/**
 * „Za liderem" (spec, ustalenie 12): wszyscy na Torze lidera, w JEGO miejscu
 * w szyku, z opóźnieniami 0, Δ, 2Δ, 3Δ. Wspólny Tor + `dt` działa tylko przy
 * wspólnym przesunięciu — inaczej P#2 w chwili t+dt nie jest tam, gdzie P#1 w t.
 */
export function followLeader(flyers, delta) {
  const lead = flyers[0];
  return flyers.map((f, i) => ({
    ...f,
    clip: lead.clip,
    poseId: lead.poseId,
    offset: { ...lead.offset },
    dt: Math.round(i * delta * 1000) / 1000,
  }));
}

/**
 * Flyerzy na Torze lidera, którzy nie lecą jego torem (E4): inne opóźnienie
 * I inne miejsce w szyku. „Ten sam Tor" = ten sam obiekt klipu albo ten sam
 * zapisany rekord (`trackIds`). Zwraca indeksy flyerów.
 */
export function offLeaderFlyers(flyers, trackIds = []) {
  const lead = flyers[0];
  const sameTrack = (f, i) => f.clip === lead.clip || (trackIds[i] != null && trackIds[i] === trackIds[0]);
  return flyers.flatMap((f, i) => {
    if (i === 0 || !sameTrack(f, i)) return [];
    const otherTime = (f.dt ?? 0) !== (lead.dt ?? 0);
    const otherPlace = f.offset.x !== lead.offset.x || f.offset.z !== lead.offset.z;
    return otherTime && otherPlace ? [i] : [];
  });
}
```

- [x] **Step 6: Test `timeNearPoint` (failing)** — w `src/anim/clip.test.mjs` dopisz `timeNearPoint` do importu z `./clip.js` i test:

```js
test('czas najbliżej punktu: rzut na przęsło, liniowo w czasie', () => {
  const c = defineClip({ id: 'n', waypoints: [
    { t: 0, at: { x: 0, y: 1, z: 0 } },
    { t: 2, at: { x: 2, y: 1, z: 0 } },
    { t: 3, at: { x: 2, y: 1, z: 1 } },
  ] });
  assert.ok(Math.abs(timeNearPoint(c, { x: 1.5, y: 1, z: 0.2 }) - 1.5) < 1e-9);
  assert.ok(Math.abs(timeNearPoint(c, { x: 2.1, y: 1, z: 0.5 }) - 2.5) < 1e-9);
  assert.equal(timeNearPoint(c, { x: -5, y: 1, z: 0 }), 0);
  const one = defineClip({ id: 'j', waypoints: [{ t: 4, at: { x: 0, y: 1, z: 0 } }] });
  assert.equal(timeNearPoint(one, { x: 9, y: 9, z: 9 }), 4);
});
```

- [x] **Step 7: Implementacja w `src/anim/clip.js`** — pod `positionAt`:

```js
/**
 * Czas na torze najbliżej punktu — klik w linię w widoku Sekwencji przewija
 * tam czas (A2, C1). Przęsła liczone jak odcinki między waypointami: kilka cm
 * różnicy względem krzywej nie zmienia, który moment się wybiera.
 */
export function timeNearPoint(clip, point) {
  const w = clip.waypoints;
  if (w.length < 2) return w[0].t;
  const spans = clip.closed ? w.length : w.length - 1;
  const end = w[0].t + clipDuration(clip);
  let best = { d: Infinity, t: w[0].t };
  for (let i = 0; i < spans; i++) {
    const a = w[i];
    const b = w[(i + 1) % w.length];
    const tb = i + 1 < w.length ? b.t : end;
    const ab = { x: b.at.x - a.at.x, y: b.at.y - a.at.y, z: b.at.z - a.at.z };
    const len2 = ab.x ** 2 + ab.y ** 2 + ab.z ** 2;
    const dot = (point.x - a.at.x) * ab.x + (point.y - a.at.y) * ab.y + (point.z - a.at.z) * ab.z;
    const u = len2 > 0 ? Math.max(0, Math.min(1, dot / len2)) : 0;
    const d = Math.hypot(a.at.x + ab.x * u - point.x, a.at.y + ab.y * u - point.y, a.at.z + ab.z * u - point.z);
    if (d < best.d) best = { d, t: a.t + (tb - a.t) * u };
  }
  return best.t;
}
```

- [x] **Step 8: Uruchom — ma przejść**

Run: `node --test src/anim/sequenceSteps.test.mjs src/anim/formation.test.mjs src/anim/clip.test.mjs && npm run test:front && npm run lint`
Expected: PASS, lint czysty.

- [x] **Step 9: Mutacja (dowód, że test ×3 pilnuje)** — w `repeatWithMirror` zamień `local: mirrorLocal(st.local, st.figure, frontOf)` na `local: st.local` → test „×3: runda w lustrze dostaje ODBITĄ…" pada. Przywróć.

- [x] **Step 10: Commit**

```bash
git add src/anim/sequenceSteps.js src/anim/sequenceSteps.test.mjs src/anim/formation.js src/anim/formation.test.mjs src/anim/clip.js src/anim/clip.test.mjs
git commit -m "Kroki: wstawianie po zaznaczonym, ×3 z odbitą lokalną wersją, Za liderem, czas przy punkcie" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Tryb Sekwencji i odmowy serwera jako czyste funkcje

**Files:**
- Create: `src/ui/sequenceMode.js`, `src/ui/sequenceMode.test.mjs`, `src/ui/conflicts.js`, `src/ui/conflicts.test.mjs`

**Interfaces:**
- Consumes: `withLocal` (Task 1), `wrap` z `src/anim/orientation.js`; w teście `rotateAbout`, `normalizeStep` z `src/anim/sequence.js`, `defineClip`.
- Produces (`src/ui/sequenceMode.js`):
  - `stepMode(value, seqView) → 'step' | 'sequence' | 'figure'`
  - `emptySequence() → { id: null, count: null, steps: [] }`
  - `sequenceFromRecord(rec) → { id, count, steps }`
  - `liveTouched(value) → boolean`
  - `leaveStepValue(value) → value` (bez `open`; ruszone Tory w `local` kroku; bez otwartego kroku zwraca `value`)
  - `enterStepValue(value, k, clips, dts, poseIdOf) → value` (wejście; `value` bez `open`)
  - `stepAt(starts, t) → number`
  - `segmentsOf(starts, steps, duration) → [{ from, to }]`
  - `groupWarnings(warnings) → [{ step, kind, info, flyers: number[], at, detail, where }]`
  - `warningText(row) → string`, `flyersLabel(flyers) → string`
  - `ringRotate(pivot, rawEnd, point) → number` (°, całkowite, −180…180)
- Produces (`src/ui/conflicts.js`): `conflictMessage(kind, body, ctx) → string`, `kind ∈ 'pose-delete' | 'track-delete' | 'figure-delete' | 'figure-count' | 'copy'`, `ctx = { tracks?, formations?, sequences?, records? }` (listy `{ id, label, mine }`).

- [x] **Step 1: Testy `sequenceMode` (failing)** — utwórz `src/ui/sequenceMode.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { normalizeStep, rotateAbout } from '../anim/sequence.js';
import { wrap } from '../anim/orientation.js';
import {
  stepMode, emptySequence, sequenceFromRecord, liveTouched, leaveStepValue, enterStepValue,
  stepAt, segmentsOf, groupWarnings, warningText, flyersLabel, ringRotate,
} from './sequenceMode.js';

const c = (x) => defineClip({ id: 'c', waypoints: [
  { t: 0, at: { x, y: 1.5, z: 0 } }, { t: 1, at: { x, y: 1.5, z: 0.5 } }] });
const base = {
  count: 1,
  flyers: [{ poseId: 'p', clip: c(0), offset: { x: 0, z: 0 }, dt: 0 }],
  sequence: { id: null, count: 2, steps: [normalizeStep({ figure: 'A' }), normalizeStep({ figure: 'B' })] },
  open: null,
};

test('tryb: bez Sekwencji zawsze figura, z Sekwencją wg widoku, otwarty krok wygrywa', () => {
  assert.equal(stepMode({ ...base, sequence: null }, 'sequence'), 'figure');
  assert.equal(stepMode(base, 'sequence'), 'sequence');
  assert.equal(stepMode(base, 'figure'), 'figure');
  assert.equal(stepMode(enterStepValue(base, 0, [c(1)], [0], () => 'p'), 'figure'), 'step');
});

test('nowa Sekwencja bez liczby flyerów; rekord → tylko edytowane pola', () => {
  assert.deepEqual(emptySequence(), { id: null, count: null, steps: [] });
  const rec = { id: 's', label: 'L', count: 2, steps: [], mine: true, disciplines: [] };
  assert.deepEqual(sequenceFromRecord(rec), { id: 's', count: 2, steps: [] });
});

test('wejście w krok i wyjście bez zmian: edytor wraca, kroki te same (tożsamość, S7)', () => {
  const inside = enterStepValue(base, 1, [c(1), c(2)], [0, 0.8], () => 'p');
  assert.equal(inside.count, 2);
  assert.deepEqual(inside.flyers.map((f) => f.dt), [0, 0.8]);
  assert.deepEqual(inside.flyers[1].offset, { x: 0, z: 0 });
  assert.equal(liveTouched(inside), false);
  const out = leaveStepValue(inside);
  assert.equal(out.sequence.steps, base.sequence.steps);
  assert.equal(out.flyers, base.flyers);
  assert.equal(out.count, 1);
  assert.equal(out.open, null);
  assert.equal(leaveStepValue(base), base);
});

test('ruszony Tor P#2 trafia do local[1], krok przypięty; P#1 bez kopii', () => {
  const inside = enterStepValue(base, 1, [c(1), c(2)], [0, 0], () => 'p');
  const moved = { ...inside, flyers: inside.flyers.map((f, i) => (i === 1 ? { ...f, clip: c(2.5) } : f)) };
  assert.equal(liveTouched(moved), true);
  const st = leaveStepValue(moved).sequence.steps[1];
  assert.equal(st.pinned, true);
  assert.deepEqual(Object.keys(st.local), ['1']);
  assert.equal(st.local[1].waypoints[0].at.x, 2.5);
});

test('krok zniknął w trakcie (cofnięty, usunięty) — wyjście bez wyjątku i bez lokalnej wersji', () => {
  const inside = enterStepValue(base, 1, [c(1)], [0], () => 'p');
  const shorter = {
    ...inside,
    sequence: { ...inside.sequence, steps: inside.sequence.steps.slice(0, 1) },
    flyers: [{ ...inside.flyers[0], clip: c(9) }],
  };
  const out = leaveStepValue(shorter);
  assert.equal(out.sequence.steps.length, 1);
  assert.equal(out.sequence.steps[0].local, undefined);
});

test('oś całości: dolot należy do swojego kroku, suma = całość; krok w chwili t', () => {
  const steps = [normalizeStep({ figure: 'A' }), normalizeStep({ figure: 'B', lead: 1 })];
  assert.deepEqual(segmentsOf([0, 5], steps, 9), [{ from: 0, to: 4 }, { from: 4, to: 9 }]);
  assert.equal(stepAt([0, 5], 4.5), 0);
  assert.equal(stepAt([0, 5], 5), 1);
  assert.equal(stepAt([], 3), 0);
});

test('ostrzeżenia: po (krok, rodzaj), flyerzy razem, informacja na końcu kroku', () => {
  const rows = groupWarnings([
    { kind: 'shifted', step: 1, at: 4, detail: 1 },
    { kind: 'gap', step: 1, flyer: 1, at: 4, detail: 0.5 },
    { kind: 'gap', step: 1, flyer: 0, at: 4, detail: 0.5 },
    { kind: 'late', step: 0, flyer: 1, at: 1, detail: 0.6 },
  ]);
  assert.deepEqual(rows.map((r) => [r.step, r.kind, r.flyers]), [[0, 'late', [1]], [1, 'gap', [1, 0]], [1, 'shifted', []]]);
  assert.equal(rows[2].info, true);
  assert.equal(flyersLabel([0, 1]), 'P#1, P#2');
});

test('teksty ostrzeżeń po polsku, z przecinkiem dziesiętnym', () => {
  assert.equal(warningText({ kind: 'gap', detail: 1 }), 'luka 1,00 m');
  assert.equal(warningText({ kind: 'shifted', detail: 1 }), 'przesunięty o 1,00 m');
  assert.equal(warningText({ kind: 'late', detail: 0.6 }), 'nie zdąży o 0,6 s');
  assert.equal(warningText({ kind: 'idle', detail: 0.4 }), 'przestój 0,4 s');
  assert.equal(warningText({ kind: 'orientation', detail: 'head-down → head-up' }), 'orientacja Head down → Head up');
  assert.equal(warningText({ kind: 'outside', detail: 0.12, where: 'net' }), 'poza komorą (pod siatką) o 0,12 m');
  assert.equal(warningText({ kind: 'outside', detail: 0.12, where: 'wall' }), 'poza komorą (za szybą) o 0,12 m');
  assert.equal(warningText({ kind: 'missing', detail: 's1' }), 'brak Figury „s1” albo inna liczba flyerów');
});

test('pierścień: po obrocie kierunek start→koniec wskazuje kursor (zgodnie z rotateAbout)', () => {
  const pivot = { x: 0.5, y: 1.5, z: 0 };
  const rawEnd = { x: 1.5, y: 1.5, z: 0 };
  const clip = defineClip({ id: 'r', waypoints: [{ t: 0, at: pivot, heading: 0 }, { t: 1, at: rawEnd, heading: 0 }] });
  for (const target of [{ x: 0.5, y: 1.5, z: 1 }, { x: -0.5, y: 1.5, z: 0 }, { x: 0.5, y: 1.5, z: -1 }]) {
    const deg = ringRotate(pivot, rawEnd, target);
    const end = rotateAbout(clip, pivot, deg).waypoints[1].at;
    const want = Math.atan2(target.x - pivot.x, target.z - pivot.z);
    const got = Math.atan2(end.x - pivot.x, end.z - pivot.z);
    assert.ok(Math.abs(wrap(((got - want) * 180) / Math.PI)) < 1, `obrót ${deg}°`);
  }
  assert.equal(ringRotate(pivot, rawEnd, { x: 3, y: 1.5, z: 0 }), 0);
});
```

- [x] **Step 2: Uruchom — ma paść**

Run: `node --test src/ui/sequenceMode.test.mjs`
Expected: FAIL — `Cannot find module './sequenceMode.js'`.

- [x] **Step 3: Implementacja** — utwórz `src/ui/sequenceMode.js`:

```js
import { withLocal } from '../anim/sequenceSteps.js';
import { wrap } from '../anim/orientation.js';

/**
 * Tryb edytora z wartości historii (spec, ustalenie 9; A2 S1):
 *   'step'     — otwarty krok Sekwencji: edytor pokazuje Tory tego kroku,
 *   'sequence' — widok całej Sekwencji,
 *   'figure'   — zwykła edycja (Sekwencja może być otwarta obok).
 * `seqView` jest poza historią: to nawigacja, nie edycja.
 */
export function stepMode(value, seqView) {
  if (value.open) return 'step';
  return value.sequence && seqView === 'sequence' ? 'sequence' : 'figure';
}

/** Nowa Sekwencja — liczbę flyerów ustali pierwszy krok (spec, ustalenie 18). */
export const emptySequence = () => ({ id: null, count: null, steps: [] });

/** Rekord z biblioteki → wartość w historii: tylko to, co edytor zmienia. */
export const sequenceFromRecord = (rec) => ({ id: rec.id, count: rec.count, steps: rec.steps });

/** Czy Tory otwartego kroku różnią się od tych z chwili wejścia (S1 — bez refów w renderze). */
export const liveTouched = (value) =>
  Boolean(value.open) && value.flyers.some((f, i) => f.clip !== value.open.base[i]);

/**
 * Wyjście z kroku (S2): ruszone Tory idą do `local` kroku, edytor wraca do
 * stanu sprzed wejścia. Krok, którego już nie ma (usunięty, cofnięty), niczego
 * nie dostaje — lokalna wersja przepada razem z nim, bez wyjątku.
 */
export function leaveStepValue(value) {
  const { open } = value;
  if (!open) return value;
  const { steps } = value.sequence;
  const touched = value.flyers.map((f, i) => (f.clip !== open.base[i] ? f.clip : null));
  const next = open.k < steps.length ? withLocal(steps, open.k, touched) : steps;
  return { ...open.prev, sequence: { ...value.sequence, steps: next }, open: null };
}

/**
 * Wejście w krok k (S1): JEDEN commit niesie tryb i dane, więc Ctrl+Z cofa
 * jedno i drugie naraz. `clips` — Tory kroku tak, jak lecą w Sekwencji
 * (`bakeSequence(...).stepClips[k]`, offset już w nich), `dts` — opóźnienia
 * flyerów Figury. `value` nie może mieć otwartego kroku (najpierw `leaveStepValue`).
 */
export function enterStepValue(value, k, clips, dts, poseIdOf) {
  return {
    count: clips.length,
    flyers: clips.map((clip, i) => ({ poseId: poseIdOf(clip), clip, offset: { x: 0, z: 0 }, dt: dts[i] ?? 0 })),
    sequence: value.sequence,
    open: { k, base: clips, prev: { count: value.count, flyers: value.flyers } },
  };
}

/** Krok, który gra w chwili `t`: ostatni ze startem ≤ t. */
export function stepAt(starts, t) {
  let k = 0;
  starts.forEach((s, i) => {
    if (s <= t + 1e-9) k = i;
  });
  return k;
}

/**
 * Podział osi całości na kroki (P1): krok k trwa od końca poprzedniego do
 * swojego końca — dolot należy do kroku, który na niego czeka. Koniec kroku k
 * to start k+1 minus jego dolot (lider gra na styk, `bakeSequence`).
 */
export function segmentsOf(starts, steps, duration) {
  const ends = starts.map((_, k) => (k + 1 < starts.length ? starts[k + 1] - (steps[k + 1].lead ?? 0) : duration));
  return starts.map((_, k) => ({ from: k === 0 ? 0 : ends[k - 1], to: ends[k] }));
}

/** Ostrzeżenia pogrupowane po (krok, rodzaj) z listą flyerów (E1); `shifted` to informacja. */
export function groupWarnings(warnings) {
  const rows = new Map();
  for (const w of warnings) {
    const key = `${w.step}|${w.kind}`;
    const row = rows.get(key) ?? {
      step: w.step, kind: w.kind, info: w.kind === 'shifted', flyers: [], at: w.at, detail: w.detail, where: w.where,
    };
    if (w.flyer !== undefined && !row.flyers.includes(w.flyer)) row.flyers.push(w.flyer);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.step - b.step || Number(a.info) - Number(b.info));
}

const ORIENTATION_LABEL = {
  belly: 'Belly', back: 'Back', 'head-up': 'Head up', 'head-down': 'Head down', side: 'Side', door: 'Door',
};
const meters = (x) => x.toFixed(2).replace('.', ',');
const seconds = (x) => x.toFixed(1).replace('.', ',');

/** Treść ostrzeżenia dla instruktora — liczby z przecinkiem, jak w reszcie UI. */
export function warningText(row) {
  switch (row.kind) {
    case 'gap': return `luka ${meters(row.detail)} m`;
    case 'shifted': return `przesunięty o ${meters(row.detail)} m`;
    case 'late': return `nie zdąży o ${seconds(row.detail)} s`;
    case 'idle': return `przestój ${seconds(row.detail)} s`;
    case 'orientation':
      return `orientacja ${String(row.detail).split(' → ').map((o) => ORIENTATION_LABEL[o] ?? o).join(' → ')}`;
    case 'outside': return `poza komorą (${row.where === 'net' ? 'pod siatką' : 'za szybą'}) o ${meters(row.detail)} m`;
    case 'missing': return `brak Figury „${row.detail}” albo inna liczba flyerów`;
    default: return row.kind;
  }
}

export const flyersLabel = (flyers) => flyers.map((i) => `P#${i + 1}`).join(', ');

/**
 * Obrót kroku z pierścienia (C4): kierunek start→koniec lidera ma wskazać punkt
 * pod kursorem. Konwencja kursu `atan2(x, z)`, + = przeciwnie do wskazówek zegara
 * z góry — ta sama co `rotateAbout` (test pilnuje zgodności).
 */
export function ringRotate(pivot, rawEnd, point) {
  const heading = (p) => (Math.atan2(p.x - pivot.x, p.z - pivot.z) * 180) / Math.PI;
  return Math.round(wrap(heading(point) - heading(rawEnd)));
}
```

- [x] **Step 4: Uruchom — ma przejść.** Jeśli pada tylko test pierścienia (o znak), odwróć różnicę w `ringRotate` — `rotateAbout` z A1 jest źródłem prawdy konwencji.

Run: `node --test src/ui/sequenceMode.test.mjs`
Expected: PASS (9 testów).

- [x] **Step 5: Testy `conflicts` (failing)** — utwórz `src/ui/conflicts.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictMessage } from './conflicts.js';

const sequences = [{ id: 'moja', label: 'Speed D2W', mine: true }, { id: 'cudza', label: 'X', mine: false }];

test('Figura w Sekwencjach: nazwy własnych, liczba cudzych', () => {
  assert.equal(
    conflictMessage('figure-delete', { sequences: ['moja', 'cudza', 'ukryta'] }, { sequences }),
    'Nie można usunąć — Figura jest w Sekwencjach „Speed D2W” i w 2 cudzych Sekwencjach. Usuń najpierw jej kroki.'
  );
  assert.equal(
    conflictMessage('figure-delete', { sequences: ['cudza'] }, { sequences }),
    'Nie można usunąć — Figura jest w 1 cudzej Sekwencji. Usuń najpierw jej kroki.'
  );
});

test('zmiana liczby flyerów używanej Figury', () => {
  assert.match(
    conflictMessage('figure-count', { sequences: ['moja'] }, { sequences }),
    /^Nie zapisano — Figura jest w Sekwencjach „Speed D2W”\. Zmiana liczby flyerów/
  );
});

test('Tor w Figurach, pozycja w torach i w lokalnych wersjach kroków', () => {
  const formations = [{ id: 's1', label: 'S-1', mine: true }];
  assert.equal(conflictMessage('track-delete', { formations: ['s1'] }, { formations }), 'Nie można usunąć — Tor jest w Figurach: „S-1”.');
  const tracks = [{ id: 'carving', label: 'Carving', mine: true }];
  assert.equal(
    conflictMessage('pose-delete', { clips: ['carving'], sequences: [] }, { tracks, sequences }),
    'Nie można usunąć — pozycja jest użyta w torach: „Carving”.'
  );
  assert.equal(
    conflictMessage('pose-delete', { clips: [], sequences: ['moja'] }, { tracks, sequences }),
    'Nie można usunąć — pozycja jest użyta w lokalnych wersjach kroków: w Sekwencjach „Speed D2W”.'
  );
});

test('druga kopia tego samego rekordu', () => {
  const records = [{ id: 'kopia-s1', label: 'S-1 (kopia)', mine: true }];
  assert.equal(conflictMessage('copy', { slug: 'kopia-s1' }, { records }), 'Masz już kopię „S-1 (kopia)” — edytuj ją zamiast robić drugą.');
});
```

- [x] **Step 6: Uruchom — ma paść**

Run: `node --test src/ui/conflicts.test.mjs`
Expected: FAIL — brak modułu.

- [x] **Step 7: Implementacja** — utwórz `src/ui/conflicts.js`:

```js
/**
 * Odmowy 409 z serwera jako zdanie dla instruktora (A2, E6). `body` — treść
 * odpowiedzi (`server/library/views.py`, `blocked()`), `ctx` — listy z biblioteki
 * do nazw. Cudzych rekordów zwykle nie ma na liście (nieopublikowane) albo nie są
 * nasze — nazywamy tylko własne, resztę liczymy.
 */
function split(slugs, list = []) {
  const own = [];
  let others = 0;
  for (const slug of slugs ?? []) {
    const rec = list.find((r) => r.id === slug);
    if (rec && rec.mine !== false) own.push(`„${rec.label ?? slug}”`);
    else others += 1;
  }
  return { own, others };
}

function inSequences(slugs, sequences) {
  const { own, others } = split(slugs, sequences);
  const parts = [];
  if (own.length) parts.push(`w Sekwencjach ${own.join(', ')}`);
  if (others) parts.push(`w ${others} ${others === 1 ? 'cudzej Sekwencji' : 'cudzych Sekwencjach'}`);
  return parts.join(' i ');
}

const plainList = ({ own, others }) => [...own, ...(others ? [`${others} cudzych`] : [])].join(', ');

export function conflictMessage(kind, body, { tracks = [], formations = [], sequences = [], records = [] } = {}) {
  switch (kind) {
    case 'pose-delete': {
      const clips = split(body?.clips, tracks);
      const parts = [];
      if (clips.own.length || clips.others) parts.push(`w torach: ${plainList(clips)}`);
      if ((body?.sequences ?? []).length) parts.push(`w lokalnych wersjach kroków: ${inSequences(body.sequences, sequences)}`);
      return `Nie można usunąć — pozycja jest użyta ${parts.join('; ')}.`;
    }
    case 'track-delete':
      return `Nie można usunąć — Tor jest w Figurach: ${plainList(split(body?.formations, formations))}.`;
    case 'figure-delete':
      return `Nie można usunąć — Figura jest ${inSequences(body?.sequences, sequences)}. Usuń najpierw jej kroki.`;
    case 'figure-count':
      return `Nie zapisano — Figura jest ${inSequences(body?.sequences, sequences)}. Zmiana liczby flyerów by je zepsuła; ten wariant zapisz pod nową nazwą.`;
    case 'copy': {
      const mine = records.find((r) => r.id === body?.slug);
      return `Masz już kopię „${mine?.label ?? body?.slug ?? ''}” — edytuj ją zamiast robić drugą.`;
    }
    default:
      return body?.detail ?? 'Serwer odmówił zmiany.';
  }
}
```

- [x] **Step 8: Uruchom całość**

Run: `node --test src/ui/conflicts.test.mjs src/ui/sequenceMode.test.mjs && npm run test:front && npm run lint`
Expected: PASS, lint czysty.

- [x] **Step 9: Commit**

```bash
git add src/ui/sequenceMode.js src/ui/sequenceMode.test.mjs src/ui/conflicts.js src/ui/conflicts.test.mjs
git commit -m "Tryb Sekwencji i odmowy 409 jako czyste funkcje: wejście i wyjście z kroku, oś, ostrzeżenia, pierścień" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Opóźnienie flyera (`dt`) w odtwarzaniu Figury

**Files:**
- Create: `src/scene/clock.js`, `src/scene/clock.test.mjs`
- Modify: `src/scene/Scene.jsx` (zegar w `useFrame`, `sampleFlyer`), `src/scene/FlightPath.jsx` (`points`), `src/ui/TrackTimeline.jsx`, `src/ui/AnimationSection.jsx`, `src/ui/TrackBar.jsx`, `src/App.jsx` (`DEFAULT_FLYER`, `loadFormation`, `flyersView`, `selectWaypoint`, `selectWaypointFor`, nowe `setFlyerDt`, `formationProps`, props `TrackBar`)

**Interfaces:**
- Produces: `clockBounds(flyers) → { start, duration }` (flyer = `{ clip, dt? }`); `activeFlyer` przycięty w renderze do liczby flyerów (stan: `activeFlyerRaw`); flyer w edytorze ma pole `dt` (s, ≥ 0); `setFlyerDt(i, dt)` w `App`; `formationProps.flyerDt`, `formationProps.onFlyerDtChange(dt)`; `AnimationSection({ start, player })` (było `{ clip, player }`); `TrackTimeline` i `TrackBar` przyjmują `dt` (domyślnie 0), `TrackBar` także `clockStart`.
- Wymagania: C2, C3.

- [x] **Step 1: Test zegara (failing)** — utwórz `src/scene/clock.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { clockBounds } from './clock.js';

const clip = (t0, t1) => defineClip({ id: 'k', waypoints: [
  { t: t0, at: { x: 0, y: 1, z: 0 } }, { t: t1, at: { x: 1, y: 1, z: 0 } }] });

test('zegar formacji liczy dt: P#2 startuje później i kończy później', () => {
  assert.deepEqual(clockBounds([{ clip: clip(0, 4), dt: 0 }, { clip: clip(0, 4), dt: 0.8 }]), { start: 0, duration: 4.8 });
  // Bez dt — jak dotąd.
  assert.deepEqual(clockBounds([{ clip: clip(1, 3) }]), { start: 1, duration: 2 });
  assert.deepEqual(clockBounds([]), { start: 0, duration: 0 });
});
```

- [x] **Step 2: Uruchom — ma paść**

Run: `node --test src/scene/clock.test.mjs`
Expected: FAIL — brak modułu.

- [x] **Step 3: Implementacja** — utwórz `src/scene/clock.js`:

```js
import { clipDuration } from '../anim/clip.js';

/**
 * Granice wspólnego zegara formacji (Scene.jsx). Flyer z `dt` startuje o `dt`
 * później względem startu Figury (lot za liderem, spec ustalenie 12) — więc
 * i zegar musi grać dłużej, inaczej P#2 byłby ucięty przed końcem swojego Toru.
 */
export function clockBounds(flyers) {
  if (!flyers.length) return { start: 0, duration: 0 };
  const starts = flyers.map((f) => f.clip.waypoints[0].t + (f.dt ?? 0));
  const start = Math.min(...starts);
  const end = Math.max(...flyers.map((f, i) => starts[i] + clipDuration(f.clip)));
  return { start, duration: end - start };
}
```

Run: `node --test src/scene/clock.test.mjs` → PASS.

- [x] **Step 4: `Scene.jsx` — zegar i próbka z `dt`**

Dodaj import `import { clockBounds } from './clock.js';`. W `useFrame` zastąp trzy linie liczące `starts`, `start`, `duration`:

```js
    const { start, duration } = clockBounds(flyers);
```

W `sampleFlyer` zastąp `const time = player.time.current;`:

```js
      // Każdy flyer gra swój Tor przesunięty o `dt` (C3) — P#2 w chwili t+dt jest tam,
      // gdzie P#1 w chwili t, jeśli leci za liderem.
      const time = player.time.current - (f.dt ?? 0);
```

- [x] **Step 5: `FlightPath.jsx` — limit punktów linii (C2)**

```js
  const points = useMemo(() => {
    const curve = clipCurve(clip);
    // Sekwencja D4W ma setki waypointów — 24 odcinki na przęsło dawałyby dziesiątki
    // tysięcy wierzchołków linii bez widocznej różnicy (A2, C2).
    return curve ? curve.getPoints(Math.min((clip.waypoints.length - 1) * SEGMENTS_PER_SPAN, 2000)) : null;
  }, [clip]);
```

- [x] **Step 6: `AnimationSection.jsx` — start z zewnątrz**

```js
export function AnimationSection({ start = 0, player }) {
```

(i usuń `const start = clip.waypoints[0].t;`). Sprawdź: `grep -rn "AnimationSection" src` → tylko `TrackBar.jsx` i sam plik.

- [x] **Step 7: `TrackTimeline.jsx` — `dt` i jeden seek**

```js
export function TrackTimeline({ clip, selectedWaypoint, onSelect, player, onAdd, onRemove, dt = 0 }) {
  const scrub = useRef();
  // Czas ZEGARA, w którym ten flyer jest na waypoincie 1 — z jego `dt` (C3).
  const start = clip.waypoints[0].t + dt;
```

```js
  // Seek robi `onSelect` (App.selectWaypoint, z `dt` flyera) — drugi tutaj
  // przestawiał czas na surowe `t` i gubił opóźnienie (A2, C3).
  const selectTick = (index) => onSelect(index);
```

- [x] **Step 8: `TrackBar.jsx` — przekazanie `dt`**

Dodaj `dt = 0,` i `clockStart = 0,` do destrukturyzacji propsów (pod `clip,`) i zmień wywołania w `.trackbar__player`:

```jsx
          <TrackTimeline
            clip={clip}
            dt={dt}
            selectedWaypoint={selectedWaypoint}
            onSelect={onSelect}
            player={player}
            onAdd={onAdd}
            onRemove={onRemove}
          />
          {/* „Od początku" = start zegara FIGURY, nie aktywnego flyera: przy P#2 z dt 0,8 skok do 0,8 s
              puszczałby P#1 od połowy toru. */}
          {duration > 0 && <AnimationSection start={clockStart} player={player} />}
```

- [x] **Step 9: `App.jsx` — `dt` w stanie flyera**

`DEFAULT_FLYER` — ostatnia linia:

```js
  return { poseId: DEFAULT_POSE_ID, clip: setWaypointHeading(grounded, 0, heading), offset, dt: 0 };
```

`loadFormation` — w `saved.flyers.map`:

```js
      return { poseId, clip: readyClip, offset: slot.offset, dt: slot.dt ?? 0 };
```

`flyersView` — do zwracanego obiektu dopisz `dt: f.dt ?? 0,`.

**Aktywny flyer przycięty w renderze.** Zastąp `const [activeFlyer, setActiveFlyer] = useState(0);`:

```js
  // Przycięty W RENDERZE, nie tylko w setterach: Ctrl+Z potrafi zmniejszyć liczbę
  // flyerów (cofnięcie 1→2 albo wejścia w krok 2-way) przy aktywnym P#2, a wtedy
  // `flyers[activeFlyer]` byłoby `undefined` → biały ekran (przegląd planu A2).
  const [activeFlyerRaw, setActiveFlyer] = useState(0);
  const activeFlyer = Math.min(activeFlyerRaw, flyers.length - 1);
```

`selectWaypoint` i `selectWaypointFor`:

```js
  const selectWaypoint = (i) => {
    setSelected(i);
    player.seek((clip.waypoints[i]?.t ?? 0) + (flyers[activeFlyer].dt ?? 0));
  };
```

```js
  const selectWaypointFor = (i, k) => {
    setActiveFlyer(i);
    setSelectedByFlyerRaw((arr) => arr.map((v, fi) => (fi === i ? k : v)));
    player.seek((flyers[i].clip.waypoints[k]?.t ?? 0) + (flyers[i].dt ?? 0));
  };
```

Pod `setFlyerOffset`:

```js
  /** Opóźnienie flyera względem startu Figury (spec, ustalenie 12). Klucz skleja pisanie w polu. */
  const setFlyerDt = (i, dt) =>
    edit.commit(
      (v) => ({ ...v, flyers: v.flyers.map((f, fi) => (fi === i ? { ...f, dt: Math.max(0, dt || 0) } : f)) }),
      `dt|${i}`
    );
```

W `formationProps` dopisz (panel użyje ich w Task 5):

```js
    flyerDt: flyers[activeFlyer].dt ?? 0,
    onFlyerDtChange: (dt) => setFlyerDt(activeFlyer, dt),
```

W `<TrackBar ...>` dopisz `dt={flyers[activeFlyer].dt ?? 0}` i `clockStart={clockBounds(flyers).start}` (import `import { clockBounds } from './scene/clock.js';`).

- [x] **Step 10: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build`
Expected: PASS, build OK.
Run: `npm run test:e2e -- e2e/studio.spec.js`
Expected: PASS — odtwarzanie, waypointy i zapis Toru bez zmian dla `dt = 0`.

- [x] **Step 11: Commit**

```bash
git add src/scene/clock.js src/scene/clock.test.mjs src/scene/Scene.jsx src/scene/FlightPath.jsx src/ui/TrackTimeline.jsx src/ui/AnimationSection.jsx src/ui/TrackBar.jsx src/App.jsx
git commit -m "Opóźnienie flyera w odtwarzaniu Figury: zegar, próbka, wybór waypointu, limit punktów linii" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Biblioteka — Sekwencje, dyscypliny, kopie i odmowy 409

**Files:**
- Modify: `src/ui/useLibrary.js`, `src/App.jsx` (banner odmów, `saveTrack`, `saveFormation`)

**Interfaces:**
- Consumes: `conflictMessage` (Task 2); z `repo.js` (A1): `listSequences()`, `saveSequence({ name, count, steps, disciplines }) → { sequences, id }`, `removeSequence(id) → sequences`, `listDisciplines() → [{ slug, name, order }]`, `copyRecord(kind, id) → slug`, `ApiError { status, body }`.
- Produces (`useLibrary()` zwraca dodatkowo): `sequences`, `disciplines`, `setCustom`, `setTracks`, `setFormations`, `setSequences`, `conflict: string | null`, `dismissConflict()`, `saveSequence(args) → id` (rzuca), `removeSequence(id) → boolean`, `copy(kind, id) → slug | null`; `removeTrack`/`removeFormation` zwracają `boolean`; `saveFormation(args)` przekazuje CAŁY obiekt do repo (E5). Usunięte: `deleteBlockedBy`, `dismissDeleteBlocked` (zastępuje je `conflict`).
- Wymagania: E5, E6.

- [x] **Step 1: Importy i stan** — w `src/ui/useLibrary.js` rozszerz import z `../data/repo.js` o:

```js
  listSequences,
  saveSequence as storeSequence,
  removeSequence as dropSequence,
  listDisciplines,
  copyRecord,
```

oraz dodaj `import { conflictMessage } from './conflicts.js';`. Stan `deleteBlockedBy` (i jego komentarz) zastąp:

```js
  const [sequences, setSequences] = useState([]);
  const [disciplines, setDisciplines] = useState([]);
  // Odmowa serwera (409) jako gotowe zdanie — jeden banner dla wszystkich rodzajów
  // rekordów (E6), zamiast osobnego stanu na każdy.
  const [conflict, setConflict] = useState(null);
```

- [x] **Step 2: Osobne wczytanie Sekwencji i dyscyplin (E5)** — pod istniejącym `useEffect` z `Promise.all`:

```js
  /*
   * Sekwencje i dyscypliny OSOBNO od rdzenia katalogu (E5): awaria nowego
   * endpointu nie może skasować pozycji, torów i Figur, które działały przed A2.
   */
  useEffect(() => {
    listSequences()
      .then(setSequences)
      .catch((err) => console.error('Nie udało się wczytać Sekwencji:', err));
    listDisciplines()
      .then(setDisciplines)
      .catch((err) => console.error('Nie udało się wczytać dyscyplin:', err));
  }, []);

  const is409 = (err) => err instanceof ApiError && err.status === 409;
  const ctx = () => ({ tracks, formations, sequences });
```

- [x] **Step 3: Odmowy 409 przez `conflictMessage` (E6)**

W `removePose` zastąp blok `if (err instanceof ApiError && err.status === 409) { ... }`:

```js
      // 409: pozycja jest w torach albo w lokalnych wersjach kroków Sekwencji.
      if (is409(err)) {
        setConflict(conflictMessage('pose-delete', err.body, ctx()));
        return false;
      }
```

Zastąp `removeTrack` i `removeFormation`:

```js
  const removeTrack = async (id) => {
    try {
      setTracks(await dropTrack(id));
      return true;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('track-delete', err.body, ctx()));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się usunąć toru. Spróbuj ponownie.');
      }
      return false;
    }
  };
```

```js
  const removeFormation = async (id) => {
    try {
      setFormations(await dropFormation(id));
      return true;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('figure-delete', err.body, ctx()));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się usunąć Figury. Spróbuj ponownie.');
      }
      return false;
    }
  };
```

Zastąp `saveFormation` (E5 — cały obiekt; E6 — 409 przy zmianie liczby flyerów):

```js
  /**
   * Zapis Figury — CAŁY obiekt idzie do repo (E5): wcześniej hook wybierał
   * `{ name, count, flyers }` i przy upsercie ginęły grupa, kod i dyscypliny.
   */
  const saveFormation = async (args) => {
    try {
      const { formations: list, id } = await storeFormation(args);
      setFormations(list);
      setPendingFormationSave(null);
      setRetryFormationFailed(false);
      return id;
    } catch (err) {
      // 409: Figura jest w Sekwencjach, a zapis zmienia jej liczbę flyerów.
      if (is409(err)) setConflict(conflictMessage('figure-count', err.body, ctx()));
      setPendingFormationSave(pendingFormation());
      setRetryFormationFailed(false);
      throw err;
    }
  };
```

- [x] **Step 4: Sekwencje i kopie** — przed `return` dopisz:

```js
  /** Zapis Sekwencji. Bez kopii awaryjnej (repo, `ponytail:`) — błąd idzie do bannera i dalej. */
  const saveSequence = async (args) => {
    try {
      const { sequences: list, id } = await storeSequence(args);
      setSequences(list);
      return id;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('figure-count', err.body, ctx()));
      else if (err instanceof ApiError) {
        const detail = err.body?.data ?? err.body?.detail ?? err.body;
        const text = Array.isArray(detail) ? detail.join('; ') : typeof detail === 'string' ? detail : JSON.stringify(detail);
        setConflict(`Nie zapisano Sekwencji: ${text}`);
      } else setConflict('Nie zapisano Sekwencji — brak połączenia z serwerem. Spróbuj ponownie.');
      throw err;
    }
  };

  const removeSequence = async (id) => {
    try {
      setSequences(await dropSequence(id));
      return true;
    } catch (err) {
      console.error(err);
      setDeleteFailed('Nie udało się usunąć Sekwencji. Spróbuj ponownie.');
      return false;
    }
  };

  /**
   * „Kopiuj do siebie" (spec, ustalenie 8). `copyRecord` unieważnia cache
   * danego rodzaju — lista wczytuje się jeszcze raz, z kopią. Druga kopia → 409.
   */
  const copy = async (kind, id) => {
    const lists = { poses: custom, clips: tracks, formations, sequences };
    const reload = { poses: listPoses, clips: listClips, formations: listFormations, sequences: listSequences };
    const store = { poses: setCustom, clips: setTracks, formations: setFormations, sequences: setSequences };
    try {
      const slug = await copyRecord(kind, id);
      store[kind](await reload[kind]());
      return slug;
    } catch (err) {
      if (is409(err)) setConflict(conflictMessage('copy', err.body, { records: lists[kind] }));
      else {
        console.error(err);
        setDeleteFailed('Nie udało się skopiować. Spróbuj ponownie.');
      }
      return null;
    }
  };
```

W zwracanym obiekcie: usuń `deleteBlockedBy` i `dismissDeleteBlocked`, dopisz:

```js
    sequences,
    disciplines,
    setCustom,
    setTracks,
    setFormations,
    setSequences,
    conflict,
    dismissConflict: () => setConflict(null),
    saveSequence,
    removeSequence,
    copy,
```

- [x] **Step 5: `App.jsx` — jeden banner odmów** — zastąp blok `{library.deleteBlockedBy && (...)}`:

```jsx
      {library.conflict && (
        <div className="warning" role="alert">
          <p>{library.conflict}</p>
          <button className="btn btn--sm" onClick={library.dismissConflict}>
            Zamknij
          </button>
        </div>
      )}
```

- [x] **Step 6: `App.jsx` — `dt` w zapisie Figury i odświeżenie kopii Toru (E5)**

W `saveFormation` zmień budowę `flyers`:

```js
      flyers: flyers.map((f, i) => ({ clipId: loadedTrackIds[i], offset: f.offset, dt: f.dt ?? 0 })),
```

Zastąp `saveTrack`:

```js
  const saveTrack = async (name) => {
    const id = await library.saveTrack({ name, clip, poseId: pose.id });
    /*
     * Ten sam Tor wczytany u innych flyerów i nietknięty od wczytania dostaje
     * świeżą wersję (E5) — inaczej Figura zapisana chwilę później spinałaby
     * starą geometrię u P#2 z nową u P#1, choć obaj wskazują ten sam rekord.
     */
    const copies = flyers.flatMap((f, i) =>
      i !== activeFlyer && loadedTrackIds[i] === id && f.clip === savedClipByFlyer.current[i] ? [i] : []
    );
    if (copies.length) {
      edit.replace((v) => ({ ...v, flyers: v.flyers.map((f, i) => (copies.includes(i) ? { ...f, clip } : f)) }));
      copies.forEach((i) => {
        savedClipByFlyer.current[i] = clip;
      });
    }
    // Zapisany tor staje się tym wczytanym: kolejne kliknięcie ma mówić
    // "Aktualizuj", a nie "Nadpisz" własną pracę sprzed sekundy.
    setLoadedTrackIds((arr) => arr.map((v, fi) => (fi === activeFlyer ? id : v)));
    savedClipByFlyer.current[activeFlyer] = clip;
  };
```

- [x] **Step 7: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build`
Expected: PASS.
Run: `npm run test:e2e -- e2e/studio.spec.js`
Expected: PASS (zapis i usuwanie pozycji oraz toru bez zmian).
Ręcznie (2 min, `./dev.sh`): usuń Tor użyty w Figurze → banner „Nie można usunąć — Tor jest w Figurach: „…”." z przyciskiem „Zamknij".

- [x] **Step 8: Commit**

```bash
git add src/ui/useLibrary.js src/App.jsx
git commit -m "Biblioteka: Sekwencje i dyscypliny osobno, kopie, odmowy 409 jako zdanie, pełny zapis Figury" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 5: Edytor Figury — opóźnienie, „Za liderem", kod, grupa, dyscypliny, filtry, kopie

**Files:**
- Modify: `src/ui/SavedFormations.jsx` (przepisany), `src/ui/ControlPanel.jsx` (fold „Figura"), `src/ui/SavedTracks.jsx:24`, `src/ui/SavePose.jsx:33`, `src/App.jsx` (`setFormationCount`, `saveFormation`, `followLeaderAction`, `formationProps`), `src/styles/tokens.css`
- Create: `e2e/api.js`, `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `followLeader`, `offLeaderFlyers`, `FIGURE_GROUPS`, `FIGURE_GROUP_LABELS` (Task 1); `library.disciplines`, `library.copy` (Task 4); `formationProps.flyerDt`, `onFlyerDtChange` (Task 3).
- Produces:
  - `SavedFormations({ formations, disciplines, canSave, locked, loadedFormationId, onSave({ name, code, group, disciplines }), onLoad(f), onDelete(id), onCopy(id), addToSequence })`, gdzie `addToSequence = null | { canAdd(f): boolean, titleFor(f): string, onAdd(f) }` (wypełni Task 6). Przycisk „+" ma `aria-label="Dodaj {label} do Sekwencji"`.
  - `formationProps` dostaje: `onFollowLeader(delta)`, `offLeader: number[]`, `locked: boolean` (Task 8 ustawi `mode === 'step'`), `disciplines`, `onFormationCopy(id)`, `addToSequence` (Task 6).
  - `App.saveFormation({ name, code, group, disciplines })`.
  - `e2e/api.js`: `api(page, method, path, data?)`, `makeTrack(page, label, points, step = 1) → slug`, `makeFigure(page, label, clipIds, { group, code, dts }) → slug`, `drop(page, kind, slug)`.
- Wymagania: E3, E4, S6; T3.

- [x] **Step 1: `SavedFormations.jsx` — przepisz cały plik**

```jsx
import { useState } from 'react';
import { saveMode } from '../data/saveMode.js';
import { FIGURE_GROUPS, FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { confirmDelete } from './confirmDelete.js';

const COUNTS = ['all', 1, 2, 4];

/**
 * Figury (w kodzie: formacje) — biblioteka i zapis (A2, E3).
 *
 * Filtry grupy i liczby flyerów (domyślnie wszystkie), `{n}-way` w wierszu,
 * „Kopiuj" przy cudzych, × tylko przy własnych. Trafienie nazwy liczy się
 * wyłącznie wśród WŁASNYCH (`mine !== false`) — cudzej Figury nie aktualizujesz,
 * tylko kopiujesz (spec, ustalenie 8). „+" wstawia Figurę jako krok Sekwencji
 * (gdy jest otwarta), po zaznaczonym kroku.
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
  const LABEL = {
    // NIE „Zapisz nową…" — podciąg „Zapisz nową" to przycisk zapisu POZYCJI (e2e szuka po podciągu).
    new: 'Zapisz Figurę',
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
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Figury</h3>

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
        <p className="panel__note">
          Zapisz najpierw tor każdego flyera (zakładka flyera → „Zapisz nowy tor”), dopiero potem Figurę, która ich
          używa.
        </p>
      )}
    </div>
  );
}
```

- [x] **Step 2: `ControlPanel.jsx` — fold „Figura"**

Import: `import { useEffect, useRef, useState } from 'react';`. W destrukturyzacji `formationProps` dopisz:

```js
    flyerDt,
    onFlyerDtChange,
    onFollowLeader,
    offLeader = [],
    locked = false,
    disciplines = [],
    onFormationCopy,
    addToSequence = null,
```

Na początku ciała komponentu (przed `return`):

```js
  // Odstęp „Za liderem" — ustawienie akcji, nie dana Figury (dane to `dt` flyerów).
  const [leaderDelta, setLeaderDelta] = useState(0.8);
```

Zmień fold: `title="Formacja"` → `title="Figura"` (id `section-formacja` zostaje). Na początku jego zawartości:

```jsx
        {locked && (
          <p className="panel__note panel__note--lock">
            Otwarty jest krok Sekwencji. Liczba flyerów, rozstaw i opóźnienia należą do Figury — zmienisz je po
            powrocie do Sekwencji. Figury nie zapisujesz z kroku.
          </p>
        )}
```

Wiersz liczby flyerów: `<div className="panel__row">` → `<div className="panel__row" role="group" aria-label="Liczba flyerów">`, a przyciskom dopisz `disabled={locked}`. Wiersz flyerów pod „Flyer": `<div className="panel__row" role="group" aria-label="Flyer">`. Inputom „Bok (x)" i „Głąb (z)" dopisz `disabled={locked}`. Pod etykietą „Głąb (z)" (wciąż w `formationCount > 1 && (...)`) dopisz:

```jsx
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
```

Wywołanie `SavedFormations`:

```jsx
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

- [x] **Step 3: `mine` w trafieniu nazwy (E3)**

`src/ui/SavedTracks.jsx:24`:

```js
  const hit = tracks.find((t) => t.mine !== false && (t.label ?? '').trim() === name.trim());
```

`src/ui/SavePose.jsx:33`:

```js
  const hit = poses.find((p) => p.mine !== false && (p.name ?? '').trim() === name.trim());
```

- [x] **Step 4: `App.jsx` — S6, zapis metadanych, „Za liderem"**

Import: `import { followLeader, offLeaderFlyers } from './anim/formation.js';`.

`setFormationCount` — na końcu funkcji (po `setLoadedTrackIds(...)`):

```js
    // Figura o innej liczbie flyerów to inny rekord (S6): zapis pod starą nazwą
    // ma pokazać „Nadpisz" z potwierdzeniem, a nie ciche „Aktualizuj".
    setLoadedFormationId(null);
```

Zastąp `saveFormation`:

```js
  const saveFormation = async ({ name, code, group, disciplines }) => {
    const id = await library.saveFormation({
      name,
      count,
      flyers: flyers.map((f, i) => ({ clipId: loadedTrackIds[i], offset: f.offset, dt: f.dt ?? 0 })),
      group,
      code,
      disciplines,
    });
    // Figura właśnie zapisana pod tą nazwą staje się tą wczytaną — kolejny
    // zapis pod tą samą nazwą ma mówić "Aktualizuj", nie straszyć "Nadpisz".
    setLoadedFormationId(id);
    return id;
  };
```

Pod `saveFormation`:

```js
  /** „Za liderem" (E4): jeden krok Ctrl+Z; wszyscy wskazują zapisany Tor lidera. */
  const followLeaderAction = (delta) => {
    edit.commit((v) => ({ ...v, flyers: followLeader(v.flyers, delta) }));
    setLoadedTrackIds((ids) => ids.map(() => ids[0] ?? null));
    setSelectedByFlyerRaw((sel) => sel.map(() => sel[0] ?? 0));
  };
```

W `formationProps` dopisz:

```js
    onFollowLeader: followLeaderAction,
    offLeader: offLeaderFlyers(flyers, loadedTrackIds),
    locked: false,
    disciplines: library.disciplines,
    onFormationCopy: (id) => library.copy('formations', id),
    addToSequence: null,
```

- [x] **Step 5: Style** — dopisz na końcu `src/styles/tokens.css`:

```css
/* ── Figury i Sekwencje (A2) ─────────────────────────────────────────── */

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.chip {
  font-family: var(--font-mono);
  font-size: 10.5px;
  padding: 5px 8px;
  border-radius: 999px;
  cursor: pointer;
  border: 1px solid color-mix(in srgb, var(--suit) 14%, transparent);
  background: transparent;
  color: color-mix(in srgb, var(--suit) 75%, transparent);
}

.chip--on {
  background: color-mix(in srgb, var(--suit) 14%, transparent);
  color: var(--suit);
  border-color: color-mix(in srgb, var(--suit) 32%, transparent);
}

.chip:focus-visible {
  outline: 2px solid var(--air);
  outline-offset: 2px;
}

.figrow {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.figrow__label {
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.figrow__meta {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--muted);
}

.btn--fit {
  flex: 0 0 auto;
}

.grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.input--num {
  width: 72px;
  flex: none;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.leader {
  align-items: center;
  gap: 8px;
}

.leader__delta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
}

.panel__note--warn {
  color: var(--warn);
}

.panel__note--lock {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px dashed color-mix(in srgb, var(--suit) 22%, transparent);
  color: color-mix(in srgb, var(--suit) 85%, transparent);
}
```

- [x] **Step 6: Dane testowe przez API** — utwórz `e2e/api.js`:

```js
/**
 * Dane testowe przez API — sesja z `logIn`, CSRF z ciasteczka, tak jak front
 * (`src/data/repo.js`). Tory we współrzędnych komory; pierwszy waypoint ze
 * stemplem pozycji z katalogu — bez niego serwer odrzuca Tor (FK, README).
 */
const POSE = 'belly-neutral';

export async function api(page, method, path, data) {
  const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value ?? '';
  const res = await page.request.fetch(`/api${path}`, {
    method,
    data,
    headers: { 'X-CSRFToken': csrf, 'Content-Type': 'application/json' },
  });
  if (!res.ok()) throw new Error(`${method} /api${path}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? null : res.json();
}

/** Tor z punktów `[x, y, z]`, co `step` s. Zwraca slug. */
export async function makeTrack(page, label, points, step = 1) {
  const data = {
    id: 'nowy',
    label,
    closed: false,
    facing: 'fixed',
    waypoints: points.map(([x, y, z], i) => ({ t: i * step, at: { x, y, z }, ...(i === 0 ? { poseId: POSE } : {}) })),
  };
  return (await api(page, 'POST', '/clips/', { label, data })).slug;
}

/** Figura na zapisanych Torach (przesunięcie 0), `dts` — opóźnienia flyerów. Zwraca slug. */
export async function makeFigure(page, label, clipIds, { group = 'free', code = '', dts = [] } = {}) {
  const data = {
    id: 'nowa',
    count: clipIds.length,
    group,
    ...(code ? { code } : {}),
    flyers: clipIds.map((clipId, i) => ({ clipId, offset: { x: 0, z: 0 }, dt: dts[i] ?? 0 })),
  };
  return (await api(page, 'POST', '/formations/', { label, data, disciplines: [] })).slug;
}

/** Sprzątanie: błąd (rekord już usunięty) nie wywraca testu. */
export const drop = (page, kind, slug) => api(page, 'DELETE', `/${kind}/${slug}/`).catch(() => null);
```

- [x] **Step 7: E2E T3 (failing przed Step 1–4, przechodzi po nich)** — utwórz `e2e/sequence.spec.js`:

```js
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';
import { api, makeTrack, drop } from './api.js';

test.describe('Figura', () => {
  test('kod, grupa, dyscyplina i opóźnienie P#2 wracają po przeładowaniu (T3)', async ({ page }) => {
    await openStudio(page);
    const stamp = Date.now();
    const trackName = `E2E tor F ${stamp}`;
    const track = await makeTrack(page, trackName, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    await openStudio(page); // katalog z nowym Torem

    const figura = page.locator('#section-formacja');
    await figura.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: '2', exact: true }).click();
    await page.getByRole('button', { name: trackName, exact: true }).click(); // Tor dla P#1
    await figura.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '2', exact: true }).click();
    await page.getByRole('button', { name: trackName, exact: true }).click(); // ten sam Tor dla P#2
    await figura.getByLabel('Opóźnienie (s)').fill('0.8');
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
    await f2.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '2', exact: true }).click();
    await expect(f2.getByLabel('Opóźnienie (s)')).toHaveValue('0.8');
    // Kontrola negatywna: P#1 ma swoje opóźnienie, nie P#2.
    await f2.getByRole('group', { name: 'Flyer', exact: true }).getByRole('button', { name: '1', exact: true }).click();
    await expect(f2.getByLabel('Opóźnienie (s)')).toHaveValue('0');

    const figs = await api(page, 'GET', '/formations/');
    for (const f of figs.filter((r) => r.label === `E2E figura ${stamp}`)) await drop(page, 'formations', f.slug);
    await drop(page, 'clips', track);
  });
});
```

- [x] **Step 8: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build && npm run test:e2e`
Expected: PASS (studio + sequence „Figura").

- [x] **Step 9: Commit**

```bash
git add src/ui/SavedFormations.jsx src/ui/ControlPanel.jsx src/ui/SavedTracks.jsx src/ui/SavePose.jsx src/App.jsx src/styles/tokens.css e2e/api.js e2e/sequence.spec.js
git commit -m "Edytor Figury: opóźnienie flyera, Za liderem, kod, grupa, dyscypliny, filtry i kopie" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Sekwencja w stanie edytora i panel Sekwencji

**Files:**
- Create: `src/ui/SequenceEditor.jsx`, `src/ui/SavedSequences.jsx`
- Modify: `src/App.jsx`, `src/ui/ControlPanel.jsx`, `src/ui/QuickNav.jsx`, `src/styles/tokens.css`, `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `stepMode`, `emptySequence`, `sequenceFromRecord`, `leaveStepValue`, `liveTouched`, `groupWarnings`, `warningText`, `flyersLabel` (Task 2); `insertStep`, `repeatWithMirror`, `canRepeat` (Task 1); `bakeSequence` (A1); `library.sequences`, `saveSequence`, `removeSequence`, `copy` (Task 4); `SavedFormations.addToSequence` (Task 5).
- Produces (App): wartość historii z `sequence`, `open`; stan `seqView`, `seqSel`, `seqSaved`; `mode`; `figureOf(id)`, `groupOf(id)`, `frontOfClip(clip, idx)`, `bakeFor(seq)`, `baked`, `seqRecord`, `dirtySequence`, `isPhone()`; akcje `setSteps(fn, key?)`, `leaveStep() → value`, `selectStep(k)`, `newSequence()`, `openSequence(rec)`, `closeSequence()`, `saveSequence({ name, disciplines }) → id`, `addFigureToSequence(f)`, `repeatSequence()`.
- Produces (UI): `SequenceEditor(props)` (props niżej), `SavedSequences({ sequences, loadedId, onOpen, onDelete, onCopy })`, `ControlPanel` przyjmuje `sequenceProps = { editor, saved }`.
- Wymagania: S1 (część), S2 (część), S4, S7, E1 (lista i ostrzeżenia), E2, E6 (e2e), M2, M5; T1 (część).

- [x] **Step 1: E2E T1 — część panelu (failing)** — w `e2e/sequence.spec.js` ZASTĄP istniejący import z `./api.js` poniższym (nie dopisuj drugiej linii) i dopisz:

```js
import { api, makeTrack, makeFigure, drop } from './api.js';
```

```js
test.describe('Sekwencja', () => {
  let stamp;
  let tracks = [];
  let figures = [];

  test.beforeEach(async ({ page }) => {
    await openStudio(page);
    stamp = Date.now();
    // A kończy się w x = 0,5; B zaczyna w x = −0,5 → doklejenie przesuwa B o 1,00 m.
    const tA = await makeTrack(page, `E2E A ${stamp}`, [[0, 1.2, 0], [0.5, 1.2, 0]]);
    const tB = await makeTrack(page, `E2E B ${stamp}`, [[-0.5, 1.2, 0], [-0.5, 1.2, 0.5]]);
    tracks = [tA, tB];
    figures = [await makeFigure(page, `E2E FA ${stamp}`, [tA]), await makeFigure(page, `E2E FB ${stamp}`, [tB])];
    await openStudio(page); // katalog z nowymi rekordami
  });

  test.afterEach(async ({ page }) => {
    const seqs = await api(page, 'GET', '/sequences/');
    for (const s of seqs.filter((r) => r.label.includes(String(stamp)))) await drop(page, 'sequences', s.slug);
    for (const f of figures) await drop(page, 'formations', f);
    for (const t of tracks) await drop(page, 'clips', t);
  });

  /** Nowa Sekwencja z FA i FB (FB doklejona). */
  async function compose(page) {
    await page.getByRole('button', { name: 'Nowa sekwencja', exact: true }).click();
    await page.getByRole('button', { name: `Dodaj E2E FA ${stamp} do Sekwencji` }).click();
    await page.getByRole('button', { name: `Dodaj E2E FB ${stamp} do Sekwencji` }).click();
    return page.getByRole('list', { name: 'Kroki sekwencji' });
  }

  test('doklejony krok: informacja o przesunięciu; zapis na listę; Figura w użyciu nie znika (T1, E6)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const steps = await compose(page);
    await expect(steps.getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Krok 2 .*przesunięty o 1,00 m/ })).toBeVisible();
    // Kontrola negatywna: doklejenie to informacja, nie luka.
    await expect(page.getByRole('button', { name: /luka/ })).toHaveCount(0);

    await page.getByLabel('Nazwa Sekwencji').fill(`E2E sekwencja ${stamp}`);
    await page.getByRole('button', { name: 'Zapisz Sekwencję', exact: true }).click();
    await expect(page.getByRole('button', { name: new RegExp(`E2E sekwencja ${stamp} · w edytorze`) })).toBeVisible();

    page.on('dialog', (d) => d.accept());
    await page.getByRole('button', { name: `Usuń Figurę E2E FA ${stamp}` }).click();
    await expect(page.getByRole('alert')).toContainText('Figura jest w Sekwencjach');
    await expect(page.getByRole('button', { name: `Dodaj E2E FA ${stamp} do Sekwencji` })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
```

Run: `npx playwright test e2e/sequence.spec.js -g "doklejony"` → FAIL (brak „Nowa sekwencja").

- [x] **Step 2: `SequenceEditor.jsx`** — utwórz:

```jsx
import { useState } from 'react';
import { saveMode } from '../data/saveMode.js';
import { groupWarnings, warningText, flyersLabel } from './sequenceMode.js';

const plural = (n) => (n === 1 ? 'krok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'kroki' : 'kroków');
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;

/**
 * Panel Sekwencji (A2, E1–E2): lista kroków, ostrzeżenia, zapis. Pola
 * zaznaczonego kroku są w pasku pod sceną (spec, ustalenie 13) — lista zostaje
 * zwarta, żeby ostrzeżenia było widać bez przewijania 17 kroków.
 *
 * Nazwa i dyscypliny to stan formularza. Rodzic montuje panel z `key` = id
 * Sekwencji, więc „Nowa" i wczytanie innej czyszczą je same (E2).
 */
export function SequenceEditor({
  sequence,
  record = null,
  sequences = [],
  disciplines = [],
  baked = null,
  sel = 0,
  mode,
  figureOf,
  dirty = false,
  canRepeat = false,
  onSelect,
  onOpen = null,
  onWarning,
  onRepeat,
  onShowLibrary,
  onNew,
  onClose,
  onSave,
}) {
  const [name, setName] = useState(record?.label ?? '');
  const [disc, setDisc] = useState(record?.disciplines ?? []);
  const [saving, setSaving] = useState(false);

  if (!sequence) {
    return (
      <div className="panel__section">
        <p className="panel__note">
          Żadna Sekwencja nie jest otwarta. Wczytaj zapisaną z listy „Sekwencje” albo zacznij nową.
        </p>
        <div className="panel__row">
          <button type="button" className="btn btn--sm" onClick={onNew}>
            Nowa sekwencja
          </button>
        </div>
      </div>
    );
  }

  const n = sequence.steps.length;
  const inStep = mode === 'step';
  const trimmed = name.trim();
  const saveAs = trimmed ? saveMode(trimmed, sequences, sequence.id) : 'new';
  const hit = sequences.find((s) => s.mine !== false && (s.label ?? '').trim() === trimmed);
  const LABEL = {
    new: 'Zapisz Sekwencję',
    update: `Aktualizuj „${hit?.label ?? ''}”`,
    overwrite: `Nadpisz „${hit?.label ?? ''}”`,
  };
  const rows = baked ? groupWarnings(baked.warnings) : [];
  const warnCount = (k) => rows.filter((r) => r.step === k && !r.info).length;
  const codeOf = (fig, st) => (fig ? fig.code || fig.label : `? ${st.figure}`);
  const toggleDisc = (slug) => setDisc((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

  const save = async () => {
    if (!trimmed || saving || !n) return;
    if (
      saveAs === 'overwrite' &&
      !window.confirm(`Nadpisać Sekwencję „${hit.label}”? Poprzedniej wersji nie da się odzyskać.`)
    ) {
      return;
    }
    setSaving(true);
    try {
      await onSave({ name: trimmed, disciplines: disc });
    } catch {
      // Błąd trafia do bannera w App.jsx — pola zostają do ponowienia.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel__section seq">
      <div className="seq__head">
        <p className="seq__name">{record?.label ?? 'Nowa Sekwencja'}</p>
        <p className="seq__meta">
          {sequence.count ? `${sequence.count}-way · ` : 'liczbę flyerów ustali pierwszy krok · '}
          {n} {plural(n)} · {clock(baked?.duration ?? 0)}
          {dirty ? ' · niezapisana' : ''}
        </p>
      </div>

      <div className="panel__row">
        <button
          type="button"
          className="btn btn--sm"
          disabled={inStep}
          onClick={onShowLibrary}
          title={inStep ? 'Wróć do Sekwencji, żeby dodać krok' : 'Biblioteka Figur — „+” wstawia po zaznaczonym kroku'}
        >
          + Dodaj Figurę
        </button>
        <button
          type="button"
          className="btn btn--sm"
          disabled={inStep || !canRepeat}
          onClick={onRepeat}
          title={
            inStep
              ? 'Wróć do Sekwencji, żeby zmienić kolejność kroków'
              : canRepeat
                ? 'Runda, jej lustro, runda — wejście i wyjście zostają na brzegach'
                : 'Sekwencja ma już rundę w lustrze — ×3 robi się z jednej rundy'
          }
        >
          ×3 z lustrem w środku
        </button>
      </div>

      {n === 0 && (
        <p className="panel__note">
          Pusta Sekwencja. „+” przy Figurze wstawia krok; liczbę flyerów ustali pierwszy. Wejście i przejścia się
          doklejają, Snake, Vertical, Mixer i wyjście przypinają (📍).
        </p>
      )}

      <ol className="seq__steps" aria-label="Kroki sekwencji">
        {sequence.steps.map((st, k) => {
          const fig = figureOf(st.figure);
          const warn = warnCount(k);
          return (
            <li key={k}>
              <button
                type="button"
                className={`btn seq__step ${k === sel ? 'btn--on' : ''}`}
                aria-current={k === sel ? 'step' : undefined}
                onClick={() => onSelect(k)}
                onDoubleClick={onOpen ? () => onOpen(k) : undefined}
                title="Klik: zaznacz · dwuklik: otwórz"
              >
                <span className="seq__num">{k + 1}</span>{' '}
                {/* Spacja: nazwa dostępna wiersza to „2 S-1…", nie „2S-1…" (lokatory e2e, czytnik ekranu). */}
                <span className="seq__code">{codeOf(fig, st)}</span>
                <span className="seq__label">{fig?.code ? fig.label : ''}</span>
                <span className="seq__badges">
                  {st.mirror && <span className="badge" title="w lustrze">⇋</span>}
                  {st.pinned && <span className="badge" title="przypięty — jak nagrany">📍</span>}
                  {st.rotate !== 0 && !st.pinned && !st.local && (
                    <span className="badge" title="obrót kroku">
                      {st.rotate > 0 ? '+' : ''}
                      {st.rotate}°
                    </span>
                  )}
                  {st.lead > 0 && (
                    <span className="badge" title="dolot">
                      +{String(st.lead).replace('.', ',')} s
                    </span>
                  )}
                  {st.local && (
                    <span className="badge badge--local" title="zmieniony tutaj">
                      ✎
                    </span>
                  )}
                  {warn > 0 && (
                    <span className="badge badge--warn" title="ostrzeżenia">
                      !{warn}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {rows.length > 0 && (
        <div className="panel__section">
          <h3 className="panel__label panel__label--sub">
            Ostrzeżenia {rows.filter((r) => !r.info).length} · informacje {rows.filter((r) => r.info).length}
          </h3>
          <div className="panel__stack">
            {rows.map((r) => {
              const st = sequence.steps[r.step];
              return (
                <button
                  key={`${r.step}|${r.kind}`}
                  type="button"
                  className={`btn warnrow ${r.info ? 'warnrow--info' : 'btn--warn'}`}
                  onClick={() => onWarning(r)}
                >
                  <span className="warnrow__step">
                    Krok {r.step + 1} · {st ? codeOf(figureOf(st.figure), st) : '?'}
                  </span>
                  <span className="warnrow__txt">{warningText(r)}</span>
                  {r.flyers.length > 0 && <span className="warnrow__fl">{flyersLabel(r.flyers)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="panel__section">
        <h3 className="panel__label panel__label--sub">Zapis sekwencji</h3>
        <input
          type="text"
          className="input"
          placeholder="np. Speed D2W: S-1 / V-3 / M-5"
          aria-label="Nazwa Sekwencji"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <div className="chips" role="group" aria-label="Dyscypliny Sekwencji">
          {disciplines.map((d) => (
            <button
              key={d.slug}
              type="button"
              className={`chip ${disc.includes(d.slug) ? 'chip--on' : ''}`}
              aria-pressed={disc.includes(d.slug)}
              onClick={() => toggleDisc(d.slug)}
            >
              {d.name}
            </button>
          ))}
        </div>
        <div className="panel__row">
          <button
            type="button"
            className={`btn btn--sm ${saveAs === 'overwrite' ? 'btn--warn' : ''}`}
            disabled={!trimmed || saving || !n}
            onClick={save}
          >
            {saving ? 'Zapisywanie…' : LABEL[saveAs]}
          </button>
        </div>
        <div className="panel__row">
          <button type="button" className="btn btn--sm" onClick={onNew}>
            Nowa
          </button>
          <button type="button" className="btn btn--sm" onClick={onClose}>
            Zamknij sekwencję
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [x] **Step 3: `SavedSequences.jsx`** — utwórz:

```jsx
import { confirmDelete } from './confirmDelete.js';

/** Zapisane Sekwencje: otwarcie, „Kopiuj" dla cudzych, × tylko dla własnych (spec, ustalenie 8). */
export function SavedSequences({ sequences, loadedId = null, onOpen, onDelete, onCopy }) {
  if (!sequences.length) return <p className="panel__note">Brak zapisanych Sekwencji.</p>;
  return (
    <div className="panel__stack">
      {sequences.map((s) => (
        <div key={s.id} className="row">
          <button type="button" className="btn row__main figrow" onClick={() => onOpen(s)}>
            <span className="figrow__label">
              {s.label}
              {s.id === loadedId ? ' · w edytorze' : ''}
            </span>
            <span className="figrow__meta">
              {s.count}-way · {s.steps.length} kroków{s.mine === false ? ' · katalog' : ''}
            </span>
          </button>
          {s.mine === false ? (
            <button type="button" className="btn btn--sm btn--fit" onClick={() => onCopy(s.id)}>
              Kopiuj
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--icon"
              title="Usuń Sekwencję"
              aria-label={`Usuń Sekwencję ${s.label}`}
              onClick={() => confirmDelete(`Sekwencję "${s.label}"`) && onDelete(s.id)}
            >
              &times;
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
```

- [x] **Step 4: `ControlPanel.jsx` i `QuickNav.jsx`**

`ControlPanel`: importy `SequenceEditor`, `SavedSequences`; nowy prop `sequenceProps` (obok `formationProps`). Tuż za `<QuickNav />`:

```jsx
      <Fold id="section-sekwencja" title="Sekwencja" open>
        <SequenceEditor key={sequenceProps.editor.sequence?.id ?? 'nowa'} {...sequenceProps.editor} />
      </Fold>
```

Za foldem „Figura":

```jsx
      <Fold id="section-sekwencje" title="Sekwencje" open>
        <SavedSequences {...sequenceProps.saved} />
      </Fold>
```

`QuickNav.jsx` — pierwszy wpis `TARGETS`:

```js
  ['section-sekwencja', 'Sekwencja'],
```

- [x] **Step 5: `App.jsx` — Sekwencja w historii (S1)**

Importy:

```js
import { bakeSequence } from './anim/sequence.js';
import { insertStep, repeatWithMirror, canRepeat } from './anim/sequenceSteps.js';
import { orientationOf } from './poses/schema.js';
import { stepMode, emptySequence, sequenceFromRecord, leaveStepValue, liveTouched } from './ui/sequenceMode.js';
```

Wartość początkowa historii i odczyt:

```js
  const edit = useHistory({
    count: 1,
    flyers: [DEFAULT_FLYER(FORMATION_PRESETS[1][0])],
    // Sekwencja i otwarty krok SIEDZĄ w historii (A2, S1): Ctrl+Z cofa tryb razem z danymi.
    sequence: null,
    open: null,
  });
  const { count, flyers, sequence } = edit.value;
```

**Ważne — inne commity nie mogą gubić Sekwencji.** W `setFormationCount` zmień `return { count: n, flyers: nextFlyers };` na `return { ...v, count: n, flyers: nextFlyers };`; w `loadFormation` `edit.commit(() => ({ count: saved.count, flyers: nextFlyers }))` na `edit.commit((v) => ({ ...v, count: saved.count, flyers: nextFlyers }))`.

Pod `const player = useClipPlayer();`:

```js
  // Nawigacja Sekwencji — poza historią (S1): co widać i który krok jest zaznaczony.
  const [seqView, setSeqView] = useState('sequence');
  const [seqSel, setSeqSel] = useState(0);
  // Kroki ostatnio zapisane albo wczytane — S7 porównuje TOŻSAMOŚĆ tablicy.
  const [seqSaved, setSeqSaved] = useState(null);
  const mode = stepMode(edit.value, seqView);
  const isPhone = () => window.matchMedia('(max-width: 720px)').matches;
```

- [x] **Step 6: `App.jsx` — wypieczona Sekwencja po `poseOf` (S4)** — bezpośrednio pod `const poseOf = useCallback(...)`:

```js
  /*
   * Sekwencja „wypieczona" do jednego Toru na flyera (A1, bakeSequence), liczona
   * PO `poseOf` (S4): orientacja i przód z pozycji z bazy i ze strojenia, Tory
   * z wypalonym kursem — tak samo jak przy wczytaniu Figury.
   */
  const readyTracks = useMemo(
    () => new Map(tracks.map((t) => [t.id, bakeOrientation(t, poseOf)])),
    [tracks, poseOf]
  );
  const figureOf = useCallback((id) => library.formations.find((f) => f.id === id) ?? null, [library.formations]);
  const groupOf = (id) => figureOf(id)?.group ?? 'free';
  // Przód pozycji waypointu — wspólny dla bake, ×3 i „Zastosuj do powtórzeń" (S5).
  const frontOfClip = useCallback((c, i) => frontDeg(poseOf(c, i) ?? DEFAULT_POSE), [poseOf]);
  const bakeFor = useCallback(
    (seq) =>
      seq?.count
        ? bakeSequence(seq, {
            figureOf,
            clipOf: (id) => readyTracks.get(id) ?? null,
            orientationAt: (c, i) => {
              const p = poseOf(c, i);
              return p ? orientationOf(p) : null;
            },
            frontOf: frontOfClip,
          })
        : null,
    [figureOf, readyTracks, poseOf, frontOfClip]
  );
  const baked = useMemo(() => bakeFor(sequence), [bakeFor, sequence]);
  const seqRecord = library.sequences.find((s) => s.id === sequence?.id) ?? null;
  // Niezapisana Sekwencja (S7): inna tablica kroków niż zapisana albo ruszony otwarty krok.
  const dirtySequence = Boolean(sequence) && (sequence.steps !== seqSaved || liveTouched(edit.value));
```

- [x] **Step 7: `App.jsx` — akcje Sekwencji** — pod blokiem z Step 6:

```js
  /** Zmiana kroków przez historię; `key` skleja pisanie w polu i przeciąganie pierścienia. */
  const setSteps = (fn, key) =>
    edit.commit((v) => (v.sequence ? { ...v, sequence: { ...v.sequence, steps: fn(v.sequence.steps) } } : v), key);

  /*
   * Każde wyjście z kroku idzie tędy (S2): okruszek, inny krok, ostrzeżenie,
   * otwarcie/nowa/zamknięcie/zapis Sekwencji, wczytanie Toru albo Figury, zmiana
   * liczby flyerów. Oddaje wartość po wyjściu — zapis Sekwencji pracuje na niej.
   */
  const leaveStep = () => {
    const v = edit.value;
    if (!v.open) return v;
    const left = leaveStepValue(v);
    edit.commit(left);
    setActiveFlyer(0);
    setSelectedByFlyerRaw(left.flyers.map(() => 0));
    return left;
  };

  const selectStep = (k) => {
    leaveStep();
    setSeqSel(k);
    setSeqView('sequence');
    player.seek(baked?.starts[k] ?? 0);
    // Telefon: szuflada zasłania scenę z pierścieniem — pola kroku są w pasku (ustalenie 15, M2).
    if (isPhone()) setPanelOpen(false);
  };

  const discardOk = (what) => !dirtySequence || window.confirm(`${what} Niezapisane zmiany w Sekwencji przepadną.`);

  const newSequence = () => {
    if (!discardOk('Zacząć nową Sekwencję?')) return;
    leaveStep();
    const fresh = emptySequence();
    edit.commit((v) => ({ ...v, sequence: fresh }));
    setSeqSaved(fresh.steps);
    setSeqSel(0);
    setSeqView('sequence');
    player.seek(0);
  };

  const openSequence = (rec) => {
    if (!discardOk('Otworzyć inną Sekwencję?')) return;
    leaveStep();
    const seq = sequenceFromRecord(rec);
    edit.commit((v) => ({ ...v, sequence: seq }));
    setSeqSaved(seq.steps);
    setSeqSel(0);
    setSeqView('sequence');
    player.seek(0);
  };

  const closeSequence = () => {
    if (!discardOk('Zamknąć Sekwencję?')) return;
    leaveStep();
    edit.commit((v) => ({ ...v, sequence: null }));
    setSeqSaved(null);
    setSeqView('sequence');
  };

  const saveSequence = async ({ name, disciplines }) => {
    const seq = leaveStep().sequence; // lokalna wersja otwartego kroku też idzie do zapisu
    const id = await library.saveSequence({ name, count: seq.count, steps: seq.steps, disciplines });
    // `replace`, nie `commit`: zapis nie jest edycją (jak `savePose`). Te same kroki — S7.
    edit.replace((v) => (v.sequence?.steps === seq.steps ? { ...v, sequence: { ...v.sequence, id } } : v));
    setSeqSaved(seq.steps);
    return id;
  };

  /** „+" przy Figurze (M5): pierwszy krok ustala liczbę flyerów; wstawia po zaznaczonym. */
  const addFigureToSequence = (f) => {
    if (!sequence || mode === 'step') return;
    if (sequence.count && f.count !== sequence.count) return;
    const at = sequence.steps.length ? seqSel + 1 : 0;
    edit.commit((v) => ({
      ...v,
      sequence: { ...v.sequence, count: v.sequence.count ?? f.count, steps: insertStep(v.sequence.steps, at, f.id, f.group) },
    }));
    setSeqSel(at);
    setSeqView('sequence');
  };

  const repeatSequence = () => setSteps((st) => repeatWithMirror(st, groupOf, frontOfClip));

  const showFigureLibrary = () => {
    const fold = document.getElementById('section-formacja');
    if (!fold) return;
    fold.open = true;
    fold.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
```

- [x] **Step 8: `App.jsx` — wyjście z kroku przy wczytaniu (S2)**

`setFormationCount` — pierwsza linia funkcji: `leaveStep();`. `loadFormation` — pierwsza linia: `leaveStep();`. Zastąp `loadTrack` (po wyjściu z kroku celem jest flyer 0 przywróconego edytora — `activeFlyer` z renderu wskazuje jeszcze flyera kroku):

```js
  const loadTrack = (saved) => {
    const target = edit.value.open ? 0 : activeFlyer;
    leaveStep();
    /*
     * Wypalenie starego kształtu — jedyne miejsce, gdzie tor z bazy trafia do
     * edytora (patrz historia pliku). `savedClipByFlyer` wskazuje na WYPALONY tor.
     */
    const ready = bakeOrientation(saved, poseOf);
    setLoadedTrackIds((arr) => arr.map((v, fi) => (fi === target ? saved.id : v)));
    editFlyerClip(target, () => ready);
    savedClipByFlyer.current[target] = ready;
    setSelectedByFlyerRaw((arr) => arr.map((v, fi) => (fi === target ? 0 : v)));
    player.seek(0);
  };
```

- [x] **Step 9: `App.jsx` — S7 w ostrzeżeniu przed zamknięciem karty** — w efekcie `beforeunload`:

```js
    if (untouched && !dirtySequence) return undefined;
```

(zamiast `if (untouched) return undefined;`) i zależności `[flyers, dirtySequence]`.

- [x] **Step 10: `App.jsx` — propsy panelu**

W `formationProps` zamień `addToSequence: null,` na:

```js
    addToSequence:
      sequence && mode !== 'step'
        ? {
            canAdd: (f) => !sequence.count || f.count === sequence.count,
            titleFor: (f) =>
              sequence.count && f.count !== sequence.count
                ? `${f.count}-way — Sekwencja jest ${sequence.count}-way`
                : sequence.steps.length
                  ? `Wstaw po kroku ${seqSel + 1}`
                  : 'Pierwszy krok — ustala liczbę flyerów Sekwencji',
            onAdd: addFigureToSequence,
          }
        : null,
```

Pod `formationProps`:

```js
  const sequenceProps = {
    editor: {
      sequence,
      record: seqRecord,
      sequences: library.sequences,
      disciplines: library.disciplines,
      baked,
      sel: seqSel,
      mode,
      figureOf,
      dirty: dirtySequence,
      canRepeat: sequence ? canRepeat(sequence.steps) : false,
      onSelect: selectStep,
      onOpen: null, // Task 8: wejście w krok
      onWarning: (row) => {
        selectStep(row.step);
        player.seek(row.at);
      },
      onRepeat: repeatSequence,
      onShowLibrary: showFigureLibrary,
      onNew: newSequence,
      onClose: closeSequence,
      onSave: saveSequence,
    },
    saved: {
      sequences: library.sequences,
      loadedId: sequence?.id ?? null,
      onOpen: openSequence,
      onDelete: library.removeSequence,
      onCopy: (id) => library.copy('sequences', id),
    },
  };
```

W `<ControlPanel ...>` dopisz `sequenceProps={sequenceProps}`.

- [x] **Step 11: Style panelu Sekwencji** — dopisz w `tokens.css` pod sekcją A2:

```css
.seq__head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.seq__name {
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.15;
  text-wrap: balance;
}

.seq__meta {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.seq__steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.seq__step {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
}

.seq__num {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--muted);
  width: 16px;
  text-align: right;
  flex: none;
  font-variant-numeric: tabular-nums;
}

.seq__code {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 600;
  flex: none;
  min-width: 48px;
}

.seq__label {
  font-size: 12px;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: color-mix(in srgb, var(--suit) 78%, transparent);
}

.seq__badges {
  display: flex;
  gap: 3px;
  flex: none;
}

.badge {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  padding: 3px 4px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--suit) 9%, transparent);
  color: var(--suit);
}

.badge--warn {
  background: color-mix(in srgb, var(--warn) 18%, transparent);
  color: var(--warn);
}

.badge--local {
  background: color-mix(in srgb, var(--air) 28%, transparent);
}

.btn--on .seq__num,
.btn--on .seq__label {
  color: var(--bg-deep);
}

.btn--on .badge {
  background: rgba(10, 9, 8, 0.16);
  color: var(--bg-deep);
}

.btn--on .badge--warn {
  background: var(--bg-deep);
  color: var(--warn);
}

.warnrow {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  padding: 7px 10px;
}

.warnrow__step {
  font-family: var(--font-mono);
  font-size: 10.5px;
  flex-basis: 100%;
}

.warnrow__txt {
  font-size: 12px;
}

.warnrow__fl {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.8;
}

.warnrow--info {
  color: var(--muted);
}
```

- [x] **Step 12: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build`
Expected: PASS.
Run: `npx playwright test e2e/sequence.spec.js e2e/studio.spec.js`
Expected: PASS (w tym „doklejony krok…").

- [x] **Step 13: Commit**

```bash
git add src/App.jsx src/ui/SequenceEditor.jsx src/ui/SavedSequences.jsx src/ui/ControlPanel.jsx src/ui/QuickNav.jsx src/styles/tokens.css e2e/sequence.spec.js
git commit -m "Sekwencja w historii edytora i panel: kroki, ostrzeżenia, zapis, lista, +Figura po zaznaczonym" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 7: Widok Sekwencji — scena, pasek kroków, pierścień, okruszki

**Files:**
- Create: `src/ui/SequenceBar.jsx`, `src/ui/Breadcrumbs.jsx`, `src/scene/StepRotateRing.jsx`
- Modify: `src/scene/Scene.jsx`, `src/scene/FlightPath.jsx`, `src/ui/TrackBar.jsx`, `src/App.jsx`, `src/styles/tokens.css`, `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `timeNearPoint` (Task 1); `ringRotate`, `segmentsOf`, `stepAt`, `groupWarnings` (Task 2); `AnimationSection({ start, player })` (Task 3); z Task 6: `mode`, `baked`, `sequence`, `seqSel`, `setSteps`, `selectStep`, `figureOf`, `seqRecord`; A1: `throughCenter(pivot, rawEnd) → deg | null`, `toggleMirror`, `moveStep`, `removeStep`.
- Produces:
  - `Scene` — nowe propsy `pathEditable = true`, `onPathPick(i, t) | null`, `ring | null`.
  - `FlightPath` — nowe propsy `handles = true`, `onLinePick(point) | null`.
  - `StepRotateRing({ pivot, rawEnd, rotate, onRotate(deg), onGestureStart, onGestureEnd })`.
  - `SequenceBar({ baked, steps, sel, figureOf, step, player, onSelect, onUndo, onRedo, canUndo, canRedo })`, `SequenceSummary({ baked, player })`; `step` = obiekt pól kroku (niżej, `stepProps` w App).
  - `TrackBar` — nowy prop `sequenceBar | null` (propsy `SequenceBar` bez `player` i historii).
  - `Breadcrumbs({ items: [{ label, title?, onClick? }], flyers: null | { count, active, colors, onPick(i) } })`.
- Wymagania: C1, C4, P1, P2, M1; T1 (reszta).

- [x] **Step 1: E2E (failing)** — w `describe('Sekwencja')` w `e2e/sequence.spec.js` dopisz:

```js
  test('📍 na doklejonym kroku daje lukę; odtwarzanie całości przesuwa czas (T1)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const steps = await compose(page);
    await steps.getByRole('button', { name: /^2\b/ }).click();
    await page.getByRole('button', { name: /Jak nagrany/ }).click();
    await expect(page.getByRole('button', { name: /Krok 2 .*luka 1,00 m/ })).toBeVisible();
    // Kontrola negatywna: przypięty krok nie jest już przesuwany.
    await expect(page.getByRole('button', { name: /przesunięty/ })).toHaveCount(0);

    const summary = page.locator('.trackbar__summary');
    await expect(summary).toContainText('krok 2/2');
    const before = await summary.textContent();
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(summary).not.toHaveText(before ?? '');
    await page.getByRole('button', { name: 'Pauza' }).click();
    expect(errors).toEqual([]);
  });
```

Run: `npx playwright test e2e/sequence.spec.js -g "daje lukę"` → FAIL (brak paska kroku).

- [x] **Step 2: `FlightPath.jsx` — linia bez uchwytów i klik w linię**

Do propsów dopisz `handles = true,` i `onLinePick = null,`. Linia:

```jsx
      {points && (
        <Line
          points={points}
          color={lineColor}
          lineWidth={2}
          transparent
          opacity={0.75}
          // Widok Sekwencji: klik w tor przewija czas w to miejsce (C1).
          onClick={
            onLinePick
              ? (e) => {
                  e.stopPropagation();
                  onLinePick(e.point);
                }
              : undefined
          }
        />
      )}
```

Kropki waypointów: `{clip.waypoints.map(...)}` → `{handles && clip.waypoints.map(...)}` (komentarz: „Widok Sekwencji rysuje samą linię — ~1300 uchwytów D4W i tak nie da się tam edytować (spec, Player pkt 7)").

- [x] **Step 3: `StepRotateRing.jsx`** — utwórz:

```jsx
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { ringRotate } from '../ui/sequenceMode.js';

const R = 0.35;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Pierścień obrotu na starcie zaznaczonego kroku (spec, ustalenie 11; A2 C4).
 * Wskazówka pokazuje, dokąd poleci tor; przeciągnięcie ustawia `rotate` tak,
 * by kierunek start→koniec lidera wskazał kursor. Chwyt to niewidzialny gruby
 * torus (0,35 × 0,1 m) — palcem nie da się trafić w cienką obręcz. Rysowany
 * bez testu głębi, żeby nie chował się za flyerem.
 */
export function StepRotateRing({ pivot, rawEnd, rotate, onRotate, onGestureStart, onGestureEnd }) {
  const controls = useThree((s) => s.controls);
  const drag = useRef(false);
  const [held, setHeld] = useState(false);
  const plane = useMemo(() => new THREE.Plane(UP, -pivot.y), [pivot.y]);
  const hit = useMemo(() => new THREE.Vector3(), []);

  const base = Math.atan2(rawEnd.x - pivot.x, rawEnd.z - pivot.z);
  const a = base + (rotate * Math.PI) / 180;
  const tip = [Math.sin(a) * R, 0, Math.cos(a) * R];

  const begin = (e) => {
    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    if (controls) controls.enabled = false;
    drag.current = true;
    setHeld(true);
    onGestureStart?.(); // całe przeciągnięcie = jeden krok Ctrl+Z
  };
  const move = (e) => {
    if (!drag.current) return;
    e.stopPropagation();
    if (!e.ray.intersectPlane(plane, hit)) return;
    onRotate(ringRotate(pivot, rawEnd, { x: hit.x, y: hit.y, z: hit.z }));
  };
  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = false;
    setHeld(false);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
  };

  const color = held ? '#F5C518' : '#EF3B24';
  return (
    <group position={[pivot.x, pivot.y, pivot.z]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={20}>
        <torusGeometry args={[R, 0.012, 8, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} depthTest={false} />
      </mesh>
      <Line points={[[0, 0, 0], tip]} color={color} lineWidth={2} depthTest={false} renderOrder={20} />
      <mesh position={tip} renderOrder={21}>
        <sphereGeometry args={[0.05, 14, 12]} />
        <meshBasicMaterial color={color} depthTest={false} />
      </mesh>
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <torusGeometry args={[R, 0.1, 8, 48]} />
        <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
```

- [x] **Step 4: `Scene.jsx` — tryb Sekwencji i pierścień**

Importy: `import { sampleClip, clipDuration, timeNearPoint } from '../anim/clip.js';`, `import { StepRotateRing } from './StepRotateRing.jsx';`. Do propsów dopisz:

```js
  // Widok Sekwencji (A2, C1): sama linia bez uchwytów, klik w tor przewija czas.
  pathEditable = true,
  onPathPick = null,
  ring = null,
```

W `<FlightPath ...>` zmień/dopisz:

```jsx
                editable={still && pathEditable}
                handles={pathEditable}
                onLinePick={
                  onPathPick
                    ? (p) =>
                        onPathPick(
                          i,
                          timeNearPoint(f.clip, { x: p.x - f.offset.x, y: p.y, z: p.z - f.offset.z }) + (f.dt ?? 0)
                        )
                    : null
                }
```

Przed `<CameraRig ...>`: `{ring && <StepRotateRing {...ring} />}`.

- [x] **Step 5: `SequenceBar.jsx`** — utwórz:

```jsx
import { useEffect, useRef, useState } from 'react';
import { AnimationSection } from './AnimationSection.jsx';
import { groupWarnings, segmentsOf, stepAt } from './sequenceMode.js';

const seconds = (x) => x.toFixed(1).replace('.', ',');

/**
 * „krok k/n · t s / T s" w nagłówku paska (P1). Czas siedzi w refie playera —
 * odczyt 10× na sekundę wystarcza oku, a nie przerenderowuje paska co klatkę.
 */
export function SequenceSummary({ baked, player }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(player.time.current), 100);
    return () => clearInterval(id);
  }, [player]);
  const n = baked?.starts.length ?? 0;
  if (!n) return <span className="trackbar__summary">brak kroków</span>;
  return (
    <span className="trackbar__summary">
      krok {stepAt(baked.starts, now) + 1}/{n} · {seconds(now)} s / {seconds(baked.duration)} s
    </span>
  );
}

/** Oś całości z podziałem na kroki (P1): klik = zaznacz krok, suwak = przewiń całość. */
function SequenceTimeline({ baked, steps, sel, figureOf, player, onSelect }) {
  const head = useRef(null);
  const scrub = useRef(null);
  const total = baked.duration || 1;

  useEffect(() => {
    let id;
    const tick = () => {
      const t = player.time.current;
      if (head.current) head.current.style.left = `${Math.min(100, (t / total) * 100)}%`;
      if (scrub.current && document.activeElement !== scrub.current) scrub.current.value = t;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, total]);

  const segs = segmentsOf(baked.starts, steps, baked.duration);
  const warned = new Set(groupWarnings(baked.warnings).filter((r) => !r.info).map((r) => r.step));

  return (
    <div className="seqline-wrap">
      <div className="seqline" role="group" aria-label="Kroki na osi czasu">
        {segs.map((s, k) => {
          const fig = figureOf(steps[k].figure);
          const code = fig ? fig.code || fig.label : '?';
          const width = ((s.to - s.from) / total) * 100;
          const cls = [
            'seqline__seg',
            k === sel && 'seqline__seg--on',
            steps[k].mirror && 'seqline__seg--mirror',
            warned.has(k) && 'seqline__seg--warn',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={k}
              type="button"
              className={cls}
              style={{ width: `${width}%` }}
              title={`Krok ${k + 1}: ${code}`}
              aria-label={`Krok ${k + 1}: ${code}`}
              onClick={() => onSelect(k)}
            >
              {width > 4 ? `${code}${steps[k].mirror ? ' ⇋' : ''}` : ''}
            </button>
          );
        })}
        <span ref={head} className="seqline__head" aria-hidden="true" />
      </div>
      <input
        ref={scrub}
        type="range"
        className="seqline__scrub"
        min="0"
        max={baked.duration}
        step="0.05"
        defaultValue="0"
        aria-label="Czas całej Sekwencji"
        onChange={(e) => player.seek(parseFloat(e.target.value))}
      />
    </div>
  );
}

/**
 * Pola zaznaczonego kroku (spec, ustalenie 13; M1). Pola liczbowe są
 * niekontrolowane z `key` = wartość: pisanie „-" nie jest zamieniane w 0 w pół
 * słowa, a obrót z pierścienia i tak podmienia pole (nowy `key`).
 */
function StepFields({ step }) {
  const { index, total, st, figure, rotatable, center } = step;
  const num = (e) => parseFloat(e.target.value) || 0;
  return (
    <div className="stepfields">
      <p className="stepfields__title">
        <span className="stepfields__num">
          {index + 1}/{total}
        </span>{' '}
        <strong>{figure ? figure.code || figure.label : `? ${st.figure}`}</strong>
        {figure?.code ? ` ${figure.label}` : ''}
        <span className="stepfields__meta">
          {st.mirror ? ' · w lustrze' : ''}
          {st.lead > 0 ? ` · dolot ${seconds(st.lead)} s` : ''}
        </span>
      </p>
      <div className="stepfields__row">
        {!st.local && (
          <div className="stepfields__grp">
            <button
              type="button"
              className={`btn btn--sm ${st.mirror ? 'btn--on' : ''}`}
              aria-pressed={st.mirror}
              onClick={step.onMirror}
            >
              ⇋ Lustro
            </button>
            <button
              type="button"
              className={`btn btn--sm ${st.pinned ? 'btn--on' : ''}`}
              aria-pressed={st.pinned}
              onClick={step.onPin}
              title="Przypięty krok leci tam, gdzie go nagrano — bez doklejania i bez obrotu"
            >
              📍 Jak nagrany
            </button>
          </div>
        )}
        <div className="stepfields__grp">
          <label className="stepfields__lbl" htmlFor="step-rotate">
            Obrót (°)
          </label>
          <input
            key={`r${index}|${st.rotate}`}
            id="step-rotate"
            type="number"
            step="5"
            min="-180"
            max="180"
            className="input input--num"
            defaultValue={st.rotate}
            disabled={!rotatable}
            title="+ = przeciwnie do ruchu wskazówek zegara, widok z góry"
            onBlur={(e) => step.onRotate(num(e))}
            onKeyDown={(e) => e.key === 'Enter' && step.onRotate(num(e))}
          />
          <button
            type="button"
            className="btn btn--sm"
            disabled={!rotatable || center === null}
            title={
              center === null
                ? 'Tor wraca na start albo startuje przy osi — nie ma kierunku do wycelowania'
                : 'Kierunek start→koniec lidera w oś komory'
            }
            onClick={step.onThroughCenter}
          >
            Przez środek
          </button>
          <button type="button" className="btn btn--sm" disabled={!rotatable} onClick={step.onFlip} title="+180°">
            Odwróć
          </button>
        </div>
        <div className="stepfields__grp">
          <label className="stepfields__lbl" htmlFor="step-lead">
            Dolot (s)
          </label>
          <input
            key={`l${index}|${st.lead}`}
            id="step-lead"
            type="number"
            step="0.1"
            min="0"
            className="input input--num"
            defaultValue={st.lead}
            title="Krok startuje o tyle później; player płynnie dolatuje, luka nie jest wtedy ostrzeżeniem"
            onBlur={(e) => step.onLead(num(e))}
            onKeyDown={(e) => e.key === 'Enter' && step.onLead(num(e))}
          />
        </div>
        <div className="stepfields__grp">
          <button
            type="button"
            className="btn btn--sm"
            disabled={!step.canOpen}
            onClick={step.onOpen}
            title={step.canOpen ? 'Wejdź w Tory tego kroku' : 'Brak Figury albo inna liczba flyerów'}
          >
            ✎ Otwórz
          </button>
          <button type="button" className="btn btn--icon" aria-label="Krok wyżej" title="Krok wyżej" disabled={index === 0} onClick={step.onUp}>
            ↑
          </button>
          <button
            type="button"
            className="btn btn--icon"
            aria-label="Krok niżej"
            title="Krok niżej"
            disabled={index === total - 1}
            onClick={step.onDown}
          >
            ↓
          </button>
          <button type="button" className="btn btn--icon" aria-label="Usuń krok" title="Usuń krok" onClick={step.onRemove}>
            ×
          </button>
        </div>
      </div>
      {rotatable ? (
        <p className="panel__note">
          Obrót: + = przeciwnie do ruchu wskazówek zegara, widok z góry — albo przeciągnij pierścień na starcie kroku
          w scenie.
        </p>
      ) : (
        !st.local && st.pinned && (
          <p className="panel__note">Przypięty krok (📍) leci tam, gdzie go nagrano — bez doklejania i bez obrotu.</p>
        )
      )}
    </div>
  );
}

/** Pasek w widoku Sekwencji (P1, M1): pola kroku, historia, oś całości, odtwarzanie. */
export function SequenceBar({ baked, steps, sel, figureOf, step, player, onSelect, onUndo, onRedo, canUndo, canRedo }) {
  if (!baked || steps.length === 0) {
    return <p className="panel__note">Pusta Sekwencja — dodaj Figurę z biblioteki w panelu („+”).</p>;
  }
  return (
    <div className="seqbar">
      {step && <StepFields step={step} />}
      <div className="trackbar__history seqbar__history">
        <button type="button" className="btn btn--sm" onClick={onUndo} disabled={!canUndo} title="Cofnij ostatnią zmianę (Ctrl+Z)">
          &larr; Cofnij
        </button>
        <button type="button" className="btn btn--sm" onClick={onRedo} disabled={!canRedo} title="Ponów cofniętą zmianę (Ctrl+Shift+Z)">
          Ponów &rarr;
        </button>
      </div>
      <SequenceTimeline baked={baked} steps={steps} sel={sel} figureOf={figureOf} player={player} onSelect={onSelect} />
      <AnimationSection start={0} player={player} />
    </div>
  );
}
```

- [x] **Step 6: `TrackBar.jsx` — tryb Sekwencji**

Import: `import { SequenceBar, SequenceSummary } from './SequenceBar.jsx';`. Prop `sequenceBar = null,` (obok `cameraProps`). Klasa korzenia:

```jsx
    <div className={`trackbar ${minimized ? 'trackbar--min' : ''} ${sequenceBar ? 'trackbar--seq' : ''}`}>
```

W `.trackbar__head`: tytuł `{sequenceBar ? 'Sekwencja' : 'Tor lotu'}`; zamiast `<span className="trackbar__summary">…</span>`:

```jsx
        {sequenceBar ? (
          <SequenceSummary baked={sequenceBar.baked} player={player} />
        ) : (
          <span className="trackbar__summary">
            Waypoint {tunedWaypointNumber}/{clip.waypoints.length}
            {duration > 0 && ` · ${time.toFixed(1)} s / ${duration.toFixed(1)} s`}
          </span>
        )}
```

Całe dotychczasowe `<div className="trackbar__body">…</div>` owiń:

```jsx
      {sequenceBar ? (
        <div className="trackbar__body">
          <SequenceBar {...sequenceBar} player={player} onUndo={onUndo} onRedo={onRedo} canUndo={canUndo} canRedo={canRedo} />
        </div>
      ) : (
        /* dotychczasowe <div className="trackbar__body">…</div> bez zmian */
      )}
```

- [x] **Step 7: `Breadcrumbs.jsx`** — utwórz:

```jsx
/**
 * Okruszki nad sceną (spec, ustalenie 9; A2 P2): gdzie jestem i jak wrócić.
 * Bieżący element to tekst z `aria-current`, nie przycisk — klikalne są tylko
 * drogi powrotu. W otwartym kroku ostatni element przełącza flyera (M3).
 */
export function Breadcrumbs({ items, flyers = null }) {
  if (!items.length) return null;
  return (
    <nav className="crumbs" aria-label="Gdzie jesteś">
      {items.map((it, i) => (
        <span key={i} className="crumbs__item">
          {i > 0 && (
            <span className="crumbs__sep" aria-hidden="true">
              ›
            </span>
          )}
          {it.onClick ? (
            <button type="button" className="crumb" title={it.title} onClick={it.onClick}>
              {it.label}
            </button>
          ) : (
            <span className="crumb crumb--here" aria-current="page" title={it.title}>
              {it.label}
            </span>
          )}
        </span>
      ))}
      {flyers && (
        <span className="crumbs__item">
          <span className="crumbs__sep" aria-hidden="true">
            ›
          </span>
          <span className="crumbseg" role="group" aria-label="Tor flyera">
            <span className="crumbseg__lbl">Tor</span>
            {Array.from({ length: flyers.count }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`crumbseg__btn ${i === flyers.active ? 'crumbseg__btn--on' : ''}`}
                aria-pressed={i === flyers.active}
                onClick={() => flyers.onPick(i)}
              >
                <span
                  className="crumbseg__dot"
                  style={{ background: flyers.colors[i % flyers.colors.length] }}
                  aria-hidden="true"
                />
                P#{i + 1}
              </button>
            ))}
          </span>
        </span>
      )}
    </nav>
  );
}
```

- [x] **Step 8: `App.jsx` — scena, pasek, pierścień, okruszki**

Importy: dopisz `throughCenter` do importu z `./anim/sequence.js`; `toggleMirror, moveStep, removeStep` do importu z `./anim/sequenceSteps.js`; `stepAt` do importu z `./ui/sequenceMode.js`; `wrap` do importu z `./anim/orientation.js`; `import { Breadcrumbs } from './ui/Breadcrumbs.jsx';`.

Pod `flyersView`:

```js
  /*
   * Widok Sekwencji (A2, C1): scena gra Tory wypieczone przez `bakeSequence`,
   * nie Tory edytora. Sylwetka zastępcza = pozycja pierwszego waypointu Toru —
   * w Sekwencji nie ma „pozycji z panelu".
   */
  const inSequence = mode === 'sequence' && Boolean(baked);
  const baseOfClip = (c) => posesById.get(poseIdAt(c, 0)?.poseId) ?? catalogue[0];
  const sceneFlyers = inSequence
    ? baked.flyers.map((bf) => {
        const b = baseOfClip(bf.clip);
        return { clip: bf.clip, offset: bf.offset, dt: 0, pose: b, shaped: b, poseOf: (c, idx) => poseOf(c, idx, b) };
      })
    : flyersView;
  // Scena może mieć innych flyerów niż edytor (Sekwencja 2-way przy edytorze 1-way) — Review Focus 2.
  const sceneActive = Math.min(activeFlyer, sceneFlyers.length - 1);
  const noop = () => {};
  const placement = inSequence ? (baked.placements[seqSel] ?? null) : null;
  const seqStep = sequence?.steps[seqSel] ?? null;

  /** Klik w tor Sekwencji: czas w to miejsce i zaznaczenie kroku, który wtedy gra. */
  const pickSequenceTime = (_i, t) => {
    player.seek(t);
    setSeqSel(stepAt(baked.starts, t));
  };

  const patchStep = (p, key) => setSteps((steps) => steps.map((s, i) => (i === seqSel ? { ...s, ...p } : s)), key);

  const ring =
    placement && seqStep
      ? {
          pivot: placement.pivot,
          rawEnd: placement.rawEnd,
          rotate: seqStep.rotate,
          onRotate: (deg) => patchStep({ rotate: deg }, `rotate|${seqSel}`),
          onGestureStart: edit.beginGesture,
          onGestureEnd: edit.endGesture,
        }
      : null;

  const stepProps =
    inSequence && seqStep
      ? {
          index: seqSel,
          total: sequence.steps.length,
          st: seqStep,
          figure: figureOf(seqStep.figure),
          rotatable: Boolean(placement),
          center: placement ? throughCenter(placement.pivot, placement.rawEnd) : null,
          canOpen: false, // Task 8
          onOpen: null,
          repeats: sequence.steps.filter((s) => s.figure === seqStep.figure).length - 1,
          onMirror: () => setSteps((steps) => toggleMirror(steps, seqSel)),
          onPin: () => patchStep({ pinned: !seqStep.pinned }),
          onRotate: (deg) => patchStep({ rotate: Math.round(wrap(deg)) }, `rotate|${seqSel}`),
          onThroughCenter: () => {
            const c = throughCenter(placement.pivot, placement.rawEnd);
            if (c !== null) patchStep({ rotate: Math.round(c) });
          },
          onFlip: () => patchStep({ rotate: Math.round(wrap(seqStep.rotate + 180)) }),
          onLead: (s) => patchStep({ lead: Math.max(0, Math.round(s * 10) / 10) }, `lead|${seqSel}`),
          onUp: () => {
            setSteps((steps) => moveStep(steps, seqSel, -1));
            setSeqSel((k) => Math.max(0, k - 1));
          },
          onDown: () => {
            setSteps((steps) => moveStep(steps, seqSel, 1));
            setSeqSel((k) => Math.min(sequence.steps.length - 1, k + 1));
          },
          onRemove: () => {
            setSteps((steps) => removeStep(steps, seqSel));
            setSeqSel((k) => Math.max(0, Math.min(k, sequence.steps.length - 2)));
          },
        }
      : null;

  const sequenceBar =
    mode === 'sequence'
      ? { baked, steps: sequence.steps, sel: seqSel, figureOf, step: stepProps, onSelect: selectStep }
      : null;

  const seqName = seqRecord?.label ?? 'nowa';
  const crumbs = !sequence
    ? []
    : mode === 'sequence'
      ? [
          { label: `Sekwencja „${seqName}”`, title: 'Widok całej Sekwencji' },
          { label: 'Figura', title: 'Zwykła edycja — Sekwencja zostaje otwarta', onClick: () => setSeqView('figure') },
        ]
      : mode === 'figure'
        ? [
            { label: `‹ Sekwencja „${seqName}”`, title: 'Wróć do Sekwencji', onClick: () => setSeqView('sequence') },
            { label: 'Figura' },
          ]
        : []; // tryb kroku — Task 8
  const crumbFlyers = null; // Task 8
```

JSX: w `.scene-wrap` przed `<Canvas>` wstaw `<Breadcrumbs items={crumbs} flyers={crumbFlyers} />`. Propsy `<Scene>`:

```jsx
            <Scene
              flyers={sceneFlyers}
              activeFlyer={sceneActive}
              onFlyerSelect={inSequence ? noop : setActiveFlyer}
              selectedByFlyer={inSequence ? sceneFlyers.map(() => 0) : selectedByFlyer}
              onWaypointSelect={inSequence ? noop : selectWaypointFor}
              onWaypointMove={inSequence ? noop : moveWaypointFor}
              onAim={inSequence ? noop : aimParamFor}
              pathEditable={!inSequence}
              onPathPick={inSequence ? pickSequenceTime : null}
              ring={ring}
              view={view}
              showShell={showShell}
              showCompetition={showCompetition}
              wind={wind}
              player={player}
              follow={follow}
              handles={handles && !inSequence}
              showPath={showPath || inSequence}
              onGestureStart={edit.beginGesture}
              onGestureEnd={edit.endGesture}
              onGrab={grab}
            />
```

W `<TrackBar ...>` dopisz `sequenceBar={sequenceBar}`.

- [x] **Step 9: Style** — w `tokens.css` zmień `.scene-wrap` (dodaj `position: relative;` — okruszki są liczone od sceny, P2) i dopisz pod sekcją A2:

```css
.trackbar--seq {
  height: auto;
  max-height: 46vh;
  overflow-y: auto;
}

.seqbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 4px;
}

.seqbar__history {
  justify-content: flex-end;
}

.stepfields {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stepfields__title {
  font-size: 13px;
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}

.stepfields__num {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--air);
  font-variant-numeric: tabular-nums;
}

.stepfields__meta {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--muted);
}

.stepfields__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
}

.stepfields__grp {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.stepfields__grp .btn--sm {
  flex: 0 0 auto;
}

.stepfields__lbl {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--muted);
}

.seqline {
  position: relative;
  display: flex;
  height: 34px;
  border-radius: 6px;
  overflow: hidden;
  background: color-mix(in srgb, var(--suit) 5%, transparent);
}

.seqline__seg {
  flex: none;
  height: 100%;
  border: none;
  border-right: 1px solid var(--bg-mid);
  position: relative;
  cursor: pointer;
  background: color-mix(in srgb, var(--suit) 10%, transparent);
  color: color-mix(in srgb, var(--suit) 78%, transparent);
  font-family: var(--font-mono);
  font-size: 10px;
  padding: 0 0 0 5px;
  text-align: left;
  overflow: hidden;
  white-space: nowrap;
}

.seqline__seg:hover {
  background: color-mix(in srgb, var(--suit) 17%, transparent);
}

.seqline__seg--mirror {
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--suit) 11%, transparent) 0 6px,
    color-mix(in srgb, var(--suit) 6%, transparent) 6px 12px
  );
}

.seqline__seg--warn::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: var(--warn);
}

.seqline__seg--on {
  background: var(--air);
  color: var(--bg-deep);
  font-weight: 600;
}

.seqline__seg:focus-visible {
  outline: 2px solid var(--air);
  outline-offset: -2px;
}

.seqline__head {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
  background: var(--suit);
  box-shadow: 0 0 0 1px rgba(10, 9, 8, 0.7);
  pointer-events: none;
}

.seqline__scrub {
  width: 100%;
}

.crumbs {
  position: absolute;
  top: 12px;
  left: 16px;
  right: 16px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  pointer-events: none;
}

.crumbs__item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.crumbs__sep {
  color: var(--muted);
  font-size: 13px;
  flex: none;
}

.crumb {
  pointer-events: auto;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--suit);
  height: 34px;
  line-height: 32px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--suit) 16%, transparent);
  background: color-mix(in srgb, var(--bg-mid) 88%, transparent);
  backdrop-filter: blur(8px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 340px;
  min-width: 0;
  cursor: pointer;
}

.crumb--here {
  color: var(--air);
  cursor: default;
}

.crumbseg {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 34px;
  padding: 2px;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--suit) 16%, transparent);
  background: color-mix(in srgb, var(--bg-mid) 88%, transparent);
  flex: none;
}

.crumbseg__lbl {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
  padding: 0 6px;
}

.crumbseg__btn {
  height: 100%;
  padding: 0 9px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: color-mix(in srgb, var(--suit) 80%, transparent);
  font-family: var(--font-mono);
  font-size: 11.5px;
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.crumbseg__btn--on {
  background: color-mix(in srgb, var(--suit) 16%, transparent);
  color: var(--suit);
}

.crumbseg__dot {
  width: 0.6em;
  height: 0.6em;
  border-radius: 50%;
}

.localbox {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--air) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--air) 38%, transparent);
}

.localbox__txt {
  font-size: 11.5px;
  line-height: 1.4;
}

@media (max-width: 720px) {
  /* Okruszki obok hamburgera (38 px + 8 px marginesu), wysokość jak on (P2). */
  .crumbs {
    top: 8px;
    left: 54px;
    right: 8px;
    gap: 4px;
  }

  .crumb,
  .crumbseg {
    height: 38px;
  }

  .crumb {
    line-height: 36px;
    font-size: 11px;
    padding: 0 9px;
    max-width: 150px;
  }

  .stepfields__row {
    gap: 6px 10px;
  }

  .seqline {
    height: 30px;
  }
}
```

- [x] **Step 10: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build && npx playwright test e2e/sequence.spec.js e2e/studio.spec.js`
Expected: PASS. Ręcznie (`./dev.sh`, 3 min): widok Sekwencji rysuje tory bez uchwytów; klik w tor przesuwa czas i zaznacza krok; pierścień na doklejonym kroku obraca tor na żywo, jedno przeciągnięcie = jedno „← Cofnij"; okruszek „Figura" przełącza na edycję, „‹ Sekwencja" wraca.

- [x] **Step 11: Commit**

```bash
git add src/ui/SequenceBar.jsx src/ui/Breadcrumbs.jsx src/scene/StepRotateRing.jsx src/scene/Scene.jsx src/scene/FlightPath.jsx src/ui/TrackBar.jsx src/App.jsx src/styles/tokens.css e2e/sequence.spec.js
git commit -m "Widok Sekwencji: tory bez uchwytów, pasek kroku i oś całości, pierścień obrotu, okruszki" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 8: Otwarty krok — wejście, wyjście, blokady, lokalna wersja

**Files:**
- Modify: `src/App.jsx`, `src/ui/SequenceBar.jsx` (akcje lokalnej wersji), `src/ui/SavedTracks.jsx` (`newOnly`), `src/ui/ControlPanel.jsx` (przekazanie `newOnly`), `e2e/sequence.spec.js`

**Interfaces:**
- Consumes: `enterStepValue`, `leaveStepValue`, `liveTouched` (Task 2); `revertStep`, `applyToRepeats` (A1/Task 1); `defineClip`, `poseIdAt` z `clip.js`; `leaveStep`, `bakeFor`, `figureOf`, `frontOfClip`, `stepProps`, `crumbs`, `crumbFlyers` (Task 6–7).
- Produces: `openStep(k)`; stan `returnIds`; `leaveStep()` przywraca `loadedTrackIds`/`loadedFormationId`; `saveLocalTracks(k)`; `stepProps.onOpen/canOpen/onRevert/onApplyRepeats/onSaveLocal`; `trackProps.newOnly`; `formationProps.locked = mode === 'step'`; `SavedTracks({ …, newOnly })`.
- Wymagania: S1 (wejście), S2, S3, M3, spec ustalenie 10 (lokalna wersja); T2.

- [x] **Step 1: E2E T2 (failing)** — w `describe('Sekwencja')` dopisz:

```js
  test('edycja waypointu w kroku nie zmienia Toru w bibliotece, krok dostaje ✎ (T2)', async ({ page }) => {
    const steps = await compose(page);
    const before = await api(page, 'GET', `/clips/${tracks[1]}/`);
    await steps.getByRole('button', { name: /^2\b/ }).click();
    await page.getByRole('button', { name: '✎ Otwórz', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Gdzie jesteś' })).toContainText('2.');

    const bok = page.getByRole('slider', { name: /^W bok/ });
    await bok.focus();
    for (let i = 0; i < 10; i++) await bok.press('ArrowRight');
    await page.getByRole('navigation', { name: 'Gdzie jesteś' }).getByRole('button', { name: /^Sekwencja „/ }).click();

    const after = await api(page, 'GET', `/clips/${tracks[1]}/`);
    expect(after.data.waypoints).toEqual(before.data.waypoints);
    await expect(steps.getByRole('button', { name: /^2\b/ }).getByTitle('zmieniony tutaj')).toBeVisible();
    // Kontrola negatywna: krok 1 nie dostał lokalnej wersji.
    await expect(steps.getByRole('button', { name: /^1\b/ }).getByTitle('zmieniony tutaj')).toHaveCount(0);
  });
```

Run: `npx playwright test e2e/sequence.spec.js -g "T2"` → FAIL („✎ Otwórz" wyłączone).

- [x] **Step 2: `App.jsx` — wejście w krok (S1, S3)**

Importy: `enterStepValue` do importu z `./ui/sequenceMode.js`; `revertStep, applyToRepeats` do importu z `./anim/sequenceSteps.js`; `defineClip` do importu z `./anim/clip.js`.

Pod `seqSaved`:

```js
  // loadedTrackIds/loadedFormationId sprzed wejścia w krok — wracają przy wyjściu (S3).
  const [returnIds, setReturnIds] = useState(null);
```

W `leaveStep` przed `return left;`:

```js
    if (returnIds) {
      setLoadedTrackIds(returnIds.tracks);
      setLoadedFormationId(returnIds.formation);
      setReturnIds(null);
    }
    // ponytail: Ctrl+Z przez WEJŚCIE w krok omija tę funkcję — ids zostają puste
    // i zapis Figury wymaga ponownego wczytania Torów (Review Focus 1).
```

Pod `leaveStep`:

```js
  const poseIdOf = (c) => poseIdAt(c, 0)?.poseId ?? DEFAULT_POSE_ID;

  /**
   * Wejście w krok k (S1): JEDEN commit — wyjście z poprzedniego kroku (jeśli był)
   * i wejście w nowy. Edytor dostaje Tory kroku tak, jak lecą, z `dt` Figury;
   * wczytane rekordy się zerują, bo edytor NIE jest teraz żadnym rekordem (S3).
   */
  const openStep = (k) => {
    const v = edit.value;
    const left = leaveStepValue(v);
    const clips = bakeFor(left.sequence)?.stepClips[k];
    if (!clips) return;
    const fig = figureOf(left.sequence.steps[k].figure);
    edit.commit(enterStepValue(left, k, clips, fig.flyers.map((s) => s.dt ?? 0), poseIdOf));
    if (!v.open) setReturnIds({ tracks: loadedTrackIds, formation: loadedFormationId });
    setLoadedTrackIds(clips.map(() => null));
    setLoadedFormationId(null);
    setActiveFlyer(0);
    setSelectedByFlyerRaw(clips.map(() => 0));
    setSeqSel(k);
    setSeqView('sequence');
    setTab('waypoint');
    player.stop();
    player.seek(clips[0].waypoints[0].t);
    if (isPhone()) setPanelOpen(false);
  };

  /** „Zapisz jako nowy Tor" (spec, ustalenie 10): lokalne wersje kroku jako nowe rekordy; krok zostaje przy swojej. */
  const saveLocalTracks = async (k) => {
    const st = sequence.steps[k];
    const fig = figureOf(st.figure);
    for (const [fi, json] of Object.entries(st.local ?? {})) {
      const name = `${fig?.code || fig?.label || st.figure} P#${Number(fi) + 1} z „${seqRecord?.label ?? 'nowej Sekwencji'}”`;
      try {
        await library.saveTrack({ name, clip: defineClip({ id: 'nowy', ...json }) });
      } catch {
        return; // kopia awaryjna i banner są sprawą biblioteki
      }
    }
  };
```

- [x] **Step 3: `App.jsx` — podpięcie trybu kroku**

`sequenceProps.editor.onOpen: openStep,` (zamiast `null`).

W `stepProps` zamień `canOpen`/`onOpen` i dopisz akcje lokalnej wersji:

```js
          canOpen: Boolean(baked.stepClips[seqSel]),
          onOpen: () => openStep(seqSel),
          onRevert: () => setSteps((steps) => revertStep(steps, seqSel)),
          onApplyRepeats: () => setSteps((steps) => applyToRepeats(steps, seqSel, frontOfClip)),
          onSaveLocal: () => saveLocalTracks(seqSel),
```

Okruszki trybu kroku — zamień `: []; // tryb kroku — Task 8` i `const crumbFlyers = null;`:

```js
        : [
            {
              label: `Sekwencja „${seqName}”`,
              title: 'Wróć do całej Sekwencji',
              onClick: () => {
                const k = edit.value.open?.k ?? seqSel;
                leaveStep();
                setSeqView('sequence');
                player.seek(baked?.starts[k] ?? 0);
              },
            },
            {
              label: `${(edit.value.open?.k ?? 0) + 1}. ${
                figureOf(sequence.steps[edit.value.open?.k ?? 0]?.figure)?.code || 'krok'
              }${sequence.steps[edit.value.open?.k ?? 0]?.mirror ? ' (w lustrze)' : ''}${
                sequence.steps[edit.value.open?.k ?? 0]?.local || liveTouched(edit.value) ? ' ✎' : ''
              }`,
            },
          ];
  // Otwarty krok: przełącznik Toru P#1…P#n w okruszku (M3) — obok kliku we flyera w scenie.
  const crumbFlyers =
    mode === 'step' ? { count, active: activeFlyer, colors: FLYER_COLORS, onPick: setActiveFlyer } : null;
```

`formationProps.locked: mode === 'step',` (zamiast `false`). `trackProps` dopisz `newOnly: mode === 'step',`.

- [x] **Step 4: `SavedTracks.jsx` — w kroku tylko nowy Tor (S3)**

Prop `newOnly = false`. Zamiast linii `const mode = …`:

```js
  // W kroku Sekwencji oryginału nie ruszamy (S3, spec ustalenie 10): tylko nowa nazwa.
  const mode = newOnly ? 'new' : name.trim() ? saveMode(name, tracks, loadedTrackId) : 'new';
  const taken = newOnly && tracks.some((t) => t.mine !== false && (t.label ?? '').trim() === name.trim());
```

`LABEL.new`: `newOnly ? 'Zapisz jako nowy Tor' : 'Zapisz nowy tor'`. Przyciskowi zapisu dopisz `|| taken` do `disabled`. Pod przyciskiem:

```jsx
      {newOnly && (
        <p className="panel__note">
          W kroku Sekwencji Tor zapiszesz tylko pod nową nazwą — oryginał w bibliotece zostaje nietknięty.
          {taken ? ' Ta nazwa jest zajęta.' : ''}
        </p>
      )}
```

`ControlPanel.jsx`: w destrukturyzacji `trackProps` dopisz `newOnly = false`, w `<SavedTracks …>` dopisz `newOnly={newOnly}`.

- [x] **Step 5: `SequenceBar.jsx` — akcje lokalnej wersji** — w `StepFields` zamień ostatni blok (`{rotatable ? … : …}`) na:

```jsx
      {rotatable ? (
        <p className="panel__note">
          Obrót: + = przeciwnie do ruchu wskazówek zegara, widok z góry — albo przeciągnij pierścień na starcie kroku
          w scenie.
        </p>
      ) : (
        !st.local && st.pinned && (
          <p className="panel__note">Przypięty krok (📍) leci tam, gdzie go nagrano — bez doklejania i bez obrotu.</p>
        )
      )}
      {st.local && (
        <div className="localbox">
          <p className="localbox__txt">
            ✎ zmieniony tutaj — krok gra własną kopię Toru, tak jak leci w komorze. Tor w bibliotece bez zmian; jego
            późniejsze poprawki tu nie trafią.
          </p>
          <div className="stepfields__grp">
            <button type="button" className="btn btn--sm" onClick={step.onPin}>
              {st.pinned ? 'Odepnij' : 'Przypnij'}
            </button>
            <button type="button" className="btn btn--sm" onClick={step.onRevert}>
              Przywróć oryginał
            </button>
            <button type="button" className="btn btn--sm" onClick={step.onSaveLocal}>
              Zapisz jako nowy Tor
            </button>
            {step.repeats > 0 && (
              <button type="button" className="btn btn--sm" onClick={step.onApplyRepeats}>
                Zastosuj do powtórzeń ({step.repeats})
              </button>
            )}
          </div>
        </div>
      )}
```

- [x] **Step 6: Weryfikacja**

Run: `npm run test:front && npm run lint && npx vite build && npm run test:e2e`
Expected: PASS (studio + sequence: Figura, T1 ×2, T2).
Ręcznie (`./dev.sh`): w kroku otwartym przyciski liczby flyerów, rozstaw, opóźnienie, „Za liderem" i zapis Figury są wyłączone z notką; „Aktualizuj" Toru niedostępne; przełącznik „Tor [P#1][P#2]" w okruszku zmienia edytowanego flyera; Ctrl+Z tuż po „✎ Otwórz" wraca do widoku Sekwencji.

- [x] **Step 7: Commit**

```bash
git add src/App.jsx src/ui/SequenceBar.jsx src/ui/SavedTracks.jsx src/ui/ControlPanel.jsx e2e/sequence.spec.js
git commit -m "Otwarty krok Sekwencji: wejście i wyjście w historii, blokady, lokalna wersja, przełącznik flyera" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

### Task 9: QA na telefonie i desktopie (T4), dokumentacja

**Files:**
- Create: `e2e/qa-seed.spec.js`
- Modify: `docs/handoff.md`, `docs/superpowers/plans/2026-09-23-sekwencja-etap-a.md` (Task 7 odhaczony, odsyłacz do tego planu)

**Interfaces:**
- Consumes: `openStudio` (helpers), `makeTrack`, `makeFigure` (Task 5).
- Wymagania: T4; handoff.

- [x] **Step 1: Dane do QA** — utwórz `e2e/qa-seed.spec.js`:

```js
import { test } from '@playwright/test';
import { openStudio } from './helpers.js';
import { makeTrack, makeFigure } from './api.js';

/**
 * Dane do ręcznego QA A2 (T4). NIE sprząta — uruchamiane świadomie:
 *   QA_SEED=1 npx playwright test e2e/qa-seed.spec.js
 * Tory otwarte (start ≠ koniec), Figury 1-way i 2-way za liderem.
 */
test.skip(!process.env.QA_SEED, 'tylko na żądanie (QA_SEED=1)');

test('dane QA: otwarte Tory, Figury 1-way i 2-way za liderem', async ({ page }) => {
  await openStudio(page);
  const a = await makeTrack(page, 'QA tor A (otwarty)', [[-0.8, 1.5, 0], [0, 1.5, 0.8], [0.8, 1.5, 0]]);
  const b = await makeTrack(page, 'QA tor B (otwarty)', [[0.8, 1.6, 0.3], [0, 1.8, -0.6], [-0.8, 1.6, 0.3]]);
  await makeFigure(page, 'QA A 1-way', [a], { group: 'transition' });
  await makeFigure(page, 'QA B 1-way', [b], { group: 'snake', code: 'QA-S' });
  await makeFigure(page, 'QA A 2-way za liderem', [a, a], { group: 'snake', code: 'QA-S2', dts: [0, 0.8] });
  await makeFigure(page, 'QA B 2-way', [b, b], { group: 'transition', dts: [0, 0.8] });
});
```

Run: `QA_SEED=1 npx playwright test e2e/qa-seed.spec.js` → PASS; `npx playwright test e2e/qa-seed.spec.js` (bez zmiennej) → 1 skipped.

- [x] **Step 2: QA ręczne (T4)** — `./dev.sh`, Chrome; wynik każdego punktu (OK / błąd + opis) zapisz w handoffie:
  1. Sekwencja 2-way (QA A 2-way za liderem → QA B 2-way) przy edytorze 1-way: widok Sekwencji, klik w P#2 w scenie, „Śledź" w listwie Kamera — bez białego ekranu, kamera jedzie za P#1.
  2. Otwórz krok 2, przesuń waypoint, wróć okruszkiem → „✎" na kroku; Ctrl+Z → „✎" znika; Ctrl+Z → zmiana waypointu cofnięta w otwartym kroku; Ctrl+Z → widok Sekwencji.
  3. W otwartym kroku: brak „×" na kroku (pola kroku schowane), „×3" i „+ Dodaj Figurę" wyłączone z podpowiedzią.
  4. Dolot 1 s na kroku 2 → segment kroku 2 na osi dłuższy, brak ostrzeżenia o luce; odtwarzanie płynnie przelatuje.
  5. Telefon 400 px (DevTools, emulacja dotyku): okruszki obok hamburgera, długa nazwa z wielokropkiem; tap w krok zwija szufladę; pierścień palcem — jedno przeciągnięcie = jedno „← Cofnij"; przerwany gest (wyjście kursora poza okno) nie skleja kolejnej edycji.
  6. Zamknięcie karty z niezapisaną Sekwencją → ostrzeżenie przeglądarki; po „Zapisz Sekwencję" — brak ostrzeżenia.

- [x] **Step 3: Dokumentacja** — w `docs/handoff.md` nowy wpis na górze („Sesja 2026-09-2x: Sekwencja A2 — UI"): co zrobione (Taski 1–9), wynik QA T4, ograniczenia (`ponytail:` z Review Focus 1, `saveSequence` bez kopii awaryjnej), następny krok (wdrożenie A1+A2 po decyzji właściciela, potem B — zapis `orientation`, etap C — treść). W planie v2 odhacz Task 7 (Step 1–3) i dopisz odsyłacz do tego planu.

- [x] **Step 4: Weryfikacja końcowa**

Run: `npm run test:front && npm run lint && npm run lint:server && (cd server && .venv/bin/python manage.py test) && npx vite build && npm run test:e2e`
Expected: wszystko PASS.

- [x] **Step 5: Commit**

```bash
git add e2e/qa-seed.spec.js docs/handoff.md docs/superpowers/plans/2026-09-23-sekwencja-etap-a.md docs/superpowers/plans/2026-09-24-sekwencja-etap-a2.md
git commit -m "A2: dane do QA, wynik QA na telefonie i desktopie, handoff" -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
```

---

## Pokrycie wymagań

| Wymaganie | Gdzie | Test |
|---|---|---|
| S1 historia `{count, flyers, sequence, open}`, `liveTouched` | T2, T6, T8 | `sequenceMode.test` (wejście/wyjście, tożsamość) |
| S2 `leaveStep` przy każdym wyjściu | T2, T6 (select, nowa, otwórz, zamknij, zapis, Tor, Figura, liczba), T7 (ostrzeżenie), T8 (okruszek, ✎ innego kroku) | `sequenceMode.test`, e2e T2 |
| S3 blokady trybu kroku, zerowanie ids | T5 (`locked`), T8 | QA T4 pkt 3, krok 6 Task 8 |
| S4 `baked` po `poseOf`, `orientationAt`/`frontOf`/`clipOf` | T6 Step 6 | e2e T1 (ostrzeżenia z bake) |
| S5 operacje przez `sequenceSteps` z tym samym `frontOf` | T6 (`repeatSequence`), T7, T8 (`applyToRepeats`) | `sequenceSteps.test` |
| S6 `setFormationCount` zeruje `loadedFormationId` | T5 Step 4 | ręcznie w T5 |
| S7 niezapisana Sekwencja w `beforeunload` | T6 Step 9 | QA T4 pkt 6 |
| C1 widok Sekwencji: noop wyboru, klik w tor, `activeFlyer` przycięty, bez uchwytów | T7 | `clip.test` (`timeNearPoint`), QA T4 pkt 1 |
| C2 limit punktów linii | T3 Step 5 | build + e2e |
| C3 `dt` w odtwarzaniu, wyborze waypointu, osi Toru; jeden seek | T3 | `clock.test`, e2e T3 |
| C4 pierścień: chwyt 0,35×0,1, `onPointerCancel`, bez testu głębi, brak przy 📍/`local` | T2 (`ringRotate`), T7 | `sequenceMode.test`, QA T4 pkt 5 |
| P1 pasek: oś całości, odtwarzanie, nagłówek „krok k/n · t / T" | T2 (`segmentsOf`), T7 | e2e T1 (odtwarzanie), `sequenceMode.test` |
| P2 okruszki, telefon `left: 54px`, wielokropek | T7 | QA T4 pkt 5 |
| E1 lista, zaznaczenie za ↑↓×, klik/dwuklik, grupowanie ostrzeżeń, `shifted` jako informacja, „Przez środek" | T2, T6, T7 | `sequenceMode.test`, e2e T1 |
| E2 zapis Zapisz/Aktualizuj/Nadpisz + confirm, nazwa i dyscypliny z rekordu | T6 | e2e T1 |
| E3 kod, grupa, dyscypliny, filtry, `{n}-way`, Kopiuj, × własne, `mine` w trafieniu | T5 | e2e T3 |
| E4 „Za liderem" + ostrzeżenie | T1, T5 | `formation.test` |
| E5 pełny `saveFormation`, osobne wczytanie, settery, odświeżenie kopii Toru | T4 | e2e T3 |
| E6 409 jako baner | T2, T4 | `conflicts.test`, e2e T1 (Figura w użyciu) |
| M1 pola kroku w pasku | T7 | e2e T1 (📍 z paska) |
| M2 telefon: zaznaczenie zwija szufladę | T6 (`selectStep`) | QA T4 pkt 5 |
| M3 przełącznik flyera w okruszku + klik w scenie | T7 (`Breadcrumbs`), T8 | QA T4 |
| M4 ×3 z odbitym `local`, wyłączone po rundzie w lustrze | T1, T6 | `sequenceSteps.test` |
| M5 liczba flyerów z pierwszej Figury | T6 (`addFigureToSequence`) | e2e T1 (Sekwencja 1-way z FA) |
| T1–T4 | T5–T9 | `e2e/sequence.spec.js`, QA T4 |
