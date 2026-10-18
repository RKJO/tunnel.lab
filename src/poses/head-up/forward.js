import { definePose } from '../schema.js';

/**
 * Head Up Forward — IBA Level 3 Static (Head Up Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w siadzie główną powierzchnią są uda i pośladki. Kolana opuszczone
 * poniżej bioder robią z ud skośną płytę, której spód patrzy w dół i do tyłu,
 * więc powietrze schodzi do tyłu, a ciało jedzie do przodu. Tułów lekko
 * pochylony i ręce cofnięte dokładają do tego samego nachylenia.
 */
export const headUpForward = definePose({
  id: 'head-up-forward',
  name: 'Head Up Forward',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    // IBA: plecy pod wiatr — tułów lekko w tył.
    spineLower: { arch: -5 },
    spineMid: { arch: -5 },
    spineUpper: { arch: -4 },
    head: { pitch: 11 },
    clavicle: { lift: 4 },
    shoulder: { abduct: 85, forward: 0, twist: 10 },
    elbow: { bend: 30 },
    hip: { spread: 10, extend: -70, rotate: 15 },
    knee: { bend: 105 },
    ankle: { point: -10 },
  },

  cues: [
    'Plecy pod wiatr.',
    'Pięty doprecyzowują ruch.',
    'Ręce w linii barków.',
  ],
});
