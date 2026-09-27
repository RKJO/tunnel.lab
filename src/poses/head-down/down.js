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
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // abduct 55 -> 35: ręce bliżej ciała.
    shoulder: { abduct: 35, forward: 20, twist: 60 },
    elbow: { bend: 25 },
    // spread 14 -> 4: nogi prawie razem, mniej powierzchni.
    hip: { spread: 4, extend: 0 },
    knee: { bend: 6 },
    // 30 -> 40: palce mocniej wyciągnięte, sylwetka dłuższa i węższa.
    ankle: { point: 40 },
  },

  cues: [
    'Nogi razem, palce wyciągnięte.',
    'Ręce bliżej ciała niż w neutral.',
    'Ciało w jednej linii, jak strzała.',
  ],
});
