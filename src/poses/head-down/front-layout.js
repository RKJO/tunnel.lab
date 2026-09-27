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
    // 2+1+1=4 -> 0: ciało w jednej linii, bez łuku.
    spineLower: { arch: 0 },
    spineMid: { arch: 0 },
    spineUpper: { arch: 0 },
    // 35 -> 20: wzrok bliżej kierunku przejścia niż pod siebie.
    head: { pitch: 20 },
    clavicle: { lift: 2 },
    // abduct 55 -> 90: ręce w bok, w kształt litery T. forward 20 zostaje,
    // żeby dłonie nie wyszły z pola widzenia.
    shoulder: { abduct: 90, forward: 20, twist: 60 },
    // 25 -> 10: ręce prawie proste, bo layout to sylwetka wyciągnięta.
    elbow: { bend: 10 },
    // spread 14 -> 8: nogi prawie razem.
    hip: { spread: 8, extend: 0 },
    // 6 -> 0: nogi proste.
    knee: { bend: 0 },
    // 30 -> 35: palce wyciągnięte, linia ciała kończy się na stopach.
    ankle: { point: 35 },
  },

  cues: [
    'Całe ciało w jednej linii, od głowy po palce stóp.',
    'Ręce szeroko w bok, łokcie prawie proste.',
    'Nogi proste i prawie razem.',
  ],
});
