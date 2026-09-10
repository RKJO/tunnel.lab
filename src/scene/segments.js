/**
 * Długości segmentów ciała dla postaci 1,8 m. Metry.
 *
 * Współdzielone przez FlyerProxy.jsx (render) i scripts/verify-poses.mjs
 * (kontrola). Gdyby każdy miał własną kopię, weryfikator po cichu sprawdzałby
 * inną postać niż ta na ekranie.
 *
 * Suma stojąco: stopa 0,08 + shin 0,42 + thigh 0,44 + torso 0,55 + neck 0,08
 * + głowa 2 x 0,105 = ~1,78 m.
 */
export const SEG = {
  headRadius: 0.105,
  neck: 0.08,
  torso: 0.55,
  shoulderSpan: 0.2,
  hipSpan: 0.09,
  upperArm: 0.3,
  forearm: 0.26,
  thigh: 0.44,
  shin: 0.42,
  foot: 0.24,

  // Tors dzieli się na trzy kręgi, żeby łuk pleców był krzywą, a nie zawiasem
  // w pasie. Trzy odcinki plus doczep szyi dają z powrotem `torso`.
  spineSeg: 0.55 / 3,

  // Obojczyk: od góry kręgosłupa lekko w bok, reszta rozstawu barków idzie
  // dopiero na staw ramienia. Wysokość liczona tak, żeby bark wypadł na
  // 0,92 wysokości torsu — tam, gdzie był przed rozbiciem kręgosłupa.
  clavicleX: 0.045,
  clavicleY: 0.55 * 0.92 - (0.55 / 3) * 2,

  hand: 0.09, // nadgarstek -> środek dłoni
  ankleDrop: 0.06, // kostka -> podeszwa
};
