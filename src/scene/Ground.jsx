import { GROUND_RADIUS, GROUND_TILE, GROUND_Y } from './sky.js';
import { useGroundTexture } from './skyTextures.js';

/**
 * Ziemia daleko w dole (D6): płaska i nieruchoma — w minutę freefallu prawie się nie zbliża,
 * ruch dają chmury. Lambert, bo światło słońca i mgła presetu działają na nim same.
 * `circleGeometry` mapuje UV na kwadrat opisany na dysku, więc `repeat` = średnica / kafel.
 */
export function Ground({ colors }) {
  const map = useGroundTexture(colors, (2 * GROUND_RADIUS) / GROUND_TILE);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={GROUND_Y}>
      <circleGeometry args={[GROUND_RADIUS, 64]} />
      <meshLambertMaterial map={map} />
    </mesh>
  );
}
