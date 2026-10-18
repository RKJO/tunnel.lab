import { definePose } from '../schema.js';

/**
 * Back Backward — IBA Level 2 (Back Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Back. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Ruch w stronę stóp. Ręce wyciągnięte za głowę dają opór przy głowie, kolana
 * podciągnięte do klatki zabierają go nogom. Głowa idzie w górę, ciało odpycha
 * powietrze w stronę głowy i jedzie w stronę stóp.
 */
export const backBackward = definePose({
  id: 'back-backward',
  name: 'Back Backward',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -2 },
    spineMid: { arch: -2 },
    spineUpper: { arch: -2 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // IBA: ręce lekko nad głowę (abduct 80 → 115).
    shoulder: { abduct: 115, forward: -5, twist: 75 },
    elbow: { bend: 50 },
    hip: { spread: 20, extend: -90 },
    // IBA: pięty do pośladków (kolano 90 → 130), uda zostają ~90° do tułowia.
    knee: { bend: 130 },
    ankle: { point: 15 },
  },

  cues: [
    'Pięty do pośladków.',
    'Ręce lekko nad głowę.',
    'Tułów płaski, nie siadaj.',
  ],
});
