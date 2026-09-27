import { definePose } from '../schema.js';

/**
 * Head Down Forward — IBA Level 4 Static (Head Down Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Down.
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: nogi odchylone lekko do tyłu (za plecy) robią z całej sylwetki skośną
 * płytę. Wiatr bije w plecy, schodzi do tyłu, a ciało jedzie do przodu,
 * w stronę twarzy. Ręce cofnięte zabierają opór z przodu.
 */
export const headDownForward = definePose({
  id: 'head-down-forward',
  name: 'Head Down Forward',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // forward 20 -> 0: ręce cofnięte do linii barków. Dłonie nadal w polu
    // widzenia (verify-poses).
    shoulder: { abduct: 55, forward: 0, twist: 60 },
    elbow: { bend: 25 },
    // extend 0 -> 10: nogi lekko za plecami. Kolana zostają proste.
    hip: { spread: 14, extend: 10 },
    knee: { bend: 6 },
    ankle: { point: 30 },
  },

  cues: [
    'Nogi lekko za plecy, proste w kolanach.',
    'Ręce cofnięte do linii barków.',
    'Patrzysz w horyzont, nie pod siebie.',
  ],
});
