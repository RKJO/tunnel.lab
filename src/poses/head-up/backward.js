import { definePose } from '../schema.js';

/**
 * Head Up Backward — IBA Level 3 Static (Head Up Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka odwrotna niż w Head Up Forward: kolana wyżej niż biodra, więc spód ud
 * patrzy w dół i do przodu, a stopy wysunięte przed kolana dokładają oporu
 * z przodu. Powietrze schodzi do przodu, ciało jedzie do tyłu. Ręce wyciągnięte
 * przed siebie pracują w tę samą stronę.
 */
export const headUpBackward = definePose({
  id: 'head-up-backward',
  name: 'Head Up Backward',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    // IBA: klatka pod wiatr — tułów lekko w przód.
    spineLower: { arch: -1 },
    spineMid: { arch: -1 },
    spineUpper: { arch: -1 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    shoulder: { abduct: 85, forward: 30, twist: 10 },
    elbow: { bend: 15 },
    hip: { spread: 10, extend: -95, rotate: 15 },
    knee: { bend: 65 },
    ankle: { point: -10 },
  },

  cues: [
    'Klatka pod wiatr.',
    'Pięty doprecyzowują ruch.',
    'Ręce w linii barków.',
  ],
});
