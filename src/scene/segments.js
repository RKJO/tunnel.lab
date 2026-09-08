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
};
