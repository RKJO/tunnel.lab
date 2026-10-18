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

  body: { pitch: 35, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    // IBA: złamany w pasie, klatka lekko zaokrąglona (de-arch).
    spineLower: { arch: -6 },
    spineMid: { arch: -6 },
    spineUpper: { arch: -4 },
    // Tułów pochylony (body.pitch 35), więc głowa do góry, żeby wzrok szedł w przód.
    head: { pitch: 45 },
    clavicle: { lift: 4 },
    // IBA: ręce „obejmują dużą piłkę”.
    shoulder: { abduct: 70, forward: 45, twist: 10 },
    elbow: { bend: 75 },
    // IBA: kolana do klatki i szeroko (zgięcie ~105°; przy udzie w przód rozstaw daje rotate, jak w sit).
    hip: { spread: 10, extend: -105, rotate: 35 },
    // Kolana 110–140° (tabela, sekcja 4).
    knee: { bend: 125 },
    ankle: { point: 20 },
  },

  cues: [
    'Złam się w pasie, kolana do klatki.',
    'Kolana szeroko, palce stóp na boki.',
    'Ręce obejmują dużą piłkę, klatka lekko zaokrąglona.',
  ],
});
