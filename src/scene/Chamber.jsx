import { memo, Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CHAMBER, DOOR, COMPETITION } from './dimensions.js';

const METAL = {
  color: '#b8b2ad',
  metalness: 0.85,
  roughness: 0.28,
};

/*
 * Szyba: odbicia zamiast mglistej tafli. Przy `opacity` 0,09 odbicia (mapa otoczenia z paneli
 * hali) były mnożone przez te 0,09 i znikały; przy mieszaniu addytywnym szkło niczego za sobą
 * nie przyciemnia, a dodaje tylko własne odbicia i refleks — tak wygląda czysta tafla.
 * Bez `transmission`: wymusza dodatkowy pass renderowania, na telefonie nie do przyjęcia.
 */
/** Połowa kąta, jaki otwór drzwi (cięciwa `DOOR.width`) zajmuje na obwodzie szyby. */
const DOOR_HALF_ARC = Math.asin(DOOR.width / 2 / CHAMBER.radius);

export const GLASS = {
  color: '#1f292c',
  metalness: 0,
  // 0,05–0,14 dawało punktowe refleksy świateł (czerwone kropki akcentu na szkle), 0,3 — czerwone
  // smugi (właściciel: mniej); 0,5 rozmywa je, a panele hali odbijają się jako miękkie plamy.
  roughness: 0.5,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  envMapIntensity: 1.2,
  side: THREE.DoubleSide,
};

/**
 * Komora lotu — 4,267 m średnicy (14 stóp), rysowana do wysokości linii
 * sędziowskich.
 *
 * `showShell` wyłącza szybę i konstrukcję, zostawiając samą siatkę podłogi,
 * żeby dało się obejrzeć flyera z bliska bez przeszkód. `showNet` = false: siatkę
 * niesie przekrój całego tunelu (`TunnelScenery.jsx`).
 */
/*
 * `memo`: props to dwa booleany, a `Studio` renderuje się przy każdym ruchu
 * suwaka. Bez tego cała statyczna architektura komory przeliczała się w Reakcie
 * przy każdym kroku strojenia.
 */
export const Chamber = memo(function Chamber({ showShell = true, showNet = true, showCompetition = false }) {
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
      {/* Siatka podłogi — poziom lotu, y = 0 — z tym, co pod nią */}
      {showNet && (
        <Suspense fallback={null}>
          <NetZone />
        </Suspense>
      )}
      {/* Cień flyera na siatce: linki 2,4 mm same prawie go nie łapią, cień spadał w głąb zwężki.
          Przezroczysta płaszczyzna tuż nad linkami pokazuje tylko cień. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.025} receiveShadow>
        <circleGeometry args={[CHAMBER.radius, 48]} />
        <shadowMaterial opacity={0.45} />
      </mesh>

      {showShell && (
        <>
          {/*
            Szyba w dwóch kawałkach: nad drzwiami pełny walec, niżej walec z WYCIĘCIEM na drzwi —
            drzwi to przejście, flyer wchodzi nimi do komory (właściciel 2026-10-08), więc szkła
            tam nie ma. `cylinderGeometry` liczy kąt θ od +Z (x = r·sinθ, z = r·cosθ), czyli
            θ = π/2 − kąt biegunowy z `dimensions.js` (od +X ku +Z).
          */}
          <mesh position-y={DOOR.height + (CHAMBER.height - DOOR.height) / 2}>
            <cylinderGeometry
              args={[CHAMBER.radius, CHAMBER.radius, CHAMBER.height - DOOR.height, 48, 1, true]}
            />
            <meshPhysicalMaterial {...GLASS} />
          </mesh>
          <mesh position-y={DOOR.height / 2}>
            <cylinderGeometry
              args={[
                CHAMBER.radius,
                CHAMBER.radius,
                DOOR.height,
                48,
                1,
                true,
                Math.PI / 2 - DOOR.angle + DOOR_HALF_ARC,
                Math.PI * 2 - 2 * DOOR_HALF_ARC,
              ]}
            />
            <meshPhysicalMaterial {...GLASS} />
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

const NET_URL = `${import.meta.env.BASE_URL}models/tunnel-net.glb`;

/**
 * Strefa siatki z Blendera (`tools/blender-tunnel/tunnel.py`, tryb `eksport-siatka`, 2026-10-26):
 * 2 × 61 linek 2,4 mm co 7 cm, pierścień z płytami pokrywowymi i zwężka 5:1 pod siatką.
 * Zamiast płaskiej tekstury — przez linki widać, że pod flyerem jest tunel, a nie podłoga.
 * W Blenderze drzwi stoją na −x, stąd obrót o π − kąt drzwi (zwężka jest kwadratowa u dołu).
 */
function NetZone() {
  const { scene } = useGLTF(NET_URL);
  useMemo(() => scene.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  }), [scene]);
  return <primitive object={scene} rotation-y={Math.PI - DOOR.angle} />;
}
useGLTF.preload(NET_URL);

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
