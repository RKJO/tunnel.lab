import { Suspense, useEffect, useMemo } from 'react';
import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { Chamber, GLASS } from './Chamber.jsx';
import { Hall } from './Hall.jsx';
import { CHAMBER, DOOR } from './dimensions.js';

/**
 * Sceneria „Tunel” — świat studia sprzed scenerii (spec 2026-10-07), przeniesiony z `Scene.jsx`
 * bez zmian, plus to, co wokół komory wg `hall` (`scenery.hall`): hala z desek albo przekrój całego
 * tunelu (właściciel 2026-10-27). Światło jest celowo proste: jeden kierunkowy z cieniem plus
 * wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat — tu chodzi tylko
 * o czytelną bryłę i poprawne proporcje.
 */
export function TunnelScenery({ showShell, showCompetition, hall, light = 1 }) {
  // `light` = suwak „Światło” w listwie Kamera (scenery.light, 0,25–2,5): mnoży światła ogólne, nie akcent marki.
  const section = hall === 'section';
  return (
    <>
      <color attach="background" args={['#0A0908']} />

      <hemisphereLight args={['#cfd6da', '#1a1512', 0.55 * light]} />
      <directionalLight
        position={[3.5, 8, 4]}
        intensity={2.1 * light}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
      />
      {/* Wypełnienie od dołu — inaczej brzuch flyera jest czarną plamą */}
      <directionalLight position={[-3, -2, -3]} intensity={0.45 * light} />
      {/* Akcent w barwie marki, żeby metal nie był martwo szary. 4 zamiast 6: przy 6 szyba
          z odbiciami pokazywała czerwone smugi (właściciel 2026-10-08: mniej). */}
      <pointLight position={[0, 3, -CHAMBER.radius]} intensity={4} color="#EF3B24" distance={9} />

      <Chamber showShell={showShell && !section} showNet={!section} showCompetition={showCompetition} />
      {hall === 'wood' && <Hall showShell={showShell} />}
      {section && (
        <Suspense fallback={null}>
          <TunnelSection showShell={showShell} />
        </Suspense>
      )}
    </>
  );
}

const SECTION_URL = `${import.meta.env.BASE_URL}models/tunnel-section.glb`;
/** Szyba i rama drzwi z pliku chowają się z warstwą „Szyba”, jak szyba i drzwi `Chamber`. */
const SHELL = /^(szkło|ościeżnica|nadproże)/;

/**
 * Przekrój całego tunelu z Blendera (`tools/blender-tunnel/tunnel.py -- A <out> 0 eksport-przekroj`): układ A
 * (ISG/Flyspot, jeden kanał powrotny), szkło do 11 m, ściany cięte w kolorze przekroju. Siatka, szkło i drzwi są
 * w pliku, więc `Chamber` rysuje tu tylko linie sędziowskie. Plik (616 kB) wczytuje się dopiero po wyborze
 * scenerii. Obrót jak `NetZone` w Chamber.jsx: drzwi z Blendera (−x) na `DOOR.angle`. Lustro (`scale-z` −1,
 * właściciel 2026-10-27): kanał powrotny po lewej, drzwi po prawej, cięcie patrzy na kąt drzwi + 90°.
 */
function TunnelSection({ showShell }) {
  const { scene } = useGLTF(SECTION_URL);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial(GLASS), []);
  useMemo(
    () =>
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.receiveShadow = true;
        // Szyba z pliku ma `transmission` — dodatkowy pass renderowania, na telefonie nie do przyjęcia.
        if (o.material.name === 'szkło') o.material = glass;
      }),
    [scene, glass]
  );
  useEffect(() => {
    scene.traverse((o) => {
      if (SHELL.test(o.name)) o.visible = showShell;
    });
  }, [scene, showShell]);
  useEffect(() => () => glass.dispose(), [glass]);

  return (
    <>
      <primitive object={scene} rotation-y={Math.PI - DOOR.angle} scale-z={-1} />
      {/* Stal i linki są metalowe: bez mapy otoczenia (tu nie ma paneli hali) wychodziły czarne. */}
      <Environment frames={1} resolution={64} environmentIntensity={0.5}>
        <Lightformer form="rect" intensity={2} scale={[30, 30, 1]} position={[0, 20, 0]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1} scale={[30, 10, 1]} position={[15, 5, -15]} target={[0, 5, 0]} />
      </Environment>
    </>
  );
}
