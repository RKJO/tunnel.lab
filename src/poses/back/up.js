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
    // -2-2-2=-6 -> -1-1-1=-3: płytszy dish, płaskie plecy. Nie do zera:
    // biodra muszą zostać najniżej (verify-poses).
    spineLower: { arch: -1 },
    spineMid: { arch: -1 },
    spineUpper: { arch: -1 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // abduct 80 -> 85: ramiona szerzej.
    shoulder: { abduct: 85, forward: 15, twist: 75 },
    // 90 -> 55: dłuższa ręka, większa powierzchnia.
    elbow: { bend: 55 },
    // spread 20 -> 32: nogi szerzej.
    hip: { spread: 32, extend: -8 },
    // 45 -> 20: nogi dłuższe. Nie do końca proste, bo to już Back Forward.
    knee: { bend: 20 },
    ankle: { point: 15 },
  },

  cues: [
    'Płytszy dish — plecy płasko na wietrze.',
    'Ręce i nogi wyciągnięte, szerzej niż w neutral.',
    'Broda lekko do klatki.',
  ],
});
