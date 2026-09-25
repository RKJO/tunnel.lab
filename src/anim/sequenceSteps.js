import { defineClip, clipToJSON } from './clip.js';
import { normalizeStep, mirrorClip } from './sequence.js';

/**
 * Czyste operacje na krokach Sekwencji. Edytor je woła, historia undo trzyma
 * wynik — logika jest tutaj, żeby dało się ją sprawdzić `node --test`, a nie
 * tylko klikając po App.jsx.
 */

// Figury liczone od linii komory (FAI Annex A1–A3): dodawane „jak nagrane" (📍).
// 0,3 m doklejenia decyduje, czy ciało przecina linię. Wejście nie potrzebuje —
// pierwszy krok i tak nie jest przesuwany.
const LINE_BOUND = new Set(['snake', 'vertical', 'mixer', 'exit']);

export const addStep = (steps, figure, group = 'free') => [
  ...steps,
  normalizeStep({ figure, pinned: LINE_BOUND.has(group) }),
];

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

export const removeStep = (steps, k) => steps.filter((_, i) => i !== k);

export const toggleMirror = (steps, k) => steps.map((st, i) => (i === k ? { ...st, mirror: !st.mirror } : st));

export function moveStep(steps, k, dir) {
  const j = k + dir;
  if (j < 0 || j >= steps.length) return steps;
  const next = [...steps];
  [next[k], next[j]] = [next[j], next[k]];
  return next;
}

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

/** „Przywróć oryginał": bez lokalnej wersji i bez przypięcia z ręki. */
export function revertStep(steps, k) {
  return steps.map((st, i) => {
    if (i !== k) return st;
    const { local: _local, ...rest } = st;
    return { ...rest, pinned: false };
  });
}

/** Tor jako lokalna wersja kroku: kształt Toru bez `id`/`label` (spec, Sequence). */
export function localJSON(clip) {
  const { id: _id, label: _label, ...json } = clipToJSON(clip);
  return json;
}

/**
 * Lokalna wersja kroku z Torów edytora — przypięta, bo miejsce ustaliła ręka.
 * Wyjście z kroku podaje Tory WSZYSTKICH flyerów (`leaveStepValue`): przypięty
 * krok gra `local` jak zapisano, a flyer bez kopii leciałby Torem z biblioteki
 * bez lustra, doklejenia i obrotu. `clips[i] === null` = bez kopii dla flyera i
 * (wcześniejsza zostaje).
 */
export function withLocal(steps, k, clips) {
  const fresh = Object.fromEntries(clips.flatMap((c, i) => (c ? [[i, localJSON(c)]] : [])));
  if (Object.keys(fresh).length === 0) return steps;
  return steps.map((st, i) => (i === k ? { ...st, pinned: true, local: { ...st.local, ...fresh } } : st));
}

/**
 * „Zastosuj do powtórzeń" (spec, ustalenie 10): lokalna wersja kroku k trafia do
 * każdego kroku z tą samą Figurą; do kroku o innym `mirror` — odbita. Kopie są
 * doklejane (`pinned: false`), żeby trafiły tam, gdzie leci ich krok, a nie
 * w miejsce kroku k.
 */
export function applyToRepeats(steps, k, frontOf = () => 0) {
  const src = steps[k];
  if (!src?.local) return steps;
  return steps.map((st, i) => {
    if (i === k || st.figure !== src.figure) return st;
    const flip = Boolean(st.mirror) !== Boolean(src.mirror);
    const local = flip ? mirrorLocal(src.local, st.figure, frontOf) : src.local;
    return { ...st, local, pinned: false };
  });
}
