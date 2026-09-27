import { definePose } from '../schema.js';

/**
 * Neutral Belly Position — IBA Flyer Level 1, pierwsza z sześciu pozycji
 * Milestone 1.
 *
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 * Dokładność zna instruktor, nie kod.
 */
export const bellyNeutral = definePose({
  id: 'belly-neutral',
  name: 'Neutral Belly',
  orientation: 'belly',

  // Brzuch do dołu. Reszta pozy jest opisana tak, jakby postać stała.
  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    // Był jeden kąt `spine.arch: 22` rozkładany wagą 0.4/0.35/0.25 po trzech
    // kręgach — teraz trzy niezależne suwaki, wartości zachowują dokładnie tę
    // samą wizualną krzywiznę (9+8+5=22).
    spineLower: { arch: 9 },
    spineMid: { arch: 8 },
    spineUpper: { arch: 5 },
    // 70 st. daje wzrok dokładnie w poziomie — sprawdzone w verify-poses.
    head: { pitch: 70 },
    clavicle: { lift: 6 },
    // Skręt 80 st. wyprowadza przedramiona do góry i do przodu. Bez niego
    // zgięty łokieć kieruje dłoń w siatkę.
    shoulder: { abduct: 85, forward: 25, twist: 80 },
    elbow: { bend: 95 },
    // extend > 0 unosi kolana ponad biodra. Przy zerze uda leżą w płaszczyźnie
    // ciała i łuk znika — biodra przestają być najniższym punktem.
    hip: { spread: 22, extend: 8 },
    knee: { bend: 32 },
    ankle: { point: 20 },
  },

  cues: [
    'Łuk w plecach — biodra najniżej, waypoint i kolana wyżej.',
    'Ramiona na wysokości barków, łokcie zgięte pod kątem prostym.',
    'Dłonie przed twarzą, na wysokości łokci — nie niżej.',
    'Nogi rozstawione na szerokość bioder, kolana zgięte.',
    'Broda w górę, patrzysz przed siebie, nie w siatkę.',
  ],
});
