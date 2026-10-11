import { Component, lazy, Suspense } from 'react';
import { TunnelScenery } from './TunnelScenery.jsx';
import { SKY_FALLBACK } from './sky.js';

/*
 * Leniwie (D13): widz tunelu nie pobiera ani kodu nieba, ani jego danych (teren i tekstury to kilka MB).
 * Gdy coś się nie wczyta — stara karta po wdrożeniu (`rsync --delete` usuwa stary hash z serwera) albo
 * słaba sieć na telefonie — zostaje samo tło w kolorze horyzontu. Bez tego błąd importu wywracał całe
 * studio razem z niezapisanymi zmianami; przeładowanie strony przywraca pełne Niebo.
 */
const SkyFallback = () => <color attach="background" args={[SKY_FALLBACK]} />;
const SkyScenery = lazy(() => import('./SkyScenery.jsx'));

/** Łapie błąd kodu ALBO danych Nieba (`lazy` i `useLoader` rzucają w renderze) — jedna droga na oba. */
class SkyBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <SkyFallback /> : this.props.children;
  }
}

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
  return (
    <SkyBoundary>
      {/* Fallback w kolorze horyzontu — bez czarnego mignięcia, póki kod i dane się wczytują. */}
      <Suspense fallback={<SkyFallback />}>
        <SkyScenery flyers={flyers} player={player} lite={lite} clouds={scenery.clouds} />
      </Suspense>
    </SkyBoundary>
  );
}
