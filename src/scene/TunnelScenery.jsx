import { Suspense, memo, useMemo } from 'react';
import { Html, Lightformer, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { Backdrop, Reflections } from './Backdrop.jsx';
import { Chamber, GLASS } from './Chamber.jsx';
import { Hall } from './Hall.jsx';
import { DOOR } from './dimensions.js';
import { t } from '../i18n.js';

/**
 * Sceneria „Tunel” — świat studia sprzed scenerii (spec 2026-10-07), przeniesiony z `Scene.jsx`
 * bez zmian, plus to, co wokół komory wg `hall` (`scenery.hall`): hala z desek albo przekrój całego
 * tunelu (właściciel 2026-10-27). Światło jest celowo proste: jeden kierunkowy z cieniem plus
 * wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat — tu chodzi tylko
 * o czytelną bryłę i poprawne proporcje.
 */
export function TunnelScenery({ showShell, showCompetition, hall, light = 1 }) {
  // `light` = suwak „Światło” w listwie Kamera (scenery.light, 0,25–2,5): mnoży wszystkie światła.
  const section = hall === 'section';
  return (
    <>
      <Backdrop color="#0a0908" />

      <hemisphereLight args={['#cfd6da', '#1a1512', 0.55 * light]} />
      <directionalLight
        position={[3.5, 8, 4]}
        intensity={2.1 * light}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.02}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      {/* Wypełnienie od dołu — inaczej brzuch flyera jest czarną plamą */}
      <directionalLight position={[-3, -2, -3]} intensity={0.45 * light} />
      {/* Czerwonego akcentu przy szybie już nie ma (właściciel 2026-10-27: czerwony refleks na szybie) —
          metal ma odbicia z mapy otoczenia hali i przekroju. Cienie: ±6 m, bo górny pierścień (5 m)
          rzuca cień do ~5,5 m od osi, a przy ±4 m urywał się łukiem na podłodze. */}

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
// Szyba z pliku ma `transmission` — dodatkowy pass renderowania, na telefonie nie do przyjęcia.
const SECTION_GLASS = new THREE.MeshPhysicalMaterial(GLASS);

/**
 * Przekrój całego tunelu z Blendera (`tools/blender-tunnel/tunnel.py -- A <out> 0 eksport-przekroj`): układ A
 * (ISG/Flyspot, jeden kanał powrotny), szkło do 11 m, ściany cięte w kolorze przekroju. Siatka, szkło i drzwi są
 * w pliku, więc `Chamber` rysuje tu tylko linie sędziowskie. Plik (600 kB) wczytuje się dopiero po wyborze
 * scenerii. Obrót jak `NetZone` w Chamber.jsx: drzwi z Blendera (−x) na `DOOR.angle`. Lustro (`scale-z` −1,
 * właściciel 2026-10-27): kanał powrotny po lewej, drzwi po prawej, cięcie patrzy na kąt drzwi + 90°.
 * `memo` jak `Hall`: każdy re-render daje `Environment` nowe dzieci, a wtedy drei renderuje mapę otoczenia
 * i PMREM od nowa — w playerze co kilka klatek do 130 wywołań rysowania poza ekranem.
 */
const TunnelSection = memo(function TunnelSection({ showShell }) {
  const { scene } = useGLTF(SECTION_URL);
  // W renderze, nie w efekcie: pierwsza klatka nie może narysować szyby z `transmission` z pliku.
  useMemo(
    () =>
      scene.traverse((o) => {
        if (o.material?.name === 'szkło') o.material = SECTION_GLASS;
        if (SHELL.test(o.name)) o.visible = showShell;
      }),
    [scene, showShell]
  );

  return (
    <>
      <primitive object={scene} rotation-y={Math.PI - DOOR.angle} scale-z={-1} />
      {/* Stal i linki są metalowe: bez mapy otoczenia (tu nie ma paneli hali) wychodziły czarne. */}
      <Reflections resolution={64} intensity={0.5}>
        <Lightformer form="rect" intensity={2} scale={[30, 30, 1]} position={[0, 20, 0]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1} scale={[30, 10, 1]} position={[15, 5, -15]} target={[0, 5, 0]} />
      </Reflections>
    </>
  );
});

/**
 * „Jak działa tunel” w publicznym playerze (wariant A makiet 28.10, https://claude.ai/artifact/MGZXFA1Eh2udbDc2dpPth2):
 * obieg powietrza po kolei. `at` = (x, z) w metrach w układzie Blendera z `tunnel.py` (wariant A) — glTF zamienia
 * to na (x, z, 0) w three, a grupa ma obrót i lustro `TunnelSection`, więc numery siedzą na płaszczyźnie cięcia.
 */
export const TUNNEL_PARTS = [
  { name: t('Komora lotu'), text: t('Szklana komora, w której lecisz. Powietrze płynie w górę, przy locie na brzuchu ok. 200 km/h.'), at: [0, 6] },
  { name: t('Dyfuzor'), text: t('Nad komorą kanał się rozszerza, więc powietrze zwalnia, zanim skręci.'), at: [0, 14] },
  { name: t('Kierownice'), text: t('W czterech narożnikach łopatki prowadzą powietrze przez zakręt o 90°, bez wirów.'), at: [0, 20.2] },
  { name: t('Wentylatory'), text: t('Cztery wentylatory w kanale powrotnym pchają powietrze dookoła.'), at: [10.6, 10] },
  { name: t('Kanał powrotny'), text: t('To samo powietrze wraca w dół i pod komorę: obieg jest zamknięty.'), at: [10.6, 0] },
  { name: t('Zwężka i siatka'), text: t('Pod siatką ze stalowych linek kanał się zwęża: strumień przyspiesza i się wyrównuje.'), at: [0, -2.5] },
];

/** Numery części na przekroju; klik wybiera część, tak jak strzałki na karcie z opisem. */
export function TunnelParts({ selected, onPick }) {
  return (
    <group rotation-y={Math.PI - DOOR.angle} scale-z={-1}>
      {/* Domyślny z-index drei (~16 mln) wystawia numery ponad kartę z opisem (z-index 4). */}
      {TUNNEL_PARTS.map(({ name, at: [x, y] }, i) => (
        <Html key={name} position={[x, y, 0]} center zIndexRange={[3, 0]}>
          <button type="button" className="viewer__pin" aria-pressed={i === selected} aria-label={name} onClick={() => onPick(i)}>
            {i + 1}
          </button>
        </Html>
      ))}
    </group>
  );
}
