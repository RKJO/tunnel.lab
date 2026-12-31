import { memo, Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CHAMBER, DOOR, COMPETITION } from './dimensions.js';

const METAL = {
  color: '#b8b2ad',
  metalness: 0.85,
  roughness: 0.28,
};
/** Konstrukcja szyby: jasny metal w dawnej hali, czarna malowana stal w sali ze zdjęć (`look` = 'dark'). */
const FRAME = { metal: METAL, dark: { color: '#1c1d20', metalness: 0.2, roughness: 0.42 }, studio: { color: '#4c4e52', metalness: 0.7, roughness: 0.4 } };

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
 * Czysta tafla do scenerii z mapą otoczenia (Studio, Strefa, Zawody): sama sala albo pasy światła w odbiciu. Światła
 * flyera nie malują na niej smug, bo przy walcu szedł od nich jasny pas przez całą wysokość szyby.
 */
const clearGlass = (reflection, roughness, cap = 0.25) => ({
  ...GLASS,
  color: '#000000',
  roughness,
  flatShading: true, // płaskie tafle: walec rozciągał odbicia w pionowe smugi
  onBeforeCompile: (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      reflectedLight.directDiffuse *= 0.0; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectDiffuse *= 0.0;
      reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * ${reflection.toFixed(2)}, vec3(${cap.toFixed(2)}));`
    );
  },
  customProgramCacheKey: () => `clear-glass-${reflection}-${cap}`,
});
export const CLEAR_GLASS = { dark: clearGlass(0.2, 0.12, 0.07), studio: clearGlass(0.4, 0.2) };

/**
 * Wygląd siatki, pierścienia i zwężki (`tunnel-net.glb`) na czas scenerii: { nazwa materiału: { color, roughness, glow,
 * thin } }. `glow` = własny kolor zamiast świateł sceny, gasnący w głąb (płaskie ściany zwężki łapały światła flyera
 * twardym kantem), `thin` = linki cieńsze niż piksel przygasają z odległością zamiast skrzyć. Klony, nie zmiana w miejscu:
 * materiały pliku są wspólne z innymi sceneriami.
 */
export function useNetLook(look, light = 1) {
  const { scene } = useGLTF(NET_URL);
  const made = useRef([]);
  useLayoutEffect(() => {
    const undo = [];
    scene.traverse((o) => {
      const { color, roughness, glow, thin } = (o.isMesh && look[o.material.name]) || {};
      if (!color && !glow) return;
      const before = o.material;
      const m = before.clone();
      m.name = before.name;
      m.color.set(color ?? '#000000');
      if (roughness) Object.assign(m, { roughness, metalness: thin ? m.metalness : 0.1 });
      if (glow) {
        m.emissive.set(glow);
        m.metalness = 0;
        m.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vDeep;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = (modelMatrix * vec4(position, 1.0)).y;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vDeep;')
            .replace('#include <opaque_fragment>', 'outgoingLight = totalEmissiveRadiance * smoothstep(-2.6, 0.0, vDeep);\n#include <opaque_fragment>');
        };
      }
      if (thin) {
        m.transparent = true;
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            '#include <color_fragment>\ndiffuseColor.a *= mix(1.0, 0.35, smoothstep(3.0, 8.0, vViewPosition.z));'
          );
        };
      }
      m.customProgramCacheKey = () => `net-${Boolean(glow)}-${Boolean(thin)}`;
      o.material = m;
      made.current.push(m);
      undo.push(() => {
        o.material = before;
        m.dispose();
      });
    });
    return () => {
      undo.forEach((f) => f());
      made.current = [];
    };
  }, [scene, look]);
  useLayoutEffect(() => made.current.forEach((m) => (m.emissiveIntensity = light)), [light, look, scene]);
}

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
export const Chamber = memo(function Chamber({ showShell = true, showNet = true, showCompetition = false, look = 'metal', light = 1 }) {
  const metal = FRAME[look];
  const post = look === 'metal' ? CHAMBER.mullionRadius : 0.012; // na zdjęciach sali szkło styka się prawie bez słupków
  const glass = CLEAR_GLASS[look] ?? GLASS;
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
      {/* Bez zapisu głębi: z niższej kamery rysuje się przed linkami i zasłaniał całą siatkę. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.025} renderOrder={1} receiveShadow>
        <circleGeometry args={[CHAMBER.radius, 48]} />
        <shadowMaterial opacity={0.45} depthWrite={false} />
      </mesh>

      {look !== 'metal' && showNet && <NetVeil light={light} />}

      {showShell && (
        <>
          {/*
            Szyba w dwóch kawałkach: nad drzwiami pełny walec, niżej walec z WYCIĘCIEM na drzwi —
            drzwi to przejście, flyer wchodzi nimi do komory (właściciel 2026-10-08), więc szkła
            tam nie ma. `cylinderGeometry` liczy kąt θ od +Z (x = r·sinθ, z = r·cosθ), czyli
            θ = π/2 − kąt biegunowy z `dimensions.js` (od +X ku +Z).
          */}
          {look === 'metal' ? (
            <>
          <mesh position-y={DOOR.height + (CHAMBER.height - DOOR.height) / 2}>
            <cylinderGeometry
              args={[CHAMBER.radius, CHAMBER.radius, CHAMBER.height - DOOR.height, 48, 1, true]}
            />
            <meshPhysicalMaterial {...glass} />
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
            <meshPhysicalMaterial {...glass} />
          </mesh>
            </>
          ) : (
            <FlatPanes glass={glass} />
          )}

          {/* Pierścienie na łączeniach segmentów */}
          {CHAMBER.ringHeights.map((y) => (
            <mesh key={y} position-y={y} rotation-x={Math.PI / 2} castShadow>
              <torusGeometry args={[CHAMBER.ringRadius, CHAMBER.ringThickness, 8, 48]} />
              <meshStandardMaterial {...metal} />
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
                args={[post, post, CHAMBER.height, 6]}
              />
              <meshStandardMaterial {...metal} />
            </mesh>
          ))}

          <Door metal={metal} />
        </>
      )}

      {showCompetition && <CompetitionRefs />}
    </group>
  );
});

/**
 * Siatka z daleka: linki 2,4 mm są cieńsze niż piksel i znikały, a pod flyerem zostawała dziura. Szara mgiełka o ich średnim
 * kryciu wchodzi dopiero z odległością; z bliska widać prawdziwe linki.
 */
const VEIL = {
  transparent: true,
  depthWrite: false,
  vertexShader: `varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec3 vP; uniform float power;
    void main() {
      vec3 v = cameraPosition - vP;
      float d = length(v);
      // im niżej kamera, tym gęściej linki zachodzą na siebie
      float a = clamp(0.1 / max(abs(v.y) / d, 0.12), 0.0, 0.5) * smoothstep(3.0, 9.0, d);
      gl_FragColor = vec4(vec3(0.36, 0.37, 0.385) * power, a);
    }`,
};
const NetVeil = memo(function NetVeil({ light }) {
  const material = useMemo(() => new THREE.ShaderMaterial({ ...VEIL, uniforms: { power: { value: 1 } } }), []);
  useLayoutEffect(() => {
    material.uniforms.power.value = Math.min(light, 1.6);
  }, [material, light]);
  useLayoutEffect(() => () => material.dispose(), [material]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.02} renderOrder={1} material={material}>
      <circleGeometry args={[CHAMBER.radius, 48]} />
    </mesh>
  );
});

/** Dwanaście płaskich tafli od słupka do słupka (jak w prawdziwej komorze); tafla z drzwiami zaczyna się nad nimi. */
const PANE_R = CHAMBER.radius / Math.cos(Math.PI / CHAMBER.mullionCount);
const PANE = (Math.PI * 2) / CHAMBER.mullionCount;
function FlatPanes({ glass }) {
  const low = DOOR.height;
  const top = CHAMBER.height - low;
  return (
    <>
      <mesh position-y={low + top / 2}>
        <cylinderGeometry args={[PANE_R, PANE_R, top, CHAMBER.mullionCount, 1, true]} />
        <meshPhysicalMaterial {...glass} />
      </mesh>
      <mesh position-y={low / 2}>
        <cylinderGeometry
          args={[PANE_R, PANE_R, low, CHAMBER.mullionCount - 1, 1, true, Math.PI / 2 - DOOR.angle + PANE / 2, Math.PI * 2 - PANE]}
        />
        <meshPhysicalMaterial {...glass} />
      </mesh>
    </>
  );
}

const NET_URL = `${import.meta.env.BASE_URL}models/tunnel-net.glb`;

/**
 * Strefa siatki z Blendera (`tools/blender-tunnel/tunnel.py`, tryb `eksport-siatka`, 2026-10-26):
 * 2 × 61 linek 2,4 mm co 7 cm, pierścień z płytami pokrywowymi i zwężka 5:1 pod siatką.
 * Zamiast płaskiej tekstury — przez linki widać, że pod flyerem jest tunel, a nie podłoga.
 * W Blenderze drzwi stoją na −x, stąd obrót o π − kąt drzwi (zwężka jest kwadratowa u dołu).
 */
function NetZone() {
  const { scene } = useGLTF(NET_URL);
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
function Door({ metal }) {
  const { width: w, height: h, frameThickness: t } = DOOR;
  // Nadproże wisi na wysokości lotu: gdy kamera patrzy od drzwi, rama przecinałaby flyera, więc zostaje sam próg.
  const frame = useRef(null);
  useFrame(({ camera }) => {
    const { x, z } = camera.position;
    const off = Math.abs(THREE.MathUtils.euclideanModulo(Math.atan2(z, x) - DOOR.angle + Math.PI, 2 * Math.PI) - Math.PI);
    frame.current.visible = Math.hypot(x, z) < CHAMBER.radius || off > 0.7;
  });

  return (
    <group rotation-y={-DOOR.angle}>
      <group position={[CHAMBER.radius, 0, 0]}>
        <group ref={frame}>
          {/* Pionowe krawędzie */}
          {[-w / 2, w / 2].map((z) => (
            <mesh key={z} position={[0, h / 2, z]} castShadow>
              <boxGeometry args={[t, h, t]} />
              <meshStandardMaterial {...metal} />
            </mesh>
          ))}
          {/* Nadproże */}
          <mesh position={[0, h, 0]} castShadow>
            <boxGeometry args={[t, t, w + t]} />
            <meshStandardMaterial {...metal} />
          </mesh>
        </group>
        {/* Próg */}
        <mesh position={[0, t / 2, 0]} castShadow>
          <boxGeometry args={[t, t, w + t]} />
          <meshStandardMaterial {...metal} />
        </mesh>
      </group>
    </group>
  );
}
