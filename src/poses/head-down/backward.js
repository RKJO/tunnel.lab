import { definePose } from '../schema.js';

/**
 * Head Down Backward — IBA Level 4 Static (Head Down Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Down.
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka odwrotna niż w Head Down Forward: nogi lekko przed sobą (płytkie
 * zgięcie w biodrach), więc wiatr bije w przód sylwetki, schodzi do przodu,
 * a ciało jedzie do tyłu. Ręce wyciągnięte przed siebie dokładają oporu
 * z przodu.
 */
export const headDownBackward = definePose({
  id: 'head-down-backward',
  name: 'Head Down Backward',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // Ręce w przód (forward 20 → 45).
    shoulder: { abduct: 80, forward: 45, twist: 60 },
    elbow: { bend: 10 },
    // Nogi lekko przed siebie (extend 0 → −12).
    hip: { spread: 45, extend: -12 },
    knee: { bend: 2 },
    ankle: { point: 30 },
  },

  cues: [
    'Nogi lekko przed siebie.',
    'Ręce w przód.',
    'Głowa lekko w tył.',
  ],
});
