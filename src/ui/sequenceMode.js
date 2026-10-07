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
 * Wyjście z kroku (S2): gdy choć jeden Tor ruszono, do `local` kroku idą Tory
 * WSZYSTKICH flyerów tak, jak lecą — krok zostaje przypięty, a nieruszony flyer
 * bez kopii spadłby na Tor z biblioteki bez lustra, doklejenia i obrotu (szyk by
 * się rozjechał). Nic nie ruszone — kroki te same (tożsamość, S7). Edytor wraca
 * do stanu sprzed wejścia. Krok, którego już nie ma (usunięty, cofnięty), niczego
 * nie dostaje — lokalna wersja przepada razem z nim, bez wyjątku.
 */
export function leaveStepValue(value) {
  const { open } = value;
  if (!open) return value;
  const { steps } = value.sequence;
  const next = liveTouched(value) && open.k < steps.length
    ? withLocal(steps, open.k, value.flyers.map((f) => f.clip))
    : steps;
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

/**
 * Figury, których brakuje (ostrzeżenia `missing`), bez powtórzeń — blokują zapis Sekwencji
 * (etap B, D10): serwer i tak odrzuca nieznaną Figurę, a tak instruktor widzi listę od razu.
 */
export const missingFigures = (warnings) => [
  ...new Set(warnings.filter((w) => w.kind === 'missing').map((w) => w.detail)),
];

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
    case 'missing': return `brak Figury „${row.detail}" albo inna liczba flyerów`;
    default: return row.kind;
  }
}

export const flyersLabel = (flyers) => flyers.map((i) => `P#${i + 1}`).join(', ');

/** Polska liczba mnoga: 1 krok, 2–4 kroki (bez 12–14), reszta kroków. */
export const stepsWord = (n) =>
  n === 1 ? 'krok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'kroki' : 'kroków';

/**
 * Obrót kroku z pierścienia (C4): kierunek start→koniec lidera ma wskazać punkt
 * pod kursorem. Konwencja kursu `atan2(x, z)`, + = przeciwnie do wskazówek zegara
 * z góry — ta sama co `rotateAbout` (test pilnuje zgodności).
 */
export function ringRotate(pivot, rawEnd, point) {
  const heading = (p) => (Math.atan2(p.x - pivot.x, p.z - pivot.z) * 180) / Math.PI;
  return Math.round(wrap(heading(point) - heading(rawEnd)));
}
