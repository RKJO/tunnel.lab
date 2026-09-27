import { definePose } from '../schema.js';

/**
 * Head Up Backward — IBA Level 3 Static (Head Up Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka odwrotna niż w Head Up Forward: kolana wyżej niż biodra, więc spód ud
 * patrzy w dół i do przodu, a stopy wysunięte przed kolana dokładają oporu
 * z przodu. Powietrze schodzi do przodu, ciało jedzie do tyłu. Ręce wyciągnięte
 * przed siebie pracują w tę samą stronę.
 */
export const headUpBackward = definePose({
  id: 'head-up-backward',
  name: 'Head Up Backward',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // -8 -> -3: tułów bardziej wyprostowany, lekko odchylony od kierunku ruchu.
    spineLower: { arch: -1 },
    spineMid: { arch: -1 },
    spineUpper: { arch: -1 },
    head: { pitch: 5 },
    clavicle: { lift: 4 },
    // forward 35 -> 50: ręce przed sobą. Przy 55 chwyt ramienia w edytorze
    // (IK, verify-poses) gubił część celów, a 5 st. różnicy tego nie zmienia.
    shoulder: { abduct: 60, forward: 50, twist: 10 },
    // 30 -> 15: łokcie prawie proste, dłuższa dźwignia z przodu.
    elbow: { bend: 15 },
    // extend -85 -> -95: kolana lekko ponad biodrami.
    hip: { spread: 10, extend: -95, rotate: 35 },
    // 90 -> 65: stopy wysunięte przed kolana.
    knee: { bend: 65 },
    ankle: { point: -10 },
  },

  cues: [
    'Stopy wysunięte przed kolana.',
    'Kolana lekko w górę, tułów prosto albo odrobinę do tyłu.',
    'Ręce przed sobą, łokcie prawie proste.',
  ],
});
