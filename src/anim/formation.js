import { FORMATION_COUNTS } from '../scene/formations.js';

/**
 * Formacja jako dane: kilku flyerów naraz, każdy na WŁASNYM zapisanym torze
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
  }

  return {
    label: formation.id,
    ...formation,
  };
}

/** Formacja jako czysty obiekt do zapisu. */
export function formationToJSON(formation) {
  return {
    id: formation.id,
    count: formation.count,
    flyers: formation.flyers.map((f) => ({ clipId: f.clipId, offset: { ...f.offset } })),
  };
}
