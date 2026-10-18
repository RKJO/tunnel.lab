import { definePose } from '../schema.js';

/**
 * Neutral Back — plecy do siatki.
 *
 * Ta sama praca rąk co belly przy `body.pitch` odwróconym o 180 st., ale nogi
 * w „pudełku”: IBA (Neutral Stable Back Fly Position) — tułów płaski, uda 90°
 * do tułowia, golenie 90° do ud i równolegle do siatki, kolana na szerokość
 * barków. Do 2026-10-18 nogi były prawie w linii tułowia (biodro −8°, kolano
 * 45°). Źródła i reszta kątów: docs/pozycje.md.
 */
export const backNeutral = definePose({
  id: 'back-neutral',
  name: 'Neutral Back',
  orientation: 'back',

  body: { pitch: -90, roll: 0, yaw: 0 },

  joints: {
    // Był jeden kąt `spine.arch: -6` — patrz belly/neutral.js dla wyjaśnienia
    // migracji (-2-2-2=-6, ta sama krzywizna).
    spineLower: { arch: -2 },
    spineMid: { arch: -2 },
    spineUpper: { arch: -2 },
    // Broda lekko do waypointu. Wzrok i tak idzie w górę — na plecach twarz jest
    // odwrócona od wiatru — ale bez tego głowa odchyla się do tyłu.
    head: { pitch: -25 },
    clavicle: { lift: 4 },
    // IBA: łokcie 90°, lekko cofnięte, prawie równolegle do siatki — forward −15 (było +15:
    // przedramiona szły nad głowę; porównanie widoków 2026-10-18).
    shoulder: { abduct: 80, forward: -15, twist: 75 },
    elbow: { bend: 90 },
    // extend −85 = udo ~90° do tułowia (jak w sit); kolano 90 = golenie równolegle do siatki.
    hip: { spread: 20, extend: -85 },
    knee: { bend: 90 },
    ankle: { point: 15 },
  },

  cues: [
    'Dish zamiast łuku — zginasz się, nie wyginasz.',
    'Biodra najniżej, tak samo jak w belly: to one stoją na wietrze.',
    'Broda lekko do waypointu, nie odchylaj głowy do tyłu.',
    'Ramiona rozłożone, łokcie zgięte jak w belly.',
    'Nie prostuj nóg do końca — kolana pracują.',
  ],
});
