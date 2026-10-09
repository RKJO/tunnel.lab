import { lazy, Suspense } from 'react';
import { TunnelScenery } from './TunnelScenery.jsx';
import { PRESETS } from './sky.js';

/*
 * Leniwie (D13): widz tunelu nie pobiera kodu nieba. Gdy plik się nie wczyta — stara karta po
 * wdrożeniu (`rsync --delete` usuwa stary hash z serwera) albo słaba sieć na telefonie — zostaje
 * samo tło w kolorze nieba. Bez tego błąd importu wywracał całe studio razem z niezapisanymi
 * zmianami; przeładowanie strony przywraca pełne Niebo.
 */
const SkyFallback = ({ preset }) => <color attach="background" args={[preset.fog.color]} />;
const SkyScenery = lazy(() => import('./SkyScenery.jsx').catch(() => ({ default: SkyFallback })));

/**
 * Świat wokół flyerów (spec 2026-10-07). Flyerzy, Tory, uchwyty i kamera nie wiedzą nic
 * o otoczeniu — zmienia się tylko to, co tu.
 */
export function Scenery({ scenery, showShell, showCompetition, flyers, player, lite }) {
  if (scenery.kind !== 'sky') {
    return (
      <TunnelScenery showShell={showShell} showCompetition={showCompetition} hall={scenery.hall} light={scenery.light} />
    );
  }
  const preset = PRESETS[scenery.preset];
  return (
    // Fallback w kolorze horyzontu presetu — bez czarnego mignięcia przy pierwszym wczytaniu.
    <Suspense fallback={<color attach="background" args={[preset.fog.color]} />}>
      <SkyScenery preset={preset} tempo={scenery.tempo} flyers={flyers} player={player} lite={lite} />
    </Suspense>
  );
}
