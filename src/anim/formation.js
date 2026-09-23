import { FORMATION_COUNTS } from '../scene/formations.js';

/**
 * Grupy Figur (spec 2026-09-23). Ta sama lista co `group.enum` w
 * schema/formation.schema.json — test pilnuje zgodności.
 */
export const FIGURE_GROUPS = [
  'snake', 'vertical', 'mixer', 'transition', 'entry', 'exit', 'random', 'block', 'skill', 'free',
];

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
  };
}
