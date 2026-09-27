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
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // abduct 55 -> 75: ręce szerzej.
    shoulder: { abduct: 75, forward: 20, twist: 60 },
    // 25 -> 15: dłuższa ręka.
    elbow: { bend: 15 },
    // spread 14 -> 32: nogi w szerokie „V”, więcej powierzchni.
    hip: { spread: 32, extend: 0 },
    knee: { bend: 6 },
    ankle: { point: 30 },
  },

  cues: [
    'Nogi szeroko, w literę V, kolana proste.',
    'Ręce szerzej niż w neutral.',
    'Ciało dalej w linii, nie zginaj się w biodrach.',
  ],
});
