import { definePose } from '../schema.js';

/**
 * Back Backward — IBA Level 2 (Back Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Back. Kąty są
 * wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Ruch w stronę stóp. Ręce wyciągnięte za głowę dają opór przy głowie, kolana
 * podciągnięte do klatki zabierają go nogom. Głowa idzie w górę, ciało odpycha
 * powietrze w stronę głowy i jedzie w stronę stóp.
 */
export const backBackward = definePose({
  id: 'back-backward',
  name: 'Back Backward',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    spineLower: { arch: -2 },
    spineMid: { arch: -2 },
    spineUpper: { arch: -2 },
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // abduct 80 -> 105: ramiona ponad linię barków, czyli za głowę.
    shoulder: { abduct: 105, forward: 15, twist: 75 },
    // 90 -> 50: łokcie prawie proste. Dłuższa ręka to więcej oporu przy głowie.
    elbow: { bend: 50 },
    // extend -8 -> -25: kolana podciągnięte do klatki. Nie zginamy mocniej
    // samych kolan: na plecach golenie opadłyby wtedy w strugę i dołożyły
    // oporu nogom, czyli zadziałały odwrotnie.
    hip: { spread: 20, extend: -25 },
    knee: { bend: 45 },
    ankle: { point: 15 },
  },

  cues: [
    'Kolana podciągnij do klatki.',
    'Ręce wyciągnięte za głowę, łokcie prawie proste.',
    'Broda lekko do klatki, nie odchylaj głowy.',
  ],
});
