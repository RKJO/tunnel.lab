import { Chamber } from './Chamber.jsx';
import { Hall } from './Hall.jsx';
import { CHAMBER } from './dimensions.js';

/**
 * Sceneria „Tunel” — świat studia sprzed scenerii (spec 2026-10-07), przeniesiony z `Scene.jsx`
 * bez zmian, plus hala wokół komory wg `hall` (`scenery.hall`: deski / beton / bez hali —
 * właściciel 2026-10-08). Światło jest celowo proste: jeden kierunkowy z cieniem plus
 * wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat — tu chodzi tylko
 * o czytelną bryłę i poprawne proporcje.
 */
export function TunnelScenery({ showShell, showCompetition, hall, light = 1 }) {
  // `light` = suwak „Światło” w listwie Kamera (scenery.light, 0,5–2): mnoży światła ogólne, nie akcent marki.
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

      <Chamber showShell={showShell} showCompetition={showCompetition} />
      {hall !== 'none' && <Hall floor={hall} showShell={showShell} />}
    </>
  );
}
