import { definePose } from '../schema.js';

/**
 * Knee Fly — IBA Level 2 (Knee Flying).
 *
 * SZKIC do poprawki przez właściciela. Kąty są wartościami startowymi
 * do poprawienia suwakami, nie pomiarem.
 *
 * Klęk na powietrzu w orientacji head-up. W odróżnieniu od siadu wiatr niosą
 * tu golenie i grzbiety stóp, a nie uda: uda są prawie pionowo, golenie
 * poziomo do tyłu. Wyprowadzony z Neutral Head Up (sit), ręce bez zmian.
 */
export const headUpKneeFly = definePose({
  id: 'head-up-knee-fly',
  name: 'Knee Fly',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // -8 -> 0: tułów prosto nad kolanami, bo w klęku nie ma siadu, który by
    // go zaokrąglał.
    spineLower: { arch: 0 },
    spineMid: { arch: 0 },
    spineUpper: { arch: 0 },
    head: { pitch: 0 },
    clavicle: { lift: 4 },
    shoulder: { abduct: 60, forward: 35, twist: 10 },
    elbow: { bend: 30 },
    // extend -85 -> -10: uda prawie pionowo, kolana tuż przed biodrami.
    // rotate 35 -> 0, spread 10 -> 12: przy pionowym udzie kolana rozstawia
    // `spread`. `rotate` kręciłby teraz goleniami na boki.
    hip: { spread: 12, extend: -10, rotate: 0 },
    // 90 -> 95: golenie poziomo do tyłu, to one są główną powierzchnią.
    knee: { bend: 95 },
    // -10 -> 40: grzbiety stóp płasko do wiatru, przedłużenie goleni.
    ankle: { point: 40 },
  },

  cues: [
    'Klęczysz na powietrzu: uda pionowo, golenie poziomo do tyłu.',
    'Grzbiety stóp płasko, palce wyciągnięte.',
    'Tułów prosto nad kolanami.',
  ],
});
