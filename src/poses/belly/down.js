import { definePose } from '../schema.js';

/**
 * Belly Fly Down — IBA Flyer Level 1 (Belly Fly Up & Down).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Belly. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w dół znaczy szybciej niż struga, czyli mniej oporu. Mocniejszy łuk
 * robi z ciała kształt wypukły do wiatru (biodra głęboko w strudze), po którym
 * powietrze łatwiej się ześlizguje, a ręce i nogi bliżej ciała zmniejszają
 * powierzchnię.
 */
export const bellyDown = definePose({
  id: 'belly-down',
  name: 'Belly Fly Down',
  orientation: 'belly',

  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    // 9+8+5=22 -> 12+11+7=30: więcej łuku, biodra mocniej w dół.
    spineLower: { arch: 12 },
    spineMid: { arch: 11 },
    spineUpper: { arch: 7 },
    // 70 -> 62: mocniejszy łuk sam podnosi głowę, a -8 st. trzyma wzrok
    // w poziomie zamiast w sufit.
    head: { pitch: 62 },
    clavicle: { lift: 6 },
    // abduct 85 -> 80: ramiona odrobinę bliżej ciała. Nie ciaśniej:
    // verify-poses pilnuje, żeby ręce zostały szeroko (|x dłoni| > 0,35 m).
    shoulder: { abduct: 80, forward: 25, twist: 80 },
    // 95 -> 100: dłonie bliżej głowy, krótsza ręka.
    elbow: { bend: 100 },
    // spread 22 -> 14: kolana bliżej siebie, mniej powierzchni.
    hip: { spread: 14, extend: 8 },
    knee: { bend: 32 },
    ankle: { point: 20 },
  },

  cues: [
    'Więcej łuku — biodra w dół, do wiatru.',
    'Ręce i kolana bliżej ciała niż w neutral.',
    'Wzrok w poziomie, nie w siatkę.',
  ],
});
