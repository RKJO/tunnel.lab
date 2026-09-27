import { definePose } from '../schema.js';

/**
 * Back Layout — IBA Level 3 Dynamic (Full Back Layout), FAI Dynamic V-1.
 *
 * SZKIC do poprawki przez właściciela. Kąty są wartościami startowymi
 * do poprawienia suwakami, nie pomiarem.
 *
 * Layout nie jest orientacją, tylko sylwetką w przejściu (spec 2026-09-23,
 * ustalenie 1). Zapisana jest w orientacji `back`, tak jak mówi katalog; obrót
 * w przejściu robi Tor. Założenie: layout to ciało wyprostowane w jedną linię
 * (jak layout w gimnastyce, bez zgięcia w biodrach i kolanach) z rękami
 * szeroko w bok dla stabilności. Wyprowadzony z Neutral Back.
 */
export const backLayout = definePose({
  id: 'back-layout',
  name: 'Back Layout',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    // -6 -> -3: ciało prawie w linii. Minimalny dish zostaje, bo na plecach
    // biodra muszą być najniżej, inaczej sylwetka traci stabilność
    // (verify-poses).
    spineLower: { arch: -1 },
    spineMid: { arch: -1 },
    spineUpper: { arch: -1 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // abduct 80 -> 90: ręce w bok, w kształt litery T.
    shoulder: { abduct: 90, forward: 15, twist: 75 },
    // 90 -> 10: ręce prawie proste, bo layout to sylwetka wyciągnięta.
    elbow: { bend: 10 },
    // spread 20 -> 8: nogi prawie razem. extend -8 -> -4: kolana ledwie nad
    // biodrami, żeby biodra zostały najniżej.
    hip: { spread: 8, extend: -4 },
    // 45 -> 0: nogi proste.
    knee: { bend: 0 },
    // 15 -> 35: palce wyciągnięte, linia ciała kończy się na stopach.
    ankle: { point: 35 },
  },

  cues: [
    'Całe ciało w jednej linii, od głowy po palce stóp.',
    'Ręce szeroko w bok, łokcie prawie proste.',
    'Nogi proste i prawie razem, palce wyciągnięte.',
  ],
});
