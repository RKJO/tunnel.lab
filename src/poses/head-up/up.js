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
    spineLower: { arch: -3 },
    spineMid: { arch: -3 },
    spineUpper: { arch: -2 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // abduct 60 -> 80: ręce szeroko w bok.
    shoulder: { abduct: 80, forward: 35, twist: 10 },
    // 30 -> 15: dłuższa ręka, większa powierzchnia.
    elbow: { bend: 15 },
    // rotate 35 -> 50: kolana szerzej. Przy udach wyprowadzonych w przód
    // rozstaw kolan daje `rotate`, a nie `spread` (patrz sit/neutral.js).
    hip: { spread: 10, extend: -85, rotate: 50 },
    knee: { bend: 90 },
    ankle: { point: -10 },
  },

  cues: [
    'Kolana szerzej, uda nadal równolegle do siatki.',
    'Ręce szeroko w bok, łokcie prawie proste.',
    'Tułów prosto, nie kul się.',
  ],
});
