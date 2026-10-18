import { definePose } from '../schema.js';

/**
 * Head Down Down — IBA Level 4 Static (Head Down Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Down.
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w dół znaczy mniej oporu. Nogi razem, ręce przy ciele i wyciągnięte
 * palce robią z sylwetki wąską „strzałę”.
 */
export const headDownDown = definePose({
  id: 'head-down-down',
  name: 'Head Down Down',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // Mniej powierzchni: ręce bliżej (abduct 80 → 55).
    shoulder: { abduct: 55, forward: 20, twist: 60 },
    elbow: { bend: 25 },
    // Nogi węższe (spread 45 → 15).
    hip: { spread: 15, extend: 0 },
    knee: { bend: 2 },
    ankle: { point: 40 },
  },

  cues: [
    'Nogi węższe, palce wyciągnięte.',
    'Ręce bliżej tułowia.',
    'Tułów prosty.',
  ],
});
