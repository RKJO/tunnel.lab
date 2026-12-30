import { defineClip, clipDuration, emptyClip } from './clip.js';
import { wrap, headingAt } from './orientation.js';
import { COMPETITION, CHAMBER } from '../scene/dimensions.js';
import { FORMATION_COUNTS } from '../scene/formations.js';

/**
 * Sekwencja (spec 2026-09-23) = Routine FAI: Figury po kolei, z położeniem
 * każdego kroku. Player jej nie zna — `bakeSequence` skleja każdemu flyerowi
 * JEDEN zwykły Tor, więc Scene odtwarza Sekwencję tak samo jak pojedynczy Tor.
 */
export function defineSequence(sequence) {
  if (!sequence.id) throw new Error('Sekwencja wymaga pola `id`.');
  if (!FORMATION_COUNTS.includes(sequence.count)) {
    throw new Error(`Sekwencja "${sequence.id}": nieznana liczba flyerów (count) ${sequence.count}.`);
  }
  const steps = (sequence.steps ?? []).map((step, i) => {
    const where = `Sekwencja "${sequence.id}", krok ${i}`;
    if (!step.figure) throw new Error(`${where}: brak \`figure\`.`);
    if (step.lead !== undefined && !(Number.isFinite(step.lead) && step.lead >= 0)) {
      throw new Error(`${where}: \`lead\` musi być liczbą ≥ 0.`);
    }
    // Lokalna wersja wchodzi prosto do playera — zły kształt ma odrzucić rekord
    // przy wczytaniu (try/catch w listSequences), a nie wywrócić scenę.
    // `local` zostaje surowym JSON-em; defineClip tylko sprawdza.
    for (const [fi, clip] of Object.entries(step.local ?? {})) {
      if (Number(fi) >= sequence.count) throw new Error(`${where}: lokalny Tor flyera ${fi} poza count.`);
      defineClip({ id: `${sequence.id}@${i}.${fi}`, ...clip });
    }
    return normalizeStep(step);
  });
  return { label: sequence.id, ...sequence, steps };
}

/**
 * Krok z domyślnymi wartościami (spec, ustalenia 7, 10, 11): lustro, przypięcie,
 * obrót (°), dolot (s), lokalna wersja Torów (numer flyera → Tor tak, jak leci).
 * Domyślne przypięcie wg grupy Figury ustawia dopiero `addStep` — tu brak pola
 * znaczy „doklejany", żeby zmiana grupy nie przestawiała istniejących Sekwencji.
 */
export const normalizeStep = (step) => ({
  figure: step.figure,
  mirror: Boolean(step.mirror),
  pinned: Boolean(step.pinned),
  rotate: step.rotate ?? 0,
  lead: step.lead ?? 0,
  ...(step.local ? { local: step.local } : {}),
});

/** Zapis: tylko pola różne od domyślnych — krótkie JSON-y, czytelne w adminie. */
export function sequenceToJSON(sequence) {
  return {
    id: sequence.id,
    count: sequence.count,
    steps: sequence.steps.map((raw) => {
      const st = normalizeStep(raw);
      return {
        figure: st.figure,
        ...(st.mirror ? { mirror: true } : {}),
        ...(st.pinned ? { pinned: true } : {}),
        ...(st.rotate ? { rotate: st.rotate } : {}),
        ...(st.lead ? { lead: st.lead } : {}),
        ...(st.local ? { local: st.local } : {}),
      };
    }),
    ...(sequence.meta ? { meta: structuredClone(sequence.meta) } : {}),
  };
}

const DEG = 180 / Math.PI;
// Kierunek płaszczyzny Sideline w XZ (konwencja jak AUDIENCE_AT: x=cos, z=sin).
const U = { x: Math.cos(COMPETITION.startSidelineAngle), z: Math.sin(COMPETITION.startSidelineAngle) };
// Azymut w konwencji kursu: atan2(x, z) w stopniach (src/anim/orientation.js).
const azimuth = (dx, dz) => Math.atan2(dx, dz) * DEG;
const SIDELINE_AZIMUTH = azimuth(U.x, U.z);

/** Odbicie punktu względem pionowej płaszczyzny Sideline przez oś komory. */
export function mirrorPoint({ x, y, z }) {
  const d = x * U.x + z * U.z;
  return { x: 2 * d * U.x - x, y, z: 2 * d * U.z - z };
}

/**
 * Tor w lustrze: carving w lewo staje się carvingiem w prawo, start zostaje przy
 * Start Sideline (FAI A1: „right in the second Snake").
 * Kurs odbijamy przez azymut CIAŁA (kurs + przód pozy), bo lustrem jest kierunek
 * patrzenia, nie sama liczba; carving inface zostaje inface, bo płaszczyzna
 * Sideline przechodzi przez oś komory.
 * ponytail: lustrem jest tor i kurs, nie sylwetka — lewa ręka zostaje lewą.
 * Odbicie stron pozy dołożyć, gdy asymetryczna figura w lustrze zacznie razić.
 */
export function mirrorClip(clip, frontOf = () => 0) {
  return {
    ...clip,
    waypoints: clip.waypoints.map((w, i) => ({
      ...w,
      at: mirrorPoint(w.at),
      ...(Number.isFinite(w.heading)
        ? { heading: wrap(2 * SIDELINE_AZIMUTH - w.heading - 2 * frontOf(i)) }
        : {}),
    })),
  };
}

/**
 * Obrót toru wokół pionu przez `pivot` o `deg` (spec, ustalenie 11): flyer na
 * starcie kroku wskazuje, dokąd poleci tor. `+` = przeciwnie do ruchu wskazówek
 * zegara w widoku z góry (konwencja kursu). Kurs obraca się o ten sam kąt.
 */
export function rotateAbout(clip, pivot, deg) {
  if (!deg) return clip;
  const r = deg / DEG;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return {
    ...clip,
    waypoints: clip.waypoints.map((w) => {
      const dx = w.at.x - pivot.x;
      const dz = w.at.z - pivot.z;
      return {
        ...w,
        // Azymut atan2(x, z) rośnie o `deg`: x = r·sin φ, z = r·cos φ.
        at: { x: pivot.x + dx * cos + dz * sin, y: w.at.y, z: pivot.z + dz * cos - dx * sin },
        ...(Number.isFinite(w.heading) ? { heading: wrap(w.heading + deg) } : {}),
      };
    }),
  };
}

// ponytail: 5 cm — poniżej kierunek to szum; stroić razem z GAP_METERS.
const MIN_ARM = 0.05;

/**
 * Kąt `rotate`, przy którym kierunek start→koniec lidera celuje w oś komory.
 * `null`, gdy kierunku nie ma: start przy osi (każdy kierunek przechodzi przez
 * środek) albo tor wraca na start (pętla, Tor z jednym waypointem).
 */
export function throughCenter(pivot, rawEnd) {
  const ex = rawEnd.x - pivot.x;
  const ez = rawEnd.z - pivot.z;
  if (Math.hypot(ex, ez) < MIN_ARM || Math.hypot(pivot.x, pivot.z) < MIN_ARM) return null;
  return wrap(azimuth(-pivot.x, -pivot.z) - azimuth(ex, ez));
}

/**
 * Tor gotowy do sklejania: jawny kurs na pierwszym waypoincie (bez niego krok
 * dziedziczyłby kurs z poprzedniego kroku, a obrót i lustro by go pomijały)
 * i pętla rozwinięta raz — powrót na start po średnim przęśle.
 */
function prepare(raw) {
  const clip = {
    ...raw,
    waypoints: raw.waypoints.map((w, j) => (j === 0 ? { ...w, heading: headingAt(raw, 0) } : w)),
  };
  if (!clip.closed) return clip;
  const first = clip.waypoints[0];
  return { ...clip, closed: false, waypoints: [...clip.waypoints, { ...first, t: first.t + clipDuration(clip) }] };
}

const shift = (clip, d) => ({
  ...clip,
  waypoints: clip.waypoints.map((w) => ({ ...w, at: { x: w.at.x + d.x, y: w.at.y + d.y, z: w.at.z + d.z } })),
});

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const toward = (from, to) => ({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });

export function figureDuration(figure, clipOf) {
  return Math.max(
    0,
    ...figure.flyers.map((slot) => {
      const clip = clipOf(slot.clipId);
      return clip ? (slot.dt ?? 0) + clipDuration(clip) : 0;
    })
  );
}

/** Orientacja wejścia i wyjścia Figury — po Torze lidera. */
export function figureOrientation(figure, clipOf, orientationAt) {
  const clip = clipOf(figure.flyers[0]?.clipId);
  if (!clip) return { entry: null, exit: null };
  return { entry: orientationAt(clip, 0), exit: orientationAt(clip, clip.closed ? 0 : clip.waypoints.length - 1) };
}

// ponytail: progi ręczne; stroić na pierwszych nagranych Figurach (spec).
export const GAP_METERS = 0.3;
const EPS = 1e-3;

/**
 * Tory kroku we współrzędnych komory (offset wliczony). Kolejność ze specu,
 * ustalenie 11: `local` przypięty gra jak zapisano, odpięty dokleja się bez
 * obrotu; inaczej lustro → doklejenie → obrót wokół startu.
 * Zwraca też `placement` dla edytora („Przez środek", pierścień) i przesunięcie.
 */
function placeStep(step, figure, sources, prevLeaderEnd, frontOf) {
  const offsetOf = (i) => ({ x: figure.flyers[i].offset.x, y: 0, z: figure.flyers[i].offset.z });

  if (step.local) {
    let clips = sources.map((src, i) =>
      step.local[i]
        ? prepare(defineClip({ id: `${step.figure}@${i}`, meta: src.meta, ...step.local[i] }))
        : shift(prepare(src), offsetOf(i))
    );
    if (step.pinned || !prevLeaderEnd) return { clips, placement: null, moved: 0 };
    const d = toward(clips[0].waypoints[0].at, prevLeaderEnd);
    clips = clips.map((c) => shift(c, d));
    return { clips, placement: null, moved: Math.hypot(d.x, d.y, d.z) };
  }

  let clips = sources.map((src, i) => {
    let clip = prepare(src);
    let off = offsetOf(i);
    if (step.mirror) {
      clip = mirrorClip(clip, (idx) => frontOf(src, idx % src.waypoints.length));
      off = mirrorPoint(off);
    }
    return shift(clip, off);
  });
  if (step.pinned) return { clips, placement: null, moved: 0 };

  // Doklejenie: start lidera → koniec lidera z poprzedniego kroku (szyk zachowany).
  const d = prevLeaderEnd ? toward(clips[0].waypoints[0].at, prevLeaderEnd) : { x: 0, y: 0, z: 0 };
  clips = clips.map((c) => shift(c, d));
  const pivot = clips[0].waypoints[0].at;
  const rawEnd = clips[0].waypoints.at(-1).at;
  clips = clips.map((c) => rotateAbout(c, pivot, step.rotate));
  return { clips, placement: { pivot, rawEnd }, moved: Math.hypot(d.x, d.y, d.z) };
}

/**
 * Sekwencja → jeden Tor na flyera + ostrzeżenia.
 *
 * `clipOf` ma oddawać Tory z wypalonym kursem (`bakeOrientation`, jak przy
 * wczytaniu Figury) — reguł inface/outface/tangent sklejany tor już nie odtwarza.
 *
 * Warning = { kind: 'missing'|'gap'|'orientation'|'late'|'idle'|'shifted'|'outside',
 *             step, flyer?, at (s), detail? }. `shifted` to informacja, nie błąd.
 */
export function bakeSequence({ count, steps }, { figureOf, clipOf, orientationAt = () => null, frontOf = () => 0 }) {
  const tracks = Array.from({ length: count }, () => []);
  const ends = Array(count).fill(null);
  const exits = Array(count).fill(null);
  const warnings = [];
  const starts = [];
  const placements = [];
  const stepClips = [];
  let leaderStart = 0;

  steps.map(normalizeStep).forEach((step, k) => {
    // Start liczony PRZED sprawdzeniem Figury: brakujący krok wskazuje swoje miejsce.
    if (k > 0 && ends[0] !== null) leaderStart = ends[0] + step.lead;
    starts.push(leaderStart);

    const figure = figureOf(step.figure);
    const sources = figure?.flyers.map((slot) => clipOf(slot.clipId));
    if (!figure || figure.count !== count || sources.some((c) => !c)) {
      placements.push(null);
      stepClips.push(null);
      warnings.push({ kind: 'missing', step: k, at: leaderStart, detail: step.figure });
      return;
    }

    const prevLeaderEnd = tracks[0].at(-1)?.at ?? null;
    const { clips, placement, moved } = placeStep(step, figure, sources, prevLeaderEnd, frontOf);
    placements.push(placement);
    stepClips.push(clips);
    if (moved > GAP_METERS) warnings.push({ kind: 'shifted', step: k, at: leaderStart, detail: moved });

    clips.forEach((clip, i) => {
      const want = leaderStart + (figure.flyers[i].dt ?? 0);
      let begin = want;
      const end = ends[i];
      if (end !== null && end > want + EPS) {
        warnings.push({ kind: 'late', step: k, flyer: i, at: want, detail: end - want });
        begin = end;
      } else if (end !== null && end < want - EPS && step.lead === 0) {
        // Przestój: przęsło od końca poprzedniego kroku do startu tego stoi w miejscu,
        // jeśli nie ma luki (strażnik w positionAt) — bez dodatkowego waypointu.
        warnings.push({ kind: 'idle', step: k, flyer: i, at: end, detail: want - end });
      }

      // Orientacja per flyer; nieznana przerywa sprawdzanie, zamiast nieść starą.
      const entry = orientationAt(clip, 0);
      if (exits[i] && entry && entry !== exits[i]) {
        warnings.push({ kind: 'orientation', step: k, flyer: i, at: begin, detail: `${exits[i]} → ${entry}` });
      }
      exits[i] = orientationAt(clip, clip.waypoints.length - 1);

      const t0 = clip.waypoints[0].t;
      // Sklejony Tor miesza kroki z filmu i ułożone ręcznie, więc pochodzenie idzie z waypointem (`sampleClip`).
      const film = clip.meta?.source ? { film: true } : null;
      const moved = clip.waypoints.map((w) => ({ ...w, ...film, t: begin + (w.t - t0), at: { ...w.at } }));

      // Ściana (nie FLIGHT_LIMIT — ta jest zachowawcza) albo siatka.
      const out = moved.find((w) => Math.hypot(w.at.x, w.at.z) > CHAMBER.radius || w.at.y < 0);
      if (out) {
        const wall = Math.hypot(out.at.x, out.at.z) - CHAMBER.radius;
        warnings.push({
          kind: 'outside', step: k, flyer: i, at: out.t,
          detail: out.at.y < 0 ? -out.at.y : wall, where: out.at.y < 0 ? 'net' : 'wall',
        });
      }

      const track = tracks[i];
      const last = track.at(-1);
      if (last) {
        const gap = dist(moved[0].at, last.at);
        if (gap > GAP_METERS && step.lead === 0) {
          warnings.push({ kind: 'gap', step: k, flyer: i, at: moved[0].t, detail: gap });
        }
        if (moved[0].t - last.t < EPS) {
          if (gap <= GAP_METERS) {
            // Styk: nowy krok przejmuje punkt wspólny (jego poza i kurs wygrywają).
            track.pop();
          } else {
            // Luka: koniec poprzedniego kroku zostaje jak nagrany, nowy startuje
            // chwilę później — widoczny skok + ostrzeżenie `gap`.
            const nudge = last.t + EPS - moved[0].t;
            moved.forEach((w) => {
              w.t += nudge;
            });
          }
        }
      }
      track.push(...moved);
      ends[i] = moved.at(-1).t;
    });
  });

  const flyers = tracks.map((waypoints, i) => ({
    clip: waypoints.length
      ? defineClip({ id: `sekwencja-${i}`, closed: false, facing: 'fixed', waypoints })
      : emptyClip(),
    offset: { x: 0, z: 0 },
  }));
  const duration = Math.max(0, ...ends.filter((e) => e !== null));
  return { flyers, starts, placements, stepClips, duration, warnings };
}
