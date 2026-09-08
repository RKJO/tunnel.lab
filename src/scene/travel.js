import * as THREE from 'three';

/**
 * Przemieszczanie się flyera po komorze.
 *
 * To jest inna rzecz niż drgania w wietrze. Drgania mówią "on żyje";
 * przemieszczanie to konkretna umiejętność z taksonomii IBA — Forward &
 * Backward, Side Slide, Up & Down. Czyli pozycja plus ruch, nie nowa pozycja.
 *
 * Kierunki są w układzie flyera: "przód" to zawsze tam, gdzie patrzy, także
 * po obróceniu go yaw-em.
 */
export const TRAVEL_AXES = {
  none: { label: 'Brak', vector: null },
  forward: { label: 'Przód / tył', vector: [0, 0, 1], maxAmplitude: 1.0 },
  side: { label: 'Side slide', vector: [1, 0, 0], maxAmplitude: 1.0 },
  vertical: { label: 'Góra / dół', vector: [0, 1, 0], maxAmplitude: 1.0 },
};

const _v = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const ZERO = Object.freeze({ offset: [0, 0, 0], lean: [0, 0] });

/**
 * Zwraca przesunięcie i pochylenie na zadany moment.
 *
 * Pochylenie jest proporcjonalne do prędkości, nie do wychylenia — flyer
 * najbardziej pochyla się w połowie drogi, gdy leci najszybciej, a prostuje na
 * krańcach. Bez tego przemieszczanie wygląda jak przesuwanie bryły.
 */
export function travel(axis, amplitude, period, time, yawDeg = 0) {
  const spec = TRAVEL_AXES[axis];
  if (!spec?.vector || amplitude <= 0 || period <= 0) return ZERO;

  const phase = (time / period) * Math.PI * 2;
  const displacement = Math.sin(phase);
  const velocity = Math.cos(phase); // pochodna, znormalizowana do [-1, 1]

  _v.fromArray(spec.vector).multiplyScalar(displacement * amplitude);
  _v.applyAxisAngle(_up, THREE.MathUtils.degToRad(yawDeg));

  // Maks. 12 stopni pochylenia przy pełnej prędkości — czytelne, nie karykaturalne.
  const leanDeg = velocity * 12 * Math.min(amplitude, 1);

  return {
    offset: [_v.x, _v.y, _v.z],
    // [pitch, roll] w stopniach, dokładane do orientacji ciała.
    lean:
      axis === 'side'
        ? [0, -leanDeg]
        : axis === 'vertical'
          ? [0, 0]
          : [leanDeg, 0],
  };
}
