import { definePose } from '../schema.js';

/**
 * Neutral Head Down — IBA Level 4.
 *
 * Czwarta bazowa orientacja. Sylwetka jest wąska i długa, więc pozycja jest
 * czuła na `hip.spread` i `shoulder.abduct` — od nich zależy, czy postać
 * wygląda jak ustawiona, czy jak spadająca.
 */
export const headDownNeutral = definePose({
  id: 'head-down-neutral',
  name: 'Neutral Head Down',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: 2 },
    spineMid: { arch: 1 },
    spineUpper: { arch: 1 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    // IBA: ręce mniej więcej w linii barków (abduct 55 → 80), łokcie lekko zgięte.
    shoulder: { abduct: 80, forward: 20, twist: 60 },
    elbow: { bend: 25 },
    // IBA: straddle — nogi proste, możliwie szeroko (spread 14 → 45).
    hip: { spread: 45, extend: 0 },
    knee: { bend: 2 },
    ankle: { point: 30 },
  },

  cues: [
    'Tułów prosty, nogi proste i szeroko na boki (straddle).',
    'Ręce w linii barków, łokcie lekko zgięte.',
    'Głowa steruje: broda do klatki — przód, głowa w tył — tył.',
    'Patrzysz w horyzont, nie pod siebie.',
  ],
});
