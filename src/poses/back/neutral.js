import { definePose } from '../schema.js';

/**
 * Neutral Back — plecy do siatki.
 *
 * Ta sama praca stawów co belly przy `body.pitch` odwróconym o 180 st.,
 * z jedną różnicą merytoryczną: zamiast łuku idzie lekkie "dish", bo na
 * plecach to biodra wypychają się w górę, a nie w dół.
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
    shoulder: { abduct: 80, forward: 15, twist: 75 },
    elbow: { bend: 90 },
    hip: { spread: 20, extend: -8 },
    knee: { bend: 45 },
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
