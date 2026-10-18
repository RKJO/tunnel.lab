import { definePose } from '../schema.js';

/**
 * Head Up Down — IBA Level 3 Static (Head Up Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w dół znaczy mniej oporu. Uda opuszczone skośnie w dół („siedzisz
 * wyżej”) mniej niosą, a kolana i ręce bliżej ciała zmniejszają powierzchnię.
 */
export const headUpDown = definePose({
  id: 'head-up-down',
  name: 'Head Up Down',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -3 },
    spineMid: { arch: -3 },
    spineUpper: { arch: -2 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // IBA: ręce nad barki (abduct 85 → 100) — nie wyżej, bo traci się stabilność.
    shoulder: { abduct: 100, forward: 15, twist: 10 },
    elbow: { bend: 30 },
    // IBA: nogi węższe (rotate 15 → 5), biodra lekko otwarte.
    hip: { spread: 10, extend: -70, rotate: 5 },
    knee: { bend: 90 },
    ankle: { point: -10 },
  },

  cues: [
    'Ręce nad linię barków, ale nie wysoko.',
    'Nogi węższe.',
    'Kolana nadal niżej niż biodra.',
  ],
});
