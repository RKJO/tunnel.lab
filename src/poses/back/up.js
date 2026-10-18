import { definePose } from '../schema.js';

/**
 * Back Fly Up — IBA Level 2 (Back Fly Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Back. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka jak w Belly Fly Up: więcej powierzchni to więcej oporu, a więcej
 * oporu to wolniejsze spadanie. Na plecach płytszy dish robi to samo co
 * mniejszy łuk w belly, bo w obu przypadkach wypukłość do wiatru daje biodrom
 * pozycję najniżej.
 */
export const backUp = definePose({
  id: 'back-up',
  name: 'Back Fly Up',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -1 },
    spineMid: { arch: -1 },
    spineUpper: { arch: -1 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // Ręce szerzej w bok, łokcie mniej zgięte.
    shoulder: { abduct: 95, forward: -15, twist: 75 },
    elbow: { bend: 55 },
    // Więcej powierzchni: kolana szerzej (spread 20 → 32), pudełko zostaje.
    hip: { spread: 32, extend: -85 },
    knee: { bend: 85 },
    ankle: { point: 15 },
  },

  cues: [
    'Kolana szerzej, pudełko zostaje.',
    'Ręce szeroko, łokcie otwarte.',
    'Tułów płaski.',
  ],
});
