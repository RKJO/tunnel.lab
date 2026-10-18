import { definePose } from '../schema.js';

/**
 * Head Up Up — IBA Level 3 Static (Head Up Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w górę znaczy więcej oporu, czyli większa powierzchnia. Kolana
 * szerzej i ręce szeroko w bok. Uda zostają poziomo, bo to one niosą
 * w siadzie najwięcej powietrza.
 */
export const headUpUp = definePose({
  id: 'head-up-up',
  name: 'Head Up Up',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -3 },
    spineMid: { arch: -3 },
    spineUpper: { arch: -2 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // IBA: nadgarstki poniżej barków (abduct 85 → 70).
    shoulder: { abduct: 70, forward: 15, twist: 10 },
    elbow: { bend: 15 },
    // IBA: wnętrza nóg pod wiatr — kolana szerzej (rotate 15 → 35).
    hip: { spread: 10, extend: -85, rotate: 35 },
    knee: { bend: 90 },
    ankle: { point: -10 },
  },

  cues: [
    'Wnętrza nóg pod wiatr — kolana szerzej.',
    'Nadgarstki poniżej barków.',
    'Uda nadal równolegle do siatki.',
  ],
});
