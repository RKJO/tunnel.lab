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
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: -2 },
    spineMid: { arch: -2 },
    spineUpper: { arch: -2 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // IBA: łokcie przy bokach (abduct 80 → 45).
    shoulder: { abduct: 45, forward: -15, twist: 75 },
    elbow: { bend: 90 },
    // IBA: nogi wyprostowane, golenie prostopadle do strugi, stopy nisko (z pudełka −85/90 → −35/35: uda nisko, golenie poziomo).
    hip: { spread: 20, extend: -35 },
    knee: { bend: 35 },
    ankle: { point: 30 },
  },

  cues: [
    'Wyprostuj nogi — golenie prostopadle do strugi, stopy nisko.',
    'Łokcie przy bokach.',
    'Tułów płaski, wzrok w górę tunelu.',
  ],
});
