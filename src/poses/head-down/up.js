import { definePose } from '../schema.js';

/**
 * Head Down Up — IBA Level 4 Static (Head Down Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Down.
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w górę znaczy więcej oporu. W head-down sylwetka jest wąska, więc
 * największą różnicę robi rozstaw nóg (szerokie „V”) i rąk.
 */
export const headDownUp = definePose({
  id: 'head-down-up',
  name: 'Head Down Up',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // IBA: ręce w bok, nie wyżej niż barki.
    shoulder: { abduct: 90, forward: 20, twist: 60 },
    elbow: { bend: 15 },
    // IBA: szerzej nogi → wznoszenie (spread 45 → 60).
    hip: { spread: 60, extend: 0 },
    knee: { bend: 2 },
    ankle: { point: 30 },
  },

  cues: [
    'Nogi jeszcze szerzej.',
    'Ręce w bok, nie wyżej niż barki.',
    'Tułów prosty.',
  ],
});
