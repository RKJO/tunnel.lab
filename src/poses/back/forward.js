import { definePose } from '../schema.js';

/**
 * Back Forward — IBA Level 2 (Back Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Back. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * „Forward” na plecach to ruch w stronę głowy, tak jak w belly. Ta sama fizyka:
 * proste nogi mają więcej oporu i unoszą się, głowa opada, pochylone ciało
 * odpycha powietrze w stronę stóp i jedzie w stronę głowy. Ręce zsunięte ku
 * biodrom zabierają opór przy głowie.
 */
export const backForward = definePose({
  id: 'back-forward',
  name: 'Back Forward',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    spineLower: { arch: -2 },
    spineMid: { arch: -2 },
    spineUpper: { arch: -2 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // abduct 80 -> 60: ramiona zsunięte w stronę bioder. Na plecach, tak jak
    // w belly, kierunek głowa-stopy daje abduct, bo forward kieruje ramię
    // w stronę brzucha, czyli tutaj w sufit.
    shoulder: { abduct: 60, forward: 15, twist: 75 },
    elbow: { bend: 90 },
    hip: { spread: 20, extend: -8 },
    // 45 -> 10: nogi wyprostowane, bo to one pchają w stronę głowy.
    knee: { bend: 10 },
    // 15 -> 30: palce wyciągnięte, stopa przedłuża linię nogi.
    ankle: { point: 30 },
  },

  cues: [
    'Wyprostuj nogi — pchasz się w stronę głowy.',
    'Ręce zsunięte w stronę bioder.',
    'Dish zostaje, biodra najniżej.',
  ],
});
