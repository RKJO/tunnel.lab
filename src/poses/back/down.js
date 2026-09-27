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
    // -2-2-2=-6 -> -4-4-3=-11: głębszy dish, biodra niżej.
    spineLower: { arch: -4 },
    spineMid: { arch: -4 },
    spineUpper: { arch: -3 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // abduct 80 -> 75: ramiona bliżej ciała.
    shoulder: { abduct: 75, forward: 15, twist: 75 },
    // 90 -> 105: krótsza ręka, dłonie bliżej głowy.
    elbow: { bend: 105 },
    // spread 20 -> 12: kolana bliżej siebie.
    hip: { spread: 12, extend: -8 },
    knee: { bend: 45 },
    ankle: { point: 15 },
  },

  cues: [
    'Głębszy dish — biodra niżej, do wiatru.',
    'Ręce i kolana bliżej ciała niż w neutral.',
    'Nie prostuj nóg — kolana pracują jak w neutral.',
  ],
});
