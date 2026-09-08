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
  category: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    spine: { arch: 4 },
    head: { pitch: 35 },
    clavicle: { lift: 2 },
    shoulder: { abduct: 55, forward: 20, twist: 60 },
    elbow: { bend: 25 },
    hip: { spread: 14, extend: 0 },
    knee: { bend: 6 },
    ankle: { point: 30 },
  },

  cues: [
    'Ciało w linii prostej — nogi wyprostowane, palce wyciągnięte.',
    'Nogi na szerokość bioder, nie szerzej.',
    'Ramiona nisko przy ciele, dłonie w polu widzenia.',
    'Patrzysz w horyzont, nie pod siebie.',
  ],
});
