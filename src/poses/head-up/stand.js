import { definePose } from '../schema.js';

/**
 * Stand — stanie na powietrzu w orientacji head-up.
 *
 * SZKIC do poprawki przez właściciela. Kąty są wartościami startowymi
 * do poprawienia suwakami, nie pomiarem.
 *
 * Nie ma jej jako osobnej umiejętności w IBA Level 1. Dopisana, bo to naturalna
 * skrajność head-up: nogi prawie proste pod sobą, więc powierzchnia jest
 * najmniejsza, a prędkość największa. Wiatr bierze głównie na podeszwy.
 * Wyprowadzona z Neutral Head Up (sit).
 */
export const headUpStand = definePose({
  id: 'head-up-stand',
  name: 'Stand',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // -8 -> 0: tułów prosto, bo nie ma siadu.
    spineLower: { arch: 0 },
    spineMid: { arch: 0 },
    spineUpper: { arch: 0 },
    head: { pitch: 0 },
    clavicle: { lift: 4 },
    // abduct 60 -> 75: ręce szerzej, bo przy małej powierzchni nóg to one
    // trzymają równowagę.
    shoulder: { abduct: 75, forward: 30, twist: 10 },
    elbow: { bend: 30 },
    // extend -85 -> -10: nogi pod sobą, a nie przed sobą. rotate 35 -> 10:
    // przy pionowym udzie rozstaw daje `spread`, więc rotate zostaje mały.
    hip: { spread: 12, extend: -10, rotate: 10 },
    // 90 -> 15: kolana miękkie, nie zablokowane.
    knee: { bend: 15 },
    // -10 -> 0: stopy płasko, podeszwy do wiatru.
    ankle: { point: 0 },
  },

  cues: [
    'Stoisz na powietrzu, nogi prawie proste, stopy płasko pod sobą.',
    'Kolana miękkie, nie zablokowane.',
    'Ręce szeroko, bo przy małej powierzchni to one trzymają równowagę.',
  ],
});
