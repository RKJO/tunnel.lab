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
    spineLower: { arch: -3 },
    spineMid: { arch: -3 },
    spineUpper: { arch: -2 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // abduct 60 -> 40: ramiona bliżej ciała.
    shoulder: { abduct: 40, forward: 35, twist: 10 },
    // 30 -> 40: dłonie bliżej, krótsza ręka.
    elbow: { bend: 40 },
    // extend -85 -> -65: uda skośnie w dół, mniej powierzchni do wiatru.
    // rotate 35 -> 20: kolana bliżej siebie.
    hip: { spread: 10, extend: -65, rotate: 20 },
    knee: { bend: 90 },
    ankle: { point: -10 },
  },

  cues: [
    'Siedzisz wyżej, uda lekko w dół.',
    'Kolana bliżej siebie niż w neutral.',
    'Ręce bliżej ciała, dłonie w polu widzenia.',
  ],
});
