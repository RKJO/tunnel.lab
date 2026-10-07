import { lazy, Suspense } from 'react';
import { TunnelScenery } from './TunnelScenery.jsx';
import { PRESETS } from './sky.js';

// Leniwie (D13): widz tunelu nie pobiera kodu nieba.
const SkyScenery = lazy(() => import('./SkyScenery.jsx'));

/**
 * Świat wokół flyerów (spec 2026-10-07). Flyerzy, Tory, uchwyty i kamera nie wiedzą nic
 * o otoczeniu — zmienia się tylko to, co tu.
 */
export function Scenery({ scenery, showShell, showCompetition, flyers, player, lite }) {
  if (scenery.kind !== 'sky') return <TunnelScenery showShell={showShell} showCompetition={showCompetition} />;
  const preset = PRESETS[scenery.preset];
  return (
    // Fallback w kolorze horyzontu presetu — bez czarnego mignięcia przy pierwszym wczytaniu.
    <Suspense fallback={<color attach="background" args={[preset.fog.color]} />}>
      <SkyScenery preset={preset} tempo={scenery.tempo} flyers={flyers} player={player} lite={lite} />
    </Suspense>
  );
}
