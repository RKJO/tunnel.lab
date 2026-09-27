import { definePose } from '../schema.js';

/**
 * Belly Backward — IBA Flyer Level 1 (Belly Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Belly: zmienione
 * są tylko kąty, których wymaga ruch do tyłu (w stronę stóp). Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka odwrotna niż w Belly Forward: ręce wyciągnięte przed głowę dają opór
 * z przodu, a zgięte mocniej kolana zabierają go nogom. Głowa idzie lekko
 * w górę, ciało odpycha powietrze do przodu i samo jedzie do tyłu.
 */
export const bellyBackward = definePose({
  id: 'belly-backward',
  name: 'Belly Backward',
  orientation: 'belly',

  body: { pitch: 90, roll: 0, yaw: 0 },

  joints: {
    spineLower: { arch: 9 },
    spineMid: { arch: 8 },
    spineUpper: { arch: 5 },
    head: { pitch: 70 },
    clavicle: { lift: 6 },
    // abduct 85 -> 110: ramiona uniesione ponad linię barków, czyli
    // wyciągnięte przed głowę. W belly „przed siebie” robi abduct, a nie
    // forward, bo forward kieruje ramię w stronę brzucha, czyli w siatkę.
    shoulder: { abduct: 110, forward: 25, twist: 80 },
    // 95 -> 45: łokcie prawie proste, dłonie daleko przed głową. Dłuższa ręka
    // to dłuższa dźwignia oporu z przodu.
    elbow: { bend: 45 },
    // extend 8 -> 4: przy mocniej zgiętych kolanach pięty wychodziły ponad
    // głowę i łuk przestawał być symetryczny (verify-poses: |głowa − stopy|
    // < 0,2 m). Kolana nadal są wyżej niż biodra.
    hip: { spread: 22, extend: 4 },
    // 32 -> 42: pięty do pośladków, mniej oporu na nogach, nogi opadają.
    knee: { bend: 42 },
    ankle: { point: 20 },
  },

  cues: [
    'Ręce wyciągnięte przed siebie, łokcie prawie proste.',
    'Pięty do pośladków — kolana zgięte mocniej niż w neutral.',
    'Łuk zostaje ten sam, nie zadzieraj głowy.',
  ],
});
