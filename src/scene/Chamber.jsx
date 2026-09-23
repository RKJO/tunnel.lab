import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { CHAMBER, DOOR, COMPETITION } from './dimensions.js';
import { useNetTexture } from './netTexture.js';

const METAL = {
  color: '#b8b2ad',
  metalness: 0.85,
  roughness: 0.28,
};

/**
 * Komora lotu — 4,267 m średnicy (14 stóp), rysowana do wysokości linii
 * sędziowskich.
 *
 * `showShell` wyłącza szybę i konstrukcję, zostawiając samą siatkę podłogi,
 * żeby dało się obejrzeć flyera z bliska bez przeszkód.
 */
/*
 * `memo`: props to dwa booleany, a `Studio` renderuje się przy każdym ruchu
 * suwaka. Bez tego cała statyczna architektura komory przeliczała się w Reakcie
 * przy każdym kroku strojenia.
 */
export const Chamber = memo(function Chamber({ showShell = true, showCompetition = false }) {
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

      {showCompetition && <CompetitionRefs />}
    </group>
  );
});

/**
 * Odniesienia sędziowskie z reguł FAI: dwie Sidelines, Centreline, dwa Ringi
 * i oznaczenie Ring Plane.
 *
 * Osobno od `showShell`, bo to inna warstwa informacji — na briefingu dla
 * pierwszego lotu tylko przeszkadzają, a przy Dynamic są konieczne, bo figury
 * są definiowane względem nich.
 */
/**
 * Dzieli pionową linię na odcinki pod i nad Ringiem, zostawiając otwór pusty.
 * Zwraca długość i środek każdego odcinka (oś Y), z pominięciem odcinków
 * zerowych — gdyby kiedyś `lineTop` zjechał poniżej Ringu.
 */
function segmentsAroundRing(lineTop, ring) {
  const half = ring.outerDiameter / 2;
  const below = ring.height - half;
  const above = lineTop - (ring.height + half);
  return [
    { length: below, centre: below / 2 },
    { length: above, centre: ring.height + half + above / 2 },
  ].filter((s) => s.length > 0);
}

function CompetitionRefs() {
  const { sidelines, centrelines, lineTop, lineRadius, ring } = COMPETITION;

  return (
    <group>
      {sidelines.map(({ angle, color, role }) => (
        <group key={role} rotation-y={-angle}>
          <group position={[CHAMBER.radius, 0, 0]}>
            {/*
              Pionowa linia świetlna, PRZERWANA na Ringu.
              Jednym walcem od podłogi do góry przechodziła na wylot przez
              otwór Ringu — a przez ten otwór sędzia patrzy w poprzek komory
              (4.2.7.1), więc musi zostać pusty. Przerwa na średnicę zewnętrzną
              Ringu odpowiada temu, co jest na ścianie: Ring wisi NA linii
              i ją w tym miejscu zasłania.
            */}
            {segmentsAroundRing(lineTop, ring).map(({ length, centre }) => (
              <mesh key={centre} position-y={centre}>
                <cylinderGeometry args={[lineRadius, lineRadius, length, 6]} />
                <meshBasicMaterial color={color} />
              </mesh>
            ))}

            {/* Ring — patrzy się przez niego w poprzek komory, więc oś jest
                promieniowa, a nie pionowa. */}
            <mesh position-y={ring.height} rotation-y={Math.PI / 2}>
              <torusGeometry args={[ring.radius, ring.tube, 10, 28]} />
              <meshBasicMaterial color={color} />
            </mesh>

            {/* Ring Plane: paski na szybie po obu stronach ringu, min. 50 cm */}
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[0, ring.height, side * (ring.outerDiameter / 2 + ring.planeMarkLength / 2)]}
              >
                <boxGeometry args={[0.006, 0.012, ring.planeMarkLength]} />
                <meshBasicMaterial color={color} />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* Centreline — płaszczyzna przez środek, więc dwie linie 180° od siebie */}
      {centrelines.map((angle) => (
        <group key={angle} rotation-y={-angle}>
          <mesh position={[CHAMBER.radius, lineTop / 2, 0]}>
            <cylinderGeometry args={[lineRadius, lineRadius, lineTop, 6]} />
            <meshBasicMaterial color={COMPETITION.centrelineColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Drzwi na poziomie podłogi lotu, na środku panelu szyby.
 *
 * W prototypie były przesunięte — wisiały na y = -2 w komorze wyśrodkowanej
 * na zerze. Tutaj stoją na siatce, tam gdzie realnie wchodzi się do tunelu.
 *
 * Obrót i przesunięcie MUSZĄ siedzieć na dwóch osobnych grupach. Wcześniej były
 * na jednej (`rotation-y` plus `position` na tym samym węźle), a wtedy obrót
 * działa na dzieci, nie na własną pozycję — `DOOR.angle` obracał drzwi w miejscu
 * przy +X zamiast przesunąć je po obwodzie. Pole było martwe.
 */
function Door() {
  const { width: w, height: h, frameThickness: t } = DOOR;

  return (
    <group rotation-y={-DOOR.angle}>
      <group position={[CHAMBER.radius, 0, 0]}>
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
    </group>
  );
}
