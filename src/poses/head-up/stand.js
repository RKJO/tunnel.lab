import { definePose } from '../schema.js';

/**
 * Stand — stanie na powietrzu w orientacji head-up.
 *
 * SZKIC do poprawki przez właściciela. Kąty są wartościami startowymi
 * do poprawienia suwakami, nie pomiarem.
 *
 * Nie ma jej jako osobnej umiejętności w IBA Level 1. Dopisana, bo to naturalna
 * skrajność head-up: nogi prawie proste pod sobą, więc powierzchnia jest
 * najmniejsza, a prędkość największa. Wiatr bierze głównie na podeszwy.
 * Wyprowadzona z Neutral Head Up (sit).
 */
export const headUpStand = definePose({
  id: 'head-up-stand',
  name: 'Stand (szybkie opadanie)',
  orientation: 'head-up',

  body: { pitch: 0, roll: 0, yaw: 0 },

  joints: {
    // Przebudowane 2026-10-18 na nowym neutralu, wg docs/pozycje.md (sekcja 1 i 4).
    spineLower: { arch: 0 },
    spineMid: { arch: 0 },
    spineUpper: { arch: 0 },
    head: { pitch: 0 },
    clavicle: { lift: 4 },
    // Źródła: ręce wzdłuż tułowia (albo nad głową) — tu wzdłuż.
    shoulder: { abduct: 20, forward: 10, twist: 10 },
    elbow: { bend: 10 },
    // Źródła: nogi wyprostowane i złączone (spread 12 → 3).
    hip: { spread: 3, extend: -10, rotate: 0 },
    knee: { bend: 10 },
    // Pięty w dół.
    ankle: { point: -10 },
  },

  cues: [
    'To nie pozycja, tylko faza szybkiego opadania z sit.',
    'Nogi proste i złączone, pięty w dół.',
    'Ręce wzdłuż tułowia.',
  ],
});
