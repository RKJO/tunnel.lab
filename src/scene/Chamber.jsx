import { useMemo } from 'react';
import * as THREE from 'three';
import { CHAMBER, DOOR } from './dimensions.js';
import { useNetTexture } from './netTexture.js';

const METAL = {
  color: '#b8b2ad',
  metalness: 0.85,
  roughness: 0.28,
};

/**
 * Komora lotu — 4,2 m średnicy x 12 m wysokości, skala 1:1.
 *
 * `showShell` wyłącza szybę i konstrukcję, zostawiając samą siatkę podłogi,
 * żeby dało się obejrzeć flyera z bliska bez przeszkód.
 */
export function Chamber({ showShell = true }) {
  const netTexture = useNetTexture();

  const mullionAngles = useMemo(
    () =>
      Array.from(
        { length: CHAMBER.mullionCount },
        (_, i) => (i / CHAMBER.mullionCount) * Math.PI * 2
      ),
    []
  );

  return (
    <group>
      {/* Siatka podłogi — poziom lotu, y = 0 */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[CHAMBER.radius, 64]} />
        <meshStandardMaterial
          map={netTexture}
          roughness={0.9}
          metalness={0.1}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Ciemna gardziel poniżej siatki — sugeruje kanał powrotny */}
      <mesh position-y={-1.5}>
        <cylinderGeometry args={[CHAMBER.radius, CHAMBER.radius, 3, 48, 1, true]} />
        <meshStandardMaterial color="#0d0b0a" side={THREE.BackSide} roughness={1} />
      </mesh>

      {showShell && (
        <>
          {/*
            Szyba: przezroczystość przez opacity, NIE przez `transmission`.
            Transmission wymusza dodatkowy pass renderowania — na telefonie to
            nie do przyjęcia.
          */}
          <mesh position-y={CHAMBER.height / 2}>
            <cylinderGeometry
              args={[CHAMBER.radius, CHAMBER.radius, CHAMBER.height, 48, 1, true]}
            />
            <meshPhysicalMaterial
              color="#cfe4ea"
              metalness={0}
              roughness={0.08}
              transparent
              opacity={0.09}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          {/* Pierścienie na łączeniach segmentów */}
          {CHAMBER.ringHeights.map((y) => (
            <mesh key={y} position-y={y} rotation-x={Math.PI / 2} castShadow>
              <torusGeometry args={[CHAMBER.ringRadius, CHAMBER.ringThickness, 8, 48]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
          ))}

          {/* Pionowe słupki między panelami */}
          {mullionAngles.map((angle, i) => (
            <mesh
              key={i}
              position={[
                Math.cos(angle) * CHAMBER.ringRadius,
                CHAMBER.height / 2,
                Math.sin(angle) * CHAMBER.ringRadius,
              ]}
              castShadow
            >
              <cylinderGeometry
                args={[CHAMBER.mullionRadius, CHAMBER.mullionRadius, CHAMBER.height, 6]}
              />
              <meshStandardMaterial {...METAL} />
            </mesh>
          ))}

          <Door />
        </>
      )}
    </group>
  );
}

/**
 * Drzwi na poziomie podłogi lotu.
 *
 * W prototypie były przesunięte — wisiały na y = -2 w komorze wyśrodkowanej
 * na zerze. Tutaj stoją na siatce, tam gdzie realnie wchodzi się do tunelu.
 */
function Door() {
  const { width: w, height: h, frameThickness: t } = DOOR;
  const r = CHAMBER.radius;

  return (
    <group rotation-y={-DOOR.angle} position={[r, 0, 0]}>
      {/* Pionowe krawędzie */}
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[0, h / 2, z]} castShadow>
          <boxGeometry args={[t, h, t]} />
          <meshStandardMaterial {...METAL} />
        </mesh>
      ))}
      {/* Nadproże */}
      <mesh position={[0, h, 0]} castShadow>
        <boxGeometry args={[t, t, w + t]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      {/* Próg */}
      <mesh position={[0, t / 2, 0]} castShadow>
        <boxGeometry args={[t, t, w + t]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
    </group>
  );
}
