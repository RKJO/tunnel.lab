import { definePose } from '../schema.js';

/**
 * Head Up Forward — IBA Level 3 Static (Head Up Forward & Backward).
 *
 * SZKIC do poprawki przez właściciela. Wyprowadzony z Neutral Head Up (sit).
 * Kąty są wartościami startowymi do poprawienia suwakami, nie pomiarem.
 *
 * Fizyka: w siadzie główną powierzchnią są uda i pośladki. Kolana opuszczone
 * poniżej bioder robią z ud skośną płytę, której spód patrzy w dół i do tyłu,
 * więc powietrze schodzi do tyłu, a ciało jedzie do przodu. Tułów lekko
 * pochylony i ręce cofnięte dokładają do tego samego nachylenia.
 */
export const headUpForward = definePose({
  id: 'head-up-forward',
  name: 'Head Up Forward',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // -3-3-2=-8 -> -5-5-4=-14: tułów lekko pochylony w stronę ruchu.
    spineLower: { arch: -5 },
    spineMid: { arch: -5 },
    spineUpper: { arch: -4 },
    // 5 -> 11: pochylenie tułowia opuszcza wzrok, a +6 st. oddaje go w poziom.
    head: { pitch: 11 },
    clavicle: { lift: 4 },
    // forward 35 -> 15: ręce cofnięte, mniej oporu z przodu.
    shoulder: { abduct: 60, forward: 15, twist: 10 },
    elbow: { bend: 30 },
    // extend -85 -> -70: kolana poniżej bioder, uda skośnie w dół.
    hip: { spread: 10, extend: -70, rotate: 35 },
    // 90 -> 105: pięty cofnięte pod siebie, golenie idą za nachyleniem ud.
    knee: { bend: 105 },
    ankle: { point: -10 },
  },

  cues: [
    'Kolana w dół, poniżej bioder.',
    'Pięty pod siebie, tułów lekko do przodu.',
    'Ręce lekko cofnięte, dłonie wciąż w polu widzenia.',
  ],
});
