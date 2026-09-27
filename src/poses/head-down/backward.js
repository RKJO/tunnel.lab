import { definePose } from '../schema.js';

/**
 * Head Down Backward — IBA Level 4 Static (Head Down Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Down.
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka odwrotna niż w Head Down Forward: nogi lekko przed sobą (płytkie
 * zgięcie w biodrach), więc wiatr bije w przód sylwetki, schodzi do przodu,
 * a ciało jedzie do tyłu. Ręce wyciągnięte przed siebie dokładają oporu
 * z przodu.
 */
export const headDownBackward = definePose({
  id: 'head-down-backward',
  name: 'Head Down Backward',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // forward 20 -> 45: ręce przed sobą.
    shoulder: { abduct: 55, forward: 45, twist: 60 },
    // 25 -> 10: łokcie prawie proste, dłuższa dźwignia z przodu.
    elbow: { bend: 10 },
    // extend 0 -> -10: nogi lekko przed sobą. Kolana zostają proste.
    hip: { spread: 14, extend: -10 },
    knee: { bend: 6 },
    ankle: { point: 30 },
  },

  cues: [
    'Nogi lekko przed siebie: płytkie zgięcie w biodrach, kolana proste.',
    'Ręce wyciągnięte przed siebie.',
    'Patrzysz w horyzont.',
  ],
});
