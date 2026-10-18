import { definePose } from '../schema.js';

/**
 * Back Fly Down — IBA Level 2 (Back Fly Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Back. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka jak w Belly Fly Down: mniej oporu, czyli szybciej w dół. Głębszy dish
 * wypycha biodra dalej w strugę (odpowiednik mocniejszego łuku w belly),
 * a ręce i kolana bliżej ciała zmniejszają powierzchnię.
 */
export const backDown = definePose({
  id: 'back-down',
  name: 'Back Fly Down',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -4 },
    spineMid: { arch: -4 },
    spineUpper: { arch: -3 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // Ręce bliżej tułowia, łokcie mocniej zgięte.
    shoulder: { abduct: 65, forward: -15, twist: 75 },
    elbow: { bend: 110 },
    // Mniej powierzchni: kolana węższe (spread 20 → 10), pudełko zostaje.
    hip: { spread: 10, extend: -85 },
    knee: { bend: 95 },
    ankle: { point: 15 },
  },

  cues: [
    'Kolana węższe, pudełko zostaje.',
    'Łokcie bliżej tułowia.',
    'Tułów płaski.',
  ],
});
