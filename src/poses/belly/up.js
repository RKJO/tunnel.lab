import { definePose } from '../schema.js';

/**
 * Belly Fly Up — IBA Flyer Level 1 (Belly Fly Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Belly. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w górę znaczy wolniej niż struga, czyli więcej oporu. Daje go większa
 * powierzchnia: płaskie ciało (mniej łuku) oraz dłuższe i szerzej rozłożone
 * ręce i nogi. Sylwetka pozostaje symetryczna, więc lot idzie w pionie, nie
 * w bok.
 */
export const bellyUp = definePose({
  id: 'belly-up',
  name: 'Belly Fly Up',
  orientation: 'belly',

  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    // 9+8+5=22 -> 4+4+3=11: połowa łuku. Płaskie ciało stawia strudze większą
    // powierzchnię niż wypukłe. Nie zero: bez resztki łuku klatka schodzi
    // do poziomu bioder i biodra przestają być najniżej.
    spineLower: { arch: 4 },
    spineMid: { arch: 4 },
    spineUpper: { arch: 3 },
    // 70 -> 80: mniejszy łuk opuszcza głowę, a +10 st. oddaje wzrok w poziom.
    head: { pitch: 80 },
    clavicle: { lift: 6 },
    // abduct 85 -> 90, forward 25 -> 10: ramiona szeroko, w płaszczyźnie ciała.
    // Przy forward 25 i prostszych łokciach dłonie opadały w stronę siatki.
    shoulder: { abduct: 90, forward: 10, twist: 80 },
    // 95 -> 65: dłuższa ręka, większa powierzchnia.
    elbow: { bend: 65 },
    // spread 22 -> 32: nogi szerzej, więcej powierzchni.
    hip: { spread: 32, extend: 8 },
    // 32 -> 15: nogi dłuższe. Nie do zera, bo proste nogi to już Belly Forward.
    knee: { bend: 15 },
    ankle: { point: 20 },
  },

  cues: [
    'Mniej łuku — rozluźnij biodra, ciało płaskie.',
    'Ręce i nogi wyciągnięte, szerzej niż w neutral.',
    'Wzrok dalej przed siebie, nie w siatkę.',
  ],
});
