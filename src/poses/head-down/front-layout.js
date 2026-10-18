import { definePose } from '../schema.js';

/**
 * Front Layout — IBA Level 3 Dynamic (Full Front Layout). Według katalogu
 * potrzebna w FAI Dynamic V-1, V-8 i w przejściach HD↔HU.
 *
 * SZKIC do poprawki przez właściciela. Kąty są wartościami startowymi
 * do poprawienia suwakami, nie pomiarem.
 *
 * Layout nie jest orientacją, tylko sylwetką w przejściu (spec 2026-09-23,
 * ustalenie 1). Zapisana jest w orientacji `head-down` (wejście), tak jak mówi
 * katalog; obrót w przejściu robi Tor. Założenie: layout to ciało wyprostowane
 * w jedną linię (jak layout w gimnastyce) z rękami szeroko w bok dla
 * stabilności. Wyprowadzony z Neutral Head Down.
 */
export const headDownFrontLayout = definePose({
  id: 'head-down-front-layout',
  name: 'Front Layout',
  orientation: 'head-down',

  body: { pitch: 180, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    // Źródła: biodra w łuku, barki w przód.
    spineLower: { arch: 8 },
    spineMid: { arch: 4 },
    spineUpper: { arch: 0 },
    // Broda w górę.
    head: { pitch: 40 },
    clavicle: { lift: 2 },
    // Ręce szeroko (100–120°).
    shoulder: { abduct: 110, forward: 20, twist: 60 },
    elbow: { bend: 5 },
    // Biodra w wyproście 10–20°, nogi proste i złączone.
    hip: { spread: 6, extend: 15 },
    knee: { bend: 0 },
    ankle: { point: 35 },
  },

  cues: [
    'Całe ciało w jednej linii, od głowy po palce stóp.',
    'Ręce szeroko w bok, łokcie prawie proste.',
    'Nogi proste i prawie razem.',
  ],
});
