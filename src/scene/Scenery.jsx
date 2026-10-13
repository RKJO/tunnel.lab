import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TunnelScenery } from './TunnelScenery.jsx';
import { SKY_FALLBACK } from './sky.js';

/*
 * Leniwie (D13): widz tunelu nie pobiera ani kodu nieba, ani jego danych (teren i tekstury to kilka MB).
 * Gdy coś się nie wczyta — stara karta po wdrożeniu (`rsync --delete` usuwa stary hash z serwera) albo
 * słaba sieć na telefonie — zostaje samo tło w kolorze horyzontu. Bez tego błąd importu wywracał całe
 * studio razem z niezapisanymi zmianami; przeładowanie strony przywraca pełne Niebo.
 */
const SkyFallback = () => <color attach="background" args={[SKY_FALLBACK]} />;

/**
 * Fallback na czas wczytywania: `children` to to, co stoi na scenie do tej pory (Tunel, z którego widz
 * przełączył; przy wejściu prosto w Niebo — samo tło w kolorze horyzontu), a `onLoading` (stan `Stage`)
 * zapala napis „Wczytuję niebo…” w rogu sceny. Napis znika razem z fallbackiem — Niebo gotowe, błąd
 * złapany przez `SkyBoundary` albo inna sceneria. Tunel nie znika więc przed czasem w płaski kolor.
 */
function SkyLoading({ onLoading, children }) {
  useEffect(() => {
    // Znaczniki wydajności (nakładka `?skyperf` w Stage): wejście w czekanie i koniec czekania.
    performance.mark('sky:wait');
    onLoading?.(true);
    return () => {
      performance.mark('sky:ready');
      onLoading?.(false);
    };
  }, [onLoading]);
  return children;
}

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
export function Scenery({ scenery, showShell, showCompetition, flyers, player, lite, onSkyLoading }) {
  // Czy ta karta pokazała już Tunel: wtedy do wczytania Nieba zostaje on na scenie, a po przeładowaniu
  // z zapisanym Niebem (nie było czego zostawiać) fallbackiem jest tło w kolorze horyzontu.
  const [tunnelShown, setTunnelShown] = useState(scenery.kind !== 'sky');
  // Niebo wgrywa tekstury na GPU, zanim się zamontuje (SkyScenery.jsx, `warm`), a zawieszony komponent nie ma
  // własnego sprzątania. Zostawia tu funkcję zwalniającą to wgranie (`holdRelease`); woła ją wyjście z Nieba
  // albo odmontowanie sceny. Jeśli komponent zdążył się zamontować, zerwał ją i sprząta sam.
  const skyRelease = useRef(null);
  const holdRelease = useCallback((release) => {
    skyRelease.current = release;
  }, []);
  useLayoutEffect(
    () => () => {
      skyRelease.current?.();
      skyRelease.current = null;
    },
    [scenery.kind]
  );
  if (scenery.kind !== 'sky') {
    if (!tunnelShown) setTunnelShown(true);
    return (
      <TunnelScenery showShell={showShell} showCompetition={showCompetition} hall={scenery.hall} light={scenery.light} />
    );
  }
  const holding = tunnelShown ? (
    <TunnelScenery showShell={showShell} showCompetition={showCompetition} hall={scenery.hall} light={scenery.light} />
  ) : (
    <SkyFallback />
  );
  return (
    <SkyBoundary>
      <Suspense fallback={<SkyLoading onLoading={onSkyLoading}>{holding}</SkyLoading>}>
        <SkyScenery flyers={flyers} player={player} lite={lite} clouds={scenery.clouds} holdRelease={holdRelease} />
      </Suspense>
    </SkyBoundary>
  );
}
