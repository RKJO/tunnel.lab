import { FORMATION_COUNTS } from '../scene/formations.js';

/**
 * Grupy Figur (spec 2026-09-23). Ta sama lista co `group.enum` w
 * schema/formation.schema.json — test pilnuje zgodności.
 */
export const FIGURE_GROUPS = [
  'snake', 'vertical', 'mixer', 'transition', 'entry', 'exit', 'random', 'block', 'skill', 'free',
];

/** Nazwy grup w UI (Figury) — klucze te same co `FIGURE_GROUPS`, test pilnuje. */
export const FIGURE_GROUP_LABELS = {
  snake: 'Snake', vertical: 'Vertical', mixer: 'Mixer', transition: 'Przejście', entry: 'Wejście',
  exit: 'Wyjście', random: 'Random', block: 'Block', skill: 'Skill', free: 'Dowolna',
};

/**
 * Formacja (w UI: Figura) jako dane: kilku flyerów naraz, każdy na WŁASNYM zapisanym torze
 * (`clipId`), z przesunięciem względem siebie w komorze (`offset`).
 *
 * Sprawdza kształt przed wysyłką — tak samo jak `defineClip` — żeby literówka
 * nie poleciała na serwer jako ciche 400.
 */
export function defineFormation(formation) {
  if (!formation.id) throw new Error('Formacja wymaga pola `id`.');
  if (!FORMATION_COUNTS.includes(formation.count)) {
    throw new Error(`Formacja "${formation.id}": nieznana liczba flyerów ${formation.count}.`);
  }

  const flyers = formation.flyers;
  if (!Array.isArray(flyers) || flyers.length !== formation.count) {
    throw new Error(
      `Formacja "${formation.id}": \`flyers\` musi mieć dokładnie ${formation.count} wpisów.`
    );
  }
  for (const [i, slot] of flyers.entries()) {
    if (!slot.clipId) {
      throw new Error(`Formacja "${formation.id}", flyer ${i}: brak \`clipId\`.`);
    }
    for (const axis of ['x', 'z']) {
      if (!Number.isFinite(slot.offset?.[axis])) {
        throw new Error(`Formacja "${formation.id}", flyer ${i}: \`offset.${axis}\` musi być liczbą.`);
      }
    }
    // `dt`: start flyera względem startu Figury — lot za liderem (spec, ustalenie 12).
    if (slot.dt !== undefined && !(Number.isFinite(slot.dt) && slot.dt >= 0)) {
      throw new Error(`Formacja "${formation.id}", flyer ${i}: \`dt\` musi być liczbą ≥ 0.`);
    }
  }

  const group = formation.group ?? 'free';
  if (!FIGURE_GROUPS.includes(group)) {
    throw new Error(`Formacja "${formation.id}": nieznana grupa "${group}".`);
  }

  return {
    label: formation.id,
    code: '',
    ...formation,
    group,
    flyers: flyers.map((slot) => ({ ...slot, dt: slot.dt ?? 0 })),
  };
}

/** Formacja jako czysty obiekt do zapisu. */
export function formationToJSON(formation) {
  return {
    id: formation.id,
    count: formation.count,
    group: formation.group ?? 'free',
    ...(formation.code ? { code: formation.code } : {}),
    flyers: formation.flyers.map((f) => ({ clipId: f.clipId, offset: { ...f.offset }, dt: f.dt ?? 0 })),
    ...(formation.meta ? { meta: structuredClone(formation.meta) } : {}),
  };
}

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
